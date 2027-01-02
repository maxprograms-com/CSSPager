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
import { GapProbe } from "../support/GapProbe.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const BLUE = "#0000ff";
const GREEN = "#008000";
const GRAY = "#808080";
const WHITE = "#ffffff";
const COLUMN = "column-rule: 4px solid red; ";
const ROW = "row-rule: 4px solid blue; ";
const SOLID = "rule-style: solid; rule-width: 4px; ";

class Values {
    constructor() {
        this.probe = new GapProbe();
    }

    colors(page, places, expected, message) {
        places.forEach(([x, y], i) => Expect.color(this.probe.at(page, x, y), expected[i], message + " at " + x + "," + y));
    }

    narrow(runner, columns, css) {
        // Columns of 20px with gaps of 20px: the middles of the gaps are at 30, 70, 110 and so on.
        return this.probe.render(runner, "g { display: grid; width: " + (columns * 40 - 20) + "px; grid-template: 20px / repeat(" + columns
            + ", 20px); gap: 20px; " + css + " }", "<a/>".repeat(columns));
    }

    sequence(runner, expected, css) {
        const page = this.narrow(runner, expected.length + 1, css);
        this.colors(page, expected.map((unused, i) => [30 + i * 40, 10]), expected, css);
    }

    visible(runner, css) {
        // The grid of the figures of section 3.4: two items that span tracks, one that does not, and three empty cells.
        return this.probe.grid(runner, 3, 3, css, "<a/><b/><c/>",
            "a { grid-area: 1 / 1 / 4 / 2 } b { grid-area: 1 / 2 / 2 / 4 } c { grid-area: 2 / 2 }");
    }
}

const suite = new SpecSuite("css-gaps-1-values");
const values = new Values();
const probe = values.probe;

suite.test(["column-rule-visibility-items", "row-rule-visibility-items"], "choose the segments beside empty cells, as in the three figures (§3.4)", (runner) => {
    const expected = [
        ["all", [[0, 280]], [[100, 280]], [[100, 280]], [[100, 280]]],
        ["normal", [[0, 280]], [[100, 280]], [[100, 280]], [[100, 280]]],
        ["around", [[0, 280]], [[100, 180]], [[100, 280]], [[100, 180]]],
        ["between", [[0, 180]], [], [[100, 180]], []]
    ];
    for (const [value, first, second, upper, lower] of expected) {
        const columns = values.visible(runner, COLUMN + "rule-visibility-items: " + value);
        probe.expect(probe.down(columns, 90, RED), first, value + ", first column gap");
        probe.expect(probe.down(columns, 190, RED), second, value + ", second column gap");
        const rows = values.visible(runner, ROW + "rule-visibility-items: " + value);
        probe.expect(probe.across(rows, 90, BLUE), upper, value + ", first row gap");
        probe.expect(probe.across(rows, 190, BLUE), lower, value + ", second row gap");
    }
});

suite.test("rule-visibility-items", "does not apply to flex containers (§3.4)", (runner) => {
    for (const value of ["between", "around", "all"]) {
        const page = probe.flex(runner, [80, 80, 80], "width: 180px; " + ROW + "rule-visibility-items: " + value);
        probe.expect(probe.across(page, 70, BLUE), [[0, 180]], value + ", above a line that is not full");
    }
});

suite.test("row-rule-visibility-items", "is all by default in a multi-column box (§3.4)", (runner) => {
    const rows = (css) => probe.render(runner, "a { height: 20px } g { display: block; width: 180px; column-count: 2; column-height: 20px;"
        + " column-wrap: wrap; gap: 20px; row-rule-break: intersection; " + ROW + css + " }", "<a/><a/><a/>");
    for (const [value, expected] of [["normal", [[0, 80], [100, 180]]], ["all", [[0, 80], [100, 180]]], ["around", [[0, 80], [100, 180]]],
        ["between", [[0, 80]]]]) {
        probe.expect(probe.across(rows("row-rule-visibility-items: " + value), 30, BLUE), expected, value + ", with an empty second column below");
    }
});

suite.test("rule-overlap", "orders crossing rules in flex containers and grids (§3.5)", (runner) => {
    const flex = (css) => probe.flex(runner, [80, 80, 80, 80], "width: 180px; rule-inset: -15px; " + COLUMN + ROW + css);
    const grid = (css) => probe.grid(runner, 2, 2, COLUMN + ROW + css);
    for (const [css, color] of [["", BLUE], ["rule-overlap: row-over-column", BLUE], ["rule-overlap: column-over-row", RED]]) {
        Expect.color(probe.at(flex(css), 90, 70), color, "flex " + css);
        Expect.color(probe.at(grid(css), 90, 90), color, "grid " + css);
    }
});

suite.test(["rule-visibility-items", "rule-overlap"], "accept the values of their grammars and no others (§3.4, §3.5)", (runner) => {
    const valid = ["rule-overlap: row-over-column", "rule-overlap: column-over-row"];
    for (const side of ["column-", "row-", ""]) {
        for (const value of ["all", "around", "between", "normal"]) {
            valid.push(side + "rule-visibility-items: " + value);
        }
    }
    const invalid = ["rule-overlap: normal", "rule-overlap: row-over-column column-over-row", "rule-paint-order: row-over-column",
        "rule-visibility-items: none", "column-rule-visibility-items: all between", "row-rule-visibility-items: auto"];
    const found = probe.supports(runner, [...valid, ...invalid]);
    valid.forEach((value, i) => assert.equal(found[i], true, value + " is valid"));
    invalid.forEach((value, i) => assert.equal(found[valid.length + i], false, value + " is invalid"));
});

suite.test(["row-rule", "row-rule-color"], "draws nothing at a page break and still counts the gap, in every kind of container (§3.6, §4.6)", (runner) => {
    for (const [css, name] of [["display: flex; flex-wrap: wrap", "flex lines"], ["display: flex; flex-direction: column", "flex items in a column"],
        ["column-count: 1; column-height: 280px; column-wrap: wrap", "rows of columns"]]) {
        const rendered = runner.render({
            xml: "<r><g><a/><a/><a/><a/></g></r>",
            css: "a { display: block; width: 80px; height: 280px } g { display: block; width: 80px; row-gap: 20px; " + SOLID
                + "row-rule-color: red, blue, green; " + css + " }"
        });
        Expect.color(rendered.page(1).colorAt(40, 290), RED, name + ", first gap");
        Expect.color(rendered.page(1).colorAt(40, 590), WHITE, name + ", end of the page");
        Expect.color(rendered.page(2).colorAt(40, 5), WHITE, name + ", start of the next page");
        Expect.color(rendered.page(2).colorAt(40, 290), GREEN, name + ", third gap");
    }
});

suite.test("column-rule", "continues on the next page when the items beside it do (§3.6)", (runner) => {
    for (const display of ["grid; grid-template-columns: 80px 80px", "flex"]) {
        const rendered = runner.render({
            xml: "<r><g>" + ("<a>" + "<p/>".repeat(40) + "</a>").repeat(2) + "</g></r>",
            css: "g { display: " + display + "; width: 180px; gap: 20px; " + COLUMN + " } a { display: block; width: 80px } p { display: block; height: 20px }"
        });
        for (const y of [1, 300, 599]) {
            Expect.color(rendered.page(1).colorAt(90, y), RED, display + ", first page");
        }
        Expect.color(rendered.page(2).colorAt(90, 1), RED, display + ", second page");
        Expect.color(rendered.page(2).colorAt(90, 199), RED, display + ", end of the items");
        Expect.color(rendered.page(2).colorAt(90, 203), WHITE, display + ", below the items");
    }
});

suite.test(["column-rule-color", "row-rule-color", "rule-color"], "take any color, and currentcolor in a list (§4.1)", (runner) => {
    const found = probe.swatches(runner, ["column-rule-color: rgb(0 0 255)", "column-rule-color: hsl(120 100% 25%)", "color: blue; rule-color: currentcolor",
        "color: blue; column-rule-color: initial", "column-rule-color: transparent"]);
    [BLUE, GREEN, BLUE, BLUE, WHITE].forEach((color, i) => Expect.color(found[i](30), color, "swatch " + (i + 1)));
    values.sequence(runner, [RED, BLUE, RED], "color: blue; " + SOLID + "column-rule-color: red, currentcolor");
});

suite.test(["column-rule-style", "row-rule-style"], "draw every line style as a border does (§4.2)", (runner) => {
    const page = (style, css = "") => probe.grid(runner, 2, 2, "rule: 12px " + style + " red; " + css);
    for (const style of ["dashed", "dotted"]) {
        for (const direction of ["down", "across"]) {
            const runs = probe[direction](page(style, (direction === "down" ? "row" : "column") + "-rule-style: none"), 90, RED);
            assert.ok(runs.length > 2, style + " " + direction + " is a series of marks");
        }
    }
    for (const style of ["none", "hidden"]) {
        values.colors(page(style), [[90, 40], [40, 90]], [WHITE, WHITE], style);
    }
    const double = page("double");
    values.colors(double, [[86, 40], [90, 40], [94, 40], [40, 86], [40, 90], [40, 94]], [RED, WHITE, RED, RED, WHITE, RED], "double");
    const halves = (style) => {
        const drawn = page(style);
        return [[86, 40], [94, 40], [40, 86], [40, 94]].map(([x, y]) => Color.hex(probe.at(drawn, x, y)));
    };
    const groove = halves("groove");
    const ridge = halves("ridge");
    assert.notEqual(groove[0], groove[1], "the two sides of a groove differ in a column rule");
    assert.notEqual(groove[2], groove[3], "the two sides of a groove differ in a row rule");
    assert.deepEqual(ridge, [groove[1], groove[0], groove[3], groove[2]], "a ridge is the opposite of a groove");
    for (const style of ["inset", "outset"]) {
        assert.ok(halves(style).every((color) => color !== WHITE), style + " covers its width");
    }
});

suite.test(["column-rule-width", "row-rule-width"], "take keywords and lengths (§4.3)", (runner) => {
    for (const [width, size] of [["thin", 1], ["medium", 3], ["thick", 5], ["6px", 6], ["0.5em", 10], ["calc(2px + 4px)", 6]]) {
        const page = probe.grid(runner, 2, 2, SOLID + "rule-color: red; rule-width: " + width);
        const half = size / 2;
        for (const [x, y] of [[1, 0], [0, 1]]) {
            const at = (offset) => probe.at(page, x === 1 ? 90 + offset : 40, y === 1 ? 90 + offset : 40);
            Expect.color(at(0), RED, width + " in the middle");
            Expect.color(at(half - 0.2), RED, width + " inside its edge");
            Expect.color(at(half + 0.3), WHITE, width + " outside its edge");
        }
    }
    const none = probe.grid(runner, 2, 2, SOLID + "rule-color: red; rule-width: 0");
    values.colors(none, [[90, 40], [40, 90]], [WHITE, WHITE], "zero");
});

suite.test("column-rule-width", "keeps its computed value without a style (§4.3)", (runner) => {
    for (const style of ["none", "hidden"]) {
        const page = probe.render(runner, "g { display: grid; column-rule-width: 10px; column-rule-style: " + style + " } a { height: 20px; background: red } "
            + "@container style(column-rule-width: 10px) { a { background: " + GREEN + " } }", "<a/>");
        Expect.color(probe.at(page, 10, 10), GREEN, style);
    }
});

suite.test(["rule-color", "rule-style", "rule-width", "rule"], "accept the lists of their grammars and no others (§4.1 to §4.5)", (runner) => {
    const valid = [];
    const invalid = [];
    for (const side of ["column-rule", "row-rule", "rule"]) {
        for (const [name, one, two] of [[side + "-color", "red", "currentcolor"], [side + "-style", "solid", "dotted"], [side + "-width", "2px", "thick"],
            [side, "2px solid red", "dotted"]]) {
            for (const list of ["A", "A, B", "repeat(2, A)", "A, repeat(3, A, B), B", "repeat(auto, A, B)", "A, repeat(auto, B), A, B", "repeat(2, A), repeat(auto, B)"]) {
                valid.push(name + ": " + list.replaceAll("A", one).replaceAll("B", two));
            }
            for (const list of ["A,", ", A", "repeat(0, A)", "repeat(-1, A)", "repeat(1.5, A)", "repeat(2 A)", "repeat(2)", "repeat(auto)", "repeat(A)",
                "repeat(auto, A), repeat(auto, B)", "repeat(2, repeat(2, A))", "repeat(auto-fill, A)", "A / B", "A, inherit"]) {
                invalid.push(name + ": " + list.replaceAll("A", one).replaceAll("B", two));
            }
        }
        invalid.push(side + "-color: red blue", side + "-color: 2px", side + "-style: solid dotted", side + "-style: wavy", side + "-width: 2px 4px",
            side + "-width: -2px", side + "-width: 2px, -2px", side + "-width: 10%", side + "-width: auto", side + ": 2px solid red blue",
            side + ": 2px 4px solid", side + ": solid dotted", side + ": 10% solid red");
    }
    const found = probe.supports(runner, [...valid, ...invalid]);
    valid.forEach((value, i) => assert.equal(found[i], true, value + " is valid"));
    invalid.forEach((value, i) => assert.equal(found[valid.length + i], false, value + " is invalid"));
});

suite.test(["column-rule", "row-rule", "rule"], "take their parts in any order and reset the missing ones (§4.4)", (runner) => {
    const found = probe.swatches(runner, ["column-rule: red solid 4px", "column-rule: solid 4px red", "column-rule: red 4px", "column-rule: 4px",
        "color: blue; column-rule: 4px solid", "column-rule: 12px solid red; column-rule: solid blue", "rule: 4px solid blue"]);
    [RED, RED, WHITE, WHITE, BLUE, BLUE, BLUE].forEach((color, i) => Expect.color(found[i](30), color, "swatch " + (i + 1)));
    Expect.color(found[5](32), WHITE, "the width goes back to medium");
    const page = probe.grid(runner, 2, 2, "rule-color: green; row-rule: 4px dotted green; rule: 4px solid red");
    values.colors(page, [[90, 40], [40, 90]], [RED, RED], "rule sets both directions");
});

suite.test(["column-rule", "rule"], "leave the breaks, insets, visibility and overlap alone (§4.4)", (runner) => {
    const page = probe.grid(runner, 3, 3, "rule-break: intersection; rule-inset: 10px; rule-visibility-items: between; rule: 4px solid red", 5);
    probe.expect(probe.down(page, 90, RED), [[10, 70], [110, 170]], "first column gap");
    probe.expect(probe.down(page, 190, RED), [[10, 70]], "second column gap");
});

suite.test(["column-rule", "row-rule"], "break a list down into the lists of the longhands, which repeat on their own (§4.4, §4.8)", (runner) => {
    const measure = (css) => {
        // Seven columns of 20px: six gaps, with the widths and colors of their rules.
        const page = values.narrow(runner, 7, css);
        return Array.from({ length: 6 }, (unused, i) => {
            for (const color of [RED, GREEN, BLUE]) {
                const run = probe.across(page, 10, color).find(([start, end]) => start <= 30 + i * 40 && end >= 30 + i * 40);
                if (run !== undefined) {
                    return color + " " + (run[1] - run[0]);
                }
            }
            return "none";
        });
    };
    assert.deepEqual(measure("column-rule: 2px solid red, 4px solid green, 6px solid blue"),
        [RED + " 2", GREEN + " 4", BLUE + " 6", RED + " 2", GREEN + " 4", BLUE + " 6"], "three rules");
    assert.deepEqual(measure("column-rule: 2px solid red, repeat(2, 4px solid green)"),
        [RED + " 2", GREEN + " 4", GREEN + " 4", RED + " 2", GREEN + " 4", GREEN + " 4"], "a rule and a repeater");
    assert.deepEqual(measure("column-rule: repeat(auto, 2px solid red, 4px solid green); column-rule-width: repeat(auto, 6px, 8px, 10px)"),
        [RED + " 6", GREEN + " 8", RED + " 10", GREEN + " 6", RED + " 8", GREEN + " 10"], "three widths and two colors");
    assert.deepEqual(measure("column-rule: repeat(2, 2px solid red, 4px solid green); column-rule-style: solid, none, solid"),
        [RED + " 2", "none", RED + " 2", GREEN + " 4", "none", GREEN + " 4"], "three styles and four colors");
});

suite.test("column-rule-color", "repeats as in the examples of the repeat() notation (§4.5)", (runner) => {
    const eight = [GRAY, RED, BLUE, RED, BLUE, RED, BLUE, GRAY];
    values.sequence(runner, eight, SOLID + "column-rule-color: gray, red, blue, red, blue, red, blue, gray");
    values.sequence(runner, eight, SOLID + "column-rule-color: gray, repeat(3, red, blue), gray");
    values.sequence(runner, eight, SOLID + "column-rule-color: gray, repeat(auto, red, blue), gray");
    values.sequence(runner, [GRAY, RED, BLUE, RED, GRAY], SOLID + "column-rule-color: gray, repeat(auto, red, blue), gray");
    values.sequence(runner, [RED, BLUE, RED, BLUE], SOLID + "column-rule-color: red, blue");
});

suite.test("column-rule-color", "gives the leading values first and then the trailing ones in order (§4.6)", (runner) => {
    const at = (list, expected) => values.sequence(runner, expected, SOLID + "column-rule-color: " + list);
    at("red, blue, repeat(auto, green), gray", [RED, BLUE]);
    at("red, blue, repeat(auto, green), gray", [RED, BLUE, GRAY]);
    at("red, blue, repeat(auto, green), gray", [RED, BLUE, GREEN, GRAY]);
    at("red, repeat(auto, green), blue, gray", [RED, BLUE]);
    at("red, repeat(auto, green), blue, gray", [RED, BLUE, GRAY]);
    at("repeat(2, red), repeat(auto, green), blue", [RED, RED, GREEN, GREEN, BLUE]);
    at("red, blue, repeat(auto, green)", [RED]);
});

suite.test(["row-rule-color", "row-rule-style", "row-rule-width"], "assign their lists to the row gaps (§4.5, §4.6)", (runner) => {
    const page = (css) => probe.grid(runner, 1, 4, SOLID + "rule-color: red; " + css);
    const places = [[40, 90], [40, 190], [40, 290]];
    values.colors(page("row-rule-color: red, repeat(auto, green), blue"), places, [RED, GREEN, BLUE], "colors");
    values.colors(page("row-rule-style: solid, none"), places, [RED, WHITE, RED], "styles");
    values.colors(page("row-rule-width: 4px, 12px"), places.map(([x, y]) => [x, y + 5]), [WHITE, RED, WHITE], "widths");
    values.colors(page("row-rule: repeat(2, 4px solid blue), 4px solid green"), places, [BLUE, BLUE, GREEN], "shorthand");
    const both = probe.grid(runner, 3, 3, SOLID + "rule-color: red, blue");
    values.colors(both, [[90, 40], [190, 40], [40, 90], [40, 190]], [RED, BLUE, RED, BLUE], "the same list in both directions");
});

suite.test(["column-rule-color", "row-rule-color"], "count the gaps in the writing direction (§3, §4.6)", (runner) => {
    const list = SOLID + "rule-color: red, blue; ";
    values.colors(probe.grid(runner, 3, 1, "direction: rtl; " + list), [[190, 40], [90, 40]], [RED, BLUE], "grid");
    values.colors(probe.flex(runner, [80, 80, 80], "direction: rtl; width: 280px; " + list), [[190, 30], [90, 30]], [RED, BLUE], "flex");
    const columns = probe.render(runner, "a { height: 20px } g { display: block; width: 280px; column-count: 3; column-gap: 20px; direction: rtl; "
        + list + " }", "<a/><a/><a/>");
    values.colors(columns, [[190, 10], [90, 10]], [RED, BLUE], "columns");
    const vertical = (mode) => probe.grid(runner, 3, 3, "writing-mode: " + mode + "; height: 280px; " + list);
    values.colors(vertical("vertical-rl"), [[190, 40], [90, 40], [40, 90], [40, 190]], [RED, BLUE, RED, BLUE], "vertical-rl");
    values.colors(vertical("vertical-lr"), [[90, 40], [190, 40], [40, 90], [40, 190]], [RED, BLUE, RED, BLUE], "vertical-lr");
});

suite.test(["column-rule-color", "row-rule-color"], "go on from one line to the next in flex and multi-column boxes (§4.6)", (runner) => {
    const row = probe.flex(runner, [80, 80, 80, 80, 80, 80], "width: 280px; " + SOLID + "column-rule-color: red, blue, green");
    values.colors(row, [[90, 30], [190, 30], [90, 110], [190, 110]], [RED, BLUE, GREEN, RED], "flex lines of three items");
    const column = probe.flex(runner, [80, 80, 80, 80], "flex-direction: column; width: 180px; height: 140px; align-content: flex-start; "
        + SOLID + "row-rule-color: red, blue");
    values.colors(column, [[40, 70], [140, 70]], [RED, BLUE], "column flex container");
    const columns = probe.render(runner, "a { height: 20px } g { display: block; width: 180px; column-count: 2; column-height: 20px; column-wrap: wrap;"
        + " gap: 20px; " + SOLID + "column-rule-color: red, blue }", "<a/><a/><a/><a/>");
    values.colors(columns, [[90, 10], [90, 50]], [RED, BLUE], "rows of columns");
});

suite.test("column-rule-color", "gives each gap of a reversed flex container its own value (§4.6)", (runner) => {
    for (const css of ["flex-direction: row-reverse; width: 180px", "flex-wrap: wrap-reverse; width: 180px"]) {
        const page = probe.flex(runner, [80, 80, 80, 80], css + "; " + SOLID + "column-rule-color: red, blue");
        const found = [probe.at(page, 90, 30), probe.at(page, 90, 110)].map((color) => Color.hex(color)).sort();
        assert.deepEqual(found, [BLUE, RED], css);
    }
});

suite.test("column-rule-color", "counts collapsed gutters once, and not at all at the ends of the grid (§4.6)", (runner) => {
    const fitted = (content, extra) => probe.grid(runner, 4, 1, "grid-template-columns: repeat(auto-fit, 80px); " + SOLID + "column-rule-color: red, blue",
        content, extra);
    values.colors(fitted("<a/><b/>", "b { grid-column: 4 }"), [[90, 40], [190, 40], [290, 40]], [RED, WHITE, WHITE], "two empty tracks in the middle");
    values.colors(fitted("<a/><a/>", ""), [[90, 40], [190, 40], [290, 40]], [RED, WHITE, WHITE], "empty tracks at the end");
    const leading = fitted("<a/><b/>", "a { grid-column: 3 } b { grid-column: 4 }");
    values.colors(leading, [[90, 40], [190, 40], [290, 40]], [RED, WHITE, WHITE], "empty tracks at the start");
    const rows = probe.grid(runner, 1, 4, "height: 380px; grid-template-rows: repeat(auto-fit, 80px); " + SOLID + "row-rule-color: red, blue", "<a/><b/><c/>",
        "b { grid-row: 3 } c { grid-row: 4 }");
    values.colors(rows, [[40, 90], [40, 190], [40, 290]], [RED, BLUE, WHITE], "an empty row");
});

suite.test(["rule", "rule-visibility-items", "rule-overlap"], "are not inherited and take the CSS-wide keywords (§1.1, §3.4, §4)", (runner) => {
    const nested = (parent, css) => probe.render(runner, "g { display: block; " + parent + " } h { display: grid; width: 180px; "
        + "grid-template: 80px 80px / 80px 80px; gap: 20px; " + css + " }", "<h><a/><a/><a/></h>");
    const check = (parent, css, colors, message) => values.colors(nested(parent, css), [[90, 40], [40, 90], [90, 90], [90, 140]], colors, message);
    const rules = "rule-break: normal; " + COLUMN + ROW;
    check(rules, "", [WHITE, WHITE, WHITE, WHITE], "rule is not inherited");
    check(rules, "column-rule: inherit; row-rule: inherit", [RED, BLUE, BLUE, RED], "rule: inherit");
    check("rule-overlap: column-over-row", COLUMN + ROW, [RED, BLUE, BLUE, RED], "rule-overlap is not inherited");
    check("rule-overlap: column-over-row", COLUMN + ROW + "rule-overlap: inherit", [RED, BLUE, RED, RED], "rule-overlap: inherit");
    check("rule-visibility-items: between", COLUMN + ROW, [RED, BLUE, BLUE, RED], "rule-visibility-items is not inherited");
    check("rule-visibility-items: between", COLUMN + ROW + "rule-visibility-items: inherit", [RED, BLUE, WHITE, WHITE], "rule-visibility-items: inherit");
    for (const keyword of ["initial", "unset", "revert"]) {
        check("", COLUMN + ROW + "rule: " + keyword, [WHITE, WHITE, WHITE, WHITE], "rule: " + keyword);
        check("", COLUMN + ROW + "rule-overlap: column-over-row; rule-visibility-items: between; rule-overlap: " + keyword + "; rule-visibility-items: " + keyword,
            [RED, BLUE, BLUE, RED], "other properties: " + keyword);
    }
});
