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

import { Expect } from "../support/Expect.mjs";
import { ARROW, INTEGRAL, MathProbe, SUM } from "../support/MathProbe.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("mathml-core-scripts");
const probe = new MathProbe();
const RED = "#ff0000";
const MN = (letter) => "<mn>" + letter + "</mn>";
const LARGE = (glyph) => {
    // The large form is glyph 22, 1200 units high and with an italic correction of 200.
    return { inks: { 22: [0, 1200] }, vertical: { [glyph]: { variants: [[glyph, 800], [22, 1200]] } }, italics: { 22: 200 } };
};
const FREE = { subscriptShiftDown: 200, subscriptTopMax: 1000, superscriptShiftUp: 400, superscriptBaselineDropMax: 2000, displayOperatorMinHeight: 1000 };
const SPACE = 300 / 18;

suite.test("3.4.1.2", "the subscript of a large operator goes back by its italic correction", (runner) => {
    const { letter, all } = probe.display(runner, { constants: { ...FREE, spaceAfterScript: 50 }, ...LARGE(INTEGRAL) },
        MN("L") + "<msub><mo>\u222b</mo>" + MN("A") + "</msub>" + MN("C"));
    const operator = all(22)[0];
    Expect.near(operator.x, 90 + SPACE, "operator");
    Expect.near(letter("A").x, probe.end(operator) - 20, "subscript");
    Expect.near(letter("C").x, letter("A").x + probe.width(1, 70) + 5 + SPACE, "what follows the operator");
});

suite.test("3.4.1.3", "a superscript goes after the italic correction of its base unless it is a large operator", (runner) => {
    const constants = { ...FREE, spaceAfterScript: 50 };
    const plain = probe.render(runner, { constants, italics: { 1: 100 } }, "<msup>" + MN("A") + MN("B") + "</msup>" + MN("C"));
    Expect.near(plain.letter("B").x, 35 + 10, "after a letter");
    Expect.near(plain.letter("C").x, 45 + 28 + 5, "what follows");
    const large = probe.display(runner, { constants, ...LARGE(INTEGRAL) }, "<msup><mo>\u222b</mo>" + MN("B") + "</msup>" + MN("C"));
    Expect.near(large.letter("B").x, probe.end(large.all(22)[0]), "after a large operator");
});

suite.test("3.4.1.2", "the italic correction of a letter does not move its subscript", (runner) => {
    const { letter } = probe.render(runner, { constants: FREE, italics: { 1: 100 } }, "<msub>" + MN("A") + MN("B") + "</msub>");
    Expect.near(letter("B").x, 35, "subscript");
});

suite.test("3.4.1.4", "the size of an msubsup is the larger of those with one script", (runner) => {
    const end = (first, second) => {
        const { letter } = probe.render(runner, { constants: { ...FREE, spaceAfterScript: 50 }, italics: { 1: 100 } },
            "<msubsup>" + MN("A") + MN(first) + MN(second) + "</msubsup>" + MN("C"));
        return letter("C").x;
    };
    Expect.near(end("L", "B"), 35 + 63 + 5, "a wide subscript");
    Expect.near(end("B", "L"), 35 + 10 + 63 + 5, "a wide superscript and the italic correction");
});

suite.test("3.4.1.2", "the box of an element with scripts holds the base and the shifted scripts", (runner) => {
    const box = (element, letters, inks) => {
        const { page, letter } = probe.render(runner, { constants: FREE, inks }, "<" + element + ">" + letters.map(MN).join("") + "</" + element + ">",
            { css: element + " { background: " + RED + " }" });
        const found = page.box(RED);
        return [letter("A").y - found.y, found.y + found.height - letter("A").y];
    };
    const inks = { 4: [-300, 500] };
    const cases = [["msub", ["A", "B"], 80, 20], ["msub", ["A", "D"], 80, 41], ["msup", ["A", "B"], 96, 0], ["msup", ["D", "A"], 96, 30],
        ["msubsup", ["A", "D", "B"], 96, 41]];
    for (const [element, letters, ascent, descent] of cases) {
        // In the fourth case A is the script, 40px over the baseline.
        const shift = letters[0] === "A" ? 0 : 40;
        const found = box(element, letters, inks);
        Expect.near(found[0] + shift, ascent, element + " " + letters.join("") + ", ascent");
        Expect.near(found[1] - shift, descent, element + " " + letters.join("") + ", descent");
    }
});

suite.test("3.4.1.4", "a missing gap moves the superscript up to its limit and the subscript down by the rest", (runner) => {
    const shifts = (limit) => {
        const constants = { ...FREE, subSuperscriptGapMin: 300, superscriptBottomMaxWithSubscript: limit };
        const { letter } = probe.render(runner, { constants }, "<msubsup>" + MN("C") + MN("A") + MN("B") + "</msubsup>");
        return [probe.rise(letter("C"), letter("B")), -probe.rise(letter("C"), letter("A"))];
    };
    // The gap is 200 - 560 + 400 = 40 units, so that 260 are missing.
    for (const [limit, up, down] of [[1000, 660, 200], [300, 400, 460], [450, 450, 410]]) {
        const found = shifts(limit);
        Expect.near(found[0], up, "superscript with a limit of " + limit, 3);
        Expect.near(found[1], down, "subscript with a limit of " + limit, 3);
    }
});

suite.test("3.4.1.4", "an empty script still keeps the gap to the other", (runner) => {
    const constants = { ...FREE, subSuperscriptGapMin: 700 };
    const { letter } = probe.render(runner, { constants }, "<msubsup>" + MN("C") + "<mrow></mrow>" + MN("B") + "</msubsup>"
        + "<msubsup>" + MN("C") + MN("A") + "<mrow></mrow></msubsup>");
    // With an empty superscript the gap is 200 - 560 + 400 = 40 and the subscript goes down by 660.
    Expect.near(probe.rise(letter("C"), letter("A")), -860, "subscript", 3);
    Expect.near(probe.rise(letter("C"), letter("B")), 400, "superscript", 3);
});

suite.test("3.4.1", "the scripts of a right-to-left formula are at the left of the base", (runner) => {
    const { letter } = probe.render(runner, { constants: FREE, italics: { 1: 100 } }, "<msubsup>" + MN("A") + MN("B") + MN("C") + "</msubsup>",
        { attributes: " dir=\"rtl\"" });
    Expect.near(probe.end(letter("B")), letter("A").x, "subscript");
    Expect.near(probe.end(letter("C")), letter("A").x - 10, "superscript and the italic correction");
});

suite.test("3.4", "only in-flow children count as base and scripts", (runner) => {
    const body = "<msub>" + MN("A") + "<mtext>C</mtext>" + MN("B") + "</msub>";
    const { letter } = probe.render(runner, { constants: FREE }, body, { css: "mtext { display: none }" });
    Expect.near(probe.rise(letter("A"), letter("B")), -200, "B is the subscript", 3);
});

suite.test("3.4.2.3", "an underscript keeps the gap of an underbar from the ink of its base", (runner) => {
    const constants = { underbarVerticalGap: 120, underbarExtraDescender: 70 };
    const under = (attributes) => {
        const { page, letter } = probe.render(runner, { constants, inks: { 4: [-300, 500] } },
            "<munder" + attributes + ">" + MN("D") + MN("B") + "</munder>", { css: "munder { background: " + RED + " }" });
        const box = page.box(RED);
        return [-probe.rise(letter("D"), letter("B")), box.y + box.height - letter("B").y];
    };
    const plain = under("");
    // Figure 20: the gap is between the inks, and the script is 560 units high.
    Expect.near(plain[0], 300 + 120 + 560, "underscript", 3);
    Expect.near(plain[1], 7, "extra descender under it");
    Expect.near(under(" accentunder=\"true\"")[0], 300 + 800, "an accent has no gap", 3);
});

suite.test("3.4.2.4", "an overscript keeps the gap of an overbar from the ink of its base", (runner) => {
    const constants = { overbarVerticalGap: 120, overbarExtraAscender: 70 };
    const over = (base, script) => {
        const { page, letter } = probe.render(runner, { constants, inks: { 4: [-300, 500] } }, "<mover>" + MN(base) + MN(script) + "</mover>",
            { css: "mover { background: " + RED + " }" });
        return [probe.rise(letter(base), letter(script)), letter(script).y - page.box(RED).y];
    };
    const plain = over("D", "B");
    Expect.near(plain[0], 500 + 120, "overscript", 3);
    Expect.near(plain[1], 56 + 7, "extra ascender over it");
    // Figure 21: the gap is between the inks, and the script goes 210 units under its baseline.
    Expect.near(over("A", "D")[0], 800 + 120 + 210, "overscript with a descender", 3);
});

suite.test("3.4.2.4", "an accent is at least at accentBaseHeight", (runner) => {
    const rise = (base) => {
        const { letter } = probe.render(runner, { constants: { accentBaseHeight: 600, overbarVerticalGap: 120 }, inks: { 4: [0, 500] } },
            "<mover accent=\"true\">" + MN(base) + MN("B") + "</mover>");
        return probe.rise(letter(base), letter("B"));
    };
    Expect.near(rise("D"), 600, "a base lower than it", 3);
    Expect.near(rise("A"), 800, "a base higher than it", 3);
});

suite.test("3.4.2.3", "the scripts of a stretchy base use the constants of a stretch stack", (runner) => {
    const shift = (element, constants) => {
        const parts = { constants, inks: { [ARROW]: [200, 400] }, horizontal: { [ARROW]: { variants: [[ARROW, 1050]] } } };
        const { letter, all } = probe.render(runner, parts, "<" + element + "><mo>\u2192</mo>" + MN("A") + "</" + element + ">");
        return Math.abs(probe.rise(all(ARROW)[0], letter("A")));
    };
    // The ink of the arrow goes from 200 to 400 units over its baseline.
    Expect.near(shift("mover", { stretchStackTopShiftUp: 300, stretchStackGapBelowMin: 100 }), 700, "stretchStackTopShiftUp", 3);
    Expect.near(shift("mover", { stretchStackTopShiftUp: 300, stretchStackGapBelowMin: 450 }), 850, "stretchStackGapBelowMin", 3);
    Expect.near(shift("munder", { stretchStackBottomShiftDown: 900, stretchStackGapAboveMin: 100 }), 700, "stretchStackBottomShiftDown", 3);
    Expect.near(shift("munder", { stretchStackBottomShiftDown: 600, stretchStackGapAboveMin: 200 }), 560, "stretchStackGapAboveMin", 3);
});

suite.test("3.4.2.5", "the limits of a slanted operator move by half of its italic correction", (runner) => {
    const { letter, all } = probe.display(runner, { constants: FREE, ...LARGE(SUM) },
        MN("L") + "<munderover><mo>\u2211</mo>" + MN("A") + MN("B") + "</munderover>" + MN("C"));
    const operator = all(22)[0];
    Expect.near(probe.centre(letter("A")), probe.centre(operator) - 10, "under");
    Expect.near(probe.centre(letter("B")), probe.centre(operator) + 10, "over");
    Expect.near(letter("C").x, probe.end(operator) + SPACE, "the base gives the size");
});

suite.test("3.4.2.5", "a limit wider than the operator gives the size and moves the base", (runner) => {
    const wide = "<mpadded width=\"300px\">" + MN("A") + "</mpadded>";
    const { letter, all } = probe.display(runner, { constants: FREE, ...LARGE(SUM) },
        MN("L") + "<munderover><mo>\u2211</mo>" + wide + MN("B") + "</munderover>" + MN("C"));
    const start = 90 + SPACE;
    // The lower limit goes from -160 to 140 around the middle of the operator.
    Expect.near(letter("A").x, start, "the limit starts the box");
    Expect.near(probe.centre(all(22)[0]), start + 160, "operator");
    Expect.near(letter("C").x, start + 300 + SPACE, "the limit ends it");
});

suite.test("3.4.3.1", "prescripts end and postscripts start together, with a space for each pair", (runner) => {
    const body = (base) => "<mmultiscripts>" + base + MN("B") + MN("C") + MN("D") + "<mrow></mrow><mprescripts></mprescripts>" + MN("E") + MN("F")
        + "</mmultiscripts>";
    const { letter } = probe.render(runner, { constants: { ...FREE, spaceAfterScript: 50 }, italics: { 1: 100 } }, MN("L") + body(MN("A")));
    // The widths at 70 percent are 28, 31.5, 35, 38.5 and 42px.
    const places = { F: 95, E: 98.5, A: 137, B: 172, C: 182, D: 208.5 };
    for (const [name, x] of Object.entries(places)) {
        Expect.near(letter(name).x, x, name);
    }
});

suite.test("3.4.3.1", "every pair has the largest shift of all", (runner) => {
    const constants = { ...FREE, subscriptTopMax: 300, superscriptBottomMin: 250 };
    const { letter } = probe.render(runner, { constants, inks: { 11: [0, 200], 4: [-300, 500] } },
        "<mmultiscripts>" + MN("A") + MN("B") + MN("C") + MN("K") + MN("D") + "</mmultiscripts>");
    // B is 560 units high: 560 - 300. D goes 210 units under its baseline: 250 + 210.
    for (const name of ["B", "K"]) {
        Expect.near(probe.rise(letter("A"), letter(name)), -260, "subscript " + name, 3);
    }
    for (const name of ["C", "D"]) {
        Expect.near(probe.rise(letter("A"), letter(name)), 460, "superscript " + name, 3);
    }
});

suite.test("3.4.3", "one pair of postscripts is laid out as an msubsup", (runner) => {
    const children = MN("A") + MN("B") + MN("C");
    const places = (element) => {
        const { letter } = probe.render(runner, { constants: { ...FREE, spaceAfterScript: 50 }, italics: { 1: 100 } },
            "<" + element + ">" + children + "</" + element + ">" + MN("L"));
        return ["B", "C", "L"].map((name) => [letter(name).x, letter(name).y]);
    };
    const expected = places("msubsup");
    places("mmultiscripts").forEach(([x, y], i) => {
        Expect.near(x, expected[i][0], "x of " + "BCL"[i]);
        Expect.near(y, expected[i][1], "y of " + "BCL"[i]);
    });
});

suite.test("3.4.3", "an mmultiscripts with only a base or only prescripts is valid and one with two separators is a row", (runner) => {
    const separator = "<mprescripts></mprescripts>";
    const render = (content) => probe.render(runner, { constants: FREE }, "<mmultiscripts>" + content + "</mmultiscripts>").letter;
    Expect.near(render(MN("A"))("A").x, 0, "only a base");
    const before = render(MN("A") + separator + MN("B") + MN("C"));
    Expect.near(probe.rise(before("A"), before("B")), -200, "prescript", 3);
    Expect.near(probe.end(before("B")), before("A").x, "before the base");
    const row = render(MN("A") + separator + MN("B") + MN("C") + separator + MN("D") + MN("E"));
    for (const name of ["B", "C", "D", "E"]) {
        Expect.near(row(name).y, row("A").y, "row, " + name);
    }
});

suite.test("3.4.4", "the math-shift of each child follows the user agent style sheet", (runner) => {
    const inner = "<msup>" + MN("A") + MN("B") + "</msup>";
    const constants = { ...FREE, superscriptShiftUpCramped: 300 };
    const cases = [
        ["<mfrac>" + inner + MN("C") + "</mfrac>", 400, "numerator"], ["<mfrac>" + MN("C") + inner + "</mfrac>", 300, "denominator"],
        ["<msqrt>" + inner + "</msqrt>", 300, "square root"], ["<mroot>" + inner + MN("C") + "</mroot>", 300, "base of a root"],
        ["<mroot>" + MN("C") + inner + "</mroot>", 300, "degree"],
        ["<msub>" + inner + MN("C") + "</msub>", 400, "base of an msub"], ["<msub>" + MN("C") + inner + "</msub>", 300, "msub"],
        ["<msup>" + MN("C") + inner + "</msup>", 400, "msup"], ["<msubsup>" + MN("C") + inner + MN("D") + "</msubsup>", 300, "sub of an msubsup"],
        ["<msubsup>" + MN("C") + MN("D") + inner + "</msubsup>", 400, "sup of an msubsup"],
        ["<munder>" + MN("C") + inner + "</munder>", 400, "munder"], ["<mover>" + inner + MN("C") + "</mover>", 400, "base without accent"],
        ["<mover accent=\"TRUE\">" + inner + MN("C") + "</mover>", 300, "base with an accent"],
        ["<mover accent=\"true\">" + MN("C") + inner + "</mover>", 400, "the accent"],
        ["<munderover accent=\"true\">" + inner + MN("C") + MN("D") + "</munderover>", 300, "base of an munderover with an accent"],
        ["<munderover accentunder=\"true\">" + inner + MN("C") + MN("D") + "</munderover>", 400, "base with an accent under it"]
    ];
    for (const [content, expected, title] of cases) {
        const { letter } = probe.display(runner, { constants }, content);
        const base = letter("A");
        Expect.near((base.y - letter("B").y) / base.size * 1000, expected, title, 4);
    }
});

suite.test("3.4.4", "the size and the style of each child follow the user agent style sheet", (runner) => {
    // The fraction inside tells the math-style of its parent: its parts are smaller only in compact style.
    const inner = "<mfrac>" + MN("A") + MN("B") + "</mfrac>";
    const cases = [
        ["<mfrac>" + inner + MN("C") + "</mfrac>", 70, "numerator"], ["<msqrt>" + inner + "</msqrt>", 100, "square root"],
        ["<mroot>" + inner + MN("C") + "</mroot>", 100, "base of a root"], ["<mroot>" + MN("C") + inner + "</mroot>", 35.5, "degree"],
        ["<msup>" + inner + MN("C") + "</msup>", 100, "base"], ["<msup>" + MN("C") + inner + "</msup>", 50, "superscript"],
        ["<munder>" + MN("C") + inner + "</munder>", 50, "underscript"],
        // An accent keeps the size but is one level down, so that its fraction goes from the first level to the second.
        ["<mover accent=\"true\">" + MN("C") + inner + "</mover>", 100 * 50 / 70, "accent"],
        ["<mtable><mtr><mtd>" + inner + "</mtd></mtr></mtable>", 70, "cell"], ["<mstyle>" + inner + "</mstyle>", 100, "mstyle"]
    ];
    for (const [content, size, title] of cases) {
        Expect.near(probe.display(runner, { constants: FREE }, content).letter("A").size, size, title, 0.3);
    }
});

suite.test("3.3.4", "mstyle sets the level and the style of its descendants as in the example", (runner) => {
    const limit = (letter) => "<munder><mo movablelimits=\"true\">^</mo>" + MN(letter) + "</munder>";
    const { letter } = probe.render(runner, { constants: FREE }, limit("A") + "<mstyle scriptlevel=\"1\"><mstyle displaystyle=\"true\">" + limit("B")
        + limit("C") + "</mstyle>" + limit("D") + "</mstyle>");
    for (const [name, size] of [["A", 70], ["B", 50], ["C", 50], ["D", 50]]) {
        Expect.near(letter(name).size, size, "size of " + name);
    }
    // A subscript goes 200 units under the baseline; a limit goes under the operator, by its own height here.
    Expect.near(letter("A").y - letter("D").y, 20 - 14, "subscripts at two sizes");
    Expect.near(letter("B").y - letter("D").y, 40 - 14, "a limit under the operator");
    Expect.near(letter("C").y, letter("B").y, "both limits");
});

suite.test("5.1", "a font without MATH table places scripts with the fallback values", (runner) => {
    const inks = { 10: [0, 300], 11: [0, 200] };
    const rise = (content, script) => {
        const { letter } = probe.render(runner, { bare: true, inks }, content);
        return probe.rise(letter("K"), letter(script));
    };
    Expect.near(rise("<msup>" + MN("K") + MN("B") + "</msup>", "B"), 350, "ySuperscriptYOffset", 3);
    Expect.near(rise("<msqrt><msup>" + MN("K") + MN("B") + "</msup></msqrt>", "B"), 200, "no cramped shift: the height of the base", 3);
    Expect.near(rise("<msub>" + MN("K") + MN("J") + "</msub>", "J"), -75, "ySubscriptYOffset", 3);
    Expect.near(rise("<msub>" + MN("K") + MN("B") + "</msub>", "B"), -(568 - 400), "four fifths of the height of an x", 3);
    // The gap is 168 - 568 + 350 = -50 units and has to be four rules, 200: the superscript goes up to 400 and the subscript down.
    const both = "<msubsup>" + MN("K") + MN("A") + MN("B") + "</msubsup>";
    Expect.near(rise(both, "B"), 400, "superscript of a pair", 3);
    Expect.near(rise(both, "A"), -(168 + 200), "subscript of a pair", 3);
});

suite.test("5.1", "a font without MATH table places over and underscripts with the fallback values", (runner) => {
    const draw = (content, css = "") => probe.render(runner, { bare: true, inks: { 11: [0, 200] } }, content, { css });
    const over = draw("<mover>" + MN("K") + MN("B") + "</mover>", "mover { background: " + RED + " }");
    Expect.near(probe.rise(over.letter("K"), over.letter("B")), 200 + 150, "three rules over the base", 3);
    Expect.near(over.letter("B").y - over.page.box(RED).y, 56.8 + 5, "one rule over the script", 0.3);
    const accent = draw("<mover accent=\"true\">" + MN("K") + MN("B") + "</mover>");
    Expect.near(probe.rise(accent.letter("K"), accent.letter("B")), 500, "an accent at the height of an x", 3);
    const under = draw("<munder>" + MN("K") + MN("B") + "</munder>");
    Expect.near(probe.rise(under.letter("K"), under.letter("B")), -(150 + 568), "three rules under the base", 3);
    const after = draw("<msup>" + MN("K") + MN("B") + "</msup>" + MN("L"));
    Expect.near(after.letter("L").x - probe.end(after.letter("B")), 100 / 24, "one twenty-fourth of an em after a script");
});
