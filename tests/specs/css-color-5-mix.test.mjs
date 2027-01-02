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

class Mixes {
    transparent(runner, values) {
        probe.batch(runner, values).forEach((found, i) => Expect.near(found.alpha, 0, values[i] + " alpha", 0.005));
    }

    bytes(red, green, blue) {
        return [red / 255, green / 255, blue / 255];
    }
}

const suite = new SpecSuite("css-color-5-mix");
const probe = new ColorProbe();
const mixes = new Mixes();

suite.test("color", "the example of the default space (§3.1)", (runner) => {
    probe.same(runner, [["color-mix(firebrick, goldenrod)", "color-mix(in oklab, firebrick, goldenrod)"]]);
});

suite.test("color", "the percentage goes before or after the color (§3)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, 25% red, 75% blue)", "#4000bf"], ["color-mix(in srgb, red 25%, 75% blue)", "#4000bf"],
        ["color-mix(in srgb, 25% red, blue 75%)", "#4000bf"], ["color-mix(in srgb, red, 75% blue)", "#4000bf"]]);
});

suite.test("color", "0% and 100% are in the range of the percentages (§3)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, red 0%, blue)", "#0000ff", 1], ["color-mix(in srgb, red 100%, blue)", "#ff0000", 1],
        ["color-mix(in srgb, red, blue 0%)", "#ff0000", 1], ["color-mix(in srgb, red 100%, blue 100%)", "#800080", 1]]);
});

suite.test("color", "a percentage may be a math function (§3)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, red calc(10% + 15%), blue)", "#4000bf"], ["color-mix(in srgb, calc(50% / 2) red, blue)", "#4000bf"],
        ["color-mix(in srgb, red min(25%, 80%), blue)", "#4000bf"]]);
});

suite.test("color", "names and keywords of color-mix() match in any case (§3)", (runner) => {
    probe.check(runner, [["COLOR-MIX(IN SRGB, RED 25%, BLUE)", "#4000bf"], ["Color-Mix(In Hsl Shorter Hue, red, blue)", "#ff00ff"]]);
});

suite.test("color", "a percentage out of range or of another type is invalid (§3)", (runner) => {
    probe.invalid(runner, ["color-mix(in srgb, red -1%, blue)", "color-mix(in srgb, red 101%, blue)", "color-mix(in srgb, red, blue -1%)",
        "color-mix(in srgb, red 0.5, blue)", "color-mix(in srgb, red 10px, blue)", "color-mix(in srgb, red none, blue)"]);
});

suite.test("color", "each color takes one percentage at most (§3)", (runner) => {
    probe.invalid(runner, ["color-mix(in srgb, red 10% 20%, blue)", "color-mix(in srgb, 10% red 10%, blue)", "color-mix(in srgb, 10% 20% red, blue)",
        "color-mix(in srgb, 10%, blue)", "color-mix(in srgb, 50%)"]);
});

suite.test("color", "the arguments are separated by commas and none is empty (§3)", (runner) => {
    probe.invalid(runner, ["color-mix()", "color-mix(, red, blue)", "color-mix(red, blue,)", "color-mix(red,, blue)", "color-mix(in srgb, red blue)",
        "color-mix(in srgb red, blue)", "color-mix(in srgb,, red, blue)", "color-mix(red / blue)"]);
});

suite.test("color", "the interpolation method comes first and once (§3)", (runner) => {
    probe.invalid(runner, ["color-mix(red, blue, in srgb)", "color-mix(red, in srgb, blue)", "color-mix(in, red, blue)", "color-mix(srgb, red, blue)",
        "color-mix(in srgb in hsl, red, blue)", "color-mix(in srgb, in hsl, red, blue)", "color-mix(in hsl shorter longer hue, red, blue)"]);
});

suite.test("color", "an item that is not a color makes the function invalid (§3)", (runner) => {
    probe.invalid(runner, ["color-mix(in srgb, red, nocolor)", "color-mix(in srgb, none, blue)", "color-mix(in srgb, 10, blue)",
        "color-mix(in srgb, red, rgb(1 2))"]);
});

suite.test("color", "an omitted percentage takes the rest of 100% (§3.2)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, teal, peru 40%)", mixes.bytes(82, 130, 102), 1],
        ["color-mix(in srgb, teal 60%, peru)", mixes.bytes(82, 130, 102), 1]]);
});

suite.test("color", "several omitted percentages share the rest (§3.2)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, red 50%, green, blue)", mixes.bytes(127.5, 32, 63.75), 1],
        ["color-mix(in srgb, red, green 50%, blue)", mixes.bytes(63.75, 64, 63.75), 1], ["color-mix(in srgb, red, lime, blue)", mixes.bytes(85, 85, 85), 1],
        ["color-mix(in srgb, red 10%, lime, blue)", mixes.bytes(25.5, 114.75, 114.75), 1]]);
});

suite.test("color", "omitted percentages are 0% when the others reach 100% (§3.2)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, red 80%, green 80%, blue)", mixes.bytes(127.5, 64, 0), 1],
        ["color-mix(in srgb, red 50%, blue 50%, white)", "#800080", 1], ["color-mix(in srgb, red 100%, white, blue 100%)", "#800080", 1]]);
});

suite.test("color", "percentages over 100% are scaled down (§3.2)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, teal 70%, peru 70%)", mixes.bytes(102.5, 130.5, 95.5), 1],
        ["color-mix(in srgb, red 100%, lime 100%, blue 100%)", mixes.bytes(85, 85, 85), 1],
        ["color-mix(in srgb, red 90%, blue 60%)", [0.6, 0, 0.4], 1]]);
});

suite.test("color", "percentages under 100% are scaled up and the rest is transparency (§3.2)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, teal 30%, peru 30%)", mixes.bytes(102.5, 130.5, 95.5), 0.6],
        ["color-mix(in srgb, red 20%, lime 20%, blue 20%)", mixes.bytes(85, 85, 85), 0.6], ["color-mix(in srgb, red 10%, blue 30%)", [0.25, 0, 0.75], 0.4],
        ["color-mix(in srgb, red 0%, blue 30%)", "#0000ff", 0.3]]);
});

suite.test("color", "the transparency of the sum multiplies the one of the colors (§3.2, §3.3)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, rgb(255 0 0 / 0.5) 25%, rgb(0 0 255 / 0.5) 25%)", "#800080", 0.25],
        ["color-mix(in srgb, rgb(0 0 255 / 0.5) 50%)", "#0000ff", 0.25]]);
});

suite.test("color", "percentages that are all zero give a transparent color (§3.2)", (runner) => {
    mixes.transparent(runner, ["color-mix(in srgb, red 0%, blue 0%)", "color-mix(in hsl, red 0%, blue 0%, white 0%)", "color-mix(red 0%)"]);
});

suite.test("color", "a single color is converted to the space (§3.3)", (runner) => {
    probe.check(runner, [["color-mix(blue)", "#0000ff", 1], ["color-mix(in hsl, blue)", "#0000ff", 1], ["color-mix(in lch, blue 100%)", "#0000ff", 1]]);
});

suite.test("color", "four colors with their weights (§3.3)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, red 10%, lime 20%, blue 30%, white)", [0.5, 0.6, 0.7], 1]]);
});

suite.test("color", "three hues are mixed in order, two at a time (§3.3)", (runner) => {
    probe.same(runner, [["color-mix(in hsl, red, yellow, blue)", "hsl(340 100% 50%)"], ["color-mix(in hsl, blue, yellow, red)", "hsl(100 100% 50%)"]]);
});

suite.test("color", "each step advances by the share of the new color (§3.3)", (runner) => {
    probe.same(runner, [["color-mix(in hsl, red 50%, yellow 25%, blue 25%)", "hsl(345 100% 50%)"],
        ["color-mix(in hsl, red 40%, yellow 40%, blue 20%)", "hsl(0 100% 50%)"]]);
});

suite.test("color", "a hue method applies to every step (§3.3)", (runner) => {
    probe.same(runner, [["color-mix(in hsl increasing hue, red 50%, yellow 25%, blue 25%)", "hsl(75 100% 50%)"],
        ["color-mix(in hsl decreasing hue, red 50%, yellow 25%, blue 25%)", "hsl(255 100% 50%)"],
        ["color-mix(in hsl longer hue, red 40%, yellow 40%, blue 20%)", "hsl(144 100% 50%)"]]);
});

suite.test("color", "leading colors of 0% leave the others alone (§3.3)", (runner) => {
    probe.check(runner, [["color-mix(in hsl, red 0%, yellow 0%, blue)", "#0000ff", 1], ["color-mix(in srgb, red 0%, lime 0%, blue 50%)", "#0000ff", 0.5]]);
});

suite.test("color", "the alpha is premultiplied in every step but not the hue (§3.5)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, rgb(255 0 0 / 0.5), blue)", [1 / 3, 0, 2 / 3], 0.75],
        ["color-mix(in srgb, transparent, blue, red)", "#800080", 2 / 3], ["color-mix(in hsl, rgb(255 0 0 / 0.2), blue)", "#ff00ff", 0.6]]);
});

suite.test("color", "the mixture examples of §3.4", (runner) => {
    probe.same(runner, [["color-mix(in lab, white, black)", "lab(50% 0 0)"]]);
    probe.check(runner, [["color-mix(in srgb, peru 40%, palegoldenrod)", [0.8816, 0.7545, 0.4988], 1],
        ["color-mix(in lab, device-cmyk(0.091777 0.043303 0.312816 0) 100%, yellow)", probe.percent(90.8223, 95.6697, 68.7184), 1]]);
});

suite.test("color", "every kind of color can be mixed (§2, §3)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, color-mix(in srgb, red, lime), blue)", [0.25, 0.25, 0.5]],
        ["color-mix(in srgb, contrast-color(black), black)", [0.5, 0.5, 0.5]], ["color-mix(in srgb, light-dark(red, lime), blue)", "#800080"],
        ["color-mix(in srgb, alpha(from red / 1), blue)", "#800080"], ["color-mix(in srgb, device-cmyk(0 1 1 0), blue)", "#800080"],
        ["color-mix(in srgb, rgb(from red r g b), blue)", "#800080"]]);
    probe.same(runner, [["color-mix(in srgb, CanvasText, CanvasText)", "CanvasText"]]);
});

suite.test("color", "currentcolor in the color property is the inherited color (§10.1)", (runner) => {
    probe.check(runner, [["color-mix(in srgb, currentcolor, blue)", "#008080"], ["color-mix(in srgb, currentcolor 25%, blue)", [0, 0.25, 0.75]]]);
});

suite.test("border-top-color", "a mixture is a color for any property (§2)", (runner) => {
    const page = probe.box(runner, "border-top: 20px solid color-mix(in srgb, red, blue); background-color: white; "
        + "background-image: linear-gradient(color-mix(in srgb, red, blue), color-mix(in srgb, red, blue)); background-origin: border-box");
    Expect.color(probe.at(page, 50, 10).rgb, "#800080", "border");
    Expect.color(probe.at(page, 50, 70).rgb, "#800080", "gradient");
});

suite.test("color", "the arguments can come from custom properties (§3)", (runner) => {
    const found = probe.painted(runner, "--first: red; --share: 25%; --space: in srgb; "
        + "background-color: color-mix(var(--space), var(--first) var(--share), blue)");
    Expect.color(found.rgb, "#4000bf", "color-mix() with var()");
});
