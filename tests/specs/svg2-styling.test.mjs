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
const YELLOW = "#ffff00";
const BLACK = "#000000";
const WHITE = "#ffffff";
const NS = "xmlns=\"http://www.w3.org/2000/svg\"";
const HTML = "http://www.w3.org/1999/xhtml";
const RECT = "<rect width=\"40\" height=\"20\"/>";

class Styled {
    page(runner, body, css = "", files = {}, attributes = "width=\"200\" height=\"100\"") {
        const xml = "<r><svg " + NS + " " + attributes + ">" + body + "</svg></r>";
        return runner.render({ xml, css: "svg { display: block } @page { size: 500px 600px } " + css, files }).page();
    }

    colorAt(page, x, y, expected, message) {
        Expect.color(page.colorAt(x, y), expected, message + " at " + x + "," + y);
    }

    fill(runner, body, expected, message, css = "", files = {}) {
        const page = this.page(runner, body, css, files);
        this.colorAt(page, 10, 10, expected, message);
        return page;
    }

    box(page, color, expected, message) {
        Expect.box(page.box(color), expected, message);
    }

    painted(page) {
        return page.glyphs().filter((glyph) => glyph.text.trim() !== "").map((glyph) => glyph.text).join("");
    }
}

const suite = new SpecSuite("svg2-styling");
const styled = new Styled();

suite.test("style element", "styles the SVG content, with CSS assumed when type is not given", (runner) => {
    styled.fill(runner, "<style>rect { fill: red }</style>" + RECT, RED, "style element");
});

suite.test("style type", "accepts text/css and ignores sheets in another language", (runner) => {
    styled.fill(runner, "<style type=\"text/css\">rect { fill: red }</style>" + RECT, RED, "text/css");
    styled.fill(runner, "<style type=\"text/other\">rect { fill: red }</style>" + RECT, BLACK, "another type");
});

suite.test("style media", "applies the sheet only when the media query list matches paged output", (runner) => {
    const cases = [["print", RED], ["all", RED], ["screen, print", RED], ["screen", BLACK], ["(max-width: 1px)", BLACK]];
    for (const [media, expected] of cases) {
        styled.fill(runner, "<style media=\"" + media + "\">rect { fill: red }</style>" + RECT, expected, "media " + media);
    }
});

suite.test("style title", "selects the first titled sheet as the preferred set", (runner) => {
    const body = "<style title=\"first\">rect { fill: red }</style><style title=\"second\">rect { fill: blue }</style>"
        + "<style>rect { stroke: green; stroke-width: 4 }</style>" + RECT;
    const page = styled.fill(runner, body, RED, "preferred sheet");
    assert.ok(page.strokes(GREEN).length > 0, "a sheet without title always applies");
});

suite.test("style element", "is never rendered, whatever other rules say", (runner) => {
    const css = "style { display: block !important; fill: red }";
    const page = styled.page(runner, "<style display=\"inline\">rect { fill: red }</style>" + RECT, css);
    assert.equal(styled.painted(page), "");
});

suite.test("link", "element in the HTML namespace loads an external style sheet", (runner) => {
    const link = "<link xmlns=\"" + HTML + "\" rel=\"stylesheet\" href=\"mystyles.css\" type=\"text/css\"/>";
    styled.fill(runner, link + RECT, RED, "linked sheet", "", { "mystyles.css": "rect { fill: red }" });
});

suite.test("link", "with another rel loads nothing", (runner) => {
    const link = "<link xmlns=\"" + HTML + "\" rel=\"author\" href=\"mystyles.css\"/>";
    styled.fill(runner, link + RECT, BLACK, "not a style sheet", "", { "mystyles.css": "rect { fill: red }" });
});

suite.test("@import", "in an inline style sheet loads an external style sheet", (runner) => {
    const body = "<style>\n    @import url(mystyles.css);\n  </style>" + RECT;
    styled.fill(runner, body, RED, "imported sheet", "", { "mystyles.css": "rect { fill: red }" });
});

suite.test("xml-stylesheet", "processing instruction loads a style sheet in an SVG document", (runner) => {
    const xml = "<?xml-stylesheet href=\"mystyles.css\" type=\"text/css\"?><svg " + NS + " width=\"200\" height=\"100\">" + RECT + "</svg>";
    const page = runner.render({ xml, css: "svg { display: block }", files: { "mystyles.css": "rect { fill: red }" } }).page();
    styled.colorAt(page, 10, 10, RED, "processing instruction");
});

suite.test("style element", "of HTML in an SVG document also applies", (runner) => {
    const body = "<style xmlns=\"" + HTML + "\">rect { fill: red }</style>" + RECT;
    styled.fill(runner, body, RED, "HTML style element");
});

suite.test("class", "assigns class names, as in the messages example", (runner) => {
    const css = "text.info { fill: green } text.warning { fill: yellow } text.error { fill: red }";
    const body = "<g font-family=\"Mono\" font-size=\"16\">"
        + "<text y=\"20\" class=\"info\" lang=\"en\">A</text><text y=\"40\" class=\"warning\" lang=\"en\">B</text>"
        + "<text y=\"60\" class=\"error\" lang=\"en\">C</text><text y=\"80\" class=\"other  error\" lang=\"fr\">D</text></g>";
    const page = styled.page(runner, body, css);
    const colored = (color) => page.glyphs(color).map((glyph) => glyph.text).join("");
    assert.equal(colored(GREEN), "A");
    assert.equal(colored(YELLOW), "B");
    assert.equal(colored(RED), "CD");
});

suite.test("style attribute", "is a declaration list that overrides style sheets", (runner) => {
    const body = "<rect width=\"40\" height=\"20\" style=\"fill: red; stroke: green; stroke-width: 4\"/>";
    const page = styled.fill(runner, body, RED, "style attribute", "svg rect { fill: blue }");
    assert.ok(page.strokes(GREEN).length > 0, "second declaration of the list");
});

suite.test("style attribute", "yields to an important declaration of a style sheet unless it is important too", (runner) => {
    const plain = "<rect width=\"40\" height=\"20\" style=\"fill: red\"/>";
    styled.fill(runner, plain, BLUE, "important rule", "rect { fill: blue !important }");
    const strong = "<rect width=\"40\" height=\"20\" style=\"fill: red !important\"/>";
    styled.fill(runner, strong, RED, "important attribute", "rect { fill: blue !important }");
});

suite.test("presentation attributes", "give values that any author rule overrides", (runner) => {
    const body = "<rect width=\"40\" height=\"20\" fill=\"red\"/>";
    styled.fill(runner, body, RED, "presentation attribute");
    styled.fill(runner, body, BLUE, "universal selector of specificity 0 comes later", "* { fill: blue }");
    styled.fill(runner, "<style>rect { fill: green }</style>" + body, GREEN, "style element");
});

suite.test("presentation attributes", "are invalid with !important", (runner) => {
    styled.fill(runner, "<g fill=\"blue\"><rect width=\"40\" height=\"20\" fill=\"red !important\"/></g>", BLUE, "invalid value");
});

suite.test("presentation attributes", "are parsed as CSS values under their lower-case names", (runner) => {
    styled.fill(runner, "<rect width=\"40\" height=\"20\" fill=\"RED\"/>", RED, "keywords ignore case");
    styled.fill(runner, "<rect width=\"40\" height=\"20\" Fill=\"red\"/>", BLACK, "another attribute name");
});

suite.test("presentation attributes", "are supported only by elements in the SVG namespace", (runner) => {
    const xml = "<r color=\"red\" font-size=\"40px\">Ab</r>";
    const page = runner.render({ xml }).page();
    const glyph = page.glyphs()[0];
    Expect.color(glyph.color.rgb, BLACK, "color");
    Expect.near(glyph.size, 20, "font size");
});

suite.test(["fill", "stroke", "stroke-width", "visibility", "color"], "presentation attributes work on any SVG element", (runner) => {
    const body = "<g fill=\"currentColor\" color=\"red\" stroke=\"blue\" stroke-width=\"6\">" + RECT
        + "<g visibility=\"hidden\"><rect x=\"100\" width=\"40\" height=\"20\"/></g></g>";
    const page = styled.fill(runner, body, RED, "color and fill");
    Expect.near(page.strokes(BLUE)[0].lineWidth, 6, "stroke width");
    assert.equal(page.fills(RED).length, 1, "hidden rectangle");
});

suite.test(["display", "opacity", "fill-opacity", "stroke-opacity"], "presentation attributes work on any SVG element", (runner) => {
    const body = "<g display=\"none\">" + RECT + "</g><rect x=\"50\" width=\"40\" height=\"20\" fill=\"red\" fill-opacity=\"0.5\" "
        + "stroke=\"blue\" stroke-opacity=\"0.25\" stroke-width=\"2\"/>";
    const page = styled.page(runner, body);
    styled.colorAt(page, 10, 10, WHITE, "display none");
    Expect.near(page.fills(RED)[0].alpha, 0.5, "fill opacity");
    Expect.near(page.strokes(BLUE)[0].alpha, 0.25, "stroke opacity");
});

suite.test(["font-size", "font-family", "text-anchor"], "presentation attributes work on any SVG element", (runner) => {
    const body = "<g font-size=\"30\" font-family=\"Mono\" text-anchor=\"end\"><text x=\"100\" y=\"40\">A</text></g>";
    const glyph = styled.page(runner, body).glyphs()[0];
    Expect.near(glyph.size, 30, "font size");
    Expect.near(glyph.x, 82, "anchored at the end");
});

suite.test(["rect x", "rect y", "rect width", "rect height"], "presentation attributes are overridden by CSS", (runner) => {
    const body = "<rect x=\"1\" y=\"2\" width=\"3\" height=\"4\" fill=\"red\"/>";
    const page = styled.page(runner, body, "rect { x: 50px; y: 10px; width: 60px; height: 40px }");
    styled.box(page, RED, { x: 50, y: 10, width: 60, height: 40 }, "rectangle");
});

suite.test(["cx", "cy", "r"], "presentation attributes of circle are overridden by CSS", (runner) => {
    const body = "<circle cx=\"1\" cy=\"1\" r=\"1\" fill=\"red\"/>";
    const page = styled.page(runner, body, "circle { cx: 60px; cy: 40px; r: 30px }");
    styled.box(page, RED, { x: 30, y: 10, width: 60, height: 60 }, "circle");
});

suite.test(["cx", "cy", "rx", "ry"], "presentation attributes of ellipse are overridden by CSS", (runner) => {
    const body = "<ellipse cx=\"1\" cy=\"1\" rx=\"1\" ry=\"1\" fill=\"red\"/>";
    const page = styled.page(runner, body, "ellipse { cx: 60px; cy: 40px; rx: 40px; ry: 20px }");
    styled.box(page, RED, { x: 20, y: 20, width: 80, height: 40 }, "ellipse");
});

suite.test(["rect rx", "rect ry"], "presentation attributes are overridden by CSS", (runner) => {
    const body = "<rect width=\"40\" height=\"40\" rx=\"0\" ry=\"0\" fill=\"red\"/>";
    const page = styled.page(runner, body, "rect { rx: 20px; ry: 20px }");
    styled.colorAt(page, 2, 2, WHITE, "rounded corner");
    styled.colorAt(page, 20, 20, RED, "centre");
});

suite.test("path d", "presentation attribute is overridden by the d property", (runner) => {
    const body = "<path d=\"M 0 0 h 5 v 5 z\" fill=\"red\"/>";
    const page = styled.page(runner, body, "path { d: path(\"M 10 10 h 40 v 30 h -40 z\") }");
    styled.box(page, RED, { x: 10, y: 10, width: 40, height: 30 }, "path");
});

suite.test(["image x", "image width", "use x", "svg x"], "geometry presentation attributes are overridden by CSS", (runner) => {
    const image = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10'%3E"
        + "%3Crect width='10' height='10' fill='blue'/%3E%3C/svg%3E";
    const body = "<image href=\"" + image + "\" x=\"0\" y=\"0\" width=\"10\" height=\"10\"/>"
        + "<svg x=\"0\" y=\"0\" width=\"10\" height=\"10\" class=\"inner\"><rect width=\"100%\" height=\"100%\" fill=\"red\"/></svg>"
        + "<defs><rect id=\"box\" width=\"10\" height=\"10\" fill=\"green\"/></defs><use href=\"#box\" x=\"0\" y=\"0\"/>";
    const css = "image { x: 20px; y: 5px; width: 30px; height: 30px } .inner { x: 60px; y: 5px; width: 30px; height: 30px } "
        + "use { x: 100px; y: 5px }";
    const page = styled.page(runner, body, css);
    styled.colorAt(page, 35, 20, BLUE, "image");
    styled.colorAt(page, 75, 20, RED, "inner svg");
    styled.colorAt(page, 105, 10, GREEN, "use");
});

suite.test("presentation attributes", "do not come from attributes on elements that do not support them", (runner) => {
    const body = "<g width=\"5\" height=\"5\" x=\"100\" transform=\"\"><circle x=\"100\" width=\"5\" cx=\"20\" cy=\"20\" r=\"10\" fill=\"red\"/></g>"
        + "<rect x=\"50\" y=\"0\" r=\"100\" cx=\"100\" width=\"40\" height=\"20\" fill=\"blue\" d=\"M 0 0 h 100 v 100 z\"/>";
    const page = styled.page(runner, body);
    styled.box(page, RED, { x: 10, y: 10, width: 20, height: 20 }, "circle");
    styled.box(page, BLUE, { x: 50, y: 0, width: 40, height: 20 }, "rectangle");
});

suite.test("transform", "presentation attribute is overridden by the transform property", (runner) => {
    const body = "<rect width=\"10\" height=\"10\" fill=\"red\" transform=\"translate(100 0)\"/>";
    styled.box(styled.page(runner, body), RED, { x: 100, y: 0 }, "attribute");
    styled.box(styled.page(runner, body, "rect { transform: translate(20px, 30px) }"), RED, { x: 20, y: 30 }, "property");
});

suite.test("gradientTransform", "maps to the transform property, and transform is not an attribute of gradients", (runner) => {
    const gradient = (attribute) => "<defs><linearGradient id=\"g\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" x2=\"20\" " + attribute + ">"
        + "<stop offset=\"0.5\" stop-color=\"red\"/><stop offset=\"0.5\" stop-color=\"blue\"/></linearGradient></defs>"
        + "<rect width=\"100\" height=\"20\" fill=\"url(#g)\"/>";
    styled.colorAt(styled.page(runner, gradient("gradientTransform=\"translate(40)\"")), 45, 10, RED, "attribute");
    const css = "linearGradient { transform: translate(70px) }";
    styled.colorAt(styled.page(runner, gradient("gradientTransform=\"translate(40)\""), css), 75, 10, RED, "property");
    styled.colorAt(styled.page(runner, gradient("transform=\"translate(40)\"")), 45, 10, BLUE, "transform attribute");
});

suite.test("patternTransform", "maps to the transform property, and transform is not an attribute of pattern", (runner) => {
    const pattern = (attribute) => "<defs><pattern id=\"p\" patternUnits=\"userSpaceOnUse\" width=\"100\" height=\"100\" " + attribute + ">"
        + "<rect width=\"10\" height=\"100\" fill=\"red\"/></pattern></defs><rect width=\"100\" height=\"20\" fill=\"url(#p)\"/>";
    styled.colorAt(styled.page(runner, pattern("patternTransform=\"translate(40)\"")), 45, 10, RED, "attribute");
    styled.colorAt(styled.page(runner, pattern("patternTransform=\"translate(40)\""), "pattern { transform: translate(70px) }"),
        75, 10, RED, "property");
    styled.colorAt(styled.page(runner, pattern("transform=\"translate(40)\"")), 45, 10, WHITE, "transform attribute");
});

suite.test("user agent style sheet", "hides the overflow of inner svg elements unless a rule shows it", (runner) => {
    const body = "<svg width=\"30\" height=\"30\"><rect width=\"80\" height=\"20\" fill=\"red\"/></svg>";
    styled.colorAt(styled.page(runner, body), 50, 10, WHITE, "clipped");
    styled.colorAt(styled.page(runner, body, "svg svg { overflow: visible }"), 50, 10, RED, "visible");
});

suite.test("user agent style sheet", "hides the overflow of symbol, marker, pattern and image", (runner) => {
    const image = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' overflow='visible'%3E"
        + "%3Crect width='100' height='10' fill='blue'/%3E%3C/svg%3E";
    const body = "<defs><symbol id=\"s\"><rect width=\"80\" height=\"10\" fill=\"red\"/></symbol>"
        + "<marker id=\"m\" markerUnits=\"userSpaceOnUse\" markerWidth=\"10\" markerHeight=\"10\">"
        + "<rect width=\"80\" height=\"10\" fill=\"green\"/></marker></defs>"
        + "<use href=\"#s\" width=\"20\" height=\"20\"/><path d=\"M 0 30 h 1\" marker-start=\"url(#m)\"/>"
        + "<image href=\"" + image + "\" y=\"60\" width=\"10\" height=\"10\"/>";
    const page = styled.page(runner, body);
    styled.colorAt(page, 10, 5, RED, "inside the symbol");
    styled.colorAt(page, 40, 5, WHITE, "outside the symbol viewport");
    styled.colorAt(page, 5, 35, GREEN, "inside the marker");
    styled.colorAt(page, 40, 35, WHITE, "outside the marker viewport");
    styled.colorAt(page, 40, 65, WHITE, "outside the image");
});

suite.test("transform-origin", "is 0 0 for elements inside svg", (runner) => {
    const body = "<rect width=\"20\" height=\"20\" fill=\"red\" style=\"transform: translate(50px, 50px) rotate(90deg)\"/>";
    styled.box(styled.page(runner, body), RED, { x: 30, y: 50, width: 20, height: 20 }, "rotated about the origin");
});

suite.test("transform-origin", "is the centre for an svg element inside an element of another namespace", (runner) => {
    const body = "<rect width=\"20\" height=\"20\" fill=\"red\"/>";
    const page = styled.page(runner, body, "svg { transform: rotate(180deg) }");
    styled.box(page, RED, { x: 180, y: 80, width: 20, height: 20 }, "rotated about its centre");
});

suite.test(["@media", "@charset"], "are supported within style sheets", (runner) => {
    const body = "<style>@media print { rect { fill: red } } @media screen { rect { fill: blue } }</style>" + RECT;
    styled.fill(runner, body, RED, "media rules");
    const sheet = "@charset \"UTF-8\";\nrect { fill: red }";
    styled.fill(runner, "<style>@import url(a.css);</style>" + RECT, RED, "charset of an imported sheet", "", { "a.css": sheet });
});

suite.test("@font-face", "rules within a style element are supported", (runner) => {
    const face = "<style>@font-face { font-family: Other; src: url(\"" + runner.fontUrl("NotoSans-Regular.ttf") + "\") }</style>";
    const page = styled.page(runner, face + "<text y=\"40\" font-family=\"Other\">A</text>");
    assert.ok(page.glyphs()[0].font.includes("NotoSans"), page.glyphs()[0].font);
});

suite.test([":first-child", ":lang", ":link"], "pseudo-classes of CSS 2.1 are supported on SVG content", (runner) => {
    const body = "<rect y=\"0\" width=\"20\" height=\"20\"/><rect y=\"30\" width=\"20\" height=\"20\" lang=\"fr\"/>"
        + "<a href=\"https://example.com/\"><rect y=\"60\" width=\"20\" height=\"20\"/></a>";
    const css = "rect:first-child { fill: red } svg > rect:lang(fr) { fill: blue } a:link rect { fill: green }";
    const page = styled.page(runner, body, css);
    styled.colorAt(page, 10, 10, RED, ":first-child");
    styled.colorAt(page, 10, 40, BLUE, ":lang");
    styled.colorAt(page, 10, 70, GREEN, ":link");
});

suite.test([":hover", ":active", ":focus", ":visited"], "never match in printed output", (runner) => {
    const body = "<a href=\"https://example.com/\">" + RECT + "</a>";
    const css = "rect:hover, rect:active, rect:focus { fill: red } a:visited rect, a:hover rect, a:focus rect { fill: red }";
    styled.fill(runner, body, BLACK, "no interaction", css);
});
