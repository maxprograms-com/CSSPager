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

class AmsOpn {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "", options = "") {
        return this.tex.formula(runner, body, [options + "{amsopn}"], preamble);
    }

    clean(runner, body, preamble = "", options = "") {
        const result = this.render(runner, body, preamble, options);
        this.tex.clean(result, body);
        return result;
    }

    fails(runner, message, body, preamble = "") {
        const result = this.render(runner, body, preamble);
        assert.ok(result.warnings.some((warning) => warning.includes(message)),
            body + ": " + JSON.stringify(result.warnings));
    }

    raw(result) {
        return result.glyphs.map((glyph) => glyph.text).join("");
    }

    end(glyph) {
        return glyph.x + glyph.width;
    }

    gap(left, right) {
        return (right.x - this.end(left)) * 18 / left.size;
    }

    // In "1 name 2" the name is every glyph between the two digits.
    around(runner, command, preamble = "") {
        const glyphs = this.clean(runner, "$1" + command + " 2$", preamble).glyphs;
        const name = glyphs.slice(1, -1);
        return [this.gap(glyphs[0], name[0]), this.gap(name.at(-1), glyphs.at(-1))];
    }

    // Whether the subscript x of a displayed operator sits under it rather than beside it.
    limitsBelow(runner, command, preamble = "", options = "") {
        const glyphs = this.clean(runner, "\\[" + command + "_{9}\\]", preamble, options).glyphs;
        const limit = glyphs.find((glyph) => glyph.text === "9");
        const name = glyphs.filter((glyph) => glyph !== limit);
        return limit.x + limit.width / 2 < this.end(name.at(-1));
    }

    rules(page) {
        return page.fills().map((record) => record.visible).concat(page.strokes().map((record) => record.box));
    }
}

const suite = new SpecSuite("tex-amsopn");
const opn = new AmsOpn();

const BASIC = ["arccos", "arcsin", "arctan", "arg", "cos", "cosh", "cot", "coth", "csc", "deg", "dim", "exp", "hom",
    "ker", "lg", "ln", "log", "sec", "sin", "sinh", "tan", "tanh"];
const LIMITED = [["det", "det"], ["gcd", "gcd"], ["inf", "inf"], ["injlim", "injlim"], ["lim", "lim"],
    ["liminf", "liminf"], ["limsup", "limsup"], ["max", "max"], ["min", "min"], ["Pr", "Pr"], ["projlim", "projlim"],
    ["sup", "sup"]];

suite.test(BASIC, "are upright operator names that keep limits to the side", (runner) => {
    for (const name of BASIC) {
        const result = opn.clean(runner, "$\\" + name + "$");
        assert.equal(opn.raw(result), name, "upright name of " + name);
        assert.equal(opn.limitsBelow(runner, "\\" + name), false, name);
        assert.equal(opn.limitsBelow(runner, "\\" + name + "\\limits"), false, name + " ignores \\limits");
    }
});

suite.test(LIMITED.map((entry) => entry[0]), "take limits under them in display style", (runner) => {
    for (const [command, text] of LIMITED) {
        assert.equal(opn.raw(opn.clean(runner, "$\\" + command + "$")), text, command);
        assert.equal(opn.limitsBelow(runner, "\\" + command), true, command);
    }
});

suite.test(["injlim", "projlim", "liminf", "limsup"], "have a thin space between the two words", (runner) => {
    for (const [command, first] of [["injlim", 3], ["projlim", 4], ["liminf", 3], ["limsup", 3]]) {
        const glyphs = opn.clean(runner, "$\\" + command + "$").glyphs;
        Expect.near(opn.gap(glyphs[first - 1], glyphs[first]), 3, command, 0.4);
    }
});

suite.test("operatorname", "is set with the spacing of a math operator", (runner) => {
    const [before, after] = opn.around(runner, "\\operatorname{foo}");
    Expect.near(before, 3, "before", 0.6);
    Expect.near(after, 3, "after", 0.6);
    const glyphs = opn.clean(runner, "$\\operatorname{foo}(1)$").glyphs;
    Expect.near(opn.gap(glyphs[2], glyphs[3]), 0, "before an opening parenthesis", 0.6);
    assert.equal(opn.limitsBelow(runner, "\\operatorname{foo}"), false);
    assert.equal(opn.limitsBelow(runner, "\\operatorname{foo}\\limits"), false);
});

suite.test(["operatorname*", "operatornamewithlimits"], "take limits", (runner) => {
    for (const command of ["\\operatorname*{foo}", "\\operatornamewithlimits{foo}"]) {
        assert.equal(opn.limitsBelow(runner, command), true, command);
    }
});

suite.test("operatorname", "does not centre a single letter on the math axis", (runner) => {
    const glyphs = opn.clean(runner, "$1\\operatorname{g}2$").glyphs;
    Expect.near(glyphs[1].y, glyphs[0].y, "baseline", 0.1);
});

suite.test("newmcodes@", "gives punctuation in names its text form", (runner) => {
    for (const [mark, accepted] of [["-", "-\u2010"], ["*", "*"], ["/", "/"], [":", ":"], [".", "."], ["'", "'\u2019"]]) {
        const glyphs = opn.clean(runner, "$\\operatorname{a" + mark + "b}$").glyphs;
        assert.equal(glyphs.length, 3, mark);
        assert.ok(accepted.includes(glyphs[1].text), mark + " gives " + JSON.stringify(glyphs[1].text));
        Expect.near(opn.gap(glyphs[0], glyphs[1]), 0, "space before " + mark, 0.6);
        Expect.near(opn.gap(glyphs[1], glyphs[2]), 0, "space after " + mark, 0.6);
    }
});

suite.test("DeclareMathOperator", "defines operator names", (runner) => {
    const preamble = "\\DeclareMathOperator{\\per}{per}\n\\DeclareMathOperator*{\\Lim}{Lim}\n";
    assert.equal(opn.raw(opn.clean(runner, "$\\per$", preamble)), "per");
    const [before, after] = opn.around(runner, "\\per", preamble);
    Expect.near(before, 3, "before", 0.6);
    Expect.near(after, 3, "after", 0.6);
    assert.equal(opn.limitsBelow(runner, "\\per", preamble), false);
    assert.equal(opn.limitsBelow(runner, "\\Lim", preamble), true);
});

suite.test("DeclareMathOperator", "is a preamble command for new names only", (runner) => {
    opn.fails(runner, "preamble", "\\DeclareMathOperator{\\per}{per}");
    opn.fails(runner, "already defined", "x", "\\DeclareMathOperator{\\sin}{sen}\n");
});

suite.test("operatorfont", "selects the font of operator names", (runner) => {
    const result = opn.clean(runner, "${\\operatorfont ab}$");
    assert.equal(opn.raw(result), "ab");
});

suite.test(["varinjlim", "varprojlim"], "put an arrow under lim", (runner) => {
    for (const [command, arrow] of [["\\varinjlim", "\u2192"], ["\\varprojlim", "\u2190"]]) {
        const result = opn.clean(runner, "\\[" + command + "\\]");
        assert.ok(result.text.includes("lim"), command);
        const head = result.glyphs.find((glyph) => glyph.text === arrow);
        assert.ok(head, command + " arrow in " + result.text);
        assert.ok(head.y > result.glyphs.find((glyph) => glyph.text === "l").y, command + " arrow is below");
    }
});

suite.test(["varliminf", "varlimsup"], "underline and overline lim", (runner) => {
    for (const [command, under] of [["\\varliminf", true], ["\\varlimsup", false]]) {
        const result = opn.clean(runner, "\\[" + command + "\\]");
        assert.equal(opn.raw(result), "lim", command);
        const [rule] = opn.rules(result.page);
        assert.ok(rule, command + " rule");
        const baseline = result.glyphs[0].y;
        assert.ok(under ? rule.y0 >= baseline : rule.y1 < baseline, command + " rule side");
        Expect.near(rule.x1 - rule.x0, opn.end(result.glyphs[2]) - result.glyphs[0].x, command + " rule width", 1);
    }
});

suite.test(["namelimits", "nonamelimits"], "choose where the limits of limit operators go", (runner) => {
    assert.equal(opn.limitsBelow(runner, "\\lim", "", "[namelimits]"), true);
    assert.equal(opn.limitsBelow(runner, "\\lim", "", "[nonamelimits]"), false);
    assert.equal(opn.limitsBelow(runner, "\\operatorname*{foo}", "", "[nonamelimits]"), false);
});
