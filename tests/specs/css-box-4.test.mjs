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
const SIDES = ["top", "right", "bottom", "left"];

class BoxModel {
    render(runner, css, xml = "<r><c><a><b/></a></c></r>") {
        return runner.render({
            xml, css: "c { display: block; width: 200px; margin: 100px 0 0 100px; background: " + BLUE + " } a { display: block; background: " + RED
                + " } b { display: block; height: 20px; background: " + GREEN + " } " + css
        }).page();
    }

    padded(runner, css) {
        const page = this.render(runner, "a { " + css + " }");
        const outer = page.box(RED);
        const inner = page.box(GREEN);
        return {
            top: inner.y - outer.y, left: inner.x - outer.x, right: outer.x + outer.width - inner.x - inner.width,
            bottom: outer.y + outer.height - inner.y - inner.height
        };
    }

    margined(runner, css) {
        const page = this.render(runner, "c { padding: 1px 0 } a { " + css + " }");
        const outer = page.box(BLUE);
        const inner = page.box(RED);
        return {
            top: inner.y - outer.y - 1, left: inner.x - outer.x, right: outer.x + outer.width - inner.x - inner.width,
            bottom: outer.y + outer.height - inner.y - inner.height - 1
        };
    }

    sides(actual, expected, message) {
        for (const side of SIDES) {
            if (expected[side] !== undefined) {
                Expect.near(actual[side], expected[side], message + " " + side);
            }
        }
    }
}

const suite = new SpecSuite("css-box-4");
const fixture = new BoxModel();

for (const side of SIDES) {
    suite.test("padding-" + side, "lengths, percentages of the containing block width, initial value and invalid values", (runner) => {
        const property = "padding-" + side;
        const only = (value) => ({ top: 0, right: 0, bottom: 0, left: 0, [side]: value });
        fixture.sides(fixture.padded(runner, property + ": 15px"), only(15), "length");
        fixture.sides(fixture.padded(runner, property + ": 2em"), only(40), "em");
        // §4.1: percentages refer to the width of the containing block, on all four sides.
        fixture.sides(fixture.padded(runner, property + ": 10%"), only(20), "percentage");
        fixture.sides(fixture.padded(runner, property + ": calc(5% + 3px)"), only(13), "calc");
        fixture.sides(fixture.padded(runner, ""), only(0), "initial");
        for (const value of ["-5px", "auto", "5", "none", "5px 5px"]) {
            fixture.sides(fixture.padded(runner, property + ": 7px; " + property + ": " + value), only(7), "invalid " + value);
        }
    });

    suite.test("padding-" + side, "is not inherited unless asked for", (runner) => {
        const nested = (value) => {
            const page = fixture.render(runner, "c { padding-" + side + ": 9px } a { " + value + " }");
            return { outer: page.box(RED), inner: page.box(GREEN) };
        };
        const plain = nested("");
        Expect.box(plain.inner, plain.outer, "not inherited");
        const inherited = nested("padding-" + side + ": inherit");
        const amount = side === "top" || side === "bottom" ? inherited.outer.height - inherited.inner.height : inherited.outer.width - inherited.inner.width;
        Expect.near(amount, 9, "inherit");
    });

    suite.test("margin-" + side, "lengths, percentages, negative values and invalid values", (runner) => {
        const property = "margin-" + side;
        const measure = (value) => fixture.margined(runner, "width: 100px; height: 20px; " + value)[side];
        const vertical = side === "top" || side === "bottom";
        const initial = side === "right" ? 100 : 0;
        Expect.near(measure(""), initial, "initial");
        if (side !== "right") {
            Expect.near(measure(property + ": 15px"), 15, "length");
            Expect.near(measure(property + ": 2em"), 40, "em");
            // §3.1: percentages refer to the width of the containing block, even for margin-top and margin-bottom.
            Expect.near(measure(property + ": 10%"), 20, "percentage");
            Expect.near(measure(property + ": -8px"), -8, "negative");
            for (const value of ["5", "none", "1px 2px", "thick"]) {
                Expect.near(measure(property + ": 7px; " + property + ": " + value), 7, "invalid " + value);
            }
        } else {
            // CSS 2.1 §10.3.3: in an over-constrained block the right margin is what is left of the containing block.
            Expect.near(measure(property + ": 15px"), 100, "over-constrained");
            const auto = fixture.margined(runner, "height: 20px; margin-right: 15px");
            Expect.near(auto.right, 15, "with an automatic width");
        }
        Expect.near(measure(property + ": auto"), side === "left" ? 100 : vertical ? 0 : 100, "auto");
    });
}

suite.test(["margin-left", "margin-right"], "auto margins center a box of definite width", (runner) => {
    const both = fixture.margined(runner, "width: 100px; height: 20px; margin-left: auto; margin-right: auto");
    fixture.sides(both, { left: 50, right: 50 }, "both auto");
    const overflow = fixture.margined(runner, "width: 300px; height: 20px; margin-left: auto; margin-right: auto");
    fixture.sides(overflow, { left: 0, right: -100 }, "auto margins of an overflowing box are zero at the start");
});

suite.test(["margin-top", "margin-bottom"], "adjoining vertical margins collapse", (runner) => {
    const gap = (first, second) => {
        const page = fixture.render(runner, "a, b { height: 20px } a { margin-bottom: " + first + " } b { margin-top: " + second + " }", "<r><c><a/><b/></c></r>");
        return page.box(GREEN).y - page.box(RED).y - 20;
    };
    // CSS 2.1 §8.3.1: the largest positive margin plus the smallest negative one.
    Expect.near(gap("30px", "10px"), 30, "two positive");
    Expect.near(gap("30px", "-10px"), 20, "mixed");
    Expect.near(gap("-30px", "-10px"), -30, "two negative");
});

for (const [property, expectations] of [
    ["padding", { "10px": [10, 10, 10, 10], "10px 20px": [10, 20, 10, 20], "10px 20px 30px": [10, 20, 30, 20], "10px 20px 30px 40px": [10, 20, 30, 40],
        "5% 10px": [10, 10, 10, 10] }],
    ["margin", { "10px": [10, 10, 10, 10], "10px 20px": [10, 20, 10, 20], "10px 20px 30px": [10, 20, 30, 20], "10px 20px 30px 40px": [10, 20, 30, 40],
        "5% 10px": [10, 10, 10, 10] }]
]) {
    suite.test(property, "one to four values in the order top, right, bottom, left", (runner) => {
        for (const [value, [top, right, bottom, left]] of Object.entries(expectations)) {
            const actual = property === "padding" ? fixture.padded(runner, "padding: " + value)
                : fixture.margined(runner, "height: 20px; margin: " + value);
            fixture.sides(actual, { top, right, bottom, left }, value);
        }
    });

    suite.test(property, "resets the four longhands and an invalid value changes none", (runner) => {
        const measure = (value) => property === "padding" ? fixture.padded(runner, value) : fixture.margined(runner, "height: 20px; " + value);
        fixture.sides(measure(property + "-left: 30px; " + property + ": 5px"), { top: 5, right: 5, bottom: 5, left: 5 }, "reset");
        fixture.sides(measure(property + ": 5px; " + property + "-left: 30px"), { top: 5, right: 5, bottom: 5, left: 30 }, "longhand after");
        for (const value of ["1px 2px 3px 4px 5px", "1px, 2px", "1px / 2px"]) {
            fixture.sides(measure(property + ": 5px; " + property + ": " + value), { top: 5, right: 5, bottom: 5, left: 5 }, "invalid " + value);
        }
    });
}

suite.test("margin-trim", "none keeps the margins and block trims those adjoining the block edges", (runner) => {
    const render = (value) => {
        const page = fixture.render(runner, "c { display: flow-root; margin-trim: " + value + " } a, b { height: 20px; margin: 10px 15px }",
            "<r><c><a/><b/></c></r>");
        return { container: page.box(BLUE), first: page.box(RED), last: page.box(GREEN) };
    };
    const none = render("none");
    Expect.near(none.first.y - none.container.y, 10, "none start");
    Expect.near(none.container.height, 70, "none height");
    Expect.near(none.first.x - none.container.x, 15, "none inline");
    const block = render("block");
    Expect.near(block.first.y - block.container.y, 0, "block start");
    Expect.near(block.container.height, 50, "block height");
    Expect.near(block.first.x - block.container.x, 15, "block keeps inline margins");
    const start = render("block-start");
    Expect.near(start.first.y - start.container.y, 0, "block-start");
    Expect.near(start.container.height, 60, "block-start height");
    const end = render("block-end");
    Expect.near(end.first.y - end.container.y, 10, "block-end start");
    Expect.near(end.container.height, 60, "block-end height");
});

suite.test("margin-trim", "inline trims the inline margins of flex items at the edges", (runner) => {
    const render = (value) => {
        const page = fixture.render(runner, "c { display: flex; margin-trim: " + value + " } a, b { width: 40px; height: 20px; margin: 10px 15px }",
            "<r><c><a/><b/></c></r>");
        return { container: page.box(BLUE), first: page.box(RED), last: page.box(GREEN) };
    };
    const inline = render("inline");
    Expect.near(inline.first.x - inline.container.x, 0, "first");
    Expect.near(inline.last.x - inline.first.x, 70, "inner margins stay");
    const start = render("inline-start");
    Expect.near(start.first.x - start.container.x, 0, "inline-start");
    const end = render("inline-end");
    Expect.near(end.first.x - end.container.x, 15, "inline-end keeps the start");
    const block = render("block");
    Expect.near(block.first.y - block.container.y, 0, "block start of flex items");
    Expect.near(block.container.height, 20, "block of flex items");
});

suite.test("margin-trim", "reaches the margins of descendants that collapse with the trimmed child", (runner) => {
    const page = fixture.render(runner, "c { display: flow-root; margin-trim: block } a { margin-top: 10px } b { margin-top: 30px }");
    Expect.near(page.box(GREEN).y - page.box(BLUE).y, 0, "nested margin");
});

suite.test("margin-trim", "combines block and inline or single sides and ignores values outside the grammar", (runner) => {
    // §3.3: none | [ block || inline ] | [ block-start || inline-start || block-end || inline-end ]
    const offsets = (value) => {
        const page = fixture.render(runner, "c { display: flex; margin-trim: " + value + " } a, b { width: 40px; height: 20px; margin: 10px 15px }",
            "<r><c><a/><b/></c></r>");
        const container = page.box(BLUE);
        const first = page.box(RED);
        return { x: first.x - container.x, y: first.y - container.y, height: container.height };
    };
    for (const value of ["block inline", "inline block", "block-start inline-start block-end"]) {
        const actual = offsets(value);
        Expect.near(actual.x, 0, value + " x");
        Expect.near(actual.y, 0, value + " y");
        Expect.near(actual.height, 20, value + " height");
    }
    const sides = offsets("inline-end block-start");
    Expect.near(sides.x, 15, "start margin kept");
    Expect.near(sides.y, 0, "block start trimmed");
    Expect.near(sides.height, 30, "block end kept");
    for (const value of ["block block-start", "none block", "start", "block, inline"]) {
        const actual = offsets("block; margin-trim: " + value);
        Expect.near(actual.x, 15, "invalid " + value + " x");
        Expect.near(actual.y, 0, "invalid " + value + " y");
    }
});

suite.test("margin-trim", "trims flex items line by line along the cross axis and only the closest line along the main axis", (runner) => {
    const page = fixture.render(runner, "c { display: flex; flex-wrap: wrap; margin-trim: block inline } a, b { width: 100px; height: 20px; margin: 10px 15px }",
        "<r><c><a/><b/></c></r>");
    const container = page.box(BLUE);
    const first = page.box(RED);
    const second = page.box(GREEN);
    Expect.near(first.x - container.x, 0, "first line start");
    Expect.near(second.x - container.x, 0, "second line start");
    Expect.near(first.y - container.y, 0, "first line");
    Expect.near(second.y - first.y, 40, "margins between lines stay");
    Expect.near(container.height, 60, "height");
});

suite.test("margin-trim", "trims the margins of grid items in the tracks next to the trimmed edges", (runner) => {
    const page = fixture.render(runner, "c { display: grid; grid-template-columns: 100px 100px; margin-trim: block inline }"
        + " a, b { width: 40px; height: 20px; margin: 10px 15px }", "<r><c><a/><b/></c></r>");
    const container = page.box(BLUE);
    Expect.near(page.box(RED).x - container.x, 0, "first column");
    Expect.near(page.box(RED).y - container.y, 0, "row start");
    Expect.near(page.box(GREEN).x - container.x, 115, "inner margin of the second column");
    Expect.near(container.height, 20, "height");
});

suite.test("margin-trim", "leaves the margins of floats and of inline-level boxes in a block container", (runner) => {
    const floated = fixture.render(runner, "c { display: flow-root; margin-trim: block } a { float: left; width: 40px; height: 20px; margin-top: 10px }",
        "<r><c><a/></c></r>");
    Expect.near(floated.box(RED).y - floated.box(BLUE).y, 10, "float");
    const inline = fixture.render(runner, "c { display: flow-root; margin-trim: block } a { display: inline-block; width: 40px; height: 20px; margin-top: 10px }",
        "<r><c><a/></c></r>");
    Expect.near(inline.box(RED).y - inline.box(BLUE).y, 10, "inline block");
});

suite.test("margin-trim", "leaves inline margins of block children, the container's own margins and sibling margins", (runner) => {
    const page = fixture.render(runner, "c { display: flow-root; margin-trim: block inline } a, b { height: 20px; margin: 10px 15px }",
        "<r><c><a/><b/></c></r>");
    Expect.near(page.box(RED).x - page.box(BLUE).x, 15, "inline margin of a block child");
    Expect.near(page.box(BLUE).x, 100, "the container keeps its own margin");
    Expect.near(page.box(BLUE).y, 100, "the container keeps its own block margin");
    Expect.near(page.box(GREEN).y - page.box(RED).y, 30, "margins between siblings stay");
});

suite.test("margin-trim", "ignores collapsed flex items and collapsed grid tracks but not empty ones", (runner) => {
    const flex = fixture.render(runner, "c { display: flex; margin-trim: inline } a, b { width: 40px; height: 20px; margin: 0 15px }"
        + " d { visibility: collapse; width: 40px }", "<r><c><d/><a/><b/></c></r>");
    Expect.near(flex.box(RED).x - flex.box(BLUE).x, 0, "first visible item");
    const grid = (repeat) => {
        const page = fixture.render(runner, "c { display: grid; width: 200px; grid-template-columns: repeat(" + repeat + ", 100px);"
            + " justify-content: start; margin-trim: inline } a { grid-column: 2; width: 40px; height: 20px; margin: 0 15px }",
            "<r><c><a/></c></r>");
        return page.box(RED).x - page.box(BLUE).x;
    };
    Expect.near(grid("auto-fit"), 0, "collapsed track before the item");
    Expect.near(grid("auto-fill"), 115, "empty track before the item");
});

suite.test("margin-trim", "is not affected by alignment space", (runner) => {
    const page = fixture.render(runner, "c { display: flex; justify-content: center; margin-trim: inline } "
        + "a { width: 40px; height: 20px; margin-left: 30px }", "<r><c><a/></c></r>");
    Expect.near(page.box(RED).x - page.box(BLUE).x, 80, "centred without the trimmed margin");
});

suite.test("margin-trim", "follows the main axis of a column flex container", (runner) => {
    const page = fixture.render(runner, "c { display: flex; flex-direction: column; margin-trim: block inline } "
        + "a, b { height: 20px; margin: 10px 15px }", "<r><c><a/><b/></c></r>");
    const container = page.box(BLUE);
    Expect.near(page.box(RED).y - container.y, 0, "first item");
    Expect.near(page.box(GREEN).y - page.box(RED).y, 40, "between items");
    Expect.near(container.height, 60, "last item");
    Expect.near(page.box(RED).x - container.x, 0, "cross axis of every line");
    Expect.near(page.box(RED).width, 200, "width");
});

suite.test(["margin", "padding"], "inline boxes take room in the inline axis only", (runner) => {
    const render = (css) => fixture.render(runner, "c { line-height: 20px } a { display: inline; " + css + " } b { display: inline }",
        "<r><c><a>aa<b>bb</b></a></c></r>");
    const plain = render("");
    const margined = render("margin: 30px 10px");
    Expect.near(margined.box(GREEN).x - plain.box(GREEN).x, 10, "horizontal margin");
    Expect.near(margined.box(GREEN).y, plain.box(GREEN).y, "vertical margin");
    Expect.near(margined.box(BLUE).height, plain.box(BLUE).height, "line height");
    const padded = render("padding: 30px 10px");
    Expect.near(padded.box(GREEN).x - plain.box(GREEN).x, 10, "horizontal padding");
    Expect.near(padded.box(BLUE).height, plain.box(BLUE).height, "vertical padding does not grow the line");
});

suite.test(["margin", "padding"], "apply to the first letter", (runner) => {
    const page = fixture.render(runner, "a::first-letter { background: " + GREEN + "; margin-left: 10px; padding: 0 5px }",
        "<r><c><a>aaaa</a></c></r>");
    Expect.near(page.box(GREEN).x - page.box(RED).x, 10, "margin");
    Expect.near(page.box(GREEN).width, 22, "padding", 0.6);
});

suite.test(["margin", "padding"], "take the CSS wide keywords", (runner) => {
    const at = (css) => fixture.padded(runner, css);
    fixture.sides(at("padding: 7px; padding: initial"), { top: 0, left: 0 }, "initial");
    fixture.sides(at("padding: 7px; padding: unset"), { top: 0, left: 0 }, "unset");
    const margin = fixture.render(runner, "c { margin-left: 30px } a { height: 20px; margin-left: inherit }");
    Expect.near(margin.box(RED).x - margin.box(BLUE).x, 30, "inherited margin");
});

suite.test("margin-trim", "reaches the collapsed margins of the last child's descendants", (runner) => {
    const page = fixture.render(runner, "c { display: flow-root; margin-trim: block-end } a { margin-bottom: 10px } b { margin-bottom: 30px }");
    Expect.near(page.box(BLUE).height, 20, "nested margin");
});

suite.test("margin-trim", "is not inherited by an inner container", (runner) => {
    const page = fixture.render(runner, "c { display: flex; margin-trim: inline } a { display: flex; width: 100px } "
        + "b { width: 20px; margin: 0 15px }");
    Expect.near(page.box(GREEN).x - page.box(RED).x, 15, "inner item keeps its margin");
});

suite.test("margin-trim", "trims the block start margin in a multi-column container", (runner) => {
    const page = fixture.render(runner, "c { column-count: 2; margin-trim: block-start } a { height: 20px; margin-top: 10px }",
        "<r><c><a/></c></r>");
    Expect.near(page.box(RED).y - page.box(BLUE).y, 0, "first column");
});

suite.test(["margin", "padding"], "ruby annotation containers take neither", (runner) => {
    const below = (css) => fixture.render(runner, "p { display: ruby } x { display: ruby-base } y { display: ruby-text-container }"
        + " z { display: ruby-text } " + css, "<r><c><p><x>ab</x><y><z>cd</z></y></p><b/></c></r>").box(GREEN);
    Expect.box(below("y { margin: 20px; padding: 20px }"), below(""), "no effect");
});

suite.test(["margin", "padding"], "internal table boxes take no margin and only cells take padding", (runner) => {
    const page = fixture.render(runner, "t { display: table; border-spacing: 0 } g { display: table-row; margin: 11px; padding: 9px }"
        + " a { display: table-cell; margin: 15px; padding: 5px } b { width: 20px }", "<r><c><t><g><a><b/></a></g></t></c></r>");
    Expect.near(page.box(RED).x - page.box(BLUE).x, 0, "no margin or row padding");
    Expect.near(page.box(RED).y - page.box(BLUE).y, 0, "no block margin or row padding");
    Expect.near(page.box(GREEN).x - page.box(RED).x, 5, "cell padding");
});

suite.test(["margin-top", "margin-left", "padding-top", "padding-left"], "percentages refer to the logical width of the containing block", (runner) => {
    // §3.1 and §4.1: in vertical writing the logical width is the physical height.
    const page = fixture.render(runner, "c { writing-mode: vertical-rl; height: 300px; padding: 1px 0 } a { padding-left: 10%; padding-top: 5%; margin-top: 10% }"
        + " b { width: 20px }");
    Expect.near(page.box(GREEN).x - page.box(RED).x, 30, "padding-left");
    Expect.near(page.box(GREEN).y - page.box(RED).y, 15, "padding-top");
    Expect.near(page.box(RED).y - page.box(BLUE).y - 1, 30, "margin-top");
});
