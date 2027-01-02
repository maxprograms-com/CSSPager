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
import { CaseRunner, SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("css-overflow-4-text");

suite.test("text-overflow", "marks text clipped at the end of a line", (runner) => {
    const shown = (value, overflow = "hidden") => {
        const page = runner.render({
            xml: "<r><p>abcdefghij</p></r>",
            css: "p { display: block; width: 60px; white-space: nowrap; overflow: " + overflow + "; text-overflow: " + value + " }"
        }).page();
        // Only glyphs inside the box are seen.
        return page.of("glyph").filter((glyph) => glyph.mode !== 3 && glyph.x + glyph.width <= 60.5).map((glyph) => glyph.text).join("");
    };
    assert.equal(shown("clip"), "abcde", "clip");
    assert.equal(shown("ellipsis"), "abcd\u2026", "ellipsis");
    assert.equal(shown("\"--\""), "abc--", "string");
    assert.equal(shown("shade"), "abcde", "invalid value");
    assert.equal(shown("ellipsis", "visible"), "abcde", "visible overflow is not clipped");
});

suite.test("text-overflow", "takes one value per line edge, the end edge when there is only one", (runner) => {
    const shown = (css) => runner.render({
        xml: "<r><p>abcdefghij</p></r>", css: "p { display: block; width: 60px; white-space: nowrap; overflow: hidden; " + css + " }"
    }).page().of("glyph").filter((glyph) => glyph.mode !== 3 && glyph.x >= -0.5 && glyph.x + glyph.width <= 60.5)
        .sort((first, second) => first.x - second.x).map((glyph) => glyph.text).join("");
    // With rtl the end edge is the left one and the text overflows there.
    assert.equal(shown("direction: rtl; text-overflow: ellipsis")[0], "\u2026", "end edge");
    assert.equal(shown("text-overflow: clip ellipsis"), "abcd\u2026", "second value is line-right");
    assert.equal(shown("text-overflow: ellipsis clip"), "abcde", "first value is line-left");
    assert.equal(shown("text-overflow: \"<\" \">\""), "abcd>", "nothing overflows at line-left");
});

suite.test("text-overflow", "fade keeps the characters and fades them out towards the edge", (runner) => {
    const page = (value) => runner.render({
        xml: "<r><p>MMMMMMMMMM</p></r>",
        css: "p { display: block; width: 120px; white-space: nowrap; overflow: hidden; text-overflow: " + value + " }"
    }).page();
    // Fully transparent at the edge and opaque before the fade starts.
    const darkest = (rendered, from) => Math.min(...Array.from({ length: 60 }, (unused, i) => rendered.colorAt(from + i / 5, 10)[0]));
    for (const value of ["fade", "fade(48px)", "fade(40%)"]) {
        const faded = page(value);
        assert.ok(darkest(faded, 0) < 0.2, value + " is opaque at the start");
        assert.ok(darkest(faded, 108) > darkest(faded, 0) + 0.3, value + " is faint at the edge");
    }
});

const visible = (page, width) => page.of("glyph").filter((glyph) => glyph.mode !== 3 && glyph.x + glyph.width <= width + 0.5)
    .sort((first, second) => first.y - second.y || first.x - second.x).map((glyph) => glyph.text).join("");
const narrow = (runner, content, css = "", extra = "") => runner.render({
    xml: "<r><p>" + content + "</p></r>",
    css: "p { display: block; width: 60px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; " + css + " } " + extra
}).page();

suite.test("text-overflow", "applies under every overflow value that clips, to each overflowing line", (runner) => {
    for (const value of ["hidden", "clip", "scroll", "auto"]) {
        assert.equal(visible(narrow(runner, "abcdefghij", "overflow: " + value), 60), "abcd\u2026", value);
    }
    assert.equal(visible(narrow(runner, "abcdefghij\nklm\nnopqrstu", "white-space: pre"), 60), "abcd\u2026klmnopq\u2026", "per line");
    assert.equal(visible(narrow(runner, "abcdefghij", "white-space: normal"), 60), "abcd\u2026", "a word too long to fit");
});

suite.test("text-overflow", "is not inherited but covers the anonymous blocks of the block", (runner) => {
    // The specification's nested paragraph example.
    const page = narrow(runner, "NESTEDNESTED<q>PARAGRAPH</q>ELLIPSES", "", "q { display: block }");
    assert.equal(visible(page, 60), "NEST\u2026PARAGELLI\u2026", "the nested block is clipped only");
});

suite.test("text-overflow", "clips the first character and then the ellipsis when there is no room", (runner) => {
    const tiny = narrow(runner, "abcdef", "width: 6px");
    assert.ok(tiny.of("glyph").some((glyph) => glyph.text === "a" && glyph.mode !== 3), "the first character stays");
    const short = narrow(runner, "abcdef", "width: 18px");
    assert.equal(visible(short, 18), "a", "one whole character");
});

suite.test("text-overflow", "styles the ellipsis like the block and hides atomic inlines at the end", (runner) => {
    const colored = narrow(runner, "<b>abcdefghij</b>", "color: blue", "b { color: red }");
    const mark = colored.of("glyph").find((glyph) => glyph.text === "\u2026");
    assert.deepEqual(mark.color.rgb, [0, 0, 1], "the block's color");
    const atomic = narrow(runner, "abcd<b/>ef", "", "b { display: inline-block; width: 24px; height: 10px; background: red }");
    assert.equal(atomic.fills("#ff0000").length, 0, "the atomic inline is hidden");
    assert.equal(visible(atomic, 60), "abcd\u2026");
});

suite.test("text-overflow", "ellipses after relative positioning and does not change layout", (runner) => {
    const page = narrow(runner, "abc<b>de</b>", "", "b { position: relative; left: 24px }");
    assert.equal(visible(page, 60), "abc\u2026", "moved content is elided");
    const below = runner.render({
        xml: "<r><p>abcdefghij</p><p>x</p></r>",
        css: "p { display: block; width: 60px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }"
    }).page();
    Expect.near(below.find("x").y - below.find("a").y, 20, "one line each");
});

suite.test("text-overflow", "hides the characters that are visually at the end edge of a bidi line", (runner) => {
    // The specification's bidi examples, nine columns wide.
    const shown = (direction) => {
        const page = runner.render({
            xml: "<r><p>\u05E9\u05DC\u05D5\u05DD 123456</p></r>",
            css: (folder) => "@font-face { font-family: Hebrew; src: url(\"" + CaseRunner.fontUrl(folder, "NotoSansHebrew-Regular.ttf")
                + "\") } p { display: block; font-family: Mono, Hebrew; white-space: pre; overflow: hidden; width: 9ch;"
                + " text-overflow: ellipsis; direction: " + direction + " }"
        }).page();
        return page.of("glyph").filter((glyph) => glyph.mode !== 3 && glyph.x >= -0.5 && glyph.x + glyph.width <= 108.5)
            .sort((first, second) => first.x - second.x).map((glyph) => glyph.text).join("");
    };
    const left = shown("ltr");
    assert.ok(left.startsWith("123456 ") && left.endsWith("\u2026"), "left to right: " + left);
    const right = shown("rtl");
    assert.ok(right.startsWith("\u2026") && right.endsWith("\u05DD\u05D5\u05DC\u05E9"), "right to left: " + right);
});

suite.test("text-overflow", "leaves text that fits alone", (runner) => {
    const page = runner.render({
        xml: "<r><p>abc</p></r>", css: "p { display: block; width: 60px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis }"
    }).page();
    assert.equal(page.text(), "abc");
});

suite.test("text-overflow", "may render a character partially when clipping", (runner) => {
    const page = narrow(runner, "abcdefghij", "width: 66px; text-overflow: clip");
    assert.ok(page.of("glyph").some((glyph) => glyph.text === "f" && glyph.mode !== 3), "the cut character is painted");
});

suite.test("text-overflow", "places the ellipsis next to the remaining content with the block's font and baseline", (runner) => {
    const exact = narrow(runner, "abcdefghij", "width: 66px");
    const mark = exact.of("glyph").find((glyph) => glyph.text === "\u2026");
    Expect.near(mark.x, 48, "adjacent to the last whole character, not to the box edge");
    const smaller = narrow(runner, "<b>abcdefghij</b>", "", "b { font-size: 16px }");
    const ellipsis = smaller.of("glyph").find((glyph) => glyph.text === "\u2026");
    Expect.near(ellipsis.size, 20, "the block's font size");
    Expect.near(ellipsis.y, smaller.of("glyph").find((glyph) => glyph.text === "a").y, "same baseline");
});

suite.test("text-overflow", "hides whole grapheme clusters", (runner) => {
    const page = narrow(runner, "abce\u0301fgh", "width: 48px");
    assert.equal(visible(page, 48), "abc\u2026", "no mark is left behind");
});

suite.test("text-overflow", "clips an atomic inline that is first on its line", (runner) => {
    const page = narrow(runner, "<b/>cdef", "", "b { display: inline-block; width: 90px; height: 10px; background: red }");
    assert.ok(page.fills("#ff0000").length > 0, "it is painted, not replaced by the ellipsis");
});

suite.test("text-overflow", "applies to block containers only", (runner) => {
    const page = narrow(runner, "<b>abcdefghij</b>", "text-overflow: clip", "b { text-overflow: ellipsis }");
    assert.equal(visible(page, 60), "abcde");
});
