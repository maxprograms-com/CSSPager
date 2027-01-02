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

import { Expect } from "../support/Expect.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("css-viewport-1");

suite.test("viewport", "is the page area in paged media", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "@page { margin: 50px 40px } r { height: 100% } a { display: block; width: 100%; height: 100%; background: red }"
    }).page();
    Expect.box(page.box("#ff0000"), { x: 40, y: 50, width: 320, height: 500 }, "initial containing block");
});

suite.test("zoom", "multiplies the used lengths of the element and its descendants", (runner) => {
    const at = (value, inner = "") => runner.render({
        xml: "<r><p><a/></p><b/></r>",
        css: "p { display: block; zoom: " + value + " } a { display: block; width: 100px; height: 20px; margin-left: 10px; background: red; " + inner + " }"
            + " b { display: block; width: 100px; height: 20px; background: blue }"
    }).page();
    const double = at("2");
    Expect.box(double.box("#ff0000"), { x: 20, width: 200, height: 40 }, "number");
    Expect.box(double.box("#0000ff"), { y: 40, width: 100 }, "the sibling is placed after the zoomed box");
    Expect.box(at("50%").box("#ff0000"), { x: 5, width: 50, height: 10 }, "percentage");
    Expect.box(at("2", "zoom: 2").box("#ff0000"), { width: 400, height: 80 }, "nested zooms multiply");
    for (const value of ["1", "0", "0%", "2; zoom: -1", "2; zoom: normal"]) {
        Expect.box(at(value).box("#ff0000"), { width: value.startsWith("2") ? 200 : 100 }, value);
    }
});

suite.test("zoom", "leaves percentages and auto unscaled", (runner) => {
    const at = (width) => runner.render({
        xml: "<r><p><a/></p></r>", css: "p { display: block; width: 100px; zoom: 2 } a { display: block; height: 20px; background: red; width: " + width + " }"
    }).page().box("#ff0000");
    Expect.box(at("50%"), { width: 100, height: 40 }, "percentage of the zoomed containing block");
    Expect.box(at("auto"), { width: 200 }, "auto");
});

suite.test("zoom", "multiplies the natural size of replaced content", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>", css: "a { display: block; zoom: 2; content: url(\"image.svg\") }",
        files: {
            "image.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"10\"><rect width=\"20\" height=\"10\" fill=\"#ff0000\"/></svg>"
        }
    }).page();
    Expect.box(page.box("#ff0000"), { width: 40, height: 20 }, "natural size");
});

suite.test("zoom", "scales every absolute length once, inherited and font relative ones included", (runner) => {
    const page = runner.render({
        xml: "<r><p><a>ab</a></p></r>",
        css: "p { display: block; zoom: 2 } a { display: block; margin-top: 1em; padding-left: 5px; border-left: 3px solid blue;"
            + " width: 4em; height: 10px; background: red }"
    }).page();
    Expect.box(page.box("#0000ff"), { x: 0, width: 6 }, "border width");
    Expect.near(page.find("ab").size, 40, "inherited font size is not zoomed twice");
    Expect.near(page.find("ab").x, 16, "border and padding");
    Expect.box(page.box("#ff0000"), { y: 40, width: 176 }, "em lengths follow the zoomed font size once");
});

suite.test("zoom", "multiplies the natural size of background images", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>", css: "a { display: block; zoom: 2; width: 100px; height: 100px; background: url(\"image.svg\") no-repeat }",
        files: {
            "image.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"10\"><rect width=\"20\" height=\"10\" fill=\"#ff0000\"/></svg>"
        }
    }).page();
    Expect.color(page.colorAt(35, 15), "#ff0000", "inside 40px by 20px");
    Expect.color(page.colorAt(45, 15), "#ffffff", "right of the picture");
    Expect.color(page.colorAt(35, 25), "#ffffff", "below the picture");
});

suite.test("zoom", "multiplies the values inside path()", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "a { display: block; zoom: 2; width: 100px; height: 100px; background: red; clip-path: path(\"M0 0 H20 V20 H0 Z\") }"
    }).page();
    Expect.color(page.colorAt(35, 35), "#ff0000", "inside the doubled path");
    Expect.color(page.colorAt(45, 45), "#ffffff", "outside it");
});

suite.test("zoom", "makes nested text two and four times as large, as in the specification example", (runner) => {
    const page = runner.render({
        xml: "<r><a>Middle<a>Inner</a></a><b>Outer</b></r>", css: "a, b { display: block } a { zoom: 2 }"
    }).page();
    Expect.near(page.find("Outer").size, 20, "outer");
    Expect.near(page.find("Middle").size, 40, "middle");
    Expect.near(page.find("Inner").size, 80, "inner");
});

suite.test("zoom", "scales text", (runner) => {
    const page = runner.render({ xml: "<r><a>ab</a></r>", css: "a { display: block; zoom: 2 }" }).page();
    Expect.near(page.find("ab").size, 40, "font size");
    Expect.near(page.find("ab").width, 48, "width");
});
