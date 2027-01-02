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
const GRAY = "#808080";

class Backgrounds {
    constructor() {
        this.tile = new PngWriter().quadrants(20, [[255, 0, 0], [0, 255, 0], [0, 0, 255], [128, 128, 128]]);
    }

    render(runner, css, extra = "") {
        return runner.render({
            xml: "<r><a/></r>", files: { "tile.png": this.tile },
            css: "a { display: block; width: 200px; height: 100px; margin: 100px 0 0 100px; " + css + " } " + extra
        }).page();
    }

    image(runner, css, extra = "") {
        return this.render(runner, "background-image: url(tile.png); " + css, extra);
    }

    expectColors(page, points, message) {
        for (const [x, y, color] of points) {
            Expect.color(page.colorAt(x, y), color, message + " at " + x + "," + y);
        }
    }

    expectSeen(page, points, message) {
        for (const [x, y, color] of points) {
            Expect.color(page.seenAt(x, y), color, message + " at " + x + "," + y);
        }
    }

    tileAt(x, y) {
        return [[x + 5, y + 5, RED], [x + 15, y + 5, GREEN], [x + 5, y + 15, BLUE], [x + 15, y + 15, GRAY]];
    }
}

const suite = new SpecSuite("css-backgrounds-4");
const fixture = new Backgrounds();

suite.test("background-color", "paints the border box and accepts every color form", (runner) => {
    for (const [value, expected] of [["red", RED], ["#0f0", GREEN], ["#0000ff", BLUE], ["rgb(128 128 128)", GRAY], ["rgb(255, 0, 0)", RED],
        ["hsl(120 100% 50%)", GREEN], ["hwb(240 0% 0%)", BLUE], ["rgba(0, 0, 0, 0)", WHITE], ["transparent", WHITE]]) {
        Expect.color(fixture.render(runner, "background-color: " + value).colorAt(150, 150), expected, value);
    }
    Expect.color(fixture.render(runner, "background-color: red; background-color: 12px").colorAt(150, 150), RED, "invalid value");
    const boxed = fixture.render(runner, "padding: 10px; border: 10px solid transparent; background-color: red");
    Expect.box(boxed.box(RED), { x: 100, y: 100, width: 240, height: 140 }, "border box");
});

suite.test("background-color", "is not inherited and currentcolor follows color", (runner) => {
    const page = runner.render({ xml: "<r><a><b/></a></r>", css: "a { display: block; color: " + BLUE + "; background-color: currentcolor; height: 40px;"
        + " padding-top: 20px } b { display: block; height: 20px; color: " + GREEN + " }" }).page();
    Expect.color(page.colorAt(10, 10), BLUE, "currentcolor");
    Expect.color(page.colorAt(10, 30), BLUE, "child is transparent");
});

suite.test("background-image", "shows images and none, later layers being further back", (runner) => {
    fixture.expectColors(fixture.image(runner, ""), fixture.tileAt(100, 100), "url");
    assert.equal(fixture.render(runner, "background-image: none").images().length, 0, "none");
    const layered = fixture.render(runner, "background-image: linear-gradient(red, red), url(tile.png)");
    Expect.color(layered.colorAt(115, 105), RED, "first layer on top");
    const reversed = fixture.render(runner, "background-image: url(tile.png), linear-gradient(red, red)");
    Expect.color(reversed.colorAt(115, 105), GREEN, "image on top");
});

suite.test("background-repeat", "repeat, no-repeat, repeat-x and repeat-y", (runner) => {
    const at = (value) => fixture.image(runner, "background-repeat: " + value);
    for (const value of ["repeat", "repeat repeat"]) {
        fixture.expectColors(at(value), [...fixture.tileAt(100, 100), ...fixture.tileAt(280, 180)], value);
    }
    fixture.expectColors(at("no-repeat"), [...fixture.tileAt(100, 100), [125, 105, WHITE], [105, 125, WHITE]], "no-repeat");
    for (const value of ["repeat-x", "repeat no-repeat"]) {
        fixture.expectColors(at(value), [...fixture.tileAt(280, 100), [105, 125, WHITE]], value);
    }
    for (const value of ["repeat-y", "no-repeat repeat"]) {
        fixture.expectColors(at(value), [...fixture.tileAt(100, 180), [125, 105, WHITE]], value);
    }
    fixture.expectColors(at("no-repeat; background-repeat: tile"), [[125, 105, WHITE]], "invalid value");
});

suite.test("background-repeat", "space spreads whole tiles and round rescales them", (runner) => {
    const spaced = fixture.render(runner, "width: 90px; height: 20px; background: url(tile.png); background-repeat: space");
    // Four tiles fit in 90px, with 10px left shared as three gaps.
    fixture.expectColors(spaced, [...fixture.tileAt(100, 100), ...fixture.tileAt(170, 100), [121.5, 105, WHITE]], "space");
    const rounded = fixture.render(runner, "width: 92px; height: 20px; background: url(tile.png); background-repeat: round no-repeat");
    // 92 / 20 = 4.6 tiles rounds to 5 tiles of 18.4px.
    fixture.expectColors(rounded, [[104, 105, RED], [113, 105, GREEN], [176, 105, RED], [185, 105, GREEN]], "round");
});

for (const [property, axis] of [["background-repeat-x", "x"], ["background-repeat-y", "y"], ["background-repeat-inline", "x"], ["background-repeat-block", "y"]]) {
    suite.test(property, "sets the tiling of one axis", (runner) => {
        const page = fixture.image(runner, "background-repeat: no-repeat; " + property + ": repeat");
        Expect.color(page.colorAt(125, 105), axis === "x" ? RED : WHITE, "horizontal");
        Expect.color(page.colorAt(105, 125), axis === "y" ? RED : WHITE, "vertical");
        const invalid = fixture.image(runner, "background-repeat: no-repeat; " + property + ": repeat-x");
        Expect.color(invalid.colorAt(125, 105), WHITE, "invalid value");
        Expect.color(invalid.colorAt(105, 125), WHITE, "invalid value");
    });
}

suite.test(["background-repeat-inline", "background-repeat-block"], "swap axes in a vertical writing mode", (runner) => {
    const page = fixture.image(runner, "writing-mode: vertical-rl; background-repeat: no-repeat; background-repeat-inline: repeat;"
        + " background-position: left top");
    Expect.color(page.colorAt(105, 125), RED, "inline is vertical");
    Expect.color(page.colorAt(125, 105), WHITE, "block is horizontal");
});

suite.test("background-position", "keywords, lengths, percentages and edge offsets", (runner) => {
    const at = (value) => fixture.image(runner, "background-repeat: no-repeat; background-position: " + value);
    for (const [value, x, y] of [
        ["left top", 100, 100], ["right bottom", 280, 180], ["center", 190, 140], ["top", 190, 100], ["left", 100, 140], ["30px 40px", 130, 140],
        ["50% 100%", 190, 180], ["25%", 145, 140], ["right 10px bottom 5px", 270, 175], ["bottom 5px right 10px", 270, 175],
        ["left 10% top 50%", 118, 140], ["calc(100% - 30px) 0", 250, 100], ["center right", 280, 140]
    ]) {
        fixture.expectColors(at(value), fixture.tileAt(x, y), value);
    }
    for (const value of ["top top", "left right", "10px left", "middle"]) {
        fixture.expectColors(at("right top; background-position: " + value), fixture.tileAt(280, 100), "invalid " + value);
    }
});

for (const [property, horizontal] of [["background-position-x", true], ["background-position-y", false], ["background-position-inline", true],
    ["background-position-block", false]]) {
    suite.test(property, "positions along one axis", (runner) => {
        const at = (value) => fixture.image(runner, "background-repeat: no-repeat; " + property + ": " + value);
        const place = (offset) => (horizontal ? fixture.tileAt(100 + offset, 100) : fixture.tileAt(100, 100 + offset));
        const free = horizontal ? 180 : 80;
        fixture.expectColors(at("30px"), place(30), "length");
        fixture.expectColors(at("50%"), place(free / 2), "percentage");
        fixture.expectColors(at("center"), place(free / 2), "center");
        fixture.expectColors(at(horizontal && property.endsWith("x") ? "right 10px" : property.endsWith("y") ? "bottom 10px" : "end 10px"), place(free - 10),
            "edge offset");
        fixture.expectColors(at("30px; " + property + ": wide"), place(30), "invalid value");
    });
}

suite.test("background-size", "auto, lengths, percentages, cover and contain", (runner) => {
    const at = (value) => fixture.image(runner, "background-repeat: no-repeat; background-size: " + value);
    const covered = (value, width, height) => {
        const page = at(value);
        const x = 100;
        const y = 100;
        fixture.expectColors(page, [[x + width * 0.25, y + height * 0.25, RED]], value);
        if (width <= 200 && height * 0.25 < 100) {
            fixture.expectColors(page, [[x + width * 0.75, y + height * 0.25, GREEN]], value);
        }
        if (width < 200) {
            fixture.expectColors(page, [[x + width + 2, y + 2, WHITE]], value + " past the width");
        }
        if (height < 100) {
            fixture.expectColors(page, [[x + 2, y + height + 2, WHITE]], value + " past the height");
        }
    };
    covered("auto", 20, 20);
    covered("40px", 40, 40);
    covered("40px 60px", 40, 60);
    covered("auto 60px", 60, 60);
    covered("50% 40px", 100, 40);
    covered("contain", 100, 100);
    covered("cover", 200, 200);
    for (const value of ["-1px", "fill", "1px 2px 3px"]) {
        fixture.expectColors(at("40px; background-size: " + value), [[130, 110, GREEN], [145, 105, WHITE]], "invalid " + value);
    }
});

suite.test("background-size", "round rescales after sizing and restores the ratio of an auto dimension", (runner) => {
    const at = (size, repeat = "round no-repeat") => fixture.render(runner, "width: 92px; height: 60px; background: url(tile.png);"
        + " background-repeat: " + repeat + "; background-size: " + size);
    // 92 / 20 rounds to 5 tiles of 18.4px, and the auto height follows.
    fixture.expectColors(at("20px auto"), [[104, 116, BLUE], [104, 119, WHITE]], "ratio restored");
    fixture.expectColors(at("20px 40px"), [[104, 138, BLUE], [104, 142, WHITE]], "explicit height kept");
    fixture.expectColors(at("200px 20px"), [[140, 105, RED], [150, 105, GREEN]], "never less than one tile");
});

suite.test("background-size", "treats auto as 100% without a natural size and both auto as contain", (runner) => {
    const at = (size) => fixture.render(runner, "background: linear-gradient(red, red) no-repeat; background-size: " + size);
    fixture.expectColors(at("50px"), [[125, 195, RED], [155, 150, WHITE]], "one auto");
    fixture.expectColors(at("auto 20px"), [[295, 110, RED], [150, 125, WHITE]], "auto width");
    fixture.expectColors(at("auto"), [[295, 195, RED]], "both auto");
});

suite.test("background-clip", "border-area leaves the gaps of the border style and combines with text", (runner) => {
    const double = fixture.render(runner, "border: 12px double transparent; background: red border-box; background-clip: border-area");
    fixture.expectSeen(double, [[102, 170, RED], [106, 170, WHITE], [110, 170, RED], [150, 170, WHITE]], "double");
    const none = fixture.render(runner, "background: red; background-clip: border-area");
    fixture.expectSeen(none, [[102, 170, WHITE], [150, 150, WHITE]], "no border");
    const both = runner.render({ xml: "<r><a>IIII</a></r>", css: "a { display: block; width: 300px; font-size: 80px; line-height: 100px;"
        + " color: transparent; border: 10px solid transparent; text-decoration-line: line-through; text-decoration-thickness: 40px;"
        + " background: red; background-clip: border-area text }" }).page();
    fixture.expectSeen(both, [[5, 60, RED], [280, 15, WHITE]], "union");
    fixture.expectSeen(both, [[12, 60, RED]], "text decorations clip the background");
});

suite.test("background-clip", "has no effect on the root element", (runner) => {
    const page = runner.render({ xml: "<r><a/></r>", css: "r { background: red; background-clip: content-box; padding: 20px }"
        + " a { display: block; height: 10px }" }).page();
    Expect.color(page.colorAt(5, 5), RED, "canvas");
});

suite.test("background-origin", "chooses the box positions are measured from", (runner) => {
    const at = (value) => fixture.image(runner, "padding: 10px; border: 10px solid transparent; background-repeat: no-repeat; background-origin: " + value);
    fixture.expectColors(at("border-box"), fixture.tileAt(100, 100), "border-box");
    fixture.expectColors(at("padding-box"), fixture.tileAt(110, 110), "padding-box");
    fixture.expectColors(at("content-box"), fixture.tileAt(120, 120), "content-box");
    fixture.expectColors(at("content-box; background-origin: margin-box"), fixture.tileAt(120, 120), "invalid value");
});

suite.test("background-clip", "limits the painting to a box", (runner) => {
    const at = (value) => fixture.render(runner, "padding: 10px; border: 10px solid transparent; background-color: red; background-clip: " + value);
    Expect.box(at("border-box").box(RED), { x: 100, y: 100, width: 240, height: 140 }, "border-box");
    Expect.box(at("padding-box").box(RED), { x: 110, y: 110, width: 220, height: 120 }, "padding-box");
    Expect.box(at("content-box").box(RED), { x: 120, y: 120, width: 200, height: 100 }, "content-box");
    Expect.box(at("content-box; background-clip: margin-box").box(RED), { x: 120, y: 120 }, "invalid value");
    const area = at("border-area");
    fixture.expectSeen(area, [[105, 170, RED], [220, 170, WHITE], [115, 170, WHITE]], "border-area");
});

suite.test("background-clip", "text clips the background to the glyphs", (runner) => {
    const page = runner.render({ xml: "<r><a>IIII</a></r>", css: "a { display: block; font-size: 80px; line-height: 100px; color: transparent;"
        + " background: red; background-clip: text }" }).page();
    // The stem of the first letter is at 24px, and the glyphs end at 192px.
    fixture.expectSeen(page, [[24, 52, RED], [300, 50, WHITE], [390, 2, WHITE]], "text");
});

suite.test("background-attachment", "scroll, fixed and local", (runner) => {
    for (const value of ["scroll", "local"]) {
        fixture.expectColors(fixture.image(runner, "background-repeat: no-repeat; background-attachment: " + value), fixture.tileAt(100, 100), value);
    }
    // A fixed background is positioned against the page area, and only shows where the box is.
    const fixed = fixture.image(runner, "background-repeat: repeat; background-attachment: fixed; margin-left: 110px; margin-top: 110px");
    fixture.expectColors(fixed, [[125, 125, RED], [135, 125, GREEN], [125, 135, BLUE]], "fixed");
    Expect.color(fixed.colorAt(105, 105), WHITE, "outside the box");
});

suite.test("background-attachment", "fixed is positioned against the page box and repeats on every page", (runner) => {
    const document = runner.render({
        xml: "<r><a/><a/></r>", files: { "tile.png": fixture.tile },
        css: "@page { margin: 30px } a { display: block; height: 100px; margin-left: 100px; break-before: page;"
            + " background: url(tile.png) fixed }"
    });
    assert.equal(document.count, 2, "pages");
    for (const number of [1, 2]) {
        Expect.color(document.page(number).colorAt(145, 45), RED, "page box origin on page " + number);
    }
});

suite.test("background-attachment", "takes a value for each layer", (runner) => {
    const page = fixture.render(runner, "margin: 110px 0 0 110px; background-image: url(tile.png), linear-gradient(blue, blue);"
        + " background-repeat: repeat; background-attachment: scroll, fixed");
    fixture.expectColors(page, fixture.tileAt(110, 110), "the first layer scrolls with the box");
});

suite.test("background-tbd", "does not change the background", (runner) => {
    // The specification marks this property as not ready for implementation.
    const page = fixture.render(runner, "background-color: red; background-tbd: none");
    Expect.color(page.colorAt(150, 150), RED, "background unchanged");
});

suite.test("background", "sets every longhand and resets the omitted ones", (runner) => {
    const full = fixture.render(runner, "padding: 10px; background: url(tile.png) right bottom / 40px 40px no-repeat scroll content-box border-box " + BLUE);
    fixture.expectColors(full, [[280, 180, RED], [300, 180, GREEN], [105, 105, BLUE]], "full form");
    const reset = fixture.render(runner, "background-image: url(tile.png); background-repeat: no-repeat; background: red");
    assert.equal(reset.images().length, 0, "image reset");
    Expect.color(reset.colorAt(105, 105), RED, "color");
    const none = fixture.render(runner, "background-color: red; background: none");
    Expect.color(none.colorAt(105, 105), WHITE, "none");
    const layers = fixture.render(runner, "background: url(tile.png) no-repeat, url(tile.png) right top no-repeat, red");
    fixture.expectColors(layers, [...fixture.tileAt(100, 100), ...fixture.tileAt(280, 100), [150, 150, RED]], "layers");
    for (const value of ["red, url(tile.png)", "red green", "url(tile.png) / 40px", "no-repeat no-repeat repeat"]) {
        const page = fixture.render(runner, "background: blue; background: " + value);
        Expect.color(page.colorAt(150, 150), BLUE, "invalid " + value);
    }
});

suite.test("background-image", "gives the number of layers, shorter lists repeating and longer ones being cut", (runner) => {
    const two = "background-image: url(tile.png), url(tile.png); ";
    const repeated = fixture.render(runner, two + "background-repeat: no-repeat; background-position: left top, right top, center");
    fixture.expectColors(repeated, [...fixture.tileAt(100, 100), ...fixture.tileAt(280, 100), [195, 145, WHITE], [105, 130, WHITE]], "lists");
});

suite.test("background-color", "is clipped like the bottom layer", (runner) => {
    const page = fixture.render(runner, "padding: 10px; border: 10px solid transparent; background-color: red;"
        + " background-image: linear-gradient(transparent, transparent), linear-gradient(transparent, transparent);"
        + " background-clip: border-box, content-box");
    Expect.box(page.box(RED), { x: 120, y: 120, width: 200, height: 100 }, "content-box of the last layer");
});

suite.test("background", "takes one or two box values for origin and clip", (runner) => {
    const at = (boxes) => fixture.render(runner, "padding: 10px; border: 10px solid transparent; background: " + boxes + " red").box(RED);
    Expect.box(at("content-box"), { x: 120, y: 120, width: 200, height: 100 }, "one value sets both");
    Expect.box(at("content-box padding-box"), { x: 110, y: 110, width: 220, height: 120 }, "origin then clip");
});

suite.test("background-color", "follows the rounded corners of the border", (runner) => {
    const page = fixture.render(runner, "border-radius: 40px; background-color: red");
    fixture.expectColors(page, [[103, 103, WHITE], [296, 196, WHITE], [150, 103, RED], [103, 150, RED]], "rounded");
});

suite.test("background-image", "none and an image that cannot be shown count as layers that draw nothing", (runner) => {
    const clipped = (image) => fixture.render(runner, "padding: 10px; border: 10px solid transparent; background-color: red; background-image: "
        + "linear-gradient(transparent, transparent), " + image + "; background-clip: border-box, content-box").box(RED);
    for (const image of ["none", "url(missing.png)"]) {
        Expect.box(clipped(image), { x: 120, y: 120, width: 200, height: 100 }, image);
    }
    const under = fixture.render(runner, "background-color: red; background-image: none, url(tile.png); background-repeat: no-repeat");
    fixture.expectColors(under, fixture.tileAt(100, 100), "the image under a none layer is shown");
});

suite.test("background-repeat", "tiles the whole painting area, borders included", (runner) => {
    const at = (value) => fixture.image(runner, "width: 80px; height: 40px; padding: 0; border: 20px solid transparent; background-repeat: " + value);
    fixture.expectColors(at("repeat"), [...fixture.tileAt(100, 100), ...fixture.tileAt(200, 160)], "repeat");
    // The positioning area is the 80x40 padding box, so its tiles continue 20px into the border.
    fixture.expectColors(at("space"), fixture.tileAt(100, 100), "space");
    fixture.expectColors(at("round"), fixture.tileAt(100, 100), "round");
});

suite.test("background-repeat", "space keeps a single image where background-position puts it and ignores it otherwise", (runner) => {
    const one = fixture.render(runner, "width: 30px; height: 20px; background: url(tile.png) right top; background-repeat: space");
    fixture.expectColors(one, [...fixture.tileAt(110, 100), [105, 105, WHITE]], "no room for two copies");
    const many = fixture.render(runner, "width: 90px; height: 20px; background: url(tile.png) center; background-repeat: space");
    fixture.expectColors(many, [...fixture.tileAt(100, 100), ...fixture.tileAt(170, 100)], "position ignored");
});

for (const [property, horizontal] of [["background-repeat-x", true], ["background-repeat-y", false]]) {
    suite.test(property, "takes a repetition for each layer and every repetition keyword", (runner) => {
        const size = horizontal ? "width: 92px; height: 20px; " : "width: 20px; height: 92px; ";
        const at = (value) => fixture.render(runner, size + "background: url(tile.png) no-repeat; " + property + ": " + value);
        const point = (offset) => (horizontal ? [100 + offset, 105] : [105, 100 + offset]);
        const second = horizontal ? GREEN : BLUE;
        fixture.expectColors(at("space"), [[...point(75), RED]], "space");
        fixture.expectColors(at("round"), [[...point(76), RED]], "round");
        fixture.expectColors(at("repeat"), [[...point(25), RED], [...point(35), second]], "repeat");
        const layers = fixture.render(runner, "background: url(tile.png) no-repeat, linear-gradient(white, white); " + property + ": repeat, no-repeat");
        Expect.color(layers.colorAt(...point(25)), RED, "first of the list");
    });
}

suite.test("background", "a clip only value leaves the origin at border-box", (runner) => {
    const page = fixture.render(runner, "border: 10px solid transparent; background: url(tile.png) no-repeat border-area");
    fixture.expectColors(page, [[105, 105, RED], [115, 105, WHITE]], "positioned from the border box");
});

suite.test("background", "the root background is positioned from the root box and tiles the canvas", (runner) => {
    const single = runner.render({ xml: "<r><a/></r>", files: { "tile.png": fixture.tile },
        css: "r { margin: 30px 0 0 30px; background: url(tile.png) no-repeat } a { display: block; height: 10px }" }).page();
    fixture.expectColors(single, [...fixture.tileAt(30, 30), [5, 5, WHITE]], "root box origin");
    const tiled = runner.render({ xml: "<r><a/></r>", files: { "tile.png": fixture.tile },
        css: "r { margin: 30px 0 0 30px; background: url(tile.png) } a { display: block; height: 10px }" }).page();
    fixture.expectColors(tiled, [[5, 5, GRAY], [395, 595, RED]], "whole canvas");
});

suite.test("background-color", "applies to the first line", (runner) => {
    const page = runner.render({ xml: "<r><a>aaaa bbbb</a></r>", css: "a { display: block; width: 60px; line-height: 40px }"
        + " a::first-line { background-color: red }" }).page();
    Expect.color(page.colorAt(2, 5), RED, "first line");
    Expect.color(page.colorAt(2, 45), WHITE, "second line");
});

suite.test("background", "the root background covers the whole canvas", (runner) => {
    const page = runner.render({ xml: "<r><a/></r>", css: "@page { margin: 20px } r { background: red } a { display: block; height: 10px }" }).page();
    Expect.color(page.colorAt(200, 500), RED, "below the content");
});

suite.test("background-color", "applies to the first letter and to generated content", (runner) => {
    const letter = runner.render({ xml: "<r><a>aaaa</a></r>", css: "a { display: block; width: 200px } a::first-letter { background-color: red }" }).page();
    Expect.color(letter.colorAt(2, 5), RED, "first letter");
    Expect.color(letter.colorAt(150, 5), WHITE, "past the letter");
    const before = runner.render({ xml: "<r><a/></r>", css: "a { display: block } a::before { content: \"\"; display: block; height: 10px;"
        + " background-color: red }" }).page();
    Expect.color(before.colorAt(100, 5), RED, "::before");
});

suite.test("background-color", "of the first line ends with its text like an inline box", (runner) => {
    const page = runner.render({ xml: "<r><a>aa</a></r>", css: "a { display: block; width: 300px } a::first-line { background-color: red }" }).page();
    Expect.color(page.colorAt(2, 5), RED, "behind the text");
    Expect.color(page.colorAt(250, 5), WHITE, "past the text");
});

suite.test("background-repeat", "takes repeat-block, repeat-inline and two different keywords", (runner) => {
    const at = (value, mode = "") => fixture.image(runner, mode + "background-position: left top; background-repeat: " + value);
    fixture.expectColors(at("repeat-inline"), [...fixture.tileAt(280, 100), [105, 125, WHITE]], "repeat-inline");
    fixture.expectColors(at("repeat-block"), [...fixture.tileAt(100, 180), [125, 105, WHITE]], "repeat-block");
    const vertical = "writing-mode: vertical-rl; ";
    fixture.expectColors(at("repeat-block", vertical), [...fixture.tileAt(280, 100), [105, 125, WHITE]], "vertical repeat-block");
    fixture.expectColors(at("repeat-inline", vertical), [...fixture.tileAt(100, 180), [125, 105, WHITE]], "vertical repeat-inline");
    const mixed = fixture.render(runner, "width: 90px; height: 40px; background: url(tile.png); background-repeat: space repeat");
    fixture.expectColors(mixed, [...fixture.tileAt(170, 120), [121.5, 105, WHITE]], "space repeat");
});

suite.test(["background-repeat-x", "background-repeat-inline"], "cascade together as one logical property group", (runner) => {
    const at = (css) => fixture.image(runner, "background-repeat: no-repeat; " + css).colorAt(125, 105);
    Expect.color(at("background-repeat-x: repeat; background-repeat-inline: no-repeat"), WHITE, "the logical one is later");
    Expect.color(at("background-repeat-inline: no-repeat; background-repeat-x: repeat"), RED, "the physical one is later");
});

suite.test("background-size", "rounds one dimension of a percentage size and keeps the other", (runner) => {
    const page = fixture.render(runner, "background: url(tile.png); background-repeat: no-repeat round; background-size: 20% 30%");
    // 100 / 30 rounds to 3 tiles, each a third of the height.
    fixture.expectColors(page, [[110, 105, RED], [130, 105, GREEN], [110, 128, BLUE], [110, 138, RED], [145, 105, WHITE]], "20% 30%");
});

suite.test("background-size", "does not show an image with a zero dimension", (runner) => {
    for (const value of ["0px", "0 20px", "20px 0"]) {
        const page = fixture.image(runner, "background-color: red; background-size: " + value);
        fixture.expectColors(page, [[105, 105, RED], [150, 150, RED]], value);
    }
});

suite.test("background-size", "sizes vector images by what they have of a natural size and ratio", (runner) => {
    const svg = (attributes) => "<svg xmlns=\"http://www.w3.org/2000/svg\" " + attributes + "><rect width=\"100%\" height=\"100%\" fill=\"#ff0000\"/></svg>";
    const at = (attributes, size) => runner.render({
        xml: "<r><a/></r>", files: { "v.svg": svg(attributes) },
        css: "a { display: block; width: 200px; height: 100px; margin: 100px 0 0 100px; background: url(v.svg) no-repeat;"
            + " background-size: " + size + " }"
    }).page();
    fixture.expectColors(at("viewBox=\"0 0 10 10\"", "auto"), [[195, 195, RED], [205, 150, WHITE]], "a ratio alone is contained");
    fixture.expectColors(at("viewBox=\"0 0 10 10\"", "50px auto"), [[145, 145, RED], [155, 105, WHITE], [105, 155, WHITE]], "auto by the ratio");
    fixture.expectColors(at("width=\"40\"", "auto"), [[135, 195, RED], [145, 150, WHITE]], "a width alone is 100% high");
});

suite.test("background-attachment", "fixed ignores background-origin", (runner) => {
    const page = fixture.render(runner, "margin: 0; padding: 10px; background: url(tile.png) no-repeat fixed; background-origin: content-box");
    fixture.expectColors(page, fixture.tileAt(0, 0), "positioned on the page");
});

suite.test("background-position", "takes the three and four value forms of the specification examples", (runner) => {
    const at = (value) => fixture.image(runner, "background-repeat: no-repeat; background-position: " + value);
    for (const [value, x, y] of [
        ["left 10px top 15px", 110, 115], ["left top", 100, 100], ["10px 15px", 110, 115], ["left 15px", 100, 115], ["10px top", 110, 100],
        ["left top 15px", 100, 115], ["left 10px top", 110, 100], ["center top 10px", 190, 110], ["bottom 10px center", 190, 170],
        ["right 10px center", 270, 140]
    ]) {
        fixture.expectColors(at(value), fixture.tileAt(x, y), value);
    }
    for (const value of ["center 10px top", "50% left", "left 10px right 5px", "top 1px bottom 2px"]) {
        fixture.expectColors(at("right top; background-position: " + value), fixture.tileAt(280, 100), "invalid " + value);
    }
    fixture.expectColors(at("left -10px top 0"), [[105, 105, GREEN], [115, 105, WHITE]], "negative offsets go outward");
});

suite.test("background-position", "resets the longhands set before it", (runner) => {
    const page = fixture.image(runner, "background-repeat: no-repeat; background-position-x: 30px; background-position: left top");
    fixture.expectColors(page, fixture.tileAt(100, 100), "reset");
});

suite.test(["background-position-x", "background-position-y"], "take the flow relative keywords of their physical axis", (runner) => {
    const at = (css) => fixture.image(runner, "background-repeat: no-repeat; " + css);
    fixture.expectColors(at("background-position-x: x-start"), fixture.tileAt(100, 100), "x-start");
    fixture.expectColors(at("background-position-x: x-end"), fixture.tileAt(280, 100), "x-end");
    fixture.expectColors(at("background-position-x: x-end 10px"), fixture.tileAt(270, 100), "x-end with an offset");
    fixture.expectColors(at("direction: rtl; background-position-x: x-start"), fixture.tileAt(280, 100), "rtl x-start");
    fixture.expectColors(at("background-position-y: y-start"), fixture.tileAt(100, 100), "y-start");
    fixture.expectColors(at("background-position-y: y-end"), fixture.tileAt(100, 180), "y-end");
    fixture.expectColors(at("background-position: right top; background-position-x: top"), fixture.tileAt(280, 100), "vertical keyword");
});

suite.test(["background-position-inline", "background-position-block"], "follow the direction and writing mode", (runner) => {
    const at = (css) => fixture.image(runner, "background-repeat: no-repeat; " + css);
    fixture.expectColors(at("direction: rtl; background-position-inline: start"), fixture.tileAt(280, 100), "rtl start");
    fixture.expectColors(at("direction: rtl; background-position-inline: 30px"), fixture.tileAt(250, 100), "rtl offset from the start");
    fixture.expectColors(at("background-position-block: end"), fixture.tileAt(100, 180), "horizontal block end");
    const vertical = "writing-mode: vertical-rl; ";
    fixture.expectColors(at(vertical + "background-position-block: start"), fixture.tileAt(280, 100), "vertical block start");
    fixture.expectColors(at(vertical + "background-position: left top; background-position-inline: end"), fixture.tileAt(100, 180), "vertical inline end");
    fixture.expectColors(at("background-position: right top; background-position-inline: left"), fixture.tileAt(280, 100), "physical keyword");
});

suite.test("background-clip", "stays below the border and refuses a visual box with text or border-area", (runner) => {
    const bordered = fixture.render(runner, "border: 10px solid blue; background: red border-box");
    fixture.expectColors(bordered, [[105, 150, BLUE], [150, 150, RED]], "behind the border");
    for (const value of ["padding-box text", "content-box border-area"]) {
        const page = fixture.render(runner, "padding: 10px; border: 10px solid transparent; background-color: red; background-clip: " + value);
        Expect.box(page.box(RED), { x: 100, y: 100, width: 240, height: 140 }, value);
    }
});

suite.test("background-clip", "text takes floated and in flow descendants and not absolutely positioned ones", (runner) => {
    const at = (child) => runner.render({ xml: "<r><a><b>IIII</b></a></r>", css: "a { display: block; width: 300px; height: 100px; font-size: 80px;"
        + " line-height: 100px; color: transparent; background: red; background-clip: text } b { text-decoration-line: line-through;"
        + " text-decoration-thickness: 40px; " + child + " }" }).page();
    for (const child of ["display: inline", "float: left"]) {
        fixture.expectSeen(at(child), [[12, 60, RED], [280, 15, WHITE]], child);
    }
    Expect.color(at("position: absolute; left: 0; top: 0").seenAt(12, 60), WHITE, "absolutely positioned");
});

suite.test("background-clip", "text includes the emphasis marks", (runner) => {
    const above = (css) => {
        const page = runner.render({ xml: "<r><a>IIII</a></r>", css: "a { display: block; width: 300px; font-size: 80px; line-height: 200px;"
            + " color: transparent; background: red; background-clip: text; " + css + " }" }).page();
        let count = 0;
        for (let x = 0; x < 200; x += 3) {
            for (let y = 3; y < 48; y += 3) {
                const color = page.seenAt(x, y);
                count += color[1] < 0.5 ? 1 : 0;
            }
        }
        return count;
    };
    assert.equal(above(""), 0, "nothing above the glyphs");
    assert.ok(above("text-emphasis: filled circle") > 0, "marks");
});

suite.test("background", "takes its parts in any order and resets every longhand", (runner) => {
    const mixed = fixture.render(runner, "background: blue no-repeat right top url(tile.png)");
    fixture.expectColors(mixed, [...fixture.tileAt(280, 100), [150, 150, BLUE]], "any order");
    const boxes = "padding: 10px; border: 10px solid transparent; ";
    const clip = fixture.render(runner, boxes + "background-clip: content-box; background: red");
    Expect.box(clip.box(RED), { x: 100, y: 100, width: 240, height: 140 }, "clip reset");
    const image = fixture.render(runner, boxes + "background-origin: content-box; background-size: 60px; background-position: right bottom;"
        + " background-attachment: fixed; background: url(tile.png) no-repeat");
    fixture.expectColors(image, fixture.tileAt(110, 110), "origin, size, position and attachment reset");
    const padded = fixture.render(runner, boxes + "background: padding-box url(tile.png) no-repeat white");
    fixture.expectColors(padded, [...fixture.tileAt(110, 110), [105, 105, WHITE]], "one box before the image");
});

suite.test("background-image", "gives three layers whose shorter lists repeat", (runner) => {
    const page = fixture.render(runner, "padding: 10px; border: 10px solid transparent; background-image: url(tile.png), url(tile.png), url(tile.png);"
        + " background-position: left top, right top, left bottom, right bottom; background-origin: border-box, content-box;"
        + " background-repeat: no-repeat");
    // The third layer takes the first origin again, and the fourth position is not used.
    fixture.expectColors(page, [...fixture.tileAt(100, 100), ...fixture.tileAt(300, 120), ...fixture.tileAt(100, 220), [325, 225, WHITE]], "lists");
});

suite.test("background", "of a root that generates no box leaves the canvas transparent", (runner) => {
    const page = runner.render({ xml: "<r><a/></r>", css: "r { display: none; background: red }" }).page();
    assert.equal(page.fills(RED).length, 0, "nothing painted");
});

suite.test("background", "of the root is painted once, on the canvas", (runner) => {
    const page = runner.render({ xml: "<r><a/></r>", css: "r { background: rgba(255, 0, 0, 0.5) } a { display: block; height: 10px }" }).page();
    assert.equal(page.fills(RED).length, 1, "one fill");
});

suite.test("background", "of an XHTML body goes to the canvas when the root has none", (runner) => {
    const xml = "<html xmlns=\"http://www.w3.org/1999/xhtml\"><body/></html>";
    const base = "html, body { display: block } body { height: 50px; background: red } ";
    const at = (css, source = xml) => runner.render({ xml: source, css: base + css }).page();
    Expect.color(at("").colorAt(200, 500), RED, "propagated");
    const own = at("html { background: blue }");
    fixture.expectColors(own, [[200, 500, BLUE], [200, 25, RED]], "the root has its own");
    Expect.color(at("body { contain: paint }").colorAt(200, 500), WHITE, "containment");
    Expect.color(at("", "<html><body/></html>").colorAt(200, 500), WHITE, "not XHTML elements");
});
