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

const EXTENSIBLE = [["xleftrightarrow", "\u2194"], ["xRightarrow", "\u21d2"], ["xLeftarrow", "\u21d0"],
    ["xLeftrightarrow", "\u21d4"], ["xhookleftarrow", "\u21a9"], ["xhookrightarrow", "\u21aa"],
    ["xmapsto", "\u21a6"], ["xrightharpoondown", "\u21c1"], ["xrightharpoonup", "\u21c0"],
    ["xleftharpoondown", "\u21bd"], ["xleftharpoonup", "\u21bc"], ["xrightleftharpoons", "\u21cc"],
    ["xleftrightharpoons", "\u21cb"], ["xlongrightarrow", "\u27f6"], ["xlongleftarrow", "\u27f5"],
    ["xLongrightarrow", "\u27f9"], ["xLongleftarrow", "\u27f8"]];

const COLONS = [["dblcolon", ["\u2237", "::"]], ["coloneqq", ["\u2254", ":="]], ["coloneq", ["\u2254", ":="]],
    ["Coloneq", ["\u2a74", "::="]], ["Coloneqq", ["\u2a74", "::="]], ["eqcolon", ["\u2255", "=:"]],
    ["eqqcolon", ["\u2255", "=:"]], ["Eqcolon", ["=::", "=\u2237"]], ["Eqqcolon", ["=::", "=\u2237"]],
    ["colonapprox", [":\u2248"]], ["Colonapprox", ["::\u2248", "\u2237\u2248"]], ["colonsim", [":\u223c"]],
    ["Colonsim", ["::\u223c", "\u2237\u223c"]], ["approxcolon", ["\u2248:"]],
    ["Approxcolon", ["\u2248::", "\u2248\u2237"]], ["simcolon", ["\u223c:"]],
    ["Simcolon", ["\u223c::", "\u223c\u2237"]], ["colondash", [":\u2212", ":-"]],
    ["Colondash", ["::\u2212", "\u2237\u2212"]], ["dashcolon", ["\u2239", "\u2212:"]],
    ["Dashcolon", ["\u2212::", "\u2212\u2237"]]];

const FENCES = [["p", "(", ")"], ["b", "[", "]"], ["B", "{", "}"], ["v", "|", "|"], ["V", "\u2016", "\u2016"]];

class MathTools {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, options = "", preamble = "") {
        const name = (options === "" ? "" : "[" + options + "]") + "{mathtools}";
        return this.tex.formula(runner, body, [name], preamble);
    }

    display(runner, body, options = "", preamble = "") {
        const result = this.render(runner, "\\[" + body + "\\]", options, preamble);
        this.tex.clean(result, body);
        return result;
    }

    text(result) {
        return result.glyphs.map((glyph) => glyph.text).join("");
    }

    find(result, text) {
        const found = result.glyphs.find((glyph) => glyph.text.normalize("NFKC") === text);
        assert.ok(found, "a glyph for " + text + " in " + result.text);
        return found;
    }

    all(result, text) {
        return result.glyphs.filter((glyph) => glyph.text.normalize("NFKC") === text);
    }

    rules(result) {
        return result.page.fills().length + result.page.strokes().length;
    }
}

const suite = new SpecSuite("tex-mathtools");
const tools = new MathTools();

suite.test("mathtools", "passes its other options to amsmath", (runner) => {
    const result = tools.render(runner, "\\begin{equation}x\\end{equation}", "leqno");
    tools.tex.clean(result, "leqno");
    assert.ok(tools.find(result, "(").x < tools.find(result, "x").x);
});

suite.test(["disallowspaces", "allowspaces"], "decide whether a spaced bracket is an argument", (runner) => {
    const body = "\\begin{gathered} [t]=1 \\end{gathered}";
    assert.equal(tools.display(runner, body).text, "[t]=1");
    assert.equal(tools.display(runner, body, "allowspaces").text, "=1");
});

suite.test(["mathllap", "mathrlap", "mathclap", "clap"], "set material in a box of no width", (runner) => {
    const base = tools.display(runner, "1 2");
    const distance = tools.find(base, "2").x - tools.find(base, "1").x;
    for (const name of ["mathllap", "mathrlap", "mathclap"]) {
        for (const style of ["", "[\\scriptstyle]"]) {
            const result = tools.display(runner, "1\\" + name + style + "{x}2");
            const one = tools.find(result, "1");
            const x = tools.find(result, "x");
            const two = tools.find(result, "2");
            Expect.near(two.x - one.x, distance, name + style + " takes no room", 0.3);
            const origin = one.x + one.width;
            const start = { mathllap: origin - x.width, mathrlap: origin, mathclap: origin - x.width / 2 };
            Expect.near(x.x, start[name], name + style + " position", 0.8);
            assert.equal(x.size < one.size, style !== "", name + " style");
        }
    }
    const clap = tools.display(runner, "1\\clap{x}2");
    Expect.near(tools.find(clap, "2").x - tools.find(clap, "1").x, distance, "clap", 0.3);
});

suite.test(["mathmbox", "mathmakebox"], "box material with a given width", (runner) => {
    const narrow = tools.display(runner, "1\\mathmbox{x}2");
    assert.equal(narrow.text.normalize("NFKC"), "1x2");
    for (const [position, at] of [["l", 0], ["c", 0.5], ["r", 1]]) {
        const result = tools.display(runner, "1\\mathmakebox[60pt][" + position + "]{x}2");
        const one = tools.find(result, "1");
        const x = tools.find(result, "x");
        const two = tools.find(result, "2");
        const width = 60 * 96 / 72.27;
        Expect.near(two.x - one.x - one.width, width, "width", 0.5);
        Expect.near(x.x - one.x - one.width, (width - x.width) * at, position, 0.8);
    }
});

suite.test("cramped", "raises exponents less", (runner) => {
    const normal = tools.display(runner, "x^2");
    const cramped = tools.display(runner, "\\cramped{x^2}");
    const rise = (result) => tools.find(result, "x").y - tools.find(result, "2").y;
    assert.ok(rise(cramped) < rise(normal));
    const small = tools.display(runner, "\\cramped[\\scriptstyle]{x^2}");
    assert.ok(tools.find(small, "x").size < tools.find(normal, "x").size);
});

suite.test(["crampedllap", "crampedclap", "crampedrlap"], "cramp their lap", (runner) => {
    for (const name of ["crampedllap", "crampedclap", "crampedrlap"]) {
        const result = tools.display(runner, "\\sum_{\\" + name + "{a^2<b}}");
        const plain = tools.display(runner, "\\sum_{a^2<b}");
        const rise = (r) => tools.find(r, "a").y - tools.find(r, "2").y;
        assert.ok(rise(result) <= rise(plain) + 0.01, name);
    }
});

suite.test(["crampedsubstack", "crampedsubarray"], "stack cramped lines", (runner) => {
    const stack = tools.display(runner, "\\sum_{\\crampedsubstack{a^2\\\\b}}");
    assert.ok(tools.find(stack, "a").y < tools.find(stack, "b").y);
    const array = tools.display(runner, "\\sum_{\\begin{crampedsubarray}{l}a\\\\bbb\\end{crampedsubarray}}");
    Expect.near(tools.find(array, "a").x, tools.find(array, "b").x, "left column", 0.3);
});

suite.test("smashoperator", "ignores the width of the limits", (runner) => {
    const distance = (body) => {
        const result = tools.display(runner, body);
        return tools.find(result, "X").x - tools.find(result, "\u2211").x;
    };
    const wide = "\\sum_{iiiiiiii}^{3} X";
    const smashed = distance("\\smashoperator{\\sum_{iiiiiiii}^{3}} X");
    assert.ok(smashed < distance(wide), "both sides");
    assert.ok(distance("\\smashoperator[r]{\\sum\\limits_{iiiiiiii}} X") < distance("\\sum_{iiiiiiii} X"), "right");
    Expect.near(distance("\\smashoperator[lr]{\\sum_{iiiiiiii}^{3}} X"), smashed, "lr", 0.3);
    Expect.near(distance("\\smashoperator[rl]{\\sum_{iiiiiiii}^{3}} X"), smashed, "rl", 0.3);
    const left = tools.display(runner, "1\\smashoperator[l]{\\mathop{T}_{iiiiiiii}} 2");
    const free = tools.display(runner, "1\\mathop{T}_{iiiiiiii} 2");
    const gap = (r) => tools.find(r, "T").x - tools.find(r, "1").x;
    assert.ok(gap(left) < gap(free), "left");
});

suite.test("adjustlimits", "puts two limits on one line", (runner) => {
    const result = tools.display(runner, "\\adjustlimits\\lim_{n} \\sup_{p^2}");
    Expect.near(tools.find(result, "n").y, tools.find(result, "p").y, "limit baselines", 0.3);
    const braced = tools.display(runner, "\\adjustlimits\\lim\\sb{n} \\max\\sb{q}");
    Expect.near(tools.find(braced, "n").y, tools.find(braced, "q").y, "sb", 0.3);
});

suite.test("SwapAboveDisplaySkip", "takes the short skip above the display", (runner) => {
    const gap = (swap) => {
        const result = tools.render(runner, "1\\begin{align*}" + swap + " A&=B\\end{align*}");
        tools.tex.clean(result, "swap");
        return tools.find(result, "A").y - tools.find(result, "1").y;
    };
    assert.ok(gap("\\SwapAboveDisplaySkip") < gap(""));
});

suite.test(["newtagform", "renewtagform", "usetagform"], "set how tags look", (runner) => {
    const equation = "\\begin{equation}E\\end{equation}";
    const square = tools.render(runner, "\\usetagform{br}" + equation, "", "\\newtagform{br}{[}{]}\n");
    tools.tex.clean(square, "new");
    assert.ok(square.text.includes("[1]"), square.text);
    const bold = tools.render(runner, "\\usetagform{br}" + equation, "",
        "\\newtagform{br}[\\textbf]{[}{]}\n");
    tools.tex.clean(bold, "inner format");
    assert.ok(bold.text.includes("[1]"), bold.text);
    const renewed = tools.render(runner, "\\usetagform{br}" + equation, "",
        "\\newtagform{br}{[}{]}\\renewtagform{br}{<}{>}\n");
    assert.ok(!renewed.text.includes("[1]"), renewed.text);
    const back = tools.render(runner, "\\usetagform{br}\\usetagform{default}" + equation, "",
        "\\newtagform{br}{[}{]}\n");
    assert.ok(back.text.includes("(1)"), back.text);
});

suite.test(["showonlyrefs", "showmanualtags", "eqref", "refeq", "noeqref"], "number referenced equations",
    (runner) => {
        const source = "\\mathtoolsset{showonlyrefs,showmanualtags}"
            + "\\begin{gather}a\\label{a}\\\\ b\\label{b}\\\\ c\\tag{**}\\end{gather}";
        const referenced = tools.render(runner, source + "See \\eqref{a}.");
        assert.ok(referenced.text.includes("(1)"), referenced.text);
        assert.ok(!referenced.text.includes("(2)"), referenced.text);
        assert.ok(referenced.text.includes("**"), "manual tag shown: " + referenced.text);
        const refeq = tools.render(runner, source + "See \\refeq{b}.");
        assert.ok(refeq.text.includes("(1)"), refeq.text);
        const listed = tools.render(runner, source + "\\noeqref{a,b}");
        assert.ok(listed.text.includes("(1)") && listed.text.includes("(2)"), listed.text);
        const hidden = tools.render(runner, "\\mathtoolsset{showonlyrefs,showmanualtags=false}"
            + "\\begin{equation}c\\tag{**}\\end{equation}");
        assert.ok(!hidden.text.includes("**"), hidden.text);
    });

suite.test("xleftrightarrow", "stretches the arrows under their labels", (runner) => {
    for (const [name, arrow] of EXTENSIBLE) {
        const short = tools.display(runner, "A\\" + name + "[b]{a} B");
        const glyphs = tools.text(short);
        assert.ok(tools.find(short, "a").y < tools.find(short, "b").y, name + " labels");
        const gap = (result) => tools.find(result, "B").x - tools.find(result, "A").x;
        const long = tools.display(runner, "A\\" + name + "{mmmmmmmmmm} B");
        assert.ok(gap(long) > gap(short) + 20, name + " grows: " + glyphs);
        const bare = tools.display(runner, "A\\" + name + "{} B");
        assert.ok(bare.glyphs.length >= 3 || tools.rules(bare) > 0, name + " has " + arrow + " or its pieces");
    }
});

suite.test(["underbracket", "overbracket"], "draw a bracket with rules", (runner) => {
    const under = tools.display(runner, "\\underbracket{abc}_{n}");
    assert.ok(tools.rules(under) >= 1, "rules");
    assert.ok(tools.find(under, "n").y > tools.find(under, "a").y + 5);
    const over = tools.display(runner, "\\overbracket{abc}^{n}");
    assert.ok(tools.find(over, "n").y < tools.find(over, "a").y - 5);
    const height = (options) => {
        const result = tools.display(runner, "\\underbracket" + options + "{abc}_{n}");
        return tools.find(result, "n").y - tools.find(result, "a").y;
    };
    assert.ok(height("[1pt][12pt]") > height("[1pt]") + 8, "bracket height");
    assert.ok(height("[5pt]") > height("[1pt]") + 2, "rule thickness");
});

suite.test(["underbrace", "overbrace", "LaTeXunderbrace", "LaTeXoverbrace"], "take labels", (runner) => {
    for (const name of ["underbrace", "LaTeXunderbrace"]) {
        const result = tools.display(runner, "\\" + name + "{abc}_{n}");
        assert.ok(tools.find(result, "n").y > tools.find(result, "a").y + 5, name);
    }
    for (const name of ["overbrace", "LaTeXoverbrace"]) {
        const result = tools.display(runner, "\\" + name + "{abc}^{n}");
        assert.ok(tools.find(result, "n").y < tools.find(result, "a").y - 5, name);
    }
});

suite.test(["matrix*", "pmatrix*", "bmatrix*", "Bmatrix*", "vmatrix*", "Vmatrix*"], "align columns as told",
    (runner) => {
        const rows = "-1&3\\\\2&-4";
        for (const [letter, open, close] of [["", "", ""], ...FENCES]) {
            const name = letter + "matrix*";
            const result = tools.display(runner, "\\begin{" + name + "}[r]" + rows + "\\end{" + name + "}");
            const three = tools.find(result, "3");
            const four = tools.find(result, "4");
            Expect.near(three.x + three.width, four.x + four.width, name + " right aligned", 0.3);
            if (open !== "") {
                assert.equal(result.glyphs[0].text, open, name);
                assert.equal(result.glyphs.at(-1).text, close, name);
            }
        }
        const left = tools.display(runner, "\\begin{matrix*}[l]-1\\\\2\\end{matrix*}");
        Expect.near(left.glyphs[0].x, tools.find(left, "2").x, "left aligned", 0.3);
        const centered = tools.display(runner, "\\begin{matrix*}111\\\\2\\end{matrix*}");
        const ones = tools.all(centered, "1");
        const two = tools.find(centered, "2");
        Expect.near(two.x + two.width / 2, (ones[0].x + ones[2].x + ones[2].width) / 2, "centered default", 0.3);
    });

suite.test(["smallmatrix*", "psmallmatrix", "bsmallmatrix", "Bsmallmatrix", "vsmallmatrix", "Vsmallmatrix"],
    "set small fenced matrices", (runner) => {
        for (const [letter, open, close] of FENCES) {
            const name = letter + "smallmatrix";
            const result = tools.display(runner, "\\begin{" + name + "}1&2\\\\3&4\\end{" + name + "}");
            assert.equal(result.glyphs[0].text, open, name);
            assert.equal(result.glyphs.at(-1).text, close, name);
            assert.ok(tools.find(result, "1").size < 13, name + " is small");
            const starred = tools.display(runner,
                "\\begin{" + name + "*}[r]-1&3\\\\2&-4\\end{" + name + "*}");
            const three = tools.find(starred, "3");
            const four = tools.find(starred, "4");
            Expect.near(three.x + three.width, four.x + four.width, name + "* right aligned", 0.3);
        }
        const plain = tools.display(runner, "\\begin{smallmatrix*}[l]-1\\\\2\\end{smallmatrix*}");
        Expect.near(plain.glyphs[0].x, tools.find(plain, "2").x, "left", 0.3);
    });

suite.test(["smallmatrix-align", "smallmatrix-inner-space"], "set the defaults of the small matrices",
    (runner) => {
        const aligned = tools.display(runner,
            "\\mathtoolsset{smallmatrix-align=r}\\begin{psmallmatrix*}-1\\\\2\\end{psmallmatrix*}");
        const one = tools.find(aligned, "1");
        const two = tools.find(aligned, "2");
        Expect.near(one.x + one.width, two.x + two.width, "right", 0.3);
        const inner = (setting) => {
            const result = tools.display(runner, setting + "\\begin{psmallmatrix}1\\end{psmallmatrix}");
            return tools.find(result, "1").x - result.glyphs[0].x;
        };
        assert.ok(inner("\\mathtoolsset{smallmatrix-inner-space=\\quad}") > inner("") + 5);
    });

suite.test("multlined", "sets the first line left and the last right", (runner) => {
    for (const argument of ["[t]", "[b]", "[c]", ""]) {
        const result = tools.display(runner, "A=\\begin{multlined}" + argument + "[200pt] 1\\\\2\\end{multlined}B");
        const one = tools.find(result, "1");
        const two = tools.find(result, "2");
        const equals = tools.find(result, "=");
        assert.ok(one.x < two.x, argument + " first left of last");
        assert.ok(tools.find(result, "B").x - equals.x > 200, argument + " width");
        const b = tools.find(result, "B");
        const line = { "[t]": one.y, "[b]": two.y, "[c]": (one.y + two.y) / 2, "": (one.y + two.y) / 2 };
        Expect.near(b.y, line[argument], argument + " position", 3);
    }
    const swapped = tools.display(runner, "\\begin{multlined}[200pt][t] 1\\\\2\\end{multlined}B");
    Expect.near(tools.find(swapped, "B").y, tools.find(swapped, "1").y, "arguments in either order", 3);
    for (const key of ["multlined-pos=t", "multlined-width=300pt", "firstline-afterskip=30pt",
        "lastline-preskip=30pt"]) {
        tools.display(runner, "\\mathtoolsset{" + key + "}\\begin{multlined}1\\\\2\\end{multlined}B");
    }
});

suite.test(["shoveleft", "shoveright"], "move a middle line to a side", (runner) => {
    const result = tools.display(runner, "\\begin{multlined}[200pt]1111\\\\ \\shoveleft{2}\\\\"
        + "\\shoveright{3}\\\\ \\shoveleft[20pt]{4}\\\\ \\shoveright[20pt]{5}\\\\ 6\\end{multlined}");
    const x = (digit) => tools.find(result, digit).x;
    assert.ok(x("2") < x("4") && x("4") < x("5") && x("5") < x("3"));
    Expect.near(x("4") - x("2"), 20 * 96 / 72.27, "shoveleft distance", 0.8);
});

suite.test(["dcases", "dcases*", "rcases", "rcases*", "drcases", "drcases*", "cases*"], "set cases",
    (runner) => {
        for (const name of ["dcases", "dcases*", "rcases", "rcases*", "drcases", "drcases*", "cases*"]) {
            const second = name.endsWith("*") ? "if $x$" : "x";
            const result = tools.display(runner, "\\begin{" + name + "}\\int&" + second + "\\\\2&"
                + second + "\\end{" + name + "}");
            const two = tools.find(result, "2");
            const brace = name.includes("rcases") ? tools.find(result, "}") : tools.find(result, "{");
            assert.equal(brace.x > two.x, name.includes("rcases"), name + " brace side");
            if (name.endsWith("*")) {
                assert.ok(tools.find(result, "i").text === "i", name + " text column is upright");
            }
        }
        const inline = tools.display(runner, "\\begin{cases}\\frac{1}{2}\\end{cases}");
        const shown = tools.display(runner, "\\begin{dcases}\\frac{1}{2}\\end{dcases}");
        assert.ok(tools.find(shown, "1").size > tools.find(inline, "1").size, "display style rows");
    });

suite.test("MoveEqLeft", "moves the first line left of the alignment", (runner) => {
    const shift = (command) => {
        const result = tools.display(runner, "\\begin{aligned}" + command + " 11111111\\\\&=2\\end{aligned}");
        return { move: tools.find(result, "=").x - tools.find(result, "1").x, em: tools.find(result, "1").size };
    };
    const usual = shift("\\MoveEqLeft");
    Expect.near(usual.move, 2 * usual.em, "two ems", 1);
    Expect.near(shift("\\MoveEqLeft[3]").move, 3 * usual.em, "three ems", 1);
    Expect.near(shift("\\MoveEqLeft{}").move, 2 * usual.em, "empty braces", 1);
});

suite.test(["Aboxed", "MakeAboxedCommand"], "box across the alignment point", (runner) => {
    const boxed = tools.display(runner, "\\begin{aligned}\\Aboxed{f&=1}\\\\g&=2\\end{aligned}");
    assert.ok(tools.rules(boxed) >= 1, "a frame");
    Expect.near(tools.all(boxed, "=")[0].x, tools.all(boxed, "=")[1].x, "alignment kept", 0.3);
    const two = tools.display(runner, "\\begin{aligned}\\Aboxed{f&=1}&\\Aboxed{g}\\end{aligned}");
    assert.ok(tools.rules(two) >= 2);
    const own = tools.display(runner, "\\begin{aligned}\\Mine{f&=1}\\end{aligned}", "",
        "\\MakeAboxedCommand\\Mine\\underline\n");
    assert.ok(tools.rules(own) >= 1);
});

suite.test(["ArrowBetweenLines", "ArrowBetweenLines*"], "put an arrow between two lines", (runner) => {
    const left = tools.display(runner,
        "\\begin{alignedat}{2}&&a&=1\\\\\\ArrowBetweenLines &&b&=2\\end{alignedat}");
    const arrow = tools.find(left, "\u21d5");
    assert.ok(arrow.x < tools.find(left, "a").x);
    assert.ok(arrow.y > tools.find(left, "a").y && arrow.y < tools.find(left, "b").y);
    const right = tools.display(runner,
        "\\begin{alignedat}{2}a&=1&&\\\\\\ArrowBetweenLines*[\\Downarrow] b&=2&&\\end{alignedat}");
    assert.ok(tools.find(right, "\u21d3").x > tools.find(right, "1").x);
});

suite.test(["vdotswithin", "shortvdotswithin", "MTFlushSpaceAbove", "MTFlushSpaceBelow"],
    "center vertical dots under a symbol", (runner) => {
        const body = (middle) => "\\begin{aligned}a&=b\\\\" + middle + "&=d\\end{aligned}";
        const long = tools.display(runner, body("&\\vdotswithin{=}\\\\"));
        const dots = long.glyphs.find((glyph) => ["\u22ee", "."].includes(glyph.text));
        const equals = tools.all(long, "=")[0];
        Expect.near(dots.x + dots.width / 2, equals.x + equals.width / 2, "centered in the relation", 1);
        const height = (result) => tools.find(result, "d").y - tools.find(result, "a").y;
        const short = tools.display(runner, body("\\shortvdotswithin{=}"));
        assert.ok(height(short) < height(long), "less space");
        const flush = tools.display(runner, body("\\MTFlushSpaceAbove&\\vdotswithin{=}\\MTFlushSpaceBelow"));
        Expect.near(height(flush), height(short), "same as the short form", 0.5);
        tools.display(runner, body("\\shortvdotswithin*{=}"));
        for (const key of ["shortvdotsadjustabove", "shortvdotsadjustbelow"]) {
            const wider = tools.display(runner,
                "\\mathtoolsset{" + key + "=0pt}" + body("\\shortvdotswithin{=}"));
            assert.ok(Math.abs(height(wider) - height(short)) > 1, key);
        }
    });

suite.test(["intertext", "shortintertext"], "interrupt an alignment with text", (runner) => {
    const height = (command, setting = "") => {
        const result = tools.render(runner, setting + "\\begin{align*}a&=b " + command
            + "{T} ccc&=d\\end{align*}");
        tools.tex.clean(result, command);
        const equals = tools.all(result, "=");
        Expect.near(equals[0].x, equals[1].x, command + " alignment kept", 0.3);
        assert.ok(tools.find(result, "T").y > tools.find(result, "a").y);
        return equals[1].y - equals[0].y;
    };
    assert.ok(height("\\shortintertext") < height("\\intertext"));
    for (const key of ["original-intertext", "original-shortintertext"]) {
        height("\\intertext", "\\mathtoolsset{" + key + "}");
    }
    for (const kind of ["intertext", "shortintertext"]) {
        for (const side of ["above", "below"]) {
            const key = side + "-" + kind + "-sep=20pt";
            assert.ok(height("\\" + kind, "\\mathtoolsset{" + key + "}") > height("\\" + kind) + 10, key);
        }
    }
});

suite.test("DeclarePairedDelimiter", "defines a fenced command with sizes", (runner) => {
    const preamble = "\\DeclarePairedDelimiter\\abs{\\lvert}{\\rvert}\n";
    const plain = tools.display(runner, "\\abs{x}", "", preamble);
    assert.equal(plain.text.normalize("NFKC"), "|x|");
    const span = (body) => {
        const result = tools.display(runner, body, "", preamble);
        return tools.find(result, "x").x - result.glyphs[0].x;
    };
    const tall = "\\frac{x}{\\frac{a}{\\frac{b}{c}}}";
    assert.ok(span("\\abs*{" + tall + "}") >= span("\\abs{" + tall + "}"), "starred grows");
    assert.ok(span("\\abs[\\Bigg]{x}") >= span("\\abs{x}"), "sized");
    const dot = tools.display(runner, "\\at{x}", "", "\\DeclarePairedDelimiter\\at{.}{\\rvert}\n");
    assert.equal(dot.text.normalize("NFKC"), "x|");
});

suite.test(["DeclarePairedDelimiterX", "DeclarePairedDelimiterXPP", "delimsize"], "define with a body",
    (runner) => {
        const inner = tools.display(runner, "\\ip{a}{b}", "",
            "\\DeclarePairedDelimiterX\\ip[2]{\\langle}{\\rangle}{#1,#2}\n");
        assert.equal(inner.text.normalize("NFKC"), "\u27e8a,b\u27e9");
        const braket = tools.display(runner, "\\bk[\\Big]{a}{b}", "",
            "\\DeclarePairedDelimiterX\\bk[2]{\\langle}{\\rangle}{#1\\,\\delimsize\\vert\\,#2}\n");
        assert.equal(braket.text.normalize("NFKC"), "\u27e8a|b\u27e9");
        const norm = tools.display(runner, "\\ln{a}", "",
            "\\DeclarePairedDelimiterXPP\\ln[1]{}\\lVert\\rVert{_2}{#1}\n");
        assert.equal(norm.text.normalize("NFKC"), "\u2016a\u20162");
        const prob = tools.display(runner, "\\Prob{A}", "",
            "\\DeclarePairedDelimiterXPP\\Prob[1]{P}(){}{#1}\n");
        assert.equal(prob.text.normalize("NFKC"), "P(A)");
    });

suite.test("reDeclarePairedDelimiterInnerWrapper", "changes how the fences are joined", (runner) => {
    const preamble = "\\DeclarePairedDelimiter\\abs{\\lvert}{\\rvert}\n";
    for (const [name, call] of [["star", "\\abs*{x}"], ["nostarnonscaled", "\\abs{x}"],
        ["nostarscaled", "\\abs[\\big]{x}"]]) {
        const result = tools.display(runner, call, "",
            preamble + "\\reDeclarePairedDelimiterInnerWrapper\\abs{" + name + "}{#3#2#1}\n");
        assert.equal(result.text.normalize("NFKC"), "|x|", name);
        const swapped = tools.display(runner, call, "",
            preamble + "\\reDeclarePairedDelimiterInnerWrapper\\abs{" + name + "}{#2#1#3}\n");
        assert.equal(swapped.text.normalize("NFKC"), "x||", name);
    }
    const old = tools.render(runner, "x", "",
        preamble + "\\reDeclarePairedDelimiterInnerWrapper\\abs{nostar}{#2}\n");
    assert.notDeepEqual(old.warnings, [], "nostar is no longer supported");
});

suite.test(["lparen", "rparen"], "name the parentheses", (runner) => {
    assert.equal(tools.display(runner, "\\lparen x\\rparen").text.normalize("NFKC"), "(x)");
    assert.equal(tools.display(runner, "\\left\\lparen x\\right\\rparen").text.normalize("NFKC"), "(x)");
});

suite.test(["vcentcolon", "centercolon", "ordinarycolon"], "center a colon on the axis", (runner) => {
    const colon = (result) => result.glyphs.find((glyph) => [":", "\u2236", "\u2254"].includes(glyph.text));
    const plain = colon(tools.display(runner, "a:b"));
    const raised = colon(tools.display(runner, "a\\vcentcolon b"));
    assert.ok(raised, "vcentcolon paints a colon");
    const active = colon(tools.display(runner, "\\mathtoolsset{centercolon}a:b"));
    Expect.near(active.y, raised.y, "centercolon", 0.3);
    const ordinary = colon(tools.display(runner, "\\mathtoolsset{centercolon}a\\ordinarycolon b"));
    Expect.near(ordinary.y, plain.y, "ordinarycolon", 0.3);
});

suite.test(["dblcolon", "coloneqq", "eqqcolon", "colonapprox", "colonsim", "colondash", "dashcolon"],
    "combine colons with other signs", (runner) => {
        for (const [name, accepted] of COLONS) {
            const result = tools.display(runner, "\\" + name);
            assert.ok(accepted.includes(tools.text(result)),
                "\\" + name + " gives " + JSON.stringify(tools.text(result)));
        }
    });

suite.test("legacycolonsymbols", "brings back the old colon names", (runner) => {
    for (const [name, accepted] of [["coloneqq", ["\u2254", ":="]], ["coloneq", [":\u2212", ":-"]],
        ["eqcolon", ["\u2239", "\u2212:"]], ["Coloneqq", ["\u2a74", "::="]]]) {
        const result = tools.display(runner, "\\" + name, "legacycolonsymbols");
        assert.ok(accepted.includes(tools.text(result)), name + " gives " + JSON.stringify(tools.text(result)));
    }
});

suite.test(["nuparrow", "ndownarrow", "bigtimes"], "add missing symbols", (runner) => {
    for (const name of ["nuparrow", "ndownarrow"]) {
        const result = tools.tex.formula(runner, "$a\\" + name + " b$", ["{amssymb}", "{mathtools}"]);
        tools.tex.clean(result, name);
        assert.ok(result.glyphs.length >= 3, name);
    }
    const times = tools.display(runner, "\\bigtimes_{k}^{7}");
    assert.ok(["\u2a09", "\u00d7"].includes(times.glyphs.find((g) => !["k", "7"].includes(g.text.normalize("NFKC")))
        .text));
    assert.ok(tools.find(times, "7").y < tools.find(times, "k").y);
});

suite.test("mathic", "keeps italic correction in text", (runner) => {
    const result = tools.render(runner, "\\itshape\\mathtoolsset{mathic}a \\(V\\) b");
    tools.tex.clean(result, "mathic");
    assert.equal(result.text.normalize("NFKC"), "aVb");
});

suite.test("prescript", "puts scripts on the left", (runner) => {
    const result = tools.display(runner, "\\prescript{4}{2}{C}");
    const c = tools.find(result, "C");
    const sup = tools.find(result, "4");
    const sub = tools.find(result, "2");
    assert.ok(sup.x < c.x && sub.x < c.x);
    assert.ok(sup.y < sub.y);
    Expect.near(sup.x + sup.width, sub.x + sub.width, "aligned to the argument", 0.5);
    assert.equal(tools.display(runner, "\\prescript{4}{}{C}").text.normalize("NFKC"), "4C");
    assert.equal(tools.display(runner, "\\prescript{}{2}{C}").text.normalize("NFKC"), "2C");
});

suite.test(["prescript-sup-format", "prescript-sub-format", "prescript-arg-format"], "format the parts",
    (runner) => {
        const result = tools.display(runner, "\\mathtoolsset{prescript-sup-format=\\mathit,"
            + "prescript-sub-format=\\mathbf,prescript-arg-format=\\mathrm}\\prescript{A}{Z}{X}");
        assert.equal(result.glyphs.map((glyph) => glyph.text).join(""),
            "\ud835\udc34\ud835\udc19X");
    });

suite.test("DeclareMathSizes", "sets the sizes of formulas", (runner) => {
    const result = tools.render(runner, "$x^{2^{3}}$", "", "\\DeclareMathSizes{10}{10}{5pt}{4dd}\n");
    tools.tex.clean(result, "sizes");
    const [x, two, three] = ["x", "2", "3"].map((text) => tools.find(result, text));
    Expect.near(two.size / x.size, 0.5, "script size", 0.02);
    Expect.near(three.size / x.size, 0.428, "script script size", 0.02);
});

suite.test("spreadlines", "sets the space between the lines", (runner) => {
    const height = (open, close) => {
        const result = tools.render(runner, open + "\\begin{gather*}a\\\\b\\end{gather*}" + close);
        tools.tex.clean(result, "spreadlines");
        return tools.find(result, "b").y - tools.find(result, "a").y;
    };
    Expect.near(height("\\begin{spreadlines}{23pt}", "\\end{spreadlines}") - height("", ""),
        20 * 96 / 72.27, "jot grows from 3pt to 23pt", 0.8);
});

suite.test(["lgathered", "rgathered"], "flush their lines", (runner) => {
    for (const position of ["", "[t]", "[b]"]) {
        const left = tools.display(runner, "\\begin{lgathered}" + position + "1\\\\222\\end{lgathered}");
        Expect.near(tools.find(left, "1").x, tools.find(left, "2").x, "left", 0.3);
        const right = tools.display(runner, "\\begin{rgathered}" + position + "1\\\\222\\end{rgathered}");
        const one = tools.find(right, "1");
        const last = tools.all(right, "2").at(-1);
        Expect.near(one.x + one.width, last.x + last.width, "right", 0.3);
    }
});

suite.test(["newgathered", "renewgathered"], "define gathered environments", (runner) => {
    const preamble = "\\newgathered{starred}{*\\hfil}{\\hfil}{}\n";
    const result = tools.display(runner, "\\begin{starred}1\\\\2\\end{starred}", "", preamble);
    assert.equal(tools.all(result, "\u2217").length + tools.all(result, "*").length, 2);
    const renewed = tools.display(runner, "\\begin{starred}1\\end{starred}", "",
        preamble + "\\renewgathered{starred}{+\\hfil}{\\hfil}{}\n");
    assert.equal(renewed.text, "+1");
});

suite.test(["splitfrac", "splitdfrac"], "split a part of a fraction in two lines", (runner) => {
    for (const name of ["splitfrac", "splitdfrac"]) {
        const result = tools.display(runner, "\\frac{\\" + name + "{aaaa}{+b}}{z}");
        const a = tools.find(result, "a");
        const b = tools.find(result, "b");
        assert.ok(a.y < b.y && b.y < tools.find(result, "z").y, name);
        assert.ok(a.x < b.x, name + " first left, continuation right");
    }
    const text = tools.display(runner, "\\frac{\\splitfrac{\\sum_{k}}{1}}{z}");
    assert.ok(tools.find(text, "k").x > tools.find(text, "\u2211").x, "splitfrac is text style");
    const shown = tools.display(runner, "\\frac{\\splitdfrac{\\sum_{k}}{1}}{z}");
    Expect.near(tools.find(shown, "k").x, tools.find(shown, "\u2211").x, "splitdfrac keeps display", 6);
});

suite.test("xmathstrut", "grows the math strut", (runner) => {
    const height = (strut) => {
        const result = tools.display(runner, "\\begin{matrix}1\\\\ " + strut + " 2\\\\3\\end{matrix}");
        const [one, two, three] = ["1", "2", "3"].map((text) => tools.find(result, text).y);
        return { above: two - one, below: three - two };
    };
    const normal = height("\\mathstrut");
    Expect.near(height("\\xmathstrut{0}").above, normal.above, "zero is mathstrut", 0.2);
    const grown = height("\\xmathstrut{0.5}");
    assert.ok(grown.above > normal.above + 2 && grown.below > normal.below + 2, "both sides");
    const deep = height("\\xmathstrut[0.5]{0}");
    Expect.near(deep.above, normal.above, "only the depth", 0.2);
    assert.ok(deep.below > normal.below + 2);
});
