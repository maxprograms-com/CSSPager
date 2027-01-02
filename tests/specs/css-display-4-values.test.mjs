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

class DisplayValues {
    render(runner, css, content = "<a>x</a><b>y</b>") {
        return runner.render({
            xml: "<r><c>" + content + "</c></r>", files: { "x.png": new PngWriter().solid(20, 10, [0, 0, 255]) },
            css: "c { display: block; width: 200px } a { background: " + RED + " } b { background: " + GREEN + " } d { background: " + BLUE + " } " + css
        }).page();
    }

    computes(runner, css, value, content = "<a><q>x</q></a>", child = "q") {
        // The child is styled by the display of its parent, so its color tells the computed value.
        const page = this.render(runner, css + " @container style(display: " + value + ") { " + child + " { color: " + BLUE + " } }", content);
        return page.glyphs(BLUE).some((glyph) => glyph.text === "x");
    }

    order(page) {
        return page.lines().flatMap((line) => line.glyphs).filter((glyph) => glyph.text.trim() !== "").map((glyph) => glyph.text).join("");
    }
}

const suite = new SpecSuite("css-display-4-values");
const fixture = new DisplayValues();

suite.test("display", "takes the default inner and outer types when one is omitted (§2.1, §2.2, §2.3)", (runner) => {
    const pairs = [
        ["block", "block flow"], ["flow", "block flow"], ["flow-root", "block flow-root"], ["inline", "inline flow"], ["run-in", "run-in flow"],
        ["list-item", "block flow list-item"], ["inline list-item", "inline flow list-item"], ["flex", "block flex"], ["grid", "block grid"],
        ["ruby", "inline ruby"], ["table", "block table"]
    ];
    for (const [short, full] of pairs) {
        assert.equal(fixture.computes(runner, "a { display: " + short + " }", full), true, short + " is " + full);
    }
    assert.equal(fixture.computes(runner, "a { display: block }", "inline flow"), false, "block is not inline");
    assert.equal(fixture.computes(runner, "a { display: flow-root }", "block"), false, "flow-root is not block");
});

suite.test("display", "the precomposed keywords compute to two keywords (§2.6)", (runner) => {
    for (const inner of ["flow-root", "table", "flex", "grid"]) {
        const legacy = inner === "flow-root" ? "inline-block" : "inline-" + inner;
        assert.equal(fixture.computes(runner, "a { display: " + legacy + " }", "inline " + inner), true, legacy);
        assert.equal(fixture.computes(runner, "a { display: inline " + inner + " }", legacy), true, "inline " + inner);
    }
});

suite.test("display", "the parts of a list item can be written in any order (§2)", (runner) => {
    const pairs = [
        ["flow-root inline list-item", "inline flow-root list-item"], ["list-item inline flow", "inline list-item"],
        ["flow list-item block", "list-item"], ["list-item flow-root", "block flow-root list-item"], ["list-item run-in", "run-in flow list-item"],
        ["flow-root list-item run-in", "run-in flow-root list-item"]
    ];
    for (const [written, value] of pairs) {
        assert.equal(fixture.computes(runner, "a { display: " + written + " }", value), true, written);
    }
});

suite.test("display", "values outside the grammar are ignored (§2)", (runner) => {
    const values = [
        "block block", "flow flow-root", "flow flex", "list-item list-item", "list-item flow flow-root", "run-in contents", "inline-flex block",
        "table-row flow", "ruby-base inline", "none none", "inline-block list-item", "table list-item", "auto", "block, flow", "block 1"
    ];
    for (const value of values) {
        assert.equal(fixture.computes(runner, "a { display: inline-grid; display: " + value + " }", "inline grid"), true, value);
    }
});

suite.test("display", "accepts the CSS-wide keywords and is not inherited (§1.2, §2)", (runner) => {
    const css = "c { display: grid } a { display: inline-flex; display: ";
    assert.equal(fixture.computes(runner, css + "inherit }", "grid"), true, "inherit");
    const inner = "<b><a><q>x</q></a></b>";
    for (const value of ["initial", "unset"]) {
        assert.equal(fixture.computes(runner, "b { display: block } a { display: flex; display: " + value + " }", "inline", inner), true, value);
    }
    assert.equal(fixture.computes(runner, "b { display: block }", "inline", inner), true, "not inherited");
});

suite.test(["order", "visibility", "display-visibility"], "accept the CSS-wide keywords (§1.2)", (runner) => {
    const items = "<a>a</a><b>b</b><d>d</d>";
    const order = (css) => fixture.order(fixture.render(runner, "c { display: flex; order: 1 } " + css, items));
    assert.equal(order(""), "abd", "order is not inherited");
    assert.equal(order("a { order: inherit }"), "bda", "order: inherit");
    assert.equal(order("a { order: 1; order: initial }"), "abd", "order: initial");
    const text = (css, content) => fixture.order(fixture.render(runner, css, content));
    assert.equal(text("a { visibility: hidden } d { visibility: initial }", "<a>x<d>z</d></a>"), "z", "visibility: initial");
    assert.equal(text("a { visibility: hidden } d { visibility: visible; visibility: unset }", "<a>x<d>z</d></a>y"), "y", "visibility: unset");
    assert.equal(text("a { display-visibility: none; display-visibility: initial }", "<a>x</a>"), "x", "display-visibility: initial");
});

suite.test("::first-letter", "takes none of the properties of the module (§1.1)", (runner) => {
    for (const css of ["display: none", "display: block", "display-visibility: none", "visibility: hidden"]) {
        const page = fixture.render(runner, "b { display: block } b::first-letter { " + css + " }", "<b>yz</b>");
        assert.equal(page.text(), "yz", css);
    }
});

suite.test("::first-line", "takes none of the properties of the module (§1.1)", (runner) => {
    for (const css of ["display: none", "display: inline-block", "display-visibility: none", "visibility: hidden"]) {
        const page = fixture.render(runner, "c { width: 24px } b { display: block } b::first-line { " + css + " }", "<b>yz uv</b>");
        assert.deepEqual(page.strings(), ["yz", "uv"], css);
    }
});

suite.test("box tree", "comments and processing instructions do not split a text sequence (§1)", (runner) => {
    const spaces = fixture.render(runner, "", "<a>x <!-- n --> <?p i?> y</a>");
    Expect.near(spaces.find("y").x, 24, "one space");
    const item = fixture.render(runner, "c { display: flex; justify-content: space-between }", "u<!-- n -->v");
    Expect.near(item.find("v").x, 12, "one anonymous flex item");
});

suite.test("box tree", "the border of a table goes on the grid box and not on the wrapper (§1)", (runner) => {
    const page = fixture.render(runner, "c { display: table; width: auto; border: 5px solid " + BLUE + "; border-spacing: 0 } "
        + "a { display: table-caption } b { display: table-cell; width: 50px; height: 20px }");
    Expect.near(page.box(RED).y, 0, "caption");
    Expect.box(page.ink(BLUE), { x: 0, y: 20, height: 30 }, "border");
});

suite.test("display", "the outer type applies to replaced elements (§2.1)", (runner) => {
    const css = "a { content: url(x.png); width: 20px; height: 10px; display: ";
    const inline = fixture.render(runner, css + "inline }", "p<a/>q");
    Expect.near(inline.find("q").x, 32, "inline");
    Expect.near(inline.find("q").y, inline.find("p").y, "inline line");
    const block = fixture.render(runner, css + "block }", "p<a/>q");
    Expect.near(block.find("q").y - block.find("p").y, 30, "block");
    Expect.color(block.colorAt(5, 25), BLUE, "the image is between the lines");
});

suite.test("display", "a block container contains its floats when it establishes a formatting context (§2.2, Appendix A)", (runner) => {
    const float = " d { display: block; float: left; width: 10px; height: 40px }";
    const cases = [
        "a { display: block; overflow: hidden }", "a { display: block; float: left; width: 100px }", "a { display: block; position: absolute }",
        "a { display: block; align-content: start }", "a { display: block; contain: layout }", "a { display: inline-block }",
        "c { display: flex } a { display: block }", "c { display: grid } a { display: block }"
    ];
    for (const css of cases) {
        Expect.near(fixture.render(runner, css + float, "<a><d/></a>").box(RED).height, 40, css);
    }
});

suite.test("display", "a box with its own formatting context keeps out of a float (Appendix A)", (runner) => {
    const box = (value) => fixture.render(runner, "d { display: block; float: left; width: 50px; height: 40px } a { display: " + value
        + "; width: 100px; height: 20px }", "<d/><a/>").box(RED);
    Expect.near(box("block").x, 0, "a block goes under the float");
    for (const value of ["flow-root", "flex", "grid", "table"]) {
        const found = box(value);
        assert.ok(found.x >= 49.8 || found.y >= 39.8, value + " overlaps the float at " + found.x + ", " + found.y);
    }
});

suite.test("display", "margins do not collapse across a formatting context (Appendix A)", (runner) => {
    const height = (value) => fixture.render(runner, "a { display: " + value + " } d { display: block; width: 30px; height: 20px; margin: 10px 0 }",
        "<a><d/></a>").box(RED).height;
    Expect.near(height("block"), 20, "block");
    for (const value of ["flow-root", "flex", "grid", "inline-block", "table-cell"]) {
        Expect.near(height(value), 40, value);
    }
});

suite.test("display", "block ruby makes a block box that holds a ruby container (§2.2)", (runner) => {
    const page = fixture.render(runner, "a { display: block ruby } t { display: ruby-text; font-size: 10px }", "<a>x<t>z</t></a><b>y</b>");
    Expect.box(page.box(RED), { x: 0, width: 200 }, "block box");
    assert.ok(page.find("z").y < page.find("x").y, "annotation above its base");
    assert.ok(page.find("y").y > page.find("x").y + 10, "the next content is on another line");
});

suite.test("display", "an atomic inline does not split across lines (Appendix A)", (runner) => {
    const lines = (value) => fixture.render(runner, "c { width: 96px } a { border-spacing: 0; display: " + value + " }", "aaaa <a>bb cc</a>").strings();
    assert.deepEqual(lines("inline"), ["aaaa bb", "cc"], "inline");
    for (const value of ["inline-block", "inline-table", "inline-flex", "inline-grid"]) {
        assert.deepEqual(lines(value), ["aaaa", "bb cc"], value);
    }
});

suite.test("display", "flow-root list items have a marker and contain their floats (§2.3)", (runner) => {
    const block = fixture.render(runner, "a { display: flow-root list-item; margin-left: 40px; list-style-type: decimal } "
        + "d { display: block; float: right; width: 10px; height: 40px }", "<a><d/>x</a>");
    assert.ok(block.text().includes("1."), "marker");
    Expect.near(block.find("x").x, 40, "content");
    Expect.near(block.box(RED).height, 40, "contains the float");
    const inline = fixture.render(runner, "a { display: inline flow-root list-item; list-style-type: decimal; width: 60px; height: 30px }",
        "<b>y</b><a>x</a>");
    assert.ok(inline.text().includes("1."), "marker of the inline block");
    Expect.box(inline.box(RED), { x: 12, width: 60, height: 30 }, "inline block");
});

suite.test("display", "the ruby internal types pair bases and annotations (§2.4)", (runner) => {
    const page = fixture.render(runner, "a { display: ruby } g { display: ruby-base-container } h { display: ruby-text-container; font-size: 10px } "
        + "m { display: ruby-base } t { display: ruby-text }", "<a><g><m>x</m><m>y</m></g><h><t>1</t><t>2</t></h></a>");
    const centre = (text) => page.find(text).x + page.find(text).width / 2;
    Expect.near(page.find("x").y, page.find("y").y, "bases on one line");
    assert.ok(page.find("1").y < page.find("x").y, "annotations above");
    Expect.near(centre("1"), centre("x"), "first pair", 1);
    Expect.near(centre("2"), centre("y"), "second pair", 1);
});

suite.test("display", "every internal type is inline on a replaced element (§2.4)", (runner) => {
    const values = [
        "table-row-group", "table-header-group", "table-footer-group", "table-row", "table-cell", "table-column-group", "table-column",
        "table-caption", "ruby-base", "ruby-text", "ruby-base-container", "ruby-text-container"
    ];
    for (const value of values) {
        const page = fixture.render(runner, "a { display: " + value + "; content: url(x.png); width: 20px; height: 10px }", "p <a/> q");
        assert.equal(page.images().length, 1, value + " is painted");
        Expect.near(page.find("q").x, 56, value + " keeps the spaces around it");
        Expect.near(page.find("q").y, page.find("p").y, value + " stays in the line");
    }
});

suite.test("display", "anonymous boxes are made around a replaced element as if it were inline (§2.4)", (runner) => {
    const page = fixture.render(runner, "c { display: table; width: auto; border-spacing: 20px } a { display: table-cell; content: url(x.png);"
        + " width: 20px; height: 10px }", "p<a/>q");
    Expect.near(page.find("q").x - page.find("p").x, 32, "one anonymous cell for all");
});

suite.test("blockification", "changes the computed display of a float (§2.7)", (runner) => {
    const pairs = [
        ["inline", "block"], ["inline-block", "block"], ["inline-table", "table"], ["inline-flex", "flex"], ["inline-grid", "grid"],
        ["ruby", "block ruby"], ["inline list-item", "list-item"], ["run-in", "block"], ["run-in flow-root", "block"], ["table-cell", "block"],
        ["table-row", "block"], ["table-caption", "block"], ["ruby-text", "block"], ["flow-root", "flow-root"], ["contents", "contents"]
    ];
    for (const [value, computed] of pairs) {
        assert.equal(fixture.computes(runner, "a { float: left; display: " + value + " }", computed), true, value + " becomes " + computed);
    }
});

suite.test("blockification", "applies to absolute boxes and to flex and grid items (§2.7)", (runner) => {
    for (const css of ["a { position: absolute }", "a { position: fixed }", "c { display: flex }", "c { display: grid }", "c { display: inline-flex }"]) {
        for (const [value, computed] of [["inline", "block"], ["inline-block", "block"], ["table-cell", "block"], ["inline-flex", "flex"]]) {
            assert.equal(fixture.computes(runner, css + " a { display: " + value + " }", computed), true, css + " " + value);
        }
    }
});

suite.test("blockification", "makes a flex item of each table cell (§2.7)", (runner) => {
    const page = fixture.render(runner, "c { display: flex; justify-content: space-between } a, b { display: table-cell }");
    Expect.near(page.find("x").x, 0, "first");
    Expect.near(page.find("y").x, 188, "second");
});

suite.test("root element", "has its display blockified, contents included (§2.8)", (runner) => {
    const pairs = [
        ["contents", "block"], ["inline", "block"], ["inline-block", "block"], ["run-in", "block"], ["table-cell", "block"], ["inline-flex", "flex"],
        ["inline-grid", "grid"]
    ];
    for (const [value, computed] of pairs) {
        assert.equal(fixture.computes(runner, "r { display: " + value + " }", computed, "x", "c"), true, value);
    }
});

suite.test("root element", "establishes an independent formatting context (§2.8)", (runner) => {
    const height = (css) => fixture.render(runner, "r { border-left: 5px solid " + BLUE + " } c { background: none; " + css + " }", "")
        .ink(BLUE).height;
    Expect.near(height("height: 20px; margin: 10px 0"), 40, "margins stay inside");
    Expect.near(height("height: 40px; float: left"), 40, "a float is contained");
});

suite.test("root element", "generates nothing with display: none (§2.5)", (runner) => {
    const rendered = runner.render({ xml: "<r><c>x</c></r>", css: "r { display: none } c { display: block; background: " + RED + " }" });
    assert.equal(rendered.strings().length, 0);
    assert.equal(rendered.pages.some((page) => page.has(RED)), false);
});

suite.test("inlinification", "changes the computed display of the contents of a ruby container (§2.7)", (runner) => {
    const pairs = [
        ["block", "inline flow-root"], ["flow-root", "inline flow-root"], ["flex", "inline flex"], ["grid", "inline grid"], ["table", "inline table"],
        ["inline", "inline flow"], ["table-cell", "table-cell"], ["contents", "contents"]
    ];
    for (const [value, computed] of pairs) {
        assert.equal(fixture.computes(runner, "a { display: ruby } e { display: " + value + " }", computed, "<a><e><q>x</q></e></a>"), true,
            value + " becomes " + computed);
    }
});

suite.test("inlinification", "goes through an inline box to its in-flow children only (§2.7)", (runner) => {
    const content = "<a><e><f><q>x</q></f></e></a>";
    const css = "a { display: ruby } e { display: inline } f { display: block";
    assert.equal(fixture.computes(runner, css + " }", "inline flow-root", content), true, "in flow");
    assert.equal(fixture.computes(runner, css + "; position: absolute }", "block", content), true, "out of flow");
});
