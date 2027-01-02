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

class Tables {
    constructor() {
        // The order of the largest, middle and smallest channel in the tables of §7.3 and §8.3, one row for each 30 degrees.
        this.patterns = ["+--", "+=-", "++-", "=+-", "-+-", "-+=", "-++", "-=+", "--+", "=-+", "+-+", "+-="];
    }

    color(hue, max, min) {
        const levels = { "+": max / 255, "=": (max + min) / 510, "-": min / 255 };
        return this.patterns[hue / 30].split("").map((mark) => levels[mark]);
    }

    hues() {
        return this.patterns.map((pattern, i) => i * 30);
    }
}

const suite = new SpecSuite("css-color-4-values");
const probe = new ColorProbe();
const tables = new Tables();

suite.test("color", "the leaf measured in §2 is the same color in every notation", (runner) => {
    const leaf = probe.percent(41.587, 50.367, 36.664);
    probe.check(runner, ["lch(51.2345% 21.2 130)", "lab(51.2345% -13.6271 16.2401)", "color(sRGB 0.41587 0.503670 0.36664)",
        "color(display-p3 0.43313 0.50108 0.37950)", "color(a98-rgb 0.44091 0.49971 0.37408)",
        "color(prophoto-rgb 0.36589 0.41717 0.31333)", "color(rec2020 0.47428 0.52316 0.41425)"].map((value) => [value, leaf]));
});

suite.test("color", "the xyz-d50 colors of the additive example in §2", (runner) => {
    probe.check(runner, [
        ["color(xyz-d50 0.13 0.12 0.04)", probe.percent(47.74, 35.59, 21.54)],
        ["color(xyz-d50 0.26 0.24 0.08)", probe.percent(65.57, 49.35, 30.59)],
        ["color(xyz-d50 0.11 0.06 0.06)", probe.percent(50.45, 9.534, 31.04)],
        ["color(xyz-d50 0.26 0.30 0.23)", probe.percent(50.3, 60.81, 55.95)]
    ]);
});

suite.test("color", "a color out of the sRGB and display-p3 gamuts is valid (§2)", (runner) => {
    probe.same(runner, [["color(prophoto-rgb 0.88 0.45 0.10)", "color(display-p3 1.0844 0.43 0.1)"]]);
    const middle = probe.painted(runner, "background-image: linear-gradient(90deg, color(prophoto-rgb 0.88 0.45 0.10), "
        + "color(prophoto-rgb 0.88 0.45 0.10))");
    assert.ok(middle.rgb !== undefined, "usable in a gradient");
    assert.ok(middle.rgb[0] > 0.95 && middle.rgb[0] > middle.rgb[1] && middle.rgb[1] > middle.rgb[2], "an orange: " + middle.rgb.join());
});

suite.test("color", "the modern syntax takes percentages, numbers and a slash before the alpha (§4.1, §5.1)", (runner) => {
    probe.check(runner, [
        ["rgb(100% 0% 0% / 50%)", "#ff0000", 0.5], ["rgb(255 0 0 / 0.5)", "#ff0000", 0.5], ["rgba(255 0 0 / 50%)", "#ff0000", 0.5],
        ["rgb(255 0 0)", "#ff0000", 1], ["rgb(255 0% 0)", "#ff0000", 1], ["rgb(0% 128 100%)", "#0080ff", 1],
        ["hsl(120 100 25 / .25)", "#008000", 0.25], ["hsla(120deg 100% 25 / 25%)", "#008000", 0.25],
        ["hwb(120 0 50% / 0.75)", "#008000", 0.75], ["rgb(100%0%0%/50%)", "#ff0000", 0.5]
    ]);
});

suite.test("color", "mixes percentages and numbers in lab(), lch(), oklab(), oklch() and color() (§9, §10.1)", (runner) => {
    probe.same(runner, [
        ["lab(50% 40 -20%)", "lab(50 40 -25)"], ["lab(50 32% 25)", "lab(50 40 25)"], ["lch(50% 30 20)", "lch(50 30 20)"],
        ["lch(50 20% 20deg)", "lch(50 30 20)"], ["oklab(60% 0.1 -10%)", "oklab(0.6 0.1 -0.04)"], ["oklch(0.6 25% 40)", "oklch(60% 0.1 40)"],
        ["color(srgb 50% 0.25 75%)", "color(srgb 0.5 0.25 0.75)"], ["color(display-p3 0.5 60% 0.4)", "color(display-p3 50% 0.6 40%)"]
    ]);
});

suite.test("color", "the legacy alpha may be given in rgb() and hsl() and left out in rgba() and hsla() (§4.1.2, §5.1, §7)", (runner) => {
    probe.check(runner, [
        ["rgb(255, 0, 0, 0.5)", "#ff0000", 0.5], ["rgb(100%, 0%, 0%, 50%)", "#ff0000", 0.5], ["rgba(255, 0, 0)", "#ff0000", 1],
        ["hsl(120, 100%, 25%, 0.5)", "#008000", 0.5], ["hsla(120, 100%, 25%)", "#008000", 1], ["rgb(255,0,0)", "#ff0000", 1],
        ["rgb( 255 , 0 , 0 , 0.5 )", "#ff0000", 0.5], ["hsl(120,100%,25%)", "#008000", 1]
    ]);
});

suite.test("color", "none is not allowed in the legacy syntax (§4.4)", (runner) => {
    probe.invalid(runner, ["rgb(none, 0, 0)", "rgb(255, none, 0)", "rgb(none, 0%, 0%)", "rgba(255, 0, 0, none)", "hsl(240, none, 50%)",
        "hsla(240, 100%, 50%, none)", "hsla(none, 100%, 50%, 1)"]);
});

suite.test("color", "commas are an error in the functions without a legacy syntax (§8, §9, §10.1)", (runner) => {
    probe.invalid(runner, ["hwb(90, 0%, 0%)", "hwb(90 0% 0%, 0.5)", "lab(50, 20, 20)", "lab(50 20 20, 0.5)", "lch(50, 20, 20)", "oklab(0.5, 0.1, 0.1)",
        "oklch(0.5, 0.1, 40)", "oklch(0.5 0.1 40, 0.5)", "color(srgb 1, 0, 0)", "color(srgb 1 0 0, 0.5)"]);
});

suite.test("color", "the number of arguments is fixed (§5.1, §7, §8, §9, §10.1)", (runner) => {
    probe.invalid(runner, ["rgb()", "rgb(1 2 3 4)", "rgb(1, 2, 3, 4, 5)", "rgb(1 2 3 / 1 / 1)", "hsl(240 100%)", "hsl(240 100% 50% 1)",
        "hwb(240 0%)", "hwb(240 0% 0% 1)", "lab(50 20)", "lab(50 20 20 1)", "lch(50 20)", "lch(50 20 20 1)", "oklab(0.5 0.1)",
        "oklab(0.5 0.1 0.1 1)", "oklch(0.5 0.1)", "oklch(0.5 0.1 40 1)", "color(srgb)", "color(srgb 1 0)", "color(srgb 1 0 0 0)",
        "color(xyz 1 0)", "color(xyz 1 0 0 0)", "color(1 0 0)", "color(srgb 1 0 0 /)"]);
});

suite.test("color", "channels do not take other types (§4.1, §4.3)", (runner) => {
    probe.invalid(runner, ["rgb(1px 0 0)", "rgb(10deg 0 0)", "hsl(10% 100% 50%)", "hsl(240 100deg 50%)", "hwb(10% 0% 0%)", "lch(50 20 20%)",
        "oklch(0.5 0.1 20%)", "lab(50deg 0 0)", "lch(50 20 20px)", "color(srgb 1deg 0 0)", "rgb(255 0 0 / 1deg)", "rgb(255 0 0 / red)",
        "rgb(auto 0 0)"]);
});

suite.test("color", "alpha is clamped at both ends, in numbers, percentages and calc() (§4.2, §15)", (runner) => {
    probe.check(runner, [["rgb(255 0 0 / 120%)", "#ff0000", 1], ["rgb(255 0 0 / 1.2)", "#ff0000", 1], ["rgba(255, 0, 0, 5)", "#ff0000", 1],
        ["rgb(255 0 0 / calc(2 * 60%))", "#ff0000", 1], ["oklch(0.62796 0.25768 29.2339 / 3)", "#ff0000", 1],
        ["rgb(255 0 0 / calc(0.25 + 0.25))", "#ff0000", 0.5]]);
    const found = probe.batch(runner, ["rgb(255 0 0 / -1)", "rgb(255 0 0 / -20%)", "rgba(255, 0, 0, -0.5)", "lab(50 40 40 / -1)"]);
    found.forEach((item) => assert.equal(item.alpha, 0, "a negative alpha is transparent"));
});

suite.test("color", "hues are normalized to one turn in every polar function (§4.3)", (runner) => {
    probe.same(runner, [
        ["hsl(540 80% 40%)", "hsl(180 80% 40%)"], ["hsl(-90 80% 40%)", "hsl(270 80% 40%)"], ["hsl(360 80% 40%)", "hsl(0 80% 40%)"],
        ["hsl(720deg 80% 40%)", "hsl(0 80% 40%)"], ["hsl(-1turn 80% 40%)", "hsl(0 80% 40%)"], ["hwb(-60 20% 20%)", "hwb(300 20% 20%)"],
        ["hwb(480 20% 20%)", "hwb(120 20% 20%)"], ["lch(50 30 -40)", "lch(50 30 320)"], ["lch(50 30 760)", "lch(50 30 40)"],
        ["oklch(0.6 0.1 -40)", "oklch(0.6 0.1 320)"], ["oklch(0.6 0.1 2.5turn)", "oklch(0.6 0.1 180)"],
        ["hsl(calc(-infinity) 80% 40%)", "hsl(0 80% 40%)"], ["oklch(0.6 0.1 calc(infinity))", "oklch(0.6 0.1 0)"]
    ]);
});

suite.test("color", "hue units are the same in every polar function (§4.3)", (runner) => {
    probe.same(runner, ["hsl(HUE 80% 40%)", "hwb(HUE 20% 20%)", "lch(50 30 HUE)", "oklch(0.6 0.1 HUE)"].flatMap((value) =>
        ["90deg", "100grad", "0.25turn", "1.570796rad"].map((angle) => [value.replace("HUE", angle), value.replace("HUE", "90")])));
});

suite.test("color", "none is a zero in every component of every function (§4.4)", (runner) => {
    const pairs = [];
    for (const [name, values] of [["rgb", ["200", "100", "50"]], ["hsl", ["200", "60%", "50%"]], ["hwb", ["200", "20%", "30%"]],
        ["lab", ["50", "20", "30"]], ["lch", ["50", "20", "30"]], ["oklab", ["0.5", "0.05", "0.05"]], ["oklch", ["0.5", "0.05", "200"]],
        ["color", ["0.5", "0.4", "0.6"]]]) {
        for (let i = 0; i < 3; i++) {
            const at = (filler) => name + "(" + (name === "color" ? "display-p3 " : "") + values.map((value, n) => (n === i ? filler : value)).join(" ")
                + ")";
            pairs.push([at("none"), at("0")]);
        }
    }
    probe.same(runner, pairs);
});

suite.test("color", "the pairs of hexadecimal digits in §5.2", (runner) => {
    probe.check(runner, [["#00ff00", [0, 1, 0]], ["#00FF00", [0, 1, 0]], ["#0F0", [0, 1, 0]], ["#0000ffcc", [0, 0, 1], 0.8],
        ["#0000FFCC", [0, 0, 1], 0.8], ["#00fc", [0, 0, 1], 0.8], ["#ff00ffed", [1, 0, 1], 237 / 255], ["#7654cd", "#7654cd", 1]]);
});

suite.test("color", "quirky hexadecimal colors are invalid outside quirks mode (Appendix B)", (runner) => {
    probe.invalid(runner, ["00ff01", "123456", "abc", "123"]);
    for (const declarations of ["background-color: lime; background-color: 123456", "background-color: lime; background-color: abc"]) {
        Expect.color(probe.painted(runner, declarations).rgb, "#00ff00", declarations);
    }
    const border = probe.box(runner, "border: 10px solid lime; border-color: abc");
    Expect.color(probe.at(border, 5, 50).rgb, "#00ff00", "border-color");
});

suite.test("color", "the hues of the sRGB primaries and secondaries (§7)", (runner) => {
    probe.check(runner, [["hsl(0deg 100% 50%)", "#ff0000"], ["hsl(60deg 100% 50%)", "#ffff00"], ["hsl(180deg 100% 50%)", "#00ffff"],
        ["hsl(240deg 100% 50%)", "#0000ff"], ["hsl(300deg 100% 50%)", "#ff00ff"], ["hsl(360deg 100% 50%)", "#ff0000"],
        ["hsl(720deg 100% 50%)", "#ff0000"], ["hsl(240 100% 100%)", "#ffffff"], ["hsl(240 100% 0%)", "#000000"]]);
});

suite.test("color", "the OkLCh equivalents of the hsl() examples (§7)", (runner) => {
    // The examples give three digits, and near zero a small difference in light is a large one in the encoded value.
    probe.same(runner, [["oklch(0.452 0.313 264.1)", "blue"], ["oklch(0.968 0.211 109.8)", "yellow"],
        ["oklch(0.533 0.26 262.6)", "hsl(220deg 100% 50%)"], ["oklch(0.462 0.306 268.9)", "hsl(250deg 100% 50%)"],
        ["oklch(0.882 0.181 94.24)", "hsl(50deg 100% 50%)"], ["oklch(0.91 0.245 129.9)", "hsl(80deg 100% 50%)"]], 0.08);
});

suite.test("color", "a negative saturation is clamped to zero and the other values are kept (§7)", (runner) => {
    probe.same(runner, [["hsl(120 -50% 40%)", "hsl(120 0% 40%)"], ["hsla(120, -50%, 40%, 1)", "hsl(120 0% 40%)"]]);
    probe.valid(runner, ["hsl(240 200% 25%)", "hsl(240 100% 120%)", "hsl(240 100% -20%)"]);
    // hsl(240 200% 25%) is -0.25, -0.25, 0.75, brought into the gamut by mixing it with white.
    probe.check(runner, [["color-mix(in srgb, hsl(240 200% 25%), white)", [0.375, 0.375, 0.875]]]);
});

suite.test("color", "every color of the HSL tables in §7.3", (runner) => {
    const levels = [
        [100, 255, 255], [90, 255, 204, 250, 209, 245, 214, 240, 219, 235, 224, 230, 230], [80, 255, 153, 245, 163, 235, 173, 224, 184, 214, 194, 204, 204],
        [70, 255, 102, 240, 117, 224, 133, 209, 148, 194, 163, 179, 179], [60, 255, 51, 235, 71, 214, 92, 194, 112, 173, 133, 153, 153],
        [50, 255, 0, 230, 26, 204, 51, 179, 77, 153, 102, 128, 128], [40, 204, 0, 184, 20, 163, 41, 143, 61, 122, 82, 102, 102],
        [30, 153, 0, 138, 15, 122, 31, 107, 46, 92, 61, 77, 77], [20, 102, 0, 92, 10, 82, 20, 71, 31, 61, 41, 51, 51],
        [10, 51, 0, 46, 5, 41, 10, 36, 15, 31, 20, 26, 26], [0, 0, 0]
    ];
    const expectations = [];
    for (const hue of tables.hues()) {
        for (const [lightness, ...channels] of levels) {
            for (let i = 0; i < 6; i++) {
                const at = channels.length === 2 ? 0 : i * 2;
                expectations.push(["hsl(" + hue + " " + (100 - i * 20) + "% " + lightness + "%)", tables.color(hue, channels[at], channels[at + 1])]);
            }
        }
    }
    assert.equal(expectations.length, 792);
    probe.check(runner, expectations);
});

suite.test("color", "every chromatic color of the HWB tables in §8.3", (runner) => {
    const expectations = [];
    for (const hue of tables.hues()) {
        for (let white = 0; white < 100; white += 20) {
            for (let black = 0; white + black < 100; black += 20) {
                expectations.push(["hwb(" + hue + " " + white + "% " + black + "%)", tables.color(hue, (100 - black) * 2.55, white * 2.55)]);
            }
        }
    }
    probe.check(runner, expectations);
});

suite.test("color", "every achromatic color of the HWB tables in §8.3", (runner) => {
    const grays = [[0, 100, "#000000"], [20, 80, "#333333"], [20, 100, "#2a2b2b"], [40, 60, "#666666"], [40, 80, "#555555"], [40, 100, "#494949"],
        [60, 40, "#999999"], [60, 60, "#808080"], [60, 80, "#6d6d6d"], [60, 100, "#606060"], [80, 20, "#cccccc"], [80, 40, "#aaaaaa"],
        [80, 60, "#929292"], [80, 80, "#808080"], [80, 100, "#717171"], [100, 0, "#ffffff"], [100, 20, "#d4d5d5"], [100, 40, "#b6b6b6"],
        [100, 60, "#9f9f9f"], [100, 80, "#8e8e8e"], [100, 100, "#808080"]];
    probe.check(runner, tables.hues().flatMap((hue) => grays.map(([white, black, expected]) =>
        ["hwb(" + hue + " " + white + "% " + black + "%)", expected])));
});

suite.test("color", "the lab() and lch() of the sRGB blue, yellow and of lime (§9.1, §10.1)", (runner) => {
    probe.same(runner, [["lab(29.567% 68.298 -112.0294)", "blue"], ["lab(97.607% -15.753 93.388)", "yellow"]], 0.05);
    // The channels are shifted into sRGB so that no gamut mapping algorithm takes part.
    const shifted = (value) => "color(from " + value + " display-p3 calc(r + 0.6) calc(g * 0.5) calc(b + 0.5))";
    probe.check(runner, ["color(display-p3 -0.350289 1.00707 -0.144209)", "lch(85.9017% 166.116 138.207)",
        "color(rec2020 0.42053 0.979780 0.00579)"].map((value) => [shifted(value), [0.119, 0.512, 0.343]]));
});

suite.test("color", "100% stands for the end of the reference range (§9.3, §9.4)", (runner) => {
    // The other colors of the mixture bring these into the gamut.
    const mixed = (value) => "color-mix(in oklab, " + value + " 20%, gray)";
    probe.same(runner, [["lab(50 100% 0)", "lab(50 125 0)"], ["lab(50 -100% 0)", "lab(50 -125 0)"], ["lab(50 0 100%)", "lab(50 0 125)"],
        ["lch(50 100% 40)", "lch(50 150 40)"], ["oklab(0.5 100% 0)", "oklab(0.5 0.4 0)"], ["oklab(0.5 0 -100%)", "oklab(0.5 0 -0.4)"],
        ["oklch(0.5 100% 40)", "oklch(0.5 0.4 40)"]].map((pair) => pair.map(mixed)));
});

suite.test("color", "values above 100% of a and b and of the chroma are allowed (§9.3, §9.4)", (runner) => {
    const mixed = (value) => "color-mix(in oklab, " + value + " 20%, gray)";
    probe.same(runner, [["lab(50 110% 0)", "lab(50 137.5 0)"], ["lch(50 110% 40)", "lch(50 165 40)"], ["oklab(0.5 120% 0)", "oklab(0.5 0.48 0)"],
        ["oklch(0.5 120% 40)", "oklch(0.5 0.48 40)"]].map((pair) => pair.map(mixed)));
});

suite.test("color", "lightness is clamped to its range and a negative chroma to zero (§9.3, §9.4)", (runner) => {
    probe.same(runner, [["lab(-10 0 0)", "lab(0 0 0)"], ["lch(120% 0 0)", "lch(100% 0 0)"], ["oklab(1.5 0 0)", "oklab(1 0 0)"],
        ["oklch(-20% 0 0)", "oklch(0 0 0)"], ["lch(50 -20 40)", "lch(50 0 40)"], ["lch(50 -20% 40)", "lch(50 0 40)"],
        ["oklch(60% -10% 40)", "oklch(60% 0 40)"]]);
});

suite.test("color", "hues of lch() and oklch() point along the axes (§9.3, §9.4)", (runner) => {
    probe.same(runner, [["lch(50 20 0)", "lab(50 20 0)"], ["lch(50 20 90)", "lab(50 0 20)"], ["lch(50 20 180)", "lab(50 -20 0)"],
        ["lch(50 20 270)", "lab(50 0 -20)"], ["lch(50 20 360)", "lab(50 20 0)"], ["oklch(0.6 0.08 0)", "oklab(0.6 0.08 0)"],
        ["oklch(0.6 0.08 90)", "oklab(0.6 0 0.08)"], ["oklch(0.6 0.08 180)", "oklab(0.6 -0.08 0)"], ["oklch(0.6 0.08 270)", "oklab(0.6 0 -0.08)"],
        ["oklch(0.6 0.08 720)", "oklab(0.6 0.08 0)"], ["lch(50 20 45)", "lab(50 14.14214 14.14214)"],
        ["oklch(0.6 0.08 225)", "oklab(0.6 -0.0565685 -0.0565685)"]]);
});

suite.test("color", "srgb in color() is the space of rgb() (§10.2)", (runner) => {
    probe.same(runner, [["color(srgb 0.2 0.4 0.6)", "rgb(20% 40% 60%)"], ["color(srgb 20% 40% 60% / 50%)", "rgb(51 102 153 / 0.5)"],
        ["color(SRGB 0.2 0.4 0.6)", "#336699"]]);
});

suite.test("color", "the transfer functions of the predefined spaces (§10.2 to §10.8)", (runner) => {
    // Every space keeps neutral grays neutral, so that only its transfer function shows.
    const gray = (value) => [value, value, value];
    probe.check(runner, [["color(srgb-linear 0.5 0.5 0.5)", gray(0.7354)], ["color(srgb-linear 0.002 0.002 0.002)", gray(0.02584)],
        ["color(display-p3 0.5 0.5 0.5)", gray(0.5)], ["color(display-p3-linear 0.5 0.5 0.5)", gray(0.7354)],
        ["color(a98-rgb 0.5 0.5 0.5)", gray(0.504)], ["color(prophoto-rgb 0.5 0.5 0.5)", gray(0.5723)],
        ["color(prophoto-rgb 0.02 0.02 0.02)", gray(0.01615)], ["color(rec2020 0.5 0.5 0.5)", gray(0.4725)]], 0.004);
});

suite.test("color", "the display-p3-linear example (§10.5)", (runner) => {
    const expected = probe.percent(64.55, 2.065, 26.03);
    probe.check(runner, [["color(display-p3 0.591 0.123 0.264)", expected], ["color(display-p3-linear 0.3081 0.014 0.0567)", expected]]);
});

suite.test("color", "xyz is xyz-d65 and percentages of the xyz spaces refer to 1 (§10.9)", (runner) => {
    probe.same(runner, [["color(xyz 0.2 0.25 0.3)", "color(xyz-d65 0.2 0.25 0.3)"], ["color(xyz 20% 25% 30%)", "color(xyz 0.2 0.25 0.3)"],
        ["color(xyz-d50 20% 25% 30%)", "color(xyz-d50 0.2 0.25 0.3)"], ["color(xyz-d65 20% 0.25 30%)", "color(xyz-d65 0.2 0.25 0.3)"]]);
});

suite.test("color", "values outside the range of color() are valid and are not clamped (§10.1, §10.9, §11)", (runner) => {
    const space = ["srgb", "srgb-linear", "display-p3", "display-p3-linear", "a98-rgb", "prophoto-rgb", "rec2020", "xyz", "xyz-d50"];
    // Values clamped before the mixture would give 0.5 where 1.4 is halved and 0.5 where -0.4 is mixed with 1.2.
    probe.same(runner, space.flatMap((name) => [
        ["color-mix(in " + name + ", color(" + name + " 1.4 0.6 0.6), color(" + name + " 0 0 0))", "color(" + name + " 0.7 0.3 0.3)"],
        ["color-mix(in " + name + ", color(" + name + " -0.4 0.6 0.6), color(" + name + " 1.2 0.6 0.6))", "color(" + name + " 0.4 0.6 0.6)"]
    ]));
});

suite.test("color", "the five notations of the color of §11.1 are the same color", (runner) => {
    const found = probe.batch(runner, ["oklch(65% 0.25 270)", "lab(56.03% 32.3 -88.58)", "color(display-p3 0.3731 0.4673 1.105)",
        "color(rec2020 0.4929 0.5062 1.094)", "color(srgb 0.3475 0.4707 1.146)"]);
    found.forEach(({ rgb }, i) => {
        // It is outside sRGB: either the color itself is kept or it is mapped to something near the swatch, #6080ff.
        const kept = Math.abs(rgb[0] - 0.3475) < 0.02 && Math.abs(rgb[1] - 0.4707) < 0.02 && Math.abs(rgb[2] - 1.146) < 0.02;
        const mapped = Math.abs(rgb[0] - 96 / 255) < 0.05 && Math.abs(rgb[1] - 128 / 255) < 0.05 && Math.abs(rgb[2] - 1) < 0.02;
        assert.ok(kept || mapped, "notation " + i + ": " + rgb.join());
    });
    const mixed = (value) => "color-mix(in srgb, " + value + ", black)";
    probe.check(runner, ["oklch(65% 0.25 270)", "lab(56.03% 32.3 -88.58)", "color(display-p3 0.3731 0.4673 1.105)",
        "color(rec2020 0.4929 0.5062 1.094)", "color(srgb 0.3475 0.4707 1.146)"].map((value) => [mixed(value), [0.1738, 0.2354, 0.573]]));
});

suite.test("color", "a color lighter than white paints white (§11.1)", (runner) => {
    probe.check(runner, [["color(xyz-d65 1 1 1)", "#ffffff"], ["lab(100.1154% 9.064489 5.801761)", "#ffffff"], ["color(srgb 1.2 1.2 1.2)", "#ffffff"],
        ["color(srgb -0.2 -0.2 -0.2)", "#000000"]], 0.03);
});

suite.test("color", "the computed colors of the examples in §15", (runner) => {
    probe.check(runner, [["pUrPlE", "#800080"], ["hsl(38.824 100% 50%)", "#ffa500"], ["oklch(42.1% 0.192 328.6 / 1)", probe.percent(50.2, 0.7, 49.9)],
        ["color(display-p3 0.823 0.6554 0.2537 /1)", "#daa520"], ["color(xyz 0.472 0.372 0.131)", probe.percent(95.1, 53.3, 33)],
        ["color(xyz-d65 0.472 0.372 0.131)", probe.percent(95.1, 53.3, 33)]]);
});

suite.test("color", "the swatches of the examples in §16", (runner) => {
    probe.check(runner, [
        ["hwb(740deg 20% 30% / 50%)", probe.percent(70, 36.67, 20), 0.5], ["hwb(20 20% 30% / 50%)", probe.percent(70, 36.67, 20), 0.5],
        ["rgb(146.064 107.457 131.223)", probe.percent(57.28, 42.14, 51.46), 1], ["rgb(29 164 192 / 95%)", "#1da4c0", 0.95],
        ["lab(29% 39 20)", probe.percent(48.63, 13.85, 15.73)], ["lch(37% 105.0 305.00)", probe.percent(41.66, 15.34, 90.66)],
        ["lch(56.2% 83.6 357.4 /93%)", probe.percent(99.56, 6.09, 57.02), 0.93],
        ["oklch(56.43% 0.0900 123.40)", probe.percent(42.07, 49.6, 25.23)],
        ["oklch(53.85% 0.1725 320.67 / 70%)", probe.percent(60, 26.67, 66.67), 0.7],
        ["color(dIsPlAy-P3 0.964 0.763 0.787)", probe.percent(100, 75.3, 78.48)],
        ["color(prophoto-rgb 0.2804 0.40283 0.42259/85%)", probe.percent(0.003, 50.196, 50.196), 0.85]
    ], 0.02);
    // These swatches are outside sRGB and shown clipped, while §14.2 allows any of three gamut mapping algorithms.
    const outside = [["lab(56.200% 0.000 83.600)", [60.7, 52.23, 0]], ["lab(56.200% 0.000 66.88%)", [60.7, 52.23, 0]],
        ["oklab(54.0% -0.10 -0.02)", [0, 50.52, 49.07]], ["color(rec2020 0.400 0.660 0.340)", [0, 66.78, 23.45]]];
    probe.batch(runner, outside.map(([value]) => value)).forEach(({ rgb }, i) => Expect.color(
        rgb.map((value) => Math.min(1, Math.max(0, value))), probe.percent(...outside[i][1]), outside[i][0], 0.1));
    assert.equal(probe.batch(runner, ["hwb(20 none 30% / none)"])[0].alpha, 0, "a missing alpha");
});

suite.test("color", "components are not rounded to eight bits (§15, §16)", (runner) => {
    // 128.5 is as far as possible from the two integers next to it. The specification asks for ten bits in color().
    probe.check(runner, [["color(srgb 0.50392 0.2 0.2)", [0.50392, 0.2, 0.2]], ["rgb(128.5 51 51)", [0.50392, 0.2, 0.2]],
        ["rgb(calc(257 / 2) 51 51)", [0.50392, 0.2, 0.2]], ["color(srgb 0.60196 0.4 0.4)", [0.60196, 0.4, 0.4]]], 0.0007);
});
