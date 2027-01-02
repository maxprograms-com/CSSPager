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
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class Colors {
    painted(runner, value) {
        // currentcolor lets a filled square show the computed value of color.
        return probe.painted(runner, "color: " + value + "; background: currentcolor").rgb ?? [1, 1, 1];
    }

    box(runner, declarations) {
        return runner.render({ xml: "<r><a/></r>", css: "a { display: block; width: 100px; height: 100px; " + declarations + " }" }).page();
    }

    alpha(runner, value) {
        return this.box(runner, "background: " + value).of("fill")[0].alpha;
    }

    percent(red, green, blue) {
        return [red / 100, green / 100, blue / 100];
    }

    contrast(first, second) {
        const luminance = (rgb) => {
            const linear = rgb.map((value) => value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4));
            return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
        };
        const one = luminance(first);
        const two = luminance(second);
        return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
    }
}

const probe = new ColorProbe();
const suite = new SpecSuite("css-color-4");
const fixture = new Colors();

suite.test("color", "named colors", (runner) => {
    for (const [value, expected] of [["black", "#000000"], ["silver", "#c0c0c0"], ["maroon", "#800000"], ["olive", "#808000"], ["navy", "#000080"],
        ["teal", "#008080"], ["rebeccapurple", "#663399"], ["orange", "#ffa500"], ["cornflowerblue", "#6495ed"], ["papayawhip", "#ffefd5"],
        ["grey", "#808080"], ["DarkSlateGray", "#2f4f4f"]]) {
        Expect.color(fixture.painted(runner, value), expected, value);
    }
});

const NAMED = ("aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000"
    + " blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e"
    + " coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b"
    + " darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00"
    + " darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f"
    + " darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff"
    + " firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520"
    + " gray 808080 green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0"
    + " khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080"
    + " lightcyan e0ffff lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a"
    + " lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0"
    + " lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3"
    + " mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc"
    + " mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080"
    + " oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98"
    + " paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6"
    + " purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460"
    + " seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090"
    + " snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee"
    + " wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32").split(" ");

suite.test("color", "every named color of the table in §6.1", (runner) => {
    let xml = "<r>";
    let css = "r > * { display: block; width: 100px; height: 2px }";
    for (let i = 0; i < NAMED.length; i += 2) {
        xml += "<c" + i + "/>";
        css += " c" + i + " { background: " + NAMED[i] + " }";
    }
    const page = runner.render({ xml: xml + "</r>", css }).page();
    for (let i = 0; i < NAMED.length; i += 2) {
        Expect.color(page.colorAt(50, i + 1), "#" + NAMED[i + 1], NAMED[i]);
    }
});

suite.test("color", "every system color is accepted and the deprecated ones map to the current ones", (runner) => {
    for (const value of ["AccentColor", "AccentColorText", "ActiveText", "ButtonBorder", "ButtonFace", "ButtonText", "Canvas", "CanvasText", "Field",
        "FieldText", "GrayText", "Highlight", "HighlightText", "LinkText", "Mark", "MarkText", "SelectedItem", "SelectedItemText", "VisitedText"]) {
        const computed = fixture.painted(runner, "#123456; color: " + value);
        assert.notDeepEqual(computed, fixture.painted(runner, "#123456"), value);
    }
    // Appendix A.
    for (const [current, deprecated] of [
        ["ButtonBorder", ["ActiveBorder", "InactiveBorder", "ThreeDDarkShadow", "ThreeDHighlight", "ThreeDLightShadow", "ThreeDShadow", "WindowFrame"]],
        ["Canvas", ["ActiveCaption", "AppWorkspace", "Background", "InactiveCaption", "InfoBackground", "Menu", "Scrollbar", "Window"]],
        ["ButtonFace", ["ButtonHighlight", "ButtonShadow", "ThreeDFace"]],
        ["CanvasText", ["CaptionText", "InfoText", "MenuText", "WindowText"]],
        ["GrayText", ["InactiveCaptionText"]]
    ]) {
        const expected = fixture.painted(runner, "#123456; color: " + current);
        for (const value of deprecated) {
            assert.deepEqual(fixture.painted(runner, "#123456; color: " + value), expected, value);
        }
    }
});

suite.test("color", "transparent is transparent black and keywords are case-insensitive", (runner) => {
    const page = runner.render({ xml: "<r><a/></r>", css: "a { display: block; width: 100px; height: 100px; background: red }"
        + " a { background: transparent }" }).page();
    assert.ok(page.of("fill").every((record) => record.alpha === 0), "nothing shows");
    Expect.color(fixture.painted(runner, "LiMe"), "#00ff00", "named");
    assert.deepEqual(fixture.painted(runner, "canvastext"), fixture.painted(runner, "CANVASTEXT"), "system");
});

suite.test("color", "modern hsl and hwb accept numbers and the legacy forms do not mix", (runner) => {
    Expect.color(fixture.painted(runner, "hsl(32 100 50)"), "#ff8800", "numbers");
    Expect.color(fixture.painted(runner, "hwb(0 40 40)"), "#996666", "hwb numbers");
    Expect.color(fixture.painted(runner, "hsla(120, 100%, 25%, 1)"), "#008000", "legacy hsla");
    Expect.color(fixture.painted(runner, "rgba(255 136 0 / 100%)"), "#ff8800", "rgba alias");
    for (const value of ["hsl(32, 100, 50)", "hsl(none, 100%, 50%)", "hwb(0, 40%, 40%)", "rgb(1, 2, 3 / 0.5)", "rgb(1 2 3, 0.5)"]) {
        Expect.color(fixture.painted(runner, "lime; color: " + value), "#00ff00", "invalid " + value);
    }
});

suite.test("color", "hex notations", (runner) => {
    for (const [value, expected] of [["#f80", "#ff8800"], ["#FF8800", "#ff8800"], ["#f80f", "#ff8800"], ["#ff8800ff", "#ff8800"]]) {
        Expect.color(fixture.painted(runner, value), expected, value);
    }
    // Half transparent red over white.
    Expect.color(fixture.painted(runner, "#ff000080"), "#ff0000", "alpha is carried by the paint and not the color", 0.02);
});

suite.test("color", "rgb, hsl and hwb functions", (runner) => {
    for (const [value, expected] of [
        ["rgb(255, 136, 0)", "#ff8800"], ["rgb(100% 50% 0%)", "#ff8000"], ["rgb(300 -20 0)", "#ff0000"], ["hsl(32 100% 50%)", "#ff8800"],
        ["hsl(120deg, 100%, 25%)", "#008000"], ["hsl(0.5turn 100% 50%)", "#00ffff"], ["hwb(0 0% 0%)", "#ff0000"], ["hwb(0 40% 40%)", "#996666"],
        ["hwb(0 60% 60%)", "#808080"], ["rgb(none 255 none)", "#00ff00"], ["rgb(calc(100 + 155) 0 0)", "#ff0000"]
    ]) {
        Expect.color(fixture.painted(runner, value), expected, value);
    }
});

suite.test("color", "lab, lch, oklab, oklch and color()", (runner) => {
    // The expected values are the sRGB conversions of the sample code of CSS Color 4 §19.
    for (const [value, expected] of [
        ["lab(100 0 0)", "#ffffff"], ["lab(0 0 0)", "#000000"], ["lab(54.29 80.8 69.89)", "#ff0000"], ["lch(54.29 106.84 40.86)", "#ff0000"],
        ["oklab(1 0 0)", "#ffffff"], ["oklab(0.62796 0.22486 0.12585)", "#ff0000"], ["oklch(0.62796 0.25768 29.2339)", "#ff0000"],
        ["color(srgb 1 0.5 0)", "#ff8000"], ["color(srgb-linear 0.5 0.5 0.5)", "#bcbcbc"], ["color(display-p3 1 1 1)", "#ffffff"],
        ["color(xyz-d65 0.9505 1 1.089)", "#ffffff"]
    ]) {
        Expect.color(probe.painted(runner, "background: " + value).rgb, expected, value, 0.02);
    }
});

suite.test("color", "percentage reference ranges and lightness clamping of lab, lch, oklab and oklch", (runner) => {
    const painted = (value) => fixture.painted(runner, value);
    // §9.3 and §9.4 give the number each 100% stands for.
    for (const [percentage, number] of [
        ["lab(50% 40% -20%)", "lab(50 50 -25)"], ["lch(50% 40% 40)", "lch(50 60 40)"], ["oklab(60% 25% -25%)", "oklab(0.6 0.1 -0.1)"],
        ["oklch(60% 25% 40)", "oklch(0.6 0.1 40)"], ["lab(150 20 20)", "lab(100 20 20)"], ["oklab(-1 0 0)", "oklab(0 0 0)"],
        ["oklch(0.5 -1 40)", "oklch(0.5 0 40)"]
    ]) {
        assert.deepEqual(painted(percentage), painted(number), percentage);
    }
});

suite.test("color", "the initial value is black, it is inherited and invalid values are ignored", (runner) => {
    const page = runner.render({
        xml: "<r><a>i<b>j</b></a><a>k</a></r>", css: "a { display: block } a { color: red }"
    }).page();
    Expect.color(page.find("j").glyphs[0].color.rgb, "#ff0000", "inherited");
    const initial = runner.render({ xml: "<r>x</r>" }).page();
    Expect.color(initial.find("x").glyphs[0].color.rgb, "#000000", "initial");
    for (const value of ["#12345", "rgb(1 2)", "rgb(1, 2 3)", "rgb(10%, 5, 5)", "bluish", "ff0000", "hsl(1 2)", "12"]) {
        Expect.color(fixture.painted(runner, "lime; color: " + value), "#00ff00", "invalid " + value);
    }
});

suite.test("color", "currentcolor on color itself is the inherited color", (runner) => {
    const page = runner.render({ xml: "<r><a><b>x</b></a></r>", css: "a { color: blue } b { color: currentcolor }" }).page();
    Expect.color(page.find("x").glyphs[0].color.rgb, "#0000ff", "currentcolor");
});

suite.test("color", "hue units, mixed modern channels, clamping and alpha arguments", (runner) => {
    for (const [value, expected] of [
        ["hsl(480 100% 50%)", "#00ff00"], ["hsl(-240 100% 50%)", "#00ff00"], ["hsl(133.333333grad 100% 50%)", "#00ff00"],
        ["hsl(2.0943951rad 100% 50%)", "#00ff00"], ["hsl(32 -50% 50%)", "#808080"], ["rgb(100% 128 0)", "#ff8000"],
        ["hsl(none 100% 50%)", "#ff0000"], ["color(srgb 100% 50% 0%)", "#ff8000"]
    ]) {
        Expect.color(fixture.painted(runner, value), expected, value);
    }
    for (const value of ["rgb(100%, 128, 0)", "color(srgb 1 1)","color(srgb, 1, 1, 1)", "lab(50, 0, 0)",
        "rgb(1 2 3 /)", "hsl(50% 100% 50%)"]) {
        Expect.color(fixture.painted(runner, "lime; color: " + value), "#00ff00", "invalid " + value);
    }
    const alpha = (value) => runner.render({
        xml: "<r><a/></r>", css: "a { display: block; width: 100px; height: 100px; background: " + value + " }"
    }).page().of("fill")[0].alpha;
    for (const value of ["rgb(255 0 0 / 0.5)", "hsl(0 100% 50% / 50%)", "hwb(0 0% 0% / .5)", "lab(54.29 80.8 69.89 / 50%)",
        "lch(54.29 106.84 40.86 / 0.5)", "oklab(0.63 0.22 0.13 / 0.5)", "oklch(0.63 0.26 29 / 0.5)", "color(srgb 1 0 0 / 0.5)"]) {
        Expect.near(alpha(value), 0.5, value, 0.005);
    }
    Expect.near(alpha("rgb(255 0 0 / 2)"), 1, "alpha above one is clamped", 0.005);
});

suite.test("color", "every predefined color space of color() is accepted", (runner) => {
    for (const space of ["srgb", "srgb-linear", "display-p3", "display-p3-linear", "a98-rgb", "prophoto-rgb", "rec2020", "xyz", "xyz-d50",
        "xyz-d65"]) {
        const page = runner.render({
            xml: "<r><a/></r>", css: "a { display: block; width: 100px; height: 100px; background: color(" + space + " 0.2 0.3 0.4) }"
        }).page();
        assert.equal(page.of("fill").length, 1, space);
    }
});

suite.test("color", "currentcolor is resolved against the color of the element that uses it", (runner) => {
    const page = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; color: red; border-top: 0 solid currentcolor } b { display: block; color: blue; height: 20px; "
            + "background: currentcolor }"
    }).page();
    Expect.color(page.colorAt(50, 10), "#0000ff", "the child's own color");
});

suite.test("color", "the examples of hsl() in section 7 and of lime in section 3.2", (runner) => {
    for (const [value, expected] of [["hsl(120deg 100% 50%)", "#00ff00"], ["hsl(120deg 100% 25%)", "#008000"],
        ["hsl(120deg 100% 75%)", "#80ff80"], ["hsl(120deg 75% 85%)", "#bcf5bc"], ["hsl(0deg 100% 50%)", "#ff0000"],
        ["rgb(0 255 0)", "#00ff00"], ["rgb(0% 100% 0%)", "#00ff00"], ["color(sRGB 0 1 0)", "#00ff00"]]) {
        Expect.color(fixture.painted(runner, value), expected, value);
    }
    Expect.color(fixture.painted(runner, "hsl(calc(infinity) 100% 50%)"), "#ff0000", "an infinite hue is 0");
    Expect.color(fixture.painted(runner, "hsl(-540 100% 50%)"), "#00ffff", "-540 is 180 degrees");
});

suite.test("color", "a missing component behaves as zero", (runner) => {
    for (const [missing, zero] of [["lab(50 none none)", "lab(50 0 0)"], ["oklch(0.6 0.1 none)", "oklch(0.6 0.1 0)"],
        ["lch(none 40 100)", "lch(0 40 100)"], ["hwb(none 0% 0%)", "hwb(0 0% 0%)"], ["color(srgb none 1 none)", "color(srgb 0 1 0)"]]) {
        assert.deepEqual(fixture.painted(runner, missing), fixture.painted(runner, zero), missing);
    }
});

suite.test("color", "the legacy syntax takes percentages or numbers and a comma separated alpha", (runner) => {
    const alpha = (value) => runner.render({
        xml: "<r><a/></r>", css: "a { display: block; width: 100px; height: 100px; background: " + value + " }"
    }).page().of("fill")[0].alpha;
    Expect.color(fixture.painted(runner, "rgb(100%, 0%, 0%)"), "#ff0000", "percentages");
    Expect.near(alpha("rgba(100%, 0%, 0%, 0.5)"), 0.5, "number alpha", 0.005);
    Expect.near(alpha("rgba(255, 0, 0, 50%)"), 0.5, "percentage alpha", 0.005);
    Expect.near(alpha("hsla(0, 100%, 50%, 0.5)"), 0.5, "hsla", 0.005);
    for (const value of ["rgb(1, 2, 3,)", "rgb(1,, 2, 3)", "oklab(0.5, 0, 0)", "lch(50, 0, 0)"]) {
        Expect.color(fixture.painted(runner, "lime; color: " + value), "#00ff00", "invalid " + value);
    }
    const none = runner.render({
        xml: "<r><a/></r>", css: "a { display: block; width: 100px; height: 100px; background: rgb(255 0 0 / none) }"
    }).page();
    assert.ok(none.of("fill").every((record) => record.alpha === 0), "a missing alpha is zero");
});

suite.test("color", "a tagged image is treated as being in the color space it names", (runner) => {
    // 12, 13, 0 and 1 are the code points of Display P3 in ITU-T H.273.
    const page = runner.render({
        xml: "<r><a/></r>", css: "a { display: block; content: url(p3.png) }",
        files: { "p3.png": new PngWriter().image(10, 10, () => [128, 178, 128], { cicp: [12, 13, 0, 1] }) }
    }).page();
    const record = page.images()[0];
    const tagged = Array.isArray(page.file.resolve(record.stream.get("ColorSpace")));
    assert.ok(tagged || Math.abs(page.imagePixel(record, 0, 0)[0] - 0.443) < 0.02, "the values are not read as sRGB");
});

suite.test("opacity", "a box with opacity below one paints in the layer of positioned boxes", (runner) => {
    const page = runner.render({
        xml: "<r><g/><a/></r>",
        css: "g { display: block; width: 100px; height: 20px; margin-bottom: -20px; background: #ff0000; opacity: 0.99 } "
            + "a { display: block; width: 100px; height: 20px; background: #0000ff }"
    }).page();
    const color = page.colorAt(50, 10);
    assert.ok(color[0] > 0.9 && color[2] < 0.1, "above the block that follows: " + color.join());
});

suite.test("opacity", "applies to the ::before pseudo-element", (runner) => {
    const page = opacity.render(runner, "g::before { content: \"\"; display: block; height: 10px; background: #0000ff; opacity: 0.5 }");
    Expect.near(opacity.alpha(page, "#0000ff"), 0.5, "before", 0.005);
    Expect.near(opacity.alpha(page, "#ff0000"), 1, "sibling", 0.005);
});

suite.test("opacity", "a value below one makes a stacking context", (runner) => {
    const page = runner.render({
        xml: "<r><g><a/></g></r>",
        css: "g { display: block; width: 100px; height: 100px; background: #0000ff; opacity: 0.99 } "
            + "a { display: block; position: relative; z-index: -1; width: 100px; height: 100px; background: #ff0000 }"
    }).page();
    const color = page.colorAt(50, 50);
    assert.ok(color[0] > 0.9 && color[2] < 0.1, "the negative child stays above the background: " + color.join());
});

suite.test("color", "the hex examples of §5.2", (runner) => {
    Expect.color(fixture.painted(runner, "#123"), "#112233", "three digits are doubled");
    Expect.color(fixture.painted(runner, "#0000ffcc"), "#0000ff", "eight digits");
    Expect.near(fixture.alpha(runner, "#0000ffcc"), 0.8, "eight digit alpha", 0.005);
    Expect.near(fixture.alpha(runner, "#0f08"), 136 / 255, "four digit alpha", 0.005);
    for (const value of ["#1234567", "#12", "#ggg", "# fff"]) {
        Expect.color(fixture.painted(runner, "lime; color: " + value), "#00ff00", "invalid " + value);
    }
});

suite.test("color", "colors of the HSL tables in §7.3", (runner) => {
    for (const [value, expected] of [["hsl(0 100% 90%)", "#ffcccc"], ["hsl(0 20% 50%)", "#996666"], ["hsl(0 80% 90%)", "#fad1d1"],
        ["hsl(30 100% 80%)", "#ffcc99"], ["hsl(30 60% 30%)", "#7a4d1f"], ["hsl(0 0% 70%)", "#b3b3b3"]]) {
        Expect.color(fixture.painted(runner, value), expected, value);
    }
});

suite.test("color", "the hwb() examples and tables of §8", (runner) => {
    Expect.color(fixture.painted(runner, "hwb(150 20% 10%)"), fixture.percent(20, 90, 55), "simple");
    Expect.color(fixture.painted(runner, "hsl(150 77.78% 55%)"), fixture.percent(20, 90, 55), "the same in hsl");
    Expect.color(fixture.painted(runner, "hwb(45 40% 80%)"), fixture.percent(33.33, 33.33, 33.33), "achromatic");
    for (const [value, expected] of [["hwb(30 0% 20%)", "#cc6600"], ["hwb(30 20% 20%)", "#cc8033"], ["hwb(30 20% 100%)", "#2a2a2b"],
        ["hwb(270 80% 0%)", "#e5ccff"], ["hwb(330 0% 80%)", "#33001a"], ["hwb(390 0% 0%)", "#ff8000"], ["hwb(30 100% 100%)", "#808080"]]) {
        Expect.color(fixture.painted(runner, value), expected, value);
    }
});

suite.test("color", "the sample colors of lab(), lch(), oklab() and oklch() in §9", (runner) => {
    for (const [expected, values] of [
        [fixture.percent(49.06, 13.87, 15.9), ["lab(29.2345% 39.3825 20.0664)", "lch(29.2345% 44.2 27)", "oklab(40.101% 0.1147 0.0453)",
            "oklch(40.101% 0.12332 21.555)"]],
        [fixture.percent(77.61, 36.34, 2.45), ["lab(52.2345 40.1645 59.9971)", "lch(52.2345% 72.2 56.2)", "oklab(59.686% 0.1009 0.1192)",
            "oklch(59.686% 0.15619 49.7694)"]],
        [fixture.percent(61.65, 57.51, 9.28), ["lab(60.2345 -5.3654 58.956)", "lch(60.2345 59.2 95.2)", "oklab(0.65125 -0.0320 0.1274)",
            "oklch(0.65125 0.13138 104.097)"]],
        [fixture.percent(40.73, 65.12, 22.35), ["lab(62.2345% -34.9638 47.7721)", "lch(62.2345% 59.2 126.2)", "oklab(66.016% -0.1084 0.1114)",
            "oklch(0.66016 0.15546 134.231)"]],
        [fixture.percent(38.29, 67.27, 93.85), ["lab(67.5345 -8.6911 -41.6019)", "lch(67.5345% 42.5 258.2)", "oklab(72.322% -0.0465 -0.1150)",
            "oklch(72.322% 0.12403 247.996)"]],
        [fixture.percent(50.2, 0, 50.2), ["lab(29.69% 44.888% -29.04%)", "lch(29.69% 45.553% 327.1)", "oklab(42.1% 41% -25%)",
            "oklch(42.1% 48.25% 328.4)"]]
    ]) {
        for (const value of values) {
            Expect.color(fixture.painted(runner, value), expected, value);
        }
    }
});

suite.test("color", "a lightness of 0% or 100% is displayed as black or white (§9, §14.2)", (runner) => {
    for (const [value, expected] of [["lab(100 50 50)", "#ffffff"], ["lch(100% 100 30)", "#ffffff"], ["oklab(1 0.2 0.1)", "#ffffff"],
        ["oklch(100% 0.3 30)", "#ffffff"], ["lab(0 50 50)", "#000000"], ["lch(0% 100 30)", "#000000"], ["oklab(0 0.2 0.1)", "#000000"],
        ["oklch(0% 0.3 30)", "#000000"]]) {
        Expect.color(fixture.painted(runner, value), expected, value);
    }
});

suite.test("color", "an unknown color space in color() gives opaque black (§10.1)", (runner) => {
    for (const value of ["color(profoto-rgb 0.4835 0.9167 0.2188)", "color(nowhere 1 1 1)"]) {
        Expect.color(fixture.painted(runner, "lime; color: " + value), "#000000", value);
    }
});

suite.test("color", "the equivalent colors of the examples in §10 and §11", (runner) => {
    for (const [expected, values] of [
        [fixture.percent(69.1, 13.9, 25.9), ["color(srgb 0.691 0.139 0.259)", "color(srgb-linear 0.435 0.017 0.055)"]],
        ["#7654cd", ["rgb(46.27451% 32.94118% 80.39216%)", "lab(44.35772% 36.0479 -58.9859)", "oklab(54.43237% 0.0681665 -0.1656703)",
            "color(xyz-d50 0.2004941 0.140872 0.4470838)", "color(xyz-d65 0.216595 0.1459994 0.594365)",
            "color(xyz 0.216595 0.1459994 0.594365)"]],
        ["#ffffff", ["color(xyz-d50 0.9642957 1 0.8251046)", "color(xyz-d65 0.9504559 1 1.089058)"]],
        ["#6c88ea", ["oklch(65% 0.15 270)", "lab(57.9% 11.4 -53.7)", "color(display-p3 0.445 0.529 0.891)",
            "color(rec2020 0.522 0.557 0.892)"]]
    ]) {
        for (const value of values) {
            Expect.color(fixture.painted(runner, value), expected, value);
        }
    }
});

suite.test("color", "the rec2020 lime keeps its values outside sRGB (§10.1, §10.8)", (runner) => {
    // The channels are shifted into sRGB so that no gamut mapping algorithm takes part.
    const value = "color(from color(rec2020 0.42053 0.979780 0.00579) display-p3 calc(r + 0.6) calc(g * 0.5) calc(b + 0.5))";
    Expect.color(fixture.painted(runner, value), [0.119, 0.512, 0.343], "display-p3 components");
});

suite.test("color", "system color pairs are legible (§6.2)", (runner) => {
    for (const [background, foreground] of [["Canvas", "CanvasText"], ["Canvas", "LinkText"], ["Canvas", "VisitedText"],
        ["Canvas", "ActiveText"], ["ButtonFace", "ButtonText"], ["Field", "FieldText"], ["Mark", "MarkText"],
        ["Highlight", "HighlightText"], ["SelectedItem", "SelectedItemText"], ["AccentColor", "AccentColorText"]]) {
        const ratio = fixture.contrast(fixture.painted(runner, background), fixture.painted(runner, foreground));
        assert.ok(ratio >= 4.5, background + " with " + foreground + " has contrast " + ratio);
    }
});

suite.test("color", "AccentColor takes its value from accent-color (§6.2)", (runner) => {
    Expect.color(fixture.painted(runner, "lime; accent-color: #ff0000; color: AccentColor"), "#ff0000", "accent");
});

suite.test("color", "an inherited currentcolor is resolved on the child (§6.4, §15)", (runner) => {
    const page = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; color: red; background-color: currentcolor } "
            + "b { display: block; width: 100px; height: 100px; color: blue; background-color: inherit }"
    }).page();
    Expect.color(page.colorAt(50, 50), "#0000ff", "the keyword is inherited");
});

suite.test("color", "interpolation premultiplies the alpha (§13.5)", (runner) => {
    const other = "rgb(76% 62% 3% / 0.4), color(display-p3 0.84 0.19 0.72 / 0.6))";
    for (const [value, expected] of [
        ["color-mix(in srgb, rgb(24% 12% 98% / 0.4), rgb(62% 26% 64% / 0.6))", fixture.percent(46.8, 20.4, 77.6)],
        ["color-mix(in lab, " + other, fixture.percent(87.604, 38.956, 51.753)],
        ["color-mix(in lch, " + other, fixture.percent(99.344, 28.029, 28.277)]
    ]) {
        Expect.color(fixture.painted(runner, value), expected, value);
        Expect.near(fixture.alpha(runner, value), 0.5, value + " alpha", 0.005);
    }
});

suite.test("color", "the hue interpolation examples (§13.6)", (runner) => {
    const red = "oklch(0.6 0.24 30), oklch(0.8 0.15 90))";
    const brown = "oklch(0.5 0.1 30), ";
    for (const [method, colors, expected] of [
        ["increasing", brown + "oklch(0.7 0.1 190))", fixture.percent(51.73, 52.26, 22.03)],
        ["shorter", brown + "oklch(0.7 0.1 190))", fixture.percent(51.73, 52.26, 22.03)],
        ["increasing", brown + "oklch(0.7 0.1 230))", fixture.percent(42.44, 54.95, 28.93)],
        ["decreasing", brown + "oklch(0.7 0.1 190))", fixture.percent(49.98, 46.03, 72.08)],
        ["longer", brown + "oklch(0.7 0.1 190))", fixture.percent(49.98, 46.03, 72.08)],
        ["decreasing", brown + "oklch(0.7 0.1 230))", fixture.percent(57.47, 43.44, 67.8)]
    ]) {
        const value = "color-mix(in oklch " + method + " hue, " + colors;
        Expect.color(fixture.painted(runner, value), expected, value);
    }
    // These two midpoints are on the edge of sRGB, where the gamut mapping algorithms of §14.2 differ.
    for (const [value, expected] of [["color-mix(in oklch, " + red, fixture.percent(87.66, 51.96, 0)],
        ["color-mix(in oklch longer hue, " + red, fixture.percent(0, 66.25, 100)]]) {
        Expect.color(fixture.painted(runner, value), expected, value, 0.05);
    }
});

suite.test("color", "missing components are carried forward or filled from the other color (§13.4)", (runner) => {
    for (const [mixed, same] of [
        ["color-mix(in oklch, lch(50% 0.02 none), color(display-p3 0.7 0.5 none))", "oklch(60.2545% 0.07615 78.748)"],
        ["color-mix(in oklch, oklch(78.3% 0.108 326.5), oklch(39.2% 0.4 none))", "oklch(58.75% 0.254 326.5)"],
        ["color-mix(in oklch, oklch(0.783 0.108 326.5 / 0.5), oklch(0.392 0.4 0 / none))", "oklch(58.75% 0.254 343.25)"],
        ["color-mix(in lch, lab(50% none none), lch(70% 30 100))", "lch(60% 30 100)"],
        ["color-mix(in oklab, rgb(none none none / 50%), oklab(0.5 0.1 0.1))", "oklab(0.5 0.1 0.1)"]
    ]) {
        Expect.color(fixture.painted(runner, mixed), fixture.painted(runner, same), mixed);
    }
    Expect.near(fixture.alpha(runner, "color-mix(in oklch, oklch(0.783 0.108 326.5 / 0.5), oklch(0.392 0.4 0 / none))"), 0.5,
        "carried alpha", 0.005);
    Expect.near(fixture.alpha(runner, "color-mix(in oklab, rgb(none none none / 50%), oklab(0.5 0.1 0.1))"), 0.75,
        "mixed alpha", 0.005);
});

suite.test("color", "gradients use sRGB for legacy colors and Oklab otherwise (§13.3)", (runner) => {
    const middle = (colors) => fixture.box(runner, "background-image: linear-gradient(to right, " + colors + ")").colorAt(50, 50);
    Expect.color(middle("red, #00f"), "#800080", "legacy colors", 0.02);
    for (const [first, second] of [["rgb(none 0 0)", "blue"], ["red", "oklch(0.5 0.2 260)"], ["color(srgb 1 0 0)", "blue"]]) {
        const expected = fixture.painted(runner, "color-mix(in oklab, " + first + ", " + second + ")");
        Expect.color(middle(first + ", " + second), expected, first + " to " + second, 0.02);
    }
});

suite.test("color", "calc() in sRGB colors is clamped to the channel range (§15.1)", (runner) => {
    for (const [value, expected] of [["rgb(calc(64 * 2) 127 255)", "#807fff"], ["hsl(38.82 calc(2 * 50%) 50%)", "#ffa500"],
        ["rgb(calc(100 * 4) 127 calc(20 - 35))", "#ff7f00"], ["rgb(calc(infinity) calc(-infinity) calc(NaN))", "#ff0000"]]) {
        Expect.color(fixture.painted(runner, value), expected, value);
    }
});

suite.test("color", "an inherited currentcolor follows the color of the first line (§15.5)", (runner) => {
    const page = runner.render({
        xml: "<r><p>AAA BBB</p></r>",
        css: "r { color: forestgreen; text-shadow: 150px 0 currentColor } "
            + "p { display: block; width: 60px; color: mediumseagreen } p::first-line { color: yellowgreen }"
    }).page();
    const painted = (color) => page.glyphs(color).map((glyph) => glyph.text).join("");
    assert.equal(painted("#9acd32"), "AAAAAA", "text and shadow of the first line");
    assert.equal(painted("#3cb371"), "BBBBBB", "text and shadow of the second line");
});

class Opacity {
    render(runner, css, xml = "<r><g><a/><b/></g></r>") {
        return runner.render({
            xml, css: "g { display: block } a, b { display: block; width: 100px; height: 20px; background: #ff0000 } b { background: #00ff00 } " + css
        }).page();
    }

    alpha(page, color) {
        const record = page.fills(color)[0];
        return record.alpha * record.groupAlpha;
    }
}

const opacity = new Opacity();

suite.test("opacity", "numbers and percentages, clamped to the unit range", (runner) => {
    for (const [value, expected] of [["1", 1], ["0.5", 0.5], ["25%", 0.25], ["1.5", 1], ["150%", 1], ["calc(0.2 + 0.2)", 0.4]]) {
        Expect.near(opacity.alpha(opacity.render(runner, "a { opacity: " + value + " }"), "#ff0000"), expected, value, 0.005);
    }
    for (const value of ["0", "-1"]) {
        const page = opacity.render(runner, "a { opacity: " + value + " }");
        assert.ok(page.fills("#ff0000").length === 0 || opacity.alpha(page, "#ff0000") === 0, value + " is fully transparent");
    }
});

suite.test("opacity", "applies to the whole group and is not inherited", (runner) => {
    const page = opacity.render(runner, "g { opacity: 0.5 }");
    for (const color of ["#ff0000", "#00ff00"]) {
        const record = page.fills(color)[0];
        Expect.near(record.groupAlpha, 0.5, "group alpha", 0.005);
        Expect.near(record.alpha, 1, "content alpha", 0.005);
    }
    const nested = opacity.render(runner, "r { opacity: 0.5 } g { opacity: 0.5 }");
    Expect.near(opacity.alpha(nested, "#ff0000"), 0.25, "nested groups multiply", 0.005);
});

suite.test("opacity", "invalid values are ignored", (runner) => {
    for (const value of ["half", "1px", "0.5 0.5"]) {
        Expect.near(opacity.alpha(opacity.render(runner, "a { opacity: 0.5; opacity: " + value + " }"), "#ff0000"), 0.5, value, 0.005);
    }
});
