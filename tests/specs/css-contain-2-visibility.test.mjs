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

const RED = "#ff0000";
const BLUE = "#0000ff";

class Visibility {
    page(runner, xml, css) {
        return runner.render({ xml, css }).page();
    }

    hidden(runner, xml, css = "") {
        return this.page(runner, xml, "p { display: block; content-visibility: hidden } " + css);
    }
}

const suite = new SpecSuite("css-contain-2-visibility");
const visibility = new Visibility();

suite.test("content-visibility: auto", "sizes the box with its contents, as in the example (§4, §4.6)", (runner) => {
    const height = (content) => visibility.page(runner, "<r><p><a/></p></r>", "p { display: block; content-visibility: auto; min-height: 50px;"
        + " background: red } a { display: block; height: " + content + " }").box(RED).height;
    Expect.near(height("20px"), 50, "minimum height");
    Expect.near(height("80px"), 80, "height of the contents");
});

suite.test("content-visibility: auto", "paints the contents on every page (§4)", (runner) => {
    const rendered = runner.render({
        xml: "<r><p>one</p><p>two</p><p>six</p></r>",
        css: "p { display: block; content-visibility: auto } p + p { break-before: page }"
    });
    assert.deepEqual([1, 2, 3].map((number) => rendered.page(number).text()), ["one", "two", "six"]);
});

suite.test("content-visibility: auto", "adds its containments to those of contain (§4)", (runner) => {
    const page = visibility.page(runner, "<r><p><a/></p></r>", "p { display: block; width: 50px; min-height: 10px; background: red;"
        + " content-visibility: auto; contain: size } a { display: block; width: 150px; height: 50px; background: blue }");
    Expect.box(page.box(RED), { width: 50, height: 10 }, "size containment from contain");
    Expect.box(page.box(BLUE), { width: 50, height: 10 }, "paint containment from content-visibility");
});

suite.test("content-visibility: hidden", "skips text, floats and generated content (§4)", (runner) => {
    const page = visibility.hidden(runner, "<r><p>text<i>inline</i><f>float</f></p><q>after</q></r>", "f { float: left } q { display: block } "
        + "p::before { content: \"before\" } p::after { content: \"end\" }");
    assert.deepEqual(page.strings(), ["after"]);
});

suite.test("content-visibility: hidden", "is not undone by a descendant (§4, §4.1)", (runner) => {
    const page = visibility.hidden(runner, "<r><p><a>inside</a></p></r>", "p { height: 50px } a { display: block; content-visibility: visible;"
        + " visibility: visible; background: blue }");
    assert.deepEqual(page.strings(), [], "text");
    assert.equal(page.boxes(BLUE).length, 0, "background");
});

suite.test("content-visibility: hidden", "skips the drawing of an svg element (§4)", (runner) => {
    const page = visibility.page(runner, "<r><svg xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"50\" height=\"50\" fill=\"blue\"/></svg></r>",
        "svg { display: block; width: 100px; height: 60px; background: red; content-visibility: hidden }");
    assert.equal(page.boxes(BLUE).length, 0, "contents");
    Expect.box(page.box(RED), { width: 100, height: 60 }, "the box itself");
});

suite.test("content-visibility: hidden", "skips footnotes and running elements (§4)", (runner) => {
    const strings = (value) => runner.render({
        xml: "<r><p>text<n>note</n><h>head</h></p><q>after</q></r>",
        css: "@page { margin: 50px; @top-center { content: element(title) } } p, q { display: block } n { float: footnote } "
            + "h { position: running(title) } p { height: 20px; content-visibility: " + value + " }"
    }).page().text();
    const shown = strings("visible");
    assert.ok(shown.includes("note") && shown.includes("head"), "visible");
    const hidden = strings("hidden");
    assert.ok(!hidden.includes("note"), "footnote");
    assert.ok(!hidden.includes("head"), "running element");
    assert.ok(hidden.includes("after"), "what follows is painted");
});

suite.test("content-visibility: hidden", "keeps the skipped contents out of links and bookmarks (§4)", (runner) => {
    const render = (value) => runner.render({
        xml: "<r><p><x>go</x><h>Title</h></p></r>",
        css: "p, h { display: block } p { height: 40px; content-visibility: " + value + " } x { -csspager-link: \"https://example.org/\" } "
            + "h { bookmark-level: 1; bookmark-label: content() }"
    });
    assert.equal(render("visible").page().links().length, 1, "link when visible");
    assert.equal(render("visible").outlines().length, 1, "bookmark when visible");
    assert.equal(render("hidden").page().links().length, 0, "link");
    assert.equal(render("hidden").outlines().length, 0, "bookmark");
});

suite.test("content-visibility: hidden", "keeps counters and quotes of the skipped contents inside (§4)", (runner) => {
    const page = visibility.hidden(runner, "<r><p><a/></p><a/></r>", "r { counter-reset: c; quotes: \"<\" \">\" \"(\" \")\" } a { display: block;"
        + " counter-increment: c } a::before { content: open-quote counter(c) }");
    assert.deepEqual(page.strings(), ["<1"]);
});

suite.test("content-visibility: hidden", "keeps the box on one page (§4)", (runner) => {
    const rendered = runner.render({
        xml: "<r><s/><p>text</p></r>",
        css: "s, p { display: block } s { height: 550px } p { height: 100px; background: red; content-visibility: hidden }"
    });
    assert.equal(rendered.page(1).boxes(RED).length, 0, "first page");
    Expect.box(rendered.page(2).box(RED), { y: 0, height: 100 }, "second page");
});

suite.test("content-visibility: hidden", "leaves the box without a baseline (§4)", (runner) => {
    const page = visibility.page(runner, "<r><p>in</p>out</r>", "p { display: inline-block; width: 24px; height: 60px; background: red;"
        + " content-visibility: hidden }");
    const box = page.box(RED);
    Expect.near(page.find("out").y, box.y + box.height, "aligned by its bottom edge");
});

suite.test("content-visibility: hidden", "keeps the size of cells and tables, which have no size containment (§4, §3.1)", (runner) => {
    for (const display of ["table-cell", "table", "inline-table"]) {
        const page = visibility.page(runner, "<r><p><a/></p></r>", "p { display: " + display + "; background: red; content-visibility: hidden } "
            + "a { display: block; width: 150px; height: 50px; background: blue }");
        Expect.box(page.box(RED), { width: 150, height: 50 }, display);
        assert.equal(page.boxes(BLUE).length, 0, display + ": contents");
    }
});

suite.test("content-visibility: hidden", "has no effect on contents, row groups and ruby annotations (§4)", (runner) => {
    const strings = (xml, css) => visibility.page(runner, xml, css + " h { content-visibility: hidden }").strings().join(" ");
    assert.equal(strings("<r><h><a>shown</a></h></r>", "h { display: contents } a { display: block }"), "shown", "display: contents");
    assert.equal(strings("<r><t><h><w><d>shown</d></w></h></t></r>", "t { display: table } h { display: table-row-group } "
        + "w { display: table-row } d { display: table-cell }"), "shown", "row group");
    assert.ok(strings("<r><u>base<h>shown</h></u></r>", "u { display: ruby } h { display: ruby-text }").includes("shown"), "ruby annotation");
});

suite.test("content-visibility: hidden", "takes its size from contain-intrinsic-size (§4.2)", (runner) => {
    const page = visibility.page(runner, "<r><p><a/></p></r>", "p { display: inline-block; background: red; content-visibility: hidden;"
        + " contain-intrinsic-size: auto 300px 200px } a { display: block; width: 50px; height: 50px }");
    Expect.box(page.box(RED), { width: 300, height: 200 });
});

suite.test("content-visibility: hidden", "lets the box be positioned, as in the example (§4.6)", (runner) => {
    const page = visibility.page(runner, "<r><p><a/></p></r>", "p { display: block; content-visibility: hidden; position: relative; left: 10px;"
        + " top: 20px; width: 50px; min-height: 30px; background: red } a { display: block; position: relative; left: 1px; top: 2px; width: 100px;"
        + " height: 200px; background: blue }");
    Expect.box(page.box(RED), { x: 10, y: 20, width: 50, height: 30 }, "the box");
    assert.equal(page.boxes(BLUE).length, 0, "its child");
});
