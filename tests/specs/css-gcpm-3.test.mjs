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

class Footnotes {
    render(runner, xml, css) {
        return runner.render({ xml, css: "p { display: block; margin: 0 } n { float: footnote } " + css });
    }
}

class Selection {
    // The margin box marks the pages that the selector matches.
    pages(runner, xml, css, selector) {
        const rendered = runner.render({
            xml, css: "p, d, k, c, t { display: block; margin: 0 } " + css + " @page { margin: 40px } @page " + selector
                + " { @top-center { content: \"MARK\" } }"
        });
        const found = [];
        for (let number = 1; number <= rendered.count; number++) {
            if (rendered.page(number).strings().includes("MARK")) {
                found.push(number);
            }
        }
        return found;
    }
}

const suite = new SpecSuite("css-gcpm-3");
const notes = new Footnotes();
const selection = new Selection();

suite.test("footnote-display", "stacks footnotes or runs them together", (runner) => {
    const at = (value) => {
        const page = notes.render(runner, "<r><p>a<n>one</n>b<n>two</n></p></r>", "n { footnote-display: " + value + " }").page();
        return [page.find("one").y, page.find("two").y];
    };
    const block = at("block");
    assert.ok(block[1] - block[0] > 10, "block stacks");
    assert.ok(block[0] > 500, "at the foot of the page");
    const inline = at("inline");
    Expect.near(inline[1], inline[0], "inline shares a line");
    const compact = at("compact");
    Expect.near(compact[1], compact[0], "short notes share a line when compact");
});

suite.test("footnote-policy", "chooses what moves when a footnote does not fit", (runner) => {
    // Lines of 20px on 100px pages: the fifth line's footnote cannot fit under it.
    const render = (value, widows = 1) => notes.render(runner, "<r><p>l1<br/>l2</p><p>l3<br/>l4<br/>l5<n>note</n></p><p>end</p></r>",
        "@page { size: 400px 100px } br::before { content: \"\\A\"; white-space: pre } p { orphans: 1; widows: " + widows + " } n { footnote-policy: " + value + " }");
    const auto = render("auto");
    assert.ok(auto.pageOf("note") >= auto.pageOf("l5"), "a body is never before its reference");
    const line = render("line");
    assert.equal(line.pageOf("l5"), 2, "line moves the line");
    assert.equal(line.pageOf("note"), 2, "with its note");
    assert.equal(line.pageOf("l4"), 1, "earlier lines stay");
    assert.equal(render("line", 2).pageOf("l4"), 2, "widows move the break to an earlier line");
    const block = render("block");
    assert.equal(block.pageOf("l3"), 2, "block moves the whole paragraph");
    assert.equal(block.pageOf("l2"), 1, "the paragraph before it stays");
});

suite.test(["@footnote", "::footnote-call", "::footnote-marker"], "numbers calls and markers in document order", (runner) => {
    const page = notes.render(runner, "<r><p>a<n>one</n>b<n>two</n></p></r>", "").page();
    const text = page.strings().join("");
    assert.match(text, /^a1b2/, "a call replaces each element");
    assert.ok(text.indexOf("one") < text.indexOf("two"), "bodies in document order");
    assert.match(text, /1\.? ?one.*2\.? ?two/, "a marker precedes each body");
    assert.ok(page.find("1").size < 20 || page.find("1").y < page.find("a").y, "the call is a superscript");
    const styled = notes.render(runner, "<r><p>a<n>one</n></p></r>",
        "::footnote-call { content: \"[\" counter(footnote) \"]\" } ::footnote-marker { content: \"(\" counter(footnote) \")\" }").page();
    assert.match(styled.strings().join(""), /^a\[1\].*\(1\) ?one/, "styled by their pseudo-elements");
});

suite.test("@footnote", "places the area against the bottom of the page area", (runner) => {
    const page = notes.render(runner, "<r><p>a<n>one</n></p></r>", "@page { margin: 50px; @footnote { height: 40px; background-color: red } }").page();
    const area = page.box("#ff0000");
    Expect.near(area.y + area.height, 550, "bottom margin edge");
    Expect.near(area.height, 40, "height");
    assert.equal(notes.render(runner, "<r><p>a</p></r>", "@page { @footnote { height: 40px; background-color: red } }").page().boxes("#ff0000").length,
        0, "no area without footnotes");
});

suite.test("@footnote", "is limited by max-height", (runner) => {
    const rendered = notes.render(runner, "<r><p>a<n>one</n>b<n>two</n>c<n>three</n></p><p>end</p></r>", "@page { @footnote { max-height: 45px } }");
    assert.equal(rendered.pageOf("one"), 1);
    assert.ok(rendered.pageOf("three") > 1, "the third note does not fit");
});

suite.test("::footnote-call", "uses the footnote counter with any counter style", (runner) => {
    const styled = "::footnote-call { content: counter(footnote, symbols(\"*\" \"+\")) } "
        + "::footnote-marker { content: counter(footnote, symbols(\"*\" \"+\")) }";
    const text = notes.render(runner, "<r><p>a<n>one</n>b<n>two</n></p></r>", styled).page().strings().join("");
    assert.match(text, /^a\*b\+/, "calls");
    assert.match(text, /\* ?one.*\+ ?two/, "markers");
});

suite.test(["@footnote", "::footnote-call"], "restarts the counter on each page when the page resets it", (runner) => {
    const rendered = notes.render(runner, "<r><p>a<n>one</n></p><p class=\"b\">b<n>two</n></p></r>",
        "@page { counter-reset: footnote } p:last-child { break-before: page } ::footnote-call { content: \"[\" counter(footnote) \"]\" }");
    assert.match(rendered.page(1).strings().join(""), /a\[1\]/);
    assert.match(rendered.page(2).strings().join(""), /b\[1\]/);
});

suite.test("::footnote-marker", "takes an ::after pseudo-element", (runner) => {
    const page = notes.render(runner, "<r><p>a<n>one</n></p></r>",
        "::footnote-marker { content: counter(footnote) } ::footnote-marker::after { content: \") \" }").page();
    assert.match(page.strings().join(""), /1\) ?one/);
});

suite.test("position", "removes a running element from the flow for element() in a margin box", (runner) => {
    const page = notes.render(runner, "<r><h>Head</h><p>body</p></r>",
        "@page { margin: 50px; @top-center { content: element(title) } } h { display: block; position: running(title) }").page();
    assert.equal(page.strings().filter((text) => text.includes("Head")).length, 1, "shown once");
    assert.ok(page.find("Head").y < 50, "in the top margin");
    assert.ok(page.find("body").y < 80, "no space is left behind");
});

suite.test("position", "chooses which running element element() shows", (runner) => {
    const at = (keyword) => {
        const rendered = notes.render(runner, "<r><p>x</p><h>one</h><h>two</h><p class=\"b\">y</p></r>",
            "@page { margin: 50px; @top-center { content: element(title" + keyword + ") } } h { display: block; position: running(title) } "
            + "p:last-child { break-before: page }");
        return [1, 2].map((number) => rendered.page(number).strings().filter((text) => text === "one" || text === "two").join());
    };
    assert.deepEqual(at(""), ["one", "two"], "first by default");
    assert.deepEqual(at(", first"), ["one", "two"], "first");
    assert.deepEqual(at(", last"), ["two", "two"], "last");
    assert.deepEqual(at(", start"), ["", "two"], "start");
    assert.deepEqual(at(", first-except"), ["", "two"], "first-except");
});

suite.test("footnote-display", "is block by default and keeps long compact notes apart", (runner) => {
    const at = (css) => {
        const page = notes.render(runner, "<r><p>a<n>first note that is long enough</n>b<n>second note that is long enough</n></p></r>", css).page();
        return page.find("second").y - page.find("first").y;
    };
    assert.ok(at("") > 10, "initial value");
    assert.ok(at("n { footnote-display: compact }") > 10, "compact");
    assert.ok(at("n { footnote-display: inline; footnote-display: run-in }") < 1, "unknown value");
});

suite.test("footnote-policy", "honors orphans when it moves a line", (runner) => {
    const rendered = notes.render(runner, "<r><p>l1<br/>l2</p><p>l3<br/>l4<br/>l5<n>note</n></p><p>end</p></r>",
        "@page { size: 400px 100px } br::before { content: \"\\A\"; white-space: pre } p { orphans: 3; widows: 1 } n { footnote-policy: line }");
    assert.equal(rendered.pageOf("l3"), 2, "two lines cannot stay behind");
    assert.equal(rendered.pageOf("note"), 2, "with the note");
});

suite.test("@footnote", "ignores max-height on a page that holds only footnotes", (runner) => {
    const rendered = notes.render(runner, "<r><p>a<n>one</n>b<n>two</n>c<n>three</n>d<n>four</n>e<n>five</n></p></r>",
        "@page { @footnote { max-height: 45px } }");
    assert.equal(rendered.pageOf("two"), 1);
    assert.equal(rendered.pageOf("three"), 2);
    assert.equal(rendered.pageOf("five"), 2, "all the remaining notes");
    assert.equal(rendered.count, 2);
});

suite.test("::footnote-call", "keeps the number of its place in the document when the body moves", (runner) => {
    const rendered = notes.render(runner, "<r><p>a<n>one</n>b<n>two</n>c<n>three</n></p></r>", "@page { @footnote { max-height: 45px } }");
    assert.match(rendered.page(1).strings()[0], /^a1b2c3$/, "calls");
    assert.match(rendered.page(2).strings().join(""), /^3\.? ?three$/, "marker");
});

suite.test("::footnote-call", "keeps counting across pages when nothing resets the counter", (runner) => {
    const rendered = notes.render(runner, "<r><p>a<n>one</n></p><p>b<n>two</n></p></r>",
        "@page { counter-reset: none } p:last-child { break-before: page }");
    assert.equal(rendered.page(2).strings()[0], "b2");
});

suite.test("::footnote-marker", "is an inline marker inside the body by default", (runner) => {
    const page = notes.render(runner, "<r><p>a<n>one</n></p></r>", "@page { margin: 50px }").page();
    const body = page.lines().find((line) => line.text.includes("one"));
    assert.match(body.text, /^1\.? ?one$/, "on the line of the body");
    Expect.near(body.x, 50, "inside the footnote area");
});

suite.test(["::footnote-call", "::footnote-marker"], "are styled separately and content none removes them", (runner) => {
    const render = (css) => notes.render(runner, "<r><p>a<n>one</n></p></r>", css).page();
    const colored = render("::footnote-call { color: #ff0000 } ::footnote-marker { color: #0000ff }");
    assert.equal(colored.strings("#ff0000").join(""), "1", "call color");
    assert.match(colored.strings("#0000ff").join(""), /^1/, "marker color");
    assert.deepEqual(render("::footnote-call { content: none }").strings().filter((text) => text.startsWith("a")), ["a"], "no call");
    assert.ok(render("::footnote-marker { content: none }").strings().includes("one"), "no marker");
});

suite.test("string-set", "takes counters() and collapses the white space of content()", (runner) => {
    const header = (xml, css) => notes.render(runner, xml,
        "@page { margin: 40px 0; @top-left { content: \"[\" string(t) \"]\" } } h { display: block } " + css).page().strings()[0];
    assert.equal(header("<r><p><p><h>x</h></p></p></r>",
        "p { counter-reset: s; counter-increment: s } h { string-set: t counters(s, \".\") }"), "[1.1]", "counters()");
    assert.equal(header("<r><h>a    b</h></r>", "h { white-space: pre; string-set: t content() }"), "[a b]", "as white-space: normal");
});

suite.test("position", "takes a running element with its pseudo-elements, descendants and inherited style", (runner) => {
    const rendered = notes.render(runner, "<r><d><h><i>Miranda</i> in Context</h></d><p>body</p><p class=\"b\">more</p></r>",
        "@page { margin: 50px; @top-center { content: element(heading) } } d { display: block; color: #ff0000 } "
        + "h { display: block; position: running(heading) } h::before { content: counter(page) \" / \" } h::after { content: \".\" } "
        + "i { color: #0000ff } p:last-child { break-before: page }");
    const first = rendered.page(1);
    assert.ok(first.strings().includes("1 / Miranda in Context."), "pseudo-elements");
    assert.equal(first.strings("#0000ff").join(""), "Miranda", "descendants keep their style");
    assert.match(first.strings("#ff0000").join(""), /in Context\./, "inherits from its place in the document");
    assert.ok(rendered.page(2).strings().includes("2 / Miranda in Context."), "stays for later pages");
    assert.equal(first.strings().filter((text) => text.includes("Miranda")).length, 1, "nothing left in the flow");
});

suite.test("content", "does not combine element() with other values", (runner) => {
    const page = notes.render(runner, "<r><h>Head</h><p>body</p></r>",
        "@page { margin: 50px; @top-center { content: \"plain\"; content: element(t) \"y\" } } h { display: block; position: running(t) }").page();
    assert.equal(page.strings()[0], "plain");
});

suite.test("@page", ":nth() selects document pages by An+B", (runner) => {
    const xml = "<r><p>1</p><k>2</k><k>3</k><k>4</k></r>";
    const at = (selector, css = "") => selection.pages(runner, xml, "k { break-before: page } " + css, selector);
    assert.deepEqual(at(":nth(1)"), [1], "first page");
    assert.deepEqual(at(":nth(2n)"), [2, 4], "even pages");
    assert.deepEqual(at(":nth(2n+1)"), [1, 3], "odd pages");
    assert.deepEqual(at(":nth(n+3)"), [3, 4], "from the third");
    assert.deepEqual(at(":nth(3)", "k:last-child { counter-reset: page 3 }"), [3], "not the page counter");
});

suite.test("@page", ":nth() of a name counts within each page group", (runner) => {
    const at = (selector) => selection.pages(runner, "<r><d><p>1</p><k>2</k><k>3</k></d><d><p>4</p><k>5</k></d></r>",
        "d { page: A; break-before: page } k { break-before: page }", selector);
    assert.deepEqual(at(":nth(2 of A)"), [2, 5], "second page of every group");
    assert.deepEqual(at("A:nth(1)"), [1, 4], "on a named page");
    assert.deepEqual(at(":nth(1)"), [1], "without a name, the document page");
    assert.deepEqual(at(":first"), [1], ":first is not redefined");
});

suite.test("@page", "a page may belong to several page groups", (runner) => {
    const at = (selector) => selection.pages(runner, "<r><d><p>1</p><k>2</k><c><p>3</p><k>4</k></c></d></r>",
        "d { page: A; break-before: page } c { page: B; break-before: page } k { break-before: page }", selector);
    assert.deepEqual(at(":nth(3 of A)"), [3], "page of the outer group");
    assert.deepEqual(at(":nth(1 of B)"), [3], "first page of the inner group");
    assert.deepEqual(at(":nth(3)"), [3], "document page");
});

suite.test("@page", "a group keeps counting through pages of another name", (runner) => {
    const found = selection.pages(runner, "<r><d><p>1</p><t>2</t></d><d><p>3</p><t>4</t></d></r>",
        "d { page: body; break-before: page } t { page: broadside; break-before: page }", ":nth(2 of body)");
    assert.deepEqual(found, [2, 4]);
});
