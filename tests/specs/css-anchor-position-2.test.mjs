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

const BASE = "r { position: relative; width: 400px; height: 600px } a { display: block; position: absolute; left: 150px; top: 200px; width: 100px;"
    + " height: 60px; anchor-name: --a } b { display: block; font-size: 5px; line-height: 5px; color: blue } t { display: block; position: absolute;"
    + " container-type: anchored; position-anchor: --a; width: 40px; height: 20px; ";

class Anchored {
    holds(runner, conditions, box, extra = "", wrapper = ["", ""]) {
        const letters = conditions.map((condition, i) => String.fromCharCode(65 + i));
        const items = letters.map((letter, i) => "<b n=\"" + i + "\">" + letter + "</b>").join("");
        const rules = conditions.map((condition, i) => " @container " + condition + " { b[n=\"" + i + "\"] { color: red } }").join("");
        const page = runner.render({
            xml: "<r><a/><t>" + wrapper[0] + items + wrapper[1] + "</t></r>", css: BASE + box + " } " + extra + rules
        }).page();
        assert.equal(page.glyphs().length, conditions.length, "every queried element is painted");
        const red = page.glyphs("#ff0000").map((glyph) => glyph.text);
        return conditions.filter((condition, i) => red.includes(letters[i]));
    }

    matching(runner, values, box, extra) {
        const held = this.holds(runner, values.map((value) => "anchored(fallback: " + value + ")"), box, extra);
        return values.filter((value) => held.includes("anchored(fallback: " + value + ")"));
    }

    plain(runner, type, conditions) {
        const extra = "p { display: block; container-type: anchored; container-type: " + type + " }";
        return this.holds(runner, conditions, "position: static; width: 400px; container-type: normal", extra, ["<p>", "</p>"]);
    }
}

const suite = new SpecSuite("css-anchor-position-2");
const anchored = new Anchored();

// The base style overflows the center region, so the fallback applies in every region that has room for the box.
const AREA = "position-area: center; width: 120px; height: 80px; position-try-fallbacks: ";
// With the anchor at the left edge the base style overflows, and the regions of the center row and column have room for the box.
const SMALL = "position-area: left; position-try-fallbacks: ";
const AT_LEFT = "a { left: 0 }";
const RIGHT = "left: anchor(right); top: anchor(top); position-try-fallbacks: ";
const EDGE = "a { left: 300px }";
const NONE = "anchored(fallback: none)";

suite.test("container-type", "anchored makes any element a query container for anchored queries, and the other values do not", (runner) => {
    const conditions = [NONE, "not " + NONE];
    assert.deepEqual(anchored.plain(runner, "anchored", conditions), [NONE], "anchored");
    for (const value of ["normal", "size", "inline-size", "scroll-state"]) {
        assert.deepEqual(anchored.plain(runner, value, conditions), [], value + " leaves the query unknown");
    }
});

suite.test("container-type", "combines anchored with the size and scroll-state types in any order", (runner) => {
    const width = "(width: 400px)";
    for (const value of ["anchored inline-size", "inline-size anchored", "size anchored", "anchored scroll-state inline-size",
        "scroll-state size anchored"]) {
        assert.deepEqual(anchored.plain(runner, value, [NONE, width]), [NONE, width], value);
    }
    assert.deepEqual(anchored.plain(runner, "scroll-state anchored", [NONE, width]), [NONE], "no size container");
});

suite.test("container-type", "rejects anchored with normal, repeated or with two size types", (runner) => {
    const width = "(width > 0px)";
    for (const value of ["normal anchored", "anchored normal", "anchored anchored", "anchored size inline-size", "anchored none",
        "anchored, size"]) {
        assert.deepEqual(anchored.plain(runner, value, [NONE, width]), [NONE], "the earlier anchored stays after " + value);
    }
});

suite.test("container-type", "anchored applies no size or layout containment and no size query", (runner) => {
    const page = runner.render({
        xml: "<r><p><q>x</q><s/></p></r>",
        css: "p, q, s { display: block } p { margin-left: 50px; background: red; container-type: anchored } q { margin-top: 30px }"
            + " s { position: absolute; left: 0; top: 0; width: 10px; height: 10px; background: #00ff00 }"
            + " @container (width > 0px) { q { color: blue } }"
    }).page();
    Expect.box(page.box("#ff0000"), { x: 50, y: 30, height: 20 }, "margins collapse through and the content gives the height");
    Expect.box(page.box("#00ff00"), { x: 0, y: 0 }, "no containing block for absolute positioning");
    assert.equal(page.glyphs("#0000ff").length, 0, "not a size container");
});

suite.test("container-type", "anchored scopes the counters of its descendants", (runner) => {
    const after = (type, rules) => runner.render({
        xml: "<r><p><q/></p><s/></r>",
        css: "r { counter-reset: n 5 } p, q, s { display: block } p { container-type: " + type + " } s::before { content: counter(n) } " + rules
    }).page().strings();
    assert.deepEqual(after("normal", "q { counter-increment: n }"), ["6"], "without containment");
    assert.deepEqual(after("anchored", "q { counter-increment: n }"), ["5"], "counter-increment");
    assert.deepEqual(after("anchored", "q { counter-set: n 9 }"), ["5"], "counter-set");
    assert.deepEqual(after("anchored", "p { counter-increment: n }"), ["6"], "the container itself is outside the scope");
});

suite.test("container-type", "anchored scopes the quote depth of its descendants", (runner) => {
    const quotes = (type) => runner.render({
        xml: "<r><p><q/></p><s/></r>",
        css: "r { quotes: \"A\" \"B\" \"C\" \"D\" } p, q, s { display: block } p { container-type: " + type + " }"
            + " q::before, s::before { content: open-quote }"
    }).page().strings();
    assert.deepEqual(quotes("normal"), ["A", "C"], "without containment");
    assert.deepEqual(quotes("anchored"), ["A", "A"], "the depth does not leave the container");
});

suite.test("container-type", "keeps a counter incremented by a fallback query away from the anchor that follows", (runner) => {
    const page = runner.render({
        xml: "<r><t><b>x</b></t><a/></r>",
        css: BASE + AREA + "right } r { counter-reset: n } a { position: static; margin: 200px 0 0 150px } a::before { content: counter(n) }"
            + " @container anchored(fallback: right) { b { color: red; counter-increment: n } }"
    }).page();
    assert.equal(page.glyphs("#ff0000").length, 1, "the fallback applies");
    assert.ok(page.strings().includes("0"), "the counter outside does not change");
});

suite.test("container", "takes the anchored type, and the name selects the container", (runner) => {
    const box = AREA + "right; container: main / anchored inline-size";
    const conditions = ["main anchored(fallback: right)", "other anchored(fallback: right)", "main (width: 120px)"];
    assert.deepEqual(anchored.holds(runner, conditions, box), ["main anchored(fallback: right)", "main (width: 120px)"]);
});

suite.test("@container", "combines features inside anchored() with not, and, or and parentheses", (runner) => {
    const held = ["not (fallback: none)", "(fallback: right)", "((fallback: right))", "(fallback: right) and (fallback: right any)",
        "(fallback: right) and (not (fallback: left)) and (not (fallback: top))", "(fallback: none) or (fallback: left) or (fallback: right)",
        "((fallback: none) or (fallback: right)) and (not (fallback: left))"];
    const failed = ["not (fallback: right)", "(fallback: right) and (fallback: none)", "(fallback: none) or (fallback: left)",
        "not ((fallback: none) or (fallback: right))"];
    const wrap = (list) => list.map((query) => "anchored(" + query + ")");
    assert.deepEqual(anchored.holds(runner, wrap([...held, ...failed]), AREA + "right"), wrap(held));
});

suite.test("@container", "leaves an anchored query outside its grammar unknown, also when negated", (runner) => {
    const outside = ["(fallback: right) and (fallback: right) or (fallback: right)", "not fallback: none", "(fallback: right) (fallback: right)",
        "not (fallback: none) and (fallback: right)", "", "right"];
    const conditions = outside.flatMap((query) => ["anchored(" + query + ")", "not anchored(" + query + ")"]);
    assert.deepEqual(anchored.holds(runner, conditions, AREA + "right"), []);
});

suite.test("@container", "leaves unknown features and functions inside anchored() unknown", (runner) => {
    const conditions = ["anchored(nonsense: right)", "anchored(not (nonsense: right))", "anchored(foo(bar))", "anchored(not foo(bar))",
        "anchored((fallback: right) and foo(bar))", "anchored(width > 0px)", "(fallback: right)", "not (fallback: none)"];
    assert.deepEqual(anchored.holds(runner, conditions, AREA + "right"), []);
});

suite.test("@container", "combines anchored() with the other queries", (runner) => {
    const held = ["anchored(fallback: right) and (width: 120px)", "not anchored(fallback: left)", "(anchored(fallback: right))",
        "anchored(fallback: left) or anchored(fallback: right)", "anchored(fallback: right) and style(--s: 1)",
        "anchored(fallback: left), anchored(fallback: right)"];
    const failed = ["anchored(fallback: right) and (width < 120px)", "anchored(fallback: left) and (width: 120px)",
        "anchored(fallback: right) and style(--s: 2)", "anchored(fallback: left), anchored(fallback: none)"];
    assert.deepEqual(anchored.holds(runner, [...held, ...failed], AREA + "right; container-type: anchored inline-size; --s: 1"), held);
});

suite.test("@container", "selects the nearest container that answers every feature of the query", (runner) => {
    const query = "anchored(fallback: right)";
    const wrapper = ["<q>", "</q>"];
    assert.deepEqual(anchored.holds(runner, [query, NONE], AREA + "right", "q { display: block }", wrapper), [query], "anchored is not inherited");
    const sized = "q { display: block; container-type: inline-size }";
    const both = query + " and (width > 0px)";
    assert.deepEqual(anchored.holds(runner, [query, both], AREA + "right", sized, wrapper), [query], "no container has both types");
    assert.deepEqual(anchored.holds(runner, [query, both], AREA + "right; container-type: anchored size", sized, wrapper), [query, both],
        "the outer container has both");
    const nested = "t { container-name: outer } q { display: block; container: inner / anchored }";
    assert.deepEqual(anchored.holds(runner, [query, NONE, "outer " + query, "inner " + query], AREA + "right", nested, wrapper),
        [NONE, "outer " + query], "the nearest anchored container, or the named one");
});

suite.test("@container", "styles descendants and pseudo elements of the container but not the container", (runner) => {
    const page = runner.render({
        xml: "<r><a/><t><b>x</b></t></r>",
        css: BASE + AREA + "right; background: #0000ff } @container anchored(fallback: right) { t { background: #ff0000 }"
            + " t::after { content: \"y\"; color: #00ff00 } b { color: red } }"
    }).page();
    assert.equal(page.has("#ff0000"), false, "the container keeps its style");
    assert.ok(page.has("#0000ff"));
    assert.deepEqual(page.strings("#ff0000"), ["x"], "descendant");
    assert.deepEqual(page.strings("#00ff00"), ["y"], "pseudo element");
});

suite.test("@container", "evaluates the query for each container on its own", (runner) => {
    const page = runner.render({
        xml: "<r><a/><t><b>x</b></t><t n=\"2\"><b>y</b></t></r>",
        css: BASE + AREA + "right } t[n] { position-area: left } @container anchored(fallback: right) { b { color: red } }"
    }).page();
    assert.deepEqual(page.strings("#ff0000"), ["x"], "only the box with a fallback");
    assert.deepEqual(page.strings("#0000ff"), ["y"], "the box that fits in its base style");
});

suite.test("@container / fallback", "compares keywords without case and names with case", (runner) => {
    const upper = ["ANCHORED(FALLBACK: RIGHT)", "Anchored(Fallback: Right Any)"];
    assert.deepEqual(anchored.holds(runner, upper, AREA + "right"), upper);
    const named = EDGE + " @position-try --Side { left: 10px }";
    assert.deepEqual(anchored.matching(runner, ["--Side", "--side"], RIGHT + "--Side", named), ["--Side"]);
});

suite.test("@container / fallback", "none matches while the base style is in use", (runner) => {
    const values = ["none", "flip-inline", "--out", "right", "center", "any"];
    const overflowing = "left: 380px; top: 0; position-try-fallbacks: ";
    const out = "@position-try --out { left: 390px }";
    assert.deepEqual(anchored.matching(runner, values, "position-area: center"), ["none"], "no fallbacks");
    assert.deepEqual(anchored.matching(runner, values, "position-area: center; position-try-fallbacks: right"), ["none"], "the base style fits");
    assert.deepEqual(anchored.matching(runner, values, overflowing + "--out", out), ["none"], "no fallback fits");
    assert.deepEqual(anchored.matching(runner, values, overflowing + "--unknown"), ["none"], "no option of that name");
    assert.deepEqual(anchored.matching(runner, values, "position: relative; left: 390px; position-try-fallbacks: flip-inline"), ["none"],
        "not absolutely positioned");
});

suite.test("@container / fallback", "answers whether a fallback is applied to a box without anchor functions", (runner) => {
    assert.deepEqual(anchored.matching(runner, ["none", "--inside"], "left: 380px; position-try-fallbacks: --inside",
        "@position-try --inside { left: 0 }"), ["--inside"]);
});

suite.test("@container / fallback", "none does not match once any kind of fallback is applied", (runner) => {
    const named = EDGE + " @position-try --in { left: 10px }";
    assert.deepEqual(anchored.matching(runner, ["none", "--in"], RIGHT + "--in", named), ["--in"], "name");
    assert.deepEqual(anchored.matching(runner, ["none", "flip-inline"], RIGHT + "flip-inline", EDGE), ["flip-inline"], "tactic");
    assert.deepEqual(anchored.matching(runner, ["none", "right"], AREA + "right"), ["right"], "position area");
});

suite.test("@container / fallback", "matches the name of the applied option only", (runner) => {
    const rules = EDGE + " @position-try --out { left: 390px } @position-try --one { left: 10px } @position-try --two { left: 20px }";
    const values = ["--out", "--one", "--two", "--unknown"];
    assert.deepEqual(anchored.matching(runner, values, RIGHT + "--one, --two", rules), ["--one"], "first");
    assert.deepEqual(anchored.matching(runner, values, RIGHT + "--out, --two, --one", rules), ["--two"], "the first that fits");
});

suite.test("@container / fallback", "matches each try tactic", (runner) => {
    const tactics = ["flip-block", "flip-inline", "flip-start", "flip-x", "flip-y"];
    const below = "left: anchor(left); top: anchor(bottom); position-try-fallbacks: ";
    const bottom = "a { top: 540px }";
    for (const [tactic, box, extra] of [["flip-inline", RIGHT, EDGE], ["flip-x", RIGHT, EDGE], ["flip-block", below, bottom],
        ["flip-y", below, bottom], ["flip-start", RIGHT, "a { left: 300px; top: 100px }"]]) {
        assert.deepEqual(anchored.matching(runner, tactics, box + tactic, extra), [tactic], tactic);
    }
});

suite.test("@container / fallback", "needs both the name and the tactic of the applied option", (runner) => {
    const rules = EDGE + " @position-try --in { left: 10px } @position-try --bar { margin-left: 10px }";
    const values = ["--bar flip-inline", "flip-inline --bar", "--bar", "flip-inline", "--bar flip-block", "--in flip-inline"];
    assert.deepEqual(anchored.matching(runner, values, RIGHT + "--bar flip-inline", rules), ["--bar flip-inline", "flip-inline --bar"], "both");
    assert.deepEqual(anchored.matching(runner, ["--in", "--in flip-inline", "flip-inline"], RIGHT + "--in", rules), ["--in"],
        "a tactic that was not applied");
    assert.deepEqual(anchored.matching(runner, ["flip-inline", "--bar flip-inline"], RIGHT + "flip-inline", rules), ["flip-inline"],
        "a name that was not applied");
});

suite.test("@container / fallback", "compares the order and the number of the tactics", (runner) => {
    const corner = "a { left: 300px; top: 540px }";
    const below = "left: anchor(right); top: anchor(bottom); position-try-fallbacks: ";
    const values = ["flip-block flip-inline", "flip-inline flip-block", "flip-block", "flip-inline"];
    assert.deepEqual(anchored.matching(runner, values, below + "flip-block flip-inline", corner), ["flip-block flip-inline"]);
    assert.deepEqual(anchored.matching(runner, values, below + "flip-inline flip-block", corner), ["flip-inline flip-block"]);
    const diagonal = "a { left: 300px; top: 100px }";
    const orders = ["flip-start flip-block", "flip-block flip-start"];
    for (const order of orders) {
        assert.deepEqual(anchored.matching(runner, orders, RIGHT + order, diagonal), [order], order);
    }
});

suite.test("@container / fallback", "matches a position area only when the applied fallback is a position area", (runner) => {
    const values = ["right", "any", "flip-inline", "--side"];
    const base = "position-area: left; position-try-fallbacks: ";
    const rules = AT_LEFT + " @position-try --side { position-area: right }";
    assert.deepEqual(anchored.matching(runner, values, base + "right", rules), ["right", "any"], "position area");
    assert.deepEqual(anchored.matching(runner, values, base + "flip-inline", rules), ["flip-inline"], "a tactic that gives the same area");
    assert.deepEqual(anchored.matching(runner, values, base + "--side", rules), ["--side"], "a named option with the same area");
});

suite.test("@container / fallback", "matches the position area that is applied and no other of the list", (runner) => {
    const values = ["center", "right", "left", "top"];
    assert.deepEqual(anchored.matching(runner, values, AREA + "center, right, left"), ["right"]);
});

suite.test("@container / fallback", "follows the option chosen by position-try-order", (runner) => {
    // Level 1, §6.5: only a box that overflows tries its options, so the base style leaves 10px for a box of 20px.
    const rules = "@position-try --above { top: auto; bottom: anchor(top) } @position-try --below { top: anchor(bottom); bottom: auto }";
    const box = "left: anchor(left); top: anchor(bottom); bottom: 330px; position-try-fallbacks: --above, --below; position-try-order: ";
    const values = ["none", "--above", "--below"];
    assert.deepEqual(anchored.matching(runner, values, box + "normal", rules), ["--above"], "normal");
    assert.deepEqual(anchored.matching(runner, values, box + "most-height", rules), ["--below"], "most-height");
    const fits = "left: anchor(left); bottom: anchor(top); position-try-fallbacks: --below; position-try-order: most-height";
    assert.deepEqual(anchored.matching(runner, values, fits, rules), ["none"], "a box that does not overflow");
});

suite.test("@container / fallback", "matches every spelling of the same single tracks", (runner) => {
    const start = ["top left", "left top", "y-start x-start", "self-y-start self-x-start", "block-start inline-start", "inline-start block-start",
        "self-block-start self-inline-start", "start start", "start", "self-start self-start", "self-start"];
    const end = ["bottom right", "right bottom", "y-end x-end", "self-y-end self-x-end", "block-end inline-end", "inline-end block-end",
        "self-block-end self-inline-end", "end end", "end", "self-end self-end", "self-end"];
    assert.deepEqual(anchored.matching(runner, [...start, ...end], AREA + "top left"), start, "start tracks");
    assert.deepEqual(anchored.matching(runner, [...start, ...end], AREA + "bottom right"), end, "end tracks");
    assert.deepEqual(anchored.matching(runner, [...start, ...end], AREA + "self-block-start inline-start"), [], "an invalid fallback list");
});

suite.test("@container / fallback", "matches every spelling of the same spanned tracks", (runner) => {
    const start = ["span-top span-left", "span-left span-top", "span-y-start span-x-start", "span-self-y-start span-self-x-start",
        "span-block-start span-inline-start", "span-self-block-start span-self-inline-start", "span-start", "span-start span-start",
        "span-self-start"];
    const end = ["span-bottom span-right", "span-right span-bottom", "span-y-end span-x-end", "span-self-y-end span-self-x-end",
        "span-block-end span-inline-end", "span-self-block-end span-self-inline-end", "span-end", "span-end span-end", "span-self-end"];
    const others = ["top left", "bottom right", "span-all", "center"];
    assert.deepEqual(anchored.matching(runner, [...start, ...end, ...others], AREA + "span-top span-left"), start, "toward the start");
    assert.deepEqual(anchored.matching(runner, [...start, ...end, ...others], AREA + "span-bottom span-right"), end, "toward the end");
});

suite.test("@container / fallback", "matches center and span-all in the axis they refer to", (runner) => {
    const values = ["center", "center center", "top center", "center top", "block-start center", "center right", "right center", "center end",
        "span-all", "span-all span-all", "top span-all", "span-all right", "center span-all"];
    for (const [applied, expected] of [["center", ["center", "center center"]], ["top center", ["top center", "center top", "block-start center"]],
        ["center right", ["center right", "right center", "center end"]], ["span-all", ["span-all", "span-all span-all"]],
        ["top", ["top span-all"]], ["right", ["span-all right"]], ["center span-all", ["center span-all"]]]) {
        assert.deepEqual(anchored.matching(runner, values, SMALL + applied, AT_LEFT), expected, applied);
    }
});

suite.test("@container / fallback", "resolves logical keywords by the containing block and self keywords by the container", (runner) => {
    const values = ["block-start", "block-end", "inline-start", "inline-end", "x-start", "x-end", "self-block-start", "self-inline-start",
        "self-inline-end", "self-x-start", "self-x-end"];
    assert.deepEqual(anchored.matching(runner, values, AREA + "right"), ["inline-end", "x-end", "self-inline-end", "self-x-end"], "ltr");
    assert.deepEqual(anchored.matching(runner, values, AREA + "right; direction: ltr", "r { direction: rtl }"),
        ["inline-start", "x-start", "self-inline-end", "self-x-end"], "rtl containing block");
    assert.deepEqual(anchored.matching(runner, values, AREA + "right; direction: rtl"),
        ["inline-end", "x-end", "self-inline-start", "self-x-start"], "rtl container");
    assert.deepEqual(anchored.matching(runner, values, AREA + "right; writing-mode: horizontal-tb", "r { writing-mode: vertical-rl }"),
        ["block-start", "x-start", "self-inline-end", "self-x-end"], "vertical containing block");
    assert.deepEqual(anchored.matching(runner, values, AREA + "right; writing-mode: vertical-rl"),
        ["inline-end", "x-end", "self-block-start", "self-x-start"], "vertical container");
});

suite.test("@container / fallback", "compares areas and not keywords when the fallback is logical", (runner) => {
    const values = ["top", "bottom", "left", "right", "block-end"];
    assert.deepEqual(anchored.matching(runner, values, AREA + "block-end"), ["bottom", "block-end"], "horizontal");
    assert.deepEqual(anchored.matching(runner, values, AREA + "block-end; writing-mode: horizontal-tb", "r { writing-mode: vertical-rl }"),
        ["left", "block-end"], "vertical containing block");
});

suite.test("@container / fallback", "any matches every area in its axis", (runner) => {
    const held = ["any", "any any", "bottom any", "any bottom", "any right", "block-end any", "any inline-end", "any end", "end any",
        "self-end any"];
    const failed = ["top any", "any left", "any start", "start any", "center any", "span-all any", "any span-all"];
    assert.deepEqual(anchored.matching(runner, [...held, ...failed], AREA + "bottom right"), held);
});

suite.test("@container / fallback", "any takes the axis that is left like other ambiguous keywords", (runner) => {
    const values = ["any start", "start any", "any end", "end any", "center any", "any center"];
    assert.deepEqual(anchored.matching(runner, values, AREA + "top right"), ["start any", "any end"], "the first is the block axis");
    assert.deepEqual(anchored.matching(runner, values, SMALL + "center right", AT_LEFT), ["any end", "center any"], "center in the block axis");
    assert.deepEqual(anchored.matching(runner, values, AREA + "top right; writing-mode: horizontal-tb", "r { writing-mode: vertical-rl }"),
        ["any start", "start any"], "the block axis of a vertical containing block");
});

suite.test("@container / fallback", "a single keyword with an axis leaves the other axis to any, not to span-all", (runner) => {
    const values = ["right", "right any", "right span-all", "right bottom", "right center", "bottom", "bottom span-all", "inline-end"];
    assert.deepEqual(anchored.matching(runner, values, AREA + "bottom right"), ["right", "right any", "right bottom", "bottom", "inline-end"],
        "two keywords applied");
    assert.deepEqual(anchored.matching(runner, values, AREA + "right"), ["right", "right any", "right span-all", "inline-end"],
        "a single keyword applied spans all");
});

suite.test("@container / fallback", "a single keyword without an axis is repeated", (runner) => {
    const values = ["start", "end", "self-end", "span-end", "center", "end any", "any end"];
    assert.deepEqual(anchored.matching(runner, values, AREA + "top right"), ["any end"], "one axis is not enough");
    assert.deepEqual(anchored.matching(runner, values, AREA + "end"), ["end", "self-end", "end any", "any end"], "both axes");
});

suite.test("@container / fallback", "a value outside its grammar is unknown, also when negated", (runner) => {
    const invalid = ["top bottom", "left x-end", "left block-start", "block-start self-inline-start", "start self-end", "start block-end",
        "top left center", "any any any", "none right", "--a right", "flip-inline right", "--a --b", "flip-inline flip-inline", "nonsense", "10px"];
    const conditions = invalid.map((value) => "anchored(not (fallback: " + value + "))");
    const valid = "anchored(not (fallback: left))";
    assert.deepEqual(anchored.holds(runner, [...conditions, valid], AREA + "right"), [valid], "negated");
    assert.deepEqual(anchored.matching(runner, invalid, AREA + "right"), [], "plain");
});

suite.test("@container / fallback", "example: an arrow that follows the side of the anchor", (runner) => {
    const arrow = (anchor) => runner.render({
        xml: "<r><a/><t/></r>",
        css: "r { position: relative; height: 600px } a { display: block; position: absolute; top: 200px; width: 100px; height: 60px;"
            + " anchor-name: --a; left: " + anchor + " } t { container-type: anchored; position: absolute; position-anchor: --a;"
            + " position-area: left; position-try-fallbacks: right; &::before { content: \">\"; }"
            + " @container anchored(fallback: right) { &::before { content: \"<\"; }; } }"
    }).page().lines();
    const left = arrow("150px");
    assert.deepEqual(left.map((line) => line.text), [">"], "left of the anchor");
    Expect.near(left[0].x, 138, "before the anchor");
    const right = arrow("0");
    assert.deepEqual(right.map((line) => line.text), ["<"], "right of the anchor");
    Expect.near(right[0].x, 100, "after the anchor");
});

suite.test("@container / fallback", "example: a named fallback with a tactic", (runner) => {
    const page = runner.render({
        xml: "<r><a/><t><b>x</b></t></r>",
        css: BASE + "left: anchor(right); top: anchor(top); position-try-fallbacks: --foo, --bar flip-inline;"
            + " @container anchored(fallback: --bar flip-inline) { b { background-color: green } }"
            + " @container anchored(fallback: --bar) { b { background-color: red } } } " + EDGE
            + " @position-try --foo { left: 390px } @position-try --bar { margin-left: 10px }"
    }).page();
    Expect.box(page.box("#008000"), { x: 250, y: 200, width: 40 }, "the flipped option, with its margin on the right");
    assert.equal(page.has("#ff0000"), false, "the name alone does not match");
});

suite.test("@container / fallback", "example: a position area in a vertical writing mode", (runner) => {
    const page = runner.render({
        xml: "<r><a/><t><b>x</b></t></r>",
        css: BASE + AREA + "right; writing-mode: vertical-rl;"
            + " @container anchored(fallback: self-block-start) { b { background-color: green } }"
            + " @container anchored(fallback: self-block-end) { b { background-color: red } } }"
    }).page();
    assert.ok(page.has("#008000"), "block-start is the right side in vertical-rl");
    assert.equal(page.has("#ff0000"), false);
});

suite.test("@container / fallback", "example: any and the implicit any in a vertical writing mode", (runner) => {
    const page = runner.render({
        xml: "<r><a/><t><b>x</b></t></r>",
        css: BASE + AREA + "bottom right; writing-mode: vertical-rl;"
            + " @container anchored(fallback: bottom any) { b { color: lime } }"
            + " @container anchored(fallback: right) { b { background-color: green } } }"
    }).page();
    assert.deepEqual(page.glyphs("#00ff00").map((glyph) => glyph.text), ["x"], "any matches right");
    assert.ok(page.has("#008000"), "the implicit any matches bottom");
});
