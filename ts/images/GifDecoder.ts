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

import type { GifGrid, GifScreen } from "./GifText.js";
import { GifText } from "./GifText.js";
import type { ImageSamples } from "./ImageFormats.js";

export interface GifPicture {
    image: ImageSamples;
    version: string;
    profile?: Buffer;
}

interface GifControl {
    disposal: number;
    waits: boolean;
    transparent?: number;
}

interface GifDisposal {
    method: number;
    left: number;
    top: number;
    width: number;
    height: number;
    pixels?: Buffer;
    alpha?: Buffer;
}

interface GifStream {
    screen: GifScreen;
    global?: Buffer;
    background?: Buffer;
    backgroundAlpha: number;
    control?: GifControl;
    disposal?: GifDisposal;
    drawn: boolean;
    complete: boolean;
}

const HEADER_LENGTH: number = 13;
const DESCRIPTOR_LENGTH: number = 9;
const TRAILER: number = 0x3B;
const IMAGE_SEPARATOR: number = 0x2C;
const EXTENSION: number = 0x21;
const PLAIN_TEXT: number = 0x01;
const GRAPHIC_CONTROL: number = 0xF9;
const APPLICATION: number = 0xFF;
const LAST_RENDERING_LABEL: number = 0x7F;
const RESTORE_BACKGROUND: number = 2;
const RESTORE_PREVIOUS: number = 3;
const CODE_LIMIT: number = 4096;
const WIDEST_CODE: number = 12;
const PASSES: ReadonlyArray<readonly [number, number]> = [[0, 8], [4, 8], [2, 4], [1, 2]];
const PROFILE_APPLICATION: string = "ICCRGBG1012";

export class GifDecoder {

    private static readonly OWN_TABLE: Buffer = Buffer.from(Array.from({ length: 768 }, (_: unknown, at: number): number => {
        const entry: number = Math.floor(at / 3);
        return entry === 0 ? 0 : (entry === 1 ? 255 : entry);
    }));

    private data: Buffer = Buffer.alloc(0);
    private position: number = 0;

    decode(data: Buffer): GifPicture {
        if (data.length < HEADER_LENGTH) {
            throw new Error("The GIF image ends before its logical screen descriptor");
        }
        this.data = data;
        this.position = HEADER_LENGTH;
        const stream: GifStream = this.open();
        let profile: Buffer | undefined;
        let ended: boolean = false;
        // The whole stream is read, since the profile of the image can follow the graphics that the picture is made of.
        while (!ended && this.position < data.length) {
            const introducer: number = data[this.position++];
            if (introducer === TRAILER) {
                ended = true;
            } else if (introducer === EXTENSION) {
                const label: number = data[this.position++];
                const blocks: Array<Buffer> = this.subBlocks();
                // ICC.1:2010 B.5: an application extension with this identifier and code carries the profile of the image.
                if (label === APPLICATION && blocks[0]?.toString("latin1") === PROFILE_APPLICATION) {
                    profile = Buffer.concat(blocks.slice(1));
                } else {
                    this.extension(stream, label, blocks);
                }
            } else if (introducer === IMAGE_SEPARATOR && this.position + DESCRIPTOR_LENGTH <= data.length) {
                this.image(stream);
            } else if (stream.complete) {
                break;
            } else {
                throw new Error("The GIF image has an unknown or incomplete block");
            }
        }
        if (!ended && !stream.drawn) {
            throw new Error("The GIF image ends before its first graphic");
        }
        const picture: GifPicture = { image: this.finished(stream), version: data.toString("latin1", 3, 6) };
        if (profile !== undefined) {
            picture.profile = profile;
        }
        this.data = Buffer.alloc(0);
        return picture;
    }

    private open(): GifStream {
        const width: number = this.data.readUInt16LE(6);
        const height: number = this.data.readUInt16LE(8);
        const packed: number = this.data[10];
        if (width === 0 || height === 0) {
            throw new Error("The logical screen of the GIF image is empty");
        }
        const stream: GifStream = {
            screen: { width, height, pixels: Buffer.alloc(width * height * 3), alpha: Buffer.alloc(width * height), covered: new Uint8Array(width * height) },
            backgroundAlpha: 255,
            drawn: false,
            complete: false
        };
        if ((packed & 0x80) !== 0) {
            stream.global = this.colorTable(packed);
            // GIF89a §18: the background color index has a meaning only with a global color table.
            const index: number = this.data[11];
            if (index * 3 < stream.global.length) {
                stream.background = stream.global.subarray(index * 3, index * 3 + 3);
            }
        }
        return stream;
    }

    private colorTable(packed: number): Buffer {
        const length: number = 3 * (2 << (packed & 7));
        if (this.position + length > this.data.length) {
            throw new Error("The GIF image ends inside a color table");
        }
        this.position += length;
        return this.data.subarray(this.position - length, this.position);
    }

    private subBlocks(): Array<Buffer> {
        const blocks: Array<Buffer> = [];
        while (this.position < this.data.length) {
            const length: number = this.data[this.position++];
            if (length === 0) {
                break;
            }
            blocks.push(this.data.subarray(this.position, this.position + length));
            this.position += length;
        }
        return blocks;
    }

    private extension(stream: GifStream, label: number, blocks: ReadonlyArray<Buffer>): void {
        const first: Buffer | undefined = blocks[0];
        if (label === GRAPHIC_CONTROL && first !== undefined && first.length >= 4) {
            // GIF89a §23: a delay and the user input flag both halt the processing, and on paper it halts there for good.
            const control: GifControl = { disposal: (first[0] >> 2) & 7, waits: (first[0] & 2) !== 0 || first.readUInt16LE(1) > 0 };
            if ((first[0] & 1) !== 0) {
                control.transparent = first[3];
            }
            stream.control = control;
        } else if (label <= LAST_RENDERING_LABEL) {
            // GIF89a §12: a graphic-rendering block ends the scope of the control blocks before it, processed or not.
            if (label === PLAIN_TEXT && !stream.complete && first !== undefined && first.length >= 12) {
                this.text(stream, first, Buffer.concat(blocks.slice(1)));
            }
            delete stream.control;
        }
    }

    private text(stream: GifStream, header: Buffer, text: Buffer): void {
        const cellWidth: number = header[8];
        const cellHeight: number = header[9];
        // GIF89a §25: fractional cells are discarded.
        const columns: number = cellWidth === 0 ? 0 : Math.floor(header.readUInt16LE(4) / cellWidth);
        const rows: number = cellHeight === 0 ? 0 : Math.floor(header.readUInt16LE(6) / cellHeight);
        const left: number = header.readUInt16LE(0);
        const top: number = header.readUInt16LE(2);
        this.dispose(stream);
        const across: number = Math.max(0, Math.min(columns * cellWidth, stream.screen.width - left));
        // A grid wholly outside the screen has no area, whose rows would otherwise start past the end of the screen.
        const down: number = across === 0 ? 0 : Math.max(0, Math.min(rows * cellHeight, stream.screen.height - top));
        this.schedule(stream, left, top, across, down);
        // GIF89a §11: with no color table the decoder uses one of its own, with black and white as its first two entries.
        const table: Buffer = stream.global ?? GifDecoder.OWN_TABLE;
        const grid: GifGrid = { left, top, columns, rows, cellWidth, cellHeight };
        const foreground: Buffer | undefined = this.textColor(table, header[10], stream.control?.transparent);
        if (foreground !== undefined) {
            grid.foreground = foreground;
        }
        const background: Buffer | undefined = this.textColor(table, header[11], stream.control?.transparent);
        if (background !== undefined) {
            grid.background = background;
        }
        new GifText().draw(stream.screen, grid, text);
        this.rendered(stream);
    }

    private textColor(table: Buffer, index: number, transparent: number | undefined): Buffer | undefined {
        // GIF89a §23: the transparent index modifies nothing, so it gives no color to draw with.
        if (index === transparent) {
            return undefined;
        }
        if (index * 3 >= table.length) {
            throw new Error("A plain text extension of the GIF image uses the color " + index + " of a table of " + table.length / 3);
        }
        return table.subarray(index * 3, index * 3 + 3);
    }

    private image(stream: GifStream): void {
        const left: number = this.data.readUInt16LE(this.position);
        const top: number = this.data.readUInt16LE(this.position + 2);
        const width: number = this.data.readUInt16LE(this.position + 4);
        const height: number = this.data.readUInt16LE(this.position + 6);
        const packed: number = this.data[this.position + 8];
        this.position += DESCRIPTOR_LENGTH;
        const local: Buffer | undefined = (packed & 0x80) === 0 ? undefined : this.colorTable(packed);
        const minimum: number = this.data[this.position++];
        const blocks: Array<Buffer> = this.subBlocks();
        if (stream.complete) {
            return;
        }
        const screen: GifScreen = stream.screen;
        // GIF89a §20: "Each image must fit within the boundaries of the Logical Screen".
        if (left + width > screen.width || top + height > screen.height) {
            throw new Error("An image of the GIF image does not fit in its logical screen");
        }
        this.dispose(stream);
        this.schedule(stream, left, top, width, height);
        const indexes: Buffer = this.decompress(Buffer.concat(blocks), minimum, width * height);
        const table: Buffer = local ?? stream.global ?? GifDecoder.OWN_TABLE;
        const transparent: number = stream.control?.transparent ?? -1;
        const interlaced: boolean = (packed & 0x40) !== 0;
        let source: number = 0;
        // GIF89a Appendix E: each of the four passes of an interlaced image has its first row and its step.
        for (const [first, step] of interlaced ? PASSES : [[0, 1] as const]) {
            for (let row: number = first; row < height; row += step) {
                let target: number = (top + row) * screen.width + left;
                for (let column: number = 0; column < width; column++, target++) {
                    const index: number = indexes[source++];
                    screen.covered[target] = 1;
                    // GIF89a §23: a transparent pixel is not modified; one that nothing painted takes the color all the same, so
                    // that smoothing the image does not darken its edges.
                    if (index === transparent && screen.alpha[target] !== 0) {
                        continue;
                    }
                    if (index * 3 >= table.length) {
                        if (index === transparent) {
                            continue;
                        }
                        throw new Error("A pixel of the GIF image uses the color " + index + " of a table of " + table.length / 3);
                    }
                    screen.pixels[target * 3] = table[index * 3];
                    screen.pixels[target * 3 + 1] = table[index * 3 + 1];
                    screen.pixels[target * 3 + 2] = table[index * 3 + 2];
                    if (index !== transparent) {
                        screen.alpha[target] = 255;
                    }
                }
            }
        }
        this.rendered(stream);
    }

    private schedule(stream: GifStream, left: number, top: number, width: number, height: number): void {
        // GIF89a §23: the disposal method of a graphic, with what Restore To Previous brings back, taken before it is rendered.
        const method: number = stream.control?.disposal ?? 0;
        const disposal: GifDisposal = { method, left, top, width, height };
        // GIF89a §18 and §23: a background of the color that the first graphic declares transparent is transparent too.
        if (!stream.drawn && stream.control?.transparent === this.data[11]) {
            stream.backgroundAlpha = 0;
        }
        if (method === RESTORE_PREVIOUS) {
            const screen: GifScreen = stream.screen;
            const pixels: Buffer = Buffer.alloc(width * height * 3);
            const alpha: Buffer = Buffer.alloc(width * height);
            for (let row: number = 0; row < height; row++) {
                const from: number = (top + row) * screen.width + left;
                screen.pixels.copy(pixels, row * width * 3, from * 3, (from + width) * 3);
                screen.alpha.copy(alpha, row * width, from, from + width);
            }
            disposal.pixels = pixels;
            disposal.alpha = alpha;
        }
        stream.disposal = disposal;
    }

    private rendered(stream: GifStream): void {
        stream.drawn = true;
        stream.complete = stream.control?.waits === true;
        delete stream.control;
    }

    private dispose(stream: GifStream): void {
        // A graphic is disposed of only when another follows it, so the last one of the picture stays as it was rendered.
        const disposal: GifDisposal | undefined = stream.disposal;
        if (disposal === undefined) {
            return;
        }
        delete stream.disposal;
        const screen: GifScreen = stream.screen;
        const width: number = disposal.width;
        for (let row: number = 0; row < disposal.height; row++) {
            const to: number = (disposal.top + row) * screen.width + disposal.left;
            if (disposal.method === RESTORE_BACKGROUND) {
                for (let column: number = 0; column < width; column++) {
                    stream.background?.copy(screen.pixels, (to + column) * 3);
                }
                screen.alpha.fill(stream.background === undefined ? 0 : stream.backgroundAlpha, to, to + width);
            } else if (disposal.pixels !== undefined && disposal.alpha !== undefined) {
                disposal.pixels.copy(screen.pixels, to * 3, row * width * 3, (row + 1) * width * 3);
                disposal.alpha.copy(screen.alpha, to, row * width, (row + 1) * width);
            }
        }
    }

    private finished(stream: GifStream): ImageSamples {
        // GIF89a §18: the background color is that of the pixels of the screen that no graphic covers.
        const screen: GifScreen = stream.screen;
        const count: number = screen.width * screen.height;
        let opaque: boolean = true;
        for (let at: number = 0; at < count; at++) {
            if (screen.covered[at] === 0 && stream.background !== undefined) {
                stream.background.copy(screen.pixels, at * 3);
                screen.alpha[at] = stream.backgroundAlpha;
            }
            opaque = opaque && screen.alpha[at] === 255;
        }
        const image: ImageSamples = { width: screen.width, height: screen.height, channels: 3, bits: 8, pixels: screen.pixels };
        if (!opaque) {
            image.alpha = screen.alpha;
        }
        return image;
    }

    private decompress(data: Buffer, minimum: number, count: number): Buffer {
        // GIF89a Appendix F: codes of variable length, packed from the low bits of each byte; a clear code restarts the table,
        // and a full table stays as it is until one comes.
        if (minimum < 2 || minimum > 8) {
            throw new Error("The GIF image has the LZW minimum code size " + minimum);
        }
        const clear: number = 1 << minimum;
        const end: number = clear + 1;
        const prefix: Uint16Array = new Uint16Array(CODE_LIMIT);
        const lengths: Uint16Array = new Uint16Array(CODE_LIMIT);
        const last: Uint8Array = new Uint8Array(CODE_LIMIT);
        const first: Uint8Array = new Uint8Array(CODE_LIMIT);
        for (let code: number = 0; code < clear; code++) {
            lengths[code] = 1;
            last[code] = code;
            first[code] = code;
        }
        const output: Buffer = Buffer.alloc(count);
        let size: number = minimum + 1;
        let next: number = end + 1;
        let previous: number = -1;
        let held: number = 0;
        let bits: number = 0;
        let position: number = 0;
        let written: number = 0;
        while (written < count) {
            while (bits < size && position < data.length) {
                held |= data[position++] << bits;
                bits += 8;
            }
            if (bits < size) {
                break;
            }
            const code: number = held & ((1 << size) - 1);
            held >>>= size;
            bits -= size;
            if (code === clear) {
                size = minimum + 1;
                next = end + 1;
                previous = -1;
                continue;
            }
            if (code === end) {
                break;
            }
            if (code > next || (code === next && previous < 0)) {
                throw new Error("The image data of the GIF image has a code that is not in its table");
            }
            if (previous >= 0 && next < CODE_LIMIT) {
                prefix[next] = previous;
                last[next] = first[code === next ? previous : code];
                first[next] = first[previous];
                lengths[next] = lengths[previous] + 1;
                next++;
                if (next === 1 << size && size < WIDEST_CODE) {
                    size++;
                }
            }
            const stop: number = written + lengths[code];
            let link: number = code;
            for (let at: number = stop - 1; at >= written; at--) {
                if (at < count) {
                    output[at] = last[link];
                }
                link = prefix[link];
            }
            written = stop;
            previous = code;
        }
        if (written < count) {
            throw new Error("The image data of the GIF image ends before its last pixel");
        }
        return output;
    }
}
