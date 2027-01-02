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
import { FontProbe } from "../support/FontProbe.mjs";
import { Context, GlyphDefinitions, LayoutTable, Packed, Substitution } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { Positioning } from "../support/Positioning.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

// With the initial value of font-kerning, the kerning would be at the discretion of the program.
const ON = "font-kerning: normal; font-feature-settings: \"test\"";
const MARKED = [[0x41, 1], [0x42, 2], [0x301, 3], [0x308, 5], [0x323, 4]];

class PositionCases {
    font(...lookups) {
        return new OpenTypeFont({ tables: { "GPOS": LayoutTable.one(...lookups) } });
    }

    check(runner, font, text, expected, message = "") {
        // The place of each glyph from the start of the line and from the baseline, in font units, upwards.
        const glyphs = probe.glyphs(runner, font, text, ON);
        const found = glyphs.map((glyph) => [Math.round((glyph.x - glyphs[0].x) * 10), Math.round((80 - glyph.y) * 10)]);
        assert.deepEqual(found, expected, message + " " + text);
    }

    marked(features, lookups, substitutions, definitions = { classes: { 1: 1, 2: 1, 3: 3, 4: 3, 9: 2 } }) {
        // A and B with an acute accent or a diaeresis above and a dot below, which take no room of their own.
        const tables = { "GPOS": new LayoutTable({ features, lookups }).build() };
        if (definitions !== undefined) {
            tables["GDEF"] = GlyphDefinitions.build(definitions);
        }
        if (substitutions !== undefined) {
            tables["GSUB"] = new LayoutTable(substitutions).build();
        }
        return new OpenTypeFont({ characters: MARKED, advances: { 3: 0, 4: 0, 5: 0 }, tables });
    }

    places(runner, font, text) {
        return probe.glyphs(runner, font, text).map((glyph) => [Math.round(glyph.x * 10), Math.round((80 - glyph.y) * 10)]);
    }

    kerned(options) {
        const words = new OpenTypeFont();
        const kern = words.words(0, 1, 0, 20, 1, 1, 6, 0, 0, 1, 1, -100);
        return new OpenTypeFont({ tables: { "kern": kern, "GPOS": new LayoutTable(options).build() } });
    }
}

const suite = new SpecSuite("opentype-gpos");
const cases = new PositionCases();
const probe = new FontProbe();

suite.test("Lookup type 1", "format 1 gives the same value to every covered glyph", (runner) => {
    cases.check(runner, cases.font(Positioning.single([1, 2], { yPlacement: -80 })), "ABC", [[0, -80], [350, -80], [750, 0]], "placement down");
    cases.check(runner, cases.font(Positioning.single([1], { xAdvance: 100 })), "AAB", [[0, 0], [450, 0], [900, 0]], "advance");
});

suite.test("Lookup type 1", "format 2 gives each covered glyph its own value", (runner) => {
    const dashes = Positioning.singles({ 1: { xPlacement: 50, xAdvance: 50 }, 2: { xPlacement: 25, xAdvance: 25 }, 4: { xPlacement: 10, xAdvance: 10 } });
    // The pen after C is at 400 + 425 + 450; the first glyph is itself 50 units in.
    cases.check(runner, cases.font(dashes), "ABCD", [[0, 0], [375, 0], [775, 0], [1235, 0]]);
});

suite.test("ValueRecord", "moves a glyph without moving the pen, and the pen without moving the glyph", (runner) => {
    cases.check(runner, cases.font(Positioning.single([2], { xPlacement: 100, yPlacement: 200 })), "ABC", [[0, 0], [450, 200], [750, 0]]);
    cases.check(runner, cases.font(Positioning.single([2], { xAdvance: -100 })), "ABC", [[0, 0], [350, 0], [650, 0]]);
});

suite.test("ValueRecord", "has the fields its format names and no others", (runner) => {
    const all = { xPlacement: 10, yPlacement: 20, xAdvance: 30, yAdvance: 40, xPlacementDevice: null, yAdvanceDevice: null };
    const other = { xPlacement: 50, yPlacement: 60, xAdvance: 70, yAdvance: 80, xPlacementDevice: null, yAdvanceDevice: null };
    // Glyph 2 can only be read right when the null device offsets of glyph 1 are counted.
    cases.check(runner, cases.font(Positioning.singles({ 1: all, 2: other })), "CABC", [[0, 0], [460, 20], [880, 60], [1300, 0]]);
});

suite.test("ValueRecord", "uses yAdvance in vertical text and xAdvance in horizontal text only", (runner) => {
    const vertical = ON + "; writing-mode: vertical-rl; text-orientation: upright; height: 400px";
    const height = (font) => probe.ink(runner, font, "AA", vertical).height;
    const plain = height(new OpenTypeFont());
    Expect.near(height(cases.font(Positioning.single([1], { yAdvance: 100 }))) - plain, 10, "a larger advance height", 0.4);
    Expect.near(height(cases.font(Positioning.single([1], { xAdvance: 100 }))) - plain, 0, "xAdvance", 0.4);
    cases.check(runner, cases.font(Positioning.single([1], { yAdvance: 100 })), "AA", [[0, 0], [350, 0]], "horizontal");
});

suite.test("Lookup list", "adds up the adjustments of several lookups", (runner) => {
    const lookups = [Positioning.single([1], { xAdvance: 100, yPlacement: 50 }), Positioning.single([1], { xAdvance: -30, yPlacement: 20 })];
    const font = new OpenTypeFont({ tables: { "GPOS": new LayoutTable({ features: [["test", [0, 1]]], lookups }).build() } });
    cases.check(runner, font, "AB", [[0, 70], [420, 0]]);
});

suite.test("Lookup type 2", "format 1 adjusts both glyphs of a pair as example 4 does", (runner) => {
    const pairs = Positioning.pairs({ 1: [[3, { xAdvance: -30 }, { xPlacement: -20 }]], 2: [[3, { xAdvance: -40 }, { xPlacement: -25 }]] });
    cases.check(runner, cases.font(pairs), "ACBCA", [[0, 0], [300, 0], [770, 0], [1105, 0], [1580, 0]]);
    cases.check(runner, cases.font(pairs), "AB", [[0, 0], [350, 0]], "not a pair");
});

suite.test("Lookup type 2", "takes the second glyph as the first of the next pair unless it has a value", (runner) => {
    const open = Positioning.pairs({ 1: [[1, { xAdvance: -100 }]] });
    cases.check(runner, cases.font(open), "AAA", [[0, 0], [250, 0], [500, 0]], "no second value");
    const closed = Positioning.pairs({ 1: [[1, { xAdvance: -100 }, { xAdvance: 0 }]] });
    cases.check(runner, cases.font(closed), "AAA", [[0, 0], [250, 0], [600, 0]], "a second value, even if it is 0");
});

suite.test("Lookup type 2", "format 2 kerns classes of glyphs as example 5 does", (runner) => {
    const rows = [[{ xAdvance: 0 }, { xAdvance: 0 }], [{ xAdvance: 0 }, { xAdvance: -50 }]];
    const font = cases.font(Positioning.classPairs([1, 2, 4], Packed.classes({ 1: 1, 2: 1 }), Packed.classes({ 5: 1, 6: 1 }), rows));
    cases.check(runner, font, "AE", [[0, 0], [300, 0]], "class 1 and class 1");
    cases.check(runner, font, "BF", [[0, 0], [350, 0]], "class 1 and class 1");
    cases.check(runner, font, "AB", [[0, 0], [350, 0]], "second glyph of class 0");
    cases.check(runner, font, "DE", [[0, 0], [500, 0]], "first glyph of class 0");
});

suite.test("Lookup type 2", "takes the right glyph first in text from right to left", (runner) => {
    const lookups = [Positioning.pairs({ 1: [[2, { xAdvance: -100 }]] })];
    const make = (tables) => new OpenTypeFont({ characters: [[0x5d0, 1], [0x5d1, 2]], tables });
    const left = (font, text) => Math.min(...probe.glyphs(runner, font, text, ON + "; direction: rtl").map((glyph) => glyph.x));
    const kerned = make({ "GPOS": LayoutTable.one(...lookups) });
    Expect.near(left(kerned, "\u05D0\u05D1"), 335, "alef and bet, 750 units kerned by 100 from the right edge");
    Expect.near(left(kerned, "\u05D1\u05D0"), 325, "bet and alef are another pair");
});

suite.test("Lookup type 3", "aligns the exit of a glyph with the entry of the next one", (runner) => {
    const font = cases.font(Positioning.cursive({ 1: { exit: [250, 100] }, 2: { entry: [20, 300], exit: [400, 0] }, 3: { entry: [0, 50] } }));
    // B goes 200 units down to meet A, and C follows B 50 units further.
    cases.check(runner, font, "ABC", [[0, 0], [230, -200], [630, -250]], "connected");
    cases.check(runner, font, "AAB", [[0, 0], [350, 0], [580, -200]], "a glyph without entry point is not moved");
});

suite.test("Lookup type 3", "keeps the last glyph on the baseline with the RIGHT_TO_LEFT flag", (runner) => {
    const anchors = { 1: { exit: [250, 100] }, 2: { entry: [20, 300], exit: [400, 0] }, 3: { entry: [0, 50] } };
    cases.check(runner, cases.font(Positioning.cursive(anchors, 0x01)), "ABC", [[0, 250], [230, 50], [630, 0]]);
});

suite.test("Lookup type 4", "puts the anchor of a mark on the anchor its base has for the class", (runner) => {
    const lookup = Positioning.marks(4, { 3: [0, [30, -100]], 4: [1, [40, 50]] }, { 1: [[175, 800], [180, 0]], 2: [[200, 850], null] }, 2);
    const font = cases.marked([["mark", [0]]], [lookup]);
    assert.deepEqual(cases.places(runner, font, "A\u0301A"), [[0, 0], [145, 900], [350, 0]], "above, the pen does not move");
    assert.deepEqual(cases.places(runner, font, "A\u0323A"), [[0, 0], [140, -50], [350, 0]], "below");
    assert.deepEqual(cases.places(runner, font, "AB\u0301"), [[0, 0], [350, 0], [520, 950]], "from the origin of its own base");
});

suite.test("Lookup type 4", "looks back over other marks to the base", (runner) => {
    const lookup = Positioning.marks(4, { 3: [0, [0, 0]], 4: [1, [0, 0]] }, { 1: [[175, 800], [180, -20]] }, 2);
    const found = cases.places(runner, cases.marked([["mark", [0]]], [lookup]), "A\u0323\u0301");
    assert.deepEqual(found, [[0, 0], [180, -20], [175, 800]]);
});

suite.test("Lookup type 5", "puts each mark on the component of the ligature it belongs to", (runner) => {
    const joined = { features: [["liga", [0]]], lookups: [Substitution.ligature({ 1: [[9, 2]] }, { flag: 0x08 })] };
    const lookup = Positioning.ligatureMarks({ 3: [0, [10, 0]], 4: [1, [0, 0]] }, { 9: [[[110, 800], null], [[610, 700], [600, -30]]] }, 2);
    const font = cases.marked([["mark", [0]]], [lookup], joined);
    assert.deepEqual(cases.places(runner, font, "A\u0301B\u0301"), [[0, 0], [100, 800], [600, 700]], "one mark on each component");
    assert.deepEqual(cases.places(runner, font, "AB\u0323"), [[0, 0], [600, -30]], "a mark after the last component");
});

suite.test("Lookup type 6", "puts a mark on the mark before it", (runner) => {
    const base = Positioning.marks(4, { 3: [0, [0, 0]] }, { 1: [[175, 800]] }, 1);
    const stacked = Positioning.marks(6, { 3: [0, [0, 0]] }, { 3: [[20, 150]] }, 1);
    const font = cases.marked([["mark", [0]], ["mkmk", [1]]], [base, stacked]);
    assert.deepEqual(cases.places(runner, font, "A\u0301\u0301\u0301"), [[0, 0], [175, 800], [195, 950], [215, 1100]]);
});

suite.test("Lookup type 6", "skips the marks that its lookup flags filter out", (runner) => {
    const base = Positioning.marks(4, { 3: [0, [0, 0]], 5: [1, [0, 0]] }, { 1: [[175, 800], [180, 0]] }, 2);
    const stacked = Positioning.marks(6, { 3: [0, [0, 0]] }, { 3: [[20, 150]] }, 1, { flag: 0x0100 });
    const definitions = { classes: { 1: 1, 3: 3, 5: 3 }, attachment: { 3: 1, 5: 2 } };
    const font = cases.marked([["mark", [0]], ["mkmk", [1]]], [base, stacked], undefined, definitions);
    // The diaeresis between the two accents belongs to another attachment class.
    assert.deepEqual(cases.places(runner, font, "A\u0301\u0308\u0301"), [[0, 0], [175, 800], [180, 0], [195, 950]]);
});

suite.test("Anchor table", "reads formats 1, 2 and 3", (runner) => {
    for (const [anchor, message] of [[[175, 800], "format 1"], [[175, 800, 2], "format 2"], [[175, 800, undefined, undefined], "format 3"]]) {
        const font = cases.marked([["mark", [0]]], [Positioning.marks(4, { 3: [0, [0, 0]] }, { 1: [anchor] }, 1)]);
        assert.deepEqual(cases.places(runner, font, "A\u0301"), [[0, 0], [175, 800]], message);
    }
});

suite.test("Lookup type 7", "adjusts glyphs in context, in its three formats", (runner) => {
    const nested = Positioning.single([1, 2, 3], { xAdvance: -100 });
    const formats = [
        ["glyphs", Context.glyphs({ 1: [{ rest: [2, 3], records: [[1, 1]] }] })],
        ["classes", Context.byClass([1], Packed.classes({ 1: 1, 2: 2, 3: 3 }), [undefined, [{ rest: [2, 3], records: [[1, 1]] }], undefined, undefined])],
        ["coverages", Context.byCoverage([[1, 4], [2], [3, 5]], [[1, 1]])]
    ];
    for (const [message, table] of formats) {
        const font = cases.font({ type: 7, subtables: [table] }, nested);
        cases.check(runner, font, "ABC", [[0, 0], [350, 0], [650, 0]], message);
        cases.check(runner, font, "ABB", [[0, 0], [350, 0], [750, 0]], message);
    }
});

suite.test("Lookup type 8", "adjusts glyphs in chained context, in its three formats", (runner) => {
    const nested = Positioning.single([3], { yPlacement: 100 });
    const formats = [
        ["glyphs", Context.chainedGlyphs({ 3: [{ back: [2, 1], ahead: [4], records: [[0, 1]] }] })],
        ["classes", Context.chainedByClass([3], Packed.classes({ 1: 1, 2: 2 }), Packed.classes({ 3: 1 }), Packed.classes({ 4: 1 }),
            [undefined, [{ back: [2, 1], ahead: [1], records: [[0, 1]] }]])],
        ["coverages", Context.chainedByCoverage([[2], [1]], [[3]], [[4]], [[0, 1]])]
    ];
    for (const [message, table] of formats) {
        const font = cases.font({ type: 8, subtables: [table] }, nested);
        cases.check(runner, font, "ABCD", [[0, 0], [350, 0], [750, 100], [1200, 0]], message);
        cases.check(runner, font, "BACD", [[0, 0], [400, 0], [750, 0], [1200, 0]], message);
    }
});

suite.test("Lookup type 9", "stands for the subtable it points to with a 32-bit offset", (runner) => {
    const [far] = Positioning.pairs({ 1: [[2, { xAdvance: -100 }]] }).subtables;
    cases.check(runner, cases.font(Positioning.extension(2, far, 70000)), "AB", [[0, 0], [250, 0]]);
});

suite.test("GDEF", "is not needed to tell a combining mark from a letter", (runner) => {
    const joined = { features: [["liga", [0]]], lookups: [Substitution.ligature({ 1: [[9, 2]] }, { flag: 0x08 })] };
    const font = new OpenTypeFont({ characters: MARKED, tables: { "GSUB": new LayoutTable(joined).build() } });
    const found = probe.indexes(runner, font, "A\u0301B");
    assert.deepEqual(found, [9, 3], "without a glyph class table the program keeps the classes itself");
});

suite.test("kern and GPOS", "applies the kern table when the language system has no kern lookups", (runner) => {
    const unrelated = Positioning.single([2], { yPlacement: 100 });
    const none = cases.kerned({ features: [["test", [0]]], lookups: [unrelated] });
    cases.check(runner, none, "AAB", [[0, 0], [250, 0], [600, 100]], "GPOS without kern, and its other features still apply");
    const other = cases.kerned({
        scripts: { grek: { usual: { features: [0] } }, latn: { usual: { features: [] } } }, features: [["kern", [0]]],
        lookups: [Positioning.pairs({ 1: [[1, { xAdvance: -50 }]] })]
    });
    cases.check(runner, other, "AA", [[0, 0], [250, 0]], "kern lookups of another script");
});

suite.test("kern and GPOS", "ignores the kern table when the language system has kern lookups", (runner) => {
    const font = cases.kerned({ features: [["kern", [0]]], lookups: [Positioning.pairs({ 1: [[2, { xAdvance: -50 }]] })] });
    cases.check(runner, font, "AAB", [[0, 0], [350, 0], [650, 0]]);
});
