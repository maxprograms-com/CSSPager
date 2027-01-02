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
import { AmsSymbols } from "../support/AmsSymbols.mjs";
import { Expect } from "../support/Expect.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { TexRender } from "../support/TexRender.mjs";

const ORDINARY = AmsSymbols.table(`
aleph:2135 imath:131,1d6a4 jmath:237,1d6a5 ell:2113 wp:2118 Re:211c Im:2111 partial:2202,1d715 infty:221e
prime:2032 emptyset:2205 nabla:2207 top:22a4 bot:22a5 triangle:25b3 forall:2200 exists:2203 neg:ac lnot:ac
flat:266d natural:266e sharp:266f clubsuit:2663 diamondsuit:2662,2666 heartsuit:2661,2665 spadesuit:2660
`);

const GREEK = AmsSymbols.table(`
alpha:1d6fc,3b1 beta:1d6fd,3b2 gamma:1d6fe,3b3 delta:1d6ff,3b4 epsilon:1d716,3f5 zeta:1d701,3b6
eta:1d702,3b7 theta:1d703,3b8 iota:1d704,3b9 kappa:1d705,3ba lambda:1d706,3bb mu:1d707,3bc nu:1d708,3bd
xi:1d709,3be pi:1d70b,3c0 rho:1d70c,3c1 sigma:1d70e,3c3 tau:1d70f,3c4 upsilon:1d710,3c5 phi:1d719,3d5
chi:1d712,3c7 psi:1d713,3c8 omega:1d714,3c9 varepsilon:1d700,3b5 vartheta:1d717,3d1 varpi:1d71b,3d6
varrho:1d71a,3f1 varsigma:1d70d,3c2 varphi:1d711,3c6 Gamma:393 Delta:394 Theta:398 Lambda:39b Xi:39e
Pi:3a0 Sigma:3a3 Upsilon:3a5 Phi:3a6 Psi:3a8 Omega:3a9
`);

const LARGE = AmsSymbols.table(`
coprod:2210 bigvee:22c1 bigwedge:22c0 biguplus:2a04 bigcap:22c2 bigcup:22c3 int:222b intop:222b prod:220f
sum:2211 bigotimes:2a02 bigoplus:2a01 bigodot:2a00 oint:222e ointop:222e bigsqcup:2a06 smallint:222b
`);

const BINARY = AmsSymbols.table(`
triangleleft:25c3,25c1,22b2 triangleright:25b9,25b7,22b3 bigtriangleup:25b3 bigtriangledown:25bd wedge:2227
land:2227 vee:2228 lor:2228 cap:2229 cup:222a ddagger:2021 dagger:2020 sqcap:2293 sqcup:2294 uplus:228e
amalg:2a3f diamond:22c4,25c7 bullet:2219,2022 wr:2240 div:f7 odot:2299 oslash:2298 otimes:2297 ominus:2296
oplus:2295 mp:2213 pm:b1 circ:2218 bigcirc:25ef,25cb setminus:2216,29f5,5c cdot:22c5 ast:2217 times:d7
star:22c6
`);

const RELATIONS = AmsSymbols.table(`
propto:221d sqsubseteq:2291 sqsupseteq:2292 parallel:2225 mid:2223,7c dashv:22a3 vdash:22a2 nearrow:2197
searrow:2198 nwarrow:2196 swarrow:2199 Leftrightarrow:21d4 Leftarrow:21d0 Rightarrow:21d2 leq:2264 le:2264
geq:2265 ge:2265 succ:227b prec:227a approx:2248 succeq:2ab0 preceq:2aaf supset:2283 subset:2282
supseteq:2287 subseteq:2286 in:2208 ni:220b owns:220b gg:226b ll:226a leftrightarrow:2194 leftarrow:2190
gets:2190 rightarrow:2192 to:2192 sim:223c simeq:2243 perp:22a5,27c2 equiv:2261 asymp:224d smile:2323
frown:2322 leftharpoonup:21bc leftharpoondown:21bd rightharpoonup:21c0 rightharpoondown:21c1
`);

const DELIMITERS = AmsSymbols.table(`
lmoustache:23b0 rmoustache:23b1 lgroup:27ee rgroup:27ef arrowvert:23d0,2502,7c,2223 Arrowvert:2016,2225
bracevert:23aa,7c Vert:2016,2225 vert:7c,2223 uparrow:2191 downarrow:2193 updownarrow:2195 Uparrow:21d1
Downarrow:21d3 Updownarrow:21d5 backslash:5c,29f5,2216 rangle:27e9 langle:27e8 rbrace:7d lbrace:7b
rceil:2309 lceil:2308 rfloor:230b lfloor:230a
`);

const COMPOSITE = [["neq", ["\u2260", "=\u0338", "\u0338="]], ["ne", ["\u2260", "=\u0338", "\u0338="]],
    ["notin", ["\u2209", "\u2208\u0338", "\u2208/", "/\u2208"]], ["mapsto", ["\u21a6"]],
    ["hookrightarrow", ["\u21aa"]], ["hookleftarrow", ["\u21a9"]], ["bowtie", ["\u22c8"]],
    ["models", ["\u22a8", "\u22a7", "|=", "\u2223="]], ["Longrightarrow", ["\u27f9", "=\u21d2"]],
    ["longrightarrow", ["\u27f6"]], ["longleftarrow", ["\u27f5"]], ["Longleftarrow", ["\u27f8", "\u21d0="]],
    ["longmapsto", ["\u27fc"]], ["longleftrightarrow", ["\u27f7"]], ["Longleftrightarrow", ["\u27fa"]],
    ["iff", ["\u27fa"]], ["cong", ["\u2245", "\u223c=", "=\u223c"]], ["doteq", ["\u2250", ".=", "=."]],
    ["rightleftharpoons", ["\u21cc"]]];

const ACCENTS = [["acute", "\u0301\u00b4\u02ca"], ["grave", "\u0300`\u02cb"], ["ddot", "\u0308\u00a8"],
    ["tilde", "\u0303\u02dc~"], ["bar", "\u0304\u00af\u02c9"], ["breve", "\u0306\u02d8"],
    ["check", "\u030c\u02c7"], ["hat", "\u0302\u02c6^"], ["vec", "\u20d7\u2192"], ["dot", "\u0307\u02d9"],
    ["widetilde", "\u0303\u02dc~"], ["widehat", "\u0302\u02c6^"]];

const FUNCTIONS = ["log", "lg", "ln", "sin", "arcsin", "sinh", "cos", "arccos", "cosh", "tan", "arctan", "tanh",
    "cot", "coth", "sec", "csc", "arg", "ker", "dim", "hom", "exp", "deg", "lim", "max", "min", "sup", "inf",
    "det", "Pr", "gcd"];

const LIMITS = ["lim", "limsup", "liminf", "max", "min", "sup", "inf", "det", "Pr", "gcd"];

class Plain {
    constructor() {
        this.tex = new TexRender();
    }

    math(runner, body) {
        return this.tex.render(runner, "$" + body + "$\n\\bye");
    }

    display(runner, body) {
        return this.tex.render(runner, "$$" + body + "$$\n\\bye");
    }

    table(runner, symbols) {
        for (const [name, accepted] of symbols) {
            const result = this.math(runner, "\\" + name);
            this.tex.clean(result, name);
            const raw = result.glyphs.map((glyph) => glyph.text).join("");
            assert.ok(AmsSymbols.accepts(accepted, raw) || AmsSymbols.accepts(accepted, result.text),
                "\\" + name + " gives " + JSON.stringify(raw));
        }
    }

    // Space before and after the middle glyph of a three glyph formula, in math units.
    spaces(runner, body) {
        const result = this.math(runner, body);
        this.tex.clean(result, body);
        const [left, middle, right] = result.glyphs;
        const unit = left.size / 18;
        return [(middle.x - left.x - left.width) / unit, (right.x - middle.x - middle.width) / unit];
    }

    between(runner, command) {
        const result = this.math(runner, "1" + command + " 2");
        this.tex.clean(result, command);
        const [left, right] = result.glyphs;
        return (right.x - left.x - left.width) / left.size;
    }

    find(result, text) {
        const found = result.glyphs.find((glyph) => glyph.text.normalize("NFKC") === text);
        assert.ok(found, "a glyph for " + text + " in " + result.text);
        return found;
    }
}

const suite = new SpecSuite("tex-plain");
const plain = new Plain();

suite.test("mathchardef", "gives the ordinary symbols", (runner) => {
    plain.table(runner, ORDINARY);
});

suite.test("mathchardef", "gives italic lowercase and upright uppercase Greek", (runner) => {
    plain.table(runner, GREEK);
});

suite.test("mathchardef", "gives the large operators", (runner) => {
    plain.table(runner, LARGE);
});

suite.test("mathchardef", "gives the binary operators", (runner) => {
    plain.table(runner, BINARY);
});

suite.test("mathchardef", "gives the relations", (runner) => {
    plain.table(runner, RELATIONS);
});

suite.test("delimiter", "gives the named delimiters", (runner) => {
    plain.table(runner, DELIMITERS);
});

suite.test(["neq", "notin", "cong", "models"], "are built from other symbols", (runner) => {
    for (const [name, accepted] of COMPOSITE) {
        const result = plain.math(runner, "\\" + name);
        plain.tex.clean(result, name);
        const raw = result.glyphs.map((glyph) => glyph.text).join("");
        assert.ok(accepted.includes(raw), "\\" + name + " gives " + JSON.stringify(raw));
    }
});

suite.test(["lq", "lbrack", "rbrack", "Vert"], "have their short names", (runner) => {
    assert.equal(plain.math(runner, "\\lbrack x\\rbrack").text, "[x]");
    assert.equal(plain.math(runner, "\\{x\\}").text, "{x}");
    assert.ok(["\u2016x", "\u2225x"].includes(plain.math(runner, "\\|x").text));
    for (const name of ["#", "$", "%", "&"]) {
        const result = plain.math(runner, "\\" + name);
        plain.tex.clean(result, name);
        assert.equal(result.text, name);
    }
});

suite.test("mathcode", "maps characters to math symbols", (runner) => {
    const expected = [["*", "\u2217"], ["-", "\u2212"], ["+", "+"], ["/", "/"], ["|", "|"], ["!", "!"]];
    for (const [input, output] of expected) {
        assert.equal(plain.math(runner, input).glyphs[0].text, output, input);
    }
});

suite.test("mathcode", "maps the control characters of the caret notation", (runner) => {
    const codes = [["@", "\u22c5"], ["A", "\u2193"], ["D", "\u2227"], ["E", "\u00ac"], ["F", "\u2208"],
        ["K", "\u2191"], ["N", "\u221e"], ["T", "\u2200"], ["U", "\u2203"], ["X", "\u2190"], ["Y", "\u2192"]];
    for (const [letter, expected] of codes) {
        const result = plain.math(runner, "x^^" + letter);
        plain.tex.clean(result, "^^" + letter);
        assert.ok(result.text.includes(expected) || letter === "A" || letter === "K",
            "^^" + letter + " gives " + JSON.stringify(result.text));
    }
});

suite.test("mathcode", "gives each character the spacing of its class", (runner) => {
    const classes = [["1+2", 4, 4], ["1-2", 4, 4], ["1*2", 4, 4], ["1=2", 5, 5], ["1<2", 5, 5], ["1>2", 5, 5],
        ["1:2", 5, 5], ["1,2", 0, 3], ["1;2", 0, 3], ["1.2", 0, 0], ["1/2", 0, 0], ["1|2", 0, 0], ["1!2", 0, 0],
        ["1?2", 0, 0]];
    for (const [body, before, after] of classes) {
        const [left, right] = plain.spaces(runner, body);
        Expect.near(left, before, body + " before", 0.4);
        Expect.near(right, after, body + " after", 0.4);
    }
});

suite.test("mathcode", "makes a sign ordinary where it has no left operand", (runner) => {
    const [before, after] = plain.spaces(runner, "1=-2").slice(0, 2);
    Expect.near(before, 5, "before the relation", 0.4);
    Expect.near(after, 5, "after the relation", 0.4);
    const result = plain.math(runner, "-12");
    Expect.near(result.glyphs[1].x, result.glyphs[0].x + result.glyphs[0].width, "leading minus", 0.2);
});

suite.test("mathcode", "drops medium and thick space in scripts", (runner) => {
    const result = plain.math(runner, "x^{1+2=3}");
    plain.tex.clean(result, "script");
    const glyphs = result.glyphs.slice(1);
    for (let at = 1; at < glyphs.length; at++) {
        Expect.near(glyphs[at].x, glyphs[at - 1].x + glyphs[at - 1].width, "glyph " + at, 0.2);
    }
});

suite.test(["colon", "ldotp", "cdotp"], "are punctuation", (runner) => {
    for (const command of ["\\colon", "\\ldotp", "\\cdotp"]) {
        const [before, after] = plain.spaces(runner, "1" + command + " 2");
        Expect.near(before, 0, command + " before", 0.4);
        Expect.near(after, 3, command + " after", 0.4);
    }
});

suite.test(["quad", "qquad", "enspace", "thinspace", "negthinspace", "enskip"], "add space in ems", (runner) => {
    const spaces = [["\\quad", 1], ["\\qquad", 2], ["\\enspace", 0.5], ["\\enskip", 0.5],
        ["\\thinspace", 0.16667], ["\\negthinspace", -0.16667], ["\\,", 3 / 18], ["\\>", 4 / 18],
        ["\\;", 5 / 18], ["\\!", -3 / 18]];
    for (const [command, ems] of spaces) {
        Expect.near(plain.between(runner, command), ems, command, 0.02);
    }
});

suite.test("prime", "comes from apostrophes as a superscript", (runner) => {
    const one = plain.math(runner, "f'");
    plain.tex.clean(one, "one");
    assert.equal(one.glyphs.length, 2);
    assert.ok(one.glyphs[1].y < one.glyphs[0].y || one.glyphs[1].size === one.glyphs[0].size);
    assert.ok(["f\u2032\u2032", "f\u2033"].includes(plain.math(runner, "f''").glyphs.map((g) => g.text).join("")
        .replace("\ud835\udc53", "f")), "two primes");
    const raised = plain.math(runner, "f'^2");
    plain.tex.clean(raised, "prime with exponent");
    assert.ok(plain.find(raised, "2").y < raised.glyphs[0].y, "the exponent joins the superscript");
});

suite.test(["sp", "sb"], "make superscripts and subscripts", (runner) => {
    const result = plain.math(runner, "x\\sp 1\\sb 2");
    plain.tex.clean(result, "sp sb");
    assert.ok(plain.find(result, "1").y < plain.find(result, "2").y);
});

suite.test(["acute", "grave", "ddot", "tilde", "bar", "breve", "check", "hat", "vec", "dot"],
    "put an accent over their argument", (runner) => {
        for (const [name, marks] of ACCENTS) {
            const result = plain.math(runner, "\\" + name + " x");
            plain.tex.clean(result, name);
            const [base, accent] = [plain.find(result, "x"), result.glyphs.find((g) => [...marks].includes(g.text))];
            assert.ok(accent, name + " gives " + JSON.stringify(result.text));
            assert.ok(accent.x < base.x + base.width + 1, name + " is over the letter");
        }
    });

suite.test(["hat", "widehat"], "widen only the wide accent", (runner) => {
    const fixed = plain.math(runner, "\\hat{xyz}").glyphs.find((g) => "\u0302\u02c6^".includes(g.text));
    const wide = plain.math(runner, "\\widehat{xyz}").glyphs.find((g) => "\u0302\u02c6^".includes(g.text));
    assert.ok(fixed && wide);
    assert.ok(wide.width > fixed.width || wide.size > fixed.size, "widehat is wider");
});

suite.test("log", "writes the function names upright", (runner) => {
    for (const name of FUNCTIONS) {
        const result = plain.math(runner, "\\" + name);
        plain.tex.clean(result, name);
        assert.equal(result.glyphs.map((glyph) => glyph.text).join(""), name);
    }
    assert.equal(plain.math(runner, "\\limsup").text, "limsup");
    assert.equal(plain.math(runner, "\\liminf").text, "liminf");
});

suite.test("lim", "takes limits below in display style where the definition has no nolimits", (runner) => {
    for (const name of LIMITS) {
        const result = plain.display(runner, "\\" + name + "_{0}");
        plain.tex.clean(result, name);
        const sub = plain.find(result, "0");
        const first = result.glyphs[0];
        const last = result.glyphs.filter((glyph) => glyph !== sub).at(-1);
        assert.ok(sub.x < last.x + last.width - 1 && sub.x >= first.x - 1, name + " limit is below the word");
    }
    for (const name of ["log", "sin", "exp"]) {
        const result = plain.display(runner, "\\" + name + "_{0}");
        const sub = plain.find(result, "0");
        const last = result.glyphs.filter((glyph) => glyph !== sub).at(-1);
        assert.ok(sub.x >= last.x + last.width - 1, name + " subscript follows the word");
    }
});

suite.test(["sum", "int"], "differ in where display limits go", (runner) => {
    const sum = plain.display(runner, "\\sum_{0}^{1}");
    const integral = plain.display(runner, "\\int_{0}^{1}");
    Expect.near(plain.find(sum, "0").x, plain.find(sum, "1").x, "sum limits stacked", 2);
    assert.ok(plain.find(integral, "0").x > integral.glyphs[0].x, "integral subscript beside the sign");
});

suite.test(["bmod", "pmod"], "write the modulus", (runner) => {
    const bmod = plain.math(runner, "a\\bmod b");
    plain.tex.clean(bmod, "bmod");
    assert.equal(bmod.text, "amodb");
    const pmod = plain.math(runner, "a\\pmod n");
    plain.tex.clean(pmod, "pmod");
    assert.equal(pmod.text, "a(modn)");
});

suite.test(["ldots", "cdots", "vdots", "ddots"], "are three dots in their direction", (runner) => {
    const ldots = plain.math(runner, "\\ldots");
    const cdots = plain.math(runner, "\\cdots");
    assert.ok(["...", "\u2026"].includes(ldots.glyphs.map((g) => g.text).join("")), ldots.text);
    assert.ok(["\u22c5\u22c5\u22c5", "\u00b7\u00b7\u00b7", "\u22ef"].includes(cdots.glyphs.map((g) => g.text)
        .join("")), cdots.text);
    for (const name of ["vdots", "ddots"]) {
        const result = plain.math(runner, "\\" + name);
        plain.tex.clean(result, name);
        if (result.glyphs.length === 3) {
            const [first, second, third] = result.glyphs;
            assert.ok(first.y < second.y && second.y < third.y, name + " goes down");
        } else {
            assert.ok(["\u22ee", "\u22f1"].includes(result.glyphs[0].text), name);
        }
    }
});

suite.test(["dag", "ddag", "S", "P"], "work in formulas", (runner) => {
    const result = plain.math(runner, "\\dag\\ddag\\S\\P");
    plain.tex.clean(result, "mathhexbox");
    assert.equal(result.text, "\u2020\u2021\u00a7\u00b6");
});

suite.test("hbar", "is an h with a bar", (runner) => {
    const result = plain.math(runner, "\\hbar");
    plain.tex.clean(result, "hbar");
    assert.match(result.glyphs.map((glyph) => glyph.text).join(""), /\u210f|[\u00af\u02c9\u0304]/u);
});

suite.test("sqrt", "puts a radical over its argument", (runner) => {
    const result = plain.math(runner, "\\sqrt x");
    plain.tex.clean(result, "sqrt");
    assert.ok(result.glyphs.some((glyph) => glyph.text === "\u221a"), result.text);
    assert.ok(result.page.fills().length + result.page.strokes().length >= 1, "rule over the argument");
});

suite.test("root", "puts an index at the upper left of the radical", (runner) => {
    const result = plain.math(runner, "\\root 3\\of x");
    plain.tex.clean(result, "root");
    const index = plain.find(result, "3");
    const sign = plain.find(result, "\u221a");
    assert.ok(index.x < sign.x + sign.width / 2, "left of the sign");
    assert.ok(index.size < sign.size, "script script size");
});

suite.test(["overrightarrow", "overleftarrow"], "put an arrow over their argument", (runner) => {
    for (const [name, arrow] of [["overrightarrow", "\u2192"], ["overleftarrow", "\u2190"]]) {
        const result = plain.math(runner, "\\" + name + "{AB}");
        plain.tex.clean(result, name);
        assert.ok(result.glyphs.some((g) => g.text === arrow || g.text === "\u20d7" || g.text === "\u20d6"),
            name + " gives " + JSON.stringify(result.text));
    }
});

suite.test(["overbrace", "underbrace"], "take a label beyond the brace", (runner) => {
    const over = plain.display(runner, "\\overbrace{abc}^{n}");
    plain.tex.clean(over, "overbrace");
    assert.ok(plain.find(over, "n").y < plain.find(over, "a").y - 5, "label above");
    const under = plain.display(runner, "\\underbrace{abc}_{n}");
    plain.tex.clean(under, "underbrace");
    assert.ok(plain.find(under, "n").y > plain.find(under, "a").y + 5, "label below");
});

suite.test("buildrel", "stacks material over a relation", (runner) => {
    const result = plain.math(runner, "a\\buildrel f\\over\\to b");
    plain.tex.clean(result, "buildrel");
    const arrow = plain.find(result, "\u2192");
    const label = plain.find(result, "f");
    assert.ok(label.y < arrow.y && label.x >= arrow.x - 2 && label.x <= arrow.x + arrow.width);
});

suite.test(["choose", "brack", "brace"], "stack two parts between delimiters", (runner) => {
    for (const [name, open, close] of [["choose", "(", ")"], ["brack", "[", "]"], ["brace", "{", "}"]]) {
        const result = plain.math(runner, "{n\\" + name + " k}");
        plain.tex.clean(result, name);
        assert.equal(result.glyphs[0].text, open);
        assert.equal(result.glyphs.at(-1).text, close);
        assert.ok(plain.find(result, "n").y < plain.find(result, "k").y, name + " stacks");
        assert.equal(result.page.fills().length + result.page.strokes().length, 0, name + " has no bar");
    }
});

suite.test(["bigl", "Bigl", "biggl", "Biggl"], "give delimiters of growing size", (runner) => {
    const sizes = ["", "\\bigl", "\\Bigl", "\\biggl", "\\Biggl"];
    const widths = sizes.map((size) => {
        const result = plain.math(runner, size + "(x");
        plain.tex.clean(result, size);
        const x = plain.find(result, "x");
        return x.x - result.glyphs[0].x;
    });
    for (let at = 1; at < widths.length; at++) {
        assert.ok(widths[at] >= widths[at - 1] - 0.1, sizes[at] + " is not narrower");
    }
    assert.ok(widths[4] > widths[0], "Biggl is larger than a plain parenthesis");
});

suite.test(["bigm", "bigr", "Bigm"], "are relations and closers", (runner) => {
    const result = plain.math(runner, "1\\bigm|2\\bigr)\\Bigm|3");
    plain.tex.clean(result, "bigm");
    const [one, bar] = result.glyphs;
    Expect.near((bar.x - one.x - one.width) / one.size, 5 / 18, "bigm is spaced as a relation", 0.03);
});

suite.test(["phantom", "hphantom", "vphantom", "smash", "mathstrut"], "keep or drop dimensions", (runner) => {
    const position = (body) => {
        const result = plain.math(runner, body + "1");
        plain.tex.clean(result, body);
        return plain.find(result, "1").x;
    };
    const start = position("");
    const wide = position("x");
    Expect.near(position("\\phantom{x}"), wide, "phantom keeps the width", 0.3);
    Expect.near(position("\\hphantom{x}"), wide, "hphantom keeps the width", 0.3);
    Expect.near(position("\\vphantom{x}"), start, "vphantom has no width", 0.3);
    Expect.near(position("\\mathstrut"), start, "mathstrut has no width", 0.3);
    assert.equal(plain.math(runner, "\\phantom{x}1").text, "1");
    assert.equal(plain.math(runner, "\\smash{x}1").text, "x1");
});

suite.test("cases", "puts its rows after one brace", (runner) => {
    const result = plain.display(runner, "f=\\cases{1&if $a$\\cr 2&otherwise\\cr}");
    plain.tex.clean(result, "cases");
    const brace = plain.find(result, "{");
    assert.ok(plain.find(result, "1").y < plain.find(result, "2").y);
    assert.ok(brace.x < plain.find(result, "1").x);
    Expect.near(plain.find(result, "1").x, plain.find(result, "2").x, "first column", 0.3);
});

suite.test(["matrix", "pmatrix"], "align rows and columns", (runner) => {
    const result = plain.display(runner, "\\pmatrix{1&2\\cr 3&4\\cr}");
    plain.tex.clean(result, "pmatrix");
    const [one, two, three, four] = ["1", "2", "3", "4"].map((text) => plain.find(result, text));
    Expect.near(one.y, two.y, "first row", 0.3);
    Expect.near(three.y, four.y, "second row", 0.3);
    Expect.near(one.x, three.x, "first column", 0.3);
    Expect.near(two.x, four.x, "second column", 0.3);
    Expect.near((two.x - one.x - one.width) / one.size, 1, "a quad between columns", 0.05);
    assert.ok(plain.find(result, "(").x < one.x && plain.find(result, ")").x > two.x);
    const bare = plain.display(runner, "\\matrix{1&2\\cr}");
    assert.equal(bare.text, "12");
});

suite.test("bordermatrix", "puts labels outside the parentheses", (runner) => {
    const result = plain.display(runner, "\\bordermatrix{&7&8\\cr 5&1&2\\cr 6&3&4\\cr}");
    plain.tex.clean(result, "bordermatrix");
    const open = plain.find(result, "(");
    assert.ok(plain.find(result, "5").x < open.x, "row label left of the parenthesis");
    assert.ok(plain.find(result, "7").y < plain.find(result, "1").y, "column label above");
    assert.ok(plain.find(result, "1").x > open.x);
});

suite.test("eqalign", "aligns relations", (runner) => {
    const result = plain.display(runner, "\\eqalign{a&=1\\cr bbbb&=2\\cr}");
    plain.tex.clean(result, "eqalign");
    const equals = result.glyphs.filter((glyph) => glyph.text === "=");
    assert.equal(equals.length, 2);
    Expect.near(equals[0].x, equals[1].x, "aligned", 0.3);
    assert.ok(equals[0].y < equals[1].y);
});

suite.test("displaylines", "centers each line", (runner) => {
    const result = plain.display(runner, "\\displaylines{1\\cr 22222\\cr}");
    plain.tex.clean(result, "displaylines");
    const one = plain.find(result, "1");
    const twos = result.glyphs.filter((glyph) => glyph.text === "2");
    Expect.near(one.x + one.width / 2, (twos[0].x + twos[4].x + twos[4].width) / 2, "centers", 1);
});

suite.test(["eqalignno", "leqalignno"], "set equation numbers at the side", (runner) => {
    for (const [name, right] of [["eqalignno", true], ["leqalignno", false]]) {
        const result = plain.display(runner, "\\" + name + "{a&=1&(7)\\cr}");
        plain.tex.clean(result, name);
        const number = plain.find(result, "7");
        const letter = plain.find(result, "a");
        assert.equal(number.x > letter.x, right, name);
    }
});

suite.test(["rm", "bf", "it", "cal", "mit", "tt", "sl"], "select the math font family", (runner) => {
    const fonts = [["\\rm x", "x"], ["\\bf x", "\ud835\udc31"], ["\\it x", "\ud835\udc65"],
        ["\\cal A", "\ud835\udc9c"], ["\\mit\\Gamma", "\ud835\udee4"], ["\\tt x", "\ud835\ude61"]];
    for (const [body, expected] of fonts) {
        const result = plain.math(runner, "{" + body + "}");
        plain.tex.clean(result, body);
        assert.equal(result.glyphs[0].text, expected, body);
    }
    for (const body of ["{\\sl x}", "{\\oldstyle 12}"]) {
        plain.tex.clean(plain.math(runner, body), body);
    }
});
