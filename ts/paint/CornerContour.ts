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

import type { Box, PathData, Point } from "../geometry/PathGeometry.js";
import { PathGeometry } from "../geometry/PathGeometry.js";
import type { Rectangle } from "../pdf/PageCanvas.js";

export type CornerRadii = readonly [number, number, number, number, number, number, number, number];

export type CornerShapes = readonly [number, number, number, number];

export interface Shaped {
    rectangle: Rectangle;
    radii: CornerRadii;
}

export interface Corners {
    radii: CornerRadii;
    shapes: CornerShapes;
    outer?: Shaped;
}

const STEPS: number = 32;
const HALVINGS: number = 40;
const NO_AREA: number = 1e-9;
const PARALLEL: number = 1e-9;
const ON_EDGE: number = 1e-6;
const TOLERANCE: number = 0.05;
const GRID: number = 0.01;
const V3: ReadonlyArray<Point> = [[0, 1], [-1, 0], [0, -1], [1, 0]];
const V2: ReadonlyArray<Point> = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export class CornerContour {

    static readonly NONE: Corners = { radii: [0, 0, 0, 0, 0, 0, 0, 0], shapes: [1, 1, 1, 1] };

    private static readonly geometry: PathGeometry = new PathGeometry();

    static curved(corners: Corners): boolean {
        const radii: CornerRadii = corners.outer?.radii ?? corners.radii;
        return corners.shapes.some((shape: number, corner: number) => shape !== 1 && radii[2 * corner] > 0 && radii[2 * corner + 1] > 0);
    }

    static contours(edge: Rectangle, corners: Corners): Array<Array<Point>> {
        // CSS Borders 4 §3.9.4: the path traces the target rectangle, and each corner is clipped out of it.
        const border: Rectangle = corners.outer?.rectangle ?? edge;
        const tips: ReadonlyArray<Point> = [0, 1, 2, 3].map((corner: number): Point => CornerContour.tip(edge, corner));
        const curves: ReadonlyArray<ReadonlyArray<Point>> = CornerContour.curves(edge, corners);
        if (curves.every((curve: ReadonlyArray<Point>) => curve.length === 0)) {
            return [[...tips]];
        }
        const path: PathData = { verbs: [], points: [] };
        CornerContour.ring(tips, path);
        const far: number = border.width + border.height + edge.width + edge.height + 1;
        curves.forEach((curve: ReadonlyArray<Point>, corner: number) => {
            if (curve.length === 0) {
                return;
            }
            // What is clipped out reaches beyond the rectangle on the corner's side of the curve.
            const first: Point = curve[0];
            const last: Point = curve[curve.length - 1];
            const after: Point = [last[0] - V3[corner][0] * far, last[1] - V3[corner][1] * far];
            const before: Point = [first[0] - V2[corner][0] * far, first[1] - V2[corner][1] * far];
            const beyond: number = (before[0] - after[0]) * -V2[corner][0] + (before[1] - after[1]) * -V2[corner][1];
            CornerContour.ring([...curve, after, [after[0] - V2[corner][0] * beyond, after[1] - V2[corner][1] * beyond], before], path);
        });
        const result: Array<Array<Point>> = [];
        const cut: PathData = CornerContour.geometry.differenceOf(path, TOLERANCE, GRID);
        let at: number = 0;
        for (const verb of cut.verbs) {
            if (verb === PathGeometry.CLOSE) {
                continue;
            }
            if (verb === PathGeometry.MOVE) {
                result.push([]);
            }
            result[result.length - 1].push([cut.points[at], cut.points[at + 1]]);
            at += 2;
        }
        return result;
    }

    static path(edge: Rectangle, corners: Corners): PathData {
        const path: PathData = { verbs: [], points: [] };
        for (const contour of CornerContour.contours(edge, corners)) {
            CornerContour.ring(contour, path);
        }
        return path;
    }

    static side(edge: Rectangle, corners: Corners, side: number): Array<Point> {
        const curves: ReadonlyArray<ReadonlyArray<Point>> = CornerContour.curves(edge, corners);
        // A corner with nothing left inside the edge still ends the side, at the corner of the edge.
        const whole: (corner: number) => ReadonlyArray<Point> = (corner: number): ReadonlyArray<Point> => {
            const kept: ReadonlyArray<Point> = CornerContour.trimmed(curves[corner], edge);
            return kept.length > 0 ? kept : [CornerContour.tip(edge, corner)];
        };
        const before: ReadonlyArray<Point> = whole(side);
        const after: ReadonlyArray<Point> = whole((side + 1) % 4);
        return [...before.slice(Math.floor(before.length / 2)), ...after.slice(0, Math.floor(after.length / 2) + 1)];
    }

    static meets(contours: ReadonlyArray<ReadonlyArray<Point>>, box: Box, solid: boolean): boolean {
        const clip: Rectangle = { x: box[0], y: box[1], width: box[2], height: box[3] };
        let area: number = 0;
        let touched: boolean = false;
        for (const contour of contours) {
            const common: Array<Point> = CornerContour.within(contour, clip);
            touched = touched || common.length > 0;
            area += CornerContour.area(common);
        }
        return solid ? Math.abs(area) > NO_AREA : touched;
    }

    static halfCorner(shape: number): number {
        // CSS Borders 4 §3.9.6, the normalized superellipse half corner.
        if (!Number.isFinite(shape)) {
            return shape < 0 ? 0 : 1;
        }
        const convex: number = 0.5 ** (0.5 ** Math.abs(shape));
        return shape < 0 ? 1 - convex : convex;
    }

    static oppositeScale(width: number, height: number, radii: CornerRadii, shapes: CornerShapes): number {
        // CSS Borders 4 §3.9.5 constrains the radii "When concave corner-shape values are present (the superellipse parameter is negative)".
        if (!shapes.some((shape: number) => shape < 0)) {
            return 1;
        }
        const hulls: ReadonlyArray<ReadonlyArray<Point>> = shapes.map((shape: number, corner: number): Array<Point> => {
            const across: number = radii[2 * corner];
            const down: number = radii[2 * corner + 1];
            if (across <= 0 || down <= 0) {
                return [];
            }
            const tip: Point = CornerContour.tip({ x: 0, y: 0, width, height }, corner);
            const horizontal: boolean = V2[corner][0] !== 0;
            const first: number = horizontal ? across : down;
            const second: number = horizontal ? down : across;
            const start: Point = [tip[0] + V3[corner][0] * second, tip[1] + V3[corner][1] * second];
            const end: Point = [tip[0] + V2[corner][0] * first, tip[1] + V2[corner][1] * first];
            const center: Point = [start[0] + end[0] - tip[0], start[1] + end[1] - tip[1]];
            return CornerContour.hull(shape).map((point: Point): Point => CornerContour.mapped(point[0], point[1], start, end, center));
        });
        return Math.min(1, CornerContour.apart(hulls[0], hulls[2]), CornerContour.apart(hulls[1], hulls[3]));
    }

    private static hull(shape: number): Array<Point> {
        if (shape >= 0) {
            return [[1, 1], [1, 0], [0, 1]];
        }
        // The tangent at the half corner point (h, h), square to the diagonal, meets the axes at 2h.
        const half: number = CornerContour.halfCorner(shape);
        return [[1, 1], [1, 0], [2 * half, 0], [0, 2 * half], [0, 1]];
    }

    private static apart(first: ReadonlyArray<Point>, second: ReadonlyArray<Point>): number {
        if (first.length === 0 || second.length === 0 || !CornerContour.cross(first, second)) {
            return 1;
        }
        const scaled: (polygon: ReadonlyArray<Point>, factor: number) => Array<Point> = (polygon: ReadonlyArray<Point>, factor: number): Array<Point> =>
            polygon.map((point: Point): Point => [polygon[0][0] + (point[0] - polygon[0][0]) * factor, polygon[0][1] + (point[1] - polygon[0][1]) * factor]);
        let low: number = 0;
        let high: number = 1;
        for (let step: number = 0; step < HALVINGS; step++) {
            const middle: number = (low + high) / 2;
            if (CornerContour.cross(scaled(first, middle), scaled(second, middle))) {
                high = middle;
            } else {
                low = middle;
            }
        }
        return low;
    }

    private static cross(first: ReadonlyArray<Point>, second: ReadonlyArray<Point>): boolean {
        const turn: (a: Point, b: Point, c: Point) => number = (a: Point, b: Point, c: Point): number =>
            (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        const crossed: boolean = first.some((a: Point, index: number) => {
            const b: Point = first[(index + 1) % first.length];
            return second.some((c: Point, other: number) => {
                const d: Point = second[(other + 1) % second.length];
                return turn(a, b, c) * turn(a, b, d) < -NO_AREA && turn(c, d, a) * turn(c, d, b) < -NO_AREA;
            });
        });
        return crossed || CornerContour.inside(first[0], second) || CornerContour.inside(second[0], first);
    }

    private static inside(point: Point, polygon: ReadonlyArray<Point>): boolean {
        let within: boolean = false;
        polygon.forEach((a: Point, index: number) => {
            const b: Point = polygon[(index + 1) % polygon.length];
            if ((a[1] > point[1]) !== (b[1] > point[1]) && point[0] < a[0] + (point[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) {
                within = !within;
            }
        });
        return within;
    }

    private static curves(edge: Rectangle, corners: Corners): Array<Array<Point>> {
        // The border contour path of §3.9.4, from the border box and the signed insets of the edge wanted from it, positive inward.
        const outer: Shaped = corners.outer ?? { rectangle: edge, radii: corners.radii };
        const border: Rectangle = outer.rectangle;
        const top: number = edge.y - border.y;
        const left: number = edge.x - border.x;
        const right: number = border.x + border.width - edge.x - edge.width;
        const bottom: number = border.y + border.height - edge.y - edge.height;
        return corners.shapes.map((shape: number, corner: number): Array<Point> => {
            const across: number = outer.radii[2 * corner];
            const down: number = outer.radii[2 * corner + 1];
            if (across <= 0 || down <= 0 || shape === Infinity) {
                return [];
            }
            const coverage: number = 2 * Math.min(across / border.width, down / border.height);
            // The inset that stands for the outset-adjusted border radius of §3.3.
            const adjusted: (radius: number, inset: number) => number = (radius: number, inset: number): number => {
                const outset: number = -inset;
                return radius > outset || coverage > 1 ? inset : -outset * (1 - (1 - radius / outset) ** 3 * (1 - coverage ** 3));
            };
            const insetX: number = adjusted(across, corner === 0 || corner === 3 ? left : right);
            const insetY: number = adjusted(down, corner < 2 ? top : bottom);
            const horizontal: boolean = V2[corner][0] !== 0;
            const startRadius: number = horizontal ? across : down;
            const endRadius: number = horizontal ? down : across;
            const startInset: number = horizontal ? insetX : insetY;
            const endInset: number = horizontal ? insetY : insetX;
            const tip: Point = CornerContour.tip(edge, corner);
            if (startInset < -ON_EDGE || endInset < -ON_EDGE) {
                return CornerContour.clipOut(startRadius, endRadius, startInset, endInset, tip, V3[corner], V2[corner], shape);
            }
            const original: Point = [tip[0] - V3[corner][0] * endInset - V2[corner][0] * startInset, tip[1] - V3[corner][1] * endInset - V2[corner][1] * startInset];
            // The orientations of §3.9.4 count from the top right corner.
            return CornerContour.addCorner(startRadius, endRadius, startInset, endInset, original, V3[corner], V2[corner], (corner + 3) % 4, shape);
        });
    }

    private static addCorner(startRadius: number, endRadius: number, startThickness: number, endThickness: number, original: Point, v3: Point, v2: Point,
        orientation: number, curvature: number): Array<Point> {
        // CSS Borders 4 §3.9.4, "add corner to path"; the caller cuts the curve at the rectangle it is trimmed by.
        const offset: (from: Point, along: number, across: number, thickness: number) => Point = (from: Point, along: number, across: number, thickness: number): Point => {
            const length: number = Math.hypot(along, across);
            return [from[0] + (v3[0] * along + v2[0] * across) * thickness / length, from[1] + (v3[1] * along + v2[1] * across) * thickness / length];
        };
        const cornerStart: Point = [original[0] + v3[0] * endRadius, original[1] + v3[1] * endRadius];
        const cornerEnd: Point = [original[0] + v2[0] * startRadius, original[1] + v2[1] * startRadius];
        if (curvature === -Infinity) {
            // The spec's lines are not offset at all, against §3.7: "a linearly increasing distance" between unequal widths.
            const thickness: number = startThickness + (endThickness - startThickness) * startRadius / (startRadius + endRadius);
            const vertex: Point = [cornerStart[0] + v2[0] * (startRadius + thickness) + v3[0] * thickness,
                cornerStart[1] + v2[1] * (startRadius + thickness) + v3[1] * thickness];
            return [offset(cornerStart, 1, 0, startThickness), vertex, offset(cornerEnd, 0, 1, endThickness)];
        }
        const control: number = CornerContour.halfCorner(Math.max(-1, Math.min(1, curvature))) * 2 - 0.5;
        const start: Point = offset(cornerStart, 1 - control, control, startThickness);
        const end: Point = offset(cornerEnd, control, 1 - control, endThickness);
        const left: number = Math.min(start[0], end[0]);
        const top: number = Math.min(start[1], end[1]);
        const width: number = Math.abs(end[0] - start[0]);
        const height: number = Math.abs(end[1] - start[1]);
        const exponent: number = 2 * 0.5 ** Math.abs(curvature);
        const points: Array<Point> = [];
        // T = sin² spreads the points along a curve that is steep at its ends.
        for (let step: number = 0; step <= STEPS; step++) {
            const angle: number = step / STEPS * Math.PI / 2;
            const a: number = Math.sin(angle) ** exponent;
            const b: number = 1 - Math.cos(angle) ** exponent;
            let x: number = (curvature > 0 ? a : b) - 0.5;
            let y: number = (curvature > 0 ? b : a) - 0.5;
            for (let turn: number = 0; turn < orientation; turn++) {
                [x, y] = [-y, x];
            }
            points.push([left + (x + 0.5) * width, top + (y + 0.5) * height]);
        }
        return points;
    }

    private static clipOut(startRadius: number, endRadius: number, startInset: number, endInset: number, target: Point, v3: Point, v2: Point, shape: number): Array<Point> {
        // The published §3.9.4 trims an outset contour away entirely, so an outset follows the draft's "corner clip-out path".
        const moved: (from: Point, vector: Point, length: number) => Point = (from: Point, vector: Point, length: number): Point =>
            [from[0] + vector[0] * length, from[1] + vector[1] * length];
        const original: Point = moved(moved(target, v3, -endInset), v2, -startInset);
        const half: number = CornerContour.halfCorner(shape);
        const control: number = Math.max(0, Math.min(1, half / (Math.SQRT2 - 1) - Math.SQRT1_2));
        const difference: number = Math.max(-startRadius, Math.min(endRadius, endInset - startInset));
        if (shape <= 0 && (difference === -startRadius || difference === endRadius)) {
            return [];
        }
        let startControl: number = control;
        let endControl: number = control;
        if (difference !== 0) {
            const root: number = Math.sqrt(startRadius ** 2 + endRadius ** 2 - difference ** 2);
            const normalX: number = endRadius * difference + startRadius * root;
            const normalY: number = -startRadius * difference + endRadius * root;
            const bevel: number = startRadius * normalY / (startRadius * normalY + endRadius * normalX);
            startControl = shape < 0 ? bevel * 2 * control : 1 - (1 - bevel) * 2 * (1 - control);
            endControl = 2 * control - startControl;
        }
        const normal: (x: number, y: number) => Point = (x: number, y: number): Point => {
            const length: number = Math.hypot(x, y) || 1;
            return [(v3[0] * x + v2[0] * y) / length, (v3[1] * x + v2[1] * y) / length];
        };
        const startNormal: Point = normal((1 - startControl) * startRadius, startControl * endRadius);
        const endNormal: Point = normal(endControl * startRadius, (1 - endControl) * endRadius);
        let start: Point = moved(moved(original, v3, endRadius), startNormal, startInset);
        let end: Point = moved(moved(original, v2, startRadius), endNormal, endInset);
        const startTangent: Point = [startNormal[1], -startNormal[0]];
        const endTangent: Point = [-endNormal[1], endNormal[0]];
        let miterStart: Point = start;
        let miterEnd: Point = end;
        if (startInset < 0) {
            miterStart = CornerContour.intersection(start, moved(start, startTangent, 1), moved(target, v3, 1), target) ?? start;
            start = shape >= 0 ? miterStart : start;
        }
        if (endInset < 0) {
            miterEnd = CornerContour.intersection(end, moved(end, endTangent, 1), moved(target, v2, 1), target) ?? end;
            end = shape >= 0 ? miterEnd : end;
        }
        const height: number = (end[0] - start[0]) * v2[0] + (end[1] - start[1]) * v2[1];
        const outer: Point = moved(end, v2, -height);
        const center: Point = moved(start, v2, height);
        let crossing: Point | undefined;
        if (shape < 0 && startInset < 0 && endInset < 0) {
            if (-endInset >= startRadius) {
                crossing = CornerContour.intersection(miterStart, start, miterEnd, end, true);
            }
            if (-startInset >= endRadius && crossing === undefined) {
                crossing = CornerContour.intersection(miterEnd, end, miterStart, start, true);
            }
        }
        if (crossing !== undefined) {
            return [miterStart, crossing, miterEnd];
        }
        if (shape === -Infinity) {
            return [miterStart, center, miterEnd];
        }
        const points: Array<Point> = [miterStart, start];
        // T = sin² spreads the points along a curve that is steep at its ends.
        for (let step: number = 1; step < STEPS && shape !== 0; step++) {
            const angle: number = step / STEPS * Math.PI / 2;
            if (shape > 0 || shape <= -1) {
                const power: number = 2 * 0.5 ** Math.abs(shape);
                points.push(CornerContour.mapped(Math.sin(angle) ** power, Math.cos(angle) ** power, start, end, shape < 0 ? outer : center));
            } else {
                const corner: Point = CornerContour.intersection(start, moved(start, startTangent, 1), end, moved(end, endTangent, 1)) ?? start;
                points.push(CornerContour.mapped(1 - Math.cos(angle), 1 - Math.sin(angle), start, end, corner));
            }
        }
        points.push(end, miterEnd);
        return points;
    }

    private static mapped(x: number, y: number, start: Point, end: Point, center: Point): Point {
        return [center[0] + (end[0] - center[0]) * x + (start[0] - center[0]) * y, center[1] + (end[1] - center[1]) * x + (start[1] - center[1]) * y];
    }

    private static intersection(a: Point, b: Point, c: Point, d: Point, segment: boolean = false): Point | undefined {
        // Of the line through a and b, or only the segment between them, with the line through c and d.
        const denominator: number = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
        if (Math.abs(denominator) < PARALLEL) {
            return undefined;
        }
        const t: number = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / denominator;
        return segment && (t < 0 || t > 1) ? undefined : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }

    private static tip(edge: Rectangle, corner: number): Point {
        return [corner === 0 || corner === 3 ? edge.x : edge.x + edge.width, corner < 2 ? edge.y : edge.y + edge.height];
    }

    private static ring(points: ReadonlyArray<Point>, path: PathData): void {
        points.forEach((point: Point, index: number) => {
            path.verbs.push(index === 0 ? PathGeometry.MOVE : PathGeometry.LINE);
            path.points.push(point[0], point[1]);
        });
        if (points.length > 0) {
            path.verbs.push(PathGeometry.CLOSE);
        }
    }

    private static trimmed(line: ReadonlyArray<Point>, box: Rectangle): Array<Point> {
        // Liang and Barsky on each segment of the line.
        const kept: Array<Point> = [];
        const keep: (point: Point) => void = (point: Point): void => {
            const last: Point | undefined = kept[kept.length - 1];
            if (last === undefined || last[0] !== point[0] || last[1] !== point[1]) {
                kept.push(point);
            }
        };
        const low: Point = [box.x - ON_EDGE, box.y - ON_EDGE];
        const high: Point = [box.x + box.width + ON_EDGE, box.y + box.height + ON_EDGE];
        for (let index: number = 0; index + 1 < line.length; index++) {
            const from: Point = line[index];
            const to: Point = line[index + 1];
            let enter: number = 0;
            let leave: number = 1;
            for (let axis: number = 0; axis < 2; axis++) {
                const along: number = to[axis] - from[axis];
                if (along === 0) {
                    leave = from[axis] < low[axis] || from[axis] > high[axis] ? -1 : leave;
                    continue;
                }
                const first: number = (low[axis] - from[axis]) / along;
                const second: number = (high[axis] - from[axis]) / along;
                enter = Math.max(enter, Math.min(first, second));
                leave = Math.min(leave, Math.max(first, second));
            }
            if (enter <= leave) {
                keep([from[0] + (to[0] - from[0]) * enter, from[1] + (to[1] - from[1]) * enter]);
                keep([from[0] + (to[0] - from[0]) * leave, from[1] + (to[1] - from[1]) * leave]);
            }
        }
        return kept;
    }

    private static within(polygon: ReadonlyArray<Point>, box: Rectangle): Array<Point> {
        const sides: ReadonlyArray<readonly [number, number, number]> = [[0, 1, box.x], [1, 1, box.y], [0, -1, box.x + box.width], [1, -1, box.y + box.height]];
        let points: Array<Point> = [...polygon];
        for (const [axis, sign, limit] of sides) {
            const kept: Array<Point> = [];
            points.forEach((point: Point, index: number) => {
                const next: Point = points[(index + 1) % points.length];
                const here: number = sign * (point[axis] - limit);
                const there: number = sign * (next[axis] - limit);
                if (here >= 0) {
                    kept.push(point);
                }
                if ((here > 0 && there < 0) || (here < 0 && there > 0)) {
                    const t: number = here / (here - there);
                    kept.push([point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t]);
                }
            });
            points = kept;
        }
        return points;
    }

    private static area(polygon: ReadonlyArray<Point>): number {
        let area: number = 0;
        polygon.forEach((point: Point, index: number) => {
            const next: Point = polygon[(index + 1) % polygon.length];
            area += point[0] * next[1] - next[0] * point[1];
        });
        return area / 2;
    }
}
