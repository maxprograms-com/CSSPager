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

const HEBREW = "\u05D0\u05D1\u05D2";

class Writing {
    page(runner, content, css) {
        return runner.render({ xml: "<r>" + content + "</r>", css: "p { display: block; margin: 0; " + css + " }" }).page();
    }

    hebrew(runner, content, css) {
        return runner.render({
            xml: "<r><p>" + content + "</p></r>", css: (folder) => "@font-face { font-family: Hebrew; src: url(\"" + CaseRunner.fontUrl(folder,
                "NotoSansHebrew-Regular.ttf") + "\") } r { font-family: Mono, Hebrew } " + css
        }).page();
    }

    glyphs(page) {
        return page.of("glyph").filter((glyph) => glyph.text.trim() !== "");
    }

    visual(page) {
        return this.glyphs(page).slice().sort((a, b) => a.x - b.x).map((glyph) => glyph.text).join("");
    }

    block(runner, mode) {
        return runner.render({
            xml: "<r><a/><a/></r>", css: "r { writing-mode: " + mode + "; width: 400px; height: 600px } a { display: block; width: 50px; height: 80px;"
                + " background: red }"
        }).page().boxes("#ff0000");
    }
}

class Vertical {
    cjk(runner, content, css) {
        return runner.render({
            xml: "<r>" + content + "</r>", css: (folder) => "@font-face { font-family: Han; src: url(\"" + CaseRunner.fontUrl(folder,
                "NotoSansCJKjp-Regular.otf") + "\") } r { font-family: Han } p { display: block; margin: 0; height: 300px } " + css
        }).page();
    }

    glyph(page, text) {
        const found = writing.glyphs(page).find((glyph) => glyph.text === text);
        assert.ok(found !== undefined, "no glyph " + text);
        return found;
    }

    turned(glyph) {
        return Math.abs(glyph.matrix[1]) > Math.abs(glyph.matrix[0]);
    }

    abreast(page, first, second) {
        return Math.abs(this.glyph(page, first).y - this.glyph(page, second).y) < 0.5;
    }

    red(runner, xml, css) {
        return runner.render({ xml: xml, css: css }).page().boxes("#ff0000");
    }
}

const suite = new SpecSuite("css-writing-modes-4");
const writing = new Writing();
const vertical = new Vertical();

suite.test("unicode-bidi", "is not inherited by descendant blocks and reaches nested inlines", (runner) => {
    const page = writing.page(runner, "<p><q>abc</q></p>", "direction: rtl; unicode-bidi: bidi-override } q { display: block");
    assert.equal(writing.visual(page), "abc", "a child block is not overridden");
    const nested = writing.page(runner, "<p><a>abc</a></p>", "direction: rtl; unicode-bidi: bidi-override");
    assert.equal(writing.visual(nested), "cba", "the override box surrounds all inline content");
});

suite.test("unicode-bidi", "embed and isolate have no effect on a box that is not inline", (runner) => {
    for (const value of ["embed", "isolate"]) {
        const page = writing.hebrew(runner, HEBREW + " !", "p { display: block; unicode-bidi: " + value + " }");
        assert.equal(writing.visual(page).replace(/ /g, ""), "\u05D2\u05D1\u05D0!", value);
    }
});

suite.test(["unicode-bidi", "direction"], "isolates an inline sequence with its own direction", (runner) => {
    const page = writing.hebrew(runner, "x <a>\u05D0 y \u05D1</a>", "p { display: block } a { direction: rtl; unicode-bidi: isolate }");
    assert.equal(writing.visual(page).replace(/ /g, ""), "x\u05D1y\u05D0");
    const paragraph = writing.hebrew(runner, "\u05D0 en \u05D1", "p { display: block; direction: rtl }");
    assert.equal(writing.visual(paragraph).replace(/ /g, ""), "\u05D1en\u05D0", "the block direction is the paragraph level");
});

suite.test("unicode-bidi", "closes and reopens its scope at a forced paragraph break", (runner) => {
    for (const value of ["bidi-override", "isolate-override"]) {
        const page = writing.page(runner, "<p><a>ab\ncd</a></p>", "white-space: pre-line } a { direction: rtl; unicode-bidi: " + value);
        assert.deepEqual(page.strings(), ["ba", "dc"], value);
    }
});

suite.test("unicode-bidi", "plaintext decides the direction of each paragraph", (runner) => {
    const page = writing.hebrew(runner, "abc!\n" + HEBREW + "!", "p { display: block; white-space: pre-line; unicode-bidi: plaintext }");
    assert.deepEqual(page.strings(), ["abc!", "!\u05D2\u05D1\u05D0"]);
});

suite.test("unicode-bidi", "an atomic inline is neutral unless replaced content embeds it", (runner) => {
    const order = (inner) => {
        const page = runner.render({
            xml: "<r><p>\u05D0<i/>\u05D1</p></r>",
            css: (folder) => "@font-face { font-family: Hebrew; src: url(\"" + CaseRunner.fontUrl(folder, "NotoSansHebrew-Regular.ttf")
                + "\") } r { font-family: Hebrew } p { display: block } i { " + inner + " }",
            files: {
                "image.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"10\"><rect width=\"20\" height=\"10\" fill=\"#ff0000\"/></svg>"
            }
        }).page();
        const alef = vertical.glyph(page, "\u05D0").x;
        const bet = vertical.glyph(page, "\u05D1").x;
        const box = page.box("#ff0000").x0;
        assert.ok(box > Math.min(alef, bet) && box < Math.max(alef, bet), "the box stays between the letters");
        return alef < bet ? "logical" : "reversed";
    };
    assert.equal(order("content: url(\"image.svg\")"), "reversed", "neutral between two right to left letters");
    assert.equal(order("content: url(\"image.svg\"); direction: ltr; unicode-bidi: embed"), "logical", "strong left to right");
    assert.equal(order("display: inline-block; width: 20px; height: 10px; background: red; direction: ltr; unicode-bidi: embed"), "reversed",
        "other atomic inlines stay neutral");
});

suite.test("unicode-bidi", "splits the fragments of an inline box and keeps one start and one end edge", (runner) => {
    for (const [css, label] of [["", "split"], ["unicode-bidi: isolate; direction: rtl", "isolated"]]) {
        const page = writing.hebrew(runner, "a <e>b \u05D0</e> \u05D1 c", "p { display: block } e { border-left: 2px solid red;"
            + " border-right: 2px solid blue; " + css + " }");
        assert.equal(page.boxes("#ff0000").length, 1, label + " one left edge");
        assert.equal(page.boxes("#0000ff").length, 1, label + " one right edge");
        assert.ok(page.box("#ff0000").x0 < page.box("#0000ff").x0, label + " visual order");
    }
});

suite.test("direction", "of a table column is not inherited by its cells", (runner) => {
    const page = runner.render({
        xml: "<r><t><l/><w><c>ab !</c></w></t></r>",
        css: "t { display: table } l { display: table-column; direction: rtl; unicode-bidi: bidi-override } w { display: table-row }"
            + " c { display: table-cell }"
    }).page();
    assert.equal(writing.visual(page), "ab!");
});

suite.test("text-orientation", "has no effect in horizontal typographic modes", (runner) => {
    for (const mode of ["horizontal-tb", "sideways-rl", "sideways-lr"]) {
        const page = vertical.cjk(runner, "<p>\u6C34</p>", "r { writing-mode: " + mode + "; text-orientation: upright }");
        assert.equal(vertical.turned(vertical.glyph(page, "\u6C34")), mode !== "horizontal-tb", mode);
    }
});

suite.test("text-orientation", "mixed follows the vertical orientation of each character", (runner) => {
    const page = vertical.cjk(runner, "<p>\u6C34a\u00A7</p>", "r { writing-mode: vertical-rl }");
    assert.equal(vertical.turned(vertical.glyph(page, "\u6C34")), false, "Han is upright");
    assert.equal(vertical.turned(vertical.glyph(page, "a")), true, "Latin is sideways");
    assert.equal(vertical.turned(vertical.glyph(page, "\u00A7")), false, "orientation U is upright");
    const sideways = vertical.cjk(runner, "<p>\u6C34</p>", "r { writing-mode: vertical-rl; text-orientation: sideways }");
    assert.equal(vertical.turned(vertical.glyph(sideways, "\u6C34")), true, "sideways turns Han too");
});

suite.test("text-orientation", "upright treats right to left characters as left to right", (runner) => {
    const page = writing.hebrew(runner, HEBREW, "r { writing-mode: vertical-rl; text-orientation: upright } p { display: block; height: 100px }");
    assert.equal(writing.glyphs(page).slice().sort((a, b) => a.y - b.y).map((glyph) => glyph.text).join(""), HEBREW);
});

suite.test(["text-orientation", "direction"], "upright changes only the used direction, which rtl descendants still inherit", (runner) => {
    const page = runner.render({
        xml: "<r><a>cd</a></r>",
        css: "r { writing-mode: vertical-rl; text-orientation: upright; direction: rtl; height: 300px }"
            + " a { display: block; writing-mode: horizontal-tb; width: 100px }"
    }).page();
    const line = page.find("cd");
    Expect.near(line.end, 400, "aligned to the right, the computed direction being rtl");
});

suite.test("writing-mode", "sideways-lr turns text the other way from vertical-rl", (runner) => {
    const turn = (mode) => Math.sign(writing.glyphs(writing.page(runner, "<p>a</p>", "writing-mode: " + mode + "; height: 100px"))[0].matrix[1]);
    assert.equal(turn("sideways-lr"), -turn("sideways-rl"));
    assert.equal(turn("vertical-rl"), turn("sideways-rl"));
    assert.equal(turn("vertical-lr"), turn("sideways-rl"), "vertical-lr has its line over side on the right");
});

suite.test("writing-mode", "a box with its own writing mode is a block formatting context", (runner) => {
    const page = runner.render({
        xml: "<r><p><a/></p></r>",
        css: "r { writing-mode: vertical-rl; height: 100px } p { display: block; writing-mode: vertical-lr; background: blue }"
            + " a { display: block; margin-left: 20px; width: 50px; height: 40px }"
    }).page();
    Expect.box(page.box("#0000ff"), { width: 70 }, "the child margin stays inside");
});

suite.test("writing-mode", "maps margins to the block and inline axes of the containing block", (runner) => {
    const boxes = vertical.red(runner, "<r><a/><a/></r>",
        "r { writing-mode: vertical-rl; height: 600px } a { display: block; width: 50px; height: 80px; margin: 0 30px 0 20px; background: red }");
    Expect.box(boxes[0], { x: 320, y: 0 }, "block start margin is the right one");
    Expect.box(boxes[1], { x: 240 }, "block start and end margins collapse");
    const percent = vertical.red(runner, "<r><a/></r>",
        "r { writing-mode: vertical-rl; height: 600px } a { display: block; width: 50px; height: 80px; margin-top: 10%; background: red }");
    Expect.box(percent[0], { y: 60 }, "percentages refer to the inline size");
    const centred = vertical.red(runner, "<r><a/></r>",
        "r { writing-mode: vertical-rl; height: 600px } a { display: block; width: 50px; height: 100px; margin: auto 0; background: red }");
    Expect.box(centred[0], { y: 250 }, "auto margins centre in the inline axis");
});

suite.test("writing-mode", "interprets left and right of floats as line-left and line-right", (runner) => {
    const float = (mode, side) => vertical.red(runner, "<r><a/></r>",
        "r { writing-mode: " + mode + "; width: 400px; height: 600px } a { float: " + side + "; width: 20px; height: 20px; background: red }")[0];
    Expect.box(float("vertical-rl", "left"), { x: 380, y: 0 }, "vertical-rl left is the top");
    Expect.box(float("vertical-rl", "right"), { x: 380, y: 580 }, "vertical-rl right is the bottom");
    Expect.box(float("vertical-lr", "left"), { x: 0, y: 0 }, "vertical-lr left is the top");
    Expect.box(float("sideways-lr", "left"), { x: 0, y: 580 }, "sideways-lr left is the bottom");
});

suite.test("writing-mode", "orders table rows and columns, spacing and captions by the writing mode", (runner) => {
    const page = runner.render({
        xml: "<r><t><h>cap</h><w><c/><c/></w><w><c/><c/></w></t></r>",
        css: "r { writing-mode: vertical-rl; height: 600px } t { display: table; border-spacing: 10px 30px } h { display: table-caption }"
            + " w { display: table-row } c { display: table-cell; width: 40px; height: 50px; background: red }"
    }).page();
    const cells = page.boxes("#ff0000");
    Expect.near(cells[1].y0 - cells[0].y0, 60, "the first spacing value separates columns");
    Expect.near(cells[0].x0 - cells[2].x0, 70, "the second spacing value separates rows, right to left");
    assert.ok(writing.glyphs(page)[0].x > cells[0].x1 - 1, "a top caption is on the block start side");
});

suite.test("writing-mode", "leaves physical properties alone", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "r { writing-mode: vertical-rl; height: 600px } a { display: block; margin-right: 100px; width: 40px; height: 40px; background: blue;"
            + " box-shadow: 10px 20px red }"
    }).page();
    const box = page.box("#0000ff");
    Expect.box(page.box("#ff0000"), { y: box.y0 + 20 }, "shadow offsets are physical");
});

suite.test("writing-mode", "sizes an orthogonal flow by its content within the containing block", (runner) => {
    const size = (content) => runner.render({
        xml: "<r><q><p>" + content + "</p></q></r>",
        css: "q { display: block; height: 60px } p { display: block; writing-mode: vertical-rl; background: red }"
    }).page().box("#ff0000");
    Expect.box(size("abc"), { width: 20, height: 36 }, "shrinks to fit");
    Expect.box(size("aaaa bbbb"), { width: 40, height: 60 }, "wraps at the containing block size");
    const centred = vertical.red(runner, "<r><p>abc</p></r>",
        "p { display: block; writing-mode: vertical-rl; width: 20px; margin: 0 auto; background: red }");
    Expect.box(centred[0], { x: 190 }, "auto margins follow the containing block");
});

suite.test(["writing-mode", "direction"], "of the root sets the page progression", (runner) => {
    for (const [css, left] of [["writing-mode: horizontal-tb", false], ["direction: rtl", true], ["writing-mode: vertical-rl", true],
        ["writing-mode: sideways-rl", true], ["writing-mode: vertical-lr", false], ["writing-mode: sideways-lr", false],
        ["writing-mode: vertical-lr; direction: rtl", false]]) {
        const page = runner.render({
            xml: "<r><a/></r>", css: "@page :left { margin-top: 50px } r { " + css + " } a { display: block; width: 20px; height: 20px;"
                + " background: red }"
        }).page();
        assert.equal(page.box("#ff0000").y0 > 25, left, css);
    }
});

suite.test("writing-mode", "maps the SVG 1.1 presentation attribute values", (runner) => {
    for (const [value, down] of [["tb", true], ["tb-rl", true], ["lr", false], ["lr-tb", false], ["rl", false], ["rl-tb", false]]) {
        const page = runner.render({
            xml: "<r><a/></r>", css: "a { display: block; content: url(\"text.svg\") }",
            files: {
                "text.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"100\"><text x=\"50\" y=\"20\" font-size=\"10\""
                    + " writing-mode=\"" + value + "\">ab</text></svg>"
            }
        }).page();
        const first = vertical.glyph(page, "a");
        const second = vertical.glyph(page, "b");
        assert.equal(Math.abs(second.y - first.y) > Math.abs(second.x - first.x), down, value);
    }
});

suite.test("text-combine-upright", "has no effect in horizontal writing", (runner) => {
    const page = writing.page(runner, "<p>12</p>", "text-combine-upright: all");
    Expect.near(vertical.glyph(page, "2").x - vertical.glyph(page, "1").x, 12, "normal advance");
});

suite.test("text-combine-upright", "takes one em of the line, whatever it holds", (runner) => {
    for (const content of ["12", "1234", " 12 ", "1\n2"]) {
        const page = writing.page(runner, "<p>x<a>" + content + "</a>y</p>", "writing-mode: vertical-rl; height: 300px }"
            + " a { text-combine-upright: all");
        Expect.near(vertical.glyph(page, "y").y - vertical.glyph(page, "x").y, 32, "x is 12px and the composition 20px for " + content, 0.5);
    }
    const spaced = writing.page(runner, "<p><a>12</a></p>", "writing-mode: vertical-rl; height: 300px } a { text-combine-upright: all;"
        + " letter-spacing: 8px");
    const plain = writing.page(runner, "<p><a>12</a></p>", "writing-mode: vertical-rl; height: 300px } a { text-combine-upright: all");
    Expect.near(vertical.glyph(spaced, "2").x - vertical.glyph(spaced, "1").x, vertical.glyph(plain, "2").x - vertical.glyph(plain, "1").x,
        "letter-spacing is ignored inside");
});

suite.test("text-combine-upright", "does not combine part of a sequence cut by a box boundary", (runner) => {
    for (const value of ["digits 4", "all"]) {
        const page = (content) => writing.page(runner, "<p>" + content + "</p>", "writing-mode: vertical-rl; height: 300px } t { text-combine-upright: "
            + value);
        assert.equal(vertical.abreast(page("<t>12<s>34</s></t>"), "1", "2"), false, value + " cut inside: first pair");
        assert.equal(vertical.abreast(page("<t>12<s>34</s></t>"), "3", "4"), false, value + " cut inside: second pair");
        for (const content of ["12<t><s>34</s></t>", "12<t><s></s>34</t>", "12<t>34<s></s></t>"]) {
            assert.equal(vertical.abreast(page(content), "3", "4"), true, value + " " + content);
        }
    }
});

suite.test("text-combine-upright", "digits takes each maximal run by itself", (runner) => {
    const page = writing.page(runner, "<p>10,789</p>", "writing-mode: vertical-rl; height: 300px; text-combine-upright: digits 2");
    assert.equal(vertical.abreast(page, "1", "0"), true, "the short run combines");
    assert.equal(vertical.abreast(page, "7", "8"), false, "the long run does not");
});

suite.test("text-combine-upright", "converts full-width characters before compressing", (runner) => {
    const render = (content) => writing.glyphs(vertical.cjk(runner, "<p><a>" + content + "</a></p>",
        "r { writing-mode: vertical-rl } a { text-combine-upright: all }"));
    const narrow = render("12");
    const wide = render("\uFF11\uFF12");
    Expect.near(wide[0].x, narrow[0].x, "first glyph", 0.5);
    Expect.near(wide[1].x, narrow[1].x, "second glyph", 0.5);
});

suite.test(["text-combine-upright", "text-transform"], "leaves combined digits and widens the others", (runner) => {
    const page = vertical.cjk(runner, "<p>2\u670823</p>",
        "r { writing-mode: vertical-rl; text-combine-upright: digits 2; text-transform: full-width }");
    const texts = writing.glyphs(page).map((glyph) => glyph.text);
    assert.ok(texts.includes("\uFF12"), "a single digit is made full-width");
    assert.ok(texts.includes("3"), "a combined pair is not transformed");
});

suite.test("writing-mode", "sets the direction blocks progress", (runner) => {
    for (const [mode, first, second] of [["horizontal-tb", [0, 0], [0, 80]], ["vertical-rl", [350, 0], [300, 0]], ["vertical-lr", [0, 0], [50, 0]],
        ["sideways-rl", [350, 0], [300, 0]], ["sideways-lr", [0, 520], [50, 520]]]) {
        const boxes = writing.block(runner, mode);
        Expect.box(boxes[0], { x: first[0], y: first[1] }, mode + " first");
        Expect.box(boxes[1], { x: second[0], y: second[1] }, mode + " second");
    }
});

suite.test("writing-mode", "sets the direction lines run", (runner) => {
    const step = (mode) => {
        const glyphs = writing.glyphs(writing.page(runner, "<p>ab</p>", "writing-mode: " + mode + "; width: 100px; height: 100px"));
        return [Math.sign(Math.round(glyphs[1].x - glyphs[0].x)), Math.sign(Math.round(glyphs[1].y - glyphs[0].y))];
    };
    assert.deepEqual(step("horizontal-tb"), [1, 0], "horizontal");
    assert.deepEqual(step("vertical-rl"), [0, 1], "downward");
    assert.deepEqual(step("sideways-lr"), [0, -1], "upward");
});

suite.test("direction", "sets the inline base direction", (runner) => {
    Expect.near(writing.page(runner, "<p>abc</p>", "direction: rtl").find("abc").end, 400, "rtl starts at the right");
    Expect.near(writing.page(runner, "<p>abc</p>", "direction: ltr").find("abc").x, 0, "ltr");
    assert.equal(writing.visual(writing.page(runner, "<p>ab !</p>", "direction: rtl")).replace(/ /g, ""), "!ab", "a neutral takes the base direction");
    Expect.near(writing.page(runner, "<p>abc</p>", "direction: rtl; direction: up").find("abc").end, 400, "invalid value");
});

suite.test("unicode-bidi", "normal reorders by character direction", (runner) => {
    const page = writing.hebrew(runner, HEBREW, "p { display: block }");
    assert.equal(writing.glyphs(page).length, 3, "three characters");
    assert.equal(writing.visual(page), "\u05D2\u05D1\u05D0", "right to left characters run right to left");
});

suite.test("direction", "is inherited", (runner) => {
    const page = runner.render({ xml: "<r><p>abc</p></r>", css: "r { direction: rtl } p { display: block }" }).page();
    Expect.near(page.find("abc").end, 400, "from the parent");
});

suite.test("unicode-bidi", "applies overrides and plaintext to the content of a block", (runner) => {
    const block = (css, content) => writing.visual(writing.hebrew(runner, content, "p { display: block; " + css + " }"));
    assert.equal(block("direction: rtl; unicode-bidi: bidi-override", "abc"), "cba", "bidi-override");
    assert.equal(block("direction: rtl; unicode-bidi: isolate-override", "abc"), "cba", "isolate-override");
    assert.equal(block("unicode-bidi: plaintext", HEBREW + " !"), "!\u05D2\u05D1\u05D0", "the content gives the paragraph direction");
    assert.equal(block("unicode-bidi: normal", HEBREW + " !"), "\u05D2\u05D1\u05D0!", "direction gives the paragraph direction");
});

suite.test("unicode-bidi", "overrides and isolates", (runner) => {
    const inline = (css, content) => writing.visual(writing.hebrew(runner, content, "p { display: block } a { " + css + " }"));
    assert.equal(inline("direction: rtl; unicode-bidi: bidi-override", "<a>abc</a>"), "cba", "bidi-override");
    assert.equal(inline("direction: rtl; unicode-bidi: isolate-override", "<a>abc</a>"), "cba", "isolate-override");
    assert.equal(inline("direction: rtl; unicode-bidi: normal", "<a>abc</a>"), "abc", "normal ignores direction on an inline");
    // Isolated, the right to left run does not pull the following number into it.
    assert.equal(inline("unicode-bidi: isolate", "<a>" + HEBREW + "</a> 12"), "\u05D2\u05D1\u05D012", "isolate");
    assert.equal(inline("unicode-bidi: normal", "<a>" + HEBREW + "</a> 12"), "12\u05D2\u05D1\u05D0", "normal");
    assert.equal(inline("unicode-bidi: plaintext", "<a>" + HEBREW + " !</a>"), "!\u05D2\u05D1\u05D0", "plaintext takes the direction of the content");
    assert.equal(inline("direction: rtl; unicode-bidi: embed", "<a>ab !</a>"), "!ab", "embed");
});

suite.test("text-orientation", "turns characters in vertical lines", (runner) => {
    const turned = (value) => {
        const glyph = writing.glyphs(writing.page(runner, "<p>a</p>", "writing-mode: vertical-rl; height: 100px; text-orientation: " + value))[0];
        return Math.abs(glyph.matrix[1]) > Math.abs(glyph.matrix[0]);
    };
    assert.equal(turned("mixed"), true, "mixed turns Latin sideways");
    assert.equal(turned("sideways"), true, "sideways");
    assert.equal(turned("upright"), false, "upright");
});

suite.test("text-combine-upright", "sets several characters across one vertical em", (runner) => {
    const render = (value) => writing.glyphs(writing.page(runner, "<p>x<a>12</a></p>", "writing-mode: vertical-rl; height: 200px; text-combine-upright: "
        + value));
    const combined = render("all").filter((glyph) => glyph.text !== "x");
    Expect.near(combined[0].y, combined[1].y, "side by side", 0.5);
    assert.ok(combined[1].x > combined[0].x, "left to right");
    assert.ok(combined[1].x + combined[1].width - combined[0].x <= 20.5, "within one em");
    const separate = render("none").filter((glyph) => glyph.text !== "x");
    assert.ok(Math.abs(separate[0].y - separate[1].y) > 5, "none");
});

suite.test("text-combine-upright", "digits combines only short runs of digits", (runner) => {
    const across = (value, content) => {
        const glyphs = writing.glyphs(writing.page(runner, "<p>" + content + "</p>", "writing-mode: vertical-rl; height: 200px; text-combine-upright: "
            + value)).filter((glyph) => glyph.text !== "x");
        return Math.abs(glyphs[0].y - glyphs[1].y) < 0.5;
    };
    assert.equal(across("digits", "x12x"), true, "two by default");
    assert.equal(across("digits", "x123x"), false, "a longer run stays");
    assert.equal(across("digits 4", "x1234x"), true, "four");
    assert.equal(across("digits 3", "x1234x"), false, "longer than three");
    assert.equal(across("digits", "xabx"), false, "letters are not digits");
    assert.equal(across("digits 5", "x12x"), false, "above the range");
    assert.equal(across("digits 1", "x12x"), false, "below the range");
});

suite.test("text-combine-upright", "compresses the composition into one em", (runner) => {
    const page = writing.page(runner, "<p><a>abcd</a>x</p>", "writing-mode: vertical-rl; height: 200px; text-combine-upright: all");
    const glyphs = writing.glyphs(page).filter((glyph) => glyph.text !== "x");
    assert.equal(glyphs.length, 4);
    assert.ok(Math.max(...glyphs.map((glyph) => glyph.x + glyph.width)) - Math.min(...glyphs.map((glyph) => glyph.x)) <= 20.5, "compressed");
});

suite.test("text-orientation", "upright uses the left to right direction", (runner) => {
    const glyphs = writing.glyphs(writing.page(runner, "<p>abc</p>", "writing-mode: vertical-rl; height: 100px; direction: rtl; text-orientation: upright"));
    assert.equal(glyphs.slice().sort((a, b) => a.y - b.y).map((glyph) => glyph.text).join(""), "abc");
});

suite.test("writing-mode", "makes an inline box with another writing mode an inline block", (runner) => {
    const page = runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p { display: block } a { writing-mode: vertical-rl; width: 60px; height: 40px; background: red }"
    }).page();
    Expect.box(page.box("#ff0000"), { width: 60, height: 40 }, "takes the size properties");
});

suite.test("writing-mode", "does not rotate replaced content", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>", css: "r { writing-mode: vertical-rl; width: 100px; height: 100px } a { display: block; content: url(\"image.svg\") }",
        files: {
            "image.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"10\"><rect width=\"20\" height=\"10\" fill=\"#ff0000\"/></svg>"
        }
    }).page();
    Expect.box(page.box("#ff0000"), { width: 20, height: 10 }, "stays upright");
});

suite.test("direction", "orders the columns of a table", (runner) => {
    const page = runner.render({
        xml: "<r><t><w><c>a</c><c>b</c></w></t></r>",
        css: "t { display: table; direction: rtl } w { display: table-row } c { display: table-cell; width: 50px }"
    }).page();
    assert.ok(page.find("a").x > page.find("b").x, "the first column is on the right");
});

suite.test("writing-mode", "ignores an invalid value", (runner) => {
    const boxes = writing.block(runner, "vertical-rl; writing-mode: upward");
    Expect.box(boxes[1], { x: 300, y: 0 }, "the earlier declaration stays");
});

suite.test(["writing-mode", "direction"], "place the block and inline starts as the table of abstract mappings says", (runner) => {
    const corners = [["horizontal-tb", [0, 0], [350, 0]], ["vertical-rl", [350, 0], [350, 520]], ["sideways-rl", [350, 0], [350, 520]],
        ["vertical-lr", [0, 0], [0, 520]], ["sideways-lr", [0, 520], [0, 0]]];
    for (const [mode, ...starts] of corners) {
        for (const [index, direction] of ["ltr", "rtl"].entries()) {
            const box = vertical.red(runner, "<r><a/></r>", "r { writing-mode: " + mode + "; direction: " + direction
                + "; width: 400px; height: 600px } a { display: block; width: 50px; height: 80px; background: red }")[0];
            Expect.box(box, { x: starts[index][0], y: starts[index][1] }, mode + " " + direction);
        }
    }
});

suite.test("writing-mode", "takes percentages of padding from the inline size and line heights in the block axis", (runner) => {
    const padded = vertical.red(runner, "<r><a/></r>",
        "r { writing-mode: vertical-rl; height: 600px } a { display: block; width: 0; height: 0; padding-left: 10%; background: red }");
    Expect.box(padded[0], { width: 60 }, "10% of the 600px inline size");
    const page = writing.page(runner, "<p>aa bb</p>", "writing-mode: vertical-rl; height: 30px; line-height: 40px");
    Expect.near(page.find("a").x - page.find("b").x, 40, "lines are 40px apart across the page");
});

suite.test("writing-mode", "takes text alignment from the line-left side and underlines from the line-under side", (runner) => {
    for (const [mode, fromTop] of [["vertical-rl", true], ["vertical-lr", true], ["sideways-lr", false]]) {
        const page = writing.page(runner, "<p>ab</p>", "writing-mode: " + mode + "; height: 100px; text-align: left");
        const first = writing.glyphs(page)[0];
        assert.equal(first.y < 50, fromTop, mode + " text-align left");
    }
    for (const [mode, under] of [["vertical-rl", -1], ["sideways-lr", 1]]) {
        const lined = (line) => {
            const page = writing.page(runner, "<p>ab</p>", "writing-mode: " + mode + "; height: 100px; text-decoration: " + line + " red");
            const bar = page.ink("#ff0000");
            return Math.sign((bar.x0 + bar.x1) / 2 - writing.glyphs(page)[0].x);
        };
        assert.equal(lined("underline"), under, mode + " underline");
        assert.equal(lined("overline"), -under, mode + " overline");
    }
});

suite.test("writing-mode", "collapses the margins of orthogonal flows in the containing block's direction", (runner) => {
    const boxes = vertical.red(runner, "<r><p>ab</p><p>ab</p></r>",
        "p { display: block; writing-mode: vertical-rl; width: 20px; margin: 30px 0; background: red }");
    Expect.near(boxes[1].y0 - boxes[0].y1, 30, "the vertical margins collapse");
});

suite.test("writing-mode", "falls back to the containing block's maximum size for an indefinite inline size", (runner) => {
    const boxes = vertical.red(runner, "<r><q><p>aaaa bbbb</p></q></r>",
        "q { display: block; max-height: 100px } p { display: block; writing-mode: vertical-rl; background: red }");
    Expect.box(boxes[0], { width: 40, height: 100 }, "two lines within 100px");
});

suite.test(["writing-mode", "column-width"], "wraps an overflowing orthogonal block into columns", (runner) => {
    // 25 lines of 20px do not fit the 400px of block space, so a second column follows below a 1em gap.
    const boxes = vertical.red(runner, "<r><q><p>" + "aaaa ".repeat(25) + "</p></q></r>",
        "q { display: block; height: 60px } p { display: block; writing-mode: vertical-rl; background: red }");
    const bottom = Math.max(...boxes.map((box) => box.y1));
    Expect.near(bottom, 140, "two columns of 60px and a gap");
    Expect.near(Math.max(...boxes.map((box) => box.x1)) - Math.min(...boxes.map((box) => box.x0)), 400, "columns fill the width");
});

suite.test("glyph-orientation-vertical", "is an alias of text-orientation",(runner) => {
    const turned = (value) => {
        const glyph = writing.glyphs(writing.page(runner, "<p>a</p>", "writing-mode: vertical-rl; height: 100px; glyph-orientation-vertical: " + value))[0];
        return Math.abs(glyph.matrix[1]) > Math.abs(glyph.matrix[0]);
    };
    for (const [value, expected] of [["auto", true], ["0deg", false], ["0", false], ["90deg", true], ["90", true], ["0; glyph-orientation-vertical: 180deg", false],
        ["0; glyph-orientation-vertical: 270deg", false], ["0; glyph-orientation-vertical: 1.5708rad", false],
        ["0; glyph-orientation-horizontal: 90deg", false], ["0; glyph-orientation-vertical: mixed", false]]) {
        assert.equal(turned(value), expected, value);
    }
});

suite.test(["direction", "unicode-bidi"], "lay out the XML example of section 2.3", (runner) => {
    const xml = "<r><section dir=\"rtl\"><para>\u05D0 \u05D1 abc \u05D2 \u05D3</para>"
        + "<para>\u05D4 <emphasis>\u05D5</emphasis> \u05D6</para></section><section dir=\"ltr\"><para>de fg hi \u05D7 \u05D8</para>"
        + "<para>jk lm no</para><para>pq <quote dir=\"rtl\">\u05DE st \u05E0</quote></para></section></r>";
    const page = runner.render({
        xml, css: (folder) => "@font-face { font-family: Hebrew; src: url(\"" + CaseRunner.fontUrl(folder, "NotoSansHebrew-Regular.ttf")
            + "\") } r { font-family: Mono, Hebrew } [dir=rtl] { direction: rtl; unicode-bidi: isolate } "
            + "[dir=ltr] { direction: ltr; unicode-bidi: isolate } section, para { display: block }"
    }).page();
    const lines = page.lines().map((line) => line.glyphs.map((glyph) => glyph.text).join("").replace(/ /g, ""));
    assert.deepEqual(lines, ["\u05D3\u05D2abc\u05D1\u05D0", "\u05D6\u05D5\u05D4", "defghi\u05D8\u05D7", "jklmno", "pq\u05E0st\u05DE"]);
    Expect.near(page.find("abc").x > 200 ? 1 : 0, 1, "the right to left section starts at the right");
});

suite.test("unicode-bidi", "honors bidi control codes written in the source", (runner) => {
    assert.equal(writing.visual(writing.page(runner, "<p>\u202Eabc\u202C</p>", "")).replace(/[\u202C\u202E]/g, ""), "cba");
});

suite.test("text-combine-upright", "sets the numbers of the Japanese date example upright", (runner) => {
    const page = vertical.cjk(runner, "<p>\u5E73\u621020\u5E744\u670816\u65E5\u306B</p>",
        "r { writing-mode: vertical-rl } p { text-combine-upright: digits 2 }");
    assert.equal(vertical.abreast(page, "2", "0"), true, "20");
    assert.equal(vertical.abreast(page, "1", "6"), true, "16");
    assert.equal(vertical.turned(vertical.glyph(page, "4")), false, "a single digit");
});

suite.test(["text-combine-upright", "text-transform"], "widens a run that is too long to combine", (runner) => {
    const page = vertical.cjk(runner, "<p>2010\u5E74</p>",
        "r { writing-mode: vertical-rl; text-combine-upright: digits 2; text-transform: full-width }");
    const texts = writing.glyphs(page).map((glyph) => glyph.text).join("");
    assert.equal(texts, "\uFF12\uFF10\uFF11\uFF10\u5E74");
});

suite.test("text-combine-upright", "centres the composition in the line", (runner) => {
    const page = writing.page(runner, "<p><a>1</a></p>", "writing-mode: vertical-rl; height: 100px } a { text-combine-upright: all");
    const digit = writing.glyphs(page)[0];
    Expect.near(digit.x + digit.width / 2, 390, "middle of the 20px line at the right edge", 0.5);
});

suite.test("writing-mode", "aligns atomic inlines on the central baseline in vertical lines", (runner) => {
    const boxes = vertical.red(runner, "<r><p>a<i/></p></r>",
        "r { writing-mode: vertical-rl; height: 300px; line-height: 40px } p { display: block }"
        + " i { display: inline-block; width: 10px; height: 10px; background: red }");
    Expect.near((boxes[0].x0 + boxes[0].x1) / 2, 380, "centred in the 40px line");
});
