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
const NS = "xmlns=\"http://www.w3.org/2000/svg\"";

class Geometry {
    page(runner, body, css = "", root = "width=\"300\" height=\"200\"") {
        const xml = "<r><svg " + NS + " " + root + ">" + body + "</svg></r>";
        return runner.render({ xml, css: "svg { display: block } @page { size: 500px 600px } " + css }).page();
    }

    box(page, expected, message = "box", tolerance = 0.5) {
        const actual = page.box(RED);
        assert.ok(actual, message + " is painted");
        Expect.box(actual, expected, message, tolerance);
    }

    nothing(page, message = "shape") {
        assert.equal(page.fills(RED).length, 0, message + " is not rendered");
    }

    cornerAt(page, x, y, covered, message) {
        const color = page.colorAt(x, y).join();
        assert.equal(color === "1,0,0", covered, message + " at " + x + "," + y);
    }
}

const suite = new SpecSuite("svg2-geometry");
const geometry = new Geometry();

suite.test(["cx", "cy"], "place the center of circles and ellipses with initial value 0", (runner) => {
    geometry.box(geometry.page(runner, "<circle r=\"30\" fill=\"red\"/>", "svg { overflow: visible }"),
        { x: -30, y: -30, width: 60, height: 60 }, "circle at the origin");
    geometry.box(geometry.page(runner, "<circle cx=\"100\" cy=\"50\" r=\"30\" fill=\"red\"/>"),
        { x: 70, y: 20, width: 60, height: 60 }, "circle");
    geometry.box(geometry.page(runner, "<ellipse cx=\"100\" cy=\"50\" rx=\"40\" ry=\"20\" fill=\"red\"/>"),
        { x: 60, y: 30, width: 80, height: 40 }, "ellipse");
});

suite.test(["cx", "cy"], "accept negative values that translate the shape", (runner) => {
    const page = geometry.page(runner, "<circle cx=\"-10\" cy=\"-20\" r=\"50\" fill=\"red\"/>", "svg { overflow: visible }");
    geometry.box(page, { x: -60, y: -70, width: 100, height: 100 });
});

suite.test(["cx", "cy"], "resolve percentages against the viewport width and height", (runner) => {
    geometry.box(geometry.page(runner, "<circle cx=\"50%\" cy=\"25%\" r=\"10\" fill=\"red\"/>"),
        { x: 140, y: 40, width: 20, height: 20 });
});

suite.test(["cx", "cy", "r"], "are CSS properties that override the presentation attributes", (runner) => {
    geometry.box(geometry.page(runner, "<circle cx=\"10\" cy=\"10\" r=\"5\" fill=\"red\"/>", "circle { cx: 100px; cy: 60px; r: 20px }"),
        { x: 80, y: 40, width: 40, height: 40 });
    geometry.box(geometry.page(runner, "<circle fill=\"red\"/>", "circle { cx: calc(50% - 50px); cy: 2em; r: 10px; font-size: 25px }"),
        { x: 90, y: 40, width: 20, height: 20 }, "calc and em");
});

suite.test(["cx", "cy", "r", "x", "y"], "are not inherited", (runner) => {
    const body = "<g cx=\"100\" cy=\"100\" r=\"40\" x=\"50\" y=\"50\"><circle fill=\"red\"/></g>";
    geometry.nothing(geometry.page(runner, body, "g { cx: 100px; cy: 100px; r: 40px }"), "circle without its own radius");
    geometry.box(geometry.page(runner, "<g><rect width=\"20\" height=\"20\" fill=\"red\"/></g>", "g { x: 50px; y: 50px }"),
        { x: 0, y: 0, width: 20, height: 20 }, "rect");
});

suite.test("r", "percentage refers to the normalized diagonal", (runner) => {
    const radius = Math.sqrt((300 * 300 + 200 * 200) / 2) * 0.2;
    geometry.box(geometry.page(runner, "<circle cx=\"150\" cy=\"100\" r=\"20%\" fill=\"red\"/>"),
        { x: 150 - radius, y: 100 - radius, width: 2 * radius, height: 2 * radius });
});

suite.test("r", "with initial or negative value does not render the circle", (runner) => {
    geometry.nothing(geometry.page(runner, "<circle cx=\"50\" cy=\"50\" fill=\"red\"/>"), "no radius");
    geometry.nothing(geometry.page(runner, "<circle cx=\"50\" cy=\"50\" r=\"-10\" fill=\"red\"/>"), "negative attribute");
    geometry.nothing(geometry.page(runner, "<circle cx=\"50\" cy=\"50\" r=\"10\" fill=\"red\"/>", "circle { r: -10px }"),
        "negative declaration");
});

suite.test("r", "with a negative attribute does not put the document in error", (runner) => {
    const body = "<circle r=\"-10\" fill=\"blue\"/><rect width=\"20\" height=\"20\" fill=\"red\"/>";
    geometry.box(geometry.page(runner, body), { x: 0, y: 0, width: 20, height: 20 }, "following sibling");
});

suite.test(["rx", "ry"], "auto takes the used value of the other radius", (runner) => {
    geometry.box(geometry.page(runner, "<ellipse cx=\"100\" cy=\"100\" rx=\"30\" fill=\"red\"/>"),
        { x: 70, y: 70, width: 60, height: 60 }, "ry auto");
    geometry.box(geometry.page(runner, "<ellipse cx=\"100\" cy=\"100\" ry=\"20\" fill=\"red\"/>"),
        { x: 80, y: 80, width: 40, height: 40 }, "rx auto");
    geometry.box(geometry.page(runner, "<ellipse cx=\"100\" cy=\"100\" fill=\"red\"/>", "ellipse { rx: 30px; ry: auto }"),
        { x: 70, y: 70, width: 60, height: 60 }, "declared auto");
    geometry.box(geometry.page(runner, "<ellipse cx=\"150\" cy=\"100\" rx=\"10%\" fill=\"red\"/>"),
        { x: 120, y: 70, width: 60, height: 60 }, "absolute length used for the other radius");
});

suite.test(["rx", "ry"], "both auto give an ellipse that is not rendered", (runner) => {
    geometry.nothing(geometry.page(runner, "<ellipse cx=\"100\" cy=\"100\" fill=\"red\"/>"), "ellipse");
    geometry.nothing(geometry.page(runner, "<ellipse cx=\"100\" cy=\"100\" rx=\"0\" ry=\"20\" fill=\"red\"/>"), "zero rx");
});

suite.test(["rx", "ry"], "negative values resolve like auto", (runner) => {
    geometry.box(geometry.page(runner, "<ellipse cx=\"100\" cy=\"100\" rx=\"-5\" ry=\"20\" fill=\"red\"/>"),
        { x: 80, y: 80, width: 40, height: 40 }, "negative rx");
    geometry.box(geometry.page(runner, "<ellipse cx=\"100\" cy=\"100\" rx=\"20\" fill=\"red\"/>", "ellipse { ry: -5px }"),
        { x: 80, y: 80, width: 40, height: 40 }, "negative ry declaration");
    geometry.nothing(geometry.page(runner, "<ellipse cx=\"100\" cy=\"100\" rx=\"-5\" ry=\"-5\" fill=\"red\"/>"), "both negative");
});

suite.test(["rx", "ry"], "percentages refer to the viewport width and height", (runner) => {
    geometry.box(geometry.page(runner, "<ellipse cx=\"150\" cy=\"100\" rx=\"10%\" ry=\"10%\" fill=\"red\"/>"),
        { x: 120, y: 80, width: 60, height: 40 });
});

suite.test(["rx", "ry"], "round the corners of a rect and default to each other", (runner) => {
    for (const radii of ["rx=\"40\"", "ry=\"40\"", "rx=\"40\" ry=\"-1\"", "rx=\"-1\" ry=\"40\""]) {
        const page = geometry.page(runner, "<rect width=\"100\" height=\"100\" " + radii + " fill=\"red\"/>");
        geometry.cornerAt(page, 8, 8, false, radii + " outside the arc");
        geometry.cornerAt(page, 15, 15, true, radii + " inside the arc");
    }
    for (const radii of ["", "rx=\"-1\" ry=\"-1\""]) {
        const page = geometry.page(runner, "<rect width=\"100\" height=\"100\" " + radii + " fill=\"red\"/>");
        geometry.cornerAt(page, 2, 2, true, "square corner " + radii);
    }
});

suite.test(["rx", "ry"], "of a rect are never more than half of its width and height", (runner) => {
    const page = geometry.page(runner, "<rect width=\"100\" height=\"60\" rx=\"500\" ry=\"500\" fill=\"red\"/>");
    geometry.box(page, { x: 0, y: 0, width: 100, height: 60 });
    geometry.cornerAt(page, 50, 2, true, "top of the ellipse");
    geometry.cornerAt(page, 2, 30, true, "left of the ellipse");
    geometry.cornerAt(page, 10, 8, false, "outside the ellipse");
    const auto = geometry.page(runner, "<rect width=\"200\" height=\"40\" rx=\"60\" fill=\"red\"/>");
    geometry.cornerAt(auto, 30, 3, false, "ry limited to 20 and rx kept at 60");
    geometry.cornerAt(auto, 70, 1, true, "past the corner");
});

suite.test(["x", "y"], "place rect, image, foreignObject and nested svg", (runner) => {
    const png = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20'%3E%3Crect width='20' "
        + "height='20' fill='red'/%3E%3C/svg%3E";
    const elements = [
        "<rect x=\"30\" y=\"40\" width=\"20\" height=\"20\" fill=\"red\"/>",
        "<image x=\"30\" y=\"40\" width=\"20\" height=\"20\" href=\"" + png + "\"/>",
        "<foreignObject x=\"30\" y=\"40\" width=\"20\" height=\"20\"><div xmlns=\"http://www.w3.org/1999/xhtml\"/></foreignObject>",
        "<svg x=\"30\" y=\"40\" width=\"20\" height=\"20\"><rect width=\"20\" height=\"20\" fill=\"red\"/></svg>"
    ];
    for (const element of elements) {
        const css = "foreignObject div { display: block; width: 20px; height: 20px; background-color: red }";
        geometry.box(geometry.page(runner, element, css), { x: 30, y: 40, width: 20, height: 20 }, element);
    }
});

suite.test(["x", "y"], "accept negative values and percentages of the viewport", (runner) => {
    geometry.box(geometry.page(runner, "<rect x=\"-10\" y=\"-20\" width=\"40\" height=\"40\" fill=\"red\"/>",
        "svg { overflow: visible }"), { x: -10, y: -20, width: 40, height: 40 }, "negative");
    geometry.box(geometry.page(runner, "<rect x=\"10%\" y=\"10%\" width=\"20\" height=\"20\" fill=\"red\"/>"),
        { x: 30, y: 20, width: 20, height: 20 }, "percentage");
});

suite.test(["x", "y"], "as properties override the attributes", (runner) => {
    geometry.box(geometry.page(runner, "<rect x=\"5\" y=\"5\" width=\"20\" height=\"20\" fill=\"red\"/>",
        "rect { x: 50px; y: 25% }"), { x: 50, y: 50, width: 20, height: 20 });
});

suite.test(["width", "height"], "percentages size a rect from the viewport", (runner) => {
    geometry.box(geometry.page(runner, "<rect width=\"50%\" height=\"25%\" fill=\"red\"/>"),
        { x: 0, y: 0, width: 150, height: 50 });
});

suite.test(["width", "height"], "as properties override the attributes of a rect", (runner) => {
    geometry.box(geometry.page(runner, "<rect width=\"5\" height=\"5\" fill=\"red\"/>", "rect { width: 80px; height: 30px }"),
        { x: 0, y: 0, width: 80, height: 30 });
});

suite.test(["width", "height"], "auto and negative values are 0 on a rect", (runner) => {
    for (const size of ["", "width=\"20\"", "height=\"20\"", "width=\"-20\" height=\"20\"", "width=\"20\" height=\"-20\""]) {
        geometry.nothing(geometry.page(runner, "<rect " + size + " fill=\"red\"/>"), "rect " + size);
    }
    geometry.nothing(geometry.page(runner, "<rect width=\"20\" height=\"20\" fill=\"red\"/>", "rect { width: auto }"), "declared auto");
});

suite.test(["max-width", "min-width", "max-height", "min-height"], "constrain the used size", (runner) => {
    geometry.box(geometry.page(runner, "<rect width=\"100\" height=\"100\" fill=\"red\"/>",
        "rect { max-width: 40px; max-height: 30px }"), { x: 0, y: 0, width: 40, height: 30 }, "maximum");
    geometry.box(geometry.page(runner, "<rect width=\"10\" height=\"10\" fill=\"red\"/>",
        "rect { min-width: 40px; min-height: 30px }"), { x: 0, y: 0, width: 40, height: 30 }, "minimum");
});

suite.test(["width", "height"], "auto on an outermost svg is 100%", (runner) => {
    const body = "<rect width=\"100%\" height=\"20\" fill=\"red\"/>";
    geometry.box(geometry.page(runner, body, "r { width: 320px }", ""), { x: 0, width: 320, height: 20 });
});

suite.test(["width", "height"], "as properties are ignored on a nested svg, use and symbol", (runner) => {
    const inner = "<rect width=\"100%\" height=\"100%\" fill=\"red\"/>";
    geometry.box(geometry.page(runner, "<svg class=\"n\" width=\"40\" height=\"40\">" + inner + "</svg>",
        "[class=n] { width: 100px; height: 100px }"), { x: 0, y: 0, width: 40, height: 40 }, "nested svg");
    const symbol = "<symbol id=\"s\">" + inner + "</symbol><use href=\"#s\" width=\"40\" height=\"40\"/>";
    geometry.box(geometry.page(runner, symbol, "use, symbol { width: 100px; height: 100px }"),
        { x: 0, y: 0, width: 40, height: 40 }, "use of a symbol");
});

suite.test(["width", "height"], "auto on an image use its intrinsic size and ratio", (runner) => {
    const image = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='20'%3E%3Crect width='40' "
        + "height='20' fill='red'/%3E%3C/svg%3E";
    const cases = [["", 40, 20], ["width=\"100\"", 100, 50], ["height=\"60\"", 120, 60], ["width=\"-5\"", 40, 20]];
    for (const [size, width, height] of cases) {
        geometry.box(geometry.page(runner, "<image " + size + " href=\"" + image + "\"/>"), { x: 0, y: 0, width, height }, size);
    }
});

suite.test(["width", "height"], "auto on a foreignObject do not shrink to the content", (runner) => {
    const body = "<foreignObject><div xmlns=\"http://www.w3.org/1999/xhtml\"/></foreignObject>";
    const page = geometry.page(runner, body, "foreignObject div { display: block; width: 20px; height: 20px; background-color: red }");
    geometry.nothing(page, "content of an empty viewport");
});
