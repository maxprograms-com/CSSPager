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

import { ColorFont } from "./ColorFont.mjs";

export class OpenTypeFont extends ColorFont {
    constructor(options = {}) {
        super(options.family ?? "Test");
        this.options = options;
        this.count = options.count ?? 13;
        this.em = options.em ?? 1000;
    }

    advance(glyph) {
        // A distinct advance for each glyph tells which one was drawn, even after subsetting.
        return this.options.advances?.[glyph] ?? 300 + 50 * glyph;
    }

    outline(glyph) {
        const own = this.options.outlines?.[glyph];
        if (own !== undefined) {
            return own.length % 2 === 0 ? own : Buffer.concat([own, Buffer.alloc(1)]);
        }
        return glyph === 0 ? Buffer.alloc(0) : this.rectangle(50, Math.max(100, this.advance(glyph) - 50));
    }

    characters() {
        // The letters A to L are the glyphs 1 to 12, unless the test asks for others.
        return this.options.characters ?? Array.from({ length: Math.min(26, this.count - 1) }, (unused, i) => [0x41 + i, i + 1]);
    }

    format4(entries) {
        const list = [...entries].sort((a, b) => a[0] - b[0]);
        return this.segments([...list.map(([code, glyph]) => [code, code, glyph - code]), [0xffff, 0xffff, 1]]);
    }

    segments(list, search) {
        const power = Math.floor(Math.log2(list.length));
        const range = 2 * 2 ** power;
        return this.words(4, 16 + 8 * list.length, 0, 2 * list.length, ...(search ?? [range, power, 2 * list.length - range]),
            ...list.map((item) => item[1]), 0, ...list.map((item) => item[0]), ...list.map((item) => item[2]), ...list.map(() => 0));
    }

    format12(groups, format = 12) {
        return Buffer.concat([this.words(format, 0), this.longs(16 + 12 * groups.length, 0, groups.length, ...groups.flat())]);
    }

    encodings(...records) {
        let offset = 4 + 8 * records.length;
        const heads = [];
        for (const [platform, encoding, subtable] of records) {
            heads.push(this.words(platform, encoding), this.longs(offset));
            offset += subtable.length;
        }
        return Buffer.concat([this.words(0, records.length), ...heads, ...records.map((record) => record[2])]);
    }

    cmap() {
        const list = this.characters();
        if (list.every(([code]) => code < 0x10000)) {
            return this.encodings([3, 1, this.format4(list)]);
        }
        const groups = [...list].sort((a, b) => a[0] - b[0]).map(([code, glyph]) => [code, code, glyph]);
        return this.encodings([3, 10, this.format12(groups)]);
    }

    scaled(...values) {
        // The usual metrics are thousandths of an em, so that the baseline does not depend on the units of the font.
        return values.map((value) => Math.round((value * this.em) / 1000));
    }

    os2() {
        const [x, cap] = this.scaled(500, 700);
        const own = { version: 4, weight: 400, width: 5, type: 0, selection: 0x40, typo: this.scaled(800, -200, 0), win: this.scaled(800, 200), x, cap,
            strike: this.scaled(50, 300), sub: this.scaled(600, 75), sup: this.scaled(600, 350), ...this.options.os2 };
        const parts = [
            this.words(own.version, 500, own.weight, own.width, own.type, own.sub[0], own.sub[0], 0, own.sub[1], own.sup[0], own.sup[0], 0,
                own.sup[1], ...own.strike, 0),
            Buffer.alloc(10), this.longs(1, 0, 0, 0), Buffer.from("NONE"), this.words(own.selection, 0x41, 0x4c)
        ];
        if (own.short === true) {
            return Buffer.concat(parts);
        }
        parts.push(this.words(...own.typo, ...own.win));
        if (own.version > 0) {
            parts.push(this.longs(1, 0));
        }
        if (own.version > 1 || own.extra === true) {
            parts.push(this.words(own.x, own.cap, 0, 32, 1));
        }
        return Buffer.concat(parts);
    }

    build() {
        const outlines = Array.from({ length: this.count }, (unused, i) => this.outline(i));
        const offsets = [0];
        for (const outline of outlines) {
            offsets.push(offsets[offsets.length - 1] + outline.length);
        }
        const long = this.options.longOffsets === true;
        const [ascender, descender, gap] = this.options.hhea ?? this.scaled(800, -200, 0);
        const measured = this.options.measured ?? this.count;
        const metrics = Array.from({ length: this.count }, (unused, i) => {
            const bearing = outlines[i].length === 0 ? 0 : outlines[i].readInt16BE(2);
            return i < measured ? [this.advance(i), bearing] : [bearing];
        });
        const [position, thickness] = this.options.underline ?? this.scaled(-100, 50);
        // Counterclockwise degrees, in 16.16 fixed point.
        const slant = Math.round((this.options.italicAngle ?? 0) * 65536);
        const tables = {
            "OS/2": this.os2(),
            "cmap": this.cmap(),
            "glyf": Buffer.concat(outlines),
            "head": Buffer.concat([this.longs(0x00010000, 0x00010000, 0, 0x5f0f3cf5), this.words(3, this.em), Buffer.alloc(16),
                this.words(0, 0, 1000, 800, 0, 8, 2, long ? 1 : 0, 0)]),
            "hhea": Buffer.concat([this.longs(0x00010000), this.words(ascender, descender, gap, 1000, 0, 0, 1000, 1, 0, 0, 0, 0, 0, 0, 0, measured)]),
            "hmtx": this.words(...metrics.flat()),
            "loca": long ? this.longs(...offsets) : this.words(...offsets.map((value) => value / 2)),
            "maxp": Buffer.concat([this.longs(0x00010000), this.words(this.count, 64, 8, 64, 8, 1, 0, 0, 0, 0, 0, 0, 8, 4)]),
            "name": this.names(),
            "post": Buffer.concat([this.longs(0x00030000, slant), this.words(position, thickness), this.longs(0, 0, 0, 0, 0)])
        };
        for (const [tag, table] of Object.entries(this.options.tables ?? {})) {
            if (table === undefined) {
                delete tables[tag];
            } else {
                tables[tag] = table;
            }
        }
        return this.assemble(tables);
    }
}
