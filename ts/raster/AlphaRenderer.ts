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

import { GlyphOutlines } from "../fonts/GlyphOutlines.js";
import type { FontInstance, StandardFontData } from "../fonts/Typeface.js";
import type { Matrix, PathData, Point, StrokeStyle } from "../geometry/PathGeometry.js";
import { PathGeometry } from "../geometry/PathGeometry.js";
import type { ImageAlpha } from "../images/ImageFormats.js";
import type { ColorSpaceResource } from "../writer/PdfColorSpaces.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { PdfFont } from "../writer/PdfFont.js";
import { PdfPage } from "../writer/PdfPage.js";
import type { Region } from "./CoverageRaster.js";
import { CoverageRaster } from "./CoverageRaster.js";
import { PdfFunctions } from "./PdfFunctions.js";
import type { PdfValue } from "./PdfObjectReader.js";
import { PdfObjectReader } from "./PdfObjectReader.js";
import { RasterColors } from "./RasterColors.js";
import { RasterImages } from "./RasterImages.js";
import { RasterShadings } from "./RasterShadings.js";

export interface Coverage {
    width: number;
    height: number;
    alpha: Float32Array;
    color: Float32Array;
    space?: ColorSpaceResource;
}

interface Canvas {
    alpha: Float32Array;
    color: Float32Array;
    count: number;
    knockout: boolean;
}

interface State {
    ctm: Matrix;
    clip?: Float32Array;
    mask?: Float32Array;
    fillSpace: PdfValue;
    fillColor: ReadonlyArray<number>;
    fillPattern?: number;
    strokeSpace: PdfValue;
    strokeColor: ReadonlyArray<number>;
    strokePattern?: number;
    fillAlpha: number;
    strokeAlpha: number;
    alphaIsShape: boolean;
    blend: string;
    lineWidth: number;
    cap: number;
    join: number;
    miter: number;
    dash: readonly [ReadonlyArray<number>, number];
    font: number;
    size: number;
    mode: number;
    resources: Map<string, PdfValue>;
    base: Matrix;
    target: Canvas;
}

const LARGEST_GRID: number = 2048;
const LARGEST_CELL: number = 1024;
const TOLERANCE: number = 0.1;
const CAPS: ReadonlyArray<string> = ["butt", "round", "square"];
const NON_SEPARABLE: ReadonlySet<string> = new Set<string>(["/Hue", "/Saturation", "/Color", "/Luminosity"]);
const MOST_COMPONENTS: number = 32;

export class AlphaRenderer {

    private readonly document: PdfDocument;
    private readonly reader: PdfObjectReader;
    private readonly functions: PdfFunctions;
    private readonly colors: RasterColors;
    private readonly images: RasterImages;
    private readonly shadings: RasterShadings;
    private readonly geometry: PathGeometry = new PathGeometry();
    private readonly outlines: GlyphOutlines = new GlyphOutlines();
    private width: number = 0;
    private height: number = 0;
    private raster: CoverageRaster = new CoverageRaster(0, 0);
    private readonly sample: Float32Array = new Float32Array(MOST_COMPONENTS);
    private readonly mixed: Float32Array = new Float32Array(MOST_COMPONENTS);
    private readonly under: Float32Array = new Float32Array(MOST_COMPONENTS);

    constructor(document: PdfDocument) {
        this.document = document;
        this.reader = new PdfObjectReader(document.file);
        this.functions = new PdfFunctions(this.reader);
        this.colors = new RasterColors(this.reader, this.functions);
        this.images = new RasterImages(this.reader, this.colors);
        this.shadings = new RasterShadings(this.reader, this.functions, this.colors);
    }

    alpha(width: number, height: number, draw: (page: PdfPage) => void): ImageAlpha {
        // A pixel to a CSS pixel, as for the gradients of shape-outside.
        const found: Coverage = this.coverage(width, height, 1, false, draw);
        const samples: Buffer = Buffer.alloc(found.width * found.height);
        for (let index: number = 0; index < samples.length; index++) {
            samples[index] = Math.round(255 * Math.min(1, Math.max(0, found.alpha[index])));
        }
        return { width: found.width, height: found.height, bits: 8, alpha: samples };
    }

    coverage(width: number, height: number, density: number, luminous: boolean, draw: (page: PdfPage) => void): Coverage {
        this.colors.luminosity();
        return this.rendered(this.drawn(width, height, draw), width, height, density, luminous ? 1 : 0);
    }

    colored(width: number, height: number, density: number, draw: (page: PdfPage) => void): Coverage | undefined {
        // A first run finds the color spaces that are painted with, which decide the space of the second one.
        const page: PdfPage = this.drawn(width, height, draw);
        this.colors.survey();
        this.rendered(page, width, height, density, 1);
        const space: ColorSpaceResource = this.colors.compose();
        this.colors.unreadable = false;
        const found: Coverage = this.rendered(page, width, height, density, this.colors.count);
        this.colors.luminosity();
        // An image whose samples cannot be decoded has no colors to make a picture of.
        return this.colors.unreadable ? undefined : { ...found, space };
    }

    rgb(width: number, height: number, density: number, draw: (page: PdfPage) => void): Coverage {
        // Filter Effects 1: the source graphic goes to the primitives as sRGB samples, whatever spaces the content paints with.
        const page: PdfPage = this.drawn(width, height, draw);
        this.colors.standardRgb();
        this.colors.unreadable = false;
        const found: Coverage = this.rendered(page, width, height, density, 3);
        this.colors.luminosity();
        return found;
    }

    private drawn(width: number, height: number, draw: (page: PdfPage) => void): PdfPage {
        // The page is drawn on and never written.
        const page: PdfPage = new PdfPage(0, width, height, false);
        draw(page);
        return page;
    }

    rgbOfPage(page: PdfPage, placed: Matrix, width: number, height: number, density: number): Coverage {
        // A page already painted, as sRGB samples, with placed taking its coordinates to the area that is read.
        this.colors.standardRgb();
        this.colors.unreadable = false;
        const found: Coverage = this.rendered(page, width, height, density, 3, placed);
        this.colors.luminosity();
        return found;
    }

    private rendered(page: PdfPage, width: number, height: number, density: number, count: number, placed: Matrix = PathGeometry.IDENTITY): Coverage {
        const columns: number = Math.min(LARGEST_GRID, Math.max(1, Math.ceil(width * density)));
        const rows: number = Math.min(LARGEST_GRID, Math.max(1, Math.ceil(height * density)));
        this.sized(columns, rows);
        const canvas: Canvas = this.canvas(count, false);
        const resources: Map<string, PdfValue> = this.reader.tokens(page.resources())[0] as Map<string, PdfValue>;
        const ctm: Matrix = this.geometry.concat([width > 0 ? columns / width : 0, 0, 0, height > 0 ? rows / height : 0, 0, 0], placed);
        this.run(page.content.bytes(), this.initial(ctm, resources, canvas));
        return { width: columns, height: rows, alpha: canvas.alpha, color: canvas.color };
    }

    private sized(width: number, height: number): void {
        this.width = width;
        this.height = height;
        this.raster = new CoverageRaster(width, height);
    }

    private canvas(count: number, knockout: boolean): Canvas {
        // The colors are premultiplied by the alpha, so over a black backdrop a gray one is the luminosity of a soft mask.
        return { alpha: new Float32Array(this.width * this.height), color: new Float32Array(this.width * this.height * count), count, knockout };
    }

    private initial(ctm: Matrix, resources: Map<string, PdfValue>, target: Canvas): State {
        // ISO 32000-2 §8.4, Tables 51 and 52: the initial values of the graphics state. The base is the default coordinate
        // space of the content, which its patterns are placed in.
        return {
            ctm, fillSpace: "/DeviceGray", fillColor: [0], strokeSpace: "/DeviceGray", strokeColor: [0], fillAlpha: 1, strokeAlpha: 1, alphaIsShape: false, blend: "/Normal", lineWidth: 1, cap: 0, join: 0, miter: 10,
            dash: [[], 0], font: 0, size: 0, mode: 0, resources, base: ctm, target
        };
    }

    private run(content: Buffer, initial: State): void {
        const tokens: Array<PdfValue> = this.reader.tokens(content.toString("latin1"));
        const saved: Array<State> = [];
        let state: State = { ...initial };
        let path: PathData = { verbs: [], points: [] };
        let clipRule: boolean | undefined;
        let matrix: Matrix = PathGeometry.IDENTITY;
        let shift: number = 0;
        let lowered: number = 0;
        let letters: Array<Array<Point>> = [];
        let operands: Array<PdfValue> = [];
        const number: (index: number) => number = (index: number): number => operands[index] as number;
        for (const token of tokens) {
            if (typeof token !== "string" || token.startsWith("/")) {
                operands.push(token);
                continue;
            }
            switch (token) {
                case "q": saved.push({ ...state }); break;
                case "Q": state = saved.pop() ?? state; break;
                case "cm": state.ctm = this.geometry.concat(state.ctm, [number(0), number(1), number(2), number(3), number(4), number(5)]); break;
                case "w": state.lineWidth = number(0); break;
                case "J": state.cap = number(0); break;
                case "j": state.join = number(0); break;
                case "M": state.miter = number(0); break;
                case "d": state.dash = [operands[0] as Array<number>, number(1)]; break;
                case "gs": this.graphicsState(state, operands[0] as string); break;
                case "cs": case "CS": this.space(state, operands[0] as string, token === "CS"); break;
                case "scn": case "SCN": this.color(state, operands, token === "SCN"); break;
                case "m":
                    path.verbs.push(PathGeometry.MOVE);
                    path.points.push(number(0), number(1));
                    break;
                case "l":
                    path.verbs.push(PathGeometry.LINE);
                    path.points.push(number(0), number(1));
                    break;
                case "c":
                    path.verbs.push(PathGeometry.CURVE);
                    path.points.push(number(0), number(1), number(2), number(3), number(4), number(5));
                    break;
                case "h": path.verbs.push(PathGeometry.CLOSE); break;
                case "re": this.rectangle(path, number(0), number(1), number(2), number(3)); break;
                case "W": clipRule = false; break;
                case "W*": clipRule = true; break;
                case "n": case "f": case "f*": case "S":
                    if (token === "f" || token === "f*") {
                        this.filled(state, this.raster.fill(this.raster.flatten(path, state.ctm), token === "f*"), false);
                    } else if (token === "S") {
                        this.stroked(state, path, state.ctm);
                    }
                    if (clipRule !== undefined) {
                        state.clip = this.clipped(state.clip, this.raster.fill(this.raster.flatten(path, state.ctm), clipRule));
                        clipRule = undefined;
                    }
                    path = { verbs: [], points: [] };
                    break;
                case "sh": this.shade(state, operands[0] as string); break;
                case "Do": this.paintObject(state, operands[0] as string); break;
                case "BT":
                    matrix = PathGeometry.IDENTITY;
                    shift = 0;
                    lowered = 0;
                    letters = [];
                    break;
                case "ET":
                    if (letters.length > 0) {
                        state.clip = this.clipped(state.clip, this.raster.fill(letters, false));
                        letters = [];
                    }
                    break;
                case "Tf":
                    state.font = (this.reader.dictionary(state.resources.get("/Font")).get(operands[0] as string) as { object: number }).object;
                    state.size = number(1);
                    break;
                case "Tr": state.mode = number(0); break;
                case "Tm":
                    matrix = [number(0), number(1), number(2), number(3), number(4), number(5)];
                    shift = 0;
                    lowered = 0;
                    break;
                case "Tj": case "TJ": {
                    const parts: Array<PdfValue> = token === "Tj" ? operands : operands[0] as Array<PdfValue>;
                    const font: PdfFont | undefined = this.document.fonts.owner(state.font);
                    const step: number | undefined = font?.codeBytes(state.font);
                    if (font === undefined || step === undefined) {
                        break;
                    }
                    for (const part of parts) {
                        if (typeof part === "number") {
                            if (font.vertical) {
                                lowered -= part * state.size / 1000;
                            } else {
                                shift -= part * state.size / 1000;
                            }
                            continue;
                        }
                        const codes: Buffer = part as Buffer;
                        for (let at: number = 0; at + step <= codes.length; at += step) {
                            const glyph: number | undefined = font.glyph(state.font, codes.readUIntBE(at, step));
                            if (glyph === undefined) {
                                continue;
                            }
                            // The advance in the direction of writing, and the origin of vertical writing from the horizontal one.
                            const [advance, across, up]: readonly [number, number, number] = font.metrics(glyph);
                            const x: number = shift - across * state.size / 1000;
                            const y: number = lowered - up * state.size / 1000;
                            this.glyph(state, font.instance, glyph, this.geometry.concat(matrix, [1, 0, 0, 1, x, y]), letters);
                            if (font.vertical) {
                                lowered += advance * state.size / 1000;
                            } else {
                                shift += advance * state.size / 1000;
                            }
                        }
                    }
                    break;
                }
                default: break;
            }
            operands = [];
        }
    }

    private rectangle(path: PathData, x: number, y: number, width: number, height: number): void {
        path.verbs.push(PathGeometry.MOVE, PathGeometry.LINE, PathGeometry.LINE, PathGeometry.LINE, PathGeometry.CLOSE);
        path.points.push(x, y, x + width, y, x + width, y + height, x, y + height);
    }

    private space(state: State, name: string, stroking: boolean): void {
        const space: PdfValue = this.reader.dictionary(state.resources.get("/ColorSpace")).get(name) ?? name;
        const color: ReadonlyArray<number> = name === "/Pattern" ? [] : new Array<number>(this.colors.components(space)).fill(0);
        if (stroking) {
            state.strokeSpace = space;
            state.strokeColor = color;
            delete state.strokePattern;
        } else {
            state.fillSpace = space;
            state.fillColor = color;
            delete state.fillPattern;
        }
    }

    private color(state: State, operands: ReadonlyArray<PdfValue>, stroking: boolean): void {
        const last: PdfValue = operands[operands.length - 1];
        if (typeof last !== "string") {
            if (stroking) {
                state.strokeColor = operands as ReadonlyArray<number>;
            } else {
                state.fillColor = operands as ReadonlyArray<number>;
            }
            return;
        }
        const pattern: number = (this.reader.dictionary(state.resources.get("/Pattern")).get(last) as { object: number }).object;
        if (stroking) {
            state.strokePattern = pattern;
        } else {
            state.fillPattern = pattern;
        }
    }

    private graphicsState(state: State, name: string): void {
        // ISO 32000-2 §8.4.5, Table 57.
        const entries: Map<string, PdfValue> = this.reader.dictionary(this.reader.dictionary(state.resources.get("/ExtGState")).get(name));
        state.fillAlpha = (entries.get("/ca") as number | undefined) ?? state.fillAlpha;
        state.strokeAlpha = (entries.get("/CA") as number | undefined) ?? state.strokeAlpha;
        state.alphaIsShape = (entries.get("/AIS") as boolean | undefined) ?? state.alphaIsShape;
        state.blend = (entries.get("/BM") as string | undefined) ?? state.blend;
        const mask: PdfValue | undefined = entries.get("/SMask");
        if (mask === "/None") {
            delete state.mask;
        } else if (mask !== undefined) {
            state.mask = this.softMask(this.reader.dictionary(mask), state.ctm);
        }
    }

    private softMask(mask: Map<string, PdfValue>, ctm: Matrix): Float32Array {
        // §11.6.5.2: the alpha or the luminosity of the group, over a black backdrop, through the transfer function.
        const luminous: boolean = mask.get("/S") === "/Luminosity";
        const group: number = (mask.get("/G") as { object: number }).object;
        const dictionary: Map<string, PdfValue> = this.reader.object(group) as Map<string, PdfValue>;
        const canvas: Canvas = this.canvas(luminous ? 1 : 0, this.reader.dictionary(dictionary.get("/Group")).get("/K") === true);
        // A mask is made of the luminosity of its colors, whatever the picture around it is made in.
        const mode: number = this.colors.mode;
        const recording: boolean = this.colors.recording;
        this.colors.luminosity();
        this.content(group, this.initial(ctm, new Map<string, PdfValue>(), canvas));
        this.colors.mode = mode;
        this.colors.recording = recording;
        const values: Float32Array = luminous ? canvas.color : canvas.alpha;
        if (mask.has("/TR")) {
            const transfer: PdfValue = mask.get("/TR") as PdfValue;
            for (let index: number = 0; index < values.length; index++) {
                values[index] = this.functions.evaluate(transfer, [values[index]])[0];
            }
        }
        return values;
    }

    private content(form: number, state: State): void {
        const dictionary: Map<string, PdfValue> = this.reader.object(form) as Map<string, PdfValue>;
        const ctm: Matrix = this.geometry.concat(state.ctm, this.reader.numbers(dictionary.get("/Matrix"), PathGeometry.IDENTITY) as Matrix);
        const [left, bottom, right, top]: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/BBox"));
        const box: PathData = { verbs: [], points: [] };
        this.rectangle(box, left, bottom, right - left, top - bottom);
        const clip: Float32Array = this.clipped(state.clip, this.raster.fill(this.raster.flatten(box, ctm), false));
        this.run(this.reader.decoded(form), { ...state, ctm, clip, base: ctm, resources: this.reader.dictionary(dictionary.get("/Resources")) });
    }

    private paintObject(state: State, name: string): void {
        const object: number = (this.reader.dictionary(state.resources.get("/XObject")).get(name) as { object: number }).object;
        const dictionary: Map<string, PdfValue> = this.reader.object(object) as Map<string, PdfValue>;
        if (dictionary.get("/Subtype") === "/Image") {
            this.image(state, object);
            return;
        }
        const group: Map<string, PdfValue> = this.reader.dictionary(dictionary.get("/Group"));
        if (group.size === 0) {
            this.content(object, state);
            return;
        }
        // §11.6.6: inside a transparency group the constant alpha is 1, the blend mode Normal and there is no soft mask;
        // the ones outside, and the clip, apply to the group as one object.
        const canvas: Canvas = this.canvas(state.target.count, group.get("/K") === true);
        const inner: State = { ...state, fillAlpha: 1, strokeAlpha: 1, alphaIsShape: false, blend: "/Normal", target: canvas };
        delete inner.clip;
        delete inner.mask;
        this.content(object, inner);
        const whole: Region = { left: 0, top: 0, width: this.width, height: this.height, values: new Float32Array(this.width * this.height).fill(1) };
        this.composite(whole, state, state.fillAlpha, (x: number, y: number): number => this.read(canvas, y * this.width + x));
    }

    private read(canvas: Canvas, index: number): number {
        const alpha: number = canvas.alpha[index];
        if (alpha <= 0) {
            return -1;
        }
        for (let channel: number = 0; channel < canvas.count; channel++) {
            this.sample[channel] = canvas.color[index * canvas.count + channel] / alpha;
        }
        return alpha;
    }

    private image(state: State, number: number): void {
        const image: (u: number, v: number, out: Float32Array) => number = this.images.source(number, state.target.count);
        const inverse: Matrix | undefined = this.geometry.invert(state.ctm);
        if (inverse === undefined) {
            return;
        }
        const square: PathData = { verbs: [], points: [] };
        this.rectangle(square, 0, 0, 1, 1);
        this.composite(this.raster.fill(this.raster.flatten(square, state.ctm), false), state, state.fillAlpha, (x: number, y: number): number => {
            const [u, v]: readonly [number, number] = this.geometry.point(inverse, x + 0.5, y + 0.5);
            return image(u, v, this.sample);
        });
    }

    private shade(state: State, name: string): void {
        const shading: PdfValue = this.reader.dictionary(state.resources.get("/Shading")).get(name) as PdfValue;
        const source: (x: number, y: number, out: Float32Array) => boolean = this.shadings.source(shading, state.ctm, this.width, this.height, state.target.count);
        const whole: Region = { left: 0, top: 0, width: this.width, height: this.height, values: new Float32Array(this.width * this.height).fill(1) };
        this.composite(whole, state, state.fillAlpha, (x: number, y: number): number => source(x, y, this.sample) ? 1 : -1);
    }

    private filled(state: State, region: Region, stroking: boolean): void {
        const pattern: number | undefined = stroking ? state.strokePattern : state.fillPattern;
        const constant: number = stroking ? state.strokeAlpha : state.fillAlpha;
        if (pattern !== undefined) {
            this.composite(region, state, constant, this.pattern(state, pattern));
            return;
        }
        const solid: Float32Array = new Float32Array(state.target.count);
        if (state.target.count > 0) {
            this.colors.convert(stroking ? state.strokeSpace : state.fillSpace, stroking ? state.strokeColor : state.fillColor, solid, 0);
        }
        this.composite(region, state, constant, (): number => {
            this.sample.set(solid);
            return 1;
        });
    }

    private pattern(state: State, number: number): (x: number, y: number) => number {
        const dictionary: Map<string, PdfValue> = this.reader.object(number) as Map<string, PdfValue>;
        const matrix: Matrix = this.geometry.concat(state.base, this.reader.numbers(dictionary.get("/Matrix"), PathGeometry.IDENTITY) as Matrix);
        if (dictionary.get("/PatternType") === 2) {
            const shading: (x: number, y: number, out: Float32Array) => boolean =
                this.shadings.source(dictionary.get("/Shading") as PdfValue, matrix, this.width, this.height, state.target.count);
            return (x: number, y: number): number => shading(x, y, this.sample) ? 1 : -1;
        }
        // §8.7.3: the cell is drawn once, at about the size it has on the canvas, and read wherever the tiles repeat it.
        const inverse: Matrix | undefined = this.geometry.invert(matrix);
        if (inverse === undefined) {
            return (): number => -1;
        }
        const [left, bottom]: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/BBox"));
        const across: number = Math.abs(dictionary.get("/XStep") as number);
        const down: number = Math.abs(dictionary.get("/YStep") as number);
        const columns: number = Math.min(LARGEST_CELL, Math.max(1, Math.ceil(across * Math.hypot(matrix[0], matrix[1]))));
        const rows: number = Math.min(LARGEST_CELL, Math.max(1, Math.ceil(down * Math.hypot(matrix[2], matrix[3]))));
        const outer: readonly [number, number] = [this.width, this.height];
        this.sized(columns, rows);
        const cell: Canvas = this.canvas(state.target.count, false);
        const ctm: Matrix = [columns / across, 0, 0, rows / down, -left * columns / across, -bottom * rows / down];
        const inner: State = { ...this.initial(ctm, this.reader.dictionary(dictionary.get("/Resources")), cell), lineWidth: state.lineWidth };
        this.run(this.reader.decoded(number), inner);
        this.sized(outer[0], outer[1]);
        return (x: number, y: number): number => {
            const [u, v]: readonly [number, number] = this.geometry.point(inverse, x + 0.5, y + 0.5);
            const column: number = Math.min(columns - 1, Math.floor((((u - left) % across + across) % across) / across * columns));
            const row: number = Math.min(rows - 1, Math.floor((((v - bottom) % down + down) % down) / down * rows));
            return this.read(cell, row * columns + column);
        };
    }

    private stroked(state: State, path: PathData, matrix: Matrix): void {
        // The stroke is outlined in user space, where the width and the dashes are given (§8.4.3).
        const scale: number = Math.sqrt(Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]));
        if (!(scale > 0)) {
            return;
        }
        const [pattern, phase]: readonly [ReadonlyArray<number>, number] = state.dash;
        const style: StrokeStyle = {
            width: state.lineWidth > 0 ? state.lineWidth : 1 / scale, cap: CAPS[state.cap], extension: state.join === 0 ? "miter" : "crop",
            shape: state.join === 0 ? "fallback" : (state.join === 1 ? "round" : "bevel"), limit: state.miter
        };
        if (pattern.length > 0) {
            style.dashes = [pattern.length % 2 === 0 ? pattern : [...pattern, ...pattern], phase];
        }
        const outline: PathData = this.geometry.strokeOutline(path, style, TOLERANCE / scale, PathGeometry.IDENTITY3);
        this.filled(state, this.raster.fill(this.raster.flatten(outline, matrix), false), true);
    }

    private glyph(state: State, instance: FontInstance, glyph: number, placed: Matrix, letters: Array<Array<Point>>): void {
        // §9.3.6, Table 104: modes 0 to 2 fill, stroke or both, 3 paints nothing, and 4 to 7 also add to the clip.
        const units: number = instance.metrics.unitsPerEm;
        const outline: PathData | undefined = instance.typeface.standard === undefined ? this.outlines.path(instance, glyph) : this.characterBox(instance, glyph);
        if (outline === undefined) {
            return;
        }
        const points: Array<number> = [];
        for (let index: number = 0; index < outline.points.length; index += 2) {
            const [x, y]: readonly [number, number] = this.geometry.point(placed, outline.points[index] * state.size / units, outline.points[index + 1] * state.size / units);
            points.push(x, y);
        }
        const path: PathData = { verbs: outline.verbs, points };
        const painting: number = state.mode % 4;
        const contours: Array<Array<Point>> = this.raster.flatten(path, state.ctm);
        if (painting === 0 || painting === 2) {
            this.filled(state, this.raster.fill(contours, false), false);
        }
        if (painting === 1 || painting === 2) {
            this.stroked(state, path, state.ctm);
        }
        if (state.mode >= 4) {
            letters.push(...contours);
        }
    }

    private characterBox(instance: FontInstance, glyph: number): PathData {
        // The standard 14 fonts are not embedded, so a character covers the box its AFM metrics give it; the square for a
        // missing character is the hollow one that is embedded for it.
        const data: StandardFontData = instance.typeface.standard as StandardFontData;
        const [left, bottom, right, top]: ReadonlyArray<number> = Array.from((instance.typeface.glyphs.bounds as Int16Array).subarray(glyph * 4, glyph * 4 + 4));
        const path: PathData = { verbs: [], points: [] };
        if (right <= left || top <= bottom) {
            return path;
        }
        this.rectangle(path, left, bottom, right - left, top - bottom);
        if (glyph === 0) {
            const stem: number = data.stemV;
            this.rectangle(path, left + stem, top - stem, right - left - 2 * stem, bottom - top + 2 * stem);
        }
        return path;
    }

    private clipped(clip: Float32Array | undefined, region: Region): Float32Array {
        const result: Float32Array = new Float32Array(this.width * this.height);
        for (let row: number = 0; row < region.height; row++) {
            for (let column: number = 0; column < region.width; column++) {
                const index: number = (region.top + row) * this.width + region.left + column;
                result[index] = Math.min(1, region.values[row * region.width + column]) * (clip === undefined ? 1 : clip[index]);
            }
        }
        return result;
    }

    private composite(region: Region, state: State, constant: number, source: (x: number, y: number) => number): void {
        // §11.3 and §11.4: each object is composited over what is there; in a knockout group it takes the place of what is
        // there within its shape. The source gives its alpha, negative for nothing, and leaves its color in the sample.
        const target: Canvas = state.target;
        const count: number = target.count;
        for (let row: number = 0; row < region.height; row++) {
            for (let column: number = 0; column < region.width; column++) {
                const x: number = region.left + column;
                const y: number = region.top + row;
                const index: number = y * this.width + x;
                const coverage: number = Math.min(1, region.values[row * region.width + column]) * (state.clip === undefined ? 1 : state.clip[index]);
                if (coverage <= 0) {
                    continue;
                }
                const found: number = source(x, y);
                if (found < 0) {
                    continue;
                }
                const opacity: number = found * (state.mask === undefined ? 1 : state.mask[index]);
                const alpha: number = target.alpha[index];
                const at: number = index * count;
                if (target.knockout) {
                    const shape: number = coverage * (state.alphaIsShape ? constant : 1);
                    const own: number = state.alphaIsShape ? opacity : opacity * constant;
                    target.alpha[index] = alpha * (1 - shape) + shape * own;
                    for (let channel: number = 0; channel < count; channel++) {
                        target.color[at + channel] = target.color[at + channel] * (1 - shape) + shape * own * this.sample[channel];
                    }
                    continue;
                }
                const added: number = coverage * constant * opacity;
                if (added <= 0) {
                    continue;
                }
                const blending: boolean = alpha > 0 && count > 0 && state.blend !== "/Normal" && state.blend !== "/Compatible";
                if (blending) {
                    this.blend(state.blend, target, at, alpha);
                }
                for (let channel: number = 0; channel < count; channel++) {
                    const own: number = this.sample[channel];
                    target.color[at + channel] = (1 - added) * target.color[at + channel] + added * ((1 - alpha) * own + alpha * (blending ? this.mixed[channel] : own));
                }
                target.alpha[index] = alpha + added * (1 - alpha);
            }
        }
    }

    private blend(mode: string, target: Canvas, at: number, alpha: number): void {
        // §11.3.4: blend functions work on additive values, so those of a subtractive space are complemented around them.
        const count: number = target.count;
        const subtractive: boolean = !this.colors.luminous && this.colors.subtractive;
        for (let channel: number = 0; channel < count; channel++) {
            const under: number = target.color[at + channel] / alpha;
            this.under[channel] = subtractive ? 1 - under : under;
            this.mixed[channel] = subtractive ? 1 - this.sample[channel] : this.sample[channel];
        }
        if (NON_SEPARABLE.has(mode) && (count === 3 || count === 4)) {
            this.nonSeparable(mode, count);
        } else {
            for (let channel: number = 0; channel < count; channel++) {
                this.mixed[channel] = this.blended(mode, this.under[channel], this.mixed[channel]);
            }
        }
        if (subtractive) {
            for (let channel: number = 0; channel < count; channel++) {
                this.mixed[channel] = 1 - this.mixed[channel];
            }
        }
    }

    private nonSeparable(mode: string, count: number): void {
        // §11.3.5.3, Table 135: the functions are of the three additive components; in CMYK the black one is taken from the
        // source for Luminosity and from the backdrop for the other three.
        const backdrop: ReadonlyArray<number> = [this.under[0], this.under[1], this.under[2]];
        const source: ReadonlyArray<number> = [this.mixed[0], this.mixed[1], this.mixed[2]];
        let result: ReadonlyArray<number>;
        if (mode === "/Hue") {
            result = this.lit(this.saturated(source, this.saturation(backdrop)), this.luminance(backdrop));
        } else if (mode === "/Saturation") {
            result = this.lit(this.saturated(backdrop, this.saturation(source)), this.luminance(backdrop));
        } else if (mode === "/Color") {
            result = this.lit(source, this.luminance(backdrop));
        } else {
            result = this.lit(backdrop, this.luminance(source));
        }
        for (let channel: number = 0; channel < 3; channel++) {
            this.mixed[channel] = result[channel];
        }
        if (count === 4 && mode !== "/Luminosity") {
            this.mixed[3] = this.under[3];
        }
    }

    private luminance(color: ReadonlyArray<number>): number {
        return 0.3 * color[0] + 0.59 * color[1] + 0.11 * color[2];
    }

    private saturation(color: ReadonlyArray<number>): number {
        return Math.max(...color) - Math.min(...color);
    }

    private lit(color: ReadonlyArray<number>, luminosity: number): ReadonlyArray<number> {
        // SetLum and ClipColor of §11.3.5.3.
        const difference: number = luminosity - this.luminance(color);
        const moved: ReadonlyArray<number> = color.map((value: number) => value + difference);
        const light: number = this.luminance(moved);
        const least: number = Math.min(...moved);
        const most: number = Math.max(...moved);
        return moved.map((value: number) => {
            const raised: number = least < 0 ? light + (value - light) * light / (light - least) : value;
            return most > 1 ? light + (raised - light) * (1 - light) / (most - light) : raised;
        });
    }

    private saturated(color: ReadonlyArray<number>, saturation: number): ReadonlyArray<number> {
        // SetSat of §11.3.5.3.
        const least: number = Math.min(...color);
        const range: number = Math.max(...color) - least;
        return color.map((value: number) => range > 0 ? (value - least) * saturation / range : 0);
    }

    private blended(mode: string, backdrop: number, source: number): number {
        // §11.3.5, Tables 134 and 135, for one component: the hue and saturation of a gray add nothing to the backdrop.
        switch (mode) {
            case "/Multiply": return backdrop * source;
            case "/Screen": return backdrop + source - backdrop * source;
            case "/Overlay": return this.blended("/HardLight", source, backdrop);
            case "/Darken": return Math.min(backdrop, source);
            case "/Lighten": return Math.max(backdrop, source);
            case "/ColorDodge": return backdrop === 0 ? 0 : (source >= 1 ? 1 : Math.min(1, backdrop / (1 - source)));
            case "/ColorBurn": return backdrop === 1 ? 1 : (source <= 0 ? 0 : 1 - Math.min(1, (1 - backdrop) / source));
            case "/HardLight": return source <= 0.5 ? backdrop * 2 * source : backdrop + 2 * source - 1 - backdrop * (2 * source - 1);
            case "/SoftLight": {
                const lifted: number = backdrop <= 0.25 ? ((16 * backdrop - 12) * backdrop + 4) * backdrop : Math.sqrt(backdrop);
                return source <= 0.5 ? backdrop - (1 - 2 * source) * backdrop * (1 - backdrop) : backdrop + (2 * source - 1) * (lifted - backdrop);
            }
            case "/Difference": return Math.abs(backdrop - source);
            case "/Exclusion": return backdrop + source - 2 * backdrop * source;
            case "/Hue": case "/Saturation": case "/Color": return backdrop;
            default: return source;
        }
    }
}
