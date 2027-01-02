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

import { ColorProbe } from "../support/ColorProbe.mjs";
import { Expect } from "../support/Expect.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RGB_SPACES = ["srgb", "srgb-linear", "display-p3", "display-p3-linear", "a98-rgb", "prophoto-rgb", "rec2020"];
const XYZ_SPACES = ["xyz", "xyz-d50", "xyz-d65"];
const IDENTITIES = [["rgb", "r g b"], ["rgba", "r g b"], ["hsl", "h s l"], ["hsla", "h s l"], ["hwb", "h w b"], ["lab", "l a b"], ["lch", "l c h"],
    ["oklab", "l a b"], ["oklch", "l c h"], ...RGB_SPACES.map((space) => ["color", space + " r g b"]),
    ...XYZ_SPACES.map((space) => ["color", space + " x y z"])];

class Relatives {
    write(origin, end = "") {
        return IDENTITIES.map(([name, components]) => name + "(from " + origin + " " + components + end + ")");
    }

    transparent(runner, values) {
        probe.batch(runner, values).forEach((found, i) => Expect.near(found.alpha, 0, values[i] + " alpha", 0.005));
    }

    inherited(runner, values) {
        // The background of the parent is inherited by a child that has another color.
        let xml = "<r>";
        let css = "r > * { display: block; width: 100px; height: 2px; color: red } r > * > b { display: block; width: 100px; height: 2px; "
            + "color: blue; background-color: inherit }";
        values.forEach((value, i) => {
            xml += "<c" + i + "><b/></c" + i + ">";
            css += "\nc" + i + " { background-color: " + value + " }";
        });
        const page = runner.render({ xml: xml + "</r>", css }).page();
        values.forEach((value, i) => Expect.color(probe.at(page, 50, i * 2 + 1).rgb, "#0000ff", "inherited " + value));
    }
}

const suite = new SpecSuite("css-color-5-relative");
const probe = new ColorProbe();
const relatives = new Relatives();

suite.test("color", "every kind of color can be the origin (§2, §4)", (runner) => {
    probe.check(runner, ["blue", "#00f", "rgb(0, 0, 255)", "hsl(240deg, 100%, 50%)", "hwb(240 0% 0%)", "color(srgb 0 0 1)", "color-mix(in srgb, blue, blue)",
        "light-dark(blue, red)", "alpha(from blue / 1)", "device-cmyk(1 1 0 0)", "rgb(from blue r g b)"]
        .map((origin) => ["rgb(from " + origin + " r g b)", "#0000ff", 1]));
    probe.check(runner, [["rgb(from contrast-color(black) r g b)", "#ffffff"], ["rgb(from currentcolor b r g)", "#0000ff"]]);
    probe.same(runner, [["rgb(from CanvasText r g b)", "CanvasText"]]);
});

suite.test("color", "the components unchanged give the origin color in every function (§4.3 to §4.9, §5.1)", (runner) => {
    probe.check(runner, relatives.write("#7654cd").map((value) => [value, "#7654cd", 1]));
});

suite.test("color", "an omitted alpha is the one of the origin color (§4.1)", (runner) => {
    probe.check(runner, relatives.write("rgb(118 84 205 / 0.4)").map((value) => [value, "#7654cd", 0.4]));
});

suite.test("color", "the alpha keyword works in every function (§4.3 to §4.9, §5.1)", (runner) => {
    probe.check(runner, relatives.write("rgb(118 84 205 / 0.4)", " / calc(alpha / 2)").map((value) => [value, "#7654cd", 0.2]));
});

suite.test("color", "a given alpha replaces the one of the origin color (§4.1)", (runner) => {
    probe.check(runner, [["oklch(from rgb(255 0 0 / 0.5) l c h)", "#ff0000", 0.5], ["oklch(from rgb(255 0 0 / 0.5) l c h / 1)", "#ff0000", 1],
        ["oklch(from rgb(255 0 0 / 0.5) l c h / 25%)", "#ff0000", 0.25]]);
});

suite.test("color", "the alpha is clamped at both ends (§4.1)", (runner) => {
    probe.check(runner, [["rgb(from blue r g b / 2)", "#0000ff", 1], ["rgb(from blue r g b / calc(alpha + 1))", "#0000ff", 1]]);
    relatives.transparent(runner, ["rgb(from blue r g b / -1)", "rgb(from blue r g b / calc(alpha - 2))"]);
});

suite.test("color", "a missing alpha is transparent and a zero in calculations (§4.2)", (runner) => {
    relatives.transparent(runner, ["rgb(from blue r g b / none)", "rgb(from rgb(0 0 255 / none) r g b)", "lab(from blue l a b / none)",
        "color(from blue srgb r g b / none)"]);
    probe.check(runner, [["rgb(from rgb(0 0 255 / none) r g b / calc(alpha + 0.5))", "#0000ff", 0.5]]);
});

suite.test("color", "the components are not clamped (§4.1)", (runner) => {
    probe.check(runner, [
        ["color(from hsl(from hsl(127.9 302% 25.33%) h s l) srgb calc(r * -1) calc(g - 0.5) calc(b * -1))", [0.511666, 0.518266, 0.310225]],
        ["rgb(from color(srgb 2 -1 0.5) calc(r / 4) calc(g + 255) b)", "#800080"],
        ["color(from rgb(from color(srgb 1.5 0 0) r g b) srgb calc(r - 1) g b)", [0.5, 0, 0]]
    ]);
});

suite.test("color", "a keyword can take any position, without scaling (§4.1)", (runner) => {
    probe.check(runner, [["rgb(from rgb(0 0 0 / 60%) alpha 153 153 / 0.9)", [0.6 / 255, 0.6, 0.6], 0.9]]);
    probe.same(runner, [["rgb(from rgb(10 20 200) b b b)", "rgb(200 200 200)"], ["hsl(from hsl(120 20% 40%) h l s)", "hsl(120 40% 20%)"],
        ["hwb(from hwb(90 20% 30%) h b w)", "hwb(90 30% 20%)"], ["lab(from lab(50% 20 40) l b a)", "lab(50% 40 20)"],
        ["lch(from lch(50% 30 60) l h c)", "lch(50% 60 30)"], ["oklab(from oklab(0.5 0.04 0.1) l b a)", "oklab(0.5 0.1 0.04)"],
        ["oklch(from oklch(0.3 0.05 200) l calc(l / 3) h)", "oklch(0.3 0.1 200)"]]);
});

suite.test("color", "keywords, numbers, percentages and math can be combined (§4.1, §4.3)", (runner) => {
    probe.check(runner, [["rgb(from red calc(r / 2) g calc(30%))", [0.5, 0, 0.3]], ["rgb(from red 50% g b)", [0.5, 0, 0]],
        ["rgb(from red max(g, 51) g b)", [0.2, 0, 0]]]);
    probe.same(runner, [["oklch(from red l 0 h)", "oklch(0.62796 0 0)"], ["lch(from lch(46% 60 134) calc(l / 2) c h)", "lch(23% 60 134)"]]);
});

suite.test("color", "a hue is a number of degrees and an angle can replace it (§4.1)", (runner) => {
    probe.same(runner, [["hsl(from red 0.5turn s l)", "hsl(180 100% 50%)"], ["oklch(from oklch(0.6 0.1 40) l c 3.14159265rad)", "oklch(0.6 0.1 180)"],
        ["oklch(from oklch(0.6 0.1 0.25turn) l c calc(h + 10))", "oklch(0.6 0.1 100)"], ["hsl(from hsl(100grad 100% 50%) calc(h + 90) s l)", "hsl(180 100% 50%)"],
        ["hsl(from red calc(h * 1deg + 60deg) s l)", "hsl(60 100% 50%)"]]);
});

suite.test("color", "the hue keyword is normalized to one turn (§4.4 to §4.9)", (runner) => {
    probe.same(runner, [["lch(from lch(50% 30 420) l calc(h / 2) 60)", "lch(50% 30 60)"], ["oklch(from oklch(0.6 0.1 -270) l c calc(h / 3))", "oklch(0.6 0.1 30)"],
        ["hwb(from hwb(480 0% 0%) calc(h / 2) w b)", "hwb(60 0% 0%)"]]);
});

suite.test("color", "a missing hue is carried to the result (§4.2)", (runner) => {
    probe.check(runner, [["hsl(from hsl(none 10% 50%) h s l)", [0.55, 0.45, 0.45]], ["hsl(from hsl(0deg 10% 50%) h s l)", [0.55, 0.45, 0.45]],
        ["color-mix(in hsl, hsl(from hsl(none 100% 50%) h s l), blue)", "#0000ff"], ["color-mix(in hsl, hsl(from hsl(0 100% 50%) h s l), blue)", "#ff00ff"]]);
});

suite.test("color", "a missing component is carried to its analogous one (§4.2)", (runner) => {
    probe.same(runner, [["color-mix(in oklab, oklab(from lab(none 20 30) l a b), oklab(0.7 0 0))",
        "color-mix(in oklab, oklab(from lab(0 20 30) none a b), oklab(0.7 0 0))"],
        ["color-mix(in oklch, oklch(from hsl(none 50% 50%) l 0.1 h), oklch(0.6 0.1 200))",
            "color-mix(in oklch, oklch(from hsl(0 50% 50%) l 0.1 none), oklch(0.6 0.1 200))"]]);
});

suite.test("color", "a missing component is a zero in calculations (§4.2)", (runner) => {
    probe.check(runner, [["hsl(from hsl(none 100% 50%) calc(h + 240) s l)", "#0000ff"], ["color(from color(srgb 1 none 0) srgb r calc(g + 0.5) b)", [1, 0.5, 0]]]);
    probe.same(runner, [["lab(from lab(50% none 20) l calc(a + 30) b)", "lab(50% 30 20)"]]);
});

suite.test("color", "none can be written in a relative color (§4.2 to §4.9, §5)", (runner) => {
    relatives.transparent(runner, ["hsl(from rebeccapurple none none none / none)"]);
    probe.check(runner, [["rgb(from white none none b)", "#0000ff"], ["color(from white srgb none none b)", "#0000ff"], ["hsl(from red none s l)", "#ff0000"],
        ["color-mix(in hsl, hsl(from red none s l), blue)", "#0000ff"], ["hwb(from red h none none)", "#ff0000"]]);
    probe.same(runner, [["lab(from lab(50% 30 40) l none none)", "lab(50% 0 0)"], ["oklch(from oklch(0.5 0.1 30) l none h)", "oklch(0.5 0 0)"]]);
});

suite.test("color", "relative colors can be nested (§4)", (runner) => {
    probe.check(runner, [["rgb(from rgb(from red g b r) b g r)", "#ff0000"], ["rgb(from rgb(from red g r b) g b r)", "#ff0000"],
        ["hsl(from rgb(from hsl(from red calc(h + 120) s l) r g b) calc(h + 120) s l)", "#0000ff"]]);
});

suite.test("color", "keywords of another function are invalid (§4.3 to §4.9)", (runner) => {
    probe.invalid(runner, ["rgb(from red h g b)", "rgb(from red x g b)", "hsl(from red r s l)", "hsl(from red h c l)", "hwb(from red h s b)", "hwb(from red h w l)",
        "lab(from red l c b)", "lab(from red l a h)", "lch(from red l a h)", "lch(from red l c b)", "oklab(from red l c b)", "oklch(from red l c b)"]);
});

suite.test("color", "keywords have a meaning only after from (§4.1)", (runner) => {
    probe.invalid(runner, ["rgb(r g b)", "hsl(h s l)", "lab(l a b)", "color(srgb r g b)", "rgb(0 0 255 / alpha)", "rgb(0 0 calc(b + 255))"]);
});

suite.test("color", "every component is required and no more are allowed (§4.1)", (runner) => {
    probe.invalid(runner, ["rgb(from red)", "rgb(from red r g)", "rgb(from red r g b b)", "hsl(from red h s)", "hwb(from red h w)", "lab(from red l a)",
        "lch(from red l c)", "oklab(from red l a)", "oklch(from red l c)", "color(from red srgb r g)", "color(from red srgb)", "color(from red srgb r g b b)"]);
});

suite.test("color", "the origin color follows from, and the alpha follows a slash (§4.1)", (runner) => {
    probe.invalid(runner, ["rgb(from r g b)", "rgb(red r g b)", "rgb(from nocolor r g b)", "rgb(r g b from red)", "rgb(from red, r g b)", "rgb(from red r g b /)",
        "rgb(from red r g b alpha)", "rgb(from red blue r g b)", "color(srgb from red r g b)", "color(from red r g b)"]);
});

suite.test("color", "the legacy commas are not allowed in relative colors (§4.3, §4.4)", (runner) => {
    probe.invalid(runner, ["rgb(from red r, g, b)", "rgba(from red r, g, b, alpha)", "hsl(from red h, s, l)", "hsla(from red h, s, l, alpha)"]);
});

suite.test("color", "values of another type are invalid (§4.1)", (runner) => {
    probe.invalid(runner, ["lab(from red 10deg a b)", "rgb(from red 1px g b)", "hsl(from red h 20deg l)", "rgb(from red r g b / 1deg)",
        "hsl(from red calc(h + 10deg) s l)"]);
});

suite.test("color", "rgba() and hsla() are other names of rgb() and hsl(), in any case (§4.3, §4.4)", (runner) => {
    probe.check(runner, [["rgba(from blue r g b / 0.5)", "#0000ff", 0.5], ["hsla(from blue h s l / 0.5)", "#0000ff", 0.5],
        ["RGB(FROM BLUE R G B / ALPHA)", "#0000ff", 1], ["Hsl(From red Calc(H + 240) S L)", "#0000ff", 1], ["COLOR(FROM BLUE SRGB R G B)", "#0000ff", 1]]);
});

suite.test("color", "the examples of lch() and hsl() with several changes (§4.4, §4.7)", (runner) => {
    probe.check(runner, [["lch(from peru calc(l * 0.8) calc(c * 0.7) calc(h + 180))", probe.percent(3.12, 50.352, 68.894)]]);
});

suite.test("color", "origin colors with light-dark() and system colors (§4, §7)", (runner) => {
    probe.check(runner, [["oklch(from light-dark(hsl(120deg, 50%, 25%), rgb(50% 80% 50% / 1)) l c h)", [0.125, 0.375, 0.125]],
        ["lab(from light-dark(RebeccaPurple, color-mix(in oklab, CanvasText, Transparent)) l a b)", "#663399"]]);
    const found = probe.painted(runner, "color: teal; background-color: red; background-color: hsl(from light-dark(currentColor, red) h s l)");
    Expect.color(found.rgb, "#008080", "currentcolor inside light-dark()");
});

suite.test("color", "the example of currentcolor as the origin (§4.3, §10.2)", (runner) => {
    const found = probe.painted(runner, "color: blue; background-color: rgb(from currentcolor r g calc(b / 2))");
    Expect.color(found.rgb, [0, 0, 0.5], "half of the blue");
});

suite.test("color", "color() takes r, g and b in every predefined RGB space (§5.1)", (runner) => {
    probe.same(runner, RGB_SPACES.map((space) => ["color(from color(" + space + " 0.3 0.4 0.5 / 0.6) " + space + " b r g)",
        "color(" + space + " 0.5 0.3 0.4 / 0.6)"]));
});

suite.test("color", "color() takes x, y and z in every XYZ space (§5.1)", (runner) => {
    probe.same(runner, XYZ_SPACES.map((space) => ["color(from color(" + space + " 0.3 0.4 0.5 / 0.6) " + space + " y calc(x + 0.1) calc(z / 2))",
        "color(" + space + " 0.4 0.4 0.25 / 0.6)"]));
});

suite.test("color", "the origin color is converted to the space of color() (§5.1)", (runner) => {
    probe.check(runner, RGB_SPACES.map((space) => ["color(from white " + space + " r g b)", "#ffffff"]));
    probe.same(runner, [["color(from color(srgb-linear 0.2 0.4 0.6) srgb-linear b g r)", "color(srgb-linear 0.6 0.4 0.2)"],
        ["color(from color(display-p3 1 0 0) display-p3 calc(r / 2) g b)", "color(display-p3 0.5 0 0)"],
        ["color(from color(xyz-d65 0.95046 1 1.08906) xyz-d50 0.3 calc(y / 2) 0.3)", "color(xyz-d50 0.3 0.5 0.3)"]]);
});

suite.test("color", "percentages and numbers replace components of color() (§5, §5.1)", (runner) => {
    probe.check(runner, [["color(from red srgb 50% g b)", [0.5, 0, 0]], ["color(from red srgb 0.5 20% calc(r / 2))", [0.5, 0.2, 0.5]]]);
});

suite.test("color", "the keywords of color() depend on the space (§5.1)", (runner) => {
    probe.invalid(runner, ["color(from red srgb x y z)", "color(from red display-p3 r g z)", "color(from red xyz r g b)", "color(from red xyz-d50 x y b)",
        "color(from red srgb l a b)"]);
});

suite.test("color", "alpha() needs a slash and an alpha value (§4.10)", (runner) => {
    probe.invalid(runner, ["alpha(from blue)", "alpha(from blue /)", "alpha(from blue 0.5)", "alpha(/ 0.5)", "alpha()", "alpha(from / 0.5)", "alpha(from blue / 1px)"]);
});

suite.test("color", "alpha() has the alpha keyword only (§4.10)", (runner) => {
    probe.invalid(runner, ["alpha(from blue / b)", "alpha(from blue / calc(b / 2))", "alpha(from blue / calc(l + 0.1))"]);
    probe.check(runner, [["alpha(from rgb(0 0 255 / 0.3) / alpha)", "#0000ff", 0.3], ["ALPHA(FROM BLUE / ALPHA)", "#0000ff", 1]]);
});

suite.test("color", "alpha() takes math, none and values out of range (§4.10)", (runner) => {
    probe.check(runner, [["alpha(from gold / calc(2/3))", [1, 0.843137, 0], 0.666667], ["alpha(from blue / 200%)", "#0000ff", 1]]);
    relatives.transparent(runner, ["alpha(from blue / none)", "alpha(from blue / 0)", "alpha(from blue / -1)"]);
});

suite.test("color", "alpha() leaves the components as they are (§4.10)", (runner) => {
    probe.check(runner, [["color(from alpha(from color(srgb 1.5 0 0) / 0.5) srgb calc(r - 1) g b)", [0.5, 0, 0], 0.5],
        ["color-mix(in hsl, alpha(from hsl(none 100% 50%) / 1), blue)", "#0000ff", 1], ["alpha(from alpha(from blue / 0.2) / calc(alpha + 0.3))", "#0000ff", 0.5]]);
    probe.same(runner, [["alpha(from color(display-p3 0.2 0.6 0.4) / 0.5)", "color(display-p3 0.2 0.6 0.4 / 0.5)"],
        ["alpha(from lab(50% 30 40) / 0.5)", "lab(50% 30 40 / 0.5)"]]);
});

suite.test("background-color", "currentcolor is inherited unresolved in every relative color (§10.2)", (runner) => {
    relatives.inherited(runner, [...relatives.write("currentcolor"), "alpha(from currentcolor / 1)"]);
});

suite.test("background-color", "currentcolor is inherited unresolved at any depth (§10.1, §10.2)", (runner) => {
    relatives.inherited(runner, ["rgb(from color-mix(in srgb, currentcolor, currentcolor) r g b)", "color-mix(in hsl, hsl(from currentcolor h s l), currentcolor)",
        "lab(from oklch(from currentcolor l c h) l a b)", "light-dark(currentcolor, lime)", "rgb(from light-dark(currentcolor, lime) r g b)"]);
});

suite.test("background-color", "the origin color and the components can come from custom properties (§4)", (runner) => {
    const found = probe.painted(runner, "--base: gold; --shift: calc(r / 2); background-color: rgb(from var(--base) b g var(--shift))");
    Expect.color(found.rgb, [0, 215 / 255, 0.5], "relative color with var()");
});

suite.test("border-top-color", "a relative color is a color for any property (§2)", (runner) => {
    const color = "rgb(from red g b r)";
    const page = probe.box(runner, "border-top: 20px solid " + color + "; background-image: linear-gradient(" + color + ", " + color + ")");
    Expect.color(probe.at(page, 50, 10).rgb, "#0000ff", "border");
    Expect.color(probe.at(page, 50, 70).rgb, "#0000ff", "gradient");
});
