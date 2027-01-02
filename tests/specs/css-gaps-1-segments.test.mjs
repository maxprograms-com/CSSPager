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
const SILVER = "#c0c0c0";
const COLUMN = "column-rule: 4px solid red; ";
const ROW = "row-rule: 4px solid blue; ";
const INTERSECTION = "rule-break: intersection; ";
const BETWEEN = INTERSECTION + "rule-visibility-items: between; ";

// The grid with spanning items that the figures of sections 3.1.1 and 3.2 use, in tracks of 80px.
const SPANS = "<a/><b/><c/><d/><e/><f/><h/><i/>";
const AREAS = "a { grid-area: 1 / 1 / 2 / 3 } b { grid-area: 1 / 3 / 3 / 4 } c { grid-area: 2 / 1 / 4 / 2 } d { grid-area: 3 / 2 / 4 / 4 } "
    + "e { grid-area: 2 / 2 / 3 / 3 } f { grid-area: 1 / 4 / 4 / 5 } h { grid-area: 4 / 1 / 5 / 4 } i { grid-area: 4 / 4 / 5 / 5 } ";

// The items of the "donut" of section 3.3 leave the second row of the two middle columns empty.
const DONUT = "<a/><b/><c/><d/><e/><f/><h/>";
const DONUT_AREAS = "a { grid-area: 1 / 1 / 4 / 2 } b { grid-area: 1 / 2 } c { grid-area: 1 / 3 } d { grid-area: 1 / 4 / 4 / 5 } "
    + "e { grid-area: 3 / 2 } f { grid-area: 3 / 3 } h { grid-area: 4 / 2 } ";

class Segments {
    constructor() {
        this.probe = new GapProbe();
    }

    down(page, color, wanted, message) {
        for (const [x, runs] of wanted) {
            this.probe.expect(this.probe.down(page, x, color), runs, message + ", down at " + x);
        }
    }

    across(page, color, wanted, message) {
        for (const [y, runs] of wanted) {
            this.probe.expect(this.probe.across(page, y, color), runs, message + ", across at " + y);
        }
    }

    spans(runner, css, extra = "") {
        return this.probe.grid(runner, 4, 4, css, SPANS, AREAS + extra);
    }

    donut(runner, css) {
        return this.probe.grid(runner, 4, 4, css, DONUT, DONUT_AREAS);
    }

    lines(runner, css) {
        // Three lines of a flex box of 380px, with no gap of one line over a gap of the next but for the last two.
        return this.probe.flex(runner, [40, 80, 150, 130, 80, 80, 230, 90], "width: 380px; " + css);
    }

    columns(runner, css) {
        // Two rows of three columns, an element across all of them, and one more row.
        return this.probe.render(runner, "a, s { height: 20px } s { column-span: all } g { display: block; width: 280px; column-count: 3;"
            + " column-height: 40px; column-wrap: wrap; gap: 20px; " + css + " }", "<a/>".repeat(9) + "<s/>" + "<a/>".repeat(3));
    }
}

const suite = new SpecSuite("css-gaps-1-segments");
const segments = new Segments();
const probe = segments.probe;

suite.test(["column-rule-break", "row-rule-break"], "normal stops at spanning items and crosses full junctions, as in the grid figure (§3.1.2, §3.2)", (runner) => {
    for (const css of ["", "rule-break: normal; "]) {
        segments.down(segments.spans(runner, css + COLUMN), RED, [[90, [[100, 280]]], [190, [[0, 180]]], [290, [[0, 380]]]], "column rules");
        segments.across(segments.spans(runner, css + ROW), BLUE, [[90, [[0, 180]]], [190, [[100, 280]]], [290, [[0, 380]]]], "row rules");
    }
});

suite.test(["column-rule-break", "row-rule-break"], "none goes from end to end, behind the items, as in the grid figure (§3.2)", (runner) => {
    const clear = segments.spans(runner, "rule-break: none; " + COLUMN);
    segments.down(clear, RED, [[90, [[0, 380]]], [190, [[0, 380]]], [290, [[0, 380]]]], "under transparent items");
    const painted = "a, b, c, d, e, f, h, i { background: " + SILVER + " }";
    segments.down(segments.spans(runner, "rule-break: none; " + COLUMN, painted), RED,
        [[90, [[80, 300]]], [190, [[0, 200], [280, 300]]], [290, [[0, 380]]]], "column rules under opaque items");
    segments.across(segments.spans(runner, "rule-break: none; " + ROW, painted), BLUE,
        [[90, [[0, 200], [280, 300]]], [190, [[80, 300]]], [290, [[0, 380]]]], "row rules under opaque items");
});

suite.test(["column-rule-break", "row-rule-break"], "intersection breaks at every junction that spanning items do not flank, as in the grid figure (§3.2)", (runner) => {
    segments.down(segments.spans(runner, INTERSECTION + COLUMN), RED,
        [[90, [[100, 180], [200, 280]]], [190, [[0, 80], [100, 180]]], [290, [[0, 180], [200, 280], [300, 380]]]], "column rules");
    segments.across(segments.spans(runner, INTERSECTION + ROW), BLUE,
        [[90, [[0, 80], [100, 180]]], [190, [[100, 180], [200, 280]]], [290, [[0, 80], [100, 280], [300, 380]]]], "row rules");
});

suite.test(["column-rule-break", "row-rule-break"], "normal and none run along each flex line and across the box, as in the flex figure (§3.2)", (runner) => {
    for (const value of ["normal", "none"]) {
        const css = "rule-break: " + value + "; ";
        segments.down(segments.lines(runner, css + COLUMN), RED,
            [[50, [[0, 60]]], [150, [[0, 60]]], [140, [[80, 140]]], [240, [[80, 140], [160, 220]]]], value + " between items");
        segments.across(segments.lines(runner, css + ROW), BLUE, [[70, [[0, 380]]], [150, [[0, 380]]]], value + " between lines");
    }
});

suite.test(["column-rule-break", "row-rule-break"], "intersection breaks flex row rules at the gaps of both lines, as in the flex figure (§3.1.1, §3.2)", (runner) => {
    // Overlapping gaps of the two lines, 140 to 160 and 130 to 150, make one junction.
    segments.across(segments.lines(runner, INTERSECTION + ROW), BLUE,
        [[70, [[0, 40], [60, 130], [160, 230], [250, 380]]], [150, [[0, 130], [150, 230], [250, 380]]]], "row rules");
    segments.down(segments.lines(runner, INTERSECTION + COLUMN), RED, [[50, [[0, 60]]], [240, [[80, 140], [160, 220]]]], "column rules");
});

suite.test(["column-rule-break", "row-rule-break"], "normal breaks column rules and not row rules in a multi-column box, as in the figure (§2, §3.2)", (runner) => {
    const rules = [[0, 40], [60, 80], [100, 120]];
    segments.down(segments.columns(runner, COLUMN), RED, [[90, rules], [190, rules]], "column rules");
    const rows = segments.columns(runner, ROW);
    segments.across(rows, BLUE, [[50, [[0, 280]]]], "row rule");
    segments.down(rows, BLUE, [[40, [[48, 52]]]], "no row rule beside the spanning element");
});

suite.test(["column-rule-break", "row-rule-break"], "intersection breaks both directions in a multi-column box, and none keeps each gap whole (§3.1.1, §3.2)", (runner) => {
    const rules = [[0, 40], [60, 80], [100, 120]];
    segments.down(segments.columns(runner, INTERSECTION + COLUMN), RED, [[90, rules]], "column rules");
    segments.across(segments.columns(runner, INTERSECTION + ROW), BLUE, [[50, [[0, 80], [100, 180], [200, 280]]]], "row rule");
    // The column gaps of a multi-column box do not overlap its row gaps, so each one ends with its row.
    segments.down(segments.columns(runner, "rule-break: none; " + COLUMN), RED, [[90, rules]], "column rules with none");
    segments.across(segments.columns(runner, "rule-break: none; " + ROW), BLUE, [[50, [[0, 280]]]], "row rule with none");
});

suite.test(["row-rule-break", "row-rule-inset"], "joins gaps that overlap in part into one junction, as in the two flex figures (§3.1.1, §3.3)", (runner) => {
    const first = (css) => probe.flex(runner, [120, 160, 110, 170], "width: 300px; " + INTERSECTION + ROW + css);
    segments.across(first(""), BLUE, [[70, [[0, 110], [140, 300]]]], "first figure");
    segments.across(first("row-rule-inset: 50%"), BLUE, [[70, [[0, 95], [155, 300]]]], "half of the 30px of the junction");
    const second = (css) => probe.flex(runner, [60, 80, 55, 150, 26, 35], "width: 300px; column-gap: 44px; " + INTERSECTION + ROW + css);
    segments.across(second(""), BLUE, [[70, [[0, 60], [104, 150], [264, 300]]]], "second figure");
    segments.across(second("row-rule-inset: -50%"), BLUE, [[70, [[0, 300]]]], "the rules meet in the middle of each junction");
});

suite.test("column-rule-break", "draws nothing where an item reaches into the gap, and ignores boxes out of flow (§3.1.2)", (runner) => {
    const wide = probe.grid(runner, 2, 2, COLUMN, "<b/><a/><a/><a/>", "b { width: 100px }");
    segments.down(wide, RED, [[90, [[100, 180]]]], "an item over the whole gap");
    const placed = probe.grid(runner, 2, 2, "position: relative; " + COLUMN, "<b/><a/><a/><a/><a/>",
        "b { position: absolute; left: 0; top: 0; width: 180px; height: 80px }");
    segments.down(placed, RED, [[90, [[0, 180]]]], "an absolute box");
});

suite.test(["column-rule", "row-rule"], "end at the edges of the grid, inside the padding (§3.1.1)", (runner) => {
    const padded = probe.grid(runner, 3, 3, "padding: 10px; " + COLUMN);
    segments.down(padded, RED, [[100, [[10, 290]]]], "content edges");
    segments.down(probe.grid(runner, 3, 3, "height: 400px; align-content: start; " + COLUMN), RED, [[90, [[0, 280]]]], "a grid shorter than its container");
    segments.across(probe.grid(runner, 3, 3, "width: 380px; " + ROW), BLUE, [[90, [[0, 280]]]], "a grid narrower than its container");
});

suite.test(["column-rule-width", "row-rule-width"], "may reach beyond the container and take no space (§3)", (runner) => {
    const page = probe.flex(runner, [10, 10], "margin-left: 60px; width: 40px; column-rule: 60px solid red", "i1 { background: blue }");
    segments.across(page, RED, [[30, [[50, 90], [100, 110]]]], "a rule of 60px in a gap of 20px");
    segments.across(page, BLUE, [[30, [[90, 100]]]], "second item in its place, above the rule");
});

suite.test("column-rule", "is painted above the background and border of the container and below its items (§3)", (runner) => {
    const border = probe.grid(runner, 2, 1, "border: 10px solid black; background: yellow; column-rule-inset: -10px; " + COLUMN);
    segments.down(border, RED, [[100, [[0, 100]]]], "over both borders");
    const under = probe.grid(runner, 2, 1, "position: relative; z-index: 0; background: yellow; column-rule: 40px solid red", 2,
        "a { position: relative; z-index: -1; background: " + GREEN + " }");
    Expect.color(probe.at(under, 90, 40), RED, "in the gap");
    Expect.color(probe.at(under, 75, 40), GREEN, "under an item with a negative level");
    const columns = probe.render(runner, "g { display: block; width: 180px; column-count: 2; " + COLUMN
        + " } a { width: 100px; height: 20px; background: " + GREEN + " }", "<a/><a/>");
    Expect.color(probe.at(columns, 90, 10), GREEN, "under what overflows a column");
});

suite.test(["column-rule", "row-rule"], "keep the axes of rows and columns in a column flex container (§3)", (runner) => {
    const page = probe.flex(runner, [80, 80, 80, 80], "flex-direction: column; width: 180px; height: 140px; align-content: flex-start; " + COLUMN + ROW);
    segments.down(page, RED, [[90, [[0, 140]]]], "between the lines");
    segments.across(page, BLUE, [[70, [[0, 80], [100, 180]]]], "between the items");
});

suite.test(["column-rule", "row-rule"], "follow a vertical writing mode in flex and multi-column boxes (§3)", (runner) => {
    const flex = probe.render(runner, "a { flex: none; width: 80px; height: 80px } g { display: flex; flex-wrap: wrap; writing-mode: vertical-rl;"
        + " width: 180px; height: 180px; gap: 20px; " + COLUMN + ROW + " }", "<a/><a/><a/><a/>");
    segments.across(flex, RED, [[90, [[0, 80], [100, 180]]]], "between flex items");
    segments.down(flex, BLUE, [[90, [[0, 180]]]], "between flex lines");
    const columns = probe.render(runner, "a { width: 40px } g { display: block; column-count: 2; writing-mode: vertical-rl; width: 40px; height: 180px;"
        + " column-gap: 20px; " + COLUMN + " }", "<a/><a/>");
    segments.across(columns, RED, [[90, [[0, 40]]]], "between columns");
});

suite.test(["column-rule", "row-rule"], "stay in the middle of the gap whatever the size of the items (§3.1.1)", (runner) => {
    segments.down(probe.grid(runner, 2, 1, COLUMN, 2, "a { width: 40px; height: 20px }"), RED, [[90, [[0, 80]]]], "small grid items");
    const flex = probe.flex(runner, [80, 80], COLUMN, "i0 { height: 20px; margin-right: 10px }");
    segments.down(flex, RED, [[100, [[0, 60]]], [90, []]], "flex line of 60px and a margin before the gap");
    const spread = probe.flex(runner, [80, 80], "width: 100px; height: 200px; align-content: space-between; " + ROW);
    segments.across(spread, BLUE, [[100, [[0, 100]]]], "lines moved apart");
});

suite.test("column-rule", "is drawn in a gap without width (§3)", (runner) => {
    segments.down(probe.grid(runner, 2, 2, "gap: 0; " + COLUMN), RED, [[79, [[0, 160]]], [81, [[0, 160]]]], "grid");
    segments.down(probe.flex(runner, [80, 80], "gap: 0; " + COLUMN), RED, [[79, [[0, 60]]], [81, [[0, 60]]]], "flex");
    const columns = probe.render(runner, "a { height: 20px } g { display: block; width: 160px; column-count: 2; column-gap: 0; " + COLUMN + " }", "<a/><a/>");
    segments.down(columns, RED, [[79, [[0, 20]]], [81, [[0, 20]]]], "columns");
});

suite.test("column-rule", "of a subgrid is drawn in its own gaps, and the subgrid interrupts those of its parent (§3.1.2)", (runner) => {
    const page = probe.grid(runner, 3, 2, COLUMN, "<b><a/><a/></b><a/><a/><a/><a/>",
        "b { display: grid; grid-column: 1 / 3; grid-template-columns: subgrid; column-rule: 4px solid blue }");
    segments.down(page, RED, [[90, [[100, 180]]], [190, [[0, 180]]]], "parent");
    segments.down(page, BLUE, [[90, [[0, 80]]], [190, []]], "subgrid");
});

suite.test(["column-rule", "row-rule"], "apply to grid lanes (§4.1, §4.2, §4.3)", (runner) => {
    const lanes = (css) => probe.render(runner, "a { height: 60px } g { display: grid-lanes; width: 280px; grid-template-columns: repeat(3, 80px);"
        + " gap: 20px; " + css + " }", "<a/>".repeat(6));
    segments.down(lanes("column-rule-break: none; " + COLUMN), RED, [[90, [[0, 140]]], [190, [[0, 140]]]], "between lanes");
    const rows = lanes(ROW);
    for (const x of [40, 140, 240]) {
        segments.down(rows, BLUE, [[x, [[68, 72]]]], "between the items of a lane");
    }
});

suite.test(["rule-inset-cap", "rule-inset-junction"], "tell the ends at the container from the ends where rules meet, as in the full grid figure (§3.3)", (runner) => {
    const page = (css) => probe.grid(runner, 3, 3, BETWEEN + COLUMN + ROW + css);
    const junctions = [[0, 70], [110, 170], [210, 280]];
    const inner = page("rule-inset-junction: 10px");
    segments.down(inner, RED, [[90, junctions], [190, junctions]], "junctions");
    segments.across(inner, BLUE, [[90, junctions], [190, junctions]], "junctions");
    const caps = [[10, 80], [100, 180], [200, 270]];
    const outer = page("rule-inset-cap: 10px");
    segments.down(outer, RED, [[90, caps]], "caps");
    segments.across(outer, BLUE, [[90, caps]], "caps");
});

suite.test(["rule-inset-cap", "rule-inset-junction"], "follow the rules that are drawn beside empty cells, as in the figure (§3.3)", (runner) => {
    const inner = probe.grid(runner, 3, 3, BETWEEN + COLUMN + ROW + "rule-inset-junction: 10px", 5);
    segments.down(inner, RED, [[90, [[0, 70], [110, 180]]], [190, [[0, 70]]]], "junctions");
    segments.across(inner, BLUE, [[90, [[0, 70], [110, 170]]], [190, []]], "junctions");
    const outer = probe.grid(runner, 3, 3, BETWEEN + COLUMN + ROW + "rule-inset-cap: 10px", 5);
    segments.down(outer, RED, [[90, [[10, 80], [100, 170]]], [190, [[10, 80]]]], "caps");
    segments.across(outer, BLUE, [[90, [[10, 80], [100, 180]]]], "caps");
});

suite.test(["rule-inset-cap", "rule-inset-junction"], "make caps of the ends at an empty middle, as in the donut figure (§3.3)", (runner) => {
    const inner = segments.donut(runner, BETWEEN + COLUMN + ROW + "rule-inset: 0px / 10px");
    segments.down(inner, RED, [[90, [[0, 80], [200, 270]]], [190, [[0, 80], [200, 270]]], [290, [[0, 80], [200, 280]]]], "junctions");
    segments.across(inner, BLUE, [[90, []], [190, []], [290, [[110, 170]]]], "junctions");
    const outer = segments.donut(runner, BETWEEN + COLUMN + ROW + "rule-inset: 10px / 0px");
    segments.down(outer, RED, [[90, [[10, 70], [210, 280]]], [190, [[10, 70], [210, 280]]], [290, [[10, 70], [210, 270]]]], "caps");
    segments.across(outer, BLUE, [[290, [[100, 180]]]], "caps");
});

suite.test("rule-inset", "overlap-join reaches the far side of the crossing rule at junctions and is zero at caps, as in the figures (§3.3)", (runner) => {
    // Half of the 20px of the junction and half of the 8px of the row rule, or of the 4px of the column rule.
    const join = BETWEEN + COLUMN + "row-rule: 8px solid blue; rule-inset: overlap-join; rule-overlap: ";
    const columns = segments.donut(runner, join + "column-over-row");
    segments.down(columns, RED, [[90, [[0, 80], [200, 294]]], [190, [[0, 80], [200, 294]]], [290, [[0, 80], [200, 280]]]], "column rules");
    segments.across(segments.donut(runner, join + "row-over-column"), BLUE, [[290, [[88, 192]]]], "row rule");
    const simple = (overlap) => probe.grid(runner, 3, 3, BETWEEN + COLUMN + ROW + "rule-inset: overlap-join; rule-overlap: " + overlap, 5);
    segments.down(simple("column-over-row"), RED, [[90, [[0, 180]]], [190, [[0, 92]]]], "first figure");
    segments.across(simple("row-over-column"), BLUE, [[90, [[0, 192]]]], "first figure");
});

suite.test("column-rule-inset", "takes percentages of the whole junction, alignment space included, and of nothing at the container (§3.3)", (runner) => {
    const spread = (css) => probe.grid(runner, 3, 3, "height: 320px; align-content: space-between; " + INTERSECTION + COLUMN + css);
    segments.down(spread("column-rule-inset: 50%"), RED, [[90, [[0, 60], [140, 180], [260, 320]]]], "junctions of 40px");
    segments.down(spread("column-rule-inset: -50%"), RED, [[90, [[0, 320]]]], "meeting in the middle");
});

suite.test(["column-rule-inset", "column-rule-inset-junction", "column-rule-inset-start"], "give the segments of the column examples (§3.3.1 to §3.3.3)", (runner) => {
    const at = (css, wanted) => segments.down(probe.grid(runner, 3, 3, INTERSECTION + COLUMN + css), RED, [[90, wanted]], css);
    at("column-rule-inset: 0px", [[0, 80], [100, 180], [200, 280]]);
    at("column-rule-inset: 5px", [[5, 75], [105, 175], [205, 275]]);
    at("column-rule-inset: -5px", [[-5, 85], [95, 185], [195, 285]]);
    at("column-rule-inset: -50%", [[0, 280]]);
    at("column-rule-inset-start: 8px; column-rule-inset-end: 0px", [[8, 80], [108, 180], [208, 280]]);
    at("column-rule-inset-cap: 0px; column-rule-inset-junction: -5px", [[0, 85], [95, 185], [195, 280]]);
    at("column-rule-inset: 0.5em", [[10, 70], [110, 170], [210, 270]]);
    at("column-rule-inset: calc(50% + 2px)", [[2, 68], [112, 168], [212, 278]]);
});

suite.test(["rule-inset", "rule-break"], "move only the ends that a rule has (§3.1.2, §3.3)", (runner) => {
    for (const value of ["none", "normal"]) {
        segments.down(probe.grid(runner, 3, 3, "rule-break: " + value + "; column-rule-inset: 10px; " + COLUMN), RED, [[90, [[10, 270]]]], value);
    }
    const junction = segments.spans(runner, COLUMN + ROW + "column-rule-inset-junction: 10px");
    segments.down(junction, RED, [[90, [[110, 270]]]], "both ends against a row rule");
    const cap = segments.spans(runner, COLUMN + ROW + "column-rule-inset-cap: 10px");
    segments.down(cap, RED, [[90, [[100, 280]]]], "no end at the container");
});

suite.test("row-rule-inset-end", "follows the writing direction, as in the figure (§3.3)", (runner) => {
    const rule = "row-rule: 3px solid red; row-rule-break: intersection; row-rule-inset-end: 10px; ";
    segments.across(probe.grid(runner, 3, 2, rule), RED, [[90, [[0, 70], [100, 170], [200, 270]]]], "left to right");
    segments.across(probe.grid(runner, 3, 2, rule + "direction: rtl"), RED, [[90, [[10, 80], [110, 180], [210, 280]]]], "right to left");
    const vertical = (css) => probe.grid(runner, 2, 3, rule + "writing-mode: vertical-lr; width: 280px; height: 180px; " + css);
    segments.down(vertical(""), RED, [[90, [[0, 70], [100, 170]]], [190, [[0, 70], [100, 170]]]], "vertical");
    segments.down(vertical("direction: rtl"), RED, [[90, [[10, 80], [110, 180]]]], "vertical, from the bottom");
});

suite.test("column-rule-inset-cap-start", "starts at the block start of a vertical container (§3.3)", (runner) => {
    for (const [mode, run] of [["vertical-rl", [0, 270]], ["vertical-lr", [10, 280]]]) {
        const page = probe.grid(runner, 2, 3, "writing-mode: " + mode + "; width: 280px; height: 180px; column-rule-inset-cap-start: 10px; " + COLUMN);
        segments.across(page, RED, [[90, [run]]], mode);
    }
});

suite.test("rule-inset", "applies to flex and multi-column boxes (§3.3)", (runner) => {
    segments.down(probe.flex(runner, [80, 80], COLUMN + "rule-inset: 10px"), RED, [[90, [[10, 50]]]], "one flex line");
    const lines = probe.flex(runner, [80, 80, 80, 80], "width: 180px; " + INTERSECTION + COLUMN + ROW + "rule-inset-junction: 10px");
    segments.down(lines, RED, [[90, [[0, 50], [90, 140]]]], "two flex lines");
    segments.across(lines, BLUE, [[70, [[0, 70], [110, 180]]]], "between the lines");
    const columns = probe.render(runner, "a { height: 60px } g { display: block; width: 180px; column-count: 2; column-gap: 20px; " + COLUMN
        + "rule-inset: 10px 5px }", "<a/><a/>");
    segments.down(columns, RED, [[90, [[10, 55]]]], "columns");
});

suite.test(["rule-inset", "rule-break"], "accept the values of their grammars and no others (§3.2, §3.3)", (runner) => {
    const valid = [];
    const invalid = ["rule-break: spanning-item", "rule-break: normal none", "rule-break: all", "column-rule-outset: 5px", "row-rule-outset: 5px", "rule-outset: 5px"];
    for (const side of ["column-", "row-", ""]) {
        for (const value of ["none", "normal", "intersection"]) {
            valid.push(side + "rule-break: " + value);
        }
        for (const end of ["-start", "-end"]) {
            const names = [side + "rule-inset" + end];
            if (side !== "") {
                names.push(side + "rule-inset-cap" + end, side + "rule-inset-junction" + end);
            }
            for (const name of names) {
                valid.push(name + ": overlap-join", name + ": calc(10% - 5px)");
                invalid.push(name + ": 5px 5px", name + ": auto");
            }
        }
        for (const part of ["-cap", "-junction"]) {
            valid.push(side + "rule-inset" + part + ": -5px", side + "rule-inset" + part + ": overlap-join 10%");
            invalid.push(side + "rule-inset" + part + ": 5px / 5px", side + "rule-inset" + part + ": 1px 2px 3px");
        }
        valid.push(side + "rule-inset: 5px 5% / overlap-join -5px", side + "rule-inset: 0 / 0");
        invalid.push(side + "rule-inset: auto", side + "rule-inset: 1px 2px 3px", side + "rule-inset: 1px / 2px / 3px", side + "rule-inset: 1px / 1px 2px 3px",
            side + "rule-inset: 1px, 2px");
    }
    const found = probe.supports(runner, [...valid, ...invalid]);
    valid.forEach((value, i) => assert.equal(found[i], true, value + " is valid"));
    invalid.forEach((value, i) => assert.equal(found[valid.length + i], false, value + " is invalid"));
});

suite.test(["rule-break", "rule-inset"], "are not inherited and take the CSS-wide keywords (§1.1, §3.2, §3.3)", (runner) => {
    const nested = (parent, css) => probe.render(runner, "g { display: block; " + parent + " } h { display: grid; width: 180px; "
        + "grid-template: 80px 80px / 80px 80px; gap: 20px; " + COLUMN + css + " }", "<h><a/><a/><a/><a/></h>");
    const whole = [[90, [[0, 180]]]];
    segments.down(nested("rule-break: intersection", ""), RED, whole, "rule-break is not inherited");
    segments.down(nested("rule-break: intersection", "rule-break: inherit"), RED, [[90, [[0, 80], [100, 180]]]], "rule-break: inherit");
    segments.down(nested("rule-inset: 10px", ""), RED, whole, "rule-inset is not inherited");
    segments.down(nested("rule-inset: 10px", "rule-inset: inherit"), RED, [[90, [[10, 170]]]], "rule-inset: inherit");
    for (const keyword of ["initial", "unset", "revert"]) {
        const css = "rule-break: intersection; rule-inset: 10px; rule-break: " + keyword + "; rule-inset: " + keyword;
        segments.down(nested("", css), RED, whole, keyword);
    }
});
