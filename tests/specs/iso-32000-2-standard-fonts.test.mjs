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
import { FeatureFont } from "../support/FeatureFont.mjs";
import { PdfRef } from "../support/PdfLexer.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { StandardFont } from "../support/StandardFont.mjs";

const LATIN = [
    ["Times-Roman", "Times", ""], ["Times-Bold", "Times", "font-weight: bold"], ["Times-Italic", "Times", "font-style: italic"],
    ["Times-BoldItalic", "Times", "font-weight: bold; font-style: italic"],
    ["Helvetica", "Helvetica", ""], ["Helvetica-Bold", "Helvetica", "font-weight: bold"],
    ["Helvetica-Oblique", "Helvetica", "font-style: italic"], ["Helvetica-BoldOblique", "Helvetica", "font-weight: bold; font-style: italic"],
    ["Courier", "Courier", ""], ["Courier-Bold", "Courier", "font-weight: bold"], ["Courier-Oblique", "Courier", "font-style: italic"],
    ["Courier-BoldOblique", "Courier", "font-weight: bold; font-style: italic"]
];
const PI = [["Symbol", "Symbol", ""], ["ZapfDingbats", "ZapfDingbats", ""]];
const ALL = [...LATIN, ...PI];

// Table D.5 by code, without the pieces of extensible characters and the glyphs that share a character.
const SYMBOL = [
    [0o41, "!\u2200#\u2203%&\u220B()\u2217+,\u2212./0123456789:;<=>?\u2245"],
    [0o101, "\u0391\u0392\u03A7\u0394\u0395\u03A6\u0393\u0397\u0399\u03D1\u039A\u039B\u039C\u039D\u039F\u03A0\u0398\u03A1\u03A3\u03A4\u03A5\u03C2"
        + "\u03A9\u039E\u03A8\u0396[\u2234]\u22A5_"],
    [0o141, "\u03B1\u03B2\u03C7\u03B4\u03B5"], [0o147, "\u03B3\u03B7\u03B9"],
    [0o153, "\u03BA\u03BB\u03BC\u03BD\u03BF\u03C0\u03B8\u03C1\u03C3\u03C4\u03C5\u03D6\u03C9\u03BE\u03C8\u03B6{|}\u223C"],
    [0o240, "\u20AC\u03D2\u2032\u2264\u2044\u221E\u0192\u2663\u2666\u2665\u2660\u2194\u2190\u2191\u2192\u2193\u00B0\u00B1\u2033\u2265\u00D7"
        + "\u221D\u2202\u2022\u00F7\u2260\u2261\u2248\u2026"],
    [0o277, "\u21B5\u2135\u2111\u211C\u2118\u2297\u2295\u2205\u2229\u222A\u2283\u2287\u2284\u2282\u2286\u2208\u2209\u2220\u2207"],
    [0o325, "\u220F\u221A\u22C5\u00AC\u2227\u2228\u21D4\u21D0\u21D1\u21D2\u21D3\u25CA"], [0o345, "\u2211"], [0o362, "\u222B"]
];

class StandardFontCases {
    escape(text) {
        return [...text].map((character) => "&#" + character.codePointAt(0) + ";").join("");
    }

    latinSet() {
        let text = "";
        for (let code = 0x21; code <= 0xff; code++) {
            if (code < 0x7f || (code > 0xa0 && code !== 0xad)) {
                text += String.fromCharCode(code);
            }
        }
        // The rest of table D.2, which ISO 8859-1 does not have.
        return text + "\u20AC\u0152\u0160\u0178\u017D\u0141\u0153\u0161\u017E\u0142\u0131\uFB01\uFB02\u0192\u2044\u2022\u2020\u2021\u2026\u2014"
            + "\u2013\u2039\u203A\u2030\u201E\u201C\u201D\u2018\u2019\u201A\u2122\u2212\u02D8\u02C7\u02C6\u02D9\u02DD\u02DB\u02DA\u02DC";
    }

    render(runner, family, css, text) {
        return runner.render({
            xml: "<r>" + this.escape(text) + "</r>",
            css: "r { font: 10px/12px " + family + "; font-kerning: none; font-variant-ligatures: none; line-break: anywhere; " + css + " }"
        });
    }

    glyphs(document) {
        return document.pages.flatMap((page) => page.of("glyph")).filter((glyph) => glyph.text.trim() !== "" || glyph.code !== 32);
    }

    descriptor(document, font) {
        return document.file.resolve(font.dictionary(document).get("FontDescriptor"));
    }

    each(runner, list, check) {
        for (const [name, family, css] of list) {
            const font = new StandardFont(name);
            const document = this.render(runner, family, css, family === "ZapfDingbats" ? "\u2713\u2701" : family === "Symbol" ? "\u2200\u03B1" : "Ag");
            check(document, font, name);
        }
    }

    table(runner, font, family, css, expected) {
        // Every character is on the page once, in order, with the glyph of its name and the width the font gives that glyph.
        const document = this.render(runner, family, css, expected.map(([character]) => character).join(""));
        const dictionary = font.dictionary(document);
        const widths = document.file.resolve(dictionary.get("Widths"));
        const first = document.file.resolve(dictionary.get("FirstChar"));
        const glyphs = this.glyphs(document);
        assert.equal(glyphs.length, expected.length, font.name + " number of glyphs");
        const wrong = [];
        for (const [i, [character, name]] of expected.entries()) {
            const glyph = glyphs[i];
            const drawn = font.glyphName(document.file, dictionary, glyph.code);
            const width = document.file.resolve(widths[glyph.code - first]);
            if (glyph.font !== font.name || drawn !== name || width !== font.glyphs.get(name).width) {
                wrong.push("U+" + character.codePointAt(0).toString(16) + " is " + glyph.font + " " + drawn + " " + width + ", not " + name + " "
                    + font.glyphs.get(name).width);
            }
        }
        assert.deepEqual(wrong, [], font.name);
    }

    first(runner, css, text, options = {}) {
        const glyphs = runner.render({ xml: "<r><a>" + this.escape(text) + "</a></r>", css: "a { " + css + " }", ...options }).page().of("glyph");
        return glyphs[0];
    }
}

const suite = new SpecSuite("iso-32000-2-standard-fonts");
const cases = new StandardFontCases();

suite.test("§9.6.2.2", "names the 14 fonts and draws each with its own face, never a synthesized one", (runner) => {
    for (const [name, family, css] of ALL) {
        const text = family === "ZapfDingbats" ? "\u2713" : family === "Symbol" ? "\u2200" : "A";
        const [glyph] = cases.glyphs(cases.render(runner, family, css, text));
        assert.equal(glyph.font, name);
        assert.equal(glyph.mode, 0, name + " is not emboldened");
        Expect.near(glyph.matrix[2], 0, name + " is not sheared", 0.001);
    }
});

suite.test("§9.6.2.1, table 109", "writes a font dictionary of Type Font, Subtype Type1 and the plain name", (runner) => {
    cases.each(runner, ALL, (document, font, name) => {
        const file = document.file;
        const dictionary = font.dictionary(document);
        assert.equal(file.name(dictionary.get("Type")), "Font", name);
        assert.equal(file.name(dictionary.get("Subtype")), "Type1", name);
        assert.equal(file.name(dictionary.get("BaseFont")), name);
    });
});

suite.test("§9.6.2.1, table 109", "writes FirstChar, LastChar and one width for each code between them", (runner) => {
    cases.each(runner, ALL, (document, font, name) => {
        const read = (key) => document.file.resolve(font.dictionary(document).get(key));
        const first = read("FirstChar");
        const last = read("LastChar");
        assert.ok(Number.isInteger(first) && Number.isInteger(last), name + " has integers");
        assert.ok(first >= 0 && first <= last && last <= 255, name + " has single byte codes");
        assert.equal(read("Widths").length, last - first + 1, name + " number of widths");
        assert.ok(read("Widths").every((width) => typeof document.file.resolve(width) === "number"), name + " has numbers");
        for (const glyph of cases.glyphs(document)) {
            assert.ok(glyph.code >= first && glyph.code <= last, name + " code " + glyph.code + " has a width");
        }
    });
});

suite.test("§9.6.5.1, table 112", "writes an Encoding that is a predefined name or a well formed dictionary", (runner) => {
    const names = ["MacRomanEncoding", "MacExpertEncoding", "WinAnsiEncoding"];
    cases.each(runner, ALL, (document, font, name) => {
        const file = document.file;
        const encoding = file.resolve(font.dictionary(document).get("Encoding"));
        if (encoding instanceof Map) {
            assert.ok(!encoding.has("Type") || file.name(encoding.get("Type")) === "Encoding", name + " Type");
            assert.ok(!encoding.has("BaseEncoding") || names.includes(file.name(encoding.get("BaseEncoding"))), name + " BaseEncoding");
            const differences = file.resolve(encoding.get("Differences")) ?? [0];
            assert.equal(typeof file.resolve(differences[0]), "number", name + " Differences start with a code");
        } else if (encoding !== undefined) {
            assert.ok(names.includes(file.name(encoding)), name + " Encoding");
        }
    });
});

suite.test("§9.6.5.1, table 112", "does not give a code twice in Differences", (runner) => {
    const font = new StandardFont("Helvetica");
    const document = cases.render(runner, "Helvetica", "", cases.latinSet());
    const encoding = document.file.resolve(font.dictionary(document).get("Encoding"));
    const seen = [];
    let code = 0;
    for (const item of encoding instanceof Map ? document.file.resolve(encoding.get("Differences")) ?? [] : []) {
        const value = document.file.resolve(item);
        if (typeof value === "number") {
            code = value;
        } else {
            seen.push(code++);
        }
    }
    assert.equal(new Set(seen).size, seen.length, "sequences shall not overlap");
    assert.ok(seen.every((value) => value >= 0 && value <= 255), "single byte codes");
});

for (const [name, family, css] of LATIN) {
    suite.test("Annex D.2 and " + name, "draws the whole Latin character set with the right glyphs and widths", (runner) => {
        const font = new StandardFont(name);
        cases.table(runner, font, family, css, [...cases.latinSet()].map((character) => [character, font.characters.get(character)]));
    });
}

suite.test("Annex D.5 and Symbol", "draws each character with the glyph of its code and its width", (runner) => {
    const font = new StandardFont("Symbol");
    cases.table(runner, font, "Symbol", "", SYMBOL.flatMap(([start, text]) => [...text].map((character, i) => [character, font.codes.get(start + i)])));
});

suite.test("Annex D.5 and Symbol", "keeps the two forms of phi apart", (runner) => {
    const font = new StandardFont("Symbol");
    const document = cases.render(runner, "Symbol", "", "\u03C6\u03D5");
    const dictionary = font.dictionary(document);
    const names = cases.glyphs(document).map((glyph) => font.glyphName(document.file, dictionary, glyph.code));
    assert.deepEqual(names.sort(), ["phi", "phi1"]);
});

suite.test("Annex D.6 and ZapfDingbats", "draws each character with the glyph of its code and its width", (runner) => {
    const font = new StandardFont("ZapfDingbats");
    // The table has no codes from 200 to 215 octal, although the font has glyphs there.
    const listed = [...font.characters].filter(([, name]) => name !== "space" && (font.glyphs.get(name).code < 0o200 || font.glyphs.get(name).code > 0o215));
    assert.equal(listed.length, 187, "characters of the table");
    cases.table(runner, font, "ZapfDingbats", "", listed);
});

suite.test("§9.2.4", "advances by the width of the glyph in thousandths of the font size", (runner) => {
    for (const [name, family, css] of [LATIN[0], LATIN[5], LATIN[8]]) {
        const font = new StandardFont(name);
        const document = cases.render(runner, family, "font-size: 100px; line-height: 100px; " + css, "WiM");
        const glyphs = cases.glyphs(document);
        Expect.near(glyphs[1].x - glyphs[0].x, font.glyphs.get("W").width / 10, name + " W");
        Expect.near(glyphs[2].x - glyphs[1].x, font.glyphs.get("i").width / 10, name + " i");
    }
});

suite.test("§9.6.2.1 and §9.8.1, table 120", "has a font descriptor with the required entries and the name of the font", (runner) => {
    cases.each(runner, ALL, (document, font, name) => {
        const file = document.file;
        const descriptor = cases.descriptor(document, font);
        assert.ok(descriptor instanceof Map, name + " has a descriptor");
        assert.equal(file.name(descriptor.get("Type")), "FontDescriptor", name);
        assert.equal(file.name(descriptor.get("FontName")), name);
        for (const key of ["Flags", "ItalicAngle", "Ascent", "Descent", "StemV"]) {
            assert.equal(typeof file.resolve(descriptor.get(key)), "number", name + " " + key);
        }
        assert.equal(file.resolve(descriptor.get("FontBBox")).length, 4, name + " FontBBox");
        assert.ok(file.resolve(descriptor.get("StemV")) >= 0, name + " StemV is not negative");
        if (!font.symbolic) {
            assert.equal(typeof file.resolve(descriptor.get("CapHeight")), "number", name + " CapHeight, required with Latin characters");
        }
    });
});

suite.test("§9.8.1, table 120", "describes the font with the metrics of its AFM file", (runner) => {
    cases.each(runner, ALL, (document, font, name) => {
        const read = (key) => document.file.resolve(cases.descriptor(document, font).get(key));
        const box = read("FontBBox").map((value) => document.file.resolve(value));
        assert.deepEqual(box, font.header.get("FontBBox").trim().split(" ").map(Number), name + " FontBBox");
        Expect.near(read("ItalicAngle"), font.number("ItalicAngle"), name + " ItalicAngle", 0.01);
        if (!font.symbolic) {
            Expect.near(read("CapHeight"), font.number("CapHeight"), name + " CapHeight", 0.01);
        }
        for (const [key, header] of [["StemV", "StdVW"], ["StemH", "StdHW"], ["XHeight", "XHeight"]]) {
            const value = read(key);
            // Zero means unknown for the stems, and the last two entries are optional.
            assert.ok(value === undefined || value === 0 || value === font.number(header), name + " " + key + ": " + value);
        }
    });
});

suite.test("§9.8.2, table 121", "sets the flags that describe the font and no reserved one", (runner) => {
    const bit = (position) => 2 ** (position - 1);
    const defined = [1, 2, 3, 4, 6, 7, 17, 18, 19].reduce((sum, position) => sum + bit(position), 0);
    cases.each(runner, ALL, (document, font, name) => {
        const flags = document.file.resolve(cases.descriptor(document, font).get("Flags"));
        const has = (position) => (flags & bit(position)) !== 0;
        assert.equal(flags & ~defined, 0, name + " reserved bits");
        assert.equal(has(1), font.header.get("IsFixedPitch") === "true", name + " FixedPitch");
        // The standard fonts include two symbolic fonts, Symbol and ZapfDingbats (§9.6.5.1).
        assert.equal(has(3), font.symbolic, name + " Symbolic");
        assert.equal(has(6), !font.symbolic, name + " Nonsymbolic");
        assert.equal(has(7), font.number("ItalicAngle") !== 0, name + " Italic");
        assert.equal(has(17) || has(18), false, name + " has capitals and ordinary lowercase letters");
        if (name.startsWith("Times")) {
            assert.equal(has(2), true, name + " Serif");
        } else if (name.startsWith("Helvetica")) {
            assert.equal(has(2), false, name + " Serif");
        }
    });
});

suite.test("§9.8.1, table 120", "embeds no font program and has no subset tag", (runner) => {
    cases.each(runner, ALL, (document, font, name) => {
        const descriptor = cases.descriptor(document, font);
        for (const key of ["FontFile", "FontFile2", "FontFile3"]) {
            assert.equal(descriptor.has(key), false, name + " " + key);
        }
    });
});

suite.test("§9.6.1", "is a simple font with single byte codes, also where the text is vertical", (runner) => {
    const document = cases.render(runner, "Helvetica", "writing-mode: vertical-rl; text-orientation: upright; height: 200px", "AB");
    const font = new StandardFont("Helvetica");
    assert.equal(document.file.name(font.dictionary(document).get("Subtype")), "Type1");
    const [first, second] = cases.glyphs(document);
    assert.equal(first.vertical, false, "a simple font has only the horizontal writing mode");
    assert.ok(second.y > first.y + 1, "the letters still go down the line");
    Expect.near(second.matrix[1], 0, "upright", 0.001);
});

suite.test("§9.6.2.1", "shares one font dictionary among the pages that use the font", (runner) => {
    const document = runner.render({ xml: "<r><a>A</a><a>B</a></r>", css: "a { display: block; font-family: Times; break-after: page }" });
    const references = document.pages.slice(0, 2).map((page) => {
        const fonts = document.file.get(page.inherited("Resources"), "Font");
        return [...fonts.values()].find((value) => document.file.name(document.file.get(value, "BaseFont")) === "Times-Roman");
    });
    assert.ok(references.every((reference) => reference instanceof PdfRef), "indirect objects");
    assert.equal(references[0].num, references[1].num);
});

suite.test("CSSPager defaults", "uses Helvetica where the style sheet names no family", (runner) => {
    const glyph = runner.render({ xml: "<r>A</r>", css: "r { display: block }", base: false }).page().of("glyph")[0];
    assert.equal(glyph.font, "Helvetica");
});

suite.test("CSSPager defaults", "maps serif, sans-serif and monospace to Times, Helvetica and Courier in every face", (runner) => {
    for (const [generic, family] of [["serif", "Times"], ["sans-serif", "Helvetica"], ["monospace", "Courier"]]) {
        for (const [name, own, css] of LATIN.filter((item) => item[1] === family)) {
            assert.equal(cases.first(runner, "font-family: " + generic + "; " + css, "A").font, name, generic + " as " + own);
        }
    }
});

suite.test("CSSPager defaults", "falls back to Helvetica, Symbol and ZapfDingbats for characters the listed family lacks", (runner) => {
    assert.equal(cases.first(runner, "font-family: Symbol", "Q").font, "Helvetica", "a Latin letter");
    assert.equal(cases.first(runner, "font-family: Times", "\u2200").font, "Symbol", "a mathematical sign");
    assert.equal(cases.first(runner, "font-family: Times", "\u2713").font, "ZapfDingbats", "a check mark");
});

suite.test("CSSPager defaults", "shows a sign for a character that no font has, which is not a glyph of the 14 fonts", (runner) => {
    // CSS Fonts 4 (5.2) asks for a sign, and none of the 14 fonts has a glyph for it, so that it needs a font program of its own.
    const document = runner.render({ xml: "<r>\u4E00</r>", css: "r { font-family: Times }" });
    const [sign] = document.page().of("glyph");
    assert.ok(!ALL.some(([name]) => name === sign.font), "not drawn with " + sign.font);
    assert.equal(sign.text, "\u4E00", "the text can still be extracted");
    const program = new EmbeddedFont(document, sign.font, sign.face);
    assert.ok(program.points(program.glyphOf(sign.code)).length > 0, "the sign has an outline");
});

suite.test("CSSPager defaults", "finds a standard font before a font of the same name in the fonts folder", (runner) => {
    const own = new FeatureFont();
    own.family = "Helvetica";
    const other = new FeatureFont();
    const options = {
        files: { "fonts/helvetica.ttf": own.build(), "fonts/features.ttf": other.build() },
        args: ["-f", join(runner.folder, "1", "fonts")]
    };
    const glyphs = runner.render({ xml: "<r><a>A</a><b>A</b></r>", css: "a { font-family: Helvetica } b { font-family: Features }", ...options })
        .page().of("glyph");
    Expect.near(glyphs[0].width, 13.34, "the A of the standard font is 667 units wide");
    Expect.near(glyphs[1].width, 7, "the A of the folder is 350 units wide");
});
