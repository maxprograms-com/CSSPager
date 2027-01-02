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

class Lines {
    page(runner, small, big = "", paragraph = "") {
        return runner.render({
            xml: "<r><p><a>x</a><b>y</b></p><q>z</q></r>",
            css: "p { display: block; margin: 100px 0 0 0; " + paragraph + " } q { display: block } a { font-size: 40px; " + big + " } b { " + small + " }"
        }).page();
    }

    drop(runner, small, big) {
        const page = this.page(runner, small, big);
        return page.find("y").y - page.find("x").y;
    }

    initial(runner, css, paragraph = "", attributes = "") {
        return runner.render({
            xml: "<r><p" + attributes + ">" + "Aaa " + "bbb ".repeat(40).trim() + "</p></r>",
            css: "p { display: block; width: 200px; margin: 0; " + paragraph + " } p::first-letter { " + css + " }"
        }).page();
    }

    body(page) {
        const rows = [];
        const glyphs = page.glyphs().filter((glyph) => Math.abs(glyph.size - 20) < 0.01 && glyph.text.trim() !== "");
        for (const glyph of glyphs.sort((a, b) => a.y - b.y || a.x - b.x)) {
            const last = rows[rows.length - 1];
            if (last === undefined || Math.abs(glyph.y - last.y) >= 1) {
                rows.push({ x: glyph.x, y: glyph.y });
            }
        }
        return rows;
    }

    height(runner, inner, css) {
        const sheet = "p, q, d { display: block } " + css;
        const below = (xml) => runner.render({ xml, css: sheet }).page().find("z").y;
        return below("<r><p>" + inner + "</p><q>z</q></r>") - below("<r><q>z</q></r>");
    }

    block(runner, inner, css) {
        return runner.render({ xml: "<r><p>" + inner + "</p><q>z</q></r>", css: "p, q, d { display: block } p { margin: 100px 0 0 0 } " + css }).page();
    }
}

const suite = new SpecSuite("css-inline-3");
const lines = new Lines();

suite.test("line-height", "sets the height of line boxes", (runner) => {
    const step = (value) => {
        const page = runner.render({ xml: "<r><p>aa bb</p></r>", css: "p { display: block; width: 30px; line-height: " + value + " }" }).page().lines();
        return page[1].y - page[0].y;
    };
    Expect.near(step("30px"), 30, "length");
    Expect.near(step("2"), 40, "number");
    Expect.near(step("150%"), 30, "percentage");
    Expect.near(step("30px; line-height: -1px"), 30, "invalid value");
    // NotoSansMono: ascent 1069 and descent 293 units in 1000.
    Expect.near(step("normal"), 27.24, "normal", 0.5);
});

suite.test("line-height", "inherits a number as a factor and a percentage as a length", (runner) => {
    const step = (value) => {
        const rows = runner.render({
            xml: "<r><p><a>aa bb</a></p></r>",
            css: "p { display: block; width: 90px; font-size: 20px; line-height: " + value + " } a { display: block; font-size: 40px; width: 60px }"
        }).page().lines();
        return rows[1].y - rows[0].y;
    };
    Expect.near(step("2"), 80, "number");
    Expect.near(step("200%"), 40, "percentage");
    Expect.near(step("2em"), 40, "length");
});

suite.test("initial-letter", "rejects sizes below one and sinks that are not positive integers", (runner) => {
    for (const value of ["0.5", "-2", "3 0", "3 1.5", "3 -1", "drop", "normal 2"]) {
        Expect.near(lines.initial(runner, "initial-letter: " + value).find("A").size, 20, value);
    }
    assert.ok(lines.initial(runner, "initial-letter: 2.5").find("A").size > 40, "a fraction is allowed as size");
});

suite.test("vertical-align", "shifts and aligns inline boxes", (runner) => {
    Expect.near(lines.drop(runner, "vertical-align: baseline"), 0, "baseline");
    Expect.near(lines.drop(runner, "vertical-align: 10px"), -10, "length raises");
    Expect.near(lines.drop(runner, "vertical-align: 50%; line-height: 20px"), -10, "percentage of line height");
    assert.ok(lines.drop(runner, "vertical-align: sub") > 1, "sub");
    assert.ok(lines.drop(runner, "vertical-align: super") < -1, "super");
    assert.ok(lines.drop(runner, "vertical-align: text-top") < -10, "text-top");
    assert.ok(lines.drop(runner, "vertical-align: text-bottom") > 2, "text-bottom");
    assert.ok(lines.drop(runner, "vertical-align: top") < -5, "top");
    assert.ok(lines.drop(runner, "vertical-align: bottom") > 1, "bottom");
});

suite.test("baseline-shift", "moves a box from its baseline", (runner) => {
    Expect.near(lines.drop(runner, "baseline-shift: 8px"), -8, "length");
    Expect.near(lines.drop(runner, "baseline-shift: -8px"), 8, "negative");
    assert.ok(lines.drop(runner, "baseline-shift: super") < -1, "super");
    assert.ok(lines.drop(runner, "baseline-shift: sub") > 1, "sub");
    assert.ok(lines.drop(runner, "baseline-shift: top") < -5, "top");
});

suite.test("alignment-baseline", "chooses the baseline aligned with the parent's", (runner) => {
    Expect.near(lines.drop(runner, "alignment-baseline: baseline"), 0, "baseline");
    // Middle: half the x height above the baseline of each; the large x height is greater.
    assert.ok(lines.drop(runner, "", "alignment-baseline: middle") < -1, "middle");
    assert.ok(Math.abs(lines.drop(runner, "alignment-baseline: text-top")) > 2, "text-top");
});

suite.test("dominant-baseline", "sets the baseline the children align on", (runner) => {
    Expect.near(lines.drop(runner, ""), 0, "auto");
    const page = lines.page(runner, "", "", "dominant-baseline: text-top");
    assert.ok(page.find("x").y - page.find("y").y > 10, "tops are aligned");
});

suite.test("baseline-source", "chooses the first or last line of an inline block", (runner) => {
    const at = (value) => {
        const page = runner.render({
            xml: "<r><p>x<a>one two</a></p></r>", css: "p { display: block; margin-top: 100px } a { display: inline-block; width: 40px; baseline-source: "
                + value + " }"
        }).page();
        return page.find("x").y - page.find("one").y;
    };
    Expect.near(at("auto"), 20, "auto takes the last line");
    Expect.near(at("first"), 0, "first");
    Expect.near(at("last"), 20, "last");
});

suite.test("initial-letter", "sizes a drop capital over several lines", (runner) => {
    const page = lines.initial(runner, "initial-letter: 3");
    const cap = page.find("A");
    const rows = lines.body(page);
    assert.ok(cap.size > 45, "the letter is large, " + cap.size);
    Expect.near(cap.y, rows[2].y, "its baseline is that of the third line", 1);
    assert.ok(rows[0].x > 0 && rows[2].x > 0, "three lines are indented");
    Expect.near(rows[3].x, 0, "the fourth is not");
    const raised = lines.initial(runner, "initial-letter: 3 1");
    assert.ok(raised.find("A").y < cap.y - 30, "sinking one line raises it");
    Expect.near(lines.initial(runner, "initial-letter: normal").find("A").size, 20, "normal");
});

suite.test("initial-letter", "takes drop and raise in place of a sink", (runner) => {
    const at = (value) => lines.initial(runner, "initial-letter: " + value).find("A").y;
    Expect.near(at("3 drop"), at("3"), "drop sinks by the size");
    Expect.near(at("drop 3"), at("3"), "either order");
    Expect.near(at("3 raise"), at("3 1"), "raise sinks one line");
});

suite.test(["vertical-align", "baseline-shift"], "takes the center and the first and last keywords", (runner) => {
    assert.ok(Math.abs(lines.drop(runner, "baseline-shift: center")) > 1, "center");
    Expect.near(lines.drop(runner, "vertical-align: center"), lines.drop(runner, "baseline-shift: center"), "shorthand");
    const at = (value) => {
        const page = runner.render({
            xml: "<r><p>x<a>one two</a></p></r>", css: "p { display: block; margin-top: 100px } a { display: inline-block; width: 40px; vertical-align: "
                + value + " }"
        }).page();
        return page.find("x").y - page.find("one").y;
    };
    Expect.near(at("first"), 0, "first");
    Expect.near(at("last"), 20, "last");
});

suite.test(["alignment-baseline", "dominant-baseline"], "align central and hanging baselines", (runner) => {
    assert.ok(lines.drop(runner, "", "alignment-baseline: central") < -1, "central of one box");
    assert.ok(lines.drop(runner, "", "", "dominant-baseline: central") < -1, "central of all");
    assert.ok(lines.drop(runner, "", "", "dominant-baseline: hanging") < -5, "hanging");
});

suite.test("initial-letter-align", "chooses the alignment points of the initial", (runner) => {
    const size = (value) => lines.initial(runner, "initial-letter: 3; initial-letter-align: " + value).find("A").size;
    assert.ok(size("alphabetic") > 45, "alphabetic");
    assert.notEqual(size("ideographic"), size("alphabetic"), "ideographic uses other metrics");
    assert.ok(size("hanging") > 30, "hanging");
});

suite.test("initial-letter-wrap", "chooses how lines follow the glyph shape", (runner) => {
    const starts = (value) => lines.body(lines.initial(runner, "initial-letter: 3; initial-letter-wrap: " + value)).slice(0, 3).map((row) => row.x);
    const none = starts("none");
    const all = starts("all");
    assert.ok(all[0] < none[0], "the narrow top of the A lets the first line come closer");
    assert.ok(starts("first")[0] <= none[0], "first");
    Expect.near(starts("10px")[0], 10, "offset from the box edge", 60);
});

suite.test("inline-sizing", "sizes an inline box by its content or normally", (runner) => {
    const height = (value) => runner.render({
        xml: "<r><p><a>x</a></p></r>", css: "p { display: block } a { line-height: 40px; background: red; inline-sizing: " + value + " }"
    }).page().box("#ff0000").height;
    Expect.near(height("normal"), 27.24, "content area from the font", 0.6);
    Expect.near(height("stretch"), 40, "stretches to the line height");
});

suite.test("line-fit-edge", "chooses the metrics a line box is fitted to", (runner) => {
    const step = (value) => {
        const rows = runner.render({
            xml: "<r><p>aa bb</p></r>", css: "p { display: block; width: 30px; line-height: 1; line-fit-edge: " + value + "; text-box-trim: trim-both }"
        }).page().lines();
        return rows[0].y;
    };
    assert.ok(step("cap alphabetic") < step("text"), "trimming to the cap height raises the first line");
    assert.ok(step("ex alphabetic") < step("cap alphabetic"), "the x height is lower still");
});

suite.test("text-box-trim", "trims the space above the first and below the last line", (runner) => {
    const at = (value) => {
        const page = lines.page(runner, "", "", "font-size: 20px; line-height: 40px; text-box-trim: " + value);
        return [page.find("y").y, page.find("z").y];
    };
    const none = at("none");
    assert.ok(at("trim-start")[0] < none[0] - 3, "start");
    assert.ok(at("trim-end")[1] < none[1] - 3, "end moves what follows");
    Expect.near(at("trim-end")[0], none[0], "end keeps the start");
    assert.ok(at("trim-both")[1] < at("trim-start")[1] - 3, "both");
});

suite.test("text-box-edge", "chooses the edges trimmed to", (runner) => {
    const first = (value) => lines.page(runner, "", "", "text-box-trim: trim-start; text-box-edge: " + value).find("x").y;
    // NotoSansMono: cap height 714 and x height 536 units, at 40px.
    Expect.near(first("cap alphabetic"), 100 + 0.714 * 40, "cap", 0.6);
    Expect.near(first("ex alphabetic"), 100 + 0.536 * 40, "ex", 0.6);
    Expect.near(first("text"), 100 + 1.069 * 40, "text", 0.6);
});

suite.test("text-box", "is the shorthand of trim and edge", (runner) => {
    const first = (value) => lines.page(runner, "", "", "text-box: " + value).find("x").y;
    Expect.near(first("trim-start cap alphabetic"), 100 + 0.714 * 40, "both", 0.6);
    assert.ok(first("normal") > 120, "normal");
    Expect.near(first("cap alphabetic"), 100 + 0.714 * 40, "edge alone trims both", 0.6);
});

suite.test("line-height", "gives phantom line boxes no height", (runner) => {
    const height = (inner, css = "") => lines.height(runner, inner, css);
    Expect.near(height("<a></a>", ""), 0, "empty inline box");
    Expect.near(height(" <a> </a> ", ""), 0, "collapsible white space");
    Expect.near(height("<a></a>", "a { padding: 9px 0; border-top: 2px solid red; margin: 4px 0 }"), 0, "block axis decorations only");
    Expect.near(height("<a></a>", "a { margin-left: 5px }"), 20, "inline margin");
    Expect.near(height("<a></a>", "a { padding-right: 5px }"), 20, "inline padding");
    Expect.near(height("<a></a>", "a { border-left: 2px solid red }"), 20, "inline border");
    Expect.near(height("<a></a>", "a { display: inline-block; width: 5px }"), 20, "atomic inline");
    Expect.near(height("  ", "p { white-space: pre }"), 20, "preserved white space");
    Expect.near(height("&#10;", "p { white-space: pre-line }"), 20, "forced break");
});

suite.test("line-height", "lets margins collapse through a phantom line box", (runner) => {
    const distance = (css) => {
        const page = runner.render({ xml: "<r><q>x</q><p><a></a></p><q>z</q></r>", css: "p, q { display: block } p { margin: 30px 0 } " + css }).page();
        return page.find("z").y - page.find("x").y;
    };
    Expect.near(distance(""), 50, "phantom");
    Expect.near(distance("a { margin-left: 5px }"), 100, "a real line");
});

suite.test("line-height", "paints inline boxes in document order whatever z-index says", (runner) => {
    const page = runner.render({
        xml: "<r><p><a>x</a><b>y</b></p></r>",
        css: "p { display: block } a { background: red; margin-right: -12px; z-index: 5; color: transparent } b { background: blue; color: transparent }"
    }).page();
    Expect.color(page.colorAt(6, 10), "#0000ff", "the later box is on top");
});

suite.test("line-height", "fits the line box to the layout bounds of each inline box", (runner) => {
    const height = (css) => lines.height(runner, "<a>x</a>", css);
    Expect.near(height("a { line-height: 50px }"), 50, "a taller child");
    Expect.near(height("a { padding: 10px 0; border: 5px solid red; margin: 7px 0 }"), 20, "leading ignores box decorations");
    Expect.near(height("a { line-fit-edge: text; padding: 10px 0 }"), 40, "other edges include them", 0.1);
    Expect.near(height("a { line-fit-edge: text; line-height: 60px }"), 27.24, "no positive half-leading", 0.1);
    Expect.near(height("p { line-fit-edge: text; line-height: 40px }"), 40, "the root keeps its half-leading", 0.1);
    Expect.near(height("p { line-height: 10px } a { font-size: 40px; line-fit-edge: cap alphabetic; line-height: 60px }"), 28.56, "cap edge", 0.1);
});

suite.test("line-fit-edge", "accumulates negative margins on descendant inline boxes", (runner) => {
    const css = "p { line-height: 0 } a { line-fit-edge: text; line-height: 40px } b { line-height: 40px }";
    Expect.near(lines.height(runner, "<a><b>x</b></a>", css), 27.24, "no margin", 0.1);
    Expect.near(lines.height(runner, "<a><b>x</b></a>", css + " a { margin: -4px 0 }"), 19.24, "negative margin", 0.1);
});

suite.test("baseline-shift", "takes a percentage of its own line height", (runner) => {
    Expect.near(lines.drop(runner, "baseline-shift: 50%; line-height: 40px"), -20, "raised");
    Expect.near(lines.drop(runner, "baseline-shift: -50%; line-height: 40px"), 20, "lowered");
    assert.ok(lines.drop(runner, "baseline-shift: bottom") > 1, "bottom");
});

suite.test("vertical-align", "combines its longhands and rejects other values", (runner) => {
    const drop = (value) => lines.drop(runner, "", "vertical-align: " + value);
    Expect.near(drop("middle 8px"), drop("middle") + 8, "alignment and shift");
    Expect.near(drop("8px middle"), drop("middle 8px"), "any order");
    for (const value of ["hanging", "first last", "sub super", "middle central", "10px 5px", "text-before-edge", "text-after-edge"]) {
        Expect.near(lines.drop(runner, "vertical-align: 10px; vertical-align: " + value), -10, value);
    }
    Expect.near(lines.drop(runner, "baseline-shift: 10px; vertical-align: baseline"), 0, "the shorthand resets the shift");
    Expect.near(lines.drop(runner, "alignment-baseline: middle; alignment-baseline: hanging"),
        lines.drop(runner, "alignment-baseline: middle"), "hanging is not an alignment baseline");
    Expect.near(lines.drop(runner, "baseline-shift: 10px; baseline-shift: middle"), -10, "middle is not a shift");
});

suite.test("alignment-baseline", "takes each baseline of the parent", (runner) => {
    const drop = (value) => lines.drop(runner, "", "alignment-baseline: " + value);
    Expect.near(drop("alphabetic"), 0, "alphabetic");
    Expect.near(drop("text-bottom"), 5.86, "text-bottom", 0.1);
    Expect.near(drop("text-top"), -21.38, "text-top", 0.1);
    Expect.near(drop("middle"), -5.36, "middle", 0.1);
    assert.ok(drop("ideographic") > 1, "ideographic is under the alphabetic baseline");
    assert.ok(drop("mathematical") < -1, "mathematical is above it");
});

suite.test("dominant-baseline", "takes each baseline and is inherited", (runner) => {
    const drop = (value) => lines.drop(runner, "", "", "dominant-baseline: " + value);
    Expect.near(drop("alphabetic"), 0, "alphabetic");
    Expect.near(drop("text-bottom"), 5.86, "text-bottom", 0.1);
    Expect.near(drop("text-top"), -21.38, "text-top", 0.1);
    Expect.near(drop("middle"), -5.36, "middle", 0.1);
    assert.ok(drop("ideographic") > 1, "ideographic");
    assert.ok(drop("mathematical") < -1, "mathematical");
    Expect.near(lines.drop(runner, "", "dominant-baseline: text-bottom"), 0, "a child does not change its parent's baseline");
});

suite.test("baseline-source", "takes the first line of a box that is not an inline block", (runner) => {
    const at = (value) => {
        const page = runner.render({
            xml: "<r><p>x<a>one two</a></p></r>",
            css: "p { display: block; margin-top: 100px } a { display: inline-flex; width: 40px; baseline-source: " + value + " }"
        }).page();
        return page.find("x").y - page.find("one").y;
    };
    Expect.near(at("auto"), 0, "auto");
    Expect.near(at("last"), 20, "last");
});

suite.test("vertical-align", "positions the content of table cells", (runner) => {
    const down = (value) => {
        const page = runner.render({
            xml: "<r><t><row><c>x</c><d>y</d></row></t></r>",
            css: "t { display: table } row { display: table-row } c, d { display: table-cell; padding: 0 } c { height: 100px; vertical-align: top } "
                + "d { vertical-align: " + value + " }"
        }).page();
        return page.find("y").y - page.find("x").y;
    };
    Expect.near(down("top"), 0, "top is start");
    Expect.near(down("middle"), 40, "middle is center");
    Expect.near(down("bottom"), 80, "bottom is end");
});

suite.test(["alignment-baseline", "vertical-align"], "synthesizes the baselines of atomic inlines", (runner) => {
    const at = (css) => {
        const page = runner.render({
            xml: "<r><p>x<a></a></p></r>",
            css: "p { display: block; margin-top: 100px } a { display: inline-block; width: 10px; height: 50px; background: red; " + css + " }"
        }).page();
        const box = page.box("#ff0000");
        return { top: box.y0 - page.find("x").y, bottom: box.y1 - page.find("x").y };
    };
    Expect.near(at("").bottom, 0, "bottom margin edge on the baseline");
    Expect.near(at("margin-bottom: 7px").bottom, -7, "margin edge, not border edge");
    Expect.near(at("height: 20px; margin-bottom: -4px").bottom, 4, "negative margin");
    Expect.near(at("vertical-align: text-top").top, -21.38, "text-top", 0.1);
    Expect.near(at("vertical-align: text-bottom").bottom, 5.86, "text-bottom", 0.1);
    Expect.near(at("vertical-align: middle").top, -30.36, "halfway on the x middle", 0.1);
});

suite.test("inline-sizing", "stretches the margin box, is inherited and leaves height without effect", (runner) => {
    const height = (css) => runner.render({
        xml: "<r><p><a>x</a></p></r>", css: "p { display: block; line-height: 40px } a { background: red; " + css + " }"
    }).page().box("#ff0000").height;
    Expect.near(height("inline-sizing: stretch; margin: 3px 0"), 34, "margins stay inside the line", 0.1);
    Expect.near(height("inline-sizing: stretch; padding: 5px 0"), 40, "padding is part of the stretched box", 0.1);
    Expect.near(height("padding: 5px 0"), 37.24, "normal adds padding to the content area", 0.6);
    Expect.near(height("height: 100px"), 27.24, "height", 0.6);
    Expect.near(height("line-height: 40px } p { inline-sizing: stretch"), 40, "inherited", 0.1);
});

suite.test("text-box-trim", "trims the content box of an inline box", (runner) => {
    const box = (css) => {
        const page = runner.render({ xml: "<r><p><a>x</a></p></r>", css: "p { display: block; margin-top: 100px } a { background: red; " + css + " }" }).page();
        const painted = page.box("#ff0000");
        return { over: page.find("x").y - painted.y0, under: painted.y1 - page.find("x").y };
    };
    const both = box("text-box-trim: trim-both; text-box-edge: cap alphabetic");
    Expect.near(both.over, 14.28, "cap", 0.1);
    Expect.near(both.under, 0, "alphabetic", 0.1);
    const start = box("text-box-trim: trim-start; text-box-edge: cap alphabetic");
    Expect.near(start.over, 14.28, "start over", 0.1);
    Expect.near(start.under, 5.86, "start keeps the under edge", 0.1);
    const end = box("text-box-trim: trim-end; text-box-edge: cap alphabetic");
    Expect.near(end.under, 0, "end under", 0.1);
    const none = box("text-box-edge: cap alphabetic");
    Expect.near(none.over, 21.38, "none is text over", 0.1);
    Expect.near(none.under, 5.86, "none is text under", 0.1);
});

suite.test("text-box-trim", "trims the last line to its under edge", (runner) => {
    const below = (edge) => lines.block(runner, "x", "p { line-height: 40px; text-box-trim: trim-end; text-box-edge: " + edge + " }").find("z").y;
    Expect.near(below("cap alphabetic"), 100 + 27.76 + 17.76, "alphabetic", 0.1);
    Expect.near(below("text"), 100 + 27.76 + 5.86 + 17.76, "text", 0.1);
    Expect.near(below("text alphabetic"), below("cap alphabetic"), "two values");
});

suite.test("text-box-trim", "reaches the first line through block containers only", (runner) => {
    const first = (css, inner = "<d>x</d>") => lines.block(runner, inner, "p { line-height: 40px; text-box-trim: trim-start; text-box-edge: cap alphabetic } "
        + css).find("x").y - 100;
    Expect.near(first(""), 14.28, "a child block", 0.1);
    Expect.near(first("p { padding-top: 10px }"), 24.28, "its own padding does not intervene", 0.1);
    Expect.near(first("d { padding-top: 10px }"), 37.76, "padding of a descendant intervenes", 0.1);
    Expect.near(first("d { border-top: 2px solid black }"), 29.76, "border of a descendant intervenes", 0.1);
    Expect.near(first("d { display: flex }"), 27.76, "not into a flex container", 0.1);
    Expect.near(first("d { display: grid }"), 27.76, "not into a grid container", 0.1);
    Expect.near(first("d { text-box-edge: ex alphabetic }"), 10.72, "edge of the block that holds the line", 0.1);
    Expect.near(first("d { text-box-trim: trim-start; text-box-edge: ex alphabetic }"), 10.72, "innermost request", 0.1);
});

suite.test("text-box-trim", "trims every column", (runner) => {
    const page = runner.render({
        xml: "<r><p>aa bb cc dd</p></r>",
        css: "p { display: block; width: 100px; columns: 2; column-gap: 20px; line-height: 40px; text-box-trim: trim-start; text-box-edge: cap alphabetic }"
    }).page();
    Expect.near(page.find("aa").y, 14.28, "first column", 0.1);
    Expect.near(page.find("cc").y, 14.28, "second column", 0.1);
});

suite.test("text-box-trim", "follows box-decoration-break across pages", (runner) => {
    const second = (value) => runner.render({
        xml: "<r><p>" + "aa ".repeat(20).trim() + "</p></r>",
        css: "p { display: block; width: 30px; line-height: 40px; text-box-trim: trim-start; text-box-edge: cap alphabetic; box-decoration-break: "
            + value + " }"
    }).page(2).lines()[0].y;
    Expect.near(second("slice"), 27.76, "slice trims the first fragment only", 0.1);
    Expect.near(second("clone"), 14.28, "clone trims each", 0.1);
});

suite.test(["text-box-edge", "text-box-trim"], "rejects other values", (runner) => {
    const first = (css) => lines.block(runner, "x", "p { line-height: 40px; " + css + " }").find("x").y - 100;
    for (const value of ["alphabetic text", "text cap", "text ex", "alphabetic", "leading"]) {
        Expect.near(first("text-box-trim: trim-start; text-box-edge: cap alphabetic; text-box-edge: " + value), 14.28, value, 0.1);
    }
    for (const value of ["both", "start", "trim-start trim-end"]) {
        Expect.near(first("text-box-trim: " + value), 27.76, value, 0.1);
    }
});

suite.test("text-box", "sets the omitted longhands", (runner) => {
    const first = (css) => lines.block(runner, "x", "p { line-height: 40px; " + css + " }").find("x").y - 100;
    Expect.near(first("line-fit-edge: cap alphabetic; text-box: trim-start"), 14.28, "auto edge follows line-fit-edge", 0.1);
    Expect.near(first("text-box: trim-start"), 21.38, "auto with leading is text", 0.1);
    Expect.near(first("text-box-trim: trim-start; text-box: normal"), 27.76, "normal removes trimming", 0.1);
});

suite.test("initial-letter", "computes the font size from the lines it spans", (runner) => {
    const page = (value) => lines.initial(runner, "initial-letter: " + value);
    const drop = page("3");
    // Cap height 714: two line heights plus the cap height of the text, over the ratio.
    Expect.near(drop.find("A").size, 54.28 / 0.714, "three lines", 0.2);
    const rows = lines.body(drop);
    Expect.near(rows[1].y - rows[0].y, 20, "line boxes keep their height");
    Expect.near(drop.find("A").y - 54.28, rows[0].y - 14.28, "cap tops align", 0.2);
    const sunken = page("3 2");
    Expect.near(sunken.find("A").size, drop.find("A").size, "sunken size", 0.2);
    Expect.near(sunken.find("A").y, lines.body(sunken)[1].y, "sunken two lines", 0.2);
    const raised = page("3 1");
    Expect.near(raised.find("A").y, lines.body(raised)[0].y, "raised", 0.2);
    Expect.near(raised.find("A").y, 54.28, "stays below the top of its block", 0.2);
    const fraction = page("2.5");
    Expect.near(fraction.find("A").size, 44.28 / 0.714, "fractional size", 0.2);
    Expect.near(fraction.find("A").y, lines.body(fraction)[1].y, "drop floors the sink", 0.2);
});

suite.test("initial-letter", "ignores font size, line height and vertical alignment", (runner) => {
    const letter = (css) => lines.initial(runner, "initial-letter: 3; " + css).find("A");
    const plain = letter("");
    const styled = letter("font-size: 10px; line-height: 100px; vertical-align: 10px");
    Expect.near(styled.size, plain.size, "size");
    Expect.near(styled.y, plain.y, "position");
});

suite.test("initial-letter", "keeps margins outside its size and in the exclusion", (runner) => {
    const at = (css) => lines.initial(runner, "initial-letter: 3; " + css);
    const plain = lines.body(at(""))[1].x;
    Expect.near(lines.body(at("margin-right: 10px"))[1].x, plain + 10, "margin");
    Expect.near(lines.body(at("margin-right: 1em"))[1].x, plain + 20, "em is the computed size");
    Expect.near(at("padding-right: 10px").find("A").size, at("").find("A").size, "padding does not resize");
});

suite.test("initial-letter", "honors text-align in a definite width and text-indent", (runner) => {
    const adjacent = lines.initial(runner, "initial-letter: 3; width: 5em; text-align: right; margin-left: -5em", "margin-left: 5em");
    Expect.near(adjacent.find("A").end, 100, "aligned to the end of its box", 1);
    Expect.near(lines.body(adjacent)[1].x, 100, "the text is beside it", 1);
    const indented = lines.initial(runner, "initial-letter: 3", "text-indent: 30px");
    // The letter is kerned by its side bearing.
    Expect.near(indented.find("A").x, 30, "indent moves the letter", 4);
});

suite.test("initial-letter", "applies to first inline boxes only", (runner) => {
    const size = (xml, css) => runner.render({ xml: "<r><p>" + xml + "</p></r>", css: "p { display: block; margin: 0; width: 300px } " + css }).page()
        .find("T").size;
    assert.ok(size("<a>T</a> more text", "a { initial-letter: 2 }") > 30, "a first child");
    assert.ok(size("<a><b>T</b></a> more", "b { initial-letter: 2 }") > 30, "a first child of a first child");
    Expect.near(size("<b>x</b><a>T</a> more", "a { initial-letter: 2 }"), 20, "a second sibling");
    Expect.near(size("x <a>T</a> more", "a { initial-letter: 2 }"), 20, "preceded by text");
    Expect.near(size("<a><b>T</b></a> more", "a { initial-letter: 2 } b { initial-letter: 3 }"),
        size("<a>T</a> more", "a { initial-letter: 2 }"), "inside an initial letter");
    Expect.near(size("<a>T</a> more", "a { initial-letter: 2; float: left }"), 20, "a float");
    Expect.near(size("<a>T</a> more", "a { initial-letter: 2; position: absolute }"), 20, "positioned");
});

suite.test("initial-letter", "applies to an inside marker", (runner) => {
    const page = runner.render({
        xml: "<r><p>one two</p></r>",
        css: "p { display: list-item; list-style-position: inside; margin: 0 } p::marker { content: \"M\"; initial-letter: 2 }"
    }).page();
    assert.ok(page.find("M").size > 30, "marker size");
});

suite.test("initial-letter", "sizes an atomic inline and wraps the text around it", (runner) => {
    const page = runner.render({
        xml: "<r><p><a></a>" + "bbb ".repeat(20).trim() + "</p></r>",
        css: "p { display: block; margin: 0; width: 200px } a { display: inline-block; width: 30px; background: red; initial-letter: 2 }"
    }).page();
    Expect.near(page.box("#ff0000").height, 34.28, "from cap top to the second baseline", 0.5);
    Expect.near(lines.body(page)[1].x, 30, "second line", 0.5);
});

suite.test("initial-letter", "is monolithic and keeps the lines beside it together", (runner) => {
    const rendered = runner.render({
        xml: "<r><q></q><p>" + "Aaa " + "bbb ".repeat(20).trim() + "</p></r>",
        css: "q, p { display: block; margin: 0 } q { height: 560px } p { width: 200px; orphans: 1; widows: 1 } p::first-letter { initial-letter: 3 }"
    });
    assert.equal(rendered.pageOf("A"), 2);
    assert.equal(rendered.page(1).glyphs().length, 0, "no line stays behind");
});

suite.test("initial-letter", "excludes the following blocks and is cleared by them", (runner) => {
    const next = (css) => lines.body(runner.render({
        xml: "<r><p>Aa</p><s>" + "bbb ".repeat(20).trim() + "</s></r>",
        css: "p, s { display: block; margin: 0; width: 200px } p::first-letter { initial-letter: 3 } " + css
    }).page()).filter((row) => row.y > 25);
    assert.ok(next("")[0].x > 20, "the next block wraps around it");
    Expect.near(next("s { clear: left }")[0].x, 0, "clear");
    assert.ok(next("s { clear: left }")[0].y > 60, "clear moves below");
    assert.ok(next("s { display: flow-root }")[0].y > 60, "an independent formatting context clears");
});

suite.test("initial-letter", "does not overlap floats", (runner) => {
    const page = runner.render({
        xml: "<r><f></f><p>" + "Aaa " + "bbb ".repeat(20).trim() + "</p></r>",
        css: "f { float: left; width: 50px; height: 100px } p { display: block; margin: 0; width: 250px } p::first-letter { initial-letter: 3 }"
    }).page();
    assert.ok(page.find("A").x > 46, "moved past the float");
});

suite.test("initial-letter-align", "aligns to the leading and border box edges", (runner) => {
    const letter = (value) => lines.initial(runner, "initial-letter: 3; initial-letter-align: " + value).find("A");
    Expect.near(letter("leading").size, 60 / 0.714, "half-leading edges", 0.2);
    for (const value of ["hanging border-box", "alphabetic ideographic", "middle"]) {
        Expect.near(letter(value).size, 54.28 / 0.714, value, 0.2);
    }
    const page = lines.initial(runner, "initial-letter: 3; initial-letter-align: border-box; background: red; padding: 4px 0");
    Expect.near(page.box("#ff0000").height, 54.28, "border box from cap top to baseline", 0.5);
});

suite.test("initial-letter-align", "defaults by language", (runner) => {
    const size = (language, css) => lines.initial(runner, "initial-letter: 3; " + css, "", " lang=\"" + language + "\" xml:lang=\"" + language + "\"")
        .find("A").size;
    Expect.near(size("zh", ""), size("zh", "initial-letter-align: ideographic"), "zh");
    Expect.near(size("hi", ""), size("hi", "initial-letter-align: hanging"), "hi");
    Expect.near(size("zh-Latn", ""), size("zh-Latn", "initial-letter-align: alphabetic"), "script over language");
    Expect.near(size("und-Hant", ""), size("und-Hant", "initial-letter-align: ideographic"), "Han script");
});

suite.test("dominant-baseline", "is central in vertical writing unless the text is sideways", (runner) => {
    const apart = (css) => {
        const page = lines.page(runner, "", "", "writing-mode: vertical-rl; height: 300px; " + css);
        return Math.abs(page.find("x").x - page.find("y").x);
    };
    Expect.near(apart("text-orientation: sideways"), 0, "alphabetic baselines line up");
    assert.ok(apart("text-orientation: mixed") > 3, "mixed aligns centers");
    assert.ok(apart("text-orientation: upright") > 3, "upright aligns centers");
    Expect.near(apart("text-orientation: upright; dominant-baseline: middle"), apart("text-orientation: upright; dominant-baseline: central"),
        "middle is central when upright");
});

suite.test("text-box-trim", "trims the block start side in vertical writing", (runner) => {
    const x = (trim) => lines.block(runner, "x", "r { writing-mode: vertical-rl } p { line-height: 40px; margin: 0; text-box-edge: cap alphabetic; "
        + "text-box-trim: " + trim + " }").find("x").x;
    assert.ok(x("trim-start") > x("none") + 3, "moved toward the block start, on the right");
});

suite.test("text-box-trim", "does not pass into a table or past padding at the end", (runner) => {
    const below = (css) => lines.block(runner, "<d>x</d>", "p { line-height: 40px; text-box-trim: trim-end; text-box-edge: cap alphabetic } " + css)
        .find("z").y - 100;
    Expect.near(below(""), 45.52, "trimmed", 0.1);
    Expect.near(below("d { display: table }"), 57.76, "table", 0.1);
    Expect.near(below("d { padding-bottom: 10px }"), 67.76, "padding of a descendant", 0.1);
});

suite.test("line-height", "uses the first available font only when it is not normal", (runner) => {
    const rows = runner.render({ xml: "<r><p>a\u4e2d b\u4e2d</p></r>", css: "p { display: block; width: 30px; line-height: 30px }" }).page().lines();
    Expect.near(rows[1].y - rows[0].y, 30, "fallback glyphs do not grow the line");
    Expect.near(lines.height(runner, "<a></a>", "a { padding-right: 5px; line-height: 50px }"), 50, "the strut of an empty box");
});

suite.test("line-fit-edge", "applies negative half-leading to any metric", (runner) => {
    Expect.near(lines.height(runner, "<a>x</a>", "p { line-height: 0 } a { line-fit-edge: text; line-height: 10px }"), 10, "narrower than the text", 0.1);
});

suite.test(["vertical-align", "baseline-shift"], "aligns the whole aligned subtree with the line box", (runner) => {
    const y = (css) => runner.render({
        xml: "<r><p><s></s><a>x<b>Y</b></a></p></r>",
        css: "p { display: block; margin-top: 100px; line-height: 20px } s { display: inline-block; width: 1px; height: 100px } "
            + "b { font-size: 40px; line-height: 40px } a { vertical-align: top } " + css
    }).page().find("Y").y;
    Expect.near(y(""), 135.52, "the child of a top box is the highest", 0.1);
    Expect.near(y("b { vertical-align: bottom }"), 197.76, "a line-relative child leaves the subtree", 0.1);
});

suite.test("vertical-align", "resets the baseline source", (runner) => {
    const page = runner.render({
        xml: "<r><p>x<a>one two</a></p></r>",
        css: "p { display: block; margin-top: 100px } a { display: inline-flex; width: 40px; baseline-source: last; vertical-align: baseline }"
    }).page();
    Expect.near(page.find("x").y - page.find("one").y, 0, "auto again");
});

suite.test("alignment-baseline", "chooses the baseline of a flex item", (runner) => {
    const apart = (css) => {
        const page = runner.render({
            xml: "<r><p><a>x</a><b>y</b></p></r>",
            css: "p { display: flex; align-items: baseline } a { font-size: 40px } " + css
        }).page();
        return page.find("x").y - page.find("y").y;
    };
    Expect.near(apart(""), 0, "baselines");
    Expect.near(apart("a, b { alignment-baseline: text-top }"), 21.38, "text tops", 0.1);
});

suite.test("initial-letter", "positions by the over point when it sinks more than its size", (runner) => {
    const page = lines.initial(runner, "initial-letter: 2 3");
    Expect.near(page.find("A").size, 34.28 / 0.714, "two lines high", 0.2);
    Expect.near(page.find("A").y, lines.body(page)[0].y + 20, "cap tops align", 0.2);
});

suite.test("initial-letter", "honors align-content in a definite height", (runner) => {
    const y = (value) => lines.initial(runner, "initial-letter: 3; height: 100px; align-content: " + value).find("A").y;
    assert.ok(y("end") > y("start") + 20);
});

suite.test("initial-letter", "drops the white space after a sunken initial only", (runner) => {
    const first = (value, space) => lines.body(runner.render({
        xml: "<r><p><a>A</a>" + space + "bbb bbb bbb bbb bbb bbb bbb</p></r>",
        css: "p { display: block; width: 200px; margin: 0 } a { initial-letter: " + value + " }"
    }).page())[0].x;
    Expect.near(first("3", " "), first("3", ""), "sunken");
    Expect.near(first("3 1", " "), first("3 1", "") + 12, "raised keeps it");
});

suite.test("initial-letter", "leaves the box of an ancestor inline beside the letter", (runner) => {
    const page = runner.render({
        xml: "<r><p><s><a>T</a>his phrase</s></p></r>",
        css: "p { display: block; margin: 40px 0 0 0; width: 300px } s { background: red } a { initial-letter: 2; color: blue }"
    }).page();
    assert.ok(page.box("#ff0000").x0 >= page.find("T").end - 2);
});

suite.test("initial-letter", "wraps an initial that is too long for one line", (runner) => {
    const page = runner.render({
        xml: "<r><p><a>WWWW WWWW</a> z</p></r>",
        css: "p { display: block; margin: 0; width: 160px } a { initial-letter: 2 }"
    }).page();
    const rows = page.glyphs().filter((glyph) => glyph.text === "W").map((glyph) => Math.round(glyph.y));
    assert.ok(Math.max(...rows) > Math.min(...rows) + 20, "two lines of initial");
    assert.ok(page.find("z").y >= Math.max(...rows) - 25, "the text starts beside the last");
});

suite.test("initial-letter-align", "requires border-box before the other keyword", (runner) => {
    const size = (css) => lines.initial(runner, "initial-letter: 3; " + css).find("A").size;
    Expect.near(size("initial-letter-align: leading; initial-letter-align: alphabetic border-box"), size("initial-letter-align: leading"), "invalid");
});

suite.test("initial-letter-wrap", "uses the shape of shape-outside in place of the glyph", (runner) => {
    const x = (css) => lines.body(lines.initial(runner, "initial-letter: 3; " + css))[1].x;
    assert.ok(x("initial-letter-wrap: all; shape-outside: inset(0 50% 0 0)") < x("initial-letter-wrap: none") - 5);
});

suite.test("text-box-edge", "takes the ideographic edges", (runner) => {
    const first = (edge) => lines.page(runner, "", "", "text-box-trim: trim-start; text-box-edge: " + edge).find("x").y;
    assert.ok(first("ideographic") < first("text") - 1, "the em box is below the ascent");
});

suite.test("initial-letter-wrap", "takes a space after the letter, percentages and the grid", (runner) => {
    const starts = (value, text = "Aaa ") => lines.body(runner.render({
        xml: "<r><p>" + text + "bbb ".repeat(30).trim() + "</p></r>",
        css: "p { display: block; width: 200px; margin: 0 } p::first-letter { initial-letter: 3; initial-letter-wrap: " + value + " }"
    }).page()).map((row) => row.x);
    const none = starts("none");
    Expect.near(starts("first", "A ")[0], starts("none", "A ")[0], "a space keeps the box edge");
    Expect.near(starts("first")[1], none[1], "first changes the first line only");
    assert.ok(starts("-50%")[0] < none[0] - 5, "a negative percentage pulls the first line in");
    Expect.near(starts("-50%")[1], none[1], "and no other line");
    const grid = starts("grid")[1];
    assert.ok(grid >= none[1] - 0.01, "grid does not narrow the exclusion");
    Expect.near(grid / 20, Math.round(grid / 20), "grid lands on the character grid", 0.01);
});
