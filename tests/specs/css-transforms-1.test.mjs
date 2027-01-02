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

class Transformed {
    box(runner, css, child = "") {
        return runner.render({
            xml: "<r><a/></r>",
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 40px; background: red; " + css + " } " + child
        }).page().box("#ff0000");
    }
}

const suite = new SpecSuite("css-transforms-1");
const fixture = new Transformed();
const image = (runner, body, extra = "") => runner.render({
    xml: "<r><a/></r>",
    css: "a { display: block; position: absolute; left: 100px; top: 100px; content: url(shape.svg) } " + extra,
    files: { "shape.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"100\">" + body + "</svg>" }
}).page().box("#ff0000");

suite.test("transform", "multiplies nested transforms like one list", (runner) => {
    const nested = (xml, css) => runner.render({
        xml: "<r>" + xml + "</r>",
        css: "a, b, c { display: block; width: 100px; height: 100px } a { position: absolute; left: 100px; top: 100px } " + css
    }).page().box("#ff0000");
    // Spec examples: translate, scale and rotate in one list or on nested elements.
    for (const [first, second, third] of [
        ["translate(80px, 80px)", "scale(1.5, 1.5)", "rotate(45deg)"],
        ["translate(-10px, -20px)", "scale(2)", "rotate(45deg)"]
    ]) {
        const single = nested("<a/>", "a { background: red; transform: " + first + " " + second + " " + third + " }");
        const stacked = nested("<a><b><c/></b></a>",
            "a { transform: " + first + " } b { transform: " + second + " } c { background: red; transform: " + third + " }");
        Expect.box(stacked, single, first);
    }
    Expect.box(nested("<a/>", "a { background: red; transform-origin: 50px 50px; transform: rotate(45deg) }"),
        { x: 79.29, y: 79.29, width: 141.42, height: 141.42 }, "rotation about the origin");
});

suite.test("transform", "follows each function's grammar", (runner) => {
    const at = (value) => fixture.box(runner, "transform: " + value);
    Expect.box(at("translate(10px)"), { x: 110, y: 100 }, "ty defaults to 0");
    Expect.box(at("translate(10%, 50%)"), { x: 110, y: 120 }, "percentages per axis");
    Expect.box(at("translate(calc(5px + 5px), 0)"), { x: 110, y: 100 }, "calc");
    Expect.box(at("TRANSLATEX(10px)"), { x: 110, y: 100 }, "names are case-insensitive");
    Expect.box(at("scaleY(2)"), { x: 100, y: 80, width: 100, height: 80 }, "scaleY");
    Expect.box(at("skewY(45deg)"), { x: 100, y: 50, width: 100, height: 140 }, "skewY");
    Expect.box(at("rotate(0) skew(0) skewX(0) skewY(0)"), { x: 100, y: 100, width: 100, height: 40 }, "unitless zero angles");
    Expect.box(at("skew(30deg, 30deg)"), { width: 123.09, height: 97.74 }, "skew with two angles");
    Expect.box(at("skewX(30deg) skewY(30deg)"), { width: 156.43, height: 97.74 }, "which is not skewX then skewY");
    for (const value of ["translate(10px 20px)", "translate()", "rotate(90)", "scale(2 3)", "matrix(1, 0, 0, 1, 7)",
        "translateX(10px, 10px)", "translate(10px) none", "translate(10px), scale(2)"]) {
        Expect.box(at(value), { x: 100, y: 100, width: 100, height: 40 }, value);
    }
});

suite.test("transform", "does not display an element whose matrix cannot be inverted", (runner) => {
    for (const value of ["scale(0)", "scaleX(0)", "skew(45deg, 45deg)", "matrix(1, 1, 1, 1, 0, 0)"]) {
        const page = runner.render({
            xml: "<r><a>Hidden</a></r>", css: "a { display: block; width: 100px; background: red; transform: " + value + " }"
        }).page();
        assert.equal(page.fills("#ff0000").length, 0, value + " hides the box");
        assert.equal(page.glyphs().length, 0, value + " hides the text");
    }
});

suite.test("transform", "applies to boxes but not to table columns", (runner) => {
    const atomic = runner.render({
        xml: "<r><p><b/></p></r>",
        css: "p { display: block } b { display: inline-block; width: 40px; height: 20px; background: red; transform: translate(100px) }"
    }).page();
    Expect.near(atomic.box("#ff0000").x, 100, "inline-block");
    const column = runner.render({
        xml: "<r><t><c/><w><d/></w></t></r>",
        css: "t { display: table; border-spacing: 0 } c { display: table-column; background: red; transform: translate(100px) }"
            + " w { display: table-row } d { display: table-cell; width: 40px; height: 20px }"
    }).page();
    Expect.near(column.box("#ff0000").x, 0, "table column");
});

suite.test("transform", "paints a transformed box as a positioned one and holds positioned descendants in its padding box", (runner) => {
    const stacked = runner.render({
        xml: "<r><a/><b/></r>",
        css: "a, b { display: block; height: 40px; width: 100px; background: red } a { transform: translate(0, 20px) } b { background: blue }"
    }).page();
    Expect.color(stacked.colorAt(50, 50), "#ff0000", "above the following block");
    for (const position of ["absolute", "fixed"]) {
        const held = runner.render({
            xml: "<r><p><a/></p></r>",
            css: "p { display: block; margin: 50px 0 0 50px; width: 100px; height: 100px; padding: 10px; border: 5px solid blue;"
                + " transform: translateX(5px) } a { position: " + position
                + "; right: 0; bottom: 0; width: 10%; height: 10%; background: red }"
        }).page();
        Expect.box(held.box("#ff0000"), { x: 168, y: 163, width: 12, height: 12 }, position);
    }
});

suite.test("transform", "turns fixed backgrounds into scrolling ones", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "a { display: block; margin-left: 100px; width: 100px; height: 40px; transform: translate(0);"
            + " background-image: linear-gradient(to right, red 50%, blue 50%); background-attachment: fixed }"
    }).page();
    Expect.color(page.colorAt(175, 20), "#0000ff", "positioned against the element");
});

suite.test("transform", "takes the SVG attribute as a presentation attribute with its own syntax", (runner) => {
    const rect = "width=\"10\" height=\"10\" fill=\"red\"";
    Expect.box(image(runner, "<rect " + rect + " transform=\"translate(20 30)\"/>"), { x: 120, y: 130 }, "space separated");
    Expect.box(image(runner, "<style>.c { transform: translate(10px, 10px) }</style><g class=\"c\" transform=\"translate(20 20)\"><rect "
        + rect + "/></g>"), { x: 110, y: 110 }, "the style sheet overrides the attribute");
    Expect.box(image(runner, "<rect width=\"10\" height=\"20\" fill=\"red\" transform=\"rotate(90, 10, 10)\"/>"),
        { x: 100, y: 100, width: 20, height: 10 }, "rotate about a point");
    Expect.box(image(runner, "<rect " + rect + " transform=\"translateX(20)\"/>"), { x: 100, y: 100 }, "no translateX in the attribute");
});

suite.test("transform", "applies 2D transform functions in order", (runner) => {
    const at = (value) => fixture.box(runner, "transform: " + value);
    Expect.box(at("none"), { x: 100, y: 100, width: 100, height: 40 }, "none");
    Expect.box(at("translate(10px, 20px)"), { x: 110, y: 120, width: 100, height: 40 }, "translate");
    Expect.box(at("translateX(50%)"), { x: 150, y: 100 }, "percentage of the border box");
    Expect.box(at("translateY(50%)"), { x: 100, y: 120 }, "translateY");
    Expect.box(at("scale(2)"), { x: 50, y: 80, width: 200, height: 80 }, "scale about the centre");
    Expect.box(at("scale(2, 0.5)"), { x: 50, y: 110, width: 200, height: 20 }, "two factors");
    Expect.box(at("scaleX(-1)"), { x: 100, y: 100, width: 100, height: 40 }, "mirror");
    Expect.box(at("rotate(90deg)"), { x: 130, y: 70, width: 40, height: 100 }, "rotate");
    Expect.box(at("rotate(0.25turn)"), { x: 130, y: 70, width: 40, height: 100 }, "turn");
    Expect.box(at("skewX(45deg)"), { x: 80, y: 100, width: 140, height: 40 }, "skewX");
    Expect.box(at("skew(0, 45deg)"), { x: 100, y: 50, width: 100, height: 140 }, "skewY");
    Expect.box(at("matrix(1, 0, 0, 1, 7, 8)"), { x: 107, y: 108 }, "matrix");
    Expect.box(at("translate(100px) scale(2)"), { x: 150, y: 80, width: 200 }, "translate then scale");
    Expect.box(at("scale(2) translate(100px)"), { x: 250, y: 80, width: 200 }, "scale then translate");
    Expect.box(at("translate(10px); transform: rotate(10)"), { x: 110, y: 100 }, "invalid value");
});

suite.test("transform", "does not change the layout of other boxes", (runner) => {
    const page = runner.render({
        xml: "<r><a/><b/></r>", css: "a, b { display: block; height: 40px; width: 100px; background: blue } a { transform: translate(0, 100px) }"
            + " b { background: red }"
    }).page();
    Expect.box(page.box("#ff0000"), { y: 40 }, "sibling");
});

suite.test("transform", "skips inline boxes and contains absolute and fixed descendants", (runner) => {
    const page = runner.render({ xml: "<r><p><m>ab</m></p></r>", css: "p { display: block } m { transform: translate(100px) }" }).page();
    Expect.near(page.find("ab").x, 0, "an inline box is not transformable");
    for (const position of ["absolute", "fixed"]) {
        const held = runner.render({
            xml: "<r><p><a/></p></r>",
            css: "p { display: block; margin: 50px 0 0 50px; width: 100px; height: 100px; transform: translate(0) } a { position: "
                + position + "; left: 0; top: 0; width: 10px; height: 10px; background: red }"
        }).page();
        Expect.box(held.box("#ff0000"), { x: 50, y: 50 }, position);
    }
});

suite.test("transform-origin", "sets the fixed point", (runner) => {
    const at = (value) => fixture.box(runner, "transform: scale(2); transform-origin: " + value);
    Expect.box(at("50% 50%"), { x: 50, y: 80 }, "initial");
    Expect.box(at("left top"), { x: 100, y: 100, width: 200, height: 80 }, "keywords");
    Expect.box(at("0 0"), { x: 100, y: 100 }, "lengths");
    Expect.box(at("right bottom"), { x: 0, y: 60 }, "bottom right");
    Expect.box(at("10px 20px"), { x: 90, y: 80 }, "offsets");
    Expect.box(at("top"), { x: 50, y: 100 }, "one keyword");
    Expect.box(at("0 0; transform-origin: up"), { x: 100, y: 100 }, "invalid value");
});

suite.test("transform-origin", "follows the one, two and three value grammar", (runner) => {
    const at = (value) => fixture.box(runner, "transform: scale(2); transform-origin: " + value);
    Expect.box(at("0"), { x: 100, y: 80 }, "one length is horizontal");
    Expect.box(at("left"), { x: 100, y: 80 }, "left");
    Expect.box(at("bottom"), { x: 50, y: 60 }, "bottom");
    Expect.box(at("100% 100%"), { x: 0, y: 60 }, "percentages");
    Expect.box(at("top left"), { x: 100, y: 100 }, "keywords in either order");
    Expect.box(at("center top"), { x: 50, y: 100 }, "center top");
    Expect.box(at("top center"), { x: 50, y: 100 }, "top center");
    Expect.box(at("10px top"), { x: 90, y: 100 }, "length then keyword");
    Expect.box(at("0 0 10px"), { x: 100, y: 100 }, "a Z length");
    for (const value of ["top 10px", "10px left", "0 0 50%", "left right"]) {
        Expect.box(at(value), { x: 50, y: 80 }, value);
    }
});

suite.test("transform-origin", "is 0 0 for SVG elements without a CSS box", (runner) => {
    const rect = "<rect x=\"20\" y=\"20\" width=\"10\" height=\"10\" fill=\"red\" style=\"transform: scale(2)\"/>";
    Expect.box(image(runner, rect), { x: 140, y: 140, width: 20, height: 20 }, "scaled about the viewport origin");
});

suite.test("transform-box", "uses the table wrapper box of a table", (runner) => {
    const page = runner.render({
        xml: "<r><t><c/><w><d/></w></t></r>",
        css: "t { display: table; border-spacing: 0; transform: translateY(100%) } c { display: table-caption; height: 20px }"
            + " w { display: table-row } d { display: table-cell; width: 100px; height: 40px; background: red }"
    }).page();
    Expect.near(page.box("#ff0000").y, 80, "the percentage includes the caption");
});

suite.test("transform-box", "chooses the box of SVG elements", (runner) => {
    const rect = (style) => "<rect x=\"20\" y=\"20\" width=\"10\" height=\"10\" fill=\"red\" stroke=\"blue\" stroke-width=\"10\" style=\""
        + style + "\"/>";
    Expect.near(image(runner, rect("transform-box: fill-box; transform: translateX(100%)")).x, 130, "fill-box");
    Expect.near(image(runner, rect("transform-box: content-box; transform: translateX(100%)")).x, 130, "content-box is fill-box");
    Expect.near(image(runner, rect("transform-box: stroke-box; transform: translateX(100%)")).x, 140, "stroke-box");
    Expect.near(image(runner, rect("transform-box: border-box; transform: translateX(100%)")).x, 140, "border-box is stroke-box");
    Expect.box(image(runner, "<rect x=\"20\" y=\"20\" width=\"10\" height=\"10\" fill=\"red\""
        + " style=\"transform-origin: center; transform: scale(0.5)\"/>"), { x: 135, y: 135, width: 5, height: 5 }, "view-box is initial");
    Expect.box(image(runner, "<rect x=\"20\" y=\"20\" width=\"10\" height=\"10\" fill=\"red\""
        + " style=\"transform-box: fill-box; transform-origin: center; transform: scale(2)\"/>"),
        { x: 115, y: 115, width: 20, height: 20 }, "the fill box offsets the origin");
});

suite.test("transform-box", "chooses the reference box", (runner) => {
    const at = (value) => fixture.box(runner, "border: 10px solid blue; padding: 10px; transform: scale(2); transform-origin: 0 0; transform-box: " + value);
    // The background covers the 140px by 80px border box.
    for (const value of ["border-box", "view-box", "stroke-box"]) {
        Expect.box(at(value), { x: 100, y: 100, width: 280, height: 160 }, value);
    }
    for (const value of ["content-box", "fill-box"]) {
        Expect.box(at(value), { x: 80, y: 80, width: 280, height: 160 }, value);
    }
});

const drawn = (runner, attributes, body) => runner.render({
    xml: "<r><a/></r>",
    css: "a { display: block; position: absolute; left: 100px; top: 100px; content: url(shape.svg) }",
    files: { "shape.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"100\" " + attributes + ">" + body + "</svg>" }
}).page();

suite.test("transform", "leaves a box unchanged for every identity function and accepts every angle unit", (runner) => {
    for (const value of ["translate(0)", "translateX(0)", "translateY(0)", "scale(1)", "scaleX(1)", "scaleY(1)", "rotate(0)",
        "skew(0, 0)", "skewX(0)", "skewY(0)", "matrix(1, 0, 0, 1, 0, 0)"]) {
        Expect.box(fixture.box(runner, "transform: " + value), { x: 100, y: 100, width: 100, height: 40 }, value);
    }
    for (const value of ["rotate(100grad)", "rotate(1.57079633rad)"]) {
        Expect.box(fixture.box(runner, "transform: " + value), { x: 130, y: 70, width: 40, height: 100 }, value);
    }
});

suite.test("transform", "applies to the root and to replaced inline boxes but not to column groups", (runner) => {
    const root = runner.render({
        xml: "<r><a/></r>", css: "r { transform: translate(50px) } a { display: block; width: 20px; height: 20px; background: red }"
    }).page();
    Expect.near(root.box("#ff0000").x, 50, "root");
    const replaced = runner.render({
        xml: "<r><p><a/></p></r>", css: "p { display: block } a { content: url(shape.svg); transform: translate(100px) }",
        files: { "shape.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"20\"><rect width=\"20\" height=\"20\" fill=\"red\"/></svg>" }
    }).page();
    Expect.near(replaced.box("#ff0000").x, 100, "replaced inline");
    const group = runner.render({
        xml: "<r><t><g/><w><d/></w></t></r>",
        css: "t { display: table; border-spacing: 0 } g { display: table-column-group; background: red; transform: translate(100px) }"
            + " w { display: table-row } d { display: table-cell; width: 40px; height: 20px }"
    }).page();
    Expect.near(group.box("#ff0000").x, 0, "column group");
});

suite.test("transform", "establishes a stacking context painted like a positioned box of level zero", (runner) => {
    const own = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; width: 100px; height: 40px; background: blue; transform: translate(0) }"
            + " b { display: block; position: absolute; z-index: -1; left: 0; top: 0; width: 20px; height: 20px; background: red }"
    }).page();
    Expect.color(own.colorAt(10, 10), "#ff0000", "a negative level stays above the context's background");
    const later = runner.render({
        xml: "<r><b/><a/></r>",
        css: "a { display: block; width: 100px; height: 40px; background: blue; transform: translate(0) }"
            + " b { display: block; position: absolute; left: 0; top: 0; width: 100px; height: 40px; background: red }"
    }).page();
    Expect.color(later.colorAt(50, 20), "#0000ff", "tree order within level zero");
});

suite.test("transform", "does not apply to the descendants of SVG text content and hides singular SVG elements", (runner) => {
    const text = (attribute) => drawn(runner, "", "<text x=\"0\" y=\"50\" font-size=\"20\">a<tspan " + attribute + ">b</tspan></text>").find("b").x;
    Expect.near(text("transform=\"translate(30 0)\""), text(""), "tspan");
    const hidden = drawn(runner, "", "<rect width=\"10\" height=\"10\" fill=\"red\" transform=\"scale(0)\"/>");
    assert.equal(hidden.fills("#ff0000").length, 0, "not displayed");
});

suite.test("transform", "parses the whole SVG attribute grammar", (runner) => {
    const at = (value) => image(runner, "<rect width=\"10\" height=\"10\" fill=\"red\" transform=\"" + value + "\"/>");
    Expect.box(at("translate (20, 30)"), { x: 120, y: 130 }, "space before the parenthesis and a comma");
    Expect.box(at("translate(20&#9;30)&#10;scale(2)"), { x: 120, y: 130, width: 20, height: 20 }, "tabs and line feeds");
    Expect.box(at("translate(10),translate(10)"), { x: 120, y: 100 }, "comma between functions");
    Expect.box(at("matrix(1 0 0 1 7 8)"), { x: 107, y: 108 }, "matrix");
    Expect.box(at("skewX(45)"), { x: 100, width: 20 }, "skewX in degrees");
    Expect.box(at("skewY(45)"), { y: 100, height: 20 }, "skewY in degrees");
    Expect.box(at("translate(20-5)"), { x: 120, y: 95 }, "numbers need no separator before a sign");
    Expect.box(at("translate(1e1 .5e1)"), { x: 110, y: 105 }, "number tokens with exponents");
    for (const value of ["translate(20px)", "translate(10)translate(10)", "scaleX(2)", "skew(45)", "rotate(90deg)", "translate(20, 30,)",
        "rotate(90 10)", "scale(2,)", "skewX(45 0)"]) {
        Expect.box(at(value), { x: 100, y: 100, width: 10, height: 10 }, value);
    }
});

suite.test("transform", "accumulates the matrices of nested SVG elements", (runner) => {
    const nested = image(runner, "<g transform=\"translate(-10, 20)\"><g transform=\"scale(2)\"><rect x=\"20\" width=\"10\" height=\"10\" fill=\"red\""
        + " transform=\"rotate(45)\"/></g></g>");
    const single = image(runner, "<rect x=\"20\" width=\"10\" height=\"10\" fill=\"red\" transform=\"translate(-10, 20) scale(2) rotate(45)\"/>");
    Expect.box(nested, single, "one list");
});

suite.test("transform-origin", "is also an SVG presentation attribute", (runner) => {
    const rect = "<rect x=\"20\" y=\"20\" width=\"10\" height=\"10\" fill=\"red\" transform=\"scale(2)\" transform-origin=\"25 25\"/>";
    Expect.box(image(runner, rect), { x: 115, y: 115, width: 20, height: 20 }, "attribute");
});

suite.test("transform-box", "places the view box reference at the origin of the viewBox coordinates", (runner) => {
    const page = drawn(runner, "viewBox=\"-50 -50 100 100\"",
        "<rect width=\"10\" height=\"10\" fill=\"red\" style=\"transform-origin: center; transform: scale(0.5)\"/>");
    Expect.box(page.box("#ff0000"), { x: 175, y: 175, width: 5, height: 5 }, "the center is 50 50 in user units");
});

suite.test("transform", "adds a transformation to gradient, pattern and clip path coordinates", (runner) => {
    const gradient = (attribute) => drawn(runner, "", "<linearGradient id=\"g\" " + attribute + "><stop offset=\"0.5\" stop-color=\"red\"/>"
        + "<stop offset=\"0.5\" stop-color=\"blue\"/></linearGradient><rect width=\"100\" height=\"100\" fill=\"url(#g)\"/>");
    Expect.color(gradient("").colorAt(160, 150), "#0000ff", "untransformed");
    Expect.color(gradient("gradientTransform=\"translate(0.25 0)\"").colorAt(160, 150), "#ff0000", "gradientTransform");
    Expect.color(gradient("style=\"transform: translate(0.25px)\"").colorAt(160, 150), "#ff0000", "transform property");
    const pattern = drawn(runner, "", "<pattern id=\"p\" width=\"100\" height=\"100\" patternUnits=\"userSpaceOnUse\" patternTransform=\"translate(50 0)\">"
        + "<rect width=\"50\" height=\"100\" fill=\"red\"/></pattern><rect width=\"100\" height=\"100\" fill=\"url(#p)\"/>");
    Expect.color(pattern.colorAt(175, 150), "#ff0000", "patternTransform moves the tile");
    Expect.color(pattern.colorAt(125, 150), "#ffffff", "away from the start");
    const turned = drawn(runner, "", "<pattern id=\"p\" width=\"100\" height=\"100\" patternUnits=\"userSpaceOnUse\""
        + " style=\"transform: rotate(180deg); transform-origin: 50% 50%\"><rect width=\"50\" height=\"100\" fill=\"red\"/></pattern>"
        + "<rect width=\"100\" height=\"100\" fill=\"url(#p)\"/>");
    Expect.color(turned.colorAt(175, 150), "#ff0000", "rotated about the middle of the pattern");
    Expect.color(turned.colorAt(125, 150), "#ffffff", "the painted half moved away");
    const clipped = drawn(runner, "", "<clipPath id=\"c\" transform=\"translate(50 0)\"><rect width=\"100\" height=\"100\"/></clipPath>"
        + "<rect width=\"100\" height=\"100\" fill=\"red\" clip-path=\"url(#c)\"/>");
    Expect.color(clipped.colorAt(125, 150), "#ffffff", "outside the moved path");
    Expect.color(clipped.colorAt(175, 150), "#ff0000", "inside it");
});
