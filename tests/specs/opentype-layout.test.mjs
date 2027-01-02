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
import { FontProbe } from "../support/FontProbe.mjs";
import { Context, GlyphDefinitions, LayoutTable, Packed, Substitution } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class LayoutCases {
    font(options, definitions) {
        const tables = { "GSUB": new LayoutTable(options).build() };
        if (definitions !== undefined) {
            tables["GDEF"] = GlyphDefinitions.build(definitions);
        }
        return new OpenTypeFont({ tables });
    }

    filtered(runner, text, flags, definitions, expected, message) {
        // The lookup joins A and B in glyph 9; what lies between them is skipped or not according to the flags.
        const font = this.font({ features: [["test", [0]]], lookups: [Substitution.ligature({ 1: [[9, 2]] }, flags)] }, definitions);
        assert.deepEqual(probe.indexes(runner, font, text, ON), expected, message);
    }

    systems(definition) {
        // Feature n turns A into glyph 5 + n.
        const lookups = [5, 6, 7].map((glyph) => Substitution.single({ 1: glyph }));
        return this.font({ scripts: definition, features: lookups.map((unused, i) => ["test", [i]]), lookups });
    }
}

const suite = new SpecSuite("opentype-layout");
const cases = new LayoutCases();
const probe = new FontProbe();
const ON = "font-feature-settings: \"test\"";

suite.test("ScriptList", "uses the table of the script of the text, and DFLT when there is none", (runner) => {
    const both = cases.systems({ DFLT: { usual: { features: [0] } }, latn: { usual: { features: [1] } } });
    assert.deepEqual(probe.indexes(runner, both, "A", ON), [6], "Latin");
    const other = cases.systems({ DFLT: { usual: { features: [0] } }, grek: { usual: { features: [1] } } });
    assert.deepEqual(probe.indexes(runner, other, "A", ON), [5], "DFLT");
});

suite.test("ScriptList", "uses DFLT for text that has no script", (runner) => {
    const lookups = [Substitution.single({ 1: 5 }), Substitution.single({ 1: 6 })];
    const table = new LayoutTable({
        scripts: { DFLT: { usual: { features: [0] } }, latn: { usual: { features: [1] } } }, features: [["test", [0]], ["test", [1]]], lookups
    });
    const font = new OpenTypeFont({ characters: [[0x2b, 1]], tables: { "GSUB": table.build() } });
    assert.deepEqual(probe.indexes(runner, font, "+", ON), [5]);
});

suite.test("Script table", "uses one language system, its own or the default one, never both", (runner) => {
    const font = cases.systems({ latn: { usual: { features: [0] }, languages: { "TRK ": { features: [1] }, "DEU ": { features: [] } } } });
    assert.deepEqual(probe.indexes(runner, font, "A", ON), [5], "no language");
    assert.deepEqual(probe.indexes(runner, font, "A", ON, { attributes: " xml:lang=\"tr\"" }), [6], "Turkish");
    assert.deepEqual(probe.indexes(runner, font, "A", ON, { attributes: " xml:lang=\"de\"" }), [1], "German has no feature");
    assert.deepEqual(probe.indexes(runner, font, "A", ON, { attributes: " xml:lang=\"fr\"" }), [5], "French is not in the font");
});

suite.test("Script table", "may have no default language system", (runner) => {
    const font = cases.systems({ latn: { languages: { "TRK ": { features: [1] } } } });
    assert.deepEqual(probe.indexes(runner, font, "A", ON), [1], "nothing applies");
    assert.deepEqual(probe.indexes(runner, font, "A", ON, { attributes: " xml:lang=\"tr\"" }), [6], "Turkish");
});

suite.test("ScriptList", "uses a language system of the DFLT script", (runner) => {
    const font = cases.systems({ DFLT: { usual: { features: [0] }, languages: { "TRK ": { features: [1] } } } });
    assert.deepEqual(probe.indexes(runner, font, "A", ON, { attributes: " xml:lang=\"tr\"" }), [6]);
});

suite.test("LangSys table", "applies the required feature without being asked", (runner) => {
    const lookups = [Substitution.single({ 1: 5 }), Substitution.single({ 2: 6 })];
    const font = cases.font({
        scripts: { latn: { usual: { features: [0], required: 1 } } }, features: [["aaaa", [0]], ["bbbb", [1]]], lookups
    });
    assert.deepEqual(probe.indexes(runner, font, "AB"), [1, 6], "only the required one");
    assert.deepEqual(probe.indexes(runner, font, "AB", "font-feature-settings: \"aaaa\""), [5, 6], "both");
});

suite.test("Feature table", "applies all its lookups, in the order of the LookupList", (runner) => {
    const lookups = [Substitution.single({ 1: 2 }), Substitution.single({ 2: 3 })];
    const reversed = cases.font({ features: [["test", [1, 0]]], lookups });
    assert.deepEqual(probe.indexes(runner, reversed, "A", ON), [3], "indices of a feature may be in any order");
    const split = cases.font({ features: [["aaaa", [1]], ["bbbb", [0]]], lookups });
    assert.deepEqual(probe.indexes(runner, split, "A", "font-feature-settings: \"aaaa\", \"bbbb\""), [3], "lookups of two features are interleaved");
});

suite.test("Lookup table", "works on the results of the lookups before it and not on its own", (runner) => {
    const once = cases.font({ features: [["test", [0]]], lookups: [Substitution.single({ 1: 2, 2: 3 })] });
    assert.deepEqual(probe.indexes(runner, once, "AB", ON), [2, 3], "one substitution for each glyph");
    const twice = cases.font({ features: [["test", [0, 1]]], lookups: [Substitution.single({ 1: 2, 2: 3 }), Substitution.single({ 2: 4 })] });
    assert.deepEqual(probe.indexes(runner, twice, "AB", ON), [4, 3], "the second lookup sees the new glyphs");
});

suite.test("Lookup table", "stops at the first subtable that matches", (runner) => {
    const lookup = { type: 1, subtables: [...Substitution.single({ 1: 5 }).subtables, ...Substitution.single({ 1: 6, 2: 7 }).subtables] };
    const font = cases.font({ features: [["test", [0]]], lookups: [lookup] });
    assert.deepEqual(probe.indexes(runner, font, "AB", ON), [5, 7]);
});

suite.test("Lookup table", "applies to the text that has the feature and looks for its context outside", (runner) => {
    const lookups = [{ type: 6, subtables: [Context.chainedByCoverage([[1]], [[2]], [[3]], [[0, 1]])] }, Substitution.single({ 2: 9 })];
    const font = cases.font({ features: [["test", [0]]], lookups });
    const found = probe.indexes(runner, font, "A<b>B</b>CABC", "", { markup: true, extra: "b { " + ON + " }" });
    assert.deepEqual(found, [1, 9, 3, 1, 2, 3]);
});

suite.test("lookupFlag", "IGNORE_MARKS skips the marks between the glyphs of a sequence", (runner) => {
    const definitions = { classes: { 1: 1, 2: 1, 3: 3 } };
    cases.filtered(runner, "ACB", {}, definitions, [1, 3, 2], "no flag");
    cases.filtered(runner, "ACB", { flag: 0x08 }, definitions, [9, 3], "the mark stays after the ligature");
    cases.filtered(runner, "AAB", { flag: 0x08 }, definitions, [1, 9], "only marks are skipped");
});

suite.test("lookupFlag", "IGNORE_BASE_GLYPHS and IGNORE_LIGATURES skip glyphs of those classes", (runner) => {
    // Glyph 3 is a base, glyph 4 a ligature; A and B are marks so that they are never skipped here.
    const definitions = { classes: { 1: 3, 2: 3, 3: 1, 4: 2 } };
    cases.filtered(runner, "ACB", { flag: 0x02 }, definitions, [9, 3], "base glyph skipped");
    cases.filtered(runner, "ADB", { flag: 0x02 }, definitions, [1, 4, 2], "a ligature is not a base glyph");
    cases.filtered(runner, "ADB", { flag: 0x04 }, definitions, [9, 4], "ligature skipped");
    cases.filtered(runner, "ACB", { flag: 0x04 }, definitions, [1, 3, 2], "a base glyph is not a ligature");
});

suite.test("lookupFlag", "MARK_ATTACHMENT_CLASS_FILTER skips the marks of other classes", (runner) => {
    const definitions = { classes: { 1: 1, 2: 1, 3: 3, 4: 3 }, attachment: { 3: 1, 4: 2 } };
    cases.filtered(runner, "ADB", { flag: 0x0100 }, definitions, [9, 4], "class 2 is skipped");
    cases.filtered(runner, "ACB", { flag: 0x0100 }, definitions, [1, 3, 2], "class 1 is processed");
});

suite.test("lookupFlag", "USE_MARK_FILTERING_SET skips the marks that are not in the set", (runner) => {
    const definitions = { classes: { 1: 1, 2: 1, 3: 3, 4: 3 }, attachment: { 3: 1, 4: 2 }, sets: [[4], [3]] };
    cases.filtered(runner, "ADB", { flag: 0x10, set: 1 }, definitions, [9, 4], "not in set 1");
    cases.filtered(runner, "ACB", { flag: 0x10, set: 1 }, definitions, [1, 3, 2], "in set 1");
    // The set supersedes the attachment class, and IGNORE_MARKS both of them.
    cases.filtered(runner, "ADB", { flag: 0x0210, set: 1 }, definitions, [9, 4], "with class 2 asked for as well");
    cases.filtered(runner, "ACB", { flag: 0x18, set: 1 }, definitions, [9, 3], "with IGNORE_MARKS");
});

suite.test("lookupFlag", "of the main lookup governs the match and that of a nested lookup its own action", (runner) => {
    const main = { type: 5, flag: 0x08, subtables: [Context.byCoverage([[1], [2], [5]], [[1, 1]])] };
    const definitions = { classes: { 1: 1, 2: 1, 3: 3, 5: 1 } };
    const single = cases.font({ features: [["test", [0]]], lookups: [main, Substitution.single({ 2: 9 })] }, definitions);
    assert.deepEqual(probe.indexes(runner, single, "ACBE", ON), [1, 3, 9, 5], "positions count only the glyphs that matched");
    // The nested ligature B + E has a mark in between: without the flag of its own it does not apply.
    const strict = cases.font({ features: [["test", [0]]], lookups: [main, Substitution.ligature({ 2: [[9, 5]] })] }, definitions);
    assert.deepEqual(probe.indexes(runner, strict, "ABCE", ON), [1, 2, 3, 5], "nested lookup without the flag");
    const loose = cases.font({ features: [["test", [0]]], lookups: [main, Substitution.ligature({ 2: [[9, 5]] }, { flag: 0x08 })] }, definitions);
    assert.deepEqual(probe.indexes(runner, loose, "ABCE", ON), [1, 9, 3], "nested lookup with the flag");
});

suite.test("Coverage table", "gives the coverage index in both formats", (runner) => {
    const substitute = (coverage, glyphs) => cases.font({
        features: [["test", [0]]], lookups: [{ type: 1, subtables: [Packed.pack(2, Packed.at(coverage), glyphs.length, glyphs)] }]
    });
    const list = substitute(Packed.coverage([1, 3, 6]), [10, 11, 12]);
    assert.deepEqual(probe.indexes(runner, list, "ABCDF", ON), [10, 2, 11, 4, 12], "format 1");
    const ranges = substitute(Packed.coverageRanges([[1, 2], [5, 6]]), [9, 10, 11, 12]);
    assert.deepEqual(probe.indexes(runner, ranges, "ABCEF", ON), [9, 10, 3, 11, 12], "format 2");
});

suite.test("ClassDef table", "gives the class of a glyph in both formats, and 0 to the others", (runner) => {
    const lookups = (classes) => [
        { type: 5, subtables: [Context.byClass([1, 2, 3, 4], classes, [undefined, [{ rest: [2], records: [[0, 1]] }],
            [{ rest: [0], records: [[0, 1]] }]])] },
        Substitution.single({ 1: 9, 2: 9, 3: 9, 4: 9 })
    ];
    const array = Packed.classArray(1, [1, 1, 2]);
    const ranges = Packed.pack(2, 2, 1, 2, 1, 3, 3, 2);
    for (const [classes, message] of [[array, "format 1"], [ranges, "format 2"]]) {
        const font = cases.font({ features: [["test", [0]]], lookups: lookups(classes) });
        assert.deepEqual(probe.indexes(runner, font, "BC", ON), [9, 3], message + " class 1 then class 2");
        assert.deepEqual(probe.indexes(runner, font, "CD", ON), [9, 4], message + " class 2 then class 0");
        assert.deepEqual(probe.indexes(runner, font, "AB", ON), [1, 2], message + " class 1 then class 1");
    }
});
