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

import type { EdgeMode } from "./FilterPixels.js";
import { FilterPixels } from "./FilterPixels.js";

export class FilterEffects {

    static convolve(input: FilterPixels, orderX: number, orderY: number, kernel: number[], divisor: number, bias: number, targetX: number, targetY: number, edge: EdgeMode, preserveAlpha: boolean, stepX: number = 1, stepY: number = 1): FilterPixels {
        const w: number = input.width;
        const h: number = input.height;
        const out: FilterPixels = new FilterPixels(w, h);
        for (let y: number = 0; y < h; y++) {
            for (let x: number = 0; x < w; x++) {
                const sums: number[] = [0, 0, 0, 0];
                for (let i: number = 0; i < orderY; i++) {
                    for (let j: number = 0; j < orderX; j++) {
                        let sx: number = Math.round(x + (j - targetX) * stepX);
                        let sy: number = Math.round(y + (i - targetY) * stepY);
                        if (sx < 0 || sx >= w || sy < 0 || sy >= h) {
                            if (edge === "none") {
                                continue;
                            }
                            if (edge === "duplicate") {
                                sx = Math.min(w - 1, Math.max(0, sx));
                                sy = Math.min(h - 1, Math.max(0, sy));
                            } else {
                                sx = ((sx % w) + w) % w;
                                sy = ((sy % h) + h) % h;
                            }
                        }
                        const weight: number = kernel[(orderY - i - 1) * orderX + (orderX - j - 1)];
                        const from: number = (sy * w + sx) * 4;
                        const alpha: number = input.data[from + 3];
                        if (preserveAlpha) {
                            if (alpha > 0) {
                                sums[0] += weight * input.data[from] / alpha;
                                sums[1] += weight * input.data[from + 1] / alpha;
                                sums[2] += weight * input.data[from + 2] / alpha;
                            }
                        } else {
                            sums[0] += weight * input.data[from];
                            sums[1] += weight * input.data[from + 1];
                            sums[2] += weight * input.data[from + 2];
                            sums[3] += weight * alpha;
                        }
                    }
                }
                const at: number = (y * w + x) * 4;
                if (preserveAlpha) {
                    const alpha: number = input.data[at + 3];
                    for (let c: number = 0; c < 3; c++) {
                        const plain: number = Math.min(1, Math.max(0, sums[c] / divisor + bias * alpha));
                        out.data[at + c] = plain * alpha;
                    }
                    out.data[at + 3] = alpha;
                    continue;
                }
                const alpha: number = Math.min(1, Math.max(0, sums[3] / divisor + bias));
                out.data[at + 3] = alpha;
                for (let c: number = 0; c < 3; c++) {
                    out.data[at + c] = Math.min(alpha, Math.max(0, sums[c] / divisor + bias * alpha));
                }
            }
        }
        return out;
    }

    static displace(input: FilterPixels, map: FilterPixels, scale: number, xChannel: number, yChannel: number): FilterPixels {
        const w: number = input.width;
        const h: number = input.height;
        const out: FilterPixels = new FilterPixels(w, h);
        for (let y: number = 0; y < h; y++) {
            for (let x: number = 0; x < w; x++) {
                const at: number = (y * w + x) * 4;
                const alpha: number = map.data[at + 3];
                let xc: number = map.data[at + xChannel];
                let yc: number = map.data[at + yChannel];
                if (xChannel !== 3) {
                    xc = alpha > 0 ? xc / alpha : 0;
                }
                if (yChannel !== 3) {
                    yc = alpha > 0 ? yc / alpha : 0;
                }
                const fx: number = x + scale * (xc - 0.5);
                const fy: number = y + scale * (yc - 0.5);
                const ix: number = Math.floor(fx);
                const iy: number = Math.floor(fy);
                const tx: number = fx - ix;
                const ty: number = fy - iy;
                for (let c: number = 0; c < 4; c++) {
                    const a: number = input.at(ix, iy, c);
                    const b: number = input.at(ix + 1, iy, c);
                    const d: number = input.at(ix, iy + 1, c);
                    const e: number = input.at(ix + 1, iy + 1, c);
                    out.data[at + c] = (a * (1 - tx) + b * tx) * (1 - ty) + (d * (1 - tx) + e * tx) * ty;
                }
            }
        }
        return out;
    }

    static tile(input: FilterPixels, left: number, top: number, right: number, bottom: number): FilterPixels {
        const w: number = input.width;
        const h: number = input.height;
        const out: FilterPixels = new FilterPixels(w, h);
        const x0: number = Math.round(left);
        const y0: number = Math.round(top);
        const tileW: number = Math.round(right) - x0;
        const tileH: number = Math.round(bottom) - y0;
        if (tileW <= 0 || tileH <= 0) {
            return out;
        }
        for (let y: number = 0; y < h; y++) {
            const sy: number = y0 + (((y - y0) % tileH) + tileH) % tileH;
            for (let x: number = 0; x < w; x++) {
                const sx: number = x0 + (((x - x0) % tileW) + tileW) % tileW;
                if (sx < 0 || sx >= w || sy < 0 || sy >= h) {
                    continue;
                }
                const from: number = (sy * w + sx) * 4;
                const at: number = (y * w + x) * 4;
                out.data[at] = input.data[from];
                out.data[at + 1] = input.data[from + 1];
                out.data[at + 2] = input.data[from + 2];
                out.data[at + 3] = input.data[from + 3];
            }
        }
        return out;
    }

    static blend(source: FilterPixels, backdrop: FilterPixels, mode: string, composite: boolean): FilterPixels {
        const out: FilterPixels = new FilterPixels(source.width, source.height);
        const cs: number[] = [0, 0, 0];
        const cb: number[] = [0, 0, 0];
        const mixed: number[] = [0, 0, 0];
        for (let i: number = 0; i < source.data.length; i += 4) {
            const as: number = source.data[i + 3];
            const ab: number = backdrop.data[i + 3];
            for (let c: number = 0; c < 3; c++) {
                cs[c] = as > 0 ? source.data[i + c] / as : 0;
                cb[c] = ab > 0 ? backdrop.data[i + c] / ab : 0;
            }
            FilterEffects.mix(mode, cb, cs, mixed);
            if (composite) {
                for (let c: number = 0; c < 3; c++) {
                    out.data[i + c] = as * (1 - ab) * cs[c] + ab * (1 - as) * cb[c] + as * ab * mixed[c];
                }
                out.data[i + 3] = as + ab * (1 - as);
            } else {
                for (let c: number = 0; c < 3; c++) {
                    out.data[i + c] = as * ((1 - ab) * cs[c] + ab * mixed[c]);
                }
                out.data[i + 3] = as;
            }
        }
        return out;
    }

    private static mix(mode: string, cb: number[], cs: number[], out: number[]): void {
        switch (mode) {
            case "hue":
                FilterEffects.setLum(FilterEffects.setSat(cs, FilterEffects.sat(cb)), FilterEffects.lum(cb), out);
                return;
            case "saturation":
                FilterEffects.setLum(FilterEffects.setSat(cb, FilterEffects.sat(cs)), FilterEffects.lum(cb), out);
                return;
            case "color":
                FilterEffects.setLum(cs, FilterEffects.lum(cb), out);
                return;
            case "luminosity":
                FilterEffects.setLum(cb, FilterEffects.lum(cs), out);
                return;
            default:
                for (let c: number = 0; c < 3; c++) {
                    out[c] = FilterEffects.separable(mode, cb[c], cs[c]);
                }
        }
    }

    private static separable(mode: string, b: number, s: number): number {
        switch (mode) {
            case "multiply":
                return b * s;
            case "screen":
                return b + s - b * s;
            case "overlay":
                return FilterEffects.separable("hard-light", s, b);
            case "darken":
                return Math.min(b, s);
            case "lighten":
                return Math.max(b, s);
            case "color-dodge":
                if (b === 0) {
                    return 0;
                }
                return s >= 1 ? 1 : Math.min(1, b / (1 - s));
            case "color-burn":
                if (b >= 1) {
                    return 1;
                }
                return s <= 0 ? 0 : 1 - Math.min(1, (1 - b) / s);
            case "hard-light":
                if (s <= 0.5) {
                    return b * 2 * s;
                }
                return b + (2 * s - 1) - b * (2 * s - 1);
            case "soft-light": {
                if (s <= 0.5) {
                    return b - (1 - 2 * s) * b * (1 - b);
                }
                const d: number = b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b);
                return b + (2 * s - 1) * (d - b);
            }
            case "difference":
                return Math.abs(b - s);
            case "exclusion":
                return b + s - 2 * b * s;
            default:
                return s;
        }
    }

    private static lum(c: number[]): number {
        return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    }

    private static sat(c: number[]): number {
        return Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
    }

    private static setLum(c: number[], l: number, out: number[]): void {
        const d: number = l - FilterEffects.lum(c);
        const r: number = c[0] + d;
        const g: number = c[1] + d;
        const b: number = c[2] + d;
        const lum: number = 0.3 * r + 0.59 * g + 0.11 * b;
        const n: number = Math.min(r, g, b);
        const x: number = Math.max(r, g, b);
        const values: number[] = [r, g, b];
        for (let i: number = 0; i < 3; i++) {
            let v: number = values[i];
            if (n < 0) {
                v = lum + (v - lum) * lum / (lum - n);
            }
            if (x > 1) {
                v = lum + (v - lum) * (1 - lum) / (x - lum);
            }
            out[i] = v;
        }
    }

    private static setSat(c: number[], s: number): number[] {
        const result: number[] = [0, 0, 0];
        const max: number = Math.max(c[0], c[1], c[2]);
        const min: number = Math.min(c[0], c[1], c[2]);
        if (max > min) {
            for (let i: number = 0; i < 3; i++) {
                result[i] = (c[i] - min) * s / (max - min);
            }
        }
        return result;
    }
}
