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

class Lanes {
    render(runner, css, heights, width = 300) {
        // Each item has its own color, which is how its box is found again.
        const colors = ["#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ff00ff", "#00ffff"];
        const names = ["a", "b", "c", "d", "e", "f"];
        const page = runner.render({
            xml: "<r><g>" + heights.map((height, i) => "<" + names[i] + "/>").join("") + "</g></r>",
            css: "g { display: grid-lanes; width: " + width + "px; grid-template-columns: repeat(3, 100px); " + css + " } "
                + heights.map((height, i) => names[i] + " { display: block; height: " + height + "px; background: " + colors[i] + " }").join(" ")
        }).page();
        return heights.map((height, i) => page.box(colors[i]));
    }

    check(boxes, places, message) {
        places.forEach((place, i) => Expect.box(boxes[i], { x: place[0], y: place[1] }, message + " item " + (i + 1)));
    }
}

const suite = new SpecSuite("css-grid-3");
const lanes = new Lanes();

suite.test("flow-tolerance", "treats nearly level columns as ties", (runner) => {
    const heights = [50, 45, 60, 20];
    // With no tolerance the fourth item goes to the shortest column; within the tolerance it takes the earliest one.
    lanes.check(lanes.render(runner, "flow-tolerance: 0", heights), [[0, 0], [100, 0], [200, 0], [100, 45]], "none");
    lanes.check(lanes.render(runner, "flow-tolerance: 10px", heights), [[0, 0], [100, 0], [200, 0], [0, 50]], "10px");
    lanes.check(lanes.render(runner, "flow-tolerance: infinite", heights), [[0, 0], [100, 0], [200, 0], [0, 50]], "infinite");
});

suite.test("flow-tolerance", "places spanning items as in the example of section 2.1", (runner) => {
    const boxes = lanes.render(runner, "grid-template-columns: repeat(5, auto); d { grid-column: span 3 }", [50, 50, 90, 50, 50, 50], 500);
    lanes.check(boxes, [[0, 0], [100, 0], [200, 0], [0, 90], [300, 0], [400, 0]], "example");
});

suite.test("item-direction", "stacks items along rows", (runner) => {
    const page = runner.render({
        xml: "<r><g><a/><b/><c/><d/></g></r>",
        css: "g { display: grid-lanes; item-direction: row; flow-tolerance: 0; width: 300px; grid-template-rows: repeat(3, 50px) } "
            + "a, b, c, d { display: block } a { width: 50px; background: red } b { width: 20px; background: lime } "
            + "c { width: 30px; background: blue } d { width: 10px; background: yellow }"
    }).page();
    lanes.check(["#ff0000", "#00ff00", "#0000ff", "#ffff00"].map((color) => page.box(color)), [[0, 0], [0, 50], [0, 100], [20, 50]], "rows");
});

suite.test("flow-tolerance", "leaves explicitly placed items in their tracks", (runner) => {
    lanes.check(lanes.render(runner, "flow-tolerance: 0; a { grid-column: 3 }", [50, 20, 30]), [[200, 0], [0, 0], [100, 0]], "definite column");
});

suite.test("item-direction", "chooses the axis the items are stacked along", (runner) => {
    lanes.check(lanes.render(runner, "item-direction: column", [50, 20, 30, 10]), [[0, 0], [100, 0], [200, 0], [100, 20]], "column");
    lanes.check(lanes.render(runner, "item-direction: column-reverse", [50, 20]), [[0, 0], [100, 30]], "reversed from the end edge");
});

suite.test("item-track", "reverses or keeps the order of the tracks", (runner) => {
    lanes.check(lanes.render(runner, "item-track: normal", [20, 20]), [[0, 0], [100, 0]], "normal");
    lanes.check(lanes.render(runner, "item-track: reverse", [20, 20]), [[200, 0], [100, 0]], "reverse");
});

suite.test("item-pack", "packs densely into earlier openings", (runner) => {
    const at = (pack) => runner.render({
        xml: "<r><g><a/><b/><c/></g></r>",
        css: "g { display: grid-lanes; width: 200px; grid-template-columns: repeat(2, 100px); item-pack: " + pack + " }"
            + " a { display: block; height: 40px; background: red } b { display: block; height: 20px; grid-column: span 2; background: blue }"
            + " c { display: block; height: 20px; background: lime }"
    }).page();
    Expect.box(at("normal").box("#00ff00"), { y: 60 }, "normal stays after the spanner");
    Expect.box(at("dense").box("#00ff00"), { x: 100, y: 0 }, "dense fills the opening");
});

suite.test("item-wrap", "leaves lanes unwrapped or wraps them", (runner) => {
    for (const value of ["auto", "nowrap"]) {
        lanes.check(lanes.render(runner, "item-wrap: " + value, [20, 20, 20, 20]), [[0, 0], [100, 0], [200, 0], [0, 20]], value);
    }
});

suite.test("item-cross", "keeps items in their track position", (runner) => {
    lanes.check(lanes.render(runner, "item-cross: auto", [20, 20]), [[0, 0], [100, 0]], "auto");
});

suite.test("flow-tolerance", "normal is one em", (runner) => {
    lanes.check(lanes.render(runner, "flow-tolerance: normal", [50, 45, 60, 20]), [[0, 0], [100, 0], [200, 0], [0, 50]], "normal");
    lanes.check(lanes.render(runner, "", [50, 45, 60, 20]), [[0, 0], [100, 0], [200, 0], [0, 50]], "initial value");
});

suite.test(["item-wrap", "item-cross"], "wraps flex containers and leaves grid containers their explicit tracks", (runner) => {
    const flex = (css) => runner.render({
        xml: "<r><g><a/><b/><c/></g></r>",
        css: "g { display: flex; width: 200px; " + css + " } a, b, c { display: block; flex: 0 1 100px; height: 20px } "
            + "a { background: red } b { background: blue } c { background: lime }"
    }).page();
    const grid = (css) => runner.render({
        xml: "<r><g><a/><b/><c/></g></r>",
        css: "g { display: grid; width: 200px; grid-template-columns: 100px 100px; grid-auto-columns: 40px; " + css
            + " } a, b, c { display: block; height: 20px } a { background: red } b { background: blue } c { background: lime }"
    }).page();
    for (const property of ["item-wrap", "item-cross"]) {
        Expect.box(flex(property + ": auto").box("#00ff00"), { y: 0 }, property + " auto is nowrap in flex");
        Expect.box(flex(property + ": nowrap").box("#00ff00"), { y: 0 }, property + " nowrap");
        Expect.box(flex(property + ": wrap").box("#00ff00"), { x: 0, y: 20 }, property + " wrap");
        Expect.box(flex(property + ": wrap normal").box("#00ff00"), { x: 0, y: 20 }, property + " wrap normal");
        Expect.box(flex(property + ": wrap-reverse").box("#00ff00"), { x: 0, y: 0 }, property + " wrap-reverse");
        Expect.box(flex(property + ": wrap reverse").box("#ff0000"), { x: 0, y: 20 }, property + " wrap reverse");
        Expect.box(flex(property + ": wrap; " + property + ": nowrap wrap").box("#00ff00"), { y: 20 }, property + " invalid");
        Expect.box(grid(property + ": auto").box("#00ff00"), { x: 0, y: 20 }, property + " auto wraps in grid");
        Expect.box(grid(property + ": nowrap").box("#00ff00"), { x: 200, y: 0 }, property + " nowrap adds columns");
    }
});

suite.test("item-pack", "balances flex lines and fills earlier lines when dense", (runner) => {
    const flex = (css, widths) => runner.render({
        xml: "<r><g><a/><b/><c/><d/></g></r>",
        css: "g { display: flex; flex-wrap: wrap; width: 300px; " + css + " } a, b, c, d { display: block; flex: none; height: 20px } "
            + "a { background: red; width: " + widths[0] + "px } b { background: blue; width: " + widths[1] + "px } "
            + "c { background: lime; width: " + widths[2] + "px } d { background: yellow; width: " + widths[3] + "px }"
    }).page();
    Expect.box(flex("item-pack: normal", [100, 100, 100, 100]).box("#00ff00"), { x: 200, y: 0 }, "normal");
    Expect.box(flex("item-pack: balance", [100, 100, 100, 100]).box("#00ff00"), { x: 0, y: 20 }, "balance");
    Expect.box(flex("item-pack: dense", [200, 200, 100, 100]).box("#00ff00"), { x: 200, y: 0 }, "dense");
    Expect.box(flex("item-pack: dense balance", [100, 100, 100, 100]).box("#00ff00"), { x: 0, y: 20 }, "dense balance");
});

suite.test("item-flow", "is the shorthand of direction, wrap, pack and tolerance", (runner) => {
    lanes.check(lanes.render(runner, "item-flow: column infinite", [50, 45, 60, 20]), [[0, 0], [100, 0], [200, 0], [0, 50]], "tolerance");
    lanes.check(lanes.render(runner, "item-flow: column-reverse", [50, 20]), [[0, 0], [100, 30]], "direction");
});

class Page {
    // Items are <a/>, <b/> and <d/>, colored red, lime and blue, in a container <g> that is painted gray.
    of(runner, css, xml = "<r><g><a/><b/><d/></g></r>") {
        return runner.render({
            xml, css: "g { display: grid-lanes; width: 300px; grid-template-columns: repeat(3, 100px); background: #888888 } "
                + "a, b, d { display: block; height: 20px } a { background: red } b { background: lime } d { background: blue } " + css
        }).page();
    }
}

const sheet = new Page();

suite.test("display", "orients the lanes from the track templates (§2.3)", (runner) => {
    const rows = sheet.of(runner, "g { grid-template-columns: none; grid-template-rows: repeat(2, 50px) } a { width: 50px } "
        + "b { width: 20px } d { width: 30px } a, b, d { height: auto }");
    Expect.box(rows.box("#ff0000"), { x: 0, y: 0 }, "first row");
    Expect.box(rows.box("#00ff00"), { x: 0, y: 50 }, "second row");
    Expect.box(rows.box("#0000ff"), { x: 20, y: 50 }, "least filled row");
});

suite.test("display", "inline-grid-lanes is placed in a line of text (§2.2)", (runner) => {
    const page = sheet.of(runner, "p { display: block; margin: 0 } g { display: inline-grid-lanes; width: auto; "
        + "grid-template-columns: repeat(2, 30px) }", "<r><p>ab<g><a/><b/></g></p></r>");
    Expect.box(page.box("#888888"), { x: 24, width: 60 }, "after the text, as wide as its tracks");
    Expect.box(page.box("#00ff00"), { x: 54, width: 30 }, "second lane");
});

suite.test(["flow-tolerance", "order"], "places items in order-modified order into the lowest span (§4.4)", (runner) => {
    const ordered = sheet.of(runner, "d { order: -1 }");
    Expect.box(ordered.box("#0000ff"), { x: 0, y: 0 }, "lowest order first");
    Expect.box(ordered.box("#ff0000"), { x: 100 }, "then document order");
    const spanning = sheet.of(runner, "g { flow-tolerance: 0 } a { height: 50px } b { height: 20px } d { height: 30px } "
        + "e { display: block; height: 10px; grid-column: span 2; background: #ff00ff } f { display: block; height: 10px; background: #00ffff }",
    "<r><g><a/><b/><d/><e/><f/></g></r>");
    Expect.box(spanning.box("#ff00ff"), { x: 100, y: 30, width: 200 }, "the pair of lanes with the smallest maximum");
    Expect.box(spanning.box("#00ffff"), { x: 100, y: 40 }, "the running position follows the spanner");
});

suite.test("flow-tolerance", "takes a percentage of the grid axis size (§4.2)", (runner) => {
    const heights = [50, 45, 60, 20];
    lanes.check(lanes.render(runner, "flow-tolerance: 5%", heights), [[0, 0], [100, 0], [200, 0], [0, 50]], "15px");
    lanes.check(lanes.render(runner, "flow-tolerance: 1%", heights), [[0, 0], [100, 0], [200, 0], [100, 45]], "3px");
});

suite.test(["row-gap", "column-gap", "margin-bottom"], "puts the gap between margin boxes that never collapse (§6.1)", (runner) => {
    const page = sheet.of(runner, "g { width: 310px; row-gap: 10px; column-gap: 5px; flow-tolerance: 0 } a { margin-bottom: 8px } "
        + "b { height: 30px } d { height: 40px } e { display: block; height: 10px; margin-top: 4px; background: #ff00ff }",
    "<r><g><a/><b/><d/><e/></g></r>");
    Expect.box(page.box("#00ff00"), { x: 105 }, "column gap");
    Expect.box(page.box("#ff00ff"), { x: 0, y: 42 }, "height, margin, gap and margin");
});

suite.test("margin-bottom", "floors the outer size of an item at zero (§4.4)", (runner) => {
    const page = sheet.of(runner, "g { flow-tolerance: 0 } a { margin-bottom: -50px } "
        + "e { display: block; height: 20px; background: #ff00ff }", "<r><g><a/><b/><d/><e/></g></r>");
    Expect.box(page.box("#ff00ff"), { x: 0, y: 0 }, "the first lane did not grow");
});

suite.test(["height", "display"], "resolves percentages against the lane and the content box (§4.4.1)", (runner) => {
    const page = sheet.of(runner, "g { height: 200px } a { height: 50%; width: 50% }");
    Expect.box(page.box("#ff0000"), { width: 50, height: 100 }, "containing block");
});

suite.test("grid-template-columns", "sizes every lane with the items that have no position (§3.4)", (runner) => {
    const page = sheet.of(runner, "g { width: 300px; grid-template-columns: auto auto; justify-content: start } "
        + "e { display: block; grid-column: 1 }", "<r><g><a>aa</a><b>b</b><d>d</d><e>dddddddd</e></g></r>");
    Expect.box(page.box("#00ff00"), { x: 96, width: 24 }, "an explicit item sizes only its lane");
});

suite.test("grid-template-columns", "copies an automatic spanner to every position, as in the example of section 3.4", (runner) => {
    const page = sheet.of(runner, "g { width: 700px; grid-template-columns: auto auto 100px auto auto; justify-content: start } "
        + "a { width: 220px; grid-column: span 2 } b { grid-column: 2 } d { grid-column: 5 }");
    Expect.box(page.box("#00ff00"), { x: 110, width: 120 }, "second lane");
    Expect.box(page.box("#0000ff"), { x: 450, width: 110 }, "fifth lane");
});

suite.test("grid-template-columns", "counts repetitions of intrinsic tracks and collapses the unused ones (§3.1.1, §3.3.1)", (runner) => {
    const filled = sheet.of(runner, "g { grid-template-columns: repeat(auto-fill, auto); justify-content: start } a, b, d { width: 90px } "
        + "e { display: block; width: 90px; height: 20px; background: #ff00ff }", "<r><g><a/><b/><d/><e/></g></r>");
    Expect.box(filled.box("#0000ff"), { x: 180, y: 0 }, "three repetitions of 90px");
    Expect.box(filled.box("#ff00ff"), { x: 0, y: 20 }, "fourth item starts the second round");
    const fitted = sheet.of(runner, "g { grid-template-columns: repeat(auto-fit, 90px); justify-content: end }", "<r><g><a/><b/></g></r>");
    Expect.box(fitted.box("#ff0000"), { x: 120 }, "third lane collapsed");
    Expect.box(fitted.box("#00ff00"), { x: 210 }, "at the end");
});

suite.test("align-content", "moves the stacking range as a whole (§6.3)", (runner) => {
    for (const [value, y] of [["normal", 0], ["start", 0], ["center", 30], ["end", 60], ["space-between", 0]]) {
        const page = sheet.of(runner, "g { height: 100px; align-content: " + value + " } b { height: 40px }");
        Expect.box(page.box("#ff0000"), { y }, value);
        Expect.box(page.box("#00ff00"), { y }, value + " for every lane");
    }
});

suite.test("align-self", "aligns an item that has a gap after it before a spanner (§6.4)", (runner) => {
    const page = sheet.of(runner, "a { align-self: end } b { height: 40px } d { height: 30px } "
        + "e { display: block; height: 10px; grid-column: span 3; background: #ff00ff }", "<r><g><a/><b/><d/><e/></g></r>");
    Expect.box(page.box("#ff00ff"), { y: 40 }, "below the tallest lane");
    Expect.box(page.box("#ff0000"), { y: 20 }, "moved to the end of its gap");
});

suite.test("display", "is as tall as its stacking range (§5)", (runner) => {
    const page = sheet.of(runner, "b { height: 40px } d { height: 30px }");
    Expect.box(page.box("#888888"), { height: 40 }, "tallest lane");
});

suite.test(["grid-row", "grid-column"], "gives absolute boxes the two stacking axis lines of the range (§8)", (runner) => {
    const page = sheet.of(runner, "g { position: relative; height: 200px; align-content: center } b { height: 40px } "
        + "e { display: block; position: absolute; grid-row: 1 / 2; grid-column: 2; left: 0; top: 0; width: 100%; height: 100%; "
        + "background: #ff00ff }", "<r><g><a/><b/><e/></g></r>");
    Expect.box(page.box("#ff00ff"), { x: 100, y: 80, width: 100, height: 40 }, "lines 1 and 2");
});

suite.test("direction", "places lanes from right to left (§4.4.2)", (runner) => {
    const page = sheet.of(runner, "g { direction: rtl }");
    Expect.box(page.box("#ff0000"), { x: 200 }, "first lane on the right");
    Expect.box(page.box("#00ff00"), { x: 100 }, "second");
});

suite.test("grid-template-columns", "gives the lanes of the parent to a subgrid (§3.2)", (runner) => {
    const page = sheet.of(runner, "g { grid-template-columns: 60px 80px } s { display: grid; grid-column: 1 / 3; "
        + "grid-template-columns: subgrid }", "<r><g><s><a/><b/></s></g></r>");
    Expect.box(page.box("#00ff00"), { x: 60, width: 80 }, "second track");
});

suite.test(["display", "vertical-align"], "takes its baseline from the highest of the first items (§6.5)", (runner) => {
    const page = sheet.of(runner, "p { display: block; margin: 0 } g { display: inline-grid-lanes; margin-left: 20px; "
        + "grid-template-columns: 30px 30px } a, b { height: auto } a { padding-top: 10px }", "<r><p>x<g><a>y</a><b>z</b></g></p></r>");
    Expect.near(page.find("z").y, page.find("x").y, "first baseline set");
});

suite.test("break-before", "closes the lane at a forced break and keeps filling the others (§7.1)", (runner) => {
    const result = runner.render({
        xml: "<r><g><a/><b/><d/></g></r>", css: "g { display: grid-lanes; width: 200px; grid-template-columns: 100px 100px } "
            + "a, b, d { display: block; height: 20px } a { background: red } b { break-before: page; background: blue } d { background: lime }"
    });
    Expect.box(result.page(1).box("#00ff00"), { x: 0, y: 20 }, "the open lane");
    Expect.box(result.page(2).box("#0000ff"), { y: 0 }, "pushed to the next fragment");
});

suite.test(["item-direction", "item-track"], "sets the placement axis of grid containers (Appendix A)", (runner) => {
    const grid = "g { display: grid; grid-template-columns: repeat(3, 100px); grid-template-rows: 20px 20px; ";
    for (const property of ["item-direction", "item-track"]) {
        const column = sheet.of(runner, grid + property + ": column }");
        Expect.box(column.box("#00ff00"), { x: 0, y: 20 }, property + " column");
        const reversed = sheet.of(runner, grid + property + ": row-reverse }");
        Expect.box(reversed.box("#ff0000"), { x: 200, y: 0 }, property + " row-reverse");
        const automatic = sheet.of(runner, grid + property + ": auto }");
        Expect.box(automatic.box("#00ff00"), { x: 100, y: 0 }, property + " auto is row");
    }
});
