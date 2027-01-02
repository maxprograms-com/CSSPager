/*******************************************************************************
 * Copyright (c) 2026-2027 Maxprograms.
 *
 * This program and the accompanying materials
 * are made available under the terms of the Eclipse Public License 1.0
 * which accompanies this distribution, and is available at
 * https://www.eclipse.org/org/documents/epl-v10.html
 *
 * Contributors:
 *     Maxprograms - initial API and implementation
 *******************************************************************************/

import { crc32, deflateSync } from "node:zlib";

export interface BitmapPixels {
    width: number;
    height: number;
    pixels: Buffer;
}

const SIGNATURE: Buffer = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
const MAX_NESTING: number = 8;

export class EmbeddedBitmaps {

    private readonly data: Buffer;
    private readonly depth: number;
    private readonly locate: (glyph: number) => readonly [number, number, number, readonly [number, number, number, number] | undefined] | undefined;

    constructor(data: Buffer, depth: number,
        locate: (glyph: number) => readonly [number, number, number, readonly [number, number, number, number] | undefined] | undefined) {
        this.data = data;
        this.depth = depth;
        this.locate = locate;
    }

    decode(format: number, at: number, end: number, shared: readonly [number, number, number, number] | undefined, nesting: number): BitmapPixels | undefined {
        // OpenType EBDT: formats 1 and 2 and 8 have small metrics (height, width, bearings, advance), 6, 7 and 9 big ones, and 5 takes
        // them from the EBLC subtable; 1 and 6 pad each row to a byte, 2, 5 and 7 are bit-aligned, 8 and 9 are lists of components.
        let width: number;
        let height: number;
        let from: number = at;
        if (format === 5) {
            if (shared === undefined) {
                return undefined;
            }
            width = shared[0];
            height = shared[1];
        } else {
            if (at + 2 > end) {
                return undefined;
            }
            height = this.data[at];
            width = this.data[at + 1];
            from = at + (format === 1 || format === 2 ? 5 : (format === 8 ? 6 : 8));
        }
        if (width === 0 || height === 0 || from > end) {
            return undefined;
        }
        if (format === 8 || format === 9) {
            return this.composite(from, end, width, height, nesting);
        }
        return { width, height, pixels: this.raster(from, end, width, height, format === 1 || format === 6) };
    }

    png(image: BitmapPixels): Buffer {
        const row: number = image.width * 4;
        const rows: Buffer = Buffer.alloc((row + 1) * image.height);
        for (let y: number = 0; y < image.height; y++) {
            image.pixels.copy(rows, y * (row + 1) + 1, y * row, (y + 1) * row);
        }
        const header: Buffer = Buffer.alloc(13);
        header.writeUInt32BE(image.width, 0);
        header.writeUInt32BE(image.height, 4);
        header[8] = 8;
        header[9] = 6;
        return Buffer.concat([SIGNATURE, this.chunk("IHDR", header), this.chunk("IDAT", deflateSync(rows)), this.chunk("IEND", Buffer.alloc(0))]);
    }

    private chunk(type: string, body: Buffer): Buffer {
        const out: Buffer = Buffer.alloc(12 + body.length);
        out.writeUInt32BE(body.length, 0);
        out.write(type, 4, "latin1");
        body.copy(out, 8);
        out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
        return out;
    }

    private composite(from: number, end: number, width: number, height: number, nesting: number): BitmapPixels | undefined {
        // EbdtComponent: the glyph of the component and the position of its top left corner in the composite.
        if (nesting >= MAX_NESTING || from + 2 > end) {
            return undefined;
        }
        const count: number = this.data.readUInt16BE(from);
        const pixels: Buffer = Buffer.alloc(width * height * 4);
        for (let index: number = 0; index < count && from + 2 + (index + 1) * 4 <= end; index++) {
            const record: number = from + 2 + index * 4;
            const found: readonly [number, number, number, readonly [number, number, number, number] | undefined] | undefined = this.locate(this.data.readUInt16BE(record));
            if (found === undefined) {
                continue;
            }
            const part: BitmapPixels | undefined = this.decode(found[0], found[1], found[2], found[3], nesting + 1);
            if (part !== undefined) {
                this.place(pixels, width, height, part, this.data.readInt8(record + 2), this.data.readInt8(record + 3));
            }
        }
        return { width, height, pixels };
    }

    private place(target: Buffer, width: number, height: number, part: BitmapPixels, left: number, top: number): void {
        for (let y: number = 0; y < part.height; y++) {
            for (let x: number = 0; x < part.width; x++) {
                const column: number = left + x;
                const line: number = top + y;
                if (column < 0 || column >= width || line < 0 || line >= height) {
                    continue;
                }
                const source: number = (y * part.width + x) * 4;
                const alpha: number = part.pixels[source + 3] / 255;
                if (alpha === 0) {
                    continue;
                }
                const destination: number = (line * width + column) * 4;
                const below: number = target[destination + 3] / 255;
                const result: number = alpha + below * (1 - alpha);
                for (let channel: number = 0; channel < 3; channel++) {
                    target[destination + channel] = Math.round((part.pixels[source + channel] * alpha + target[destination + channel] * below * (1 - alpha)) / result);
                }
                target[destination + 3] = Math.round(result * 255);
            }
        }
    }

    private raster(from: number, end: number, width: number, height: number, padded: boolean): Buffer {
        // EBLC bitDepth 1: 1 bits are black and 0 bits white, so 2, 4 and 8 read as the coverage of black ink and white is
        // transparent; 32 is the pre-multiplied BGRA of CBDT.
        const pixels: Buffer = Buffer.alloc(width * height * 4);
        const depth: number = this.depth;
        const rowBits: number = padded ? Math.ceil(width * depth / 8) * 8 : width * depth;
        for (let y: number = 0; y < height; y++) {
            for (let x: number = 0; x < width; x++) {
                const bit: number = padded ? y * rowBits + x * depth : (y * width + x) * depth;
                const byte: number = from + (bit >> 3);
                const target: number = (y * width + x) * 4;
                if (depth === 32) {
                    if (byte + 4 > end) {
                        continue;
                    }
                    const alpha: number = this.data[byte + 3];
                    if (alpha === 0) {
                        continue;
                    }
                    pixels[target] = Math.min(255, Math.round(this.data[byte + 2] * 255 / alpha));
                    pixels[target + 1] = Math.min(255, Math.round(this.data[byte + 1] * 255 / alpha));
                    pixels[target + 2] = Math.min(255, Math.round(this.data[byte] * 255 / alpha));
                    pixels[target + 3] = alpha;
                } else if (byte < end) {
                    const levels: number = (1 << depth) - 1;
                    const value: number = (this.data[byte] >> (8 - depth - (bit & 7))) & levels;
                    pixels[target + 3] = Math.round(value * 255 / levels);
                }
            }
        }
        return pixels;
    }
}
