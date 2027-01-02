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
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const GREEN = "#00ff00";
const BLUE = "#0000ff";

class RunIn {
    render(runner, content, css = "") {
        return runner.render({
            xml: "<r><c>" + content + "</c></r>", files: { "x.png": new PngWriter().solid(20, 10, [0, 0, 255]) },
            css: "c { display: block; width: 200px } a { display: run-in } b { display: block } " + css
        }).page();
    }

    sameLine(page, first, second, message) {
        Expect.near(page.find(second).y, page.find(first).y, message);
    }

    nextLine(page, first, second, message) {
        Expect.near(page.find(second).y - page.find(first).y, 20, message);
    }
}

const suite = new SpecSuite("css-display-4-run-in");
const fixture = new RunIn();

suite.test("run-in", "formats the dictionary of the example (§7)", (runner) => {
    const page = fixture.render(runner, "<a>dog</a><b>an animal</b><a>oak</a><b>a tree</b>", "a::after { content: \": \" }");
    assert.deepEqual(page.strings(), ["dog: an animal", "oak: a tree"]);
});

suite.test("run-in", "a flow-root run-in keeps its blocks and is one inline box (§7)", (runner) => {
    const page = fixture.render(runner, "<a>x<d>z</d></a><b>y</b>", "a { display: run-in flow-root } d { display: block }");
    fixture.nextLine(page, "x", "z", "the block is not inlinified");
    fixture.sameLine(page, "z", "y", "on the last baseline of the run-in");
    Expect.near(page.find("y").x, 12, "after the run-in");
});

suite.test("run-in", "flex, grid and table run-ins merge as inline-level boxes (§2.1, §7)", (runner) => {
    const cases = [["flex", ""], ["grid", "a { grid-auto-flow: column }"], ["table", "a { border-spacing: 0 } d { display: table-cell }"]];
    for (const [value, css] of cases) {
        const page = fixture.render(runner, "<a><d>x</d><d>w</d></a><b>y</b>", "a { display: run-in " + value + " } " + css);
        fixture.sameLine(page, "x", "w", value + " contents");
        fixture.sameLine(page, "x", "y", value + " merged");
        Expect.near(page.find("y").x, 24, value + " width");
    }
});

suite.test("run-in", "does not merge into a box that is not a plain block box (§7)", (runner) => {
    for (const css of ["display: flex", "display: grid", "display: table; border-spacing: 0", "overflow: hidden", "contain: layout"]) {
        fixture.nextLine(fixture.render(runner, "<a>x</a><b>y</b>", "b { " + css + " }"), "x", "y", css);
    }
});

suite.test("run-in", "without a block after it gets an anonymous block with the inline content that follows (§7)", (runner) => {
    const page = fixture.render(runner, "<a>x</a>u<a>w</a>v<d>z</d>", "d { display: flow-root }");
    assert.deepEqual(page.strings(), ["xu", "wv", "z"], "each sequence starts a block");
    assert.deepEqual(fixture.render(runner, "<a>x</a>").strings(), ["x"], "at the end of the container");
});

suite.test("run-in", "leaves the inline content before it in a block of its own (§7)", (runner) => {
    assert.deepEqual(fixture.render(runner, "u<a>x</a><b>y</b>").strings(), ["u", "xy"], "before a block");
    assert.deepEqual(fixture.render(runner, "u<a>x</a>v").strings(), ["u", "xv"], "before inline content");
});

suite.test("run-in", "collects the run-ins it meets on its way to the deepest block (§7)", (runner) => {
    const page = fixture.render(runner, "<a>x</a><b><a>w</a><d>y</d></b>", "d { display: block }");
    assert.deepEqual(page.strings(), ["xwy"]);
});

suite.test("run-in", "stops at a nested block formatting context (§7)", (runner) => {
    const page = fixture.render(runner, "<a>x</a><b><d>y</d></b>", "b { padding-left: 30px } d { display: flow-root }");
    Expect.near(page.find("x").x, 30, "inside the outer block");
    fixture.nextLine(page, "x", "y", "but not in the inner one");
});

suite.test("run-in", "takes along the floats between two run-ins (§7)", (runner) => {
    const page = fixture.render(runner, "<a>x</a><d/><a>w</a><b>y</b>", "b { padding-left: 30px } d { display: block; float: left; width: 10px;"
        + " height: 10px; background: " + BLUE + " }");
    Expect.near(page.box(BLUE).x, 30, "the float is in the block");
    assert.deepEqual(page.strings(), ["xwy"]);
    Expect.near(page.find("x").x, 40, "beside the float");
});

suite.test("run-in", "is followed by the block when only boxless content stands between them (§2.5, §7)", (runner) => {
    const page = fixture.render(runner, "<a>x</a> <d>q</d> <!-- n --> <b>y</b>", "d { display: none }");
    fixture.sameLine(page, "x", "y", "same line");
});

suite.test("run-in", "is formatted as if it had always been in the block (§7)", (runner) => {
    const page = fixture.render(runner, "<a>x</a><b>y</b>", "b { padding-left: 30px; text-indent: 20px; background: " + GREEN + " }");
    Expect.near(page.find("x").x, 50, "padding and indent of the block");
    Expect.near(page.find("y").x, 62, "content of the block");
    Expect.box(page.box(GREEN), { x: 0, width: 200, height: 20 }, "one line in the block");
    const aligned = fixture.render(runner, "<a>x</a><b>y</b>", "b { text-align: right }");
    Expect.near(aligned.find("x").x, 176, "alignment of the block");
});

suite.test("run-in", "starts at the content edge of a list item with an outside marker (§7)", (runner) => {
    const page = fixture.render(runner, "<a>x</a><b>y</b>", "b { display: list-item; list-style: decimal outside; margin-left: 40px }");
    assert.ok(page.text().includes("1."), "marker");
    Expect.near(page.find("x").x, 40, "run-in");
    Expect.near(page.find("y").x, 52, "content");
});

suite.test("run-in", "counts for the first formatted line of the block (§7)", (runner) => {
    const color = (content) => fixture.render(runner, content, "c { width: 48px } b::first-line { color: " + BLUE + " }").find("yy").glyphs[0].color.rgb;
    assert.deepEqual(color("<a>x </a><b>yy</b>"), [0, 0, 1], "still on the first line");
    assert.deepEqual(color("<a>xxxx </a><b>yy</b>"), [0, 0, 0], "the run-in fills the first line");
});

suite.test("run-in", "a run-in list item brings its marker (§2.3, §7)", (runner) => {
    const page = fixture.render(runner, "<a>x</a><b>y</b>", "a { display: run-in list-item; list-style: decimal inside }");
    fixture.sameLine(page, "x", "y", "merged");
    fixture.sameLine(page, "1.", "x", "marker in the line");
    assert.ok(page.find("1.").x < page.find("x").x, "marker first");
});

suite.test("run-in", "a replaced element runs in too (§2.1, §7)", (runner) => {
    const page = fixture.render(runner, "<a/><b>y</b>", "a { content: url(x.png); width: 20px; height: 10px }");
    Expect.near(page.find("y").x, 20, "after the image");
});

suite.test("run-in", "wraps with the text of the block (§7)", (runner) => {
    assert.deepEqual(fixture.render(runner, "<a>aa bb</a><b>y zz</b>", "c { width: 48px }").strings(), ["aa", "bby", "zz"]);
});
