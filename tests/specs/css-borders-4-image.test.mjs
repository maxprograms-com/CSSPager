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

import { Expect } from "../support/Expect.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const WHITE = "#ffffff";

const NINE = new PngWriter().image(30, 30, (x, y) => {
    const column = Math.floor(x / 10);
    const row = Math.floor(y / 10);
    if (column === 1 && row === 1) {
        return [0, 0, 255];
    }
    return column === 1 || row === 1 ? [0, 255, 0] : [255, 0, 0];
});

class BorderImages {
    render(runner, css, extra = "") {
        return runner.render({
            xml: "<r><a/></r>", files: { "nine.png": NINE },
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 180px; height: 80px; border: 10px solid transparent; "
                + css + " } " + extra
        }).page();
    }

    colors(page, points, message) {
        for (const [x, y, color] of points) {
            Expect.color(page.colorAt(x, y), color, message + " at " + x + "," + y);
        }
    }
}

const suite = new SpecSuite("css-borders-4-image");
const fixture = new BorderImages();
const SLICED = "border-image-source: url(nine.png); border-image-slice: 10; ";
const FRAME = [[105, 105, RED], [295, 105, RED], [105, 195, RED], [295, 195, RED], [200, 105, GREEN], [200, 195, GREEN], [105, 150, GREEN],
    [295, 150, GREEN], [200, 150, WHITE]];

suite.test("border-image-source", "replaces the border styles with the image", (runner) => {
    fixture.colors(fixture.render(runner, SLICED), FRAME, "url");
    fixture.colors(fixture.render(runner, "border-color: " + BLUE + "; " + SLICED + "border-image-source: none"), [[105, 105, BLUE]], "none");
    fixture.colors(fixture.render(runner, "border-color: " + BLUE + "; border-image-source: url(missing.png)"), [[105, 105, BLUE]],
        "an image that cannot load leaves the border styles");
    fixture.colors(fixture.render(runner, SLICED + "border-image-source: 7"), FRAME, "invalid value");
});

suite.test("border-image-slice", "cuts the image into nine regions and fill keeps the middle", (runner) => {
    const at = (value) => fixture.render(runner, "border-image-source: url(nine.png); border-image-slice: " + value);
    fixture.colors(at("10"), FRAME, "number");
    fixture.colors(at("33.3333%"), FRAME, "percentage");
    fixture.colors(at("10 fill"), [[200, 150, BLUE], [105, 105, RED]], "fill");
    fixture.colors(at("fill 10"), [[200, 150, BLUE]], "fill first");
    // §5.2: with the initial 100% the corner regions are the whole image.
    fixture.colors(at("100%"), [[105, 105, BLUE], [200, 105, WHITE]], "100%");
    for (const value of ["-1", "10px", "1 2 3 4 5"]) {
        fixture.colors(at("10; border-image-slice: " + value), FRAME, "invalid " + value);
    }
});

suite.test("border-image-width", "sizes the border image area edges", (runner) => {
    const at = (value) => fixture.render(runner, SLICED + "border-image-width: " + value);
    fixture.colors(at("1"), FRAME, "one border width");
    fixture.colors(at("2"), [[115, 115, RED], [200, 115, GREEN], [200, 125, WHITE]], "number of border widths");
    fixture.colors(at("20px"), [[115, 115, RED], [200, 115, GREEN]], "length");
    fixture.colors(at("20%"), [[135, 115, RED], [200, 115, GREEN], [200, 125, WHITE]], "percentage of the border image area");
    fixture.colors(at("auto"), FRAME, "auto takes the slice size");
    fixture.colors(at("20px 10px"), [[105, 115, RED], [115, 115, GREEN], [105, 150, GREEN], [115, 150, WHITE]], "block then inline");
    for (const value of ["-1", "1 1 1 1 1"]) {
        fixture.colors(at("20px; border-image-width: " + value), [[115, 115, RED]], "invalid " + value);
    }
});

suite.test("border-image-outset", "moves the border image area beyond the border box", (runner) => {
    const at = (value) => fixture.render(runner, SLICED + "border-image-outset: " + value);
    fixture.colors(at("0"), FRAME, "initial");
    fixture.colors(at("20px"), [[85, 85, RED], [315, 215, RED], [200, 85, GREEN], [105, 105, WHITE]], "length");
    fixture.colors(at("2"), [[85, 85, RED], [200, 85, GREEN]], "number of border widths");
    fixture.colors(at("20px 0"), [[105, 85, RED], [95, 150, WHITE]], "block only");
    fixture.colors(at("20px; border-image-outset: -1px"), [[85, 85, RED]], "negative");
    fixture.colors(at("20px; border-image-outset: 10%"), [[85, 85, RED]], "percentage");
});

suite.test("border-image-repeat", "stretch, repeat, round and space", (runner) => {
    // The top edge runs from 110 to 290: 180px for tiles of 10px.
    for (const value of ["stretch", "repeat", "round", "space", "stretch repeat", "round space"]) {
        fixture.colors(fixture.render(runner, SLICED + "border-image-repeat: " + value), [[115, 105, GREEN], [285, 105, GREEN], [105, 105, RED]], value);
    }
    const spaced = fixture.render(runner, "width: 175px; " + SLICED + "border-image-repeat: space");
    fixture.colors(spaced, [[110.1, 105, WHITE]], "space leaves gaps before the first tile");
    fixture.colors(fixture.render(runner, SLICED + "border-image-repeat: space; border-image-repeat: tile"), [[105, 105, RED]], "invalid value");
});

suite.test("border-image", "sets source, slice, width, outset and repeat, resetting the omitted ones", (runner) => {
    const at = (value) => fixture.render(runner, "border-image: " + value);
    fixture.colors(at("url(nine.png) 10"), FRAME, "source slice");
    fixture.colors(at("url(nine.png) 10 fill / 20px / 20px stretch"), [[85, 85, RED], [200, 150, BLUE]], "full form");
    fixture.colors(at("url(nine.png) 10 / / 20px"), [[85, 85, RED]], "width omitted between slashes");
    fixture.colors(at("repeat 10 url(nine.png)"), FRAME, "any order");
    fixture.colors(fixture.render(runner, "border-color: " + BLUE + "; border-image-source: url(nine.png); border-image: none"), [[105, 105, BLUE]], "none");
    const reset = fixture.render(runner, "border-image-outset: 20px; border-image: url(nine.png) 10");
    fixture.colors(reset, [[85, 85, WHITE]], "outset reset");
    fixture.colors(at("url(nine.png) 10; border-image: url(nine.png) / 2px"), FRAME, "width without slice is invalid");
});

suite.test("border-image-slice", "one to four offsets, clamping and overlapping regions", (runner) => {
    const at = (value) => fixture.render(runner, "border-color: " + BLUE + "; border-image-source: url(nine.png); border-image-slice: " + value);
    for (const value of ["10 10", "10 10 10", "10 10 10 10", "33.3333% 33.3333% 33.3333% 33.3333%"]) {
        fixture.colors(at(value), FRAME, value);
    }
    // Top and bottom of 10, left and right of 0: no corners, the edges span the whole image width.
    fixture.colors(at("10 0"), [[200, 105, GREEN], [200, 195, GREEN]], "two values are block then inline");
    // §4.2: values larger than the image are 100%.
    fixture.colors(at("500"), [[105, 105, BLUE], [200, 105, WHITE]], "larger than the image");
    // Left and right offsets cover the width: top, bottom and middle are empty, and the border style is not drawn.
    fixture.colors(at("10 15 fill"), [[105, 105, RED], [200, 105, WHITE], [200, 195, WHITE], [200, 150, WHITE]], "horizontal overlap");
    fixture.colors(at("15 10"), [[105, 150, WHITE], [295, 150, WHITE], [105, 105, RED]], "vertical overlap");
});

suite.test("border-image-slice", "percentages follow each image axis and SVG numbers are vector coordinates", (runner) => {
    const wide = new PngWriter().image(60, 30, (x, y) => x < 20 ? [255, 0, 0] : y < 10 ? [0, 255, 0] : [0, 0, 255]);
    const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"30\" height=\"30\">"
        + "<rect width=\"30\" height=\"30\" fill=\"#00ff00\"/><rect width=\"10\" height=\"10\" fill=\"#ff0000\"/></svg>";
    const render = (source, slice) => runner.render({
        xml: "<r><a/></r>", files: { "wide.png": wide, "nine.svg": svg },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 180px; height: 80px; border: 10px solid transparent; "
            + "border-image-source: url(" + source + "); border-image-slice: " + slice + " }"
    }).page();
    fixture.colors(render("wide.png", "33.3333%"), [[105, 105, RED], [200, 105, GREEN]], "width for left and right, height for top and bottom");
    fixture.colors(render("nine.svg", "10"), [[105, 105, RED], [200, 105, GREEN]], "vector");
});

suite.test("border-image-width", "three values, auto, and overlapping offsets", (runner) => {
    const at = (value, extra) => fixture.render(runner, SLICED + "border-image-width: " + value + (extra === undefined ? "" : "; " + extra));
    fixture.colors(at("20px 10px 30px"), [[105, 115, RED], [105, 175, RED], [200, 115, GREEN], [200, 175, GREEN], [200, 165, WHITE]],
        "top, inline sides, bottom");
    // §4.3: f = min(200/200, 100/160) = 0.625, so every offset shrinks to 50px and 62.5px.
    const reduced = at("80px 100px");
    fixture.colors(reduced, [[105, 105, RED], [159, 145, RED], [200, 110, GREEN], [295, 195, RED]], "overlap reduces all offsets");
    fixture.colors(reduced, [[166, 130, GREEN]], "horizontal offsets shrink too");
    fixture.colors(at("auto", "border-width: 20px"), [[105, 105, RED], [115, 115, WHITE]], "auto takes the slice size, not the border width");
    const bare = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 30 30\"><rect width=\"30\" height=\"30\" fill=\"#ff0000\"/></svg>";
    const page = runner.render({
        xml: "<r><a/></r>", files: { "bare.svg": bare },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 180px; height: 80px; border: 10px solid transparent; "
            + "border-image: url(bare.svg) 33.3333% / auto }"
    }).page();
    fixture.colors(page, [[105, 105, RED], [115, 115, WHITE]], "auto without natural size takes the border width");
});

suite.test("border-image-outset", "is ink overflow and takes one to four values", (runner) => {
    const at = (value) => fixture.render(runner, SLICED + "border-image-outset: " + value);
    fixture.colors(at("20px 30px 40px 50px"), [[55, 85, RED], [325, 235, RED]], "four values");
    fixture.colors(at("10px 20px 30px"), [[85, 95, RED], [315, 225, RED]], "three values");
    const css = "a, b { display: block; width: 100px; height: 40px } a { margin: 20px 0 0 20px; border: 5px solid transparent; "
        + SLICED + "border-image-outset: 10px } b { background: " + BLUE + " }";
    const page = runner.render({ xml: "<r><a/><b/></r>", files: { "nine.png": NINE }, css }).page();
    Expect.box(page.box(BLUE), { x: 0, y: 70, width: 100, height: 40 }, "no effect on layout");
    const clipped = runner.render({
        xml: "<r><p><a/></p></r>", files: { "nine.png": NINE },
        css: "p { display: block; position: absolute; left: 100px; top: 100px; width: 110px; height: 50px; overflow: hidden } "
            + "a { display: block; width: 90px; height: 30px; border: 10px solid transparent; " + SLICED + "border-image-outset: 10px }"
    }).page();
    fixture.colors(clipped, [[105, 105, RED], [95, 105, WHITE]], "clipped by an ancestor");
});

suite.test("border-image-repeat", "tiles are centred, rounded or spaced along each axis", (runner) => {
    // Each 10px edge tile is green with a 2px blue mark at its start along the edge.
    const marked = new PngWriter().image(30, 30, (x, y) => {
        const top = x >= 10 && x < 20 && (y < 10 || y >= 20);
        const side = y >= 10 && y < 20 && (x < 10 || x >= 20);
        if (top) {
            return x < 12 ? [0, 0, 255] : [0, 255, 0];
        }
        if (side) {
            return y < 12 ? [0, 0, 255] : [0, 255, 0];
        }
        return [255, 0, 0];
    });
    const render = (size, repeat) => runner.render({
        xml: "<r><a/></r>", files: { "marked.png": marked },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; " + size + " border: 10px solid transparent; "
            + "border-image: url(marked.png) 10 " + repeat + " }"
    }).page();
    const size = "width: 175px; height: 75px;";
    // Centred: 17.5 tiles in 175px put the middle tile at 192.5, so starts fall at 112.5 + 10n.
    fixture.colors(render(size, "repeat"), [[113.5, 105, BLUE], [117, 105, GREEN], [105, 113.5, BLUE], [105, 117, GREEN]], "repeat");
    // Rounded: 18 tiles of 9.72px across and 8 tiles of 9.375px down.
    fixture.colors(render(size, "round"), [[111, 105, BLUE], [120.7, 105, BLUE], [115, 105, GREEN], [105, 120.3, BLUE], [105, 115, GREEN]],
        "round");
    // Spaced: 17 tiles leave 5px in 18 gaps, 7 tiles leave 5px in 8 gaps.
    fixture.colors(render(size, "space"), [[110.1, 105, WHITE], [111, 105, BLUE], [105, 110.3, WHITE], [105, 111, BLUE]], "space");
    fixture.colors(render(size, "space stretch"), [[110.1, 105, WHITE], [105, 110.3, BLUE]], "first keyword horizontal, second vertical");
    fixture.colors(render("width: 8px; height: 75px;", "space stretch"), [[114, 105, WHITE], [105, 105, RED]],
        "no whole tile leaves the side empty");
});

suite.test("border-image-slice", "the middle is scaled like the edges and drawn over the background", (runner) => {
    const split = new PngWriter().image(30, 30, (x) => x >= 10 && x < 15 ? [0, 255, 0] : [255, 0, 0]);
    const render = (css) => runner.render({
        xml: "<r><a/></r>", files: { "split.png": split, "nine.png": NINE },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 180px; height: 80px; border: 10px solid transparent; "
            + "background: " + BLUE + "; " + css + " }"
    }).page();
    // The top edge scales by 2 with width 20px, so the middle tiles repeat every 20px from 120.
    fixture.colors(render("border-image: url(split.png) 10 fill / 20px repeat"), [[195, 150, GREEN], [205, 150, RED]], "fill over background");
    fixture.colors(render("border-image: url(nine.png) 10"), [[200, 150, BLUE], [200, 105, GREEN]], "no fill shows the background");
});

suite.test(["border-image", "border"], "the border shorthand resets the border image", (runner) => {
    const page = fixture.render(runner, SLICED + "border: 10px solid " + BLUE);
    fixture.colors(page, [[105, 105, BLUE], [200, 105, BLUE]], "reset");
    fixture.colors(fixture.render(runner, "border: 10px solid " + BLUE + "; " + SLICED + "border-width: 20px"), [[115, 115, RED]],
        "other border properties keep it");
    fixture.colors(fixture.render(runner, SLICED + "border: none"), [[105, 105, WHITE]], "border none");
    const repeat = fixture.render(runner, "width: 175px; border-image-repeat: space; border-image: url(nine.png) 10");
    fixture.colors(repeat, [[110.1, 105, GREEN]], "border-image resets the repeat");
    fixture.colors(fixture.render(runner, "border-image-slice: 10; border-image: url(nine.png)"), [[105, 105, BLUE]],
        "border-image resets the slice to 100%");
});

suite.test("border-image-source", "takes a gradient sized to the border image area", (runner) => {
    const page = fixture.render(runner, "border-image-source: linear-gradient(to right, " + RED + " 0 50%, " + BLUE + " 50% 100%); "
        + "border-image-slice: 10");
    fixture.colors(page, [[105, 150, RED], [295, 150, BLUE], [200, 150, WHITE]], "gradient");
});

suite.test("border-image-slice", "vector images without natural dimensions are sized to the border image area", (runner) => {
    const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"100%\" height=\"100%\" fill=\"#00ff00\"/>"
        + "<rect width=\"20\" height=\"20\" fill=\"#ff0000\"/></svg>";
    const page = runner.render({
        xml: "<r><a/></r>", files: { "open.svg": svg },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 180px; height: 80px; border: 10px solid transparent; "
            + "border-image: url(open.svg) 20 / 20px }"
    }).page();
    // The image is 200x100, so a slice of 20 fills a 20px corner at scale one.
    fixture.colors(page, [[115, 115, RED], [125, 105, GREEN], [105, 125, GREEN]], "default sizing");
});

suite.test("border-image-slice", "takes a different offset for each side", (runner) => {
    fixture.colors(fixture.render(runner, "border-image: url(nine.png) 0 10 10 10"), [[200, 105, WHITE], [200, 195, GREEN], [105, 195, RED],
        [105, 105, WHITE]], "no top slice");
});

suite.test("border-image-width", "takes four values and draws without a border style", (runner) => {
    fixture.colors(fixture.render(runner, SLICED + "border-image-width: 20px 10px 30px 40px"), [[135, 115, RED], [285, 130, WHITE],
        [295, 150, GREEN], [200, 175, GREEN], [135, 175, RED]], "four values");
    fixture.colors(fixture.render(runner, "border-style: none; " + SLICED + "border-image-width: 20px"), [[105, 105, RED], [160, 105, GREEN]],
        "border style none");
});

suite.test("border-image", "tables take a border image and internal boxes of collapsed tables do not", (runner) => {
    const render = (collapse) => runner.render({
        xml: "<r><t><tr><td/></tr></t></r>", files: { "nine.png": NINE },
        css: "t { display: table; position: absolute; left: 100px; top: 100px; border-spacing: 0; border-collapse: " + collapse + " } "
            + "tr { display: table-row } td { display: table-cell; width: 100px; height: 50px; padding: 0; border: 10px solid " + BLUE
            + "; border-image: url(nine.png) 10 }"
    }).page();
    fixture.colors(render("separate"), [[105, 105, RED], [160, 105, GREEN]], "cell of a separate table");
    Expect.color(render("collapse").colorAt(160, 102), BLUE, "cell of a collapsed table");
    const table = runner.render({
        xml: "<r><t><tr><td/></tr></t></r>", files: { "nine.png": NINE },
        css: "t { display: table; position: absolute; left: 100px; top: 100px; border-spacing: 0; border: 10px solid transparent; "
            + "border-image: url(nine.png) 10 } tr { display: table-row } td { display: table-cell; width: 100px; height: 50px; padding: 0 }"
    }).page();
    fixture.colors(table, [[105, 105, RED], [160, 105, GREEN]], "separate table");
});

suite.test("border-image", "applies to inline tables with separate borders", (runner) => {
    const page = runner.render({
        xml: "<r><t><tr><td/></tr></t></r>", files: { "nine.png": NINE },
        css: "t { display: inline-table; border-spacing: 0; border: 10px solid transparent; border-image: url(nine.png) 10 } "
            + "tr { display: table-row } td { display: table-cell; width: 100px; height: 50px; padding: 0; background: " + BLUE + " }"
    }).page();
    const cell = page.box(BLUE);
    fixture.colors(page, [[cell.x - 5, cell.y - 5, RED], [cell.x + 50, cell.y - 5, GREEN], [cell.x - 5, cell.y + 25, GREEN]], "inline table");
});

suite.test("border-image-repeat", "is not inherited and takes the CSS-wide keywords", (runner) => {
    // Seventeen tiles of 10px in 175px leave gaps when they are spaced, and one stretched tile leaves none.
    const at = (css) => fixture.render(runner, "width: 175px; " + SLICED + css, "r { border-image-repeat: space }");
    fixture.colors(at(""), [[110.1, 105, GREEN]], "not declared");
    for (const keyword of ["initial", "unset", "revert"]) {
        fixture.colors(at("border-image-repeat: space; border-image-repeat: " + keyword), [[110.1, 105, GREEN]], keyword);
    }
    fixture.colors(at("border-image-repeat: inherit"), [[110.1, 105, WHITE], [115, 105, GREEN]], "inherit");
});

suite.test("border-image-repeat", "takes at most two keywords", (runner) => {
    for (const value of ["stretch stretch stretch", "stretch, stretch", "stretch 1", "none"]) {
        const page = fixture.render(runner, "width: 175px; " + SLICED + "border-image-repeat: space; border-image-repeat: " + value);
        fixture.colors(page, [[110.1, 105, WHITE], [115, 105, GREEN]], "invalid " + value);
    }
});

suite.test("border-image-source", "takes every kind of image", (runner) => {
    for (const value of ["radial-gradient(blue, blue)", "conic-gradient(blue, blue)", "repeating-linear-gradient(blue 0 10px, blue 10px 20px)",
        "image(blue)"]) {
        const page = fixture.render(runner, "border-image-source: " + value + "; border-image-slice: 10");
        fixture.colors(page, [[105, 105, BLUE], [200, 105, BLUE], [295, 150, BLUE], [200, 150, WHITE]], value);
    }
    const set = fixture.render(runner, "border-image-source: image-set(url(nine.png) 1x); border-image-slice: 10");
    fixture.colors(set, FRAME, "image-set()");
});
