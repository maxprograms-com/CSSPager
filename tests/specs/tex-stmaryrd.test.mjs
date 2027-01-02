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

const PACKAGE = ["{stmaryrd}"];

const BINARY = AmsSymbols.table(`
Ydown:2144 Yleft:2919,2b9c Yright:291a,2b9e Yup:2144,5f baro:2296,29b6,7c,2b58 bbslash:2aa1,2216,29f5
binampersand:26,214b bindnasrepma:214b boxast:29c6 boxbar:25eb,29c6 boxbox:29c8 boxbslash:29c5 boxcircle:29c7
boxdot:22a1 boxempty:25a1,20de boxslash:29c4 fatbslash:2588,29f9,5c,2216 fatsemi:2a1f,3b fatslash:29f8,2f
interleave:2af4 leftslice:2a2d,22b2,2aa6 merge:2a55,25ec,22c4,25b3 minuso:29b5,2296,27dc moo:22b8,4e00,2aef,29df
nplus:2a04,228e obar:29b6,233d oblong:2395,25ad,2b1c obslash:29b8,2349 ogreaterthan:29c1 olessthan:29c0
ovee:29b9,29be,2295,29bc owedge:29c5,29bd,2a39,29bb rightslice:2a2e,22b3,2aa7 sslash:2afd,2225 talloblong:2afe,25af
varbigcirc:25cb,25ef curlyvee:22ce varcurlyvee:22ce varcurlywedge:22cf varoast:229b,229a varobar:29b6,233d
varobslash:29b8 varocircle:229a varodot:2299 varogreaterthan:29c1 varolessthan:29c0 varominus:2296 varoplus:2295
varoslash:2298 varotimes:2297 varovee:29b9,29be,29bc varowedge:29c5,29bd,29bb vartimes:d7,2a2f
curlyveedownarrow:2193,21a1 curlyveeuparrow:2191 curlywedgedownarrow:2193 curlywedgeuparrow:2191,21a5
lbag:27c5 rbag:27c6
`);

const RELATIONS = AmsSymbols.table(`
inplus:2a2d,2aad,220a niplus:2a2e subsetplus:2abf supsetplus:2ac0 subsetpluseq:2abf,2ac1 supsetpluseq:2ac0,2ac2
trianglelefteqslant:22b4 trianglerighteqslant:22b5 ntrianglelefteqslant:22ec,22ea ntrianglerighteqslant:22ed,22eb
shortleftarrow:2190,2b60 shortrightarrow:2192,2b62 shortuparrow:2191,2b61 shortdownarrow:2193,2b63
leftarrowtriangle:21fd rightarrowtriangle:21fe leftrightarrowtriangle:21ff leftrightarroweq:21b9,2194,27f7,2b7e
nnearrow:2b00,2197 nnwarrow:2b01,2196 sswarrow:2b03,2199 ssearrow:2b02,2198
`);

const ORDINARY = AmsSymbols.table("lightning:21af,26a1,2607");

const DELIMITERS = AmsSymbols.table(`
Lbag:27c5,2983,2e28 Rbag:27c6,2984,2e29 llparenthesis:2987,2e28 rrparenthesis:2988,2e29 llbracket:27e6,301a
rrbracket:27e7,301b llceil:2e22,2308 rrceil:2e23,2309 llfloor:2e24,230a rrfloor:2e25,230b
`);

const LARGE = AmsSymbols.table(`
bigbox:2a06,25a1,2395,29c8 bigcurlyvee:22c1,22ce bigcurlywedge:22c0,22cf biginterleave:2afc bignplus:2a04
bigparallel:2afc,2225,2aff bigsqcap:2a05 bigtriangledown:25bd,2a57 bigtriangleup:25b3,2a53
`);

const COMPOSED = [
    "Mapsto", "Longmapsto", "mapsfrom", "Mapsfrom", "longmapsfrom", "Longmapsfrom", "longarrownot", "Longarrownot"
];

const PARTS = ["Arrownot", "arrownot", "Mapstochar", "mapsfromchar", "Mapsfromchar"];

class StMary {
    constructor() {
        this.tex = new TexRender();
    }

    math(runner, body, packages = PACKAGE) {
        return this.tex.formula(runner, "$" + body + "$", packages);
    }

    table(runner, symbols) {
        for (const [name, accepted] of symbols) {
            const result = this.math(runner, "\\" + name);
            this.tex.clean(result, name);
            assert.ok(AmsSymbols.accepts(accepted, result.text), "\\" + name + " gives " + JSON.stringify(result.text));
        }
    }

    gap(runner, name) {
        const glyphs = this.math(runner, "1\\" + name + " 2").glyphs;
        return glyphs[1].x - (glyphs[0].x + glyphs[0].width);
    }

    spaced(runner, names, ratio) {
        const relation = this.gap(runner, "inplus");
        for (const name of names) {
            Expect.near(this.gap(runner, name) / relation, ratio, name + " space against a relation", 0.08);
        }
    }

    height(result) {
        const ys = result.glyphs.map((glyph) => glyph.size);
        return Math.max(...ys);
    }
}

const suite = new SpecSuite("tex-stmaryrd");
const stmary = new StMary();

suite.test("stmaryrd", "defines the binary operators", (runner) => {
    const own = new Map([...BINARY].filter(([name]) => name !== "curlyvee"));
    stmary.table(runner, own);
});

suite.test("stmaryrd", "defines the relations and arrows", (runner) => {
    stmary.table(runner, RELATIONS);
});

suite.test("stmaryrd", "defines the ordinary symbol", (runner) => {
    stmary.table(runner, ORDINARY);
});

suite.test("stmaryrd", "defines the delimiters", (runner) => {
    stmary.table(runner, DELIMITERS);
});

suite.test("stmaryrd", "defines the large operators", (runner) => {
    stmary.table(runner, LARGE);
});

suite.test(["bigbox", "bignplus"], "take their limits below and above in display style", (runner) => {
    for (const name of LARGE.keys()) {
        const result = stmary.tex.formula(runner, "\\[\\" + name + "_{1}^{2}\\]", PACKAGE);
        stmary.tex.clean(result, name);
        const sign = result.glyphs.find((glyph) => glyph.text !== "1" && glyph.text !== "2");
        const low = result.glyphs.find((glyph) => glyph.text === "1");
        const high = result.glyphs.find((glyph) => glyph.text === "2");
        Expect.near(low.x + low.width / 2, sign.x + sign.width / 2, name + " lower limit centered", 2);
        assert.ok(high.y < low.y, name + " upper limit above the lower one");
    }
});

suite.test(["Mapsto", "mapsfrom", "longarrownot"], "are composed from parts", (runner) => {
    for (const name of COMPOSED) {
        const result = stmary.math(runner, "x\\" + name + "\\rightarrow y");
        stmary.tex.clean(result, name);
        assert.ok(result.glyphs.length >= 4, name + ": " + result.text);
    }
});

suite.test(["Arrownot", "arrownot"], "negate the arrow that follows", (runner) => {
    for (const body of ["\\Arrownot\\Rightarrow", "\\arrownot\\rightarrowtriangle"]) {
        const result = stmary.math(runner, body);
        stmary.tex.clean(result, body);
    }
    for (const name of PARTS) {
        const result = stmary.math(runner, "\\" + name);
        stmary.tex.clean(result, name);
        assert.ok(result.glyphs.length >= 1, name + " paints");
    }
});

suite.test(["llbracket", "rrbracket"], "grow with left and right", (runner) => {
    const small = stmary.math(runner, "\\llbracket x\\rrbracket");
    const tall = stmary.tex.formula(runner,
        "\\[\\left\\llbracket\\begin{array}{c}a\\\\b\\\\c\\\\d\\\\e\\\\f\\end{array}\\right\\rrbracket\\]", PACKAGE);
    stmary.tex.clean(small, "plain brackets");
    stmary.tex.clean(tall, "grown brackets");
    const extent = (result) => {
        const all = result.glyphs.map((glyph) => glyph.y);
        return Math.max(...all) - Math.min(...all);
    };
    assert.ok(extent(tall) > 4 * small.glyphs[0].size, "array inside");
    assert.ok(tall.glyphs.length > 8 || stmary.height(tall) > stmary.height(small), "brackets are larger or assembled");
});

suite.test("varcopyright", "puts a c inside the big circle", (runner) => {
    const result = stmary.math(runner, "\\varcopyright");
    stmary.tex.clean(result, "varcopyright");
    assert.ok(result.text.includes("c") || result.text === "\u00a9", result.text);
});

suite.test(["oast", "ocircle"], "are the circled operators of amssymb", (runner) => {
    for (const [name, expected] of [["oast", "\u229b"], ["ocircle", "\u229a"]]) {
        const result = stmary.math(runner, "\\" + name, ["{amssymb}", "{stmaryrd}"]);
        stmary.tex.clean(result, name);
        assert.equal(result.text, expected, name);
    }
});

suite.test(["Ydown", "merge", "lbag"], "are spaced as binary operators", (runner) => {
    stmary.spaced(runner, [...BINARY.keys()].filter((name) => !["curlyvee", "binampersand", "bindnasrepma"].includes(name)), 0.8);
});

suite.test(["subsetplus", "leftrightarrowtriangle"], "are spaced as relations", (runner) => {
    stmary.spaced(runner, [...RELATIONS.keys()], 1);
});

suite.test(["lightning", "Lbag", "binampersand"], "add no space after an ordinary symbol", (runner) => {
    stmary.spaced(runner, ["lightning", "Lbag", "llparenthesis", "llfloor", "llceil", "binampersand", "Rbag", "rrparenthesis",
        "rrfloor", "rrceil", "bindnasrepma"], 0);
});

suite.test("heavycircles", "swaps the light and heavy circles", (runner) => {
    const cases = [["otimes", "\u2297"], ["oplus", "\u2295"], ["ominus", "\u2296"], ["odot", "\u2299"], ["oslash", "\u2298"],
        ["varotimes", "\u2297"], ["varoplus", "\u2295"], ["varominus", "\u2296"], ["varodot", "\u2299"], ["varoslash", "\u2298"]];
    for (const [name, expected] of cases) {
        const result = stmary.math(runner, "\\" + name, ["[heavycircles]{stmaryrd}"]);
        stmary.tex.clean(result, name);
        assert.equal(result.text, expected, name);
    }
    for (const name of ["bigcirc", "varbigcirc", "olessthan", "ogreaterthan", "ovee", "owedge", "obar", "obslash", "varoast",
        "varobar", "varobslash", "varocircle", "varolessthan", "varogreaterthan", "varovee", "varowedge", "varcopyright"]) {
        stmary.tex.clean(stmary.math(runner, "\\" + name, ["[heavycircles]{stmaryrd}"]), name);
    }
});

suite.test("only", "defines the listed commands and no other", (runner) => {
    const packages = ["[only,mapsfrom,Mapsto,Mapsfrom]{stmaryrd}"];
    for (const name of ["mapsfrom", "Mapsto", "Mapsfrom", "mapsfromchar", "Mapstochar", "Mapsfromchar"]) {
        stmary.tex.clean(stmary.math(runner, "\\" + name, packages), name);
    }
    for (const name of ["Yup", "llbracket", "inplus", "bigbox", "Longmapsto"]) {
        stmary.tex.undefinedCommand(stmary.math(runner, "\\" + name, packages), name);
    }
});

suite.test("only", "defines the parts that a listed command needs", (runner) => {
    const cases = [["Longmapsto", "Mapstochar"], ["longmapsfrom", "mapsfromchar"], ["Longmapsfrom", "Mapsfromchar"],
        ["longarrownot", "arrownot"], ["Longarrownot", "Arrownot"]];
    for (const [name, part] of cases) {
        const packages = ["[only," + name + "]{stmaryrd}"];
        stmary.tex.clean(stmary.math(runner, "\\" + name + " x", packages), name);
        stmary.tex.clean(stmary.math(runner, "\\" + part, packages), part);
    }
});

suite.test(["Yup", "llbracket"], "are undefined without the package", (runner) => {
    for (const name of ["Yup", "llbracket", "shortleftarrow", "bigbox", "mapsfrom"]) {
        stmary.tex.undefinedCommand(stmary.math(runner, "\\" + name, []), name);
    }
});
