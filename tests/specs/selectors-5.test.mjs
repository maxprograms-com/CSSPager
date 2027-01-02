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
import { Matcher } from "../support/Matcher.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("selectors-5");
const matcher = new Matcher();
const TABLE = "<r><t><g><k/><k n=\"m\"/><k/></g><w><c>1</c><c>2</c><c>3</c></w><w><c>4</c><c>5</c><c>6</c></w></t></r>";
const TABLES = "t { display: table } g { display: table-column-group } k { display: table-column } w { display: table-row } c { display: table-cell }";

class Cells {
    red(runner, selector) {
        const page = runner.render({ xml: TABLE, css: TABLES + " " + selector + " { color: red }" }).page();
        return page.glyphs("#ff0000").map((glyph) => glyph.text).sort().join("");
    }
}

const cells = new Cells();

function noColumns(runner, selector) {
    // XML gives no element column semantics, and the other selector shows that the list is valid.
    assert.equal(cells.red(runner, selector + ", w > c:first-child"), "14", selector);
}

suite.test("A || B", "takes no columns from the way elements are presented", (runner) => {
    noColumns(runner, "k[n] || c");
    noColumns(runner, "g || c");
});

suite.test(":nth-col()", "takes no column positions from the way elements are presented", (runner) => {
    noColumns(runner, "c:nth-col(2)");
    noColumns(runner, "c:nth-col(odd)");
});

suite.test(":nth-last-col()", "takes no column positions from the way elements are presented", (runner) => {
    noColumns(runner, "c:nth-last-col(1)");
});

suite.test("A /attr/ B", "matches the element referred to by an attribute", (runner) => {
    matcher.check(runner, "<r><a for=\"y\">1</a><b id=\"x\">2</b><b id=\"y\">3</b></r>", [["a /for/ b", "3"], ["a /for/ *", "3"], ["a /other/ b", ""]]);
    matcher.check(runner, "<r><a for=\"#x\">1</a><b id=\"x\">2</b><b id=\"y\">3</b></r>", [["a /for/ b", "2"]]);
});

suite.test(":local-link", "matches links to the document, or sharing its origin and path segments", (runner) => {
    const links = "a { -csspager-link: attr(t) }";
    const xml = "<r><a t=\"#x\">1</a><a t=\"https://example.org/\">2</a><a t=\"other.xml\">3</a><b id=\"x\">4</b></r>";
    matcher.check(runner, xml, [["a:local-link", "1"]], links);
    const paths = "<r><a t=\"other.xml\">1</a><a t=\"https://example.org/\">2</a><a t=\"/no-such-folder/x.xml\">3</a></r>";
    matcher.check(runner, paths, [["a:local-link(0)", "13"], ["a:not(:local-link(0))", "2"], ["a:local-link(1)", "1"]], links);
});

suite.test([":interest-source", ":interest-target"], "never match, as there is no user interest", (runner) => {
    matcher.never(runner, ":interest-source");
    matcher.never(runner, ":interest-target");
});

suite.test([":current", ":current()", ":past", ":future"], "never match without a timeline", (runner) => {
    for (const selector of [":current", ":current(a)", ":past", ":future"]) {
        matcher.never(runner, selector);
    }
});

suite.test(":blank", "never matches without form controls", (runner) => {
    matcher.never(runner, ":blank");
});

suite.test(":state()", "never matches without custom states", (runner) => {
    matcher.never(runner, ":state(busy)");
});

suite.test([":heading", ":heading()"], "never match, as XML defines no headings", (runner) => {
    matcher.never(runner, ":heading");
    matcher.never(runner, ":heading(1, 2)");
    matcher.never(runner, ":heading(3, 4, 5, 6, 7, 8, 9)");
});

function dropped(runner, selectors) {
    // The valid selector in the list shows whether the whole list was rejected.
    for (const selector of selectors) {
        const page = runner.render({ xml: "<r><a>1</a></r>", css: "a, " + selector + " { color: red }" }).page();
        assert.equal(page.glyphs("#ff0000").length, 0, selector);
    }
}

suite.test(":local-link", "compares the whole address but the fragment, and the query only without an argument", (runner) => {
    const links = "a { -csspager-link: attr(t) }";
    const xml = "<r><a t=\"document.xml\">1</a><a t=\"./document.xml#y\">2</a><a t=\"document.xml?q=1\">3</a></r>";
    matcher.check(runner, xml, [["a:local-link", "12"], ["a:local-link(0)", "123"], ["a:local-link(99)", ""]], links);
});

suite.test([":local-link", ":heading()", ":state()", ":current()"], "reject arguments outside their grammar", (runner) => {
    dropped(runner, ["a:local-link(-1)", "a:local-link(1.5)", "a:local-link()", "a:local-link(a)", "a:heading()", "a:heading(1.5)",
        "a:heading(a)", "a:heading(1 2)", "a:state()", "a:state(\"busy\")", "a:state(a, b)", "a:state(1)", "a:current()", "a:current(a b)"]);
});

suite.test([":heading", ":heading()"], "count as a class in specificity", (runner) => {
    for (const pseudo of [":heading", ":heading(1, 2)"]) {
        const red = "a:not(" + pseudo + ") { color: red } ";
        // It beats two type selectors, and ties with a pseudo-class so that order decides.
        for (const [css, count] of [[red + "r a { color: blue }", 1], ["a:first-child { color: blue } " + red, 1],
            [red + "a:first-child { color: blue }", 0]]) {
            const page = runner.render({ xml: "<r><a>1</a></r>", css }).page();
            assert.equal(page.glyphs("#ff0000").length, count, css);
        }
    }
});

suite.test("A /attr/ B", "joins two compound selectors", (runner) => {
    const xml = "<r><a for=\"x\">1</a><a for=\"y\">2</a><b id=\"x\">3</b><b id=\"y\" k=\"\">4</b></r>";
    matcher.check(runner, xml, [["a:first-child /for/ b", "3"], ["a:not(:first-child) /for/ b[k]", "4"],
        ["a:first-child /for/ b[k]", ""], ["r > a /for/ r > b:last-child", "4"]]);
});

suite.test("A /attr/ B", "matches the attribute name as attribute selectors do", (runner) => {
    const xml = "<r xmlns:p=\"urn:one\"><a p:for=\"x\">1</a><a for=\"y\">2</a><b id=\"x\">3</b><b id=\"y\">4</b></r>";
    const space = "@namespace n \"urn:one\";";
    matcher.check(runner, xml, [["a /for/ b", "4"], ["a /FOR/ b", ""], ["a /n|for/ b", "3"], ["a /*|for/ b", "34"]], space);
});
