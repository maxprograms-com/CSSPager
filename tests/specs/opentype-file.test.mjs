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

import assert from "node:assert/strict";
import { EmbeddedFont } from "../support/EmbeddedFont.mjs";
import { Expect } from "../support/Expect.mjs";
import { FontProbe } from "../support/FontProbe.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class FileCases {
    constructor() {
        this.font = new OpenTypeFont();
    }

    mapped(...records) {
        return new OpenTypeFont({ tables: { "cmap": this.font.encodings(...records) } });
    }

    trimmed(first, glyphs) {
        return this.font.words(6, 10 + 2 * glyphs.length, 0, first, glyphs.length, ...glyphs);
    }

    long24(value) {
        return Buffer.from([(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]);
    }

    variations(records) {
        // Each record is a selector, its default ranges and its own mappings.
        const { font } = this;
        const heads = [];
        const bodies = [];
        let offset = 10 + 11 * records.length;
        const place = (body) => {
            if (body === undefined) {
                return font.longs(0);
            }
            bodies.push(body);
            offset += body.length;
            return font.longs(offset - body.length);
        };
        for (const [selector, ranges, mappings] of records) {
            const usual = ranges === undefined ? undefined : Buffer.concat([font.longs(ranges.length), ...ranges.map(([start, more]) =>
                Buffer.concat([this.long24(start), Buffer.from([more])]))]);
            const own = mappings === undefined ? undefined : Buffer.concat([font.longs(mappings.length), ...mappings.map(([code, glyph]) =>
                Buffer.concat([this.long24(code), font.words(glyph)]))]);
            heads.push(this.long24(selector), place(usual), place(own));
        }
        return Buffer.concat([font.words(14), font.longs(offset, records.length), ...heads, ...bodies]);
    }

    component(flags, glyph, first, second, ...scales) {
        const wide = (flags & 1) !== 0;
        return Buffer.concat([this.font.words(flags, glyph), wide ? this.font.words(first, second) : Buffer.from([first & 0xff, second & 0xff]),
            this.font.words(...scales.map((value) => Math.round(value * 16384)))]);
    }

    composite(box, ...components) {
        return Buffer.concat([this.font.words(-1, ...box), ...components]);
    }

    outlines(runner, outlines, content, expected, message) {
        // The outline is right in the font program of the PDF and where CSSPager draws it by itself.
        const probe = new FontProbe();
        const font = new OpenTypeFont({ outlines });
        const document = probe.render(runner, font, content);
        const embedded = new EmbeddedFont(document, "Test").box(document.page().of("glyph")[0].code);
        Expect.box(embedded, { x: expected[0], y: expected[1], width: expected[2] - expected[0], height: expected[3] - expected[1] },
            message + " embedded", 1);
        const drawn = probe.ink(runner, font, content);
        Expect.box(drawn, { x: expected[0] / 10, y: 80 - expected[3] / 10, width: (expected[2] - expected[0]) / 10,
            height: (expected[3] - expected[1]) / 10 }, message + " drawn", 0.4);
    }

    kern(...subtables) {
        return new OpenTypeFont({
            tables: {
                "kern": Buffer.concat([this.font.words(0, subtables.length), ...subtables.map(([coverage, body]) =>
                    Buffer.concat([this.font.words(0, 6 + body.length, coverage), body]))])
            }
        });
    }

    pairs(...list) {
        const power = Math.floor(Math.log2(list.length));
        const range = 6 * 2 ** power;
        return this.font.words(list.length, range, power, 6 * list.length - range, ...list.flat());
    }

    collection(fonts) {
        // A version 2.0 header without a signature, and tables with the same content stored once.
        const { font } = this;
        const parsed = fonts.map((data) => Array.from({ length: data.readUInt16BE(4) }, (unused, i) => {
            const at = 12 + 16 * i;
            const start = data.readUInt32BE(at + 8);
            return { tag: data.subarray(at, at + 8), body: data.subarray(start, start + data.readUInt32BE(at + 12)) };
        }));
        const directories = [];
        let position = 12 + 4 * fonts.length + 12;
        const starts = parsed.map((tables) => {
            const start = position;
            position += 12 + 16 * tables.length;
            return start;
        });
        const stored = new Map();
        const bodies = [];
        parsed.forEach((tables, i) => {
            directories.push(fonts[i].subarray(0, 12));
            for (const table of tables) {
                const key = table.body.toString("base64");
                if (!stored.has(key)) {
                    stored.set(key, position);
                    const padded = Buffer.concat([table.body, Buffer.alloc((4 - (table.body.length % 4)) % 4)]);
                    bodies.push(padded);
                    position += padded.length;
                }
                directories.push(table.tag, font.longs(stored.get(key), table.body.length));
            }
        });
        return Buffer.concat([Buffer.from("ttcf"), font.words(2, 0), font.longs(fonts.length, ...starts, 0, 0, 0), ...directories, ...bodies]);
    }
}

const suite = new SpecSuite("opentype-file");
const cases = new FileCases();
const probe = new FontProbe();
const LETTERS = Array.from({ length: 12 }, (unused, i) => [0x41 + i, i + 1]);
// With the initial value of font-kerning, the kerning would be at the discretion of the program.
const KERNED = "font-kerning: normal";

suite.test("Font file", "tells the outlines from the content and not from the file name", (runner) => {
    for (const name of ["own.otf", "own.TTF", "own.otc", "own.dat"]) {
        assert.deepEqual(new FontProbe(name).indexes(runner, new OpenTypeFont(), "AB"), [1, 2], name);
    }
});

suite.test("Font file", "does not rely on searchRange, entrySelector and rangeShift", (runner) => {
    const data = Buffer.from(new OpenTypeFont({ tables: { "cmap": cases.font.encodings([3, 1, cases.font.segments(
        [[0x41, 0x4c, -0x40], [0xffff, 0xffff, 1]], [0, 0, 0])]) } }).build());
    data.fill(0, 6, 12);
    assert.deepEqual(probe.indexes(runner, data, "AL"), [1, 12]);
});

suite.test("Font file", "ignores a table it does not know and an unknown major version of an optional table", (runner) => {
    const font = cases.font;
    const garbage = Buffer.concat([font.words(9, 0), Buffer.alloc(40, 0xff)]);
    const tables = { "zzzz": Buffer.alloc(7, 1), "GSUB": garbage, "GPOS": garbage, "BASE": garbage, "HVAR": garbage };
    assert.deepEqual(probe.indexes(runner, new OpenTypeFont({ tables }), "ABC"), [1, 2, 3], "treated as missing");
});

suite.test("Font collections", "reads a version 2.0 header and tables shared by two fonts", (runner) => {
    const first = new OpenTypeFont();
    const second = new OpenTypeFont({ family: "Test2", characters: LETTERS.map(([code, glyph]) => [code, 13 - glyph]) });
    const data = cases.collection([first.build(), second.build()]);
    const own = new FontProbe("own.ttc");
    assert.deepEqual(own.indexes(runner, data, "AB", "", { fragment: "#Test" }), [1, 2]);
    assert.deepEqual(own.indexes(runner, data, "AB", "", { fragment: "#Test2" }), [12, 11]);
});

suite.test("cmap", "format 4 maps segments by delta, through the glyph array and modulo 65536", (runner) => {
    const font = cases.font;
    // A to C by delta, D to F through the array where 0 stays missing, G by a delta that wraps around.
    const subtable = font.words(4, 0, 0, 8, 8, 2, 0, 0x43, 0x46, 0x47, 0xffff, 0, 0x41, 0x44, 0x47, 0xffff, 1 - 0x41, 2, 65536 + 9 - 0x47, 1,
        0, 6, 0, 0, 3, 0, 5);
    subtable.writeUInt16BE(subtable.length, 2);
    assert.deepEqual(probe.indexes(runner, cases.mapped([3, 1, subtable]), "ABCDFG"), [1, 2, 3, 5, 7, 9]);
    const missing = probe.indexes(runner, cases.mapped([3, 1, subtable]), "E")[0];
    assert.match(String(missing), /Mono/, "0 in the array is the missing glyph, delta or not");
});

suite.test("cmap", "format 0 maps single bytes and format 6 a trimmed range", (runner) => {
    const font = cases.font;
    const bytes = Buffer.alloc(256);
    bytes[0x41] = 4;
    bytes[0x42] = 2;
    const single = Buffer.concat([font.words(0, 262, 0), bytes]);
    assert.deepEqual(probe.indexes(runner, cases.mapped([0, 3, single]), "AB"), [4, 2], "format 0");
    const found = probe.indexes(runner, cases.mapped([0, 3, cases.trimmed(0x42, [7, 8, 9])]), "BDA");
    assert.deepEqual(found.slice(0, 2), [7, 9], "format 6");
    assert.match(String(found[2]), /Mono/, "outside of the range");
});

suite.test("cmap", "formats 8, 10 and 12 map 32-bit codes", (runner) => {
    const font = cases.font;
    const mixed = Buffer.concat([font.words(8, 0), font.longs(16 + 8192 + 12, 0), Buffer.alloc(8192), font.longs(1, 0x41, 0x4c, 1)]);
    assert.deepEqual(probe.indexes(runner, cases.mapped([3, 10, mixed]), "AL"), [1, 12], "format 8");
    const trimmed = Buffer.concat([font.words(10, 0), font.longs(26, 0, 0x1f600, 3), font.words(4, 5, 6)]);
    assert.deepEqual(probe.indexes(runner, cases.mapped([0, 4, trimmed]), "\u{1F600}\u{1F602}", "font-variant-emoji: text"), [4, 6], "format 10");
    const segmented = font.format12([[0x41, 0x43, 1], [0x10400, 0x10402, 7]]);
    assert.deepEqual(probe.indexes(runner, cases.mapped([3, 10, segmented]), "AC\u{10400}\u{10402}"), [1, 3, 7, 9], "format 12");
    assert.deepEqual(probe.indexes(runner, cases.mapped([0, 4, segmented]), "\u{10401}"), [8], "Unicode platform");
});

suite.test("cmap", "format 13 maps whole ranges to one glyph", (runner) => {
    const subtable = cases.font.format12([[0x41, 0x44, 3], [0x45, 0x4c, 5]], 13);
    assert.deepEqual(probe.indexes(runner, cases.mapped([0, 6, subtable]), "ADEL"), [3, 3, 5, 5]);
});

suite.test("cmap", "prefers the subtable for 32-bit codes to the one for 16-bit codes", (runner) => {
    const small = cases.font.format4(LETTERS);
    const large = cases.font.format12([[0x41, 0x4a, 3]]);
    assert.deepEqual(probe.indexes(runner, cases.mapped([3, 1, small], [3, 10, large]), "AB"), [3, 4]);
});

suite.test("cmap", "format 14 gives the glyphs of variation sequences", (runner) => {
    const sequences = cases.variations([[0xfe00, undefined, [[0x41, 5], [0x5a, 6]]], [0xfe01, [[0x41, 2]], undefined],
        [0xe0100, undefined, [[0x42, 9]]]]);
    const font = cases.mapped([0, 5, sequences], [3, 1, cases.font.format4(LETTERS)]);
    assert.deepEqual(probe.indexes(runner, font, "A\uFE00"), [5], "its own glyph");
    assert.deepEqual(probe.indexes(runner, font, "A\uFE01"), [1], "a default sequence takes the glyph of the base");
    assert.deepEqual(probe.indexes(runner, font, "B\u{E0100}"), [9], "supplementary selector");
    assert.deepEqual(probe.indexes(runner, font, "Z\uFE00"), [6], "a base that has no glyph by itself");
    assert.deepEqual(probe.indexes(runner, font, "A\uFE02"), [1], "a sequence that is not listed");
});

suite.test("head", "scales by any units per em from 16 to 16384", (runner) => {
    for (const em of [16, 1000, 2048, 16384]) {
        const advances = [em / 2, em / 4, em / 2];
        const empty = Buffer.alloc(0);
        const font = new OpenTypeFont({ em, advances, count: 3, outlines: [empty, empty, empty], characters: [[0x41, 1], [0x42, 2]] });
        const glyphs = probe.glyphs(runner, font, "BA");
        Expect.near(glyphs[0].width, 50, em + " half an em");
        Expect.near(glyphs[1].width, 25, em + " a quarter of an em");
    }
});

suite.test("hmtx", "repeats the last advance for the glyphs after the long records", (runner) => {
    // Five long records: the glyphs from 4 on advance as glyph 4 does.
    const glyphs = probe.glyphs(runner, new OpenTypeFont({ measured: 5 }), "ADEL");
    assert.deepEqual(glyphs.map((glyph) => Math.round(glyph.width * 10)), [350, 500, 500, 500]);
});

suite.test("loca", "reads offsets in the short and in the long format", (runner) => {
    for (const longOffsets of [false, true]) {
        const font = new OpenTypeFont({ longOffsets });
        const document = probe.render(runner, font, "LA");
        const embedded = new EmbeddedFont(document, "Test");
        const [last, first] = document.page().of("glyph").map((glyph) => embedded.box(glyph.code));
        Expect.box(last, { x: 50, y: 0, width: 800, height: 800 }, "glyph 12", 1);
        Expect.box(first, { x: 50, y: 0, width: 250, height: 800 }, "glyph 1", 1);
    }
});

suite.test("glyf", "keeps a glyph without contours empty", (runner) => {
    const font = new OpenTypeFont({ outlines: { 2: Buffer.alloc(0) } });
    const document = probe.render(runner, font, "AB");
    const embedded = new EmbeddedFont(document, "Test");
    const glyphs = document.page().of("glyph");
    assert.equal(embedded.points(embedded.glyphOf(glyphs[1].code)).length, 0);
    Expect.near(glyphs[1].width, 40, "it still advances");
});

suite.test("glyf", "reads repeated flags, short vectors of both signs and unchanged coordinates", (runner) => {
    // A square from (100, 200) to (300, 500) written with every packing of the format.
    const packed = Buffer.concat([cases.font.words(1, 100, 200, 300, 500, 3, 0), Buffer.from([0x37, 0x33, 0x11, 0x23, 100, 200, 200, 200]),
        cases.font.words(300)]);
    cases.outlines(runner, { 1: packed }, "A", [100, 200, 300, 500], "packed");
    // A triangle, (0, 0), (200, 50) and (300, 300), whose only flag byte is used three times.
    const repeated = Buffer.concat([cases.font.words(1, 0, 0, 300, 300, 2, 0), Buffer.from([0x3f, 2, 0, 200, 100, 0, 50, 250])]);
    cases.outlines(runner, { 1: repeated }, "A", [0, 0, 300, 300], "repeated");
});

suite.test("glyf", "moves the components of a composite glyph by byte and word offsets", (runner) => {
    const both = cases.composite([50, 0, 900, 900], cases.component(0x23, 2, 0, 0), cases.component(0x02, 2, 100, 100));
    // Glyph 2 spans 50 to 350: the second copy is moved by 100 units both ways.
    cases.outlines(runner, { 1: both }, "A", [50, 0, 450, 900], "bytes");
    const words = cases.composite([-250, -300, 350, 800], cases.component(0x23, 2, 0, 0), cases.component(0x03, 2, -300, -300));
    cases.outlines(runner, { 1: words }, "A", [-250, -300, 350, 800], "words");
});

suite.test("glyf", "scales and transforms the components of a composite glyph", (runner) => {
    const scaled = cases.composite([25, 0, 175, 400], cases.component(0x0b, 2, 0, 0, 0.5));
    cases.outlines(runner, { 1: scaled }, "A", [25, 0, 175, 400], "one scale");
    const stretched = cases.composite([75, 0, 525, 400], cases.component(0x43, 2, 0, 0, 1.5, 0.5));
    cases.outlines(runner, { 1: stretched }, "A", [75, 0, 525, 400], "two scales");
    // x' = scale10 y and y' = scale01 x: a quarter turn gives -800 to 0 across and 50 to 350 up.
    const turned = cases.composite([0, 50, 800, 350], cases.component(0x83, 2, 800, 0, 0, 1, -1, 0));
    cases.outlines(runner, { 1: turned }, "A", [0, 50, 800, 350], "two by two");
});

suite.test("glyf", "scales the offset of a component only when the glyph asks for it", (runner) => {
    const make = (flags) => ({ 1: cases.composite([0, 0, 600, 600], cases.component(0x0b | flags, 2, 200, 100, 0.5)) });
    cases.outlines(runner, make(0), "A", [225, 100, 375, 500], "default");
    cases.outlines(runner, make(0x1000), "A", [225, 100, 375, 500], "UNSCALED_COMPONENT_OFFSET");
    cases.outlines(runner, make(0x0800), "A", [125, 50, 275, 450], "SCALED_COMPONENT_OFFSET");
    cases.outlines(runner, make(0x1800), "A", [225, 100, 375, 500], "both flags are invalid");
});

suite.test("glyf", "aligns a point of a component with a point of the glyph", (runner) => {
    // Point 0 of the rectangle is its lower left corner and point 2 the upper right one.
    const aligned = cases.composite([50, 0, 650, 1600], cases.component(0x23, 2, 0, 0), cases.component(0x00, 2, 2, 0));
    cases.outlines(runner, { 1: aligned }, "A", [50, 0, 650, 1600], "point 2 to point 0");
});

suite.test("glyf", "follows composite glyphs inside composite glyphs", (runner) => {
    const inner = cases.composite([150, 100, 450, 900], cases.component(0x03, 2, 100, 100));
    const outer = cases.composite([350, 0, 650, 800], cases.component(0x03, 3, 200, -100));
    cases.outlines(runner, { 1: outer, 3: inner }, "A", [350, 0, 650, 800], "nested");
});

suite.test("kern", "adds the values of its format 0 subtables", (runner) => {
    const one = cases.kern([0x01, cases.pairs([1, 1, -100], [1, 2, 50])]);
    Expect.near(probe.steps(runner, one, "AA", KERNED)[0], 25, "closer together");
    Expect.near(probe.steps(runner, one, "AB", KERNED)[0], 40, "moved apart");
    Expect.near(probe.steps(runner, one, "BA", KERNED)[0], 40, "the order of the pair counts");
    const two = cases.kern([0x01, cases.pairs([1, 1, -100])], [0x01, cases.pairs([1, 1, -50])]);
    Expect.near(probe.steps(runner, two, "AA", KERNED)[0], 20, "accumulated");
});

suite.test("kern", "replaces the accumulated value when the override bit is set", (runner) => {
    const font = cases.kern([0x01, cases.pairs([1, 1, -100])], [0x09, cases.pairs([1, 1, -50])]);
    Expect.near(probe.steps(runner, font, "AA", KERNED)[0], 30);
});

suite.test("kern", "limits the kerning with a subtable of minimum values", (runner) => {
    const font = cases.kern([0x01, cases.pairs([1, 1, -200])], [0x03, cases.pairs([1, 1, -50])]);
    Expect.near(probe.steps(runner, font, "AA", KERNED)[0], 30);
});

suite.test("kern", "reads classes in format 2", (runner) => {
    // Two classes on each side; class values are already multiplied by the size of a row and of a value.
    const body = cases.font.words(4, 14, 20, 26, 1, 1, 4, 1, 1, 2, 0, 0, 0, -100);
    const font = cases.kern([0x0201, body]);
    Expect.near(probe.steps(runner, font, "AA", KERNED)[0], 25, "both glyphs have a class");
    Expect.near(probe.steps(runner, font, "AB", KERNED)[0], 35, "class 0 does not kern");
});

suite.test("kern", "moves the text across the line in a cross-stream subtable", (runner) => {
    const font = cases.kern([0x05, cases.pairs([1, 1, 100], [1, 2, -32768])]);
    const glyphs = probe.glyphs(runner, font, "AAB", KERNED);
    Expect.near(glyphs[1].x - glyphs[0].x, 35, "nothing along the line");
    Expect.near(glyphs[0].y - glyphs[1].y, 10, "a positive value moves the text up");
    Expect.near(glyphs[2].y, glyphs[0].y, "0x8000 goes back to the baseline");
});

suite.test("kern", "uses vertical subtables in vertical text only", (runner) => {
    const font = cases.kern([0x00, cases.pairs([1, 1, -100])]);
    Expect.near(probe.steps(runner, font, "AA", KERNED)[0], 35, "horizontal text");
    const vertical = KERNED + "; writing-mode: vertical-rl; text-orientation: upright; height: 400px";
    const height = (item) => probe.ink(runner, item, "AA", vertical).height;
    Expect.near(height(new OpenTypeFont()) - height(font), 10, "vertical text", 0.5);
});
