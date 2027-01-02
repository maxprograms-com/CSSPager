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

class Legacy {
    pages(runner, css, content) {
        return runner.render({ xml: "<r>" + content + "</r>", css: "@page { size: 400px 100px; margin: 0 } a, b, g { display: block } " + css })
            .pages.map((page) => page.strings());
    }

    stack(runner, css, xml = "<r><a/><b/><d/></r>") {
        // The point 75, 75 is inside all three squares, so its color names the one on top.
        return runner.render({
            xml, css: "a, b, d { display: block; position: absolute; width: 100px; height: 100px } a { left: 0; top: 0; background: " + RED
                + " } b { left: 25px; top: 25px; background: " + GREEN + " } d { left: 50px; top: 50px; background: " + BLUE + " } " + css
        }).page().colorAt(75, 75);
    }
}

class BoxFlow {
    page(runner, css, content) {
        return runner.render({
            xml: "<r>" + content + "</r>",
            css: "a, b, c, e { display: block } a { height: 20px; background: " + RED + " } b { height: 20px; background: " + GREEN
                + " } c { background: " + BLUE + " } " + css
        }).page();
    }

    gap(runner, css, content = "<a/><b/>") {
        const page = this.page(runner, css, content);
        const first = page.box(RED);
        return page.box(GREEN).y - first.y - first.height;
    }

    edges(runner, direction) {
        const page = runner.render({
            xml: "<r><c><a>abcd efgh</a></c></r>",
            css: "c { display: block; width: 70px } a { display: inline; direction: " + direction + "; border-left: 5px solid " + RED
                + "; border-right: 5px solid " + GREEN + " }"
        }).page();
        return { left: page.ink(RED), right: page.ink(GREEN) };
    }
}

class Widths {
    red(runner, css, container = "", text = "abcd efgh") {
        return runner.render({
            xml: "<r><c><a>" + text + "</a></c></r>",
            css: "c { display: block; width: 200px; " + container + " } a { display: block; background: " + RED + "; " + css + " }"
        }).page().box(RED);
    }

    replaced(runner, css) {
        // The picture is 40px by 20px.
        const picture = new PngWriter().image(40, 20, () => [255, 0, 0]);
        const box = runner.render({
            xml: "<r><c><a/></c></r>", css: "c { display: block; width: 300px } a { display: block; content: url(p.png); " + css + " }",
            files: { "p.png": picture }
        }).page().images()[0].visible;
        return { width: box.x1 - box.x0, height: box.y1 - box.y0 };
    }
}

class PageBreaks {
    lines(runner, spacer, count, css) {
        // A page holds 30 lines of 20px; the spacer takes some of them.
        return runner.render({
            xml: "<r><a/><p>" + Array.from({ length: count }, () => "x").join("\n") + "</p></r>",
            css: "a { display: block; height: " + spacer + "px } p { display: block; white-space: pre; " + css + " }"
        }).pages.map((page) => page.strings().length);
    }
}

const suite = new SpecSuite("CSS2");
const breaks = new PageBreaks();
const fixture = new Legacy();
const flow = new BoxFlow();
const widths = new Widths();

suite.test("direction", "of the containing block chooses the margin that an over-constrained box ignores", (runner) => {
    const css = "width: 50px; margin-left: 10px; margin-right: 20px";
    Expect.near(widths.red(runner, css, "direction: ltr").x, 10, "ltr ignores margin-right");
    Expect.near(widths.red(runner, css, "direction: rtl").x, 130, "rtl ignores margin-left");
    Expect.near(widths.red(runner, css + "; direction: rtl").x, 10, "the box's own direction does not count");
});

suite.test("width", "auto turns auto margins into zero and an overflowing width does the same", (runner) => {
    Expect.box(widths.red(runner, "margin: 0 auto"), { x: 0, width: 200 }, "width auto");
    Expect.near(widths.red(runner, "width: 250px; margin: 0 auto", "direction: ltr").x, 0, "ltr overflow");
    Expect.near(widths.red(runner, "width: 250px; margin: 0 auto", "direction: rtl").x, -50, "rtl overflow");
});

suite.test("width", "auto shrinks floats and inline blocks to fit", (runner) => {
    for (const css of ["float: left", "display: inline-block"]) {
        Expect.near(widths.red(runner, css).width, 108, css + " preferred width");
        Expect.near(widths.red(runner, css, "width: 80px").width, 80, css + " available width");
        Expect.near(widths.red(runner, css, "width: 30px").width, 48, css + " preferred minimum width");
        Expect.near(widths.red(runner, css + "; margin: 0 auto").width, 108, css + " auto margins are zero");
    }
});

suite.test(["min-width", "max-width", "min-height", "max-height"], "size a replaced box with a ratio as the table of section 10.4 says", (runner) => {
    const rows = [
        ["", 40, 20],
        ["max-width: 30px", 30, 15],
        ["max-width: 30px; min-height: 18px", 30, 18],
        ["min-width: 60px", 60, 30],
        ["min-width: 60px; max-height: 25px", 60, 25],
        ["max-height: 10px", 20, 10],
        ["max-height: 10px; min-width: 30px", 30, 10],
        ["min-height: 30px", 60, 30],
        ["min-height: 30px; max-width: 50px", 50, 30],
        ["max-width: 20px; max-height: 15px", 20, 10],
        ["max-width: 30px; max-height: 10px", 20, 10],
        ["min-width: 50px; min-height: 30px", 60, 30],
        ["min-width: 80px; min-height: 30px", 80, 40],
        ["min-width: 60px; max-height: 10px", 60, 10],
        ["max-width: 30px; min-height: 30px", 30, 30],
        ["min-width: 60px; max-width: 30px", 60, 30]
    ];
    for (const [css, width, height] of rows) {
        const size = widths.replaced(runner, css);
        Expect.near(size.width, width, css + " width");
        Expect.near(size.height, height, css + " height");
    }
});

suite.test("height", "a percentage on the root element is relative to the initial containing block", (runner) => {
    const page = flow.page(runner, "r { height: 50% } c { height: 100% }", "<c/>");
    Expect.near(page.box(BLUE).height, 300, "half of the page area");
});

suite.test("height", "auto ignores floats and absolute boxes and takes relative boxes without their offset", (runner) => {
    const height = (css, content = "<c><a/><e/></c>") => flow.page(runner, "e { height: 50px; width: 10px } " + css, content).box(BLUE).height;
    Expect.near(height("e { float: left }"), 20, "float");
    Expect.near(height("e { position: absolute }"), 20, "absolute");
    Expect.near(height("e { position: relative; top: 100px }"), 70, "relative");
    Expect.near(height("e { float: left } c { overflow: hidden }"), 70, "a block formatting context root includes its floats");
    Expect.near(height("e { float: left; margin-bottom: 5px } c { display: flow-root }"), 75, "to the bottom margin edge");
    Expect.near(height("a, e { margin: 10px 0 } c { overflow: hidden }"), 100, "from the top margin edge to the bottom margin edge");
});

suite.test(["top", "bottom", "margin-top", "margin-bottom", "height"], "solve the vertical equation of an absolutely positioned box", (runner) => {
    const box = (css) => flow.page(runner, "c { position: relative; width: 100px; height: 100px } a { position: absolute; width: 10px; " + css + " }",
        "<c><a/></c>").box(RED);
    Expect.near(box("top: 0; bottom: 0; margin: auto 0").y, 40, "equal margins");
    Expect.near(box("top: 0; bottom: 0; height: 120px; margin: auto 0").y, -10, "equal margins may be negative");
    Expect.near(box("top: 0; bottom: 0; margin-top: auto").y, 80, "one automatic margin");
    Expect.near(box("top: 10px; bottom: 0; margin: 0").y, 10, "over-constrained ignores bottom");
    Expect.near(box("top: auto; bottom: 10px").y, 70, "solves top");
    Expect.box(box("top: 10px; bottom: 30px; height: auto"), { y: 10, height: 60 }, "solves the height");
});

suite.test(["min-height", "max-height"], "percentages of an indefinite height count as 0 and none", (runner) => {
    const height = (css) => flow.page(runner, css, "<c><a/></c>").box(RED).height;
    Expect.near(height("a { min-height: 50% }"), 20, "min-height");
    Expect.near(height("a { max-height: 1% }"), 20, "max-height");
    Expect.near(height("c { height: 100px } a { min-height: 50% }"), 50, "definite min-height");
    Expect.near(height("c { height: 100px } a { max-height: 10% }"), 10, "definite max-height");
    Expect.near(height("a { max-height: 10px; min-height: 30px }"), 30, "min-height is applied after max-height");
});

suite.test("vertical-align", "takes the baseline of an inline block from its last line unless it overflows invisibly", (runner) => {
    const at = (css) => {
        const page = runner.render({
            xml: "<r><p>x<a>one two</a></p></r>",
            css: "p { display: block; margin-top: 100px } a { display: inline-block; width: 40px; background: " + RED + "; " + css + " }"
        }).page();
        return { line: page.find("x").y, box: page.box(RED), last: page.find("two").y };
    };
    const visible = at("");
    Expect.near(visible.line, visible.last, "last line box");
    const hidden = at("overflow: hidden; margin-bottom: 5px");
    Expect.near(hidden.box.y + hidden.box.height + 5, hidden.line, "bottom margin edge");
});

suite.test("vertical-align", "takes the baseline of an inline table from its first row", (runner) => {
    const page = runner.render({
        xml: "<r><p>x<t><g><c>one</c></g><g><c>two</c></g></t></p></r>",
        css: "p { display: block; margin-top: 100px } t { display: inline-table } g { display: table-row } c { display: table-cell }"
    }).page();
    Expect.near(page.find("one").y, page.find("x").y, "first row");
});

suite.test("overflow", "clips to the padding edge but not a descendant whose containing block is outside the box", (runner) => {
    const at = (css) => flow.page(runner, "c { width: 100px; height: 100px } b { overflow: hidden; width: 50px; height: 50px; padding: 10px; "
        + "background: none } a { width: 100px; height: 100px } " + css, "<c><b><a/></b></c>");
    const clipped = at("");
    Expect.color(clipped.colorAt(65, 65), RED, "inside the padding");
    Expect.color(clipped.colorAt(75, 75), BLUE, "outside the padding edge");
    const escaping = at("c { position: relative } a { position: absolute; top: 0; left: 0 }");
    Expect.color(escaping.colorAt(75, 75), RED, "containing block above the clipping box");
    const contained = at("b { position: relative } a { position: absolute; top: 0; left: 0 }");
    Expect.color(contained.colorAt(75, 75), BLUE, "containing block is the clipping box");
});

suite.test("clip", "cuts an absolutely positioned box to the rectangle offset from its border box", (runner) => {
    const at = (css) => flow.page(runner, "c { height: 100px } a { position: absolute; left: 0; top: 0; width: 50px; height: 55px; "
        + css + " }", "<c><a/></c>");
    for (const separator of [", ", " "]) {
        const page = at("clip: rect(" + ["5px", "40px", "45px", "5px"].join(separator) + ")");
        Expect.color(page.colorAt(6, 6), RED, "inside");
        Expect.color(page.colorAt(39, 44), RED, "inside the far corner");
        for (const [x, y] of [[3, 20], [20, 3], [42, 20], [20, 47]]) {
            Expect.color(page.colorAt(x, y), BLUE, "outside at " + x + " " + y);
        }
    }
    const automatic = at("clip: rect(auto, auto, auto, 10px)");
    Expect.color(automatic.colorAt(48, 53), RED, "automatic edges are those of the border box");
    Expect.color(automatic.colorAt(5, 20), BLUE, "left");
    Expect.color(at("position: static; clip: rect(5px, 40px, 45px, 5px)").colorAt(2, 2), RED, "only positioned boxes");
    Expect.color(at("clip: auto").colorAt(2, 2), RED, "auto");
});

suite.test("visibility", "hidden and collapse keep the room and let visible descendants show", (runner) => {
    for (const value of ["hidden", "collapse"]) {
        const page = flow.page(runner, "a { visibility: " + value + " }", "<a/><b/>");
        Expect.near(page.box(GREEN).y, 20, value + " still takes room");
        assert.equal(page.fills(RED).length, 0, value + " paints nothing");
        const nested = flow.page(runner, "c { visibility: " + value + " } a { visibility: visible }", "<c><a/></c>");
        assert.equal(nested.fills(RED).length, 1, value + " descendant");
        assert.equal(nested.fills(BLUE).length, 0, value + " parent");
    }
});

suite.test("float", "places floats side by side and moves down the one that does not fit", (runner) => {
    const page = flow.page(runner, "c { width: 120px; height: 100px } a, b, e { float: left; width: 50px } e { height: 20px; background: #000000 }",
        "<c><a/><b/><e/></c>");
    Expect.box(page.box(RED), { x: 0, y: 0 }, "first");
    Expect.box(page.box(GREEN), { x: 50, y: 0 }, "second is to its right");
    Expect.box(page.box("#000000"), { x: 0, y: 20 }, "third goes below and as far left as possible");
});

suite.test("float", "never lets a left float and a right float overlap and keeps later floats no higher", (runner) => {
    const page = flow.page(runner, "c { width: 200px; height: 100px } a { float: left; width: 150px } b { float: right; width: 100px } "
        + "e { float: left; width: 30px; height: 20px; background: #000000 }", "<c><a/><b/><e/></c>");
    Expect.box(page.box(GREEN), { x: 100, y: 20 }, "the right float drops below the left one");
    Expect.near(page.box("#000000").y, 20, "no higher than the float before it");
});

suite.test("float", "is not higher than an earlier block and shares the current line when it fits", (runner) => {
    const after = flow.page(runner, "b { float: left; width: 50px }", "<a/><b/>");
    Expect.near(after.box(GREEN).y, 20, "after a block");
    const left = flow.page(runner, "c { width: 200px } a { float: left; width: 50px }", "<c>xx<a/></c>");
    Expect.box(left.box(RED), { x: 0, y: 0 }, "aligned with the top of the line");
    Expect.near(left.find("xx").x, 50, "earlier content of the line moves over");
    const right = flow.page(runner, "c { width: 200px } a { float: right; width: 50px }", "<c>xx<a/></c>");
    Expect.box(right.box(RED), { x: 150, y: 0 }, "right float");
    Expect.near(right.find("xx").x, 0, "content stays");
});

suite.test("float", "shortens only the line boxes next to it and pushes down content that does not fit", (runner) => {
    const lines = flow.page(runner, "c { width: 100px } a { float: left; width: 50px }", "<c><a/>aaaa bbbb</c>");
    Expect.near(lines.find("aaaa").x, 50, "beside the float");
    Expect.near(lines.find("bbbb").x, 0, "below it");
    const long = flow.page(runner, "c { width: 100px } a { float: left; width: 60px; height: 40px }", "<c><a/>abcdef</c>");
    Expect.near(long.find("abcdef").x, 0, "unbreakable content");
    assert.ok(long.find("abcdef").y > 40, "is moved below the float");
    const empty = flow.page(runner, "a { float: left; width: 50px; height: 0 } c { background: none }", "<c><a/>xx</c>");
    Expect.near(empty.find("xx").x, 0, "a float without height shortens nothing");
});

suite.test(["float", "overflow"], "keeps the border box of a new formatting context off the float", (runner) => {
    const page = flow.page(runner, "a { float: left; width: 50px; height: 40px } b { overflow: hidden }", "<a/><b/>");
    const box = page.box(GREEN);
    assert.ok(box.x >= 50 - 0.01 || box.y >= 40 - 0.01, "no overlap");
});

suite.test("clear", "moves the border box below the floats of the named side", (runner) => {
    const top = (value) => flow.page(runner, "a { float: left; width: 50px; height: 40px } b { float: right; width: 50px; height: 60px } "
        + "e { height: 10px; background: #000000; clear: " + value + " }", "<a/><b/><e/>").box("#000000").y;
    Expect.near(top("none"), 0, "none");
    Expect.near(top("left"), 40, "left");
    Expect.near(top("right"), 60, "right");
    Expect.near(top("both"), 60, "both");
    Expect.near(top("left; margin-top: 70px"), 70, "a margin already past the float needs no clearance");
    Expect.near(top("left; margin-top: 30px"), 40, "clearance can be less than nothing above the margin");
});

suite.test("clear", "applies the extra float rule to floats and ignores floats of other formatting contexts", (runner) => {
    const floated = flow.page(runner, "a, b { float: left; width: 50px } a { height: 40px } b { clear: left }", "<a/><b/>");
    Expect.box(floated.box(GREEN), { x: 0, y: 40 }, "a cleared float");
    const outside = flow.page(runner, "c { overflow: hidden; height: 10px } a { float: left; width: 50px; height: 40px } b { clear: left }", "<c><a/></c><b/>");
    Expect.near(outside.box(GREEN).y, 10, "a float inside another context");
});

suite.test(["position", "left", "right", "top", "bottom"], "offset a relatively positioned box without moving what follows", (runner) => {
    const at = (css, direction = "ltr") => {
        const page = flow.page(runner, "c { width: 200px; height: 100px; direction: " + direction + " } a { position: relative; width: 50px; " + css
            + " } b { width: 50px }", "<c><a/><b/></c>");
        return { moved: page.box(RED), next: page.box(GREEN) };
    };
    const still = at("");
    Expect.box(at("left: 10px").moved, { x: still.moved.x + 10, y: 0 }, "left");
    Expect.near(at("right: 10px").moved.x, still.moved.x - 10, "right alone");
    Expect.near(at("left: 10px; right: 30px").moved.x, still.moved.x + 10, "left wins in ltr");
    // In rtl the 50px box starts at the right edge of the 200px containing block.
    Expect.near(at("left: 10px; right: 30px", "rtl").moved.x, 120, "right wins in rtl");
    Expect.near(at("top: 7px; bottom: 30px").moved.y, 7, "top wins");
    Expect.near(at("bottom: 7px").moved.y, -7, "bottom alone");
    Expect.near(at("left: 10%; top: 10%").moved.x, still.moved.x + 20, "left of the width");
    Expect.near(at("left: 10%; top: 10%").moved.y, 10, "top of the height");
    Expect.near(at("top: 30px; left: 30px").next.y, 20, "the next box");
    Expect.near(at("position: static; left: 10px; top: 10px").moved.x, still.moved.x, "static ignores offsets");
});

suite.test("display", "breaks an inline box around a block and moves the block with it", (runner) => {
    const at = (css) => flow.page(runner, "c { width: 200px; background: none } a { display: inline; background: none; " + css + " }",
        "<c><a>xx<b/>yy</a></c>");
    const page = at("");
    Expect.box(page.box(GREEN), { x: 0, y: 20, width: 200 }, "the block takes the width of the containing block");
    Expect.near(page.find("xx").x, 0, "before");
    assert.ok(page.find("yy").y > 40, "after");
    Expect.near(at("position: relative; left: 10px").box(GREEN).x, 10, "the offset of the inline box reaches the block");
});

suite.test("position", "fixed repeats a box on every page", (runner) => {
    const rendered = runner.render({
        xml: "<r><a/><b/></r>",
        css: "a { display: block; position: fixed; top: 0; left: 0; width: 10px; height: 10px; background: " + RED
            + " } b { display: block; height: 900px }"
    });
    assert.equal(rendered.count, 2, "pages");
    for (const page of rendered.pages) {
        Expect.box(page.box(RED), { x: 0, y: 0 }, "page " + page.number);
    }
});

suite.test(["quotes", "content"], "choose the pair by depth, repeat the last one and ignore a close quote that goes below zero", (runner) => {
    const text = (css, content = "<q>a<q>b<q>c</q></q></q>") => runner.render({
        xml: "<r>" + content + "</r>",
        css: "q { quotes: \"<\" \">\" \"[\" \"]\" } q::before { content: open-quote } q::after { content: close-quote } " + css
    }).page().strings().join("|");
    assert.equal(text(""), "<a[b[c]]>", "nesting");
    assert.equal(text("q { quotes: none }"), "abc", "none");
    assert.equal(text("r::before { content: close-quote \"x\" }", "<q>a</q>"), "x<a>", "negative depth");
    assert.equal(text("r::before { content: no-close-quote }", "<q>a</q>"), "<a>", "no-close-quote at depth zero");
    assert.equal(text("r::before { content: no-open-quote }", "<q>a</q>"), "[a]", "no-open-quote");
    assert.equal(text("q::after { content: no-close-quote } q.z::after, b q::after { content: close-quote }",
        "<q>a</q> <b><q>b</q></b>"), "<a [b]", "a phantom close quote");
});

suite.test(["quotes", "content"], "follow the language example of section 12.3.1", (runner) => {
    const page = runner.render({
        xml: "<r><p xml:lang=\"no\"><q>a <q>b</q> c</q></p></r>",
        css: "p { display: block } q:lang(en) { quotes: \"<\" \">\" \"'\" \"'\" } q:lang(no) { quotes: \"\\ab\" \"\\bb\" \"[\" \"]\" } "
            + "q::before { content: open-quote } q::after { content: close-quote }"
    }).page();
    assert.deepEqual(page.strings(), ["\u00aba [b] c\u00bb"]);
});

suite.test(["counter-reset", "counter-increment", "content"], "process resets before increments, in the order written", (runner) => {
    const value = (css) => runner.render({ xml: "<r><p/></r>", css: "p { display: block } p::before { content: counter(n) } " + css }).page()
        .strings().join("|");
    assert.equal(value("p { counter-increment: n }"), "1", "no reset in scope");
    assert.equal(value(""), "0", "a use instantiates the counter");
    assert.equal(value("p { counter-increment: n 2; counter-reset: n 5 }"), "7", "reset first");
    assert.equal(value("p { counter-reset: n 2 n }"), "0", "the later reset");
    assert.equal(value("p { counter-increment: n n 2 }"), "3", "both increments");
    assert.equal(value("p { counter-increment: n -1 }"), "-1", "negative");
    assert.equal(value("p { counter-reset: n 4 } p { counter-reset: m 9 }"), "0", "the cascade keeps one declaration");
});

suite.test(["counter-reset", "counter-increment", "content"], "nest and take scope as the examples of section 12.4.1", (runner) => {
    const strings = (xml, css) => runner.render({ xml, css: "o, l, h, s { display: block } " + css }).page().strings();
    const list = "<r><o><l>a</l><l>b<o><l>c</l><l>d</l></o></l><l>e</l></o><o><l>f</l></o></r>";
    assert.deepEqual(strings(list, "o { counter-reset: i } l::before { content: counters(i, \".\") \" \"; counter-increment: i }"),
        ["1 a", "2 b", "2.1 c", "2.2 d", "3 e", "1 f"]);
    const chapters = "<r><h>A</h><s>b</s><s>c</s><h>D</h><s>e</s></r>";
    assert.deepEqual(strings(chapters, "r { counter-reset: c } h { counter-reset: n } h::before { content: counter(c) \" \"; counter-increment: c } "
        + "s::before { content: counter(c) \".\" counter(n) \" \"; counter-increment: n }"),
    ["1 A", "1.1 b", "1.2 c", "2 D", "2.1 e"]);
});

suite.test(["counter-increment", "display", "visibility"], "boxes that are not generated do not count but hidden ones do", (runner) => {
    const last = (css) => runner.render({
        xml: "<r><p>a</p><s>b</s><p>c</p></r>",
        css: "p, s { display: block } r { counter-reset: n } p, s { counter-increment: n } p::after { content: counter(n) } " + css
    }).page().strings().pop();
    assert.equal(last(""), "c3", "all counted");
    assert.equal(last("s { display: none }"), "c2", "display none");
    assert.equal(last("s { visibility: hidden }"), "c3", "hidden");
    assert.equal(last("s { counter-increment: none } s::before { content: normal; counter-increment: n }"), "c2", "pseudo-element not generated");
});

suite.test(["font-size", "color"], "inherit computed values and give the initial value to inherit on the root", (runner) => {
    const page = runner.render({
        xml: "<r><h><e>aa</e></h></r>",
        css: "r { font-size: 20px; color: inherit } h { display: block; font-size: 130% }"
    }).page();
    Expect.near(page.find("aa").size, 26, "the computed value of the parent is inherited");
    assert.equal(page.glyphs("#000000").length, 2, "initial color");
});

suite.test("width", "percentages of a box in an anonymous block refer to the closest element box", (runner) => {
    const page = flow.page(runner, "c { height: 100px; width: 200px; background: none } a { display: inline-block; width: 10px; height: 50% }",
        "<c>x<a/><b/></c>");
    Expect.near(page.box(RED).height, 50, "half of the element, not of the anonymous block");
});

suite.test("text-indent", "indents an anonymous block only when it is the first child", (runner) => {
    const page = runner.render({
        xml: "<r><p>aa<d>bb</d>cc</p></r>", css: "p, d { display: block } p { text-indent: 24px } d { text-indent: 0 }"
    }).page();
    Expect.near(page.find("aa").x, 24, "first child");
    Expect.near(page.find("bb").x, 0, "own value");
    Expect.near(page.find("cc").x, 0, "later anonymous block");
});

suite.test(["white-space", "unicode-bidi"], "collapse the spaces of the bidirectional example of section 16.6.2", (runner) => {
    const page = runner.render({
        xml: "<r><l>A <x> B </x> C</l></r>",
        css: "l { unicode-bidi: embed; direction: ltr } x { unicode-bidi: embed; direction: rtl }"
    }).page();
    Expect.near(page.find("A").x, 0, "A");
    Expect.near(page.find("B").x, 36, "two spaces after A");
    Expect.near(page.find("C").x, 48, "none after B");
});

suite.test("text-decoration", "propagates to in-flow blocks in the ancestor's color but not to floats, absolute boxes or inline blocks", (runner) => {
    const lines = (css) => {
        const page = runner.render({ xml: "<r><q>aa<e>bb</e></q></r>", css: "q { display: block; text-decoration: underline; color: " + BLUE
            + " } e { color: " + RED + "; " + css + " }" }).page();
        const painted = page.records.filter((record) => (record.kind === "fill" || record.kind === "stroke") && page.matches(record.color, BLUE));
        assert.equal(page.records.some((record) => (record.kind === "fill" || record.kind === "stroke") && page.matches(record.color, RED)), false,
            "the descendant's color is not used " + css);
        return Math.max(...painted.map((record) => (record.visible ?? record.box).x1));
    };
    Expect.near(lines("display: block"), 24, "block child", 0.5);
    for (const css of ["float: right", "position: absolute; left: 200px; top: 0", "display: inline-block; margin-left: 100px"]) {
        Expect.near(lines(css), 24, css, 0.5);
    }
});

suite.test(["orphans", "widows"], "split the paragraphs of the section 13.3.5 examples", (runner) => {
    const roomy = "orphans: 4; widows: 2";
    assert.deepEqual(breaks.lines(runner, 200, 20, roomy), [20], "20 lines stay");
    assert.deepEqual(breaks.lines(runner, 200, 21, roomy), [19, 2], "21 lines");
    assert.deepEqual(breaks.lines(runner, 200, 22, roomy), [20, 2], "22 lines");
    assert.deepEqual(breaks.lines(runner, 200, 23, roomy), [20, 3], "23 lines fill the first page");
    const tight = "orphans: 10; widows: 20";
    assert.deepEqual(breaks.lines(runner, 440, 8, tight), [8], "8 lines stay");
    assert.deepEqual(breaks.lines(runner, 440, 9, tight), [0, 9], "9 lines move as a block");
});

suite.test(["orphans", "widows"], "allow only positive values", (runner) => {
    assert.deepEqual(breaks.lines(runner, 580, 4, "orphans: 0"), [0, 4], "the initial 2 orphans remain");
    assert.deepEqual(breaks.lines(runner, 540, 4, "widows: -1"), [2, 2], "the initial 2 widows remain");
});

suite.test(["page-break-before", "page-break-after"], "force a break even where the other side asks to avoid it", (runner) => {
    const content = "<a>one</a><b>two</b>";
    assert.deepEqual(fixture.pages(runner, "a { page-break-after: always } b { page-break-before: avoid }", content), [["one"], ["two"]]);
    assert.deepEqual(fixture.pages(runner, "a { page-break-after: avoid } b { page-break-before: always }", content), [["one"], ["two"]]);
    assert.deepEqual(fixture.pages(runner, "b { page-break-before: left }", content), [["one"], ["two"]], "left");
    assert.deepEqual(fixture.pages(runner, "b { page-break-before: right }", content), [["one"], [], ["two"]], "right");
});

suite.test(["page-break-inside", "page-break-after"], "give way when too few break points are left", (runner) => {
    const content = "<g><a>one</a><a>two</a><a>three</a><a>four</a><a>five</a><a>six</a></g>";
    const all = [["one", "two", "three", "four", "five"], ["six"]];
    assert.deepEqual(fixture.pages(runner, "g { page-break-inside: avoid; orphans: 1; widows: 1 }", content), all, "rule B");
    assert.deepEqual(fixture.pages(runner, "a { page-break-after: avoid; orphans: 1; widows: 1 }", content), all, "rule A");
});

suite.test("margin-top", "is zero after an unforced page break", (runner) => {
    const rendered = runner.render({
        xml: "<r><a>one</a><b>two</b></r>",
        css: "@page { size: 400px 100px; margin: 0 } a, b { display: block } a { height: 90px } b { margin-top: 30px }"
    });
    Expect.near(rendered.page(2).find("two").y, rendered.page(1).find("one").y, "at the top of the second page");
});

suite.test("@page", "takes the first page of a right-to-left document as a left page", (runner) => {
    const rendered = runner.render({
        xml: "<r><a/><b/></r>",
        css: "@page { size: 400px 100px; margin: 0 } @page :left { margin-left: 40px } @page :right { margin-left: 70px } "
            + "r { direction: rtl } a, b { display: block; height: 20px; background: " + RED + " } b { page-break-before: always }"
    });
    Expect.near(rendered.page(1).box(RED).x, 40, "page 1 is a left page");
    Expect.near(rendered.page(2).box(RED).x, 70, "page 2 is a right page");
});

suite.test("@page", "skips a malformed declaration up to its semicolon", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "@page { margin: 50px; & margin-left: 90px; margin-left: 20px } a { display: block; height: 20px; background: " + RED + " }"
    }).page();
    Expect.box(page.box(RED), { x: 20, y: 50 }, "the next declaration applies");
});

suite.test("background-attachment", "fixes a background to the page box and repeats it on every page", (runner) => {
    const rendered = runner.render({
        xml: "<r><a/></r>",
        css: "a { display: block; margin-left: 10px; height: 900px; background: " + GREEN + " url(p.png) no-repeat fixed }",
        files: { "p.png": new PngWriter().image(40, 20, () => [255, 0, 0]) }
    });
    assert.equal(rendered.count, 2);
    for (const page of rendered.pages) {
        Expect.color(page.colorAt(20, 10), RED, "the picture on page " + page.number);
        Expect.color(page.colorAt(5, 10), "#ffffff", "not outside the box on page " + page.number);
        Expect.color(page.colorAt(45, 10), GREEN, "placed from the page box edge on page " + page.number);
        Expect.color(page.colorAt(20, 30), GREEN, "painted once on page " + page.number);
    }
});

suite.test(["background-image", "background-color"], "show the color where the picture is unavailable", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>", css: "a { display: block; height: 20px; background: " + GREEN + " url(missing.png) }"
    }).page();
    Expect.color(page.colorAt(10, 10), GREEN, "the background color");
});

suite.test("font-family", "drops declarations with unquoted punctuation, digits or mixed strings", (runner) => {
    const invalid = ["Red/Black, serif", "\"Lucida\" Grande, serif", "Ahem!, serif", "test@foo, serif", "#POUND, serif", "Hawaii 5-0, serif"];
    for (const value of invalid) {
        const page = runner.render({
            xml: "<r><p>iiii</p></r>", css: "p { display: block; font-family: Mono; font-family: " + value + " }"
        }).page();
        Expect.near(page.find("iiii").width, 48, "the earlier declaration stays for " + value);
    }
});

suite.test("font-family", "takes a quoted generic keyword as a family name", (runner) => {
    const font = (value) => runner.render({ xml: "<r><p>iiii</p></r>", css: "p { display: block; font-family: " + value + " }" })
        .page().find("iiii").font;
    assert.equal(font("\"monospace\", serif"), font("serif"));
    assert.notEqual(font("monospace"), font("serif"));
});

suite.test("font-family", "has all five generic families", (runner) => {
    for (const family of ["serif", "sans-serif", "cursive", "fantasy", "monospace"]) {
        const page = runner.render({ xml: "<r><p>iiii mmmm</p></r>", css: "p { display: block; font-family: " + family + " }" }).page();
        assert.deepEqual(page.strings(), ["iiii mmmm"], family);
        if (family === "monospace") {
            Expect.near(page.find("iiii").width, page.find("mmmm").width, "monospace glyphs have one width");
        }
    }
});

suite.test("font-size", "takes percentages and em from the parent and rejects negative values", (runner) => {
    // A Mono character is 0.6em wide.
    const width = (css) => runner.render({ xml: "<r><p><a>iiii</a></p></r>", css: "p { display: block } " + css }).page().find("iiii").width;
    Expect.near(width("a { font-size: 80% }"), 38.4, "percentage");
    Expect.near(width("a { font-size: 2em }"), 96, "em");
    Expect.near(width("p { font-size: 150% }"), 72, "the computed length is inherited");
    Expect.near(width("a { font-size: 30px; font-size: -5px }"), 72, "negative");
});

suite.test(["font", "line-height"], "resets the line height and takes its percentage from the element's own size", (runner) => {
    const step = (css) => {
        const page = runner.render({ xml: "<r><p>one\ntwo</p></r>", css: "p { display: block; white-space: pre; " + css + " }" }).page();
        return page.find("two").y - page.find("one").y;
    };
    Expect.near(step("font: 40px/150% Mono"), 60, "150% of 40px");
    assert.ok(step("line-height: 80px; font: 20px Mono") < 40, "normal again");
});

suite.test("[attr]", "matches a default value declared in the internal DTD subset", (runner) => {
    const page = runner.render({
        xml: "<!DOCTYPE r [<!ATTLIST e notation (decimal|octal) \"decimal\">]><r><e>one</e><e notation=\"octal\">two</e></r>",
        css: "e { display: block } e[notation=decimal] { color: " + RED + " } e[notation=octal] { color: " + BLUE + " }"
    }).page();
    assert.deepEqual(page.strings(RED), ["one"]);
    assert.deepEqual(page.strings(BLUE), ["two"]);
});

suite.test(["::first-letter", "::first-line"], "overlap as in the example of section 5.12.2", (runner) => {
    const page = runner.render({
        xml: "<r><p>Some text that ends up on two lines</p></r>",
        css: "p { display: block; width: 190px; color: " + RED + " } p:first-letter { color: " + GREEN + "; font-size: 200% } "
            + "p:first-line { color: " + BLUE + " }"
    }).page();
    assert.deepEqual(page.strings(GREEN), ["S"]);
    assert.deepEqual(page.strings(BLUE), ["ome text that"]);
    assert.equal(page.strings(RED)[0], "ends up on two");
    Expect.near(page.find("S").size, 40, "twice the paragraph size");
});

suite.test("::first-letter", "takes punctuation, digits and generated content", (runner) => {
    const first = (content, css = "") => runner.render({
        xml: "<r><p>" + content + "</p></r>", css: "p { display: block } p:first-letter { color: " + RED + " } " + css
    }).page().strings(RED);
    assert.deepEqual(first("\"A\" b"), ["\"A\""], "punctuation before and after");
    assert.deepEqual(first("67 million"), ["6"], "digit");
    assert.deepEqual(first("abc", "p:before { content: \"Note: \" }"), ["N"], "generated content");
});

suite.test("::first-letter", "is not taken from an inline block or from a line after an empty first line", (runner) => {
    const red = (xml, css) => runner.render({ xml, css: "r, p { display: block } r:first-letter { color: " + RED + " } " + css })
        .page().glyphs(RED).length;
    assert.equal(red("<r><a>Hello</a> etcetera</r>", "a { display: inline-block }"), 0, "inline block");
    assert.equal(red("<r><p>\nFirst</p></r>", "p { white-space: pre }"), 0, "empty first line");
});

suite.test("text-decoration", "paints underlines under the text and line-throughs over it", (runner) => {
    const page = runner.render({
        xml: "<r><p><a>x</a></p></r>",
        css: "p { display: block; text-decoration: underline; color: " + BLUE + " } a { text-decoration: line-through; color: " + RED + " }"
    }).page();
    const at = (match) => page.records.findIndex(match);
    const paint = (color) => at((record) => (record.kind === "fill" || record.kind === "stroke") && page.matches(record.color, color));
    const text = at((record) => record.kind === "glyph");
    assert.ok(paint(BLUE) >= 0 && paint(BLUE) < text, "underline under the text");
    assert.ok(paint(RED) > text, "line-through over the text");
});

suite.test(["width", "height"], "percentages of an absolutely positioned box refer to the padding box", (runner) => {
    const page = flow.page(runner, "c { position: relative; width: 100px; height: 100px; padding: 10px } a { position: absolute; width: 50%; height: 50% }",
        "<c><a/></c>");
    Expect.box(page.box(RED), { width: 60, height: 60 }, "half of 120px");
});

suite.test(["margin-top", "margin-bottom"], "the margins of the root element do not collapse", (runner) => {
    const page = flow.page(runner, "r { margin-top: 10px } a { margin-top: 30px }", "<a/>");
    Expect.near(page.box(RED).y, 40, "root and first child");
});

suite.test("margin-top", "collapses with the top margin of the first child unless padding, border or a line box separate them", (runner) => {
    const at = (css, content = "<c><a/></c>") => {
        const page = flow.page(runner, "c { margin-top: 10px } a { margin-top: 30px } " + css, content);
        return { parent: page.box(BLUE).y, child: page.box(RED).y };
    };
    const collapsed = at("");
    Expect.near(collapsed.parent, 30, "parent moves with the collapsed margin");
    Expect.near(collapsed.child, 30, "child");
    const padded = at("c { padding-top: 1px }");
    Expect.near(padded.parent, 10, "padding, parent");
    Expect.near(padded.child, 41, "padding, child");
    const bordered = at("c { border-top: 2px solid " + BLUE + " }");
    Expect.near(bordered.child, 42, "border, child");
    const lined = at("", "<c>x<a/></c>");
    Expect.near(lined.parent, 10, "line box, parent");
    Expect.near(lined.child, 60, "line box, child");
});

suite.test("margin-bottom", "of a last child collapses with the parent's only when the parent has an automatic height", (runner) => {
    const at = (css) => {
        const page = flow.page(runner, "a { margin-bottom: 30px } c { margin-bottom: 10px } " + css, "<c><a/></c><b/>");
        return { height: page.box(BLUE).height, next: page.box(GREEN).y };
    };
    const automatic = at("");
    Expect.near(automatic.height, 20, "margin outside the parent");
    Expect.near(automatic.next, 50, "the larger margin");
    const definite = at("c { height: 20px }");
    Expect.near(definite.next, 30, "only the parent's margin");
    const padded = at("c { padding-bottom: 1px }");
    Expect.near(padded.height, 51, "margin inside the padding");
    Expect.near(padded.next, 61, "then the parent's margin");
});

suite.test(["margin-top", "margin-bottom"], "collapse through an empty box and join the margins around it", (runner) => {
    const css = "a { margin-bottom: 5px } e { margin: 10px 0 30px 0 } b { margin-top: 8px }";
    Expect.near(flow.gap(runner, css, "<a/><e/><b/>"), 30, "one margin");
    Expect.near(flow.gap(runner, css + " e { padding-top: 1px }", "<a/><e/><b/>"), 41, "padding keeps them apart");
    Expect.near(flow.gap(runner, css + " e { height: 4px }", "<a/><e/><b/>"), 44, "a height keeps them apart");
});

suite.test(["margin-top", "margin-bottom"], "the largest negative margin is deducted from the largest positive one across nested boxes", (runner) => {
    const content = "<a/><c><e><b/></e></c>";
    Expect.near(flow.gap(runner, "a { margin-bottom: 30px } c { margin-top: 10px } e { margin-top: -15px } b { margin-top: -5px }", content),
        15, "30 less 15");
    Expect.near(flow.gap(runner, "a { margin-bottom: -30px } c { margin-top: -10px } e { margin-top: -15px }", content), -30, "no positive margin");
});

suite.test(["margin-top", "margin-bottom"], "do not collapse with the children of a new block formatting context", (runner) => {
    for (const css of ["c { overflow: hidden }", "c { display: flow-root }", "c { float: left; width: 100px }",
        "c { position: absolute; width: 100px }", "c { display: inline-block; width: 100px }"]) {
        const page = flow.page(runner, "c { margin-top: 10px } a { margin-top: 30px } " + css, "<c><a/></c>");
        Expect.near(page.box(RED).y - page.box(BLUE).y, 30, css);
    }
});

suite.test(["margin-top", "margin-bottom"], "of floated and absolutely positioned boxes do not collapse", (runner) => {
    for (const css of ["a { float: left; width: 40px }", "a { position: absolute; width: 40px }"]) {
        const page = flow.page(runner, "c { margin-top: 10px; height: 100px } a { margin-top: 30px } " + css, "<c><a/></c>");
        Expect.near(page.box(BLUE).y, 10, css + " parent");
        Expect.near(page.box(RED).y, 40, css + " box");
    }
});

suite.test("margin-top", "of a child with clearance does not collapse with its parent's", (runner) => {
    const page = flow.page(runner, "c { margin-top: 10px } e { float: left; width: 50px; height: 50px } a { clear: left; margin-top: 30px }",
        "<c><e/><a/></c>");
    Expect.near(page.box(BLUE).y, 10, "parent");
    Expect.near(page.box(RED).y, 60, "below the float");
});

suite.test(["margin-left", "margin-right"], "horizontal margins never collapse", (runner) => {
    const page = flow.page(runner, "a, b { float: left; width: 40px; margin: 0 10px }", "<a/><b/>");
    Expect.near(page.box(GREEN).x - page.box(RED).x, 60, "both margins");
});

suite.test("direction", "puts the margins, borders and padding of a broken inline box on the sides section 8.6 names", (runner) => {
    const forward = flow.edges(runner, "ltr");
    assert.ok(forward.left.y < forward.right.y, "ltr starts with the left side and ends with the right one");
    const backward = flow.edges(runner, "rtl");
    assert.ok(backward.right.y < backward.left.y, "rtl starts with the right side and ends with the left one");
});

suite.test(["border", "border-left"], "a later longhand shorthand resets the color to the color property", (runner) => {
    const page = flow.page(runner, "c { width: 100px; height: 50px; background: none; border: solid " + RED + "; border-left: double; color: "
        + BLUE + " }", "<c/>");
    Expect.near(page.ink(BLUE).x, 0, "left border takes the color property");
    assert.ok(page.ink(RED).x > 0, "the other borders stay red");
});

for (const property of ["page-break-before", "page-break-after"]) {
    const content = property === "page-break-before" ? "<a>one</a><b>two</b>" : "<b>one</b><a>two</a>";

    suite.test(property, "always breaks and auto and avoid do not", (runner) => {
        // CSS Fragmentation 4 §3.4 makes these legacy shorthands of break-before and break-after.
        assert.deepEqual(fixture.pages(runner, "b { " + property + ": always }", content), [["one"], ["two"]], "always");
        for (const value of ["auto", "avoid"]) {
            assert.deepEqual(fixture.pages(runner, "b { " + property + ": " + value + " }", content), [["one", "two"]], value);
        }
    });

    suite.test(property, "left and right choose the side of the next page", (runner) => {
        assert.equal(fixture.pages(runner, "b { " + property + ": left }", content).length, 2, "left");
        assert.equal(fixture.pages(runner, "b { " + property + ": right }", content).length, 3, "right");
    });

    suite.test(property, "values of the new property that the legacy one lacks are invalid", (runner) => {
        for (const value of ["page", "column", "recto", "avoid-page", "all"]) {
            const pages = fixture.pages(runner, "b { " + property + ": always; " + property + ": " + value + " }", content);
            assert.equal(pages.length, 2, value);
            assert.equal(fixture.pages(runner, "b { " + property + ": " + value + " }", content).length, 1, value + " alone");
        }
    });

    suite.test(property, "cascades with the modern property", (runner) => {
        const modern = property.replace("page-", "");
        assert.equal(fixture.pages(runner, "b { " + property + ": always; " + modern + ": auto }", content).length, 1, "modern later");
        assert.equal(fixture.pages(runner, "b { " + modern + ": auto; " + property + ": always }", content).length, 2, "legacy later");
    });
}

for (const property of ["page-break-before", "page-break-after"]) {
    suite.test(property, "avoid moves the neighbour along rather than breaking between them", (runner) => {
        const content = "<a>a1</a><a>a2</a><a>a3</a><a>a4</a><b>b1</b><g>g1</g>";
        const css = property === "page-break-before" ? "g { page-break-before: avoid }" : "b { page-break-after: avoid }";
        assert.deepEqual(fixture.pages(runner, css, content), [["a1", "a2", "a3", "a4"], ["b1", "g1"]]);
    });

    suite.test(property, "is not inherited and adds no empty page at the start or end of the document", (runner) => {
        const content = "<g><a>one</a><a>two</a></g>";
        assert.equal(fixture.pages(runner, "g { " + property + ": always }", content).length, 1, "no empty page, no break between the children");
    });
}

suite.test("page-break-inside", "avoid keeps the box together and auto lets it break", (runner) => {
    const content = "<a>a1</a><a>a2</a><a>a3</a><g><b>b1</b><b>b2</b><b>b3</b></g>";
    assert.deepEqual(fixture.pages(runner, "g { page-break-inside: avoid }", content), [["a1", "a2", "a3"], ["b1", "b2", "b3"]], "avoid");
    assert.deepEqual(fixture.pages(runner, "g { page-break-inside: auto }", content), [["a1", "a2", "a3", "b1", "b2"], ["b3"]], "auto");
    assert.deepEqual(fixture.pages(runner, "g { page-break-inside: avoid-page }", content), [["a1", "a2", "a3", "b1", "b2"], ["b3"]], "not a legacy value");
});

for (const property of ["page-break-before", "page-break-after"]) {
    const content = property === "page-break-before" ? "<a>one</a><b>two</b>" : "<b>one</b><a>two</a>";

    suite.test(property, "a forced value wins over avoid on the other side of the break and over an avoid ancestor", (runner) => {
        const other = property === "page-break-before" ? "a { page-break-after: avoid }" : "a { page-break-before: avoid }";
        for (const value of ["always", "left", "right"]) {
            const pages = fixture.pages(runner, other + " r { page-break-inside: avoid } b { " + property + ": " + value + " }", content);
            assert.deepEqual(pages.filter((page) => page.length > 0), [["one"], ["two"]], value);
        }
    });

    suite.test(property, "takes the parent value only with inherit and applies to block-level elements", (runner) => {
        const nested = property === "page-break-before" ? "<g><a>one</a><b>two</b></g>" : "<g><b>one</b><a>two</a></g>";
        assert.equal(fixture.pages(runner, "g { " + property + ": always } b { " + property + ": inherit }", nested).length, 2, "inherit");
        assert.equal(fixture.pages(runner, "b { display: inline; " + property + ": always }", content).length, 1, "inline");
    });
}

suite.test("page-break-inside", "avoid on an ancestor forbids breaks between all the lines and boxes inside it", (runner) => {
    const content = "<a>a1</a><a>a2</a><a>a3</a><g><d><b>b1</b><b>b2</b></d><b>b3</b></g>";
    const pages = fixture.pages(runner, "d { display: block } g { page-break-inside: avoid }", content);
    assert.deepEqual(pages, [["a1", "a2", "a3"], ["b1", "b2", "b3"]]);
    assert.deepEqual(fixture.pages(runner, "d { display: block } g { page-break-inside: avoid } d { page-break-inside: inherit }", content),
        [["a1", "a2", "a3"], ["b1", "b2", "b3"]], "inherit");
});

suite.test(["orphans", "widows"], "behave as in the two examples of section 13.3.5", (runner) => {
    // The page holds five lines.
    const lines = (count, name) => Array.from({ length: count }, (unused, i) => name + (i + 1)).join("\n");
    const sizes = (css, content) => fixture.pages(runner, "a { white-space: pre-line } " + css, content).map((page) => page.length);
    const paragraph = (count) => sizes("a { orphans: 4; widows: 2 }", "<a>" + lines(count, "p") + "</a>");
    assert.deepEqual(paragraph(5), [5], "all of it fits");
    assert.deepEqual(paragraph(6), [4, 2], "two lines go on");
    assert.deepEqual(paragraph(7), [5, 2], "two lines go on");
    assert.deepEqual(paragraph(8), [5, 3], "the first part takes what is available");
    const late = (count) => sizes("g { display: block; white-space: pre-line } a { orphans: 3; widows: 5 }",
        "<g>" + lines(3, "x") + "</g><a>" + lines(count, "p") + "</a>");
    assert.deepEqual(late(2), [5], "fits");
    assert.deepEqual(late(4), [3, 4], "cannot be split without breaking the orphans");
});

suite.test("z-index", "positioned boxes stack by z-index, then by document order", (runner) => {
    Expect.color(fixture.stack(runner, ""), BLUE, "document order");
    Expect.color(fixture.stack(runner, "a { z-index: 1 }"), RED, "positive");
    Expect.color(fixture.stack(runner, "a { z-index: 1 } b { z-index: 2 }"), GREEN, "larger wins");
    Expect.color(fixture.stack(runner, "a { z-index: 1 } b { z-index: 1 }"), GREEN, "equal levels keep order");
    Expect.color(fixture.stack(runner, "b { z-index: -1 } d { z-index: -2 }"), RED, "negative");
    Expect.color(fixture.stack(runner, "a { z-index: auto }"), BLUE, "auto");
});

suite.test("z-index", "does not apply to boxes that are not positioned and rejects non-integers", (runner) => {
    Expect.color(fixture.stack(runner, "a { position: static; z-index: 5 }"), BLUE, "static");
    Expect.color(fixture.stack(runner, "a { z-index: 1; z-index: 1.5 }"), RED, "number is invalid");
    Expect.color(fixture.stack(runner, "a { z-index: 2px }"), BLUE, "length is invalid");
});

suite.test("z-index", "an integer value establishes a stacking context", (runner) => {
    const xml = "<r><g><a/></g><b/></r>";
    const css = "g { display: block; position: relative; height: 0 } a { z-index: 10 } b { z-index: 2 } g { z-index: ";
    Expect.color(fixture.stack(runner, css + "1 }", xml), GREEN, "child trapped in its parent context");
    Expect.color(fixture.stack(runner, css + "auto }", xml), RED, "auto makes no context");
});

suite.test("z-index", "positioned boxes of level zero paint above blocks and floats of the normal flow", (runner) => {
    const css = "a { left: auto; top: auto } b { position: static; margin-top: -100px } d { position: static; float: left; margin-top: -100px }";
    for (const value of ["auto", "0"]) {
        Expect.color(fixture.stack(runner, css + " a { z-index: " + value + " }"), RED, value);
    }
    Expect.color(fixture.stack(runner, css + " a { z-index: -1 }"), BLUE, "a negative level goes below them");
});

suite.test("z-index", "a relatively positioned box takes part and an opaque float covers an earlier block", (runner) => {
    Expect.color(fixture.stack(runner, "a { position: relative; z-index: 1 }"), RED, "relative");
    Expect.color(fixture.stack(runner, "a, b, d { position: static; margin: -100px 0 0 0 } a { float: left; margin: 0 }"), RED,
        "floats paint above block backgrounds");
});

suite.test("z-index", "four boxes stack by their levels, the one that is not positioned at the bottom", (runner) => {
    const boxes = "<r><a/><b/><d/><g/></r>";
    const css = "g { display: block; width: 100px; height: 100px; background: #000000; margin: 0 } a { z-index: ";
    Expect.color(fixture.stack(runner, css + "1 } b { z-index: 3 } d { z-index: 2 }", boxes), GREEN, "the highest level");
    Expect.color(fixture.stack(runner, css + "1 } b { display: none } d { z-index: 2 }", boxes), BLUE, "the next one");
    Expect.color(fixture.stack(runner, css + "1 } b, d { display: none }", boxes), RED, "above the box that is not positioned");
});

suite.test("z-index", "is taken from the parent only with inherit, and a box without background hides nothing", (runner) => {
    const xml = "<r><g><a/></g><b/></r>";
    const css = "g { display: block; position: relative; z-index: 3; height: 0 } b { z-index: 2 } ";
    Expect.color(fixture.stack(runner, css + "a { z-index: inherit }", xml), RED, "inherit");
    Expect.color(fixture.stack(runner, "d { background: transparent; z-index: 5 }"), GREEN, "transparent box on top");
});

suite.test("z-index", "orders negative levels from the most negative, then by document order, above the root background", (runner) => {
    Expect.color(fixture.stack(runner, "a { display: none } b { z-index: -1 } d { z-index: -2 }"), GREEN, "most negative first");
    Expect.color(fixture.stack(runner, "a { display: none } b { z-index: -1 } d { z-index: -1 }"), BLUE, "tree order");
    Expect.color(fixture.stack(runner, "r { background: #000000 } a { z-index: -1 } b, d { display: none }"), RED, "root background");
});

suite.test("z-index", "0 makes an atomic context and auto lets positioned descendants into the parent one", (runner) => {
    const xml = "<r><g><a/></g><b/></r>";
    const css = "g { display: block; position: relative; height: 0 } a { z-index: 10 } b { z-index: 1 } g { z-index: ";
    Expect.color(fixture.stack(runner, css + "0 }", xml), GREEN, "0");
    Expect.color(fixture.stack(runner, css + "auto }", xml), RED, "auto");
});

suite.test("z-index", "paints block backgrounds, floats, text and then positioned boxes", (runner) => {
    const page = runner.render({
        xml: "<r><p/><f/><t>xx</t><a/></r>",
        css: "p, t { display: block } p { height: 50px; background: " + RED + " } f { float: left; width: 50px; height: 50px; background: "
            + GREEN + " } a { display: block; position: absolute; left: 0; top: 0; width: 50px; height: 50px; background: " + BLUE + " }"
    }).page();
    const at = (match) => page.records.findIndex(match);
    const fill = (color) => at((record) => record.kind === "fill" && page.matches(record.color, color));
    const order = [fill(RED), fill(GREEN), at((record) => record.kind === "glyph"), fill(BLUE)];
    assert.ok(order.every((index, i) => index >= 0 && (i === 0 || index > order[i - 1])), order.join());
});

suite.test("z-index", "a negative box paints above the background of its stacking context", (runner) => {
    const color = fixture.stack(runner, "g { display: block; position: relative; z-index: 0; width: 200px; height: 200px; background: " + BLUE
        + " } a { z-index: -1 }", "<r><g><a/></g></r>");
    Expect.color(color, RED, "negative child");
});
