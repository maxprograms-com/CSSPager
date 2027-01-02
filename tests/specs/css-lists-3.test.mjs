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

class Listed {
    render(runner, css, xml = "<r><l><i>a</i><i>b</i></l></r>") {
        return runner.render({
            xml, css: "l { display: block; margin-left: 100px } i { display: list-item } " + css,
            files: { "mark.png": new PngWriter().solid(10, 10, [255, 0, 0]) }
        }).page();
    }

    counted(runner, css, xml = "<r><i/><i/><i/></r>") {
        return runner.render({ xml, css: "i { display: block } i::before { content: counter(c) } " + css }).page().strings();
    }
}

const suite = new SpecSuite("css-lists-3");
const listed = new Listed();

suite.test("counter-reset", "creates counters with a start value", (runner) => {
    assert.deepEqual(listed.counted(runner, "r { counter-reset: c 5 } i { counter-increment: c }"), ["6", "7", "8"], "value");
    assert.deepEqual(listed.counted(runner, "r { counter-reset: c } i { counter-increment: c }"), ["1", "2", "3"], "default zero");
    assert.deepEqual(listed.counted(runner, "r { counter-reset: reversed(c) } i { counter-increment: c -1 }"), ["3", "2", "1"], "reversed");
});

suite.test("counter-increment", "advances counters", (runner) => {
    assert.deepEqual(listed.counted(runner, "i { counter-increment: c 10 }", "<r><i/><i/></r>"), ["10", "20"], "amount");
    assert.deepEqual(listed.counted(runner, "i { counter-increment: c -1 }", "<r><i/><i/></r>"), ["-1", "-2"], "negative");
    assert.deepEqual(listed.counted(runner, "r { counter-reset: c } i { counter-increment: none }", "<r><i/></r>"), ["0"], "none");
});

suite.test("counter-set", "sets a counter value", (runner) => {
    assert.deepEqual(listed.counted(runner, "r { counter-reset: c } i { counter-increment: c } i:nth-child(2) { counter-set: c 10 }"),
        ["1", "10", "11"], "after increment");
    assert.deepEqual(listed.counted(runner, "r { counter-reset: c 5 } i { counter-set: c }", "<r><i/></r>"), ["0"], "default zero");
    assert.deepEqual(listed.counted(runner, "i { counter-set: c 4 c 7 }", "<r><i/></r>"), ["7"], "last of one name");
    assert.deepEqual(listed.counted(runner, "r { counter-reset: c 5 } i { counter-set: none }", "<r><i/></r>"), ["5"], "none");
});

suite.test(["counter-reset", "counter-increment"], "handle several names and names that are not there yet", (runner) => {
    const two = "r { counter-reset: c 1 d 5 } i { counter-increment: c d 2 } i::before { content: counter(c) \"-\" counter(d) }";
    assert.deepEqual(listed.counted(runner, two, "<r><i/></r>"), ["2-7"], "list of names");
    assert.deepEqual(listed.counted(runner, "r { counter-reset: c 3 c 8 }", "<r><i/></r>"), ["8"], "last reset of one name");
    assert.deepEqual(listed.counted(runner, "i { counter-increment: c c 2 }", "<r><i/></r>"), ["3"], "increments compound");
    assert.deepEqual(listed.counted(runner, "i { counter-increment: c }", "<r><i/><i/></r>"), ["1", "2"], "increment creates");
    assert.deepEqual(listed.counted(runner, "", "<r><i/></r>"), ["0"], "use creates");
});

suite.test(["counter-reset", "counter-increment"], "nest and inherit through the tree", (runner) => {
    const nested = "r { display: block; counter-reset: c } i { counter-increment: c } i::before { content: counters(c, \".\") }";
    assert.deepEqual(listed.counted(runner, nested, "<r><i/><i><r><i/><i/></r></i><i/></r>"), ["1", "2", "2.1", "2.2", "3"], "nested counters");
    const chain = "r { counter-reset: c } a, b, e { display: block } a, b { counter-increment: c }"
        + " a::before, b::before, e::before { content: counter(c) }";
    // the value comes from the preceding element in tree order, here a child of the previous sibling
    assert.deepEqual(listed.counted(runner, chain, "<r><a><b/></a><e/></r>"), ["1", "2", "2"], "value in tree order");
    const siblings = "a { counter-reset: c 10 } i { counter-increment: c }";
    assert.deepEqual(listed.counted(runner, siblings, "<r><a/><i/><a/><i/></r>"), ["11", "11"], "a sibling replaces the counter");
});

suite.test(["counter-reset", "counter-increment"], "have no effect on elements without a box", (runner) => {
    const css = "h { display: none; counter-increment: c 10 } i { counter-increment: c }";
    assert.deepEqual(listed.counted(runner, css, "<r><i/><h/><i/></r>"), ["1", "2"], "display none");
});

suite.test("counter-increment", "leaves the automatic list-item counter alone unless it names it", (runner) => {
    const markers = (css) => listed.render(runner, "i { list-style-type: decimal } " + css).strings().map((line) => line.replace(/ /g, ""));
    assert.deepEqual(markers("i { counter-increment: other }"), ["1.a", "2.b"], "another counter");
    assert.deepEqual(markers("i { counter-increment: none }"), ["1.a", "2.b"], "none");
    assert.deepEqual(markers("i { counter-increment: list-item 2 }"), ["2.a", "4.b"], "explicit step");
    assert.deepEqual(markers("i { counter-increment: list-item 0 }"), ["0.a", "0.b"], "turned off");
});

suite.test("counter-reset", "takes a start value or computes it for reversed counters", (runner) => {
    assert.deepEqual(listed.counted(runner, "r { counter-reset: reversed(c) 10 } i { counter-increment: c -1 }"), ["9", "8", "7"], "given start");
    assert.deepEqual(listed.counted(runner, "r { counter-reset: reversed(c) } i { counter-increment: c -2 }"), ["6", "4", "2"], "computed start");
});

suite.test(["counter-reset", "counter-set"], "act on the list-item counter", (runner) => {
    const markers = (css) => listed.render(runner, "i { list-style-type: decimal } " + css).strings().map((line) => line.replace(/ /g, ""));
    assert.deepEqual(markers("l { counter-reset: list-item 5 }"), ["6.a", "7.b"], "reset");
    assert.deepEqual(markers("i:nth-child(2) { counter-set: list-item 10 }"), ["1.a", "10.b"], "set");
    assert.deepEqual(markers("l { counter-reset: reversed(list-item) }"), ["2.a", "1.b"], "reversed");
    assert.deepEqual(markers("l { counter-reset: reversed(list-item) 7 }"), ["6.a", "5.b"], "reversed with a start");
});

suite.test("list-style-type", "styles the marker box through ::marker", (runner) => {
    const page = listed.render(runner, "i { list-style-type: decimal } i::marker { color: red; font-size: 40px }");
    const marker = page.find("1.");
    assert.equal(marker.size, 40, "size");
    Expect.color(marker.glyphs[0].color.rgb, "#ff0000", "color");
    Expect.color(page.find("a").glyphs[0].color.rgb, "#000000", "the item keeps its own");
});

suite.test("list-style-type", "chooses the marker", (runner) => {
    const at = (value) => listed.render(runner, "i { list-style-type: " + value + " }").strings().map((line) => line.replace(/ /g, ""));
    assert.deepEqual(at("disc"), ["\u2022a", "\u2022b"], "disc");
    assert.deepEqual(at("decimal"), ["1.a", "2.b"], "decimal");
    assert.deepEqual(at("lower-alpha"), ["a.a", "b.b"], "lower-alpha");
    assert.deepEqual(at("upper-roman"), ["I.a", "II.b"], "upper-roman");
    assert.deepEqual(at("\"-\""), ["-a", "-b"], "string");
    assert.deepEqual(at("none"), ["a", "b"], "none");
    assert.deepEqual(at("no-such-style"), ["1.a", "2.b"], "an unknown style is decimal");
    const custom = "@counter-style paren { system: numeric; symbols: '0' '1' '2' '3' '4' '5' '6' '7' '8' '9'; prefix: '('; suffix: ')' }";
    assert.deepEqual(listed.render(runner, custom + " i { list-style-type: paren }").strings().map((line) => line.replace(/ /g, "")),
        ["(1)a", "(2)b"], "prefix and suffix of the style");
    assert.deepEqual(listed.render(runner, "l { list-style-type: upper-alpha }").strings().map((line) => line.replace(/ /g, "")),
        ["A.a", "B.b"], "inherited");
});

suite.test("list-style-position", "puts the marker outside or inside", (runner) => {
    const x = (value) => listed.render(runner, "i { list-style-type: decimal; list-style-position: " + value + " }").find("a").x;
    Expect.near(x("outside"), 100, "outside leaves the content in place");
    assert.ok(x("inside") > 120, "inside takes space");
    const inline = listed.render(runner, "i { display: inline list-item; list-style-type: decimal; list-style-position: outside }");
    assert.ok(inline.find("a").x > 120, "an inline list item has its marker inside");
});

suite.test("list-style-image", "uses an image as the marker", (runner) => {
    const page = listed.render(runner, "i { list-style-image: url(mark.png) }");
    assert.equal(page.images().length, 2, "one for each item");
    assert.equal(listed.render(runner, "i { list-style-image: none }").images().length, 0, "none");
    const missing = listed.render(runner, "i { list-style-type: decimal; list-style-image: url(absent.png) }");
    assert.deepEqual(missing.strings().map((line) => line.replace(/ /g, "")), ["1.a", "2.b"], "the type replaces a missing image");
});

suite.test("list-style", "sets type, position and image", (runner) => {
    assert.ok(listed.render(runner, "i { list-style: inside decimal }").find("a").x > 120, "position and type");
    assert.deepEqual(listed.render(runner, "i { list-style: none }").strings(), ["a", "b"], "none");
    assert.equal(listed.render(runner, "i { list-style: url(mark.png) }").images().length, 2, "image");
    const lines = (css) => listed.render(runner, css).strings().map((line) => line.replace(/ /g, ""));
    assert.deepEqual(lines("i { list-style: none disc }"), ["\u2022a", "\u2022b"], "none goes to the image");
    assert.deepEqual(lines("i { list-style: none url(mark.png) }"), ["a", "b"], "none goes to the type");
    assert.equal(listed.render(runner, "i { list-style: none url(mark.png) }").images().length, 2, "beside an image");
    assert.deepEqual(lines("i { list-style-type: decimal; list-style: none disc url(mark.png) }"), ["1.a", "2.b"], "a syntax error");
    assert.deepEqual(lines("i { list-style-type: decimal; list-style: outside }"), ["\u2022a", "\u2022b"], "omitted type is reset");
});

suite.test(["counter-reset", "counter-increment", "counter-set"], "reject other values", (runner) => {
    for (const value of ["none 3", "c 1.5", "3 c"]) {
        assert.deepEqual(listed.counted(runner, "r { counter-reset: c 2; counter-reset: " + value + " }", "<r><i/></r>"), ["2"], "reset " + value);
        assert.deepEqual(listed.counted(runner, "i { counter-increment: c; counter-increment: " + value + " }", "<r><i/></r>"), ["1"],
            "increment " + value);
        assert.deepEqual(listed.counted(runner, "i { counter-set: c 4; counter-set: " + value + " }", "<r><i/></r>"), ["4"], "set " + value);
    }
});

suite.test(["counter-reset", "counter-increment", "counter-set"], "apply reset, then increment, then set", (runner) => {
    assert.deepEqual(listed.counted(runner, "i { counter-reset: c 5; counter-increment: c 2 }", "<r><i/></r>"), ["7"], "reset then increment");
    assert.deepEqual(listed.counted(runner, "i { counter-set: c 20; counter-increment: c 2; counter-reset: c 5 }", "<r><i/></r>"), ["20"],
        "set last");
});

suite.test("counter-increment", "works on pseudo-elements that generate a box", (runner) => {
    const strings = (css) => listed.counted(runner, css, "<r><i/><i/></r>");
    assert.deepEqual(strings("i::before { counter-increment: c }"), ["1", "2"], "before");
    assert.deepEqual(strings("i::before { content: none; counter-increment: c } i::after { content: counter(c) }"), ["0", "0"], "no box");
    assert.deepEqual(strings("i { counter-increment: c; visibility: hidden } i::before { visibility: visible }"), ["1", "2"],
        "hidden elements still count");
});

suite.test(["counter-reset", "counter-increment"], "number headings from sibling counters", (runner) => {
    const page = runner.render({
        xml: "<r><a/><b/><b/><c/><a/><b/></r>",
        css: "r { counter-reset: a b c } a, b, c { display: block } a { counter-increment: a; counter-reset: b c } "
            + "b { counter-increment: b; counter-reset: c } c { counter-increment: c } "
            + "a::before { content: counter(a, upper-alpha) } b::before { content: counter(a, upper-alpha) \".\" counter(b) } "
            + "c::before { content: counter(a, upper-alpha) \".\" counter(b, decimal) \".\" counter(c, lower-roman) }"
    }).page();
    assert.deepEqual(page.strings(), ["A", "A.1", "A.2", "A.2.i", "B", "B.1"]);
});

suite.test("counter-reset", "formats counter() and counters() with any counter style", (runner) => {
    const shown = (content) => listed.counted(runner, "r { counter-reset: c 3 } i::before { content: " + content + " }", "<r><i/></r>");
    assert.deepEqual(shown("counter(c, upper-latin)"), ["C"], "upper-latin");
    assert.deepEqual(shown("counter(c, no-such-style)"), ["3"], "unknown is decimal");
    assert.deepEqual(shown("\"[\" counter(c, none) \"]\""), ["[]"], "none");
    assert.deepEqual(shown("counter(c, disc)"), ["\u2022"], "disc");
    assert.deepEqual(shown("counter(c, symbols(cyclic \"x\" \"y\"))"), ["x"], "symbols()");
    assert.deepEqual(shown("counters(c, \"-\", lower-roman)"), ["iii"], "counters()");
    assert.deepEqual(shown("counters(d, \".\")"), ["0"], "a missing counter is created");
});

suite.test("list-style-type", "numbers nested lists through the list-item counter", (runner) => {
    const page = runner.render({
        xml: "<r><l><i>a</i><i>b<l><i>c</i><i>d</i></l></i><i>e</i></l></r>",
        css: "l { display: block; counter-reset: list-item; margin-left: 100px } i { display: list-item } "
            + "i::marker { content: \"(\" counters(list-item, \".\") \") \" }"
    }).page();
    assert.deepEqual(page.strings().map((line) => line.replace(/ /g, "")), ["(1)a", "(2)b", "(2.1)c", "(2.2)d", "(3)e"]);
});

suite.test("list-style-type", "defaults to disc and takes strings and symbols()", (runner) => {
    const at = (css) => listed.render(runner, css).strings().map((line) => line.replace(/ /g, ""));
    assert.deepEqual(at(""), ["\u2022a", "\u2022b"], "initial");
    assert.deepEqual(at("i { list-style-type: \"Note: \"; list-style-position: inside }"), ["Note:a", "Note:b"], "string");
    assert.deepEqual(at("i { list-style-type: symbols(cyclic \"x\" \"y\") }"), ["xa", "yb"], "symbols()");
});

suite.test("list-style-type", "fills the marker only when content is normal and there is no image", (runner) => {
    const page = (css) => listed.render(runner, "i { list-style-type: decimal } " + css);
    const lines = (css) => page(css).strings().map((line) => line.replace(/ /g, ""));
    assert.deepEqual(lines("i::marker { content: \"*\" }"), ["*a", "*b"], "content replaces the type");
    assert.equal(page("i { list-style-image: url(mark.png) } i::marker { content: \"*\" }").images().length, 0, "content replaces the image");
    assert.deepEqual(lines("i { list-style-type: none } i::marker { content: \"*\" }"), ["*a", "*b"], "with no type");
    assert.deepEqual(lines("i::marker { content: none }"), ["a", "b"], "none suppresses it");
    const image = page("i { list-style-image: url(mark.png) }");
    assert.equal(image.images().length, 2, "image");
    assert.deepEqual(image.strings().map((line) => line.trim()), ["a", "b"], "the image replaces the type");
    assert.equal(page("l { list-style-image: url(mark.png) }").images().length, 2, "inherited");
});

suite.test("list-style-type", "gives a marker to list items only", (runner) => {
    const page = listed.render(runner, "i { display: block } i::marker { content: \"*\" }");
    assert.deepEqual(page.strings(), ["a", "b"]);
});

suite.test("list-style-type", "applies only text properties to the marker", (runner) => {
    const inside = "i { list-style: inside decimal } ";
    const plain = listed.render(runner, inside).find("a").x;
    const boxed = listed.render(runner, inside + "i::marker { margin-right: 50px; padding-right: 20px; width: 200px; background: red }");
    Expect.near(boxed.find("a").x, plain, "box properties have no effect");
    assert.equal(boxed.fills("#ff0000").length, 0, "no background");
    const spaced = listed.render(runner, inside + "i::marker { letter-spacing: 5px }").find("a").x;
    assert.ok(spaced > plain + 4, "letter-spacing");
});

suite.test("list-style-type", "keeps spaces and case in the marker", (runner) => {
    const at = (content) => listed.render(runner, "i { list-style-position: inside } i::marker { content: " + content + " }").find("a").x;
    Expect.near(at("\"-   \"") - at("\"-\""), 36, "preserved spaces");
    const upper = listed.render(runner, "i { list-style-type: lower-alpha; text-transform: uppercase }").strings();
    assert.deepEqual(upper.map((line) => line.replace(/ /g, "")), ["a.A", "b.B"], "no text-transform");
});

suite.test("list-style-position", "keeps an outside marker on the start side of the box", (runner) => {
    const ltr = listed.render(runner, "i { list-style-type: decimal; width: 200px }");
    assert.ok(ltr.find("1.").end <= 100.5, "left of a left-to-right item");
    const rtl = listed.render(runner, "l { direction: rtl; width: 200px } i { list-style-type: \"*\" }");
    assert.ok(rtl.find("*").x >= 299.5, "right of a right-to-left item");
    assert.ok(listed.render(runner, "l { list-style-position: inside }").find("a").x > 110, "inherited");
});

suite.test("list-style", "takes its values in any order and resets the rest", (runner) => {
    const lines = (css) => listed.render(runner, css).strings().map((line) => line.replace(/ /g, ""));
    assert.deepEqual(lines("i { list-style: upper-roman inside }"), ["I.a", "II.b"], "type first");
    assert.equal(listed.render(runner, "i { list-style-image: url(mark.png); list-style: decimal }").images().length, 0, "image reset");
    assert.equal(listed.render(runner, "i { list-style: url(mark.png); list-style: none }").images().length, 0, "none resets both");
    Expect.near(listed.render(runner, "i { list-style-position: inside; list-style: disc }").find("a").x, 100, "position reset");
});

suite.test("counter-reset", "computes a reversed start value up to the first counter-set", (runner) => {
    const reversed = "r { counter-reset: reversed(c) } i { counter-increment: c -1 } ";
    assert.deepEqual(listed.counted(runner, reversed + "i:nth-child(2) { counter-set: c 10 }"), ["11", "10", "9"], "counter-set");
    assert.deepEqual(listed.counted(runner, reversed + "i:nth-child(3) { counter-increment: c 0 }"), ["2", "1", "1"], "zero increment");
    const lists = runner.render({
        xml: "<r><l><i/><i/></l><l><i/><i/><i/></l></r>",
        css: "l { display: block; counter-reset: reversed(c) } i { display: block; counter-increment: c -1 } i::before { content: counter(c) }"
    }).page();
    assert.deepEqual(lists.strings(), ["2", "1", "3", "2", "1"], "each scope on its own");
});

suite.test("counter-increment", "counts a reversed list-item counter down with explicit steps", (runner) => {
    const css = "i { list-style-type: decimal } l { counter-reset: reversed(list-item) } i:last-child { counter-increment: list-item -2 }";
    const lines = listed.render(runner, css, "<r><l><i>a</i><i>b</i><i>c</i></l></r>").strings();
    assert.deepEqual(lines.map((line) => line.replace(/ /g, "")), ["5.a", "4.b", "2.c"]);
});

suite.test(["counter-reset", "counter-set"], "number tiered lists through the list-item counter", (runner) => {
    const page = runner.render({
        xml: "<r><l><i>a</i><i id='v'>b<l id='s'><i>c</i><i>d<l id='t'><i>e</i><i>f</i></l></i><i>g</i></l></i><i>h</i></l></r>",
        css: "l { display: block; counter-reset: list-item; margin-left: 40px } i { display: list-item } "
            + "#v { counter-set: list-item 5 } #s { counter-reset: list-item 2 } #t { counter-reset: reversed(list-item) } "
            + "i::marker { content: counters(list-item, \".\") \". \" }"
    }).page();
    assert.deepEqual(page.strings().map((line) => line.replace(/ /g, "")),
        ["1.a", "5.b", "5.3.c", "5.4.d", "5.4.2.e", "5.4.1.f", "5.5.g", "6.h"]);
});

suite.test("counter-reset", "gives each list its own counter and returns to the outer one", (runner) => {
    const page = runner.render({
        xml: "<r><l><i/><i><l><i/></l></i><i/></l><l><i/></l></r>",
        css: "l { display: block; counter-reset: c } i { display: block } i::before { content: counter(c); counter-increment: c }"
    }).page();
    assert.deepEqual(page.strings(), ["1", "2", "1", "3", "1"]);
});

suite.test("counter-reset", "on a pseudo-element does not reach the following siblings of its element", (runner) => {
    const css = "a, e { display: block } a::before { counter-reset: c 5; content: counter(c) } e::before { content: counter(c) }";
    assert.deepEqual(listed.counted(runner, css, "<r><a/><e/></r>"), ["5", "0"]);
});

suite.test(["counter-reset", "counter-set", "counter-increment"], "do nothing on an element that generates no box", (runner) => {
    const count = "i { counter-increment: c } h { counter-reset: c 40; counter-set: c 50; counter-increment: c 10 } ";
    assert.deepEqual(listed.counted(runner, count + "h { display: none }", "<r><i/><h/><i/></r>"), ["1", "2"], "display none");
    assert.deepEqual(listed.counted(runner, count + "h { display: contents }", "<r><i/><h/><i/></r>"), ["1", "2"], "display contents");
});

suite.test("counter-set", "creates a counter that following siblings inherit", (runner) => {
    assert.deepEqual(listed.counted(runner, "i { counter-set: c 5 }", "<r><i/><i/></r>"), ["5", "5"], "created on each");
    assert.deepEqual(listed.counted(runner, "i:first-child { counter-set: c 5 } i:last-child { counter-increment: c }", "<r><i/><i/></r>"),
        ["5", "6"], "inherited");
});

suite.test("counter-reset", "is replaced as a whole by a later declaration", (runner) => {
    const css = "i { counter-reset: c 5 } i { counter-reset: d 9 } i::before { content: counter(c) \"-\" counter(d) }";
    assert.deepEqual(listed.counted(runner, css, "<r><i/></r>"), ["0-9"]);
});

suite.test("counter-reset", "rejects malformed counter() and counters()", (runner) => {
    const shown = (content) => listed.counted(runner, "i::before { content: \"x\"; content: " + content + " }", "<r><i/></r>");
    assert.deepEqual(shown("counter(none)"), ["x"], "none is not a counter name");
    assert.deepEqual(shown("counters(c)"), ["x"], "counters() needs a string");
    assert.deepEqual(shown("counter(c, \"s\")"), ["x"], "a string is not a counter style");
});

suite.test("list-style-type", "puts the prefix, suffix and spaces of the marker string in the marker box", (runner) => {
    const x = (value) => listed.render(runner, "i { list-style-position: inside; list-style-type: " + value + " }").find("a").x;
    Expect.near(x("decimal"), 136, "suffix of decimal");
    Expect.near(x("\"Note: \""), 172, "a string as it is");
});

suite.test("list-style-image", "follows the image with one space", (runner) => {
    const page = listed.render(runner, "i { list-style-position: inside; list-style-image: url(mark.png) }");
    Expect.near(page.find("a").x, 122, "image and space");
});

suite.test("list-style-image", "takes any image", (runner) => {
    const page = listed.render(runner, "i { list-style-position: inside; list-style-image: linear-gradient(red, red) }");
    Expect.color(page.colorAt(105, 10), "#ff0000", "gradient marker");
    assert.ok(page.find("a").x > 112, "it takes space");
});

suite.test("list-style", "falls back to the type when the image is invalid", (runner) => {
    const lines = listed.render(runner, "i { list-style: url(absent.png) decimal }").strings();
    assert.deepEqual(lines.map((line) => line.replace(/ /g, "")), ["1.a", "2.b"]);
});

suite.test("list-style-type", "counts list items that show no marker", (runner) => {
    const lines = (css) => listed.render(runner, css, "<r><l><i>a</i><i>b</i><i>c</i></l></r>").strings()
        .map((line) => line.replace(/ /g, ""));
    assert.deepEqual(lines("i { list-style-type: decimal } i:nth-child(2) { list-style-type: none }"), ["1.a", "b", "3.c"], "numbering");
    assert.deepEqual(lines("i { list-style: none } i::before { content: counter(list-item) }"), ["1a", "2b", "3c"], "readable");
});

suite.test("list-style-type", "gives pseudo-element list items a marker that needs its own selector", (runner) => {
    const base = "i { display: block } i::before { content: \"t\"; display: list-item; list-style: inside \"-\" } ";
    const lines = (css) => listed.render(runner, base + css).strings().map((line) => line.replace(/ /g, ""));
    assert.deepEqual(lines("::marker { content: \"*\" }"), ["-t", "a", "-t", "b"], "::marker alone");
    assert.deepEqual(lines("i::before::marker { content: \"+\" }"), ["+t", "a", "+t", "b"], "::before::marker");
});

suite.test("list-style-type", "passes inherited text properties to the marker", (runner) => {
    const marker = listed.render(runner, "i { list-style-type: decimal; color: red; font-size: 30px }").find("1.");
    assert.equal(marker.size, 30, "size");
    Expect.color(marker.glyphs[0].color.rgb, "#ff0000", "color");
});

suite.test("list-style-position", "places an outside marker at the top in vertical writing", (runner) => {
    const page = listed.render(runner, "l { writing-mode: vertical-rl; margin-top: 100px; height: 200px } i::marker { content: \"*\" }");
    assert.ok(page.find("*").y < page.find("a").y);
});

suite.test("marker-side", "is inherited and follows a right-to-left list", (runner) => {
    const marker = (css) => listed.render(runner, css + " l { width: 200px } i::marker { content: \"*\" }").find("*").x;
    assert.ok(marker("l { marker-side: match-parent; direction: ltr } i { direction: rtl }") < 100, "inherited");
    assert.ok(marker("l { direction: rtl } i { direction: ltr; marker-side: match-parent }") > 250, "right-to-left list");
});

suite.test("marker-side", "chooses whose direction places the marker", (runner) => {
    const marker = (value) => listed.render(runner, "l { direction: ltr; width: 200px } i { direction: rtl; marker-side: " + value + " }"
        + " i::marker { content: \"*\" }").find("*").x;
    assert.ok(marker("match-self") > 250, "the item is right to left");
    assert.ok(marker("match-parent") < 100, "the list is left to right");
});
