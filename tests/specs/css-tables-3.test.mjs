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
import { Color } from "../support/Rendered.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const GRAY = "#808080";

class Tables {
    render(runner, css, xml = "<r><t><w><a/><b/></w><w><d/><e/></w></t></r>") {
        return runner.render({
            xml, css: "t { display: table } w { display: table-row } a, b, d, e { display: table-cell; width: 100px; height: 20px; padding: 0 }"
                + " a { background: " + RED + " } b { background: " + GREEN + " } d { background: " + BLUE + " } e { background: " + GRAY + " } " + css
        }).page();
    }

    places(page) {
        return [RED, GREEN, BLUE, GRAY].map((color) => {
            const box = page.box(color);
            return [Math.round(box.x), Math.round(box.y)];
        });
    }
}

const suite = new SpecSuite("css-tables-3");
const fixture = new Tables();

class Grid {
    // Tables Level 3 is marked as not ready for implementation, so the expected behaviour is that of CSS 2.2 chapter 17.
    page(runner, xml, css = "") {
        return runner.render({
            xml: "<r>" + xml + "</r>", css: "t { display: table } g { display: table-row-group } h { display: table-header-group } "
                + "f { display: table-footer-group } w { display: table-row } c, k { display: table-column } m { display: table-column-group } "
                + "a, b, d, e { display: table-cell } " + css
        }).page();
    }
}

const grid = new Grid();
const YELLOW = "#ffff00";

suite.test("display", "header groups come first, footer groups last, and only the first of each counts", (runner) => {
    const page = grid.page(runner, "<t><f><w><a>foot</a></w></f><g><w><a>body</a></w></g><h><w><a>head</a></w></h><h><w><a>other</a></w></h></t>");
    assert.deepEqual(page.strings(), ["head", "body", "other", "foot"]);
});

suite.test("display", "table-column and its children are not rendered", (runner) => {
    const page = grid.page(runner, "<t><c><a>hidden</a></c><m><w><a>gone</a></w></m><w><a>shown</a></w></t>");
    assert.deepEqual(page.strings(), ["shown"]);
});

suite.test("display", "missing table objects are generated around cells, rows and stray content", (runner) => {
    const colors = "a { width: 100px; height: 20px; background: " + RED + " } b { width: 100px; height: 20px; background: " + GREEN + " }";
    for (const xml of ["<a/><b/>", "<t><a/> <b/></t>", "<t><g><a/><b/></g></t>"]) {
        const page = grid.page(runner, xml, colors);
        assert.deepEqual([page.box(RED).x, page.box(GREEN).x], [0, 100], xml);
        Expect.near(page.box(GREEN).y, 0, xml + " in one row");
    }
    const rows = grid.page(runner, "<w><a/></w><w><b/></w>", colors);
    assert.deepEqual([rows.box(GREEN).x, rows.box(GREEN).y], [0, 20], "rows share an anonymous table");
    const stray = grid.page(runner, "<t><w>abc<a/></w></t>", colors);
    Expect.near(stray.box(RED).x, 36, "text in a row gets an anonymous cell");
    const inline = grid.page(runner, "xx<s><a>yy</a></s>zz");
    Expect.near(inline.find("yy").y, inline.find("xx").y, "an inline parent gets an inline table");
    Expect.near(inline.find("zz").y, inline.find("xx").y, "text after the inline table");
});

suite.test("display", "an inline-table takes part in the line, its baseline that of the table", (runner) => {
    const page = grid.page(runner, "one <i><w><a>two</a></w></i> three", "i { display: inline-table }");
    Expect.near(page.find("two").y, page.find("one").y, "baseline");
    Expect.near(page.find("three").x, 84, "as wide as its content");
});

suite.test("width", "an auto table shrinks to its content, centers with auto margins and takes percentages of its containing block", (runner) => {
    const css = (extra) => "t { background: " + YELLOW + "; " + extra + " }";
    const width = (extra) => grid.page(runner, "<t><w><a>abc</a><b>de</b></w></t>", css(extra)).box(YELLOW);
    Expect.box(width(""), { x: 0, width: 60 }, "shrink-wrapped");
    Expect.box(width("margin: 0 auto"), { x: 170, width: 60 }, "centered");
    Expect.box(width("width: 50%"), { width: 200 }, "percentage");
});

suite.test("background-color", "cells hide rows, rows hide row groups, then columns, column groups and the table", (runner) => {
    const xml = "<t><m><c/></m><g><w><a>x</a></w></g></t>";
    const layers = [["a", "#ff0000"], ["w", "#00ff00"], ["g", "#0000ff"], ["c", "#ff00ff"], ["m", "#00ffff"], ["t", YELLOW]];
    for (let top = 0; top < layers.length; top++) {
        const css = "a { width: 100px; height: 20px }" + layers.slice(top).map(([name, color]) => " " + name + " { background: " + color + " }").join("");
        Expect.color(grid.page(runner, xml, css).colorAt(60, 10), layers[top][1], layers[top][0] + " on top");
    }
});

suite.test("background-color", "the table shows through the border spacing and missing cells", (runner) => {
    const page = grid.page(runner, "<t><w><a/><b/></w><w><a/></w></t>", "t { border-spacing: 10px; background: " + YELLOW + " } w { background: " + RED
        + " } a, b { width: 100px; height: 20px }");
    Expect.color(page.colorAt(5, 20), YELLOW, "spacing");
    Expect.color(page.colorAt(170, 50), YELLOW, "missing cell");
    Expect.color(page.colorAt(60, 20), RED, "cell of the row");
});

suite.test("width", "percentages of a column refer to the table width", (runner) => {
    const page = grid.page(runner, "<t><c/><w><a>x</a><b>y</b></w></t>", "t { width: 200px } c { width: 25% }");
    Expect.near(page.find("y").x, 50, "second column");
});

suite.test("width", "an automatic table is at least as wide as the least width of its caption", (runner) => {
    const page = grid.page(runner, "<t><n>abcdefghij</n><w><a>x</a></w></t>", "n { display: table-caption } t { background: " + YELLOW + " }");
    Expect.near(page.box(YELLOW).width, 120, "caption");
});

suite.test("visibility", "values other than collapse have no effect on a column", (runner) => {
    const page = grid.page(runner, "<t><c/><w><a>x</a></w></t>", "c { visibility: hidden }");
    assert.deepEqual(page.strings(), ["x"]);
});

suite.test("border-style", "hidden borders of the example of section 17.6.2.1 leave the edges empty", (runner) => {
    const page = grid.page(runner, "<t><w><a/><b/></w><w><d/><e/></w></t>", "t { border-collapse: collapse; border: solid } "
        + "a, b, d, e { width: 100px; height: 40px } a { border-right: hidden; border-bottom: hidden; background: " + RED + " } "
        + "b { border: solid; background: " + BLUE + " } d { border: none; background: " + GRAY + " } e { border: solid }");
    const right = page.box(BLUE);
    const below = page.box(GRAY);
    Expect.color(page.colorAt(right.x - 1, right.y + 20), RED, "left of the hidden edge");
    Expect.color(page.colorAt(right.x + 1, right.y + 20), BLUE, "right of the hidden edge");
    Expect.color(page.colorAt(below.x + 50, below.y - 1), RED, "above the hidden edge");
    Expect.color(page.colorAt(below.x + 50, below.y + 1), GRAY, "below the hidden edge");
});

suite.test(["border-style", "border-collapse"], "inset is drawn as ridge and outset as groove when borders collapse", (runner) => {
    const paint = (style) => JSON.stringify(grid.page(runner, "<t><w><a/></w></t>", "t { border-collapse: collapse } a { width: 100px; height: 40px; "
        + "border: 8px " + style + " " + GRAY + " }").records.map((record) => [record.kind, Color.hex(record.color.rgb), record.visible ?? record.box]));
    assert.equal(paint("inset"), paint("ridge"), "inset");
    assert.equal(paint("outset"), paint("groove"), "outset");
});

suite.test("width", "on a column is the least width of the column", (runner) => {
    const page = grid.page(runner, "<t><c/><w><a>x</a><b>y</b></w></t>", "c { width: 150px }");
    Expect.near(page.find("y").x, 150, "second column");
});

suite.test("visibility", "collapse removes a column and narrows the table", (runner) => {
    const page = grid.page(runner, "<t><c/><k/><w><a/><b/></w></t>", "t { background: " + YELLOW + " } k { visibility: collapse } a { width: 100px; "
        + "height: 20px; background: " + RED + " } b { width: 100px; background: " + GREEN + " }");
    Expect.near(page.box(YELLOW).width, 100, "table width");
    assert.equal(page.has(GREEN), false, "cells of the column");
});

suite.test("visibility", "collapse removes a row and its space", (runner) => {
    for (const [name, xml] of [["w", "<t><w><a/></w><w><b/></w><w><d/></w></t>"], ["g", "<t><w><a/></w><g><w><b/></w></g><w><d/></w></t>"]]) {
        const page = grid.page(runner, xml, "a, b, d { width: 100px; height: 20px } a { background: " + RED + " } b { background: " + GREEN
            + " } d { background: " + BLUE + " } " + (name === "w" ? "w:nth-child(2)" : "g") + " { visibility: collapse }");
        assert.equal(page.has(GREEN), false, name + " hidden");
        Expect.near(page.box(BLUE).y, 20, name + " space given up");
    }
});

suite.test("height", "of a table or row is a minimum, and a cell height grows its row", (runner) => {
    const xml = "<t><w><a/></w><w><b/></w></t>";
    const at = (extra) => grid.page(runner, xml, "t { background: " + YELLOW + " } a { width: 100px; height: 20px; background: " + RED
        + " } b { height: 20px; background: " + GREEN + " } " + extra);
    Expect.near(at("t { height: 100px }").box(YELLOW).height, 100, "table height");
    Expect.near(at("t { height: 10px }").box(YELLOW).height, 40, "content needs more");
    Expect.near(at("w { height: 50px }").box(GREEN).y, 50, "row height");
    Expect.near(at("a { height: 60px }").box(GREEN).y, 60, "cell height");
});

suite.test("vertical-align", "places the cell content in the row, other values meaning baseline", (runner) => {
    const at = (value) => {
        const page = grid.page(runner, "<t><w><a>p</a><b>q</b></w></t>", "a { height: 60px; vertical-align: top } b { vertical-align: " + value + " }");
        return page.find("q").y - page.find("p").y;
    };
    Expect.near(at("top"), 0, "top");
    Expect.near(at("middle"), 20, "middle");
    Expect.near(at("bottom"), 40, "bottom");
    for (const value of ["sub", "super", "text-top", "text-bottom", "10px", "50%"]) {
        Expect.near(at(value), at("baseline"), value);
    }
});

suite.test("vertical-align", "baseline lines up the first lines of the cells", (runner) => {
    const page = grid.page(runner, "<t><w><a>big</a><b>small</b></w></t>", "a, b { vertical-align: baseline } a { font-size: 40px; line-height: 40px }");
    Expect.near(page.find("small").y, page.find("big").y, "same baseline");
});

suite.test("text-align", "aligns the content of a cell", (runner) => {
    const page = grid.page(runner, "<t><w><a>x</a></w></t>", "a { width: 100px; text-align: right }");
    Expect.near(page.find("x").x, 88, "right");
});

suite.test("table-layout", "fixed widens the table to its columns, and gives them the width left over", (runner) => {
    const at = (width) => grid.page(runner, "<t><c/><c/><w><a/><b/></w></t>", "t { width: " + width + "; table-layout: fixed; background: " + YELLOW
        + " } c { width: 100px } a { height: 20px; background: " + RED + " } b { background: " + GREEN + " }");
    Expect.near(at("150px").box(YELLOW).width, 200, "columns are wider");
    const wide = at("300px");
    Expect.near(wide.box(RED).width + wide.box(GREEN).width, 300, "extra distributed");
});

suite.test("table-layout", "auto takes the greater of the width and what the columns need", (runner) => {
    const at = (width) => grid.page(runner, "<t><w><a>abcdefghij</a></w></t>", "t { width: " + width + "; background: " + YELLOW + " }").box(YELLOW).width;
    Expect.near(at("50px"), 120, "content needs more");
    Expect.near(at("300px"), 300, "width");
});

suite.test("border-spacing", "adds to the table padding at the edges", (runner) => {
    const page = grid.page(runner, "<t><w><a/></w></t>", "t { border-spacing: 4px; padding: 10px } a { width: 100px; height: 20px; background: " + RED + " }");
    Expect.box(page.box(RED), { x: 14, y: 14 }, "first cell");
});

suite.test("border-collapse", "separate ignores the borders of rows, row groups and columns", (runner) => {
    const page = grid.page(runner, "<t><m><c/></m><g><w><a>x</a></w></g></t>", "w, g, c, m { border: 5px solid " + RED + " }");
    assert.equal(page.has(RED), false);
    assert.equal(page.strokes(RED).length, 0);
});

suite.test("empty-cells", "hide counts hidden cells as empty and takes an all-empty row out", (runner) => {
    const page = grid.page(runner, "<t><w><a>one</a></w><w><a/><b>ghost</b></w><w><a>two</a></w></t>",
        "t { empty-cells: hide; border-spacing: 4px } b { visibility: hidden }");
    Expect.near(page.find("two").y - page.find("one").y, 24, "one row height and one spacing");
});

suite.test("border-collapse", "the row width holds half of each outer border", (runner) => {
    const page = grid.page(runner, "<t><w><a>x</a><b>y</b></w></t>", "t { border-collapse: collapse; margin-left: 50px } "
        + "a, b { width: 100px; border: 10px solid " + BLUE + " }");
    Expect.near(page.find("x").x, 55, "half of the left border");
    Expect.near(page.find("y").x, 165, "a whole border between the cells");
});

suite.test("border-collapse", "styles rank double, solid, dashed, dotted, ridge, outset, groove, inset", (runner) => {
    const styles = ["double", "solid", "dashed", "dotted", "ridge", "outset", "groove", "inset"];
    for (let i = 0; i + 1 < styles.length; i++) {
        const page = grid.page(runner, "<t><w><a/><b/></w></t>", "t { border-collapse: collapse } a, b { width: 100px; height: 40px } a { border-right: 9px "
            + styles[i + 1] + " #00ffff } b { border-left: 9px " + styles[i] + " #ff00ff }");
        const painted = page.records.some((record) => (record.kind === "fill" || record.kind === "stroke") && record.color.rgb !== undefined
            && record.color.rgb[2] > 0.2 && record.color.rgb[0] < 0.2);
        assert.equal(painted, false, styles[i] + " wins over " + styles[i + 1]);
    }
});

suite.test(["border-collapse", "direction"], "between equal borders the one further up, and left or right by direction, wins", (runner) => {
    const at = (direction) => Color.hex(grid.page(runner, "<t><w><a/><b/></w></t>", "t { border-collapse: collapse; direction: " + direction
        + " } a, b { width: 100px; height: 40px; border: 10px solid } a { border-color: #ff00ff } b { border-color: #00ffff }").colorAt(110, 20));
    assert.equal(at("ltr"), "#ff00ff", "the first cell is the left one");
    assert.equal(at("rtl"), "#ff00ff", "the first cell is the right one");
    const rows = grid.page(runner, "<t><w><a/></w><w><b/></w></t>", "t { border-collapse: collapse } a, b { width: 100px; height: 40px; "
        + "border: 10px solid } a { border-color: #ff00ff } b { border-color: #00ffff }");
    Expect.color(rows.colorAt(50, 50), "#ff00ff", "upper cell");
});

suite.test("border-collapse", "separate keeps the spacing between cell borders and collapse removes it", (runner) => {
    assert.deepEqual(fixture.places(fixture.render(runner, "t { border-spacing: 4px; border-collapse: separate }")), [[4, 4], [108, 4], [4, 28], [108, 28]]);
    assert.deepEqual(fixture.places(fixture.render(runner, "t { border-spacing: 4px; border-collapse: collapse }")), [[0, 0], [100, 0], [0, 20], [100, 20]]);
    assert.deepEqual(fixture.places(fixture.render(runner, "t { border-spacing: 4px }")), [[4, 4], [108, 4], [4, 28], [108, 28]], "initial");
    assert.deepEqual(fixture.places(fixture.render(runner, "t { border-spacing: 4px; border-collapse: merge }")), [[4, 4], [108, 4], [4, 28], [108, 28]], "invalid");
    assert.deepEqual(fixture.places(fixture.render(runner, "r { border-collapse: collapse } t { border-spacing: 4px }")),
        [[0, 0], [100, 0], [0, 20], [100, 20]], "inherited");
});

suite.test("border-collapse", "adjoining borders are drawn once, the wider one winning", (runner) => {
    const page = fixture.render(runner, "t { border-collapse: collapse } a { border-right: 10px solid " + BLUE + " } b { border-left: 4px solid " + RED + " }",
        "<r><t><w><a/><b/></w></t></r>");
    // The 10px edge is centred on the grid line, so each cell loses half of it.
    Expect.color(page.colorAt(102, 10), BLUE, "right half");
    Expect.color(page.colorAt(108, 10), BLUE, "right of the grid line");
    Expect.color(page.colorAt(113, 10), GREEN, "past the border");
});

suite.test("border-collapse", "the most specific border wins: hidden, then width, then style, then the earlier cell", (runner) => {
    const drawn = (first, second) => {
        const page = fixture.render(runner, "t { border-collapse: collapse } a { border-right: " + first + " } b { border-left: " + second + " }",
            "<r><t><w><a/><b/></w></t></r>");
        return [page.has("#ff00ff"), page.has("#00ffff")];
    };
    assert.deepEqual(drawn("2px hidden #ff00ff", "10px solid #00ffff"), [false, false], "hidden suppresses the edge");
    assert.deepEqual(drawn("4px solid #ff00ff", "6px dotted #00ffff"), [false, true], "width before style");
    assert.deepEqual(drawn("9px solid #ff00ff", "9px double #00ffff"), [false, true], "double over solid");
    assert.deepEqual(drawn("6px dashed #ff00ff", "6px solid #00ffff"), [false, true], "solid over dashed");
    assert.deepEqual(drawn("6px solid #ff00ff", "6px solid #00ffff"), [true, false], "equal borders keep the first cell");
    assert.deepEqual(drawn("6px none #ff00ff", "1px inset #00ffff"), [false, true], "none loses");
});

suite.test("border-collapse", "a cell border is kept against an equal table border", (runner) => {
    const page = fixture.render(runner, "t { border-collapse: collapse; border: 4px solid #00ffff } a { border-left: 4px solid #ff00ff }",
        "<r><t><w><a/></w></t></r>");
    Expect.color(page.colorAt(2, 12), "#ff00ff", "left edge");
});

suite.test("border-collapse", "prefers cell, row, row group, column and table borders in that order", (runner) => {
    const winner = (first, second) => {
        const page = fixture.render(runner, "t { border-collapse: collapse } g { display: table-row-group } c { display: table-column } "
            + first + " { border-left: 6px solid #ff00ff } " + second + " { border-left: 6px solid #00ffff }",
            "<r><t><c/><g><w><a/></w></g></t></r>");
        return Color.hex(page.colorAt(1, 10));
    };
    // The order is CSS2 17.6.2.1: the collapsing section of Tables 3 is still a proposal.
    for (const [first, second] of [["a", "w"], ["w", "g"], ["g", "c"], ["c", "t"]]) {
        assert.equal(winner(first, second), "#ff00ff", first + " over " + second);
    }
});

suite.test("table-layout", "fixed takes widths from column elements before the first row", (runner) => {
    const page = fixture.render(runner, "t { width: 300px; border-spacing: 0; table-layout: fixed } c { display: table-column; width: 100px } "
        + "a { width: 50px } b { width: 200px }", "<r><t><c/><w><a/><b/></w></t></r>");
    Expect.near(page.box(RED).width, 100, "column width");
    Expect.near(page.box(GREEN).width, 200, "cell width");
});

suite.test("table-layout", "fixed mode needs a specified table width", (runner) => {
    const xml = "<r><t><w><a/><b/></w><w><d>abcdefghijklmnopqrst</d><e/></w></t></r>";
    const first = (width) => fixture.render(runner, "t { border-spacing: 0; table-layout: fixed; " + width + " } a, b, d, e { width: auto } a { width: 40px }",
        xml).box(RED).width;
    Expect.near(first("width: 50%"), 40, "percentage");
    assert.ok(first("width: auto") >= 240, "auto width is laid out in auto mode");
});

suite.test("border-collapse", "ignores the table padding and the cell radius", (runner) => {
    const css = (value) => "t { border-spacing: 0; padding: 10px; border-collapse: " + value + " } a { border-radius: 10px }";
    const collapsed = fixture.render(runner, css("collapse"));
    assert.deepEqual(fixture.places(collapsed)[1], [100, 0], "padding");
    Expect.color(collapsed.colorAt(0.5, 0.5), RED, "square corner");
    const separate = fixture.render(runner, css("separate"));
    assert.deepEqual(fixture.places(separate)[1], [110, 10], "separate keeps the padding");
    Expect.color(separate.colorAt(10.5, 10.5), "#ffffff", "separate keeps the radius");
});

suite.test("border-spacing", "is inherited", (runner) => {
    assert.deepEqual(fixture.places(fixture.render(runner, "r { border-spacing: 10px }")), [[10, 10], [120, 10], [10, 40], [120, 40]]);
});

suite.test("border-spacing", "one value for both directions or horizontal then vertical", (runner) => {
    const at = (value) => fixture.places(fixture.render(runner, "t { border-spacing: " + value + " }"));
    assert.deepEqual(at("10px"), [[10, 10], [120, 10], [10, 40], [120, 40]], "one");
    assert.deepEqual(at("10px 6px"), [[10, 6], [120, 6], [10, 32], [120, 32]], "two");
    assert.deepEqual(at("0"), [[0, 0], [100, 0], [0, 20], [100, 20]], "zero");
    assert.deepEqual(at("1em 0.5em"), [[20, 10], [140, 10], [20, 40], [140, 40]], "em");
    for (const value of ["-2px", "10%", "1px 2px 3px", "auto"]) {
        assert.deepEqual(at("10px; border-spacing: " + value), [[10, 10], [120, 10], [10, 40], [120, 40]], "invalid " + value);
    }
});

suite.test("caption-side", "top and bottom place the caption above or below the grid", (runner) => {
    const render = (value) => fixture.render(runner, "t { border-spacing: 0 } n { display: table-caption; height: 30px; background: " + GRAY + "; "
        + value + " }", "<r><t><n/><w><a/><b/></w></t></r>");
    for (const [value, captionY, cellY] of [["caption-side: top", 0, 30], ["", 0, 30], ["caption-side: bottom", 20, 0],
        ["caption-side: bottom; caption-side: left", 20, 0]]) {
        const page = render(value);
        Expect.box(page.box(GRAY), { x: 0, y: captionY, width: 200, height: 30 }, "caption " + value);
        Expect.near(page.box(RED).y, cellY, "cell " + value);
    }
    const inherited = fixture.render(runner, "t { border-spacing: 0; caption-side: bottom } n { display: table-caption; height: 30px; background: " + GRAY + " }",
        "<r><t><n/><w><a/><b/></w></t></r>");
    Expect.near(inherited.box(GRAY).y, 20, "inherited");
});

suite.test("empty-cells", "hide draws neither background nor border of an empty cell", (runner) => {
    const xml = "<r><t><w><a>x</a><b/></w></t></r>";
    const render = (value) => fixture.render(runner, "a, b { border: 2px solid " + BLUE + " } t { border-spacing: 4px; " + value + " }", xml);
    assert.equal(render("empty-cells: show").has(GREEN), true, "show");
    assert.equal(render("").has(GREEN), true, "initial");
    const hidden = render("empty-cells: hide");
    assert.equal(hidden.has(GREEN), false, "hidden background");
    assert.equal(hidden.has(RED), true, "cell with content stays");
    Expect.color(hidden.colorAt(120, 5), "#ffffff", "hidden border");
    assert.equal(render("empty-cells: hide; empty-cells: none").has(GREEN), false, "invalid value");
    assert.equal(render("empty-cells: hide; border-collapse: collapse").has(GREEN), true, "no effect in the collapsing model");
    const spaces = fixture.render(runner, "t { empty-cells: hide }", "<r><t><w><a>x</a><b>   </b></w></t></r>");
    assert.equal(spaces.has(GREEN), false, "collapsible white space leaves the cell empty");
});

suite.test("table-layout", "fixed takes column widths from the columns and first row", (runner) => {
    const xml = "<r><t><w><a/><b/></w><w><d>abcdefghijklmnopqrst</d><e/></w></t></r>";
    const widths = (value) => {
        const page = fixture.render(runner, "t { width: 200px; border-spacing: 0; " + value + " } a, b, d, e { width: auto } a { width: 40px }", xml);
        return [Math.round(page.box(RED).width), Math.round(page.box(GREEN).width)];
    };
    assert.deepEqual(widths("table-layout: fixed"), [40, 160], "fixed");
    const automatic = widths("table-layout: auto");
    // The unbreakable word of the second row is 240px wide, so the automatic layout cannot keep 40px.
    assert.ok(automatic[0] >= 240, "auto " + automatic[0]);
    assert.deepEqual(widths(""), automatic, "initial");
    assert.deepEqual(widths("table-layout: fixed; table-layout: none"), [40, 160], "invalid");
});

suite.test("table-layout", "fixed shares the width left among the columns without one", (runner) => {
    const page = fixture.render(runner, "t { width: 300px; border-spacing: 0; table-layout: fixed } a, b, d, e { width: auto }");
    Expect.near(page.box(RED).width, 150, "first");
    Expect.near(page.box(GREEN).width, 150, "second");
});
