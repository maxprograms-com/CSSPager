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
import { MathProbe, PLUS, SUM } from "../support/MathProbe.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("mathml4-scripts");
const probe = new MathProbe();
const MN = (letter) => "<mn>" + letter + "</mn>";
// The font lowers a subscript by 20px and raises a superscript by 40px, with no other limit.
const SHIFTS = { constants: { subscriptShiftDown: 200, subscriptTopMax: 1000, superscriptShiftUp: 400 } };
const EMPTY = "<mrow></mrow>";

class Scripts {
    shifts(runner, name, attributes, content = MN("A") + MN("B") + MN("C")) {
        const { letter } = probe.render(runner, SHIFTS, "<" + name + attributes + ">" + content + "</" + name + ">");
        return { down: letter("B").y - letter("A").y, up: letter("A").y - letter("C").y };
    }
}

const scripts = new Scripts();

suite.test("3.4.1.2", "subscriptshift is the least distance that a subscript goes down", (runner) => {
    const down = (attributes) => {
        const { letter } = probe.render(runner, SHIFTS, "<msub" + attributes + ">" + MN("A") + MN("B") + "</msub>");
        return letter("B").y - letter("A").y;
    };
    Expect.near(down(""), 20, "the distance of the font");
    Expect.near(down(" subscriptshift=\"60px\""), 60, "a larger one");
    Expect.near(down(" subscriptshift=\"5px\""), 20, "a smaller one");
    Expect.near(down(" subscriptshift=\"0.9em\""), 90, "in em");
    Expect.near(down(" subscriptshift=\"low\""), 20, "no length");
});

suite.test("3.4.2.2", "superscriptshift is the least distance that a superscript goes up", (runner) => {
    const up = (attributes) => {
        const { letter } = probe.render(runner, SHIFTS, "<msup" + attributes + ">" + MN("A") + MN("B") + "</msup>");
        return letter("A").y - letter("B").y;
    };
    Expect.near(up(""), 40, "the distance of the font");
    Expect.near(up(" superscriptshift=\"90px\""), 90, "a larger one");
    Expect.near(up(" superscriptshift=\"5px\""), 40, "a smaller one");
    Expect.near(up(" superscriptshift=\"1.5ex\""), 75, "in ex");
});

suite.test(["3.4.3.2", "3.4.7.2"], "msubsup and mmultiscripts take both shifts", (runner) => {
    const both = " subscriptshift=\"60px\" superscriptshift=\"90px\"";
    for (const name of ["msubsup", "mmultiscripts"]) {
        const plain = scripts.shifts(runner, name, "");
        Expect.near(plain.down, 20, name + ", down by default");
        Expect.near(plain.up, 40, name + ", up by default");
        const moved = scripts.shifts(runner, name, both);
        Expect.near(moved.down, 60, name + ", down");
        Expect.near(moved.up, 90, name + ", up");
        const one = scripts.shifts(runner, name, " superscriptshift=\"90px\"");
        Expect.near(one.down, 20, name + ", only the superscript");
        Expect.near(one.up, 90, name + ", only the superscript");
    }
    const before = scripts.shifts(runner, "mmultiscripts", both, MN("A") + "<mprescripts></mprescripts>" + MN("B") + MN("C"));
    Expect.near(before.down, 60, "a prescript, down");
    Expect.near(before.up, 90, "a prescript, up");
});

suite.test("3.4.3.1", "msubsup keeps both scripts tight and nested scripts are staggered", (runner) => {
    const tight = probe.render(runner, SHIFTS, "<msubsup>" + MN("A") + MN("B") + MN("C") + "</msubsup>");
    Expect.near(tight.letter("B").x, tight.letter("C").x, "msubsup");
    const nested = probe.render(runner, SHIFTS, "<msup><msub>" + MN("A") + MN("B") + "</msub>" + MN("C") + "</msup>");
    assert.ok(nested.letter("C").x >= probe.end(nested.letter("B")) - 0.2, "the superscript comes after the subscript");
});

suite.test(["3.2.6.2.1", "3.4.4.2", "3.4.5.2", "3.4.6.2"], "the accent attribute of an operator is the default of the element that has it as a script", (runner) => {
    const accent = (value) => "<mo accent=\"" + value + "\" stretchy=\"false\">+</mo>";
    const size = (body) => probe.render(runner, {}, body).all(PLUS)[0].size;
    for (const [open, close, title] of [["<mover>" + MN("A"), "</mover>", "mover"], ["<munder>" + MN("A"), "</munder>", "munder"],
        ["<munderover>" + MN("A") + MN("B"), "</munderover>", "over in munderover"]]) {
        Expect.near(size(open + accent("true") + close), 100, title);
        Expect.near(size(open + accent("TRUE") + close), 100, title + ", any case");
        Expect.near(size(open + accent("false") + close), 70, title + ", false");
    }
    Expect.near(size("<munderover>" + MN("A") + accent("true") + MN("B") + "</munderover>"), 100, "under in munderover");
    Expect.near(size("<mover>" + MN("A") + "<mrow>" + accent("true") + "<mspace/></mrow></mover>"), 100, "the core of an embellished operator");
});

suite.test(["3.4.4.2", "3.4.5.2"], "an explicit accent or accentunder wins over that of the operator", (runner) => {
    const sign = "<mo accent=\"true\" stretchy=\"false\">+</mo>";
    Expect.near(probe.render(runner, {}, "<mover accent=\"false\">" + MN("A") + sign + "</mover>").all(PLUS)[0].size, 70, "mover");
    Expect.near(probe.render(runner, {}, "<munder accentunder=\"false\">" + MN("A") + sign + "</munder>").all(PLUS)[0].size, 70, "munder");
});

suite.test(["3.4.4.2", "3.4.5.2"], "an accent is drawn closer to the base than a limit", (runner) => {
    const constants = { upperLimitGapMin: 200, upperLimitBaselineRiseMin: 300, lowerLimitGapMin: 200, lowerLimitBaselineDropMin: 1200, overbarVerticalGap: 50,
        underbarVerticalGap: 50, accentBaseHeight: 800 };
    const gap = (name, attribute, value) => {
        const { letter } = probe.render(runner, { constants }, "<" + name + " " + attribute + "=\"" + value + "\">" + MN("A") + MN("B") + "</" + name + ">");
        const [base, script] = [letter("A"), letter("B")];
        // The ink of a letter goes from its baseline to 0.8em.
        return name === "mover" ? base.y - 80 - script.y : script.y - 0.8 * script.size - base.y;
    };
    for (const [name, attribute] of [["mover", "accent"], ["munder", "accentunder"]]) {
        assert.ok(gap(name, attribute, "true") < gap(name, attribute, "false") - 1, name + ": " + gap(name, attribute, "true") + " and " + gap(name, attribute, "false"));
    }
});

suite.test(["3.4.4.2", "3.4.5.2", "3.4.6.2"], "align places the scripts at the left, the centre or the right of the base", (runner) => {
    const check = (attributes, test, title) => {
        for (const [open, close, names] of [["<munder", MN("L") + MN("A") + "</munder>", ["A"]], ["<mover", MN("L") + MN("A") + "</mover>", ["A"]],
            ["<munderover", MN("L") + MN("A") + MN("B") + "</munderover>", ["A", "B"]]]) {
            const { letter } = probe.render(runner, {}, open + attributes + ">" + close);
            names.forEach((name) => test(letter(name), letter("L"), title + " in " + open + ", " + name));
        }
    };
    check(" align=\"left\"", (script, base, title) => Expect.near(script.x, base.x, title), "left");
    check(" align=\"right\"", (script, base, title) => Expect.near(probe.end(script), probe.end(base), title), "right");
    check(" align=\"center\"", (script, base, title) => Expect.near(probe.centre(script), probe.centre(base), title), "center");
    check("", (script, base, title) => Expect.near(probe.centre(script), probe.centre(base), title), "the default");
    check(" align=\"RIGHT\"", (script, base, title) => Expect.near(probe.end(script), probe.end(base), title), "any case");
});

suite.test("3.4.4.2", "the alignment is that of the whole script", (runner) => {
    const { letter } = probe.render(runner, {}, "<munder align=\"right\">" + MN("LL") + "<mrow>" + MN("A") + MN("B") + "</mrow></munder>");
    const last = probe.render(runner, {}, "<munder align=\"right\">" + MN("LL") + "<mrow>" + MN("A") + MN("B") + "</mrow></munder>").all(12)[1];
    Expect.near(probe.end(letter("B")), probe.end(last), "its last letter");
    Expect.near(letter("B").x, probe.end(letter("A")), "after the first one");
});

suite.test("3.4.6.3", "the limits of a summation in compact style are those of msubsup", (runner) => {
    const places = (name) => probe.render(runner, SHIFTS, "<mstyle displaystyle=\"false\"><" + name + "><mo>\u2211</mo>" + MN("A") + MN("B") + "</" + name + "></mstyle>")
        .glyphs.map((glyph) => [glyph.index, glyph.x.toFixed(1), glyph.y.toFixed(1)]);
    assert.deepEqual(places("munderover"), places("msubsup"));
});

suite.test("3.4.6.3", "munder inside mover keeps both limits beside the summation in compact style", (runner) => {
    const { letter, all } = probe.render(runner, SHIFTS, "<mstyle displaystyle=\"false\"><mover><munder><mo>\u2211</mo>" + MN("A") + "</munder>" + MN("B") + "</mover></mstyle>");
    const [sign] = all(SUM);
    assert.ok(letter("A").x >= probe.end(sign) - 0.2 && letter("A").y > sign.y, "the lower limit");
    assert.ok(letter("B").x >= probe.end(sign) - 0.2 && letter("B").y < sign.y, "the upper limit");
});

suite.test("3.4.7.1", "the none element of earlier versions is an empty script", (runner) => {
    const places = (blank) => probe.render(runner, SHIFTS, "<mmultiscripts>" + MN("A") + MN("B") + blank + blank + MN("C") + "<mprescripts></mprescripts>" + blank + MN("D")
        + "</mmultiscripts>").glyphs.map((glyph) => [glyph.index, glyph.x.toFixed(1), glyph.y.toFixed(1)]);
    assert.deepEqual(places("<none></none>"), places(EMPTY));
});

suite.test("3.4.7.3", "the tensor example gives each index a column of its own", (runner) => {
    const body = "<mmultiscripts>" + MN("A") + MN("B") + EMPTY + EMPTY + MN("C") + MN("D") + EMPTY + MN("E") + EMPTY + "</mmultiscripts>";
    const { letter } = probe.render(runner, SHIFTS, body);
    const [base, ...indexes] = ["A", "B", "C", "D", "E"].map(letter);
    indexes.slice(1).forEach((index, i) => assert.ok(index.x >= probe.end(indexes[i]) - 0.2, "column " + (i + 2)));
    const [first, second, third, fourth] = indexes;
    assert.ok(first.y > base.y && second.y < base.y, "down and up");
    Expect.near(third.y, first.y, "the lower ones share a baseline");
    Expect.near(fourth.y, first.y, "all of them");
});

suite.test("3.4.7.3", "the scripts of a pair are aligned towards the base", (runner) => {
    const body = "<mmultiscripts>" + MN("A") + MN("BCD") + MN("E") + "<mprescripts></mprescripts>" + MN("FGH") + MN("I") + "</mmultiscripts>";
    const { letter } = probe.render(runner, SHIFTS, body);
    Expect.near(letter("E").x, letter("B").x, "postscripts at the left");
    Expect.near(probe.end(letter("I")), probe.end(letter("H")), "prescripts at the right");
});

suite.test("3.4.7.3", "the binomial coefficient in Arabic style has its scripts in mirrored places", (runner) => {
    const characters = [[0x644, 1], [0x31, 2], [0x32, 3], [0x35, 4]];
    const { glyphs } = probe.render(runner, { ...SHIFTS, characters }, "<mstyle dir=\"rtl\"><mmultiscripts><mo>\u0644</mo><mn>12</mn>" + EMPTY + "<mprescripts></mprescripts>" + EMPTY
        + "<mn>5</mn></mmultiscripts></mstyle>");
    const [lam, one, two, five] = [1, 2, 3, 4].map((index) => glyphs.find((glyph) => glyph.index === index));
    assert.ok(five.x > lam.x && five.y < lam.y, "the 5 is up at the right");
    assert.ok(two.x < lam.x && two.y > lam.y, "the 12 is down at the left");
    Expect.near(two.x, probe.end(one), "and its digits go from left to right");
});
