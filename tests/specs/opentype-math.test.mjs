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
import { ColorTables } from "../support/ColorTables.mjs";
import { Expect } from "../support/Expect.mjs";
import { FontProbe } from "../support/FontProbe.mjs";
import { LayoutTable, Substitution } from "../support/LayoutTable.mjs";
import { MathTable } from "../support/MathTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const BLUE = "#0000ff";
const [SUM, INTEGRAL, ITALIC_I, ROOT, PAREN, HAT] = [4, 5, 6, 7, 8, 13];
const TEXT = (letter) => "<mtext>" + letter + "</mtext>";

class MathCases {
    font({ constants, heights = {}, layout, ...parts }) {
        // A, B and C are the glyphs 1 to 3: 800 units high, on the baseline, and 350, 400 and 450 wide.
        const outlines = Object.fromEntries(Object.entries(heights).map(([glyph, height]) => [glyph,
            ColorTables.rectangle(50, 0, 250 + 50 * glyph, height)]));
        return new OpenTypeFont({
            count: 16, outlines,
            characters: [[0x28, PAREN], [0x41, 1], [0x42, 2], [0x43, 3], [0x5e, HAT], [0x2211, SUM], [0x221a, ROOT], [0x222b, INTEGRAL],
                [0x1d456, ITALIC_I]],
            tables: {
                "MATH": MathTable.build({ constants: { scriptPercentScaleDown: 70, scriptScriptPercentScaleDown: 50, ...constants }, ...parts }),
                ...(layout === undefined ? {} : { "GSUB": layout.build() })
            }
        });
    }

    layout(tag, lookup) {
        // The Latin and the default script have the same feature, which gives glyph 14: only that of the script 'math' is right.
        const other = Substitution.single({ 1: 14, 2: 14, 3: 14, [ITALIC_I]: 14, [HAT]: 14 });
        return new LayoutTable({
            features: [[tag, [0]], [tag, [1]]], lookups: [lookup, other],
            scripts: { DFLT: { usual: { features: [1] } }, latn: { usual: { features: [1] } }, math: { usual: { features: [0] } } }
        });
    }

    render(runner, parts, content, display = true) {
        const math = "<math xmlns=\"http://www.w3.org/1998/Math/MathML\"" + (display ? " display=\"block\"" : "") + ">" + content + "</math>";
        const page = probe.render(runner, this.font(parts), math, "color: " + BLUE, { markup: true, extra: "math, math * { font-family: Own }" }).page();
        const glyphs = page.of("glyph").map((glyph) => ({ ...glyph, index: Math.round((glyph.width / glyph.size * 1000 - 300) / 50) }));
        const letters = Object.fromEntries(["A", "B", "C"].map((letter, i) => [letter, glyphs.find((glyph) => glyph.index === i + 1)]));
        return { page, glyphs, ...letters };
    }

    rise(from, to) {
        return (from.y - to.y) * 10;
    }

    fenced(half) {
        // MathML Core: an mrow with only an operator and space-like elements, as mspace and mtext are, is itself an operator
        // that the row around it stretches. The number keeps the parenthesis to the height of its own mrow.
        return "<mrow><mo>(</mo><mpadded height=\"" + half + "px\" depth=\"" + half + "px\"><mn>B</mn></mpadded></mrow>" + TEXT("C");
    }

    signs(glyphs) {
        return glyphs.filter((glyph) => glyph.index !== 2 && glyph.index !== 3);
    }
}

const suite = new SpecSuite("opentype-math");
const cases = new MathCases();
const probe = new FontProbe();

suite.test("MathConstants", "place the parts of a fraction in display style", (runner) => {
    const constants = { axisHeight: 250, fractionRuleThickness: 60, fractionNumeratorDisplayStyleShiftUp: 700, fractionDenominatorDisplayStyleShiftDown: 900,
        fractionNumeratorShiftUp: 555, fractionDenominatorShiftDown: 555 };
    const content = "<mfrac>" + TEXT("A") + TEXT("B") + "</mfrac>" + TEXT("C");
    const { page, A, B, C } = cases.render(runner, { constants }, content);
    Expect.near(cases.rise(C, A), 700, "numerator", 3);
    Expect.near(cases.rise(C, B), -900, "denominator", 3);
    Expect.box(page.ink(BLUE), { y: C.y - 28, height: 6 }, "rule centered on the axis", 0.3);
    // The bar goes from 220 to 280: the gaps move the numerator up and the denominator down.
    const gaps = { ...constants, fractionNumDisplayStyleGapMin: 600, fractionDenomDisplayStyleGapMin: 500 };
    const moved = cases.render(runner, { constants: gaps }, content);
    Expect.near(cases.rise(moved.C, moved.A), 880, "numerator with its gap", 3);
    Expect.near(cases.rise(moved.C, moved.B), -1080, "denominator with its gap", 3);
});

suite.test("MathConstants", "place the parts of a fraction inside a line", (runner) => {
    const constants = { axisHeight: 250, fractionRuleThickness: 60, fractionNumeratorShiftUp: 500, fractionDenominatorShiftDown: 600,
        fractionNumeratorDisplayStyleShiftUp: 999, fractionDenominatorDisplayStyleShiftDown: 999 };
    const content = "<mfrac>" + TEXT("A") + TEXT("B") + "</mfrac>" + TEXT("C");
    const { A, B, C } = cases.render(runner, { constants }, content, false);
    Expect.near(A.size, 70, "size of a script");
    Expect.near(cases.rise(C, A), 500, "numerator", 3);
    Expect.near(cases.rise(C, B), -600, "denominator", 3);
    const gaps = { ...constants, fractionNumeratorGapMin: 400, fractionDenominatorGapMin: 300 };
    const moved = cases.render(runner, { constants: gaps }, content, false);
    Expect.near(cases.rise(moved.C, moved.A), 680, "numerator with its gap", 3);
    // The denominator is 560 units high at 70 percent.
    Expect.near(cases.rise(moved.C, moved.B), -640, "denominator with its gap", 3);
});

suite.test("MathConstants", "give the sizes of the first two levels of scripts", (runner) => {
    const content = "<msup>" + TEXT("A") + "<msup>" + TEXT("B") + TEXT("C") + "</msup></msup>";
    const { A, B, C } = cases.render(runner, { constants: { superscriptShiftUp: 400 } }, content);
    [[A, 100], [B, 70], [C, 50]].forEach(([glyph, size], level) => Expect.near(glyph.size, size, "level " + level));
});

suite.test("MathConstants", "place superscripts", (runner) => {
    const script = "<msup><mrow>" + TEXT("C") + TEXT("A") + "</mrow>" + TEXT("B") + "</msup>";
    // With no other constant the base would push the superscript up to its own top.
    const free = { superscriptShiftUp: 400, superscriptShiftUpCramped: 300, superscriptBaselineDropMax: 1000 };
    const rise = (constants, content = script) => {
        const { A, B } = cases.render(runner, { constants: { ...free, ...constants } }, content);
        return cases.rise(A, B);
    };
    Expect.near(rise({}), 400, "superscriptShiftUp", 3);
    Expect.near(rise({}, "<msqrt>" + script + "</msqrt>"), 300, "superscriptShiftUpCramped", 3);
    Expect.near(rise({ superscriptBottomMin: 500 }), 500, "superscriptBottomMin", 3);
    Expect.near(rise({ superscriptBaselineDropMax: 200 }), 600, "superscriptBaselineDropMax", 3);
});

suite.test("MathConstants", "place subscripts", (runner) => {
    const content = "<msub><mrow>" + TEXT("C") + TEXT("A") + "</mrow>" + TEXT("B") + "</msub>";
    const drop = (constants) => {
        const { A, B } = cases.render(runner, { constants: { subscriptShiftDown: 200, subscriptTopMax: 1000, ...constants } }, content);
        return cases.rise(B, A);
    };
    Expect.near(drop({}), 200, "subscriptShiftDown", 3);
    Expect.near(drop({ subscriptTopMax: 100 }), 460, "subscriptTopMax", 3);
    Expect.near(drop({ subscriptBaselineDropMin: 300 }), 300, "subscriptBaselineDropMin", 3);
});

suite.test("MathConstants", "keep a gap between a superscript and a subscript", (runner) => {
    const content = "<msubsup>" + TEXT("C") + TEXT("A") + TEXT("B") + "</msubsup>";
    const constants = { subscriptShiftDown: 200, subscriptTopMax: 1000, superscriptShiftUp: 400, superscriptBaselineDropMax: 1000,
        subSuperscriptGapMin: 300, superscriptBottomMaxWithSubscript: 500 };
    // The gap is 400 - (560 - 200) = 40: the superscript goes up to 500 and the subscript down by the rest.
    const { A, B, C } = cases.render(runner, { constants }, content);
    Expect.near(cases.rise(C, B), 500, "superscript", 3);
    Expect.near(cases.rise(C, A), -360, "subscript", 3);
});

suite.test("MathConstants", "add space after a script", (runner) => {
    const content = "<msup>" + TEXT("A") + TEXT("B") + "</msup>" + TEXT("C");
    const { A, C } = cases.render(runner, { constants: { superscriptShiftUp: 400, spaceAfterScript: 50 } }, content);
    Expect.near(C.x - A.x, 35 + 28 + 5, "base, script and space", 0.3);
});

suite.test("MathConstants", "place the limits of a large operator", (runner) => {
    const content = "<munderover><mo>\u2211</mo>" + TEXT("A") + TEXT("B") + "</munderover>";
    const vertical = { [SUM]: { variants: [[SUM, 800], [14, 1200], [15, 2000]] } };
    const limits = (constants) => {
        const parts = { constants: { displayOperatorMinHeight: 1000, ...constants }, vertical, heights: { 14: 1200, 15: 2000 } };
        const { glyphs, A, B } = cases.render(runner, parts, content);
        const operator = glyphs.find((glyph) => glyph.index === 14);
        assert.ok(operator !== undefined, "displayOperatorMinHeight chooses the variant of 1200 units");
        return [cases.rise(operator, B) - 1200, -cases.rise(operator, A)];
    };
    const far = limits({ upperLimitGapMin: 100, upperLimitBaselineRiseMin: 300, lowerLimitGapMin: 100, lowerLimitBaselineDropMin: 900 });
    Expect.near(far[0], 300, "upperLimitBaselineRiseMin", 3);
    Expect.near(far[1], 900, "lowerLimitBaselineDropMin", 3);
    const near = limits({ upperLimitGapMin: 500, upperLimitBaselineRiseMin: 300, lowerLimitGapMin: 500, lowerLimitBaselineDropMin: 900 });
    Expect.near(near[0], 500, "upperLimitGapMin", 3);
    Expect.near(near[1], 1060, "lowerLimitGapMin and the height of the limit", 3);
});

suite.test("MathConstants", "place the bar of a radical", (runner) => {
    const content = "<msqrt>" + TEXT("A") + "</msqrt>";
    for (const [display, gap] of [[true, 100], [false, 30]]) {
        // The sign is as high as the expression, the gap and the bar, so that nothing has to be added to the gap.
        const height = 800 + gap + 50;
        const parts = {
            constants: { radicalVerticalGap: 30, radicalDisplayStyleVerticalGap: 100, radicalRuleThickness: 50 }, heights: { [ROOT]: height },
            vertical: { [ROOT]: { variants: [[ROOT, height]] } }
        };
        const { page, A } = cases.render(runner, parts, content, display);
        Expect.box(page.ink(BLUE), { y: A.y - 80 - gap / 10 - 5, height: 5 }, "bar, display " + display, 0.3);
    }
});

suite.test("MathConstants", "place the degree of a radical", (runner) => {
    const parts = {
        constants: { radicalDisplayStyleVerticalGap: 100, radicalRuleThickness: 50, radicalKernBeforeDegree: 100, radicalKernAfterDegree: -50,
            radicalDegreeBottomRaisePercent: 60 }, heights: { [ROOT]: 950 }, vertical: { [ROOT]: { variants: [[ROOT, 950]] } }
    };
    const { A, B, C } = cases.render(runner, parts, TEXT("C") + "<mroot>" + TEXT("A") + TEXT("B") + "</mroot>");
    Expect.near(B.size, 50, "second level");
    Expect.near(B.x - C.x, 45 + 10, "kern before the degree", 0.3);
    Expect.near(A.x - B.x, 20 - 5 + 65, "degree, kern after it and radical sign", 0.3);
    Expect.near(cases.rise(A, B), 570, "60 percent of the height of the sign", 3);
});

suite.test("MathVariants", "take the first glyph that is large enough", (runner) => {
    const vertical = { [PAREN]: { variants: [[PAREN, 800], [14, 1200], [15, 2000]] } };
    const heights = { 14: 1200, 15: 2000 };
    for (const [half, index] of [[40, PAREN], [60, 14], [61, 15]]) {
        const { glyphs, C } = cases.render(runner, { vertical, heights }, cases.fenced(half));
        const [paren] = cases.signs(glyphs);
        assert.equal(paren.index, index, "for " + 2 * half + "px");
        // Centered on the axis, which is on the baseline here.
        Expect.near(paren.y - C.y, { [PAREN]: 40, 14: 60, 15: 100 }[index], "position", 0.3);
    }
});

suite.test("GlyphAssembly", "repeats the extenders and overlaps the connectors evenly", (runner) => {
    // MathML Core 5.3.1 rejects an assembly with a connector shorter than the smallest overlap, those of its ends included.
    const assembly = [[9, 100, 100, 500], [10, 100, 100, 400, true], [11, 100, 100, 500]];
    const parts = {
        overlap: 20, vertical: { [PAREN]: { variants: [[PAREN, 800]], assembly } }, heights: { 9: 500, 10: 400, 11: 500 }
    };
    const pieces = (half) => {
        const { glyphs, C } = cases.render(runner, parts, cases.fenced(half));
        return cases.signs(glyphs).sort((a, b) => b.y - a.y).map((glyph) => [glyph.index, cases.rise(C, glyph)]);
    };
    // Two extenders reach at most 1740 units, three of them 2000 with overlaps of 50 units.
    const long = pieces(100);
    assert.deepEqual(long.map((piece) => piece[0]), [9, 10, 10, 10, 11], "bottom, three extenders and top");
    [-1000, -550, -200, 150, 500].forEach((place, i) => Expect.near(long[i][1], place, "piece " + i, 4));
    // Without extenders the two ends reach from 900 to 980 units.
    const short = pieces(47.5);
    assert.deepEqual(short.map((piece) => piece[0]), [9, 11], "the extender can be left out");
    Expect.near(short[1][1] - short[0][1], 450, "overlap of 50 units", 4);
});

suite.test("MathTopAccentAttachment", "aligns the points of the accent and of its base", (runner) => {
    const content = "<mover accent=\"true\">" + TEXT("A") + "<mo>^</mo></mover>";
    const shift = (accents) => {
        const { glyphs, A } = cases.render(runner, { accents }, content);
        return (glyphs.find((glyph) => glyph.index === HAT).x - A.x) * 10;
    };
    Expect.near(shift({ 1: 300, [HAT]: 100 }), 200, "both points", 3);
    // Without a point, the middle of the advance width: 175 for the base and 475 for the accent.
    Expect.near(shift({ 1: 300 }), 300 - 475, "only that of the base", 3);
    Expect.near(shift({ [HAT]: 100 }), 175 - 100, "only that of the accent", 3);
});

suite.test("Script tag math", "gives the script-style forms of ssty by the level of the script", (runner) => {
    // The example of the registry: the exponent takes the first alternate and the exponent of the exponent the second one.
    const layout = cases.layout("ssty", Substitution.alternate({ 1: [9, 9], 2: [10, 11], 3: [11, 12] }));
    const content = "<msup>" + TEXT("A") + "<msup>" + TEXT("B") + TEXT("C") + "</msup></msup>";
    const { glyphs } = cases.render(runner, { constants: { superscriptShiftUp: 400 }, layout }, content);
    const found = [...glyphs].sort((a, b) => b.size - a.size).map((glyph) => [glyph.index, Math.round(glyph.size)]);
    assert.deepEqual(found, [[1, 100], [10, 70], [12, 50]]);
});

suite.test("Script tag math", "gives the flattened accents of flac over a base higher than flattenedAccentBaseHeight", (runner) => {
    const layout = cases.layout("flac", Substitution.single({ [HAT]: 9 }));
    const content = "<mover accent=\"true\">" + TEXT("A") + "<mo>^</mo></mover>";
    // The base is 800 units high.
    for (const [height, accent] of [[700, 9], [900, HAT]]) {
        const { glyphs } = cases.render(runner, { constants: { accentBaseHeight: 500, flattenedAccentBaseHeight: height }, layout }, content);
        assert.deepEqual(glyphs.map((glyph) => glyph.index).sort((a, b) => a - b), [1, accent], "limit of " + height);
    }
});

suite.test("Script tag math", "gives the dotless forms of dtls under an accent only", (runner) => {
    const layout = cases.layout("dtls", Substitution.single({ [ITALIC_I]: 9 }));
    const letter = "<mi>\u{1D456}</mi>";
    const indexes = (content) => cases.render(runner, { layout }, content).glyphs.map((glyph) => glyph.index).sort((a, b) => a - b);
    assert.deepEqual(indexes("<mover accent=\"true\">" + letter + "<mo>^</mo></mover>"), [9, HAT], "with an accent");
    assert.deepEqual(indexes(letter), [ITALIC_I], "alone");
});

suite.test("MathItalicsCorrectionInfo","moves the superscript of an integral away from its subscript", (runner) => {
    const content = "<msubsup><mo>\u222b</mo>" + TEXT("A") + TEXT("B") + "</msubsup>";
    const constants = { superscriptShiftUp: 400, subscriptShiftDown: 200 };
    for (const correction of [0, 200]) {
        const { A, B } = cases.render(runner, { constants, italics: { [INTEGRAL]: correction } }, content);
        Expect.near((B.x - A.x) * 10, correction, "correction of " + correction, 3);
    }
});

suite.test("MathKernInfo", "kerns scripts by the values at the two correction heights", (runner) => {
    const constants = { superscriptShiftUp: 400, superscriptBaselineDropMax: 1000, subscriptShiftDown: 200, subscriptTopMax: 1000 };
    const constant = { heights: [], values: [-100] };
    const kerns = {
        1: { topRight: { heights: [500], values: [-50, -200] }, bottomRight: { heights: [100], values: [-300, -50] } },
        2: { bottomLeft: constant, topLeft: constant }
    };
    const gap = (element) => {
        const { A, B } = cases.render(runner, { constants, kerns }, "<" + element + ">" + TEXT("A") + TEXT("B") + "</" + element + ">");
        return (B.x - A.x) * 10 - 350;
    };
    // The bottom of the script, at 400, gives -50 and the top of the base, at 800, gives -200; the script adds -70.
    Expect.near(gap("msup"), -270, "superscript", 3);
    // The top of the script, at 360, gives -50 and the bottom of the base, at 0, gives -300.
    Expect.near(gap("msub"), -370, "subscript", 3);
});
