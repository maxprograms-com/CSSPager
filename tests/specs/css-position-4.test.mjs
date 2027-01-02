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
import { Color } from "../support/Rendered.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class Stack {
    top(runner, css, x = 50, y = 25, xml = "<r><a/><b/></r>") {
        const base = "a, b { display: block; position: absolute; left: 0; top: 0; width: 100px; height: 50px } a { background: red }"
            + " b { background: blue } ";
        return runner.render({ xml, css: base + css }).page().colorAt(x, y);
    }
}

const suite = new SpecSuite("css-position-4");
const stack = new Stack();

suite.test("overlay", "does not move an element that is in no top layer", (runner) => {
    // A printed document opens no dialog or popover, so authors cannot put anything in the top layer.
    for (const value of ["none", "auto"]) {
        const page = runner.render({
            xml: "<r><a/><b/></r>",
            css: "a { display: block; width: 100px; height: 100px; background: red; overlay: " + value + " } b { display: block; position: relative;"
                + " top: -50px; width: 100px; height: 50px; background: blue }"
        }).page();
        Expect.color(page.colorAt(50, 75), "#0000ff", value);
        Expect.box(page.box("#ff0000"), { x: 0, y: 0 }, value);
    }
});

suite.test("::backdrop", "exists only for elements rendered in the top layer", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "a { display: block; height: 20px } a::backdrop { content: \"x\"; background: red }"
    }).page();
    assert.equal(page.fills("#ff0000").length, 0);
    assert.deepEqual(page.strings(), []);
});

suite.test("position", "takes the local containing block of a scroll container for its absolute boxes", (runner) => {
    for (const overflow of ["hidden", "scroll", "auto"]) {
        const page = runner.render({
            xml: "<r><c><b/><a/></c></r>",
            css: "c { display: block; position: relative; width: 100px; height: 100px; overflow: " + overflow + " } b { display: block; height: 300px }"
                + " a { display: block; position: absolute; left: 0; bottom: 0; width: 20px; height: 20px; background: red }"
        }).page();
        Expect.box(page.box("#ff0000"), { y: 80 }, overflow);
    }
});

suite.test("z-index", "paints negative levels, then the flow, then auto and zero, then positive levels", (runner) => {
    Expect.color(stack.top(runner, ""), "#0000ff", "tree order");
    Expect.color(stack.top(runner, "a { z-index: 0 }"), "#0000ff", "zero and auto go in tree order");
    Expect.color(stack.top(runner, "a { z-index: 1 }"), "#ff0000", "positive over auto");
    Expect.color(stack.top(runner, "a { z-index: 2 } b { z-index: 1 }"), "#ff0000", "smallest first");
    Expect.color(stack.top(runner, "a { z-index: -1 } b { z-index: -2 }"), "#ff0000", "most negative first");
    Expect.color(stack.top(runner, "a { z-index: -1 } b { z-index: -1 }"), "#0000ff", "equal levels in tree order");
    Expect.color(stack.top(runner, "a { z-index: -1 } b { position: static }"), "#0000ff", "negative under the flow");
    Expect.color(stack.top(runner, "r { background: lime } a { z-index: -1 } b { display: none }"), "#ff0000", "negative over the canvas");
    Expect.color(stack.top(runner, "a { position: static } b { position: static; margin-top: -50px }"), "#0000ff", "block backgrounds");
    Expect.color(stack.top(runner, "a { position: static; float: left } b { position: static; width: auto }"), "#ff0000", "a float over a block");
});

suite.test("z-index", "keeps the descendants of a stacking context inside it", (runner) => {
    const nested = (level) => stack.top(runner, "g { display: block; position: relative; z-index: " + level + " } a { z-index: 5 }"
        + " b { z-index: 1 }", 50, 25, "<r><g><a/></g><b/></r>");
    Expect.color(nested("0"), "#0000ff", "inside the context of the parent");
    Expect.color(nested("auto"), "#ff0000", "no context for auto");
});

suite.test("z-index", "paints the backgrounds of the flow before its text", (runner) => {
    const page = runner.render({
        xml: "<r><a>text</a><b/></r>",
        css: "a { display: block; background: red } b { display: block; margin-top: -20px; height: 20px; background: blue }"
    }).page();
    const kinds = page.records.map((record) => record.kind);
    assert.ok(kinds.indexOf("glyph") > kinds.lastIndexOf("fill"), "text above every block background");
});

suite.test("z-index", "paints the background of the root over the entire canvas", (runner) => {
    const page = runner.render({ xml: "<r><a/></r>", css: "r { margin: 50px; background: red } a { display: block; height: 10px }" }).page();
    Expect.color(page.colorAt(5, 5), "#ff0000", "in the margin");
    Expect.color(page.colorAt(390, 590), "#ff0000", "below the content");
});

suite.test("z-index", "paints underlines and overlines under the text and line-through over it", (runner) => {
    for (const [line, before] of [["underline", true], ["overline", true], ["line-through", false]]) {
        const page = runner.render({
            xml: "<r><a>text</a></r>",
            css: "a { display: block; text-decoration: " + line + " red }"
        }).page();
        const decoration = page.records.findIndex((record) => record.kind !== "glyph" && Color.same(record.color.rgb, "#ff0000"));
        const glyph = page.records.findIndex((record) => record.kind === "glyph");
        assert.ok(decoration !== -1, line);
        assert.equal(decoration < glyph, before, line);
    }
});

suite.test("z-index", "paints the decoration of the deepest element topmost", (runner) => {
    const page = runner.render({
        xml: "<r><a><i>text</i></a></r>",
        css: "a { display: block; text-decoration: underline red } i { text-decoration: underline blue }"
    }).page();
    const place = (color) => page.records.findIndex((record) => record.kind !== "glyph" && Color.same(record.color.rgb, color));
    assert.ok(place("#ff0000") !== -1 && place("#0000ff") > place("#ff0000"));
});

suite.test("z-index", "paints an inline block atomically, over the backgrounds of later blocks", (runner) => {
    const page = runner.render({
        xml: "<r><g><a/></g><b/></r>",
        css: "g { display: block; height: 20px } a { display: inline-block; width: 100px; height: 20px; background: red; vertical-align: top }"
            + " b { display: block; margin-top: -20px; height: 20px; background: blue }"
    }).page();
    Expect.color(page.colorAt(50, 10), "#ff0000");
});

suite.test("z-index", "leaves the positioned descendants of floats and inline blocks to the parent context", (runner) => {
    for (const layout of ["float: left", "display: inline-block; vertical-align: top"]) {
        const page = runner.render({
            xml: "<r><f><p/></f><g/></r>",
            css: "f, g { display: block; " + layout + "; width: 100px; height: 50px } f { background: red }"
                + " g { margin-left: -100px; background: lime } p { display: block; position: relative; height: 50px; background: blue }"
        }).page();
        Expect.color(page.colorAt(50, 25), "#0000ff", layout);
    }
});

suite.test("z-index", "paints each inline box with its content before the next one", (runner) => {
    const page = runner.render({
        xml: "<r><a>one</a><b>two</b></r>",
        css: "b { margin-left: -36px; background: blue }"
    }).page();
    const background = page.records.findIndex((record) => record.kind === "fill" && Color.same(record.color.rgb, "#0000ff"));
    const glyph = page.records.findIndex((record) => record.kind === "glyph");
    assert.ok(background > glyph, "the second background covers the first text");
});

suite.test("z-index", "paints the borders of a table after all the cell backgrounds", (runner) => {
    const page = runner.render({
        xml: "<r><t><w><d/><d/></w></t></r>",
        css: "t { display: table; border-spacing: 0 } w { display: table-row }"
            + " d { display: table-cell; width: 40px; height: 20px; border: 4px solid #123456; background: lime }"
    }).page();
    const colors = page.records.map((record) => record.color === undefined ? "" : Color.hex(record.color.rgb));
    assert.ok(colors.indexOf("#123456") > colors.lastIndexOf("#00ff00"));
});

suite.test("z-index", "layers the backgrounds of a table from the table up to the cells", (runner) => {
    const layers = [["t", "#800000"], ["g", "#008000"], ["k", "#000080"], ["x", "#808000"], ["w", "#800080"], ["d", "#008080"]];
    const roles = "t { display: table; border-spacing: 0 } g { display: table-column-group } k { display: table-column }"
        + " x { display: table-row-group } w { display: table-row } d { display: table-cell; width: 40px; height: 20px }";
    for (let count = 1; count <= layers.length; count++) {
        const painted = layers.slice(0, count).map(([name, color]) => " " + name + " { background: " + color + " }").join("");
        const page = runner.render({ xml: "<r><t><g><k/></g><x><w><d/></w></x></t></r>", css: roles + painted }).page();
        Expect.color(page.colorAt(10, 10), layers[count - 1][1], layers[count - 1][0] + " over the layers before it");
    }
});
