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
const CYAN = "#00ffff";
const MAGENTA = "#ff00ff";

class FlexItems {
    render(runner, css, content = "<a/><b/><d/>") {
        return runner.render({
            xml: "<r><c>" + content + "</c></r>", files: { "x.png": new PngWriter().solid(100, 50, [255, 0, 255]) },
            css: "c { display: flex; width: 300px } a, b, d { display: block } a { background: " + RED + " } b { background: " + GREEN
                + " } d { background: " + BLUE + " } i { display: block; background: " + MAGENTA + " } " + css
        }).page();
    }
}

const suite = new SpecSuite("css-flexbox-1-items");
const fixture = new FlexItems();
const SMALL = "a, b, d { width: 40px; height: 20px } ";

suite.test("display: flex", "is the containing block of its items (§3)", (runner) => {
    const page = fixture.render(runner, "c { height: 100px; padding: 10px } a { flex: none; width: 50%; height: 50% }", "<a/>");
    Expect.box(page.box(RED), { x: 10, y: 10, width: 150, height: 50 });
});

suite.test("display: flex", "margins of the container do not collapse with those of its items (§3)", (runner) => {
    const page = fixture.render(runner, SMALL + "c { margin-top: 10px; background: " + CYAN + " } a { margin: 20px 0 5px }", "<a/>");
    Expect.box(page.box(CYAN), { y: 10, height: 45 }, "container");
    Expect.near(page.box(RED).y, 30, "item");
});

suite.test("flex items", "are made of the children of the example (§4)", (runner) => {
    const page = fixture.render(runner, "b { float: left } d { display: inline } i { background: none }",
        "\n  <!-- block child -->\n  <a>block</a>\n  <b>float</b>\n  anon\n  <!-- inline child -->\n  <d>u <i>v</i> w</d>\n");
    Expect.box(page.box(RED), { x: 0, width: 60 }, "block child");
    Expect.box(page.box(GREEN), { x: 60, width: 60 }, "floated child");
    Expect.near(page.find("anon").x, 120, "text");
    for (const [text, y] of [["u", 0], ["v", 20], ["w", 40]]) {
        Expect.near(page.find(text).x, 168, text + " in the inline child");
        Expect.near(page.find(text).y - page.find("block").y, y, text + " on its own line");
    }
});

const TABLE = "t { display: table; border-spacing: 0; background: " + RED + "; border: 5px solid transparent } k { display: table-caption }"
    + " w { display: table-row } x { display: table-cell; padding: 0 } b { flex: none; width: 40px; height: 20px } ";

suite.test("flex items", "the caption of a table counts in the size of the item (§4)", (runner) => {
    const page = fixture.render(runner, TABLE, "<t><k>abcdef</k><w><x>ab</x></w></t><b/>");
    Expect.near(page.box(GREEN).x, 72, "as wide as the caption");
});

suite.test(["flex-basis", "flex-grow"], "apply to the table box and not to its wrapper (§4)", (runner) => {
    const content = "<t><k>abcd</k><w><x>ab</x></w></t><b/>";
    const row = fixture.render(runner, TABLE + "t { flex: 0 0 100px }", content);
    Expect.near(row.box(RED).width, 110, "width of the table box with its borders");
    Expect.near(row.box(GREEN).x, 110, "next item of the row");
    const column = fixture.render(runner, TABLE + "c { flex-direction: column } t { flex: 0 0 50px }", content);
    Expect.box(column.box(RED), { y: 20, height: 60 }, "table box under its caption");
    Expect.near(column.box(GREEN).y, 80, "next item of the column");
    const grown = fixture.render(runner, TABLE + "c { flex-direction: column; height: 200px } t { flex: 1 }", content);
    Expect.box(grown.box(RED), { y: 20, height: 160 }, "grown table box");
});

suite.test("position: absolute", "aligns the margin box of the child as that of a sole item (§4.1)", (runner) => {
    const at = (css) => fixture.render(runner, SMALL + "c { position: relative; height: 100px } a { position: absolute; margin: 5px } " + css).box(RED);
    Expect.box(at(""), { x: 5, y: 5 }, "start");
    Expect.box(at("c { justify-content: center; align-items: center }"), { x: 130, y: 40 }, "center");
    Expect.box(at("c { justify-content: flex-end; align-items: flex-end }"), { x: 255, y: 75 }, "end");
    Expect.box(at("c { justify-content: space-around }"), { x: 130 }, "space-around");
    Expect.box(at("c { justify-content: space-between }"), { x: 5 }, "space-between");
});

suite.test("position: absolute", "follows align-self and not align-content in the cross axis (§4.1)", (runner) => {
    const at = (css) => fixture.render(runner, SMALL + "c { position: relative; height: 100px; flex-wrap: wrap } a { position: absolute } " + css).box(RED).y;
    Expect.near(at("c { align-content: center }"), 0, "align-content: center");
    Expect.near(at("c { align-content: flex-end }"), 0, "align-content: flex-end");
    Expect.near(at("a { align-self: center }"), 40, "align-self: center");
    Expect.near(at("c { align-items: center } a { align-self: flex-end }"), 80, "align-self: flex-end");
});

suite.test(["margin", "padding"], "percentages of every side refer to the inline size of the container (§4.2)", (runner) => {
    const box = (css) => fixture.render(runner, SMALL + "c { height: 100px; align-items: flex-start } " + css, "<a/>").box(RED);
    Expect.box(box("a { flex: none; padding: 10% }"), { width: 100, height: 80 }, "padding");
    Expect.box(box("a { margin: 10% }"), { x: 30, y: 30 }, "margin");
    Expect.box(box("c { writing-mode: vertical-lr } a { flex: none; padding: 10% }"), { width: 60, height: 40 }, "padding in a vertical container");
    Expect.box(box("c { writing-mode: vertical-lr } a { margin: 10% }"), { x: 10, y: 10 }, "margin in a vertical container");
});

suite.test("flex items", "paint as inline blocks, each one whole before the next (§4.3)", (runner) => {
    const page = fixture.render(runner, SMALL + "i { float: left; width: 80px; height: 20px }", "<a><i/></a><b/>");
    Expect.color(page.colorAt(20, 10), MAGENTA, "float inside its item");
    Expect.color(page.colorAt(60, 10), GREEN, "the next item is above the float");
});

suite.test("z-index", "an item is a stacking context only when it is not auto (§4.3)", (runner) => {
    const at = (css, x) => fixture.render(runner, SMALL + "c { background: " + CYAN + " } i { position: relative; width: 80px; height: 20px; z-index: 5 } " + css,
        "<a><i/></a><b/>").colorAt(x, 10);
    Expect.color(at("", 60), MAGENTA, "auto lets the descendant out");
    Expect.color(at("a { z-index: 0 } b { z-index: 1 }", 60), GREEN, "0 holds the descendant");
    Expect.color(at("i { display: none } a { z-index: -1 }", 20), CYAN, "a negative one goes under the background of the container");
});

suite.test("flex-direction", "reversing the axis leaves the painting order alone (§5.1)", (runner) => {
    const row = fixture.render(runner, SMALL + "c { flex-direction: row-reverse } b { margin-right: -20px }", "<a/><b/>");
    Expect.box(row.box(GREEN), { x: 240 }, "second item");
    Expect.color(row.colorAt(270, 10), GREEN, "row-reverse");
    const column = fixture.render(runner, SMALL + "c { flex-direction: column-reverse; height: 100px } b { margin-bottom: -10px }", "<a/><b/>");
    Expect.color(column.colorAt(10, 85), GREEN, "column-reverse");
});

suite.test("visibility: collapse", "keeps the width of the sidebar of the example (§4.4)", (runner) => {
    const page = fixture.render(runner, "c { float: left; width: auto; flex-flow: column; background: " + CYAN + " } b { visibility: collapse }",
        "<a>Projects</a><b>Architecture</b>");
    Expect.box(page.box(CYAN), { width: 144, height: 20 }, "container");
    Expect.near(page.box(RED).width, 144, "the item left is stretched");
    assert.equal(page.has(GREEN), false, "the collapsed item is not painted");
});

suite.test("visibility: collapse", "does not count in the main size of the container (§4.4, §9.9.1)", (runner) => {
    const width = (css) => fixture.render(runner, "c { float: left; width: auto; background: " + CYAN + " } b { visibility: collapse } " + css,
        "<a>ab</a><b>abcd</b>").box(CYAN).width;
    Expect.near(width(""), 24, "max-content");
    Expect.near(width("c { width: min-content; flex-wrap: wrap }"), 24, "min-content of a multi-line container");
});

suite.test("visibility: collapse", "the strut has the cross size of the first line of the item (§4.4, §9.4)", (runner) => {
    const height = (css) => fixture.render(runner, SMALL + "c { flex-wrap: wrap; background: " + CYAN + " } a, b, d { flex: 0 0 120px } " + css).box(CYAN).height;
    Expect.near(height("a { visibility: collapse } b { height: 40px }"), 40, "taller sibling on the same line");
    Expect.near(height("a { visibility: collapse; height: 50px }"), 50, "all the items left fit on one line");
    Expect.near(height("d { visibility: collapse; height: 50px }"), 50, "the item joins the line before");
});

suite.test("min-height", "the automatic minimum of a column item is its content height (§4.5)", (runner) => {
    const height = (css) => fixture.render(runner, "c { flex-direction: column; height: 30px } b { flex: none; height: 20px } " + css,
        "<a><p>x</p></a><b/>").box(RED).height;
    const paragraph = "p { display: block; height: 40px } ";
    Expect.near(height(paragraph), 40, "content");
    Expect.near(height(paragraph + "a { overflow: hidden }"), 10, "scroll container");
    Expect.near(height(paragraph + "a { height: 25px }"), 25, "specified size");
    Expect.near(height(paragraph + "a { min-height: 0 }"), 10, "no minimum");
});

suite.test("min-width", "the automatic minimum is only for the main axis (§4.5)", (runner) => {
    const page = fixture.render(runner, "c { flex-direction: column; width: 50px }", "<a>abcdefghij</a>");
    Expect.near(page.box(RED).width, 50, "cross axis");
});

suite.test("overflow", "clip is not a scrollable value, so the item keeps its automatic minimum (§4.5)", (runner) => {
    const width = (value) => fixture.render(runner, "c { width: 50px } a { overflow: " + value + " }", "<a>abcdefghij</a>").box(RED).width;
    Expect.near(width("clip"), 120, "clip");
    Expect.near(width("hidden"), 50, "hidden");
});

suite.test("min-width", "an explicit value takes the place of the automatic one (§4.5, §7.1.1)", (runner) => {
    const width = (value) => fixture.render(runner, "c { width: 50px } b { flex: none; width: 20px; height: 20px } a { min-width: " + value + " }",
        "<a>abcdefghij</a><b/>").box(RED).width;
    for (const [value, expected] of [["auto", 120], ["0", 30], ["40px", 40], ["min-content", 120]]) {
        Expect.near(width(value), expected, value);
    }
});

suite.test("aspect-ratio", "minimum and maximum cross sizes pass through the ratio into the automatic minimum (§4.5)", (runner) => {
    const width = (css, text = "") => fixture.render(runner, "c { align-items: flex-start } a { flex: 0 1 0px; aspect-ratio: 2 / 1; " + css + " }",
        "<a>" + text + "</a>").box(RED).width;
    Expect.near(width("height: 40px; max-height: 20px"), 40, "transferred size and maximum");
    Expect.near(width("height: 10px; min-height: 30px"), 60, "transferred size and minimum");
    Expect.near(width("max-height: 40px", "abcdefghij"), 80, "content size and maximum");
    Expect.near(width("height: 20px", "abcdefghij"), 120, "the larger of the two for a box that is not replaced");
});

suite.test("min-width", "the automatic minimum of an image is the smaller of its content and transferred sizes (§4.5)", (runner) => {
    const width = (css) => fixture.render(runner, "c { align-items: flex-start } g { display: block; content: url(x.png); flex: 0 1 0px; " + css + " }"
        + " b { width: 40px; height: 20px }", "<g/><b/>").box(GREEN).x;
    Expect.near(width(""), 100, "content size");
    Expect.near(width("height: 20px"), 40, "transferred size");
    Expect.near(width("height: 20px; width: 30px"), 30, "capped by the specified size");
    Expect.near(width("max-width: 25px"), 25, "capped by the maximum");
});

suite.test("min-width", "percentages inside the item use the size it has after the minimum (§4.5)", (runner) => {
    const page = fixture.render(runner, "a { flex: 0 1 10px } i { width: 50%; height: 5px }", "<a>abcd<i/></a>");
    Expect.near(page.box(RED).width, 48, "item");
    Expect.near(page.box(MAGENTA).width, 24, "half of it");
});

suite.test("order", "lays out the page of the example with equal columns (§5.4)", (runner) => {
    const page = fixture.render(runner, "a { order: 2; min-width: 60px; flex: 1 } b { order: 1; width: 50px } d { order: 3; width: 70px }",
        "<a>x</a><b>y</b><d><i>z</i><i>z</i></d>");
    Expect.box(page.box(GREEN), { x: 0, width: 50, height: 40 }, "nav");
    Expect.box(page.box(RED), { x: 50, width: 180, height: 40 }, "article");
    Expect.near(page.find("z").x, 230, "aside");
});

suite.test("order", "lays out the catalog of the overview (§1.1)", (runner) => {
    const page = fixture.render(runner, "c { flex-flow: row wrap } a, b { display: flex; flex-flow: column; width: 100px } h, p { display: block }"
        + " p { height: 80px } i { order: -1; align-self: center; width: 40px; height: 30px } d { margin-top: auto; height: 10px }",
        "<a><h>x</h><i/><d/></a><b><p>y</p></b>");
    Expect.box(page.box(RED), { x: 0, height: 80 }, "entry as tall as its neighbour");
    Expect.box(page.box(MAGENTA), { x: 30, y: 0 }, "image first and centered");
    Expect.near(page.find("x").y - page.find("y").y, 30, "title under the image");
    Expect.box(page.box(BLUE), { x: 0, y: 70, width: 100 }, "button at the bottom");
});

suite.test("margin: auto", "shares the free space of a line among its auto margins (§8.1, §9.5, §9.6)", (runner) => {
    const both = fixture.render(runner, SMALL + "c { height: 100px } a { margin: auto }", "<a/>");
    Expect.box(both.box(RED), { x: 130, y: 40 }, "centered in both axes");
    const line = fixture.render(runner, SMALL + "a { margin-right: auto } b { margin-left: auto }");
    [[RED, 0], [GREEN, 220], [BLUE, 260]].forEach(([color, x]) => Expect.near(line.box(color).x, x, "two margins " + color));
    const lines = fixture.render(runner, SMALL + "c { flex-wrap: wrap } a, b, d { width: 120px } d { margin-left: auto }");
    Expect.box(lines.box(GREEN), { x: 120, y: 0 }, "line without auto margins");
    Expect.box(lines.box(BLUE), { x: 180, y: 20 }, "line with one");
});

suite.test("margin: auto", "counts as zero while the items flex and stops them from stretching (§8.1, §8.3)", (runner) => {
    const flexed = fixture.render(runner, "a { flex: 1; margin-left: auto; height: 20px }", "<a/>");
    Expect.box(flexed.box(RED), { x: 0, width: 300 }, "flexible item");
    const cross = fixture.render(runner, "c { height: 100px; align-items: center } a { margin-top: auto }", "<a>x</a>");
    Expect.box(cross.box(RED), { y: 80, height: 20 }, "one cross margin, align-items ignored");
    const other = fixture.render(runner, "c { height: 100px } a { margin-bottom: auto }", "<a>x</a>");
    Expect.box(other.box(RED), { y: 0, height: 20 }, "not stretched");
});

suite.test("margin: auto", "a centered item that overflows does so at the end only (§8.1)", (runner) => {
    const page = fixture.render(runner, "c { flex-direction: column; width: 60px; margin-left: 100px } a, b, d { margin: 0 auto }",
        "<a>abc</a><b>abcdefgh</b><d>abcd</d>");
    [[RED, 112], [GREEN, 100], [BLUE, 106]].forEach(([color, x]) => Expect.near(page.box(color).x, x, color));
});
