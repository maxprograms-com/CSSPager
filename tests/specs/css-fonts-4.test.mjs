/*******************************************************************************
 * Copyright (c) 2026 Maxprograms.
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
import { Expect } from "../support/Expect.mjs";
import { FeatureFont } from "../support/FeatureFont.mjs";
import { CodesFont, ForegroundFont, KernFont, OpticalFont, PlainPaletteFont, TaggedFont } from "../support/FontVariants.mjs";
import { CaseRunner, SpecSuite } from "../support/SpecSuite.mjs";

const MONO = "NotoSansMono-VariableFont_wdth,wght.ttf";

class Fonts {
    page(runner, css, content = "abc", extra = "") {
        return runner.render({
            xml: "<r><a>" + content + "</a></r>",
            css: (folder) => "@font-face { font-family: Math; src: url(" + CaseRunner.fontUrl(folder, "NotoSansMath-Regular.ttf") + ") } "
                + "a { display: block; font-family: Sans; " + css + " } " + extra
        }).page();
    }

    glyphs(page) {
        return page.of("glyph").filter((glyph) => glyph.text.trim() !== "");
    }

    shapes(runner, css, content, extra) {
        // Glyph numbers, fonts, sizes and positions together identify what is drawn and where.
        return JSON.stringify(this.glyphs(this.page(runner, css, content, extra)).map((glyph) => [glyph.font, glyph.code, Math.round(glyph.size * 10),
            Math.round(glyph.x * 10), Math.round(glyph.y * 10)]));
    }

    font(runner, css, content) {
        return this.glyphs(this.page(runner, css, content))[0].font;
    }

    own(runner, font, css, content = "A", extra = "", face = "") {
        return this.glyphs(runner.render({
            xml: "<r><a>" + content + "</a></r>", files: { "own.ttf": font.build() },
            css: "@font-face { font-family: Own; src: url(own.ttf); " + face + " } a { display: block; font-family: Own; font-size: 100px;"
                + " line-height: 100px; " + css + " } " + extra
        }).page());
    }

    advance(runner, font, css, content, extra, face) {
        return this.own(runner, font, css, content, extra, face)[0].width;
    }

    faces(runner, list, css, content = "abc") {
        return this.glyphs(runner.render({
            xml: "<r><a>" + content + "</a></r>",
            css: (folder) => list.map(([file, descriptors, family = "F"]) => "@font-face { font-family: " + family + "; src: url(\""
                + CaseRunner.fontUrl(folder, file) + "\"); " + descriptors + " }").join("\n")
                + "\na { display: block; font-family: F; " + css + " }"
        }).page());
    }

    cjk(runner, css, xml) {
        return runner.render({
            xml, css: (folder) => "@font-face { font-family: J; src: url(" + CaseRunner.fontUrl(folder, "NotoSansCJKjp-Regular.otf")
                + ") } a { display: block; font-family: J; font-size: 100px; line-height: 100px; " + css + " }"
        }).page();
    }

    layers(runner, css, extra = "", font = new ColorFont()) {
        const page = runner.render({
            xml: "<r><a>A</a></r>", files: { "layers.ttf": font.build() },
            css: "@font-face { font-family: Layers; src: url(layers.ttf) } a { display: block; margin: 100px; font-family: Layers; font-size: 100px;"
                + " line-height: 100px; " + css + " } " + extra
        }).page();
        return [[130, 150], [170, 150]].map(([x, y]) => {
            const glyph = this.glyphs(page).filter((item) => x >= item.box.x0 && x < item.box.x1).pop();
            const painted = page.colorAt(x, y);
            return painted.join() === "1,1,1" && glyph !== undefined ? glyph.color.rgb : painted;
        });
    }
}

const suite = new SpecSuite("css-fonts-4");
const fonts = new Fonts();

suite.test("font-family", "uses the first family that has the character", (runner) => {
    assert.match(fonts.font(runner, "font-family: Mono"), /Mono/, "first");
    assert.match(fonts.font(runner, "font-family: Missing, Mono"), /Mono/, "skips an unknown family");
    assert.match(fonts.font(runner, "font-family: \"Mono\""), /Mono/, "quoted");
    assert.match(fonts.font(runner, "font-family: Mono, Math", "\u2200"), /Mono|Math/, "per character");
    assert.match(fonts.font(runner, "font-family: Sans, Math", "\u2A00"), /Math/, "fallback for a missing character");
});

suite.test("font-family", "reads family names as section 2.1.1 writes them", (runner) => {
    const named = (family, value) => runner.render({
        xml: "<r><a>abc</a></r>",
        css: (folder) => "@font-face { font-family: \"" + family + "\"; src: url(" + CaseRunner.fontUrl(folder, "NotoSansMath-Regular.ttf")
            + ") } a { display: block; font-family: Sans; font-family: " + value + " }"
    }).page().of("glyph")[0].font;
    // A sequence of identifiers is joined by single spaces.
    assert.match(named("Two Words", "Two    Words"), /Math/, "identifiers");
    for (const keyword of ["sans-serif", "default", "initial", "inherit"]) {
        assert.match(named(keyword, "\"" + keyword + "\""), /Math/, "quoted " + keyword);
    }
    for (const invalid of ["Red/Black, Two Words", "\"Two\" Words", "Two Words!", "Two Words@foo", "#POUND, Two Words", "Two Words 5-0",
        "default, Two Words"]) {
        assert.doesNotMatch(named("Two Words", invalid), /Math/, "invalid: " + invalid);
    }
});

suite.test("font-family", "maps the generic families to fonts of their category", (runner) => {
    const at = (family, content) => fonts.page(runner, "font-family: " + family, content);
    const names = ["serif", "sans-serif", "monospace"].map((family) => fonts.glyphs(at(family, "abc"))[0].font);
    assert.equal(new Set(names).size, 3, "three different fonts: " + names.join());
    Expect.near(at("monospace", "iiii").find("iiii").width, at("monospace", "WWWW").find("WWWW").width, "fixed pitch");
    assert.equal(fonts.glyphs(at("MONOSPACE", "abc"))[0].font, names[2], "keywords ignore case");
    assert.equal(fonts.font(runner, "font-family: Missing, monospace"), names[2], "generic fallback");
});

suite.test("font-weight", "takes math functions", (runner) => {
    assert.match(fonts.font(runner, "font-weight: calc(400 + 300)"), /Bold/, "calc");
    assert.doesNotMatch(fonts.font(runner, "font-weight: calc(200 * 2)"), /Bold/, "calc");
});

suite.test("font-style", "treats oblique 0deg as upright", (runner) => {
    const glyph = fonts.glyphs(fonts.page(runner, "font-style: oblique 0deg"))[0];
    assert.doesNotMatch(glyph.font, /Italic/, "face");
    Expect.near(glyph.matrix[2], 0, "no slant", 0.001);
});

suite.test("font", "accepts a system font keyword alone and resets the longhands", (runner) => {
    for (const keyword of ["caption", "icon", "menu", "message-box", "small-caption", "status-bar"]) {
        assert.equal(fonts.shapes(runner, "font-variant-caps: small-caps; font: " + keyword, "abc"), fonts.shapes(runner, "font: " + keyword, "abc"),
            keyword);
    }
});

suite.test("font-synthesis", "rejects none combined with another value or a repeated value", (runner) => {
    for (const invalid of ["none weight", "weight weight", "style oblique-only"]) {
        const glyph = fonts.glyphs(fonts.page(runner, "font-family: Math; font-weight: bold; font-synthesis: none; font-synthesis: " + invalid))[0];
        assert.equal(glyph.mode, 0, invalid);
    }
});

suite.test("font-variant-ligatures", "rejects two values of one group", (runner) => {
    const count = (value) => fonts.glyphs(fonts.page(runner, "font-variant-ligatures: none; font-variant-ligatures: " + value, "ffi")).length;
    for (const invalid of ["common-ligatures no-common-ligatures", "contextual no-contextual", "historical-ligatures no-historical-ligatures",
        "discretionary-ligatures no-discretionary-ligatures", "normal contextual", "none contextual"]) {
        assert.equal(count(invalid), 3, invalid);
    }
});

suite.test("font-size", "sets the size", (runner) => {
    const size = (value) => fonts.glyphs(fonts.page(runner, "font-size: " + value))[0].size;
    // Section 2.5.1 scales each keyword from medium.
    for (const [value, expected] of [["30px", 30], ["15pt", 20], ["2em", 40], ["150%", 30], ["2rem", 40], ["xx-small", 9.6], ["x-small", 12],
        ["small", 16 * 8 / 9], ["medium", 16], ["large", 19.2], ["x-large", 24], ["xx-large", 32], ["xxx-large", 48]]) {
        Expect.near(size(value), expected, value, 0.3);
    }
    // The parent has 20px, not a keyword size, and the ratio "should be around 1.2-1.5".
    const larger = size("larger");
    assert.ok(larger >= 23.9 && larger <= 30.1, "larger: " + larger);
    const smaller = size("smaller");
    assert.ok(smaller >= 13.2 && smaller <= 16.8, "smaller: " + smaller);
    Expect.near(size("30px; font-size: -1px"), 30, "negative length");
    Expect.near(size("30px; font-size: -10%"), 30, "negative percentage");
});

suite.test("font-weight", "selects the face by weight", (runner) => {
    for (const value of ["bold", "700", "900", "600"]) {
        assert.match(fonts.font(runner, "font-weight: " + value), /Bold/, value);
    }
    for (const value of ["normal", "400", "500", "100"]) {
        assert.doesNotMatch(fonts.font(runner, "font-weight: " + value), /Bold/, value);
    }
});

suite.test("font-weight", "takes numbers from 1 to 1000 only", (runner) => {
    const bold = (value) => /Bold/.test(fonts.font(runner, value));
    assert.equal(bold("font-weight: 1"), false, "1");
    assert.equal(bold("font-weight: 1000"), true, "1000");
    for (const invalid of ["0", "1001", "-700"]) {
        assert.equal(bold("font-weight: bold; font-weight: " + invalid), true, "invalid " + invalid);
        assert.equal(bold("font-weight: normal; font-weight: " + invalid), false, "invalid " + invalid);
    }
});

suite.test("font-weight", "resolves bolder and lighter with the chart of section 2.2.1", (runner) => {
    const bold = (inherited, value) => /Bold/.test(fonts.glyphs(runner.render({
        xml: "<r><a><b>x</b></a></r>",
        css: "a { display: block; font-family: Sans; font-weight: " + inherited + " } b { font-weight: " + value + " }"
    }).page())[0].font);
    for (const [inherited, value, expected] of [[99, "bolder", false], [349, "bolder", false], [350, "bolder", true], [549, "bolder", true],
        [99, "lighter", false], [549, "lighter", false], [550, "lighter", false], [749, "lighter", false], [750, "lighter", true],
        [900, "lighter", true], [900, "bolder", true]]) {
        assert.equal(bold(inherited, value), expected, value + " from " + inherited);
    }
});

suite.test("font-width", "maps each keyword to its percentage", (runner) => {
    const advance = (value) => fonts.page(runner, "font-family: Mono; font-size: 100px; font-width: " + value).find("abc").width;
    for (const [keyword, percentage] of [["ultra-condensed", "50%"], ["extra-condensed", "62.5%"], ["condensed", "75%"],
        ["semi-condensed", "87.5%"], ["normal", "100%"], ["semi-expanded", "112.5%"], ["expanded", "125%"], ["extra-expanded", "150%"],
        ["ultra-expanded", "200%"]]) {
        Expect.near(advance(keyword), advance(percentage), keyword);
    }
    Expect.near(advance("condensed; font-width: -50%"), advance("condensed"), "negative percentages are invalid");
});

suite.test("font-style", "selects the italic face", (runner) => {
    assert.match(fonts.font(runner, "font-style: italic"), /Italic/, "italic");
    // Section 5.2 shears the upright face for oblique before it looks at italic faces.
    const sheared = fonts.glyphs(fonts.page(runner, "font-style: oblique"))[0];
    assert.doesNotMatch(sheared.font, /Italic/, "oblique is synthesized when allowed");
    assert.ok(Math.abs(sheared.matrix[2]) > 0.01, "slanted");
    assert.match(fonts.font(runner, "font-style: oblique; font-synthesis-style: none"), /Italic/, "oblique falls back to italic");
    assert.doesNotMatch(fonts.font(runner, "font-style: normal"), /Italic/, "normal");
    for (const invalid of ["oblique 91deg", "oblique -91deg"]) {
        assert.match(fonts.font(runner, "font-style: italic; font-style: " + invalid), /Italic/, "invalid " + invalid);
    }
});

suite.test("font-width", "selects a narrower or wider design", (runner) => {
    const advance = (value) => fonts.page(runner, "font-family: Mono; font-width: " + value).find("abc").width;
    Expect.near(advance("normal"), 36, "normal");
    assert.ok(advance("condensed") < 35, "condensed");
    assert.ok(advance("50%") <= advance("condensed"), "percentage");
});

suite.test("font", "sets the font longhands", (runner) => {
    const page = fonts.page(runner, "font: italic bold 30px/50px Sans", "ab cd", "a { width: 40px }");
    assert.match(fonts.glyphs(page)[0].font, /BoldItalic/, "style and weight");
    Expect.near(fonts.glyphs(page)[0].size, 30, "size");
    Expect.near(page.lines()[1].y - page.lines()[0].y, 50, "line height");
    assert.doesNotMatch(fonts.font(runner, "font-weight: bold; font: 20px Sans"), /Bold/, "weight reset");
});

suite.test("font", "resets the longhands it cannot set and leaves font synthesis alone", (runner) => {
    const count = fonts.glyphs(fonts.page(runner, "font-variant-ligatures: none; font: 20px Sans", "ffi")).length;
    assert.ok(count < 3, "ligatures are reset");
    const kept = fonts.glyphs(fonts.page(runner, "font-synthesis-weight: none; font: bold 20px Math"))[0];
    assert.equal(kept.mode, 0, "font-synthesis-weight is not reset");
});

suite.test("font", "rejects what the grammar of section 2.7 does not allow", (runner) => {
    for (const invalid of ["20px", "Sans", "all-small-caps 20px Sans", "75% 20px Sans", "bold Sans 20px"]) {
        const glyph = fonts.glyphs(fonts.page(runner, "font-size: 30px; font: " + invalid))[0];
        Expect.near(glyph.size, 30, "size kept: " + invalid);
        assert.doesNotMatch(glyph.font, /Bold/, invalid);
    }
});

suite.test("font", "reads a system font keyword as a family name after the first position", (runner) => {
    const glyph = runner.render({
        xml: "<r><a>abc</a></r>",
        css: (folder) => "@font-face { font-family: menu; src: url(" + CaseRunner.fontUrl(folder, "NotoSansMath-Regular.ttf") + ") } "
            + "a { display: block; font: large menu }"
    }).page().of("glyph")[0];
    assert.match(glyph.font, /Math/);
    Expect.near(glyph.size, 19.2, "size");
});

suite.test("font-kerning", "applies or suppresses kerning", (runner) => {
    const width = (value) => fonts.page(runner, "font-size: 100px; font-kerning: " + value, "AV").find("AV").width;
    assert.ok(width("normal") < width("none") - 1, "kerned pairs are closer");
    Expect.near(width("auto"), width("normal"), "auto");
});

suite.test("font-variant-ligatures", "turns ligatures on and off", (runner) => {
    const count = (value) => fonts.glyphs(fonts.page(runner, "font-variant-ligatures: " + value, "ffi")).length;
    assert.ok(count("normal") < 3, "normal");
    assert.equal(count("none"), 3, "none");
    assert.equal(count("no-common-ligatures"), 3, "no common");
    assert.ok(count("common-ligatures") < 3, "common");
});

suite.test("font-variant-caps", "uses small capital forms", (runner) => {
    const at = (value, content) => fonts.shapes(runner, "font-variant-caps: " + value, content);
    for (const value of ["small-caps", "all-small-caps", "petite-caps", "all-petite-caps", "unicase", "titling-caps"]) {
        const page = fonts.page(runner, "font-variant-caps: " + value, "Ab");
        assert.equal(fonts.glyphs(page).length, 2, value);
    }
    assert.notEqual(at("small-caps", "abc"), at("normal", "abc"), "small caps change lower case");
    assert.equal(at("small-caps", "ABC"), at("normal", "ABC"), "not upper case");
    assert.notEqual(at("all-small-caps", "ABC"), at("normal", "ABC"), "all small caps");
});

suite.test("font-variant-numeric", "chooses the number forms", (runner) => {
    const at = (value) => fonts.shapes(runner, "font-variant-numeric: " + value, "1/2 10");
    for (const value of ["oldstyle-nums", "diagonal-fractions", "slashed-zero"]) {
        assert.notEqual(at(value), at("normal"), value);
    }
    const widths = (value) => fonts.page(runner, "font-variant-numeric: " + value, "1111").find("1111").width;
    Expect.near(widths("tabular-nums"), fonts.page(runner, "font-variant-numeric: tabular-nums", "0000").find("0000").width, "tabular digits are even");
});

suite.test("font-variant-position", "uses subscript and superscript forms", (runner) => {
    const at = (value) => fonts.shapes(runner, "font-variant-position: " + value, "2");
    assert.notEqual(at("sub"), at("normal"), "sub");
    assert.notEqual(at("super"), at("normal"), "super");
    assert.notEqual(at("sub"), at("super"), "they differ");
});

suite.test("font-variant-caps", "follows the fallbacks of section 6.6", (runner) => {
    const at = (css) => fonts.shapes(runner, css, "Abc");
    assert.equal(at("font-variant-caps: small-caps; font-feature-settings: \"smcp\" 0"), at(""), "feature turned off, nothing synthesized");
    assert.equal(at("font-variant-caps: petite-caps"), at("font-variant-caps: small-caps"), "no petite capitals in the font");
    assert.equal(at("font-variant-caps: all-petite-caps"), at("font-variant-caps: all-small-caps"), "no petite capitals at all");
});

suite.test("font-variant-numeric", "rejects two values of one group", (runner) => {
    const at = (value) => fonts.shapes(runner, "font-variant-numeric: " + value, "1/2 10");
    for (const invalid of ["lining-nums oldstyle-nums", "proportional-nums tabular-nums", "diagonal-fractions stacked-fractions",
        "normal slashed-zero"]) {
        assert.equal(at("oldstyle-nums; font-variant-numeric: " + invalid), at("oldstyle-nums"), invalid);
    }
});

suite.test(["font-variant-position", "font-synthesis-position"], "synthesizes a form the font lacks and does not nest it", (runner) => {
    const glyphs = (xml) => runner.render({
        xml, files: { "features.ttf": new FeatureFont().build() },
        css: "@font-face { font-family: F; src: url(features.ttf) } a { display: block; font-family: F; font-size: 100px }"
            + " b { font-variant-position: super }"
    }).page().of("glyph");
    const [base, raised] = glyphs("<r><a>A<b>A</b></a></r>");
    assert.ok(raised.size < base.size, "smaller");
    assert.ok(raised.y < base.y, "raised");
    const nested = glyphs("<r><a>A<b><b>A</b></b></a></r>")[1];
    Expect.near(nested.size, raised.size, "not cumulative in size");
    Expect.near(nested.y, raised.y, "not cumulative in position");
});

suite.test("font-variant-east-asian", "chooses East Asian forms", (runner) => {
    const at = (value) => runner.render({
        xml: "<r xml:lang=\"ja\"><a>\u8FBB\u3002A</a></r>", css: (folder) => "@font-face { font-family: J; src: url("
            + CaseRunner.fontUrl(folder, "NotoSansCJKjp-Regular.otf") + ") } a { display: block; font-family: J; font-variant-east-asian: " + value + " }"
    }).page().of("glyph").map((glyph) => glyph.code).join();
    assert.notEqual(at("jis78"), at("normal"), "jis78");
    assert.notEqual(at("full-width"), at("proportional-width"), "widths");
});

suite.test("font-variant-east-asian", "rejects two variants or two widths", (runner) => {
    const at = (value) => JSON.stringify(runner.render({
        xml: "<r xml:lang=\"ja\"><a>\u8FBB\u3002A</a></r>", css: (folder) => "@font-face { font-family: J; src: url("
            + CaseRunner.fontUrl(folder, "NotoSansCJKjp-Regular.otf") + ") } a { display: block; font-family: J; font-variant-east-asian: " + value + " }"
    }).page().of("glyph").map((glyph) => [glyph.code, Math.round(glyph.width * 10)]));
    for (const invalid of ["jis78 jis83", "full-width proportional-width", "normal ruby"]) {
        assert.equal(at("jis78; font-variant-east-asian: " + invalid), at("jis78"), invalid);
    }
});

suite.test("font-variant-alternates", "turns alternate forms on", (runner) => {
    const width = (value) => runner.render({
        xml: "<r><a>A</a></r>", files: { "features.ttf": new FeatureFont().build() },
        css: "@font-face { font-family: F; src: url(features.ttf) } a { display: block; font-family: F; font-size: 100px; font-variant-alternates: "
            + value + " }"
    }).page().of("glyph")[0].width;
    // The plain A advances 350 units and its historical form 900.
    Expect.near(width("normal"), 35, "normal");
    Expect.near(width("historical-forms"), 90, "historical forms");
    Expect.near(width("historical-forms; font-variant-alternates: ancient"), 90, "invalid value");
});

suite.test("font-variant-emoji", "acts as the variation selector it stands for", (runner) => {
    const at = (value, content) => fonts.shapes(runner, "font-family: Sans, Math; font-variant-emoji: " + value, content);
    // U+2764 takes part in emoji presentation sequences and is text by default.
    assert.equal(at("text", "\u2764"), at("normal", "\u2764\uFE0E"), "text");
    assert.equal(at("emoji", "\u2764"), at("normal", "\u2764\uFE0F"), "emoji");
    assert.equal(at("unicode", "\u2764"), at("normal", "\u2764\uFE0E"), "text presentation by default");
    assert.equal(at("emoji", "\u2764\uFE0E"), at("normal", "\u2764\uFE0E"), "a selector in the content wins");
    assert.equal(at("text", "\u2764\uFE0F"), at("normal", "\u2764\uFE0F"), "a selector in the content wins");
    for (const value of ["text", "emoji", "unicode"]) {
        assert.equal(at(value, "abc"), at("normal", "abc"), "no effect on other characters: " + value);
    }
});

suite.test("font-variant", "sets the variant longhands", (runner) => {
    assert.equal(fonts.shapes(runner, "font-variant: small-caps", "abc"), fonts.shapes(runner, "font-variant-caps: small-caps", "abc"), "caps");
    assert.equal(fonts.glyphs(fonts.page(runner, "font-variant: none", "ffi")).length, 3, "none turns ligatures off");
    assert.equal(fonts.shapes(runner, "font-variant-caps: small-caps; font-variant: normal", "abc"), fonts.shapes(runner, "", "abc"), "reset");
});

suite.test("font-feature-settings", "turns OpenType features on and off", (runner) => {
    const at = (value) => fonts.shapes(runner, "font-feature-settings: " + value, "abc");
    assert.equal(at("\"smcp\""), fonts.shapes(runner, "font-variant-caps: small-caps", "abc"), "smcp");
    assert.equal(at("\"smcp\" off"), at("normal"), "off");
    assert.equal(fonts.glyphs(fonts.page(runner, "font-feature-settings: \"liga\" 0", "ffi")).length, 3, "liga 0");
});

suite.test("font-feature-settings", "reads feature tag values as section 6.12 writes them", (runner) => {
    const at = (value) => fonts.shapes(runner, "font-feature-settings: " + value, "abc");
    const on = at("\"smcp\"");
    assert.notEqual(on, at("normal"), "the feature does something");
    for (const same of ["\"smcp\" 1", "\"smcp\" on", "'smcp' off, 'smcp' on"]) {
        assert.equal(at(same), on, same);
    }
    for (const off of ["\"smcp\" 0", "'smcp' on, 'smcp' off"]) {
        assert.equal(at(off), at("normal"), off);
    }
    for (const invalid of ["\"smcp\" \"onum\"", "\"smcpx\" off", "\"smc\"", "smcp off", "\"smcp\" -1"]) {
        assert.equal(at("\"smcp\"; font-feature-settings: " + invalid), on, "invalid " + invalid);
    }
});

suite.test("font-variant", "leaves the low-level settings alone and rejects conflicting values", (runner) => {
    const at = (css) => fonts.shapes(runner, css, "abc");
    const caps = at("font-variant-caps: small-caps");
    assert.equal(at("font-feature-settings: \"smcp\"; font-variant: normal"), caps, "feature settings are not reset");
    for (const invalid of ["small-caps all-small-caps", "none small-caps", "normal small-caps", "sub super"]) {
        assert.equal(at("font-variant: small-caps; font-variant: " + invalid), caps, invalid);
    }
});

suite.test("font-feature-settings", "is applied after font-variant", (runner) => {
    const at = (css) => fonts.shapes(runner, css, "abc");
    assert.equal(at("font-variant-caps: small-caps; font-feature-settings: \"smcp\" 0"), at(""), "off wins");
    assert.equal(at("font-variant-caps: normal; font-feature-settings: \"smcp\""), at("font-variant-caps: small-caps"), "on wins");
});

suite.test("font-language-override", "chooses the language system used for shaping", (runner) => {
    // Turkish does not ligate f with i.
    const count = (value) => fonts.glyphs(fonts.page(runner, "font-language-override: " + value, "fi")).length;
    assert.equal(count("normal"), 1, "normal");
    assert.equal(count("\"TRK\""), 2, "Turkish");
    assert.equal(count("\"TRK \""), 2, "a short tag is padded with spaces");
    assert.equal(count("\"trk\""), 1, "tags are case-sensitive, and an unknown one has no effect");
    assert.equal(count("normal; font-language-override: TRK"), 1, "the tag must be a string");
});

suite.test("font-variation-settings", "sets variation axes", (runner) => {
    const advance = (value) => fonts.page(runner, "font-family: Mono; font-variation-settings: " + value).find("abc").width;
    Expect.near(advance("normal"), 36, "normal");
    const narrow = advance("\"wdth\" 62.5");
    assert.ok(narrow < 33, "width axis");
    Expect.near(advance("\"wdth\" 10"), narrow, "clamped to the range of the font");
    Expect.near(advance("\"wdth\" 100, \"wdth\" 62.5"), narrow, "the last value of an axis wins");
    for (const invalid of ["wdth 100", "\"wdth\"", "\"wd\" 100", "\"wdth\" 100 \"wght\" 400"]) {
        Expect.near(advance("\"wdth\" 62.5; font-variation-settings: " + invalid), narrow, "invalid " + invalid);
    }
});

suite.test("font-optical-sizing", "has no effect on a font without an optical size axis", (runner) => {
    assert.equal(fonts.shapes(runner, "font-optical-sizing: none", "abc"), fonts.shapes(runner, "font-optical-sizing: auto", "abc"));
});

suite.test("font-synthesis-weight", "allows or forbids a synthesized bold", (runner) => {
    const emboldened = (value) => {
        const glyph = fonts.glyphs(fonts.page(runner, "font-family: Math; font-weight: bold; font-synthesis-weight: " + value))[0];
        return glyph.mode === 2;
    };
    assert.equal(emboldened("auto"), true, "auto");
    assert.equal(emboldened("none"), false, "none");
});

suite.test("font-synthesis-style", "allows or forbids a synthesized slant", (runner) => {
    const slanted = (value) => Math.abs(fonts.glyphs(fonts.page(runner, "font-family: Math; font-style: italic; font-synthesis-style: " + value))[0]
        .matrix[2]) > 0.01;
    assert.equal(slanted("auto"), true, "auto");
    assert.equal(slanted("none"), false, "none");
});

suite.test(["font-synthesis-style", "font-synthesis"], "does not use oblique-only synthesis for italic", (runner) => {
    const slant = (css) => Math.abs(fonts.glyphs(fonts.page(runner, "font-family: Math; " + css))[0].matrix[2]);
    for (const property of ["font-synthesis-style: oblique-only", "font-synthesis: oblique-only"]) {
        Expect.near(slant("font-style: italic; " + property), 0, "italic, " + property, 0.01);
        assert.ok(slant("font-style: oblique; " + property) > 0.01, "oblique, " + property);
    }
});

suite.test("font-synthesis-small-caps", "allows or forbids synthesized small capitals", (runner) => {
    const at = (value) => fonts.shapes(runner, "font-family: Mono; font-variant-caps: small-caps; font-synthesis-small-caps: " + value, "abc");
    assert.notEqual(at("auto"), at("none"), "auto draws smaller capitals");
    assert.equal(at("none"), fonts.shapes(runner, "font-family: Mono", "abc"), "none leaves lower case");
});

suite.test("font-synthesis-position", "allows or forbids synthesized positions", (runner) => {
    const at = (value) => fonts.shapes(runner, "font-family: Mono; font-variant-position: super; font-synthesis-position: " + value, "a");
    assert.notEqual(at("auto"), at("none"), "auto");
    assert.equal(at("none"), fonts.shapes(runner, "font-family: Mono", "a"), "none");
});

suite.test("font-synthesis", "lists what may be synthesized", (runner) => {
    const glyph = (value) => fonts.glyphs(fonts.page(runner, "font-family: Math; font-weight: bold; font-style: italic; font-synthesis: " + value))[0];
    assert.equal(glyph("none").mode, 0, "no bold");
    Expect.near(glyph("none").matrix[2], 0, "no slant");
    assert.equal(glyph("weight").mode, 2, "weight only");
    Expect.near(glyph("weight").matrix[2], 0, "weight only keeps upright");
    assert.ok(Math.abs(glyph("style").matrix[2]) > 0.01, "style only");
});

suite.test("font-palette", "chooses the colors of a color font", (runner) => {
    const at = (value, extra) => fonts.layers(runner, "font-palette: " + value, extra);
    const check = (found, left, right, message) => {
        Expect.color(found[0], left, message + " left");
        Expect.color(found[1], right, message + " right");
    };
    check(at("normal"), "#ff0000", "#00ff00", "normal");
    check(at("dark"), "#0000ff", "#000000", "dark");
    check(at("light"), "#ffff00", "#808080", "light");
    check(at("--two", "@font-palette-values --two { font-family: Layers; base-palette: 1 }"), "#0000ff", "#000000", "palette values");
    check(at("--unknown"), "#ff0000", "#00ff00", "unknown name");
});

suite.test("font-palette", "interpolates palettes with palette-mix()", (runner) => {
    const rule = "@font-palette-values --two { font-family: Layers; base-palette: 1 }";
    const check = (value, left, right) => {
        const found = fonts.layers(runner, "font-palette: " + value, rule);
        Expect.color(found[0], left, value + " left");
        Expect.color(found[1], right, value + " right");
    };
    // Palette 0 is red and green, palette 1 is blue and black.
    check("palette-mix(in srgb, normal, --two)", "#800080", "#008000");
    check("palette-mix(in srgb, normal 25%, dark)", "#4000bf", "#004000");
    check("palette-mix(in srgb, normal 100%, --two 0%)", "#ff0000", "#00ff00");
    check("palette-mix(in srgb, dark)", "#0000ff", "#000000");
    check("palette-mix(in srgb, palette-mix(in srgb, normal, --two) 100%, light 0%)", "#800080", "#008000");
    check("dark; font-palette: palette-mix(in srgb, normal 101%, light)", "#0000ff", "#000000");
    check("dark; font-palette: palette-mix(in srgb, normal -10%, light)", "#0000ff", "#000000");
    check("palette-mix(in srgb, normal 80%, --two 80%)", "#800080", "#008000");
});

suite.test("font-palette", "mixes in oklab by default and keeps a short sum of percentages as transparency (§9.1)", (runner) => {
    const rule = "@font-palette-values --two { font-family: Layers; base-palette: 1 }";
    const left = (value) => fonts.layers(runner, "font-palette: " + value, rule)[0];
    Expect.color(left("palette-mix(normal, --two)"), left("palette-mix(in oklab, normal, --two)"), "default method");
    assert.notDeepEqual(left("palette-mix(normal, --two)"), left("palette-mix(in srgb, normal, --two)"), "not srgb");
    const page = runner.render({
        xml: "<r><a>A</a></r>", files: { "layers.ttf": new ColorFont().build() },
        css: "@font-face { font-family: Layers; src: url(layers.ttf) } a { display: block; font-family: Layers; font-size: 100px;"
            + " font-palette: palette-mix(in srgb, normal 25%, --two 25%) } " + rule
    }).page();
    const painted = page.records.filter((record) => record.kind === "fill" || (record.kind === "glyph" && record.mode !== 3));
    assert.ok(painted.some((record) => Math.abs(record.alpha * record.groupAlpha - 0.5) < 0.01), "half opaque");
});

suite.test("font-palette", "paints color index 0xFFFF with the color property (§9.1)", (runner) => {
    const found = fonts.layers(runner, "color: #123456", "", new ForegroundFont());
    Expect.color(found[0], "#123456", "foreground layer");
    Expect.color(found[1], "#00ff00", "palette layer");
    const dark = fonts.layers(runner, "color: #123456; font-palette: dark", "", new ForegroundFont());
    Expect.color(dark[0], "#123456", "not a palette entry");
});

suite.test("font-palette", "reads light and dark as normal when the font marks no palette (§9.1)", (runner) => {
    for (const value of ["light", "dark"]) {
        const found = fonts.layers(runner, "font-palette: " + value, "", new PlainPaletteFont());
        Expect.color(found[0], "#ff0000", value + " left");
        Expect.color(found[1], "#00ff00", value + " right");
    }
});

suite.test("font-family", "always matches the generic families that cover all of Unicode (§2.1)", (runner) => {
    const used = (family) => fonts.glyphs(runner.render({
        xml: "<r><a>abc</a></r>", css: "a { display: block; font-family: " + family + ", Mono }"
    }).page())[0].font;
    for (const family of ["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "math"]) {
        assert.doesNotMatch(used(family), /NotoSansMono/, family);
    }
});

suite.test("font-family", "parses the script specific generic families (§2.1.2)", (runner) => {
    for (const name of ["fangsong", "kai", "khmer-mul", "nastaliq"]) {
        assert.doesNotMatch(fonts.font(runner, "font-family: Math; font-family: generic(" + name + "), Mono"), /Math/, name);
    }
    for (const invalid of ["generic(bogus)", "generic()", "generic(kai fangsong)"]) {
        assert.match(fonts.font(runner, "font-family: Math; font-family: " + invalid + ", Mono"), /Math/, invalid);
    }
});

suite.test("font-weight", "inherits the computed number of a relative weight (§2.2.1)", (runner) => {
    const found = fonts.glyphs(runner.render({
        xml: "<r><a><b><c>x</c><d>y</d></b></a></r>",
        css: "a { display: block; font-family: Sans; font-weight: 100 } b { font-weight: bolder } c { font-weight: bolder }"
    }).page()).map((glyph) => /Bold/.test(glyph.font));
    // 100 becomes 400, which a child keeps and another bolder raises to 700.
    assert.deepEqual(found, [true, false]);
});

suite.test("font-style", "matches left and right against faces that slant that way (§2.4)", (runner) => {
    const list = [["NotoSans-Regular.ttf", "font-style: oblique 15deg"],
        ["NotoSans-Bold.ttf", "font-style: oblique -15deg; font-weight: normal"]];
    assert.match(fonts.faces(runner, list, "font-style: left")[0].font, /Regular/, "left");
    assert.match(fonts.faces(runner, list, "font-style: right")[0].font, /Bold/, "right");
});

suite.test("font-style", "searches oblique angles in the order of section 5.2", (runner) => {
    const chosen = (angles, asked) => {
        const files = ["NotoSans-Regular.ttf", "NotoSans-Bold.ttf"];
        const list = angles.map((angle, i) => [files[i], "font-weight: normal; font-style: oblique " + angle + "deg"]);
        return angles[/Bold/.test(fonts.faces(runner, list, "font-style: oblique " + asked + "deg")[0].font) ? 1 : 0];
    };
    for (const [angles, asked, expected] of [[[10, 20], 14, 20], [[10, 20], 5, 10], [[5, 20], 14, 20], [[5, 20], 8, 5],
        [[-20, -5], -14, -20], [[-20, -5], -8, -5]]) {
        assert.equal(chosen(angles, asked), expected, asked + " from " + angles.join(" and "));
    }
});

suite.test("font-style", "ranks italic and oblique faces for italic and normal (§5.2)", (runner) => {
    const oblique = [["NotoSans-Regular.ttf", "font-style: oblique 5deg"],
        ["NotoSans-Bold.ttf", "font-weight: normal; font-style: oblique 20deg"]];
    assert.match(fonts.faces(runner, oblique, "font-style: italic")[0].font, /Bold/, "italic takes 11deg or more first");
    const both = [["NotoSans-Italic.ttf", "font-style: italic"],
        ["NotoSans-Bold.ttf", "font-weight: normal; font-style: oblique 10deg"]];
    assert.match(fonts.faces(runner, both, "font-style: normal")[0].font, /Bold/, "normal takes oblique before italic");
});

suite.test("font-style", "shears a synthesized oblique by the angle asked for (§2.4)", (runner) => {
    const skew = (value) => {
        const matrix = fonts.glyphs(fonts.page(runner, "font-family: Math; font-style: " + value))[0].matrix;
        return matrix[2] / -matrix[3];
    };
    for (const [value, degrees] of [["oblique", 14], ["oblique 30deg", 30], ["oblique -20deg", -20], ["oblique 7.5deg", 7.5],
        ["oblique 25grad", 22.5], ["oblique calc(10deg * 2)", 20]]) {
        Expect.near(skew(value), Math.tan(degrees * Math.PI / 180), value, 0.01);
    }
});

suite.test("font-style", "skews upright vertical text so that the right side drops (§2.8.2)", (runner) => {
    const matrix = fonts.glyphs(fonts.cjk(runner, "writing-mode: vertical-rl; font-style: oblique 20deg",
        "<r><a>\u6C34</a></r>"))[0].matrix;
    Expect.near(matrix[1] / matrix[0], Math.tan(20 * Math.PI / 180), "line-over goes to line-right", 0.01);
    Expect.near(matrix[2], 0, "no horizontal shear", 0.01);
});

suite.test("font-width", "never stretches a family that has no narrower or wider design (§2.3)", (runner) => {
    const width = (value) => fonts.page(runner, "font-family: Math; font-width: " + value).find("abc").width;
    Expect.near(width("condensed"), width("normal"), "condensed");
    Expect.near(width("expanded"), width("normal"), "expanded");
});

suite.test("font-size", "takes math functions, zero, and clamps a negative result (§2.5)", (runner) => {
    Expect.near(fonts.glyphs(fonts.page(runner, "font-size: clamp(10px, 50px, 36px)"))[0].size, 36, "clamp");
    for (const value of ["0", "0px", "calc(30px - 40px)"]) {
        assert.ok(fonts.glyphs(fonts.page(runner, "font-size: " + value)).every((glyph) => glyph.size < 0.01), value);
    }
});

suite.test("font-size-adjust", "changes ex and ch but not a numeric line height (§2.6)", (runner) => {
    const page = runner.render({
        xml: "<r><a/><b>x&#10;x</b></r>",
        css: "a { display: block; font-size-adjust: 0.268; width: 10ch; height: 10ex; background-color: red }"
            + " b { display: block; white-space: pre; font-size-adjust: 0.268; line-height: 2 }"
    }).page();
    Expect.near(page.box("#ff0000").width, 60, "ch of the used size");
    Expect.near(page.box("#ff0000").height, 53.6, "ex of the used size");
    Expect.near(page.lines()[1].y - page.lines()[0].y, 40, "line height of the computed size");
});

suite.test("font", "reads the examples of section 2.7", (runner) => {
    const first = (value) => fonts.glyphs(fonts.page(runner, "white-space: pre; font: " + value, "abc&#10;abc"));
    Expect.near(first("80% Sans")[0].size, 16, "percentage of the parent size");
    const lines = fonts.page(runner, "white-space: pre; font: x-large/110% Sans", "a&#10;a").lines();
    Expect.near(lines[0].size, 24, "x-large");
    Expect.near(lines[1].y - lines[0].y, 26.4, "percentage of its own size");
    const narrow = first("condensed oblique 25deg 753 12px Mono")[0];
    Expect.near(narrow.size, 12, "size");
    assert.ok(narrow.width < first("12px Mono")[0].width - 0.3, "condensed");
    Expect.near(narrow.matrix[2] / -narrow.matrix[3], Math.tan(25 * Math.PI / 180), "angle after oblique", 0.01);
    Expect.near(first("normal normal normal normal 30px Sans")[0].size, 30, "four normal values");
    Expect.near(first("20px Sans; font: normal normal normal normal normal 30px Sans")[0].size, 20, "five are too many");
});

suite.test("font", "resets line height and every reset-only longhand (§2.7)", (runner) => {
    const distance = (css) => {
        const lines = fonts.page(runner, "white-space: pre; " + css, "a&#10;a").lines();
        return lines[1].y - lines[0].y;
    };
    Expect.near(distance("line-height: 50px; font: 20px Sans"), distance("font: 20px Sans"), "line height");
    const shapes = (before, family) => fonts.shapes(runner, before + "; font: 100px " + family, "AVfi 1");
    for (const [before, family] of [["font-kerning: none", "Sans"], ["font-feature-settings: \"smcp\"", "Sans"],
        ["font-variant-position: super", "Sans"], ["font-variant-numeric: oldstyle-nums", "Sans"],
        ["font-variation-settings: \"wdth\" 62.5", "Mono"], ["font-language-override: \"TRK\"", "Sans"],
        ["font-size-adjust: 0.268", "Sans"]]) {
        assert.equal(shapes(before, family), shapes("", family), before);
    }
});

suite.test("font", "leaves the palette alone (§2.7)", (runner) => {
    const found = fonts.layers(runner, "font-palette: dark; font: 100px/100px Layers");
    Expect.color(found[0], "#0000ff", "left");
    Expect.color(found[1], "#000000", "right");
});

suite.test("font-synthesis", "takes small-caps and position as its other keywords (§2.8.5)", (runner) => {
    const bold = (value) => fonts.glyphs(fonts.page(runner, "font-family: Math; font-weight: bold; font-synthesis: " + value))[0].mode;
    assert.equal(bold("small-caps"), 0, "small-caps alone forbids bold");
    assert.equal(bold("position"), 0, "position alone forbids bold");
    assert.equal(bold("position small-caps style weight"), 2, "all four in any order");
    const caps = (value) => fonts.shapes(runner, "font-family: Mono; font-variant-caps: small-caps; font-synthesis: " + value, "a");
    assert.equal(caps("weight"), fonts.shapes(runner, "font-family: Mono", "a"), "no synthesized capitals");
    assert.notEqual(caps("small-caps"), caps("weight"), "synthesized capitals");
    const raised = (value) => fonts.shapes(runner, "font-family: Mono; font-variant-position: super; font-synthesis: " + value, "a");
    assert.notEqual(raised("position"), raised("weight"), "synthesized position");
});

suite.test("font-synthesis", "does not govern variation axes (§2.8)", (runner) => {
    const width = fonts.page(runner, "font-family: Mono; font-synthesis: none; font-width: condensed").find("abc").width;
    assert.ok(width < 35);
});

suite.test("font-family", "does not look at other faces of a family for a missing glyph (§5.2)", (runner) => {
    const list = [["NotoSansMath-Regular.ttf", "font-weight: 400"], ["NotoSans-Bold.ttf", "font-weight: 700"],
        ["NotoSansMath-Regular.ttf", "font-weight: 700", "G"]];
    const glyph = fonts.faces(runner, list, "font-family: F, G; font-weight: bold", "\u2A00")[0];
    assert.match(glyph.font, /Math/);
    assert.equal(glyph.mode, 0, "the real bold face of the next family");
});

suite.test("font-family", "does not use an installed font of the name of a family that has no face (§5.2)", (runner) => {
    const glyph = fonts.glyphs(runner.render({
        xml: "<r><a>abc</a></r>",
        css: "@font-face { font-family: Helvetica; src: url(missing.ttf) } a { display: block; font-family: Helvetica, Mono }"
    }).page())[0];
    assert.match(glyph.font, /NotoSansMono/);
});

suite.test("line-height", "takes normal from the first available font, the one that covers the space (§5.2)", (runner) => {
    const list = [["NotoSans-Regular.ttf", "unicode-range: U+61; ascent-override: 200%; descent-override: 0%; line-gap-override: 0%", "A"],
        ["NotoSans-Bold.ttf", "ascent-override: 100%; descent-override: 0%; line-gap-override: 0%", "B"]];
    const found = fonts.faces(runner, list, "font-family: A, B; font-size: 20px; line-height: normal; white-space: pre", "b&#10;b");
    Expect.near(found[1].y - found[0].y, 20, "line distance");
});

suite.test("font-family", "takes a canonically equivalent character the font supports (§5.3)", (runner) => {
    const list = [["NotoSans-Italic.ttf", "unicode-range: U+E9", "A"], ["NotoSans-Bold.ttf", "", "B"]];
    const found = fonts.faces(runner, list, "font-family: A, B", "e\u0301");
    assert.equal(found.length, 1, "one glyph for the cluster");
    assert.match(found[0].font, /Italic/);
});

suite.test("font-family", "ignores variation selectors after the first (§5.3)", (runner) => {
    assert.equal(fonts.shapes(runner, "", "a\uFE00\uFE01"), fonts.shapes(runner, "", "a"));
});

suite.test("font-family", "matches by the Unicode character map and uses a named font for private use (§5.4)", (runner) => {
    Expect.near(fonts.advance(runner, new CodesFont(), ""), 35, "the Macintosh map has no say");
    Expect.near(fonts.advance(runner, new CodesFont(), "font-family: monospace, Own", "\uE000"), 35, "private use character");
});

suite.test("font-kerning", "uses a kern table when the font has nothing else (§6.3)", (runner) => {
    const step = (value) => {
        const found = fonts.own(runner, new KernFont(), value, "AA");
        return found[1].x - found[0].x;
    };
    Expect.near(step("font-kerning: normal"), 25, "kerned");
    Expect.near(step("font-kerning: none"), 35, "not kerned");
    Expect.near(step("font-kerning: normal; letter-spacing: 10px"), 35, "spacing is added after kerning");
});

suite.test("font-kerning", "applies palt and vpal to Japanese text (§6.3.1, §6.3.2)", (runner) => {
    const step = (value, extra, content, axis) => {
        const found = fonts.glyphs(fonts.cjk(runner, extra + "font-kerning: " + value, "<r><a>" + content + "</a></r>"));
        return found[1][axis] - found[0][axis];
    };
    Expect.near(step("none", "", "\u30C8\u30C8", "x"), 100, "full width");
    assert.ok(step("normal", "", "\u30C8\u30C8", "x") < 99, "proportional width");
    const vertical = "writing-mode: vertical-rl; ";
    Expect.near(step("none", vertical, "\u30C3\u30C3", "y"), 100, "full height");
    assert.ok(step("normal", vertical, "\u30C3\u30C3", "y") < 99, "proportional height");
});

suite.test(["font-variant-ligatures", "font-variant-position", "font-variant-caps", "font-variant-numeric",
    "font-variant-alternates", "font-variant-east-asian"], "enables the OpenType feature of each value (§6)", (runner) => {
    const values = [["font-variant-ligatures: discretionary-ligatures", "dlig"],
        ["font-variant-ligatures: historical-ligatures", "hlig"], ["font-variant-position: sub", "subs"],
        ["font-variant-position: super", "sups"], ["font-variant-caps: small-caps", "smcp"],
        ["font-variant-caps: all-small-caps", "c2sc", "smcp"], ["font-variant-caps: petite-caps", "pcap"],
        ["font-variant-caps: all-petite-caps", "c2pc", "pcap"], ["font-variant-caps: unicase", "unic"],
        ["font-variant-caps: titling-caps", "titl"], ["font-variant-numeric: lining-nums", "lnum"],
        ["font-variant-numeric: oldstyle-nums", "onum"], ["font-variant-numeric: proportional-nums", "pnum"],
        ["font-variant-numeric: tabular-nums", "tnum"], ["font-variant-numeric: diagonal-fractions", "frac"],
        ["font-variant-numeric: stacked-fractions", "afrc"], ["font-variant-numeric: ordinal", "ordn"],
        ["font-variant-numeric: slashed-zero", "zero"], ["font-variant-alternates: historical-forms", "hist"],
        ["font-variant-east-asian: jis78", "jp78"], ["font-variant-east-asian: jis83", "jp83"],
        ["font-variant-east-asian: jis90", "jp90"], ["font-variant-east-asian: jis04", "jp04"],
        ["font-variant-east-asian: simplified", "smpl"], ["font-variant-east-asian: traditional", "trad"],
        ["font-variant-east-asian: full-width", "fwid"], ["font-variant-east-asian: proportional-width", "pwid"],
        ["font-variant-east-asian: ruby", "ruby"], ["font-feature-settings: \"sinf\"", "sinf"]];
    for (const [css, ...tags] of values) {
        Expect.near(fonts.advance(runner, new TaggedFont(...tags), css), 50, css);
        Expect.near(fonts.advance(runner, new TaggedFont(...tags), ""), 35, "off without " + css);
    }
    for (const tag of ["SINF", "sin\u00E9"]) {
        Expect.near(fonts.advance(runner, new TaggedFont("sinf"), "font-feature-settings: \"" + tag + "\""), 35, "not the tag " + tag);
    }
});

suite.test(["font-variant-ligatures", "font-feature-settings"], "keeps the default features until they are turned off (§7.1)", (runner) => {
    const width = (tag, css) => fonts.advance(runner, new TaggedFont(tag), css);
    for (const tag of ["liga", "clig", "calt", "rlig", "ccmp", "locl"]) {
        Expect.near(width(tag, "font-variant: normal; font-feature-settings: normal"), 50, tag + " by default");
    }
    for (const [tag, value] of [["liga", "no-common-ligatures"], ["clig", "no-common-ligatures"], ["calt", "no-contextual"],
        ["liga", "none"], ["clig", "none"], ["calt", "none"]]) {
        Expect.near(width(tag, "font-variant-ligatures: " + value), 35, tag + " with " + value);
    }
    Expect.near(width("rlig", "font-variant-ligatures: none"), 50, "required ligatures stay");
});

suite.test("font-variant-ligatures", "is disabled for optional ligatures by letter spacing (§7.2)", (runner) => {
    const count = (css) => fonts.glyphs(fonts.page(runner, css, "ffi")).length;
    assert.equal(count("letter-spacing: 1px"), 3);
    assert.ok(count("letter-spacing: 1px; font-feature-settings: \"liga\"") < 3, "the feature settings come later");
});

suite.test(["font-feature-settings", "font-variant-ligatures"], "resolves the discretionary ligature example of section 7.3", (runner) => {
    const width = (css) => fonts.advance(runner, new TaggedFont("dlig"), css, "A", "", "font-feature-settings: \"dlig\"");
    Expect.near(width(""), 50, "descriptor");
    Expect.near(width("font-variant-ligatures: no-discretionary-ligatures"), 35, "property over descriptor");
    Expect.near(width("font-variant-ligatures: no-discretionary-ligatures; font-feature-settings: \"dlig\""), 50, "settings come last");
});

suite.test("font-feature-settings", "replaces the whole inherited list and picks alternates by number (§6.12)", (runner) => {
    const child = fonts.advance(runner, new FeatureFont(), "font-feature-settings: \"ss01\"", "<b>A</b>",
        "b { font-feature-settings: \"ss02\" }");
    Expect.near(child, 55, "nothing is added to the inherited value");
    Expect.near(fonts.advance(runner, new FeatureFont(), "font-feature-settings: \"salt\" 2"), 45, "second alternate");
    Expect.near(fonts.advance(runner, new FeatureFont(), "font-feature-settings: \"ss01\"; font-feature-settings: \"ss0\u00E9\""), 50,
        "a tag outside U+20 to U+7E");
});

suite.test("font-variant-caps", "synthesizes as section 6.6 says when the font has no feature", (runner) => {
    const mono = (css, content) => fonts.shapes(runner, "font-family: Mono; " + css, content);
    const small = mono("font-variant-caps: small-caps", "abc");
    assert.equal(mono("font-variant-caps: small-caps; font-feature-settings: \"smcp\" 0", "abc"), small, "no feature to turn off");
    assert.equal(mono("font-variant-caps: petite-caps", "abc"), small, "petite falls back to small");
    assert.equal(mono("font-variant-caps: small-caps", "1!"), mono("", "1!"), "caseless characters stay");
    assert.equal(mono("font-variant-caps: titling-caps", "Ab"), mono("", "Ab"), "titling is not synthesized");
    const size = (css, content) => fonts.glyphs(fonts.page(runner, "font-family: Mono; font-variant-caps: " + css, content))
        .map((glyph) => Math.round(glyph.size * 10) / 10);
    const all = size("all-small-caps", "Ab");
    assert.ok(all[0] < 20 && all[1] < 20, "both cases: " + all.join());
    const unicase = size("unicase", "Ab");
    assert.ok(unicase[0] < 20 && unicase[1] === 20, "upper case only: " + unicase.join());
    const han = fonts.glyphs(fonts.cjk(runner, "font-variant-caps: all-small-caps", "<r><a>\u6C34</a></r>"))[0];
    Expect.near(han.size, 100, "a script without case");
});

suite.test("font-variant-position", "synthesizes a whole run when one character lacks the form (§6.5)", (runner) => {
    const found = fonts.glyphs(fonts.page(runner, "font-size: 100px; font-variant-position: super", "2~"));
    assert.ok(found[0].size < 99, "the digit is synthesized too");
    Expect.near(found[1].size, found[0].size, "same size");
    Expect.near(found[1].y, found[0].y, "same baseline");
});

suite.test("font-variant-position", "does not change the line height (§6.5)", (runner) => {
    const distance = (value) => {
        const found = fonts.glyphs(fonts.page(runner, "white-space: pre; line-height: normal; font-variant-position: " + value, "2&#10;2"));
        return found[1].y - found[0].y;
    };
    Expect.near(distance("super"), distance("normal"), "super");
    Expect.near(distance("sub"), distance("normal"), "sub");
});

suite.test("font-language-override", "starts from the language system of the content language (§6.2)", (runner) => {
    const turkish = runner.render({ xml: "<r><a xml:lang=\"tr\">fi</a></r>", css: "a { display: block; font-family: Sans }" }).page();
    assert.equal(fonts.glyphs(turkish).length, 2, "Turkish keeps f and i apart");
    const languages = ["ja", "zh-Hans", "zh-Hant", "zh-Hant-CN", "zh-Hans-TW", "zh-CN", "zh-TW"];
    const codes = fonts.glyphs(fonts.cjk(runner, "", "<r>" + languages.map((language) => "<a xml:lang=\"" + language + "\">\u76F4</a>")
        .join("") + "</r>")).map((glyph) => glyph.code);
    assert.notEqual(codes[0], codes[1], "Japanese and simplified Chinese forms");
    assert.equal(codes[3], codes[2], "the script decides over the region");
    assert.equal(codes[4], codes[5], "the script decides over the region");
    assert.equal(codes[6], codes[2], "Taiwan is written in traditional characters");
});

suite.test("font-feature-settings", "has vert on for upright vertical text (§7.1)", (runner) => {
    const code = (css) => fonts.glyphs(fonts.cjk(runner, css, "<r><a>\u3002</a></r>"))[0].code;
    assert.notEqual(code("writing-mode: vertical-rl"), code(""));
});

suite.test(["font-variation-settings", "font-width"], "clamps to the face descriptor and applies settings last (§7.2)", (runner) => {
    const mono = (css) => fonts.page(runner, "font-family: Mono; " + css).find("abc").width;
    const limited = fonts.faces(runner, [[MONO, "font-width: 80% 100%"]], "font-size: 16px; font-width: 50%");
    const plain = fonts.glyphs(fonts.page(runner, "font-family: Mono; font-variation-settings: \"wdth\" 80"));
    Expect.near(limited[0].width, plain[0].width, "not narrower than the face declares");
    Expect.near(mono("font-width: condensed; font-variation-settings: \"wdth\" 100"), 36, "settings win over the property");
});

suite.test("font-variation-settings", "ignores unknown axes and takes computed numbers (§8.2)", (runner) => {
    const narrow = fonts.page(runner, "font-family: Mono; font-variation-settings: \"wdth\" 62.5").find("abc").width;
    for (const value of ["\"zzzz\" 1, \"wdth\" 62.5", "\"wdth\" calc(60 + 2.5)", "\"wdth\" var(--w)"]) {
        const width = fonts.page(runner, "font-family: Mono; --w: 62.5; font-variation-settings: " + value).find("abc").width;
        Expect.near(width, narrow, value);
    }
    Expect.near(fonts.page(runner, "font-family: Mono; font-variation-settings: \"wdth\" -5.5").find("abc").width, narrow,
        "a negative value is clamped");
    assert.doesNotMatch(fonts.font(runner, "font-variation-settings: \"wght\" 700"), /Bold/, "no effect on face selection");
});

suite.test("font-optical-sizing", "sets the opsz axis from the used font size (§8.1)", (runner) => {
    const width = (css) => fonts.advance(runner, new OpticalFont(), css);
    // The advance is 350 units at opsz 10 and 850 at opsz 90.
    Expect.near(width("font-size: 50px"), 30, "auto");
    Expect.near(width("font-size: 50px; font-optical-sizing: none"), 17.5, "none");
    Expect.near(width("font-size: 200px"), 170, "clamped to the range of the axis");
    Expect.near(width("font-size: 50px; font-variation-settings: \"opsz\" 10"), 17.5, "settings win");
    Expect.near(width("font-size: 100px; font-size-adjust: 0.25"), 30, "the adjusted size counts");
});
