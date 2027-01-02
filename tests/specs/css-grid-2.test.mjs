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
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const COLORS = [RED, GREEN, BLUE];

class Grid {
    render(runner, css, xml = "<r><c><a/><b/><d/></c></r>") {
        return runner.render({
            xml, css: "c { display: grid; width: 300px } a { display: block; background: " + RED + " } b { display: block; background: " + GREEN
                + " } d { display: block; background: " + BLUE + " } " + css
        }).page();
    }

    expect(page, expected, message) {
        expected.forEach(([x, y, width, height], i) => Expect.box(page.box(COLORS[i]), { x, y, width, height }, message + " item " + (i + 1)));
    }
}

class Cells {
    // One red item in a grid without the three item fixtures.
    box(runner, container, item) {
        return this.page(runner, container, "a { " + item + " }", "<r><c><a/></c></r>").box(RED);
    }

    page(runner, container, items, xml) {
        return runner.render({
            xml, css: "c { display: grid; width: 300px; " + container + " } a { display: block; background: " + RED
                + " } b { display: block; background: " + GREEN + " } d { display: block; background: " + BLUE + " } " + items
        }).page();
    }
}

const suite = new SpecSuite("css-grid-2");
const fixture = new Grid();
const cells = new Cells();
const EIGHT = "grid-template-columns: [A] 30px [B] 30px [C] 30px [A] 30px [B] 30px [C] 30px [A] 30px [B] 30px [C]; grid-template-rows: 20px";

suite.test(["grid-column-start", "grid-column-end"], "places the item between the lines of the specification example (§8.3)", (runner) => {
    const cases = [
        ["grid-column-start: 4; grid-column-end: auto", 90, 30], ["grid-column-start: auto; grid-column-end: 6", 120, 30],
        ["grid-column-start: C; grid-column-end: C -1", 60, 180], ["grid-column-start: C; grid-column-end: span C", 60, 90],
        ["grid-column-start: span C; grid-column-end: C -1", 150, 90], ["grid-column-start: span C; grid-column-end: span C", 0, 30],
        ["grid-column-start: 5; grid-column-end: C -1", 120, 120], ["grid-column-start: 5; grid-column-end: span C", 120, 30],
        ["grid-column-start: 8; grid-column-end: 8", 210, 30], ["grid-column-start: B 2; grid-column-end: span 1", 120, 30]
    ];
    for (const [css, x, width] of cases) {
        Expect.box(cells.box(runner, EIGHT, "grid-row: 1; " + css), { x, width }, css);
    }
});

suite.test(["grid-column-start", "grid-column-end"], "counts implicit lines as having the name that is looked for (§8.3)", (runner) => {
    const one = "grid-template-columns: 100px; grid-auto-columns: 30px; grid-template-rows: 20px";
    Expect.box(cells.box(runner, one, "grid-column: span foo / 4"), { x: 0, width: 190 }, "span searches towards the start");
    Expect.box(cells.box(runner, one, "grid-column-start: zz"), { x: 130, width: 30 }, "an unknown name takes the first implicit line");
    const named = "grid-template-columns: [col] 50px [col] 50px [col]; grid-auto-columns: 30px; grid-template-rows: 20px";
    Expect.box(cells.box(runner, named, "grid-column: col -4 / span 1"), { x: 0, width: 30 }, "not enough lines counting from the end");
});

suite.test(["grid-column-start", "grid-column"], "prefers the line of a named area to a plain line name (§8.3)", (runner) => {
    const areas = "grid-template-columns: [x] 100px 100px; grid-template-rows: 20px; grid-template-areas: \". x\"";
    Expect.box(cells.box(runner, areas, "grid-column-start: x"), { x: 100, width: 100 }, "x-start before x");
});

suite.test(["grid-row", "grid-column", "grid-area"], "spans from either edge and fills the omitted longhands (§8.1, §8.4)", (runner) => {
    const rows = "grid-template-rows: repeat(8, 10px)";
    Expect.box(cells.box(runner, rows, "grid-row: 2 / span 5"), { y: 10, height: 50 }, "span after start");
    Expect.box(cells.box(runner, rows, "grid-row: span 5 / 7"), { y: 10, height: 50 }, "span before end");
    const grid = "grid-template-columns: repeat(4, 50px); grid-template-rows: 20px 20px 20px";
    Expect.box(cells.box(runner, grid, "grid-area: span 2 / span 3"), { x: 0, y: 0, width: 150, height: 40 }, "automatic area with spans");
    Expect.box(cells.box(runner, grid, "grid-area: 1 / 3 / -1"), { x: 100, y: 0, width: 50, height: 60 }, "column end is auto");
    Expect.box(cells.box(runner, grid, "grid-column-start: 2; grid-column: 3"), { x: 100, width: 50 }, "the shorthand resets the longhand");
});

suite.test(["grid-column-start", "grid-column-end"], "drops the second span and a lone named span counts as one (§8.3.1)", (runner) => {
    const grid = "grid-template-columns: repeat(4, [n] 50px); grid-template-rows: 20px";
    Expect.box(cells.box(runner, grid, "grid-column: span 2 / span 3"), { x: 0, width: 100 }, "end span removed");
    Expect.box(cells.box(runner, grid, "grid-column: span n"), { x: 0, width: 50 }, "named span only");
    Expect.box(cells.box(runner, grid, "grid-column-start: 3; grid-column-start: auto 2"), { x: 100, width: 50 }, "auto is no name");
});

suite.test("grid-auto-flow", "moves past the items locked to a row unless packing is dense (§8.5)", (runner) => {
    const items = "a { grid-row: 1; grid-column: span 2 } b { grid-area: 1 / 2 } d { grid-row: 1 } a, b, d { height: 20px }";
    const page = (flow) => cells.page(runner, "grid-template-columns: 100px 100px 100px; grid-auto-columns: 30px; grid-auto-flow: " + flow,
        items, "<r><c><a/><b/><d/></c></r>");
    const sparse = page("row");
    Expect.box(sparse.box(RED), { x: 200, width: 130 }, "after the occupied column");
    Expect.box(sparse.box(BLUE), { x: 330, width: 30 }, "sparse only moves forward");
    Expect.box(page("row dense").box(BLUE), { x: 0, width: 100 }, "dense goes back");
});

suite.test(["grid-column", "grid-auto-columns"], "widens the implicit grid for the largest automatic span (§8.5)", (runner) => {
    const box = cells.box(runner, "grid-template-columns: 100px; grid-auto-columns: 30px", "grid-column: span 4; height: 20px");
    Expect.box(box, { x: 0, width: 190 }, "three columns added at the end");
});

suite.test("grid-template-columns", "takes the examples of track lists and repeat() (§7.2)", (runner) => {
    const merged = "grid-template-columns: repeat(3, [a] 50px [b]); grid-template-rows: 20px";
    Expect.box(cells.box(runner, merged, "grid-column: a 2"), { x: 50, width: 50 }, "adjacent name lists merge");
    Expect.box(cells.box(runner, merged, "grid-column: b"), { x: 50, width: 50 }, "the merged line has both names");
    const columns = "grid-template-columns: repeat(2, 10px [col-start] 80px [col-end]) 10px; grid-template-rows: 20px";
    Expect.box(cells.box(runner, columns, "grid-column: col-start 2 / col-end 2"), { x: 100, width: 80 }, "named columns between gutters");
    Expect.box(cells.box(runner, "grid-template-rows: calc(4em - 5px)", "grid-row: 1"), { height: 75 }, "calc()");
    Expect.box(cells.box(runner, "grid-template-columns: 100px 1fr 40px 1fr", "grid-column: 2; grid-row: 1; height: 20px"),
        { x: 100, width: 80 }, "fr takes half of the free space");
    Expect.box(cells.box(runner, "grid-template-columns: 200px 1fr 150px", "grid-column: 3; grid-row: 1; height: 20px"),
        { x: 200, width: 150 }, "fr is zero when the other tracks overflow");
});

suite.test("grid-template-columns", "rejects line names and repetitions that the grammar excludes (§7.2)", (runner) => {
    const values = ["[span] 50px", "[auto] 50px", "repeat(2, repeat(2, 20px))", "repeat(auto-fill, 1fr)", "repeat(auto-fit, min-content)",
        "repeat(auto-fill, 20px) repeat(auto-fill, 20px)", "repeat(auto-fill, 20px) 1fr", "minmax(1fr, 100px)", "repeat(0, 20px)"];
    for (const value of values) {
        const container = "grid-template-columns: 40px; grid-template-columns: " + value;
        Expect.box(cells.box(runner, container, "height: 20px"), { x: 0, width: 40 }, value);
    }
});

suite.test("grid-template-rows", "sizes flexible rows from their contents when the height is indefinite (§7.2.4)", (runner) => {
    const page = cells.page(runner, "grid-template-rows: 1fr 2fr", "a, b { height: 20px; align-self: start } b { height: 20px }",
        "<r><c><a/><b/></c></r>");
    Expect.box(page.box(GREEN), { y: 20 }, "the first row is one fraction of 20px");
    const second = cells.page(runner, "grid-template-rows: 1fr 2fr", "a { height: 30px } b { align-self: stretch }", "<r><c><a/><b/></c></r>");
    Expect.box(second.box(GREEN), { y: 30, height: 60 }, "the proportions are kept");
});

suite.test(["grid-template-columns", "grid-template-rows"], "counts auto repetitions from gaps and definite limits (§7.2.3.2)", (runner) => {
    const third = (container) => cells.page(runner, container, "a, b, d { height: 20px }", "<r><c><a/><b/><d/></c></r>").box(BLUE);
    Expect.box(third("grid-template-columns: repeat(auto-fill, 90px); column-gap: 20px"), { x: 0, y: 20 }, "gaps leave room for two");
    Expect.box(third("grid-template-columns: repeat(auto-fill, minmax(auto, 90px))"), { x: 180 }, "a definite maximum is counted");
    Expect.box(third("grid-template-columns: repeat(auto-fill, 400px)"), { x: 0, y: 40 }, "one repetition when all would overflow");
    const rows = (limit) => cells.box(runner, "grid-template-rows: repeat(auto-fill, 30px); " + limit, "grid-row: -2").y;
    Expect.near(rows("height: 100px"), 60, "as many as fit a definite height");
    Expect.near(rows("max-height: 70px"), 30, "as many as fit a maximum");
    Expect.near(rows("min-height: 70px"), 60, "enough to fill a minimum");
    Expect.near(rows("color: black"), 0, "once when nothing is definite");
});

suite.test(["grid-template-columns", "column-gap"], "collapses the empty tracks of auto-fit with their gutters (§7.2.3.2)", (runner) => {
    const box = cells.box(runner, "grid-template-columns: repeat(auto-fit, 90px); column-gap: 10px; justify-content: end",
        "height: 20px");
    Expect.box(box, { x: 210, width: 90 }, "the only track left is at the end");
});

suite.test("grid-template-areas", "tokenizes cells by the longest match and sizes unlisted tracks (§7.3, §7.1)", (runner) => {
    const dots = "grid-template-columns: 100px 100px 100px; grid-template-areas: \"... x .\"";
    Expect.box(cells.box(runner, dots, "grid-area: x; height: 20px"), { x: 100, width: 100 }, "a run of dots is one cell");
    Expect.box(cells.box(runner, "grid-auto-columns: 40px; grid-template-areas: \"x y\"", "grid-area: y; height: 20px"),
        { x: 40, width: 40 }, "columns from the areas take grid-auto-columns");
    Expect.box(cells.box(runner, "grid-template-rows: 20px; grid-auto-rows: 30px; grid-template-areas: \"x\" \"y\"", "grid-area: y"),
        { y: 20, height: 30 }, "rows beyond the template take grid-auto-rows");
    Expect.box(cells.box(runner, "grid-template-columns: 50px 50px 50px; grid-template-areas: \"x\"", "grid-column: -1 / -2; height: 20px"),
        { x: 100, width: 50 }, "the template with more tracks sizes the explicit grid");
    Expect.box(cells.box(runner, "grid-template-columns: 40px; grid-template-areas: \"x\"; grid-template-areas: \"x $\"", "grid-area: x"),
        { width: 40 }, "a trash token is an error");
    Expect.box(cells.box(runner, "grid-template-columns: 50px 70px; grid-template-areas: \"0 1st\"", "grid-area: \\31 st; height: 20px"),
        { x: 50, width: 70 }, "a name that needs escapes");
});

suite.test(["grid-area", "grid-template-columns"], "forms an area from lines named -start and -end (§7.3.3)", (runner) => {
    const lines = "grid-template-columns: 50px [z-start] 70px [z-end] 50px; grid-template-rows: 10px [z-start] 20px [z-end]";
    Expect.box(cells.box(runner, lines, "grid-area: z"), { x: 50, y: 10, width: 70, height: 20 }, "implicitly named area");
});

suite.test(["grid-template", "grid"], "takes the areas form examples and resets as each shorthand says (§7.4, §7.8)", (runner) => {
    const form = "grid: \"H H\" \"A B\" \"F F\" 30px / auto 1fr";
    Expect.box(cells.box(runner, form, "grid-area: F"), { x: 0, width: 300, height: 30 }, "sized last row");
    const listed = "grid-template: [header-top] \"a a a\" [header-bottom] [main-top] \"b b b\" 40px [main-bottom] / 50px 1fr 50px";
    Expect.box(cells.box(runner, listed, "grid-row: header-bottom / main-bottom; grid-column: 2"), { x: 50, width: 200, height: 40 },
        "names before and after the sizes");
    const repeated = "grid-template-columns: 40px; grid-template: \"a\" / repeat(2, 20px)";
    Expect.box(cells.box(runner, repeated, "height: 20px"), { width: 40 }, "no repeat() in the areas form");
    const kept = "grid-auto-rows: 25px; grid-template: none";
    Expect.box(cells.box(runner, kept, "grid-row: 1"), { height: 25 }, "grid-template keeps the implicit properties");
    const reset = "grid-auto-rows: 25px; grid: none; height: 100px";
    Expect.box(cells.box(runner, reset, "grid-row: 1"), { height: 100 }, "grid resets them");
    const gap = "column-gap: 10px; grid: none / 50px 50px";
    Expect.box(cells.box(runner, gap, "grid-column: 2; height: 20px"), { x: 60, width: 50 }, "grid leaves the gutters");
    Expect.box(cells.box(runner, "grid: none / auto-flow 40px", "grid-column: 2; height: 20px"), { x: 40, width: 40 }, "none / auto-flow");
});

suite.test("display", "inline-grid sits in a line, is as wide as its tracks and becomes a grid when floated (§5.1, §5.2)", (runner) => {
    const render = (css) => runner.render({
        xml: "<r><p>ab<c><a/><d/></c></p></r>", css: "p { display: block; margin: 0 } c { display: inline-grid; grid-template-columns: 30px 40px;"
            + " column-gap: 5px; background: " + GREEN + " } a, d { display: block; height: 20px } a { background: " + RED + " } d { background: "
            + BLUE + " } " + css
    }).page();
    const inline = render("");
    Expect.box(inline.box(RED), { x: 24, width: 30 }, "after the text");
    Expect.box(inline.box(GREEN), { x: 24, width: 75 }, "tracks and gutters");
    Expect.box(render("c { float: right }").box(GREEN), { x: 325, width: 75 }, "floated");
});

suite.test("display", "keeps floats and margins outside the grid container (§5.1)", (runner) => {
    const page = runner.render({
        xml: "<r><f/><c><a/></c></r>", css: "f { float: left; width: 50px; height: 40px } c { display: grid; width: 200px; background: " + GREEN
            + " } a { display: block; height: 20px; margin-top: 15px; background: " + RED + "; vertical-align: bottom }"
    }).page();
    Expect.near(page.box(RED).y - page.box(GREEN).y, 15, "the margin stays inside");
    Expect.box(page.box(RED), { height: 20 }, "vertical-align has no effect");
});

suite.test("display", "blockifies items and never splits an inline child around blocks (§6, §6.1)", (runner) => {
    const page = runner.render({
        xml: "<r><c><s>one<q>two</q>three</s><k/><k/></c></r>", css: "c { display: grid; width: 300px } s { display: inline } q { display: block } "
            + "k { display: table-cell; height: 10px; background: " + RED + " }"
    }).page();
    assert.deepEqual(page.strings(), ["one", "two", "three"], "anonymous blocks inside one item");
    const boxes = page.boxes(RED);
    assert.equal(boxes.length, 2, "two items");
    assert.ok(boxes[1].y > boxes[0].y + 9, "table cells are not wrapped in a table");
    Expect.near(boxes[0].width, 300, "blockified");
});

suite.test(["grid-area", "margin"], "resolves percentage margins and paddings against the width of the grid area (§6.4)", (runner) => {
    const box = cells.box(runner, "grid-template-columns: 200px; grid-template-rows: 100px", "margin-top: 10%; margin-bottom: 0");
    Expect.box(box, { y: 20, height: 80, width: 200 }, "of 200px, not of 100px");
});

suite.test("grid-area", "stretches by default and sizes to fit when aligned (§6.2)", (runner) => {
    const container = "grid-template-columns: 200px; grid-template-rows: 60px";
    const at = (css) => cells.page(runner, container, "a { " + css + " }", "<r><c><a>ab</a></c></r>").box(RED);
    Expect.box(at(""), { width: 200, height: 60 }, "normal");
    Expect.box(at("justify-self: start; align-self: start"), { width: 24, height: 20 }, "fit-content");
});

suite.test("grid-area", "uses the natural size of an image unless it stretches (§6.2)", (runner) => {
    const image = (css) => runner.render({
        xml: "<r><c><a/></c></r>", css: "c { display: grid; grid-template-columns: 200px; grid-template-rows: 60px } "
            + "a { content: url(mark.png); " + css + " }", files: { "mark.png": new PngWriter().solid(10, 10, [255, 0, 0]) }
    }).page().images()[0].visible;
    Expect.box(image(""), { width: 10, height: 10 }, "normal");
    Expect.box(image("justify-self: stretch; align-self: stretch"), { width: 200, height: 60 }, "stretch");
});

suite.test("grid-template-columns", "clamps the automatic minimum by fixed maximums and zeroes it for scroll containers (§6.6)", (runner) => {
    const at = (container, item) => cells.page(runner, container + "; width: 60px", "a { " + item + " }", "<r><c><a>abcdefgh</a><b/></c></r>")
        .box(GREEN).x;
    Expect.near(at("grid-template-columns: auto 20px", ""), 96, "content-based minimum");
    Expect.near(at("grid-template-columns: auto 20px", "overflow: hidden"), 40, "no minimum for a scroll container");
    Expect.near(at("grid-template-columns: minmax(auto, 30px) 20px", ""), 30, "clamped by a fixed maximum");
    Expect.near(at("grid-template-columns: auto 20px", "min-width: 0"), 40, "an explicit minimum");
});

suite.test("grid-template-columns", "lengths, percentages and flexible tracks", (runner) => {
    const at = (value) => fixture.render(runner, "a, b, d { height: 20px } c { grid-template-columns: " + value + " }");
    fixture.expect(at("40px 60px 80px"), [[0, 0, 40, 20], [40, 0, 60, 20], [100, 0, 80, 20]], "lengths");
    fixture.expect(at("10% 20% 50%"), [[0, 0, 30, 20], [30, 0, 60, 20], [90, 0, 150, 20]], "percentages");
    fixture.expect(at("1fr 2fr 3fr"), [[0, 0, 50, 20], [50, 0, 100, 20], [150, 0, 150, 20]], "fr");
    fixture.expect(at("60px 1fr 1fr"), [[0, 0, 60, 20], [60, 0, 120, 20], [180, 0, 120, 20]], "fixed and fr");
    // §7.2.4: when the flex factors add up to less than one, only that fraction of the space is used.
    fixture.expect(at("0.25fr 0.25fr 0.25fr"), [[0, 0, 75, 20], [75, 0, 75, 20], [150, 0, 75, 20]], "fr below one");
    fixture.expect(at("repeat(3, 50px)"), [[0, 0, 50, 20], [50, 0, 50, 20], [100, 0, 50, 20]], "repeat");
    fixture.expect(at("minmax(100px, 1fr) minmax(20px, 40px) 1fr"), [[0, 0, 130, 20], [130, 0, 40, 20], [170, 0, 130, 20]], "minmax");
    fixture.expect(at("none"), [[0, 0, 300, 20], [0, 20, 300, 20], [0, 40, 300, 20]], "none");
    fixture.expect(at("40px; grid-template-columns: -10px"), [[0, 0, 40, 20], [0, 20, 40, 20], [0, 40, 40, 20]], "negative is invalid");
});

suite.test("grid-template-columns", "content sized tracks", (runner) => {
    const xml = "<r><c><a>abcd ef</a><b>ab</b><d>a</d></c></r>";
    const at = (value) => fixture.render(runner, "c { grid-template-columns: " + value + "; justify-content: start }", xml);
    fixture.expect(at("min-content max-content auto"), [[0, 0, 48, 40], [48, 0, 24, 40], [72, 0, 12, 40]], "intrinsic keywords");
    fixture.expect(at("max-content fit-content(10px) 50px"), [[0, 0, 84, 20], [84, 0, 24, 20], [108, 0, 50, 20]], "fit-content");
    const stretched = fixture.render(runner, "c { grid-template-columns: auto auto auto }", xml);
    // §11.8: auto tracks share the free space equally, after their max-content sizes of 84, 24 and 12px.
    fixture.expect(stretched, [[0, 0, 144, 20], [144, 0, 84, 20], [228, 0, 72, 20]], "stretched auto");
});

suite.test("grid-template-columns", "auto-fill and auto-fit repetitions", (runner) => {
    const items = "a, b, d { height: 20px } ";
    fixture.expect(fixture.render(runner, items + "c { grid-template-columns: repeat(auto-fill, 70px) }"),
        [[0, 0, 70, 20], [70, 0, 70, 20], [140, 0, 70, 20]], "auto-fill");
    fixture.expect(fixture.render(runner, items + "c { grid-template-columns: repeat(auto-fill, minmax(70px, 1fr)) }"),
        [[0, 0, 75, 20], [75, 0, 75, 20], [150, 0, 75, 20]], "auto-fill keeps empty tracks");
    fixture.expect(fixture.render(runner, items + "c { grid-template-columns: repeat(auto-fit, minmax(70px, 1fr)) }"),
        [[0, 0, 100, 20], [100, 0, 100, 20], [200, 0, 100, 20]], "auto-fit collapses empty tracks");
});

suite.test("grid-template-rows", "sizes the rows", (runner) => {
    const at = (value) => fixture.render(runner, "c { height: 200px; grid-template-rows: " + value + " }");
    fixture.expect(at("20px 40px 60px"), [[0, 0, 300, 20], [0, 20, 300, 40], [0, 60, 300, 60]], "lengths");
    fixture.expect(at("10% 1fr 3fr"), [[0, 0, 300, 20], [0, 20, 300, 45], [0, 65, 300, 135]], "percentage and fr");
    fixture.expect(at("repeat(2, 30px) minmax(10px, 1fr)"), [[0, 0, 300, 30], [0, 30, 300, 30], [0, 60, 300, 140]], "repeat and minmax");
});

suite.test("grid-template-areas", "names areas that grid-area places items in", (runner) => {
    const page = fixture.render(runner, "c { grid-template-columns: 100px 200px; grid-template-rows: 20px 20px; grid-template-areas: \"head head\" \"side main\" }"
        + " a { grid-area: main } b { grid-area: head } d { grid-area: side }");
    fixture.expect(page, [[100, 20, 200, 20], [0, 0, 300, 20], [0, 20, 100, 20]], "areas");
    const dots = fixture.render(runner, "c { grid-template-columns: 100px 100px 100px; grid-template-rows: 20px; grid-template-areas: \"x ... y\" }"
        + " a { grid-area: x } b { grid-area: y } d { grid-column: 2; grid-row: 1 }");
    fixture.expect(dots, [[0, 0, 100, 20], [200, 0, 100, 20], [100, 0, 100, 20]], "null cell");
});

suite.test("grid-template-areas", "a string list that is not rectangular or has unequal rows is invalid", (runner) => {
    for (const value of ["\"a a\" \"b a\"", "\"a a\" \"b\"", "\"a b a\""]) {
        const page = fixture.render(runner, "c { grid-template-columns: 100px; grid-template-areas: \"x\"; grid-template-areas: " + value
            + " } a { grid-area: x } a, b, d { height: 20px }");
        Expect.box(page.box(RED), { x: 0, y: 0, width: 100 }, value);
    }
});

suite.test("grid-template", "sets rows, columns and areas", (runner) => {
    const items = "a { grid-area: m } b { grid-area: h } d { grid-area: s } ";
    const areas = [[100, 20, 200, 40], [0, 0, 300, 20], [0, 20, 100, 40]];
    fixture.expect(fixture.render(runner, items + "c { grid-template: \"h h\" 20px \"s m\" 40px / 100px 200px }"), areas, "areas form");
    const plain = "a, b, d { height: 100% } ";
    fixture.expect(fixture.render(runner, plain + "c { grid-template: 20px 40px / 100px 200px }"),
        [[0, 0, 100, 20], [100, 0, 200, 20], [0, 20, 100, 40]], "rows and columns");
    fixture.expect(fixture.render(runner, "a, b, d { height: 20px } c { grid-template-columns: 50px; grid-template: none }"),
        [[0, 0, 300, 20], [0, 20, 300, 20], [0, 40, 300, 20]], "none");
    fixture.expect(fixture.render(runner, plain + "c { grid-template: 20px 40px / 100px 200px; grid-template: 1px 2px }"),
        [[0, 0, 100, 20], [100, 0, 200, 20], [0, 20, 100, 40]], "missing slash is invalid");
});

suite.test("grid-auto-rows", "sizes implicit rows, repeating the list", (runner) => {
    fixture.expect(fixture.render(runner, "c { grid-auto-rows: 30px 50px }"), [[0, 0, 300, 30], [0, 30, 300, 50], [0, 80, 300, 30]], "pattern");
    fixture.expect(fixture.render(runner, "c { grid-template-rows: 20px; grid-auto-rows: minmax(40px, auto) }"),
        [[0, 0, 300, 20], [0, 20, 300, 40], [0, 60, 300, 40]], "after the explicit row");
    // §7.6: tracks before the explicit grid take the list backwards from its end.
    fixture.expect(fixture.render(runner, "c { grid-template-rows: 20px; grid-auto-rows: 30px 50px } a { grid-row: -4 } b { grid-row: -3 } d { grid-row: 1 }"),
        [[0, 0, 300, 30], [0, 30, 300, 50], [0, 80, 300, 20]], "leading implicit rows");
});

suite.test("grid-auto-columns", "sizes implicit columns", (runner) => {
    fixture.expect(fixture.render(runner, "a, b, d { height: 20px } c { grid-auto-flow: column; grid-auto-columns: 30px 50px }"),
        [[0, 0, 30, 20], [30, 0, 50, 20], [80, 0, 30, 20]], "pattern");
});

suite.test("grid-auto-flow", "row, column and dense packing", (runner) => {
    const base = "c { grid-template-columns: 100px 100px 100px; grid-template-rows: 20px 20px } a { grid-column: span 2 } b { grid-column: span 2 } ";
    fixture.expect(fixture.render(runner, base), [[0, 0, 200, 20], [0, 20, 200, 20], [200, 20, 100, 20]], "sparse keeps order");
    fixture.expect(fixture.render(runner, base + "c { grid-auto-flow: row dense }"), [[0, 0, 200, 20], [0, 20, 200, 20], [200, 0, 100, 20]], "dense");
    fixture.expect(fixture.render(runner, base + "c { grid-auto-flow: dense }"), [[0, 0, 200, 20], [0, 20, 200, 20], [200, 0, 100, 20]], "dense alone");
    const column = "c { grid-template-columns: 100px 100px 100px; grid-template-rows: 20px 20px; grid-auto-flow: column } ";
    fixture.expect(fixture.render(runner, column), [[0, 0, 100, 20], [0, 20, 100, 20], [100, 0, 100, 20]], "column");
    fixture.expect(fixture.render(runner, column + "c { grid-auto-flow: row column }"),
        [[0, 0, 100, 20], [0, 20, 100, 20], [100, 0, 100, 20]], "invalid value");
});

suite.test("grid", "sets the template or the implicit grid and resets the rest", (runner) => {
    const items = "a, b, d { height: 100% } ";
    fixture.expect(fixture.render(runner, items + "c { grid: 20px 40px / 100px 200px }"), [[0, 0, 100, 20], [100, 0, 200, 20], [0, 20, 100, 40]], "template");
    fixture.expect(fixture.render(runner, items + "c { grid: auto-flow 30px / 100px 200px }"), [[0, 0, 100, 30], [100, 0, 200, 30], [0, 30, 100, 30]],
        "auto rows");
    fixture.expect(fixture.render(runner, items + "c { grid: 30px / auto-flow 40px }"), [[0, 0, 40, 30], [40, 0, 40, 30], [80, 0, 40, 30]], "auto columns");
    fixture.expect(fixture.render(runner, "a, b, d { height: 20px } c { grid-auto-flow: column; grid-auto-rows: 90px; grid: none }"),
        [[0, 0, 300, 20], [0, 20, 300, 20], [0, 40, 300, 20]], "resets implicit properties");
    fixture.expect(fixture.render(runner, "a { grid-column: span 2 } b { grid-column: span 2 } a, b, d { height: 20px } "
        + "c { grid: auto-flow dense 20px / 100px 100px 100px }"), [[0, 0, 200, 20], [0, 20, 200, 20], [200, 0, 100, 20]], "dense");
});

const PLACEMENT = "c { grid-template-columns: [one] 50px [two] 60px [three] 70px [four] 80px [five]; grid-template-rows: 20px 20px 20px } "
    + "b, d { grid-row: 3 } ";

for (const [property, cases] of [
    ["grid-column-start", [["2", 50, 60], ["-1", 260, 40], ["-2", 180, 80], ["three", 110, 70]]],
    ["grid-column-end", [["3", 50, 60], ["-1", 180, 80], ["three", 50, 60], ["span 1", 0, 50]]]
]) {
    for (const [value, x, width] of cases) {
        suite.test(property, "the line " + value, (runner) => {
            // Starting at line -1, the last explicit one, adds an implicit auto column that takes the 40px left.
            const page = fixture.render(runner, PLACEMENT + "a { grid-row: 1; " + property + ": " + value + " }");
            Expect.box(page.box(RED), { x, width }, value);
        });
    }
}

suite.test(["grid-column-start", "grid-column-end"], "spans, names and crossed lines", (runner) => {
    const at = (css) => fixture.render(runner, PLACEMENT + "a { grid-row: 1; " + css + " }").box(RED);
    Expect.box(at("grid-column-start: 2; grid-column-end: span 2"), { x: 50, width: 130 }, "span after start");
    Expect.box(at("grid-column-start: span 2; grid-column-end: 4"), { x: 50, width: 130 }, "span before end");
    Expect.box(at("grid-column-start: span two; grid-column-end: four"), { x: 50, width: 130 }, "span to a name");
    Expect.box(at("grid-column-start: 4; grid-column-end: 2"), { x: 50, width: 130 }, "lines are swapped");
    Expect.box(at("grid-column-start: 2; grid-column-end: 2"), { x: 50, width: 60 }, "same line drops the end");
    Expect.box(at("grid-column-start: 2; grid-column-start: 0"), { x: 50, width: 60 }, "zero is invalid");
    Expect.box(at("grid-column-start: 2; grid-column-start: span -1"), { x: 50, width: 60 }, "negative span is invalid");
});

for (const property of ["grid-row-start", "grid-row-end"]) {
    suite.test(property, "places a row edge by line, negative line and span", (runner) => {
        const at = (value) => fixture.render(runner, "c { grid-template-rows: 20px 30px 40px } a { " + property + ": " + value + " }",
            "<r><c><a/></c></r>").box(RED);
        const expected = property === "grid-row-start"
            ? [["2", 20, 30], ["-2", 50, 40], ["span 1", 0, 20]]
            : [["3", 20, 30], ["-1", 50, 40], ["span 2", 0, 50]];
        for (const [value, y, height] of expected) {
            Expect.box(at(value), { y, height }, value);
        }
    });
}

suite.test("grid-column", "takes a start line and an end line", (runner) => {
    const at = (value) => fixture.render(runner, PLACEMENT + "a { grid-row: 1; grid-column: " + value + " }").box(RED);
    Expect.box(at("2 / 4"), { x: 50, width: 130 }, "two lines");
    Expect.box(at("2"), { x: 50, width: 60 }, "one line");
    Expect.box(at("1 / -1"), { x: 0, width: 260 }, "full width");
    Expect.box(at("2 / span 3"), { x: 50, width: 210 }, "span");
    // §8.4: an omitted end takes the start when it is a name.
    Expect.box(at("two"), { x: 50, width: 60 }, "name");
});

suite.test("grid-row", "takes a start line and an end line", (runner) => {
    const at = (value) => fixture.render(runner, "c { grid-template-rows: 20px 30px 40px } a { grid-row: " + value + " }", "<r><c><a/></c></r>").box(RED);
    Expect.box(at("2 / 4"), { y: 20, height: 70 }, "two lines");
    Expect.box(at("3"), { y: 50, height: 40 }, "one line");
    Expect.box(at("span 2 / 4"), { y: 20, height: 70 }, "span first");
});

suite.test("grid-area", "takes row start, column start, row end and column end", (runner) => {
    const at = (value) => fixture.render(runner, "c { grid-template-columns: 100px 100px 100px; grid-template-rows: 20px 30px 40px } a { grid-area: "
        + value + " }", "<r><c><a/></c></r>").box(RED);
    Expect.box(at("2 / 1 / 4 / 3"), { x: 0, y: 20, width: 200, height: 70 }, "four");
    Expect.box(at("2 / 3 / 4"), { x: 200, y: 20, width: 100, height: 70 }, "three");
    Expect.box(at("2 / 3"), { x: 200, y: 20, width: 100, height: 30 }, "two");
    Expect.box(at("3"), { x: 0, y: 50, width: 100, height: 40 }, "one");
});

suite.test(["grid-row", "grid-column", "grid-area"], "items outside the explicit grid add implicit tracks", (runner) => {
    const page = fixture.render(runner, "c { grid-template-columns: 100px; grid-template-rows: 20px; grid-auto-columns: 50px; grid-auto-rows: 10px }"
        + " a { grid-area: 3 / 3 }", "<r><c><a/></c></r>");
    Expect.box(page.box(RED), { x: 150, y: 30, width: 50, height: 10 }, "implicit area");
});

suite.test("grid-template-columns", "repeats a track list and lets the minimum of minmax() win", (runner) => {
    const at = (value) => fixture.render(runner, "a, b, d { height: 20px } c { grid-template-columns: " + value + " }");
    fixture.expect(at("repeat(2, 20px 30px)"), [[0, 0, 20, 20], [20, 0, 30, 20], [50, 0, 20, 20]], "repeated list");
    fixture.expect(at("minmax(80px, 40px) 50px 60px"), [[0, 0, 80, 20], [80, 0, 50, 20], [130, 0, 60, 20]], "maximum below minimum");
});

suite.test(["grid-template-areas", "grid-column-start", "grid-row-start"], "areas name their edge lines", (runner) => {
    const page = fixture.render(runner, "c { grid-template-columns: 100px 200px; grid-template-rows: 20px 30px; grid-template-areas: \"x y\" \"x y\" }"
        + " a { grid-column: y-start / y-end; grid-row: 1 } b { grid-column: x-start; grid-row: y-start } d { grid-column: 2; grid-row: 2 }");
    fixture.expect(page, [[100, 0, 200, 20], [0, 0, 100, 20], [100, 20, 200, 30]], "implicit line names");
});

suite.test(["grid-template", "grid"], "keeps the line names written around the rows of the areas form", (runner) => {
    for (const property of ["grid-template", "grid"]) {
        const page = fixture.render(runner, "c { " + property + ": [top] \"a b\" 20px [middle] \"a b\" 30px [bottom] / 100px 200px } "
            + "a { grid-column: 1; grid-row: middle / bottom } b { grid-column: 2; grid-row: top / middle } d { grid-column: 2; grid-row: middle }");
        fixture.expect(page, [[0, 20, 100, 30], [100, 0, 200, 20], [100, 20, 200, 30]], property);
    }
});

suite.test("grid-auto-flow", "packs columns densely", (runner) => {
    const base = "c { grid-template-columns: 100px 100px 100px; grid-template-rows: 20px 20px; grid-auto-flow: column dense } "
        + "a { grid-row: span 2 } b { grid-row: 2; grid-column: 3 } ";
    fixture.expect(fixture.render(runner, base), [[0, 0, 100, 40], [200, 20, 100, 20], [100, 0, 100, 20]], "column dense");
});

suite.test(["grid-row", "grid-column"], "places items in order-modified document order", (runner) => {
    const page = fixture.render(runner, "c { grid-template-columns: 100px 100px 100px } a, b, d { height: 20px } d { order: -1 }");
    fixture.expect(page, [[100, 0, 100, 20], [200, 0, 100, 20], [0, 0, 100, 20]], "order");
});

suite.test(["grid-auto-flow", "grid-column", "grid-row"], "places items with a definite position first, then moves the cursor", (runner) => {
    const base = "c { grid-template-columns: 100px 100px 100px } a, b, d { height: 20px } ";
    fixture.expect(fixture.render(runner, base + "b { grid-row: 1 }"), [[100, 0, 100, 20], [0, 0, 100, 20], [200, 0, 100, 20]], "definite row");
    fixture.expect(fixture.render(runner, base + "a { grid-column: 3 } b { grid-column: 1 }"),
        [[200, 0, 100, 20], [0, 20, 100, 20], [100, 20, 100, 20]], "definite column");
});

suite.test(["grid-column-start", "grid-column-end", "grid-column"], "counts repeated line names", (runner) => {
    const at = (value) => fixture.render(runner, "c { grid-template-columns: repeat(3, [col] 50px) } a { grid-row: 1; grid-column: " + value + " }",
        "<r><c><a/></c></r>").box(RED);
    Expect.box(at("col 2"), { x: 50, width: 50 }, "second line of that name");
    Expect.box(at("2 col"), { x: 50, width: 50 }, "either order");
    Expect.box(at("col -1"), { x: 100, width: 50 }, "counted from the end");
    Expect.box(at("1 / span col 2"), { x: 0, width: 100 }, "span by name");
});

suite.test(["grid-row", "grid-column", "grid-area"], "position absolute children against their grid area", (runner) => {
    const base = "c { position: relative; grid-template-columns: 100px 200px; grid-template-rows: 20px 30px } "
        + "a { position: absolute; left: 0; top: 0; width: 100%; height: 100%; ";
    const at = (css) => fixture.render(runner, base + css + " }", "<r><c><a/></c></r>").box(RED);
    Expect.box(at("grid-column: 2; grid-row: 2"), { x: 100, y: 20, width: 200, height: 30 }, "area");
    Expect.box(at("grid-column: auto / 2"), { x: 0, width: 100 }, "auto line is the padding edge");
});

suite.test("grid-template-columns", "gives flexible tracks at least their min-content size", (runner) => {
    const xml = "<r><c><a>abcdefgh</a><b>a</b></c></r>";
    const at = (value) => fixture.render(runner, "c { width: 150px; grid-template-columns: " + value + " }", xml);
    Expect.box(at("1fr 1fr").box(GREEN), { x: 96, width: 54 }, "automatic minimum");
    Expect.box(at("minmax(0, 1fr) minmax(0, 1fr)").box(GREEN), { x: 75, width: 75 }, "zero minimum");
});

suite.test("grid-template-columns", "clamps fit-content() between the content sizes", (runner) => {
    const page = fixture.render(runner, "c { grid-template-columns: fit-content(60px) 50px; justify-content: start }",
        "<r><c><a>abcd ef</a><b/></c></r>");
    Expect.box(page.box(GREEN), { x: 60 }, "limit");
});

suite.test("grid-template-rows", "treats a percentage of an indefinite height as auto", (runner) => {
    const page = fixture.render(runner, "c { grid-template-rows: 50% } a { height: 20px }", "<r><c><a/></c></r>");
    Expect.box(page.box(RED), { y: 0, height: 20 }, "auto");
});

suite.test("grid-auto-flow", "wraps bare text in an anonymous item and ignores float on items", (runner) => {
    const page = fixture.render(runner, "a { height: 20px; float: right; width: 40px }", "<r><c>hi<a/></c></r>");
    Expect.box(page.box(RED), { x: 0, y: 20, width: 40 }, "second row, not floated");
});

suite.test("grid-area", "lets z-index order items without positioning", (runner) => {
    const at = (extra) => fixture.render(runner, "a, b { grid-area: 1 / 1; height: 20px } " + extra, "<r><c><a/><b/></c></r>").colorAt(10, 10);
    Expect.color(at(""), GREEN, "document order");
    Expect.color(at("a { z-index: 1 }"), RED, "z-index");
});

suite.test("grid-area", "distributes auto margins of items", (runner) => {
    const at = (margin) => fixture.render(runner, "a { width: 40px; height: 20px; margin: " + margin + " } c { grid-template-rows: 60px }",
        "<r><c><a/></c></r>").box(RED);
    Expect.box(at("0 0 0 auto"), { x: 260, y: 0 }, "left");
    Expect.box(at("auto"), { x: 130, y: 20 }, "both axes");
});

suite.test(["grid-template-columns", "grid-template-rows"], "subgrid inherits the gaps and line names of the parent", (runner) => {
    const page = fixture.render(runner, "c { width: 320px; column-gap: 10px; grid-template-columns: [x] 50px [y] 100px [z] 150px } "
        + "s { display: grid; grid-column: 1 / 4; grid-template-columns: subgrid } a, b, d { height: 20px; grid-row: 1 } "
        + "a { grid-column: x } b { grid-column: y } d { grid-column: z }", "<r><c><s><a/><b/><d/></s></c></r>");
    fixture.expect(page, [[0, 0, 50, 20], [60, 0, 100, 20], [170, 0, 150, 20]], "gaps and names");
});

suite.test(["grid-template-columns", "grid-template-rows"], "subgrid takes the tracks of the parent grid", (runner) => {
    const page = fixture.render(runner, "c { grid-template-columns: 50px 100px 150px; grid-template-rows: 20px 30px } s { display: grid; grid-column: 1 / 4;"
        + " grid-row: 1 / 3; grid-template-columns: subgrid; grid-template-rows: subgrid }", "<r><c><s><a/><b/><d/></s></c></r>");
    fixture.expect(page, [[0, 0, 50, 20], [50, 0, 100, 20], [150, 0, 150, 20]], "subgrid");
});

const THREE = "grid-template-columns: 50px 60px 70px";
const SUB = "s { display: grid; grid-template-columns: subgrid; background: #888888 } ";
const NESTED = "<r><c><s><a/><b/></s></c></r>";

suite.test(["grid-template-columns", "column-gap"], "centres a subgrid gutter on the parent gutter as in the specification example (§9)", (runner) => {
    const cases = [["normal", 100, 150, 150], ["50px", 100, 150, 150], ["0", 125, 125, 175], ["25px", 112.5, 137.5, 162.5],
        ["75px", 87.5, 162.5, 137.5]];
    for (const [gap, left, x, right] of cases) {
        const page = cells.page(runner, "column-gap: 50px; grid-template-columns: 100px 1fr",
            SUB + "s { grid-column: 1 / 3; column-gap: " + gap + " } a, b { grid-row: 1; height: 20px }", NESTED);
        Expect.box(page.box(RED), { x: 0, width: left }, "left item, " + gap);
        Expect.box(page.box(GREEN), { x, width: right }, "right item, " + gap);
    }
});

suite.test(["grid-template-columns", "grid-column"], "numbers lines from the subgrid and creates no implicit tracks (§9)", (runner) => {
    const numbered = cells.page(runner, THREE, SUB + "s { grid-column: 2 / 4 } a, b { grid-row: 1; height: 20px } a { grid-column: 1 } "
        + "b { grid-column: -2 }", NESTED);
    Expect.box(numbered.box(RED), { x: 50, width: 60 }, "line 1 is the first line of the subgrid");
    Expect.box(numbered.box(GREEN), { x: 110, width: 70 }, "negative lines end at the subgrid");
    const clamped = cells.page(runner, THREE, SUB + "s { grid-column: 2 } a { grid-column: 2 / span 3; height: 20px }", "<r><c><s><a/></s></c></r>");
    Expect.box(clamped.box(RED), { x: 50, width: 60 }, "forced into the only track");
});

suite.test("grid-template-columns", "adds local line names to a subgrid and takes its automatic span from them (§7.2, §9)", (runner) => {
    const local = cells.page(runner, THREE, SUB + "s { grid-column: 1 / 4; grid-template-columns: subgrid [p] [q] [r] [u] [v] } "
        + "a { grid-column: q; height: 20px }", "<r><c><s><a/></s></c></r>");
    Expect.box(local.box(RED), { x: 50, width: 60 }, "local names, excess ignored");
    const filled = cells.page(runner, THREE, SUB + "s { grid-column: 1 / 4; grid-template-columns: subgrid [e] repeat(auto-fill, [f]) } "
        + "a { grid-column: f 2; height: 20px }", "<r><c><s><a/></s></c></r>");
    Expect.box(filled.box(RED), { x: 110, width: 70 }, "auto-fill names each remaining line");
    const width = (value) => cells.page(runner, THREE, SUB + "s { grid-template-columns: " + value + " } a { height: 20px }",
        "<r><c><s><a/></s></c></r>").box("#888888").width;
    Expect.near(width("subgrid [] [] []"), 110, "three lines are two tracks");
    Expect.near(width("subgrid"), 50, "floored at one track");
    const spanned = cells.page(runner, THREE, SUB + "s { grid-column: 1 / 3; grid-template-columns: subgrid [] [] [] [] [] } a { height: 20px }",
        "<r><c><s><a/></s></c></r>");
    Expect.near(spanned.box("#888888").width, 110, "an explicit span ignores the template");
});

suite.test("grid-template-columns", "treats subgrid as none without a parent grid to take tracks from (§7.2, §9)", (runner) => {
    const alone = cells.page(runner, "grid-template-columns: subgrid", "a, b { height: 20px }", "<r><c><a/><b/></c></r>");
    Expect.box(alone.box(GREEN), { x: 0, y: 20, width: 300 }, "no parent grid");
    const contained = cells.page(runner, THREE, SUB + "s { grid-column: 1 / 3; contain: layout } a, b { height: 20px }", NESTED);
    Expect.box(contained.box(GREEN), { x: 0, y: 20, width: 110 }, "an independent formatting context");
    const positioned = cells.page(runner, THREE, SUB + "s { position: absolute; left: 0; top: 0; width: 80px } a, b { height: 20px }", NESTED);
    Expect.box(positioned.box(GREEN), { x: 0, y: 20, width: 80 }, "absolutely positioned");
});

suite.test(["grid-template-columns", "padding", "margin"], "adds the edges of a subgrid to the items that size the parent (§9)", (runner) => {
    for (const edge of ["padding", "margin"]) {
        const page = cells.page(runner, "grid-template-columns: auto auto; justify-content: start",
            SUB + "s { grid-column: 1 / 3; " + edge + ": 0 10px } a, b { grid-row: 1 }", "<r><c><s><a>ab</a><b>a</b></s></c></r>");
        Expect.box(page.box(RED), { x: 10, width: 24 }, edge + " first track");
        Expect.box(page.box(GREEN), { x: 34, width: 12 }, edge + " second track");
    }
});

suite.test(["grid-template-columns", "justify-self"], "always stretches a subgrid in its subgridded axis (§9)", (runner) => {
    const page = cells.page(runner, THREE, SUB + "s { grid-column: 1 / 3; width: 10px; justify-self: center; justify-content: end } "
        + "a { height: 20px }", "<r><c><s><a/></s></c></r>");
    Expect.box(page.box("#888888"), { x: 0, width: 110 }, "width and justify-self ignored");
    Expect.box(page.box(RED), { x: 0, width: 50 }, "justify-content ignored");
});

suite.test(["grid-template-columns", "grid-template-areas"], "inherits line and area names through nested subgrids (§9 example)", (runner) => {
    const page = runner.render({
        xml: "<r><c><m><i><a/><b/></i><d/></m></c></r>", css: "c { display: grid; width: 300px; grid-template-columns: [outer-edge] 20px "
            + "[main-start] 100px [center] 100px 50px [main-end]; grid-template-areas: \"gutter info info photos\" } "
            + "m, i { display: grid; grid-template-columns: subgrid } m { grid-column: main-start / main-end } i { grid-column: center / -1 } "
            + "a, b, d { display: block; height: 20px } a { grid-row: 1; grid-column: info-start / info-end; background: " + RED
            + " } b { grid-row: 1; grid-column: photos; background: " + GREEN + " } d { grid-column: info; background: " + BLUE + " }"
    }).page();
    Expect.box(page.box(RED), { x: 120, width: 100 }, "the part of info the inner grid overlaps");
    Expect.box(page.box(GREEN), { x: 220, width: 50 }, "photos");
    Expect.box(page.box(BLUE), { x: 20, width: 200 }, "info in the middle grid");
});

const OUT = "a { position: absolute; left: 0; top: 0; width: 100%; height: 100% } ";

suite.test(["grid-column", "grid-column-start", "grid-column-end"], "uses padding edges for auto and missing lines of absolute boxes (§10.1)", (runner) => {
    const at = (css) => cells.page(runner, "position: relative; padding: 10px; column-gap: 10px; grid-template-columns: 100px 100px; "
        + "grid-template-rows: 40px", OUT + "a { " + css + " }", "<r><c><a/></c></r>").box(RED);
    Expect.box(at("grid-column: auto"), { x: 0, width: 320 }, "both auto");
    Expect.box(at("grid-column: 7"), { x: 0, width: 320 }, "a missing line is auto");
    Expect.box(at("grid-column: 2 / 9"), { x: 120, width: 200 }, "from a real line to the padding edge");
    Expect.box(at("grid-column: span 2"), { x: 0, width: 320 }, "only a span");
    Expect.box(at("grid-column: span 2 / span 1"), { x: 0, width: 320 }, "two spans");
    Expect.box(at("grid-column: -1 / auto"), { x: 220, width: 100 }, "no gutter before the auto line");
});

suite.test(["grid", "justify-content"], "positions the box of the quadrant example of the specification (§10.1)", (runner) => {
    const page = cells.page(runner, "height: 200px; grid: 1fr 1fr 1fr 1fr / 50px 50px 50px 50px; justify-content: center; position: relative",
        "a { position: absolute; grid-row-start: 1; grid-row-end: span 2; grid-column-start: 3; grid-column-end: auto; "
        + "top: 7px; bottom: 4px; left: 10px; right: 3px }", "<r><c><a/></c></r>");
    Expect.box(page.box(RED), { x: 160, y: 7, width: 137, height: 89 }, "offsets from the top right quadrant");
});

suite.test(["justify-self", "align-self"], "places the static position in the content box and leaves the grid alone (§10.2)", (runner) => {
    const container = "position: relative; padding: 10px; height: 60px; grid-template-columns: 100px 100px";
    const page = cells.page(runner, container, "a { position: absolute; grid-column: 2; width: 40px; height: 20px } b { height: 20px }",
        "<r><c><a/><b/></c></r>");
    Expect.box(page.box(GREEN), { x: 10 }, "the first cell stays free");
    const end = cells.page(runner, container, "a { position: absolute; width: 40px; height: 20px; justify-self: end; align-self: end }",
        "<r><c><a/></c></r>");
    Expect.box(end.box(RED), { x: 270, y: 50 }, "aligned in an area made of the content box");
});

suite.test(["justify-content", "align-content"], "aligns the grid as in the specification example (§11.5)", (runner) => {
    const box = cells.box(runner, "grid: 20px 20px 20px 20px / 30px 30px 30px 30px; justify-content: end; align-content: center; "
        + "min-height: 200px", "grid-area: 1 / 1");
    Expect.box(box, { x: 180, y: 60, width: 30, height: 20 }, "right and centred");
});

suite.test(["justify-content", "align-content", "gap"], "grows a spanning item with the space added to its gutters (§11.5)", (runner) => {
    const columns = cells.page(runner, "grid-template-columns: 50px 50px 50px; column-gap: 10px; justify-content: space-between",
        "a { grid-column: 1 / 3 } a, b { grid-row: 1; height: 20px } b { grid-column: 3 }", "<r><c><a/><b/></c></r>");
    Expect.box(columns.box(RED), { x: 0, width: 175 }, "two tracks and a wider gutter");
    Expect.box(columns.box(GREEN), { x: 250, width: 50 }, "last track at the end");
    const rows = cells.box(runner, "grid-template-rows: 20px 20px; row-gap: 10px; height: 90px; align-content: space-around",
        "grid-row: 1 / 3");
    Expect.box(rows, { y: 10, height: 70 }, "space around the rows");
});

suite.test(["justify-items", "align-items", "margin"], "aligns items in their areas and lets auto margins win (§11.2 to §11.4)", (runner) => {
    const container = "grid-template-columns: 100px; grid-template-rows: 60px";
    const at = (items, item) => cells.box(runner, container + "; " + items, "width: 40px; height: 20px; " + item);
    Expect.box(at("justify-items: center", ""), { x: 30 }, "justify-items");
    Expect.box(at("align-items: end", ""), { y: 40 }, "align-items");
    Expect.box(at("justify-items: end", "justify-self: center"), { x: 30 }, "justify-self overrides");
    Expect.box(at("", "margin-left: auto; justify-self: start"), { x: 60 }, "auto margin disables self alignment");
    Expect.box(at("", "width: 150px; margin: 0 auto"), { x: 0, width: 150 }, "no auto margin when overflowing");
});

suite.test(["display", "vertical-align"], "takes its baseline from the first item in grid order (§11.6)", (runner) => {
    const page = runner.render({
        xml: "<r><p>x<c><a>y</a><b>z</b></c></p></r>", css: "p { display: block; margin: 0 } c { display: inline-grid; margin-left: 20px } "
            + "a, b { display: block } a { padding-top: 15px }"
    }).page();
    Expect.near(page.find("y").y, page.find("x").y, "first baseline");
    assert.ok(page.find("z").y > page.find("x").y + 10, "the second row hangs below");
});

suite.test(["row-gap", "break-before"], "suppresses the gutter at a break, forced ones included (§11.1)", (runner) => {
    const result = runner.render({
        xml: "<r><c><a/><b/></c></r>", css: "c { display: grid; row-gap: 30px } a, b { display: block; height: 20px } a { background: " + RED
            + " } b { break-before: page; background: " + GREEN + " }"
    });
    assert.equal(result.count, 2);
    Expect.box(result.page(2).box(GREEN), { y: 0 }, "no gutter on the new page");
});

suite.test(["break-before", "break-after"], "moves the whole row and propagates the last break to the container (§13)", (runner) => {
    const rows = runner.render({
        xml: "<r><c><a/><b/><d/></c></r>", css: "c { display: grid; grid-template-columns: 100px 100px } a, b, d { display: block; height: 20px } "
            + "a { background: " + RED + " } b { grid-area: 2 / 2; background: " + GREEN + " } d { grid-area: 2 / 1; break-before: page; "
            + "background: " + BLUE + " }"
    });
    assert.equal(rows.page(1).has(GREEN), false, "the sibling in the row leaves page 1");
    Expect.box(rows.page(2).box(GREEN), { x: 100, y: 0 }, "same row");
    Expect.box(rows.page(2).box(BLUE), { x: 0, y: 0 }, "breaking item");
    const after = runner.render({
        xml: "<r><c><a/></c><t/></r>", css: "c { display: grid } a, t { display: block; height: 20px } a { break-after: page } t { background: "
            + RED + " }"
    });
    Expect.box(after.page(2).box(RED), { y: 0 }, "the following block starts a page");
});

suite.test("break-before", "does not force a break in the siblings of an item that breaks inside (§13)", (runner) => {
    const result = runner.render({
        xml: "<r><c><a><p>one</p><p>two</p></a><b><p>left</p><p>right</p></b></c></r>",
        css: "c { display: grid; grid-template-columns: 100px 100px } a, b, p { display: block; margin: 0 } a p + p { break-before: page }"
    });
    assert.equal(result.pageOf("two"), 2);
    assert.equal(result.pageOf("right"), 1);
});

suite.test("grid-template-columns", "distributes the size of spanning items over the content sized tracks (§12.5)", (runner) => {
    const page = (columns, xml, items) => cells.page(runner, "justify-content: start; grid-template-columns: " + columns, items, xml);
    const even = page("auto auto", "<r><c><a>aaaaaaaaaa</a><b/></c></r>", "a { grid-column: 1 / 3 } b { grid-area: 2 / 2; height: 20px }");
    Expect.near(even.box(GREEN).x, 60, "equal shares");
    // An item spanning two tracks grows the track whose growth limit was not set by a smaller item.
    const grown = page("auto auto", "<r><c><a>a</a><b>aaa bbbbbb</b></c></r>", "a, b { grid-row: 1 } b { grid-column: 1 / 3; grid-row: 2 }"
        + " a { grid-column: 1 }");
    Expect.near(grown.box(RED).width, 12, "the first track stays with its own item");
    Expect.near(grown.box(GREEN).width, 120, "the tracks together hold the spanning item");
    const flexible = page("auto 1fr", "<r><c><a>aaaaaaaaaa</a><b>a</b></c></r>", "a { grid-column: 1 / 3 } b { grid-area: 2 / 1 }");
    Expect.near(flexible.box(GREEN).width, 12, "an item across a flexible track sizes only the flexible one");
});

suite.test(["grid-template-columns", "grid-template-rows"], "finds the flex fraction and stretches auto tracks (§12.7, §12.8)", (runner) => {
    const inline = runner.render({
        xml: "<r><c><a>ab</a><b>ab</b></c></r>", css: "c { display: inline-grid; grid-template-columns: 1fr 2fr } a { background: " + RED
            + " } b { background: " + GREEN + " } a, b { display: block }"
    }).page();
    Expect.box(inline.box(RED), { width: 24 }, "one fraction");
    Expect.box(inline.box(GREEN), { x: 24, width: 48 }, "two fractions");
    const second = (container) => cells.page(runner, container, "", "<r><c><a/><b/></c></r>").box(GREEN);
    Expect.box(second("min-height: 90px; grid-template-rows: 1fr 2fr"), { y: 30, height: 60 }, "fr from a minimum height");
    Expect.box(second("min-height: 100px"), { y: 50, height: 50 }, "auto rows fill a minimum height");
    const start = cells.page(runner, "height: 100px; align-content: start", "", "<r><c><a>x</a><b>x</b></c></r>").box(GREEN);
    Expect.box(start, { y: 20, height: 20 }, "no stretch with another alignment");
});
