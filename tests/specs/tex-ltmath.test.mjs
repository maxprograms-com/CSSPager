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

const NOLIMITS = ["log", "lg", "ln", "sin", "arcsin", "sinh", "cos", "arccos", "cosh", "tan", "arctan", "tanh",
    "cot", "coth", "sec", "csc", "arg", "ker", "dim", "hom", "exp", "deg"];

const LIMITS = ["lim", "limsup", "liminf", "max", "min", "sup", "inf", "det", "Pr", "gcd"];

class LtMath {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "", options = "") {
        return this.tex.render(runner, "\\documentclass" + (options === "" ? "" : "[" + options + "]")
            + "{article}\n" + preamble + "\\begin{document}\n" + body + "\n\\end{document}");
    }

    clean(runner, body, preamble = "", options = "") {
        const result = this.render(runner, body, preamble, options);
        this.tex.clean(result, body);
        return result;
    }

    raw(result) {
        return result.glyphs.map((glyph) => glyph.text).join("");
    }

    find(result, text) {
        const found = result.glyphs.find((glyph) => glyph.text.normalize("NFKC") === text);
        assert.ok(found, "a glyph for " + text + " in " + result.text);
        return found;
    }

    all(result, text) {
        return result.glyphs.filter((glyph) => glyph.text.normalize("NFKC") === text);
    }

    between(runner, command) {
        const result = this.clean(runner, "$1" + command + " 2$");
        const one = this.find(result, "1");
        const two = this.find(result, "2");
        return (two.x - one.x - one.width) / one.size;
    }
}

const suite = new SpecSuite("tex-ltmath");
const math = new LtMath();

suite.test(["log", "sin", "lim", "Pr"], "write function names upright", (runner) => {
    for (const name of [...NOLIMITS, ...LIMITS]) {
        const result = math.clean(runner, "$\\" + name + "$");
        const expected = name === "limsup" ? "limsup" : name === "liminf" ? "liminf" : name;
        assert.equal(math.raw(result).replace(/\s/g, ""), expected);
    }
});

suite.test(["lim", "sin"], "differ in the place of their limits", (runner) => {
    for (const name of [...LIMITS, ...NOLIMITS]) {
        const result = math.clean(runner, "\\[\\" + name + "_{0}\\]");
        const zero = math.find(result, "0");
        const word = result.glyphs.filter((glyph) => glyph !== zero);
        const beside = zero.x >= word.at(-1).x + word.at(-1).width - 1;
        assert.equal(beside, NOLIMITS.includes(name), name);
    }
});

suite.test(["bmod", "pmod"], "write the modulus with its spaces", (runner) => {
    const bmod = math.clean(runner, "$1\\bmod 2$");
    assert.equal(bmod.text, "1mod2");
    Expect.near((bmod.glyphs[1].x - bmod.glyphs[0].x - bmod.glyphs[0].width) / bmod.glyphs[0].size, 5 / 18,
        "five mu before mod", 0.03);
    const pmod = math.clean(runner, "$1\\pmod 2$");
    assert.equal(pmod.text, "1(mod2)");
    Expect.near((pmod.glyphs[1].x - pmod.glyphs[0].x - pmod.glyphs[0].width) / pmod.glyphs[0].size, 1,
        "eighteen mu before the parenthesis", 0.03);
});

suite.test([",", "thinspace", "!", ":", "medspace", ">", ";", "thickspace", "negthickspace"],
    "add the math spaces of the kernel", (runner) => {
        const spaces = [["\\,", 3], ["\\thinspace", 3], ["\\!", -3], ["\\negthinspace", -3], ["\\:", 4],
            ["\\medspace", 4], ["\\>", 4], ["\\negmedspace", -4], ["\\;", 5], ["\\thickspace", 5],
            ["\\negthickspace", -5]];
        for (const [command, mu] of spaces) {
            Expect.near(math.between(runner, command), mu / 18, command, 0.02);
        }
    });

suite.test("tmspace", "uses its text length outside formulas", (runner) => {
    for (const [command, ems] of [["\\,", 0.16667], ["\\:", 0.2222], ["\\;", 0.2777], ["\\!", -0.16667]]) {
        const result = math.clean(runner, "1" + command + " 2");
        const [one, two] = result.glyphs;
        Expect.near((two.x - one.x - one.width) / one.size, ems, command, 0.02);
    }
});

suite.test("frac", "stacks numerator and denominator on a bar", (runner) => {
    const result = math.clean(runner, "\\[\\frac{1}{2}\\]");
    assert.ok(math.find(result, "1").y < math.find(result, "2").y);
    assert.equal(result.page.fills().length + result.page.strokes().length, 1);
    const inline = math.clean(runner, "$\\frac{1}{2}$");
    assert.ok(math.find(inline, "1").size < math.find(result, "1").size, "text style parts are smaller");
    const scoped = math.clean(runner, "$\\frac{\\bf a}{b}$");
    assert.equal(math.raw(scoped), "\ud835\udc1a\ud835\udc4f", "the numerator is a group");
});

suite.test("sqrt", "takes an index as optional argument", (runner) => {
    const result = math.clean(runner, "$\\sqrt[n]{x}$");
    const index = math.find(result, "n");
    const sign = math.find(result, "\u221a");
    assert.ok(index.x < sign.x + sign.width / 2);
    assert.ok(index.size < math.find(result, "x").size);
    assert.equal(math.clean(runner, "$\\root n\\of x$").text, result.text);
});

suite.test("stackrel", "sets material over a relation", (runner) => {
    const result = math.clean(runner, "$a\\stackrel{f}{=}b$");
    const equals = math.find(result, "=");
    assert.ok(math.find(result, "f").y < equals.y);
    const a = math.find(result, "a");
    Expect.near((equals.x - a.x - a.width) / a.size, 5 / 18, "spaced as a relation", 0.05);
});

suite.test(["(", "math"], "make a formula in the line", (runner) => {
    for (const body of ["\\(x+1\\)", "\\begin{math}x+1\\end{math}", "\\ensuremath{x+1}", "$\\ensuremath{x+1}$"]) {
        const result = math.clean(runner, "a " + body + " b");
        assert.equal(math.raw(result), "a\ud835\udc65+1b", body);
        Expect.near(result.glyphs[0].y, result.glyphs.at(-1).y, body + " in one line", 0.1);
    }
});

suite.test(["[", "displaymath"], "set a formula on its own line", (runner) => {
    for (const body of ["\\[x\\]", "\\begin{displaymath}x\\end{displaymath}", "$$x$$"]) {
        const result = math.clean(runner, "a " + body + " b");
        const x = math.find(result, "x");
        assert.ok(x.y > math.find(result, "a").y && x.y < math.find(result, "b").y, body);
        assert.ok(x.x > math.find(result, "a").x + 30, body + " centered");
    }
});

suite.test(["(", ")", "[", "]"], "complain in the wrong mode", (runner) => {
    for (const body of ["$\\(x\\)$", "x\\)", "$\\[x\\]$", "x\\]", "\\(x\\]"]) {
        assert.notDeepEqual(math.render(runner, body).warnings, [], body);
    }
});

suite.test(["equation", "eqno", "leqno"], "number formulas at the side", (runner) => {
    const result = math.clean(runner, "\\begin{equation}a\\end{equation}\\begin{equation}b\\end{equation}");
    assert.equal(result.text.normalize("NFKC"), "a(1)b(2)");
    assert.ok(math.find(result, "1").x > math.find(result, "a").x);
    const right = math.clean(runner, "$$a\\eqno 7$$");
    assert.ok(math.find(right, "7").x > math.find(right, "a").x);
    const left = math.clean(runner, "$$a\\leqno 7$$");
    assert.ok(math.find(left, "7").x < math.find(left, "a").x);
});

suite.test("leqno", "puts the numbers on the left as a class option", (runner) => {
    const result = math.clean(runner, "\\begin{equation}a\\end{equation}", "", "leqno");
    assert.ok(math.find(result, "1").x < math.find(result, "a").x);
});

suite.test(["fleqn", "mathindent"], "set formulas flush left with an indent", (runner) => {
    for (const body of ["\\[a\\]", "\\begin{equation}a\\end{equation}",
        "\\begin{eqnarray*}a&=&b\\end{eqnarray*}"]) {
        const centered = math.find(math.clean(runner, body), "a");
        const flush = math.find(math.clean(runner, body, "", "fleqn"), "a");
        assert.ok(flush.x < centered.x - 20, body);
        const indented = math.find(math.clean(runner, "\\setlength\\mathindent{60pt}" + body, "", "fleqn"), "a");
        const far = math.find(math.clean(runner, "\\setlength\\mathindent{90pt}" + body, "", "fleqn"), "a");
        Expect.near(far.x - indented.x, 30 * 96 / 72.27, body + " indent", 0.5);
    }
});

suite.test("eqnarray", "aligns three columns and numbers each line", (runner) => {
    const result = math.clean(runner, "\\begin{eqnarray}a&=&b\\\\cccc&=&d\\end{eqnarray}");
    const [first, second] = math.all(result, "=");
    Expect.near(first.x, second.x, "middle column", 0.3);
    const a = math.find(result, "a");
    const lastC = math.all(result, "c").at(-1);
    Expect.near(a.x + a.width, lastC.x + lastC.width, "left column flush right", 0.5);
    Expect.near(math.find(result, "b").x, math.find(result, "d").x, "right column flush left", 0.3);
    assert.ok(result.text.normalize("NFKC").includes("(1)") && result.text.normalize("NFKC").includes("(2)"));
});

suite.test(["eqnarray*", "nonumber"], "leave numbers out", (runner) => {
    const starred = math.clean(runner, "\\begin{eqnarray*}a&=&b\\\\c&=&d\\end{eqnarray*}");
    assert.equal(starred.text.normalize("NFKC"), "a=bc=d");
    const one = math.clean(runner, "\\begin{eqnarray}a&=&b\\nonumber\\\\c&=&d\\end{eqnarray}");
    assert.equal(one.text.normalize("NFKC"), "a=bc=d(1)");
    const next = math.clean(runner, "\\begin{eqnarray}a\\end{eqnarray}\\begin{equation}b\\end{equation}");
    assert.equal(next.text.normalize("NFKC"), "a(1)b(2)");
});

suite.test(["eqnarray", "jot"], "take extra space after a line break", (runner) => {
    const height = (breaker) => {
        const result = math.clean(runner, "\\begin{eqnarray*}a" + breaker + " b\\end{eqnarray*}");
        return math.find(result, "b").y - math.find(result, "a").y;
    };
    Expect.near(height("\\\\[20pt]") - height("\\\\"), 20 * 96 / 72.27, "optional length", 0.5);
    Expect.near(height("\\\\*"), height("\\\\"), "starred break", 0.1);
});

suite.test("eqnarray", "reports too many columns", (runner) => {
    const result = math.render(runner, "\\begin{eqnarray}a&b&c&d\\end{eqnarray}");
    assert.ok(result.warnings.some((warning) => warning.includes("Too many columns")),
        JSON.stringify(result.warnings));
});

suite.test("lefteqn", "takes no width", (runner) => {
    const result = math.clean(runner,
        "\\begin{eqnarray*}\\lefteqn{aaaaaaaa}\\\\ b&=&c\\end{eqnarray*}");
    assert.ok(math.find(result, "b").x < math.find(result, "a").x + 30);
    const equals = math.find(result, "=");
    assert.ok(equals.x < math.all(result, "a").at(-1).x, "the long line does not push the columns");
});

suite.test(["cases", "matrix", "pmatrix", "bordermatrix", "displaylines"], "are kernel commands", (runner) => {
    const cases = math.clean(runner, "\\[\\cases{1&one\\cr 2&two}\\]");
    assert.ok(math.find(cases, "1").y < math.find(cases, "2").y);
    assert.equal(cases.glyphs[0].text, "{");
    const matrix = math.clean(runner, "\\[\\pmatrix{1&2\\cr 3&4}\\]");
    Expect.near(math.find(matrix, "1").x, math.find(matrix, "3").x, "column", 0.3);
    assert.equal(math.clean(runner, "\\[\\matrix{1&2}\\]").text, "12");
    const border = math.clean(runner, "\\[\\bordermatrix{&7\\cr 5&1\\cr}\\]");
    assert.ok(math.find(border, "7").y < math.find(border, "1").y);
    const lines = math.clean(runner, "\\[\\displaylines{1\\cr 2}\\]");
    assert.ok(math.find(lines, "1").y < math.find(lines, "2").y);
});

suite.test(["'", "active@math@prime"], "raise primes in math only", (runner) => {
    const result = math.clean(runner, "$f'^{2}$");
    assert.ok(math.find(result, "2").y < math.find(result, "f").y);
    assert.equal(math.clean(runner, "f'").text, "f\u2019");
});

suite.test("_", "is a subscript in math and an underscore with a backslash", (runner) => {
    assert.equal(math.clean(runner, "$a\\_b$").text.normalize("NFKC"), "a_b");
});
