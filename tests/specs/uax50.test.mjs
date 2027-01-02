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
import { UnicodeFiles } from "../support/UnicodeFiles.mjs";
import { VerticalProbe } from "../support/VerticalProbe.mjs";

const UPRIGHT = ["\u6C34", "\u3042", "\u30AB", "\uAC00", "\u3105", "\uA000", "\u1401", "\u00A7", "\u00A9", "\u00BD", "\u2160", "\u2460", "\uFF21"];
const SIDEWAYS = ["a", "Z", "7", "-", "(", "\u0391", "\u0416", "\u0E01", "\u0915", "\u2014", "\u2026", "\u2190", "\uFF71"];
// These belong to the cluster of the character before or after them, so that alone they are not a case of the property.
const ATTACHED = [0xd4e, 0xe33, 0xeb3, 0x113d1, 0x1193f, 0x11941, 0x11a3a, 0x11a89, 0x11d46, 0x11f02];

class OrientationCases {
    constructor() {
        this.ranges = UnicodeFiles.verticalOrientations();
    }

    alone(code) {
        return UnicodeFiles.inXml(code) && code > 0x1f && !ATTACHED.includes(code)
            && !/[\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}]/u.test(String.fromCodePoint(code));
    }

    ends() {
        // The first and the last character of each range, without marks, controls and surrogates.
        return this.ranges.filter((range) => !/^(M.|Cc|Cf|Cs)$/.test(range.category))
            .flatMap(({ first, last, value }) => [...new Set([first, last])].map((code) => ({ code, value }))).filter((item) => this.alone(item.code));
    }

    transformed() {
        return this.ranges.filter((range) => range.value === "Tu" || range.value === "Tr").flatMap(({ first, last, value }) =>
            Array.from({ length: last - first + 1 }, (unused, i) => ({ code: first + i, value })));
    }

    unlisted() {
        // Both ends of each gap between the ranges of the file.
        const sorted = [...this.ranges].sort((a, b) => a.first - b.first);
        return sorted.slice(1).flatMap((range, i) => (range.first > sorted[i].last + 1 ? [...new Set([sorted[i].last + 1, range.first - 1])] : []))
            .filter((code) => this.alone(code)).map((code) => ({ code, value: "R" }));
    }

    compare(runner, items, expected, changing) {
        assert.ok(items.length > 0, "there are characters to compare");
        const wrong = [];
        for (let start = 0; start < items.length; start += 900) {
            const part = items.slice(start, start + 900);
            const rows = part.map((item) => String.fromCodePoint(item.code));
            const found = probe.states(runner, rows, { alternates: changing ? rows.join("") : "" });
            part.forEach((item, i) => {
                if (!expected[item.value].includes(found[i])) {
                    wrong.push("U+" + item.code.toString(16).toUpperCase() + " " + item.value + ": " + found[i]);
                }
            });
        }
        assert.deepEqual(wrong.slice(0, 40), [], wrong.length + " of " + items.length + " with another orientation");
    }
}

const suite = new SpecSuite("uax50");
const probe = new VerticalProbe();
const cases = new OrientationCases();
// What each value asks from a font with glyphs for vertical text, and from one without them. The fallback of Tr is a choice.
const WITH = { U: ["alternate"], Tu: ["alternate"], Tr: ["alternate"], R: ["sideways"] };
const WITHOUT = { U: ["upright"], Tu: ["upright"], Tr: ["sideways", "upright"], R: ["sideways"] };

suite.test("3.1", "displays U characters as in the code charts and R characters turned 90 degrees clockwise", (runner) => {
    for (const mode of ["vertical-rl", "vertical-lr"]) {
        probe.check(runner, [...UPRIGHT.map((text) => [text, "upright"]), ...SIDEWAYS.map((text) => [text, "sideways"])], { mode });
    }
});

suite.test("3.1", "displays Tu and Tr characters with the glyph that the font has for vertical text", (runner) => {
    const items = ["\u3001", "\u3041", "\u30C3", "\u3314", "\uFF01", "\uFF0C", "\u300C", "\u3010", "\u301C", "\u30FC", "\uFF08", "\uFF5E"];
    probe.check(runner, items.map((text) => [text, "alternate"]), { alternates: items.join("") });
});

suite.test("3.1", "falls back to the upright glyph of the code charts for Tu characters", (runner) => {
    probe.check(runner, ["\u3001", "\u3002", "\u3041", "\u30E3", "\u3314", "\uFF01", "\uFF1F"].map((text) => [text, "upright"]));
});

suite.test("1", "takes the orientation from the property and not from the tables of the font", (runner) => {
    // The font offers glyphs for vertical text for all of these, and none of them may turn upright because of that.
    probe.check(runner, SIDEWAYS.map((text) => [text, "sideways"]), { alternates: SIDEWAYS.join("") });
});

suite.test("3.2", "gives each character of a line its own orientation", (runner) => {
    const [line] = probe.measure(runner, ["\u6C34a\u3042\u00A77b\uAC00"]);
    assert.deepEqual(line.angles, [0, 90, 0, 0, 90, 90, 0]);
    Expect.near(line.length, 55, "four upright characters of 10px and three sideways ones of 5px", 0.6);
});

suite.test(["1", "2"], "lets markup override the default orientation of a particular occurrence", (runner) => {
    const css = "u { text-orientation: upright } s { text-orientation: sideways }";
    const [line] = probe.measure(runner, ["a<u>a</u>\u6C34<s>\u6C34</s>"], { markup: true, css });
    assert.deepEqual(line.angles, [90, 0, 0, 90]);
    Expect.near(line.length, 30, "two upright characters and two sideways ones", 0.6);
});

suite.test("3.2.1", "gives a grapheme cluster the orientation of its first character", (runner) => {
    // The acute accent is R by itself, and the tone mark and the voiced sound mark are U.
    const items = [["\u6C34\u0301", "upright"], ["\u00A7\u0301", "upright"], ["\u3042\u0308\u0301", "upright"], ["a\u302A", "sideways"],
        ["a\u3099", "sideways"], ["\u0416\u0301\u302A", "sideways"]];
    probe.check(runner, items);
    for (const [i, { angles }] of probe.measure(runner, items.map(([text]) => text)).entries()) {
        assert.equal(angles.length, [...items[i][0]].length, "glyphs of the cluster " + i);
    }
});

suite.test("3.2.1", "displays upright a cluster with an enclosing combining mark", (runner) => {
    const marks = cases.ranges.filter((range) => range.category === "Me").flatMap(({ first, last }) =>
        Array.from({ length: last - first + 1 }, (unused, i) => String.fromCodePoint(first + i)));
    assert.equal(marks.length, 13, "enclosing marks in the file");
    probe.check(runner, marks.flatMap((mark) => [["a" + mark, "upright"], ["\u0416\u0301" + mark, "upright"], ["\u6C34" + mark, "upright"]]));
});

suite.test("3.2.2", "sets the characters of squared words by their own values", (runner) => {
    // SQUARE KYURII and the katakana of its word, of which two are U, one is Tu and one is Tr.
    probe.check(runner, [["\u3312", "alternate"], ["\u30AD", "upright"], ["\u30E5", "alternate"], ["\u30EA", "upright"], ["\u30FC", "alternate"]],
        { alternates: "\u3312\u30E5\u30FC" });
    probe.check(runner, [..."\u6709\u9650\u4F1A\u793E\u8CA1\u56E3\u6CD5\u4EBA"].map((text) => [text, "upright"]));
});

suite.test("3.2.4", "replaces the four quotation marks when the font has glyphs for vertical text", (runner) => {
    const quotes = "\u2018\u2019\u201C\u201D";
    probe.check(runner, [...quotes].map((text) => [text, "alternate"]), { alternates: quotes });
    // The other quotation marks are R, whatever the font has.
    const others = "\u201A\u201B\u201E\u201F\u00AB\u00BB\"'";
    probe.check(runner, [...others].map((text) => [text, "sideways"]), { alternates: others });
});

suite.test("3.3", "turns Mongolian and Phags-pa from the horizontal orientation of the code charts", (runner) => {
    probe.check(runner, ["\u1820", "\u1828", "\u1810", "\uA840", "\uA85E"].map((text) => [text, "sideways"]));
});

suite.test("5", "follows VerticalOrientation.txt at both ends of every range, with glyphs for vertical text", (runner) => {
    cases.compare(runner, cases.ends(), WITH, true);
});

suite.test("5", "follows VerticalOrientation.txt at both ends of every range, without glyphs for vertical text", (runner) => {
    cases.compare(runner, cases.ends(), WITHOUT, false);
});

suite.test(["4", "5"], "transforms every character of the Tu and Tr ranges", (runner) => {
    cases.compare(runner, cases.transformed(), WITH, true);
    cases.compare(runner, cases.transformed(), WITHOUT, false);
});

suite.test("5", "gives the value R to the code points that the file does not list", (runner) => {
    cases.compare(runner, cases.unlisted(), WITH, true);
});
