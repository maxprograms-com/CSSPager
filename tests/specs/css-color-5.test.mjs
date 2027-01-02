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

class Profiles {
    render(runner, rules, color) {
        return runner.render({
            xml: "<r><p>x</p></r>",
            files: { "test.icc": new IccProfile().rgb() },
            css: rules + " p { display: block; margin: 0; height: 100px; width: 100px; background-color: red; background-color: " + color + " }"
        });
    }

    fill(rendered) {
        const fills = rendered.page().of("fill");
        assert.equal(fills.length, 1, "one background");
        return fills[0];
    }

    components(rendered, expected, message) {
        const color = this.fill(rendered).color;
        assert.equal(color.space.family, "ICCBased", message + " space");
        assert.equal(color.components.length, expected.length, message + " count");
        expected.forEach((value, i) => Expect.near(color.components[i], value, message + " component " + i, 0.002));
    }

    isColor(rendered, expected, message) {
        Expect.color(this.fill(rendered).color.rgb, expected, message);
    }
}

class Functions {
    page(runner, value, color = "black") {
        // The first declaration stays in force when the second one is invalid.
        return runner.render({
            xml: "<r><a/></r>",
            css: "a { display: block; width: 100px; height: 100px; color: " + color + "; background-color: red; background-color: "
                + value + " }"
        }).page();
    }

    is(runner, value, expected, color = "black") {
        Expect.color(this.rgb(runner, value, color), expected, value);
    }

    rgb(runner, value, color = "black") {
        return probe.at(this.page(runner, value, color), 50, 50).rgb;
    }

    alpha(runner, value, expected, alpha) {
        const page = this.page(runner, value);
        assert.equal(page.of("fill").length, 1, value);
        const found = probe.at(page, 50, 50);
        Expect.color(found.rgb, expected, value);
        Expect.near(found.alpha, alpha, value + " alpha", 0.005);
    }

    invisible(runner, value) {
        for (const fill of this.page(runner, value).of("fill")) {
            Expect.near(fill.alpha, 0, value + " alpha", 0.005);
        }
    }

    invalid(runner, values) {
        for (const value of values) {
            this.is(runner, value, "#ff0000");
        }
    }

    percent(red, green, blue) {
        return [red / 100, green / 100, blue / 100];
    }

    same(runner, value, other) {
        this.is(runner, value, this.rgb(runner, other));
    }

    inherited(runner, value) {
        const page = runner.render({
            xml: "<r><a><b/></a></r>",
            css: "a { display: block; color: red; background-color: " + value + " } "
                + "b { display: block; width: 100px; height: 100px; color: lime; background-color: inherit }"
        }).page();
        return probe.at(page, 50, 50).rgb;
    }

    cmyk(runner, value, components, rgb) {
        // A CMYK device may be given the components themselves (10.3).
        const fill = this.page(runner, value).of("fill")[0];
        const space = fill.color.space;
        if ((space.family ?? space) === "DeviceCMYK") {
            components.forEach((expected, i) => Expect.near(fill.color.components[i], expected, value + " " + i, 0.005));
        } else {
            Expect.color(fill.color.rgb, rgb, value);
        }
    }
}

const suite = new SpecSuite("css-color-5");
const probe = new ColorProbe();
const functions = new Functions();

suite.test("color", "color-mix() mixes in the given space, Oklab when none is given (§3.1, §3.4)", (runner) => {
    functions.is(runner, "color-mix(in srgb, red, blue)", "#800080");
    functions.is(runner, "color-mix(in srgb, white, black)", "#808080");
    functions.is(runner, "color-mix(in lch, white, black)", "#777777");
    functions.is(runner, "color-mix(in xyz, white, black)", "#bcbcbc");
    functions.is(runner, "color-mix(in oklab, white, black)", "#636363");
    functions.is(runner, "color-mix(white, black)", "#636363");
    functions.is(runner, "color-mix(in lch, white, blue)", functions.percent(68.594, 53.794, 100));
    functions.is(runner, "color-mix(in oklch, white, blue)", functions.percent(45.304, 63.808, 100));
    functions.is(runner, "color-mix(in srgb, white, blue)", "#8080ff");
});

suite.test("color", "color-mix() examples of §3.3", (runner) => {
    functions.is(runner, "color-mix(in lch, peru 40%, palegoldenrod)", functions.percent(87.416, 76.036, 47.637));
    functions.is(runner, "color-mix(in lch, teal 65%, olive)", functions.percent(7.7377, 52.573, 37.3213));
    functions.is(runner, "color-mix(in oklab, teal, olive, blue)", functions.percent(15.62, 45.07, 58.8));
    functions.is(runner, "color-mix(in xyz-d50, rgb(82.02% 30.21% 35.02%) 75.23%, rgb(5.64% 55.94% 85.31%))",
        functions.percent(72.3, 38.639, 53.557));
    functions.invisible(runner, "color-mix(in oklch, teal 0%, olive 0%)");
});

suite.test("color", "color-mix() normalizes its percentages (§3.2)", (runner) => {
    const purple = functions.percent(68.51, 36.01, 68.29);
    for (const value of ["purple 50%, plum 50%", "purple 50%, plum", "purple, plum 50%", "purple, plum", "plum, purple",
        "purple 80%, plum 80%"]) {
        functions.is(runner, "color-mix(in lch, " + value + ")", purple);
    }
    functions.alpha(runner, "color-mix(in lch, purple 30%, plum 30%)", purple, 0.6);
    functions.is(runner, "color-mix(in srgb, red 25%, blue)", "#4000bf");
    functions.is(runner, "color-mix(in srgb, red, blue 25%)", "#bf0040");
    functions.is(runner, "color-mix(in srgb, 25% red, blue)", "#4000bf");
    functions.alpha(runner, "color-mix(in srgb, red 40%)", "#ff0000", 0.4);
});

suite.test("color", "color-mix() premultiplies the alpha (§3.5)", (runner) => {
    const mixed = functions.percent(53.846, 46.154, 0);
    functions.alpha(runner, "color-mix(in srgb, rgb(100% 0% 0% / 0.7) 25%, rgb(0% 100% 0% / 0.2))", mixed, 0.325);
    functions.alpha(runner, "color-mix(in srgb, rgb(100% 0% 0% / 0.7) 20%, rgb(0% 100% 0% / 0.2) 60%)", mixed, 0.26);
});

suite.test("color", "color-mix() takes a hue interpolation method in polar spaces (§3.3)", (runner) => {
    functions.is(runner, "color-mix(in hsl, red, blue)", "#ff00ff");
    functions.is(runner, "color-mix(in hsl shorter hue, red, blue)", "#ff00ff");
    functions.is(runner, "color-mix(in hsl longer hue, red, blue)", "#00ff00");
    functions.is(runner, "color-mix(in hsl increasing hue, red, blue)", "#00ff00");
    functions.is(runner, "color-mix(in hsl decreasing hue, red, blue)", "#ff00ff");
});

suite.test("color", "color-mix() keeps currentcolor until it is used (§10.1)", (runner) => {
    functions.is(runner, "color-mix(in srgb, currentcolor, red)", "#800080", "blue");
    const page = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; color: red; background-color: color-mix(in srgb, currentcolor, blue) } "
            + "b { display: block; width: 100px; height: 100px; color: lime; background-color: inherit }"
    }).page();
    Expect.color(probe.at(page, 50, 50).rgb, "#008080", "resolved against the child");
});

suite.test("color", "invalid color-mix() values are dropped (§3)", (runner) => {
    functions.invalid(runner, ["color-mix(in srgb, blue -10%, lime)", "color-mix(in srgb, blue 150%, lime)",
        "color-mix(in foo, blue, lime)", "color-mix(in srgb longer hue, blue, lime)", "color-mix(in --q, blue, lime)",
        "color-mix(in srgb blue, lime)", "color-mix(in srgb, blue lime)", "color-mix(in srgb)"]);
});

suite.test("color", "relative rgb() takes the channels of the origin color (§4.3)", (runner) => {
    functions.is(runner, "rgb(from indianred 255 g b)", "#ff5c5c");
    functions.alpha(runner, "rgb(from darkblue 16 32 b / 0.5)", "#10208b", 0.5);
    functions.alpha(runner, "rgb(from blue r g b / 80%)", "#0000ff", 0.8);
    functions.alpha(runner, "rgb(from rgb(0 0 255 / 0.4) r g b)", "#0000ff", 0.4);
    functions.alpha(runner, "rgb(from rgb(0 0 255 / 0.7) r g b / calc(alpha * 2))", "#0000ff", 1);
    functions.is(runner, "rgb(from rgb(0, 128, 0) r g b)", "#008000");
    functions.is(runner, "rgb(from red g r b)", "#00ff00");
    functions.is(runner, "rgb(from rgb(none 0 0) calc(r + 255) g b)", "#ff0000");
    functions.is(runner, "rgb(from currentcolor r g b)", "#008080", "teal");
    functions.is(runner, "rgb(from rgb(0 0 0 / 60%) alpha 153 153)", "#019999");
    const gray = "calc(r * .3 + g * .59 + b * .11)";
    for (const [origin, expected] of [["red", "#4d4d4d"], ["lime", "#969696"], ["darkolivegreen", "#5e5e5e"]]) {
        functions.is(runner, "rgb(from " + origin + " " + gray + " " + gray + " " + gray + ")", expected);
    }
    functions.invalid(runner, ["rgba(from darkblue 16, 32, b, 0.5)", "rgb(from blue h g b)", "rgb(from blue r g)"]);
});

suite.test("color", "relative hsl() and hwb() (§4.4, §4.5)", (runner) => {
    functions.is(runner, "hsl(from lightseagreen calc(h + 180) s l)", "#b22028");
    functions.is(runner, "hsl(from red 120 s l)", "#00ff00");
    functions.is(runner, "hwb(from red calc(h + 120) w b)", "#00ff00");
    functions.invalid(runner, ["hsl(from blue h, s, l)"]);
});

suite.test("color", "relative lab(), lch(), oklab() and oklch() (§4.6 to §4.9)", (runner) => {
    functions.is(runner, "lab(from orchid l 0 0)", functions.percent(59.515, 59.515, 59.515));
    functions.is(runner, "lch(from orchid l 0 h)", functions.percent(59.515, 59.515, 59.515));
    functions.is(runner, "lch(from peru calc(l * 0.8) c h)", functions.percent(66.1, 39.73, 12.44));
    functions.is(runner, "lch(from lightseagreen l c calc(h + 180))", functions.percent(88.2814, 51.1047, 58.3039));
    functions.is(runner, "oklab(from oklab(54.3% -22.5% -5%) calc(1.0 - l) calc(a * 0.8) b)", functions.percent(4.696, 39.17, 39.38));
    functions.is(runner, "oklch(from oklch(52.6% 0.115 44.6deg) l c calc(h + 90))", functions.percent(30.09, 47.36, 18.46));
});

suite.test("color", "relative color() keeps out of range components until the result (§4, §5.1)", (runner) => {
    functions.is(runner, "color(from color(display-p3 1 1 0) srgb r g calc(b + 0.5))", functions.percent(100, 100, 15.37));
    functions.is(runner, "color(from color(display-p3 0.7 0.5 0.2) xyz-d65 calc(x / 2) calc(y / 2) calc(z / 2))",
        functions.percent(53.617, 35.186, 6.4237));
    functions.alpha(runner, "color(from color(srgb 0 0 0 / 60%) srgb alpha 0.6 0.6 / 0.9)", "#999999", 0.9);
});

suite.test("color", "alpha() changes only the alpha of its origin color (§4.10)", (runner) => {
    functions.alpha(runner, "alpha(from blue / 0.7)", "#0000ff", 0.7);
    functions.alpha(runner, "alpha(from blue / 80%)", "#0000ff", 0.8);
    functions.alpha(runner, "alpha(from rgb(0 0 255 / 0.8) / calc(alpha * 0.5))", "#0000ff", 0.4);
    functions.invalid(runner, ["alpha(blue / 0.5)", "alpha(from blue, 0.5)", "alpha(from blue r g b / 0.5)"]);
});

suite.test("color", "device-cmyk() without a profile (§6)", (runner) => {
    functions.cmyk(runner, "device-cmyk(0 81% 81% 30%)", [0, 0.81, 0.81, 0.3], "#b22222");
    functions.cmyk(runner, "device-cmyk(0, 0.81, 0.81, 0.3)", [0, 0.81, 0.81, 0.3], "#b22222");
    functions.cmyk(runner, "device-cmyk(-1 2 200% none)", [0, 1, 1, 0], "#ff0000");
    assert.equal(functions.page(runner, "device-cmyk(0 0 0 1 / 50%)").of("fill")[0].alpha, 0.5);
    functions.invalid(runner, ["device-cmyk(0, 81%, 81%, 30%)", "device-cmyk(0 0 1)", "device-cmyk(0, 0, 0, 1, 0.5)"]);
});

suite.test("color", "light-dark() takes the light value on paper (§7)", (runner) => {
    functions.is(runner, "light-dark(blue, lime)", "#0000ff");
    functions.is(runner, "light-dark(currentcolor, lime)", "#008080", "teal");
    functions.invalid(runner, ["light-dark(blue)", "light-dark(blue, linear-gradient(lime, lime))", "light-dark(blue lime)"]);
    const image = (value) => runner.render({
        xml: "<r><a/></r>",
        css: "a { display: block; width: 100px; height: 100px; background-color: blue; background-image: " + value + " }"
    }).page().colorAt(50, 50);
    Expect.color(image("light-dark(linear-gradient(lime, lime), none)"), "#00ff00", "first image");
    Expect.color(image("light-dark(none, linear-gradient(lime, lime))"), "#0000ff", "none is transparent");
});

suite.test("color", "contrast-color() gives black or white (§8)", (runner) => {
    for (const [background, expected] of [["black", "#ffffff"], ["navy", "#ffffff"], ["white", "#000000"], ["yellow", "#000000"]]) {
        functions.is(runner, "contrast-color(" + background + ")", expected);
    }
    functions.is(runner, "contrast-color(currentcolor)", "#ffffff", "black");
    functions.invalid(runner, ["contrast-color()", "contrast-color(blue, lime)"]);
});

suite.test("color", "color-mix() keeps out of gamut components of its colors (§3.4)", (runner) => {
    const mix = "color-mix(in hsl, color(display-p3 0 1 0) 80%, yellow)";
    functions.is(runner, "color(from " + mix + " srgb calc(r + 0.5) calc(g - 0.5) calc(b + 0.5))",
        functions.percent(16.13, 59.43, 1.1));
});

suite.test("color", "the relative color examples of §4", (runner) => {
    functions.same(runner, "oklch(from gold l calc(c * 0.9) h)", "oklch(88.68% 0.164 95.33)");
    functions.alpha(runner, "alpha(from teal / 0.7)", "#008080", 0.7);
    functions.alpha(runner, "oklch(from oklch(78% 0.06 75 / 0.7) l c h / calc(alpha * 2))",
        functions.percent(80.93, 70, 55.27), 1);
    functions.is(runner, "lch(from lch(from orchid l 0 h) l 30 h)", functions.percent(72.71, 53.293, 71.224));
    functions.is(runner, "hsl(from lch(60% 90 320) calc(h - 120) s l)", functions.percent(33.428, 97.634, 86.056));
    functions.alpha(runner, "lab(from rgb(0 0 255 / 0.4) l a b / 100%)", "#0000ff", 1);
    functions.alpha(runner, "lab(from rgb(0 0 255 / 0.4) l a b / calc(alpha * 0.8))", "#0000ff", 0.32);
    const oklch = "oklch(60% 0.25 315 / ";
    const rgb = functions.percent(71.122, 22.105, 89.033);
    functions.alpha(runner, "alpha(from " + oklch + "0.3) / 80%)", rgb, 0.8);
    functions.alpha(runner, "alpha(from " + oklch + "0.8) / calc(alpha * 0.5))", rgb, 0.4);
});

suite.test("color", "rotating the hue may leave the gamut, and the value is kept (§4.8, §4.9)", (runner) => {
    // Negating the negative red channel shows it without any gamut mapping.
    for (const [space, expected] of [["lch", [0.6, 0.698, 0.772]], ["oklch", [0.6018, 0.7621, 0.8448]]]) {
        const value = "color(from " + space + "(from lch(60% 90 320) l c calc(h - 120)) srgb calc(r * -1) g b)";
        Expect.color(functions.rgb(runner, value), expected, value, 0.05);
    }
});

suite.test("color", "a missing hue of the origin color is carried forward (§4.2)", (runner) => {
    const darker = "oklch(from hsl(none 3% 50%) calc(l * 0.8) c h)";
    functions.is(runner, darker, functions.percent(37.86, 35.24, 35.91));
    functions.is(runner, "color-mix(in oklch, " + darker + " 100%, #4c3 0%)", functions.percent(34.96, 36.56, 34.72));
});

suite.test("color", "component keywords are numbers on the scale of their function (§4.3 to §4.9)", (runner) => {
    for (const [value, other] of [["lab(from lab(50% 100% 0) l calc(a - 125) b)", "lab(50% 0 0)"],
        ["lch(from lch(50% 100% 30) l calc(c - 150) h)", "lch(50% 0 0)"],
        ["oklab(from oklab(0.5 100% 0) l calc(a - 0.4) b)", "oklab(0.5 0 0)"],
        ["oklch(from oklch(0.5 100% 30) l calc(c - 0.4) h)", "oklab(0.5 0 0)"]]) {
        functions.same(runner, value, other);
    }
    for (const [value, expected] of [["hsl(from red h calc(s - 100) l)", "#808080"], ["hwb(from red h calc(w + 50) b)", "#ff8080"],
        ["rgb(from red calc(r - 255) g b)", "#000000"], ["color(from red srgb calc(r - 1) g b)", "#000000"],
        ["hsl(from hsl(450 100% 50%) 0 0% calc(h / 2))", "#737373"]]) {
        functions.is(runner, value, expected);
    }
    functions.invalid(runner, ["device-cmyk(from red c m y k)"]);
});

suite.test("color", "values using currentcolor are inherited unresolved (§10.1, §10.2)", (runner) => {
    for (const value of ["rgb(from currentcolor r g b)", "color-mix(in srgb, color-mix(in srgb, currentcolor, currentcolor), currentcolor)",
        "alpha(from currentcolor / 1)"]) {
        Expect.color(functions.inherited(runner, value), "#00ff00", value);
    }
});

suite.test("color", "contrast-color() meets the contrast of large text (§8)", (runner) => {
    const luminance = (rgb) => {
        const linear = rgb.map((value) => value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4));
        return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    };
    for (const background of ["#777777", "red", "lime", "blue", "teal", "orange", "rebeccapurple", "silver"]) {
        const behind = functions.rgb(runner, background);
        const chosen = functions.rgb(runner, "contrast-color(" + background + ")");
        assert.ok(chosen.every((value) => value < 0.012) || chosen.every((value) => value > 0.988), "black or white");
        const [low, high] = [luminance(behind), luminance(chosen)].sort((a, b) => a - b);
        assert.ok((high + 0.05) / (low + 0.05) >= 3, "contrast over " + background);
    }
});

const profiles = new Profiles();
const RULE = "@color-profile --p { src: url(\"test.icc\") }";

suite.test(["@color-profile", "@color-profile / src"], "writes colors in the profile", (runner) => {
    profiles.components(profiles.render(runner, RULE, "color(--p 1 0.5 0)"), [1, 0.5, 0], "numbers");
    profiles.components(profiles.render(runner, RULE, "color(--p 100% 50% 0%)"), [1, 0.5, 0], "percentages");
    profiles.components(profiles.render(runner, RULE, "color(--p 1)"), [1, 0, 0], "missing components are zero");
    profiles.components(profiles.render(runner, RULE, "color(--p 0 1 0 1)"), [0, 1, 0], "extra values are ignored");
    assert.equal(profiles.fill(profiles.render(runner, RULE, "color(--p 1 0 0)")).color.space.count, 3, "components of the profile");
});

suite.test(["@color-profile", "@color-profile / src"], "gives black and a warning when the profile cannot be used", (runner) => {
    const missing = profiles.render(runner, "@color-profile --p { src: url(\"missing.icc\") }", "color(--p 1 0 0)");
    profiles.isColor(missing, "#000000", "missing file");
    assert.ok(missing.warnings.length > 0, "a warning");
    profiles.isColor(profiles.render(runner, RULE, "color(--q 1 0 0)"), "#000000", "undeclared name");
});

suite.test("@color-profile", "keeps the alpha and lets the last rule of a name win", (runner) => {
    const half = profiles.fill(profiles.render(runner, RULE, "color(--p 1 0 0 / 0.5)"));
    Expect.near(half.alpha, 0.5, "alpha", 0.005);
    const missing = "@color-profile --p { src: url(\"missing.icc\") }";
    profiles.components(profiles.render(runner, missing + " " + RULE, "color(--p 0 1 0)"), [0, 1, 0], "last wins");
    profiles.isColor(profiles.render(runner, RULE + " " + missing, "color(--p 0 1 0)"), "#000000", "even if it fails");
});

suite.test("@color-profile / src", "accepts only the profile classes that describe a device or a space", (runner) => {
    const render = (kind) => {
        const data = new IccProfile().rgb();
        data.write(kind, 12, "latin1");
        return runner.render({
            xml: "<r><p>x</p></r>",
            files: { "kind.icc": data },
            css: "@color-profile --p { src: url(\"kind.icc\") } p { display: block; margin: 0; height: 100px; width: 100px; "
                + "background-color: red; background-color: color(--p 0 1 0) }"
        });
    };
    for (const kind of ["scnr", "mntr", "prtr", "spac"]) {
        profiles.components(render(kind), [0, 1, 0], kind);
    }
    for (const kind of ["abst", "link", "nmcl"]) {
        profiles.isColor(render(kind), "#000000", kind);
    }
    const text = runner.render({
        xml: "<r><p>x</p></r>",
        files: { "text.icc": "not a profile" },
        css: "@color-profile --p { src: url(\"text.icc\") } p { display: block; height: 100px; background-color: color(--p 0 1 0) }"
    });
    profiles.isColor(text, "#000000", "not parsed");
});

suite.test(["@color-profile", "@color-profile / components", "@color-profile / src"], "uses a CMYK profile", (runner) => {
    const render = (name, color) => runner.render({
        xml: "<r><p>x</p></r>",
        files: { "cmyk.icc": new IccProfile().cmyk() },
        css: "@color-profile " + name + " { src: url(\"cmyk.icc\"); components: c, m, y, k } "
            + "p { display: block; height: 100px; background-color: " + color + " }"
    });
    profiles.components(render("--c", "color(--c 0% 70% 20% 0%)"), [0, 0.7, 0.2, 0], "four components");
    profiles.components(render("--c", "color(--c 0 1)"), [0, 1, 0, 0], "the others are zero");
    profiles.components(render("--c", "color(from color(--c 0.1 0.2 0.3 0.4) --c k y m c)"), [0.4, 0.3, 0.2, 0.1],
        "by name");
    profiles.components(render("device-cmyk", "device-cmyk(0 0.7 0.2 0)"), [0, 0.7, 0.2, 0], "device-cmyk");
});

suite.test("@color-profile / components", "names the components for relative colors", (runner) => {
    const relative = "color(from color(--p 0 1 1) --p r g 0.2)";
    const rule = (value) => "@color-profile --p { src: url(\"test.icc\"); " + value + " }";
    profiles.components(profiles.render(runner, rule("components: r, g, b"), relative), [0, 1, 0.2], "named");
    profiles.isColor(profiles.render(runner, RULE, relative), "#ff0000", "invalid without the descriptor");
    profiles.isColor(profiles.render(runner, rule("components: r, none, b"), relative), "#ff0000", "none invalidates it");
    profiles.isColor(profiles.render(runner, rule("components: r, NONE, b"), relative), "#ff0000", "in any case");
    profiles.isColor(profiles.render(runner, rule("components: r g b"), relative), "#ff0000", "commas are required");
    profiles.components(profiles.render(runner, rule("components: x, y, z"), "color(from color(--p 0.1 0.2 0.3) --p z x y)"),
        [0.3, 0.1, 0.2], "any identifiers");
});

suite.test("@color-profile", "clamps the components and mixes in the profile space (§5.1, §9)", (runner) => {
    profiles.components(profiles.render(runner, RULE, "color(--p 2 -1 0.5)"), [1, 0, 0.5], "clamped");
    profiles.components(profiles.render(runner, RULE, "color-mix(in --p, color(--p 0 0 0), color(--p 1 1 1))"), [0.5, 0.5, 0.5],
        "mixed");
});

suite.test("@color-profile / components", "does not limit the components that can be written (§5.1)", (runner) => {
    const rule = (value) => "@color-profile --p { src: url(\"test.icc\"); components: " + value + " }";
    profiles.components(profiles.render(runner, rule("r, g"), "color(--p 0 1 1)"), [0, 1, 1], "more values than names");
    profiles.components(profiles.render(runner, rule("mi, pi, ni"),
        "color(from color(--p 35% 20% 8%) --p mi calc(pi * 2) calc(ni / 2))"), [0.35, 1, 0.04], "pi is the constant in calc()");
});

suite.test("@color-profile / rendering-intent", "records the intent", (runner) => {
    const intent = (value) => profiles.fill(profiles.render(runner, "@color-profile --p { src: url(\"test.icc\"); " + value + " }",
        "color(--p 1 0 0)")).intent ?? "RelativeColorimetric";
    assert.equal(intent(""), "RelativeColorimetric", "initial");
    assert.equal(intent("rendering-intent: perceptual"), "Perceptual");
    assert.equal(intent("rendering-intent: saturation"), "Saturation");
    assert.equal(intent("rendering-intent: absolute-colorimetric"), "AbsoluteColorimetric");
    assert.equal(intent("rendering-intent: relative-colorimetric"), "RelativeColorimetric");
});
