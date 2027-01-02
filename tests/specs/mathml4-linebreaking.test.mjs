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
import { EQUAL, MathProbe, PERCENT, PLUS } from "../support/MathProbe.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("mathml4-linebreaking");
const probe = new MathProbe();
const MN = (letter) => "<mn>" + letter + "</mn>";
const OP = (attributes = "") => "<mo" + attributes + ">+</mo>";
const BREAK = "<mspace linebreak=\"newline\"/>";
const LEFT_LINES = " indentalign=\"left\" indentshift=\"0\"";

class Lines {
    render(runner, content, { math = LEFT_LINES, width = 1000, parts = {}, before = "", css = "" } = {}) {
        // A block formula in a box at the left edge of the page, so that the wrapping width goes from 0 to the given width.
        const result = probe.render(runner, parts, content, {
            attributes: " display=\"block\"" + math, css: "w { display: block; width: " + width + "px } " + css, wrap: (formula) => "<w>" + before + formula + "</w>"
        });
        const rows = new Map();
        for (const glyph of result.glyphs) {
            const key = [...rows.keys()].find((y) => Math.abs(y - glyph.y) < 1) ?? glyph.y;
            rows.set(key, [...(rows.get(key) ?? []), glyph]);
        }
        const ordered = [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, glyphs]) => glyphs.sort((a, b) => a.x - b.x));
        return { ...result, lines: ordered, text: ordered.map((glyphs) => glyphs.map((glyph) => glyph.index)) };
    }

    second(runner, math, options = {}) {
        // The B alone in the second and last line.
        return this.render(runner, MN("A") + BREAK + MN("B"), { math, ...options }).letter("B");
    }
}

const lines = new Lines();

suite.test(["3.1.7.1", "3.2.6.2.2"], "linebreak=\"newline\" on an operator forces a break", (runner) => {
    for (const value of ["newline", "NewLine"]) {
        assert.deepEqual(lines.render(runner, MN("A") + OP(" linebreak=\"" + value + "\"") + MN("B")).text, [[1], [PLUS, 2]], value);
    }
    assert.deepEqual(lines.render(runner, MN("A") + OP() + MN("B")).text, [[1, PLUS, 2]], "no break without it");
    assert.deepEqual(lines.render(runner, MN("A") + OP(" linebreak=\"always\"") + MN("B")).text, [[1, PLUS, 2]], "nor with another value");
});

suite.test(["3.1.7.1", "MathML 3 3.2.7.2"], "linebreak=\"newline\" on an mspace forces a break", (runner) => {
    const text = (attributes) => lines.render(runner, MN("A") + "<mspace" + attributes + "/>" + MN("B")).text;
    assert.deepEqual(text(" linebreak=\"newline\""), [[1], [2]], "newline");
    assert.deepEqual(text(" linebreak=\"indentingnewline\""), [[1], [2]], "the deprecated value of MathML 2 means the same");
    for (const value of ["auto", "nobreak", "goodbreak", "badbreak"]) {
        assert.deepEqual(text(" linebreak=\"" + value + "\""), [[1, 2]], value);
    }
});

suite.test("MathML 3 3.2.7.2", "linebreak on an mspace is ignored when it has a dimension", (runner) => {
    for (const dimension of ["width", "height", "depth"]) {
        const content = MN("A") + "<mspace linebreak=\"newline\" " + dimension + "=\"10px\"/>" + MN("B");
        assert.deepEqual(lines.render(runner, content).text, [[1, 2]], dimension);
    }
});

suite.test("3.1.7.1", "a break takes place inside nested, inferred and fenced rows", (runner) => {
    const content = MN("A") + OP(" linebreak=\"newline\"") + MN("B");
    for (const [open, close] of [["<mrow>", "</mrow>"], ["<mrow><mrow>", "</mrow></mrow>"], ["<mstyle>", "</mstyle>"], ["<mfenced open=\"\" close=\"\">", "</mfenced>"]]) {
        const inside = open.startsWith("<mfenced") ? "<mrow>" + content + "</mrow>" : content;
        assert.deepEqual(lines.render(runner, open + inside + close + MN("C")).text, [[1], [PLUS, 2, 3]], open);
    }
});

suite.test(["2.2.1", "3.1.7.1"], "a formula wider than maxwidth is broken at its operators", (runner) => {
    const letters = ["A", "B", "C", "D", "E", "F"];
    const { lines: rows, glyphs } = lines.render(runner, letters.map((letter) => MN(letter)).join(OP()), { math: LEFT_LINES + " maxwidth=\"450px\"" });
    assert.equal(glyphs.length, 11, "nothing is lost");
    assert.ok(rows.length >= 3, "several lines, got " + rows.length);
    rows.forEach((row, i) => {
        assert.ok(probe.end(row[row.length - 1]) <= 450.2, "line " + (i + 1) + " ends at " + probe.end(row[row.length - 1]));
        assert.equal(row[0].index === PLUS, i > 0, "line " + (i + 1) + " starts with the operator");
    });
});

suite.test(["2.2.1", "3.1.7.1"], "without maxwidth the formula takes the available width", (runner) => {
    const content = ["A", "B", "C", "D"].map((letter) => MN(letter)).join(OP());
    assert.equal(lines.render(runner, content).lines.length, 1, "in 1000px");
    const narrow = lines.render(runner, content, { width: 400 }).lines;
    assert.ok(narrow.length > 1, "in 400px");
    assert.ok(narrow.every((row) => probe.end(row[row.length - 1]) <= 400.2), "every line fits");
    const both = lines.render(runner, content, { width: 1000, math: LEFT_LINES + " maxwidth=\"400px\" overflow=\"linebreak\"" }).lines;
    assert.equal(both.length, narrow.length, "the same as in a box of the width of maxwidth");
});

suite.test("2.2.1", "overflow=\"scale\" makes only a formula that is too large smaller", (runner) => {
    const draw = (content) => lines.render(runner, content, { math: LEFT_LINES + " maxwidth=\"300px\" overflow=\"scale\"" });
    const long = draw(["A", "B", "C", "D"].map((letter) => MN(letter)).join(OP()));
    assert.equal(long.lines.length, 1, "one line");
    assert.equal(long.glyphs.length, 7, "nothing is lost");
    const row = long.lines[0];
    assert.ok(probe.end(row[6]) - row[0].x <= 300.5, "it fits, with " + (probe.end(row[6]) - row[0].x));
    assert.ok(row.every((glyph) => glyph.size < 99 && Math.abs(glyph.size - row[0].size) < 0.1), "with the same smaller size everywhere");
    Expect.near(draw(MN("A")).letter("A").size, 100, "a small formula keeps its size");
});

suite.test("2.2.1", "overflow=\"truncate\" shows nothing beyond the allowed width", (runner) => {
    const { page, glyphs, lines: rows } = lines.render(runner, ["A", "B", "C", "D"].map((letter) => MN(letter)).join(OP()),
        { math: LEFT_LINES + " maxwidth=\"300px\" overflow=\"truncate\"" });
    assert.equal(rows.length, 1, "one line");
    assert.ok(glyphs.some((glyph) => glyph.index === 1 && glyph.visible.width > 30), "the beginning is shown");
    for (const glyph of glyphs.filter((item) => item.x + item.width > 301)) {
        assert.equal(page.inCell(glyph, Math.max(glyph.x, 301) + 0.5, glyph.y - 10), false, "glyph " + glyph.index + " at " + glyph.x);
    }
});

suite.test("2.2.1", "overflow=\"elide\" removes enough to make the rest fit", (runner) => {
    const { glyphs, lines: rows } = lines.render(runner, ["A", "B", "C", "D", "E", "F", "G", "H"].map((letter) => MN(letter)).join(OP()),
        { math: LEFT_LINES + " maxwidth=\"700px\" overflow=\"ELIDE\"" });
    assert.equal(rows.length, 1, "one line");
    assert.ok(glyphs.filter((glyph) => glyph.index <= 8).length < 8, "some terms are removed");
    assert.ok(Math.max(...glyphs.map((glyph) => probe.end(glyph))) <= 700.5, "the rest fits");
    assert.ok(Math.abs(glyphs[0].size - 100) < 0.1, "in the same size");
});

suite.test("2.2.1", "no line break is inserted between an inline formula and the punctuation after it", (runner) => {
    const characters = [[0x41, 1], [0x42, 2], [0x20, 3], [0x2c, 4]];
    const { glyphs } = probe.render(runner, { characters }, MN("A"), {
        css: "w { display: block; width: 140px }", wrap: (formula) => "<w>B " + formula + ",</w>"
    });
    const [word, number, comma] = [2, 1, 4].map((index) => glyphs.find((glyph) => glyph.index === index));
    assert.ok(number.y > word.y + 50, "the formula goes to the second line");
    Expect.near(comma.y, number.y, "together with the comma");
    Expect.near(comma.x, probe.end(number), "without a space between them");
});

suite.test("3.2.6.2.2", "nobreak forbids a break, badbreak discourages it and goodbreak suggests it", (runner) => {
    // Two lines are needed, and both operators are places where the rest fits.
    const text = (first, second) => lines.render(runner, MN("A") + OP(first) + MN("B") + OP(second) + MN("C"), { math: LEFT_LINES + " maxwidth=\"400px\"" }).text;
    const atFirst = [[1], [PLUS, 2, PLUS, 3]];
    const atSecond = [[1, PLUS, 2], [PLUS, 3]];
    assert.deepEqual(text(" linebreak=\"nobreak\"", ""), atSecond, "nobreak on the first");
    assert.deepEqual(text("", " linebreak=\"nobreak\""), atFirst, "nobreak on the second");
    assert.deepEqual(text(" linebreak=\"badbreak\"", ""), atSecond, "badbreak on the first");
    assert.deepEqual(text("", " linebreak=\"badbreak\""), atFirst, "badbreak on the second");
    assert.deepEqual(text(" linebreak=\"goodbreak\"", ""), atFirst, "goodbreak on the first");
    assert.deepEqual(text("", " linebreak=\"GoodBreak\""), atSecond, "goodbreak on the second");
});

suite.test("3.2.6.2.2", "nobreak on an operator prevents breaks on both of its sides", (runner) => {
    const only = OP(" linebreak=\"nobreak\" linebreakstyle=\"after\"");
    assert.equal(lines.render(runner, MN("K") + only + MN("L"), { math: LEFT_LINES + " maxwidth=\"200px\"" }).lines.length, 1);
});

suite.test("3.2.6.2.2", "nobreak does not inhibit the break of an adjacent mspace or operator", (runner) => {
    const quiet = OP(" linebreak=\"nobreak\"");
    assert.deepEqual(lines.render(runner, MN("A") + quiet + BREAK + MN("B")).text, [[1, PLUS], [2]], "an mspace after it");
    assert.deepEqual(lines.render(runner, MN("A") + BREAK + quiet + MN("B")).text, [[1], [PLUS, 2]], "an mspace before it");
    const equal = "<mo linebreak=\"newline\">=</mo>";
    assert.deepEqual(lines.render(runner, MN("A") + quiet + equal + MN("B")).text, [[1, PLUS], [EQUAL, 2]], "an operator after it");
});

suite.test("3.2.6.2.2", "linebreakstyle places the operator before the break, after it or in both lines", (runner) => {
    const text = (value) => lines.render(runner, MN("A") + OP(" linebreak=\"newline\" linebreakstyle=\"" + value + "\"") + MN("B")).text;
    assert.deepEqual(text("before"), [[1], [PLUS, 2]], "before: at the start of the new line");
    assert.deepEqual(text("after"), [[1, PLUS], [2]], "after: at the end of the line");
    assert.deepEqual(text("duplicate"), [[1, PLUS], [PLUS, 2]], "duplicate");
    assert.deepEqual(text("AFTER"), [[1, PLUS], [2]], "any case");
    assert.deepEqual(text("infixlinebreakstyle"), [[1], [PLUS, 2]], "the default of infix operators is before");
});

suite.test(["3.1.9.2", "3.2.6.2.2"], "infixlinebreakstyle gives the style of infix operators", (runner) => {
    const content = MN("A") + OP(" linebreak=\"newline\" linebreakstyle=\"infixlinebreakstyle\"") + MN("B");
    const expected = { before: [[1], [PLUS, 2]], after: [[1, PLUS], [2]], duplicate: [[1, PLUS], [PLUS, 2]] };
    for (const [value, text] of Object.entries(expected)) {
        for (const name of ["mstyle", "mrow"]) {
            const body = "<" + name + " infixlinebreakstyle=\"" + value + "\">" + content + "</" + name + ">";
            assert.deepEqual(lines.render(runner, body).text, text, value + " on " + name);
        }
        assert.deepEqual(lines.render(runner, content, { math: LEFT_LINES + " infixlinebreakstyle=\"" + value + "\"" }).text, text, value + " on math");
    }
});

suite.test(["3.1.7.1", "3.2.6.2.2"], "linebreakstyle is inherited from mstyle and math", (runner) => {
    const content = MN("A") + OP(" linebreak=\"newline\"") + MN("B");
    assert.deepEqual(lines.render(runner, "<mstyle linebreakstyle=\"after\">" + content + "</mstyle>").text, [[1, PLUS], [2]], "mstyle");
    assert.deepEqual(lines.render(runner, content, { math: LEFT_LINES + " linebreakstyle=\"duplicate\"" }).text, [[1, PLUS], [PLUS, 2]], "math");
});

suite.test("3.2.6.2.2", "linebreakmultchar makes an invisible multiplication visible at a break only", (runner) => {
    const times = (attributes) => "<mo" + attributes + ">\u2062</mo>";
    const text = (content) => lines.render(runner, content).text;
    assert.deepEqual(text(MN("A") + times(" linebreak=\"newline\" linebreakmultchar=\"%\"") + MN("B")), [[1], [PERCENT, 2]], "at the break");
    assert.deepEqual(text(MN("A") + times(" linebreak=\"newline\" linebreakmultchar=\"%\" linebreakstyle=\"after\"") + MN("B")), [[1, PERCENT], [2]], "after");
    assert.deepEqual(text(MN("A") + times(" linebreakmultchar=\"%\"") + MN("B")), [[1, 2]], "not without a break");
    assert.deepEqual(text(MN("A") + times(" linebreak=\"newline\"") + MN("B")), [[1], [2]], "invisible by default");
    assert.deepEqual(text("<mstyle linebreakmultchar=\"%\">" + MN("A") + times(" linebreak=\"newline\"") + MN("B") + "</mstyle>"), [[1], [PERCENT, 2]], "inherited");
});

suite.test("3.2.6.2.2", "lineleading is the vertical space after a break", (runner) => {
    const step = (value, math = "") => {
        const own = value === undefined ? "" : " lineleading=\"" + value + "\"";
        const { letter } = lines.render(runner, MN("A") + OP(" linebreak=\"newline\"" + own) + MN("B"), { math: LEFT_LINES + math });
        return letter("B").y - letter("A").y;
    };
    Expect.near(step("250px") - step("200px"), 50, "the difference of two lengths");
    assert.ok(step("300%") > step("100%") + 50, "a percentage");
    Expect.near(step("100%"), step(undefined), "100% is the default");
    Expect.near(step(undefined, " lineleading=\"250px\""), step("250px"), "inherited from math");
});

suite.test("3.2.6.2.3", "indentalign aligns a line in the wrapping width", (runner) => {
    Expect.near(lines.second(runner, " indentalign=\"left\"").x, 0, "left");
    Expect.near(probe.centre(lines.second(runner, " indentalign=\"center\"")), 500, "center");
    Expect.near(probe.end(lines.second(runner, " indentalign=\"right\"")), 1000, "right");
    Expect.near(probe.end(lines.second(runner, " indentalign=\"RIGHT\"")), 1000, "any case");
});

suite.test("3.2.6.2.3", "indentshift is added to the position that indentalign gives", (runner) => {
    Expect.near(lines.second(runner, " indentalign=\"left\" indentshift=\"30px\"").x, 30, "left");
    Expect.near(lines.second(runner, " indentalign=\"left\" indentshift=\"2em\"").x, 200, "em");
    Expect.near(probe.centre(lines.second(runner, " indentalign=\"center\" indentshift=\"30px\"")), 530, "center");
    Expect.near(probe.end(lines.second(runner, " indentalign=\"right\" indentshift=\"-30px\"")), 970, "right");
    Expect.near(lines.second(runner, " indentalign=\"left\" indentshift=\"10%\"").x, 100, "a percentage of the available width");
    Expect.near(lines.second(runner, " indentalign=\"left\" indentshift=\"10%\"", { width: 500 }).x, 50, "of another width");
});

suite.test("3.2.6.2.3", "indentalign=\"id\" aligns the line with the element of indenttarget", (runner) => {
    const content = (target, own) => MN("A") + OP() + target + OP() + MN("D") + "<mspace linebreak=\"newline\"" + own + "/>" + MN("B");
    const own = " indentalign=\"id\" indenttarget=\"here\"";
    const plain = lines.render(runner, content("<mn id=\"here\">C</mn>", own));
    Expect.near(plain.letter("B").x, plain.letter("C").x, "an element of the line before");
    const shifted = lines.render(runner, content("<mn id=\"here\">C</mn>", own + " indentshift=\"25px\""));
    Expect.near(shifted.letter("B").x, shifted.letter("C").x + 25, "with a shift");
    const hidden = lines.render(runner, content("<mphantom><mn>E</mn><mn id=\"here\">C</mn></mphantom>", own));
    Expect.near(hidden.letter("B").x, plain.letter("C").x + probe.width(5), "inside an mphantom");
    const outside = probe.markup(MN("E") + "<mn id=\"here\">C</mn>", " display=\"block\" indentalign=\"left\"");
    const other = lines.render(runner, MN("A") + "<mspace linebreak=\"newline\"" + own + "/>" + MN("B"), { before: outside });
    Expect.near(other.letter("B").x, other.letter("C").x, "in an earlier formula");
});

suite.test("3.2.6.2.3", "indentalign=\"id\" without an earlier target is auto", (runner) => {
    const place = (own) => lines.render(runner, MN("A") + "<mspace linebreak=\"newline\"" + own + "/>" + MN("B") + OP() + "<mn id=\"later\">C</mn>").letter("B").x;
    const auto = place(" indentalign=\"auto\"");
    Expect.near(place(" indentalign=\"id\" indenttarget=\"nothing\""), auto, "no such element");
    Expect.near(place(" indentalign=\"id\" indenttarget=\"later\""), auto, "an element that comes later");
    Expect.near(place(" indentalign=\"id\""), auto, "no target");
});

suite.test("3.2.6.2.3", "indentalignfirst and indentshiftfirst place a formula of a single line", (runner) => {
    const place = (math) => lines.render(runner, MN("A"), { math }).letter("A");
    Expect.near(place(" indentalignfirst=\"left\"").x, 0, "left");
    Expect.near(probe.end(place(" indentalignfirst=\"right\"")), 1000, "right");
    Expect.near(probe.centre(place(" indentalignfirst=\"center\"")), 500, "center");
    Expect.near(place(" indentalignfirst=\"left\" indentshiftfirst=\"40px\"").x, 40, "a shift");
    Expect.near(place(" indentalignfirst=\"left\" indentshiftfirst=\"5%\"").x, 50, "a percentage");
    Expect.near(place(" indentalign=\"left\" indentshift=\"40px\"").x, 40, "by default as the other lines");
    Expect.near(place(" indentalign=\"left\" indentshift=\"40px\" indentalignfirst=\"indentalign\" indentshiftfirst=\"IndentShift\"").x, 40, "with the keywords");
});

suite.test("3.2.6.2.3", "the first line and the other lines have their own indentation", (runner) => {
    const { letter } = lines.render(runner, MN("A") + BREAK + MN("B") + BREAK + MN("C"),
        { math: " indentalign=\"left\" indentshift=\"100px\" indentalignfirst=\"right\" indentshiftfirst=\"0\"" });
    Expect.near(probe.end(letter("A")), 1000, "first");
    Expect.near(letter("B").x, 100, "second");
    Expect.near(letter("C").x, 100, "third");
});

suite.test("3.2.6.2.3", "indentalignlast and indentshiftlast place the last line", (runner) => {
    const math = " indentalign=\"left\" indentshift=\"100px\" indentalignlast=\"right\" indentshiftlast=\"-50px\"";
    const three = lines.render(runner, MN("A") + BREAK + MN("B") + BREAK + MN("C"), { math });
    Expect.near(three.letter("B").x, 100, "the second of three lines");
    Expect.near(probe.end(three.letter("C")), 950, "the last of three lines");
    Expect.near(probe.end(lines.second(runner, math)), 950, "the second of two lines");
    Expect.near(lines.second(runner, " indentalign=\"left\" indentshift=\"100px\" indentalignlast=\"indentalign\" indentshiftlast=\"indentshift\"").x, 100, "the keywords");
    Expect.near(lines.second(runner, " indentalign=\"left\" indentshift=\"100px\"").x, 100, "the default");
});

suite.test(["3.1.7.1", "3.2.6.2.3"], "the attributes of an operator apply to its own break, over those of mstyle and math", (runner) => {
    const own = OP(" linebreak=\"newline\" indentalign=\"left\" indentshift=\"70px\"");
    const { lines: rows } = lines.render(runner, "<mstyle indentalign=\"left\" indentshift=\"150px\">" + MN("A") + own + MN("B") + OP(" linebreak=\"newline\"") + MN("C")
        + "</mstyle>", { math: " indentalign=\"right\"" });
    Expect.near(rows[1][0].x, 70, "the operator");
    Expect.near(rows[2][0].x, 150, "mstyle");
});

suite.test("3.1.7.1", "automatic breaks are indented with the attributes in effect", (runner) => {
    const { lines: rows } = lines.render(runner, ["A", "B", "C", "D"].map((letter) => MN(letter)).join(OP()),
        { width: 500, math: " indentalign=\"left\" indentshift=\"60px\" indentshiftfirst=\"0\"" });
    assert.ok(rows.length > 1, "several lines");
    Expect.near(rows[0][0].x, 0, "first line");
    rows.slice(1).forEach((row, i) => Expect.near(row[0].x, 60, "line " + (i + 2)));
});

suite.test("3.1.7.1", "forced and automatic breaks occur in the same formula", (runner) => {
    const content = MN("A") + OP(" linebreak=\"newline\"") + ["B", "C", "D", "E"].map((letter) => MN(letter)).join(OP());
    const { text, lines: rows } = lines.render(runner, content, { width: 450 });
    assert.deepEqual(text[0], [1], "the forced break");
    assert.ok(rows.length >= 3, "and one more, got " + rows.length + " lines");
});

suite.test("3.1.7.2", "the example aligns the equals signs and the plus signs", (runner) => {
    const body = "<mrow><mrow><mn>F</mn><mo>\u2061</mo><mo>(</mo><mn>A</mn><mo>)</mo></mrow><mo id=\"eq1-equals\">=</mo><mrow><msup><mrow><mo>(</mo><mrow><mn>A</mn><mo>+</mo>"
        + "<mn>B</mn></mrow><mo>)</mo></mrow><mn>C</mn></msup><mo linebreak=\"newline\" linebreakstyle=\"before\" indentalign=\"id\" indenttarget=\"eq1-equals\">=</mo>"
        + "<mrow><msup><mn>A</mn><mn>C</mn></msup><mo id=\"eq1-plus\">+</mo><mrow><mn>D</mn><mo>\u2062</mo><msup><mn>A</mn><mn>C</mn></msup></mrow><mo>+</mo>"
        + "<mrow><mn>E</mn><mo>\u2062</mo><msup><mn>A</mn><mn>B</mn></msup></mrow><mo linebreak=\"newline\" linebreakstyle=\"before\" indentalignlast=\"id\""
        + " indenttarget=\"eq1-plus\">+</mo><mrow><mn>D</mn><mo>\u2062</mo><mn>A</mn></mrow><mo>+</mo><mn>G</mn></mrow></mrow></mrow>";
    const { all } = lines.render(runner, body, { width: 1900, parts: { constants: { superscriptShiftUp: 400 } } });
    const equals = all(EQUAL).sort((a, b) => a.y - b.y);
    assert.equal(equals.length, 2, "two equals signs");
    assert.ok(equals[1].y > equals[0].y + 50, "in two lines");
    Expect.near(equals[1].x, equals[0].x, "one under the other");
    const pluses = all(PLUS).sort((a, b) => a.y - b.y || a.x - b.x);
    const second = pluses.filter((glyph) => Math.abs(glyph.y - equals[1].y) < 1);
    const third = pluses.filter((glyph) => glyph.y > equals[1].y + 50);
    assert.deepEqual([second.length, third.length], [2, 2], "two plus signs in the second line and two in the third");
    Expect.near(third[0].x, second[0].x, "the third line starts under the first plus sign of the second");
});

suite.test("3.1.7.1", "each cell of a table is broken in the width of its column", (runner) => {
    const cell = ["A", "B", "C", "D"].map((letter) => MN(letter)).join(OP());
    const { glyphs } = probe.render(runner, {}, "<mtable columnwidth=\"450px\"" + LEFT_LINES + "><mtr><mtd>" + cell + "</mtd></mtr></mtable>");
    const baselines = new Set(glyphs.map((glyph) => Math.round(glyph.y)));
    assert.equal(glyphs.length, 7, "nothing is lost");
    assert.ok(baselines.size > 1, "several lines");
    assert.ok(Math.max(...glyphs.map((glyph) => probe.end(glyph))) - Math.min(...glyphs.map((glyph) => glyph.x)) <= 450.5, "in the column");
});

suite.test(["3.1.5.1", "3.1.7.1"], "the lines of a right-to-left formula go from right to left", (runner) => {
    const { text } = lines.render(runner, MN("A") + OP() + MN("B") + OP(" linebreak=\"newline\"") + MN("C"), { math: LEFT_LINES + " dir=\"rtl\"" });
    assert.deepEqual(text, [[2, PLUS, 1], [3, PLUS]]);
});

suite.test("3.2.6.2.4", "fence and separator have no effect", (runner) => {
    const places = (attributes) => lines.render(runner, MN("A") + OP(attributes) + MN("B")).glyphs.map((glyph) => [glyph.index, glyph.x, glyph.y]);
    assert.deepEqual(places(" fence=\"true\" separator=\"true\""), places(""));
});
