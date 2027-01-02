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
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const WHITE = "#ffffff";
const PURPLE = [0.5, 0, 0.5];

const PNG = new PngWriter();
const FILES = {
    "red.png": PNG.solid(20, 20, [255, 0, 0]),
    "green.png": PNG.solid(20, 20, [0, 255, 0]),
    "blue.png": PNG.solid(20, 20, [0, 0, 255])
};

class Clips {
    box(runner, css) {
        return runner.render({
            xml: "<r><a/></r>", files: FILES,
            css: "a { display: block; width: 200px; height: 100px; margin: 100px 0 0 100px; " + css + " }"
        }).page();
    }

    text(runner, css, content = "IIII", extra = "") {
        // The stems of the letters are 24px, 72px, 120px and 168px from the left, and the baseline is 81px below the top.
        return runner.render({
            xml: "<r><a>" + content + "</a></r>", files: FILES,
            css: "a { display: block; width: 300px; font-size: 80px; line-height: 100px; color: transparent; " + css + " } " + extra
        }).page();
    }

    seen(page, points, message) {
        for (const [x, y, color] of points) {
            Expect.color(page.seenAt(x, y), color, message + " at " + x + "," + y, 0.02);
        }
    }
}

const suite = new SpecSuite("css-backgrounds-4-clip");
const fixture = new Clips();

suite.test("background-clip", "padding-box and content-box follow the inner curves of the corners", (runner) => {
    const css = "padding: 10px; border: 20px solid transparent; border-radius: 40px; background-color: red; background-clip: ";
    const padding = fixture.box(runner, css + "padding-box");
    // The corner of the padding box has a radius of 20px around 140,140.
    fixture.seen(padding, [[122, 122, WHITE], [128, 128, RED], [121, 160, RED], [118, 160, WHITE]], "padding-box");
    const content = fixture.box(runner, css + "content-box");
    fixture.seen(content, [[131, 131, WHITE], [134, 134, RED], [131, 160, RED], [128, 160, WHITE]], "content-box");
});

suite.test("background-clip", "text is not affected by the color of the text", (runner) => {
    const underline = "text-decoration: underline 10px transparent; text-underline-offset: 5px; text-decoration-skip-ink: none; ";
    for (const color of ["transparent", "blue", "rgba(0, 0, 255, 0.5)"]) {
        const page = fixture.text(runner, "background: red; background-clip: text; " + underline + "color: " + color);
        fixture.seen(page, [[12, 91, RED], [180, 91, RED], [250, 50, WHITE], [250, 91, WHITE]], color);
    }
    const opaque = fixture.text(runner, "background: red; background-clip: text; color: blue");
    const last = opaque.glyphs(BLUE).filter((glyph) => glyph.mode === 0).map((glyph) => glyph.order);
    assert.ok(last.length > 0 && last[0] > Math.max(...opaque.fills(RED).map((fill) => fill.order)), "the text is painted over the background");
});

suite.test("background-clip", "text includes underlines, overlines and those of the descendants", (runner) => {
    const under = "text-decoration-line: underline; text-decoration-thickness: 10px; text-underline-offset: 5px; text-decoration-skip-ink: none";
    const own = fixture.text(runner, "background: red; background-clip: text; " + under);
    fixture.seen(own, [[12, 91, RED], [100, 91, RED], [12, 98.5, WHITE], [250, 91, WHITE]], "own underline");
    const nested = fixture.text(runner, "background: red; background-clip: text", "II<b>II</b>", "b { " + under + " }");
    fixture.seen(nested, [[12, 91, WHITE], [110, 91, RED], [180, 91, RED]], "underline of a descendant");
    const over = fixture.text(runner, "line-height: 200px; background: red; background-clip: text; text-decoration-line: overline;"
        + " text-decoration-thickness: 6px");
    let found = 0;
    for (let y = 20; y < 51; y += 1) {
        found += over.seenAt(12, y)[1] < 0.5 ? 1 : 0;
    }
    assert.ok(found > 0, "overline");
});

suite.test("background-clip", "text is limited to the border box", (runner) => {
    const page = fixture.text(runner, "width: 60px; white-space: nowrap; background: red; background-clip: text");
    fixture.seen(page, [[24, 52, RED], [72, 52, WHITE], [120, 52, WHITE]], "overflowing text");
    const bordered = fixture.text(runner, "width: 48px; white-space: nowrap; border-right: 40px solid transparent; background: red; background-clip: text");
    fixture.seen(bordered, [[24, 52, RED], [72, 52, RED], [120, 52, WHITE]], "text over the border");
});

suite.test("background-clip", "text takes every line and the text of in flow descendants", (runner) => {
    const lines = fixture.text(runner, "width: 100px; background: red; background-clip: text", "II II");
    fixture.seen(lines, [[24, 52, RED], [24, 97, WHITE], [24, 152, RED], [72, 152, RED]], "two lines");
    for (const display of ["block", "inline-block"]) {
        const page = fixture.text(runner, "background: red; background-clip: text", "<b>II</b>", "b { display: " + display + " }");
        fixture.seen(page, [[24, 52, RED], [72, 52, RED], [250, 52, WHITE]], display);
    }
});

suite.test("background-clip", "text clips images as well as the color", (runner) => {
    for (const image of ["linear-gradient(red, red)", "url(red.png)"]) {
        const page = fixture.text(runner, "background-image: " + image + "; background-clip: text");
        fixture.seen(page, [[24, 52, RED], [250, 52, WHITE], [24, 97, WHITE]], image);
    }
});

suite.test("background-clip", "text is set for each layer, the color following the last one", (runner) => {
    const images = fixture.text(runner, "background-image: linear-gradient(red, red), linear-gradient(blue, blue); background-clip: text, border-box");
    fixture.seen(images, [[24, 52, RED], [250, 52, BLUE]], "text, border-box");
    const color = fixture.text(runner, "background-color: blue; background-image: none, none; background-clip: border-box, text");
    fixture.seen(color, [[24, 52, BLUE], [250, 52, WHITE]], "color clipped by text");
    const box = fixture.text(runner, "background-color: blue; background-image: none, none; background-clip: text, border-box");
    fixture.seen(box, [[250, 52, BLUE]], "color clipped by the border box");
});

suite.test("background-clip", "applies to the first letter and the first line", (runner) => {
    for (const name of ["first-letter", "first-line"]) {
        const page = fixture.text(runner, "", "II", "a::" + name + " { padding-right: 60px; background: red; background-clip: text }");
        fixture.seen(page, [[24, 52, RED], [24, 90, WHITE]], name);
    }
    const letter = fixture.text(runner, "line-height: 200px", "II", "a::first-letter { padding: 20px; background: red; background-clip: content-box }");
    fixture.seen(letter, [[10, 100, WHITE], [44, 100, RED], [78, 100, WHITE]], "content-box");
});

suite.test(["background-size", "background-origin"], "apply to the first letter", (runner) => {
    const at = (css) => fixture.text(runner, "line-height: 200px", "II", "a::first-letter { padding: 20px; " + css + " }");
    // The letter has a padding box 88px wide.
    const size = at("background: url(red.png) repeat-y; background-size: 40px");
    fixture.seen(size, [[35, 100, RED], [45, 100, WHITE]], "size");
    const origin = at("background: url(red.png) repeat-y; background-origin: content-box");
    fixture.seen(origin, [[10, 100, WHITE], [30, 100, RED], [50, 100, WHITE]], "origin");
});

for (const style of ["dashed", "dotted"]) {
    suite.test("background-clip", "border-area leaves the gaps of a " + style + " border", (runner) => {
        const page = fixture.box(runner, "border: 10px " + style + " transparent; background: red; background-clip: border-area");
        const colors = new Set();
        for (let x = 125; x < 295; x += 1) {
            const color = page.seenAt(x, 105);
            colors.add(color[1] < 0.5 ? "painted" : "gap");
        }
        assert.deepEqual([...colors].sort(), ["gap", "painted"], "top side");
        fixture.seen(page, [[200, 150, WHITE], [115, 115, WHITE]], "inside the border");
    });
}

suite.test("background-clip", "border-area is empty without a border style and whole for the shaded styles", (runner) => {
    const at = (style) => fixture.box(runner, "border: 10px " + style + " transparent; background: red; background-clip: border-area");
    for (const style of ["none", "hidden"]) {
        fixture.seen(at(style), [[102, 102, WHITE], [105, 150, WHITE], [200, 150, WHITE]], style);
    }
    for (const style of ["groove", "ridge", "inset", "outset"]) {
        fixture.seen(at(style), [[102, 150, RED], [108, 150, RED], [317, 150, RED], [200, 217, RED], [200, 150, WHITE]], style);
    }
});

suite.test("background-clip", "border-area takes the width and style of each side", (runner) => {
    const widths = fixture.box(runner, "border: solid transparent; border-width: 5px 10px 15px 20px; background: red; background-clip: border-area");
    // The border box is 230x120.
    fixture.seen(widths, [[200, 102, RED], [200, 107, WHITE], [325, 160, RED], [318, 160, WHITE], [200, 210, RED], [200, 203, WHITE],
        [115, 160, RED], [122, 160, WHITE]], "widths");
    const sides = fixture.box(runner, "border: 10px solid transparent; border-style: solid none none solid; background: red; background-clip: border-area");
    fixture.seen(sides, [[200, 105, RED], [105, 160, RED], [305, 160, WHITE], [200, 205, WHITE], [200, 150, WHITE]], "styles");
});

suite.test("background-clip", "border-area follows rounded corners", (runner) => {
    const page = fixture.box(runner, "border: 10px solid transparent; border-radius: 30px; background: red; background-clip: border-area");
    // The curves have radii of 30px and 20px around 130,130.
    fixture.seen(page, [[104, 104, WHITE], [112, 112, RED], [119, 119, WHITE], [105, 150, RED], [150, 150, WHITE]], "corner");
});

suite.test("background-clip", "border-area ignores the transparency of the border, which is painted above", (runner) => {
    const at = (color) => fixture.box(runner, "border: 10px solid " + color + "; background: red; background-clip: border-area");
    fixture.seen(at("rgba(0, 0, 255, 0.5)"), [[105, 150, PURPLE], [150, 150, WHITE]], "half transparent");
    fixture.seen(at("blue"), [[105, 150, BLUE], [150, 150, WHITE]], "opaque");
});

suite.test("background-clip", "border-area clips images and is set for each layer", (runner) => {
    const image = fixture.box(runner, "border: 10px solid transparent; background-image: url(red.png); background-clip: border-area");
    fixture.seen(image, [[105, 150, RED], [150, 150, WHITE]], "image");
    const layers = fixture.box(runner, "border: 10px solid transparent; background-image: linear-gradient(red, red), linear-gradient(blue, blue);"
        + " background-clip: border-area, padding-box");
    fixture.seen(layers, [[105, 150, RED], [150, 150, BLUE]], "border-area, padding-box");
    const color = fixture.box(runner, "border: 10px solid transparent; background-color: red; background-image: none, none;"
        + " background-clip: border-box, border-area");
    fixture.seen(color, [[105, 150, RED], [150, 150, WHITE]], "color clipped by the last layer");
});

suite.test("background-clip", "takes text and border-area once each, in any order", (runner) => {
    const border = "border: 10px solid transparent; ";
    for (const value of ["text border-area", "border-area text"]) {
        const page = fixture.text(runner, border + "background: red; background-clip: " + value);
        fixture.seen(page, [[5, 60, RED], [34, 62, RED], [270, 62, WHITE], [315, 60, RED]], value);
    }
    for (const value of ["text text", "border-area border-area", "text border-area text", "border-box border-box", "text border-box"]) {
        const page = fixture.text(runner, border + "background: red; background-clip: " + value);
        fixture.seen(page, [[270, 62, RED]], "invalid " + value);
    }
});

suite.test("background-clip", "text and border-area have no effect on the root", (runner) => {
    for (const value of ["text", "border-area", "border-area text"]) {
        const page = runner.render({
            xml: "<r><a>x</a></r>",
            css: "r { border: 10px solid transparent; background: red; background-clip: " + value + " } a { display: block }"
        }).page();
        fixture.seen(page, [[5, 5, RED], [200, 15, RED], [200, 500, RED]], value);
    }
});

suite.test("background-clip", "text and border-area have no effect on the background taken from an XHTML body", (runner) => {
    for (const value of ["text", "border-area"]) {
        const page = runner.render({
            xml: "<html xmlns=\"http://www.w3.org/1999/xhtml\"><body>x</body></html>",
            css: "html, body { display: block } body { border: 10px solid transparent; background: red; background-clip: " + value + " }"
        }).page();
        fixture.seen(page, [[200, 15, RED], [200, 500, RED]], value);
    }
});

suite.test("background", "takes text and border-area as the clip", (runner) => {
    const text = fixture.text(runner, "background: red text");
    fixture.seen(text, [[24, 52, RED], [250, 52, WHITE]], "text");
    const area = fixture.box(runner, "border: 10px solid transparent; background: border-area red");
    fixture.seen(area, [[105, 150, RED], [150, 150, WHITE]], "border-area");
    for (const value of ["text border-area", "border-area text"]) {
        const page = fixture.text(runner, "border: 10px solid transparent; background: " + value + " red");
        fixture.seen(page, [[5, 60, RED], [34, 62, RED], [270, 62, WHITE]], value);
    }
});

suite.test("background", "leaves the origin at border-box with a clip of text", (runner) => {
    const page = fixture.text(runner, "border: 40px solid transparent; background: linear-gradient(red, red) left top / 80px 200px no-repeat text");
    // Measured from the padding box, the image would reach the second stem at 112px.
    fixture.seen(page, [[64, 92, RED], [112, 92, WHITE]], "text");
});

suite.test("background", "takes a box next to a clip of text and refuses a third value", (runner) => {
    const valid = fixture.text(runner, "background: blue; background: content-box text red");
    fixture.seen(valid, [[24, 52, RED], [250, 52, WHITE]], "content-box text");
    for (const value of ["content-box padding-box text", "text text", "border-area border-area", "text border-area text"]) {
        const page = fixture.text(runner, "background: blue; background: " + value + " red");
        fixture.seen(page, [[24, 52, BLUE], [250, 52, BLUE]], "invalid " + value);
    }
});

suite.test("background", "stacks the three layers of the example over the color", (runner) => {
    const page = fixture.box(runner, "background: url(red.png) top left no-repeat, url(green.png) center / 100% 100% no-repeat, url(blue.png) white");
    fixture.seen(page, [[105, 105, RED], [125, 105, GREEN], [150, 150, GREEN], [295, 195, GREEN]], "the second image covers the third");
    const bordered = fixture.box(runner, "border: 10px solid transparent; background: url(red.png) top left no-repeat,"
        + " url(green.png) center / 100% 100% no-repeat, url(blue.png) white");
    fixture.seen(bordered, [[115, 115, RED], [150, 150, GREEN], [105, 150, BLUE]], "the third image shows under the border");
});

suite.test("background-color", "is painted below every image", (runner) => {
    const half = "linear-gradient(rgba(0, 0, 255, 0.5), rgba(0, 0, 255, 0.5))";
    const one = fixture.box(runner, "background-color: red; background-image: " + half);
    fixture.seen(one, [[150, 150, PURPLE]], "one layer");
    const two = fixture.box(runner, "background-color: red; background-image: " + half + ", url(green.png)");
    fixture.seen(two, [[150, 150, [0, 0.5, 0.5]]], "the last image is opaque");
});

suite.test(["background-image", "border-image"], "are painted with the border image above the background layers", (runner) => {
    const page = fixture.box(runner, "border: 10px solid; border-image: linear-gradient(blue, blue) 1; background: url(green.png) red border-box");
    fixture.seen(page, [[105, 150, BLUE], [200, 105, BLUE], [150, 150, GREEN]], "border image");
});
