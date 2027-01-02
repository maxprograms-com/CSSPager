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

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const CYAN = "#00ffff";
const MAGENTA = "#ff00ff";

class FlexLayout {
    render(runner, css, content = "<a/><b/><d/>", around = ["", ""]) {
        return runner.render({
            xml: "<r>" + around[0] + "<c>" + content + "</c>" + around[1] + "</r>",
            css: "c { display: flex; width: 300px } a, b, d, i { display: block } a { background: " + RED + " } b { background: " + GREEN
                + " } d { background: " + BLUE + " } i { background: " + MAGENTA + " } " + css
        }).page();
    }

    expect(page, axis, expected, message) {
        [RED, GREEN, BLUE].slice(0, expected.length).forEach((color, i) => Expect.near(page.box(color)[axis], expected[i], message + " item " + (i + 1)));
    }

    shrunk(runner, css, content) {
        return this.render(runner, "c { float: left; width: auto; background: " + CYAN + " } " + css, content).box(CYAN).width;
    }
}

const suite = new SpecSuite("css-flexbox-1-layout");
const fixture = new FlexLayout();
const TALL = "a, b, d { height: 20px } ";
const THREE = "<a>a</a><b>ab</b><d>abc</d>";

suite.test("flex", "shares the space left by the contents or the whole line, by basis (§7.1)", (runner) => {
    fixture.expect(fixture.render(runner, "a, b { flex: 1 1 auto } d { flex: 2 1 auto }", THREE), "width", [69, 81, 150], "relative flex");
    fixture.expect(fixture.render(runner, "a, b { flex: 1 } d { flex: 2 }", THREE), "width", [75, 75, 150], "absolute flex");
});

suite.test("flex", "an omitted basis is the length zero, also in a column without a height (§7.1)", (runner) => {
    const after = (value) => fixture.render(runner, "c { flex-direction: column } a { min-height: 0; flex: " + value + " } d { height: 20px }",
        "<a>x</a>", ["", "<d/>"]).box(BLUE).y;
    // §7.2.3: an unresolvable percentage would mean content and give the container 20px.
    Expect.near(after("0"), 0, "omitted basis");
    Expect.near(after("0 1 0%"), 20, "percentage basis");
});

suite.test("flex-basis", "auto takes the size property of the main axis (§7.1)", (runner) => {
    const column = fixture.render(runner, "c { flex-direction: column; height: 100px } a { flex: 1 1 auto; width: 70px; height: 30px } b, d { height: 20px }");
    Expect.box(column.box(RED), { width: 70, height: 60 }, "height in a column");
    const vertical = fixture.render(runner, "c { writing-mode: vertical-lr; height: 100px } a { width: 70px; height: 30px } b, d { width: 20px; height: 20px }");
    fixture.expect(vertical, "y", [0, 30, 50], "height in a vertical row");
});

suite.test("flex-basis", "the sizing keywords and functions of width give the size of the content (§7.2.3)", (runner) => {
    for (const [value, expected] of [["max-content", 108], ["min-content", 48], ["fit-content(60px)", 60], ["fit-content(20px)", 48]]) {
        const page = fixture.render(runner, "a { flex: 0 0 " + value + " }", "<a>abcd efgh</a>");
        Expect.near(page.box(RED).width, expected, value);
    }
});

suite.test("flex-wrap", "breaks the four buttons of the example into two lines (§6)", (runner) => {
    const page = (css) => fixture.render(runner, "c { flex-flow: row wrap } e { display: block; width: 80px } e:last-child { background: " + MAGENTA + " } " + css,
        "<e>1</e><e>2</e><e>3</e><e>4</e>");
    const fixed = page("");
    [["1", 0], ["2", 80], ["3", 160], ["4", 0]].forEach(([text, x]) => Expect.near(fixed.find(text).x, x, "button " + text));
    Expect.box(fixed.box(MAGENTA), { x: 0, y: 20, width: 80 }, "last button");
    const flexible = page("e { flex: auto }");
    [["1", 0], ["2", 100], ["3", 200], ["4", 0]].forEach(([text, x]) => Expect.near(flexible.find(text).x, x, "flexible button " + text));
    Expect.box(flexible.box(MAGENTA), { x: 0, y: 20, width: 300 }, "last flexible button");
});

suite.test("flex-wrap", "a multi-line container keeps lines as tall as their items, even when there is one (§6)", (runner) => {
    const y = (wrap) => fixture.render(runner, "c { height: 100px; align-content: flex-start; align-items: flex-end; flex-wrap: " + wrap
        + " } a { width: 40px; height: 20px }", "<a/>").box(RED).y;
    Expect.near(y("wrap"), 0, "wrap");
    Expect.near(y("nowrap"), 80, "nowrap");
});

suite.test("aspect-ratio", "gives the base size of an item with content basis and a definite cross size (§9.2, §9.8)", (runner) => {
    const box = (css) => fixture.render(runner, "a { flex: none; aspect-ratio: 2 / 1 } " + css, "<a/>").box(RED);
    Expect.box(box("a { height: 40px }"), { width: 80, height: 40 }, "own height");
    Expect.box(box("c { height: 50px }"), { width: 100, height: 50 }, "stretched in a definite container");
    Expect.box(box("c { height: 50px } a { max-height: 30px }"), { width: 60, height: 30 }, "stretched up to its maximum");
    Expect.box(box("c { flex-direction: column } a { width: 60px }"), { width: 60, height: 30 }, "column");
});

suite.test("flex-basis", "content in a column is the height of the text at its fit-content width (§9.2, §9.4)", (runner) => {
    const box = (css) => fixture.render(runner, "c { flex-direction: column; align-items: flex-start; width: 60px } " + css, "<a>abcd efgh</a>").box(RED);
    Expect.box(box(""), { width: 60, height: 40 }, "two lines");
    Expect.box(box("c { width: 200px }"), { width: 108, height: 20 }, "one line");
});

suite.test("flex-basis", "content of an orthogonal item in a column is its max-content size (§9.2)", (runner) => {
    const page = fixture.render(runner, "c { flex-direction: column; align-items: flex-start } a { writing-mode: vertical-rl } b { height: 20px; width: 20px }",
        "<a>abcd</a><b/>");
    Expect.box(page.box(RED), { width: 20, height: 48 }, "vertical item");
    Expect.near(page.box(GREEN).y, 48, "next item");
});

suite.test("flex-wrap", "collects lines with the sizes clamped by the minimum and maximum (§9.3)", (runner) => {
    const most = fixture.render(runner, TALL + "c { flex-wrap: wrap } a, b, d { flex: 0 0 200px; max-width: 100px }");
    fixture.expect(most, "y", [0, 0, 0], "maximum");
    const least = fixture.render(runner, TALL + "c { flex-wrap: wrap } a, b, d { flex: 0 0 10px; min-width: 150px }");
    fixture.expect(least, "y", [0, 0, 20], "minimum");
});

suite.test("order", "fills the lines in order-modified document order (§5.4, §9)", (runner) => {
    const page = fixture.render(runner, TALL + "c { flex-wrap: wrap } a, b, d { flex: 0 0 120px } d { order: -1 }");
    fixture.expect(page, "x", [120, 0, 0], "order");
    fixture.expect(page, "y", [0, 20, 0], "order");
});

suite.test(["flex-grow", "flex-shrink"], "an item whose clamped size goes against the flexing is frozen first (§9.2, §9.7)", (runner) => {
    const grow = fixture.render(runner, TALL + "a { flex: 1 1 200px; max-width: 50px } b { flex: 1 1 0px }", "<a/><b/>");
    fixture.expect(grow, "width", [50, 250], "growing");
    const shrink = fixture.render(runner, TALL + "a { flex: 0 1 10px; min-width: 100px } b { flex: 0 1 250px; min-width: 0 }", "<a/><b/>");
    fixture.expect(shrink, "width", [100, 200], "shrinking");
});

suite.test("flex-grow", "is not used when the clamped sizes already fill the line (§9.7)", (runner) => {
    const page = fixture.render(runner, TALL + "a { flex: 5 0 10px; min-width: 200px } b { flex: 5 0 150px }", "<a/><b/>");
    fixture.expect(page, "width", [200, 150], "shrink factors of zero");
});

suite.test("align-items", "an item with an auto cross margin takes no part in the baseline group (§8.3, §9.4)", (runner) => {
    const page = fixture.render(runner, "c { align-items: baseline } a { margin-top: auto } b { padding: 20px 0 }", "<a>x</a><b>y</b>");
    Expect.near(page.box(RED).y, 40, "pushed down by its margin");
    Expect.near(page.box(GREEN).y, 0, "alone in its group");
});

suite.test("align-content", "stretch behaves as flex-start when the lines overflow (§8.4, §9.4)", (runner) => {
    const lines = (wrap) => fixture.render(runner, TALL + "c { margin-top: 50px; height: 30px; flex-wrap: " + wrap
        + "; align-content: stretch } a, b, d { flex: 0 0 300px }");
    fixture.expect(lines("wrap"), "y", [50, 70, 90], "wrap");
    fixture.expect(lines("wrap-reverse"), "y", [60, 40, 20], "wrap-reverse");
});

suite.test("align-content", "stretch shares the space that a minimum height leaves between the lines (§8.4, §9.6)", (runner) => {
    // Without a definite height the lines do not grow in §9.4, but the last step of §9.6 aligns them in the 100px of the container.
    const page = fixture.render(runner, "c { flex-wrap: wrap; min-height: 100px; align-items: flex-start; background: " + CYAN + " } a, b { flex: 0 0 300px; height: 20px }",
        "<a/><b/>");
    Expect.near(page.box(CYAN).height, 100, "container");
    fixture.expect(page, "y", [0, 50], "lines of 50px");
});

suite.test("align-items", "stretch needs an automatic size, which a percentage that cannot resolve is not (§8.3)", (runner) => {
    const height = (value) => fixture.render(runner, "a { height: " + value + " } b { width: 40px; height: 60px }", "<a>x</a><b/>").box(RED).height;
    Expect.near(height("auto"), 60, "auto");
    Expect.near(height("50%"), 20, "percentage");
});

suite.test("align-items", "stretch makes the margin box fill the line (§8.3, §9.4)", (runner) => {
    const box = (css) => fixture.render(runner, "c { height: 100px } a { width: 40px; margin: 10px 0 20px; " + css + " }", "<a/>").box(RED);
    Expect.box(box("padding: 5px 0; border: 2px solid transparent"), { y: 10, height: 70 }, "margins, borders and padding");
    Expect.box(box("min-height: 90px"), { y: 10, height: 90 }, "minimum");
});

suite.test("height", "a stretched item is definite in a container without a height (§9.4, §9.8)", (runner) => {
    const page = fixture.render(runner, "a { width: 40px } b { width: 40px; height: 60px } i { height: 50% }", "<a><i/></a><b/>");
    Expect.near(page.box(MAGENTA).height, 30, "half of the line");
});

suite.test("height", "a definite flex basis makes the item definite in a column without a height (§9.8)", (runner) => {
    const page = fixture.render(runner, "c { flex-direction: column } a { flex: 0 0 60px } i { height: 50% }", "<a><i/></a>");
    Expect.near(page.box(MAGENTA).height, 30, "half of the basis");
});

suite.test("aspect-ratio", "stretching the cross size leaves the main size alone (§9.4)", (runner) => {
    const page = fixture.render(runner, "a { aspect-ratio: 1 / 1; width: 40px } b { width: 40px; height: 80px }", "<a/><b/>");
    Expect.box(page.box(RED), { width: 40, height: 80 }, "stretched item");
    Expect.near(page.box(GREEN).x, 40, "next item");
});

suite.test("flex-wrap", "a line is never smaller than zero (§9.4)", (runner) => {
    const page = fixture.render(runner, "a { width: 40px; height: 20px; margin-bottom: -50px } d { height: 20px }", "<a/>", ["", "<d/>"]);
    Expect.near(page.box(BLUE).y, 0, "content after the container");
});

const INLINE = "c { display: inline-flex; width: auto; align-items: flex-start } ";

suite.test(["flex-direction", "flex-wrap"], "the baseline of a container is that of its startmost item (§8.5)", (runner) => {
    const same = (css, text) => {
        const page = fixture.render(runner, INLINE + "a, b { padding-top: 10px } " + css, "<a>y</a><b>z</b>", ["x", ""]);
        Expect.near(page.find(text).y, page.find("x").y, css);
    };
    same("a { padding-top: 0 }", "y");
    same("b { padding-top: 0 } c { flex-direction: row-reverse }", "z");
    same("c { flex-direction: column }", "y");
    same("c { flex-direction: column-reverse }", "z");
    same("c { flex-wrap: wrap; width: 12px }", "y");
    same("c { flex-wrap: wrap-reverse; width: 12px }", "z");
});

suite.test("display: inline-flex", "a container without items has a baseline synthesized from its margin box (§8.5)", (runner) => {
    const page = fixture.render(runner, "c { display: inline-flex; width: 20px; height: 10px; margin-bottom: 5px; background: " + CYAN + " }", "", ["x", ""]);
    Expect.near(page.find("x").y, page.box(CYAN).y + 15, "bottom margin edge");
});

suite.test("align-items", "the last baseline of a container is that of its endmost item (§8.5)", (runner) => {
    const page = fixture.render(runner, "c { align-items: last baseline } a { display: flex; flex-direction: column }", "<a><i>x</i><i>u</i></a><b>y</b>");
    Expect.near(page.find("y").y, page.find("u").y, "last item of the column");
});

suite.test("vertical-align", "a container gives its baseline to the table cell that holds it (§8.5)", (runner) => {
    const page = runner.render({
        xml: "<r><t><w><k><c><a>x</a></c></k><k>y</k></w></t></r>", css: "t { display: table; border-spacing: 0 } w { display: table-row }"
            + " k { display: table-cell; padding: 0; vertical-align: baseline } c { display: flex } a { display: block; padding-top: 30px }"
    }).page();
    Expect.near(page.find("y").y, page.find("x").y, "cells of the row");
});

suite.test("margin: auto", "is zero in the intrinsic size of the container (§9.9)", (runner) => {
    Expect.near(fixture.shrunk(runner, TALL + "a { width: 40px; margin: auto }", "<a/>"), 40);
});

suite.test(["width", "min-width", "max-width"], "the preferred size counts in the contribution of an item, between its limits (§9.9.3)", (runner) => {
    const width = (css) => fixture.shrunk(runner, TALL + "a { flex: 1 1 0px; width: 80px } " + css, "<a/>");
    Expect.near(width(""), 80, "max-content");
    Expect.near(width("c { width: min-content }"), 80, "min-content");
    Expect.near(width("a { max-width: 30px }"), 30, "maximum");
    Expect.near(width("a { min-width: 110px }"), 110, "minimum");
});

suite.test("flex-shrink", "items shrink together in the intrinsic size of the container (§9.9.1)", (runner) => {
    const width = (css, content = "<a>ab</a><b>abcd</b>") => fixture.shrunk(runner, "a, b { flex: 0 1 100px; min-width: 0 } " + css, content);
    // The fractions are -0.76 and -0.52 of the base sizes, and the greater one is used for both.
    Expect.near(width(""), 96, "equal bases");
    Expect.near(width("b { flex-shrink: 0 }"), 124, "an item that cannot shrink");
    Expect.near(width("a { flex-shrink: 0.5 }", "<a>ab</a>"), 62, "a factor below one");
});

suite.test("flex-grow", "the example of an item that grows by half (§9.9.1)", (runner) => {
    // Without min-width the automatic minimum of the item, 200px, would hide the flexing of the example.
    const page = fixture.render(runner, "c { float: left; width: auto; background: " + CYAN + " } a { flex: 0.5 1 100px; min-width: 0 }"
        + " i { width: 200px; height: 20px }", "<a><i/></a>");
    Expect.near(page.box(CYAN).width, 150, "container");
    Expect.near(page.box(RED).width, 125, "item");
});

suite.test("flex-wrap", "min-content of a multi-line container caps and floors each contribution by its basis (§9.9.1)", (runner) => {
    const width = (css) => fixture.shrunk(runner, "c { width: min-content; flex-wrap: wrap } a, b { min-width: 0 } " + css, "<a>abcd</a><b>ab</b>");
    Expect.near(width("a { flex: 0 1 10px } b { flex: 1 1 10px }"), 24, "capped when it cannot grow");
    Expect.near(width("a { flex: 1 0 70px } b { flex: 1 1 10px }"), 70, "floored when it cannot shrink");
    Expect.near(width("a { flex: 1 1 10px } b { flex: 1 1 10px }"), 48, "largest contribution");
});

suite.test("flex-wrap", "the intrinsic width of a multi-line column is one item or all its lines (§9.9.2)", (runner) => {
    const width = (value) => fixture.shrunk(runner, "c { flex-flow: column wrap; height: 40px; width: " + value + " } a, b, d { width: 40px; height: 20px }");
    Expect.near(width("min-content"), 40, "min-content");
    Expect.near(width("max-content"), 80, "max-content");
});

suite.test("width", "the intrinsic cross size of a single-line column is its largest item (§9.9.2)", (runner) => {
    const width = (value) => fixture.shrunk(runner, "c { flex-direction: column; width: " + value + " }", "<a>ab cd</a><b>abc</b>");
    Expect.near(width("max-content"), 60, "max-content");
    Expect.near(width("min-content"), 36, "min-content");
});
