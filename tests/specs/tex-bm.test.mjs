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

class Bm {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "", options = "") {
        return this.tex.formula(runner, body, [options + "{bm}"], preamble);
    }

    glyphs(runner, body, preamble = "", options = "") {
        const result = this.render(runner, body, preamble, options);
        this.tex.clean(result, body);
        return result.glyphs;
    }

    letters(runner, body, letter, preamble = "") {
        return this.glyphs(runner, body, preamble).filter((glyph) => glyph.text.normalize("NFKD") === letter);
    }

    same(first, second) {
        return first.text === second.text && first.font === second.font;
    }

    sameRun(runner, one, other, preamble = "") {
        const first = this.glyphs(runner, one, preamble);
        const second = this.glyphs(runner, other, preamble);
        assert.equal(second.length, first.length, other);
        for (let i = 0; i < first.length; i++) {
            assert.ok(this.same(first[i], second[i]), one + " and " + other + " glyph " + i);
            Expect.near(second[i].x, first[i].x, other + " position " + i, 0.2);
        }
    }

    // Spaces in mu around X in 1 X 2.
    spacing(runner, body, mu, preamble = "") {
        const glyphs = this.glyphs(runner, "$1" + body + " 2$", preamble);
        const middle = glyphs.slice(1, -1);
        const left = Math.min(...middle.map((glyph) => glyph.x));
        const right = Math.max(...middle.map((glyph) => glyph.x + glyph.width));
        Expect.near((left - glyphs[0].x - glyphs[0].width) * 18 / glyphs[0].size, mu, "before " + body, 0.8);
        Expect.near((glyphs.at(-1).x - right) * 18 / glyphs[0].size, mu, "after " + body, 0.8);
    }
}

const suite = new SpecSuite("tex-bm");
const bm = new Bm();

suite.test("bm", "sets its argument with bold symbols", (runner) => {
    for (const [symbol, letter] of [["x", "x"], ["\\alpha", "\u03b1"], ["1", "1"], ["\\Gamma", "\u0393"]]) {
        const [plain] = bm.glyphs(runner, "$" + symbol + "$");
        const [bold] = bm.glyphs(runner, "$\\bm{" + symbol + "}$");
        assert.equal(bold.text.normalize("NFKD"), plain.text.normalize("NFKD"), letter);
        assert.ok(!bm.same(plain, bold), symbol + " is bold");
    }
    bm.glyphs(runner, "$\\alpha\\not=\\bm{\\alpha}$");
});

suite.test("bm", "keeps the class of its argument", (runner) => {
    for (const [body, mu] of [["\\bm<", 5], ["\\bm{=}", 5], ["\\bm{\\leq}", 5], ["\\bm{+}", 4], ["\\bm{\\times}", 4],
        ["\\bm{x}", 0]]) {
        bm.spacing(runner, body, mu);
    }
});

suite.test("bm", "follows the math style and takes primes", (runner) => {
    Expect.near(bm.glyphs(runner, "$w^{\\bm{x}}$")[1].size, 7 * PT, "script", 0.1);
    const glyphs = bm.glyphs(runner, "$\\bm{a''}$");
    assert.ok(glyphs.length >= 2 && glyphs[1].y < glyphs[0].y, "primes are raised");
});

suite.test("bm", "keeps the alphabet of a math alphabet command", (runner) => {
    const [italic, bold] = bm.letters(runner, "$1 g \\bm{g}$", "g");
    assert.ok(!bm.same(italic, bold), "bold math italic");
    const [roman, inside] = bm.letters(runner, "$2 \\mathrm{g \\bm{g}}$", "g");
    assert.ok(bm.same(roman, inside), "\\mathrm applies to both");
    bm.sameRun(runner, "$g \\bm{g}$", "${g} \\bm{{g}}$");
    const [upright, nested] = bm.letters(runner, "$4 \\mathrm{{g} \\bm{{g}}}$", "g");
    assert.ok(bm.same(nested, bold) && !bm.same(upright, nested), "nested list ignores \\mathrm");
    const [plain, heavy] = bm.letters(runner, "$5 \\mathrm{g} \\bm{\\mathrm{g}}$", "g");
    assert.ok(!bm.same(plain, heavy) && !bm.same(bold, heavy), "bold roman");
});

suite.test("bm", "makes a delimiter only after left or right in its argument", (runner) => {
    const glyphs = bm.glyphs(runner, "$\\bm{\\left< x \\right>}$");
    assert.ok("\u27e8\u2329".includes(glyphs[0].text), JSON.stringify(glyphs[0].text));
    assert.ok("\u27e9\u232a".includes(glyphs.at(-1).text), JSON.stringify(glyphs.at(-1).text));
    const characters = bm.glyphs(runner, "$\\bm{<x>}$");
    assert.equal(characters[0].text.normalize("NFKD"), "<");
    const result = bm.render(runner, "$\\left\\bm{<} x\\right.$");
    assert.ok(result.warnings.length > 0, "\\left\\bm does not work");
});

suite.test(["bm", "hat"], "can embolden an accent alone", (runner) => {
    const [plain] = bm.letters(runner, "$a$", "a");
    const [alone] = bm.letters(runner, "$\\bm{\\hat}{a}$", "a");
    assert.ok(bm.same(plain, alone), "letter stays medium");
    const [both] = bm.letters(runner, "$\\bm{\\hat{a}}$", "a");
    assert.ok(!bm.same(plain, both), "letter is bold");
});

suite.test(["bm", "sqrtsign"], "can embolden a radical without its contents", (runner) => {
    const [plain] = bm.letters(runner, "$b$", "b");
    const [alone] = bm.letters(runner, "$\\bm\\sqrtsign{abc}$", "b");
    assert.ok(bm.same(plain, alone), "contents stay medium");
    const [all] = bm.letters(runner, "$\\bm{\\sqrt{abc}}$", "b");
    assert.ok(!bm.same(plain, all), "contents are bold");
    const [reset] = bm.letters(runner, "$\\bm{\\sqrt{\\mbox{\\unboldmath$abc$}}}$", "b");
    assert.ok(bm.same(plain, reset), "unboldmath resets");
});

suite.test(["bm", "overbrace"], "embolden a command with its argument", (runner) => {
    const [plain] = bm.letters(runner, "$b$", "b");
    const [braced] = bm.letters(runner, "\\[\\bm{\\overbrace{abc}}\\]", "b");
    assert.ok(!bm.same(plain, braced));
});

suite.test(["DeclareBoldMathCommand", "bmdefine"], "define bold forms", (runner) => {
    for (const definition of ["\\DeclareBoldMathCommand\\balpha{\\alpha}",
        "\\DeclareBoldMathCommand[bold]{\\balpha}{\\alpha}", "\\bmdefine\\balpha{\\alpha}",
        "\\bmdefine\\balpha{\\bm\\alpha}"]) {
        const [defined] = bm.glyphs(runner, "$\\balpha$", definition + "\n");
        const [direct] = bm.glyphs(runner, "$\\bm{\\alpha}$");
        assert.ok(bm.same(defined, direct), definition);
    }
    bm.spacing(runner, "\\bless", 5, "\\bmdefine\\bless{<}\n");
});

suite.test(["hm", "heavymath", "heavysymbol", "boldsymbol"], "are the bold commands without a heavy version", (runner) => {
    for (const command of ["\\hm", "\\heavysymbol", "\\boldsymbol"]) {
        bm.sameRun(runner, "$\\bm{x}+\\bm{=}$", "$" + command + "{x}+" + command + "{=}$");
    }
    bm.sameRun(runner, "\\boldmath $x$", "\\heavymath $x$");
});

suite.test(["bmmax", "nopmb", "warn", "info", "silent"], "are accepted settings", (runner) => {
    for (const options of ["[nopmb]", "[warn]", "[info]", "[silent]"]) {
        assert.equal(bm.glyphs(runner, "$\\bm{x}$", "", options).length, 1, options);
    }
    const result = bm.tex.formula(runner, "$\\bm{x}$", ["{bm}"]);
    assert.equal(result.glyphs.length, 1);
    const none = bm.tex.render(runner, "\\documentclass{article}\n\\newcommand\\bmmax{0}\n\\usepackage{bm}\n"
        + "\\begin{document}\n$\\bm{x}$\n\\end{document}");
    bm.tex.clean(none, "bmmax 0");
    assert.equal(none.glyphs.length, 1);
});
