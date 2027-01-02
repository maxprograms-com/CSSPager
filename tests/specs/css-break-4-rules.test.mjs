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
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const COLUMNS = "g { column-count: 2; column-gap: 0; column-fill: auto } ";
const REGIONS = "s { display: block; flow-into: story } g, h { display: block; flow-from: story; width: 100px; height: 40px } "
    + "h { margin-left: 200px } i { display: block; white-space: pre; orphans: 1; widows: 1 } ";

class Breaks {
    render(runner, css, content, files = {}) {
        // Pages of 100px hold five 20px lines, which makes every break position predictable.
        return runner.render({
            xml: "<r>" + content + "</r>", files: files,
            css: "@page { size: 400px 100px; margin: 0 } a, b, d, g { display: block } " + css
        });
    }

    lines(element, prefix, count) {
        return Array.from({ length: count }, (unused, i) => "<" + element + ">" + prefix + (i + 1) + "</" + element + ">").join("");
    }

    broken(prefix, count) {
        return Array.from({ length: count }, (unused, i) => prefix + (i + 1)).join("&#10;");
    }

    pages(document) {
        return document.pages.map((page) => page.strings());
    }

    row(page, text) {
        return Math.floor(page.find(text).y / 20);
    }
}

const suite = new SpecSuite("css-break-4-rules");
const breaks = new Breaks();

suite.test(["break-after", "break-inside", "widows"], "the CSS-wide keywords are accepted", (runner) => {
    const content = "<g><b>one</b><a>two</a></g>";
    const inherited = breaks.render(runner, "g { break-after: page } b { break-after: inherit }", content);
    assert.deepEqual(breaks.pages(inherited), [["one"], ["two"]], "break-after inherit");
    const grouped = breaks.lines("a", "a", 3) + "<g>" + breaks.lines("b", "b", 3) + "</g>";
    for (const value of ["initial", "unset", "revert"]) {
        assert.equal(breaks.render(runner, "b { break-after: page; break-after: " + value + " }", content).count, 1, "break-after " + value);
        const inside = breaks.render(runner, "g { break-inside: avoid; break-inside: " + value + " }", grouped);
        assert.deepEqual(breaks.pages(inside)[0], ["a1", "a2", "a3", "b1", "b2"], "break-inside " + value);
    }
    const text = breaks.lines("a", "a", 2) + "<d>" + breaks.broken("b", 4) + "</d>";
    const widows = (value) => breaks.pages(breaks.render(runner,
        "r { orphans: 1; widows: 3 } d { white-space: pre; widows: 1; widows: " + value + " }", text))[1];
    assert.deepEqual(widows("initial"), ["b3", "b4"], "widows initial");
    assert.deepEqual(widows("unset"), ["b2", "b3", "b4"], "widows unset");
    assert.deepEqual(widows("inherit"), ["b2", "b3", "b4"], "widows inherit");
});

suite.test(["margin-break", "box-decoration-break"], "the CSS-wide keywords are accepted", (runner) => {
    const top = (css) => breaks.render(runner, "b { margin-top: 30px; background: " + RED + " } " + css,
        breaks.lines("a", "a", 4) + "<b>x</b>").page(2).box(RED).y;
    const edge = (css) => breaks.render(runner, "g { border: 5px solid " + BLUE + " } " + css,
        "<g>" + breaks.lines("b", "b", 7) + "</g>").page(2).colorAt(200, 2);
    for (const value of ["initial", "unset", "revert"]) {
        Expect.near(top("b { margin-break: keep; margin-break: " + value + " }"), 0, "margin-break " + value);
        Expect.color(edge("g { box-decoration-break: clone; box-decoration-break: " + value + " }"), "#ffffff", "decoration " + value);
    }
    Expect.near(top("r { margin-break: keep } b { margin-break: inherit }"), 30, "margin-break inherit");
    Expect.color(edge("r { box-decoration-break: clone } g { box-decoration-break: inherit }"), BLUE, "decoration inherit");
});

suite.test(["break-before", "break-after", "break-inside", "box-decoration-break"], "take a single keyword", (runner) => {
    for (const value of ["page left", "avoid page", "avoid-page avoid-column", "none"]) {
        const document = breaks.render(runner, "b { break-before: " + value + " } a { break-after: " + value + " }", "<a>one</a><b>two</b>");
        assert.equal(document.count, 1, value);
    }
    const inside = breaks.render(runner, "g { break-inside: avoid-page avoid-column; break-inside: page }",
        breaks.lines("a", "a", 3) + "<g>" + breaks.lines("b", "b", 3) + "</g>");
    assert.deepEqual(breaks.pages(inside)[0], ["a1", "a2", "a3", "b1", "b2"], "break-inside");
    const decoration = breaks.render(runner, "g { border: 5px solid " + BLUE + "; box-decoration-break: slice clone }",
        "<g>" + breaks.lines("b", "b", 7) + "</g>");
    Expect.color(decoration.page(2).colorAt(200, 2), "#ffffff", "box-decoration-break");
});

suite.test("break-before", "pages break along the block flow direction of the root element", (runner) => {
    const vertical = "@page { size: 100px 400px } r { writing-mode: vertical-rl } ";
    const unforced = breaks.render(runner, vertical + "a:nth-child(6) { background: " + RED + " }", breaks.lines("a", "a", 7));
    assert.equal(unforced.count, 2, "five lines to a page");
    assert.equal(unforced.page(1).boxes(RED).length, 0, "the sixth line is not on the first page");
    Expect.box(unforced.page(2).box(RED), { x: 80, y: 0, width: 20 }, "it starts the second");
    const forced = breaks.render(runner, vertical + "a:nth-child(2) { break-before: page; background: " + RED + " }",
        breaks.lines("a", "a", 2));
    assert.equal(forced.page(1).boxes(RED).length, 0, "forced break");
    Expect.box(forced.page(2).box(RED), { x: 80, y: 0 }, "after the forced break");
});

suite.test("break-inside", "a table perpendicular to the page flow breaks between its columns", (runner) => {
    const document = breaks.render(runner, "t { display: table; writing-mode: vertical-rl; border-spacing: 0 } h { display: table-row } "
        + "a, b, d { display: table-cell; inline-size: 40px } b { background: " + RED + " } d { background: " + BLUE + " }",
        "<t><h><a>x</a><b>x</b><d>x</d></h></t>");
    Expect.box(document.page(1).box(RED), { y: 40, height: 40 }, "second column");
    assert.equal(document.page(1).boxes(BLUE).length, 0, "the third column is not split");
    Expect.box(document.page(2).box(BLUE), { y: 0, height: 40 }, "third column");
});

suite.test("break-inside", "columns perpendicular to the page flow are not split when a break between them is possible", (runner) => {
    const document = breaks.render(runner, "g { writing-mode: vertical-rl; width: 20px; height: 160px; column-count: 4; column-gap: 0; "
        + "column-fill: auto } b { background: " + RED + " } d { background: " + BLUE + " }", "<g><a>x</a><b>x</b><d>x</d><a>x</a></g>");
    Expect.box(document.page(1).box(RED), { y: 40, height: 40 }, "second column");
    assert.equal(document.page(1).boxes(BLUE).length, 0, "third column on the first page");
    Expect.box(document.page(2).box(BLUE), { y: 0, height: 40 }, "third column");
});

suite.test("break-inside", "pages break between the rows of a multi-column container and its spanners", (runner) => {
    const document = breaks.render(runner, "g { column-count: 2; column-gap: 0 } h { display: block; column-span: all }",
        "<g>" + breaks.lines("b", "b", 8) + "<h>span</h>" + breaks.lines("d", "c", 2) + "</g>");
    assert.equal(document.count, 2);
    assert.equal(breaks.row(document.page(1), "span"), 4, "the spanner ends the first page");
    Expect.near(document.page(2).find("c1").x, 0, "new row, first column");
    Expect.near(document.page(2).find("c2").x, 200, "new row, second column");
});

suite.test("break-before", "a forced break in a float leaves an adjacent float alone and makes its own float taller", (runner) => {
    const document = breaks.render(runner, "f, h { display: block; float: left; width: 100px } b { break-before: page } g { clear: left }",
        "<f><a>f1</a><b>f2</b></f><h><d>x1</d><d>x2</d><d>x3</d></h><g>after</g>");
    Expect.near(document.page(1).find("x3").x, 100, "adjacent float");
    assert.equal(breaks.row(document.page(1), "x3"), 2, "adjacent float line");
    assert.equal(breaks.row(document.page(2), "f2"), 0, "the float continues");
    assert.equal(breaks.row(document.page(2), "after"), 1, "content cleared of the taller float");
});

suite.test("break-inside", "absolutely positioned boxes fragment in parallel", (runner) => {
    const document = breaks.render(runner, "f, h { display: block; position: absolute; top: 0; left: 0 } h { top: 40px; left: 200px }",
        "<f>" + breaks.lines("b", "b", 7) + "</f><h>" + breaks.lines("d", "c", 5) + "</h>");
    assert.equal(document.count, 2);
    for (const [text, x] of [["b6", 0], ["c4", 200]]) {
        Expect.near(document.page(2).find(text).x, x, text);
        assert.equal(breaks.row(document.page(2), text), 0, text + " line");
    }
});

suite.test(["break-inside", "break-before"], "a region cut by a page boundary has a page break there, not a region break", (runner) => {
    const render = (css) => breaks.render(runner, "s { display: block; flow-into: story } p { display: block; height: 60px } "
        + "g { flow-from: story; height: 140px } i { display: block; white-space: pre; orphans: 1; widows: 1; " + css + " }",
        "<s><a>x1</a><i>x2&#10;x3</i></s><p/><g/>");
    assert.equal(render("").pageOf("x2"), 1, "auto");
    assert.equal(render("break-inside: avoid-region").pageOf("x2"), 1, "avoid-region");
    assert.equal(render("break-inside: avoid-page").pageOf("x2"), 2, "avoid-page");
    assert.equal(render("break-before: page").pageOf("x2"), 2, "forced page break inside the region");
});

suite.test("break-inside", "a break between columns of different pages is a page break and a column break", (runner) => {
    const render = (value) => breaks.render(runner, COLUMNS + "h { display: block; break-inside: " + value + " }",
        "<g>" + breaks.lines("a", "a", 8) + "<h>" + breaks.lines("b", "b", 3) + "</h></g>");
    for (const value of ["avoid", "avoid-page", "avoid-column"]) {
        assert.equal(render(value).pageOf("b1"), 2, value);
    }
    for (const value of ["auto", "avoid-region"]) {
        assert.equal(render(value).pageOf("b1"), 1, value);
    }
});

for (const property of ["break-before", "break-after"]) {
    const selector = property === "break-before" ? "a:nth-child(6)" : "a:nth-child(5)";

    suite.test(property, "the avoid values hold back the type of break they name", (runner) => {
        const content = breaks.lines("a", "a", 6);
        for (const [value, page] of [["auto", 1], ["avoid", 2], ["avoid-page", 2], ["avoid-column", 1], ["avoid-region", 1]]) {
            const document = breaks.render(runner, selector + " { " + property + ": " + value + " }", content);
            assert.equal(document.pageOf("a5"), page, value + " between pages");
        }
        for (const [value, x] of [["auto", 0], ["avoid", 200], ["avoid-page", 0], ["avoid-column", 200], ["avoid-region", 0]]) {
            const page = breaks.render(runner, COLUMNS + selector + " { " + property + ": " + value + " }", "<g>" + content + "</g>").page(1);
            Expect.near(page.find("a5").x, x, value + " between columns");
            Expect.near(page.find("a6").x, 200, value + " second column");
        }
    });

    suite.test(property, "applies to every kind of block-level box", (runner) => {
        const content = property === "break-before" ? "<a>one</a><b>two</b>" : "<b>one</b><a>two</a>";
        for (const display of ["list-item; list-style: none", "table", "flex", "grid", "flow-root", "block; column-count: 2"]) {
            const document = breaks.render(runner, "b { display: " + display + "; " + property + ": page }", content);
            assert.deepEqual(breaks.pages(document), [["one"], ["two"]], display);
        }
    });

    suite.test(property, "does not apply to table cells, table columns or inline-level boxes", (runner) => {
        const table = "t { display: table } k { display: table-column } g { display: table-row } a, b { display: table-cell } ";
        for (const css of ["a, b { " + property + ": page }", "k { " + property + ": page }"]) {
            const document = breaks.render(runner, table + css, "<t><k/><k/><g><a>one</a><b>two</b></g></t>");
            assert.equal(document.count, 1, css);
        }
        for (const display of ["inline-block", "inline-table", "inline-flex", "inline-grid"]) {
            const document = breaks.render(runner, "s { display: " + display + "; " + property + ": page }", "<a>one <s>two</s> six</a>");
            assert.equal(document.count, 1, display);
        }
    });

    suite.test(property, "always breaks the innermost context and all breaks every one", (runner) => {
        const css = "g, h { display: block; column-count: 2; column-gap: 0; column-fill: auto } "
            + (property === "break-before" ? "b" : "a") + " { " + property + ": ";
        const content = "<g><h><a>one</a><b>two</b></h></g>";
        for (const value of ["always", "column"]) {
            const document = breaks.render(runner, css + value + " }", content);
            assert.equal(document.count, 1, value);
            Expect.near(document.page(1).find("two").x, 100, value + " moves to the second inner column");
        }
        for (const value of ["all", "page"]) {
            const document = breaks.render(runner, css + value + " }", content);
            assert.deepEqual(breaks.pages(document), [["one"], ["two"]], value);
            Expect.near(document.page(2).find("two").x, 0, value + " starts the first column again");
        }
    });
}

suite.test(["break-before", "break-after"], "left, right, recto and verso break pages from inside columns", (runner) => {
    for (const [value, count] of [["left", 2], ["verso", 2], ["right", 3], ["recto", 3]]) {
        for (const css of ["b { break-before: ", "a { break-after: "]) {
            const document = breaks.render(runner, COLUMNS + css + value + " }", "<g><a>one</a><b>two</b></g>");
            assert.equal(document.count, count, css + value);
            assert.equal(document.pageOf("two"), count, css + value + " target page");
        }
    }
});

suite.test(["break-before", "break-after"], "always is a region break in a region chain", (runner) => {
    for (const css of ["b { break-before: always }", "a { break-after: always }"]) {
        const document = breaks.render(runner, REGIONS + css, "<s><a>one</a><b>two</b></s><g/><h/>");
        assert.equal(document.count, 1, css);
        Expect.near(document.page(1).find("one").x, 0, css);
        Expect.near(document.page(1).find("two").x, 200, css);
    }
});

suite.test("break-inside", "only avoid and avoid-region hold back a region break", (runner) => {
    for (const [value, x] of [["avoid", 200], ["avoid-region", 200], ["avoid-page", 0], ["avoid-column", 0]]) {
        const page = breaks.render(runner, REGIONS + "i { break-inside: " + value + " }", "<s><a>one</a><i>two&#10;six</i></s><g/><h/>").page(1);
        Expect.near(page.find("two").x, x, value);
        Expect.near(page.find("six").x, 200, value + " second line");
    }
});

suite.test("break-after", "a forced break with nothing after it makes no page", (runner) => {
    for (const value of ["page", "always", "all", "left", "right"]) {
        assert.equal(breaks.render(runner, "a { break-after: " + value + " }", "<a>one</a>").count, 1, value);
    }
});

suite.test("break-after", "applies to floats", (runner) => {
    const document = breaks.render(runner, "f { display: block; float: left; break-after: page }", "<f>one</f><a>two</a>");
    assert.deepEqual(breaks.pages(document), [["one"], ["two"]]);
});

suite.test(["break-before", "break-after"], "propagation goes up through several containers", (runner) => {
    const css = "h { display: block } g { background: " + RED + " } ";
    const first = breaks.render(runner, css + "b { break-before: page }", "<a>one</a><g><h><b>two</b></h></g>");
    assert.equal(first.page(1).boxes(RED).length, 0, "break-before on a first child");
    assert.equal(first.pageOf("two"), 2);
    const last = breaks.render(runner, css + "b { break-after: page }", "<g><h><b>one</b></h></g><a>two</a>");
    assert.equal(last.pageOf("two"), 2);
    assert.equal(last.page(2).boxes(RED).length, 0, "break-after on a last child");
});

suite.test(["break-before", "break-after"], "propagation looks at in-flow children only", (runner) => {
    const css = "g { background: " + RED + " } f { display: block; float: left } i { display: block; position: absolute } ";
    for (const extra of ["<f>f</f>", "<i>f</i>"]) {
        const first = breaks.render(runner, css + "b { break-before: page }", "<a>one</a><g>" + extra + "<b>two</b></g>");
        assert.equal(first.page(1).boxes(RED).length, 0, "before " + extra);
        assert.equal(first.pageOf("two"), 2, "before " + extra);
        const last = breaks.render(runner, css + "b { break-after: page }", "<g><b>one</b>" + extra + "</g><a>two</a>");
        assert.equal(last.pageOf("two"), 2, "after " + extra);
        assert.equal(last.page(2).boxes(RED).length, 0, "after " + extra);
    }
});

suite.test(["break-before", "break-after"], "avoid values are propagated too", (runner) => {
    const css = "d { white-space: pre } ";
    const before = breaks.render(runner, css + "d { break-before: avoid }",
        breaks.lines("a", "a", 4) + "<b>keep</b><g><d>b1&#10;b2</d></g>");
    assert.deepEqual(breaks.pages(before), [["a1", "a2", "a3", "a4"], ["keep", "b1", "b2"]], "first child");
    const after = breaks.render(runner, css + "b { break-after: avoid }",
        breaks.lines("a", "a", 4) + "<g><b>keep</b></g><d>b1&#10;b2</d>");
    assert.deepEqual(breaks.pages(after), [["a1", "a2", "a3", "a4"], ["keep", "b1", "b2"]], "last child");
});

suite.test("break-before", "a break on the first row of a table is propagated to the table", (runner) => {
    const document = breaks.render(runner, "t { display: table; background: " + RED + " } g { display: table-row-group } "
        + "h { display: table-row; break-before: page } b { display: table-cell }", "<a>one</a><t><g><h><b>two</b></h></g></t>");
    assert.equal(document.page(1).boxes(RED).length, 0, "no part of the table stays behind");
    assert.equal(document.pageOf("two"), 2);
});

suite.test("break-before", "propagation stops at the nearest matching fragmentation context", (runner) => {
    const css = "g, h { display: block; column-count: 2; column-gap: 0; column-fill: auto } b { break-before: ";
    const content = "<g><a>one</a><h><b>two</b></h></g>";
    const column = breaks.render(runner, css + "column }", content);
    assert.equal(column.count, 1, "column");
    Expect.near(column.page(1).find("two").x, 0, "the outer columns do not break");
    assert.equal(breaks.row(column.page(1), "two"), 1, "the inner container stays below the first line");
    assert.equal(breaks.render(runner, css + "page }", content).pageOf("two"), 2, "a page break goes through both");
});

suite.test("break-before", "propagation does not change the computed value of the container", (runner) => {
    const document = breaks.render(runner, "b { break-before: page } d { break-before: inherit }",
        "<a>one</a><g><b>two</b><d>six</d></g>");
    assert.deepEqual(breaks.pages(document), [["one"], ["two", "six"]]);
});

suite.test(["break-before", "break-after"], "propagated values combine with those of the container", (runner) => {
    const count = (css) => breaks.render(runner, css, "<a>one</a><g><b>two</b></g>").count;
    assert.equal(count("g { break-before: avoid } b { break-before: page }"), 2, "a forced value wins over avoid on the container");
    assert.equal(count("g { break-before: page } b { break-before: avoid }"), 2, "a forced value wins over avoid on the child");
    assert.equal(count("a { break-after: right } g { break-before: right } b { break-before: left }"), 2, "left on the latest element");
    assert.equal(count("a { break-after: left } g { break-before: left } b { break-before: right }"), 3, "right on the latest element");
});

suite.test(["break-before", "break-after"], "recto and verso combine with left and right, the latest element winning", (runner) => {
    for (const [after, before, count] of [["recto", "verso", 2], ["verso", "recto", 3], ["right", "verso", 2], ["verso", "right", 3],
        ["recto", "left", 2], ["left", "recto", 3]]) {
        const document = breaks.render(runner, "a { break-after: " + after + " } b { break-before: " + before + " }", "<a>one</a><b>two</b>");
        assert.equal(document.count, count, after + " then " + before);
    }
});

suite.test(["break-before", "break-after"], "a page break and a column break on one break point are both honored", (runner) => {
    for (const [after, before] of [["column", "page"], ["page", "column"]]) {
        const document = breaks.render(runner, COLUMNS + "a { break-after: " + after + " } b { break-before: " + before + " }",
            "<g><a>one</a><b>two</b></g>");
        assert.deepEqual(breaks.pages(document), [["one"], ["two"]], after + " then " + before);
        Expect.near(document.page(2).find("two").x, 0, after + " then " + before);
    }
});

suite.test("break-inside", "applies to block-level boxes of every kind and to floats", (runner) => {
    const content = breaks.lines("a", "a", 3) + "<g>" + breaks.lines("b", "b", 3) + "</g>";
    for (const display of ["list-item; list-style: none", "table", "flow-root", "flex; flex-direction: column", "grid",
        "block; column-count: 1", "block; float: left"]) {
        const document = breaks.render(runner, "g { display: " + display + "; break-inside: avoid }", content);
        assert.deepEqual(breaks.pages(document), [["a1", "a2", "a3"], ["b1", "b2", "b3"]], display);
    }
});

suite.test("break-inside", "applies to table row groups, rows and cells and to flex and grid items", (runner) => {
    const content = breaks.lines("a", "a", 3) + "<t><g><h><c>" + breaks.lines("b", "b", 3) + "</c></h></g></t>";
    const table = "t { display: table } g { display: table-row-group } h { display: table-row } c { display: table-cell } ";
    assert.deepEqual(breaks.pages(breaks.render(runner, table, content))[0], ["a1", "a2", "a3", "b1", "b2"], "auto");
    for (const element of ["g", "h", "c"]) {
        const document = breaks.render(runner, table + element + " { break-inside: avoid }", content);
        assert.deepEqual(breaks.pages(document), [["a1", "a2", "a3"], ["b1", "b2", "b3"]], element);
    }
    for (const display of ["flex", "grid"]) {
        const document = breaks.render(runner, "t { display: " + display + " } g { break-inside: avoid } h, c { display: block }", content);
        assert.deepEqual(breaks.pages(document), [["a1", "a2", "a3"], ["b1", "b2", "b3"]], display + " item");
    }
});

suite.test("break-inside", "does not apply to inline boxes, table columns or absolutely positioned boxes", (runner) => {
    const inline = breaks.render(runner, "d { white-space: pre; orphans: 1; widows: 1 } s { break-inside: avoid }",
        breaks.lines("a", "a", 3) + "<d><s>" + breaks.broken("b", 3) + "</s></d>");
    assert.deepEqual(breaks.pages(inline), [["a1", "a2", "a3", "b1", "b2"], ["b3"]], "inline box");
    const rows = [1, 2, 3].map((number) => "<h><c>b" + number + "</c></h>").join("");
    for (const display of ["table-column", "table-column-group"]) {
        const document = breaks.render(runner, "t { display: table } h { display: table-row } c { display: table-cell } k { display: "
            + display + "; break-inside: avoid }", breaks.lines("a", "a", 3) + "<t><k/>" + rows + "</t>");
        assert.deepEqual(breaks.pages(document), [["a1", "a2", "a3", "b1", "b2"], ["b3"]], display);
    }
    const positioned = breaks.render(runner, "g { position: absolute; top: 60px; left: 0; break-inside: avoid }",
        "<a>one</a><g>" + breaks.lines("b", "b", 3) + "</g>");
    assert.deepEqual(breaks.pages(positioned), [["one", "b1", "b2"], ["b3"]], "absolutely positioned box");
});

suite.test(["orphans", "widows"], "count the lines of one block container, not blocks", (runner) => {
    const document = breaks.render(runner, "r { orphans: 5; widows: 5 }", breaks.lines("a", "a", 7));
    assert.deepEqual(breaks.pages(document), [["a1", "a2", "a3", "a4", "a5"], ["a6", "a7"]]);
});

suite.test(["orphans", "widows"], "act on column breaks", (runner) => {
    const at = (before, css, text) => breaks.render(runner, COLUMNS + "d { white-space: pre; " + css + " }",
        "<g>" + breaks.lines("a", "a", before) + "<d>" + breaks.broken("b", 4) + "</d></g>").page(1).find(text).x;
    Expect.near(at(4, "widows: 1", "b1"), 200, "two orphans");
    Expect.near(at(4, "widows: 1; orphans: 1", "b1"), 0, "one orphan");
    Expect.near(at(2, "orphans: 1", "b3"), 200, "two widows");
    Expect.near(at(2, "orphans: 1; widows: 1", "b3"), 0, "one widow");
});

suite.test(["orphans", "widows"], "take any form of a positive integer", (runner) => {
    const content = breaks.lines("a", "a", 3) + "<d>" + breaks.broken("b", 5) + "</d>";
    const first = (value) => breaks.pages(breaks.render(runner, "d { white-space: pre; widows: 1; orphans: " + value + " }", content))[0].length;
    for (const value of ["3", "+3", "calc(1 + 2)"]) {
        assert.equal(first(value), 3, value + " moves the block");
    }
    for (const value of ["2", "3 3", "3.0", "3px", "auto"]) {
        assert.equal(first(value), 5, value + " leaves two lines");
    }
});

suite.test(["break-before", "break-after", "break-inside"], "the page-break aliases are shorthands of the break properties", (runner) => {
    const content = "<g><a>one</a><b>two</b></g>";
    for (const [css, count] of [["b { page-break-before: always; break-before: auto }", 1],
        ["b { page-break-before: always !important; break-before: auto }", 2],
        ["b { break-before: page; page-break-before: initial }", 1],
        ["g { page-break-before: always } b { page-break-before: inherit }", 2],
        ["g { break-before: page } b { page-break-before: inherit }", 2],
        ["a { break-after: page; page-break-after: auto }", 1]]) {
        assert.equal(breaks.render(runner, css, content).count, count, css);
    }
    const grouped = breaks.lines("a", "a", 3) + "<g>" + breaks.lines("b", "b", 3) + "</g>";
    const inside = breaks.render(runner, "g { break-inside: avoid; page-break-inside: auto }", grouped);
    assert.deepEqual(breaks.pages(inside)[0], ["a1", "a2", "a3", "b1", "b2"], "page-break-inside resets break-inside");
});

suite.test(["break-before", "break-after"], "always in a page-break alias is a page break even inside columns", (runner) => {
    for (const css of ["b { page-break-before: always }", "a { page-break-after: always }"]) {
        const document = breaks.render(runner, COLUMNS + css, "<g><a>one</a><b>two</b></g>");
        assert.deepEqual(breaks.pages(document), [["one"], ["two"]], css);
    }
});

suite.test("break-inside", "there is no break point between a box edge and content that touches it", (runner) => {
    const top = breaks.render(runner, "g { padding-top: 10px; background: " + RED + " }", breaks.lines("a", "a", 4) + "<g><b>x</b></g>");
    assert.equal(top.page(1).boxes(RED).length, 0, "the padding does not stay behind");
    Expect.box(top.page(2).box(RED), { y: 0, height: 30 }, "the whole box moves");
    const bottom = breaks.render(runner, "d { white-space: pre; orphans: 1; widows: 1; padding-bottom: 10px }",
        breaks.lines("a", "a", 3) + "<d>b1&#10;b2</d>");
    assert.deepEqual(breaks.pages(bottom), [["a1", "a2", "a3", "b1"], ["b2"]], "the last line goes with the bottom padding");
});

suite.test("break-inside", "avoid also forbids a break in the gap below the content", (runner) => {
    const render = (value) => breaks.render(runner, "g { height: 60px; background: " + RED + "; break-inside: " + value + " }",
        breaks.lines("a", "a", 3) + "<g><b>one</b></g>");
    Expect.near(render("auto").page(1).box(RED).height, 40, "auto breaks in the gap");
    const kept = render("avoid");
    assert.equal(kept.page(1).boxes(RED).length, 0, "avoid leaves nothing on the first page");
    Expect.box(kept.page(2).box(RED), { y: 0, height: 60 }, "avoid keeps the box whole");
});

suite.test("break-inside", "a line of text is not split", (runner) => {
    const document = breaks.render(runner, "b { line-height: 60px; background: " + RED + " }", breaks.lines("a", "a", 3) + "<b>tall</b>");
    assert.deepEqual(breaks.pages(document), [["a1", "a2", "a3"], ["tall"]]);
    Expect.box(document.page(2).box(RED), { y: 0, height: 60 }, "whole line");
});

suite.test("break-before", "forced breaks inside a line box are ignored", (runner) => {
    for (const display of ["inline-block", "inline-table", "inline-flex; flex-direction: column", "inline-grid"]) {
        const document = breaks.render(runner, "s { display: " + display + " } b { break-before: page }", "<a><s><d>one</d><b>two</b></s></a>");
        assert.deepEqual(breaks.pages(document), [["one", "two"]], display);
    }
});

suite.test("break-inside", "a continuation that no longer fits beside a float goes below it", (runner) => {
    const document = breaks.render(runner, "@page { size: 200px 100px } @page :first { size: 400px 100px } "
        + "f { display: block; float: left; width: 120px } g { display: flow-root; width: 150px }",
        "<f>" + breaks.lines("b", "b", 7) + "</f><g>" + breaks.lines("d", "c", 7) + "</g>");
    Expect.near(document.page(1).find("c1").x, 120, "side by side on the wide page");
    assert.equal(breaks.row(document.page(2), "b6"), 0, "the float continues at the top");
    Expect.near(document.page(2).find("c6").x, 0, "below the float");
    assert.equal(breaks.row(document.page(2), "c6"), 2, "after its two lines");
});

suite.test("break-inside", "a float that no longer fits beside an earlier one continues below the text next to it", (runner) => {
    const document = breaks.render(runner, "@page { size: 200px 100px } @page :first { size: 400px 100px } "
        + "f, h { display: block; float: left; width: 120px } d { white-space: pre; orphans: 1; widows: 1 }",
        "<f>" + breaks.lines("a", "a", 7) + "</f><h>" + breaks.lines("b", "b", 7) + "</h><d>" + breaks.broken("c", 7) + "</d>");
    Expect.near(document.page(1).find("b1").x, 120, "second float on the wide page");
    Expect.near(document.page(1).find("c1").x, 240, "text on the wide page");
    Expect.near(document.page(2).find("b6").x, 0, "second float on the narrow page");
    assert.equal(breaks.row(document.page(2), "b6"), 2, "pushed below the first float");
    Expect.near(document.page(2).find("c6").x, 120, "text beside the first float");
    assert.equal(breaks.row(document.page(2), "c6"), 0, "above the second");
});

suite.test("margin-break", "the example of margins at forced and unforced column breaks", (runner) => {
    const render = (value, css, middle) => breaks.render(runner, COLUMNS + "g { height: 100px } h { display: block; height: 60px } "
        + "b, d { margin: 10px 0; margin-break: " + value + " } b { background: " + RED + " } d { background: " + BLUE + " } " + css,
        "<g><b>one</b>" + middle + "<d>two</d></g>").page(1);
    for (const [value, start, forced, unforced] of [["auto", 10, 10, 0], ["discard", 0, 0, 0], ["keep", 10, 10, 10]]) {
        const after = render(value, "d { break-before: always }", "");
        Expect.near(after.box(RED).y, start, value + " at the start");
        Expect.box(after.box(BLUE), { x: 200, y: forced }, value + " after a forced break");
        Expect.box(render(value, "", "<h/>").box(BLUE), { x: 200, y: unforced }, value + " after an unforced break");
    }
});

suite.test("margin-break", "discard also truncates the margin at the end of a fragmentation context", (runner) => {
    const height = (value) => breaks.render(runner, "g { column-count: 1; background: " + RED + " } b { margin: 10px 0; margin-break: "
        + value + " }", "<g><b>one</b></g>").page(1).box(RED).height;
    Expect.near(height("auto"), 40, "auto");
    Expect.near(height("discard"), 20, "discard");
});

suite.test("margin-break", "leaves the inline-axis margins alone", (runner) => {
    const document = breaks.render(runner, "b { margin: 30px 50px 0 40px; margin-break: discard; background: " + RED + " }", "<b>one</b>");
    Expect.box(document.page(1).box(RED), { x: 40, y: 0, width: 310 });
});

suite.test("break-inside", "the space left at a break counts toward the block size of the box", (runner) => {
    for (const property of ["height", "min-height"]) {
        const document = breaks.render(runner, "g { " + property + ": 120px; background: " + RED + " } i { display: block; height: 40px; "
            + "break-inside: avoid; background: " + BLUE + " }", breaks.lines("a", "a", 3) + "<g><b>one</b><i/></g>");
        Expect.near(document.page(1).box(RED).height, 40, property + " fills the first page");
        Expect.near(document.page(2).box(BLUE).y, 0, property + " content moved");
        Expect.near(document.page(2).box(RED).height, 80, property + " remainder");
    }
});

suite.test("box-decoration-break", "acts on column breaks", (runner) => {
    const render = (value) => breaks.render(runner, COLUMNS + "g { height: 100px } h { display: block; border: 5px solid " + BLUE
        + "; box-decoration-break: " + value + " }", "<g><h>" + breaks.lines("b", "b", 7) + "</h></g>").page(1);
    for (const [value, color] of [["slice", "#ffffff"], ["clone", BLUE]]) {
        const page = render(value);
        Expect.color(page.colorAt(100, 2), BLUE, value + " start of the box");
        Expect.color(page.colorAt(100, 97), color, value + " end of the first column");
        Expect.color(page.colorAt(300, 2), color, value + " start of the second");
    }
});

suite.test("box-decoration-break", "clone repeats the inline margins of an inline box", (runner) => {
    const at = (value) => breaks.render(runner, "a { width: 100px } s { margin-left: 10px; box-decoration-break: " + value + " }",
        "<a><s>aaaa bbbb</s></a>").page(1).find("bbbb").x;
    Expect.near(at("slice"), 0, "slice");
    Expect.near(at("clone"), 10, "clone");
});

suite.test("box-decoration-break", "clip shapes take the composite box or each fragment as reference", (runner) => {
    const render = (value) => breaks.render(runner, "g { background: " + RED + "; clip-path: inset(10px 0); box-decoration-break: "
        + value + " }", "<g>" + breaks.lines("b", "b", 7) + "</g>");
    for (const [value, color] of [["slice", RED], ["clone", "#ffffff"]]) {
        const document = render(value);
        Expect.color(document.page(1).colorAt(200, 5), "#ffffff", value + " start of the box");
        Expect.color(document.page(1).colorAt(200, 95), color, value + " end of the first fragment");
        Expect.color(document.page(2).colorAt(200, 5), color, value + " start of the second");
        Expect.color(document.page(2).colorAt(200, 35), "#ffffff", value + " end of the box");
    }
});

suite.test("box-decoration-break", "acts on a block split by a column spanner", (runner) => {
    const render = (value) => breaks.render(runner, "g { column-count: 1 } h { display: block; border: 5px solid " + BLUE
        + "; box-decoration-break: " + value + " } i { display: block; column-span: all }",
        "<g><h><b>one</b><i>span</i><d>two</d></h></g>").page(1);
    for (const [value, step] of [["slice", 20], ["clone", 25]]) {
        const page = render(value);
        Expect.near(page.find("span").y - page.find("one").y, step, value + " before the spanner");
        Expect.near(page.find("two").y - page.find("span").y, step, value + " after the spanner");
    }
});

suite.test("box-decoration-break", "sliced fragments on one line are joined in visual order", (runner) => {
    const page = breaks.render(runner, "a { color: transparent } s { background: linear-gradient(to right, #ff0000, #0000ff) }",
        "<a><s>aa &#x202E;bb </s>cc&#x202C;</a>").page(1);
    // Two pieces of 36px with 24px of other text between them make a composite box of 72px.
    for (const [x, red] of [[18, 0.75], [78, 0.25]]) {
        const found = page.colorAt(x, 10)[0];
        assert.ok(Math.abs(found - red) < 0.06, "at " + x + ": " + found);
    }
});

suite.test("box-decoration-break", "sliced fragments are joined across regions", (runner) => {
    const page = breaks.render(runner, REGIONS + "g, h { height: 20px } i { color: transparent; "
        + "background: linear-gradient(to bottom, #ff0000, #0000ff) }", "<s><i>one&#10;two</i></s><g/><h/>").page(1);
    for (const [x, y, red] of [[50, 10, 0.75], [250, 30, 0.25]]) {
        const found = page.colorAt(x, y)[0];
        assert.ok(Math.abs(found - red) < 0.06, "at " + x + ": " + found);
    }
});

suite.test("box-decoration-break", "a centered background stays centered on pages of different widths", (runner) => {
    const document = breaks.render(runner, "@page :first { size: 300px 100px } g { background: " + GREEN
        + " url(dot.png) center top repeat-y }", "<g>" + breaks.lines("b", "b", 7) + "</g>",
        { "dot.png": new PngWriter().image(10, 10, () => [0, 0, 255]) });
    Expect.color(document.page(1).colorAt(150, 55), BLUE, "center of the narrow page");
    Expect.color(document.page(2).colorAt(200, 25), BLUE, "center of the wide page");
    Expect.color(document.page(2).colorAt(150, 25), GREEN, "not at the center of the narrow one");
});

suite.test("box-decoration-break", "a fragment with overflow only is transformed around the start of its page", (runner) => {
    const document = breaks.render(runner, "g { height: 40px; transform: scale(2) } d { background: " + BLUE + " }",
        "<g>" + breaks.lines("b", "b", 5) + "<d>b6</d><b>b7</b></g>");
    // An empty box at the top of the page has its center at y 0, so the 20px line doubles downward from there.
    Expect.color(document.page(2).colorAt(200, 5), BLUE, "start of the line");
    Expect.color(document.page(2).colorAt(200, 35), BLUE, "end of the line");
    Expect.color(document.page(2).colorAt(200, 45), "#ffffff", "below the line");
});

suite.test("box-decoration-break", "absolutely positioned boxes follow their containing block across columns", (runner) => {
    const page = breaks.render(runner, COLUMNS + "g { height: 100px } h { display: block; position: relative } i { display: block; "
        + "position: absolute; top: 120px; left: 50px; width: 10px; height: 10px; background: " + RED + " }",
        "<g><h>" + breaks.lines("b", "b", 7) + "<i/></h></g>").page(1);
    Expect.box(page.box(RED), { x: 250, y: 20, width: 10, height: 10 });
});
