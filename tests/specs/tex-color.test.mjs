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

const suite = new SpecSuite("tex-color");
const tex = new TexRender();

const DVIPS = "GreenYellow:.15,0,.69,0;Yellow:0,0,1,0;Goldenrod:0,.1,.84,0;Dandelion:0,.29,.84,0;"
    + "Apricot:0,.32,.52,0;Peach:0,.5,.7,0;Melon:0,.46,.5,0;YellowOrange:0,.42,1,0;Orange:0,.61,.87,0;"
    + "BurntOrange:0,.51,1,0;Bittersweet:0,.75,1,.24;RedOrange:0,.77,.87,0;Mahogany:0,.85,.87,.35;"
    + "Maroon:0,.87,.68,.32;BrickRed:0,.89,.94,.28;Red:0,1,1,0;OrangeRed:0,1,.5,0;RubineRed:0,1,.13,0;"
    + "WildStrawberry:0,.96,.39,0;Salmon:0,.53,.38,0;CarnationPink:0,.63,0,0;Magenta:0,1,0,0;"
    + "VioletRed:0,.81,0,0;Rhodamine:0,.82,0,0;Mulberry:.34,.9,0,.02;RedViolet:.07,.9,0,.34;"
    + "Fuchsia:.47,.91,0,.08;Lavender:0,.48,0,0;Thistle:.12,.59,0,0;Orchid:.32,.64,0,0;"
    + "DarkOrchid:.4,.8,.2,0;Purple:.45,.86,0,0;Plum:.5,1,0,0;Violet:.79,.88,0,0;RoyalPurple:.75,.9,0,0;"
    + "BlueViolet:.86,.91,0,.04;Periwinkle:.57,.55,0,0;CadetBlue:.62,.57,.23,0;CornflowerBlue:.65,.13,0,0;"
    + "MidnightBlue:.98,.13,0,.43;NavyBlue:.94,.54,0,0;RoyalBlue:1,.5,0,0;Blue:1,1,0,0;Cerulean:.94,.11,0,0;"
    + "Cyan:1,0,0,0;ProcessBlue:.96,0,0,0;SkyBlue:.62,0,.12,0;Turquoise:.85,0,.2,0;TealBlue:.86,0,.34,.02;"
    + "Aquamarine:.82,0,.3,0;BlueGreen:.85,0,.33,0;Emerald:1,0,.5,0;JungleGreen:.99,0,.52,0;"
    + "SeaGreen:.69,0,.5,0;Green:1,0,1,0;ForestGreen:.91,0,.88,.12;PineGreen:.92,0,.59,.25;LimeGreen:.5,0,1,0;"
    + "YellowGreen:.44,0,.74,0;SpringGreen:.26,0,.76,0;OliveGreen:.64,0,.95,.4;RawSienna:0,.72,1,.45;"
    + "Sepia:0,.83,1,.7;Brown:0,.81,1,.6;Tan:.14,.42,.56,0;Gray:0,0,0,.5;Black:0,0,0,1;White:0,0,0,0";

class ColorPackage {
    math(runner, body, options = "", preamble = "") {
        const name = (options === "" ? "" : "[" + options + "]") + "{color}";
        return tex.formula(runner, "$" + body + "$", [name], preamble);
    }

    components(glyph, space, expected, message) {
        assert.equal(glyph.color.space, space, message + " color space");
        assert.equal(glyph.color.components.length, expected.length, message + " components");
        for (const [at, value] of expected.entries()) {
            Expect.near(glyph.color.components[at], value, message + " component " + at, 0.005);
        }
    }

    reds(result, expected, message) {
        tex.clean(result, message);
        const actual = result.glyphs.filter((glyph) => Math.abs(glyph.color.rgb[0] - 1) < 0.01
            && glyph.color.rgb[1] < 0.01).map((glyph) => glyph.text).join("").normalize("NFKC");
        assert.equal(actual, expected, message);
    }
}

const color = new ColorPackage();

suite.test("color", "predeclares black, white, red, green, blue, cyan, magenta and yellow", (runner) => {
    const colors = [["black", "DeviceGray", [0]], ["white", "DeviceGray", [1]], ["red", "DeviceRGB", [1, 0, 0]],
        ["green", "DeviceRGB", [0, 1, 0]], ["blue", "DeviceRGB", [0, 0, 1]],
        ["cyan", "DeviceCMYK", [1, 0, 0, 0]], ["magenta", "DeviceCMYK", [0, 1, 0, 0]],
        ["yellow", "DeviceCMYK", [0, 0, 1, 0]]];
    for (const [name, space, expected] of colors) {
        const result = color.math(runner, "\\color{" + name + "}x");
        tex.clean(result, name);
        color.components(result.glyphs[0], space, expected, name);
    }
});

suite.test("color models", "are the ones of the PDF driver", (runner) => {
    const specifications = [["[rgb]{.1,.2,.3}", "DeviceRGB", [0.1, 0.2, 0.3]],
        ["[cmyk]{.1,.2,.3,.4}", "DeviceCMYK", [0.1, 0.2, 0.3, 0.4]], ["[gray]{.25}", "DeviceGray", [0.25]],
        ["[RGB]{255,51,0}", "DeviceRGB", [1, 0.2, 0]]];
    for (const [specification, space, expected] of specifications) {
        const result = color.math(runner, "\\color" + specification + "x");
        tex.clean(result, specification);
        color.components(result.glyphs[0], space, expected, specification);
    }
});

suite.test(["color", "definecolor"], "report unknown colors, models and values out of range", (runner) => {
    const wrong = ["\\color{nosuch}x", "\\color[nosuch]{1}x", "\\color[rgb]{2,0,0}x", "\\color[gray]{-1}x"];
    for (const body of wrong) {
        assert.notDeepEqual(color.math(runner, body).warnings, [], body);
    }
    assert.notDeepEqual(color.math(runner, "x", "", "\\definecolor{a}{nosuch}{1}\n").warnings, []);
});

suite.test("definecolor", "names a color in a model", (runner) => {
    const result = color.math(runner, "\\color{mine}x\\color[named]{mine}y", "",
        "\\definecolor{mine}{cmyk}{.1,.2,.3,.4}\n");
    color.components(result.glyphs[0], "DeviceCMYK", [0.1, 0.2, 0.3, 0.4], "definecolor");
});

suite.test("DefineNamedColor", "adds to the named model and, with usenames, to the colors", (runner) => {
    const preamble = "\\DefineNamedColor{named}{Mine}{rgb}{.2,.4,.6}\n";
    const named = color.math(runner, "\\color[named]{Mine}x", "", preamble);
    tex.clean(named, "named model");
    color.components(named.glyphs[0], "DeviceRGB", [0.2, 0.4, 0.6], "named model");
    assert.notDeepEqual(color.math(runner, "\\color{Mine}x", "", preamble).warnings, [], "not a color name");
    const used = color.math(runner, "\\color{Mine}x", "usenames", preamble);
    tex.clean(used, "usenames");
    color.components(used.glyphs[0], "DeviceRGB", [0.2, 0.4, 0.6], "usenames");
    const late = color.math(runner, "\\DefineNamedColor{named}{Mine}{rgb}{0,0,0}x");
    assert.notDeepEqual(late.warnings, [], "only in the preamble");
});

suite.test("dvipsnames", "declares the colors of dvips in the named model", (runner) => {
    const colors = DVIPS.split(";").map((entry) => entry.split(":"));
    const body = colors.map(([name]) => "\\color[named]{" + name + "}x").join("");
    const result = color.math(runner, body, "dvipsnames");
    tex.clean(result, "dvips names");
    assert.equal(result.glyphs.length, colors.length);
    for (const [at, [name, values]] of colors.entries()) {
        color.components(result.glyphs[at], "DeviceCMYK", values.split(",").map(Number), name);
    }
});

suite.test(["dvipsnames", "usenames"], "make the names usable without the model", (runner) => {
    const result = color.math(runner, "\\textcolor{JungleGreen}{x}", "dvipsnames,usenames");
    tex.clean(result, "usenames");
    color.components(result.glyphs[0], "DeviceCMYK", [0.99, 0, 0.52, 0], "JungleGreen");
    assert.notDeepEqual(color.math(runner, "\\color[named]{JungleGreen}x", "nodvipsnames").warnings, []);
});

suite.test("monochrome", "paints no color and only notes undefined ones", (runner) => {
    const result = color.math(runner, "\\color{red}x\\color{nosuch}y", "monochrome");
    tex.clean(result, "monochrome");
    for (const glyph of result.glyphs) {
        Expect.color(glyph.color.rgb, "#000000", "monochrome");
    }
});

suite.test("textcolor", "colors its argument only", (runner) => {
    color.reds(color.math(runner, "a\\textcolor{red}{b}c"), "b", "textcolor");
    color.reds(color.math(runner, "a\\textcolor[rgb]{1,0,0}{bc}d"), "bc", "model");
});

suite.test("normalcolor", "returns to the color of the start of the document", (runner) => {
    color.reds(color.math(runner, "\\color{red}a\\normalcolor b"), "a", "normalcolor");
});

suite.test("colorbox", "paints a background, with a name or a specification", (runner) => {
    for (const argument of ["{yellow}", "[cmyk]{0,0,1,0}"]) {
        const result = color.math(runner, "\\colorbox" + argument + "{x}");
        tex.clean(result, argument);
        assert.ok(result.page.fills().some((fill) => fill.color.space === "DeviceCMYK"), argument);
        Expect.color(result.glyphs[0].color.rgb, "#000000", "text");
    }
});

suite.test("fcolorbox", "takes one model for the frame and the background", (runner) => {
    for (const argument of ["{red}{green}", "[rgb]{1,0,0}{0,1,0}"]) {
        const result = color.math(runner, "\\fcolorbox" + argument + "{x}");
        tex.clean(result, argument);
        assert.ok(result.page.fills("#00ff00").length >= 1, argument + " background");
        assert.ok(result.page.fills("#ff0000").length + result.page.strokes("#ff0000").length >= 1,
            argument + " frame");
    }
});

suite.test("mathcolor", "colors its material without a group", (runner) => {
    color.reds(color.math(runner, "a\\mathcolor{red}{b}c"), "b", "one atom");
    color.reds(color.math(runner, "a\\mathcolor[rgb]{1,0,0}{+}b"), "+", "model");
    color.reds(color.math(runner, "\\mathcolor{red}{a\\mathcolor{blue}{b}c}d"), "ac", "nested");
    const inner = color.math(runner, "\\mathcolor{red}{a\\color{blue}b}c");
    color.reds(inner, "a", "color inside");
    Expect.color(inner.glyphs[2].color.rgb, "#000000", "after the argument");
});

suite.test("mathcolor", "keeps the spacing of its material", (runner) => {
    const plain = color.math(runner, "a=b\\neq c");
    const colored = color.math(runner, "a\\mathcolor{red}{=}b\\mathcolor{red}{\\neq}c");
    tex.clean(colored, "spacing");
    assert.equal(colored.glyphs.length, plain.glyphs.length);
    for (const [at, glyph] of plain.glyphs.entries()) {
        Expect.near(colored.glyphs[at].x, glyph.x, "position " + at, 0.1);
    }
});

suite.test("mathcolor", "leaves following scripts and primes in the outer color", (runner) => {
    color.reds(color.math(runner, "\\mathcolor{red}{x}^2"), "x", "superscript");
    color.reds(color.math(runner, "\\mathcolor{red}{x}_i"), "x", "subscript");
    color.reds(color.math(runner, "\\mathcolor{red}{x}_{i}^{2}"), "x", "both");
    color.reds(color.math(runner, "\\mathcolor{red}{f}'"), "f", "prime");
    color.reds(color.math(runner, "\\mathcolor{red}{a+b}_n"), "a+b", "last atom");
});

suite.test("mathcolor", "colors an operator whose limits keep the outer color", (runner) => {
    for (const body of ["\\mathcolor{red}{\\int}\\limits_0^1", "\\mathcolor{red}{\\int\\limits}_0^1"]) {
        const result = color.math(runner, body);
        tex.clean(result, body);
        const red = result.glyphs.filter((glyph) => glyph.color.rgb[1] < 0.01 && glyph.color.rgb[0] > 0.99);
        assert.equal(red.length, 1, body);
        const limits = result.glyphs.filter((glyph) => glyph.text === "0" || glyph.text === "1");
        assert.equal(limits.length, 2, body);
        for (const limit of limits) {
            Expect.color(limit.color.rgb, "#000000", body);
            assert.ok(limit.x < red[0].x + red[0].width, body + " sets the limit above or below");
        }
    }
});

suite.test("mathcolor", "colors one delimiter of a pair", (runner) => {
    color.reds(color.math(runner, "\\left\\{x\\mathcolor{red}{\\right\\}}"), "}", "closing");
    color.reds(color.math(runner, "\\mathcolor{red}{\\left(}x\\right)"), "(", "opening");
});

suite.test("mathcolor", "is only allowed in a formula", (runner) => {
    const result = tex.formula(runner, "\\mathcolor{red}{x}", ["{color}"]);
    assert.notDeepEqual(result.warnings, []);
});
