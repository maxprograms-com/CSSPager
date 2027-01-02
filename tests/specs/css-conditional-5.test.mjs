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

class Queried {
    matches(runner, rules, containers = "", xml = "<r><p><q><a>x</a></q></p></r>") {
        const page = runner.render({
            xml, css: "p, q { display: block } p { width: 300px; height: 100px } " + containers + " " + rules
        }).page();
        return page.find("x").glyphs[0].color.rgb[0] === 1;
    }

    when(runner, condition, containers, xml) {
        return this.matches(runner, "@container " + condition + " { a { color: red } }", containers, xml);
    }
}

const suite = new SpecSuite("css-conditional-5");
const queried = new Queried();

suite.test(["@container", "@container / width", "@container / inline-size"], "queries the inline size of the nearest size container", (runner) => {
    const container = "p { container-type: inline-size }";
    for (const [condition, expected] of [["(width: 300px)", true], ["(min-width: 301px)", false], ["(max-width: 300px)", true],
        ["(width > 200px)", true], ["(200px < width <= 300px)", true], ["(width < 300px)", false], ["(inline-size >= 300px)", true],
        ["(max-inline-size: 299px)", false], ["not (width > 500px)", true], ["(width > 100px) and (width < 400px)", true],
        ["(width < 100px) or (width > 200px)", true], ["(width: 30em)", false], ["(width: 15em)", true]]) {
        assert.equal(queried.when(runner, condition, container), expected, condition);
    }
    assert.equal(queried.when(runner, "(width > 0px)", ""), false, "no query container");
});

suite.test(["@container / height", "@container / block-size", "@container / aspect-ratio", "@container / orientation"],
    "queries both axes of a size container", (runner) => {
        const container = "p { container-type: size }";
        for (const [condition, expected] of [["(height: 100px)", true], ["(min-height: 101px)", false], ["(block-size <= 100px)", true],
            ["(aspect-ratio: 3/1)", true], ["(min-aspect-ratio: 4/1)", false], ["(orientation: landscape)", true], ["(orientation: portrait)", false]]) {
            assert.equal(queried.when(runner, condition, container), expected, condition);
        }
        assert.equal(queried.when(runner, "(height > 0px)", "p { container-type: inline-size }"), false, "block size is not contained");
    });

suite.test("container-type", "makes an element a query container", (runner) => {
    for (const [value, expected] of [["normal", false], ["inline-size", true], ["size", true], ["scroll-state", false]]) {
        assert.equal(queried.when(runner, "(width > 0px)", "p { container-type: " + value + " }"), expected, value);
    }
});

suite.test("container-name", "selects the container a query refers to", (runner) => {
    const containers = "p { container-type: inline-size; container-name: outer wide } q { container-type: inline-size; width: 100px }";
    assert.equal(queried.when(runner, "(width > 200px)", containers), false, "nearest");
    assert.equal(queried.when(runner, "outer (width > 200px)", containers), true, "name");
    assert.equal(queried.when(runner, "wide (width > 200px)", containers), true, "second name");
    assert.equal(queried.when(runner, "other (width > 0px)", containers), false, "unknown name");
});

suite.test("container", "is the shorthand of name and type", (runner) => {
    assert.equal(queried.when(runner, "main (width: 300px)", "p { container: main / inline-size }"), true, "both");
    assert.equal(queried.when(runner, "main (width: 300px)", "p { container: main }"), false, "type defaults to normal");
});

suite.test("@container", "is true when any condition of a comma separated list is true", (runner) => {
    const container = "p { container-type: inline-size }";
    assert.equal(queried.when(runner, "(width < 1px), (width > 200px)", container), true, "second");
    assert.equal(queried.when(runner, "(width > 200px), (width < 1px)", container), true, "first");
    assert.equal(queried.when(runner, "(width < 1px), (width < 2px)", container), false, "none");
    const two = "p { container: outer / inline-size } q { container: inner / inline-size; width: 100px }";
    assert.equal(queried.when(runner, "inner (width > 200px), outer (width > 200px)", two), true, "each selects its own container");
});

suite.test("@container", "selects the nearest ancestor that supports every queried feature", (runner) => {
    const containers = "p { container-type: size } q { container-type: inline-size; width: 100px; height: 20px }";
    assert.equal(queried.when(runner, "(height: 100px)", containers), true, "the inline size container is skipped");
    assert.equal(queried.when(runner, "(width: 300px) and (height: 100px)", containers), true, "one container for both features");
    assert.equal(queried.when(runner, "(width: 100px)", containers), true, "the nearest has the inline axis");
    assert.equal(queried.when(runner, "(width > 0px)", "a { container-type: inline-size }"), false, "an element does not query itself");
});

suite.test("@container", "treats unknown features and functions as unknown", (runner) => {
    const container = "p { container-type: inline-size }";
    for (const condition of ["(colour: red)", "not (colour: red)", "not foo(bar)", "(width > 0px) and foo(bar)"]) {
        assert.equal(queried.when(runner, condition, container), false, condition);
    }
    assert.equal(queried.when(runner, "(width > 0px) or foo(bar)", container), true, "unknown or true");
});

suite.test("@container", "drops a condition outside its grammar", (runner) => {
    const container = "p { container-type: inline-size; container-name: main }";
    for (const condition of ["(width > 0px) and (width > 1px) or (width > 2px)", "none (width > 0px)", "and (width > 0px)", "main other",
        "(width > 0px) main"]) {
        assert.equal(queried.when(runner, condition, container), false, condition);
    }
});

suite.test("@container", "requires every one of its nested rules to be true", (runner) => {
    const nested = (inner) => queried.matches(runner, "@container (width > 200px) { @container " + inner + " { a { color: red } } }",
        "p { container-type: inline-size }");
    assert.equal(nested("(width < 400px)"), true, "both");
    assert.equal(nested("(width < 100px)"), false, "inner false");
});

suite.test("@container", "lets a pseudo element query its originating element", (runner) => {
    const page = runner.render({
        xml: "<r><p/></r>",
        css: "p { display: block; width: 300px; container-type: inline-size } @container (width: 300px) { p::before { content: \"yes\" } }"
    }).page();
    assert.deepEqual(page.strings(), ["yes"]);
});

suite.test("@container", "does not condition the at-rules that define names", (runner) => {
    const page = runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p, a { display: block } p { container-type: inline-size } @container (width < 1px) { @counter-style letter { system: cyclic;"
            + " symbols: \"Z\" } } a::before { counter-reset: c 1; content: counter(c, letter) }"
    }).page();
    assert.deepEqual(page.strings(), ["Z"]);
});

suite.test("@container", "evaluates style queries", (runner) => {
    assert.equal(queried.when(runner, "style(--a: 1)", "q { --a: 1 }"), true, "matching value");
    assert.equal(queried.when(runner, "style(--a: 2)", "q { --a: 1 }"), false, "other value");
    assert.equal(queried.when(runner, "style(--b)", "q { --a: 1 }"), false, "unset property");
    assert.equal(queried.when(runner, "style(--a)", "q { --a: 1 }"), true, "boolean");
    assert.equal(queried.when(runner, "style(--a: 1)", "p { --a: 1 }"), true, "inherited by the container");
    assert.equal(queried.when(runner, "style(width: 100px)", "q { width: 100px }"), true, "standard property");
    assert.equal(queried.when(runner, "style(width: 5em)", "q { width: 100px }"), true, "computed on the container");
    assert.equal(queried.when(runner, "style(margin: 0)", "q { margin: 0 }"), true, "shorthand");
    assert.equal(queried.when(runner, "style(--a: revert)", "q { --a: 1 }"), false, "cascade keywords are invalid");
    assert.equal(queried.when(runner, "style((--a: 1) and (not (--b)))", "q { --a: 1 }"), true, "boolean logic");
    assert.equal(queried.when(runner, "style(--n > 5)", "q { --n: 10 }"), true, "range");
    assert.equal(queried.when(runner, "style(10px < --n <= 20px)", "q { --n: 20px }"), true, "two bounds");
    assert.equal(queried.when(runner, "style(--n > 5px)", "q { --n: 10 }"), false, "other types");
});

suite.test(["@container / orientation", "@container / aspect-ratio", "@container / width"],
    "follows the media feature rules (§6, §6.1.5, §6.1.6)", (runner) => {
        const square = "p { container-type: size; height: 300px }";
        assert.equal(queried.when(runner, "(orientation: portrait)", square), true, "a square is portrait");
        assert.equal(queried.when(runner, "(orientation: landscape)", square), false, "not landscape");
        assert.equal(queried.when(runner, "(aspect-ratio: 1)", square), true, "a single number is a ratio");
        assert.equal(queried.when(runner, "(aspect-ratio: 1 / 1)", square), true, "two numbers");
        assert.equal(queried.when(runner, "(width)", square), true, "boolean context");
        assert.equal(queried.when(runner, "(height)", "p { container-type: size; height: 0 }"), false, "zero in a boolean context");
        for (const condition of ["(width: 10%)", "not (width: 10%)", "(width: red)", "not (width: red)"]) {
            assert.equal(queried.when(runner, condition, square), false, "unknown: " + condition);
        }
    });

suite.test(["@container", "@container / width", "container-type"], "cannot size a container without a layout containment box (§6.1)",
    (runner) => {
        for (const display of ["contents", "inline"]) {
            const container = "p { container-type: inline-size; display: " + display + " }";
            assert.equal(queried.when(runner, "(width > 0px)", container), false, display);
            assert.equal(queried.when(runner, "not (width > 0px)", container), false, display + " is unknown");
        }
    });

suite.test(["@container / inline-size", "@container / block-size", "@container / width"],
    "follows the writing mode of the container (§6.1.3, §6.1.4)", (runner) => {
        const vertical = "p { writing-mode: vertical-rl; container-type: size }";
        assert.equal(queried.when(runner, "(inline-size: 100px)", vertical), true, "inline axis is vertical");
        assert.equal(queried.when(runner, "(block-size: 300px)", vertical), true, "block axis is horizontal");
        const inline = "p { writing-mode: vertical-rl; container-type: inline-size }";
        assert.equal(queried.when(runner, "(inline-size: 100px)", inline), true, "contained axis");
        assert.equal(queried.when(runner, "(width > 0px)", inline), false, "the width is the block axis");
    });

suite.test("@container", "style features compare with the initial value and ranges by type (§6.2)", (runner) => {
    assert.equal(queried.when(runner, "style(display)", "q { display: block }"), true, "differs from the initial value");
    assert.equal(queried.when(runner, "style(float)", "q { float: none }"), false, "the initial value");
    assert.equal(queried.when(runner, "style(--n > 0)", "q { --n: 10px }"), true, "unitless zero against a length");
    assert.equal(queried.when(runner, "style(--n > --m)", "q { --n: 10px; --m: 5px }"), true, "two custom properties");
    assert.equal(queried.when(runner, "style(--n = 1em)", "q { --n: 20px }"), true, "computed on the container");
    assert.equal(queried.when(runner, "style(--n >= 50%)", "q { --n: 60% }"), true, "percentages");
    assert.equal(queried.when(runner, "style(--n > 1)", "q { --n: red }"), false, "not numeric");
    assert.equal(queried.when(runner, "style(--a: revert-layer)", "q { --a: 1 }"), false, "cascade dependent keyword");
});

suite.test(["container-type", "@container"], "resolves the container query length units (§7)", (runner) => {
    const height = (value, containers) => runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p, a { display: block } p { width: 300px; height: 100px; " + containers + " } a { background: red; height: " + value + " }"
    }).page().box("#ff0000").height;
    for (const [value, expected] of [["10cqw", 30], ["10cqi", 30], ["10cqh", 10], ["10cqb", 10], ["10cqmin", 10], ["10cqmax", 30]]) {
        Expect.near(height(value, "container-type: size"), expected, value);
    }
    // Without an eligible container the small viewport, here the page area, is used.
    Expect.near(height("10cqw", ""), 40, "no container, inline");
    Expect.near(height("10cqh", "container-type: inline-size"), 60, "no container for the block axis");
});

suite.test(["@container", "@container / width", "container-type", "container-name"], "measures the content box", (runner) => {
    assert.equal(queried.when(runner, "(width: 300px)", "p { container-type: inline-size; padding: 0 20px; border: 5px solid }"),
        true, "padding and border are outside");
    assert.equal(queried.when(runner, "(width: 260px)", "p { container-type: inline-size; box-sizing: border-box; padding: 0 20px }"),
        true, "border-box");
    assert.equal(queried.when(runner, "(width: 30em)", "p { container-type: inline-size; font-size: 10px }"), true,
        "em of the container");
    assert.equal(queried.when(runner, "(width > var(--w))", "p { container-type: inline-size; --w: 200px }"), true,
        "var() of the container");
    assert.equal(queried.when(runner, "main", "p { container-name: main; container-type: inline-size }"), true, "name alone");
    assert.equal(queried.when(runner, "other", "p { container-name: main; container-type: inline-size }"), false, "other name");
    assert.equal(queried.when(runner, "Main (width > 0px)", "p { container: main / inline-size }"), false, "case sensitive");
    for (const type of ["size scroll-state", "scroll-state inline-size"]) {
        assert.equal(queried.when(runner, "(width > 0px)", "p { container-type: " + type + " }"), true, type);
    }
});

suite.test("container-type", "rejects values outside its grammar and is not inherited", (runner) => {
    for (const value of ["size inline-size", "normal scroll-state", "block-size", "size size"]) {
        const container = "p { container-type: inline-size; container-type: " + value + " }";
        assert.equal(queried.when(runner, "(width: 300px)", container), true, "earlier declaration stays: " + value);
        assert.equal(queried.when(runner, "(height > 0px)", container), false, "no block axis from " + value);
    }
    assert.equal(queried.when(runner, "(width > 200px)", "p { container-type: inline-size } q { width: 100px }"), true, "the child is no container");
});

suite.test("container-name", "excludes reserved keywords and is not inherited", (runner) => {
    for (const value of ["not", "and", "or", "main none", "12", "\"main\""]) {
        const containers = "p { container-type: inline-size; container-name: main; container-name: " + value + " }";
        assert.equal(queried.when(runner, "main (width: 300px)", containers), true, "invalid " + value);
    }
    assert.equal(queried.when(runner, "main (width: 300px)",
        "p { container-type: inline-size; container-name: main } q { container-type: inline-size; width: 100px }"), true, "the child has no name");
});

suite.test("container", "resets the omitted type and rejects invalid values", (runner) => {
    const reset = "p { container-type: inline-size; container: main }";
    assert.equal(queried.when(runner, "(width > 0px)", reset), false, "type reset to normal");
    for (const value of ["main /", "/ size", "main / size inline-size", "main inline-size /"]) {
        const containers = "p { container: main / inline-size; container: " + value + " }";
        assert.equal(queried.when(runner, "main (width: 300px)", containers), true, "invalid " + value);
    }
});

suite.test("container-type", "establishes an independent formatting context for size queries", (runner) => {
    const top = (type) => runner.render({
        xml: "<r><p><q>a</q></p></r>",
        css: "p, q { display: block } p { background: red; container-type: " + type + "; height: 100px } q { margin-top: 30px }"
    }).page().box("#ff0000").y;
    assert.equal(top("inline-size"), 0, "the child margin stays inside");
    assert.equal(top("size"), 0, "size");
    assert.equal(top("normal"), 30, "the margin collapses through");
});

suite.test("@container", "combines and nests conditions on one or several containers (§5.4)", (runner) => {
    const container = "p { container: card / inline-size; --large: true }";
    assert.equal(queried.when(runner, "card (width > 200px) and style(--large: true)", container), true, "size and style");
    assert.equal(queried.when(runner, "card (width > 200px) and style(--large: false)", container), false, "one is false");
    assert.equal(queried.when(runner, "card (width < 1px), style(--large: true)", container), true, "the style container");
    assert.equal(queried.when(runner, "((width > 0px) and (width > 1px)) or (width < 1px)", container), true, "grouped");
    assert.equal(queried.when(runner, "not (width > 500px) and (width > 0px)", container), false, "not takes one query");
    const two = "p { container: card / inline-size } q { container: wide / inline-size; width: 100px }";
    const nested = "@container card (width > 200px) { @container wide (width < 200px) { a { color: red } } }";
    assert.equal(queried.matches(runner, nested, two), true, "each wrapping rule selects its own container");
});

suite.test("@container", "does not condition @font-face (§5.4)", (runner) => {
    const page = runner.render({
        xml: "<r><p><a>x</a></p></r>",
        css: "p, a { display: block } p { container-type: inline-size } a { font-family: Inside }"
            + " @container (width < 1px) { @font-face { font-family: Inside; src: url(\""
            + runner.fontUrl("NotoSans-Regular.ttf") + "\") } }"
    }).page();
    assert.match(page.find("x").font, /NotoSans(?!Mono)/);
});

suite.test("@container", "lets a marker query its originating element (§5)", (runner) => {
    const page = runner.render({
        xml: "<r><p>x</p></r>",
        css: "p { display: list-item; margin-left: 100px; width: 300px; container-type: inline-size }"
            + " @container (width: 300px) { p::marker { content: \"yes\" } }"
    }).page();
    assert.ok(page.strings().join("").includes("yes"));
});

suite.test("@container", "lets first letter and first line query their originating element (§5)", (runner) => {
    for (const pseudo of ["first-letter", "first-line"]) {
        const page = runner.render({
            xml: "<r><p>x</p></r>",
            css: "p { display: block; width: 300px; container-type: inline-size } @container (width: 300px) { p::" + pseudo
                + " { color: red } }"
        }).page();
        assert.equal(page.find("x").glyphs[0].color.rgb.join(), "1,0,0", pseudo);
    }
});

suite.test("@container", "evaluates feature values with the container, unknown when invalid (§6)", (runner) => {
    const invalid = "p { container-type: inline-size; --w: red }";
    assert.equal(queried.when(runner, "(width > var(--w))", invalid), false, "invalid substitution");
    assert.equal(queried.when(runner, "not (width > var(--w))", invalid), false, "unknown stays unknown");
    assert.equal(queried.when(runner, "(width: calc(sibling-index() * 150px))", "p { container-type: inline-size }",
        "<r><s/><p><q><a>x</a></q></p></r>"), true, "tree counting on the container");
});

suite.test("@container", "evaluates style values and ranges (§6.2)", (runner) => {
    const cases = [
        ["style(--a >= 1deg)", "q { --a: 90deg }", true],
        ["style(--t < 1s)", "q { --t: 500ms }", true],
        ["style(--r > 1dppx)", "q { --r: 192dpi }", true],
        ["style(--f < 2kHz)", "q { --f: 100Hz }", true],
        ["style(--z = 0)", "q { --z: 0px }", true],
        ["style(var(--x) > 5px)", "q { --x: 10px }", true],
        ["style(10px > 5px)", "", true],
        ["style(20px > --n >= 5px)", "q { --n: 5px }", true],
        ["style(5px < --n > 1px)", "q { --n: 10px }", false],
        ["style(--a: >)", "q { --a: > }", false],
        ["style(--a: var(--b))", "q { --a: 1; --b: 1 }", true],
        ["style(--a: initial)", "", true],
        ["style(--a: initial)", "q { --a: 1 }", false],
        ["style(color: inherit)", "p { color: navy }", true],
        ["style(color: inherit)", "p { color: navy } q { color: green }", false],
        ["style(margin: 0)", "q { margin: 0; margin-left: 1px }", false],
        ["style((--a) or (--b))", "q { --b: 1 }", true],
        ["style((--a) and (--b) or (--c))", "q { --a: 1; --b: 1; --c: 1 }", false]
    ];
    for (const [condition, containers, expected] of cases) {
        assert.equal(queried.when(runner, condition, containers), expected, condition + " " + containers);
    }
});

suite.test("container-type", "takes each unit from the nearest container of its axis (§7)", (runner) => {
    const size = (declarations) => runner.render({
        xml: "<r><p><q><a/></q></p></r>",
        css: "p, q, a { display: block } p { container-type: size; width: 300px; height: 100px }"
            + " q { container-type: inline-size; width: 200px } a { background: red; " + declarations + " }"
    }).page().box("#ff0000");
    const axes = size("width: 10cqi; height: 10cqb");
    Expect.near(axes.width, 20, "inline from the inner container");
    Expect.near(axes.height, 10, "block from the outer container");
    const extremes = size("width: 10cqmax; height: 10cqmin");
    Expect.near(extremes.width, 20, "larger of the two");
    Expect.near(extremes.height, 10, "smaller of the two");
});

suite.test("container-type", "measures container units in the axes of the container (§7)", (runner) => {
    const box = runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p, a { display: block } p { writing-mode: vertical-rl; container-type: size; width: 300px; height: 100px }"
            + " a { background: red; width: 10cqb; height: 10cqi }"
    }).page().box("#ff0000");
    Expect.near(box.width, 30, "block size is the width");
    Expect.near(box.height, 10, "inline size is the height");
});

suite.test("container-type", "passes the computed value of a container unit to children (§7)", (runner) => {
    const box = runner.render({
        xml: "<r><p><a><b/></a></p></r>",
        css: "p, a, b { display: block } p { container-type: inline-size; width: 300px }"
            + " a { container-type: inline-size; width: 100px; font-size: 10cqw } b { background: red; height: 1em }"
    }).page().box("#ff0000");
    Expect.near(box.height, 30);
});

suite.test("container-type", "ignores the content in the inline size of an inline size container (§5.1)", (runner) => {
    const box = runner.render({
        xml: "<r><p>wide content</p></r>",
        css: "p { display: block; float: left; container-type: inline-size; padding: 0 5px; height: 20px; background: red }"
    }).page().box("#ff0000");
    Expect.near(box.width, 10);
});

suite.test("@container", "adapts each media object to its own container (§5 example)", (runner) => {
    const page = runner.render({
        xml: "<r><main><m><i>a</i><c>b</c></m></main><side><m><i>d</i><c>e</c></m></side></r>",
        css: "r { font-size: 5px } main, side { display: block; container: my-layout / inline-size } main { width: 300px } side { width: 100px } "
            + "m { display: grid; grid-template: 'img' auto 'content' auto / 100% } i { grid-area: img } c { grid-area: content } "
            + "@container my-layout (inline-size > 45em) { m { grid-template: 'img content' auto / auto 1fr } }"
    }).page();
    Expect.near(page.find("b").x, 3, "beside in the wide container");
    Expect.near(page.find("b").y, page.find("a").y, "same row");
    Expect.near(page.find("e").x, 0, "below in the narrow container");
    Expect.near(Math.abs(page.find("e").y - page.find("d").y), 20, "next row");
});

suite.test("@container", "filters rules for the content of the container (§5.1 examples)", (runner) => {
    const size = (width) => runner.render({
        xml: "<r><p><h>x</h></p></r>",
        css: "r { font-size: 5px } p, h { display: block } p { container-type: inline-size; width: " + width + "px } h { font-size: 1.2em } "
            + "@container (width > 40em) { h { font-size: 1.5em } }"
    }).page().find("x").size;
    Expect.near(size(200), 6, "40em");
    Expect.near(size(201), 7.5, "above 40em");
    const x = (cards) => runner.render({
        xml: "<r><p><h>x</h></p></r>",
        css: "p, h { display: block } p { --cards: " + cards + " } @container style(--cards: small) { h { border: thin solid silver; "
            + "border-radius: 0.5em; padding: 1em } }"
    }).page().find("x").x;
    Expect.near(x("small"), 21, "card");
    Expect.near(x("large"), 0, "no card");
});

suite.test("container-name", "queries two containers and one by its name alone (§5.2 example)", (runner) => {
    const page = runner.render({
        xml: "<r><main><p><card>x</card></p></main></r>",
        css: "r { font-size: 10px } main, p, card { display: block } main { container-type: size; container-name: my-page-layout; height: 200px } "
            + "p { container-type: inline-size; container-name: my-component-library; width: 350px } card { background: #ff0000 } "
            + "@container my-page-layout (block-size > 12em) { card { margin-block: 2em } } "
            + "@container my-component-library (inline-size > 30em) { card { margin-inline: 2em } } "
            + "@container my-page-layout { card { padding: 1em } }"
    }).page();
    Expect.box(page.box("#ff0000"), { x: 20, y: 20, width: 310, height: 40 }, "card");
});

suite.test("@container", "with a name alone accepts any container of that name (§5.4)", (runner) => {
    assert.equal(queried.when(runner, "main", "p { container-name: main }"), true, "container-type normal");
    assert.equal(queried.when(runner, "main", "a { container-name: main }"), false, "not the element itself");
    assert.equal(queried.when(runner, "main, other", "p { container-name: other }"), true, "list");
});

suite.test("@container", "selects no container for an unknown or unsupported feature (§5.4)", (runner) => {
    const container = "p { container-type: inline-size }";
    for (const condition of ["(width > 0px) or (colour: red)", "(colour: red) or (width > 0px)", "not ((colour: red) and (width < 1px))"]) {
        assert.equal(queried.when(runner, condition, container), false, condition);
    }
    assert.equal(queried.when(runner, "(colour: red), (width > 0px)", container), true, "the other condition of a list counts");
});

suite.test("@container", "is unknown without an eligible container (§5.4)", (runner) => {
    assert.equal(queried.when(runner, "not (width < 1px)", ""), false, "no size container");
    assert.equal(queried.when(runner, "not (height < 1px)", "p { container-type: inline-size }"), false, "no block axis");
    assert.equal(queried.when(runner, "other not (width < 1px)", "p { container: main / inline-size }"), false, "no such name");
    assert.equal(queried.when(runner, "(height < 1px), (width > 0px)", "p { container-type: inline-size }"), true, "list");
});

suite.test("@container", "skips containers of the same name that cannot answer (§5.4)", (runner) => {
    const containers = "p { container: main / size } q { container: main / inline-size; width: 100px }";
    assert.equal(queried.when(runner, "main (width: 100px)", containers), true, "nearest");
    assert.equal(queried.when(runner, "main (height: 100px)", containers), true, "the outer one has the block axis");
    assert.equal(queried.when(runner, "main (orientation: landscape)", containers), true, "orientation needs both axes");
    assert.equal(queried.when(runner, "main (aspect-ratio: 3/1)", containers), true, "aspect-ratio needs both axes");
    assert.equal(queried.when(runner, "(width: 300px) and style(--a: 1)", "p { container-type: inline-size; --a: 1 } q { --a: 2 }"), true,
        "a style feature is asked of the selected container");
});

suite.test("@container", "is dropped with all its conditions when one is outside the grammar (§5.4)", (runner) => {
    const container = "p { container: main / inline-size }";
    for (const condition of ["", "(width > 0px), ", "(width > 0px), and (width > 0px)", "(width > 0px) (width > 0px)",
        "main main (width > 0px)", "or (width > 0px)", "not", "(width > 0px), \"main\"", "12 (width > 0px)"]) {
        assert.equal(queried.when(runner, condition, container), false, condition);
        assert.equal(queried.matches(runner, "@container " + condition + " { } a { color: red }", container), true, "next rule, " + condition);
    }
});

suite.test("@container", "ignores case in keywords, features and functions (§5.4)", (runner) => {
    const container = "p { CONTAINER: main / INLINE-SIZE; --a: 1 }";
    for (const condition of ["(WIDTH: 300PX)", "main NOT (width < 1px)", "(width > 1px) AND (Inline-Size > 1px)", "(width < 1px) Or (width > 1px)",
        "STYLE(--a: 1)"]) {
        assert.equal(queried.when(runner, condition, container), true, condition);
    }
    assert.equal(queried.matches(runner, "@CONTAINER (width: 300px) { a { color: red } }", container), true, "@CONTAINER");
});

suite.test("@container", "needs white space only where tokens require it (§5.4)", (runner) => {
    const container = "p { container: main / inline-size }";
    assert.equal(queried.matches(runner, "@container(width:300px){a{color:red}}", container), true, "no space");
    assert.equal(queried.when(runner, "(width > 1px)and (width < 999px)", container), true, "before and");
    assert.equal(queried.when(runner, "main/**/(width: 300px)", container), true, "a comment separates");
    assert.equal(queried.when(runner, "main(width: 300px)", container), false, "a function named main");
    assert.equal(queried.when(runner, "not(width < 1px)", container), false, "a function named not");
    assert.equal(queried.when(runner, "(width > 1px) and(width < 999px)", container), false, "a function named and");
});

suite.test("@container", "acts at its place in the cascade and nests with other rules (§5.4)", (runner) => {
    const container = "p { container-type: inline-size }";
    const block = "@container (width: 300px) { a { color: red } }";
    assert.equal(queried.matches(runner, "a { color: blue } " + block, container), true, "after");
    assert.equal(queried.matches(runner, block + " a { color: blue }", container), false, "before");
    assert.equal(queried.matches(runner, "p a { color: blue } " + block, container), false, "no specificity of its own");
    for (const outer of ["@media print", "@supports (color: red)", "@layer one", "@scope (p)"]) {
        assert.equal(queried.matches(runner, outer + " { " + block + " }", container), true, "inside " + outer);
    }
    assert.equal(queried.matches(runner, "@media screen { " + block + " }", container), false, "inside a false group");
    assert.equal(queried.matches(runner, "@container (width: 300px) { a:nonsense { color: blue } a { color: red } @nonsense { } }", container), true,
        "invalid rules inside are dropped alone");
});

suite.test("@container", "may be nested in a style rule and hold declarations (§5.4)", (runner) => {
    const container = "p { container-type: inline-size }";
    assert.equal(queried.matches(runner, "a { color: blue; @container (width: 300px) { color: red } }", container), true, "true");
    assert.equal(queried.matches(runner, "a { color: blue; @container (width: 301px) { color: red } }", container), false, "false");
});

suite.test("@container", "does not condition the names of layers and properties (§5.4)", (runner) => {
    const container = "p { container-type: inline-size }";
    assert.equal(queried.matches(runner, "@container (width < 1px) { @layer two, one; } @layer one { a { color: red } } "
        + "@layer two { a { color: blue } }", container), true, "layer order");
    assert.equal(queried.matches(runner, "@container (width < 1px) { @layer one { a { color: red } } }", container), false,
        "style rules in a layer are conditioned");
    assert.equal(queried.matches(runner, "@container (width < 1px) { @property --c { syntax: \"<color>\"; inherits: false; initial-value: red } } "
        + "a { color: var(--c, blue) }", container), true, "@property");
});

suite.test("@container", "lets ::after query its originating element and its ancestors (§5 example)", (runner) => {
    const strings = (container) => runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p, a { display: block } p { width: 100px } " + container + " { container-type: inline-size } "
            + "@container (inline-size < 150px) { a::before { content: \"BEFORE\" } a::after { content: \"AFTER\" } }"
    }).page().strings().join("");
    assert.equal(strings("p"), "BEFOREAFTER", "parent of the originating element");
    assert.equal(strings("a"), "BEFOREAFTER", "originating element");
});

suite.test("@container", "follows the layout of the container (§5.5 example)", (runner) => {
    const color = (sibling) => runner.render({
        xml: "<r><main><p><a>x</a></p><s/></main></r>",
        css: "main { display: flex; width: 300px } p { display: block; container-type: inline-size; flex: 1 } a { display: block; "
            + "background: tomato } s { display: block; width: " + sibling + "px } @container (width <= 150px) { a { background: skyblue } }"
    }).page();
    const wide = color(100).box("#ff6347");
    Expect.near(wide.width, 200, "beside a sibling of 100px");
    const narrow = color(200).box("#87ceeb");
    Expect.near(narrow.width, 100, "beside a sibling of 200px");
});

suite.test("container-type", "applies style containment to size containers only (§5.1)", (runner) => {
    const count = (type) => runner.render({
        xml: "<r><p><q/></p><s/></r>",
        css: "p, q, s { display: block } r { counter-reset: n } p { container-type: " + type + " } q { counter-increment: n } "
            + "s::before { content: counter(n) }"
    }).page().strings().join("");
    for (const [type, expected] of [["normal", "1"], ["scroll-state", "1"], ["inline-size", "0"], ["size", "0"]]) {
        assert.equal(count(type), expected, type);
    }
});

suite.test("container-type", "encloses floats, as an independent formatting context does (§5.1)", (runner) => {
    const height = (type) => runner.render({
        xml: "<r><p><q/>x</p></r>",
        css: "p { display: block; background: #ff0000; container-type: " + type + " } q { float: left; width: 10px; height: 50px }"
    }).page().box("#ff0000").height;
    Expect.near(height("inline-size"), 50, "inline-size, with a height from the content");
    Expect.near(height("normal"), 20, "normal");
    Expect.near(height("scroll-state"), 20, "scroll-state");
});

suite.test("container-type", "applies no layout containment (§5.1)", (runner) => {
    for (const type of ["inline-size", "size"]) {
        const x = runner.render({
            xml: "<r><p><q>x</q></p></r>",
            css: "r { position: relative } p { display: block; margin-left: 50px; container-type: " + type + " } q { position: absolute; left: 0 }"
        }).page().find("x").x;
        Expect.near(x, 0, "no containing block for positioned content, " + type);
    }
    const page = runner.render({
        xml: "<r>a<p>b</p></r>",
        css: "p { display: inline-block; width: 60px; container-type: inline-size }"
    }).page();
    Expect.near(page.find("b").y, page.find("a").y, "the baseline still comes from the content");
});

suite.test("container-type", "size ignores the content in both axes (§5.1)", (runner) => {
    const box = runner.render({
        xml: "<r><p>wide content</p></r>",
        css: "p { display: block; float: left; container-type: size; padding: 5px; background: red }"
    }).page().box("#ff0000");
    Expect.box(box, { x: 0, y: 0, width: 10, height: 10 }, "only the padding");
});

suite.test("container-name", "accepts any order and escapes, and excludes default and CSS-wide keywords (§5.2)", (runner) => {
    const container = (value) => "p { container-type: inline-size; container-name: main; container-name: " + value + " }";
    assert.equal(queried.when(runner, "wide (width: 300px)", container("outer wide")), true, "two names");
    assert.equal(queried.when(runner, "\\31 st (width: 300px)", container("\\31 st")), true, "escape");
    assert.equal(queried.when(runner, "main (width: 300px)", container("none")), false, "none leaves no name");
    for (const value of ["default", "inherit wide", "wide initial", "wide, main", "wide not", "wide or", "NONE wide"]) {
        assert.equal(queried.when(runner, "main (width: 300px)", container(value)), true, "invalid " + value);
    }
});

suite.test("container", "sets both longhands from every valid form (§5.3)", (runner) => {
    const before = "p { container-name: old; container-type: size } ";
    const cases = [["none / inline-size", "(width: 300px)", true], ["none / inline-size", "old (width: 300px)", false],
        ["a b / size", "b (height: 100px)", true], ["main / normal", "main (width: 300px)", false], ["main / normal", "main", true],
        ["inline-size", "inline-size", true], ["inline-size", "(width: 300px)", false], ["none", "old", false],
        ["main / scroll-state size", "main (height: 100px)", true], ["main/inline-size", "main (width: 300px)", true]];
    for (const [value, condition, expected] of cases) {
        assert.equal(queried.when(runner, condition, before + "p { container: " + value + " }"), expected, value + ", " + condition);
    }
});

suite.test("@container", "resolves relative units on the container (§6.1 example)", (runner) => {
    const above = (size, width) => queried.when(runner, "(width > 40em)", "@page { size: 1000px 600px } p { container-type: inline-size; "
        + "font-size: " + size + "px; width: " + width + "px } a { font-size: 5px }");
    assert.equal(above(16, 640), false, "640px at 16px");
    assert.equal(above(16, 641), true, "641px at 16px");
    assert.equal(above(24, 960), false, "960px at 24px");
    assert.equal(above(24, 961), true, "961px at 24px");
    assert.equal(queried.when(runner, "(width: 15rem)", "r { font-size: 20px } p { container-type: inline-size; font-size: 10px }"), true, "rem");
});

suite.test("@container", "substitutes var() with the value of each container (§6.1 example)", (runner) => {
    const above = (query, width) => queried.when(runner, "(width > var(--query))", "@page { size: 1000px 600px } p { container-type: inline-size; "
        + "--query: " + query + "px; width: " + width + "px } a { --query: 1px }");
    for (const query of [300, 500]) {
        assert.equal(above(query, query), false, "at " + query);
        assert.equal(above(query, query + 1), true, "above " + query);
    }
    assert.equal(queried.when(runner, "(width: var(--none, 300px))", "p { container-type: inline-size }"), true, "fallback");
});

suite.test("@container", "resolves container units and math on the container (§6.1)", (runner) => {
    const containers = "p { container-type: inline-size } q { container-type: inline-size; width: 100px }";
    assert.equal(queried.when(runner, "(width < 50cqw)", containers), true, "half of the outer container");
    assert.equal(queried.when(runner, "(width < 30cqw)", containers), false, "less than its own width");
    assert.equal(queried.when(runner, "(width: calc(5em))", containers), true, "calc()");
    assert.equal(queried.when(runner, "(width: calc(sibling-count() * 150px))", "p { container-type: inline-size }",
        "<r><s/><p><q><a>x</a></q></p></r>"), true, "sibling-count()");
});

suite.test("@container", "follows the media feature syntax (§6.1)", (runner) => {
    const container = "p { container-type: size }";
    for (const [condition, expected] of [["(300px = width)", true], ["(300px >= width)", true], ["(300px > width)", false],
        ["(400px > width > 200px)", true], ["(400px > width >= 301px)", false], ["(aspect-ratio > 2/1)", true],
        ["(1/1 < aspect-ratio <= 3/1)", true], ["(max-aspect-ratio: 2/1)", false], ["(aspect-ratio: 3)", true], ["(max-height: 100px)", true],
        ["(max-block-size: 99px)", false], ["(min-inline-size: 300px)", true], ["(100px <= height)", true]]) {
        assert.equal(queried.when(runner, condition, container), expected, condition);
    }
    for (const condition of ["(min-width)", "(min-width >= 1px)", "(1px < width > 1px)", "(min-orientation: landscape)", "(orientation > portrait)",
        "(width: 1px 2px)", "(width: )", "(aspect-ratio: 3px)", "(orientation: square)"]) {
        assert.equal(queried.when(runner, condition, container), false, condition);
        assert.equal(queried.when(runner, "not " + condition, container), false, "not " + condition);
    }
});

suite.test("@container", "evaluates every size feature in a boolean context (§6)", (runner) => {
    const container = "p { container-type: size }";
    for (const feature of ["width", "height", "inline-size", "block-size", "aspect-ratio", "orientation"]) {
        assert.equal(queried.when(runner, "(" + feature + ")", container), true, feature);
    }
    for (const feature of ["width", "inline-size"]) {
        assert.equal(queried.when(runner, "(" + feature + ")", "p { container-type: size; width: 0 }"), false, feature + " of zero");
        assert.equal(queried.when(runner, "not (" + feature + ")", "p { container-type: size; width: 0 }"), true, "not " + feature + " of zero");
    }
});

suite.test("@container", "measures the content box in both axes (§6.1.1 to §6.1.6)", (runner) => {
    const container = "p { container-type: size; box-sizing: border-box; padding: 30px 20px; border: 10px solid; width: 160px; height: 200px }";
    for (const [condition, expected] of [["(width: 100px)", true], ["(height: 120px)", true], ["(block-size: 120px)", true],
        ["(inline-size: 100px)", true], ["(aspect-ratio: 5/6)", true], ["(orientation: portrait)", true]]) {
        assert.equal(queried.when(runner, condition, container), expected, condition);
    }
});

suite.test("@container", "makes every ancestor a style container and not the element itself (§5, §6.2)", (runner) => {
    assert.equal(queried.when(runner, "style(--a: 1)", "a { --a: 1 }"), false, "the element");
    assert.equal(queried.when(runner, "style(--a: 1)", "p { --a: 1 } q { --a: 2 }"), false, "only the nearest is asked");
    assert.equal(queried.when(runner, "main style(--a: 1)", "p { container-name: main; --a: 1 } q { --a: 2 }"), true, "by name");
    const root = "<r>x</r>";
    for (const condition of ["style(--a: 1)", "not style(--a: 1)"]) {
        assert.equal(queried.matches(runner, "@container " + condition + " { r { color: red } }", "r { --a: 1 }", root), false,
            "the root has no container, " + condition);
    }
});

suite.test("@container", "combines style features inside and outside style() (§5.4, §6.2)", (runner) => {
    const container = "q { --a: 1; --b: 2 }";
    for (const [condition, expected] of [["style(not (--a: 2))", true], ["not style(--a: 2)", true], ["style(--a: 1) and style(--b: 2)", true],
        ["style((--a: 1) and (--b: 3))", false], ["style((--a: 3) or (--b: 2))", true], ["style(((--a: 1)))", true],
        ["style((--a: 1) or foo(bar))", true], ["style(not foo(bar))", false], ["style( --a : 1 )", true], ["style(--a:1)", true],
        ["style(--a: 1, --b: 2)", false], ["style()", false]]) {
        assert.equal(queried.when(runner, condition, container), expected, condition);
    }
});

suite.test("@container", "compares computed values, whatever their notation (§6.2)", (runner) => {
    assert.equal(queried.when(runner, "style(color: #0000ff)", "q { color: blue }"), true, "color");
    assert.equal(queried.when(runner, "style(font-size: 2em)", "q { font-size: 40px }"), true, "em of the parent of the container");
    assert.equal(queried.when(runner, "style(font-weight: bold)", "q { font-weight: 700 }"), true, "keyword");
    assert.equal(queried.when(runner, "style(border: 2px solid red)", "q { border: 2px solid #ff0000 }"), true, "shorthand");
    assert.equal(queried.when(runner, "style(border: 2px solid red)", "q { border: 2px solid red; border-top-color: blue }"), false, "one longhand differs");
    assert.equal(queried.when(runner, "style(width: nonsense)", "q { width: 100px }"), false, "invalid value");
    assert.equal(queried.when(runner, "style(--c: #f00)", "q { --c: red }"), false, "tokens of an unregistered property");
});

suite.test("@container", "compares registered custom properties by their type (§6.2)", (runner) => {
    const register = (syntax, initial) => "@property --c { syntax: \"" + syntax + "\"; inherits: false; initial-value: " + initial + " } ";
    assert.equal(queried.when(runner, "style(--c: #f00)", register("<color>", "blue") + "q { --c: red }"), true, "color");
    assert.equal(queried.when(runner, "style(--c: 2em)", register("<length>", "0px") + "q { --c: 40px }"), true, "length");
    assert.equal(queried.when(runner, "style(--c)", register("<length>", "4px") + "q { --c: 4px }"), false, "equal to the initial value");
    assert.equal(queried.when(runner, "style(--c)", register("<length>", "4px") + "q { --c: 5px }"), true, "differs from the initial value");
    assert.equal(queried.when(runner, "style(--c: 4px)", register("<length>", "4px")), true, "initial value");
    assert.equal(queried.when(runner, "style(--c > 1em)", register("<length>", "4px") + "q { --c: 30px }"), true, "range");
});

suite.test("@container", "is false for cascade dependent keywords and computes the others (§6.2)", (runner) => {
    for (const keyword of ["revert", "revert-layer"]) {
        assert.equal(queried.when(runner, "style(color: " + keyword + ")", ""), false, keyword);
        assert.equal(queried.when(runner, "not style(color: " + keyword + ")", ""), true, "not " + keyword);
    }
    assert.equal(queried.when(runner, "style(float: unset)", ""), true, "unset, not inherited");
    assert.equal(queried.when(runner, "style(float: initial)", "q { float: left }"), false, "initial");
    assert.equal(queried.when(runner, "style(color: unset)", "p { color: navy }"), true, "unset, inherited");
});

suite.test("@container", "compares ranges only between values of one type (§6.2)", (runner) => {
    const cases = [["style(--n = 1in)", "q { --n: 96px }", true], ["style(--n > calc(1px + 2px))", "q { --n: 4px }", true],
        ["style(--n > 50%)", "q { --n: 60px }", false], ["style(--n > 0)", "q { --n: 90deg }", false],
        ["style(0 < --n < 20px)", "q { --n: 10px }", true], ["style(--unset > 1)", "", false], ["not style(--unset > 1)", "", true],
        ["style(--n > 5)", "q { --n: 5 }", false], ["style(--n >= 5)", "q { --n: 5 }", true], ["style(--n <= --m)", "q { --n: 5; --m: 4 }", false],
        ["style(1turn >= --n >= 180deg)", "q { --n: 200deg }", true], ["style(--n > 1px 2px)", "q { --n: 9px }", false]];
    for (const [condition, containers, expected] of cases) {
        assert.equal(queried.when(runner, condition, containers), expected, condition + " " + containers);
    }
});

suite.test("@container", "matches no scroll state on a container that is not scrolled, stuck or snapped (§6.3)", (runner) => {
    const container = "p { container-type: inline-size scroll-state }";
    const edges = ["top", "right", "bottom", "left", "block-start", "inline-start", "block-end", "inline-end"];
    const axes = ["x", "y", "block", "inline"];
    for (const [feature, values] of [["stuck", edges], ["snapped", [...axes, "both"]], ["scrollable", [...edges, ...axes]],
        ["scrolled", [...edges, ...axes]]]) {
        const list = values.map((value) => "scroll-state(" + feature + ": " + value + ")").join(", ");
        assert.equal(queried.when(runner, list, container), false, feature);
        assert.equal(queried.when(runner, list + ", (width: 300px)", container), true, feature + " does not invalidate a list");
    }
    assert.equal(queried.when(runner, "scroll-state((stuck: left) and (stuck: right))", container), false, "opposite edges");
});

suite.test("@container", "stuck: none needs a sticky container that is not shifted (§6.3.2)", (runner) => {
    const container = "p { container-type: scroll-state }";
    const sticky = "p { container-type: scroll-state; position: sticky; top: 0 }";
    assert.equal(queried.when(runner, "scroll-state(stuck: none)", container), false, "none of the values match if it is not sticky");
    assert.equal(queried.when(runner, "not scroll-state(stuck: none)", container), true, "not, on a container that is not sticky");
    assert.equal(queried.when(runner, "scroll-state(stuck: none)", sticky), true, "sticky and not shifted");
    assert.equal(queried.when(runner, "scroll-state(stuck)", sticky), false, "boolean context");
});

suite.test("@container", "scrollable, scrolled and snapped match none as each of them defines it (§6.3.3 to §6.3.5)", (runner) => {
    const container = "p { container-type: scroll-state }";
    const scroller = "p { container-type: scroll-state; overflow: auto }";
    for (const feature of ["scrollable", "scrolled"]) {
        assert.equal(queried.when(runner, "scroll-state(" + feature + ": none)", container), false, feature + " without a scroll container");
        assert.equal(queried.when(runner, "scroll-state(" + feature + ": none)", scroller), true, feature + " of a scroll container");
    }
    // Snapped has no such condition: none means only that the container is not a snap target.
    for (const css of [container, scroller]) {
        assert.equal(queried.when(runner, "scroll-state(snapped: none)", css), true, "snapped, " + css);
    }
});

suite.test("container-type", "keeps a fallback for container units outside the query (§7 example)", (runner) => {
    const page = runner.render({
        xml: "<r><p><h>a</h></p><h>b</h></r>",
        css: "p, h { display: block } p { width: 300px; container-type: inline-size } h { font-size: 1.2em } "
            + "@container (inline-size >= 0px) { h { font-size: calc(1.2em + 1cqi) } }"
    }).page();
    Expect.near(page.find("a").size, 27, "in a container");
    Expect.near(page.find("b").size, 24, "without a container");
});

suite.test("container-type", "resolves the units of a container on its ancestors, and on the content box (§7)", (runner) => {
    const boxes = runner.render({
        xml: "<r><p><q><a/></q></p></r>",
        css: "p, q, a { display: block } p, q { container-type: inline-size } p { box-sizing: border-box; width: 340px; padding: 0 20px } "
            + "q { width: 50cqw; background: #0000ff; height: 40px } a { width: 50cqw; background: #ff0000; height: 20px }"
    }).page();
    Expect.near(boxes.box("#0000ff").width, 150, "half of the content box of the outer container");
    Expect.near(boxes.box("#ff0000").width, 75, "half of the inner container");
});

suite.test("container-type", "contains the size of the container", (runner) => {
    const distance = (type) => {
        const page = runner.render({
            xml: "<r><p>a</p><s>b</s></r>",
            css: "p, s { display: block } p { container-type: " + type + " }"
        }).page();
        return page.find("b").y - page.find("a").y;
    };
    Expect.near(distance("size"), 0, "no height from the content");
    Expect.near(distance("normal"), 20, "one line of content");
});
