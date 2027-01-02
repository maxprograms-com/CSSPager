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
import { ColorFont } from "../support/ColorFont.mjs";
import { ColorProbe } from "../support/ColorProbe.mjs";
import { ColorTables } from "../support/ColorTables.mjs";
import { Expect } from "../support/Expect.mjs";
import { PlainPaletteFont } from "../support/FontVariants.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { CaseRunner, SpecSuite } from "../support/SpecSuite.mjs";
import { UnicodeFiles } from "../support/UnicodeFiles.mjs";

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const BLACK = "#000000";
const YELLOW = "#ffff00";
const GRAY = "#808080";
const TEXT = 0xfe0e;
const EMOJI = 0xfe0f;

class ThreeColorFont extends ColorFont {
    palettes() {
        // Palette 0 is gray in its three entries; palette 1, marked for dark backgrounds, is the one of the example of section 9.1.
        const gray = [128, 128, 128];
        return ColorTables.palettes([gray, gray, gray, [0xee, 0xe8, 0xaa], [0xdd, 0x45, 0x41], [0x72, 0x34, 0x2e]],
            { entries: 3, starts: [0, 3], types: [0, 2] });
    }
}

class Palettes {
    layers(runner, css, rules = "", font = new ColorFont(), rightEntry = 1) {
        const page = runner.render({
            xml: "<r><a>A</a></r>", files: { "layers.ttf": font.build(rightEntry) },
            css: "@font-face { font-family: Layers; src: url(layers.ttf) } " + rules + " a { display: block; font-family: Layers; font-size: 100px;"
                + " line-height: 100px; " + css + " }"
        }).page();
        return this.halves(page, 50);
    }

    halves(page, y) {
        return [this.at(page, 30, y), this.at(page, 70, y)];
    }

    at(page, x, y) {
        // The layers may be painted as paths or as glyphs, in the color space their color was given in.
        const found = probe.at(page, x, y);
        if (found.rgb !== undefined) {
            return { rgb: found.rgb, alpha: found.alpha };
        }
        // The cells of both layers cover the whole letter; the left layer is painted first.
        const cells = page.of("glyph").filter((item) => x >= item.box.x0 && x < item.box.x1 && y >= item.box.y0 && y < item.box.y1);
        const glyph = x < 50 ? cells[0] : cells[cells.length - 1];
        assert.ok(glyph !== undefined, "nothing painted at " + x + ", " + y);
        return { rgb: probe.convert(glyph.color.space, glyph.color.rgb), alpha: glyph.alpha * glyph.groupAlpha };
    }

    check(found, left, right, message) {
        Expect.color(found[0].rgb, left, message + " left");
        Expect.color(found[1].rgb, right, message + " right");
    }

    rule(body, name = "--p") {
        return "@font-palette-values " + name + " { font-family: Layers; " + body + " }";
    }

    computed(runner, rows) {
        // Each row has the value of the element and the computed value a style query must find.
        const page = runner.render({
            xml: "<r>" + rows.map((row, i) => "<b k=\"" + i + "\"><c/></b>").join("") + "</r>",
            css: "b, c { display: block } c { height: 10px; background: " + RED + " }\n" + rows.map(([own, query], i) => {
                const place = "b[k=\"" + i + "\"]";
                return place + " { font-palette: " + own + " } @container style(font-palette: " + query + ") { " + place + " c { background: " + GREEN + " } }";
            }).join("\n")
        }).page();
        rows.forEach(([own, query], i) => Expect.color(page.colorAt(50, 10 * i + 5), GREEN, own + " computes to " + query));
    }
}

class EmojiFont extends OpenTypeFont {
    constructor(codes) {
        // Every character is glyph 1, glyph 2 with the text selector and glyph 3 with the emoji selector.
        super({ characters: codes.map((code) => [code, 1]) });
        this.codes = [...codes].sort((a, b) => a - b);
    }

    three(value) {
        return Buffer.from([value >> 16, (value >> 8) & 0xff, value & 0xff]);
    }

    cmap() {
        const sequences = [2, 3].map((glyph) => Buffer.concat([this.longs(this.codes.length),
            ...this.codes.map((code) => Buffer.concat([this.three(code), this.words(glyph)]))]));
        const start = 32;
        const format14 = Buffer.concat([this.words(14), this.longs(start + sequences[0].length + sequences[1].length, 2), this.three(TEXT),
            this.longs(0, start), this.three(EMOJI), this.longs(0, start + sequences[0].length), ...sequences]);
        return this.encodings([0, 5, format14], [3, 10, this.format12(this.codes.map((code) => [code, code, 1]))]);
    }
}

class Emoji {
    drawn(runner, font, codes, css, selector = undefined, language = "en") {
        const content = codes.map((code) => "&#" + code + ";" + (selector === undefined ? "" : "&#" + selector + ";")).join("");
        const glyphs = runner.render({
            xml: "<r><a xml:lang=\"" + language + "\">" + content + "</a></r>", files: { "emoji.ttf": font.build() },
            css: "@font-face { font-family: Own; src: url(emoji.ttf) } a { display: block; font-family: Own; font-size: 10px; line-height: 20px;"
                + " overflow-wrap: anywhere; " + css + " }"
        }).page().of("glyph");
        return glyphs.sort((one, two) => one.y - two.y || one.x - two.x).map((glyph) => (glyph.font.includes("Test")
            ? Math.round((glyph.width / glyph.size * 1000 - 300) / 50) : glyph.font + " " + glyph.code));
    }

    same(found, expected, codes, message) {
        // Only the characters that differ are listed, by their code points.
        assert.equal(found.length, codes.length, message + ": one glyph for each character");
        const wrong = codes.filter((code, i) => found[i] !== expected[i]).map((code) => "U+" + code.toString(16).toUpperCase());
        assert.deepEqual(wrong, [], message);
    }
}

const suite = new SpecSuite("css-fonts-4-palettes");
const probe = new ColorProbe();
const palettes = new Palettes();
const emoji = new Emoji();

suite.test("font-palette", "mixes the three palettes of the example of section 9.1", (runner) => {
    const rules = palettes.rule("override-colors: 0 oklch(85% 0.14 88), 1 oklch(62% 0.13 28), 2 oklch(32% 0.05 29.6)", "--warm")
        + palettes.rule("override-colors: 0 color(display-p3 0.89 0.89 0.76), 1 color(display-p3 0.75 0.55 0.55), 2 color(display-p3 0.508 0.435 0.422)", "--soft");
    const mixed = (entry) => palettes.layers(runner, "font-palette: palette-mix(dark 20%, --warm 45%, --soft)", rules, new ThreeColorFont(), entry);
    palettes.check(mixed(1), "#edd88f", "#ce6d66", "entries 0 and 1");
    palettes.check(mixed(2), "#edd88f", "#66433e", "entries 0 and 2");
});

suite.test("font-palette", "mixes any number of palettes, with percentages on either side (§9.1)", (runner) => {
    for (const [value, left, right] of [["palette-mix(in srgb, normal, dark, light)", "#aa5555", "#2b802b"],
        ["palette-mix(in srgb, 25% normal, dark)", "#4000bf", "#004000"], ["palette-mix(in srgb, normal, 75% dark)", "#4000bf", "#004000"],
        ["palette-mix(in srgb, normal calc(10% + 15%), dark)", "#4000bf", "#004000"], ["palette-mix(in srgb, light)", YELLOW, GRAY],
        ["PALETTE-MIX(IN SRGB, NORMAL, DARK)", "#800080", "#008000"]]) {
        palettes.check(palettes.layers(runner, "font-palette: " + value), left, right, value);
    }
});

suite.test("font-palette", "takes a hue interpolation method in palette-mix() (§9.1)", (runner) => {
    // The left entries are red and blue, 120 degrees apart one way and 240 the other.
    for (const [method, left] of [["in hsl", "#ff00ff"], ["in hsl shorter hue", "#ff00ff"], ["in hsl longer hue", GREEN], ["in hsl increasing hue", GREEN],
        ["in hsl decreasing hue", "#ff00ff"]]) {
        Expect.color(palettes.layers(runner, "font-palette: palette-mix(" + method + ", normal, dark)")[0].rgb, left, method);
    }
});

suite.test("font-palette", "rejects what the grammar of section 9.1 does not allow", (runner) => {
    for (const invalid of ["palette-mix()", "palette-mix(in srgb)", "palette-mix(in srgb,)", "palette-mix(in nowhere, normal, light)",
        "palette-mix(in srgb normal, light)", "palette-mix(in srgb, normal light)", "palette-mix(in srgb, normal 20% 30%, light)",
        "palette-mix(in srgb shorter hue, normal, light)", "palette-mix(in srgb, two, light)", "palette-mix(in srgb, inherit, light)",
        "palette-mix(in srgb, normal, light,)", "palette-mix(normal, light, in srgb)", "palette-mix(in srgb, normal 0.2, light)", "two", "none", "auto",
        "light normal", "--a --b", "2", "\"light\""]) {
        palettes.check(palettes.layers(runner, "font-palette: dark; font-palette: " + invalid), BLUE, BLACK, invalid);
    }
});

suite.test("font-palette", "computes a mix that equals one palette to its keyword or identifier (§9.1)", (runner) => {
    palettes.computed(runner, [["palette-mix(in srgb, dark)", "dark"], ["palette-mix(--p, --p)", "--p"], ["palette-mix(normal 100%, light 0%)", "normal"],
        ["palette-mix(light 0%, dark)", "dark"], ["palette-mix(palette-mix(light), light 20%)", "light"], ["dark", "dark"], ["--p", "--p"]]);
});

suite.test("font-palette", "leaves a font without color tables alone (§9.1)", (runner) => {
    const looks = (value) => {
        const glyphs = runner.render({ xml: "<r><a>abc</a></r>", css: palettes.rule("override-colors: 0 #ff00ff").replace("Layers", "Mono")
            + " a { display: block; color: #123456; font-palette: " + value + " }" }).page().of("glyph");
        glyphs.forEach((glyph) => Expect.color(glyph.color.rgb, "#123456", value));
        return glyphs.map((glyph) => [glyph.code, Math.round(glyph.x * 10)]);
    };
    for (const value of ["dark", "light", "--p", "palette-mix(dark, --p)"]) {
        assert.deepEqual(looks(value), looks("normal"), value);
    }
});

suite.test("@font-palette-values / base-palette", "reads light and dark as 0 when the font marks no palette (§9.2.2)", (runner) => {
    for (const value of ["light", "dark"]) {
        palettes.check(palettes.layers(runner, "font-palette: --p", palettes.rule("base-palette: " + value), new PlainPaletteFont()), RED, GREEN, value);
    }
});

suite.test("@font-palette-values / base-palette", "drops invalid values (§9.2.2)", (runner) => {
    for (const invalid of ["1.5", "none", "normal", "0 2", "two", "2px", "--q", "0,"]) {
        palettes.check(palettes.layers(runner, "font-palette: --p", palettes.rule("base-palette: 1; base-palette: " + invalid)), BLUE, BLACK, invalid);
    }
});

suite.test("@font-palette-values", "evaluates env() and the fallback of var() (§9.2)", (runner) => {
    for (const body of ["base-palette: env(no-such-variable, 1)", "base-palette: var(--no-such-property, 1)"]) {
        palettes.check(palettes.layers(runner, "font-palette: --p", palettes.rule(body)), BLUE, BLACK, body);
    }
    // The element has another value, but the rule belongs to the root.
    const rules = palettes.rule("override-colors: 0 var(--shade)") + " :root { --shade: #ff00ff }";
    palettes.check(palettes.layers(runner, "--shade: #000000; font-palette: --p", rules), "#ff00ff", GREEN, "var() on the root");
});

suite.test("@font-palette-values / override-colors", "drops the whole descriptor when one item is invalid (§9.2.3)", (runner) => {
    for (const invalid of ["0", "red", "-1 red", "0 red 1 blue", "0 red,", "0, red", "0 nocolor", "0 1 red", "0.5 red", "red 0", "1 blue, 0 canvastext",
        "1 blue, 0 color-mix(in srgb, currentcolor, red)", "none"]) {
        const rules = palettes.rule("override-colors: 0 #ff00ff; override-colors: " + invalid);
        palettes.check(palettes.layers(runner, "font-palette: --p", rules), "#ff00ff", GREEN, invalid);
    }
});

suite.test("@font-palette-values / override-colors", "takes colors of any space, translucent ones too (§9.2.3)", (runner) => {
    const [first, second] = ["oklch(0.63 0.12 105.7)", "color(display-p3 0.23 0.22 0.04)"];
    const expected = [first, second].map((color) => probe.painted(runner, "background: " + color).rgb);
    const found = palettes.layers(runner, "font-palette: --p", palettes.rule("base-palette: 0; override-colors: 0 " + first + ", 1 " + second));
    palettes.check(found, expected[0], expected[1], "Festival example");
    const half = palettes.layers(runner, "font-palette: --p", palettes.rule("override-colors: 0 rgb(255 0 255 / 50%)"))[0];
    Expect.color(half.rgb, "#ff00ff", "translucent color");
    Expect.near(half.alpha, 0.5, "alpha", 0.01);
});

suite.test("@font-palette-values", "applies one name to each family in its own way, as in the ToxicGreen example (§9.2)", (runner) => {
    const page = runner.render({
        xml: "<r><a>A</a><b>A</b><c>A</c></r>", files: { "layers.ttf": new ColorFont().build() },
        css: "@font-face { font-family: Bixxxa; src: url(layers.ttf) } @font-face { font-family: Bungeehee; src: url(layers.ttf) }"
            + " @font-face { font-family: Narrow; src: url(layers.ttf); unicode-range: U+42 }"
            + " @font-palette-values --ToxicGreen { font-family: Bixxxa; base-palette: 1; }"
            + " @font-palette-values --ToxicGreen { font-family: Bungeehee; base-palette: 2; override-colors: 1 lime; }"
            + " a, b, c { display: block; font-size: 100px; line-height: 100px; font-palette: --ToxicGreen }"
            + " a { font-family: Bixxxa } b { font-family: Bungeehee } c { font-family: Narrow, Bungeehee }"
    }).page();
    palettes.check(palettes.halves(page, 50), BLUE, BLACK, "first family");
    palettes.check(palettes.halves(page, 150), YELLOW, GREEN, "second family");
    palettes.check(palettes.halves(page, 250), YELLOW, GREEN, "family used by fallback");
});

suite.test("@font-palette-values", "applies to every face of the family (§9.2)", (runner) => {
    const page = runner.render({
        xml: "<r><a>A</a><b>A</b></r>", files: { "layers.ttf": new ColorFont().build(), "bold.ttf": new ColorFont("Bold").build() },
        css: "@font-face { font-family: Layers; src: url(layers.ttf) } @font-face { font-family: Layers; src: url(bold.ttf); font-weight: 700 } "
            + palettes.rule("base-palette: 1") + " a, b { display: block; font: 100px/100px Layers; font-palette: --p } b { font-weight: 700 }"
    }).page();
    palettes.check(palettes.halves(page, 50), BLUE, BLACK, "regular");
    palettes.check(palettes.halves(page, 150), BLUE, BLACK, "bold");
});

suite.test("@font-palette-values", "compares palette names exactly and family names without case (§9.2, §9.2.1)", (runner) => {
    const at = (rules) => palettes.layers(runner, "font-palette: --p", rules);
    palettes.check(at(palettes.rule("base-palette: 1", "--P")), RED, GREEN, "another palette name");
    for (const family of ["LAYERS", "\"layers\"", "Other, \"Layers\""]) {
        palettes.check(at("@font-palette-values --p { font-family: " + family + "; base-palette: 1 }"), BLUE, BLACK, family);
    }
    for (const prelude of ["", "--p --q", "--p, --q", "\"--p\""]) {
        palettes.check(at("@font-palette-values " + prelude + " { font-family: Layers; base-palette: 1 }"), RED, GREEN, "prelude " + prelude);
    }
});

suite.test("font-variant-emoji", "acts on every character of the Unicode list as its selectors do (§9.3)", (runner) => {
    const codes = UnicodeFiles.emojiSequenceBases();
    const font = new EmojiFont(codes);
    const text = codes.map(() => 2);
    const colored = emoji.drawn(runner, font, codes, "", EMOJI);
    emoji.same(emoji.drawn(runner, font, codes, "", TEXT), text, codes, "text selector");
    emoji.same(emoji.drawn(runner, font, codes, "font-variant-emoji: text"), text, codes, "text");
    emoji.same(emoji.drawn(runner, font, codes, "font-variant-emoji: emoji"), colored, codes, "emoji");
    assert.ok(colored.every((glyph) => glyph !== 2), "the two presentations differ");
});

suite.test("font-variant-emoji", "follows the Emoji_Presentation property with unicode (§9.3)", (runner) => {
    const codes = UnicodeFiles.emojiSequenceBases();
    const font = new EmojiFont(codes);
    const isEmoji = UnicodeFiles.emojiPresentation();
    const colored = emoji.drawn(runner, font, codes, "", EMOJI);
    emoji.same(emoji.drawn(runner, font, codes, "font-variant-emoji: unicode"), codes.map((code, i) => (isEmoji(code) ? colored[i] : 2)), codes, "unicode");
});

suite.test("font-variant-emoji", "draws one of the two presentations with normal, the same for equal text (§9.3)", (runner) => {
    const codes = UnicodeFiles.emojiSequenceBases();
    const font = new EmojiFont(codes);
    const colored = emoji.drawn(runner, font, codes, "", EMOJI);
    const normal = emoji.drawn(runner, font, codes, "font-variant-emoji: normal");
    // The glyph that the font gives to the character without a selector is its own presentation of it.
    const expected = codes.map((code, i) => ([1, 2, colored[i]].includes(normal[i]) ? normal[i] : "text or emoji presentation"));
    emoji.same(normal, expected, codes, "normal");
    emoji.same(emoji.drawn(runner, font, codes, ""), normal, codes, "the initial value");
    emoji.same(emoji.drawn(runner, font, codes, "font-variant-emoji: normal", TEXT), codes.map(() => 2), codes, "normal with the text selector");
});

suite.test("font-variant-emoji", "gives way to the selectors of the content (§9.3)", (runner) => {
    const codes = UnicodeFiles.emojiSequenceBases();
    const font = new EmojiFont(codes);
    const colored = emoji.drawn(runner, font, codes, "", EMOJI);
    for (const value of ["text", "emoji", "unicode"]) {
        emoji.same(emoji.drawn(runner, font, codes, "font-variant-emoji: " + value, TEXT), codes.map(() => 2), codes, value + " with the text selector");
        emoji.same(emoji.drawn(runner, font, codes, "font-variant-emoji: " + value, EMOJI), colored, codes, value + " with the emoji selector");
    }
});

suite.test("font-variant-emoji", "has no effect on characters out of the Unicode list (§9.3)", (runner) => {
    // The font has sequences for these characters too, so an appended selector would change their glyph.
    const codes = [0x41, 0x61, 0x3b1, 0x2200, 0x2703, 0x1f600, 0x1f680, 0x1f9d0];
    assert.ok(codes.every((code) => !UnicodeFiles.emojiSequenceBases().includes(code)), "none of them is in the list");
    const font = new EmojiFont(codes);
    const plain = emoji.drawn(runner, font, codes, "font-variant-emoji: normal");
    for (const value of ["text", "emoji", "unicode"]) {
        emoji.same(emoji.drawn(runner, font, codes, "font-variant-emoji: " + value), plain, codes, value);
    }
});

suite.test("font-variant-emoji", "does not consider the emoji extension of the language (§9.3)", (runner) => {
    const codes = [0x231a, 0x2600, 0x2764, 0x1f6cb];
    const font = new EmojiFont(codes);
    for (const value of ["normal", "text", "emoji", "unicode"]) {
        const css = "font-variant-emoji: " + value;
        const plain = emoji.drawn(runner, font, codes, css);
        for (const language of ["en-u-em-emoji", "en-u-em-text"]) {
            emoji.same(emoji.drawn(runner, font, codes, css, undefined, language), plain, codes, value + " in " + language);
        }
    }
});

suite.test("font-variant-emoji", "draws a selector that no font has with the font of its character, or not at all (§9.3)", (runner) => {
    const page = runner.render({
        xml: "<r><a>\u2A00\uFE0E</a></r>",
        css: (folder) => "@font-face { font-family: Math; src: url(" + CaseRunner.fontUrl(folder, "NotoSansMath-Regular.ttf")
            + ") } a { display: block; font-family: Math, Mono, Sans }"
    }).page();
    assert.deepEqual([...new Set(page.of("glyph").map((glyph) => /Math/.test(glyph.font)))], [true]);
});

suite.test("font-variant-emoji", "takes one of its four keywords (§9.3)", (runner) => {
    const font = new EmojiFont([0x2764]);
    for (const invalid of ["auto", "none", "text emoji", "emoji emoji", "\"emoji\"", "color"]) {
        const css = "font-variant-emoji: text; font-variant-emoji: " + invalid;
        assert.deepEqual(emoji.drawn(runner, font, [0x2764], css), [2], invalid);
    }
});
