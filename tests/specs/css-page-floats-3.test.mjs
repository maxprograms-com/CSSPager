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

class Floating {
    render(runner, css, xml = "<r><a/><p>text</p></r>") {
        return runner.render({
            xml, css: "a { display: block; width: 100px; height: 50px; background: red; " + css + " } p { display: block; margin: 0 }"
        });
    }

    box(runner, css) {
        return this.render(runner, css).page().box("#ff0000");
    }

    sized(runner, css, xml) {
        return this.render(runner, css + " } q { display: block; height: 100px", xml);
    }

    long(runner, css) {
        // Five blocks of 100px precede the float and twelve follow it, which makes three pages.
        return this.sized(runner, css, "<r>" + "<q/>".repeat(5) + "<a/>" + "<q/>".repeat(12) + "</r>");
    }

    pageOfRed(rendered) {
        return rendered.pages.findIndex((page) => page.has("#ff0000")) + 1;
    }

    columns(runner, css, content, extra = "") {
        return runner.render({
            xml: "<r><c>" + content + "</c></r>",
            css: "c { display: block; column-count: 2; column-gap: 20px; width: 220px; height: 200px; column-fill: auto }"
                + " p { display: block; margin: 0 } q { display: block; height: 200px }"
                + " a, b { display: block; width: 100px; height: 50px; background: red; " + css + " } " + extra
        }).page();
    }

    corners(page) {
        return page.boxes("#ff0000").map((box) => [Math.round(box.x), Math.round(box.y)])
            .sort((first, second) => first[0] - second[0] || first[1] - second[1]);
    }
}

const suite = new SpecSuite("css-page-floats-3");
const floating = new Floating();

suite.test("float", "takes boxes to the line-relative and block-relative edges", (runner) => {
    Expect.box(floating.box(runner, "float: left"), { x: 0, y: 0 }, "left");
    Expect.box(floating.box(runner, "float: right"), { x: 300, y: 0 }, "right");
    Expect.box(floating.box(runner, "float: inline-start"), { x: 0 }, "inline-start");
    Expect.box(floating.box(runner, "float: inline-end"), { x: 300 }, "inline-end");
    Expect.box(floating.box(runner, "float: none"), { x: 0 }, "none");
    Expect.box(floating.box(runner, "float: bottom; float-reference: page"), { y: 550 }, "page bottom");
    Expect.box(floating.box(runner, "float: block-end; float-reference: page"), { y: 550 }, "block-end");
    Expect.box(floating.render(runner, "float: top; float-reference: page", "<r><p>text</p><a/></r>").page().box("#ff0000"), { y: 0 }, "page top");
    Expect.box(floating.box(runner, "float: right; float: middle"), { x: 300 }, "invalid value");
});

suite.test("float", "lets text wrap beside a floated box", (runner) => {
    const page = floating.render(runner, "float: left").page();
    Expect.near(page.find("text").x, 100, "text beside the float");
});

suite.test("float-reference", "chooses what the float is placed against", (runner) => {
    const at = (value) => floating.render(runner, "float: bottom; float-reference: " + value,
        "<r><p>text</p><a/><p>more</p></r>").page().box("#ff0000");
    Expect.box(at("page"), { y: 550 }, "page");
    // §3.2: against a line box block-end behaves like inline-end.
    Expect.box(at("inline"), { x: 300, y: 20 }, "inline");
});

suite.test("float-reference", "places a float against the column it is in", (runner) => {
    const rendered = runner.render({
        xml: "<r><c><p>one</p><a/><p>two</p></c></r>",
        css: "c { display: block; column-count: 2; column-gap: 20px; width: 220px; height: 200px; column-fill: auto } p { display: block; margin: 0 } "
            + "a { display: block; width: 100px; height: 50px; background: red; float: bottom; float-reference: column }"
    });
    Expect.box(rendered.page().box("#ff0000"), { x: 0, y: 150 }, "bottom of the first column");
});

suite.test("float-offset", "moves a page float from its edge toward the middle", (runner) => {
    Expect.box(floating.box(runner, "float: top; float-reference: page; float-offset: 30px"), { y: 30 }, "from the top");
    Expect.box(floating.box(runner, "float: bottom; float-reference: page; float-offset: 30px"), { y: 520 }, "from the bottom");
});

suite.test("float-defer", "moves the float to another page of the flow", (runner) => {
    const at = (value) => floating.pageOfRed(floating.long(runner, "float: top; float-reference: page; float-defer: " + value));
    assert.equal(at("none"), 1, "none");
    assert.equal(at("0"), 1, "zero is none");
    assert.equal(at("1"), 2, "one page later");
    assert.equal(at("last"), 3, "last page");
    assert.equal(at("9"), 3, "beyond the last page is the last page");
    assert.equal(at("-1"), 3, "counted from the end");
    assert.equal(at("-2"), 2, "next to last");
    assert.equal(at("-9"), 1, "a page that does not exist is zero");
    assert.equal(at("1; float-defer: 1.5"), 2, "invalid value");
});

suite.test("float", "snap-block floats a box only near a block edge", (runner) => {
    const at = (blocks, value) => floating.sized(runner, "float: " + value + "; float-reference: page", "<r>" + "<q/>".repeat(blocks) + "<a/></r>")
        .page().box("#ff0000").y;
    Expect.near(at(5, "snap-block(60px)"), 550, "near the end");
    Expect.near(at(1, "snap-block(120px)"), 0, "near the start");
    Expect.near(at(2, "snap-block(60px)"), 200, "far from both stays");
    Expect.near(at(1, "snap-block"), 100, "2em by default");
    Expect.near(at(5, "snap-block(60px, start)"), 500, "only the start is asked for");
});

suite.test("float", "snap-inline floats a box to the nearer end of the line", (runner) => {
    const at = (xml) => floating.render(runner, "float: snap-inline", xml).page().box("#ff0000").x;
    Expect.near(at("<r><p><a/>text</p></r>"), 0, "start");
    Expect.near(at("<r><p>abcdefghijklmnopqrstuvwxyz<a/></p></r>"), 300, "end");
});

suite.test("float-offset", "takes a percentage of the room left over", (runner) => {
    Expect.box(floating.box(runner, "float: top; float-reference: page; float-offset: 10%"), { y: 55 }, "block axis");
    Expect.box(floating.box(runner, "float: left; float-offset: 10%"), { x: 30 }, "inline axis");
    Expect.box(floating.box(runner, "float: left; float-offset: 0"), { x: 0 }, "initial");
});

suite.test("clear", "stops a later page float from sharing the edge", (runner) => {
    const pages = (clear) => floating.sized(runner, "float: bottom; float-reference: page; clear: " + clear,
        "<r><a/><a/>" + "<q/>".repeat(12) + "</r>").pages.map((page) => page.boxes("#ff0000").length).slice(0, 2);
    assert.deepEqual(pages("none"), [2, 0], "none");
    assert.deepEqual(pages("top"), [2, 0], "the other edge");
    assert.deepEqual(pages("bottom"), [1, 1], "bottom");
    assert.deepEqual(pages("block-end"), [1, 1], "block-end");
});

suite.test("clear", "moves a box below earlier floats", (runner) => {
    const at = (side, value) => runner.render({
        xml: "<r><a/><b/></r>", css: "a { float: " + side + "; width: 100px; height: 50px; background: red } b { display: block; height: 20px; width: 100px;"
            + " background: blue; clear: " + value + " }"
    }).page().box("#0000ff");
    for (const [side, value, y] of [["left", "none", 0], ["left", "left", 50], ["left", "right", 0], ["left", "both", 50], ["right", "right", 50],
        ["left", "inline-start", 50], ["right", "inline-end", 50]]) {
        Expect.box(at(side, value), { y }, side + " " + value);
    }
});

suite.test("float", "takes block values as inline values against a line box", (runner) => {
    Expect.box(floating.box(runner, "float: block-start"), { x: 0, y: 0 }, "block-start");
    Expect.box(floating.box(runner, "float: block-end"), { x: 300, y: 0 }, "block-end");
    Expect.box(floating.box(runner, "float: top"), { x: 0, y: 0 }, "top");
    Expect.box(floating.box(runner, "float: bottom"), { x: 300, y: 0 }, "bottom");
    // §3.1: outside a column or a region those references are the line box.
    Expect.box(floating.box(runner, "float: bottom; float-reference: column"), { x: 300, y: 0 }, "not in a column");
    Expect.box(floating.box(runner, "float: bottom; float-reference: region"), { x: 300, y: 0 }, "not in a region");
});

suite.test("float", "maps its values with the direction and the writing mode of the containing block", (runner) => {
    const at = (mode, value) => floating.render(runner, "float: " + value + "; float-reference: page", "<r><a/></r>").page().box("#ff0000");
    const rtl = (value) => runner.render({
        xml: "<r><a/></r>",
        css: "r { direction: rtl } a { display: block; width: 100px; height: 50px; background: red; float: " + value + " }"
    }).page().box("#ff0000");
    Expect.box(rtl("inline-start"), { x: 300 }, "rtl inline-start");
    Expect.box(rtl("inline-end"), { x: 0 }, "rtl inline-end");
    Expect.box(rtl("left"), { x: 0 }, "rtl left");
    Expect.box(rtl("block-start; float-reference: page"), { x: 300, y: 0 }, "rtl block-start takes the line start");
    Expect.box(at("", "top"), { x: 0, y: 0 }, "top takes the line start");
    const vertical = (value) => runner.render({
        xml: "<r><a/></r>",
        css: "r { writing-mode: vertical-rl } a { display: block; width: 100px; height: 50px; background: red; float: " + value
            + "; float-reference: page }"
    }).page().box("#ff0000");
    Expect.box(vertical("right"), { x: 300, y: 0 }, "vertical right is block-start");
    Expect.box(vertical("left"), { x: 0, y: 0 }, "vertical left is block-end");
    Expect.box(vertical("top"), { y: 0 }, "vertical top is inline-start");
    Expect.box(vertical("bottom"), { y: 550 }, "vertical bottom is inline-end");
});

suite.test("float", "limits a block float to the inline size of its reference", (runner) => {
    const box = floating.box(runner, "float: top; float-reference: page; width: 600px");
    Expect.box(box, { x: 0, width: 400 }, "max-width 100%");
});

suite.test("float", "takes one or two distances and a side for snap-block and snap-inline", (runner) => {
    const block = (blocks, value) => floating.sized(runner, "float: " + value + "; float-reference: page", "<r>" + "<q/>".repeat(blocks)
        + "<a/></r>").page().box("#ff0000").y;
    Expect.near(block(1, "snap-block(120px 60px)"), 0, "distance from the start");
    Expect.near(block(5, "snap-block(10px 60px)"), 550, "distance from the end");
    Expect.near(block(2, "snap-block(600px)"), 550, "near both, the end wins");
    Expect.near(block(5, "snap-block(600px, end)"), 550, "end");
    const line = (value, text) => floating.render(runner, "float: " + value, "<r><p>" + text + "<a/></p></r>").page().box("#ff0000").x;
    Expect.near(line("snap-inline(500px)", "ab"), 300, "near both, the end wins");
    Expect.near(line("snap-inline(500px, left)", "ab"), 0, "left");
    Expect.near(line("snap-inline(500px, right)", "ab"), 300, "right");
    Expect.near(line("snap-inline(60px 10px)", "ab"), 0, "within the start distance");
});

suite.test("float-reference", "places floats against the column or the region of their anchor", (runner) => {
    const top = floating.columns(runner, "float: top; float-reference: column", "<q/><p>one</p><a/>");
    Expect.box(top.box("#ff0000"), { x: 120, y: 0 }, "top of the second column");
    const half = floating.columns(runner, "float: block-start; float-reference: column; width: 50%", "<p>one</p><a/>");
    Expect.box(half.box("#ff0000"), { x: 0, y: 0, width: 50 }, "block start and line start of the column");
    const region = runner.render({
        xml: "<r><x><p>one</p><a/><p>two</p></x><g/></r>",
        css: "x { flow-into: f } g { display: block; flow-from: f; width: 220px; height: 200px } p { display: block; margin: 0 }"
            + " a { display: block; width: 100px; height: 50px; background: red; float: bottom; float-reference: region }"
    }).page();
    Expect.box(region.box("#ff0000"), { x: 0, y: 150 }, "bottom of the region");
});

suite.test("float-reference", "places page floats before column floats", (runner) => {
    const page = floating.columns(runner, "float: bottom; float-reference: column", "<p>one</p><a/><b/>",
        "c { height: 600px } b { float-reference: page; background: blue }");
    Expect.box(page.box("#0000ff"), { y: 550 }, "page float");
    Expect.box(page.box("#ff0000"), { y: 500 }, "column float");
});

suite.test("float-defer", "counts columns for a float placed against a column", (runner) => {
    const rules = "float: top; float-reference: column; float-defer: ";
    const last = floating.columns(runner, rules + "last", "<p>one</p><a/><q/>");
    Expect.box(last.box("#ff0000"), { x: 120, y: 0 }, "last column");
    const beforeLast = floating.columns(runner, rules + "-2", "<q/><p>one</p><a/>");
    Expect.box(beforeLast.box("#ff0000"), { x: 0, y: 0 }, "next to last column");
    const inline = floating.long(runner, "float: left; float-defer: 1");
    assert.equal(floating.pageOfRed(inline), 1, "applies to page floats only");
});

suite.test("float", "stacks page floats and takes a new page when there is no room", (runner) => {
    const stacked = floating.sized(runner, "float: top; float-reference: page", "<r><a/><a/></r>").page();
    assert.deepEqual(floating.corners(stacked), [[0, 0], [0, 50]]);
    const full = floating.sized(runner, "float: top; float-reference: page; height: 250px", "<r><a/><a/><a/></r>");
    assert.deepEqual(full.pages.map((page) => page.boxes("#ff0000").length), [2, 1]);
});

suite.test("clear", "closes a column or a page only for the direction it names", (runner) => {
    const both = (clear) => floating.corners(floating.columns(runner, "float: bottom; float-reference: column; clear: " + clear,
        "<a/><a/><p>one</p>"));
    assert.deepEqual(both("none"), [[0, 100], [0, 150]], "none");
    assert.deepEqual(both("top"), [[0, 100], [0, 150]], "top");
    assert.deepEqual(both("bottom"), [[0, 150], [120, 150]], "bottom");
    const apart = floating.columns(runner, "float: top; float-reference: column; clear: top", "<a/><b/><p>one</p>",
        "b { float: bottom; clear: bottom }");
    assert.deepEqual(floating.corners(apart), [[0, 0], [0, 150]], "different positions share a column");
    const pages = floating.sized(runner, "float: top; float-reference: page; clear: top", "<r><a/><a/>" + "<q/>".repeat(12) + "</r>");
    assert.deepEqual(pages.pages.map((page) => page.boxes("#ff0000").length).slice(0, 2), [1, 1], "two pages");
});

suite.test("clear", "takes block and physical values for boxes after inline floats", (runner) => {
    const at = (side, value) => runner.render({
        xml: "<r><a/><b/></r>", css: "a { float: " + side + "; width: 100px; height: 50px; background: red } b { display: block; height: 20px; width: 100px;"
            + " background: blue; clear: " + value + " }"
    }).page().box("#0000ff");
    for (const [side, value] of [["left", "block-start"], ["right", "block-end"], ["left", "top"], ["right", "bottom"]]) {
        Expect.box(at(side, value), { y: 50 }, side + " " + value);
    }
});

suite.test("float-offset", "pushes away from the edge along the floated axis only", (runner) => {
    Expect.box(floating.box(runner, "float: right; float-offset: 10%"), { x: 270, y: 0 }, "from the right");
    Expect.box(floating.box(runner, "float: right; float-offset: 50%"), { x: 150 }, "centred");
    Expect.box(floating.box(runner, "float: left; float-offset: 2em; font-size: 20px"), { x: 40, y: 0 }, "em");
    Expect.box(floating.box(runner, "float: top; float-reference: page; float-offset: 30px"), { x: 0 }, "not across");
});

suite.test("float-offset", "pushes a column or region float away from its side", (runner) => {
    const left = floating.columns(runner, "float: left; float-reference: column; float-offset: 2em; font-size: 20px; width: 50px", "<a/>");
    Expect.box(left.box("#ff0000"), { x: 40, y: 0 }, "left");
    const right = floating.columns(runner, "float: right; float-reference: column; float-offset: 5px; width: 50px", "<a/>");
    Expect.box(right.box("#ff0000"), { x: 45, y: 0 }, "right");
});

suite.test(["float-reference", "float-offset", "float-defer"], "places floats against the regions of a chain", (runner) => {
    const at = (css) => runner.render({
        xml: "<r><x><a/></x><g/><h/></r>",
        css: "x { flow-into: f } g, h { display: block; flow-from: f; width: 220px; height: 200px }"
            + " a { display: block; width: 100px; height: 50px; background: red; float-reference: region; " + css + " }"
    }).page().box("#ff0000");
    Expect.box(at("float: right; float-offset: 50%"), { x: 60, y: 0 }, "centred in the region");
    Expect.box(at("float: top; float-defer: 1"), { x: 0, y: 200 }, "top of the following region");
});

suite.test(["float", "float-offset"], "keeps the offset and the margins between stacked page floats", (runner) => {
    const offset = floating.sized(runner, "float: bottom; float-reference: page; float-offset: 10px", "<r><a/><a/></r>").page();
    assert.deepEqual(floating.corners(offset), [[0, 480], [0, 540]], "offset");
    const margins = floating.sized(runner, "float: top; float-reference: page; margin: 5px", "<r><a/><a/></r>").page();
    assert.deepEqual(floating.corners(margins), [[5, 5], [5, 65]], "margin boxes do not overlap");
});

suite.test("clear", "closes a page for the inline direction it names", (runner) => {
    for (const clear of ["left", "inline-start"]) {
        const rendered = floating.sized(runner, "float: left; float-reference: page; clear: " + clear,
            "<r><a/><a/>" + "<q/>".repeat(12) + "</r>");
        assert.deepEqual(rendered.pages.map((page) => page.boxes("#ff0000").length).slice(0, 2), [1, 1], clear);
    }
});

suite.test("clear", "moves a later inline float below an earlier one of the named side", (runner) => {
    for (const [side, clear, x] of [["left", "left", 0], ["left", "inline-start", 0], ["right", "right", 300], ["right", "inline-end", 300]]) {
        const page = runner.render({
            xml: "<r><a/><b/></r>",
            css: "a, b { float: " + side + "; width: 100px; height: 50px; background: red } b { background: blue; clear: " + clear + " }"
        }).page();
        Expect.box(page.box("#0000ff"), { x, y: 50 }, side + " " + clear);
    }
});

suite.test("float", "keeps a snapped box a float wherever it lands, two ems being the default reach", (runner) => {
    const far = runner.render({
        xml: "<r>" + "<q/>".repeat(2) + "<a>ab</a></r>",
        css: "q { display: block; height: 100px } a { display: block; background: red; float: snap-block(60px); float-reference: page }"
    }).page();
    Expect.near(far.box("#ff0000").width, 24, "shrink to fit");
    const line = (text) => floating.render(runner, "float: snap-inline", "<r><p>" + text + "<a/></p></r>").page().box("#ff0000").x;
    Expect.near(line("ab"), 0, "within two ems of the start");
    Expect.near(line("a".repeat(31)), 300, "within two ems of the end");
});

suite.test("float", "lets text flow on both sides of a page float", (runner) => {
    const page = floating.render(runner, "float: left; float-reference: page; float-offset: 150px", "<r><a/><p>"
        + "aaaa ".repeat(12) + "</p></r>").page();
    const first = page.lines().filter((line) => line.y < 50).flatMap((line) => line.glyphs).filter((glyph) => glyph.text !== " ");
    assert.ok(first.some((glyph) => glyph.x < 150), "before");
    assert.ok(first.some((glyph) => glyph.x >= 250), "after");
    assert.ok(first.every((glyph) => glyph.x + glyph.width <= 150.5 || glyph.x >= 249.5), "not over the float");
});
