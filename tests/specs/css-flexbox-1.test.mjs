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
const BLUE = "#0000ff";

class Flexible {
    render(runner, css, xml = "<r><c><a/><b/><d/></c></r>") {
        return runner.render({
            xml, css: "c { display: flex; width: 300px } a { display: block; background: " + RED + " } b { display: block; background: " + GREEN
                + " } d { display: block; background: " + BLUE + " } a, b, d { height: 20px } " + css
        }).page();
    }

    widths(page) {
        return [RED, GREEN, BLUE].map((color) => page.box(color).width);
    }

    expectWidths(runner, css, expected, message, xml) {
        this.widths(this.render(runner, css, xml)).forEach((width, i) => Expect.near(width, expected[i], message + " item " + (i + 1)));
    }

    expectPlaces(page, expected, message) {
        [RED, GREEN, BLUE].forEach((color, i) => Expect.box(page.box(color), expected[i], message + " item " + (i + 1)));
    }
}

const suite = new SpecSuite("css-flexbox-1");
const fixture = new Flexible();

suite.test("flex-grow", "distributes positive free space in proportion to the factors", (runner) => {
    fixture.expectWidths(runner, "a, b, d { flex-basis: 40px }", [40, 40, 40], "initial 0");
    fixture.expectWidths(runner, "a, b, d { flex-basis: 40px; flex-grow: 1 }", [100, 100, 100], "equal");
    fixture.expectWidths(runner, "a, b, d { flex-basis: 40px } b { flex-grow: 1 } d { flex-grow: 2 }", [40, 100, 160], "1 to 2");
    // §9.7: factors summing to less than one take only that fraction of the free space.
    fixture.expectWidths(runner, "a, b, d { flex-basis: 40px } a { flex-grow: 0.25 } b { flex-grow: 0.25 }", [85, 85, 40], "sum below one");
    fixture.expectWidths(runner, "a, b, d { flex-basis: 40px; flex-grow: 1 } a { max-width: 50px }", [50, 125, 125], "max violation");
    fixture.expectWidths(runner, "a, b, d { flex-basis: 40px } b { flex-grow: 1; flex-grow: -1 }", [40, 220, 40], "negative is invalid");
});

suite.test("flex-shrink", "removes negative free space in proportion to factor times base size", (runner) => {
    fixture.expectWidths(runner, "a, b, d { flex-basis: 150px; min-width: 0 }", [100, 100, 100], "initial 1");
    fixture.expectWidths(runner, "a, b, d { flex-basis: 150px; min-width: 0 } a { flex-shrink: 0 }", [150, 75, 75], "zero keeps its base");
    // 100px over: scaled factors 1 * 100 and 3 * 100 and 1 * 200.
    fixture.expectWidths(runner, "a, d { flex-basis: 100px } b { flex-basis: 100px; flex-shrink: 3 } d { flex-basis: 200px } a, b, d { min-width: 0 }",
        [83.333, 50, 166.667], "scaled");
    fixture.expectWidths(runner, "a, b, d { flex-basis: 150px; min-width: 0 } a { flex-shrink: 1; flex-shrink: -2 }", [100, 100, 100], "negative is invalid");
});

suite.test("flex-basis", "sets the flex base size", (runner) => {
    fixture.expectWidths(runner, "a { flex-basis: 60px; width: 90px } b { flex-basis: auto; width: 90px } d { flex-basis: 20% }", [60, 90, 60], "length, auto, percentage");
    const text = "<r><c><a>abcd efgh</a><b>ab</b><d>a</d></c></r>";
    fixture.expectWidths(runner, "a { flex-basis: content; width: 200px } b { flex-basis: max-content; width: 200px } d { flex-basis: min-content; width: 200px }",
        [108, 24, 12], "content keywords", text);
    // §4.5: the automatic minimum size of b is its min-content width, one glyph of 12px.
    fixture.expectWidths(runner, "a { flex-basis: 10px; min-width: 0 } b { flex-basis: 0 } d { flex-basis: calc(10px + 10%) }", [10, 12, 40],
        "zero and calc", "<r><c><a/><b>a</b><d/></c></r>");
});

suite.test("flex-basis", "the automatic minimum size keeps an item from shrinking below its content", (runner) => {
    fixture.expectWidths(runner, "a, b, d { flex-basis: 0 } a { flex-grow: 0 }", [108, 24, 12], "min-content floor", "<r><c><a>abcdefghi</a><b>ab</b><d>a</d></c></r>");
});

for (const [value, expected] of [
    ["none", [50, 50, 50]], ["auto", [100, 100, 100]], ["initial", [50, 50, 50]], ["1", [100, 100, 100]]
]) {
    suite.test("flex", value + " on items of width 50px", (runner) => {
        fixture.expectWidths(runner, "a, b, d { width: 50px; flex: " + value + " }", expected, value);
    });
}

suite.test("flex", "omitted components are grow 1, shrink 1 and basis 0", (runner) => {
    // §7.1.1: flex: 1 and flex: 2 give a zero basis, so the whole size is shared.
    fixture.expectWidths(runner, "a { width: 100px; flex: 1 } b { flex: 2 } d { flex: 3 1 0px }", [50, 100, 150], "numbers");
    fixture.expectWidths(runner, "a { flex: 40px } b { flex: 0 40px } d { flex: 0 0 40px }", [220, 40, 40], "basis forms");
    fixture.expectWidths(runner, "a { flex: 2 2 } b { flex: 1 1 } d { flex: 0 0 0px }", [192, 96, 12], "two numbers", "<r><c><a/><b/><d>a</d></c></r>");
});

suite.test("flex", "a unitless zero basis needs both factors before it, and invalid values are ignored", (runner) => {
    fixture.expectWidths(runner, "a, b, d { width: 50px; flex: 1 1 0 }", [100, 100, 100], "zero basis");
    for (const value of ["1 2 3", "-1", "none 1", "1 none", "40px 1 1px"]) {
        fixture.expectWidths(runner, "a, b, d { flex: 0 0 60px; flex: " + value + " }", [60, 60, 60], value);
    }
});

const PLACES = {
    row: [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 80, y: 0 }],
    "row-reverse": [{ x: 260, y: 0 }, { x: 220, y: 0 }, { x: 180, y: 0 }],
    column: [{ x: 0, y: 0 }, { x: 0, y: 20 }, { x: 0, y: 40 }],
    "column-reverse": [{ x: 0, y: 80 }, { x: 0, y: 60 }, { x: 0, y: 40 }]
};

for (const [value, places] of Object.entries(PLACES)) {
    suite.test("flex-direction", value + " places the items along its main axis", (runner) => {
        fixture.expectPlaces(fixture.render(runner, "c { height: 100px; flex-direction: " + value + " } a, b, d { width: 40px }"), places, value);
    });
}

suite.test("flex-direction", "the main axis follows direction and writing mode", (runner) => {
    const rtl = fixture.render(runner, "c { direction: rtl } a, b, d { width: 40px }");
    fixture.expectPlaces(rtl, PLACES["row-reverse"], "rtl row");
    const vertical = fixture.render(runner, "c { writing-mode: vertical-lr; height: 300px } a, b, d { width: 40px }");
    fixture.expectPlaces(vertical, [{ x: 0, y: 0 }, { x: 0, y: 20 }, { x: 0, y: 40 }], "vertical row");
    fixture.expectPlaces(fixture.render(runner, "c { flex-direction: diagonal } a, b, d { width: 40px }"), PLACES.row, "invalid value");
});

suite.test("flex-wrap", "nowrap, wrap and wrap-reverse", (runner) => {
    const items = "a, b, d { flex: 0 0 120px } ";
    fixture.expectPlaces(fixture.render(runner, items + "c { flex-wrap: nowrap }"), [{ x: 0, y: 0 }, { x: 120, y: 0 }, { x: 240, y: 0 }], "nowrap");
    fixture.expectPlaces(fixture.render(runner, items), [{ x: 0, y: 0 }, { x: 120, y: 0 }, { x: 240, y: 0 }], "initial");
    fixture.expectPlaces(fixture.render(runner, items + "c { flex-wrap: wrap }"), [{ x: 0, y: 0 }, { x: 120, y: 0 }, { x: 0, y: 20 }], "wrap");
    fixture.expectPlaces(fixture.render(runner, items + "c { flex-wrap: wrap-reverse }"), [{ x: 0, y: 20 }, { x: 120, y: 20 }, { x: 0, y: 0 }],
        "wrap-reverse");
});

suite.test("flex-wrap", "each line resolves its flexible lengths on its own", (runner) => {
    fixture.expectWidths(runner, "c { flex-wrap: wrap } a, b, d { flex: 1 0 120px }", [150, 150, 300], "per line");
});

suite.test("flex-flow", "sets direction and wrap in any order and resets the omitted one", (runner) => {
    const items = "a, b, d { flex: 0 0 120px } c { height: 100px; align-content: flex-start; align-items: flex-start } ";
    const at = (css) => fixture.render(runner, items + css);
    const column = [{ x: 0, y: 0 }, { x: 0, y: 20 }, { x: 0, y: 40 }];
    const wrapped = [{ x: 0, y: 0 }, { x: 120, y: 0 }, { x: 0, y: 20 }];
    fixture.expectPlaces(at("c { flex-flow: row wrap }"), wrapped, "row wrap");
    fixture.expectPlaces(at("c { flex-flow: wrap row }"), wrapped, "wrap row");
    fixture.expectPlaces(at("c { flex-flow: wrap }"), wrapped, "wrap only");
    fixture.expectPlaces(at("c { flex-wrap: wrap; flex-flow: row }"), [{ x: 0, y: 0 }, { x: 120, y: 0 }, { x: 240, y: 0 }], "wrap reset");
    fixture.expectPlaces(at("c { flex-direction: row; flex-flow: column } a, b, d { flex-basis: auto }"), column, "column");
    fixture.expectPlaces(at("c { flex-flow: row wrap; flex-flow: row column }"), wrapped, "invalid");
});

suite.test("flex", "text of the container is an anonymous item and auto margins take the free space", (runner) => {
    const text = fixture.render(runner, "a, b, d { width: 40px }", "<r><c>xx<a/></c></r>");
    Expect.near(text.box(RED).x, 24, "anonymous item");
    const pushed = fixture.render(runner, "a, b, d { width: 40px } d { margin-left: auto } c { justify-content: center }");
    fixture.expectPlaces(pushed, [{ x: 0 }, { x: 40 }, { x: 260 }], "auto margin before justify-content");
    const centered = fixture.render(runner, "c { height: 100px } a, b, d { width: 40px } b { margin-top: auto; margin-bottom: auto }");
    Expect.near(centered.box(GREEN).y, 40, "cross axis auto margins");
});

suite.test("flex", "a collapsed item leaves the line but keeps its cross size as a strut", (runner) => {
    const page = fixture.render(runner, "c { align-items: flex-start } a, b { width: 40px } a { visibility: collapse; height: 40px }",
        "<r><c><a/><b/></c><d/></r>");
    Expect.near(page.box(GREEN).x, 0, "no main size");
    Expect.near(page.box(BLUE).y, 40, "strut");
});

suite.test("flex", "z-index orders flex items that are not positioned", (runner) => {
    // §4.3: a z-index other than auto creates a stacking context even when position is static.
    const page = fixture.render(runner, "a, b { width: 40px } a { z-index: 1; margin-right: -20px }", "<r><c><a/><b/></c></r>");
    Expect.color(page.colorAt(30, 10), RED, "above the later item");
});

suite.test("flex", "children are blockified, never float and never share an anonymous table (§3, §4)", (runner) => {
    const floated = fixture.render(runner, "a, b, d { width: 40px } a { float: right; clear: both; vertical-align: bottom }");
    fixture.expectPlaces(floated, PLACES.row, "float, clear and vertical-align have no effect");
    const cells = fixture.render(runner, "a, b, d { display: table-cell; width: 40px }");
    fixture.expectPlaces(cells, PLACES.row, "table cells become block items");
    const spaced = fixture.render(runner, "a, b, d { width: 40px }", "<r><c>  <a/>  <b/>  <d/>  </c></r>");
    fixture.expectPlaces(spaced, PLACES.row, "white space between items makes no item");
    const inline = fixture.render(runner, "a, b, d { display: inline; width: 40px }");
    fixture.expectPlaces(inline, PLACES.row, "inline children take a width");
});

suite.test(["flex-grow", "flex-basis"], "margins stay with their item and count in the free space (§4.2, §9)", (runner) => {
    const margins = fixture.render(runner, "a, b, d { flex: 1 1 0px } a { margin: 10px 10px 10px 0 } b { margin-left: 20px }");
    Expect.box(margins.box(RED), { x: 0, y: 10, width: 90 }, "first");
    Expect.box(margins.box(GREEN), { x: 120, y: 0, width: 90 }, "margins do not collapse between items");
    const contained = fixture.render(runner, "a, b, d { width: 40px } a { margin-top: 10px } c { background: #00ffff }",
        "<r><c><a/></c></r>");
    Expect.box(contained.box("#00ffff"), { y: 0, height: 30 }, "nor with the container");
    const percent = fixture.render(runner, "c { height: 100px; align-items: flex-start } a { margin-top: 10%; width: 40px }");
    Expect.near(percent.box(RED).y, 30, "a percentage margin refers to the inline size");
    // The background also covers the area under the border, which is transparent here to leave it in sight.
    fixture.expectWidths(runner, "a, b, d { flex: 1 1 0px } a { border-left: 15px solid transparent; padding-right: 15px }",
        [120, 90, 90], "borders and padding are not flexed");
});

suite.test("flex-shrink", "the automatic minimum is the smaller of content and specified size and none for scroll containers (§4.5)",
    (runner) => {
        const text = "<r><c><a>abcdefghij</a><b>ab</b><d>a</d></c></r>";
        fixture.expectWidths(runner, "c { width: 90px } a { width: 50px } b, d { flex: 0 0 20px }", [50, 20, 20], "specified", text);
        fixture.expectWidths(runner, "c { width: 90px } a { overflow: hidden } b, d { flex: 0 0 20px }", [50, 20, 20], "hidden", text);
        fixture.expectWidths(runner, "c { width: 90px } a { max-width: 60px } b, d { flex: 0 0 20px }", [60, 20, 20], "max size", text);
        fixture.expectWidths(runner, "c { width: 90px } b, d { flex: 0 0 20px }", [120, 20, 20], "content", text);
    });

suite.test(["flex-direction", "flex-wrap"], "columns wrap into further columns and reverse from the other side (§5, §6)", (runner) => {
    const items = "c { flex-direction: column; height: 50px; align-content: flex-start; align-items: flex-start } a, b, d { width: 40px } ";
    fixture.expectPlaces(fixture.render(runner, items + "c { flex-wrap: wrap }"), [{ x: 0, y: 0 }, { x: 0, y: 20 }, { x: 40, y: 0 }],
        "column wrap");
    fixture.expectPlaces(fixture.render(runner, items + "c { flex-wrap: wrap-reverse }"),
        [{ x: 260, y: 0 }, { x: 260, y: 20 }, { x: 220, y: 0 }], "column wrap-reverse");
    const wide = fixture.render(runner, "c { flex-wrap: wrap } a { flex: 0 0 400px; min-width: 0 } b, d { flex: 0 0 40px }");
    Expect.near(wide.box(GREEN).y, 20, "an item wider than the line is alone on it");
});

suite.test("flex-direction", "an absolutely positioned child sits where a sole item would (§4.1)", (runner) => {
    const at = (css) => fixture.render(runner, "c { height: 100px; position: relative } a { position: absolute; width: 40px } "
        + "b, d { width: 40px } " + css);
    Expect.box(at("").box(RED), { x: 0, y: 0 }, "start");
    Expect.box(at("c { justify-content: center; align-items: center }").box(RED), { x: 130, y: 40 }, "centered");
    Expect.box(at("c { flex-direction: row-reverse }").box(RED), { x: 260, y: 0 }, "row-reverse");
    Expect.box(at("c { flex-direction: column; justify-content: flex-end }").box(RED), { x: 0, y: 80 }, "column end");
    Expect.box(at("a { margin-left: auto }").box(RED), { x: 0 }, "auto margins are zero");
    Expect.box(at("").box(GREEN), { x: 0 }, "it takes no part in layout");
});

suite.test(["flex-grow", "flex-shrink", "flex-basis"], "have no effect outside a flex container", (runner) => {
    const page = fixture.render(runner, "c { display: block } a { flex-basis: 40px; flex-grow: 1; flex-shrink: 0 }");
    Expect.box(page.box(RED), { width: 300 }, "block child");
});

const CYAN = "#00ffff";
const MAGENTA = "#ff00ff";
const NARROW = "a, b, d { width: 40px } ";

suite.test("display", "a flex container starts a formatting context that floats do not intrude into and clips its overflow (§3)", (runner) => {
    const floated = fixture.render(runner, "f { display: block; float: left; width: 50px; height: 20px } a { width: 40px }",
        "<r><f/><c><a/></c></r>");
    Expect.near(floated.box(RED).x, 50, "beside the float");
    const clipped = fixture.render(runner, "c { height: 10px; overflow: hidden; align-items: flex-start } a { width: 40px }");
    Expect.near(clipped.box(RED).height, 10, "overflow applies");
});

suite.test("display", "first line and first letter styles neither apply to a flex container nor reach into it (§3)", (runner) => {
    for (const selector of ["c::first-line", "c::first-letter", "r::first-line", "r::first-letter"]) {
        const page = fixture.render(runner, selector + " { color: " + MAGENTA + " }", "<r><c>xx</c></r>");
        Expect.near(page.glyphs(MAGENTA).length, 0, selector, 0);
    }
});

suite.test("display", "inline-flex is an atomic inline and is blockified when floated (§3)", (runner) => {
    const css = "c { display: inline-flex; width: auto } " + NARROW;
    Expect.near(fixture.render(runner, css, "<r>xx<c><a/><b/><d/></c></r>").box(RED).x, 24, "after the text");
    Expect.near(fixture.render(runner, css + "c { float: right }").box(RED).x, 280, "floated");
});

suite.test("display", "each child is one item, keeping the blocks inside an inline child, and contents children are items (§4)", (runner) => {
    const split = fixture.render(runner, "a { display: inline; height: auto } i { display: block }", "<r><c><a>x<i>y</i>z</a><b>w</b></c></r>");
    Expect.near(split.find("w").x, 12, "one item as wide as one letter");
    Expect.near(split.find("z").y - split.find("x").y, 40, "three lines in the item");
    const contents = fixture.render(runner, "w { display: contents } a, b { display: inline } " + NARROW, "<r><c><w><a/><b/></w><d/></c></r>");
    fixture.expectPlaces(contents, PLACES.row, "children of a contents box");
});

suite.test("display", "anonymous items inherit from the container and white space alone makes none (§4)", (runner) => {
    const colored = fixture.render(runner, "c { color: " + MAGENTA + " }", "<r><c>xx</c></r>");
    Expect.near(colored.glyphs(MAGENTA).length, 2, "inherited color", 0);
    const preserved = fixture.render(runner, "c { white-space: pre } " + NARROW, "<r><c>  <a/>  <b/></c></r>");
    Expect.near(preserved.box(GREEN).x, 40, "preserved white space is still not rendered");
});

suite.test("display", "a table child is one item that takes the flex properties (§4)", (runner) => {
    const xml = "<r><c><t><w><x>ab</x></w></t><b/></c></r>";
    const css = "t { display: table; flex: 1; border-spacing: 0; background: " + RED + " } w { display: table-row } x { display: table-cell }"
        + " b { width: 40px } ";
    const grown = fixture.render(runner, css, xml);
    Expect.box(grown.box(RED), { x: 0, width: 260 }, "flexed");
    Expect.near(grown.box(GREEN).x, 260, "next item");
    const aligned = fixture.render(runner, css + "c { height: 100px; align-items: flex-start } t { align-self: flex-end }", xml);
    Expect.box(aligned.box(RED), { y: 80, height: 20 }, "aligned");
});

suite.test(["flex-basis", "flex-grow"], "percentage paddings and box sizing enter the flex base size (§4.2, §9.2)", (runner) => {
    const padded = fixture.render(runner, "c { height: 100px; align-items: flex-start } a { padding-top: 10%; width: 40px }");
    Expect.near(padded.box(RED).height, 50, "percentage of the inline size");
    Expect.near(fixture.render(runner, "a { flex: 0 0 100px; padding: 0 10px }").box(RED).width, 120, "content box basis");
    Expect.near(fixture.render(runner, "a { flex: 0 0 100px; padding: 0 10px; box-sizing: border-box }").box(RED).width, 100, "border box basis");
    const items = "a, b, d { flex: 1 1 0px } a { padding: 0 30px; min-width: 0 } ";
    fixture.expectWidths(runner, items, [140, 80, 80], "content box");
    fixture.expectWidths(runner, items + "a { box-sizing: border-box }", [100, 100, 100], "the base size is not floored");
});

suite.test("flex-basis", "a percentage refers to the inner main size and means content when that is indefinite (§7.2)", (runner) => {
    const css = "c { flex-direction: column } a { flex-basis: 50%; height: auto } ";
    Expect.near(fixture.render(runner, css + "c { height: 200px }", "<r><c><a>x</a></c></r>").box(RED).height, 100, "definite");
    Expect.near(fixture.render(runner, css, "<r><c><a>x</a></c></r>").box(RED).height, 20, "indefinite");
});

suite.test("order", "items paint in order-modified document order (§4.3, §5.4)", (runner) => {
    const page = fixture.render(runner, NARROW + "a { order: 1 } d { margin-right: -20px }");
    Expect.color(page.colorAt(70, 10), RED, "the item moved last paints above");
});

suite.test("visibility", "a collapsed item still counts and the lines are collected again without it (§4.4)", (runner) => {
    const counted = fixture.render(runner, "a { visibility: collapse; counter-increment: n } b { counter-increment: n } "
        + "b::after { content: counter(n) }", "<r><c><a/><b/></c></r>");
    assert.equal(counted.text(), "2");
    const wrapped = fixture.render(runner, "c { flex-wrap: wrap } a, b, d { flex: 0 0 120px } a { visibility: collapse }");
    Expect.box(wrapped.box(GREEN), { x: 0, y: 0 }, "first");
    Expect.box(wrapped.box(BLUE), { x: 120, y: 0 }, "second on the same line");
});

suite.test("flex-shrink", "the automatic minimum of a box with a ratio takes its transferred size, capped by a specified one (§4.5)",
    (runner) => {
        const css = "a { aspect-ratio: 2 / 1; height: 40px; flex: 0 1 0px } ";
        Expect.near(fixture.render(runner, css).box(RED).width, 80, "transferred");
        Expect.near(fixture.render(runner, css + "a { width: 50px }").box(RED).width, 50, "specified");
    });

suite.test("flex-shrink", "the automatic minimum of a replaced item is its natural width, capped by a specified one (§4.5)", (runner) => {
    const image = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"50\">"
        + "<rect width=\"100\" height=\"50\" fill=\"" + MAGENTA + "\"/></svg>";
    const width = (css) => runner.render({
        xml: "<r><c><a/><b/></c></r>", files: { "i.svg": image }, css: "c { display: flex; width: 70px } a { content: url(i.svg);"
            + " background: " + RED + " } b { flex: 0 0 20px; height: 20px; background: " + GREEN + " } " + css
    }).page().box(RED).width;
    Expect.near(width(""), 100, "natural width");
    Expect.near(width("a { width: 60px }"), 60, "specified width");
    Expect.near(width("a { flex-basis: 200px }"), 100, "shrinks to the content size");
    Expect.near(width("a { flex-basis: 200px; width: 60px }"), 60, "shrinks to the specified size");
    Expect.near(width("a { min-width: 0 }"), 50, "no automatic minimum");
});

suite.test(["flex-grow", "flex-basis"], "an SVG element in the document is a flex item (§4)", (runner) => {
    const xml = "<r><c><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"50\"><rect width=\"100\" height=\"50\"/></svg>"
        + "<b/></c></r>";
    Expect.near(fixture.render(runner, "b { width: 40px }", xml).box(GREEN).x, 100, "natural width");
    Expect.near(fixture.render(runner, "b { width: 40px } svg { flex: 1 }", xml).box(GREEN).x, 260, "grown");
});

suite.test(["flex-grow", "flex-shrink"], "minimum violations freeze and the free space is shared again (§9.7)", (runner) => {
    const items = "a, b, d { flex: 1 1 0px } ";
    fixture.expectWidths(runner, items + "a { min-width: 150px }", [150, 75, 75], "one minimum");
    fixture.expectWidths(runner, items + "a { min-width: 120px } b { max-width: 40px }", [130, 40, 130], "maximums freeze first");
    fixture.expectWidths(runner, "a, b, d { flex: 0 0.1 150px; min-width: 0 }", [135, 135, 135], "shrink factors below one");
    const padded = fixture.render(runner, "a, b { flex: 0 1 200px; min-width: 0 } a { padding: 0 50px } d { display: none }");
    Expect.near(padded.box(RED).width, 200, "padding is not scaled");
    Expect.near(padded.box(GREEN).width, 100, "inner base sizes scale the shrink");
});

suite.test("flex-wrap", "lines collect outer sizes, taking zero and negative ones into a full line (§9.3)", (runner) => {
    const zero = fixture.render(runner, "c { flex-wrap: wrap } a, b { flex: 0 0 150px } d { flex: 0 0 0px; min-width: 0 }",
        "<r><c><a>p</a><b/><d>q</d></c></r>");
    Expect.near(zero.find("q").x, 300, "at the end of the line");
    Expect.near(zero.find("q").y, zero.find("p").y, "same line");
    const negative = fixture.render(runner, "c { flex-wrap: wrap } a, b, d { flex: 0 0 120px } d { margin-left: -60px }");
    Expect.box(negative.box(BLUE), { x: 180, y: 0 }, "negative margin");
});

suite.test("flex-wrap", "a line is as tall as its largest outer item or its baseline group (§9.4)", (runner) => {
    const items = "c { flex-wrap: wrap } a, b, d { flex: 0 0 120px } ";
    const margins = fixture.render(runner, items + "a { height: 30px; margin-bottom: 10px }");
    Expect.near(margins.box(BLUE).y, 40, "outer size");
    const baseline = fixture.render(runner, items + "c { align-items: baseline } a, b, d { height: auto } a { padding-bottom: 10px }"
        + " b { padding-top: 10px }", "<r><c><a>x</a><b>y</b><d>z</d></c></r>");
    Expect.near(baseline.box(BLUE).y, 40, "ascent and descent of different items");
});

suite.test("align-items", "a single line is clamped by the container's minimum and maximum (§9.4)", (runner) => {
    const css = NARROW + "a, b, d { height: auto } ";
    Expect.near(fixture.render(runner, css + "c { min-height: 50px }").box(RED).height, 50, "minimum");
    Expect.near(fixture.render(runner, css + "c { max-height: 10px }", "<r><c><a>x</a></c></r>").box(RED).height, 10, "maximum");
});

suite.test("align-items", "stretched and flexed sizes are definite for percentages inside (§9.4, §9.8)", (runner) => {
    const xml = "<r><c><a><i/></a><b/><d/></c></r>";
    const css = "a { height: auto } i { display: block; height: 50%; background: " + MAGENTA + " } ";
    Expect.near(fixture.render(runner, css + "c { height: 100px } a { width: 40px }", xml).box(MAGENTA).height, 50, "stretched");
    const column = fixture.render(runner, css + "c { flex-direction: column; height: 100px } a { flex: 1 }", xml);
    Expect.near(column.box(MAGENTA).height, 30, "flexed");
});

suite.test("justify-content", "auto margins of an overflowing item are zero (§8.1, §9.6)", (runner) => {
    const cross = fixture.render(runner, "c { height: 10px; align-items: flex-start } a { margin-top: auto; width: 40px }");
    Expect.near(cross.box(RED).y, 0, "overflows at the end of the cross axis");
    const main = fixture.render(runner, "a, b, d { flex: 0 0 200px; min-width: 0 } a { margin-left: auto }");
    Expect.near(main.box(RED).x, 0, "no free space to take");
});

suite.test(["flex-direction", "flex-wrap"], "both reversals and vertical writing modes place items and lines (§5)", (runner) => {
    const reversed = fixture.render(runner, "c { flex-flow: row-reverse wrap-reverse } a, b, d { flex: 0 0 120px }");
    fixture.expectPlaces(reversed, [{ x: 180, y: 20 }, { x: 60, y: 20 }, { x: 180, y: 0 }], "row-reverse wrap-reverse");
    const rows = fixture.render(runner, "c { writing-mode: vertical-rl; height: 100px; flex-wrap: wrap; align-content: flex-start;"
        + " align-items: flex-start } a, b, d { flex: 0 0 40px; min-height: 0; width: 20px; height: auto }");
    fixture.expectPlaces(rows, [{ x: 280, y: 0 }, { x: 280, y: 40 }, { x: 260, y: 0 }], "vertical-rl row");
    const column = fixture.render(runner, "c { writing-mode: vertical-lr; flex-direction: column; height: 300px } a, b, d { width: 40px }");
    fixture.expectPlaces(column, PLACES.row, "vertical-lr column");
});

suite.test("align-items", "a flex container takes its baseline from a participating or else its startmost item (§8.5)", (runner) => {
    const xml = "<r>x<c><a>y</a><b>z</b></c></r>";
    const css = "c { display: inline-flex; width: auto; align-items: flex-start } a, b { height: auto } ";
    const at = (more) => fixture.render(runner, css + more, xml);
    const first = at("a { padding-top: 10px }");
    Expect.near(first.find("y").y, first.find("x").y, "startmost");
    const ordered = at("b { order: -1; padding-top: 10px }");
    Expect.near(ordered.find("z").y, ordered.find("x").y, "startmost after order");
    const participating = at("b { align-self: baseline; padding-top: 10px }");
    Expect.near(participating.find("z").y, participating.find("x").y, "baseline aligned item");
    const empty = fixture.render(runner, css + "a { width: 40px; height: 20px }", "<r>x<c><a/></c></r>");
    Expect.near(empty.box(RED).y + empty.box(RED).height, empty.find("x").y, "synthesized from the border edge");
    const nested = fixture.render(runner, "c { align-items: baseline } a { display: flex } a, b { height: auto }"
        + " i { display: block; padding-top: 10px }", "<r><c><a><i>x</i></a><b>y</b></c></r>");
    Expect.near(nested.find("y").y, nested.find("x").y, "nested container");
});

suite.test(["flex-grow", "flex-basis", "width"], "an intrinsic main size follows the flex fractions of the items (§9.9.1)", (runner) => {
    const shrunk = (css, xml) => fixture.render(runner, "c { float: left; width: auto; background: " + CYAN + " } " + css, xml).box(CYAN);
    Expect.near(shrunk("", "<r><c><a>ab</a><b>abc</b><d>a</d></c></r>").width, 72, "max-content of each item");
    Expect.near(shrunk("a, b, d { flex: 1 1 0px }", "<r><c><a>ab</a><b>abcd</b><d>a</d></c></r>").width, 144, "largest fraction");
    const long = "<r><c><a>abcdefghijklmnop</a></c></r>";
    Expect.near(shrunk("a { flex: 0 0 100px; min-width: 0 }", long).width, 100, "inflexible");
    Expect.near(shrunk("a { flex: 1 1 100px; min-width: 0 }", long).width, 192, "flexible");
    Expect.near(shrunk("a { flex: 0.5 1 100px; min-width: 0 }", long).width, 146, "a factor below one");
    const sized = "a { flex: 0 0 40px } b { flex: 0 0 60px } d { flex: 0 0 20px } ";
    Expect.near(shrunk(sized + "c { width: min-content }").width, 120, "single line min-content");
    Expect.near(shrunk(sized + "c { width: min-content; flex-wrap: wrap }").width, 60, "multi line min-content");
});

suite.test(["flex-wrap", "height"], "an intrinsic cross size adds up the lines (§9.9.2)", (runner) => {
    const box = (css) => fixture.render(runner, "c { float: left; flex-wrap: wrap; background: " + CYAN + " } " + css).box(CYAN);
    Expect.near(box("c { width: 250px } a, b, d { flex: 0 0 120px }").height, 40, "rows");
    Expect.near(box("c { width: auto; flex-direction: column; height: 40px } " + NARROW).width, 80, "columns");
});

class Fragmented {
    pages(runner, css, xml = "<r><c><a>1</a><b>2</b><d>3</d></c></r>") {
        return runner.render({
            xml, css: "@page { size: 400px 100px } c { display: flex; width: 300px } a, b, d, p, q { display: block; height: 20px;"
                + " break-inside: avoid } a, b, d { width: 100px } " + css
        }).pages.map((page) => page.strings());
    }
}

const fragmented = new Fragmented();

suite.test(["break-before", "break-after", "flex-wrap"], "breaks of row items belong to their line and the container (§10)", (runner) => {
    const lines = "c { flex-wrap: wrap } a, b, d { flex: 0 0 150px } ";
    assert.deepEqual(fragmented.pages(runner, lines + "d { break-before: page }"), [["1 2"], ["3"]], "before a line");
    assert.deepEqual(fragmented.pages(runner, lines + "a { break-after: page }"), [["1 2"], ["3"]], "after a line");
    assert.deepEqual(fragmented.pages(runner, "b { break-before: page }", "<r><p>p</p><c><a>1</a><b>2</b></c></r>"),
        [["p"], ["1 2"]], "first line to the container");
    assert.deepEqual(fragmented.pages(runner, "a { break-after: page }", "<r><c><a>1</a><b>2</b></c><q>q</q></r>"),
        [["1 2"], ["q"]], "last line to the container");
});

suite.test(["break-before", "break-after", "order"], "breaks of column items follow order and move the container from its ends (§10)",
    (runner) => {
        const column = "c { flex-direction: column } ";
        assert.deepEqual(fragmented.pages(runner, column + "b { break-before: page }"), [["1"], ["2", "3"]], "middle item");
        assert.deepEqual(fragmented.pages(runner, column + "a { break-before: page }", "<r><p>p</p><c><a>1</a><b>2</b></c></r>"),
            [["p"], ["1", "2"]], "first item");
        assert.deepEqual(fragmented.pages(runner, column + "b { break-after: page }", "<r><c><a>1</a><b>2</b></c><q>q</q></r>"),
            [["1", "2"], ["q"]], "last item");
        assert.deepEqual(fragmented.pages(runner, column + "d { order: -1; break-after: page }"), [["3"], ["1", "2"]], "order");
    });

suite.test("flex-direction", "a forced break inside an item does not break its siblings (§10)", (runner) => {
    const pages = fragmented.pages(runner, "c { align-items: flex-start } a, b { width: 100px } a { height: auto }"
        + " i, j { display: block } j { break-before: page }", "<r><c><a><i>p</i><j>q</j></a><b>s</b></c></r>");
    assert.deepEqual(pages, [["p s"], ["q"]]);
});

suite.test(["flex-direction", "flex-wrap"], "pages break between lines and between column items (§10)", (runner) => {
    assert.deepEqual(fragmented.pages(runner, "c { flex-wrap: wrap } a, b, d { flex: 0 0 300px; height: 40px }"),
        [["1", "2"], ["3"]], "lines");
    assert.deepEqual(fragmented.pages(runner, "@page { size: 400px 50px } c { flex-direction: column }"), [["1", "2"], ["3"]], "items");
    assert.deepEqual(fragmented.pages(runner, "p { height: 90px }", "<r><p>p</p><c><a>1</a></c></r>"), [["p"], ["1"]],
        "a container with no item that fits moves to the next page");
});
