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

class MathPrimitives {
    constructor() {
        this.tex = new TexRender();
        this.pt = 96 / 72.27;
        this.classes = ["mathord", "mathop", "mathbin", "mathrel", "mathopen", "mathclose", "mathpunct", "mathinner"];
        // The math_spacing string of tex.web, one row for each left class.
        this.spacing = ["02340001", "22*40001", "33**3**3", "44*04004", "00*00000", "02340001", "11*11111",
            "12341011"];
    }

    render(runner, body) {
        return this.tex.render(runner, body + "\n\\bye");
    }

    good(runner, body) {
        const result = this.render(runner, body);
        this.tex.clean(result, body);
        return result;
    }

    math(runner, body) {
        return this.good(runner, "$" + body + "$");
    }

    display(runner, body) {
        return this.good(runner, "$$" + body + "$$");
    }

    fails(runner, body, message) {
        const result = this.render(runner, body);
        assert.ok(result.warnings.some((warning) => warning.includes(message)),
            body + ": " + JSON.stringify(result.warnings));
        return result;
    }

    find(result, text) {
        const found = result.glyphs.find((glyph) => glyph.text.normalize("NFKC") === text);
        assert.ok(found, "a glyph for " + text + " in " + result.text);
        return found;
    }

    gap(left, right) {
        return right.x - left.x - left.width;
    }

    center(glyph) {
        return glyph.x + glyph.width / 2;
    }

    rules(result) {
        const fills = result.page.fills().map((record) => ({
            x0: record.box.x0, x1: record.box.x1, y: (record.box.y0 + record.box.y1) / 2,
            thickness: record.box.y1 - record.box.y0
        }));
        const strokes = result.page.strokes().map((record) => ({
            x0: record.box.x0, x1: record.box.x1, y: (record.box.y0 + record.box.y1) / 2,
            thickness: record.lineWidth
        }));
        return fills.concat(strokes);
    }

    // Bin atoms become Ord where the atoms around them leave nothing to operate on.
    effective(types) {
        const result = [];
        let previous = 1;
        for (let type of types) {
            if (type === 2 && [2, 1, 3, 4, 6].includes(previous)) {
                type = 0;
            }
            if ([3, 5, 6].includes(type) && previous === 2) {
                result[result.length - 1] = 0;
            }
            result.push(type);
            previous = type;
        }
        if (previous === 2) {
            result[result.length - 1] = 0;
        }
        return result;
    }

    space(left, right, script) {
        const types = this.effective([0, left, right, 0]);
        const code = this.spacing[types[1]][types[2]];
        const units = { "0": 0, "1": script ? 0 : 3, "2": 3, "3": script ? 0 : 4, "4": script ? 0 : 5 };
        return units[code];
    }

    spacingRow(runner, left, script) {
        const formulas = this.classes.map((name, right) => {
            const list = "\\mathord{1}\\" + this.classes[left] + "{2}\\" + name + "{3}\\mathord{4}";
            return { right, source: script ? "$x^{" + list + "}$\\par" : "$" + list + "$\\par" };
        });
        const result = this.good(runner, formulas.map((formula) => formula.source).join("\n"));
        const digits = result.glyphs.filter((glyph) => /^[1-4]$/.test(glyph.text.normalize("NFKC")));
        assert.equal(digits.length, 32, result.text);
        for (const formula of formulas) {
            const second = digits[4 * formula.right + 1];
            const third = digits[4 * formula.right + 2];
            const units = this.space(left, formula.right, script);
            // A large operator of one character is raised or lowered, never moved sideways.
            Expect.near(this.gap(second, third), units * second.size / 18,
                this.classes[left] + " before " + this.classes[formula.right] + (script ? " in a script" : ""), 0.1);
        }
    }
}

const suite = new SpecSuite("tex-web");
const web = new MathPrimitives();

suite.test(web.classes, "are spaced as the inter-element table says", (runner) => {
    for (let left = 0; left < web.classes.length; left++) {
        web.spacingRow(runner, left, false);
    }
});

suite.test(web.classes, "keep only the thin spaces of operators in script styles", (runner) => {
    for (let left = 0; left < web.classes.length; left++) {
        web.spacingRow(runner, left, true);
    }
});

suite.test("mathbin", "is ordinary at the start and at the end of a list", (runner) => {
    const first = web.math(runner, "\\mathbin{1}2");
    Expect.near(web.gap(first.glyphs[0], first.glyphs[1]), 0, "start", 0.1);
    const last = web.math(runner, "1\\mathbin{2}");
    Expect.near(web.gap(last.glyphs[0], last.glyphs[1]), 0, "end", 0.1);
    const unary = web.math(runner, "-1");
    Expect.near(web.gap(unary.glyphs[0], unary.glyphs[1]), 0, "unary minus", 0.1);
    const after = web.math(runner, "1{}-2");
    assert.ok(web.gap(after.glyphs[0], after.glyphs[1]) > 1, "an empty group is an operand");
});

suite.test("mathord", "removes the class of what braces hold", (runner) => {
    for (const body of ["1{+}2", "1{=}2", "1\\mathord{=}2"]) {
        const result = web.math(runner, body);
        Expect.near(web.gap(result.glyphs[0], result.glyphs[1]), 0, body + " before", 0.1);
        Expect.near(web.gap(result.glyphs[1], result.glyphs[2]), 0, body + " after", 0.1);
    }
});

suite.test(["thinmuskip", "medmuskip", "thickmuskip"], "set the three spaces of formulas", (runner) => {
    for (const [name, body] of [["thinmuskip", "1\\mathpunct{2}3"], ["medmuskip", "1\\mathbin{2}3"],
        ["thickmuskip", "1\\mathrel{2}3"]]) {
        const result = web.good(runner, "\\" + name + "=18mu $" + body + "$");
        Expect.near(web.gap(result.glyphs[1], result.glyphs[2]), result.glyphs[1].size, name, 0.1);
    }
});

suite.test("mathchar", "takes its class, family and character from one number", (runner) => {
    for (const [digit, units] of [[0, 0], [2, 4], [3, 5], [6, 3]]) {
        const result = web.math(runner, "1\\mathchar\"" + digit + "032 3");
        assert.equal(result.text, "123");
        Expect.near(web.gap(result.glyphs[1], result.glyphs[2]), units * result.glyphs[1].size / 18,
            "class " + digit, 0.1);
    }
});

suite.test("mathchardef", "names a math character", (runner) => {
    const result = web.good(runner, "\\mathchardef\\two=\"3032 $1\\two3$");
    assert.equal(result.text, "123");
    Expect.near(web.gap(result.glyphs[0], result.glyphs[1]), 5 * result.glyphs[0].size / 18, "relation", 0.1);
});

suite.test("mathcode", "gives a character its class and glyph in formulas", (runner) => {
    const result = web.good(runner, "\\mathcode`\\@=\"3032 $1@3$");
    assert.equal(result.text, "123");
    Expect.near(web.gap(result.glyphs[1], result.glyphs[2]), 5 * result.glyphs[1].size / 18, "relation", 0.1);
});

suite.test("mathcode", "of hexadecimal 8000 makes the character active", (runner) => {
    const source = "{\\catcode`\\*=\\active \\gdef*{2}}\\mathcode`\\*=\"8000 $1*3$";
    assert.equal(web.good(runner, source).text, "123");
});

suite.test("fam", "chooses the family of variable characters only", (runner) => {
    const italic = web.math(runner, "x");
    assert.equal(italic.glyphs[0].text, "\u{1d465}");
    const upright = web.math(runner, "\\fam0 x");
    assert.equal(upright.glyphs[0].text, "x");
    const next = web.good(runner, "$\\fam0 x$ $x$");
    assert.equal(next.glyphs[1].text, "\u{1d465}", "each formula starts without a family");
    const relation = web.math(runner, "1\\fam1 =2");
    assert.equal(relation.glyphs[1].text, "=", "a relation keeps its family");
});

suite.test(["textstyle", "scriptstyle", "scriptscriptstyle"], "switch the size until the group ends", (runner) => {
    const result = web.math(runner, "{\\scriptstyle 1}2{\\scriptscriptstyle 3}4\\scriptstyle5{\\textstyle6}7");
    const sizes = result.glyphs.map((glyph) => glyph.size);
    const full = 10 * web.pt;
    const expected = [7, 10, 5, 10, 7, 10, 7];
    for (let at = 0; at < expected.length; at++) {
        Expect.near(sizes[at], expected[at] * full / 10, "glyph " + (at + 1), 0.05);
    }
});

suite.test("displaystyle", "gives operators their display form in text", (runner) => {
    const text = web.math(runner, "\\sum_1");
    const forced = web.math(runner, "\\displaystyle\\sum_1");
    assert.ok(forced.glyphs[0].width > text.glyphs[0].width, "a larger operator");
    assert.ok(web.center(forced.glyphs[1]) < forced.glyphs[0].x + forced.glyphs[0].width, "limits below");
    assert.ok(text.glyphs[1].x >= text.glyphs[0].x + text.glyphs[0].width - 3, "subscript beside");
});

suite.test(["over", "atop"], "choose the style of the parts from the style around them", (runner) => {
    for (const [body, size] of [["$${1\\over2}$$", 10], ["${1\\over2}$", 7], ["$x^{1\\over2}$", 5],
        ["$x^{x^{1\\over2}}$", 5], ["$$x^{x^{x^{1\\atop2}}}$$", 5]]) {
        const result = web.good(runner, body);
        Expect.near(web.find(result, "1").size, size * web.pt, body + " numerator", 0.05);
        Expect.near(web.find(result, "2").size, size * web.pt, body + " denominator", 0.05);
    }
});

suite.test(["textfont", "scriptfont", "scriptscriptfont"], "give scripts two smaller sizes and no more",
    (runner) => {
        const result = web.math(runner, "1^{2^{3^{4}}}");
        const sizes = result.glyphs.map((glyph) => glyph.size);
        Expect.near(sizes[1], 7 * web.pt, "script", 0.05);
        Expect.near(sizes[2], 5 * web.pt, "script of a script", 0.05);
        Expect.near(sizes[3], 5 * web.pt, "third level", 0.05);
    });

suite.test("superscript", "takes one character or a group", (runner) => {
    const single = web.math(runner, "x^12");
    Expect.near(single.glyphs[2].size, 10 * web.pt, "after the script", 0.05);
    const grouped = web.math(runner, "x^{12}");
    Expect.near(grouped.glyphs[2].size, 7 * web.pt, "in the script", 0.05);
    assert.ok(grouped.glyphs[1].y < grouped.glyphs[0].y, "raised");
    const lowered = web.math(runner, "x_1");
    assert.ok(lowered.glyphs[1].y > lowered.glyphs[0].y, "lowered");
});

suite.test("superscript", "and subscript can be written in either order", (runner) => {
    const first = web.math(runner, "x^1_2");
    const second = web.math(runner, "x_2^1");
    for (const name of ["1", "2"]) {
        Expect.near(web.find(first, name).x, web.find(second, name).x, name + " x", 0.05);
        Expect.near(web.find(first, name).y, web.find(second, name).y, name + " y", 0.05);
    }
});

suite.test("superscript", "can have an empty nucleus", (runner) => {
    for (const body of ["{}^1 2", "^1 2"]) {
        const result = web.math(runner, body);
        assert.ok(result.glyphs[0].y < result.glyphs[1].y, body);
        assert.ok(result.glyphs[0].x < result.glyphs[1].x, body);
    }
});

suite.test("superscript", "sits lower in cramped styles", (runner) => {
    const raise = (body) => {
        const result = web.good(runner, body);
        return web.find(result, "1").y - web.find(result, "2").y;
    };
    const free = raise("$1^2$");
    assert.ok(raise("$\\overline{1^2}$") < free - 0.1, "under a line");
    assert.ok(raise("$\\radical\"270370{1^2}$") < free - 0.1, "under a radical");
    assert.ok(raise("${3\\over 1^2}$") < raise("${1^2\\over 3}$") - 0.1,
        "in a denominator");
});

suite.test("superscript", "twice is an error that starts an empty nucleus", (runner) => {
    for (const [body, message] of [["$x^1^2$", "Double superscript"], ["$x_1_2$", "Double subscript"]]) {
        const result = web.fails(runner, body, message);
        const first = web.find(result, "1");
        const second = web.find(result, "2");
        Expect.near(second.y, first.y, body + " level", 0.05);
        assert.ok(second.x >= first.x + first.width - 0.05, body + " one after the other");
    }
});

suite.test("scriptspace", "follows a script", (runner) => {
    const usual = web.math(runner, "x^1 2");
    Expect.near(web.gap(usual.glyphs[1], usual.glyphs[2]), 0.5 * web.pt, "plain value", 0.05);
    const wide = web.good(runner, "\\scriptspace=10pt $x_1 2$");
    Expect.near(web.gap(wide.glyphs[1], wide.glyphs[2]), 10 * web.pt, "set", 0.05);
});

suite.test("over", "puts the numerator above a rule and the denominator below", (runner) => {
    const result = web.display(runner, "{123\\over4}");
    const rules = web.rules(result);
    assert.equal(rules.length, 1);
    const above = web.find(result, "1");
    const below = web.find(result, "4");
    assert.ok(above.y < rules[0].y && below.y > rules[0].y);
    const top = result.glyphs[2];
    Expect.near(web.center(below), (above.x + top.x + top.width) / 2, "centered", 0.1);
    Expect.near(rules[0].x0, above.x, "rule start", 0.1);
    Expect.near(rules[0].x1, top.x + top.width, "rule end", 0.1);
});

suite.test("over", "takes as numerator and denominator all of its group", (runner) => {
    const result = web.math(runner, "0+{1+2\\over3+4}+5");
    const base = web.find(result, "0").y;
    Expect.near(web.find(result, "5").y, base, "outside", 0.05);
    for (const name of ["1", "2"]) {
        assert.ok(web.find(result, name).y < base - 1, name + " above");
    }
    for (const name of ["3", "4"]) {
        assert.ok(web.find(result, name).y > base + 1, name + " below");
    }
});

suite.test("atop", "has no rule", (runner) => {
    const result = web.math(runner, "{1\\atop2}");
    assert.equal(web.rules(result).length, 0);
    assert.ok(web.find(result, "1").y < web.find(result, "2").y);
});

suite.test("above", "draws a rule of the given thickness", (runner) => {
    const thick = web.math(runner, "{1\\above2pt 3}");
    Expect.near(web.rules(thick)[0].thickness, 2 * web.pt, "2pt", 0.05);
    assert.equal(thick.text, "13");
    const none = web.math(runner, "{1\\above0pt 3}");
    assert.equal(web.rules(none).length, 0);
});

suite.test(["overwithdelims", "atopwithdelims", "abovewithdelims"], "surround the fraction with delimiters",
    (runner) => {
        for (const [body, count] of [["{1\\overwithdelims()2}", 1], ["{1\\atopwithdelims()2}", 0],
            ["{1\\abovewithdelims()1pt 2}", 1]]) {
            const result = web.math(runner, body);
            assert.equal(result.glyphs[0].text, "(", body);
            assert.equal(result.glyphs.at(-1).text, ")", body);
            assert.equal(web.rules(result).length, count, body + " rule");
        }
        const open = web.math(runner, "{1\\overwithdelims.]2}");
        assert.equal(open.glyphs[0].text.normalize("NFKC"), "1", "a period is no delimiter");
        assert.equal(open.glyphs.at(-1).text, "]");
    });

suite.test(["over", "atop"], "are ambiguous twice in one group", (runner) => {
    for (const second of ["\\over", "\\atop", "\\above1pt ", "\\overwithdelims()"]) {
        const result = web.fails(runner, "$1\\over2" + second + "3$", "Ambiguous");
        const one = web.find(result, "1");
        Expect.near(web.find(result, "3").y, web.find(result, "2").y, second + " ignored", 0.05);
        assert.ok(one.y < web.find(result, "2").y, second + " first fraction kept");
    }
});

suite.test("nulldelimiterspace", "is the width of a delimiter that is not there", (runner) => {
    const bare = web.math(runner, "2").glyphs[0].x;
    Expect.near(web.math(runner, "\\left.2\\right.").glyphs[0].x - bare, 1.2 * web.pt, "plain value", 0.05);
    const set = web.good(runner, "\\nulldelimiterspace=5pt $\\left.2\\right.$");
    Expect.near(set.glyphs[0].x - bare, 5 * web.pt, "set", 0.05);
    const fraction = web.good(runner, "\\nulldelimiterspace=5pt ${2\\over2}$");
    Expect.near(fraction.glyphs[0].x - bare, 5 * web.pt, "fraction", 0.05);
});

suite.test("radical", "puts a sign and a rule before and over its argument", (runner) => {
    const result = web.math(runner, "\\radical\"270370{12}");
    const sign = web.find(result, "\u221a");
    const rules = web.rules(result);
    assert.equal(rules.length, 1);
    Expect.near(rules[0].x0, sign.x + sign.width, "rule after the sign", 0.2);
    const last = web.find(result, "2");
    Expect.near(rules[0].x1, last.x + last.width, "rule end", 0.1);
    assert.ok(rules[0].y < last.y - last.size / 2, "rule over the argument");
});

suite.test("overline", "draws a rule over its argument", (runner) => {
    const result = web.math(runner, "\\overline{12}");
    const rules = web.rules(result);
    assert.equal(rules.length, 1);
    assert.ok(rules[0].y < result.glyphs[0].y - result.glyphs[0].size / 2);
    Expect.near(rules[0].x1 - rules[0].x0, result.glyphs[0].width + result.glyphs[1].width, "width", 0.1);
});

suite.test("underline", "draws a rule under its argument", (runner) => {
    const result = web.math(runner, "\\underline{12}");
    const rules = web.rules(result);
    assert.equal(rules.length, 1);
    assert.ok(rules[0].y > result.glyphs[0].y);
    Expect.near(rules[0].x1 - rules[0].x0, result.glyphs[0].width + result.glyphs[1].width, "width", 0.1);
});

suite.test("mathaccent", "is placed over the nucleus and not over its scripts", (runner) => {
    const bare = web.math(runner, "\\mathaccent\"705E x");
    const scripted = web.math(runner, "\\mathaccent\"705E x^2");
    Expect.near(scripted.glyphs[0].x, bare.glyphs[0].x, "accent", 0.1);
    assert.equal(scripted.glyphs.length, 3, scripted.text);
});

suite.test("accent", "in a formula is an error that means mathaccent", (runner) => {
    web.fails(runner, "$\\accent\"705E x$", "mathaccent");
});

suite.test("mathchoice", "picks the list for the current style", (runner) => {
    const choice = "\\mathchoice{1}{2}{3}{4}";
    for (const [body, expected] of [["$$" + choice + "$$", "1"], ["$" + choice + "$", "2"],
        ["$x^{" + choice + "}$", "x3"], ["$x^{x^{" + choice + "}}$", "xx4"], ["$$5\\over" + choice + "$$", "52"],
        ["$\\displaystyle" + choice + "$", "1"]]) {
        assert.equal(web.good(runner, body).text, expected, body);
    }
});

suite.test("mskip", "is measured in math units", (runner) => {
    for (const command of ["\\mskip18mu", "\\mkern18mu"]) {
        const result = web.math(runner, "1" + command + " 2");
        Expect.near(web.gap(result.glyphs[0], result.glyphs[1]), 10 * web.pt, command, 0.05);
        const script = web.math(runner, "x^{1" + command + " 2}");
        Expect.near(web.gap(script.glyphs[1], script.glyphs[2]), 7 * web.pt, command + " in a script", 0.05);
    }
    const back = web.math(runner, "1\\mkern-3mu 2");
    Expect.near(web.gap(back.glyphs[0], back.glyphs[1]), -3 / 18 * 10 * web.pt, "negative", 0.05);
});

suite.test("mskip", "accepts only mu units", (runner) => {
    for (const command of ["\\mskip", "\\mkern"]) {
        web.fails(runner, "$1" + command + "18pt 2$", "mu inserted");
    }
});

suite.test("nonscript", "drops the next glue or kern in script styles", (runner) => {
    for (const command of ["\\kern10pt", "\\hskip10pt "]) {
        const text = web.math(runner, "1\\nonscript" + command + " 2");
        Expect.near(web.gap(text.glyphs[0], text.glyphs[1]), 10 * web.pt, command + " in text", 0.05);
        const script = web.math(runner, "x^{1\\nonscript" + command + " 2}");
        Expect.near(web.gap(script.glyphs[1], script.glyphs[2]), 0, command + " in a script", 0.05);
    }
});

suite.test("left", "and right make an inner atom", (runner) => {
    const result = web.math(runner, "1\\left(2\\right)3");
    const [one, open, two, close, three] = result.glyphs;
    const thin = 3 * one.size / 18;
    Expect.near(web.gap(one, open), thin, "before", 0.1);
    Expect.near(web.gap(open, two), 0, "inside", 0.1);
    Expect.near(web.gap(two, close), 0, "inside", 0.1);
    Expect.near(web.gap(close, three), thin, "after", 0.1);
});

suite.test("left", "and right hold a whole fraction", (runner) => {
    const result = web.math(runner, "\\left(1\\over2\\right)3");
    const open = result.glyphs[0];
    assert.equal(open.text, "(");
    const close = web.find(result, ")");
    for (const name of ["1", "2"]) {
        const glyph = web.find(result, name);
        assert.ok(glyph.x > open.x && glyph.x < close.x, name + " between the delimiters");
    }
    assert.ok(web.find(result, "3").x > close.x);
});

suite.test(["left", "delimiterfactor"], "choose a larger delimiter for a taller formula", (runner) => {
    const small = web.math(runner, "\\left(1\\right)");
    const tall = web.display(runner, "\\left({1\\over{2\\over{3\\over4}}}\\right)");
    const start = Math.min(...web.rules(tall).map((rule) => rule.x0));
    const pieces = tall.glyphs.filter((glyph) => glyph.x < start);
    assert.ok(pieces.length > 1 || pieces[0].width > small.glyphs[0].width + 0.1,
        "a larger variant or a built one");
});

suite.test("delcode", "lets a character serve as a delimiter", (runner) => {
    const result = web.good(runner, "\\delcode`\\!=\\delcode`\\( $\\left!1\\right)$");
    assert.equal(result.text, "(1)");
});

suite.test("delimiter", "is a delimiter after left and a character elsewhere", (runner) => {
    const fenced = web.math(runner, "\\left\\delimiter\"4028300 1\\right.");
    assert.equal(fenced.text, "(1");
    const alone = web.math(runner, "2\\delimiter\"3028300 3");
    assert.equal(alone.text, "2(3");
    Expect.near(web.gap(alone.glyphs[0], alone.glyphs[1]), 5 * alone.glyphs[0].size / 18, "its class", 0.1);
});

suite.test(["left", "right"], "need a delimiter", (runner) => {
    web.fails(runner, "$\\left a 1\\right)$", "Missing delimiter");
    web.fails(runner, "$\\left(1\\right a$", "Missing delimiter");
});

suite.test(["left", "right"], "must pair within one group", (runner) => {
    web.fails(runner, "$1\\right)$", "Extra \\right");
    web.fails(runner, "$\\left(1$", "Missing \\right. inserted");
    web.fails(runner, "$\\left(1}\\right)$", "Extra }, or forgotten \\right");
    web.fails(runner, "$1}$", "Extra }, or forgotten $");
    web.fails(runner, "${1$", "Missing } inserted");
});

suite.test("mathop", "takes limits above and below in display style only", (runner) => {
    for (const [body, stacked] of [["$$\\mathop{XY}_1^2$$", true], ["$\\mathop{XY}_1^2$", false],
        ["$\\mathop{XY}\\limits_1^2$", true], ["$$\\mathop{XY}\\nolimits_1^2$$", false],
        ["$$\\mathop{XY}\\nolimits\\limits_1^2$$", true], ["$$\\mathop{XY}\\nolimits\\displaylimits_1^2$$", true],
        ["$\\mathop{XY}\\limits\\displaylimits_1^2$", false]]) {
        const result = web.good(runner, body);
        const operator = web.find(result, "Y");
        const upper = web.find(result, "2");
        if (stacked) {
            assert.ok(upper.x < operator.x + operator.width - 0.5, body + " above");
        } else {
            assert.ok(upper.x >= operator.x + operator.width - 0.5, body + " beside");
        }
    }
});

suite.test("limits", "are centered on the operator", (runner) => {
    const result = web.display(runner, "\\mathop{XYZ}_1^2");
    const middle = web.center(web.find(result, "Y"));
    Expect.near(web.center(web.find(result, "1")), middle, "below", 0.6);
    Expect.near(web.center(web.find(result, "2")), middle, "above", 0.6);
    assert.ok(web.find(result, "2").y < web.find(result, "Y").y);
    assert.ok(web.find(result, "1").y > web.find(result, "Y").y);
});

suite.test(["limits", "nolimits"], "need an operator before them", (runner) => {
    web.fails(runner, "$a\\limits_1$", "Limit controls must follow a math operator");
    web.fails(runner, "$\\nolimits$", "Limit controls must follow a math operator");
});

suite.test("mathop", "centers a single character on the axis", (runner) => {
    const single = web.math(runner, "1\\mathop{.}");
    assert.ok(single.glyphs[1].y < single.glyphs[0].y - 1, "a period is raised");
    const group = web.math(runner, "1\\mathop{..}");
    Expect.near(group.glyphs[1].y, group.glyphs[0].y, "a list stays on the baseline", 0.05);
});

suite.test("vcenter", "centers a vertical box on the axis", (runner) => {
    const result = web.math(runner, "0\\vcenter{\\hbox{1}\\hbox{2}}");
    const base = web.find(result, "0").y;
    assert.ok(web.find(result, "1").y < base, "first line above");
    assert.ok(web.find(result, "2").y > base, "second line below");
});

suite.test("mathsurround", "is kept before and after a formula in text", (runner) => {
    const result = web.good(runner, "\\mathsurround=10pt a$1$b");
    const [a, one, b] = result.glyphs;
    Expect.near(web.gap(a, one), 10 * web.pt, "before", 0.05);
    Expect.near(web.gap(one, b), 10 * web.pt, "after", 0.05);
});

suite.test(["binoppenalty", "relpenalty"], "let a formula break after operators and relations", (runner) => {
    const narrow = "\\hsize=60pt \\tolerance=10000 \\noindent";
    for (const [sign, name] of [["+", "binoppenalty"], ["=", "relpenalty"]]) {
        const formula = "$" + [1, 2, 3, 4, 5, 6, 7, 8, 9].join(sign) + "$";
        const lines = web.render(runner, narrow + formula).page.lines();
        assert.ok(lines.length > 1, sign + " breaks");
        for (const line of lines.slice(0, -1)) {
            assert.ok(line.text.trim().endsWith(sign), "after " + sign + ": " + line.text);
        }
        const kept = web.render(runner, "\\" + name + "=10000 " + narrow + formula).page.lines();
        assert.equal(kept.length, 1, name);
    }
    const grouped = web.render(runner, narrow + "${1+2+3+4+5+6+7+8+9}$").page.lines();
    assert.equal(grouped.length, 1, "no break inside braces");
});

suite.test("displaywidth", "is the line on which a display is centered", (runner) => {
    const result = web.good(runner, "\\hsize=300pt \\noindent M\\par$$1$$");
    const left = web.find(result, "M").x;
    Expect.near(web.center(web.find(result, "1")) - left, 150 * web.pt, "hsize", 0.2);
    const narrow = web.good(runner, "\\hsize=300pt \\noindent M\\par$$\\displaywidth=200pt 1$$");
    Expect.near(web.center(web.find(narrow, "1")) - left, 100 * web.pt, "set", 0.2);
    const moved = web.good(runner, "\\hsize=300pt \\noindent M\\par$$\\displayindent=50pt 1$$");
    Expect.near(web.center(web.find(moved, "1")) - left, 200 * web.pt, "indented", 0.2);
});

suite.test("eqno", "sets the number at the right margin and keeps the formula centered", (runner) => {
    const result = web.good(runner, "\\hsize=300pt \\noindent M\\par$$1\\eqno(2)$$");
    const left = web.find(result, "M").x;
    const close = web.find(result, ")");
    Expect.near(close.x + close.width - left, 300 * web.pt, "number", 0.2);
    Expect.near(web.center(web.find(result, "1")) - left, 150 * web.pt, "formula", 0.2);
    Expect.near(close.y, web.find(result, "1").y, "same line", 0.05);
});

suite.test("leqno", "sets the number at the left margin", (runner) => {
    const result = web.good(runner, "\\hsize=300pt \\noindent M\\par$$1\\leqno(2)$$");
    const left = web.find(result, "M").x;
    Expect.near(web.find(result, "(").x, left, "number", 0.2);
    Expect.near(web.center(web.find(result, "1")) - left, 150 * web.pt, "formula", 0.2);
});

suite.test("eqno", "moves to its own line when the formula leaves no room", (runner) => {
    const result = web.good(runner, "\\hsize=110pt \\noindent M\\par$$1+2+3+4+5+6+7+8\\eqno(9)$$");
    const number = web.find(result, "9");
    assert.ok(number.y > web.find(result, "1").y + 5, "below the formula");
    const close = web.find(result, ")");
    Expect.near(close.x + close.width - web.find(result, "M").x, 110 * web.pt, "at the right", 0.3);
});

suite.test("eqno", "is allowed in displays only", (runner) => {
    web.fails(runner, "$1\\eqno2$", "You can't use");
});

suite.test(["abovedisplayskip", "abovedisplayshortskip"], "depend on the length of the line before", (runner) => {
    const position = (line, name, value) => {
        const source = "\\hsize=300pt \\abovedisplayskip=0pt \\abovedisplayshortskip=0pt \\" + name + "="
            + value + "pt \\noindent " + line + "\n$$1$$";
        return web.find(web.good(runner, source), "1").y;
    };
    for (const [line, used, ignored] of [["x", "abovedisplayshortskip", "abovedisplayskip"],
        ["\\hbox to 290pt{x\\hfil}", "abovedisplayskip", "abovedisplayshortskip"]]) {
        Expect.near(position(line, used, 25) - position(line, used, 0), 25 * web.pt, line + " " + used, 0.1);
        Expect.near(position(line, ignored, 25), position(line, ignored, 0), line + " " + ignored, 0.05);
    }
});

suite.test(["belowdisplayskip", "belowdisplayshortskip"], "follow the same choice after the display", (runner) => {
    const position = (line, name, value) => {
        const source = "\\hsize=300pt \\belowdisplayskip=0pt \\belowdisplayshortskip=0pt \\" + name + "="
            + value + "pt \\noindent " + line + "\n$$1$$\n2";
        return web.find(web.good(runner, source), "2").y;
    };
    for (const [line, used, ignored] of [["x", "belowdisplayshortskip", "belowdisplayskip"],
        ["\\hbox to 290pt{x\\hfil}", "belowdisplayskip", "belowdisplayshortskip"]]) {
        Expect.near(position(line, used, 25) - position(line, used, 0), 25 * web.pt, line + " " + used, 0.1);
        Expect.near(position(line, ignored, 25), position(line, ignored, 0), line + " " + ignored, 0.05);
    }
});

suite.test("display", "must end with two dollar signs", (runner) => {
    web.fails(runner, "$$1$ 2", "Display math should end with $$");
});

suite.test("math", "commands outside a formula insert the missing dollar sign", (runner) => {
    for (const command of ["x^2", "x_2", "\\mathchar\"0031 ", "\\mathaccent\"705E x", "1\\over2",
        "\\radical\"270370 x", "\\left(x\\right)", "\\displaystyle x", "\\mathchoice{1}{2}{3}{4}", "\\nonscript",
        "\\mkern1mu", "\\mskip1mu", "\\mathrel{x}", "\\overline{x}", "\\limits", "\\delimiter\"4028300 ",
        "\\vcenter{x}"]) {
        web.fails(runner, command, "Missing $ inserted");
    }
});

suite.test("math", "cannot hold a paragraph end", (runner) => {
    web.fails(runner, "$1\n\n2", "Missing $ inserted");
});
