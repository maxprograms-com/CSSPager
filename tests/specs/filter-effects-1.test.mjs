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

class Filtering {
    render(runner, color, filter, extra = "") {
        return runner.render({
            xml: "<r><a/></r>",
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: " + color + "; filter: " + filter
                + "; " + extra + " }"
        }).page();
    }

    shown(page, x, y) {
        // A filtered result may be painted in layers with alpha, so what the viewer shows is their composite over white.
        let result = [1, 1, 1];
        for (const record of page.records) {
            if (record.kind === "glyph" || !page.covers(record, x, y)) {
                continue;
            }
            const color = page.colorOf(record, x, y);
            if (color === undefined) {
                continue;
            }
            let alpha = record.alpha * record.groupAlpha;
            if (record.kind === "image" && record.stream.dict.has("SMask")) {
                alpha *= this.imageAlpha(page, record, x, y);
            }
            result = result.map((value, i) => color[i] * alpha + value * (1 - alpha));
        }
        return result;
    }

    imageAlpha(page, record, x, y) {
        const mask = page.file.resolve(record.stream.dict.get("SMask"));
        const [a, b, c, d, e, f] = record.matrix;
        const determinant = a * d - b * c;
        const u = (d * (x - e) - c * (y - f)) / determinant;
        const v = (a * (y - f) - b * (x - e)) / determinant;
        const width = mask.get("Width");
        const height = mask.get("Height");
        const column = Math.min(width - 1, Math.max(0, Math.floor(u * width)));
        const row = Math.min(height - 1, Math.max(0, Math.floor((1 - v) * height)));
        return mask.data()[row * width + column] / 255;
    }
}

class Primitives {
    render(runner, primitives, attributes = "", color = "red") {
        return runner.render({
            xml: "<r><a/></r>",
            files: {
                "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><filter id=\"f\" x=\"0\" y=\"0\" width=\"1\" height=\"1\""
                    + " color-interpolation-filters=\"sRGB\" " + attributes + ">" + primitives + "</filter></svg>"
            },
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: "
                + color + "; filter: url(f.svg#f) }"
        }).page();
    }
}

const suite = new SpecSuite("filter-effects-1");
const fixture = new Filtering();
const primitives = new Primitives();
const BASE = "#ff8000";

suite.test("filter", "the color functions transform colors with their matrices", (runner) => {
    const rgb = [1, 128 / 255, 0];
    const luma = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    const clamp = (value) => Math.min(1, Math.max(0, value));
    const cases = [
        ["none", rgb],
        ["brightness(50%)", rgb.map((value) => value * 0.5)],
        ["brightness(0)", [0, 0, 0]],
        ["contrast(0)", [0.5, 0.5, 0.5]],
        ["contrast(2)", rgb.map((value) => clamp(2 * value - 0.5))],
        ["invert(1)", rgb.map((value) => 1 - value)],
        ["invert(100%)", rgb.map((value) => 1 - value)],
        ["grayscale(1)", [luma, luma, luma]],
        ["sepia(1)", [
            clamp(0.393 * rgb[0] + 0.769 * rgb[1] + 0.189 * rgb[2]), clamp(0.349 * rgb[0] + 0.686 * rgb[1] + 0.168 * rgb[2]),
            clamp(0.272 * rgb[0] + 0.534 * rgb[1] + 0.131 * rgb[2])
        ]],
        ["saturate(0)", [0.213 * rgb[0] + 0.715 * rgb[1] + 0.072 * rgb[2], 0.213 * rgb[0] + 0.715 * rgb[1] + 0.072 * rgb[2],
            0.213 * rgb[0] + 0.715 * rgb[1] + 0.072 * rgb[2]]],
        ["hue-rotate(360deg)", rgb]
    ];
    for (const [value, expected] of cases) {
        Expect.color(fixture.shown(fixture.render(runner, BASE, value), 150, 150), expected, value, 0.02);
    }
});

suite.test("filter", "hue-rotate turns the hue with the hueRotate matrix", (runner) => {
    // Rows of the hueRotate matrix at 180 degrees: constant part minus the cosine part.
    const matrix = [[-0.574, 1.43, 0.144], [0.426, 0.43, 0.144], [0.426, 1.43, -0.856]];
    const rgb = [0.2, 0.4, 0.6];
    const expected = matrix.map((row) => Math.min(1, Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2])));
    Expect.color(fixture.shown(fixture.render(runner, "#336699", "hue-rotate(180deg)"), 150, 150), expected, "180deg", 0.02);
});

suite.test("filter", "functions apply in order, opacity sets alpha and invalid lists are ignored", (runner) => {
    const at = (value) => fixture.shown(fixture.render(runner, "#ff0000", value), 150, 150);
    Expect.color(at("opacity(0.5)"), "#ff8080", "opacity", 0.02);
    Expect.color(at("invert(1) brightness(0.5)"), "#008080", "invert then darken", 0.02);
    Expect.color(at("brightness(0.5) invert(1)"), "#80ffff", "darken then invert", 0.02);
    Expect.color(at("brightness(-1)"), "#ff0000", "negative amount is invalid");
    Expect.color(at("brightness(0.5) wobble(1)"), "#ff0000", "one unknown function invalidates the list");
    Expect.color(at("invert()"), "#00ffff", "an omitted invert amount is 1", 0.02);
    Expect.color(at("brightness()"), "#ff0000", "an omitted brightness amount is 1", 0.02);
    Expect.color(at("opacity(2)"), "#ff0000", "opacity is clamped to 1", 0.02);
    Expect.color(at("blur() hue-rotate()"), "#ff0000", "omitted blur and angle are zero", 0.02);
    Expect.color(at("invert(1) url(f.svg#nothing)"), "#ff0000", "a missing filter element ignores the whole chain", 0.02);
    Expect.color(at("invert(1) hue-rotate(0)"), "#00ffff", "a zero angle needs no unit", 0.02);
    Expect.color(at("invert(1) hue-rotate(5)"), "#ff0000", "another number is not an angle", 0.02);
    Expect.color(at("invert(200%)"), "#00ffff", "invert is clamped to 1", 0.02);
});

suite.test("filter", "omitted amounts default to 1, percentages equal numbers and larger amounts are allowed where not clamped", (runner) => {
    const at = (value) => fixture.shown(fixture.render(runner, "#336699", value), 150, 150);
    for (const [omitted, given] of [["grayscale()", "grayscale(100%)"], ["sepia()", "sepia(1)"], ["grayscale()", "grayscale(3)"],
        ["contrast()", "none"], ["saturate()", "none"], ["brightness(100%)", "none"], ["contrast(200%)", "contrast(2)"],
        ["saturate(200%)", "saturate(2)"]]) {
        Expect.color(at(omitted), at(given), omitted + " equals " + given, 0.02);
    }
    Expect.color(at("brightness(3)"), [0.6, 1, 1], "brightness above one", 0.02);
    for (const value of ["grayscale(-1)", "sepia(-1)", "saturate(-1)", "contrast(-1)", "invert(-1)", "opacity(-1)", "blur(-1px)", "blur(10%)",
        "drop-shadow(1px 1px -1px)", "drop-shadow(1px)", "invert(1), brightness(0.5)"]) {
        Expect.color(at(value), "#336699", value + " is invalid", 0.02);
    }
});

suite.test("filter", "makes a containing block and a stacking context", (runner) => {
    const page = runner.render({
        xml: "<r><p><a/></p><b/></r>",
        css: "p { display: block; margin-left: 50px; width: 100px; height: 100px; filter: brightness(1) }"
            + " a { display: block; position: fixed; left: 10px; top: 10px; width: 20px; height: 20px; background: red }"
            + " b { display: block; position: absolute; left: 0; top: 0; width: 1px; height: 1px }"
    }).page();
    Expect.box(page.box("#ff0000"), { x: 60, y: 10 }, "containing block of a fixed box");
    const order = runner.render({
        xml: "<r><p><a/></p><b/></r>",
        css: "p { display: block; height: 100px; filter: brightness(1) } a { display: block; position: relative; z-index: 9; width: 100px;"
            + " height: 100px; background: red } b { display: block; position: relative; z-index: 1; margin-top: -100px; width: 100px;"
            + " height: 100px; background: blue }"
    }).page();
    Expect.color(fixture.shown(order, 50, 50), "#0000ff", "the child cannot leave the stacking context", 0.02);
});

suite.test("filter", "drop-shadow takes its color first or last and blurs its edges", (runner) => {
    const first = fixture.render(runner, "#ff0000", "drop-shadow(blue 150px 0)");
    const last = fixture.render(runner, "#ff0000", "drop-shadow(150px 0 blue)");
    for (const page of [first, last]) {
        Expect.color(fixture.shown(page, 300, 150), "#0000ff", "shadow", 0.02);
    }
    const soft = fixture.render(runner, "#000000", "drop-shadow(150px 0 10px black)");
    Expect.near(fixture.shown(soft, 250, 150)[0], 0.5, "the edge of the shadow is half covered", 0.08);
});

suite.test("flood-color", "currentcolor is the color of the filter element, and it is not inherited", (runner) => {
    const render = (filter, primitive) => runner.render({
        xml: "<r><a/></r>",
        files: {
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><filter id=\"f\" x=\"0\" y=\"0\" width=\"1\" height=\"1\" color-interpolation-filters=\"sRGB\""
                + " style=\"" + filter + "\"><feFlood style=\"" + primitive + "\"/></filter></svg>"
        },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: red; filter: url(f.svg#f) }"
    }).page();
    Expect.color(fixture.shown(render("color: #00ff00", "flood-color: currentcolor"), 150, 150), "#00ff00", "currentcolor", 0.02);
    Expect.color(fixture.shown(render("flood-color: blue", ""), 150, 150), "#000000", "not inherited", 0.02);
});

suite.test("color-interpolation-filters", "is linearRGB initially and inherited by the primitives", (runner) => {
    const render = (filter, primitive) => runner.render({
        xml: "<r><a/></r>",
        files: {
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><filter id=\"f\" x=\"0\" y=\"0\" width=\"1\" height=\"1\" style=\"" + filter + "\">"
                + "<feColorMatrix style=\"" + primitive + "\" type=\"matrix\" values=\"0.5 0 0 0 0  0 0.5 0 0 0  0 0 0.5 0 0  0 0 0 1 0\"/></filter></svg>"
        },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: white; filter: url(f.svg#f) }"
    }).page();
    Expect.color(fixture.shown(render("", ""), 150, 150), "#bcbcbc", "initial", 0.02);
    Expect.color(fixture.shown(render("color-interpolation-filters: sRGB", ""), 150, 150), "#808080", "inherited", 0.02);
    Expect.color(fixture.shown(render("color-interpolation-filters: sRGB", "color-interpolation-filters: linearRGB"), 150, 150), "#bcbcbc",
        "the primitive overrides", 0.02);
    // The shorthand filter functions work in sRGB whatever the property says.
    Expect.color(fixture.shown(fixture.render(runner, "#ffffff", "brightness(0.5)", "color-interpolation-filters: linearRGB"), 150, 150),
        "#808080", "filter functions", 0.02);
});

suite.test("filter", "drop-shadow without a color uses the color property", (runner) => {
    const page = fixture.render(runner, "#ff0000", "drop-shadow(30px 40px)", "color: blue");
    Expect.color(fixture.shown(page, 220, 230), "#0000ff", "shadow", 0.02);
});

suite.test("filter", "is not inherited", (runner) => {
    const page = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; position: absolute; left: 100px; top: 100px; filter: brightness(0.5) } b { display: block; width: 100px;"
            + " height: 100px; background: red }"
    }).page();
    // Applying it again on the child would darken the color to a quarter.
    Expect.color(fixture.shown(page, 150, 150), "#800000", "once", 0.02);
});

suite.test("filter", "blur spreads the edges", (runner) => {
    const page = fixture.render(runner, "#000000", "blur(10px)");
    const at = (x) => fixture.shown(page, x, 150)[0];
    Expect.near(at(150), 0, "centre stays black", 0.05);
    Expect.near(at(100), 0.5, "the edge is half covered", 0.08);
    // At one standard deviation outside, the Gaussian leaves about 16 percent coverage.
    Expect.near(at(90), 0.84, "one sigma outside", 0.08);
    Expect.near(at(110), 0.16, "one sigma inside", 0.08);
    assert.ok(at(60) > 0.99, "nothing four sigmas away");
});

suite.test("filter", "drop-shadow paints an offset shadow of the alpha under the element", (runner) => {
    const page = fixture.render(runner, "#ff0000", "drop-shadow(30px 40px 0 #0000ff)");
    Expect.color(fixture.shown(page, 150, 150), "#ff0000", "element over its shadow", 0.02);
    Expect.color(fixture.shown(page, 220, 230), "#0000ff", "shadow", 0.02);
    Expect.color(fixture.shown(page, 115, 230), "#ffffff", "outside both", 0.02);
});

suite.test("filter", "url refers to an SVG filter element", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        files: {
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><filter id=\"f\" x=\"0\" y=\"0\" width=\"1\" height=\"1\" color-interpolation-filters=\"sRGB\">"
                + "<feColorMatrix type=\"matrix\" values=\"0 0 0 0 0  1 0 0 0 0  0 0 0 0 0  0 0 0 1 0\"/></filter></svg>"
        },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: red; filter: url(f.svg#f) }"
    }).page();
    Expect.color(fixture.shown(page, 150, 150), "#00ff00", "red moved to green", 0.02);
});

suite.test("filter", "applies to borders, text and descendants and leaves the geometry alone", (runner) => {
    const page = runner.render({
        xml: "<r><a><b>MM</b></a><d/></r>",
        css: "a { display: block; width: 100px; border: 10px solid red; filter: invert(1) } b { display: block; height: 40px; background: red;"
            + " color: black } d { display: block; width: 50px; height: 20px; background: blue }"
    }).page();
    Expect.color(fixture.shown(page, 5, 30), "#00ffff", "border", 0.02);
    Expect.color(fixture.shown(page, 90, 40), "#00ffff", "descendant", 0.02);
    Expect.box(page.box("#0000ff"), { x: 0, y: 60 }, "what follows stays where it was");
});

suite.test("filter", "is applied before clipping and opacity", (runner) => {
    const clipped = fixture.render(runner, "#000000", "blur(10px)", "clip-path: inset(0)");
    Expect.color(fixture.shown(clipped, 90, 150), "#ffffff", "the blur outside the clip is cut off", 0.02);
    assert.ok(fixture.shown(clipped, 101, 150)[0] > 0.3, "the edge inside is already blurred");
    const faded = fixture.render(runner, "#ff0000", "invert(1)", "opacity: 0.5");
    Expect.color(fixture.shown(faded, 150, 150), "#80ffff", "opacity of the filtered color", 0.02);
});

suite.test("filter", "takes every angle unit and negative angles", (runner) => {
    const at = (value) => fixture.shown(fixture.render(runner, "#336699", "hue-rotate(" + value + ")"), 150, 150);
    for (const value of ["0.5turn", "200grad", "3.14159rad", "-180deg", "540deg"]) {
        Expect.color(at(value), at("180deg"), value, 0.02);
    }
});

suite.test("filter", "is a presentation attribute of SVG elements", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>", css: "a { display: block; position: absolute; left: 100px; top: 100px; content: url(\"f.svg\") }",
        files: {
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"100\"><rect width=\"100\" height=\"100\" fill=\"#ff0000\""
                + " filter=\"invert(1)\"/></svg>"
        }
    }).page();
    Expect.color(fixture.shown(page, 150, 150), "#00ffff", "attribute", 0.02);
});

suite.test(["flood-color", "flood-opacity"], "give the color of feFlood", (runner) => {
    const render = (style) => runner.render({
        xml: "<r><a/></r>",
        files: {
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><filter id=\"f\" x=\"0\" y=\"0\" width=\"1\" height=\"1\" color-interpolation-filters=\"sRGB\">"
                + "<feFlood style=\"" + style + "\"/></filter></svg>"
        },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: red; filter: url(f.svg#f) }"
    }).page();
    Expect.color(fixture.shown(render("flood-color: blue"), 150, 150), "#0000ff", "flood-color", 0.02);
    Expect.color(fixture.shown(render(""), 150, 150), "#000000", "initial black", 0.02);
    Expect.color(fixture.shown(render("flood-color: blue; flood-opacity: 0.5"), 150, 150), "#8080ff", "flood-opacity", 0.02);
    Expect.color(fixture.shown(render("flood-color: blue; flood-opacity: 25%"), 150, 150), "#bfbfff", "percentage", 0.02);
    Expect.color(fixture.shown(render("flood-color: blue; flood-opacity: 7"), 150, 150), "#0000ff", "clamped", 0.02);
});

suite.test("lighting-color", "colors the light of a lighting primitive", (runner) => {
    // A flat surface lit from straight above reflects the light color times the diffuse constant.
    const render = (style) => runner.render({
        xml: "<r><a/></r>",
        files: {
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><filter id=\"f\" x=\"0\" y=\"0\" width=\"1\" height=\"1\" color-interpolation-filters=\"sRGB\">"
                + "<feDiffuseLighting diffuseConstant=\"1\" surfaceScale=\"0\" style=\"" + style + "\"><feDistantLight elevation=\"90\"/>"
                + "</feDiffuseLighting></filter></svg>"
        },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: red; filter: url(f.svg#f) }"
    }).page();
    Expect.color(fixture.shown(render("lighting-color: #00ff00"), 150, 150), "#00ff00", "lighting-color", 0.02);
    Expect.color(fixture.shown(render(""), 150, 150), "#ffffff", "initial white", 0.02);
});

suite.test(["in", "result"], "take the named, the previous or the source image", (runner) => {
    const at = (body) => fixture.shown(primitives.render(runner, body), 150, 150);
    const blue = "<feFlood flood-color=\"blue\" result=\"b\"/>";
    const green = "<feFlood flood-color=\"#00ff00\" result=\"g\"/>";
    Expect.color(at(blue + green + "<feOffset in=\"b\"/>"), "#0000ff", "a named result", 0.02);
    Expect.color(at(blue + green + "<feOffset/>"), "#00ff00", "the previous result", 0.02);
    Expect.color(at("<feOffset/>"), "#ff0000", "the first primitive takes the source", 0.02);
    Expect.color(at(blue + "<feOffset in=\"SourceGraphic\"/>"), "#ff0000", "SourceGraphic", 0.02);
    Expect.color(at("<feOffset in=\"SourceAlpha\"/>"), "#000000", "SourceAlpha", 0.02);
    Expect.color(at(blue + green + "<feOffset in=\"later\"/><feFlood result=\"later\"/><feOffset in=\"b\"/>"), "#0000ff",
        "reuse of a name", 0.02);
    Expect.color(at(blue + green + "<feOffset in=\"nothing\"/>"), "#00ff00", "an unknown name is as if absent", 0.02);
    Expect.color(at(blue + "<feFlood flood-color=\"#00ff00\" result=\"b\"/>" + "<feFlood/><feOffset in=\"b\"/>"),
        "#00ff00", "the closest preceding result of a repeated name", 0.02);
    Expect.color(at(blue + "<feOffset in=\"g\"/>" + green), "#00ff00", "only the last tree is used", 0.02);
});

suite.test("filter", "without primitives leaves the element unrendered", (runner) => {
    Expect.color(fixture.shown(primitives.render(runner, ""), 150, 150), "#ffffff", "nothing");
});

suite.test(["x", "y", "width", "height"], "restrict a primitive to its subregion", (runner) => {
    const flood = (attributes) => primitives.render(runner, "<feFlood flood-color=\"blue\" " + attributes + "/>");
    const half = flood("x=\"0\" y=\"0\" width=\"50\" height=\"100\"");
    Expect.color(fixture.shown(half, 125, 150), "#0000ff", "inside", 0.02);
    Expect.color(fixture.shown(half, 175, 150), "#ffffff", "outside");
    for (const value of ["width=\"0\"", "width=\"-5\"", "height=\"0\"", "height=\"-5\""]) {
        Expect.color(fixture.shown(flood(value), 150, 150), "#ffffff", value + " disables");
    }
    const union = primitives.render(runner,
        "<feFlood flood-color=\"blue\" x=\"0\" y=\"0\" width=\"50\" height=\"100\"/><feOffset dx=\"25\"/>");
    Expect.color(fixture.shown(union, 140, 150), "#0000ff", "the shifted flood inside the inherited subregion", 0.02);
    Expect.color(fixture.shown(union, 110, 150), "#ffffff", "shifted away");
    Expect.color(fixture.shown(union, 165, 150), "#ffffff", "clipped by the default subregion of its input");
});

suite.test("primitiveUnits", "can express primitive values as fractions of the bounding box", (runner) => {
    const page = primitives.render(runner, "<feFlood flood-color=\"blue\" x=\"0\" y=\"0\" width=\"0.5\" height=\"1\"/>",
        "primitiveUnits=\"objectBoundingBox\"");
    Expect.color(fixture.shown(page, 125, 150), "#0000ff", "left half", 0.02);
    Expect.color(fixture.shown(page, 175, 150), "#ffffff", "right half");
});

suite.test(["feBlend", "mode", "in2"], "blends the first input over the second", (runner) => {
    const at = (mode) => fixture.shown(primitives.render(runner, "<feFlood flood-color=\"#808080\" result=\"g\"/>"
        + "<feBlend in=\"SourceGraphic\" in2=\"g\"" + mode + "/>", "", "#ff8000"), 150, 150);
    const source = [1, 128 / 255, 0];
    const gray = 128 / 255;
    const cases = [
        ["", source],
        [" mode=\"normal\"", source],
        [" mode=\"multiply\"", source.map((value) => value * gray)],
        [" mode=\"screen\"", source.map((value) => value + gray - value * gray)],
        [" mode=\"darken\"", source.map((value) => Math.min(value, gray))],
        [" mode=\"lighten\"", source.map((value) => Math.max(value, gray))],
        [" mode=\"difference\"", source.map((value) => Math.abs(value - gray))],
        [" mode=\"exclusion\"", source.map((value) => value + gray - 2 * value * gray)],
        [" mode=\"color-dodge\"", source.map((value) => value === 0 ? 0 : Math.min(1, gray / (1 - value)))]
    ];
    for (const [mode, expected] of cases) {
        Expect.color(at(mode), expected, "feBlend" + mode, 0.02);
    }
});

suite.test(["feBlend", "no-composite"], "composites source over the second input unless told not to", (runner) => {
    const at = (attribute) => fixture.shown(primitives.render(runner,
        "<feFlood flood-color=\"blue\" flood-opacity=\"0.5\" result=\"b\"/><feFlood flood-color=\"red\" result=\"r\"/>"
        + "<feBlend in=\"b\" in2=\"r\"" + attribute + "/>"), 150, 150);
    Expect.color(at(""), "#800080", "source over", 0.02);
    Expect.color(at(" no-composite=\"no-composite\""), "#8080ff", "mixing only", 0.02);
});

suite.test(["feColorMatrix", "type", "values"], "applies the matrix its type describes", (runner) => {
    const at = (attributes) => fixture.shown(primitives.render(runner, "<feColorMatrix" + attributes + "/>", "",
        "#ff8000"), 150, 150);
    const rgb = [1, 128 / 255, 0];
    const saturated = [0.213, 0.715, 0.072];
    const gray = saturated[0] * rgb[0] + saturated[1] * rgb[1] + saturated[2] * rgb[2];
    Expect.color(at(""), "#ff8000", "identity initially", 0.02);
    Expect.color(at(" type=\"matrix\""), "#ff8000", "identity without values", 0.02);
    Expect.color(at(" type=\"saturate\""), "#ff8000", "saturate 1", 0.02);
    Expect.color(at(" type=\"saturate\" values=\"0\""), [gray, gray, gray], "saturate 0", 0.02);
    Expect.color(at(" type=\"hueRotate\""), "#ff8000", "rotation 0", 0.02);
    Expect.color(at(" values=\"0,0,1,0,0, 0,1,0,0,0, 1,0,0,0,0, 0,0,0,1,0\""), "#0080ff", "commas", 0.02);
    Expect.color(at(" values=\"0 0 1 0 0\""), "#ff8000", "too few values pass through", 0.02);
    Expect.color(at(" type=\"saturate\" values=\"0 0\""), "#ff8000", "too many values pass through", 0.02);
    const luma = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    Expect.color(at(" type=\"luminanceToAlpha\""), [1 - luma, 1 - luma, 1 - luma], "black with the luminance as alpha",
        0.02);
});

suite.test(["feColorMatrix", "saturate", "hueRotate"], "oversaturates past 1 and rotates the hue", (runner) => {
    const at = (attributes, color) => fixture.shown(primitives.render(runner, "<feColorMatrix" + attributes + "/>",
        "", color), 150, 150);
    const rgb = [192 / 255, 128 / 255, 64 / 255];
    const gray = 0.213 * rgb[0] + 0.715 * rgb[1] + 0.072 * rgb[2];
    Expect.color(at(" type=\"saturate\" values=\"2\"", "#c08040"),
        rgb.map((value) => Math.min(1, Math.max(0, gray + 2 * (value - gray)))), "saturate 2", 0.02);
    Expect.color(at(" type=\"hueRotate\" values=\"180\"", "red"), [0, 0.426, 0.426], "half turn", 0.02);
    Expect.color(at(" type=\"hueRotate\" values=\"360\"", "#c08040"), "#c08040", "full turn", 0.02);
});

suite.test("feColorMatrix", "computes on colors that are not premultiplied", (runner) => {
    const page = primitives.render(runner, "<feFlood flood-color=\"#808080\" flood-opacity=\"0.5\"/>"
        + "<feColorMatrix values=\"1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0 1\"/>");
    Expect.color(fixture.shown(page, 150, 150), "#808080", "full alpha keeps the color", 0.02);
});

suite.test(["feComponentTransfer", "feFuncR", "feFuncG", "feFuncB", "feFuncA", "type"],
        "remaps each channel with its transfer function", (runner) => {
    const at = (functions, color = "#ff8000") => fixture.shown(primitives.render(runner, "<feComponentTransfer>"
        + functions + "</feComponentTransfer>", "", color), 150, 150);
    const green = 128 / 255;
    Expect.color(at(""), "#ff8000", "unspecified functions are identity", 0.02);
    Expect.color(at("<feFuncR type=\"identity\"/><feFuncG/>"), "#ff8000", "identity is initial", 0.02);
    Expect.color(at("<feFuncR type=\"table\" tableValues=\"0 0 1 1\"/>"
        + "<feFuncG type=\"table\" tableValues=\"1,1,0,0\"/><feFuncB type=\"table\" tableValues=\"0 1 1 0\"/>"),
        [1, 1 - (green - 1 / 3) * 3, 0], "table", 0.02);
    Expect.color(at("<feFuncG type=\"table\" tableValues=\"\"/>"), "#ff8000", "empty table is identity", 0.02);
    Expect.color(at("<feFuncG type=\"table\"/>"), "#ff8000", "missing table is identity", 0.02);
    Expect.color(at("<feFuncG type=\"discrete\" tableValues=\"0.2 0.4 0.9\"/>"), [1, 0.4, 0], "discrete step", 0.02);
    Expect.color(at("<feFuncR type=\"discrete\" tableValues=\"0.2 0.4 0.9\"/>"), [0.9, green, 0],
        "discrete at 1", 0.02);
    Expect.color(at("<feFuncR type=\"linear\" slope=\".5\" intercept=\".25\"/>"
        + "<feFuncG type=\"linear\" slope=\".5\"/><feFuncB type=\"linear\" slope=\".5\" intercept=\".5\"/>"),
        [0.75, green / 2, 0.5], "linear", 0.02);
    Expect.color(at("<feFuncG type=\"linear\"/>"), "#ff8000", "slope 1 and intercept 0", 0.02);
    Expect.color(at("<feFuncG type=\"gamma\" amplitude=\"2\" exponent=\"3\" offset=\"0.1\"/>"),
        [1, 2 * green * green * green + 0.1, 0], "gamma", 0.02);
    Expect.color(at("<feFuncG type=\"gamma\"/>"), "#ff8000", "gamma initial values", 0.02);
    Expect.color(at("<feFuncB type=\"linear\" intercept=\"1\"/><feFuncB type=\"linear\" intercept=\"0.5\"/>"),
        [1, green, 0.5], "last function of a kind", 0.02);
    Expect.color(at("<feFuncR type=\"linear\" slope=\"3\"/>"), "#ff8000", "clamped to 1", 0.02);
    Expect.color(at("<feFuncA type=\"linear\" slope=\"0.5\"/>"), [1, 1 - (1 - green) / 2, 0.5], "alpha", 0.02);
});

suite.test("feComponentTransfer", "computes on colors that are not premultiplied", (runner) => {
    const page = primitives.render(runner, "<feFlood flood-color=\"#404040\" flood-opacity=\"0.5\"/>"
        + "<feComponentTransfer><feFuncR type=\"linear\" slope=\"2\"/><feFuncG type=\"linear\" slope=\"2\"/>"
        + "<feFuncB type=\"linear\" slope=\"2\"/><feFuncA type=\"linear\" slope=\"2\"/></feComponentTransfer>");
    Expect.color(fixture.shown(page, 150, 150), "#808080", "doubled color at full alpha", 0.02);
});

suite.test(["feComposite", "operator"], "combines the inputs with the Porter-Duff operators", (runner) => {
    const at = (attributes) => {
        const page = runner.render({
            xml: "<r><a/></r>",
            files: { "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><filter id=\"f\" filterUnits=\"userSpaceOnUse\""
                    + " x=\"0\" y=\"0\" width=\"200\" height=\"100\" color-interpolation-filters=\"sRGB\">"
                    + "<feFlood x=\"0\" y=\"0\" width=\"60\" height=\"100\" flood-color=\"red\" result=\"r\"/>"
                    + "<feFlood x=\"40\" y=\"0\" width=\"60\" height=\"100\" flood-color=\"blue\" result=\"b\"/>"
                    + "<feComposite x=\"0\" y=\"0\" width=\"200\" height=\"100\" in=\"r\" in2=\"b\"" + attributes
                    + "/></filter></svg>" },
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
                + " background: green; filter: url(f.svg#f) }"
        }).page();
        return [120, 150, 180].map((x) => fixture.shown(page, x, 150));
    };
    const red = [1, 0, 0];
    const blue = [0, 0, 1];
    const none = [1, 1, 1];
    const cases = [
        ["", [red, red, blue]],
        [" operator=\"over\"", [red, red, blue]],
        [" operator=\"in\"", [none, red, none]],
        [" operator=\"out\"", [red, none, none]],
        [" operator=\"atop\"", [none, red, blue]],
        [" operator=\"xor\"", [red, none, blue]],
        [" operator=\"lighter\"", [red, [1, 0, 1], blue]]
    ];
    for (const [attributes, expected] of cases) {
        const shown = at(attributes);
        for (let i = 0; i < 3; i++) {
            Expect.color(shown[i], expected[i], "operator" + attributes + " region " + i, 0.02);
        }
    }
});

suite.test(["feComposite", "arithmetic", "k1", "k2", "k3", "k4"], "adds the weighted inputs", (runner) => {
    const at = (attributes) => fixture.shown(primitives.render(runner,
        "<feFlood flood-color=\"#804020\" result=\"a\"/><feFlood flood-color=\"#408040\" result=\"b\"/>"
        + "<feComposite in=\"a\" in2=\"b\" operator=\"arithmetic\"" + attributes + "/>"), 150, 150);
    const first = [128 / 255, 64 / 255, 32 / 255];
    const second = [64 / 255, 128 / 255, 64 / 255];
    Expect.color(at(""), "#ffffff", "all constants 0 give transparent black", 0.02);
    Expect.color(at(" k2=\"1\""), first, "k2", 0.02);
    Expect.color(at(" k3=\"1\""), second, "k3", 0.02);
    Expect.color(at(" k1=\"1\""), [first[0] * second[0], first[1] * second[1], first[2] * second[2]], "k1", 0.02);
    Expect.color(at(" k4=\"2\""), "#ffffff", "clamped to 1", 0.02);
    Expect.color(at(" k2=\"1\" k3=\"1\" k4=\"-0.25\""), [first[0] + second[0] - 0.25, first[1] + second[1] - 0.25,
        first[2] + second[2] - 0.25], "k4", 0.02);
});

suite.test(["feConvolveMatrix", "order", "kernelMatrix", "divisor", "bias", "preserveAlpha"],
        "convolves each pixel with the rotated kernel", (runner) => {
    const at = (attributes) => fixture.shown(primitives.render(runner,
        "<feConvolveMatrix preserveAlpha=\"true\" edgeMode=\"duplicate\"" + attributes + "/>", "", "#404040"),
        150, 150);
    const gray = 64 / 255;
    const cases = [
        [" kernelMatrix=\"1 1 1 1 1 1 1 1 1\"", gray, "divisor defaults to the sum, order to 3"],
        [" order=\"1\" kernelMatrix=\"2\"", gray, "sum as divisor"],
        [" order=\"1\" kernelMatrix=\"2\" divisor=\"1\"", 2 * gray, "divisor"],
        [" order=\"1\" kernelMatrix=\"2\" divisor=\"0\"", gray, "divisor 0 takes the default"],
        [" order=\"1.9\" kernelMatrix=\"1\" divisor=\"0.5\"", 2 * gray, "order truncated"],
        [" order=\"3 1\" kernelMatrix=\"1,0,1\" divisor=\"1\"", 2 * gray, "orderX by orderY, commas"],
        [" order=\"1\" kernelMatrix=\"1\" bias=\"0.25\"", gray + 0.25, "bias"],
        [" kernelMatrix=\"0 0 0 0 -1 0 0 0 1\"", 0, "zero sum gives divisor 1"],
        [" order=\"3\" kernelMatrix=\"1 1\" divisor=\"1\"", gray, "wrong count passes through"]
    ];
    for (const [attributes, expected, message] of cases) {
        Expect.color(at(attributes), [expected, expected, expected], message, 0.02);
    }
});

suite.test(["feConvolveMatrix", "targetX", "targetY", "edgeMode", "kernelUnitLength"],
        "places the kernel and extends the edges", (runner) => {
    const at = (attributes, x) => fixture.shown(primitives.render(runner,
        "<feFlood x=\"0\" y=\"0\" width=\"60\" height=\"100\" flood-color=\"red\"/>"
        + "<feConvolveMatrix x=\"0\" y=\"0\" width=\"100\" height=\"100\" order=\"3 1\" kernelUnitLength=\"20\""
        + attributes + "/>", "primitiveUnits=\"userSpaceOnUse\""), x, 150);
    const rightmost = " kernelMatrix=\"0 0 1\"";
    // rotating the kernel makes the last value weigh the pixel targetX before
    Expect.color(at(rightmost, 170), "#ff0000", "centred target takes the left neighbour", 0.02);
    Expect.color(at(rightmost + " targetX=\"0\"", 150), "#ff0000", "targetX 0 takes the same pixel", 0.02);
    Expect.color(at(rightmost + " targetX=\"0\"", 170), "#ffffff", "no shift past the edge of the flood", 0.02);
    Expect.color(at(rightmost, 110), "#ff0000", "duplicate is initial", 0.02);
    Expect.color(at(rightmost + " edgeMode=\"wrap\"", 110), "#ffffff", "wrap takes the opposite edge", 0.02);
    Expect.color(at(rightmost + " edgeMode=\"none\"", 110), "#ffffff", "none is transparent", 0.02);
});

suite.test(["feConvolveMatrix", "preserveAlpha"], "convolves the alpha channel unless told not to", (runner) => {
    const at = (attribute) => fixture.shown(primitives.render(runner,
        "<feConvolveMatrix order=\"1\" kernelMatrix=\"0.5\" divisor=\"1\"" + attribute + "/>", "", "black"),
        150, 150);
    Expect.color(at(""), "#808080", "false is initial", 0.02);
    Expect.color(at(" preserveAlpha=\"false\""), "#808080", "alpha halved", 0.02);
    Expect.color(at(" preserveAlpha=\"true\""), "#000000", "alpha kept", 0.02);
});

suite.test(["feDiffuseLighting", "surfaceScale", "diffuseConstant", "feDistantLight", "azimuth", "elevation"],
        "lights a flat surface by the height of the light", (runner) => {
    const at = (attributes, light) => fixture.shown(primitives.render(runner, "<feDiffuseLighting" + attributes + ">"
        + "<feDistantLight" + light + "/></feDiffuseLighting>"), 150, 150);
    Expect.color(at("", " elevation=\"90\""), "#ffffff", "constant 1 and white light initially", 0.02);
    Expect.color(at(" diffuseConstant=\"0.5\"", " elevation=\"90\""), "#808080", "constant", 0.02);
    Expect.color(at("", " elevation=\"30\""), "#808080", "sine of the elevation", 0.02);
    Expect.color(at("", ""), "#000000", "elevation 0 lights nothing, opaque", 0.02);
    Expect.color(at(" surfaceScale=\"5\"", " azimuth=\"90\" elevation=\"90\""), "#ffffff", "flat at any height", 0.02);
    Expect.color(at(" style=\"lighting-color: #ff8000\"", " elevation=\"90\""), "#ff8000", "lighting-color", 0.02);
});

suite.test(["feDiffuseLighting", "fePointLight", "feSpotLight", "pointsAtX", "pointsAtY", "pointsAtZ",
        "limitingConeAngle"], "lights from a position", (runner) => {
    const at = (light, x) => fixture.shown(primitives.render(runner,
        "<feDiffuseLighting kernelUnitLength=\"1\">" + light + "</feDiffuseLighting>"), x, 150.5);
    const point = "<fePointLight x=\"20.5\" y=\"50.5\" z=\"61\"/>";
    const slant = Math.SQRT1_2;
    Expect.color(at(point, 120.5), "#ffffff", "straight above", 0.03);
    Expect.color(at(point, 180.5), [slant, slant, slant], "at 45 degrees", 0.03);
    const spot = " x=\"0\" y=\"50.5\" z=\"51\" pointsAtX=\"0\" pointsAtY=\"50.5\" pointsAtZ=\"0\"";
    const half = [0.5, 0.5, 0.5];
    Expect.color(at("<feSpotLight" + spot + "/>", 150), half, "cosine falloff, exponent 1", 0.03);
    Expect.color(at("<feSpotLight" + spot + " specularExponent=\"3\"/>", 150), [0.25, 0.25, 0.25], "exponent 3", 0.03);
    Expect.color(at("<feSpotLight" + spot + " limitingConeAngle=\"30\"/>", 150), "#000000", "outside the cone", 0.03);
    Expect.color(at("<feSpotLight" + spot + " limitingConeAngle=\"60\"/>", 150), half, "inside the cone", 0.03);
});

suite.test(["feDisplacementMap", "scale", "xChannelSelector", "yChannelSelector"],
        "moves pixels by the channels of the second input", (runner) => {
    const at = (attributes, x) => fixture.shown(primitives.render(runner,
        "<feFlood x=\"0\" y=\"0\" width=\"60\" height=\"100\" flood-color=\"red\" result=\"r\"/>"
        + "<feFlood x=\"0\" y=\"0\" width=\"100\" height=\"100\" flood-color=\"#ff0000\" result=\"map\"/>"
        + "<feDisplacementMap x=\"0\" y=\"0\" width=\"100\" height=\"100\" in=\"r\" in2=\"map\"" + attributes + "/>",
        "primitiveUnits=\"userSpaceOnUse\""), x, 150);
    const red = [1, 0, 0];
    const white = [1, 1, 1];
    Expect.color(at("", 150), red, "scale 0 is initial", 0.02);
    Expect.color(at("", 170), white, "scale 0 moves nothing", 0.02);
    Expect.color(at(" scale=\"40\"", 130), red, "alpha channel is initial", 0.02);
    Expect.color(at(" scale=\"40\"", 150), white, "full channel takes from half the scale ahead", 0.02);
    Expect.color(at(" scale=\"40\" xChannelSelector=\"G\"", 170), red, "empty channel takes from behind", 0.02);
    Expect.color(at(" scale=\"40\" xChannelSelector=\"G\"", 110), white, "nothing left of the image", 0.02);
    Expect.color(at(" scale=\"40\" xChannelSelector=\"R\" yChannelSelector=\"B\"", 130), red, "R and B", 0.02);
});

suite.test(["feDropShadow", "dx", "dy", "stdDeviation"], "offsets by 2 unless told otherwise", (runner) => {
    const at = (attributes, x, y) => fixture.shown(primitives.render(runner,
        "<feDropShadow stdDeviation=\"0\"" + attributes + "/>", "width=\"2\" height=\"2\""), x, y);
    Expect.color(at("", 201, 150), "#000000", "dx 2", 0.02);
    Expect.color(at("", 150, 201), "#000000", "dy 2", 0.02);
    Expect.color(at("", 150, 150), "#ff0000", "input on top", 0.02);
    Expect.color(at(" dx=\"30\" dy=\"0\" flood-color=\"blue\" flood-opacity=\"0.5\"", 220, 150), "#8080ff",
        "colored shadow", 0.02);
});

suite.test(["feGaussianBlur", "stdDeviation", "edgeMode"], "blurs along each axis", (runner) => {
    const at = (attributes, x, y) => fixture.shown(primitives.render(runner, "<feGaussianBlur" + attributes + "/>"),
        x, y);
    const covered = (page, x, y) => 1 - fixture.shown(page, x, y)[0];
    const wide = (attributes) => runner.render({
        xml: "<r><a/></r>",
        files: { "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><filter id=\"f\" x=\"-1\" y=\"-1\" width=\"3\""
                + " height=\"3\" color-interpolation-filters=\"sRGB\"><feGaussianBlur" + attributes
                + "/></filter></svg>" },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
            + " background: black; filter: url(f.svg#f) }"
    }).page();
    const sharp = [["", "0 is initial"], [" stdDeviation=\"0\"", "zero"], [" stdDeviation=\"-5\"", "negative"]];
    for (const [attributes, message] of sharp) {
        const page = wide(attributes);
        Expect.near(covered(page, 98, 150), 0, message, 0.02);
        Expect.near(covered(page, 102, 150), 1, message, 0.02);
    }
    const both = wide(" stdDeviation=\"10\"");
    Expect.near(covered(both, 100, 150), 0.5, "half at the left edge", 0.06);
    Expect.near(covered(both, 150, 100), 0.5, "half at the top edge", 0.06);
    Expect.near(covered(both, 90, 150), 0.16, "one deviation out", 0.06);
    const across = wide(" stdDeviation=\"10 0\"");
    Expect.near(covered(across, 100, 150), 0.5, "x blurred", 0.06);
    Expect.near(covered(across, 150, 102), 1, "y sharp", 0.02);
    const down = wide(" stdDeviation=\"0 10\"");
    Expect.near(covered(down, 150, 100), 0.5, "y blurred", 0.06);
    Expect.near(covered(down, 102, 150), 1, "x sharp", 0.02);
    Expect.color(at(" stdDeviation=\"10\"", 101, 150), [1, 0.44, 0.44], "edgeMode none is initial", 0.1);
    Expect.color(at(" stdDeviation=\"10\" edgeMode=\"duplicate\"", 101, 150), "#ff0000", "duplicate", 0.03);
    Expect.color(at(" stdDeviation=\"10\" edgeMode=\"wrap\"", 101, 150), "#ff0000", "wrap", 0.03);
});

suite.test(["feImage", "href", "xlink:href", "preserveAspectRatio"], "takes its picture from a reference",
        (runner) => {
    const tall = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"20\" viewBox=\"0 0 10 20\">"
        + "<rect width=\"10\" height=\"20\" fill=\"blue\"/></svg>";
    const at = (content, x, y = 150) => fixture.shown(runner.render({
        xml: "<r><a/></r>",
        files: {
            "tall.svg": tall,
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:l=\"http://www.w3.org/1999/xlink\">"
                + "<rect id=\"q\" x=\"10\" y=\"10\" width=\"20\" height=\"20\" fill=\"lime\"/><filter id=\"f\" x=\"0\""
                + " y=\"0\" width=\"1\" height=\"1\" color-interpolation-filters=\"sRGB\">" + content
                + "</filter></svg>"
        },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
            + " background: red; filter: url(f.svg#f) }"
    }).page(), x, y);
    Expect.color(at("<feImage href=\"tall.svg\"/>", 150), "#0000ff", "image in the middle", 0.02);
    Expect.color(at("<feImage href=\"tall.svg\"/>", 110), "#ffffff", "meet leaves the sides empty", 0.02);
    Expect.color(at("<feImage href=\"tall.svg\" preserveAspectRatio=\"none\"/>", 110), "#0000ff", "stretched", 0.02);
    Expect.color(at("<feImage l:href=\"tall.svg\"/>", 150), "#0000ff", "xlink:href", 0.02);
    Expect.color(at("<feImage l:href=\"none.svg\" href=\"tall.svg\"/>", 150), "#0000ff", "href wins", 0.02);
    Expect.color(at("<feImage href=\"none.png\"/>", 150), "#ffffff", "missing image is transparent", 0.02);
    Expect.color(at("<feImage href=\"#q\"/>", 120, 120), "#00ff00", "element drawn as by use", 0.02);
    Expect.color(at("<feImage href=\"#q\"/>", 150), "#ffffff", "nothing outside the element", 0.02);
});

suite.test(["feMerge", "feMergeNode"], "stacks its nodes, the first at the bottom", (runner) => {
    const at = (nodes) => fixture.shown(primitives.render(runner, "<feFlood flood-color=\"blue\" result=\"b\"/>"
        + "<feFlood flood-color=\"lime\" result=\"g\"/><feMerge>" + nodes + "</feMerge>"), 150, 150);
    Expect.color(at("<feMergeNode in=\"b\"/><feMergeNode in=\"g\"/>"), "#00ff00", "last on top", 0.02);
    Expect.color(at("<feMergeNode in=\"g\"/><feMergeNode in=\"b\"/>"), "#0000ff", "first at the bottom", 0.02);
    Expect.color(at("<feMergeNode in=\"SourceGraphic\"/>"), "#ff0000", "single node", 0.02);
    Expect.color(at(""), "#ffffff", "no nodes", 0.02);
});

suite.test(["feMorphology", "operator", "radius"], "thins or fattens by the radius", (runner) => {
    const at = (attributes, x, y = 150) => fixture.shown(primitives.render(runner,
        "<feFlood x=\"30\" y=\"30\" width=\"40\" height=\"40\" flood-color=\"black\"/>"
        + "<feMorphology x=\"0\" y=\"0\" width=\"100\" height=\"100\"" + attributes + "/>",
        "primitiveUnits=\"userSpaceOnUse\""), x, y);
    const black = "#000000";
    const white = "#ffffff";
    const cases = [
        ["", 132, black, "radius 0 is initial and disables"],
        [" operator=\"dilate\" radius=\"-5\"", 132, black, "negative disables"],
        [" radius=\"10\"", 135, white, "erode is initial"],
        [" radius=\"10\"", 150, black, "eroded core"],
        [" operator=\"erode\" radius=\"10\"", 165, white, "eroded right side"],
        [" operator=\"dilate\" radius=\"10\"", 125, black, "dilated"],
        [" operator=\"dilate\" radius=\"10\"", 115, white, "no further than the radius"]
    ];
    for (const [attributes, x, expected, message] of cases) {
        Expect.color(at(attributes, x), expected, message, 0.02);
    }
    Expect.color(at(" operator=\"dilate\" radius=\"10 2\"", 125), black, "x radius", 0.02);
    Expect.color(at(" operator=\"dilate\" radius=\"10 2\"", 150, 125), white, "y radius", 0.02);
});

suite.test(["feOffset", "dx", "dy"], "moves its input by the offset", (runner) => {
    const at = (attributes, x, y) => fixture.shown(primitives.render(runner,
        "<feOffset" + attributes + "/>", "width=\"2\" height=\"2\""), x, y);
    Expect.color(at("", 101, 101), "#ff0000", "0 initially", 0.02);
    Expect.color(at(" dx=\"50\"", 225, 150), "#ff0000", "dx", 0.02);
    Expect.color(at(" dx=\"50\"", 125, 150), "#ffffff", "left empty", 0.02);
    Expect.color(at(" dy=\"50\"", 150, 225), "#ff0000", "dy", 0.02);
    Expect.color(at(" dy=\"-50\"", 150, 175), "#ffffff", "negative dy", 0.02);
});

suite.test(["feSpecularLighting", "specularConstant", "specularExponent", "surfaceScale"],
        "adds the highlight of the light", (runner) => {
    const at = (attributes, elevation) => fixture.shown(primitives.render(runner,
        "<feFlood flood-color=\"black\" result=\"k\"/><feSpecularLighting in=\"SourceAlpha\"" + attributes
        + " result=\"s\"><feDistantLight elevation=\"" + elevation + "\"/></feSpecularLighting>"
        + "<feMerge><feMergeNode in=\"k\"/><feMergeNode in=\"s\"/></feMerge>"), 150, 150);
    const half = Math.cos(Math.PI / 6);
    Expect.color(at("", 90), "#ffffff", "constant 1 initially", 0.02);
    Expect.color(at(" specularConstant=\"0.5\"", 90), "#808080", "constant", 0.02);
    Expect.color(at("", 30), [half, half, half], "exponent 1 of the halfway angle", 0.02);
    Expect.color(at(" specularExponent=\"4\"", 30), [0.5625, 0.5625, 0.5625], "exponent", 0.02);
    Expect.color(at(" surfaceScale=\"7\"", 90), "#ffffff", "flat at any height", 0.02);
    Expect.color(at(" style=\"lighting-color: #ff8000\"", 90), "#ff8000", "lighting-color", 0.02);
});

suite.test("feSpecularLighting", "gives an alpha of its brightest channel", (runner) => {
    const page = primitives.render(runner, "<feSpecularLighting specularConstant=\"0\">"
        + "<feDistantLight elevation=\"90\"/></feSpecularLighting>");
    Expect.color(fixture.shown(page, 150, 150), "#ffffff", "no light, no coverage", 0.02);
});

suite.test("feTile", "repeats the subregion of its input", (runner) => {
    const page = primitives.render(runner,
        "<feFlood x=\"0\" y=\"0\" width=\"10\" height=\"20\" flood-color=\"red\" result=\"r\"/>"
        + "<feFlood x=\"10\" y=\"0\" width=\"10\" height=\"20\" flood-color=\"blue\" result=\"b\"/>"
        + "<feMerge x=\"0\" y=\"0\" width=\"20\" height=\"20\"><feMergeNode in=\"r\"/><feMergeNode in=\"b\"/>"
        + "</feMerge><feTile/>", "primitiveUnits=\"userSpaceOnUse\"");
    Expect.color(fixture.shown(page, 105, 105), "#ff0000", "first tile", 0.02);
    Expect.color(fixture.shown(page, 115, 105), "#0000ff", "second half", 0.02);
    Expect.color(fixture.shown(page, 185, 185), "#ff0000", "fills the filter region", 0.02);
    Expect.color(fixture.shown(page, 195, 185), "#0000ff", "to the far corner", 0.02);
    Expect.color(fixture.shown(page, 205, 185), "#ffffff", "not beyond it", 0.02);
});

suite.test(["feTurbulence", "type", "baseFrequency", "numOctaves", "seed", "stitchTiles"],
        "generates the noise its parameters describe", (runner) => {
    const noise = (attributes) => {
        const page = primitives.render(runner, "<feTurbulence x=\"0\" y=\"0\" width=\"100\" height=\"100\""
            + attributes + "/><feColorMatrix values=\"1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0 1\"/>",
            "primitiveUnits=\"userSpaceOnUse\"");
        return [[113, 117], [129, 141], [147, 133], [163, 159]].map((point) => fixture.shown(page, point[0],
            point[1]));
    };
    const same = (first, second, message) => {
        for (let i = 0; i < first.length; i++) {
            Expect.color(first[i], second[i], message, 0.02);
        }
    };
    const differ = (first, second, message) => {
        const changed = first.some((color, i) => color.some((value, j) => Math.abs(value - second[i][j]) > 0.03));
        assert.ok(changed, message);
    };
    for (const color of noise(" type=\"fractalNoise\"")) {
        Expect.color(color, "#808080", "frequency 0 is initial, the middle of fractal noise", 0.02);
    }
    for (const color of noise("")) {
        Expect.color(color, "#000000", "turbulence is initial, 0 at frequency 0", 0.02);
    }
    const base = " baseFrequency=\"0.07\"";
    same(noise(base), noise(base + " type=\"turbulence\""), "type initial");
    same(noise(base), noise(base + " numOctaves=\"1\""), "one octave initially");
    same(noise(base), noise(base + " seed=\"0\""), "seed 0 initially");
    same(noise(base), noise(base + " seed=\"1\""), "seeds 0 and 1 set up alike");
    same(noise(base + " seed=\"5\""), noise(base + " seed=\"5.9\""), "seed truncated");
    same(noise(base), noise(base + " stitchTiles=\"noStitch\""), "noStitch initial");
    same(noise(base), noise(" baseFrequency=\"0.07 0.07\""), "one number for both directions");
    same(noise(" baseFrequency=\"0.105\" stitchTiles=\"stitch\""),
        noise(" baseFrequency=\"0.11\" stitchTiles=\"stitch\""), "frequency adjusted to whole tiles");
    differ(noise(base), noise(base + " seed=\"5\""), "seed");
    differ(noise(base), noise(base + " numOctaves=\"3\""), "octaves");
    differ(noise(base), noise(base + " type=\"fractalNoise\""), "type");
    differ(noise(base), noise(" baseFrequency=\"0.07 0.2\""), "two frequencies");
});

suite.test(["filter", "filterUnits", "x", "y", "width", "height", "primitiveUnits"],
        "covers the filter region, 10 percent around the bounding box initially", (runner) => {
    const render = (attributes, flood = "") => runner.render({
        xml: "<r><a/></r>",
        files: {
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><filter id=\"f\" color-interpolation-filters=\"sRGB\" "
                + attributes + "><feFlood flood-color=\"blue\" " + flood + "/></filter></svg>"
        },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
            + " background: red; filter: url(f.svg#f) }"
    }).page();
    const inside = (page, points, message) => {
        for (const point of points) {
            Expect.color(fixture.shown(page, point[0], point[1]), "#0000ff", message, 0.02);
        }
    };
    const outside = (page, points, message) => {
        for (const point of points) {
            Expect.color(fixture.shown(page, point[0], point[1]), "#ffffff", message, 0.02);
        }
    };
    const initial = render("");
    inside(initial, [[92, 150], [208, 150], [150, 92], [150, 208]], "120 percent from -10 percent");
    outside(initial, [[88, 150], [212, 150], [150, 88], [150, 212]], "beyond the region");
    const box = render("x=\"0.5\" y=\"0\" width=\"50%\" height=\"2\"");
    inside(box, [[152, 102], [198, 295]], "fractions of the bounding box");
    outside(box, [[148, 150], [202, 150], [175, 98]], "outside the fractions");
    const user = render("filterUnits=\"userSpaceOnUse\" x=\"10\" y=\"20\" width=\"30\" height=\"40\"");
    inside(user, [[112, 122], [138, 158]], "user space lengths");
    outside(user, [[108, 140], [142, 140], [125, 118], [125, 162]], "outside the lengths");
    const clipped = render("x=\"0\" y=\"0\" width=\"1\" height=\"1\"", "x=\"-50\" y=\"0\" width=\"300\" height=\"100\"");
    inside(clipped, [[102, 150], [198, 150]], "region");
    outside(clipped, [[98, 150], [202, 150]], "the region clips every primitive");
    const fractions = render("primitiveUnits=\"objectBoundingBox\"", "x=\"0\" y=\"0\" width=\"0.5\" height=\"1\"");
    inside(fractions, [[148, 150]], "primitive fractions");
    outside(fractions, [[152, 150]], "primitive fractions end");
    inside(render("", "x=\"0\" y=\"0\" width=\"50\" height=\"100\""), [[148, 150]], "userSpaceOnUse is initial");
});

suite.test("filter", "the filter element is never rendered and works inside display none", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        files: {
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><g display=\"none\"><filter id=\"f\" x=\"0\" y=\"0\""
                + " width=\"1\" height=\"1\" color-interpolation-filters=\"sRGB\" display=\"inline\">"
                + "<feFlood flood-color=\"blue\"/></filter></g></svg>"
        },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
            + " background: red; filter: url(f.svg#f) }"
    }).page();
    Expect.color(fixture.shown(page, 150, 150), "#0000ff", "referenced", 0.02);
});

suite.test("filter", "inherits properties into the filter element from its own ancestors only", (runner) => {
    const at = (group) => fixture.shown(runner.render({
        xml: "<r><a/></r>",
        files: {
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><g " + group + "><filter id=\"f\" x=\"0\" y=\"0\""
                + " width=\"1\" height=\"1\" color-interpolation-filters=\"sRGB\">"
                + "<feFlood flood-color=\"currentColor\"/></filter></g></svg>"
        },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
            + " color: red; background: red; filter: url(f.svg#f) }"
    }).page(), 150, 150);
    Expect.color(at("color=\"blue\""), "#0000ff", "from its ancestor", 0.02);
    Expect.color(at(""), "#000000", "not from the referencing element", 0.02);
});

suite.test("filter", "references chain with functions and a reference to anything else drops the chain", (runner) => {
    const at = (value) => fixture.shown(runner.render({
        xml: "<r><a/></r>",
        files: {
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><rect id=\"q\"/><filter id=\"f\" x=\"0\" y=\"0\""
                + " width=\"1\" height=\"1\" color-interpolation-filters=\"sRGB\">"
                + "<feOffset in=\"SourceGraphic\"/></filter></svg>"
        },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
            + " background: red; filter: " + value + " }"
    }).page(), 150, 150);
    Expect.color(at("invert(1) url(f.svg#f)"), "#00ffff", "the previous output is SourceGraphic", 0.02);
    Expect.color(at("url(f.svg#f) invert(1)"), "#00ffff", "a function follows a reference", 0.02);
    Expect.color(at("invert(1) url(f.svg#q)"), "#ff0000", "not a filter element", 0.02);
    Expect.color(at("invert(1) url(none.svg#f)"), "#ff0000", "no such file", 0.02);
});

suite.test("filter", "of the root element makes no containing block", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "r { margin-left: 50px; filter: brightness(1) } a { display: block; position: absolute; left: 10px;"
            + " top: 10px; width: 20px; height: 20px; background: red }"
    }).page();
    Expect.box(page.box("#ff0000"), { x: 10, y: 10 }, "initial containing block");
});

suite.test("lighting-color", "takes currentcolor", (runner) => {
    const page = primitives.render(runner, "<feDiffuseLighting style=\"color: #00ff00; lighting-color: currentcolor\">"
        + "<feDistantLight elevation=\"90\"/></feDiffuseLighting>");
    Expect.color(fixture.shown(page, 150, 150), "#00ff00", "currentcolor", 0.02);
});

suite.test(["feDistantLight", "azimuth"], "turns clockwise from the x axis", (runner) => {
    const at = (flood, azimuth, x, y) => fixture.shown(primitives.render(runner,
        "<feFlood " + flood + " flood-color=\"black\"/><feDiffuseLighting surfaceScale=\"10\" kernelUnitLength=\"1\">"
        + "<feDistantLight elevation=\"45\"" + azimuth + "/></feDiffuseLighting>",
        "primitiveUnits=\"userSpaceOnUse\""), x, y)[0];
    const left = "x=\"0\" y=\"0\" width=\"50\" height=\"100\"";
    const top = "x=\"0\" y=\"0\" width=\"100\" height=\"50\"";
    Expect.near(at(left, "", 149.5, 150.5), 0.774, "0 is initial and lights the right slope", 0.05);
    Expect.near(at(left, " azimuth=\"180\"", 149.5, 150.5), 0, "from the left", 0.02);
    Expect.near(at(top, " azimuth=\"90\"", 150.5, 149.5), 0.774, "90 lights the slope facing down", 0.05);
    Expect.near(at(top, " azimuth=\"270\"", 150.5, 149.5), 0, "270 is from above", 0.02);
});

suite.test(["fePointLight", "feSpotLight", "z"], "stand at the origin initially", (runner) => {
    const at = (light) => fixture.shown(primitives.render(runner,
        "<feDiffuseLighting kernelUnitLength=\"1\">" + light + "</feDiffuseLighting>"), 150.5, 150.5);
    Expect.color(at("<fePointLight x=\"50\" y=\"50\"/>"), "#000000", "z 0 is below the surface", 0.02);
    Expect.color(at("<feSpotLight/>"), "#000000", "all 0", 0.02);
});

suite.test(["color-interpolation-filters", "auto"], "leaves floods and filter functions alone", (runner) => {
    const flood = (value) => fixture.shown(primitives.render(runner, "<feFlood flood-color=\"#808080\"/>",
        "style=\"color-interpolation-filters: " + value + "\""), 150, 150);
    for (const value of ["auto", "sRGB", "linearRGB"]) {
        Expect.color(flood(value), "#808080", value, 0.02);
    }
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
            + " background: #404040; color-interpolation-filters: linearRGB; filter: brightness(2) }"
    }).page();
    Expect.color(fixture.shown(page, 150, 150), "#808080", "functions compute in sRGB", 0.02);
});

suite.test("filter()", "applies filter functions to an image", (runner) => {
    const at = (image, x) => fixture.shown(runner.render({
        xml: "<r><a/></r>",
        files: {
            "i.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"40\">"
                + "<rect width=\"40\" height=\"40\" fill=\"blue\"/></svg>"
        },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
            + " background: red " + image + " no-repeat }"
    }).page(), x, 120);
    Expect.color(at("filter(url(i.svg), invert(1))", 120), "#ffff00", "url image", 0.02);
    Expect.color(at("filter(\"i.svg\", invert(1))", 120), "#ffff00", "string", 0.02);
    Expect.color(at("filter(url(i.svg), grayscale(1) invert(1))", 120), "#ededed", "a list in order", 0.02);
    Expect.color(at("filter(url(i.svg), blur(4px))", 101), "#0000ff", "blur duplicates the edges", 0.03);
    Expect.color(at("filter(url(i.svg), invert(1))", 160), "#ff0000", "keeps the size of the image", 0.02);
});

suite.test(["in", "result"], "defaults to the source, then the previous result", (runner) => {
    const at = (content) => fixture.shown(primitives.render(runner, content), 150, 150);
    const invert = "<feComponentTransfer><feFuncR type=\"table\" tableValues=\"1 0\"/>"
        + "<feFuncG type=\"table\" tableValues=\"1 0\"/><feFuncB type=\"table\" tableValues=\"1 0\"/>"
        + "</feComponentTransfer>";
    const blue = "<feFlood flood-color=\"blue\" result=\"x\"/>";
    const lime = "<feFlood flood-color=\"lime\" result=\"x\"/>";
    Expect.color(at(invert), "#00ffff", "first takes SourceGraphic", 0.02);
    Expect.color(at(blue + invert), "#ffff00", "then the previous result", 0.02);
    Expect.color(at(blue + lime + "<feOffset in=\"x\"/>"), "#00ff00", "closest preceding of a repeated name", 0.02);
    Expect.color(at(blue + "<feOffset in=\"later\"/><feFlood flood-color=\"lime\" result=\"later\"/>"
        + "<feBlend in2=\"x\" mode=\"screen\" in=\"x\"/>"), "#0000ff", "other trees do not matter", 0.02);
    Expect.color(at("<feOffset in=\"later\"/><feFlood flood-color=\"lime\" result=\"later\"/>"
        + "<feMerge><feMergeNode in=\"SourceGraphic\"/></feMerge>"), "#ff0000", "keyword", 0.02);
    Expect.color(at(blue + "<feOffset in=\"later\"/>"), "#0000ff", "a missing name is no name", 0.02);
    Expect.color(at(blue + "<feComposite operator=\"over\" in=\"nothing\" in2=\"SourceGraphic\"/>"), "#0000ff",
        "unknown reference takes the previous result", 0.02);
    Expect.color(at("<feOffset in=\"SourceAlpha\"/>"), "#000000", "SourceAlpha is black", 0.02);
});

suite.test(["FillPaint", "StrokePaint"], "are the paints of the filtered element, without bounds", (runner) => {
    const at = (input, x) => fixture.shown(runner.render({
        xml: "<r><a/></r>",
        files: {
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><filter id=\"f\" x=\"-1\" y=\"0\" width=\"3\""
                + " height=\"1\" color-interpolation-filters=\"sRGB\"><feOffset in=\"" + input + "\"/>"
                + "</filter></svg>"
        },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
            + " background: red; fill: blue; stroke: lime; filter: url(f.svg#f) }"
    }).page(), x, 150);
    for (const x of [50, 150, 250]) {
        Expect.color(at("FillPaint", x), "#0000ff", "fill at " + x, 0.02);
        Expect.color(at("StrokePaint", x), "#00ff00", "stroke at " + x, 0.02);
    }
});

suite.test(["BackgroundImage", "BackgroundAlpha"], "take what is behind the filter region", (runner) => {
    const at = (input) => fixture.shown(runner.render({
        xml: "<r><b/><a/></r>",
        files: {
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><filter id=\"f\" x=\"0\" y=\"0\" width=\"1\""
                + " height=\"1\" color-interpolation-filters=\"sRGB\"><feOffset in=\"" + input + "\"/>"
                + "</filter></svg>"
        },
        css: "b { display: block; position: absolute; left: 0; top: 0; width: 400px; height: 400px; background: blue }"
            + " a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
            + " background: red; filter: url(f.svg#f) }"
    }).page(), 150, 150);
    Expect.color(at("BackgroundImage"), "#0000ff", "backdrop", 0.02);
    Expect.color(at("BackgroundAlpha"), "#000000", "its alpha", 0.02);
});

suite.test(["filter", "feFlood"], "renders only the tree of the last primitive, and nothing without one",
        (runner) => {
    const at = (content) => fixture.shown(primitives.render(runner, content), 150, 150);
    Expect.color(at("<feOffset result=\"a\"/><feFlood flood-color=\"green\" result=\"f\"/>"
        + "<feComposite operator=\"in\" in=\"SourceAlpha\" in2=\"f\"/>"), "#000000", "last tree", 0.02);
    Expect.color(at(""), "#ffffff", "no primitive", 0.02);
});

suite.test("filter", "functions cover overflow, outline and shadows", (runner) => {
    const page = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
            + " background: red; outline: 10px solid black; box-shadow: 0 100px 0 blue;"
            + " filter: drop-shadow(150px 0 0 lime) }"
            + " b { display: block; position: absolute; left: 0; top: 200px; width: 20px; height: 20px;"
            + " background: black }"
    }).page();
    Expect.color(fixture.shown(page, 95, 150), "#000000", "outline", 0.02);
    Expect.color(fixture.shown(page, 150, 250), "#0000ff", "box shadow", 0.02);
    Expect.color(fixture.shown(page, 110, 310), "#000000", "overflowing descendant", 0.02);
    Expect.color(fixture.shown(page, 300, 150), "#00ff00", "shadow far outside the box", 0.02);
    Expect.color(fixture.shown(page, 260, 310), "#00ff00", "shadow of the overflow", 0.02);
});

suite.test("feDisplacementMap", "passes its input through when the map is tainted", (runner) => {
    const at = (map, x) => fixture.shown(primitives.render(runner,
        "<feFlood x=\"0\" y=\"0\" width=\"60\" height=\"100\" flood-color=\"red\" result=\"r\"/>"
        + "<feFlood x=\"0\" y=\"0\" width=\"100\" height=\"100\" style=\"flood-color: currentColor\" result=\"c\"/>"
        + "<feDisplacementMap x=\"0\" y=\"0\" width=\"100\" height=\"100\" in=\"r\" in2=\"" + map
        + "\" scale=\"40\"/>", "primitiveUnits=\"userSpaceOnUse\""), x, 150);
    for (const map of ["SourceGraphic", "SourceAlpha", "c"]) {
        Expect.color(at(map, 150), "#ff0000", "unmoved with " + map, 0.02);
        Expect.color(at(map, 170), "#ffffff", "unchanged with " + map, 0.02);
    }
});

suite.test("color-interpolation-filters", "chooses the space the filter computes in", (runner) => {
    const render = (space) => runner.render({
        xml: "<r><a/></r>",
        files: {
            "f.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"><filter id=\"f\" x=\"0\" y=\"0\" width=\"1\" height=\"1\" style=\"color-interpolation-filters: "
                + space + "\"><feColorMatrix type=\"matrix\" values=\"0.5 0 0 0 0  0 0.5 0 0 0  0 0 0.5 0 0  0 0 0 1 0\"/></filter></svg>"
        },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: white; filter: url(f.svg#f) }"
    }).page();
    Expect.color(fixture.shown(render("sRGB"), 150, 150), "#808080", "sRGB", 0.02);
    // Half of linear light is 0.735 in sRGB.
    Expect.color(fixture.shown(render("linearRGB"), 150, 150), "#bcbcbc", "linearRGB", 0.02);
    Expect.color(fixture.shown(render("auto"), 150, 150).map((value) => Math.min(value, 0.5)), "#808080", "auto may use either", 0.02);
});
