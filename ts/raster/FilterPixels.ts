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

export type EdgeMode = "none" | "duplicate" | "wrap" | "mirror";

export class FilterPixels {

    readonly width: number;
    readonly height: number;
    readonly data: Float32Array;

    constructor(width: number, height: number, data?: Float32Array) {
        this.width = width;
        this.height = height;
        this.data = data !== undefined ? data : new Float32Array(width * height * 4);
    }

    copy(): FilterPixels {
        return new FilterPixels(this.width, this.height, new Float32Array(this.data));
    }

    static toLinearValue(value: number): number {
        if (value <= 0.04045) {
            return value / 12.92;
        }
        return Math.pow((value + 0.055) / 1.055, 2.4);
    }

    static toSrgbValue(value: number): number {
        if (value <= 0.0031308) {
            return value * 12.92;
        }
        return 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
    }

    toLinear(): FilterPixels {
        return this.convert(true);
    }

    toSrgb(): FilterPixels {
        return this.convert(false);
    }

    private convert(linear: boolean): FilterPixels {
        const out: FilterPixels = new FilterPixels(this.width, this.height);
        const src: Float32Array = this.data;
        const dst: Float32Array = out.data;
        for (let i: number = 0; i < src.length; i += 4) {
            const alpha: number = src[i + 3];
            if (alpha <= 0) {
                continue;
            }
            for (let c: number = 0; c < 3; c++) {
                const plain: number = Math.min(1, Math.max(0, src[i + c] / alpha));
                const converted: number = linear ? FilterPixels.toLinearValue(plain) : FilterPixels.toSrgbValue(plain);
                dst[i + c] = converted * alpha;
            }
            dst[i + 3] = alpha;
        }
        return out;
    }

    clip(left: number, top: number, right: number, bottom: number): FilterPixels {
        const out: FilterPixels = new FilterPixels(this.width, this.height);
        const x0: number = Math.max(0, Math.floor(left));
        const y0: number = Math.max(0, Math.floor(top));
        const x1: number = Math.min(this.width, Math.ceil(right));
        const y1: number = Math.min(this.height, Math.ceil(bottom));
        for (let y: number = y0; y < y1; y++) {
            const from: number = (y * this.width + x0) * 4;
            const to: number = (y * this.width + x1) * 4;
            if (to > from) {
                out.data.set(this.data.subarray(from, to), from);
            }
        }
        return out;
    }

    alphaOnly(): FilterPixels {
        const out: FilterPixels = new FilterPixels(this.width, this.height);
        for (let i: number = 3; i < this.data.length; i += 4) {
            out.data[i] = this.data[i];
        }
        return out;
    }

    static flood(width: number, height: number, red: number, green: number, blue: number, alpha: number, left: number, top: number, right: number, bottom: number): FilterPixels {
        const out: FilterPixels = new FilterPixels(width, height);
        const x0: number = Math.max(0, Math.floor(left));
        const y0: number = Math.max(0, Math.floor(top));
        const x1: number = Math.min(width, Math.ceil(right));
        const y1: number = Math.min(height, Math.ceil(bottom));
        for (let y: number = y0; y < y1; y++) {
            for (let x: number = x0; x < x1; x++) {
                const at: number = (y * width + x) * 4;
                out.data[at] = red * alpha;
                out.data[at + 1] = green * alpha;
                out.data[at + 2] = blue * alpha;
                out.data[at + 3] = alpha;
            }
        }
        return out;
    }

    shifted(dx: number, dy: number): FilterPixels {
        const out: FilterPixels = new FilterPixels(this.width, this.height);
        const w: number = this.width;
        const h: number = this.height;
        const whole: boolean = Number.isInteger(dx) && Number.isInteger(dy);
        for (let y: number = 0; y < h; y++) {
            for (let x: number = 0; x < w; x++) {
                const at: number = (y * w + x) * 4;
                if (whole) {
                    const sx: number = x - dx;
                    const sy: number = y - dy;
                    if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
                        const from: number = (sy * w + sx) * 4;
                        out.data[at] = this.data[from];
                        out.data[at + 1] = this.data[from + 1];
                        out.data[at + 2] = this.data[from + 2];
                        out.data[at + 3] = this.data[from + 3];
                    }
                    continue;
                }
                const fx: number = x - dx;
                const fy: number = y - dy;
                const ix: number = Math.floor(fx);
                const iy: number = Math.floor(fy);
                const tx: number = fx - ix;
                const ty: number = fy - iy;
                for (let c: number = 0; c < 4; c++) {
                    const a: number = this.at(ix, iy, c);
                    const b: number = this.at(ix + 1, iy, c);
                    const d: number = this.at(ix, iy + 1, c);
                    const e: number = this.at(ix + 1, iy + 1, c);
                    out.data[at + c] = (a * (1 - tx) + b * tx) * (1 - ty) + (d * (1 - tx) + e * tx) * ty;
                }
            }
        }
        return out;
    }

    at(x: number, y: number, channel: number): number {
        if (x < 0 || y < 0 || x >= this.width || y >= this.height) {
            return 0;
        }
        return this.data[(y * this.width + x) * 4 + channel];
    }

    over(top: FilterPixels): FilterPixels {
        const out: FilterPixels = new FilterPixels(this.width, this.height);
        for (let i: number = 0; i < this.data.length; i += 4) {
            const keep: number = 1 - top.data[i + 3];
            out.data[i] = top.data[i] + this.data[i] * keep;
            out.data[i + 1] = top.data[i + 1] + this.data[i + 1] * keep;
            out.data[i + 2] = top.data[i + 2] + this.data[i + 2] * keep;
            out.data[i + 3] = top.data[i + 3] + this.data[i + 3] * keep;
        }
        return out;
    }

    composite(destination: FilterPixels, operator: string, k1: number, k2: number, k3: number, k4: number): FilterPixels {
        const out: FilterPixels = new FilterPixels(this.width, this.height);
        const a: Float32Array = this.data;
        const b: Float32Array = destination.data;
        for (let i: number = 0; i < a.length; i += 4) {
            const aa: number = a[i + 3];
            const ab: number = b[i + 3];
            for (let c: number = 0; c < 4; c++) {
                const s: number = a[i + c];
                const d: number = b[i + c];
                let value: number;
                switch (operator) {
                    case "in":
                        value = s * ab;
                        break;
                    case "out":
                        value = s * (1 - ab);
                        break;
                    case "atop":
                        value = s * ab + d * (1 - aa);
                        break;
                    case "xor":
                        value = s * (1 - ab) + d * (1 - aa);
                        break;
                    case "lighter":
                        value = s + d;
                        break;
                    case "arithmetic":
                        value = k1 * s * d + k2 * s + k3 * d + k4;
                        break;
                    default:
                        value = s + d * (1 - aa);
                }
                out.data[i + c] = Math.min(1, Math.max(0, value));
            }
            const alpha: number = out.data[i + 3];
            for (let c: number = 0; c < 3; c++) {
                if (out.data[i + c] > alpha) {
                    out.data[i + c] = alpha;
                }
            }
        }
        return out;
    }

    matrix(values: number[]): FilterPixels {
        const out: FilterPixels = new FilterPixels(this.width, this.height);
        for (let i: number = 0; i < this.data.length; i += 4) {
            const alpha: number = this.data[i + 3];
            let r: number = 0;
            let g: number = 0;
            let b: number = 0;
            if (alpha > 0) {
                r = this.data[i] / alpha;
                g = this.data[i + 1] / alpha;
                b = this.data[i + 2] / alpha;
            }
            const nr: number = Math.min(1, Math.max(0, values[0] * r + values[1] * g + values[2] * b + values[3] * alpha + values[4]));
            const ng: number = Math.min(1, Math.max(0, values[5] * r + values[6] * g + values[7] * b + values[8] * alpha + values[9]));
            const nb: number = Math.min(1, Math.max(0, values[10] * r + values[11] * g + values[12] * b + values[13] * alpha + values[14]));
            const na: number = Math.min(1, Math.max(0, values[15] * r + values[16] * g + values[17] * b + values[18] * alpha + values[19]));
            out.data[i] = nr * na;
            out.data[i + 1] = ng * na;
            out.data[i + 2] = nb * na;
            out.data[i + 3] = na;
        }
        return out;
    }

    static saturateMatrix(s: number): number[] {
        return [
            0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0, 0,
            0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0, 0,
            0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0, 0,
            0, 0, 0, 1, 0
        ];
    }

    static hueRotateMatrix(degrees: number): number[] {
        const radians: number = degrees * Math.PI / 180;
        const cos: number = Math.cos(radians);
        const sin: number = Math.sin(radians);
        return [
            0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928, 0, 0,
            0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.140, 0.072 - cos * 0.072 - sin * 0.283, 0, 0,
            0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072, 0, 0,
            0, 0, 0, 1, 0
        ];
    }

    static luminanceToAlphaMatrix(): number[] {
        return [
            0, 0, 0, 0, 0,
            0, 0, 0, 0, 0,
            0, 0, 0, 0, 0,
            0.2126, 0.7152, 0.0722, 0, 0
        ];
    }

    transfer(functions: Array<(value: number) => number>): FilterPixels {
        const out: FilterPixels = new FilterPixels(this.width, this.height);
        for (let i: number = 0; i < this.data.length; i += 4) {
            const alpha: number = this.data[i + 3];
            const plain: number[] = [0, 0, 0, alpha];
            if (alpha > 0) {
                plain[0] = this.data[i] / alpha;
                plain[1] = this.data[i + 1] / alpha;
                plain[2] = this.data[i + 2] / alpha;
            }
            for (let c: number = 0; c < 4; c++) {
                plain[c] = Math.min(1, Math.max(0, functions[c](plain[c])));
            }
            out.data[i] = plain[0] * plain[3];
            out.data[i + 1] = plain[1] * plain[3];
            out.data[i + 2] = plain[2] * plain[3];
            out.data[i + 3] = plain[3];
        }
        return out;
    }

    morphology(dilate: boolean, radiusX: number, radiusY: number): FilterPixels {
        let current: FilterPixels = this;
        if (radiusX > 0) {
            current = current.extreme(dilate, true, Math.max(1, Math.round(radiusX)));
        }
        if (radiusY > 0) {
            current = current.extreme(dilate, false, Math.max(1, Math.round(radiusY)));
        }
        return current;
    }

    private extreme(dilate: boolean, horizontal: boolean, radius: number): FilterPixels {
        const out: FilterPixels = new FilterPixels(this.width, this.height);
        const w: number = this.width;
        const h: number = this.height;
        for (let y: number = 0; y < h; y++) {
            for (let x: number = 0; x < w; x++) {
                for (let c: number = 0; c < 4; c++) {
                    let best: number = dilate ? 0 : 1;
                    for (let k: number = -radius; k < radius; k++) {
                        const value: number = horizontal ? this.at(x + k, y, c) : this.at(x, y + k, c);
                        best = dilate ? Math.max(best, value) : Math.min(best, value);
                    }
                    out.data[(y * w + x) * 4 + c] = best;
                }
            }
        }
        return out;
    }

    blur(deviationX: number, deviationY: number, edge: EdgeMode): FilterPixels {
        let current: FilterPixels = this;
        if (deviationX > 0) {
            current = current.blurAxis(deviationX, true, edge);
        }
        if (deviationY > 0) {
            current = current.blurAxis(deviationY, false, edge);
        }
        return current;
    }

    blurWithin(left: number, top: number, right: number, bottom: number, deviationX: number, deviationY: number, edge: EdgeMode): FilterPixels {
        // The blur reads and writes only the cells inside the rectangle, whose sides are the edges that the edge mode works on.
        const x0: number = Math.max(0, Math.floor(left));
        const y0: number = Math.max(0, Math.floor(top));
        const x1: number = Math.min(this.width, Math.ceil(right));
        const y1: number = Math.min(this.height, Math.ceil(bottom));
        if (x1 <= x0 || y1 <= y0) {
            return this;
        }
        const inner: FilterPixels = new FilterPixels(x1 - x0, y1 - y0);
        for (let y: number = y0; y < y1; y++) {
            inner.data.set(this.data.subarray((y * this.width + x0) * 4, (y * this.width + x1) * 4), (y - y0) * inner.width * 4);
        }
        const blurred: FilterPixels = inner.blur(deviationX, deviationY, edge);
        const out: FilterPixels = this.copy();
        for (let y: number = y0; y < y1; y++) {
            out.data.set(blurred.data.subarray((y - y0) * inner.width * 4, (y - y0 + 1) * inner.width * 4), (y * this.width + x0) * 4);
        }
        return out;
    }

    private blurAxis(deviation: number, horizontal: boolean, edge: EdgeMode): FilterPixels {
        if (edge !== "none") {
            return this.blurPasses(deviation, horizontal, edge);
        }
        // With edgeMode none the input is zero beyond its edges and the blurred result is not cut after each pass, so the passes run on a zero margin
        // that reaches as far as the kernel and the result is cropped.
        const margin: number = Math.ceil(deviation * 6) + 2;
        const extended: FilterPixels = new FilterPixels(horizontal ? this.width + 2 * margin : this.width, horizontal ? this.height : this.height + 2 * margin);
        for (let y: number = 0; y < this.height; y++) {
            if (horizontal) {
                extended.data.set(this.data.subarray(y * this.width * 4, (y + 1) * this.width * 4), (y * extended.width + margin) * 4);
            } else {
                extended.data.set(this.data.subarray(y * this.width * 4, (y + 1) * this.width * 4), ((y + margin) * extended.width) * 4);
            }
        }
        const blurred: FilterPixels = extended.blurPasses(deviation, horizontal, edge);
        const out: FilterPixels = new FilterPixels(this.width, this.height);
        for (let y: number = 0; y < this.height; y++) {
            if (horizontal) {
                out.data.set(blurred.data.subarray((y * blurred.width + margin) * 4, (y * blurred.width + margin + this.width) * 4), y * this.width * 4);
            } else {
                out.data.set(blurred.data.subarray(((y + margin) * blurred.width) * 4, ((y + margin) * blurred.width + this.width) * 4), y * this.width * 4);
            }
        }
        return out;
    }

    private blurPasses(deviation: number, horizontal: boolean, edge: EdgeMode): FilterPixels {
        if (deviation < 2) {
            const radius: number = Math.max(1, Math.ceil(deviation * 3));
            const kernel: Float64Array = new Float64Array(radius * 2 + 1);
            let sum: number = 0;
            for (let k: number = -radius; k <= radius; k++) {
                const weight: number = Math.exp(-(k * k) / (2 * deviation * deviation));
                kernel[k + radius] = weight;
                sum += weight;
            }
            for (let k: number = 0; k < kernel.length; k++) {
                kernel[k] /= sum;
            }
            return this.pass(horizontal, kernel.length, radius, kernel, edge);
        }
        const d: number = Math.floor(deviation * 3 * Math.sqrt(2 * Math.PI) / 4 + 0.5);
        if (d % 2 === 1) {
            const left: number = (d - 1) / 2;
            return this.pass(horizontal, d, left, undefined, edge).pass(horizontal, d, left, undefined, edge).pass(horizontal, d, left, undefined, edge);
        }
        return this.pass(horizontal, d, d / 2, undefined, edge).pass(horizontal, d, d / 2 - 1, undefined, edge).pass(horizontal, d + 1, d / 2, undefined, edge);
    }

    private pass(horizontal: boolean, size: number, left: number, kernel: Float64Array | undefined, edge: EdgeMode): FilterPixels {
        const out: FilterPixels = new FilterPixels(this.width, this.height);
        const length: number = horizontal ? this.width : this.height;
        const lines: number = horizontal ? this.height : this.width;
        const step: number = horizontal ? 4 : this.width * 4;
        const lineStep: number = horizontal ? this.width * 4 : 4;
        const padded: Float64Array = new Float64Array(length + size - 1);
        for (let line: number = 0; line < lines; line++) {
            const base: number = line * lineStep;
            for (let c: number = 0; c < 4; c++) {
                for (let p: number = 0; p < padded.length; p++) {
                    let j: number = p - left;
                    if (j < 0 || j >= length) {
                        if (edge === "none") {
                            padded[p] = 0;
                            continue;
                        }
                        if (edge === "duplicate") {
                            j = j < 0 ? 0 : length - 1;
                        } else if (edge === "mirror") {
                            const period: number = 2 * length;
                            j = ((j % period) + period) % period;
                            j = j < length ? j : period - 1 - j;
                        } else {
                            j = ((j % length) + length) % length;
                        }
                    }
                    padded[p] = this.data[base + j * step + c];
                }
                if (kernel !== undefined) {
                    for (let i: number = 0; i < length; i++) {
                        let total: number = 0;
                        for (let k: number = 0; k < size; k++) {
                            total += padded[i + k] * kernel[k];
                        }
                        out.data[base + i * step + c] = total;
                    }
                    continue;
                }
                let running: number = 0;
                for (let k: number = 0; k < size; k++) {
                    running += padded[k];
                }
                for (let i: number = 0; i < length; i++) {
                    out.data[base + i * step + c] = running / size;
                    running += padded[i + size] - padded[i];
                }
            }
        }
        return out;
    }
}
