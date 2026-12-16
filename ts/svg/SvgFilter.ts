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

import type { XMLElement } from "typesxml";
import type { CssValue, FunctionValue } from "../css/values/CssValue.js";
import type { ImageFormats, ImageSamples } from "../images/ImageFormats.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import type { Coverage } from "../raster/AlphaRenderer.js";
import { FilterEffects } from "../raster/FilterEffects.js";
import { FilterLight } from "../raster/FilterLight.js";
import { FilterLighting } from "../raster/FilterLighting.js";
import type { EdgeMode } from "../raster/FilterPixels.js";
import { FilterPixels } from "../raster/FilterPixels.js";
import { Turbulence } from "../raster/Turbulence.js";
import { PdfColorSpaces } from "../writer/PdfColorSpaces.js";
import type { ImageResource } from "../writer/PdfPage.js";
import type { Box, Matrix } from "./SvgGeometry.js";
import type { SvgNode, SvgStyles } from "./SvgStyles.js";
import type { SvgPainter } from "./SvgPainter.js";

const MOST_PIXELS: number = 3000000;
const MOST_SIDE: number = 2048;
const SUPERSAMPLING: number = 2;
const FUNCTIONS: ReadonlySet<string> = new Set<string>(["blur", "brightness", "contrast", "drop-shadow", "grayscale", "hue-rotate", "invert", "opacity", "saturate", "sepia"]);
const PRIMITIVES: ReadonlySet<string> = new Set<string>(["feBlend", "feColorMatrix", "feComponentTransfer", "feComposite", "feConvolveMatrix", "feDiffuseLighting",
    "feDisplacementMap", "feDropShadow", "feFlood", "feGaussianBlur", "feImage", "feMerge", "feMorphology", "feOffset", "feSpecularLighting", "feTile", "feTurbulence"]);
const LIGHTS: ReadonlySet<string> = new Set<string>(["feDistantLight", "fePointLight", "feSpotLight"]);
const CHANNELS: Readonly<Record<string, number>> = { R: 0, G: 1, B: 2, A: 3 };

interface Step {
    call?: FunctionValue;
    element?: XMLElement;
    styles?: SvgStyles;
    region: Box;
}

interface Result {
    pixels: FilterPixels;
    box: Box;
    linear: boolean;
}

export interface FilterInput {
    node?: SvgNode;
    style: ComputedStyle;
    bbox: Box | undefined;
    ink: Box | undefined;
    mirror?: Box | undefined;
    source: (area: Box, density: number) => Coverage;
    backdrop: (area: Box, density: number) => Coverage | undefined;
}

interface Run {
    input: FilterInput;
    style: ComputedStyle;
    area: Box;
    dx: number;
    dy: number;
    width: number;
    height: number;
    bbox: Box | undefined;
    object: boolean;
    region: Box;
    previous: Result;
    results: Map<string, Result>;
    painted: Map<string, Result>;
    chain: ReadonlyArray<readonly [XMLElement, SvgStyles]>;
}

export class SvgFilter {

    private readonly formats: ImageFormats;
    private readonly painter: SvgPainter;

    constructor(formats: ImageFormats, painter: SvgPainter) {
        this.formats = formats;
        this.painter = painter;
    }

    apply(value: CssValue, input: FilterInput): ImageResource | null | undefined {
        // Filter Effects 1, the filter property: a reference to something that is not a filter element ignores the whole chain,
        // and a filter element that cannot be used, by its region or for lack of primitives, leaves nothing to render.
        const items: ReadonlyArray<CssValue> = value.kind === "list" ? value.items : [value];
        const bbox: Box | undefined = input.bbox;
        const ink: Box | undefined = input.ink;
        const style: ComputedStyle = input.style;
        const steps: Array<Step> = [];
        let grow: number = 0;
        for (const item of items) {
            if (item.kind === "function" && FUNCTIONS.has(item.name.toLowerCase())) {
                grow += this.growth(item);
                steps.push({ call: item, region: [0, 0, 0, 0] });
                continue;
            }
            if (item.kind !== "url") {
                return null;
            }
            const target: readonly [XMLElement, SvgStyles] | undefined = this.painter.lookup(item.href);
            if (target === undefined || !target[1].isSvg(target[0], "filter")) {
                return null;
            }
            steps.push({ element: target[0], styles: target[1], region: [0, 0, 0, 0] });
        }
        let area: Box | undefined;
        for (const step of steps) {
            let region: Box | undefined;
            if (step.call !== undefined) {
                region = ink === undefined ? undefined : [ink[0] - grow, ink[1] - grow, ink[2] + 2 * grow, ink[3] + 2 * grow];
            } else {
                region = this.regionOf(step.element as XMLElement, step.styles as SvgStyles, bbox);
            }
            if (region === undefined || !(region[2] > 0) || !(region[3] > 0)) {
                return undefined;
            }
            step.region = region;
            area = area === undefined ? region : this.union(area, region);
        }
        if (area === undefined) {
            return null;
        }
        const grid: Box = area;
        const wanted: number = this.painter.pixelScale() * SUPERSAMPLING;
        const density: number = Math.min(wanted, MOST_SIDE / grid[2], MOST_SIDE / grid[3], Math.sqrt(MOST_PIXELS / (grid[2] * grid[3])));
        const found: Coverage = input.source(grid, density);
        const source: FilterPixels = new FilterPixels(found.width, found.height);
        for (let index: number = 0; index < found.alpha.length; index++) {
            source.data[index * 4] = found.color[index * 3];
            source.data[index * 4 + 1] = found.color[index * 3 + 1];
            source.data[index * 4 + 2] = found.color[index * 3 + 2];
            source.data[index * 4 + 3] = found.alpha[index];
        }
        const full: Box = [0, 0, found.width, found.height];
        let current: Result = { pixels: source, box: full, linear: false };
        for (const step of steps) {
            const run: Run = {
                input, style, area: grid, dx: found.width / grid[2], dy: found.height / grid[3], width: found.width, height: found.height, bbox, object: false,
                region: this.pixelBox(step.region, grid, found.width / grid[2], found.height / grid[3]), previous: current, results: new Map<string, Result>(),
                painted: new Map<string, Result>(), chain: []
            };
            const next: Result | undefined = step.call !== undefined ? this.runFunction(step.call, run) : this.runElement(step.element as XMLElement, step.styles as SvgStyles, run);
            if (next === undefined) {
                return undefined;
            }
            current = next;
        }
        const final: FilterPixels = this.standard(current);
        return this.written(final, grid);
    }

    private callArguments(call: FunctionValue): ReadonlyArray<CssValue> {
        // The arguments separated by spaces come as one list, as in drop-shadow(30px 0 0 blue).
        return call.args.flatMap((item: CssValue) => item.kind === "list" && item.separator === "space" ? item.items : [item]);
    }

    private lengths(call: FunctionValue): Array<number> {
        // CSS Values 4 §5.2: a zero length may be written without a unit.
        const found: Array<number> = [];
        for (const item of this.callArguments(call)) {
            if (item.kind === "length") {
                found.push(item.px);
            } else if (item.kind === "number" && item.value === 0) {
                found.push(0);
            }
        }
        return found;
    }

    private growth(call: FunctionValue): number {
        const lengths: Array<number> = this.lengths(call);
        const name: string = call.name.toLowerCase();
        if (name === "blur") {
            return 3 * (lengths[0] ?? 0);
        }
        if (name === "drop-shadow") {
            return Math.abs(lengths[0] ?? 0) + Math.abs(lengths[1] ?? 0) + 3 * (lengths[2] ?? 0);
        }
        return 0;
    }

    private union(first: Box, second: Box): Box {
        const x: number = Math.min(first[0], second[0]);
        const y: number = Math.min(first[1], second[1]);
        return [x, y, Math.max(first[0] + first[2], second[0] + second[2]) - x, Math.max(first[1] + first[3], second[1] + second[3]) - y];
    }

    private pixelBox(box: Box, grid: Box, dx: number, dy: number): Box {
        const left: number = (box[0] - grid[0]) * dx;
        const top: number = (box[1] - grid[1]) * dy;
        return [left, top, (box[0] + box[2] - grid[0]) * dx, (box[1] + box[3] - grid[1]) * dy];
    }

    private clipped(result: Result, region: Box): Result {
        return { pixels: result.pixels.clip(region[0], region[1], region[2], region[3]), box: region, linear: result.linear };
    }

    private standard(result: Result): FilterPixels {
        return result.linear ? result.pixels.toSrgb() : result.pixels;
    }

    private inSpace(result: Result, linear: boolean): FilterPixels {
        if (result.linear === linear) {
            return result.pixels;
        }
        return linear ? result.pixels.toLinear() : result.pixels.toSrgb();
    }

    private written(pixels: FilterPixels, area: Box): ImageResource {
        const count: number = pixels.width * pixels.height;
        const colors: Buffer = Buffer.alloc(count * 3);
        const alpha: Buffer = Buffer.alloc(count);
        for (let index: number = 0; index < count; index++) {
            const covered: number = Math.min(1, Math.max(0, pixels.data[index * 4 + 3]));
            alpha[index] = Math.round(covered * 255);
            if (covered <= 0) {
                continue;
            }
            for (let channel: number = 0; channel < 3; channel++) {
                colors[index * 3 + channel] = Math.round(Math.min(1, Math.max(0, pixels.data[index * 4 + channel] / covered)) * 255);
            }
        }
        const samples: ImageSamples = { width: pixels.width, height: pixels.height, channels: 3, bits: 8, pixels: colors, alpha };
        // The pixels are the result of the filter at the density it ran at; ISO 32000-2 §8.9.5.3 Interpolate would smooth them again, and
        // smear the edges that the primitives made.
        const image: ImageResource = this.formats.write(samples, PdfColorSpaces.RGB, false);
        return this.painter.placedImage(image, area);
    }

    private runFunction(call: FunctionValue, run: Run): Result | undefined {
        // Filter Effects 1 §13.1: each function is a filter element with these primitives, working in sRGB.
        const name: string = call.name.toLowerCase();
        const input: Result = this.clipped({ ...run.previous, pixels: this.inSpace(run.previous, false), linear: false }, run.region);
        const amount: number = this.amount(call, name);
        let pixels: FilterPixels = input.pixels;
        switch (name) {
            case "grayscale": {
                const k: number = 1 - Math.min(1, amount);
                pixels = pixels.matrix([
                    0.2126 + 0.7874 * k, 0.7152 - 0.7152 * k, 0.0722 - 0.0722 * k, 0, 0,
                    0.2126 - 0.2126 * k, 0.7152 + 0.2848 * k, 0.0722 - 0.0722 * k, 0, 0,
                    0.2126 - 0.2126 * k, 0.7152 - 0.7152 * k, 0.0722 + 0.9278 * k, 0, 0,
                    0, 0, 0, 1, 0]);
                break;
            }
            case "sepia": {
                const k: number = 1 - Math.min(1, amount);
                pixels = pixels.matrix([
                    0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0, 0,
                    0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0, 0,
                    0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k, 0, 0,
                    0, 0, 0, 1, 0]);
                break;
            }
            case "saturate":
                pixels = pixels.matrix(FilterPixels.saturateMatrix(amount));
                break;
            case "hue-rotate":
                pixels = pixels.matrix(FilterPixels.hueRotateMatrix(this.angle(call)));
                break;
            case "invert": {
                const k: number = Math.min(1, amount);
                const table: (value: number) => number = (value: number): number => k + value * (1 - 2 * k);
                pixels = pixels.transfer([table, table, table, (value: number): number => value]);
                break;
            }
            case "opacity": {
                const k: number = Math.min(1, amount);
                pixels = pixels.transfer([(value: number): number => value, (value: number): number => value, (value: number): number => value, (value: number): number => value * k]);
                break;
            }
            case "brightness":
                pixels = pixels.transfer([(value: number): number => value * amount, (value: number): number => value * amount, (value: number): number => value * amount, (value: number): number => value]);
                break;
            case "contrast": {
                const line: (value: number) => number = (value: number): number => amount * value - 0.5 * amount + 0.5;
                pixels = pixels.transfer([line, line, line, (value: number): number => value]);
                break;
            }
            case "blur": {
                const deviation: number = this.lengthArgument(call, 0);
                const mirror: Box | undefined = run.input.mirror;
                // Filter Effects 2 §2.1: a blur() of a backdrop filter mirrors at the edges of the clipped border box of the element.
                pixels = mirror === undefined ? pixels.blur(deviation * run.dx, deviation * run.dy, "none")
                    : pixels.blurWithin((mirror[0] - run.area[0]) * run.dx, (mirror[1] - run.area[1]) * run.dy, (mirror[0] + mirror[2] - run.area[0]) * run.dx,
                        (mirror[1] + mirror[3] - run.area[1]) * run.dy, deviation * run.dx, deviation * run.dy, "mirror");
                break;
            }
            default: {
                const lengths: Array<number> = this.lengths(call);
                const offsetX: number = lengths[0] ?? 0;
                const offsetY: number = lengths[1] ?? 0;
                const deviation: number = lengths[2] ?? 0;
                const color: readonly [number, number, number, number] = this.painter.rgba(this.callArguments(call).find((item: CssValue) => item.kind !== "length" && item.kind !== "number" && item.kind !== "dimension"), run.style)
                    ?? this.painter.rgba({ kind: "ident", name: "currentcolor", lower: "currentcolor" }, run.style) ?? [0, 0, 0, 1];
                const shadow: FilterPixels = pixels.alphaOnly().blur(deviation * run.dx, deviation * run.dy, "none").shifted(offsetX * run.dx, offsetY * run.dy);
                const flood: FilterPixels = FilterPixels.flood(run.width, run.height, color[0], color[1], color[2], color[3], 0, 0, run.width, run.height);
                const colored: FilterPixels = flood.composite(shadow, "in", 0, 0, 0, 0);
                pixels = colored.over(pixels);
            }
        }
        return this.clipped({ pixels, box: run.region, linear: false }, run.region);
    }

    private amount(call: FunctionValue, name: string): number {
        const first: CssValue | undefined = call.args.find((item: CssValue) => item.kind === "number" || item.kind === "percentage");
        if (first === undefined) {
            return name === "hue-rotate" || name === "blur" ? 0 : 1;
        }
        return Math.max(0, first.kind === "percentage" ? first.value / 100 : (first.kind === "number" ? first.value : 1));
    }

    private lengthArgument(call: FunctionValue, index: number): number {
        return Math.max(0, this.lengths(call)[index] ?? 0);
    }

    private angle(call: FunctionValue): number {
        const item: CssValue | undefined = call.args.find((value: CssValue) => value.kind === "dimension" || value.kind === "number");
        if (item === undefined) {
            return 0;
        }
        if (item.kind === "number") {
            return item.value;
        }
        if (item.kind !== "dimension") {
            return 0;
        }
        switch (item.unit.toLowerCase()) {
            case "rad":
                return item.value * 180 / Math.PI;
            case "grad":
                return item.value * 0.9;
            case "turn":
                return item.value * 360;
            default:
                return item.value;
        }
    }

    private chainOf(element: XMLElement, styles: SvgStyles): Array<readonly [XMLElement, SvgStyles]> {
        // A filter element takes the attributes and the primitives it lacks from the one its href names.
        const chain: Array<readonly [XMLElement, SvgStyles]> = [];
        let current: readonly [XMLElement, SvgStyles] | undefined = [element, styles];
        while (current !== undefined && !chain.some((link: readonly [XMLElement, SvgStyles]) => link[0] === current?.[0])) {
            chain.push(current);
            const href: string | undefined = current[1].href(current[0]);
            const next: readonly [XMLElement, SvgStyles] | undefined = href === undefined ? undefined : this.painter.lookupIn(current[1], href);
            current = next !== undefined && next[1].isSvg(next[0], "filter") ? next : undefined;
        }
        return chain;
    }

    private attribute(chain: ReadonlyArray<readonly [XMLElement, SvgStyles]>, name: string): readonly [string, XMLElement, SvgStyles] | undefined {
        for (const [element, styles] of chain) {
            const value: string | undefined = styles.attribute(element, name);
            if (value !== undefined) {
                return [value, element, styles];
            }
        }
        return undefined;
    }

    private regionOf(element: XMLElement, styles: SvgStyles, bbox: Box | undefined): Box | undefined {
        // x, y, width and height are in filterUnits, which are fractions of the bounding box by default.
        const chain: Array<readonly [XMLElement, SvgStyles]> = this.chainOf(element, styles);
        const units: string = this.attribute(chain, "filterUnits")?.[0].trim() ?? "objectBoundingBox";
        const object: boolean = units !== "userSpaceOnUse";
        if (object && (bbox === undefined || !(bbox[2] > 0) || !(bbox[3] > 0))) {
            return undefined;
        }
        const read: (name: string, fallback: string, basis: number) => number = (name: string, fallback: string, basis: number): number =>
            this.unit(this.attribute(chain, name), fallback, object, basis, styles);
        const x: number = read("x", "-10%", this.painter.width);
        const y: number = read("y", "-10%", this.painter.height);
        const width: number = read("width", "120%", this.painter.width);
        const height: number = read("height", "120%", this.painter.height);
        if (object) {
            const box: Box = bbox as Box;
            return [box[0] + x * box[2], box[1] + y * box[3], width * box[2], height * box[3]];
        }
        return [x, y, width, height];
    }

    private unit(found: readonly [string, XMLElement, SvgStyles] | undefined, fallback: string, object: boolean, basis: number, own: SvgStyles): number {
        const text: string = (found?.[0] ?? fallback).trim();
        if (object && text.endsWith("%")) {
            const value: number = Number(text.substring(0, text.length - 1));
            return Number.isFinite(value) ? value / 100 : 0;
        }
        const styles: SvgStyles = found?.[2] ?? own;
        const owner: XMLElement = found?.[1] ?? styles.root;
        return styles.length(text, styles.placed(owner)[1], basis) ?? 0;
    }

    private runElement(element: XMLElement, styles: SvgStyles, run: Run): Result | undefined {
        const chain: Array<readonly [XMLElement, SvgStyles]> = this.chainOf(element, styles);
        let owner: readonly [XMLElement, SvgStyles] | undefined;
        for (const link of chain) {
            if (link[0].getChildren().some((child: XMLElement) => link[1].isSvg(child) && PRIMITIVES.has(link[1].localName(child)))) {
                owner = link;
                break;
            }
        }
        if (owner === undefined) {
            return undefined;
        }
        run.chain = chain;
        run.object = this.attribute(chain, "primitiveUnits")?.[0].trim() === "objectBoundingBox";
        if (run.object && (run.bbox === undefined || !(run.bbox[2] > 0) || !(run.bbox[3] > 0))) {
            return undefined;
        }
        const clipped: Result = this.clipped({ ...run.previous }, run.region);
        run.previous = clipped;
        let last: Result = clipped;
        let first: boolean = true;
        for (const child of owner[0].getChildren()) {
            if (!owner[1].isSvg(child) || !PRIMITIVES.has(owner[1].localName(child))) {
                continue;
            }
            const produced: Result = this.primitive(child, owner[1], run, first, last);
            first = false;
            last = produced;
            const name: string | undefined = owner[1].attribute(child, "result")?.trim();
            if (name !== undefined && name.length > 0) {
                run.results.set(name, produced);
            }
        }
        return this.clipped(last, run.region);
    }

    private numbers(text: string | undefined): Array<number> {
        if (text === undefined || text.trim().length === 0) {
            return [];
        }
        const values: Array<number> = text.trim().split(/[\s,]+/).map((part: string) => Number(part));
        return values.some((value: number) => !Number.isFinite(value)) ? [] : values;
    }

    private pair(text: string | undefined, fallback: number): readonly [number, number] {
        const values: Array<number> = this.numbers(text);
        if (values.length === 0 || values.length > 2) {
            return [fallback, fallback];
        }
        return [values[0], values.length === 2 ? values[1] : values[0]];
    }

    private lengthX(run: Run, value: number): number {
        return (run.object ? value * (run.bbox as Box)[2] : value) * run.dx;
    }

    private lengthY(run: Run, value: number): number {
        return (run.object ? value * (run.bbox as Box)[3] : value) * run.dy;
    }

    private mean(run: Run, value: number): number {
        const box: Box = run.bbox as Box;
        return (run.object ? value * Math.sqrt((box[2] * box[2] + box[3] * box[3]) / 2) : value) * (run.dx + run.dy) / 2;
    }

    private primitive(element: XMLElement, styles: SvgStyles, run: Run, first: boolean, last: Result): Result {
        const name: string = styles.localName(element);
        const style: ComputedStyle = styles.placed(element)[1];
        const linear: boolean = (style.values["color-interpolation-filters"]?.kind === "ident" ? style.values["color-interpolation-filters"].lower : "linearrgb") === "linearrgb";
        const read: (attribute: string) => string | undefined = (attribute: string): string | undefined => styles.attribute(element, attribute);
        const main: Result = this.input(read("in"), run, first, last);
        const second: Result | undefined = name === "feBlend" || name === "feComposite" || name === "feDisplacementMap" ? this.input(read("in2"), run, false, last) : undefined;
        const merged: Array<Result> = [];
        if (name === "feMerge") {
            for (const child of element.getChildren()) {
                if (styles.isSvg(child, "feMergeNode")) {
                    merged.push(this.input(styles.attribute(child, "in"), run, merged.length === 0 && first, last));
                }
            }
        }
        const inputs: Array<Result> = name === "feMerge" ? merged : (second === undefined ? [main] : [main, second]);
        const subregion: Box = this.subregion(element, styles, style, run, name, inputs);
        const disabled: boolean = !(subregion[2] > subregion[0]) || !(subregion[3] > subregion[1]);
        if (disabled) {
            return { pixels: new FilterPixels(run.width, run.height), box: subregion, linear };
        }
        let pixels: FilterPixels;
        let space: boolean = linear;
        switch (name) {
            case "feBlend":
                pixels = FilterEffects.blend(this.inSpace(main, linear), this.inSpace(second as Result, linear), (read("mode") ?? "normal").trim(), read("no-composite") === undefined);
                break;
            case "feColorMatrix":
                pixels = this.colorMatrix(this.inSpace(main, linear), read("type"), read("values"));
                break;
            case "feComponentTransfer":
                pixels = this.inSpace(main, linear).transfer(this.transfers(element, styles));
                break;
            case "feComposite":
                pixels = this.inSpace(main, linear).composite(this.inSpace(second as Result, linear), (read("operator") ?? "over").trim(), Number(read("k1") ?? 0) || 0,
                    Number(read("k2") ?? 0) || 0, Number(read("k3") ?? 0) || 0, Number(read("k4") ?? 0) || 0);
                break;
            case "feConvolveMatrix":
                pixels = this.convolve(this.inSpace(main, linear), read, run);
                break;
            case "feDiffuseLighting":
            case "feSpecularLighting":
                pixels = this.lighting(element, styles, style, run, this.inSpace(main, linear), linear, name === "feSpecularLighting");
                break;
            case "feDisplacementMap": {
                const scale: number = this.mean(run, Number(read("scale") ?? 0) || 0);
                const x: number = CHANNELS[(read("xChannelSelector") ?? "A").trim()] ?? 3;
                const y: number = CHANNELS[(read("yChannelSelector") ?? "A").trim()] ?? 3;
                pixels = FilterEffects.displace(main.pixels, this.inSpace(second as Result, linear), scale, x, y);
                space = main.linear;
                break;
            }
            case "feDropShadow": {
                const offsetX: number = read("dx") === undefined ? 2 : Number(read("dx")) || 0;
                const offsetY: number = read("dy") === undefined ? 2 : Number(read("dy")) || 0;
                const deviation: readonly [number, number] = this.pair(read("stdDeviation"), 2);
                const source: FilterPixels = this.inSpace(main, linear);
                const shadow: FilterPixels = source.alphaOnly().blur(Math.max(0, this.lengthX(run, deviation[0])), Math.max(0, this.lengthY(run, deviation[1])), "none")
                    .shifted(this.lengthX(run, offsetX), this.lengthY(run, offsetY));
                const color: readonly [number, number, number, number] = this.flood(style, linear);
                const flood: FilterPixels = FilterPixels.flood(run.width, run.height, color[0], color[1], color[2], color[3], 0, 0, run.width, run.height);
                pixels = flood.composite(shadow, "in", 0, 0, 0, 0).over(source);
                break;
            }
            case "feFlood": {
                const color: readonly [number, number, number, number] = this.flood(style, linear);
                pixels = FilterPixels.flood(run.width, run.height, color[0], color[1], color[2], color[3], 0, 0, run.width, run.height);
                break;
            }
            case "feGaussianBlur": {
                const deviation: readonly [number, number] = this.pair(read("stdDeviation"), 0);
                const edge: string = (read("edgeMode") ?? "none").trim();
                const mode: EdgeMode = edge === "duplicate" || edge === "wrap" ? edge : "none";
                pixels = this.inSpace(main, linear).blur(deviation[0] > 0 ? this.lengthX(run, deviation[0]) : 0, deviation[1] > 0 ? this.lengthY(run, deviation[1]) : 0, mode);
                break;
            }
            case "feImage":
                pixels = this.image(element, styles, style, run, subregion);
                space = false;
                break;
            case "feMerge": {
                let stack: FilterPixels = new FilterPixels(run.width, run.height);
                for (const layer of merged) {
                    stack = stack.over(this.inSpace(layer, linear));
                }
                pixels = stack;
                break;
            }
            case "feMorphology": {
                const radius: readonly [number, number] = this.pair(read("radius"), 0);
                const dilate: boolean = (read("operator") ?? "erode").trim() === "dilate";
                // A radius of zero or less in either direction disables the primitive, unlike the deviation of a blur (Filter Effects 1 §9.17).
                pixels = radius[0] > 0 && radius[1] > 0 ? this.inSpace(main, linear).morphology(dilate, this.lengthX(run, radius[0]), this.lengthY(run, radius[1])) : this.inSpace(main, linear);
                break;
            }
            case "feOffset":
                pixels = this.inSpace(main, linear).shifted(this.lengthX(run, Number(read("dx") ?? 0) || 0), this.lengthY(run, Number(read("dy") ?? 0) || 0));
                break;
            case "feTile":
                pixels = FilterEffects.tile(this.inSpace(main, linear), main.box[0], main.box[1], main.box[2], main.box[3]);
                break;
            default:
                pixels = this.turbulence(run, subregion, read);
        }
        const result: Result = { pixels, box: subregion, linear: space };
        return this.clipped(result, subregion);
    }

    private input(text: string | undefined, run: Run, first: boolean, last: Result): Result {
        const name: string | undefined = text === undefined ? undefined : text.trim();
        if (name === undefined || name.length === 0) {
            return first ? run.previous : last;
        }
        switch (name) {
            case "SourceGraphic":
                return run.previous;
            case "SourceAlpha":
                return { pixels: run.previous.pixels.alphaOnly(), box: run.region, linear: run.previous.linear };
            case "BackgroundImage":
            case "BackgroundAlpha":
                return this.background(name === "BackgroundAlpha", run);
            case "FillPaint":
            case "StrokePaint":
                return this.paint(name === "StrokePaint", run);
            default:
                return run.results.get(name) ?? (first ? run.previous : last);
        }
    }

    private background(alphaOnly: boolean, run: Run): Result {
        // The backdrop is what the current isolation group holds before the element is painted.
        let known: Result | undefined = run.painted.get("background");
        if (known === undefined) {
            const found: Coverage | undefined = run.input.backdrop(run.area, run.dx);
            const pixels: FilterPixels = new FilterPixels(run.width, run.height);
            if (found !== undefined) {
                for (let index: number = 0; index < found.alpha.length && index * 4 < pixels.data.length; index++) {
                    pixels.data[index * 4] = found.color[index * 3];
                    pixels.data[index * 4 + 1] = found.color[index * 3 + 1];
                    pixels.data[index * 4 + 2] = found.color[index * 3 + 2];
                    pixels.data[index * 4 + 3] = found.alpha[index];
                }
            }
            known = this.clipped({ pixels, box: run.region, linear: false }, run.region);
            run.painted.set("background", known);
        }
        return alphaOnly ? { pixels: known.pixels.alphaOnly(), box: known.box, linear: false } : known;
    }

    private paint(stroking: boolean, run: Run): Result {
        // The fill or stroke of the filtered element, over an area of infinite extent, which here is the whole grid.
        const key: string = stroking ? "stroke" : "fill";
        const known: Result | undefined = run.painted.get(key);
        if (known !== undefined) {
            return known;
        }
        const node: SvgNode | undefined = run.input.node;
        // A box of the document has no shape of its own: its paint servers take its box as the object bounding box.
        const bounds: Box | undefined = run.input.bbox;
        const found: Coverage | undefined = node === undefined && bounds === undefined ? undefined
            : this.painter.rasterize(run.area, run.dx, () => this.painter.paintRegion(node, run.style, stroking, run.area, bounds));
        if (found === undefined) {
            const none: Result = this.clipped({ pixels: new FilterPixels(run.width, run.height), box: run.region, linear: false }, run.region);
            run.painted.set(key, none);
            return none;
        }
        const pixels: FilterPixels = new FilterPixels(found.width, found.height);
        for (let index: number = 0; index < found.alpha.length && index * 4 < pixels.data.length; index++) {
            pixels.data[index * 4] = found.color[index * 3];
            pixels.data[index * 4 + 1] = found.color[index * 3 + 1];
            pixels.data[index * 4 + 2] = found.color[index * 3 + 2];
            pixels.data[index * 4 + 3] = found.alpha[index];
        }
        const result: Result = this.clipped({ pixels, box: run.region, linear: false }, run.region);
        run.painted.set(key, result);
        return result;
    }

    private subregion(element: XMLElement, styles: SvgStyles, style: ComputedStyle, run: Run, name: string, inputs: ReadonlyArray<Result>): Box {
        // x, y, width and height default to the union of the subregions of the inputs, and to the filter region for the
        // standard inputs, feTile, feImage, feTurbulence and primitives without inputs.
        let base: Box = run.region;
        const standard: boolean = inputs.length === 0 || name === "feTile" || name === "feImage" || name === "feTurbulence" || name === "feFlood"
            || inputs.some((result: Result) => result.box === run.region);
        if (!standard) {
            base = inputs[0].box;
            for (const result of inputs) {
                base = [Math.min(base[0], result.box[0]), Math.min(base[1], result.box[1]), Math.max(base[2], result.box[2]), Math.max(base[3], result.box[3])];
            }
        }
        const owner: SvgStyles = styles;
        const object: boolean = run.object;
        const box: Box | undefined = run.bbox;
        const grid: Box = run.area;
        const parse = (attribute: string, basis: number, along: boolean, extent: boolean): number | undefined => {
            const text: string | undefined = owner.attribute(element, attribute)?.trim();
            if (text === undefined) {
                return undefined;
            }
            let value: number;
            if (object && box !== undefined) {
                if (text.endsWith("%")) {
                    value = Number(text.substring(0, text.length - 1)) / 100;
                } else {
                    value = Number(text);
                }
                if (!Number.isFinite(value)) {
                    return undefined;
                }
                const length: number = along ? box[2] : box[3];
                const origin: number = along ? box[0] : box[1];
                return extent ? value * length : origin + value * length;
            }
            return owner.length(text, style, basis);
        };
        const left: number | undefined = parse("x", this.painter.width, true, false);
        const top: number | undefined = parse("y", this.painter.height, false, false);
        const width: number | undefined = parse("width", this.painter.width, true, true);
        const height: number | undefined = parse("height", this.painter.height, false, true);
        const x0: number = left === undefined ? base[0] : (left - grid[0]) * run.dx;
        const y0: number = top === undefined ? base[1] : (top - grid[1]) * run.dy;
        const x1: number = width === undefined ? (left === undefined ? base[2] : x0 + (base[2] - base[0])) : x0 + width * run.dx;
        const y1: number = height === undefined ? (top === undefined ? base[3] : y0 + (base[3] - base[1])) : y0 + height * run.dy;
        return [Math.max(x0, run.region[0]), Math.max(y0, run.region[1]), Math.min(x1, run.region[2]), Math.min(y1, run.region[3])];
    }

    private flood(style: ComputedStyle, linear: boolean): readonly [number, number, number, number] {
        // The flood color with its own alpha and flood-opacity, in the color space of the primitive.
        const color: readonly [number, number, number, number] = this.painter.rgba(style.values["flood-color"], style) ?? [0, 0, 0, 1];
        const opacity: number = this.painter.fraction(style.values["flood-opacity"]);
        const converted: Array<number> = [color[0], color[1], color[2]].map((value: number) => linear ? FilterPixels.toLinearValue(value) : value);
        return [converted[0], converted[1], converted[2], color[3] * opacity];
    }

    private colorMatrix(input: FilterPixels, type: string | undefined, values: string | undefined): FilterPixels {
        const kind: string = (type ?? "matrix").trim();
        const list: Array<number> = this.numbers(values);
        switch (kind) {
            case "saturate":
                return list.length === 1 ? input.matrix(FilterPixels.saturateMatrix(list[0])) : input;
            case "hueRotate":
                return list.length === 1 ? input.matrix(FilterPixels.hueRotateMatrix(list[0])) : input;
            case "luminanceToAlpha":
                return input.matrix(FilterPixels.luminanceToAlphaMatrix());
            default:
                return list.length === 20 ? input.matrix(list) : input;
        }
    }

    private transfers(element: XMLElement, styles: SvgStyles): Array<(value: number) => number> {
        const identity: (value: number) => number = (value: number): number => value;
        const functions: Array<(value: number) => number> = [identity, identity, identity, identity];
        const names: ReadonlyArray<string> = ["feFuncR", "feFuncG", "feFuncB", "feFuncA"];
        for (const child of element.getChildren()) {
            const index: number = names.findIndex((name: string) => styles.isSvg(child, name));
            if (index < 0) {
                continue;
            }
            const read: (attribute: string, fallback: number) => number = (attribute: string, fallback: number): number => {
                const text: string | undefined = styles.attribute(child, attribute);
                const value: number = text === undefined ? fallback : Number(text.trim());
                return Number.isFinite(value) ? value : fallback;
            };
            const type: string = (styles.attribute(child, "type") ?? "identity").trim();
            const table: Array<number> = this.numbers(styles.attribute(child, "tableValues"));
            switch (type) {
                case "table":
                    functions[index] = table.length === 0 ? identity : (value: number): number => {
                        const n: number = table.length - 1;
                        if (value >= 1) {
                            return table[n];
                        }
                        const k: number = Math.floor(value * n);
                        return table[k] + (value - k / n) * n * (table[k + 1] - table[k]);
                    };
                    break;
                case "discrete":
                    functions[index] = table.length === 0 ? identity : (value: number): number => {
                        const n: number = table.length;
                        return value >= 1 ? table[n - 1] : table[Math.floor(value * n)];
                    };
                    break;
                case "linear": {
                    const slope: number = read("slope", 1);
                    const intercept: number = read("intercept", 0);
                    functions[index] = (value: number): number => slope * value + intercept;
                    break;
                }
                case "gamma": {
                    const amplitude: number = read("amplitude", 1);
                    const exponent: number = read("exponent", 1);
                    const offset: number = read("offset", 0);
                    functions[index] = (value: number): number => amplitude * Math.pow(value, exponent) + offset;
                    break;
                }
                default:
                    functions[index] = identity;
            }
        }
        return functions;
    }

    private unitStep(read: (attribute: string) => string | undefined, run: Run): readonly [number, number] {
        // kernelUnitLength is the distance between the samples of a kernel, in primitiveUnits; one pixel when it is not given.
        const length: readonly [number, number] = this.pair(read("kernelUnitLength"), 0);
        return [length[0] > 0 ? this.lengthX(run, length[0]) : 1, length[1] > 0 ? this.lengthY(run, length[1]) : 1];
    }

    private convolve(input: FilterPixels, read: (attribute: string) => string | undefined, run: Run): FilterPixels {
        const empty: FilterPixels = new FilterPixels(input.width, input.height);
        const order: Array<number> = this.numbers(read("order"));
        const orderX: number = order.length === 0 ? 3 : Math.trunc(order[0]);
        const orderY: number = order.length === 0 ? 3 : (order.length === 2 ? Math.trunc(order[1]) : orderX);
        if (order.length > 2 || orderX <= 0 || orderY <= 0 || (order.length > 0 && order.some((value: number) => value <= 0))) {
            return empty;
        }
        const kernel: Array<number> = this.numbers(read("kernelMatrix"));
        if (kernel.length !== orderX * orderY) {
            return input;
        }
        const sum: number = kernel.reduce((total: number, value: number) => total + value, 0);
        let divisor: number = read("divisor") === undefined ? sum : Number(read("divisor"));
        if (!Number.isFinite(divisor) || divisor === 0) {
            divisor = sum === 0 ? 1 : sum;
        }
        const bias: number = Number(read("bias") ?? 0) || 0;
        const targetX: number = read("targetX") === undefined ? Math.floor(orderX / 2) : Math.trunc(Number(read("targetX")));
        const targetY: number = read("targetY") === undefined ? Math.floor(orderY / 2) : Math.trunc(Number(read("targetY")));
        if (!(targetX >= 0 && targetX < orderX) || !(targetY >= 0 && targetY < orderY)) {
            return empty;
        }
        const edge: string = (read("edgeMode") ?? "duplicate").trim();
        const mode: EdgeMode = edge === "wrap" || edge === "none" ? edge : "duplicate";
        const step: readonly [number, number] = this.unitStep(read, run);
        return FilterEffects.convolve(input, orderX, orderY, kernel, divisor, bias, targetX, targetY, mode, (read("preserveAlpha") ?? "false").trim() === "true", step[0], step[1]);
    }

    private lighting(element: XMLElement, styles: SvgStyles, style: ComputedStyle, run: Run, input: FilterPixels, linear: boolean, specular: boolean): FilterPixels {
        // The alpha of the input is a bump map, lit by the first light source child.
        const empty: FilterPixels = new FilterPixels(run.width, run.height);
        const source: XMLElement | undefined = element.getChildren().find((child: XMLElement) => styles.isSvg(child) && LIGHTS.has(styles.localName(child)));
        if (source === undefined) {
            return empty;
        }
        const number: (owner: XMLElement, attribute: string, fallback: number) => number = (owner: XMLElement, attribute: string, fallback: number): number => {
            const text: string | undefined = styles.attribute(owner, attribute);
            const value: number = text === undefined ? fallback : Number(text.trim());
            return Number.isFinite(value) ? value : fallback;
        };
        const kind: string = styles.localName(source);
        const box: Box | undefined = run.bbox;
        const place = (x: number, y: number, z: number): number[] => {
            let ux: number = x;
            let uy: number = y;
            let uz: number = z;
            if (run.object && box !== undefined) {
                ux = box[0] + x * box[2];
                uy = box[1] + y * box[3];
                uz = z * Math.sqrt((box[2] * box[2] + box[3] * box[3]) / 2);
            }
            return [(ux - run.area[0]) * run.dx, (uy - run.area[1]) * run.dy, uz * (run.dx + run.dy) / 2];
        };
        let light: FilterLight;
        if (kind === "feDistantLight") {
            light = new FilterLight("distant", number(source, "azimuth", 0), number(source, "elevation", 0), [0, 0, 0], [0, 0, 0], 1, undefined);
        } else {
            const position: number[] = place(number(source, "x", 0), number(source, "y", 0), number(source, "z", 0));
            if (kind === "fePointLight") {
                light = new FilterLight("point", 0, 0, position, [0, 0, 0], 1, undefined);
            } else {
                const target: number[] = place(number(source, "pointsAtX", 0), number(source, "pointsAtY", 0), number(source, "pointsAtZ", 0));
                const cone: string | undefined = styles.attribute(source, "limitingConeAngle");
                const angle: number | undefined = cone === undefined || !Number.isFinite(Number(cone.trim())) ? undefined : Number(cone.trim());
                light = new FilterLight("spot", 0, 0, position, target, number(source, "specularExponent", 1), angle);
            }
        }
        const rgba: readonly [number, number, number, number] = this.painter.rgba(style.values["lighting-color"], style) ?? [1, 1, 1, 1];
        const color: Array<number> = [rgba[0], rgba[1], rgba[2]].map((value: number) => linear ? FilterPixels.toLinearValue(value) : value);
        const scale: number = (run.dx + run.dy) / 2;
        const exponent: number = number(element, "specularExponent", 1);
        if (specular && (exponent < 1 || exponent > 128)) {
            return empty;
        }
        const constant: number = specular ? number(element, "specularConstant", 1) : number(element, "diffuseConstant", 1);
        if (constant < 0) {
            return empty;
        }
        const step: readonly [number, number] = this.unitStep((attribute: string): string | undefined => styles.attribute(element, attribute), run);
        return FilterLighting.render(input, light, number(element, "surfaceScale", 1) * scale, constant, exponent, color, specular, 0, 0, step[0], step[1]);
    }

    private turbulence(run: Run, subregion: Box, read: (attribute: string) => string | undefined): FilterPixels {
        // The reference algorithm evaluated at the user space position of each pixel of the subregion.
        const out: FilterPixels = new FilterPixels(run.width, run.height);
        const frequency: Array<number> = this.numbers(read("baseFrequency"));
        const frequencyX: number = frequency.length === 0 ? 0 : frequency[0];
        const frequencyY: number = frequency.length === 0 ? 0 : (frequency.length > 1 ? frequency[1] : frequency[0]);
        if (frequency.length > 2 || frequencyX < 0 || frequencyY < 0) {
            return out;
        }
        const octaves: number = Math.trunc(Number(read("numOctaves") ?? 1));
        if (!Number.isFinite(octaves) || octaves < 0) {
            return out;
        }
        const noise: Turbulence = new Turbulence(Number(read("seed") ?? 0) || 0);
        const fractal: boolean = (read("type") ?? "turbulence").trim() === "fractalNoise";
        const stitching: boolean = (read("stitchTiles") ?? "noStitch").trim() === "stitch";
        const tileX: number = subregion[0] / run.dx + run.area[0];
        const tileY: number = subregion[1] / run.dy + run.area[1];
        const tileWidth: number = (subregion[2] - subregion[0]) / run.dx;
        const tileHeight: number = (subregion[3] - subregion[1]) / run.dy;
        const x0: number = Math.max(0, Math.floor(subregion[0]));
        const y0: number = Math.max(0, Math.floor(subregion[1]));
        const x1: number = Math.min(run.width, Math.ceil(subregion[2]));
        const y1: number = Math.min(run.height, Math.ceil(subregion[3]));
        const values: Array<number> = [0, 0, 0, 0];
        for (let y: number = y0; y < y1; y++) {
            for (let x: number = x0; x < x1; x++) {
                const px: number = x / run.dx + run.area[0];
                const py: number = y / run.dy + run.area[1];
                for (let channel: number = 0; channel < 4; channel++) {
                    const found: number = noise.value(channel, px, py, frequencyX, frequencyY, octaves, fractal, stitching, tileX, tileY, tileWidth, tileHeight);
                    values[channel] = Math.min(1, Math.max(0, fractal ? (found + 1) / 2 : found));
                }
                const at: number = (y * run.width + x) * 4;
                out.data[at] = values[0] * values[3];
                out.data[at + 1] = values[1] * values[3];
                out.data[at + 2] = values[2] * values[3];
                out.data[at + 3] = values[3];
            }
        }
        return out;
    }

    private image(element: XMLElement, styles: SvgStyles, style: ComputedStyle, run: Run, subregion: Box): FilterPixels {
        // An image resource is fitted into the subregion like an image element, and a reference to an element renders like
        // use, in the user space that primitiveUnits sets.
        const href: string | undefined = styles.href(element);
        if (href === undefined) {
            return new FilterPixels(run.width, run.height);
        }
        const area: Box = [subregion[0] / run.dx + run.area[0], subregion[1] / run.dy + run.area[1], (subregion[2] - subregion[0]) / run.dx, (subregion[3] - subregion[1]) / run.dy];
        const aspect: string | undefined = styles.attribute(element, "preserveAspectRatio");
        const box: Box | undefined = run.bbox;
        let offset: Matrix = [1, 0, 0, 1, 0, 0];
        if (run.object && box !== undefined) {
            offset = [box[2], 0, 0, box[3], box[0], box[1]];
        } else if (styles.attribute(element, "x") !== undefined || styles.attribute(element, "y") !== undefined) {
            offset = [1, 0, 0, 1, area[0], area[1]];
        }
        const found: Coverage | undefined = this.painter.rasterizeReference(styles, href, area, run.area, run.dx, aspect, style, offset);
        const pixels: FilterPixels = new FilterPixels(run.width, run.height);
        if (found === undefined) {
            return pixels;
        }
        for (let index: number = 0; index < found.alpha.length && index * 4 < pixels.data.length; index++) {
            pixels.data[index * 4] = found.color[index * 3];
            pixels.data[index * 4 + 1] = found.color[index * 3 + 1];
            pixels.data[index * 4 + 2] = found.color[index * 3 + 2];
            pixels.data[index * 4 + 3] = found.alpha[index];
        }
        return pixels;
    }
}
