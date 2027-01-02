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
import { TexRender } from "../support/TexRender.mjs";

const PT = 96 / 72.27;

class AmsFonts {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "") {
        return this.tex.formula(runner, body, ["{amsfonts}"], preamble);
    }

    clean(runner, body, preamble = "") {
        const result = this.render(runner, body, preamble);
        this.tex.clean(result, body);
        return result;
    }

    raw(result) {
        return result.glyphs.map((glyph) => glyph.text).join("").replace("\ufe00", "");
    }

    fails(runner, message, body, preamble = "") {
        const result = this.render(runner, body, preamble);
        assert.ok(result.warnings.some((warning) => warning.includes(message)),
            body + ": " + JSON.stringify(result.warnings));
    }

    // Spaces in mu around the glyphs of X in 1 X 2.
    spacing(runner, body, mu) {
        const glyphs = this.clean(runner, "$1" + body + " 2$").glyphs;
        const middle = glyphs.slice(1, -1);
        const left = Math.min(...middle.map((glyph) => glyph.x));
        const right = Math.max(...middle.map((glyph) => glyph.x + glyph.width));
        Expect.near((left - glyphs[0].x - glyphs[0].width) * 18 / glyphs[0].size, mu, "before " + body, 0.8);
        Expect.near((glyphs.at(-1).x - right) * 18 / glyphs[0].size, mu, "after " + body, 0.8);
    }
}

const suite = new SpecSuite("tex-amsfonts");
const fonts = new AmsFonts();

suite.test(["yen", "checkmark", "circledR", "maltese"], "work in text and in math and change size", (runner) => {
    for (const [command, character] of [["\\yen", "\u00a5"], ["\\checkmark", "\u2713"], ["\\circledR", "\u00ae"],
        ["\\maltese", "\u2720"]]) {
        for (const [body, points] of [[command, 10], ["$" + command + "$", 10], ["$x_{" + command + "}$", 7]]) {
            const glyph = fonts.clean(runner, body).glyphs.at(-1);
            assert.equal(glyph.text, character, body);
            Expect.near(glyph.size, points * PT, body, 0.1);
        }
    }
});

suite.test(["ulcorner", "urcorner", "llcorner", "lrcorner"], "are delimiters", (runner) => {
    for (const [command, character] of [["\\ulcorner", "\u231c"], ["\\urcorner", "\u231d"], ["\\llcorner", "\u231e"],
        ["\\lrcorner", "\u231f"]]) {
        assert.equal(fonts.raw(fonts.clean(runner, "$" + command + "$")), character, command);
        fonts.clean(runner, "\\[\\left" + command + "\\frac12\\right.\\]");
    }
});

suite.test(["rightleftharpoons", "angle", "hbar", "sqsubset", "sqsupset", "mho"], "are redefined as real characters", (runner) => {
    for (const [command, accepted, mu] of [["\\rightleftharpoons", "\u21cc", 5], ["\\angle", "\u2220", 0],
        ["\\hbar", "\u210f\u0127", 0], ["\\sqsubset", "\u228f", 5], ["\\sqsupset", "\u2290", 5],
        ["\\mho", "\u2127", 0]]) {
        const text = fonts.raw(fonts.clean(runner, "$" + command + "$"));
        assert.ok(text.length === 1 && accepted.includes(text), command + " gives " + JSON.stringify(text));
        fonts.spacing(runner, command, mu);
    }
});

suite.test(["square", "lozenge", "rightsquigarrow", "vartriangleright", "vartriangleleft", "trianglerighteq",
    "trianglelefteq"], "are provided without amssymb", (runner) => {
        for (const [command, accepted, mu] of [["\\square", "\u25a1\u25fb", 0], ["\\lozenge", "\u25ca\u2662\u25c7", 0],
            ["\\rightsquigarrow", "\u21dd\u2933", 5], ["\\vartriangleright", "\u22b3", 5],
            ["\\vartriangleleft", "\u22b2", 5], ["\\trianglerighteq", "\u22b5", 5], ["\\trianglelefteq", "\u22b4", 5]]) {
            const text = fonts.raw(fonts.clean(runner, "$" + command + "$"));
            assert.ok(accepted.includes(text), command + " gives " + JSON.stringify(text));
            fonts.spacing(runner, command, mu);
        }
    });

suite.test(["Box", "Diamond", "leadsto", "lhd", "unlhd", "rhd", "unrhd"], "are the LaTeX symbol names", (runner) => {
    for (const [command, accepted, mu] of [["\\Box", "\u25a1\u25fb", 0], ["\\Diamond", "\u25ca\u2662\u25c7", 0],
        ["\\leadsto", "\u21dd\u2933", 5], ["\\lhd", "\u22b2\u25c1", 4], ["\\unlhd", "\u22b4", 4],
        ["\\rhd", "\u22b3\u25b7", 4], ["\\unrhd", "\u22b5", 4]]) {
        const text = fonts.raw(fonts.clean(runner, "$" + command + "$"));
        assert.ok(accepted.includes(text), command + " gives " + JSON.stringify(text));
        fonts.spacing(runner, command, mu);
    }
});

suite.test("Join", "is a relation joining two triangles", (runner) => {
    const result = fonts.clean(runner, "$\\Join$");
    const text = fonts.raw(result);
    assert.ok(text === "\u2a1d" || text === "\u22c8" || result.glyphs.length === 2, JSON.stringify(text));
    fonts.spacing(runner, "\\Join", 5);
});

suite.test(["dashrightarrow", "dashleftarrow", "dasharrow"], "are dashed arrow relations", (runner) => {
    for (const [command, head, single, last] of [["\\dashrightarrow", "\u2192", "\u21e2", true],
        ["\\dasharrow", "\u2192", "\u21e2", true], ["\\dashleftarrow", "\u2190", "\u21e0", false]]) {
        const glyphs = fonts.clean(runner, "$" + command + "$").glyphs;
        if (glyphs.length === 1) {
            assert.equal(glyphs[0].text, single, command);
        } else {
            assert.equal(glyphs.length, 3, command);
            assert.ok((last ? glyphs[2] : glyphs[0]).text.length === 1, head);
        }
        fonts.spacing(runner, command, 5);
    }
});

suite.test(["widehat", "widetilde"], "cover a wide argument", (runner) => {
    for (const command of ["\\widehat", "\\widetilde"]) {
        const narrow = fonts.clean(runner, "$" + command + "{x}$");
        const wide = fonts.clean(runner, "$" + command + "{MMMM}$");
        assert.ok(narrow.glyphs.length >= 2 && wide.glyphs.length >= 5, command);
        const accent = wide.glyphs.find((glyph) => glyph.text.normalize("NFKC") !== "M");
        const letter = wide.glyphs.find((glyph) => glyph.text.normalize("NFKC") === "M");
        assert.ok(accent.y < letter.y || accent.size > letter.size, command + " is above");
    }
});

suite.test("mathbb", "selects the blackboard bold alphabet", (runner) => {
    for (const [letter, character] of [["A", "\ud835\udd38"], ["C", "\u2102"], ["N", "\u2115"], ["R", "\u211d"],
        ["Z", "\u2124"]]) {
        assert.equal(fonts.raw(fonts.clean(runner, "$\\mathbb{" + letter + "}$")), character, letter);
    }
    assert.equal(fonts.raw(fonts.clean(runner, "\\boldmath$\\mathbb{R}$")), "\u211d", "one weight only");
});

suite.test("mathfrak", "selects Fraktur, bold in the bold version", (runner) => {
    for (const [letter, character] of [["A", "\ud835\udd04"], ["g", "\ud835\udd24"], ["R", "\u211c"]]) {
        assert.equal(fonts.raw(fonts.clean(runner, "$\\mathfrak{" + letter + "}$")), character, letter);
    }
    assert.equal(fonts.raw(fonts.clean(runner, "\\boldmath$\\mathfrak{A}$")), "\ud835\udd6c");
});

suite.test(["frak", "Bbb", "bold"], "work with an obsolescence warning", (runner) => {
    for (const [command, replacement] of [["\\frak", "\\mathfrak"], ["\\Bbb", "\\mathbb"], ["\\bold", "\\mathbf"]]) {
        const result = fonts.render(runner, "$" + command + "{A}" + command + "{A}$");
        const expected = fonts.clean(runner, "$" + replacement + "{A}" + replacement + "{A}$");
        assert.equal(fonts.raw(result), fonts.raw(expected), command);
        assert.equal(result.warnings.filter((warning) => warning.includes("Obsolete command")).length, 1,
            JSON.stringify(result.warnings));
    }
});

suite.test("newsymbol", "declares a symbol by font, class and slot", (runner) => {
    const result = fonts.render(runner, "$1\\myplus 2$", "\\newsymbol\\myplus 1201\n");
    assert.ok(result.warnings.some((warning) => warning.includes("Obsolete command")),
        JSON.stringify(result.warnings));
    assert.equal(result.glyphs[1].text, "\u229e");
    Expect.near((result.glyphs[1].x - result.glyphs[0].x - result.glyphs[0].width) * 18 / result.glyphs[0].size, 4,
        "binary", 0.7);
    assert.equal(fonts.render(runner, "$\\void$", "\\newsymbol\\void 203F\n").glyphs[0].text.replace("\ufe00", ""),
        "\u2205");
});

suite.test("newsymbol", "rejects an unknown font and a defined name", (runner) => {
    fonts.fails(runner, "Invalid use of", "x", "\\newsymbol\\mine 3201\n");
    fonts.fails(runner, "already defined", "x", "\\newsymbol\\sin 1201\n");
});
