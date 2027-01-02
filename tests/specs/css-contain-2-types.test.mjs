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
const LAYOUT = ["contain: layout", "content-visibility: auto"];
const LAYOUT_OR_PAINT = ["contain: layout", "contain: paint", "content-visibility: auto"];
const TABLE = "t { display: table; border-spacing: 0 } g { display: table-row-group } w { display: table-row } d { display: table-cell; padding: 0 } ";

class Containment {
    page(runner, xml, css) {
        return runner.render({ xml, css }).page();
    }

    image(runner, css) {
        const blue = [0, 0, 255];
        return runner.render({
            xml: "<r><c/></r>", files: { "x.png": new PngWriter().solid(40, 40, blue) },
            css: "c { content: url(x.png); display: block; background: red; contain: size; " + css + " }"
        }).page();
    }

    regions(runner, css) {
        return runner.render({
            xml: "<r><s>one two six ten end</s><a/><x><b/><c/></x><y><d/><e/></y></r>",
            css: "s { display: block; flow-into: story; orphans: 1; widows: 1 } x, y { display: block } "
                + "a, b, c, d, e { display: block; flow-from: story; width: 40px; height: 20px } " + css
        }).page();
    }

    tablePart(runner, part, css) {
        return runner.render({
            xml: "<r><t><g><w><d><a/></d></w></g></t><q/></r>",
            css: TABLE + "t { margin-left: 100px } a, q { display: block } " + css.replaceAll("PART", part)
        }).page();
    }

    counters(runner, xml, css) {
        return runner.render({ xml, css: "r { counter-reset: c } p, q, a, b { display: block } " + css }).page().strings();
    }

    quotes(runner, value, inside, after) {
        return runner.render({
            xml: "<r><x/><p><a/></p><b/></r>",
            css: "r { quotes: \"<\" \">\" \"(\" \")\" } x, p, a, b { display: block } x::before { content: open-quote } p { contain: " + value
                + " } a::before { content: " + inside + " } b::before { content: " + after + " }"
        }).page().strings();
    }

    clipped(runner, css, child = "width: 150px; height: 150px") {
        return runner.render({
            xml: "<r><p><a/></p></r>",
            css: "p { display: block; width: 50px; height: 50px; margin: 20px; contain: paint; " + css + " } a { display: block; background: blue; "
                + child + " }"
        }).page();
    }
}

const suite = new SpecSuite("css-contain-2-types");
const containment = new Containment();

suite.test("contain: size", "gives a replaced element a natural size of zero (§3.1)", (runner) => {
    Expect.box(containment.image(runner, "padding: 5px").box(RED), { width: 10, height: 10 }, "both sizes auto");
    Expect.box(containment.image(runner, "padding: 5px; height: 40px").box(RED), { width: 10, height: 50 }, "no width from the ratio");
});

suite.test("contain: size", "still paints a replaced element in the size it gets (§3.1)", (runner) => {
    const page = containment.image(runner, "width: 100px; height: 60px");
    assert.equal(page.images().length, 1);
    Expect.color(page.colorAt(95, 55), BLUE, "the image fills the box");
});

suite.test("contain: size", "makes the containers of the box take it as empty (§3.1)", (runner) => {
    const child = "p { display: block; contain: size; min-width: 10px } a { display: block; width: 150px; height: 50px } ";
    const grid = containment.page(runner, "<r><g><p><a/></p><q/></g></r>", child
        + "g { display: grid; grid-template-columns: auto 50px; justify-content: start } q { display: block; height: 10px; background: blue }");
    Expect.box(grid.box(BLUE), { x: 10, width: 50 }, "grid track");
    for (const display of ["float: left", "display: inline-block"]) {
        const parent = containment.page(runner, "<r><g><p><a/></p></g></r>", child + "g { " + display + "; padding-top: 4px; background: red }");
        Expect.box(parent.box(RED), { width: 10 }, display);
    }
});

suite.test("contain: size", "keeps the explicit tracks of a grid container (§3.1)", (runner) => {
    const page = containment.page(runner, "<r><p><a/></p></r>", "p { display: grid; grid-template: 30px 40px / 60px; width: max-content;"
        + " background: red; contain: size } a { display: block; width: 150px; height: 200px }");
    Expect.box(page.box(RED), { width: 60, height: 70 });
});

suite.test("contain: size", "ignores a marker and ::after (§3.1)", (runner) => {
    const height = (css) => containment.page(runner, "<r><p/></r>", "p { display: block; padding-top: 4px; background: red; contain: size } "
        + css).box(RED).height;
    Expect.near(height("p { display: list-item; list-style: decimal inside }"), 4, "::marker");
    Expect.near(height("p::after { content: \"text\" }"), 4, "::after");
});

suite.test("contain: size", "takes the properties of the box into account (§3.1)", (runner) => {
    const page = containment.page(runner, "<r><p>text</p></r>", "p { display: inline-block; padding: 5px 7px; min-height: 20px; background: red;"
        + " contain: size }");
    Expect.box(page.box(RED), { width: 14, height: 30 });
});

suite.test("contain: size", "lays the contents out in the size found without them (§3.1)", (runner) => {
    const page = containment.page(runner, "<r><p>aa bb</p></r>", "p { display: inline-block; min-width: 30px; contain: size }");
    assert.deepEqual(page.strings(), ["aa", "bb"], "a line holds one word");
});

suite.test("contain: size", "has no effect on display: contents and on inline boxes (§3.1)", (runner) => {
    const contents = containment.page(runner, "<r><p><a/></p><q/></r>", "p { display: contents; contain: strict } a { display: block;"
        + " height: 50px } q { display: block; height: 10px; background: blue }");
    Expect.near(contents.box(BLUE).y, 50, "display: contents");
    const inline = containment.page(runner, "<r><p>abc</p></r>", "p { display: inline; background: red; contain: strict }");
    Expect.near(inline.box(RED).width, 36, "inline box");
});

suite.test("contain: size", "has no effect on table parts and on inline tables (§3.1)", (runner) => {
    for (const part of ["g", "w", "d"]) {
        const page = containment.tablePart(runner, part, "PART { contain: size } a { width: 40px; height: 30px } q { height: 10px; background: blue }");
        Expect.near(page.box(BLUE).y, 30, part);
    }
    const table = containment.page(runner, "<r><t><a/></t></r>", "t { display: inline-table; background: red; contain: size } "
        + "a { display: block; width: 150px; height: 50px }");
    Expect.box(table.box(RED), { width: 150, height: 50 }, "inline-table");
});

suite.test("contain", "size and style alone neither contain, clip nor stack the contents (§3.1, §3.3)", (runner) => {
    for (const value of ["size", "style"]) {
        const page = (child) => containment.page(runner, "<r><p><a/></p></r>", "p { display: block; width: 50px; height: 50px; margin-left: 100px;"
            + " background: red; contain: " + value + " } a { display: block; height: 50px; background: blue; " + child + " }");
        Expect.near(page("position: absolute; left: 0; width: 20px").box(BLUE).x, 0, value + ": containing block");
        Expect.near(page("width: 150px").box(BLUE).width, 150, value + ": overflow");
        Expect.color(page("position: relative; z-index: -1; width: 50px").colorAt(125, 25), RED, value + ": stacking");
    }
});

suite.test("contain: size", "moves the whole box to the next column (§3.1)", (runner) => {
    const page = containment.page(runner, "<r><s/><p><a/><a/></p></r>", "r { column-count: 2; column-gap: 0; column-fill: auto; height: 100px } "
        + "s { display: block; height: 80px } p { display: block; height: 40px; background: red; contain: size } a { display: block; height: 20px }");
    assert.equal(page.boxes(RED).length, 1, "one piece");
    Expect.box(page.box(RED), { x: 200, y: 0, height: 40 });
});

suite.test("contain: strict", "keeps the contents of the box on one page (§3.1)", (runner) => {
    const rendered = runner.render({
        xml: "<r><s/><p><a>one</a><a>two</a></p></r>",
        css: "s, p, a { display: block } s { height: 570px } p { height: 40px; contain: strict }"
    });
    assert.deepEqual(rendered.page(1).strings(), []);
    assert.deepEqual(rendered.page(2).strings(), ["one", "two"]);
});

suite.test("contain: strict", "contains and clips a positioned descendant (§2)", (runner) => {
    const page = containment.page(runner, "<r><p><a/></p></r>", "p { display: block; margin-left: 100px; width: 50px; height: 50px;"
        + " contain: strict } a { display: block; position: absolute; left: 5px; top: 0; width: 150px; height: 20px; background: blue }");
    Expect.box(page.box(BLUE), { x: 105, width: 45 });
});

suite.test("contain", "layout and paint containment keep the margins of the contents inside (§3.2, §3.4)", (runner) => {
    for (const css of LAYOUT_OR_PAINT) {
        const page = containment.page(runner, "<r><p><a/></p></r>", "p { display: block; background: red; " + css
            + " } a { display: block; height: 20px; margin: 10px 0 }");
        Expect.box(page.box(RED), { y: 0, height: 40 }, css);
    }
});

suite.test("contain", "layout and paint containment keep the box clear of an outer float (§3.2, §3.4)", (runner) => {
    for (const css of [...LAYOUT_OR_PAINT, "content-visibility: hidden"]) {
        const box = containment.page(runner, "<r><f/><p/></r>", "f { float: left; width: 100px; height: 50px } p { display: block; height: 30px;"
            + " background: red; " + css + " }").box(RED);
        assert.ok(box.x >= 99.8 || box.y >= 49.8, css + ": x " + box.x + ", y " + box.y);
    }
});

suite.test("contain", "paint containment contains the floats inside (§3.4)", (runner) => {
    for (const css of ["contain: paint", "content-visibility: auto"]) {
        const page = containment.page(runner, "<r><p><a/></p></r>", "p { display: block; background: red; " + css
            + " } a { float: left; width: 30px; height: 50px }");
        Expect.box(page.box(RED), { height: 50 }, css);
    }
});

suite.test("contain", "layout and paint containment ignore outer floats in clear (§3.2, §3.4)", (runner) => {
    for (const css of LAYOUT_OR_PAINT) {
        const page = containment.page(runner, "<r><f/><p><a/></p></r>", "f { float: left; width: 100px; height: 50px } p { display: block;"
            + " width: 200px; background: red; " + css + " } a { display: block; clear: both; width: 20px; height: 20px; background: blue }");
        Expect.near(page.box(BLUE).y, page.box(RED).y, css);
        Expect.near(page.box(RED).height, 20, css + ": height");
    }
});

suite.test("contain: layout", "traps a flow in the last region inside the box, as in the example (§3.2)", (runner) => {
    const at = (css) => containment.regions(runner, "d, e { margin-left: 200px } " + css);
    Expect.near(at("").find("ten").x, 200, "without containment");
    const page = at("x, y { contain: layout }");
    for (const word of ["one", "two", "six", "ten", "end"]) {
        Expect.near(page.find(word).x, 0, word);
    }
    Expect.near(page.find("two").y - page.find("one").y, 20, "the flow reaches the regions before");
});

suite.test("contain: layout", "traps a flow in a region that is contained itself (§3.2)", (runner) => {
    const page = containment.regions(runner, "b { contain: layout } c, d, e { margin-left: 200px } c { background: blue }");
    for (const word of ["one", "two", "six", "ten", "end"]) {
        Expect.near(page.find(word).x, 0, word);
    }
    Expect.box(page.box(BLUE), { x: 200, width: 40, height: 20 }, "the next region stays, without content");
});

suite.test("contain: layout", "generates no further fragment boxes (§3.2)", (runner) => {
    // css-overflow-4 Appendix A: with layout containment fragments computes to overflow.
    const page = containment.page(runner, "<r><p>one&#10;two&#10;six&#10;ten</p><q/></r>", "p { display: block; white-space: pre; height: 40px;"
        + " background: red; continue: fragments; contain: layout } q { display: block; height: 10px; background: blue }");
    assert.equal(page.boxes(RED).length, 1, "one box");
    Expect.near(page.box(BLUE).y, 40, "what follows");
    assert.deepEqual(page.strings(), ["one", "two", "six", "ten"], "the rest overflows");
});

suite.test("contain", "layout, style and paint containment let a box break across pages (§3.2)", (runner) => {
    for (const value of ["layout", "style", "paint", "content"]) {
        const rendered = runner.render({
            xml: "<r><s/><p>one&#10;two&#10;six&#10;ten</p></r>",
            css: "s { display: block; height: 560px } p { display: block; white-space: pre; orphans: 1; widows: 1; contain: " + value + " }"
        });
        assert.deepEqual(rendered.page(1).strings(), ["one", "two"], value + ": first page");
        assert.deepEqual(rendered.page(2).strings(), ["six", "ten"], value + ": second page");
    }
});

suite.test("contain: layout", "does not trap a flow whose columns are all inside the box (§3.2)", (runner) => {
    const css = "p, m { display: block } m { width: 80px; height: 20px; column-count: 2; column-gap: 0; column-fill: auto; orphans: 1; widows: 1 } ";
    for (const element of ["p", "m"]) {
        const page = containment.page(runner, "<r><p><m>one two</m></p></r>", css + element + " { contain: layout }");
        Expect.near(page.find("one").x, 0, element + ": first column");
        Expect.near(page.find("two").x, 40, element + ": second column");
    }
});

suite.test("contain", "layout and paint containment keep a fixed box on the page of its container (§3.2, §3.4)", (runner) => {
    for (const css of LAYOUT_OR_PAINT) {
        const rendered = runner.render({
            xml: "<r><p><a/></p><q>next</q></r>",
            css: "p { display: block; height: 50px; " + css + " } a { display: block; position: fixed; left: 0; top: 0; width: 20px; height: 20px;"
                + " background: blue } q { display: block; break-before: page }"
        });
        assert.equal(rendered.page(1).boxes(BLUE).length, 1, css + ": first page");
        assert.equal(rendered.page(2).boxes(BLUE).length, 0, css + ": not repeated");
    }
});

suite.test("contain: layout", "keeps a forced break after the last child inside the box (§3.2)", (runner) => {
    for (const css of LAYOUT) {
        const rendered = runner.render({
            xml: "<r><p><a>in</a></p><x>out</x></r>",
            css: "p, a, x { display: block } p { padding-bottom: 10px; background: red; " + css + " } a { break-after: page }"
        });
        assert.equal(rendered.pageOf("in"), 1, css);
        assert.equal(rendered.pageOf("out"), 2, css);
        Expect.box(rendered.page(2).box(RED), { y: 0, height: 10 }, css + ": the box ends after the break");
    }
});

suite.test("contain: layout", "aligns an inline block by its bottom margin edge (§3.2)", (runner) => {
    for (const css of LAYOUT) {
        const page = containment.page(runner, "<r><p><a>in</a></p>out</r>", "p { display: inline-block; height: 60px; margin-bottom: 5px;"
            + " background: red; " + css + " } a { display: block }");
        const box = page.box(RED);
        Expect.near(page.find("out").y, box.y + box.height + 5, css);
    }
});

suite.test("contain: layout", "leaves a flex item without a baseline (§3.2)", (runner) => {
    const at = (css) => containment.page(runner, "<r><f><p>in</p><x>out</x></f></r>", "f { display: flex; align-items: baseline } "
        + "p, x { display: block } p { height: 60px; " + css + " }").find("out").y;
    assert.ok(at("contain: none") < 20, "shared baseline without containment");
    for (const css of LAYOUT) {
        Expect.near(at(css), 60, css + ": bottom border edge");
    }
});

suite.test("contain: layout", "leaves a table cell without a baseline (§3.2)", (runner) => {
    const page = containment.page(runner, "<r><t><w><d><a>in</a></d><d>out</d></w></t></r>", TABLE
        + "d { vertical-align: baseline } d:first-child { contain: layout } a { display: block; height: 60px }");
    Expect.near(page.find("out").y, 60, "bottom of the contents of the cell");
});

suite.test("contain", "layout and paint containment make tables and cells containing blocks (§3.2, §3.4)", (runner) => {
    for (const css of LAYOUT_OR_PAINT) {
        for (const part of ["t", "d"]) {
            const page = containment.tablePart(runner, part, "PART { " + css + " } d { width: 50px; height: 50px } "
                + "a { position: absolute; left: 5px; top: 7px; width: 20px; height: 20px; background: blue }");
            Expect.box(page.box(BLUE), { x: 105, y: 7, width: 20, height: 20 }, css + " on " + part);
        }
    }
});

suite.test("contain", "layout and paint containment have no effect on rows and row groups (§3.2, §3.4)", (runner) => {
    for (const css of LAYOUT_OR_PAINT) {
        for (const part of ["g", "w"]) {
            const page = containment.tablePart(runner, part, "PART { " + css + " } d { width: 50px; height: 50px } "
                + "a { position: absolute; left: 0; top: 200px; width: 20px; height: 20px; background: blue }");
            Expect.box(page.box(BLUE), { x: 0, y: 200, width: 20, height: 20 }, css + " on " + part);
        }
    }
});

suite.test("contain", "layout and paint containment have no effect without a principal box or on ruby boxes (§3.2, §3.4)", (runner) => {
    const child = " a { display: block; position: absolute; left: 0; top: 200px; width: 20px; height: 20px; background: blue }";
    for (const css of LAYOUT_OR_PAINT) {
        const contents = containment.page(runner, "<r><q><p><a/></p></q></r>", "q { display: block; margin-left: 100px } p { display: contents; "
            + css + " }" + child);
        Expect.box(contents.box(BLUE), { x: 0, y: 200, width: 20 }, css + " on display: contents");
        const ruby = containment.page(runner, "<r><q><u>base<t>note<a/></t></u></q></r>", "q { display: block; margin-left: 100px } "
            + "u { display: ruby } t { display: ruby-text; " + css + " }" + child);
        Expect.box(ruby.box(BLUE), { x: 0, y: 200, width: 20 }, css + " on a ruby annotation");
    }
});

suite.test("contain: style", "starts a new counter at the element (§3.3)", (runner) => {
    const strings = containment.counters(runner, "<r><p><a/><a/></p><b/></r>", "r { counter-reset: c 5 } p { contain: style } "
        + "a, b { counter-increment: c } a::before, b::before { content: counters(c, \".\") }");
    assert.deepEqual(strings, ["5.1", "5.2", "6"]);
});

suite.test("contain: style", "lets counter() read a counter from outside (§3.3)", (runner) => {
    const strings = containment.counters(runner, "<r><p><a/></p></r>", "r { counter-reset: c 5 } p { contain: style } "
        + "a::before { content: counter(c) }");
    assert.deepEqual(strings, ["5"]);
});

suite.test("contain: style", "leaves the counter properties of the element itself unscoped (§3.3)", (runner) => {
    const strings = (css) => containment.counters(runner, "<r><p/><b/></r>", "r { counter-reset: c 5 } p { contain: style; " + css
        + " } b::before { content: counter(c) }");
    assert.deepEqual(strings("counter-increment: c"), ["6"], "counter-increment");
    assert.deepEqual(strings("counter-set: c 9"), ["9"], "counter-set");
});

suite.test("contain: style", "scopes counters again in a nested element (§3.3)", (runner) => {
    const strings = containment.counters(runner, "<r><p><a/><q><a/></q><a/></p><a/></r>", "p, q { contain: style } a { counter-increment: c } "
        + "a::before { content: counters(c, \".\") }");
    assert.deepEqual(strings, ["0.1", "0.1.1", "0.2", "1"]);
});

suite.test("contain: style", "scopes the numbers of list items (§3.3)", (runner) => {
    const strings = containment.counters(runner, "<r><l>a</l><p><l>b</l></p><l>c</l></r>", "r { counter-reset: list-item } "
        + "l { display: list-item; list-style: decimal inside } p { contain: style }");
    assert.deepEqual(strings.map((text) => text.replace(/\s/g, "")), ["1.a", "1.b", "2.c"]);
});

suite.test("contain: style", "starts from the quote depth of its context (§3.3)", (runner) => {
    assert.deepEqual(containment.quotes(runner, "style", "open-quote", "close-quote"), ["<", "(", ">"]);
});

suite.test("contain: style", "scopes close-quote (§3.3)", (runner) => {
    assert.deepEqual(containment.quotes(runner, "none", "close-quote", "open-quote"), ["<", ">", "<"], "none");
    assert.deepEqual(containment.quotes(runner, "style", "close-quote", "open-quote"), ["<", ">", "("], "style");
});

suite.test("contain: style", "scopes no-open-quote and no-close-quote (§3.3)", (runner) => {
    const three = (value, inside) => runner.render({
        xml: "<r><p><a/></p><b/></r>",
        css: "r { quotes: \"<\" \">\" \"(\" \")\" } p, a, b { display: block } p { contain: " + value + " } a::before { content: " + inside
            + " } b::before { content: open-quote }"
    }).page().strings();
    assert.deepEqual(three("none", "no-open-quote"), ["("], "no-open-quote without containment");
    assert.deepEqual(three("style", "no-open-quote"), ["<"], "no-open-quote");
    assert.deepEqual(containment.quotes(runner, "none", "no-close-quote", "open-quote"), ["<", "<"], "no-close-quote without containment");
    assert.deepEqual(containment.quotes(runner, "style", "no-close-quote", "open-quote"), ["<", "("], "no-close-quote");
});

suite.test("contain: style", "applies whatever box the element generates (§3.3)", (runner) => {
    for (const display of ["contents", "inline", "table", "table-row"]) {
        const strings = containment.counters(runner, "<r><p><a/></p><a/></r>", "p { display: " + display + "; contain: style } "
            + "a { counter-increment: c } a::before { content: counter(c) }");
        assert.deepEqual(strings, ["1", "1"], display);
    }
});

suite.test("contain", "size, layout and paint containment do not scope counters (§3.3)", (runner) => {
    const strings = containment.counters(runner, "<r><p><a/></p><a/></r>", "p { height: 20px; contain: size layout paint } "
        + "a { counter-increment: c } a::before { content: counter(c) }");
    assert.deepEqual(strings, ["1", "2"]);
});

suite.test("contain: paint", "clips at the padding edge on all sides (§3.4)", (runner) => {
    const page = containment.clipped(runner, "padding: 10px; border: 5px solid lime",
        "position: relative; left: -50px; top: -50px; width: 200px; height: 200px");
    Expect.box(page.box(BLUE), { x: 25, y: 25, width: 70, height: 70 });
});

suite.test("contain: paint", "does not clip the outline and the shadow of the box itself (§3.4)", (runner) => {
    const page = containment.clipped(runner, "box-shadow: 20px 0 0 blue; outline: 5px solid lime", "height: 0");
    Expect.color(page.colorAt(85, 45), BLUE, "shadow");
    Expect.color(page.colorAt(17, 45), "#00ff00", "outline");
});

suite.test("contain: paint", "clips the ink overflow of the contents (§3.4)", (runner) => {
    const page = containment.clipped(runner, "", "width: 50px; height: 50px; box-shadow: 20px 0 0 red; outline: 5px solid lime");
    Expect.color(page.colorAt(45, 45), BLUE, "inside");
    Expect.color(page.colorAt(85, 45), "#ffffff", "shadow");
    Expect.color(page.colorAt(17, 45), "#ffffff", "outline");
});

suite.test("contain: paint", "clips text (§3.4)", (runner) => {
    const page = containment.page(runner, "<r><p>abcdef</p></r>", "p { display: block; width: 36px; contain: paint }");
    const shown = page.lines()[0].glyphs.filter((glyph) => !glyph.visible.isEmpty()).map((glyph) => glyph.text).join("");
    assert.equal(shown, "abc");
});

suite.test("contain: paint", "leaves other values of overflow and text-overflow as they are (§3.4)", (runner) => {
    const hidden = containment.clipped(runner, "overflow: hidden; overflow-clip-margin: 10px");
    Expect.box(hidden.box(BLUE), { x: 20, width: 50 }, "overflow: hidden takes no clip margin");
    const page = containment.page(runner, "<r><p>abcdefgh</p></r>", "p { display: block; width: 48px; overflow: hidden; text-overflow: ellipsis;"
        + " contain: paint }");
    const shown = page.lines()[0].glyphs.filter((glyph) => !glyph.visible.isEmpty()).map((glyph) => glyph.text).join("");
    assert.equal(shown, "abc\u2026", "ellipsis");
});

suite.test("contain: paint", "clips nothing on inline boxes, row groups and display: contents (§3.4)", (runner) => {
    const inline = containment.page(runner, "<r><p><a/></p></r>", "p { display: inline; contain: paint } a { display: inline-block; width: 150px;"
        + " height: 50px; background: blue }");
    Expect.box(inline.box(BLUE), { width: 150, height: 50 }, "inline box");
    const contents = containment.page(runner, "<r><q><p><a/></p></q></r>", "q { display: block; width: 50px } p { display: contents;"
        + " contain: paint } a { display: block; width: 150px; height: 50px; background: blue }");
    Expect.box(contents.box(BLUE), { width: 150, height: 50 }, "display: contents");
    const group = containment.tablePart(runner, "g", "t { table-layout: fixed; width: 50px } PART { contain: paint } "
        + "a { width: 150px; height: 20px; background: blue }");
    Expect.near(group.box(BLUE).width, 150, "row group");
});

suite.test("contain: paint", "clips tables and captions (§3.4)", (runner) => {
    const table = containment.tablePart(runner, "t", "PART { table-layout: fixed; width: 50px; contain: paint } "
        + "a { width: 150px; height: 20px; background: blue }");
    Expect.near(table.box(BLUE).width, 50, "table");
    const caption = containment.page(runner, "<r><t><c><a/></c><w><d/></w></t></r>", TABLE + "t { table-layout: fixed; width: 50px } "
        + "c { display: table-caption; contain: paint } d { height: 20px } a { display: block; width: 150px; height: 20px; background: blue }");
    Expect.near(caption.box(BLUE).width, 50, "caption");
});
