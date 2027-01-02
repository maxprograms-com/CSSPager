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
import { PdfStream } from "../support/PdfFile.mjs";
import { INK, Shape } from "../support/Shape.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const YELLOW = "#ffff00";
const WHITE = "#ffffff";
const BLACK = "#000000";
const PURPLE = [0.5, 0, 0.5];

class Signature {
    of(page) {
        return JSON.stringify(page.records.map((record) => this.record(record)));
    }

    record(record) {
        return [record.kind, record.text, record.x, record.y, record.size, record.mode, this.color(record.color), this.color(record.stroke),
            this.box(record.box), this.box(record.visible), record.segments, record.lineWidth, record.alpha, record.strokeAlpha, record.blend,
            record.clips.map((clip) => clip.segments), this.mask(record.softMask), this.shading(record.shading), this.stream(record.stream),
            record.groups.map((group) => [group.alpha, group.blend, this.mask(group.softMask)])];
    }

    box(box) {
        return box === undefined ? null : [box.x0, box.y0, box.x1, box.y1];
    }

    color(color) {
        if (color === undefined) {
            return null;
        }
        const pattern = color.pattern;
        return pattern === undefined ? color.rgb : [pattern.matrix, this.shading(pattern.shading), (pattern.paints ?? []).map((paint) => this.record(paint))];
    }

    shading(shading) {
        return shading === undefined ? null : [shading.type, shading.coords, shading.domain, shading.extend];
    }

    mask(mask) {
        return mask === null || mask === undefined ? null : [mask.type, mask.paints.map((paint) => this.record(paint))];
    }

    stream(stream) {
        if (stream === undefined) {
            return null;
        }
        const alpha = stream.get("SMask");
        return [stream.data().toString("base64"), alpha instanceof PdfStream ? alpha.data().toString("base64") : null];
    }
}

class Aliases {
    constructor() {
        this.signature = new Signature();
    }

    sign(runner, css) {
        return this.signature.of(runner.render({
            xml: "<r><g><a/><b/><d/></g></r>",
            css: "g { display: block; position: absolute; left: 100px; top: 100px; width: 300px; height: 200px } a, b, d { display: block; width: 40px;"
                + " height: 20px } a { background-color: " + RED + " } b { background-color: " + GREEN + " } d { background-color: " + BLUE + " } " + css
        }).page());
    }

    check(runner, name, standard, value, target, extra) {
        const plain = this.sign(runner, extra);
        const expected = this.sign(runner, extra + " " + target + " { " + standard + ": " + value + " }");
        assert.notEqual(expected, plain, standard + ": " + value + " changes the page");
        assert.equal(this.sign(runner, extra + " " + target + " { " + name + ": " + value + " }"), expected, name + ": " + value);
    }
}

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

    same(runner, first, second) {
        const one = this.page(runner, first);
        const two = this.page(runner, second);
        assert.ok(one.records.length > 0, first + " is painted");
        for (let x = 103; x < 300; x += 14) {
            for (const y of [103, 131, 150, 177, 197]) {
                Expect.color(one.colorAt(x, y), two.colorAt(x, y), first + " at " + x + "," + y, 0.03);
            }
        }
    }

    rejects(runner, value) {
        this.check(runner, "linear-gradient(lime, lime); background-image: " + value, [[110, 110, GREEN], [200, 150, GREEN], [290, 190, GREEN]], value);
    }
}

class Text extends Shape {
    fill(page, message, color) {
        const glyphs = page.of("glyph").filter((glyph) => [0, 2].includes(glyph.mode));
        assert.ok(glyphs.length > 0, message + " is painted");
        for (const glyph of glyphs) {
            Expect.color(glyph.color.rgb, INK[color], message);
        }
    }

    stroked(page, color, width, message) {
        const stroke = this.stroke(page, color);
        assert.ok(stroke !== undefined, message + " has a " + color + " stroke");
        Expect.near(stroke.width, width, message, 0.02);
    }

    unstroked(page, message) {
        const glyphs = page.of("glyph").filter((glyph) => [1, 2, 5, 6].includes(glyph.mode) && glyph.lineWidth > 0);
        assert.equal(glyphs.length + page.strokes().length, 0, message + " has no stroke");
    }
}

class Queries {
    check(runner, cases) {
        const rendered = runner.render({
            xml: "<r>" + cases.map((entry, i) => "<q" + i + ">x</q" + i + ">").join("") + "</r>",
            css: cases.map(([rule], i) => "q" + i + " { display: block } " + rule + " { q" + i + " { color: " + RED + " } }").join(" ")
        });
        const results = rendered.pages.flatMap((page) => page.lines()).map((line) => line.glyphs[0].color.rgb[0] === 1);
        assert.equal(results.length, cases.length, "one line for each query");
        cases.forEach(([rule, expected], i) => assert.equal(results[i], expected, rule));
    }
}

const suite = new SpecSuite("compat");
const aliases = new Aliases();
const gradients = new Gradients();
const text = new Text();
const queries = new Queries();

const FLEX = "g { display: flex }";
const WIDE = FLEX + " a, b, d { width: 150px }";
const SQUARE = "a { width: 100px; height: 100px }";
const PADDED = SQUARE + " a { padding: 20px }";
const FADE = "linear-gradient(to right, black, transparent)";
const MASKED = SQUARE + " a { mask-image: " + FADE + " }";
const SMALL_MASK = SQUARE + " a { mask-image: " + FADE + "; mask-size: 30px 30px }";
const MASK_BORDER = SQUARE + " a { mask-border-source: " + FADE + "; mask-border-slice: 10 fill; mask-border-width: 20px }";
const TURNED = "a { transform: rotate(45deg) }";
const DEEP = SQUARE + " a { transform: rotateY(45deg) }";

const LEGACY_NAMES = [
    ["-webkit-align-items", "align-items", "center", "g", FLEX],
    ["-webkit-align-content", "align-content", "center", "g", FLEX + " g { flex-wrap: wrap }"],
    ["-webkit-align-self", "align-self", "flex-end", "a", FLEX],
    ["-webkit-backface-visibility", "backface-visibility", "hidden", "a", "a { transform: rotateY(180deg) }"],
    ["-webkit-background-clip", "background-clip", "content-box", "a", PADDED],
    ["-webkit-background-origin", "background-origin", "content-box", "a", PADDED + " a { background-image: " + FADE + "; background-repeat: no-repeat }"],
    ["-webkit-background-size", "background-size", "20px 30px", "a", SQUARE + " a { background-image: " + FADE + "; background-repeat: no-repeat }"],
    ["-webkit-border-bottom-left-radius", "border-bottom-left-radius", "10px", "a", SQUARE],
    ["-webkit-border-bottom-right-radius", "border-bottom-right-radius", "10px 20px", "a", SQUARE],
    ["-webkit-border-top-left-radius", "border-top-left-radius", "10px", "a", SQUARE],
    ["-webkit-border-top-right-radius", "border-top-right-radius", "10%", "a", SQUARE],
    ["-webkit-border-radius", "border-radius", "10px 20px / 5px", "a", SQUARE],
    ["-webkit-box-shadow", "box-shadow", "5px 5px blue", "a", SQUARE],
    ["-webkit-box-sizing", "box-sizing", "border-box", "a", PADDED],
    ["-webkit-flex", "flex", "2 1 0px", "a", FLEX],
    ["-webkit-flex-basis", "flex-basis", "80px", "a", FLEX],
    ["-webkit-flex-direction", "flex-direction", "column", "g", FLEX],
    ["-webkit-flex-flow", "flex-flow", "column wrap", "g", FLEX],
    ["-webkit-flex-grow", "flex-grow", "1", "a", FLEX],
    ["-webkit-flex-shrink", "flex-shrink", "0", "a", WIDE],
    ["-webkit-flex-wrap", "flex-wrap", "wrap", "g", WIDE],
    ["-webkit-filter", "filter", "invert(1)", "a", SQUARE],
    ["-webkit-justify-content", "justify-content", "flex-end", "g", FLEX],
    ["-webkit-mask", "mask", FADE + " 0 0 / 50px 50px no-repeat", "a", SQUARE],
    ["-webkit-mask-box-image", "mask-border", FADE + " 10 fill / 20px", "a", SQUARE],
    ["-webkit-mask-box-image-outset", "mask-border-outset", "15px", "a", MASK_BORDER],
    ["-webkit-mask-box-image-repeat", "mask-border-repeat", "repeat", "a", MASK_BORDER],
    ["-webkit-mask-box-image-slice", "mask-border-slice", "30 fill", "a", MASK_BORDER],
    ["-webkit-mask-box-image-source", "mask-border-source", FADE, "a", SQUARE + " a { mask-border-slice: 10 fill; mask-border-width: 20px }"],
    ["-webkit-mask-box-image-width", "mask-border-width", "5px", "a", MASK_BORDER],
    ["-webkit-mask-clip", "mask-clip", "content-box", "a", PADDED + " a { mask-image: " + FADE + " }"],
    ["-webkit-mask-composite", "mask-composite", "exclude", "a", SQUARE + " a { mask-image: " + FADE + ", linear-gradient(black, transparent) }"],
    ["-webkit-mask-image", "mask-image", FADE, "a", SQUARE],
    ["-webkit-mask-origin", "mask-origin", "content-box", "a", PADDED + " a { mask-image: " + FADE + "; mask-repeat: no-repeat }"],
    ["-webkit-mask-position", "mask-position", "40px 10px", "a", SMALL_MASK + " a { mask-repeat: no-repeat }"],
    ["-webkit-mask-repeat", "mask-repeat", "no-repeat", "a", SMALL_MASK],
    ["-webkit-mask-size", "mask-size", "50px 25px", "a", MASKED],
    ["-webkit-order", "order", "1", "a", FLEX],
    ["-webkit-perspective", "perspective", "200px", "g", DEEP],
    ["-webkit-perspective-origin", "perspective-origin", "0 0", "g", DEEP + " g { perspective: 200px }"],
    ["-webkit-transform-origin", "transform-origin", "0 0", "a", TURNED],
    ["-webkit-transform-style", "transform-style", "preserve-3d", "g", DEEP + " g { transform: rotateY(-45deg) }"],
    ["-webkit-transform", "transform", "translate(10px, 20px) scale(2)", "a", ""]
];

for (const [name, standard, value, target, extra] of LEGACY_NAMES) {
    suite.test(name, "is another name of " + standard, (runner) => aliases.check(runner, name, standard, value, target, extra));
}

suite.test("@supports", "supports every legacy name with the values of the standard property", (runner) => {
    queries.check(runner, LEGACY_NAMES.map(([name, , value]) => ["@supports (" + name + ": " + value + ")", true])
        .concat(LEGACY_NAMES.map(([name]) => ["@supports (" + name + ": nonsense(1))", false])));
});

suite.test("-webkit-border-radius", "a legacy name and its standard name are one property in the cascade", (runner) => {
    const round = aliases.sign(runner, SQUARE + " a { border-radius: 10px }");
    const cascades = [
        "a { border-radius: 30px; -webkit-border-radius: 10px }",
        "a { -webkit-border-radius: 30px; border-radius: 10px }",
        "a { -webkit-border-radius: 10px !important; border-radius: 30px }",
        "a { border-radius: 10px !important; -webkit-border-radius: 30px }",
        "g a { -webkit-border-radius: 10px } a { border-radius: 30px }",
        "a { border-radius: 10px; -webkit-border-radius: nonsense }",
        "g { border-radius: 10px } a { -webkit-border-radius: inherit }",
        "g { -webkit-border-radius: 10px } a { border-radius: inherit }",
        "a { -WEBKIT-Border-Radius: 10px }",
        "a { --size: 10px; -webkit-border-radius: var(--size) }"
    ];
    for (const css of cascades) {
        assert.equal(aliases.sign(runner, SQUARE + " " + css), round, css);
    }
});

suite.test("-webkit-text-size-adjust", "is another name of text-size-adjust", (runner) => {
    const sign = (css) => aliases.signature.of(text.text(runner, css));
    for (const value of ["auto", "none", "150%"]) {
        assert.equal(sign("-webkit-text-size-adjust: " + value), sign("text-size-adjust: " + value), value);
    }
});

suite.test("@-webkit-keyframes", "is read as a whole and its keyframes style nothing", (runner) => {
    const page = runner.render({
        xml: "<r><from>x</from><a>y</a></r>",
        css: "from, a { display: block } @-webkit-keyframes fade { from { color: " + RED + " } 50% { color: " + RED + " } to { color: " + RED + " } }"
            + " a { color: " + BLUE + " }"
    }).page();
    Expect.color(page.find("x").glyphs[0].color.rgb, BLACK, "an element named like a keyframe selector");
    Expect.color(page.find("y").glyphs[0].color.rgb, BLUE, "the rule after it");
});

suite.test("@media / -webkit-device-pixel-ratio", "is the resolution in dppx, which has no limit in vector output", (runner) => {
    queries.check(runner, [["@media (-webkit-device-pixel-ratio)", true], ["@media (-webkit-device-pixel-ratio: 1)", false],
        ["@media not (-webkit-device-pixel-ratio: 1)", true], ["@media (-webkit-device-pixel-ratio > 2)", true],
        ["@media (-webkit-device-pixel-ratio >= 1.5)", true], ["@media (-webkit-device-pixel-ratio < 100)", false]]);
});

suite.test("@media / -webkit-device-pixel-ratio", "takes a number and not a resolution", (runner) => {
    for (const name of ["-webkit-device-pixel-ratio", "-webkit-min-device-pixel-ratio", "-webkit-max-device-pixel-ratio"]) {
        queries.check(runner, [["@media (" + name + ": 2dppx)", false], ["@media not (" + name + ": 2dppx)", false]]);
    }
});

suite.test(["@media / -webkit-min-device-pixel-ratio", "@media / -webkit-max-device-pixel-ratio"], "stand for min-resolution and max-resolution",
    (runner) => {
        queries.check(runner, [["@media (-webkit-min-device-pixel-ratio: 2)", true], ["@media (-webkit-min-device-pixel-ratio: 1.5)", true],
            ["@media (-webkit-max-device-pixel-ratio: 2)", false], ["@media not (-webkit-max-device-pixel-ratio: 2)", true]]);
    });

suite.test("@media / -webkit-device-pixel-ratio", "does not take the min- and max- prefixes", (runner) => {
    queries.check(runner, [["@media (min--webkit-device-pixel-ratio: 1)", false], ["@media not (min--webkit-device-pixel-ratio: 1)", false],
        ["@media (max--webkit-device-pixel-ratio: 1)", false], ["@media not (max--webkit-device-pixel-ratio: 1)", false]]);
});

suite.test("@media / -webkit-transform-3d", "is 1, because 3D transforms are supported", (runner) => {
    queries.check(runner, [["@media (-webkit-transform-3d)", true], ["@media (-webkit-transform-3d: 1)", true], ["@media (-webkit-transform-3d: 0)", false],
        ["@media not (-webkit-transform-3d: 0)", true]]);
});

suite.test("@media / -webkit-transform-3d", "is a discrete feature that takes 0 or 1", (runner) => {
    queries.check(runner, [["@media (-webkit-transform-3d: 2)", false], ["@media not (-webkit-transform-3d: 2)", false],
        ["@media (-webkit-transform-3d >= 1)", false], ["@media not (-webkit-transform-3d >= 1)", false]]);
});

suite.test("-webkit-linear-gradient()", "starts at the given side, and at the top by default", (runner) => {
    const [near, far] = [[0.75, 0, 0.25], [0.25, 0, 0.75]];
    gradients.check(runner, "-webkit-linear-gradient(red, blue)", [[200, 125, near], [200, 175, far]]);
    gradients.check(runner, "-webkit-linear-gradient(top, red, blue)", [[200, 125, near], [200, 175, far]]);
    gradients.check(runner, "-webkit-linear-gradient(bottom, red, blue)", [[200, 125, far], [200, 175, near]]);
    gradients.check(runner, "-webkit-linear-gradient(left, red, blue)", [[150, 150, near], [250, 150, far]]);
    gradients.check(runner, "-webkit-linear-gradient(right, red, blue)", [[150, 150, far], [250, 150, near]]);
});

suite.test("-webkit-linear-gradient()", "measures angles counterclockwise from the right", (runner) => {
    for (const [angle, side] of [["0deg", "left"], ["90deg", "bottom"], ["180deg", "right"], ["270deg", "top"], ["-90deg", "top"], ["0.25turn", "bottom"]]) {
        gradients.same(runner, "-webkit-linear-gradient(" + angle + ", red, blue)", "-webkit-linear-gradient(" + side + ", red, blue)");
    }
    gradients.check(runner, "-webkit-linear-gradient(0deg, red, blue)", [[150, 150, [0.75, 0, 0.25]]]);
    gradients.check(runner, "-webkit-linear-gradient(90deg, red, blue)", [[200, 175, [0.75, 0, 0.25]]]);
});

suite.test("-webkit-linear-gradient()", "puts the starting point in the given corner", (runner) => {
    // The line runs along the diagonal of the 200 by 100 box, so the other corners are at 80% and 20% of it.
    for (const corner of ["top left", "left top"]) {
        gradients.check(runner, "-webkit-linear-gradient(" + corner + ", red, blue)",
            [[101, 101, RED], [299, 199, BLUE], [299, 101, [0.2, 0, 0.8]], [101, 199, [0.8, 0, 0.2]], [200, 150, PURPLE]]);
    }
    gradients.check(runner, "-webkit-linear-gradient(bottom right, red, blue)",
        [[299, 199, RED], [101, 101, BLUE], [101, 199, [0.2, 0, 0.8]], [299, 101, [0.8, 0, 0.2]]]);
});

suite.test("-webkit-linear-gradient()", "draws the examples of the 2011 draft", (runner) => {
    for (const value of ["yellow, blue", "bottom, blue, yellow", "-90deg, yellow, blue", "270deg, yellow, blue", "top, yellow 0%, blue 100%"]) {
        gradients.same(runner, "-webkit-linear-gradient(" + value + ")", "-webkit-linear-gradient(top, yellow, blue)");
    }
    gradients.check(runner, "-webkit-linear-gradient(top, yellow, blue)", [[200, 101, YELLOW], [200, 199, BLUE]]);
    for (const angle of ["-45deg", "315deg"]) {
        gradients.check(runner, "-webkit-linear-gradient(" + angle + ", yellow, blue)", [[101, 101, YELLOW], [299, 199, BLUE], [299, 101, [0.333, 0.333, 0.667]]]);
    }
    gradients.check(runner, "-webkit-linear-gradient(yellow, blue 20%, #0f0)", [[200, 101, YELLOW], [200, 120, BLUE], [200, 199, GREEN]]);
    gradients.check(runner, "-webkit-linear-gradient(45deg, white, black)", [[101, 199, WHITE], [299, 101, BLACK]]);
});

suite.test("-webkit-linear-gradient()", "places the color stops as the standard function does", (runner) => {
    for (const stops of ["red 40px, blue 160px", "red, lime, blue", "red 60%, blue 40%", "red 50%, blue 50%", "red -100%, blue 100%", "red 40%, white, black, blue",
        "red, transparent"]) {
        gradients.same(runner, "-webkit-linear-gradient(left, " + stops + ")", "linear-gradient(to right, " + stops + ")");
    }
});

suite.test("-webkit-linear-gradient()", "rejects what the 2011 grammar does not have", (runner) => {
    for (const value of ["to right, red, blue", "top bottom, red, blue", "top 45deg, red, blue", "red", "red, 25%, blue", "red 0% 50%, blue", "10px, red, blue",
        "red,, blue"]) {
        gradients.rejects(runner, "-webkit-linear-gradient(" + value + ")");
    }
});

suite.test("-webkit-radial-gradient()", "is an ellipse at the center that covers the box by default", (runner) => {
    for (const value of ["yellow, green", "center, ellipse cover, yellow 0%, green 100%", "50% 50%, farthest-corner, yellow, green"]) {
        gradients.same(runner, "-webkit-radial-gradient(" + value + ")", "radial-gradient(ellipse farthest-corner at center, yellow, green)");
    }
    gradients.same(runner, "-webkit-radial-gradient(circle, yellow, green)", "radial-gradient(circle farthest-corner at center, yellow, green)");
    gradients.same(runner, "-webkit-radial-gradient(red, yellow, green)", "radial-gradient(farthest-corner at center, red, yellow, green)");
});

suite.test("-webkit-radial-gradient()", "takes the position first", (runner) => {
    gradients.same(runner, "-webkit-radial-gradient(bottom left, farthest-side, red, yellow 50px, green)",
        "radial-gradient(farthest-side at bottom left, red, yellow 50px, green)");
    gradients.same(runner, "-webkit-radial-gradient(20px 30px, circle, red, blue)", "radial-gradient(circle at 20px 30px, red, blue)");
    // A single argument that could be a position or a size is a position.
    gradients.same(runner, "-webkit-radial-gradient(10% 10%, red, blue)", "radial-gradient(at 10% 10%, red, blue)");
});

suite.test("-webkit-radial-gradient()", "sizes the ending shape by every keyword", (runner) => {
    for (const shape of ["circle", "ellipse"]) {
        for (const [size, standard] of [["closest-side", "closest-side"], ["closest-corner", "closest-corner"], ["farthest-side", "farthest-side"],
            ["farthest-corner", "farthest-corner"], ["contain", "closest-side"], ["cover", "farthest-corner"]]) {
            const expected = "radial-gradient(" + shape + " " + standard + " at 20px 30px, red, yellow, green)";
            gradients.same(runner, "-webkit-radial-gradient(20px 30px, " + shape + " " + size + ", red, yellow, green)", expected);
        }
    }
    gradients.same(runner, "-webkit-radial-gradient(20px 30px, contain circle, red, blue)", "radial-gradient(circle closest-side at 20px 30px, red, blue)");
});

suite.test("-webkit-radial-gradient()", "takes the two axes of the ending shape as lengths or percentages", (runner) => {
    gradients.same(runner, "-webkit-radial-gradient(20px 30px, 20px 30px, red, yellow, green)", "-webkit-radial-gradient(20px 30px, contain, red, yellow, green)");
    gradients.same(runner, "-webkit-radial-gradient(20px 30px, 20px 20px, red, yellow, green)",
        "-webkit-radial-gradient(20px 30px, circle contain, red, yellow, green)");
    gradients.check(runner, "-webkit-radial-gradient(center, 60px 20px, red, blue)", [[230, 150, PURPLE], [200, 160, PURPLE], [270, 150, BLUE]]);
    gradients.check(runner, "-webkit-radial-gradient(center, 50% 25%, red, blue)", [[250, 150, PURPLE], [200, 162.5, PURPLE]]);
});

suite.test("-webkit-radial-gradient()", "is the last color when the ending shape has no size", (runner) => {
    for (const value of ["left, circle closest-side", "left, ellipse closest-side", "top left, circle closest-corner", "left, ellipse closest-corner"]) {
        gradients.check(runner, "-webkit-radial-gradient(" + value + ", red, yellow, blue)", [[102, 150, BLUE], [200, 150, BLUE], [298, 102, BLUE]]);
    }
});

suite.test("-webkit-radial-gradient()", "does not show the colors before the center", (runner) => {
    gradients.check(runner, "-webkit-radial-gradient(red -50px, yellow 100px)", [[200, 150, [1, 0.333, 0]], [299, 150, YELLOW]]);
});

suite.test("-webkit-radial-gradient()", "rejects what the 2011 grammar does not have", (runner) => {
    for (const value of ["circle at center, red, blue", "center, 0px 10px, red, blue", "center, 10px 0px, red, blue", "center, -10px 10px, red, blue",
        "center, circle 10px 10px, red, blue", "center, 10px, red, blue", "circle, center, red, blue", "red"]) {
        gradients.rejects(runner, "-webkit-radial-gradient(" + value + ")");
    }
});

suite.test("-webkit-repeating-linear-gradient()", "repeats the stops in both directions", (runner) => {
    gradients.same(runner, "-webkit-repeating-linear-gradient(left, red 10px, blue 50px)", "linear-gradient(to right, red -30px, blue 10px, red 10px, "
        + "blue 50px, red 50px, blue 90px, red 90px, blue 130px, red 130px, blue 170px, red 170px, blue 210px)");
    gradients.same(runner, "-webkit-repeating-linear-gradient(red, blue 20px, red 40px)", "repeating-linear-gradient(to bottom, red, blue 20px, red 40px)");
    gradients.same(runner, "-webkit-repeating-linear-gradient(180deg, red, blue 40px)", "repeating-linear-gradient(to left, red, blue 40px)");
});

suite.test("-webkit-repeating-radial-gradient()", "repeats the stops of a radial gradient", (runner) => {
    gradients.same(runner, "-webkit-repeating-radial-gradient(red, blue 20px, red 40px)", "repeating-radial-gradient(red, blue 20px, red 40px)");
    const stops = "red, yellow, green 100%, yellow 150%, red 200%";
    gradients.same(runner, "-webkit-repeating-radial-gradient(20px 30px, circle contain, " + stops + ")",
        "repeating-radial-gradient(circle closest-side at 20px 30px, " + stops + ")");
});

suite.test(["-webkit-repeating-linear-gradient()", "-webkit-repeating-radial-gradient()"], "are the last color when the stops have no length", (runner) => {
    gradients.check(runner, "-webkit-repeating-linear-gradient(red 10px, blue 10px)", [[200, 105, BLUE], [200, 150, BLUE], [200, 195, BLUE]]);
    gradients.check(runner, "-webkit-repeating-radial-gradient(red 10px, blue 10px)", [[200, 150, BLUE], [290, 190, BLUE]]);
});

suite.test("-webkit-linear-gradient()", "is an image for the properties that take one", (runner) => {
    const sign = (value) => aliases.sign(runner, SQUARE + " a { " + value + " }");
    assert.notEqual(sign("mask-image: " + FADE), sign(""), "masked");
    assert.equal(sign("-webkit-mask-image: -webkit-linear-gradient(left, black, transparent)"), sign("mask-image: " + FADE), "mask-image");
});

const MAPPED = [
    ["-webkit-box-align", "align-items", "center", "center", "g"],
    ["-webkit-box-flex", "flex-grow", "2", "2", "a"],
    ["-webkit-box-ordinal-group", "order", "2", "2", "a"],
    ["-webkit-box-orient", "flex-direction", "vertical", "column", "g"],
    ["-webkit-box-pack", "justify-content", "center", "center", "g"]
];

for (const [name, standard, value, mapped, target] of MAPPED) {
    suite.test(name, "is mapped to " + standard, (runner) => {
        const plain = aliases.sign(runner, FLEX);
        const expected = aliases.sign(runner, FLEX + " " + target + " { " + standard + ": " + mapped + " }");
        assert.notEqual(expected, plain, standard + " changes the page");
        for (const display of ["flex", "-webkit-box"]) {
            assert.equal(aliases.sign(runner, "g { display: " + display + " } " + target + " { " + name + ": " + value + " }"), expected, display);
        }
    });
}

for (const [value, standard] of [["-webkit-box", "flex"], ["-webkit-flex", "flex"], ["-webkit-inline-box", "inline-flex"], ["-webkit-inline-flex", "inline-flex"]]) {
    suite.test("display", value + " is mapped to " + standard, (runner) => {
        const sign = (display) => aliases.signature.of(runner.render({
            xml: "<r>x<g><a/><b/></g>y</r>",
            css: "a, b { display: block; width: 40px; height: 20px; background: " + RED + " } b { background: " + BLUE + " } g { display: " + display + " }"
        }).page());
        const expected = sign(standard);
        for (const other of ["block", "inline-block", standard === "flex" ? "inline-flex" : "flex"]) {
            assert.notEqual(expected, sign(other), standard + " is not " + other);
        }
        assert.equal(sign(value), expected, value);
    });
}

suite.test("-webkit-text-fill-color", "decides the color of the text, which is the current color by default", (runner) => {
    text.fill(text.text(runner, "color: blue"), "class one", "blue");
    text.fill(text.text(runner, "color: blue; -webkit-text-fill-color: currentcolor"), "currentcolor", "blue");
    text.fill(text.text(runner, "color: red; -webkit-text-fill-color: blue"), "class two", "blue");
    text.fill(text.text(runner, "-webkit-text-fill-color: blue; -webkit-text-fill-color: 3px"), "invalid value", "blue");
});

suite.test("-webkit-text-fill-color", "is inherited, and currentcolor follows the color of each element", (runner) => {
    text.fill(text.text(runner, "color: red", "MMMM", "r { -webkit-text-fill-color: blue }"), "inherited", "blue");
    text.fill(text.text(runner, "color: blue", "MMMM", "r { color: red; -webkit-text-fill-color: currentcolor }"), "inherited currentcolor", "blue");
    text.fill(text.text(runner, "color: red; -webkit-text-fill-color: initial; color: blue", "MMMM", "r { -webkit-text-fill-color: red }"), "initial", "blue");
});

suite.test("-webkit-text-fill-color", "colors only the text", (runner) => {
    const page = text.text(runner, "color: red; border: 10px solid; -webkit-text-fill-color: blue");
    text.fill(page, "text", "blue");
    Expect.color(page.colorAt(105, 110), RED, "the border keeps the current color");
});

suite.test(["-webkit-text-fill-color", "-webkit-text-stroke"], "apply to generated content", (runner) => {
    const page = text.text(runner, "color: red", "", "a::before { content: \"MM\"; -webkit-text-fill-color: blue; -webkit-text-stroke: 2px lime }");
    text.fill(page, "::before", "blue");
    text.stroked(page, "green", 2, "::before");
});

suite.test("-webkit-text-stroke-color", "colors the stroke, with the current color by default", (runner) => {
    text.stroked(text.text(runner, "color: blue; -webkit-text-stroke-width: 2px"), "blue", 2, "initial value");
    const page = text.text(runner, "color: blue; -webkit-text-stroke-width: 2px; -webkit-text-stroke-color: red");
    text.stroked(page, "red", 2, "own color");
    text.fill(page, "the fill", "blue");
    text.stroked(text.text(runner, "color: blue; -webkit-text-stroke-width: 2px", "MMMM", "r { -webkit-text-stroke-color: red }"), "red", 2, "inherited");
    text.stroked(text.text(runner, "-webkit-text-stroke: 2px red; -webkit-text-stroke-color: 1px"), "red", 2, "invalid value");
});

suite.test("-webkit-text-stroke-width", "sets the width of the stroke", (runner) => {
    for (const [value, width] of [["2px", 2], ["thin", 1], ["medium", 3], ["thick", 5], ["0.1em", 2], ["1.5pt", 2], ["calc(1px + 2px)", 3]]) {
        text.stroked(text.text(runner, "-webkit-text-stroke-color: red; -webkit-text-stroke-width: " + value), "red", width, value);
    }
});

suite.test("-webkit-text-stroke-width", "paints no stroke at zero, its initial value", (runner) => {
    text.unstroked(text.text(runner, "-webkit-text-stroke-color: red"), "initial value");
    text.unstroked(text.text(runner, "-webkit-text-stroke-color: red; -webkit-text-stroke-width: 0"), "zero");
});

suite.test("-webkit-text-stroke-width", "rejects negative values, percentages and other keywords", (runner) => {
    for (const value of ["-1px", "10%", "3", "auto", "1px 2px"]) {
        text.stroked(text.text(runner, "-webkit-text-stroke: 2px red; -webkit-text-stroke-width: " + value), "red", 2, value);
    }
});

suite.test("-webkit-text-stroke-width", "is inherited as an absolute length", (runner) => {
    text.stroked(text.text(runner, "font-size: 40px; -webkit-text-stroke-color: red", "MMMM", "r { -webkit-text-stroke-width: 0.1em }"), "red", 2, "inherited");
});

suite.test("-webkit-text-stroke-width", "does not move the text", (runner) => {
    const places = (css) => text.text(runner, css).of("glyph").map((glyph) => Math.round(glyph.x * 100) / 100);
    assert.deepEqual([...new Set(places("-webkit-text-stroke: 5px red"))], places(""));
});

suite.test("-webkit-text-stroke", "sets both longhands in any order", (runner) => {
    for (const value of ["2px red", "red 2px"]) {
        text.stroked(text.text(runner, "-webkit-text-stroke: " + value), "red", 2, value);
    }
    for (const value of ["2px 3px red", "red blue", "2px solid red", "2px, red"]) {
        text.stroked(text.text(runner, "-webkit-text-stroke: 2px red; -webkit-text-stroke: " + value), "red", 2, "invalid " + value);
    }
});

suite.test("-webkit-text-stroke", "resets the longhand that it leaves out", (runner) => {
    text.stroked(text.text(runner, "color: blue; -webkit-text-stroke-color: red; -webkit-text-stroke: 2px"), "blue", 2, "color");
    text.unstroked(text.text(runner, "-webkit-text-stroke-width: 2px; -webkit-text-stroke: red"), "width");
});

suite.test("-webkit-text-stroke", "is inherited", (runner) => {
    text.stroked(text.text(runner, "", "MMMM", "r { -webkit-text-stroke: 2px red }"), "red", 2, "inherited");
    text.unstroked(text.text(runner, "-webkit-text-stroke: initial", "MMMM", "r { -webkit-text-stroke: 2px red }"), "initial");
});

suite.test("-webkit-text-stroke", "draws white text with a black stroke in both examples", (runner) => {
    for (const css of ["color: #fff; -webkit-text-stroke-color: #000; -webkit-text-stroke-width: 1px",
        "-webkit-text-fill-color: #fff; -webkit-text-stroke: thin #000"]) {
        const page = text.text(runner, css, "Serious typography");
        text.fill(page, css, "white");
        text.stroked(page, "black", 1, css);
    }
});

suite.test("::-webkit-input-placeholder", "is a known pseudo-element, so it does not spoil a selector list", (runner) => {
    const page = runner.render({
        xml: "<r><a>x</a></r>", css: "a, a::-webkit-input-placeholder { color: " + RED + " }"
    }).page();
    Expect.color(page.find("x").glyphs[0].color.rgb, RED, "the rest of the list");
    queries.check(runner, [["@supports selector(::-webkit-input-placeholder)", true]]);
});
