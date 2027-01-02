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
const CRIMSON = "#dc143c";
const OLIVEDRAB = "#6b8e23";
const POWDERBLUE = "#b0e0e6";
const NS = "xmlns=\"http://www.w3.org/2000/svg\"";

class Painting {
    page(runner, body, css = "", attributes = "width=\"400\" height=\"400\"") {
        const xml = "<r><svg " + NS + " " + attributes + ">" + body + "</svg></r>";
        return runner.render({ xml, css: "svg { display: block } @page { size: 500px 600px } " + css }).page();
    }

    colorAt(page, x, y, expected, message = "color") {
        Expect.color(page.colorAt(x, y), expected, message + " at " + x + "," + y, 0.02);
    }

    samples(page, y, painted, gaps, message) {
        for (const x of painted) {
            this.colorAt(page, x, y, RED, message);
        }
        for (const x of gaps) {
            this.colorAt(page, x, y, WHITE, message);
        }
    }

    nothing(page, color, message) {
        assert.equal(page.fills(color).length + page.strokes(color).length, 0, message);
    }

    opacityOf(record) {
        return record.alpha * record.groupAlpha;
    }

    marker(attributes, content) {
        return "<marker id=\"m\" " + attributes + ">" + content + "</marker>";
    }

    arm(runner, orient, path, property) {
        const marker = this.marker("markerUnits=\"userSpaceOnUse\" markerWidth=\"20\" markerHeight=\"2\" " + orient,
            "<rect width=\"20\" height=\"2\" fill=\"green\"/>");
        return this.page(runner, marker + "<path d=\"" + path + "\" fill=\"none\" " + property + "=\"url(#m)\"/>");
    }

    markerBox(page, x, y, width, height, message) {
        const fills = page.fills(GREEN);
        assert.equal(fills.length, 1, message + ": one marker");
        Expect.box(fills[0].visible, { x, y, width, height }, message, 0.3);
    }

    square(size) {
        return "<rect width=\"" + size + "\" height=\"" + size + "\" fill=\"green\"/>";
    }

    spike(angle) {
        const radians = angle * Math.PI / 180;
        const end = (200 - 100 * Math.cos(radians)) + " " + (100 + 100 * Math.sin(radians));
        return "M 100 100 L 200 100 L " + end;
    }

    beyond(angle, distance) {
        const half = angle * Math.PI / 360;
        return [200 + distance * Math.cos(half), 100 - distance * Math.sin(half)];
    }

    line(attributes, d = "M 0 20 H 400") {
        return "<path d=\"" + d + "\" fill=\"none\" stroke=\"red\" stroke-width=\"6\" " + attributes + "/>";
    }
}

const suite = new SpecSuite("svg2-painting");
const painting = new Painting();

suite.test("paint", "none applies no paint", (runner) => {
    const page = painting.page(runner, "<rect width=\"40\" height=\"40\" fill=\"none\" stroke=\"none\"/>");
    assert.equal(page.fills().length + page.strokes().length, 0);
});

suite.test("paint", "accepts every CSS Color 3 syntax and currentColor", (runner) => {
    const values = [["rgb(255, 0, 0)", RED], ["rgb(100%, 0%, 0%)", RED], ["rgba(0, 0, 255, 1)", BLUE], ["hsl(240, 100%, 50%)", BLUE],
        ["hsla(0, 100%, 50%, 1)", RED], ["powderblue", POWDERBLUE], ["#F00", RED], ["currentColor", GREEN]];
    for (const [value, expected] of values) {
        const page = painting.page(runner, "<rect width=\"40\" height=\"40\" fill=\"" + value + "\" color=\"green\"/>");
        painting.colorAt(page, 20, 20, expected, value);
    }
});

suite.test("paint", "of the spec fallback example uses the server when it exists", (runner) => {
    const rect = "<rect width=\"100\" height=\"100\" fill=\"url(#MyHatch) powderblue\"/>";
    const server = "<linearGradient id=\"MyHatch\"><stop stop-color=\"red\"/></linearGradient>";
    painting.colorAt(painting.page(runner, server + rect), 50, 50, RED, "defined");
    painting.colorAt(painting.page(runner, rect), 50, 50, POWDERBLUE, "missing");
});

suite.test("paint", "falls back when the reference is not a paint server", (runner) => {
    const body = "<rect id=\"r\" width=\"0\" height=\"0\"/><rect width=\"40\" height=\"40\" fill=\"url(#r) blue\"/>"
        + "<rect x=\"50\" width=\"40\" height=\"40\" fill=\"url(#gone) none\"/>"
        + "<rect x=\"100\" width=\"40\" height=\"40\" fill=\"url(#gone)\"/>"
        + "<path d=\"M 0 60 H 100\" stroke=\"url(#gone) green\" stroke-width=\"10\"/>";
    const page = painting.page(runner, body);
    painting.colorAt(page, 20, 20, BLUE, "not a paint server");
    painting.colorAt(page, 70, 20, WHITE, "fallback none");
    painting.colorAt(page, 120, 20, WHITE, "no fallback");
    painting.colorAt(page, 50, 60, GREEN, "stroke fallback");
});

suite.test(["context-fill", "context-stroke"], "paint nothing without a context element", (runner) => {
    const page = painting.page(runner, "<rect width=\"40\" height=\"40\" fill=\"context-fill\" stroke=\"context-stroke\"/>");
    assert.equal(page.fills().length + page.strokes().length, 0);
});

suite.test(["context-stroke", "marker"], "colors the marker of the spec example like each path", (runner) => {
    const body = "<style>path { fill: none; stroke-width: 4px; marker: url(#diamond) }</style>"
        + "<path d=\"M 10,50 v -20 h 40 v -20\" stroke=\"red\"/><path d=\"M 30,70 v -20 h 40 v -20\" stroke=\"green\"/>"
        + "<path d=\"M 50,90 v -20 h 40 v -20\" stroke=\"blue\"/>"
        + "<marker id=\"diamond\" markerWidth=\"12\" markerHeight=\"12\" refX=\"6\" refY=\"6\" markerUnits=\"userSpaceOnUse\">"
        + "<circle cx=\"6\" cy=\"6\" r=\"3\" fill=\"white\" stroke=\"context-stroke\" stroke-width=\"2\"/></marker>";
    const page = painting.page(runner, body, "", "width=\"300\" height=\"300\" viewBox=\"0 0 100 100\"");
    for (const [x, y, color] of [[10, 50, RED], [30, 70, GREEN], [50, 90, BLUE]]) {
        painting.colorAt(page, x * 3, y * 3, WHITE, "inside the circle");
        painting.colorAt(page, (x + 3) * 3, y * 3, color, "circle stroke");
    }
});

suite.test(["context-fill", "context-stroke"], "take the paint of the use element", (runner) => {
    const body = "<defs><g id=\"g\"><rect width=\"40\" height=\"40\" fill=\"context-fill\"/>"
        + "<rect x=\"50\" width=\"40\" height=\"40\" fill=\"context-stroke\"/></g></defs><use href=\"#g\" fill=\"red\" stroke=\"blue\"/>";
    const page = painting.page(runner, body);
    painting.colorAt(page, 20, 20, RED, "context-fill");
    painting.colorAt(page, 70, 20, BLUE, "context-stroke");
});

suite.test("context-fill", "is resolved recursively", (runner) => {
    const body = painting.marker("markerUnits=\"userSpaceOnUse\" markerWidth=\"20\" markerHeight=\"20\"",
        "<rect width=\"20\" height=\"20\" fill=\"context-fill\"/>")
        + "<defs><path id=\"p\" d=\"M 100 100 h 1\" fill=\"context-fill\" marker-start=\"url(#m)\"/></defs><use href=\"#p\" fill=\"green\"/>";
    painting.colorAt(painting.page(runner, body), 110, 110, GREEN, "from the use element");
});

suite.test("context-fill", "keeps a paint server in the coordinate space of the context element", (runner) => {
    const body = "<linearGradient id=\"g\"><stop offset=\"0\" stop-color=\"red\"/><stop offset=\"1\" stop-color=\"blue\"/></linearGradient>"
        + painting.marker("markerUnits=\"userSpaceOnUse\" markerWidth=\"20\" markerHeight=\"20\" refX=\"20\"",
            "<rect width=\"20\" height=\"20\" fill=\"context-fill\"/>")
        + "<path d=\"M 100 0 V 100 H 0 V 0\" fill=\"url(#g)\" marker-start=\"url(#m)\"/>";
    painting.colorAt(painting.page(runner, body), 85, 10, [0.15, 0, 0.85], "continuous with the shape");
});

suite.test("color", "provides currentColor and has no other effect on SVG elements", (runner) => {
    const page = painting.page(runner, "<g color=\"red\"><rect width=\"40\" height=\"40\"/></g>");
    painting.colorAt(page, 20, 20, BLACK, "fill keeps its initial value");
    const inherited = painting.page(runner, "<g fill=\"currentColor\"><rect width=\"40\" height=\"40\"/></g>", "r { color: blue }");
    painting.colorAt(inherited, 20, 20, BLUE, "color of the host document");
});

suite.test("fill", "is initially black, is inherited and applies to shapes and text", (runner) => {
    const body = "<rect width=\"40\" height=\"40\"/><g fill=\"red\"><g><rect x=\"50\" width=\"40\" height=\"40\"/>"
        + "<text y=\"100\" font-family=\"Mono\">A</text></g></g>";
    const page = painting.page(runner, body);
    painting.colorAt(page, 20, 20, BLACK, "initial");
    painting.colorAt(page, 70, 20, RED, "inherited");
    assert.equal(page.glyphs(RED).length, 1, "text is filled");
    assert.equal(page.strokes().length, 0, "stroke is initially none");
});

suite.test("fill", "closes open subpaths for the fill operation only", (runner) => {
    const body = "<polyline points=\"10,10 90,10 90,90\" fill=\"red\" stroke=\"blue\" stroke-width=\"4\"/>"
        + "<path d=\"M 110 10 H 190 V 90\" fill=\"red\"/>";
    const page = painting.page(runner, body);
    painting.colorAt(page, 70, 30, RED, "polyline interior");
    painting.colorAt(page, 170, 30, RED, "path interior");
    painting.colorAt(page, 55, 45, RED, "inside the implied closing edge");
    painting.colorAt(page, 49, 52, WHITE, "the closing line is not stroked");
});

suite.test("fill-rule", "nonzero and evenodd differ on nested subpaths of the same direction", (runner) => {
    const d = "M 0 0 H 90 V 90 H 0 Z M 30 30 H 60 V 60 H 30 Z";
    const cases = [["", RED], ["fill-rule=\"nonzero\"", RED], ["fill-rule=\"evenodd\"", WHITE], ["style=\"fill-rule: evenodd\"", WHITE]];
    for (const [attribute, expected] of cases) {
        const page = painting.page(runner, "<g fill=\"red\"><path d=\"" + d + "\" " + attribute + "/></g>");
        painting.colorAt(page, 45, 45, expected, "centre " + attribute);
        painting.colorAt(page, 10, 10, RED, "ring " + attribute);
    }
});

suite.test("fill-rule", "nonzero leaves a hole for subpaths of opposite direction", (runner) => {
    const d = "M 0 0 H 90 V 90 H 0 Z M 30 30 V 60 H 60 V 30 Z";
    painting.colorAt(painting.page(runner, "<path d=\"" + d + "\" fill=\"red\"/>"), 45, 45, WHITE, "hole");
});

suite.test("fill-rule", "applies to self-intersecting shapes and is inherited", (runner) => {
    const star = "<polygon points=\"100,0 159,181 5,69 195,69 41,181\" fill=\"red\"/>";
    painting.colorAt(painting.page(runner, star), 100, 100, RED, "nonzero centre");
    const even = painting.page(runner, "<g fill-rule=\"evenodd\">" + star + "</g>");
    painting.colorAt(even, 100, 100, WHITE, "evenodd centre");
    painting.colorAt(even, 100, 30, RED, "evenodd point");
});

suite.test(["fill-opacity", "stroke-opacity"], "are initially 1, clamped, inherited and accept percentages", (runner) => {
    const cases = [["", 1], ["0.25", 0.25], ["25%", 0.25], ["2", 1], ["-1", 0]];
    for (const [value, expected] of cases) {
        const attributes = value === "" ? "" : "fill-opacity=\"" + value + "\" stroke-opacity=\"" + value + "\"";
        const body = "<g " + attributes + "><rect x=\"20\" y=\"20\" width=\"40\" height=\"40\" fill=\"red\" stroke=\"blue\" "
            + "stroke-width=\"4\"/></g>";
        const page = painting.page(runner, body);
        for (const record of [...page.fills(RED), ...page.strokes(BLUE)]) {
            Expect.near(painting.opacityOf(record), expected, "opacity " + value, 0.005);
        }
        if (expected > 0) {
            assert.equal(page.fills(RED).length, 1, "fill painted for " + value);
            assert.equal(page.strokes(BLUE).length, 1, "stroke painted for " + value);
        }
    }
});

suite.test(["fill-opacity", "stroke-opacity"], "apply separately to fill and stroke and to text", (runner) => {
    const body = "<rect x=\"20\" y=\"20\" width=\"40\" height=\"40\" fill=\"red\" stroke=\"blue\" fill-opacity=\"0.5\"/>"
        + "<text y=\"100\" font-family=\"Mono\" fill-opacity=\"0.25\">A</text>";
    const page = painting.page(runner, body);
    Expect.near(painting.opacityOf(page.fills(RED)[0]), 0.5, "fill", 0.005);
    Expect.near(painting.opacityOf(page.strokes(BLUE)[0]), 1, "stroke", 0.005);
    Expect.near(painting.opacityOf(page.glyphs()[0]), 0.25, "text", 0.005);
});

suite.test("stroke", "does not paint a subpath made of a moveto alone", (runner) => {
    const body = "<path d=\"M 50 50 M 100 100 h 20\" stroke=\"red\" stroke-width=\"20\" stroke-linecap=\"round\"/>";
    painting.colorAt(painting.page(runner, body), 50, 50, WHITE, "lone moveto");
});

suite.test("stroke", "with a paint server uses the bounding box of the geometry", (runner) => {
    const body = "<linearGradient id=\"g\"><stop offset=\"0\" stop-color=\"red\"/><stop offset=\"1\" stop-color=\"blue\"/></linearGradient>"
        + "<rect x=\"50\" y=\"50\" width=\"100\" height=\"100\" fill=\"none\" stroke=\"url(#g)\" stroke-width=\"40\"/>";
    const page = painting.page(runner, body);
    painting.colorAt(page, 35, 100, RED, "left of the box");
    painting.colorAt(page, 100, 35, [0.5, 0, 0.5], "top");
    painting.colorAt(page, 165, 100, BLUE, "right of the box");
});

suite.test("stroke-width", "is initially 1px and takes numbers, lengths and percentages of the viewport", (runner) => {
    const cases = [["", 1], ["stroke-width=\"10\"", 10], ["stroke-width=\"12pt\"", 16], ["stroke-width=\"5%\"", 20],
        ["style=\"stroke-width: calc(2px + 3px)\"", 5]];
    for (const [attribute, width] of cases) {
        const page = painting.page(runner, "<path d=\"M 0 50 H 100\" stroke=\"red\" " + attribute + "/>");
        Expect.near(page.strokes(RED)[0].lineWidth, width, "width " + attribute, 0.05);
    }
});

suite.test("stroke-width", "is in user units, so it scales with the coordinate system", (runner) => {
    const page = painting.page(runner, "<path d=\"M 0 20 H 100\" stroke=\"red\" stroke-width=\"5\" transform=\"scale(3)\"/>");
    painting.colorAt(page, 100, 66, RED, "scaled width 15");
    painting.colorAt(page, 100, 70, WHITE, "scaled width 15");
});

suite.test("stroke-width", "zero paints no stroke and negative values are invalid", (runner) => {
    const zero = painting.page(runner, "<path d=\"M 0 50 H 100\" stroke=\"red\" stroke-width=\"0\"/>");
    painting.colorAt(zero, 50, 50, WHITE, "zero");
    assert.ok(zero.strokes(RED).every((record) => record.lineWidth > 0), "no zero-width hairline");
    const attribute = painting.page(runner, "<g stroke-width=\"10\"><path d=\"M 0 50 H 100\" stroke=\"red\" stroke-width=\"-4\"/></g>");
    Expect.near(attribute.strokes(RED)[0].lineWidth, 10, "invalid attribute leaves the inherited value", 0.05);
    const css = painting.page(runner, "<path d=\"M 0 50 H 100\" stroke=\"red\" style=\"stroke-width: 8px; stroke-width: -4px\"/>");
    Expect.near(css.strokes(RED)[0].lineWidth, 8, "invalid declaration is dropped", 0.05);
});

suite.test("stroke-linecap", "butt is initial, round adds a half circle and square a half square", (runner) => {
    const body = (cap) => "<path d=\"M 100 100 H 200\" stroke=\"red\" stroke-width=\"20\" " + cap + "/>";
    const cases = [["", WHITE, WHITE], ["stroke-linecap=\"butt\"", WHITE, WHITE], ["stroke-linecap=\"round\"", RED, WHITE],
        ["stroke-linecap=\"square\"", RED, RED]];
    for (const [cap, along, corner] of cases) {
        const page = painting.page(runner, body(cap));
        painting.colorAt(page, 92, 100, along, "start cap " + cap);
        painting.colorAt(page, 208, 100, along, "end cap " + cap);
        painting.colorAt(page, 91, 91.5, corner, "cap corner " + cap);
    }
});

suite.test("stroke-linecap", "square of a zero-length subpath is aligned with the x axis", (runner) => {
    const body = "<path d=\"M 100 100 h 0\" stroke=\"red\" stroke-width=\"20\" stroke-linecap=\"square\"/>";
    const page = painting.page(runner, body);
    painting.colorAt(page, 91, 91, RED, "corner of the square");
    painting.colorAt(page, 100, 87, WHITE, "not rotated");
});

suite.test("stroke-linejoin", "miter is initial and round and bevel cut the corner", (runner) => {
    const body = (join) => "<path d=\"M 50 150 H 150 V 50\" fill=\"none\" stroke=\"red\" stroke-width=\"20\" " + join + "/>";
    const cases = [["", RED, RED], ["stroke-linejoin=\"miter\"", RED, RED], ["stroke-linejoin=\"round\"", WHITE, RED],
        ["stroke-linejoin=\"bevel\"", WHITE, WHITE]];
    for (const [join, tip, inner] of cases) {
        const page = painting.page(runner, body(join));
        painting.colorAt(page, 159, 159, tip, "tip " + join);
        painting.colorAt(page, 156, 156, inner, "corner " + join);
        painting.colorAt(page, 153, 153, RED, "bevel triangle " + join);
    }
});

suite.test("stroke-linejoin", "adds no shape between collinear segments and one where a path turns back", (runner) => {
    const straight = painting.page(runner, "<path d=\"M 50 50 h 50 h 50\" stroke=\"red\" stroke-width=\"20\" stroke-linejoin=\"round\"/>");
    painting.colorAt(straight, 100, 62, WHITE, "nothing added");
    const back = painting.page(runner, "<path d=\"M 50 100 h 100 h -50\" stroke=\"red\" stroke-width=\"20\" stroke-linejoin=\"round\"/>");
    painting.colorAt(back, 158, 100, RED, "round join at the turn");
});

suite.test("stroke-miterlimit", "is initially 4 and converts longer miters to a bevel", (runner) => {
    const draw = (angle, attribute) => painting.page(runner, "<path d=\"" + painting.spike(angle)
        + "\" fill=\"none\" stroke=\"red\" stroke-width=\"20\" " + attribute + "/>");
    painting.colorAt(draw(30, ""), ...painting.beyond(30, 30), RED, "ratio 3.86 is mitred");
    painting.colorAt(draw(28, ""), ...painting.beyond(28, 30), WHITE, "ratio 4.13 is bevelled");
    painting.colorAt(draw(28, "stroke-miterlimit=\"5\""), ...painting.beyond(28, 30), RED, "limit raised");
    painting.colorAt(draw(30, "stroke-miterlimit=\"2\""), ...painting.beyond(30, 30), WHITE, "limit lowered");
});

suite.test("stroke-miterlimit", "below 1 bevels every miter and negative values are ignored", (runner) => {
    const body = (attribute) => "<path d=\"M 50 150 H 150 V 50\" fill=\"none\" stroke=\"red\" stroke-width=\"20\" " + attribute + "/>";
    painting.colorAt(painting.page(runner, body("stroke-miterlimit=\"0.5\"")), 159, 159, WHITE, "below 1");
    painting.colorAt(painting.page(runner, body("style=\"stroke-miterlimit: -1\"")), 159, 159, RED, "negative");
});

suite.test("stroke-dasharray", "accepts comma or space separated numbers, lengths and percentages", (runner) => {
    for (const value of ["20,20", "20 20", "20px, 20px", "15pt 15pt", "5%", "20 , 20"]) {
        const page = painting.page(runner, painting.line("stroke-dasharray=\"" + value + "\""));
        painting.samples(page, 20, [10, 50, 90], [30, 70], value);
    }
    painting.samples(painting.page(runner, painting.line("stroke-dasharray=\"none\"")), 20, [10, 30, 50], [], "none");
});

suite.test("stroke-dasharray", "repeats a list with an odd number of values", (runner) => {
    for (const value of ["50 30 20", "50 30 20 50 30 20"]) {
        const page = painting.page(runner, painting.line("stroke-dasharray=\"" + value + "\""));
        painting.samples(page, 20, [25, 90, 165, 225], [65, 125, 190], value);
    }
});

suite.test("stroke-dasharray", "with a negative value is invalid and with only zeros is solid", (runner) => {
    for (const value of ["20 -5", "-20", "0", "0 0"]) {
        const page = painting.page(runner, painting.line("stroke-dasharray=\"" + value + "\""));
        painting.samples(page, 20, [2, 10, 22, 30, 50, 399], [], value);
    }
    const dropped = painting.page(runner, painting.line("style=\"stroke-dasharray: 20; stroke-dasharray: 5 -5\""));
    painting.samples(dropped, 20, [10, 50], [30], "the invalid declaration is dropped");
});

suite.test("stroke-dasharray", "restarts at the start of each subpath and is inherited", (runner) => {
    const body = "<g stroke-dasharray=\"20\">" + painting.line("", "M 0 20 H 30 M 100 20 H 200") + "</g>";
    painting.samples(painting.page(runner, body), 20, [10, 110, 150], [25, 130], "reset");
});

suite.test("stroke-dasharray", "starts where the element starts", (runner) => {
    const page = painting.page(runner, painting.line("stroke-dasharray=\"30 1000\"", "M 200 20 H 0"));
    painting.samples(page, 20, [190], [10], "from the moveto point");
});

suite.test("stroke-dashoffset", "moves the start into the dash pattern", (runner) => {
    for (const offset of ["0", "15", "15px", "-15", "-45", "75"]) {
        const page = painting.page(runner, painting.line("stroke-dasharray=\"20 10\" stroke-dashoffset=\"" + offset + "\""));
        if (offset === "0") {
            painting.samples(page, 20, [10, 40, 70], [25, 55], offset);
        } else {
            painting.samples(page, 20, [2, 25, 55], [10, 40], offset);
        }
    }
});

suite.test("stroke-dashoffset", "takes percentages of the viewport and is inherited", (runner) => {
    const body = "<g stroke-dashoffset=\"5%\">" + painting.line("stroke-dasharray=\"20\"") + "</g>";
    painting.samples(painting.page(runner, body), 20, [30, 70], [10, 50], "offset 20");
});

suite.test(["stroke-dasharray", "stroke-linecap"], "cap every dash and draw dots for zero-length dashes", (runner) => {
    const square = painting.page(runner, painting.line("stroke-dasharray=\"20\" stroke-linecap=\"square\""));
    painting.samples(square, 20, [22, 38], [30], "square caps");
    const dots = painting.page(runner, painting.line("stroke-dasharray=\"0 40\" stroke-linecap=\"round\""));
    painting.samples(dots, 20, [2, 40, 80], [20, 60], "dots");
});

suite.test(["stroke-dasharray", "stroke-linejoin"], "join the segments that one dash covers", (runner) => {
    const body = "<path d=\"M 50 150 H 150 V 50\" fill=\"none\" stroke=\"red\" stroke-width=\"20\" stroke-dasharray=\"200 10\"/>";
    painting.colorAt(painting.page(runner, body), 159, 159, RED, "mitred inside a dash");
});

suite.test("vector-effect", "non-scaling-stroke computes the stroke in the host coordinate space", (runner) => {
    const line = (effect) => "<path d=\"M 0 25 H 100\" stroke=\"red\" stroke-width=\"2\" transform=\"scale(4)\" " + effect + "/>";
    painting.colorAt(painting.page(runner, line("")), 50, 103, RED, "scaled stroke");
    painting.colorAt(painting.page(runner, line("vector-effect=\"none\"")), 50, 103, RED, "none");
    const fixed = painting.page(runner, line("vector-effect=\"non-scaling-stroke\""));
    painting.colorAt(fixed, 50, 100, RED, "path is still transformed");
    painting.colorAt(fixed, 50, 103, WHITE, "stroke is 2px");
});

suite.test("vector-effect", "non-scaling-stroke ignores non-uniform scaling and viewBox scaling", (runner) => {
    const rect = "<rect x=\"10\" y=\"10\" width=\"20\" height=\"50\" fill=\"none\" stroke=\"red\" stroke-width=\"10\" "
        + "transform=\"scale(4 1)\" vector-effect=\"non-scaling-stroke\"/>";
    const page = painting.page(runner, rect);
    painting.colorAt(page, 43, 30, RED, "left side");
    painting.colorAt(page, 48, 30, WHITE, "left side is 10px wide");
    const scaled = painting.page(runner, "<svg width=\"400\" height=\"400\" viewBox=\"0 0 100 100\"><path d=\"M 0 50 H 100\" "
        + "stroke=\"red\" stroke-width=\"4\" vector-effect=\"non-scaling-stroke\"/></svg>");
    painting.colorAt(scaled, 200, 201, RED, "4px at the host");
    painting.colorAt(scaled, 200, 205, WHITE, "4px at the host");
});

suite.test("vector-effect", "is not inherited", (runner) => {
    const body = "<g vector-effect=\"non-scaling-stroke\" transform=\"scale(4)\">"
        + "<path d=\"M 0 25 H 100\" stroke=\"red\" stroke-width=\"2\"/></g>";
    painting.colorAt(painting.page(runner, body), 50, 103, RED, "child scales its stroke");
});

suite.test(["marker", "display"], "is not rendered directly but stays usable with display none", (runner) => {
    const marker = painting.marker("markerUnits=\"userSpaceOnUse\" markerWidth=\"10\" markerHeight=\"10\" style=\"display: inline\"",
        painting.square(10));
    painting.nothing(painting.page(runner, marker, "marker { display: block !important }"), GREEN, "never rendered");
    const hidden = "<g display=\"none\">" + marker + "</g><path d=\"M 50 50 h 1\" marker-start=\"url(#m)\"/>";
    painting.markerBox(painting.page(runner, hidden), 50, 50, 10, 10, "referenced under display none");
});

suite.test("markerUnits", "strokeWidth is initial and scales by the stroke width", (runner) => {
    const body = (units) => painting.marker(units, painting.square(2))
        + "<path d=\"M 100 100 h 100\" stroke-width=\"10\" marker-start=\"url(#m)\"/>";
    painting.markerBox(painting.page(runner, body("")), 100, 100, 20, 20, "initial");
    painting.markerBox(painting.page(runner, body("markerUnits=\"strokeWidth\"")), 100, 100, 20, 20, "strokeWidth");
    painting.markerBox(painting.page(runner, body("markerUnits=\"userSpaceOnUse\"")), 100, 100, 2, 2, "userSpaceOnUse");
});

suite.test(["markerWidth", "markerHeight"], "are initially 3", (runner) => {
    const body = (units) => painting.marker(units, painting.square(100)) + "<path d=\"M 100 100 h 100\" stroke-width=\"10\" "
        + "marker-start=\"url(#m)\"/>";
    painting.markerBox(painting.page(runner, body("markerUnits=\"userSpaceOnUse\"")), 100, 100, 3, 3, "user units");
    painting.markerBox(painting.page(runner, body("")), 100, 100, 30, 30, "stroke widths");
});

suite.test(["markerWidth", "markerHeight"], "of zero render nothing and negative values are errors", (runner) => {
    for (const size of ["markerWidth=\"0\"", "markerHeight=\"0\"", "markerWidth=\"-1\""]) {
        const body = painting.marker(size, painting.square(2)) + "<path d=\"M 100 100 h 100\" stroke=\"red\" marker-start=\"url(#m)\"/>";
        const page = painting.page(runner, body);
        if (!size.includes("-")) {
            painting.nothing(page, GREEN, size);
        }
        assert.equal(page.strokes(RED).length, 1, "the path is rendered with " + size);
    }
});

suite.test(["refX", "refY"], "put the reference point on the vertex and are initially 0", (runner) => {
    const body = (reference) => painting.marker("markerUnits=\"userSpaceOnUse\" markerWidth=\"20\" markerHeight=\"20\" " + reference,
        painting.square(20)) + "<path d=\"M 100 100 h 1\" marker-start=\"url(#m)\"/>";
    const cases = [["", 100, 100], ["refX=\"5\" refY=\"10\"", 95, 90], ["refX=\"5px\" refY=\"10px\"", 95, 90],
        ["refX=\"left\" refY=\"top\"", 100, 100]];
    for (const [reference, x, y] of cases) {
        painting.markerBox(painting.page(runner, body(reference)), x, y, 20, 20, reference);
    }
});

suite.test(["refX", "refY", "viewBox"], "are in viewBox coordinates and accept percentages and keywords", (runner) => {
    const body = (reference) => painting.marker("markerUnits=\"userSpaceOnUse\" markerWidth=\"20\" markerHeight=\"20\" "
        + "viewBox=\"0 0 10 10\" " + reference, painting.square(10)) + "<path d=\"M 100 100 h 1\" marker-start=\"url(#m)\"/>";
    const cases = [["refX=\"5\" refY=\"5\"", 90, 90], ["refX=\"50%\" refY=\"50%\"", 90, 90], ["refX=\"center\" refY=\"center\"", 90, 90],
        ["refX=\"right\" refY=\"bottom\"", 80, 80], ["refX=\"left\" refY=\"top\"", 100, 100]];
    for (const [reference, x, y] of cases) {
        painting.markerBox(painting.page(runner, body(reference)), x, y, 20, 20, reference);
    }
});

suite.test("orient", "is initially 0 and takes numbers and angles", (runner) => {
    painting.markerBox(painting.arm(runner, "", "M 100 100 V 200", "marker-start"), 100, 100, 20, 2, "initial");
    for (const value of ["90", "90deg", "0.25turn", "100grad", "1.5707963rad", "450"]) {
        const page = painting.arm(runner, "orient=\"" + value + "\"", "M 100 100 h 100", "marker-start");
        painting.markerBox(page, 98, 100, 2, 20, value);
    }
});

suite.test("orient", "auto follows the path direction at its ends", (runner) => {
    painting.markerBox(painting.arm(runner, "orient=\"auto\"", "M 100 100 V 200", "marker-start"), 98, 100, 2, 20, "start");
    painting.markerBox(painting.arm(runner, "orient=\"auto\"", "M 100 100 V 200", "marker-end"), 98, 200, 2, 20, "end");
    painting.markerBox(painting.arm(runner, "orient=\"auto\"", "M 200 100 H 100", "marker-end"), 80, 98, 20, 2, "leftwards");
});

suite.test("orient", "auto-start-reverse turns only the start marker", (runner) => {
    const orient = "orient=\"auto-start-reverse\"";
    painting.markerBox(painting.arm(runner, orient, "M 100 100 V 200", "marker-start"), 100, 80, 2, 20, "start");
    painting.markerBox(painting.arm(runner, orient, "M 100 100 V 200", "marker-end"), 98, 200, 2, 20, "end");
});

suite.test("orient", "auto takes the half way direction at an inner vertex", (runner) => {
    const page = painting.arm(runner, "orient=\"auto\"", "M 0 100 H 100 V 200", "marker-mid");
    painting.colorAt(page, 106.4, 107.8, GREEN, "45 degrees");
});

suite.test("orient", "auto takes the half way direction at the first vertex of a closed subpath", (runner) => {
    const page = painting.arm(runner, "orient=\"auto\"", "M 100 100 H 200 V 200 Z", "marker-start");
    painting.colorAt(page, 104.75, 91.14, GREEN, "between the closing and the first segment");
});

suite.test(["marker-start", "marker-mid", "marker-end"], "place markers on the first, inner and last vertices", (runner) => {
    const marker = (id, color) => "<marker id=\"" + id + "\" markerUnits=\"userSpaceOnUse\" markerWidth=\"6\" markerHeight=\"6\" "
        + "refX=\"3\" refY=\"3\"><rect width=\"6\" height=\"6\" fill=\"" + color + "\"/></marker>";
    const body = marker("a", "red") + marker("b", "green") + marker("c", "blue")
        + "<path d=\"M 10 10 H 100 V 100 H 10 M 10 150 H 100\" fill=\"none\" marker-start=\"url(#a)\" marker-mid=\"url(#b)\" "
        + "marker-end=\"url(#c)\"/>";
    const page = painting.page(runner, body);
    assert.equal(page.fills(RED).length, 1, "start");
    assert.equal(page.fills(GREEN).length, 4, "every other vertex");
    assert.equal(page.fills(BLUE).length, 1, "end");
    painting.colorAt(page, 10, 10, RED);
    painting.colorAt(page, 10, 150, GREEN);
    painting.colorAt(page, 100, 150, BLUE);
    const orders = [page.fills(RED)[0].order, ...page.fills(GREEN).map((fill) => fill.order), page.fills(BLUE)[0].order];
    assert.deepEqual(orders, [...orders].sort((a, b) => a - b), "painted in path order");
});

suite.test("markers", "of closed subpaths are doubled as in the spec figure", (runner) => {
    const marker = (id, color) => "<marker id=\"" + id + "\" markerUnits=\"userSpaceOnUse\" markerWidth=\"2\" markerHeight=\"2\">"
        + "<rect width=\"2\" height=\"2\" fill=\"" + color + "\"/></marker>";
    const body = marker("m1", "red") + marker("m2", "green") + marker("m3", "blue")
        + "<path d=\"M10,10 h10 v10 z m20,0 h10 v10 z m20,0 h10 v10 z\" fill=\"none\" marker-start=\"url(#m1)\" "
        + "marker-mid=\"url(#m2)\" marker-end=\"url(#m3)\"/>";
    const page = painting.page(runner, body);
    assert.equal(page.fills(RED).length, 1);
    assert.equal(page.fills(GREEN).length, 10);
    assert.equal(page.fills(BLUE).length, 1);
});

suite.test("markers", "of shapes other than polyline and path put start and end on the same vertex", (runner) => {
    const marker = painting.marker("markerUnits=\"userSpaceOnUse\" markerWidth=\"6\" markerHeight=\"6\"", painting.square(6));
    const cases = [["<rect x=\"10\" y=\"10\" width=\"50\" height=\"50\"", 5], ["<polygon points=\"10,10 60,10 60,60\"", 4],
        ["<polyline points=\"10,10 60,10 60,60\"", 3], ["<line x1=\"10\" y1=\"10\" x2=\"60\" y2=\"10\"", 2]];
    for (const [shape, count] of cases) {
        const page = painting.page(runner, marker + shape + " fill=\"none\" style=\"marker: url(#m)\"/>");
        assert.equal(page.fills(GREEN).length, count, shape);
    }
});

suite.test("marker properties", "draw nothing for none or an invalid reference and are inherited", (runner) => {
    const marker = painting.marker("markerUnits=\"userSpaceOnUse\" markerWidth=\"6\" markerHeight=\"6\"", painting.square(6));
    const path = "<path d=\"M 10 10 h 50 v 50\" fill=\"none\" stroke=\"red\"/>";
    const inherited = painting.page(runner, marker + "<g marker-mid=\"url(#m)\">" + path + "</g>");
    assert.equal(inherited.fills(GREEN).length, 1, "inherited");
    for (const value of ["none", "url(#gone)", "url(#r)"]) {
        const body = marker + "<rect id=\"r\" width=\"0\" height=\"0\"/><g marker-mid=\"url(#m)\" style=\"marker-mid: " + value + "\">"
            + path + "</g>";
        const page = painting.page(runner, body);
        painting.nothing(page, GREEN, value);
        assert.equal(page.strokes(RED).length, 1, "the path is rendered with " + value);
    }
});

suite.test("marker", "shorthand sets the three longhands", (runner) => {
    const marker = painting.marker("markerUnits=\"userSpaceOnUse\" markerWidth=\"6\" markerHeight=\"6\"", painting.square(6));
    const body = marker + "<path d=\"M 10 10 h 50 v 50\" fill=\"none\"/>";
    assert.equal(painting.page(runner, body, "path { marker: url(#m) }").fills(GREEN).length, 3);
    assert.equal(painting.page(runner, body, "path { marker: url(#m); marker-mid: none }").fills(GREEN).length, 2);
    painting.nothing(painting.page(runner, body, "path { marker-mid: url(#m); marker: none }"), GREEN, "reset by the shorthand");
});

suite.test("marker", "content inherits from its own ancestors and takes CSS rules", (runner) => {
    const marker = "<g fill=\"green\">" + painting.marker("markerUnits=\"userSpaceOnUse\" markerWidth=\"20\" markerHeight=\"20\"",
        "<rect width=\"10\" height=\"10\"/><rect class=\"s\" x=\"10\" width=\"10\" height=\"10\"/>") + "</g>";
    const body = marker + "<g fill=\"blue\"><path d=\"M 100 100 h 1\" fill=\"red\" marker-start=\"url(#m)\"/></g>";
    const page = painting.page(runner, body, ".s { fill: blue }");
    painting.colorAt(page, 105, 105, GREEN, "inherited from the marker ancestors");
    painting.colorAt(page, 115, 105, BLUE, "style rule");
});

suite.test("marker", "of the spec arrowhead example follows each path in its color", (runner) => {
    const body = "<defs><marker id=\"Triangle\" viewBox=\"0 0 10 10\" refX=\"1\" refY=\"5\" markerUnits=\"strokeWidth\" "
        + "markerWidth=\"4\" markerHeight=\"3\" orient=\"auto\"><path d=\"M 0 0 L 10 5 L 0 10 z\" fill=\"context-stroke\"/></marker></defs>"
        + "<g fill=\"none\" stroke-width=\"10\" marker-end=\"url(#Triangle)\">"
        + "<path stroke=\"crimson\" d=\"M 100,75 C 125,50 150,50 175,75\"/>"
        + "<path stroke=\"olivedrab\" d=\"M 175,125 C 150,150 125,150 100,125\"/></g>";
    const page = painting.page(runner, body, "", "width=\"275\" height=\"200\" viewBox=\"0 0 275 200\"");
    painting.colorAt(page, 187, 87, CRIMSON, "first arrowhead");
    painting.colorAt(page, 88, 113, OLIVEDRAB, "second arrowhead");
});

suite.test("marker", "of the spec rendering example is placed, rotated and scaled by the rules", (runner) => {
    const body = "<defs><marker id=\"Triangle\" viewBox=\"0 0 10 10\" refX=\"0\" refY=\"5\" markerUnits=\"strokeWidth\" "
        + "markerWidth=\"4\" markerHeight=\"3\" orient=\"auto\"><path d=\"M 0 0 L 10 5 L 0 10 z\"/></marker></defs>"
        + "<path d=\"M 1000 750 L 2000 750 L 2500 1250\" fill=\"none\" stroke=\"black\" stroke-width=\"100\" marker-end=\"url(#Triangle)\"/>";
    const page = painting.page(runner, body, "", "width=\"400\" height=\"200\" viewBox=\"0 0 4000 2000\"");
    painting.colorAt(page, 257, 132, BLACK, "inside the arrowhead");
    painting.colorAt(page, 245.8, 135.6, BLACK, "wide base of the arrowhead");
});

suite.test(["marker", "vector-effect"], "sized by strokeWidth does not scale with a non-scaling stroke", (runner) => {
    const body = painting.marker("", painting.square(2))
        + "<path d=\"M 25 25 h 100\" stroke-width=\"2\" transform=\"scale(4)\" vector-effect=\"non-scaling-stroke\" marker-start=\"url(#m)\"/>";
    painting.markerBox(painting.page(runner, body), 100, 100, 4, 4, "marker size");
});

suite.test("paint-order", "paints the keywords in order and the omitted operations last", (runner) => {
    const marker = painting.marker("markerUnits=\"userSpaceOnUse\" markerWidth=\"6\" markerHeight=\"6\"", painting.square(6));
    const cases = {
        "normal": "fsm", "fill": "fsm", "stroke": "sfm", "markers": "mfs", "stroke fill": "sfm", "stroke markers": "smf",
        "markers stroke": "msf", "fill markers": "fms", "markers fill stroke": "mfs", "stroke fill markers": "sfm"
    };
    for (const [value, expected] of Object.entries(cases)) {
        const body = marker + "<g paint-order=\"" + value + "\"><path d=\"M 10 10 h 100 v 100\" fill=\"red\" stroke=\"blue\" "
            + "marker-start=\"url(#m)\"/></g>";
        const page = painting.page(runner, body);
        const operations = [["f", page.fills(RED)[0]], ["s", page.strokes(BLUE)[0]], ["m", page.fills(GREEN)[0]]];
        const found = operations.sort((a, b) => a[1].order - b[1].order).map((operation) => operation[0]).join("");
        assert.equal(found, expected, value);
    }
});

suite.test("paint-order", "stroke paints the fill of text over its stroke", (runner) => {
    const text = (order) => "<text y=\"100\" font-family=\"Mono\" font-size=\"80\" fill=\"red\" stroke=\"blue\" "
        + "stroke-width=\"6\" style=\"paint-order: " + order + "\">A</text>";
    const last = painting.page(runner, text("stroke")).glyphs().pop();
    assert.equal(last.mode, 0, "the last operation fills without stroking");
    const normal = painting.page(runner, text("normal")).glyphs().pop();
    assert.ok(normal.mode === 1 || normal.mode === 2, "the stroke comes last in the normal order");
});

suite.test("color-interpolation", "is sRGB initially and linearRGB interpolates in linear light", (runner) => {
    const gradient = (attribute) => "<linearGradient id=\"g\" " + attribute + "><stop offset=\"0\" stop-color=\"black\"/>"
        + "<stop offset=\"1\" stop-color=\"white\"/></linearGradient><rect width=\"100\" height=\"100\" fill=\"url(#g)\"/>";
    for (const attribute of ["", "color-interpolation=\"sRGB\""]) {
        painting.colorAt(painting.page(runner, gradient(attribute)), 50, 50, [0.5, 0.5, 0.5], "sRGB " + attribute);
    }
    const linear = painting.page(runner, gradient("color-interpolation=\"linearRGB\""));
    Expect.color(linear.colorAt(50, 50), [0.735, 0.735, 0.735], "linearRGB midpoint", 0.03);
    Expect.color(linear.colorAt(25, 50), [0.537, 0.537, 0.537], "linearRGB quarter", 0.03);
});

suite.test("color-interpolation", "of the directly referenced gradient is used with href", (runner) => {
    const body = "<linearGradient id=\"t\" color-interpolation=\"sRGB\"><stop offset=\"0\" stop-color=\"black\"/>"
        + "<stop offset=\"1\" stop-color=\"white\"/></linearGradient>"
        + "<linearGradient id=\"g\" href=\"#t\" color-interpolation=\"linearRGB\"/><rect width=\"100\" height=\"100\" fill=\"url(#g)\"/>";
    Expect.color(painting.page(runner, body).colorAt(50, 50), [0.735, 0.735, 0.735], "linearRGB", 0.03);
});

suite.test(["shape-rendering", "text-rendering", "image-rendering", "will-change"], "are hints that keep the geometry", (runner) => {
    const css = ["shape-rendering: auto", "shape-rendering: optimizeSpeed", "shape-rendering: crispEdges",
        "shape-rendering: geometricPrecision", "text-rendering: optimizeSpeed", "text-rendering: optimizeLegibility",
        "text-rendering: geometricPrecision", "image-rendering: optimizeQuality", "image-rendering: optimizeSpeed",
        "will-change: transform", "will-change: scroll-position"];
    for (const declaration of css) {
        const body = "<g style=\"" + declaration + "\"><rect x=\"10.3\" y=\"10.7\" width=\"40.4\" height=\"40.6\" fill=\"red\"/>"
            + "<text y=\"100\" font-family=\"Mono\" font-size=\"20\">AB</text></g>";
        const page = painting.page(runner, body);
        Expect.box(page.box(RED), { x: 10.3, y: 10.7, width: 40.4, height: 40.6 }, declaration, 0.05);
        Expect.near(page.glyphs()[1].x, 12, declaration, 0.05);
    }
});
