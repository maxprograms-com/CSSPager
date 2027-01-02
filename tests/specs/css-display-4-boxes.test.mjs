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
const TABLE = "c { display: table; width: auto; border-spacing: 0 } w { display: table-row } a, b, d { display: table-cell; width: 50px; height: 20px } ";

class Boxes {
    render(runner, css, content = "<a>x</a><b>y</b>") {
        return runner.render({
            xml: "<r><c>" + content + "</c></r>", files: { "x.png": new PngWriter().solid(20, 10, [0, 0, 255]) },
            css: "c { display: block; width: 200px } a { background: " + RED + " } b { background: " + GREEN + " } d { background: " + BLUE + " } " + css
        }).page();
    }

    drawing(runner, body, css) {
        return runner.render({
            xml: "<r><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"200\" height=\"100\">" + body + "</svg></r>", css: "svg { display: block } " + css
        }).page();
    }

    order(page) {
        return page.lines().flatMap((line) => line.glyphs).filter((glyph) => glyph.text.trim() !== "").map((glyph) => glyph.text).join("");
    }
}

const suite = new SpecSuite("css-display-4-boxes");
const fixture = new Boxes();

suite.test("display: contents", "puts the contents in the line of the parent (§2.5)", (runner) => {
    const page = fixture.render(runner, "a { display: contents }", "p<a> x </a>q");
    Expect.near(page.find("x").x, 24, "content");
    Expect.near(page.find("q").x, 48, "what follows");
});

suite.test("display: contents", "leaves line layout to the box that holds the text (§1, §2.5)", (runner) => {
    const x = (parent, own) => fixture.render(runner, "c { text-align: " + parent + " } a { display: contents; text-align: " + own + " }",
        "<a>x</a>").find("x").x;
    Expect.near(x("left", "right"), 0, "the element has no box to align in");
    Expect.near(x("right", "left"), 188, "the parent aligns");
});

suite.test("display: contents", "box properties of the element have no effect (§2.5)", (runner) => {
    const page = fixture.render(runner, "a { display: contents; margin: 20px; padding: 10px; width: 90px; height: 90px; transform: translate(50px, 50px) }");
    Expect.near(page.find("x").x, 0, "content");
    Expect.near(page.find("y").x, 12, "next element");
    Expect.near(page.find("y").y, page.find("x").y, "same line");
    const placed = fixture.render(runner, "c { margin-left: 50px } a { display: contents; position: relative } "
        + "d { position: absolute; left: 0; top: 0; width: 10px; height: 10px }", "<a><d/></a>");
    Expect.near(placed.box(BLUE).x, 0, "no containing block for absolute boxes");
});

suite.test("display: contents", "joins the cells of rows without a box in one row (§2.4, §2.5)", (runner) => {
    const page = fixture.render(runner, TABLE + "w { display: contents }", "<w><a>x</a></w><w><b>y</b></w>");
    Expect.box(page.box(RED), { x: 0, y: 0 }, "first");
    Expect.box(page.box(GREEN), { x: 50, y: 0 }, "second");
});

suite.test("display: contents", "does not change what selectors match (§2.5)", (runner) => {
    const page = fixture.render(runner, "p { display: contents } c > p > a { color: " + BLUE + " } c > a { color: " + GREEN + " }", "<p><a>x</a></p>");
    assert.equal(page.glyphs(BLUE).length, 1);
});

suite.test("display: contents", "makes flex items of its pseudo-elements and its text (§2.5)", (runner) => {
    const page = fixture.render(runner, "c { display: flex; gap: 10px } a { display: contents } a::before { content: \"p\" } a::after { content: \"s\" }",
        "<a>x</a>");
    Expect.near(page.find("p").x, 0, "::before");
    Expect.near(page.find("x").x, 22, "text");
    Expect.near(page.find("s").x, 44, "::after");
});

suite.test("display", "text around an element without a box is one text sequence (§1, §2.5)", (runner) => {
    const css = "c { display: flex; gap: 20px } n { display: ";
    Expect.near(fixture.render(runner, css + "contents }", "u<n>v</n>w").find("w").x, 24, "contents");
    Expect.near(fixture.render(runner, css + "none }", "u<n>v</n>w").find("w").x, 12, "none");
});

suite.test("display: none", "is ignored when anonymous boxes are made (§2.5)", (runner) => {
    const cells = fixture.render(runner, "a, b { display: table-cell; width: 40px } n { display: none }", "<a>x</a><n>z</n><b>y</b>");
    Expect.box(cells.box(GREEN), { x: 40 }, "one row");
    Expect.near(cells.box(GREEN).y, cells.box(RED).y, "same row");
    const line = fixture.render(runner, "n { display: none } m { display: block }", "x<n><m>z</m></n>y");
    Expect.near(line.find("y").x, 12, "the line is not broken");
});

suite.test("display: none", "a missing cell moves the next one to its column (§2.5)", (runner) => {
    const page = fixture.render(runner, TABLE + "n, m { display: table-column } n { background: " + BLUE + " } a { display: none } b { background: none }",
        "<n/><m/><w><a>x</a><b>y</b></w>");
    Expect.near(page.find("y").x, 0, "first column");
    Expect.color(page.colorAt(2, 2), BLUE, "background of the first column");
});

suite.test("display: contents", "hoists the contents of an SVG group and keeps its inherited properties (Appendix B)", (runner) => {
    const page = fixture.drawing(runner, "<g transform=\"translate(50 0)\" fill=\"blue\"><rect width=\"10\" height=\"10\"/></g>", "g { display: contents }");
    Expect.box(page.box(BLUE), { x: 0, y: 0, width: 10, height: 10 });
});

suite.test("display: contents", "hoists the contents of a nested svg, use and tspan (Appendix B)", (runner) => {
    const rect = "width=\"10\" height=\"10\" fill=\"blue\"/>";
    const nested = fixture.drawing(runner, "<svg x=\"50\" y=\"20\" width=\"5\" height=\"5\"><rect " + rect + "</svg>", "svg svg { display: contents }");
    Expect.box(nested.box(BLUE), { x: 0, y: 0, width: 10, height: 10 }, "nested svg");
    const use = fixture.drawing(runner, "<defs><rect id=\"u\" " + rect + "</defs><use href=\"#u\" x=\"50\"/>", "use { display: contents }");
    Expect.box(use.box(BLUE), { x: 0, y: 0, width: 10, height: 10 }, "use");
    const text = fixture.drawing(runner, "<text x=\"0\" y=\"20\">a<tspan x=\"50\" fill=\"blue\">b</tspan></text>", "tspan { display: contents }");
    Expect.near(text.find("b").x, 12, "tspan");
    assert.equal(text.glyphs(BLUE).length, 1, "the fill is inherited");
});

suite.test("display: contents", "is none on the other SVG elements (Appendix B)", (runner) => {
    const body = "<symbol><rect width=\"30\" height=\"10\" fill=\"lime\"/></symbol><text y=\"20\">t</text><rect width=\"10\" height=\"10\" fill=\"blue\"/>";
    const whole = fixture.drawing(runner, body, "");
    assert.equal(whole.text(), "t");
    assert.equal(whole.has(BLUE), true);
    assert.equal(fixture.drawing(runner, body, "text { display: contents }").text(), "", "text");
    assert.equal(fixture.drawing(runner, body, "rect { display: contents }").has(BLUE), false, "rect");
    assert.equal(fixture.drawing(runner, body, "symbol { display: contents }").has(GREEN), false, "symbol");
    const outer = fixture.drawing(runner, body, "svg { display: contents }");
    assert.equal(outer.text(), "", "outermost svg text");
    assert.equal(outer.has(BLUE), false, "outermost svg");
});

suite.test("display: contents", "is none on MathML elements (Appendix B)", (runner) => {
    const text = (css) => runner.render({
        xml: "<r><math xmlns=\"http://www.w3.org/1998/Math/MathML\"><mn>1</mn><mrow><mn>2</mn></mrow></math></r>",
        css: "@font-face { font-family: Math; src: url(" + runner.fontUrl("NotoSansMath-Regular.ttf") + ") } math { font-family: Math } " + css
    }).page().of("glyph").map((glyph) => glyph.text.trim()).join("");
    assert.equal(text(""), "12");
    assert.equal(text("mrow { display: contents }"), "1", "mrow");
    assert.equal(text("math { display: contents }"), "", "math");
});

suite.test("display-visibility", "works apart from the cascade of display (§3)", (runner) => {
    const important = fixture.render(runner, "a { display-visibility: none } a { display: block !important }");
    assert.equal(important.text(), "y", "none against an important display");
    const normal = fixture.render(runner, "a { display: none; display-visibility: normal }");
    assert.equal(normal.text(), "y", "normal does not undo display: none");
    const item = fixture.render(runner, "c { display: flex; gap: 10px } a { display-visibility: none }");
    Expect.near(item.find("y").x, 0, "no flex item");
});

suite.test("order", "changes the painting order of flex and grid items (§4)", (runner) => {
    const size = "a, b { width: 50px; height: 50px } ";
    const grid = (css) => fixture.render(runner, "c { display: grid } a, b { grid-area: 1 / 1 } " + size + css, "<a/><b/>").colorAt(5, 5);
    Expect.color(grid(""), GREEN, "grid in document order");
    Expect.color(grid("a { order: 1 }"), RED, "grid reordered");
    const flex = fixture.render(runner, "c { display: flex } a { order: 1; margin-left: -25px } " + size, "<a/><b/>");
    Expect.color(flex.colorAt(30, 5), RED, "flex reordered");
});

suite.test("order", "absolute children paint as order 0 among the items (§4)", (runner) => {
    for (const display of ["flex", "grid"]) {
        const top = (content, css) => fixture.render(runner, "c { display: " + display + "; position: relative } a { position: relative } "
            + "d { position: absolute; left: 0; top: 0 } a, d { width: 50px; height: 50px } " + css, content).colorAt(5, 5);
        Expect.color(top("<a/><d/>", ""), BLUE, display + " document order");
        Expect.color(top("<a/><d/>", "a { order: 1 }"), RED, display + " item after");
        Expect.color(top("<a/><d/>", "a { order: 1 } d { order: 2 }"), RED, display + " the order of the absolute box is 0");
        Expect.color(top("<d/><a/>", "a { order: -1 }"), BLUE, display + " item before");
    }
});

suite.test("order", "pulls the image of the example to the top of the card (§4)", (runner) => {
    const page = fixture.render(runner, "c { display: flex; flex-flow: column } g { content: url(x.png); width: 20px; height: 10px; order: -1;"
        + " align-self: center }", "<a>x</a><b>y</b><g/>");
    Expect.color(page.colorAt(100, 5), BLUE, "image first and centred");
    Expect.near(page.box(RED).y, 10, "title");
    Expect.near(page.box(GREEN).y, 30, "text");
});

suite.test("order", "applies to items and not to an element without a box (§2.5, §4)", (runner) => {
    const order = (css) => fixture.order(fixture.render(runner, "c { display: flex } p { display: contents } " + css, "<p><a>x</a></p><b>y</b>"));
    assert.equal(order("p { order: 1 }"), "xy", "on the element with contents");
    assert.equal(order("a { order: 1 }"), "yx", "on its child");
});

suite.test(["reading-flow", "reading-order"], "accept the values of their grammar only (§5, §5.1)", (runner) => {
    const matches = (css, query) => fixture.render(runner, "a { " + css + " } @container style(" + query + ") { q { color: " + BLUE + " } }",
        "<a><q>x</q></a>").glyphs(BLUE).length === 1;
    for (const value of ["normal", "source-order", "flex-visual", "flex-flow", "grid-rows", "grid-columns", "grid-order"]) {
        assert.equal(matches("reading-flow: " + value, "reading-flow: " + value), true, value);
    }
    for (const value of ["grid", "flex-visual flex-flow", "none"]) {
        assert.equal(matches("reading-flow: flex-flow; reading-flow: " + value, "reading-flow: flex-flow"), true, "invalid " + value);
    }
    assert.equal(matches("", "reading-flow: normal"), true, "initial reading-flow");
    assert.equal(matches("", "reading-order: 0"), true, "initial reading-order");
    assert.equal(matches("reading-order: -3; reading-order: 1.5; reading-order: auto", "reading-order: -3"), true, "reading-order");
});

suite.test("reading-order", "leaves the boxes of the examples where they are (§5.1)", (runner) => {
    const content = "<a>1</a><a>2</a><a>3</a><a>4</a><a>5</a><a>6</a>";
    const grid = "c { display: grid; width: 150px; grid-template-columns: repeat(3, 50px); grid-auto-flow: dense";
    const plain = fixture.render(runner, grid + " }", content).strings();
    const ordered = fixture.render(runner, grid + "; reading-flow: grid-rows } a:nth-child(4) { reading-order: -1 }", content).strings();
    assert.deepEqual(ordered, plain, "grid");
    const block = fixture.render(runner, "c { reading-flow: source-order } a { display: block } a:nth-child(3) { reading-order: -1 }", content);
    assert.deepEqual(block.strings(), ["1", "2", "3", "4", "5", "6"], "block container");
});

suite.test("visibility: hidden", "paints nothing of the box and keeps its place (§6)", (runner) => {
    const css = "a { display: list-item; list-style: decimal inside; border: 5px solid " + RED + "; outline: 3px solid " + RED + "; box-shadow: 0 0 0 5px "
        + RED + "; text-decoration: underline; background-image: url(x.png); visibility: ";
    const shown = fixture.render(runner, css + "visible }", "<a>x</a>");
    assert.ok(shown.of("fill").length > 0 && shown.images().length + shown.of("glyph").length > 0, "visible");
    const hidden = fixture.render(runner, css + "hidden }", "<a>x</a>");
    for (const kind of ["fill", "stroke", "glyph", "image", "shading"]) {
        assert.equal(hidden.of(kind).length, 0, kind);
    }
    Expect.near(fixture.render(runner, css + "hidden } b { display: block }").box(GREEN).y, 30, "place");
});

suite.test("visibility", "applies to pseudo-elements, which inherit it (§6)", (runner) => {
    const page = fixture.render(runner, "a { visibility: hidden } a::before { content: \"p\"; visibility: visible } a::after { content: \"s\" }");
    assert.equal(fixture.order(page), "py");
    Expect.near(page.find("y").x, 36, "the hidden text keeps its width");
});

suite.test("visibility", "a hidden element keeps the line under it in the spoiler example (§6)", (runner) => {
    const page = fixture.render(runner, "s { border-bottom: 1px solid " + BLUE + " } s > n { visibility: hidden }", "p<s><n>abc</n></s>q");
    assert.equal(fixture.order(page), "pq");
    Expect.box(page.ink(BLUE), { x: 12, width: 36 }, "border");
    Expect.near(page.find("q").x, 48, "text after");
});

suite.test("visibility", "a visible cell is painted in a hidden row (§6)", (runner) => {
    const page = fixture.render(runner, TABLE + "w { visibility: hidden } b { visibility: visible }", "<w><a>x</a><b>y</b></w>");
    assert.equal(page.text(), "y");
    assert.equal(page.has(RED), false);
    Expect.box(page.box(GREEN), { x: 50, width: 50 });
});

suite.test("visibility: collapse", "is hidden for boxes without a meaning of their own for it (§6)", (runner) => {
    const cases = [
        ["inline", ""], ["inline-block", "a { display: inline-block; width: 40px }"], ["grid item", "c { display: grid } a { height: 40px }"],
        ["table cell", TABLE]
    ];
    for (const [name, css] of cases) {
        const place = (value) => {
            const page = fixture.render(runner, css + " a { visibility: " + value + " }");
            assert.equal(page.text(), "y", name + " " + value);
            return page.box(GREEN);
        };
        const hidden = place("hidden");
        Expect.box(place("collapse"), { x: hidden.x, y: hidden.y }, name);
        assert.ok(hidden.x + hidden.y > 10, name + " keeps its space");
    }
});

suite.test("visibility: collapse", "removes row groups and column groups (§6)", (runner) => {
    const rows = fixture.render(runner, TABLE + "g, h { display: table-row-group } g { visibility: collapse }",
        "<g><w><a>x</a></w></g><h><w><b>y</b></w></h>");
    Expect.near(rows.box(GREEN).y, 0, "row group");
    assert.equal(rows.text(), "y");
    const columns = fixture.render(runner, TABLE + "n, m { display: table-column-group } n { visibility: collapse }", "<n/><m/><w><a>x</a><b>y</b></w>");
    Expect.near(columns.box(GREEN).x, 0, "column group");
});

suite.test("visibility: collapse", "takes a flex item out of the main axis and keeps its cross size (§6)", (runner) => {
    const page = fixture.render(runner, "c { display: flex; background: " + BLUE + " } a { width: 50px; height: 60px; visibility: collapse } b { height: 20px }");
    Expect.near(page.box(GREEN).x, 0, "main axis");
    Expect.near(page.box(BLUE).height, 60, "cross size");
    assert.equal(page.has(RED), false);
});

suite.test("visibility: force-hidden", "hides floated, absolute and generated descendants and keeps the space (§6)", (runner) => {
    const page = fixture.render(runner, "a { display: block; height: 30px; visibility: force-hidden } d, e, a::before { visibility: visible } b { display: block }"
        + " a::before { content: \"p\" } d { float: left; width: 10px; height: 10px } e { position: absolute; left: 100px; top: 50px }",
        "<a>x<d/><e>z</e></a><b>y</b>");
    assert.equal(page.text(), "y");
    assert.equal(page.has(BLUE), false);
    Expect.near(page.box(GREEN).y, 30, "space");
});
