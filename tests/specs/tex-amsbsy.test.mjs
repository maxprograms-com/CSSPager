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

class AmsBsy {
    constructor() {
        this.tex = new TexRender();
    }

    clean(runner, body, options = "") {
        const result = this.tex.render(runner, "\\documentclass" + options + "{article}\n\\usepackage{amsbsy}\n"
            + "\\begin{document}\n" + body + "\n\\end{document}");
        this.tex.clean(result, body);
        return result;
    }

    end(glyph) {
        return glyph.x + glyph.width;
    }

    // Spaces in mu around the glyphs of X in 1 X 2.
    spaces(runner, body) {
        const glyphs = this.clean(runner, "$1" + body + " 2$").glyphs;
        const middle = glyphs.slice(1, -1);
        const left = Math.min(...middle.map((glyph) => glyph.x));
        const right = Math.max(...middle.map((glyph) => this.end(glyph)));
        return [(left - this.end(glyphs[0])) * 18 / glyphs[0].size, (glyphs.at(-1).x - right) * 18 / glyphs[0].size];
    }

    // The three copies of a poor man's bold symbol, checked against their offsets in pt.
    copies(glyphs, offsets, raise, label) {
        assert.equal(glyphs.length, 3, label);
        const [first, second, third] = glyphs;
        Expect.near(second.x - first.x, offsets[0], label + " second copy", 0.1);
        Expect.near(third.x - first.x, offsets[1], label + " third copy", 0.1);
        Expect.near(first.y - second.y, raise, label + " raise", 0.1);
        Expect.near(third.y, first.y, label + " third baseline", 0.1);
    }
}

const suite = new SpecSuite("tex-amsbsy");
const bsy = new AmsBsy();

suite.test("boldsymbol", "selects the bold form of a symbol", (runner) => {
    for (const symbol of ["x", "1", "\\alpha", "\\Gamma"]) {
        const [plain] = bsy.clean(runner, "$" + symbol + "$").glyphs;
        const [bold] = bsy.clean(runner, "$\\boldsymbol{" + symbol + "}$").glyphs;
        assert.equal(bold.text.normalize("NFKD"), plain.text.normalize("NFKD"), symbol);
        assert.ok(bold.text !== plain.text || bold.font !== plain.font, symbol + " is bold");
    }
    bsy.clean(runner, "\\[\\pmb{\\infty}=\\boldsymbol{\\infty}\\quad?\\]");
});

suite.test("boldsymbol", "keeps the atom class of its argument", (runner) => {
    for (const [symbol, mu] of [["\\boldsymbol{=}", 5], ["\\boldsymbol{+}", 4], ["\\boldsymbol{x}", 0],
        ["\\boldsymbol{\\leq}", 5], ["\\boldsymbol{\\times}", 4]]) {
        const [left, right] = bsy.spaces(runner, symbol);
        Expect.near(left, mu, "before " + symbol, 0.7);
        Expect.near(right, mu, "after " + symbol, 0.7);
    }
});

suite.test("boldsymbol", "follows the math style", (runner) => {
    Expect.near(bsy.clean(runner, "$w^{\\boldsymbol{x}}$").glyphs[1].size, 7 * PT, "script", 0.1);
    Expect.near(bsy.clean(runner, "$w^{w^{\\boldsymbol{x}}}$").glyphs[2].size, 5 * PT, "scriptscript", 0.1);
});

suite.test("pmb", "prints three copies slightly apart in math", (runner) => {
    const mu = 10 * PT / 18;
    bsy.copies(bsy.clean(runner, "$\\pmb{=}$").glyphs, [0.4 * mu, 0.8 * mu], 0.5 * mu, "pmb");
});

suite.test(["pmb", "ex@"], "offsets the copies by ex@ units in text", (runner) => {
    bsy.copies(bsy.clean(runner, "\\pmb{x}").glyphs, [0.25 * PT, 0.5 * PT], 0.4 * PT, "10pt");
    const ex = 1.11473;
    bsy.copies(bsy.clean(runner, "\\pmb{x}", "[12pt]").glyphs, [0.25 * ex * PT, 0.5 * ex * PT], 0.4 * ex * PT, "12pt");
});

suite.test("pmb", "takes the width of one copy", (runner) => {
    const plain = bsy.clean(runner, "x y").glyphs;
    const poor = bsy.clean(runner, "\\pmb{x} y").glyphs;
    Expect.near(poor.at(-1).x - poor[0].x, plain[1].x - plain[0].x + 0.5 * PT, "advance", 0.15);
});

suite.test("pmb", "keeps the atom class of its argument", (runner) => {
    for (const [symbol, mu] of [["\\pmb{=}", 5], ["\\pmb{+}", 4]]) {
        const [left, right] = bsy.spaces(runner, symbol);
        Expect.near(left, mu - 0.8, "before " + symbol, 0.7);
        Expect.near(right, mu, "after " + symbol, 0.7);
    }
});
