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
import { SpecSuite } from "../support/SpecSuite.mjs";
import { TexRender } from "../support/TexRender.mjs";

const PT = 96 / 72.27;

class ArrayTable {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "") {
        return this.tex.formula(runner, body, [], preamble);
    }

    clean(runner, body, preamble = "") {
        const result = this.render(runner, body, preamble);
        this.tex.clean(result, body);
        return result;
    }

    array(runner, spec, rows, preamble = "") {
        return this.clean(runner, "$\\begin{array}{" + spec + "}" + rows + "\\end{array}$", preamble);
    }

    find(result, text) {
        const found = result.glyphs.find((glyph) => glyph.text.normalize("NFKC") === text);
        assert.ok(found, "a glyph for " + text + " in " + result.text);
        return found;
    }

    rules(result) {
        const boxes = result.page.fills().map((record) => record.visible);
        for (const record of result.page.strokes()) {
            const half = record.lineWidth / 2;
            const box = record.box;
            const flat = box.y1 - box.y0 < box.x1 - box.x0;
            boxes.push(flat ? { x0: box.x0, x1: box.x1, y0: box.y0 - half, y1: box.y1 + half }
                : { x0: box.x0 - half, x1: box.x1 + half, y0: box.y0, y1: box.y1 });
        }
        return boxes;
    }

    horizontal(result) {
        return this.rules(result).filter((box) => box.x1 - box.x0 > box.y1 - box.y0)
            .sort((first, second) => first.y0 - second.y0);
    }

    vertical(result) {
        return this.rules(result).filter((box) => box.y1 - box.y0 > box.x1 - box.x0)
            .sort((first, second) => first.x0 - second.x0);
    }

    // Distance between the columns of one row, from the end of the left entry to the start of the right one.
    gap(result, left, right) {
        const one = this.find(result, left);
        const two = this.find(result, right);
        return two.x - one.x - one.width;
    }

    rowDistance(result, upper, lower) {
        return this.find(result, lower).y - this.find(result, upper).y;
    }
}

const suite = new SpecSuite("tex-lttab");
const table = new ArrayTable();

suite.test(["array", "l", "c", "r"], "align the columns", (runner) => {
    const result = table.array(runner, "lcr", "1&2&3\\\\WWW&WWW&WWW\\\\");
    const wide = result.glyphs.filter((glyph) => glyph.text.normalize("NFKC") === "W");
    const [first, second, third] = [wide.slice(0, 3), wide.slice(3, 6), wide.slice(6, 9)];
    const span = (letters) => [letters[0].x, letters[2].x + letters[2].width];
    Expect.near(table.find(result, "1").x, span(first)[0], "l is flush left", 0.3);
    const middle = table.find(result, "2");
    Expect.near(middle.x + middle.width / 2, (span(second)[0] + span(second)[1]) / 2, "c is centered", 0.3);
    const last = table.find(result, "3");
    Expect.near(last.x + last.width, span(third)[1], "r is flush right", 0.3);
});

suite.test("array", "sets its entries in math text style", (runner) => {
    const result = table.array(runner, "cc", "x&\\sum_{0}");
    assert.equal(table.find(result, "x").text, "\ud835\udc65");
    const sum = table.find(result, "\u2211");
    assert.ok(table.find(result, "0").x >= sum.x + sum.width - 1, "limits are beside the operator");
});

suite.test("arraycolsep", "is half the space between columns", (runner) => {
    Expect.near(table.gap(table.array(runner, "cc", "1&2"), "1", "2"), 10 * PT, "default 5pt", 0.3);
    const wide = table.array(runner, "cc", "1&2", "\\setlength\\arraycolsep{20pt}");
    Expect.near(table.gap(wide, "1", "2"), 40 * PT, "20pt", 0.3);
});

suite.test("array", "keeps the column space at both ends", (runner) => {
    const result = table.clean(runner, "$1\\begin{array}{c}2\\end{array}3$");
    Expect.near(table.gap(result, "1", "2"), 5 * PT, "before", 0.3);
    Expect.near(table.gap(result, "2", "3"), 5 * PT, "after", 0.3);
});

suite.test("@", "replaces the column space with its text", (runner) => {
    const none = table.array(runner, "c@{}c", "1&2");
    Expect.near(table.gap(none, "1", "2"), 0, "empty", 0.3);
    const ends = table.clean(runner, "$1\\begin{array}{@{}c@{}}2\\end{array}3$");
    Expect.near(table.gap(ends, "1", "2"), 0, "left end", 0.3);
    Expect.near(table.gap(ends, "2", "3"), 0, "right end", 0.3);
    const dots = table.array(runner, "r@{.}l", "3&14\\\\10&5");
    const points = dots.glyphs.filter((glyph) => glyph.text === ".");
    assert.equal(points.length, 2, "repeated in every row");
    Expect.near(points[0].x, points[1].x, "one column", 0.3);
    const math = table.array(runner, "c@{x}c", "1&2");
    assert.equal(table.find(math, "x").text, "\ud835\udc65", "the text is in math mode");
});

suite.test("p", "makes a paragraph column of the given width", (runner) => {
    const result = table.array(runner, "p{40pt}c", "aaaa bbbb cccc dddd&1");
    assert.equal(table.find(result, "a").text, "a", "the entry is text");
    assert.ok(table.find(result, "d").y > table.find(result, "a").y, "the entry wraps");
    Expect.near(table.find(result, "1").x - table.find(result, "a").x, 50 * PT, "width and column space", 0.5);
    Expect.near(table.find(result, "1").y, table.find(result, "a").y, "aligned on the first line", 0.3);
});

suite.test("*", "repeats a part of the column specification", (runner) => {
    const rows = "1&2&3&4&5";
    const repeated = table.array(runner, "*{2}{cc}c", rows);
    const written = table.array(runner, "ccccc", rows);
    assert.deepEqual(repeated.glyphs.map((glyph) => glyph.x), written.glyphs.map((glyph) => glyph.x));
    const nested = table.array(runner, "*{2}{*{2}{c}}c", rows);
    assert.deepEqual(nested.glyphs.map((glyph) => glyph.x), written.glyphs.map((glyph) => glyph.x));
});

suite.test("|", "draws a vertical rule over all rows", (runner) => {
    const result = table.array(runner, "|c|c|", "1\\\\2\\\\3");
    const rules = table.vertical(result);
    assert.ok(rules.length >= 3);
    const top = Math.min(...rules.map((box) => box.y0));
    const bottom = Math.max(...rules.map((box) => box.y1));
    assert.ok(top < table.find(result, "1").y && bottom > table.find(result, "3").y);
    Expect.near(rules[0].x1 - rules[0].x0, 0.4 * PT, "arrayrulewidth", 0.1);
});

suite.test("|", "puts doublerulesep between two rules", (runner) => {
    const xs = (preamble) => {
        const rules = table.vertical(table.array(runner, "c||c", "1&2", preamble));
        assert.equal(rules.length, 2);
        return rules[1].x0 - rules[0].x0;
    };
    Expect.near(xs(""), (2 + 0.4) * PT, "default 2pt", 0.3);
    Expect.near(xs("\\setlength\\doublerulesep{10pt}"), 10.4 * PT, "10pt", 0.3);
});

suite.test("hline", "draws a rule between rows", (runner) => {
    const result = table.array(runner, "cc", "\\hline 1&2\\\\\\hline 3&4\\\\\\hline");
    const rules = table.horizontal(result);
    assert.equal(rules.length, 3);
    const one = table.find(result, "1");
    const three = table.find(result, "3");
    assert.ok(rules[0].y0 < one.y && rules[1].y0 > one.y && rules[1].y0 < three.y && rules[2].y0 > three.y);
    const two = table.find(result, "2");
    assert.ok(rules[0].x0 <= one.x - 4 * PT && rules[0].x1 >= two.x + two.width + 4 * PT, "as wide as the array");
});

suite.test("hline", "puts doublerulesep between two rules", (runner) => {
    const rules = table.horizontal(table.array(runner, "c", "1\\\\\\hline\\hline 2"));
    assert.equal(rules.length, 2);
    Expect.near(rules[1].y0 - rules[0].y0, 2 * PT, "from middle to middle", 0.3);
});

suite.test("arrayrulewidth", "sets the thickness of all rules", (runner) => {
    const result = table.array(runner, "|c|", "\\hline 1\\\\\\hline", "\\setlength\\arrayrulewidth{3pt}");
    for (const box of table.horizontal(result)) {
        Expect.near(box.y1 - box.y0, 3 * PT, "horizontal", 0.2);
    }
    for (const box of table.vertical(result)) {
        Expect.near(box.x1 - box.x0, 3 * PT, "vertical", 0.2);
    }
});

suite.test("cline", "draws a rule under some columns", (runner) => {
    const result = table.array(runner, "ccc", "1&2&3\\\\\\cline{2-3}4&5&6\\\\\\cline{1-1}\\cline{3-3}7&8&9");
    const rules = table.horizontal(result);
    assert.equal(rules.length, 3);
    const centre = (name) => table.find(result, name).x + table.find(result, name).width / 2;
    const covers = (box, name) => box.x0 < centre(name) && box.x1 > centre(name);
    const first = rules[0];
    assert.ok(!covers(first, "1") && covers(first, "2") && covers(first, "3"), "cline{2-3}");
    const lower = rules.slice(1).sort((one, two) => one.x0 - two.x0);
    assert.ok(covers(lower[0], "1") && !covers(lower[0], "2"), "cline{1-1}");
    assert.ok(covers(lower[1], "3") && !covers(lower[1], "2"), "cline{3-3}");
    Expect.near(lower[0].y0, lower[1].y0, "on the same line", 0.3);
});

suite.test("vline", "draws a rule as tall as the row", (runner) => {
    const result = table.array(runner, "c", "1\\vline\\\\2");
    const [rule] = table.vertical(result);
    assert.ok(rule.y0 < table.find(result, "1").y && rule.y1 >= table.find(result, "1").y);
    assert.ok(rule.y1 < table.find(result, "2").y);
});

suite.test("multicolumn", "joins columns with its own format", (runner) => {
    const result = table.array(runner, "ccc", "\\multicolumn{2}{l}{7}&3\\\\WWW&WWW&3\\\\\\multicolumn{3}{|r|}{8}");
    const wide = result.glyphs.filter((glyph) => glyph.text.normalize("NFKC") === "W");
    Expect.near(table.find(result, "7").x, wide[0].x, "flush left over two columns", 0.3);
    const threes = result.glyphs.filter((glyph) => glyph.text === "3");
    Expect.near(threes[0].x, threes[1].x, "the third column stays", 0.3);
    Expect.near(table.find(result, "8").x + table.find(result, "8").width,
        threes[0].x + threes[0].width, "flush right over three columns", 0.5);
    assert.equal(table.vertical(result).length, 2, "rules of the format are on that row only");
});

suite.test("arraystretch", "scales the distance between rows", (runner) => {
    const normal = table.rowDistance(table.array(runner, "c", "1\\\\2"), "1", "2");
    Expect.near(normal, 12 * PT, "one baseline skip", 0.3);
    const stretched = table.array(runner, "c", "1\\\\2", "\\renewcommand\\arraystretch{2}");
    Expect.near(table.rowDistance(stretched, "1", "2"), 24 * PT, "doubled", 0.3);
});

suite.test(["\\\\", "tabularnewline"], "end a row", (runner) => {
    const distance = (breaker) => table.rowDistance(table.array(runner, "c", "1" + breaker + " 2"), "1", "2");
    Expect.near(distance("\\tabularnewline"), distance("\\\\"), "tabularnewline", 0.1);
    Expect.near(distance("\\\\*"), distance("\\\\"), "starred", 0.1);
    Expect.near(distance("\\\\[10pt]") - distance("\\\\"), 10 * PT, "extra space", 0.5);
    Expect.near(distance("\\\\[-3pt]") - distance("\\\\"), -3 * PT, "negative space", 0.5);
});

suite.test("array", "is placed on the line by its optional argument", (runner) => {
    const baseline = (position) => {
        const result = table.clean(runner, "$x\\begin{array}" + position + "{c}1\\\\2\\\\3\\end{array}$");
        const x = table.find(result, "x");
        return ["1", "2", "3"].map((name) => table.find(result, name).y - x.y);
    };
    Expect.near(baseline("[t]")[0], 0, "top row on the baseline", 0.3);
    Expect.near(baseline("[b]")[2], 0, "bottom row on the baseline", 0.3);
    const centered = baseline("");
    assert.ok(centered[0] < 0 && centered[2] > 0);
    Expect.near(baseline("[c]")[0], centered[0], "c is the default", 0.1);
});

suite.test("array", "nests", (runner) => {
    const result = table.array(runner, "cc", "\\begin{array}{c}1\\\\2\\end{array}&3");
    assert.ok(table.find(result, "1").y < table.find(result, "3").y);
    assert.ok(table.find(result, "2").y > table.find(result, "3").y);
});

suite.test("array", "keeps declarations inside their entry", (runner) => {
    const result = table.array(runner, "cc", "\\bf a&b\\\\c&d");
    assert.equal(table.find(result, "a").text, "\ud835\udc1a");
    assert.equal(table.find(result, "b").text, "\ud835\udc4f");
});

suite.test("array", "reports a bad column specification", (runner) => {
    for (const [spec, message] of [["cq", "Illegal character"], ["c@", "@-exp"], ["cp", "p-arg"]]) {
        const result = table.render(runner, "$\\begin{array}{" + spec + "}1&2\\end{array}$");
        assert.ok(result.warnings.some((warning) => warning.includes(message)),
            spec + ": " + JSON.stringify(result.warnings));
    }
});

suite.test("array", "needs math mode", (runner) => {
    const result = table.render(runner, "\\begin{array}{c}1\\end{array}");
    assert.notDeepEqual(result.warnings, []);
});
