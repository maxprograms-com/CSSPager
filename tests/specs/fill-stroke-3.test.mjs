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
import { INK, Shape } from "../support/Shape.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class FillStroke extends Shape {
    rect(runner, style) {
        return this.svg(runner, "<rect x=\"20\" y=\"20\" width=\"160\" height=\"60\" style=\"" + style + "\"/>");
    }

    line(runner, style) {
        return this.svg(runner, "<path d=\"M20 50 L180 50\" style=\"fill: none; " + style + "\"/>");
    }

    alphas(page, color) {
        return page.records.filter((record) => (record.kind === "fill" || record.kind === "stroke") && page.matches(record.color, INK[color]))
            .map((record) => record.alpha);
    }

    broken(runner, css) {
        // The inline box is broken over two lines, which is what the break properties act on.
        return runner.render({
            xml: "<r><a>aaaa bbbb</a></r>", css: "r { margin: 100px; width: 48px } a { color: black; fill-origin: content-box; stroke-origin: content-box; "
                + css + " }"
        }).page();
    }

    pieces(page, part) {
        return page.lines().map((line) => [106, 142].map((x) => [14, 4].map((up) => {
            const stroked = page.of("glyph").find((glyph) => glyph[part] !== undefined && glyph[part].pattern !== undefined && x >= glyph.box.x0
                && x < glyph.box.x1 && Math.abs(glyph.y - line.y) < 1);
            const color = part === "stroke" && stroked !== undefined ? page.colorOf({ kind: "fill", color: stroked.stroke }, x, line.y - up)
                : this.ink(page, x, line.y - up);
            return color[0] > color[2] ? "red" : "blue";
        })));
    }

    checkBreaks(runner, part) {
        const sideways = part + "-image: linear-gradient(to right, red 50%, blue 50%); " + part + "-width: 2px; " + part + "-break: ";
        const down = part + "-image: linear-gradient(red 50%, blue 50%); " + part + "-width: 2px; " + part + "-break: ";
        const columns = (css) => this.pieces(this.broken(runner, css), part).map((line) => line.map((column) => column[0]));
        const rows = (css) => this.pieces(this.broken(runner, css), part).map((line) => line[0]);
        assert.deepEqual(columns(sideways + "clone"), [["red", "blue"], ["red", "blue"]], "clone paints each fragment on its own");
        assert.deepEqual(columns(sideways + "slice"), [["red", "red"], ["blue", "blue"]], "slice paints the unbroken box");
        assert.deepEqual(rows(down + "bounding-box"), [["red", "red"], ["blue", "blue"]], "bounding-box spans all fragments");
        assert.deepEqual(rows(down + "clone"), [["red", "blue"], ["red", "blue"]], "clone repeats down");
    }
}

const suite = new SpecSuite("fill-stroke-3");
const shape = new FillStroke();
const TILED = "fill-image: url(tile.png); ";
const WIDE = "fill: none; stroke-width: 20px; stroke-image: url(tile.png); ";

suite.test("fill-color", "colors SVG shapes and text, behind no image", (runner) => {
    shape.check(shape.rect(runner, "fill-color: red"), [[100, 50, "red"], [10, 10, "white"]], "shape");
    shape.check(shape.rect(runner, "fill-color: red; fill-color: nonsense"), [[100, 50, "red"]], "invalid value");
    shape.check(shape.rect(runner, TILED + "fill-repeat: no-repeat; fill-color: blue"), [[100, 50, "white"]], "not drawn under a valid image");
    Expect.color(shape.text(runner, "color: black; fill-color: red").find("M").glyphs[0].color.rgb, "#ff0000", "text");
    Expect.color(shape.text(runner, "color: blue").find("M").glyphs[0].color.rgb, "#0000ff", "initial currentcolor");
    const inherited = shape.text(runner, "color: black", "<b>M</b>", "r { fill-color: red }");
    Expect.color(inherited.find("M").glyphs[0].color.rgb, "#ff0000", "inherited");
});

suite.test("fill-image", "paints images and gradients in layers", (runner) => {
    const gradient = shape.rect(runner, "fill-image: linear-gradient(to right, red 50%, blue 50%); fill-origin: fill-box");
    shape.check(gradient, [[60, 50, "red"], [140, 50, "blue"], [10, 50, "white"]], "gradient");
    shape.check(shape.rect(runner, "fill-image: none; fill-color: red"), [[100, 50, "red"]], "none");
    const layers = shape.rect(runner, "fill-image: url(tile.png), linear-gradient(blue, blue); fill-repeat: no-repeat, repeat; fill-origin: fill-box");
    shape.check(layers, [[25, 25, "red"], [100, 50, "blue"]], "first layer on top");
    const text = shape.text(runner, "font-size: 40px; fill-image: linear-gradient(red, red); color: black");
    Expect.color(shape.ink(text, 112, text.find("M").y - 10), "#ff0000", "text");
});

suite.test("fill-color", "of an outermost SVG element is black whatever the document color is", (runner) => {
    const page = shape.svg(runner, "<rect x=\"20\" y=\"20\" width=\"40\" height=\"40\"/>",
        { files: {} });
    shape.check(page, [[40, 40, "black"]], "initial");
    const inline = runner.render({
        xml: "<r><a/></r>", css: "r { color: red } a { display: block; position: absolute; left: 100px; top: 100px; content: url(shape.svg) }",
        files: { "shape.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"100\"><rect width=\"100\" height=\"100\"/></svg>" }
    }).page();
    shape.check(inline, [[50, 50, "black"]], "html color does not reach the image");
});

suite.test("fill-image", "has as many layers as it lists, none included, and repeats shorter lists", (runner) => {
    const layers = shape.rect(runner, "fill-image: url(tile.png), none, url(tile.png); fill-origin: fill-box; fill-repeat: no-repeat;"
        + " fill-position: 0 0, 0 0, 40px 0");
    shape.check(layers, [[25, 25, "red"], [65, 25, "red"], [105, 25, "white"]], "three layers");
    const cycled = shape.rect(runner, "fill-image: url(tile.png), url(tile.png), url(tile.png); fill-origin: fill-box; fill-repeat: no-repeat;"
        + " fill-position: 0 0, 40px 0");
    shape.check(cycled, [[25, 25, "red"], [65, 25, "red"], [105, 25, "white"]], "the third layer takes the first position");
    const color = shape.rect(runner, "fill-image: url(missing.png); fill-color: blue");
    shape.check(color, [[100, 50, "blue"]], "an invalid image lets the color show");
    const lower = shape.rect(runner, "fill-image: url(tile.png), none; fill-repeat: no-repeat; fill-origin: fill-box; fill-color: blue");
    shape.check(lower, [[25, 25, "red"], [100, 50, "blue"]], "a final layer of none shows the color");
});

suite.test("fill-rule", "does not apply to text", (runner) => {
    const glyphs = (css) => shape.text(runner, css).find("M").glyphs[0];
    assert.equal(glyphs("fill-rule: evenodd").mode, glyphs("").mode);
});

suite.test("fill-origin", "chooses the positioning area", (runner) => {
    const at = (value) => shape.svg(runner, "<rect x=\"10\" y=\"10\" width=\"100\" height=\"60\" style=\"" + TILED + "stroke-width: 10px; fill-origin: "
        + value + "\"/>");
    shape.check(at("match-parent"), [[15, 15, "gray"], [27, 27, "red"]], "match-parent of an SVG root");
    for (const value of ["fill-box", "content-box", "padding-box"]) {
        shape.check(at(value), [[15, 15, "red"], [27, 27, "gray"]], value);
    }
    for (const value of ["stroke-box", "border-box"]) {
        shape.check(at(value), [[27, 27, "red"]], value);
    }
});

suite.test("fill-position", "places the images in the positioning area", (runner) => {
    const at = (value) => shape.rect(runner, TILED + "fill-repeat: no-repeat; fill-origin: fill-box; fill-position: " + value);
    shape.check(at("0% 0%"), [[25, 25, "red"], [35, 35, "gray"], [45, 25, "white"]], "initial");
    shape.check(at("10px 5px"), [[32, 27, "red"], [45, 27, "green"], [25, 25, "white"]], "lengths");
    shape.check(at("100% 100%"), [[165, 65, "red"], [175, 75, "gray"], [25, 25, "white"]], "percentages");
    shape.check(at("center"), [[95, 45, "red"], [25, 25, "white"]], "center");
    shape.check(at("10px 5px; fill-position: top top"), [[32, 27, "red"]], "invalid value");
});

suite.test("fill-size", "scales the images", (runner) => {
    const at = (value) => shape.rect(runner, TILED + "fill-repeat: no-repeat; fill-origin: fill-box; fill-size: " + value);
    shape.check(at("auto"), [[35, 25, "green"], [45, 25, "white"]], "auto");
    shape.check(at("40px"), [[35, 25, "red"], [45, 25, "green"], [65, 25, "white"]], "length");
    shape.check(at("50% 100%"), [[55, 35, "red"], [65, 35, "green"], [105, 35, "white"]], "percentages");
    shape.check(at("contain"), [[45, 30, "red"], [55, 30, "green"], [85, 30, "white"]], "contain");
    shape.check(at("cover"), [[95, 75, "red"], [105, 75, "green"]], "cover");
    shape.check(at("40px; fill-size: -1px"), [[35, 25, "red"]], "invalid value");
});

suite.test("fill-repeat", "tiles the images", (runner) => {
    const at = (value) => shape.rect(runner, TILED + "fill-origin: fill-box; fill-repeat: " + value);
    shape.check(at("repeat"), [[45, 25, "red"], [25, 45, "red"]], "repeat");
    shape.check(at("repeat-x"), [[45, 25, "red"], [25, 45, "white"]], "repeat-x");
    shape.check(at("repeat-y"), [[45, 25, "white"], [25, 45, "red"]], "repeat-y");
    shape.check(at("no-repeat"), [[45, 25, "white"], [25, 45, "white"]], "no-repeat");
    // 160px holds eight tiles exactly, so space and round leave no gap.
    shape.check(at("space"), [[45, 25, "red"], [25, 45, "red"]], "space");
    shape.check(at("round"), [[45, 25, "red"], [25, 45, "red"]], "round");
    shape.check(at("no-repeat; fill-repeat: tile"), [[45, 25, "white"]], "invalid value");
});

suite.test("fill", "sets every fill longhand with its own omitted values", (runner) => {
    shape.check(shape.rect(runner, "fill: red"), [[100, 50, "red"]], "color");
    shape.check(shape.rect(runner, "fill: none"), [[100, 50, "white"]], "none");
    shape.check(shape.rect(runner, "fill-color: red; fill: url(tile.png) no-repeat"), [[25, 25, "red"], [100, 50, "white"]], "omitted color is transparent");
    shape.check(shape.rect(runner, "fill: url(tile.png)"), [[25, 25, "red"]], "omitted origin is fill-box");
    shape.check(shape.rect(runner, "fill: url(tile.png) 100% 100% / 40px no-repeat"), [[145, 45, "red"], [175, 75, "gray"]], "position and size");
});

suite.test("fill-opacity", "sets the alpha of the fill", (runner) => {
    for (const [value, alpha] of [["0.5", 0.5], ["25%", 0.25], ["1", 1], ["3", 1]]) {
        const found = shape.alphas(shape.rect(runner, "fill: red; fill-opacity: " + value), "red");
        assert.ok(found.length > 0, value + " is painted");
        Expect.near(found[0], alpha, value, 0.005);
    }
    assert.ok(shape.alphas(shape.rect(runner, "fill: red; fill-opacity: -1"), "red").every((alpha) => alpha === 0), "clamped to zero");
    Expect.near(shape.text(runner, "color: red; fill-opacity: 0.5").find("M").glyphs[0].alpha, 0.5, "text", 0.005);
});

suite.test("fill-rule", "chooses the winding rule of SVG shapes", (runner) => {
    const at = (value) => shape.svg(runner, "<path d=\"M10 10H90V90H10Z M30 30H70V70H30Z\" style=\"fill: red; fill-rule: " + value + "\"/>");
    shape.check(at("nonzero"), [[20, 20, "red"], [50, 50, "red"]], "nonzero");
    shape.check(at("evenodd"), [[20, 20, "red"], [50, 50, "white"]], "evenodd");
    shape.check(at("evenodd; fill-rule: inside"), [[50, 50, "white"]], "invalid value");
});

suite.test("fill-rule", "of nonzero leaves a subpath of the opposite direction out", (runner) => {
    const page = shape.svg(runner, "<path d=\"M10 10H90V90H10Z M30 30V70H70V30Z\" style=\"fill: red\"/>");
    shape.check(page, [[20, 20, "red"], [50, 50, "white"]], "opposite directions");
});

suite.test(["fill-image", "fill-position", "fill-size", "fill-repeat", "fill-opacity", "fill-rule"], "are inherited",
        (runner) => {
    const at = (style) => shape.svg(runner, "<g style=\"" + style + "\"><rect x=\"20\" y=\"20\" width=\"160\""
        + " height=\"60\" style=\"fill-origin: fill-box\"/></g>");
    shape.check(at(TILED + "fill-repeat: no-repeat"), [[25, 25, "red"], [65, 25, "white"]], "image and repeat");
    shape.check(at(TILED + "fill-repeat: no-repeat; fill-position: 40px 0"), [[65, 25, "red"], [25, 25, "white"]],
        "position");
    shape.check(at(TILED + "fill-repeat: no-repeat; fill-size: 40px"), [[45, 25, "red"], [65, 25, "white"]], "size");
    const faded = shape.alphas(at("fill: red; fill-opacity: 0.5"), "red");
    assert.ok(faded.length > 0, "painted");
    Expect.near(faded[0], 0.5, "opacity", 0.005);
    const ring = shape.svg(runner, "<g style=\"fill-rule: evenodd\"><path d=\"M10 10H90V90H10Z M30 30H70V70H30Z\""
        + " style=\"fill: red\"/></g>");
    shape.check(ring, [[50, 50, "white"]], "rule");
});

suite.test("fill-image", "counts only paint servers as children", (runner) => {
    const gradient = (id, color) => "<linearGradient id=\"" + id + "\"><stop stop-color=\"" + color + "\"/></linearGradient>";
    const at = (value) => shape.svg(runner, "<rect x=\"20\" y=\"20\" width=\"160\" height=\"60\" style=\"fill-image: " + value
        + "\"><title>t</title>" + gradient("a", "#f00") + "<desc>d</desc>" + gradient("b", "#00f")
        + "<title>u</title></rect>");
    shape.check(at("child(1)"), [[100, 50, "red"]], "first");
    shape.check(at("child(2)"), [[100, 50, "blue"]], "second");
    shape.check(at("child"), [[100, 50, "blue"]], "last");
});

suite.test("fill-break", "chooses how a broken box is filled", (runner) => {
    shape.checkBreaks(runner, "fill");
});

suite.test("stroke-break", "chooses how a broken box is stroked", (runner) => {
    shape.checkBreaks(runner, "stroke");
});

suite.test("stroke-color", "colors strokes, the first layer on top", (runner) => {
    shape.check(shape.rect(runner, "fill: none; stroke-color: red; stroke-width: 10px"), [[100, 20, "red"], [100, 50, "white"]], "color");
    shape.check(shape.rect(runner, "fill: none; stroke-width: 10px"), [[100, 20, "white"]], "initial transparent");
    const layers = shape.rect(runner, "fill: none; stroke-color: red, blue; stroke-width: 4px, 16px");
    shape.check(layers, [[100, 20, "red"], [100, 25, "blue"], [100, 31, "white"]], "layers");
    assert.ok(shape.stroke(shape.text(runner, "stroke-color: red"), "red") !== undefined, "text is stroked");
    // The lists are aligned from the end, so the single image belongs to the bottom layer.
    const aligned = shape.rect(runner, "fill: none; stroke-color: red, blue; stroke-width: 4px, 16px; stroke-image: linear-gradient(lime, lime)");
    shape.check(aligned, [[100, 20, "red"], [100, 25, "green"]], "aligned from the end");
});

suite.test("stroke-width", "takes lengths and percentages of the viewport", (runner) => {
    const at = (value) => shape.line(runner, "stroke-color: red; stroke-width: " + value);
    shape.check(at("20px"), [[100, 41, "red"], [100, 59, "red"], [100, 61, "white"]], "length");
    // Ten percent of the geometric mean of 200 and 100 is 14.14px.
    shape.check(at("10%"), [[100, 56.5, "red"], [100, 58, "white"]], "percentage");
    shape.check(at("0"), [[100, 50, "white"]], "zero paints nothing");
    shape.check(at("20px; stroke-width: -1px"), [[100, 59, "red"]], "negative is invalid");
    shape.check(shape.line(runner, "stroke-color: red"), [[100, 50, "red"], [100, 52, "white"]], "initial 1px");
    Expect.near(shape.stroke(shape.text(runner, "stroke-color: red; stroke-width: 3px"), "red").width, 3, "text");
});

suite.test("stroke-align", "puts the stroke inside, outside or on the outline", (runner) => {
    const at = (value) => shape.rect(runner, "fill: none; stroke-color: red; stroke-width: 10px; stroke-align: " + value);
    shape.check(at("center"), [[100, 17, "red"], [100, 23, "red"]], "center");
    shape.check(at("inset"), [[100, 17, "white"], [100, 23, "red"], [100, 28, "red"], [100, 32, "white"]], "inset");
    shape.check(at("outset"), [[100, 23, "white"], [100, 17, "red"], [100, 12, "red"], [100, 8, "white"]], "outset");
    shape.check(at("inset; stroke-align: middle"), [[100, 28, "red"]], "invalid value");
});

suite.test("stroke-linecap", "shapes the ends of open subpaths", (runner) => {
    const at = (value) => shape.line(runner, "stroke-color: red; stroke-width: 20px; stroke-linecap: " + value);
    shape.check(at("butt"), [[15, 50, "white"], [185, 50, "white"]], "butt");
    shape.check(at("round"), [[15, 50, "red"], [12, 59, "white"], [188, 50, "red"]], "round");
    shape.check(at("square"), [[15, 50, "red"], [12, 59, "red"], [188, 50, "red"]], "square");
    shape.check(at("round; stroke-linecap: pointed"), [[15, 50, "red"]], "invalid value");
    const dot = (cap) => shape.svg(runner, "<path d=\"M100 50 h0\" style=\"stroke: red; stroke-width: 20px; stroke-linecap: " + cap + "\"/>");
    shape.check(dot("butt"), [[100, 50, "white"]], "zero length butt");
    shape.check(dot("round"), [[100, 45, "red"], [108, 58, "white"]], "zero length round");
    shape.check(dot("square"), [[108, 58, "red"]], "zero length square");
});

suite.test("stroke-linejoin", "shapes the corners", (runner) => {
    // The stroke of the rectangle has its outer corner at 10, 10.
    const at = (value) => shape.rect(runner, "fill: none; stroke-color: red; stroke-width: 20px; stroke-linejoin: " + value);
    shape.check(at("miter"), [[12, 12, "red"]], "miter");
    shape.check(at("round"), [[12, 12, "white"], [14, 14, "red"]], "round");
    shape.check(at("bevel"), [[12, 12, "white"], [14, 14, "white"], [17, 17, "red"]], "bevel");
    // A sharp corner whose miter is 6 times the width: beyond the limit, miter alone falls back to a bevel.
    const sharp = (value) => shape.svg(runner, "<path d=\"M30 30 L150 50 L30 70\" style=\"fill: none; stroke: red; stroke-width: 10px; stroke-linejoin: "
        + value + "\"/>");
    shape.check(sharp("miter"), [[158, 50, "white"]], "fallback");
    shape.check(sharp("miter bevel"), [[156, 50, "red"], [168, 50, "white"]], "clipped at the limit");
    shape.check(sharp("crop bevel"), [[158, 50, "white"]], "crop");
});

suite.test("stroke-linejoin", "completes an omitted part with crop or fallback and accepts arcs", (runner) => {
    const sharp = (value) => shape.svg(runner, "<path d=\"M30 30 L150 50 L30 70\" style=\"fill: none; stroke: red; stroke-width: 10px; stroke-miterlimit: 10;"
        + " stroke-linejoin: " + value + "\"/>");
    for (const value of ["bevel", "round", "crop round", "fallback; stroke-miterlimit: 4"]) {
        shape.check(sharp(value), [[162, 50, "white"]], value);
    }
    // Between straight segments the arcs of an arcs join are the straight edges of a miter.
    shape.check(sharp("arcs"), [[170, 50, "red"]], "arcs");
    shape.check(sharp("miter"), [[170, 50, "red"]], "miter within its limit");
    shape.check(sharp("miter; stroke-linejoin: miter arcs"), [[170, 50, "red"]], "two values of one part are invalid");
});

suite.test("stroke-linejoin", "of arcs follows the curvature of a curved segment where miter follows its tangent", (runner) => {
    // A line meets a circle of radius 40, so the outer edges are the line y 40 and a circle of radius 50 around 60, 50.
    const at = (join) => shape.svg(runner, "<path d=\"M20 50 L100 50 A40 40 0 0 1 60 90\" style=\"fill: none; stroke: red; stroke-width: 20px;"
        + " stroke-linejoin: " + join + "\"/>");
    shape.check(at("miter"), [[105, 42, "red"], [109.6, 40.6, "red"]], "miter");
    shape.check(at("arcs"), [[105, 42, "red"], [109.6, 40.6, "white"]], "arcs");
});

suite.test("stroke-dash-justify", "stretches nothing when the pattern is longer than the path", (runner) => {
    const page = shape.line(runner, "stroke-color: red; stroke-width: 10px; stroke-dasharray: 100px 200px; stroke-dash-justify: stretch");
    shape.check(page, [[100, 50, "red"], [140, 50, "white"]], "unchanged");
});

suite.test("stroke-dasharray", "starts anew on each subpath and takes a list per layer", (runner) => {
    const page = shape.svg(runner, "<path d=\"M20 30 h50 M20 70 h50\" style=\"fill: none; stroke: red; stroke-width: 10px; stroke-dasharray: 40px 40px\"/>");
    shape.check(page, [[30, 30, "red"], [65, 30, "white"], [30, 70, "red"], [65, 70, "white"]], "subpaths");
    const layers = shape.line(runner, "stroke-color: red, blue; stroke-width: 4px, 16px; stroke-dasharray: 20px 20px, none");
    shape.check(layers, [[30, 50, "red"], [50, 50, "blue"], [50, 44, "blue"]], "each layer has its own pattern");
});

suite.test("stroke-miterlimit", "limits the miter", (runner) => {
    const at = (value) => shape.svg(runner, "<path d=\"M30 30 L150 50 L30 70\" style=\"fill: none; stroke: red; stroke-width: 10px; stroke-miterlimit: "
        + value + "\"/>");
    shape.check(at("10"), [[170, 50, "red"]], "within the limit");
    shape.check(at("4"), [[170, 50, "white"]], "beyond the limit");
    shape.check(at("10; stroke-miterlimit: 0.5"), [[170, 50, "red"]], "below one is invalid");
});

suite.test("stroke-dasharray", "alternates dashes and gaps", (runner) => {
    const at = (value) => shape.line(runner, "stroke-color: red; stroke-width: 10px; stroke-dasharray: " + value);
    shape.check(at("20px 20px"), [[30, 50, "red"], [50, 50, "white"], [70, 50, "red"]], "pair");
    shape.check(at("30px"), [[35, 50, "red"], [65, 50, "white"], [95, 50, "red"]], "odd count repeats");
    shape.check(at("10px 20px 30px"), [[25, 50, "red"], [40, 50, "white"], [60, 50, "red"], [85, 50, "white"], [95, 50, "red"], [115, 50, "white"]],
        "three values");
    // Ten percent of the scaled viewport size is 14.14px.
    shape.check(at("10%"), [[30, 50, "red"], [42, 50, "white"], [52, 50, "red"]], "percentage");
    for (const value of ["none", "0 0", "-5px 10px"]) {
        shape.check(at(value), [[30, 50, "red"], [50, 50, "red"]], value);
    }
});

suite.test("stroke-dashoffset", "starts into the pattern", (runner) => {
    const at = (value) => shape.line(runner, "stroke-color: red; stroke-width: 10px; stroke-dasharray: 20px 20px; stroke-dashoffset: " + value);
    for (const value of ["20px", "-20px", "60px"]) {
        shape.check(at(value), [[30, 50, "white"], [50, 50, "red"]], value);
    }
    shape.check(at("0"), [[30, 50, "red"], [50, 50, "white"]], "initial");
});

suite.test("stroke-dash-corner", "paints a dash at every vertex", (runner) => {
    const open = shape.line(runner, "stroke-color: red; stroke-width: 10px; stroke-dasharray: 0 1000px; stroke-dash-corner: 30px");
    shape.check(open, [[22, 50, "red"], [48, 50, "red"], [55, 50, "white"], [145, 50, "white"], [152, 50, "red"], [178, 50, "red"]], "open path");
    const closed = shape.rect(runner, "fill: none; stroke: red; stroke-width: 10px; stroke-dasharray: 0 1000px; stroke-dash-corner: 30px");
    shape.check(closed, [[30, 20, "red"], [20, 30, "red"], [100, 20, "white"], [170, 80, "red"]], "closed path centres the dashes");
    const none = shape.line(runner, "stroke-color: red; stroke-width: 10px; stroke-dasharray: 0 1000px; stroke-dash-corner: none");
    shape.check(none, [[22, 50, "white"], [178, 50, "white"]], "none");
});

suite.test("stroke-dash-justify", "fits the pattern a whole number of times", (runner) => {
    // A 160px path holds 3.2 patterns of 30px and 20px; samples are distances from its start.
    const at = (value) => shape.line(runner, "stroke-color: red; stroke-width: 10px; stroke-dasharray: 30px 20px; stroke-dash-justify: " + value);
    const sample = (page, offset) => (page.colorAt(120 + offset, 150)[1] < 0.5);
    const painted = (value) => {
        const page = at(value);
        return [26, 31, 51, 70].map((offset) => sample(page, offset));
    };
    assert.deepEqual(painted("none"), [true, false, true, true], "none");
    // Three patterns, both parts scaled by 16/15.
    assert.deepEqual(painted("stretch dashes gaps"), [true, true, false, true], "stretch");
    // Four patterns of 24px and 16px.
    assert.deepEqual(painted("compress dashes gaps"), [false, false, true, false], "compress");
    assert.deepEqual(painted("stretch dashes"), [true, true, false, true], "stretch dashes only");
    assert.deepEqual(painted("stretch gaps"), [true, false, false, true], "stretch gaps only");
});

suite.test("stroke-dash-justify", "takes the smaller adjustment when neither stretch nor compress is given",
        (runner) => {
    const at = (value) => shape.line(runner, "stroke-color: red; stroke-width: 10px; stroke-dasharray: 30px 20px;"
        + " stroke-dash-justify: " + value);
    // 3.2 patterns: stretching to 3 changes less than compressing to 4.
    shape.check(at("dashes gaps"), [[46, 50, "red"], [51, 50, "red"], [71, 50, "white"], [90, 50, "red"]], "stretch");
});

suite.test("stroke-dash-justify", "compresses a pattern longer than the path, to zero where it has to", (runner) => {
    const at = (value) => shape.line(runner, "stroke-color: red; stroke-width: 10px; stroke-dasharray: 100px 200px;"
        + " stroke-dash-justify: " + value);
    shape.check(at("compress dashes gaps"), [[45, 50, "red"], [100, 50, "white"]], "both");
    shape.check(at("compress gaps"), [[115, 50, "red"], [150, 50, "white"]], "gaps only");
    shape.check(at("compress dashes"), [[25, 50, "white"], [100, 50, "white"], [175, 50, "white"]],
        "dashes cannot shrink enough");
});

suite.test("stroke-dash-corner", "repeats the pattern between the corner dashes of each segment", (runner) => {
    const page = shape.line(runner, "stroke-color: red; stroke-width: 10px; stroke-dasharray: 30px 20px;"
        + " stroke-dash-corner: 30px");
    shape.check(page, [[35, 50, "red"], [65, 50, "red"], [90, 50, "white"], [115, 50, "red"], [140, 50, "white"],
        [165, 50, "red"]], "segment");
});

suite.test("stroke-align", "of inset ignores the line join", (runner) => {
    const at = (join) => shape.rect(runner, "fill: none; stroke: red; stroke-width: 10px; stroke-align: inset;"
        + " stroke-linejoin: " + join);
    for (const join of ["miter", "round", "bevel"]) {
        shape.check(at(join), [[21, 21, "red"], [19, 19, "white"]], join);
    }
});

suite.test(["stroke-width", "stroke-align", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit",
    "stroke-dasharray", "stroke-dashoffset", "stroke-dash-corner", "stroke-dash-justify", "stroke-color",
    "stroke-opacity"], "are inherited", (runner) => {
    const at = (inherited, data = "M20 50 L180 50") => shape.svg(runner, "<g style=\"stroke: red; stroke-width: 20px; "
        + inherited + "\"><path d=\"" + data + "\" style=\"fill: none\"/></g>");
    shape.check(shape.svg(runner, "<g style=\"stroke-color: red; stroke-width: 20px\">"
        + "<path d=\"M20 50 L180 50\"/></g>"), [[100, 42, "red"]], "color and width");
    shape.check(at("stroke-linecap: square"), [[12, 50, "red"]], "linecap");
    shape.check(at("stroke-dasharray: 20px 20px"), [[50, 50, "white"]], "dasharray");
    shape.check(at("stroke-dasharray: 20px 20px; stroke-dashoffset: 20px"), [[30, 50, "white"]], "dashoffset");
    shape.check(at("stroke-dasharray: 0 1000px; stroke-dash-corner: 30px"), [[30, 50, "red"]], "dash corner");
    shape.check(at("stroke-dasharray: 30px 20px; stroke-dash-justify: stretch"), [[71, 50, "white"]], "dash justify");
    const sharp = "M30 30 L150 50 L30 70";
    shape.check(at("stroke-linejoin: bevel; stroke-miterlimit: 10", sharp), [[170, 50, "white"]], "linejoin");
    shape.check(at("stroke-miterlimit: 10", sharp), [[170, 50, "red"]], "miterlimit");
    shape.check(at("stroke-align: inset", "M20 20H180V80H20Z"), [[100, 15, "white"], [100, 28, "red"]], "align");
    const faded = shape.alphas(at("stroke-opacity: 0.5"), "red");
    assert.ok(faded.length > 0, "painted");
    Expect.near(faded[0], 0.5, "opacity", 0.005);
});

suite.test("stroke-image", "paints the stroke with images instead of colors", (runner) => {
    const gradient = shape.rect(runner, "fill: none; stroke-width: 20px; stroke-color: green; stroke-image: linear-gradient(to right, red 50%, blue 50%)");
    shape.check(gradient, [[60, 20, "red"], [140, 20, "blue"], [100, 50, "white"]], "image wins over color");
    shape.check(shape.rect(runner, "fill: none; stroke-width: 20px; stroke-color: green; stroke-image: none"), [[60, 20, "green"]], "none");
});

suite.test("stroke-origin", "chooses the positioning area of stroke images", (runner) => {
    const at = (value) => shape.rect(runner, WIDE + "stroke-origin: " + value);
    for (const value of ["stroke-box", "border-box"]) {
        shape.check(at(value), [[12, 12, "red"]], value);
    }
    for (const value of ["fill-box", "content-box", "padding-box", "match-parent"]) {
        shape.check(at(value), [[12, 12, "gray"]], value);
    }
});

suite.test("stroke-position", "places the stroke images", (runner) => {
    const at = (value) => shape.rect(runner, WIDE + "stroke-repeat: no-repeat; stroke-origin: fill-box; stroke-position: " + value);
    shape.check(at("4px 4px"), [[27, 27, "red"], [27, 15, "white"]], "lengths");
    shape.check(at("100% 0"), [[165, 25, "red"], [25, 25, "white"]], "percentages");
});

suite.test("stroke-size", "scales the stroke images", (runner) => {
    const at = (value) => shape.rect(runner, WIDE + "stroke-origin: fill-box; stroke-size: " + value);
    shape.check(at("auto"), [[35, 25, "green"], [45, 25, "red"]], "auto");
    shape.check(at("40px"), [[35, 25, "red"], [45, 25, "green"]], "length");
});

suite.test("stroke-repeat", "tiles the stroke images", (runner) => {
    const at = (value) => shape.rect(runner, WIDE + "stroke-origin: fill-box; stroke-repeat: " + value);
    shape.check(at("repeat"), [[65, 25, "red"]], "repeat");
    shape.check(at("no-repeat"), [[25, 25, "red"], [65, 25, "white"]], "no-repeat");
    shape.check(at("repeat-x"), [[65, 25, "red"], [25, 65, "white"]], "repeat-x");
});

suite.test("stroke", "sets every stroke paint longhand", (runner) => {
    shape.check(shape.rect(runner, "fill: none; stroke: red; stroke-width: 20px"), [[100, 20, "red"]], "color");
    shape.check(shape.rect(runner, "fill: none; stroke-width: 20px; stroke-color: red; stroke: url(tile.png) no-repeat"),
        [[12, 12, "red"], [100, 20, "white"]], "omitted color transparent and origin stroke-box");
    shape.check(shape.rect(runner, "fill: none; stroke-width: 20px; stroke: red; stroke: none"), [[100, 20, "white"]], "none");
    shape.check(shape.rect(runner, "fill: none; stroke-width: 20px; stroke: url(tile.png) 0 0 / 40px"), [[15, 15, "red"], [35, 15, "green"]], "size");
});

suite.test("fill", "draws a color after an image only when the image fails, and a color in its own layer always", (runner) => {
    shape.check(shape.rect(runner, "fill: url(tile.png) no-repeat blue"), [[25, 25, "red"], [100, 50, "white"]], "same layer");
    shape.check(shape.rect(runner, "fill: url(missing.png) blue"), [[100, 50, "blue"]], "failed image");
    shape.check(shape.rect(runner, "fill: none blue"), [[100, 50, "blue"]], "none");
    shape.check(shape.rect(runner, "fill: url(tile.png) no-repeat, blue"), [[25, 25, "red"], [100, 50, "blue"]], "layer of its own");
});

suite.test("fill-repeat", "takes one keyword for each axis", (runner) => {
    const at = (value) => shape.rect(runner, TILED + "fill-origin: fill-box; fill-repeat: " + value);
    shape.check(at("repeat no-repeat"), [[45, 25, "red"], [25, 45, "white"]], "across only");
    shape.check(at("no-repeat repeat"), [[45, 25, "white"], [25, 45, "red"]], "down only");
    shape.check(at("space round"), [[45, 25, "red"], [25, 45, "red"]], "space and round");
});

suite.test("stroke-color", "front-fills the shorter list with transparent and lets none make a layer", (runner) => {
    const page = shape.rect(runner, "fill: none; stroke-color: red; stroke-image: linear-gradient(lime, lime), none; stroke-width: 4px, 16px");
    shape.check(page, [[100, 20, "green"], [100, 25, "red"]], "image on top, color below");
    const zero = shape.rect(runner, "fill: none; stroke-color: red, blue; stroke-width: 0, 16px");
    shape.check(zero, [[100, 20, "blue"], [100, 25, "blue"]], "a layer of zero width paints nothing");
});

suite.test("stroke", "is drawn on top of the fill", (runner) => {
    shape.check(shape.rect(runner, "fill: blue; stroke: red; stroke-width: 20px"), [[100, 27, "red"], [100, 50, "blue"]], "SVG shape");
});

suite.test("stroke-linecap", "strokes zero length subpaths of every form and never a lone moveto", (runner) => {
    const at = (data, cap) => shape.svg(runner, "<path d=\"" + data + "\" style=\"stroke: red; stroke-width: 20px; stroke-linecap: " + cap + "\"/>");
    for (const data of ["M100 50 L100 50", "M100 50 z", "M100 50 c0 0 0 0 0 0"]) {
        shape.check(at(data, "round"), [[100, 45, "red"]], data);
        shape.check(at(data, "butt"), [[100, 45, "white"]], data + " butt");
    }
    for (const cap of ["round", "square"]) {
        shape.check(at("M100 50", cap), [[100, 45, "white"]], "lone moveto " + cap);
    }
});

suite.test("stroke-dashoffset", "of a negative value counts back from the end of the pattern, and a pattern of zeros stays solid", (runner) => {
    const at = (value) => shape.line(runner, "stroke-color: red; stroke-width: 10px; stroke-dasharray: 30px 10px; stroke-dashoffset: " + value);
    // An offset of -10px is one of 30px, so the line starts with the gap.
    shape.check(at("-10px"), [[25, 50, "white"], [35, 50, "red"], [55, 50, "red"], [65, 50, "white"]], "negative");
    shape.check(at("-50px"), [[25, 50, "white"], [35, 50, "red"]], "more than the pattern");
    shape.check(shape.line(runner, "stroke-color: red; stroke-width: 10px; stroke-dasharray: 0 0; stroke-dashoffset: 7px"),
        [[25, 50, "red"], [100, 50, "red"]], "solid");
});

suite.test(["fill-image", "stroke-image"], "take child paint servers of the element by position", (runner) => {
    const gradient = (id, color) => "<linearGradient id=\"" + id + "\"><stop stop-color=\"" + color + "\"/></linearGradient>";
    const at = (style, children = gradient("a", "#f00") + gradient("b", "#00f")) =>
        shape.svg(runner, "<rect x=\"20\" y=\"20\" width=\"160\" height=\"60\" style=\"" + style + "\">" + children + "</rect>");
    shape.check(at("fill-image: child"), [[100, 50, "blue"]], "the last one");
    shape.check(at("fill-image: child(1)"), [[100, 50, "red"]], "the first one");
    shape.check(at("fill-image: child(3); fill-color: blue"), [[100, 50, "blue"]], "no such child");
    shape.check(at("fill-image: child; fill-color: red", ""), [[100, 50, "red"]], "no child at all");
    shape.check(at("fill-image: child(1); fill-image: child(0)"), [[100, 50, "red"]], "below one is invalid");
    shape.check(at("fill: none; stroke-width: 20px; stroke-image: child(1)"), [[100, 20, "red"], [100, 50, "white"]], "stroke");
});

suite.test("stroke-opacity", "takes percentages and clamps below zero", (runner) => {
    const alphas = (value) => shape.alphas(shape.rect(runner, "fill: none; stroke: red; stroke-width: 10px; stroke-opacity: " + value), "red");
    assert.ok(alphas("100%").every((alpha) => alpha === 1), "100%");
    assert.ok(alphas("0%").every((alpha) => alpha === 0), "0%");
    assert.ok(alphas("-2").every((alpha) => alpha === 0), "below zero");
});

suite.test("stroke-opacity", "sets the alpha of the stroke", (runner) => {
    for (const [value, alpha] of [["0.5", 0.5], ["25%", 0.25], ["7", 1]]) {
        const found = shape.alphas(shape.rect(runner, "fill: none; stroke: red; stroke-width: 10px; stroke-opacity: " + value), "red");
        assert.ok(found.length > 0, value + " is painted");
        Expect.near(found[0], alpha, value, 0.005);
    }
});
