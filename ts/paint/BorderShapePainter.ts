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
import type { Box, PathData, Point, StrokeStyle } from "../geometry/PathGeometry.js";
import { PathGeometry } from "../geometry/PathGeometry.js";
import type { ShadowMask } from "../geometry/ShadowRaster.js";
import { ShadowRaster } from "../geometry/ShadowRaster.js";
import type { ImageFormats } from "../images/ImageFormats.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import type { Rectangle } from "../pdf/PageCanvas.js";
import { SvgGeometry } from "../svg/SvgGeometry.js";
import { PdfColorSpaces } from "../writer/PdfColorSpaces.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { ImageResource, PdfPage } from "../writer/PdfPage.js";
import type { BorderPainter, Stripe } from "./BorderPainter.js";
import type { ColorOutput } from "./ColorOutput.js";
import type { Shadow } from "./ShadowPainter.js";

export type Clipping = readonly [PathData, boolean];

export interface ShapeRegion {
    path: PathData;
    evenOdd: boolean;
    offset: number;
}

export interface BorderShape {
    first: Clipping;
    second?: Clipping;
    width: number;
    color: CssValue | undefined;
}

interface Field {
    left: number;
    top: number;
    step: number;
    columns: number;
    rows: number;
    along: Float64Array;
    width: Float64Array;
}

const NOTHING: Clipping = [{ verbs: [], points: [] }, false];
const TOLERANCE: number = 0.05;
const GRID: number = 0.01;
const MITER_LIMIT: number = 4;
const SHADOW_SCALE: number = 2;
const FIELD_STEP: number = 0.5;
const FIELD_NODES: number = 200000;
const WIDTH_STEP: number = 0.05;
const FLAT: number = 0.02;

export class BorderShapePainter {

    private readonly borders: BorderPainter;
    private readonly colors: ColorOutput;
    private readonly document: PdfDocument;
    private readonly images: ImageFormats;
    private readonly geometry: SvgGeometry = new SvgGeometry();
    private readonly raster: ShadowRaster = new ShadowRaster();

    constructor(borders: BorderPainter, colors: ColorOutput, document: PdfDocument, images: ImageFormats) {
        this.borders = borders;
        this.colors = colors;
        this.document = document;
        this.images = images;
    }

    static shaped(style: ComputedStyle): boolean {
        const value: CssValue | undefined = style.values["border-shape"];
        return value !== undefined && !(value.kind === "ident" && value.lower === "none");
    }

    resolve(style: ComputedStyle, box: (name: string) => Rectangle, width: number, color: CssValue | undefined, rtl: boolean): BorderShape | undefined {
        // CSS Borders 4 §7.1: a single shape defaults to half-border-box, and of two the first to border-box and the second to padding-box.
        if (!BorderShapePainter.shaped(style)) {
            return undefined;
        }
        const value: CssValue = style.values["border-shape"];
        const items: ReadonlyArray<CssValue> = value.kind === "list" ? value.items : [value];
        const entries: Array<[CssValue, string | undefined]> = [];
        for (const item of items) {
            if (item.kind === "function") {
                entries.push([item, undefined]);
            } else if (item.kind === "ident" && entries.length > 0) {
                entries[entries.length - 1][1] = item.lower;
            }
        }
        const paths: Array<Clipping> = entries.map(([shape, named]: [CssValue, string | undefined], index: number): Clipping => {
            const area: Rectangle = box(named ?? (entries.length === 1 ? "half-border-box" : (index === 0 ? "border-box" : "padding-box")));
            return this.geometry.basicShape(shape, [area.x, area.y, area.width, area.height], rtl) ?? NOTHING;
        });
        const result: BorderShape = { first: paths[0] ?? NOTHING, width, color };
        if (paths.length > 1) {
            result.second = paths[1];
        }
        return result;
    }

    outer(shape: BorderShape): ShapeRegion {
        return { path: shape.first[0], evenOdd: shape.first[1], offset: shape.second === undefined ? shape.width / 2 : 0 };
    }

    inner(shape: BorderShape): ShapeRegion {
        const path: Clipping = shape.second ?? shape.first;
        return { path: path[0], evenOdd: path[1], offset: shape.second === undefined ? -shape.width / 2 : 0 };
    }

    clips(region: ShapeRegion): Array<Clipping> {
        // The clips whose intersection is the area of the path moved out by the offset, or in by a negative one.
        if (region.offset === 0) {
            return [[region.path, region.evenOdd]];
        }
        if (region.offset > 0) {
            return [[this.grown(region), false]];
        }
        return [[region.path, region.evenOdd], this.outside(this.geometry.outlineOf(this.geometry.strokeOutline(region.path, this.stroke(-2 * region.offset), TOLERANCE,
            PathGeometry.IDENTITY3), TOLERANCE, GRID), this.bounds(region))];
    }

    expanded(region: ShapeRegion, offsets: ReadonlyArray<number>): Array<Clipping> {
        // Overflow 4 §3.2: the clip edge moved by the margin of each side, top, right, bottom and left.
        const most: number = Math.max(...offsets);
        const clips: Array<Clipping> = this.clips({ path: region.path, evenOdd: region.evenOdd, offset: region.offset + most });
        if (offsets.some((offset: number) => offset !== most)) {
            const box: Rectangle = this.bounds(region);
            clips.push([this.rectangle({
                x: box.x - offsets[3], y: box.y - offsets[0], width: Math.max(0, box.width + offsets[1] + offsets[3]),
                height: Math.max(0, box.height + offsets[0] + offsets[2])
            }), false]);
        }
        return clips;
    }

    clip(clips: ReadonlyArray<Clipping>, pdf: PdfPage): void {
        for (const [path, evenOdd] of clips) {
            if (path.verbs.length === 0) {
                pdf.content.moveTo(0, 0);
            } else {
                this.geometry.trace(path, pdf.content);
            }
            pdf.content.clip(evenOdd);
        }
    }

    bounds(region: ShapeRegion): Rectangle {
        const path: PathData = region.offset > 0 ? this.grown(region) : region.path;
        const box: Box | undefined = this.geometry.bounds(path, PathGeometry.IDENTITY);
        return box === undefined ? { x: 0, y: 0, width: 0, height: 0 } : { x: box[0], y: box[1], width: box[2], height: box[3] };
    }

    paint(shape: BorderShape, style: ComputedStyle, pdf: PdfPage): void {
        // §7.1: the area between two paths, or a single path stroked with the width of the relevant side, filled with its color.
        const area: Rectangle = this.bounds(this.outer(shape));
        if (area.width <= 0 || area.height <= 0 || (shape.second === undefined && shape.width <= 0)) {
            return;
        }
        const striped: boolean = shape.color?.kind === "function" && shape.color.name.toLowerCase() === "stripes";
        pdf.content.save();
        if (shape.second === undefined) {
            this.clip([[this.geometry.strokeOutline(shape.first[0], this.stroke(shape.width), TOLERANCE, PathGeometry.IDENTITY3), false]], pdf);
        } else {
            this.clip([shape.first, this.outside(this.geometry.outlineOf(shape.second[0], TOLERANCE, GRID, shape.second[1]), area)], pdf);
        }
        if (striped) {
            this.stripes(shape, area, style, pdf);
        } else if (this.colors.fill(shape.color, style, pdf)) {
            pdf.content.rectangle(area.x, area.y, area.width, area.height);
            pdf.content.fill(false);
        }
        pdf.content.restore();
    }

    ink(shadows: ReadonlyArray<Shadow>, shape: BorderShape): Rectangle | undefined {
        const area: Rectangle = this.bounds(this.outer(shape));
        let result: Box | undefined;
        for (const shadow of shadows) {
            if (!shadow.inset) {
                const reach: number = Math.max(0, shadow.spread) * MITER_LIMIT + 1.5 * shadow.blur;
                result = this.geometry.union(result, [area.x + shadow.x - reach, area.y + shadow.y - reach, area.width + 2 * reach, area.height + 2 * reach]);
            }
        }
        return result === undefined ? undefined : { x: result[0], y: result[1], width: result[2], height: result[3] };
    }

    outerShadows(shadows: ReadonlyArray<Shadow>, shape: BorderShape, style: ComputedStyle, pdf: PdfPage): void {
        // §7.1: "An outer box-shadow follows the outside of the outer path", with a stroke of twice the spread; the first one is on top.
        const region: ShapeRegion = this.outer(shape);
        if (region.path.verbs.length === 0) {
            return;
        }
        const casting: PathData = region.offset > 0 ? this.grown(region) : this.geometry.outlineOf(region.path, TOLERANCE, GRID, region.evenOdd);
        for (let index: number = shadows.length - 1; index >= 0; index--) {
            const shadow: Shadow = shadows[index];
            if (shadow.inset) {
                continue;
            }
            const mask: ShadowMask | undefined = this.mask(region, region.offset + shadow.spread, shadow, false);
            if (mask !== undefined) {
                pdf.content.save();
                this.clip([this.outside(casting, { x: mask.left, y: mask.top, width: mask.width / mask.scale, height: mask.height / mask.scale })], pdf);
                this.cast(mask, shadow.color, style, pdf);
                pdf.content.restore();
            }
        }
    }

    innerShadows(shadows: ReadonlyArray<Shadow>, shape: BorderShape, style: ComputedStyle, pdf: PdfPage): void {
        const region: ShapeRegion = this.inner(shape);
        if (region.path.verbs.length === 0) {
            return;
        }
        for (let index: number = shadows.length - 1; index >= 0; index--) {
            const shadow: Shadow = shadows[index];
            if (!shadow.inset) {
                continue;
            }
            const mask: ShadowMask | undefined = this.mask(region, region.offset - shadow.spread, shadow, true);
            if (mask !== undefined) {
                pdf.content.save();
                this.clip(this.clips(region), pdf);
                this.cast(mask, shadow.color, style, pdf);
                pdf.content.restore();
            }
        }
    }

    private mask(region: ShapeRegion, offset: number, shadow: Shadow, inverted: boolean): ShadowMask | undefined {
        const moved: (path: PathData) => PathData = (path: PathData): PathData => this.geometry.transformPath(path, [1, 0, 0, 1, shadow.x, shadow.y]);
        const path: PathData = offset > 0 ? this.grown({ path: region.path, evenOdd: region.evenOdd, offset })
            : this.geometry.outlineOf(region.path, TOLERANCE, GRID, region.evenOdd);
        const box: Box | undefined = this.geometry.bounds(inverted ? region.path : moved(path), PathGeometry.IDENTITY);
        return box === undefined ? undefined : this.raster.mask([moved(path)], Math.max(0, -offset), shadow.blur / 2, SHADOW_SCALE, box, inverted, offset < 0);
    }

    private cast(mask: ShadowMask, color: CssValue | undefined, style: ComputedStyle, pdf: PdfPage): void {
        const resource: ImageResource = this.images.write({ width: mask.width, height: mask.height, bits: 8, channels: 1, pixels: mask.pixels }, PdfColorSpaces.GRAY, true);
        const area: Box = [mask.left, mask.top, mask.width / mask.scale, mask.height / mask.scale];
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        form.content.transform(area[2], 0, 0, -area[3], area[0], area[1] + area[3]);
        form.content.paintXObject(form.useImage(resource));
        this.document.applyMask(pdf, form, area, true, PdfColorSpaces.GRAY);
        if (this.colors.fill(color, style, pdf, 1)) {
            pdf.content.rectangle(area[0], area[1], area[2], area[3]);
            pdf.content.fill(false);
        }
    }

    private stroke(width: number): StrokeStyle {
        return { width, cap: "butt", extension: "miter", shape: "fallback", limit: MITER_LIMIT };
    }

    private grown(region: ShapeRegion): PathData {
        return this.geometry.thickened(this.geometry.outlineOf(region.path, TOLERANCE, GRID, region.evenOdd), this.stroke(2 * region.offset), TOLERANCE);
    }

    private rectangle(box: Rectangle): PathData {
        return {
            verbs: [PathGeometry.MOVE, PathGeometry.LINE, PathGeometry.LINE, PathGeometry.LINE, PathGeometry.CLOSE],
            points: [box.x, box.y, box.x + box.width, box.y, box.x + box.width, box.y + box.height, box.x, box.y + box.height]
        };
    }

    private outside(contours: PathData, area: Rectangle): Clipping {
        // Contours that do not overlap leave what is around them under the even-odd rule with a frame.
        const frame: PathData = this.rectangle({ x: area.x - area.width - 1, y: area.y - area.height - 1, width: 3 * area.width + 2, height: 3 * area.height + 2 });
        return [{ verbs: [...frame.verbs, ...contours.verbs], points: [...frame.points, ...contours.points] }, true];
    }

    private stripes(shape: BorderShape, area: Rectangle, style: ComputedStyle, pdf: PdfPage): void {
        // CSS Borders 4 §2.1: the stripes start at the inner edge, and the width at each point is the total width of the stripes there.
        const field: Field = this.field(shape, area);
        const known: Map<number, ReadonlyArray<Stripe>> = new Map<number, ReadonlyArray<Stripe>>();
        const at: (width: number) => ReadonlyArray<Stripe> = (width: number): ReadonlyArray<Stripe> => {
            const key: number = Math.max(0, Math.round(width / WIDTH_STEP));
            const found: ReadonlyArray<Stripe> = known.get(key) ?? this.borders.stripes(shape.color, key * WIDTH_STEP);
            known.set(key, found);
            return found;
        };
        const entries: ReadonlyArray<Stripe> = at(shape.width);
        let previous: PathData = { verbs: [], points: [] };
        for (let index: number = 0; index < entries.length; index++) {
            const values: Float64Array = new Float64Array(field.along.length);
            for (let node: number = 0; node < values.length; node++) {
                const column: number = node % field.columns;
                const row: number = (node - column) / field.columns;
                if (column === 0 || row === 0 || column === field.columns - 1 || row === field.rows - 1) {
                    values[node] = field.step;
                    continue;
                }
                const width: number = field.width[node];
                const end: number = at(width)[index].end;
                values[node] = field.along[node] - end - (end >= width - WIDTH_STEP ? field.step : 0);
            }
            const contours: PathData = this.contours(field, values);
            pdf.content.save();
            if (contours.verbs.length > 0 && this.colors.fill(entries[index].color, style, pdf)) {
                this.geometry.trace({ verbs: [...contours.verbs, ...previous.verbs], points: [...contours.points, ...previous.points] }, pdf.content);
                pdf.content.fill(true);
            }
            pdf.content.restore();
            previous = contours;
        }
    }

    private field(shape: BorderShape, area: Rectangle): Field {
        // At each node the distance from the inner edge and the width of the border there.
        const step: number = Math.max(FIELD_STEP, Math.sqrt(area.width * area.height / FIELD_NODES));
        const columns: number = Math.ceil(area.width / step) + 5;
        const rows: number = Math.ceil(area.height / step) + 5;
        const field: Field = {
            left: area.x - 2 * step, top: area.y - 2 * step, step, columns, rows, along: new Float64Array(columns * rows), width: new Float64Array(columns * rows)
        };
        const first: Float64Array = this.distances(field, shape.first);
        if (shape.second === undefined) {
            for (let node: number = 0; node < first.length; node++) {
                field.along[node] = first[node] + shape.width / 2;
                field.width[node] = shape.width;
            }
            return field;
        }
        const second: Float64Array = this.distances(field, shape.second);
        for (let node: number = 0; node < first.length; node++) {
            field.along[node] = second[node];
            field.width[node] = second[node] - first[node];
        }
        return field;
    }

    private distances(field: Field, clipping: Clipping): Float64Array {
        // Signed distances to a path, negative inside it.
        const edges: ReadonlyArray<number> = this.geometry.edges(clipping[0], PathGeometry.IDENTITY, TOLERANCE);
        const result: Float64Array = new Float64Array(field.columns * field.rows);
        for (let row: number = 0; row < field.rows; row++) {
            const y: number = field.top + row * field.step;
            const crossings: Array<readonly [number, number]> = [];
            for (let at: number = 0; at < edges.length; at += 4) {
                if ((edges[at + 1] <= y) !== (edges[at + 3] <= y)) {
                    crossings.push([edges[at] + (y - edges[at + 1]) * (edges[at + 2] - edges[at]) / (edges[at + 3] - edges[at + 1]), edges[at + 3] > edges[at + 1] ? 1 : -1]);
                }
            }
            crossings.sort((one: readonly [number, number], other: readonly [number, number]) => one[0] - other[0]);
            let passed: number = 0;
            let winding: number = 0;
            for (let column: number = 0; column < field.columns; column++) {
                const x: number = field.left + column * field.step;
                while (passed < crossings.length && crossings[passed][0] < x) {
                    winding += crossings[passed][1];
                    passed++;
                }
                let nearest: number = Infinity;
                for (let at: number = 0; at < edges.length; at += 4) {
                    const dx: number = edges[at + 2] - edges[at];
                    const dy: number = edges[at + 3] - edges[at + 1];
                    const t: number = Math.max(0, Math.min(1, ((x - edges[at]) * dx + (y - edges[at + 1]) * dy) / (dx * dx + dy * dy)));
                    const awayX: number = x - edges[at] - dx * t;
                    const awayY: number = y - edges[at + 1] - dy * t;
                    nearest = Math.min(nearest, awayX * awayX + awayY * awayY);
                }
                const within: boolean = clipping[1] ? passed % 2 === 1 : winding !== 0;
                result[row * field.columns + column] = (within ? -1 : 1) * Math.sqrt(nearest);
            }
        }
        return result;
    }

    private contours(field: Field, values: Float64Array): PathData {
        // The boundary of where the values are negative, linear over the two triangles of each cell, which leaves no ambiguous case.
        const count: number = values.length;
        const following: Map<number, number> = new Map<number, number>();
        const points: Map<number, Point> = new Map<number, Point>();
        const crossing: (one: number, other: number) => number = (one: number, other: number): number => {
            const low: number = Math.min(one, other);
            const high: number = Math.max(one, other);
            const key: number = low * count + high;
            if (!points.has(key)) {
                const t: number = values[low] / (values[low] - values[high]);
                const x: number = low % field.columns;
                const y: number = (low - x) / field.columns;
                const dx: number = high % field.columns - x;
                const dy: number = (high - high % field.columns) / field.columns - y;
                points.set(key, [field.left + (x + dx * t) * field.step, field.top + (y + dy * t) * field.step]);
            }
            return key;
        };
        const triangle: (corners: ReadonlyArray<number>) => void = (corners: ReadonlyArray<number>): void => {
            let start: number = -1;
            let end: number = -1;
            for (let index: number = 0; index < 3; index++) {
                const from: number = corners[index];
                const to: number = corners[(index + 1) % 3];
                if (values[from] < 0 && values[to] >= 0) {
                    start = crossing(from, to);
                } else if (values[from] >= 0 && values[to] < 0) {
                    end = crossing(from, to);
                }
            }
            if (start >= 0 && end >= 0) {
                following.set(start, end);
            }
        };
        for (let row: number = 0; row + 1 < field.rows; row++) {
            for (let column: number = 0; column + 1 < field.columns; column++) {
                const node: number = row * field.columns + column;
                triangle([node, node + 1, node + field.columns + 1]);
                triangle([node, node + field.columns + 1, node + field.columns]);
            }
        }
        const result: PathData = { verbs: [], points: [] };
        while (following.size > 0) {
            const first: number = following.keys().next().value as number;
            const loop: Array<Point> = [];
            let key: number | undefined = first;
            while (key !== undefined && following.has(key)) {
                loop.push(points.get(key) as Point);
                const next: number = following.get(key) as number;
                following.delete(key);
                key = next;
            }
            this.simplified(loop).forEach((point: Point, index: number) => {
                result.verbs.push(index === 0 ? PathGeometry.MOVE : PathGeometry.LINE);
                result.points.push(point[0], point[1]);
            });
            result.verbs.push(PathGeometry.CLOSE);
        }
        return result;
    }

    private simplified(loop: ReadonlyArray<Point>): Array<Point> {
        const kept: Array<Point> = [loop[0]];
        let skipped: Array<Point> = [];
        for (let index: number = 1; index < loop.length; index++) {
            const from: Point = kept[kept.length - 1];
            const to: Point = loop[(index + 1) % loop.length];
            skipped.push(loop[index]);
            const length: number = Math.hypot(to[0] - from[0], to[1] - from[1]);
            if (length === 0 || skipped.some((point: Point) => Math.abs((to[0] - from[0]) * (point[1] - from[1]) - (to[1] - from[1]) * (point[0] - from[0])) > FLAT * length)) {
                kept.push(loop[index]);
                skipped = [];
            }
        }
        return kept;
    }
}
