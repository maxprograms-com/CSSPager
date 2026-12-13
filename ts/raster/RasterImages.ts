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

import type { JpegSamples } from "../images/JpegDecoder.js";
import { JpegDecoder } from "../images/JpegDecoder.js";
import type { PdfObjectReader, PdfValue } from "./PdfObjectReader.js";
import type { RasterColors } from "./RasterColors.js";

const UNDECODED_GRAY: number = 128 / 255;

export class RasterImages {

    private readonly reader: PdfObjectReader;
    private readonly colors: RasterColors;
    private readonly images: Map<string, (u: number, v: number, out: Float32Array) => number> = new Map<string, (u: number, v: number, out: Float32Array) => number>();

    constructor(reader: PdfObjectReader, colors: RasterColors) {
        this.reader = reader;
        this.colors = colors;
    }

    source(number: number, count: number): (u: number, v: number, out: Float32Array) => number {
        const key: string = number + "|" + count + "|" + this.colors.key;
        let found: ((u: number, v: number, out: Float32Array) => number) | undefined = this.images.get(key);
        if (found === undefined) {
            found = this.decode(number, count);
            this.images.set(key, found);
        }
        return found;
    }

    private decode(number: number, count: number): (u: number, v: number, out: Float32Array) => number {
        // The colors are read only where they make the image's transparency or a luminosity mask.
        const dictionary: Map<string, PdfValue> = this.reader.object(number) as Map<string, PdfValue>;
        const width: number = dictionary.get("/Width") as number;
        const height: number = dictionary.get("/Height") as number;
        const mask: PdfValue | undefined = dictionary.get("/SMask");
        const key: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/Mask"));
        let alpha: Float32Array | undefined;
        let paint: Float32Array | undefined;
        const opacity: readonly [Uint16Array, number, number] | undefined = this.reader.isReference(mask) ? this.samples(mask.object, width, height) : undefined;
        if (opacity !== undefined) {
            alpha = new Float32Array(width * height);
            for (let index: number = 0; index < alpha.length; index++) {
                alpha[index] = opacity[0][index] / opacity[2];
            }
        }
        const colored: readonly [Uint16Array, number, number] | undefined = count > 0 || key.length > 0 ? this.samples(number, width, height) : undefined;
        if (count > 0 && colored === undefined) {
            paint = new Float32Array(width * height * count).fill(UNDECODED_GRAY);
            this.colors.unreadable = this.colors.unreadable || !this.colors.luminous;
        }
        if (colored !== undefined) {
            const [values, components, maximum]: readonly [Uint16Array, number, number] = colored;
            const space: PdfValue = dictionary.get("/ColorSpace") as PdfValue;
            const family: PdfValue | undefined = count > 0 ? this.colors.family(space) : undefined;
            const decode: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/Decode"), count > 0 ? this.colors.decode(space) : []);
            if (key.length > 0) {
                alpha = new Float32Array(width * height).fill(1);
            }
            if (count > 0) {
                paint = new Float32Array(width * height * count);
            }
            const color: Array<number> = new Array<number>(components);
            for (let pixel: number = 0; pixel < width * height; pixel++) {
                let keyed: boolean = key.length > 0;
                for (let channel: number = 0; channel < components; channel++) {
                    const value: number = values[pixel * components + channel];
                    keyed = keyed && value >= key[2 * channel] && value <= key[2 * channel + 1];
                    const part: number = value / maximum;
                    color[channel] = family === "/Indexed" ? value
                        : (2 * channel + 1 >= decode.length ? part : decode[2 * channel] + part * (decode[2 * channel + 1] - decode[2 * channel]));
                }
                if (keyed && alpha !== undefined) {
                    alpha[pixel] = 0;
                }
                if (paint !== undefined) {
                    this.colors.convert(space, color, paint, pixel * count);
                }
            }
        }
        // ISO 32000-2 §8.9.4: an image fills the unit square, its first row at the top.
        return (u: number, v: number, out: Float32Array): number => {
            const column: number = Math.min(width - 1, Math.max(0, Math.floor(u * width)));
            const row: number = Math.min(height - 1, Math.max(0, Math.floor((1 - v) * height)));
            const index: number = row * width + column;
            for (let channel: number = 0; channel < count && paint !== undefined; channel++) {
                out[channel] = paint[index * count + channel];
            }
            return alpha?.[index] ?? 1;
        };
    }

    private samples(number: number, width: number, height: number): readonly [Uint16Array, number, number] | undefined {
        // The samples, the components of each pixel and the largest value a sample can have.
        const dictionary: Map<string, PdfValue> = this.reader.object(number) as Map<string, PdfValue>;
        const filter: PdfValue | undefined = dictionary.get("/Filter");
        if (filter === "/DCTDecode") {
            const decoded: JpegSamples | undefined = new JpegDecoder().samples(this.reader.data(number));
            return decoded === undefined ? undefined : [decoded.pixels, decoded.components, (1 << decoded.bits) - 1];
        }
        if (filter === "/JPXDecode") {
            return undefined;
        }
        const components: number = this.colors.components(dictionary.get("/ColorSpace") as PdfValue);
        const bits: number = dictionary.get("/BitsPerComponent") as number;
        const stride: number = Math.ceil(width * components * bits / 8);
        let data: Buffer = this.reader.decoded(number);
        const parameters: Map<string, PdfValue> = this.reader.dictionary(dictionary.get("/DecodeParms"));
        if (((parameters.get("/Predictor") as number | undefined) ?? 1) >= 10) {
            data = this.unfiltered(data, stride, height, Math.max(1, components * bits >> 3));
        }
        const values: Uint16Array = new Uint16Array(width * height * components);
        for (let row: number = 0; row < height; row++) {
            for (let index: number = 0; index < width * components; index++) {
                const at: number = row * stride + Math.floor(index * bits / 8);
                values[row * width * components + index] = bits === 16 ? data.readUInt16BE(at)
                    : (bits === 8 ? data[at] : data[at] >> 8 - bits - index * bits % 8 & (1 << bits) - 1);
            }
        }
        return [values, components, (1 << bits) - 1];
    }

    private unfiltered(data: Buffer, stride: number, height: number, step: number): Buffer {
        // PNG 3 §9: each row starts with the type of the filter that its bytes went through.
        const result: Buffer = Buffer.alloc(stride * height);
        for (let row: number = 0; row < height; row++) {
            const type: number = data[row * (stride + 1)];
            for (let index: number = 0; index < stride; index++) {
                const left: number = index >= step ? result[row * stride + index - step] : 0;
                const up: number = row > 0 ? result[(row - 1) * stride + index] : 0;
                const corner: number = row > 0 && index >= step ? result[(row - 1) * stride + index - step] : 0;
                let predicted: number = 0;
                if (type === 1) {
                    predicted = left;
                } else if (type === 2) {
                    predicted = up;
                } else if (type === 3) {
                    predicted = left + up >> 1;
                } else if (type === 4) {
                    const estimate: number = left + up - corner;
                    const a: number = Math.abs(estimate - left);
                    const b: number = Math.abs(estimate - up);
                    const c: number = Math.abs(estimate - corner);
                    predicted = a <= b && a <= c ? left : (b <= c ? up : corner);
                }
                result[row * stride + index] = data[row * (stride + 1) + 1 + index] + predicted & 255;
            }
        }
        return result;
    }
}
