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

import { CornerBox } from "../support/CornerBox.mjs";
import { Expect } from "../support/Expect.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const WHITE = "#ffffff";

const suite = new SpecSuite("css-borders-4-contour");
const fixture = new CornerBox();
const all = CornerBox.all;
const BEVEL = "border-radius: 60px; corner-shape: bevel; box-sizing: border-box; ";

function diagonal(...pairs) {
    return pairs.map(([distance, color]) => [distance, distance, color]);
}

function filled(runner, css, child, files = {}) {
    // A child paints over the padding box, or beyond it, to show how its parent clips it.
    return runner.render({
        xml: "<r><a><c/></a></r>", files,
        css: "a { display: block; position: absolute; left: 50px; top: 50px; width: 300px; height: 200px; " + css + " } c { display: block; " + child + " }"
    }).page();
}

suite.test("corner-shape", "superellipse() takes any number", (runner) => {
    // §3.9.6: the half corner is 0.5^K with K = 0.5^|s|, so convex shapes cross the diagonal at 1 - 0.5^K.
    for (const [value, depth] of [["0.5", 0.3875], ["-0.5", 0.6125], ["-1.5", 0.7827], ["1.5", 0.2173], ["10", 0], ["-10", 1], ["calc(1 + 1)", 0.159]]) {
        fixture.check(runner, "border-radius: 60px; corner-shape: superellipse(" + value + ")", all(depth), all(60), value);
    }
});

suite.test("corner-shape", "superellipse() takes one number and nothing else", (runner) => {
    for (const value of ["superellipse(50%)", "superellipse(1 2)", "superellipse(1, 2)", "superellipse(none)", "superellipse"]) {
        fixture.check(runner, "border-radius: 60px; corner-shape: bevel; corner-shape: " + value, all("bevel"), all(60), "invalid " + value);
    }
});

// Points at either side of the curve away from the diagonal, for a radius of 100px. With T = 0.9 the curve of a
// squircle passes 2.6 and 43.8 pixels from the sides, and that of its concave counterpart 56.2 and 97.4.
for (const [shape, points] of [
    ["squircle", [[1.2, 43.8, WHITE], [5, 43.8, RED], [43.8, 1.2, WHITE], [43.8, 5, RED]]],
    ["superellipse(-2)", [[56.2, 94, WHITE], [56.2, 99, RED], [94, 56.2, WHITE], [99, 56.2, RED]]],
    ["bevel", [[20, 77, WHITE], [20, 83, RED], [77, 20, WHITE], [83, 20, RED]]],
    ["scoop", [20, 70].flatMap((angle) => [[97, WHITE], [103, RED]].map(([radius, color]) => [radius * Math.cos((angle * Math.PI) / 180),
        radius * Math.sin((angle * Math.PI) / 180), color]))]
]) {
    suite.test("corner-shape", shape + " follows its superellipse along the whole corner", (runner) => {
        fixture.points(fixture.render(runner, "border-top-left-radius: 100px; corner-shape: " + shape), points, shape);
    });
}

suite.test("corner-shape", "applies to tables and cells with separate borders only", (runner) => {
    const at = (collapse, target) => runner.render({
        xml: "<r><a><b><c/></b></a></r>",
        css: "a { display: table; margin: 100px 0 0 100px; width: 200px; border-spacing: 0; border-collapse: " + collapse + " } b { display: table-row }"
            + " c { display: table-cell; height: 100px } " + target + " { background: red; border-radius: 60px; corner-shape: bevel }"
    }).page();
    for (const target of ["a", "c"]) {
        // Local 22,22 is inside a round corner of 60px and outside its bevel.
        Expect.color(at("separate", target).colorAt(122, 122), WHITE, "separate " + target);
        Expect.color(at("separate", target).colorAt(135, 135), RED, "inside, separate " + target);
        Expect.color(at("collapse", target).colorAt(103, 103), RED, "collapse " + target);
    }
});

suite.test("corner-shape", "applies to generated content", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "a { display: block } a::before { content: \"\"; display: block; width: 100px; height: 100px; background: red; border-radius: 40px;"
            + " corner-shape: bevel }"
    }).page();
    Expect.color(page.colorAt(16, 16), WHITE, "outside the bevel");
    Expect.color(page.colorAt(24, 24), RED, "inside the bevel");
});

suite.test(["corner-shape", "background-clip"], "backgrounds are clipped to the contour of their box", (runner) => {
    // Offset by 20 along its normal, the bevel x + y = 60 becomes x + y = 88.3.
    const css = BEVEL + "border: 20px solid transparent; padding: 20px; background-clip: ";
    fixture.points(fixture.render(runner, css + "border-box"), diagonal([28, WHITE], [32, RED]), "border-box");
    fixture.points(fixture.render(runner, css + "padding-box"), diagonal([42, WHITE], [47, RED]), "padding-box");
    fixture.points(fixture.render(runner, css + "content-box"), diagonal([48, WHITE], [62, RED]), "content-box");
});

suite.test("corner-shape", "clips replaced content", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>", files: { "blue.png": new PngWriter().solid(30, 20, [0, 0, 255]) },
        css: "a { display: block; position: absolute; left: 50px; top: 50px; width: 300px; height: 200px; content: url(blue.png); " + BEVEL + " }"
    }).page();
    fixture.points(page, diagonal([28, WHITE], [32, BLUE], [100, BLUE]), "image");
});

suite.test(["corner-shape", "overflow"], "the overflow area is shaped by the inner contour", (runner) => {
    const page = filled(runner, BEVEL + "border: 20px solid blue; overflow: hidden", "height: 160px; background: " + GREEN);
    fixture.points(page, [...diagonal([28, WHITE], [32, BLUE], [42, BLUE], [47, GREEN]), [22, 100, GREEN]], "clip");
});

suite.test(["corner-shape", "border-width"], "the inner contour is offset by the width of each side", (runner) => {
    // The ends 0,60 and 60,0 of the bevel move by 30 and 10 along its normal, to 21.2,81.2 and 67.1,7.1.
    const page = fixture.render(runner, BEVEL + "border: solid blue; border-width: 10px 30px");
    fixture.points(page, [[28, 28, WHITE], [32, 32, BLUE], [32, 60, BLUE], [32, 68, RED], [60, 12, BLUE], [68, 12, RED], [40, 40, BLUE], [48, 48, RED]],
        "unequal widths");
});

for (const [shape, points] of [
    // The curve is a quarter circle around the corner: its diagonal point is 42.4 outside and 57 inside.
    ["scoop", diagonal([39, WHITE], [45, BLUE], [53, BLUE], [60, RED])],
    // The ends of the inner curve are at 19.9,61.9 and 61.9,19.9, so it crosses the diagonal at 26.6.
    ["squircle", diagonal([8, WHITE], [12, BLUE], [22, BLUE], [30, RED])],
    ["notch", [[55, 55, WHITE], [57, 30, WHITE], [10, 100, BLUE], [150, 10, BLUE], [100, 100, RED]]]
]) {
    suite.test(["corner-shape", "border-width"], "draws the border between the contours of a " + shape, (runner) => {
        fixture.points(fixture.render(runner, "border-radius: 60px; box-sizing: border-box; border: 20px solid blue; corner-shape: " + shape), points, shape);
    });
}

suite.test(["corner-shape", "border-style"], "both lines of a double border follow the shape", (runner) => {
    // From x + y = 60 to x + y = 102.4, in thirds that meet at 74.1 and 88.3.
    const page = fixture.render(runner, BEVEL + "border: 30px double blue");
    fixture.points(page, diagonal([28, WHITE], [33.5, BLUE], [40.5, RED], [47.5, BLUE], [54, RED]), "double");
});

suite.test("corner-shape", "does not shape a border image", (runner) => {
    const page = fixture.render(runner, "border-radius: 60px; corner-shape: notch; box-sizing: border-box; border: 20px solid transparent;"
        + " border-image: linear-gradient(blue, blue) 1");
    fixture.points(page, diagonal([2, BLUE], [18, BLUE], [25, WHITE], [65, RED]), "image over a notch");
});

suite.test(["corner-shape", "outline-offset"], "the outline keeps its offset along the shape", (runner) => {
    // At 10 and 20 along the normal the bevel x + y = 60 is x + y = 45.9 and x + y = 31.7.
    const page = fixture.render(runner, BEVEL + "outline: 10px solid blue; outline-offset: 10px");
    fixture.points(page, [...diagonal([11, WHITE], [19.5, BLUE], [27, WHITE], [32, RED]), [150, -15, BLUE], [150, -5, WHITE]], "outline");
});

suite.test(["corner-shape", "overflow-clip-margin"], "the overflow clip edge is offset along the axes", (runner) => {
    // The radius of 70px starts at -10,-10, which gives x + y = 50; along the normal it would be 45.9.
    const page = filled(runner, BEVEL + "overflow: clip; overflow-clip-margin: 10px", "margin: -30px; height: 260px; background: blue");
    fixture.points(page, [...diagonal([24, WHITE], [27, BLUE]), [150, -5, BLUE], [150, -15, WHITE]], "clip margin");
});

suite.test(["corner-shape", "box-shadow"], "an inner shadow follows the shape, offset along the axes", (runner) => {
    // The radius of 50px starts at 10,10, which gives x + y = 70; along the normal it would be 74.1.
    const page = fixture.render(runner, BEVEL + "box-shadow: inset 0 0 0 10px " + GREEN);
    fixture.points(page, [...diagonal([28, WHITE], [32.5, GREEN], [36.5, RED]), [5, 100, GREEN], [15, 100, RED]], "inset");
});

suite.test(["corner-shape", "box-shadow-spread"], "the spread of a scooped shadow is offset along the axes", (runner) => {
    // The circle of 70px around -10,-10 crosses the diagonal at 39.5, and that of the box at 42.4.
    const page = fixture.render(runner, "border-radius: 60px; corner-shape: scoop; box-shadow: 0 0 0 10px " + GREEN);
    fixture.points(page, diagonal([38, WHITE], [41, GREEN], [44, RED]), "spread");
});

const OPPOSITE = "border-top-left-radius: 80%; border-bottom-right-radius: 80%; corner-shape: ";

suite.test("corner-shape", "opposite scoops are scaled by the highest factor that keeps them apart", (runner) => {
    // Both curves meet in the centre of the box, at 150,100.
    const page = fixture.render(runner, OPPOSITE + "scoop");
    fixture.points(page, [[144, 96, WHITE], [156, 104, WHITE], [180, 80, RED], [120, 120, RED]], "scoop");
});

suite.test("corner-shape", "opposite notches are scaled until their corners meet", (runner) => {
    const page = fixture.render(runner, OPPOSITE + "notch");
    fixture.points(page, [[144, 96, WHITE], [156, 104, WHITE], [156, 96, RED], [144, 104, RED]], "notch");
});

suite.test("corner-shape", "a concave corner and an opposite one of another shape take the same factor", (runner) => {
    // On the diagonal the scoop reaches 0.707f and the bevel 0.5f of the box, so f = 0.828 and they meet at 0.586.
    const page = fixture.render(runner, "border-top-left-radius: 100%; border-bottom-right-radius: 100%; corner-top-left-shape: scoop;"
        + " corner-bottom-right-shape: bevel");
    fixture.points(page, [[168, 112, WHITE], [180, 120, WHITE], [225, 80, RED], [120, 150, RED]], "scoop and bevel");
});

suite.test("corner-shape", "the top right and bottom left corners are kept apart too", (runner) => {
    const page = fixture.render(runner, "border-top-right-radius: 80%; border-bottom-left-radius: 80%; corner-shape: scoop");
    fixture.points(page, [[156, 96, WHITE], [144, 104, WHITE], [120, 80, RED], [180, 120, RED]], "scoop");
});

suite.test("corner-shape", "the factor of two opposite corners scales the four radii", (runner) => {
    // The notches of 80% are scaled by 0.625, which leaves 12.5% of the 20% at the top right.
    const page = fixture.render(runner, "border-radius: 80% 20% 80% 0; corner-shape: notch");
    fixture.points(page, [[144, 96, WHITE], [156, 96, RED], [270, 20, WHITE], [252, 32, RED]], "top right");
});

// In these cases the box is placed so that its shadow or clip edge starts at 50,50, the origin of the points.
suite.test(["box-shadow", "border-radius"], "a radius that covers most of the box grows by nearly all of the spread", (runner) => {
    // Coverage is 2 * 24 / 50 = 0.96, so the radius is 24 + 100 * (1 - 0.76^3 * (1 - 0.96^3)) = 118.9.
    const page = fixture.render(runner, "left: 150px; top: 150px; width: 50px; height: 50px; border-radius: 24px; box-shadow: 0 0 0 100px " + GREEN);
    fixture.points(page, diagonal([29, WHITE], [40, GREEN]), "118.9px");
});

suite.test(["box-shadow", "border-radius"], "the shadow of a circle is a circle whatever its spread", (runner) => {
    const page = fixture.render(runner, "left: 150px; top: 150px; width: 50px; height: 50px; border-radius: 50%; box-shadow: 0 0 0 100px " + GREEN);
    fixture.points(page, [...diagonal([33, WHITE], [40, GREEN]), [125, 2, GREEN], [2, 125, GREEN]], "125px");
});

suite.test(["box-shadow", "border-radius"], "each dimension of a radius is adjusted by itself", (runner) => {
    // Coverage is 0.2, and the radii of 40px and 10px become 89.6px and 34.6px.
    const page = fixture.render(runner, "left: 100px; top: 100px; width: 100px; height: 100px; border-radius: 40px / 10px; box-shadow: 0 0 0 50px "
        + GREEN);
    fixture.points(page, [[20, 7, WHITE], [30, 12, GREEN], [7, 20, WHITE], [12, 30, GREEN]], "89.6px by 34.6px");
});

suite.test(["overflow-clip-margin", "border-radius"], "the overflow clip edge of a circle is a circle whatever its margin", (runner) => {
    const page = filled(runner, "left: 150px; top: 150px; width: 50px; height: 50px; border-radius: 50%; overflow: clip; overflow-clip-margin: 100px",
        "margin: -150px; height: 350px; background: blue");
    fixture.points(page, [...diagonal([33, WHITE], [40, BLUE]), [125, 2, BLUE], [125, -5, WHITE]], "125px");
});

suite.test("border-shape", "the half border box is halfway through the border of each side", (runner) => {
    const page = fixture.render(runner, "background: none; box-sizing: border-box; border: solid blue; border-width: 10px 10px 10px 40px;"
        + " border-shape: inset(0px)");
    fixture.points(page, [[12, 100, WHITE], [17, 100, BLUE], [23, 100, BLUE], [28, 100, WHITE], [150, 2, BLUE], [150, 8, BLUE], [150, 13, WHITE]],
        "stroke of the top width");
});

suite.test("border-shape", "with two shapes the border takes the color of the first side that has a style", (runner) => {
    const page = fixture.render(runner, "background: none; box-sizing: border-box; border-width: 1px; border-style: none solid solid solid;"
        + " border-color: red red red blue; border-shape: inset(0px) inset(40px) border-box");
    fixture.points(page, [[10, 100, BLUE], [150, 20, BLUE], [290, 100, BLUE], [150, 180, BLUE], [60, 100, WHITE]], "inline-start");
});

suite.test(["border-shape", "box-shadow"], "with two shapes outer shadows follow the first and inner ones the second", (runner) => {
    const page = fixture.render(runner, "background: none; box-sizing: border-box; border: 1px solid blue; border-shape: inset(20px) inset(49px);"
        + " box-shadow: 0 0 0 10px " + GREEN + ", inset 0 0 0 10px red");
    fixture.points(page, [[5, 100, WHITE], [15, 100, GREEN], [25, 100, BLUE], [45, 100, BLUE], [55, 100, RED], [65, 100, WHITE]], "both");
});

suite.test("border-shape", "layout uses the border widths and ignores the shape", (runner) => {
    const page = runner.render({
        xml: "<r><a><c/></a><b/></r>",
        css: "a { display: block; width: 200px; height: 40px; border: 10px solid blue; border-shape: inset(0px) inset(0px) } "
            + "c { display: block; height: 40px; background: " + GREEN + " } b { display: block; height: 40px; background: red }"
    }).page();
    Expect.box(page.box(GREEN), { x: 10, y: 10, width: 200, height: 40 }, "content");
    Expect.box(page.box(RED), { y: 60, height: 40 }, "next box");
});

suite.test(["border-shape", "overflow"], "with two shapes the inner one clips the content", (runner) => {
    // The inner circle is placed in the padding box, so its centre is at 160,110 of the border box.
    const page = filled(runner, "box-sizing: border-box; border: 10px solid blue; overflow: hidden; border-shape: inset(0px) circle(50px at 150px 100px)",
        "height: 180px; background: " + GREEN);
    fixture.points(page, [[160, 110, GREEN], [160, 65, GREEN], [100, 110, BLUE], [160, 50, BLUE], [5, 5, BLUE]], "clip");
});

suite.test("border-shape", "takes a box only after its shape, and none by itself", (runner) => {
    for (const value of ["none inset(0px)", "border-box", "border-box inset(0px)", "inset(0px) border-box border-box", "inset(0px) / inset(0px)",
        "inset(0px), inset(0px)"]) {
        const page = fixture.render(runner, "border-shape: inset(40px); border-shape: " + value);
        fixture.points(page, [[20, 100, WHITE], [60, 100, RED]], "invalid " + value);
    }
});
