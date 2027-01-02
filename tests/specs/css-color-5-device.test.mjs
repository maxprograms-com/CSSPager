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
import { ColorProbe } from "../support/ColorProbe.mjs";
import { Expect } from "../support/Expect.mjs";
import { IccProfile } from "../support/IccProfile.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RULE = "@color-profile --p { src: url(\"rgb.icc\"); components: r, g, b }";
const CMYK = "@color-profile --c { src: url(\"cmyk.icc\"); components: cyan, magenta, yellow, black }";

class Devices {
    render(runner, rules, declarations) {
        return runner.render({
            xml: "<r><a/></r>",
            files: { "rgb.icc": new IccProfile().rgb(), "cmyk.icc": new IccProfile().cmyk() },
            css: "a { display: block; width: 100px; height: 100px; background-color: red } " + rules + " a { " + declarations + " }"
        }).page();
    }

    found(runner, rules, color) {
        return probe.at(this.render(runner, rules, "background-color: " + color), 50, 50);
    }

    components(runner, rules, color, expected, alpha = 1) {
        const page = this.render(runner, rules, color === undefined ? "" : "background-color: " + color);
        const fill = page.of("fill")[0];
        const message = color ?? "color of the rules";
        assert.equal(fill.color.space.family, "ICCBased", message + " space");
        assert.equal(fill.color.components.length, expected.length, message + " count");
        expected.forEach((value, i) => Expect.near(fill.color.components[i], value, message + " component " + i, 0.004));
        Expect.near(fill.alpha, alpha, message + " alpha", 0.005);
    }

    naive(runner, rules, expectations) {
        // Going through rgb() gives the converted color even when the PDF keeps the four components.
        for (const [value, expected, alpha = 1] of expectations) {
            const found = this.found(runner, rules, "rgb(from " + value + " r g b)");
            Expect.color(found.rgb, expected, value);
            Expect.near(found.alpha, alpha, value + " alpha", 0.005);
        }
    }

    invalid(runner, rules, values) {
        for (const value of values) {
            Expect.color(this.found(runner, rules, value).rgb, "#ff0000", "invalid " + value);
        }
    }
}

const suite = new SpecSuite("css-color-5-device");
const probe = new ColorProbe();
const devices = new Devices();

suite.test("@color-profile / components", "the components can have long names (§5.3)", (runner) => {
    devices.components(runner, CMYK, "color(from color(--c 0.1 0.2 0.3 0.4) --c black yellow magenta cyan)", [0.4, 0.3, 0.2, 0.1]);
    devices.invalid(runner, CMYK, ["color(from color(--c 0.1 0.2 0.3 0.4) --c c m y k)"]);
});

suite.test("@color-profile / components", "the origin color is converted to the space of the profile (§5.1)", (runner) => {
    devices.components(runner, RULE, "color(from white --p r g b)", [1, 1, 1]);
    devices.components(runner, RULE, "color(from black --p r g calc(b + 0.5))", [0, 0, 0.5]);
});

suite.test("@color-profile / components", "components are numbers from 0 to 1 (§5.1)", (runner) => {
    devices.components(runner, RULE, "color(from color(--p 40% 20% 80%) --p calc(r / 2) calc(g + 0.5) 10%)", [0.2, 0.7, 0.1]);
});

suite.test("@color-profile / components", "a value without a name cannot be used in a relative color (§5.1)", (runner) => {
    const rule = "@color-profile --p { src: url(\"rgb.icc\"); components: r, g }";
    devices.components(runner, rule, "color(from color(--p 0.1 0.2 0.3) --p g r 0.5)", [0.2, 0.1, 0.5]);
    devices.invalid(runner, rule, ["color(from color(--p 0.1 0.2 0.3) --p g r b)"]);
});

suite.test("@color-profile", "the alpha keyword is not defined for custom spaces (§5.1)", (runner) => {
    devices.invalid(runner, RULE, ["color(from color(--p 0 0 1 / 0.5) --p r g b / alpha)"]);
});

suite.test("@color-profile", "a relative color takes the alpha of the origin or its own (§4.1, §5.1)", (runner) => {
    devices.components(runner, RULE, "color(from color(--p 0 0 1 / 0.5) --p r g b)", [0, 0, 1], 0.5);
    devices.components(runner, RULE, "color(from color(--p 0 0 1 / 0.5) --p r g b / 0.25)", [0, 0, 1], 0.25);
});

suite.test("@color-profile", "none is a zero component or a zero alpha (§5)", (runner) => {
    devices.components(runner, RULE, "color(--p none 1 none)", [0, 1, 0]);
    Expect.near(devices.found(runner, RULE, "color(--p 0 0 1 / none)").alpha, 0, "alpha", 0.005);
});

suite.test("@color-profile", "the name of the profile is case sensitive (§5.3)", (runner) => {
    devices.components(runner, RULE + " @color-profile --P { src: url(\"cmyk.icc\") }", "color(--p 0 0 1)", [0, 0, 1]);
    devices.components(runner, RULE + " @color-profile --P { src: url(\"cmyk.icc\") }", "color(--P 0 0 1 0)", [0, 0, 1, 0]);
});

suite.test("@color-profile", "the name is a dashed identifier or device-cmyk (§5.3)", (runner) => {
    for (const name of ["", "p", "\"--p\"", "--p --q", "srgb"]) {
        devices.components(runner, RULE + " @color-profile " + name + " { src: url(\"cmyk.icc\") }", "color(--p 0 0 1)", [0, 0, 1]);
    }
});

suite.test("@color-profile", "the rule can follow its use (§5.2)", (runner) => {
    devices.components(runner, "a { background-color: color(--p 0 0 1) } " + RULE, undefined, [0, 0, 1]);
});

suite.test("@color-profile", "the rule obeys the media queries around it (§5.3)", (runner) => {
    devices.components(runner, RULE + " @media screen { @color-profile --p { src: url(\"cmyk.icc\") } }", "color(--p 0 0 1)", [0, 0, 1]);
    devices.components(runner, "@media print { " + RULE + " }", "color(--p 0 0 1)", [0, 0, 1]);
});

suite.test("@color-profile / src", "without src there is no profile (§5.1, §5.3)", (runner) => {
    const found = devices.found(runner, "@color-profile --p { components: r, g, b }", "color(--p 0 0 1)");
    Expect.color(found.rgb, "#000000", "invalid color");
});

suite.test("@color-profile / src", "src takes one url() and nothing else (§5.3)", (runner) => {
    for (const value of ["\"cmyk.icc\"", "none", "url(\"cmyk.icc\") url(\"cmyk.icc\")", "url(\"cmyk.icc\"), url(\"cmyk.icc\")"]) {
        devices.components(runner, "@color-profile --p { src: url(\"rgb.icc\"); src: " + value + " }", "color(--p 0 0 1)", [0, 0, 1]);
    }
});

suite.test("@color-profile / rendering-intent", "an invalid value is ignored and case does not matter (§5.3)", (runner) => {
    const intent = (value) => devices.render(runner, "@color-profile --p { src: url(\"rgb.icc\"); " + value + " }",
        "background-color: color(--p 0 0 1)").of("fill")[0].intent;
    assert.equal(intent("rendering-intent: perceptual; rendering-intent: vivid"), "Perceptual");
    assert.equal(intent("rendering-intent: saturation; rendering-intent: perceptual saturation"), "Saturation");
    assert.equal(intent("RENDERING-INTENT: PERCEPTUAL"), "Perceptual");
});

suite.test("@color-profile", "the printed color of the fallback example (§5.4)", (runner) => {
    devices.components(runner, CMYK + " @media (color-gamut: srgb) { a { background-color: rgb(8.154% 60.9704% 37.184%) } } "
        + "@media print, (color-gamut: p3) { a { background-color: color(--c 90% 0% 90% 0%) } }", undefined, [0.9, 0, 0.9, 0]);
});

suite.test("@color-profile", "a profiled color takes part in mixtures, relative colors and gradients (§5.4)", (runner) => {
    const mixed = devices.found(runner, RULE, "color-mix(in srgb, color(--p 0 0 1), black)");
    Expect.color(mixed.rgb, [0, 0, 0.5], "mixture", 0.03);
    Expect.color(devices.found(runner, RULE, "rgb(from color(--p 0 0 1) r b b)").rgb, "#00ffff", "relative", 0.03);
    const page = devices.render(runner, RULE, "background-image: linear-gradient(90deg in srgb, color(--p 0 0 1), black)");
    Expect.color(probe.at(page, 50, 50).rgb, [0, 0, 0.5], "gradient", 0.03);
});

suite.test("@color-profile", "a CMYK color mixes with its Lab value (§5.4, §5.5)", (runner) => {
    // One ink of the test profile has a lightness of 195 / 255.
    const mixed = devices.found(runner, CMYK, "color-mix(in lab, color(--c 1 0 0 0), color(--c 1 0 0 0))");
    Expect.color(mixed.rgb, probe.painted(runner, "background-color: lab(76.4706% 0 0)").rgb, "Lab of the profile", 0.02);
});

suite.test("@color-profile", "a custom space takes no hue method (§9.1)", (runner) => {
    devices.invalid(runner, RULE, ["color-mix(in --p shorter hue, color(--p 0 0 1), blue)", "color-mix(in --p longer hue, blue, lime)"]);
});

suite.test("@color-profile", "a gradient is interpolated in a custom space (§9.1)", (runner) => {
    // Half way in a space of gamma 2.2 is the component 0.5 of the profile.
    const page = devices.render(runner, RULE, "background-image: linear-gradient(90deg in --p, color(--p 0 0 0), color(--p 1 1 1))");
    const expected = devices.found(runner, RULE, "color(--p 0.5 0.5 0.5)").rgb;
    Expect.color(probe.at(page, 50, 50).rgb, expected, "middle", 0.03);
    const dropped = devices.render(runner, RULE, "background-image: linear-gradient(blue, blue); background-image: linear-gradient(in --q, lime, lime)");
    Expect.color(probe.at(dropped, 50, 50).rgb, "#0000ff", "undeclared space");
});

suite.test("color", "the naive conversion of device-cmyk() (§6.1)", (runner) => {
    devices.naive(runner, "", [["device-cmyk(0 0 0 0)", "#ffffff"], ["device-cmyk(1 0 0 0)", "#00ffff"], ["device-cmyk(0 1 0 0)", "#ff00ff"],
        ["device-cmyk(0 0 1 0)", "#ffff00"], ["device-cmyk(0 0 0 1)", "#000000"], ["device-cmyk(0.2 0.4 0.6 0.1)", [0.72, 0.54, 0.36]],
        ["device-cmyk(0 81% 81% 30%)", "#b22222"]]);
});

suite.test("color", "device-cmyk() clamps its components (§6)", (runner) => {
    devices.naive(runner, "", [["device-cmyk(-1 2 0 0)", "#ff00ff"], ["device-cmyk(150% -20% 0% -5%)", "#00ffff"], ["device-cmyk(1, 5, -3, 0)", "#0000ff"]]);
});

suite.test("color", "device-cmyk() takes none and an alpha (§6)", (runner) => {
    devices.naive(runner, "", [["device-cmyk(1 1 none none)", "#0000ff"], ["device-cmyk(1 1 0 0 / 0.5)", "#0000ff", 0.5],
        ["device-cmyk(100% 1 0 0% / 25%)", "#0000ff", 0.25], ["DEVICE-CMYK(1 1 0 0 / 3)", "#0000ff", 1]]);
    const found = probe.batch(runner, ["device-cmyk(1 1 0 0 / none)"])[0];
    Expect.near(found.alpha, 0, "missing alpha", 0.005);
});

suite.test("color", "the grammar of device-cmyk() (§6)", (runner) => {
    devices.invalid(runner, "", ["device-cmyk()", "device-cmyk(1 1 0 0 0.5)", "device-cmyk(1 1 0 0, 0.5)", "device-cmyk(1, 1 0, 0)", "device-cmyk(1, 1, 0, none)",
        "device-cmyk(1, 1, 0, 0 / 0.5)", "device-cmyk(1deg 1 0 0)", "device-cmyk(1 1 0 0 /)"]);
});

suite.test("background-image", "device-cmyk() in a gradient uses its converted color (§6)", (runner) => {
    const page = probe.box(runner, "background-image: linear-gradient(90deg in srgb, device-cmyk(0 1 1 0), device-cmyk(1 1 0 0))");
    Expect.color(probe.at(page, 50, 50).rgb, "#800080", "middle", 0.03);
});

suite.test("@color-profile", "device-cmyk() is the Lab value of a valid CMYK profile (§6)", (runner) => {
    const rule = "@color-profile device-cmyk { src: url(\"cmyk.icc\") }";
    for (const [value, lightness] of [["device-cmyk(1 0 0 0)", "76.4706%"], ["device-cmyk(1 1 0 0)", "52.9412%"], ["device-cmyk(0 0 0 0)", "100%"]]) {
        const found = devices.found(runner, rule, "lab(from " + value + " l a b)");
        Expect.color(found.rgb, probe.painted(runner, "background-color: lab(" + lightness + " 0 0)").rgb, value, 0.02);
    }
});

suite.test("@color-profile", "device-cmyk() is converted naively when the profile cannot be used (§6)", (runner) => {
    for (const file of ["rgb.icc", "missing.icc"]) {
        devices.naive(runner, "@color-profile device-cmyk { src: url(\"" + file + "\") }", [["device-cmyk(1 0 0 0)", "#00ffff"]]);
    }
});

suite.test("color", "the light values of the examples of light-dark() (§7)", (runner) => {
    probe.check(runner, [["light-dark(blue, #81D9FE)", "#0000ff"], ["light-dark(white, black)", "#ffffff"], ["LIGHT-DARK(BLUE, RED)", "#0000ff"],
        ["light-dark(light-dark(blue, red), red)", "#0000ff"], ["light-dark(rgb(0 0 255 / 0.5), red)", "#0000ff", 0.5]]);
});

suite.test("color", "light-dark() takes two colors where a color is expected (§7)", (runner) => {
    probe.invalid(runner, ["light-dark()", "light-dark(red)", "light-dark(red, blue, white)", "light-dark(red blue)", "light-dark(none, red)", "light-dark(red, none)",
        "light-dark(none, none)", "light-dark(linear-gradient(red, red), linear-gradient(red, red))", "light-dark(red, 10%)"]);
});

suite.test("background-image", "light-dark() takes two images where an image is expected (§7)", (runner) => {
    const image = (value) => probe.painted(runner, "background-color: blue; background-image: linear-gradient(lime, lime); background-image: " + value).rgb;
    Expect.color(image("light-dark(linear-gradient(red, red), linear-gradient(blue, blue))"), "#ff0000", "two images");
    Expect.color(image("light-dark(none, none)"), "#0000ff", "two transparent images");
    for (const value of ["light-dark(linear-gradient(red, red), red)", "light-dark(red, red)", "light-dark(red, none)", "light-dark(none)"]) {
        Expect.color(image(value), "#00ff00", "invalid " + value);
    }
});

suite.test("list-style-image", "none inside light-dark() is a transparent image and not the lack of one (§7)", (runner) => {
    const glyphs = (value) => runner.render({
        xml: "<r><a>x</a></r>",
        css: "a { display: list-item; margin-left: 60px; list-style: decimal inside; list-style-image: " + value + " }"
    }).page().of("glyph").map((glyph) => glyph.text).join("");
    assert.ok(glyphs("none").includes("1"), "the number is the marker without an image");
    assert.equal(glyphs("light-dark(none, linear-gradient(red, red))").trim(), "x", "the transparent image replaces the number");
});

suite.test("border-top-color", "light-dark() and contrast-color() are colors for any property (§2)", (runner) => {
    const page = probe.box(runner, "background-color: red; border-top: 20px solid light-dark(blue, red); border-bottom: 20px solid contrast-color(black)");
    Expect.color(probe.at(page, 50, 10).rgb, "#0000ff", "light-dark()");
    Expect.color(probe.at(page, 50, 130).rgb, "#ffffff", "contrast-color()");
});

suite.test("color", "contrast-color() takes any color (§8)", (runner) => {
    probe.check(runner, [["contrast-color(color(display-p3 0 0 0))", "#ffffff"], ["contrast-color(lab(100% 0 0))", "#000000"], ["CONTRAST-COLOR(#EEE)", "#000000"],
        ["contrast-color(rgb(from white r g b))", "#000000"], ["contrast-color(contrast-color(black))", "#000000"], ["contrast-color(light-dark(#222, white))", "#ffffff"]]);
});

suite.test("color", "contrast-color() takes exactly one color (§8)", (runner) => {
    probe.invalid(runner, ["contrast-color()", "contrast-color(red blue)", "contrast-color(red, blue)", "contrast-color(none)", "contrast-color(red 50%)"]);
});

suite.test("background-color", "contrast-color() of currentcolor is inherited unresolved (§8, §10.1)", (runner) => {
    const page = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; color: black; background-color: contrast-color(currentcolor) } "
            + "b { display: block; width: 100px; height: 100px; color: white; background-color: inherit }"
    }).page();
    Expect.color(probe.at(page, 50, 50).rgb, "#000000", "contrast with the color of the child");
});
