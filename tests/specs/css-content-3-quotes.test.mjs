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

const PAIRS = "r { quotes: \"<\" \">\" \"(\" \")\" } ";
const MARKS = "q::before { content: open-quote } q::after { content: close-quote } ";

class Marks {
    page(runner, css, xml) {
        return runner.render({ xml, css: "p { display: block; margin: 0 } " + css }).page();
    }

    lines(runner, css, xml) {
        return this.page(runner, css, xml).strings();
    }

    dots(page, text = ".") {
        return page.glyphs().filter((glyph) => glyph.text === text).map((glyph) => glyph.x).sort((a, b) => a - b);
    }

    places(actual, expected, message) {
        assert.equal(actual.length, expected.length, message + ": " + actual.join(" "));
        expected.forEach((x, i) => Expect.near(actual[i], x, message + " " + i));
    }
}

const suite = new SpecSuite("css-content-3-quotes");
const marks = new Marks();

suite.test("quotes", "takes the CSS-wide keywords and is auto by default (§Value Definitions, §2.4.1)", (runner) => {
    const at = (css) => marks.lines(runner, "r { quotes: \"<\" \">\" } p { quotes: \"(\" \")\"; " + css + " } p::before { content: open-quote }",
        "<r xml:lang=\"en\"><p>a</p></r>")[0];
    assert.equal(at("quotes: initial"), "\u201Ca", "initial");
    assert.equal(at("quotes: inherit"), "<a", "inherit");
    assert.equal(at("quotes: unset"), "<a", "unset");
    assert.equal(at("quotes: revert"), "<a", "revert");
});

suite.test("quotes", "drops values outside its grammar (§2.4.1)", (runner) => {
    for (const value of ["auto none", "none \"(\" \")\"", "\"(\" \")\" auto", "\"(\", \")\"", "match-parent auto", "( )", "1 2"]) {
        const text = marks.lines(runner, "p { quotes: \"<\" \">\"; quotes: " + value + " } p::before { content: open-quote }", "<r><p>a</p></r>");
        assert.equal(text[0], "<a", value);
    }
});

suite.test("quotes", "none inserts nothing but still changes the depth (§2.4.1)", (runner) => {
    const text = marks.lines(runner, PAIRS + MARKS + "p > q { quotes: none } q > q { quotes: \"<\" \">\" \"(\" \")\" }", "<r><p><q>a<q>b</q></q></p></r>");
    assert.equal(text[0], "a(b)");
});

suite.test("quotes", "takes strings of any length and empty strings (§2.4.1)", (runner) => {
    const at = (value) => marks.lines(runner, "r { quotes: " + value + " } " + MARKS, "<r><p><q>a</q></p></r>")[0];
    assert.equal(at("\"<<\" \">>\""), "<<a>>", "several characters");
    assert.equal(at("\"\" \">\""), "a>", "no opening mark");
    assert.equal(at("\"\" \"\""), "a", "no marks");
});

suite.test("quotes", "auto chooses marks for each language in a document (§2.4.1)", (runner) => {
    const lines = marks.lines(runner, MARKS, "<r><p xml:lang=\"de\"><q>a</q></p><p xml:lang=\"en\"><q>b</q></p><p xml:lang=\"fr\"><q>c</q></p></r>");
    assert.deepEqual(lines, ["\u201Ea\u201C", "\u201Cb\u201D", "\u00ABc\u00BB"]);
});

suite.test("quotes", "match-parent keeps the language that the parent used for auto (§2.4.1)", (runner) => {
    const xml = "<r xml:lang=\"fr\"><d xml:lang=\"en\"><p xml:lang=\"de\"><s>a</s></p></d></r>";
    const at = (css) => marks.lines(runner, "d { display: block } " + css, xml)[0];
    assert.equal(at("p::before { content: open-quote }"), "\u201Ca", "auto uses the language of the parent");
    assert.equal(at("p { quotes: match-parent } p::before { content: open-quote }"), "\u00ABa", "the parent used the language of its own parent");
    assert.equal(at("p { quotes: match-parent } s::before { content: open-quote }"), "\u00ABa", "for the descendants too");
    assert.equal(at("d { quotes: none } p { quotes: match-parent } p::before { content: open-quote }"), "a", "none");
});

suite.test("quotes", "each mark comes from the quotes of the box that inserts it (§2.4.2)", (runner) => {
    const text = marks.lines(runner, MARKS + "q::before { quotes: \"<\" \">\" } q::after { quotes: \"[\" \"]\" }", "<r><p><q>a</q></p></r>");
    assert.equal(text[0], "<a]");
});

suite.test("quotes", "three levels with two pairs repeat the last pair when opening and closing (§2.4.2)", (runner) => {
    assert.equal(marks.lines(runner, PAIRS + MARKS, "<r><p><q>a<q>b<q>c</q></q></q></p></r>")[0], "<a(b(c))>");
});

suite.test("content", "several quote keywords in one value change the depth in turn (§2.4.2)", (runner) => {
    const text = marks.lines(runner, PAIRS + "p::before { content: open-quote open-quote \"x\" close-quote close-quote open-quote }", "<r><p>a</p></r>");
    assert.equal(text[0], "<(x)><a");
});

suite.test("content", "the quote depth does not follow the structure of the document (§2.4.2)", (runner) => {
    const text = marks.lines(runner, PAIRS + "p::before { content: open-quote }", "<r><p>a</p><p>b</p><p>c</p></r>");
    assert.deepEqual(text, ["<a", "(b", "(c"]);
});

suite.test("content", "only generated text counts for the quote depth (§2.4.2)", (runner) => {
    const at = (css) => marks.lines(runner, PAIRS + "p::before { content: open-quote } p::after { content: close-quote } "
        + "n { display: block } n::before { content: open-quote } " + css, "<r><p>a</p><n>z</n><p>b</p></r>").filter((line) => line.includes("b"));
    assert.deepEqual(at("n { display: none }"), ["<b>"], "an element that is not displayed");
    assert.deepEqual(at("n::before { display: none }"), ["<b>"], "a pseudo-element that is not displayed");
    assert.deepEqual(at("n { visibility: hidden }"), ["(b)"], "hidden text is generated");
});

suite.test("quotes", "the French example puts a space inside the marks (§2.4.2)", (runner) => {
    const page = marks.page(runner, MARKS + ":lang(fr) > * { quotes: \"\\00AB\\2005\" \"\\2005\\00BB\" \"\\2039\\2005\" \"\\2005\\203A\" }",
        "<r xml:lang=\"fr\"><p><q>a <q>b</q></q></p></r>");
    assert.equal(page.strings().join("").replace(/[ \u2005]/g, ""), "\u00ABa\u2039b\u203A\u00BB", "marks");
    assert.ok(page.find("a").x > 13, "space after the opening mark");
});

suite.test("content", "a leader is a row of copies from the end edge, as long as possible (§2.5.2, §2.5.3)", (runner) => {
    const expected = [17, 29, 41, 53, 65, 77, 89, 101];
    const at = (css) => marks.page(runner, "p { width: 125px } " + css, "<r><p>a</p></r>");
    const after = at("p::after { content: leader(\".\") \"9\" }");
    marks.places(marks.dots(after), expected, "::after");
    Expect.near(after.find("9").x, 113, "end content");
    marks.places(marks.dots(at("p { content: contents leader(\".\") \"9\" }")), expected, "on the element");
    marks.places(marks.dots(at("p::after { content: leader(dotted) \"9\" }")), expected, "dotted");
    marks.places(marks.dots(at("p::after { content: leader(solid) \"9\" }"), "_"), expected, "solid");
});

suite.test("content", "a leader ends before the rest of the line, generated or not (§2.5.2)", (runner) => {
    const page = marks.page(runner, "p { width: 125px } n::before { content: leader(\".\") }", "<r><p>a<n/>bc</p></r>");
    marks.places(marks.dots(page), [17, 29, 41, 53, 65, 77, 89], "dots");
    Expect.near(page.find("bc").end, 125, "the text after it is at the end edge");
});

suite.test("content", "a leader fills only the last line of the content before it (§2.5.3)", (runner) => {
    const lines = marks.lines(runner, "p { width: 120px } p::after { content: leader(\".\") \"AAA\" }", "<r><p>BBBBBBBBBB BBB</p></r>");
    assert.deepEqual(lines, ["BBBBBBBBBB", "BBB....AAA"]);
});

suite.test("content", "a leader without room for one copy goes to a new line with the content after it (§2.5.3)", (runner) => {
    const lines = marks.lines(runner, "p { width: 84px } p::after { content: leader(\".\") \"A\" }", "<r><p>BBBBBBB BBBBBB</p></r>");
    assert.deepEqual(lines, ["BBBBBBB", "BBBBBB", "......A"]);
});

suite.test("content", "a leader is never alone on a line (§2.5.2)", (runner) => {
    const lines = (xml) => marks.lines(runner, "p { width: 120px } p::after { content: leader(\".\") }", xml);
    assert.ok(lines("<r><p>BBBBBBBBBB</p></r>").every((line) => !/^\.+$/.test(line)), "after a full line");
    assert.ok(lines("<r><p/></r>").every((line) => !/^\.+$/.test(line)), "in an empty element");
});

suite.test("content", "white space in a leader follows the white-space property (§2.5.2)", (runner) => {
    const pitch = (css) => {
        const dots = marks.dots(marks.page(runner, "p { width: 144px } p::after { content: leader(\".  \") \"9\"; " + css + " }", "<r><p>a</p></r>"));
        assert.ok(dots.length >= 2, "repeated");
        return dots[1] - dots[0];
    };
    Expect.near(pitch(""), 24, "collapsed");
    Expect.near(pitch("white-space: pre"), 36, "preserved");
});

suite.test("content", "a leader starts at the left edge of right-to-left text (§2.5.3)", (runner) => {
    const page = marks.page(runner, "p { width: 125px; direction: rtl } n { display: inline-block } p::after { content: leader(\".\") \"9\" }",
        "<r><p><n>a</n></p></r>");
    Expect.near(page.find("a").x, 113, "start content");
    Expect.near(page.find("9").x, 0, "end content");
    marks.places(marks.dots(page), [12, 24, 36, 48, 60, 72, 84, 96], "dots");
});
