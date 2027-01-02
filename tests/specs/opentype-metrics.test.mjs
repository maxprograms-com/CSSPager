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
import { join } from "node:path";
import { EmbeddedFont } from "../support/EmbeddedFont.mjs";
import { Expect } from "../support/Expect.mjs";
import { FontProbe } from "../support/FontProbe.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class MetricCases {
    constructor() {
        this.font = new OpenTypeFont();
    }

    lines(runner, options, css = "line-height: normal; white-space: pre") {
        const glyphs = probe.glyphs(runner, new OpenTypeFont(options), "A\nA", css);
        return { first: glyphs[0].y, distance: glyphs[1].y - glyphs[0].y };
    }

    embedded(runner, options) {
        const document = probe.render(runner, new OpenTypeFont(options), "A");
        return EmbeddedFont.descriptors(document).some((entry) => entry.base === "Test"
            && ["FontFile", "FontFile2", "FontFile3"].some((key) => entry.descriptor.has(key)));
    }

    vertical(options, tables = {}) {
        // Advance height of 700 units and top side bearing of 50 for every glyph, unless the test gives others.
        const font = this.font;
        const header = Buffer.concat([font.longs(0x00011000), font.words(500, -500, options.gap ?? 0, 1000, 0, 0, 1000, 0, 1, 0, 0, 0, 0, 0, 0,
            options.long ?? 1)]);
        const metrics = font.words(...(options.metrics ?? [700, 50, ...Array.from({ length: 12 }, () => 50)]));
        return new OpenTypeFont({ tables: { "vhea": header, "vmtx": metrics, ...tables } });
    }

    names(version, records, tags = []) {
        // Each record is platform, encoding, language, name identifier and the bytes of the string.
        const strings = [...records.map((record) => record[4]), ...tags];
        let offset = 0;
        const places = strings.map((string) => {
            offset += string.length;
            return [string.length, offset - string.length];
        });
        const font = this.font;
        const size = 6 + 12 * records.length + (version === 1 ? 2 + 4 * tags.length : 0);
        return Buffer.concat([font.words(version, records.length, size),
            ...records.map((record, i) => font.words(...record.slice(0, 4), ...places[i])),
            ...(version === 1 ? [font.words(tags.length, ...places.slice(records.length).flat())] : []), ...strings]);
    }

    wide(text) {
        return Buffer.from(text, "utf16le").swap16();
    }

    folder(runner, fonts, css) {
        // Fonts of the fonts folder are chosen by the names and the style that they store.
        const files = Object.fromEntries(fonts.map((data, i) => ["fonts/font" + i + ".ttf", data]));
        return runner.render({
            xml: "<r><a>A</a></r>", files, args: ["-f", join(runner.folder, String(runner.number + 1), "fonts")],
            css: "a { display: block; font-size: 100px; " + css + " }"
        }).page().of("glyph")[0];
    }
}

const suite = new SpecSuite("opentype-metrics");
const cases = new MetricCases();
const probe = new FontProbe();
const UPRIGHT = "writing-mode: vertical-rl; text-orientation: upright; height: 400px";

suite.test("OS/2 fsSelection", "takes the default line spacing from the typographic metrics with USE_TYPO_METRICS", (runner) => {
    const found = cases.lines(runner, { os2: { selection: 0xc0, typo: [900, -300, 200], win: [600, 100] }, hhea: [700, -100, 0] });
    Expect.near(found.distance, 140, "ascender - descender + line gap");
});

suite.test("OS/2 fsSelection", "ignores USE_TYPO_METRICS before version 4", (runner) => {
    const make = (selection) => cases.lines(runner, { os2: { version: 3, selection, typo: [900, -300, 200], win: [600, 100] }, hhea: [700, -100, 0] });
    Expect.near(make(0xc0).distance, make(0x40).distance, "bit 7 has no meaning in version 3");
});

suite.test("OS/2 versions", "reads the versions 0 to 5 and a version 0 table that stops at usLastCharIndex", (runner) => {
    for (const version of [0, 1, 2, 3, 4, 5]) {
        assert.deepEqual(probe.indexes(runner, new OpenTypeFont({ os2: { version } }), "AB"), [1, 2], "version " + version);
    }
    const short = cases.lines(runner, { os2: { version: 0, short: true }, hhea: [700, -300, 100] });
    Expect.near(short.distance, 110, "the metrics of hhea are what is left");
});

suite.test("OS/2 sxHeight, sCapHeight", "are read from version 2 on and ignored as extra data before", (runner) => {
    const height = (os2, unit) => probe.render(runner, new OpenTypeFont({ os2 }), "", "height: 1" + unit + "; background: red").page()
        .box("#ff0000").height;
    Expect.near(height({ version: 2, x: 300, cap: 600 }, "ex"), 30, "sxHeight");
    Expect.near(height({ version: 2, x: 300, cap: 600 }, "cap"), 60, "sCapHeight");
    for (const unit of ["ex", "cap"]) {
        Expect.near(height({ version: 1, extra: true, x: 110, cap: 120 }, unit), height({ version: 1 }, unit), "version 1 " + unit);
    }
});

suite.test("OS/2 yStrikeoutSize, yStrikeoutPosition", "place the top of the strikeout line and give its thickness", (runner) => {
    const font = new OpenTypeFont({ os2: { strike: [60, 320] }, underline: [-100, 40] });
    const line = (thickness) => probe.render(runner, font, "A", "text-decoration: line-through red; text-decoration-thickness: " + thickness).page()
        .ink("#ff0000");
    // CSS Text Decoration 4 (2.4): from-font is the width of the underline for every line; auto should use what the font has for each.
    Expect.box(line("from-font"), { y: 48, height: 4 }, "80px - 32px, with the thickness of the underline");
    Expect.box(line("auto"), { y: 48, height: 6 }, "80px - 32px, with the thickness of the strikeout");
});

suite.test("post underlinePosition, underlineThickness", "place the top of the underline and give its thickness", (runner) => {
    const page = probe.render(runner, new OpenTypeFont({ underline: [-120, 40] }), "A", "text-decoration: underline red;"
        + " text-decoration-thickness: from-font; text-underline-position: from-font; text-decoration-skip-ink: none").page();
    Expect.box(page.ink("#ff0000"), { y: 92, height: 4 }, "80px + 12px");
});

suite.test("OS/2 ySubscript, ySuperscript", "give the size and the offset of synthesized forms", (runner) => {
    const font = new OpenTypeFont({ os2: { sub: [500, 120], sup: [400, 450] } });
    const face = "subscript-size-override: from-font; subscript-position-override: from-font; superscript-size-override: from-font;"
        + " superscript-position-override: from-font";
    for (const [value, size, shift] of [["sub", 50, 12], ["super", 40, -45]]) {
        const [base, own] = probe.glyphs(runner, font, "A<b>A</b>", "", { markup: true, face, extra: "b { font-variant-position: " + value + " }" });
        Expect.near(own.size, size, value + " size");
        Expect.near(own.y - base.y, shift, value + " offset, positive below for sub and above for super");
    }
});

suite.test("OS/2 usWeightClass, usWidthClass, fsSelection", "describe a face that has no descriptors", (runner) => {
    const chosen = (first, second, css) => {
        // A slanted font has its angle in the post table, whichever of the two flags it sets.
        const build = (family, os2) => new OpenTypeFont({ family, os2, italicAngle: ((os2.selection ?? 0) & 0x201) === 0 ? 0 : -14 }).build();
        const files = { "one.ttf": build("One", first), "two.ttf": build("Two", second) };
        return runner.render({
            xml: "<r><a>A</a></r>", files,
            css: "@font-face { font-family: F; src: url(one.ttf) } @font-face { font-family: F; src: url(two.ttf) }"
                + " a { display: block; font-family: F; font-synthesis: none; " + css + " }"
        }).page().of("glyph")[0].font;
    };
    assert.match(chosen({ weight: 400 }, { weight: 700, selection: 0x20 }, "font-weight: bold"), /Two/, "weight class");
    assert.match(chosen({ weight: 700, selection: 0x20 }, { weight: 400 }, "font-weight: 400"), /Two/, "weight class");
    for (const [value, percentage] of [[1, 50], [2, 62.5], [3, 75], [4, 87.5], [6, 112.5], [7, 125], [8, 150], [9, 200]]) {
        assert.match(chosen({ width: 5 }, { width: value }, "font-width: " + percentage + "%"), /Two/, "width class " + value);
    }
    assert.match(chosen({}, { selection: 0x01 }, "font-style: italic"), /Two/, "ITALIC");
    assert.match(chosen({ selection: 0x01 }, { selection: 0x200 }, "font-style: oblique"), /Two/, "OBLIQUE");
});

suite.test("OS/2 fsType", "does not embed a font whose license forbids it", (runner) => {
    assert.equal(cases.embedded(runner, { os2: { type: 2 } }), false, "restricted license");
    assert.equal(cases.embedded(runner, { os2: { type: 0x200 } }), false, "only bitmaps may be embedded, and there are none");
    for (const type of [0, 4, 8]) {
        assert.equal(cases.embedded(runner, { os2: { type } }), true, "type " + type);
    }
});

suite.test("OS/2 fsType", "ignores bits 4 to 15 in versions 0 and 1", (runner) => {
    for (const version of [0, 1]) {
        assert.equal(cases.embedded(runner, { os2: { version, type: 0x200 } }), true, "version " + version);
    }
});

suite.test("OS/2 fsType", "embeds the whole font when subsetting is forbidden", (runner) => {
    const document = probe.render(runner, new OpenTypeFont({ os2: { type: 0x100 } }), "A");
    const embedded = new EmbeddedFont(document, "Test");
    assert.equal(embedded.count, 13);
    for (let glyph = 1; glyph < 13; glyph++) {
        assert.equal(embedded.points(glyph).length, 4, "outline of glyph " + glyph);
    }
});

suite.test("vmtx", "gives the advance height and the vertical origin of upright glyphs", (runner) => {
    const font = cases.vertical({});
    const one = probe.ink(runner, font, "A", UPRIGHT);
    Expect.near(one.y, 5, "the top side bearing", 0.4);
    const two = probe.ink(runner, font, "AA", UPRIGHT);
    Expect.near(two.height - one.height, 70, "the advance height", 0.4);
});

suite.test("vmtx", "repeats the last advance height after the long records", (runner) => {
    // Glyph 0 and 1 have records of their own and the others the advance of glyph 1, with bearings of their own.
    const metrics = [1000, 0, 900, 0, 100, ...Array.from({ length: 10 }, () => 0)];
    const font = cases.vertical({ long: 2, metrics });
    Expect.near(probe.ink(runner, font, "BC", UPRIGHT).y, 10, "bearing of glyph 2", 0.4);
    const height = (text) => probe.ink(runner, font, text, UPRIGHT).height;
    Expect.near(height("CC") - height("C"), 90, "advance of glyph 3", 0.4);
});

suite.test("VORG", "is ignored in a font with TrueType outlines", (runner) => {
    const origins = cases.font.words(1, 0, 300, 1, 1, 400);
    const font = cases.vertical({}, { "VORG": origins });
    Expect.near(probe.ink(runner, font, "A", UPRIGHT).y, 5, "vmtx and glyf decide", 0.4);
});

suite.test("vhea", "gives the line spacing of vertical text", (runner) => {
    const glyphs = probe.glyphs(runner, cases.vertical({ gap: 200 }), "A\nA", UPRIGHT + "; line-height: normal; white-space: pre");
    Expect.near(glyphs[0].x - glyphs[1].x, 120, "embox width and line gap");
});

suite.test("name", "finds a family by its typographic name and by its family name", (runner) => {
    const make = (...records) => new OpenTypeFont({ tables: { "name": cases.names(0, [...records, [3, 1, 0x409, 6, cases.wide("Test")]]
        .sort((a, b) => a[3] - b[3])) } }).build();
    const font = make([3, 1, 0x409, 1, cases.wide("Plain SmBd")], [3, 1, 0x409, 2, cases.wide("Regular")], [3, 1, 0x409, 4, cases.wide("Plain Semibold")],
        [3, 1, 0x409, 16, cases.wide("Plain")], [3, 1, 0x409, 17, cases.wide("Semibold")]);
    assert.match(cases.folder(runner, [font], "font-family: Plain, Mono").font, /Test/, "name 16");
    const simple = make([3, 1, 0x409, 1, cases.wide("Solo")], [3, 1, 0x409, 2, cases.wide("Regular")], [3, 1, 0x409, 4, cases.wide("Solo")]);
    assert.match(cases.folder(runner, [simple], "font-family: Solo, Mono").font, /Test/, "name 1 when there is no name 16");
});

suite.test("name", "reads the strings of the Unicode and Macintosh platforms and of language tags", (runner) => {
    const make = (version, list, tags) => new OpenTypeFont({ tables: { "name": cases.names(version, list, tags) } }).build();
    const unicode = make(0, [[0, 3, 0, 1, cases.wide("Caf\u00E9")], [0, 3, 0, 6, cases.wide("Test")]]);
    assert.match(cases.folder(runner, [unicode], "font-family: \"Caf\u00E9\", Mono").font, /Test/, "Unicode platform");
    // 0x8E is e with an acute accent in Mac OS Roman.
    const macintosh = make(0, [[1, 0, 0, 1, Buffer.from([0x43, 0x61, 0x66, 0x8e])], [1, 0, 0, 6, Buffer.from("Test")]]);
    assert.match(cases.folder(runner, [macintosh], "font-family: \"Caf\u00E9\", Mono").font, /Test/, "Macintosh platform");
    const tagged = make(1, [[3, 1, 0x409, 1, cases.wide("English")], [3, 1, 0x409, 6, cases.wide("Test")], [3, 1, 0x8000, 1, cases.wide("Espa\u00F1ol")]],
        [cases.wide("es")]);
    assert.match(cases.folder(runner, [tagged], "font-family: \"Espa\u00F1ol\", Mono").font, /Test/, "language tag");
});
