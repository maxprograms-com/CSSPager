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
import { OpticalFont, TaggedFont } from "../support/FontVariants.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { CaseRunner, SpecSuite } from "../support/SpecSuite.mjs";

const MATH = "NotoSansMath-Regular.ttf";
const FILES = ["NotoSans-Regular.ttf", "NotoSans-Italic.ttf", "NotoSans-Bold.ttf", "NotoSans-BoldItalic.ttf"];
const LIME = "#00ff00";

class Basics {
    glyphs(runner, css, content = "abc", extra = "") {
        return runner.render({
            xml: "<r><a>" + content + "</a></r>",
            css: (folder) => "@font-face { font-family: Math; src: url(" + CaseRunner.fontUrl(folder, MATH) + ") } a { display: block; font-family: Sans; "
                + css + " } " + extra
        }).page().of("glyph").filter((glyph) => glyph.text.trim() !== "");
    }

    look(glyphs) {
        // Besides the glyph and its place, the mode tells a synthesized bold and the matrix a synthesized slant.
        const round = (value) => Math.round(value * 100);
        return JSON.stringify(glyphs.map((glyph) => [glyph.font, glyph.code, round(glyph.size), round(glyph.x), round(glyph.y), glyph.mode,
            round(glyph.matrix[1] / glyph.matrix[0]), round(glyph.matrix[2] / glyph.matrix[3])]));
    }

    looks(runner, css, content, extra) {
        return this.look(this.glyphs(runner, css, content, extra));
    }

    own(runner, font, css, content = "A", extra = "") {
        return runner.render({
            xml: "<r><a>" + content + "</a></r>", files: { "own.ttf": font.build() },
            css: "@font-face { font-family: Own; src: url(own.ttf) } a { display: block; font-family: Own; font-size: 100px; line-height: 100px; " + css
                + " } " + extra
        }).page().of("glyph");
    }

    faces(runner, list, css) {
        const glyph = runner.render({
            xml: "<r><a>a</a></r>",
            css: (folder) => list.map(([file, descriptors, family = "F"]) => "@font-face { font-family: " + family + "; src: url(\""
                + CaseRunner.fontUrl(folder, file) + "\"); " + descriptors + " }").join("\n") + "\na { display: block; font-family: F; " + css + " }"
        }).page().of("glyph")[0];
        return { index: FILES.findIndex((file) => new RegExp(file.replace(".ttf", "") + "(?![A-Za-z])").test(glyph.font)), glyph };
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
}

const suite = new SpecSuite("css-fonts-4-basics");
const basics = new Basics();

suite.test("font-family", "takes escaped punctuation and rejects CSS-wide keywords in a list (§2.1.1)", (runner) => {
    const named = (family, value) => runner.render({
        xml: "<r><a>abc</a></r>",
        css: (folder) => "@font-face { font-family: \"" + family + "\"; src: url(" + CaseRunner.fontUrl(folder, MATH)
            + ") } a { display: block; font-family: Sans; font-family: " + value + " }"
    }).page().of("glyph")[0].font;
    assert.match(named("Red/Black", "Red\\/Black, Sans"), /Math/, "escaped slash");
    assert.match(named("Hawaii 5-0", "Hawaii \\35 -0, Sans"), /Math/, "escaped digit");
    assert.match(named("Ahem!", "Ahem\\!, Sans"), /Math/, "escaped exclamation mark");
    for (const invalid of ["Good, inherit", "initial, Good", "Good, unset", "Good,", ", Good", "Good, , Sans"]) {
        assert.doesNotMatch(named("Good", invalid), /Math/, invalid);
    }
});

suite.test("font-family", "parses the generic families of user interfaces, which may match nothing (§2.1.2, §2.1.5)", (runner) => {
    for (const name of ["ui-serif", "ui-sans-serif", "ui-monospace", "ui-rounded", "UI-Serif"]) {
        const found = basics.glyphs(runner, "font-family: Math; font-family: " + name + ", Mono");
        assert.doesNotMatch(found[0].font, /Math/, name);
    }
});

suite.test("font-family", "takes a quoted generic keyword as the name of a family (§2.1)", (runner) => {
    for (const name of ["serif", "monospace", "system-ui", "generic(kai)"]) {
        assert.match(basics.glyphs(runner, "font-family: \"" + name + "\", Math")[0].font, /Math/, name);
    }
});

suite.test("font-weight", "computes bolder and lighter to the numbers of the chart (§2.2.1)", (runner) => {
    const rows = [];
    for (const [inherited, bolder, lighter] of [[1, 400, 1], [99, 400, 99], [100, 400, 100], [349, 400, 100], [350, 700, 100], [549, 700, 100],
        [550, 900, 400], [749, 900, 400], [750, 900, 700], [899, 900, 700], [900, 900, 700], [950, 950, 700], [1000, 1000, 700]]) {
        rows.push(["font-weight: " + inherited, "font-weight: bolder", "font-weight: " + bolder]);
        rows.push(["font-weight: " + inherited, "font-weight: lighter", "font-weight: " + lighter]);
    }
    basics.computed(runner, rows);
});

suite.test("font-weight", "computes keywords to numbers and keeps fractions (§2.2, §2.2.2)", (runner) => {
    basics.computed(runner, [
        ["", "font-weight: normal", "font-weight: 400"], ["", "font-weight: bold", "font-weight: 700"], ["", "", "font-weight: 400"],
        ["", "font-weight: 650.5", "font-weight: 650.5"], ["font-weight: 349.5", "font-weight: bolder", "font-weight: 400"],
        ["font-weight: bold", "font-weight: 0.5", "font-weight: 700"], ["font-weight: bold", "font-weight: 1000.5", "font-weight: 700"],
        ["font-weight: bold", "font-weight: 400 700", "font-weight: 700"], ["font-weight: bold", "font-weight: 40%", "font-weight: 700"]
    ]);
});

suite.test("font-weight", "maps the nine weights as the figures of section 2.2.2 do", (runner) => {
    const map = (weights) => [100, 200, 300, 400, 500, 600, 700, 800, 900].map((asked) => {
        const list = weights.map((weight, i) => [FILES[i], "font-style: normal; font-weight: " + weight]);
        return weights[basics.faces(runner, list, "font-weight: " + asked).index];
    });
    assert.deepEqual(map([400, 700, 900]), [400, 400, 400, 400, 400, 700, 700, 900, 900]);
    assert.deepEqual(map([300, 600]), [300, 300, 300, 300, 300, 600, 600, 600, 600]);
});

suite.test("font-weight", "takes a synthesized bold as a face of its family (§2.2.2)", (runner) => {
    const list = [[MATH, "font-weight: 400"], ["NotoSans-Bold.ttf", "font-weight: 700", "G"]];
    const { glyph } = basics.faces(runner, list, "font-family: F, G; font-weight: bold");
    assert.match(glyph.font, /Math/, "the first family is not skipped");
    assert.equal(glyph.mode, 2, "synthesized");
});

suite.test("font-width", "maps the nine widths as the figure of section 2.3 does", (runner) => {
    const list = ["condensed", "normal", "expanded"].map((width, i) => [FILES[i], "font-style: normal; font-weight: 400; font-width: " + width]);
    const found = ["ultra-condensed", "extra-condensed", "condensed", "semi-condensed", "normal", "semi-expanded", "expanded", "extra-expanded",
        "ultra-expanded"].map((asked) => basics.faces(runner, list, "font-width: " + asked).index);
    assert.deepEqual(found, [0, 0, 0, 0, 1, 2, 2, 2, 2]);
});

suite.test("font-width", "computes to a percentage (§2.3)", (runner) => {
    basics.computed(runner, [["", "", "font-width: 100%"], ["", "font-width: semi-condensed", "font-width: 87.5%"],
        ["", "font-width: ultra-expanded", "font-width: 200%"], ["", "font-width: 0%", "font-width: 0%"], ["", "font-width: 1000%", "font-width: 1000%"],
        ["font-width: 75%", "font-width: 80", "font-width: 75%"], ["font-width: 75%", "font-width: condensed 90%", "font-width: 75%"],
        ["font-width: 75%", "", "font-width: condensed"]]);
});

suite.test("font-stretch", "is a legacy name of font-width (§2.3.1)", (runner) => {
    basics.computed(runner, [["", "font-stretch: condensed", "font-width: 75%"], ["", "font-width: 130%", "font-stretch: 130%"],
        ["", "font-width: expanded; font-stretch: condensed", "font-width: 75%"], ["", "font-stretch: condensed; font-width: expanded", "font-width: 125%"],
        ["font-stretch: 60%", "", "font-width: 60%"], ["font-stretch: 60%", "font-stretch: initial", "font-width: 100%"]]);
});

suite.test("font-style", "computes to its keyword and its angle in degrees (§2.4)", (runner) => {
    basics.computed(runner, [["", "", "font-style: normal"], ["", "font-style: italic", "font-style: italic"], ["", "font-style: left", "font-style: left"],
        ["", "font-style: right", "font-style: right"], ["", "font-style: oblique 0.05turn", "font-style: oblique 18deg"],
        ["", "font-style: oblique -90deg", "font-style: oblique -90deg"], ["", "font-style: oblique 90deg", "font-style: oblique 90deg"],
        ["font-style: italic", "font-style: 20deg", "font-style: italic"], ["font-style: italic", "font-style: italic 20deg", "font-style: italic"],
        ["font-style: italic", "font-style: oblique 20", "font-style: italic"], ["font-style: italic", "font-style: left right", "font-style: italic"]]);
});

suite.test("font-style", "skews vertical text about the center of each glyph, by the sign of the angle (§2.8.2)", (runner) => {
    const glyph = (style) => runner.render({
        xml: "<r><a>\u6C34</a></r>",
        css: (folder) => "@font-face { font-family: J; src: url(" + CaseRunner.fontUrl(folder, "NotoSansCJKjp-Regular.otf")
            + ") } a { display: block; margin: 100px; font-family: J; font-size: 100px; line-height: 100px; writing-mode: vertical-rl; font-style: " + style + " }"
    }).page().of("glyph")[0];
    // The ideograph is one em wide, so its center is half an em to the right of its origin.
    const center = (found) => found.startY + (found.matrix[1] / found.matrix[0]) * 50;
    const plain = glyph("normal");
    for (const degrees of [20, -20]) {
        const slanted = glyph("oblique " + degrees + "deg");
        Expect.near(slanted.matrix[1] / slanted.matrix[0], Math.tan(degrees * Math.PI / 180), "skew of " + degrees, 0.01);
        Expect.near(center(slanted), center(plain), "center with " + degrees, 0.5);
        Expect.near(slanted.startX, plain.startX, "horizontal place with " + degrees, 0.5);
    }
});

suite.test("font-size", "resolves percentages and em against the computed size of the parent (§2.5)", (runner) => {
    const size = (css) => basics.glyphs(runner, "", "<b><c>x</c></b>", css)[0].size;
    Expect.near(size("b, c { font-size: 150% }"), 45, "percentages multiply");
    Expect.near(size("b { font-size: 1.5em } c { font-size: calc(100% + 5px) }"), 35, "calc");
    Expect.near(size("b { font-size: 150% }"), 30, "the length is inherited, not the percentage");
    Expect.near(size("b { font-size: 50px } c { font-size: x-large }"), 24, "keywords do not depend on the parent");
    Expect.near(size("b { font-size: 50px } c { font-size: larger smaller }"), 50, "one value only");
});

suite.test("font-size-adjust", "keeps the computed font size, which em and children use (§2.5, §2.6)", (runner) => {
    // The x height of this font is half of its em.
    const child = (css) => basics.own(runner, new OpenTypeFont(), "font-size-adjust: 0.25", "A<b>A</b>", "b { " + css + " }");
    Expect.near(child("")[0].size, 50, "adjusted");
    Expect.near(child("")[1].size, 50, "the effect does not compound");
    Expect.near(child("font-size-adjust: none")[1].size, 100, "the child inherits the computed size");
    Expect.near(child("font-size: 1em; font-size-adjust: 1")[1].size, 200, "em is not adjusted");
    Expect.near(child("font-size-adjust: calc(0.25 * 2)")[1].size, 100, "math functions");
    for (const invalid of ["-0.5", "50%", "10px", "none 1"]) {
        Expect.near(child("font-size-adjust: 1; font-size-adjust: " + invalid)[1].size, 200, invalid);
    }
});

suite.test("font", "sets each longhand of the first group (§2.7)", (runner) => {
    basics.computed(runner, [["", "font: small-caps 30px Sans", "font-variant-caps: small-caps"], ["", "font: 30px Sans", "font-size: 30px"],
        ["", "font: ultra-condensed 30px Sans", "font-width: 50%"], ["", "font: semi-expanded 30px Sans", "font-width: 112.5%"],
        ["", "font: 250 30px Sans", "font-weight: 250"], ["font-weight: 700", "font: bolder 30px Sans", "font-weight: 900"],
        ["", "font: oblique 30deg 30px Sans", "font-style: oblique 30deg"], ["", "font: left 30px Sans", "font-style: left"],
        ["", "font: 30px / 2 Sans", "line-height: 2"], ["", "font: 30px/normal Sans", "line-height: normal"],
        ["", "font: condensed small-caps bold italic 30px Sans", "font-variant-caps: small-caps"],
        ["font: italic 30px Sans", "font: inherit", "font-style: italic"], ["font: italic 30px Sans", "font: initial", "font-style: normal"]]);
});

suite.test("font", "resets every longhand it does not name (§2.7)", (runner) => {
    const before = "font: italic small-caps bold condensed 30px/50px Sans; ";
    basics.computed(runner, ["font-style: normal", "font-variant-caps: normal", "font-weight: 400", "font-width: 100%", "line-height: normal"]
        .map((query) => ["", before + "font: 20px Sans", query]));
    basics.computed(runner, [["font-feature-settings: \"smcp\"", "font-feature-settings: normal"], ["font-kerning: none", "font-kerning: auto"],
        ["font-language-override: \"TRK\"", "font-language-override: normal"], ["font-optical-sizing: none", "font-optical-sizing: auto"],
        ["font-size-adjust: 0.5", "font-size-adjust: none"], ["font-variant-alternates: historical-forms", "font-variant-alternates: normal"],
        ["font-variant-caps: unicase", "font-variant-caps: normal"], ["font-variant-east-asian: ruby", "font-variant-east-asian: normal"],
        ["font-variant-emoji: text", "font-variant-emoji: normal"], ["font-variant-ligatures: none", "font-variant-ligatures: normal"],
        ["font-variant-numeric: ordinal", "font-variant-numeric: normal"], ["font-variant-position: sub", "font-variant-position: normal"],
        ["font-variation-settings: \"wdth\" 80", "font-variation-settings: normal"]].map(([set, query]) => ["", set + "; font: 20px Sans", query]));
});

suite.test("font", "resets what it cannot set in the text as well (§2.7)", (runner) => {
    for (const [css, tag] of [["font-variant-alternates: historical-forms", "hist"], ["font-variant-east-asian: ruby", "ruby"],
        ["font-variant-caps: titling-caps", "titl"], ["font-variant-numeric: ordinal", "ordn"]]) {
        Expect.near(basics.own(runner, new TaggedFont(tag), css)[0].width, 50, css);
        Expect.near(basics.own(runner, new TaggedFont(tag), css + "; font: 100px/100px Own")[0].width, 35, css + ", reset");
    }
    Expect.near(basics.own(runner, new OpticalFont(), "font-optical-sizing: none; font: 50px/50px Own")[0].width, 30, "font-optical-sizing");
});

suite.test("font", "leaves the four synthesis properties and the palette alone (§2.7)", (runner) => {
    basics.computed(runner, [["font-synthesis-weight: none", "font-synthesis-weight: none"], ["font-synthesis-style: none", "font-synthesis-style: none"],
        ["font-synthesis-small-caps: none", "font-synthesis-small-caps: none"], ["font-synthesis-position: none", "font-synthesis-position: none"],
        ["font-palette: dark", "font-palette: dark"]].map(([set, query]) => ["", set + "; font: 20px Sans", query]));
});

suite.test("font", "rejects values out of order, out of range or repeated (§2.7)", (runner) => {
    const kept = basics.looks(runner, "font-size: 30px");
    for (const invalid of ["20px/ Sans", "20px/-1 Sans", "-20px Sans", "20px", "italic italic 20px Sans", "bold 700 20px Sans", "oblique 100deg 20px Sans",
        "20deg oblique 20px Sans", "0 20px Sans", "1001 20px Sans", "20px bold Sans, , Mono", "caption Sans", "bold caption", "20px Sans bold/2",
        "titling-caps 20px Sans", "inherit 20px Sans"]) {
        assert.equal(basics.looks(runner, "font-size: 30px; font: " + invalid), kept, invalid);
    }
});

suite.test("font", "lets the longhands change a system font (§2.7)", (runner) => {
    for (const keyword of ["caption", "menu", "status-bar"]) {
        const plain = basics.glyphs(runner, "font: " + keyword);
        const changed = basics.glyphs(runner, "font: " + keyword + "; font-size: 40px; font-family: Math");
        assert.ok(plain[0].size > 0, keyword + " has a size");
        Expect.near(changed[0].size, 40, keyword + " size");
        assert.match(changed[0].font, /Math/, keyword + " family");
        assert.equal(basics.looks(runner, "font: " + keyword + "; font-style: italic; font: " + keyword), basics.look(plain), keyword + " as a whole");
    }
});

suite.test("font-synthesis", "maps each combination of keywords as the table of section 2.8.5 does", (runner) => {
    const words = ["weight", "style", "small-caps", "position"];
    const lists = Array.from({ length: 16 }, (unused, bits) => words.filter((word, i) => (bits & (1 << i)) !== 0).join(" ") || "none");
    basics.computed(runner, lists.flatMap((list) => words.map((word) => ["", "font-synthesis: " + list,
        "font-synthesis-" + word + ": " + (list.split(" ").includes(word) ? "auto" : "none")])).slice(0, 56));
    basics.computed(runner, [...lists.slice(14).flatMap((list) => words.map((word) => ["", "font-synthesis: " + list,
        "font-synthesis-" + word + ": " + (list.split(" ").includes(word) ? "auto" : "none")])),
        ["", "font-synthesis: weight oblique-only", "font-synthesis-weight: auto"],
        ["", "font-synthesis: weight oblique-only", "font-synthesis-style: oblique-only"],
        ["", "font-synthesis: position oblique-only small-caps", "font-synthesis-style: oblique-only"],
        ["font-synthesis: none", "font-synthesis: initial", "font-synthesis-position: auto"], ["font-synthesis: none", "", "font-synthesis-style: none"]]);
});

suite.test("font-synthesis", "draws each kind of synthesis only when its keyword is there (§2.8)", (runner) => {
    const kinds = [["weight", "font-family: Math; font-weight: bold"], ["style", "font-family: Math; font-style: italic"],
        ["small-caps", "font-family: Mono; font-variant-caps: small-caps"], ["position", "font-family: Mono; font-variant-position: super"]];
    for (const [word, css] of kinds) {
        const plain = basics.looks(runner, css.split(";")[0]);
        for (const list of [word, ...kinds.map((kind) => kind[0]).filter((other) => other !== word), "none"]) {
            const found = basics.looks(runner, css + "; font-synthesis: " + list);
            assert.equal(found !== plain, list === word, css + " with " + list);
        }
    }
});
