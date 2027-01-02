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

class Values {
    computes(runner, css, query) {
        return runner.render({
            xml: "<r><p><a/></p></r>",
            css: "p { display: block; height: 50px; " + css + " } a { display: block; width: 20px; height: 20px } "
                + "@container style(" + query + ") { a { background: blue } }"
        }).page().has(BLUE);
    }

    nested(runner, css) {
        return runner.render({
            xml: "<r><p><a><b/></a></p></r>",
            css: "p { display: block; height: 100px; margin-left: 100px } a { display: block; min-height: 4px; background: red } "
                + "b { display: block; height: 50px } " + css
        }).page();
    }

    sized(runner, css) {
        return runner.render({
            xml: "<r><p><a/></p></r>",
            css: "p { display: inline-block; vertical-align: top; min-width: 10px; min-height: 10px; background: red; " + css
                + " } a { display: block; width: 150px; height: 50px }"
        }).page().box(RED);
    }

    xhtml(runner, css) {
        return runner.render({
            xml: "<html xmlns=\"http://www.w3.org/1999/xhtml\"><body><p/></body></html>",
            css: "html, body, p { display: block; margin: 0 } " + css
        }).page();
    }

    drawing(runner, attributes, body, css) {
        return runner.render({
            xml: "<r><svg xmlns=\"http://www.w3.org/2000/svg\" " + attributes + ">" + body + "</svg><q/></r>",
            css: "svg { display: block } q { display: block; height: 10px; background: lime } " + css
        }).page();
    }
}

const suite = new SpecSuite("css-contain-2-values");
const values = new Values();

suite.test("contain", "strict and content compute to the keywords they stand for (§2)", (runner) => {
    assert.ok(values.computes(runner, "contain: strict", "contain: size layout paint style"), "strict");
    assert.ok(values.computes(runner, "contain: content", "contain: layout paint style"), "content");
    assert.ok(!values.computes(runner, "contain: content", "contain: strict"), "content is not strict");
});

suite.test("contain", "computes to the same value whatever the order of the keywords (§2)", (runner) => {
    assert.ok(values.computes(runner, "contain: paint size", "contain: size paint"), "two keywords");
    assert.ok(values.computes(runner, "contain: style paint layout", "contain: content"), "the keywords of content");
    assert.ok(!values.computes(runner, "contain: paint size", "contain: paint"), "one keyword less");
});

suite.test("contain", "is none by default and is not inherited (§2)", (runner) => {
    assert.ok(values.computes(runner, "", "contain: none"), "initial value");
    Expect.box(values.nested(runner, "p { contain: size }").box(RED), { height: 50 }, "child of a contained box");
});

suite.test("contain", "takes the CSS-wide keywords (§1.2)", (runner) => {
    Expect.box(values.nested(runner, "p { contain: size } a { contain: inherit }").box(RED), { height: 4 }, "inherit");
    for (const keyword of ["initial", "unset", "revert"]) {
        Expect.box(values.nested(runner, "p { contain: size } a { contain: size; contain: " + keyword + " }").box(RED), { height: 50 }, keyword);
    }
});

suite.test("contain", "drops the whole declaration when a part of it is invalid (§2)", (runner) => {
    for (const value of ["content strict", "size strict", "size, layout", "size 10px", "size unknown", "layout size layout"]) {
        Expect.box(values.sized(runner, "contain: " + value), { width: 150, height: 50 }, value);
    }
    for (const value of ["none none", "none layout"]) {
        Expect.box(values.sized(runner, "contain: size; contain: " + value), { width: 10, height: 10 }, value);
    }
});

suite.test("contain", "applies to ::after (§2)", (runner) => {
    const page = runner.render({
        xml: "<r><p/></r>",
        css: "p { display: block } p::after { content: \"wide text\"; display: inline-block; background: red; contain: strict; min-width: 10px;"
            + " min-height: 10px }"
    }).page();
    Expect.box(page.box(RED), { width: 10, height: 10 });
});

suite.test("contain", "keeps its value when another property turns containment on (§2)", (runner) => {
    assert.ok(values.computes(runner, "content-visibility: auto", "contain: none"), "still none");
    assert.ok(!values.computes(runner, "content-visibility: auto", "contain: content"), "not the containments in effect");
});

suite.test("contain", "applies to an svg element that has a CSS box (§2)", (runner) => {
    const body = "<rect width=\"2\" height=\"1\" fill=\"red\"/>";
    const top = (value) => values.drawing(runner, "viewBox=\"0 0 2 1\"", body, "svg { width: 100px; height: auto; contain: " + value + " }")
        .box("#00ff00").y;
    Expect.near(top("none"), 50, "height from the ratio of the drawing");
    Expect.near(top("size"), 0, "no natural height or ratio");
    const width = (value) => values.drawing(runner, "width=\"100\" height=\"50\"", "<rect width=\"200\" height=\"20\" fill=\"red\"/>",
        "svg { overflow: visible; contain: " + value + " }").box(RED).width;
    Expect.near(width("none"), 200, "visible overflow");
    Expect.near(width("paint"), 100, "clipped");
});

suite.test("contain", "does not apply to the elements inside a drawing (§2)", (runner) => {
    const body = "<g><rect width=\"50\" height=\"50\" fill=\"red\"/></g>"
        + "<svg x=\"60\" width=\"20\" height=\"20\"><rect width=\"100\" height=\"40\" fill=\"blue\"/></svg>";
    const page = values.drawing(runner, "width=\"200\" height=\"100\"", body, "svg svg { overflow: visible } g, rect, svg svg { contain: strict }");
    Expect.box(page.box(RED), { x: 0, y: 0, width: 50, height: 50 }, "group and rectangle");
    Expect.box(page.box(BLUE), { x: 60, y: 0, width: 100, height: 40 }, "nested svg");
});

suite.test("contain", "keeps the background of an XHTML body off the canvas (§2)", (runner) => {
    for (const element of ["html", "body"]) {
        for (const value of ["size", "layout", "style", "paint"]) {
            const page = values.xhtml(runner, "html, body { height: 50px } body { background: red } " + element + " { contain: " + value + " }");
            Expect.box(page.box(RED), { width: 400, height: 50 }, value + " on " + element);
        }
    }
});

suite.test("contain", "keeps the writing mode of an XHTML body from the principal one (§2)", (runner) => {
    const page = values.xhtml(runner, "body { writing-mode: vertical-rl; contain: layout } p { width: 30px; height: 40px; background: blue }");
    Expect.box(page.box(BLUE), { x: 0, y: 0, width: 30, height: 40 }, "the body starts at the left of a horizontal page");
});

suite.test("contain", "keeps the direction of an XHTML body from the page progression (§2)", (runner) => {
    const page = values.xhtml(runner, "@page :left { margin-left: 20px } @page :right { margin-left: 50px } "
        + "body { direction: rtl; contain: layout } p { height: 40px; background: blue }");
    Expect.box(page.box(BLUE), { x: 50, width: 350 }, "the first page is a right page");
});

suite.test("contain", "keeps the overflow of an XHTML body on its own box (§2)", (runner) => {
    const page = values.xhtml(runner, "body { width: 50px; height: 50px; overflow: hidden; contain: style } "
        + "p { width: 100px; height: 100px; background: blue }");
    Expect.box(page.box(BLUE), { width: 50, height: 50 });
});

suite.test("contain", "leaves the propagation from the root element as it is (§2)", (runner) => {
    const background = values.xhtml(runner, "html { height: 50px; background: red; contain: strict }");
    Expect.box(background.box(RED), { x: 0, y: 0, width: 400, height: 600 }, "background on the canvas");
    const direction = values.xhtml(runner, "@page :left { margin-left: 20px } @page :right { margin-left: 50px } "
        + "html { direction: rtl; contain: layout } p { height: 40px; background: blue }");
    Expect.box(direction.box(BLUE), { x: 20, width: 380 }, "the first page is a left page");
});

suite.test("content-visibility", "computes as specified and is visible by default (§4)", (runner) => {
    assert.ok(values.computes(runner, "", "content-visibility: visible"), "initial value");
    assert.ok(values.computes(runner, "content-visibility: auto", "content-visibility: auto"), "auto");
});

suite.test("content-visibility", "is not inherited and takes the CSS-wide keywords (§4, §1.2)", (runner) => {
    const left = (css) => values.nested(runner, "a { margin-left: 50px; height: 50px } b { position: absolute; left: 0; width: 20px;"
        + " height: 20px; background: blue } p { content-visibility: auto } " + css).box(BLUE).x;
    Expect.near(left(""), 100, "only the parent contains the box");
    Expect.near(left("a { content-visibility: inherit }"), 150, "inherit");
    for (const keyword of ["initial", "unset", "revert"]) {
        Expect.near(left("a { content-visibility: auto; content-visibility: " + keyword + " }"), 100, keyword);
    }
});

suite.test("content-visibility", "takes one keyword only (§4)", (runner) => {
    for (const value of ["hidden auto", "hidden hidden", "collapse", "0"]) {
        const page = runner.render({
            xml: "<r><p>shown</p></r>", css: "p { display: block; content-visibility: " + value + " }"
        }).page();
        assert.deepEqual(page.strings(), ["shown"], value);
    }
});
