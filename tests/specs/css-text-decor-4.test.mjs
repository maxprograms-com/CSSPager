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
import { Color } from "../support/Rendered.mjs";
import { CaseRunner, SpecSuite } from "../support/SpecSuite.mjs";

class Decorated {
    page(runner, css, content = "abcd", extra = "") {
        // Black text keeps the red decorations apart from the glyphs.
        return runner.render({
            xml: "<r><p><a>" + content + "</a></p></r>",
            css: "p { display: block; margin: 100px 0 0 100px; line-height: 40px } a { color: black; " + css + " } " + extra
        }).page();
    }

    lines(page) {
        // A producer may draw a decoration as a filled rectangle or as a stroked line.
        const fills = page.fills("#ff0000").map((record) => ({ x0: record.box.x0, x1: record.box.x1, y0: record.box.y0, y1: record.box.y1 }));
        const strokes = page.strokes("#ff0000").map((record) => ({
            x0: record.box.x0, x1: record.box.x1, y0: record.box.y0 - record.lineWidth / 2, y1: record.box.y1 + record.lineWidth / 2
        }));
        return [...fills, ...strokes].sort((first, second) => first.y0 - second.y0 || first.x0 - second.x0);
    }

    one(page) {
        const lines = this.lines(page);
        assert.ok(lines.length > 0, "a red decoration is painted");
        return {
            x0: Math.min(...lines.map((line) => line.x0)), x1: Math.max(...lines.map((line) => line.x1)),
            y0: Math.min(...lines.map((line) => line.y0)), y1: Math.max(...lines.map((line) => line.y1)), segments: lines.length
        };
    }

    baseline(page) {
        return page.find("a").y;
    }
}

const suite = new SpecSuite("css-text-decor-4");
const decorated = new Decorated();
const UNDER = "text-decoration-line: underline; text-decoration-color: red; ";

suite.test("text-decoration-line", "draws under, over and through the text", (runner) => {
    const at = (value) => {
        const page = decorated.page(runner, "text-decoration-color: red; text-decoration-line: " + value);
        return { line: decorated.one(page), base: decorated.baseline(page) };
    };
    const under = at("underline");
    assert.ok(under.line.y0 >= under.base - 0.5, "underline is below the baseline");
    const over = at("overline");
    assert.ok(over.line.y1 < over.base - 12, "overline is above the text");
    const through = at("line-through");
    assert.ok(through.line.y0 > through.base - 12 && through.line.y1 < through.base, "line-through crosses the text");
    Expect.near(under.line.x1 - under.line.x0, 48, "as wide as the text");
    const both = decorated.page(runner, "text-decoration-color: red; text-decoration-line: underline overline");
    assert.equal(decorated.lines(both).length, 2, "two lines");
    assert.equal(decorated.lines(decorated.page(runner, "text-decoration-color: red; text-decoration-line: none")).length, 0, "none");
});

suite.test("text-decoration-color", "colors the line and defaults to the text color", (runner) => {
    assert.ok(decorated.lines(decorated.page(runner, UNDER)).length > 0, "color");
    const page = decorated.page(runner, "color: red; text-decoration-line: underline");
    assert.ok(decorated.lines(page).length > 0, "initial currentcolor");
});

suite.test("text-decoration-style", "draws solid, double, dotted, dashed and wavy lines", (runner) => {
    const at = (value) => {
        const page = decorated.page(runner, UNDER + "text-decoration-thickness: 2px; text-underline-offset: 4px; text-decoration-style: " + value);
        const box = decorated.one(page);
        const row = Array.from({ length: 96 }, (unused, i) => page.colorAt(box.x0 + i / 2, (box.y0 + box.y1) / 2)[1] < 0.5);
        return { box, row, page };
    };
    assert.ok(at("solid").row.every(Boolean), "solid");
    assert.ok(at("double").box.y1 - at("double").box.y0 > 4, "double is two lines");
    for (const value of ["dotted", "dashed"]) {
        const page = at(value).page;
        const dashed = page.strokes("#ff0000").some((record) => record.dash.array.length > 0);
        assert.ok(dashed || page.fills("#ff0000").length > 3, value + " has gaps");
    }
    const wavy = at("wavy");
    assert.ok(wavy.box.y1 - wavy.box.y0 > 3, "wavy leaves the straight line");
});

suite.test("text-decoration-thickness", "sets the thickness", (runner) => {
    const height = (value) => {
        const line = decorated.one(decorated.page(runner, UNDER + "text-decoration-thickness: " + value));
        return line.y1 - line.y0;
    };
    Expect.near(height("5px"), 5, "length");
    Expect.near(height("20%"), 4, "percentage of the font size");
    // NotoSansMono's post table gives an underline thickness of 50 units in 1000.
    Expect.near(height("from-font"), 1, "from-font", 0.3);
    assert.ok(height("auto") > 0, "auto");
});

suite.test("text-decoration", "sets line, thickness, style and color", (runner) => {
    const line = decorated.one(decorated.page(runner, "text-decoration: underline red 5px"));
    Expect.near(line.y1 - line.y0, 5, "thickness");
    assert.equal(decorated.lines(decorated.page(runner, UNDER + "text-decoration: none")).length, 0, "none resets");
    assert.equal(decorated.lines(decorated.page(runner, "text-decoration: red double underline")).length, 2, "double");
});

suite.test("text-underline-offset", "moves the underline away from its position", (runner) => {
    const top = (value) => decorated.one(decorated.page(runner, UNDER + "text-underline-offset: " + value)).y0;
    Expect.near(top("10px") - top("4px"), 6, "lengths");
    Expect.near(top("50%") - top("0"), 10, "percentage of the font size");
});

suite.test("text-underline-position", "chooses where the underline goes", (runner) => {
    const at = (value) => decorated.one(decorated.page(runner, UNDER + "text-underline-position: " + value));
    assert.ok(at("under").y0 > at("auto").y0 + 1, "under is below the descenders");
    assert.ok(at("from-font").y0 > decorated.baseline(decorated.page(runner, "")), "from-font");
});

suite.test("text-decoration-skip-ink", "interrupts the line around glyph ink", (runner) => {
    const segments = (value) => decorated.lines(decorated.page(runner, UNDER + "text-decoration-skip-ink: " + value, "gyp")).length;
    assert.ok(segments("auto") > 1, "auto skips descenders");
    assert.ok(segments("all") > 1, "all");
    assert.equal(segments("none"), 1, "none");
});

suite.test("text-decoration-skip-spaces", "chooses which spaces are not decorated", (runner) => {
    const extent = (value) => decorated.one(decorated.page(runner, UNDER + "white-space: pre; text-decoration-skip-spaces: " + value, "  ab  "));
    Expect.near(extent("none").x1 - extent("none").x0, 72, "none");
    Expect.near(extent("start").x0, 124, "start");
    Expect.near(extent("end").x1, 148, "end");
    Expect.near(extent("start end").x1 - extent("start end").x0, 24, "both");
    assert.ok(extent("all").x1 - extent("all").x0 <= 24.2, "all");
});

suite.test("text-decoration-skip-self", "objects skips an atomic inline and none draws across it", (runner) => {
    const count = (value) => decorated.lines(decorated.page(runner, UNDER, "a<b>b</b>c",
        "b { display: inline-block; " + value + " }")).length;
    assert.ok(count("") > 1, "objects is initial");
    assert.ok(count("text-decoration-skip-self: objects") > 1, "objects");
    assert.equal(count("text-decoration-skip-self: none"), 1, "none");
});

suite.test("text-decoration-skip-box", "can skip the margins, borders and padding of descendants", (runner) => {
    const extent = (value) => decorated.one(decorated.page(runner, UNDER + "text-decoration-skip-box: " + value, "a<b>b</b>c",
        "b { padding: 0 10px }"));
    Expect.near(extent("none").x1 - extent("none").x0, 56, "none decorates the padding");
    assert.ok(extent("all").segments > 1, "all skips it");
});

suite.test("text-decoration-skip-inset", "can shorten the ends of adjacent lines", (runner) => {
    const width = (value) => {
        const line = decorated.one(decorated.page(runner, UNDER + "text-decoration-skip-inset: " + value));
        return line.x1 - line.x0;
    };
    Expect.near(width("none"), 48, "none");
    assert.ok(width("auto") < 48, "auto leaves a gap between neighbours");
});

suite.test("text-decoration-skip", "is the shorthand of the skip properties", (runner) => {
    const count = (value) => decorated.lines(decorated.page(runner, UNDER + "text-decoration-skip: " + value, "gyp")).length;
    assert.ok(count("auto") > 1, "auto skips ink");
    assert.equal(count("none"), 1, "none");
});

suite.test("text-emphasis-style", "chooses the mark", (runner) => {
    const marks = (value) => decorated.page(runner, "text-emphasis-style: " + value, "ab").of("glyph").filter((glyph) => !"ab".includes(glyph.text))
        .map((glyph) => glyph.text);
    assert.deepEqual(marks("none"), [], "none");
    assert.deepEqual(marks("dot"), ["\u2022", "\u2022"], "dot");
    assert.deepEqual(marks("open circle"), ["\u25CB", "\u25CB"], "open circle");
    assert.deepEqual(marks("filled double-circle"), ["\u25C9", "\u25C9"], "double circle");
    assert.deepEqual(marks("triangle"), ["\u25B2", "\u25B2"], "triangle");
    assert.deepEqual(marks("open sesame"), ["\uFE46", "\uFE46"], "sesame");
    assert.deepEqual(marks("\"*\""), ["*", "*"], "string");
});

suite.test("text-emphasis-color", "colors the marks", (runner) => {
    const color = (css) => decorated.page(runner, "text-emphasis-style: \"*\"; " + css, "ab").of("glyph").find((glyph) => glyph.text === "*").color.rgb;
    Expect.color(color("text-emphasis-color: red"), "#ff0000", "color");
    Expect.color(color("color: blue"), "#0000ff", "initial currentcolor");
});

suite.test("text-emphasis", "sets style and color", (runner) => {
    const mark = decorated.page(runner, "text-emphasis: red \"*\"", "ab").of("glyph").find((glyph) => glyph.text === "*");
    Expect.color(mark.color.rgb, "#ff0000", "color");
});

suite.test("text-emphasis-position", "puts the marks over or under", (runner) => {
    const offset = (value) => {
        const page = decorated.page(runner, "text-emphasis-style: \"*\"; text-emphasis-position: " + value, "ab");
        return page.of("glyph").find((glyph) => glyph.text === "*").y - decorated.baseline(page);
    };
    assert.ok(offset("over right") < -10, "over");
    assert.ok(offset("under right") > 0, "under");
    assert.ok(offset("over") < -10, "the side may be left out");
    assert.ok(offset("under left") > 0, "the side has no effect in horizontal text");
});

suite.test("text-emphasis-skip", "leaves some characters unmarked", (runner) => {
    const count = (value) => decorated.page(runner, "text-emphasis-style: \"*\"; white-space: pre; text-emphasis-skip: " + value, "a .+1")
        .of("glyph").filter((glyph) => glyph.text === "*").length;
    assert.equal(count("spaces punctuation"), 3, "initial");
    assert.equal(count("spaces"), 4, "punctuation marked");
    assert.equal(count("spaces punctuation symbols"), 2, "symbols");
    assert.equal(count("spaces punctuation symbols narrow"), 0, "narrow characters");
});

suite.test("text-shadow", "paints offset copies behind the text", (runner) => {
    const page = decorated.page(runner, "text-shadow: 3px 4px red", "a");
    const glyphs = page.of("glyph").filter((glyph) => glyph.text === "a");
    assert.equal(glyphs.length, 2, "shadow and text");
    Expect.color(glyphs[0].color.rgb, "#ff0000", "the shadow is painted first");
    Expect.near(glyphs[0].x - glyphs[1].x, 3, "x offset");
    Expect.near(glyphs[0].y - glyphs[1].y, 4, "y offset");
    assert.equal(decorated.page(runner, "text-shadow: none", "a").of("glyph").length, 1, "none");
    const two = decorated.page(runner, "text-shadow: 1px 1px red, 2px 2px blue", "a").of("glyph");
    assert.equal(two.length, 3, "two shadows");
    Expect.color(two[0].color.rgb, "#0000ff", "the first shadow is on top");
});

const red = (record) => record.color !== undefined && Color.same(record.color.rgb, "#ff0000");
const across = (page) => decorated.lines(page).sort((first, second) => first.x0 - second.x0);
const tops = (page) => [...new Set(decorated.lines(page).map((line) => Math.round(line.y0 * 2) / 2))];
const emphasis = (page, mark = "*") => page.of("glyph").filter((glyph) => glyph.text === mark);
const texts = (page) => page.of("glyph").filter((glyph) => !"ab".includes(glyph.text)).map((glyph) => glyph.text);

suite.test("text-decoration-line", "propagates to in-flow blocks but not to floats or out of flow boxes", (runner) => {
    const block = decorated.page(runner, UNDER, "<e>ab</e>", "e { display: block }");
    Expect.near(decorated.one(block).x1 - decorated.one(block).x0, 24, "in-flow block child");
    const floated = decorated.one(decorated.page(runner, UNDER, "a<b>zz</b>", "b { float: left }"));
    Expect.near(floated.x1 - floated.x0, 12, "float is not decorated");
    const placed = decorated.one(decorated.page(runner, UNDER, "a<b>zz</b>", "b { position: absolute; left: 200px; top: 200px }"));
    Expect.near(placed.x1 - placed.x0, 12, "absolutely positioned box is not decorated");
    assert.equal(decorated.lines(decorated.page(runner, UNDER + "display: contents")).length, 0, "display contents has no box to decorate");
});

suite.test("text-decoration-line", "takes its look from the decorating box, not from descendants", (runner) => {
    const page = decorated.page(runner, "color: red; text-decoration-line: underline", "a<b>b</b>",
        "b { color: blue; text-decoration-color: blue; text-decoration-thickness: 9px; text-decoration-style: double }");
    Expect.near(decorated.one(page).x1 - decorated.one(page).x0, 24, "one line under both in the box's color");
    assert.equal(page.fills("#0000ff").length + page.strokes("#0000ff").length, 0, "no blue decoration");
    assert.equal(tops(page).length, 1, "the descendant's style and thickness are ignored");
    const plain = decorated.one(decorated.page(runner, "color: red; text-decoration-line: underline", "ab"));
    Expect.near(decorated.one(page).y1 - decorated.one(page).y0, plain.y1 - plain.y0, "same thickness");
});

suite.test("text-decoration-line", "moves with relatively positioned text and follows visibility", (runner) => {
    const moved = across(decorated.page(runner, UNDER, "a<b>b</b>", "b { position: relative; top: 10px }"));
    Expect.near(moved[moved.length - 1].y0 - moved[0].y0, 10, "moved with its text");
    const hidden = decorated.page(runner, UNDER, "a<b>b</b>c", "b { visibility: hidden }");
    assert.equal(across(hidden).length, 2, "the hidden box has no decoration");
    Expect.near(across(hidden)[0].x1, 112, "stops before the hidden box");
    Expect.near(across(hidden)[1].x0, 124, "resumes after it");
});

suite.test("text-decoration-line", "skips the decorating box's own margin, border and padding and the line end spacing", (runner) => {
    const boxed = decorated.one(decorated.page(runner, UNDER + "margin: 0 5px; padding: 0 10px; border: 0 solid; border-width: 0 2px"));
    Expect.near(boxed.x0, 117, "after the margin, border and padding");
    Expect.near(boxed.x1 - boxed.x0, 48, "text only");
    const spaced = decorated.one(decorated.page(runner, UNDER + "letter-spacing: 6px"));
    Expect.near(spaced.x1 - spaced.x0, 66, "letter spacing inside, not at the end of the line");
});

suite.test("text-decoration-line", "takes spelling-error, grammar-error and blink and rejects bad combinations", (runner) => {
    for (const value of ["spelling-error", "grammar-error"]) {
        const page = decorated.page(runner, "text-decoration-line: " + value);
        assert.ok(page.fills().length + page.strokes().length > 0, value + " is marked");
    }
    assert.equal(decorated.page(runner, "text-decoration-line: blink").strings()[0], "abcd", "blink keeps the text");
    for (const value of ["underline spelling-error", "underline underline", "none underline"]) {
        assert.equal(decorated.lines(decorated.page(runner, "text-decoration-color: red; text-decoration-line: " + value)).length, 0, value);
    }
    const three = decorated.page(runner, "text-decoration-color: red; text-decoration-line: line-through underline overline");
    assert.equal(decorated.lines(three).length, 3, "any order");
});

suite.test("text-decoration-line", "applies to ::first-line and ::first-letter", (runner) => {
    const letter = decorated.one(decorated.page(runner, "", "abcd", "p::first-letter { text-decoration: red underline }"));
    Expect.near(letter.x1 - letter.x0, 12, "first letter only");
    const page = decorated.page(runner, "white-space: pre", "ab\nabcd", "p::first-line { text-decoration: red underline }");
    Expect.near(decorated.one(page).x1 - decorated.one(page).x0, 24, "first line only");
});

suite.test("text-decoration-line", "paints underlines and overlines below the text and line-through above it", (runner) => {
    const order = (value) => {
        const records = decorated.page(runner, "text-decoration-color: red; text-decoration-line: " + value).records;
        return {
            line: records.findIndex((record) => record.kind !== "glyph" && red(record)),
            first: records.findIndex((record) => record.text === "a"),
            last: records.findIndex((record) => record.text === "d")
        };
    };
    for (const value of ["underline", "overline"]) {
        const found = order(value);
        assert.ok(found.line >= 0 && found.line < found.first, value);
    }
    const through = order("line-through");
    assert.ok(through.line > through.last, "line-through");
});

suite.test("text-decoration-line", "keeps one position across font sizes and shifted boxes", (runner) => {
    const content = "a<b>b</b>a";
    assert.equal(tops(decorated.page(runner, UNDER, content, "b { font-size: 40px }")).length, 1, "one underline");
    const plain = decorated.one(decorated.page(runner, UNDER, "aba"));
    const raised = decorated.page(runner, UNDER, content, "b { vertical-align: super; font-size: 12px }");
    assert.equal(tops(raised).length, 1, "a superscript does not bend the line");
    Expect.near(decorated.one(raised).y0, plain.y0, "nor move it", 0.6);
    assert.equal(tops(decorated.page(runner, "text-decoration-color: red; text-decoration-line: line-through", content,
        "b { font-size: 40px }")).length, 2, "line-through follows the font size");
    const over = (extra) => {
        const page = decorated.page(runner, "text-decoration-color: red; text-decoration-line: overline", content, extra);
        return decorated.one(page).y0 - decorated.baseline(page);
    };
    assert.ok(over("b { font-size: 40px }") < over("") - 8, "over lines clear the highest text");
});

suite.test("text-decoration", "resets the longhands it omits and no others", (runner) => {
    const reset = (before) => decorated.page(runner, before + "; color: red; text-decoration: underline");
    const height = (page) => decorated.one(page).y1 - decorated.one(page).y0;
    assert.ok(height(reset("text-decoration-thickness: 10px")) < 6, "thickness");
    assert.equal(decorated.lines(reset("text-decoration-style: double")).length, 1, "style");
    assert.ok(decorated.lines(reset("text-decoration-color: blue")).length > 0, "color");
    Expect.near(decorated.one(reset("text-underline-offset: 10px")).y0 - decorated.one(reset("text-underline-offset: 2px")).y0, 8,
        "text-underline-offset is kept");
    assert.ok(decorated.one(reset("text-underline-position: under")).y0 > decorated.one(reset("text-underline-position: auto")).y0 + 1,
        "text-underline-position is kept");
});

suite.test("text-decoration-thickness", "takes font relative lengths", (runner) => {
    const line = decorated.one(decorated.page(runner, UNDER + "text-decoration-thickness: 0.25em"));
    Expect.near(line.y1 - line.y0, 5, "em");
    const thin = decorated.one(decorated.page(runner, UNDER + "text-decoration-thickness: 0.001px"));
    assert.ok(thin.x1 - thin.x0 > 0, "never dropped");
});

suite.test("text-underline-offset", "runs outward from the zero position and only moves its own underlines", (runner) => {
    const at = (css) => {
        const page = decorated.page(runner, UNDER + css);
        return { top: decorated.one(page).y0, base: decorated.baseline(page) };
    };
    Expect.near(at("text-underline-offset: 0").top, at("text-underline-offset: 0").base, "the zero position is the baseline", 1.1);
    Expect.near(at("text-underline-offset: -4px").top - at("text-underline-offset: 0").top, -4, "negative goes inward");
    assert.ok(at("text-underline-position: under; text-underline-offset: 0").top > at("text-underline-offset: 0").top + 3,
        "under measures from the text-under edge");
    const over = (css) => decorated.one(decorated.page(runner, "text-decoration: red overline; " + css)).y0;
    Expect.near(over("text-underline-offset: 10px"), over(""), "overlines do not move");
    const child = decorated.one(decorated.page(runner, UNDER, "<b>ab</b>", "b { text-underline-offset: 10px }"));
    Expect.near(child.y0, decorated.one(decorated.page(runner, UNDER, "ab")).y0, "a descendant cannot move it");
    const inherited = decorated.one(decorated.page(runner, UNDER, "ab", "p { text-underline-offset: 10px }"));
    Expect.near(inherited.y0 - child.y0, decorated.one(decorated.page(runner, UNDER + "text-underline-offset: 10px", "ab")).y0 - child.y0,
        "inherited");
});

suite.test("text-underline-position", "treats left and right as auto in horizontal text", (runner) => {
    const at = (value, content = "abcd", extra = "") => decorated.one(decorated.page(runner,
        UNDER + "text-underline-position: " + value, content, extra)).y0;
    Expect.near(at("left"), at("auto"), "left");
    Expect.near(at("right"), at("auto"), "right");
    Expect.near(at("under left"), at("under"), "under left");
    Expect.near(at("under right"), at("under"), "under right");
    Expect.near(at("from-font under"), at("auto"), "from-font and under exclude each other");
    Expect.near(at("auto", "<b>abcd</b>", "b { text-underline-position: under }"), at("auto"), "a descendant cannot move it");
});

suite.test("text-underline-position", "chooses the side in vertical text and moves the overline opposite", (runner) => {
    // A 40px wide vertical line box starting at x=100 has its center at x=120.
    const at = (line, value) => decorated.one(decorated.page(runner, "text-decoration: red " + line, "abcd",
        "p { writing-mode: vertical-rl; text-underline-position: " + value + " }"));
    assert.ok(at("underline", "left").x1 < 120, "left");
    assert.ok(at("underline", "right").x0 > 120, "right");
    assert.ok(at("overline", "left").x0 > 120, "overline opposite a left underline");
    assert.ok(at("overline", "right").x1 < 120, "overline switches sides");
});

suite.test("text-decoration-skip-ink", "keeps line-through continuous and ignores descendants", (runner) => {
    const through = decorated.page(runner, "text-decoration: red line-through; text-decoration-skip-ink: all", "gyp");
    assert.equal(decorated.lines(through).length, 1, "line-through");
    const over = decorated.page(runner, "text-decoration: red overline; text-decoration-skip-ink: all; text-underline-offset: 0",
        "|||", "a { text-decoration-thickness: 12px }");
    assert.ok(decorated.lines(over).length > 1, "overlines skip too");
    const child = decorated.page(runner, UNDER, "<b>gyp</b>", "b { text-decoration-skip-ink: none }");
    assert.ok(decorated.lines(child).length > 1, "the originating element decides");
    const inherited = decorated.page(runner, UNDER, "gyp", "p { text-decoration-skip-ink: none }");
    assert.equal(decorated.lines(inherited).length, 1, "inherited");
});

suite.test("text-decoration-skip-ink", "auto does not interrupt the line under Han characters", (runner) => {
    const page = runner.render({
        xml: "<r xml:lang=\"ja\"><p>\u65E5\u672C\u8A9E</p></r>",
        css: (folder) => "@font-face { font-family: Japanese; src: url(" + CaseRunner.fontUrl(folder, "NotoSansCJKjp-Regular.otf")
            + ") } p { display: block; margin: 100px; font-family: Japanese; text-decoration: red underline; text-underline-offset: 0 }"
    }).page();
    assert.equal(decorated.lines(page).length, 1, "one segment");
});

suite.test("text-decoration-skip-spaces", "skips spacers at the line ends by default, but not the narrow no-break space", (runner) => {
    const line = (content, css = "") => decorated.one(decorated.page(runner, UNDER + "white-space: pre; " + css, content));
    Expect.near(line("  ab  ").x1 - line("  ab  ").x0, 24, "start end is initial");
    Expect.near(line("\u202Fab", "text-decoration-skip-spaces: start").x0, 100, "U+202F is not a spacer");
    const all = across(decorated.page(runner, UNDER + "white-space: pre; letter-spacing: 6px; text-decoration-skip-spaces: all", "a b"));
    assert.equal(all.length, 2, "all skips inner spaces");
    Expect.near(all[0].x1, 112, "and the spacing before them");
    Expect.near(all[1].x0, 136, "and after them");
    const inherited = decorated.one(decorated.page(runner, UNDER + "white-space: pre", "  ab", "p { text-decoration-skip-spaces: none }"));
    Expect.near(inherited.x0, 100, "inherited");
});

suite.test("text-decoration-skip-self", "skips the whole margin box and is inherited", (runner) => {
    const page = decorated.page(runner, UNDER, "a<b>b</b>c", "b { display: inline-block; margin: 0 10px }");
    const parts = across(page);
    Expect.near(parts[0].x1, 112, "ends before the margin");
    Expect.near(parts[parts.length - 1].x0, 144, "starts after the margin");
    const inherited = decorated.page(runner, UNDER, "a<b>b</b>c",
        "p { text-decoration-skip-self: none } b { display: inline-block }");
    assert.equal(decorated.lines(inherited).length, 1, "inherited");
});

suite.test("text-decoration-skip-box", "draws margin edge to margin edge unless all is set", (runner) => {
    const boxed = "b { margin: 0 5px; padding: 0 10px }";
    const none = decorated.one(decorated.page(runner, UNDER, "a<b>b</b>c", boxed));
    Expect.near(none.x1 - none.x0, 66, "none is initial and includes margins");
    const all = decorated.page(runner, UNDER + "text-decoration-skip-box: all", "a<b>b</b>c", boxed);
    const parts = across(all);
    Expect.near(parts[0].x1, 112, "ends before the margin");
    Expect.near(parts[parts.length - 1].x0, 154, "starts after the margin");
    assert.ok(parts.some((part) => part.x0 >= 126 && part.x1 <= 140), "the descendant's text is still decorated");
});

suite.test("text-decoration-skip-inset", "is none initially, so neighbours touch", (runner) => {
    const content = "<b>ab</b><b>cd</b>";
    const joined = across(decorated.page(runner, "", content, "b { text-decoration: red underline }"));
    const covered = joined.reduce((sum, part) => sum + part.x1 - part.x0, 0);
    Expect.near(covered, 48, "no gap");
    const apart = across(decorated.page(runner, "", content, "b { text-decoration: red underline; text-decoration-skip-inset: auto }"));
    assert.ok(apart[apart.length - 1].x0 > apart[0].x1, "auto separates adjacent lines");
});

suite.test("text-decoration-skip", "none clears every skip and auto restores their initial values", (runner) => {
    const spaced = decorated.one(decorated.page(runner, UNDER + "white-space: pre; text-decoration-skip: none", "  ab  "));
    Expect.near(spaced.x1 - spaced.x0, 72, "spaces are decorated");
    const atomic = decorated.page(runner, UNDER + "text-decoration-skip: none", "a<b>b</b>c",
        "b { display: inline-block; text-decoration-skip-self: inherit }");
    assert.equal(decorated.lines(atomic).length, 1, "atomic inlines are crossed");
    const reset = decorated.one(decorated.page(runner, UNDER
        + "white-space: pre; text-decoration-skip-spaces: none; text-decoration-skip: auto", "  ab  "));
    Expect.near(reset.x1 - reset.x0, 24, "auto restores start end");
});

suite.test("text-emphasis-style", "fills by default and picks the shape from the writing mode", (runner) => {
    const at = (value, extra = "") => texts(decorated.page(runner, "text-emphasis-style: " + value, "ab", extra))[0];
    assert.equal(at("filled"), "\u25CF", "filled alone is a circle");
    assert.equal(at("open"), "\u25CB", "open alone is a circle");
    assert.equal(at("open dot"), "\u25E6", "open dot");
    assert.equal(at("dot open"), "\u25E6", "any order");
    assert.equal(at("sesame"), "\uFE45", "filled is assumed");
    assert.equal(at("open double-circle"), "\u25CE", "open double circle");
    assert.equal(at("open triangle"), "\u25B3", "open triangle");
    assert.equal(at("filled", "p { writing-mode: vertical-rl }"), "\uFE45", "sesame in vertical text");
    assert.equal(at("open", "p { writing-mode: vertical-rl }"), "\uFE46", "open sesame in vertical text");
    assert.equal(at("filled open"), undefined, "invalid");
    assert.equal(texts(decorated.page(runner, "", "ab", "p { text-emphasis-style: dot }")).length, 2, "inherited");
});

suite.test("text-emphasis-style", "draws half size marks centered on each character and makes room for them", (runner) => {
    const page = decorated.page(runner, "text-emphasis-style: \"*\"", "ab");
    const marks = emphasis(page);
    Expect.near(marks[0].size, 10, "half the font size", 0.5);
    Expect.near(marks[0].x + marks[0].width / 2, 106, "centered on the first character", 1);
    Expect.near(marks[1].x + marks[1].width / 2, 118, "centered on the second character", 1);
    const gap = (css) => {
        const lines = decorated.page(runner, "", "ab\nab", "p { white-space: pre; line-height: 20px; " + css + " }")
            .of("glyph").filter((glyph) => glyph.text === "a");
        return lines[1].y - lines[0].y;
    };
    assert.ok(gap("text-emphasis-style: \"*\"") > gap("") + 1, "the line grows as for ruby");
});

suite.test("text-emphasis-style", "leaves punctuation, separators and controls unmarked but marks symbol-like punctuation", (runner) => {
    const count = (content, css = "") => emphasis(decorated.page(runner, "text-emphasis-style: \"*\"; white-space: pre; " + css, content)).length;
    assert.equal(count("#%&@"), 4, "symbol-like punctuation is marked");
    assert.equal(count("#%&@", "text-emphasis-skip: symbols"), 0, "unless symbols are skipped");
    assert.equal(count("(,)!"), 0, "punctuation");
    assert.equal(count("\u00A0\u3000"), 0, "separators");
    assert.equal(count("a \u0301"), 2, "a space carrying a combining mark is marked");
    assert.equal(count("a\u200Bb", "text-emphasis-skip: symbols"), 2, "format characters are never marked");
});

suite.test("text-emphasis-position", "places the marks outside ruby", (runner) => {
    const page = decorated.page(runner, "text-emphasis-style: \"*\"", "<c>ab<d>xy</d></c>",
        "c { display: ruby } d { display: ruby-text; text-emphasis: none }");
    const annotation = page.of("glyph").find((glyph) => glyph.text === "x");
    const marks = emphasis(page);
    assert.equal(marks.length, 2, "text-emphasis none keeps them off the annotation");
    assert.ok(marks.every((mark) => mark.y < annotation.y - 4), "above the annotation");
});

suite.test("text-emphasis-position", "chooses the side in vertical text and requires over or under", (runner) => {
    const side = (value) => {
        const page = decorated.page(runner, "text-emphasis-style: \"*\"", "ab",
            "p { writing-mode: vertical-rl; text-emphasis-position: " + value + " }");
        const base = page.of("glyph").find((glyph) => glyph.text === "a");
        return emphasis(page)[0].x - base.x;
    };
    assert.ok(side("over right") > 0, "right");
    assert.ok(side("over left") < 0, "left");
    assert.ok(side("right over") > 0, "any order");
    const horizontal = decorated.page(runner, "text-emphasis-style: \"*\"; text-emphasis-position: left", "ab");
    assert.ok(emphasis(horizontal)[0].y < decorated.baseline(horizontal), "left alone is invalid");
});

suite.test("text-emphasis", "resets omitted longhands but not the position", (runner) => {
    const reset = decorated.page(runner, "text-emphasis-color: red; text-emphasis: \"*\"", "ab");
    Expect.color(emphasis(reset)[0].color.rgb, "#000000", "color returns to currentcolor");
    const kept = decorated.page(runner, "text-emphasis-position: under; text-emphasis: \"*\"", "ab");
    assert.ok(emphasis(kept)[0].y > decorated.baseline(kept), "position is kept");
    assert.equal(emphasis(decorated.page(runner, "text-emphasis-style: \"*\"; text-emphasis: red", "ab")).length, 0, "style returns to none");
    const order = decorated.page(runner, "text-decoration: red line-through; text-emphasis: \"*\"", "ab").records;
    assert.ok(order.findIndex((record) => record.text === "*") < order.findLastIndex((record) => record.kind !== "glyph" && red(record)),
        "line-through is painted over the marks");
});

suite.test("text-shadow", "defaults to the text color and shadows the decorations", (runner) => {
    const plain = decorated.page(runner, "text-shadow: 3px 4px", "a").of("glyph");
    Expect.color(plain[0].color.rgb, "#000000", "currentcolor");
    const lined = decorated.page(runner, "text-decoration: red underline; text-shadow: 3px 4px blue", "ab");
    const shadows = [...lined.fills("#0000ff"), ...lined.strokes("#0000ff")];
    assert.ok(shadows.length > 0, "the underline casts a shadow");
    Expect.near(shadows[0].box.x0 - decorated.one(lined).x0, 3, "offset with the text");
    const records = lined.records;
    const last = records.findLastIndex((record) => record.color !== undefined && Color.same(record.color.rgb, "#0000ff"));
    assert.ok(last < records.findIndex((record) => record.kind !== "glyph" && red(record)), "shadows are below the decorations");
});

suite.test("text-shadow", "lies between the background and the text and leaves layout alone", (runner) => {
    const page = decorated.page(runner, "background: lime; text-shadow: 30px 0 red", "ab");
    const records = page.records;
    const background = records.findIndex((record) => record.kind === "fill" && Color.same(record.color.rgb, "#00ff00"));
    assert.ok(records.findIndex((record) => red(record)) > background, "above the background");
    Expect.near(page.glyphs("#000000")[0].x, 100, "text does not move");
    const inherited = decorated.page(runner, "", "a", "p { text-shadow: 3px 3px red }").of("glyph");
    assert.equal(inherited.length, 2, "inherited");
    assert.equal(decorated.page(runner, "", "ab", "p::first-letter { text-shadow: 3px 3px red }").glyphs("#ff0000").length, 1,
        "::first-letter");
});

suite.test("text-shadow", "takes blur, spread and inset and rejects negative blur or spread", (runner) => {
    const painted = (value) => decorated.page(runner, "text-shadow: " + value, "a").records.filter((record) => red(record)
        || record.kind === "image" || record.kind === "shading").length;
    assert.ok(painted("0 0 4px red") > 0, "blur");
    assert.ok(painted("2px 2px 0 2px red") > 0, "spread");
    assert.equal(painted("2px 2px -1px red"), 0, "negative blur");
    assert.equal(painted("2px 2px 0 -1px red"), 0, "negative spread");
    const inner = decorated.page(runner, "text-shadow: inset 2px 2px red", "a").records;
    const glyph = inner.findIndex((record) => record.text === "a");
    assert.ok(inner.findLastIndex((record) => red(record)) > glyph, "inner shadows are painted over the text");
});

suite.test("text-decoration-line", "underlines each line, includes word spacing and is not removed by a descendant", (runner) => {
    const lines = decorated.page(runner, UNDER + "white-space: pre", "ab\nabcd");
    assert.equal(tops(lines).length, 2, "each line");
    const spaced = decorated.one(decorated.page(runner, UNDER + "word-spacing: 10px", "a b"));
    Expect.near(spaced.x1 - spaced.x0, 46, "word spacing");
    const child = decorated.one(decorated.page(runner, UNDER, "a<b>b</b>", "b { text-decoration: none }"));
    Expect.near(child.x1 - child.x0, 24, "none inhibits nothing");
});

suite.test("text-decoration-line", "decorates only the base of a ruby container", (runner) => {
    const page = decorated.page(runner, "", "<c>ab<d>xy</d></c>",
        "c { display: ruby; text-decoration: red underline } d { display: ruby-text }");
    assert.equal(tops(page).length, 1, "one line");
    assert.ok(decorated.one(page).y0 >= decorated.baseline(page) - 0.5, "under the base");
});

suite.test("text-decoration-thickness", "a percentage inherits as relative and a length as fixed", (runner) => {
    const height = (value) => {
        const line = decorated.one(decorated.page(runner, "text-decoration-thickness: " + value, "<b>ab</b>",
            "b { font-size: 40px; text-decoration-line: underline; text-decoration-color: red; text-decoration-thickness: inherit }"));
        return line.y1 - line.y0;
    };
    Expect.near(height("20%"), 8, "percentage");
    Expect.near(height("0.25em"), 5, "length");
});

suite.test("text-underline-offset", "inherits a percentage as relative, and thickness only extends outward", (runner) => {
    const top = (value) => decorated.one(decorated.page(runner, "text-underline-offset: " + value, "<b>ab</b>",
        "b { font-size: 40px; text-decoration: red underline }")).y0;
    Expect.near(top("50%") - top("0.5em"), 10, "half of the descendant's font size against half of the parent's");
    const thick = (value) => decorated.one(decorated.page(runner, UNDER + "text-underline-offset: 4px; text-decoration-thickness: " + value)).y0;
    Expect.near(thick("8px"), thick("2px"), "the inner edge stays");
    const font = (value) => decorated.one(decorated.page(runner, UNDER + "text-underline-position: from-font; " + value)).y0;
    Expect.near(font("text-underline-offset: auto"), font("text-underline-offset: 0"), "auto is zero with a font metric");
});

suite.test("text-underline-position", "moves with a shifted decorating box and clears lower descendants", (runner) => {
    const own = (extra) => decorated.one(decorated.page(runner, "", "a<b>b</b>", "b { text-decoration: red underline; " + extra + " }")).y0;
    assert.ok(own("vertical-align: super") < own("") - 2, "a raised decorating box raises its line");
    const under = (content, extra) => decorated.one(decorated.page(runner, UNDER + "text-underline-position: under", content, extra)).y0;
    assert.ok(under("a<b>b</b>", "b { font-size: 40px }") > under("ab") + 2, "a larger descendant lowers it");
    const through = (content, extra) => decorated.one(decorated.page(runner, "text-decoration: red line-through", content, extra)).y0;
    Expect.near(through("a<b>b</b>a", "b { vertical-align: super }"), through("aba"), "a superscript does not move line-through", 0.6);
});

suite.test("text-decoration", "paints the underline below the overline", (runner) => {
    const lines = decorated.page(runner, "text-decoration: red underline overline").records.filter((record) => record.kind !== "glyph" && red(record));
    assert.ok(lines[0].box.y0 > lines[lines.length - 1].box.y0, "underline first");
});

suite.test("text-decoration-thickness", "does not move other lines", (runner) => {
    const second = (css) => {
        const page = decorated.page(runner, "white-space: pre; " + css, "ab\ncd");
        return page.find("c").y;
    };
    Expect.near(second("text-decoration: red underline 30px"), second(""), "no layout effect");
});

suite.test("text-decoration-skip-spaces", "takes any white space as a spacer and also controls ancestor lines", (runner) => {
    const page = decorated.page(runner, UNDER + "white-space: pre", "\u3000ab\u00A0");
    Expect.near(decorated.one(page).x0, page.find("a").x, "ideographic space");
    Expect.near(decorated.one(page).x1, page.find("b").x + 12, "no-break space");
    const own = decorated.one(decorated.page(runner, UNDER + "white-space: pre", "<b>  </b>ab", "b { text-decoration-skip-spaces: none }"));
    Expect.near(own.x0, 100, "a descendant keeps its spaces decorated");
});

suite.test("text-decoration-skip-box", "is inherited", (runner) => {
    const parts = across(decorated.page(runner, UNDER, "a<b>b</b>c", "p { text-decoration-skip-box: all } b { margin: 0 5px; padding: 0 10px }"));
    Expect.near(parts[0].x1, 112, "ends before the margin");
});

suite.test("text-decoration-skip-inset", "is inherited and does not inset the lines of ancestors", (runner) => {
    const ancestor = decorated.one(decorated.page(runner, UNDER, "<b>ab</b>", "b { text-decoration-skip-inset: auto }"));
    Expect.near(ancestor.x1 - ancestor.x0, 24, "ancestor line");
    const inherited = across(decorated.page(runner, "", "<b>ab</b><b>cd</b>",
        "p { text-decoration-skip-inset: auto } b { text-decoration: red underline }"));
    assert.ok(inherited[inherited.length - 1].x0 > inherited[0].x1, "inherited");
});

suite.test("text-decoration-skip", "is inherited", (runner) => {
    const line = decorated.one(decorated.page(runner, UNDER + "white-space: pre", "  ab  ", "p { text-decoration-skip: none }"));
    Expect.near(line.x1 - line.x0, 72, "spaces are decorated");
});

suite.test("text-decoration-skip-ink", "all interrupts under Han characters too", (runner) => {
    const page = runner.render({
        xml: "<r xml:lang=\"ja\"><p>\u65E5\u672C\u8A9E</p></r>",
        css: (folder) => "@font-face { font-family: Japanese; src: url(" + CaseRunner.fontUrl(folder, "NotoSansCJKjp-Regular.otf")
            + ") } p { display: block; margin: 100px; font-family: Japanese; text-decoration: red underline; text-underline-offset: 0;"
            + " text-decoration-skip-ink: all }"
    }).page();
    assert.ok(decorated.lines(page).length > 1, "segments");
});

suite.test("text-emphasis-style", "draws one mark for each typographic character unit and follows the text color", (runner) => {
    const one = decorated.page(runner, "text-emphasis-style: \"*\"", "a\u0301");
    assert.equal(emphasis(one).length, 1, "a base and its combining mark");
    const colored = emphasis(decorated.page(runner, "text-emphasis-style: \"*\"", "a<b>b</b>", "b { color: red }"));
    Expect.color(colored[0].color.rgb, "#000000", "first element");
    Expect.color(colored[1].color.rgb, "#ff0000", "second element");
});

suite.test("text-emphasis-skip", "lists the punctuation that counts as symbols, symbols and narrow characters", (runner) => {
    const count = (content, skip = "spaces punctuation") => emphasis(decorated.page(runner,
        "text-emphasis-style: \"*\"; text-emphasis-skip: " + skip, content)).length;
    const listed = "#%\u2030\u2031\u066A\u0609\u060A&amp;\u204A@\u00A7\u00B6\u204B\u2053\u303D";
    assert.equal(count(listed), 15, "marked by default");
    assert.equal(count(listed, "spaces punctuation symbols"), 0, "skipped as symbols");
    assert.equal(count("\uFF03\uFF05"), 2, "compatibility equivalents are symbols");
    assert.equal(count("+$\u00A9="), 4, "symbols are marked by default");
    assert.equal(count("+$\u00A9=", "spaces punctuation symbols"), 0, "symbols");
    assert.equal(count("\u65E5a", "narrow"), 1, "a wide character is kept");
    assert.equal(count("a\u0378"), 1, "unassigned characters are never marked");
});

suite.test("text-emphasis-position", "is over right initially and keeps marks upright in vertical text", (runner) => {
    const horizontal = decorated.page(runner, "text-emphasis-style: \"*\"", "ab");
    assert.ok(emphasis(horizontal)[0].y < decorated.baseline(horizontal), "over");
    const vertical = decorated.page(runner, "text-emphasis-style: \"*\"", "ab", "p { writing-mode: vertical-rl }");
    const mark = emphasis(vertical)[0];
    assert.ok(mark.x > vertical.find("a").x, "right");
    Expect.near(mark.matrix[1], 0, "not rotated", 0.001);
});

suite.test("text-shadow", "applies to ::first-line", (runner) => {
    const page = decorated.page(runner, "white-space: pre", "ab\nab", "p::first-line { text-shadow: 3px 3px red }");
    assert.equal(page.glyphs("#ff0000").length, 2, "first line only");
});
