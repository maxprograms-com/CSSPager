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

class AmsMath {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "", options = "") {
        return this.tex.render(runner, "\\documentclass{article}\n\\usepackage"
            + (options === "" ? "" : "[" + options + "]") + "{amsmath}\n" + preamble + "\\begin{document}\n"
            + body + "\n\\end{document}");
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
        return result.glyphs.map((glyph) => glyph.text).join("").replace(/\s/g, "");
    }

    all(result, text) {
        return result.glyphs.filter((glyph) => glyph.text.normalize("NFKC") === text);
    }

    find(result, text) {
        const found = this.all(result, text)[0];
        assert.ok(found, "a glyph for " + text + " in " + result.text);
        return found;
    }

    end(glyph) {
        return glyph.x + glyph.width;
    }

    // Spaces before and after the middle atom of 1 X 2, in mu.
    spaces(runner, body, preamble = "") {
        const result = this.clean(runner, "$1" + body + " 2$", preamble);
        const first = result.glyphs[0];
        const last = result.glyphs.at(-1);
        const middle = result.glyphs.slice(1, -1);
        const left = Math.min(...middle.map((glyph) => glyph.x));
        const right = Math.max(...middle.map((glyph) => this.end(glyph)));
        return [(left - this.end(first)) * 18 / first.size, (last.x - right) * 18 / first.size];
    }

    spacing(runner, command, before, after) {
        const [left, right] = this.spaces(runner, command);
        Expect.near(left, before, "space before " + command, 0.6);
        Expect.near(right, after, "space after " + command, 0.6);
    }

    gap(runner, command) {
        const result = this.clean(runner, "$1" + command + " 2$");
        const [one, two] = result.glyphs;
        return (two.x - this.end(one)) * 18 / one.size;
    }

    // Left and right edges of the text block.
    edges(runner, preamble = "", options = "") {
        const result = this.clean(runner, "\\noindent L\\hfill R", preamble, options);
        return [this.find(result, "L").x, this.end(this.find(result, "R"))];
    }

    below(result, limit, operator) {
        return limit.x < operator.x + operator.width / 2 + limit.width && limit.y > operator.y;
    }
}

const suite = new SpecSuite("tex-amsmath");
const ams = new AmsMath();

suite.test([",", "thinspace", "negthickspace", "mspace"], "add math spaces", (runner) => {
    for (const [command, mu] of [["\\,", 3], ["\\thinspace", 3], ["\\!", -3], ["\\negthinspace", -3], ["\\:", 4],
        ["\\medspace", 4], ["\\negmedspace", -4], ["\\;", 5], ["\\thickspace", 5], ["\\negthickspace", -5],
        ["\\mspace{36mu}", 36], ["\\mspace{-9mu}", -9]]) {
        Expect.near(ams.gap(runner, command), mu, command, 0.4);
    }
});

suite.test("tmspace", "uses a kern in text", (runner) => {
    for (const [command, ems] of [["\\,", 0.1667], ["\\!", -0.1667], ["\\:", 0.2222], ["\\negmedspace", -0.2222],
        ["\\;", 0.2777], ["\\negthickspace", -0.2777]]) {
        const result = ams.clean(runner, "1" + command + " 2");
        const [one, two] = result.glyphs;
        Expect.near((two.x - ams.end(one)) / one.size, ems, command, 0.02);
    }
});

suite.test(["lvert", "rvert", "lVert", "rVert"], "are opening and closing bars", (runner) => {
    for (const [left, right, bar] of [["\\lvert", "\\rvert", "|\u2223"], ["\\lVert", "\\rVert", "\u2016\u2225"]]) {
        const result = ams.clean(runner, "$" + left + " x" + right + "$");
        assert.ok(bar.includes(result.glyphs[0].text) && bar.includes(result.glyphs.at(-1).text), left);
        ams.spacing(runner, "{=}" + left + " x", 0, 0);
        const grown = ams.clean(runner, "\\[\\left" + left + "\\frac12\\right" + right + "\\]");
        assert.ok(grown.glyphs.length + grown.page.fills().length > 3);
    }
});

suite.test(["over", "atop", "above", "overwithdelims"], "warn as foreign commands", (runner) => {
    for (const body of ["${1\\over 2}$", "${1\\atop 2}$", "${1\\above1pt 2}$", "${1\\overwithdelims() 2}$",
        "${1\\atopwithdelims() 2}$", "${1\\abovewithdelims()1pt 2}$"]) {
        ams.fails(runner, "Foreign command", body);
    }
});

suite.test(["frac", "dfrac", "tfrac"], "choose the style of a fraction", (runner) => {
    const size = (body) => ams.find(ams.clean(runner, body), "1").size;
    const text = size("$1$");
    assert.ok(size("$\\frac{1}{2}$") < text);
    Expect.near(size("$\\dfrac{1}{2}$"), text, "dfrac in text", 0.1);
    assert.ok(size("\\[\\tfrac{1}{2}\\]") < text);
    Expect.near(size("\\[\\frac{1}{2}\\]"), text, "frac in a display", 0.1);
});

suite.test(["binom", "dbinom", "tbinom"], "stack without a bar between parentheses", (runner) => {
    for (const name of ["binom", "dbinom", "tbinom"]) {
        const result = ams.clean(runner, "$\\" + name + "{n}{k}$");
        assert.equal(result.text, "(nk)", name);
        assert.ok(ams.find(result, "n").y < ams.find(result, "k").y);
        assert.equal(result.page.fills().length + result.page.strokes().length, 0, name + " has no bar");
    }
    const small = ams.find(ams.clean(runner, "\\[\\tbinom{n}{k}\\]"), "n");
    assert.ok(small.size < ams.find(ams.clean(runner, "\\[\\dbinom{n}{k}\\]"), "n").size);
});

suite.test("genfrac", "takes delimiters, thickness and style", (runner) => {
    const bar = (result) => result.page.fills().map((record) => record.visible.y1 - record.visible.y0)
        .concat(result.page.strokes().map((record) => record.lineWidth));
    const plain = ams.clean(runner, "$\\genfrac{}{}{}{}{1}{2}$");
    Expect.near(bar(plain)[0], 0.4 * PT, "default thickness", 0.1);
    const thick = ams.clean(runner, "$\\genfrac{[}{]}{3pt}{0}{1}{2}$");
    assert.equal(thick.text, "[12]");
    Expect.near(bar(thick)[0], 3 * PT, "3pt", 0.2);
    Expect.near(ams.find(thick, "1").size, ams.find(ams.clean(runner, "$1$"), "1").size, "style 0", 0.1);
    assert.equal(bar(ams.clean(runner, "$\\genfrac{}{}{0pt}{}{1}{2}$")).length, 0);
    const script = ams.find(ams.clean(runner, "$\\genfrac{}{}{}{3}{1}{2}$"), "1");
    assert.ok(script.size < ams.find(plain, "1").size, "style 3");
});

suite.test(["sum", "int", "sumlimits", "intlimits"], "place limits by package option", (runner) => {
    for (const [options, sum, integral] of [["", true, false], ["sumlimits", true, false],
        ["nosumlimits", false, false], ["intlimits", true, true], ["nointlimits", true, false]]) {
        const result = ams.clean(runner, "\\[\\sum_{1}\\quad\\int_{2}\\]", "", options);
        assert.equal(ams.below(result, ams.find(result, "1"), ams.find(result, "\u2211")), sum,
            options + " sum");
        assert.equal(ams.below(result, ams.find(result, "2"), ams.find(result, "\u222b")), integral,
            options + " int");
    }
});

suite.test(["coprod", "bigvee", "bigsqcup", "prod"], "follow sumlimits", (runner) => {
    for (const [name, sign] of [["coprod", "\u2210"], ["bigvee", "\u22c1"], ["bigwedge", "\u22c0"],
        ["biguplus", "\u2a04"], ["bigcap", "\u22c2"], ["bigcup", "\u22c3"], ["prod", "\u220f"],
        ["bigotimes", "\u2a02"], ["bigoplus", "\u2a01"], ["bigodot", "\u2a00"], ["bigsqcup", "\u2a06"]]) {
        const result = ams.clean(runner, "\\[\\" + name + "_{1}\\]", "", "nosumlimits");
        const operator = ams.find(result, sign);
        assert.ok(ams.find(result, "1").x >= ams.end(operator) - 1, name);
    }
});

suite.test(["iint", "iiint", "iiiint", "idotsint"], "join integral signs", (runner) => {
    for (const [name, count] of [["iint", 2], ["iiint", 3], ["iiiint", 4]]) {
        const result = ams.clean(runner, "$\\" + name + "$");
        const signs = result.glyphs;
        if (signs.length === count) {
            assert.ok(signs.every((glyph) => glyph.text === "\u222b"), name);
            assert.ok(signs[1].x < ams.end(signs[0]), name + " signs are kerned together");
        } else {
            assert.equal(signs.length, 1, name);
        }
    }
    const dots = ams.clean(runner, "$\\idotsint$");
    assert.ok(["\u222b\u22c5\u22c5\u22c5\u222b", "\u222b\u22ef\u222b"].includes(ams.raw(dots)));
    const below = ams.clean(runner, "\\[\\iint\\limits_{D}\\]");
    const operator = below.glyphs.filter((glyph) => glyph.text !== "\ud835\udc37");
    const limit = ams.find(below, "D");
    assert.ok(limit.y > operator[0].y && limit.x < ams.end(operator.at(-1)));
});

suite.test(["root", "leftroot", "uproot"], "move the root index", (runner) => {
    const place = (body) => {
        const result = ams.clean(runner, "$\\sqrt[" + body + "]{x}$");
        const index = ams.find(result, "3");
        const base = ams.find(result, "x");
        return [index.x - base.x, index.y - base.y];
    };
    const normal = place("3");
    const left = place("\\leftroot{3}3");
    const up = place("\\uproot{3}3");
    Expect.near((left[0] - normal[0]) * 18 / 10 / PT, -3, "leftroot moves the index left", 0.5);
    assert.ok(up[1] < normal[1], "uproot raises the index");
    ams.fails(runner, "leftroot", "$\\leftroot{1}$");
    ams.fails(runner, "uproot", "$\\uproot{1}$");
    assert.equal(ams.clean(runner, "$\\root 3\\of x$").text, "3\u221ax");
});

suite.test(["varGamma", "varOmega"], "are italic capital Greek", (runner) => {
    const names = ["Gamma", "Delta", "Theta", "Lambda", "Xi", "Pi", "Sigma", "Upsilon", "Phi", "Psi", "Omega"];
    const result = ams.clean(runner, "$" + names.map((name) => "\\var" + name).join("") + "$");
    const italic = [0x1d6e4, 0x1d6e5, 0x1d6e9, 0x1d6ec, 0x1d6ef, 0x1d6f1, 0x1d6f4, 0x1d6f6, 0x1d6f7, 0x1d6f9,
        0x1d6fa];
    assert.equal(ams.raw(result), String.fromCodePoint(...italic));
});

suite.test("overline", "reads its argument as a macro argument", (runner) => {
    const result = ams.clean(runner, "$\\overline\\dag$");
    assert.equal(result.text, "\u2020");
    assert.equal(result.page.fills().length + result.page.strokes().length, 1);
});

suite.test("boxed", "frames a formula in display style", (runner) => {
    const result = ams.clean(runner, "$\\boxed{\\sum_{1}}$");
    assert.ok(ams.below(result, ams.find(result, "1"), ams.find(result, "\u2211")));
    assert.ok(result.page.fills().length + result.page.strokes().length >= 1);
});

suite.test(["implies", "impliedby", "And", "iff"], "add thick spaces", (runner) => {
    for (const [command, sign] of [["\\implies", "\u27f9"], ["\\impliedby", "\u27f8"], ["\\iff", "\u27fa"]]) {
        assert.equal(ams.raw(ams.clean(runner, "$" + command + "$")), sign);
        ams.spacing(runner, command, 10, 10);
    }
    assert.equal(ams.raw(ams.clean(runner, "$\\And$")), "&");
    ams.spacing(runner, "\\And", 10, 10);
});

suite.test(["longrightarrow", "mapsto", "doteq", "hookleftarrow"], "stay relations", (runner) => {
    for (const [name, sign] of [["longrightarrow", "\u27f6"], ["longleftarrow", "\u27f5"],
        ["Longrightarrow", "\u27f9"], ["Longleftarrow", "\u27f8"], ["longleftrightarrow", "\u27f7"],
        ["Longleftrightarrow", "\u27fa"], ["mapsto", "\u21a6"], ["longmapsto", "\u27fc"],
        ["hookrightarrow", "\u21aa"], ["hookleftarrow", "\u21a9"]]) {
        assert.equal(ams.raw(ams.clean(runner, "$\\" + name + "$")), sign, name);
        ams.spacing(runner, "\\" + name, 5, 5);
    }
    const dot = ams.clean(runner, "$\\doteq$");
    if (dot.glyphs.length === 2) {
        const equals = ams.find(dot, "=");
        assert.ok(dot.glyphs.find((glyph) => glyph !== equals).y < equals.y);
    } else {
        assert.equal(dot.text, "\u2250");
    }
});

suite.test("nobreakdash", "keeps the hyphen", (runner) => {
    assert.equal(ams.clean(runner, "p\\nobreakdash-adic").text, "p-adic");
});

suite.test("colon", "is punctuation with more space after it", (runner) => {
    ams.spacing(runner, "\\colon", 2, 6);
});

suite.test("dots", "takes its height from what follows", (runner) => {
    const height = (body) => {
        const result = ams.clean(runner, body);
        const one = ams.find(result, "1");
        const dot = result.glyphs.find((glyph) => [".", "\u22c5", "\u2026", "\u22ef"].includes(glyph.text));
        assert.ok(dot, body + ": " + result.text);
        const low = dot.text === "." || dot.text === "\u2026";
        Expect.near(dot.y, one.y, body + " baseline", 0.5);
        return low ? "low" : "centered";
    };
    for (const [body, expected] of [["$1,\\dots,2$", "low"], ["$1+\\dots+2$", "centered"],
        ["$1=\\dots=2$", "centered"], ["$1<\\dots<2$", "centered"], ["$1\\dots\\times 2$", "centered"],
        ["$1\\dots\\leq 2$", "centered"], ["$1\\dots\\not=2$", "centered"], ["$1\\dots 2$", "low"],
        ["$1\\dots\\implies 2$", "centered"], ["$1\\dots\\int$", "centered"], ["$1\\dotsc 2$", "low"],
        ["$1\\dotsb 2$", "centered"], ["$1\\dotsm 2$", "centered"], ["$1\\dotsi 2$", "centered"],
        ["$1\\dotso 2$", "low"], ["$1\\cdots 2$", "centered"], ["$1\\ldots 2$", "low"],
        ["$1\\hdots 2$", "low"]]) {
        assert.equal(height(body), expected, body);
    }
});

suite.test(["dots", "dotsc"], "add a thin space before a right delimiter", (runner) => {
    const after = (body) => {
        const result = ams.clean(runner, "$" + body + "$");
        const close = ams.find(result, ")");
        const before = result.glyphs[result.glyphs.indexOf(close) - 1];
        return (close.x - ams.end(before)) / close.size * 18;
    };
    Expect.near(after("(1,\\dots)") - after("(1,.)"), 3, "thin space", 0.6);
});

suite.test(["big", "Bigg"], "grow with the font size", (runner) => {
    const extent = (body) => {
        const result = ams.clean(runner, body);
        const open = ams.find(result, "(");
        return open.size + ":" + open.width;
    };
    assert.notEqual(extent("$\\big($"), extent("\\Large$\\big($"));
    const grown = ["\\big(", "\\Big(", "\\bigg(", "\\Bigg("].map((body) => ams.clean(runner, "$" + body + "$"));
    assert.equal(new Set(grown.map((result) => result.glyphs.length + ":" + result.glyphs[0].size + ":"
        + result.glyphs[0].width + ":" + result.glyphs[0].y)).size, 4);
});

suite.test(["dddot", "ddddot"], "set three and four dots above", (runner) => {
    for (const [name, count] of [["dddot", 3], ["ddddot", 4]]) {
        const result = ams.clean(runner, "$\\" + name + "{x}$");
        const base = ams.find(result, "x");
        const dots = result.glyphs.filter((glyph) => glyph !== base);
        const length = dots.map((glyph) => glyph.text.normalize("NFKC")).join("").replace(/[\u20db\u20dc]/g,
            "x".repeat(count)).length;
        assert.equal(length, count, name);
        assert.ok(dots.every((glyph) => glyph.y <= base.y), name + " is above");
    }
});

suite.test(["Hat", "Bar", "Vec"], "are synonyms of the accents", (runner) => {
    for (const name of ["Hat", "Check", "Tilde", "Acute", "Grave", "Dot", "Ddot", "Breve", "Bar", "Vec"]) {
        const upper = ams.clean(runner, "$\\" + name + "{o}$");
        const lower = ams.clean(runner, "$\\" + name.toLowerCase() + "{o}$");
        assert.deepEqual(upper.glyphs.map((glyph) => [glyph.text, glyph.x, glyph.y]),
            lower.glyphs.map((glyph) => [glyph.text, glyph.x, glyph.y]), name);
    }
});

suite.test("mathaccentV", "stacks nested accents over the letter", (runner) => {
    const result = ams.clean(runner, "$\\hat{\\hat{F}}_{2}$");
    const base = ams.find(result, "F");
    const accents = result.glyphs.filter((glyph) => glyph !== base && glyph.text !== "2");
    assert.equal(accents.length, 2);
    assert.ok(Math.abs(accents[0].y - accents[1].y) > 1, "one above the other");
    Expect.near(accents[0].x, accents[1].x, "both skewed alike", 0.6);
    assert.ok(ams.find(result, "2").x >= ams.end(base) - 2, "the subscript follows the letter");
});

suite.test("hat", "is allowed only in math mode", (runner) => {
    ams.fails(runner, "math mode", "\\hat{a}");
});

suite.test(["bmod", "pod", "pmod", "mod"], "space the modulus by style", (runner) => {
    const before = (body) => {
        const result = ams.clean(runner, body);
        const one = ams.find(result, "1");
        const next = result.glyphs[result.glyphs.indexOf(one) + 1];
        return (next.x - ams.end(one)) * 18 / one.size;
    };
    for (const [command, inline, display] of [["\\pod{2}", 8, 18], ["\\pmod{2}", 8, 18], ["\\mod 2", 12, 18]]) {
        Expect.near(before("$1" + command + "$"), inline, command + " inline", 0.6);
        Expect.near(before("\\[1" + command + "\\]"), display, command + " display", 0.6);
    }
    assert.equal(ams.clean(runner, "$1\\pod{2}$").text, "1(2)");
    assert.equal(ams.clean(runner, "$1\\mod 2$").text, "1mod2");
    assert.equal(ams.clean(runner, "$1\\pmod 2$").text, "1(mod2)");
    ams.spacing(runner, "\\bmod", 5, 5);
    const script = ams.clean(runner, "$x_{1\\bmod 2}$");
    const one = ams.find(script, "1");
    Expect.near((ams.find(script, "m").x - ams.end(one)) * 18 / one.size, 5, "bmod in a script", 0.8);
});

suite.test("cfrac", "keeps full size and places the numerator", (runner) => {
    const result = ams.clean(runner, "$\\cfrac{1}{2+\\cfrac{3}{4}}$");
    Expect.near(ams.find(result, "1").size, ams.find(result, "4").size, "every level in display style", 0.1);
    const place = (option) => {
        const made = ams.clean(runner, "\\[\\cfrac" + option + "{1}{2+3+4+5}\\]");
        return (ams.find(made, "1").x - ams.find(made, "2").x) / (ams.end(ams.find(made, "5"))
            - ams.find(made, "2").x);
    };
    assert.ok(place("[l]") < 0.1);
    Expect.near(place(""), 0.45, "centered", 0.1);
    assert.ok(place("[r]") > 0.85);
});

suite.test(["overset", "underset", "overunderset"], "set material above and below a symbol", (runner) => {
    const result = ams.clean(runner, "$\\overunderset{a}{b}{X}\\overset{c}{Y}\\underset{d}{Z}$");
    const y = (name) => ams.find(result, name).y;
    assert.ok(y("a") < y("X") && y("b") > y("X") && y("c") < y("Y") && y("d") > y("Z"));
    assert.ok(ams.find(result, "a").size < ams.find(result, "X").size);
    for (const command of ["\\overset{n}{=}", "\\underset{n}{=}", "\\overunderset{n}{m}{=}"]) {
        ams.spacing(runner, command, 5, 5);
    }
    ams.spacing(runner, "\\overset{n}{+}", 4, 4);
    ams.spacing(runner, "\\overset{n}{x}", 0, 0);
});

suite.test("sideset", "adds scripts on all four corners of an operator", (runner) => {
    const result = ams.clean(runner, "\\[\\sideset{_{a}^{b}}{_{c}^{d}}\\sum_{e}\\]");
    const sign = ams.find(result, "\u2211");
    const at = (name) => ams.find(result, name);
    assert.ok(at("a").x < sign.x && at("b").x < sign.x && at("c").x > sign.x && at("d").x > sign.x);
    assert.ok(at("b").y < at("a").y && at("d").y < at("c").y);
    assert.ok(at("e").y > at("c").y && at("e").x > sign.x - at("e").width && at("e").x < ams.end(sign));
});

suite.test("smash", "takes the part to drop as option", (runner) => {
    const positions = (body) => {
        const result = ams.clean(runner, "\\[\\underline{\\overline{" + body + "}}\\]");
        const lines = result.page.fills().map((record) => record.visible.y0)
            .concat(result.page.strokes().map((record) => record.box.y0)).sort((one, two) => one - two);
        const base = ams.find(result, "y").y;
        return [base - lines[0], lines[1] - base];
    };
    const full = positions("y");
    const top = positions("\\smash[t]{y}");
    const bottom = positions("\\smash[b]{y}");
    const both = positions("\\smash{y}");
    assert.ok(top[0] < full[0] && Math.abs(top[1] - full[1]) < 0.3, "t drops the height");
    assert.ok(bottom[1] < full[1] && Math.abs(bottom[0] - full[0]) < 0.3, "b drops the depth");
    assert.ok(both[0] < full[0] && both[1] < full[1], "both by default");
});

suite.test(["xrightarrow", "xleftarrow"], "extend to their labels", (runner) => {
    for (const name of ["xrightarrow", "xleftarrow"]) {
        const length = (label) => {
            const result = ams.clean(runner, "$a\\" + name + "{" + label + "}b$");
            return ams.find(result, "b").x - ams.end(ams.find(result, "a"));
        };
        assert.ok(length("mmmmmmmm") > length("m") + 20, name);
        const result = ams.clean(runner, "$\\" + name + "[u]{o}$");
        const over = ams.find(result, "o");
        const under = ams.find(result, "u");
        assert.ok(over.y < under.y && over.size < 10 * PT, name);
    }
});

suite.test(["overleftrightarrow", "underrightarrow", "underleftarrow"], "draw arrows over and under",
    (runner) => {
        for (const [name, above] of [["overrightarrow", true], ["overleftarrow", true],
            ["overleftrightarrow", true], ["underrightarrow", false], ["underleftarrow", false],
            ["underleftrightarrow", false]]) {
            const result = ams.clean(runner, "$\\" + name + "{MMMM}$");
            const base = ams.find(result, "M");
            const marks = result.glyphs.filter((glyph) => glyph.text.normalize("NFKC") !== "M");
            assert.ok(marks.length + result.page.fills().length + result.page.strokes().length > 0, name);
            for (const mark of marks) {
                assert.equal(mark.y < base.y, above, name);
            }
        }
    });

suite.test(["substack", "subarray"], "stack lines in scripts", (runner) => {
    const result = ams.clean(runner, "\\[\\sum_{\\substack{1\\\\234}}\\]");
    const one = ams.find(result, "1");
    const two = ams.find(result, "2");
    assert.ok(two.y > one.y && one.size < ams.find(result, "\u2211").size);
    Expect.near(one.x + one.width / 2, (two.x + ams.end(ams.find(result, "4"))) / 2, "centered", 0.6);
    const left = ams.clean(runner, "\\[\\sum_{\\begin{subarray}{l}1\\\\234\\end{subarray}}\\]");
    Expect.near(ams.find(left, "1").x, ams.find(left, "2").x, "left aligned", 0.3);
});

suite.test("smallmatrix", "is a matrix in script size", (runner) => {
    const result = ams.clean(runner, "$\\begin{smallmatrix}1&2\\\\3&4\\end{smallmatrix}$");
    Expect.near(ams.find(result, "1").size, 7 * PT, "script size", 0.3);
    Expect.near(ams.find(result, "2").x - ams.end(ams.find(result, "1")), 7 * PT * 5 / 18, "thick space", 0.5);
    Expect.near(ams.find(result, "3").y - ams.find(result, "1").y, 6 * PT, "line distance", 1.5);
});

suite.test(["matrix", "pmatrix", "bmatrix", "Bmatrix", "vmatrix", "Vmatrix"], "fence their cells", (runner) => {
    for (const [name, open, close] of [["matrix", "", ""], ["pmatrix", "(", ")"], ["bmatrix", "[", "]"],
        ["Bmatrix", "{", "}"], ["vmatrix", "|", "|"], ["Vmatrix", "\u2016", "\u2016"]]) {
        const result = ams.clean(runner, "$\\begin{" + name + "}1&22\\\\333&4\\end{" + name + "}$");
        const raw = ams.raw(result).replace(/\u2223/g, "|").replace(/\u2225/g, "\u2016");
        assert.ok(raw.startsWith(open + "1") && raw.endsWith("4" + close), name + ": " + raw);
        const threes = ams.all(result, "3");
        const one = ams.find(result, "1");
        Expect.near(one.x + one.width / 2, (threes[0].x + ams.end(threes[2])) / 2, name + " centers", 0.6);
    }
    const bare = ams.clean(runner, "$1\\begin{matrix}2\\end{matrix}3$");
    Expect.near(ams.find(bare, "2").x, ams.end(ams.find(bare, "1")), "no outer column space", 0.5);
});

suite.test("MaxMatrixCols", "limits the columns of a matrix", (runner) => {
    const rows = "1&2&3&4&5&6&7&8&9&0&1";
    ams.clean(runner, "$\\begin{matrix}1&2&3&4&5&6&7&8&9&0\\end{matrix}$");
    assert.notDeepEqual(ams.render(runner, "$\\begin{matrix}" + rows + "\\end{matrix}$").warnings, []);
    ams.clean(runner, "\\setcounter{MaxMatrixCols}{11}$\\begin{matrix}" + rows + "\\end{matrix}$");
});

suite.test("hdotsfor", "fills columns with dots", (runner) => {
    const result = ams.clean(runner, "$\\begin{matrix}11&22&33\\\\\\hdotsfor{3}\\end{matrix}$");
    const dots = result.glyphs.filter((glyph) => glyph.text === ".");
    assert.ok(dots.length > 3);
    const first = ams.find(result, "1");
    assert.ok(dots[0].y > first.y && dots[0].x < first.x + 2 * first.width);
    const wide = ams.clean(runner, "$\\begin{matrix}11&22&33\\\\\\hdotsfor[3]{3}\\end{matrix}$");
    const fewer = wide.glyphs.filter((glyph) => glyph.text === ".");
    assert.ok(fewer.length < dots.length, "the multiplier spreads the dots");
});

suite.test("cases", "sets two left aligned columns after a brace", (runner) => {
    const result = ams.clean(runner, "\\[\\begin{cases}1&2\\\\333&4\\end{cases}\\]");
    assert.equal(result.glyphs[0].text, "{");
    const one = ams.find(result, "1");
    Expect.near(one.x, ams.find(result, "3").x, "first column", 0.3);
    Expect.near(ams.find(result, "2").x, ams.find(result, "4").x, "second column", 0.3);
    Expect.near(ams.find(result, "2").x - ams.end(ams.all(result, "3")[2]), one.size, "a quad apart", 0.6);
    Expect.near(ams.find(result, "3").y - one.y, 1.2 * 12 * PT, "arraystretch 1.2", 0.6);
});

suite.test(["matrix", "pmatrix", "cases"], "reject the plain TeX form", (runner) => {
    for (const name of ["matrix", "pmatrix", "cases"]) {
        ams.fails(runner, "Old form", "$\\" + name + "{1\\cr 2}$");
    }
});

suite.test(["equation", "equation*"], "number or not", (runner) => {
    const result = ams.clean(runner, "\\begin{equation}a\\end{equation}\\begin{equation*}b\\end{equation*}"
        + "\\[c\\]\\begin{equation}d\\end{equation}");
    assert.equal(result.text, "a(1)bcd(2)");
    const [left, right] = ams.edges(runner);
    Expect.near(ams.end(ams.all(result, ")")[0]), right, "tag at the right margin", 0.6);
    const a = ams.find(result, "a");
    Expect.near(a.x + a.width / 2, (left + right) / 2, "formula centered", 1);
});

suite.test(["leqno", "reqno", "fleqn"], "place tags and formulas", (runner) => {
    const body = "\\begin{equation}a\\end{equation}";
    const [left, right] = ams.edges(runner);
    const tagged = ams.clean(runner, body, "", "leqno");
    Expect.near(ams.find(tagged, "(").x, left, "left tag", 0.6);
    Expect.near(ams.end(ams.find(ams.clean(runner, body, "", "reqno"), ")")), right, "right tag", 0.6);
    const flush = ams.clean(runner, body, "", "fleqn");
    assert.ok(ams.find(flush, "a").x < left + 50);
    Expect.near(ams.end(ams.find(flush, ")")), right, "tag stays right", 0.6);
    const indented = ams.clean(runner, "\\setlength\\mathindent{60pt}" + body, "", "fleqn");
    Expect.near(ams.find(indented, "a").x - left, 60 * PT, "mathindent", 0.6);
});

suite.test(["tag", "tag*"], "replace the number", (runner) => {
    const result = ams.clean(runner, "\\begin{equation}a\\tag{A}\\end{equation}"
        + "\\begin{equation}b\\tag*{B}\\end{equation}\\begin{equation*}c\\tag{C}\\end{equation*}"
        + "\\begin{equation}d\\end{equation}");
    assert.equal(result.text, "a(A)bBc(C)d(1)");
});

suite.test("tag", "is rejected where it cannot be", (runner) => {
    ams.fails(runner, "not allowed here", "$a\\tag{1}$");
    ams.fails(runner, "Multiple", "\\begin{equation}a\\tag{1}\\tag{2}\\end{equation}");
    ams.fails(runner, "not allowed here",
        "\\begin{equation}\\begin{aligned}a\\tag{1}\\end{aligned}\\end{equation}");
});

suite.test(["notag", "nonumber"], "drop a number", (runner) => {
    const result = ams.clean(runner, "\\begin{align}a\\notag\\\\b\\nonumber\\\\c\\end{align}");
    assert.equal(result.text, "abc(1)");
});

suite.test("thetag", "formats a literal tag", (runner) => {
    assert.equal(ams.clean(runner, "\\thetag{9}").text, "(9)");
});

suite.test("eqref", "refers to a number in parentheses", (runner) => {
    const result = ams.clean(runner,
        "\\begin{equation}a\\label{k}\\end{equation}\\begin{align}b\\label{m}\\end{align}"
        + "see \\eqref{k}\\eqref{m}");
    assert.ok(result.text.endsWith("see(1)(2)"), result.text);
});

suite.test("subequations", "number with letters", (runner) => {
    const result = ams.clean(runner, "\\begin{subequations}\\begin{align}a\\\\b\\end{align}\\end{subequations}"
        + "\\begin{equation}c\\end{equation}");
    assert.equal(result.text, "a(1a)b(1b)c(2)");
});

suite.test("numberwithin", "prefixes another counter", (runner) => {
    const result = ams.clean(runner, "\\section{S}\\begin{equation}a\\end{equation}",
        "\\numberwithin{equation}{section}\n");
    assert.ok(result.text.endsWith("a(1.1)"), result.text);
});

suite.test(["gather", "gather*"], "center every line", (runner) => {
    const result = ams.clean(runner, "\\begin{gather}a\\\\bbbbbb\\end{gather}");
    assert.equal(result.text, "a(1)bbbbbb(2)");
    const a = ams.find(result, "a");
    const bs = ams.all(result, "b");
    Expect.near(a.x + a.width / 2, (bs[0].x + ams.end(bs.at(-1))) / 2, "centered", 1);
    assert.equal(ams.clean(runner, "\\begin{gather*}a\\\\b\\end{gather*}").text, "ab");
});

suite.test(["align", "align*"], "align at the ampersands", (runner) => {
    const result = ams.clean(runner, "\\begin{align}a&=b&c&=d\\\\eee&=f&g&=h\\end{align}");
    assert.equal(result.text, "a=bc=d(1)eee=fg=h(2)");
    const equals = ams.all(result, "=");
    Expect.near(equals[0].x, equals[2].x, "first pair", 0.3);
    Expect.near(equals[1].x, equals[3].x, "second pair", 0.3);
    Expect.near(ams.end(ams.find(result, "a")), ams.end(ams.all(result, "e")[2]), "flush right", 0.6);
    Expect.near(equals[0].x - ams.end(ams.find(result, "a")), 10 * PT * 5 / 18, "relation space", 0.6);
    const starred = ams.clean(runner, "\\begin{align*}a&=b\\end{align*}");
    assert.equal(starred.text, "a=b");
});

suite.test(["align", "flalign", "alignat", "xalignat", "xxalignat"], "differ in their free space", (runner) => {
    const [left, right] = ams.edges(runner);
    const columns = (name, argument) => {
        const result = ams.clean(runner, "\\begin{" + name + "}" + argument + "a&=b&c&=d\\end{" + name + "}");
        return [ams.find(result, "a").x - left, ams.find(result, "c").x - ams.end(ams.find(result, "b")),
            right - ams.end(ams.find(result, "d"))];
    };
    const align = columns("align*", "");
    Expect.near(align[0], align[1], "align spreads evenly", 1);
    const flush = columns("flalign*", "");
    Expect.near(flush[0], 0, "flalign has no left margin", 0.6);
    Expect.near(flush[2], 0, "flalign has no right margin", 0.6);
    const fixed = columns("alignat*", "{2}");
    Expect.near(fixed[1], 0, "alignat adds no space", 0.6);
    Expect.near(fixed[0], fixed[2], "alignat is centered", 1);
    Expect.near(columns("xalignat*", "{2}")[0], align[0], "xalignat as align", 1);
    Expect.near(columns("xxalignat", "{2}")[0], 0, "xxalignat fills the line", 0.6);
});

suite.test("minalignsep", "is the least space between pairs", (runner) => {
    const result = ams.clean(runner, "\\begin{align*}aaaaaaaaaaaaaaaa&=bbbbbbbbbbbbbbbbbbbb&c&=dddddddddddddddddddd"
        + "\\end{align*}");
    const bs = ams.all(result, "b");
    assert.ok(ams.find(result, "c").x - ams.end(bs.at(-1)) >= 10 * PT - 0.5);
});

suite.test(["alignat", "alignedat", "align"], "report extra ampersands", (runner) => {
    ams.fails(runner, "Extra", "\\begin{alignat}{1}a&=b&c&=d\\end{alignat}");
    ams.fails(runner, "Extra", "\\[\\begin{alignedat}{1}a&=b&c&=d\\end{alignedat}\\]");
});

suite.test(["aligned", "alignedat", "gathered"], "make a box inside a formula", (runner) => {
    const baseline = (name, option, rows) => {
        const result = ams.clean(runner, "$x\\begin{" + name + "}" + option + rows + "\\end{" + name + "}$");
        const x = ams.find(result, "x");
        return [ams.find(result, "1").y - x.y, ams.find(result, "3").y - x.y];
    };
    for (const [name, mandatory, rows] of [["aligned", "", "1&=2\\\\3&=4"], ["gathered", "", "1\\\\3"],
        ["alignedat", "{1}", "1&=2\\\\3&=4"]]) {
        const top = baseline(name, "[t]" + mandatory, rows);
        const bottom = baseline(name, "[b]" + mandatory, rows);
        const middle = baseline(name, mandatory, rows);
        Expect.near(top[0], 0, name + " t", 0.3);
        Expect.near(bottom[1], 0, name + " b", 0.3);
        assert.ok(middle[0] < 0 && middle[1] > 0, name + " c");
    }
    const jot = ams.clean(runner, "\\[\\begin{gathered}1\\\\3\\end{gathered}\\]");
    Expect.near(ams.find(jot, "3").y - ams.find(jot, "1").y, 15 * PT, "opened by jot", 1);
});

suite.test(["aligned", "gathered"], "take a bracket that is not an option as content", (runner) => {
    const result = ams.render(runner, "\\[\\begin{gathered}[x]\\end{gathered}\\]");
    assert.equal(result.text, "[x]");
    assert.ok(result.warnings.some((warning) => warning.includes("Bracket group")));
});

suite.test(["aligned", "gathered", "split"], "need a formula", (runner) => {
    ams.fails(runner, "math mode", "\\begin{aligned}a\\end{aligned}");
    ams.fails(runner, "math mode", "\\begin{gathered}a\\end{gathered}");
    ams.fails(runner, "won't work here", "\\begin{split}a\\end{split}");
});

suite.test(["alignedleftspaceyes", "alignedleftspaceno", "alignedleftspaceyesifneg"],
    "control the space before aligned", (runner) => {
        const gap = (options, before) => {
            const result = ams.clean(runner, "$1" + before + "\\begin{aligned}2\\end{aligned}$", "", options);
            const one = ams.find(result, "1");
            return (ams.find(result, "2").x - ams.end(one)) * 18 / one.size;
        };
        Expect.near(gap("alignedleftspaceyes", ""), 3, "yes", 0.6);
        Expect.near(gap("alignedleftspaceno", ""), 0, "no", 0.6);
        Expect.near(gap("", ""), 0, "default without negative space", 0.6);
        Expect.near(gap("", "\\!"), 0, "default after negative space", 0.6);
    });

suite.test(["align", "gather", "multline"], "are not allowed inside math", (runner) => {
    for (const name of ["gather", "multline", "align"]) {
        assert.notDeepEqual(ams.render(runner, "$\\begin{" + name + "}a\\end{" + name + "}$").warnings, [], name);
    }
    const nested = ams.render(runner, "\\begin{equation*}\\begin{align*}a&=b\\end{align*}\\end{equation*}");
    assert.ok(nested.warnings.some((warning) => warning.includes("Erroneous nesting")));
    assert.equal(nested.text, "a=b");
});

suite.test(["split", "centertags", "tbtags"], "splits one equation with one number", (runner) => {
    const body = "\\begin{equation}\\begin{split}a&=b\\\\&=c\\\\&=d\\end{split}\\end{equation}";
    const centered = ams.clean(runner, body);
    const equals = ams.all(centered, "=");
    Expect.near(equals[0].x, equals[2].x, "aligned", 0.3);
    Expect.near(ams.find(centered, "(").y, equals[1].y, "centertags", 1);
    Expect.near(ams.find(ams.clean(runner, body, "", "tbtags"), "(").y,
        ams.all(ams.clean(runner, body, "", "tbtags"), "=")[2].y, "tbtags on the last line", 1);
    const top = ams.clean(runner, body, "", "tbtags,leqno");
    Expect.near(ams.find(top, "(").y, ams.all(top, "=")[0].y, "tbtags on the first line", 1);
});

suite.test("split", "works inside align and gather", (runner) => {
    for (const [name, lead] of [["align", ""], ["gather", ""]]) {
        const result = ams.clean(runner, "\\begin{" + name + "}" + lead
            + "\\begin{split}a&=b\\\\&=c\\end{split}\\\\d\\end{" + name + "}");
        assert.equal(result.text.replace(/\(\d\)/g, ""), "a=b=cd", name);
        assert.ok(result.text.includes("(2)") && !result.text.includes("(3)"), name);
    }
});

suite.test(["multline", "multline*", "multlinegap"], "set first left, last right", (runner) => {
    const [left, right] = ams.edges(runner);
    const lines = (preamble) => {
        const result = ams.clean(runner, preamble + "\\begin{multline*}aa\\\\bb\\\\cc\\end{multline*}");
        const b = ams.all(result, "b");
        return [ams.all(result, "a")[0].x - left, (b[0].x + ams.end(b[1])) / 2 - (left + right) / 2,
            right - ams.end(ams.all(result, "c")[1])];
    };
    const normal = lines("");
    Expect.near(normal[0], 10 * PT, "first line", 0.6);
    Expect.near(normal[1], 0, "middle line", 1);
    Expect.near(normal[2], 10 * PT, "last line", 0.6);
    const wide = lines("\\setlength\\multlinegap{30pt}");
    Expect.near(wide[0], 30 * PT, "set multlinegap", 0.6);
    Expect.near(wide[2], 30 * PT, "set multlinegap at the end", 0.6);
});

suite.test(["multline", "multlinetaggap"], "number the last line", (runner) => {
    const [, right] = ams.edges(runner);
    const result = ams.clean(runner, "\\begin{multline}a\\\\b\\end{multline}");
    assert.equal(result.text, "ab(1)");
    Expect.near(ams.end(ams.find(result, ")")), right, "tag at the margin", 0.6);
    Expect.near(ams.find(result, "(").x - ams.end(ams.find(result, "b")), 10 * PT, "multlinetaggap", 0.6);
    const first = ams.clean(runner, "\\begin{multline}a\\\\b\\end{multline}", "", "leqno");
    Expect.near(ams.find(first, "(").y, ams.find(first, "a").y, "left tags number the first line", 0.3);
});

suite.test(["shoveleft", "shoveright"], "push a middle line to a side", (runner) => {
    const [left, right] = ams.edges(runner);
    const result = ams.clean(runner,
        "\\begin{multline*}a\\\\\\shoveleft{b}\\\\\\shoveright{c}\\\\d\\end{multline*}");
    Expect.near(ams.find(result, "b").x - left, 10 * PT, "shoveleft", 0.6);
    Expect.near(right - ams.end(ams.find(result, "c")), 10 * PT, "shoveright", 0.6);
});

suite.test("intertext", "sets text between aligned lines", (runner) => {
    const [left] = ams.edges(runner);
    const result = ams.clean(runner, "\\begin{align*}a&=b\\\\\\intertext{and}c&=d\\end{align*}");
    const word = result.glyphs.filter((glyph) => ["a", "n", "d"].includes(glyph.text));
    Expect.near(word.find((glyph) => glyph.text === "n").x, left + word[1].width, "flush left", 8);
    const equals = ams.all(result, "=");
    Expect.near(equals[0].x, equals[1].x, "columns keep", 0.3);
    ams.fails(runner, "intertext", "\\intertext{x}");
});

suite.test(["\\\\", "math@cr"], "end lines with space or star", (runner) => {
    const distance = (breaker) => {
        const result = ams.clean(runner, "\\begin{gather*}1" + breaker + " 2\\end{gather*}");
        return ams.find(result, "2").y - ams.find(result, "1").y;
    };
    Expect.near(distance("\\\\[20pt]") - distance("\\\\"), 20 * PT, "optional space", 0.6);
    Expect.near(distance("\\\\*"), distance("\\\\"), "star", 0.1);
});

suite.test(["displaybreak", "allowdisplaybreaks"], "are accepted in displays only", (runner) => {
    ams.clean(runner, "\\begin{gather*}1\\displaybreak\\\\2\\displaybreak[0]\\\\3\\end{gather*}",
        "\\allowdisplaybreaks[2]\n");
    ams.fails(runner, "displaybreak", "$a\\displaybreak$");
    ams.fails(runner, "cannot be applied",
        "\\[\\begin{aligned}a\\displaybreak\\end{aligned}\\]");
});

suite.test("raisetag", "moves only a shifted tag", (runner) => {
    const tag = (content, raise) => {
        const result = ams.clean(runner, "\\begin{gather}" + content + raise + "\\end{gather}");
        return [ams.find(result, "(").y, ams.find(result, "x").y];
    };
    const placed = tag("x", "");
    Expect.near(tag("x", "\\raisetag{20pt}")[0], placed[0], "normal tag", 0.3);
    const long = "x" + "+m".repeat(30);
    const shifted = tag(long, "");
    assert.ok(shifted[0] > shifted[1] + 5, "tag shifted below");
    Expect.near(shifted[0] - tag(long, "\\raisetag{5pt}")[0], 5 * PT, "raised", 0.6);
});
