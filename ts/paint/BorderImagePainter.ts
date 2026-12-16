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

import type { Hash } from "node:crypto";
import { createHash } from "node:crypto";
import type { CssValue } from "../css/values/CssValue.js";
import { PathGeometry } from "../geometry/PathGeometry.js";
import type { ImageFormats, ImageSamples } from "../images/ImageFormats.js";
import type { BoxSizes } from "../layout/BoxSizes.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import type { Rectangle } from "../pdf/PageCanvas.js";
import type { Coverage } from "../raster/AlphaRenderer.js";
import { AlphaRenderer } from "../raster/AlphaRenderer.js";
import { LuminanceMasks } from "../raster/LuminanceMasks.js";
import type { ColorSpaceResource } from "../writer/PdfColorSpaces.js";
import { PdfColorSpaces } from "../writer/PdfColorSpaces.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { ImageResource, PdfPage } from "../writer/PdfPage.js";
import type { PhysicalSides } from "./BorderPainter.js";
import type { ImagePainter, Natural, RasterImage } from "./ImagePainter.js";

export interface BorderImage {
    source: CssValue;
    natural: Natural;
    raster?: RasterImage;
}

type Band = readonly [number, number, number, number];

type Span = readonly [number, number];

interface Sheet {
    across: number;
    down: number;
    kx: number;
    ky: number;
    raster?: RasterImage;
    form?: string;
    rendering: string;
}

interface Arrangement {
    area: Rectangle;
    width: number;
    height: number;
    sheet: Sheet;
    sources: Array<Band>;
    targets: Array<Rectangle>;
    regions: Array<Rectangle>;
    opaque?: Rectangle;
}

const TOLERANCE: number = 0.0001;
const DENSITY: number = 4;
const LARGEST_PICTURE: number = 4096;
const LEAST_ALPHA: number = 0.5 / 255;

export class BorderImagePainter {

    private readonly images: ImagePainter;
    private readonly formats: ImageFormats;
    private readonly document: PdfDocument;
    private readonly sizes: BoxSizes;

    constructor(images: ImagePainter, formats: ImageFormats, document: PdfDocument, sizes: BoxSizes) {
        this.images = images;
        this.formats = formats;
        this.document = document;
        this.sizes = sizes;
    }

    image(style: ComputedStyle, property: string = "border-image"): BorderImage | undefined {
        // CSS Borders 4 §4.1: with none, or an image that cannot be displayed, the border styles are used.
        const source: CssValue | undefined = style.values[property + "-source"];
        if (source === undefined || source.kind === "ident") {
            return undefined;
        }
        const natural: Natural | undefined = this.images.natural(source, style);
        if (natural === undefined) {
            return undefined;
        }
        if (!this.images.isRaster(source, style)) {
            return { source, natural };
        }
        const raster: RasterImage | undefined = this.images.raster(source, style);
        return raster === undefined ? undefined : { source, natural, raster };
    }

    area(box: Rectangle, borders: PhysicalSides, style: ComputedStyle, property: string = "border-image"): Rectangle {
        const given: ReadonlyArray<CssValue> = this.values(style.values[property + "-outset"]);
        const [top, right, bottom, left]: Array<number> = borders.map((border: number, side: number): number => {
            const value: CssValue | undefined = this.sided(given, side);
            if (value === undefined) {
                return 0;
            }
            return Math.max(0, value.kind === "number" ? value.value * border : this.sizes.pixels(value, 0));
        });
        return { x: box.x - left, y: box.y - top, width: box.width + left + right, height: box.height + top + bottom };
    }

    drawable(image: BorderImage, box: Rectangle, borders: PhysicalSides, style: ComputedStyle, property: string): boolean {
        // An image of no size is not painted, which a mask border takes as no mask at all.
        const area: Rectangle = this.area(box, borders, style, property);
        if (!(area.width > 0) || !(area.height > 0)) {
            return false;
        }
        const [width, height]: Span = this.concrete(image.natural, area);
        return width > 0 && height > 0;
    }

    paint(image: BorderImage, box: Rectangle, borders: PhysicalSides, style: ComputedStyle, pdf: PdfPage, property: string = "border-image"): void {
        if (!this.drawable(image, box, borders, style, property)) {
            return;
        }
        const arrangement: Arrangement = this.arrangement(image, box, borders, style, property);
        if (property === "mask-border") {
            this.masked(image, arrangement, style, pdf);
            return;
        }
        if (this.merged(image, arrangement, style, pdf)) {
            return;
        }
        const { width, height, sheet }: Arrangement = arrangement;
        if (image.raster !== undefined) {
            sheet.raster = image.raster;
        } else {
            const cell: PdfPage = this.document.startForm(width, height, false);
            this.images.paintImage(image.source, [0, 0, width, height], style, cell);
            sheet.form = pdf.useImage(this.document.finishForm(cell, [0, 0, width, height], PathGeometry.IDENTITY));
        }
        arrangement.sources.forEach((source: Band, index: number) => {
            this.tile(sheet, source, arrangement.targets[index], arrangement.regions[index], pdf);
        });
    }

    private arrangement(image: BorderImage, box: Rectangle, borders: PhysicalSides, style: ComputedStyle, property: string): Arrangement {
        const area: Rectangle = this.area(box, borders, style, property);
        const [width, height]: Span = this.concrete(image.natural, area);
        // CSS Borders 4 §4.2: a number counts pixels of a raster image and coordinates of a vector image, which zoom scales.
        const zoom: number = style.zoom ?? 1;
        const across: number = image.raster === undefined ? width / zoom : image.raster.image.width;
        const down: number = image.raster === undefined ? height / zoom : image.raster.image.height;
        const rendering: CssValue | undefined = style.values["image-rendering"];
        const sheet: Sheet = { across, down, kx: width / across, ky: height / down, rendering: rendering !== undefined && rendering.kind === "ident" ? rendering.lower : "auto" };
        const [slices, fill]: readonly [PhysicalSides, boolean] = this.slicing(style, across, down, property);
        const [top, right, bottom, left]: PhysicalSides = this.widths(image.natural, sheet, slices, area, borders, style, property);
        const [sliceTop, sliceRight, sliceBottom, sliceLeft]: PhysicalSides = slices;
        const columns: ReadonlyArray<Band> = [
            [0, sliceLeft, area.x, left],
            [sliceLeft, across - sliceLeft - sliceRight, area.x + left, area.width - left - right],
            [across - sliceRight, sliceRight, area.x + area.width - right, right]
        ];
        const rows: ReadonlyArray<Band> = [
            [0, sliceTop, area.y, top],
            [sliceTop, down - sliceTop - sliceBottom, area.y + top, area.height - top - bottom],
            [down - sliceBottom, sliceBottom, area.y + area.height - bottom, bottom]
        ];
        const repeat: ReadonlyArray<CssValue> = this.values(style.values[property + "-repeat"]);
        const horizontal: string = this.keyword(repeat[0]);
        const vertical: string = repeat[1] === undefined ? horizontal : this.keyword(repeat[1]);
        const arrangement: Arrangement = { area, width, height, sheet, sources: [], targets: [], regions: [] };
        for (let row: number = 0; row < 3; row++) {
            for (let column: number = 0; column < 3; column++) {
                if (row === 1 && column === 1 && !fill) {
                    // CSS Masking 1 §8.3: the middle of a mask border is then "discarded and treated as fully opaque white".
                    if (property === "mask-border") {
                        arrangement.opaque = { x: columns[1][2], y: rows[1][2], width: columns[1][3], height: rows[1][3] };
                    }
                    continue;
                }
                const [sx, sw, dx, dw]: Band = columns[column];
                const [sy, sh, dy, dh]: Band = rows[row];
                if (!(sw > TOLERANCE) || !(sh > TOLERANCE) || !(dw > TOLERANCE) || !(dh > TOLERANCE)) {
                    continue;
                }
                let tileWidth: number = dw;
                let tileHeight: number = dh;
                if (column === 1) {
                    // CSS Borders 4 §4.6: the middle takes the factor of the top, else of the bottom, unless it is zero or infinity.
                    const factor: number = row === 1 ? this.factor(top, sliceTop * sheet.ky, bottom, sliceBottom * sheet.ky) : dh / (sh * sheet.ky);
                    tileWidth = sw * sheet.kx * factor;
                }
                if (row === 1) {
                    const factor: number = column === 1 ? this.factor(left, sliceLeft * sheet.kx, right, sliceRight * sheet.kx) : dw / (sw * sheet.kx);
                    tileHeight = sh * sheet.ky * factor;
                }
                const placesAcross: ReadonlyArray<Span> = this.tiles(column === 1 ? horizontal : "stretch", dx, dw, tileWidth);
                const placesDown: ReadonlyArray<Span> = this.tiles(row === 1 ? vertical : "stretch", dy, dh, tileHeight);
                const region: Rectangle = { x: dx, y: dy, width: dw, height: dh };
                for (const [y, high] of placesDown) {
                    for (const [x, wide] of placesAcross) {
                        arrangement.sources.push([sx, sy, sw, sh]);
                        arrangement.targets.push({ x, y, width: wide, height: high });
                        arrangement.regions.push(region);
                    }
                }
            }
        }
        return arrangement;
    }

    private masked(image: BorderImage, arrangement: Arrangement, style: ComputedStyle, pdf: PdfPage): void {
        // Slices painted one by one both cover a pixel they share, and a viewer adds them up; here each pixel is taken from one.
        const { area, width, height, sheet }: Arrangement = arrangement;
        const natural: number = image.raster === undefined ? 0 : Math.max(sheet.across / width, sheet.down / height);
        const mode: CssValue | undefined = style.values["mask-border-mode"];
        const luminous: boolean = mode !== undefined && mode.kind === "ident" && mode.lower === "luminance";
        // What is written is gray levels of the mask for either mode, so the caller takes it as a luminosity mask.
        const draw: (page: PdfPage) => void = (page: PdfPage): void => {
            this.images.paintImage(image.source, [0, 0, width, height], style, page);
        };
        const density: number = Math.max(natural, this.density(arrangement));
        const renderer: AlphaRenderer = new AlphaRenderer(this.document);
        // CSS Masking 1 §7.10.1: the luminance takes the coefficients of luminanceToAlpha, which a luminosity soft mask of a viewer does not.
        const source: Coverage = luminous ? renderer.rgb(width, height, density, draw) : renderer.coverage(width, height, density, false, draw);
        const mask: Coverage = this.composed(arrangement, { width: source.width, height: source.height, alpha: luminous ? LuminanceMasks.values(source, false) : source.alpha,
            color: new Float32Array(0) }, DENSITY, false);
        const pixels: Buffer = Buffer.from(mask.alpha.map((value: number): number => Math.round(255 * Math.max(0, Math.min(1, value)))));
        this.place(area, this.shared({ width: mask.width, height: mask.height, channels: 1, bits: 8, pixels }, PdfColorSpaces.GRAY, true), pdf);
    }

    private merged(image: BorderImage, arrangement: Arrangement, style: ComputedStyle, pdf: PdfPage): boolean {
        // Translucent slices painted one by one add up where they meet, so they are painted as the one picture they make.
        const { area, width, height, sheet, sources, targets }: Arrangement = arrangement;
        if (image.raster !== undefined) {
            const samples: ImageSamples = image.raster.image;
            const source: Coverage | undefined = samples.alpha === undefined ? undefined : this.sampled(samples);
            if (source === undefined || !this.translucent(arrangement, source, 0)) {
                return false;
            }
            const finest: number = sources.reduce((found: number, slice: Band, index: number) =>
                Math.max(found, slice[2] / targets[index].width, slice[3] / targets[index].height), DENSITY);
            const picture: Coverage = this.composed(arrangement, source, finest, true);
            this.place(area, this.written(picture, samples.bits, image.raster.space, this.formats.interpolates(sheet.rendering)), pdf);
            return true;
        }
        const renderer: AlphaRenderer = new AlphaRenderer(this.document);
        const density: number = this.density(arrangement);
        const draw: (page: PdfPage) => void = (page: PdfPage): void => {
            this.images.paintImage(image.source, [0, 0, width, height], style, page);
        };
        const coverage: Coverage = renderer.coverage(width, height, density, false, draw);
        // Partial coverage one sample wide is the smoothing of an edge, not a translucent paint.
        if (!this.translucent(arrangement, coverage, 1)) {
            return false;
        }
        const colored: Coverage | undefined = renderer.colored(width, height, density, draw);
        if (colored === undefined) {
            return false;
        }
        const picture: Coverage = this.composed(arrangement, colored, DENSITY, false);
        this.place(area, this.written(picture, 8, colored.space as ColorSpaceResource, true), pdf);
        return true;
    }

    private density(arrangement: Arrangement): number {
        // Samples to a unit of the image, enough for the slice that is enlarged the most.
        const { sheet, sources, targets }: Arrangement = arrangement;
        return DENSITY * sources.reduce((found: number, slice: Band, index: number) =>
            Math.max(found, targets[index].width / (slice[2] * sheet.kx), targets[index].height / (slice[3] * sheet.ky)), 0);
    }

    private sampled(samples: ImageSamples): Coverage {
        const { width, height, channels, bits, pixels }: ImageSamples = samples;
        const bytes: number = bits / 8;
        const most: number = (1 << bits) - 1;
        const alpha: Float32Array = new Float32Array(width * height);
        const color: Float32Array = new Float32Array(width * height * channels);
        for (let index: number = 0; index < alpha.length; index++) {
            alpha[index] = (samples.alpha as Buffer).readUIntBE(index * bytes, bytes) / most;
            for (let channel: number = 0; channel < channels; channel++) {
                const at: number = index * channels + channel;
                color[at] = pixels.readUIntBE(at * bytes, bytes) / most * alpha[index];
            }
        }
        return { width, height, alpha, color };
    }

    private translucent(arrangement: Arrangement, source: Coverage, reach: number): boolean {
        // Only what is partly covered on both sides of a cut adds up to something else.
        const { sheet, sources }: Arrangement = arrangement;
        const perColumn: number = source.width / sheet.across;
        const perRow: number = source.height / sheet.down;
        const partial: (column: number, row: number) => boolean = (column: number, row: number): boolean => {
            for (let down: number = -reach; down <= reach; down++) {
                for (let across: number = -reach; across <= reach; across++) {
                    const x: number = Math.max(0, Math.min(source.width - 1, column + across));
                    const y: number = Math.max(0, Math.min(source.height - 1, row + down));
                    const value: number = source.alpha[y * source.width + x];
                    if (!(value > LEAST_ALPHA && value < 1 - LEAST_ALPHA)) {
                        return false;
                    }
                }
            }
            return true;
        };
        return sources.some((slice: Band) => {
            const [sx, sy, sw, sh]: Band = slice;
            const left: number = Math.floor(sx * perColumn + TOLERANCE);
            const right: number = Math.max(left, Math.ceil((sx + sw) * perColumn - TOLERANCE) - 1);
            const top: number = Math.floor(sy * perRow + TOLERANCE);
            const bottom: number = Math.max(top, Math.ceil((sy + sh) * perRow - TOLERANCE) - 1);
            for (let row: number = top; row <= bottom; row++) {
                if (partial(left, row) || partial(right, row)) {
                    return true;
                }
            }
            for (let column: number = left; column <= right; column++) {
                if (partial(column, top) || partial(column, bottom)) {
                    return true;
                }
            }
            return false;
        });
    }

    private composed(arrangement: Arrangement, source: Coverage, finest: number, raster: boolean): Coverage {
        // Each pixel is taken from the one slice that holds it. The colors are premultiplied by the alpha, so that smoothing
        // weighs them by it.
        const { area, sheet, sources, targets, regions }: Arrangement = arrangement;
        const count: number = source.color.length / (source.width * source.height);
        const columns: number = Math.min(LARGEST_PICTURE, Math.ceil(area.width * finest));
        const rows: number = Math.min(LARGEST_PICTURE, Math.ceil(area.height * finest));
        const across: number = columns / area.width;
        const down: number = rows / area.height;
        const result: Coverage = { width: columns, height: rows, alpha: new Float32Array(columns * rows), color: new Float32Array(columns * rows * count) };
        // A pixel belongs to the rectangle that holds its center, its left and top edges included.
        const first: (edge: number, start: number, scale: number) => number = (edge: number, start: number, scale: number): number =>
            Math.ceil((edge - start) * scale - 0.5 - TOLERANCE);
        const set: (area: Rectangle, value: (index: number, x: number, y: number) => void) => void = (covered: Rectangle, value: (index: number, x: number, y: number) => void): void => {
            const right: number = Math.min(columns, first(covered.x + covered.width, area.x, across));
            const bottom: number = Math.min(rows, first(covered.y + covered.height, area.y, down));
            for (let row: number = Math.max(0, first(covered.y, area.y, down)); row < bottom; row++) {
                for (let column: number = Math.max(0, first(covered.x, area.x, across)); column < right; column++) {
                    value(row * columns + column, area.x + (column + 0.5) / across, area.y + (row + 0.5) / down);
                }
            }
        };
        if (arrangement.opaque !== undefined) {
            set(arrangement.opaque, (index: number): void => {
                result.alpha[index] = 1;
            });
        }
        const nearest: boolean = raster && !this.formats.interpolates(sheet.rendering);
        const perColumn: number = source.width / sheet.across;
        const perRow: number = source.height / sheet.down;
        for (let piece: number = 0; piece < sources.length; piece++) {
            const [sx, sy, sw, sh]: Band = sources[piece];
            const target: Rectangle = targets[piece];
            const region: Rectangle = regions[piece];
            const x: number = Math.max(target.x, region.x);
            const y: number = Math.max(target.y, region.y);
            const covered: Rectangle = {
                x, y, width: Math.min(target.x + target.width, region.x + region.width) - x,
                height: Math.min(target.y + target.height, region.y + region.height) - y
            };
            const [mx, my]: Span = raster ? this.formats.multiple(sheet.rendering, [target.width, target.height], [sw * sheet.kx, sh * sheet.ky]) : [1, 1];
            set(covered, (index: number, cx: number, cy: number): void => {
                const [x0, x1, fx]: readonly [number, number, number] = this.between((cx - target.x) / target.width, sx * perColumn, (sx + sw) * perColumn, mx, nearest);
                const [y0, y1, fy]: readonly [number, number, number] = this.between((cy - target.y) / target.height, sy * perRow, (sy + sh) * perRow, my, nearest);
                const mixed: (values: Float32Array, step: number, offset: number) => number = (values: Float32Array, step: number, offset: number): number =>
                    (values[(y0 * source.width + x0) * step + offset] * (1 - fx) + values[(y0 * source.width + x1) * step + offset] * fx) * (1 - fy)
                    + (values[(y1 * source.width + x0) * step + offset] * (1 - fx) + values[(y1 * source.width + x1) * step + offset] * fx) * fy;
                result.alpha[index] = mixed(source.alpha, 1, 0);
                for (let channel: number = 0; channel < count; channel++) {
                    result.color[index * count + channel] = mixed(source.color, count, channel);
                }
            });
        }
        return result;
    }

    private between(along: number, from: number, to: number, multiple: number, nearest: boolean): readonly [number, number, number] {
        // The samples of the slice only, so that smoothing does not blend in those of its neighbors. A multiple above 1 is
        // the first step of pixelated (CSS Images 3 §5.2).
        const low: number = Math.floor(from + TOLERANCE);
        const count: number = (Math.max(low + 1, Math.ceil(to - TOLERANCE)) - low) * multiple;
        const position: number = (from - low + along * (to - from)) * multiple;
        const held: number = Math.max(0, Math.min(count - 1, nearest ? Math.floor(position) : position - 0.5));
        const first: number = Math.floor(held);
        return [low + Math.floor(first / multiple), low + Math.floor(Math.min(count - 1, first + 1) / multiple), held - first];
    }

    private written(picture: Coverage, bits: 8 | 16, space: ColorSpaceResource, interpolate: boolean): ImageResource {
        const bytes: number = bits / 8;
        const most: number = (1 << bits) - 1;
        const channels: number = picture.color.length / picture.alpha.length;
        const pixels: Buffer = Buffer.alloc(picture.alpha.length * channels * bytes);
        const alpha: Buffer = Buffer.alloc(picture.alpha.length * bytes);
        for (let index: number = 0; index < picture.alpha.length; index++) {
            const covered: number = Math.max(0, Math.min(1, picture.alpha[index]));
            alpha.writeUIntBE(Math.round(covered * most), index * bytes, bytes);
            for (let channel: number = 0; channel < channels && covered > 0; channel++) {
                const at: number = index * channels + channel;
                const value: number = Math.max(0, Math.min(1, picture.color[at] / covered));
                pixels.writeUIntBE(Math.round(value * most), at * bytes, bytes);
            }
        }
        return this.shared({ width: picture.width, height: picture.height, channels: channels as 1 | 3 | 4, bits, pixels, alpha }, space, interpolate);
    }

    private shared(image: ImageSamples, space: ColorSpaceResource, interpolate: boolean): ImageResource {
        // The same border on many boxes and pages makes the same picture, which goes into the file once.
        const digest: Hash = createHash("md5").update(image.pixels);
        if (image.alpha !== undefined) {
            digest.update(image.alpha);
        }
        const key: string = "picture|" + [image.width, image.height, image.bits, space.key, interpolate].join(",") + "|" + digest.digest("hex");
        return this.formats.written(key, () => this.formats.write(image, space, interpolate));
    }

    private place(area: Rectangle, image: ImageResource, pdf: PdfPage): void {
        pdf.content.save();
        pdf.content.transform(area.width, 0, 0, -area.height, area.x, area.y + area.height);
        pdf.content.paintXObject(pdf.useImage(image));
        pdf.content.restore();
    }

    private concrete(natural: Natural, area: Rectangle): Span {
        // CSS Images 3 §4.3: the default sizing algorithm with no specified size, the border image area as default object size.
        const [width, height, ratio]: Natural = natural;
        if (width !== undefined) {
            return [width, height ?? (ratio === undefined ? area.height : width / ratio)];
        }
        if (height !== undefined) {
            return [ratio === undefined ? area.width : height * ratio, height];
        }
        if (ratio === undefined) {
            return [area.width, area.height];
        }
        return area.width / area.height > ratio ? [area.height * ratio, area.height] : [area.width, area.width / ratio];
    }

    private slicing(style: ComputedStyle, across: number, down: number, property: string): readonly [PhysicalSides, boolean] {
        const items: ReadonlyArray<CssValue> = this.values(style.values[property + "-slice"]);
        const fill: boolean = items.some((item: CssValue) => this.keyword(item) === "fill");
        const given: ReadonlyArray<CssValue> = items.filter((item: CssValue) => item.kind !== "ident");
        const slice: (side: number) => number = (side: number): number => {
            const whole: number = side % 2 === 0 ? down : across;
            const value: CssValue | undefined = this.sided(given, side);
            if (value === undefined) {
                return property === "mask-border" ? 0 : whole;
            }
            const size: number = value.kind === "number" ? value.value : this.sizes.pixels(value, whole);
            return Math.min(whole, Math.max(0, size));
        };
        return [[slice(0), slice(1), slice(2), slice(3)], fill];
    }

    private widths(natural: Natural, sheet: Sheet, slices: PhysicalSides, area: Rectangle, borders: PhysicalSides, style: ComputedStyle,
        property: string): PhysicalSides {
        const given: ReadonlyArray<CssValue> = this.values(style.values[property + "-width"]);
        const width: (side: number) => number = (side: number): number => {
            const horizontal: boolean = side % 2 === 0;
            const value: CssValue | undefined = this.sided(given, side);
            if (value === undefined && property === "border-image") {
                return borders[side];
            }
            if (value === undefined || value.kind === "ident") {
                // CSS Borders 4 §4.3: auto is the natural size of the slice, else the border width.
                return natural[horizontal ? 1 : 0] === undefined ? borders[side] : slices[side] * (horizontal ? sheet.ky : sheet.kx);
            }
            if (value.kind === "number") {
                return value.value * borders[side];
            }
            return Math.max(0, this.sizes.pixels(value, horizontal ? area.height : area.width));
        };
        const top: number = width(0);
        const right: number = width(1);
        const bottom: number = width(2);
        const left: number = width(3);
        const reduction: number = Math.min(1, area.width / (left + right), area.height / (top + bottom));
        return [top * reduction, right * reduction, bottom * reduction, left * reduction];
    }

    private factor(first: number, firstSlice: number, second: number, secondSlice: number): number {
        const usable: (factor: number) => boolean = (factor: number): boolean => factor > 0 && Number.isFinite(factor);
        if (usable(first / firstSlice)) {
            return first / firstSlice;
        }
        return usable(second / secondSlice) ? second / secondSlice : 1;
    }

    private tiles(repeat: string, start: number, length: number, size: number): ReadonlyArray<Span> {
        if (repeat === "stretch") {
            return [[start, length]];
        }
        if (!(size > TOLERANCE)) {
            return [];
        }
        const places: Array<Span> = [];
        if (repeat === "round") {
            const count: number = Math.max(1, Math.round(length / size));
            for (let index: number = 0; index < count; index++) {
                places.push([start + index * length / count, length / count]);
            }
        } else if (repeat === "space") {
            const count: number = Math.floor(length / size + TOLERANCE);
            const gap: number = (length - count * size) / (count + 1);
            for (let index: number = 0; index < count; index++) {
                places.push([start + gap + index * (size + gap), size]);
            }
        } else {
            const centered: number = start + (length - size) / 2;
            const first: number = centered - Math.ceil((centered - start) / size - TOLERANCE) * size;
            for (let index: number = 0; first + index * size < start + length - TOLERANCE; index++) {
                places.push([first + index * size, size]);
            }
        }
        return places;
    }

    private tile(sheet: Sheet, source: Band, target: Rectangle, region: Rectangle, pdf: PdfPage): void {
        const [sx, sy, sw, sh]: Band = source;
        const scaleX: number = target.width / sw;
        const scaleY: number = target.height / sh;
        const left: number = Math.max(target.x, region.x);
        const top: number = Math.max(target.y, region.y);
        const right: number = Math.min(target.x + target.width, region.x + region.width);
        const bottom: number = Math.min(target.y + target.height, region.y + region.height);
        if (right - left <= TOLERANCE || bottom - top <= TOLERANCE) {
            return;
        }
        const cut: boolean = left > target.x + TOLERANCE || top > target.y + TOLERANCE || right < target.x + target.width - TOLERANCE
            || bottom < target.y + target.height - TOLERANCE;
        pdf.content.save();
        if (sheet.form !== undefined) {
            pdf.content.rectangle(left, top, right - left, bottom - top);
            pdf.content.clip(false);
            const a: number = scaleX / sheet.kx;
            const d: number = scaleY / sheet.ky;
            pdf.content.transform(a, 0, 0, d, target.x - sx * sheet.kx * a, target.y - sy * sheet.ky * d);
            pdf.content.paintXObject(sheet.form);
        } else if (sheet.raster !== undefined) {
            // Each slice is an image of its own, so that smoothing does not blend in the pixels of its neighbors.
            const x: number = Math.floor(sx + TOLERANCE);
            const y: number = Math.floor(sy + TOLERANCE);
            const wide: number = Math.max(1, Math.ceil(sx + sw - TOLERANCE) - x);
            const high: number = Math.max(1, Math.ceil(sy + sh - TOLERANCE) - y);
            if (cut || Math.abs(sx - x) > TOLERANCE || Math.abs(sy - y) > TOLERANCE || Math.abs(sw - wide) > TOLERANCE || Math.abs(sh - high) > TOLERANCE) {
                pdf.content.rectangle(left, top, right - left, bottom - top);
                pdf.content.clip(false);
            }
            const key: string = this.piece(sheet, sheet.raster, x, y, wide, high, [target.width * wide / sw, target.height * high / sh], pdf);
            pdf.content.transform(wide * scaleX, 0, 0, -high * scaleY, target.x - (sx - x) * scaleX, target.y - (sy - y) * scaleY + high * scaleY);
            pdf.content.paintXObject(key);
        }
        pdf.content.restore();
    }

    private piece(sheet: Sheet, raster: RasterImage, x: number, y: number, width: number, height: number, target: Span, pdf: PdfPage): string {
        const multiple: Span = this.formats.multiple(sheet.rendering, target, [width * sheet.kx, height * sheet.ky]);
        const interpolate: boolean = this.formats.interpolates(sheet.rendering);
        const name: string = "slice|" + raster.key + "|" + [x, y, width, height, multiple[0], multiple[1]].join(",") + "|" + interpolate;
        return pdf.useImage(this.formats.written(name, () => {
            const cropped: ImageSamples = this.cropped(raster.image, x, y, width, height);
            const image: ImageSamples = multiple[0] === 1 && multiple[1] === 1 ? cropped : this.formats.repeated(cropped, multiple);
            return this.formats.write(image, raster.space, interpolate);
        }));
    }

    private cropped(image: ImageSamples, x: number, y: number, width: number, height: number): ImageSamples {
        const bytes: number = image.bits / 8;
        const pixelBytes: number = image.channels * bytes;
        const pixels: Buffer = Buffer.alloc(width * height * pixelBytes);
        const alpha: Buffer | undefined = image.alpha === undefined ? undefined : Buffer.alloc(width * height * bytes);
        for (let row: number = 0; row < height; row++) {
            const from: number = (y + row) * image.width + x;
            image.pixels.copy(pixels, row * width * pixelBytes, from * pixelBytes, (from + width) * pixelBytes);
            if (alpha !== undefined && image.alpha !== undefined) {
                image.alpha.copy(alpha, row * width * bytes, from * bytes, (from + width) * bytes);
            }
        }
        const result: ImageSamples = { width, height, channels: image.channels, bits: image.bits, pixels };
        if (alpha !== undefined) {
            result.alpha = alpha;
        }
        return result;
    }

    private sided(values: ReadonlyArray<CssValue>, side: number): CssValue | undefined {
        return values[side] ?? (side === 3 ? values[1] ?? values[0] : values[0]);
    }

    private values(value: CssValue | undefined): ReadonlyArray<CssValue> {
        if (value === undefined) {
            return [];
        }
        return value.kind === "list" ? value.items : [value];
    }

    private keyword(value: CssValue | undefined): string {
        return value !== undefined && value.kind === "ident" ? value.lower : "stretch";
    }

}
