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
import { GapProbe } from "../support/GapProbe.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const BLUE = "#0000ff";
const GREEN = "#008000";
const YELLOW = "#ffff00";
const COLORS = [RED, BLUE, GREEN, YELLOW];
const FOUR = "<a/><b/><c/><d/>";
const PAINT = "a { background: " + RED + " } b { background: " + BLUE + " } c { background: " + GREEN + " } d { background: " + YELLOW + " } ";
const ITEMS = COLORS.map((color, i) => "i" + i + " { background: " + color + " }").join(" ") + " ";

class Gutters {
    constructor() {
        this.probe = new GapProbe();
    }

    places(page, expected, message) {
        // Places are given from the content edges of the container, which starts at 10,10.
        expected.forEach(([x, y], i) => Expect.box(page.box(COLORS[i]), { x: x + 10, y: y + 10 }, message + " item " + (i + 1)));
    }

    grid(runner, css, extra = "") {
        return this.probe.grid(runner, 2, 2, css, FOUR, PAINT + extra);
    }

    flex(runner, widths, css, extra = "") {
        return this.probe.flex(runner, widths, css, ITEMS + extra);
    }

    columns(runner, css, extra = "") {
        return this.probe.render(runner, "a, b, c, d { height: 20px } " + PAINT + "g { display: block; width: 180px; column-count: 2; "
            + "column-height: 20px; column-wrap: wrap; " + css + " } " + extra, FOUR);
    }
}

const suite = new SpecSuite("css-gaps-1-gutters");
const gutters = new Gutters();

suite.test(["column-gap", "row-gap"], "separate flex items in a line and the lines, and not the edges (§2)", (runner) => {
    const page = gutters.flex(runner, [80, 80, 80], "width: 200px; column-gap: 30px; row-gap: 10px");
    gutters.places(page, [[0, 0], [110, 0], [0, 70]], "row");
});

suite.test(["column-gap", "row-gap"], "keep their axes in a column flex container (§2, §2.1)", (runner) => {
    const page = gutters.flex(runner, [80, 80, 80], "flex-direction: column; width: 190px; height: 140px; column-gap: 30px; row-gap: 10px;"
        + " align-content: flex-start");
    gutters.places(page, [[0, 0], [0, 70], [110, 0]], "column");
});

suite.test("column-gap", "takes room like a fixed margin between flex items (§2)", (runner) => {
    gutters.places(gutters.flex(runner, [80, 80, 80], "width: 250px; gap: 0"), [[0, 0], [80, 0], [160, 0]], "three items fit");
    gutters.places(gutters.flex(runner, [80, 80, 80], "width: 250px; gap: 20px"), [[0, 0], [100, 0], [0, 80]], "the gaps make them wrap");
    const shared = gutters.flex(runner, [80, 80], "width: 200px; gap: 20px", "i0, i1 { flex: 1 }");
    Expect.box(shared.box(RED), { width: 90 }, "first flexible item");
    Expect.box(shared.box(BLUE), { x: 120, width: 90 }, "second flexible item");
});

suite.test(["column-gap", "row-gap"], "separate the columns and the rows of a multi-column box (§2)", (runner) => {
    gutters.places(gutters.columns(runner, "column-gap: 20px; row-gap: 10px"), [[0, 0], [100, 0], [0, 30], [100, 30]], "lengths");
    gutters.places(gutters.columns(runner, "gap: 30px 40px"), [[0, 0], [110, 0], [0, 50], [110, 50]], "shorthand");
});

suite.test(["row-gap", "column-gap"], "are 1em by default in a multi-column box, in both directions (§2.1)", (runner) => {
    gutters.places(gutters.columns(runner, ""), [[0, 0], [100, 0], [0, 40], [100, 40]], "initial value");
    gutters.places(gutters.columns(runner, "gap: 5px; gap: normal"), [[0, 0], [100, 0], [0, 40], [100, 40]], "normal");
    gutters.places(gutters.columns(runner, "font-size: 10px"), [[0, 0], [95, 0], [0, 30], [95, 30]], "font size of 10px");
});

suite.test(["row-gap", "column-gap"], "normal is zero in a flex container (§2.1)", (runner) => {
    for (const value of ["normal", "initial"]) {
        gutters.places(gutters.flex(runner, [80, 80, 80], "width: 200px; gap: " + value), [[0, 0], [80, 0], [0, 60]], value);
    }
});

suite.test("gap", "is a minimum that alignment can add to (§2)", (runner) => {
    gutters.places(gutters.flex(runner, [80, 80], "width: 300px; justify-content: space-between"), [[0, 0], [220, 0]], "flex items");
    gutters.places(gutters.flex(runner, [80, 80], "width: 170px; flex-wrap: nowrap; justify-content: space-between"), [[0, 0], [100, 0]],
        "flex items without free space");
    gutters.places(gutters.flex(runner, [80, 80], "width: 100px; height: 200px; align-content: space-between"), [[0, 0], [0, 140]], "flex lines");
    gutters.places(gutters.grid(runner, "width: 300px; height: 260px; place-content: space-between"), [[0, 0], [220, 0], [0, 180], [220, 180]], "grid tracks");
    gutters.places(gutters.grid(runner, "width: 100px; height: 100px; place-content: space-between"), [[0, 0], [100, 0], [0, 100], [100, 100]],
        "grid tracks without free space");
});

suite.test(["row-gap", "gap"], "disappear where a page break falls (§2)", (runner) => {
    // Two lines of 290px and their gap fill the page of 600px, so the third one starts the next page.
    const boxes = "a, b, c { display: block; width: 80px; height: 290px } " + PAINT;
    for (const [css, name] of [["display: flex; flex-wrap: wrap", "flex lines"], ["display: flex; flex-direction: column", "flex items in a column"],
        ["display: grid", "grid rows"], ["column-count: 1; column-height: 290px; column-wrap: wrap", "rows of columns"]]) {
        const rendered = runner.render({
            xml: "<r><g><a/><b/><c/></g></r>", css: "g { display: block; width: 80px; row-gap: 20px; " + css + " } " + boxes
        });
        Expect.box(rendered.page(1).box(BLUE), { y: 310 }, name + ", gap inside the page");
        Expect.box(rendered.page(2).box(GREEN), { y: 0 }, name + ", no gap at the break");
    }
});

suite.test("gap", "has no effect on tables and block containers (§2, §2.1)", (runner) => {
    const table = gutters.probe.render(runner, PAINT + "g { display: table; border-spacing: 5px; gap: 40px } w { display: table-row }"
        + " a, b { display: table-cell; width: 50px; height: 20px; padding: 0 }", "<w><a/><b/></w>");
    Expect.near(table.box(BLUE).x - table.box(RED).x, 55, "cells are separated by border-spacing");
    const block = gutters.probe.render(runner, PAINT + "g { display: block; gap: 40px } a, b { height: 20px }", "<a/><b/>");
    gutters.places(block, [[0, 0], [0, 20]], "block container");
});

suite.test(["column-gap", "row-gap"], "follow the inline and block axes of a vertical container (§2.1)", (runner) => {
    const vertical = "writing-mode: vertical-rl; width: 170px; height: 190px; column-gap: 30px; row-gap: 10px; ";
    gutters.places(gutters.grid(runner, vertical), [[90, 0], [90, 110], [0, 0], [0, 110]], "grid");
    const flex = gutters.probe.render(runner, PAINT + "a, b, c, d { flex: none; width: 80px; height: 80px } g { display: flex; flex-wrap: wrap; "
        + vertical + " }", FOUR);
    gutters.places(flex, [[90, 0], [90, 110], [0, 0], [0, 110]], "flex");
    const columns = gutters.probe.render(runner, PAINT + "a, b { width: 20px } g { display: block; column-count: 2; " + vertical + " }", "<a/><b/>");
    Expect.box(columns.box(RED), { x: 160, y: 10, height: 80 }, "first column above");
    Expect.box(columns.box(BLUE), { x: 160, y: 120, height: 80 }, "second column below");
});

suite.test(["column-gap", "row-gap"], "take every line width keyword (§2.1)", (runner) => {
    const at = (value) => gutters.grid(runner, "gap: " + value).box(YELLOW);
    for (const [value, size] of [["thin", 1], ["medium", 3], ["thick", 5]]) {
        Expect.box(at(value), { x: 90 + size, y: 90 + size }, value);
    }
    const hairline = at("hairline").x - 90;
    assert.ok(hairline > 0 && hairline <= 1, "hairline is thinner than thin or the same: " + hairline);
});

suite.test(["row-gap", "column-gap", "gap"], "accept the values of their grammars and no others (§2.1, §2.2, §2.4)", (runner) => {
    const valid = ["row-gap: normal", "row-gap: 0", "row-gap: 10%", "row-gap: calc(10% + 5px)", "row-gap: hairline", "column-gap: thin",
        "column-gap: 2em", "gap: normal", "gap: 10px normal", "gap: thick 5%", "grid-row-gap: 5px", "grid-column-gap: 10%", "grid-gap: 1px 2px"];
    const invalid = ["row-gap: -1px", "row-gap: -5%", "row-gap: auto", "row-gap: 1px 2px", "column-gap: -1px", "column-gap: none", "column-gap: 5",
        "gap: 1px 2px 3px", "gap: -1px 2px", "gap: 2px -1px", "gap: 1px / 2px", "gap: 1px, 2px", "grid-gap: auto", "grid-row-gap: -1px"];
    const found = gutters.probe.supports(runner, [...valid, ...invalid]);
    valid.forEach((value, i) => assert.equal(found[i], true, value + " is valid"));
    invalid.forEach((value, i) => assert.equal(found[valid.length + i], false, value + " is invalid"));
});

suite.test("gap", "sets the row gap first and the column gap second, the row value going to both (§2.2)", (runner) => {
    gutters.places(gutters.flex(runner, [80, 80, 80], "width: 200px; gap: 10px 30px"), [[0, 0], [110, 0], [0, 70]], "two values");
    gutters.places(gutters.flex(runner, [80, 80, 80], "width: 200px; gap: 10px"), [[0, 0], [90, 0], [0, 70]], "one value");
    gutters.places(gutters.columns(runner, "gap: 5px normal"), [[0, 0], [100, 0], [0, 25], [100, 25]], "normal for the columns");
    gutters.places(gutters.grid(runner, "column-gap: 50px; gap: 10px"), [[0, 0], [90, 0], [0, 90], [90, 90]], "replaces an earlier longhand");
    gutters.places(gutters.grid(runner, "gap: 10px; column-gap: 50px"), [[0, 0], [130, 0], [0, 90], [130, 90]], "a later longhand stays");
});

suite.test("gap", "is one part of the visible space between boxes, with margins (§2.2)", (runner) => {
    const page = gutters.grid(runner, "", "a, b, c, d { margin: 5px }");
    Expect.box(page.box(RED), { x: 15, width: 70 }, "first item");
    Expect.box(page.box(BLUE), { x: 115 }, "margins of 5px at both sides of the gap of 20px");
    const flex = gutters.flex(runner, [80, 80], "", "i0 { margin-right: 15px }");
    Expect.box(flex.box(BLUE), { x: 125 }, "flex margin and gap");
});

suite.test(["column-gap", "row-gap"], "take percentages of the content box (§2.3)", (runner) => {
    const box = "box-sizing: border-box; width: 300px; height: 300px; padding: 0 50px 100px 50px; gap: 10%; ";
    Expect.box(gutters.grid(runner, box).box(YELLOW), { x: 160, y: 110 }, "grid, 20px in both axes");
    Expect.box(gutters.flex(runner, [80, 80, 80], box + "align-content: flex-start").box(BLUE), { x: 160 }, "flex items");
    Expect.box(gutters.flex(runner, [80, 80, 80], box + "align-content: flex-start").box(GREEN), { y: 90 }, "flex lines");
    Expect.box(gutters.columns(runner, "box-sizing: border-box; width: 300px; padding: 0 50px; column-gap: 10%").box(BLUE), { x: 170 }, "columns");
    Expect.box(gutters.grid(runner, "width: 200px; height: 200px; gap: calc(10% + 5px)").box(YELLOW), { x: 115, y: 115 }, "calculated");
});

suite.test(["row-gap", "column-gap"], "take a percentage that depends on a grid as zero for its size and then of that size (§2.3)", (runner) => {
    const rows = gutters.probe.grid(runner, 1, 3, "row-gap: 10%; background: " + YELLOW, "<a/><b/><c/>", PAINT);
    Expect.near(rows.box(YELLOW).height, 240, "three rows without gaps");
    gutters.places(rows, [[0, 0], [0, 104], [0, 208]], "gaps of 10% of 240px");
    const columns = gutters.probe.grid(runner, 3, 1, "width: max-content; column-gap: 10%; background: " + YELLOW, "<a/><b/><c/>", PAINT);
    Expect.near(columns.box(YELLOW).width, 240, "three columns without gaps");
    gutters.places(columns, [[0, 0], [104, 0], [208, 0]], "columns");
});

suite.test(["row-gap", "column-gap"], "take a percentage that depends on a flex container as zero (§2.3)", (runner) => {
    gutters.places(gutters.flex(runner, [80, 80, 80], "width: 200px; gap: 10%"), [[0, 0], [100, 0], [0, 60]], "automatic height");
    gutters.places(gutters.flex(runner, [80, 80], "flex-direction: column; row-gap: 10%"), [[0, 0], [0, 60]], "column of automatic height");
    gutters.places(gutters.flex(runner, [80, 80], "width: max-content; column-gap: 10%"), [[0, 0], [80, 0]], "width from the content");
});

suite.test(["grid-row-gap", "grid-column-gap", "grid-gap"], "are other names of the same properties (§2.4)", (runner) => {
    gutters.places(gutters.flex(runner, [80, 80, 80], "width: 200px; grid-gap: 10px 30px"), [[0, 0], [110, 0], [0, 70]], "flex container");
    gutters.places(gutters.columns(runner, "grid-column-gap: 40px; grid-row-gap: 5px"), [[0, 0], [110, 0], [0, 25], [110, 25]], "multi-column box");
    gutters.places(gutters.grid(runner, "grid-gap: 50px; gap: 10px"), [[0, 0], [90, 0], [0, 90], [90, 90]], "a later gap wins");
    gutters.places(gutters.grid(runner, "gap: 50px; grid-gap: 10px"), [[0, 0], [90, 0], [0, 90], [90, 90]], "a later grid-gap wins");
    gutters.places(gutters.grid(runner, "grid-column-gap: 10px !important; column-gap: 50px"), [[0, 0], [90, 0], [0, 100], [90, 100]], "one cascade");
});

suite.test(["row-gap", "column-gap", "gap"], "are not inherited and take the CSS-wide keywords (§1.1, §2.1)", (runner) => {
    const nested = (css) => gutters.probe.render(runner, PAINT + "g { display: block; gap: 30px } h { display: grid; grid-template: 80px 80px / 80px 80px; "
        + css + " }", "<h>" + FOUR + "</h>");
    const joined = [[0, 0], [80, 0], [0, 80], [80, 80]];
    gutters.places(nested(""), joined, "not inherited");
    gutters.places(nested("gap: inherit"), [[0, 0], [110, 0], [0, 110], [110, 110]], "inherit");
    gutters.places(nested("column-gap: inherit"), [[0, 0], [110, 0], [0, 80], [110, 80]], "inherit of one longhand");
    for (const keyword of ["initial", "unset", "revert", "revert-layer"]) {
        gutters.places(nested("gap: 10px; } h { gap: " + keyword), joined, keyword);
    }
});
