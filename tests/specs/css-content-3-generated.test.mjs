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

class Inserted {
    page(runner, css, xml = "<r><p>x</p></r>") {
        return runner.render({
            xml, css: "p, k { display: block; margin: 0 } " + css, files: { "mark.png": new PngWriter().solid(10, 10, [255, 0, 0]) }
        }).page();
    }

    text(runner, css, xml) {
        return this.page(runner, css, xml).strings().join("");
    }

    rejects(runner, values) {
        for (const value of values) {
            assert.equal(this.text(runner, "p::before { content: \"v\"; content: " + value + " }"), "vx", value);
        }
    }
}

const suite = new SpecSuite("css-content-3-generated");
const inserted = new Inserted();

suite.test("content", "is not inherited and takes the CSS-wide keywords (§Value Definitions)", (runner) => {
    const nested = (css) => inserted.text(runner, "p { content: \"[\" contents \"]\" } " + css, "<r><p>a<n>b</n></p></r>");
    assert.equal(nested(""), "[ab]", "not inherited");
    assert.equal(nested("n { content: inherit }"), "[a[b]]", "inherit");
    for (const keyword of ["initial", "unset", "revert"]) {
        assert.equal(inserted.text(runner, "p::before { content: \"b\"; content: " + keyword + " }"), "x", keyword);
    }
});

suite.test("content", "normal computes to contents on an element (§1)", (runner) => {
    const matches = (query) => inserted.page(runner, "a { display: block; width: 20px; height: 20px } @container style(content: " + query
        + ") { a { background: blue } }", "<r><p><a/></p></r>").has(BLUE);
    assert.ok(matches("contents"), "computed value");
    assert.ok(!matches("\"z\""), "another value");
});

suite.test("content", "fills page margin boxes with strings, counters and images (§1)", (runner) => {
    const page = (value) => inserted.page(runner, "@page { margin: 60px; @top-left { font-family: Mono; background: blue; width: 100px; height: 20px;"
        + " content: " + value + " } }");
    const mixed = page("\"a\" url(mark.png) counter(page)");
    assert.equal(mixed.images().length, 1, "image among text");
    assert.match(mixed.strings()[0], /^a ?1$/, "string and counter");
    const image = page("url(mark.png)");
    assert.equal(image.images().length, 1, "image alone");
    assert.deepEqual(image.strings(), ["x"], "no text");
    assert.ok(page("\"\"").has(BLUE), "an empty string makes the box");
    assert.ok(!page("none").has(BLUE), "none makes no box");
});

suite.test("content", "an image makes an element a replaced element with the size rules of images (§1)", (runner) => {
    const block = inserted.page(runner, "p { content: url(mark.png); padding: 5px; background: blue }");
    Expect.box(block.box(BLUE), { x: 0, y: 0, width: 20, height: 20 }, "natural size");
    const sized = inserted.page(runner, "p { content: url(mark.png); padding: 5px; background: blue; width: 40px }");
    Expect.box(sized.box(BLUE), { width: 50, height: 50 }, "height from the natural ratio");
    Expect.box(sized.images()[0].visible, { x: 5, y: 5, width: 40, height: 40 }, "the image fills the content box");
    const inline = inserted.page(runner, "n { content: url(mark.png) }", "<r><p>a<n>zz</n>b</p></r>");
    Expect.near(inline.images()[0].visible.x, 12, "inline, after the text before it");
    Expect.near(inline.find("b").x, 22, "text after it");
    assert.equal(inserted.page(runner, "p { content: url(mark.png); display: none }").images().length, 0, "display none");
});

suite.test("content", "the contents it replaces generate no boxes, as with display none (§1)", (runner) => {
    const xml = "<r><p>x<n>y</n></p><k/></r>";
    const css = "n { display: block; height: 10px; background: blue; counter-increment: c } k::before { content: counter(c) } ";
    assert.equal(inserted.text(runner, css, xml), "xy1", "contents in place");
    for (const [value, text] of [["url(mark.png)", "0"], ["\"z\"", "z0"]]) {
        const page = inserted.page(runner, css + "p { content: " + value + " }", xml);
        assert.ok(!page.has(BLUE), value + ": no box");
        assert.equal(page.strings().join(""), text, value + ": no counter increment");
    }
});

suite.test("content", "an invalid replacement image is transparent and has zero natural width and height (§1)", (runner) => {
    const page = (css) => inserted.page(runner, "p { content: url(missing.png); padding: 5px; background: blue; " + css + " }");
    Expect.box(page("").box(BLUE), { width: 10, height: 10 }, "padding only");
    const sized = page("width: 40px; height: 20px");
    Expect.box(sized.box(BLUE), { width: 50, height: 30 }, "a given size is honored");
    Expect.color(sized.colorAt(25, 15), BLUE, "nothing over the background");
});

suite.test("content", "a list gives one inline box for each value in the order given (§1, §2)", (runner) => {
    const page = inserted.page(runner, "p::before { content: \"a\" url(mark.png) \"b\" attr(n) }", "<r><p n=\"N\">x</p></r>");
    Expect.near(page.find("a").x, 0, "string");
    Expect.near(page.images()[0].visible.x, 12, "image");
    Expect.near(page.find("b").x, 22, "second string");
    Expect.near(page.find("N").x, 34, "attribute");
    Expect.near(page.find("x").x, 46, "contents of the element");
});

suite.test("content", "an invalid image in a list represents nothing (§2.2)", (runner) => {
    const page = inserted.page(runner, "p::before { content: \"a\" url(missing.png) \"b\" }");
    assert.equal(page.images().length, 0, "no icon");
    Expect.near(page.find("b").x, 12, "no space");
});

suite.test("content", "takes any image in a list (§2.2)", (runner) => {
    const page = inserted.page(runner, "p::before { content: \"t\" linear-gradient(red, red) }", "<r><p/></r>");
    Expect.color(page.colorAt(200, 50), RED, "gradient of the default object size");
    Expect.color(page.colorAt(311, 50), RED, "up to its width");
    Expect.color(page.colorAt(315, 50), "#ffffff", "no further");
    Expect.near(page.find("t").x, 0, "the string before it");
});

suite.test("content", "the alternative text of an image is not printed (§1.2)", (runner) => {
    for (const alternative of ["\"New!\"", "attr(n)", "\"\"", "\"No \" counter(c) \" \" attr(n)"]) {
        const page = inserted.page(runner, "p::before { content: url(mark.png) / " + alternative + "; width: 40px }", "<r><p n=\"N\">x</p></r>");
        assert.deepEqual(page.strings(), ["x"], alternative);
        assert.equal(page.images().length, 1, alternative + " with the image");
        Expect.near(page.images()[0].visible.width, 40, alternative + " on a replaced element");
    }
});

suite.test("content", "drops values outside its grammar (§1)", (runner) => {
    inserted.rejects(runner, ["none \"a\"", "\"a\" none", "normal \"a\"", "none none", "\"a\", \"b\"", "url(mark.png), none", "10px", "unknown",
        "none / \"a\"", "normal / \"a\"", "/ \"a\"", "\"a\" / \"b\" / \"c\"", "\"a\" / url(mark.png)", "\"a\" / contents", "\"a\" / open-quote",
        "\"a\" / none", "\"a\" inherit"]);
});

suite.test("content", "drops functions with arguments outside their grammar (§2.5 to §2.7)", (runner) => {
    inserted.rejects(runner, ["leader()", "leader(dashed)", "leader(dotted solid)", "leader(\".\", \".\")", "content(contents)",
        "content(text before)", "string()", "string(\"t\")", "string(t first)", "string(t, middle)", "string(t, first, last)"]);
    inserted.rejects(runner, ["target-counter(\"#t\")", "target-counter(\"#t\" c)", "target-counter(c, \"#t\")", "target-counters(\"#t\", c)",
        "target-counters(\"#t\", c, decimal)", "target-text()", "target-text(t)", "target-text(\"#t\", marker)", "target-text(\"#t\" before)"]);
});

suite.test("content", "a string follows the white-space property of its box (§2.1)", (runner) => {
    const at = (css) => inserted.page(runner, "p::before { " + css + " }");
    Expect.near(at("content: \"First  \" \"  Second\"").find("Second").x, 72, "collapsed across strings");
    Expect.near(at("content: \"First  \" \"  Second\"; white-space: pre").find("Second").x, 108, "preserved");
    const literal = inserted.page(runner, "p::before { content: \"a \" }", "<r><p> x</p></r>");
    Expect.near(literal.find("x").x, 24, "collapsed with the text of the element");
});

suite.test("content", "a heading number and a chapter line come before the title (§Introduction)", (runner) => {
    assert.equal(inserted.text(runner, "p { counter-increment: section } p::before { content: counter(section) \": \" }"), "1: x", "numbered heading");
    const chapter = (css) => inserted.page(runner, "c, t { display: block } c { counter-increment: chapter } "
        + "c > t::before { content: \"Chapter \" counter(chapter) \"\\A\"; " + css + " }", "<r><c><t>Loomings</t></c></r>").strings();
    assert.deepEqual(chapter("white-space: pre"), ["Chapter 1", "Loomings"], "preserved line feed");
    assert.deepEqual(chapter(""), ["Chapter 1 Loomings"], "a line feed collapses to a space by default");
});

suite.test("content", "attr() gives the value as it is stored (§2.1)", (runner) => {
    assert.equal(inserted.text(runner, "p::before { content: attr(n) }", "<r><p n=\"&lt;b&gt; &quot;1&quot; \\A\">x</p></r>"),
        "<b> \"1\" \\Ax", "markup, quotes and escapes are text");
    assert.equal(inserted.text(runner, "p::before { content: \"[\" attr(N) \"]\" }", "<r><p n=\"a\">x</p></r>"), "[]x", "XML names are case-sensitive");
});

suite.test("content", "attr() does not take the default namespace (§2.1)", (runner) => {
    const at = (name) => runner.render({
        xml: "<r xmlns:a=\"urn:a\"><p a:n=\"ns\" n=\"plain\">x</p></r>", base: false,
        css: "@namespace url(urn:a); @namespace q url(urn:a); *|p::before { content: \"[\" attr(" + name + ") \"]\" }"
    }).page().strings().join("");
    assert.equal(at("n"), "[plain]x", "no prefix");
    assert.equal(at("|n"), "[plain]x", "explicitly in no namespace");
    assert.equal(at("q|n"), "[ns]x", "prefix");
});

suite.test("content", "contents holds the descendants with their own boxes and styles (§2.3)", (runner) => {
    const page = inserted.page(runner, "p { content: \"<\" contents \">\" } n { color: red } n::before { content: \"+\" }", "<r><p>a<n>b</n>c</p></r>");
    assert.equal(page.strings().join(""), "<a+bc>", "in order");
    assert.equal(page.glyphs(RED).map((glyph) => glyph.text).join(""), "+b", "style and pseudo-elements of a descendant");
});

suite.test("content", "contents goes to the first generated pseudo-element that asks for it (§2.3)", (runner) => {
    const text = (css) => inserted.text(runner, "p { content: \"z\" } " + css);
    assert.equal(text("p::after { content: contents }"), "zx", "not used by the element");
    assert.equal(text("p::before { content: \"<\" contents \">\" } p::after { content: \"(\" contents \")\" }"), "<x>z()", "::before comes first");
    assert.equal(text("p::before { content: contents; display: none } p::after { content: contents }"), "zx",
        "a pseudo-element that is not generated does not count");
});

suite.test("content", "none on an element leaves no contents for its pseudo-elements (§1, §2.3)", (runner) => {
    // The second example of §2.3 dates from 2016, when none emptied an element. Now it behaves as normal there, which uses the contents.
    for (const name of ["before", "after"]) {
        const page = inserted.page(runner, "p { content: none } p::" + name + " { content: contents; color: red }");
        assert.deepEqual(page.strings(), ["x"], name);
        assert.equal(page.glyphs(RED).length, 0, "the element keeps its contents, " + name);
    }
});

suite.test("content", "a pseudo-element with none has no marker, as with display none (§1)", (runner) => {
    const text = (content) => inserted.text(runner, "p::before { display: list-item; list-style-position: inside; content: " + content
        + " } p::before::marker { content: \"m\" }");
    assert.equal(text("\"b\""), "mbx", "generated");
    assert.equal(text("none"), "x", "none");
});

suite.test("content", "after content wider than the line goes under the before content and covers the leader (§2.5.3)", (runner) => {
    const page = (after) => inserted.page(runner, "p { width: 120px } p::after { content: leader(\".\") \"" + after + "\" }");
    const check = (result, after) => {
        const glyphs = result.lines().flatMap((line) => line.glyphs).filter((glyph) => glyph.text.trim() !== "");
        const shown = glyphs.filter((glyph) => glyph.text !== ".");
        assert.equal(shown.map((glyph) => glyph.text).join(""), "x" + after.replaceAll(" ", ""), "nothing is lost");
        assert.ok(shown[1].y > shown[0].y + 1, "a line break after the before content");
        for (const dot of glyphs.filter((glyph) => glyph.text === ".")) {
            assert.ok(shown.every((glyph) => Math.abs(glyph.y - dot.y) > 1 || glyph.x >= dot.x + dot.width - 0.2 || glyph.x + glyph.width <= dot.x + 0.2),
                "a dot under the text at " + dot.x);
        }
        return shown;
    };
    check(page("AAAAAAAAAAAAAAA"), "AAAAAAAAAAAAAAA");
    for (const glyph of check(page("AAAA BBBB CCCC"), "AAAA BBBB CCCC")) {
        assert.ok(glyph.x + glyph.width <= 120.2, "text that can wrap stays in the box: " + glyph.text);
    }
});

suite.test("content", "content() gives string values in a list (§2, §2.7.3)", (runner) => {
    const xml = "<r><p>a<n>b</n>c</p></r>";
    assert.equal(inserted.text(runner, "p { content: content(text) \"!\" }", xml), "abc!", "text");
    assert.equal(inserted.text(runner, "p { content: content() \"!\" }", xml), "abc!", "text by default");
    assert.equal(inserted.text(runner, "p::after { content: \"-\" content() }", xml), "abc-abc", "on a pseudo-element");
});

suite.test("content", "string() copies a named string to the document (§2.7.2)", (runner) => {
    const text = (value) => inserted.page(runner, "k { string-set: t content() } p::before { content: " + value + " }",
        "<r><k>One</k><p>x</p></r>").strings()[1];
    assert.equal(text("string(t)"), "Onex", "first by default");
    assert.equal(text("\"<\" string(t, last) \">\""), "<One>x", "last");
    assert.equal(text("\"<\" string(u) \">\""), "<>x", "a string that is never set");
});

suite.test("content", "fills ::marker with an image or a list (§1)", (runner) => {
    const css = "p { display: list-item; margin-left: 60px } p::marker { content: ";
    const image = inserted.page(runner, css + "url(mark.png) }");
    assert.equal(image.images().length, 1, "image");
    assert.deepEqual(image.strings(), ["x"], "no other marker");
    const list = inserted.page(runner, css + "\"(\" url(mark.png) \")\" }");
    assert.equal(list.images().length, 1, "image in a list");
    assert.match(list.strings()[0].replace(/ /g, ""), /^\(\)x$/, "with its strings");
});

suite.test("content", "does not apply to ::first-letter and ::first-line (§1)", (runner) => {
    for (const name of ["first-letter", "first-line"]) {
        const page = inserted.page(runner, "p::" + name + " { content: \"q\"; color: red }", "<r><p>ab</p></r>");
        assert.equal(page.strings().join(""), "ab", name);
        assert.ok(page.glyphs(RED).length > 0, name + " is still styled");
    }
});
