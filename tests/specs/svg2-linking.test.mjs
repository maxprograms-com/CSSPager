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

const RED = "#ff0000";
const BLUE = "#0000ff";
const GREEN = "#008000";
const WHITE = "#ffffff";
const BLACK = "#000000";
const NS = "xmlns=\"http://www.w3.org/2000/svg\"";
const XLINK = "xmlns:xlink=\"http://www.w3.org/1999/xlink\"";
const BOX = "<rect width=\"40\" height=\"40\" fill=\"red\"/>";
const HOME = "https://example.com/";

class Linking {
    render(runner, body, files = {}, css = "") {
        const xml = "<r><svg " + NS + " width=\"300\" height=\"200\">" + body + "</svg></r>";
        return runner.render({ xml, files, css: "svg { display: block } @page { size: 500px 600px } " + css });
    }

    page(runner, body, files = {}, css = "") {
        return this.render(runner, body, files, css).page();
    }

    colorAt(page, x, y, expected, message = "color") {
        Expect.color(page.colorAt(x, y), expected, message + " at " + x + "," + y);
    }

    linkAt(page, x, y) {
        return page.links().filter((link) => x >= link.box.x0 && x <= link.box.x1 && y >= link.box.y0 && y <= link.box.y1);
    }

    quadrants() {
        return "<svg " + NS + " width=\"100\" height=\"100\" viewBox=\"0 0 100 100\"><rect width=\"50\" height=\"50\" fill=\"red\"/>"
            + "<rect x=\"50\" width=\"50\" height=\"50\" fill=\"green\"/><rect y=\"50\" width=\"50\" height=\"50\" fill=\"blue\"/>"
            + "<rect x=\"50\" y=\"50\" width=\"50\" height=\"50\" fill=\"black\"/><view id=\"low\" viewBox=\"0 50 50 50\"/>"
            + "<view id=\"wide\" viewBox=\"0 0 100 50\" preserveAspectRatio=\"none\"/><view id=\"ratio\" preserveAspectRatio=\"none\"/>"
            + "</svg>";
    }

    view(runner, fragment, samples) {
        const image = "<image href=\"q.svg" + fragment + "\" width=\"100\" height=\"100\"/>";
        const page = this.page(runner, image, { "q.svg": this.quadrants() });
        for (const [x, y, color] of samples) {
            this.colorAt(page, x, y, color, fragment);
        }
    }

    whole() {
        return [[25, 25, RED], [75, 25, GREEN], [25, 75, BLUE], [75, 75, BLACK]];
    }

    only(color) {
        return [[10, 10, color], [90, 10, color], [10, 90, color], [90, 90, color]];
    }
}

const suite = new SpecSuite("svg2-linking");
const linking = new Linking();

suite.test("a", "of example link01 makes a link on an ellipse", (runner) => {
    const xml = "<r><svg " + NS + " width=\"200\" height=\"120\" viewBox=\"0 0 5 3\">"
        + "<a href=\"https://www.w3.org\"><ellipse cx=\"2.5\" cy=\"1.5\" rx=\"2\" ry=\"1\" fill=\"red\"/></a></svg></r>";
    const page = runner.render({ xml, css: "svg { display: block }" }).page();
    linking.colorAt(page, 100, 60, RED, "ellipse rendered");
    const links = page.links();
    assert.equal(links.length, 1);
    assert.match(links[0].uri, /^https:\/\/www\.w3\.org\/?$/);
    Expect.box(links[0].box, { x: 20, y: 20, width: 160, height: 80 }, "link region", 1);
});

suite.test("a", "without href is an inactive placeholder that is rendered", (runner) => {
    const page = linking.page(runner, "<a>" + BOX + "</a>");
    linking.colorAt(page, 20, 20, RED);
    assert.equal(page.links().length, 0);
});

suite.test("a", "makes a region for each rendered element instead of one for its bounding box", (runner) => {
    const body = "<a href=\"" + HOME + "\">" + BOX + "<rect x=\"200\" y=\"100\" width=\"40\" height=\"40\" fill=\"blue\"/></a>";
    const page = linking.page(runner, body);
    assert.ok(linking.linkAt(page, 20, 20).length > 0, "first element");
    assert.ok(linking.linkAt(page, 220, 120).length > 0, "second element");
    assert.equal(linking.linkAt(page, 120, 70).length, 0, "gap between them");
});

suite.test("a", "does not link elements that are not rendered", (runner) => {
    const body = "<a href=\"" + HOME + "\"><rect width=\"40\" height=\"40\" display=\"none\"/></a>";
    assert.equal(linking.page(runner, body).links().length, 0);
});

suite.test("a", "nested in another link is inactive and is rendered as a container", (runner) => {
    const body = "<a href=\"" + HOME + "outer\"><g><a href=\"" + HOME + "inner\" opacity=\"1\">" + BOX + "</a></g></a>";
    const page = linking.page(runner, body);
    linking.colorAt(page, 20, 20, RED, "rendered");
    assert.deepEqual([...new Set(page.links().map((link) => link.uri))], [HOME + "outer"]);
});

suite.test("a", "can hold text and follows the transforms of the element", (runner) => {
    const body = "<text y=\"40\" font-family=\"Mono\" font-size=\"20\">go <a href=\"" + HOME + "\">here</a></text>"
        + "<a href=\"" + HOME + "box\" transform=\"translate(100 100)\">" + BOX + "</a>";
    const page = linking.page(runner, body);
    const word = page.find("here");
    const text = linking.linkAt(page, word.x + 2, word.y - 5);
    assert.equal(text.length, 1, "link on the word");
    Expect.near(text[0].box.x0, word.x, "starts at the word", 1);
    Expect.near(text[0].box.x1, word.end, "ends at the word", 1);
    const box = page.links().find((link) => link.uri === HOME + "box");
    Expect.box(box.box, { x: 100, y: 100, width: 40, height: 40 }, "transformed region", 1);
});

suite.test("a", "keeps rendering with target and the other HTML link attributes", (runner) => {
    const body = "<a href=\"" + HOME + "\" target=\"_blank\" download=\"f\" ping=\"" + HOME + "p\" rel=\"next\" hreflang=\"en\" "
        + "type=\"text/html\" referrerpolicy=\"no-referrer\">" + BOX + "</a>";
    const page = linking.page(runner, body);
    linking.colorAt(page, 20, 20, RED);
    assert.equal(page.links()[0].uri, HOME);
});

suite.test(["a", "href"], "accepts xlink:href and gives precedence to href", (runner) => {
    const body = "<a " + XLINK + " xlink:href=\"" + HOME + "old\">" + BOX + "</a>"
        + "<a " + XLINK + " xlink:href=\"" + HOME + "ignored\" href=\"" + HOME + "new\" xlink:title=\"t\">"
        + "<rect x=\"50\" width=\"40\" height=\"40\"/></a>";
    const page = linking.page(runner, body);
    assert.equal(linking.linkAt(page, 20, 20)[0].uri, HOME + "old");
    assert.equal(linking.linkAt(page, 70, 20)[0].uri, HOME + "new");
});

suite.test(["a", "xml:base"], "resolves a relative URL against xml:base", (runner) => {
    const body = "<g xml:base=\"" + HOME + "docs/\"><a href=\"page.html\">" + BOX + "</a></g>";
    assert.equal(linking.page(runner, body).links()[0].uri, HOME + "docs/page.html");
});

suite.test("a", "with a fragment links to the element in the document", (runner) => {
    const xml = "<r><svg " + NS + " width=\"100\" height=\"100\"><a href=\"#t\">" + BOX + "</a></svg>"
        + "<svg " + NS + " width=\"100\" height=\"100\"><rect id=\"t\" y=\"30\" width=\"40\" height=\"40\" fill=\"blue\"/></svg></r>";
    const document = runner.render({ xml, css: "svg { display: block } svg + svg { break-before: page }" });
    const link = document.page(1).links()[0];
    assert.equal(link.uri, undefined, "not an external link");
    assert.equal(link.destination.page, 2);
});

suite.test("URL reference", "in a style sheet with a fragment only is a same-document reference", (runner) => {
    const body = "<linearGradient id=\"g\"><stop stop-color=\"red\"/></linearGradient><rect width=\"40\" height=\"40\"/>";
    const xml = "<?xml-stylesheet href=\"css/s.css\" type=\"text/css\"?><r><svg " + NS + ">" + body + "</svg></r>";
    const page = runner.render({ xml, css: "", files: { "css/s.css": "rect { fill: url(#g) }" } }).page();
    linking.colorAt(page, 20, 20, RED, "gradient of the document");
});

suite.test("URL reference", "in a style sheet is relative to the style sheet", (runner) => {
    const library = "<svg " + NS + "><linearGradient id=\"g\"><stop stop-color=\"red\"/></linearGradient></svg>";
    const xml = "<?xml-stylesheet href=\"css/s.css\" type=\"text/css\"?><r><svg " + NS + ">" + BOX.replace(" fill=\"red\"", "")
        + "</svg></r>";
    const files = { "css/s.css": "rect { fill: url(paint.svg#g) }", "css/paint.svg": library };
    const page = runner.render({ xml, css: "", files }).page();
    linking.colorAt(page, 20, 20, RED);
});

suite.test("URL reference", "in a presentation attribute is relative to the document", (runner) => {
    const library = "<svg " + NS + "><linearGradient id=\"g\"><stop stop-color=\"red\"/></linearGradient></svg>";
    const body = "<rect width=\"40\" height=\"40\" fill=\"url(sub/lib.svg#g)\"/>";
    linking.colorAt(linking.page(runner, body, { "sub/lib.svg": library }), 20, 20, RED);
});

suite.test("URL reference", "in an href attribute is resolved with xml:base", (runner) => {
    const library = "<svg " + NS + "><rect id=\"r\" width=\"40\" height=\"40\" fill=\"red\"/></svg>";
    const body = "<g xml:base=\"sub/\"><use href=\"lib.svg#r\"/></g>";
    linking.colorAt(linking.page(runner, body, { "sub/lib.svg": library }), 20, 20, RED);
});

suite.test("invalid reference", "for a missing file or element uses the fallback", (runner) => {
    const library = "<svg " + NS + "><linearGradient id=\"g\"><stop stop-color=\"red\"/></linearGradient></svg>";
    const body = "<rect width=\"40\" height=\"40\" fill=\"url(none.svg#g) green\"/>"
        + "<rect x=\"50\" width=\"40\" height=\"40\" fill=\"url(lib.svg#other) blue\"/>"
        + "<use href=\"none.svg#r\"/><rect x=\"100\" width=\"40\" height=\"40\" fill=\"url(data:text/plain,x#g) red\"/>";
    const page = linking.page(runner, body, { "lib.svg": library });
    linking.colorAt(page, 20, 20, GREEN, "missing file");
    linking.colorAt(page, 70, 20, BLUE, "missing element");
    linking.colorAt(page, 120, 20, RED, "unusable data URL");
});

suite.test("circular reference", "in paint servers and markers is invalid and does not stop the rendering", (runner) => {
    const body = "<pattern id=\"p\" width=\"1\" height=\"1\"><rect width=\"40\" height=\"40\" fill=\"url(#p) blue\"/></pattern>"
        + "<linearGradient id=\"a\" href=\"#b\"/><linearGradient id=\"b\" href=\"#a\"/>"
        + "<marker id=\"m\" markerUnits=\"userSpaceOnUse\" markerWidth=\"10\" markerHeight=\"10\">"
        + "<path d=\"M 0 0 H 5\" marker-start=\"url(#m)\"/><rect width=\"10\" height=\"10\" fill=\"green\"/></marker>"
        + "<rect width=\"40\" height=\"40\" fill=\"url(#p)\"/><rect x=\"50\" width=\"40\" height=\"40\" fill=\"url(#a) red\"/>"
        + "<path d=\"M 100 10 h 1\" marker-start=\"url(#m)\"/>";
    const page = linking.page(runner, body);
    linking.colorAt(page, 20, 20, BLUE, "pattern inside itself uses the fallback");
    linking.colorAt(page, 105, 15, GREEN, "marker rendered once");
    assert.ok([[1, 1, 1], [1, 0, 0]].some((color) => color.join() === page.colorAt(70, 20).join()), "gradient cycle");
});

suite.test("valid URL targets", "of another type are invalid references", (runner) => {
    const body = "<rect id=\"r\" width=\"5\" height=\"5\" fill=\"black\"/><linearGradient id=\"g\"/>"
        + "<rect x=\"50\" y=\"50\" width=\"40\" height=\"40\" fill=\"red\" clip-path=\"url(#r)\"/>"
        + "<path d=\"M 100 100 h 40\" stroke=\"blue\" stroke-width=\"10\" marker-start=\"url(#g)\"/>"
        + "<text font-family=\"Mono\"><textPath href=\"#g\">XY</textPath></text>";
    const page = linking.page(runner, body);
    linking.colorAt(page, 70, 70, RED, "clip-path that is not a clipPath");
    linking.colorAt(page, 120, 100, BLUE, "marker that is not a marker");
});

suite.test("external resource", "documents are processed without fetching further resources", (runner) => {
    const stops = "<svg " + NS + "><linearGradient id=\"s\"><stop stop-color=\"red\"/></linearGradient></svg>";
    const library = "<svg " + NS + "><linearGradient id=\"g\" href=\"base.svg#s\"/></svg>";
    const body = "<rect width=\"40\" height=\"40\" fill=\"url(lib.svg#g)\"/>";
    const page = linking.page(runner, body, { "lib.svg": library, "base.svg": stops });
    linking.colorAt(page, 20, 20, WHITE, "the second file is not fetched");
});

suite.test("SVG fragment identifier", "absent or a time segment shows the view of the root element", (runner) => {
    linking.view(runner, "", linking.whole());
    linking.view(runner, "#t=10", linking.whole());
});

suite.test("SVG fragment identifier", "naming a view element uses its attributes", (runner) => {
    linking.view(runner, "#low", linking.only(BLUE));
    linking.view(runner, "#wide", [[25, 75, RED], [75, 75, GREEN]]);
    linking.view(runner, "#ratio", linking.whole());
    linking.view(runner, "#low&t=5", linking.only(BLUE));
});

suite.test("SVG fragment identifier", "with xywh overrides the viewBox in pixels or percent", (runner) => {
    for (const fragment of ["#xywh=50,0,50,50", "#xywh=pixel:50,0,50,50", "#xywh=percent:50,0,50,50", "#xywh=50,0,50,50&t=1",
        "#t=1&xywh=50,0,50,50"]) {
        linking.view(runner, fragment, linking.only(GREEN));
    }
});

suite.test("svgView", "overrides viewBox, preserveAspectRatio and transform", (runner) => {
    linking.view(runner, "#svgView(viewBox(50,50,50,50))", linking.only(BLACK));
    linking.view(runner, "#svgView(transform(scale(2)))", linking.only(RED));
    linking.view(runner, "#svgView(viewBox(0,0,100,50);preserveAspectRatio(none))", [[25, 75, RED], [75, 75, GREEN]]);
    linking.view(runner, "#svgView(preserveAspectRatio(none);viewBox(0,0,100,50))", [[25, 75, RED], [75, 75, GREEN]]);
});

suite.test("svgView", "applies the viewBox and then the transform", (runner) => {
    linking.view(runner, "#svgView(viewBox(0,0,50,50);transform(translate(-50,0)))", linking.only(GREEN));
});

suite.test("svgView", "allows spaces and escaped separators and keeps unspecified values", (runner) => {
    linking.view(runner, "#svgView(viewBox(0, 50, 50, 50))", linking.only(BLUE));
    linking.view(runner, "#svgView(viewBox(0,0,100,50)%3BpreserveAspectRatio(none))", [[25, 75, RED], [75, 75, GREEN]]);
    linking.view(runner, "#svgView(preserveAspectRatio(none))", linking.whole());
});
