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

const CM = 96 / 2.54;
const RED = "#ff0000";
const BLUE = "#0000ff";
const BLOCK = "svg, img { display: block }";
const NS = "xmlns=\"http://www.w3.org/2000/svg\"";

class Drawing {
    inline(body, attributes = "width=\"200\" height=\"100\"") {
        return "<r><svg " + NS + " " + attributes + ">" + body + "</svg></r>";
    }

    file(body, attributes = "width=\"20\" height=\"20\"") {
        return "<svg " + NS + " " + attributes + ">" + body + "</svg>";
    }

    rect(x, y, width, height, extra = "fill=\"#ff0000\"") {
        return "<rect x=\"" + x + "\" y=\"" + y + "\" width=\"" + width + "\" height=\"" + height + "\" " + extra + "/>";
    }

    page(runner, body, css = "", attributes = undefined, files = undefined) {
        return runner.render({ xml: this.inline(body, attributes), css: BLOCK + " " + css, files }).page();
    }

    only(page, color, expected, message) {
        const boxes = page.boxes(color);
        assert.equal(boxes.length, 1, message + ": shapes painted in " + color);
        Expect.box(boxes[0], expected, message);
    }

    none(page, color, message) {
        assert.equal(page.fills(color).length, 0, message + ": nothing painted in " + color);
    }
}

const suite = new SpecSuite("svg2-struct");
const drawing = new Drawing();

suite.test("svg element", "is drawn when it is in the SVG namespace inside another vocabulary", (runner) => {
    const xml = "<r xmlns:svg=\"http://www.w3.org/2000/svg\"><svg:svg width=\"4cm\" height=\"8cm\">"
        + "<svg:ellipse cx=\"2cm\" cy=\"4cm\" rx=\"2cm\" ry=\"1cm\"/></svg:svg></r>";
    const page = runner.render({ xml, css: BLOCK }).page();
    Expect.box(page.box("#000000"), { x: 0, y: 3 * CM, width: 4 * CM, height: 2 * CM }, "ellipse of the embedded fragment");
});

suite.test("SVG namespace", "gives an element of another namespace named svg or rect no graphics", (runner) => {
    const xml = "<r><svg xmlns=\"urn:other\" width=\"200\" height=\"100\">" + drawing.rect(0, 0, 50, 50) + "</svg></r>";
    drawing.none(runner.render({ xml, css: BLOCK }).page(), RED, "svg of another namespace");
});

suite.test("stand-alone SVG document", "draws the four rectangles and the outline of the example", (runner) => {
    const file = drawing.file("<desc>Four separate rectangles</desc>"
        + "<rect x=\"0.5cm\" y=\"0.5cm\" width=\"2cm\" height=\"1cm\"/>"
        + "<rect x=\"0.5cm\" y=\"2cm\" width=\"1cm\" height=\"1.5cm\"/>"
        + "<rect x=\"3cm\" y=\"0.5cm\" width=\"1.5cm\" height=\"2cm\"/>"
        + "<rect x=\"3.5cm\" y=\"3cm\" width=\"1cm\" height=\"0.5cm\"/>"
        + "<rect x=\".01cm\" y=\".01cm\" width=\"4.98cm\" height=\"3.98cm\" fill=\"none\" stroke=\"blue\" stroke-width=\".02cm\"/>",
        "width=\"5cm\" height=\"4cm\" version=\"1.1\"");
    const page = runner.render({ xml: "<r><img src=\"four.svg\"/></r>", css: BLOCK + " img { content: attr(src url) }",
        files: { "four.svg": file } }).page();
    const boxes = page.boxes("#000000");
    assert.equal(boxes.length, 4);
    Expect.box(boxes[0], { x: 0.5 * CM, y: 0.5 * CM, width: 2 * CM, height: CM }, "first rectangle");
    Expect.box(boxes[1], { x: 0.5 * CM, y: 2 * CM, width: CM, height: 1.5 * CM }, "second rectangle");
    Expect.box(boxes[2], { x: 3 * CM, y: 0.5 * CM, width: 1.5 * CM, height: 2 * CM }, "third rectangle");
    Expect.box(boxes[3], { x: 3.5 * CM, y: 3 * CM, width: CM, height: 0.5 * CM }, "fourth rectangle");
    const outline = page.strokes(BLUE);
    assert.equal(outline.length, 1);
    Expect.near(outline[0].lineWidth, 0.02 * CM, "outline width", 0.02);
});

suite.test(["svg x", "svg y"], "have no effect on an outermost svg element", (runner) => {
    const page = drawing.page(runner, drawing.rect(0, 0, 100, 50), "", "x=\"50\" y=\"50\" width=\"100\" height=\"50\"");
    drawing.only(page, RED, { x: 0, y: 0, width: 100, height: 50 }, "outermost svg");
});

suite.test(["nested svg", "x", "y", "width", "height"], "place an embedded svg element and size its viewport", (runner) => {
    const page = drawing.page(runner, "<svg x=\"50\" y=\"20\" width=\"40\" height=\"30\">" + drawing.rect(0, 0, 100, 100) + "</svg>");
    drawing.only(page, RED, { x: 50, y: 20, width: 40, height: 30 }, "embedded svg");
});

suite.test(["width: auto", "height: auto"], "are 100% on an embedded svg element", (runner) => {
    const page = drawing.page(runner, "<svg>" + drawing.rect(0, 0, "100%", "100%") + "</svg>");
    drawing.only(page, RED, { x: 0, y: 0, width: 200, height: 100 }, "svg without a size");
});

suite.test("g element", "groups the rectangles of the example and hands them its fill", (runner) => {
    const body = "<desc>Two groups, each of two rectangles</desc>"
        + "<g id=\"group1\" fill=\"red\"><rect x=\"1cm\" y=\"1cm\" width=\"1cm\" height=\"1cm\"/>"
        + "<rect x=\"3cm\" y=\"1cm\" width=\"1cm\" height=\"1cm\"/></g>"
        + "<g id=\"group2\" fill=\"blue\"><rect x=\"1cm\" y=\"3cm\" width=\"1cm\" height=\"1cm\"/>"
        + "<rect x=\"3cm\" y=\"3cm\" width=\"1cm\" height=\"1cm\"/></g>";
    const page = drawing.page(runner, body, "", "width=\"5cm\" height=\"5cm\"");
    const red = page.boxes(RED);
    const blue = page.boxes(BLUE);
    assert.equal(red.length, 2);
    assert.equal(blue.length, 2);
    Expect.box(red[0], { x: CM, y: CM, width: CM, height: CM }, "first red");
    Expect.box(red[1], { x: 3 * CM, y: CM, width: CM, height: CM }, "second red");
    Expect.box(blue[0], { x: CM, y: 3 * CM, width: CM, height: CM }, "first blue");
    Expect.box(blue[1], { x: 3 * CM, y: 3 * CM, width: CM, height: CM }, "second blue");
});

suite.test("g element", "can be nested to any depth", (runner) => {
    const body = "<g fill=\"#ff0000\">" + "<g>".repeat(30) + "<rect width=\"10\" height=\"10\"/>" + "</g>".repeat(30) + "</g>";
    drawing.only(drawing.page(runner, body), RED, { x: 0, y: 0, width: 10, height: 10 }, "rectangle thirty groups deep");
});

suite.test("defs element", "is never rendered, whatever the style sheets and attributes say", (runner) => {
    const body = "<defs display=\"inline\" style=\"display: block\">" + drawing.rect(0, 0, 50, 50) + "</defs>"
        + drawing.rect(60, 0, 10, 10, "fill=\"#0000ff\"");
    const page = drawing.page(runner, body, "defs { display: block !important }");
    drawing.none(page, RED, "content of defs");
    drawing.only(page, BLUE, { x: 60, y: 0, width: 10, height: 10 }, "sibling of defs");
});

suite.test(["defs element", "referenced elements"], "keeps its descendants referenceable, as the gradient of the example", (runner) => {
    const body = "<defs style=\"display: none\"><linearGradient id=\"MyGradient\">"
        + "<stop offset=\"0\" stop-color=\"#ff0000\"/><stop offset=\"1\" stop-color=\"#ff0000\"/></linearGradient></defs>"
        + "<rect width=\"40\" height=\"40\" style=\"fill:url(#MyGradient)\"/>";
    Expect.color(drawing.page(runner, body).colorAt(20, 20), RED, "rectangle filled with the gradient");
});

suite.test("symbol element", "is never rendered directly", (runner) => {
    const body = "<symbol style=\"display: inline\">" + drawing.rect(0, 0, 50, 50) + "</symbol>"
        + drawing.rect(60, 0, 10, 10, "fill=\"#0000ff\"");
    const page = drawing.page(runner, body, "symbol { display: block !important }");
    drawing.none(page, RED, "symbol");
    drawing.only(page, BLUE, { x: 60, y: 0, width: 10, height: 10 }, "sibling of the symbol");
});

suite.test("symbol instance", "is rendered when a use element references the symbol, whatever its display", (runner) => {
    const body = "<symbol id=\"s\" width=\"10\" height=\"10\">" + drawing.rect(0, 0, 10, 10) + "</symbol><use href=\"#s\"/>";
    const page = drawing.page(runner, body, "symbol { display: none !important }");
    drawing.only(page, RED, { x: 0, y: 0, width: 10, height: 10 }, "instance of the symbol");
});

suite.test("symbol instance", "is not rendered for a symbol that is cloned without being referenced", (runner) => {
    const body = "<defs><g id=\"g\"><symbol>" + drawing.rect(0, 0, 10, 10) + "</symbol></g></defs><use href=\"#g\"/>";
    drawing.none(drawing.page(runner, body), RED, "symbol inside the cloned group");
});

suite.test(["symbol width", "symbol height"], "size the viewport of an instance and clip its content", (runner) => {
    const body = "<symbol id=\"s\" width=\"20\" height=\"10\">" + drawing.rect(0, 0, 100, 100) + "</symbol><use href=\"#s\" x=\"5\" y=\"5\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 5, y: 5, width: 20, height: 10 }, "symbol size");
});

suite.test(["use width", "use height"], "override the size of a referenced symbol", (runner) => {
    const body = "<symbol id=\"s\" width=\"20\" height=\"10\">" + drawing.rect(0, 0, 100, 100) + "</symbol>"
        + "<use href=\"#s\" x=\"5\" y=\"5\" width=\"40\" height=\"30\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 5, y: 5, width: 40, height: 30 }, "size of the use element");
});

suite.test(["symbol width: auto", "symbol height: auto"], "are 100%", (runner) => {
    const body = "<symbol id=\"s\">" + drawing.rect(0, 0, "100%", "100%") + "</symbol><use href=\"#s\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 0, y: 0, width: 200, height: 100 }, "symbol without a size");
});

suite.test("symbol overflow", "can be set to visible to stop the clipping", (runner) => {
    const body = "<symbol id=\"s\" width=\"20\" height=\"20\" style=\"overflow: visible\">" + drawing.rect(0, 0, 100, 50) + "</symbol>"
        + "<use href=\"#s\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 0, y: 0, width: 100, height: 50 }, "visible overflow");
});

suite.test(["refX", "refY"], "put the reference point of a symbol at its x and y position", (runner) => {
    const cases = [
        ["", { x: 50, y: 40 }],
        ["refX=\"10\" refY=\"10\"", { x: 40, y: 30 }],
        ["refX=\"0\" refY=\"0\"", { x: 50, y: 40 }],
        ["refX=\"10\"", { x: 40, y: 40 }],
        ["refY=\"10\"", { x: 50, y: 30 }],
        ["refX=\"left\" refY=\"top\"", { x: 50, y: 40 }],
        ["refX=\"center\" refY=\"center\"", { x: 40, y: 30 }],
        ["refX=\"right\" refY=\"bottom\"", { x: 30, y: 20 }]
    ];
    for (const [attributes, corner] of cases) {
        const body = "<symbol id=\"s\" width=\"20\" height=\"20\" " + attributes + ">" + drawing.rect(0, 0, 20, 20) + "</symbol>"
            + "<use href=\"#s\" x=\"50\" y=\"40\"/>";
        drawing.only(drawing.page(runner, body), RED, { x: corner.x, y: corner.y, width: 20, height: 20 }, "symbol " + attributes);
    }
});

suite.test(["refX", "refY", "viewBox"], "are in the coordinates of the symbol contents", (runner) => {
    const body = "<symbol id=\"s\" width=\"20\" height=\"20\" viewBox=\"0 0 10 10\" refX=\"5\" refY=\"5\">" + drawing.rect(0, 0, 10, 10)
        + "</symbol><use href=\"#s\" x=\"50\" y=\"40\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 40, y: 30, width: 20, height: 20 }, "reference point after viewBox");
});

suite.test("use element", "draws a copy that inherits from the use element", (runner) => {
    const body = "<defs><rect id=\"a\" width=\"10\" height=\"10\"/><rect id=\"b\" width=\"10\" height=\"10\" fill=\"#0000ff\"/></defs>"
        + "<use href=\"#a\" fill=\"#ff0000\"/><use href=\"#b\" x=\"20\" fill=\"#ff0000\"/>";
    const page = drawing.page(runner, body);
    drawing.only(page, RED, { x: 0, y: 0, width: 10, height: 10 }, "copy without its own fill");
    drawing.only(page, BLUE, { x: 20, y: 0, width: 10, height: 10 }, "copy with its own fill");
});

suite.test("href", "without a fragment references the root element of another document", (runner) => {
    const files = { "icon.svg": drawing.file(drawing.rect(0, 0, 20, 20)) };
    const page = drawing.page(runner, "<use href=\"icon.svg\" x=\"30\" y=\"10\"/>", "", undefined, files);
    drawing.only(page, RED, { x: 30, y: 10, width: 20, height: 20 }, "whole document");
});

suite.test("href", "with a fragment references an element of another document", (runner) => {
    const files = { "icons.svg": drawing.file("<rect id=\"a\" width=\"5\" height=\"5\"/><rect id=\"b\" width=\"8\" height=\"6\"/>") };
    const page = drawing.page(runner, "<use href=\"icons.svg#b\" fill=\"#ff0000\"/>", "rect { fill: #0000ff }", undefined, files);
    drawing.only(page, RED, { x: 0, y: 0, width: 8, height: 6 }, "element of the file, which the outer rules do not reach");
    drawing.none(page, BLUE, "outer style rule");
});

suite.test(["use element", "external style sheets"], "applies the style sheets of the referenced document", (runner) => {
    const files = { "icons.svg": drawing.file("<style>rect { fill: #ff0000 }</style><rect id=\"a\" width=\"8\" height=\"6\"/>") };
    const page = drawing.page(runner, "<use href=\"icons.svg#a\"/>", "", undefined, files);
    drawing.only(page, RED, { x: 0, y: 0, width: 8, height: 6 }, "style of the referenced document");
});

suite.test(["xlink:href", "href"], "uses xlink:href only when href is absent", (runner) => {
    const body = "<defs xmlns:xlink=\"http://www.w3.org/1999/xlink\"><rect id=\"a\" width=\"10\" height=\"10\" fill=\"#ff0000\"/>"
        + "<rect id=\"b\" width=\"10\" height=\"10\" fill=\"#0000ff\"/></defs>"
        + "<use xmlns:xlink=\"http://www.w3.org/1999/xlink\" xlink:href=\"#a\"/>"
        + "<use xmlns:xlink=\"http://www.w3.org/1999/xlink\" x=\"20\" href=\"#a\" xlink:href=\"#b\"/>";
    const page = drawing.page(runner, body);
    assert.equal(page.boxes(RED).length, 2);
    drawing.none(page, BLUE, "xlink:href beside href");
});

suite.test("use element", "is not rendered when its URL reference is unresolved", (runner) => {
    const page = drawing.page(runner, "<use href=\"#nothing\"/>" + drawing.rect(0, 0, 10, 10, "fill=\"#0000ff\""));
    drawing.only(page, BLUE, { x: 0, y: 0, width: 10, height: 10 }, "rest of the drawing");
});

suite.test("use element", "is in error when it references an element that is not SVG", (runner) => {
    const xml = "<r><p id=\"p\">Hidden</p>" + drawing.file("<use href=\"#p\"/>") + "</r>";
    const page = runner.render({ xml, css: BLOCK + " p { display: none }" }).page();
    assert.equal(page.glyphs().length, 0);
});

suite.test("use element", "does not load a data URL", (runner) => {
    const data = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Crect id='a' width='10' height='10' "
        + "fill='%23ff0000'/%3E%3C/svg%3E#a";
    const page = drawing.page(runner, "<use href=\"" + data + "\"/>" + drawing.rect(20, 0, 10, 10, "fill=\"#0000ff\""));
    drawing.none(page, RED, "data URL");
});

suite.test("circular reference", "to an ancestor is not rendered", (runner) => {
    const body = "<g id=\"g\">" + drawing.rect(0, 0, 10, 10) + "<use href=\"#g\" x=\"50\"/></g>";
    drawing.only(drawing.page(runner, body), RED, { x: 0, y: 0, width: 10, height: 10 }, "group that uses itself");
});

suite.test("circular reference", "through another element is not followed", (runner) => {
    const body = "<defs><g id=\"a\">" + drawing.rect(0, 0, 10, 10) + "<use href=\"#b\"/></g><g id=\"b\"><use href=\"#a\"/></g></defs>"
        + "<use href=\"#a\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 0, y: 0, width: 10, height: 10 }, "mutual references");
});

suite.test("use element", "clones recursively when the referenced content holds another use element", (runner) => {
    const body = "<defs><rect id=\"r\" width=\"10\" height=\"10\" fill=\"#ff0000\"/><g id=\"one\"><use href=\"#r\" x=\"10\"/></g></defs>"
        + "<use href=\"#one\" x=\"20\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 30, y: 0, width: 10, height: 10 }, "two levels of use");
});

suite.test(["use x", "use y", "transform"], "append translate(x,y) after the transform of the use element", (runner) => {
    const body = "<defs><rect id=\"r\" width=\"10\" height=\"10\" fill=\"#ff0000\"/></defs>"
        + "<use href=\"#r\" transform=\"scale(2)\" x=\"10\" y=\"5\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 20, y: 10, width: 20, height: 20 }, "scaled translation");
});

suite.test(["use width", "use height"], "have no effect on an element without a viewport, and its percentages do not change", (runner) => {
    const body = "<defs><rect id=\"r\" width=\"50%\" height=\"10\" fill=\"#ff0000\"/></defs><use href=\"#r\" width=\"50\" height=\"50\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 0, y: 0, width: 100, height: 10 }, "rectangle");
});

suite.test(["use width", "use height"], "override the size of a referenced svg element", (runner) => {
    const body = "<defs><svg id=\"i\" width=\"10\" height=\"10\">" + drawing.rect(0, 0, "100%", "100%") + "</svg></defs>"
        + "<use href=\"#i\" width=\"40\" height=\"30\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 0, y: 0, width: 40, height: 30 }, "overridden svg");
});

suite.test(["use width", "use height"], "are ignored when negative", (runner) => {
    const body = "<symbol id=\"s\" width=\"20\" height=\"10\">" + drawing.rect(0, 0, 100, 100) + "</symbol>"
        + "<use href=\"#s\" width=\"-5\" height=\"-5\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 0, y: 0, width: 20, height: 10 }, "negative size");
});

suite.test(["use width", "use height"], "disable the rendering of a referenced viewport element when zero", (runner) => {
    for (const size of ["width=\"0\"", "height=\"0\""]) {
        const body = "<symbol id=\"s\" width=\"20\" height=\"10\">" + drawing.rect(0, 0, 100, 100) + "</symbol><use href=\"#s\" " + size + "/>";
        drawing.none(drawing.page(runner, body), RED, size);
    }
});

suite.test("use style scoping", "matches the rules as in the example of the specification", (runner) => {
    const body = "<title>Style inheritance and the use element</title><style type=\"text/css\">"
        + "circle { stroke-opacity: 0.7; } .special circle { stroke: green; } use { stroke: purple; fill: orange; }</style>"
        + "<g class=\"special\" style=\"fill: blue\"><circle id=\"c\" cy=\"50\" cx=\"50\" r=\"40\" stroke-width=\"20\"/></g>"
        + "<use xmlns:xlink=\"http://www.w3.org/1999/xlink\" xlink:href=\"#c\" x=\"100\"/>";
    const page = drawing.page(runner, body, "", "width=\"200\" height=\"100\" viewBox=\"0 0 200 100\"");
    drawing.only(page, BLUE, { x: 10, y: 10, width: 80, height: 80 }, "original fill");
    drawing.only(page, "#ffa500", { x: 110, y: 10, width: 80, height: 80 }, "instance fill");
    const green = page.strokes("#008000");
    const purple = page.strokes("#800080");
    assert.equal(green.length, 1);
    assert.equal(purple.length, 1);
    for (const stroke of [green[0], purple[0]]) {
        Expect.near(stroke.alpha, 0.7, "stroke opacity", 0.005);
        Expect.near(stroke.lineWidth, 20, "stroke width");
    }
});

suite.test("use style scoping", "does not match a selector that goes through the use element", (runner) => {
    const body = "<defs><rect id=\"r\" width=\"10\" height=\"10\"/></defs><use href=\"#r\" fill=\"#ff0000\"/>";
    const page = drawing.page(runner, body, "use rect { fill: #0000ff }");
    drawing.only(page, RED, { x: 0, y: 0, width: 10, height: 10 }, "instance");
});

suite.test(["use element", "visibility"], "leaves visible the parts of the copy that set visibility: visible", (runner) => {
    const body = "<defs><g id=\"creature\">" + drawing.rect(0, 0, 40, 40, "fill=\"#0000ff\"")
        + drawing.rect(10, 10, 5, 5, "fill=\"#ff0000\" class=\"eyes\"") + "</g></defs><g class=\"dark\"><use href=\"#creature\"/></g>";
    const page = drawing.page(runner, body, ".dark { visibility: hidden } .eyes { visibility: visible }");
    drawing.none(page, BLUE, "hidden parts");
    drawing.only(page, RED, { x: 10, y: 10, width: 5, height: 5 }, "eyes");
});

suite.test("switch element", "renders only the first child whose tests are true", (runner) => {
    const body = "<switch>" + drawing.rect(0, 0, 10, 10, "fill=\"#0000ff\" requiredExtensions=\"http://example.org/ext/1.0\"")
        + drawing.rect(20, 0, 10, 10) + drawing.rect(40, 0, 10, 10, "fill=\"#0000ff\"") + "</switch>";
    const page = drawing.page(runner, body);
    drawing.only(page, RED, { x: 20, y: 0, width: 10, height: 10 }, "first true child");
    drawing.none(page, BLUE, "other children");
});

suite.test("switch element", "renders or bypasses a whole container child", (runner) => {
    const body = "<switch><g requiredExtensions=\"http://example.org/ext/1.0\">" + drawing.rect(0, 0, 10, 10, "fill=\"#0000ff\"")
        + "</g><g>" + drawing.rect(20, 0, 10, 10) + drawing.rect(40, 0, 10, 10) + "</g></switch>";
    const page = drawing.page(runner, body);
    assert.equal(page.boxes(RED).length, 2);
    drawing.none(page, BLUE, "bypassed group");
});

suite.test(["switch element", "display", "visibility"], "do not change which child the switch element chooses", (runner) => {
    for (const hidden of ["display=\"none\"", "visibility=\"hidden\""]) {
        const body = "<switch>" + drawing.rect(0, 0, 10, 10, "fill=\"#ff0000\" " + hidden)
            + drawing.rect(20, 0, 10, 10, "fill=\"#0000ff\"") + "</switch>";
        const page = drawing.page(runner, body);
        drawing.none(page, RED, hidden + " child");
        drawing.none(page, BLUE, "child after the " + hidden + " one");
    }
});

suite.test("switch element", "does not affect a style element", (runner) => {
    const body = "<switch><style>#a { fill: #ff0000 }</style><rect id=\"a\" width=\"10\" height=\"10\"/></switch>";
    drawing.only(drawing.page(runner, body), RED, { x: 0, y: 0, width: 10, height: 10 }, "styled child");
});

suite.test("requiredExtensions", "is false for an unsupported extension and for an empty value", (runner) => {
    for (const value of ["", "http://example.org/SVGExtensionXYZ/1.0"]) {
        const body = drawing.rect(0, 0, 10, 10, "fill=\"#ff0000\" requiredExtensions=\"" + value + "\"");
        drawing.none(drawing.page(runner, body), RED, "requiredExtensions \"" + value + "\"");
    }
});

suite.test("systemLanguage", "is false for a value without tags and for a language that no user has", (runner) => {
    for (const value of ["", " , ", "x-nobody"]) {
        const body = drawing.rect(0, 0, 10, 10, "fill=\"#ff0000\" systemLanguage=\"" + value + "\"");
        drawing.none(drawing.page(runner, body), RED, "systemLanguage \"" + value + "\"");
    }
});

suite.test(["systemLanguage", "switch element"], "leaves the child without the attribute as the catch-all", (runner) => {
    const body = "<switch><text systemLanguage=\"x-first\" x=\"10\" y=\"30\">First</text>"
        + "<text systemLanguage=\"x-second\" x=\"10\" y=\"30\">Second</text><text x=\"10\" y=\"30\">Hello</text></switch>";
    const page = drawing.page(runner, body, "svg { font-family: Mono; font-size: 20px }");
    assert.deepEqual(page.strings(), ["Hello"]);
});

suite.test("conditional processing", "does not affect a never-rendered element", (runner) => {
    const body = "<linearGradient id=\"g\" requiredExtensions=\"http://example.org/ext/1.0\">"
        + "<stop offset=\"0\" stop-color=\"#ff0000\"/><stop offset=\"1\" stop-color=\"#ff0000\"/></linearGradient>"
        + "<style requiredExtensions=\"http://example.org/ext/1.0\">#b { fill: #0000ff }</style>"
        + "<rect width=\"10\" height=\"10\" fill=\"url(#g)\"/><rect id=\"b\" x=\"20\" width=\"10\" height=\"10\"/>";
    const page = drawing.page(runner, body);
    Expect.color(page.colorAt(5, 5), RED, "gradient");
    Expect.color(page.colorAt(25, 5), BLUE, "style element");
});

suite.test(["conditional processing", "clipPath"], "removes a child of a clipPath from the clipping region", (runner) => {
    const body = "<clipPath id=\"c\"><rect width=\"20\" height=\"20\" requiredExtensions=\"http://example.org/ext/1.0\"/>"
        + "<rect x=\"30\" width=\"20\" height=\"20\"/></clipPath>" + drawing.rect(0, 0, 100, 20, "fill=\"#ff0000\" clip-path=\"url(#c)\"");
    const page = drawing.page(runner, body);
    Expect.color(page.colorAt(10, 10), "#ffffff", "excluded clipping child");
    Expect.color(page.colorAt(40, 10), RED, "remaining clipping child");
});

suite.test(["desc element", "title element", "metadata element"], "are never rendered, whatever the style sheets say", (runner) => {
    const body = "<title>Title text</title><desc>Desc text<x:note xmlns:x=\"urn:x\">more</x:note></desc><metadata>Data text</metadata>"
        + "<g><title>Group title</title><desc>Group desc</desc>" + drawing.rect(0, 0, 10, 10) + "</g>";
    const page = drawing.page(runner, body, "title, desc, metadata { display: block !important }");
    assert.equal(page.glyphs().length, 0);
    drawing.only(page, RED, { x: 0, y: 0, width: 10, height: 10 }, "shape");
});

suite.test("foreign namespaces", "exclude unknown elements and their content from rendering", (runner) => {
    const body = "<x:rect xmlns:x=\"urn:x\" width=\"50\" height=\"50\" fill=\"#0000ff\"/>"
        + "<x:group xmlns:x=\"urn:x\">" + drawing.rect(0, 0, 50, 50, "fill=\"#0000ff\"") + "</x:group>"
        + "<defs><x:piechart xmlns:x=\"urn:x\" title=\"Sales by Region\"><x:pieslice value=\"1.23\"/></x:piechart></defs>"
        + drawing.rect(0, 0, 10, 10);
    const page = drawing.page(runner, body);
    drawing.none(page, BLUE, "foreign elements");
    drawing.only(page, RED, { x: 0, y: 0, width: 10, height: 10 }, "SVG element");
});

suite.test("foreign attributes", "are ignored", (runner) => {
    const body = "<rect xmlns:x=\"urn:x\" x:width=\"90\" x:fill=\"#0000ff\" width=\"10\" height=\"10\" fill=\"#ff0000\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 0, y: 0, width: 10, height: 10 }, "rectangle");
});

suite.test(["role", "tabindex", "autofocus", "aria attributes", "data-* attributes"], "have no effect on rendering", (runner) => {
    const extra = "fill=\"#ff0000\" role=\"img\" tabindex=\"1\" autofocus=\"\" aria-hidden=\"true\" aria-label=\"square\" data-kind=\"a\"";
    const page = drawing.page(runner, drawing.rect(0, 0, 10, 10, extra));
    drawing.only(page, RED, { x: 0, y: 0, width: 10, height: 10 }, "rectangle");
});

suite.test("data-* attributes", "can be matched by attribute selectors", (runner) => {
    const body = drawing.rect(0, 0, 10, 10, "data-kind=\"warning\"");
    const page = drawing.page(runner, body, "rect[data-kind=\"warning\"] { fill: #ff0000 }");
    drawing.only(page, RED, { x: 0, y: 0, width: 10, height: 10 }, "rectangle");
});

suite.test(["lang", "xml:lang"], "give an element and its descendants their language", (runner) => {
    const body = "<g lang=\"fr\">" + drawing.rect(0, 0, 10, 10, "") + "</g>"
        + "<g lang=\"fr\">" + drawing.rect(20, 0, 10, 10, "lang=\"\"") + "</g>"
        + drawing.rect(40, 0, 10, 10, "lang=\"de\" xml:lang=\"fr\"");
    const page = drawing.page(runner, body, "rect:lang(fr) { fill: #ff0000 }");
    const boxes = page.boxes(RED);
    assert.equal(boxes.length, 2);
    Expect.box(boxes[0], { x: 0 }, "inherited from lang");
    Expect.box(boxes[1], { x: 40 }, "xml:lang wins over lang");
});
