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
import { GlyphDefinitions, LayoutTable, Substitution } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { Positioning } from "../support/Positioning.mjs";
import { ShapingProbe } from "../support/ShapingProbe.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RTL = "direction: rtl";
const [ZWNJ, ZWJ, CIRCLE, TIMES, NBSP] = [0x200c, 0x200d, 0x25cc, 0xd7, 0xa0];
const PRESENTATION = ["pres", "abvs", "blws", "psts", "calt"];
const INDIC = { dev2: 0x900, bng2: 0x980, gur2: 0xa00, gjr2: 0xa80, ory2: 0xb00, tml2: 0xb80, tel2: 0xc00, knd2: 0xc80, mlm2: 0xd00 };
const PREBASE = { dev2: [0x93f], bng2: [0x9bf, 0x9c7, 0x9c8], gur2: [0xa3f], gjr2: [0xabf], ory2: [0xb47], tml2: [0xbc6, 0xbc7, 0xbc8], mlm2: [0xd46, 0xd47, 0xd48] };
const PROHIBITED = { sinh: [[0xd85, 0xdcf, 0xdd0, 0xdd1], [0xd8b, 0xddf], [0xd8d, 0xdd8], [0xd8f, 0xddf], [0xd91, 0xdca, 0xdd9, 0xdda, 0xddc, 0xddd, 0xdde], [0xd94, 0xddf]],
    brah: [[0x11005, 0x11038], [0x1100b, 0x1103e], [0x1100f, 0x11042]], takr: [[0x11680, 0x116ad, 0x116b4, 0x116b5], [0x11686, 0x116b2]],
    khoj: [[0x11200, 0x1122c, 0x11231, 0x11233], [0x11206, 0x1122c], [0x11240, 0x1122e]], sind: [[0x112b0, 0x112e0, 0x112e5, 0x112e6, 0x112e7, 0x112e8]],
    tirh: [[0x11481, 0x114b0], [0x1148b, 0x114ba], [0x1148d, 0x114ba], [0x114aa, 0x114b5, 0x114b6]],
    modi: [[0x11600, 0x11639, 0x1163a], [0x11601, 0x11639, 0x1163a]] };
const LANGUAGE_SYSTEMS = { "arab": [0x628, "ar ARA, bal BLI, bft BLT, ber BBR, brh BRH, fa FAR, ff FUL, ha HAU, hno HND, kr KNR, ks KSH, khw KHW, ku KUR, lbj LDK, ms MLY,"
        + " mnk MND, ps PAS, pa PAN, skr SRK, sd SND, so SML, sw SWK, ur URD, ug UYG"],
    "hebr": [0x5d0, "he IWR, lad JUD, yi JII"], "syrc": [0x712, "syr SYR"], "thaa": [0x780, "dv DIV"], "thai": [0xe01, "kdt KUY, pi PAL, sa SAN, th THA"],
    "lao ": [0xe81, "lo LAO"], "khmr": [0x1780, "km KHM"], "tibt": [0xf40, "bo TIB, sa SAN, tsj TSJ, xkf XKF, kjz KJZ, bft BLT, dz DZN"],
    "hang": [0xac00, "ko KOR"], "java": [0xa98f, "jv JAV, sa SAN, su SUN, sas SAS"], "bugi": [0x1a00, "bug BUG, mak MKR, mdr MDR"],
    "mym2": [0x1000, "rki ARK, my BRM, mnw MON, kar KRN, cnh QIN, shn SHN, pll PLG, sa SAN, pi PAL"], "sinh": [0xd9a, "si SNH, pi PAL, sa SAN"],
    "dev2": [0x915, "hi HIN, ks KSH, kok KOK, mr MAR, ne NEP, sa SAN, sd SND"], "bng2": [0x995, "as ASM, bn BEN, mni MNI"], "gjr2": [0xa95, "gu GUJ"],
    "gur2": [0xa15, "pa PAN"], "ory2": [0xb15, "sat SAT, kxu KUI, sa SAN"], "tml2": [0xb95, "ta TAM"], "tel2": [0xc15, "te TEL"], "knd2": [0xc95, "kn KAN"],
    "mlm2": [0xd15, "ml MAL"], "latn": [0x41, "fo FOS, vls FLE, br BRE, ca CAT, fy FRI, kl GRN, la LAT, mt MTS, pro PRO, rm RMS, rom ROY"],
    "cyrl": [0x416, "ru RUS"], "grek": [0x391, "cop COP, el ELL"], "armn": [0x531, "hy HYE"], "geor": [0x10d0, "ka KAT"] };

class IndicCases {
    letters(script) {
        // The blocks of these scripts have the same letters in the same places.
        const base = INDIC[script];
        return { KA: base + 0x15, TA: base + 0x24, YA: base + 0x2f, RA: base + 0x30, H: base + 0x4d, ANUSVARA: base + 2 };
    }

    parts(code) {
        return [...String.fromCodePoint(code).normalize("NFD")].map((character) => character.codePointAt(0));
    }
}

const suite = new SpecSuite("opentype-shaping");
const probe = new ShapingProbe();
const indic = new IndicCases();

suite.test("Thai, Lao", "split the vowel AM and put its ring on the consonant, below a tone mark", (runner) => {
    for (const [script, KO, AM, RING, AA, TONE] of [["thai", 0xe01, 0xe33, 0xe4d, 0xe32, 0xe48], ["lao ", 0xe81, 0xeb3, 0xecd, 0xeb2, 0xec8]]) {
        probe.check(runner, script, (glyph) => [["ccmp", Substitution.multiple({ [glyph(AM)]: [glyph(RING), glyph(AA)] })]],
            [["alone", [KO, AM], [KO, RING, AA]], ["with a tone mark", [KO, TONE, AM], [KO, RING, TONE, AA]]]);
    }
});

suite.test("Thai, Lao", "place the ring of AM with mark and the tone mark over it with mkmk", (runner) => {
    for (const [script, KO, AM, RING, AA, TONE] of [["thai", 0xe01, 0xe33, 0xe4d, 0xe32, 0xe48], ["lao ", 0xe81, 0xeb3, 0xecd, 0xeb2, 0xec8]]) {
        // The glyphs 1 to 5 are the consonant, AM, the ring, AA and the tone mark; their widths are 35, 40, 45, 50 and 55 pixels.
        const codes = probe.codes(KO, AM, RING, AA, TONE);
        const font = probe.font(script, codes, {
            features: [["ccmp", Substitution.multiple({ 2: [3, 4] })]],
            positions: [["mark", Positioning.marks(4, { 3: [0, [0, 0]] }, { 1: [[175, 300]] }, 1)], ["mkmk", Positioning.marks(6, { 5: [0, [0, 0]] }, { 3: [[0, 200]] }, 1)]],
            tables: { "GDEF": GlyphDefinitions.build({ classes: { 1: 1, 3: 3, 4: 1, 5: 3 } }) }
        });
        const [found] = probe.lines(runner, font, [[KO, TONE, AM]]);
        const place = (width) => found.find((glyph) => Math.abs(glyph.width - width) < 0.5) ?? assert.fail(script + " has no glyph " + width + "px wide");
        Expect.near(place(45).x - place(35).x, 17.5, script + " ring, across");
        Expect.near(place(35).y - place(45).y, 30, script + " ring, up");
        Expect.near(place(35).y - place(55).y, 50, script + " tone mark, up");
        Expect.near(place(50).x - place(35).x, 35, script + " AA follows the consonant");
    }
});

suite.test("Arabic", "applies the features in the order of the specification", (runner) => {
    probe.chain(runner, "arab", 0x628, [["ccmp"], ["isol"], ["rlig"], ["rclt"], ["calt"], ["liga"], ["mset"]], RTL);
});

suite.test("Syriac", "applies the features in the order of the specification", (runner) => {
    probe.chain(runner, "syrc", 0x712, [["ccmp"], ["isol"], ["rlig"], ["calt"], ["liga"]], RTL);
});

suite.test("Arabic", "puts on a dotted circle the marks without a base and those that do not go together", (runner) => {
    // The fatha belongs to no script of its own, so a letter before it makes the text Arabic.
    probe.circles(runner, "arab", [["fatha", [0x628, 0x64e], 0], ["shadda and fatha", [0x628, 0x651, 0x64e], 0], ["on a space", [0x628, 0x20, 0x64e], 1],
        ["two fathas", [0x628, 0x64e, 0x64e], 1], ["fatha and kasra", [0x628, 0x64e, 0x650], 1],
        ["on a space with a joiner", [0x20, ZWJ, 0x64e], 0]], RTL + "; white-space: pre");
});

suite.test("Hebrew", "puts on a dotted circle the marks without a base and those that do not go together", (runner) => {
    probe.circles(runner, "hebr", [["sheva", [0x5d0, 0x5b0], 0], ["shin with dot, dagesh and qamats", [0x5e9, 0x5c1, 0x5bc, 0x5b8], 0], ["no base", [0x5b0], 1],
        ["two vowels", [0x5d0, 0x5b0, 0x5b4], 1], ["shin dot on alef", [0x5d0, 0x5c1], 1]], RTL);
});

suite.test("Syriac, Thaana", "put on a dotted circle the marks without a base and those that do not go together", (runner) => {
    probe.circles(runner, "syrc", [["pthaha", [0x712, 0x730], 0], ["above and below", [0x712, 0x730, 0x731], 0], ["no base", [0x730], 1],
        ["two pthahas", [0x712, 0x730, 0x730], 1]], RTL);
    probe.circles(runner, "thaa", [["fili", [0x780, 0x7a6], 0], ["no base", [0x7a6], 1], ["two filis", [0x780, 0x7a6, 0x7a7], 1]], RTL);
});

suite.test("Thai, Lao", "put on a dotted circle the marks without a base and those that do not go together", (runner) => {
    probe.circles(runner, "thai", [["vowel and tone", [0xe01, 0xe34, 0xe48], 0], ["no base", [0xe48], 1], ["two vowels above", [0xe01, 0xe34, 0xe35], 1],
        ["two tones", [0xe01, 0xe48, 0xe49], 1]]);
    probe.circles(runner, "lao ", [["vowel and tone", [0xe81, 0xeb4, 0xec8], 0], ["no base", [0xec8], 1], ["two vowels above", [0xe81, 0xeb4, 0xeb5], 1],
        ["two tones", [0xe81, 0xec8, 0xec9], 1]]);
});

suite.test("Khmer", "gives each subscript its place around the base", (runner) => {
    const [KA, KHA, YO, RO, COENG] = [0x1780, 0x1781, 0x1799, 0x179a, 0x17d2];
    probe.check(runner, "khmr", (glyph) => [["pstf", Substitution.ligature({ [glyph(COENG)]: [[42, glyph(YO)]] })],
        ["blwf", Substitution.ligature({ [glyph(COENG)]: [[41, glyph(KHA)]] })], ["pref", Substitution.ligature({ [glyph(COENG)]: [[40, glyph(RO)]] })]],
        [["type 1, below", [KA, COENG, KHA], [KA, 41]], ["type 2, before", [KA, COENG, RO], [40, KA]], ["type 3, after", [KA, COENG, YO], [KA, 42]],
            ["types 1 and 2", [KA, COENG, KHA, COENG, RO], [40, KA, 41]]]);
});

suite.test("Khmer", "puts the vowels before the base and splits those with two pieces", (runner) => {
    const [KA, E] = [0x1780, 0x17c1];
    const split = [0x17bf, 0x17c0, 0x17c4, 0x17c5];
    probe.check(runner, "khmr", (glyph) => [["pstf", Substitution.single(Object.fromEntries(split.map((code, i) => [glyph(code), 40 + i])))],
        ["abvf", Substitution.single({ [glyph(0x17be)]: 50 })]],
        [...[E, 0x17c2, 0x17c3].map((code) => ["U+" + code.toString(16), [KA, code], [code, KA]]),
            ...split.map((code, i) => ["U+" + code.toString(16), [KA, code], [E, KA, 40 + i]]), ["U+17be", [KA, 0x17be], [E, KA, 50]]]);
});

suite.test("Khmer", "gives a register shifter its form below the base when a vowel follows above", (runner) => {
    const [NGO, SA, MUUSIKATOAN, TRIISAP] = [0x1784, 0x179f, 0x17c9, 0x17ca];
    probe.check(runner, "khmr", (glyph) => [["blwf", Substitution.single({ [glyph(MUUSIKATOAN)]: 40, [glyph(TRIISAP)]: 41 })]],
        [["the word for to eat", [SA, TRIISAP, 0x17b8], [SA, 41, 0x17b8]], ["the first of sulky", [NGO, MUUSIKATOAN, 0x17b7], [NGO, 40, 0x17b7]],
            ["the second of sulky", [NGO, MUUSIKATOAN, 0x1780], [NGO, MUUSIKATOAN, 0x1780]],
            ["held above by a non-joiner", [SA, TRIISAP, ZWNJ, 0x17b8], [SA, TRIISAP, 0x17b8]]]);
});

suite.test("Khmer", "starts a new cluster on a dotted circle when a syllable is not valid", (runner) => {
    const [KA, KHA, KHO, COENG, AA] = [0x1780, 0x1781, 0x1783, 0x17d2, 0x17b6];
    probe.circles(runner, "khmr", [["one vowel", [KA, AA], 0], ["two subscripts", [KA, COENG, KHA, COENG, KHO], 0], ["no base", [AA], 1],
        ["two vowels", [KA, AA, AA], 1], ["three subscripts", [KA, COENG, KHA, COENG, KHA, COENG, KHA], 1],
        ["type 3 before type 1", [KA, COENG, KHO, COENG, KHA], 1]]);
});

suite.test("Khmer, Myanmar", "apply all the presentation features by default", (runner) => {
    probe.chain(runner, "khmr", 0x1780, [["pres", "blws", "abvs", "psts", "clig"]]);
    probe.chain(runner, "mym2", 0x1000, [["pres", "abvs", "blws", "psts"]]);
});

suite.test("Myanmar", "reorders the example of the specification", (runner) => {
    probe.check(runner, "mym2", [["test", Substitution.single({ 79: 78 })]], [["pathological example",
        [0x1004, 0x103a, 0x1039, 0x1000, 0x1039, 0x1000, 0x103b, 0x103c, 0x103d, 0x1031, 0x1031, 0x102d, 0x102f, 0x1036, 0x102c, 0x1036],
        [0x1031, 0x1031, 0x103c, 0x1000, 0x1004, 0x103a, 0x1039, 0x1039, 0x1000, 0x103b, 0x103d, 0x102d, 0x1036, 0x102f, 0x102c, 0x1036]],
        ["medial ra", [0x1000, 0x103c], [0x103c, 0x1000]], ["vowel e", [0x1000, 0x1031], [0x1031, 0x1000]],
        ["anusvara after a vowel below", [0x1000, 0x102f, 0x1036], [0x1000, 0x1036, 0x102f]]]);
});

suite.test("Myanmar", "applies the features of the basic forms", (runner) => {
    const [NGA, KA, ASAT, VIRAMA, RA, TALL] = [0x1004, 0x1000, 0x103a, 0x1039, 0x103c, 0x102b];
    probe.check(runner, "mym2", (glyph) => [["pstf", Substitution.ligature({ [glyph(TALL)]: [[43, glyph(ASAT)]] })],
        ["blwf", Substitution.ligature({ [glyph(VIRAMA)]: [[42, glyph(KA)]] })], ["pref", Substitution.single({ [glyph(RA)]: 41 })],
        ["rphf", Substitution.ligature({ [glyph(NGA)]: [[40, glyph(ASAT), glyph(VIRAMA)]] })]],
        [["kinzi", [NGA, ASAT, VIRAMA, KA], [KA, 40]], ["medial ra", [KA, RA], [41, KA]], ["stacked consonant", [KA, VIRAMA, KA], [KA, 42]],
            ["tall aa and asat", [KA, TALL, ASAT], [KA, 43]]]);
});

suite.test("Universal Shaping Engine", "applies the features in its stages", (runner) => {
    const stages = [["ccmp", "nukt", "akhn"], ["rkrf", "abvf", "blwf", "half", "pstf", "vatu", "cjct"],
        ["abvs", "blws", "calt", "clig", "haln", "liga", "pres", "psts", "rclt", "rlig"]];
    for (const [script, letter] of [["java", 0xa98f], ["tibt", 0xf40], ["sinh", 0xd9a], ["bugi", 0x1a00]]) {
        probe.chain(runner, script, letter, stages);
    }
});

suite.test("Universal Shaping Engine", "reorders the reph, the forms of pref and the vowels before the base", (runner) => {
    const [KA, GA, RA, H, TALING, CAKRA] = [0xa98f, 0xa992, 0xa9ab, 0xa9c0, 0xa9ba, 0xa9bf];
    probe.check(runner, "java", (glyph) => [["pref", Substitution.single({ [glyph(CAKRA)]: 41 })],
        ["rphf", Substitution.ligature({ [glyph(RA)]: [[40, glyph(H)]] })]],
        [["rphf", [RA, H, KA], [KA, 40]], ["vowel", [KA, TALING], [TALING, KA]], ["two vowels", [KA, TALING, TALING], [TALING, TALING, KA]],
            ["pref", [KA, CAKRA], [41, KA]], ["pref and vowel", [KA, CAKRA, TALING], [TALING, 41, KA]],
            ["not past an explicit virama", [RA, H, KA, H, GA, TALING], [KA, 40, H, TALING, GA]]]);
    probe.check(runner, "bugi", [["test", Substitution.single({ 79: 78 })]], [["the example of Buginese", [0x1a00, 0x1a19, 0x1a19, 0x1a17], [0x1a19, 0x1a19, 0x1a00, 0x1a17]]]);
    probe.check(runner, "kawi", [["test", Substitution.single({ 79: 78 })]], [["character of class R", [0x11f02, 0x11f12], [0x11f12, 0x11f02]]]);
});

suite.test("Universal Shaping Engine", "splits vowels in all their parts", (runner) => {
    const none = [["test", Substitution.single({ 79: 78 })]];
    probe.check(runner, "sinh", none, [0xdda, 0xddc, 0xddd, 0xdde].map((code) => {
        const [first, ...rest] = indic.parts(code);
        return ["U+" + code.toString(16), [0xd9a, code], [first, 0xd9a, ...rest]];
    }));
    probe.check(runner, "krai", none, [["U+16d6a", [0x16d43, 0x16d6a], [0x16d43, 0x16d63, 0x16d67, 0x16d67]]]);
});

suite.test("Universal Shaping Engine", "puts each mark without a base on a dotted circle of its own", (runner) => {
    const MARK = 0xa9b4;
    probe.circles(runner, "java", [["on a letter", [0xa98f, MARK], 0], ["alone", [MARK], 1], ["two marks", [MARK, MARK], 2], ["on a generic base", [TIMES, MARK], 0],
        ["on a circle of the text", [CIRCLE, MARK], 1]]);
    probe.circles(runner, "tibt", [["on a letter", [0xf40, 0xf72], 0], ["alone", [0xf72], 1]]);
});

suite.test("Universal Shaping Engine", "follows the order of the standard cluster and accepts the generic bases", (runner) => {
    const [KA, H, ABOVE, BELOW, SIGN, CGJ] = [0xa98f, 0xa9c0, 0xa9b6, 0xa9b8, 0xa980, 0x34f];
    probe.circles(runner, "java", [["vowel above, then below", [KA, ABOVE, BELOW], 0], ["vowel below, then above", [KA, BELOW, ABOVE], 1],
        ["vowel, then its modifier", [KA, ABOVE, SIGN], 0], ["modifier, then a vowel", [KA, SIGN, ABOVE], 1], ["vowel on a stack", [KA, H, KA, ABOVE], 0],
        ["vowel after a final virama", [KA, H, ABOVE], 1], ["over a grapheme joiner", [KA, CGJ, ABOVE], 0], ["over a non-joiner", [KA, ZWNJ, ABOVE], 0],
        ["over a joiner", [KA, ZWJ, ABOVE], 0],
        ...[NBSP, 0x2012, 0x2013, 0x2014, 0x2015, 0x2022, 0x25fb, 0x25fc, 0x25fd, 0x25fe].map((base) => ["on U+" + base.toString(16), [base, ABOVE], 0])]);
});

suite.test("Universal Shaping Engine", "separates the vowel signs of the prohibited sequences from their letters", (runner) => {
    for (const [script, rows] of Object.entries(PROHIBITED)) {
        // Each row of IndicShapingInvalidCluster.txt has a letter and the signs it does not take.
        // Vowels are validated after they are decomposed, and each mark without a base has a circle of its own.
        const items = rows.flatMap(([letter, ...signs]) => signs.map((sign) => ["U+" + letter.toString(16) + " U+" + sign.toString(16), [letter, sign], indic.parts(sign).length]));
        probe.circles(runner, script, items, "", rows.flat().flatMap((code) => indic.parts(code)));
    }
    const [KA, AA] = [0x11208, 0x1122c];
    probe.circles(runner, "khoj", [["AA and E", [KA, AA, 0x11230], 1], ["AA and AI", [KA, AA, 0x11231], 1]]);
});

suite.test("Universal Shaping Engine", "makes one reph and moves one form of pref in each cluster", (runner) => {
    const [KA, GA, RA, H] = [0xa98f, 0xa992, 0xa9ab, 0xa9c0];
    probe.check(runner, "java", (glyph) => [["rphf", Substitution.ligature({ [glyph(RA)]: [[40, glyph(H)]] })], ["pref", Substitution.ligature({ [glyph(H)]: [[41, glyph(GA)]] })]],
        [["two times ra and virama", [RA, H, RA, H, KA], [RA, 40, H, KA]], ["two forms of pref", [KA, H, GA, H, GA], [41, KA, 41]]]);
});

suite.test("Universal Shaping Engine", "puts the vowel modifiers of the left side before all the rest", (runner) => {
    const [KA, SUBJOINED, VOWEL, NYIN_DO, KANG] = [0x1c00, 0x1c25, 0x1c27, 0x1c34, 0x1c35];
    probe.check(runner, "lepc", (glyph) => [["pref", Substitution.single({ [glyph(SUBJOINED)]: 41 })]],
        [["nyin-do", [KA, NYIN_DO], [NYIN_DO, KA]], ["kang", [KA, KANG], [KANG, KA]], ["with a vowel", [KA, VOWEL, KANG], [KANG, VOWEL, KA]],
            ["with pref and a vowel", [KA, SUBJOINED, VOWEL, KANG], [KANG, VOWEL, 41, KA]]]);
});

suite.test("Universal Shaping Engine", "makes clusters of Brahmi numbers with the number joiner", (runner) => {
    const [KA, ONE, HUNDRED, JOINER] = [0x11013, 0x11052, 0x11064, 0x1107f];
    probe.circles(runner, "brah", [["two numbers", [HUNDRED, JOINER, ONE], 0], ["three numbers", [HUNDRED, JOINER, ONE, JOINER, ONE], 0], ["at the end", [HUNDRED, JOINER], 0],
        ["alone", [JOINER], 1], ["after a letter", [KA, JOINER], 1]]);
    // The features of the first group work inside one cluster only.
    probe.check(runner, "brah", (glyph) => [["ccmp", Substitution.ligature({ [glyph(HUNDRED)]: [[40, glyph(JOINER), glyph(ONE)], [41, glyph(ONE)]], [glyph(JOINER)]: [[42, glyph(KA)]] })]],
        [["joined", [HUNDRED, JOINER, ONE], [40]], ["not joined", [HUNDRED, ONE], [HUNDRED, ONE]], ["joiner and letter", [ONE, JOINER, KA], [ONE, JOINER, KA]]]);
});

suite.test("Universal Shaping Engine", "makes clusters of hieroglyphs with joiners and segments", (runner) => {
    const [A1, A2, JOINER, BEGIN, END] = [0x13000, 0x13001, 0x13430, 0x13437, 0x13438];
    const [OPEN, CLOSE] = [0x5b, 0x5d];
    probe.check(runner, "egyp", (glyph) => [["ccmp", Substitution.ligature({
        [glyph(A1)]: [[45, glyph(JOINER), glyph(OPEN), glyph(A2), glyph(CLOSE)], [40, glyph(JOINER), glyph(A2)], [43, glyph(JOINER)], [44, glyph(A2)]],
        [glyph(BEGIN)]: [[42, glyph(BEGIN), glyph(A2), glyph(END), glyph(END)], [41, glyph(A2), glyph(JOINER), glyph(A1), glyph(END)]]
    })]], [["joined", [A1, JOINER, A2], [40]], ["segment", [BEGIN, A2, JOINER, A1, END], [41]], ["nested segments", [BEGIN, BEGIN, A2, END, END], [42]],
        ["ended by a joiner", [A1, JOINER], [43]], ["not joined", [A1, A2], [A1, A2]], ["brackets", [A1, JOINER, OPEN, A2, CLOSE], [45]]]);
});

suite.test("Universal Shaping Engine", "takes one mirror sign and one modifier after a hieroglyph, in that order", (runner) => {
    const [A1, MIRROR, DAMAGED] = [0x13000, 0x13440, 0x13447];
    probe.circles(runner, "egyp", [["mirror", [A1, MIRROR], 0], ["modifier", [A1, DAMAGED], 0], ["both", [A1, MIRROR, DAMAGED], 0], ["wrong order", [A1, DAMAGED, MIRROR], 1],
        ["two mirror signs", [A1, MIRROR, MIRROR], 1], ["mirror alone", [MIRROR], 1], ["modifier alone", [DAMAGED], 1]]);
});

suite.test("Myanmar, Sinhala", "put on a dotted circle the marks without a base", (runner) => {
    const [NGA, KA, ASAT, VIRAMA, YA, VOWEL] = [0x1004, 0x1000, 0x103a, 0x1039, 0x103b, 0x102d];
    probe.circles(runner, "mym2", [["on a letter", [KA, YA, VOWEL], 0], ["alone", [VOWEL], 1], ["two medials ya", [KA, YA, YA], 1], ["kinzi", [NGA, ASAT, VIRAMA, KA], 0],
        ["kinzi without a base", [NGA, ASAT, VIRAMA], 1]]);
    probe.circles(runner, "sinh", [["on a letter", [0xd9a, 0xdd2], 0], ["alone", [0xdd2], 1], ["two marks", [0xdd2, 0xdd2], 2]]);
});

suite.test("Universal Shaping Engine", "gives joining letters their forms by position", (runner) => {
    const PHAGS_KA = 0xa840;
    probe.check(runner, "phag", [["isol", Substitution.single({ 1: 43 })], ["init", Substitution.single({ 1: 40 })], ["medi", Substitution.single({ 1: 41 })],
        ["fina", Substitution.single({ 1: 42 })]], [["alone", [PHAGS_KA], [43]], ["three", [PHAGS_KA, PHAGS_KA, PHAGS_KA], [40, 41, 42]]]);
});

suite.test("Universal Shaping Engine", "takes the width of a mark away and dist gives it back", (runner) => {
    const [KA, MARK] = [0xa98f, 0xa9b6];
    const step = (positions) => {
        const font = probe.font("java", probe.codes(KA, MARK), { positions, tables: { "GDEF": GlyphDefinitions.build({ classes: { 1: 1, 2: 3 } }) } });
        const [found] = probe.lines(runner, font, [[KA, MARK, KA]]);
        const bases = found.filter((glyph) => Math.abs(glyph.width - 35) < 0.5);
        assert.equal(bases.length, 2, "both letters are painted");
        return bases[1].x - bases[0].x;
    };
    Expect.near(step([]), 35, "the mark takes no room");
    Expect.near(step([["dist", Positioning.single([2], { xAdvance: 200 })]]), 55, "with 200 units from dist");
});

suite.test("Sinhala", "forms the ligatures, repaya, rakaaraansaya and yansaya of the examples", (runner) => {
    const [KA, VA, RA, YA, H] = [0xd9a, 0xdc0, 0xdbb, 0xdba, 0xdca];
    probe.check(runner, "sinh", (glyph) => [["akhn", Substitution.ligature({ [glyph(KA)]: [[40, glyph(H), glyph(ZWJ), glyph(VA)], [41, glyph(ZWJ), glyph(H), glyph(KA)]] })],
        ["rphf", Substitution.ligature({ [glyph(RA)]: [[42, glyph(H), glyph(ZWJ)]] })],
        ["vatu", Substitution.ligature({ [glyph(H)]: [[43, glyph(ZWJ), glyph(RA)], [44, glyph(ZWJ), glyph(YA)]] })]],
        [["ligature", [KA, H, ZWJ, VA], [40]], ["touching letters", [KA, ZWJ, H, KA], [41]], ["repaya", [RA, H, ZWJ, KA], [KA, 42]],
            ["rakaaraansaya", [KA, H, ZWJ, RA], [KA, 43]], ["yansaya", [KA, H, ZWJ, YA], [KA, 44]]]);
});

suite.test("Indic scripts", "apply the features in the order of the specifications", (runner) => {
    for (const script of Object.keys(INDIC)) {
        // The other basic features work only on certain consonants of a syllable, and Tamil has no cjct.
        const basic = script === "tml2" ? [["nukt"], ["akhn"]] : [["nukt"], ["akhn"], ["cjct"]];
        probe.chain(runner, script, indic.letters(script).KA, [...basic, PRESENTATION]);
    }
});

suite.test("Indic scripts", "put the vowels before the base and split those with several parts", (runner) => {
    const split = { bng2: [0x9cb, 0x9cc], ory2: [0xb48, 0xb4b, 0xb4c], tml2: [0xbca, 0xbcb, 0xbcc], mlm2: [0xd4a, 0xd4b, 0xd4c] };
    const none = [["test", Substitution.single({ 79: 78 })]];
    for (const [script, vowels] of Object.entries(PREBASE)) {
        const { KA } = indic.letters(script);
        probe.check(runner, script, none, [...vowels.map((code) => ["U+" + code.toString(16), [KA, code], [code, KA]]),
            ...(split[script] ?? []).map((code) => {
                const [first, ...rest] = indic.parts(code);
                return ["U+" + code.toString(16), [KA, code], [first, KA, ...rest]];
            })]);
    }
    for (const [script, vowels] of [["tel2", [0xc48]], ["knd2", [0xcc0, 0xcc7, 0xcc8, 0xcca, 0xccb]]]) {
        const { KA } = indic.letters(script);
        probe.check(runner, script, none, vowels.map((code) => ["U+" + code.toString(16), [KA, code], [KA, ...indic.parts(code)]]));
    }
});

suite.test("Indic scripts", "place a vowel before the half forms, or after the last halant that stays", (runner) => {
    for (const [script, [VOWEL]] of Object.entries(PREBASE)) {
        const { KA, TA, H } = indic.letters(script);
        probe.check(runner, script, [["test", Substitution.single({ 79: 78 })]], [["halant that stays", [KA, H, TA, VOWEL], [KA, H, VOWEL, TA]]]);
        // Odia has no half feature, and the vowels of Tamil and Malayalam are of the class BeforeMain, not of BeforeHalf.
        if (script !== "ory2") {
            const half = ["tml2", "mlm2"].includes(script) ? [40, VOWEL, TA] : [VOWEL, 40, TA];
            probe.check(runner, script, (glyph) => [["half", Substitution.ligature({ [glyph(KA)]: [[40, glyph(H)]] })]],
                [["half form", [KA, H, TA, VOWEL], half],["non-joiner", [KA, H, ZWNJ, TA, VOWEL], [KA, H, VOWEL, TA]]]);
        }
    }
});

suite.test("Devanagari, Bengali, Gujarati", "place the reph and the vowel as the introduction shows", (runner) => {
    for (const script of ["dev2", "bng2", "gjr2"]) {
        const { KA, RA, H } = indic.letters(script);
        const [DA, [VOWEL]] = [INDIC[script] + 0x26, PREBASE[script]];
        const reph = (glyph) => ["rphf", Substitution.ligature({ [glyph(RA)]: [[40, glyph(H)]] })];
        probe.check(runner, script, (glyph) => [reph(glyph), ["half", Substitution.ligature({ [glyph(DA)]: [[41, glyph(H)]] })]],
            [["option 1, da has a half form", [RA, H, DA, H, KA, VOWEL], [VOWEL, 41, KA, 40]]]);
        probe.check(runner, script, (glyph) => [reph(glyph)], [["option 2, da has none", [RA, H, DA, H, KA, VOWEL], [DA, H, 40, VOWEL, KA]]]);
    }
});

suite.test("Indic scripts", "place the reph by the class of each script", (runner) => {
    // A reph is after the main consonant, before the forms below, after them or after the forms that follow the base.
    const order = { dev2: "below reph", gjr2: "below reph", bng2: "below reph", gur2: "reph below", ory2: "reph below", tel2: "below reph", knd2: "below reph" };
    for (const [script, places] of Object.entries(order)) {
        const { KA, RA, H } = indic.letters(script);
        // In Devanagari and Gujarati only ra has a form below the base.
        const LOW = ["dev2", "gjr2"].includes(script) ? RA : INDIC[script] + 0x24;
        const forms = places === "reph below" ? [40, 41] : [41, 40];
        probe.check(runner, script, (glyph) => [["rphf", Substitution.ligature({ [glyph(RA)]: [[40, glyph(H)]] })],
            ["blwf", Substitution.ligature({ [glyph(H)]: [[41, glyph(LOW)]] })]],
            [["with a form below", [RA, H, KA, H, LOW], [KA, ...forms]], ["alone", [RA, H, KA], [KA, 40]]]);
    }
    const { KA, YA, RA, H } = indic.letters("mlm2");
    probe.check(runner, "mlm2", (glyph) => [["rphf", Substitution.ligature({ [glyph(RA)]: [[40, glyph(H)]] })],
        ["pstf", Substitution.ligature({ [glyph(H)]: [[41, glyph(YA)]] })]], [["Malayalam, with a form after the base", [RA, H, KA, H, YA], [KA, 40, 41]]]);
    for (const script of ["dev2", "bng2", "gjr2"]) {
        const letters = indic.letters(script);
        probe.check(runner, script, (glyph) => [["rphf", Substitution.ligature({ [glyph(letters.RA)]: [[40, glyph(letters.H)]] })]],
            [["before a sign", [letters.RA, letters.H, letters.KA, letters.ANUSVARA], [letters.KA, 40, letters.ANUSVARA]]]);
    }
});

suite.test("Indic scripts", "place the reph before or after the vowel signs", (runner) => {
    // Devanagari and Gujarati contradict themselves here. Their examples of abvs, with the matra before the reph, agree with the version of 2001.
    const orders = { dev2: [[[0x93e], [0x93e, 40]], [[0x940], [0x940, 40]], [[0x947], [0x947, 40]], [[0x940, 0x902], [0x940, 40, 0x902]]],
        gjr2: [[[0xabe], [0xabe, 40]], [[0xac0], [0xac0, 40]], [[0xac7], [0xac7, 40]], [[0xac0, 0xa82], [0xac0, 40, 0xa82]]],
        bng2: [[[0x9be], [40, 0x9be]], [[0x9c0], [40, 0x9c0]], [[0x9c1], [0x9c1, 40]], [[0x981], [40, 0x981]]],
        gur2: [[[0xa3e], [40, 0xa3e]], [[0xa40], [40, 0xa40]], [[0xa41], [40, 0xa41]]],
        ory2: [[[0xb3e], [40, 0xb3e]], [[0xb3f, 0xb01], [0xb3f, 40, 0xb01]]],
        tml2: [[[0xbbe], [0xbbe, 40]]], tel2: [[[0xc3e], [0xc3e, 40]], [[0xc3f], [0xc3f, 40]]],
        knd2: [[[0xcbe], [0xcbe, 40]], [[0xcbf], [0xcbf, 40]], [[0xc82], [40, 0xc82]]], mlm2: [[[0xd3e], [40, 0xd3e]], [[0xd3f], [40, 0xd3f]]] };
    const name = (signs) => signs.map((code) => "U+" + code.toString(16)).join(" ");
    for (const [script, items] of Object.entries(orders)) {
        const { KA, RA, H } = indic.letters(script);
        probe.check(runner, script, (glyph) => [["rphf", Substitution.ligature({ [glyph(RA)]: [[40, glyph(H)]] })]],
            items.map(([signs, expected]) => [name(signs), [RA, H, KA, ...signs], [KA, ...expected]]));
    }
    // The example of psts in Odia: reph, candrabindu and the second part of the vowel AU.
    const { KA, RA, H } = indic.letters("ory2");
    probe.check(runner, "ory2", (glyph) => [["rphf", Substitution.ligature({ [glyph(RA)]: [[40, glyph(H)]] })]],
        [["AU and candrabindu", [RA, H, KA, 0xb4c, 0xb01], [0xb47, KA, 40, 0xb01, 0xb57]]]);
});

suite.test("Indic scripts", "allow only one reph in a syllable", (runner) => {
    for (const script of Object.keys(INDIC)) {
        // The reph goes after the first halant that stays, or to the end where its class is AfterPostscript.
        const { KA, RA, H } = indic.letters(script);
        const expected = ["tml2", "tel2", "knd2"].includes(script) ? [RA, H, KA, 40] : [RA, H, 40, KA];
        probe.check(runner, script, (glyph) => [["rphf", Substitution.ligature({ [glyph(RA)]: [[40, glyph(H)]] })]], [["two times ra and halant", [RA, H, RA, H, KA], expected]]);
    }
});

suite.test("Indic scripts", "put a nukta before the halant or the vedic sign next to it", (runner) => {
    for (const script of ["dev2", "bng2", "gur2", "gjr2", "ory2", "tel2", "knd2"]) {
        const { KA, TA, H } = indic.letters(script);
        const NUKTA = INDIC[script] + 0x3c;
        probe.check(runner, script, [["test", Substitution.single({ 79: 78 })]], [["halant and nukta", [KA, H, NUKTA, TA], [KA, NUKTA, H, TA]]]);
    }
    const [KA, NUKTA, UDATTA] = [0x915, 0x93c, 0x951];
    probe.check(runner, "dev2", [["test", Substitution.single({ 79: 78 })]], [["udatta and nukta", [KA, UDATTA, NUKTA], [KA, NUKTA, UDATTA]]]);
});

suite.test("Odia", "gives no form below the base to a consonant with a nukta", (runner) => {
    const [KA, GHA, H, NUKTA] = [0xb15, 0xb18, 0xb4d, 0xb3c];
    // The nukta form is made first, and leaves blwf without the ka that it looks for.
    probe.check(runner, "ory2", (glyph) => [["blwf", Substitution.ligature({ [glyph(H)]: [[40, glyph(KA)]] })], ["nukt", Substitution.ligature({ [glyph(KA)]: [[41, glyph(NUKTA)]] })]],
        [["ka below", [GHA, H, KA], [GHA, 40]], ["ka with a nukta", [GHA, H, KA, NUKTA], [GHA, H, 41]]]);
});

suite.test("Tamil, Telugu, Kannada, Malayalam", "place the pre-base ra like a vowel before the base", (runner) => {
    for (const script of ["tml2", "tel2", "knd2", "mlm2"]) {
        const { KA, TA, RA, H } = indic.letters(script);
        const pref = (glyph) => ["pref", Substitution.ligature({ [glyph(H)]: [[40, glyph(RA)]] })];
        probe.check(runner, script, (glyph) => [pref(glyph)], [["one consonant", [KA, H, RA], [40, KA]], ["after a halant that stays", [KA, H, TA, H, RA], [KA, H, 40, TA]]]);
        probe.check(runner, script, (glyph) => [pref(glyph), ["half", Substitution.ligature({ [glyph(KA)]: [[41, glyph(H)]] })]],
            [["after a half form", [KA, H, TA, H, RA], [41, 40, TA]]]);
    }
});

suite.test("Indic scripts", "apply haln to a consonant without a half form, except in Odia and Telugu", (runner) => {
    for (const script of Object.keys(INDIC)) {
        const { KA, TA, H } = indic.letters(script);
        const expected = ["ory2", "tel2"].includes(script) ? [KA, H, TA] : [40, TA];
        probe.check(runner, script, (glyph) => [["haln", Substitution.ligature({ [glyph(KA)]: [[40, glyph(H)]] })]], [["ka, halant and ta", [KA, H, TA], expected]]);
    }
});

suite.test("Indic scripts", "show a form below the base alone after a no-break space and a joiner", (runner) => {
    for (const script of ["dev2", "bng2", "gur2", "gjr2", "ory2", "tel2", "knd2", "mlm2"]) {
        // The specifications use ra, ka in Telugu and la in Malayalam.
        const { KA, RA, H } = indic.letters(script);
        const LOW = { tel2: KA, mlm2: 0xd32 }[script] ?? RA;
        const [found] = probe.painted(runner, script, (glyph) => [["blwf", Substitution.ligature({ [glyph(H)]: [[40, glyph(LOW)]] })]], [[NBSP, ZWJ, H, LOW]]);
        assert.equal(found.at(-1), "40", script + " has the form");
        assert.ok(!found.includes("U+25CC"), script + " has no dotted circle");
    }
});

suite.test("Indic scripts", "show a vowel without a base, with a dotted circle or without it", (runner) => {
    for (const [script, [VOWEL]] of Object.entries({ ...PREBASE, tel2: [0xc3e], knd2: [0xcbe] })) {
        const [found] = probe.painted(runner, script, () => [], [[VOWEL]]);
        assert.deepEqual(found.filter((name) => name !== "U+25CC"), ["U+" + VOWEL.toString(16).toUpperCase()], script);
    }
});

suite.test("Indic scripts", "form no reph from a single consonant or before a joiner", (runner) => {
    for (const script of Object.keys(INDIC).filter((name) => name !== "gur2")) {
        // The specification of Gurmukhi has no rule on joiners after ra.
        const { KA, RA, H } = indic.letters(script);
        probe.check(runner, script, (glyph) => [["rphf", Substitution.ligature({ [glyph(RA)]: [[40, glyph(H)]] })]],
            [["single consonant", [RA, H], [RA, H]], ["joiner", [RA, H, ZWJ, KA], [RA, H, KA]], ["non-joiner", [RA, H, ZWNJ, KA], [RA, H, KA]]]);
    }
});

suite.test("Telugu, Kannada", "place the vowels between the base and the forms below it", (runner) => {
    for (const [script, VOWEL] of [["tel2", 0xc3e], ["tel2", 0xc3f], ["knd2", 0xcbe], ["knd2", 0xcbf]]) {
        const { KA, TA, H } = indic.letters(script);
        probe.check(runner, script, (glyph) => [["blwf", Substitution.ligature({ [glyph(H)]: [[40, glyph(TA)]] })]],
            [["U+" + VOWEL.toString(16), [KA, H, TA, VOWEL], [KA, VOWEL, 40]]]);
    }
});

suite.test("Devanagari, Bengali, Gujarati", "use joiners to choose between a ligature, a half form and a halant", (runner) => {
    for (const script of ["dev2", "bng2", "gjr2"]) {
        const { KA, TA, H } = indic.letters(script);
        probe.check(runner, script, (glyph) => [["half", Substitution.ligature({ [glyph(KA)]: [[40, glyph(H)]] })],
            ["akhn", Substitution.ligature({ [glyph(KA)]: [[41, glyph(H), glyph(TA)]] })]],
            [["none", [KA, H, TA], [41]], ["joiner", [KA, H, ZWJ, TA], [40, TA]], ["non-joiner", [KA, H, ZWNJ, TA], [KA, H, TA]]]);
    }
});

suite.test("Bengali", "uses init for the vowels E and AI at the start of a word", (runner) => {
    const [KA, E, AI] = [0x995, 0x9c7, 0x9c8];
    probe.check(runner, "bng2", (glyph) => [["init", Substitution.single({ [glyph(E)]: 40, [glyph(AI)]: 41 })]],
        [["E", [KA, E, KA, E], [40, KA, E, KA]], ["AI", [KA, AI, KA, AI], [41, KA, AI, KA]]]);
});

suite.test("Indic scripts", "apply haln to a base that ends its syllable with a halant", (runner) => {
    for (const script of Object.keys(INDIC)) {
        const { KA, H } = indic.letters(script);
        probe.check(runner, script, (glyph) => [["haln", Substitution.ligature({ [glyph(KA)]: [[40, glyph(H)]] })]], [["ka and halant", [KA, H], [40]]]);
    }
});

suite.test("Indic scripts", "show a vowel without a dotted circle on a no-break space", (runner) => {
    for (const [script, [VOWEL]] of Object.entries(PREBASE)) {
        probe.circles(runner, script, [["no-break space", [NBSP, VOWEL], 0]]);
    }
});

suite.test("Positioning", "applies the features that each script lists", (runner) => {
    const raise = (glyph, value) => Positioning.single([glyph], { yPlacement: value });
    const lists = [["arab", [0x628, 0x64e], ["kern", "mark", "mkmk"], RTL], ["hebr", [0x5d0, 0x5b0], ["kern", "mark"], RTL],
        ["syrc", [0x712, 0x730], ["kern", "mark", "mkmk"], RTL], ["thaa", [0x780, 0x7a6], ["kern", "mark"], RTL],
        ["thai", [0xe01, 0xe34], ["kern", "mark", "mkmk"]], ["lao ", [0xe81, 0xeb4], ["kern", "mark", "mkmk"]],
        ["khmr", [0x1780, 0x17b7], ["dist", "blwm", "abvm", "mkmk"]], ["mym2", [0x1000, 0x102d], ["kern", "dist", "mark", "mkmk"]],
        ["java", [0xa98f, 0xa9b6], ["dist", "kern", "mark", "abvm", "blwm", "mkmk"]], ["tibt", [0xf40, 0xf72], ["dist", "kern", "mark", "abvm", "blwm", "mkmk"]],
        ...Object.keys(INDIC).map((script) => [script, [indic.letters(script).KA, indic.letters(script).H], ["kern", "dist", "abvm", "blwm"]])];
    for (const [script, letters, tags, css = ""] of lists) {
        probe.applied(runner, script, letters, tags, "font-kerning: normal; " + css, raise);
    }
});

suite.test("Writing system tags", "select the language systems that each specification lists", (runner) => {
    // Each script has a letter and the pairs of a language of the text and the language system that it asks for.
    const scripts = Object.entries(LANGUAGE_SYSTEMS).map(([script, [letter, list]]) => [script, letter, list.split(", ").map((item) => item.split(" "))]);
    const tags = [...new Set(scripts.flatMap((item) => item[2].map(([, tag]) => tag.padEnd(4))))].sort();
    const first = scripts.length + 1;
    // The feature of each language system turns the letters of all the scripts into the glyph of its tag.
    const lookups = tags.map((unused, i) => Substitution.single(Object.fromEntries(scripts.map((script, j) => [j + 1, first + i]))));
    const systems = Object.fromEntries(scripts.map(([script, , languages]) => [script, { usual: { features: [] },
        languages: Object.fromEntries(languages.map(([, tag]) => [tag.padEnd(4), { features: [tags.indexOf(tag.padEnd(4))] }])) }]));
    const table = new LayoutTable({ features: tags.map((unused, i) => ["locl", [i]]), lookups, scripts: { DFLT: { usual: { features: [] } }, ...systems } });
    const font = new OpenTypeFont({ count: first + tags.length, characters: scripts.map((item, i) => [item[1], i + 1]), tables: { "GSUB": table.build() } });
    // Zulu is in none of the lists, so that its text has the default language system.
    const rows = scripts.flatMap(([script, letter, languages], i) => [...languages, ["zu", "dflt"]].map(([language, tag]) => ({ script, letter, language, tag, i })));
    const content = rows.map(({ letter, language }) => "<c xml:lang=\"" + language + "\">&#" + letter + ";</c>").join("");
    const found = probe.indexes(runner, font, content, "", { markup: true, extra: "@page { size: 2000px " + 100 * (rows.length + 1) + "px } c { display: block }" });
    const name = (row, glyph) => row.script + " " + row.language + " " + (glyph === row.i + 1 ? "dflt" : tags[glyph - first]?.trim() ?? glyph);
    assert.deepEqual(rows.map((row, i) => name(row, found[i])), rows.map((row) => row.script + " " + row.language + " " + row.tag));
});

suite.test("Hangul", "composes old jamos with ccmp before it gives them their forms", (runner) => {
    // The example of the specification: pieup, sios and thieuth are one leading consonant.
    const [PIEUP, SIOS, THIEUTH, O, RIEUL] = [0x1107, 0x1109, 0x1110, 0x1169, 0x11af];
    probe.check(runner, "hang", (glyph) => [["tjmo", Substitution.single({ [glyph(RIEUL)]: 43 })], ["vjmo", Substitution.single({ [glyph(O)]: 42 })],
        ["ljmo", Substitution.single({ 40: 41 })], ["ccmp", Substitution.ligature({ [glyph(PIEUP)]: [[40, glyph(SIOS), glyph(THIEUTH)]] })]],
        [["leading and vowel", [PIEUP, SIOS, THIEUTH, O], [41, 42]], ["with a trailing consonant", [PIEUP, SIOS, THIEUTH, O, RIEUL], [41, 42, 43]]]);
});

suite.test("Hangul", "composes modern syllables and gives them no jamo features", (runner) => {
    const [KIYEOK, A, FINAL] = [0x1100, 0x1161, 0x11a8];
    probe.check(runner, "hang", (glyph) => [["ljmo", Substitution.single({ [glyph(KIYEOK)]: 40 })], ["vjmo", Substitution.single({ [glyph(A)]: 41 })],
        ["tjmo", Substitution.single({ [glyph(FINAL)]: 42 })]],
        [["two jamos", [KIYEOK, A], [0xac00]], ["three jamos", [KIYEOK, A, FINAL], [0xac01]]]);
});
