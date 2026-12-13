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

import type { Matrix, Point } from "../geometry/PathGeometry.js";
import { PathGeometry } from "../geometry/PathGeometry.js";
import type { PdfFunctions } from "./PdfFunctions.js";
import type { PdfObjectReader, PdfValue } from "./PdfObjectReader.js";
import type { RasterColors } from "./RasterColors.js";

const STEPS: number = 24;
const PATCH_POINTS: number = 12;
const CORNERS: number = 4;

export class RasterShadings {

    private readonly reader: PdfObjectReader;
    private readonly functions: PdfFunctions;
    private readonly colors: RasterColors;
    private readonly geometry: PathGeometry = new PathGeometry();

    constructor(reader: PdfObjectReader, functions: PdfFunctions, colors: RasterColors) {
        this.reader = reader;
        this.functions = functions;
        this.colors = colors;
    }

    source(value: PdfValue, matrix: Matrix, width: number, height: number, count: number): (x: number, y: number, out: Float32Array) => boolean {
        const dictionary: Map<string, PdfValue> = this.reader.dictionary(value);
        const type: number = dictionary.get("/ShadingType") as number;
        if (type === 6) {
            return this.mesh((value as { object: number }).object, dictionary, matrix, width, height, count);
        }
        const inverse: Matrix | undefined = this.geometry.invert(matrix);
        if (inverse === undefined) {
            return (): boolean => false;
        }
        const space: PdfValue = dictionary.get("/ColorSpace") as PdfValue;
        const color: PdfValue = dictionary.get("/Function") as PdfValue;
        const domain: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/Domain"), [0, 1]);
        const convert: (inputs: ReadonlyArray<number>, out: Float32Array) => boolean = (inputs: ReadonlyArray<number>, out: Float32Array): boolean => {
            if (count > 0) {
                this.colors.convert(space, this.functions.evaluate(color, inputs), out, 0);
            }
            return true;
        };
        if (type === 1) {
            return (x: number, y: number, out: Float32Array): boolean => {
                const [u, v]: readonly [number, number] = this.geometry.point(inverse, x + 0.5, y + 0.5);
                return !(u < domain[0] || u > domain[1] || v < domain[2] || v > domain[3]) && convert([u, v], out);
            };
        }
        const coordinates: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/Coords"));
        const extend: PdfValue | undefined = this.reader.resolve(dictionary.get("/Extend"));
        const before: boolean = Array.isArray(extend) && extend[0] === true;
        const after: boolean = Array.isArray(extend) && extend[1] === true;
        return (x: number, y: number, out: Float32Array): boolean => {
            const [u, v]: readonly [number, number] = this.geometry.point(inverse, x + 0.5, y + 0.5);
            const along: number | undefined = type === 2 ? this.axial(coordinates, u, v, before, after) : this.radial(coordinates, u, v, before, after);
            return along !== undefined && convert([domain[0] + along * (domain[1] - domain[0])], out);
        };
    }

    private axial(coordinates: ReadonlyArray<number>, x: number, y: number, before: boolean, after: boolean): number | undefined {
        // ISO 32000-2 §8.7.4.5.3: the projection onto the axis, clamped where the shading is extended.
        const [x0, y0, x1, y1]: ReadonlyArray<number> = coordinates;
        const length: number = (x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0);
        const t: number = length === 0 ? 0 : ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / length;
        return t < 0 ? (before ? 0 : undefined) : (t > 1 ? (after ? 1 : undefined) : t);
    }

    private radial(coordinates: ReadonlyArray<number>, x: number, y: number, before: boolean, after: boolean): number | undefined {
        // §8.7.4.5.4: the circle painted last through the point, the one of the largest parameter whose radius is not negative.
        const [x0, y0, r0, x1, y1, r1]: ReadonlyArray<number> = coordinates;
        const cx: number = x1 - x0;
        const cy: number = y1 - y0;
        const dr: number = r1 - r0;
        const px: number = x - x0;
        const py: number = y - y0;
        const a: number = cx * cx + cy * cy - dr * dr;
        const b: number = px * cx + py * cy + r0 * dr;
        const c: number = px * px + py * py - r0 * r0;
        const roots: Array<number> = [];
        if (a === 0) {
            if (b !== 0) {
                roots.push(c / (2 * b));
            }
        } else if (b * b - a * c >= 0) {
            const root: number = Math.sqrt(b * b - a * c);
            roots.push((b + root) / a, (b - root) / a);
            roots.sort((first: number, second: number): number => second - first);
        }
        for (const s of roots) {
            if (r0 + s * dr >= 0 && (s >= 0 || before) && (s <= 1 || after)) {
                return Math.min(1, Math.max(0, s));
            }
        }
        return undefined;
    }

    private mesh(object: number, dictionary: Map<string, PdfValue>, matrix: Matrix, width: number, height: number, channels: number):
        (x: number, y: number, out: Float32Array) => boolean {
        // §8.7.4.5.7: Coons patches, later ones over earlier ones, read with the fields CSSPager writes: flags of 8 bits and no
        // shared edges, coordinates of 32 bits and components of 16.
        const data: Buffer = this.reader.decoded(object);
        const space: PdfValue = dictionary.get("/ColorSpace") as PdfValue;
        const decode: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/Decode"));
        const count: number = (decode.length - 4) / 2;
        const painted: Float32Array = new Float32Array(width * height * channels);
        const covered: Uint8Array = new Uint8Array(width * height);
        const size: number = 1 + PATCH_POINTS * 8 + CORNERS * count * 2;
        for (let start: number = 0; start + size <= data.length; start += size) {
            const points: Array<Point> = [];
            for (let index: number = 0; index < PATCH_POINTS; index++) {
                const at: number = start + 1 + index * 8;
                points.push(this.geometry.point(matrix, decode[0] + data.readUInt32BE(at) / 0xFFFFFFFF * (decode[1] - decode[0]),
                    decode[2] + data.readUInt32BE(at + 4) / 0xFFFFFFFF * (decode[3] - decode[2])));
            }
            const corners: Float32Array = new Float32Array(CORNERS * channels);
            for (let corner: number = 0; corner < CORNERS && channels > 0; corner++) {
                const color: Array<number> = [];
                for (let channel: number = 0; channel < count; channel++) {
                    const value: number = data.readUInt16BE(start + 1 + PATCH_POINTS * 8 + (corner * count + channel) * 2) / 65535;
                    color.push(decode[4 + 2 * channel] + value * (decode[5 + 2 * channel] - decode[4 + 2 * channel]));
                }
                this.colors.convert(space, color, corners, corner * channels);
            }
            this.patch(painted, covered, width, height, points, corners);
        }
        return (x: number, y: number, out: Float32Array): boolean => {
            const index: number = y * width + x;
            for (let channel: number = 0; channel < channels; channel++) {
                out[channel] = painted[index * channels + channel];
            }
            return covered[index] === 1;
        };
    }

    private patch(painted: Float32Array, covered: Uint8Array, width: number, height: number, points: ReadonlyArray<Point>, corners: Float32Array): void {
        const channels: number = corners.length / CORNERS;
        const color: Float32Array = new Float32Array(channels);
        const grid: Array<Point> = [];
        for (let row: number = 0; row <= STEPS; row++) {
            for (let column: number = 0; column <= STEPS; column++) {
                grid.push(this.surface(points, column / STEPS, row / STEPS));
            }
        }
        for (let row: number = 0; row < STEPS; row++) {
            for (let column: number = 0; column < STEPS; column++) {
                const u: number = (column + 0.5) / STEPS;
                const v: number = (row + 0.5) / STEPS;
                for (let channel: number = 0; channel < channels; channel++) {
                    color[channel] = (1 - u) * (1 - v) * corners[channel] + (1 - u) * v * corners[channels + channel]
                        + u * v * corners[2 * channels + channel] + u * (1 - v) * corners[3 * channels + channel];
                }
                const at: number = row * (STEPS + 1) + column;
                this.triangle(painted, covered, width, height, grid[at], grid[at + 1], grid[at + STEPS + 2], color);
                this.triangle(painted, covered, width, height, grid[at], grid[at + STEPS + 2], grid[at + STEPS + 1], color);
            }
        }
    }

    private surface(points: ReadonlyArray<Point>, u: number, v: number): Point {
        // §8.7.4.5.7: S = SC + SD - SB, over the curves v = 0, v = 1, u = 0 and u = 1 and the corners.
        const bottom: Point = this.curve(points[0], points[11], points[10], points[9], u);
        const top: Point = this.curve(points[3], points[4], points[5], points[6], u);
        const left: Point = this.curve(points[0], points[1], points[2], points[3], v);
        const right: Point = this.curve(points[9], points[8], points[7], points[6], v);
        const at: (axis: 0 | 1) => number = (axis: 0 | 1): number => (1 - v) * bottom[axis] + v * top[axis] + (1 - u) * left[axis] + u * right[axis]
            - ((1 - u) * (1 - v) * points[0][axis] + u * (1 - v) * points[9][axis] + (1 - u) * v * points[3][axis] + u * v * points[6][axis]);
        return [at(0), at(1)];
    }

    private curve(a: Point, b: Point, c: Point, d: Point, t: number): Point {
        const s: number = 1 - t;
        return [s * s * s * a[0] + 3 * s * s * t * b[0] + 3 * s * t * t * c[0] + t * t * t * d[0],
            s * s * s * a[1] + 3 * s * s * t * b[1] + 3 * s * t * t * c[1] + t * t * t * d[1]];
    }

    private triangle(painted: Float32Array, covered: Uint8Array, width: number, height: number, a: Point, b: Point, c: Point, color: Float32Array): void {
        const side: (from: Point, to: Point, x: number, y: number) => number = (from: Point, to: Point, x: number, y: number): number =>
            (to[0] - from[0]) * (y - from[1]) - (to[1] - from[1]) * (x - from[0]);
        const left: number = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
        const right: number = Math.min(width, Math.ceil(Math.max(a[0], b[0], c[0])));
        const top: number = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
        const bottom: number = Math.min(height, Math.ceil(Math.max(a[1], b[1], c[1])));
        for (let y: number = top; y < bottom; y++) {
            for (let x: number = left; x < right; x++) {
                const first: number = side(a, b, x + 0.5, y + 0.5);
                const second: number = side(b, c, x + 0.5, y + 0.5);
                const third: number = side(c, a, x + 0.5, y + 0.5);
                if ((first >= 0 && second >= 0 && third >= 0) || (first <= 0 && second <= 0 && third <= 0)) {
                    const at: number = y * width + x;
                    for (let channel: number = 0; channel < color.length; channel++) {
                        painted[at * color.length + channel] = color[channel];
                    }
                    covered[at] = 1;
                }
            }
        }
    }
}
