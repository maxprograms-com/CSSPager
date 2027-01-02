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

const suite = new SpecSuite("tex-xcolor");
const tex = new TexRender();

class ColorCases {
    math(runner, body, options = "", preamble = "") {
        const name = (options === "" ? "" : "[" + options + "]") + "{xcolor}";
        return tex.formula(runner, "$" + body + "$", [name], preamble);
    }

    components(actual, space, expected, message) {
        assert.equal(actual.space, space, message + " color space");
        assert.equal(actual.components.length, expected.length, message + " components");
        for (const [at, value] of expected.entries()) {
            Expect.near(actual.components[at], value, message + " component " + at, 0.005);
        }
    }

    paints(runner, color, space, expected, preamble = "", options = "") {
        const result = this.math(runner, "\\color" + color + " x", options, preamble);
        tex.clean(result, color);
        this.components(result.glyphs[0].color, space, expected, color);
    }

    rgb(runner, expression, expected, preamble = "") {
        this.paints(runner, "{" + expression + "}", "DeviceRGB", expected, preamble);
    }

    hex(runner, body, expected, preamble = "") {
        const result = this.math(runner, body, "", preamble);
        tex.clean(result, body);
        assert.equal(result.text, expected, body);
    }
}

const cases = new ColorCases();

suite.test("xcolor", "has the colors of the rgb minded set", (runner) => {
    const colors = [["red", [1, 0, 0]], ["green", [0, 1, 0]], ["blue", [0, 0, 1]], ["brown", [0.75, 0.5, 0.25]],
        ["lime", [0.75, 1, 0]], ["orange", [1, 0.5, 0]], ["pink", [1, 0.75, 0.75]], ["purple", [0.75, 0, 0.25]],
        ["teal", [0, 0.5, 0.5]], ["violet", [0.5, 0, 0.5]]];
    for (const [name, expected] of colors) {
        cases.rgb(runner, name, expected);
    }
});

suite.test("xcolor", "keeps cmyk and gray colors in their own models", (runner) => {
    const cmyk = [["cyan", [1, 0, 0, 0]], ["magenta", [0, 1, 0, 0]], ["yellow", [0, 0, 1, 0]],
        ["olive", [0, 0, 1, 0.5]]];
    for (const [name, expected] of cmyk) {
        cases.paints(runner, "{" + name + "}", "DeviceCMYK", expected);
    }
    const gray = [["black", 0], ["darkgray", 0.25], ["gray", 0.5], ["lightgray", 0.75], ["white", 1]];
    for (const [name, level] of gray) {
        cases.paints(runner, "{" + name + "}", "DeviceGray", [level]);
    }
});

suite.test("color expression", "mixes colors from left to right", (runner) => {
    cases.rgb(runner, "red!75", [1, 0.25, 0.25]);
    cases.rgb(runner, "red!50!green!20!blue", [0.1, 0.1, 0.8]);
    cases.rgb(runner, "red!100!blue", [1, 0, 0]);
    cases.rgb(runner, "red!0!blue", [0, 0, 1]);
    cases.paints(runner, "{gray!25}", "DeviceGray", [0.875]);
});

suite.test("color expression", "takes the complement for an odd number of minus signs", (runner) => {
    cases.rgb(runner, "-red", [0, 1, 1]);
    cases.rgb(runner, "--red", [1, 0, 0]);
    cases.rgb(runner, "-green!40!yellow", [0.4, 0, 1]);
    cases.paints(runner, "{-cyan}", "DeviceCMYK", [0, 1, 1, 0]);
    cases.paints(runner, "{-gray!25}", "DeviceGray", [0.125]);
});

suite.test("color expression", "mixes in the model of the first color unless that is gray", (runner) => {
    cases.paints(runner, "{cyan!50!red}", "DeviceCMYK", [0.5, 0.5, 0.5, 0]);
    cases.rgb(runner, "red!50!cyan", [0.5, 0.5, 0.5]);
    cases.rgb(runner, "gray!50!red", [0.75, 0.25, 0.25]);
    cases.rgb(runner, "black!50!red", [0.5, 0, 0]);
});

suite.test("extended color expression", "adds weighted colors", (runner) => {
    cases.rgb(runner, "rgb:red,4;green,2;yellow,1", [5 / 7, 3 / 7, 0]);
    cases.rgb(runner, "rgb:red,4;green,2;yellow,-1", [0.6, 0.2, 0]);
    cases.rgb(runner, "rgb,9:red,4;green,2;yellow,1", [5 / 9, 3 / 9, 0]);
    cases.rgb(runner, "rgb:yellow,1", [1, 1, 0]);
});

suite.test("color models", "read a specification in each model", (runner) => {
    cases.paints(runner, "[rgb]{.1,.2,.3}", "DeviceRGB", [0.1, 0.2, 0.3]);
    cases.paints(runner, "[rgb]{1 .5 0}", "DeviceRGB", [1, 0.5, 0]);
    cases.paints(runner, "[cmy]{0.7,0.5,0.3}", "DeviceCMYK", [0.7, 0.5, 0.3, 0]);
    cases.paints(runner, "[cmyk]{0,0,.5,.5}", "DeviceCMYK", [0, 0, 0.5, 0.5]);
    cases.paints(runner, "[gray]{0.56789}", "DeviceGray", [0.56789]);
    cases.paints(runner, "[HTML]{AFFE90}", "DeviceRGB", [175 / 255, 254 / 255, 144 / 255]);
    cases.paints(runner, "[HTML]{affe90}", "DeviceRGB", [175 / 255, 254 / 255, 144 / 255]);
    cases.paints(runner, "[RGB]{255,127,0}", "DeviceRGB", [1, 127 / 255, 0]);
    cases.paints(runner, "[HSB]{120,240,240}", "DeviceRGB", [0, 1, 1]);
    cases.paints(runner, "[Gray]{3}", "DeviceGray", [0.2]);
    cases.paints(runner, "[hsb]{0.33333,1,1}", "DeviceRGB", [0, 1, 0]);
    cases.paints(runner, "[Hsb]{120,1,1}", "DeviceRGB", [0, 1, 0]);
    cases.paints(runner, "[wave]{485}", "DeviceRGB", [0, 0.9, 1]);
    cases.paints(runner, "[wave]{580}", "DeviceRGB", [1, 1, 0]);
    cases.paints(runner, "[rgb:gray]{0.3}", "DeviceRGB", [0.3, 0.3, 0.3]);
});

suite.test("color models", "take their integer ranges from the range commands", (runner) => {
    cases.paints(runner, "[RGB]{15,0,3}", "DeviceRGB", [1, 0, 0.2], "\\def\\rangeRGB{15}\n");
});

suite.test("definecolor", "names a color", (runner) => {
    cases.rgb(runner, "mine", [0.2, 0.4, 0.6], "\\definecolor{mine}{rgb}{.2,.4,.6}\n");
    cases.rgb(runner, "mine", [1, 0, 0], "\\definecolor{mine}{rgb/cmyk}{1,0,0/0,1,1,0}\n");
    cases.paints(runner, "{mine}", "DeviceCMYK", [0, 1, 1, 0], "\\definecolor{mine}{rgb/cmyk}{1,0,0/0,1,1,0}\n",
        "cmyk");
    cases.rgb(runner, "mine", [0.2, 0.4, 0.6], "\\definecolor[named]{other}{rgb}{.2,.4,.6}\n"
        + "\\definecolor{mine}{named}{other}\n");
    cases.rgb(runner, "mine", [0, 1, 0], "\\definecolor{mine}{rgb}{1,0,0}\n\\definecolor{mine}{rgb}{0,1,0}\n");
    cases.rgb(runner, "mine", [1, 0, 0], "\\definecolor{mine}{rgb}{1,0,0}\n\\providecolor{mine}{rgb}{0,1,0}\n");
    cases.rgb(runner, "mine", [0, 1, 0], "\\providecolor{mine}{rgb}{0,1,0}\n");
    cases.rgb(runner, "mine!50", [0.5, 1, 0.5], "\\DefineNamedColor{named}{mine}{rgb}{0,1,0}\n");
});

suite.test("colorlet", "copies the color of an expression", (runner) => {
    cases.rgb(runner, "mine", [1, 0.5, 0.5], "\\colorlet{mine}{red!50}\n");
    cases.paints(runner, "{mine}", "DeviceGray", [0.3], "\\colorlet{mine}[gray]{red}\n");
    cases.rgb(runner, "mine", [1, 0, 0], "\\colorlet{mine}{blue}\\colorlet{mine}{red}\n");
});

suite.test(["definecolorset", "providecolorset"], "define a set of colors", (runner) => {
    const set = "\\definecolorset{rgb}{x}{10}{red,1,0,0;green,0,1,0}\n";
    cases.rgb(runner, "xred10", [1, 0, 0], set);
    cases.rgb(runner, "xgreen10", [0, 1, 0], set);
    cases.rgb(runner, "xred10", [1, 0, 0], set + "\\providecolorset{rgb}{x}{10}{red,0,0,1;blue,0,0,1}\n");
    cases.rgb(runner, "xblue10", [0, 0, 1], set + "\\providecolorset{rgb}{x}{10}{red,0,0,1;blue,0,0,1}\n");
});

suite.test(["preparecolor", "definecolors", "providecolors"], "define colors later", (runner) => {
    const prepared = "\\preparecolor{wait}{rgb}{.2,.4,.6}\n";
    cases.rgb(runner, "wait", [0.2, 0.4, 0.6], prepared + "\\definecolors{wait}\n");
    cases.rgb(runner, "mine", [0.2, 0.4, 0.6], prepared + "\\definecolors{mine=wait}\n");
    cases.rgb(runner, "red", [1, 0, 0], prepared + "\\providecolors{red=wait}\n");
    cases.rgb(runner, "a", [0, 1, 0], "\\preparecolorset{rgb}{}{}{a,0,1,0;b,0,0,1}\n\\definecolors{a}\n");
    assert.notDeepEqual(cases.math(runner, "\\color{wait}x", "", prepared).warnings, [], "not yet defined");
});

suite.test("global colors", "outlive their group only when asked", (runner) => {
    cases.hex(runner, "x", "x", "{\\xglobal\\definecolor{a}{rgb}{1,0,0}}\n");
    cases.rgb(runner, "a", [1, 0, 0], "{\\xglobal\\definecolor{a}{rgb}{1,0,0}}\n");
    cases.rgb(runner, "a", [1, 0, 0], "{\\globalcolorstrue\\definecolor{a}{rgb}{1,0,0}}\n");
    assert.notDeepEqual(cases.math(runner, "{\\definecolor{a}{rgb}{1,0,0}}\\color{a}x").warnings, []);
});

suite.test("svgnames", "loads the colors of SVG", (runner) => {
    const colors = [["AliceBlue", [0.94, 0.972, 1]], ["Gold", [1, 0.844, 0]], ["Green", [0, 0.5, 0]],
        ["Fuchsia", [1, 0, 1]], ["YellowGreen", [0.604, 0.804, 0.196]]];
    for (const [name, expected] of colors) {
        cases.paints(runner, "{" + name + "}", "DeviceRGB", expected, "", "svgnames");
    }
    cases.paints(runner, "{Gold}", "DeviceRGB", [1, 0.844, 0], "\\definecolors{Gold}\n", "svgnames*");
});

suite.test("x11names", "loads the colors of X11", (runner) => {
    const colors = [["AntiqueWhite1", [1, 0.936, 0.86]], ["CadetBlue4", [0.325, 0.525, 0.545]],
        ["Green1", [0, 1, 0]], ["Orchid1", [1, 0.512, 0.98]]];
    for (const [name, expected] of colors) {
        cases.paints(runner, "{" + name + "}", "DeviceRGB", expected, "", "x11names");
    }
});

suite.test("dvipsnames", "loads the colors of dvips and gives way to svgnames", (runner) => {
    cases.paints(runner, "{Fuchsia}", "DeviceCMYK", [0.47, 0.91, 0, 0.08], "", "dvipsnames");
    cases.paints(runner, "{Fuchsia}", "DeviceRGB", [1, 0, 1], "", "dvipsnames,svgnames");
    cases.paints(runner, "{Fuchsia}", "DeviceCMYK", [0.47, 0.91, 0, 0.08], "\\definecolors{Fuchsia}\n",
        "dvipsnames*,svgnames");
});

suite.test("target color model", "converts every color", (runner) => {
    cases.paints(runner, "{red}", "DeviceCMYK", [0, 1, 1, 0], "", "cmyk");
    cases.paints(runner, "{red}", "DeviceCMYK", [0, 1, 1, 0], "", "cmy");
    cases.paints(runner, "{red}", "DeviceGray", [0.3], "", "gray");
    cases.paints(runner, "{green}", "DeviceGray", [0.59], "", "gray");
    cases.paints(runner, "{blue}", "DeviceGray", [0.11], "", "gray");
    cases.paints(runner, "{cyan}", "DeviceRGB", [0, 1, 1], "", "rgb");
    cases.paints(runner, "[cmyk]{.2,.3,.4,.1}", "DeviceGray", [1 - (0.06 + 0.177 + 0.044 + 0.1)], "", "gray");
    cases.paints(runner, "{red}", "DeviceRGB", [1, 0, 0], "", "natural");
});

suite.test("selectcolormodel", "changes the target model inside the document", (runner) => {
    cases.paints(runner, "{red}", "DeviceGray", [0.3], "\\selectcolormodel{gray}\n");
    cases.paints(runner, "{red}", "DeviceRGB", [1, 0, 0], "\\selectcolormodel{natural}\n", "gray");
});

suite.test("adjustUCRBG", "sets undercolor removal and black generation", (runner) => {
    cases.paints(runner, "[rgb]{.2,.4,.6}", "DeviceCMYK", [0.4, 0.2, 0, 0.4], "", "cmyk");
    cases.paints(runner, "[rgb]{.2,.4,.6}", "DeviceCMYK", [0.8, 0.6, 0.4, 0.2], "\\def\\adjustUCRBG{0,0,0,0.5}\n",
        "cmyk");
});

suite.test("monochrome", "paints no color", (runner) => {
    const result = cases.math(runner, "\\color{red}x", "monochrome");
    tex.clean(result, "monochrome");
    Expect.color(result.glyphs[0].color.rgb, "#000000", "monochrome");
});

suite.test(["showerrors", "hideerrors"], "report a color that is not defined", (runner) => {
    for (const options of ["", "showerrors", "hideerrors"]) {
        const result = cases.math(runner, "\\color{nosuch}x", options);
        assert.notDeepEqual(result.warnings, [], options);
        assert.ok(result.warnings.some((warning) => warning.includes("nosuch")), JSON.stringify(result.warnings));
    }
    Expect.color(cases.math(runner, "\\color{nosuch}x", "hideerrors").glyphs[0].color.rgb, "#000000", "black instead");
});

suite.test("color", "lasts until the end of the group", (runner) => {
    const result = cases.math(runner, "a{\\color{red}b}c\\textcolor{blue}{d}e");
    tex.clean(result, "groups");
    const colors = result.glyphs.map((glyph) => glyph.color.rgb);
    for (const [at, expected] of ["#000000", "#ff0000", "#000000", "#0000ff", "#000000"].entries()) {
        Expect.color(colors[at], expected, "letter " + at);
    }
});

suite.test("textcolor", "takes a model and specification", (runner) => {
    const result = cases.math(runner, "\\textcolor[HTML]{AFFE90}{x}");
    tex.clean(result, "textcolor model");
    cases.components(result.glyphs[0].color, "DeviceRGB", [175 / 255, 254 / 255, 144 / 255], "textcolor");
});

suite.test("mathcolor", "colors a part of a formula without changing its spacing", (runner) => {
    const plain = cases.math(runner, "a+b=c");
    const colored = cases.math(runner, "a\\mathcolor{red}{+}b\\mathcolor[rgb]{0,0,1}{=}c");
    tex.clean(colored, "mathcolor");
    for (const [at, glyph] of plain.glyphs.entries()) {
        Expect.near(colored.glyphs[at].x, glyph.x, "position " + at, 0.1);
    }
    Expect.color(colored.glyphs[1].color.rgb, "#ff0000", "plus");
    Expect.color(colored.glyphs[3].color.rgb, "#0000ff", "equals");
    Expect.color(colored.glyphs[4].color.rgb, "#000000", "after");
});

suite.test("color", "also colors rules, radicals and delimiters", (runner) => {
    const result = cases.math(runner, "\\color{red}\\frac{a}{b}+\\sqrt{x}+\\left(\\overline{y}\\right)");
    tex.clean(result, "rules");
    assert.ok(result.glyphs.every((glyph) => glyph.color.rgb[0] === 1 && glyph.color.rgb[1] === 0), "glyphs are red");
    const rules = [...result.page.fills(), ...result.page.strokes()];
    assert.ok(rules.length >= 3, "fraction bar, radical rule and overline");
    for (const rule of rules) {
        Expect.color(rule.color.rgb, "#ff0000", "rule");
    }
});

suite.test("current color", "stands for itself as a dot", (runner) => {
    const inBlue = (expression) => cases.math(runner, "\\color{blue}\\textcolor{" + expression + "}{x}");
    cases.components(inBlue(".").glyphs[0].color, "DeviceRGB", [0, 0, 1], "dot");
    cases.components(inBlue(".!50").glyphs[0].color, "DeviceRGB", [0.5, 0.5, 1], "half");
    cases.components(inBlue("-.").glyphs[0].color, "DeviceRGB", [1, 1, 0], "complement");
    cases.components(inBlue("yellow!50!.").glyphs[0].color, "DeviceCMYK", [0.5, 0.5, 0.5, 0], "mix");
    const saved = cases.math(runner, "{\\color{red}\\colorlet{a}{.}}\\color{a}x", "", "");
    assert.notDeepEqual(saved.warnings, [], "a local definition ends with its group");
    const chained = cases.math(runner, "\\color{blue}\\def\\t{\\color{.!80}x}\\t\\t");
    cases.components(chained.glyphs[1].color, "DeviceRGB", [0.36, 0.36, 1], "twice");
});

suite.test("colorbox", "paints a background behind its text", (runner) => {
    const result = cases.math(runner, "a\\colorbox{yellow}{$x$}b");
    tex.clean(result, "colorbox");
    const [box] = result.page.fills("#ffff00");
    const [, x] = result.glyphs;
    assert.ok(box.visible.x0 < x.x && box.visible.x1 > x.x + x.width, "the box holds the letter");
    Expect.near(box.visible.x1 - box.visible.x0 - x.width, 2 * 3 * 96 / 72.27, "fboxsep on both sides", 0.5);
    Expect.color(x.color.rgb, "#000000", "the text keeps its color");
    const model = cases.math(runner, "\\colorbox[rgb]{0,1,0}{x}");
    assert.equal(model.page.fills("#00ff00").length, 1);
});

suite.test("fcolorbox", "paints a frame and a background, in every argument form", (runner) => {
    const forms = [
        ["{red}{green}", "#ff0000", "#00ff00"],
        ["[rgb]{1,0,0}{0,1,0}", "#ff0000", "#00ff00"],
        ["[rgb]{1,0,0}[HTML]{00FF00}", "#ff0000", "#00ff00"],
        ["{red}[rgb]{0,1,0}", "#ff0000", "#00ff00"]
    ];
    for (const [form, frame, background] of forms) {
        const result = cases.math(runner, "\\fcolorbox" + form + "{x}");
        tex.clean(result, form);
        assert.ok(result.page.fills(background).length >= 1, form + " background");
        assert.ok(result.page.fills(frame).length + result.page.strokes(frame).length >= 1, form + " frame");
        Expect.color(result.glyphs[0].color.rgb, "#000000", form + " text");
    }
});

suite.test("boxframe", "draws a frame of the given size", (runner) => {
    const result = cases.math(runner, "\\color{red}\\boxframe{40pt}{20pt}{10pt}");
    assert.deepEqual(result.warnings, []);
    const painted = [...result.page.fills("#ff0000"), ...result.page.strokes("#ff0000")];
    const left = Math.min(...painted.map((record) => record.visible.x0));
    const right = Math.max(...painted.map((record) => record.visible.x1));
    Expect.near(right - left, 40 * 96 / 72.27, "width", 1);
});

suite.test("blendcolors", "mixes an expression into every color set later", (runner) => {
    cases.rgb(runner, "red", [1, 0.5, 0], "\\blendcolors{!50!yellow}\n");
    cases.rgb(runner, "red", [1, 0.75, 0.5], "\\blendcolors{!50!yellow}\\blendcolors*{!50}\n");
    cases.rgb(runner, "red", [1, 0, 0], "\\blendcolors{!50!yellow}\\blendcolors{}\n");
});

suite.test("maskcolors", "multiplies every color by the mask", (runner) => {
    cases.paints(runner, "{blue}", "DeviceCMYK", [1, 0, 0, 0], "\\maskcolors[cmyk]{cyan}\n");
    cases.paints(runner, "{red}", "DeviceCMYK", [0, 0, 0, 0], "\\maskcolors[cmyk]{cyan}\n");
    cases.paints(runner, "[rgb]{1,1,1}", "DeviceRGB", [1, 0.5, 0], "\\maskcolors[rgb]{orange}\n");
    cases.rgb(runner, "red", [1, 0, 0], "\\maskcolors[cmyk]{cyan}\\maskcolors{}\n");
    cases.rgb(runner, "red", [1, 0, 0], "\\maskcolors[cmyk]{cyan}\\maskcolorsfalse\n");
});

suite.test("definecolorseries", "steps through colors", (runner) => {
    const series = "\\definecolorseries{s}{rgb}{step}[rgb]{.2,.2,.2}{.3,.1,0}\\resetcolorseries{s}\n";
    cases.rgb(runner, "s", [0.2, 0.2, 0.2], series);
    cases.rgb(runner, "s!![2]", [0.8, 0.4, 0.2], series);
    cases.rgb(runner, "s!![3]", [0.1, 0.5, 0.2], series);
    cases.rgb(runner, "s!50!black", [0.1, 0.1, 0.1], series);
    const result = cases.math(runner, "\\color{s!!+}a\\color{s!!++}b\\color{s}c", "", series);
    tex.clean(result, "stepping");
    cases.components(result.glyphs[0].color, "DeviceRGB", [0.2, 0.2, 0.2], "first");
    cases.components(result.glyphs[1].color, "DeviceRGB", [0.5, 0.3, 0.2], "second");
    cases.components(result.glyphs[2].color, "DeviceRGB", [0.1, 0.5, 0.2], "after two steps");
});

suite.test(["definecolorseries", "resetcolorseries"], "divide the gradient or the distance to the last color",
    (runner) => {
        const gradient = "\\definecolorseries{g}{rgb}{grad}[rgb]{.2,.2,.2}{.4,0,0}\\resetcolorseries[2]{g}\n";
        cases.rgb(runner, "g!![1]", [0.4, 0.2, 0.2], gradient);
        const last = "\\definecolorseries{l}{rgb}{last}{red}{blue}\\resetcolorseries[4]{l}\n";
        cases.rgb(runner, "l!![0]", [1, 0, 0], last);
        cases.rgb(runner, "l!![2]", [0.5, 0, 0.5], last);
    });

suite.test("color wheel", "turns the hue", (runner) => {
    cases.rgb(runner, "yellow>wheel,1,2", [0, 0, 1]);
    cases.rgb(runner, "yellow>wheel,2,3", [1, 0, 1]);
    cases.rgb(runner, "yellow>wheel,180", [0, 0, 1]);
    cases.rgb(runner, "red>wheel,1,4>wheel,1,4", [0, 1, 1]);
});

suite.test("convertcolorspec", "converts a specification to another model", (runner) => {
    cases.hex(runner, "\\convertcolorspec{cmyk}{0.81,1,0,0.07}{HTML}\\tmp\\mbox{\\tmp}", "1F00ED");
    cases.hex(runner, "\\convertcolorspec{named}{red}{HTML}\\tmp\\mbox{\\tmp}", "FF0000");
    cases.hex(runner, "\\convertcolorspec{rgb}{1,0,0}{cmy}\\tmp\\mbox{\\tmp}", "0,1,1");
});

suite.test(["extractcolorspec", "extractcolorspecs"], "give the model and specification", (runner) => {
    cases.hex(runner, "\\extractcolorspec{red}\\tmp\\mbox{\\tmp}", "rgb1,0,0");
    cases.hex(runner, "\\extractcolorspecs{red}{\\m}{\\c}\\mbox{\\m:\\c}", "rgb:1,0,0");
});
