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
const NS = "xmlns=\"http://www.w3.org/2000/svg\"";
const BOX = "<rect width=\"40\" height=\"40\" fill=\"red\"/>";

class Painting {
    page(runner, body, css = "", attributes = "width=\"300\" height=\"200\"") {
        const xml = "<r><svg " + NS + " " + attributes + ">" + body + "</svg></r>";
        return runner.render({ xml, css: "svg { display: block } @page { size: 500px 600px } " + css }).page();
    }

    colorAt(page, x, y, expected, message) {
        Expect.color(page.colorAt(x, y), expected, message + " at " + x + "," + y);
    }

    only(page, color, message) {
        const fills = page.fills(color);
        assert.equal(fills.length, 1, message + ": shapes filled with " + color);
        return fills[0];
    }

    nothing(page, message) {
        assert.equal(page.fills(RED).length + page.strokes(RED).length, 0, message);
    }

    opacity(record) {
        return record.alpha * record.groupAlpha;
    }

    at(page, color, x, y) {
        const found = page.fills(color).filter((record) => Math.abs((record.box.x0 + record.box.x1) / 2 - x) < 0.5
            && Math.abs((record.box.y0 + record.box.y1) / 2 - y) < 0.5);
        assert.equal(found.length, 1, "one " + color + " shape centred at " + x + "," + y);
        return found[0];
    }
}

const suite = new SpecSuite("svg2-render");
const painting = new Painting();

suite.test("never-rendered elements", "are not rendered whatever their display value", (runner) => {
    const containers = ["clipPath", "defs", "marker", "mask", "pattern", "symbol"];
    const body = containers.map((name) => "<" + name + ">" + BOX + "</" + name + ">").join("")
        + "<desc>" + BOX + "</desc><title>" + BOX + "</title><metadata>" + BOX + "</metadata>"
        + "<linearGradient>" + BOX + "</linearGradient><radialGradient>" + BOX + "</radialGradient><script>" + BOX + "</script>";
    const css = "clipPath, defs, marker, mask, pattern, symbol, desc, title, metadata, linearGradient, radialGradient, script "
        + "{ display: inline !important }";
    painting.nothing(painting.page(runner, body, css), "never rendered");
});

suite.test("display", "none removes the element and its descendants, and is not inherited", (runner) => {
    const body = "<g display=\"none\"><rect width=\"40\" height=\"40\" fill=\"red\" display=\"inline\"/></g>"
        + "<rect width=\"40\" height=\"40\" fill=\"red\" style=\"display: none\"/>";
    painting.nothing(painting.page(runner, body), "display none");
});

suite.test("display", "values other than none render the element as normal", (runner) => {
    for (const value of ["inline", "block", "table-cell", "list-item", "flex"]) {
        const page = painting.page(runner, "<g style=\"display: " + value + "\">" + BOX + "</g>");
        painting.colorAt(page, 20, 20, RED, value);
    }
});

suite.test("display", "none on a graphical effect element or its ancestor does not alter the effect", (runner) => {
    const body = "<g display=\"none\"><linearGradient id=\"g\" display=\"none\"><stop stop-color=\"red\"/></linearGradient>"
        + "<clipPath id=\"c\" style=\"display: none\"><rect width=\"20\" height=\"40\"/></clipPath></g>"
        + "<rect width=\"40\" height=\"40\" fill=\"url(#g)\" clip-path=\"url(#c)\"/>";
    const page = painting.page(runner, body);
    painting.colorAt(page, 10, 20, RED, "gradient and clip path work");
    painting.colorAt(page, 30, 20, WHITE, "clipped away");
});

suite.test("display", "none on a child of a graphical effect element excludes that subtree", (runner) => {
    const body = "<clipPath id=\"c\"><rect width=\"20\" height=\"40\"/><rect x=\"20\" width=\"20\" height=\"40\" display=\"none\"/></clipPath>"
        + "<rect width=\"40\" height=\"40\" fill=\"red\" clip-path=\"url(#c)\"/>";
    const page = painting.page(runner, body);
    painting.colorAt(page, 10, 20, RED, "visible child clips");
    painting.colorAt(page, 30, 20, WHITE, "hidden child does not contribute");
});

suite.test("display", "has its normal effect on elements re-used by use", (runner) => {
    const body = "<defs><rect id=\"b\" width=\"40\" height=\"40\" fill=\"red\" display=\"none\"/></defs><use href=\"#b\"/>";
    painting.nothing(painting.page(runner, body), "shadow element with display none");
});

suite.test("visibility", "hidden and collapse leave graphics elements unpainted", (runner) => {
    for (const value of ["hidden", "collapse"]) {
        const page = painting.page(runner, "<rect width=\"40\" height=\"40\" fill=\"red\" stroke=\"red\" visibility=\"" + value + "\"/>");
        painting.nothing(page, value);
    }
});

suite.test("visibility", "is inherited, so a visible descendant of a hidden container is painted", (runner) => {
    const body = "<g visibility=\"hidden\">" + BOX + "<rect x=\"50\" width=\"40\" height=\"40\" fill=\"red\" visibility=\"visible\"/></g>";
    const page = painting.page(runner, body);
    painting.colorAt(page, 20, 20, WHITE, "inherits hidden");
    painting.colorAt(page, 70, 20, RED, "visible");
});

suite.test("visibility", "on use affects the content that inherits it", (runner) => {
    const body = "<defs><rect id=\"b\" width=\"40\" height=\"40\" fill=\"red\"/></defs><use href=\"#b\" visibility=\"hidden\"/>";
    painting.nothing(painting.page(runner, body), "inherited by the shadow tree");
});

suite.test(["visibility", "display"], "hidden elements contribute to the bounding box and elements not rendered do not", (runner) => {
    const clip = "<clipPath id=\"c\" clipPathUnits=\"objectBoundingBox\"><rect width=\"0.5\" height=\"1\"/></clipPath>";
    const second = (attribute) => clip + "<g clip-path=\"url(#c)\">" + BOX
        + "<rect x=\"80\" width=\"40\" height=\"40\" fill=\"blue\" " + attribute + "/></g>";
    painting.colorAt(painting.page(runner, second("visibility=\"hidden\"")), 30, 20, RED, "box is 120 wide");
    painting.colorAt(painting.page(runner, second("display=\"none\"")), 30, 20, WHITE, "box is 40 wide");
});

suite.test("painters model", "paints elements in document order", (runner) => {
    const body = BOX + "<rect x=\"20\" width=\"40\" height=\"40\" fill=\"blue\"/><rect x=\"30\" width=\"40\" height=\"40\" fill=\"green\"/>";
    const page = painting.page(runner, body);
    painting.colorAt(page, 10, 20, RED, "first");
    painting.colorAt(page, 25, 20, BLUE, "second over first");
    painting.colorAt(page, 35, 20, GREEN, "third over both");
});

suite.test("z-index", "does not reorder SVG elements, which stack in tree order", (runner) => {
    const body = BOX + "<rect x=\"20\" width=\"40\" height=\"40\" fill=\"blue\"/>";
    const page = painting.page(runner, body, "rect:first-child { z-index: 10; position: relative }");
    painting.colorAt(page, 30, 20, BLUE, "tree order");
});

suite.test("stacking order", "paints the background and border of the svg element before its descendants", (runner) => {
    const page = painting.page(runner, BOX, "svg { background: blue; border: 10px solid green }");
    painting.colorAt(page, 5, 5, GREEN, "border");
    painting.colorAt(page, 100, 100, BLUE, "background");
    painting.colorAt(page, 30, 30, RED, "content above the background");
});

suite.test("parent compositing", "keeps the transparency of an SVG fragment over its parent", (runner) => {
    const page = painting.page(runner, BOX, "r { background: blue }");
    painting.colorAt(page, 100, 100, BLUE, "parent shows through");
});

suite.test("svg", "always creates an isolated group", (runner) => {
    const body = "<rect width=\"40\" height=\"40\" fill=\"red\" style=\"mix-blend-mode: multiply\"/>";
    const fill = painting.only(painting.page(runner, body, "r { background: blue }"), RED, "blended rectangle");
    assert.ok(fill.groups.some((group) => group.isolated), "painted inside an isolated group");
});

suite.test("use", "forms a non-isolated group", (runner) => {
    const body = "<defs><rect id=\"b\" width=\"40\" height=\"40\" fill=\"red\" style=\"mix-blend-mode: multiply\"/></defs>"
        + "<rect width=\"40\" height=\"40\" fill=\"blue\"/><use href=\"#b\"/>";
    const fill = painting.only(painting.page(runner, body), RED, "re-used rectangle");
    assert.equal(fill.blend, "Multiply");
    assert.ok(fill.groups.filter((group) => group.isolated).length <= 1, "only the group of the svg element is isolated");
});

suite.test("opacity", "of the spec example applies to objects and to groups as a whole", (runner) => {
    const pair = (x, first, second, group) => "<g opacity=\"" + group + "\">"
        + "<circle cx=\"" + (x - 17.5) + "\" cy=\"250\" r=\"50\" fill=\"" + first[0] + "\" opacity=\"" + first[1] + "\"/>"
        + "<circle cx=\"" + (x + 17.5) + "\" cy=\"250\" r=\"50\" fill=\"" + second[0] + "\" opacity=\"" + second[1] + "\"/></g>";
    const body = "<rect x=\"100\" y=\"100\" width=\"1000\" height=\"150\" fill=\"blue\"/>"
        + [1, 0.8, 0.6, 0.4, 0.2].map((value, i) =>
            "<circle cx=\"" + (200 + 200 * i) + "\" cy=\"100\" r=\"50\" fill=\"red\" opacity=\"" + value + "\"/>").join("")
        + pair(200, ["red", 1], ["green", 1], 1) + pair(400, ["red", 1], ["green", 1], 0.5)
        + pair(600, ["red", 0.5], ["green", 0.5], 1) + pair(1000, ["red", 0.5], ["green", 0.5], 0.5);
    const page = painting.page(runner, body, "", "width=\"600\" height=\"175\" viewBox=\"0 0 1200 350\"");
    [1, 0.8, 0.6, 0.4, 0.2].forEach((value, i) => {
        Expect.near(painting.opacity(painting.at(page, RED, 100 + 100 * i, 50)), value, "object opacity " + value, 0.005);
    });
    const grouped = painting.at(page, RED, (400 - 17.5) / 2, 125);
    Expect.near(grouped.alpha, 1, "the circle stays opaque inside its group", 0.005);
    Expect.near(grouped.groupAlpha, 0.5, "the group is composited at half opacity", 0.005);
    assert.ok(grouped.groups.some((group) => group.isolated && group.alpha === 0.5), "group opacity isolates");
    const single = painting.at(page, GREEN, (600 + 17.5) / 2, 125);
    Expect.near(painting.opacity(single), 0.5, "third group", 0.005);
    const both = painting.at(page, RED, (1000 - 17.5) / 2, 125);
    Expect.near(painting.opacity(both), 0.25, "opacities multiply", 0.005);
});

suite.test("opacity", "composites the fill and stroke of a shape together", (runner) => {
    const body = "<rect x=\"10\" y=\"10\" width=\"40\" height=\"40\" fill=\"red\" stroke=\"blue\" stroke-width=\"8\" opacity=\"0.5\"/>";
    const page = painting.page(runner, body);
    for (const record of [page.fills(RED)[0], page.strokes(BLUE)[0]]) {
        Expect.near(record.alpha, 1, "opaque within the group", 0.005);
        Expect.near(record.groupAlpha, 0.5, "group at half opacity", 0.005);
    }
});

suite.test("opacity", "applies to svg, g, a, switch, use and symbol, and is not inherited", (runner) => {
    const elements = [
        "<svg opacity=\"0.5\" width=\"40\" height=\"40\">" + BOX + "</svg>",
        "<g opacity=\"0.5\"><g>" + BOX + "</g></g>",
        "<a href=\"https://example.com/\" opacity=\"0.5\">" + BOX + "</a>",
        "<switch opacity=\"0.5\">" + BOX + "</switch>",
        "<defs><g id=\"b\">" + BOX + "</g></defs><use href=\"#b\" opacity=\"0.5\"/>",
        "<symbol id=\"s\" opacity=\"0.5\">" + BOX + "</symbol><use href=\"#s\" width=\"40\" height=\"40\"/>"
    ];
    for (const element of elements) {
        const fill = painting.only(painting.page(runner, element), RED, element);
        Expect.near(painting.opacity(fill), 0.5, element, 0.005);
    }
});

suite.test(["opacity", "marker"], "applies to marker and to text", (runner) => {
    const body = "<marker id=\"m\" markerUnits=\"userSpaceOnUse\" markerWidth=\"40\" markerHeight=\"40\" opacity=\"0.5\">" + BOX + "</marker>"
        + "<path d=\"M 0 0 h 1\" marker-start=\"url(#m)\"/><text y=\"100\" font-family=\"Mono\" opacity=\"0.5\">A</text>";
    const page = painting.page(runner, body);
    Expect.near(painting.opacity(page.fills(RED)[0]), 0.5, "marker content", 0.005);
    const glyph = page.glyphs()[0];
    Expect.near(glyph.alpha * glyph.groupAlpha, 0.5, "text", 0.005);
});

suite.test(["paint-order", "markers"], "paint fill, then stroke, then markers from the start of the shape to its end", (runner) => {
    const body = "<marker id=\"m\" markerUnits=\"userSpaceOnUse\" markerWidth=\"6\" markerHeight=\"6\"><rect width=\"6\" height=\"6\" fill=\"green\"/></marker>"
        + "<path d=\"M 10 10 L 100 10 L 100 100\" fill=\"red\" stroke=\"blue\" marker-start=\"url(#m)\" marker-mid=\"url(#m)\" "
        + "marker-end=\"url(#m)\"/><rect x=\"200\" width=\"10\" height=\"10\" fill=\"black\"/>";
    const page = painting.page(runner, body);
    const fill = page.fills(RED)[0];
    const stroke = page.strokes(BLUE)[0];
    const markers = page.fills(GREEN);
    assert.equal(markers.length, 3);
    assert.ok(fill.order < stroke.order && stroke.order < markers[0].order, "fill, stroke, markers");
    assert.ok(markers[2].order < page.fills("#000000")[0].order, "markers belong just after their shape");
    assert.deepEqual(markers.map((marker) => [Math.round(marker.box.x0), Math.round(marker.box.y0)]), [[10, 10], [100, 10], [100, 100]]);
});

suite.test("markers", "are not applied to text", (runner) => {
    const body = "<marker id=\"m\" markerWidth=\"6\" markerHeight=\"6\"><rect width=\"6\" height=\"6\" fill=\"red\"/></marker>"
        + "<text y=\"40\" font-family=\"Mono\" marker-start=\"url(#m)\" marker-end=\"url(#m)\">AB</text>";
    painting.nothing(painting.page(runner, body), "no markers on text");
});

suite.test("overflow", "of an inner svg clips for hidden and scroll and not for visible and auto", (runner) => {
    const cases = [["hidden", WHITE], ["scroll", WHITE], ["visible", RED], ["auto", RED]];
    for (const [value, expected] of cases) {
        const body = "<svg width=\"30\" height=\"30\" style=\"overflow: " + value + "\"><rect width=\"80\" height=\"20\" fill=\"red\"/></svg>";
        painting.colorAt(painting.page(runner, body), 50, 10, expected, value);
    }
});

suite.test("overflow", "is visible on the root svg of an SVG document unless set to hidden", (runner) => {
    const xml = "<svg " + NS + " width=\"100\" height=\"100\"><rect width=\"300\" height=\"20\" fill=\"red\"/></svg>";
    const shown = runner.render({ xml, css: "" }).page();
    painting.colorAt(shown, 200, 10, RED, "initial value");
    const hidden = runner.render({ xml, css: "svg { overflow: hidden }" }).page();
    painting.colorAt(hidden, 200, 10, WHITE, "hidden");
});

suite.test(["overflow", "foreignObject"], "hides foreignObject overflow unless set to visible or auto", (runner) => {
    const cases = [["", WHITE], ["overflow: visible", RED], ["overflow: auto", RED], ["overflow: scroll", WHITE]];
    for (const [style, expected] of cases) {
        const body = "<foreignObject width=\"30\" height=\"30\" style=\"" + style + "\">"
            + "<div xmlns=\"http://www.w3.org/1999/xhtml\" class=\"wide\"></div></foreignObject>";
        const page = painting.page(runner, body, ".wide { display: block; width: 80px; height: 20px; background: red }");
        painting.colorAt(page, 50, 10, expected, "foreignObject " + style);
    }
});

suite.test("overflow", "visible or auto on symbol and marker removes their clip", (runner) => {
    for (const value of ["visible", "auto"]) {
        const body = "<symbol id=\"s\" style=\"overflow: " + value + "\"><rect width=\"80\" height=\"10\" fill=\"red\"/></symbol>"
            + "<use href=\"#s\" width=\"20\" height=\"20\"/>"
            + "<marker id=\"m\" markerUnits=\"userSpaceOnUse\" markerWidth=\"10\" markerHeight=\"10\" style=\"overflow: " + value + "\">"
            + "<rect width=\"80\" height=\"10\" fill=\"green\"/></marker><path d=\"M 0 30 h 1\" marker-start=\"url(#m)\"/>";
        const page = painting.page(runner, body);
        painting.colorAt(page, 40, 5, RED, "symbol " + value);
        painting.colorAt(page, 40, 35, GREEN, "marker " + value);
    }
});

suite.test("clip", "clips an element that establishes a viewport", (runner) => {
    const body = "<svg width=\"100\" height=\"100\"><rect width=\"100\" height=\"100\" fill=\"red\"/></svg>";
    const page = painting.page(runner, body, "svg svg { clip: rect(10px, 60px, 60px, 10px) }");
    painting.colorAt(page, 30, 30, RED, "inside the clip rectangle");
    painting.colorAt(page, 80, 80, WHITE, "outside the clip rectangle");
    painting.colorAt(page, 5, 5, WHITE, "above and left of it");
});
