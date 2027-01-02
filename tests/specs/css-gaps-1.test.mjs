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
import { Color } from "../support/Rendered.mjs";
import { Expect } from "../support/Expect.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const BLUE = "#0000ff";
const GREEN = "#008000";
const WHITE = "#ffffff";

class Gaps {
    grid(runner, css, items = "<a/><a/><a/><a/><a/><a/><a/><a/><a/>", extra = "") {
        // Cells of 80px with gaps of 20px put both gaps of each axis at 80 to 100 and 180 to 200.
        return runner.render({
            xml: "<r><g>" + items + "</g></r>",
            css: "g { display: grid; width: 280px; grid-template-columns: repeat(3, 80px); grid-template-rows: repeat(3, 80px); gap: 20px; " + css
                + " } a { display: block } " + extra
        }).page();
    }

    check(page, samples, message) {
        for (const [x, y, color] of samples) {
            Expect.color(page.colorAt(x, y), color, message + " at " + x + "," + y);
        }
    }
}

const suite = new SpecSuite("css-gaps-1");
const gaps = new Gaps();
const COLUMN = "column-rule: 4px solid red; ";
const ROW = "row-rule: 4px solid blue; ";

suite.test(["column-gap", "row-gap", "gap"], "separate the tracks", (runner) => {
    const at = (css) => gaps.grid(runner, "background: white; " + css, "<a/><a/><a/><a/><a/>", "a { background: red }").boxes(RED);
    Expect.box(at("column-gap: 10px")[1], { x: 90 }, "column-gap");
    Expect.box(at("row-gap: 5px")[3], { y: 85 }, "row-gap");
    Expect.box(at("gap: 5px 10px")[4], { x: 90, y: 85 }, "row then column");
    Expect.box(at("gap: 7px")[4], { x: 87, y: 87 }, "one value");
    Expect.box(at("gap: 10%")[1], { x: 108 }, "percentage of the width");
    Expect.box(at("gap: normal")[4], { x: 80, y: 80 }, "normal is zero in a grid");
    Expect.box(at("gap: 7px; gap: -1px")[1], { x: 87 }, "invalid value");
});

suite.test(["column-gap", "row-gap", "gap"], "keep the grid-prefixed names as aliases", (runner) => {
    const at = (css) => gaps.grid(runner, css, "<a/><a/><a/><a/><a/>", "a { background: red }").boxes(RED)[4];
    Expect.box(at("grid-gap: 5px 10px"), { x: 90, y: 85 }, "grid-gap");
    Expect.box(at("grid-column-gap: 10px; grid-row-gap: 5px"), { x: 90, y: 85 }, "grid-column-gap and grid-row-gap");
});

suite.test(["column-rule-width", "row-rule-width"], "take no space and lie under the items they overlap", (runner) => {
    const page = gaps.grid(runner, "rule: 40px solid red", "<a/><a/><a/><a/><a/>", "a { background: green }");
    Expect.box(page.boxes("#008000")[4], { x: 100, y: 100, width: 80, height: 80 }, "placement");
    gaps.check(page, [[90, 40, RED], [75, 40, "#008000"], [105, 40, "#008000"]], "overlapped by the items");
});

suite.test(["column-rule", "row-rule"], "follow the writing mode of the container", (runner) => {
    const page = gaps.grid(runner, "writing-mode: vertical-rl; column-rule: 4px solid red");
    // Columns of a vertical grid are stacked from the top, so their gaps are horizontal.
    gaps.check(page, [[140, 90, RED], [90, 40, WHITE]], "vertical");
});

suite.test("column-rule", "draws in the middle of each column gap", (runner) => {
    const page = gaps.grid(runner, COLUMN);
    gaps.check(page, [[90, 40, RED], [190, 250, RED], [87, 40, WHITE], [93, 40, WHITE], [40, 90, WHITE]], "rule");
    Expect.color(gaps.grid(runner, "column-rule: solid red 4px").colorAt(90, 40), RED, "any order");
});

suite.test("row-rule", "draws in the middle of each row gap", (runner) => {
    gaps.check(gaps.grid(runner, ROW), [[40, 90, BLUE], [250, 190, BLUE], [40, 87, WHITE], [90, 40, WHITE]], "rule");
});

suite.test("rule", "sets both directions", (runner) => {
    gaps.check(gaps.grid(runner, "rule: 4px solid green"), [[90, 40, GREEN], [40, 90, GREEN]], "both");
});

suite.test(["column-rule-width", "row-rule-width", "rule-width"], "set the thickness", (runner) => {
    const page = gaps.grid(runner, "rule-style: solid; rule-color: red; column-rule-width: 10px; row-rule-width: 2px");
    gaps.check(page, [[86, 40, RED], [84, 40, WHITE], [40, 90.5, RED], [40, 92, WHITE]], "each direction");
    gaps.check(gaps.grid(runner, "rule-style: solid; rule-color: red; rule-width: thick"), [[92, 40, RED], [40, 92, RED], [93.5, 40, WHITE]], "thick");
    gaps.check(gaps.grid(runner, "rule-style: solid; rule-color: red; rule-width: 6px; rule-width: -1px"), [[92, 40, RED]], "invalid value");
});

suite.test(["column-rule-style", "row-rule-style", "rule-style"], "set the line style", (runner) => {
    const base = "rule-width: 12px; rule-color: red; ";
    gaps.check(gaps.grid(runner, base + "column-rule-style: double"), [[85, 40, RED], [90, 40, WHITE], [95, 40, RED], [40, 90, WHITE]], "column");
    gaps.check(gaps.grid(runner, base + "row-rule-style: double"), [[40, 85, RED], [40, 90, WHITE], [90, 40, WHITE]], "row");
    gaps.check(gaps.grid(runner, base + "rule-style: solid"), [[90, 40, RED], [40, 90, RED]], "both");
    gaps.check(gaps.grid(runner, base + "rule-style: none"), [[90, 40, WHITE], [40, 90, WHITE]], "none");
});

suite.test(["column-rule-color", "row-rule-color", "rule-color"], "set the color, a list being assigned gap by gap", (runner) => {
    const base = "rule-style: solid; rule-width: 4px; ";
    gaps.check(gaps.grid(runner, base + "column-rule-color: red; row-rule-color: blue"), [[90, 40, RED], [40, 90, BLUE]], "one each");
    gaps.check(gaps.grid(runner, base + "column-rule-color: red, blue"), [[90, 40, RED], [190, 40, BLUE]], "list");
    gaps.check(gaps.grid(runner, base + "rule-color: green"), [[90, 40, GREEN], [40, 90, GREEN]], "both");
    gaps.check(gaps.grid(runner, base + "color: blue"), [[90, 40, BLUE]], "initial currentcolor");
    gaps.check(gaps.grid(runner, base + "column-rule-color: repeat(2, red)"), [[90, 40, RED], [190, 40, RED]], "repeat()");
});

const SPANNING = "<b/><a/><a/><a/><a/><a/><a/><a/>";
const SPAN = "b { display: block; grid-column: 1 / 3 }";

suite.test(["column-rule-break", "row-rule-break", "rule-break"], "cut rules at spanning items and junctions", (runner) => {
    for (const value of ["normal", "intersection"]) {
        const page = gaps.grid(runner, COLUMN + "column-rule-break: " + value, SPANNING, SPAN);
        gaps.check(page, [[90, 40, WHITE], [90, 140, RED]], value + " stops at a spanning item");
    }
    gaps.check(gaps.grid(runner, COLUMN + "column-rule-break: none", SPANNING, SPAN), [[90, 40, RED], [90, 140, RED]], "none runs from end to end");
    gaps.check(gaps.grid(runner, COLUMN + "column-rule-break: none"), [[90, 40, RED], [90, 90, RED]], "none");
    gaps.check(gaps.grid(runner, COLUMN + "column-rule-break: intersection"), [[90, 90, WHITE], [90, 40, RED]], "intersection");
    gaps.check(gaps.grid(runner, COLUMN + "column-rule-break: intersection; column-rule-break: spanning-item"), [[90, 90, WHITE]], "unknown value");
    gaps.check(gaps.grid(runner, COLUMN + "column-rule-break: normal"), [[90, 40, RED], [90, 90, RED]], "normal");
    gaps.check(gaps.grid(runner, ROW + "row-rule-break: intersection"), [[90, 90, WHITE], [40, 90, BLUE]], "row");
    gaps.check(gaps.grid(runner, "rule: 4px solid red; rule-break: intersection"), [[90, 90, WHITE], [90, 40, RED], [40, 90, RED]], "both");
});

suite.test(["column-rule-inset", "column-rule-inset-cap", "column-rule-inset-junction"], "shorten or lengthen column rules", (runner) => {
    const at = (css) => gaps.grid(runner, COLUMN + "column-rule-break: intersection; " + css);
    gaps.check(at("column-rule-inset: 10px"), [[90, 5, WHITE], [90, 40, RED], [90, 75, WHITE], [90, 275, WHITE]], "every end");
    gaps.check(at("column-rule-inset-cap: 10px"), [[90, 5, WHITE], [90, 275, WHITE], [90, 75, RED]], "cap ends at the container edges");
    gaps.check(at("column-rule-inset-junction: 10px"), [[90, 5, RED], [90, 75, WHITE], [90, 105, WHITE]], "junction ends");
    gaps.check(at("column-rule-inset: -8px"), [[90, 85, RED]], "negative lengthens");
});

suite.test(["column-rule-inset-start", "column-rule-inset-end", "column-rule-inset-cap-start", "column-rule-inset-cap-end",
    "column-rule-inset-junction-start", "column-rule-inset-junction-end"], "move one end of the column segments", (runner) => {
    const at = (css) => gaps.grid(runner, COLUMN + "column-rule-break: intersection; " + css);
    gaps.check(at("column-rule-inset-start: 10px"), [[90, 5, WHITE], [90, 105, WHITE], [90, 75, RED]], "start");
    gaps.check(at("column-rule-inset-end: 10px"), [[90, 5, RED], [90, 75, WHITE], [90, 275, WHITE]], "end");
    gaps.check(at("column-rule-inset-cap-start: 10px"), [[90, 5, WHITE], [90, 105, RED], [90, 275, RED]], "cap start");
    gaps.check(at("column-rule-inset-cap-end: 10px"), [[90, 275, WHITE], [90, 5, RED], [90, 75, RED]], "cap end");
    gaps.check(at("column-rule-inset-junction-start: 10px"), [[90, 105, WHITE], [90, 5, RED], [90, 75, RED]], "junction start");
    gaps.check(at("column-rule-inset-junction-end: 10px"), [[90, 75, WHITE], [90, 105, RED], [90, 275, RED]], "junction end");
});

suite.test(["row-rule-inset", "row-rule-inset-cap", "row-rule-inset-junction", "row-rule-inset-start", "row-rule-inset-end",
    "row-rule-inset-cap-start", "row-rule-inset-cap-end", "row-rule-inset-junction-start", "row-rule-inset-junction-end"],
    "move the ends of the row segments", (runner) => {
        const at = (css) => gaps.grid(runner, ROW + "row-rule-break: intersection; " + css);
        gaps.check(at("row-rule-inset: 10px"), [[5, 90, WHITE], [40, 90, BLUE], [75, 90, WHITE]], "inset");
        gaps.check(at("row-rule-inset-cap: 10px"), [[5, 90, WHITE], [275, 90, WHITE], [75, 90, BLUE]], "cap");
        gaps.check(at("row-rule-inset-junction: 10px"), [[5, 90, BLUE], [75, 90, WHITE], [105, 90, WHITE]], "junction");
        gaps.check(at("row-rule-inset-start: 10px"), [[5, 90, WHITE], [105, 90, WHITE], [75, 90, BLUE]], "start");
        gaps.check(at("row-rule-inset-end: 10px"), [[75, 90, WHITE], [275, 90, WHITE], [5, 90, BLUE]], "end");
        gaps.check(at("row-rule-inset-cap-start: 10px"), [[5, 90, WHITE], [105, 90, BLUE]], "cap start");
        gaps.check(at("row-rule-inset-cap-end: 10px"), [[275, 90, WHITE], [75, 90, BLUE]], "cap end");
        gaps.check(at("row-rule-inset-junction-start: 10px"), [[105, 90, WHITE], [5, 90, BLUE]], "junction start");
        gaps.check(at("row-rule-inset-junction-end: 10px"), [[75, 90, WHITE], [275, 90, BLUE]], "junction end");
    });

suite.test(["rule-inset", "rule-inset-cap", "rule-inset-junction", "rule-inset-start", "rule-inset-end"], "move the ends in both directions", (runner) => {
    const at = (css) => gaps.grid(runner, "rule: 4px solid red; rule-break: intersection; " + css);
    gaps.check(at("rule-inset: 10px"), [[90, 5, WHITE], [5, 90, WHITE], [90, 40, RED], [40, 90, RED]], "inset");
    gaps.check(at("rule-inset-cap: 10px"), [[90, 5, WHITE], [5, 90, WHITE], [90, 75, RED], [75, 90, RED]], "cap");
    gaps.check(at("rule-inset-junction: 10px"), [[90, 75, WHITE], [75, 90, WHITE], [90, 5, RED]], "junction");
    gaps.check(at("rule-inset-start: 10px"), [[90, 5, WHITE], [5, 90, WHITE], [90, 75, RED]], "start");
    gaps.check(at("rule-inset-end: 10px"), [[90, 75, WHITE], [75, 90, WHITE], [90, 5, RED]], "end");
});

suite.test("rule-overlap", "chooses which direction is painted over the other", (runner) => {
    const at = (value) => gaps.grid(runner, COLUMN + ROW + "rule-overlap: " + value).colorAt(90, 90);
    Expect.color(at("row-over-column"), BLUE, "row over column");
    Expect.color(at("column-over-row"), RED, "column over row");
    Expect.color(gaps.grid(runner, COLUMN + ROW).colorAt(90, 90), BLUE, "rows are on top by default");
    Expect.color(at("column-over-row; rule-overlap: normal"), RED, "unknown value");
});

suite.test(["column-rule-inset", "row-rule-inset", "rule-inset"], "take cap and junction values separated by a slash", (runner) => {
    const at = (value) => gaps.grid(runner, COLUMN + "column-rule-break: intersection; column-rule-inset: " + value);
    gaps.check(at("10px / 0px"), [[90, 5, WHITE], [90, 75, RED], [90, 275, WHITE]], "cap / junction");
    gaps.check(at("0px / 10px"), [[90, 5, RED], [90, 75, WHITE], [90, 275, RED]], "junction only");
    gaps.check(at("10px 0px"), [[90, 5, WHITE], [90, 75, RED], [90, 105, WHITE], [90, 275, RED]], "junction copied from cap");
    gaps.check(at("10px 0px / 0px 10px"), [[90, 5, WHITE], [90, 75, WHITE], [90, 105, RED], [90, 275, RED]], "four values");
});

suite.test(["column-rule-inset-cap", "column-rule-inset-junction"], "take a start and an end value", (runner) => {
    const at = (css) => gaps.grid(runner, COLUMN + "column-rule-break: intersection; " + css);
    gaps.check(at("column-rule-inset-cap: 10px 0px"), [[90, 5, WHITE], [90, 275, RED], [90, 75, RED]], "cap");
    gaps.check(at("column-rule-inset-junction: 10px 0px"), [[90, 105, WHITE], [90, 75, RED], [90, 5, RED]], "junction");
});

suite.test("column-rule-inset", "resolves percentages against the crossing gap and joins with overlap-join", (runner) => {
    const at = (css) => gaps.grid(runner, COLUMN + "column-rule-break: intersection; " + css);
    gaps.check(at("column-rule-inset: 50%"), [[90, 5, RED], [90, 65, RED], [90, 75, WHITE], [90, 275, RED]], "half of the 20px junction");
    gaps.check(at("column-rule-inset: -50%"), [[90, 90, RED]], "segments meet in the middle");
    const joined = gaps.grid(runner, COLUMN + "row-rule: 4px solid transparent; rule-break: intersection; column-rule-inset: overlap-join");
    gaps.check(joined, [[90, 90, RED], [90, 5, RED]], "overlap-join");
});

suite.test(["column-rule-visibility-items", "row-rule-visibility-items", "rule-visibility-items"],
    "show rules next to empty areas or only between items", (runner) => {
        // Only the first two cells are filled.
        const at = (css) => gaps.grid(runner, COLUMN + ROW + "column-rule-break: intersection; row-rule-break: intersection; " + css, "<a/><a/>");
        gaps.check(at("column-rule-visibility-items: all"), [[90, 40, RED], [190, 140, RED]], "all");
        gaps.check(at("column-rule-visibility-items: between"), [[90, 40, RED], [190, 40, WHITE], [90, 140, WHITE]], "between");
        gaps.check(at("column-rule-visibility-items: around"), [[90, 40, RED], [190, 40, RED], [190, 140, WHITE]], "around");
        gaps.check(at("row-rule-visibility-items: all"), [[40, 90, BLUE], [250, 190, BLUE]], "row all");
        gaps.check(at("row-rule-visibility-items: around"), [[40, 90, BLUE], [250, 190, WHITE]], "row around");
        gaps.check(at("rule-visibility-items: between"), [[90, 40, RED], [40, 90, WHITE], [190, 40, WHITE]], "both between");
        gaps.check(at("column-rule-visibility-items: normal"), [[190, 140, RED]], "normal is all in a grid");
    });

suite.test("column-rule-visibility-items", "is between by default in a multi-column box", (runner) => {
    const at = (css) => runner.render({
        xml: "<r><p>aa bb</p></r>",
        css: "p { display: block; column-count: 3; column-gap: 20px; width: 160px; orphans: 1; widows: 1; column-rule: 4px solid red; " + css + " }"
    }).page();
    gaps.check(at(""), [[50, 10, RED], [110, 10, WHITE]], "empty third column");
    gaps.check(at("column-rule-visibility-items: around"), [[50, 10, RED], [110, 10, RED]], "around");
});

suite.test(["column-rule-color", "column-rule-style", "column-rule-width", "column-rule"], "assign value lists to the gaps in order", (runner) => {
    const base = "rule-style: solid; rule-width: 4px; ";
    const colors = (value) => gaps.grid(runner, base + "column-rule-color: " + value);
    gaps.check(colors("red, blue, green"), [[90, 40, RED], [190, 40, BLUE]], "extra values unused");
    gaps.check(colors("repeat(2, red, blue)"), [[90, 40, RED], [190, 40, BLUE]], "integer repeater");
    gaps.check(colors("red, repeat(auto, blue)"), [[90, 40, RED], [190, 40, BLUE]], "auto after a leading value");
    gaps.check(colors("repeat(auto, blue), red"), [[90, 40, BLUE], [190, 40, RED]], "auto before a trailing value");
    gaps.check(gaps.grid(runner, "rule-width: 4px; rule-color: red; column-rule-style: solid, none"), [[90, 40, RED], [190, 40, WHITE]], "styles");
    gaps.check(gaps.grid(runner, "rule-style: solid; rule-color: red; column-rule-width: 12px, 2px"), [[85, 40, RED], [185, 40, WHITE], [190, 40, RED]], "widths");
    gaps.check(gaps.grid(runner, "column-rule: 4px solid red, 4px solid blue"), [[90, 40, RED], [190, 40, BLUE]], "shorthand list");
});

suite.test(["column-rule", "column-rule-break"], "applies to flex containers without restarting the list on each line", (runner) => {
    const page = runner.render({
        xml: "<r><g><a/><a/><a/><a/></g></r>",
        css: "g { display: flex; flex-wrap: wrap; gap: 20px; width: 180px; column-rule: 4px solid red, 4px solid blue } a { display: block; width: 80px; height: 80px }"
    }).page();
    gaps.check(page, [[90, 40, RED], [90, 140, BLUE]], "one gap on each line");
});

suite.test(["row-rule", "column-rule"], "draws no rule in a gap at a page break", (runner) => {
    const rendered = runner.render({
        xml: "<r><g><a/><a/><a/><a/><a/><a/></g></r>",
        css: "g { display: grid; width: 180px; grid-template-columns: 80px 80px; grid-auto-rows: 280px; gap: 20px; "
            + COLUMN + ROW + "} a { display: block }"
    });
    assert.equal(rendered.count, 2);
    gaps.check(rendered.page(1), [[40, 290, BLUE], [40, 590, WHITE]], "first page");
    gaps.check(rendered.page(2), [[90, 40, RED], [40, 5, WHITE]], "second page");
});

suite.test(["column-gap", "row-gap"], "take the line width keywords and are 1em between columns (§2.1)", (runner) => {
    const second = gaps.grid(runner, "column-gap: thick", "<a/><a/>", "a { background: red }").boxes(RED)[1];
    Expect.box(second, { x: 85 }, "thick is 5px");
    const column = runner.render({
        xml: "<r><p>aaaaaa bbbbbb</p></r>",
        css: "p { display: block; column-count: 2; width: 180px; orphans: 1; widows: 1; column-rule: 4px solid red }"
    }).page().find("bbbbbb");
    Expect.near(column.x, 100, "normal is the 20px font size");
});

suite.test(["column-rule-width", "rule-style"], "start as medium and none (§4)", (runner) => {
    gaps.check(gaps.grid(runner, "rule-style: solid; rule-color: red"), [[91, 40, RED], [92.5, 40, WHITE]], "3px wide");
    gaps.check(gaps.grid(runner, "rule-width: 10px; rule-color: red"), [[90, 40, WHITE], [40, 90, WHITE]], "no style");
});

suite.test("column-rule", "lies in the middle of a gap widened by distribution (§2)", (runner) => {
    const page = runner.render({
        xml: "<r><g><a/><a/></g></r>",
        css: "g { display: flex; width: 200px; justify-content: space-between; column-rule: 4px solid red }"
            + " a { display: block; width: 80px; height: 80px }"
    }).page();
    gaps.check(page, [[100, 40, RED], [90, 40, WHITE]], "space between");
});

suite.test(["row-rule-break", "rule-break"], "breaks a row rule at a junction only for intersection (§3.2)", (runner) => {
    const at = (value) => gaps.grid(runner, ROW + "row-rule-break: " + value, SPANNING, SPAN);
    gaps.check(at("normal"), [[90, 90, BLUE]], "the rule runs along the spanning item");
    gaps.check(at("intersection"), [[90, 90, WHITE], [40, 90, BLUE]], "an item on one side only does not flank it");
    const flex = (value) => runner.render({
        xml: "<r><g><a/><a/><a/><a/></g></r>",
        css: "g { display: flex; flex-wrap: wrap; gap: 20px; width: 180px; " + ROW + "row-rule-break: " + value + " }"
            + " a { display: block; width: 80px; height: 80px }"
    }).page();
    gaps.check(flex("normal"), [[90, 90, BLUE]], "normal is none in a flex box");
    gaps.check(flex("intersection"), [[90, 90, WHITE], [40, 90, BLUE]], "broken in a flex box");
});

suite.test(["column-rule-break", "row-rule-break"], "are intersection and none between columns and their rows (§3.2)", (runner) => {
    const page = (css) => runner.render({
        xml: "<r><p>aaaaaa bbbbbb cccccc dddddd</p></r>",
        css: "p { display: block; column-count: 2; column-height: 20px; column-wrap: wrap; gap: 20px; width: 180px; orphans: 1; widows: 1; "
            + css + " }"
    }).page();
    gaps.check(page(COLUMN), [[90, 10, RED], [90, 30, WHITE], [90, 50, RED]], "column rules stop at the row gap");
    gaps.check(page(ROW), [[40, 30, BLUE], [90, 30, BLUE]], "row rules run through");
});

suite.test("column-rule-inset-cap", "applies where a rule ends inside the grid with nothing to meet (§3.3)", (runner) => {
    const page = gaps.grid(runner, "rule: 4px solid red; rule-break: intersection; rule-visibility-items: between; "
        + "column-rule-inset-cap-end: 50%", "<a/><a/><a/><a/><a/><a/>");
    gaps.check(page, [[90, 175, WHITE], [90, 165, RED], [90, 75, RED]], "half the junction at the inner cap only");
});

suite.test("row-rule-inset", "counts from the start of the writing direction (§3.3)", (runner) => {
    const page = gaps.grid(runner, ROW + "direction: rtl; row-rule-inset-cap-start: 10px");
    gaps.check(page, [[275, 90, WHITE], [5, 90, BLUE]], "start is on the right");
});

suite.test(["column-rule-color", "column-rule"], "repeat short lists and give an auto repeater the middle gaps (§4.6)", (runner) => {
    const four = "width: 380px; grid-template-columns: repeat(4, 80px); ";
    const base = four + "rule-style: solid; rule-width: 4px; column-rule-color: ";
    gaps.check(gaps.grid(runner, base + "red, blue"), [[90, 40, RED], [190, 40, BLUE], [290, 40, RED]], "cycle");
    gaps.check(gaps.grid(runner, base + "green, repeat(auto, red), blue"), [[90, 40, GREEN], [190, 40, RED], [290, 40, BLUE]], "auto");
    gaps.check(gaps.grid(runner, four + "column-rule: repeat(2, 4px solid red), 4px solid blue"),
        [[90, 40, RED], [190, 40, RED], [290, 40, BLUE]], "repeater in the shorthand");
});

suite.test("column-rule-color", "gives collapsed gutters a single value (§4.6)", (runner) => {
    const page = gaps.grid(runner, "width: 380px; grid-template-columns: repeat(auto-fit, 80px); grid-template-rows: 80px; "
        + "rule-style: solid; rule-width: 4px; column-rule-color: red, blue", "<a/><b/><c/>",
    "b { display: block; grid-column: 3 } c { display: block; grid-column: 4 }");
    gaps.check(page, [[90, 40, RED], [190, 40, BLUE]], "the empty track collapses");
});

suite.test("row-rule-color", "counts the gap lost at a page break (§4.6)", (runner) => {
    const rendered = runner.render({
        xml: "<r><g><a/><a/><a/><a/></g></r>",
        css: "g { display: grid; grid-template-columns: 80px; grid-auto-rows: 280px; gap: 20px; row-rule-style: solid; "
            + "row-rule-width: 4px; row-rule-color: red, blue, green } a { display: block }"
    });
    gaps.check(rendered.page(1), [[40, 290, RED]], "first gap");
    gaps.check(rendered.page(2), [[40, 290, GREEN]], "third gap");
});

suite.test("column-rule", "applies between the columns of a multi-column box", (runner) => {
    const page = runner.render({
        xml: "<r><p>aa bb cc dd</p></r>", css: "p { display: block; column-count: 2; column-gap: 20px; width: 100px; column-rule: 4px solid red }"
    }).page();
    assert.ok(Color.same(page.colorAt(50, 10), RED), "a rule is drawn in the middle of the gap");
});
