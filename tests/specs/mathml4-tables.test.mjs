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
import { ARROW, LEFT, MathProbe } from "../support/MathProbe.mjs";
import { Color } from "../support/Rendered.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("mathml4-tables");
const probe = new MathProbe();
const RED = "#ff0000";
const MN = (letter) => "<mn>" + letter + "</mn>";
const TD = (content, attributes = "") => "<mtd" + attributes + ">" + content + "</mtd>";
const TR = (cells, attributes = "") => "<mtr" + attributes + ">" + cells.join("") + "</mtr>";

class Tables {
    table(attributes, rows) {
        return "<mtable" + attributes + ">" + rows.map((row) => (typeof row === "string" ? row : TR(row.map((cell) => (cell.startsWith("<mtd") ? cell
            : TD(cell.startsWith("<") ? cell : MN(cell))))))).join("") + "</mtable>";
    }

    draw(runner, attributes, rows, { css = "", math = "", before = "", width, parts = {} } = {}) {
        const wrap = width === undefined ? (formula) => formula : (formula) => "<w>" + formula + "</w>";
        const own = width === undefined ? "" : "w { display: block; width: " + width + "px } ";
        return probe.render(runner, { constants: { axisHeight: 250 }, ...parts }, before + this.table(attributes, rows), { css: own + css, attributes: math, wrap });
    }

    red(page, x, y) {
        return Color.same(page.colorAt(x, y), RED);
    }

    crossings(page, x, y, dx, dy, length) {
        const found = [];
        let inside = false;
        for (let distance = 0; distance <= length; distance += 0.2) {
            const now = this.red(page, x + dx * distance, y + dy * distance);
            if (now && !inside) {
                found.push(distance);
            }
            inside = now;
        }
        return found;
    }
}

const tables = new Tables();
const BACK = "mtable { background: " + RED + " }";

suite.test("3.5.1.2", "align places the table on the axis or on the baseline of its environment", (runner) => {
    const draw = (attributes) => {
        const { page, letter } = tables.draw(runner, attributes, [["A"], ["B"], ["C"]], { css: BACK, before: MN("L") });
        const box = page.box(RED);
        return { top: box.y - letter("L").y, middle: box.y + box.height / 2 - letter("L").y, bottom: box.y + box.height - letter("L").y };
    };
    Expect.near(draw("").middle, -25, "axis is the default");
    Expect.near(draw(" align=\"axis\"").middle, -25, "axis");
    Expect.near(draw(" align=\"center\"").middle, 0, "center");
    Expect.near(draw(" align=\"baseline\"").middle, 0, "baseline");
    Expect.near(draw(" align=\"top\"").top, 0, "top");
    Expect.near(draw(" align=\"Bottom\"").bottom, 0, "bottom, in any case");
});

suite.test("3.5.1.2", "a row number in align makes that row the one that is aligned", (runner) => {
    const draw = (value) => tables.draw(runner, " align=\"" + value + "\"", [["A"], ["B"], ["C"]], { css: "mtr { background: " + RED + " }", before: MN("L") });
    for (const [value, name] of [["baseline 1", "A"], ["baseline 2", "B"], ["baseline -1", "C"], ["baseline -3", "A"], ["axis 2", "B"], ["axis -1", "C"]]) {
        const { letter } = draw(value);
        Expect.near(letter(name).y, letter("L").y, value);
    }
    for (const [value, row, edge] of [["top 2", 1, 0], ["bottom 1", 0, 1], ["bottom -2", 1, 1], ["center 3", 2, 0.5]]) {
        const { page, letter } = draw(value);
        const box = page.boxes(RED).sort((a, b) => a.y - b.y)[row];
        Expect.near(box.y + edge * box.height, letter("L").y, value);
    }
});

suite.test("3.5.1.2", "a row number out of range or that is no integer is ignored", (runner) => {
    const place = (value) => {
        const { letter } = tables.draw(runner, " align=\"" + value + "\"", [["A"], ["B"]], { before: MN("L") });
        return letter("A").y - letter("L").y;
    };
    for (const number of ["3", "-3", "0", "1.5", "first"]) {
        Expect.near(place("top " + number), place("top"), number);
    }
});

class RowAlign {
    offsets(runner, attributes, row = "", cell = "") {
        // A letter of 80px beside a box that goes 150px over its baseline and 60px under it, in two rows.
        const line = (letter, other) => TR([TD(MN(letter), cell), TD(probe.sized(150, 60, other))], row);
        const { letter } = tables.draw(runner, attributes, [line("A", "B"), line("C", "D")]);
        return [["A", "B"], ["C", "D"]].map(([small, large]) => letter(small).y - letter(large).y);
    }
}

const rows = new RowAlign();
// The distance from the baseline of the large box to that of the small one.
const PLACES = { top: -70, bottom: 60, center: -5, baseline: 0, axis: 0 };

suite.test("3.5.1.2", "rowalign aligns the cells of each row", (runner) => {
    for (const [value, place] of Object.entries(PLACES)) {
        rows.offsets(runner, " rowalign=\"" + value + "\"").forEach((offset, i) => Expect.near(offset, place, value + ", row " + (i + 1)));
    }
    rows.offsets(runner, "").forEach((offset) => Expect.near(offset, 0, "baseline is the default"));
    Expect.near(rows.offsets(runner, " rowalign=\"TOP\"")[0], PLACES.top, "any case");
});

suite.test(["3.5.1.2", "3.5.2.2", "3.5.3.2"], "rowalign takes a list on mtable and is overridden by mtr and mtd", (runner) => {
    const list = rows.offsets(runner, " rowalign=\"top bottom center\"");
    Expect.near(list[0], PLACES.top, "first row");
    Expect.near(list[1], PLACES.bottom, "second row, and the excess is ignored");
    Expect.near(rows.offsets(runner, " rowalign=\"bottom\"", " rowalign=\"top\"")[0], PLACES.top, "mtr");
    Expect.near(rows.offsets(runner, " rowalign=\"bottom\"", " rowalign=\"bottom\"", " rowalign=\"top\"")[0], PLACES.top, "mtd");
});

suite.test("3.5.1.2", "columnalign aligns the cells of each column", (runner) => {
    const content = [["A", "B"], ["L", "K"]];
    const check = (attributes, expected, options = {}) => {
        const { letter } = tables.draw(runner, attributes, content, options);
        [["A", "L"], ["B", "K"]].forEach(([small, wide], i) => {
            const edge = { left: (glyph) => glyph.x, center: (glyph) => probe.centre(glyph), right: (glyph) => probe.end(glyph) }[expected[i]];
            Expect.near(edge(letter(small)), edge(letter(wide)), attributes + ", column " + (i + 1));
        });
    };
    check("", ["center", "center"]);
    check(" columnalign=\"left\"", ["left", "left"]);
    check(" columnalign=\"RIGHT\"", ["right", "right"]);
    check(" columnalign=\"left right\"", ["left", "right"]);
    check(" columnalign=\"right left center\"", ["right", "left"]);
    check(" columnalign=\"left right\"", ["left", "right"], { math: " dir=\"rtl\"" });
});

suite.test(["3.5.2.2", "3.5.3.2"], "columnalign on mtr and mtd overrides that of the table", (runner) => {
    const wide = TR([TD(MN("L")), TD(MN("K"))]);
    const row = tables.draw(runner, " columnalign=\"right\"", [wide, TR([TD(MN("A")), TD(MN("B"))], " columnalign=\"left center\"")]);
    Expect.near(row.letter("A").x, row.letter("L").x, "first value of mtr");
    Expect.near(probe.centre(row.letter("B")), probe.centre(row.letter("K")), "second value of mtr");
    const cell = tables.draw(runner, " columnalign=\"right\"", [wide, TR([TD(MN("A"), " columnalign=\"center\""), TD(MN("B"))], " columnalign=\"left\"")]);
    Expect.near(probe.centre(cell.letter("A")), probe.centre(cell.letter("L")), "mtd");
    Expect.near(cell.letter("B").x, cell.letter("K").x, "the other cell follows its row");
});

suite.test("3.5.1.2", "columnspacing is the space between columns, 0.8em by default", (runner) => {
    const gaps = (attributes) => {
        const { letter } = tables.draw(runner, attributes, [["A", "B", "C", "D"]]);
        return ["A", "B", "C"].map((name, i) => letter(["B", "C", "D"][i]).x - probe.end(letter(name)));
    };
    const check = (attributes, expected) => gaps(attributes).forEach((gap, i) => Expect.near(gap, expected[i], attributes + ", gap " + (i + 1)));
    check("", [80, 80, 80]);
    check(" columnspacing=\"20px\"", [20, 20, 20]);
    check(" columnspacing=\"20px 50px\"", [20, 50, 50]);
    check(" columnspacing=\"1em 10px 30px 90px\"", [100, 10, 30]);
    check(" columnspacing=\"thickmathspace\"", [500 / 18, 500 / 18, 500 / 18]);
});

suite.test("3.5.1.2", "rowspacing is the space between rows, 1ex by default", (runner) => {
    const check = (attributes, expected) => {
        const { letter } = tables.draw(runner, attributes, [["A"], ["B"], ["C"], ["D"]]);
        // The ink of each row is 80px high and has no depth.
        ["A", "B", "C"].forEach((name, i) => Expect.near(letter(["B", "C", "D"][i]).y - letter(name).y - 80, expected[i], attributes + ", gap " + (i + 1)));
    };
    check("", [50, 50, 50]);
    check(" rowspacing=\"10px\"", [10, 10, 10]);
    check(" rowspacing=\"10px 60px\"", [10, 60, 60]);
    check(" rowspacing=\"2ex 10px 30px 90px\"", [100, 10, 30]);
});

suite.test("3.5.1.2", "columnwidth sets the width of each column", (runner) => {
    const starts = (attributes, options) => {
        const { letter } = tables.draw(runner, " columnalign=\"left\"" + attributes, [["A", "B", "C"]], options);
        return [letter("B").x - letter("A").x, letter("C").x - letter("B").x];
    };
    const check = (attributes, expected) => starts(attributes).forEach((step, i) => Expect.near(step, expected[i] + 80, attributes + ", column " + (i + 1)));
    check("", [35, 40]);
    check(" columnwidth=\"AUTO\"", [35, 40]);
    check(" columnwidth=\"200px\"", [200, 200]);
    check(" columnwidth=\"200px auto 90px\"", [200, 40]);
    check(" columnwidth=\"auto 3em\"", [35, 300]);
});

suite.test("3.5.1.2", "fit columns share the width that the others leave", (runner) => {
    const { page, letter } = tables.draw(runner, " columnalign=\"left\" columnwidth=\"fit fit 100px\"", [["A", "B", "C"]], { width: 1000, css: BACK });
    Expect.near(page.box(RED).width, 1000, "the whole width", 1);
    Expect.near(letter("B").x - letter("A").x, letter("C").x - letter("B").x, "equal columns", 1);
    assert.ok(letter("B").x - letter("A").x > 350, "wider than their content");
});

suite.test("3.5.1.2", "a percentage in columnwidth is a part of the width of the table", (runner) => {
    const { letter } = tables.draw(runner, " columnalign=\"left\" columnspacing=\"0\" width=\"800px\" columnwidth=\"25% 75%\"", [["A", "B"]]);
    // The space between the frame and the first column, when there is one, is not wider than 0.4em.
    const step = letter("B").x - letter("A").x;
    assert.ok(step >= 160 && step <= 200.5, "a quarter of the table, got " + step);
});

suite.test("3.5.1.2", "width sets the width of the table", (runner) => {
    const width = (attributes) => tables.draw(runner, attributes, [["A", "B"]], { width: 1000, css: BACK }).page.box(RED).width;
    Expect.near(width(" width=\"600px\""), 600, "a length");
    Expect.near(width(" width=\"50%\""), 500, "a percentage of the available width");
    Expect.near(width(" width=\"100%\""), 1000, "the whole display");
    Expect.near(width(" width=\"Auto\""), width(""), "auto is the default");
});

suite.test("3.5.1.2", "columnlines draws lines between the columns", (runner) => {
    const between = (attributes) => {
        const { page, letter } = tables.draw(runner, " mathcolor=\"" + RED + "\"" + attributes, [["A", "B", "C", "D"], ["E", "F", "G", "H"]]);
        const height = letter("E").y - letter("A").y;
        return [["A", "B"], ["B", "C"], ["C", "D"]].map(([first, second]) => {
            const middle = (probe.end(letter(first)) + letter(second).x) / 2;
            const marks = [];
            for (let y = letter("A").y - 60; y <= letter("A").y - 60 + height; y += 0.5) {
                marks.push(tables.crossings(page, middle - 30, y, 1, 0, 60).length > 0);
            }
            return marks.every((mark) => mark) ? "solid" : marks.some((mark) => mark) ? "dashed" : "none";
        });
    };
    assert.deepEqual(between(""), ["none", "none", "none"], "default");
    assert.deepEqual(between(" columnlines=\"solid\""), ["solid", "solid", "solid"], "solid");
    assert.deepEqual(between(" columnlines=\"none solid\""), ["none", "solid", "solid"], "a list, whose last value is repeated");
    assert.deepEqual(between(" columnlines=\"dashed NONE Solid dashed\""), ["dashed", "none", "solid"], "a list with too many values");
});

suite.test("3.5.1.2", "rowlines draws lines between the rows", (runner) => {
    const between = (attributes) => {
        const { page, letter } = tables.draw(runner, " mathcolor=\"" + RED + "\"" + attributes, [["A", "B"], ["C", "D"], ["E", "F"], ["G", "H"]]);
        return [["A", "C"], ["C", "E"], ["E", "G"]].map(([first, second]) => {
            const marks = [];
            for (let x = letter("A").x; x <= probe.end(letter("B")); x += 0.5) {
                marks.push(tables.crossings(page, x, letter(first).y + 1, 0, 1, letter(second).y - letter(first).y - 82).length > 0);
            }
            return marks.every((mark) => mark) ? "solid" : marks.some((mark) => mark) ? "dashed" : "none";
        });
    };
    assert.deepEqual(between(""), ["none", "none", "none"], "default");
    assert.deepEqual(between(" rowlines=\"solid\""), ["solid", "solid", "solid"], "solid");
    assert.deepEqual(between(" rowlines=\"solid none\""), ["solid", "none", "none"], "a list, whose last value is repeated");
    assert.deepEqual(between(" rowlines=\"none Dashed solid none\""), ["none", "dashed", "solid"], "a list with too many values");
});

class Frame {
    draw(runner, attributes) {
        const { page, letter } = tables.draw(runner, " mathcolor=\"" + RED + "\" columnalign=\"left\"" + attributes, [["A"]], { before: MN("L") });
        const [x, y] = [probe.centre(letter("A")), letter("A").y - 40];
        const ray = (dx, dy) => tables.crossings(page, x, y, dx, dy, 200)[0];
        return { page, letter, left: ray(-1, 0), right: ray(1, 0), top: ray(0, -1), bottom: ray(0, 1), x, y };
    }
}

const frame = new Frame();

suite.test("3.5.1.2", "frame draws a line around the table, at the distance of framespacing", (runner) => {
    const check = (attributes, across, along) => {
        const { left, right, top, bottom } = frame.draw(runner, attributes);
        // The letter is 35px wide and 80px high.
        Expect.near(left - 17.5, across, "left" + attributes, 0.5);
        Expect.near(right - 17.5, across, "right" + attributes, 0.5);
        Expect.near(top - 40, along, "top" + attributes, 0.5);
        Expect.near(bottom - 40, along, "bottom" + attributes, 0.5);
    };
    check(" frame=\"solid\"", 40, 25);
    check(" frame=\"SOLID\" framespacing=\"30px 60px\"", 30, 60);
    check(" frame=\"solid\" framespacing=\"1em 1ex\"", 100, 50);
});

suite.test("3.5.1.2", "without a frame there is no line and framespacing has no effect", (runner) => {
    const places = (attributes) => {
        const { page, letter, left } = frame.draw(runner, attributes);
        assert.equal(left, undefined, "no line with" + attributes);
        assert.equal(page.strokes(RED).length, 0, "nothing drawn with" + attributes);
        return [letter("A").x, letter("A").y];
    };
    assert.deepEqual(places(" frame=\"none\" framespacing=\"90px 90px\""), places(""));
});

suite.test("3.5.1.2", "a dashed frame has gaps on its sides", (runner) => {
    const { page, letter, top, y } = frame.draw(runner, " frame=\"dashed\" framespacing=\"100px 50px\"");
    const marks = [];
    for (let x = letter("A").x - 90; x <= probe.end(letter("A")) + 90; x += 0.5) {
        marks.push(tables.crossings(page, x, letter("A").y - 85, 0, -1, 60).length > 0);
    }
    assert.ok(marks.includes(true) && marks.includes(false), "a dashed line, first seen at " + top + " over " + y);
});

suite.test("3.5.1.2", "equalcolumns gives all columns the width of the widest", (runner) => {
    const centres = (attributes) => {
        const { letter } = tables.draw(runner, attributes, [["A", "L", "C", "B"]]);
        return ["A", "L", "C", "B"].map((name) => probe.centre(letter(name)));
    };
    const equal = centres(" equalcolumns=\"True\"");
    [1, 2, 3].forEach((i) => Expect.near(equal[i] - equal[i - 1], probe.width(12) + 80, "column " + i));
    const free = centres("");
    assert.ok(Math.abs(free[3] - free[2] - free[1] + free[0]) > 5, "not by default");
});

suite.test("3.5.1.2", "equalrows gives all rows the height of the highest", (runner) => {
    const heights = (attributes) => tables.draw(runner, attributes, [["A"], [probe.sized(200, 50)], ["B"]], { css: "mtd { background: " + RED + " }" })
        .page.boxes(RED).map((box) => Math.round(box.height));
    const equal = heights(" equalrows=\"true\"");
    assert.equal(new Set(equal).size, 1, "one height: " + equal.join(", "));
    assert.ok(equal[0] >= 250, "that of the highest");
    assert.ok(new Set(heights(" equalrows=\"false\"")).size > 1, "not by default");
});

suite.test("3.5.1.2", "displaystyle on mtable is that of its cells and does not change the script level", (runner) => {
    const size = (attributes) => {
        const { letter } = tables.draw(runner, attributes, [["<mfrac>" + MN("A") + MN("B") + "</mfrac>", "C"]], { math: " displaystyle=\"true\"" });
        return [letter("A").size, letter("C").size];
    };
    Expect.near(size("")[0], 70, "false by default, in a display formula too");
    Expect.near(size(" displaystyle=\"true\"")[0], 100, "true");
    Expect.near(size("")[1], 100, "a cell is not smaller");
});

suite.test(["3.5.1.1", "3.5.2.1"], "a short row is padded with empty cells at its end", (runner) => {
    const attributes = " mathcolor=\"" + RED + "\" columnlines=\"solid\" columnalign=\"left\"";
    for (const [math, sign] of [["", 1], [" dir=\"rtl\"", -1]]) {
        const { page, letter } = tables.draw(runner, attributes, [["A", "B", "C"], ["D"]], { math });
        const gap = (first, second) => (probe.centre(letter(first)) + probe.centre(letter(second))) / 2;
        assert.ok((gap("B", "C") - probe.centre(letter("D"))) * sign > 0, "the only cell is in the first column");
        Expect.near(letter("D").x, letter("A").x, "under the first one");
        const level = letter("D").y - 40;
        assert.ok(tables.crossings(page, gap("B", "C") - 40, level, 1, 0, 80).length > 0, "the line of the last columns goes on in the short row" + math);
    }
});

suite.test("3.5.1.2", "lines and spaces are not counted as rows or columns", (runner) => {
    const attributes = " rowlines=\"solid\" columnlines=\"solid\" frame=\"solid\" columnalign=\"left right\" align=\"baseline 2\"";
    const { letter } = tables.draw(runner, attributes, [["A", "B"], ["L", "K"]], { before: MN("C") });
    Expect.near(letter("A").x, letter("L").x, "first column");
    Expect.near(probe.end(letter("B")), probe.end(letter("K")), "second column");
    Expect.near(letter("L").y, letter("C").y, "second row");
});

const TALL = { inks: { 22: [0, 1000], 24: [0, 2000] }, vertical: { [LEFT]: { variants: [[LEFT, 800], [22, 1000], [24, 2000]] } },
    horizontal: { [ARROW]: { variants: [[ARROW, 1050], [24, 2000], [25, 4000]] } } };

suite.test("3.2.6.7.2", "an operator alone in a cell stretches to the height of its row", (runner) => {
    const index = (cells, more = []) => tables.draw(runner, "", [cells, ...more], { parts: TALL }).glyphs.find((glyph) => glyph.index > 12).index;
    assert.equal(index(["<mo>(</mo>", probe.sized(100, 60)]), 24, "the other cell needs 170px around the axis");
    assert.equal(index(["<mo>(</mo>", "A"]), 22, "80px over the baseline are 110px around the axis, more than 100px is the next");
    assert.equal(index(["<mo stretchy=\"false\">(</mo>", probe.sized(100, 60)]), LEFT, "stretchy false");
    assert.equal(index(["<mo>(</mo>", TD(probe.sized(100, 60), " rowspan=\"2\"")], [["A"]]), LEFT, "a cell that goes on in another row is ignored");
});

suite.test("3.2.6.7.3", "an operator alone in a cell stretches to the width of its column", (runner) => {
    const wide = (width) => "<mpadded width=\"" + width + "px\">" + MN("A") + "</mpadded>";
    const index = (...content) => tables.draw(runner, "", content, { parts: TALL }).glyphs.find((glyph) => glyph.index > 12).index;
    assert.equal(index(["<mo>\u2192</mo>"], [wide(190)]), 24, "190px");
    assert.equal(index([wide(300)], ["<mo>\u2192</mo>"]), 25, "300px, in a row before it");
    assert.equal(index(["<mo>\u2192</mo>", "B"], [TD(wide(300), " columnspan=\"2\"")]), ARROW, "a cell that goes on in another column is ignored");
});

suite.test("3.5.2.3", "equations can be numbered with counters and generated content", (runner) => {
    const row = (content) => "<mtr><mtd class=\"eqnum\"></mtd><mtd><mn>" + content + "</mn></mtd></mtr>";
    const page = runner.render({
        xml: "<r><math xmlns=\"http://www.w3.org/1998/Math/MathML\"><mtable>" + row("77") + row("88") + "</mtable></math></r>",
        css: "@font-face { font-family: Math; src: url(" + runner.fontUrl("NotoSansMath-Regular.ttf") + ") } math { font-family: Math } r { counter-reset: eqnum }"
            + " mtd.eqnum { counter-increment: eqnum } mtd.eqnum:before { content: \"(\" counter(eqnum) \")\" }"
    }).page();
    assert.deepEqual(page.lines().map((line) => line.text.replaceAll(" ", "")), ["(1)77", "(2)88"]);
});
