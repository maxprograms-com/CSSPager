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
const LIME = "#00ff00";
const GREEN = "#008000";
const BLUE = "#0000ff";
const CYAN = "#00ffff";
const MAGENTA = "#ff00ff";
const YELLOW = "#ffff00";
const WHITE = "#ffffff";
const BLACK = "#000000";
const SVG = "xmlns=\"http://www.w3.org/2000/svg\"";
const XHTML = "xmlns=\"http://www.w3.org/1999/xhtml\"";
const DECORATED = "r { padding: 20px } a { display: block; width: 100px; height: 40px; border: 5px solid #00ffff; outline: 5px solid #ff00ff;"
    + " box-shadow: 30px 30px 0 #ffff00;"
    + " background: url(dot.png) no-repeat, linear-gradient(to right, #00ff00 50%, #008000 50%); ";

class Computed {
    is(runner, css, query) {
        const page = runner.render({
            xml: "<r><p><a/></p></r>",
            css: "p, a { display: block } a { height: 40px; background: #ff0000 } " + css
                + " @container style(" + query + ") { a { background: #00ff00 } }"
        }).page();
        return page.has(LIME);
    }

    check(runner, cases) {
        for (const [css, query, expected] of cases) {
            assert.equal(this.is(runner, css, query), expected, "style(" + query + ") with " + css);
        }
    }

    supports(runner, property, values, expected) {
        for (const value of values) {
            const page = runner.render({
                xml: "<r><a/></r>",
                css: "a { display: block; height: 40px; background: #ff0000 } @supports (" + property + ": " + value + ") { a { background: #00ff00 } }"
            }).page();
            Expect.color(page.colorAt(50, 20), expected ? LIME : RED, property + ": " + value);
        }
    }

    decorated(runner, declaration) {
        const page = runner.render({
            xml: "<r><a/></r>", css: DECORATED + declaration + " }", files: { "dot.png": new PngWriter().image(10, 10, () => [0, 0, 255]) }
        }).page();
        for (const [x, y, color, name] of [[30, 30, BLUE, "background image"], [50, 55, LIME, "first half of the gradient"],
            [110, 45, GREEN, "second half of the gradient"], [22, 45, CYAN, "border"], [17, 45, MAGENTA, "outline"], [150, 90, YELLOW, "shadow"]]) {
            Expect.color(page.colorAt(x, y), color, declaration + ", " + name);
        }
    }
}

const suite = new SpecSuite("css-color-adjust-1-values");
const computed = new Computed();

suite.test("print-color-adjust", "exact keeps images, gradients, borders, outlines and shadows (§4.1)", (runner) => {
    computed.decorated(runner, "print-color-adjust: exact");
});

suite.test("print-color-adjust", "exact keeps light text on a dark background (§4.1)", (runner) => {
    const page = runner.render({
        xml: "<r><a>x</a></r>", css: "a { display: block; color: #eeeeee; background: #222222; print-color-adjust: exact }"
    }).page();
    Expect.color(page.find("x").glyphs[0].color.rgb, "#eeeeee", "text");
    Expect.color(page.colorAt(200, 10), "#222222", "background");
});

suite.test("print-color-adjust", "exact keeps the zebra stripes of the directions example (§4.1)", (runner) => {
    const page = runner.render({
        xml: "<r><a>1</a><a>2</a><a>3</a><a>4</a></r>",
        css: "r { print-color-adjust: exact } a { display: block } a:nth-child(even) { background: lightgray }"
    }).page();
    for (const [y, color] of [[10, WHITE], [30, "#d3d3d3"], [50, WHITE], [70, "#d3d3d3"]]) {
        Expect.color(page.colorAt(200, y), color, "step at " + y);
    }
});

suite.test("print-color-adjust", "exact reaches descendants and can be set below economy (§4.1)", (runner) => {
    for (const css of ["r { print-color-adjust: exact }", "r { print-color-adjust: economy } b { print-color-adjust: exact }"]) {
        const page = runner.render({
            xml: "<r><a><b>x</b></a></r>", css: "a, b { display: block } b { color: #ffff00; background: #0000ff } " + css
        }).page();
        Expect.color(page.colorAt(200, 10), BLUE, css + " background");
        Expect.color(page.find("x").glyphs[0].color.rgb, YELLOW, css + " text");
    }
});

suite.test("print-color-adjust", "applies to generated content (§4.1)", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "a { display: block } a::before, a::after { content: \"\"; display: block; height: 20px; print-color-adjust: exact }"
            + " a::before { background: #0000ff } a::after { background: #ffff00 }"
    }).page();
    Expect.color(page.colorAt(200, 10), BLUE, "::before");
    Expect.color(page.colorAt(200, 30), YELLOW, "::after");
});

suite.test("print-color-adjust", "exact on the root element keeps the canvas background (§4.1)", (runner) => {
    const page = runner.render({ xml: "<r>x</r>", css: "r { background: #0000ff; print-color-adjust: exact }" }).page();
    Expect.color(page.colorAt(200, 10), BLUE, "inside the root box");
    Expect.color(page.colorAt(200, 550), BLUE, "below the root box");
});

suite.test("print-color-adjust", "is economy initially, inherited and computed as specified (§4.1)", (runner) => {
    computed.check(runner, [
        ["", "print-color-adjust: economy", true],
        ["", "print-color-adjust: exact", false],
        ["p { print-color-adjust: exact }", "print-color-adjust: exact", true],
        ["r { print-color-adjust: exact }", "print-color-adjust: exact", true],
        ["r { print-color-adjust: exact } p { print-color-adjust: economy }", "print-color-adjust: economy", true],
        ["r { print-color-adjust: exact } p { print-color-adjust: initial }", "print-color-adjust: economy", true],
        ["r { print-color-adjust: exact } p { print-color-adjust: unset }", "print-color-adjust: exact", true]
    ]);
});

suite.test("color-adjust", "sets print-color-adjust and cascades with it (§4.2)", (runner) => {
    computed.check(runner, [
        ["p { color-adjust: exact }", "print-color-adjust: exact", true],
        ["p { print-color-adjust: exact; color-adjust: economy }", "print-color-adjust: economy", true],
        ["p { color-adjust: exact; print-color-adjust: economy }", "print-color-adjust: economy", true],
        ["p { color-adjust: exact !important; print-color-adjust: economy }", "print-color-adjust: exact", true],
        ["r p { color-adjust: exact } p { print-color-adjust: economy }", "print-color-adjust: exact", true],
        ["p { print-color-adjust: exact }", "color-adjust: exact", true]
    ]);
});

suite.test("color-adjust", "passes inheritance and the CSS-wide keywords to print-color-adjust (§4.2)", (runner) => {
    computed.check(runner, [
        ["r { color-adjust: exact }", "print-color-adjust: exact", true],
        ["r { color-adjust: exact } p { color-adjust: initial }", "print-color-adjust: economy", true],
        ["r { color-adjust: exact } p { print-color-adjust: economy; color-adjust: inherit }", "print-color-adjust: exact", true]
    ]);
});

suite.test(["color-scheme", "forced-color-adjust", "print-color-adjust", "color-adjust"], "accept the CSS-wide keywords (§1.1)", (runner) => {
    for (const property of ["color-scheme", "forced-color-adjust", "print-color-adjust", "color-adjust"]) {
        computed.supports(runner, property, ["initial", "inherit", "unset", "revert", "revert-layer"], true);
    }
});

suite.test(["color-scheme", "forced-color-adjust", "print-color-adjust", "color-adjust"], "take their keywords in any case", (runner) => {
    computed.supports(runner, "color-scheme", ["NORMAL", "Light", "ONLY Light"], true);
    computed.supports(runner, "color-scheme", ["ONLY", "Normal light"], false);
    computed.supports(runner, "forced-color-adjust", ["AUTO", "None", "Preserve-Parent-Color"], true);
    computed.supports(runner, "print-color-adjust", ["ECONOMY", "Exact"], true);
    computed.supports(runner, "color-adjust", ["Economy", "EXACT"], true);
});

suite.test(["color-scheme", "forced-color-adjust", "print-color-adjust"], "keep the earlier value when a declaration is invalid", (runner) => {
    computed.check(runner, [
        ["p { color-scheme: light; color-scheme: only }", "color-scheme: light", true],
        ["p { forced-color-adjust: none; forced-color-adjust: none auto }", "forced-color-adjust: none", true],
        ["p { print-color-adjust: exact; print-color-adjust: economy exact }", "print-color-adjust: exact", true]
    ]);
});

suite.test("color-scheme", "is normal initially and inherited (§2.1)", (runner) => {
    computed.check(runner, [
        ["", "color-scheme: normal", true],
        ["", "color-scheme: light", false],
        ["r { color-scheme: light }", "color-scheme: light", true],
        ["r { color-scheme: light } p { color-scheme: normal }", "color-scheme: normal", true],
        ["r { color-scheme: light } p { color-scheme: initial }", "color-scheme: normal", true]
    ]);
});

suite.test("color-scheme", "computes to the ordered list of its keywords (§2.1)", (runner) => {
    computed.check(runner, [
        ["p { color-scheme: light sepia }", "color-scheme: light sepia", true],
        ["p { color-scheme: light sepia }", "color-scheme: sepia light", false],
        ["p { color-scheme: light sepia }", "color-scheme: light", false],
        ["p { color-scheme: sepia }", "color-scheme: normal", false],
        ["p { color-scheme: sepia }", "color-scheme: Sepia", false],
        ["p { color-scheme: only light }", "color-scheme: light only", true],
        ["p { color-scheme: only light }", "color-scheme: light", false]
    ]);
});

suite.test("color-scheme", "excludes reserved keywords from the custom identifiers (§2.1)", (runner) => {
    computed.supports(runner, "color-scheme", ["sepia only", "only sepia light", "light sepia only", "--sepia"], true);
    computed.supports(runner, "color-scheme", ["light normal", "only normal", "light inherit", "initial light", "unset only", "light revert",
        "light default", "only only", "sepia only light", "\"light\"", "light / sepia"], false);
});

suite.test("color-scheme", "gives custom identifiers no meaning (§2.1)", (runner) => {
    for (const value of ["sepia", "sepia light", "only sepia", "Canvas", "none"]) {
        const page = runner.render({
            xml: "<r><a/><b/></r>",
            css: "r { color-scheme: " + value + " } a, b { display: block; height: 40px; border: 4px solid CanvasText } a { background: Canvas }"
                + " b { background: light-dark(#00ff00, #ff0000) }"
        }).page();
        Expect.color(page.colorAt(50, 20), WHITE, value + " Canvas");
        Expect.color(page.colorAt(2, 20), BLACK, value + " CanvasText");
        Expect.color(page.colorAt(50, 70), LIME, value + " light-dark()");
    }
});

suite.test("color-scheme", "opts a subsection into the light scheme (§2.1, style guide example)", (runner) => {
    const page = runner.render({
        xml: "<r><a><b>x</b></a></r>",
        css: "r { color-scheme: light dark } a { display: block; color-scheme: light } b { display: block; background: light-dark(#00ff00, #ff0000);"
            + " color: CanvasText }"
    }).page();
    Expect.color(page.colorAt(200, 10), LIME, "descendant of the subsection");
    Expect.color(page.find("x").glyphs[0].color.rgb, BLACK, "text");
});

suite.test("color-scheme", "light on the root element gives a light canvas (§2.2)", (runner) => {
    for (const value of ["light", "only light", "light dark"]) {
        const page = runner.render({
            xml: "<r>x</r>", css: "r { color-scheme: " + value + "; background: Canvas; color: CanvasText }"
        }).page();
        Expect.color(page.seenAt(200, 550), WHITE, value + " canvas");
        Expect.color(page.find("x").glyphs[0].color.rgb, BLACK, value + " text");
    }
});

suite.test("color-scheme", "of an SVG image never makes its canvas opaque (§2.2)", (runner) => {
    for (const value of ["light", "dark", "only dark"]) {
        const file = "<svg " + SVG + " width=\"100\" height=\"40\" style=\"color-scheme: " + value + "\"><rect width=\"20\" height=\"20\" fill=\"#0000ff\"/></svg>";
        const page = runner.render({
            xml: "<r><a/></r>", files: { "a.svg": file },
            css: "r { color-scheme: light } a { display: block; width: 100px; height: 40px; background: #ffff00 url(a.svg) no-repeat }"
        }).page();
        Expect.color(page.seenAt(10, 10), BLUE, value + " image content");
        Expect.color(page.seenAt(70, 30), YELLOW, value + " background behind the image");
    }
});

suite.test("forced-color-adjust", "is auto initially, inherited and computed as specified (§3.2)", (runner) => {
    computed.check(runner, [
        ["", "forced-color-adjust: auto", true],
        ["p { forced-color-adjust: none }", "forced-color-adjust: none", true],
        ["p { forced-color-adjust: none }", "forced-color-adjust: auto", false],
        ["p { forced-color-adjust: preserve-parent-color }", "forced-color-adjust: preserve-parent-color", true],
        ["r { forced-color-adjust: none }", "forced-color-adjust: none", true],
        ["r { forced-color-adjust: none } p { forced-color-adjust: initial }", "forced-color-adjust: auto", true]
    ]);
});

suite.test("forced-color-adjust", "removes no shadow or image where no colors are forced (§3.1)", (runner) => {
    for (const value of ["auto", "none", "preserve-parent-color"]) {
        // Only exact forbids the economy adjustments, which would hide what forced-color-adjust does.
        computed.decorated(runner, "print-color-adjust: exact; forced-color-adjust: " + value);
    }
});

suite.test("forced-color-adjust", "is preserve-parent-color on svg elements by default (§3.2)", (runner) => {
    const fill = (css) => runner.render({
        xml: "<r><svg " + SVG + " width=\"100\" height=\"40\"><rect width=\"100\" height=\"40\"/></svg></r>",
        css: "svg { display: block } rect { fill: #ff0000 } " + css
            + " @container style(forced-color-adjust: preserve-parent-color) { rect { fill: #00ff00 } }"
    }).page().colorAt(50, 20);
    Expect.color(fill(""), LIME, "user agent style sheet");
    Expect.color(fill("r { forced-color-adjust: none }"), LIME, "not inherited from the parent");
    Expect.color(fill("svg { forced-color-adjust: none }"), RED, "author style sheet");
});

suite.test("forced-color-adjust", "is auto on foreignObject elements by default (§3.2)", (runner) => {
    const page = runner.render({
        xml: "<r><svg " + SVG + " width=\"100\" height=\"40\"><foreignObject width=\"100\" height=\"40\"><div " + XHTML + "/></foreignObject></svg></r>",
        css: "svg { display: block } div { display: block; height: 40px; background: #ff0000 }"
            + " @container style(forced-color-adjust: auto) { div { background: #00ff00 } }"
    }).page();
    Expect.color(page.colorAt(50, 20), LIME);
});
