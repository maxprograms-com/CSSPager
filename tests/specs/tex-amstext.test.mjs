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

class AmsText {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "") {
        return this.tex.formula(runner, body, ["{amstext}"], preamble);
    }

    clean(runner, body, preamble = "") {
        const result = this.render(runner, body, preamble);
        this.tex.clean(result, body);
        return result;
    }

    find(result, text) {
        const found = result.glyphs.find((glyph) => glyph.text.normalize("NFKC") === text);
        assert.ok(found, "a glyph for " + text + " in " + result.text);
        return found;
    }

    size(runner, body, text, points) {
        Expect.near(this.find(this.clean(runner, body), text).size, points * PT, body, 0.1);
    }
}

const suite = new SpecSuite("tex-amstext");
const amstext = new AmsText();

suite.test("text", "sets ordinary text with its spaces inside a formula", (runner) => {
    const result = amstext.clean(runner, "\\[x^{2\\,\\times\\,\\text{size of $y$}}\\leq z_{i_{\\text{upper bound}}}\\]");
    assert.ok(result.text.includes("sizeof"), result.text);
    assert.ok(result.text.includes("upperbound"), result.text);
    const glyphs = amstext.clean(runner, "$\\text{a b}$").glyphs;
    Expect.near((glyphs[1].x - glyphs[0].x - glyphs[0].width) / glyphs[0].size, 0.333, "interword space", 0.02);
    assert.equal(glyphs[0].text, "a", "upright letter");
    const inner = amstext.clean(runner, "$\\text{a $y$}$").glyphs[1];
    assert.notEqual(inner.text, "y", "math italic y inside the text");
});

suite.test("text", "follows the math style for its size", (runner) => {
    amstext.size(runner, "$\\text{a}$", "a", 10);
    amstext.size(runner, "\\[\\text{a}\\]", "a", 10);
    amstext.size(runner, "$x^{\\text{a}}$", "a", 7);
    amstext.size(runner, "$x_{\\text{a}}$", "a", 7);
    amstext.size(runner, "$x^{w^{\\text{a}}}$", "a", 5);
    amstext.size(runner, "\\[\\frac{\\text{a}}{2}\\]", "a", 10);
    amstext.size(runner, "$x^{\\text{$q$}}$", "q", 7);
});

suite.test("text", "uses the font of the surrounding text", (runner) => {
    for (const change of ["\\itshape", "\\bfseries"]) {
        const inside = amstext.find(amstext.clean(runner, "{" + change + " $\\text{a}$}"), "a");
        const outside = amstext.find(amstext.clean(runner, "{" + change + " a}"), "a");
        const plain = amstext.find(amstext.clean(runner, "a"), "a");
        assert.equal(inside.font, outside.font, change);
        assert.notEqual(inside.font, plain.font, change);
    }
});

suite.test("text", "is an unbreakable unit in running text", (runner) => {
    const result = amstext.clean(runner, "\\begin{minipage}{40pt}\\noindent\\text{aaaa bbbb cccc}\\end{minipage}");
    for (const glyph of result.glyphs) {
        Expect.near(glyph.y, result.glyphs[0].y, "one line", 0.1);
    }
});

suite.test(["stepcounter", "addtocounter"], "change a counter only once inside text", (runner) => {
    const preamble = "\\newcounter{n}\n";
    assert.equal(amstext.clean(runner, "$\\text{\\stepcounter{n}}$\\then", preamble).text, "1");
    assert.equal(amstext.clean(runner, "\\[\\text{\\addtocounter{n}{5}}\\]\\then", preamble).text, "5");
    assert.equal(amstext.clean(runner, "$x^{\\text{\\stepcounter{n}}}$ \\then", preamble).text.at(-1), "1");
});

suite.test("iffirstchoice@", "reports a warning inside text only once", (runner) => {
    const result = amstext.render(runner, "$\\text{\\ref{nowhere}}$");
    assert.equal(result.warnings.filter((warning) => warning.includes("nowhere")).length, 1,
        JSON.stringify(result.warnings));
});

suite.test(["textbf", "dag", "S", "P", "pounds"], "change size in math subscripts", (runner) => {
    amstext.size(runner, "$x_{\\textbf{b}}$", "b", 7);
    amstext.size(runner, "$x_{\\dag}$", "\u2020", 7);
    amstext.size(runner, "$x_{\\S}$", "\u00a7", 7);
    amstext.size(runner, "$x_{\\P}$", "\u00b6", 7);
    amstext.size(runner, "$x_{\\pounds}$", "\u00a3", 7);
    amstext.size(runner, "$x_{y_{\\S}}$", "\u00a7", 5);
});

suite.test("mathhexbox", "sets a math symbol that changes size", (runner) => {
    amstext.size(runner, "\\mathhexbox278", "\u00a7", 10);
    amstext.size(runner, "$x_{\\mathhexbox278}$", "\u00a7", 7);
    amstext.size(runner, "$x_{\\mathhexbox27B}$", "\u00b6", 7);
});
