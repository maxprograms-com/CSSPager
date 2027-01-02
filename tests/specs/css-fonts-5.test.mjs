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
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { CaseRunner, SpecSuite } from "../support/SpecSuite.mjs";

const LIME = "#00ff00";
const METRICS = ["ex-height", "cap-height", "ch-width", "ic-width", "ic-height"];

class AdjustCases {
    font({ letter = 0x41, x = 400, cap = 800, zero = 450, water = 900, height = 600, bare = false, version = 4 } = {}) {
        // Glyph 1 is the letter, 350 units wide, glyph 2 the digit zero and glyph 3 the water ideograph, which a bare font does not have.
        const maker = new OpenTypeFont();
        const count = 4;
        return new OpenTypeFont({
            count, os2: { version, x, cap }, advances: { 2: zero, 3: water },
            characters: bare ? [[letter, 1]] : [[0x30, 2], [letter, 1], [0x6c34, 3]],
            tables: {
                "vhea": Buffer.concat([maker.longs(0x00010000), maker.words(500, -500, 0, 1500, 0, 0, 1000, 0, 1, 0, 0, 0, 0, 0, 0, count)]),
                "vmtx": maker.words(...[1000, 1000, 1000, height].flatMap((advance) => [advance, 100]))
            }
        });
    }

    page(runner, fonts, css, content = "A", extra = "") {
        // Each font has a family of its own, One, Two and so on, and descriptors if it needs them.
        const families = ["One", "Two", "Three"];
        return runner.render({
            xml: "<r><a>" + content + "</a></r>", files: Object.fromEntries(fonts.map(([font], i) => [families[i] + ".ttf", font.build()])),
            css: fonts.map(([, descriptors = ""], i) => "@font-face { font-family: " + families[i] + "; src: url(" + families[i] + ".ttf); " + descriptors + " }")
                .join(" ") + " a { display: block; font-family: One, Two, Three; font-size: 100px; line-height: 100px; " + css + " } " + extra
        }).page();
    }

    glyphs(runner, fonts, css, content, extra) {
        return this.page(runner, fonts, css, content, extra).of("glyph").filter((glyph) => glyph.text.trim() !== "");
    }

    sizes(runner, fonts, css, content, extra) {
        return this.glyphs(runner, fonts, css, content, extra).map((glyph) => glyph.size);
    }

    near(found, expected, message) {
        assert.equal(found.length, expected.length, message + ": number of glyphs");
        expected.forEach((size, i) => Expect.near(found[i], size, message + ", glyph " + (i + 1)));
    }

    unmeasured() {
        // OS/2 version 1 has no x height and no cap height, and the only character, the digit one, gives no letter to measure.
        return this.font({ letter: 0x31, bare: true, version: 1 });
    }

    computed(runner, fonts, rows) {
        // Each row has the declarations of an element and the computed value that a style query must find on it.
        const page = runner.render({
            xml: "<r>" + rows.map((row, i) => "<a k=\"" + i + "\"><c/></a>").join("") + "</r>",
            files: Object.fromEntries(fonts.map((font, i) => ["own" + i + ".ttf", font.build()])),
            css: fonts.map((font, i) => "@font-face { font-family: Own" + i + "; src: url(own" + i + ".ttf) }").join(" ")
                + " a, c { display: block } a { font-family: Own0 } c { height: 10px; background: #ff0000 }\n" + rows.map(([own, query], i) =>
                "a[k=\"" + i + "\"] { " + own + " } @container style(" + query + ") { a[k=\"" + i + "\"] c { background: " + LIME + " } }").join("\n")
        }).page();
        rows.forEach(([own, query], i) => Expect.color(page.colorAt(50, 10 * i + 5), LIME, "\"" + own + "\" is " + query));
    }

    unstyled(runner, content, css) {
        // Nothing but the initial font size applies to the root element.
        return runner.render({
            base: false, xml: "<r>" + content + "</r>", css: "@page { size: 400px 600px; margin: 0 } r, a, b, c { display: block } " + css
        }).page();
    }
}

const suite = new SpecSuite("css-fonts-5");
const cases = new AdjustCases();

suite.test("font-size-adjust", "scales the font so a metric matches the given ratio", (runner) => {
    // NotoSansMono: x height 536 and cap height 714 units in 1000.
    const size = (value) => runner.render({ xml: "<r><a>x</a></r>", css: "a { font-size-adjust: " + value + " }" }).page().find("x").size;
    Expect.near(size("none"), 20, "none");
    Expect.near(size("0.536"), 20, "the font's own ratio");
    Expect.near(size("0.268"), 10, "half");
    Expect.near(size("ex-height 0.268"), 10, "ex-height");
    Expect.near(size("cap-height 0.357"), 10, "cap-height");
    Expect.near(size("ch-width 0.3"), 10, "ch-width");
    Expect.near(size("from-font"), 20, "from-font of the first font");
    Expect.near(size("0.268; font-size-adjust: -1"), 10, "invalid value");
    // Text without a size may be left out of the page.
    const none = runner.render({ xml: "<r><a>x</a></r>", css: "a { font-size-adjust: 0 }" }).page().of("glyph");
    assert.ok(none.every((glyph) => glyph.size < 0.01), "zero is allowed");
});

suite.test("font-size-adjust", "measures the CJK water ideograph for ic-width and ic-height", (runner) => {
    // The ideograph is one em wide and one em high.
    for (const metric of ["ic-width", "ic-height"]) {
        const glyph = runner.render({
            xml: "<r><a>\u6C34</a></r>", css: (folder) => "@font-face { font-family: J; src: url("
                + CaseRunner.fontUrl(folder, "NotoSansCJKjp-Regular.otf") + ") } a { font-family: J; font-size-adjust: " + metric + " 0.5 }"
        }).page().of("glyph")[0];
        Expect.near(glyph.size, 10, metric);
    }
});

suite.test("font-size-adjust", "changes the used size but not the computed one", (runner) => {
    const box = runner.render({
        xml: "<r><a>x</a></r>",
        css: "a { display: block; font-size-adjust: 0.268; width: 10em; height: 5px; background-color: red }"
    }).page().box("#ff0000");
    Expect.near(box.width, 200, "em keeps the computed size");
});

suite.test("font-size-adjust", "takes the metric before the value and is inherited", (runner) => {
    const size = (css) => runner.render({ xml: "<r><a><b>x</b></a></r>", css }).page().find("x").size;
    Expect.near(size("b { font-size-adjust: cap-height from-font }"), 20, "from-font with a metric");
    Expect.near(size("b { font-size-adjust: 0.268; font-size-adjust: 0.536 ex-height }"), 10, "value before the metric is invalid");
    Expect.near(size("b { font-size-adjust: 0.268; font-size-adjust: none 0.5 }"), 10, "none takes nothing else");
    Expect.near(size("a { font-size-adjust: 0.268 }"), 10, "inherited");
});

suite.test("font-size-adjust", "gives each font its own used size, with from-font taken from the first one", (runner) => {
    // The first font has an x height of 500 units and only the letter A; the fallback has 536.
    for (const value of ["from-font", "0.5"]) {
        const page = runner.render({
            xml: "<r><a>Ab</a></r>", files: { "own.ttf": new FeatureFont().build() },
            css: "@font-face { font-family: Own; src: url(own.ttf) } a { display: block; font-family: Own, Mono; font-size-adjust: " + value + " }"
        }).page();
        const found = page.of("glyph").filter((glyph) => glyph.text.trim() !== "");
        Expect.near(found[0].size, 20, value + " first font");
        Expect.near(found[1].size, 20 * 500 / 536, value + " fallback");
    }
});

suite.test(["font-size-adjust", "@font-face / size-adjust"], "is applied after size-adjust", (runner) => {
    const glyph = runner.render({
        xml: "<r><a>x</a></r>", css: (folder) => "@font-face { font-family: H; src: url(\""
            + CaseRunner.fontUrl(folder, "NotoSansMono-VariableFont_wdth,wght.ttf") + "\"); size-adjust: 50% } "
            + "a { font-family: H; font-size-adjust: 0.536 }"
    }).page().find("x");
    // The adjusted metric is matched again, so the earlier scaling cannot be seen.
    Expect.near(glyph.width, 12, "advance");
});

suite.test("font-size-adjust", "sets the size to (m / m') s for each metric, all of them different in one font (§3.4)", (runner) => {
    const size = (value) => cases.sizes(runner, [[cases.font()]], "font-size-adjust: " + value)[0];
    for (const [metric, expected] of [["", 90], ["ex-height", 90], ["cap-height", 45], ["ch-width", 80], ["ic-width", 40], ["ic-height", 60]]) {
        Expect.near(size(metric + " 0.36"), expected, metric === "" ? "no metric is ex-height" : metric);
    }
    Expect.near(size("cap-height 1.6"), 200, "a number above 1");
});

suite.test("font-size-adjust", "takes each metric from the first available font and gives it to the others (§3.4)", (runner) => {
    const fonts = [[cases.font()], [cases.font({ letter: 0x42, x: 800, cap: 400, zero: 900, water: 450, height: 1200 })]];
    [50, 200, 50, 200, 50].forEach((expected, i) => {
        cases.near(cases.sizes(runner, fonts, "font-size-adjust: " + METRICS[i] + " from-font", "AB"), [100, expected], METRICS[i]);
    });
    cases.near(cases.sizes(runner, fonts, "font-size-adjust: from-font", "AB"), [100, 50], "no metric is ex-height");
});

suite.test("font-size-adjust", "computes to none or to a metric and a number (§3.4)", (runner) => {
    cases.computed(runner, [cases.font()], [["", "font-size-adjust: none"], ["font-size-adjust: 0.4", "font-size-adjust: ex-height 0.4"],
        ["font-size-adjust: ex-height 0.4", "font-size-adjust: 0.4"], ["font-size-adjust: from-font", "font-size-adjust: 0.4"],
        ["font-size-adjust: cap-height from-font", "font-size-adjust: cap-height 0.8"], ["font-size-adjust: ch-width from-font", "font-size-adjust: ch-width 0.45"],
        ["font-size-adjust: ic-width from-font", "font-size-adjust: ic-width 0.9"], ["font-size-adjust: ic-height from-font", "font-size-adjust: ic-height 0.6"]]);
});

suite.test("font-size-adjust", "inherits the number that from-font computes to (§3.4)", (runner) => {
    const fonts = [[cases.font()], [cases.font({ x: 800 })]];
    const found = cases.sizes(runner, fonts, "font-size-adjust: from-font", "A<b>A</b><c>A</c>", "b, c { font-family: Two } c { font-size-adjust: from-font }");
    cases.near(found, [100, 50, 100], "parent, child that inherits and child with a from-font of its own");
});

suite.test("font-size-adjust", "is none when the first available font lacks the metric of from-font (§3.4)", (runner) => {
    const bare = cases.font({ bare: true });
    for (const metric of ["ch-width", "ic-width", "ic-height"]) {
        const found = cases.sizes(runner, [[bare], [cases.font({ letter: 0x42 })]], "font-size-adjust: " + metric + " from-font", "AB");
        cases.near(found, [100, 100], metric);
    }
    cases.computed(runner, [bare], [["font-size-adjust: ch-width from-font", "font-size-adjust: none"],
        ["font-size-adjust: ic-width from-font", "font-size-adjust: none"]]);
});

suite.test("font-size-adjust", "assumes the metrics that a font lacks as CSS Values 4 (§6.1.1) does (§3.4)", (runner) => {
    // CSS Fonts 5 leaves this open (issue 6384). Values 4: 0.5em for ex and ch, the ascent, 0.8em here, for cap, and 1em for ic.
    for (const [metric, expected] of [["ex-height", 50], ["cap-height", 31.25], ["ch-width", 50], ["ic-width", 25], ["ic-height", 25]]) {
        cases.near(cases.sizes(runner, [[cases.unmeasured()]], "font-size-adjust: " + metric + " 0.25", "1"), [expected], metric);
    }
});

suite.test("font-size-adjust", "assumes the metrics that a fallback font lacks when from-font has a number (§3.4)", (runner) => {
    const fonts = [[cases.font()], [cases.unmeasured()]];
    for (const [metric, expected] of [["ex-height", 80], ["cap-height", 100], ["ch-width", 90], ["ic-width", 90], ["ic-height", 60]]) {
        cases.near(cases.sizes(runner, fonts, "font-size-adjust: " + metric + " from-font", "A1"), [100, expected], metric);
    }
});

suite.test("font-size-adjust", "drops what its grammar does not have (§3.4)", (runner) => {
    const size = (value) => cases.sizes(runner, [[cases.font()]], "font-size-adjust: 0.2; font-size-adjust: " + value)[0];
    for (const invalid of ["ex-height", "ex-height none", "from-font ex-height", "0.4 0.4", "ex-height cap-height 0.4", "from-font 0.4", "auto", "ic-height -1",
        "0.4em", "cap-height 40%", "x-height 0.4", "0.4, 0.4"]) {
        Expect.near(size(invalid), 50, invalid);
    }
    for (const [valid, expected] of [["EX-Height 0.4", 100], ["cap-height calc(0.2 * 3)", 75], ["Cap-Height From-Font", 100], ["NONE", 100]]) {
        Expect.near(size(valid), expected, valid);
    }
});

suite.test("font-size-adjust", "brings a math function below zero to zero, as CSS Values 4 (§10.12) says (§3.4)", (runner) => {
    const found = cases.sizes(runner, [[cases.font()]], "font-size-adjust: 0.2; font-size-adjust: calc(0.2 - 0.5)");
    assert.ok(found.every((size) => size < 0.01), "text without a size: " + found.join());
});

suite.test("font-family", "takes the placeholder xxx as the name of a family, since CSS Fonts 4 (§2.1.5) has no such generic one (§3.1.1)", (runner) => {
    const width = runner.render({
        xml: "<r><a>A</a></r>", files: { "own.ttf": cases.font().build() },
        css: "@font-face { font-family: xxx; src: url(own.ttf) } a { display: block; font-family: xxx, Mono; font-size: 100px; line-height: 100px }"
    }).page().of("glyph")[0].width;
    Expect.near(width, 35);
});

suite.test("font-size-adjust", "accepts the CSS-wide keywords (§1.1)", (runner) => {
    const size = (value) => cases.sizes(runner, [[cases.font()]], "font-size-adjust: 0.2", "<b>A</b>", "b { font-size-adjust: 0.8; font-size-adjust: " + value + " }")[0];
    for (const [keyword, expected] of [["initial", 100], ["inherit", 50], ["unset", 50], ["revert", 50], ["revert-layer", 50]]) {
        Expect.near(size(keyword), expected, keyword);
    }
});

suite.test("font-size-adjust", "preserves the x height of the desired font in the fallback ones, as in the example of Verdana (§3.4)", (runner) => {
    // Verdana and Times have the aspect values of the example, 0.545 and 0.447.
    const fonts = [[545, 0x41], [400, 0x42], [447, 0x43]].map(([x, letter]) => [cases.font({ x, letter })]);
    cases.near(cases.sizes(runner, fonts, "", "ABC"), [100, 100, 100], "without the property");
    cases.near(cases.sizes(runner, fonts, "font-size-adjust: 0.545", "ABC"), [100, 136.25, 121.92], "with the property");
});

suite.test("font-size-adjust", "makes two spans match when the value is the aspect value of the font, as in the example (§3.4)", (runner) => {
    const spans = (value) => {
        const page = cases.page(runner, [[cases.font({ x: 448 })]], "", "<b>A</b><c>A</c>", "b { background: #ff0000 } c { background: #0000ff; font-size-adjust: "
            + value + " }");
        return [page.box("#ff0000"), page.box("#0000ff")];
    };
    const [left, right] = spans(0.5);
    Expect.near(right.width, left.width * 0.5 / 0.448, "the box on the right is a bit bigger");
    const [plain, same] = spans(0.448);
    Expect.near(same.width, plain.width, "width");
    Expect.near(same.height, plain.height, "height");
});

suite.test("font-size-adjust", "changes the units that come from font metrics, and not em or a numeric line-height (§3.4)", (runner) => {
    // Half of the x height of the font halves the used size.
    const width = (unit) => cases.page(runner, [[cases.font()]], "font-size-adjust: 0.2; height: 10px; background: #ff0000; width: 1" + unit, "").box("#ff0000").width;
    for (const [unit, expected] of [["ex", 20], ["cap", 40], ["ch", 22.5], ["ic", 45], ["em", 100]]) {
        Expect.near(width(unit), expected, unit);
    }
    const lines = cases.glyphs(runner, [[cases.font()]], "font-size-adjust: 0.2; line-height: 1.2; white-space: pre", "A\nA");
    Expect.near(lines[1].y - lines[0].y, 120, "line-height");
    Expect.near(lines[0].size, 50, "size of the text");
});

suite.test(["font-size-adjust", "@font-face / size-adjust"], "uses the metric that size-adjust has changed (§3.4)", (runner) => {
    const fonts = [[cases.font(), "size-adjust: 50%"], [cases.font({ letter: 0x42, x: 800 })]];
    const [first, second] = cases.glyphs(runner, fonts, "font-size-adjust: from-font", "AB");
    Expect.near(first.width, 17.5, "the first font only has its size-adjust");
    Expect.near(second.width, 8.75, "the second one matches an x height of 0.2em");
});

suite.test("font-size-adjust", "normalizes upright text in vertical lines (§3.4)", (runner) => {
    const css = "writing-mode: vertical-rl; text-orientation: upright; height: 400px; font-size-adjust: ";
    for (const [value, size] of [["ic-height 0.3", 50], ["ic-width 0.45", 50], ["ic-height from-font", 100]]) {
        const [first, second] = cases.glyphs(runner, [[cases.font()]], css + value, "\u6C34\u6C34");
        Expect.near(first.size, size, value);
        Expect.near(second.y - first.y, 0.6 * size, value + " advance height");
    }
});

suite.test("env(preferred-text-scale)", "is 1 when the user has no preference (§2.2)", (runner) => {
    const width = (value) => runner.render({ xml: "<r><a/></r>", css: "a { display: block; height: 10px; background: #ff0000; width: 7px; width: " + value + " }" })
        .page().box("#ff0000").width;
    Expect.near(width("calc(100px * env(preferred-text-scale))"), 100, "alone");
    Expect.near(width("calc(100px * env(preferred-text-scale, 3))"), 100, "the fallback is not used");
});

suite.test("font-size", "computes medium to 16px, which is also the initial size, at a text scale factor of 1 (§2)", (runner) => {
    const sizes = cases.unstyled(runner, "<a>A</a><b><c>B</c></b>", "b { font-size: 30px } c { font-size: medium }").of("glyph");
    cases.near(sizes.map((glyph) => glyph.size), [16, 16], "initial size and medium");
});

suite.test(["font-size", "env(preferred-text-scale)"], "gives the sizes of the examples at a text scale factor of 1 (§2.3)", (runner) => {
    const dampen = (first, second) => "--dampen-factor: calc(" + first + " + (" + second + " / env(preferred-text-scale)))";
    const sizes = cases.unstyled(runner, "<a>A</a><b>B</b><c>C</c>", "a { " + dampen("0.5", "0.5") + "; font-size: calc(2rem * var(--dampen-factor)) } b { "
        + dampen("0.4", "0.6") + "; font-size: calc(1.5rem * var(--dampen-factor)) }").of("glyph");
    cases.near(sizes.map((glyph) => glyph.size), [32, 24, 16], "heading, button and body");
    const nested = cases.unstyled(runner, "<a>A</a><b>B<a>C</a></b>", "a { font-size: 1rem } b { font-size: 20px }").of("glyph");
    cases.near(nested.map((glyph) => glyph.size), [16, 20, 16], "1rem, 20px and 1rem inside it");
});
