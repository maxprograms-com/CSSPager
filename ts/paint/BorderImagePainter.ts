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

import type { CssValue } from "../css/values/CssValue.js";
import { PathGeometry } from "../geometry/PathGeometry.js";
import type { ImageFormats, ImageSamples } from "../images/ImageFormats.js";
import type { BoxSizes } from "../layout/BoxSizes.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import type { Rectangle } from "../pdf/PageCanvas.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { PdfPage } from "../writer/PdfPage.js";
import type { PhysicalSides } from "./BorderPainter.js";
import type { ImagePainter, Natural, RasterImage } from "./ImagePainter.js";

export interface BorderImage {
    source: CssValue;
    natural: Natural;
    raster?: RasterImage;
}

interface Slicing {
    slices: PhysicalSides;
    fill: boolean;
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

const TOLERANCE: number = 0.0001;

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

    image(style: ComputedStyle): BorderImage | undefined {
        // CSS Borders 4 §4.1: with none, or an image that cannot be displayed, the border styles are used.
        const source: CssValue | undefined = style.values["border-image-source"];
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

    area(box: Rectangle, borders: PhysicalSides, style: ComputedStyle): Rectangle {
        const given: ReadonlyArray<CssValue> = this.values(style.values["border-image-outset"]);
        const [top, right, bottom, left]: Array<number> = borders.map((border: number, side: number): number => {
            const value: CssValue | undefined = this.sided(given, side);
            if (value === undefined) {
                return 0;
            }
            return Math.max(0, value.kind === "number" ? value.value * border : this.sizes.pixels(value, 0));
        });
        return { x: box.x - left, y: box.y - top, width: box.width + left + right, height: box.height + top + bottom };
    }

    paint(image: BorderImage, box: Rectangle, borders: PhysicalSides, style: ComputedStyle, pdf: PdfPage): void {
        const area: Rectangle = this.area(box, borders, style);
        if (!(area.width > 0) || !(area.height > 0)) {
            return;
        }
        const [width, height]: Span = this.concrete(image.natural, area);
        if (!(width > 0) || !(height > 0)) {
            return;
        }
        // CSS Borders 4 §4.2: a number counts pixels of a raster image and coordinates of a vector image, which zoom scales.
        const zoom: number = style.zoom ?? 1;
        const across: number = image.raster === undefined ? width / zoom : image.raster.image.width;
        const down: number = image.raster === undefined ? height / zoom : image.raster.image.height;
        const rendering: CssValue | undefined = style.values["image-rendering"];
        const sheet: Sheet = { across, down, kx: width / across, ky: height / down, rendering: rendering !== undefined && rendering.kind === "ident" ? rendering.lower : "auto" };
        const slicing: Slicing = this.slicing(style, across, down);
        const [top, right, bottom, left]: PhysicalSides = this.widths(image.natural, sheet, slicing.slices, area, borders, style);
        const [sliceTop, sliceRight, sliceBottom, sliceLeft]: PhysicalSides = slicing.slices;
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
        if (image.raster !== undefined) {
            sheet.raster = image.raster;
        } else {
            const cell: PdfPage = this.document.startForm(width, height, false);
            this.images.paintImage(image.source, [0, 0, width, height], style, cell);
            sheet.form = pdf.useImage(this.document.finishForm(cell, [0, 0, width, height], PathGeometry.IDENTITY));
        }
        const repeat: ReadonlyArray<CssValue> = this.values(style.values["border-image-repeat"]);
        const horizontal: string = this.keyword(repeat[0]);
        const vertical: string = repeat[1] === undefined ? horizontal : this.keyword(repeat[1]);
        for (let row: number = 0; row < 3; row++) {
            for (let column: number = 0; column < 3; column++) {
                if (row === 1 && column === 1 && !slicing.fill) {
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
                        this.tile(sheet, [sx, sy, sw, sh], { x, y, width: wide, height: high }, region, pdf);
                    }
                }
            }
        }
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

    private slicing(style: ComputedStyle, across: number, down: number): Slicing {
        const items: ReadonlyArray<CssValue> = this.values(style.values["border-image-slice"]);
        const fill: boolean = items.some((item: CssValue) => this.keyword(item) === "fill");
        const given: ReadonlyArray<CssValue> = items.filter((item: CssValue) => item.kind !== "ident");
        const slice: (side: number) => number = (side: number): number => {
            const whole: number = side % 2 === 0 ? down : across;
            const value: CssValue | undefined = this.sided(given, side);
            if (value === undefined) {
                return whole;
            }
            const size: number = value.kind === "number" ? value.value : this.sizes.pixels(value, whole);
            return Math.min(whole, Math.max(0, size));
        };
        return { slices: [slice(0), slice(1), slice(2), slice(3)], fill };
    }

    private widths(natural: Natural, sheet: Sheet, slices: PhysicalSides, area: Rectangle, borders: PhysicalSides, style: ComputedStyle): PhysicalSides {
        const given: ReadonlyArray<CssValue> = this.values(style.values["border-image-width"]);
        const width: (side: number) => number = (side: number): number => {
            const horizontal: boolean = side % 2 === 0;
            const value: CssValue | undefined = this.sided(given, side);
            if (value === undefined) {
                return borders[side];
            }
            if (value.kind === "number") {
                return value.value * borders[side];
            }
            if (value.kind === "ident") {
                // CSS Borders 4 §4.3: auto is the natural size of the slice, else the border width.
                return natural[horizontal ? 1 : 0] === undefined ? borders[side] : slices[side] * (horizontal ? sheet.ky : sheet.kx);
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
