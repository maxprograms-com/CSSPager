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

class Bookmarks {
    outlines(runner, xml, css) {
        return runner.render({
            xml, css: "a, b, c, d, h, k, p, s { display: block; margin: 0 } " + css, files: { "mark.png": new PngWriter().solid(10, 10, [255, 0, 0]) }
        }).outlines();
    }

    tree(list) {
        return list.map((item) => item.children.length === 0 ? item.title : [item.title, ...this.tree(item.children)]);
    }

    title(runner, css) {
        return this.outlines(runner, "<r><h n=\"N\">One</h><p xml:id=\"t\">Two</p></r>", "h { bookmark-level: 1; " + css + " }")[0].title;
    }
}

const suite = new SpecSuite("css-content-3-bookmarks");
const bookmarks = new Bookmarks();

suite.test("bookmark-level", "is not inherited and takes the CSS-wide keywords (§Value Definitions, §3.1)", (runner) => {
    const at = (css) => bookmarks.tree(bookmarks.outlines(runner, "<r><d>a<h>b</h></d></r>", "d { bookmark-level: 1; bookmark-label: \"D\" } " + css));
    assert.deepEqual(at(""), ["D"], "not inherited");
    assert.deepEqual(at("h { bookmark-level: inherit }"), ["D", "b"], "inherit");
    for (const keyword of ["initial", "unset", "revert"]) {
        assert.deepEqual(at("h { bookmark-level: 2; bookmark-level: " + keyword + " }"), ["D"], keyword);
    }
});

suite.test("bookmark-level", "nested sections give nested bookmarks (§3.1)", (runner) => {
    const outlines = bookmarks.outlines(runner, "<r><s><h>1</h><s><h>1.1</h><s><h>1.1.1</h></s></s><s><h>1.2</h></s></s><s><h>2</h></s></r>",
        "s h { bookmark-level: 1 } s s h { bookmark-level: 2 } s s s h { bookmark-level: 3 }");
    assert.deepEqual(bookmarks.tree(outlines), [["1", ["1.1", "1.1.1"], "1.2"], "2"]);
});

suite.test("bookmark-level", "levels need not follow a strict hierarchy (§3.1)", (runner) => {
    const css = "a { bookmark-level: 1 } b { bookmark-level: 2 } c { bookmark-level: 3 }";
    const at = (xml) => bookmarks.tree(bookmarks.outlines(runner, xml, css));
    assert.deepEqual(at("<r><a>1</a><c>3</c><b>2</b><a>4</a></r>"), [["1", "3", "2"], "4"], "a skipped level and then the level between");
    assert.deepEqual(at("<r><b>2</b><a>1</a></r>"), ["2", "1"], "a deeper level first");
});

suite.test("bookmark-level", "takes any positive integer and drops other values (§3.1)", (runner) => {
    const under = (value) => bookmarks.tree(bookmarks.outlines(runner, "<r><a>1</a><b>2</b></r>",
        "a { bookmark-level: 1 } b { bookmark-level: 1; bookmark-level: " + value + " }"));
    for (const value of ["2", "+2", "12", "calc(1 + 1)"]) {
        assert.deepEqual(under(value), [["1", "2"]], value);
    }
    for (const value of ["2.0", "2px", "20%", "2 2", "auto", "\"2\""]) {
        assert.deepEqual(under(value), ["1", "2"], "invalid " + value);
    }
});

suite.test("bookmark-level", "applies to inline elements and pseudo-elements in document order (§3.1)", (runner) => {
    const outlines = bookmarks.outlines(runner, "<r><p>x <n>in</n></p></r>", "p, n { bookmark-level: 1 } p { bookmark-label: \"P\" } "
        + "p::after { content: \"z\"; bookmark-level: 1; bookmark-label: \"after\" }");
    assert.deepEqual(bookmarks.tree(outlines), ["P", "in", "after"]);
});

suite.test("bookmark-level", "a bookmark leads to the place of its element (§3)", (runner) => {
    const outlines = bookmarks.outlines(runner, "<r><h>One</h><p>x</p><h>Two</h><k>y</k></r>",
        "h { bookmark-level: 1 } p { height: 280px } k { break-before: page; bookmark-level: 1 }");
    const [one, two, other] = outlines.map((item) => item.destination);
    assert.deepEqual([one.page, two.page, other.page], [1, 1, 2], "pages");
    assert.ok(one.y >= -20 && one.y <= 0.5, "top of the first element: " + one.y);
    assert.ok(two.y >= 280 && two.y <= 300.5, "top of the second element: " + two.y);
});

suite.test("bookmark-label", "is the text of the element by default (§3.2)", (runner) => {
    const css = "h { bookmark-level: 1 } h::before { content: \"B\" } h::after { content: \"A\" }";
    assert.deepEqual(bookmarks.tree(bookmarks.outlines(runner, "<r><h>a<n>b</n>c</h></r>", css)), ["abc"]);
});

suite.test("bookmark-label", "is not inherited and takes the CSS-wide keywords (§Value Definitions, §3.2)", (runner) => {
    const at = (css) => bookmarks.tree(bookmarks.outlines(runner, "<r><d>a<h>b</h></d></r>",
        "d, h { bookmark-level: 1 } d { bookmark-label: \"D\" } " + css));
    assert.deepEqual(at(""), ["D", "b"], "not inherited");
    assert.deepEqual(at("h { bookmark-label: inherit }"), ["D", "D"], "inherit");
    for (const keyword of ["initial", "unset", "revert"]) {
        assert.deepEqual(at("h { bookmark-label: \"x\"; bookmark-label: " + keyword + " }"), ["D", "b"], keyword);
    }
});

suite.test("bookmark-label", "takes the values of a content list (§3.2)", (runner) => {
    assert.equal(bookmarks.title(runner, "bookmark-label: contents"), "One", "contents");
    assert.equal(bookmarks.title(runner, "bookmark-label: \"[\" attr(n) \"]\" attr(m, \"f\")"), "[N]f", "strings and attributes");
    assert.equal(bookmarks.title(runner, "counter-reset: c 4; bookmark-label: counter(c, upper-roman) \"-\" counters(c, \".\")"), "IV-4", "counters");
    assert.equal(bookmarks.title(runner, "bookmark-label: target-text(\"#t\")"), "Two", "target");
    assert.equal(bookmarks.title(runner, "bookmark-label: content(first-letter) content()"), "OOne", "content()");
    assert.equal(bookmarks.title(runner, "bookmark-label: url(mark.png) \"x\""), "x", "an image adds no text");
});

suite.test("bookmark-label", "drops values outside its grammar (§3.2)", (runner) => {
    for (const value of ["none", "normal", "\"a\", \"b\"", "\"a\" / \"b\"", "1", "\"a\" none"]) {
        assert.equal(bookmarks.title(runner, "bookmark-label: \"v\"; bookmark-label: " + value), "v", value);
    }
});

suite.test("bookmark-state", "is not inherited, takes the CSS-wide keywords and drops other values (§Value Definitions, §3.3)", (runner) => {
    const open = (css) => bookmarks.outlines(runner, "<r><d><h>1</h><p>2</p></d></r>",
        "d { bookmark-state: closed } h { bookmark-level: 1 } p { bookmark-level: 2 } " + css)[0].open;
    assert.equal(open(""), true, "not inherited");
    assert.equal(open("h { bookmark-state: inherit }"), false, "inherit");
    for (const keyword of ["initial", "unset", "revert"]) {
        assert.equal(open("h { bookmark-state: closed; bookmark-state: " + keyword + " }"), true, keyword);
    }
    for (const value of ["none", "auto", "open closed", "1"]) {
        assert.equal(open("h { bookmark-state: closed; bookmark-state: " + value + " }"), false, "invalid " + value);
    }
});

suite.test("bookmark-state", "each bookmark hides or shows its own subsequent bookmarks (§3.3)", (runner) => {
    const css = "a { bookmark-level: 1 } b { bookmark-level: 2 } c { bookmark-level: 3 } ";
    const xml = "<r><a>1</a><b>2</b><c>3</c><b>4</b><a>5</a><b>6</b></r>";
    const inner = bookmarks.outlines(runner, xml, css + "b { bookmark-state: closed }");
    assert.equal(inner[0].open, true, "open parent");
    assert.equal(inner[0].count, 2, "the two bookmarks of level 2 are displayed");
    assert.equal(inner[0].children[0].open, false, "closed child");
    assert.equal(inner[1].open, true, "the next bookmark of the same level");
    const outer = bookmarks.outlines(runner, xml, css + "a:first-child { bookmark-state: closed }");
    assert.equal(outer[0].open, false, "closed parent");
    assert.equal(outer[0].children[0].open, true, "its child stays open");
    assert.equal(outer[1].open, true, "the closed state ends at the same level");
});

suite.test("bookmark-state", "applies to block-level elements only (§3.3)", (runner) => {
    const open = (display) => bookmarks.outlines(runner, "<r><p><n>1</n></p><h>2</h></r>",
        "n { display: " + display + "; bookmark-level: 1; bookmark-state: closed } h { bookmark-level: 2 }")[0].open;
    assert.equal(open("block"), false, "block");
    assert.equal(open("inline"), true, "inline");
});
