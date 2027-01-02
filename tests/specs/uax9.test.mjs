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
import { BidiProbe } from "../support/BidiProbe.mjs";
import { BidiRules } from "../support/BidiRules.mjs";
import { Expect } from "../support/Expect.mjs";
import { FontProbe } from "../support/FontProbe.mjs";
import { LayoutTable, Substitution } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { Positioning } from "../support/Positioning.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { UnicodeFiles } from "../support/UnicodeFiles.mjs";

const [LRE, RLE, PDF, LRO, RLO] = ["\u202A", "\u202B", "\u202C", "\u202D", "\u202E"];
const [LRI, RLI, FSI, PDI] = ["\u2066", "\u2067", "\u2068", "\u2069"];
const [LRM, RLM, ALM] = ["\u200E", "\u200F", "\u061C"];
// Three characters of each type for the three places of a sequence; those that are not seen may be the same.
const TYPES = {
    L: "abc", R: "ABC", AL: "\u0627\u0628\u062A", EN: "123", AN: "\u0661\u0662\u0663", ES: "+-\u207A", ET: "$%#", CS: ",.:", NSM: "\u20D0\u20D1\u20D2",
    ON: "!&*", WS: "   ", S: "\t\t\t", BN: "\u2060\u2060\u2060", LRE: LRE.repeat(3), RLE: RLE.repeat(3), LRO: LRO.repeat(3), RLO: RLO.repeat(3),
    PDF: PDF.repeat(3), LRI: LRI.repeat(3), RLI: RLI.repeat(3), FSI: FSI.repeat(3), PDI: PDI.repeat(3)
};
const SEEN = ["L", "R", "AL", "EN", "AN", "ES", "ET", "CS", "ON"];

const suite = new SpecSuite("uax9");
const probe = new BidiProbe();

suite.test("BD7, L2", "reorder the examples of the annex", (runner) => {
    probe.check(runner, [
        ["ltr", "car is THE CAR in arabic", "car is RAC EHT in arabic"], ["ltr", "car means CAR.", "car means RAC."],
        ["ltr", RLI + "car MEANS CAR." + PDI, ".RAC SNAEM car"],
        ["ltr", "he said \u201C" + RLI + "car MEANS CAR" + PDI + ".\u201D \u201C" + RLI + "IT DOES" + PDI + ",\u201D she agreed.",
            "he said \u201CRAC SNAEM car.\u201D \u201CSEOD TI,\u201D she agreed."],
        ["rtl", "DID YOU SAY \u2019" + LRI + "he said \u201C" + RLI + "car MEANS CAR" + PDI + "\u201D" + PDI + "\u2018?",
            "?\u2018he said \u201CRAC SNAEM car\u201D\u2019 YAS UOY DID"]
    ]);
});

suite.test("P2, P3", "find the first strong character outside of isolates", (runner) => {
    probe.check(runner, [
        ["auto", "!AB c", "c BA!", "R"], ["auto", "!ab C", "!ab C", "L"], ["auto", "\u0628!", "!\u0628", "AL"], ["auto", "12!", "12!", "none"],
        ["auto", RLI + "A" + PDI + "b!", "Ab!", "isolate skipped"], ["auto", RLI + "A" + LRI + "B" + PDI + "C" + PDI + "d!", "CBAd!", "nested isolates"],
        ["auto", RLI + "A!", "!A", "an isolate without end is skipped to the end"], ["auto", RLE + "a" + PDF + "!", "a!", "an embedding initiator does not count"],
        ["auto", RLM + "a!", "!a", "a mark counts"], ["auto", PDI + "A!", "!A", "PDI without a match"]
    ]);
});

suite.test("P1, X8", "end every embedding, override and isolate with the paragraph", (runner) => {
    const extra = "p { height: auto; unicode-bidi: isolate }";
    for (const start of [RLO, RLI + RLO]) {
        const page = probe.shown(runner, [["ltr", start + "ab\ncd"], ["ltr", "ef"], ["ltr", "gh"]], { extra });
        assert.deepEqual(page.map((line) => line.map((glyph) => glyph.text).join("")), ["ba", "cd", "ef"], "newline");
    }
    probe.check(runner, [["ltr", RLO + "ab", "ba"], ["ltr", "cd", "cd"], ["ltr", RLI + "A!", "!A"], ["ltr", "B!", "B!"]]);
});

suite.test("X2, X3", "embed text in a direction, one inside another", (runner) => {
    probe.check(runner, [
        ["ltr", "x" + RLE + "ab !" + PDF + "y", "x! aby", "RLE"], ["rtl", "X" + LRE + "AB !" + PDF + "Y", "YBA !X", "LRE"],
        ["ltr", RLE + "a!" + LRE + "B?" + PDF + "c" + PDF, "a!B?c", "LRE inside RLE, where eos of a! is L"], ["ltr", RLE + "ab" + PDF + RLE + "cd" + PDF, "abcd", "adjacent"]
    ]);
});

suite.test("X4, X5, X6", "override the types of all characters", (runner) => {
    probe.check(runner, [
        ["ltr", RLO + "ab12$ C" + PDF + "d", "C $21bad", "RLO"], ["rtl", LRO + "ABC 12" + PDF + "D", "DABC 12", "LRO"],
        ["ltr", RLO + "ab" + LRO + "CD" + PDF + "ef" + PDF, "feCDba", "nested"], ["ltr", RLO + "ab" + RLE + "cd" + PDF + "ef" + PDF, "fecdba", "embedding inside"]
    ]);
});

suite.test("X5a, X5b, X5c", "isolate text in a direction or in that of its first strong character", (runner) => {
    probe.check(runner, [
        ["ltr", "x " + RLI + "ab!" + PDI + " y", "x !ab y", "RLI"], ["rtl", "X " + LRI + "AB!" + PDI + " Y", "Y BA! X", "LRI"],
        ["ltr", "x " + FSI + "AB!" + PDI + " y", "x !BA y", "FSI, R"], ["rtl", "X " + FSI + "ab!" + PDI + " Y", "Y ab! X", "FSI, L"],
        ["rtl", "X " + FSI + "12!" + PDI + " Y", "Y 12! X", "FSI without strong characters is L, whatever the paragraph"],
        ["ltr", "x " + FSI + RLI + "A" + PDI + "b!" + PDI + " y", "x Ab! y", "FSI skips nested isolates"],
        ["ltr", "A!" + LRI + "b" + PDI + "C", "Cb!A", "the outside sees a neutral"], ["ltr", "A!" + LRE + "b" + PDF + "C", "A!Cb", "and a strong side of an embedding"],
        ["ltr", RLO + "ab" + LRI + "cd" + PDI + "ef" + PDF, "fecdba", "an override does not reach inside"]
    ]);
});

suite.test("X6a, X7", "match PDI and PDF only with their own initiators", (runner) => {
    probe.check(runner, [
        ["ltr", "a" + RLI + RLO + "bc" + PDI + "de", "acbde", "PDI ends an override without PDF"],
        ["ltr", RLO + "ab" + RLI + PDF + "cd" + PDI + "ef" + PDF + "gh", "fecdbagh", "PDF inside an isolate does not end what is outside"],
        ["ltr", RLO + "ab" + PDI + "cd" + PDF + "ef", "dcbaef", "PDI without a match"], ["ltr", "ab" + PDF + RLO + "cd" + PDF + "ef", "abdcef", "PDF without a match"],
        ["ltr", RLI + "A" + LRI + "b!" + PDI + "C!" + PDI + "d", "!Cb!Ad", "nested isolates"]
    ]);
});

suite.test("BD2", "goes 125 levels deep and ignores what goes deeper", (runner) => {
    // The levels of RLE and RLI are odd, 63 of them reach level 125, and level 126 of LRO is not valid.
    const deep = (sign, count) => sign.repeat(count);
    probe.check(runner, [
        ["ltr", deep(RLE, 62) + RLO + "ab", "ba", "level 125"], ["ltr", deep(RLE, 63) + RLO + "ab", "ab", "overflow RLO"],
        ["ltr", deep(RLE, 63) + LRO + "AB", "BA", "overflow LRO"], ["ltr", deep(RLI, 62) + RLI + RLO + "ab", "ab", "overflow after isolates"],
        ["ltr", deep(RLE, 62) + RLO + "ab" + RLE + "cd" + PDF + "ef", "fedcba", "PDF of an overflow embedding"],
        ["ltr", deep(RLE, 62) + RLO + "ab" + RLI + "cd" + PDF + PDI + "ef", "fedcba", "overflow isolate, with a PDF inside"],
        ["ltr", deep(RLI, 63) + RLI + "a" + deep(PDI, 64) + RLO + "bc", "acb", "each PDI ends one isolate"]
    ]);
});

suite.test("X9", "ignores boundary neutrals", (runner) => {
    probe.check(runner, [["rtl", "1\u2060+\u20602", "1+2", "inside a number"], ["ltr", "A\u2060!\u2060B", "B!A", "around a neutral"],
        ["rtl", "$\u2060" + LRE + PDF + "1", "$1", "between a terminator and a number"]]);
});

suite.test("2.6", "the marks act as letters that are not seen", (runner) => {
    probe.check(runner, [
        ["ltr", "A!" + RLM + "b", "!Ab", "RLM"], ["rtl", "a!" + LRM + "B", "Ba!", "LRM"], ["ltr", ALM + "1+2", "2+1", "ALM makes Arabic numbers"],
        ["ltr", RLM + "1+2", "1+2", "RLM does not"]
    ]);
});

suite.test("W1", "gives a nonspacing mark the type of the character before it", (runner) => {
    probe.check(runner, [
        ["rtl", "1+\u20D02", "2+1", "a separator and its mark are two separators"], ["rtl", "1\u20D0+2", "1+2", "a digit and its mark are a number"],
        ["rtl", "$\u20D01", "$1", "a terminator and its mark are terminators"], ["ltr", "\u0628\u20D01+2", "2+1\u0628", "AL"],
        ["rtl", "$" + LRI + PDI + "\u20D01", "1$", "neutral after PDI"]
    ]);
});

suite.test("W2, W3", "turn European numbers into Arabic ones after an Arabic letter", (runner) => {
    probe.check(runner, [
        ["ltr", "\u06281+2", "2+1\u0628", "AL EN"], ["ltr", "\u0628 1+2", "2+1 \u0628", "AL NI EN"], ["ltr", "A 1+2", "1+2 A", "R NI EN"],
        ["rtl", "a 1+2", "a 1+2", "L NI EN"], ["rtl", " 1+2", "1+2", "sos NI EN"]
    ]);
});

suite.test("W4", "joins numbers around one separator of the right kind", (runner) => {
    probe.check(runner, [
        ["rtl", "1+2", "1+2", "EN ES EN"], ["rtl", "1,2", "1,2", "EN CS EN"], ["rtl", "\u0661,\u0662", "\u0661,\u0662", "AN CS AN"],
        ["rtl", "\u0661+\u0662", "\u0662+\u0661", "AN ES AN"], ["rtl", "1,,2", "2,,1", "two separators"], ["rtl", "1,\u0662", "\u0662,1", "EN CS AN"],
        ["rtl", "1/2", "1/2", "a solidus is a common separator"], ["rtl", "1:2.3", "1:2.3", "colon and full stop"]
    ]);
});

suite.test("W5, W6", "join terminators to European numbers and make the rest neutral", (runner) => {
    probe.check(runner, [
        ["rtl", "$%1", "$%1", "ET ET EN"], ["rtl", "1$%", "1$%", "EN ET ET"], ["rtl", "\u0661$2", "\u0661$2", "AN ET EN"], ["rtl", "\u0661$", "$\u0661", "AN ET"],
        ["rtl", "$\u0661", "\u0661$", "ET AN"], ["rtl", "A+1", "1+A", "ES EN"], ["rtl", "1,", ",1", "EN CS"]
    ]);
});

suite.test("W7", "makes European numbers left to right after a left to right letter", (runner) => {
    probe.check(runner, [["rtl", "a 1,b", "a 1,b", "L NI EN"], ["ltr", "A 1 2", "2 1 A", "R NI EN"], ["ltr", "a 1 2", "a 1 2", "in its own direction"]]);
});

suite.test("BD14, BD15", "know every paired bracket", (runner) => {
    // In a pair both brackets follow the letters inside; the closing one alone would go to the side of C and be mirrored.
    const pairs = [...UnicodeFiles.brackets(), [0x2329, 0x3009], [0x3008, 0x232a]];
    const text = ([open, close]) => String.fromCodePoint(open) + "b" + String.fromCodePoint(close);
    const found = probe.display(runner, pairs.map((pair) => ["rtl", "a" + text(pair) + "C"]));
    assert.deepEqual(found.map((line) => line.normalize("NFC")), pairs.map((pair) => ("Ca" + text(pair)).normalize("NFC")));
});

suite.test("BD14, BD15", "do not pair other characters", (runner) => {
    probe.check(runner, [["rtl", "a<b>C", "C<a<b", "mirrored but not brackets"], ["rtl", "a\uFD3Eb\uFD3FC", "C\uFD3Fa\uFD3Eb", "ornate parentheses, not mirrored either"]]);
});

suite.test("BD16", "finds the pairs of the examples", (runner) => {
    probe.check(runner, [
        ["rtl", "a)b(C", "C)a)b", "none"], ["rtl", "a(b]C", "C[a(b", "none"], ["rtl", "a(b)C", "Ca(b)", "2-4"], ["rtl", "a(b[c)D]", "[Da(b[c)", "2-6"],
        ["rtl", "a(b]c)D", "Da(b]c)", "2-6"], ["rtl", "a(b)c)D", "D(a(b)c", "2-4"], ["rtl", "a(b(c)D", "Da(b(c)", "4-6"],
        ["rtl", "a(b(c)d)E", "Ea(b(c)d)", "2-8, 4-6"], ["rtl", "a(b{c}d)E", "Ea(b{c}d)", "2-8, 4-6"]
    ]);
});

suite.test("BD16", "has room for 63 open brackets and gives up at the next one", (runner) => {
    const nested = (count) => "a" + "(".repeat(count) + "b" + ")".repeat(count);
    probe.check(runner, [["rtl", nested(63) + "C", "C" + nested(63), "63"], ["rtl", nested(64) + "C", "C" + "(".repeat(64) + "a" + "(".repeat(64) + "b", "64"]]);
});

suite.test("N0", "gives both brackets the direction of the text inside or before them", (runner) => {
    probe.check(runner, [
        ["rtl", "AB(CD[&ef]!)gh", "gh(![ef&]DC)BA", "example 1"], ["rtl", "smith (fabrikam ARABIC) HEBREW", "WERBEH (CIBARA fabrikam) smith", "example 2"],
        ["rtl", "HEBREW (ARABIC fabrikam) smith", "smith (fabrikam CIBARA) WERBEH", "example 2, the other way"], ["rtl", "ARABIC book(s)", "book(s) CIBARA", "example 3"],
        ["rtl", "a(B)c", "c(B)a", "b: the embedding direction inside"], ["rtl", "a(bC)", "(Cb)a", "b: both directions inside"],
        ["rtl", "a(b)C", "Ca(b)", "c1: the opposite direction inside and before"], ["rtl", "A(b)c", "c(b)A", "c2: the opposite one inside only"],
        ["rtl", "(b)C", "C(b)", "c2: with sos"], ["ltr", "A(1)b", "(1)Ab", "numbers count as R"], ["ltr", "A(!)b", "A(!)b", "d: nothing strong inside"],
        ["rtl", "a(" + LRI + "B" + PDI + "c)D", "Da(Bc)", "an isolate inside does not count"]
    ]);
});

suite.test("N1, N2", "give neutrals the direction around them, or that of the embedding", (runner) => {
    probe.check(runner, [
        ["rtl", "a!b", "a!b", "L NI L"], ["ltr", "A!B", "B!A", "R NI R"], ["ltr", "A!\u0661", "\u0661!A", "R NI AN"], ["ltr", "A!1", "1!A", "R NI EN"],
        ["ltr", "\u0661!A", "A!\u0661", "AN NI R"], ["ltr", "\u0661!\u0662", "\u0662!\u0661", "AN NI AN"], ["ltr", "A1!B", "B!1A", "EN NI R"],
        ["ltr", "A1!2", "2!1A", "EN NI EN"], ["ltr", "a!B", "a!B", "L NI R"], ["rtl", "a!B", "B!a", "L NI R, embedded in R"], ["ltr", "A!", "A!", "R NI eos"],
        ["ltr", "he said \"THE VALUES ARE 123, 456, 789, OK\".", "he said \"KO ,789 ,456 ,123 ERA SEULAV EHT\"."], ["rtl", "IT IS A bmw 500, OK.", ".KO ,bmw 500 A SI TI"]
    ]);
});

suite.test("I1, I2", "keep numbers in their own order at every level", (runner) => {
    probe.check(runner, [["ltr", "A12B", "B12A", "EN, even"], ["rtl", "A12B", "B12A", "EN, odd"], ["ltr", "\u0661\u0662", "\u0661\u0662", "AN, even"],
        ["rtl", "\u0661\u0662A", "A\u0661\u0662", "AN, odd"], ["rtl", "ab", "ab", "L, odd"]]);
});

suite.test("X1 to L2", "order every sequence of three types", (runner) => {
    const levels = (text, types) => new BidiRules([...text].map(types), 0).levels.join("");
    const type = (character) => ({ "<": "RLI", "=": "PDI", " ": "WS" })[character] ?? (/[a-z]/.test(character) ? "L" : /[A-Z]/.test(character) ? "R" : "ON");
    assert.equal(levels("car is THE CAR in arabic", type), "000000011111110000000000", "the rules of the test, BD7");
    assert.equal(levels("<car MEANS CAR.=", type), "0222111111111110", "the rules of the test, L2");
    const names = Object.keys(TYPES);
    const wrong = [];
    for (const [direction, paragraph] of [["ltr", 0], ["rtl", 1]]) {
        for (const first of names) {
            const sequences = names.flatMap((second) => names.map((third) => [first, second, third]));
            const text = (sequence, i) => TYPES[sequence[i]][i];
            const found = probe.shown(runner, sequences.map((sequence) => [direction, sequence.map((unused, i) => text(sequence, i)).join("")]));
            sequences.forEach((sequence, i) => {
                const expected = new BidiRules(sequence, paragraph).order().filter((at) => SEEN.includes(sequence[at])).map((at) => text(sequence, at)).join("");
                const shown = found[i].map((glyph) => glyph.text).join("");
                if (shown !== expected) {
                    wrong.push(direction + " " + sequence.join(" ") + ": " + shown + " and not " + expected);
                }
            });
        }
    }
    assert.deepEqual(wrong.slice(0, 20), [], wrong.length + " sequences in another order");
});

suite.test("L1", "leaves separators and the white space before them and at the end at the paragraph level", (runner) => {
    const lines = probe.shown(runner, [["ltr", RLE + "AB\tCD" + PDF], ["ltr", RLE + "AB   "], ["ltr", RLE + "AB" + RLI + PDI + "  "], ["ltr", RLE + "AB  \tC"]]);
    assert.equal(lines[0].map((glyph) => glyph.text).join(""), "BADC", "a tab separates the text in the order of the paragraph");
    // Spaces that kept the level of the embedding would be on the left of the letters.
    lines.slice(1).forEach((line, i) => Expect.near(line[0].x, 0, "white space after the text, line " + (i + 1), 0.2));
});

suite.test("3.4", "reorders each line by itself after the lines are broken", (runner) => {
    // At its minimum width the paragraph has one word in each line, in logical order. The other rows only make room for the lines.
    const rows = [["ltr", "AB CD ef GH"], ["ltr", "x"], ["ltr", "y"], ["ltr", "z"]];
    assert.deepEqual(probe.display(runner, rows, { extra: "p { white-space: normal; width: min-content; height: auto }" }), ["BA", "DC", "ef", "HG"]);
});

suite.test("L3", "keeps a mark on its base in text from right to left", (runner) => {
    const mark = Positioning.marks(4, { 3: [0, [0, 0]] }, { 1: [[175, -50]], 2: [[200, -50]] }, 1);
    const font = new OpenTypeFont({ characters: [[0x5d0, 1], [0x5d1, 2], [0x5b0, 3]], advances: { 3: 0 }, tables: {
        "GPOS": new LayoutTable({ features: [["mark", [0]]], lookups: [mark], scripts: { DFLT: { usual: { features: [0] } }, hebr: { usual: { features: [0] } } } }).build()
    } });
    const glyphs = new FontProbe().glyphs(runner, font, "\u05D0\u05B0\u05D1", "direction: rtl");
    const place = (width) => glyphs.find((glyph) => Math.abs(glyph.width - width) < 0.5);
    Expect.near(place(0).x - place(35).x, 17.5, "on the alef, which is on the right");
    assert.ok(place(35).x > place(40).x, "the bet is on the left");
});

suite.test("L4", "mirrors characters whose resolved direction is right to left", (runner) => {
    const code = (value) => String.fromCodePoint(value);
    const pairs = UnicodeFiles.mirrors();
    const rows = [...pairs.map(([own, other]) => ["ltr", "A" + code(own) + "B", "B" + code(other) + "A"]),
        ...pairs.map(([own]) => ["rtl", "a" + code(own) + "b", "a" + code(own) + "b"])];
    // U+2329 and U+232A are canonically equivalent to U+3008 and U+3009.
    const found = probe.display(runner, rows);
    assert.deepEqual(found.map((line) => line.normalize("NFC")), rows.map((row) => row[2].normalize("NFC")));
});

suite.test("3.5", "joins letters only within a level run", (runner) => {
    // Jeem, ain, lam and meem are the glyphs 1 to 4; their initial forms are 5 to 8 and their final forms 9 to 12.
    const forms = [["fina", 8], ["init", 4], ["medi", 12]].map(([tag, add]) => [tag, Substitution.single({ 1: 1 + add, 2: 2 + add, 3: 3 + add, 4: 4 + add })]);
    const all = { usual: { features: [0, 1, 2] } };
    const table = new LayoutTable({ features: forms.map(([tag], i) => [tag, [i]]), lookups: forms.map((form) => form[1]), scripts: { DFLT: all, arab: all } });
    const font = new OpenTypeFont({ count: 17, characters: [[0x62c, 1], [0x639, 2], [0x644, 3], [0x645, 4]], tables: { "GSUB": table.build() } });
    const shapes = new FontProbe();
    const order = (direction, text) => shapes.glyphs(runner, font, text, "direction: " + direction)
        .filter((glyph) => glyph.font.includes("Test") && glyph.width > 0.5).sort((a, b) => a.x - b.x).map((glyph) => Math.round((glyph.width * 10 - 300) / 50));
    const text = (between) => LRO + "\u062C\u0639" + PDF + between + RLO + "\u0644\u0645" + PDF;
    assert.deepEqual(order("ltr", text(" ")), [9, 6, 12, 7], "the example, left to right paragraph");
    assert.deepEqual(order("rtl", text(" ")), [12, 7, 9, 6], "the example, right to left paragraph");
    // Without the space of the example the levels are 2 2 1 1 and 2 2 3 3, and L2 turns the two runs around together.
    assert.deepEqual(order("ltr", text("")), [12, 7, 9, 6], "adjacent runs, left to right paragraph");
    assert.deepEqual(order("rtl", text("")), [9, 6, 12, 7], "adjacent runs, right to left paragraph");
    assert.deepEqual(order("rtl", "\u0644" + LRI + PDI + "\u0645"), [4, 3], "not across an isolate, even an empty one");
});

suite.test("2.7", "the CSS equivalents do what the formatting characters do", (runner) => {
    probe.check(runner, [
        ["ltr", "x " + RLI + "ab!" + PDI + " y", "x !ab y", "isolate, rtl"], ["rtl", "X " + LRI + "AB!" + PDI + " Y", "Y BA! X", "isolate, ltr"],
        ["ltr", "x " + FSI + "AB!" + PDI + " y", "x !BA y", "plaintext"], ["ltr", "x" + RLE + "ab !" + PDF + "y", "x! aby", "embed, rtl"],
        ["rtl", "X" + LRE + "AB !" + PDF + "Y", "YBA !X", "embed, ltr"], ["ltr", RLO + "ab1" + PDF + "c", "1bac", "bidi-override, rtl"],
        ["rtl", LRO + "AB1" + PDF + "C", "CAB1", "bidi-override, ltr"], ["ltr", "A!" + LRI + "b" + PDI + "C", "Cb!A", "an isolate is neutral"]
    ], { markup: true });
});

suite.test("4.3", "order the program text and the addresses of the examples", (runner) => {
    probe.check(runner, [
        ["ltr", "x + TV == 1", "x + 1 == VT"], ["rtl", "x + TV == 1", "1 == VT + x"], ["rtl", "TV + x == 1", "x == 1 + VT"],
        ["ltr", "http://ab.cd.EF.GH.com/IJ/KL/mn/op", "http://ab.cd.HG.FE.com/LK/JI/mn/op"], ["ltr", "http://EF.GH/IJ/KL", "http://LK/JI/HG.FE"],
        ["rtl", "http://ab.cd.com/mn/op", "http://ab.cd.com/mn/op"], ["rtl", "http://ab.cd.EF.GH.com/IJ/KL/mn/op", "mn/op/LK/JI/com.HG.FE.http://ab.cd"],
        ["rtl", "http://EF.GH/IJ/KL", "LK/JI/HG.FE//:http"], ["rtl", "/0AB1ab2/3cd4FD5/", "/5DF1ab2/3cd4BA0/"]
    ]);
});

suite.test("6.3, 6.4", "place the punctuation of the examples with isolates, embeddings and marks", (runner) => {
    const book = (start, end) => "it is called \"" + start + "AN INTRODUCTION TO java" + end + "\" - $19.95 in hardcover.";
    const terms = (separator) => ["ADVERTISING programs", "business SOLUTIONS", "PRIVACY POLICY"].join(separator);
    probe.check(runner, [
        ["ltr", "he said \"I NEED WATER!\", and expired.", "he said \"RETAW DEEN I!\", and expired."],
        ["ltr", "he said \"" + RLI + "I NEED WATER!" + PDI + "\", and expired.", "he said \"!RETAW DEEN I\", and expired."],
        ["ltr", "he said \"I NEED WATER!" + RLM + "\", and expired.", "he said \"!RETAW DEEN I\", and expired."],
        ["ltr", book(RLI, PDI), "it is called \"java OT NOITCUDORTNI NA\" - $19.95 in hardcover."],
        ["ltr", book(FSI, PDI), "it is called \"java OT NOITCUDORTNI NA\" - $19.95 in hardcover."],
        ["ltr", book(RLE, PDF), "it is called \"$19.95 - \"java OT NOITCUDORTNI NA in hardcover."],
        ["rtl", terms(" - "), "YCILOP YCAVIRP - SNOITULOS programs - business GNISITREVDA"],
        ["rtl", terms(" -" + RLM + " "), "YCILOP YCAVIRP - SNOITULOS business - programs GNISITREVDA"]
    ]);
});
