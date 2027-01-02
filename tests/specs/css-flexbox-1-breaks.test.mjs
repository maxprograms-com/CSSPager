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

const BLUE = "#0000ff";

class FlexBreaks {
    render(runner, css, xml = "<r><c><a>1</a><b>2</b><d>3</d></c></r>") {
        return runner.render({
            xml, css: "@page { size: 400px 100px } c { display: flex; width: 300px } a, b, d, p { display: block; height: 20px; break-inside: avoid }"
                + " a, b, d { width: 100px } " + css
        });
    }

    pages(runner, css, xml) {
        return this.render(runner, css, xml).pages.map((page) => page.strings());
    }
}

const suite = new SpecSuite("css-flexbox-1-breaks");
const fixture = new FlexBreaks();

suite.test("break-after", "applies to the line that holds the item after reordering (§10)", (runner) => {
    const pages = fixture.pages(runner, "c { flex-wrap: wrap } a, b, d { flex: 0 0 150px } d { order: -1; break-after: page }");
    assert.deepEqual(pages, [["3 1"], ["2"]]);
});

suite.test("break-before", "avoid on an item keeps its line with the one before (§10)", (runner) => {
    const lines = "c { flex-wrap: wrap } a, b, d { flex: 0 0 300px; height: 40px } ";
    assert.deepEqual(fixture.pages(runner, lines), [["1", "2"], ["3"]], "without it");
    assert.deepEqual(fixture.pages(runner, lines + "d { break-before: avoid }"), [["1"], ["2", "3"]], "lines of a row");
    assert.deepEqual(fixture.pages(runner, "c { flex-direction: column } a, b, d { height: 40px } b { break-after: avoid }"), [["1"], ["2", "3"]],
        "items of a column");
});

suite.test("break-before", "propagation to the container leaves its computed value alone (§10)", (runner) => {
    const css = "a { break-before: page } @container style(break-before: auto) { a { color: " + BLUE + " } }";
    const rendered = fixture.render(runner, css, "<r><p>p</p><c><a>1</a></c></r>");
    assert.deepEqual(rendered.pages.map((page) => page.strings()), [["p"], ["1"]]);
    assert.equal(rendered.page(2).glyphs(BLUE).length, 1, "auto on the container");
});

suite.test("flex-direction", "rows and columns are relative to the flow of the pages (§10)", (runner) => {
    const css = "c { writing-mode: vertical-lr; height: auto } a, b, d { writing-mode: horizontal-tb; flex: none } ";
    assert.deepEqual(fixture.pages(runner, css + "b { break-before: page }"), [["1"], ["2", "3"]], "a vertical row runs down the pages");
    assert.deepEqual(fixture.pages(runner, css + "c { flex-direction: column } d { break-before: page }", "<r><p>p</p><c><a>1</a><b>2</b><d>3</d></c></r>"),
        [["p"], ["1 2 3"]], "a vertical column is one line across the page");
});

suite.test("break-before", "the same rules apply to the columns of a multi-column container (§10)", (runner) => {
    const page = fixture.render(runner, "m { display: block; width: 400px; column-count: 2; column-gap: 0; column-fill: auto; height: 80px }"
        + " c { width: auto; flex-direction: column } b { break-before: column }", "<r><m><c><a>1</a><b>2</b><d>3</d></c></m></r>").page();
    for (const [text, x] of [["1", 0], ["2", 200], ["3", 200]]) {
        Expect.near(page.find(text).x, x, "item " + text);
    }
});

suite.test("break-inside", "an item breaks between its own lines beside a sibling that ends before (§10)", (runner) => {
    const pages = fixture.pages(runner, "c { align-items: flex-start } a { height: auto; break-inside: auto } i { display: block; height: 40px; break-inside: avoid }",
        "<r><c><a><i>1</i><i>2</i><i>3</i></a><b>s</b></c></r>");
    assert.deepEqual(pages, [["1 s", "2"], ["3"]]);
});

suite.test("flex-grow", "after a break the items share the height that the earlier fragments left (§10)", (runner) => {
    // CSS Fragmentation 4, 5.3: the content box of the first fragment fills its page of 100px.
    const rendered = fixture.render(runner, "c { flex-direction: column; height: 150px } a { height: 40px } b { height: auto; flex: 1; break-before: page; background: "
        + BLUE + " }", "<r><c><a>1</a><b>2</b></c></r>");
    assert.deepEqual(rendered.pages.map((page) => page.strings()), [["1"], ["2"]]);
    Expect.box(rendered.page(2).box(BLUE), { y: 0, height: 50 }, "150px less the first page");
});

suite.test("flex-grow", "after a break a negative available height is zero (§10)", (runner) => {
    const rendered = fixture.render(runner, "c { flex-direction: column; height: 80px } a { height: 40px } b { height: auto; min-height: 0; flex: 1; break-before: page;"
        + " background: " + BLUE + " }", "<r><c><a>1</a><b>2</b></c></r>");
    assert.deepEqual(rendered.pages.map((page) => page.strings()), [["1"], ["2"]], "the text overflows its item");
    assert.equal(rendered.page(2).has(BLUE), false, "an item without height");
});

suite.test("flex-wrap", "a multi-line column that breaks shows every item once, whatever the order of its lines (§10)", (runner) => {
    // The program may give each fragment its own stack of lines, so the page of the later items is open.
    const pages = fixture.pages(runner, "c { flex-flow: column wrap; height: 150px } a, b, d { flex: none; height: 60px }");
    assert.ok(pages[0].join(" ").includes("1"), "the first item is on the first page");
    assert.deepEqual(pages.flat().join(" ").split(" ").sort(), ["1", "2", "3"]);
});

suite.test("flex-direction", "a container stays on the page when some of its items fit (§10)", (runner) => {
    const xml = "<r><p>p</p><c><a>1</a><b>2</b></c></r>";
    assert.deepEqual(fixture.pages(runner, "p { height: 70px } c { flex-direction: column }", xml), [["p", "1"], ["2"]], "column");
    assert.deepEqual(fixture.pages(runner, "p { height: 70px } c { flex-wrap: wrap } a, b { flex: 0 0 300px }", xml), [["p", "1"], ["2"]], "lines of a row");
});
