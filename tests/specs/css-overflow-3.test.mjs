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
const BLUE = "#0000ff";
const WHITE = "#ffffff";

class Overflow {
    render(runner, css) {
        return runner.render({
            xml: "<r><c><a/></c></r>",
            css: "c { display: block; width: 100px; height: 100px; margin: 100px 0 0 100px; background: " + BLUE + " } a { display: block; width: 200px;"
                + " height: 200px; background: " + RED + " } " + css
        }).page();
    }

    visible(page) {
        // The square is twice the container, so these points lie past the padding box in one axis only.
        const shows = (x, y) => page.colorAt(x, y).join() === "1,0,0";
        return { x: shows(250, 150), y: shows(150, 250) };
    }
}

const suite = new SpecSuite("css-overflow-3");
const fixture = new Overflow();

function check(runner, css, x, y, message) {
    const found = fixture.visible(fixture.render(runner, css));
    Expect.near(found.x ? 1 : 0, x, message + " horizontal overflow shown");
    Expect.near(found.y ? 1 : 0, y, message + " vertical overflow shown");
}

for (const value of ["hidden", "clip", "scroll", "auto"]) {
    suite.test(["overflow", "overflow-x", "overflow-y"], value + " clips to the padding box in print", (runner) => {
        check(runner, "c { overflow: " + value + " }", 0, 0, value);
    });
}

suite.test("overflow", "visible by default, and one or two values for x and y", (runner) => {
    check(runner, "", 1, 1, "initial");
    check(runner, "c { overflow: visible }", 1, 1, "visible");
    check(runner, "c { overflow: clip visible }", 0, 1, "clip visible");
    check(runner, "c { overflow: visible clip }", 1, 0, "visible clip");
    check(runner, "c { overflow: hidden; overflow: none }", 0, 0, "invalid value");
    check(runner, "c { overflow: hidden; overflow: clip clip clip }", 0, 0, "three values");
    check(runner, "c { overflow: overlay }", 0, 0, "overlay is an alias of auto");
});

suite.test(["overflow-x", "overflow-y"], "visible computes to auto when the other axis is not visible or clip", (runner) => {
    check(runner, "c { overflow-x: hidden }", 0, 0, "hidden makes the other auto");
    check(runner, "c { overflow-y: scroll }", 0, 0, "scroll makes the other auto");
    check(runner, "c { overflow-x: clip }", 0, 1, "clip leaves the other visible");
    check(runner, "c { overflow-y: clip }", 1, 0, "clip leaves the other visible");
    check(runner, "c { overflow-x: clip; overflow-x: cut }", 0, 1, "invalid value");
});

suite.test(["overflow-block", "overflow-inline"], "follow the writing mode", (runner) => {
    check(runner, "c { overflow-block: clip }", 1, 0, "block is vertical");
    check(runner, "c { overflow-inline: clip }", 0, 1, "inline is horizontal");
    check(runner, "c { writing-mode: vertical-lr; overflow-block: clip }", 0, 1, "block is horizontal");
    check(runner, "c { writing-mode: vertical-lr; overflow-inline: clip }", 1, 0, "inline is vertical");
    check(runner, "c { overflow-block: clip; overflow-block: cut }", 1, 0, "invalid value");
});

suite.test("overflow", "clips at the padding edge and keeps the padding visible", (runner) => {
    const page = fixture.render(runner, "c { overflow: hidden; padding: 10px }");
    Expect.box(page.box(RED), { x: 110, y: 110 }, "content");
    Expect.color(page.colorAt(215, 150), RED, "inside the right padding");
    Expect.color(page.colorAt(225, 150), WHITE, "past the padding box");
});

suite.test("overflow", "a clipping box with rounded corners clips to the curve", (runner) => {
    const page = fixture.render(runner, "c { overflow: hidden; border-radius: 50px }");
    Expect.color(page.colorAt(103, 103), WHITE, "corner");
    Expect.color(page.colorAt(150, 150), RED, "centre");
});

suite.test(["overflow", "text-overflow"], "hidden keeps content but clips glyphs that overflow", (runner) => {
    const page = runner.render({
        xml: "<r><c>abcdefgh</c></r>", css: "c { display: block; width: 48px; overflow: hidden }"
    }).page();
    const glyphs = page.lines()[0].glyphs.filter((glyph) => !glyph.visible.isEmpty());
    Expect.near(glyphs.length, 4, "glyphs inside the box");
});

suite.test("overflow", "applies to block, flex and grid containers but not to inline boxes", (runner) => {
    const inline = runner.render({ xml: "<r><c>abcdefgh</c></r>", css: "c { display: inline; width: 48px; overflow: hidden }" }).page();
    Expect.near(inline.lines()[0].glyphs.filter((glyph) => !glyph.visible.isEmpty()).length, 8, "inline");
    check(runner, "c { display: flex; overflow: hidden } a { flex: none }", 0, 0, "flex container");
    check(runner, "c { display: grid; grid-template: 200px / 200px; overflow: hidden }", 0, 0, "grid container");
});

suite.test("overflow", "the scrollable values make a formatting context and clip does not", (runner) => {
    const top = (css) => fixture.render(runner, "c { margin: 0; " + css + " } a { margin-top: 20px }").box(BLUE).y;
    for (const value of ["hidden", "scroll", "auto", "clip hidden"]) {
        Expect.near(top("overflow: " + value), 0, value);
    }
    Expect.near(top("overflow: clip"), 20, "clip");
});

suite.test("overflow", "rounds the clip for clip on both axes but not beside visible", (runner) => {
    const corner = (css) => fixture.render(runner, "c { border-radius: 50px; " + css + " }").colorAt(103, 103);
    Expect.color(corner("overflow: clip"), WHITE, "clip on both");
    Expect.color(corner("overflow: scroll"), WHITE, "scroll");
    Expect.color(corner("overflow-x: clip"), RED, "clip beside visible");
});

suite.test("overflow-clip-margin", "moves the clip edge of overflow: clip out from a box edge", (runner) => {
    const at = (css, x) => fixture.render(runner, "c { overflow: clip; " + css + " }").colorAt(x, 150);
    Expect.color(at("overflow-clip-margin: 20px", 217), RED, "inside the margin");
    Expect.color(at("overflow-clip-margin: 20px", 223), WHITE, "past it");
    Expect.color(at("overflow-clip-margin: 20px; overflow-clip-margin: -5px", 217), RED, "negative is invalid");
    Expect.color(at("padding: 10px; overflow-clip-margin: content-box", 215), BLUE, "content box");
    Expect.color(at("padding: 10px; overflow-clip-margin: padding-box", 215), RED, "padding box");
    const border = "border: 10px solid transparent; ";
    Expect.color(at(border + "overflow-clip-margin: 0px", 215), BLUE, "the initial edge is the padding box");
    Expect.color(at(border + "overflow-clip-margin: border-box", 215), RED, "border box");
    Expect.color(at(border + "overflow-clip-margin: border-box 5px", 223), RED, "box and length");
    Expect.color(at(border + "overflow-clip-margin: 5px border-box", 223), RED, "either order");
    Expect.color(at("overflow-x: clip; overflow-y: visible; overflow-clip-margin: 20px", 217), RED, "one axis");
});

suite.test("overflow-clip-margin", "has no effect on hidden or scroll", (runner) => {
    for (const value of ["hidden", "scroll"]) {
        const page = fixture.render(runner, "c { overflow: " + value + "; overflow-clip-margin: 20px }");
        Expect.color(page.colorAt(205, 150), WHITE, value);
    }
});

suite.test("overflow-clip-margin", "shapes its corners like an outer shadow spread from the border edge", (runner) => {
    const page = fixture.render(runner, "c { overflow: clip; overflow-clip-margin: 20px; border-radius: 50px }");
    Expect.color(page.colorAt(208, 208), WHITE, "outside the rounded corner");
    Expect.color(page.colorAt(190, 190), RED, "inside it");
    Expect.color(page.colorAt(217, 150), RED, "the straight part of the edge");
});

suite.test("overflow", "hidden on a replaced element is used as clip, so its clip margin applies", (runner) => {
    const box = (css) => runner.render({
        xml: "<r><a/></r>", files: { "red.png": new PngWriter().solid(200, 200, [255, 0, 0]) },
        css: "a { display: block; content: url(red.png); width: 100px; height: 100px; object-fit: none; object-position: 0 0; " + css + " }"
    }).page().colorAt(110, 50);
    Expect.color(box("overflow: visible"), RED, "visible");
    Expect.color(box("overflow: hidden"), WHITE, "hidden");
    Expect.color(box("overflow: hidden; overflow-clip-margin: 20px"), RED, "clip margin");
});

suite.test("overflow", "still clips the visible descendants of a hidden scroll container", (runner) => {
    const page = fixture.render(runner, "c { overflow: scroll; visibility: hidden } a { visibility: visible }");
    Expect.color(page.colorAt(150, 150), RED, "inside");
    Expect.color(page.colorAt(250, 150), WHITE, "outside");
});

suite.test("overflow", "on the root element applies to the page and not to the root box", (runner) => {
    for (const value of ["hidden", "clip", "scroll", "auto"]) {
        const page = runner.render({
            xml: "<r><a/></r>",
            css: "r { width: 100px; height: 100px; overflow: " + value + " } a { display: block; width: 200px; height: 50px; background: " + RED + " }"
        }).page();
        Expect.color(page.colorAt(150, 25), RED, value);
    }
});

class Ellipsis {
    render(runner, content, css) {
        return runner.render({
            xml: "<r><c>" + content + "</c></r>",
            css: "c { display: block; width: 96px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis } " + (css ?? "")
        }).page();
    }

    shown(page, line = 0) {
        return page.lines()[line].glyphs.filter((glyph) => !glyph.visible.isEmpty()).map((glyph) => glyph.text).join("");
    }
}

const ellipsis = new Ellipsis();

suite.test("text-overflow", "ellipsis replaces what overflows the end of each line", (runner) => {
    assert.equal(ellipsis.shown(ellipsis.render(runner, "abcdefghijkl")), "abcdefg\u2026", "ellipsis");
    assert.equal(ellipsis.shown(ellipsis.render(runner, "abcdefgh")), "abcdefgh", "text that fits");
    assert.equal(ellipsis.shown(ellipsis.render(runner, "abcdefghijkl", "c { direction: rtl }")), "\u2026fghijkl", "the end is on the left");
    const lines = ellipsis.render(runner, "abcdefghijkl&#10;ab&#10;mnopqrstuvwx", "c { white-space: pre }");
    assert.equal(ellipsis.shown(lines, 0), "abcdefg\u2026", "first line");
    assert.equal(ellipsis.shown(lines, 1), "ab", "short line");
    assert.equal(ellipsis.shown(lines, 2), "mnopqrs\u2026", "third line");
    assert.equal(ellipsis.shown(ellipsis.render(runner, "abcdefghijkl", "c { text-overflow: fade }")), "abcdefg\u2026", "invalid value");
});

suite.test("text-overflow", "needs a block that clips, and is not inherited", (runner) => {
    const visible = ellipsis.render(runner, "abcdefghijkl", "c { overflow: visible }");
    assert.equal(ellipsis.shown(visible), "abcdefghijkl", "overflow visible");
    const child = ellipsis.render(runner, "<d>abcdefghijkl</d>", "d { display: block }");
    assert.equal(child.text().includes("\u2026"), false, "a child block");
});

suite.test("text-overflow", "shows the first character clipped instead of an ellipsis", (runner) => {
    const narrow = ellipsis.render(runner, "abc", "c { width: 6px }");
    assert.equal(ellipsis.shown(narrow).charAt(0), "a", "narrower than a character");
    const part = ellipsis.render(runner, "abc", "c { width: 18px }");
    assert.equal(ellipsis.shown(part).charAt(0), "a", "no room for character and ellipsis");
});

suite.test("text-overflow", "styles the ellipsis as the block and hides atomic inlines", (runner) => {
    const styled = ellipsis.render(runner, "ab<i>cdefghijkl</i>", "i { color: " + RED + " }");
    assert.ok(styled.glyphs("#000000").some((glyph) => glyph.text === "\u2026"), "color of the block");
    const atomic = ellipsis.render(runner, "abcd<b/>", "b { display: inline-block; width: 60px; height: 10px; background: " + RED + " }");
    assert.equal(ellipsis.shown(atomic), "abcd\u2026", "ellipsis after the text");
    assert.equal(atomic.has(RED), false, "the box is hidden");
});
