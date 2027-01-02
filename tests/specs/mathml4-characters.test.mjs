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
import { MathProbe } from "../support/MathProbe.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("mathml4-characters");
const probe = new MathProbe();
const MN = (letter) => "<mn>" + letter + "</mn>";
const MO = (text) => "<mo>" + text + "</mo>";

suite.test("8.2", "a Fraktur letter is the same as the letter with mathvariant", (runner) => {
    const drawn = (body) => probe.render(runner, { characters: [[0x1d504, 1], [0x41, 2]] }, body).glyphs.map((glyph) => [glyph.index, glyph.x, glyph.y]);
    const letter = drawn("<mi>\u{1d504}</mi>");
    assert.equal(letter[0][0], 1, "the character");
    assert.deepEqual(drawn("<mi mathvariant=\"fraktur\">A</mi>"), letter, "the attribute");
});

suite.test("8.3", "the characters without marks paint nothing and take no room", (runner) => {
    for (const code of ["2061", "2062", "2063", "2064"]) {
        const { glyphs, letter } = probe.render(runner, {}, MN("A") + MO("&#x" + code + ";") + MN("B"));
        assert.deepEqual(glyphs.map((glyph) => glyph.index), [1, 2], "U+" + code + " is not drawn");
        Expect.near(letter("B").x, probe.end(letter("A")), "room for U+" + code);
    }
});

suite.test("8.4.1", "a hyphen-minus is a minus sign in mo and not in mtext", (runner) => {
    const characters = [[0x41, 1], [0x2d, 2], [0x2010, 3], [0x2212, 4]];
    const drawn = (body) => probe.render(runner, { characters }, MN("A") + body + MN("A")).glyphs.map((glyph) => [glyph.index, glyph.x]);
    const minus = drawn(MO("\u2212"));
    assert.equal(minus[1][0], 4, "the minus sign");
    assert.deepEqual(drawn(MO("-")), minus, "the hyphen-minus in mo");
    const hyphen = drawn("<mtext>-</mtext>")[1][0];
    assert.ok(hyphen === 2 || hyphen === 3, "in mtext it is a hyphen, got glyph " + hyphen);
});

suite.test("8.4.2", "a subscript is under a prime that is a script, and after one that is part of the identifier", (runner) => {
    const parts = { characters: [[0x78, 1], [0x30, 2], [0x2032, 3], [0x27, 4]], constants: { superscriptShiftUp: 400, subscriptShiftDown: 200 } };
    const draw = (body) => {
        const { glyphs } = probe.render(runner, parts, body);
        // A program is encouraged to draw the apostrophe as a prime.
        return { zero: glyphs.find((glyph) => glyph.index === 2), prime: glyphs.find((glyph) => glyph.index === 3 || glyph.index === 4) };
    };
    const stacked = draw("<mrow><msubsup><mi mathvariant=\"normal\">x</mi><mn>0</mn>" + MO("\u2032") + "</msubsup></mrow>");
    Expect.near(stacked.zero.x, stacked.prime.x, "stacked");
    assert.ok(stacked.prime.y < stacked.zero.y - 10, "the prime is above");
    const staggered = draw("<mrow><msub><mi>x'</mi><mn>0</mn></msub></mrow>");
    assert.ok(staggered.zero.x >= probe.end(staggered.prime) - 0.2, "staggered");
});

suite.test("8.4.3", "a character with a combining mark is the precomposed character", (runner) => {
    const characters = [[0x41, 1], [0x226f, 2], [0x2260, 3], [0x2209, 4], [0xe9, 5]];
    const drawn = (body) => probe.render(runner, { characters }, MN("A") + body + MN("A")).glyphs.map((glyph) => [glyph.index, glyph.x]);
    for (const [pair, composed, index] of [["&gt;&#x338;", "\u226f", 2], ["=&#x338;", "\u2260", 3], ["\u2208&#x338;", "\u2209", 4]]) {
        const expected = drawn(MO(composed));
        assert.equal(expected[1][0], index, composed);
        assert.deepEqual(drawn(MO(pair)), expected, composed + " from two characters");
    }
    assert.deepEqual(drawn("<mtext>e&#x301;</mtext>"), drawn("<mtext>\u00e9</mtext>"), "a letter in text");
});

suite.test("8.4.4", "the spacing and the combining form of an accent are equivalent in mo", (runner) => {
    const characters = [[0x41, 1], [0x5e, 2], [0x302, 2]];
    const drawn = (accent) => probe.render(runner, { characters }, "<mover>" + MN("A") + MO(accent) + "</mover>")
        .glyphs.map((glyph) => [glyph.index, glyph.x.toFixed(1), glyph.y.toFixed(1), glyph.size.toFixed(1)]);
    const spacing = drawn("^");
    assert.equal(spacing.length, 2, "the letter and its accent");
    assert.deepEqual(drawn("&#x302;"), spacing);
});
