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

const PNG = new PngWriter();
const FILES = {
    "tile.png": PNG.quadrants(20, [[255, 0, 0], [0, 255, 0], [0, 0, 255], [128, 128, 128]]),
    "red.png": PNG.solid(20, 20, [255, 0, 0]),
    "green.png": PNG.solid(20, 20, [0, 255, 0]),
    "bar.png": PNG.solid(6, 20, [255, 0, 0])
};
const SPACED = "padding: 10px; border: 10px solid transparent; ";

class Backgrounds {
    render(runner, css, extra = "", files = {}) {
        return runner.render({
            xml: "<r><a/></r>", files: { ...FILES, ...files },
            css: "a { display: block; width: 200px; height: 100px; margin: 100px 0 0 100px; " + css + " } " + extra
        }).page();
    }

    colors(page, points, message) {
        for (const [x, y, color] of points) {
            Expect.color(page.colorAt(x, y), color, message + " at " + x + "," + y);
        }
    }

    tile(x, y, size = 20) {
        const near = size / 4;
        const far = near * 3;
        return [[x + near, y + near, RED], [x + far, y + near, GREEN], [x + near, y + far, BLUE], [x + far, y + far, GRAY]];
    }

    same(first, second, message) {
        for (let x = 91; x < 360; x += 13) {
            for (let y = 91; y < 260; y += 13) {
                assert.deepEqual(first.colorAt(x, y), second.colorAt(x, y), message + " at " + x + "," + y);
            }
        }
    }

    svg(attributes) {
        return "<svg xmlns=\"http://www.w3.org/2000/svg\" " + attributes + "><rect width=\"100%\" height=\"100%\" fill=\"#ff0000\"/></svg>";
    }
}

const suite = new SpecSuite("css-backgrounds-4-images");
const fixture = new Backgrounds();

suite.test("background-image", "applies to the first letter", (runner) => {
    const page = runner.render({
        xml: "<r><a>MM</a></r>", files: FILES,
        css: "a { display: block; margin-left: 20px; line-height: 100px } a::first-letter { background-image: url(red.png) }"
    }).page();
    fixture.colors(page, [[26, 50, RED], [40, 50, WHITE]], "image");
});

suite.test("background-image", "applies to the first line", (runner) => {
    const page = runner.render({
        xml: "<r><a>aaaa bbbb</a></r>", files: FILES,
        css: "a { display: block; width: 60px; line-height: 60px } a::first-line { background-image: url(red.png) }"
    }).page();
    fixture.colors(page, [[2, 30, RED], [46, 30, RED], [55, 30, WHITE], [2, 90, WHITE]], "image");
});

suite.test("background", "is not inherited and takes the CSS wide keywords", (runner) => {
    const nested = (css) => runner.render({
        xml: "<r><p><a/></p></r>", files: FILES,
        css: "p { display: contents; background: url(tile.png) right bottom / 40px no-repeat content-box border-box blue }"
            + " a { display: block; width: 200px; height: 100px; margin: 100px 0 0 100px; padding: 10px; " + css + " }"
    }).page();
    const plain = nested("");
    assert.equal(plain.images().length, 0, "image not inherited");
    fixture.colors(plain, [[105, 105, WHITE]], "color not inherited");
    fixture.colors(nested("background: inherit"), [...fixture.tile(270, 170, 40), [105, 105, BLUE], [150, 150, BLUE]], "inherit");
    for (const value of ["initial", "unset"]) {
        Expect.color(nested("background: red; background: " + value).colorAt(105, 105), WHITE, value);
    }
});

for (const [property, value, points] of [
    ["background-color", BLUE, [[150, 150, BLUE]]],
    ["background-image", "url(tile.png)", [[105, 105, RED], [125, 105, RED]]],
    ["background-repeat", "no-repeat", [[105, 105, RED], [125, 105, WHITE]]],
    ["background-position", "10px 0", [[105, 105, GREEN], [115, 105, RED]]],
    ["background-size", "40px", [[115, 115, RED], [125, 105, GREEN]]],
    ["background-origin", "content-box", [[105, 105, GRAY], [115, 115, RED]]],
    ["background-clip", "content-box", [[105, 105, WHITE], [115, 115, GRAY]]],
    ["background-attachment", "fixed", [[105, 105, WHITE], [115, 115, WHITE]]]
]) {
    suite.test(property, "is not inherited, and inherit takes the value of the parent", (runner) => {
        const page = (own) => runner.render({
            xml: "<r><p><a/></p></r>", files: FILES,
            css: "p { display: contents; " + property + ": " + value + " } a { display: block; width: 200px; height: 100px;"
                + " margin: 100px 0 0 100px; padding: 10px; " + own + " }"
        }).page();
        // A fixed image that is not tiled stays in the corner of the page, away from the box.
        const image = property === "background-image" || property === "background-color" ? "" : "background-image: url(tile.png); "
            + (property === "background-attachment" ? "background-repeat: no-repeat; " : "");
        fixture.colors(page(image + property + ": inherit"), points, "inherit");
        const initial = page(image + property + ": initial");
        fixture.same(page(image), initial, "not inherited");
        fixture.same(page(image + property + ": unset"), initial, "unset");
    });
}

suite.test(["background-size", "background-repeat", "background-clip"], "are matched to the layers from the first value", (runner) => {
    const sizes = fixture.render(runner, "background-image: url(tile.png), url(tile.png); background-position: left top, right top;"
        + " background-size: 40px, 60px, 10px; background-repeat: no-repeat");
    fixture.colors(sizes, [...fixture.tile(100, 100, 40), ...fixture.tile(240, 100, 60)], "sizes");
    const repeats = fixture.render(runner, "background-image: url(tile.png), url(tile.png); background-repeat: repeat-x, repeat-y");
    fixture.colors(repeats, [...fixture.tile(280, 100), ...fixture.tile(100, 180), [125, 125, WHITE]], "repetitions");
    const clips = fixture.render(runner, SPACED + "background-image: url(green.png), url(red.png); background-clip: content-box, border-box");
    fixture.colors(clips, [[105, 105, RED], [115, 115, RED], [150, 150, GREEN], [335, 235, RED]], "clips");
});

suite.test(["background-position", "background-origin"], "fill in missing values and drop excess ones as in the example", (runner) => {
    const images = "background-image: url(tile.png), url(tile.png), url(tile.png); ";
    const short = fixture.render(runner, SPACED + images + "background-position: center center, 20% 80%, top left, bottom right;"
        + " background-origin: border-box, content-box; background-repeat: no-repeat");
    const full = fixture.render(runner, SPACED + images + "background-position: center center, 20% 80%, top left;"
        + " background-origin: border-box, content-box, border-box; background-repeat: no-repeat, no-repeat, no-repeat");
    // The border box is 240x140 at 100,100 and the content box 200x100 at 120,120.
    fixture.colors(short, [...fixture.tile(210, 160), ...fixture.tile(156, 184), ...fixture.tile(100, 100), [325, 225, WHITE]], "short lists");
    fixture.same(short, full, "same as the full lists");
});

suite.test("background-image", "an empty image or one in an unknown format is a layer that draws nothing", (runner) => {
    const files = { "empty.svg": fixture.svg("width=\"0\" height=\"0\""), "text.xyz": "this is not an image" };
    for (const image of ["url(empty.svg)", "url(text.xyz)"]) {
        const under = fixture.render(runner, "background-image: " + image + ", url(tile.png); background-repeat: no-repeat;"
            + " background-position: left top, right top", "", files);
        fixture.colors(under, [...fixture.tile(280, 100), [105, 105, WHITE]], image + " takes the first position");
        const clipped = fixture.render(runner, SPACED + "background-color: red; background-image: none, " + image
            + "; background-clip: border-box, content-box", "", files);
        Expect.box(clipped.box(RED), { x: 120, y: 120, width: 200, height: 100 }, image + " is the bottom layer");
    }
});

suite.test("background-image", "takes a gradient as in the example", (runner) => {
    const page = fixture.render(runner, "background-image: radial-gradient(at bottom right, blue, red)");
    Expect.color(page.colorAt(299.5, 199.5), BLUE, "centre at the bottom right", 0.03);
    Expect.color(page.colorAt(100.5, 100.5), RED, "farthest corner", 0.03);
});

suite.test("background-repeat", "space alone works in both axes and leaves equal gaps", (runner) => {
    // Four tiles across leave 10px in three gaps, and two tiles down leave one gap of 10px.
    const page = fixture.render(runner, "width: 90px; height: 50px; background: url(tile.png); background-repeat: space");
    fixture.colors(page, [...fixture.tile(100, 100), ...fixture.tile(123.33, 100), ...fixture.tile(170, 130), [121.5, 105, WHITE],
        [105, 125, WHITE]], "space");
});

suite.test("background-repeat", "space continues its pattern outside the positioning area", (runner) => {
    const page = fixture.render(runner, "width: 90px; height: 50px; border: 30px solid transparent; background: url(tile.png);"
        + " background-repeat: space");
    fixture.colors(page, [...fixture.tile(130, 130), ...fixture.tile(106.67, 130), ...fixture.tile(130, 100), ...fixture.tile(223.33, 130),
        [128.3, 135, WHITE], [135, 125, WHITE]], "pattern in the border");
});

suite.test("background-repeat", "round alone rescales both axes, up or down", (runner) => {
    // 114 / 20 rounds to 6 tiles of 19px and 46 / 20 to 2 tiles of 23px.
    const css = "width: 114px; height: 46px; background: url(tile.png); background-repeat: round";
    fixture.colors(fixture.render(runner, css), [[104, 105, RED], [114, 105, GREEN], [199, 105, RED], [209, 105, GREEN], [104, 119, BLUE],
        [104, 128, RED]], "round");
    fixture.colors(fixture.render(runner, css + "; border: 10px solid transparent"), [[114, 115, RED], [105, 115, GREEN], [115, 105, BLUE],
        [105, 105, GRAY]], "pattern in the border");
});

suite.test("background-repeat", "tiles the whole area in every direction from the position", (runner) => {
    const page = fixture.render(runner, "background: url(tile.png) center");
    fixture.colors(page, [...fixture.tile(190, 140), [105, 105, GREEN], [255, 105, RED], [295, 195, BLUE]], "center");
});

suite.test("background-repeat", "repeat-y makes one centred vertical band as in the example", (runner) => {
    const page = fixture.render(runner, "background: white url(tile.png); background-repeat: repeat-y; background-position: center");
    fixture.colors(page, [...fixture.tile(190, 100), ...fixture.tile(190, 180), [185, 150, WHITE], [215, 150, WHITE]], "band");
});

suite.test("background-repeat", "takes repeat-x and repeat-y alone and at most two keywords", (runner) => {
    for (const value of ["repeat-x repeat", "repeat repeat-y", "repeat-x repeat-y", "repeat repeat repeat", "none", "repeat,"]) {
        const page = fixture.render(runner, "background-image: url(tile.png); background-repeat: no-repeat; background-repeat: " + value);
        fixture.colors(page, [[105, 105, RED], [125, 105, WHITE], [105, 125, WHITE]], "invalid " + value);
    }
});

suite.test("background-attachment", "a fixed image shows only inside the painting area", (runner) => {
    const single = fixture.render(runner, "background: url(tile.png) no-repeat fixed");
    fixture.colors(single, [[5, 5, WHITE], [105, 105, WHITE]], "invisible when it is not tiled");
    const band = fixture.render(runner, "margin: 110px 0 0 10px; background: url(tile.png); background-repeat: repeat-y; background-attachment: fixed");
    fixture.colors(band, [[5, 125, WHITE], [15, 115, GRAY], [15, 125, GREEN], [25, 125, WHITE]], "vertical band of the example");
});

suite.test("background-attachment", "fixed positions refer to the page as in the example of the lower right corner", (runner) => {
    const page = fixture.render(runner, "width: 400px; height: 600px; margin: 0; padding: 0; background-image: url(tile.png);"
        + " background-attachment: fixed; background-position: 100% 100%; background-repeat: no-repeat");
    fixture.colors(page, [...fixture.tile(380, 580), [370, 590, WHITE]], "corner of the page");
});

suite.test("background-attachment", "invalid values are ignored and every layer can be fixed", (runner) => {
    for (const value of ["static", "fixed scroll"]) {
        const page = fixture.render(runner, "margin: 110px 0 0 110px; background-image: url(tile.png); background-attachment: fixed;"
            + " background-attachment: " + value);
        fixture.colors(page, [[125, 125, RED], [115, 115, GRAY]], "invalid " + value);
    }
    const layers = fixture.render(runner, "margin: 110px 0 0 110px; background: gray; background: url(tile.png) fixed no-repeat 120px 120px,"
        + " white url(green.png) fixed");
    fixture.colors(layers, [...fixture.tile(120, 120), [115, 115, GREEN]], "two fixed layers");
});

suite.test("background-attachment", "local follows the scrollable overflow area of a scroll container", (runner) => {
    const at = (value, position) => runner.render({
        xml: "<r><a><b/></a></r>", files: FILES,
        css: "a { display: block; width: 200px; height: 100px; margin: 100px 0 0 100px; overflow: hidden;"
            + " background: url(tile.png) " + position + " no-repeat " + value + " } b { display: block; height: 300px }"
    }).page();
    fixture.colors(at("scroll", "left bottom"), fixture.tile(100, 180), "scroll is attached to the box");
    fixture.colors(at("local", "left bottom"), [[105, 185, WHITE], [115, 195, WHITE]], "the bottom of the contents is clipped");
    fixture.colors(at("local", "left top"), fixture.tile(100, 100), "the top of the contents");
    // A quarter of the 280px that the image leaves free in the contents is 70px.
    fixture.colors(at("local", "left 25%"), fixture.tile(100, 170), "percentage of the contents");
});

suite.test("background-position", "places a percentage of the image at the same percentage of the area", (runner) => {
    const at = (css) => fixture.render(runner, "background: url(tile.png) no-repeat; " + css);
    fixture.colors(at("background-position: 75% 50%"), fixture.tile(235, 140), "75% 50%");
    fixture.colors(at("background-position: 0% 0%"), fixture.tile(100, 100), "0% 0%");
    fixture.colors(at("background-position: 100% 100%"), fixture.tile(280, 180), "100% 100%");
    fixture.colors(at("background-size: 40px; background-position: 75% 50%"), fixture.tile(220, 130, 40), "of the size given by background-size");
    fixture.colors(at("background-position: -10% 0"), [[101, 105, GREEN], [103, 105, WHITE]], "below zero");
    // An image 100px wider than the area gives a negative space to take the percentage of.
    fixture.colors(at("background-size: 300px 100px; background-position: 100% 0"), [[145, 110, RED], [155, 110, GREEN]], "wider than the area");
});

suite.test("background-position", "takes absolute and font relative lengths as in the examples", (runner) => {
    const at = (value) => fixture.render(runner, "background: url(tile.png) no-repeat; background-position: " + value);
    fixture.colors(at("2cm 1cm"), fixture.tile(100 + 192 / 2.54, 100 + 96 / 2.54), "2cm 1cm");
    fixture.colors(at("right 3em bottom 10px"), fixture.tile(220, 170), "right 3em bottom 10px");
    fixture.colors(at("bottom 10px right 20px"), fixture.tile(260, 170), "bottom 10px right 20px");
});

suite.test("background-position", "takes the keywords of the shorthand examples", (runner) => {
    for (const [value, x, y] of [["right top", 280, 100], ["top center", 190, 100], ["center", 190, 140], ["bottom", 190, 180], ["center left", 100, 140]]) {
        fixture.colors(fixture.render(runner, "background: url(tile.png) no-repeat " + value), fixture.tile(x, y), value);
    }
});

suite.test("background-position", "needs a keyword before each offset of three or four values", (runner) => {
    for (const value of ["10px 20px left", "left 10px 20px", "1px 2px 3px", "center left 10px top", "left 1px top 2px 3px", "top 10px 20%"]) {
        const page = fixture.render(runner, "background: url(tile.png) no-repeat right top; background-position: " + value);
        fixture.colors(page, fixture.tile(280, 100), "invalid " + value);
    }
});

suite.test("background-clip", "clips the images, cutting those positioned from a larger box", (runner) => {
    const page = fixture.render(runner, "border: 10px solid transparent; background: url(tile.png) no-repeat; background-origin: border-box;"
        + " background-clip: padding-box");
    fixture.colors(page, [[105, 105, WHITE], [115, 105, WHITE], [105, 115, WHITE], [115, 115, GRAY]], "top and left edges cut");
    const tiled = fixture.render(runner, SPACED + "background: url(red.png); background-clip: content-box");
    fixture.colors(tiled, [[115, 150, WHITE], [121, 150, RED], [319, 219, RED], [325, 150, WHITE]], "content box");
});

suite.test("background-origin", "of an inline box on two lines follows box-decoration-break", (runner) => {
    const at = (mode, position) => runner.render({
        xml: "<r><p><a>aaaa bbbb</a></p></r>", files: FILES,
        css: "p { display: block; position: absolute; left: 100px; top: 100px; width: 60px } a { background: url(bar.png) no-repeat " + position
            + "; box-decoration-break: " + mode + " }"
    }).page();
    fixture.colors(at("slice", "left center"), [[103, 110, RED], [103, 130, WHITE]], "slice, left");
    fixture.colors(at("slice", "right center"), [[145, 110, WHITE], [145, 130, RED]], "slice, right");
    fixture.colors(at("clone", "left center"), [[103, 110, RED], [103, 130, RED]], "clone, left");
});

suite.test("background-origin", "of a block on two pages follows box-decoration-break", (runner) => {
    const at = (mode) => runner.render({
        xml: "<r><a/></r>", files: FILES,
        css: "a { display: block; width: 200px; height: 900px; margin-left: 100px; background: url(tile.png) left bottom no-repeat;"
            + " box-decoration-break: " + mode + " }"
    });
    const sliced = at("slice");
    fixture.colors(sliced.page(1), [[105, 585, WHITE]], "slice, first page");
    fixture.colors(sliced.page(2), fixture.tile(100, 280), "slice, second page");
    const cloned = at("clone");
    fixture.colors(cloned.page(1), fixture.tile(100, 580), "clone, first page");
    fixture.colors(cloned.page(2), fixture.tile(100, 280), "clone, second page");
});

suite.test("background-size", "contain and cover follow the positioning area, whole when the image has no ratio", (runner) => {
    const tall = (value) => fixture.render(runner, "width: 60px; background: url(tile.png) no-repeat; background-size: " + value);
    fixture.colors(tall("contain"), [...fixture.tile(100, 100, 60), [130, 165, WHITE]], "contain in a tall box");
    fixture.colors(tall("cover"), [[110, 110, RED], [155, 110, GREEN], [110, 190, BLUE], [165, 110, WHITE]], "cover in a tall box");
    const origin = fixture.render(runner, SPACED + "background: url(tile.png) no-repeat content-box border-box; background-size: contain");
    fixture.colors(origin, [...fixture.tile(120, 120, 100), [225, 170, WHITE]], "contain in the content box");
    for (const value of ["contain", "cover"]) {
        const page = fixture.render(runner, "background: linear-gradient(red, red) no-repeat; background-size: " + value);
        fixture.colors(page, [[102, 102, RED], [298, 198, RED]], value + " without a ratio");
    }
});

suite.test("background-size", "resolves auto by the ratio, then the natural size, then 100%", (runner) => {
    const at = (attributes, size) => fixture.render(runner, "background: url(v.svg) no-repeat; background-size: " + size, "",
        { "v.svg": fixture.svg(attributes) });
    fixture.colors(at("width=\"40\"", "auto 30px"), [[135, 125, RED], [145, 125, WHITE], [135, 135, WHITE]], "natural width");
    fixture.colors(at("height=\"40\"", "30px auto"), [[125, 135, RED], [125, 145, WHITE], [135, 135, WHITE]], "natural height");
    fixture.colors(at("width=\"40\"", "30px auto"), [[125, 195, RED], [135, 150, WHITE]], "no natural height is 100%");
    fixture.colors(at("height=\"40\"", "auto"), [[295, 135, RED], [150, 145, WHITE]], "a height alone is 100% wide");
    fixture.colors(at("width=\"40\" viewBox=\"0 0 10 20\"", "auto"), [[135, 175, RED], [145, 150, WHITE], [135, 185, WHITE]], "a width and a ratio");
});

suite.test("background-size", "stretches, halves and fixes the image as in the examples", (runner) => {
    const stretched = fixture.render(runner, "padding: 10px; background-image: url(tile.png); background-repeat: no-repeat;"
        + " background-size: 100% 100%; background-origin: content-box");
    fixture.colors(stretched, [[115, 115, RED], [305, 115, GREEN], [115, 205, BLUE], [305, 205, GRAY], [105, 105, WHITE]], "100% 100%");
    // The border box is 220px wide, so each copy is 110px square.
    const halves = fixture.render(runner, "border: 10px solid transparent; background-image: url(tile.png); background-size: 50% auto;"
        + " background-origin: border-box");
    fixture.colors(halves, [...fixture.tile(100, 100, 110), ...fixture.tile(210, 100, 110), [105, 215, RED]], "50% auto");
    const fixed = fixture.render(runner, "background-size: 15px 15px; background-image: url(tile.png)");
    fixture.colors(fixed, [...fixture.tile(100, 100, 15), ...fixture.tile(115, 115, 15)], "15px 15px");
    const natural = fixture.render(runner, "background-size: auto; background-image: url(tile.png)");
    fixture.colors(natural, fixture.tile(120, 120), "auto");
});

suite.test("background-size", "keeps or rounds a width of 3em as in the examples", (runner) => {
    const at = (repeat, size) => fixture.render(runner, "background-image: url(tile.png); background-repeat: " + repeat + "; background-size: " + size);
    fixture.colors(at("repeat", "3em"), [...fixture.tile(100, 100, 60), ...fixture.tile(160, 100, 60)], "3em");
    // 200 / 60 rounds to 3 tiles of 66.67px, and the height follows the ratio.
    fixture.colors(at("round repeat", "3em auto"), [...fixture.tile(100, 100, 200 / 3), [170, 110, RED], [110, 160, BLUE], [110, 170, RED]],
        "round repeat");
    // 100 / 60 rounds to 2 tiles of 50px, and the width stays as given.
    fixture.colors(at("repeat round", "3em auto"), [[110, 110, RED], [140, 110, GREEN], [165, 110, RED], [110, 130, BLUE], [110, 155, RED]],
        "repeat round");
});

suite.test("background-size", "rounds an auto width by itself or restores the ratio", (runner) => {
    const at = (repeat) => fixture.render(runner, "background-image: url(tile.png); background-repeat: " + repeat + "; background-size: auto 30px");
    // Rounding both axes gives 7 tiles of 28.57px across and 3 of 33.33px down.
    fixture.colors(at("round"), [[107, 108, RED], [121, 108, GREEN], [135, 108, RED], [107, 125, BLUE], [107, 140, RED]], "both rounded");
    fixture.colors(at("no-repeat round"), [[108, 108, RED], [131.5, 108, GREEN], [135, 108, WHITE], [108, 140, RED]], "width by the ratio");
});

suite.test("background-size", "takes one or two sizes, or one keyword", (runner) => {
    for (const value of ["cover 10px", "contain cover", "10px -5px", "-10%", "auto auto auto", "none"]) {
        const page = fixture.render(runner, "background: url(tile.png) no-repeat; background-size: 40px; background-size: " + value);
        fixture.colors(page, [...fixture.tile(100, 100, 40), [145, 105, WHITE]], "invalid " + value);
    }
});

suite.test("background", "the color and chess examples equal their longhands", (runner) => {
    const color = fixture.render(runner, SPACED + "background: red");
    fixture.colors(color, [[105, 105, RED], [335, 235, RED]], "red");
    const css = SPACED + "font-size: 20px; ";
    const short = fixture.render(runner, css + "background: url(tile.png) 40% / 10em gray round fixed border-box");
    const long = fixture.render(runner, css + "background-color: gray; background-position: 40% 50%; background-size: 10em auto; background-repeat: round;"
        + " background-clip: border-box; background-origin: border-box; background-attachment: fixed; background-image: url(tile.png)");
    // Tiles of 200px fit the page exactly; 40% of the 200px left puts their edge at 80px.
    fixture.colors(short, [[105, 105, BLUE], [205, 105, GRAY], [250, 205, GREEN], [285, 205, RED]], "chess");
    fixture.same(short, long, "chess longhands");
});

suite.test("background", "the scaled and centred examples equal their longhands", (runner) => {
    const scaled = fixture.render(runner, "height: 300px; background: #CCC url(tile.png) top left / 100% auto no-repeat");
    fixture.colors(scaled, [...fixture.tile(100, 100, 200), [105, 350, "#cccccc"]], "full width");
    const short = fixture.render(runner, SPACED + "background: padding-box url(tile.png) white center");
    const long = fixture.render(runner, SPACED + "background-color: white; background-image: url(tile.png); background-repeat: repeat;"
        + " background-attachment: scroll; background-position: center; background-clip: padding-box; background-origin: padding-box;"
        + " background-size: auto auto");
    // The padding box is 220x120 at 110,110, so its centred tile is at 210,160.
    fixture.colors(short, [...fixture.tile(210, 160), [105, 150, WHITE]], "centred");
    fixture.same(short, long, "centred longhands");
});

suite.test("background", "the example of three layers equals its longhands", (runner) => {
    const short = fixture.render(runner, SPACED + "background: url(tile.png) top left no-repeat, url(bar.png) center / 100% 20% no-repeat,"
        + " url(green.png) white");
    const long = fixture.render(runner, SPACED + "background-image: url(tile.png), url(bar.png), url(green.png);"
        + " background-position: top left, center, top left; background-repeat: no-repeat, no-repeat, repeat;"
        + " background-clip: border-box, border-box, border-box; background-origin: padding-box, padding-box, padding-box;"
        + " background-size: auto auto, 100% 20%, auto auto; background-attachment: scroll, scroll, scroll; background-color: white");
    // The second image is 24px high in the middle of the 120px padding box.
    fixture.colors(short, [...fixture.tile(110, 110), [150, 170, RED], [150, 150, GREEN], [105, 105, GREEN]], "layers");
    fixture.same(short, long, "longhands");
});

suite.test("background", "sets the clip of the color by the last layer and resets the color", (runner) => {
    const last = fixture.render(runner, SPACED + "background: none border-box, none content-box red");
    Expect.box(last.box(RED), { x: 120, y: 120, width: 200, height: 100 }, "last layer");
    const apart = fixture.render(runner, SPACED + "background: content-box red no-repeat padding-box url(tile.png) right top");
    Expect.box(apart.box(RED), { x: 110, y: 110, width: 220, height: 120 }, "boxes apart from each other");
    fixture.colors(apart, [[305, 125, RED], [315, 125, GREEN]], "origin");
    const reset = fixture.render(runner, "background-color: red; background: url(tile.png) no-repeat");
    fixture.colors(reset, [...fixture.tile(100, 100), [150, 150, WHITE]], "color reset");
});

suite.test("background", "takes each component once and the size only after a position", (runner) => {
    for (const value of ["content-box padding-box border-box red", "url(tile.png) url(red.png)", "red fixed scroll", "red left / 10px 20px 30px",
        "red / 10px", "red, none", "none, red, none", "red left repeat top"]) {
        const page = fixture.render(runner, "background: blue; background: " + value);
        fixture.colors(page, [[105, 105, BLUE], [295, 195, BLUE]], "invalid " + value);
    }
});

suite.test("background", "of the root scales its images to the root box and covers every page", (runner) => {
    const sized = runner.render({
        xml: "<r><a/></r>", files: FILES,
        css: "r { margin: 30px; background: url(tile.png) no-repeat; background-size: 100% 100% } a { display: block; height: 100px }"
    }).page();
    fixture.colors(sized, [[40, 40, RED], [360, 40, GREEN], [40, 120, BLUE], [360, 120, GRAY], [5, 5, WHITE], [40, 140, WHITE]], "root box");
    const pages = runner.render({ xml: "<r><a/><a/></r>", css: "r { background: red } a { display: block; height: 50px; break-before: page }" });
    assert.equal(pages.count, 2, "pages");
    for (const number of [1, 2]) {
        Expect.color(pages.page(number).colorAt(200, 550), RED, "canvas of page " + number);
    }
});

suite.test("background", "of the root lets the paper show through and is kept with display contents", (runner) => {
    const half = runner.render({ xml: "<r><a/></r>", css: "r { background: rgba(255, 0, 0, 0.5) } a { display: block; height: 10px }" }).page();
    Expect.color(half.seenAt(200, 500), [1, 0.5, 0.5], "half transparent", 0.02);
    const contents = runner.render({ xml: "<r><a/></r>", css: "r { display: contents; background: red } a { display: block; height: 10px }" }).page();
    Expect.color(contents.colorAt(200, 500), RED, "display contents");
});

suite.test("background", "of the XHTML body follows the rules of propagation", (runner) => {
    const at = (body, css) => runner.render({
        xml: "<html xmlns=\"http://www.w3.org/1999/xhtml\"><head><title>t</title></head>" + body + "</html>", files: FILES,
        css: "html, body { display: block } head { display: none } body { height: 50px } " + css
    }).page();
    fixture.colors(at("<body/>", "body { background: url(red.png) }"), [[5, 5, RED], [395, 595, RED]], "image of the example");
    const image = at("<body/>", "html { background: url(tile.png) no-repeat right bottom } body { background: red }");
    fixture.colors(image, [[200, 25, RED], [200, 500, WHITE]], "an image on the root keeps the body background in its box");
    const hidden = at("<body/>", "body { display: none; background: red }");
    assert.equal(hidden.fills(RED).length, 0, "a body that is not displayed gives a transparent canvas");
    const two = at("<body/><body class=\"b\"/>", "body { background: red } .b { background: blue }");
    fixture.colors(two, [[200, 500, RED], [200, 75, BLUE]], "only the first body");
    const placed = at("<body/>", "html { margin: 30px } body { margin: 20px; background: url(tile.png) no-repeat }");
    fixture.colors(placed, [...fixture.tile(30, 30), [55, 55, WHITE]], "positioned as if set on the root");
    const once = at("<body/>", "body { background: rgba(255, 0, 0, 0.5) }");
    assert.equal(once.fills(RED).length, 1, "the body does not paint it again");
});
