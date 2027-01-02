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

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";

class Display {
    render(runner, css, content = "<a>x</a><b>y</b>") {
        return runner.render({
            xml: "<r><c>" + content + "</c></r>", files: { "x.png": new PngWriter().solid(20, 10, [0, 0, 255]) }, css: "c { display: block; width: 200px } a { background: " + RED + " } b { background: " + GREEN
                + " } d { background: " + BLUE + " } " + css
        }).page();
    }

    order(page) {
        return page.lines().flatMap((line) => line.glyphs).filter((glyph) => glyph.text.trim() !== "").map((glyph) => glyph.text).join("");
    }
}

const suite = new SpecSuite("css-display-4");
const fixture = new Display();

suite.test("display", "inline is the initial value and block takes a line of its own", (runner) => {
    const inline = fixture.render(runner, "");
    Expect.near(inline.box(GREEN).x, 12, "inline follows");
    Expect.near(inline.box(RED).width, 12, "inline width");
    for (const value of ["block", "flow", "block flow", "flow-root", "block flow-root"]) {
        const page = fixture.render(runner, "a, b { display: " + value + " }");
        Expect.box(page.box(GREEN), { x: 0, width: 200 }, value);
    }
    Expect.box(fixture.render(runner, "a, b { display: block; display: banner }").box(GREEN), { x: 0, width: 200 }, "invalid value");
});

suite.test("display", "none makes no box and contents only drops the element's own box", (runner) => {
    const none = fixture.render(runner, "a { display: none }");
    assert.equal(none.has(RED), false);
    assert.equal(none.text(), "y");
    const contents = fixture.render(runner, "a { display: contents; font-size: 40px; border: 5px solid " + BLUE + " }");
    assert.equal(contents.has(RED), false, "no background");
    assert.equal(contents.has(BLUE), false, "no border");
    Expect.near(contents.find("x").size, 40, "inheritance is kept");
});

suite.test("display", "flow-root and block flow-root contain their floats and margins", (runner) => {
    const height = (value) => fixture.render(runner, "a { display: " + value + "; background: " + RED + " } d { display: block; float: left; width: 10px;"
        + " height: 40px; margin-top: 10px }", "<a><d/></a>").box(RED).height;
    Expect.near(height("flow-root"), 50, "flow-root");
    assert.throws(() => height("block"), /Nothing painted/, "block collapses around a float");
});

suite.test("display", "inline-block is an atomic inline with a width and height", (runner) => {
    for (const value of ["inline-block", "inline flow-root"]) {
        const page = fixture.render(runner, "a { display: " + value + "; width: 50px; height: 40px }");
        Expect.box(page.box(RED), { x: 0, width: 50, height: 40 }, value);
        Expect.near(page.box(GREEN).x, 50, value + " next");
    }
});

suite.test("display", "table, flex and grid keywords make those boxes", (runner) => {
    const cases = [
        ["flex", { x: 0, width: 400 }, 12], ["block flex", { x: 0, width: 400 }, 12], ["inline-flex", { x: 0, width: 24 }, 12],
        ["inline flex", { x: 0, width: 24 }, 12], ["grid", { x: 0, width: 400 }, 0], ["block grid", { x: 0, width: 400 }, 0],
        ["inline-grid", { x: 0, width: 12 }, 0], ["table", { x: 0, width: 24 }, 12], ["inline-table", { x: 0, width: 24 }, 12]
    ];
    for (const [value, box, secondX] of cases) {
        const page = fixture.render(runner, "c { display: " + value + "; width: auto; background: " + BLUE
            + "; border-spacing: 0 } a, b { background: transparent }");
        Expect.box(page.box(BLUE), box, value);
        Expect.near(page.find("y").x, secondX, value + " second item");
    }
});

suite.test("display", "table internal values lay out as a table", (runner) => {
    const page = fixture.render(runner, "c { display: table; border-spacing: 0 } h { display: table-header-group } f { display: table-footer-group }"
        + " g { display: table-row-group } w { display: table-row } a, b, d { display: table-cell } n { display: table-column }"
        + " m { display: table-column-group }", "<m><n/></m><f><w><d>f</d></w></f><g><w><b>g</b></w></g><h><w><a>h</a></w></h>");
    assert.equal(fixture.order(page), "hgf", "header first and footer last");
});

suite.test("display", "list-item adds a marker", (runner) => {
    for (const value of ["list-item", "block list-item", "flow list-item"]) {
        const page = fixture.render(runner, "a { display: " + value + "; margin-left: 40px; list-style-type: decimal }", "<a>x</a>");
        assert.ok(page.text().includes("1."), value);
        Expect.near(page.find("x").x, 40, value);
    }
});

suite.test("display", "run-in and ruby values are accepted", (runner) => {
    const ruby = fixture.render(runner, "a { display: ruby } t { display: ruby-text }", "<a>x<t>y</t></a>");
    assert.ok(ruby.find("y").y < ruby.find("x").y, "ruby text above its base");
});

suite.test("display", "a run-in box merges into the following block and otherwise stands as a block", (runner) => {
    const css = "a { display: run-in } b { display: block } d { display: flow-root }";
    const merged = fixture.render(runner, css, "<a>x</a><b>y</b>");
    Expect.near(merged.find("y").y, merged.find("x").y, "same line");
    assert.equal(fixture.order(merged), "xy", "run-in first");
    for (const content of ["<a>x</a><d>y</d>", "<a>x</a>y"]) {
        const page = fixture.render(runner, css, content);
        if (content.includes("<d>")) {
            Expect.near(page.find("y").y - page.find("x").y, 20, "a new formatting context takes no run-in");
        } else {
            Expect.near(page.find("y").y, page.find("x").y, "anonymous block with the following inline content");
        }
    }
});

suite.test("display", "keywords combine in any order and combinations outside the grammar are invalid", (runner) => {
    for (const [value, expected] of [["flow block", { x: 0, width: 200 }], ["list-item block flow-root", { x: 0, width: 200 }],
        ["table block", { x: 0 }], ["flex inline", { x: 12, width: 12 }]]) {
        const page = fixture.render(runner, "b { display: " + value + "; list-style-type: none; border-spacing: 0 }");
        Expect.box(page.box(GREEN), expected, value);
    }
    for (const value of ["block inline", "flex list-item", "table-cell block", "contents block", "none inline", "inline-block flow"]) {
        Expect.box(fixture.render(runner, "b { display: block; display: " + value + " }").box(GREEN), { x: 0, width: 200 }, "invalid " + value);
    }
});

suite.test("display", "blockification of floats, absolute boxes, flex items and the root", (runner) => {
    for (const css of ["a { float: left; width: 30px; height: 30px }", "a { position: absolute; width: 30px; height: 30px }"]) {
        const page = fixture.render(runner, css, "<a>x</a>");
        Expect.box(page.box(RED), { width: 30, height: 30 }, css);
    }
    const flex = fixture.render(runner, "c { display: flex } a { width: 30px; height: 30px }", "<a>x</a>");
    Expect.box(flex.box(RED), { width: 30, height: 30 }, "flex item");
});

suite.test("display", "run-in sequences go after the marker, before ::before and into the deepest block (§7)", (runner) => {
    const text = (css, content) => fixture.order(fixture.render(runner, "a { display: run-in } b { display: block } d { display: block } "
        + css, content));
    const same = fixture.render(runner, "a { display: run-in } b { display: block } a::after { content: \":\" }",
        "<a>x</a><a>w</a><b>y</b>");
    assert.equal(fixture.order(same), "x:w:y", "consecutive run-ins");
    Expect.near(same.find("x").y, same.find("y").y, "one line");
    assert.equal(text("b::before { content: \"p\" }", "<a>x</a><b>y</b>"), "xpy", "before the ::before box");
    assert.equal(text("", "<a>x</a><b><d>y</d></b>"), "xy", "recursion into the first block inside");
    const nested = fixture.render(runner, "a { display: run-in } b, d { display: block }", "<a>x</a><b><d>y</d></b>");
    Expect.near(nested.find("x").y, nested.find("y").y, "in the deepest paragraph");
    const marked = fixture.render(runner, "a { display: run-in } b { display: list-item; list-style-position: inside }",
        "<a>x</a><b>y</b>");
    assert.ok(marked.find("x").x > 0, "after the marker");
    const spaced = fixture.render(runner, "a { display: run-in } b { display: block } d { position: absolute; top: 100px }",
        "<a>x</a> <d>q</d> <a>w</a> <b>y</b>");
    Expect.near(spaced.find("x").y, spaced.find("y").y, "white space and out of flow boxes do not end the sequence");
    Expect.near(spaced.find("w").y, spaced.find("y").y, "second run-in");
    const inlined = fixture.render(runner, "a { display: run-in } d { display: block } b { display: block }", "<a>x<d>z</d></a><b>y</b>");
    Expect.near(inlined.find("z").y, inlined.find("y").y, "a flow run-in inlinifies its contents");
    const inherited = fixture.render(runner, "a { display: run-in } b { display: block; font-size: 10px }", "<a>x</a><b>y</b>");
    Expect.near(inherited.find("x").size, 20, "inheritance follows the element tree");
    const letter = fixture.render(runner, "a { display: run-in } b { display: block } b::first-letter { color: " + BLUE + " }",
        "<a>x</a><b>y</b>");
    assert.deepEqual(letter.find("x").glyphs[0].color.rgb, [0, 0, 1], "the first letter is in the run-in");
    assert.deepEqual(letter.find("y").glyphs[0].color.rgb, [0, 0, 0]);
});

suite.test("display", "misparented table boxes are wrapped and replaced elements take no internal type (§2.4)", (runner) => {
    const cells = fixture.render(runner, "a, b { display: table-cell; width: 40px }");
    Expect.near(cells.box(GREEN).y, cells.box(RED).y, "cells share an anonymous row");
    Expect.near(cells.box(GREEN).x, 40, "side by side");
    const rows = fixture.render(runner, "c { display: table; border-spacing: 0 } a, b { display: table-row }");
    Expect.near(rows.box(GREEN).y, 20, "rows get an anonymous row group");
    const float = fixture.render(runner, "a { display: table-cell } d { display: block; float: left; width: 10px; height: 40px }",
        "<a><d/></a>");
    Expect.box(float.box(RED), { height: 40 }, "a table cell is a flow root");
    const replaced = fixture.render(runner, "a { display: table-cell; content: url(x.png); width: 20px; height: 10px }", "p<a/>q");
    Expect.near(replaced.find("q").x, 32, "handled as inline");
});

suite.test("display", "boxes are generated for contents and none as the specification describes (§2.5)", (runner) => {
    const contents = fixture.render(runner, "a { display: contents } a::before { content: \"p\" } a::after { content: \"s\" }",
        "<a>x</a>");
    assert.equal(contents.text(), "pxs", "pseudo-elements are still generated");
    const items = fixture.render(runner, "c { display: flex } a { display: contents } b, d { width: 40px; height: 20px }",
        "<a><b/><d/></a>");
    Expect.near(items.box(BLUE).x, 40, "children become flex items of the parent");
    const none = fixture.render(runner, "a { display: none } d { display: block }", "<a><d>z</d></a><b>y</b>");
    assert.equal(none.text(), "y", "descendants generate nothing");
    const image = fixture.render(runner, "a { display: contents; content: url(x.png) }", "<a>x</a><b>y</b>");
    assert.equal(image.text(), "y", "contents is none on a replaced element");
    assert.equal(image.images().length, 0);
    for (const value of ["none", "contents"]) {
        const floated = fixture.render(runner, "a { display: " + value + "; float: left; width: 30px; height: 30px }", "<a>x</a>");
        assert.equal(floated.has(RED), false, value + " is not blockified");
    }
});

suite.test("display", "blockifies internal boxes and the root element (§2.7, §2.8)", (runner) => {
    const cell = fixture.render(runner, "a { display: table-cell; position: absolute; left: 10px; top: 10px; width: 50px; height: 30px }",
        "<a>x</a>");
    Expect.box(cell.box(RED), { x: 10, y: 10, width: 50, height: 30 }, "a blockified cell");
    for (const value of ["contents", "inline"]) {
        const page = fixture.render(runner, "r { display: " + value + "; border-top: 5px solid " + BLUE + " }");
        Expect.box(page.box(BLUE), { width: 400, height: 5 }, "root " + value);
    }
});

suite.test("display", "inline list items and ruby by their outer types (§2.2, §2.3)", (runner) => {
    const list = fixture.render(runner, "a { display: inline list-item; list-style-type: decimal }", "<b>y</b><a>x</a>");
    Expect.near(list.find("x").y, list.find("y").y, "inline list item");
    assert.ok(list.find("x").x > 24, "with a marker before its content");
    for (const value of ["list-item table", "list-item grid", "list-item ruby"]) {
        Expect.box(fixture.render(runner, "b { display: block; display: " + value + " }").box(GREEN), { x: 0, width: 200 }, value);
    }
    const inline = fixture.render(runner, "a { display: ruby }");
    Expect.near(inline.find("x").y, inline.find("y").y, "ruby defaults to inline");
    const block = fixture.render(runner, "a { display: block ruby }");
    Expect.near(block.find("y").y - block.find("x").y, 20, "block ruby");
    const inlined = fixture.render(runner, "a { display: ruby } d { display: block }", "<a>x<d>z</d></a>");
    Expect.near(inlined.find("x").y, inlined.find("z").y, "a ruby container inlinifies its contents");
});

suite.test("visibility", "force-hidden hides the descendants too and hidden boxes still count (§6)", (runner) => {
    const forced = fixture.render(runner, "a { display: block; visibility: force-hidden } d { display: block; visibility: visible }",
        "<a>x<d>z</d></a><b>y</b>");
    assert.equal(forced.text(), "y");
    assert.equal(forced.has(BLUE), false);
    const counted = fixture.render(runner, "a { visibility: hidden; counter-increment: n } b { counter-increment: n } "
        + "b::after { content: counter(n) }");
    assert.equal(counted.text(), "y2");
});

suite.test("display", "table captions are flow roots and an inlinified block stays a block container (§2.4, §2.7)", (runner) => {
    const caption = fixture.render(runner, "c { display: table } a { display: table-caption } d { display: block; float: left; width: 10px;"
        + " height: 40px }", "<a><d/></a>");
    Expect.box(caption.box(RED), { height: 40 }, "the caption contains its float");
    const inlined = fixture.render(runner, "a { display: ruby } d { display: block; width: 30px }", "<a><d>z</d></a>");
    Expect.near(inlined.box(BLUE).width, 30, "a width still applies");
});

suite.test("display-visibility", "none makes display compute to none (§3)", (runner) => {
    const hidden = fixture.render(runner, "a, b { display: block } a { display-visibility: none }");
    assert.equal(hidden.text(), "y");
    Expect.near(hidden.box(GREEN).y, 0, "no space is kept");
    const shown = fixture.render(runner, "a { display-visibility: none; display-visibility: normal }");
    assert.equal(fixture.order(shown), "xy", "normal");
    const invalid = fixture.render(runner, "a { display-visibility: hidden }");
    assert.equal(fixture.order(invalid), "xy", "invalid value");
    const child = fixture.render(runner, "a { display-visibility: none } d { display-visibility: normal }", "<a><d>z</d></a><b>y</b>");
    assert.equal(child.text(), "y", "descendants generate nothing");
    const pseudo = fixture.render(runner, "a::before { content: \"p\"; display-visibility: none }", "<a>x</a>");
    assert.equal(pseudo.text(), "x", "on a pseudo-element");
    const counted = fixture.render(runner, "a { display-visibility: none; counter-increment: n } b { counter-increment: n } "
        + "b::after { content: counter(n) }");
    assert.equal(counted.text(), "y1", "a box that is not generated increments nothing");
});

suite.test("visibility", "invisible boxes cannot be interacted with, so they make no link (§6)", (runner) => {
    const links = (css) => runner.render({
        xml: "<r><p><x>go</x></p></r>", css: "p { display: block } x { -csspager-link: \"https://example.org/\" } " + css
    }).page().links().length;
    assert.equal(links(""), 1, "visible");
    for (const value of ["hidden", "force-hidden", "collapse"]) {
        assert.equal(links("x { visibility: " + value + " }"), 0, value);
    }
});

suite.test("reading-flow", "leaves the grid of the example where it is (§5)", (runner) => {
    const css = (flow) => "c { display: grid; width: 150px; grid-template-columns: repeat(3, 50px); grid-template-areas: \"d b b\" \"e e a\";"
        + " reading-flow: " + flow + " } a { grid-area: a } b { grid-area: b } d { grid-area: d } e { grid-area: e }";
    for (const flow of ["grid-rows", "grid-columns"]) {
        const page = fixture.render(runner, css(flow), "<a>1</a><b>2</b><e>3</e><d>4</d>");
        assert.deepEqual(page.strings(), fixture.render(runner, css("normal"), "<a>1</a><b>2</b><e>3</e><d>4</d>").strings(), flow);
        Expect.near(page.find("4").x, 0, flow);
        Expect.near(page.find("1").y - page.find("4").y, 20, flow);
    }
});

suite.test("order", "lays flex and grid items out by order then document order", (runner) => {
    const content = "<a>a</a><b>b</b><d>d</d>";
    for (const display of ["flex", "grid; grid-auto-flow: column; justify-content: start"]) {
        const at = (css) => fixture.order(fixture.render(runner, "c { display: " + display + " } " + css, content));
        assert.equal(at(""), "abd", display + " initial");
        assert.equal(at("a { order: 1 }"), "bda", display + " positive");
        assert.equal(at("d { order: -1 }"), "dab", display + " negative");
        assert.equal(at("a { order: 2 } b { order: 1 } d { order: 1 }"), "bda", display + " ties keep document order");
        assert.equal(at("a { order: 1; order: 1.5 }"), "bda", display + " number is invalid");
    }
});

suite.test("order", "has no effect on block layout", (runner) => {
    assert.equal(fixture.order(fixture.render(runner, "a, b { display: block } a { order: 1 }")), "xy");
});

suite.test("visibility", "hidden and collapse paint nothing but keep the space", (runner) => {
    for (const value of ["hidden", "collapse"]) {
        const page = fixture.render(runner, "a, b { display: block } a { visibility: " + value + "; height: 20px }");
        assert.equal(page.has(RED), false, value);
        assert.equal(page.text(), "y", value);
        Expect.near(page.box(GREEN).y, 20, value + " keeps space");
    }
});

suite.test("visibility", "is inherited and a child can be visible again", (runner) => {
    const page = fixture.render(runner, "a { display: block; visibility: hidden } d { display: block; visibility: visible }", "<a>x<d>z</d></a>");
    assert.equal(page.text(), "z");
    assert.equal(page.has(BLUE), true);
    assert.equal(fixture.render(runner, "a { visibility: hidden; visibility: none }").text(), "y", "invalid value");
});

suite.test("visibility", "collapse removes a table row or column", (runner) => {
    const table = "c { display: table; width: auto; border-spacing: 0 } w { display: table-row } a, b, d { display: table-cell; width: 50px; height: 20px } ";
    const row = fixture.render(runner, table + "w.h { visibility: collapse } v { display: table-row; visibility: collapse }",
        "<w><a>x</a></w><v><b>y</b></v><w><d>z</d></w>");
    Expect.near(row.box(BLUE).y, 20, "row removed");
    const column = fixture.render(runner, table + "n { display: table-column } m { display: table-column; visibility: collapse }",
        "<n/><m/><n/><w><a>x</a><b>y</b><d>z</d></w>");
    Expect.near(column.box(BLUE).x, 50, "column removed");
});

suite.test("reading-flow", "changes the reading order and not the painting of the items", (runner) => {
    const content = "<a>a</a><b>b</b><d>d</d>";
    const places = (value) => {
        const page = fixture.render(runner, "c { display: flex; flex-direction: row-reverse; reading-flow: " + value + " }", content);
        return ["a", "b", "d"].map((letter) => Math.round(page.find(letter).x));
    };
    const expected = places("normal");
    assert.deepEqual(expected, [188, 176, 164]);
    for (const value of ["flex-visual", "flex-flow", "source-order", "grid-rows", "grid-columns", "grid-order"]) {
        assert.deepEqual(places(value), expected, value);
    }
});

suite.test("reading-order", "takes an integer and does not move the box", (runner) => {
    const content = "<a>a</a><b>b</b>";
    for (const value of ["0", "2", "-1", "1.5"]) {
        const page = fixture.render(runner, "c { display: flex; reading-flow: source-order } a { reading-order: " + value + " }", content);
        assert.equal(fixture.order(page), "ab", value);
    }
});
