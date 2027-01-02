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
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class Generated {
    render(runner, xml, css) {
        return runner.render({
            xml, css: "p, h { display: block; margin: 0 } " + css, files: { "mark.png": new PngWriter().solid(10, 10, [255, 0, 0]) }
        });
    }

    text(runner, xml, css) {
        return this.render(runner, xml, css).page().strings();
    }
}

const suite = new SpecSuite("css-content-3");
const generated = new Generated();

suite.test("content", "generates strings, attributes, counters and images", (runner) => {
    const at = (value, xml = "<r><p n=\"attr\">x</p></r>") => generated.text(runner, xml, "p::before { content: " + value + " }")[0];
    assert.equal(at("\"a-\""), "a-x", "string");
    assert.equal(at("attr(n)"), "attrx", "attr()");
    assert.equal(at("\"<\" attr(missing) \">\""), "<>x", "missing attribute is empty");
    assert.equal(at("attr(missing, \"f\")"), "fx", "fallback");
    assert.equal(at("counter(c)"), "0x", "counter");
    assert.equal(at("none"), "x", "none");
    assert.equal(at("normal"), "x", "normal");
    assert.equal(generated.text(runner, "<r><p>x</p></r>", "p { content: \"z\" }")[0], "z", "replaces the content of an element");
    const image = generated.render(runner, "<r><p>x</p></r>", "p::before { content: url(mark.png) }").page();
    assert.equal(image.images().length, 1, "image");
    assert.equal(generated.text(runner, "<r><p>x</p></r>", "p::before { content: \"a\" / \"alternative\" }")[0], "ax", "alternative text is not shown");
    const leader = generated.text(runner, "<r><p>x</p></r>", "p { width: 120px } p::after { content: leader(\".\") \"9\" }")[0];
    assert.match(leader, /^x\.{7,8}9$/, "leader");
});

suite.test("quotes", "sets the quotation marks of open-quote and close-quote", (runner) => {
    const at = (value, language = "en") => generated.text(runner, "<r xml:lang=\"" + language + "\"><p>a<q>b<q>c</q></q></p></r>",
        "r { quotes: " + value + " } q::before { content: open-quote } q::after { content: close-quote }")[0];
    assert.equal(at("\"<\" \">\" \"(\" \")\""), "a<b(c)>", "pairs by depth");
    assert.equal(at("\"<\" \">\""), "a<b<c>>", "last pair repeats");
    assert.equal(at("none"), "abc", "none");
    assert.equal(at("auto"), "a\u201Cb\u2018c\u2019\u201D", "auto in English");
    assert.equal(at("auto", "fr"), "a\u00ABb\u00ABc\u00BB\u00BB", "auto in French");
});

suite.test("content", "counters() joins the nested counters and an image replaces an element or sits among text", (runner) => {
    const nested = generated.text(runner, "<r><h><p>a</p><h><p>b</p></h></h></r>",
        "h { display: block; counter-reset: c } p { counter-increment: c } p::before { content: counters(c, \".\") \" \" }");
    assert.deepEqual(nested, ["1 a", "1.1 b"], "counters()");
    const replaced = generated.render(runner, "<r><p>x</p></r>", "p { content: url(mark.png) }").page();
    assert.equal(replaced.images().length, 1, "replaced element");
    assert.deepEqual(replaced.strings(), [], "contents suppressed");
    const mixed = generated.render(runner, "<r><p>x</p></r>", "p::before { content: url(mark.png) \"t\" }").page();
    assert.equal(mixed.images().length, 1, "image in a content list");
    assert.equal(mixed.strings().join(""), "tx", "text after the image");
});

suite.test("content", "leader() keywords stand for their strings", (runner) => {
    const at = (value) => generated.text(runner, "<r><p>x</p></r>", "p { width: 120px } p::after { content: leader(" + value + ") \"9\" }")[0];
    assert.match(at("dotted"), /^x\.{7,8}9$/, "dotted");
    assert.match(at("solid"), /^x_{7,8}9$/, "solid");
    const spaced = generated.render(runner, "<r><p>x</p></r>", "p { width: 120px } p::after { content: leader(space) \"9\" }").page();
    assert.ok(Math.abs(spaced.find("9").end - 120) < 1, "space pushes the content after it to the end");
});

suite.test(["content", "quotes"], "no-open-quote and no-close-quote change the depth and the depth never goes below zero", (runner) => {
    const at = (before) => generated.text(runner, "<r><p><q>b</q></p></r>", "r { quotes: \"<\" \">\" \"(\" \")\" } q::before { content: open-quote }"
        + " q::after { content: close-quote } p::before { content: " + before + " }").join("");
    assert.equal(at("no-open-quote"), "(b)", "no-open-quote");
    assert.equal(at("open-quote no-close-quote"), "<<b>", "no-close-quote");
    assert.equal(at("close-quote \"x\""), "x<b>", "excess close-quote");
    assert.equal(at("no-close-quote"), "<b>", "excess no-close-quote");
});

suite.test("quotes", "match-parent follows the language of the parent and a lone string is invalid", (runner) => {
    const french = generated.text(runner, "<r xml:lang=\"fr\"><p xml:lang=\"en\">a</p></r>",
        "r { quotes: auto } p { quotes: match-parent } p::before { content: open-quote }");
    assert.equal(french[0], "\u00ABa", "match-parent");
    for (const value of ["\"x\"", "\"x\" \"y\" \"z\"", "open"]) {
        const text = generated.text(runner, "<r><p>a</p></r>", "p { quotes: \"<\" \">\"; quotes: " + value + " } p::before { content: open-quote }");
        assert.equal(text[0], "<a", "invalid " + value);
    }
});

suite.test("string-set", "sets several strings from attributes and pseudo-element content", (runner) => {
    const page = generated.render(runner, "<r><h n=\"N\">One</h></r>",
        "@page { margin: 40px 0; @top-left { content: string(a) \"|\" string(b); font-family: Mono } } h::before { content: \"B\" }"
        + " h { string-set: a content(before), b attr(n) }").page();
    assert.equal(page.strings()[0], "B|N");
});

suite.test("string-set", "names a string for running headers", (runner) => {
    const document = generated.render(runner, "<r><h>One</h><p>x</p><h>Two</h><p>y</p></r>",
        "@page { margin: 40px 0; @top-left { content: string(title); font-family: Mono } } h { string-set: title content() } "
        + "h:last-of-type { break-before: page }");
    assert.equal(document.page(1).strings()[0], "One", "first page");
    assert.equal(document.page(2).strings()[0], "Two", "second page");
    const choose = (keyword) => generated.render(runner, "<r><h>One</h><h>Two</h></r>",
        "@page { margin: 40px 0; @top-left { content: string(title" + keyword + "); font-family: Mono } } h { string-set: title content(text) \"!\" }")
        .page().strings()[0];
    assert.equal(choose(", last"), "Two!", "last");
    assert.equal(choose(", first"), "One!", "first");
});

suite.test("string-set", "string() picks the first, start, last or first-except value of a page", (runner) => {
    const headers = (keyword) => {
        const document = generated.render(runner, "<r><h>A</h><p>x</p><k>y</k><h>B</h><k>z</k></r>",
            "@page { margin: 40px 0; @top-left { content: \"[\" string(t" + keyword + ") \"]\"; font-family: Mono } } "
            + "k { display: block } k:first-of-type, k:last-of-type { break-before: page } h { string-set: t content() }");
        return [1, 2, 3].map((number) => document.page(number).strings()[0]);
    };
    assert.deepEqual(headers(""), ["[A]", "[B]", "[B]"], "first by default");
    assert.deepEqual(headers(", first"), ["[A]", "[B]", "[B]"], "first");
    assert.deepEqual(headers(", start"), ["[A]", "[A]", "[B]"], "start");
    assert.deepEqual(headers(", last"), ["[A]", "[B]", "[B]"], "last");
    assert.deepEqual(headers(", first-except"), ["[]", "[]", "[B]"], "first-except");
});

suite.test("string-set", "takes parts of the element with content() and none sets nothing", (runner) => {
    const header = (value) => generated.render(runner, "<r><h>Word</h></r>",
        "@page { margin: 40px 0; @top-left { content: \"[\" string(t) \"]\"; font-family: Mono } } h::before { content: \"B\" } h::after { content: \"A\" }"
        + " h { string-set: " + value + " }").page().strings()[0];
    assert.equal(header("t content(after)"), "[A]", "after");
    assert.equal(header("t content(first-letter)"), "[B]", "first letter includes generated content");
    assert.equal(header("t content(before) \":\" content(text)"), "[B:Word]", "concatenated");
    assert.equal(header("none"), "[]", "none");
});

suite.test("content", "cross references show counters and text of the target", (runner) => {
    const paged = (value) => generated.render(runner, "<r><p>see </p><h xml:id=\"t\">Title</h></r>",
        "h { break-before: page } p::after { content: " + value + " }").page(1).strings().join("");
    assert.equal(paged("target-counter(\"#t\", page)"), "see 2", "target-counter()");
    assert.equal(paged("target-counter(url(\"#t\"), page, lower-roman)"), "see ii", "counter style");
    const local = (value) => generated.render(runner, "<r><x>:</x><h><p>a</p><h><p>b</p><p xml:id=\"t\">c</p></h></h></r>",
        "x { display: block } h { display: block; counter-reset: c } p { counter-increment: c } p::before { content: \"B\" }"
        + " x::before { content: " + value + " }").page().strings().join("").split(":")[0];
    assert.equal(local("target-counters(\"#t\", c, \".\")"), "1.2", "target-counters()");
    assert.equal(local("target-text(\"#t\")"), "c", "target-text()");
    assert.equal(local("target-text(\"#t\", before)"), "B", "target-text() of ::before");
});

suite.test("content", "contents stands for the element's own content", (runner) => {
    assert.deepEqual(generated.text(runner, "<r><p>x</p></r>", "p { content: \"<\" contents \">\" }"), ["<x>"]);
});

suite.test("content", "none, normal, contents and replaced elements (§1, §2.3)", (runner) => {
    const text = (css) => generated.text(runner, "<r><p>x</p></r>", css).join("");
    assert.equal(text("p { content: none }"), "x", "none behaves as normal on an element");
    assert.equal(text("p { content: none } p::before { content: \"a\" }"), "ax", "its pseudo-elements are still generated");
    assert.equal(text("p::after { content: contents }"), "x", "the element has already used its contents");
    assert.equal(text("p { content: \"<\" contents contents \">\" }"), "<x>", "the second contents has no effect");
    assert.equal(text("p { content: url(mark.png) } p::before { content: \"y\" } p::after { content: \"z\" }"), "",
        "a replaced element has no ::before or ::after");
    assert.equal(text("p { content: url(missing.png) }"), "", "an invalid replacement image still suppresses the contents");
    assert.equal(text("p::before { content: url(missing.png) \"t\" }"), "tx", "an invalid image does not invalidate the list");
});

suite.test("content", "white space collapses across strings and alternative text takes strings and attr() (§1.2, §2.1)", (runner) => {
    const text = (value) => generated.text(runner, "<r><p n=\"N\">x</p></r>", "p::before { content: " + value + " }").join("");
    assert.equal(text("\"First  \" \"  Second\""), "First Secondx", "collapsed");
    assert.equal(text("\"a\" / \"\""), "ax", "empty alternative");
    assert.equal(text("\"a\" / attr(n) \" more\""), "ax", "attribute and string");
    assert.equal(text("\"b\"; content: \"a\" /"), "bx", "a slash needs a value");
});

suite.test(["content", "quotes"], "examples of repeated opening quotes and quotes by language (§2.4.2)", (runner) => {
    const phantom = generated.text(runner, "<r><p>a</p><p>b</p><p>c</p></r>",
        "r { quotes: \"<\" \">\" \"(\" \")\" } p::before { content: open-quote } p::after { content: no-close-quote } "
        + "p:last-child::after { content: close-quote }");
    assert.deepEqual(phantom, ["<a", "<b", "<c>"]);
    const norwegian = generated.text(runner, "<r xml:lang=\"no\"><p><q>a <q>b</q> c</q></p></r>",
        ":lang(no) > q { quotes: \"\u00AB\" \"\u00BB\" \"\u2019\" \"\u2019\" } q::before { content: open-quote } "
        + "q::after { content: close-quote }");
    assert.equal(norwegian.join(""), "\u00ABa \u2019b\u2019 c\u00BB");
});

suite.test("quotes", "auto follows the language of the parent (§2.4.1)", (runner) => {
    const text = generated.text(runner, "<r xml:lang=\"fr\"><p xml:lang=\"en\">a</p></r>", "p::before { content: open-quote }");
    assert.equal(text[0], "\u00ABa");
});

suite.test("content", "leader() repeats whole copies and wraps when none fits (§2.5)", (runner) => {
    const pattern = generated.render(runner, "<r><p>x</p></r>", "p { width: 120px } p::after { content: leader(\"ab\") \"9\" }").page().glyphs();
    // The row starts at the end edge, under the content, so the copies stand at multiples of 24px.
    for (const [text, places] of [["a", [24, 48, 72]], ["b", [36, 60, 84]]]) {
        for (const x of places) {
            assert.ok(pattern.some((glyph) => glyph.text === text && Math.abs(glyph.x - x) < 0.2), "whole copies: " + text + " at " + x);
        }
    }
    const broken = generated.text(runner, "<r><p>x</p></r>", "p { width: 120px } p::after { content: leader(\".\\A\") \"9\" }").join("");
    assert.match(broken, /^x\.{7,8}9$/, "line breaks in the leader string are ignored");
    const page = generated.render(runner, "<r><p>BBBBBBB</p></r>", "p { width: 120px } p::after { content: leader(\".\") \"AAAA\" }").page();
    assert.ok(page.find("AAAA").y > page.find("BBBBBBB").y, "the content after the leader moves to the next line");
    assert.ok(Math.abs(page.find("AAAA").end - 120) < 1, "at the end edge");
    assert.ok(page.strings().join("").includes("..."), "with the leader on that line");
});

suite.test("content", "target functions take attr(), counter styles and the parts of the target (§2.6)", (runner) => {
    const value = (content) => generated.render(runner, "<r><x r=\"#t\">:</x><h><p>a</p><h><p>b</p><p xml:id=\"t\">Cd</p></h></h></r>",
        "x { display: block } h { display: block; counter-reset: c } p { counter-increment: c } #t::before { content: \"B\" } "
        + "#t::after { content: \"A\" } x::before { content: " + content + " }").page().strings().join("").split(":")[0];
    assert.equal(value("target-counter(attr(r), c)"), "2", "the innermost counter, address from an attribute");
    assert.equal(value("target-counters(attr(r), c, \"-\", upper-roman)"), "I-II", "counter style");
    assert.equal(value("target-text(attr(r), content)"), "Cd", "content");
    assert.equal(value("target-text(attr(r), after)"), "A", "after");
    assert.equal(value("target-text(\"#t\", first-letter)"), "B", "first letter includes generated content");
});

suite.test("string-set", "is assigned by elements that are not displayed and takes counters (§2.7)", (runner) => {
    const header = (css) => generated.render(runner, "<r><h>Title</h><p>x</p></r>",
        "@page { margin: 40px 0; @top-left { content: \"[\" string(t) \"]\"; font-family: Mono } } " + css).page().strings()[0];
    assert.equal(header("h { display: none; string-set: t content() }"), "[Title]", "display: none");
    assert.equal(header("h { counter-increment: c; string-set: t counter(c) \". \" content() }"), "[1. Title]", "counter");
    assert.equal(header("h::before { string-set: t \"no\" }"), "[]", "not on pseudo-elements");
    assert.equal(header("h { string-set: t content(), u \"b\"; string-set: t }"), "[Title]", "a name needs a value");
});

suite.test(["bookmark-level", "bookmark-label", "bookmark-state"], "accept only positive levels and need not be a strict hierarchy (§3)",
    (runner) => {
        const outlines = (css) => generated.render(runner, "<r><h>One</h><p>Sub</p></r>", css).outlines();
        for (const value of ["0", "-1", "1.5"]) {
            const list = outlines("h { bookmark-level: 1; bookmark-level: " + value + " }");
            assert.deepEqual(list.map((item) => item.title), ["One"], "invalid " + value);
        }
        const skipped = outlines("h { bookmark-level: 1; bookmark-state: closed } p { bookmark-level: 3 }");
        assert.deepEqual(skipped[0].children.map((item) => item.title), ["Sub"], "a level may be skipped");
        assert.equal(skipped[0].open, false, "closed");
        assert.equal(outlines("h { bookmark-label: \"x\"; bookmark-state: open }").length, 0, "no level, no bookmark");
        const counted = outlines("h { counter-increment: c; bookmark-level: 1; bookmark-label: counter(c) \" \" content() }");
        assert.equal(counted[0].title, "1 One", "counter in the label");
    });

suite.test("bookmark-level", "builds the document outline", (runner) => {
    const outlines = generated.render(runner, "<r><h>One</h><p>Sub</p><h>Two</h></r>", "h { bookmark-level: 1 } p { bookmark-level: 2 }").outlines();
    assert.deepEqual(outlines.map((item) => item.title), ["One", "Two"], "top level");
    assert.deepEqual(outlines[0].children.map((item) => item.title), ["Sub"], "nested");
    assert.equal(generated.render(runner, "<r><h>One</h></r>", "h { bookmark-level: none }").outlines().length, 0, "none");
});

suite.test("bookmark-level", "alone decides if there is a bookmark, also for an element that is not displayed (§3.1)", (runner) => {
    const titles = (level) => generated.render(runner, "<r><h>One</h><p>x</p></r>", "h { display: none; bookmark-level: " + level + " }").outlines()
        .map((item) => item.title);
    assert.deepEqual(titles("1"), ["One"], "level 1");
    assert.deepEqual(titles("none"), [], "none");
});

suite.test("bookmark-label", "sets the text of a bookmark", (runner) => {
    const title = (value) => generated.render(runner, "<r><h n=\"N\">One</h></r>",
        "h::before { content: \"B\" } h { bookmark-level: 1; bookmark-label: " + value + " }").outlines()[0].title;
    assert.equal(title("content(text)"), "One", "content(text)");
    assert.equal(title("\"Ch \" content(text)"), "Ch One", "string and content");
    assert.equal(title("attr(n)"), "N", "attribute");
    assert.equal(title("content(before)"), "B", "content(before)");
});

suite.test("content", "none and normal on pseudo-elements and ::marker (§1)", (runner) => {
    const list = "p { display: list-item; list-style-type: decimal; counter-increment: list-item; margin-left: 60px } ";
    const text = (css) => generated.text(runner, "<r><p>x</p></r>", css).join("");
    assert.match(text(list + "p::marker { content: normal }"), /^1\. ?x$/, "normal stays normal on ::marker");
    assert.equal(text(list + "p::marker { content: none }"), "x", "none inhibits the marker");
    assert.equal(text(list + "p::marker { content: contents }"), "x", "contents on ::marker is treated like none");
    const top = (css) => generated.render(runner, "<r><p>x</p></r>", css).page().find("x").y;
    assert.equal(top("p::before { display: block; height: 30px; content: none }"), top(""), "no box, as with display: none");
    assert.equal(text("p::before { content: \"<\" contents \">\" }"), "<>x", "the element comes before ::before");
});

suite.test("content", "an image alone replaces a pseudo-element or an element (§1)", (runner) => {
    const width = (value) => generated.render(runner, "<r><p>x</p></r>", "p::before { width: 40px; height: 40px; content: " + value + " }")
        .page().images()[0].visible.width;
    assert.ok(Math.abs(width("url(mark.png)") - 40) < 0.2, "a single image makes a replaced element, which takes a width");
    assert.ok(Math.abs(width("url(mark.png) \"t\"") - 10) < 0.2, "in a list it is an anonymous inline image");
    const gradient = generated.render(runner, "<r><p>x</p></r>", "p { content: linear-gradient(red, red) }").page();
    assert.deepEqual(gradient.strings(), [], "contents suppressed");
    assert.deepEqual(gradient.colorAt(290, 140), [1, 0, 0], "the default object size");
    assert.deepEqual(gradient.colorAt(310, 10), [1, 1, 1], "no wider");
});

suite.test("content", "attr() takes a qualified name (§2.1)", (runner) => {
    const at = (name) => runner.render({
        xml: "<r xmlns:a=\"urn:a\"><p a:n=\"ns\">x</p></r>", base: false,
        css: "@namespace q url(urn:a); p::before { content: \"[\" attr(" + name + ") \"]\" }"
    }).page().strings().join("");
    assert.equal(at("q|n"), "[ns]x", "namespaced");
    assert.equal(at("n"), "[]x", "a name without a prefix is in no namespace");
});

suite.test("content", "alternative text takes counters (§1.2)", (runner) => {
    const value = "p::before { content: \"b\"; content: \"a\" / \"Chapter\" counter(c) }";
    assert.equal(generated.text(runner, "<r><p>x</p></r>", value).join(""), "ax");
});

suite.test("quotes", "the French and English examples follow the surrounding language (§2.4.2)", (runner) => {
    const css = ":lang(fr) > * { quotes: \"\u00AB\" \"\u00BB\" \"\u2039\" \"\u203A\" } "
        + ":lang(en) > * { quotes: \"\u201C\" \"\u201D\" \"\u2018\" \"\u2019\" } "
        + "q::before { content: open-quote } q::after { content: close-quote }";
    const french = generated.text(runner, "<r xml:lang=\"fr\"><p><q>a <q xml:lang=\"en\">b</q></q></p></r>", css);
    assert.equal(french.join(""), "\u00ABa \u2039b\u203A\u00BB", "English inside French");
    const english = generated.text(runner, "<r xml:lang=\"en\"><p><q xml:lang=\"fr\">c</q></p></r>", css);
    assert.equal(english.join(""), "\u201Cc\u201D", "French inside English");
    const straight = generated.text(runner, "<r xml:lang=\"en\"><p><q>d</q></p></r>",
        ":lang(en) > q { quotes: '\"' '\"' \"'\" \"'\" } q::before { content: open-quote } q::after { content: close-quote }");
    assert.equal(straight.join(""), "\"d\"", "straight quotes");
});

suite.test("quotes", "applies to pseudo-elements, uses the root's own language and match-parent copies a list (§2.4.1)", (runner) => {
    const own = generated.text(runner, "<r><p>a</p></r>", "p::before { quotes: \"<\" \">\"; content: open-quote }");
    assert.equal(own[0], "<a", "on a pseudo-element");
    const root = generated.text(runner, "<r xml:lang=\"fr\">a</r>", "r::before { content: open-quote }");
    assert.equal(root[0], "\u00ABa", "no parent");
    const copied = generated.text(runner, "<r><p>a</p></r>",
        "r { quotes: \"<\" \">\" } p { quotes: match-parent } p::before { content: open-quote }");
    assert.equal(copied[0], "<a", "match-parent");
});

suite.test("content", "leaders align with each other from the end edge and keep their white space (§2.5)", (runner) => {
    const dots = (xml, value, width) => generated.render(runner, xml, "p { width: " + width + "px } p::after { content: leader(" + value + ") \"9\" }")
        .page().glyphs().filter((glyph) => glyph.text === ".");
    const aligned = dots("<r><p>a</p><p>bbb</p></r>", "\".\"", 125);
    assert.ok(aligned.length >= 10, "both lines have a leader");
    for (const dot of aligned) {
        const steps = (125 - dot.x) / 12;
        assert.ok(Math.abs(steps - Math.round(steps)) < 0.02, "drawn from the end edge: " + dot.x);
    }
    const spaced = dots("<r><p>a</p></r>", "\". \"", 144);
    assert.ok(spaced.length >= 3, "repeated");
    for (let i = 1; i < spaced.length; i++) {
        assert.ok(Math.abs(spaced[i].x - spaced[i - 1].x - 24) < 0.2, "the space is kept");
    }
});

suite.test("content", "the table of contents example numbers pages with leaders (§2.6.1)", (runner) => {
    const lines = generated.render(runner, "<r><a k=\"f\" r=\"#c1\">P</a><a k=\"b\" r=\"#c2\">C</a><h xml:id=\"c1\">A</h><h xml:id=\"c2\">B</h></r>",
        "a { display: block; width: 120px } h { break-before: page } "
        + "a[k=\"f\"]::after { content: leader(\".\") target-counter(attr(r), page, lower-roman) } "
        + "a[k=\"b\"]::after { content: leader(\".\") target-counter(attr(r), page, decimal) }").page(1).strings();
    assert.match(lines[0], /^P\.+ii$/, "lower-roman");
    assert.match(lines[1], /^C\.+3$/, "decimal");
});

suite.test("string-set", "takes contents, the marker and the chapter example, and start is empty before the first assignment (§2.7)",
    (runner) => {
        const header = (xml, css, keyword = "") => generated.render(runner, xml,
            "@page { margin: 40px 0; @top-left { content: \"[\" string(t" + keyword + ") \"]\"; font-family: Mono } } " + css)
            .page().strings()[0];
        assert.equal(header("<r><h>Word</h></r>", "h { string-set: t contents }"), "[Word]", "contents");
        assert.match(header("<r><h>Word</h></r>",
            "h { display: list-item; list-style-type: decimal; counter-increment: list-item; string-set: t content(marker) }"),
        /^\[1\./, "content(marker)");
        assert.equal(header("<r><h>Loomings</h></r>", "h { counter-increment: chapter } h::before { content: \"Chapter \" counter(chapter) } "
            + "h { string-set: t content(before) \": \" content(text) }"), "[Chapter 1: Loomings]", "chapter example");
        const later = "<r><p>x</p><h>A</h></r>";
        assert.equal(header(later, "h { string-set: t content() }", ", start"), "[]", "start");
        assert.equal(header(later, "h { string-set: t content() }", ", first"), "[A]", "first");
    });

suite.test(["string-set", "bookmark-level", "bookmark-label"], "have no effect on the descendants of style containment (§2.7.1, §3)",
    (runner) => {
        const render = (css) => generated.render(runner, "<r><d><h>T</h></d></r>",
            "@page { margin: 40px 0; @top-left { content: \"[\" string(t) \"]\"; font-family: Mono } } d { display: block; contain: style } "
            + css);
        const inner = render("h { string-set: t content(); bookmark-level: 1 }");
        assert.equal(inner.page().strings()[0], "[]", "string-set on a descendant");
        assert.equal(inner.outlines().length, 0, "bookmark on a descendant");
        const own = render("d { string-set: t \"own\"; bookmark-level: 1; bookmark-label: \"own\" }");
        assert.equal(own.page().strings()[0], "[own]", "string-set on the element");
        assert.deepEqual(own.outlines().map((item) => item.title), ["own"], "bookmark on the element");
    });

suite.test(["bookmark-level", "bookmark-state"], "lead to their elements, start open and apply to pseudo-elements (§3)", (runner) => {
    const rendered = generated.render(runner, "<r><h>One</h><p>Sub</p></r>",
        "h { bookmark-level: 1 } p { bookmark-level: 2; break-before: page }");
    const [first] = rendered.outlines();
    assert.equal(first.open, true, "initially open");
    assert.equal(first.destination.page, 1, "destination");
    assert.equal(first.children[0].destination.page, 2, "destination on the second page");
    const pseudo = generated.render(runner, "<r><h>One</h></r>",
        "h::before { content: \"B\"; bookmark-level: 1; bookmark-label: \"pre\" }").outlines();
    assert.deepEqual(pseudo.map((item) => item.title), ["pre"], "::before");
});

suite.test("bookmark-state", "opens or closes a bookmark", (runner) => {
    const open = (value) => generated.render(runner, "<r><h>One</h><p>Sub</p></r>",
        "h { bookmark-level: 1; bookmark-state: " + value + " } p { bookmark-level: 2 }").outlines()[0].open;
    assert.equal(open("open"), true, "open");
    assert.equal(open("closed"), false, "closed");
});
