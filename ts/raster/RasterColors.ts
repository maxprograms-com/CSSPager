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
import { IccTransform } from "../pdf/IccTransform.js";
import type { ColorSpaceResource } from "../writer/PdfColorSpaces.js";
import { PdfColorSpaces } from "../writer/PdfColorSpaces.js";
import { PdfSyntax } from "../writer/PdfSyntax.js";
import type { PdfFunctions } from "./PdfFunctions.js";
import type { PdfObjectReader, PdfValue } from "./PdfObjectReader.js";

const LUMINOSITY: number = 0;
const NATIVE: number = 1;
const SRGB: number = 2;
const INTENT: string = "relative-colorimetric";
const LAB_DECODE: ReadonlyArray<number> = [0, 100, -128, 127, -128, 127];
const D65_X: number = 0.3127 / 0.329;
const D65_Z: number = (1 - 0.3127 - 0.329) / 0.329;

export class RasterColors {

    private readonly reader: PdfObjectReader;
    private readonly functions: PdfFunctions;
    private readonly spaces: ColorSpaces = new ColorSpaces();
    private readonly syntax: PdfSyntax = new PdfSyntax();
    private readonly profiles: Map<number, IccTransform> = new Map<number, IccTransform>();
    private readonly found: Map<string, PdfValue> = new Map<string, PdfValue>();
    mode: number = LUMINOSITY;
    recording: boolean = false;
    private native: string = "";
    private composed: number = 1;
    subtractive: boolean = false;
    unreadable: boolean = false;

    constructor(reader: PdfObjectReader, functions: PdfFunctions) {
        this.reader = reader;
        this.functions = functions;
    }

    get count(): number {
        return this.mode === LUMINOSITY ? 1 : this.composed;
    }

    get key(): string {
        return this.mode + "|" + (this.mode === NATIVE ? this.native : "");
    }

    get luminous(): boolean {
        return this.mode === LUMINOSITY;
    }

    survey(): void {
        this.luminosity();
        this.found.clear();
        this.recording = true;
    }

    luminosity(): void {
        this.mode = LUMINOSITY;
        this.recording = false;
    }

    standardRgb(): void {
        this.mode = SRGB;
        this.composed = 3;
        this.subtractive = false;
        this.recording = false;
    }

    compose(): ColorSpaceResource {
        // ISO 32000-2 §11.3.4 composites in one space: that of the content where it has one, to which gray converts, else sRGB.
        const others: Array<string> = Array.from(this.found.keys()).filter((key: string) => key !== JSON.stringify("/DeviceGray"));
        const only: PdfValue = others.length === 0 ? "/DeviceGray" : this.found.get(others[0]) as PdfValue;
        const single: boolean = others.length === 0
            || others.length === 1 && (this.found.size === 1 || only === "/DeviceRGB" || only === "/DeviceCMYK");
        this.recording = false;
        if (!single) {
            this.mode = SRGB;
            this.composed = 3;
            this.subtractive = false;
            return PdfColorSpaces.RGB;
        }
        const family: PdfValue | undefined = this.family(only);
        this.mode = NATIVE;
        this.native = JSON.stringify(only);
        this.composed = this.components(only);
        this.subtractive = family === "/DeviceCMYK" || family === "/Separation" || family === "/DeviceN";
        const value: string = this.serialized(only);
        return { key: value, value, components: this.composed };
    }

    components(space: PdfValue): number {
        const value: PdfValue | undefined = this.reader.resolve(space);
        if (!Array.isArray(value)) {
            return value === "/DeviceRGB" ? 3 : (value === "/DeviceCMYK" ? 4 : 1);
        }
        const family: PdfValue = value[0];
        if (family === "/ICCBased") {
            return this.reader.dictionary(value[1]).get("/N") as number;
        }
        if (family === "/DeviceN") {
            return (this.reader.resolve(value[1]) as Array<PdfValue>).length;
        }
        return family === "/CalRGB" || family === "/Lab" ? 3 : 1;
    }

    family(space: PdfValue): PdfValue | undefined {
        const value: PdfValue | undefined = this.reader.resolve(space);
        return Array.isArray(value) ? value[0] : value;
    }

    decode(space: PdfValue): ReadonlyArray<number> {
        // ISO 32000-2 §8.9.5.2, Table 88: the default Decode of a Lab image is the range of its space.
        return this.family(space) === "/Lab" ? LAB_DECODE : [];
    }

    convert(space: PdfValue, color: ReadonlyArray<number>, out: Float32Array, at: number): void {
        if (this.mode === LUMINOSITY) {
            if (this.recording) {
                const base: PdfValue = this.base(space);
                this.found.set(JSON.stringify(base), base);
            }
            out[at] = this.gray(space, color);
        } else if (this.mode === SRGB) {
            const rgb: ReadonlyArray<number> = this.srgb(space, color);
            for (let channel: number = 0; channel < 3; channel++) {
                out[at + channel] = rgb[channel];
            }
        } else {
            this.natively(space, color, out, at);
        }
    }

    private base(space: PdfValue): PdfValue {
        const value: PdfValue = this.reader.resolve(space) as PdfValue;
        return Array.isArray(value) && value[0] === "/Indexed" ? this.base(value[1]) : value;
    }

    private entry(parts: ReadonlyArray<PdfValue>, index: number): ReadonlyArray<number> {
        // The bytes of a table cover the range of each component of its base.
        const base: PdfValue = parts[1];
        const count: number = this.components(base);
        const lookup: Buffer = this.lookup(parts[3]);
        const start: number = Math.round(index) * count;
        const range: ReadonlyArray<number> = this.decode(base);
        return Array.from(lookup.subarray(start, start + count), (byte: number, channel: number): number =>
            range.length === 0 ? byte / 255 : range[2 * channel] + byte / 255 * (range[2 * channel + 1] - range[2 * channel]));
    }

    private gray(space: PdfValue, color: ReadonlyArray<number>): number {
        // ISO 32000-2 §11.6.5.2: the luminosity of a soft mask is that of the colour in the space of its group.
        const value: PdfValue | undefined = this.reader.resolve(space);
        const family: PdfValue | undefined = this.family(space);
        if (family === "/Lab") {
            return (color[0] ?? 0) / 100;
        }
        if (family === "/Indexed") {
            const parts: Array<PdfValue> = value as Array<PdfValue>;
            return this.gray(parts[1], this.entry(parts, color[0] ?? 0));
        }
        if (family === "/Separation" || family === "/DeviceN") {
            const parts: Array<PdfValue> = value as Array<PdfValue>;
            return this.gray(parts[2], this.functions.evaluate(parts[3], color));
        }
        const count: number = this.components(space);
        if (count === 3) {
            return 0.3 * (color[0] ?? 0) + 0.59 * (color[1] ?? 0) + 0.11 * (color[2] ?? 0);
        }
        if (count === 4) {
            return 1 - Math.min(1, 0.3 * (color[0] ?? 0) + 0.59 * (color[1] ?? 0) + 0.11 * (color[2] ?? 0) + (color[3] ?? 0));
        }
        return color[0] ?? 0;
    }

    private natively(space: PdfValue, color: ReadonlyArray<number>, out: Float32Array, at: number): void {
        const value: PdfValue = this.reader.resolve(space) as PdfValue;
        if (Array.isArray(value) && value[0] === "/Indexed") {
            this.natively(value[1], this.entry(value, color[0] ?? 0), out, at);
            return;
        }
        if (JSON.stringify(value) === this.native) {
            const lab: boolean = this.family(value) === "/Lab";
            for (let channel: number = 0; channel < this.composed; channel++) {
                const part: number = color[channel] ?? 0;
                // An image holds Lab as fractions of the range of each component.
                out[at + channel] = lab ? (part - LAB_DECODE[2 * channel]) / (LAB_DECODE[2 * channel + 1] - LAB_DECODE[2 * channel]) : part;
            }
            return;
        }
        // ISO 32000-2 §10.4.2: gray g is the g of each of RGB, and in CMYK black 1 - g alone.
        for (let channel: number = 0; channel < this.composed; channel++) {
            out[at + channel] = this.composed === 4 ? (channel === 3 ? 1 - (color[0] ?? 0) : 0) : color[0] ?? 0;
        }
    }

    private srgb(space: PdfValue, color: ReadonlyArray<number>): ReadonlyArray<number> {
        const value: PdfValue = this.reader.resolve(space) as PdfValue;
        if (!Array.isArray(value)) {
            return this.device(color, this.components(value));
        }
        const family: PdfValue = value[0];
        if (family === "/Indexed") {
            return this.srgb(value[1], this.entry(value, color[0] ?? 0));
        }
        if (family === "/Separation" || family === "/DeviceN") {
            return this.srgb(value[2], this.functions.evaluate(value[3], color));
        }
        if (family === "/Lab") {
            return this.converted("lab", [color[0] ?? 0, color[1] ?? 0, color[2] ?? 0]);
        }
        if (family === "/ICCBased") {
            const transform: IccTransform = this.transform(value[1]);
            const connected: Array<number> | undefined = transform.toConnection(color.slice(0, this.components(value)));
            return connected === undefined ? this.device(color, this.components(value)) : this.converted(transform.connection, [connected[0], connected[1], connected[2]]);
        }
        const entries: Map<string, PdfValue> = this.reader.dictionary(value[1]);
        if (family === "/CalGray") {
            const linear: number = Math.pow(color[0] ?? 0, (entries.get("/Gamma") as number | undefined) ?? 1);
            return this.converted("srgb-linear", [linear, linear, linear]);
        }
        // ISO 32000-2 §8.6.5.3: the columns of the matrix are the three primaries in CIE XYZ, here scaled to the D65 white.
        const gamma: ReadonlyArray<number> = this.reader.numbers(entries.get("/Gamma"), [1, 1, 1]);
        const matrix: ReadonlyArray<number> = this.reader.numbers(entries.get("/Matrix"), [1, 0, 0, 0, 1, 0, 0, 0, 1]);
        const white: ReadonlyArray<number> = this.reader.numbers(entries.get("/WhitePoint"), [D65_X, 1, D65_Z]);
        const linear: ReadonlyArray<number> = gamma.map((power: number, channel: number) => Math.pow(color[channel] ?? 0, power));
        const [x, y, z]: Array<number> = [0, 1, 2].map((row: number) => matrix[row] * linear[0] + matrix[3 + row] * linear[1] + matrix[6 + row] * linear[2]);
        return this.converted("xyz-d65", [x * D65_X / white[0], y, z * D65_Z / white[2]]);
    }

    private device(color: ReadonlyArray<number>, count: number): ReadonlyArray<number> {
        // ISO 32000-2 §10.4.2: the conversions between the device spaces.
        if (count === 4) {
            return [0, 1, 2].map((channel: number) => 1 - Math.min(1, (color[channel] ?? 0) + (color[3] ?? 0)));
        }
        return count === 3 ? [color[0] ?? 0, color[1] ?? 0, color[2] ?? 0] : [color[0] ?? 0, color[0] ?? 0, color[0] ?? 0];
    }

    private converted(space: ColorSpace, components: readonly [number, number, number]): ReadonlyArray<number> {
        const color: ColorValue = { kind: "color", space, components, alpha: 1, legacy: false };
        const result: ColorValue = this.spaces.convert(color, "srgb");
        return [0, 1, 2].map((channel: number) => Math.max(0, Math.min(1, result.components[channel] ?? 0)));
    }

    private transform(profile: PdfValue): IccTransform {
        const object: number = (profile as { object: number }).object;
        let found: IccTransform | undefined = this.profiles.get(object);
        if (found === undefined) {
            found = new IccTransform(this.reader.decoded(object), INTENT);
            this.profiles.set(object, found);
        }
        return found;
    }

    private serialized(value: PdfValue): string {
        if (Array.isArray(value)) {
            return "[" + value.map((item: PdfValue) => this.serialized(item)).join(" ") + "]";
        }
        if (this.reader.isReference(value)) {
            return this.syntax.reference(value.object);
        }
        return typeof value === "string" && value.startsWith("/") ? this.syntax.name(value.substring(1)) : String(value);
    }

    private lookup(value: PdfValue): Buffer {
        return Buffer.isBuffer(value) ? value : this.reader.decoded((value as { object: number }).object);
    }
}
