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
const SQUARE = "M 0 0 H 40 V 40 H 0 Z";

class Paths {
    page(runner, body, css = "", attributes = "width=\"400\" height=\"400\"") {
        const xml = "<r><svg " + NS + " " + attributes + ">" + body + "</svg></r>";
        return runner.render({ xml, css: "svg { display: block } @page { size: 500px 600px } " + css }).page();
    }

    draw(runner, d, extra = "") {
        return this.page(runner, "<path d=\"" + d + "\" fill=\"none\" stroke=\"red\" " + extra + "/>");
    }

    polylines(page) {
        const strokes = page.strokes(RED);
        assert.ok(strokes.length > 0, "something is stroked");
        return strokes.flatMap((record) => page.flatten(record.segments));
    }

    distance(polylines, x, y) {
        let best = Infinity;
        for (const polyline of polylines) {
            for (let i = 0; i + 1 < polyline.length; i++) {
                const [ax, ay] = polyline[i];
                const [bx, by] = polyline[i + 1];
                const dx = bx - ax;
                const dy = by - ay;
                const square = dx * dx + dy * dy;
                const t = square === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / square));
                best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
            }
        }
        return best;
    }

    passes(page, x, y, message = "path") {
        const distance = this.distance(this.polylines(page), x, y);
        assert.ok(distance <= 0.6, message + ": passes through " + x + "," + y + ", nearest " + distance);
    }

    same(runner, first, second) {
        const one = this.polylines(this.draw(runner, first));
        const two = this.polylines(this.draw(runner, second));
        for (const [from, to] of [[one, two], [two, one]]) {
            for (const [x, y] of from.flat()) {
                assert.ok(this.distance(to, x, y) <= 0.3, first + " and " + second + " differ at " + x + "," + y);
            }
        }
    }

    vertices(page) {
        const round = (value) => Math.round(value * 10) / 10;
        return page.strokes(RED).flatMap((record) => record.segments).map((segment) => {
            if (segment.op === "h") {
                return "Z";
            }
            const [x, y] = segment.points[segment.points.length - 1];
            return segment.op.toUpperCase() + " " + round(x) + "," + round(y);
        });
    }

    shape(runner, d, expected) {
        assert.deepEqual(this.vertices(this.draw(runner, d)), expected, d);
    }

    nothing(page, message) {
        assert.equal(page.fills(RED).length + page.strokes(RED).length, 0, message);
    }

    colorAt(page, x, y, expected, message) {
        Expect.color(page.colorAt(x, y), expected, message + " at " + x + "," + y);
    }

    dashes(page, y, painted, gaps, message) {
        for (const x of painted) {
            this.colorAt(page, x, y, RED, message);
        }
        for (const x of gaps) {
            this.colorAt(page, x, y, WHITE, message);
        }
    }

    dashed(runner, element, css = "") {
        return this.page(runner, element, "path, line, rect, polyline, polygon, circle, ellipse "
            + "{ stroke: red; stroke-width: 6px; fill: none } " + css);
    }
}

const suite = new SpecSuite("svg2-paths");
const paths = new Paths();

suite.test("path", "draws the triangle of example triangle01", (runner) => {
    const body = "<rect x=\"1\" y=\"1\" width=\"398\" height=\"398\" fill=\"none\" stroke=\"blue\"/>"
        + "<path d=\"M 100 100 L 300 100 L 200 300 z\" fill=\"red\" stroke=\"blue\" stroke-width=\"3\"/>";
    const page = paths.page(runner, body);
    paths.colorAt(page, 200, 150, RED, "inside");
    paths.colorAt(page, 120, 250, WHITE, "outside");
    paths.colorAt(page, 200, 100, BLUE, "top side");
    paths.colorAt(page, 150, 200, BLUE, "closing side");
});

suite.test("d", "is a presentation attribute overridden by a style sheet and by the style attribute", (runner) => {
    const element = "<path d=\"M 0 0 H 10 V 10 Z\" fill=\"red\"/>";
    paths.colorAt(paths.page(runner, element, "path { d: \"" + SQUARE + "\" }"), 20, 30, RED, "style sheet");
    const styled = "<path style=\"d: '" + SQUARE + "'\" d=\"M 0 0 Z\" fill=\"red\"/>";
    paths.colorAt(paths.page(runner, styled), 20, 30, RED, "style attribute");
    const none = paths.page(runner, "<path d=\"" + SQUARE + "\" fill=\"red\" stroke=\"red\"/>", "path { d: none }");
    paths.nothing(none, "d none in a style sheet");
});

suite.test("d", "none, an empty string or a string without valid commands render nothing", (runner) => {
    for (const attribute of ["", "d=\"none\"", "d=\"\"", "d=\"  \"", "d=\"L 10 10 H 40\"", "d=\"10 10\""]) {
        const page = paths.page(runner, "<path " + attribute + " fill=\"red\" stroke=\"red\"/>");
        paths.nothing(page, "path " + attribute);
    }
});

suite.test("d", "is not inherited and applies only to path", (runner) => {
    paths.nothing(paths.page(runner, "<g style=\"d: '" + SQUARE + "'\"><path fill=\"red\"/></g>"), "not inherited");
    const page = paths.page(runner, "<rect width=\"10\" height=\"10\" fill=\"red\" style=\"d: '" + SQUARE + "'\"/>");
    paths.colorAt(page, 5, 5, RED, "rect keeps its geometry");
    paths.colorAt(page, 20, 30, WHITE, "rect keeps its geometry");
});

suite.test("d", "none does not contribute to the bounding box of the ancestors", (runner) => {
    const body = "<clipPath id=\"c\" clipPathUnits=\"objectBoundingBox\"><rect width=\"0.5\" height=\"1\"/></clipPath>"
        + "<g clip-path=\"url(#c)\"><rect width=\"40\" height=\"40\" fill=\"red\"/><path d=\"none\"/></g>";
    const page = paths.page(runner, body);
    paths.colorAt(page, 10, 20, RED, "half of the rectangle");
    paths.colorAt(page, 30, 20, WHITE, "half of the rectangle");
});

suite.test("path data", "may contain newlines and tabs and omit superfluous separators", (runner) => {
    paths.shape(runner, "M 100 100\nL\t200 200", ["M 100,100", "L 200,200"]);
    paths.shape(runner, "M100 100L200 200", ["M 100,100", "L 200,200"]);
    paths.shape(runner, "  M100,100L200,200  ", ["M 100,100", "L 200,200"]);
});

suite.test("path data", "may omit a command letter that repeats the previous one", (runner) => {
    const expected = ["M 100,200", "L 200,100", "L 50,20"];
    paths.shape(runner, "M 100 200 L 200 100 L 50 20", expected);
    paths.shape(runner, "M 100 200 L 200 100 50 20", expected);
});

suite.test("path data grammar", "consumes as much of each number as possible", (runner) => {
    paths.shape(runner, "M 100-20 L 0 0", ["M 100,-20", "L 0,0"]);
    paths.shape(runner, "M 0.6.5 L 10 10", ["M 0.6,0.5", "L 10,10"]);
    paths.shape(runner, "M+10+20L1e2 2E+2l-5e-0.5.5.5", ["M 10,20", "L 100,200", "L 95,200.5", "L 95.5,201"]);
});

suite.test("path data grammar", "accepts exponents, signs and numbers starting with a full stop", (runner) => {
    paths.shape(runner, "M+10 .5L1e2 2.5E+1", ["M 10,0.5", "L 100,25"]);
    paths.shape(runner, "M 1000e-1,20 L 300,4e1", ["M 100,20", "L 300,40"]);
});

suite.test("path data grammar", "reads arc flags as single digits that need no separator", (runner) => {
    paths.same(runner, "M 100 100 a 50 50 0 0150 50", "M 100 100 a 50,50 0 0,1 50,50");
    paths.same(runner, "M 100 100 A50 50 0 1150 150", "M 100 100 A 50 50 0 1 1 50 150");
});

suite.test("moveto", "starts a new subpath without drawing to it", (runner) => {
    paths.shape(runner, "M 10 10 L 50 10 M 10 50 L 50 50", ["M 10,10", "L 50,10", "M 10,50", "L 50,50"]);
    const page = paths.draw(runner, "M 10 10 L 50 10 M 10 50 L 50 50", "stroke-width=\"4\"");
    paths.colorAt(page, 30, 30, WHITE, "no connecting line");
});

suite.test("moveto", "treats further coordinate pairs as absolute or relative lineto", (runner) => {
    paths.shape(runner, "M 10 10 50 10 50 50", ["M 10,10", "L 50,10", "L 50,50"]);
    paths.shape(runner, "m 10 10 40 0 0 40", ["M 10,10", "L 50,10", "L 50,50"]);
});

suite.test("moveto", "relative is absolute at the start and relative to the current point afterwards", (runner) => {
    paths.shape(runner, "m 10 10 l 20 0 m 10 10 l 20 0", ["M 10,10", "L 30,10", "M 40,20", "L 60,20"]);
});

suite.test("closepath", "draws a line back to the initial point of the subpath", (runner) => {
    for (const command of ["Z", "z"]) {
        const page = paths.draw(runner, "M 20 20 H 80 V 80 " + command, "stroke-width=\"4\"");
        paths.colorAt(page, 50, 50, RED, command);
    }
});

suite.test("closepath", "leaves the current point at the initial point of the subpath", (runner) => {
    paths.same(runner, "M 20 20 H 80 V 80 Z l 0 60", "M 20 20 H 80 V 80 Z M 20 20 l 0 60");
    paths.same(runner, "M 20 20 H 80 V 80 Z m 10 100 h 40", "M 20 20 H 80 V 80 Z M 30 120 h 40");
    paths.same(runner, "M 20 20 H 80 V 80 Z v 100 Z h 100", "M 20 20 H 80 V 80 Z M 20 20 V 120 Z M 20 20 H 120");
});

suite.test("closepath", "joins the first and last segments while a manual close caps them", (runner) => {
    const closed = paths.draw(runner, "M 20 20 H 80 V 80 H 20 Z", "stroke-width=\"10\"");
    paths.colorAt(closed, 16, 16, RED, "mitred corner");
    const manual = paths.draw(runner, "M 20 20 H 80 V 80 H 20 L 20 20", "stroke-width=\"10\"");
    paths.colorAt(manual, 16, 16, WHITE, "two butt caps");
    const square = paths.draw(runner, "M 20 20 H 80 V 80 H 20 L 20 20", "stroke-width=\"10\" stroke-linecap=\"square\"");
    paths.colorAt(square, 16, 16, RED, "square caps");
    const round = paths.draw(runner, "M 20 20 H 80 V 80 H 20 Z", "stroke-width=\"10\" stroke-linejoin=\"round\"");
    paths.colorAt(round, 15.5, 15.5, WHITE, "round join");
});

suite.test(["L", "l"], "draw lines to absolute and relative points", (runner) => {
    const expected = ["M 10,10", "L 50,20", "L 90,60"];
    paths.shape(runner, "M 10 10 L 50 20 90 60", expected);
    paths.shape(runner, "M 10 10 l 40 10 40 40", expected);
});

suite.test(["H", "h", "V", "v"], "draw horizontal and vertical lines", (runner) => {
    const expected = ["M 10,10", "L 50,10", "L 50,60", "L 20,60", "L 20,30"];
    paths.shape(runner, "M 10 10 H 50 V 60 H 20 V 30", expected);
    paths.shape(runner, "M 10 10 h 40 v 50 h -30 v -30", expected);
});

suite.test(["H", "h", "V", "v"], "accept several values", (runner) => {
    paths.shape(runner, "M 10 10 H 30 50 v 10 20", ["M 10,10", "L 30,10", "L 50,10", "L 50,20", "L 50,40"]);
});

suite.test(["C", "c"], "draw cubic curves and polybeziers", (runner) => {
    const page = paths.draw(runner, "M 100 200 C 100 100 250 100 250 200 250 300 400 300 400 200");
    paths.passes(page, 100, 200);
    paths.passes(page, 175, 125, "first curve at its middle");
    paths.passes(page, 250, 200);
    paths.passes(page, 325, 275, "second curve at its middle");
    paths.same(runner, "M 100 200 c 0 -100 150 -100 150 0 0 100 150 100 150 0",
        "M 100 200 C 100 100 250 100 250 200 C 250 300 400 300 400 200");
});

suite.test(["S", "s", "C"], "reflect the second control point of the previous curve, as in example cubic01", (runner) => {
    const explicit = "M 100 200 C 100 100 250 100 250 200 C 250 300 400 300 400 200";
    paths.same(runner, "M100,200 C100,100 250,100 250,200 S400,300 400,200", explicit);
    paths.same(runner, "M 100 200 C 100 100 250 100 250 200 s 150 100 150 0", explicit);
    paths.same(runner, "M 100 200 S 250 100 250 200 S 400 300 400 200",
        "M 100 200 C 100 200 250 100 250 200 C 250 300 400 300 400 200");
});

suite.test(["S", "s"], "start at the current point after a command that is not a cubic curve", (runner) => {
    paths.same(runner, "M 100 200 S 250 100 250 200", "M 100 200 C 100 200 250 100 250 200");
    paths.same(runner, "M 50 50 Q 75 0 100 200 S 250 100 250 200", "M 50 50 Q 75 0 100 200 C 100 200 250 100 250 200");
    paths.same(runner, "M 50 50 L 100 200 s 150 -100 150 0", "M 50 50 L 100 200 C 100 200 250 100 250 200");
});

suite.test(["Q", "q"], "draw quadratic curves and polybeziers", (runner) => {
    const page = paths.draw(runner, "M 200 300 Q 400 50 600 300");
    paths.passes(page, 400, 175, "middle of the curve");
    paths.same(runner, "M 30 90 Q 90 30 150 90", "M 30 90 C 70 50 110 50 150 90");
    paths.same(runner, "M 30 90 q 60 -60 120 0 60 60 120 0", "M 30 90 Q 90 30 150 90 Q 210 150 270 90");
});

suite.test(["T", "t", "Q"], "reflect the control point of the previous curve, as in example quad01", (runner) => {
    const page = paths.page(runner, "<path d=\"M200,300 Q400,50 600,300 T1000,300\" fill=\"none\" stroke=\"red\" stroke-width=\"5\"/>",
        "", "width=\"400\" height=\"200\" viewBox=\"0 0 1200 600\"");
    paths.passes(page, 400 / 3, 175 / 3, "first curve");
    paths.passes(page, 800 / 3, 425 / 3, "reflected curve");
    paths.same(runner, "M 30 90 Q 90 30 150 90 t 120 0 120 0", "M 30 90 Q 90 30 150 90 Q 210 150 270 90 Q 330 30 390 90");
});

suite.test(["T", "t"], "use the current point after a command that is not a quadratic curve", (runner) => {
    paths.same(runner, "M 30 90 T 150 90", "M 30 90 Q 30 90 150 90");
    paths.same(runner, "M 30 90 C 40 10 60 10 90 90 T 200 90", "M 30 90 C 40 10 60 10 90 90 Q 90 90 200 90");
});

suite.test(["large-arc-flag", "sweep-flag"], "choose one of the four arcs of the spec figure", (runner) => {
    const cases = [["0,0", 154.29, 110.36], ["0,1", 195.71, 89.64], ["1,0", 54.29, 160.36], ["1,1", 295.71, 39.64]];
    for (const [flags, x, y] of cases) {
        const page = paths.draw(runner, "M 125,75 a100,50 0 " + flags + " 100,50");
        paths.passes(page, 125, 75, flags);
        paths.passes(page, x, y, flags);
        paths.passes(page, 225, 125, flags);
    }
});

suite.test(["A", "a"], "take an absolute or a relative end point", (runner) => {
    paths.same(runner, "M 125 75 A 100 50 0 0 1 225 125", "M 125 75 a 100 50 0 0 1 100 50");
    paths.same(runner, "M 125 75 a 100 50 0 0 1 100 50 100 50 0 0 1 -100 50",
        "M 125 75 A 100 50 0 0 1 225 125 A 100 50 0 0 1 125 175");
});

suite.test("x-axis-rotation", "rotates the ellipse of an arc", (runner) => {
    const page = paths.draw(runner, "M 100 100 A 100 50 90 0 1 100 300");
    paths.passes(page, 150, 200);
    const other = paths.draw(runner, "M 100 100 A 100 50 90 0 0 100 300");
    paths.passes(other, 50, 200);
});

suite.test(["A", "path"], "draws the pie wedges of example arcs01", (runner) => {
    const body = "<path d=\"M300,200 h-150 a150,150 0 1,0 150,-150 z\" fill=\"red\"/>"
        + "<path d=\"M275,175 v-150 a150,150 0 0,0 -150,150 z\" fill=\"blue\"/>";
    const page = paths.page(runner, body);
    paths.colorAt(page, 370, 270, RED, "large wedge");
    paths.colorAt(page, 230, 270, RED, "large wedge");
    paths.colorAt(page, 200, 100, BLUE, "small wedge");
    paths.colorAt(page, 130, 40, WHITE, "outside");
});

suite.test("elliptical arc", "to the current point is omitted", (runner) => {
    paths.same(runner, "M 10 10 A 20 20 0 1 1 10 10 L 50 10", "M 10 10 L 50 10");
});

suite.test("elliptical arc", "with a zero radius is a straight line", (runner) => {
    paths.same(runner, "M 10 10 A 0 20 0 0 1 90 90", "M 10 10 L 90 90");
    paths.same(runner, "M 10 10 A 20 0 0 0 1 90 90", "M 10 10 L 90 90");
});

suite.test("elliptical arc", "drops the sign of negative radii", (runner) => {
    paths.same(runner, "M 125 75 A -100 -50 0 0 1 225 125", "M 125 75 A 100 50 0 0 1 225 125");
});

suite.test("elliptical arc", "with radii too small is scaled up uniformly", (runner) => {
    paths.passes(paths.draw(runner, "M 0 150 A 1 1 0 0 1 200 150"), 100, 50, "circle of radius 100");
    paths.passes(paths.draw(runner, "M 0 150 A 2 1 0 0 1 200 150"), 100, 100, "ellipse of radii 100 and 50");
});

suite.test("zero-length subpath", "is painted with round and square caps", (runner) => {
    for (const d of ["M 50 50 L 50 50", "M 50 50 h 0", "M 50 50 Z"]) {
        for (const cap of ["round", "square"]) {
            const page = paths.draw(runner, d, "stroke-width=\"20\" stroke-linecap=\"" + cap + "\"");
            paths.colorAt(page, 55, 50, RED, d + " " + cap);
        }
        const butt = paths.draw(runner, d + " M 200 200 h 10", "stroke-width=\"20\"");
        paths.colorAt(butt, 55, 50, WHITE, d + " butt");
    }
});

suite.test(["zero-length subpath", "markers"], "has a marker on every vertex", (runner) => {
    const marker = "<marker id=\"m\" markerUnits=\"userSpaceOnUse\" markerWidth=\"6\" markerHeight=\"6\">"
        + "<rect width=\"6\" height=\"6\" fill=\"green\"/></marker>";
    const body = marker + "<path d=\"M 10 10 M 50 10 L 50 10 M 100 10 h 20\" marker-start=\"url(#m)\" marker-mid=\"url(#m)\" "
        + "marker-end=\"url(#m)\"/>";
    assert.equal(paths.page(runner, body).fills(GREEN).length, 5);
});

suite.test("path directionality", "of zero-length paths and segments follows the spec rules", (runner) => {
    const marker = "<marker id=\"m\" markerUnits=\"userSpaceOnUse\" markerWidth=\"30\" markerHeight=\"10\" refY=\"5\" orient=\"auto\">"
        + "<rect y=\"4\" width=\"20\" height=\"2\" fill=\"green\"/></marker>";
    const cases = [
        ["M 100 100 L 100 100", "marker-start", 110, 100, "zero-length path points along x"],
        ["M 100 40 V 100 h 0", "marker-end", 100, 110, "trailing zero-length segment takes the preceding direction"],
        ["M 100 100 h 0 V 200", "marker-start", 100, 110, "leading zero-length segment takes the following direction"]
    ];
    for (const [d, property, x, y, message] of cases) {
        const page = paths.page(runner, marker + "<path d=\"" + d + "\" " + property + "=\"url(#m)\"/>");
        paths.colorAt(page, x, y, GREEN, message);
    }
});

suite.test("path data errors", "render the path up to the command with the first error", (runner) => {
    paths.shape(runner, "M 10,10 L 20,20,30", ["M 10,10", "L 20,20"]);
    paths.shape(runner, "M 10 10 H 50 X 90 H 100", ["M 10,10", "L 50,10"]);
    paths.shape(runner, "M 10 10 H 50 V 40 L 1", ["M 10,10", "L 50,10", "L 50,40"]);
    paths.shape(runner, "M 10 10 L 50 10 50 50 # 90 90", ["M 10,10", "L 50,10", "L 50,50"]);
});

suite.test("path data errors", "leave the rest of the document rendered", (runner) => {
    const body = "<path d=\"x\" stroke=\"red\"/><path d=\"M 0 0 A 1 1 0 2 0 5 5\" fill=\"red\"/>"
        + "<rect x=\"50\" width=\"40\" height=\"40\" fill=\"green\"/>";
    const page = paths.page(runner, body);
    paths.nothing(page, "paths in error before any segment");
    paths.colorAt(page, 70, 20, GREEN, "next element");
});

suite.test("pathLength", "calibrates dash lengths and offsets", (runner) => {
    const line = "<path d=\"M 0 20 H 100\" pathLength=\"10\" stroke-dasharray=\"1\"/>";
    paths.dashes(paths.dashed(runner, line), 20, [5, 25, 45], [15, 35, 55], "dasharray");
    const offset = "<path d=\"M 0 20 H 100\" pathLength=\"10\" stroke-dasharray=\"1\" stroke-dashoffset=\"1\"/>";
    paths.dashes(paths.dashed(runner, offset), 20, [15, 35], [5, 25], "dashoffset");
});

suite.test("pathLength", "has no effect on percentage distances", (runner) => {
    const line = "<path d=\"M 0 20 H 100\" pathLength=\"10\" stroke-dasharray=\"5%\"/>";
    paths.dashes(paths.dashed(runner, line), 20, [5, 15, 45], [25, 35, 65], "percentage dashes of 20");
});

suite.test("pathLength", "does not count the length of moveto commands", (runner) => {
    const line = "<path d=\"M 0 20 h 50 M 200 20 h 50\" pathLength=\"10\" stroke-dasharray=\"1\"/>";
    paths.dashes(paths.dashed(runner, line), 20, [5, 25, 205, 225], [15, 35, 215, 235], "total length 100");
});

suite.test("pathLength", "of zero turns non-zero lengths into infinite ones", (runner) => {
    const line = "<path d=\"M 0 20 H 100\" pathLength=\"0\" stroke-dasharray=\"5\"/>";
    paths.dashes(paths.dashed(runner, line), 20, [3, 8, 50, 97], [], "solid line");
});

suite.test("pathLength", "negative is an error that leaves the distances unscaled", (runner) => {
    const line = "<path d=\"M 0 20 H 100\" pathLength=\"-10\" stroke-dasharray=\"20\"/>";
    paths.dashes(paths.dashed(runner, line), 20, [10, 50], [30, 70], "own path length");
});

suite.test("path-length", "is set by CSS over the pathLength attribute and none removes the scaling", (runner) => {
    const line = "<path d=\"M 0 20 H 100\" pathLength=\"10\" stroke-dasharray=\"1px\"/>";
    const css = paths.dashed(runner, line, "path { path-length: 5px }");
    paths.dashes(css, 20, [10, 50], [30, 70], "css length");
    const none = paths.dashed(runner, line, "path { path-length: none }");
    paths.dashes(none, 20, [0.5, 2.5], [1.5, 3.5], "none");
    const invalid = paths.dashed(runner, line, "path { path-length: -5px }");
    paths.dashes(invalid, 20, [5, 25], [15, 35], "negative value is invalid");
});

suite.test("path-length", "applies to the basic shapes", (runner) => {
    const elements = [
        "<line x1=\"0\" y1=\"20\" x2=\"100\" y2=\"20\"",
        "<polyline points=\"0,20 100,20\"",
        "<polygon points=\"0,20 100,20 100,120 0,120\"",
        "<rect y=\"20\" width=\"100\" height=\"100\""
    ];
    const lengths = [10, 10, 40, 40];
    elements.forEach((element, i) => {
        const page = paths.dashed(runner, element + " style=\"path-length: " + lengths[i] + "px; stroke-dasharray: 1px\"/>");
        paths.dashes(page, 20, [5, 25, 45], [15, 35, 55], element);
    });
    for (const element of ["<circle cx=\"100\" cy=\"100\" r=\"50\"", "<ellipse cx=\"100\" cy=\"100\" rx=\"50\" ry=\"50\""]) {
        const page = paths.dashed(runner, element + " style=\"path-length: 4px; stroke-dasharray: 1px\"/>");
        const diagonal = 50 * Math.SQRT1_2;
        paths.colorAt(page, 100 + diagonal, 100 + diagonal, RED, element);
        paths.colorAt(page, 100 - diagonal, 100 + diagonal, WHITE, element);
        paths.colorAt(page, 100 - diagonal, 100 - diagonal, RED, element);
        paths.colorAt(page, 100 + diagonal, 100 - diagonal, WHITE, element);
    }
});

suite.test("path-length", "is not inherited", (runner) => {
    const body = "<g style=\"path-length: 10px\"><path d=\"M 0 20 H 100\" stroke-dasharray=\"20\"/></g>";
    paths.dashes(paths.dashed(runner, body), 20, [10, 50], [30, 70], "own path length");
});

suite.test(["path-length", "textPath"], "scales distances of text on a path but not percentages", (runner) => {
    const text = (offset) => "<path id=\"p\" d=\"M 0 100 H 200\" pathLength=\"10\"/>"
        + "<text font-family=\"Mono\" font-size=\"20\"><textPath href=\"#p\" startOffset=\"" + offset + "\">A</textPath></text>";
    for (const offset of ["5", "50%"]) {
        const glyph = paths.page(runner, text(offset)).glyphs()[0];
        Expect.near(glyph.x, 100, "startOffset " + offset, 0.5);
    }
});
