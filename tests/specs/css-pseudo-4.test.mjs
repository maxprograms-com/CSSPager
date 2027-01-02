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

class Parts {
    page(runner, css, xml = "<r><p>abcd efgh</p></r>") {
        return runner.render({ xml, css: "p { display: block; margin: 0 } " + css }).page();
    }

    red(page) {
        return page.glyphs("#ff0000").map((glyph) => glyph.text).join("").trim();
    }

    nothing(runner, selector) {
        // A selector that selects nothing must still be accepted in a list.
        const page = this.page(runner, "p" + selector + ", p::before { content: \"b\"; color: red } p" + selector + " { color: blue; background: blue }");
        assert.equal(this.red(page), "b", selector + " is valid");
        assert.equal(page.fills("#0000ff").length + page.glyphs("#0000ff").length, 0, selector + " paints nothing");
    }
}

const suite = new SpecSuite("css-pseudo-4");
const parts = new Parts();

suite.test("::before", "generates content before the children", (runner) => {
    assert.equal(parts.page(runner, "p::before { content: \"<\" }").strings()[0], "<abcd efgh");
    assert.equal(parts.page(runner, "p::before { color: red }").strings()[0], "abcd efgh", "no content, no box");
    assert.equal(parts.red(parts.page(runner, "p { color: red } p::before { content: \"x\" }")), "xabcd efgh", "inherits from its element");
});

suite.test("::after", "generates content after the children", (runner) => {
    assert.equal(parts.page(runner, "p::after { content: \">\" }").strings()[0], "abcd efgh>");
});

suite.test(["::before", "::after"], "keep the legacy single colon form and first-letter reaches generated content", (runner) => {
    assert.equal(parts.page(runner, "p:before { content: \"<\" } p:after { content: \">\" }").strings()[0], "<abcd efgh>");
    assert.equal(parts.red(parts.page(runner, "p::before { content: \"Q\" } p::first-letter { color: red }")), "Q");
    assert.equal(parts.red(parts.page(runner, "p:first-letter { color: red }")), "a", "single colon");
    assert.equal(parts.red(parts.page(runner, "p:first-line { color: red } p { width: 60px }")), "abcd", "single colon");
});

suite.test("::first-line", "takes only the properties that apply to it", (runner) => {
    const page = parts.page(runner, "p { width: 60px } p::first-line { margin-left: 30px; display: none; letter-spacing: 2px }");
    assert.equal(page.strings()[0].replace(/ /g, ""), "abcd", "display is ignored");
    Expect.near(page.glyphs()[0].x, 0, "margin is ignored");
    Expect.near(page.glyphs()[1].x, 14, "letter-spacing applies");
});

suite.test("::marker", "styles the marker of a list item", (runner) => {
    const page = parts.page(runner, "p { display: list-item; margin-left: 100px } p::marker { content: \"*\"; color: red }");
    assert.equal(parts.red(page), "*");
});

suite.test("::before::marker", "styles the marker of a list item pseudo-element", (runner) => {
    const page = parts.page(runner, "p { margin-left: 100px } p::before { display: list-item; content: \"x\" } p::before::marker { content: \"*\"; color: red }");
    assert.equal(parts.red(page), "*");
});

suite.test("::after::marker", "styles the marker of an ::after list item", (runner) => {
    const page = parts.page(runner, "p { margin-left: 100px } p::after { display: list-item; content: \"x\" } p::after::marker { content: \"*\"; color: red }");
    assert.equal(parts.red(page), "*");
});

suite.test("::first-line", "styles the first formatted line", (runner) => {
    assert.equal(parts.red(parts.page(runner, "p { width: 60px } p::first-line { color: red }")), "abcd");
});

suite.test("::first-letter", "styles the first letter with its punctuation", (runner) => {
    assert.equal(parts.red(parts.page(runner, "p::first-letter { color: red }")), "a");
    assert.equal(parts.red(parts.page(runner, "p::first-letter { color: red }", "<r><p>\"ab</p></r>")), "\"a", "leading punctuation");
    assert.equal(parts.red(parts.page(runner, "p::first-letter { color: red }", "<r><p>(a). b</p></r>")), "(a).", "trailing punctuation");
    Expect.near(parts.page(runner, "p::first-letter { font-size: 40px }").find("a").size, 40, "size");
});

suite.test("::first-letter", "takes a letter, number or symbol with the punctuation the pattern allows", (runner) => {
    const letter = (text, attributes = "") => parts.red(parts.page(runner, "p::first-letter { color: red }",
        "<r><p" + attributes + ">" + text + "</p></r>")).replace(/ /g, "");
    assert.equal(letter("67 million"), "6", "number");
    assert.equal(letter("$ab"), "$", "symbol");
    assert.equal(letter("\" ab"), "\"a", "space after leading punctuation");
    assert.equal(letter("a-b"), "a", "a following dash is left out");
    assert.equal(letter("a(b)"), "a", "following opening punctuation is left out");
    assert.equal(letter("e\u0301a"), "e\u0301", "a combining mark stays with its letter");
    assert.equal(letter("ijs", " xml:lang=\"nl\""), "ij", "Dutch digraph");
});

suite.test("::first-line", "finds the first formatted line inside block children", (runner) => {
    const page = parts.page(runner, "g, p { display: block } g::first-line { color: red }", "<r><g><p>ab</p><p>cd</p></g></r>");
    assert.equal(parts.red(page), "ab");
    const upper = parts.page(runner, "p { width: 60px } p::first-line { text-transform: uppercase }");
    assert.deepEqual(upper.strings(), ["ABCD", "efgh"], "typesetting properties apply");
    assert.equal(parts.red(parts.page(runner, "n::first-line { color: red }", "<r><p><n>ab</n></p></r>")), "", "not on an inline box");
});

suite.test(["::first-line", "::first-letter"], "find nothing on an empty first line or behind other content", (runner) => {
    const empty = "p { white-space: pre-line } p::first-letter { color: red } p::first-line { color: red }";
    assert.equal(parts.red(parts.page(runner, empty, "<r><p>\nab</p></r>")), "", "empty first line");
    const behind = parts.page(runner, "i { display: inline-block; width: 12px; height: 10px } p::first-letter { color: red }", "<r><p><i/>ab</p></r>");
    assert.equal(parts.red(behind), "", "preceded by an inline block");
    const inside = parts.page(runner, "g { display: block } n { display: inline-block } g::first-letter { color: red }",
        "<r><g><n>Hello</n> etc</g></r>");
    assert.equal(parts.red(inside), "", "the letter of an inline block is not the letter of its parent");
});

suite.test("::first-letter", "nests in the order of the elements and inherits from ::first-line", (runner) => {
    const nested = parts.page(runner, "g, p { display: block } g::first-letter { color: red } p::first-letter { color: blue }",
        "<r><g><p>ab</p></g></r>");
    Expect.color(nested.find("a").glyphs[0].color, "#0000ff", "the inner pseudo-element wins");
    const lined = parts.page(runner, "p::first-line { color: red } p::first-letter { font-size: 40px }");
    Expect.color(lined.find("a").glyphs[0].color, "#ff0000", "colour of the first line");
    const marker = parts.page(runner, "p { display: list-item; list-style-position: inside } p::marker { content: \"* \" } p::first-letter { color: red }");
    assert.equal(parts.red(marker), "a", "the marker is ignored");
});

suite.test("::first-letter", "keeps a fixed space before following punctuation but not a word separator", (runner) => {
    const letter = (text) => parts.red(parts.page(runner, "p::first-letter { color: red }", "<r><p>" + text + "</p></r>"));
    assert.equal(letter("a )x"), "a", "word separator");
    assert.equal(letter("a\u2009)x").replace(/\u2009/g, ""), "a)", "thin space");
});

suite.test("::first-letter", "takes margins and backgrounds like an inline box", (runner) => {
    const page = parts.page(runner, "p::first-letter { margin-left: 30px; background: blue }");
    Expect.near(page.find("a").x, 30, "margin");
    Expect.near(page.box("#0000ff").width, 12, "background");
});

suite.test("::first-line", "cannot turn the text and hands only inherited properties to children", (runner) => {
    const turned = parts.page(runner, "p::first-line { direction: rtl; writing-mode: vertical-rl }");
    Expect.near(turned.find("a").x, 0, "direction and writing mode are excluded");
    const child = parts.page(runner, "p::first-line { --c: red } n { color: var(--c, blue) }", "<r><p><n>ab</n></p></r>");
    Expect.color(child.find("a").glyphs[0].color, "#0000ff", "custom properties come from the element");
    const own = parts.page(runner, "p::first-line { color: red } n { color: blue }", "<r><p>x <n>ab</n></p></r>");
    Expect.color(own.find("a").glyphs[0].color, "#0000ff", "a child's own value wins");
    const tall = parts.page(runner, "p { width: 60px; background: blue } p::first-line { line-height: 40px }");
    Expect.near(tall.box("#0000ff").height, 60, "line-height changes the first line box");
});

suite.test(["::before", "::after"], "are fully styleable and ::marker::marker is invalid", (runner) => {
    const block = parts.page(runner, "p::before { content: \"x\"; display: block }");
    assert.deepEqual(block.strings(), ["x", "abcd efgh"], "a block of its own");
    const invalid = parts.page(runner, "p::marker::marker, p { color: red }");
    assert.equal(parts.red(invalid), "", "the whole selector list is dropped");
});

suite.test("::first-line", "applies colour, background, decoration and spacing", (runner) => {
    const page = parts.page(runner, "p { width: 60px } p::first-line { color: red; background: blue; word-spacing: 5px }");
    assert.equal(parts.red(page), "abcd");
    Expect.near(page.box("#0000ff").height, 20, "background of the first line only");
    const lined = parts.page(runner, "p { width: 60px } p::first-line { text-decoration: underline red }");
    const mark = lined.ink("#ff0000");
    assert.ok(mark.x1 > 40 && mark.x1 < 52 && mark.y1 < 24, "underline under the first line only");
    const short = parts.page(runner, "p { width: 60px; background: blue } p::first-line { line-height: 10px }");
    Expect.near(short.box("#0000ff").height, 30, "line-height may also shrink the first line");
});

suite.test("::first-line", "skips floats and takes nothing from a table or an empty first block", (runner) => {
    const block = "g, p { display: block; margin: 0 } g::first-line { color: red } ";
    const floated = parts.page(runner, block + "f { float: right }", "<r><g><f>zz</f><p>ab</p><p>cd</p></g></r>");
    assert.equal(parts.red(floated), "ab", "first in-flow block child");
    const table = parts.page(runner, block + "t { display: table } c { display: table-cell }",
        "<r><g><t><c>ab</c></t><p>cd</p></g></r>");
    assert.equal(parts.red(table), "", "a table wrapper box has no first formatted line");
    const empty = parts.page(runner, block, "<r><g><p/><p>cd</p></g></r>");
    assert.equal(parts.red(empty), "", "no line in the first in-flow block child");
});

suite.test("::first-letter", "takes text from the first formatted line only", (runner) => {
    const block = "g { display: block } g::first-letter { color: red } ";
    assert.equal(parts.red(parts.page(runner, block, "<r><g><p>ab</p></g></r>")), "a", "letter of a block child");
    const table = parts.page(runner, block + "t { display: table } c { display: table-cell }",
        "<r><g><t><c>ab</c></t></g></r>");
    assert.equal(parts.red(table), "", "a table wrapper box has no first letter");
    const before = parts.page(runner, "p::before { content: \"Note: \" } p::first-letter { color: red }");
    assert.equal(parts.red(before), "N", "generated content counts");
    const after = parts.page(runner, "p::after { content: \"Z\" } p::first-letter { color: red }", "<r><p/></r>");
    assert.equal(parts.red(after), "Z", "::after content of an empty element");
    const wrapped = parts.page(runner, "p { width: 12px; overflow-wrap: anywhere } p::first-letter { color: red }",
        "<r><p>\"ab</p></r>");
    assert.equal(wrapped.find("\"").y < wrapped.find("a").y, true, "the quote and the letter wrap apart");
    Expect.color(wrapped.find("a").glyphs[0].color, "#000000", "wrapped text leaves the pseudo-element");
});

suite.test("::first-letter", "excludes the ideographic space and takes preceding punctuation runs", (runner) => {
    const letter = (text) => parts.red(parts.page(runner, "p::first-letter { color: red }", "<r><p>" + text + "</p></r>"));
    assert.equal(letter("\"\u2009(a").replace(/\u2009/g, ""), "\"(a", "punctuation and typographic space");
    assert.equal(letter("\"\u3000a").includes("\"") && letter("\"\u3000a").includes("a"), false, "U+3000 is not an intervening space");
    assert.equal(letter("-a"), "-a", "any punctuation may precede");
    assert.equal(letter("a\"b"), "a\"", "closing quote follows");
});

suite.test(["::first-letter", "::first-letter::prefix", "::first-letter::suffix"], "take box and font properties", (runner) => {
    const page = parts.page(runner, "p::first-letter { padding-left: 10px; border-left: 2px solid blue }");
    Expect.near(page.find("a").x, 12, "padding and border");
    const prefix = parts.page(runner, "p::first-letter::prefix { font-size: 40px; background: blue }", "<r><p>\"a</p></r>");
    Expect.near(prefix.box("#0000ff").width, 24, "the prefix alone");
    const suffix = parts.page(runner, "p::first-letter { color: blue } p::first-letter::suffix { color: red }", "<r><p>a.b</p></r>");
    assert.equal(parts.red(suffix), ".", "the suffix is nested inside the first letter");
    Expect.color(suffix.find("a").glyphs[0].color, "#0000ff", "the letter keeps its own colour");
});

suite.test(["::before", "::after"], "inherit inherited properties only and are suppressed on replaced elements", (runner) => {
    const page = parts.page(runner, "p { color: red; background: blue } p::before { content: \"x\" }");
    assert.equal(parts.red(page), "xabcd efgh");
    assert.equal(page.fills("#0000ff").length, 1, "the background is not inherited");
    const replaced = runner.render({
        xml: "<r><p>a<n/>b</p></r>",
        css: "p { display: block; margin: 0 } n { content: url(dot.png) } n::before { content: \"B\" } n::after { content: \"A\" }",
        files: { "dot.png": PngWriter.solid(10, 10, [0, 0, 0]) }
    }).page();
    assert.equal(replaced.images().length, 1, "the element is replaced");
    assert.equal(replaced.strings().join("").indexOf("B"), -1, "no ::before");
    assert.equal(replaced.strings().join("").indexOf("A"), -1, "no ::after");
    const none = parts.page(runner, "p::before { content: none; display: block; height: 30px }");
    Expect.near(none.find("a").y, parts.page(runner, "").find("a").y, "content none makes no box");
});

suite.test("::first-letter::prefix", "styles the punctuation before the first letter", (runner) => {
    assert.equal(parts.red(parts.page(runner, "p::first-letter::prefix { color: red }", "<r><p>\"a\"b</p></r>")), "\"");
});

suite.test("::first-letter::suffix", "styles the punctuation after the first letter", (runner) => {
    assert.equal(parts.red(parts.page(runner, "p::first-letter::suffix { color: red }", "<r><p>\"a)b</p></r>")), ")");
});

suite.test("::footnote-call", "styles the call left in the text", (runner) => {
    const page = parts.page(runner, "n { float: footnote } n::footnote-call { content: \"*\"; color: red }", "<r><p>ab<n>note</n></p></r>");
    assert.equal(parts.red(page), "*");
    assert.equal(page.strings()[0], "ab*");
});

suite.test("::footnote-marker", "styles the marker of the footnote body", (runner) => {
    const page = parts.page(runner, "n { float: footnote } n::footnote-marker { content: \"#\"; color: red }", "<r><p>ab<n>note</n></p></r>");
    assert.equal(parts.red(page), "#");
    assert.match(page.strings().pop(), /^#\s*note$/);
});

suite.test(["::selection", "::search-text", "::target-text", "::spelling-error", "::grammar-error", "::highlight()"],
    "select nothing, as a document has no highlighted ranges", (runner) => {
        for (const selector of ["::selection", "::search-text", "::target-text", "::spelling-error", "::grammar-error", "::highlight(mine)"]) {
            parts.nothing(runner, selector);
        }
    });

suite.test(["::placeholder", "::file-selector-button", "::details-content"], "select nothing, as XML has no such parts", (runner) => {
    for (const selector of ["::placeholder", "::file-selector-button", "::details-content"]) {
        parts.nothing(runner, selector);
    }
});

suite.test("::backdrop", "selects nothing outside a top layer", (runner) => {
    parts.nothing(runner, "::backdrop");
});

suite.test("::first-line", "nests in element order and hands its values to the part of a child on that line", (runner) => {
    const nested = parts.page(runner, "g, p { display: block } g::first-line { color: blue } p::first-line { color: red }",
        "<r><g><p>ab</p></g></r>");
    assert.equal(parts.red(nested), "ab", "the inner pseudo-element wins");
    const split = parts.page(runner, "p { width: 60px } p::first-line { color: red }", "<r><p>x <n>ab cd</n></p></r>");
    assert.equal(parts.red(split).replace(/ /g, ""), "xab", "only the fragment on the first line");
    const generated = parts.page(runner, "p { width: 60px } p::before { content: \"Q \" } p::first-line { color: red }");
    assert.equal(parts.red(generated).replace(/ /g, ""), "Q", "::before content is on the first line");
});

suite.test("::first-line", "applies font properties and leaves text orientation alone", (runner) => {
    const sized = parts.page(runner, "p { width: 120px } p::first-line { font-size: 40px }");
    Expect.near(sized.find("a").size, 40, "first line");
    Expect.near(sized.find("e").size, 20, "second line");
    const vertical = (css) => parts.page(runner, "p { writing-mode: vertical-rl } " + css).glyphs()[0];
    const plain = vertical("");
    const upright = vertical("p::first-line { text-orientation: upright }");
    Expect.near(upright.x, plain.x, "across");
    Expect.near(upright.y, plain.y, "and down");
});

suite.test("::first-line", "reaches the first column of a multi-column container", (runner) => {
    const page = parts.page(runner, "g { display: block; column-count: 2 } g::first-line { color: red }",
        "<r><g><p>ab</p><p>cd</p></g></r>");
    assert.equal(parts.red(page), "ab");
});

suite.test("::first-letter", "wraps text in a descendant and follows the content language", (runner) => {
    const letter = (css, xml) => parts.red(parts.page(runner, "p::first-letter { color: red } " + css, xml));
    assert.equal(letter("", "<r><p><n>ab</n></p></r>"), "a", "descendant");
    assert.equal(letter("", "<r><p xml:lang=\"en\">ijs</p></r>"), "i", "no digraph outside Dutch");
    const image = runner.render({
        xml: "<r><p><n/>ab</p></r>", files: { "dot.png": PngWriter.solid(10, 10, [0, 0, 0]) },
        css: "p { display: block; margin: 0 } p::first-letter { color: red } n { content: url(dot.png) }"
    }).page();
    assert.equal(parts.red(image), "", "preceded by an image");
});

suite.test("::nth-fragment()", "styles a fragment of a broken box", (runner) => {
    const page = runner.render({
        xml: "<r><p>aa bb cc</p></r>",
        css: "@page { size: 400px 20px } p { display: block; margin: 0; width: 30px; orphans: 1; widows: 1 } p::nth-fragment(2) { color: red }"
    });
    assert.equal(parts.red(page.page(2)), "bb", "second fragment");
    assert.equal(parts.red(page.page(1)), "", "first fragment");
    assert.equal(parts.red(page.page(3)), "", "third fragment");
});
