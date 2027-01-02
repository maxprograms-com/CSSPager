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
const BLACK = "#000000";

class Drawing {
    page(runner, body, css = "") {
        const xml = "<r><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"200\" height=\"100\">" + body + "</svg></r>";
        return runner.render({ xml, css: "svg { display: block } " + css }).page();
    }

    only(page, color, expected, message) {
        const boxes = page.boxes(color);
        assert.equal(boxes.length, 1, message + ": shapes painted in " + color);
        Expect.box(boxes[0], expected, message);
    }
}

const suite = new SpecSuite("svg2-types");
const drawing = new Drawing();

suite.test(["presentation attributes", "length"], "accept a number without a unit, which a property value does not", (runner) => {
    const page = drawing.page(runner, "<rect width=\"40\" height=\"20\" fill=\"#ff0000\"/>", "rect { width: 10; height: 5 }");
    drawing.only(page, RED, { x: 0, y: 0, width: 40, height: 20 }, "unitless lengths in the style sheet are invalid");
});

suite.test(["presentation attributes", "angle"], "accept an angle without a unit", (runner) => {
    const body = "<rect width=\"40\" height=\"10\" fill=\"#ff0000\" transform=\"translate(50 0) rotate(90)\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 40, y: 0, width: 10, height: 40 }, "quarter turn");
});

suite.test("presentation attributes", "are parsed with the case rules of the property", (runner) => {
    const body = "<rect width=\"10\" height=\"10\" fill=\"RED\"/><rect x=\"20\" width=\"10\" height=\"10\" fill=\"red\" display=\"NONE\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 0, y: 0, width: 10, height: 10 }, "keywords in capitals");
});

suite.test(["invalid value", "presentation attributes"], "give the initial value of the property, not the inherited one", (runner) => {
    const body = "<g fill=\"#ff0000\"><rect width=\"10\" height=\"10\" fill=\"notacolor\"/></g>";
    const page = drawing.page(runner, body);
    drawing.only(page, BLACK, { x: 0, y: 0, width: 10, height: 10 }, "initial fill");
});

suite.test(["invalid value", "overflow"], "given as an attribute overrides the user agent style sheet with visible", (runner) => {
    const body = "<svg width=\"20\" height=\"20\" overflow=\"invalid\"><rect width=\"50\" height=\"30\" fill=\"#ff0000\"/></svg>";
    drawing.only(drawing.page(runner, body), RED, { x: 0, y: 0, width: 50, height: 30 }, "content of the nested svg");
});

suite.test("invalid value", "in a style sheet is ignored", (runner) => {
    const page = drawing.page(runner, "<rect width=\"10\" height=\"10\" fill=\"#ff0000\"/>", "rect { fill: notacolor }");
    drawing.only(page, RED, { x: 0, y: 0, width: 10, height: 10 }, "attribute fill");
});

suite.test("attribute syntax", "allows CSS comments and escapes", (runner) => {
    const body = "<rect x=\"10\\px/**/\" width=\"10\" height=\"10\" fill=\"#ff0000\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 10, y: 0, width: 10, height: 10 }, "escaped unit");
});

suite.test("attribute syntax", "gives the initial value to an attribute that does not parse", (runner) => {
    const body = "<rect x=\"ten\" y=\"5\" width=\"10\" height=\"10\" fill=\"#ff0000\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 0, y: 5, width: 10, height: 10 }, "x");
});

suite.test("real number precision", "keeps large values until they are transformed", (runner) => {
    const body = "<rect x=\"10000000\" width=\"20000000\" height=\"10000000\" fill=\"#ff0000\" transform=\"scale(0.000001)\"/>";
    drawing.only(drawing.page(runner, body), RED, { x: 10, y: 0, width: 20, height: 10 }, "scaled rectangle");
});

suite.test("range clamping", "clamps an opacity above 1", (runner) => {
    const page = drawing.page(runner, "<rect width=\"10\" height=\"10\" fill=\"#ff0000\" fill-opacity=\"2\"/>");
    const fills = page.fills(RED);
    assert.equal(fills.length, 1);
    Expect.near(fills[0].alpha, 1, "fill opacity", 0.001);
});
