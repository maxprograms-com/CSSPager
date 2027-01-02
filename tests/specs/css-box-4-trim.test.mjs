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

import { FLOWS, LOGICAL_SIDES, SIDES } from "../support/BorderBox.mjs";
import { Expect } from "../support/Expect.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const CYAN = "#00ffff";
const YELLOW = "#ffff00";
const MARGINS = { top: 10, right: 20, bottom: 30, left: 40 };

class Trimming {
    render(runner, css, body) {
        return runner.render({
            xml: "<r><c>" + body + "</c></r>",
            css: "c { display: block; position: absolute; left: 100px; top: 100px; background: " + BLUE + " } a, b, d, e { display: block }"
                + " a { background: " + RED + " } b { background: " + GREEN + " } d { background: " + CYAN + " } e { background: " + YELLOW + " } " + css
        }).page();
    }

    place(page, color, outer = BLUE) {
        const container = page.box(outer);
        const box = page.box(color);
        return { x: box.x - container.x, y: box.y - container.y, width: box.width, height: box.height };
    }

    single(runner, css) {
        // The container shrinks around the margin box of its only child, so that the four margins can be measured.
        const page = this.render(runner, "a { width: 20px; height: 20px; margin: 10px 20px 30px 40px } " + css, "<a/>");
        const container = page.box(BLUE);
        const { x, y } = this.place(page, RED);
        return { top: y, left: x, right: container.width - x - 20, bottom: container.height - y - 20 };
    }

    trimmed(actual, sides, message) {
        for (const side of SIDES) {
            Expect.near(actual[side], sides.includes(side) ? 0 : MARGINS[side], message + " " + side);
        }
    }
}

const suite = new SpecSuite("css-box-4-trim");
const fixture = new Trimming();
const ITEMS = "a, b { width: 40px; height: 20px; margin: 10px 15px } ";

for (const [container, display] of [["block container", "block"], ["flex container", "flex"], ["grid container", "grid"]]) {
    for (const side of LOGICAL_SIDES) {
        suite.test("margin-trim", side + " trims that flow-relative side of a " + container + " only", (runner) => {
            // Block containers keep the inline-axis margins of their block-level children.
            const effective = display !== "block" || side.startsWith("block");
            for (const flow of FLOWS) {
                const actual = fixture.single(runner, "c { display: " + display + "; " + flow.css + "; margin-trim: " + side + " }");
                fixture.trimmed(actual, effective ? [flow[side]] : [], flow.name);
            }
        });
    }
}

suite.test("margin-trim", "takes the side keywords in any order, and block and inline stand for two sides each", (runner) => {
    for (const [value, sides] of [["block", ["top", "bottom"]], ["block-start block-end", ["top", "bottom"]], ["inline", ["left", "right"]],
        ["inline-end inline-start", ["left", "right"]], ["block-end inline-end", ["bottom", "right"]], ["inline-start block-start", ["top", "left"]],
        ["inline-end block-end block-start", ["top", "right", "bottom"]], ["inline-end block-end inline-start block-start", SIDES], ["inline block", SIDES],
        ["BLOCK Inline", SIDES], ["none", []]]) {
        fixture.trimmed(fixture.single(runner, "c { display: flex; margin-trim: " + value + " }"), sides, value);
    }
});

suite.test("margin-trim", "repeated and mixed keywords and other values are invalid", (runner) => {
    for (const value of ["block block", "block-end block-end", "inline block-start", "block inline-end", "none none", "inline none", "auto", "0", "all",
        "block-end, inline-end"]) {
        fixture.trimmed(fixture.single(runner, "c { display: flex; margin-trim: block-start; margin-trim: " + value + " }"), ["top"], value);
    }
});

suite.test("margin-trim", "takes the CSS-wide keywords", (runner) => {
    const at = (value) => fixture.single(runner, "r { margin-trim: inline } c { display: flex; margin-trim: block; margin-trim: " + value + " }");
    for (const value of ["initial", "unset", "revert"]) {
        fixture.trimmed(at(value), [], value);
    }
    fixture.trimmed(at("inherit"), ["left", "right"], "inherit");
});

for (const [name, css] of [
    ["blocks", "c { display: block }"],
    ["flow roots", "c { display: flow-root }"],
    ["inline blocks", "c { display: inline-block }"],
    ["list items", "c { display: list-item; list-style: none }"],
    ["table cells", "c { display: table-cell }"],
    ["table captions", "c { display: table-caption }"]
]) {
    suite.test("margin-trim", "applies to " + name, (runner) => {
        const page = fixture.render(runner, "c { position: static; padding: 5px 0; margin-trim: block } a { width: 20px; height: 20px; margin: 10px 0 30px } " + css, "<a/>");
        Expect.near(fixture.place(page, RED).y, 5, "only the padding is above the child");
        Expect.near(page.box(BLUE).height, 30, "only the padding is below the child");
    });
}

suite.test("margin-trim", "does not apply to tables", (runner) => {
    const page = fixture.render(runner, "t { display: table; border-spacing: 0; margin-trim: block inline } a { display: table-caption; height: 20px; margin: 10px 0 }"
        + " w { display: table-row } b { display: table-cell; width: 50px; height: 20px }", "<t><a/><w><b/></w></t>");
    Expect.near(fixture.place(page, RED).y, 10, "margin of the caption");
});

suite.test("margin-trim", "does not apply to inline boxes", (runner) => {
    const page = fixture.render(runner, "c { width: 200px } i { display: inline; margin-trim: block inline } a { display: inline-block; width: 20px; height: 20px;"
        + " margin: 10px 15px }", "<i><a/></i>");
    Expect.box(fixture.place(page, RED), { x: 15, y: 10 }, "margins of the inline block");
});

suite.test("margin-trim", "a block container keeps every margin of its inline-level children", (runner) => {
    const page = fixture.render(runner, "c { margin-trim: block inline } a { display: inline-block; vertical-align: top; width: 20px; height: 20px;"
        + " margin: 30px 15px }", "<a/>");
    Expect.box(fixture.place(page, RED), { x: 15, y: 30 }, "start margins");
    Expect.box(page.box(BLUE), { width: 50, height: 80 }, "end margins");
});

suite.test("margin-trim", "truncates negative margins to zero", (runner) => {
    for (const display of ["block", "flex", "grid"]) {
        const page = fixture.render(runner, "c { display: " + display + "; margin-trim: block } a { width: 20px; height: 20px; margin: -10px 0 -5px }", "<a/>");
        Expect.near(fixture.place(page, RED).y, 0, display + " start");
        Expect.near(page.box(BLUE).height, 20, display + " end");
    }
});

suite.test("margin-trim", "keeps the other margin of an empty first child and the margin of the sibling after it", (runner) => {
    // Section 3.3 excludes the box's own margins and its siblings' from the collapsed margins that are truncated.
    const at = (sibling) => fixture.place(fixture.render(runner, "c { width: 100px; margin-trim: block-start } a { margin: 50px 0 15px }"
        + " b { height: 20px; margin-top: " + sibling + " }", "<a/><b/>"), GREEN).y;
    Expect.near(at("30px"), 30, "margin of the sibling");
    Expect.near(at("5px"), 15, "bottom margin of the empty box");
});

suite.test("margin-trim", "keeps the other margin of an empty last child and the margin of the sibling before it", (runner) => {
    const at = (sibling) => fixture.render(runner, "c { width: 100px; margin-trim: block-end } b { margin: 15px 0 50px }"
        + " a { height: 20px; margin-bottom: " + sibling + " }", "<a/><b/>").box(BLUE).height;
    Expect.near(at("30px"), 50, "margin of the sibling");
    Expect.near(at("5px"), 35, "top margin of the empty box");
});

suite.test("margin-trim", "keeps the margins of the container that collapse with those of its children", (runner) => {
    const at = (value) => {
        const page = fixture.render(runner, "c { width: 100px } a { margin: 10px 0; margin-trim: " + value + " } b { height: 20px; margin: 30px 0 }", "<a><b/></a>");
        return { child: fixture.place(page, GREEN).y, height: page.box(BLUE).height };
    };
    const none = at("none");
    Expect.near(none.child, 30, "none: the larger margin");
    Expect.near(none.height, 80, "none: height");
    const block = at("block");
    Expect.near(block.child, 10, "block: the margin of the container");
    Expect.near(block.height, 40, "block: height");
});

suite.test("margin-trim", "keeps the margins of descendants that padding separates from the trimmed margin", (runner) => {
    const page = fixture.render(runner, "c { width: 100px; margin-trim: block } a { padding: 5px 0; margin: 10px 0 } b { height: 20px; margin: 30px 0 }", "<a><b/></a>");
    Expect.box(fixture.place(page, RED), { y: 0, height: 90 }, "child");
    Expect.near(fixture.place(page, GREEN).y, 35, "descendant");
    Expect.near(page.box(BLUE).height, 90, "container");
});

suite.test("margin-trim", "keeps the margin of a block that has text between it and the edge", (runner) => {
    const before = fixture.render(runner, "c { width: 100px; margin-trim: block } a { height: 20px; margin-top: 10px }", "MM<a/>");
    Expect.near(fixture.place(before, RED).y, 30, "text before the block");
    const after = fixture.render(runner, "c { width: 100px; margin-trim: block } a { height: 20px; margin-bottom: 10px }", "<a/>MM");
    Expect.near(after.box(BLUE).height, 50, "text after the block");
});

suite.test("margin-trim", "looks past floats and absolutely positioned boxes for the first and last in-flow child", (runner) => {
    const css = "c { width: 100px; margin-trim: block } a { height: 20px; margin: 10px 0 } b { width: 20px; height: 10px } ";
    const float = fixture.render(runner, css + "b { float: left }", "<b/><a/>");
    Expect.near(fixture.place(float, RED).y, 0, "after a float");
    const page = fixture.render(runner, css + "b { position: absolute; margin: 5px 0 }", "<b/><a/><b/>");
    Expect.near(fixture.place(page, RED).y, 0, "after an absolutely positioned box");
    Expect.near(page.box(BLUE).height, 20, "before an absolutely positioned box");
    Expect.near(page.boxes(GREEN)[0].y - page.box(BLUE).y, 5, "margin of the absolutely positioned box");
});

suite.test("margin-trim", "keeps the margins inside flex and grid items", (runner) => {
    for (const display of ["flex", "grid"]) {
        const page = fixture.render(runner, "c { display: " + display + "; margin-trim: block inline } a { margin: 10px } b { width: 20px; height: 20px; margin: 15px }",
            "<a><b/></a>");
        Expect.box(fixture.place(page, RED), { x: 0, y: 0, width: 50, height: 50 }, display + " item");
        Expect.box(fixture.place(page, GREEN), { x: 15, y: 15 }, display + " content of the item");
    }
});

suite.test("margin-trim", "reaches the first and last items of each flex line and every item of the first and last lines", (runner) => {
    const css = "c { display: flex; flex-wrap: wrap; align-items: flex-start; width: 200px; margin-trim: block inline }"
        + " a, b, d, e { width: 80px; height: 20px; margin: 4px 5px } b { margin-top: 8px } e { margin-bottom: 8px } ";
    const page = fixture.render(runner, css, "<a/><b/><d/><e/>");
    Expect.box(fixture.place(page, RED), { x: 0, y: 0 }, "first of the first line");
    Expect.box(fixture.place(page, GREEN), { x: 90, y: 0 }, "last of the first line");
    Expect.box(fixture.place(page, CYAN), { x: 0, y: 28 }, "first of the last line");
    Expect.box(fixture.place(page, YELLOW), { x: 90, y: 28 }, "last of the last line");
    Expect.near(page.box(BLUE).height, 48, "height");
    const end = fixture.render(runner, css + "c { justify-content: flex-end }", "<a/><b/><d/><e/>");
    Expect.near(fixture.place(end, GREEN).x, 120, "end of the first line");
    Expect.near(fixture.place(end, YELLOW).x, 120, "end of the last line");
});

suite.test("margin-trim", "trims the items next to the edge in reversed and reordered flex lines", (runner) => {
    const css = ITEMS + "a, b { margin: 0 15px } c { display: flex; width: 200px; ";
    const end = fixture.render(runner, css + "flex-direction: row-reverse; margin-trim: inline-end }", "<a/><b/>");
    Expect.near(fixture.place(end, RED).x, 160, "row-reverse: first item at the inline end");
    Expect.near(fixture.place(end, GREEN).x, 90, "row-reverse: second item");
    const start = fixture.render(runner, css + "flex-direction: row-reverse; justify-content: flex-end; margin-trim: inline-start }", "<a/><b/>");
    Expect.near(fixture.place(start, GREEN).x, 0, "row-reverse: last item at the inline start");
    const ordered = fixture.render(runner, css + "margin-trim: inline-start } a { order: 2 }", "<a/><b/>");
    Expect.near(fixture.place(ordered, GREEN).x, 0, "order: item that comes first");
    Expect.near(fixture.place(ordered, RED).x, 70, "order: item that comes last");
});

suite.test("margin-trim", "trims the line or item next to the edge in wrap-reverse and column-reverse containers", (runner) => {
    const wrapped = fixture.render(runner, "c { display: flex; flex-wrap: wrap-reverse; width: 200px; margin-trim: block-start }"
        + " a, b { width: 150px; height: 20px; margin: 10px 0 }", "<a/><b/>");
    Expect.near(fixture.place(wrapped, GREEN).y, 0, "wrap-reverse: last line at the block start");
    Expect.near(fixture.place(wrapped, RED).y, 40, "wrap-reverse: first line");
    Expect.near(wrapped.box(BLUE).height, 70, "wrap-reverse: height");
    const column = fixture.render(runner, ITEMS + "c { display: flex; flex-direction: column-reverse; margin-trim: block-end }", "<a/><b/>");
    Expect.near(fixture.place(column, GREEN).y, 10, "column-reverse: last item");
    Expect.near(fixture.place(column, RED).y, 50, "column-reverse: first item");
    Expect.near(column.box(BLUE).height, 70, "column-reverse: height");
});

suite.test("margin-trim", "ignores a collapsed flex item at the end of a line", (runner) => {
    const page = fixture.render(runner, ITEMS + "c { display: flex; width: 200px; justify-content: flex-end; margin-trim: inline-end }"
        + " d { width: 30px; visibility: collapse }", "<a/><b/><d/>");
    Expect.near(fixture.place(page, GREEN).x, 160, "last visible item");
});

suite.test("margin-trim", "truncates automatic margins to zero", (runner) => {
    const page = fixture.render(runner, "c { display: flex; width: 200px; margin-trim: inline-start } a { width: 40px; height: 20px; margin-left: auto }", "<a/>");
    Expect.near(fixture.place(page, RED).x, 0, "flex item");
});

suite.test("margin-trim", "trims every item in the first and last grid tracks and keeps the margins between tracks", (runner) => {
    const css = "c { display: grid; grid-template: 30px 30px / 50px 50px; margin-trim: block inline } a, b, d, e { width: 10px; height: 10px; margin: 2px 4px 6px 8px } ";
    const check = (align, expected) => {
        const page = fixture.render(runner, css + "c { justify-items: " + align + "; align-items: " + align + " }", "<a/><b/><d/><e/>");
        [RED, GREEN, CYAN, YELLOW].forEach((color, index) => {
            const [x, y] = expected[index];
            Expect.box(fixture.place(page, color), { x, y }, align + " item " + (index + 1));
        });
    };
    check("start", [[0, 0], [58, 0], [0, 32], [58, 32]]);
    check("end", [[36, 14], [90, 14], [36, 50], [90, 50]]);
});

suite.test("margin-trim", "trims both margins of a grid item that spans from edge to edge", (runner) => {
    const page = fixture.render(runner, "c { display: grid; grid-template: 30px 30px / 50px 50px; margin-trim: block inline } a { grid-area: 1 / 1 / 3 / 3; margin: 10px }", "<a/>");
    Expect.box(fixture.place(page, RED), { x: 0, y: 0, width: 100, height: 60 }, "stretched item");
});

suite.test("margin-trim", "trimmed margins do not count in the size of automatic grid tracks", (runner) => {
    const page = fixture.render(runner, ITEMS + "c { display: grid; grid-template-columns: auto auto; margin-trim: block inline }", "<a/><b/>");
    Expect.near(fixture.place(page, RED).x, 0, "first column");
    Expect.near(fixture.place(page, GREEN).x, 70, "second column");
    Expect.box(page.box(BLUE), { width: 110, height: 20 }, "container");
});

suite.test("margin-trim", "ignores collapsed grid tracks at the end but not empty ones", (runner) => {
    const at = (repeat) => fixture.place(fixture.render(runner, "c { display: grid; width: 200px; grid-template-columns: repeat(" + repeat + ", 100px);"
        + " justify-items: end; margin-trim: inline-end } a { width: 40px; height: 20px; margin: 0 15px }", "<a/>"), RED).x;
    Expect.near(at("auto-fit"), 60, "collapsed track after the item");
    Expect.near(at("auto-fill"), 45, "empty track after the item");
});

suite.test("margin-trim", "is not affected by the alignment space around grid tracks", (runner) => {
    const page = fixture.render(runner, "c { display: grid; width: 200px; height: 100px; grid-template: 30px / 100px; place-content: end; margin-trim: block-start inline-start }"
        + " a { width: 40px; height: 20px; margin: 10px 15px }", "<a/>");
    Expect.box(fixture.place(page, RED), { x: 100, y: 70 }, "start of the track");
});

suite.test("margin-trim", "is not affected by the alignment space in a block container", (runner) => {
    const page = fixture.render(runner, "c { width: 100px; height: 100px; align-content: center; margin-trim: block } a { height: 20px; margin: 30px 0 10px }", "<a/>");
    Expect.near(fixture.place(page, RED).y, 40, "centered without its margins");
});

suite.test("margin-trim", "trims the first and last child of a multi-column container and not the margins at its column breaks", (runner) => {
    // §3.3.1 lists the margins that are discarded, and CSS Fragmentation 4, 5.2 keeps the one after a forced break.
    const at = (value) => {
        const page = fixture.render(runner, "c { width: 200px; column-count: 2; column-gap: 0; margin-trim: " + value + " } a, b { height: 20px; margin: 10px 0 }"
            + " b { break-before: column }", "<a/><b/>");
        return { first: fixture.place(page, RED), second: fixture.place(page, GREEN), height: page.box(BLUE).height };
    };
    const none = at("none");
    Expect.near(none.first.y, 10, "none: first child");
    Expect.box(none.second, { x: 100, y: 10 }, "none: after the break");
    Expect.near(none.height, 40, "none: height");
    const block = at("block");
    Expect.near(block.first.y, 0, "block: first child");
    Expect.box(block.second, { x: 100, y: 10 }, "block: after the break");
    Expect.near(block.height, 30, "block: height");
});

suite.test("margin-trim", "trims the first and last child of a container that breaks across pages and not the margins at the break", (runner) => {
    const at = (css) => {
        const rendered = runner.render({
            xml: "<r><c><a/><b/></c></r>",
            css: "@page { size: 400px 100px } c { display: flow-root; margin-trim: block; background: " + BLUE + " } a, b { display: block; height: 20px; margin: 10px 0 }"
                + " a { background: " + RED + " } b { background: " + GREEN + " } " + css
        });
        return { first: rendered.page(1).box(RED).y, second: rendered.page(2).box(GREEN).y, height: rendered.page(2).box(BLUE).height };
    };
    const forced = at("b { break-before: page }");
    Expect.near(forced.first, 0, "first child");
    Expect.near(forced.second, 10, "after a forced break");
    Expect.near(forced.height, 30, "last child");
    const unforced = at("a { height: 80px } b { height: 30px; break-inside: avoid }");
    Expect.near(unforced.second, 0, "after an unforced break");
    Expect.near(unforced.height, 30, "last child after an unforced break");
});

suite.test("margin-trim", "trims the block end margin in a multi-column container and keeps the inline margins", (runner) => {
    const page = fixture.render(runner, "c { width: 200px; column-count: 2; column-gap: 0; margin-trim: block inline } a { height: 20px; margin: 0 10px 30px; break-inside: avoid }", "<a/>");
    Expect.near(page.box(BLUE).height, 20, "block end");
    Expect.box(fixture.place(page, RED), { x: 10, width: 80 }, "inline margins");
});
