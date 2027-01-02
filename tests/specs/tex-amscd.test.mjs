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

class AmsCd {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "") {
        return this.tex.formula(runner, body, ["{amsmath}", "{amscd}"], preamble);
    }

    clean(runner, body, preamble = "") {
        const result = this.render(runner, body, preamble);
        this.tex.clean(result, body);
        return result;
    }

    diagram(runner, rows, preamble = "") {
        return this.clean(runner, "\\[\\begin{CD}" + rows + "\\end{CD}\\]", preamble);
    }

    fails(runner, message, body) {
        const result = this.render(runner, body);
        assert.ok(result.warnings.some((warning) => warning.includes(message)),
            body + ": " + JSON.stringify(result.warnings));
    }

    find(result, text) {
        const found = result.glyphs.find((glyph) => glyph.text.normalize("NFKC") === text);
        assert.ok(found, "a glyph for " + text + " in " + result.text);
        return found;
    }

    end(glyph) {
        return glyph.x + glyph.width;
    }

    centre(glyph) {
        return glyph.x + glyph.width / 2;
    }

    // Distance in pt between two objects of the same row.
    across(result, left, right) {
        return (this.find(result, right).x - this.end(this.find(result, left))) / PT;
    }

    boxes(page) {
        return page.fills().map((record) => record.visible).concat(page.strokes().map((record) => record.box));
    }
}

const suite = new SpecSuite("tex-amscd");
const cd = new AmsCd();

suite.test("CD", "typesets the diagrams of the package introduction", (runner) => {
    const preamble = "\\DeclareMathOperator{\\End}{End}\n\\DeclareMathOperator{\\cov}{cov}\n";
    const first = cd.clean(runner, "\\begin{equation}\\begin{CD}\n"
        + "S^{{\\mathcal{W}}_\\Lambda}\\otimes T @>j>> T\\\\\n@VVV @VV{\\End P}V\\\\\n(S\\otimes T)/I @= (Z\\otimes T)/J\n"
        + "\\end{CD}\\end{equation}", preamble);
    assert.ok(first.text.includes("End"), first.text);
    cd.clean(runner, "\\begin{equation}\\begin{CD}\n"
        + "\\cov(\\mathcal{L}) @>>> \\cov(\\mathcal{K}) @>>> \\cov(\\mathcal{K}) @>>> \\cov(\\mathcal{L})\\\\\n"
        + "@VVV @AAA @AAA @VVV\\\\\n"
        + "\\cov(\\mathcal{L}) @>>> \\cov(\\mathcal{K}) @>>> \\cov(\\mathcal{K}) @>>> \\cov(\\mathcal{L})\n"
        + "\\end{CD}\\end{equation}", preamble);
});

suite.test(["@>>>", "@<<<", "@)))", "@((("], "draw arrows of the minimum width between objects", (runner) => {
    for (const [arrow, head] of [["@>>>", "\u2192"], ["@<<<", "\u2190"], ["@)))", "\u2192"], ["@(((", "\u2190"]]) {
        const result = cd.diagram(runner, "A " + arrow + " B");
        assert.ok(result.text.includes(head), arrow + " gives " + result.text);
        Expect.near(cd.across(result, "A", "B"), 40, arrow, 0.6);
    }
});

suite.test("minCDarrowwidth", "sets the least arrow width", (runner) => {
    const result = cd.diagram(runner, "A @>>> B", "\\minCDarrowwidth=60pt\n");
    Expect.near(cd.across(result, "A", "B"), 70, "distance", 0.6);
});

suite.test(["@>a>b>", "@<a<b<"], "put labels above and below arrows", (runner) => {
    for (const rows of ["A @>f>g> B", "A @<f<g< B", "A @)f)g) B", "A @(f(g( B"]) {
        const result = cd.diagram(runner, rows);
        const axis = cd.find(result, "A").y;
        const above = cd.find(result, "f");
        const below = cd.find(result, "g");
        assert.ok(above.y < axis && below.y > axis, rows);
        Expect.near(above.size, 7 * PT, rows + " label size", 0.1);
        assert.ok(above.x > cd.end(cd.find(result, "A")) && cd.end(above) < cd.find(result, "B").x, rows);
    }
});

suite.test("@>>>", "grows to hold a long label", (runner) => {
    const result = cd.diagram(runner, "A @>abcdefghijkl>> B");
    const label = result.glyphs.slice(1, -1);
    const wide = cd.end(label.at(-1)) - label[0].x;
    const thick = 5 * 7 * PT / 18;
    Expect.near((cd.find(result, "B").x - cd.end(cd.find(result, "A"))), wide + 3 * thick + 10 * PT, "width", 1.5);
});

suite.test(["@VVV", "@AAA"], "draw vertical arrows with side labels", (runner) => {
    for (const [arrow, head] of [["@VfVgV", "\u2193"], ["@AfAgA", "\u2191"]]) {
        const result = cd.diagram(runner, "A @>>> B\\\\ " + arrow + " @VVV\\\\ C @>>> D");
        const top = cd.find(result, "A");
        const bottom = cd.find(result, "C");
        const left = cd.find(result, "f");
        const right = cd.find(result, "g");
        assert.ok(left.y > top.y && left.y < bottom.y, arrow + " label between the rows");
        assert.ok(cd.end(left) <= cd.centre(top) && right.x >= cd.centre(top), arrow + " labels flank the arrow");
        assert.ok(result.text.includes(head) || cd.boxes(result.page).some((box) => box.y0 > top.y
            && box.y1 < bottom.y && box.x0 < cd.centre(top) + 1 && box.x1 > cd.centre(top) - 1), arrow + " is drawn");
    }
});

suite.test("CD", "separates the rows by at least 20 pt baselines", (runner) => {
    const result = cd.diagram(runner, "A\\\\ B");
    assert.ok((cd.find(result, "B").y - cd.find(result, "A").y) / PT >= 19.9);
});

suite.test("@=", "draws a double rule of the arrow width", (runner) => {
    const result = cd.diagram(runner, "A @= B");
    const rules = cd.boxes(result.page);
    assert.equal(rules.length, 2);
    for (const rule of rules) {
        Expect.near((rule.x1 - rule.x0) / PT, 30, "rule width", 0.3);
    }
    Expect.near(cd.across(result, "A", "B"), 40, "distance", 0.6);
});

suite.test(["@|", "@\\vert"], "draw a big vertical double bar", (runner) => {
    for (const bar of ["@|", "@\\vert"]) {
        const result = cd.diagram(runner, "A\\\\ " + bar + "\\\\ C");
        const top = cd.find(result, "A");
        const bottom = cd.find(result, "C");
        const painted = result.glyphs.filter((glyph) => glyph !== top && glyph !== bottom).length
            + cd.boxes(result.page).length;
        assert.ok(painted > 0, bar);
        assert.ok(!result.text.includes("@"), bar);
    }
});

suite.test("@.", "leaves an empty arrow cell", (runner) => {
    const result = cd.diagram(runner, "A @>>> B\\\\ @. @VVV\\\\ @. D");
    assert.ok(cd.find(result, "D").x > cd.end(cd.find(result, "A")));
    assert.ok(!result.text.includes("@"));
});

suite.test("math@cr", "accepts an extra space after a row and a starred end", (runner) => {
    const plain = cd.diagram(runner, "A\\\\ B");
    const spaced = cd.diagram(runner, "A\\\\[10pt] B");
    const distance = (result) => (cd.find(result, "B").y - cd.find(result, "A").y) / PT;
    Expect.near(distance(spaced) - distance(plain), 10, "extra space", 0.2);
    cd.diagram(runner, "A\\\\* B");
});

suite.test("@", "keeps its own meaning outside CD", (runner) => {
    assert.equal(cd.clean(runner, "$a@b$").glyphs[1].text, "@");
});

suite.test("CD", "rejects unknown arrows and tags", (runner) => {
    cd.fails(runner, "Invalid use of", "\\[\\begin{CD}A @x B\\end{CD}\\]");
    cd.fails(runner, "not allowed here", "\\[\\begin{CD}A \\tag{1}\\end{CD}\\]");
});
