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

import { FilterLight } from "./FilterLight.js";
import { FilterPixels } from "./FilterPixels.js";

export class FilterLighting {

    static render(input: FilterPixels, light: FilterLight, surfaceScale: number, constant: number, exponent: number, color: number[], specular: boolean, originX: number, originY: number, stepX: number, stepY: number): FilterPixels {
        // Light positions and the surface scale are in pixels, so the unit step of the Sobel filter is one pixel.
        const w: number = input.width;
        const h: number = input.height;
        const out: FilterPixels = new FilterPixels(w, h);
        const to: number[] = [0, 0, 0];
        for (let y: number = 0; y < h; y++) {
            for (let x: number = 0; x < w; x++) {
                const left: number = x > 0 ? -1 : 0;
                const right: number = x < w - 1 ? 1 : 0;
                const up: number = y > 0 ? -1 : 0;
                const down: number = y < h - 1 ? 1 : 0;
                let gx: number = 0;
                let weightsX: number = 0;
                for (let j: number = up; j <= down; j++) {
                    const row: number = j === 0 ? 2 : 1;
                    weightsX += row;
                    gx += row * (input.at(Math.round(x + right * stepX), Math.round(y + j * stepY), 3) - input.at(Math.round(x + left * stepX), Math.round(y + j * stepY), 3));
                }
                let gy: number = 0;
                let weightsY: number = 0;
                for (let i: number = left; i <= right; i++) {
                    const column: number = i === 0 ? 2 : 1;
                    weightsY += column;
                    gy += column * (input.at(Math.round(x + i * stepX), Math.round(y + down * stepY), 3) - input.at(Math.round(x + i * stepX), Math.round(y + up * stepY), 3));
                }
                const spanX: number = right - left;
                const spanY: number = down - up;
                let nx: number = 0;
                let ny: number = 0;
                if (spanX > 0 && weightsX > 0) {
                    nx = -surfaceScale * (2 / (weightsX * spanX * stepX)) * gx;
                }
                if (spanY > 0 && weightsY > 0) {
                    ny = -surfaceScale * (2 / (weightsY * spanY * stepY)) * gy;
                }
                const norm: number = Math.sqrt(nx * nx + ny * ny + 1);
                nx /= norm;
                ny /= norm;
                const nz: number = 1 / norm;
                const z: number = surfaceScale * input.data[(y * w + x) * 4 + 3];
                light.toward(originX + x, originY + y, z, to);
                const strength: number = light.intensity(to);
                let factor: number;
                if (specular) {
                    const hx: number = to[0];
                    const hy: number = to[1];
                    const hz: number = to[2] + 1;
                    const length: number = Math.sqrt(hx * hx + hy * hy + hz * hz);
                    const dot: number = length > 0 ? (nx * hx + ny * hy + nz * hz) / length : 0;
                    factor = constant * Math.pow(Math.max(0, dot), exponent);
                } else {
                    factor = constant * Math.max(0, nx * to[0] + ny * to[1] + nz * to[2]);
                }
                const at: number = (y * w + x) * 4;
                const r: number = Math.min(1, Math.max(0, factor * color[0] * strength));
                const g: number = Math.min(1, Math.max(0, factor * color[1] * strength));
                const b: number = Math.min(1, Math.max(0, factor * color[2] * strength));
                if (specular) {
                    const a: number = Math.max(r, g, b);
                    out.data[at] = r;
                    out.data[at + 1] = g;
                    out.data[at + 2] = b;
                    out.data[at + 3] = a;
                } else {
                    out.data[at] = r;
                    out.data[at + 1] = g;
                    out.data[at + 2] = b;
                    out.data[at + 3] = 1;
                }
            }
        }
        return out;
    }
}
