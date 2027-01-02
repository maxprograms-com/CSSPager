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

export class ColorFont {
    constructor(family = "Layers") {
        this.family = family;
    }

    words(...values) {
        const result = Buffer.alloc(values.length * 2);
        values.forEach((value, i) => result.writeUInt16BE(value & 0xffff, i * 2));
        return result;
    }

    longs(...values) {
        const result = Buffer.alloc(values.length * 4);
        values.forEach((value, i) => result.writeUInt32BE(value >>> 0, i * 4));
        return result;
    }

    rectangle(left, right) {
        return Buffer.concat([this.words(1, left, 0, right, 800, 3, 0), Buffer.from([1, 1, 1, 1]), this.words(left, right - left, 0, left - right),
            this.words(0, 0, 800, 0)]);
    }

    palettes() {
        // Palette 0 is red and green, palette 1 (dark) blue and black, palette 2 (light) yellow and gray.
        const colors = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [0, 0, 0], [255, 255, 0], [128, 128, 128]];
        const records = Buffer.from(colors.flatMap(([r, g, b]) => [b, g, r, 255]));
        const first = 30;
        return Buffer.concat([this.words(1, 2, 3, 6), this.longs(first), this.words(0, 2, 4), this.longs(first + records.length, 0, 0), records,
            this.longs(0, 2, 1)]);
    }

    names() {
        const entries = [[1, this.family], [2, "Regular"], [4, this.family], [6, this.family]];
        const strings = entries.map(([, text]) => Buffer.from(text, "utf16le").swap16());
        let offset = 0;
        const records = entries.map(([id], i) => {
            const record = this.words(3, 1, 0x409, id, strings[i].length, offset);
            offset += strings[i].length;
            return record;
        });
        return Buffer.concat([this.words(0, entries.length, 6 + 12 * entries.length), ...records, ...strings]);
    }

    metrics() {
        return Buffer.concat([this.words(4, 1000, 400, 5, 0), this.words(650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0), Buffer.alloc(10),
            this.longs(1, 0, 0, 0), Buffer.from("NONE"), this.words(0x40, 0x41, 0x41, 800, -200, 0, 800, 200), this.longs(1, 0),
            this.words(500, 700, 0, 32, 0)]);
    }

    build(rightEntry = 1) {
        // The only letter, A, is two color layers: the left half takes palette entry 0 and the right half entry 1, unless another is given.
        const glyphs = [Buffer.alloc(0), this.rectangle(100, 900), this.rectangle(100, 500), this.rectangle(500, 900)];
        const offsets = [0];
        for (const glyph of glyphs) {
            offsets.push(offsets[offsets.length - 1] + glyph.length);
        }
        const tables = {
            "COLR": Buffer.concat([this.words(0, 1), this.longs(14, 20), this.words(2), this.words(1, 0, 2), this.words(2, 0, 3, rightEntry)]),
            "CPAL": this.palettes(),
            "OS/2": this.metrics(),
            "cmap": Buffer.concat([this.words(0, 1, 3, 1), this.longs(12), this.words(4, 32, 0, 4, 4, 1, 0, 0x41, 0xffff, 0, 0x41, 0xffff, 1 - 0x41, 1, 0,
                0)]),
            "glyf": Buffer.concat(glyphs),
            "head": Buffer.concat([this.longs(0x00010000, 0x00010000, 0, 0x5f0f3cf5), this.words(3, 1000), Buffer.alloc(16),
                this.words(100, 0, 900, 800, 0, 8, 2, 0, 0)]),
            "hhea": Buffer.concat([this.longs(0x00010000), this.words(800, -200, 0, 1000, 100, 100, 900, 1, 0, 0, 0, 0, 0, 0, 0, 4)]),
            "hmtx": this.words(1000, 0, 1000, 100, 1000, 100, 1000, 500),
            "loca": this.words(...offsets.map((value) => value / 2)),
            "maxp": Buffer.concat([this.longs(0x00010000), this.words(4, 4, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)]),
            "name": this.names(),
            "post": this.longs(0x00030000, 0, 0, 0, 0, 0, 0, 0)
        };
        return this.assemble(tables);
    }

    assemble(tables) {
        const tags = Object.keys(tables).sort();
        const power = 1 << Math.floor(Math.log2(tags.length));
        const header = Buffer.concat([this.longs(0x00010000), this.words(tags.length, power * 16, Math.log2(power), (tags.length - power) * 16)]);
        const directory = [];
        const bodies = [];
        let offset = header.length + 16 * tags.length;
        for (const tag of tags) {
            const data = tables[tag];
            const padded = Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4)]);
            directory.push(Buffer.concat([Buffer.from(tag, "latin1"), this.longs(this.checksum(padded), offset, data.length)]));
            bodies.push(padded);
            offset += padded.length;
        }
        return Buffer.concat([header, ...directory, ...bodies]);
    }

    checksum(data) {
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) {
            sum = (sum + data.readUInt32BE(i)) >>> 0;
        }
        return sum;
    }
}
