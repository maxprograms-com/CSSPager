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
const UNIT = CM / 100;
const RED = "#ff0000";
const BLUE = "#0000ff";
const WHITE = "#ffffff";
const GREEN = "#008000";
const LIME = "#00ff00";
const NAVY = "#000080";
const PURPLE = "#800080";
const YELLOW = "#ffff00";
const OUTLINE = "<rect x=\"1\" y=\"1\" width=\"1198\" height=\"398\" fill=\"none\" stroke=\"blue\" stroke-width=\"2\"/>";

class Shapes {
    page(runner, body, css = "", attributes = "width=\"200\" height=\"100\"") {
        const xml = "<r><svg xmlns=\"http://www.w3.org/2000/svg\" " + attributes + ">" + body + "</svg></r>";
        return runner.render({ xml, css: "svg { display: block } @page { size: 500px 600px } " + css }).page();
    }

    example(runner, body) {
        return this.page(runner, OUTLINE + body, "", "width=\"12cm\" height=\"4cm\" viewBox=\"0 0 1200 400\"");
    }

    colorAt(page, x, y, expected, message) {
        Expect.color(page.colorAt(x, y), expected, message + " at " + x + "," + y);
    }

    unit(page, x, y, expected, message) {
        this.colorAt(page, x * UNIT, y * UNIT, expected, message);
    }

    only(page, color, expected, message) {
        const boxes = page.boxes(color);
        assert.equal(boxes.length, 1, message + ": shapes filled with " + color);
        Expect.box(boxes[0], expected, message);
    }

    nothing(page, message) {
        assert.equal(page.fills().filter((record) => !record.color.rgb.every((value) => value === 1)).length, 0, message + ": fills");
        assert.equal(page.strokes().length, 0, message + ": strokes");
    }

    corners(page, x, y, message) {
        const fills = page.fills(RED);
        assert.equal(fills.length, 1, message + ": rectangle painted once");
        const ends = fills[0].segments.filter((segment) => segment.points.length > 0)
            .map((segment) => segment.points[segment.points.length - 1]);
        const top = ends.filter((point) => Math.abs(point[1] - y) < 0.05).map((point) => point[0] - x);
        const left = ends.filter((point) => Math.abs(point[0] - x) < 0.05).map((point) => point[1] - y);
        return [Math.min(...top), Math.min(...left)];
    }

    rounded(runner, width, height, radii, expected, message) {
        const body = "<rect x=\"0\" y=\"0\" width=\"" + width + "\" height=\"" + height + "\" fill=\"red\" " + radii + "/>";
        const page = this.page(runner, body, "", "width=\"" + width + "\" height=\"" + height + "\"");
        const found = this.corners(page, 0, 0, message);
        Expect.near(found[0], expected[0], message + ": horizontal radius");
        Expect.near(found[1], expected[1], message + ": vertical radius");
    }

    dashed(runner, element, painted, clear) {
        const page = this.page(runner, element);
        for (const point of painted) {
            this.colorAt(page, point[0], point[1], RED, "on the first dash");
        }
        for (const point of clear) {
            this.colorAt(page, point[0], point[1], WHITE, "off the first dash");
        }
    }
}

const suite = new SpecSuite("svg2-shapes");
const shapes = new Shapes();
const DASH = "fill=\"none\" stroke=\"red\" stroke-width=\"6\" ";

suite.test(["rect x", "rect y", "rect width", "rect height"], "give the left and top edges and the size of the rectangle", (runner) => {
    const page = shapes.page(runner, "<rect x=\"20\" y=\"10\" width=\"60\" height=\"40\" fill=\"red\"/>");
    shapes.only(page, RED, { x: 20, y: 10, width: 60, height: 40 }, "rectangle");
});

suite.test(["rect x", "rect y"], "are 0 when not given", (runner) => {
    const page = shapes.page(runner, "<rect width=\"60\" height=\"40\" fill=\"red\"/>");
    shapes.only(page, RED, { x: 0, y: 0, width: 60, height: 40 }, "rectangle");
});

suite.test("rect", "is aligned with the axes of the current user coordinate system", (runner) => {
    const body = "<g transform=\"translate(100 10) rotate(45)\"><rect width=\"40\" height=\"40\" fill=\"red\"/></g>";
    const page = shapes.page(runner, body);
    shapes.colorAt(page, 100, 38, RED, "diagonal of the rotated square");
    shapes.colorAt(page, 120, 14, WHITE, "outside the rotated square");
});

suite.test("rect width and height", "disable rendering when either is zero or missing", (runner) => {
    const paint = "fill=\"red\" stroke=\"blue\" stroke-width=\"4\"";
    const body = "<rect x=\"10\" y=\"10\" width=\"0\" height=\"40\" " + paint + "/>"
        + "<rect x=\"30\" y=\"10\" width=\"40\" height=\"0\" " + paint + "/>"
        + "<rect x=\"80\" y=\"10\" height=\"40\" " + paint + "/>"
        + "<rect x=\"90\" y=\"10\" width=\"40\" " + paint + "/>";
    shapes.nothing(shapes.page(runner, body), "rectangles without area");
});

suite.test("rect width and height", "are invalid and ignored when negative", (runner) => {
    const paint = "fill=\"red\" stroke=\"blue\" stroke-width=\"4\"";
    const body = "<rect x=\"50\" y=\"10\" width=\"-40\" height=\"40\" " + paint + "/>"
        + "<rect x=\"90\" y=\"50\" width=\"40\" height=\"-20\" " + paint + "/>";
    shapes.nothing(shapes.page(runner, body), "rectangles of negative size");
});

suite.test(["rect rx: auto", "rect ry: auto"], "give square corners when both are auto", (runner) => {
    shapes.rounded(runner, 100, 60, "", [0, 0], "neither radius given");
    shapes.rounded(runner, 100, 60, "rx=\"auto\" ry=\"auto\"", [0, 0], "both auto");
});

suite.test("rect rx", "also rounds the y axis when ry is auto", (runner) => {
    shapes.rounded(runner, 100, 60, "rx=\"20\"", [20, 20], "rx alone");
});

suite.test("rect ry", "also rounds the x axis when rx is auto", (runner) => {
    shapes.rounded(runner, 100, 60, "ry=\"15\"", [15, 15], "ry alone");
});

suite.test(["rect rx", "rect ry"], "are used individually when both are given", (runner) => {
    shapes.rounded(runner, 100, 60, "rx=\"30\" ry=\"10\"", [30, 10], "two radii");
});

suite.test(["rect rx", "rect ry"], "give no corner rounding when either is zero", (runner) => {
    for (const radii of ["rx=\"0\" ry=\"20\"", "rx=\"20\" ry=\"0\""]) {
        const page = shapes.page(runner, "<rect width=\"100\" height=\"60\" fill=\"red\" " + radii + "/>");
        shapes.colorAt(page, 0.5, 0.5, RED, "top left corner with " + radii);
        shapes.colorAt(page, 99.5, 59.5, RED, "bottom right corner with " + radii);
    }
});

suite.test(["rect rx", "rect ry"], "are ignored when negative, so the other radius is used for both", (runner) => {
    shapes.rounded(runner, 100, 60, "rx=\"-5\" ry=\"20\"", [20, 20], "negative rx");
    shapes.rounded(runner, 100, 60, "rx=\"20\" ry=\"-5\"", [20, 20], "negative ry");
    shapes.rounded(runner, 100, 60, "rx=\"-5\" ry=\"-5\"", [0, 0], "both negative");
});

suite.test(["rect rx", "rect ry"], "resolve percentages against the width and the height", (runner) => {
    shapes.rounded(runner, 200, 100, "rx=\"10%\" ry=\"10%\"", [20, 10], "two percentages");
});

suite.test(["rect rx", "rect ry"], "copy the absolute length of a percentage radius to the auto one", (runner) => {
    shapes.rounded(runner, 200, 100, "rx=\"10%\"", [20, 20], "percentage rx");
    shapes.rounded(runner, 200, 100, "ry=\"10%\"", [10, 10], "percentage ry");
});

suite.test(["rect rx", "rect ry"], "are clamped to half of the width and of the height", (runner) => {
    shapes.rounded(runner, 100, 100, "rx=\"80\" ry=\"10\"", [50, 10], "rx too large");
    shapes.rounded(runner, 100, 100, "rx=\"10\" ry=\"80\"", [10, 50], "ry too large");
});

suite.test(["rect rx", "rect ry"], "copy an auto radius before clamping each one", (runner) => {
    shapes.rounded(runner, 100, 40, "rx=\"80\"", [50, 20], "rx alone, too large");
    shapes.rounded(runner, 100, 40, "ry=\"80\"", [50, 20], "ry alone, too large");
    shapes.rounded(runner, 100, 40, "rx=\"30\"", [30, 20], "rx alone, too large for the height only");
});

suite.test("rect equivalent path", "starts at the left end of the top edge and runs clockwise", (runner) => {
    const sharp = "<rect x=\"10\" y=\"10\" width=\"100\" height=\"60\" " + DASH + "stroke-dasharray=\"30 1000\"/>";
    shapes.dashed(runner, sharp, [[25, 10]], [[10, 25], [60, 10]]);
    const round = "<rect x=\"10\" y=\"10\" width=\"100\" height=\"60\" rx=\"20\" " + DASH + "stroke-dasharray=\"30 1000\"/>";
    shapes.dashed(runner, round, [[45, 10]], [[70, 10], [10, 40]]);
});

suite.test("rect example rect01", "draws the sharp cornered rectangle inside the outline", (runner) => {
    const page = shapes.example(runner, "<rect x=\"400\" y=\"100\" width=\"400\" height=\"200\" fill=\"yellow\" stroke=\"navy\" stroke-width=\"10\"/>");
    shapes.only(page, YELLOW, { x: 400 * UNIT, y: 100 * UNIT, width: 400 * UNIT, height: 200 * UNIT }, "yellow rectangle");
    const navy = page.strokes(NAVY);
    assert.equal(navy.length, 1);
    Expect.near(navy[0].lineWidth, 10 * UNIT, "navy stroke width");
    const outline = page.strokes(BLUE);
    assert.equal(outline.length, 1);
    Expect.near(outline[0].lineWidth, 2 * UNIT, "outline width");
    Expect.box(outline[0].box, { x: UNIT, y: UNIT, width: 1198 * UNIT, height: 398 * UNIT }, "outline");
});

suite.test("rect example rect02", "draws the two rounded rectangles, the second one rotated", (runner) => {
    const body = "<rect x=\"100\" y=\"100\" width=\"400\" height=\"200\" rx=\"50\" fill=\"green\"/>"
        + "<g transform=\"translate(700 210) rotate(-30)\">"
        + "<rect x=\"0\" y=\"0\" width=\"400\" height=\"200\" rx=\"50\" fill=\"none\" stroke=\"purple\" stroke-width=\"30\"/></g>";
    const page = shapes.example(runner, body);
    shapes.unit(page, 150, 103, GREEN, "top edge of the green rectangle");
    shapes.unit(page, 105, 105, WHITE, "rounded off corner");
    shapes.unit(page, 873.2, 110, PURPLE, "middle of the rotated top edge");
    shapes.unit(page, 923.2, 196.6, WHITE, "inside of the rotated rectangle");
});

suite.test(["circle cx", "circle cy", "circle r"], "give the center and the radius", (runner) => {
    const page = shapes.page(runner, "<circle cx=\"60\" cy=\"50\" r=\"30\" fill=\"red\"/>");
    shapes.only(page, RED, { x: 30, y: 20, width: 60, height: 60 }, "circle");
    shapes.colorAt(page, 82, 72, WHITE, "outside the circle, inside its box");
    shapes.colorAt(page, 80, 70, RED, "inside the circle");
});

suite.test(["circle cx", "circle cy"], "are 0 when not given", (runner) => {
    const page = shapes.page(runner, "<circle r=\"30\" fill=\"red\"/>");
    shapes.only(page, RED, { x: 0, y: 0, width: 30, height: 30 }, "quarter inside the viewport");
});

suite.test("circle r", "disables rendering when zero or missing", (runner) => {
    const paint = "fill=\"red\" stroke=\"blue\" stroke-width=\"4\"";
    const body = "<circle cx=\"30\" cy=\"30\" r=\"0\" " + paint + "/><circle cx=\"90\" cy=\"30\" " + paint + "/>";
    shapes.nothing(shapes.page(runner, body), "circles without radius");
});

suite.test("circle r", "is invalid and ignored when negative", (runner) => {
    const body = "<circle cx=\"30\" cy=\"30\" r=\"-10\" fill=\"red\" stroke=\"blue\" stroke-width=\"4\"/>";
    shapes.nothing(shapes.page(runner, body), "circle of negative radius");
});

suite.test("circle equivalent path", "starts at 3 o'clock and runs clockwise", (runner) => {
    const circle = "<circle cx=\"100\" cy=\"50\" r=\"40\" " + DASH + "stroke-dasharray=\"62.8 1000\"/>";
    shapes.dashed(runner, circle, [[128.3, 78.3]], [[128.3, 21.7], [71.7, 78.3], [71.7, 21.7]]);
});

suite.test("circle example circle01", "fills the circle with red and strokes it with blue", (runner) => {
    const page = shapes.example(runner, "<circle cx=\"600\" cy=\"200\" r=\"100\" fill=\"red\" stroke=\"blue\" stroke-width=\"10\"/>");
    shapes.only(page, RED, { x: 500 * UNIT, y: 100 * UNIT, width: 200 * UNIT, height: 200 * UNIT }, "circle");
    shapes.unit(page, 600, 200, RED, "center");
    shapes.unit(page, 700, 200, BLUE, "stroke");
});

suite.test(["ellipse cx", "ellipse cy", "ellipse rx", "ellipse ry"], "give the center and the two radii", (runner) => {
    const page = shapes.page(runner, "<ellipse cx=\"100\" cy=\"50\" rx=\"60\" ry=\"30\" fill=\"red\"/>");
    shapes.only(page, RED, { x: 40, y: 20, width: 120, height: 60 }, "ellipse");
    shapes.colorAt(page, 150, 75, WHITE, "outside the ellipse, inside its box");
});

suite.test(["ellipse rx: auto", "ellipse ry: auto"], "take the value of the other radius", (runner) => {
    const first = shapes.page(runner, "<ellipse cx=\"100\" cy=\"50\" rx=\"30\" fill=\"red\"/>");
    shapes.only(first, RED, { x: 70, y: 20, width: 60, height: 60 }, "ry auto");
    const second = shapes.page(runner, "<ellipse cx=\"100\" cy=\"50\" ry=\"20\" fill=\"red\"/>");
    shapes.only(second, RED, { x: 80, y: 30, width: 40, height: 40 }, "rx auto");
});

suite.test(["ellipse rx: auto", "ellipse ry: auto"], "make a circle from a percentage of the width or of the height", (runner) => {
    const wide = shapes.page(runner, "<ellipse cx=\"100\" cy=\"50\" rx=\"20%\" fill=\"red\"/>");
    shapes.only(wide, RED, { x: 60, y: 10, width: 80, height: 80 }, "percentage of the width");
    const high = shapes.page(runner, "<ellipse cx=\"100\" cy=\"50\" ry=\"20%\" fill=\"red\"/>");
    shapes.only(high, RED, { x: 80, y: 30, width: 40, height: 40 }, "percentage of the height");
});

suite.test(["ellipse rx: auto", "ellipse ry: auto"], "are not clamped by any width or height", (runner) => {
    const page = shapes.page(runner, "<ellipse cx=\"100\" cy=\"50\" rx=\"80\" fill=\"red\"/>");
    shapes.colorAt(page, 30, 50, RED, "radius 80 across");
    shapes.colorAt(page, 100, 1, RED, "radius 80 down, cut by the viewport");
});

suite.test(["ellipse rx", "ellipse ry"], "disable rendering when zero or both auto", (runner) => {
    const paint = "fill=\"red\" stroke=\"blue\" stroke-width=\"4\"";
    const body = "<ellipse cx=\"30\" cy=\"30\" rx=\"0\" ry=\"20\" " + paint + "/>"
        + "<ellipse cx=\"90\" cy=\"30\" rx=\"20\" ry=\"0\" " + paint + "/>"
        + "<ellipse cx=\"150\" cy=\"30\" " + paint + "/>";
    shapes.nothing(shapes.page(runner, body), "ellipses without area");
});

suite.test(["ellipse rx", "ellipse ry"], "are invalid and ignored when negative", (runner) => {
    const page = shapes.page(runner, "<ellipse cx=\"100\" cy=\"50\" rx=\"-10\" ry=\"20\" fill=\"red\"/>");
    shapes.only(page, RED, { x: 80, y: 30, width: 40, height: 40 }, "negative rx behaves as auto");
    const none = shapes.page(runner, "<ellipse cx=\"100\" cy=\"50\" rx=\"-10\" ry=\"-10\" fill=\"red\" stroke=\"blue\"/>");
    shapes.nothing(none, "both negative");
});

suite.test("ellipse equivalent path", "starts at 3 o'clock and runs clockwise", (runner) => {
    const ellipse = "<ellipse cx=\"100\" cy=\"50\" rx=\"60\" ry=\"30\" " + DASH + "stroke-dasharray=\"20 1000\"/>";
    shapes.dashed(runner, ellipse, [[156.6, 60]], [[156.6, 40], [40, 50]]);
});

suite.test("ellipse example ellipse01", "draws the two ellipses, the second one rotated", (runner) => {
    const body = "<g transform=\"translate(300 200)\"><ellipse rx=\"250\" ry=\"100\" fill=\"red\"/></g>"
        + "<ellipse transform=\"translate(900 200) rotate(-30)\" rx=\"250\" ry=\"100\" fill=\"none\" stroke=\"blue\" stroke-width=\"20\"/>";
    const page = shapes.example(runner, body);
    shapes.only(page, RED, { x: 50 * UNIT, y: 100 * UNIT, width: 500 * UNIT, height: 200 * UNIT }, "red ellipse");
    shapes.unit(page, 1116.5, 75, BLUE, "end of the rotated major axis");
    shapes.unit(page, 900, 200, WHITE, "center of the rotated ellipse");
});

suite.test(["line x1", "line y1", "line x2", "line y2"], "give the start and the end of the line", (runner) => {
    const page = shapes.page(runner, "<line x1=\"20\" y1=\"80\" x2=\"120\" y2=\"20\" stroke=\"red\" stroke-width=\"4\"/>");
    shapes.colorAt(page, 70, 50, RED, "middle of the line");
    shapes.colorAt(page, 22, 79, RED, "near the start");
    shapes.colorAt(page, 118, 21, RED, "near the end");
    shapes.colorAt(page, 70, 70, WHITE, "beside the line");
});

suite.test(["line x1", "line y1", "line x2", "line y2"], "are 0 when not given", (runner) => {
    const page = shapes.page(runner, "<line x2=\"100\" y2=\"100\" stroke=\"red\" stroke-width=\"4\"/>");
    shapes.colorAt(page, 2, 2, RED, "start at the origin");
    shapes.colorAt(page, 50, 50, RED, "middle");
});

suite.test(["line x1", "line y1", "line x2", "line y2"], "accept lengths and percentages", (runner) => {
    const body = "<line x1=\"10%\" y1=\"50%\" x2=\"90%\" y2=\"50%\" stroke=\"red\" stroke-width=\"4\"/>"
        + "<line x1=\"1cm\" y1=\"1cm\" x2=\"2cm\" y2=\"1cm\" stroke=\"blue\" stroke-width=\"4\"/>";
    const page = shapes.page(runner, body, "", "width=\"200\" height=\"200\"");
    Expect.box(page.strokes(RED)[0].box, { x: 20, y: 100, width: 160, height: 0 }, "percentages");
    Expect.box(page.strokes(BLUE)[0].box, { x: CM, y: CM, width: CM, height: 0 }, "centimetres");
});

suite.test("line coordinates", "cannot be set by CSS", (runner) => {
    const body = "<line x1=\"10\" y1=\"20\" x2=\"110\" y2=\"20\" stroke=\"red\" stroke-width=\"4\"/>";
    const page = shapes.page(runner, body, "line { x1: 50px; y1: 60px; x2: 60px; y2: 60px }");
    Expect.box(page.strokes(RED)[0].box, { x: 10, y: 20, width: 100, height: 0 }, "attributes");
});

suite.test("line element", "is never filled", (runner) => {
    const body = "<line x1=\"10\" y1=\"20\" x2=\"110\" y2=\"80\" fill=\"red\"/>";
    shapes.nothing(shapes.page(runner, body), "line without a stroke");
});

suite.test("line equivalent path", "runs from the first point to the second", (runner) => {
    const line = "<line x1=\"10\" y1=\"20\" x2=\"150\" y2=\"20\" " + DASH + "stroke-dasharray=\"30 1000\"/>";
    shapes.dashed(runner, line, [[25, 20]], [[135, 20], [80, 20]]);
});

suite.test("line example line01", "draws five green lines of increasing thickness", (runner) => {
    let body = "<g stroke=\"green\">";
    for (let i = 0; i < 5; i++) {
        body += "<line x1=\"" + (100 + 200 * i) + "\" y1=\"300\" x2=\"" + (300 + 200 * i) + "\" y2=\"100\" stroke-width=\""
            + (5 * (i + 1)) + "\"/>";
    }
    const lines = shapes.example(runner, body + "</g>").strokes(GREEN);
    assert.equal(lines.length, 5);
    lines.forEach((line, i) => {
        Expect.near(line.lineWidth, 5 * (i + 1) * UNIT, "width of line " + (i + 1));
        Expect.box(line.box, { x: (100 + 200 * i) * UNIT, y: 100 * UNIT, width: 200 * UNIT, height: 200 * UNIT }, "line " + (i + 1));
    });
});

suite.test("polyline points", "are joined by straight segments, leaving the shape open", (runner) => {
    const body = "<polyline points=\"10,10 90,10 90,90\" fill=\"none\" stroke=\"red\" stroke-width=\"4\"/>";
    const page = shapes.page(runner, body);
    shapes.colorAt(page, 50, 10, RED, "first segment");
    shapes.colorAt(page, 90, 50, RED, "second segment");
    shapes.colorAt(page, 50, 50, WHITE, "no segment back to the first point");
});

suite.test("polyline element", "is filled as if it were closed", (runner) => {
    const page = shapes.page(runner, "<polyline points=\"10,10 90,10 90,90\" fill=\"red\"/>");
    shapes.colorAt(page, 70, 30, RED, "inside the implied triangle");
    shapes.colorAt(page, 30, 70, WHITE, "outside it");
});

suite.test("points", "accept numbers separated by spaces, commas and line breaks", (runner) => {
    const body = "<polygon points=\"10 10,90,10&#10;  90 , 9e1&#9;+10,90\" fill=\"red\"/>";
    shapes.only(shapes.page(runner, body), RED, { x: 10, y: 10, width: 80, height: 80 }, "square");
});

suite.test("points", "are in the user coordinate system", (runner) => {
    const body = "<g transform=\"translate(50 0) scale(2)\"><polygon points=\"0,0 20,0 20,20 0,20\" fill=\"red\"/></g>";
    shapes.only(shapes.page(runner, body), RED, { x: 50, y: 0, width: 40, height: 40 }, "scaled square");
});

suite.test("points", "cannot be set by CSS", (runner) => {
    const body = "<polygon points=\"10,10 50,10 50,50 10,50\" fill=\"red\"/>";
    const page = shapes.page(runner, body, "polygon { points: 0,0 90,0 90,90 }");
    shapes.only(page, RED, { x: 10, y: 10, width: 40, height: 40 }, "attribute");
});

suite.test(["polyline points: none", "polygon points: none"], "leave the element valid and not rendered", (runner) => {
    const paint = "fill=\"red\" stroke=\"blue\" stroke-width=\"4\"";
    const body = "<polyline " + paint + "/><polygon " + paint + "/><polyline points=\"\" " + paint + "/><polygon points=\"\" " + paint + "/>"
        + "<rect x=\"10\" y=\"10\" width=\"10\" height=\"10\" fill=\"#00ff00\"/>";
    const page = shapes.page(runner, body);
    assert.equal(page.fills(RED).length, 0);
    assert.equal(page.strokes().length, 0);
    shapes.only(page, LIME, { x: 10, y: 10, width: 10, height: 10 }, "following sibling");
});

suite.test("polyline points", "drop the last coordinate of an odd list and render the rest", (runner) => {
    const body = "<polyline points=\"10,10 90,10 90,90 50\" fill=\"none\" stroke=\"red\" stroke-width=\"4\"/>";
    const page = shapes.page(runner, body);
    shapes.colorAt(page, 50, 10, RED, "first segment");
    shapes.colorAt(page, 90, 50, RED, "second segment");
    Expect.box(page.strokes(RED)[0].box, { x: 10, y: 10, width: 80, height: 80 }, "three points");
});

suite.test("polygon points", "with an odd number of coordinates render up to the error", (runner) => {
    const page = shapes.page(runner, "<polygon points=\"10,10 90,10 90,90 50\" fill=\"red\"/>");
    shapes.only(page, RED, { x: 10, y: 10, width: 80, height: 80 }, "three points");
});

suite.test("polygon points", "are closed by a segment back to the first point", (runner) => {
    const body = "<polygon points=\"10,10 90,10 90,90\" fill=\"none\" stroke=\"red\" stroke-width=\"4\"/>";
    const page = shapes.page(runner, body);
    shapes.colorAt(page, 50, 10, RED, "first segment");
    shapes.colorAt(page, 90, 50, RED, "second segment");
    shapes.colorAt(page, 50, 50, RED, "closing segment");
    shapes.colorAt(page, 70, 30, WHITE, "inside, not filled");
});

suite.test("polyline equivalent path", "starts at the first coordinate pair", (runner) => {
    const line = "<polyline points=\"10,10 150,10 150,90\" " + DASH + "stroke-dasharray=\"30 1000\"/>";
    shapes.dashed(runner, line, [[25, 10]], [[80, 10], [150, 70]]);
});

suite.test("polygon equivalent path", "starts at the first coordinate pair", (runner) => {
    const shape = "<polygon points=\"10,10 150,10 150,90\" " + DASH + "stroke-dasharray=\"30 1000\"/>";
    shapes.dashed(runner, shape, [[25, 10]], [[80, 10], [150, 70]]);
});

suite.test("polyline example polyline01", "draws increasingly larger bars", (runner) => {
    const points = "50,375 150,375 150,325 250,325 250,375 350,375 350,250 450,250 450,375 550,375 550,175 650,175 650,375 "
        + "750,375 750,100 850,100 850,375 950,375 950,25 1050,25 1050,375 1150,375";
    const page = shapes.example(runner, "<polyline fill=\"none\" stroke=\"blue\" stroke-width=\"10\" points=\"" + points + "\"/>");
    const tops = [[200, 325], [400, 250], [600, 175], [800, 100], [1000, 25]];
    for (const [x, y] of tops) {
        shapes.unit(page, x, y, BLUE, "top of a bar");
        shapes.unit(page, x, 375, WHITE, "open bottom of a bar");
    }
    shapes.unit(page, 100, 375, BLUE, "base line");
    shapes.unit(page, 1100, 375, BLUE, "last segment");
});

suite.test("polygon example polygon01", "draws the star and the hexagon", (runner) => {
    const body = "<polygon fill=\"red\" stroke=\"blue\" stroke-width=\"10\" points=\"350,75  379,161 469,161 397,215 423,301 "
        + "350,250 277,301 303,215 231,161 321,161\"/>"
        + "<polygon fill=\"lime\" stroke=\"blue\" stroke-width=\"10\" points=\"850,75  958,137.5 958,262.5 850,325 742,262.6 742,137.5\"/>";
    const page = shapes.example(runner, body);
    shapes.only(page, RED, { x: 231 * UNIT, y: 75 * UNIT, width: 238 * UNIT, height: 226 * UNIT }, "star");
    shapes.only(page, LIME, { x: 742 * UNIT, y: 75 * UNIT, width: 216 * UNIT, height: 250 * UNIT }, "hexagon");
    shapes.unit(page, 335.5, 118, BLUE, "closing segment of the star");
    shapes.unit(page, 796, 106.25, BLUE, "closing segment of the hexagon");
});

suite.test("basic shapes", "can be used as clip paths", (runner) => {
    const clips = [
        ["<rect x=\"10\" y=\"10\" width=\"40\" height=\"40\"/>", [30, 30]],
        ["<circle cx=\"30\" cy=\"30\" r=\"20\"/>", [30, 30]],
        ["<ellipse cx=\"30\" cy=\"30\" rx=\"20\" ry=\"15\"/>", [30, 30]],
        ["<polygon points=\"10,10 50,10 30,50\"/>", [30, 20]],
        ["<polyline points=\"10,10 50,10 30,50\"/>", [30, 20]]
    ];
    for (const [shape, inner] of clips) {
        const body = "<clipPath id=\"c\">" + shape + "</clipPath><rect width=\"200\" height=\"100\" fill=\"red\" clip-path=\"url(#c)\"/>";
        const page = shapes.page(runner, body);
        shapes.colorAt(page, inner[0], inner[1], RED, "inside " + shape);
        shapes.colorAt(page, 80, 80, WHITE, "outside " + shape);
    }
});
