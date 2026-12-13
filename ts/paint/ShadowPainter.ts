/*******************************************************************************
 * Copyright (c) 2026 Maxprograms. All rights reserved.
 *
 * Licensed under the Business Source License 1.1 (the "License");
 * you may not use this file except in compliance with the License.
 *
 * Change Date: 2030-11-01
 * Change License: Mozilla Public License, v. 2.0
 *
 * Additional Use Grant:
 * You may make production use of the Licensed Work for personal use,
 * educational use, and academic research. "Personal use" means use by an
 * individual for their own purposes, and not on behalf of an employer, client
 * or other organization. You may also make production use of the Licensed Work
 * for trial purposes for a period of up to 30 days.
 *
 * You may obtain a copy of the License at https://spdx.org/licenses/BUSL-1.1.html
 * or in the LICENSE file provided in the root of this repository.
 *******************************************************************************/

import type { CssValue } from "../css/values/CssValue.js";
import type { Point } from "../geometry/PathGeometry.js";
import type { BoxSizes } from "../layout/BoxSizes.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import type { Rectangle } from "../pdf/PageCanvas.js";
import { PdfColorSpaces } from "../writer/PdfColorSpaces.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { ImageResource, PdfPage } from "../writer/PdfPage.js";
import type { BorderPainter } from "./BorderPainter.js";
import type { ColorOutput } from "./ColorOutput.js";
import type { CornerRadii, Corners } from "./CornerContour.js";
import { CornerContour } from "./CornerContour.js";

export interface Shadow {
    x: number;
    y: number;
    blur: number;
    spread: number;
    color?: CssValue;
    inset: boolean;
}

export type Outline = readonly [Rectangle, Corners];

export type Spread = (rectangle: Rectangle, distance: number, corners: Corners) => Outline;

interface Rows {
    shape: Rectangle;
    radii: CornerRadii;
    curve: ReadonlyArray<ReadonlyArray<Point>> | undefined;
    first: number;
    last: number;
}

const NO_SHADOWS: ReadonlyArray<Shadow> = [];
// A Gaussian is below the last of 255 levels of alpha beyond three deviations.
const REACH: number = 3;
const SAMPLES_PER_DEVIATION: number = 4;
// In CSS pixels: the coarsest keeps a wide blur free of steps, and the finest is 768 samples to the inch.
const COARSEST: number = 2;
const FINEST: number = 0.125;
const FEWEST_STEPS: number = 8;
const MOST_STEPS: number = 256;
const NOTHING: number = 1e-6;

export class ShadowPainter {

    private readonly sizes: BoxSizes;
    private readonly borders: BorderPainter;
    private readonly colors: ColorOutput;
    private readonly document: PdfDocument;
    private readonly spread: Spread;

    constructor(sizes: BoxSizes, borders: BorderPainter, colors: ColorOutput, document: PdfDocument, spread: Spread) {
        this.sizes = sizes;
        this.borders = borders;
        this.colors = colors;
        this.document = document;
        this.spread = spread;
    }

    shadows(style: ComputedStyle): ReadonlyArray<Shadow> {
        // CSS Borders 4 §6.7: a coordinated value list whose base property is box-shadow-offset, the shorter lists repeating.
        const values: Readonly<Record<string, CssValue>> = style.values;
        const offsets: ReadonlyArray<CssValue> = this.list(values["box-shadow-offset"]);
        if (offsets.length === 0 || (offsets.length === 1 && this.isNone(offsets[0]))) {
            return NO_SHADOWS;
        }
        const colors: ReadonlyArray<CssValue> = this.list(values["box-shadow-color"]);
        const blurs: ReadonlyArray<CssValue> = this.list(values["box-shadow-blur"]);
        const spreads: ReadonlyArray<CssValue> = this.list(values["box-shadow-spread"]);
        const positions: ReadonlyArray<CssValue> = this.list(values["box-shadow-position"]);
        const result: Array<Shadow> = [];
        offsets.forEach((offset: CssValue, index: number) => {
            if (this.isNone(offset)) {
                return;
            }
            const pair: ReadonlyArray<CssValue> = offset.kind === "list" ? offset.items : [offset];
            const position: CssValue | undefined = positions[index % positions.length];
            const shadow: Shadow = {
                x: this.sizes.pixels(pair[0], 0), y: this.sizes.pixels(pair[1] ?? pair[0], 0),
                blur: this.length(blurs, index), spread: this.length(spreads, index),
                inset: position !== undefined && position.kind === "ident" && position.lower === "inset"
            };
            const color: CssValue | undefined = colors[index % colors.length];
            if (color !== undefined) {
                shadow.color = color;
            }
            result.push(shadow);
        });
        return result;
    }

    // The bounds of what the outer shadows of a border box paint.
    ink(shadows: ReadonlyArray<Shadow>, border: Rectangle, corners: Corners): Rectangle | undefined {
        let left: number = Infinity;
        let top: number = Infinity;
        let right: number = -Infinity;
        let bottom: number = -Infinity;
        for (const shadow of shadows) {
            if (shadow.inset) {
                continue;
            }
            const perimeter: Rectangle = this.perimeter(shadow, border, corners)[0];
            if (perimeter.width <= 0 || perimeter.height <= 0) {
                continue;
            }
            const reach: number = REACH * shadow.blur / 2;
            left = Math.min(left, perimeter.x - reach);
            top = Math.min(top, perimeter.y - reach);
            right = Math.max(right, perimeter.x + perimeter.width + reach);
            bottom = Math.max(bottom, perimeter.y + perimeter.height + reach);
        }
        return right < left ? undefined : { x: left, y: top, width: right - left, height: bottom - top };
    }

    outer(shadows: ReadonlyArray<Shadow>, border: Rectangle, corners: Corners, style: ComputedStyle, pdf: PdfPage): void {
        // CSS Borders 4 §6.6.1: drawn outside the border edge only; §6.7: the first shadow is on top.
        const painted: Array<readonly [Shadow, Rectangle]> = [];
        for (let index: number = shadows.length - 1; index >= 0; index--) {
            const shadow: Shadow = shadows[index];
            const bounds: Rectangle | undefined = shadow.inset ? undefined : this.ink([shadow], border, corners);
            if (bounds !== undefined) {
                painted.push([shadow, bounds]);
            }
        }
        if (painted.length === 1) {
            this.alone(painted[0][0], painted[0][1], border, corners, style, pdf);
        } else if (painted.length > 1) {
            this.stacked(painted, border, corners, style, pdf);
        }
    }

    private alone(shadow: Shadow, bounds: Rectangle, border: Rectangle, corners: Corners, style: ComputedStyle, pdf: PdfPage): void {
        const perimeter: Outline = this.perimeter(shadow, border, corners);
        pdf.content.save();
        // A fill and a clip along the same line leave a hairline in a viewer, so what needs no curve is filled as it is.
        if (shadow.blur <= 0) {
            if (this.colors.fill(shadow.color, style, pdf)) {
                this.difference(perimeter, [border, corners], pdf);
                pdf.content.fill(false);
            }
        } else {
            const left: number = Math.min(bounds.x, border.x) - 1;
            const top: number = Math.min(bounds.y, border.y) - 1;
            pdf.content.rectangle(left, top, Math.max(bounds.x + bounds.width, border.x + border.width) + 1 - left,
                Math.max(bounds.y + bounds.height, border.y + border.height) + 1 - top);
            this.borders.shape(border, corners, pdf);
            pdf.content.clip(true);
            this.cast(shadow, bounds, perimeter, style, pdf);
        }
        pdf.content.restore();
    }

    private stacked(painted: ReadonlyArray<readonly [Shadow, Rectangle]>, border: Rectangle, corners: Corners, style: ComputedStyle, pdf: PdfPage): void {
        // Cut one by one along the same edge, a lower shadow shows through the edge of the one above in a viewer, so they are
        // stacked whole in a group and the group is cut once, by a mask, which unlike a clip applies to a group as one object.
        let left: number = border.x;
        let top: number = border.y;
        let right: number = border.x + border.width;
        let bottom: number = border.y + border.height;
        for (const [, bounds] of painted) {
            left = Math.min(left, bounds.x);
            top = Math.min(top, bounds.y);
            right = Math.max(right, bounds.x + bounds.width);
            bottom = Math.max(bottom, bounds.y + bounds.height);
        }
        const area: Rectangle = { x: left - 1, y: top - 1, width: right - left + 2, height: bottom - top + 2 };
        const group: PdfPage = this.document.startForm(area.width, area.height, false);
        for (const [shadow, bounds] of painted) {
            const perimeter: Outline = this.perimeter(shadow, border, corners);
            group.content.save();
            if (shadow.blur > 0) {
                this.cast(shadow, bounds, perimeter, style, group);
            } else if (this.colors.fill(shadow.color, style, group)) {
                this.borders.shape(perimeter[0], perimeter[1], group);
                group.content.fill(false);
            }
            group.content.restore();
        }
        const mask: PdfPage = this.stencil(area);
        mask.content.rectangle(area.x, area.y, area.width, area.height);
        mask.content.fill(false);
        mask.content.fillColor([0]);
        this.borders.shape(border, corners, mask);
        mask.content.fill(false);
        this.composed(group, mask, area, pdf);
    }

    private cast(shadow: Shadow, bounds: Rectangle, perimeter: Outline, style: ComputedStyle, pdf: PdfPage): void {
        const mask: PdfPage = this.document.startForm(bounds.width, bounds.height, false);
        this.blurred(mask, bounds, perimeter, shadow.blur / 2, false);
        this.document.applyMask(pdf, mask, [bounds.x, bounds.y, bounds.width, bounds.height], true, PdfColorSpaces.GRAY);
        if (this.colors.fill(shadow.color, style, pdf)) {
            pdf.content.rectangle(bounds.x, bounds.y, bounds.width, bounds.height);
            pdf.content.fill(false);
        }
    }

    private stencil(area: Rectangle): PdfPage {
        const mask: PdfPage = this.document.startForm(area.width, area.height, false);
        mask.content.fillSpace(mask.useColorSpace(PdfColorSpaces.GRAY));
        mask.content.fillColor([1]);
        return mask;
    }

    private composed(group: PdfPage, mask: PdfPage, area: Rectangle, pdf: PdfPage): void {
        const box: readonly [number, number, number, number] = [area.x, area.y, area.width, area.height];
        // Not isolated, so that CMYK and spot colors are not converted to the space of the group.
        const form: ImageResource = this.document.finishForm(group, box, [1, 0, 0, 1, 0, 0], PdfColorSpaces.RGB, false, false);
        pdf.content.save();
        this.document.applyMask(pdf, mask, box, true, PdfColorSpaces.GRAY);
        pdf.content.paintXObject(pdf.useImage(form));
        pdf.content.restore();
    }

    inner(shadows: ReadonlyArray<Shadow>, padding: Rectangle, corners: Corners, style: ComputedStyle, pdf: PdfPage): void {
        // CSS Borders 4 §6.6.1: cast as if everything outside the padding edge were opaque, and drawn inside that edge only.
        if (padding.width <= 0 || padding.height <= 0) {
            return;
        }
        const painted: ReadonlyArray<Shadow> = shadows.filter((shadow: Shadow) => shadow.inset).reverse();
        if (painted.length === 0) {
            return;
        }
        if (painted.length === 1) {
            const perimeter: Outline = this.perimeter(painted[0], padding, corners);
            pdf.content.save();
            if (painted[0].blur > 0) {
                this.borders.shape(padding, corners, pdf);
                pdf.content.clip(false);
                this.hollow(painted[0], padding, perimeter, style, pdf);
            } else if (this.colors.fill(painted[0].color, style, pdf)) {
                this.difference([padding, corners], perimeter, pdf);
                pdf.content.fill(false);
            }
            pdf.content.restore();
            return;
        }
        const area: Rectangle = { x: padding.x - 1, y: padding.y - 1, width: padding.width + 2, height: padding.height + 2 };
        const group: PdfPage = this.document.startForm(area.width, area.height, false);
        for (const shadow of painted) {
            const perimeter: Outline = this.perimeter(shadow, padding, corners);
            group.content.save();
            if (shadow.blur > 0 || perimeter[0].width <= 0 || perimeter[0].height <= 0) {
                this.hollow(shadow, area, perimeter, style, group);
            } else if (this.colors.fill(shadow.color, style, group)) {
                group.content.rectangle(area.x, area.y, area.width, area.height);
                this.borders.shape(perimeter[0], perimeter[1], group);
                group.content.fill(true);
            }
            group.content.restore();
        }
        const mask: PdfPage = this.stencil(area);
        this.borders.shape(padding, corners, mask);
        mask.content.fill(false);
        this.composed(group, mask, area, pdf);
    }

    private hollow(shadow: Shadow, area: Rectangle, perimeter: Outline, style: ComputedStyle, pdf: PdfPage): void {
        // An inner perimeter with no area casts over the whole box, with no edge to blur.
        if (perimeter[0].width > 0 && perimeter[0].height > 0) {
            const mask: PdfPage = this.document.startForm(area.width, area.height, false);
            this.blurred(mask, area, perimeter, shadow.blur / 2, true);
            this.document.applyMask(pdf, mask, [area.x, area.y, area.width, area.height], true, PdfColorSpaces.GRAY);
        }
        if (this.colors.fill(shadow.color, style, pdf)) {
            pdf.content.rectangle(area.x, area.y, area.width, area.height);
            pdf.content.fill(false);
        }
    }

    private difference(from: Outline, less: Outline, pdf: PdfPage): void {
        // A fill and a clip along the same line leave a hairline in a viewer, so what one outline holds and the other does not is filled as it is.
        const outer: Rectangle = from[0];
        const hole: Rectangle = less[0];
        const outerRows: Rows = this.rows(from);
        const bottom: number = outer.y + outer.height;
        const solid: boolean = hole.width > 0 && hole.height > 0;
        const holeRows: Rows = this.rows(less);
        const heights: Array<number> = [outer.y, bottom, ...this.heights(outerRows)];
        if (solid) {
            heights.push(hole.y, hole.y + hole.height, ...this.heights(holeRows));
        }
        const levels: ReadonlyArray<number> = heights.filter((y: number) => y >= outer.y && y <= bottom).sort((first: number, second: number) => first - second);
        for (let index: number = 0; index + 1 < levels.length; index++) {
            const top: number = levels[index];
            const next: number = levels[index + 1];
            if (next - top <= NOTHING) {
                continue;
            }
            const [start, end]: readonly [number, number] = this.run(top, outerRows);
            const [nextStart, nextEnd]: readonly [number, number] = this.run(next, outerRows);
            const middle: number = (top + next) / 2;
            if (!solid || middle <= hole.y || middle >= hole.y + hole.height) {
                this.trapezoid(top, next, start, end, nextStart, nextEnd, pdf);
                continue;
            }
            const [left, right]: readonly [number, number] = this.run(top, holeRows);
            const [nextLeft, nextRight]: readonly [number, number] = this.run(next, holeRows);
            this.trapezoid(top, next, start, Math.min(end, Math.max(start, left)), nextStart, Math.min(nextEnd, Math.max(nextStart, nextLeft)), pdf);
            this.trapezoid(top, next, Math.max(start, Math.min(end, right)), end, Math.max(nextStart, Math.min(nextEnd, nextRight)), nextEnd, pdf);
        }
    }

    private rows(outline: Outline): Rows {
        const [shape, corners]: Outline = outline;
        const curve: Array<Array<Point>> | undefined = CornerContour.curved(corners) ? CornerContour.contours(shape, corners) : undefined;
        let first: number = Infinity;
        let last: number = -Infinity;
        for (const contour of curve ?? []) {
            for (const point of contour) {
                first = Math.min(first, point[1]);
                last = Math.max(last, point[1]);
            }
        }
        return { shape, radii: corners.radii, curve, first, last };
    }

    private heights(rows: Rows): Array<number> {
        // Levels along the corner curves, closer where a curve turns flat.
        const { shape, radii, curve }: Rows = rows;
        if (curve !== undefined) {
            return curve.flatMap((contour: ReadonlyArray<Point>) => contour.map((point: Point) => point[1]));
        }
        const result: Array<number> = [];
        const bottom: number = shape.y + shape.height;
        for (let corner: number = 0; corner < 4; corner++) {
            const across: number = radii[corner * 2];
            const down: number = radii[corner * 2 + 1];
            if (across <= 0 || down <= 0) {
                continue;
            }
            const steps: number = Math.min(MOST_STEPS, Math.max(FEWEST_STEPS, Math.ceil(Math.max(across, down))));
            for (let step: number = 0; step <= steps; step++) {
                const into: number = down * (1 - Math.sin(step / steps * Math.PI / 2));
                result.push(corner < 2 ? shape.y + into : bottom - into);
            }
        }
        return result;
    }

    private trapezoid(top: number, bottom: number, start: number, end: number, nextStart: number, nextEnd: number, pdf: PdfPage): void {
        if (end - start <= NOTHING && nextEnd - nextStart <= NOTHING) {
            return;
        }
        pdf.content.moveTo(start, top);
        pdf.content.lineTo(end, top);
        pdf.content.lineTo(nextEnd, bottom);
        pdf.content.lineTo(nextStart, bottom);
        pdf.content.closePath();
    }

    private perimeter(shadow: Shadow, box: Rectangle, corners: Corners): Outline {
        const moved: (area: Rectangle) => Rectangle = (area: Rectangle): Rectangle => ({ x: area.x + shadow.x, y: area.y + shadow.y, width: area.width, height: area.height });
        // CSS Borders 4 §6.6.1: a spread moves an outer shadow's perimeter out and an inner one's in.
        const [rectangle, spread]: Outline = this.spread(box, shadow.inset ? -shadow.spread : shadow.spread, corners);
        if (spread.outer === undefined) {
            return [moved(rectangle), spread];
        }
        // §3.9.4: a shaped contour is that of the border box, which the shadow's offset moves too.
        return [moved(rectangle), { radii: spread.radii, shapes: spread.shapes, outer: { rectangle: moved(spread.outer.rectangle), radii: spread.outer.radii } }];
    }

    private blurred(mask: PdfPage, area: Rectangle, perimeter: Outline, deviation: number, inverted: boolean): void {
        // The mask is white where the shadow is, and only the band along the edges of the shape has to be computed.
        const shape: Rectangle = perimeter[0];
        const radii: CornerRadii = perimeter[1].outer?.radii ?? perimeter[1].radii;
        const step: number = Math.max(FINEST, Math.min(COARSEST, deviation / SAMPLES_PER_DEVIATION));
        const reach: number = REACH * deviation;
        const left: number = shape.x - reach;
        const top: number = shape.y - reach;
        const columns: number = Math.ceil((shape.width + 2 * reach) / step);
        const rows: number = Math.ceil((shape.height + 2 * reach) / step);
        const depthLeft: number = Math.ceil((2 * reach + Math.max(radii[0], radii[6])) / step) + 1;
        const depthRight: number = Math.ceil((2 * reach + Math.max(radii[2], radii[4])) / step) + 1;
        const depthTop: number = Math.ceil((2 * reach + Math.max(radii[1], radii[3])) / step) + 1;
        const depthBottom: number = Math.ceil((2 * reach + Math.max(radii[5], radii[7])) / step) + 1;
        // A shaped contour may run anywhere inside its rectangle, not only along its edges.
        const whole: boolean = CornerContour.curved(perimeter[1]) || depthLeft + depthRight >= columns || depthTop + depthBottom >= rows;
        mask.content.fillSpace(mask.useColorSpace(PdfColorSpaces.GRAY));
        if (inverted) {
            mask.content.fillColor([1]);
            mask.content.rectangle(area.x, area.y, area.width, area.height);
            mask.content.fill(false);
        }
        const tiles: Array<readonly [number, number, number, number]> = whole ? [[0, 0, columns, rows]]
            : [[0, 0, columns, depthTop], [0, rows - depthBottom, columns, depthBottom], [0, depthTop, depthLeft, rows - depthTop - depthBottom],
                [columns - depthRight, depthTop, depthRight, rows - depthTop - depthBottom]];
        // A viewer puts an image on whole pixels, which moves a sharp shadow; a shading is evaluated at each pixel where it is.
        const data: Buffer = Buffer.alloc(columns * rows, inverted ? 0 : 255);
        for (const [column, row, width, height] of tiles) {
            const x: number = left + column * step;
            const y: number = top + row * step;
            // What lies outside the mask's box is never seen, and a large blur would otherwise cost samples there.
            if (x >= area.x + area.width || y >= area.y + area.height || x + width * step <= area.x || y + height * step <= area.y) {
                continue;
            }
            const part: Buffer = this.samples(x, y, width, height, step, perimeter, deviation, inverted);
            for (let line: number = 0; line < height; line++) {
                part.copy(data, (row + line) * columns + column, line * width, (line + 1) * width);
            }
        }
        mask.content.shade(mask.useShading(this.document.shadings.sampled(PdfColorSpaces.GRAY,
            [left + step / 2, left + (columns - 0.5) * step, top + step / 2, top + (rows - 0.5) * step], columns, rows, data)));
    }

    private samples(x: number, y: number, width: number, height: number, step: number, perimeter: Outline, deviation: number, inverted: boolean): Buffer {
        // A row of the shape is one run, since each corner only shortens it at an end, and its Gaussian along the row is exact.
        const rows: Rows = this.rows(perimeter);
        const shape: Rectangle = perimeter[0];
        const bottom: number = shape.y + shape.height;
        const reach: number = REACH * deviation;
        const slice: number = deviation / SAMPLES_PER_DEVIATION;
        const count: number = Math.ceil(shape.height / slice);
        const thickness: number = shape.height / count;
        const sum: Float64Array = new Float64Array(width * height);
        const profile: Float64Array = new Float64Array(width);
        const first: number = Math.max(0, Math.floor((y - reach - shape.y) / thickness));
        const last: number = Math.min(count, Math.ceil((y + height * step + reach - shape.y) / thickness));
        for (let index: number = first; index < last; index++) {
            const from: number = shape.y + index * thickness;
            const to: number = Math.min(bottom, from + thickness);
            const [start, end]: readonly [number, number] = this.run((from + to) / 2, rows);
            for (let column: number = 0; column < width; column++) {
                const at: number = x + (column + 0.5) * step;
                profile[column] = this.cumulative((end - at) / deviation) - this.cumulative((start - at) / deviation);
            }
            const above: number = Math.max(0, Math.floor((from - reach - y) / step));
            const below: number = Math.min(height, Math.ceil((to + reach - y) / step));
            for (let row: number = above; row < below; row++) {
                const at: number = y + (row + 0.5) * step;
                const weight: number = this.cumulative((to - at) / deviation) - this.cumulative((from - at) / deviation);
                for (let column: number = 0; column < width; column++) {
                    sum[row * width + column] += weight * profile[column];
                }
            }
        }
        const data: Buffer = Buffer.alloc(width * height);
        for (let index: number = 0; index < data.length; index++) {
            const covered: number = Math.min(1, Math.max(0, sum[index]));
            data[index] = Math.round(255 * (inverted ? 1 - covered : covered));
        }
        return data;
    }

    private run(y: number, rows: Rows): readonly [number, number] {
        // Where a row of the shape starts and ends, on the curves of its corners.
        const { shape, radii, curve }: Rows = rows;
        if (curve !== undefined) {
            // A row along the first or last edge is measured just inside the contour, whose snapped edges can lie off the rectangle's.
            const level: number = Math.min(Math.max(y, rows.first + NOTHING), rows.last - NOTHING);
            let start: number = Infinity;
            let end: number = -Infinity;
            for (const contour of curve) {
                contour.forEach((point: Point, index: number) => {
                    const next: Point = contour[(index + 1) % contour.length];
                    if ((point[1] <= level) !== (next[1] <= level)) {
                        const x: number = point[0] + (level - point[1]) * (next[0] - point[0]) / (next[1] - point[1]);
                        start = Math.min(start, x);
                        end = Math.max(end, x);
                    }
                });
            }
            return end < start ? [shape.x, shape.x] : [start, end];
        }
        const inset: (rx: number, ry: number, into: number) => number = (rx: number, ry: number, into: number): number =>
            rx <= 0 || ry <= 0 || into >= ry ? 0 : rx * (1 - Math.sqrt(Math.max(0, 1 - ((ry - into) / ry) ** 2)));
        const down: number = y - shape.y;
        const up: number = shape.y + shape.height - y;
        return [shape.x + Math.max(inset(radii[0], radii[1], down), inset(radii[6], radii[7], up)),
            shape.x + shape.width - Math.max(inset(radii[2], radii[3], down), inset(radii[4], radii[5], up))];
    }

    private cumulative(x: number): number {
        // The standard normal distribution, from Abramowitz and Stegun 7.1.26.
        const z: number = Math.abs(x) / Math.SQRT2;
        const t: number = 1 / (1 + 0.3275911 * z);
        const tail: number = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z);
        return x >= 0 ? 1 - tail / 2 : tail / 2;
    }

    private length(list: ReadonlyArray<CssValue>, index: number): number {
        const value: CssValue | undefined = list[index % list.length];
        return value === undefined ? 0 : this.sizes.pixels(value, 0);
    }

    private list(value: CssValue | undefined): ReadonlyArray<CssValue> {
        if (value === undefined) {
            return [];
        }
        return value.kind === "list" && value.separator === "comma" ? value.items : [value];
    }

    private isNone(value: CssValue): boolean {
        return value.kind === "ident" && value.lower === "none";
    }
}
