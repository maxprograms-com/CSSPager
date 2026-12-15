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

import { ColorSpaces } from "../css/values/ColorSpaces.js";
import type { ColorSpace, ColorValue } from "../css/values/CssValue.js";
import type { ImageSamples } from "./ImageFormats.js";

const D65: readonly [number, number] = [0.3127, 0.329];
const ILLUMINANT_C: readonly [number, number] = [0.31, 0.316];
const PRIMARIES: ReadonlyMap<number, ReadonlyArray<number>> = new Map<number, ReadonlyArray<number>>([
    [1, [...D65, 0.64, 0.33, 0.3, 0.6, 0.15, 0.06]], [4, [...ILLUMINANT_C, 0.67, 0.33, 0.21, 0.71, 0.14, 0.08]],
    [5, [...D65, 0.64, 0.33, 0.29, 0.6, 0.15, 0.06]], [6, [...D65, 0.63, 0.34, 0.31, 0.595, 0.155, 0.07]],
    [7, [...D65, 0.63, 0.34, 0.31, 0.595, 0.155, 0.07]], [8, [...ILLUMINANT_C, 0.681, 0.319, 0.243, 0.692, 0.145, 0.049]],
    [9, [...D65, 0.708, 0.292, 0.17, 0.797, 0.131, 0.046]], [11, [0.314, 0.351, 0.68, 0.32, 0.265, 0.69, 0.15, 0.06]],
    [12, [...D65, 0.68, 0.32, 0.265, 0.69, 0.15, 0.06]], [22, [...D65, 0.63, 0.34, 0.295, 0.605, 0.155, 0.077]]
]);
const XYZ_PRIMARIES: number = 10;
const TRANSFERS: ReadonlySet<number> = new Set<number>([1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
const DECODED_BY_CSS: ReadonlyMap<number, readonly [ColorSpace, ColorSpace]> = new Map<number, readonly [ColorSpace, ColorSpace]>([
    [13, ["srgb", "srgb-linear"]], [16, ["rec2100-pq", "rec2100-linear"]], [18, ["rec2100-hlg", "rec2100-linear"]]
]);

export class CodingPoints {

    private readonly spaces: ColorSpaces = new ColorSpaces();

    understands(points: Buffer): boolean {
        // PNG 3 §11.3.2.6: the matrix coefficients of a PNG image are 0, RGB; a chunk that is not understood leaves the colour
        // to the chunks after it in precedence.
        return points.length === 4 && (points[0] === XYZ_PRIMARIES || PRIMARIES.has(points[0])) && TRANSFERS.has(points[1]) && points[2] === 0;
    }

    chromaticities(points: Buffer): ReadonlyArray<number> | undefined {
        // H.273 Table 2: the white point, then red, green and blue; undefined for the primaries that are CIE XYZ itself.
        return PRIMARIES.get(points[0]);
    }

    linear(image: ImageSamples, points: Buffer): ImageSamples {
        const count: number = image.width * image.height;
        const table: Uint16Array = this.table(image.bits, points[1], points[3] !== 0);
        const pixels: Buffer = Buffer.allocUnsafe(count * 6);
        const wide: boolean = image.bits === 16;
        for (let index: number = 0; index < count; index++) {
            for (let channel: number = 0; channel < 3; channel++) {
                const at: number = index * image.channels + (image.channels === 1 ? 0 : channel);
                pixels.writeUInt16BE(table[wide ? image.pixels.readUInt16BE(at * 2) : image.pixels[at]], (index * 3 + channel) * 2);
            }
        }
        const result: ImageSamples = { width: image.width, height: image.height, channels: 3, bits: 16, pixels };
        if (image.alpha !== undefined) {
            const alpha: Buffer = Buffer.allocUnsafe(count * 2);
            for (let index: number = 0; index < count; index++) {
                alpha.writeUInt16BE(wide ? image.alpha.readUInt16BE(index * 2) : image.alpha[index] * 0x101, index * 2);
            }
            result.alpha = alpha;
        }
        return result;
    }

    private table(bits: number, transfer: number, full: boolean): Uint16Array {
        // H.273 §8.3: a full range sample spans all its values, a narrow range one runs from 16 to 235 in eight bits.
        const size: number = 1 << bits;
        const black: number = full ? 0 : 16 << (bits - 8);
        const span: number = full ? size - 1 : 219 << (bits - 8);
        const table: Uint16Array = new Uint16Array(size);
        for (let value: number = 0; value < size; value++) {
            const light: number = this.light(Math.min(1, Math.max(0, (value - black) / span)), transfer);
            table[value] = Math.round(Math.min(1, Math.max(0, light)) * 0xFFFF);
        }
        return table;
    }

    private light(value: number, transfer: number): number {
        // H.273 Table 3, undone. For 1, 6, 14 and 15 its §8.2 gives the display function of BT.1886, the 2.4 power that CSS
        // Color 4 takes for rec2020; light above SDR white, which PQ and HLG encode, is clipped.
        const pair: readonly [ColorSpace, ColorSpace] | undefined = DECODED_BY_CSS.get(transfer);
        if (pair !== undefined) {
            const color: ColorValue = { kind: "color", space: pair[0], components: [value, value, value], alpha: 1, legacy: false };
            return this.spaces.convert(color, pair[1]).components[0] ?? 0;
        }
        switch (transfer) {
            case 4:
                return Math.pow(value, 2.2);
            case 5:
                return Math.pow(value, 2.8);
            case 7:
                return value < 0.0912 ? value / 4 : Math.pow((value + 0.1115) / 1.1115, 1 / 0.45);
            case 8:
                return value;
            case 9:
                return value <= 0 ? 0 : Math.pow(10, 2 * (value - 1));
            case 10:
                return value <= 0 ? 0 : Math.pow(10, 2.5 * (value - 1));
            case 11:
            case 12:
                return value < 0.0812 ? value / 4.5 : Math.pow((value + 0.099) / 1.099, 1 / 0.45);
            case 17:
                return Math.pow(value, 2.6) * 52.37 / 48;
            default:
                return Math.pow(value, 2.4);
        }
    }
}
