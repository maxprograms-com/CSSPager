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

const suite = new SpecSuite("tex-wasysym");
const tex = new TexRender();
const PLAIN = ["{wasysym}"];

const MATH = {
    Join: "\u2a1d\u22c8", Box: "\u25a1\u25fb", Diamond: "\u25c7\u22c4", leadsto: "\u2933\u21dd", sqsubset: "\u228f",
    sqsupset: "\u2290", lhd: "\u22b2\u25c1", unlhd: "\u22b4", LHD: "\u25c0\u25c2", rhd: "\u22b3\u25b7", unrhd: "\u22b5",
    RHD: "\u25b6\u25b8", apprle: "\u2272", apprge: "\u2273", wasypropto: "\u221d", invneg: "\u2310", ocircle: "\u25cb\u229a",
    logof: "\u2b32\u29c2\u2aaa\u27dc\u22b6", mho: "\u2127"
};

const TEXT = {
    male: "\u2642", female: "\u2640", cent: "\u00a2", wasyeuro: "\u20ac", euro: "\u20ac", currency: "\u00a4",
    phone: "\u260e\u260f\u2706", recorder: "\u2315", clock: "\u231a\u23f0\u2316\u{1f552}", lightning: "\u21af\u26a1",
    diameter: "\u2300\u00d8", invdiameter: "\u29b0\u2349\u2300", varangle: "\u2222", wasylozenge: "\u2311\u25ca\u29eb",
    kreuz: "\u2720\u2739\u271a", smiley: "\u263a", frownie: "\u2639", blacksmiley: "\u263b", sun: "\u263c", checked: "\u2713\u2714",
    bell: "\u237e\u{1f514}\u2407", ataribox: "\u2318\u{1f579}\u2338", permil: "\u2030", brokenvert: "\u00a6",
    wasytherefore: "\u2234", Bowtie: "\u22c8", agemO: "\u2127", wasyparagraph: "\u00b6\u204b", Paragraph: "\u00b6\u204b",
    wasycmd: "\u2318", applecmd: "\u2318", HF: "\u2248\u223f", VHF: "\u224b", AC: "\u223c\u223f", XBox: "\u2612",
    hexagon: "\u2b21", pentagon: "\u2b20", octagon: "\u2bc4\u{1f6d1}\u2b23", varhexagon: "\u2394\u2b22\u2b21",
    hexstar: "\u2736\u2721\u2735", varhexstar: "\u2737\u2736\u2734\u2733", davidsstar: "\u2721", eighthnote: "\u266a",
    quarternote: "\u2669", halfnote: "\u{1d15e}", fullnote: "\u{1d15d}", twonotes: "\u266b", Circle: "\u25cb\u25ef",
    CIRCLE: "\u25cf\u2b24", Leftcircle: "\u25d6\u25dd\u263d\u25d0\u2e26", LEFTCIRCLE: "\u25d6\u25d7", RIGHTCIRCLE: "\u25d7\u25d6",
    Rightcircle: "\u25d7\u263e\u25d1\u2e27", leftturn: "\u21ba\u27f2", rightturn: "\u21bb\u27f3", pointer: "\u25b9\u27a4\u25b7\u25ba",
    RIGHTarrow: "\u25b6\u25ba", LEFTarrow: "\u25c0\u25c4", UParrow: "\u25b2", DOWNarrow: "\u25bc", thorn: "\u00fe", Thorn: "\u00de",
    openo: "\u0254", inve: "\u0259\u01dd", vernal: "\u2648", ascnode: "\u260a", descnode: "\u260b", fullmoon: "\u25cb\u25ef",
    newmoon: "\u25cf\u2b24", leftmoon: "\u263e\u263d", rightmoon: "\u263d\u263e", astrosun: "\u2299", mercury: "\u263f",
    venus: "\u2640", earth: "\u2641\u{1f728}", mars: "\u2642", jupiter: "\u2643", saturn: "\u2644", uranus: "\u2645\u26e2",
    neptune: "\u2646", pluto: "\u2647\u2bd3", aries: "\u2648", taurus: "\u2649", gemini: "\u264a", cancer: "\u264b", leo: "\u260a",
    virgo: "\u264d", libra: "\u264e", scorpio: "\u264f", sagittarius: "\u2650", capricornus: "\u2651", aquarius: "\u2652",
    pisces: "\u2653", conjunction: "\u260c", opposition: "\u260d", APLstar: "\u235f\u235f\u2606\u22c6", APLlog: "\u235f",
    APLbox: "\u2395", APLup: "\u234b\u2206\u25b3", APLdown: "\u2352\u25bd\u2207", APLinput: "\u235e",
    APLcomment: "\u235d", APLuparrowbox: "\u2350", APLdownarrowbox: "\u2357", APLleftarrowbox: "\u2347",
    APLrightarrowbox: "\u2348", longs: "\u017f", roundz: "\u0293\u007a\u01b6", photon: null, gluon: null, CheckedBox: null,
    LEFTcircle: null, RIGHTcircle: null, APLinv: null, notbackslash: null, notslash: null, APLminus: null, Square: null
};

suite.test("wasysym", "defines the math symbols", (runner) => {
    for (const [name, accepted] of Object.entries(MATH)) {
        const result = tex.formula(runner, "$\\" + name + "$", PLAIN);
        tex.clean(result, name);
        tex.symbol(result, accepted, "\\" + name);
    }
});

suite.test("wasysym", "defines the general, electrical, astronomical and APL symbols for text", (runner) => {
    for (const [name, accepted] of Object.entries(TEXT)) {
        const result = tex.formula(runner, "$\\mbox{\\" + name + "}$", PLAIN);
        tex.clean(result, name);
        if (accepted !== null) {
            tex.symbol(result, accepted, "\\" + name);
        }
    }
});

suite.test(["male", "Circle"], "also work in math mode", (runner) => {
    const result = tex.formula(runner, "$\\male\\Circle$", PLAIN);
    tex.clean(result, "math mode");
    assert.equal(result.glyphs.length, 2);
});

suite.test(["APLnot", "APLcirc", "APLvert"], "overlay their argument", (runner) => {
    for (const name of ["APLnot", "APLcirc", "APLvert"]) {
        const result = tex.formula(runner, "$\\mbox{\\" + name + "{O}}$", PLAIN);
        tex.clean(result, name);
        assert.equal(result.glyphs.length, 2, name);
        const [first, second] = result.glyphs;
        Expect.near(first.x + first.width / 2, second.x + second.width / 2, name + " centers", 1.5);
    }
});

suite.test(["notslash", "notbackslash"], "put a bar over a slash", (runner) => {
    const slash = tex.formula(runner, "$\\mbox{\\notslash}$", PLAIN);
    assert.equal(slash.glyphs.length, 2);
    assert.ok(slash.text.includes("/"), slash.text);
    const backslash = tex.formula(runner, "$\\mbox{\\notbackslash}$", PLAIN);
    assert.ok(backslash.text.includes("\\"), backslash.text);
});

suite.test(["lhd", "Join"], "space as binary operators and relations", (runner) => {
    const gap = (name) => {
        const glyphs = tex.formula(runner, "$1\\" + name + " 2$", PLAIN).glyphs;
        return glyphs[1].x - (glyphs[0].x + glyphs[0].width);
    };
    for (const name of ["lhd", "unlhd", "LHD", "rhd", "unrhd", "RHD", "ocircle"]) {
        Expect.near(gap(name) / gap("Join"), 0.8, name + " medium space against thick space", 0.08);
    }
});

suite.test("wasysym", "without option gives the version 1 integrals", (runner) => {
    const cases = [["varint", "\u222b"], ["iint", "\u222c"], ["iiint", "\u222d"], ["varoint", "\u222e"], ["oiint", "\u222f"]];
    for (const packages of [PLAIN, ["[compat1]{wasysym}"]]) {
        for (const [name, accepted] of cases) {
            const result = tex.formula(runner, "$\\" + name + "$", packages);
            tex.clean(result, name);
            tex.symbol(result, accepted, name);
        }
    }
});

suite.test("wasysym", "with the integrals option redefines the standard integrals", (runner) => {
    const cases = [["int", "\u222b"], ["iint", "\u222c"], ["iiint", "\u222d"], ["oint", "\u222e"], ["oiint", "\u222f"]];
    for (const packages of [["[integrals]{wasysym}"], ["[integrals]{wasysym}", "{amsmath}"], ["{amsmath}", "[integrals]{wasysym}"]]) {
        for (const [name, accepted] of cases) {
            const result = tex.formula(runner, "$\\" + name + "$", packages);
            tex.clean(result, name + " " + packages.join(" "));
            tex.symbol(result, accepted, name);
        }
    }
    tex.undefinedCommand(tex.formula(runner, "$\\varint$", ["[integrals]{wasysym}"]), "varint");
});

suite.test("wasysym", "with the nointegrals option adds no integrals", (runner) => {
    for (const name of ["varint", "iint", "iiint", "varoint", "oiint"]) {
        tex.undefinedCommand(tex.formula(runner, "$\\" + name + "$", ["[nointegrals]{wasysym}"]), name);
    }
    tex.clean(tex.formula(runner, "$\\int\\oint\\male$", ["[nointegrals]{wasysym}"]), "standard integrals");
});

suite.test("wasysym", "with the noeuro option keeps euro free", (runner) => {
    tex.undefinedCommand(tex.formula(runner, "$\\mbox{\\euro}$", ["[noeuro]{wasysym}"]), "euro");
    tex.symbol(tex.formula(runner, "$\\mbox{\\wasyeuro}$", ["[noeuro]{wasysym}"]), "\u20ac", "wasyeuro");
    const own = tex.formula(runner, "$\\euro$", ["[noeuro]{wasysym}"], "\\newcommand{\\euro}{E}\n");
    assert.equal(own.text, "E");
});

suite.test(["newint", "newamsint"], "warn that they are obsolete and turn the integrals on", (runner) => {
    for (const name of ["newint", "newamsint"]) {
        const result = tex.formula(runner, "$\\oint$", PLAIN, "\\" + name + "\n");
        assert.ok(result.warnings.some((warning) => warning.includes("obsolete")), name + ": " + JSON.stringify(result.warnings));
        assert.equal(result.text, "\u222e");
    }
});

suite.test("textwasy", "sets its argument in the wasy family", (runner) => {
    tex.clean(tex.formula(runner, "$\\mbox{\\textwasy{\\smiley}}$", PLAIN), "textwasy");
});

suite.test(["male", "Join"], "are undefined without the package", (runner) => {
    tex.undefinedCommand(tex.formula(runner, "$\\mbox{\\male}$"), "male");
    tex.undefinedCommand(tex.formula(runner, "$\\APLbox$"), "APLbox");
});
