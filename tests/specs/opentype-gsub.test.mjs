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
import { Context, LayoutTable, Packed, Substitution } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class SubstitutionCases {
    check(runner, lookups, pairs, message = "") {
        const font = new OpenTypeFont({ tables: { "GSUB": LayoutTable.one(...lookups) } });
        for (const [text, expected] of pairs) {
            assert.deepEqual(probe.indexes(runner, font, text, "font-feature-settings: \"test\""), expected, message + " " + text);
        }
    }
}

const suite = new SpecSuite("opentype-gsub");
const cases = new SubstitutionCases();
const probe = new FontProbe();

suite.test("Lookup type 1", "format 1 adds a constant to the glyph index, modulo 65536", (runner) => {
    cases.check(runner, [Substitution.delta(Packed.coverageRanges([[1, 3]]), 6)], [["ABCD", [7, 8, 9, 4]]], "positive");
    cases.check(runner, [Substitution.delta(Packed.coverage([7, 9]), -5)], [["GHI", [2, 8, 4]]], "negative");
});

suite.test("Lookup type 1", "format 2 takes the substitute at the coverage index", (runner) => {
    cases.check(runner, [Substitution.single({ 1: 12, 2: 5, 4: 1 })], [["ABCD", [12, 5, 3, 1]]]);
});

suite.test("Lookup type 2", "replaces one glyph with several, in the order of the text", (runner) => {
    cases.check(runner, [Substitution.multiple({ 1: [4, 5, 6], 2: [7] })], [["ABC", [4, 5, 6, 7, 3]], ["AA", [4, 5, 6, 4, 5, 6]]]);
});

suite.test("Lookup type 2", "does not process the glyphs it has just written", (runner) => {
    cases.check(runner, [Substitution.multiple({ 1: [1, 2], 2: [3, 3] })], [["A", [1, 2]], ["AB", [1, 2, 3, 3]]]);
});

suite.test("Lookup type 3", "offers alternates by number", (runner) => {
    const font = new OpenTypeFont({ tables: { "GSUB": LayoutTable.one(Substitution.alternate({ 1: [7, 8, 9], 3: [10, 11] })) } });
    for (const [value, expected] of [[1, [7, 2, 10]], [2, [8, 2, 11]]]) {
        assert.deepEqual(probe.indexes(runner, font, "ABC", "font-feature-settings: \"test\" " + value), expected, "alternate " + value);
    }
    assert.deepEqual(probe.indexes(runner, font, "A", "font-feature-settings: \"test\" 3"), [9], "alternate 3");
});

suite.test("Lookup type 4", "replaces a sequence with a ligature, the preferred one first", (runner) => {
    const preferred = [Substitution.ligature({ 1: [[9, 1, 2], [8, 1], [7, 2]], 5: [[10, 6, 3]] })];
    cases.check(runner, preferred, [["AAB", [9]], ["AAC", [8, 3]], ["AB", [7]], ["ACB", [1, 3, 2]], ["EFC", [10]], ["EF", [5, 6]]]);
    const shadowed = [Substitution.ligature({ 1: [[8, 1], [9, 1, 2]] })];
    cases.check(runner, shadowed, [["AAB", [8, 2]]], "a shorter ligature that comes first");
});

suite.test("Lookup type 4", "goes on after the glyphs of the ligature", (runner) => {
    cases.check(runner, [Substitution.ligature({ 1: [[9, 1]] })], [["AAA", [9, 1]], ["AAAA", [9, 9]]]);
});

suite.test("Lookup type 5", "format 1 matches sequences of glyphs, and the first rule that matches wins", (runner) => {
    // The example of the chapter: abc becomes cba with one single substitution at each end.
    const swap = [{ type: 5, subtables: [Context.glyphs({ 1: [{ rest: [2, 3], records: [[0, 1], [2, 2]] }] })] },
        Substitution.single({ 1: 3 }), Substitution.single({ 3: 1 })];
    cases.check(runner, swap, [["ABC", [3, 2, 1]], ["ABD", [1, 2, 4]]], "reversed");
    const rules = [{ type: 5, subtables: [Context.glyphs({
        1: [{ rest: [2], records: [[0, 1]] }, { rest: [2, 3], records: [[0, 2]] }], 4: [{ rest: [5, 6], records: [[1, 2]] },
            { rest: [5], records: [[1, 1]] }]
    })] }, Substitution.single({ 1: 10, 5: 11 }), Substitution.single({ 1: 12, 5: 12 })];
    cases.check(runner, rules, [["ABC", [10, 2, 3]], ["DEF", [4, 12, 6]], ["DEA", [4, 11, 1]]], "order of the rules");
});

suite.test("Lookup type 5", "format 1 replaces both spaces around a dash as example 7 does", (runner) => {
    const lookups = [{ type: 5, subtables: [Context.glyphs({ 1: [{ rest: [2], records: [[0, 1]] }], 2: [{ rest: [1], records: [[1, 1]] }] })] },
        Substitution.single({ 1: 7 })];
    cases.check(runner, lookups, [["AB", [7, 2]], ["BA", [2, 7]], ["AA", [1, 1]]]);
});

suite.test("Lookup type 5", "format 2 matches classes as example 8 does", (runner) => {
    // Class 1 is a mark, class 2 a high base and class 3 a very high one; each base chooses its form of the mark.
    const classes = Packed.classes({ 1: 2, 2: 2, 3: 3, 4: 1 });
    const lookups = [{ type: 5, subtables: [Context.byClass([1, 2, 3], classes, [undefined, undefined, [{ rest: [1], records: [[1, 1]] }],
        [{ rest: [1], records: [[1, 2]] }]])] }, Substitution.single({ 4: 8 }), Substitution.single({ 4: 9 })];
    cases.check(runner, lookups, [["AD", [1, 8]], ["BD", [2, 8]], ["CD", [3, 9]], ["ED", [5, 4]]]);
});

suite.test("Lookup type 5", "format 3 matches coverages, which may overlap", (runner) => {
    const lookups = [{ type: 5, subtables: [Context.byCoverage([[1, 2, 3], [4], [2, 3]], [[0, 1], [2, 2]])] },
        Substitution.single({ 1: 7, 2: 8, 3: 9 }), Substitution.single({ 2: 10, 3: 11 })];
    cases.check(runner, lookups, [["BDB", [8, 4, 10]], ["ADC", [7, 4, 11]], ["ADA", [1, 4, 1]]]);
});

suite.test("Lookup type 5", "counts positions in the sequence as the records before it left it", (runner) => {
    // The example of the chapter: a ligature of the middle glyphs, then a substitution of what is now the third glyph.
    const lookups = [{ type: 5, subtables: [Context.glyphs({ 1: [{ rest: [2, 3, 4], records: [[1, 1], [2, 2]] }] })] },
        Substitution.ligature({ 2: [[9, 3]] }), Substitution.single({ 4: 12 })];
    cases.check(runner, lookups, [["ABCD", [1, 9, 12]]], "after a ligature");
    const longer = [{ type: 5, subtables: [Context.glyphs({ 1: [{ rest: [2], records: [[0, 1], [2, 2]] }] })] },
        Substitution.multiple({ 1: [5, 6] }), Substitution.single({ 2: 12 })];
    cases.check(runner, longer, [["AB", [5, 6, 12]]], "after a multiple substitution");
    const ordered = [{ type: 5, subtables: [Context.glyphs({ 1: [{ rest: [2], records: [[0, 1], [0, 2]] }] })] },
        Substitution.single({ 1: 7 }), Substitution.single({ 1: 8, 7: 9 })];
    cases.check(runner, ordered, [["AB", [9, 2]]], "two records at one position");
});

suite.test("Lookup type 5", "goes on after the input sequence", (runner) => {
    const lookups = [{ type: 5, subtables: [Context.byCoverage([[1], [1]], [[0, 1]])] }, Substitution.single({ 1: 9 })];
    cases.check(runner, lookups, [["AAAA", [9, 1, 9, 1]]]);
});

suite.test("Lookup type 6", "format 1 takes the backtrack sequence in reverse and the lookahead in order", (runner) => {
    const lookups = [{ type: 6, subtables: [Context.chainedGlyphs({ 3: [{ back: [2, 1], rest: [4], ahead: [5, 6], records: [[0, 1], [1, 1]] }] })] },
        Substitution.single({ 3: 9, 4: 10 })];
    cases.check(runner, lookups, [["ABCDEF", [1, 2, 9, 10, 5, 6]], ["BACDEF", [2, 1, 3, 4, 5, 6]], ["ABCDFE", [1, 2, 3, 4, 6, 5]],
        ["CDEF", [3, 4, 5, 6]]]);
});

suite.test("Lookup type 6", "format 2 has classes of their own for the three sequences", (runner) => {
    // Glyph 1 is class 1 before the input, class 2 inside it and class 3 after it.
    const lookups = [{ type: 6, subtables: [Context.chainedByClass([1, 2], Packed.classes({ 1: 1 }), Packed.classes({ 1: 2, 2: 2 }),
        Packed.classes({ 1: 3 }), [undefined, undefined, [{ back: [1], ahead: [3], records: [[0, 1]] }]])] }, Substitution.single({ 1: 9, 2: 10 })];
    cases.check(runner, lookups, [["ABA", [1, 10, 1]], ["BBA", [2, 2, 1]], ["ABB", [1, 2, 2]]]);
});

suite.test("Lookup type 6", "format 3 matches coverages before, in and after the input", (runner) => {
    const lookups = [{ type: 6, subtables: [Context.chainedByCoverage([[1, 2], [5]], [[3]], [[4, 5]], [[0, 1]])] }, Substitution.single({ 3: 9 })];
    cases.check(runner, lookups, [["EACD", [5, 1, 9, 4]], ["EBCE", [5, 2, 9, 5]], ["AECD", [1, 5, 3, 4]], ["EACA", [5, 1, 3, 1]]]);
});

suite.test("Lookup type 6", "goes on right after the input and does not skip the lookahead", (runner) => {
    const lookups = [{ type: 6, subtables: [Context.chainedByCoverage([], [[1]], [[1]], [[0, 1]])] }, Substitution.single({ 1: 9 })];
    cases.check(runner, lookups, [["AAAA", [9, 9, 9, 1]]]);
});

suite.test("Lookup type 7", "stands for the subtables it points to, beyond the reach of 16-bit offsets", (runner) => {
    const [far] = Substitution.ligature({ 1: [[9, 2]] }).subtables;
    cases.check(runner, [Substitution.extension(4, far, 70000)], [["ABA", [9, 1]]], "ligatures");
    const nested = [Substitution.extension(6, Context.chainedByCoverage([], [[1]], [[2]], [[0, 1]])),
        Substitution.extension(1, Substitution.single({ 1: 9 }).subtables[0])];
    cases.check(runner, nested, [["AB", [9, 2]]], "a contextual lookup and its nested one");
});

suite.test("Lookup type 8", "substitutes from the end of the text to its start", (runner) => {
    // Each new glyph is the lookahead of the glyph before it, which a forward pass would not see.
    cases.check(runner, [Substitution.reverse({ 1: 2 }, [], [[2]])], [["AAAB", [2, 2, 2, 2]], ["ABAC", [2, 2, 1, 3]]], "lookahead");
    cases.check(runner, [Substitution.reverse({ 3: 9 }, [[2], [1]], [[4], [5]])], [["ABCDE", [1, 2, 9, 4, 5]], ["BACDE", [2, 1, 3, 4, 5]],
        ["ABCED", [1, 2, 3, 5, 4]]], "both sequences");
});
