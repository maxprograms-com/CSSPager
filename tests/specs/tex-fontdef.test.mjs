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
alpha:3b1,1d6fc beta:3b2,1d6fd gamma:3b3,1d6fe delta:3b4,1d6ff epsilon:3f5,1d716 zeta:3b6,1d701
eta:3b7,1d702 theta:3b8,1d703 iota:3b9,1d704 kappa:3ba,1d705 lambda:3bb,1d706 mu:3bc,1d707 nu:3bd,1d708
xi:3be,1d709 pi:3c0,1d70b rho:3c1,1d70c sigma:3c3,1d70e tau:3c4,1d70f upsilon:3c5,1d710 phi:3d5,1d719
chi:3c7,1d712 psi:3c8,1d713 omega:3c9,1d714 varepsilon:3b5,1d700 vartheta:3d1,1d717 varpi:3d6,1d71b
varrho:3f1,1d71a varsigma:3c2,1d70d varphi:3c6,1d711 Gamma:393 Delta:394 Theta:398 Lambda:39b Xi:39e
Pi:3a0 Sigma:3a3 Upsilon:3a5,3d2 Phi:3a6 Psi:3a8 Omega:3a9 aleph:2135 imath:131,1d6a4 jmath:237,1d6a5
ell:2113 wp:2118 Re:211c Im:2111 partial:2202,1d715 infty:221e prime:2032 emptyset:2205 nabla:2207
top:22a4 bot:22a5 triangle:25b3,25b5 forall:2200 exists:2203 neg:ac lnot:ac flat:266d natural:266e
sharp:266f clubsuit:2663 diamondsuit:2662,2666 heartsuit:2661,2665 spadesuit:2660 surd:221a
mathparagraph:b6 mathsection:a7 mathdollar:24 mathsterling:a3 P:b6 S:a7 $:24 pounds:a3 #:23 %:25 &:26
backslash:5c,2216
`);

const BINARY = AmsSymbols.table(`
triangleleft:25c3,25c1,22b2 triangleright:25b9,25b7,22b3 bigtriangleup:25b3 bigtriangledown:25bd
varbigtriangleup:25b3 varbigtriangledown:25bd wedge:2227 vee:2228 land:2227 lor:2228 cap:2229 cup:222a
ddagger:2021 dagger:2020 sqcap:2293 sqcup:2294 uplus:228e amalg:2a3f diamond:22c4,25c7,2662 bullet:2219,2022
wr:2240 div:f7 odot:2299 oslash:2298 otimes:2297 ominus:2296 oplus:2295 mp:2213 pm:b1 circ:2218,25cb
bigcirc:25ef,25cb,2b58 setminus:2216,5c cdot:22c5 ast:2217 times:d7 star:22c6,2605
`);

const RELATIONS = AmsSymbols.table(`
propto:221d sqsubseteq:2291 sqsupseteq:2292 parallel:2225 mid:2223,7c dashv:22a3 vdash:22a2 nearrow:2197
searrow:2198 nwarrow:2196 swarrow:2199 Leftrightarrow:21d4 Leftarrow:21d0 Rightarrow:21d2 leq:2264 geq:2265
le:2264 ge:2265 succ:227b prec:227a approx:2248 succeq:2ab0,227d preceq:2aaf,227c supset:2283 subset:2282
supseteq:2287 subseteq:2286 in:2208 ni:220b owns:220b gg:226b ll:226a leftrightarrow:2194 leftarrow:2190
rightarrow:2192 gets:2190 to:2192 sim:223c simeq:2243 perp:22a5,27c2 equiv:2261 asymp:224d smile:2323
frown:2322 leftharpoonup:21bc leftharpoondown:21bd rightharpoonup:21c0 rightharpoondown:21c1 lhook:2282,21aa
uparrow:2191 downarrow:2193 updownarrow:2195 Uparrow:21d1 Downarrow:21d3 Updownarrow:21d5 vert:7c,2223
`);

// Built in TeX from several pieces, so either the single character or the pieces carry the meaning.
const COMPOSITE = [
    ["cong", ["\u2245"]], ["notin", ["\u2209", "\u2208/", "/\u2208"]], ["rightleftharpoons", ["\u21cc"]],
    ["doteq", ["\u2250", ".=", "=."]], ["neq", ["\u2260", "\u0338=", "=\u0338"]],
    ["ne", ["\u2260", "\u0338=", "=\u0338"]], ["mapsto", ["\u21a6"]], ["longmapsto", ["\u27fc"]],
    ["hookrightarrow", ["\u21aa"]], ["hookleftarrow", ["\u21a9"]], ["bowtie", ["\u22c8"]],
    ["models", ["\u22a8"]], ["longrightarrow", ["\u27f6"]], ["longleftarrow", ["\u27f5"]],
    ["Longrightarrow", ["\u27f9"]], ["Longleftarrow", ["\u27f8"]], ["longleftrightarrow", ["\u27f7"]],
    ["Longleftrightarrow", ["\u27fa"]], ["iff", ["\u27fa"]], ["Relbar", ["="]]
];

const OPERATORS = AmsSymbols.table(`
coprod:2210 bigvee:22c1 bigwedge:22c0 biguplus:2a04 bigcap:22c2 bigcup:22c3 intop:222b int:222b prod:220f
sum:2211 bigotimes:2a02 bigoplus:2a01 bigodot:2a00 ointop:222e oint:222e bigsqcup:2a06 smallint:222b
`);

const DELIMITERS = AmsSymbols.table(`
lmoustache:23b0 rmoustache:23b1 arrowvert:7c,2223,23d0 Arrowvert:2016,2225 Vert:2016,2225 |:2016,2225
vert:7c,2223 backslash:5c,2216 rangle:27e9 langle:27e8 rbrace:7d lbrace:7b rceil:2309 lceil:2308
rfloor:230b lfloor:230a lgroup:27ee rgroup:27ef bracevert:23aa,7c
`);

const ACCENTS = AmsSymbols.table(`
acute:301,b4,2ca grave:300,60,2cb ddot:308,a8 tilde:303,2dc,7e bar:304,af,2c9,305 breve:306,2d8
check:30c,2c7 hat:302,2c6,5e vec:20d7,2192 dot:307,2d9 widetilde:303,2dc widehat:302,2c6 mathring:30a,2da
`);

class FontMath {
    constructor() {
        this.tex = new TexRender();
    }

    clean(runner, body, options = "") {
        const result = this.tex.render(runner, "\\documentclass" + (options === "" ? "" : "[" + options + "]")
            + "{article}\n\\begin{document}\n" + body + "\n\\end{document}");
        this.tex.clean(result, body);
        return result;
    }

    raw(result) {
        return result.glyphs.map((glyph) => glyph.text).join("").replace(/\s/g, "");
    }

    symbols(runner, table) {
        for (const [name, accepted] of table) {
            const command = "\\" + name;
            const result = this.clean(runner, "$" + command + "$");
            assert.ok(AmsSymbols.accepts(accepted, this.raw(result)),
                command + " gives " + JSON.stringify(this.raw(result)));
        }
    }

    // The spaces left and right of the middle atom of 1 X 2, in mu.
    spaces(runner, body) {
        const result = this.clean(runner, "$1" + body + "2$");
        const first = result.glyphs[0];
        const last = result.glyphs.at(-1);
        const middle = result.glyphs.slice(1, -1);
        const left = Math.min(...middle.map((glyph) => glyph.x));
        const right = Math.max(...middle.map((glyph) => glyph.x + glyph.width));
        return [(left - first.x - first.width) * 18 / first.size, (last.x - right) * 18 / first.size];
    }

    spacing(runner, names, before, after) {
        for (const name of names) {
            const [left, right] = this.spaces(runner, "\\" + name + " ");
            Expect.near(left, before, "space before \\" + name, 0.5);
            Expect.near(right, after, "space after \\" + name, 0.5);
        }
    }
}

const suite = new SpecSuite("tex-fontdef");
const math = new FontMath();

suite.test(["mathalpha", "letters"], "set the Latin letters in math italic", (runner) => {
    const letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const expected = [...letters].map((letter) => {
        if (letter === "h") {
            return "\u210e";
        }
        const code = letter.codePointAt(0);
        return String.fromCodePoint(code >= 97 ? 0x1d44e + code - 97 : 0x1d434 + code - 65);
    }).join("");
    assert.equal(math.raw(math.clean(runner, "$" + letters + "$")), expected);
});

suite.test(["mathalpha", "operators"], "set digits and capital Greek upright", (runner) => {
    assert.equal(math.raw(math.clean(runner, "$0123456789$")), "0123456789");
    assert.equal(math.raw(math.clean(runner, "$\\Gamma\\Omega$")), "\u0393\u03a9");
});

suite.test("DeclareMathSymbol", "gives the typed punctuation its meaning", (runner) => {
    for (const [typed, accepted] of [["!", "!"], ["*", "\u2217"], ["+", "+"], [",", ","], ["-", "\u2212"],
        [".", "."], [":", ":\u2236"], [";", ";"], ["=", "="], ["?", "?"], ["(", "("], [")", ")"], ["[", "["],
        ["]", "]"], ["<", "<"], [">", ">"], ["/", "/\u2215"], ["|", "|\u2223"]]) {
        const text = math.raw(math.clean(runner, "$" + typed + "$"));
        assert.ok(accepted.includes(text), typed + " gives " + JSON.stringify(text));
    }
});

suite.test("DeclareMathSymbol", "classes the typed characters", (runner) => {
    for (const [typed, before, after] of [["*", 4, 4], ["+", 4, 4], ["-", 4, 4], [":", 5, 5], ["=", 5, 5],
        ["<", 5, 5], [">", 5, 5], [",", 0, 3], [";", 0, 3], [".", 0, 0], ["/", 0, 0], ["|", 0, 0]]) {
        const [left, right] = math.spaces(runner, typed);
        Expect.near(left, before, "space before " + typed, 0.5);
        Expect.near(right, after, "space after " + typed, 0.5);
    }
});

suite.test(["alpha", "infty", "mathsection"], "are ordinary symbols", (runner) => {
    math.symbols(runner, ORDINARY);
    math.spacing(runner, ["alpha", "infty", "aleph", "prime", "forall", "neg", "lnot", "flat", "triangle",
        "mathparagraph", "mathsection", "mathdollar"], 0, 0);
});

suite.test(["times", "wedge", "dagger"], "are binary operators", (runner) => {
    math.symbols(runner, BINARY);
    math.spacing(runner, [...BINARY.keys()], 4, 4);
});

suite.test(["leq", "to", "uparrow"], "are relations", (runner) => {
    math.symbols(runner, RELATIONS);
    math.spacing(runner, ["propto", "sqsubseteq", "parallel", "mid", "dashv", "leq", "le", "ge", "in", "owns",
        "to", "gets", "sim", "perp", "smile", "leftharpoonup", "uparrow", "Downarrow"], 5, 5);
});

suite.test(["mapsto", "longrightarrow", "models"], "are relations made of pieces", (runner) => {
    for (const [name, accepted] of COMPOSITE) {
        const result = math.clean(runner, "$\\" + name + "$");
        const text = math.raw(result);
        assert.ok(accepted.includes(text), "\\" + name + " gives " + JSON.stringify(text));
    }
    math.spacing(runner, ["cong", "notin", "doteq", "mapsto", "hookrightarrow", "models", "longrightarrow",
        "Longleftrightarrow"], 5, 5);
});

suite.test("iff", "adds a thick space on each side", (runner) => {
    math.spacing(runner, ["iff"], 10, 10);
});

suite.test(["sum", "int", "smallint"], "are large operators", (runner) => {
    math.symbols(runner, OPERATORS);
    math.spacing(runner, ["sum", "prod", "coprod", "bigcup", "bigoplus"], 3, 3);
});

suite.test(["sum", "int", "oint"], "place their limits by kind", (runner) => {
    for (const [name, below] of [["sum", true], ["prod", true], ["bigcup", true], ["int", false],
        ["oint", false], ["intop", true], ["ointop", true]]) {
        const result = math.clean(runner, "\\[\\" + name + "_{0}\\]");
        const [operator, zero] = result.glyphs;
        assert.equal(zero.x < operator.x + operator.width / 2 + zero.width, below, name);
    }
});

suite.test(["langle", "lceil", "lgroup"], "are delimiters that grow", (runner) => {
    for (const [name, accepted] of DELIMITERS) {
        const result = math.clean(runner, "$\\left\\" + name + " x\\right.$");
        const delimiter = math.raw(result).replace("\ud835\udc65", "");
        assert.ok(AmsSymbols.accepts(accepted, delimiter), "\\" + name + " gives " + JSON.stringify(delimiter));
        const tall = math.clean(runner, "\\[\\left\\" + name + "\\rule{1pt}{60pt}\\right.\\]");
        assert.ok(tall.glyphs.length + tall.page.fills().length + tall.page.strokes().length > 1,
            "\\" + name + " is extended");
    }
});

suite.test(["(", "|", "/"], "are delimiters as typed", (runner) => {
    for (const [left, right] of [["(", ")"], ["[", "]"], ["<", ">"], ["|", "|"], ["/", "\\backslash"],
        ["\\{", "\\}"], ["\\|", "\\|"], ["\\uparrow", "\\Downarrow"]]) {
        math.clean(runner, "\\[\\left" + left + "\\frac{1}{2}\\right" + right + "\\]");
    }
    const angles = math.clean(runner, "$\\left<x\\right>$");
    assert.equal(angles.glyphs[0].text, "\u27e8");
    assert.equal(angles.glyphs.at(-1).text, "\u27e9");
});

suite.test(["acute", "bar", "vec"], "put an accent over a letter", (runner) => {
    for (const [name, accepted] of ACCENTS) {
        const result = math.clean(runner, "$\\" + name + "{o}$");
        const accent = math.raw(result).replace("\ud835\udc5c", "");
        assert.ok(AmsSymbols.accepts(accepted, accent), "\\" + name + " gives " + JSON.stringify(accent));
    }
});

suite.test(["mathrm", "mathbf", "mathsf", "mathit", "mathtt", "mathcal", "mathnormal"],
    "choose a math alphabet", (runner) => {
        for (const [name, expected] of [["mathrm", "Ab1"], ["mathbf", "\ud835\udc00\ud835\udc1b\ud835\udfcf"],
            ["mathsf", "\ud835\udda0\ud835\uddbb\ud835\udfe3"], ["mathtt", "\ud835\ude70\ud835\ude8b\ud835\udff7"],
            ["mathnormal", "\ud835\udc34\ud835\udc4f1"]]) {
            const result = math.clean(runner, "$\\" + name + "{Ab1}$");
            assert.equal(math.raw(result), expected, name);
        }
        assert.equal(math.clean(runner, "$\\mathit{Ab}$").text, "Ab");
        assert.equal(math.raw(math.clean(runner, "$\\mathcal{AB}$")).replace("\ufe00", "").replace("\ufe00", ""),
            "\ud835\udc9c\u212c");
    });

suite.test("mathit", "sets a word without math spacing between its letters", (runner) => {
    const [first, second] = math.clean(runner, "$\\mathit{ff}$").glyphs;
    if (second !== undefined) {
        Expect.near(second.x - first.x - first.width, 0, "no italic correction space", first.size * 0.1);
    }
});

suite.test(["DeclareMathSizes", "scriptstyle"], "take script sizes from the text size", (runner) => {
    for (const [options, text, script, scriptscript] of [["", 10, 7, 5], ["11pt", 10.95, 8, 6],
        ["12pt", 12, 8, 6]]) {
        const result = math.clean(runner, "$x^{y^{z}}$", options);
        const [x, y, z] = result.glyphs;
        Expect.near(y.size / x.size, script / text, options + " script", 0.01);
        Expect.near(z.size / x.size, scriptscript / text, options + " scriptscript", 0.01);
    }
});

suite.test(["vdots", "ddots", "cdots", "ldotp", "cdotp", "colon"], "make dots and punctuation", (runner) => {
    const vertical = math.clean(runner, "$\\vdots$");
    if (vertical.glyphs.length === 3) {
        Expect.near(vertical.glyphs[0].x, vertical.glyphs[2].x, "one column", 0.3);
        assert.ok(vertical.glyphs[0].y < vertical.glyphs[1].y);
    } else {
        assert.equal(math.raw(vertical), "\u22ee");
    }
    const diagonal = math.clean(runner, "$\\ddots$");
    if (diagonal.glyphs.length === 3) {
        assert.ok(diagonal.glyphs[0].x < diagonal.glyphs[2].x && diagonal.glyphs[0].y < diagonal.glyphs[2].y);
    } else {
        assert.equal(math.raw(diagonal), "\u22f1");
    }
    assert.ok(["\u22c5\u22c5\u22c5", "\u22ef"].includes(math.raw(math.clean(runner, "$\\cdots$"))));
    for (const name of ["ldotp", "cdotp", "colon"]) {
        math.spacing(runner, [name], 0, 3);
    }
});

suite.test(["overrightarrow", "overleftarrow", "overbrace", "underbrace"], "extend over their argument",
    (runner) => {
        for (const [name, above] of [["overrightarrow", true], ["overleftarrow", true], ["overbrace", true],
            ["underbrace", false]]) {
            const result = math.clean(runner, "$\\" + name + "{abcdefgh}$");
            const base = result.glyphs.filter((glyph) => glyph.text.normalize("NFKC") === "a");
            assert.equal(base.length, 1, name);
            const marks = result.glyphs.filter((glyph) => !/[a-h]/.test(glyph.text.normalize("NFKC"))
                && glyph.text !== "\u210e");
            const drawn = result.page.fills().length + result.page.strokes().length;
            assert.ok(marks.length + drawn > 0, name);
            if (marks.length > 0 && above) {
                assert.ok(Math.min(...marks.map((glyph) => glyph.y)) <= base[0].y, name + " is above");
            }
        }
    });

suite.test("skew", "shifts an accent over an accent", (runner) => {
    const straight = math.clean(runner, "$\\hat{\\hat{A}}$");
    const skewed = math.clean(runner, "$\\skew{6}\\hat{\\hat{A}}$");
    const top = (result) => result.glyphs.reduce((best, glyph) => glyph.y < best.y ? glyph : best);
    const base = (result) => result.glyphs.find((glyph) => glyph.text.normalize("NFKC") === "A");
    assert.ok(top(skewed).x - base(skewed).x > top(straight).x - base(straight).x);
});

suite.test(["sqrtsign", "surd", "angle", "hbar", "mathunderscore", "mathellipsis"], "complete the symbols",
    (runner) => {
        assert.equal(math.clean(runner, "$\\sqrtsign{x}$").glyphs[0].text, "\u221a");
        assert.ok(["\u210f", "\u0127", "\u00afh"].includes(math.raw(math.clean(runner, "$\\hbar$"))
            .replace("\ud835\udc62", "")));
        const angle = math.clean(runner, "$a\\angle b$");
        assert.ok(angle.glyphs.length > 2 || angle.page.strokes().length + angle.page.fills().length > 0);
        const underscore = math.clean(runner, "$a\\mathunderscore b$");
        assert.ok(underscore.text === "a_b" || underscore.page.fills().length + underscore.page.strokes().length > 0);
        assert.ok(["...", "\u2026"].includes(math.raw(math.clean(runner, "$\\mathellipsis$"))));
    });

suite.test(["{", "}", "dag", "ddag", "_", "copyright", "dots", "ldots"], "work in math and in text",
    (runner) => {
        for (const [name, inMath, inText] of [["\\{", "{", "{"], ["\\}", "}", "}"], ["\\dag", "\u2020", "\u2020"],
            ["\\ddag", "\u2021", "\u2021"], ["\\P", "\u00b6", "\u00b6"], ["\\S", "\u00a7", "\u00a7"],
            ["\\$", "$", "$"], ["\\pounds", "\u00a3", "\u00a3"], ["\\copyright", "\u00a9", "\u00a9"],
            ["\\dots", "...", "..."], ["\\ldots", "...", "..."]]) {
            for (const [body, expected] of [["$" + name + "$", inMath], [name, inText]]) {
                const result = math.clean(runner, body);
                // A copyright sign may also be a c inside a drawn or typeset circle.
                const accepted = name === "\\copyright" ? [expected, "c\u20dd", "c\u25ef", "\u25efc"] : [expected];
                assert.ok(accepted.map((text) => text.normalize("NFKC")).includes(result.text),
                    body + " gives " + JSON.stringify(result.text));
            }
        }
        for (const body of ["$a\\_b$", "a\\_b"]) {
            const result = math.clean(runner, body);
            assert.ok(result.text === "a_b" || result.page.fills().length + result.page.strokes().length > 0, body);
        }
    });

suite.test(["big", "Big", "bigg", "Bigg"], "make delimiters of fixed growing sizes", (runner) => {
    const height = (command) => {
        const result = math.clean(runner, "\\[x" + command + "( x\\]");
        const delimiter = result.glyphs[1];
        return delimiter.size + "," + delimiter.text.codePointAt(0);
    };
    const made = [height(""), height("\\big"), height("\\Big"), height("\\bigg"), height("\\Bigg")];
    assert.ok(new Set(made).size > 1 || math.clean(runner, "$\\Bigg($").page.fills().length > 0,
        JSON.stringify(made));
    math.clean(runner, "text \\big( more");
});
