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
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const GREEN = "#00ff00";

class Columns {
    render(runner, css, inner) {
        const content = inner ?? Array.from({ length: 10 }, (unused, i) => "<a>n" + i + "</a>").join("");
        return runner.render({ xml: "<r><c>" + content + "</c></r>", css: "c { display: block; width: 320px; column-gap: 20px } a { display: block } " + css }).page();
    }

    columns(page) {
        const found = new Map();
        for (const line of page.lines()) {
            for (const glyph of line.glyphs.filter((item) => item.text === "n")) {
                const x = Math.round(glyph.x);
                found.set(x, (found.get(x) ?? 0) + 1);
            }
        }
        return [...found.entries()].sort((first, second) => first[0] - second[0]);
    }
}

const suite = new SpecSuite("css-multicol-2");
const fixture = new Columns();

suite.test("column-count", "divides the content into that many balanced columns", (runner) => {
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-count: 2 }")), [[0, 5], [170, 5]], "two");
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-count: 3 }")), [[0, 4], [113, 4], [227, 2]], "three");
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-count: auto }")), [[0, 10]], "auto");
    for (const value of ["0", "-2", "2.5", "2px"]) {
        assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-count: 2; column-count: " + value + " }")), [[0, 5], [170, 5]], "invalid " + value);
    }
});

suite.test("column-width", "fits as many columns of at least that width as there is room for", (runner) => {
    // §3: N = floor((320 + 20) / (100 + 20)) = 2 columns of 150px.
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-width: 100px }")), [[0, 5], [170, 5]], "100px");
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-width: 90px }")), [[0, 4], [113, 4], [227, 2]], "90px");
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-width: 500px }")), [[0, 10]], "wider than the container");
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-width: 100px; column-width: 30% }")), [[0, 5], [170, 5]], "percentage is invalid");
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-width: auto }")), [[0, 10]], "auto");
});

suite.test(["column-width", "column-count"], "together the count is the most columns made", (runner) => {
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-width: 50px; column-count: 2 }")), [[0, 5], [170, 5]], "count limits");
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-width: 150px; column-count: 4 }")), [[0, 5], [170, 5]], "width limits");
});

suite.test("columns", "sets width and count in any order and resets the omitted one", (runner) => {
    const at = (css) => fixture.columns(fixture.render(runner, "c { " + css + " }"));
    assert.deepEqual(at("columns: 2"), [[0, 5], [170, 5]], "count");
    assert.deepEqual(at("columns: 90px"), [[0, 4], [113, 4], [227, 2]], "width");
    assert.deepEqual(at("columns: 2 50px"), [[0, 5], [170, 5]], "count width");
    assert.deepEqual(at("columns: 50px 2"), [[0, 5], [170, 5]], "width count");
    assert.deepEqual(at("column-count: 3; columns: 500px"), [[0, 10]], "count reset");
    assert.deepEqual(at("columns: auto auto"), [[0, 10]], "auto");
    assert.deepEqual(at("columns: 2; columns: 3 4"), [[0, 5], [170, 5]], "two counts are invalid");
});

suite.test("columns", "takes auto beside a count or a width", (runner) => {
    const at = (value) => fixture.columns(fixture.render(runner, "c { columns: " + value + " }"));
    for (const value of ["2 auto", "auto 2"]) {
        assert.deepEqual(at(value), [[0, 5], [170, 5]], value);
    }
    assert.deepEqual(at("auto 90px"), [[0, 4], [113, 4], [227, 2]], "auto width");
});

suite.test(["column-count", "column-span"], "makes a container whose child margins do not collapse with it", (runner) => {
    const page = fixture.render(runner, "c { column-count: 1; background: " + RED + " } a { margin-top: 10px; background: " + GREEN + " }", "<a>n0</a>");
    Expect.box(page.box(GREEN), { y: 10 }, "inside");
    Expect.box(page.box(RED), { y: 0 }, "container");
});

suite.test("column-span", "has no effect outside a multi-column container", (runner) => {
    const page = fixture.render(runner, "c { width: 320px } s { display: block; width: 50px; height: 10px; column-span: all; background: " + RED + " }",
        "<s/>");
    Expect.near(page.box(RED).width, 50, "width");
});

suite.test("column-fill", "balance evens the columns and auto fills them in turn", (runner) => {
    const at = (value) => fixture.columns(fixture.render(runner, "c { column-count: 2; height: 160px; column-fill: " + value + " }"));
    assert.deepEqual(at("balance"), [[0, 5], [170, 5]], "balance");
    assert.deepEqual(at("auto"), [[0, 8], [170, 2]], "auto");
    assert.deepEqual(at("balance-all"), [[0, 5], [170, 5]], "balance-all");
    assert.deepEqual(at("auto; column-fill: none"), [[0, 8], [170, 2]], "invalid value");
});

suite.test("column-span", "all spans every column and balances what comes before it", (runner) => {
    const content = "<a>n0</a><a>n1</a><a>n2</a><a>n3</a><s/><a>n4</a><a>n5</a>";
    const css = "c { column-count: 2 } s { display: block; height: 10px; background: " + RED + "; column-span: ";
    const all = fixture.render(runner, css + "all }", content);
    Expect.box(all.box(RED), { x: 0, y: 40, width: 320 }, "spanner");
    Expect.near(all.find("n2").x, 170, "second column before the spanner");
    Expect.near(all.find("n5").x, 170, "after the spanner");
    const none = fixture.render(runner, css + "none }", content);
    Expect.near(none.box(RED).width, 150, "none stays in a column");
    const invalid = fixture.render(runner, css + "all; column-span: both }", content);
    Expect.near(invalid.box(RED).width, 320, "invalid value");
});

suite.test("column-span", "an integer spans that many columns", (runner) => {
    const content = "<s/>" + Array.from({ length: 9 }, (unused, i) => "<a>n" + i + "</a>").join("");
    const page = fixture.render(runner, "c { column-count: 3; column-gap: 10px } s { display: block; height: 10px; column-span: 2; background: " + RED + " }", content);
    // Three columns of 100px with gaps of 10px: two columns and their gap are 210px.
    Expect.box(page.box(RED), { x: 0, width: 210 }, "span 2");
    const many = fixture.render(runner, "c { column-count: 2 } s { display: block; height: 10px; column-span: 5; background: " + RED + " }", content);
    Expect.box(many.box(RED), { x: 0, width: 320 }, "as many as the columns or more is all");
});

suite.test("column-span", "auto spans as many columns as the min-content size needs", (runner) => {
    const at = (width) => fixture.render(runner, "c { column-count: 3; column-gap: 10px } s { display: block; column-span: auto; background: " + RED
        + " } b { display: block; height: 10px; width: " + width + " }", "<s><b/></s>" + "<a>n0</a><a>n1</a><a>n2</a>").box(RED).width;
    Expect.near(at("50px"), 100, "narrower than a column does not span");
    Expect.near(at("150px"), 210, "two columns");
    Expect.near(at("250px"), 320, "all of them");
});

suite.test("column-span", "content before a spanner is balanced even when columns fill in turn", (runner) => {
    const content = "<a>n0</a><a>n1</a><a>n2</a><a>n3</a><s/><a>n4</a>";
    const page = fixture.render(runner, "c { column-count: 2; column-fill: auto; height: 300px } s { display: block; height: 10px; column-span: all }", content);
    Expect.near(page.find("n2").x, 170, "second column");
    Expect.near(page.find("n2").y, page.find("n0").y, "level with the first");
});

suite.test("column-fill", "balance evens only the last page of a paginated container", (runner) => {
    const content = Array.from({ length: 70 }, (unused, i) => "<a>n" + i + "</a>").join("");
    const last = (value) => fixture.columns(runner.render({
        xml: "<r><c>" + content + "</c></r>",
        css: "c { display: block; width: 320px; column-gap: 20px; column-count: 2; column-fill: " + value + " } a { display: block }"
    }).page(2));
    assert.deepEqual(last("balance"), [[0, 5], [170, 5]], "balance");
    assert.deepEqual(last("balance-all"), [[0, 5], [170, 5]], "balance-all");
    assert.deepEqual(last("auto"), [[0, 10]], "auto");
});

suite.test(["column-count", "column-width"], "use a normal gap of 1em and shrink a column that does not fit", (runner) => {
    Expect.near(fixture.render(runner, "c { column-count: 2; column-gap: normal }").find("n5").x, 170, "gap of 20px");
    Expect.near(fixture.render(runner, "c { column-count: 2; column-gap: normal; font-size: 10px }").find("n5").x, 165, "gap of 10px");
    const narrow = fixture.render(runner, "c { width: 80px; column-width: 100px } a { background: " + RED + " }", "<a>n0</a>");
    Expect.near(narrow.box(RED).width, 80, "narrower than asked");
});

suite.test("column-width", "widens or narrows to fill the room, as in the specification examples", (runner) => {
    const wide = fixture.render(runner, "c { width: 100px; column-width: 45px; column-gap: 0 }");
    assert.deepEqual(fixture.columns(wide), [[0, 5], [50, 5]], "two columns of 50px");
    const narrow = fixture.render(runner, "c { width: 40px; column-width: 45px; column-gap: 0 } a { background: " + RED + " }", "<a>n0</a>");
    Expect.near(narrow.box(RED).width, 40, "less room than the column width");
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-width: 0; column-count: 2 }")), [[0, 5], [170, 5]], "zero is valid");
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-width: 90px; column-width: -1px }")), [[0, 4], [113, 4], [227, 2]], "negative");
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { columns: 4.5em }")), [[0, 4], [113, 4], [227, 2]], "em");
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { column-count: 2; column-count: initial }")), [[0, 10]], "initial");
    assert.deepEqual(fixture.columns(fixture.render(runner, "c { display: grid; column-count: 2 }")), [[0, 10]], "not a block container");
});

suite.test("column-rule", "is drawn in the middle of the gap, as tall as the columns, without taking space", (runner) => {
    const page = fixture.render(runner, "c { column-count: 2; column-rule: 4px solid " + RED + " }");
    Expect.color(page.colorAt(160, 50), RED, "middle");
    Expect.color(page.colorAt(156, 50), "#ffffff", "left of it");
    Expect.color(page.colorAt(164, 50), "#ffffff", "right of it");
    Expect.color(page.colorAt(160, 99), RED, "to the end of the columns");
    Expect.color(page.colorAt(160, 102), "#ffffff", "not below them");
    const thick = fixture.render(runner, "c { column-count: 2; column-rule: 40px solid " + RED + " }");
    assert.deepEqual(fixture.columns(thick), [[0, 5], [170, 5]], "no space");
    const tall = fixture.render(runner, "c { column-count: 2; height: 160px; column-rule: 4px solid " + RED + " }");
    Expect.color(tall.colorAt(160, 150), RED, "the height of the container");
    const padded = fixture.render(runner, "c { column-count: 2; padding: 30px 0; column-rule: 4px solid " + RED + " }");
    Expect.color(padded.colorAt(160, 10), "#ffffff", "not in the padding");
    Expect.color(padded.colorAt(160, 80), RED, "between the content edges");
});

suite.test("column-rule", "lies under content that overlaps it and only between columns with content", (runner) => {
    const under = fixture.render(runner, "c { column-count: 2; column-rule: 40px solid " + RED + " } a { background: " + GREEN + " }");
    Expect.color(under.colorAt(145, 50), GREEN, "covered by the column");
    Expect.color(under.colorAt(165, 50), RED, "in the gap");
    const empty = fixture.render(runner, "c { column-count: 3; column-rule: 4px solid " + RED + " }", "<a>n0</a><a>n1</a>");
    Expect.color(empty.colorAt(103.5, 10), RED, "between two columns with content");
    Expect.color(empty.colorAt(216.5, 10), "#ffffff", "beside an empty column");
});

suite.test(["column-rule-width", "column-rule-style", "column-rule-color"], "take their initial values and grammars", (runner) => {
    const at = (css) => fixture.render(runner, "c { column-count: 2; " + css + " }");
    const initial = at("column-rule-style: solid");
    Expect.color(initial.colorAt(159, 50), "#000000", "medium is 3px, in the current color");
    Expect.color(initial.colorAt(162.5, 50), "#ffffff", "no wider");
    Expect.color(at("column-rule-style: solid; color: #0000ff").colorAt(160, 50), "#0000ff", "currentcolor");
    for (const value of ["none", "hidden"]) {
        Expect.color(at("column-rule: 10px solid red; column-rule-style: " + value).colorAt(160, 50), "#ffffff", value);
    }
    Expect.color(at("column-rule: 10px red").colorAt(160, 50), "#ffffff", "no style by default");
    Expect.color(at("column-rule-style: solid; column-rule-width: thick").colorAt(162, 50), "#000000", "thick is 5px");
    Expect.color(at("column-rule: 10px solid; column-rule-width: -2px").colorAt(156, 50), "#000000", "negative is invalid");
    const longhands = at("column-rule-width: 10px; column-rule-style: solid; column-rule-color: " + RED);
    Expect.color(longhands.colorAt(156, 50), RED, "longhands");
    const reset = at("column-rule-color: red; column-rule-width: 10px; column-rule: solid");
    Expect.color(reset.colorAt(160, 50), "#000000", "the shorthand resets the color");
    Expect.color(reset.colorAt(156, 50), "#ffffff", "and the width");
    const double = at("column-rule: 9px double " + RED);
    Expect.color(double.colorAt(157, 50), RED, "first line of double");
    Expect.color(double.colorAt(160, 50), "#ffffff", "space of double");
    Expect.color(double.colorAt(163, 50), RED, "second line of double");
    const same = at("column-rule: 35px solid #000000; column-gap: 35px");
    Expect.color(same.colorAt(143.5, 50), "#000000", "a rule as wide as the gap starts with it");
    Expect.color(same.colorAt(178.5, 50), "#ffffff", "and ends with it");
});

suite.test("column-rule-style", "reads inset and outset as in the collapsing border model", (runner) => {
    const samples = (style) => {
        const page = fixture.render(runner, "c { column-count: 2; column-rule: 10px " + style + " " + RED + " }");
        return [157, 163].map((x) => page.colorAt(x, 50));
    };
    assert.deepEqual(samples("inset"), samples("ridge"), "inset is ridge");
    assert.deepEqual(samples("outset"), samples("groove"), "outset is groove");
});

suite.test(["column-count", "column-width"], "make column boxes that contain their content", (runner) => {
    const percent = fixture.render(runner, "c { column-count: 2 } a { width: 100%; background: " + RED + " }", "<a>n0</a>");
    Expect.near(percent.box(RED).width, 150, "percentage of the column");
    const floated = fixture.render(runner, "c { column-count: 2 } f { float: right; width: 10px; height: 10px; background: " + RED + " }",
        "<f/><a>n0</a><a>n1</a><a>n2</a><a>n3</a>");
    Expect.near(floated.box(RED).x, 140, "a float stays in its column");
    const placed = fixture.render(runner, "c { column-count: 3; position: relative } i { position: absolute; top: 20px; left: 40px;"
        + " width: 10px; height: 10px; background: " + RED + " }", "<a>n0</a><a>n1</a><i/>");
    Expect.box(placed.box(RED), { x: 40, y: 20 }, "positioned by the container, not the column");
    const wide = fixture.render(runner, "c { column-count: 2 } a { width: 200px; background: " + RED + " }", "<a>n0</a>");
    Expect.near(wide.box(RED).width, 200, "overflow of a column is not clipped");
    const clipped = fixture.render(runner, "c { column-count: 2; overflow: hidden } a { width: 500px; background: " + RED + " }", "<a>n0</a>");
    Expect.near(clipped.box(RED).width, 320, "clipped by the container");
});

suite.test(["column-count", "column-width"], "order columns by the inline base direction and writing mode", (runner) => {
    const rtl = fixture.render(runner, "c { column-count: 2; direction: rtl }");
    assert.ok(rtl.find("n0").x >= 170, "first column on the right");
    assert.ok(rtl.find("n5").x < 150, "second on the left");
    const vertical = fixture.render(runner, "c { column-count: 2; writing-mode: vertical-rl; height: 320px } a { background: " + RED + " }",
        "<a>n0</a><a>n1</a><a>n2</a><a>n3</a>").boxes(RED);
    Expect.box(vertical[0], { y: 0, height: 150 }, "first column above");
    Expect.box(vertical[2], { y: 170, height: 150 }, "second column below");
});

suite.test("column-count", "nests", (runner) => {
    const page = fixture.render(runner, "c { column-count: 2; column-fill: auto; height: 200px } d { display: block; column-count: 2; column-gap: 10px }",
        "<d><a>n0</a><a>n1</a><a>n2</a><a>n3</a></d>");
    assert.deepEqual(fixture.columns(page), [[0, 2], [80, 2]], "inner columns");
});

suite.test("column-count", "adds columns when breaks or the height need more", (runner) => {
    const forced = runner.render({
        xml: "<r><c><a>n0</a><a>n1</a><a>n2</a></c></r>",
        css: "c { display: block; width: 320px; column-gap: 20px; column-count: 2 } a { display: block; break-after: column }"
    });
    assert.deepEqual(fixture.columns(forced.page(1)), [[0, 1], [170, 1]], "first page");
    assert.deepEqual(fixture.columns(forced.page(2)), [[0, 1]], "the extra column is on the next page");
    const short = fixture.render(runner, "c { width: 150px; column-count: 2; height: 40px; column-fill: auto }",
        "<a>n0</a><a>n1</a><a>n2</a><a>n3</a><a>n4</a><a>n5</a><a>n6</a><a>n7</a>");
    assert.deepEqual(fixture.columns(short), [[0, 2], [85, 2], [170, 2], [255, 2]], "columns added in the inline direction");
});

suite.test("column-fill", "balancing honours forced breaks, unbreakable content, orphans and widows", (runner) => {
    const forced = fixture.render(runner, "c { column-count: 2 } k { display: block; break-after: column }",
        "<a>n0</a><k>n1</k><a>n2</a><a>n3</a><a>n4</a><a>n5</a>");
    assert.deepEqual(fixture.columns(forced), [[0, 2], [170, 4]], "forced break");
    const figure = fixture.render(runner, "c { column-count: 3 } f { display: block; height: 100px; break-inside: avoid }",
        "<f/>" + Array.from({ length: 8 }, (unused, i) => "<a>n" + i + "</a>").join(""));
    assert.deepEqual(fixture.columns(figure), [[113, 5], [227, 3]], "the figure sets the height");
    const lines = "<a>n0&#10;n1&#10;n2&#10;n3&#10;n4&#10;n5</a>";
    const orphans = fixture.render(runner, "c { column-count: 2 } a { white-space: pre; orphans: 4 }", lines);
    assert.deepEqual(fixture.columns(orphans), [[0, 4], [170, 2]], "orphans");
    const widows = fixture.render(runner, "c { column-count: 2 } a { white-space: pre; widows: 4 }", lines);
    assert.deepEqual(fixture.columns(widows), [[0, 2], [170, 4]], "widows");
});

suite.test("column-span", "takes its spanner out of the columns", (runner) => {
    const css = "c { column-count: 2 } d { display: block } s { display: block; height: 10px; column-span: all; background: " + RED + " } ";
    const content = "<a>n0</a><a>n1</a><d><s/><a>n2</a></d>";
    Expect.near(fixture.render(runner, css, content).box(RED).width, 320, "deeper than a child");
    Expect.near(fixture.render(runner, css + "d { overflow: hidden }", content).box(RED).width, 150, "another formatting context");
    const turned = fixture.render(runner, css + "d { transform: rotate(90deg) }", "<a>n0</a><d><s/></d>").box(RED);
    Expect.box(turned, { width: 10, height: 150 }, "inside a transformed box");
    const half = fixture.render(runner, css + "d { width: 100px } s { width: 50% }", content);
    Expect.near(half.box(RED).width, 160, "the container is the containing block");
    const floated = fixture.render(runner, css + "s { float: left; width: 50px }", content);
    Expect.near(floated.box(RED).width, 50, "a float is not in flow");
    for (const value of ["0", "-1", "2.5"]) {
        Expect.near(fixture.render(runner, css + "s { column-span: " + value + " }", content).box(RED).width, 320, "invalid " + value);
    }
});

suite.test("column-span", "keeps the box of an ancestor above the spanner", (runner) => {
    const page = fixture.render(runner, "c { column-count: 3 } w { display: block; border: 2px solid; margin-top: 65px; padding-top: 20px }"
        + " s { display: block; height: 10px; column-span: all; background: " + RED + " }", "<w><s/><a>n0</a></w>");
    Expect.near(page.box(RED).y, 87, "margin, border and padding first");
});

suite.test("column-span", "spanners are formatting contexts whose margins collapse only between spanners", (runner) => {
    const css = "c { column-count: 2 } s { display: block; height: 10px; margin: 16px 0; column-span: all; background: " + RED + " } ";
    const two = fixture.render(runner, css, "<a>n0</a><a>n1</a><s/><s/>").boxes(RED);
    Expect.near(two[0].y, 36, "below the balanced line");
    Expect.near(two[1].y, 62, "one margin between spanners");
    const after = fixture.render(runner, css + "k { display: block; margin-top: 16px; background: " + GREEN + " }", "<a>n0</a><s/><k>n1</k>");
    Expect.near(after.box(GREEN).y, 78, "no collapsing with content in a column");
    const held = fixture.render(runner, "c { column-count: 2 } s { display: block; column-span: all; background: " + RED
        + " } f { float: left; width: 10px; height: 30px }", "<a>n0</a><s><f/></s>");
    Expect.near(held.box(RED).height, 30, "contains its float");
});

suite.test(["column-span", "column-rule"], "a spanner interrupts the rules", (runner) => {
    const page = fixture.render(runner, "c { column-count: 2; column-rule: 4px solid " + RED + " }"
        + " s { display: block; height: 10px; margin: 16px 0; column-span: all }", "<a>n0</a><a>n1</a><s/><a>n2</a><a>n3</a>");
    Expect.color(page.colorAt(160, 10), RED, "above");
    Expect.color(page.colorAt(160, 30), "#ffffff", "beside the spanner margin");
    Expect.color(page.colorAt(160, 72), RED, "below");
});

suite.test("column-width", "clamps the used value to a minimum of 1px", (runner) => {
    // §3: N = floor((320 + 20) / (1 + 20)) = 16 columns of 1.25px, one item in each of the first ten.
    const found = fixture.columns(fixture.render(runner, "c { column-width: 0 }"));
    assert.equal(found.length, 10, "one item in each column");
    Expect.near(found[9][0], 191.25, "tenth column", 1);
});

suite.test(["column-count", "column-width"], "apply to block containers but not to table wrapper boxes", (runner) => {
    const at = (display) => fixture.columns(fixture.render(runner, "c { display: " + display + "; column-count: 2 }"));
    assert.deepEqual(at("table"), [[0, 10]], "table");
    assert.deepEqual(at("table-cell"), [[0, 5], [170, 5]], "table cell");
    assert.deepEqual(at("inline-block"), [[0, 5], [170, 5]], "inline block");
});

suite.test("column-count", "adds overflow columns when max-height limits the column height", (runner) => {
    const page = fixture.render(runner, "c { width: 150px; column-count: 2; max-height: 40px }",
        "<a>n0</a><a>n1</a><a>n2</a><a>n3</a><a>n4</a><a>n5</a><a>n6</a><a>n7</a>");
    assert.deepEqual(fixture.columns(page), [[0, 2], [85, 2], [170, 2], [255, 2]], "in the inline direction");
});

suite.test("column-width", "is the inline size in a vertical writing mode, where rules lie across", (runner) => {
    const vertical = "c { writing-mode: vertical-rl; height: 320px; column-rule: 4px solid " + RED + "; ";
    const page = fixture.render(runner, vertical + "column-count: 2 }");
    Expect.color(page.colorAt(50, 160), RED, "middle of the gap");
    Expect.color(page.colorAt(50, 140), "#ffffff", "not in the column");
    const sized = fixture.render(runner, "c { writing-mode: vertical-rl; height: 320px; column-width: 100px } a { background: " + RED + " }", "<a>n0</a>");
    Expect.near(sized.box(RED).height, 150, "two columns down the page");
});

suite.test(["column-rule-width", "column-rule-style"], "draw thin and dashed rules", (runner) => {
    const thin = fixture.render(runner, "c { column-count: 2; column-rule: thin solid " + RED + " }");
    Expect.color(thin.colorAt(159.8, 50), RED, "thin is 1px");
    Expect.color(thin.colorAt(161.5, 50), "#ffffff", "no wider");
    for (const style of ["dashed", "dotted"]) {
        const page = fixture.render(runner, "c { column-count: 2; column-rule: 4px " + style + " " + RED + " }");
        const painted = new Set(Array.from({ length: 98 }, (unused, i) => page.colorAt(160, i + 1).join()));
        assert.ok(painted.size > 1, style + " leaves spaces");
    }
});

suite.test("column-count", "leaves the column boxes in the stacking context of the container", (runner) => {
    const page = fixture.render(runner, "c { column-count: 2; background: " + RED + " } k { display: block; position: relative; z-index: -1;"
        + " height: 20px; background: " + GREEN + " }", "<k/><a>n0</a>");
    Expect.color(page.colorAt(140, 5), RED, "a negative level goes behind the container background");
});

suite.test("column-span", "applies to in-flow block-level elements only", (runner) => {
    const css = "c { column-count: 2 } s { column-span: all; background: " + RED + " } ";
    const placed = fixture.render(runner, css + "s { position: absolute; width: 50px; height: 10px }", "<s/><a>n0</a>");
    Expect.near(placed.box(RED).width, 50, "absolutely positioned");
    const inline = fixture.render(runner, css, "<a>n0 <s>n1</s></a>");
    Expect.near(inline.box(RED).width, 24, "inline");
});

suite.test("column-span", "all establishes a formatting context even outside a multi-column container", (runner) => {
    const page = fixture.render(runner, "s { display: block; column-span: all; background: " + RED + " } f { float: left; width: 10px; height: 30px }",
        "<s><f/></s>");
    Expect.near(page.box(RED).height, 30, "contains its float");
});

suite.test("column-span", "auto takes the smallest number of columns larger than the min-content size", (runner) => {
    const at = (width) => fixture.render(runner, "c { column-count: 3; column-gap: 10px } s { display: block; column-span: auto; background: " + RED
        + " } b { display: block; height: 10px; width: " + width + " }", "<s><b/></s><a>n0</a><a>n1</a><a>n2</a>").box(RED).width;
    Expect.near(at("100px"), 210, "as wide as a column");
    Expect.near(at("210px"), 320, "as wide as two columns and their gap");
});

suite.test("column-span", "positioned descendants of a spanner skip the boxes between it and the container", (runner) => {
    const page = fixture.render(runner, "c { column-count: 2; position: relative } d { display: block; position: relative; margin-left: 30px }"
        + " s { display: block; height: 10px; column-span: all } i { position: absolute; left: 0; top: 50px; width: 10px; height: 10px; background: "
        + RED + " }", "<a>n0</a><d><s><i/></s></d>");
    Expect.box(page.box(RED), { x: 0, y: 50 }, "from the multi-column container");
});

suite.test("column-span", "margins of spanners collapse across an absolutely positioned box", (runner) => {
    const boxes = fixture.render(runner, "c { column-count: 2 } s { display: block; height: 10px; margin: 16px 0; column-span: all; background: "
        + RED + " } i { position: absolute }", "<a>n0</a><a>n1</a><s/><i/><s/>").boxes(RED);
    Expect.near(boxes[1].y - boxes[0].y, 26, "one margin");
});

suite.test("column-span", "spanners at the top of a page lose the first top margin only", (runner) => {
    const content = Array.from({ length: 60 }, (unused, i) => "<a>n" + i + "</a>").join("") + "<s/><s/><k>nk</k>";
    const page = runner.render({
        xml: "<r><c>" + content + "</c></r>",
        css: "c { display: block; width: 320px; column-gap: 20px; column-count: 2 } a { display: block }"
            + " s { display: block; height: 10px; margin: 16px 0; column-span: all; background: " + RED + " }"
            + " k { display: block; margin-top: 16px; background: " + GREEN + " }"
    }).page(2);
    const spanners = page.boxes(RED);
    Expect.near(spanners[0].y, 0, "truncated");
    Expect.near(spanners[1].y, 26, "collapsed margins");
    Expect.near(page.box(GREEN).y, 68, "no collapsing with the content of a column");
});

suite.test("::column", "paints nothing from properties it does not accept", (runner) => {
    const page = fixture.render(runner, "c { column-count: 2 } c::column { background: " + RED + " }");
    assert.equal(page.has(RED), false, "no background");
    assert.deepEqual(fixture.columns(page), [[0, 5], [170, 5]], "columns unchanged");
});
