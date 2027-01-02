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
import { LEFT, MathProbe, PLUS } from "../support/MathProbe.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("mathml-core-elements");
const probe = new MathProbe();
const RED = "#ff0000";
const MN = (letter) => "<mn>" + letter + "</mn>";
const CELL = (content, attributes = "") => "<mtd" + attributes + ">" + content + "</mtd>";

suite.test("2.1.1", "a block formula takes the whole width and centres its content in it", (runner) => {
    const { page, letter } = probe.render(runner, {}, MN("A"), {
        attributes: " display=\"block\"", css: "w { display: block; width: 500px } math { background: " + RED + " }", wrap: (math) => "<w>" + math + "</w>"
    });
    Expect.box(page.box(RED), { x: 0, width: 500, height: 80 }, "formula");
    Expect.near(probe.centre(letter("A")), 250, "content");
});

suite.test("2.1.1", "an inline formula is aligned with the baseline of the text around it", (runner) => {
    const { letter } = probe.render(runner, {}, MN("A"), { wrap: (math) => "B" + math + "C" });
    Expect.near(letter("A").y, letter("B").y, "baseline");
    Expect.near(letter("A").x, probe.end(letter("B")), "after the text");
    Expect.near(letter("C").x, probe.end(letter("A")), "before the text");
});

suite.test("2.1.1", "the font family of the parent is not inherited", (runner) => {
    const page = runner.render({ xml: "<r><math xmlns=\"http://www.w3.org/1998/Math/MathML\"><mn>1</mn></math></r>" }).page();
    const [glyph] = page.of("glyph").filter((item) => item.text === "1");
    assert.ok(!glyph.font.includes("Mono"), "the root has a monospaced font and the formula " + glyph.font);
});

suite.test("2.1.1", "alttext and the reserved attributes have no effect", (runner) => {
    const places = (attributes, more) => probe.render(runner, {}, "<mrow" + more + ">" + MN("A") + "<mo>+</mo>" + MN("B") + "</mrow>", { attributes })
        .glyphs.map((glyph) => [glyph.index, glyph.x, glyph.y]);
    assert.deepEqual(places(" alttext=\"C\"", " intent=\"sum\" arg=\"a\" data-c=\"C\" tabindex=\"1\" nonce=\"C\" autofocus=\"\" onclick=\"C\""), places("", ""));
});

suite.test("2.1.4", "id, class and style have the meaning that they have in HTML", (runner) => {
    const css = ".one { color: #ff0000 } #two { color: #00ff00 }";
    const { letter } = probe.render(runner, {}, "<mn class=\"zero one\">A</mn><mn id=\"two\">B</mn><mn style=\"color: #0000ff\">C</mn>", { css });
    [["A", "#ff0000"], ["B", "#00ff00"], ["C", "#0000ff"]].forEach(([name, color]) => Expect.color(letter(name).color.rgb, color, name));
});

suite.test("2.1.5", "mathcolor paints the bar of a fraction and mathbackground its box", (runner) => {
    const { page } = probe.render(runner, { constants: { fractionRuleThickness: 60 } },
        "<mfrac mathcolor=\"#ff0000\" mathbackground=\"#00ff00\">" + MN("A") + MN("B") + "</mfrac>");
    Expect.near(page.box(RED).height, 6, "bar");
    assert.ok(page.has("#00ff00"), "background");
});

suite.test("2.1.6", "displaystyle and scriptlevel on the math element are hints that its own style sheet does not override", (runner) => {
    const { letter } = probe.render(runner, {}, "<mfrac>" + MN("A") + MN("B") + "</mfrac>", { attributes: " scriptlevel=\"1\" displaystyle=\"true\"" });
    // The size of the math element is inherited, so that only the change of level of its parts could make them smaller.
    Expect.near(letter("A").size, 100, "display style keeps the level");
});

suite.test("2.2.1", "requiredExtensions supports the namespace of MathML", (runner) => {
    const wrap = (math) => "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"400\" height=\"220\" font-size=\"100\"><switch>"
        + "<foreignObject width=\"300\" height=\"200\" requiredExtensions=\"http://www.w3.org/1998/Math/MathML\">" + math + "</foreignObject>"
        + "<text y=\"100\">C</text></switch></svg>";
    const { glyphs } = probe.render(runner, {}, MN("A") + MN("B"), { wrap, css: "svg { font-family: Own }" });
    assert.deepEqual(glyphs.map((glyph) => glyph.index), [1, 2], "the formula and not the text");
});

suite.test("2.2.2", "the alignment properties have no effect", (runner) => {
    const css = "math, mrow { align-content: end; justify-content: end } mn { align-self: end; justify-self: end }";
    const places = (more) => probe.render(runner, { inks: { 2: [-200, 300] } }, "<mrow>" + MN("A") + MN("B") + "</mrow>",
        { css: "mrow { width: 300px; height: 200px } " + more }).glyphs.map((glyph) => [glyph.x, glyph.y]);
    assert.deepEqual(places(css), places(""));
});

suite.test("2.2.2", "white-space does not break the text of a token", (runner) => {
    const { letter } = probe.render(runner, {}, "<mtext>A&#10;B</mtext>", { css: "mtext { white-space: pre-line }" });
    Expect.near(letter("B").y, letter("A").y, "one line");
    assert.ok(letter("B").x > letter("A").x, "one after the other");
});

suite.test("2.2.4", "the line height of text takes the USE_TYPO_METRICS flag into account", (runner) => {
    const distance = (selection) => {
        // The typographic metrics add up to 1000 units and those of hhea to 3000.
        const os2 = { typo: [800, -200, 0], win: [2000, 1000], selection };
        const { letter } = probe.render(runner, { os2, hhea: [2000, -1000, 0] }, MN("C"),
            { css: "a { line-height: normal } p { display: block }", wrap: () => "<p>A</p><p>B</p>" });
        return letter("B").y - letter("A").y;
    };
    Expect.near(distance(0xc0), 100, "with the flag");
    Expect.near(distance(0x40), 300, "without it");
});

suite.test("3.2.1.1", "a token with an element inside is a block box with a normal line height", (runner) => {
    const { page, letter } = probe.render(runner, {}, "<mtext><q xmlns=\"\">A</q></mtext>",
        { css: "a { line-height: 300px } mtext { background: " + RED + " }" });
    Expect.box(page.box(RED), { y: letter("A").y - 80, height: 100, width: 35 }, "line of 800 and 200 units");
});

suite.test("3.2", "a token or a layout element with another display is laid out as CSS says", (runner) => {
    const css = (selector) => selector + " { display: block; width: 300px; padding: 0; background: " + RED + " }";
    for (const [selector, content] of [["mn", MN("A")], ["mo", "<mo>A</mo>"], ["mspace", "<mspace/>" + MN("A")], ["mrow", "<mrow>" + MN("A") + "</mrow>"],
        ["mfrac", "<mfrac>" + MN("A") + MN("B") + "</mfrac>"], ["msqrt", "<msqrt>" + MN("A") + "</msqrt>"], ["mpadded", "<mpadded>" + MN("A") + "</mpadded>"],
        ["msub", "<msub>" + MN("A") + MN("B") + "</msub>"], ["munder", "<munder>" + MN("A") + MN("B") + "</munder>"],
        ["mmultiscripts", "<mmultiscripts>" + MN("A") + MN("B") + MN("C") + "</mmultiscripts>"]]) {
        const height = selector === "mspace" ? " mspace { height: 20px }" : "";
        const { page, glyphs } = probe.render(runner, {}, content, { css: css(selector) + height });
        Expect.near(page.box(RED).width, 300, selector);
        assert.ok(glyphs.every((glyph) => glyph.index <= 12), "no sign of its own: " + selector);
    }
});

suite.test("3.2.5", "mspace clamps a negative height, not the sum", (runner) => {
    const { page, letter } = probe.render(runner, {}, MN("A") + "<mspace width=\"10px\" height=\"-30px\" depth=\"40px\"/>",
        { css: "mspace { background: " + RED + " }" });
    Expect.box(page.box(RED), { y: letter("A").y, height: 10 }, "under the baseline");
});

suite.test("3.2.5", "mspace takes its size from the CSS properties over its attributes", (runner) => {
    const { page, letter } = probe.render(runner, {}, MN("A") + "<mspace width=\"10px\" height=\"30px\"/>",
        { css: "mspace { background: " + RED + "; width: 50px; height: 70px }" });
    // The ascent is still that of the height attribute.
    Expect.box(page.box(RED), { y: letter("A").y - 30, width: 50, height: 70 }, "box");
});

suite.test("3.2.5", "a percentage is no height or depth of an mspace", (runner) => {
    const { page } = probe.render(runner, {}, MN("A") + "<mspace width=\"10px\" height=\"50%\" depth=\"20px\"/>", { css: "mspace { background: " + RED + " }" });
    Expect.near(page.box(RED).height, 20, "only the depth");
});

suite.test("3.2.6", "a style sheet can put quotes around ms", (runner) => {
    // MathML 4 draws quotes of its own, unless these attributes are empty.
    const string = "<ms lquote=\"\" rquote=\"\" class=\"DE\">A</ms>";
    const indexes = (sheet) => probe.render(runner, {}, string, { css: sheet }).glyphs.sort((a, b) => a.x - b.x).map((glyph) => glyph.index);
    assert.deepEqual(indexes(""), [1], "no style sheet");
    assert.deepEqual(indexes("ms:before, ms:after { content: \"C\" }"), [3, 1, 3], "a string");
    assert.deepEqual(indexes("ms:before { content: attr(class) }"), [4, 5, 1], "an attribute");
});

suite.test("3.5.1", "the middle of a table is on the math axis", (runner) => {
    const table = "<mtable>" + ["A", "B", "C"].map((letter) => "<mtr>" + CELL(MN(letter)) + "</mtr>").join("") + "</mtable>";
    const { page, letter } = probe.render(runner, { constants: { axisHeight: 250 } }, MN("L") + table, { css: "mtable { background: " + RED + " }" });
    const box = page.box(RED);
    Expect.near(box.y + box.height / 2, letter("L").y - 25, "middle");
});

suite.test("3.5.3", "a cell has a padding of 0.5ex and 0.4em around the ink of its content", (runner) => {
    const { page, letter } = probe.render(runner, {}, "<mtable><mtr>" + CELL(MN("A")) + "</mtr></mtable>", { css: "mtd { background: " + RED + " }" });
    // One ex is 500 units.
    Expect.near(page.box(RED).width, 35 + 80, "width");
    Expect.near(letter("A").x - page.box(RED).x, 40, "left");
    Expect.near(page.box(RED).height, 80 + 50, "height");
});

suite.test("3.1.3", "the operators of a cell stretch to the content of the cell, and those of a row to its table", (runner) => {
    const parts = { inks: { 22: [0, 2000], 23: [0, 6000] }, vertical: { [LEFT]: { variants: [[LEFT, 800], [22, 2000], [23, 6000]] } } };
    const cell = "<mtable><mtr>" + CELL("<mo>(</mo>" + probe.sized(90, 0)) + "</mtr><mtr>" + CELL(probe.sized(90, 0)) + "</mtr></mtable>";
    const { all } = probe.render(runner, parts, "<mrow><mo>(</mo>" + cell + "</mrow>");
    assert.equal(all(22).length, 1, "in the cell, 180px around the axis");
    assert.equal(all(23).length, 1, "beside the table");
    assert.ok(all(23)[0].x < all(22)[0].x, "the larger one is outside");
});

suite.test("3.5.3", "columnspan and rowspan are parsed as in HTML", (runner) => {
    const columns = (value) => {
        const body = "<mtable><mtr>" + CELL(MN("A")) + CELL(MN("B")) + "</mtr><mtr>" + CELL(MN("C"), " columnspan=\"" + value + "\"") + CELL(MN("D"))
            + "</mtr></mtable>";
        const { letter } = probe.render(runner, {}, body);
        // With a span of one, D is centred in the column of B.
        return Math.abs(probe.centre(letter("D")) - probe.centre(letter("B"))) < 1 ? 1 : 2;
    };
    for (const [value, span] of [["2", 2], [" 2", 2], ["+2", 2], ["2.9", 2], ["2x", 2], ["0", 1], ["-2", 1], ["two", 1]]) {
        assert.equal(columns(value), span, "columnspan " + value);
    }
    const rows = (value) => {
        const row = (letter) => "<mtr>" + CELL(MN(letter)) + "</mtr>";
        const body = "<mtable><mtr>" + CELL(MN("A"), " rowspan=\"" + value + "\"") + CELL(MN("B")) + "</mtr>" + row("C") + row("D") + "</mtable>";
        const { letter } = probe.render(runner, {}, body);
        return ["C", "D"].filter((name) => letter(name).x > probe.end(letter("A"))).length;
    };
    for (const [value, covered] of [["1", 0], ["2", 1], ["3", 2], ["0", 2], ["-1", 0], ["two", 0]]) {
        assert.equal(rows(value), covered, "rows under a rowspan of " + value);
    }
});

suite.test("3.5", "a table in a right-to-left formula has its first column at the right", (runner) => {
    const { letter } = probe.render(runner, {}, "<mtable><mtr>" + CELL(MN("A")) + CELL(MN("B")) + "</mtr></mtable>", { attributes: " dir=\"rtl\"" });
    assert.ok(letter("A").x > letter("B").x);
});

suite.test("3.6", "maction with an action shows its first child", (runner) => {
    const { glyphs } = probe.render(runner, {}, "<maction actiontype=\"statusline\">" + MN("A") + MN("B") + "</maction>");
    assert.deepEqual(glyphs.map((glyph) => glyph.index), [1]);
});

suite.test("3.7", "a style sheet can choose an annotation by its encoding", (runner) => {
    const body = "<semantics>" + MN("A") + "<annotation encoding=\"application/x-tex\">B</annotation>"
        + "<annotation-xml encoding=\"application/xhtml+xml\"><q xmlns=\"\">C</q></annotation-xml></semantics>";
    const indexes = (css) => probe.render(runner, {}, body, { css }).glyphs.map((glyph) => glyph.index);
    assert.deepEqual(indexes(""), [1], "the encoding alone has no effect");
    assert.deepEqual(indexes("semantics > :first-child { display: none } semantics > annotation-xml[encoding=\"APPLICATION/XHTML+XML\" i]"
        + " { display: inline-block }"), [3], "the annotation in XML");
});

suite.test("4.1", "a math display on the elements of a table computes to their table display", (runner) => {
    const body = MN("L") + "<mtable><mtr>" + CELL(MN("A")) + CELL(MN("B")) + "</mtr><mtr>" + CELL(MN("C")) + CELL(MN("D")) + "</mtr></mtable>";
    const places = (css) => probe.render(runner, {}, body, { css }).glyphs.map((glyph) => [glyph.index, Math.round(glyph.x), Math.round(glyph.y)]);
    const expected = places("");
    assert.deepEqual(places("mtr, mtd { display: block math }"), expected, "rows and cells");
    assert.deepEqual(places("mtr, mtd { display: inline math }"), expected, "rows and cells, inline");
    assert.deepEqual(places("mtable { display: inline math }"), expected, "inline table");
});

suite.test("4.1", "inline math keeps the layout of each element", (runner) => {
    const body = MN("L") + "<mfrac>" + MN("A") + "<msup>" + MN("B") + MN("C") + "</msup></mfrac><nothing>" + MN("D") + "<mo>+</mo>" + MN("E") + "</nothing>";
    const places = (css) => probe.render(runner, { constants: { fractionNumeratorShiftUp: 500, fractionDenominatorShiftDown: 600 } }, body, { css })
        .glyphs.map((glyph) => [glyph.index, Math.round(glyph.x), Math.round(glyph.y)]);
    assert.deepEqual(places("math * { display: inline math }"), places(""));
});

suite.test("4.1", "a row can be laid out as a grid, as in the example", (runner) => {
    const grid = "<mrow>" + MN("A") + MN("B") + MN("C") + "</mrow>";
    const { letter } = probe.render(runner, {}, grid, { css: "mrow { display: grid; grid-template-columns: 150px 150px; grid-template-rows: 150px 150px }" });
    Expect.near(letter("B").x - letter("A").x, 150, "second column");
    Expect.near(letter("B").y, letter("A").y, "same row");
    Expect.near(letter("C").x, letter("A").x, "first column");
    Expect.near(letter("C").y - letter("A").y, 150, "second row");
});

suite.test("4.5", "auto-add looks at the inherited math-style and not at that of the element", (runner) => {
    const size = (parent, own) => {
        const { letter } = probe.render(runner, {}, "<mrow><mn>A</mn></mrow>", { css: "mrow { math-style: " + parent + " } mn { math-depth: auto-add;"
            + " math-style: " + own + " }" });
        return letter("A").size;
    };
    Expect.near(size("normal", "compact"), 100, "normal parent");
    Expect.near(size("compact", "normal"), 70, "compact parent");
});

suite.test("2.1.6", "the four styles of TeX come from displaystyle and scriptlevel", (runner) => {
    const sizes = (attributes) => {
        const { letter } = probe.render(runner, { constants: { subscriptShiftDown: 200, subscriptTopMax: 1000 } }, "<mstyle" + attributes + "><munder><mo>\u2211</mo>" + MN("A")
            + "</munder>" + MN("B") + "</mstyle>");
        return [letter("B").size, letter("A").y > letter("B").y + 30 ? "under" : "beside"];
    };
    const cases = [["true", 0, 100, "under"], ["false", 0, 100, "beside"], ["false", 1, 70, "beside"], ["false", 2, 50, "beside"]];
    for (const [style, level, size, place] of cases) {
        const found = sizes(" displaystyle=\"" + style + "\" scriptlevel=\"" + level + "\"");
        Expect.near(found[0], size, style + " " + level);
        assert.equal(found[1], place, style + " " + level);
    }
});

suite.test("3.3.1", "the spacing of an operator appears once in a nested formula", (runner) => {
    const { letter, all } = probe.render(runner, {}, MN("A") + "<mrow><mrow><mo>+</mo></mrow></mrow>" + MN("B"));
    const plus = all(PLUS)[0];
    Expect.near(plus.x - probe.end(letter("A")), 400 / 18, "before");
    Expect.near(letter("B").x - probe.end(plus), 400 / 18, "after");
});
