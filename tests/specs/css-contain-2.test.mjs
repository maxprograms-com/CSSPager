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

class Contained {
    page(runner, css, child = "width: 150px; height: 50px; background: blue") {
        return runner.render({
            xml: "<r><p><a/></p></r>",
            css: "p { display: inline-block; vertical-align: top; min-width: 10px; min-height: 10px; background: red; " + css + " } a { display: block; "
                + child + " }"
        }).page();
    }
}

const suite = new SpecSuite("css-contain-2");
const contained = new Contained();

suite.test("contain", "size containment sizes a box as if it were empty", (runner) => {
    Expect.box(contained.page(runner, "contain: none").box("#ff0000"), { width: 150, height: 50 }, "none");
    for (const value of ["size", "strict"]) {
        Expect.box(contained.page(runner, "contain: " + value).box("#ff0000"), { width: 10, height: 10 }, value);
    }
    Expect.box(contained.page(runner, "contain: inline-size").box("#ff0000"), { width: 10, height: 50 }, "inline-size");
    Expect.box(contained.page(runner, "contain: content").box("#ff0000"), { width: 150, height: 50 }, "content has no size containment");
});

suite.test("contain", "paint containment clips and contains positioned descendants", (runner) => {
    const child = "position: absolute; left: 5px; top: 0; width: 150px; height: 50px; background: blue";
    for (const value of ["paint", "content"]) {
        const page = contained.page(runner, "position: static; margin-left: 100px; width: 50px; height: 50px; contain: " + value, child);
        Expect.box(page.box("#0000ff"), { x: 105, width: 45 }, value);
    }
    const layout = contained.page(runner, "margin-left: 100px; width: 50px; height: 50px; contain: layout", child);
    Expect.box(layout.box("#0000ff"), { x: 105, width: 150 }, "layout contains without clipping");
});

suite.test("contain", "style containment scopes counters", (runner) => {
    const strings = (value) => runner.render({
        xml: "<r><p><a/></p><a/></r>", css: "r { counter-reset: c } a { display: block; counter-increment: c } a::before { content: counter(c) } "
            + "p { display: block; contain: " + value + " }"
    }).page().strings();
    assert.deepEqual(strings("none"), ["1", "2"], "none");
    assert.deepEqual(strings("style"), ["1", "1"], "style");
});

suite.test("contain", "takes the containment keywords in any combination", (runner) => {
    Expect.box(contained.page(runner, "contain: paint size layout").box("#ff0000"), { width: 10, height: 10 }, "three keywords");
    for (const value of ["strict layout", "size size", "none size", "content paint"]) {
        Expect.box(contained.page(runner, "contain: " + value).box("#ff0000"), { width: 150, height: 50 }, "invalid: " + value);
    }
    Expect.box(contained.page(runner, "display: table; contain: size").box("#ff0000"), { width: 150, height: 50 }, "no effect on a table");
});

suite.test("contain", "size containment makes a box monolithic", (runner) => {
    const rendered = runner.render({
        xml: "<r><s/><p>aa</p></r>",
        css: "s { display: block; height: 550px } p { display: block; height: 100px; background: red; contain: size }"
    });
    assert.equal(rendered.count, 2);
    assert.equal(rendered.page(1).boxes("#ff0000").length, 0, "nothing of the box on the first page");
    Expect.box(rendered.page(2).box("#ff0000"), { y: 0, height: 100 }, "whole box on the next page");
});

suite.test("contain", "layout containment establishes a formatting context and keeps forced breaks inside", (runner) => {
    const floated = (value) => runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p { display: block; min-height: 10px; background: red; contain: " + value + " } a { float: left; width: 30px; height: 50px }"
    }).page();
    Expect.box(floated("layout").box("#ff0000"), { height: 50 }, "contains its floats");
    Expect.box(floated("none").box("#ff0000"), { height: 10 }, "without containment");
    const broken = (value) => runner.render({
        xml: "<r><x>first</x><p><a>second</a></p></r>",
        css: "x, p, a { display: block } p { padding-top: 10px; background: red; contain: " + value + " } a { break-before: page }"
    });
    assert.ok(broken("layout").page(1).boxes("#ff0000").length > 0, "the box starts before the break");
    assert.equal(broken("none").page(1).boxes("#ff0000").length, 0, "the break moves before the box");
});

suite.test("contain", "style containment scopes quote depth", (runner) => {
    const strings = (value) => runner.render({
        xml: "<r><p><a/></p><a/></r>",
        css: "r { quotes: \"<\" \">\" \"(\" \")\" } a { display: block } a::before { content: open-quote } p { display: block; contain: " + value + " }"
    }).page().strings();
    assert.deepEqual(strings("none"), ["<", "("], "none");
    assert.deepEqual(strings("style"), ["<", "<"], "style");
});

suite.test("contain", "size containment treats replaced and generated content as absent (§3.1)", (runner) => {
    const image = (css) => runner.render({
        xml: "<r><c/></r>", files: { "x.png": PngWriter.quadrants(40, [[0, 0, 255], [0, 0, 255], [0, 0, 255], [0, 0, 255]]) },
        css: "c { content: url(x.png); display: block; padding-top: 4px; background: red; " + css + " }"
    }).page().box("#ff0000");
    // Without the padding a box of height zero would paint nothing to measure.
    Expect.box(image("width: 100px; contain: size"), { width: 100, height: 4 }, "no natural height or ratio");
    Expect.box(image("width: 100px; aspect-ratio: 1 / 1; contain: size"), { width: 100, height: 104 }, "aspect-ratio is honored");
    const generated = runner.render({
        xml: "<r><p/></r>",
        css: "p { display: block; background: red; contain: size; min-height: 4px } p::before { content: \"text\" }"
    }).page();
    Expect.box(generated.box("#ff0000"), { height: 4 }, "pseudo-elements do not count");
    assert.deepEqual(generated.strings(), ["text"], "but they are laid out in place");
});

suite.test("contain", "has no effect on inline boxes and size containment none on table cells (§3)", (runner) => {
    for (const value of ["size", "layout", "paint"]) {
        const page = contained.page(runner, "display: inline; position: static; contain: " + value,
            "position: absolute; left: 0; top: 100px; width: 20px; height: 20px; background: blue");
        Expect.box(page.box("#0000ff"), { x: 0, y: 100 }, "no containing block from " + value);
    }
    const cell = contained.page(runner, "display: table-cell; contain: size");
    Expect.box(cell.box("#ff0000"), { width: 150, height: 50 }, "table cell");
});

suite.test("contain", "layout and paint containment contain absolute and fixed descendants (§3.2, §3.4)", (runner) => {
    for (const value of ["layout", "paint"]) {
        for (const position of ["absolute", "fixed"]) {
            const page = contained.page(runner, "margin-left: 100px; width: 50px; height: 50px; contain: " + value,
                "position: " + position + "; left: 5px; top: 7px; width: 20px; height: 20px; background: blue");
            Expect.box(page.box("#0000ff"), { x: 105, y: 7 }, value + " " + position);
        }
    }
});

suite.test("contain", "layout and paint containment create a stacking context (§3.2, §3.4)", (runner) => {
    const color = (value) => contained.page(runner, "width: 100px; height: 100px; contain: " + value,
        "position: relative; z-index: -1; width: 100px; height: 100px; background: blue").colorAt(50, 50);
    Expect.color(color("none"), "#ff0000", "behind without containment");
    Expect.color(color("layout"), "#0000ff", "layout");
    Expect.color(color("paint"), "#0000ff", "paint");
});

suite.test("contain", "a layout contained box has no baseline (§3.2)", (runner) => {
    const offset = (value) => {
        const page = runner.render({
            xml: "<r><p><a>in</a></p>out</r>",
            css: "p { display: inline-block; height: 60px; contain: " + value + " } a { display: block }"
        }).page();
        return page.find("out").y - page.find("in").y;
    };
    Expect.near(offset("none"), 0, "shared baseline");
    assert.ok(offset("layout") > 30, "aligned by its bottom edge");
});

suite.test("contain", "paint containment clips at the rounded corners (§3.4)", (runner) => {
    const page = contained.page(runner, "width: 100px; height: 100px; border-radius: 50px; contain: paint",
        "width: 100px; height: 100px; background: blue");
    Expect.color(page.colorAt(50, 50), "#0000ff", "centre");
    Expect.color(page.colorAt(3, 3), "#ffffff", "corner is clipped");
});

suite.test("contain", "style containment scopes counter-increment and counter-set but not counter() (§3.3)", (runner) => {
    const example = runner.render({
        xml: "<r><d/></r>",
        css: "d { display: block; contain: style; counter-increment: n } d::before, d::after { content: counters(n, '.') ' ' } "
            + "d::after { counter-increment: n 2 }"
    }).page().strings().join("").replace(/\s/g, "");
    assert.equal(example, "11.2", "the example of the specification");
    const set = (value) => runner.render({
        xml: "<r><p><a/></p><b/></r>",
        css: "r { counter-reset: c 5 } p, a, b { display: block } p { contain: " + value + " } a { counter-set: c 9 } "
            + "b::before { content: counter(c) }"
    }).page().strings();
    assert.deepEqual(set("none"), ["9"], "none");
    assert.deepEqual(set("style"), ["5"], "style");
});

suite.test("contain", "strict and content include style containment (§2)", (runner) => {
    for (const value of ["strict", "content"]) {
        const strings = runner.render({
            xml: "<r><p><a/></p><a/></r>", css: "r { counter-reset: c } a { display: block; height: 20px; counter-increment: c } "
                + "a::before { content: counter(c) } p { display: block; height: 20px; contain: " + value + " }"
        }).page().strings();
        assert.deepEqual(strings, ["1", "1"], value);
    }
});

suite.test("contain", "applies to generated content pseudo-elements (§2)", (runner) => {
    const page = runner.render({
        xml: "<r><p/></r>",
        css: "p { display: block } p::before { content: \"wide text\"; display: inline-block; background: red; contain: size; min-width: 10px;"
            + " min-height: 10px }"
    }).page();
    Expect.box(page.box("#ff0000"), { width: 10 });
});

suite.test("contain", "size containment gives empty intrinsic sizes and keeps the baseline (§3.1)", (runner) => {
    for (const keyword of ["min-content", "max-content"]) {
        const page = contained.page(runner, "width: " + keyword + "; contain: size");
        Expect.box(page.box("#ff0000"), { width: 10 }, keyword);
    }
    const page = runner.render({
        xml: "<r><p><a>in</a></p>out</r>",
        css: "p { display: inline-block; height: 60px; width: 40px; contain: size } a { display: block }"
    }).page();
    Expect.near(page.find("out").y, page.find("in").y, "baseline");
});

suite.test("contain", "size containment applies to a table caption (§3.1)", (runner) => {
    const page = runner.render({
        xml: "<r><t><c><a/></c><w><d>x</d></w></t></r>",
        css: "t { display: table } c { display: table-caption; background: red; min-height: 4px; contain: size } a { display: block;"
            + " height: 50px } w { display: table-row } d { display: table-cell }"
    }).page();
    Expect.box(page.box("#ff0000"), { height: 4 });
});

suite.test("contain", "paint containment clips table cells and not table rows (§3.4)", (runner) => {
    const clip = (display) => runner.render({
        xml: "<r><t><w><d><a/></d></w></t></r>",
        css: "t { display: table; table-layout: fixed; width: 50px; border-spacing: 0 } w { display: table-row } d { display: table-cell;"
            + " padding: 0 } a { display: block; width: 150px; height: 20px; background: blue } " + display + " { contain: paint }"
    }).page().box("#0000ff").width;
    Expect.near(clip("d"), 50, "cell");
    Expect.near(clip("w"), 150, "row");
});

suite.test("contain", "paint containment clips at the overflow clip edge (§3.4)", (runner) => {
    const page = contained.page(runner, "width: 50px; height: 50px; contain: paint; overflow-clip-margin: 10px",
        "width: 150px; height: 20px; background: blue");
    Expect.box(page.box("#0000ff"), { x: 0, width: 60 });
});

suite.test("contain", "no containment applies to an internal ruby box (§3.1, §3.2, §3.4)", (runner) => {
    const width = (value) => runner.render({
        xml: "<r><u>a<t>long annotation</t></u></r>",
        css: "u { display: ruby } t { display: ruby-text; background: red; contain: " + value + " }"
    }).page().box("#ff0000").width;
    Expect.near(width("size"), width("none"));
});

suite.test("content-visibility", "hidden skips every descendant and auto scopes counters (§4)", (runner) => {
    const hidden = runner.render({
        xml: "<r><p><a>seen</a><b>placed</b></p></r>",
        css: "r { position: relative } p { display: block; height: 50px; content-visibility: hidden } a { display: block; visibility: visible }"
            + " b { position: absolute; left: 0; top: 100px }"
    }).page();
    assert.deepEqual(hidden.strings(), [], "no descendant turns it back on");
    const auto = runner.render({
        xml: "<r><p><a/></p><a/></r>", css: "r { counter-reset: c } a { display: block; counter-increment: c } a::before { content: counter(c) } "
            + "p { display: block; content-visibility: auto }"
    }).page().strings();
    assert.deepEqual(auto, ["1", "1"], "style containment");
});

suite.test("content-visibility", "has no effect where layout containment cannot apply and drops invalid values (§4)", (runner) => {
    const row = runner.render({
        xml: "<r><t><w><d>cell</d></w></t></r>",
        css: "t { display: table } w { display: table-row; content-visibility: hidden } d { display: table-cell }"
    }).page();
    assert.deepEqual(row.strings(), ["cell"], "table row");
    const invalid = runner.render({
        xml: "<r><p>shown</p></r>", css: "p { display: block; content-visibility: visible; content-visibility: none }"
    }).page();
    assert.deepEqual(invalid.strings(), ["shown"], "invalid value");
});

suite.test("content-visibility", "keeps the box itself and applies the containments (§4)", (runner) => {
    const hidden = runner.render({
        xml: "<r><p><a>inside</a></p></r>",
        css: "p { display: block; height: 100px; background: red; border: 5px solid lime; content-visibility: hidden } a { display: block }"
    }).page();
    Expect.box(hidden.box("#ff0000"), { height: 110 }, "background and border are painted");
    assert.deepEqual(hidden.strings(), [], "contents are not");
    const replaced = runner.render({
        xml: "<r><c/></r>", files: { "x.png": PngWriter.quadrants(40, [[0, 0, 255], [0, 0, 255], [0, 0, 255], [0, 0, 255]]) },
        css: "c { content: url(x.png); display: block; width: 40px; height: 40px; background: red; content-visibility: hidden }"
    }).page();
    assert.equal(replaced.images().length, 0, "replaced content is skipped");
    Expect.box(replaced.box("#ff0000"), { width: 40, height: 40 });
    const auto = contained.page(runner, "margin-left: 100px; width: 50px; height: 50px; content-visibility: auto",
        "position: absolute; left: 5px; top: 0; width: 150px; height: 50px; background: blue");
    Expect.box(auto.box("#0000ff"), { x: 105, width: 45 }, "auto turns on paint containment");
    const inline = runner.render({ xml: "<r><p>shown</p></r>", css: "p { display: inline; content-visibility: hidden }" }).page();
    assert.deepEqual(inline.strings(), ["shown"], "no effect on a non-atomic inline");
});

suite.test("content-visibility", "hidden skips the contents of a box", (runner) => {
    const render = (value) => runner.render({
        xml: "<r><p><a>inside</a></p><a>after</a></r>",
        css: "p { display: block; background: red; content-visibility: " + value + " } a { display: block }"
    }).page();
    assert.deepEqual(render("visible").strings(), ["inside", "after"], "visible");
    assert.deepEqual(render("auto").strings(), ["inside", "after"], "everything on paper is relevant to the reader");
    assert.deepEqual(render("hidden").strings(), ["after"], "hidden");
    Expect.near(render("hidden").find("after").y, render("visible").find("after").y - 20, "sized as empty");
});
