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
import { FeatureFont } from "./FeatureFont.mjs";

export class TaggedFont extends FeatureFont {
    constructor(...tags) {
        super();
        this.tags = tags.slice().sort();
    }

    features() {
        // Every feature swaps A, 350 units wide, for a glyph 500 units wide.
        return this.tags.map((tag) => [tag, this.single(4)]);
    }
}

export class KernFont extends FeatureFont {
    assemble(tables) {
        // A format 0 kern table and no GPOS: the pair A A moves 100 units closer.
        tables["kern"] = this.words(0, 1, 0, 20, 1, 1, 6, 0, 0, 1, 1, -100);
        return super.assemble(tables);
    }
}

export class GlyphFont extends FeatureFont {
    constructor(...codes) {
        super();
        this.codes = codes.slice().sort((a, b) => a - b);
    }

    assemble(tables) {
        // One format 4 segment for each character, all of them leading to glyph 1.
        const starts = [...this.codes, 0xffff];
        const power = Math.floor(Math.log2(starts.length));
        const search = 2 * 2 ** power;
        const subtable = this.words(4, 16 + 8 * starts.length, 0, 2 * starts.length, search, power, 2 * starts.length - search, ...starts, 0,
            ...starts, ...this.codes.map((code) => 1 - code), 1, ...starts.map(() => 0));
        tables["cmap"] = Buffer.concat([this.words(0, 1, 3, 1), this.longs(12), subtable]);
        return super.assemble(tables);
    }
}

export class CodesFont extends FeatureFont {
    assemble(tables) {
        // The Macintosh subtable sends A to glyph 4; the Unicode one sends A and U+E000 to glyph 1.
        const legacy = Buffer.alloc(256);
        legacy[0x41] = 4;
        const macintosh = Buffer.concat([this.words(0, 262, 0), legacy]);
        const unicode = this.words(4, 40, 0, 6, 4, 1, 2, 0x41, 0xe000, 0xffff, 0, 0x41, 0xe000, 0xffff, 1 - 0x41, 0x2001, 1, 0, 0, 0);
        tables["cmap"] = Buffer.concat([this.words(0, 2, 1, 0), this.longs(20), this.words(3, 1), this.longs(20 + macintosh.length), macintosh,
            unicode]);
        return super.assemble(tables);
    }
}

export class OpticalFont extends FeatureFont {
    assemble(tables) {
        // One opsz axis from 10 to 90: at its maximum the advance of A grows by 500 units.
        tables["fvar"] = Buffer.concat([this.words(1, 0, 16, 2, 1, 20, 0, 8), Buffer.from("opsz", "latin1"),
            this.longs(10 << 16, 10 << 16, 90 << 16), this.words(0, 256)]);
        const serialized = Buffer.concat([Buffer.from([0, 0x47]), this.words(0, 500, 500, 0, 0, 500, 0, 0), Buffer.from([0x87])]);
        const data = Buffer.concat([this.words(1, 10, serialized.length, 0xa000, 0x4000), serialized, Buffer.alloc(1)]);
        const offsets = [];
        for (let glyph = 0; glyph <= this.count; glyph++) {
            offsets.push(glyph > 1 ? data.length : 0);
        }
        const start = 20 + 4 * offsets.length;
        tables["gvar"] = Buffer.concat([this.words(1, 0, 1, 0), this.longs(start), this.words(this.count, 1), this.longs(start),
            this.longs(...offsets), data]);
        return super.assemble(tables);
    }
}

export class ForegroundFont extends ColorFont {
    assemble(tables) {
        // The left layer takes entry 0xFFFF, the foreground color, and the right one entry 1.
        tables["COLR"] = Buffer.concat([this.words(0, 1), this.longs(14, 20), this.words(2), this.words(1, 0, 2), this.words(2, 0xffff, 3, 1)]);
        return super.assemble(tables);
    }
}

export class PlainPaletteFont extends ColorFont {
    palettes() {
        // A version 0 CPAL table has no palette types, so no palette is marked light or dark.
        const marked = super.palettes();
        return Buffer.concat([this.words(0, 2, 3, 6), this.longs(18), this.words(0, 2, 4), marked.subarray(30, 54)]);
    }
}
