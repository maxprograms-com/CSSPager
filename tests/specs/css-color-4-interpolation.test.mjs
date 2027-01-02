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
import { SpecSuite } from "../support/SpecSuite.mjs";

const RECTANGULAR = ["srgb", "srgb-linear", "display-p3", "display-p3-linear", "a98-rgb", "prophoto-rgb", "rec2020", "lab", "oklab", "xyz",
    "xyz-d50", "xyz-d65"];
const POLAR = ["hsl", "hwb", "lch", "oklch"];

class Gradients {
    middle(runner, gradient, extra = "") {
        return probe.painted(runner, "background-image: linear-gradient(" + gradient + "); " + extra).rgb;
    }

    matches(runner, pairs) {
        // A style query on color holds when the two colors are equivalent.
        let xml = "<r>";
        let css = "r > * { display: block; width: 100px; height: 2px } r > * > b { display: block; width: 100px; height: 2px }";
        pairs.forEach(([first, second], i) => {
            xml += "<c" + i + "><b/></c" + i + ">";
            css += "\nc" + i + " { color: " + first + " } @container style(color: " + second + ") { c" + i + " > b { background: #123456 } }";
        });
        const page = runner.render({ xml: xml + "</r>", css }).page();
        return pairs.map((pair, i) => probe.at(page, 50, i * 2 + 1).rgb !== undefined);
    }
}

const suite = new SpecSuite("css-color-4-interpolation");
const probe = new ColorProbe();
const gradients = new Gradients();

suite.test("color", "a missing component takes the value of the other color (§4.4)", (runner) => {
    probe.same(runner, [
        ["color-mix(in hsl, white 30%, green 70%)", "hsl(120 70% 47.569%)"],
        ["color-mix(in oklch, oklch(none 0 none), oklch(0.6 0.1 30))", "oklch(0.6 0.05 30)"],
        ["color-mix(in oklch, oklch(0.6 0.1 30), oklch(none 0 none))", "oklch(0.6 0.05 30)"]
    ]);
});

suite.test("color", "a powerless hue counts only after a conversion (§4.4.1)", (runner) => {
    probe.same(runner, [
        ["color-mix(in oklch, oklch(0.6 0 0), oklch(0.6 0.2 120))", "oklch(0.6 0.1 60)"],
        ["color-mix(in oklch, oklab(0.6 0 0), oklch(0.6 0.2 120))", "oklch(0.6 0.1 120)"]
    ]);
});

suite.test("color", "an achromatic color has a powerless hue in every polar space (§4.4.1, §7, §8, §9)", (runner) => {
    probe.same(runner, [
        ["color-mix(in hsl, rgb(128 128 128), hsl(120 100% 50%))", "hsl(120 50% 50.098%)"],
        ["color-mix(in hwb, rgb(128 128 128), hwb(120 0% 0%))", "hwb(120 25.098% 24.902%)"],
        ["color-mix(in lch, lab(50 0 0), lch(50 40 120))", "lch(50 20 120)"],
        ["color-mix(in lch, white, lch(50 40 120))", "lch(75 20 120)"],
        ["color-mix(in oklch, black, oklch(0.6 0.1 120))", "oklch(0.3 0.05 120)"],
        ["color-mix(in oklch, white, oklch(0.6 0.1 120))", "oklch(0.8 0.05 120)"]
    ]);
});

suite.test("color", "equivalent colors (§12)", (runner) => {
    const pairs = [["red", "rgb(255, 0, 0)"], ["red", "color(srgb 1 0 0)"], ["red", "color(display-p3 0.91748756 0.20028681 0.13856059)"],
        ["hsl(0 0% 50%)", "hsl(200 0% 50%)"], ["white", "hwb(120 100% 0%)"], ["oklch(50% 0 40)", "oklch(50% 0 200)"],
        ["lch(50% 0.001 30)", "lch(50% 0.001 200)"], ["lch(50% 30 0)", "lch(50% 30 360)"], ["red", "color(srgb-linear 1 0 0)"],
        ["color(display-p3 1 1 1)", "white"], ["red", "red"]];
    gradients.matches(runner, pairs).forEach((found, i) => assert.ok(found, pairs[i].join(" is ")));
});

suite.test("color", "colors that are not equivalent (§12)", (runner) => {
    const pairs = [["#ff000080", "rgb(255 0 0 / 50%)"], ["rgb(none 128 0)", "rgb(0 128 0)"], ["oklch(50% 0 none)", "oklab(50% 0 0)"],
        ["lab(50% 0 0)", "oklab(0.5 0 0)"], ["red", "blue"]];
    gradients.matches(runner, pairs).forEach((found, i) => assert.ok(!found, pairs[i].join(" is not ")));
});

suite.test("color", "the swatches of the examples in §12", (runner) => {
    probe.check(runner, [["oklch(50% 0 40)", probe.percent(38.8573, 38.8573, 38.8573)], ["lab(50% 0 0)", probe.percent(46.6327, 46.6327, 46.6327)],
        ["lch(50% 30 0)", probe.percent(64.9582, 38.5878, 47.1578)]]);
});

suite.test("color", "every rectangular and polar space is an interpolation space (§13.3)", (runner) => {
    // The mixture of a color with itself is that color in all of them.
    probe.check(runner, [...RECTANGULAR, ...POLAR].flatMap((space) => [["color-mix(in " + space + ", #7654cd, #7654cd)", "#7654cd"],
        ["color-mix(in " + space + ", #daa520, #daa520)", "#daa520"]]));
});

suite.test("color", "the mixture is linear in the components of the interpolation space (§13.2)", (runner) => {
    probe.same(runner, ["srgb", "srgb-linear", "display-p3", "display-p3-linear", "a98-rgb", "prophoto-rgb", "rec2020", "xyz", "xyz-d50",
        "xyz-d65"].map((space) => ["color-mix(in " + space + ", color(" + space + " 0.6 0.5 0.3) 25%, color(" + space + " 0.4 0.5 0.7))",
        "color(" + space + " 0.45 0.5 0.6)"]).concat([
        ["color-mix(in lab, lab(40 20 10) 25%, lab(60 -20 30))", "lab(55 -10 25)"],
        ["color-mix(in oklab, oklab(0.4 0.04 0.02) 25%, oklab(0.6 -0.04 0.06))", "oklab(0.55 -0.02 0.05)"]
    ]));
});

suite.test("color", "a hue method follows a polar space and the word hue (§13.3)", (runner) => {
    probe.invalid(runner, ["color-mix(in srgb longer hue, red, blue)", "color-mix(in lab shorter hue, red, blue)",
        "color-mix(in oklch longer, red, blue)", "color-mix(in oklch hue, red, blue)", "color-mix(in longer hue oklch, red, blue)",
        "color-mix(in oklch specified hue, red, blue)", "color-mix(in nowhere, red, blue)", "color-mix(oklch, red, blue)"]);
    for (const method of ["in srgb longer hue", "in oklch longer", "in nowhere"]) {
        const page = probe.box(runner, "background: lime; background: linear-gradient(" + method + ", red, blue)");
        Expect.color(probe.at(page, 50, 50).rgb, "#00ff00", method);
    }
});

suite.test("color", "colors that interpolate in sRGB (§13.3)", (runner) => {
    for (const [colors, expected] of [
        ["hsl(120 100% 25%), hsl(240 100% 50%)", [0, 0.25, 0.5]], ["hsl(120, 100%, 25%), hsla(240, 100%, 50%, 1)", [0, 0.25, 0.5]],
        ["hwb(120 0% 50%), hwb(240 0% 0%)", [0, 0.25, 0.5]], ["rgb(0 128 0), rgba(0, 0, 255, 1)", [0, 0.25, 0.5]],
        ["rgb(0% 50% 0%), #0000ff", [0, 0.25, 0.5]], ["green, #00f", [0, 0.25, 0.5]], ["GREEN, #00ff", [0, 0.25, 0.5]]
    ]) {
        Expect.color(gradients.middle(runner, "90deg, " + colors), expected, colors, 0.02);
    }
    Expect.color(gradients.middle(runner, "90deg, currentcolor, blue", "color: red"), "#800080", "currentcolor", 0.02);
});

suite.test("color", "system colors interpolate in sRGB, the deprecated ones too (§13.3)", (runner) => {
    for (const name of ["Canvas", "Mark", "ButtonFace", "Window", "ThreeDFace"]) {
        const half = probe.painted(runner, "background: " + name).rgb.map((value) => value / 2);
        Expect.color(gradients.middle(runner, "90deg, " + name + ", black"), half, name, 0.02);
    }
});

suite.test("color", "a color of the green example fades to transparent in sRGB (§13.3, §13.5)", (runner) => {
    const page = probe.box(runner, "background-image: linear-gradient(90deg, hsl(120 100% 25%), transparent)");
    Expect.color(page.seenAt(50, 50), [0.5, 0.75, 0.5], "half transparent green over white", 0.03);
    Expect.color(page.seenAt(25, 50), [0.25, 0.625, 0.25], "three quarters", 0.03);
});

suite.test("color", "one modern color moves the interpolation to Oklab (§13.3)", (runner) => {
    for (const colors of ["hsl(120 none 25%), blue", "hwb(none 0% 0%), blue", "green, lab(50 20 20)", "green, color(display-p3 0 0 1)",
        "color(srgb 0 0.5 0), blue", "green, oklch(0.5 0.1 200)"]) {
        const expected = probe.painted(runner, "background: color-mix(in oklab, " + colors + ")").rgb;
        Expect.color(gradients.middle(runner, "90deg, " + colors), expected, colors, 0.03);
    }
});

suite.test("color", "an explicit space overrides the default (§13.3)", (runner) => {
    for (const [gradient, expected] of [
        ["90deg in srgb, color(srgb 1 0 0), blue", [0.5, 0, 0.5]], ["in srgb 90deg, color(srgb 1 0 0), blue", [0.5, 0, 0.5]],
        ["90deg in srgb-linear, red, blue", [0.7354, 0, 0.7354]], ["90deg in hsl, red, lime", [1, 1, 0]],
        ["90deg in hsl longer hue, red, lime", [0, 0, 1]], ["90deg in hwb, red, lime", [1, 1, 0]]
    ]) {
        Expect.color(gradients.middle(runner, gradient), expected, gradient, 0.03);
    }
    for (const space of ["oklab", "lab", "xyz", "lch", "oklch"]) {
        const colors = "rgb(120 100 80), rgb(80 100 140)";
        const expected = probe.painted(runner, "background: color-mix(in " + space + ", " + colors + ")").rgb;
        Expect.color(gradients.middle(runner, "90deg in " + space + ", " + colors), expected, space, 0.03);
    }
});

suite.test("color", "currentcolor takes part with its used value (§13)", (runner) => {
    for (const [color, expected] of [["red", "#800080"], ["lime", "#008080"]]) {
        const found = probe.painted(runner, "color: " + color + "; background: color-mix(in srgb, currentcolor, blue)");
        Expect.color(found.rgb, expected, color);
    }
});

suite.test("color", "a component missing in both colors stays missing (§13.4)", (runner) => {
    probe.same(runner, [
        ["color-mix(in lab, lab(50 none 20), lab(70 none 40))", "lab(60 0 30)"],
        ["color-mix(in lab, color-mix(in lab, lab(50 none 20), lab(50 none 20)), lab(50 40 20))", "lab(50 40 20)"],
        ["color-mix(in oklch, color-mix(in oklch, oklch(0.6 0.1 none), oklch(0.6 0.1 none)), oklch(0.6 0.1 120))", "oklch(0.6 0.1 120)"]
    ]);
});

suite.test("color", "reds, greens and blues are analogous in the RGB and XYZ spaces (§13.4)", (runner) => {
    // The missing component is a zero in the conversion and then takes the value of the other color.
    probe.same(runner, [
        ["color-mix(in srgb-linear, color(xyz none 0.2 0.2), color(srgb-linear 0.6 0.4 0.4))", "color(srgb-linear 0.6 0.39176 0.28530)"],
        ["color-mix(in srgb-linear, color(xyz 0.2 none 0.2), color(srgb-linear 0.6 0.4 0.4))", "color(srgb-linear 0.57424 0.4 0.31126)"],
        ["color-mix(in srgb-linear, color(xyz 0.2 0.2 none), color(srgb-linear 0.6 0.4 0.4))", "color(srgb-linear 0.47036 0.29067 0.4)"]
    ]);
});

suite.test("color", "lightness, colorfulness, hue and the opponent axes are analogous (§13.4)", (runner) => {
    probe.same(runner, [
        ["color-mix(in lab, oklab(none 0 0), lab(60 0 0))", "lab(60 0 0)"],
        ["color-mix(in lch, oklch(none 0 0), lch(60 20 40))", "lch(60 10 40)"],
        ["color-mix(in oklab, lab(50 none 0), oklab(0.6 0.1 0))", "oklab(0.58448 0.1 0)"],
        ["color-mix(in oklab, lab(50 0 none), oklab(0.6 0 0.1))", "oklab(0.58448 0 0.1)"],
        ["color-mix(in oklch, hsl(120 none 50%), oklch(0.6 0.1 120))", "oklch(0.5991 0.1 120)"],
        ["color-mix(in lch, oklch(0.6 0 none), lch(60 20 200))", "lch(56.8 10 200)"]
    ]);
    const hue = probe.painted(runner, "background: color-mix(in oklch, hsl(none 50% 50%) 20%, oklch(0.6 0.05 200))").rgb;
    Expect.near(probe.oklch(hue).hue, 200, "a missing hue takes the other one", 1);
});

suite.test("color", "whiteness and blackness have no analogous component (§13.4)", (runner) => {
    probe.same(runner, [["color-mix(in hsl, hwb(120 none 0%), hsl(120 50% 50%))", "hsl(120 75% 50%)"],
        ["color-mix(in hsl, hwb(120 0% none), hsl(120 50% 50%))", "hsl(120 75% 50%)"]]);
});

suite.test("color", "a missing alpha takes the alpha of the other color before the premultiplication (§13.4, §13.5)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, rgb(255 0 0 / none), rgb(0 0 255 / 0.5))", "#800080", 0.5],
        ["color-mix(in srgb, rgb(255 0 0 / 0.5), rgb(0 0 255 / none))", "#800080", 0.5],
        ["color-mix(in srgb, rgb(255 0 0 / none), blue)", "#800080", 1]]);
});

suite.test("color", "a fully transparent color does not tint the mixture (§13.5)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, red, transparent)", "#ff0000", 0.5], ["color-mix(in oklab, red, transparent)", "#ff0000", 0.5],
        ["color-mix(in srgb, red 20%, rgb(0 0 255 / 0))", "#ff0000", 0.2]]);
    const none = probe.batch(runner, ["color-mix(in srgb, rgb(255 0 0 / 0), rgb(0 0 255 / 0))"])[0];
    assert.equal(none.alpha, 0, "the result of two transparent colors is transparent");
});

suite.test("color", "a gradient through transparent has no gray (§13.5)", (runner) => {
    const page = probe.box(runner, "background-image: linear-gradient(90deg, red, transparent, blue)");
    Expect.color(page.seenAt(25, 50), [1, 0.5, 0.5], "red half way to transparent", 0.03);
    Expect.color(page.seenAt(75, 50), [0.5, 0.5, 1], "blue half way from transparent", 0.03);
});

suite.test("color", "shorter takes the smaller arc in both directions (§13.6.1)", (runner) => {
    const mix = (first, second, method = "") => "color-mix(in hsl" + method + ", hsl(" + first + " 100% 50%), hsl(" + second + " 100% 50%))";
    probe.same(runner, [[mix(350, 20), "hsl(5 100% 50%)"], [mix(20, 350), "hsl(5 100% 50%)"], [mix(350, 20, " shorter hue"), "hsl(5 100% 50%)"],
        [mix(40, 80), "hsl(60 100% 50%)"], [mix(0, 180), "hsl(90 100% 50%)"], [mix(180, 0), "hsl(90 100% 50%)"]]);
});

suite.test("color", "longer takes the larger arc, a whole turn for equal hues (§13.6.2)", (runner) => {
    const mix = (first, second) => "color-mix(in hsl longer hue, hsl(" + first + " 100% 50%), hsl(" + second + " 100% 50%))";
    probe.same(runner, [[mix(350, 20), "hsl(185 100% 50%)"], [mix(20, 350), "hsl(185 100% 50%)"], [mix(40, 80), "hsl(240 100% 50%)"],
        [mix(80, 40), "hsl(240 100% 50%)"], [mix(60, 60), "hsl(240 100% 50%)"]]);
});

suite.test("color", "increasing and decreasing keep their direction (§13.6.3, §13.6.4)", (runner) => {
    const mix = (first, second, method) => "color-mix(in hsl " + method + " hue, hsl(" + first + " 100% 50%), hsl(" + second + " 100% 50%))";
    probe.same(runner, [[mix(40, 80, "increasing"), "hsl(60 100% 50%)"], [mix(80, 40, "increasing"), "hsl(240 100% 50%)"],
        [mix(180, 0, "increasing"), "hsl(270 100% 50%)"], [mix(60, 60, "increasing"), "hsl(60 100% 50%)"],
        [mix(80, 40, "decreasing"), "hsl(60 100% 50%)"], [mix(40, 80, "decreasing"), "hsl(240 100% 50%)"],
        [mix(0, 180, "decreasing"), "hsl(270 100% 50%)"], [mix(60, 60, "decreasing"), "hsl(60 100% 50%)"]]);
});

suite.test("color", "the hue methods work in every polar space (§13.6)", (runner) => {
    probe.same(runner, [
        ["color-mix(in hwb longer hue, hwb(40 20% 20%), hwb(80 20% 20%))", "hwb(240 20% 20%)"],
        ["color-mix(in lch longer hue, lch(50 20 40), lch(50 20 80))", "lch(50 20 240)"],
        ["color-mix(in oklch longer hue, oklch(0.6 0.08 40), oklch(0.6 0.08 80))", "oklch(0.6 0.08 240)"],
        ["color-mix(in lch, lch(50 20 350), lch(50 20 20))", "lch(50 20 5)"],
        ["color-mix(in hwb decreasing hue, hwb(40 20% 20%), hwb(80 20% 20%))", "hwb(240 20% 20%)"]
    ]);
});

suite.test("color", "a color far outside sRGB survives the conversion to hsl and hwb (§7.2, §8.2)", (runner) => {
    for (const space of ["hsl", "hwb"]) {
        const value = "color(srgb 1.2 0.9 1.3)";
        const mixed = "color-mix(in srgb, color-mix(in " + space + ", " + value + ", " + value + "), color(srgb 0 0 0))";
        probe.check(runner, [[mixed, [0.6, 0.45, 0.65]]]);
    }
});

suite.test("color", "gamut mapping gives a color of the gamut near the original (§14.2)", (runner) => {
    const [yellow, orange] = probe.batch(runner, ["color(display-p3 1 1 0)", "color(srgb-linear 1.5 0.3 0.1)"]);
    const near = (color, tolerance) => yellow.rgb.every((value, i) => Math.abs(value - color[i]) <= tolerance);
    // The PDF may keep the color in its own space, and then it is the viewer that maps it.
    assert.ok(near([1, 1, -0.3463], 0.02) || near([0.99116, 0.99733, 0.00001], 0.05), "yellow of display-p3: " + yellow.rgb.join());
    const found = probe.oklch(orange.rgb);
    Expect.near(found.lightness, 0.8348, "clipping would darken it to 0.77", 0.03);
    Expect.near(found.hue, 40.8, "hue", 8);
});
