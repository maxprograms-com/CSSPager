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
import { Expect } from "../support/Expect.mjs";
import { FeatureFont } from "../support/FeatureFont.mjs";
import { OpticalFont, TaggedFont } from "../support/FontVariants.mjs";
import { LayoutTable, Packed, Substitution } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { Positioning } from "../support/Positioning.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { VariationTables } from "../support/VariationTables.mjs";

const LIME = "#00ff00";
const CASED = [[0x61, 1], [0x62, 2], [0x41, 3], [0x42, 4]];

class Features {
    font(features, options = {}, scripts = undefined) {
        // Each feature has one lookup, which gives its glyphs others or a list of alternates.
        const list = Object.entries(features).sort((a, b) => (a[0] < b[0] ? -1 : 1));
        const lookups = list.map(([, map]) => (map.type !== undefined ? map
            : Object.values(map).some((value) => Array.isArray(value)) ? Substitution.alternate(map) : Substitution.single(map)));
        const table = new LayoutTable({ features: list.map(([tag], i) => [tag, [i]]), lookups, scripts });
        return new OpenTypeFont({ ...options, tables: { "GSUB": table.build(), ...options.tables } });
    }

    placed(features, characters) {
        const list = Object.entries(features).sort((a, b) => (a[0] < b[0] ? -1 : 1));
        const table = new LayoutTable({ features: list.map(([tag], i) => [tag, [i]]), lookups: list.map((item) => item[1]) });
        return new OpenTypeFont({ characters, tables: { "GPOS": table.build() } });
    }

    page(runner, font, css, content = "A", options = {}) {
        return runner.render({
            xml: "<r><a" + (options.attributes ?? "") + ">" + content + "</a></r>", files: { "own.ttf": font.build(), ...options.files },
            css: "@font-face { font-family: Own; src: url(own.ttf); " + (options.face ?? "") + " } a { display: block; font-family: Own; font-size: 100px;"
                + " line-height: 100px; " + css + " } " + (options.rules ?? "")
        }).page();
    }

    glyphs(runner, font, css, content, options) {
        return this.page(runner, font, css, content, options).of("glyph");
    }

    numbers(glyphs) {
        // Glyph n advances 300 + 50n units of an em, whatever the size it is drawn at.
        return glyphs.map((glyph) => Math.round((glyph.width / glyph.size * 1000 - 300) / 50));
    }

    drawn(runner, font, css, content, options) {
        return this.numbers(this.glyphs(runner, font, css, content, options));
    }

    width(runner, font, css, options) {
        return this.glyphs(runner, font, css, "A", options)[0].width;
    }

    base(runner, css, content, attributes = "") {
        const glyphs = runner.render({
            xml: "<r><a" + attributes + ">" + content + "</a></r>", css: "a { display: block; " + css + " }"
        }).page().of("glyph");
        return JSON.stringify(glyphs.map((glyph) => [glyph.font, glyph.code, Math.round(glyph.size * 10), Math.round(glyph.x * 10), Math.round(glyph.y * 10)]));
    }

    computed(runner, rows) {
        // Each row has the value of the parent, the value of the element and the computed value a style query must find.
        const page = runner.render({
            xml: "<r>" + rows.map((row, i) => "<a k=\"" + i + "\"><b><c/></b></a>").join("") + "</r>",
            css: "a, b, c { display: block } c { height: 10px; background: #ff0000 }\n" + rows.map(([parent, own, query], i) => {
                const place = "a[k=\"" + i + "\"]";
                return place + " { " + parent + " } " + place + " b { " + own + " } @container style(" + query + ") { " + place
                    + " c { background: " + LIME + " } }";
            }).join("\n")
        }).page();
        rows.forEach(([parent, own, query], i) => Expect.color(page.colorAt(50, 10 * i + 5), LIME, "\"" + own + "\" under \"" + parent + "\" is " + query));
    }

    axis(...axis) {
        // Glyph 1 advances 350 units, 750 at the maximum of the axis and 150 at its minimum.
        const store = VariationTables.store(1, [[[0, 1, 1]], [[-1, -1, 0]]], [{ used: [0, 1], rows: [[400, -200]] }]);
        return this.variable([axis], store);
    }

    variable(axes, store, instances = [], tables = {}) {
        return new OpenTypeFont({
            tables: { "fvar": VariationTables.fvar(axes, instances), "HVAR": VariationTables.hvar(store, VariationTables.indexMap([[0, 0]], 1, 1)), ...tables }
        });
    }

    named(records) {
        const strings = records.map((record) => Buffer.from(record[1], "utf16le").swap16());
        let offset = 0;
        const entries = records.map(([id], i) => {
            offset += strings[i].length;
            return [3, 1, 0x409, id, strings[i].length, offset - strings[i].length];
        });
        return Buffer.concat([Packed.pack(0, entries.length, 6 + 12 * entries.length, entries), ...strings]);
    }
}

const suite = new SpecSuite("css-fonts-4-features");
const features = new Features();

suite.test("font-kerning", "applies palt, apkn and kern in the combinations of section 6.3.1", (runner) => {
    const lookups = { "palt": Positioning.single([1], { xAdvance: -100 }), "apkn": Positioning.pairs({ 1: [[1, { xAdvance: -20 }]] }),
        "kern": Positioning.pairs({ 1: [[1, { xAdvance: -50 }]] }) };
    for (const [tags, expected] of [[["kern"], 30], [["palt"], 25], [["palt", "kern"], 20], [["palt", "apkn"], 23], [["palt", "apkn", "kern"], 18],
        [["apkn"], 35], [["apkn", "kern"], 30]]) {
        const font = features.placed(Object.fromEntries(tags.map((tag) => [tag, lookups[tag]])), [[0x30a2, 1]]);
        const step = (css) => {
            const [first, second] = features.glyphs(runner, font, css, "\u30A2\u30A2");
            return second.x - first.x;
        };
        Expect.near(step("font-kerning: normal"), expected, tags.join());
        Expect.near(step("font-kerning: none"), 35, tags.join() + " turned off");
    }
});

suite.test("font-kerning", "applies vpal, vapk and vkrn in the combinations of section 6.3.2", (runner) => {
    const lookups = { "vpal": Positioning.single([1], { yAdvance: -100 }), "vapk": Positioning.pairs({ 1: [[1, { yAdvance: -20 }]] }),
        "vkrn": Positioning.pairs({ 1: [[1, { yAdvance: -50 }]] }) };
    for (const [tags, less] of [[["vkrn"], 5], [["vpal"], 10], [["vpal", "vkrn"], 15], [["vpal", "vapk"], 12], [["vpal", "vapk", "vkrn"], 17],
        [["vapk"], 0], [["vapk", "vkrn"], 5]]) {
        const font = features.placed(Object.fromEntries(tags.map((tag) => [tag, lookups[tag]])), [[0x30a2, 1]]);
        const step = (css) => {
            const [first, second] = features.glyphs(runner, font, "writing-mode: vertical-rl; height: 400px; " + css, "\u30A2\u30A2");
            return second.y - first.y;
        };
        Expect.near(step("font-kerning: none") - step("font-kerning: normal"), less, tags.join());
    }
});

suite.test("font-kerning", "does not kern the glyphs of a fixed-width font (§6.3)", (runner) => {
    const kern = new LayoutTable({ features: [["kern", [0]]], lookups: [Positioning.pairs({ 1: [[1, { xAdvance: -100 }]] })] }).build();
    // The same pair in a kern table of format 0, for a font without GPOS.
    const legacy = Packed.pack(0, 1, 0, 20, 1, 1, 6, 0, 0, 1, 1, -100);
    const advances = Object.fromEntries(Array.from({ length: 13 }, (unused, glyph) => [glyph, 600]));
    const step = (tables, fixed, value) => {
        // isFixedPitch, the fifth field of the post table, tells a monospaced font from a proportional one.
        const post = Packed.pack(3, 0, 0, 0, -100, 50, 0, fixed, 0, 0, 0, 0, 0, 0, 0, 0);
        const font = new OpenTypeFont({ ...(fixed === 1 ? { advances } : {}), tables: { ...tables, post } });
        const [first, second] = features.glyphs(runner, font, "font-kerning: " + value, "AA");
        return second.x - first.x;
    };
    for (const [message, tables] of [["GPOS", { "GPOS": kern }], ["kern table", { kern: legacy }]]) {
        Expect.near(step(tables, 0, "normal"), 25, message + " of a proportional font");
        for (const value of ["normal", "auto", "none"]) {
            Expect.near(step(tables, 1, value), 60, message + " of a fixed-width font, " + value);
        }
    }
});

suite.test("font-kerning", "applies all the kerning or none of it with auto (§6.3)", (runner) => {
    const font = features.placed({ "kern": Positioning.pairs({ 1: [[2, { xAdvance: -50 }]], 2: [[1, { xAdvance: -100 }]] }) });
    const steps = (css) => {
        const found = features.glyphs(runner, font, css, "ABAB");
        return found.slice(1).map((glyph, i) => Math.round((glyph.x - found[i].x) * 10) / 10);
    };
    const [kerned, plain] = [[30, 30, 30], [35, 40, 35]];
    assert.deepEqual(steps("font-kerning: normal"), kerned, "normal");
    assert.deepEqual(steps("font-kerning: none"), plain, "none");
    const auto = steps("font-kerning: auto");
    assert.ok([kerned, plain].some((choice) => choice.join() === auto.join()), "auto: " + auto.join());
    assert.deepEqual(steps(""), auto, "auto is the initial value");
    assert.deepEqual(steps("font-kerning: auto; letter-spacing: 10px"), auto.map((step) => step + 10), "spacing is added to what auto gives");
});

suite.test(["font-kerning", "font-feature-settings"], "lets the feature settings change what font-kerning does (§7.2)", (runner) => {
    const font = features.placed({ "palt": Positioning.single([1], { xAdvance: -100 }), "kern": Positioning.pairs({ 1: [[1, { xAdvance: -50 }]] }) },
        [[0x30a2, 1]]);
    for (const [css, expected] of [["font-kerning: none; font-feature-settings: \"kern\"", 30], ["font-kerning: none; font-feature-settings: \"palt\"", 25],
        ["font-kerning: normal; font-feature-settings: \"kern\" 0", 25], ["font-kerning: normal; font-feature-settings: \"palt\" 0, \"kern\" 0", 35]]) {
        const [first, second] = features.glyphs(runner, font, css, "\u30A2\u30A2");
        Expect.near(second.x - first.x, expected, css);
    }
});

suite.test(["font-variant-ligatures", "font-variant-position", "font-variant-caps", "font-variant-numeric", "font-variant-alternates",
    "font-variant-east-asian"], "leave the features of the face as they are when normal (§6, §7.2)", (runner) => {
    for (const [property, tag] of [["font-variant-ligatures", "dlig"], ["font-variant-ligatures", "hlig"], ["font-variant-position", "subs"],
        ["font-variant-caps", "smcp"], ["font-variant-numeric", "onum"], ["font-variant-alternates", "hist"], ["font-variant-east-asian", "jp78"],
        ["font-variant", "titl"], ["font-variant", "dlig"]]) {
        const face = "font-feature-settings: \"" + tag + "\"";
        Expect.near(features.width(runner, new TaggedFont(tag), property + ": normal", { face }), 50, property + " with " + tag);
    }
    for (const tag of ["liga", "clig", "calt"]) {
        const face = "font-feature-settings: \"" + tag + "\" off";
        Expect.near(features.width(runner, new TaggedFont(tag), "font-variant-ligatures: normal", { face }), 35, tag + " stays off");
    }
});

suite.test("font-variant-ligatures", "overrides the features of the face with every other value (§6.4, §7.2)", (runner) => {
    for (const [tag, state, value, expected] of [["dlig", "on", "no-discretionary-ligatures", 35], ["dlig", "on", "none", 35],
        ["hlig", "on", "no-historical-ligatures", 35], ["hlig", "on", "none", 35], ["calt", "off", "contextual", 50], ["liga", "off", "common-ligatures", 50],
        ["clig", "off", "common-ligatures", 50], ["dlig", "on", "historical-ligatures", 50], ["liga", "off", "contextual", 35]]) {
        const face = "font-feature-settings: \"" + tag + "\" " + state;
        Expect.near(features.width(runner, new TaggedFont(tag), "font-variant-ligatures: " + value, { face }), expected, tag + " " + state + ", " + value);
    }
});

suite.test("font-variant-ligatures", "combines one value of each group in any order (§6.4)", (runner) => {
    const font = features.font({ "dlig": { 1: 7 }, "hlig": { 2: 8 }, "liga": { 3: 9 }, "calt": { 4: 10 } });
    for (const [value, expected] of [["no-contextual historical-ligatures no-common-ligatures discretionary-ligatures", [7, 8, 3, 4]],
        ["contextual discretionary-ligatures", [7, 2, 9, 10]], ["historical-ligatures no-common-ligatures", [1, 8, 3, 10]],
        ["none; font-variant-ligatures: common-ligatures common-ligatures", [1, 2, 3, 4]], ["none; font-variant-ligatures: no-contextual none", [1, 2, 3, 4]]]) {
        assert.deepEqual(features.drawn(runner, font, "font-variant-ligatures: " + value, "ABCD"), expected, value);
    }
});

suite.test("font-variant-numeric", "combines one value of each group in any order (§6.7)", (runner) => {
    const font = features.font({ "onum": { 1: 6 }, "tnum": { 2: 7 }, "frac": { 3: 8 }, "ordn": { 4: 9 }, "zero": { 5: 10 } });
    const property = "font-variant-numeric: ";
    for (const [value, expected] of [["slashed-zero ordinal diagonal-fractions tabular-nums oldstyle-nums", [6, 7, 8, 9, 10]],
        ["oldstyle-nums diagonal-fractions", [6, 2, 8, 4, 5]], ["ordinal oldstyle-nums", [6, 2, 3, 9, 5]]]) {
        assert.deepEqual(features.drawn(runner, font, property + value, "ABCDE"), expected, value);
    }
    for (const invalid of ["ordinal ordinal", "slashed-zero slashed-zero", "tabular-nums normal", "tabular-nums tabular-nums", "none", "zero"]) {
        assert.deepEqual(features.drawn(runner, font, property + "ordinal; " + property + invalid, "ABCDE"), [1, 2, 3, 9, 5], invalid);
    }
});

suite.test("font-variant-numeric", "changes from proportional to tabular in the price example (§7.3)", (runner) => {
    const font = features.font({ "pnum": { 1: 6 }, "tnum": { 1: 7 } });
    const rules = "b { font-variant-numeric: tabular-nums }";
    assert.deepEqual(features.drawn(runner, font, "font-variant-numeric: proportional-nums", "A<b>A</b>", { rules }), [6, 7]);
});

suite.test("font-variant-east-asian", "combines one value of each group in any order (§6.10)", (runner) => {
    const font = features.font({ "trad": { 1: 6 }, "fwid": { 2: 7 }, "ruby": { 3: 8 }, "smpl": { 4: 9 } });
    const property = "font-variant-east-asian: ";
    assert.deepEqual(features.drawn(runner, font, property + "ruby full-width traditional", "ABCD"), [6, 7, 8, 4]);
    assert.deepEqual(features.drawn(runner, font, property + "simplified ruby", "ABCD"), [1, 2, 8, 9]);
    for (const invalid of ["simplified traditional", "ruby ruby", "full-width full-width", "jis04 traditional", "normal traditional"]) {
        assert.deepEqual(features.drawn(runner, font, property + "ruby; " + property + invalid, "ABCD"), [1, 2, 8, 4], invalid);
    }
});

suite.test("font-variant-position", "keeps the size and the baseline with the glyphs of the font (§6.5)", (runner) => {
    const rules = "b { vertical-align: sub; font-size: smaller } @supports (font-variant-position: sub) { b { vertical-align: baseline; font-size: 100%;"
        + " line-height: inherit; font-variant-position: sub } }";
    const [base, sub] = features.glyphs(runner, new TaggedFont("subs"), "", "A<b>A</b>", { rules });
    Expect.near(sub.size, 100, "size");
    Expect.near(sub.y, base.y, "baseline");
    Expect.near(sub.width, 50, "subscript glyph");
});

suite.test("font-variant-position", "decides on the synthesis for each run of text (§6.5)", (runner) => {
    const rules = "b { font-variant-position: super }";
    const found = features.glyphs(runner, features.font({ "sups": { 1: 7 } }), "", "A<b>A</b>A<b>B</b>", { rules });
    assert.deepEqual(features.numbers(found), [1, 7, 1, 2]);
    Expect.near(found[1].size, 100, "a run with all its glyphs in the font");
    Expect.near(found[1].y, found[0].y, "on the baseline");
    assert.ok(found[3].size < 99, "a run without them is reduced");
    assert.ok(found[3].y < found[0].y - 1, "and raised");
});

suite.test("font-variant-position", "does not touch the images of the run (§6.5)", (runner) => {
    const files = { "box.png": new PngWriter().solid(40, 40, [255, 0, 0]) };
    const rules = "i::before { content: url(box.png) }";
    const box = (value) => {
        const { x0, y0, x1, y1 } = features.page(runner, new OpenTypeFont(), "font-variant-position: " + value, "<i/>A", { files, rules }).images()[0].visible;
        return [x0, y0, x1, y1].map((side) => Math.round(side * 10));
    };
    assert.deepEqual(box("super"), box("normal"), "super");
    assert.deepEqual(box("sub"), box("normal"), "sub");
});

suite.test("font-variant-caps", "simulates with the casing of text-transform (§6.6)", (runner) => {
    const all = "font-variant-caps: all-small-caps";
    for (const [content, upper, attributes] of [["Stra\u00DFe", "STRASSE", ""], ["ilik", "\u0130L\u0130K", " xml:lang=\"tr\""],
        ["\u03AC\u03BB\u03BB\u03BF", "\u0391\u039B\u039B\u039F", " xml:lang=\"el\""], ["\u00E9t\u00E9", "\u00C9T\u00C9", ""]]) {
        assert.equal(features.base(runner, all, content, attributes), features.base(runner, all, upper, attributes), content);
        assert.equal(features.base(runner, all, content, attributes), features.base(runner, all + "; text-transform: uppercase", content, attributes),
            content + " as text-transform");
    }
});

suite.test("font-variant-caps", "looks for the feature in the font, and not for each character (§6.6)", (runner) => {
    const found = features.glyphs(runner, features.font({ "smcp": { 1: 5 } }, { characters: CASED }), "font-variant-caps: small-caps", "ab");
    assert.deepEqual(features.numbers(found), [5, 2], "the letter without a small capital stays as it is");
    assert.ok(found.every((glyph) => Math.abs(glyph.size - 100) < 0.2), "nothing is simulated");
});

suite.test("font-variant-caps", "takes the alternates of the font for characters without case (§6.6)", (runner) => {
    const font = features.font({ "smcp": { 1: 5, 7: 8 } }, { characters: [...CASED, [0x31, 7]] });
    assert.deepEqual(features.drawn(runner, font, "font-variant-caps: small-caps", "a1"), [5, 8]);
});

suite.test("font-variant-caps", "gives unicase the small capitals of the font for upper case only (§6.6)", (runner) => {
    const found = features.glyphs(runner, features.font({ "smcp": { 1: 5, 2: 6 } }, { characters: CASED }), "font-variant-caps: unicase", "aBAb");
    assert.deepEqual(features.numbers(found), [1, 6, 5, 2]);
    assert.ok(found.every((glyph) => Math.abs(glyph.size - 100) < 0.2), "real small capitals");
});

suite.test("font-variant-caps", "sets the first line of a quote as the example of section 6.6 does", (runner) => {
    const font = features.font({ "smcp": { 1: 5, 2: 6 } }, { characters: CASED });
    const found = features.glyphs(runner, font, "white-space: pre-line; font-style: italic", "ab&#10;ab", { rules: "a::first-line { font-variant: small-caps }" });
    assert.deepEqual(features.numbers(found), [5, 6, 1, 2]);
    assert.ok(found.every((glyph) => Math.abs(glyph.matrix[2]) > 0.01), "italic on both lines");
});

suite.test(["font-variant-alternates", "@font-feature-values / @swash"], "turns on swsh and cswh with the same index (§6.8, §6.9.2)", (runner) => {
    const font = features.font({ "swsh": { 1: [5, 6] }, "cswh": { 2: [7, 8] } });
    const rules = "@font-feature-values Own { @swash { swishy: 1; flowing: 2 } }";
    assert.deepEqual(features.drawn(runner, font, "font-variant-alternates: swash(swishy)", "AB", { rules }), [5, 7]);
    assert.deepEqual(features.drawn(runner, font, "font-variant-alternates: swash(flowing)", "AB", { rules }), [6, 8]);
});

suite.test("@font-feature-values / @character-variant", "resolves the Greek example, where a later name wins (§6.9.2)", (runner) => {
    const font = features.font({ "cv20": { 1: [5, 6, 7] }, "cv01": { 2: [8, 9] }, "cv02": { 3: [8, 9, 10] }, "cv12": { 4: [11] }, "cv05": { 5: [6, 7, 8] } });
    const rules = "@font-feature-values Own { " + ["alpha-2: 1 2", "beta-3: 2 3", "epsilon: 5 3 6", "gamma: 12", "zeta: 20 3", "zeta-2: 20 2", "silly: 105",
        "dumb: 323 3", "zero: 0 1"].map((item) => "@character-variant { " + item + "; }").join(" ") + " }";
    for (const [names, expected] of [["beta-3, gamma", [1, 2, 10, 11, 5]], ["zeta, zeta-2", [6, 2, 3, 4, 5]], ["zeta-2, zeta", [7, 2, 3, 4, 5]],
        ["alpha-2", [1, 9, 3, 4, 5]], ["epsilon", [1, 2, 3, 4, 5]], ["silly, dumb, zero", [1, 2, 3, 4, 5]]]) {
        assert.deepEqual(features.drawn(runner, font, "font-variant-alternates: character-variant(" + names + ")", "ABCDE", { rules }), expected, names);
    }
});

suite.test("@font-feature-values / @styleset", "resolves the example with several sets for one name (§6.9.2)", (runner) => {
    const font = features.font({ "ss01": { 4: 9 }, "ss03": { 1: 6 }, "ss04": { 2: 7 }, "ss05": { 3: 8 } });
    const rules = "@font-feature-values Own { @styleset { alt-g: 1; curly-quotes: 3; code: 4 5 } @styleset { dumb: 125; } @swash { swishy: 3 5; } }";
    for (const [names, expected] of [["curly-quotes, code", [6, 7, 8, 4]], ["code", [1, 7, 8, 4]], ["alt-g, curly-quotes", [6, 2, 3, 9]], ["dumb", [1, 2, 3, 4]]]) {
        assert.deepEqual(features.drawn(runner, font, "font-variant-alternates: styleset(" + names + ")", "ABCD", { rules }), expected, names);
    }
});

suite.test("@font-feature-values", "joins the names of the rules for one family, as in the site and page example (§6.9.1)", (runner) => {
    const font = features.font({ "ss03": { 1: 6 }, "ss04": { 2: 7 }, "ss07": { 3: 8 } });
    const rules = "@font-feature-values Own { @styleset { stacked-g: 3; stacked-a: 4; } } @font-feature-values Own { @styleset { geometric-m: 7; } }";
    assert.deepEqual(features.drawn(runner, font, "font-variant-alternates: styleset(stacked-g, geometric-m)", "ABC", { rules }), [6, 2, 8]);
});

suite.test("@font-feature-values", "recovers from the errors of the Bongo example (§6.9.1)", (runner) => {
    const font = features.font({ "ss01": { 1: 6 }, "ss14": { 2: 7 }, "ss16": { 3: 8 }, "swsh": { 4: [9, 10] }, "nalt": { 5: [11, 11, 11, 11] } });
    const rules = "@font-feature-values Own { @swash { ornate: 1; } annotation { boxed: 4; } @swash { double-loops: 1; flowing: -1; } @ornaments ;"
        + " @styleset { double-W: 14; sharp-terminals: 16 1 } redrum }";
    for (const [value, expected] of [["swash(double-loops)", [1, 2, 3, 9, 5]], ["swash(flowing)", [1, 2, 3, 4, 5]], ["annotation(boxed)", [1, 2, 3, 4, 5]],
        ["styleset(double-W)", [1, 7, 3, 4, 5]], ["styleset(sharp-terminals)", [6, 2, 8, 4, 5]]]) {
        assert.deepEqual(features.drawn(runner, font, "font-variant-alternates: " + value, "ABCDE", { rules }), expected, value);
    }
});

suite.test("@font-feature-values", "gives one name a different index in each family (§6.9)", (runner) => {
    const files = { "one.ttf": features.font({ "nalt": { 1: [5, 6, 7] } }, { characters: [[0x41, 1]] }).build(),
        "two.ttf": features.font({ "nalt": { 2: [8, 9, 10, 11] } }, { characters: [[0x42, 2]] }).build() };
    const drawn = (value) => features.numbers(runner.render({
        xml: "<r><a>AB</a></r>", files,
        css: "@font-face { font-family: Otaru Kisa; src: url(one.ttf) } @font-face { font-family: Taisho Gothic; src: url(two.ttf) }"
            + " @font-feature-values Otaru Kisa { @annotation { circled: 1; black-boxed: 3; } }"
            + " @font-feature-values Taisho Gothic { @annotation { boxed: 1; circled: 4; } }"
            + " a { display: block; font-family: Otaru Kisa, Taisho Gothic; font-size: 100px; line-height: 100px; font-variant: " + value + " }"
    }).page().of("glyph"));
    assert.deepEqual(drawn("annotation(circled)"), [5, 11], "defined for both");
    assert.deepEqual(drawn("annotation(boxed)"), [1, 8], "for the second only");
    assert.deepEqual(drawn("annotation(black-boxed)"), [7, 2], "for the first only");
});

suite.test("@font-feature-values", "keeps the names of each kind of block apart (§6.9.1)", (runner) => {
    const rules = "@font-feature-values Own { @swash { x: 1 } @stylistic { x: 2 } @annotation { y: 1 } }";
    for (const [value, expected] of [["swash(x)", 8], ["stylistic(x)", 3], ["ornaments(x)", 1], ["swash(y)", 1], ["annotation(y)", 11]]) {
        assert.deepEqual(features.drawn(runner, new FeatureFont(), "font-variant-alternates: " + value, "A", { rules }), [expected], value);
    }
});

suite.test("@font-feature-values", "reads its prelude as a list of family names (§6.9.1)", (runner) => {
    const drawn = (prelude) => features.drawn(runner, new FeatureFont(), "font-variant-alternates: swash(a)", "A",
        { rules: "@font-feature-values " + prelude + " { @swash { a: 1 } }" })[0];
    for (const prelude of ["\"Own\"", "OWN", "\"own\", Other", "Two Words, Own", "O\\77n"]) {
        assert.equal(drawn(prelude), 8, prelude);
    }
    for (const prelude of ["Own Other", "", "Own,", "Own, , Other", "Own, monospace", "Own, 5th", "Own, inherit", "\"Own\" Other", "Own/Other"]) {
        assert.equal(drawn(prelude), 1, prelude);
    }
});

suite.test("@font-feature-values", "drops definitions that are not whole numbers from 0 (§6.9.1)", (runner) => {
    const drawn = (block, value) => features.drawn(runner, new FeatureFont(), "font-variant-alternates: " + value, "A",
        { rules: "@font-feature-values Own { " + block + " }" })[0];
    for (const invalid of ["1.5", "2.0", "two", "\"2\"", "2px", "2%", "", "2, 2"]) {
        assert.equal(drawn("@swash { a: 1; a: " + invalid + " }", "swash(a)"), 8, "swash " + invalid);
    }
    assert.equal(drawn("@swash { a: +2 }", "swash(a)"), 9, "a sign");
    assert.equal(drawn("@styleset { a: 1; a: 2 -1 }", "styleset(a)"), 4, "a negative number in a list of sets");
    assert.equal(drawn("@character-variant { a: 1; a: 1 -2 }", "character-variant(a)"), 6, "a negative alternate");
    assert.equal(drawn("@swash { a: 9 }", "swash(a)"), 1, "an index out of the range of the font is ignored");
});

suite.test("font-variant-alternates", "keeps a name without definition in its computed value (§6.8)", (runner) => {
    features.computed(runner, [["", "font-variant-alternates: swash(unknown-value)", "font-variant-alternates: swash(unknown-value)"],
        ["", "font-variant-alternates: styleset(one, two)", "font-variant-alternates: styleset(one, two)"],
        ["font-variant-alternates: annotation(x)", "", "font-variant-alternates: annotation(x)"],
        ["", "font-variant-alternates: annotation(a) historical-forms swash(b)", "font-variant-alternates: historical-forms swash(b) annotation(a)"]]);
    assert.deepEqual(features.drawn(runner, new FeatureFont(), "font-variant-alternates: swash(unknown-value)"), [1], "no effect on the glyphs");
});

suite.test("font-variant-alternates", "rejects what the grammar of section 6.8 does not allow", (runner) => {
    const rules = "@font-feature-values Own { @swash { a: 1; b: 2 } @stylistic { b: 2 } @styleset { b: 2 } @character-variant { b: 1 2 } }";
    const property = "font-variant-alternates: ";
    for (const invalid of ["swash(b) swash(b)", "swash()", "swash(1)", "swash(\"b\")", "swash(b, b)", "swash", "normal swash(b)", "historical-forms historical-forms",
        "stylistic(b) stylistic(b)", "stylistic(b, b)", "styleset()", "styleset(b b)", "styleset(b,)", "character-variant(b,)", "historical-forms()", "none"]) {
        assert.deepEqual(features.drawn(runner, new FeatureFont(), property + "swash(a); " + property + invalid, "A", { rules }), [8], invalid);
    }
});

suite.test("font-variant", "sets each of its longhands (§6.11)", (runner) => {
    const all = "font-variant: emoji super ruby jis78 slashed-zero stacked-fractions styleset(a, b) historical-forms small-caps no-contextual";
    features.computed(runner, [...["font-variant-ligatures: no-contextual", "font-variant-caps: small-caps", "font-variant-alternates: historical-forms styleset(a, b)",
        "font-variant-numeric: stacked-fractions slashed-zero", "font-variant-east-asian: jis78 ruby", "font-variant-position: super",
        "font-variant-emoji: emoji"].map((query) => ["", all, query]),
        ["", "font-variant: text", "font-variant-emoji: text"], ["", "font-variant: unicode", "font-variant-emoji: unicode"],
        ["", "font-variant: none", "font-variant-ligatures: none"], ["font-variant: small-caps", "font-variant: inherit", "font-variant-caps: small-caps"],
        ["font-variant: small-caps", "font-variant: initial", "font-variant-caps: normal"]]);
});

suite.test("font-variant", "resets the longhands it does not name, and nothing else (§6.11)", (runner) => {
    const before = "font-variant: common-ligatures small-caps historical-forms ordinal ruby sub text; ";
    const initial = ["ligatures", "caps", "alternates", "numeric", "east-asian", "position", "emoji"];
    features.computed(runner, [...initial.map((name) => ["", before + "font-variant: normal", "font-variant-" + name + ": normal"]),
        ...initial.slice(1).map((name) => ["", before + "font-variant: none", "font-variant-" + name + ": normal"]),
        ...initial.filter((name) => name !== "position").map((name) => ["", before + "font-variant: super", "font-variant-" + name + ": normal"]),
        ...["font-language-override: \"TRK\"", "font-feature-settings: \"smcp\" 1", "font-variation-settings: \"wdth\" 80", "font-kerning: none"]
            .flatMap((kept) => ["normal", "none"].map((value) => ["", kept + "; font-variant: " + value, kept]))]);
});

suite.test("font-variant", "rejects repeated, conflicting and unknown values (§6.11)", (runner) => {
    const invalid = ["text emoji", "normal normal", "none text", "ordinal ordinal", "swash(a) swash(b)", "jis78 jis83", "auto", "contextual no-contextual",
        "ordinal, ruby", "lining-nums oldstyle-nums"];
    features.computed(runner, invalid.map((value) => ["", "font-variant: unicase; font-variant: " + value, "font-variant-caps: unicase"]));
});

suite.test("font-feature-settings", "turns on every tag of a list, and tags that no registry has (§6.12)", (runner) => {
    const font = features.font({ "PKRN": { 1: 6 }, "sinf": { 2: 7 }, "twid": { 3: 8 }, "hwid": { 4: 9 } });
    for (const [value, expected] of [["\"PKRN\"", [6, 2, 3, 4]], ["\"sinf\", 'twid'", [1, 7, 8, 4]], ["\"hwid\"", [1, 2, 3, 9]],
        ["\"sinf\" on, \"twid\" off, \"hwid\" 1", [1, 7, 3, 9]], ["\"pkrn\"", [1, 2, 3, 4]]]) {
        assert.deepEqual(features.drawn(runner, font, "font-feature-settings: " + value, "ABCD"), expected, value);
    }
});

suite.test("font-feature-settings", "takes math functions and rejects malformed lists (§6.12)", (runner) => {
    const property = "font-feature-settings: ";
    assert.deepEqual(features.drawn(runner, new FeatureFont(), property + "\"salt\" calc(1 + 1)"), [3]);
    for (const invalid of ["\"salt\" 1.5", "\"salt\" on 1", "\"salt\",", "normal, \"salt\"", "\"salt\" 2 3", "\"salt\" yes", "1 \"salt\"", "\"salt\" 1px", "none"]) {
        assert.deepEqual(features.drawn(runner, new FeatureFont(), property + "\"ss01\"; " + property + invalid), [4], invalid);
    }
});

suite.test("font-feature-settings", "accepts values above the range of the font (§6.12)", (runner) => {
    // Section 6.12: they turn a boolean feature on, and are equivalent to 0 when the feature has a list of alternates.
    const font = features.font({ "smcp": { 1: 5 }, "salt": { 2: [6, 7] } });
    for (const [value, expected] of [["\"smcp\" 2", [5, 2]], ["\"smcp\" 1000", [5, 2]], ["\"salt\" 2", [1, 7]], ["\"salt\" 3", [1, 2]],
        ["\"salt\" 1000", [1, 2]], ["\"smcp\" 2, \"salt\" 3", [5, 2]]]) {
        assert.deepEqual(features.drawn(runner, font, "font-feature-settings: \"salt\" 1; font-feature-settings: " + value, "AB"), expected, value);
    }
    features.computed(runner, [["", "font-feature-settings: \"salt\" 1000", "font-feature-settings: \"salt\" 1000"]]);
});

suite.test("font-feature-settings", "synthesizes nothing for a tag the font lacks (§6.12, §7.2)", (runner) => {
    const plain = features.base(runner, "", "ab12");
    for (const tag of ["smcp", "c2sc", "sups", "subs", "zero", "frac", "ital"]) {
        const other = new OpenTypeFont({ characters: CASED });
        const [glyph] = features.glyphs(runner, other, "font-feature-settings: \"" + tag + "\"", "a");
        Expect.near(glyph.size, 100, tag + " size");
        assert.deepEqual(features.numbers([glyph]), [1], tag);
    }
    assert.equal(features.base(runner, "font-feature-settings: \"XXXX\"", "ab12"), plain, "unknown tag");
});

suite.test("font-feature-settings", "computes to a sorted list without duplicates (§6.12)", (runner) => {
    features.computed(runner, [["", "font-feature-settings: \"swsh\" 2, \"aalt\", \"swsh\" on", "font-feature-settings: \"aalt\" 1, \"swsh\" 1"],
        ["", "font-feature-settings: \"liga\" off", "font-feature-settings: \"liga\" 0"], ["", "font-feature-settings: 'sinf'", "font-feature-settings: \"sinf\" 1"],
        ["", "font-feature-settings: \"aalt\", \"ZZZZ\"", "font-feature-settings: \"ZZZZ\", \"aalt\""]]);
});

suite.test("font-language-override", "uses the conventions of another language, as in the Macedonian example (§6.13)", (runner) => {
    const none = { features: [] };
    const scripts = { cyrl: { usual: none, languages: { "SRB ": { features: [0] } } } };
    const font = features.font({ "locl": { 1: 6 } }, { characters: [[0x431, 1]] }, scripts);
    const drawn = (language, css) => features.drawn(runner, font, css, "\u0431", { attributes: " xml:lang=\"" + language + "\"" })[0];
    assert.equal(drawn("mk", ""), 1, "the font does not support Macedonian");
    assert.equal(drawn("mk", "font-language-override: \"SRB\""), 6, "Serbian forms");
    assert.equal(drawn("sr", ""), 6, "Serbian text needs no override");
    assert.equal(drawn("sr", "font-language-override: \"RUS\""), 1, "the override wins over the language of the text");
    assert.equal(drawn("mk", "font-language-override: \"QQQQ\""), 1, "an unknown tag");
    for (const invalid of ["SRB", "\"SRB\" \"MKD\"", "\"MKD\", \"SRB\"", "none"]) {
        assert.equal(drawn("mk", "font-language-override: \"SRB\"; font-language-override: " + invalid), 6, invalid);
    }
});

suite.test(["font-variant", "font-feature-settings"], "leave the placement of marks on (§7.1)", (runner) => {
    const table = new LayoutTable({ features: [["mark", [0]]], lookups: [Positioning.marks(4, { 3: [0, [0, 0]] }, { 1: [[100, 0]] }, 1)] });
    const font = new OpenTypeFont({ characters: [[0x41, 1], [0x301, 3]], advances: { 3: 0 }, tables: { "GPOS": table.build() } });
    for (const css of ["", "font-variant: none", "font-variant: normal; font-feature-settings: normal", "font-kerning: none"]) {
        Expect.near(features.glyphs(runner, font, css, "A\u0301")[1].x, 10, css);
    }
});

suite.test(["font-variant", "font-feature-settings"], "leave rand on, which the OpenType registry enables by default (§7.1)", (runner) => {
    const font = features.font({ "rand": { 1: [5, 6, 7] } });
    const text = "A".repeat(40);
    const drawn = (css) => features.drawn(runner, font, "font-size: 20px; line-height: 20px; overflow-wrap: anywhere; " + css, text);
    for (const css of ["", "font-variant: normal; font-feature-settings: normal"]) {
        const found = drawn(css);
        assert.equal(found.length, 40, "one glyph for each letter");
        assert.ok(found.every((glyph) => [5, 6, 7].includes(glyph)), "only alternates: " + found.join());
        // The registry lets the program step through the alternates or choose them at random, so their order is open.
        assert.ok(new Set(found).size > 1, "more than one alternate: " + found.join());
    }
    assert.deepEqual([...new Set(drawn("font-feature-settings: \"rand\" 0"))], [1], "turned off");
    assert.deepEqual([...new Set(drawn("font-feature-settings: \"rand\" 2"))], [6], "a value is the index of the alternate (§6.12)");
});

suite.test(["font-variant", "font-feature-settings"], "leave cpsp on for words in capitals, as the OpenType registry does (§7.1)", (runner) => {
    const table = new LayoutTable({ features: [["cpsp", [0]]], lookups: [Positioning.single([3, 4], { xAdvance: 100 })] });
    const font = new OpenTypeFont({ characters: CASED, tables: { "GPOS": table.build() } });
    const steps = (css, content) => {
        const found = features.glyphs(runner, font, css, content);
        return found.slice(1).map((glyph, i) => Math.round(glyph.x - found[i].x));
    };
    for (const css of ["", "font-variant: normal; font-feature-settings: normal"]) {
        assert.deepEqual(steps(css, "ABA"), [55, 60], "a word in capitals");
        assert.deepEqual(steps(css, "Aba"), [45, 40], "one capital letter in a word");
    }
    assert.deepEqual(steps("font-feature-settings: \"cpsp\" 0", "ABA"), [45, 50], "turned off");
    assert.deepEqual(steps("font-feature-settings: \"cpsp\"", "Aba"), [55, 40], "asked for by the style sheet");
});

suite.test(["font-variant", "font-feature-settings"], "leave opbd on, which the OpenType registry enables by default (§7.1)", (runner) => {
    // The opbd feature uses the adjustments of lfbd at the left end of a line and those of rtbd at its right end.
    const font = (optical) => new OpenTypeFont({
        tables: {
            "GPOS": new LayoutTable({
                features: [["lfbd", [0]], ...(optical ? [["opbd", []]] : []), ["rtbd", [1]]],
                lookups: [Positioning.single([1], { xPlacement: -30, xAdvance: -30 }), Positioning.single([2], { xAdvance: -40 })]
            }).build()
        }
    });
    const places = (optical, css) => features.glyphs(runner, font(optical), "margin: 0 50px; " + css, "AAB").map((glyph) => Math.round(glyph.x));
    assert.deepEqual(places(true, ""), [47, 82, 117], "left end");
    assert.deepEqual(places(true, "text-align: right"), [244, 279, 314], "right end");
    assert.deepEqual(places(true, "font-feature-settings: \"opbd\" 0"), [50, 85, 120], "turned off");
    assert.deepEqual(places(false, ""), [50, 85, 120], "lfbd alone is off by default");
    assert.deepEqual(places(false, "text-align: right"), [240, 275, 310], "rtbd alone is off by default");
});

suite.test(["font-variant", "font-feature-settings"], "leave on the default features of a writing mode and of a script (§7.1)", (runner) => {
    const vertical = "writing-mode: vertical-rl; text-orientation: upright; height: 400px; ";
    const raised = features.placed({ "valt": Positioning.single([1], { yPlacement: 100 }) });
    const place = (font, css) => features.glyphs(runner, font, css, "A")[0].y;
    Expect.near(place(new OpenTypeFont(), vertical) - place(raised, vertical), 10, "valt in vertical text");
    Expect.near(place(raised, ""), place(new OpenTypeFont(), ""), "valt in horizontal text");
    Expect.near(place(raised, vertical + "font-feature-settings: \"valt\" 0"), place(new OpenTypeFont(), vertical), "valt turned off");
    // The marks of old Arabic fonts are placed by other glyphs.
    const legacy = features.font({ "mset": { 2: 7 } }, { characters: [[0x628, 1], [0x64e, 2]] }, { arab: { usual: { features: [0] } } });
    assert.deepEqual(features.drawn(runner, legacy, "", "\u0628\u064E").sort((a, b) => a - b), [1, 7], "mset in Arabic text");
});

suite.test(["letter-spacing", "font-variant-ligatures"], "disables optional ligatures after font-variant and the face have been applied (§7.2)", (runner) => {
    const joined = Substitution.ligature({ 1: [[7, 2]] });
    const count = (tag, css, face) => features.glyphs(runner, features.font({ [tag]: joined }), css, "AB", { face }).length;
    assert.equal(count("liga", "font-variant-ligatures: common-ligatures; letter-spacing: 2px"), 2, "common ligatures");
    assert.equal(count("dlig", "font-variant-ligatures: discretionary-ligatures; letter-spacing: 2px"), 2, "discretionary ligatures");
    assert.equal(count("dlig", "letter-spacing: 2px", "font-feature-settings: \"dlig\""), 2, "ligatures of the face");
    assert.equal(count("liga", "letter-spacing: 0"), 1, "no spacing");
    assert.equal(count("rlig", "letter-spacing: 2px"), 1, "required ligatures");
    assert.equal(count("dlig", "letter-spacing: 2px; font-feature-settings: \"dlig\""), 1, "the feature settings come last");
});

suite.test(["@font-face / font-variation-settings", "@font-face / font-named-instance", "font-variation-settings"], "apply in the order of section 7.2", (runner) => {
    const store = VariationTables.store(1, [[[0, 1, 1]], [[-1, -1, 0]]], [{ used: [0, 1], rows: [[400, -200]] }]);
    const names = features.named([[1, "Test"], [2, "Regular"], [4, "Test"], [6, "Test"], [256, "Weight"], [257, "Extra"]]);
    const font = features.variable([["wght", 100, 400, 900]], store, [[257, 900]], { "name": names });
    const all = "font-weight: 100 900; ";
    const width = (face, css) => features.width(runner, font, css, { face: all + face });
    Expect.near(width("", "font-weight: 100"), 15, "the property alone", 0.3);
    Expect.near(width("font-named-instance: \"Extra\"", "font-weight: 100"), 75, "the instance over font-weight", 0.3);
    Expect.near(width("font-variation-settings: \"wght\" 900", "font-weight: 100"), 75, "the settings of the face over font-weight", 0.3);
    Expect.near(width("font-variation-settings: \"wght\" 400; font-named-instance: \"Extra\"", ""), 35, "the settings of the face over the instance", 0.3);
    Expect.near(width("font-variation-settings: \"wght\" 900", "font-variation-settings: \"wght\" 100"), 15, "the property over the face", 0.3);
    Expect.near(width("font-variation-settings: \"wght\" 900", "font-variation-settings: normal"), 75, "normal changes nothing", 0.3);
});

suite.test("font-optical-sizing", "comes after the settings of the face and before those of the element (§7.2)", (runner) => {
    const face = "font-variation-settings: \"opsz\" 90";
    const width = (css) => features.width(runner, new OpticalFont(), "font-size: 50px; " + css, { face });
    Expect.near(width(""), 30, "auto");
    Expect.near(width("font-optical-sizing: none"), 42.5, "none");
    Expect.near(width("font-variation-settings: \"opsz\" 10"), 17.5, "settings of the element");
});

suite.test("font-optical-sizing", "takes one keyword (§8.1)", (runner) => {
    features.computed(runner, ["normal", "auto none", "none none", "0", "12px"].map((invalid) =>
        ["", "font-optical-sizing: none; font-optical-sizing: " + invalid, "font-optical-sizing: none"]));
});

suite.test("font-style", "sets one of the ital and slnt axes, never both (§7.2)", (runner) => {
    const store = VariationTables.store(2, [[[0, 1, 1], [0, 0, 0]], [[0, 0, 0], [-1, -1, 0]]], [{ used: [0, 1], rows: [[400, 100]] }]);
    const font = features.variable([["ital", 0, 0, 1], ["slnt", -20, 0, 0]], store);
    Expect.near(features.width(runner, font, ""), 35, "normal", 0.3);
    Expect.near(features.width(runner, font, "font-style: italic"), 75, "italic", 0.3);
    Expect.near(features.width(runner, font, "font-style: oblique 20deg"), 45, "oblique", 0.3);
});

suite.test("font-variation-settings", "reads axis names as section 8.2 writes them", (runner) => {
    const property = "font-variation-settings: ";
    const width = (tag, css) => features.width(runner, features.axis(tag, 0, 0, 100), property + css);
    Expect.near(width("AAAA", "\"AAAA\" 100"), 75, "an axis of the font", 0.3);
    Expect.near(width("AAAA", "\"aaaa\" 100"), 35, "names are case-sensitive", 0.3);
    Expect.near(width("A B ", "\"A B \" 100"), 75, "spaces are allowed", 0.3);
    Expect.near(width("AAAA", "\"AAAA\" 50.5"), 55.2, "fractions", 0.3);
    for (const invalid of ["\"AAAAA\" 1", "\"\" 1", "\"AAA\u00E9\" 1", "\"AAAA\" 1px", "\"AAAA\" 1%", "\"AAAA\" on", "\"AAAA\" 1 2", "\"AAAA\" 1,", "normal, \"AAAA\" 1",
        "1 \"AAAA\"", "none"]) {
        Expect.near(width("AAAA", "\"AAAA\" 100; " + property + invalid), 75, invalid, 0.3);
    }
});

suite.test("font-variation-settings", "synthesizes nothing for an axis the font lacks (§8.2)", (runner) => {
    const [glyph] = features.glyphs(runner, new OpenTypeFont(), "font-variation-settings: \"wght\" 900, \"slnt\" -20, \"ital\" 1, \"wdth\" 200");
    assert.equal(glyph.mode, 0, "no bold");
    Expect.near(glyph.matrix[2], 0, "no slant", 0.001);
    Expect.near(glyph.width, 35, "no stretching");
});

suite.test("font-variation-settings", "computes to a sorted list without duplicates (§8.2)", (runner) => {
    features.computed(runner, [["", "font-variation-settings: \"wght\" 1, \"XHGT\" 0.7, \"wght\" 2.5", "font-variation-settings: \"XHGT\" 0.7, \"wght\" 2.5"],
        ["", "font-variation-settings: \"wdth\" calc(40 * 2)", "font-variation-settings: \"wdth\" 80"],
        ["", "font-variation-settings: \"wdth\" -3", "font-variation-settings: \"wdth\" -3"]]);
});

suite.test(["font-kerning", "font-variant", "font-feature-settings", "font-palette"], "are inherited, like the other properties of the module, and start at their initial values",
    (runner) => {
        const rows = [["font-family", "Sans", undefined], ["font-weight", "700", "400"], ["font-width", "75%", "100%"], ["font-style", "italic", "normal"],
            ["font-size", "30px", "medium"], ["font-size-adjust", "0.5", "none"], ["font-synthesis-weight", "none", "auto"], ["font-synthesis-style", "none", "auto"],
            ["font-synthesis-small-caps", "none", "auto"], ["font-synthesis-position", "none", "auto"], ["font-kerning", "none", "auto"],
            ["font-variant-ligatures", "none", "normal"], ["font-variant-position", "sub", "normal"], ["font-variant-caps", "unicase", "normal"],
            ["font-variant-numeric", "ordinal", "normal"], ["font-variant-alternates", "historical-forms", "normal"], ["font-variant-east-asian", "ruby", "normal"],
            ["font-feature-settings", "\"smcp\" 1", "normal"], ["font-language-override", "\"TRK\"", "normal"], ["font-optical-sizing", "none", "auto"],
            ["font-variation-settings", "\"wdth\" 80", "normal"], ["font-palette", "dark", "normal"], ["font-variant-emoji", "text", "normal"]];
        const declared = rows.map(([property, value]) => property + ": " + value);
        features.computed(runner, declared.map((item) => [item, "", item]));
        features.computed(runner, declared.map((item) => [item, item.split(":")[0] + ": unset", item]));
        features.computed(runner, rows.filter((row) => row[2] !== undefined).map(([property, value, initial]) =>
            [property + ": " + value, property + ": initial", property + ": " + initial]));
    });
