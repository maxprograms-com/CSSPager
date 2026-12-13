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

import type { Matrix, PathData, Point } from "../geometry/PathGeometry.js";
import { PathGeometry } from "../geometry/PathGeometry.js";

export interface Region {
    left: number;
    top: number;
    width: number;
    height: number;
    values: Float32Array;
}

const SAMPLES: number = 4;
const SEGMENT: number = 3;
const MOST_SEGMENTS: number = 64;

export class CoverageRaster {

    private readonly width: number;
    private readonly height: number;
    private readonly geometry: PathGeometry = new PathGeometry();

    constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
    }

    flatten(path: PathData, matrix: Matrix): Array<Array<Point>> {
        const contours: Array<Array<Point>> = [];
        let contour: Array<Point> = [];
        let start: Point = [0, 0];
        let at: number = 0;
        const next: () => Point = (): Point => {
            const point: Point = this.geometry.point(matrix, path.points[at], path.points[at + 1]);
            at += 2;
            return point;
        };
        for (const verb of path.verbs) {
            if (verb === PathGeometry.CLOSE) {
                if (contour.length > 0) {
                    contours.push(contour);
                    contour = [start];
                }
            } else if (verb === PathGeometry.MOVE) {
                if (contour.length > 1) {
                    contours.push(contour);
                }
                start = next();
                contour = [start];
            } else if (verb === PathGeometry.LINE) {
                contour.push(next());
            } else {
                const from: Point = contour[contour.length - 1] ?? start;
                const first: Point = next();
                const second: Point = next();
                const to: Point = next();
                this.curve(contour, from, first, second, to);
            }
        }
        if (contour.length > 1) {
            contours.push(contour);
        }
        return contours;
    }

    fill(contours: ReadonlyArray<ReadonlyArray<Point>>, evenOdd: boolean): Region {
        let low: number = this.height;
        let high: number = 0;
        let left: number = this.width;
        let right: number = 0;
        for (const contour of contours) {
            for (const [x, y] of contour) {
                left = Math.min(left, x);
                right = Math.max(right, x);
                low = Math.min(low, y);
                high = Math.max(high, y);
            }
        }
        const top: number = Math.max(0, Math.floor(low));
        const first: number = Math.max(0, Math.floor(left));
        const width: number = Math.max(0, Math.min(this.width, Math.ceil(right)) - first);
        const height: number = Math.max(0, Math.min(this.height, Math.ceil(high)) - top);
        const region: Region = { left: first, top, width, height, values: new Float32Array(width * height) };
        if (width === 0 || height === 0) {
            return region;
        }
        const crossings: Array<Array<readonly [number, number]>> = Array.from({ length: height * SAMPLES }, (): Array<readonly [number, number]> => []);
        for (const contour of contours) {
            for (let index: number = 0; index < contour.length; index++) {
                this.edge(crossings, top, contour[index], contour[(index + 1) % contour.length]);
            }
        }
        for (let line: number = 0; line < crossings.length; line++) {
            const found: Array<readonly [number, number]> = crossings[line].sort((a: readonly [number, number], b: readonly [number, number]): number => a[0] - b[0]);
            let turns: number = 0;
            for (let index: number = 0; index + 1 < found.length; index++) {
                turns += found[index][1];
                if (evenOdd ? turns % 2 !== 0 : turns !== 0) {
                    this.span(region, Math.floor(line / SAMPLES), found[index][0] - first, found[index + 1][0] - first);
                }
            }
        }
        return region;
    }

    private edge(crossings: Array<Array<readonly [number, number]>>, top: number, from: Point, to: Point): void {
        if (from[1] === to[1]) {
            return;
        }
        const turn: number = to[1] > from[1] ? 1 : -1;
        const low: number = Math.min(from[1], to[1]);
        const high: number = Math.max(from[1], to[1]);
        const start: number = Math.max(0, Math.ceil((low - top) * SAMPLES - 0.5));
        for (let line: number = start; line < crossings.length; line++) {
            const y: number = top + (line + 0.5) / SAMPLES;
            if (y >= high) {
                break;
            }
            crossings[line].push([from[0] + (y - from[1]) * (to[0] - from[0]) / (to[1] - from[1]), turn]);
        }
    }

    private span(region: Region, row: number, from: number, to: number): void {
        const start: number = Math.max(0, from);
        const end: number = Math.min(region.width, to);
        for (let column: number = Math.floor(start); column < end; column++) {
            region.values[row * region.width + column] += (Math.min(end, column + 1) - Math.max(start, column)) / SAMPLES;
        }
    }

    private curve(contour: Array<Point>, from: Point, first: Point, second: Point, to: Point): void {
        const length: number = Math.hypot(first[0] - from[0], first[1] - from[1]) + Math.hypot(second[0] - first[0], second[1] - first[1])
            + Math.hypot(to[0] - second[0], to[1] - second[1]);
        const count: number = Math.min(MOST_SEGMENTS, Math.max(1, Math.ceil(length / SEGMENT)));
        for (let step: number = 1; step <= count; step++) {
            const t: number = step / count;
            const u: number = 1 - t;
            const a: number = u * u * u;
            const b: number = 3 * u * u * t;
            const c: number = 3 * u * t * t;
            const d: number = t * t * t;
            contour.push([a * from[0] + b * first[0] + c * second[0] + d * to[0], a * from[1] + b * first[1] + c * second[1] + d * to[1]]);
        }
    }
}
