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
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("css-round-display-1");

suite.test("shape-inside", "wraps text inside the shape", (runner) => {
    const lines = (value) => runner.render({
        xml: "<r><a>" + "ab ".repeat(60).trim() + "</a></r>",
        css: "a { display: block; width: 200px; height: 200px; shape-inside: " + value + " }"
    }).page().lines();
    Expect.near(lines("auto")[0].x, 0, "auto");
    const circle = lines("circle(50%)");
    assert.ok(circle[0].x >= 40, "the first line starts inside the circle, at " + circle[0].x);
    assert.ok(circle[0].end <= 160.5, "and ends inside it");
    for (const line of circle.slice(0, 10)) {
        const offset = Math.max(Math.abs(line.y - 16 - 100), Math.abs(line.y + 4 - 100));
        const half = Math.sqrt(Math.max(0, 10000 - Math.min(offset, 100) * Math.min(offset, 100)));
        assert.ok(line.x >= 100 - half - 6 && line.end <= 100 + half + 6, "line at " + line.y + " within the circle");
    }
});

suite.test("shape-inside", "accepts every basic shape and applies to blocks only", (runner) => {
    const first = (css) => runner.render({ xml: "<r><a><n>abc</n></a></r>", css: "a { display: block; width: 200px; height: 100px } " + css })
        .page().find("abc").x;
    Expect.near(first("a { shape-inside: inset(0 0 0 50px) }"), 50, "inset");
    Expect.near(first("a { shape-inside: polygon(30px 0, 100% 0, 100% 100%, 30px 100%) }"), 30, "polygon");
    Expect.near(first("n { shape-inside: inset(0 0 0 50px) }"), 0, "not an inline box");
});

suite.test("shape-inside", "display follows the border-boundary of the display, which paper does not have", (runner) => {
    const page = runner.render({
        xml: "<r><a>abc</a></r>", css: "a { display: block; width: 200px; shape-inside: display }"
    }).page();
    Expect.near(page.find("abc").x, 0, "rectangular page");
});

suite.test("shape-inside", "takes a reference box, rect functions, outside-shape and an image", (runner) => {
    const first = (css, files) => runner.render({
        xml: "<r><a>abc</a></r>", css: "a { display: block; width: 200px; height: 100px } " + css, files: files
    }).page().find("abc").x;
    Expect.near(first("a { border: 10px solid; shape-inside: inset(0 0 0 50px) border-box }"), 50, "border-box reference");
    Expect.near(first("a { shape-inside: xywh(30px 0 100% 100%) }"), 30, "xywh()");
    Expect.near(first("a { shape-inside: rect(0 100% 100% 40px) }"), 40, "rect()");
    Expect.near(first("a { shape-outside: inset(0 0 0 60px); shape-inside: outside-shape }"), 60, "outside-shape");
    const half = new PngWriter().image(200, 100, (x) => [0, 0, 0, x < 100 ? 0 : 255], { alpha: true });
    Expect.near(first("a { shape-inside: url(half.png) }", { "half.png": half }), 100, "the opaque part of an image");
});

suite.test("shape-inside", "takes ellipse(), a shape box alone and the two components in either order", (runner) => {
    const first = (css) => runner.render({
        xml: "<r><a>abc</a></r>", css: "a { display: block; width: 200px; height: 200px } " + css
    }).page().find("abc").x;
    assert.ok(first("a { shape-inside: ellipse(50% 50%) }") >= 40, "ellipse()");
    assert.ok(first("a { border-radius: 50%; shape-inside: border-box }") >= 40, "a box keyword follows border-radius");
    Expect.near(first("a { padding: 0 20px; shape-inside: content-box }"), 20, "content-box alone");
    Expect.near(first("a { border: 10px solid; shape-inside: border-box inset(0 0 0 50px) }"), 50, "box before shape");
    Expect.near(first("a { shape-inside: inset(0 0 0 50px); shape-inside: circle(50%) display }"), 50,
        "display does not combine with a shape");
    Expect.near(first("a { shape-inside: inset(0 0 0 50px); shape-inside: none }"), 50, "none is not a value");
});

suite.test("shape-inside", "places floats along the edges of the shape", (runner) => {
    const page = runner.render({
        xml: "<r><a><m/><n/>abc</a></r>",
        css: "a { display: block; width: 200px; height: 100px; shape-inside: inset(0 50px) }"
            + " m { float: left; width: 20px; height: 20px; background: red }"
            + " n { float: right; width: 20px; height: 20px; background: blue }"
    }).page();
    Expect.box(page.box("#ff0000"), { x: 50, y: 0 }, "left float");
    Expect.box(page.box("#0000ff"), { x: 130, y: 0 }, "right float");
    Expect.near(page.find("abc").x, 70, "text between the floats");
});

suite.test("shape-inside", "also wraps the content of descendant blocks", (runner) => {
    const page = runner.render({
        xml: "<r><a><n>abc</n></a></r>",
        css: "a { display: block; width: 200px; height: 100px; shape-inside: inset(0 0 0 50px) } n { display: block }"
    }).page();
    Expect.near(page.find("abc").x, 50, "descendant block");
});

suite.test("shape-inside", "display keeps the content of an element that overflows the page inside the page", (runner) => {
    const lines = (value) => runner.render({
        xml: "<r><a>abc def</a></r>",
        css: "a { position: absolute; left: 340px; top: 0; width: 200px; height: 100px; shape-inside: " + value + " }"
    }).page().lines();
    assert.equal(lines("auto").length, 1, "auto runs past the edge");
    const inside = lines("display");
    assert.equal(inside.length, 2, "wrapped within the 60px left on the page");
    for (const line of inside) {
        assert.ok(line.end <= 400.5, "inside the display, ends at " + line.end);
    }
});

suite.test("shape", "combines with media types and not", (runner) => {
    const red = (query) => runner.render({
        xml: "<r><a>abc</a></r>", css: "a { display: block } @media " + query + " { a { color: red } }"
    }).page().glyphs("#ff0000").length;
    assert.equal(red("print and (shape: rect)"), 3, "print");
    assert.equal(red("all and (shape: rect)"), 3, "all");
    assert.equal(red("screen and (shape: rect)"), 0, "screen does not match a PDF");
    assert.equal(red("not all and (shape: round)"), 3, "negated round");
    assert.equal(red("(shape: rect), (shape: round)"), 3, "list");
});

suite.test("border-boundary", "parent and display draw borders inward where the element passes the edge", (runner) => {
    const inParent = (value) => runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p { display: block; width: 100px; height: 100px } a { display: block; width: 200px; height: 50px; border: 10px solid red;"
            + " border-boundary: " + value + " }"
    }).page();
    Expect.color(inParent("none").colorAt(95, 30), "#ffffff", "none");
    Expect.color(inParent("parent").colorAt(95, 30), "#ff0000", "at the parent's right edge");
    const onPage = (value) => runner.render({
        xml: "<r><a/></r>",
        css: "a { position: absolute; left: 350px; top: 0; width: 100px; height: 100px; border: 10px solid red; border-boundary: "
            + value + " }"
    }).page();
    Expect.color(onPage("none").colorAt(395, 50), "#ffffff", "none");
    Expect.color(onPage("display").colorAt(395, 50), "#ff0000", "at the page's right edge");
});

suite.test("border-boundary", "does not move the content the drawn border covers", (runner) => {
    const x = (value) => runner.render({
        xml: "<r><a>abc</a></r>",
        css: "a { position: absolute; left: 350px; top: 0; width: 100px; border: 10px solid red; border-boundary: " + value + " }"
    }).page().find("abc").x;
    Expect.near(x("display"), x("none"), "same layout");
});

suite.test("border-boundary", "applies to generated boxes", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "a { display: block; width: 100px; height: 100px } a::before { content: ''; display: block; width: 200px; height: 50px;"
            + " border: 10px solid red; border-boundary: parent }"
    }).page();
    Expect.color(page.colorAt(95, 30), "#ff0000", "::before");
});

suite.test("shape", "is rect on a PDF page", (runner) => {
    const red = (query) => runner.render({
        xml: "<r><a>abc</a></r>", css: "a { display: block } @media " + query + " { a { color: red } }"
    }).page().glyphs("#ff0000").length;
    assert.equal(red("(shape: rect)"), 3, "rect");
    assert.equal(red("(shape: round)"), 0, "round");
    assert.equal(red("(shape)"), 3, "boolean context");
    assert.equal(red("(shape: oval)"), 0, "unknown value");
});

suite.test("viewport-fit", "leaves a rectangular page as it is", (runner) => {
    for (const value of ["auto", "contain", "cover"]) {
        const page = runner.render({
            xml: "<r><a>abc</a></r>", css: "@viewport { viewport-fit: " + value + " } a { display: block }"
        }).page();
        Expect.near(page.find("abc").x, 0, value);
        Expect.near(page.width, 400, value);
    }
});

suite.test("border-boundary", "does not confine borders on a rectangular page", (runner) => {
    for (const value of ["none", "parent", "display"]) {
        const page = runner.render({
            xml: "<r><p><a/></p></r>",
            css: "p { display: block; width: 200px; height: 200px } a { display: block; width: 100px; height: 100px; border: 10px solid red;"
                + " border-boundary: " + value + " }"
        }).page();
        Expect.color(page.colorAt(5, 5), "#ff0000", value + " corner");
        Expect.color(page.colorAt(115, 60), "#ff0000", value + " right border");
    }
});

suite.test("border-boundary", "parent clips borders to the parent's border curve", (runner) => {
    const page = runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p { display: block; width: 100px; height: 100px; border-radius: 50% } a { display: block; width: 80px; height: 80px; border: 10px solid red;"
            + " border-boundary: parent }"
    }).page();
    Expect.color(page.colorAt(3, 3), "#ffffff", "outside the circle");
    Expect.color(page.colorAt(50, 5), "#ff0000", "border along the circle");
    Expect.color(page.colorAt(18, 18), "#ff0000", "drawn inward from the parent's curve, away from the square border");
});

suite.test("border-boundary", "is inherited", (runner) => {
    const page = runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p { display: block; width: 100px; height: 100px; border-radius: 50%; border-boundary: parent }"
            + " a { display: block; width: 80px; height: 80px; border: 10px solid red }"
    }).page();
    Expect.color(page.colorAt(18, 18), "#ff0000", "inherited from the parent");
});
