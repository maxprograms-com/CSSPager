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

const BLACK = "#000000";
const STANDARD = "; dynamic-range-limit: standard";
const LINEAR = "color(rec2100-linear 0.4 0.3 0.2)";
const LINEAR_RGB = [0.71751, 0.5734, 0.46883];

class HighRange {
    constructor() {
        this.probe = new ColorProbe();
    }

    check(runner, expectations, tolerance) {
        this.probe.check(runner, expectations.map(([value, color, alpha]) => [value + STANDARD, color, alpha]), tolerance);
    }

    same(runner, pairs, tolerance) {
        this.probe.same(runner, pairs.map(([first, second]) => [first + STANDARD, second + STANDARD]), tolerance);
    }

    invalid(runner, values) {
        this.probe.invalid(runner, values);
    }

    gray(level) {
        return [level, level, level];
    }

    xyz(runner, expectations) {
        // Each component is scaled by its expected value, so a right conversion gives the same gray for any color, however bright.
        this.check(runner, expectations.map(([value, [x, y, z]]) => ["color(from " + value + " xyz-d65 calc(x * 0.380182 / " + x
            + ") calc(y * 0.4 / " + y + ") calc(z * 0.435623 / " + z + "))", this.gray(0.66519)]), 0.02);
    }

    transparent(runner, values) {
        const found = this.probe.batch(runner, values.map((value) => value + STANDARD));
        values.forEach((value, i) => Expect.near(found[i].alpha, 0, value + " alpha", 0.005));
    }
}

const suite = new SpecSuite("css-color-hdr-1-colors");
const fixture = new HighRange();

suite.test("color", "ictcp() intensity follows the Perceptual Quantizer (§6.3)", (runner) => {
    fixture.check(runner, [["ictcp(0 0 0)", BLACK], ["ictcp(0.4 0 0)", fixture.gray(0.43642)], ["ictcp(50% 0 0)", fixture.gray(0.70449)],
        ["ictcp(0.5806889 0 0)", "#ffffff"]]);
});

suite.test("color", "ictcp() takes numbers, percentages and none in any mix (§4)", (runner) => {
    fixture.same(runner, [["ictcp(50% 0.05 -10%)", "ictcp(0.5 10% -0.05)"], ["ictcp(0.5 none none)", "ictcp(0.5 0 0)"],
        ["ictcp(none 0 0)", "ictcp(0 0 0)"], ["ictcp(0.5 none 0.05)", "ictcp(0.5 0 0.05)"]]);
});

suite.test("color", "ictcp() takes an alpha value (§4)", (runner) => {
    fixture.check(runner, [["ictcp(50% 0 0 / 0.4)", fixture.gray(0.70449), 0.4], ["ictcp(50% 0 0 / 25%)", fixture.gray(0.70449), 0.25],
        ["ictcp(50% 0 0)", fixture.gray(0.70449), 1]]);
    fixture.transparent(runner, ["ictcp(50% 0 0 / none)"]);
});

suite.test("color", "invalid ictcp() values are dropped (§4)", (runner) => {
    fixture.invalid(runner, ["ictcp(50% 0)", "ictcp(50% 0 0 0)", "ictcp(50%, 0, 0)", "ictcp(50% 0 0deg)", "ictcp(50% 0 0, 0.5)", "ictcp()",
        "ictcp(from red)", "ictcp(from red l a b)", "ictcp(50% 0 0 / 10px)"]);
});

suite.test("color", "ictcp() of the color difference example (§6.1)", (runner) => {
    fixture.same(runner, [
        ["ictcp(from color(rec2100-pq 0.58 0 0) i calc(ct + 0.1294117) calc(cp - 0.3989655))", "ictcp(44.6445% 0 0)"],
        ["ictcp(from color(rec2020 1 0 0) i calc(ct + 0.13) calc(cp - 0.399))", "ictcp(44.7% 0 0)"],
        ["ictcp(from red i calc(ct + 0.1157044) calc(cp - 0.2787289))", "ictcp(42.78803% 0 0)"]
    ], 0.02);
});

suite.test("color", "ictcp() component keywords of a converted origin color (§6.3)", (runner) => {
    fixture.same(runner, [["ictcp(from lime i 0 0)", "ictcp(53.97603% 0 0)"], ["ictcp(from lime 0.5 calc(ct + 0.2812479) 0)", "ictcp(0.5 0 0)"],
        ["ictcp(from lime 0.5 0 calc(cp + 0.0494845))", "ictcp(0.5 0 0)"], ["ictcp(from white i ct cp)", "white"],
        ["ictcp(from blue i ct cp)", "blue"], ["ictcp(from #336699 i ct cp)", "#336699"]]);
});

suite.test("color", "ictcp() alpha keyword and the alpha of the origin color (§6.3)", (runner) => {
    fixture.check(runner, [["ictcp(from rgb(51 102 153 / 40%) i ct cp)", "#336699", 0.4], ["ictcp(from rgb(51 102 153 / 40%) i ct cp / alpha)", "#336699", 0.4],
        ["ictcp(from rgb(51 102 153 / 40%) i ct cp / calc(alpha / 2))", "#336699", 0.2], ["ictcp(from #336699 i ct cp / alpha)", "#336699", 1]]);
});

suite.test("color", "jzazbz() takes numbers, percentages and none in any mix (§4)", (runner) => {
    fixture.same(runner, [["jzazbz(15% 0.0525 -10%)", "jzazbz(0.15 25% -0.021)"], ["jzazbz(0.15 none none)", "jzazbz(0.15 0 0)"],
        ["jzazbz(0.15 none 0.05)", "jzazbz(0.15 0 0.05)"]]);
    fixture.check(runner, [["jzazbz(0 0 0)", BLACK], ["jzazbz(none 0 0)", BLACK]]);
});

suite.test("color", "jzazbz() takes an alpha value (§4)", (runner) => {
    fixture.check(runner, [["jzazbz(0.22207 -0.00016 -0.00012 / 0.4)", "#ffffff", 0.4], ["jzazbz(0.22207 -0.00016 -0.00012 / 25%)", "#ffffff", 0.25]], 0.02);
    fixture.transparent(runner, ["jzazbz(0.15 0 0 / none)"]);
});

suite.test("color", "invalid jzazbz() values are dropped (§4)", (runner) => {
    fixture.invalid(runner, ["jzazbz(0.15 0)", "jzazbz(0.15 0 0 0)", "jzazbz(0.15, 0, 0)", "jzazbz(0.15 0 90deg)", "jzazbz()", "jzazbz(from red j c h)",
        "jzazbz(from red l a b)"]);
});

suite.test("color", "jzazbz() component keywords of a converted origin color (§6.4)", (runner) => {
    fixture.same(runner, [["jzazbz(from lime j 0 0)", "jzazbz(0.17542 0 0)"], ["jzazbz(from lime 0.15 calc(a + 0.1179) 0)", "jzazbz(0.15 0 0)"],
        ["jzazbz(from lime 0.15 0 calc(b - 0.1092))", "jzazbz(0.15 0 0)"], ["jzazbz(from white j a b)", "white"],
        ["jzazbz(from blue j a b)", "blue"], ["jzazbz(from #336699 j a b)", "#336699"]]);
});

suite.test("color", "jzazbz() alpha keyword and the alpha of the origin color (§6.4)", (runner) => {
    fixture.check(runner, [["jzazbz(from rgb(51 102 153 / 40%) j a b)", "#336699", 0.4],
        ["jzazbz(from rgb(51 102 153 / 40%) j a b / calc(alpha / 2))", "#336699", 0.2]]);
});

suite.test("color", "jzczhz() is lime in the example of the polar form (§6.5)", (runner) => {
    const found = fixture.probe.painted(runner, "background: #808000; background: jzczhz(0.17542 0.1614 132.50)" + STANDARD);
    Expect.color(found.rgb, "#00ff00", "lime", 0.02);
    fixture.same(runner, [["jzczhz(from jzczhz(0.17542 0.1614 132.50) 0.15 calc(c - 0.1114) calc(h - 42.5))", "jzazbz(0.15 0 0.05)"]]);
});

suite.test("color", "jzczhz() takes a hue as a number or as any angle (§4)", (runner) => {
    const quarter = "jzazbz(0.15 0 0.05)";
    fixture.same(runner, ["90", "90deg", "100grad", "0.25turn", "1.5707963rad", "450", "-270deg"].map((hue) => ["jzczhz(0.15 0.05 " + hue + ")", quarter]));
});

suite.test("color", "jzczhz() converts to jzazbz() with the cosine and the sine of the hue (§6.5.2)", (runner) => {
    fixture.same(runner, [["jzczhz(0.15 0.05 0)", "jzazbz(0.15 0.05 0)"], ["jzczhz(0.15 0.05 60)", "jzazbz(0.15 0.025 0.0433013)"],
        ["jzczhz(0.15 0.05 210)", "jzazbz(0.15 -0.0433013 -0.025)"], ["jzczhz(0.15 0.05 270)", "jzazbz(0.15 0 -0.05)"]]);
});

suite.test("color", "jzczhz() takes none, a none hue included (§4, §6.5.2)", (runner) => {
    fixture.same(runner, [["jzczhz(0.15 0.05 none)", "jzazbz(0.15 0.05 0)"], ["jzczhz(0.15 none 90)", "jzazbz(0.15 0 0)"]]);
    fixture.check(runner, [["jzczhz(none 0 0)", BLACK], ["jzczhz(0 0 0)", BLACK]]);
});

suite.test("color", "jzczhz() takes an alpha value (§4)", (runner) => {
    fixture.same(runner, [["jzczhz(0.15 0.05 90 / 0.4)", "jzazbz(0.15 0 0.05 / 40%)"], ["jzczhz(0.15 0.05 90 / 25%)", "jzazbz(0.15 0 0.05 / 0.25)"]]);
    fixture.transparent(runner, ["jzczhz(0.15 0.05 90 / none)"]);
});

suite.test("color", "invalid jzczhz() values are dropped (§4)", (runner) => {
    fixture.invalid(runner, ["jzczhz(0.15 0.05)", "jzczhz(0.15 0.05 90 0)", "jzczhz(0.15, 0.05, 90)", "jzczhz(0.15 0.05 50%)", "jzczhz(0.15 0.05deg 90)",
        "jzczhz()", "jzczhz(from red j a b)"]);
});

suite.test("color", "jzczhz() component keywords of a converted origin color (§6.5)", (runner) => {
    fixture.same(runner, [["jzczhz(from lime j 0 0)", "jzazbz(0.17542 0 0)"], ["jzczhz(from lime 0.15 calc(c - 0.1114) 90)", "jzazbz(0.15 0 0.05)"],
        ["jzczhz(from lime 0.15 0.05 calc(h - 42.5))", "jzazbz(0.15 0 0.05)"], ["jzczhz(from white j c h)", "white"],
        ["jzczhz(from blue j c h)", "blue"], ["jzczhz(from #336699 j c h)", "#336699"]]);
});

suite.test("color", "the jzczhz() hue keyword is between 0 and 360 degrees (§6.5)", (runner) => {
    // Half of a hue tells 270 from -90, which are the same angle.
    fixture.same(runner, [["jzczhz(from jzazbz(0.15 0 -0.05) j c calc(h / 2))", "jzczhz(0.15 0.05 135)"],
        ["jzczhz(from jzazbz(0.15 -0.05 0) j c calc(h / 2))", "jzczhz(0.15 0.05 90)"]]);
});

suite.test("color", "jzczhz() alpha keyword and the alpha of the origin color (§6.5)", (runner) => {
    fixture.check(runner, [["jzczhz(from rgb(51 102 153 / 40%) j c h)", "#336699", 0.4],
        ["jzczhz(from rgb(51 102 153 / 40%) j c h / calc(alpha / 2))", "#336699", 0.2]]);
});

suite.test("color", "the hue is powerless when the chroma is at most 0.0000026 (§6.5, §6.5.1)", (runner) => {
    fixture.same(runner, [["jzczhz(from jzazbz(0.15 0 0.000001) j 0.05 h)", "jzczhz(0.15 0.05 0)"],
        ["jzczhz(from jzazbz(0.15 0 0.00001) j 0.05 h)", "jzczhz(0.15 0.05 90)"]]);
});

suite.test("color", "rec2100-pq decodes with the Perceptual Quantizer and the BT.2020 primaries (§8.1)", (runner) => {
    fixture.check(runner, [["color(rec2100-pq 0 0 0)", BLACK], ["color(rec2100-pq 0.4 0.4 0.4)", fixture.gray(0.43642)],
        ["color(rec2100-pq 0.5 0.5 0.5)", fixture.gray(0.70449)], ["color(rec2100-pq 0.5 0.4 0.34)", [0.82933, 0.38681, 0.28495]]]);
});

suite.test("color", "rec2100-hlg decodes with the Hybrid Log-Gamma and the BT.2020 primaries (§8.2)", (runner) => {
    // 0.25 and 0.5 are in the square part of the curve, 0.6 is in the logarithmic one.
    fixture.check(runner, [["color(rec2100-hlg 0 0 0)", BLACK], ["color(rec2100-hlg 0.25 0.25 0.25)", fixture.gray(0.31067)],
        ["color(rec2100-hlg 0.5 0.5 0.5)", fixture.gray(0.59654)], ["color(rec2100-hlg 0.6 0.6 0.6)", fixture.gray(0.72411)],
        ["color(rec2100-hlg 0.6 0.5 0.25)", [0.80458, 0.57982, 0.24156]]]);
});

suite.test("color", "rec2100-linear is linear light with the BT.2020 primaries (§8.3)", (runner) => {
    fixture.check(runner, [["color(rec2100-linear 0 0 0)", BLACK], ["color(rec2100-linear 0.4 0.4 0.4)", fixture.gray(0.66519)], [LINEAR, LINEAR_RGB]]);
});

suite.test("color", "the HDR spaces take percentages, none and an alpha value (§8)", (runner) => {
    fixture.same(runner, [["color(rec2100-pq 50% 40% 34%)", "color(rec2100-pq 0.5 0.4 0.34)"], ["color(rec2100-hlg 60% 50% 25%)", "color(rec2100-hlg 0.6 0.5 0.25)"],
        ["color(rec2100-linear 40% 0.3 20%)", LINEAR], ["color(rec2100-pq none none none)", "color(rec2100-pq 0 0 0)"],
        ["color(rec2100-hlg none none none)", "color(rec2100-hlg 0 0 0)"], ["color(rec2100-linear none none none)", "color(rec2100-linear 0 0 0)"]]);
    fixture.check(runner, [["color(rec2100-pq 0.5 0.5 0.5 / 0.4)", fixture.gray(0.70449), 0.4],
        ["color(rec2100-hlg 0.5 0.5 0.5 / 40%)", fixture.gray(0.59654), 0.4], ["color(rec2100-linear 0.4 0.3 0.2 / 0.25)", LINEAR_RGB, 0.25]]);
});

suite.test("color", "the HDR spaces take relative colors with r, g and b (§7)", (runner) => {
    fixture.check(runner, [["color(from white rec2100-pq calc(r - 0.1807) calc(g - 0.1807) calc(b - 0.1807))", fixture.gray(0.43642)],
        ["color(from white rec2100-hlg calc(r - 0.25) calc(g - 0.25) calc(b - 0.25))", fixture.gray(0.59654)],
        ["color(from white rec2100-linear calc(r * 0.4) calc(g * 0.3) calc(b * 0.2))", LINEAR_RGB],
        ["color(from #336699 rec2100-pq r g b)", "#336699"], ["color(from #336699 rec2100-hlg r g b)", "#336699"],
        ["color(from rgb(51 102 153 / 40%) rec2100-linear r g b)", "#336699", 0.4]]);
});

suite.test("color", "invalid color() values with the HDR spaces are dropped (§7)", (runner) => {
    fixture.invalid(runner, ["color(rec2100 0.5 0.5 0.5)", "color(rec2100-pq 0.5 0.5 0.5 0.5)", "color(rec2100-hlg 0.5, 0.5, 0.5)",
        "color(rec2100-linear 0.5 0.5 10deg)", "color(0.5 0.5 0.5 rec2100-pq)", "rec2100-pq(0.5 0.5 0.5)", "color(from red rec2100-linear x y z)"]);
});

suite.test("color", "function and color space names are case-insensitive (§4, §7)", (runner) => {
    fixture.same(runner, [["ICTCP(50% 0.05 0)", "ictcp(50% 0.05 0)"], ["JzAzBz(0.15 0.05 0)", "jzazbz(0.15 0.05 0)"], ["JzCzHz(0.15 0.05 90)", "jzczhz(0.15 0.05 90)"],
        ["color(REC2100-Linear 0.4 0.3 0.2)", LINEAR], ["Color-HDR(red 0, blue 2)", "red"]]);
});

suite.test("color", "the HDR notations are origin colors of the other color functions (§4)", (runner) => {
    fixture.check(runner, [["alpha(from " + LINEAR + " / 50%)", LINEAR_RGB, 0.5], ["rgb(from " + LINEAR + " r g b)", LINEAR_RGB],
        ["oklab(from ictcp(50% 0 0) l a b)", fixture.gray(0.70449)], ["lch(from color(rec2100-hlg 0.5 0.5 0.5) l c h)", fixture.gray(0.59654)],
        ["color-mix(in xyz-d65, color(rec2100-linear 0.8 0.6 0.4), black)", LINEAR_RGB]]);
});

suite.test("color", "the XYZ values of the colors in the headroom examples (§5, §5.1)", (runner) => {
    fixture.xyz(runner, [["color(rec2100-linear 0.9 1.0 0.8)", [0.852985, 0.961872, 0.876862]], ["color(rec2100-linear 1.8 2.0 1.5)", [1.689079, 1.917808, 1.647621]],
        ["color(display-p3 1 1 0.33)", [0.769877, 0.927768, 0.138005]], ["jzczhz(70% 0.14 100)", [18.601692, 21.489690, 7.772970]],
        ["ictcp(50% -0.3 0)", [0.313300, 0.475517, 0.0421576]], ["ictcp(85% -0.35 0.1)", [12.418719, 12.354680, 0.552709]]]);
});

suite.test("color", "color-hdr() of the examples in standard range (§5, §5.1)", (runner) => {
    fixture.same(runner, [["color-hdr(color(rec2100-linear 0.9 1.0 0.8) 0, color(rec2100-linear 1.8 2.0 1.5) 2)", "color(rec2100-linear 0.9 1.0 0.8)"],
        ["color-hdr(color(display-p3 1 1 0.33) 0.5, jzczhz(70% 0.14 100) 4)", "color(display-p3 1 1 0.33)"],
        ["color-hdr(var(--c1) 0, var(--c2) 4); --c1: ictcp(50% -0.3 0); --c2: ictcp(85% -0.35 0.1)", "ictcp(50% -0.3 0)"]]);
});

suite.test("color", "color-hdr() takes the number before the color, after it or not at all (§5)", (runner) => {
    // Both colors are equal where a number is missing, since the headroom it then stands for is not defined.
    fixture.check(runner, [["color-hdr(0 red, blue 2)", "#ff0000"], ["color-hdr(2 blue, 0 red)", "#ff0000"], ["color-hdr(red calc(1 - 1), calc(1 + 1) blue)", "#ff0000"],
        ["color-hdr(blue 0.02, red 0.01)", "#ff0000"], ["color-hdr(red, red 2)", "#ff0000"], ["color-hdr(red 0, red)", "#ff0000"]]);
});

suite.test("color", "color-hdr() keeps the alpha value of the color in use (§5.1)", (runner) => {
    fixture.check(runner, [["color-hdr(rgb(255 0 0 / 40%) 0, blue 2)", "#ff0000", 0.4], ["color-hdr(red 0, rgb(0 0 255 / 40%) 2)", "#ff0000", 1]]);
});

suite.test("color", "color-hdr() takes any color, currentcolor and another color-hdr() included (§5)", (runner) => {
    fixture.check(runner, [["color-hdr(color-hdr(red 0, blue 1) 0, yellow 2)", "#ff0000"], ["color-hdr(color-mix(in srgb, red, blue) 0, yellow 2)", "#800080"]]);
    const found = fixture.probe.painted(runner, "color: #008080; background: color-hdr(currentcolor 0, blue 2); dynamic-range-limit: standard");
    Expect.color(found.rgb, "#008080", "currentcolor");
});

suite.test("color", "color-hdr() between two equal colors is that color for every limit (§5.1)", (runner) => {
    fixture.probe.check(runner, ["standard", "constrained", "no-limit"].map((limit) => ["color-hdr(#336699 0, #336699 4); dynamic-range-limit: " + limit, "#336699"]));
});

suite.test("color", "invalid color-hdr() values are dropped (§5)", (runner) => {
    fixture.invalid(runner, ["color-hdr()", "color-hdr(red 0 blue 2)", "color-hdr(red 0%, blue 2)", "color-hdr(red 0px, blue 2)", "color-hdr(red 0 1, blue 2)",
        "color-hdr(0, 2)", "color-hdr(red 0, blue 2,)", "color-hdr(red 0, 2)", "color-hdr(red 0, blue -2)", "color-hdr(red 0, blue 0)"]);
});

suite.test("color", "HDR notations paint borders, outlines, text and gradients (§4)", (runner) => {
    const page = runner.render({
        xml: "<r><a>x</a><b/></r>",
        css: "r { padding: 20px; dynamic-range-limit: standard } a, b { display: block; width: 100px; height: 40px }"
            + " a { color: ictcp(50% 0 0); border: 5px solid " + LINEAR + "; outline: 5px solid color(rec2100-pq 0.4 0.4 0.4) }"
            + " b { margin-top: 20px; background: linear-gradient(" + LINEAR + ", " + LINEAR + ") }"
    }).page();
    const glyph = page.find("x").glyphs[0];
    Expect.color(fixture.probe.convert(glyph.color.space, glyph.color.rgb), fixture.gray(0.70449), "text");
    for (const [x, y, color, name] of [[22, 45, LINEAR_RGB, "border"], [17, 45, fixture.gray(0.43642), "outline"], [70, 110, LINEAR_RGB, "gradient"]]) {
        Expect.color(fixture.probe.at(page, x, y).rgb, color, name);
    }
});
