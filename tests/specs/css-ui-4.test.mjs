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

class Outlined {
    render(runner, css) {
        return runner.render({
            xml: "<r><a/><b/></r>",
            css: "a { display: block; margin: 100px 0 0 100px; width: 100px; height: 100px; " + css + " } b { display: block; margin-left: 100px;"
                + " width: 100px; height: 20px; background: blue }"
        }).page();
    }

    check(page, samples, message) {
        for (const [x, y, color] of samples) {
            Expect.color(page.colorAt(x, y), color, message + " at " + x + "," + y);
        }
    }
}

const suite = new SpecSuite("css-ui-4");
const fixture = new Outlined();
const RED = "#ff0000";
const WHITE = "#ffffff";
const BLUE = "#0000ff";

suite.test("outline", "draws around the border box without taking space", (runner) => {
    const page = fixture.render(runner, "outline: 10px solid red");
    fixture.check(page, [[95, 150, RED], [205, 150, RED], [150, 95, RED], [105, 150, WHITE], [85, 150, WHITE]], "outline");
    Expect.box(page.box(BLUE), { y: 200 }, "no layout space");
});

suite.test("outline", "follows the border radius", (runner) => {
    const page = fixture.render(runner, "outline: 10px solid red; border-radius: 50px");
    fixture.check(page, [[95, 150, RED], [95, 95, WHITE], [111, 111, RED]], "rounded");
});

suite.test("outline", "a lone auto sets both the style and the color", (runner) => {
    fixture.check(fixture.render(runner, "color: red; outline: auto; outline-offset: 0"), [[99.5, 90, WHITE]], "beyond any outline");
    const page = fixture.render(runner, "outline: 10px auto");
    assert.ok(page.colorAt(99.5, 150).some((component) => component < 0.99), "draws something");
});

suite.test("outline-width", "takes lengths and keywords",(runner) => {
    const at = (value) => fixture.render(runner, "outline-style: solid; outline-color: red; outline-width: " + value);
    fixture.check(at("4px"), [[97, 150, RED], [95, 150, WHITE]], "length");
    fixture.check(at("thin"), [[99.5, 150, RED], [98, 150, WHITE]], "thin");
    fixture.check(at("medium"), [[97.5, 150, RED], [96, 150, WHITE]], "medium");
    fixture.check(at("thick"), [[95.5, 150, RED], [94, 150, WHITE]], "thick");
    fixture.check(at("4px; outline-width: -1px"), [[97, 150, RED]], "invalid value");
    fixture.check(at("0"), [[99.5, 150, WHITE]], "zero");
});

suite.test("outline-style", "draws nothing for none and follows the line styles", (runner) => {
    const at = (value) => fixture.render(runner, "outline: 12px red; outline-style: " + value);
    fixture.check(at("none"), [[94, 150, WHITE]], "none");
    fixture.check(at("solid"), [[94, 150, RED]], "solid");
    fixture.check(at("auto"), [[99, 150, RED]], "auto draws something");
    fixture.check(at("double"), [[98, 150, RED], [94, 150, WHITE], [90, 150, RED]], "double");
    fixture.check(at("solid; outline-style: hidden"), [[94, 150, RED]], "hidden is invalid");
});

suite.test("outline-color", "takes colors and defaults to the text color", (runner) => {
    const at = (css) => fixture.render(runner, "outline-style: solid; outline-width: 10px; " + css);
    fixture.check(at("outline-color: blue"), [[95, 150, BLUE]], "color");
    fixture.check(at("color: red"), [[95, 150, RED]], "initial");
    fixture.check(at("color: red; outline-color: currentcolor"), [[95, 150, RED]], "currentcolor");
    fixture.check(at("color: red; outline-color: blue; outline-color: auto"), [[95, 150, RED]], "auto with a solid style");
});

suite.test("outline", "resets the three longhands it omits and keeps the offset", (runner) => {
    fixture.check(fixture.render(runner, "outline-width: 20px; outline: solid red"), [[97.5, 150, RED], [95, 150, WHITE]], "width");
    fixture.check(fixture.render(runner, "color: red; outline-color: blue; outline: 4px solid"), [[97, 150, RED]], "color");
    fixture.check(fixture.render(runner, "outline-style: solid; outline: 4px red"), [[97, 150, WHITE]], "style");
    fixture.check(fixture.render(runner, "outline-offset: 10px; outline: 4px solid red"), [[88, 150, RED], [97, 150, WHITE]], "offset");
    fixture.check(fixture.render(runner, "color: red; outline: 4px auto solid"), [[97, 150, RED]], "auto beside a style is the color");
    fixture.check(fixture.render(runner, "outline: red 4px solid"), [[97, 150, RED]], "any order");
});

suite.test("outline", "follows the corner shape", (runner) => {
    const page = fixture.render(runner, "outline: 10px solid red; border-radius: 50px; corner-shape: bevel");
    fixture.check(page, [[121.5, 121.5, RED], [111, 111, WHITE], [95, 150, RED]], "bevel");
});

suite.test("outline", "encloses every fragment of an inline box on all sides", (runner) => {
    const page = runner.render({
        xml: "<r><p><m>aaaa bbbb</m></p></r>",
        css: "p { display: block; margin: 100px 0 0 100px; width: 48px; line-height: 40px } m { outline: 2px solid red }"
    }).page();
    for (const text of ["aaaa", "bbbb"]) {
        const found = page.find(text);
        Expect.color(page.colorAt(99, found.y - 5), RED, text + " left side");
        Expect.color(page.colorAt(149, found.y - 5), RED, text + " right side");
    }
});

suite.test("outline-width", "is snapped as a border width", (runner) => {
    const at = (value) => fixture.render(runner, "outline: solid red; outline-width: " + value);
    fixture.check(at("0.2px"), [[99.5, 150, RED]], "thin lines are one pixel");
    fixture.check(at("4.6px"), [[96.5, 150, RED], [95.7, 150, WHITE]], "rounded down");
});

suite.test("outline-width", "is ignored when the style is auto", (runner) => {
    const at = (width) => fixture.render(runner, "outline-color: red; outline-style: auto; outline-width: " + width);
    for (const x of [99.5, 97, 90, 80]) {
        assert.deepEqual(at("1px").colorAt(x, 150), at("30px").colorAt(x, 150), "same at " + x);
    }
});

suite.test("outline-style", "paints every line style", (runner) => {
    for (const value of ["dotted", "dashed", "groove", "ridge", "inset", "outset"]) {
        const page = fixture.render(runner, "outline: 12px red; outline-style: " + value);
        const samples = Array.from({ length: 100 }, (unused, i) => page.colorAt(94, 100 + i));
        assert.ok(samples.some((color) => color.some((part) => part < 0.99)), value);
    }
});

suite.test("outline-color", "takes transparent and rejects invert", (runner) => {
    const at = (value) => fixture.render(runner, "color: red; outline: 10px solid; outline-color: " + value);
    fixture.check(at("transparent"), [[95, 150, WHITE]], "transparent");
    fixture.check(at("blue; outline-color: invert"), [[95, 150, BLUE]], "invert was removed");
});

suite.test("outline-offset", "keeps each dimension at least twice the outline width", (runner) => {
    const page = fixture.render(runner, "height: 20px; outline: 4px solid red; outline-offset: -10px");
    // Height clamps to 8px around y 110 while the width still shrinks by the offset.
    fixture.check(page, [[150, 107, RED], [112, 110, RED], [150, 103, WHITE], [105, 110, WHITE]], "clamped");
});

suite.test(["outline", "outline-width", "outline-style", "outline-color", "outline-offset"], "are not inherited", (runner) => {
    const page = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; margin: 100px 0 0 100px; padding: 30px; width: 40px; outline: 4px solid red; outline-offset: 10px }"
            + " b { display: block; width: 40px; height: 40px }"
    }).page();
    fixture.check(page, [[88, 150, RED], [128, 150, WHITE], [116, 150, WHITE]], "child");
});

suite.test("outline-color", "takes the values of border-top-color, stripes included", (runner) => {
    const page = fixture.render(runner, "outline: 12px solid; outline-color: stripes(red 6px, blue 6px)");
    const samples = Array.from({ length: 24 }, (unused, i) => page.colorAt(88.25 + i / 2, 150));
    for (const color of [[1, 0, 0], [0, 0, 1]]) {
        assert.ok(samples.some((sample) => sample.every((part, i) => Math.abs(part - color[i]) < 0.02)), "stripe " + color);
    }
});

suite.test("outline", "contributes ink overflow only and never causes a page break", (runner) => {
    const rendered = runner.render({
        xml: "<r><a/></r>", css: "a { display: block; height: 600px; outline: 40px solid red; outline-offset: 20px }"
    });
    assert.equal(rendered.count, 1);
});

suite.test("outline-offset", "constrains each disconnected shape separately", (runner) => {
    const page = runner.render({
        xml: "<r><p><m>aaaa bbbb</m></p></r>",
        css: "p { display: block; margin: 100px 0 0 100px; width: 48px; line-height: 40px }"
            + " m { outline: 2px solid red; outline-offset: -100px }"
    }).page();
    for (const text of ["aaaa", "bbbb"]) {
        const found = page.find(text);
        // Each shape shrinks to twice the width around the middle of its own fragment.
        const middle = Array.from({ length: 32 }, (unused, i) => page.colorAt(124, found.y - 16 + i / 2));
        assert.ok(middle.some((color) => color[0] > 0.98 && color[1] < 0.02), text + " keeps an outline in its middle");
        Expect.color(page.colorAt(99, found.y - 5), WHITE, text + " has no outline at its edge");
    }
});

suite.test(["resize", "cursor", "caret", "caret-color", "caret-animation", "caret-shape", "nav-up", "nav-right", "nav-down",
    "nav-left", "user-select", "pointer-events", "interactivity", "interest-delay", "interest-delay-start", "interest-delay-end",
    "accent-color", "appearance"], "change nothing on paper", (runner) => {
    // Without a host language that defines widgets, no element has a native appearance.
    const printed = (css) => {
        const page = runner.render({ xml: "<r><a>text</a></r>", css: "a { display: block; overflow: auto; width: 100px; " + css + " }" }).page();
        return {
            glyphs: page.of("glyph").map((glyph) => [glyph.text, glyph.x, glyph.y, glyph.color.rgb]),
            fills: page.fills().map((fill) => [fill.color.rgb, fill.visible]),
            strokes: page.strokes().length
        };
    };
    const plain = printed("");
    for (const css of ["resize: both", "resize: horizontal", "resize: vertical", "resize: none", "resize: block", "resize: inline",
        "cursor: pointer", "cursor: none", "cursor: url(missing.cur), url(missing.png) 2 3, pointer", "ime-mode: auto",
        "cursor: image-set(url(missing.png) 2x) 1 1, zoom-in", "caret: block manual red", "caret-color: auto", "caret-color: red", "caret-animation: manual", "caret-shape: underscore", "nav-up: #x", "nav-right: #x current",
        "nav-down: #x root", "nav-left: #x \"side\"", "user-select: none", "-webkit-user-select: all", "pointer-events: none",
        "interactivity: inert", "interest-delay: 1s 2s", "interest-delay-start: normal", "interest-delay-end: 0s", "accent-color: red",
        "appearance: auto", "appearance: none", "appearance: base", "appearance: base-select", "appearance: button",
        "appearance: textfield", "-webkit-appearance: none"]) {
        assert.deepEqual(printed(css), plain, css);
    }
});

suite.test("outline-offset", "moves the outline away from or into the box", (runner) => {
    const at = (value) => fixture.render(runner, "outline: 4px solid red; outline-offset: " + value);
    fixture.check(at("10px"), [[88, 150, RED], [95, 150, WHITE]], "positive");
    fixture.check(at("-20px"), [[118, 150, RED], [98, 150, WHITE]], "negative");
    fixture.check(at("0"), [[98, 150, RED]], "zero");
    fixture.check(at("10%"), [[98, 150, RED]], "percentages are invalid");
    // The outside of the outline never gets smaller than twice its width.
    fixture.check(at("-200px"), [[148, 150, RED], [152, 150, RED], [144, 150, WHITE]], "large negative");
});
