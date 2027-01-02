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
import { LEFT, MathProbe, PLUS, ROOT, UP } from "../support/MathProbe.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("mathml4-layout");
const probe = new MathProbe();
const RED = "#ff0000";
const MN = (letter) => "<mn>" + letter + "</mn>";
const MO = (text, attributes = "") => "<mo" + attributes + ">" + text + "</mo>";
const STRETCH = { constants: { axisHeight: 250 }, inks: { 22: [0, 1000], 23: [0, 1600] }, vertical: { [LEFT]: { variants: [[LEFT, 800], [22, 1000], [23, 1600]] } } };
const FRACTION = { constants: { fractionRuleThickness: 60, fractionNumeratorShiftUp: 500, fractionDenominatorShiftDown: 600 } };

suite.test("3.2.6.2.1", "a number without a unit in maxsize and minsize is a multiple of the unstretched size", (runner) => {
    const index = (attributes, height) => probe.render(runner, STRETCH, "<mrow>" + MO("(", attributes) + probe.sized(height, 0) + "</mrow>")
        .glyphs.find((glyph) => glyph.index > 12).index;
    for (const [number, percentage] of [["1", "100%"], ["1.2", "120%"], ["3", "300%"]]) {
        assert.equal(index(" maxsize=\"" + number + "\"", 100), index(" maxsize=\"" + percentage + "\"", 100), "maxsize " + number);
        assert.equal(index(" minsize=\"" + number + "\"", 10), index(" minsize=\"" + percentage + "\"", 10), "minsize " + number);
    }
    assert.equal(index(" maxsize=\"1\"", 100), LEFT, "once its size");
    assert.equal(index(" minsize=\"1.9\"", 10), 23, "almost twice its size");
});

suite.test("3.2.6.2.1", "maxsize=\"infinity\" is the same as no value", (runner) => {
    const index = (attributes) => probe.render(runner, STRETCH, "<mrow>" + MO("(", attributes) + probe.sized(100, 0) + "</mrow>").glyphs
        .find((glyph) => glyph.index > 12).index;
    assert.equal(index(" maxsize=\"infinity\""), 23);
    assert.equal(index(""), 23);
});

suite.test("3.2.6.7.4", "in a row with nothing but stretchy operators they grow to the largest of them", (runner) => {
    const parts = { ...STRETCH, inks: { ...STRETCH.inks, [UP]: [-300, 800] } };
    const { glyphs } = probe.render(runner, parts, MN("A") + "<mrow>" + MO("(") + MO("\u2191") + "</mrow>");
    assert.deepEqual(glyphs.map((glyph) => glyph.index), [1, 23, UP], "1100 units around the axis need the variant of 1600");
});

suite.test("3.2.6.6.3", "maction is an embellished operator when its selected child is one", (runner) => {
    const gap = (selection) => {
        const content = "<maction actiontype=\"toggle\" selection=\"" + selection + "\">" + MN("C") + MO("+", " lspace=\"30px\" rspace=\"0\"") + "</maction>";
        const { letter, glyphs } = probe.render(runner, {}, MN("A") + content + MN("B"));
        return glyphs.sort((a, b) => a.x - b.x)[1].x - probe.end(letter("A"));
    };
    Expect.near(gap(1), 0, "a number");
    Expect.near(gap(2), 30, "an operator");
});

suite.test("3.2.9.1", "ms shows its content between double quotes", (runner) => {
    const characters = [[0x41, 1], [0x42, 2], [0x22, 3], [0x5b, 4], [0x5d, 5], [0x5c, 6], [0x26, 7], [0x3b, 8]];
    const drawn = (body, attributes = "") => probe.render(runner, { characters }, body, { attributes }).glyphs.sort((a, b) => a.x - b.x).map((glyph) => glyph.index);
    assert.deepEqual(drawn("<ms>AB</ms>"), [3, 1, 2, 3], "default");
    assert.deepEqual(drawn("<ms lquote=\"[\" rquote=\"]\">A</ms>"), [4, 1, 5], "other quotes");
    assert.deepEqual(drawn("<ms lquote=\"[\">A</ms>"), [4, 1, 3], "only the opening one");
    assert.deepEqual(drawn("<ms>&amp;</ms>"), [3, 7, 3], "one character");
    assert.deepEqual(drawn("<ms>&amp;amp;</ms>").length, 7, "five characters and the quotes");
});

suite.test("3.2.9.1", "the quotes of ms have no space around them and its white space is collapsed", (runner) => {
    const { glyphs } = probe.render(runner, { characters: [[0x41, 1], [0x22, 3]] }, "<ms>  A  </ms>");
    Expect.near(glyphs[1].x, probe.end(glyphs[0]), "after the opening quote");
    Expect.near(glyphs[2].x, probe.end(glyphs[1]), "before the closing quote");
});

suite.test("3.2.9.1", "the quoting characters inside ms are escaped visibly", (runner) => {
    const characters = [[0x41, 1], [0x42, 2], [0x22, 3], [0x5c, 6]];
    const { glyphs } = probe.render(runner, { characters }, "<ms>A\"B</ms>");
    const inside = glyphs.sort((a, b) => a.x - b.x).slice(1, -1).map((glyph) => glyph.index);
    assert.notDeepEqual(inside, [1, 3, 2], "not as they are");
    assert.ok(inside[0] === 1 && inside[inside.length - 1] === 2, "between the letters");
});

suite.test("3.2.9.2", "lquote leads at the right in a right-to-left formula", (runner) => {
    const characters = [[0x5d0, 1], [0x2c, 4], [0x2e, 5]];
    const { glyphs } = probe.render(runner, { characters }, "<ms lquote=\",\" rquote=\".\">\u05d0</ms>", { attributes: " dir=\"rtl\"" });
    assert.deepEqual(glyphs.sort((a, b) => a.x - b.x).map((glyph) => glyph.index), [5, 1, 4]);
});

suite.test("3.3.1.2", "a is laid out as mrow and is a link", (runner) => {
    const inside = MN("A") + "<mrow>" + MO("(") + MN("B") + MO(")") + "</mrow>";
    const draw = (name, attributes) => probe.render(runner, {}, "<" + name + attributes + ">" + inside + "</" + name + ">" + MN("C"));
    const places = ({ glyphs }) => glyphs.map((glyph) => [glyph.index, glyph.x, glyph.y]);
    const link = draw("a", " href=\"https://www.example.com/arccsch\"");
    assert.deepEqual(places(link), places(draw("mrow", "")), "the same places");
    const boxes = link.page.links().filter((item) => item.uri === "https://www.example.com/arccsch").map((item) => item.box);
    assert.ok(boxes.some((box) => box.x0 <= probe.centre(link.letter("A")) && box.x1 >= probe.centre(link.letter("A"))), "over the name");
    assert.ok(boxes.every((box) => box.x1 <= link.letter("C").x + 1), "and not over the rest");
});

suite.test("3.3.2.2", "linethickness medium is the thickness of the font, thin is thinner and thick is thicker", (runner) => {
    const bar = (value) => probe.render(runner, FRACTION, "<mfrac mathcolor=\"" + RED + "\" linethickness=\"" + value + "\">" + MN("A") + MN("B") + "</mfrac>")
        .page.box(RED).height;
    Expect.near(bar("medium"), 6, "medium");
    assert.ok(bar("thin") > 0 && bar("thin") < 5.9, "thin " + bar("thin"));
    assert.ok(bar("thick") > 6.1, "thick " + bar("thick"));
    Expect.near(bar("THICK"), bar("thick"), "any case");
});

suite.test("3.3.2.2", "numalign and denomalign place the parts of a fraction", (runner) => {
    const draw = (attributes, [first, second] = ["A", "L"], options = {}) => {
        const { page, letter } = probe.render(runner, FRACTION, "<mfrac mathcolor=\"" + RED + "\"" + attributes + ">" + MN(first) + MN(second) + "</mfrac>", options);
        return { bar: page.box(RED), first: letter(first), second: letter(second) };
    };
    const left = draw(" numalign=\"left\"");
    Expect.near(left.first.x, left.bar.x, "numerator at the left");
    const right = draw(" numalign=\"Right\"");
    Expect.near(probe.end(right.first), right.bar.x + right.bar.width, "numerator at the right");
    const under = draw(" denomalign=\"left\"", ["L", "A"]);
    Expect.near(under.second.x, under.bar.x, "denominator at the left");
    const end = draw(" denomalign=\"right\"", ["L", "A"]);
    Expect.near(probe.end(end.second), end.bar.x + end.bar.width, "denominator at the right");
    for (const attributes of ["", " numalign=\"center\"", " denomalign=\"right\"", " numalign=\"middle\""]) {
        const centred = draw(attributes);
        Expect.near(probe.centre(centred.first), centred.bar.x + centred.bar.width / 2, "numerator centred with" + attributes);
    }
    const mirrored = draw(" numalign=\"left\"", ["A", "L"], { attributes: " dir=\"rtl\"" });
    Expect.near(mirrored.first.x, mirrored.bar.x, "left is the left side in a right-to-left formula too");
});

suite.test("3.3.2.2", "bevelled draws a raised numerator, a slash and a lowered denominator", (runner) => {
    for (const [direction, sign] of [["ltr", 1], ["rtl", -1]]) {
        const { page, letter, glyphs } = probe.render(runner, FRACTION, MN("C") + "<mfrac bevelled=\"TRUE\" mathcolor=\"" + RED + "\">" + MN("A") + MN("B") + "</mfrac>",
            { attributes: " dir=\"" + direction + "\"" });
        const [first, second, base] = [letter("A"), letter("B"), letter("C")];
        assert.ok(first.y < base.y - 1, "raised numerator, " + direction);
        assert.ok(second.y > base.y + 1, "lowered denominator, " + direction);
        assert.ok((probe.centre(second) - probe.centre(first)) * sign > 0, "one after the other, " + direction);
        const marks = [...page.fills(RED), ...page.strokes(RED), ...page.glyphs(RED).filter((glyph) => ![1, 2].includes(Math.round((glyph.width / glyph.size * 1000 - 300) / 50)))];
        assert.ok(marks.length > 0, "a slash, " + direction);
        const middle = marks.reduce((sum, mark) => sum + mark.box.x + mark.box.width / 2, 0) / marks.length;
        assert.ok((middle - probe.centre(first)) * sign > 0 && (probe.centre(second) - middle) * sign > 0, "between them, " + direction);
        assert.ok(glyphs.length >= 3, "the three letters");
    }
});

suite.test("3.3.2.2", "bevelled=\"false\" is a fraction with a bar", (runner) => {
    const { page, letter } = probe.render(runner, FRACTION, "<mfrac bevelled=\"false\" mathcolor=\"" + RED + "\">" + MN("A") + MN("B") + "</mfrac>");
    Expect.near(probe.centre(letter("A")), probe.centre(letter("B")), "one over the other");
    Expect.near(page.box(RED).height, 6, "bar");
});

suite.test("3.3.3.2", "mathcolor paints the surd and the bar of a radical and is the default of its content", (runner) => {
    const parts = { constants: { radicalRuleThickness: 50, radicalVerticalGap: 50 } };
    for (const [name, index] of [["msqrt", ""], ["mroot", MN("C")]]) {
        const { page, letter, all } = probe.render(runner, parts, "<" + name + " mathcolor=\"" + RED + "\"><mrow>" + MN("A") + "<mn mathcolor=\"#0000ff\">B</mn></mrow>"
            + index + "</" + name + ">");
        Expect.color(all(ROOT)[0].color.rgb, RED, "surd of " + name);
        assert.ok(page.has(RED), "bar of " + name);
        Expect.color(letter("A").color.rgb, RED, "content of " + name);
        Expect.color(letter("B").color.rgb, "#0000ff", "content with its own color");
    }
});

suite.test("3.3.4.1", "linethickness on mstyle is the default of all the fractions inside", (runner) => {
    const bars = (body) => probe.render(runner, FRACTION, body).page.boxes(RED).map((box) => Math.round(box.height)).sort((a, b) => a - b);
    const nested = (outer) => "<mfrac mathcolor=\"" + RED + "\"" + outer + "><mfrac>" + MN("A") + MN("B") + "</mfrac>" + MN("C") + "</mfrac>";
    assert.deepEqual(bars("<mstyle linethickness=\"10px\">" + nested("") + "</mstyle>"), [10, 10], "directly and indirectly");
    assert.deepEqual(bars("<mstyle linethickness=\"10px\">" + nested(" linethickness=\"2px\"") + "</mstyle>"), [2, 10], "a fraction that overrides it changes only itself");
    // The inner fraction is one level down, where the thickness of the font is 70% of 6px.
    assert.deepEqual(bars(nested(" linethickness=\"10px\"")), [4, 10], "without mstyle it is not inherited");
});

suite.test("3.3.4.1", "mstyle overrides the values of the operator dictionary", (runner) => {
    const index = (attributes, own = "") => probe.render(runner, STRETCH, "<mstyle" + attributes + "><mrow>" + MO("(", own) + probe.sized(100, 0) + "</mrow></mstyle>")
        .glyphs.find((glyph) => glyph.index > 12).index;
    assert.equal(index(""), 23, "stretchy by default");
    assert.equal(index(" stretchy=\"false\""), LEFT, "stretchy on mstyle");
    assert.equal(index(" stretchy=\"false\"", " stretchy=\"true\""), 23, "the operator wins");
    assert.equal(index(" maxsize=\"100%\""), LEFT, "maxsize on mstyle");
    const gaps = (attributes, own = "") => {
        const { letter, all } = probe.render(runner, {}, "<mstyle" + attributes + ">" + MN("A") + MO("+", own) + MN("B") + "</mstyle>");
        return [all(PLUS)[0].x - probe.end(letter("A")), letter("B").x - probe.end(all(PLUS)[0])].map((gap) => Math.round(gap));
    };
    assert.deepEqual(gaps(" lspace=\"40px\" rspace=\"50px\""), [40, 50], "spaces");
    assert.deepEqual(gaps(" lspace=\"40px\" rspace=\"50px\"", " lspace=\"7px\""), [7, 50], "one of them on the operator");
    assert.deepEqual(gaps(" form=\"prefix\""), [0, 0], "form");
});

suite.test("3.3.4.1", "width, height and depth on mstyle apply to mspace only", (runner) => {
    const gap = (body) => {
        const { letter } = probe.render(runner, {}, "<mstyle width=\"60px\" height=\"70px\" depth=\"20px\">" + MN("A") + body + MN("B") + "</mstyle>");
        return letter("B").x - probe.end(letter("A"));
    };
    Expect.near(gap("<mspace/>"), 60, "mspace");
    Expect.near(gap("<mpadded>" + MN("C") + "</mpadded>"), probe.width(3), "mpadded");
    Expect.near(gap("<mtable><mtr><mtd>" + MN("C") + "</mtd></mtr></mtable>"), probe.width(3) + 80, "mtable");
});

suite.test("3.3.4.1", "lspace on mstyle does not apply to mpadded", (runner) => {
    const { letter } = probe.render(runner, {}, "<mstyle lspace=\"40px\" voffset=\"40px\">" + MN("A") + "<mpadded>" + MN("B") + "</mpadded></mstyle>");
    Expect.near(letter("B").x, probe.end(letter("A")), "horizontally");
    Expect.near(letter("B").y, letter("A").y, "vertically");
});

suite.test("3.3.4.1", "align on mstyle applies to scripts and not to tables", (runner) => {
    const scripts = probe.render(runner, {}, "<mstyle align=\"left\"><munder>" + MN("L") + MN("A") + "</munder></mstyle>");
    Expect.near(scripts.letter("A").x, scripts.letter("L").x, "munder");
    const table = (attributes) => {
        const { letter } = probe.render(runner, { constants: { axisHeight: 250 } }, "<mstyle" + attributes + ">" + MN("L") + "<mtable><mtr><mtd>" + MN("A") + "</mtd></mtr><mtr><mtd>"
            + MN("B") + "</mtd></mtr></mtable></mstyle>");
        return letter("A").y - letter("L").y;
    };
    Expect.near(table(" align=\"top\""), table(""), "mtable");
});

suite.test("3.3.4.1", "columnalign on mstyle applies to the table", (runner) => {
    const { letter } = probe.render(runner, {}, "<mstyle columnalign=\"left\"><mtable><mtr><mtd>" + MN("A") + "</mtd></mtr><mtr><mtd>" + MN("L")
        + "</mtd></mtr></mtable></mstyle>");
    Expect.near(letter("A").x, letter("L").x);
});

suite.test("3.3.4.1", "mathbackground on mstyle fills its own box and is no default for others", (runner) => {
    const { page, letter } = probe.render(runner, {}, "<mstyle mathbackground=\"" + RED + "\">" + MN("A") + MN("B") + "</mstyle>" + MN("C"));
    Expect.box(page.box(RED), { x: letter("A").x, width: probe.width(1) + probe.width(2) }, "box");
    assert.equal(page.fills(RED).length, 1, "painted once");
});

suite.test("3.3.4.2", "the continued fraction keeps the size of every level", (runner) => {
    const style = (content) => "<mstyle displaystyle=\"true\" scriptlevel=\"0\">" + content + "</mstyle>";
    const level = (top, rest) => "<mfrac>" + style(MN(top)) + style(rest) + "</mfrac>";
    const { letter } = probe.render(runner, FRACTION, level("A", MN("B") + MO("+") + level("C", MN("D") + MO("+") + level("E", MN("F")))));
    ["A", "B", "C", "D", "E", "F"].forEach((name) => Expect.near(letter(name).size, 100, name));
    assert.ok(letter("F").y > letter("D").y && letter("D").y > letter("B").y, "each denominator is lower");
});

suite.test(["2.1.5.2", "3.3.6.2"], "the increments and pseudo-units of MathML 3 are not supported in mpadded", (runner) => {
    const gap = (attributes) => {
        const { letter } = probe.render(runner, {}, MN("A") + "<mpadded" + attributes + ">" + MN("C") + "</mpadded>" + MN("B"));
        return letter("B").x - probe.end(letter("A"));
    };
    for (const value of ["2width", "150% width", "+50% width", "1.5height", "depth", "2"]) {
        Expect.near(gap(" width=\"" + value + "\""), probe.width(3), "width " + value);
    }
    Expect.near(gap(" width=\"+80px\""), 80, "a length with a plus sign is a length and no increment");
    const shift = (value) => {
        const { letter } = probe.render(runner, {}, MN("A") + "<mpadded lspace=\"" + value + "\">" + MN("C") + "</mpadded>");
        return letter("C").x - probe.end(letter("A"));
    };
    for (const value of ["1width", "50% width", "2"]) {
        Expect.near(shift(value), 0, "lspace " + value);
    }
});

suite.test("3.3.6.4", "the examples of mpadded move the content, its box or both", (runner) => {
    const draw = (attributes) => {
        const { page, letter } = probe.render(runner, { inks: { 2: [-225, 500] } }, MN("A") + "<mpadded" + attributes + ">" + MN("B") + "</mpadded>" + MN("C"),
            { css: "mpadded { background: " + RED + " }" });
        const start = probe.end(letter("A"));
        return { box: page.box(RED), baseline: letter("A").y, moved: letter("B").x - start, raised: letter("A").y - letter("B").y, next: letter("C").x - start };
    };
    const shifted = draw(" lspace=\"0.2em\" voffset=\"0.3ex\"");
    Expect.near(shifted.moved, 20, "lspace");
    Expect.near(shifted.raised, 15, "voffset");
    Expect.near(shifted.next, 40, "the box keeps its width");
    Expect.box(shifted.box, { y: shifted.baseline - 50, height: 72.5 }, "and its height and depth");
    const resized = draw(" width=\"0.9em\" height=\"1.3ex\" depth=\".75ex\"");
    Expect.near(resized.moved, 0, "the content stays");
    Expect.near(resized.next, 90, "width");
    Expect.box(resized.box, { y: resized.baseline - 65, height: 102.5 }, "height and depth");
    const both = draw(" lspace=\"0.3em\" width=\"1.07em\"");
    Expect.near(both.moved, 30, "moved");
    Expect.near(both.next, 107, "and wider");
});

suite.test("3.3.7.3", "the examples of mphantom align the parts of numerator and denominator", (runner) => {
    const numerator = "<mrow>" + MN("A") + MO("+") + MN("B") + MO("+") + MN("C") + "</mrow>";
    const hidden = ["<mphantom>" + MO("+", " form=\"infix\"") + MN("B") + "</mphantom>", "<mphantom>" + MO("+") + "</mphantom><mphantom>" + MN("B") + "</mphantom>"];
    for (const phantom of hidden) {
        const { glyphs } = probe.render(runner, FRACTION, "<mfrac>" + numerator + "<mrow>" + MN("A") + phantom + MO("+") + MN("C") + "</mrow></mfrac>");
        const top = Math.min(...glyphs.map((glyph) => glyph.y));
        const places = (row) => glyphs.filter((glyph) => (Math.abs(glyph.y - top) < 1) === row).sort((a, b) => a.x - b.x);
        const [over, under] = [places(true), places(false)];
        assert.deepEqual(under.map((glyph) => glyph.index), [1, PLUS, 3], "what is shown");
        [[0, 0], [3, 1], [4, 2]].forEach(([i, j]) => Expect.near(under[j].x, over[i].x, "column " + i));
    }
});

suite.test("3.3.7.1", "mphantom around mpadded changes the size and hides the content", (runner) => {
    const { letter, glyphs } = probe.render(runner, {}, MN("A") + "<mphantom><mpadded width=\"90px\">" + MN("C") + "</mpadded></mphantom>" + MN("B"));
    assert.equal(glyphs.length, 2, "hidden");
    Expect.near(letter("B").x - probe.end(letter("A")), 90, "room");
});
