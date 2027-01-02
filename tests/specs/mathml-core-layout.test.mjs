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
import { INTEGRAL, MathProbe, PLUS, ROOT } from "../support/MathProbe.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("mathml-core-layout");
const probe = new MathProbe();
const RED = "#ff0000";
const GREEN = "#00ff00";
const SIGN = { [ROOT]: { variants: [[ROOT, 800]] } };
const MN = (letter) => "<mn>" + letter + "</mn>";

suite.test("3.1.2", "the box metrics of a token are those of the ink of its text", (runner) => {
    const { page, letter } = probe.render(runner, { inks: { 2: [-200, 300] } }, MN("L") + MN("B"), { css: "mn + mn { background: " + RED + " }" });
    Expect.box(page.box(RED), { x: 90, y: letter("L").y - 30, width: 40, height: 50 }, "ink of B");
});

suite.test("3.1.2", "the margins of math boxes do not collapse", (runner) => {
    const css = "mn { margin: 20px 0 30px } mrow { background: " + RED + " }";
    const { page, letter } = probe.render(runner, {}, "<mrow>" + MN("A") + "</mrow>", { css });
    Expect.box(page.box(RED), { y: letter("A").y - 100, height: 130 }, "the row holds the margins of its child");
});

suite.test("3.1.2", "a given height puts the content at the block-start edge", (runner) => {
    const { page, letter } = probe.render(runner, {}, MN("A"), { css: "mn { height: 150px; background: " + RED + " }" });
    Expect.box(page.box(RED), { y: letter("A").y - 80, height: 150 }, "box");
});

suite.test("3.1.2", "the padding, the border and the margin at the end add to the italic correction", (runner) => {
    const gap = (css) => {
        const { letter } = probe.render(runner, { italics: { 1: 100 } }, "<msup>" + MN("A") + MN("B") + "</msup>", { css: "msup > :first-child { " + css + " }" });
        return letter("B").x - probe.end(letter("A"));
    };
    Expect.near(gap(""), 10, "correction of the glyph");
    // The box grows by 7px and its italic correction, which goes after the box, by as much.
    Expect.near(gap("padding-right: 7px"), 24, "padding");
    Expect.near(gap("border-right: 7px solid"), 24, "border");
    Expect.near(gap("margin-right: 7px"), 24, "margin");
});

suite.test("3.1.2", "the padding, the border and the margin at the start move the top accent attachment", (runner) => {
    for (const css of ["padding-left: 10px", "border-left: 10px solid", "margin-left: 10px"]) {
        const { letter } = probe.render(runner, { accents: { 1: 100 } }, "<mover>" + MN("L") + MN("A") + "</mover>", { css: "mn + mn { " + css + " }" });
        // The point is 100 units into the glyph, at 70 percent, and half of the base is 45px.
        Expect.near(letter("A").x - letter("L").x, 45 - 7, css);
    }
});

suite.test("3.1.4", "the bar of a fraction is painted over the backgrounds of its children", (runner) => {
    const above = "<mpadded height=\"50px\" depth=\"0\" voffset=\"-30px\"><mspace width=\"100px\" height=\"50px\"/></mpadded>";
    const { page } = probe.render(runner, {}, "<mfrac linethickness=\"10px\">" + above + "<mspace width=\"100px\" height=\"10px\"/></mfrac>",
        { css: "mfrac { color: " + RED + " } mspace { background: blue }" });
    const bar = page.box(RED);
    Expect.near(bar.height, 10, "thickness");
    Expect.color(page.colorAt(bar.x + bar.width / 2, bar.y + 5), RED, "over the box that falls on it");
});

suite.test("3.3.1.2", "the italic correction of a slanted child goes before a child that is not slanted", (runner) => {
    const place = (italics, content) => {
        const { letter } = probe.render(runner, { italics }, content);
        return letter("B").x - probe.end(letter("A"));
    };
    Expect.near(place({ 1: 100 }, MN("A") + MN("B")), 10, "upright after slanted");
    Expect.near(place({ 1: 100, 2: 50 }, MN("A") + MN("B")), 0, "slanted after slanted");
    Expect.near(place({ 2: 50 }, MN("A") + MN("B")), 0, "slanted after upright");
});

suite.test("3.3.1.2", "the size of a row includes the italic correction of its last child", (runner) => {
    const { page } = probe.render(runner, { italics: { 1: 100 } }, "<mrow>" + MN("A") + "</mrow>", { css: "mrow { background: " + RED + " }" });
    Expect.near(page.box(RED).width, 45, "glyph and correction");
});

suite.test("3.3.1.2", "an operator is not slanted", (runner) => {
    const { letter, all } = probe.render(runner, { italics: { [INTEGRAL]: 200 } },
        MN("A") + "<mo form=\"infix\" lspace=\"0\" rspace=\"0\">\u222b</mo>" + MN("B"));
    Expect.near(letter("B").x, probe.end(all(INTEGRAL)[0]), "no italic correction after it");
});

suite.test("3.3.1.2", "the ascent and the descent of a row are the largest of its children", (runner) => {
    const { page, letter } = probe.render(runner, { inks: { 2: [-200, 300] } }, "<mrow>" + MN("A") + MN("B") + "</mrow>",
        { css: "mrow { background: " + RED + " }" });
    Expect.box(page.box(RED), { y: letter("A").y - 80, height: 100 }, "row");
});

suite.test("3.3.1.2", "a right-to-left row goes from the right with its spacing mirrored", (runner) => {
    const { letter, all } = probe.render(runner, {}, MN("A") + "<mo lspace=\"10px\" rspace=\"20px\">+</mo>" + MN("B"), { attributes: " dir=\"rtl\"" });
    const plus = all(PLUS)[0];
    Expect.near(letter("A").x - probe.end(plus), 10, "lspace on the right");
    Expect.near(plus.x - probe.end(letter("B")), 20, "rspace on the left");
});

suite.test("3.3.2", "only in-flow children count", (runner) => {
    const body = "<mfrac>" + MN("A") + "<mtext>C</mtext>" + MN("B") + "</mfrac>";
    for (const css of ["mtext { display: none }", "mtext { position: absolute; left: 500px }"]) {
        const { page, letter } = probe.render(runner, { constants: { fractionRuleThickness: 60 } }, body, { css: css + " mfrac { color: " + RED + " }" });
        assert.ok(page.has(RED), "a fraction with its bar: " + css);
        Expect.near(probe.centre(letter("A")), probe.centre(letter("B")), "one over the other: " + css);
    }
});

suite.test("3.3.2.1", "the bar is as wide as a content box of a given width and the math content is in its middle", (runner) => {
    const { page, letter } = probe.render(runner, { constants: { fractionRuleThickness: 60 } }, "<mfrac>" + MN("A") + MN("B") + "</mfrac>",
        { css: "mfrac { width: 300px; color: " + RED + " }" });
    const bar = page.box(RED);
    Expect.near(bar.width, 300, "bar");
    Expect.near(probe.centre(letter("A")), bar.x + 150, "numerator");
    Expect.near(probe.centre(letter("B")), bar.x + 150, "denominator");
});

suite.test("3.3.2.1", "the ascent and the descent come from the shifted parts and from the bar", (runner) => {
    const constants = { axisHeight: 250, fractionRuleThickness: 60, fractionNumeratorShiftUp: 500, fractionDenominatorShiftDown: 600 };
    const box = (content, inks, more = {}) => {
        const { page, letter } = probe.render(runner, { constants: { ...constants, ...more }, inks }, MN("L") + "<mfrac>" + content + "</mfrac>",
            { css: "mfrac { background: " + GREEN + " }" });
        const found = page.box(GREEN);
        return [letter("L").y - found.y, found.y + found.height - letter("L").y];
    };
    const plain = box(MN("A") + MN("B"), {});
    Expect.near(plain[0], 50 + 56, "numerator shift and its ascent");
    Expect.near(plain[1], 60, "denominator shift and its descent");
    const deep = box(MN("A") + MN("B"), { 2: [-300, 500] });
    Expect.near(deep[1], 60 + 21, "denominator with a descender");
});

suite.test("3.3.2.1", "the ink descent of the numerator takes part in its gap", (runner) => {
    const constants = { axisHeight: 250, fractionRuleThickness: 60, fractionNumeratorGapMin: 100 };
    const { letter } = probe.render(runner, { constants, inks: { 1: [-300, 500] } }, MN("L") + "<mfrac>" + MN("A") + MN("B") + "</mfrac>");
    Expect.near(probe.rise(letter("L"), letter("A")), 250 + 30 + 100 + 210, "numerator", 3);
});

suite.test("3.3.2.2", "a fraction without bar uses the constants of a stack", (runner) => {
    const constants = { stackTopShiftUp: 400, stackBottomShiftDown: 500, stackTopDisplayStyleShiftUp: 700, stackBottomDisplayStyleShiftDown: 900,
        fractionNumeratorShiftUp: 999, fractionDenominatorShiftDown: 999, fractionNumeratorDisplayStyleShiftUp: 999,
        fractionDenominatorDisplayStyleShiftDown: 999 };
    const content = MN("L") + "<mfrac linethickness=\"0\">" + MN("A") + MN("B") + "</mfrac>";
    const shifts = (style, more) => {
        const { letter } = probe[style](runner, { constants: { ...constants, ...more } }, content);
        return [probe.rise(letter("L"), letter("A")), -probe.rise(letter("L"), letter("B"))];
    };
    const cases = [
        ["render", {}, 400, 500, "compact"],
        // The gap is 500 - 560 + 400 = 340 units: the shifts share the 100 that are missing.
        ["render", { stackGapMin: 440 }, 450, 550, "compact with a gap"],
        ["display", {}, 700, 900, "display"],
        // The gap is 900 - 800 + 700 = 800 units.
        ["display", { stackDisplayStyleGapMin: 1000 }, 800, 1000, "display with a gap"]
    ];
    for (const [style, more, top, bottom, title] of cases) {
        const found = shifts(style, more);
        Expect.near(found[0], top, title + ", numerator", 3);
        Expect.near(found[1], bottom, title + ", denominator", 3);
    }
});

suite.test("3.3.2.2", "a fraction without bar has the box of its two parts and centres them", (runner) => {
    const constants = { axisHeight: 250, stackTopShiftUp: 400, stackBottomShiftDown: 500 };
    const { page, letter } = probe.render(runner, { constants }, MN("L") + "<mfrac linethickness=\"0\">" + MN("A") + MN("K") + "</mfrac>",
        { css: "mfrac { background: " + GREEN + " }" });
    Expect.box(page.box(GREEN), { y: letter("L").y - 96, height: 146, width: probe.width(11, 70) + 2 }, "box");
    Expect.near(probe.centre(letter("A")), probe.centre(letter("K")), "centred");
});

suite.test("3.3.3.2", "the radical sign starts at the top of the bar and the bar covers the base", (runner) => {
    const parts = {
        constants: { radicalVerticalGap: 100, radicalRuleThickness: 50, radicalExtraAscender: 60 },
        inks: { 22: [0, 1200] }, vertical: { [ROOT]: { variants: [[ROOT, 800], [22, 1200]] } }
    };
    const { page, letter, all } = probe.render(runner, parts, MN("L") + "<msqrt>" + MN("A") + "</msqrt>",
        { css: "msqrt { color: " + RED + "; background: " + GREEN + " }" });
    const base = letter("L").y;
    // The sign has to cover 950 units: the ink of the base, the gap and the bar.
    const sign = all(22)[0];
    assert.ok(sign !== undefined, "the variant that is large enough");
    Expect.near(sign.x, 90, "sign at the start");
    Expect.near(letter("A").x, 90 + probe.width(22), "base after it");
    Expect.box(page.box(RED), { x: letter("A").x, width: 35, y: base - 95, height: 5 }, "bar");
    Expect.near(sign.y, base - 95 + 120, "sign hanging from the bar");
    Expect.box(page.box(GREEN), { y: base - 101, height: 126 }, "extra ascender over the bar, and the whole sign");
});

suite.test("3.3.3.2", "the bar covers the italic correction of the row inside the radical", (runner) => {
    const { page } = probe.render(runner, { constants: { radicalRuleThickness: 50 }, italics: { 1: 100 } }, "<msqrt>" + MN("A") + "</msqrt>",
        { css: "msqrt { color: " + RED + " }" });
    Expect.near(page.box(RED).width, 45, "bar");
});

suite.test("3.3.3.2", "the sign of a right-to-left radical is at the right of its base", (runner) => {
    const { page, letter, all } = probe.render(runner, { constants: { radicalRuleThickness: 50 }, vertical: SIGN }, "<msqrt>" + MN("A") + "</msqrt>",
        { attributes: " dir=\"rtl\"", css: "msqrt { color: " + RED + " }" });
    Expect.near(all(ROOT)[0].x, probe.end(letter("A")), "sign");
    Expect.near(page.box(RED).x, letter("A").x, "bar");
});

suite.test("3.3.3.3", "the degree is raised from the bottom of the radical by the percentage and its own descent", (runner) => {
    const parts = {
        constants: { radicalVerticalGap: 100, radicalRuleThickness: 50, radicalExtraAscender: 60, radicalKernBeforeDegree: 100,
            radicalKernAfterDegree: -50, radicalDegreeBottomRaisePercent: 60 },
        inks: { 2: [-200, 300], 22: [0, 1200] }, vertical: { [ROOT]: { variants: [[ROOT, 800], [22, 1200]] } }
    };
    const { letter, all } = probe.render(runner, parts, MN("L") + "<mroot>" + MN("A") + MN("B") + "</mroot>");
    const base = letter("L").y;
    Expect.near(letter("B").x, 90 + 10, "kern before the degree");
    Expect.near(all(22)[0].x, 100 + 20 - 5, "kern after the degree");
    Expect.near(letter("A").x, 115 + probe.width(22), "base");
    // The radical goes from 101px over the baseline to 25px under it, and the degree has 10px of descent.
    Expect.near(letter("B").y, base + 25 - 0.6 * 126 - 10, "baseline of the degree");
});

suite.test("3.3.3.3", "the kerns of the degree are clamped", (runner) => {
    const parts = { constants: { radicalRuleThickness: 50, radicalKernBeforeDegree: -300, radicalKernAfterDegree: -5000 }, vertical: SIGN };
    const { letter, all } = probe.render(runner, parts, MN("L") + "<mroot>" + MN("A") + MN("B") + "</mroot>");
    Expect.near(letter("B").x, 90, "a negative kern before is zero");
    Expect.near(all(ROOT)[0].x, 90, "the kern after is at most the width of the degree");
});

suite.test("3.3.3.3", "a high degree makes the radical higher", (runner) => {
    const parts = { constants: { radicalRuleThickness: 50, radicalDegreeBottomRaisePercent: 60 }, inks: { 2: [0, 2000] } };
    const { page, letter } = probe.render(runner, parts, MN("L") + "<mroot>" + MN("A") + MN("B") + "</mroot>",
        { css: "mroot { background: " + GREEN + " }" });
    Expect.near(page.box(GREEN).y, letter("B").y - 100, "top of the degree");
});

suite.test("3.3.6", "an mpadded without attributes has the box of its content", (runner) => {
    const { page, letter } = probe.render(runner, { inks: { 2: [-200, 300] } }, MN("L") + "<mpadded>" + MN("B") + "</mpadded>",
        { css: "mpadded { background: " + RED + " }" });
    Expect.box(page.box(RED), { x: 90, y: letter("L").y - 30, width: 40, height: 50 }, "box");
});

suite.test("3.3.6.1", "a percentage or an invalid height and depth are those of the content", (runner) => {
    for (const attributes of [" height=\"50%\" depth=\"50%\"", " height=\"high\" depth=\"low\""]) {
        const { page, letter } = probe.render(runner, { inks: { 2: [-200, 300] } }, MN("L") + "<mpadded" + attributes + ">" + MN("B") + "</mpadded>",
            { css: "mpadded { background: " + RED + " }" });
        Expect.box(page.box(RED), { y: letter("L").y - 30, height: 50 }, attributes);
    }
});

suite.test("3.3.6.2", "a right-to-left mpadded takes its lspace from the right", (runner) => {
    const { page, letter } = probe.render(runner, {}, "<mpadded lspace=\"20px\" width=\"200px\">" + MN("A") + "</mpadded>",
        { attributes: " dir=\"rtl\"", css: "mpadded { background: " + RED + " }" });
    const box = page.box(RED);
    Expect.near(box.width, 200, "width");
    Expect.near(box.x + box.width - probe.end(letter("A")), 20, "lspace");
});

suite.test("3.3.7", "an mphantom aligns the parts of a fraction as in the example", (runner) => {
    const above = "<mrow>" + MN("A") + "<mo>+</mo>" + MN("B") + "<mo>+</mo>" + MN("C") + "</mrow>";
    const below = "<mrow>" + MN("A") + "<mphantom><mo form=\"infix\">+</mo>" + MN("B") + "</mphantom><mo>+</mo>" + MN("C") + "</mrow>";
    const { all } = probe.render(runner, {}, "<mfrac>" + above + below + "</mfrac>");
    assert.equal(all(2).length, 1, "the second B is hidden");
    for (const index of [1, 3]) {
        const [first, second] = all(index);
        Expect.near(second.x, first.x, "glyph " + index);
    }
    const signs = all(PLUS).map((glyph) => glyph.x).sort((a, b) => a - b);
    assert.equal(signs.length, 3, "one of the four signs is hidden");
    Expect.near(signs[2], signs[1], "second sign");
});

suite.test("5.1", "a font without MATH table places a fraction with the fallback values", (runner) => {
    // The axis is half of the height of an x, 250, and the rule thickness is that of the underline, 50.
    const content = MN("L") + "<mfrac>" + MN("A") + MN("B") + "</mfrac>";
    const compact = probe.render(runner, { bare: true }, content, { css: "mfrac { color: " + RED + " }" });
    const base = compact.letter("L");
    Expect.near(compact.letter("A").size, 71, "scale of a script");
    Expect.box(compact.page.box(RED), { y: base.y - 27.5, height: 5 }, "bar");
    Expect.near(probe.rise(base, compact.letter("A")), 250 + 25 + 50, "numerator", 3);
    Expect.near(probe.rise(base, compact.letter("B")), -(25 + 50 + 568 - 250), "denominator", 3);
    const display = probe.display(runner, { bare: true }, content);
    Expect.near(probe.rise(display.letter("L"), display.letter("A")), 250 + 25 + 150, "numerator in display style", 3);
    Expect.near(probe.rise(display.letter("L"), display.letter("B")), -(25 + 150 + 800 - 250), "denominator in display style", 3);
});

suite.test("5.1", "a font without MATH table places a stack with the fallback gaps", (runner) => {
    const content = MN("L") + "<mfrac linethickness=\"0\">" + MN("A") + MN("B") + "</mfrac>";
    // Both shifts are zero, so that each one is half of the gap and of the height of the lower part.
    for (const [style, shift] of [["render", (150 + 568) / 2], ["display", (350 + 800) / 2]]) {
        const { letter } = probe[style](runner, { bare: true }, content);
        Expect.near(probe.rise(letter("L"), letter("A")), shift, style + ", upper", 3);
        Expect.near(probe.rise(letter("L"), letter("B")), -shift, style + ", lower", 3);
    }
});

suite.test("5.1", "a font without MATH table places the bar of a radical with the fallback values", (runner) => {
    for (const [style, gap] of [["render", 62.5], ["display", 50 + 125]]) {
        const { page, letter } = probe[style](runner, { bare: true }, "<msqrt>" + MN("A") + "</msqrt>", { css: "msqrt { color: " + RED + " }" });
        Expect.box(page.box(RED), { y: letter("A").y - 80 - gap / 10 - 5, height: 5 }, style, 0.3);
    }
});

suite.test("5.1", "a font without MATH table kerns the degree of a radical with the fallback values", (runner) => {
    const { letter, all } = probe.render(runner, { bare: true }, MN("L") + "<mroot>" + MN("A") + MN("L") + "</mroot>");
    const degree = all(12)[1];
    Expect.near(degree.size, 50.41, "second level");
    Expect.near(degree.x, probe.end(letter("L")) + 500 / 18, "kern before");
    // The kern after it, 10/18em, is more than the width of the degree.
    assert.ok(letter("A").x > degree.x, "the radical starts with the degree");
});

suite.test("5", "the constants scale with the size of the element", (runner) => {
    const constants = { axisHeight: 250, fractionRuleThickness: 60, superscriptShiftUp: 400, superscriptBaselineDropMax: 1000 };
    const content = MN("L") + "<msup mathsize=\"200%\">" + MN("A") + MN("B") + "</msup><mfrac mathsize=\"200%\">" + MN("C") + MN("D") + "</mfrac>";
    const { page, letter } = probe.render(runner, { constants }, content, { css: "mfrac { color: " + RED + " }" });
    Expect.near(letter("L").y - letter("B").y, 80, "shift at twice the size");
    Expect.box(page.box(RED), { y: letter("L").y - 56, height: 12 }, "bar at twice the size");
});
