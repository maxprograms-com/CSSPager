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

class Excluded {
    render(runner, flow, through = "wrap") {
        // The exclusion leaves 60px on each side of it over the first three lines, one word of five letters each.
        return runner.render({
            xml: "<r><a/><p>" + "abcde ".repeat(20).trim() + "</p></r>",
            css: "r { position: relative; width: 240px } a { display: block; position: absolute; left: 60px; top: 0; width: 120px; height: 60px;"
                + " wrap-flow: " + flow + " } p { display: block; margin: 0; wrap-through: " + through + " }"
        }).page();
    }

    spans(page) {
        return page.of("glyph").filter((glyph) => glyph.y < 20 && glyph.text.trim() !== "").map((glyph) => [glyph.x, glyph.x + glyph.width]);
    }

    has(spans, from, to) {
        return spans.some(([start, end]) => start < to && end > from);
    }
}

const suite = new SpecSuite("css3-exclusions");
const excluded = new Excluded();

suite.test("wrap-flow", "keeps text on the chosen sides of the exclusion", (runner) => {
    const sides = (value) => {
        const spans = excluded.spans(excluded.render(runner, value));
        return [excluded.has(spans, 0, 60), excluded.has(spans, 61, 179), excluded.has(spans, 180, 240)];
    };
    // Each side is 60px, exactly one word of 60px.
    assert.deepEqual(sides("auto"), [true, true, true], "auto makes no exclusion");
    assert.deepEqual(sides("both"), [true, false, true], "both");
    assert.deepEqual(sides("start"), [true, false, false], "start");
    assert.deepEqual(sides("end"), [false, false, true], "end");
    assert.deepEqual(sides("clear"), [false, false, false], "clear");
});

suite.test("wrap-flow", "maximum takes the wider side", (runner) => {
    const page = runner.render({
        xml: "<r><a/><p>abcde abcde abcde</p></r>",
        css: "r { position: relative; width: 240px } a { display: block; position: absolute; left: 60px; top: 0; width: 60px; height: 60px;"
            + " wrap-flow: maximum } p { display: block; margin: 0 }"
    }).page();
    Expect.near(page.lines()[0].x, 120, "end side of 120px");
});

suite.test("wrap-flow", "start and end follow the direction of the wrapping content", (runner) => {
    const spans = excluded.spans(runner.render({
        xml: "<r><a/><p>" + "abcde ".repeat(6).trim() + "</p></r>",
        css: "r { position: relative; width: 240px } a { display: block; position: absolute; left: 60px; top: 0; width: 120px; height: 60px;"
            + " wrap-flow: start } p { display: block; margin: 0; direction: rtl }"
    }).page());
    assert.ok(excluded.has(spans, 180, 240), "the start side is on the right");
    assert.ok(!excluded.has(spans, 0, 60), "the end side stays empty");
});

suite.test("wrap-flow", "is auto on a float and ignores an invalid value", (runner) => {
    const page = runner.render({
        xml: "<r><a/><p>abcde abcde abcde</p></r>",
        css: "r { width: 240px } a { display: block; float: left; width: 120px; height: 60px; wrap-flow: clear } p { display: block; margin: 0 }"
    }).page();
    Expect.near(page.lines()[0].y, excluded.render(runner, "auto").lines()[0].y, "text stays beside the float");
    Expect.near(page.lines()[0].x, 120, "after the float");
    const spans = excluded.spans(excluded.render(runner, "both; wrap-flow: all"));
    assert.ok(!excluded.has(spans, 61, 179), "the earlier declaration stays");
});

suite.test("wrap-through", "none keeps the exclusions defined inside the element", (runner) => {
    const page = runner.render({
        xml: "<r><p><a/>" + "abcde ".repeat(20).trim() + "</p></r>",
        css: "p { display: block; margin: 0; position: relative; width: 240px; wrap-through: none } a { display: block; position: absolute;"
            + " left: 60px; top: 0; width: 120px; height: 60px; wrap-flow: both }"
    }).page();
    assert.ok(!excluded.has(excluded.spans(page), 61, 179));
});

suite.test("wrap-flow", "clear pushes the text below the exclusion", (runner) => {
    Expect.near(excluded.render(runner, "clear").lines()[0].y - excluded.render(runner, "auto").lines()[0].y, 60, "first line");
});

suite.test("wrap-flow", "minimum takes the narrower side", (runner) => {
    const page = runner.render({
        xml: "<r><a/><p>abcde abcde abcde</p></r>",
        css: "r { position: relative; width: 240px } a { position: absolute; left: 60px; top: 0; width: 60px; height: 60px; wrap-flow: minimum }"
            + " p { display: block; margin: 0 }"
    }).page();
    Expect.near(page.lines()[0].x, 0, "start side of 60px");
    assert.ok(page.lines()[0].end <= 60.5, "nothing on the wider side");
});

suite.test("wrap-flow", "wraps around the shape-outside of the exclusion", (runner) => {
    const spans = excluded.spans(excluded.render(runner, "end; shape-outside: inset(0 60px 0 0)"));
    // The shape ends 60px into the box, so the end side starts at 120px.
    assert.ok(excluded.has(spans, 120, 180), "text reaches into the unshaped part of the box");
    assert.ok(!excluded.has(spans, 0, 119), "nothing before the shape");
});

suite.test("wrap-flow", "affects every descendant of the containing block and nothing outside it", (runner) => {
    const words = "abcde ".repeat(8).trim();
    const exclusion = "a { display: block; position: absolute; left: 60px; top: 0; width: 120px; height: 60px; wrap-flow: both }";
    const nested = excluded.spans(runner.render({
        xml: "<r><a/><d><p>" + words + "</p></d></r>",
        css: "r { position: relative; width: 240px } d, p { display: block; margin: 0 } " + exclusion
    }).page());
    assert.ok(!excluded.has(nested, 61, 179), "a descendant of a descendant");
    const outside = excluded.spans(runner.render({
        xml: "<r><q><a/></q><p>" + words + "</p></r>",
        css: "r { width: 240px } q, p { display: block; margin: 0 } q { position: relative } " + exclusion
    }).page());
    assert.ok(excluded.has(outside, 61, 179), "a sibling of the containing block");
    const fixed = excluded.spans(runner.render({
        xml: "<r><q><a/></q><p>" + words + "</p></r>",
        css: "r { width: 240px } q, p { display: block; margin: 0 } q { position: relative } " + exclusion
            + " a { position: fixed }"
    }).page());
    assert.ok(!excluded.has(fixed, 61, 179), "a fixed exclusion belongs to the root");
});

suite.test(["wrap-flow", "z-index"], "orders the exclusions in painting order", (runner) => {
    const at = (extra) => runner.render({
        xml: "<r><a>abcde</a><b/></r>",
        css: "r { position: relative; width: 240px } a, b { display: block; position: absolute; left: 0; top: 0;"
            + " height: 60px } a { width: 240px; wrap-flow: both } b { width: 60px; wrap-flow: end } " + extra
    }).page();
    Expect.near(at("").lines()[0].x, 60, "the later one is on top of the earlier one");
    Expect.near(at("a { z-index: 1 }").lines()[0].x, 0, "z-index puts the earlier one on top");
});

suite.test("wrap-flow", "establishes a block formatting context", (runner) => {
    const page = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "r { width: 240px } a { display: block; wrap-flow: both; background: red } b { display: block;"
            + " margin-top: 30px; height: 10px }"
    }).page();
    Expect.box(page.box("#ff0000"), { y: 0, height: 40 }, "the child margin stays inside");
});

suite.test("wrap-flow", "takes the start edge of the writing mode of the wrapping content", (runner) => {
    const glyphs = runner.render({
        xml: "<r><a/><p>abcde abcde abcde abcde</p></r>",
        css: "r { position: relative; width: 240px } a { display: block; position: absolute; left: 180px; top: 60px;"
            + " width: 60px; height: 120px; wrap-flow: start } p { display: block; margin: 0;"
            + " writing-mode: vertical-rl; width: 240px; height: 240px }"
    }).page().of("glyph").filter((glyph) => glyph.x > 180 && glyph.text.trim() !== "");
    assert.ok(glyphs.length > 0, "text beside the exclusion");
    assert.ok(glyphs.every((glyph) => glyph.y <= 60.5), "only above it");
});

suite.test("wrap-through", "none lets content ignore exclusions", (runner) => {
    const spans = excluded.spans(excluded.render(runner, "both", "none"));
    assert.ok(excluded.has(spans, 61, 179), "text crosses the exclusion");
    assert.ok(!excluded.has(excluded.spans(excluded.render(runner, "both", "wrap")), 61, 179), "wrap");
});
