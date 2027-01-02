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
import { SpecSuite } from "../support/SpecSuite.mjs";

class References {
    render(runner, xml, css) {
        return runner.render({ xml, css: "p, d, h, k, x { display: block; margin: 0 } " + css });
    }

    // The text that the value gives in front of the colon of the x element.
    value(runner, value, css = "", target = "<h xml:id=\"t\">Title</h>") {
        const lines = this.render(runner, "<r><x r=\"#t\">:</x>" + target + "</r>", "x::before { content: " + value + " } " + css).page(1).strings();
        return lines[0].split(":")[0];
    }

    headers(runner, xml, css, value = "string(t)") {
        const rendered = this.render(runner, xml, "@page { margin: 40px 0; @top-left { content: \"[\" " + value + " \"]\"; font-family: Mono } } "
            + "k { break-before: page } " + css);
        return rendered.pages.map((page) => page.strings()[0]);
    }

    header(runner, css, value) {
        return this.headers(runner, "<r><h n=\"N\">Word</h></r>", css, value)[0];
    }
}

const suite = new SpecSuite("css-content-3-references");
const references = new References();

suite.test("content", "every target function takes the address in all its forms (§2.6)", (runner) => {
    const css = "h { counter-increment: c 4 }";
    for (const address of ["\"#t\"", "url(#t)", "url(\"#t\")", "attr(r)", "attr(r url)"]) {
        assert.equal(references.value(runner, "target-counter(" + address + ", c)", css), "4", "target-counter() " + address);
        assert.equal(references.value(runner, "target-counters(" + address + ", c, \".\")", css), "4", "target-counters() " + address);
        assert.equal(references.value(runner, "target-text(" + address + ")", css), "Title", "target-text() " + address);
    }
});

suite.test("content", "target-counter() and target-counters() take any counter style (§2.6.1, §2.6.2)", (runner) => {
    const css = "@counter-style stars { system: cyclic; symbols: \"x\" \"y\" } h { counter-increment: c 2 }";
    for (const [style, text] of [["decimal", "2"], ["lower-alpha", "b"], ["stars", "y"], ["symbols(cyclic \"m\" \"n\")", "n"]]) {
        assert.equal(references.value(runner, "target-counter(\"#t\", c, " + style + ")", css), text, "target-counter() " + style);
        assert.equal(references.value(runner, "target-counters(\"#t\", c, \".\", " + style + ")", css), text, "target-counters() " + style);
    }
});

suite.test("content", "page references work before and after the target (§2.6.1)", (runner) => {
    const rendered = references.render(runner, "<r><x r=\"#t\">page </x><k xml:id=\"t\">Title</k><k/><x r=\"#t\">page </x></r>",
        "k { break-before: page } x::after { content: target-counter(attr(r), page) }");
    assert.equal(rendered.page(1).strings()[0], "page 2", "forward");
    assert.equal(rendered.page(3).strings().pop(), "page 2", "backward");
});

suite.test("content", "the reference examples combine text and target functions (§2.6.1, §2.6.3)", (runner) => {
    const at = (value) => references.render(runner, "<r><p>discussed <a href=\"#t\">later</a>.</p><k xml:id=\"t\">Loomings</k></r>",
        "k { break-before: page } a::after { content: " + value + " }").page(1).strings().join(" ");
    assert.equal(at("\", in the chapter entitled \" target-text(attr(href url))"), "discussed later, in the chapter entitled Loomings.", "text");
    assert.equal(at("\" on page \" target-counter(attr(href url), page)"), "discussed later on page 2.", "page");
});

suite.test("content", "target-text() gives the text of the descendants and nothing for a missing part (§2.6.3)", (runner) => {
    const target = "<h xml:id=\"t\">a<n>b</n>c</h>";
    assert.equal(references.value(runner, "target-text(\"#t\")", "h::before { content: \"B\" }", target), "abc", "text without generated content");
    assert.equal(references.value(runner, "target-text(\"#t\", content)", "", target), "abc", "content");
    assert.equal(references.value(runner, "\"[\" target-text(\"#t\", before) target-text(\"#t\", after) \"]\"", "", target), "[]", "no pseudo-elements");
});

suite.test("content", "a reference to nothing does not stop the document (§2.6.1)", (runner) => {
    for (const address of ["#nope", "other.xml#t", "other.xml"]) {
        for (const value of ["target-text(\"" + address + "\")", "target-counter(\"" + address + "\", page)"]) {
            const lines = references.render(runner, "<r><p>before</p><x>:</x><p>after</p></r>", "x::after { content: " + value + " }").page().strings();
            assert.equal(lines[0], "before", value);
            assert.ok(lines[1].startsWith(":"), value + ": the element");
            assert.equal(lines[2], "after", value + ": the rest");
        }
    }
});

suite.test("content", "a reference to nothing is an error and shows no value (§2.6.1)", (runner) => {
    // The handling of the error is open: the function or its whole declaration may go, but no value may be made up.
    for (const address of ["#nope", "other.xml#t", "other.xml"]) {
        for (const value of ["target-text(\"" + address + "\")", "target-counter(\"" + address + "\", page)", "target-counters(\"" + address + "\", page, \".\")"]) {
            const shown = references.value(runner, "\"[\" " + value + " \"]\"");
            assert.ok(shown === "[]" || shown === "", value + " shows " + shown);
        }
    }
});

suite.test("string-set", "a nested assignment replaces the outer value and stays after its parent ends (§2.7, §2.7.1)", (runner) => {
    // The title inside head of the §2.7 example reaches the pages of its siblings, and CSS GCPM 2011, 2.1.1 gives the scope: all later pages.
    const at = (keyword) => references.headers(runner, "<r><d>1<h>2</h><k>3</k></d><k>4</k></r>", "d { string-set: t \"D\" } h { string-set: t \"H\" }",
        "string(t, " + keyword + ")");
    assert.deepEqual(at("first"), ["[D]", "[H]", "[H]"], "first");
    assert.deepEqual(at("last"), ["[H]", "[H]", "[H]"], "last");
});

suite.test("string-set", "is not inherited and takes the CSS-wide keywords (§Value Definitions, §2.7.1)", (runner) => {
    const last = (css) => references.headers(runner, "<r><d>a<h>b</h></d></r>", "d { string-set: t content() } " + css, "string(t, last)")[0];
    assert.equal(last(""), "[ab]", "not inherited");
    assert.equal(last("h { string-set: inherit }"), "[b]", "inherit");
    for (const keyword of ["initial", "unset", "revert"]) {
        assert.equal(last("h { string-set: t \"no\"; string-set: " + keyword + " }"), "[ab]", keyword);
    }
});

suite.test("string-set", "drops values outside its grammar (§2.7.1)", (runner) => {
    for (const value of ["t", "\"a\" t", "t \"a\",", ", t \"a\"", "t \"a\" none", "none, t \"a\"", "t \"a\" u \"b\"", "t 10px", "1t \"a\"", "inherit \"a\"",
        "t \"a\", inherit \"b\""]) {
        assert.equal(references.header(runner, "h { string-set: t \"v\"; string-set: " + value + " }"), "[v]", value);
    }
});

suite.test("string-set", "joins its values and is replaced as a whole by a later declaration (§2.7.1)", (runner) => {
    assert.equal(references.header(runner, "h { string-set: t \"a\" attr(n) \"b\" }"), "[aNb]", "joined");
    assert.equal(references.header(runner, "h { string-set: t \"a\", u \"b\" } h { string-set: u \"c\" }", "string(t) \"|\" string(u)"), "[|c]", "cascade");
});

suite.test("string-set", "named strings are apart from counters and their names are case-sensitive (§2.7)", (runner) => {
    const css = "h { counter-reset: t 7; string-set: t \"text\" } h::before { content: counter(t) }";
    const page = references.render(runner, "<r><h>:</h></r>", "@page { margin: 40px 0; @top-left { content: string(t); font-family: Mono } } " + css).page();
    assert.deepEqual(page.strings(), ["text", "7:"], "same name");
    assert.equal(references.header(runner, "h { string-set: t \"a\", T \"b\" }", "string(t) string(T)"), "[ab]", "case");
});

suite.test("string-set", "a value stays for later pages until it is overwritten (§2.7.2)", (runner) => {
    const xml = "<r><p>1</p><k>2</k><h>A</h><k>3</k><k>4</k><h>B</h><h>C</h><k>5</k></r>";
    const at = (keyword) => references.headers(runner, xml, "h { string-set: t content() }", "string(t, " + keyword + ")");
    assert.deepEqual(at("first"), ["[]", "[A]", "[A]", "[B]", "[C]"], "first");
    assert.deepEqual(at("start"), ["[]", "[]", "[A]", "[A]", "[C]"], "start");
    assert.deepEqual(at("last"), ["[]", "[A]", "[A]", "[C]", "[C]"], "last");
    assert.deepEqual(at("first-except"), ["[]", "[]", "[A]", "[]", "[C]"], "first-except");
});

suite.test("string-set", "start gives the heading when a section begins the page with it (§2.7.2)", (runner) => {
    const at = references.headers(runner, "<r><h>A</h><k><h>B</h></k></r>", "h { string-set: t content() }", "string(t, start)");
    assert.deepEqual(at, ["[A]", "[B]"]);
});

suite.test("string-set", "assigns on the page where the box of the element starts (§2.7.2)", (runner) => {
    const xml = "<r><p>x</p><h><p>1</p><k>2</k></h></r>";
    const at = (keyword) => references.headers(runner, xml, "h { string-set: t \"V\" }", "string(t, " + keyword + ")");
    assert.deepEqual(at("start"), ["[]", "[V]"], "entry value of the second page");
    assert.deepEqual(at("first-except"), ["[]", "[V]"], "no assignment on the second page");
});

suite.test("string-set", "an element that is not displayed assigns at its place in the document (§2.7.2)", (runner) => {
    const at = references.headers(runner, "<r><p>1</p><k>2</k><h>A</h><p>x</p><k>3</k></r>", "h { display: none; string-set: t content() }");
    assert.deepEqual(at, ["[]", "[A]", "[A]"]);
});

suite.test("string-set", "metadata of the head reaches left and right pages (§2.7)", (runner) => {
    const rendered = references.render(runner, "<r><head><meta author=\"Melville\"/><title>Moby</title></head><p>x</p><k>y</k></r>",
        "head { display: none } meta[author] { string-set: author attr(author) } head > title { string-set: title contents } k { break-before: page } "
        + "@page { margin: 40px 0 } @page :left { @top-left { content: string(title); font-family: Mono } } "
        + "@page :right { @top-right { content: string(author); font-family: Mono } }");
    assert.equal(rendered.page(1).strings()[0], "Melville", "right page");
    assert.equal(rendered.page(2).strings()[0], "Moby", "left page");
});

suite.test("string-set", "content() takes the letter with its punctuation and nothing for a missing part (§2.7.3)", (runner) => {
    const at = (value) => references.headers(runner, "<r><h>\"Word\"</h></r>", "h { string-set: t " + value + " }")[0];
    assert.equal(at("content(first-letter)"), "[\"W]", "first letter");
    assert.equal(at("content(before) content(after) content(marker)"), "[]", "no pseudo-elements");
});

suite.test("string-set", "content(text) holds the text of the descendants without generated content (§2.7.3)", (runner) => {
    const at = references.headers(runner, "<r><h>a<n>b</n>c</h></r>",
        "h::before { content: \"B\" } h::after { content: \".\" } h { string-set: t content(text) }")[0];
    assert.equal(at, "[abc]");
});
