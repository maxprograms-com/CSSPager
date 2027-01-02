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
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Expect } from "../support/Expect.mjs";
import { FontCoverage } from "../support/FontCoverage.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { TexRender } from "../support/TexRender.mjs";

const suite = new SpecSuite("tex-unicode-math");
const tex = new TexRender();

const FONT = fileURLToPath(new URL("../../manual/fonts/NotoSansMath-Regular.ttf", import.meta.url));
const TABLE = fileURLToPath(new URL("../support/data/unicode-math-table.tex", import.meta.url));
const RADICALS = ["sqrt", "longdivision", "cuberoot", "fourthroot"];
const PLAIN_CLASSES = ["mathord", "mathalpha", "mathbin", "mathrel", "mathpunct", "mathop", "mathopen", "mathclose",
    "mathfence"];

class UnicodeMathCases {
    constructor() {
        this.coverage = new FontCoverage(FONT);
        this.symbols = [];
        for (const line of readFileSync(TABLE, "utf8").split("\n")) {
            const match = /^\\UnicodeMathSymbol\{"([0-9A-F]+)\}\{\\([A-Za-z]+)\s*\}\{\\([a-z]+)\}/.exec(line);
            if (match !== null) {
                this.symbols.push({ code: parseInt(match[1], 16), name: match[2], type: match[3] });
            }
        }
    }

    math(runner, body, options = "", preamble = "") {
        const name = (options === "" ? "" : "[" + options + "]") + "{unicode-math}";
        return tex.formula(runner, "$" + body + "$", [name], preamble);
    }

    raw(result) {
        return result.glyphs.map((glyph) => glyph.text).join("");
    }

    is(runner, body, expected, options = "", preamble = "") {
        const result = this.math(runner, body, options, preamble);
        tex.clean(result, body);
        assert.equal(this.raw(result), expected, body + " with [" + options + "]");
    }

    chunks(list, size) {
        const result = [];
        for (let i = 0; i < list.length; i += size) {
            result.push(list.slice(i, i + size));
        }
        return result;
    }

    letters(base, text, exceptions = {}) {
        let result = "";
        for (const character of text) {
            if (exceptions[character] !== undefined) {
                result += String.fromCodePoint(exceptions[character]);
                continue;
            }
            const first = character >= "a" ? 97 : (character >= "A" ? 65 : 48);
            result += String.fromCodePoint(base + character.codePointAt(0) - first);
        }
        return result;
    }

    gaps(runner, symbol) {
        const glyphs = this.math(runner, "1" + symbol + " 2").glyphs;
        return [glyphs[1].x - (glyphs[0].x + glyphs[0].width), glyphs[2].x - (glyphs[1].x + glyphs[1].width)];
    }
}

const cases = new UnicodeMathCases();

suite.test("unicode-math", "reads the whole symbol table", () => {
    assert.ok(cases.symbols.length > 2400, "symbols in the table: " + cases.symbols.length);
});

const plain = cases.symbols.filter((symbol) => PLAIN_CLASSES.includes(symbol.type) && !RADICALS.includes(symbol.name));
const covered = plain.filter((symbol) => cases.coverage.has(symbol.code));

for (const [index, chunk] of cases.chunks(covered, 80).entries()) {
    suite.test("unicode-math", "prints the symbols of the table, group " + (index + 1), (runner) => {
        const body = chunk.map((symbol) => "\\" + symbol.name + " ").join("1 ");
        const result = cases.math(runner, body, "math-style=literal");
        tex.clean(result, "group " + (index + 1));
        const parts = cases.raw(result).split("1");
        assert.equal(parts.length, chunk.length, "one symbol for each command");
        const wrong = chunk.filter((symbol, at) => {
            const expected = String.fromCodePoint(symbol.code);
            return parts[at] !== expected && parts[at] !== expected.normalize("NFC");
        });
        assert.deepEqual(wrong.map((symbol) => symbol.name), []);
    });
}

suite.test("unicode-math", "defines the symbols that the font has no glyph for", (runner) => {
    const missing = plain.filter((symbol) => !cases.coverage.has(symbol.code));
    for (const chunk of cases.chunks(missing, 80)) {
        const result = cases.math(runner, chunk.map((symbol) => "\\" + symbol.name + " ").join("1 "));
        assert.deepEqual(result.warnings.filter((warning) => warning.includes("Undefined control sequence")), []);
    }
});

const accents = cases.symbols.filter((symbol) => !PLAIN_CLASSES.includes(symbol.type) && !RADICALS.includes(symbol.name)
    && cases.coverage.has(symbol.code));

for (const [index, chunk] of cases.chunks(accents, 20).entries()) {
    suite.test("unicode-math", "places accents and over and under symbols, group " + (index + 1), (runner) => {
        for (const symbol of chunk) {
            const result = cases.math(runner, "\\" + symbol.name + "{x}");
            tex.clean(result, symbol.name);
            assert.ok(cases.raw(result).includes("\u{1d465}"), symbol.name + " keeps the base: " + cases.raw(result));
        }
    });
}

suite.test("math-style", "chooses italic or upright letters", (runner) => {
    const body = "aA\\alpha\\Gamma\\nabla\\partial";
    const styles = [
        ["", "\u{1d44e}\u{1d434}\u{1d6fc}\u0393\u2207\u{1d715}"],
        ["math-style=TeX", "\u{1d44e}\u{1d434}\u{1d6fc}\u0393\u2207\u{1d715}"],
        ["math-style=ISO", "\u{1d44e}\u{1d434}\u{1d6fc}\u{1d6e4}\u2207\u{1d715}"],
        ["math-style=french", "\u{1d44e}A\u03b1\u0393\u2207\u2202"],
        ["math-style=upright", "aA\u03b1\u0393\u2207\u2202"],
        ["math-style=literal", "aA\u{1d6fc}\u{1d6e4}\u2207\u2202"]
    ];
    for (const [options, expected] of styles) {
        cases.is(runner, body, expected, options);
    }
});

suite.test(["normal-style", "nabla", "partial"], "can be set one by one and in the preamble", (runner) => {
    cases.is(runner, "\\Gamma", "\u{1d6e4}", "normal-style=ISO");
    cases.is(runner, "a\\alpha", "a\u03b1", "normal-style=upright");
    cases.is(runner, "\\nabla", "\u{1d6fb}", "nabla=italic");
    cases.is(runner, "\\partial", "\u2202", "partial=upright");
    cases.is(runner, "\\Gamma", "\u{1d6e4}", "", "\\unimathsetup{math-style=ISO}\n");
});

suite.test(["bold-style", "symbf"], "chooses bold upright or bold italic", (runner) => {
    const body = "\\symbf{aA\\alpha\\Gamma}";
    const styles = [
        ["", "\u{1d41a}\u{1d400}\u{1d736}\u{1d6aa}"],
        ["math-style=ISO", "\u{1d482}\u{1d468}\u{1d736}\u{1d71e}"],
        ["math-style=french", "\u{1d41a}\u{1d400}\u{1d6c2}\u{1d6aa}"],
        ["math-style=upright", "\u{1d41a}\u{1d400}\u{1d6c2}\u{1d6aa}"],
        ["bold-style=ISO", "\u{1d482}\u{1d468}\u{1d736}\u{1d71e}"],
        ["bold-style=upright", "\u{1d41a}\u{1d400}\u{1d6c2}\u{1d6aa}"]
    ];
    for (const [options, expected] of styles) {
        cases.is(runner, body, expected, options);
    }
    cases.is(runner, "\\symbf{12\\nabla\\partial}", "\u{1d7cf}\u{1d7d0}\u{1d6c1}\u{1d74f}");
});

suite.test(["sans-style", "symsf"], "chooses upright or italic sans serif", (runner) => {
    cases.is(runner, "\\symsf{aA}", "\u{1d5ba}\u{1d5a0}");
    cases.is(runner, "\\symsf{aA}", "\u{1d622}\u{1d608}", "math-style=ISO");
    cases.is(runner, "\\symsf{aA}", "\u{1d622}\u{1d608}", "sans-style=italic");
    cases.is(runner, "\\symbfsf{aA}", "\u{1d5ee}\u{1d5d4}");
    cases.is(runner, "\\symbfsf{aA}", "\u{1d656}\u{1d63c}", "sans-style=italic");
});

suite.test(["symup", "symit", "symrm"], "switch between upright and italic", (runner) => {
    cases.is(runner, "\\symup{az\\alpha}", "az\u03b1");
    cases.is(runner, "\\symrm{az}", "az");
    cases.is(runner, "\\symit{AZ\\Gamma}", "\u{1d434}\u{1d44d}\u{1d6e4}");
    cases.is(runner, "\\symit{h}", "\u210e");
    cases.is(runner, "\\symup{\\imath\\jmath}", "\u0131\u0237");
});

suite.test(["symbfup", "symbfit", "symsfup", "symsfit", "symbfsfup", "symbfsfit", "symtt"],
    "select one alphabet", (runner) => {
        const alphabets = [["symbfup", 0x1d41a, 0x1d400], ["symbfit", 0x1d482, 0x1d468], ["symsfup", 0x1d5ba, 0x1d5a0],
            ["symsfit", 0x1d622, 0x1d608], ["symbfsfup", 0x1d5ee, 0x1d5d4], ["symbfsfit", 0x1d656, 0x1d63c],
            ["symtt", 0x1d68a, 0x1d670], ["symbffrak", 0x1d586, 0x1d56c], ["symbfscr", 0x1d4ea, 0x1d4d0],
            ["symbfcal", 0x1d4ea, 0x1d4d0]];
        for (const [command, small, capital] of alphabets) {
            cases.is(runner, "\\" + command + "{ahzAZ}", cases.letters(small, "ahz") + cases.letters(capital, "AZ"));
        }
        const numbers = [["symbfup", 0x1d7ce], ["symsfup", 0x1d7e2], ["symbfsfup", 0x1d7ec], ["symtt", 0x1d7f6],
            ["symbb", 0x1d7d8]];
        for (const [command, base] of numbers) {
            cases.is(runner, "\\" + command + "{09}", cases.letters(base, "09"));
        }
    });

suite.test("symbb", "uses the letters that Unicode placed earlier", (runner) => {
    const exceptions = { C: 0x2102, H: 0x210d, N: 0x2115, P: 0x2119, Q: 0x211a, R: 0x211d, Z: 0x2124 };
    cases.is(runner, "\\symbb{ABCHNPQRZ}", cases.letters(0x1d538, "ABCHNPQRZ", exceptions));
    cases.is(runner, "\\symbb{ahz}", cases.letters(0x1d552, "ahz"));
    cases.is(runner, "\\symbb{\\pi\\gamma\\Gamma\\Pi}", "\u213c\u213d\u213e\u213f");
    cases.is(runner, "\\symbbit{Ddeij}", "\u2145\u2146\u2147\u2148\u2149");
});

suite.test(["symscr", "symcal"], "use the letters that Unicode placed earlier", (runner) => {
    const exceptions = { B: 0x212c, E: 0x2130, F: 0x2131, H: 0x210b, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211b,
        e: 0x212f, g: 0x210a, o: 0x2134 };
    for (const command of ["symscr", "symcal"]) {
        cases.is(runner, "\\" + command + "{ABEFHILMR}", cases.letters(0x1d49c, "ABEFHILMR", exceptions));
        cases.is(runner, "\\" + command + "{aego}", cases.letters(0x1d4b6, "aego", exceptions));
    }
});

suite.test("symfrak", "uses the letters that Unicode placed earlier", (runner) => {
    const exceptions = { C: 0x212d, H: 0x210c, I: 0x2111, R: 0x211c, Z: 0x2128 };
    cases.is(runner, "\\symfrak{ACHIRZ}", cases.letters(0x1d504, "ACHIRZ", exceptions));
    cases.is(runner, "\\symfrak{ahz}", cases.letters(0x1d51e, "ahz"));
});

suite.test(["symliteral", "symnormal"], "keep the input or return to the default style", (runner) => {
    cases.is(runner, "\\symliteral{a\\mupalpha}", "a\u03b1");
    cases.is(runner, "\\symup{a\\symnormal{a}}", "a\u{1d44e}");
});

suite.test(["mathbb", "mathcal", "mathfrak"], "are the symbol alphabets", (runner) => {
    const commands = [["mathbb", "\u{1d538}"], ["mathcal", "\u{1d49c}"], ["mathscr", "\u{1d49c}"],
        ["mathfrak", "\u{1d504}"], ["mathbfcal", "\u{1d4d0}"], ["mathbfscr", "\u{1d4d0}"], ["mathbffrak", "\u{1d56c}"],
        ["mathbfup", "\u{1d400}"], ["mathbfit", "\u{1d468}"], ["mathsfup", "\u{1d5a0}"], ["mathsfit", "\u{1d608}"],
        ["mathbfsfup", "\u{1d5d4}"], ["mathbfsfit", "\u{1d63c}"], ["mathbfsf", "\u{1d5d4}"],
        ["mathnormal", "\u{1d434}"]];
    for (const [command, expected] of commands) {
        cases.is(runner, "\\" + command + "{A}", expected);
    }
});

suite.test(["mathrm", "mathit", "mathbf", "mathsf", "mathtt"], "use text fonts unless set to symbols", (runner) => {
    for (const command of ["mathrm", "mathup", "mathit", "mathbf", "mathsf", "mathtt"]) {
        cases.is(runner, "\\" + command + "{x}", "x");
    }
    cases.is(runner, "\\mathbf{x}", "\u{1d431}", "mathbf=sym");
    cases.is(runner, "\\mathit{x}", "\u{1d465}", "mathit=sym");
    cases.is(runner, "\\mathsf{x}", "\u{1d5d1}", "mathsf=sym");
    cases.is(runner, "\\mathtt{x}", "\u{1d6a1}", "mathtt=sym");
    cases.is(runner, "\\mathrm{x}", "x", "mathrm=sym");
    cases.is(runner, "\\mathup{x}", "x", "mathup=sym");
});

suite.test("colon", "is a relation unless literal, and minus and asterisk are math symbols", (runner) => {
    cases.is(runner, ":-*", "\u2236\u2212\u2217");
    cases.is(runner, ":", ":", "colon=literal");
    const [before, after] = cases.gaps(runner, ":");
    Expect.near(before, after, "space on both sides of the ratio", 0.6);
    assert.ok(before > 3, "a relation is spaced: " + before);
    const [left, right] = cases.gaps(runner, "\\mathcolon");
    assert.ok(Math.abs(left) < 1 && right > 1, "punctuation is spaced after only: " + left + " " + right);
});

suite.test("unicode-math", "spaces each symbol by its class", (runner) => {
    const relation = cases.gaps(runner, "\\leftarrow")[0];
    for (const command of ["\\dagger", "\\smblkcircle", "\\pm"]) {
        Expect.near(cases.gaps(runner, command)[0] / relation, 0.8, command + " is a binary operator", 0.08);
    }
    Expect.near(cases.gaps(runner, "\\matheth")[0], 0, "a letter has no space", 0.5);
});

suite.test("slash-delimiter", "chooses the glyph of the slash delimiter", (runner) => {
    cases.is(runner, "\\left/x\\right.", "/\u{1d465}");
    cases.is(runner, "\\left/x\\right.", "\u2044\u{1d465}", "slash-delimiter=frac");
    cases.is(runner, "\\left/x\\right.", "\u2215\u{1d465}", "slash-delimiter=div");
});

suite.test("unicode-math", "gives angle brackets to less and greater as delimiters", (runner) => {
    cases.is(runner, "\\left<x\\right>", "\u27e8\u{1d465}\u27e9");
});

suite.test("unicode-math", "makes paired commands for fences", (runner) => {
    cases.is(runner, "\\lvert x\\rvert", "|\u{1d465}|");
    cases.is(runner, "\\lVert x\\rVert", "\u2016\u{1d465}\u2016");
});

suite.test("active-frac", "sets vulgar fraction characters as fractions", (runner) => {
    const fractions = [["\u2189", "03"], ["\u2152", "110"], ["\u2151", "19"], ["\u215b", "18"], ["\u2150", "17"],
        ["\u2159", "16"], ["\u2155", "15"], ["\u00bc", "14"], ["\u2153", "13"], ["\u215c", "38"], ["\u2156", "25"],
        ["\u00bd", "12"], ["\u2157", "35"], ["\u215d", "58"], ["\u2154", "23"], ["\u00be", "34"], ["\u2158", "45"],
        ["\u215a", "56"], ["\u215e", "78"]];
    for (const [character, digits] of fractions) {
        const result = cases.math(runner, character);
        tex.clean(result, digits);
        const [numerator] = result.glyphs;
        const last = result.glyphs[result.glyphs.length - 1];
        assert.equal(cases.raw(result), digits);
        assert.ok(numerator.y < last.y, "numerator above denominator in " + digits);
    }
});

suite.test("active-frac", "makes the digits small or normal size in display", (runner) => {
    const size = (option) => {
        const result = tex.formula(runner, "\\[\u00bd\\]", ["{amsmath}", "[active-frac=" + option + "]{unicode-math}"]);
        tex.clean(result, option);
        return result.glyphs[0].size;
    };
    assert.ok(size("small") < size("normalsize"), "a small fraction has smaller digits");
});

suite.test("unicode-math", "reads Unicode superscripts", (runner) => {
    const superscripts = "\u2070:0 \u00b9:1 \u00b2:2 \u00b3:3 \u2074:4 \u2075:5 \u2076:6 \u2077:7 \u2078:8 \u2079:9 "
        + "\u207a:+ \u207b:\u2212 \u207c:= \u207d:( \u207e:) \u1d2c:A \u1d2e:B \u1d30:D \u1d31:E \u1d33:G \u1d34:H "
        + "\u1d35:I \u1d36:J \u1d37:K \u1d38:L \u1d39:M \u1d3a:N \u1d3c:O \u1d3e:P \u1d3f:R \u1d40:T \u1d41:U "
        + "\u2c7d:V \u1d42:W \u1d43:a \u1d47:b \u1d9c:c \u1d48:d \u1d49:e \u1da0:f \u1d4d:g \u02b0:h \u2071:i "
        + "\u02b2:j \u1d4f:k \u02e1:l \u1d50:m \u207f:n \u1d52:o \u1d56:p \u02b3:r \u02e2:s \u1d57:t \u1d58:u "
        + "\u1d5b:v \u02b7:w \u02e3:x \u02b8:y \u1dbb:z \u1d5d:\u03b2 \u1d5e:\u03b3 \u1d5f:\u03b4 \u1d60:\u03d5 "
        + "\u1d61:\u03c7 \u1dbf:\u03b8";
    for (const pair of superscripts.split(" ")) {
        const [character, base] = pair.split(":");
        const result = cases.math(runner, "x" + character);
        tex.clean(result, base);
        const [letter, script] = result.glyphs;
        assert.equal(script.text.normalize("NFKC"), base, "superscript " + base);
        assert.ok(script.size < letter.size && script.y < letter.y, base + " is raised and small");
    }
});

suite.test("unicode-math", "reads Unicode subscripts", (runner) => {
    const subscripts = "\u2080:0 \u2081:1 \u2082:2 \u2083:3 \u2084:4 \u2085:5 \u2086:6 \u2087:7 \u2088:8 \u2089:9 "
        + "\u208a:+ \u208b:\u2212 \u208c:= \u208d:( \u208e:) \u2090:a \u2091:e \u2095:h \u1d62:i \u2c7c:j \u2096:k "
        + "\u2097:l \u2098:m \u2099:n \u2092:o \u209a:p \u1d63:r \u209b:s \u209c:t \u1d64:u \u1d65:v \u2093:x "
        + "\u1d66:\u03b2 \u1d67:\u03b3 \u1d68:\u03c1 \u1d69:\u03d5 \u1d6a:\u03c7";
    for (const pair of subscripts.split(" ")) {
        const [character, base] = pair.split(":");
        const result = cases.math(runner, "x" + character);
        tex.clean(result, base);
        const [letter, script] = result.glyphs;
        assert.equal(script.text.normalize("NFKC"), base, "subscript " + base);
        assert.ok(script.size < letter.size && script.y > letter.y, base + " is lowered and small");
    }
});

suite.test("unicode-math", "joins a chain of Unicode scripts into one script", (runner) => {
    for (const body of ["x\u00b9\u00b2\u00b3", "x\u2081\u2082\u2083"]) {
        const result = cases.math(runner, body);
        tex.clean(result, "chain");
        const scripts = result.glyphs.slice(1);
        assert.equal(scripts.map((glyph) => glyph.text).join(""), "123");
        for (const glyph of scripts) {
            Expect.near(glyph.y, scripts[0].y, "one level", 0.1);
            Expect.near(glyph.size, scripts[0].size, "one size", 0.1);
        }
    }
});

suite.test("unicode-math", "maps full width digits and letters to plain ones", (runner) => {
    cases.is(runner, "\uff11\uff21\uff41", "1\u{1d434}\u{1d44e}");
});

suite.test("unicode-math", "joins straight quotes and Unicode primes into one prime glyph", (runner) => {
    const primes = [["'", "\u2032"], ["''", "\u2033"], ["'''", "\u2034"], ["''''", "\u2057"],
        ["'''''", "\u2032\u2032\u2032\u2032\u2032"], ["\u2032", "\u2032"], ["\u2033'", "\u2034"],
        ["'\u2033", "\u2034"], ["\u2034'", "\u2057"], ["`", "\u2035"], ["``", "\u2036"], ["```", "\u2037"],
        ["\u2035`", "\u2036"]];
    for (const [input, expected] of primes) {
        const result = cases.math(runner, "x" + input);
        tex.clean(result, input);
        assert.equal(cases.raw(result), "\u{1d465}" + expected, "x" + input);
        assert.ok(result.glyphs[1].size < result.glyphs[0].size, input + " is a superscript");
    }
});

suite.test("prime", "keeps a following superscript with the primes", (runner) => {
    const result = cases.math(runner, "x'^2");
    tex.clean(result, "prime and power");
    assert.equal(cases.raw(result), "\u{1d465}\u20322");
    Expect.near(result.glyphs[2].size, result.glyphs[1].size, "both in the superscript", 0.1);
});

suite.test(["prime", "dprime", "backprime"], "are symbols that are not raised", (runner) => {
    const commands = [["prime", "\u2032"], ["dprime", "\u2033"], ["trprime", "\u2034"], ["qprime", "\u2057"],
        ["backprime", "\u2035"], ["backdprime", "\u2036"], ["backtrprime", "\u2037"]];
    for (const [command, expected] of commands) {
        const result = cases.math(runner, "x\\" + command);
        tex.clean(result, command);
        assert.equal(result.glyphs[1].text, expected);
        Expect.near(result.glyphs[1].size, result.glyphs[0].size, command + " at full size", 0.1);
    }
});

suite.test("not", "uses the negated symbol of Unicode", (runner) => {
    const negations = [["=", "\u2260"], ["<", "\u226e"], [">", "\u226f"], ["\\gets", "\u219a"], ["\\simeq", "\u2244"],
        ["\\equal", "\u2260"], ["\\le", "\u2270"], ["\\ge", "\u2271"], ["\\greater", "\u226f"], ["\\in", "\u2209"],
        ["\\ni", "\u220c"], ["\\subset", "\u2284"], ["\\equiv", "\u2262"], ["\\sim", "\u2241"],
        ["\\exists", "\u2204"], ["\\mid", "\u2224"]];
    for (const [symbol, expected] of negations) {
        cases.is(runner, "\\not" + symbol, expected);
    }
});

suite.test("not", "overlays a slash when there is no negated symbol", (runner) => {
    const result = cases.math(runner, "\\not\\otimes");
    tex.clean(result, "overlay");
    assert.ok(result.text.includes("\u2297") && cases.raw(result).includes("\u0338"), cases.raw(result));
});

suite.test(["NewNegationCommand", "RenewNegationCommand"], "set what a negation gives", (runner) => {
    cases.is(runner, "\\not\\otimes", "\u{1d44d}", "", "\\NewNegationCommand{\\otimes}{Z}\n");
    cases.is(runner, "\\not=", "\u{1d44d}", "", "\\RenewNegationCommand{=}{Z}\n");
});

suite.test("unicode-math", "defines other names for symbols", (runner) => {
    const names = [["to", "\u2192"], ["le", "\u2264"], ["ge", "\u2265"], ["neq", "\u2260"], ["ne", "\u2260"],
        ["triangle", "\u25b3"], ["bigcirc", "\u25ef"], ["circ", "\u2218"], ["bullet", "\u2022"], ["diamond", "\u22c4"],
        ["emptyset", "\u2205"], ["hbar", "\u210f"], ["land", "\u2227"], ["lor", "\u2228"], ["owns", "\u220b"],
        ["gets", "\u2190"], ["lnot", "\u00ac"], ["backepsilon", "\u03f6"], ["eth", "\u00f0"], ["digamma", "\u03dd"],
        ["Digamma", "\u03dc"], ["|", "\u2016"], ["mathellipsis", "\u2026"], ["cdots", "\u22ef"], ["slash", "/"],
        ["smallint", "\u222b"]];
    for (const [name, expected] of names) {
        cases.is(runner, "\\" + name, expected);
    }
});

suite.test("unicode-math", "defines the names that HTML froze", (runner) => {
    for (const [name, other] of [["dbkarow", "dbkarrow"], ["drbkarow", "drbkarrow"], ["hksearow", "hksearrow"],
        ["hkswarow", "hkswarrow"]]) {
        const first = cases.math(runner, "\\" + name);
        tex.clean(first, name);
        assert.equal(cases.raw(first), cases.raw(cases.math(runner, "\\" + other)), name);
    }
});

suite.test("unicode-math", "names the Greek letters as italic or upright", (runner) => {
    const small = ["alpha", "beta", "gamma", "delta", "varepsilon", "zeta", "eta", "theta", "iota", "kappa", "lambda",
        "mu", "nu", "xi", "omicron", "pi", "rho", "varsigma", "sigma", "tau", "upsilon", "varphi", "chi", "psi", "omega"];
    const capital = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta", "Iota", "Kappa", "Lambda",
        "Mu", "Nu", "Xi", "Omicron", "Pi", "Rho", "varTheta", "Sigma", "Tau", "Upsilon", "Phi", "Chi", "Psi", "Omega"];
    const italic = small.map((name, at) => String.fromCodePoint(0x1d6fc + at)).join("");
    const upright = small.map((name, at) => String.fromCodePoint(0x3b1 + at)).join("");
    cases.is(runner, small.map((name) => "\\" + name + " ").join(""), italic);
    cases.is(runner, small.map((name) => "\\up" + name + " ").join(""), upright);
    cases.is(runner, small.map((name) => "\\it" + name + " ").join(""), italic);
    const capitals = capital.map((name, at) => String.fromCodePoint(at === 17 ? 0x3f4 : 0x391 + at)).join("");
    cases.is(runner, capital.map((name) => "\\" + name + " ").join(""), capitals);
    cases.is(runner, "\\itGamma\\upGamma", "\u{1d6e4}\u0393");
    cases.is(runner, "\\epsilon\\vartheta\\varkappa\\phi\\varrho\\varpi",
        "\u{1d716}\u{1d717}\u{1d718}\u{1d719}\u{1d71a}\u{1d71b}");
});

suite.test(["arrowvert", "Arrowvert", "bracevert"], "are not supported characters", (runner) => {
    for (const command of ["arrowvert", "Arrowvert", "bracevert"]) {
        assert.notDeepEqual(cases.math(runner, "\\" + command).warnings, [], command);
    }
});

suite.test("setoperatorfont", "changes the alphabet of operator names", (runner) => {
    cases.is(runner, "\\sin", "sin");
    cases.is(runner, "\\sin", "\u{1d42c}\u{1d422}\u{1d427}", "", "\\setoperatorfont{\\symbf}\n");
});

suite.test(["addnolimits", "removenolimits"], "choose where the limits of an operator go", (runner) => {
    const beside = (command, preamble) => {
        const result = tex.formula(runner, "\\[\\" + command + "_{a}^{b}\\]", ["{unicode-math}"], preamble);
        tex.clean(result, command);
        const [sign, ...limits] = result.glyphs;
        return limits.every((limit) => limit.x > sign.x + sign.width * 0.5);
    };
    assert.equal(beside("sum", ""), false, "sum limits above and below");
    assert.equal(beside("int", ""), true, "integral limits at the side");
    assert.equal(beside("sum", "\\addnolimits{\\sum}\n"), true, "added to the list");
    assert.equal(beside("int", "\\removenolimits{\\int}\n"), false, "removed from the list");
});

suite.test(["setmathfont", "setmathfontface"], "load a font from a file", (runner) => {
    const files = { "NotoSansMath-Regular.ttf": readFileSync(FONT) };
    const main = tex.formula(runner, "$x\\symbb{R}$", ["{unicode-math}"], "\\setmathfont{NotoSansMath-Regular.ttf}\n",
        files);
    tex.clean(main, "setmathfont");
    assert.equal(cases.raw(main), "\u{1d465}\u211d");
    const ranged = tex.formula(runner, "$x\\symbb{R}$", ["{unicode-math}"], "\\setmathfont{NotoSansMath-Regular.ttf}\n"
        + "\\setmathfont[range={\\symbb,\\mathrel}]{NotoSansMath-Regular.ttf}\n", files);
    tex.clean(ranged, "setmathfont with a range");
    assert.equal(cases.raw(ranged), "\u{1d465}\u211d");
    const face = tex.formula(runner, "$\\mathfoo{ab}$", ["{unicode-math}"],
        "\\setmathfontface\\mathfoo{NotoSansMath-Regular.ttf}\n", files);
    tex.clean(face, "setmathfontface");
    assert.equal(cases.raw(face), "ab");
});

suite.test(["sqrt", "cuberoot", "fourthroot", "longdivision"], "are radicals", (runner) => {
    const roots = [["sqrt", "\u221a"], ["cuberoot", "\u221b"], ["fourthroot", "\u221c"], ["longdivision", "\u27cc"]];
    for (const [command, sign] of roots) {
        const result = cases.math(runner, "\\" + command + "{x}");
        tex.clean(result, command);
        assert.equal(cases.raw(result), sign + "\u{1d465}", command);
    }
});
