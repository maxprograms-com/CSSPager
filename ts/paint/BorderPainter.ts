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
import type { PdfPage } from "../writer/PdfPage.js";
import type { ColorOutput } from "./ColorOutput.js";
import type { CornerRadii, Corners } from "./CornerContour.js";
import { CornerContour } from "./CornerContour.js";

export type PhysicalSides = readonly [number, number, number, number];

export interface Stripe {
    end: number;
    color: CssValue | undefined;
}

const TOP: number = 0;
const RIGHT: number = 1;
const BOTTOM: number = 2;
const LEFT: number = 3;
const ROUND_CAP: number = 1;
const BUTT_CAP: number = 0;
const DASH: number = 3;
const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const KAPPA: number = 4 / 3 * (Math.SQRT2 - 1);
const WHOLE: ReadonlyArray<readonly [number, number]> = [[0, 1]];

export class BorderPainter {

    private readonly colors: ColorOutput;
    private readonly sizes: BoxSizes;

    constructor(colors: ColorOutput, sizes: BoxSizes) {
        this.colors = colors;
        this.sizes = sizes;
    }

    paint(rectangle: Rectangle, widths: PhysicalSides, styles: ReadonlyArray<string>, colors: ReadonlyArray<CssValue | undefined>, style: ComputedStyle, pdf: PdfPage,
        corners: Corners = CornerContour.NONE): void {
        // CSS Backgrounds 3 §4.4: where two sides meet, the transition between them is on the line from the outer corner to
        // the inner corner.
        const done: Set<number> = new Set<number>();
        for (let side: number = 0; side < 4; side++) {
            const line: string = styles[side];
            if (done.has(side) || widths[side] <= 0 || line === "none" || line === "hidden") {
                continue;
            }
            // Sides that paint alike are clipped as one, since cut apart their antialiased edges leave a seam along the transition.
            const together: Array<number> = [0, 1, 2, 3].filter((other: number) => other === side
                || (other > side && widths[other] > 0 && this.alike(side, other, styles, colors)));
            pdf.content.save();
            for (const member of together) {
                this.region(rectangle, widths, corners, member, pdf);
                done.add(member);
            }
            pdf.content.clip(false);
            // The widest side has some of every stripe that any of them has.
            const widest: number = together.reduce((best: number, member: number) => widths[member] > widths[best] ? member : best);
            this.side(rectangle, widths, corners, widest, line, colors[widest], style, pdf);
            pdf.content.restore();
        }
    }

    private alike(first: number, second: number, styles: ReadonlyArray<string>, colors: ReadonlyArray<CssValue | undefined>): boolean {
        const line: string = styles[first];
        if (line !== styles[second] || line === "dashed" || line === "dotted") {
            return false;
        }
        // The 3D styles shade the top and left sides one way and the others the opposite way.
        if (line !== "solid" && line !== "double" && (first === TOP || first === LEFT) !== (second === TOP || second === LEFT)) {
            return false;
        }
        return JSON.stringify(colors[first]) === JSON.stringify(colors[second]);
    }

    inner(rectangle: Rectangle, insets: PhysicalSides, corners: Corners): readonly [Rectangle, Corners] {
        // CSS Backgrounds 3 §4.2: the inner radii are the outer ones less the border widths, never below zero.
        const inside: Rectangle = {
            x: rectangle.x + insets[LEFT], y: rectangle.y + insets[TOP], width: Math.max(0, rectangle.width - insets[LEFT] - insets[RIGHT]),
            height: Math.max(0, rectangle.height - insets[TOP] - insets[BOTTOM])
        };
        const radii: CornerRadii = corners.radii;
        const reduced: CornerRadii = [
            Math.max(0, radii[0] - insets[LEFT]), Math.max(0, radii[1] - insets[TOP]), Math.max(0, radii[2] - insets[RIGHT]), Math.max(0, radii[3] - insets[TOP]),
            Math.max(0, radii[4] - insets[RIGHT]), Math.max(0, radii[5] - insets[BOTTOM]), Math.max(0, radii[6] - insets[LEFT]), Math.max(0, radii[7] - insets[BOTTOM])
        ];
        return [inside, { radii: reduced, shapes: corners.shapes, outer: corners.outer ?? { rectangle, radii } }];
    }

    shape(rectangle: Rectangle, corners: Corners, pdf: PdfPage): void {
        // ISO 32000-2 §10.7.4: a fill or a clip takes every pixel its boundary passes through, so "A zero-width or zero-height rectangle paints a line
        // 1 pixel wide"; a shape with no area is a single-point subpath instead, which §8.5.3.3.1 disregards and the next m or re overrides.
        if (rectangle.width <= 0 || rectangle.height <= 0) {
            pdf.content.moveTo(rectangle.x, rectangle.y);
            return;
        }
        if (CornerContour.curved(corners)) {
            const contours: ReadonlyArray<ReadonlyArray<Point>> = CornerContour.contours(rectangle, corners);
            if (contours.length === 0) {
                pdf.content.moveTo(rectangle.x, rectangle.y);
                return;
            }
            for (const contour of contours) {
                this.outline(contour, pdf);
            }
        } else if (corners.radii.every((radius: number) => radius === 0)) {
            pdf.content.rectangle(rectangle.x, rectangle.y, rectangle.width, rectangle.height);
        } else {
            pdf.content.roundedRectangle(rectangle.x, rectangle.y, rectangle.width, rectangle.height, corners.radii);
        }
    }

    stripes(color: CssValue | undefined, width: number): ReadonlyArray<Stripe> {
        // CSS Images 4 §4: each entry's end along the paint line, one for every entry, those of no thickness at a given width included.
        if (color?.kind !== "function" || color.name.toLowerCase() !== "stripes") {
            return [{ end: width, color }];
        }
        const entries: ReadonlyArray<readonly [CssValue | undefined, CssValue | undefined]> = color.args.map((argument: CssValue) => {
            const items: ReadonlyArray<CssValue> = argument.kind === "list" && argument.separator === "space" ? argument.items : [argument];
            const size: CssValue | undefined = items.find((item: CssValue) => item.kind === "length" || item.kind === "percentage" || item.kind === "dimension" || item.kind === "number"
                || item.kind === "calc");
            return [items.find((item: CssValue) => item !== size), size];
        });
        const flex: (size: CssValue | undefined) => number | undefined = (size: CssValue | undefined): number | undefined =>
            size === undefined ? 1 : (size.kind === "dimension" && size.unit === "fr" ? size.value : undefined);
        let fixed: number = 0;
        let share: number = 0;
        for (const [, size] of entries) {
            const part: number | undefined = flex(size);
            if (part === undefined) {
                fixed += this.sizes.pixels(size as CssValue, width);
            } else {
                share += part;
            }
        }
        const free: number = Math.max(0, width - fixed) * Math.min(1, share);
        let start: number = 0;
        return entries.map(([ink, size]: readonly [CssValue | undefined, CssValue | undefined]): Stripe => {
            const part: number | undefined = flex(size);
            start = Math.min(width, start + (part === undefined ? this.sizes.pixels(size as CssValue, width) : (share > 0 ? free * part / share : 0)));
            return { end: start, color: ink };
        });
    }

    private side(rectangle: Rectangle, widths: PhysicalSides, corners: Corners, side: number, line: string, color: CssValue | undefined, style: ComputedStyle,
        pdf: PdfPage): void {
        // CSS Borders 4 §2.1: stripes start at the padding edge, and "The border width at each point defines the total width of the stripes at
        // that point", so each boundary has its own depth at each side of a corner.
        const stripes: ReadonlyArray<ReadonlyArray<Stripe>> = widths.map((width: number): ReadonlyArray<Stripe> => this.stripes(color, width));
        const count: number = stripes[side].length;
        const darkFirst: boolean = side === TOP || side === LEFT;
        for (let index: number = 0; index < count; index++) {
            // Depths from the outer edge, as fractions of each side's width.
            const near: Array<number> = widths.map((width: number, at: number) => width > 0 ? 1 - stripes[at][index].end / width : 0);
            const far: Array<number> = widths.map((width: number, at: number) => width > 0 ? 1 - (index === 0 ? 0 : stripes[at][index - 1].end) / width : 1);
            if (far[side] <= near[side]) {
                continue;
            }
            const ink: CssValue | undefined = stripes[side][index].color;
            const parts: (lines: ReadonlyArray<readonly [number, number]>, shade: CssValue | undefined) => void =
                (lines: ReadonlyArray<readonly [number, number]>, shade: CssValue | undefined): void => {
                    for (const [from, to] of lines) {
                        if (Math.min(to, far[side]) > Math.max(from, near[side])) {
                            const outer: PhysicalSides = this.depths(widths, near, far, from);
                            const inner: PhysicalSides = this.depths(widths, near, far, to);
                            this.band(rectangle, outer, inner, corners, shade, style, pdf);
                        }
                    }
                };
            switch (line) {
                case "double":
                    parts([[0, 1 / 3], [2 / 3, 1]], ink);
                    break;
                case "dotted":
                case "dashed":
                    pdf.content.save();
                    if (count > 1) {
                        const outer: readonly [Rectangle, Corners] = this.inner(rectangle, this.depths(widths, near, far, 0), corners);
                        const inner: readonly [Rectangle, Corners] = this.inner(rectangle, this.depths(widths, near, far, 1), corners);
                        this.shape(outer[0], outer[1], pdf);
                        this.shape(inner[0], inner[1], pdf);
                        pdf.content.clip(true);
                    }
                    this.stroked(rectangle, widths, corners, side, line === "dotted", ink, style, pdf);
                    pdf.content.restore();
                    break;
                case "groove":
                case "ridge":
                    parts([[0, 1 / 2]], this.colors.shaded(ink, style, darkFirst !== (line === "groove")));
                    parts([[1 / 2, 1]], this.colors.shaded(ink, style, darkFirst === (line === "groove")));
                    break;
                case "inset":
                case "outset":
                    parts(WHOLE, this.colors.shaded(ink, style, darkFirst !== (line === "inset")));
                    break;
                default:
                    parts(WHOLE, ink);
                    break;
            }
        }
    }

    private depths(widths: PhysicalSides, near: ReadonlyArray<number>, far: ReadonlyArray<number>, fraction: number): PhysicalSides {
        // A part of a line style, held between the depths of the stripe on each side.
        const depth: (side: number) => number = (side: number): number => widths[side] * Math.min(far[side], Math.max(near[side], fraction));
        return [depth(TOP), depth(RIGHT), depth(BOTTOM), depth(LEFT)];
    }

    private outline(points: ReadonlyArray<Point>, pdf: PdfPage): void {
        points.forEach((point: Point, index: number) => {
            if (index === 0) {
                pdf.content.moveTo(point[0], point[1]);
            } else {
                pdf.content.lineTo(point[0], point[1]);
            }
        });
        if (points.length > 0) {
            pdf.content.closePath();
        }
    }

    private region(rectangle: Rectangle, widths: PhysicalSides, corners: Corners, side: number, pdf: PdfPage): void {
        if (CornerContour.curved(corners)) {
            // A shaped corner reaches anywhere in its box, so each side takes the wedge to the middle of the box.
            const [inside, reduced]: readonly [Rectangle, Corners] = this.inner(rectangle, widths, corners);
            const line: ReadonlyArray<Point> = CornerContour.side(inside, reduced, side);
            const right: number = rectangle.x + rectangle.width;
            const bottom: number = rectangle.y + rectangle.height;
            const tips: ReadonlyArray<Point> = [[rectangle.x, rectangle.y], [right, rectangle.y], [right, bottom], [rectangle.x, bottom]];
            this.outline([tips[side], tips[(side + 1) % 4], line[line.length - 1], [rectangle.x + rectangle.width / 2, rectangle.y + rectangle.height / 2], line[0]], pdf);
            return;
        }
        const radii: CornerRadii = corners.radii;
        const x: number = rectangle.x;
        const y: number = rectangle.y;
        const right: number = x + rectangle.width;
        const bottom: number = y + rectangle.height;
        // A curve reaches deeper than the border widths, so the transition line goes on to the far side of the corner's curve.
        const reach: (corner: number, across: number, down: number) => number = (corner: number, across: number, down: number): number => {
            const factor: number = Math.min(across > 0 ? radii[corner * 2] / across : Infinity, down > 0 ? radii[corner * 2 + 1] / down : Infinity);
            return Number.isFinite(factor) ? Math.max(1, factor) : 1;
        };
        const first: number = reach(0, widths[LEFT], widths[TOP]);
        const second: number = reach(1, widths[RIGHT], widths[TOP]);
        const third: number = reach(2, widths[RIGHT], widths[BOTTOM]);
        const fourth: number = reach(3, widths[LEFT], widths[BOTTOM]);
        const topLeft: Point = [x + widths[LEFT] * first, y + widths[TOP] * first];
        const topRight: Point = [right - widths[RIGHT] * second, y + widths[TOP] * second];
        const bottomRight: Point = [right - widths[RIGHT] * third, bottom - widths[BOTTOM] * third];
        const bottomLeft: Point = [x + widths[LEFT] * fourth, bottom - widths[BOTTOM] * fourth];
        const trapezoids: ReadonlyArray<ReadonlyArray<Point>> = [
            [[x, y], [right, y], topRight, topLeft],
            [[right, y], [right, bottom], bottomRight, topRight],
            [[right, bottom], [x, bottom], bottomLeft, bottomRight],
            [[x, bottom], [x, y], topLeft, bottomLeft]
        ];
        this.outline(trapezoids[side], pdf);
    }

    private band(rectangle: Rectangle, from: PhysicalSides, to: PhysicalSides, corners: Corners, color: CssValue | undefined, style: ComputedStyle, pdf: PdfPage): void {
        pdf.content.save();
        if (this.colors.fill(color, style, pdf)) {
            const outer: readonly [Rectangle, Corners] = this.inner(rectangle, from, corners);
            const inner: readonly [Rectangle, Corners] = this.inner(rectangle, to, corners);
            this.shape(outer[0], outer[1], pdf);
            this.shape(inner[0], inner[1], pdf);
            pdf.content.fill(true);
        }
        pdf.content.restore();
    }

    private stroked(rectangle: Rectangle, widths: PhysicalSides, corners: Corners, side: number, dotted: boolean, color: CssValue | undefined, style: ComputedStyle,
        pdf: PdfPage): void {
        const width: number = widths[side];
        pdf.content.save();
        if (this.colors.stroke(color, style, pdf)) {
            if (corners.radii.some((radius: number) => radius > 0)) {
                // One stroke width does not follow a corner between sides of different widths, so the border's ring ends it.
                const inside: readonly [Rectangle, Corners] = this.inner(rectangle, widths, corners);
                this.shape(rectangle, corners, pdf);
                this.shape(inside[0], inside[1], pdf);
                pdf.content.clip(true);
            }
            pdf.content.lineWidth(width);
            pdf.content.lineCap(dotted ? ROUND_CAP : BUTT_CAP);
            pdf.content.dash(dotted ? [0, 2 * width] : [DASH * width, DASH * width], 0);
            const middle: readonly [Rectangle, Corners] = this.inner(rectangle, [widths[TOP] / 2, widths[RIGHT] / 2, widths[BOTTOM] / 2, widths[LEFT] / 2], corners);
            if (CornerContour.curved(corners)) {
                CornerContour.side(middle[0], middle[1], side).forEach((point: Point, index: number) => {
                    if (index === 0) {
                        pdf.content.moveTo(point[0], point[1]);
                    } else {
                        pdf.content.lineTo(point[0], point[1]);
                    }
                });
            } else {
                this.sidePath(middle[0], middle[1].radii, widths, side, dotted, pdf);
            }
            pdf.content.stroke();
        }
        pdf.content.restore();
    }

    private sidePath(middle: Rectangle, radii: CornerRadii, widths: PhysicalSides, side: number, dotted: boolean, pdf: PdfPage): void {
        // This side's line only, through both corners, which the region cuts at the transition, since the others have their
        // own width and dashes. At a square corner a dash starts at the outer edge, and a dot where it stays whole.
        const right: number = middle.x + middle.width;
        const bottom: number = middle.y + middle.height;
        const corners: ReadonlyArray<readonly [number, number]> = [[middle.x, middle.y], [right, middle.y], [right, bottom], [middle.x, bottom]];
        const next: number = (side + 1) % 4;
        const previous: number = (side + 3) % 4;
        const along: readonly [number, number] = DIRECTIONS[side];
        const reach: (corner: number, direction: readonly [number, number]) => number = (corner: number, direction: readonly [number, number]): number =>
            radii[corner * 2 + (direction[0] !== 0 ? 0 : 1)];
        const start: readonly [number, number] = corners[side];
        const end: readonly [number, number] = corners[next];
        const entering: number = reach(side, DIRECTIONS[previous]);
        const leaving: number = reach(side, along);
        if (entering > 0 || leaving > 0) {
            pdf.content.moveTo(start[0] - DIRECTIONS[previous][0] * entering, start[1] - DIRECTIONS[previous][1] * entering);
            this.quarter(start, DIRECTIONS[previous], entering, along, leaving, pdf);
        } else {
            const shift: number = dotted ? Math.hypot(widths[previous], widths[side]) / 2 : -widths[previous] / 2;
            pdf.content.moveTo(start[0] + along[0] * shift, start[1] + along[1] * shift);
        }
        const arriving: number = reach(next, along);
        const exiting: number = reach(next, DIRECTIONS[next]);
        if (arriving > 0 || exiting > 0) {
            pdf.content.lineTo(end[0] - along[0] * arriving, end[1] - along[1] * arriving);
            this.quarter(end, along, arriving, DIRECTIONS[next], exiting, pdf);
        } else {
            const shift: number = dotted ? -Math.hypot(widths[next], widths[side]) / 2 : widths[next] / 2;
            pdf.content.lineTo(end[0] + along[0] * shift, end[1] + along[1] * shift);
        }
    }

    private quarter(corner: readonly [number, number], from: readonly [number, number], fromRadius: number, to: readonly [number, number], toRadius: number, pdf: PdfPage): void {
        const x: number = corner[0] + to[0] * toRadius;
        const y: number = corner[1] + to[1] * toRadius;
        pdf.content.curveTo(corner[0] - from[0] * fromRadius * (1 - KAPPA), corner[1] - from[1] * fromRadius * (1 - KAPPA),
            x - to[0] * toRadius * KAPPA, y - to[1] * toRadius * KAPPA, x, y);
    }
}
