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

class Flowed {
    render(runner, css, xml = "<r><s>one two six ten end</s><g/><h/></r>") {
        // Five words of one line each are one more than the two regions of two lines can hold.
        return runner.render({
            xml: xml,
            css: "s { display: block; width: 40px; flow-into: story } g, h { display: block; flow-from: story; width: 40px; height: 40px;"
                + " margin-left: 100px } h { margin-left: 200px } " + css
        }).page();
    }
}

const suite = new SpecSuite("css-regions-1");
const flowed = new Flowed();

suite.test(["flow-into", "flow-from"], "move content into the region chain", (runner) => {
    const page = flowed.render(runner, "");
    for (const [word, x] of [["one", 100], ["two", 100], ["six", 200], ["ten", 200]]) {
        Expect.near(page.find(word).x, x, word);
    }
    assert.equal(page.of("glyph").filter((glyph) => glyph.x < 90).length, 0, "nothing stays at the source");
});

suite.test("flow-into", "none keeps the content in place and content keeps the element", (runner) => {
    Expect.near(flowed.render(runner, "s { flow-into: none }").find("one").x, 0, "none");
    const page = flowed.render(runner, "s { flow-into: story content }");
    Expect.near(page.find("one").x, 100, "content flows the children");
});

suite.test("flow-into", "rejects reserved flow names", (runner) => {
    for (const name of ["auto", "default"]) {
        Expect.near(flowed.render(runner, "s { flow-into: " + name + " }").find("one").x, 0, name);
    }
});

suite.test("flow-into", "does not render a flow that has no region", (runner) => {
    const page = flowed.render(runner, "p { display: block }", "<r><s>ab</s><p>cd</p></r>");
    assert.deepEqual(page.strings(), ["cd"]);
});

suite.test("flow-into", "collects elements in document order, a nested one after its ancestor", (runner) => {
    const two = flowed.render(runner, "", "<r><s>one</s><g/><s>two</s></r>");
    assert.ok(two.find("one").y !== two.find("two").y && two.find("two").x === two.find("one").x);
    const page = flowed.render(runner, "t { display: block; flow-into: story }", "<r><s>one <t>two</t> six</s><g/><h/></r>");
    Expect.near(page.find("six").x, 100, "the rest of the parent stays together");
    Expect.near(page.find("two").x, 200, "the nested element follows its ancestor");
    const aside = flowed.render(runner, "t { flow-into: aside } h { flow-from: aside }", "<r><s>one <t>two</t></s><g/><h/></r>");
    Expect.near(aside.find("one").x, 100, "outer flow");
    Expect.near(aside.find("two").x, 200, "a nested element can join another flow");
});

suite.test("flow-from", "hides the children of a region", (runner) => {
    const page = flowed.render(runner, "p { display: block; flow-from: nothing }", "<r><p>own</p><n>cd</n></r>");
    assert.ok(!page.text().includes("own"), "even when the flow is empty");
});

suite.test(["flow-from", "region-fragment"], "keeps the region's own content with none and rejects unknown values", (runner) => {
    const page = flowed.render(runner, "p { display: block; flow-from: none }", "<r><p>own</p></r>");
    assert.deepEqual(page.strings(), ["own"]);
    const broken = flowed.render(runner, "g, h { region-fragment: break; region-fragment: clip }");
    assert.ok(!broken.text().includes("end"), "the invalid value is dropped");
});

suite.test("flow-from", "makes regions of block containers and of pseudo-elements with no content", (runner) => {
    const flex = flowed.render(runner, "g { display: flex }", "<r><s>one</s><g>own</g></r>");
    assert.ok(flex.text().includes("own") && !flex.text().includes("one"), "a flex container is no region");
    const pseudo = flowed.render(runner, "r::before { content: none; display: block; flow-from: story; margin-left: 100px }",
        "<r><s>one</s></r>");
    Expect.near(pseudo.find("one").x, 100, "pseudo-element region");
});

suite.test(["flow-from", "flow-into"], "leaves out a region that would receive itself", (runner) => {
    const page = flowed.render(runner, "p { display: block; flow-into: loop; flow-from: loop }", "<r><p>ab</p><n>cd</n></r>");
    assert.deepEqual(page.strings(), ["cd"]);
});

suite.test(["break-before", "break-after", "break-inside"], "break between regions", (runner) => {
    const xml = "<r><s>one</s><s>two</s><g/><h/></r>";
    for (const css of ["s + s { break-before: region }", "s:first-child { break-after: region }"]) {
        const page = flowed.render(runner, css, xml);
        Expect.near(page.find("one").x, 100, css);
        Expect.near(page.find("two").x, 200, css);
    }
    const avoid = flowed.render(runner, "s + s { break-inside: avoid-region }", "<r><s>one</s><s>two six</s><g/><h/></r>");
    Expect.near(avoid.find("two").x, 200, "avoid-region moves the whole box");
    const last = flowed.render(runner, "s + s { break-before: region }", "<r><s>one</s><s>two</s><g/></r>");
    Expect.near(last.find("two").x, 100, "region breaks are ignored in the last region");
});

suite.test("flow-into", "takes the element keyword, moves no whitespace and does not apply to pseudo-elements", (runner) => {
    Expect.near(flowed.render(runner, "s { flow-into: story element }").find("one").x, 100, "element keyword");
    const joined = flowed.render(runner, "p { display: block } s { display: inline; width: auto } g { width: 100px }",
        "<r><p><s>one</s> <s>two</s></p><g/></r>");
    Expect.near(joined.find("onetwo").x, 100, "the space between the elements stays behind");
    const generated = flowed.render(runner, "r::before { content: \"zz\"; display: block; flow-into: story }");
    Expect.near(generated.find("zz").x, 0, "::before is not moved");
});

suite.test("flow-into", "leaves cascade and inheritance to the document tree", (runner) => {
    const page = flowed.render(runner, "p { display: block; color: red } g { color: blue }", "<r><p><s>one</s></p><g/></r>");
    Expect.color(page.find("one").glyphs[0].color, "#ff0000", "inherits from its parent, not from the region");
});

suite.test("flow-from", "applies to non-replaced block containers only", (runner) => {
    for (const css of ["g { display: inline-block; vertical-align: top }", "g { display: list-item }"]) {
        Expect.near(flowed.render(runner, css).find("one").x, 100, css);
    }
    for (const css of ["g { display: grid }", "g { display: inline }", "g { content: \"x\" }"]) {
        Expect.near(flowed.render(runner, css).find("one").x, 200, css);
    }
    const hidden = flowed.render(runner, "w { display: none }", "<r><s>one</s><w><g/></w><h/></r>");
    Expect.near(hidden.find("one").x, 200, "an ancestor with display none");
    const worded = flowed.render(runner, "r::before { content: \"zz\"; display: block; flow-from: story; margin-left: 300px }");
    Expect.near(worded.find("one").x, 100, "a pseudo-element with content is no region");
});

suite.test(["flow-from", "flow-into"], "nests regions in a flow and breaks cycles of two", (runner) => {
    const nested = flowed.render(runner, "i { display: block; flow-from: inner; width: 40px; height: 20px } t { flow-into: inner }",
        "<r><s><i/></s><g/><t>ab</t></r>");
    Expect.near(nested.find("ab").x, 100, "a region inside a flow receives another flow");
    const cycle = flowed.render(runner, "a, b { display: block } a { flow-into: x; flow-from: y } b { flow-into: y; flow-from: x }",
        "<r><a>ab</a><b>cd</b><n>ef</n></r>");
    assert.deepEqual(cycle.strings(), ["ef"], "neither becomes a region");
});

suite.test("flow-from", "establishes the containing block of absolute boxes but not of fixed ones", (runner) => {
    const xml = "<r><s><a>q</a>one</s><g/><h/></r>";
    const absolute = flowed.render(runner, "a { display: block; position: absolute; top: 0; left: 0 }", xml);
    Expect.near(absolute.find("q").x, 100, "relative to the first region");
    const fixed = flowed.render(runner, "a { display: block; position: fixed; top: 0; left: 0 }", xml);
    Expect.near(fixed.find("q").x, 0, "relative to the page area");
});

suite.test("flow-from", "makes a stacking context of each region", (runner) => {
    const page = flowed.render(runner, "g { background: blue } s { position: relative; z-index: -1; background: red }",
        "<r><s>one</s><g/></r>");
    Expect.color(page.colorAt(139, 10), "#ff0000", "a negative level stays above the region background");
});

suite.test("flow-from", "takes the writing mode of the first region for the whole flow", (runner) => {
    const page = flowed.render(runner, "h { writing-mode: vertical-rl }");
    Expect.near(page.find("ten").x, page.find("six").x, "the second region stays horizontal");
    assert.ok(page.find("ten").y > page.find("six").y);
});

suite.test("flow-from", "lays out ::before first and makes room for ::after", (runner) => {
    const before = flowed.render(runner, "g::before { content: \"top\"; display: block }");
    Expect.near(before.find("top").x, 100, "::before in the region");
    assert.ok(before.find("top").y < before.find("one").y, "ahead of the flow");
    Expect.near(before.find("two").x, 200, "the flow gets the room left");
    const after = flowed.render(runner, "g::after { content: \"more\"; display: block }");
    Expect.near(after.find("more").x, 100, "::after in the region");
    assert.ok(after.find("more").y > after.find("one").y, "after the flow");
    Expect.near(after.find("two").x, 200, "flow content is removed to make room");
});

suite.test("flow-from", "sizes regions from their fragments and widths", (runner) => {
    const limited = flowed.render(runner, "g { height: auto; max-height: 20px }");
    Expect.near(limited.find("two").x, 200, "max-height limits the fragment");
    const sized = flowed.render(runner, "g { height: auto; background: blue } s + s { break-before: region }",
        "<r><s>one</s><s>two</s><g/><h/></r>");
    Expect.near(sized.box("#0000ff").height, 20, "auto height takes the fragment height");
    const wide = flowed.render(runner, "h { width: 100px }");
    Expect.near(wide.find("six").y, wide.find("ten").y, "lines break at the width of each region");
});

suite.test("flow-from", "flows through the columns of a multi-column region", (runner) => {
    const page = flowed.render(runner, "g { width: 100px; column-count: 2; column-gap: 20px }");
    for (const [word, x] of [["one", 100], ["two", 100], ["six", 160], ["ten", 160], ["end", 200]]) {
        Expect.near(page.find(word).x, x, word);
    }
});

suite.test("region-fragment", "honours overflow and matters in the last region only", (runner) => {
    const hidden = flowed.render(runner, "h { overflow: hidden }");
    const lost = !hidden.text().includes("end") || hidden.find("end").glyphs[0].y > hidden.find("end").glyphs[0].clip.y1;
    assert.ok(lost, "overflow clips what the last region cannot hold");
    Expect.near(flowed.render(runner, "g { region-fragment: break }").find("end").x, 200, "no effect before the last region");
    const fitting = flowed.render(runner, "g, h { region-fragment: break }", "<r><s>one two six</s><g/><h/></r>");
    Expect.near(fitting.find("six").x, 200, "no effect on content that fits");
    const forced = flowed.render(runner, "s + s { break-before: region } h { region-fragment: break }",
        "<r><s>one</s><s>two</s><s>six</s><g/><h/></r>");
    assert.ok(forced.text().includes("six"), "content before the last break is kept");
});

suite.test(["break-before", "break-after"], "avoid a region break between boxes", (runner) => {
    const xml = "<r><s>one</s><s>two</s><s>six</s><g/><h/></r>";
    for (const css of ["s:last-of-type { break-before: avoid-region }", "s:nth-of-type(2) { break-after: avoid-region }"]) {
        const page = flowed.render(runner, "s { orphans: 1; widows: 1 } " + css, xml);
        Expect.near(page.find("two").x, 200, css);
        Expect.near(page.find("six").x, 200, css);
    }
});

suite.test("region-fragment", "lets a forced region break take precedence when the content does not fit", (runner) => {
    const page = flowed.render(runner, "s + s { break-before: region } g, h { region-fragment: break }",
        "<r><s>one</s><s>two</s><s>six ten</s><g/><h/></r>");
    Expect.near(page.find("two").x, 200, "before the last break");
    assert.ok(!page.text().includes("six"), "what follows the last break is not rendered");
    const size = (value) => flowed.render(runner, "g, h { region-fragment: " + value + " } h { background: blue }").box("#0000ff").height;
    Expect.near(size("break"), size("auto"), "the region keeps its size");
});

suite.test("break-before", "avoid also avoids a region break", (runner) => {
    const page = flowed.render(runner, "s { orphans: 1; widows: 1 } s:last-of-type { break-before: avoid }",
        "<r><s>one</s><s>two</s><s>six</s><g/><h/></r>");
    Expect.near(page.find("two").x, 200, "the box before moves too");
});

suite.test("flow-from", "gives each region a block formatting context", (runner) => {
    const margin = flowed.render(runner, "g { background: blue } s { margin-top: 10px }", "<r><s>one</s><g/></r>");
    Expect.near(margin.box("#0000ff").y, 0, "the child margin does not move the region");
    const floated = flowed.render(runner, "g { height: auto; background: blue } s { float: left }", "<r><s>one</s><g/></r>");
    Expect.near(floated.box("#0000ff").height, 20, "a float is contained");
});

suite.test("flow-from", "shares the intrinsic widths of the whole flow among its regions", (runner) => {
    const page = flowed.render(runner, "s { width: auto } s + s { break-before: region } g, h { float: left; width: auto; margin-left: 0 }"
        + " g { background: blue } h { background: red }", "<r><s>abc</s><s>abcdefgh</s><g/><h/></r>");
    Expect.near(page.box("#0000ff").width, 96, "the first region is as wide as the longest content");
    Expect.near(page.box("#ff0000").x, 96, "so the second starts after it");
});

suite.test("flow-from", "takes the flow fragment height for an absolutely positioned region", (runner) => {
    const page = flowed.render(runner, "g { position: absolute; top: 0; height: auto; background: blue }", "<r><s>one two</s><g/></r>");
    Expect.near(page.box("#0000ff").height, 40, "two lines");
});

suite.test("flow-from", "overflows generated content that does not fit", (runner) => {
    const page = flowed.render(runner, "g::before { content: \"top\"; display: block; height: 40px }");
    Expect.near(page.find("top").x, 100, "::before stays");
    Expect.near(page.find("one").x, 200, "no room is left for the flow");
});

suite.test("flow-from", "adds overflow columns when a multi-column region is the last", (runner) => {
    const page = flowed.render(runner, "g { width: 100px; column-count: 2; column-gap: 20px }",
        "<r><s>one two six ten end</s><g/></r>");
    Expect.near(page.find("end").x, 220, "a third column in the inline direction");
});

suite.test("flow-from", "fragments a region across pages", (runner) => {
    const rendered = runner.render({
        xml: "<r><s>one two six ten end</s><p/><g/></r>",
        css: "s { display: block; width: 40px; flow-into: story } p { display: block; height: 560px }"
            + " g { display: block; width: 40px; flow-from: story }"
    });
    Expect.near(rendered.page(1).find("two").y - rendered.page(1).find("one").y, 20, "two lines on the first page");
    assert.ok(rendered.page(2).text().includes("six"), "the rest follows");
});

suite.test("region-fragment", "breaks the flow in the last region or lets it overflow", (runner) => {
    const auto = flowed.render(runner, "g, h { region-fragment: auto }");
    Expect.near(auto.find("end").x, 200, "auto overflows the last region");
    const broken = flowed.render(runner, "g, h { region-fragment: break }");
    assert.ok(!broken.text().includes("end"), "break drops what does not fit");
});
