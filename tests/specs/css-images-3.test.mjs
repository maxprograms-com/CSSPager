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
const GRAY = "#808080";
const WHITE = "#ffffff";

const PICTURE = new PngWriter().image(40, 20, (x, y) => [[[255, 0, 0], [0, 255, 0]], [[0, 0, 255], [128, 128, 128]]][y < 10 ? 0 : 1][x < 20 ? 0 : 1]);

class Objects {
    render(runner, css, size = "width: 200px; height: 200px; ") {
        return runner.render({
            xml: "<r><a/></r>", files: { "picture.png": PICTURE },
            css: "a { display: block; position: absolute; left: 100px; top: 100px; " + size + "content: url(picture.png); " + css + " }"
        }).page();
    }

    image(runner, css) {
        return this.render(runner, css).images()[0];
    }

    quadrants(page, box, colors, message) {
        [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].forEach(([u, v], i) => {
            Expect.color(page.colorAt(box.x + u * box.width, box.y + v * box.height), colors[i], message + " quadrant " + (i + 1));
        });
    }
}

const suite = new SpecSuite("css-images-3");
const fixture = new Objects();
const UPRIGHT = [RED, GREEN, BLUE, GRAY];

class Gradients {
    page(runner, value) {
        return runner.render({
            xml: "<r><a/></r>", css: "a { display: block; width: 200px; height: 100px; margin: 100px 0 0 100px; background-image: " + value + " }"
        }).page();
    }

    check(runner, value, points, message = value) {
        const page = this.page(runner, value);
        for (const [x, y, color] of points) {
            Expect.color(page.colorAt(x, y), color, message + " at " + x + "," + y, 0.03);
        }
    }
}

const gradients = new Gradients();
const PURPLE = [0.5, 0, 0.5];

suite.test("background-image", "draws a linear gradient downward or along the given direction", (runner) => {
    gradients.check(runner, "linear-gradient(red, blue)", [[200, 125, [0.75, 0, 0.25]], [110, 175, [0.25, 0, 0.75]]], "default");
    for (const value of ["to right", "90deg", "0.25turn", "100grad"]) {
        gradients.check(runner, "linear-gradient(" + value + ", red, blue)", [[150, 110, [0.75, 0, 0.25]], [250, 190, [0.25, 0, 0.75]]]);
    }
    gradients.check(runner, "linear-gradient(to top, red, blue)", [[200, 125, [0.25, 0, 0.75]]]);
    gradients.check(runner, "linear-gradient(-90deg, red, blue)", [[150, 150, [0.25, 0, 0.75]]]);
    // A corner direction turns the line so that the other two corners have the middle color.
    gradients.check(runner, "linear-gradient(to bottom right, red, blue)", [[299, 101, PURPLE], [101, 199, PURPLE]]);
    gradients.check(runner, "linear-gradient(to left top, red, blue)", [[299, 101, PURPLE], [101, 199, PURPLE], [295, 195, "#f80007"]]);
});

suite.test("background-image", "places color stops and fixes up the missing and decreasing ones", (runner) => {
    const at = (stops, points) => gradients.check(runner, "linear-gradient(to right, " + stops + ")", points);
    at("red, white 20%, blue", [[140, 150, WHITE]]);
    at("red 40px, blue 160px", [[120, 150, RED], [280, 150, BLUE], [200, 150, PURPLE]]);
    at("red, lime, blue", [[200, 150, GREEN]]);
    at("red 50%, blue 50%", [[195, 150, RED], [205, 150, BLUE]]);
    at("red 60%, blue 40%", [[200, 150, RED], [240, 150, BLUE]]);
    at("red 0% 25%, blue 25% 100%", [[140, 150, RED], [160, 150, BLUE]]);
    at("red -100%, blue 100%", [[101, 150, [0.5, 0, 0.5]]]);
});

suite.test("background-image", "moves the halfway color to a transition hint and interpolates premultiplied", (runner) => {
    gradients.check(runner, "linear-gradient(to right, black, 25%, white)", [[150, 150, [0.5, 0.5, 0.5]]]);
    gradients.check(runner, "linear-gradient(to right, red, transparent)", [[200, 150, [1, 0.5, 0.5]]]);
});

suite.test("background-image", "repeats the stops of a repeating gradient and averages a zero length one", (runner) => {
    gradients.check(runner, "repeating-linear-gradient(to right, red 0 10px, blue 10px 20px)",
        [[105, 150, RED], [115, 150, BLUE], [125, 150, RED], [295, 150, BLUE]]);
    gradients.check(runner, "repeating-linear-gradient(red 0px, white 0px, blue 0px)", [[150, 150, [0.75, 0.5, 0.75]]]);
    gradients.check(runner, "repeating-radial-gradient(circle closest-side, red 0 10px, blue 10px 20px)",
        [[205, 150, RED], [215, 150, BLUE], [225, 150, RED]]);
});

suite.test("background-image", "draws radial gradients with each shape, size and position", (runner) => {
    gradients.check(runner, "radial-gradient(red, blue)", [[200, 150, RED], [299, 101, BLUE], [101, 199, BLUE]]);
    for (const value of ["ellipse at center, red 0%, blue 100%", "farthest-corner at 50% 50%, red, blue"]) {
        gradients.check(runner, "radial-gradient(" + value + ")", [[200, 150, RED], [299, 199, BLUE]]);
    }
    gradients.check(runner, "radial-gradient(circle closest-side, red, blue)", [[225, 150, PURPLE], [255, 150, BLUE]]);
    gradients.check(runner, "radial-gradient(circle farthest-side, red, blue)", [[250, 150, PURPLE], [200, 199, [0.51, 0, 0.49]]]);
    gradients.check(runner, "radial-gradient(circle 40px at 20px 30px, red, blue)", [[140, 130, PURPLE], [170, 130, BLUE]]);
    gradients.check(runner, "radial-gradient(60px 20px at center, red, blue)", [[230, 150, PURPLE], [200, 160, PURPLE]]);
    gradients.check(runner, "radial-gradient(farthest-side at left bottom, red, yellow 50px, green)", [[150, 199, "#ffff00"]]);
    gradients.check(runner, "radial-gradient(circle 0px, red, blue)", [[250, 150, BLUE]], "zero radius");
});

suite.test("background-image", "rejects what the gradient grammar does not allow", (runner) => {
    for (const value of ["linear-gradient(to top bottom, red, blue)", "linear-gradient(10px, red, blue)", "linear-gradient(red,, blue)",
        "linear-gradient(red, 10%, 20%, blue)", "radial-gradient(circle 10%, red, blue)", "radial-gradient(circle 10px 20px, red, blue)",
        "radial-gradient(ellipse 10px, red, blue)", "radial-gradient(-10px, red, blue)"]) {
        gradients.check(runner, "linear-gradient(lime, lime); background-image: " + value, [[200, 150, GREEN]], value);
    }
});

suite.test("object-position", "places the object in the content box like background-position", (runner) => {
    const at = (value) => fixture.image(runner, "object-fit: none; object-position: " + value).box;
    Expect.box(at("50% 50%"), { x: 180, y: 190, width: 40, height: 20 }, "centre");
    for (const [value, x, y] of [["left top", 100, 100], ["right bottom", 260, 280], ["10px 30px", 110, 130], ["100% 0", 260, 100],
        ["right 10px bottom 20px", 250, 260], ["center top", 180, 100], ["calc(50% + 10px) 0", 190, 100]]) {
        Expect.box(at(value), { x, y, width: 40, height: 20 }, value);
    }
    Expect.box(fixture.image(runner, "object-fit: none").box, { x: 180, y: 190 }, "initial is 50% 50%");
    Expect.box(at("left top; object-position: top top"), { x: 100, y: 100 }, "invalid value");
});

suite.test("object-position", "is measured in the content box, inside the padding", (runner) => {
    const box = fixture.image(runner, "object-fit: none; object-position: right bottom; padding: 10px").box;
    Expect.box(box, { x: 270, y: 290, width: 40, height: 20 }, "content box of 200px after 10px of padding");
});

suite.test("image-orientation", "none ignores and from-image applies the orientation of the image", (runner) => {
    for (const value of ["from-image", "none", "from-image; image-orientation: sideways"]) {
        const page = fixture.render(runner, "image-orientation: " + value, "");
        fixture.quadrants(page, page.images()[0].box, UPRIGHT, value + " without orientation metadata");
    }
});

suite.test("image-orientation", "from-image rotates an image that carries an orientation", (runner) => {
    // An eXIf chunk with Orientation 6: the stored rows are to be turned a quarter turn clockwise.
    const exif = Buffer.from([0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x00]);
    const header = PICTURE.subarray(0, 33);
    const turned = Buffer.concat([header, new PngWriter().chunk("eXIf", exif), PICTURE.subarray(33)]);
    const render = (value) => runner.render({
        xml: "<r><a/></r>", files: { "picture.png": turned },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; content: url(picture.png); image-orientation: " + value + " }"
    }).page();
    const applied = render("from-image");
    Expect.box(applied.images()[0].box, { width: 20, height: 40 }, "turned size");
    fixture.quadrants(applied, applied.images()[0].box, [BLUE, RED, GRAY, GREEN], "turned");
    Expect.box(render("none").images()[0].box, { width: 40, height: 20 }, "none");
    Expect.box(render("initial").images()[0].box, { width: 20, height: 40 }, "initial value is from-image");
});

suite.test("image-rendering", "chooses whether the viewer smooths the image", (runner) => {
    const smoothed = (value) => fixture.image(runner, "image-rendering: " + value).interpolate;
    assert.equal(smoothed("smooth"), true, "smooth");
    assert.equal(smoothed("high-quality"), true, "high-quality");
    assert.equal(smoothed("pixelated"), false, "pixelated");
    assert.equal(smoothed("crisp-edges"), false, "crisp-edges");
    assert.equal(smoothed("pixelated; image-rendering: blurry"), false, "invalid value");
    const inherited = runner.render({
        xml: "<r><a/></r>", files: { "picture.png": PICTURE }, css: "r { image-rendering: pixelated } a { display: block; content: url(picture.png) }"
    }).page();
    assert.equal(inherited.images()[0].interpolate, false, "inherited");
});

suite.test("object-position", "crops an object larger than its box", (runner) => {
    const page = fixture.render(runner, "object-fit: none; object-position: left top", "width: 20px; height: 10px; ");
    Expect.color(page.colorAt(110, 105), RED, "visible part");
    Expect.color(page.colorAt(130, 105), WHITE, "cropped");
});

class Pairs {
    // Both images are painted over the same box of 200 by 100 pixels at 100,100 and must show the same colors.
    same(runner, first, second) {
        const one = gradients.page(runner, first);
        const two = gradients.page(runner, second);
        for (let x = 103; x < 300; x += 14) {
            for (const y of [103, 131, 150, 177, 197]) {
                Expect.color(one.colorAt(x, y), two.colorAt(x, y), first + " at " + x + "," + y, 0.03);
            }
        }
    }
}

const pairs = new Pairs();

suite.test("background-image", "draws the linear gradient examples of section 3.1.2", (runner) => {
    for (const value of ["linear-gradient(to bottom, yellow, blue)", "linear-gradient(180deg, yellow, blue)",
        "linear-gradient(to top, blue, yellow)", "linear-gradient(to bottom, yellow 0%, blue 100%)"]) {
        pairs.same(runner, "linear-gradient(yellow, blue)", value);
    }
    pairs.same(runner, "linear-gradient(135deg, yellow, blue)", "linear-gradient(-45deg, blue, yellow)");
    gradients.check(runner, "linear-gradient(135deg, yellow, blue)", [[101, 101, "#ffff00"], [299, 199, BLUE]]);
    gradients.check(runner, "linear-gradient(yellow, blue 20%, #0f0)", [[200, 120, BLUE], [200, 199, GREEN]]);
    gradients.check(runner, "linear-gradient(45deg, white, black)", [[101, 199, WHITE], [299, 101, "#000000"]]);
    gradients.check(runner, "linear-gradient(to top right, red, white, blue)",
        [[101, 199, RED], [299, 101, BLUE], [101, 101, WHITE], [299, 199, WHITE]]);
    pairs.same(runner, "linear-gradient(0, red, blue)", "linear-gradient(to top, red, blue)");
});

suite.test("background-image", "fixes up color stops as in every pair of section 3.4.3", (runner) => {
    for (const [first, second] of [["red, white 20%, blue", "red 0%, white 20%, blue 100%"],
        ["red 40%, white, black, blue", "red 40%, white 60%, black 80%, blue 100%"],
        ["red -50%, white, blue", "red -50%, white 25%, blue 100%"],
        ["red -50px, white, blue", "red -50px, white calc(-25px + 50%), blue 100%"],
        ["red 20px, white 0px, blue 40px", "red 20px, white 20px, blue 40px"],
        ["red, white -50%, black 150%, blue", "red 0%, white 0%, black 150%, blue 150%"],
        ["red 80px, white 0px, black, blue 100px", "red 80px, white 80px, black 90px, blue 100px"]]) {
        pairs.same(runner, "linear-gradient(to right, " + first + ")", "linear-gradient(to right, " + second + ")");
    }
});

suite.test("background-image", "curves the transition towards a hint (§3.4.2)", (runner) => {
    // With the hint at 25% the weight at the middle is 0.5 to the power 0.5.
    gradients.check(runner, "linear-gradient(to right, black, 25%, white)", [[200, 150, [0.707, 0.707, 0.707]]]);
    gradients.check(runner, "linear-gradient(to right, black, 50%, white)", [[150, 150, [0.25, 0.25, 0.25]]]);
    gradients.check(runner, "linear-gradient(90deg, red, transparent, blue)",
        [[150, 150, [1, 0.5, 0.5]], [200, 150, WHITE], [250, 150, [0.5, 0.5, 1]]]);
});

suite.test("background-image", "sizes the ending shape by every extent and explicit size (§3.2.1)", (runner) => {
    gradients.check(runner, "radial-gradient(50% 25%, red, blue)", [[250, 150, PURPLE], [200, 162.5, PURPLE], [299, 150, BLUE]]);
    gradients.check(runner, "radial-gradient(circle closest-corner at 20px 30px, red, blue)", [[138, 130, PURPLE], [170, 130, BLUE]]);
    gradients.check(runner, "radial-gradient(closest-corner at 20px 30px, red, blue)", [[134, 130, PURPLE], [160, 130, BLUE]]);
    gradients.check(runner, "radial-gradient(farthest-corner at 20px 30px, red, blue)", [[247, 130, PURPLE]]);
    gradients.check(runner, "radial-gradient(red -50px, yellow 100px)", [[200, 150, "#ff5500"]]);
    pairs.same(runner, "radial-gradient(5em, red, blue)", "radial-gradient(circle 80px, red, blue)");
    pairs.same(runner, "radial-gradient(closest-side at 20px 30px, red, yellow, green)",
        "radial-gradient(20px 30px at 20px 30px, red, yellow, green)");
    pairs.same(runner, "radial-gradient(closest-side circle at 20px 30px, red, yellow, green)",
        "radial-gradient(20px 20px at 20px 30px, red, yellow, green)");
    pairs.same(runner, "radial-gradient(yellow, green)", "radial-gradient(ellipse at center, yellow 0%, green 100%)");
});

suite.test("background-image", "renders radial gradients with a zero radius as section 3.2.3 says", (runner) => {
    gradients.check(runner, "radial-gradient(ellipse 0px 50px, red 0px, blue 100px)", [[150, 110, PURPLE], [250, 190, PURPLE]]);
    gradients.check(runner, "radial-gradient(ellipse 50px 0px, red, blue)", [[200, 110, BLUE], [240, 190, BLUE]]);
    gradients.check(runner, "radial-gradient(circle closest-side at left, red, blue)", [[150, 150, BLUE]]);
});

suite.test("background-image", "repeats the stops in both directions (§3.3)", (runner) => {
    pairs.same(runner, "repeating-linear-gradient(to right, red 10px, blue 50px)",
        "linear-gradient(to right, red -30px, blue 10px, red 10px, blue 50px, red 50px, blue 90px, red 90px, blue 130px, red 130px, "
        + "blue 170px, red 170px, blue 210px)");
});

suite.test("background-image", "paints nothing for an image that cannot be read (§2)", (runner) => {
    for (const file of ["missing.png", "broken.png"]) {
        const page = runner.render({
            xml: "<r><a/></r>", files: { "broken.png": "not an image" },
            css: "a { display: block; width: 100px; height: 50px; background: lime url(" + file + ") }"
        }).page();
        Expect.color(page.colorAt(50, 25), GREEN, file);
        assert.equal(page.images().length, 0, file);
    }
});

suite.test("object-fit", "fits the picture into the content box by each value (§4.5)", (runner) => {
    for (const [value, x, y, width, height] of [["fill", 100, 100, 200, 200], ["contain", 100, 150, 200, 100], ["cover", 0, 100, 400, 200],
        ["none", 180, 190, 40, 20], ["scale-down", 180, 190, 40, 20], ["contain; object-fit: stretch", 100, 150, 200, 100]]) {
        Expect.box(fixture.image(runner, "object-fit: " + value).box, { x, y, width, height }, value);
    }
    Expect.box(fixture.image(runner, "").box, { width: 200, height: 200 }, "initial value is fill");
    Expect.box(fixture.image(runner, "object-fit: cover").visible, { x: 100, width: 200 }, "clipped to the content box");
    const small = fixture.render(runner, "object-fit: scale-down", "width: 20px; height: 20px; ").images()[0];
    Expect.box(small.box, { x: 100, y: 105, width: 20, height: 10 }, "scale-down takes contain when smaller");
    const letters = fixture.render(runner, "object-fit: contain; background: gray");
    Expect.color(letters.colorAt(200, 120), GRAY, "the background shows where the picture does not reach");
});

suite.test(["content", "width", "height"], "completes a single specified dimension from the natural ratio (§4.3.1)", (runner) => {
    for (const [size, width, height] of [["width: 100px; ", 100, 50], ["height: 100px; ", 200, 100], ["", 40, 20]]) {
        Expect.box(fixture.render(runner, "", size).images()[0].box, { width, height }, size);
    }
});

suite.test("image-orientation", "turns background images too and ignores metadata after the image data (§2.1.2, §5.1)", (runner) => {
    const exif = Buffer.from([0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01,
        0x00, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    const chunk = new PngWriter().chunk("eXIf", exif);
    const before = Buffer.concat([PICTURE.subarray(0, 33), chunk, PICTURE.subarray(33)]);
    const after = Buffer.concat([PICTURE.subarray(0, PICTURE.length - 12), chunk, PICTURE.subarray(PICTURE.length - 12)]);
    const background = runner.render({
        xml: "<r><a/></r>", files: { "turned.png": before },
        css: "a { display: block; width: 100px; height: 100px; background: url(turned.png) no-repeat }"
    }).page();
    Expect.box(background.images()[0].box, { width: 20, height: 40 }, "decorative image");
    const late = runner.render({
        xml: "<r><a/></r>", files: { "late.png": after }, css: "a { display: block; position: absolute; content: url(late.png) }"
    }).page();
    Expect.box(late.images()[0].box, { width: 40, height: 20 }, "late metadata");
});

suite.test("image-rendering", "applies to background images and accepts the old names (§5.2)", (runner) => {
    for (const [value, smooth] of [["pixelated", false], ["smooth", true], ["optimizeSpeed", false], ["optimizeQuality", true]]) {
        const page = runner.render({
            xml: "<r><a/></r>", files: { "picture.png": PICTURE },
            css: "a { display: block; width: 100px; height: 100px; background: url(picture.png); background-size: 100px 100px; "
                + "image-rendering: " + value + " }"
        }).page();
        const image = page.of("image")[0];
        assert.equal(image === undefined ? undefined : image.interpolate, smooth, value);
    }
});

suite.test(["content", "object-fit", "background-size"], "sizes SVG images from their natural dimensions or ratio (§4.3)", (runner) => {
    const svg = (size) => "<svg xmlns=\"http://www.w3.org/2000/svg\" " + size + "viewBox=\"0 0 2 1\"><rect width=\"2\" height=\"1\" "
        + "fill=\"#ff0000\"/></svg>";
    const at = (size, css) => runner.render({
        xml: "<r><a/></r>", files: { "shape.svg": svg(size) }, css: "a { display: block; position: absolute; left: 0; top: 0; " + css + " }"
    }).page().box(RED);
    Expect.box(at("width=\"30\" height=\"15\" ", "content: url(shape.svg)"), { width: 30, height: 15 }, "natural size");
    Expect.box(at("", "content: url(shape.svg); width: 100px"), { width: 100, height: 50 }, "ratio only");
    Expect.box(at("", "content: url(shape.svg); width: 200px; height: 200px; object-fit: none"), { y: 50, width: 200, height: 100 },
        "no natural size is contained in the box");
    Expect.box(at("", "width: 100px; height: 100px; background: url(shape.svg) no-repeat"), { width: 100, height: 50 },
        "background of an image with a ratio only");
});
