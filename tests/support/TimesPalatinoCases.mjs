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
import { AmsSymbols } from "./AmsSymbols.mjs";
import { Expect } from "./Expect.mjs";
import { TexRender } from "./TexRender.mjs";

const SYMBOLS_C = AmsSymbols.table(`
medcirc:26aa,25cb medbullet:26ab,25cf varparallel:2afd,2225 nvarparallel:2226,2afd colonapprox:2a74,3a
colonsim:223c,3a Colonapprox:2a74,3a Colonsim:223c,3a doteq:2250 multimapinv:27dc multimapboth:29df
multimapdot:22b7 multimapdotinv:22b6 multimapdotboth:25cf,2022,29df VDash:22ab VvDash:22aa,2ae2 cong:2245
preceqq:2ab3 succeqq:2ab4 nprecsim:227e,22e0 nsuccsim:227f,22e1 nlesssim:2274 ngtrsim:2275
nlessapprox:2a89,2a85 ngtrapprox:2a8a,2a86 npreccurlyeq:22e0 nsucccurlyeq:22e1 ngtrless:2279 nlessgtr:2278
nbumpeq:224f nBumpeq:224e nbacksim:223d nbacksimeq:22cd neq:2260 ne:2260 nasymp:226d nequiv:2262 napprox:2249
nsubset:2284 nsupset:2285 nll:226a ngg:226b nthickapprox:2249 napproxeq:224a nprecapprox:2ab9,2ab7
nsuccapprox:2aba,2ab8 npreceqq:2ab5,2ab3 nsucceqq:2ab6,2ab4 nsimeq:2244 notin:2209 notni:220c notowns:220c
nSubset:22d0 nSupset:22d1 nsqsubseteq:22e2 nsqsupseteq:22e3 coloneqq:2254 eqqcolon:2255 coloneq:2254,2239,3a
eqcolon:2255,2239,3d Coloneqq:2a74 Eqqcolon:3d,2a74 Coloneq:2a74,3a Eqcolon:2239,3d strictif:297d strictfi:297c
strictiff:297d,297c invamp:214b lbag:27c5 rbag:27c6 Lbag:27c5 Rbag:27c6 circledless:29c0 circledgtr:29c1
circledwedge:29c5,2a53,29bb circledvee:29c4,2a54,29bc circledbar:29b6 circledbslash:29b8 lJoin:22c9 rJoin:22ca
Join:22c8,2a1d lrJoin:22c8,2a1d openJoin:2a1d,22c8 lrtimes:22c8 opentimes:2a1d,22c8,d7 Diamond:25c7,22c4,2662
Diamondblack:25c6,2666 nplus:2a04,228e,2295 nsqsubset:22e2,228f nsqsupset:22e3,2290 dashleftarrow:21e0
dashrightarrow:21e2 dasharrow:21e2 dashleftrightarrow:2b64,21ff,2194 leftsquigarrow:21dc,2b33
ntwoheadrightarrow:2900,21a0 ntwoheadleftarrow:2b34,219e boxast:29c6 boxbslash:29c5 boxbar:25eb boxslash:29c4
Wr:2240 lambdaslash:19b lambdabar:19b varclubsuit:2667 vardiamondsuit:2666 varheartsuit:2665
varspadesuit:2664 Nearrow:21d7 Searrow:21d8 Nwarrow:21d6 Swarrow:21d9 Top:2aeb,2adf Bot:2aeb Perp:2aeb
leadsto:2933,21dd sqcupplus:2a0f,228e,2a4f sqcapplus:2a4e,2293 llbracket:27e6 rrbracket:27e7 boxright:29c2,2192
Diamonddot:27d0 multimapbothvert:29df,2aef
`);

const COMPOSITE = [
    "mappedfromchar", "mappedfrom", "longmappedfrom", "Mapstochar", "Mapsto", "Longmapsto", "Mappedfromchar", "Mappedfrom",
    "Longmappedfrom", "mmapstochar", "mmapsto", "longmmapsto", "mmappedfromchar", "mmappedfrom", "longmmappedfrom",
    "Mmapstochar", "Mmapsto", "Longmmapsto", "Mmappedfromchar", "Mmappedfrom", "Longmmappedfrom", "multimapdotbothA",
    "multimapdotbothB", "varparallelinv", "nvarparallelinv", "leadstoext", "boxleft", "boxdotright", "boxdotleft",
    "Diamondright", "Diamondleft", "Diamonddotright", "Diamonddotleft", "boxRight", "boxLeft", "boxdotRight", "boxdotLeft",
    "DiamondRight", "DiamondLeft", "DiamonddotRight", "DiamonddotLeft", "circleright", "circleleft", "circleddotright",
    "circledotright", "circleddotleft", "circledotleft", "multimapdotbothvert", "multimapdotbothBvert", "multimapdotbothAvert"
];

const GREEK = AmsSymbols.table(`
alphaup:3b1 betaup:3b2 gammaup:3b3 deltaup:3b4 epsilonup:3f5,3b5 zetaup:3b6 etaup:3b7 thetaup:3b8 iotaup:3b9
kappaup:3ba lambdaup:3bb muup:3bc,b5 nuup:3bd xiup:3be piup:3c0 rhoup:3c1 sigmaup:3c3 tauup:3c4 upsilonup:3c5
phiup:3d5,3c6 chiup:3c7 psiup:3c8 omegaup:3c9 varepsilonup:3b5 varthetaup:3d1 varpiup:3d6 varrhoup:3f1
varsigmaup:3c2 varphiup:3c6 varg:67,210a,261
`);

const OPERATORS = AmsSymbols.table(`
bignplus:2a04,2a01 bigsqcupplus:2a06,2a04 bigsqcapplus:2a05 bigsqcap:2a05 oiint:222f ointctrclockwise:2233
ointclockwise:2232 sqint:2a16 varprod:2a09,220f iint:222c iiint:222d iiiint:2a0c oiiint:2230
varointctrclockwise:2233 varointclockwise:2232 fint:2a0f oiintctrclockwise:222f varoiintclockwise:222f
oiintclockwise:222f varoiintctrclockwise:222f oiiintctrclockwise:2230 varoiiintclockwise:2230
oiiintclockwise:2230 varoiiintctrclockwise:2230 sqiint:2a16 sqiiint:2a16
`);

// txfonts and pxfonts define the same commands over different fonts.
export class TimesPalatinoCases {
    constructor(name) {
        this.name = name;
        this.packages = ["{" + name + "}"];
        this.tex = new TexRender();
    }

    math(runner, body) {
        return this.tex.formula(runner, "$" + body + "$", this.packages);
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

    register(suite) {
        this.symbols(suite);
        this.constructions(suite);
    }

    symbols(suite) {
        const name = this.name;
        suite.test(name, "defines the first set of AMS symbols", (runner) => {
            this.table(runner, AmsSymbols.first());
        });
        suite.test(name, "defines the second set of AMS symbols", (runner) => {
            this.table(runner, AmsSymbols.second());
        });
        suite.test(name, "defines the symbols of the third set", (runner) => {
            this.table(runner, SYMBOLS_C);
        });
        suite.test(name, "defines the composed arrows and relations", (runner) => {
            for (const command of COMPOSITE) {
                const result = this.math(runner, "x\\" + command + " y");
                this.tex.clean(result, command);
                assert.ok(result.glyphs.length >= 3, command + " paints: " + result.text);
            }
        });
        suite.test(name, "defines upright Greek letters and the variant g", (runner) => {
            this.table(runner, GREEK);
            const upright = this.math(runner, "\\alphaup").glyphs[0].text;
            assert.equal(upright, "\u03b1", "upright alpha is not mathematical italic");
        });
        suite.test(name, "defines the big operators", (runner) => {
            this.table(runner, OPERATORS);
        });
        suite.test([name, "circledplus", "Box"], "gives other names to standard symbols", (runner) => {
            const cases = [["circledplus", "\u2295"], ["circledminus", "\u2296"], ["circledtimes", "\u2297"],
                ["circledslash", "\u2298"], ["circleddot", "\u2299"], ["Box", "\u25a1"]];
            for (const [command, expected] of cases) {
                const result = this.math(runner, "\\" + command);
                this.tex.clean(result, command);
                assert.equal(result.text, expected, command);
            }
        });
        suite.test([name, "medcirc", "varprod"], "symbols are undefined without the package", (runner) => {
            for (const command of ["medcirc", "strictif", "varprod", "alphaup"]) {
                this.tex.undefinedCommand(this.tex.formula(runner, "$\\" + command + "$"), command);
            }
        });
    }

    constructions(suite) {
        const name = this.name;
        suite.test([name, "oiint", "fint"], "puts limits of integrals at the side in display style", (runner) => {
            for (const command of ["oiint", "iint", "iiint", "fint", "sqint"]) {
                const result = this.tex.formula(runner, "\\[\\" + command + "_{a}^{b}\\]", this.packages);
                this.tex.clean(result, command);
                const [sign] = result.glyphs;
                for (const limit of result.glyphs.slice(1)) {
                    assert.ok(limit.x > sign.x + sign.width * 0.5, command + " script at the side");
                }
            }
        });
        suite.test([name, "mathbb", "mathfrak"], "has its own alphabets", (runner) => {
            const result = this.math(runner, "\\mathbb{R}\\mathfrak{g}\\mathbf{A}");
            this.tex.clean(result, "alphabets");
            assert.equal(result.glyphs.map((glyph) => glyph.text).join(""), "\u211d\u{1d524}\u{1d400}");
        });
        suite.test([name, "not"], "uses the negated symbol when one is defined", (runner) => {
            const cases = [["=", "\u2260"], ["<", "\u226e"], [">", "\u226f"], ["\\in", "\u2209"], ["\\ni", "\u220c"],
                ["\\subset", "\u2284"], ["\\equiv", "\u2262"], ["\\sim", "\u2241"], ["\\leq", "\u2270"], ["\\geq", "\u2271"],
                ["\\vdash", "\u22ac"], ["\\parallel", "\u2226"], ["\\approx", "\u2249"]];
            for (const [symbol, expected] of cases) {
                const result = this.math(runner, "\\not" + symbol);
                this.tex.clean(result, "not " + symbol);
                assert.equal(result.text.normalize("NFC"), expected, "\\not" + symbol);
            }
        });
        suite.test([name, "not"], "overlays its slash on other symbols", (runner) => {
            const result = this.math(runner, "\\not\\otimes");
            this.tex.clean(result, "not otimes");
            assert.ok(result.text.includes("\u2297"), result.text);
            assert.ok(result.text.length === 2 || result.glyphs.length === 2, "a slash is added: " + result.text);
        });
        suite.test([name, "lhd", "rhd"], "makes them binary operators and the variants relations", (runner) => {
            const relation = this.gap(runner, "vartriangleleft");
            for (const command of ["lhd", "rhd", "unlhd", "unrhd"]) {
                Expect.near(this.gap(runner, command) / relation, 0.8, command + " medium against thick space", 0.08);
            }
        });
        suite.test(name, "defines the text symbols", (runner) => {
            const cases = [["textdollar", "$"], ["textsterling", "\u00a3"], ["textcent", "\u00a2"], ["L", "\u0141"],
                ["l", "\u0142"], ["r{A}", "\u00c5"], ["r{a}", "\u00e5"], ["textsquare", "\u25a1"], ["openbox", "\u25a1"]];
            for (const [command, expected] of cases) {
                const result = this.math(runner, "\\mbox{\\" + command + "}");
                this.tex.clean(result, command);
                assert.equal(result.text.normalize("NFC"), expected, command);
            }
        });
        suite.test([name, "mathsterling", "mathcent"], "has currency symbols for formulas", (runner) => {
            assert.equal(this.math(runner, "\\mathsterling").text, "\u00a3");
            assert.equal(this.math(runner, "\\mathcent").text, "\u00a2");
        });
        suite.test([name, "vdots", "ddots"], "sets three dots in a column or a diagonal", (runner) => {
            for (const command of ["vdots", "ddots"]) {
                const result = this.math(runner, "\\" + command);
                this.tex.clean(result, command);
                assert.ok(result.text === "\u22ee" || result.text === "\u22f1" || result.glyphs.length === 3, result.text);
            }
        });
        suite.test([name, "sqrt", "overbrace"], "keeps roots and braces working", (runner) => {
            const result = this.math(runner, "\\sqrt[3]{x}+\\overbrace{a+b}+\\underbrace{c+d}");
            this.tex.clean(result, "redefined constructions");
            assert.ok(result.text.includes("3"), result.text);
        });
        suite.test(name, "accepts the varg option", (runner) => {
            const result = this.tex.formula(runner, "$g v w y$", ["[varg]{" + name + "}"]);
            this.tex.clean(result, "varg");
            assert.equal(result.glyphs.length, 4);
        });
    }
}
