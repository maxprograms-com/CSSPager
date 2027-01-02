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

class MathDeclarations {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "") {
        return this.tex.formula(runner, body, [], preamble);
    }

    clean(runner, body, preamble = "") {
        const result = this.render(runner, body, preamble);
        this.tex.clean(result, preamble + body);
        return result;
    }

    raw(result) {
        return result.glyphs.map((glyph) => glyph.text).join("").replace(/\s/g, "");
    }

    fails(runner, message, body, preamble = "") {
        const result = this.render(runner, body, preamble);
        assert.ok(result.warnings.some((warning) => warning.includes(message)),
            preamble + body + ": " + JSON.stringify(result.warnings));
    }

    // The space left of the middle atom of 1 X 2, in mu.
    space(runner, command, preamble) {
        const result = this.clean(runner, "$1" + command + " 2$", preamble);
        const [one, symbol] = result.glyphs;
        return (symbol.x - one.x - one.width) * 18 / one.size;
    }
}

const suite = new SpecSuite("tex-ltfssdcl");
const math = new MathDeclarations();

suite.test("DeclareMathSymbol", "names a slot of a symbol font with a class", (runner) => {
    for (const [type, mu] of [["\\mathord", 0], ["\\mathbin", 4], ["\\mathrel", 5], ["\\mathopen", 0],
        ["\\mathclose", 0], ["\\mathpunct", 0], ["\\mathop", 3], ["0", 0], ["2", 4], ["3", 5]]) {
        const preamble = "\\DeclareMathSymbol{\\mysim}{" + type + "}{symbols}{\"18}\n";
        assert.equal(math.clean(runner, "$\\mysim$", preamble).text, "\u223c", type);
        Expect.near(math.space(runner, "\\mysim", preamble), mu, type, 0.5);
    }
});

suite.test("DeclareMathSymbol", "gives a typed character a new meaning", (runner) => {
    const preamble = "\\DeclareMathSymbol{@}{\\mathbin}{symbols}{\"02}\n";
    assert.equal(math.clean(runner, "$a@b$", preamble).text, "a\u00d7b");
});

suite.test("DeclareMathSymbol", "redeclares a symbol but no other command", (runner) => {
    const again = "\\DeclareMathSymbol{\\sim}{\\mathrel}{symbols}{\"02}\n";
    assert.equal(math.clean(runner, "$\\sim$", again).text, "\u00d7");
    math.fails(runner, "already defined", "x", "\\DeclareMathSymbol{\\par}{\\mathrel}{symbols}{\"02}\n");
    math.fails(runner, "is not defined", "x", "\\DeclareMathSymbol{\\mysim}{\\mathrel}{nofont}{\"18}\n");
});

suite.test("DeclareMathDelimiter", "declares a delimiter that grows", (runner) => {
    const preamble = "\\DeclareMathDelimiter{\\myangle}{\\mathopen}{symbols}{\"68}{largesymbols}{\"0A}\n";
    assert.equal(math.clean(runner, "$\\myangle$", preamble).text, "\u27e8");
    assert.equal(math.clean(runner, "$\\left\\myangle x\\right.$", preamble).glyphs[0].text, "\u27e8");
    math.fails(runner, "is not defined", "x",
        "\\DeclareMathDelimiter{\\myangle}{\\mathopen}{symbols}{\"68}{nofont}{\"0A}\n");
});

suite.test("DeclareMathAccent", "declares an accent", (runner) => {
    const preamble = "\\DeclareMathAccent{\\myhat}{\\mathalpha}{operators}{\"5E}\n";
    const declared = math.clean(runner, "$\\myhat{o}$", preamble);
    const standard = math.clean(runner, "$\\hat{o}$");
    assert.deepEqual(declared.glyphs.map((glyph) => [glyph.text, glyph.x, glyph.y]),
        standard.glyphs.map((glyph) => [glyph.text, glyph.x, glyph.y]));
    math.fails(runner, "already defined", "x", "\\DeclareMathAccent{\\par}{\\mathalpha}{operators}{\"5E}\n");
});

suite.test("DeclareMathRadical", "declares a radical", (runner) => {
    const preamble = "\\DeclareMathRadical{\\myroot}{symbols}{\"70}{largesymbols}{\"70}\n";
    assert.equal(math.clean(runner, "$\\myroot{x}$", preamble).glyphs[0].text, "\u221a");
    math.fails(runner, "already defined", "x",
        "\\DeclareMathRadical{\\par}{symbols}{\"70}{largesymbols}{\"70}\n");
});

suite.test("DeclareSymbolFont", "makes a symbol font that symbols can use", (runner) => {
    const preamble = "\\DeclareSymbolFont{extra}{OMS}{cmsy}{m}{n}\n"
        + "\\DeclareMathSymbol{\\mytimes}{\\mathbin}{extra}{\"02}\n";
    assert.equal(math.clean(runner, "$\\mytimes$", preamble).text, "\u00d7");
    math.fails(runner, "unknown", "x", "\\DeclareSymbolFont{extra}{ZZ9}{cmsy}{m}{n}\n");
});

suite.test("DeclareMathAlphabet", "makes a math alphabet command", (runner) => {
    const preamble = "\\DeclareMathAlphabet{\\mybold}{OT1}{cmr}{bx}{n}\n";
    assert.equal(math.raw(math.clean(runner, "$\\mybold{a}a$", preamble)), "\ud835\udc1a\ud835\udc4e");
    const italic = "\\DeclareMathAlphabet{\\mybi}{OT1}{cmr}{bx}{it}\n";
    assert.equal(math.raw(math.clean(runner, "$\\mybi{a}$", italic)), "\ud835\udc82");
    math.fails(runner, "allowed only in math mode", "\\mybold{a}", preamble);
    math.fails(runner, "already defined", "x", "\\DeclareMathAlphabet{\\par}{OT1}{cmr}{bx}{n}\n");
    math.fails(runner, "unknown", "x", "\\DeclareMathAlphabet{\\mybold}{ZZ9}{cmr}{bx}{n}\n");
});

suite.test("DeclareSymbolFontAlphabet", "makes an alphabet from a symbol font", (runner) => {
    const preamble = "\\DeclareSymbolFontAlphabet{\\myupright}{operators}\n";
    assert.equal(math.raw(math.clean(runner, "$\\myupright{a}$", preamble)), "a");
    math.fails(runner, "Unknown symbol font", "x", "\\DeclareSymbolFontAlphabet{\\myupright}{nofont}\n");
    math.fails(runner, "allowed only in math mode", "\\myupright{a}", preamble);
});

suite.test(["mathrm", "mathbf", "mathcal"], "are allowed only in math mode", (runner) => {
    for (const name of ["mathrm", "mathbf", "mathsf", "mathit", "mathtt", "mathcal", "mathnormal"]) {
        math.fails(runner, "allowed only in math mode", "\\" + name + "{a}");
    }
});

suite.test(["DeclareMathVersion", "SetSymbolFont", "SetMathAlphabet", "mathversion"],
    "change fonts by math version", (runner) => {
        const preamble = "\\DeclareMathAlphabet{\\myalpha}{OT1}{cmr}{m}{n}\n\\DeclareMathVersion{heavy}\n"
            + "\\SetMathAlphabet\\myalpha{heavy}{OT1}{cmr}{bx}{n}\n"
            + "\\SetSymbolFont{letters}{heavy}{OML}{cmm}{b}{it}\n";
        const result = math.clean(runner,
            "$a\\myalpha{a}$ \\mathversion{heavy}$a\\myalpha{a}$ \\mathversion{normal}$a$", preamble);
        assert.equal(math.raw(result), "\ud835\udc4ea\ud835\udc82\ud835\udc1a\ud835\udc4e");
    });

suite.test(["SetSymbolFont", "SetMathAlphabet"], "report unknown names", (runner) => {
    math.fails(runner, "not", "x", "\\SetSymbolFont{letters}{noversion}{OML}{cmm}{b}{it}\n");
    math.fails(runner, "not", "x", "\\SetSymbolFont{nofont}{bold}{OML}{cmm}{b}{it}\n");
    math.fails(runner, "not", "x", "\\SetMathAlphabet\\mathsf{noversion}{OT1}{cmss}{bx}{n}\n");
});

suite.test(["DeclareMathSymbol", "DeclareMathAlphabet", "DeclareSymbolFont"], "work in the preamble only",
    (runner) => {
        for (const body of ["\\DeclareMathSymbol{\\mysim}{\\mathrel}{symbols}{\"18}",
            "\\DeclareMathAlphabet{\\mybold}{OT1}{cmr}{bx}{n}", "\\DeclareSymbolFont{extra}{OMS}{cmsy}{m}{n}"]) {
            math.fails(runner, "preamble", body);
        }
    });
