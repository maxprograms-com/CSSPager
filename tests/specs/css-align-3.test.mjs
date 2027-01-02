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

class Alignment {
    constructor() {
        this.xml = "<r><c><a/><b/><d/></c></r>";
        this.items = "a { display: block; background: " + RED + " } b { display: block; background: " + GREEN
            + " } d { display: block; background: " + BLUE + " }";
    }

    render(runner, css, xml = this.xml) {
        return runner.render({ xml, css: this.items + " " + css }).page();
    }

    flexRow(runner, container, extra = "") {
        return this.render(runner, "c { display: flex; width: 200px; height: 100px; " + container + " } a, b, d { width: 40px; height: 20px } " + extra);
    }

    positions(page, axis) {
        return [RED, GREEN, BLUE].map((color) => page.box(color)[axis]);
    }

    expect(page, axis, expected, message) {
        this.positions(page, axis).forEach((value, i) => Expect.near(value, expected[i], message + " item " + (i + 1)));
    }
}

const suite = new SpecSuite("css-align-3");
const fixture = new Alignment();

for (const [value, expected] of [
    ["normal", [0, 40, 80]], ["start", [0, 40, 80]], ["flex-start", [0, 40, 80]], ["left", [0, 40, 80]],
    ["end", [80, 120, 160]], ["flex-end", [80, 120, 160]], ["right", [80, 120, 160]], ["center", [40, 80, 120]],
    ["space-between", [0, 80, 160]], ["space-around", [13.333, 80, 146.667]], ["space-evenly", [20, 80, 140]],
    ["stretch", [0, 40, 80]]
]) {
    suite.test("justify-content", value + " in a flex row", (runner) => {
        // §5.1.3 and §4: 200px of main size and three items of 40px leave 80px of free space.
        fixture.expect(fixture.flexRow(runner, "justify-content: " + value), "x", expected, value);
    });
}

suite.test("justify-content", "start follows the writing mode and flex-start the flex direction in row-reverse", (runner) => {
    const reverse = (value) => fixture.flexRow(runner, "flex-direction: row-reverse; justify-content: " + value);
    fixture.expect(reverse("flex-start"), "x", [160, 120, 80], "flex-start");
    fixture.expect(reverse("flex-end"), "x", [80, 40, 0], "flex-end");
    fixture.expect(reverse("start"), "x", [80, 40, 0], "start");
    fixture.expect(reverse("end"), "x", [160, 120, 80], "end");
});

suite.test("justify-content", "left and right behave as start when the main axis is not the inline axis", (runner) => {
    for (const value of ["left", "right"]) {
        const page = fixture.flexRow(runner, "flex-direction: column; justify-content: " + value);
        fixture.expect(page, "y", [0, 20, 40], value);
    }
});

suite.test("justify-content", "distribution falls back when there is one item or negative free space", (runner) => {
    const one = (value) => fixture.render(runner, "c { display: flex; width: 200px; justify-content: " + value + " } a { width: 40px; height: 20px }",
        "<r><c><a/></c></r>").box(RED).x;
    // §5.1: the fallback of space-between is safe flex-start, of space-around and space-evenly safe center.
    Expect.near(one("space-between"), 0, "space-between with one item");
    Expect.near(one("space-around"), 80, "space-around with one item");
    Expect.near(one("space-evenly"), 80, "space-evenly with one item");
    for (const value of ["space-between", "space-around", "space-evenly", "safe center", "safe end"]) {
        const page = fixture.flexRow(runner, "width: 100px; justify-content: " + value, "a, b, d { flex-shrink: 0 }");
        fixture.expect(page, "x", [0, 40, 80], value + " overflowing");
    }
    fixture.expect(fixture.flexRow(runner, "width: 100px; justify-content: unsafe center", "a, b, d { flex-shrink: 0 }"), "x", [-10, 30, 70], "unsafe center");
    fixture.expect(fixture.flexRow(runner, "width: 100px; justify-content: unsafe end", "a, b, d { flex-shrink: 0 }"), "x", [-20, 20, 60], "unsafe end");
});

suite.test("justify-content", "gaps are taken out of the free space before it is distributed", (runner) => {
    fixture.expect(fixture.flexRow(runner, "column-gap: 10px; justify-content: space-between"), "x", [0, 80, 160], "space-between");
    fixture.expect(fixture.flexRow(runner, "column-gap: 10px; justify-content: center"), "x", [30, 80, 130], "center");
});

suite.test("justify-content", "applies to grid tracks", (runner) => {
    const grid = (value) => fixture.render(runner, "c { display: grid; width: 200px; grid-template-columns: 40px 40px 40px; justify-content: "
        + value + " } a, b, d { height: 20px }");
    fixture.expect(grid("start"), "x", [0, 40, 80], "start");
    fixture.expect(grid("end"), "x", [80, 120, 160], "end");
    fixture.expect(grid("center"), "x", [40, 80, 120], "center");
    fixture.expect(grid("space-between"), "x", [0, 80, 160], "space-between");
    fixture.expect(grid("space-around"), "x", [13.333, 80, 146.667], "space-around");
    fixture.expect(grid("space-evenly"), "x", [20, 80, 140], "space-evenly");
});

suite.test("justify-content", "invalid values are ignored and the property is not inherited", (runner) => {
    for (const value of ["baseline", "self-start", "center safe", "space-between safe", "safe space-around", "middle"]) {
        fixture.expect(fixture.flexRow(runner, "justify-content: end; justify-content: " + value), "x", [80, 120, 160], value);
    }
    const nested = fixture.render(runner, "p { display: block; justify-content: end } c { display: flex; width: 200px } a, b, d { width: 40px; height: 20px }",
        "<r><p><c><a/><b/><d/></c></p></r>");
    fixture.expect(nested, "x", [0, 40, 80], "not inherited");
    const inherited = fixture.render(runner, "p { display: block; justify-content: end } c { display: flex; width: 200px; justify-content: inherit }"
        + " a, b, d { width: 40px; height: 20px }", "<r><p><c><a/><b/><d/></c></p></r>");
    fixture.expect(inherited, "x", [80, 120, 160], "inherit");
});

for (const [value, expected] of [
    ["normal", [0, 0, 100]], ["stretch", [0, 0, 100]], ["start", [0, 0, 20]], ["flex-start", [0, 0, 20]], ["end", [160, 160, 180]],
    ["flex-end", [160, 160, 180]], ["center", [80, 80, 100]], ["space-between", [0, 0, 180]], ["space-around", [40, 40, 140]],
    ["space-evenly", [53.333, 53.333, 126.667]]
]) {
    suite.test("align-content", value + " on the lines of a multi-line flex container", (runner) => {
        // §5.1.3: two flex lines of 20px in 200px of cross size leave 160px of free space.
        const page = fixture.render(runner, "c { display: flex; flex-wrap: wrap; width: 100px; height: 200px; align-content: " + value
            + "; align-items: flex-start } a, b, d { width: 50px; height: 20px }");
        fixture.expect(page, "y", expected, value);
    });
}

for (const [value, expected] of [
    ["normal", 0], ["start", 0], ["flex-start", 0], ["end", 160], ["flex-end", 160], ["center", 80], ["space-between", 0],
    ["space-around", 80], ["space-evenly", 80], ["stretch", 0]
]) {
    suite.test("align-content", value + " in a block container", (runner) => {
        // §5.1.1: in a block container the content is aligned as one subject.
        const page = fixture.render(runner, "c { display: block; height: 200px; align-content: " + value + " } a { height: 40px }", "<r><c><a/></c></r>");
        Expect.near(page.box(RED).y, expected, value);
    });
}

suite.test("align-content", "safe and unsafe on overflowing block content", (runner) => {
    const at = (value) => fixture.render(runner, "c { display: block; height: 100px; margin-top: 100px; align-content: " + value
        + " } a { height: 200px }", "<r><c><a/></c></r>").box(RED).y;
    Expect.near(at("unsafe center"), 50, "unsafe center");
    Expect.near(at("safe center"), 100, "safe center");
    Expect.near(at("unsafe end"), 0, "unsafe end");
    Expect.near(at("safe end"), 100, "safe end");
    Expect.near(at("space-around"), 100, "space-around falls back to safe center");
});

suite.test("align-content", "a value other than normal makes the block container establish a formatting context", (runner) => {
    const page = fixture.render(runner, "c { display: block; background: " + BLUE + "; align-content: start } a { height: 20px; margin-top: 10px }",
        "<r><c><a/></c></r>");
    Expect.box(page.box(BLUE), { y: 0, height: 30 }, "container");
    Expect.near(page.box(RED).y, 10, "child");
});

suite.test("align-content", "aligns the content of a table cell", (runner) => {
    for (const [value, expected] of [["start", 0], ["center", 40], ["end", 80]]) {
        const page = fixture.render(runner, "t { display: table; border-spacing: 0 } w { display: table-row } c { display: table-cell; height: 100px;"
            + " width: 100px; padding: 0; vertical-align: middle; align-content: " + value + " } a { height: 20px }", "<r><t><w><c><a/></c></w></t></r>");
        Expect.near(page.box(RED).y, expected, value);
    }
});

suite.test("align-content", "distributes grid rows", (runner) => {
    const rows = (value) => fixture.render(runner, "c { display: grid; width: 40px; height: 200px; grid-template-rows: 40px 40px 40px; align-content: "
        + value + " }");
    fixture.expect(rows("start"), "y", [0, 40, 80], "start");
    fixture.expect(rows("end"), "y", [80, 120, 160], "end");
    fixture.expect(rows("center"), "y", [40, 80, 120], "center");
    fixture.expect(rows("space-between"), "y", [0, 80, 160], "space-between");
    fixture.expect(rows("space-around"), "y", [13.333, 80, 146.667], "space-around");
    fixture.expect(rows("space-evenly"), "y", [20, 80, 140], "space-evenly");
});

suite.test("align-content", "baseline values align the content of table cells and grid items in a row", (runner) => {
    const xml = "<r><t><w><c><a>x</a></c><c><b>y</b></c></w></t></r>";
    const sizes = " a, b { display: block; background: none } a { font-size: 20px } b { font-size: 40px; line-height: 40px }";
    const table = fixture.render(runner, "t { display: table; border-spacing: 0 } w { display: table-row } c { display: table-cell; padding: 0;"
        + " vertical-align: top; align-content: first baseline }" + sizes, xml).find("x");
    const other = fixture.render(runner, "t { display: table; border-spacing: 0 } w { display: table-row } c { display: table-cell; padding: 0;"
        + " vertical-align: top; align-content: first baseline }" + sizes, xml).find("y");
    Expect.near(table.y, other.y, "table cells");
    const grid = fixture.render(runner, "w { display: grid; grid-template-columns: 100px 100px } c { align-content: baseline }" + sizes,
        "<r><w><c><a>x</a></c><c><b>y</b></c></w></r>");
    Expect.near(grid.find("x").y, grid.find("y").y, "grid items");
});

suite.test("justify-content", "normal stretches automatic grid tracks and other values do not", (runner) => {
    const width = (value) => fixture.render(runner, "c { display: grid; width: 200px; grid-template-columns: auto; justify-content: " + value
        + " } a { height: 20px }", "<r><c><a>abcd</a></c></r>").box(RED).width;
    Expect.near(width("normal"), 200, "normal");
    Expect.near(width("stretch"), 200, "stretch");
    for (const value of ["start", "center", "end", "space-between"]) {
        Expect.near(width(value), 48, value);
    }
});

suite.test("align-content", "left and right are not values", (runner) => {
    for (const value of ["left", "right", "self-end", "legacy"]) {
        const page = fixture.render(runner, "c { display: block; height: 200px; align-content: end; align-content: " + value + " } a { height: 40px }",
            "<r><c><a/></c></r>");
        Expect.near(page.box(RED).y, 160, value);
    }
});

for (const [value, y, height] of [
    ["flex-start", 0, 20], ["start", 0, 20], ["self-start", 0, 20], ["center", 40, 20], ["flex-end", 80, 20], ["end", 80, 20],
    ["self-end", 80, 20], ["baseline", 0, 20], ["first baseline", 0, 20], ["last baseline", 80, 20], ["baseline last", 80, 20]
]) {
    suite.test("align-items", value + " on flex items", (runner) => {
        // §7.2 and §6.2.4: the line has 100px of cross size and the items 20px.
        const page = fixture.flexRow(runner, "align-items: " + value);
        for (const color of [RED, GREEN, BLUE]) {
            Expect.box(page.box(color), { y, height }, value + " " + color);
        }
    });
}

suite.test("align-items", "normal and stretch stretch items with an automatic cross size, within min and max", (runner) => {
    for (const value of ["normal", "stretch"]) {
        const page = fixture.render(runner, "c { display: flex; width: 200px; height: 100px; align-items: " + value
            + " } a, b, d { width: 40px } b { max-height: 30px } d { height: 10px }");
        Expect.near(page.box(RED).height, 100, value);
        Expect.near(page.box(GREEN).height, 30, value + " max-height");
        Expect.near(page.box(BLUE).height, 10, value + " definite height");
    }
});

suite.test("align-items", "baseline aligns the first baselines and last baseline the last ones", (runner) => {
    const render = (value) => fixture.render(runner, "c { display: flex; width: 300px; height: 100px; align-items: " + value
        + " } a { font-size: 20px } b { font-size: 40px; line-height: 40px }", "<r><c><a>x</a><b>y</b></c></r>");
    const first = render("baseline");
    Expect.near(first.find("x").y, first.find("y").y, "first baselines");
    const last = render("last baseline");
    Expect.near(last.find("x").y, last.find("y").y, "last baselines");
    Expect.near(last.box(GREEN).y + last.box(GREEN).height, 100, "last baseline group falls back to safe self-end");
});

suite.test("align-items", "applies to grid items within their areas", (runner) => {
    for (const [value, y] of [["start", 0], ["center", 40], ["end", 80]]) {
        const page = fixture.render(runner, "c { display: grid; grid-template-columns: 40px 40px 40px; grid-template-rows: 100px; align-items: "
            + value + " } a, b, d { height: 20px }");
        fixture.expect(page, "y", [y, y, y], value);
    }
});

suite.test("align-items", "does not align the children of a block container", (runner) => {
    const page = fixture.render(runner, "c { display: block; height: 100px; align-items: end } a { height: 20px }", "<r><c><a/></c></r>");
    Expect.near(page.box(RED).y, 0, "block child");
});

suite.test("align-self", "overrides align-items and auto defers to it", (runner) => {
    const page = fixture.flexRow(runner, "align-items: center", "a { align-self: flex-start } b { align-self: flex-end } d { align-self: auto }");
    fixture.expect(page, "y", [0, 80, 40], "align-self");
});

suite.test("align-self", "every self-position on a flex item, and margins win over it", (runner) => {
    for (const [value, y] of [["start", 0], ["self-start", 0], ["flex-start", 0], ["center", 40], ["end", 80], ["self-end", 80], ["flex-end", 80]]) {
        Expect.near(fixture.flexRow(runner, "", "a { align-self: " + value + " }").box(RED).y, y, value);
    }
    Expect.near(fixture.flexRow(runner, "", "a { align-self: flex-start; margin-top: auto }").box(RED).y, 80, "auto margin");
});

suite.test("align-self", "safe and unsafe on an item taller than the line", (runner) => {
    const at = (value) => fixture.render(runner, "c { display: flex; height: 20px; margin-top: 50px } a { width: 40px; height: 60px; align-self: "
        + value + " }", "<r><c><a/></c></r>").box(RED).y;
    Expect.near(at("unsafe center"), 30, "unsafe center");
    Expect.near(at("safe center"), 50, "safe center");
    Expect.near(at("unsafe flex-end"), 10, "unsafe flex-end");
    Expect.near(at("safe flex-end"), 50, "safe flex-end");
});

suite.test("align-self", "aligns grid items and absolutely positioned boxes", (runner) => {
    for (const [value, y] of [["start", 0], ["center", 40], ["end", 80]]) {
        const grid = fixture.render(runner, "c { display: grid; grid-template-rows: 100px } a { height: 20px; align-self: " + value + " }", "<r><c><a/></c></r>");
        Expect.near(grid.box(RED).y, y, "grid " + value);
        const absolute = fixture.render(runner, "c { display: block; position: relative; height: 100px } a { position: absolute; top: 0; bottom: 0;"
            + " width: 20px; height: 20px; align-self: " + value + " }", "<r><c><a/></c></r>");
        Expect.near(absolute.box(RED).y, y, "absolute " + value);
    }
    const stretched = fixture.render(runner, "c { display: grid; grid-template-rows: 100px; align-items: start } a { align-self: stretch }", "<r><c><a/></c></r>");
    Expect.near(stretched.box(RED).height, 100, "stretch");
});

suite.test(["align-self", "justify-self"], "normal keeps the size of a grid item that has a natural size or a preferred ratio", (runner) => {
    const image = runner.render({
        xml: "<r><c><a/></c></r>",
        css: "c { display: grid; grid-template-columns: 100px; grid-template-rows: 100px } a { content: url(\"image.svg\") }",
        files: {
            "image.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"10\"><rect width=\"20\" height=\"10\" fill=\"#ff0000\"/></svg>"
        }
    }).page();
    Expect.box(image.box(RED), { x: 0, y: 0, width: 20, height: 10 }, "natural size");
    const ratio = fixture.render(runner, "c { display: grid; grid-template-columns: 100px; grid-template-rows: 100px } a { aspect-ratio: 2 / 1 }",
        "<r><c><a/></c></r>");
    Expect.box(ratio.box(RED), { width: 100, height: 50 }, "one axis stretches and the ratio gives the other");
});

suite.test("align-self", "does not apply to block-level boxes", (runner) => {
    const page = fixture.render(runner, "c { display: block; height: 100px } a { height: 20px; align-self: end }", "<r><c><a/></c></r>");
    Expect.near(page.box(RED).y, 0, "block child");
});

for (const [value, x, width] of [["start", 0, 40], ["left", 0, 40], ["center", 80, 40], ["end", 160, 40], ["right", 160, 40], ["self-end", 160, 40],
    ["self-start", 0, 40], ["flex-start", 0, 40], ["flex-end", 160, 40], ["baseline", 0, 40], ["last baseline", 160, 40]]) {
    suite.test("justify-self", value + " on a block-level box", (runner) => {
        const page = fixture.render(runner, "c { display: block; width: 200px } a { width: 40px; height: 20px; justify-self: " + value + " }",
            "<r><c><a/></c></r>");
        Expect.box(page.box(RED), { x, width }, value);
    });
    suite.test("justify-self", value + " on a grid item", (runner) => {
        const page = fixture.render(runner, "c { display: grid; grid-template-columns: 200px } a { width: 40px; height: 20px; justify-self: " + value + " }",
            "<r><c><a/></c></r>");
        Expect.box(page.box(RED), { x, width }, value);
    });
}

suite.test("justify-self", "a value other than normal or stretch sizes an automatic width as fit-content", (runner) => {
    const width = (value) => fixture.render(runner, "c { display: block; width: 200px } a { justify-self: " + value + " }", "<r><c><a>abcd</a></c></r>").box(RED);
    // Four Noto Sans Mono glyphs of 0.6em at 20px.
    Expect.box(width("center"), { x: 76, width: 48 }, "center");
    Expect.box(width("end"), { x: 152, width: 48 }, "end");
    Expect.box(width("normal"), { x: 0, width: 200 }, "normal");
    Expect.box(width("stretch"), { x: 0, width: 200 }, "stretch");
});

suite.test("justify-self", "auto margins take precedence", (runner) => {
    const page = fixture.render(runner, "c { display: block; width: 200px } a { width: 40px; height: 20px; justify-self: end; margin-right: auto }",
        "<r><c><a/></c></r>");
    Expect.near(page.box(RED).x, 0, "auto right margin");
});

suite.test("justify-self", "safe falls back to start when the box overflows", (runner) => {
    const at = (value) => fixture.render(runner, "c { display: block; width: 100px; margin-left: 100px } a { width: 200px; height: 20px; justify-self: "
        + value + " }", "<r><c><a/></c></r>").box(RED).x;
    Expect.near(at("unsafe center"), 50, "unsafe center");
    Expect.near(at("safe center"), 100, "safe center");
});

suite.test("justify-self", "aligns an absolutely positioned box between its insets", (runner) => {
    for (const [value, x] of [["start", 0], ["center", 80], ["end", 160]]) {
        const page = fixture.render(runner, "c { display: block; position: relative; width: 200px; height: 100px } a { position: absolute; left: 0;"
            + " right: 0; width: 40px; height: 20px; justify-self: " + value + " }", "<r><c><a/></c></r>");
        Expect.near(page.box(RED).x, x, value);
    }
});

suite.test("align-content", "without an overflow keyword is safe in a block container", (runner) => {
    const page = fixture.render(runner, "c { display: block; height: 100px; margin-top: 100px; align-content: center } a { height: 200px }",
        "<r><c><a/></c></r>");
    Expect.near(page.box(RED).y, 100, "default");
});

suite.test("align-content", "baseline falls back to start on a block box", (runner) => {
    for (const [value, y] of [["baseline", 0], ["first baseline", 0], ["last baseline", 160], ["baseline last", 160]]) {
        const page = fixture.render(runner, "c { display: block; height: 200px; align-content: " + value + " } a { height: 40px }", "<r><c><a/></c></r>");
        Expect.near(page.box(RED).y, y, value);
    }
});

suite.test(["justify-content", "align-self"], "without an overflow keyword is unsafe in flex and grid layout", (runner) => {
    fixture.expect(fixture.flexRow(runner, "width: 100px; justify-content: center", "a, b, d { flex-shrink: 0 }"), "x", [-10, 30, 70], "justify-content");
    for (const display of ["flex", "grid; grid-template-rows: 20px"]) {
        const page = fixture.render(runner, "c { display: " + display + "; height: 20px; margin-top: 50px } a { width: 40px; height: 60px; align-self: center }",
            "<r><c><a/></c></r>");
        Expect.near(page.box(RED).y, 30, display);
    }
});

suite.test("justify-content", "gives multi-column boxes their column width and aligns them", (runner) => {
    const at = (value) => fixture.render(runner, "c { display: block; width: 200px; column-width: 40px; column-count: 2; column-gap: 0; justify-content: "
        + value + " } a, b { height: 20px } a { break-after: column }", "<r><c><a/><b/></c></r>");
    for (const [value, first, second, width] of [["normal", 0, 100, 100], ["stretch", 0, 100, 100], ["start", 0, 40, 40], ["center", 60, 100, 40],
        ["end", 120, 160, 40], ["space-between", 0, 160, 40]]) {
        const page = at(value);
        Expect.box(page.box(RED), { x: first, width }, value + " first column");
        Expect.box(page.box(GREEN), { x: second, width }, value + " second column");
    }
});

suite.test("justify-self", "without unsafe keeps an absolute box inside the area of its containing block", (runner) => {
    const at = (value) => fixture.render(runner, "c { display: block; position: relative; width: 200px; height: 100px; margin-left: 100px }"
        + " a { position: absolute; left: 0; right: 150px; width: 100px; height: 20px; justify-self: " + value + " }", "<r><c><a/></c></r>").box(RED).x;
    // §4.4.1.2: the box covers its 50px inset area without leaving the containing block.
    Expect.near(at("center"), 100, "default");
    Expect.near(at("safe center"), 100, "safe");
    Expect.near(at("unsafe center"), 75, "unsafe");
});

suite.test("justify-self", "start follows the container and self-start the box itself", (runner) => {
    const at = (container, value) => fixture.render(runner, "c { display: grid; width: 200px; grid-template-columns: 200px; direction: " + container
        + " } a { width: 40px; height: 20px; direction: rtl; justify-self: " + value + " }", "<r><c><a/></c></r>").box(RED).x;
    Expect.near(at("ltr", "start"), 0, "start");
    Expect.near(at("ltr", "self-start"), 160, "self-start of a right to left box");
    Expect.near(at("ltr", "self-end"), 0, "self-end of a right to left box");
    Expect.near(at("rtl", "start"), 160, "start of a right to left container");
    Expect.near(at("rtl", "end"), 0, "end");
    Expect.near(at("rtl", "left"), 0, "left stays physical");
    Expect.near(at("rtl", "flex-start"), 160, "flex-start behaves as start outside flex layout");
});

suite.test(["justify-self", "align-self"], "normal and stretch fill the insets of an absolute box and other values shrink it", (runner) => {
    const box = (value) => fixture.render(runner, "c { display: block; position: relative; width: 200px; height: 100px } a { position: absolute;"
        + " left: 0; right: 0; top: 0; bottom: 0; justify-self: " + value + "; align-self: " + value + " }", "<r><c><a>abcd</a></c></r>").box(RED);
    for (const value of ["normal", "stretch"]) {
        Expect.box(box(value), { x: 0, y: 0, width: 200, height: 100 }, value);
    }
    Expect.box(box("center"), { x: 76, y: 40, width: 48, height: 20 }, "center");
});

suite.test("justify-self", "does not apply to floats or table cells and does nothing with one auto inset", (runner) => {
    const floated = fixture.render(runner, "c { display: block; width: 200px } a { float: left; width: 40px; height: 20px; justify-self: end }",
        "<r><c><a/></c></r>");
    Expect.near(floated.box(RED).x, 0, "float");
    const cell = fixture.render(runner, "t { display: table; border-spacing: 0; table-layout: fixed; width: 200px } w { display: table-row }"
        + " a { display: table-cell; padding: 0; height: 20px; justify-self: end }", "<r><t><w><a/></w></t></r>");
    Expect.box(cell.box(RED), { x: 0, width: 200 }, "table cell");
    const absolute = fixture.render(runner, "c { display: block; position: relative; width: 200px; height: 100px } a { position: absolute; left: 10px;"
        + " width: 40px; height: 20px; justify-self: end; align-self: end; top: 5px }", "<r><c><a/></c></r>");
    Expect.box(absolute.box(RED), { x: 10, y: 5 }, "one inset in each axis");
});

suite.test(["justify-self", "align-self"], "stretch leaves a definite size at the start", (runner) => {
    const page = fixture.render(runner, "c { display: grid; grid-template-columns: 200px; grid-template-rows: 100px } a { width: 40px; height: 20px;"
        + " justify-self: stretch; align-self: stretch }", "<r><c><a/></c></r>");
    Expect.box(page.box(RED), { x: 0, y: 0, width: 40, height: 20 }, "stretch");
});

suite.test("justify-self", "aligns a block that establishes a formatting context in the space beside a float", (runner) => {
    const page = fixture.render(runner, "c { display: block; width: 200px } a { float: left; width: 60px; height: 40px }"
        + " b { display: flow-root; width: 40px; height: 20px; justify-self: center }", "<r><c><a/><b/></c></r>");
    Expect.near(page.box(GREEN).x, 110, "center of the remaining 140px");
});

suite.test("justify-self", "is ignored by flex items", (runner) => {
    Expect.near(fixture.flexRow(runner, "", "a { justify-self: end }").box(RED).x, 0, "flex item");
});

suite.test("justify-items", "sets the default justify-self of block children and grid items", (runner) => {
    for (const [value, x] of [["start", 0], ["center", 80], ["end", 160], ["left", 0], ["right", 160], ["legacy right", 160], ["legacy center", 80]]) {
        const block = fixture.render(runner, "c { display: block; width: 200px; justify-items: " + value + " } a { width: 40px; height: 20px }",
            "<r><c><a/></c></r>");
        Expect.near(block.box(RED).x, x, "block " + value);
        const grid = fixture.render(runner, "c { display: grid; grid-template-columns: 200px; justify-items: " + value + " } a { width: 40px; height: 20px }",
            "<r><c><a/></c></r>");
        Expect.near(grid.box(RED).x, x, "grid " + value);
    }
});

suite.test("justify-items", "justify-self of the child overrides it", (runner) => {
    const page = fixture.render(runner, "c { display: block; width: 200px; justify-items: end } a { width: 40px; height: 20px; justify-self: center }"
        + " b { width: 40px; height: 20px; justify-self: auto }", "<r><c><a/><b/></c></r>");
    Expect.near(page.box(RED).x, 80, "own value");
    Expect.near(page.box(GREEN).x, 160, "auto");
});

suite.test("justify-items", "the legacy keyword is inherited by descendants and a plain value is not", (runner) => {
    const at = (value) => fixture.render(runner, "p { display: block; width: 200px; justify-items: " + value
        + " } c { display: block; width: 200px } a { width: 40px; height: 20px }", "<r><p><c><a/></c></p></r>").box(RED).x;
    // §7.1: the initial value legacy computes to the inherited value when that value holds the legacy keyword.
    // §6.1.1: without a width c would shrink to a and be aligned itself, which moves a in both cases.
    Expect.near(at("legacy center"), 80, "legacy center");
    Expect.near(at("center"), 0, "center");
});

suite.test("place-content", "sets align-content then justify-content, one value going to both", (runner) => {
    const render = (value) => fixture.render(runner, "c { display: flex; flex-wrap: wrap; width: 200px; height: 100px; align-items: flex-start;"
        + " place-content: " + value + " } a { width: 40px; height: 20px }", "<r><c><a/></c></r>").box(RED);
    Expect.box(render("center"), { x: 80, y: 40 }, "center");
    Expect.box(render("end start"), { x: 0, y: 80 }, "end start");
    Expect.box(render("start end"), { x: 160, y: 0 }, "start end");
    Expect.box(render("unsafe center safe end"), { x: 160, y: 40 }, "overflow keywords");
    Expect.box(render("space-evenly"), { x: 80, y: 40 }, "space-evenly");
    // §5.2: a lone baseline value gives justify-content start.
    Expect.box(render("baseline"), { x: 0 }, "baseline");
});

suite.test("place-content", "an invalid value leaves both longhands", (runner) => {
    for (const value of ["left", "center center center", "end baseline"]) {
        const page = fixture.render(runner, "c { display: flex; flex-wrap: wrap; width: 200px; height: 100px; align-items: flex-start;"
            + " place-content: center; place-content: " + value + " } a { width: 40px; height: 20px }", "<r><c><a/></c></r>");
        Expect.box(page.box(RED), { x: 80, y: 40 }, value);
    }
});

suite.test("place-items", "sets align-items then justify-items, one value going to both", (runner) => {
    const render = (value) => fixture.render(runner, "c { display: grid; grid-template-columns: 200px; grid-template-rows: 100px; place-items: "
        + value + " } a { width: 40px; height: 20px }", "<r><c><a/></c></r>").box(RED);
    Expect.box(render("center"), { x: 80, y: 40 }, "center");
    Expect.box(render("end start"), { x: 0, y: 80 }, "end start");
    Expect.box(render("start end"), { x: 160, y: 0 }, "start end");
    Expect.box(render("end legacy right"), { x: 160, y: 80 }, "legacy");
});

suite.test("justify-content", "follows the direction with start and end while left and right stay physical", (runner) => {
    const flex = (value) => fixture.flexRow(runner, "direction: rtl; justify-content: " + value);
    fixture.expect(flex("start"), "x", [160, 120, 80], "start");
    fixture.expect(flex("end"), "x", [80, 40, 0], "end");
    fixture.expect(flex("left"), "x", [80, 40, 0], "left");
    fixture.expect(flex("right"), "x", [160, 120, 80], "right");
    const grid = (value) => fixture.render(runner, "c { display: grid; direction: rtl; width: 200px; grid-template-columns: 40px 40px 40px;"
        + " justify-content: " + value + " } a, b, d { height: 20px }");
    for (const value of ["start", "flex-start", "right"]) {
        fixture.expect(grid(value), "x", [160, 120, 80], "grid " + value);
    }
    for (const value of ["end", "flex-end", "left"]) {
        fixture.expect(grid(value), "x", [80, 40, 0], "grid " + value);
    }
});

suite.test(["justify-content", "align-content"], "align in the axes of a vertical writing mode, left and right being line-left and line-right", (runner) => {
    const flex = (css) => fixture.render(runner, "c { display: flex; writing-mode: vertical-rl; width: 100px; height: 200px; " + css
        + " } a, b, d { width: 20px; height: 40px }");
    fixture.expect(flex("justify-content: start"), "y", [0, 40, 80], "start");
    fixture.expect(flex("justify-content: end"), "y", [80, 120, 160], "end");
    fixture.expect(flex("justify-content: left"), "y", [0, 40, 80], "left");
    fixture.expect(flex("justify-content: right"), "y", [80, 120, 160], "right");
    fixture.expect(flex("direction: rtl; justify-content: start"), "y", [160, 120, 80], "start right to left");
    fixture.expect(flex("direction: rtl; justify-content: left"), "y", [80, 40, 0], "left right to left");
    for (const [value, x] of [["start", 160], ["center", 80], ["end", 0]]) {
        const block = fixture.render(runner, "c { display: block; writing-mode: vertical-rl; width: 200px; height: 100px; align-content: " + value
            + " } a { width: 40px; height: 100px }", "<r><c><a/></c></r>");
        Expect.near(block.box(RED).x, x, "block " + value);
    }
});

suite.test("justify-content", "has no effect on a block container and keeps grid gutters and collapsed tracks in the distribution", (runner) => {
    const block = fixture.render(runner, "c { display: block; width: 200px; justify-content: center } a { width: 40px; height: 20px }",
        "<r><c><a/></c></r>");
    Expect.near(block.box(RED).x, 0, "block container");
    const fitted = fixture.render(runner, "c { display: grid; width: 200px; grid-template-columns: repeat(auto-fit, 40px); column-gap: 10px;"
        + " justify-content: space-between } a, b { height: 20px }", "<r><c><a/><b/></c></r>");
    Expect.near(fitted.box(RED).x, 0, "first track");
    Expect.near(fitted.box(GREEN).x, 160, "one space for the collapsed gutters");
    const overflowing = fixture.render(runner, "c { display: grid; width: 100px; margin-left: 100px; grid-template-columns: 40px 40px 40px;"
        + " justify-content: center } a, b, d { height: 20px }");
    fixture.expect(overflowing, "x", [90, 130, 170], "overflowing grid tracks align as specified");
});

suite.test("justify-content", "follows the main axis of a reversed column", (runner) => {
    const column = (value) => fixture.render(runner, "c { display: flex; flex-direction: column-reverse; height: 200px; justify-content: " + value
        + " } a, b, d { height: 20px }");
    fixture.expect(column("flex-start"), "y", [180, 160, 140], "flex-start");
    fixture.expect(column("start"), "y", [40, 20, 0], "start");
});

suite.test("justify-content", "distributes the columns of a multicol container, and not those without a column width", (runner) => {
    const spread = (value) => fixture.render(runner, "c { display: block; width: 200px; column-width: 40px; column-count: 2; column-gap: 0;"
        + " justify-content: " + value + " } a, b { height: 20px } a { break-after: column }", "<r><c><a/><b/></c></r>");
    for (const [value, first, second] of [["space-around", 30, 130], ["space-evenly", 40, 120]]) {
        const page = spread(value);
        Expect.box(page.box(RED), { x: first, width: 40 }, value + " first column");
        Expect.box(page.box(GREEN), { x: second, width: 40 }, value + " second column");
    }
    const counted = fixture.render(runner, "c { display: block; width: 200px; column-count: 2; column-gap: 10px; justify-content: end }"
        + " a, b { height: 20px } a { break-after: column }", "<r><c><a/><b/></c></r>");
    Expect.box(counted.box(RED), { x: 0, width: 95 }, "column count only");
    Expect.box(counted.box(GREEN), { x: 105, width: 95 }, "column count only, second column");
});

suite.test("align-content", "aligns the columns of a multicol container as one unit", (runner) => {
    for (const [value, y] of [["normal", 0], ["start", 0], ["center", 90], ["end", 180], ["space-between", 0], ["space-around", 90],
        ["space-evenly", 90], ["stretch", 0]]) {
        const page = fixture.render(runner, "c { display: block; width: 200px; height: 200px; column-count: 2; column-gap: 0; align-content: "
            + value + " } a, b { height: 20px } a { break-after: column }", "<r><c><a/><b/></c></r>");
        Expect.near(page.box(RED).y, y, value + " first column");
        Expect.near(page.box(GREEN).y, y, value + " second column");
    }
});

suite.test("align-content", "normal in a table cell follows vertical-align", (runner) => {
    const table = "t { display: table; border-spacing: 0 } w { display: table-row } c { display: table-cell; padding: 0; width: 100px;";
    for (const [value, y] of [["top", 0], ["middle", 40], ["bottom", 80]]) {
        const page = fixture.render(runner, table + " height: 100px; vertical-align: " + value + "; align-content: normal } a { height: 20px }",
            "<r><t><w><c><a/></c></w></t></r>");
        Expect.near(page.box(RED).y, y, value);
    }
    const shared = fixture.render(runner, table + " vertical-align: baseline } a, b { display: block; background: none }"
        + " b { font-size: 40px; line-height: 40px }", "<r><t><w><c><a>x</a></c><c><b>y</b></c></w></t></r>");
    Expect.near(shared.find("x").y, shared.find("y").y, "baseline");
});

suite.test("align-content", "stretch adds the same space to every automatic row and flex line", (runner) => {
    for (const display of ["grid; grid-template-rows: auto auto", "flex; flex-wrap: wrap"]) {
        const page = fixture.render(runner, "c { display: " + display + "; width: 100px; height: 200px } a, b { width: 100px }"
            + " p { display: block; height: 20px } q { display: block; height: 40px }", "<r><c><a><p/></a><b><q/></b></c></r>");
        Expect.box(page.box(RED), { y: 0, height: 90 }, display);
        Expect.box(page.box(GREEN), { y: 90, height: 110 }, display);
    }
});

suite.test("align-content", "keeps the row gaps in the free space of a grid", (runner) => {
    const rows = (value) => fixture.render(runner, "c { display: grid; width: 40px; height: 200px; row-gap: 10px;"
        + " grid-template-rows: 40px 40px 40px; align-content: " + value + " }");
    fixture.expect(rows("space-between"), "y", [0, 80, 160], "space-between");
    fixture.expect(rows("center"), "y", [30, 80, 130], "center");
});

suite.test("align-content", "has no effect on a single-line flex container and packs overflowing lines as asked", (runner) => {
    const single = fixture.render(runner, "c { display: flex; height: 100px; align-content: end; align-items: flex-start }"
        + " a { width: 40px; height: 20px }", "<r><c><a/></c></r>");
    Expect.near(single.box(RED).y, 0, "nowrap");
    const lines = (value) => fixture.render(runner, "c { display: flex; flex-wrap: wrap; width: 100px; height: 30px; margin-top: 50px;"
        + " align-content: " + value + " } a, b, d { width: 100px; height: 20px }");
    fixture.expect(lines("center"), "y", [35, 55, 75], "center");
    fixture.expect(lines("safe center"), "y", [50, 70, 90], "safe center");
    fixture.expect(lines("space-between"), "y", [50, 70, 90], "space-between falls back to safe flex-start");
    fixture.expect(lines("space-evenly"), "y", [50, 70, 90], "space-evenly falls back to safe center");
});

suite.test("align-content", "without an overflow keyword is unsafe in a scroll container", (runner) => {
    const clipped = (value) => fixture.render(runner, "c { display: block; overflow: hidden; height: 100px; margin-top: 100px; align-content: "
        + value + " } a, b { height: 100px }", "<r><c><a/><b/></c></r>");
    const centered = clipped("center");
    Expect.color(centered.colorAt(10, 125), RED, "upper half");
    Expect.color(centered.colorAt(10, 175), GREEN, "lower half");
    Expect.color(clipped("safe center").colorAt(10, 175), RED, "safe");
});

suite.test(["align-items", "align-self"], "flex-start follows the cross axis and start the writing mode in a reversed wrap", (runner) => {
    for (const [value, y] of [["flex-start", 80], ["flex-end", 0], ["start", 0], ["end", 80], ["self-start", 0], ["self-end", 80]]) {
        const page = fixture.flexRow(runner, "flex-wrap: wrap-reverse; align-items: " + value);
        Expect.near(page.box(RED).y, y, value);
    }
});

suite.test(["align-items", "align-self", "align-content", "justify-self", "justify-items"], "ignore values outside their grammar", (runner) => {
    const block = "c { display: block; width: 200px; height: 200px } a { width: 40px; height: 40px } ";
    const xml = "<r><c><a/></c></r>";
    const at = (css) => fixture.render(runner, block + css, xml).box(RED);
    for (const value of ["left", "right", "auto", "center safe", "safe baseline", "safe stretch", "safe space-between", "safe normal",
        "first last baseline", "self-start"]) {
        Expect.near(at("c { align-content: end; align-content: " + value + " }").y, 160, "align-content " + value);
    }
    for (const value of ["left", "right", "auto", "center safe", "safe normal", "safe stretch", "safe baseline", "space-between", "legacy"]) {
        Expect.near(fixture.flexRow(runner, "align-items: flex-end; align-items: " + value).box(RED).y, 80, "align-items " + value);
    }
    for (const value of ["left", "right", "legacy", "space-around", "safe auto", "safe stretch", "safe baseline", "center safe"]) {
        Expect.near(fixture.flexRow(runner, "", "a { align-self: flex-end; align-self: " + value + " }").box(RED).y, 80, "align-self " + value);
    }
    Expect.near(fixture.flexRow(runner, "", "a { align-self: flex-end; align-self: safe normal }").box(RED).y, 0, "safe normal");
    for (const value of ["legacy", "space-between", "safe auto", "safe stretch", "safe baseline", "center safe"]) {
        Expect.near(at("a { justify-self: end; justify-self: " + value + " }").x, 160, "justify-self " + value);
    }
    for (const value of ["auto", "space-around", "safe stretch", "safe legacy", "legacy start", "center safe"]) {
        Expect.near(at("c { justify-items: end; justify-items: " + value + " }").x, 160, "justify-items " + value);
    }
});

suite.test("justify-self", "aligns the margin box", (runner) => {
    for (const [value, x] of [["end", 150], ["center", 90]]) {
        const page = fixture.render(runner, "c { display: block; width: 200px } a { width: 40px; height: 20px; margin: 0 10px 0 30px;"
            + " justify-self: " + value + " }", "<r><c><a/></c></r>");
        Expect.near(page.box(RED).x, x, value);
    }
});

suite.test("justify-self", "shrinks an automatic table to its content before aligning it", (runner) => {
    const page = fixture.render(runner, "c { display: block; width: 200px } t { display: table; border-spacing: 0; justify-self: center }"
        + " w { display: table-row } a { display: table-cell; padding: 0 }", "<r><c><t><w><a>abcd</a></w></t></c></r>");
    Expect.box(page.box(RED), { x: 76, width: 48 }, "table");
});

suite.test("justify-self", "stretch respects minimum and maximum widths and yields to an auto margin", (runner) => {
    const item = (css) => fixture.render(runner, "c { display: grid; grid-template-columns: 200px } a { justify-self: stretch; " + css + " }",
        "<r><c><a>abcd</a></c></r>").box(RED);
    Expect.box(item("max-width: 50px"), { x: 0, width: 50 }, "max-width");
    Expect.box(item("min-width: 300px"), { x: 0, width: 300 }, "min-width");
    Expect.box(item("margin-left: auto"), { x: 152, width: 48 }, "auto margin");
});

suite.test("justify-items", "leaves anonymous block boxes where they are", (runner) => {
    const page = fixture.render(runner, "c { display: block; width: 200px; justify-items: end } a { width: 40px; height: 20px }",
        "<r><c>xy<a/></c></r>");
    Expect.near(page.find("xy").x, 0, "anonymous box");
    Expect.near(page.box(RED).x, 160, "element box");
});

suite.test("justify-items", "legacy alone takes the inherited legacy value and may follow the position", (runner) => {
    const at = (outer, inner) => fixture.render(runner, "p { display: block; width: 200px; justify-items: " + outer + " } c { display: block; width: 200px;"
        + " justify-items: " + inner + " } a { width: 40px; height: 20px }", "<r><p><c><a/></c></p></r>").box(RED).x;
    Expect.near(at("legacy center", "legacy"), 80, "inherited");
    Expect.near(at("right legacy", "legacy"), 160, "position before the keyword");
    Expect.near(at("end", "legacy"), 0, "no legacy value to inherit");
});

suite.test("justify-items", "has no effect on flex items", (runner) => {
    fixture.expect(fixture.flexRow(runner, "justify-items: end"), "x", [0, 40, 80], "flex container");
});

suite.test("align-self", "does not apply to floats or table cells", (runner) => {
    const floated = fixture.render(runner, "c { display: block; height: 100px } a { float: left; width: 40px; height: 20px; align-self: end }",
        "<r><c><a/></c></r>");
    Expect.near(floated.box(RED).y, 0, "float");
    const cell = fixture.render(runner, "t { display: table; border-spacing: 0 } w { display: table-row; height: 100px }"
        + " a { display: table-cell; padding: 0; width: 40px; vertical-align: top; align-self: end }", "<r><t><w><a/></w></t></r>");
    Expect.box(cell.box(RED), { y: 0, height: 100 }, "table cell");
});

suite.test(["justify-self", "align-self"], "start-align an absolute box that does not fit its overflow limit", (runner) => {
    const across = fixture.render(runner, "c { display: block; position: relative; width: 200px; height: 100px; margin-left: 100px }"
        + " a { position: absolute; left: 0; right: 150px; width: 300px; height: 20px; justify-self: center }", "<r><c><a/></c></r>");
    Expect.near(across.box(RED).x, 100, "inline axis");
    const down = (css) => fixture.render(runner, "c { display: block; position: relative; width: 200px; height: 100px; margin-top: 100px }"
        + " a { position: absolute; top: 0; bottom: 70px; width: 20px; " + css + " }", "<r><c><a/></c></r>").box(RED).y;
    Expect.near(down("height: 60px; align-self: center"), 100, "covers its insets");
    Expect.near(down("height: 60px; align-self: unsafe center"), 85, "unsafe");
    Expect.near(down("height: 200px; align-self: center"), 100, "does not fit");
});

suite.test(["justify-self", "align-self"], "stretch a replaced absolute box, which normal leaves at its natural size", (runner) => {
    const image = (value) => runner.render({
        xml: "<r><c><a/></c></r>",
        css: "c { display: block; position: relative; width: 200px; height: 100px } a { position: absolute; top: 0; right: 0; bottom: 0;"
            + " left: 0; content: url(\"image.svg\"); justify-self: " + value + "; align-self: " + value + " }",
        files: {
            "image.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"10\" preserveAspectRatio=\"none\">"
                + "<rect width=\"20\" height=\"10\" fill=\"#ff0000\"/></svg>"
        }
    }).page().box(RED);
    Expect.box(image("normal"), { x: 0, y: 0, width: 20, height: 10 }, "normal");
    Expect.box(image("stretch"), { x: 0, y: 0, width: 200, height: 100 }, "stretch");
});

suite.test(["justify-self", "align-self"], "align an absolute box without insets in its static-position rectangle", (runner) => {
    const block = (css, content = "") => fixture.render(runner, "c { display: block; position: relative; width: 200px; height: 100px; " + css,
        "<r><c><a>" + content + "</a></c></r>").box(RED);
    Expect.near(block("} a { position: absolute; width: 40px; height: 20px; justify-self: center }").x, 80, "center");
    Expect.box(block("} a { position: absolute; justify-self: end }", "abcd"), { x: 152, width: 48 }, "shrunk and at the end");
    Expect.near(block("justify-items: end } a { position: absolute; width: 40px; height: 20px }").x, 160, "justify-items of the parent");
    Expect.near(block("justify-items: end } a { position: absolute; left: 0; right: 0; width: 40px; height: 20px }").x, 0,
        "auto is normal for the actual position");
    const flex = fixture.render(runner, "c { display: flex; position: relative; width: 200px; height: 100px; justify-content: center }"
        + " a { position: absolute; width: 40px; height: 20px; align-self: center }", "<r><c><a/></c></r>");
    Expect.box(flex.box(RED), { x: 80, y: 40 }, "flex container");
    const grid = fixture.render(runner, "c { display: grid; position: relative; grid-template-columns: 100px 100px; grid-template-rows: 100px }"
        + " a { position: absolute; grid-column: 2; grid-row: 1; width: 40px; height: 20px; justify-self: end; align-self: end }",
    "<r><c><a/></c></r>");
    Expect.box(grid.box(RED), { x: 160, y: 80 }, "grid area");
});

suite.test("align-items", "synthesizes the baseline of a box without text from its border edge", (runner) => {
    for (const display of ["flex", "grid; grid-template-columns: 40px 40px"]) {
        const page = fixture.render(runner, "c { display: " + display + "; height: 100px; align-items: baseline } a { width: 40px; height: 30px }"
            + " b { background: none }", "<r><c><a/><b>y</b></c></r>");
        Expect.near(page.find("y").y, page.box(RED).y + 30, display);
    }
});

suite.test("align-items", "takes the baselines from the first or last line of nested blocks", (runner) => {
    const styles = " p { display: block } a, b { background: none }";
    const first = fixture.render(runner, "c { display: flex; align-items: baseline } a p { margin-top: 30px }" + styles,
        "<r><c><a><p>x</p></a><b><p>y</p></b></c></r>");
    Expect.near(first.find("x").y, first.find("y").y, "first");
    const last = fixture.render(runner, "c { display: flex; align-items: last baseline }" + styles,
        "<r><c><a><p>x</p><p>u</p></a><b><p>y</p></b></c></r>");
    Expect.near(last.find("u").y, last.find("y").y, "last");
});

suite.test("align-self", "first and last baseline boxes make separate groups", (runner) => {
    const page = fixture.render(runner, "c { display: flex; width: 200px; height: 100px } a { width: 40px; height: 20px; align-self: baseline }"
        + " b { width: 40px; height: 20px; align-self: last baseline }", "<r><c><a>x</a><b>y</b></c></r>");
    Expect.near(page.box(RED).y, 0, "first group");
    Expect.near(page.box(GREEN).y, 80, "last group");
});

suite.test("align-content", "shares baselines among flex items and among the last lines of table cells", (runner) => {
    const flex = fixture.render(runner, "c { display: flex } a, b { display: block; background: none; align-content: baseline }"
        + " b { font-size: 40px; line-height: 40px }", "<r><c><a>x</a><b>y</b></c></r>");
    Expect.near(flex.find("x").y, flex.find("y").y, "flex items");
    const table = fixture.render(runner, "t { display: table; border-spacing: 0 } w { display: table-row } c { display: table-cell; padding: 0;"
        + " vertical-align: top; align-content: last baseline } p { display: block }", "<r><t><w><c><p>x</p><p>u</p></c><c><p>y</p></c></w></t></r>");
    Expect.near(table.find("u").y, table.find("y").y, "table cells");
});

suite.test("align-content", "a grid item whose self-alignment does not keep its start edge takes no part in baseline alignment", (runner) => {
    const y = (value) => fixture.render(runner, "c { display: grid; grid-template-columns: 100px 100px; grid-template-rows: 100px }"
        + " a { font-size: 40px; line-height: 40px; align-content: baseline; background: none }"
        + " b { height: 60px; align-self: end; background: none; align-content: " + value + " }", "<r><c><a>x</a><b>y</b></c></r>").find("y").y;
    Expect.near(y("baseline"), y("start"), "fallback alignment");
});

suite.test("place-self", "sets align-self then justify-self, one value going to both", (runner) => {
    const render = (value) => fixture.render(runner, "c { display: grid; grid-template-columns: 200px; grid-template-rows: 100px; place-items: start }"
        + " a { width: 40px; height: 20px; place-self: " + value + " }", "<r><c><a/></c></r>").box(RED);
    Expect.box(render("center"), { x: 80, y: 40 }, "center");
    Expect.box(render("end center"), { x: 80, y: 80 }, "end center");
    Expect.box(render("auto end"), { x: 160, y: 0 }, "auto end");
    Expect.box(render("left"), { x: 0, y: 0 }, "left is not an align-self value, so nothing is set");
});

suite.test(["align-items", "align-self", "align-content"], "take the CSS-wide keywords and are not inherited without them", (runner) => {
    for (const keyword of ["initial", "unset", "revert", "revert-layer"]) {
        const items = fixture.flexRow(runner, "align-items: end", "c { align-items: " + keyword + " }");
        Expect.near(items.box(RED).y, 0, "align-items " + keyword);
    }
    Expect.near(fixture.flexRow(runner, "align-self: end").box(RED).y, 0, "align-self is not inherited");
    Expect.near(fixture.flexRow(runner, "align-self: end", "a { align-self: inherit }").box(RED).y, 80, "align-self inherit");
    const content = (value) => fixture.render(runner, "p { display: block; align-content: end } c { display: block; height: 200px; " + value
        + " } a { height: 40px }", "<r><p><c><a/></c></p></r>").box(RED).y;
    Expect.near(content(""), 0, "align-content is not inherited");
    Expect.near(content("align-content: inherit"), 160, "align-content inherit");
});

suite.test("align-content", "does not apply to ::first-line", (runner) => {
    const page = fixture.render(runner, "c { display: block; height: 100px } c::first-line { align-content: end }", "<r><c>x</c></r>");
    const plain = fixture.render(runner, "c { display: block; height: 100px }", "<r><c>x</c></r>");
    Expect.near(page.find("x").y, plain.find("x").y, "text at the start");
});

suite.test(["align-items", "align-self"], "work across the inline axis in a column flex container", (runner) => {
    const column = (css) => fixture.render(runner, "c { display: flex; flex-direction: column; width: 200px; " + css + " } a { width: 40px; height: 20px }",
        "<r><c><a/></c></r>").box(RED).x;
    for (const [value, x] of [["start", 0], ["flex-start", 0], ["self-start", 0], ["center", 80], ["end", 160], ["flex-end", 160], ["self-end", 160]]) {
        Expect.near(column("align-items: " + value), x, "align-items " + value);
        Expect.near(column("} a { align-self: " + value), x, "align-self " + value);
    }
    Expect.near(column("direction: rtl; align-items: start"), 160, "right to left container");
    Expect.near(column("align-items: self-start } a { direction: rtl"), 160, "self-start of a right to left item");
    Expect.near(column("align-items: start } a { direction: rtl"), 0, "start of the container");
});

suite.test("justify-content", "left and right are physical in a column flex container with a vertical writing mode", (runner) => {
    const column = (value) => fixture.render(runner, "c { display: flex; flex-direction: column; writing-mode: vertical-rl; width: 200px; height: 100px;"
        + " justify-content: " + value + " } a, b, d { width: 40px; height: 20px }");
    fixture.expect(column("start"), "x", [160, 120, 80], "start");
    fixture.expect(column("left"), "x", [80, 40, 0], "left");
    fixture.expect(column("right"), "x", [160, 120, 80], "right");
});

suite.test(["justify-self", "align-self"], "follow the axes of a vertical container, left and right being line-left and line-right", (runner) => {
    const item = (css) => fixture.render(runner, "c { display: grid; writing-mode: vertical-rl; width: 200px; height: 100px; grid-template-columns: 100px;"
        + " grid-template-rows: 200px } a { width: 40px; height: 20px; " + css + " }", "<r><c><a/></c></r>").box(RED);
    for (const [value, y] of [["start", 0], ["center", 40], ["end", 80], ["left", 0], ["right", 80]]) {
        Expect.near(item("justify-self: " + value).y, y, "justify-self " + value);
    }
    for (const [value, x] of [["start", 160], ["center", 80], ["end", 0]]) {
        Expect.near(item("align-self: " + value).x, x, "align-self " + value);
    }
    for (const [value, y] of [["start", 80], ["end", 0], ["left", 0], ["right", 80]]) {
        Expect.near(item("justify-self: " + value + " } c { direction: rtl").y, y, "right to left " + value);
    }
    const block = fixture.render(runner, "c { display: block; writing-mode: vertical-rl; width: 200px; height: 100px } a { width: 40px; height: 20px;"
        + " justify-self: end }", "<r><c><a/></c></r>");
    Expect.box(block.box(RED), { x: 160, y: 80 }, "block-level box");
});

suite.test(["justify-self", "align-self"], "self-start is the start side of an orthogonal item in the axis of the property", (runner) => {
    const item = (container, css) => fixture.render(runner, "c { display: grid; width: 200px; height: 100px; " + container + " } a { width: 40px;"
        + " height: 20px; " + css + " }", "<r><c><a/></c></r>").box(RED);
    const horizontal = "grid-template-columns: 200px; grid-template-rows: 100px";
    Expect.near(item(horizontal, "writing-mode: vertical-rl; justify-self: self-start").x, 160, "block start of vertical-rl");
    Expect.near(item(horizontal, "writing-mode: vertical-rl; justify-self: self-end").x, 0, "block end of vertical-rl");
    Expect.near(item(horizontal, "writing-mode: vertical-lr; justify-self: self-start").x, 0, "block start of vertical-lr");
    Expect.near(item(horizontal, "writing-mode: vertical-rl; justify-self: start").x, 0, "start of the container");
    Expect.near(item(horizontal, "writing-mode: vertical-rl; direction: rtl; align-self: self-start").y, 80, "inline start of a right to left vertical item");
    const vertical = "writing-mode: vertical-rl; grid-template-columns: 100px; grid-template-rows: 200px";
    Expect.near(item(vertical, "writing-mode: horizontal-tb; align-self: self-start").x, 0, "inline start of a horizontal item");
    Expect.near(item(vertical, "writing-mode: horizontal-tb; align-self: start").x, 160, "start of a vertical container");
});

suite.test(["align-self", "align-content"], "content distribution comes before baseline self-alignment", (runner) => {
    const page = fixture.render(runner, "c { display: flex; align-items: baseline } a { height: 60px; align-content: end }", "<r><c><a>x</a><b>y</b></c></r>");
    Expect.near(page.box(RED).y, 0, "item with its content at the end");
    Expect.near(page.box(GREEN).y, 40, "item moved down to the shared baseline");
    Expect.near(page.find("y").y, page.find("x").y, "baselines");
});

suite.test(["align-self", "align-content"], "baseline self-alignment places normal and baseline content at the start or the end", (runner) => {
    const y = (css) => fixture.render(runner, "c { display: flex; height: 100px } a { height: 60px; " + css + " }", "<r><c><a>x</a></c></r>").find("x").y;
    const start = y("align-self: start; align-content: start");
    const end = y("align-self: end; align-content: end");
    Expect.near(end - start, 80, "reference positions");
    for (const content of ["normal", "baseline", "last baseline"]) {
        Expect.near(y("align-self: baseline; align-content: " + content), start, "first baseline, content " + content);
        Expect.near(y("align-self: last baseline; align-content: " + content), end, "last baseline, content " + content);
    }
});

suite.test(["align-self", "justify-self", "align-content"], "the fallback of last baseline is safe", (runner) => {
    const xml = "<r><c><a/></c></r>";
    const content = fixture.render(runner, "c { display: block; height: 100px; margin-top: 100px; align-content: last baseline } a { height: 200px }", xml);
    Expect.near(content.box(RED).y, 100, "align-content");
    const item = fixture.render(runner, "c { display: flex; height: 20px; margin-top: 50px } a { width: 40px; height: 60px; align-self: last baseline }", xml);
    Expect.near(item.box(RED).y, 50, "align-self");
    const across = fixture.render(runner, "c { display: grid; width: 100px; margin-left: 100px; grid-template-columns: 100px } a { width: 200px;"
        + " height: 20px; justify-self: last baseline }", xml);
    Expect.near(across.box(RED).x, 100, "justify-self");
});

suite.test("align-items", "safe and unsafe centering of the example of a column flexbox", (runner) => {
    const menu = (value) => fixture.render(runner, "c { display: flex; flex-direction: column; width: 60px; margin-left: 100px; align-items: " + value + " }",
        "<r><c><a>abc</a><b>abcdefgh</b><d>abcd</d></c></r>");
    fixture.expect(menu("safe center"), "x", [112, 100, 106], "safe");
    fixture.expect(menu("unsafe center"), "x", [112, 82, 106], "unsafe");
});

suite.test("justify-content", "safe alignment of overflowing items goes to the main-start edge of a reversed row", (runner) => {
    const reverse = (value) => fixture.flexRow(runner, "width: 100px; margin-left: 100px; flex-direction: row-reverse; justify-content: " + value,
        "a, b, d { flex-shrink: 0 }");
    for (const value of ["safe center", "safe end", "safe flex-end", "space-between", "space-around", "space-evenly"]) {
        fixture.expect(reverse(value), "x", [160, 120, 80], value);
    }
    fixture.expect(reverse("unsafe center"), "x", [170, 130, 90], "unsafe center");
});

suite.test(["justify-content", "align-content"], "safe and unsafe on overflowing grid tracks", (runner) => {
    const columns = (value) => fixture.render(runner, "c { display: grid; width: 100px; margin-left: 100px; grid-template-columns: 40px 40px 40px;"
        + " justify-content: " + value + " } a, b, d { height: 20px }");
    const rows = (value) => fixture.render(runner, "c { display: grid; width: 40px; height: 100px; margin-top: 100px; grid-template-rows: 40px 40px 40px;"
        + " align-content: " + value + " }");
    for (const [value, first] of [["safe center", 100], ["safe end", 100], ["space-between", 100], ["space-around", 100], ["space-evenly", 100],
        ["unsafe center", 90], ["center", 90], ["unsafe end", 80], ["end", 80]]) {
        const expected = [first, first + 40, first + 80];
        fixture.expect(columns(value), "x", expected, "columns " + value);
        fixture.expect(rows(value), "y", expected, "rows " + value);
    }
});

suite.test(["justify-content", "align-content"], "distribution over a single grid track uses the fallback alignment", (runner) => {
    for (const [value, x, y] of [["space-between", 0, 0], ["space-around", 80, 40], ["space-evenly", 80, 40]]) {
        const page = fixture.render(runner, "c { display: grid; width: 200px; height: 100px; grid-template: 20px / 40px; place-content: " + value + " }",
            "<r><c><a/></c></r>");
        Expect.box(page.box(RED), { x, y, width: 40, height: 20 }, value);
    }
});

suite.test("justify-self", "an absolute box may leave a containing block that scrolls, and not one that does not", (runner) => {
    const page = (overflow, width) => fixture.render(runner, "c { display: block; position: relative; overflow: " + overflow + "; width: 200px; height: 100px;"
        + " background: " + BLUE + " } a { position: absolute; left: 150px; right: 0; width: " + width + "px; height: 20px; justify-self: center }",
    "<r><c><a/></c></r>");
    // §4.4.1.2: the limit rectangle of a scroll container has no end on its reachable sides.
    const narrow = page("hidden", 100);
    Expect.color(narrow.colorAt(110, 10), BLUE, "centered on the inset area");
    Expect.color(narrow.colorAt(140, 10), RED, "centered on the inset area");
    const wide = page("hidden", 300);
    Expect.color(wide.colorAt(15, 10), BLUE, "wider than the containing block");
    Expect.color(wide.colorAt(40, 10), RED, "wider than the containing block");
    Expect.color(page("clip", 100).colorAt(110, 10), RED, "clip keeps the box inside");
    Expect.color(page("clip", 300).colorAt(15, 10), RED, "clip start-aligns a box that does not fit");
});

suite.test("justify-self", "aligns a fixed box in the page area and keeps it inside", (runner) => {
    const at = (css) => fixture.render(runner, "a { position: fixed; height: 20px; " + css + " }", "<r><a/></r>").box(RED).x;
    Expect.near(at("left: 0; right: 0; width: 40px; justify-self: center"), 180, "fits");
    Expect.near(at("left: 350px; right: 0; width: 100px; justify-self: center"), 300, "covers its insets inside the page area");
    Expect.near(at("left: 350px; right: 0; width: 100px; justify-self: unsafe center"), 325, "unsafe");
});

suite.test("align-content", "applies to every kind of block container and to inline content and floats", (runner) => {
    for (const display of ["inline-block", "list-item; list-style: none", "flow-root"]) {
        for (const [value, y] of [["center", 40], ["end", 80]]) {
            const page = fixture.render(runner, "c { display: " + display + "; width: 40px; height: 100px; align-content: " + value + " } a { height: 20px }",
                "<r><c><a/></c></r>");
            Expect.near(page.box(RED).y, y, display + " " + value);
        }
    }
    const text = (value) => fixture.render(runner, "c { display: block; height: 100px; align-content: " + value + " }", "<r><c>x</c></r>").find("x").y;
    Expect.near(text("end") - text("start"), 80, "line box");
    const floated = fixture.render(runner, "c { display: block; align-content: start; background: " + BLUE + " } a { float: left; width: 40px; height: 40px }",
        "<r><c><a/></c></r>");
    Expect.near(floated.box(BLUE).height, 40, "the formatting context holds its floats");
    const moved = fixture.render(runner, "c { display: block; height: 100px; align-content: end } a { float: left; width: 40px; height: 20px }",
        "<r><c><a/></c></r>");
    Expect.near(moved.box(RED).y, 80, "floats move with the content");
});

suite.test("align-content", "moves columns and column-spanning elements as one unit", (runner) => {
    const page = (value) => fixture.render(runner, "c { display: block; width: 200px; height: 200px; column-count: 2; column-gap: 0; align-content: " + value
        + " } a, b { height: 20px } a { break-after: column } d { column-span: all; height: 30px }");
    fixture.expect(page("start"), "y", [0, 0, 20], "start");
    fixture.expect(page("center"), "y", [75, 75, 95], "center");
    fixture.expect(page("end"), "y", [150, 150, 170], "end");
});

suite.test("justify-content", "adds the space between columns to the column gap", (runner) => {
    for (const [value, first, second] of [["start", 0, 60], ["center", 50, 110], ["end", 100, 160], ["space-between", 0, 160], ["space-around", 25, 135]]) {
        const page = fixture.render(runner, "c { display: block; width: 200px; column-width: 40px; column-count: 2; column-gap: 20px; justify-content: "
            + value + " } a, b { height: 20px } a { break-after: column }", "<r><c><a/><b/></c></r>");
        Expect.box(page.box(RED), { x: first, width: 40 }, value + " first column");
        Expect.box(page.box(GREEN), { x: second, width: 40 }, value + " second column");
    }
});

suite.test("justify-content", "distributes the items of each flex line on their own", (runner) => {
    for (const [value, expected] of [["center", [10, 50, 30]], ["end", [20, 60, 60]], ["space-between", [0, 60, 0]], ["space-around", [5, 55, 30]]]) {
        fixture.expect(fixture.flexRow(runner, "flex-wrap: wrap; width: 100px; justify-content: " + value), "x", expected, value);
    }
});

suite.test("align-items", "aligns each item in the line that holds it", (runner) => {
    const page = (value) => fixture.render(runner, "c { display: flex; flex-wrap: wrap; width: 100px; height: 200px; align-items: " + value
        + " } a, b, d { width: 50px; height: 20px }");
    fixture.expect(page("center"), "y", [40, 40, 140], "center");
    fixture.expect(page("end"), "y", [80, 80, 180], "end");
});

suite.test("place-content", "a lone baseline value of either kind gives justify-content start", (runner) => {
    const render = (value) => fixture.render(runner, "c { display: flex; flex-flow: row-reverse wrap; width: 200px; height: 100px; align-items: flex-start;"
        + " place-content: " + value + " } a { width: 40px; height: 20px }", "<r><c><a/></c></r>").box(RED);
    Expect.box(render("baseline"), { x: 0, y: 0 }, "baseline");
    Expect.box(render("last baseline"), { x: 0, y: 80 }, "last baseline");
    Expect.box(render("last baseline flex-start"), { x: 160, y: 80 }, "with a second value");
});

suite.test("justify-content", "end-aligned overflow of a scroll container shows the end of its content", (runner) => {
    const page = (css) => fixture.flexRow(runner, "overflow: hidden; width: 100px; margin-left: 100px; " + css, "a, b, d { flex-shrink: 0 }");
    const end = page("justify-content: flex-end");
    for (const [x, color] of [[90, "#ffffff"], [110, RED], [130, GREEN], [180, BLUE]]) {
        Expect.color(end.colorAt(x, 10), color, "flex-end at " + x);
    }
    const reversed = page("flex-flow: row-reverse; justify-content: flex-start");
    for (const [x, color] of [[90, "#ffffff"], [110, BLUE], [130, GREEN], [180, RED]]) {
        Expect.color(reversed.colorAt(x, 10), color, "row-reverse at " + x);
    }
});

suite.test("align-content", "baseline values of a column flex container use the fallback alignment", (runner) => {
    const at = (value) => fixture.render(runner, "c { display: flex } a { display: flex; flex-flow: column wrap; width: 100px; height: 20px; align-content: "
        + value + " } b { width: 40px; height: 20px }", "<r><c><a><b/></a></c></r>").box(GREEN).x;
    Expect.near(at("baseline"), 0, "first baseline");
    Expect.near(at("last baseline"), 60, "last baseline");
});

suite.test(["align-self", "align-content"], "a spanning item shares the baseline of its first or last row", (runner) => {
    const page = (property, value) => fixture.render(runner, "c { display: grid; grid-template-columns: 100px 100px; grid-template-rows: 100px 100px }"
        + " b, d { font-size: 40px; line-height: 40px } a { grid-area: 1 / 1 / span 2 / 2; " + property + ": " + value + " } b { grid-area: 1 / 2; "
        + property + ": first baseline } d { grid-area: 2 / 2; " + property + ": last baseline }", "<r><c><a>x</a><b>y</b><d>z</d></c></r>");
    for (const property of ["align-self", "align-content"]) {
        const first = page(property, "first baseline");
        Expect.near(first.find("x").y, first.find("y").y, property + " first row");
        const last = page(property, "last baseline");
        Expect.near(last.find("x").y, last.find("z").y, property + " last row");
    }
});

suite.test(["vertical-align", "align-content"], "a table cell that spans rows shares the first baseline of its first row or the last of its last row", (runner) => {
    // CSS Tables 3 §3.3.1: only a cell that comes from an HTML td element has a span, taken from its attributes.
    const xml = "<r xmlns:h=\"http://www.w3.org/1999/xhtml\"><h:table><h:tr><h:td n=\"a\" rowspan=\"2\">x</h:td><h:td n=\"b\">y</h:td></h:tr>"
        + "<h:tr><h:td n=\"d\">z</h:td></h:tr></h:table></r>";
    const page = (css) => fixture.render(runner, "table { display: table; border-spacing: 0 } tr { display: table-row }"
        + " td { display: table-cell; padding: 0; font-size: 40px; line-height: 40px } td[n=\"a\"] { font-size: 20px; line-height: 20px; background: "
        + RED + " } " + css, xml);
    const first = page("td { vertical-align: baseline }");
    Expect.box(first.box(RED), { x: 0, y: 0, height: 80 }, "cell over both rows");
    Expect.near(first.find("z").x, first.find("y").x, "second row starts in the second column");
    Expect.near(first.find("x").y, first.find("y").y, "first row");
    const last = page("td[n=\"a\"], td[n=\"d\"] { align-content: last baseline }");
    Expect.near(last.find("x").y, last.find("z").y, "last row");
});

suite.test("align-content", "an item whose inline axis crosses the main axis takes no part in baseline alignment", (runner) => {
    const page = fixture.render(runner, "c { display: flex } a { width: 50px; font-size: 40px; line-height: 40px; align-content: baseline }"
        + " b { width: 100px; height: 60px; writing-mode: vertical-rl; align-content: baseline } d { width: 20px; height: 20px }",
    "<r><c><a>x</a><b><d/></b></c></r>");
    Expect.box(page.box(BLUE), { x: 130, y: 0 }, "content at the block start of the vertical item");
});

suite.test(["align-content", "align-self"], "baseline alignment pads the box or moves it, and grows the container", (runner) => {
    const xml = "<r><c><a><p>x</p><p>u</p></a><b>y</b></c></r>";
    const page = (css) => fixture.render(runner, "c { display: flex; background: " + BLUE + "; " + css + " } p { display: block }"
        + " b { font-size: 40px; line-height: 40px }", xml);
    const plain = page("align-items: start");
    const shift = plain.find("y").y - plain.find("x").y;
    Expect.near(page("} a, b { align-content: baseline").find("x").y, plain.find("y").y, "shared baseline");
    const content = page("} a, b { align-content: baseline");
    Expect.box(content.box(RED), { y: 0, height: 40 + shift }, "padded item");
    Expect.near(content.box(BLUE).height, 40 + shift, "container of the padded item");
    const self = page("align-items: baseline");
    Expect.box(self.box(RED), { y: shift, height: 40 }, "moved item");
    Expect.near(self.box(BLUE).height, 40 + shift, "container of the moved item");
});

suite.test(["align-content", "align-self"], "content-aligned and self-aligned boxes share one baseline group", (runner) => {
    const page = fixture.render(runner, "c { display: flex } a { align-content: baseline } b { align-self: baseline; font-size: 40px; line-height: 40px }",
        "<r><c><a>x</a><b>y</b></c></r>");
    Expect.near(page.find("x").y, page.find("y").y, "one group");
});

suite.test("align-content", "last baseline needs an item whose end edge stays at the end", (runner) => {
    const y = (value) => fixture.render(runner, "c { display: grid; grid-template-columns: 100px 100px; grid-template-rows: 100px }"
        + " a { font-size: 40px; line-height: 40px; align-content: last baseline } b { height: 60px; align-self: start; align-content: " + value + " }",
    "<r><c><a>x</a><b>y</b></c></r>").find("y").y;
    Expect.near(y("last baseline"), y("end"), "fallback alignment");
});

suite.test("justify-self", "keeps the side margins of an aligned table", (runner) => {
    const table = (text) => fixture.render(runner, "c { display: block; width: 200px } t { display: table; border-spacing: 0; margin: 0 10px;"
        + " justify-self: center } w { display: table-row } a { display: table-cell; padding: 0 }",
    "<r><c><t><w><a>" + text + "</a></w></t></c></r>").box(RED);
    Expect.box(table("abcd"), { x: 76, width: 48 }, "narrow table");
    Expect.box(table("abcd abcd abcd abcd abcd"), { x: 10, width: 180 }, "wide table");
});

suite.test(["justify-self", "align-self"], "align an absolute box in the area its insets leave, in the writing mode of the containing block", (runner) => {
    const box = (value, css = "") => fixture.render(runner, "c { display: block; position: relative; width: 200px; height: 100px } a { position: absolute;"
        + " left: 20px; right: 40px; top: 10px; bottom: 30px; width: 40px; height: 20px; justify-self: " + value + "; align-self: " + value + " } " + css,
    "<r><c><a/></c></r>").box(RED);
    Expect.box(box("start"), { x: 20, y: 10 }, "start");
    Expect.box(box("center"), { x: 70, y: 30 }, "center");
    Expect.box(box("end"), { x: 120, y: 50 }, "end");
    Expect.box(box("start", "c { direction: rtl } a { direction: ltr }"), { x: 120, y: 10 }, "start of a right to left containing block");
    Expect.box(box("self-start", "c { direction: rtl } a { direction: ltr }"), { x: 20, y: 10 }, "self-start of a left to right box");
});

suite.test(["align-self", "justify-self"], "the static position in a flex or grid container comes from its content edges", (runner) => {
    const box = (css) => fixture.render(runner, "c { width: 200px; height: 100px; padding: 10px; " + css
        + " } a { position: absolute; width: 40px; height: 20px }", "<r><c><a/></c></r>").box(RED);
    Expect.box(box("display: flex; justify-content: center; align-items: center"), { x: 90, y: 50 }, "align-items of the flex container");
    Expect.box(box("display: flex; flex-flow: row-reverse wrap-reverse; justify-content: flex-start; align-items: flex-start"), { x: 170, y: 90 },
        "flex-start follows the flex container");
    Expect.box(box("display: flex; flex-flow: row-reverse wrap-reverse; justify-content: flex-end; align-items: flex-end"), { x: 10, y: 10 },
        "flex-end follows the flex container");
    Expect.box(box("display: grid; grid-template-columns: 50px 50px; justify-items: end; align-items: end"), { x: 170, y: 90 },
        "a grid container that is not the containing block");
});

suite.test(["align-self", "justify-self"], "the static position in block and inline layout is a rectangle without thickness", (runner) => {
    const block = (value) => fixture.render(runner, "c { display: block; position: relative; width: 200px; height: 200px } b { height: 50px }"
        + " a { position: absolute; width: 40px; height: 20px; align-self: " + value + " }", "<r><c><b/><a/></c></r>").box(RED).y;
    Expect.near(block("normal"), 50, "normal");
    Expect.near(block("start"), 50, "start");
    Expect.near(block("center"), 40, "center");
    Expect.near(block("end"), 30, "end");
    const inline = (value) => fixture.render(runner, "c { display: block; position: relative; width: 200px; height: 100px } a { display: inline;"
        + " position: absolute; width: 40px; height: 10px; " + value + " }", "<r><c>abcd<a/></c></r>").box(RED);
    Expect.near(inline("justify-self: start").x, 48, "inline start");
    Expect.near(inline("justify-self: center").x, 28, "inline center");
    Expect.near(inline("justify-self: end").x, 8, "inline end");
    Expect.near(inline("align-self: center").y, 5, "center of the line box");
    Expect.near(inline("align-self: end").y, 10, "end of the line box");
});

suite.test("justify-self", "decides the available width of an absolute box at its static position", (runner) => {
    const box = (css, text = "ab ab ab ab ab ab ab") => fixture.render(runner, "c { display: block; position: relative; width: 200px; height: 200px }"
        + " p { display: block; margin-left: 100px; width: 60px } a { position: absolute } " + css, "<r><c><p><a>" + text + "</a></p></c></r>").box(RED);
    // §6.5: the static-position rectangle goes from 100px to 160px in a containing block of 200px.
    for (const value of ["normal", "start", "left", "self-start"]) {
        Expect.box(box("a { justify-self: " + value + " }"), { x: 100, width: 100 }, value);
    }
    for (const value of ["end", "right", "self-end"]) {
        Expect.box(box("a { justify-self: " + value + " }"), { x: 0, width: 160 }, value);
    }
    Expect.box(box("a { justify-self: center }"), { x: 60, width: 140 }, "center");
    Expect.box(box("p { justify-items: end }"), { x: 0, width: 160 }, "justify-items of the parent");
    Expect.box(box("p { direction: rtl } a { justify-self: start }"), { x: 0, width: 160 }, "start in a right to left parent");
    Expect.box(box("p { direction: rtl } a { justify-self: left }"), { x: 100, width: 100 }, "left in a right to left parent");
    Expect.box(box("p { display: flex; direction: rtl; justify-content: space-between }"), { x: 0, width: 160 }, "fallback of space-between");
    Expect.box(box("a { justify-self: stretch }", "ab"), { x: 100, width: 100 }, "stretch fills the available width");
});

suite.test(["align-items", "justify-items"], "apply to anonymous boxes", (runner) => {
    const flex = (value) => fixture.render(runner, "c { display: flex; height: 100px; align-items: " + value + " }", "<r><c>xy</c></r>").find("xy").y;
    Expect.near(flex("end") - flex("start"), 80, "anonymous flex item");
    const grid = fixture.render(runner, "c { display: grid; grid-template-columns: 200px; justify-items: end }", "<r><c>xy</c></r>");
    Expect.near(grid.find("xy").x, 176, "anonymous grid item");
});

suite.test("align-items", "takes the baselines of a multicol container from its highest or lowest column baseline", (runner) => {
    const page = (value) => fixture.render(runner, "c { display: flex; align-items: " + value + " } a { width: 100px; column-count: 2; column-gap: 0 }"
        + " p { display: block; font-size: 40px; line-height: 40px } q { display: block; break-before: column } b { font-size: 60px; line-height: 60px }",
    "<r><c><a><p>x</p><q>u</q></a><b>y</b></c></r>");
    const first = page("baseline");
    Expect.near(first.find("y").y, first.find("u").y, "highest baseline");
    const last = page("last baseline");
    Expect.near(last.find("y").y, last.find("x").y, "lowest baseline");
});

suite.test("align-items", "takes the baselines of a table from its first or last row", (runner) => {
    const styles = " a { display: table; border-spacing: 0 } w { display: table-row } k { display: table-cell; padding: 0 }"
        + " b { font-size: 40px; line-height: 40px }";
    const page = (value) => fixture.render(runner, "c { display: flex; align-items: " + value + " }" + styles,
        "<r><c><a><w><k>x</k></w><w><k>u</k></w></a><b>y</b></c></r>");
    const first = page("baseline");
    Expect.near(first.find("y").y, first.find("x").y, "first row");
    const last = page("last baseline");
    Expect.near(last.find("y").y, last.find("u").y, "last row");
});

suite.test("align-items", "takes the baseline of a row without baseline-aligned cells from content edges, or its start when empty", (runner) => {
    const styles = "c { display: flex; align-items: baseline } a { display: table; border-spacing: 0; width: 40px } w { display: table-row; height: 20px }";
    const cells = fixture.render(runner, styles + " k { display: table-cell; vertical-align: top; height: 30px; padding: 0 0 10px; background: " + BLUE + " }",
        "<r><c><a><w><k/></w></a><b>y</b></c></r>");
    Expect.near(cells.find("y").y, cells.box(BLUE).y + 30, "lowest content edge");
    const empty = fixture.render(runner, styles, "<r><c><a><w/></a><b>y</b></c></r>");
    Expect.near(empty.find("y").y, empty.box(RED).y, "start edge of an empty row");
});

suite.test("align-content", "table cells share the last baseline, or the first with any other vertical-align", (runner) => {
    const page = (css) => fixture.render(runner, "t { display: table; border-spacing: 0 } w { display: table-row } c { display: table-cell; padding: 0; "
        + css + " } a, b { display: block } b { font-size: 40px; line-height: 40px }", "<r><t><w><c><a>x</a><a>u</a></c><c><b>y</b></c></w></t></r>");
    const last = page("align-content: last baseline");
    Expect.near(last.find("u").y, last.find("y").y, "last baseline");
    for (const value of ["sub", "super", "text-top", "text-bottom", "10px"]) {
        const first = page("vertical-align: " + value);
        Expect.near(first.find("x").y, first.find("y").y, value);
    }
});

suite.test("vertical-align", "an inline-block takes its baseline from its last line and skips tables", (runner) => {
    const page = fixture.render(runner, "a { display: inline-block; background: none } p { display: block } t { display: table; border-spacing: 0 }"
        + " w { display: table-row } k { display: table-cell; padding: 0 }", "<r>y<a><p>x</p><t><w><k>u</k></w></t></a></r>");
    Expect.near(page.find("y").y, page.find("x").y, "line before the table");
});

suite.test("overflow", "the baseline of an inline-block that scrolls is its end margin edge", (runner) => {
    const page = fixture.render(runner, "a { display: inline-block; overflow: hidden; width: 40px; height: 30px; margin-bottom: 5px }", "<r>x<a>y</a></r>");
    Expect.near(page.find("x").y, page.box(RED).y + 35, "end margin edge");
});

suite.test("align-items", "clamps the baseline of a scroll container to its border edge", (runner) => {
    const page = fixture.render(runner, "c { display: flex; align-items: baseline } a { overflow: hidden; width: 40px; height: 30px }"
        + " p { display: block; margin-top: 50px }", "<r><c><a><p>x</p></a><b>y</b></c></r>");
    Expect.near(page.find("y").y, page.box(RED).y + 30, "end border edge");
});

suite.test("justify-items", "baseline values align the grid items of a column with each other", (runner) => {
    const page = (value, margin) => fixture.render(runner, "c { display: grid; grid-template-columns: 200px; justify-items: " + value
        + " } a, b { width: 40px; height: 20px } b { " + margin + ": 30px }", "<r><c><a/><b/></c></r>");
    const first = page("baseline", "margin-left");
    Expect.near(first.box(RED).x, 30, "first baseline, item without margin");
    Expect.near(first.box(GREEN).x, 30, "first baseline, item with margin");
    const last = page("last baseline", "margin-right");
    Expect.near(last.box(RED).x, 130, "last baseline, item without margin");
    Expect.near(last.box(GREEN).x, 130, "last baseline, item with margin");
});

suite.test("justify-self", "opposite block flows share a baseline group only with opposite preferences", (runner) => {
    const page = (css) => fixture.render(runner, "c { display: grid; grid-template-columns: 200px } a, b { width: 40px; height: 20px }"
        + " a { writing-mode: vertical-rl; justify-self: first baseline } b { writing-mode: vertical-lr; " + css + " }", "<r><c><a/><b/></c></r>");
    const shared = page("justify-self: last baseline; margin-right: 30px");
    Expect.near(shared.box(RED).x, 130, "moved to the shared baseline");
    Expect.near(shared.box(GREEN).x, 130, "opposite preference");
    const separate = page("justify-self: first baseline; margin-left: 30px");
    Expect.near(separate.box(RED).x, 160, "alone at its start side");
    Expect.near(separate.box(GREEN).x, 30, "same preference");
});
