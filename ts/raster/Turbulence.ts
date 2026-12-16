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

export class Turbulence {

    private static readonly RAND_M: number = 2147483647;
    private static readonly RAND_A: number = 16807;
    private static readonly RAND_Q: number = 127773;
    private static readonly RAND_R: number = 2836;
    private static readonly B_SIZE: number = 0x100;
    private static readonly BM: number = 0xff;
    private static readonly PERLIN_N: number = 0x1000;

    private readonly lattice: Int32Array = new Int32Array(Turbulence.B_SIZE + Turbulence.B_SIZE + 2);
    private readonly gradient: Float64Array = new Float64Array(4 * (Turbulence.B_SIZE + Turbulence.B_SIZE + 2) * 2);

    constructor(seed: number) {
        this.init(Math.trunc(seed));
    }

    private static setupSeed(seed: number): number {
        let value: number = seed;
        if (value <= 0) {
            value = -(value % (Turbulence.RAND_M - 1)) + 1;
        }
        if (value > Turbulence.RAND_M - 1) {
            value = Turbulence.RAND_M - 1;
        }
        return value;
    }

    private static random(seed: number): number {
        let result: number = Turbulence.RAND_A * (seed % Turbulence.RAND_Q) - Turbulence.RAND_R * Math.trunc(seed / Turbulence.RAND_Q);
        if (result <= 0) {
            result += Turbulence.RAND_M;
        }
        return result;
    }

    private gradientAt(channel: number, index: number): number {
        return (channel * (Turbulence.B_SIZE + Turbulence.B_SIZE + 2) + index) * 2;
    }

    private init(initial: number): void {
        let seed: number = Turbulence.setupSeed(initial);
        const size: number = Turbulence.B_SIZE;
        for (let k: number = 0; k < 4; k++) {
            for (let i: number = 0; i < size; i++) {
                this.lattice[i] = i;
                const at: number = this.gradientAt(k, i);
                do {
                    for (let j: number = 0; j < 2; j++) {
                        seed = Turbulence.random(seed);
                        this.gradient[at + j] = ((seed % (size + size)) - size) / size;
                    }
                } while (this.gradient[at] === 0 && this.gradient[at + 1] === 0);
                const s: number = Math.sqrt(this.gradient[at] * this.gradient[at] + this.gradient[at + 1] * this.gradient[at + 1]);
                if (s > 1) {
                    i--;
                    continue;
                }
                this.gradient[at] /= s;
                this.gradient[at + 1] /= s;
            }
        }
        for (let i: number = size - 1; i > 0; i--) {
            const k: number = this.lattice[i];
            seed = Turbulence.random(seed);
            const j: number = seed % size;
            this.lattice[i] = this.lattice[j];
            this.lattice[j] = k;
        }
        for (let i: number = 0; i < size + 2; i++) {
            this.lattice[size + i] = this.lattice[i];
            for (let k: number = 0; k < 4; k++) {
                const from: number = this.gradientAt(k, i);
                const to: number = this.gradientAt(k, size + i);
                this.gradient[to] = this.gradient[from];
                this.gradient[to + 1] = this.gradient[from + 1];
            }
        }
    }

    private noise2(channel: number, x: number, y: number, stitch: number[] | undefined): number {
        let t: number = x + Turbulence.PERLIN_N;
        let bx0: number = Math.trunc(t);
        let bx1: number = bx0 + 1;
        const rx0: number = t - Math.trunc(t);
        const rx1: number = rx0 - 1;
        t = y + Turbulence.PERLIN_N;
        let by0: number = Math.trunc(t);
        let by1: number = by0 + 1;
        const ry0: number = t - Math.trunc(t);
        const ry1: number = ry0 - 1;
        if (stitch !== undefined) {
            if (bx0 >= stitch[2]) {
                bx0 -= stitch[0];
            }
            if (bx1 >= stitch[2]) {
                bx1 -= stitch[0];
            }
            if (by0 >= stitch[3]) {
                by0 -= stitch[1];
            }
            if (by1 >= stitch[3]) {
                by1 -= stitch[1];
            }
        }
        bx0 &= Turbulence.BM;
        bx1 &= Turbulence.BM;
        by0 &= Turbulence.BM;
        by1 &= Turbulence.BM;
        const i: number = this.lattice[bx0];
        const j: number = this.lattice[bx1];
        const b00: number = this.lattice[i + by0];
        const b10: number = this.lattice[j + by0];
        const b01: number = this.lattice[i + by1];
        const b11: number = this.lattice[j + by1];
        const sx: number = rx0 * rx0 * (3 - 2 * rx0);
        const sy: number = ry0 * ry0 * (3 - 2 * ry0);
        let q: number = this.gradientAt(channel, b00);
        let u: number = rx0 * this.gradient[q] + ry0 * this.gradient[q + 1];
        q = this.gradientAt(channel, b10);
        let v: number = rx1 * this.gradient[q] + ry0 * this.gradient[q + 1];
        const a: number = u + sx * (v - u);
        q = this.gradientAt(channel, b01);
        u = rx0 * this.gradient[q] + ry1 * this.gradient[q + 1];
        q = this.gradientAt(channel, b11);
        v = rx1 * this.gradient[q] + ry1 * this.gradient[q + 1];
        const b: number = u + sx * (v - u);
        return a + sy * (b - a);
    }

    value(channel: number, px: number, py: number, frequencyX: number, frequencyY: number, octaves: number, fractal: boolean, stitching: boolean, tileX: number, tileY: number, tileWidth: number, tileHeight: number): number {
        let fx: number = frequencyX;
        let fy: number = frequencyY;
        let stitch: number[] | undefined;
        if (stitching) {
            if (fx !== 0) {
                const low: number = Math.floor(tileWidth * fx) / tileWidth;
                const high: number = Math.ceil(tileWidth * fx) / tileWidth;
                fx = fx / low < high / fx ? low : high;
            }
            if (fy !== 0) {
                const low: number = Math.floor(tileHeight * fy) / tileHeight;
                const high: number = Math.ceil(tileHeight * fy) / tileHeight;
                fy = fy / low < high / fy ? low : high;
            }
            const width: number = Math.trunc(tileWidth * fx + 0.5);
            const height: number = Math.trunc(tileHeight * fy + 0.5);
            stitch = [width, height, Math.trunc(tileX * fx + Turbulence.PERLIN_N + width), Math.trunc(tileY * fy + Turbulence.PERLIN_N + height)];
        }
        let sum: number = 0;
        let x: number = px * fx;
        let y: number = py * fy;
        let ratio: number = 1;
        for (let octave: number = 0; octave < octaves; octave++) {
            const noise: number = this.noise2(channel, x, y, stitch);
            sum += (fractal ? noise : Math.abs(noise)) / ratio;
            x *= 2;
            y *= 2;
            ratio *= 2;
            if (stitch !== undefined) {
                stitch[0] *= 2;
                stitch[2] = 2 * stitch[2] - Turbulence.PERLIN_N;
                stitch[1] *= 2;
                stitch[3] = 2 * stitch[3] - Turbulence.PERLIN_N;
            }
        }
        return sum;
    }
}
