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
const BLACK = "#000000";
const WHITE = "#ffffff";
const YELLOW = "#ffff00";
const CYAN = "#00ffff";
const MAGENTA = "#ff00ff";
const GRAY = "#808080";

const PNG = new PngWriter();

const NINE = PNG.image(30, 30, (x, y) => {
    const column = Math.floor(x / 10);
    const row = Math.floor(y / 10);
    if (column === 1 && row === 1) {
        return [0, 0, 255];
    }
    return column === 1 || row === 1 ? [0, 255, 0] : [255, 0, 0];
});
const SLICED = "border-image-source: url(nine.png); border-image-slice: 10; ";

class Decorations {
    render(runner, css, files = {}) {
        return runner.render({
            xml: "<r><a/></r>", files: { "nine.png": NINE, ...files },
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 200px; height: 100px; " + css + " }"
        }).page();
    }

    child(runner, parent, own) {
        return runner.render({
            xml: "<r><p><a/></p></r>", files: { "nine.png": NINE },
            css: "p { display: contents; " + parent + " } a { display: block; position: absolute; left: 100px; top: 100px;"
                + " width: 200px; height: 100px; " + own + " }"
        }).page();
    }

    colors(page, points, message) {
        for (const [x, y, color] of points) {
            Expect.color(page.colorAt(x, y), color, message + " at " + x + "," + y);
        }
    }

    light(page, x, y) {
        return page.colorAt(x, y).reduce((sum, value) => sum + value, 0) / 3;
    }

    top(page, x) {
        for (let y = 0.25; y < 200; y += 0.5) {
            if (page.colorAt(x, y).join() === "1,0,0") {
                return y;
            }
        }
        throw new Error("Nothing red at " + x);
    }

    curve(page, corner, rx, ry, message) {
        // On the diagonal of its box an ellipse is at 1 - 1/sqrt(2) = 0.293 of each radius.
        const [x, y, right, down] = corner;
        Expect.color(page.colorAt(x + right * rx * 0.27, y + down * ry * 0.27), WHITE, message + " outside the curve");
        Expect.color(page.colorAt(x + right * rx * 0.32, y + down * ry * 0.32), RED, message + " inside the curve");
    }
}

const suite = new SpecSuite("css-borders-4-decorations");
const fixture = new Decorations();

suite.test("border-radius", "applies to the first line", (runner) => {
    const page = runner.render({
        xml: "<r><a>aaaa bbbb</a></r>",
        css: "a { display: block; width: 60px; line-height: 60px } a::first-line { background: red; border-radius: 10px }"
    }).page();
    const top = fixture.top(page, 24);
    fixture.colors(page, [[24, 30, RED], [1, top + 1, WHITE]], "radius");
});

suite.test(["border", "border-image", "box-shadow", "border-radius"], "apply to the first letter", (runner) => {
    const at = (css) => runner.render({
        xml: "<r><a>MM</a></r>",
        css: "a { display: block; margin-left: 20px; line-height: 100px } a::first-letter { " + css + " }"
    }).page();
    // The letter is 12px wide, between borders of 5px.
    fixture.colors(at("border: 5px solid blue"), [[22, 50, BLUE], [30, 50, WHITE], [40, 50, BLUE], [50, 50, WHITE]], "border");
    fixture.colors(at("border: 5px solid transparent; border-image: linear-gradient(blue, blue) 1"), [[22, 50, BLUE], [40, 50, BLUE]], "border-image");
    fixture.colors(at("box-shadow: 100px 0 red"), [[126, 50, RED], [140, 50, WHITE]], "box-shadow");
    const rounded = at("padding: 20px; background: red; border-radius: 20px");
    const top = fixture.top(rounded, 46);
    fixture.colors(rounded, [[46, 50, RED], [22, 50, RED], [22, top + 2, WHITE]], "border-radius");
});

for (const [property, value, base, x, y, inherited, initial] of [
    ["border-color", RED, "border: 10px solid; ", 105, 150, RED, BLACK],
    ["border-style", "solid", "border-width: 10px; border-color: blue; ", 105, 150, BLUE, WHITE],
    ["border-top-color", RED, "border: 10px solid; ", 150, 105, RED, BLACK],
    ["border-radius", "40px", "background: red; ", 105, 105, WHITE, RED],
    ["border-bottom-right-radius", "40px", "background: red; ", 295, 195, WHITE, RED],
    ["box-shadow", "20px 0 red", "", 310, 150, RED, WHITE],
    ["border-image", "url(nine.png) 10", "border: 10px solid blue; ", 105, 105, RED, BLUE],
    ["border-image-source", "url(nine.png)", "border: 10px solid blue; border-image-slice: 10; ", 105, 105, RED, BLUE],
    ["border-image-slice", "10", "border: 10px solid; border-image-source: url(nine.png); ", 150, 105, GREEN, WHITE],
    ["border-image-width", "20px", "border: 10px solid; " + SLICED, 115, 115, RED, WHITE],
    ["border-image-outset", "20px", "border: 10px solid; " + SLICED, 85, 85, RED, WHITE]
]) {
    suite.test(property, "is not inherited and takes the CSS wide keywords", (runner) => {
        const at = (own) => fixture.child(runner, property + ": " + value, base + own).colorAt(x, y);
        Expect.color(at(property + ": inherit"), inherited, "inherit");
        Expect.color(at(""), initial, "not inherited");
        for (const keyword of ["initial", "unset"]) {
            Expect.color(at(property + ": " + value + "; " + property + ": " + keyword), initial, keyword);
        }
    });
}

suite.test("border-width", "computes to zero when the style is none or hidden", (runner) => {
    for (const style of ["none", "hidden"]) {
        const page = fixture.child(runner, "border: 10px " + style, "border-style: solid; border-color: blue; border-width: inherit");
        assert.equal(page.fills(BLUE).length + page.strokes(BLUE).length, 0, "inherited from " + style);
    }
    const plain = fixture.child(runner, "border: 10px solid", "border-style: solid; border-color: blue; border-width: inherit");
    fixture.colors(plain, [[105, 150, BLUE]], "inherited from solid");
});

suite.test("border", "is the same as the five rules of the example", (runner) => {
    const sides = ["top", "right", "bottom", "left"].map((side) => "border-" + side + ": solid red; ").join("");
    for (const css of ["border: solid red", sides + "border-image: none"]) {
        const page = fixture.render(runner, SLICED + css);
        fixture.colors(page, [[101.5, 150, RED], [104, 150, WHITE], [150, 101.5, RED], [304.5, 150, RED], [150, 204.5, RED]], css);
    }
});

suite.test("border-left", "takes its color from the color property wherever that is set, as in the example", (runner) => {
    const page = fixture.render(runner, "border-style: solid; border-color: red; border-left: double; color: black");
    fixture.colors(page, [[100.4, 150, BLACK], [150, 101.5, RED], [304.5, 150, RED], [150, 204.5, RED]], "blockquote");
});

suite.test("border-style", "dotted draws round dots and dashed draws square ended dashes", (runner) => {
    const covered = (page, y) => {
        let count = 0;
        for (let x = 125; x < 275; x += 0.5) {
            count += page.colorAt(x, y).join() === "0,0,1" ? 1 : 0;
        }
        return count;
    };
    const dotted = fixture.render(runner, "border-top: 20px dotted blue");
    // Half a pixel into a dot of 20px its chord is 6px, against the 20px of its middle.
    assert.ok(covered(dotted, 110) > 0 && covered(dotted, 110) < 300, "dots and gaps");
    assert.ok(covered(dotted, 100.5) < covered(dotted, 110) / 2, "dots are narrow at the top");
    assert.ok(covered(dotted, 119.5) < covered(dotted, 110) / 2, "dots are narrow at the bottom");
    const dashed = fixture.render(runner, "border-top: 20px dashed blue");
    assert.ok(covered(dashed, 110) > 0 && covered(dashed, 110) < 300, "dashes and gaps");
    Expect.near(covered(dashed, 100.5), covered(dashed, 110), "dashes are as wide at the top", 2);
    Expect.near(covered(dashed, 119.5), covered(dashed, 110), "dashes are as wide at the bottom", 2);
});

suite.test("border-style", "double draws two lines and a space that add up to the border width", (runner) => {
    const page = fixture.render(runner, "border-top: 12px double blue");
    const runs = [];
    for (let y = 98.05; y < 115; y += 0.1) {
        const color = page.colorAt(200, y).join();
        if (runs.length === 0 || runs[runs.length - 1].color !== color) {
            runs.push({ color, start: y });
        }
    }
    assert.deepEqual(runs.map((run) => run.color), ["1,1,1", "0,0,1", "1,1,1", "0,0,1", "1,1,1"], "line, space, line");
    Expect.near(runs[1].start, 100, "outer edge");
    Expect.near(runs[4].start, 112, "inner edge");
});

suite.test("border-style", "inset looks sunken and outset raised", (runner) => {
    const at = (style) => {
        const page = fixture.render(runner, "border: 20px " + style + " " + GRAY);
        return { top: fixture.light(page, 220, 110), left: fixture.light(page, 110, 170), bottom: fixture.light(page, 220, 230),
            right: fixture.light(page, 330, 170) };
    };
    const inset = at("inset");
    assert.ok(inset.top < inset.bottom && inset.left < inset.right, "inset is dark at the top and left " + JSON.stringify(inset));
    const outset = at("outset");
    assert.ok(outset.top > outset.bottom && outset.left > outset.right, "outset is light at the top and left " + JSON.stringify(outset));
});

suite.test("border-style", "groove looks carved and ridge coming out", (runner) => {
    const at = (style) => {
        const page = fixture.render(runner, "border: 20px " + style + " " + GRAY);
        return { topOuter: fixture.light(page, 220, 105), topInner: fixture.light(page, 220, 115), bottomOuter: fixture.light(page, 220, 235),
            bottomInner: fixture.light(page, 220, 225) };
    };
    const groove = at("groove");
    assert.ok(groove.topOuter < groove.topInner && groove.bottomOuter > groove.bottomInner, "groove " + JSON.stringify(groove));
    const ridge = at("ridge");
    assert.ok(ridge.topOuter > ridge.topInner && ridge.bottomOuter < ridge.bottomInner, "ridge " + JSON.stringify(ridge));
});

suite.test("border-style", "inset is ridge and outset is groove in collapsed tables", (runner) => {
    const at = (style) => {
        const page = runner.render({
            xml: "<r><t><w><c/></w></t></r>",
            css: "t { display: table; position: absolute; left: 100px; top: 100px; border-collapse: collapse } w { display: table-row }"
                + " c { display: table-cell; width: 100px; height: 60px; padding: 0; border: 20px " + style + " " + GRAY + " }"
        }).page();
        const colors = [];
        for (let y = 91; y < 210; y += 3) {
            colors.push(page.colorAt(160, y).map((value) => value.toFixed(3)).join());
        }
        return colors;
    };
    const ridge = at("ridge");
    const groove = at("groove");
    assert.notDeepEqual(ridge, groove, "ridge and groove differ");
    assert.deepEqual(at("inset"), ridge, "inset");
    assert.deepEqual(at("outset"), groove, "outset");
});

suite.test("border-style", "hidden suppresses the border of the adjoining cell and none does not", (runner) => {
    const at = (style) => runner.render({
        xml: "<r><t><w><c/><d/></w></t></r>",
        css: "t { display: table; position: absolute; left: 100px; top: 100px; border-collapse: collapse } w { display: table-row }"
            + " c, d { display: table-cell; width: 50px; height: 50px; padding: 0 } c { border-right: 10px solid red } d { border-left: 10px "
            + style + " blue }"
    }).page();
    const painted = (page) => page.fills(RED).length + page.strokes(RED).length;
    assert.equal(painted(at("hidden")), 0, "hidden");
    assert.ok(painted(at("none")) > 0, "none");
});

suite.test("border", "is drawn in front of the background and behind the content", (runner) => {
    const page = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 200px; height: 100px; border: 10px solid blue; background: red }"
            + " b { display: block; margin: -10px; height: 30px; background: " + GREEN + " }"
    }).page();
    fixture.colors(page, [[105, 105, GREEN], [105, 150, BLUE], [150, 150, RED], [315, 125, GREEN]], "layers");
});

suite.test("border", "does not apply to ruby annotation containers", (runner) => {
    const page = runner.render({
        xml: "<r><a><b>xx</b><c><d>y</d></c></a></r>",
        css: "a { display: ruby } b { display: ruby-base } c { display: ruby-text-container; border: 5px solid blue } d { display: ruby-text }"
    }).page();
    assert.equal(page.fills(BLUE).length + page.strokes(BLUE).length, 0, "no border");
});

suite.test("border-radius", "two radii are two corners and an oval needs a slash", (runner) => {
    const at = (radius) => fixture.render(runner, "left: 50px; top: 50px; width: 13em; height: 8em; border: solid red 1em; border-radius: " + radius);
    const corners = [[50, 50, 1, 1], [350, 50, -1, 1], [350, 250, -1, -1], [50, 250, 1, -1]];
    // The example text expects an oval, but without a slash the grammar gives radii of 150px and 100px to
    // alternate corners, reduced by 200 / 250 to 120px and 80px.
    const example = at("7.5em 5em");
    corners.forEach((corner, i) => fixture.curve(example, corner, i % 2 === 0 ? 120 : 80, i % 2 === 0 ? 120 : 80, "corner " + i));
    const oval = at("7.5em / 5em");
    corners.forEach((corner, i) => fixture.curve(oval, corner, 150, 100, "oval corner " + i));
});

suite.test("border-radius", "sets the eight radii of the example", (runner) => {
    const page = fixture.render(runner, "background: red; border-radius: 2em 1em 4em / 0.5em 3em");
    const same = fixture.render(runner, "background: red; border-top-left-radius: 2em 0.5em; border-top-right-radius: 1em 3em;"
        + " border-bottom-right-radius: 4em 0.5em; border-bottom-left-radius: 1em 3em");
    for (const [each, name] of [[page, "shorthand"], [same, "longhands"]]) {
        fixture.curve(each, [100, 100, 1, 1], 40, 10, name + " top left");
        fixture.curve(each, [300, 100, -1, 1], 20, 60, name + " top right");
        fixture.curve(each, [300, 200, -1, -1], 80, 10, name + " bottom right");
        fixture.curve(each, [100, 200, 1, -1], 20, 60, name + " bottom left");
    }
});

suite.test("border-radius", "percentages refer to the border box", (runner) => {
    const page = fixture.render(runner, "width: 160px; height: 60px; padding: 10px; border: 10px solid transparent; background: red;"
        + " border-top-left-radius: 25% 50%");
    fixture.curve(page, [100, 100, 1, 1], 50, 50, "25% of 200px and 50% of 100px");
});

suite.test("border-radius", "borders of different widths give an elliptical inner curve", (runner) => {
    const page = fixture.render(runner, "border: solid blue; border-width: 10px 30px; border-radius: 60px; background: red");
    // The inner radii are 60 - 30 = 30px across and 60 - 10 = 50px down from the padding corner at 130,110.
    fixture.colors(page, [[130 + 30 * 0.26, 110 + 50 * 0.26, BLUE], [130 + 30 * 0.33, 110 + 50 * 0.33, RED], [115, 115, WHITE], [120, 120, BLUE]],
        "inner curve");
});

suite.test("border-radius", "a curve that reaches the opposite sides leaves less than a quarter of the inner ellipse", (runner) => {
    const page = fixture.render(runner, "width: 70px; height: 70px; border: solid 30px blue; border-top-right-radius: 100%; background: red");
    // Both arcs have their centre at 100,230: the outer one has a radius of 130px and the inner one of 100px.
    fixture.colors(page, [[195, 135, WHITE], [190, 140, BLUE], [173, 157, BLUE], [168, 162, RED], [115, 150, BLUE], [150, 215, BLUE], [135, 195, RED]],
        "partial curve");
});

suite.test("border-radius", "curves the margin edge by the radius plus the margin, less for small radii", (runner) => {
    const at = (radius) => runner.render({
        xml: "<r><a/>xx</r>",
        css: "a { float: left; width: 60px; height: 60px; margin: 20px; border-radius: " + radius + "px; shape-outside: margin-box }"
    }).page().find("xx").x;
    // The first line ends at 20px, where a corner of radius R reaches 100 - R + sqrt(R^2 - (R - 20)^2).
    Expect.near(at(0), 100, "sharp corner");
    Expect.near(at(30), 90, "30px plus 20px");
    Expect.near(at(10), 72.5 + Math.sqrt(27.5 * 27.5 - 7.5 * 7.5), "10px plus 20px multiplied by 0.875", 0.3);
});

suite.test("border-radius", "clips the content to the curved padding edge when neither axis is visible", (runner) => {
    const at = (css) => runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 200px; height: 100px; border-radius: 60px; " + css
            + " } b { display: block; height: 100px; background: blue }"
    }).page();
    // The padding corner is at 120,120 with radii of 40px, so the curve crosses the diagonal at 131.7.
    const bordered = at("border: 20px solid red; overflow: hidden");
    fixture.colors(bordered, [[126, 126, RED], [135, 135, BLUE], [121, 170, BLUE]], "padding edge");
    fixture.colors(at("overflow: clip"), [[105, 105, WHITE], [120, 120, BLUE]], "both axes clipped");
    fixture.colors(at("overflow-x: clip; overflow-y: visible"), [[103, 103, BLUE]], "one axis visible");
    fixture.colors(at("overflow: visible"), [[103, 103, BLUE]], "both axes visible");
});

suite.test("border-radius", "clips replaced content to the curved content edge", (runner) => {
    const page = fixture.render(runner, "content: url(blue.png); padding: 20px; border-radius: 60px", { "blue.png": PNG.solid(20, 10, [0, 0, 255]) });
    fixture.colors(page, [[126, 126, WHITE], [135, 135, BLUE], [121, 170, BLUE]], "content edge");
});

suite.test("border-radius", "rounds the background of a box without a border as in the example", (runner) => {
    const page = fixture.render(runner, "width: 160px; height: 60px; background: red; border-radius: 1em; padding: 1em");
    fixture.curve(page, [100, 100, 1, 1], 20, 20, "top left");
    fixture.curve(page, [300, 200, -1, -1], 20, 20, "bottom right");
});

suite.test(["border-radius", "border-style"], "every style follows the curve", (runner) => {
    for (const style of ["dotted", "dashed", "solid", "double", "groove", "ridge", "inset", "outset"]) {
        const page = fixture.render(runner, "border: 20px " + style + " #4060a0; border-radius: 60px");
        const painted = (radius) => {
            let count = 0;
            for (let angle = 182; angle < 270; angle += 2) {
                const turn = (angle * Math.PI) / 180;
                count += page.colorAt(160 + radius * Math.cos(turn), 160 + radius * Math.sin(turn)).join() === "1,1,1" ? 0 : 1;
            }
            return count;
        };
        assert.ok(painted(44) + painted(50) + painted(56) > 0, style + " is painted between the curves");
        assert.equal(painted(62), 0, style + " paints nothing outside the outer curve");
        assert.equal(painted(38), 0, style + " paints nothing inside the inner curve");
    }
});

suite.test(["border-radius", "border-color"], "color transitions stay within the corner", (runner) => {
    const css = "border-style: solid; border-color: red green green blue; ";
    const round = fixture.render(runner, css + "border-width: 10px; border-radius: 40px");
    fixture.colors(round, [[141, 105, RED], [105, 141, BLUE]], "rectangle of the radii");
    const thick = fixture.render(runner, css + "border-width: 20px; border-radius: 5px");
    fixture.colors(thick, [[121, 103, RED], [121, 117, RED], [103, 121, BLUE], [117, 121, BLUE]], "rectangle up to the padding corner");
});

suite.test("border-radius", "reduces all the radii by the same factor as in the example", (runner) => {
    const at = (height) => fixture.render(runner, "font-size: 40px; box-sizing: border-box; width: 5em; height: " + height
        + "; background: red; border-radius: 0.5em 2em 0.5em 2em");
    const enough = at("2.5em");
    fixture.curve(enough, [100, 100, 1, 1], 20, 20, "2.5em, 0.5em corner");
    fixture.curve(enough, [300, 100, -1, 1], 80, 80, "2.5em, 2em corner");
    const reduced = at("2em");
    fixture.curve(reduced, [100, 100, 1, 1], 16, 16, "2em, 0.5em corner");
    fixture.curve(reduced, [300, 100, -1, 1], 64, 64, "2em, 2em corner");
    fixture.curve(reduced, [300, 180, -1, -1], 16, 16, "2em, opposite 0.5em corner");
});

suite.test("border-radius", "applies to inline tables with separate borders only", (runner) => {
    const corner = (collapse) => runner.render({
        xml: "<r><a><b><c/></b></a></r>",
        css: "a { display: inline-table; margin: 100px 0 0 100px; width: 200px; border-spacing: 0; border-collapse: " + collapse
            + "; background: red; border-radius: 40px } b { display: table-row } c { display: table-cell; height: 100px }"
    }).page();
    const top = (page) => page.box(RED).y;
    const separate = corner("separate");
    fixture.colors(separate, [[103, top(separate) + 3, WHITE], [200, top(separate) + 50, RED]], "separate");
    const collapsed = corner("collapse");
    fixture.colors(collapsed, [[103, top(collapsed) + 3, RED]], "collapse");
});

suite.test("border-image-slice", "cuts the image at four different percentages as in the diagram", (runner) => {
    const colors = [[[255, 0, 0], [255, 255, 0], [0, 255, 0]], [[0, 0, 0], [128, 128, 128], [0, 255, 255]], [[128, 128, 128], [255, 0, 255], [0, 0, 255]]];
    const image = PNG.image(100, 100, (x, y) => colors[y < 25 ? 0 : y < 88 ? 1 : 2][x < 20 ? 0 : x < 70 ? 1 : 2]);
    const page = fixture.render(runner, "border-image: url(cuts.png) 25% 30% 12% 20% / 20px", { "cuts.png": image });
    fixture.colors(page, [[101, 101, RED], [119, 119, RED], [121, 101, YELLOW], [279, 119, YELLOW], [281, 101, GREEN], [299, 119, GREEN],
        [299, 121, CYAN], [281, 179, CYAN], [281, 181, BLUE], [299, 199, BLUE], [121, 199, MAGENTA], [279, 181, MAGENTA], [101, 181, GRAY],
        [119, 199, GRAY], [101, 121, BLACK], [119, 179, BLACK], [200, 150, WHITE]], "nine regions");
});

suite.test("border-image-slice", "refuses negative percentages, lengths and a repeated fill", (runner) => {
    for (const value of ["-10%", "10 -10", "fill", "fill 10 fill", "10 fill 10"]) {
        const page = fixture.render(runner, "border: 10px solid; " + SLICED + "border-image-slice: " + value);
        fixture.colors(page, [[105, 105, RED], [150, 105, GREEN], [150, 150, WHITE]], "invalid " + value);
    }
});

suite.test("border-image-slice", "the middle takes the scale of the bottom or right when the top or left has none", (runner) => {
    // The middle column is green in its first half and blue in the second.
    const across = PNG.image(30, 30, (x) => (x < 10 || x >= 20 ? [255, 0, 0] : x < 15 ? [0, 255, 0] : [0, 0, 255]));
    const down = PNG.image(30, 30, (x, y) => (y < 10 || y >= 20 ? [255, 0, 0] : y < 15 ? [0, 255, 0] : [0, 0, 255]));
    const files = { "across.png": across, "down.png": down };
    // Doubled, a tile is 20px, and the centred one starts at 190,140.
    const bottom = fixture.render(runner, "border-image: url(across.png) 0 10 10 10 fill / 20px repeat", files);
    fixture.colors(bottom, [[192, 150, GREEN], [198, 150, GREEN], [202, 150, BLUE], [207, 150, BLUE], [212, 150, GREEN]], "scale of the bottom");
    const right = fixture.render(runner, "border-image: url(down.png) 10 10 10 0 fill / 20px repeat", files);
    fixture.colors(right, [[200, 142, GREEN], [200, 148, GREEN], [200, 152, BLUE], [200, 157, BLUE], [200, 123, GREEN]], "scale of the right");
});

suite.test("border-image-slice", "the middle is not scaled when no edge gives a scale", (runner) => {
    const image = PNG.image(30, 30, (x) => (x < 10 || x >= 20 ? [255, 0, 0] : x < 15 ? [0, 255, 0] : [0, 0, 255]));
    const page = fixture.render(runner, "border-image: url(across.png) 0 fill / 20px repeat", { "across.png": image });
    // The whole image is the middle, and its centred tile covers 185 to 215.
    fixture.colors(page, [[190, 150, RED], [197, 150, GREEN], [203, 150, BLUE], [210, 150, RED], [227, 150, GREEN], [110, 110, WHITE], [200, 110, WHITE]],
        "natural size");
});

suite.test("border-image-width", "is zero by default without a border style", (runner) => {
    const page = fixture.render(runner, "border: 10px none; " + SLICED);
    assert.equal(page.images().length, 0, "nothing drawn");
    fixture.colors(page, [[105, 105, WHITE], [95, 95, WHITE]], "nothing seen");
    const numbers = fixture.render(runner, "border: 10px none; " + SLICED + "border-image-width: 10px; border-image-outset: 2");
    fixture.colors(numbers, [[105, 105, RED], [95, 105, WHITE], [150, 105, GREEN]], "an outset of twice zero");
});

suite.test(["border-image-width", "border-image-outset"], "numbers multiply the border width of each side", (runner) => {
    const css = "width: 160px; height: 80px; border: solid; border-width: 10px 20px; " + SLICED;
    const width = fixture.render(runner, css + "border-image-width: 2");
    fixture.colors(width, [[138, 118, RED], [142, 118, GREEN], [138, 122, GREEN], [142, 122, WHITE]], "width");
    const outset = fixture.render(runner, css + "border-image-outset: 1");
    fixture.colors(outset, [[82, 92, RED], [98, 98, RED], [102, 98, GREEN], [98, 102, GREEN], [102, 102, WHITE], [318, 208, RED]], "outset");
    const zero = fixture.render(runner, css + "border-image-width: 0");
    fixture.colors(zero, [[105, 105, WHITE], [150, 105, WHITE]], "zero width");
});

suite.test("border-image-width", "percentages refer to the area extended by the outset", (runner) => {
    const page = fixture.render(runner, "border: 10px solid; width: 180px; height: 80px; " + SLICED + "border-image-width: 10%; border-image-outset: 20px");
    // The area is 240x140 from 80,80, so the offsets are 14px and 24px.
    fixture.colors(page, [[103, 93, RED], [105, 93, GREEN], [103, 95, GREEN], [105, 95, WHITE]], "10% of 240x140");
});

suite.test("border-image", "does not affect layout", (runner) => {
    const page = runner.render({
        xml: "<r><a><b/></a><c/></r>", files: { "nine.png": NINE },
        css: "a { display: block; width: 200px; border: 10px solid; border-image: url(nine.png) 10 / 30px / 5px } b, c { display: block;"
            + " height: 100px; background: " + MAGENTA + " } c { background: " + CYAN + " }"
    }).page();
    Expect.box(page.box(MAGENTA), { x: 10, y: 10, width: 200, height: 100 }, "content");
    Expect.box(page.box(CYAN), { y: 120, height: 100 }, "next box");
});

suite.test("border-image", "draws whole diamonds across and a stretched one down as in the example", (runner) => {
    // Each of the nine parts is 27px; those of the edges start with a blue mark of 3px along the edge.
    const image = PNG.image(81, 81, (x, y) => {
        const column = Math.floor(x / 27);
        const row = Math.floor(y / 27);
        if (column !== 1 && row !== 1) {
            return [255, 0, 0];
        }
        return (column === 1 ? x : y) < 30 ? [0, 0, 255] : [0, 255, 0];
    });
    const page = fixture.render(runner, "left: 50px; width: 12em; height: 5em; border: double orange 1em; border-image: url(border.png) 27 round stretch",
        { "border.png": image });
    // Twelve tiles of 20px fill the 240px of the top, and one tile fills the 100px of each side.
    fixture.colors(page, [[60, 110, RED], [71, 110, BLUE], [80, 110, GREEN], [91, 110, BLUE], [100, 110, GREEN], [291, 110, BLUE], [300, 110, GREEN],
        [71, 230, BLUE], [60, 125, BLUE], [60, 135, GREEN], [60, 215, GREEN], [150, 170, WHITE]], "diamonds");
});

suite.test("border-image", "takes auto widths with an outset as in the diagram", (runner) => {
    const page = fixture.render(runner, "border: 12px double green; border-image: url(nine.png) 10 / auto / 31px round");
    fixture.colors(page, [[70, 70, RED], [78, 78, RED], [81, 75, GREEN], [75, 81, GREEN], [85, 85, WHITE], [106, 150, WHITE], [350, 250, RED]],
        "slices of 10px outside the border");
});

suite.test("border-image", "replaces the styles even where it is transparent, and later widths apply to it", (runner) => {
    const clear = PNG.image(30, 30, (x, y) => (x >= 10 && x < 20) || (y >= 10 && y < 20) ? [0, 255, 0, 0] : [255, 0, 0, 255], { alpha: true });
    const page = fixture.render(runner, "border: 10px solid blue; border-image: url(clear.png) 10", { "clear.png": clear });
    assert.equal(page.fills(BLUE).length + page.strokes(BLUE).length, 0, "the border style is not drawn");
    const box = "border: double orange; border-image: url(nine.png) 10 round; border-width: thin thick";
    fixture.colors(fixture.render(runner, box), [[102, 100.5, RED], [150, 100.5, GREEN], [102, 150, GREEN], [150, 102, WHITE]], "thin thick");
    const off = fixture.render(runner, box + "; border: none");
    fixture.colors(off, [[102, 100.5, WHITE], [102, 150, WHITE]], "border: none turns it off");
});

suite.test("border-image", "takes a width or an outset only after a slice, and each part once", (runner) => {
    for (const value of ["url(nine.png) / 10px", "url(nine.png) 10 /", "url(nine.png) 10 / 5px / 5px / 5px", "url(nine.png) 10 url(nine.png)",
        "url(nine.png) 10 round round round", "url(nine.png) 10 / 5px / 10%", "url(nine.png) 10 / / "]) {
        const page = fixture.render(runner, "border: 10px solid blue; border-image: " + value);
        fixture.colors(page, [[105, 105, BLUE], [150, 105, BLUE]], "invalid " + value);
    }
});

const SAMPLE = "border: 5px solid blue; background-color: yellow; width: 144px; height: 144px; ";

suite.test("box-shadow", "draws the outer shadows of the table of examples", (runner) => {
    const at = (css) => fixture.render(runner, SAMPLE + css);
    // The border box runs from 100 to 254.
    fixture.colors(at("box-shadow: red 10px 10px"), [[259, 180, RED], [180, 259, RED], [262, 262, RED], [259, 105, WHITE], [266, 180, WHITE]], "square");
    fixture.colors(at("border-radius: 20px; box-shadow: red 10px 10px"), [[259, 180, RED], [262, 262, WHITE], [257, 257, RED]], "round");
    fixture.colors(at("box-shadow: red 10px 10px 0 10px"), [[98, 180, WHITE], [180, 98, WHITE], [272, 272, RED], [272, 102, RED], [276, 180, WHITE]],
        "square with spread");
    fixture.colors(at("border-radius: 20px; box-shadow: red 10px 10px 0 10px"), [[272, 180, RED], [270, 270, WHITE], [264, 264, RED]],
        "round with spread");
});

suite.test("box-shadow", "draws the inner shadows of the table of examples", (runner) => {
    const at = (css) => fixture.render(runner, SAMPLE + css);
    // The padding box runs from 105 to 249.
    fixture.colors(at("box-shadow: red 10px 10px inset"), [[102, 180, BLUE], [110, 180, RED], [180, 110, RED], [110, 247, RED], [120, 120, YELLOW],
        [247, 247, YELLOW]], "square");
    fixture.colors(at("border-radius: 20px; box-shadow: red 10px 10px inset"), [[110, 180, RED], [118, 118, RED], [121, 121, YELLOW]], "round");
    fixture.colors(at("box-shadow: red 10px 10px 0 10px inset"), [[122, 180, RED], [128, 180, YELLOW], [180, 122, RED], [246, 180, YELLOW]],
        "square with spread");
    fixture.colors(at("border-radius: 20px; box-shadow: red 10px 10px 0 10px inset"), [[122, 180, RED], [126, 126, RED], [128, 128, YELLOW]],
        "round with spread");
});

suite.test("box-shadow", "combines offset, spread, blur and elliptical corners as in the example", (runner) => {
    const box = "width: 100px; height: 100px; border: 12px solid blue; background-color: yellow; border-top-left-radius: 60px 90px;"
        + " border-bottom-right-radius: 60px 90px; box-shadow: ";
    const inner = fixture.render(runner, box + "12px 12px 0px 8px red inset");
    // The hole is 84px square from 132,132, with corner radii of 40px and 70px.
    fixture.colors(inner, [[122, 185, RED], [140, 185, YELLOW], [142, 149.5, RED], [145.6, 155.8, YELLOW], [180, 122, RED], [205, 160, YELLOW]], "inner");
    const outer = fixture.render(runner, box + "64px 64px 12px 40px rgba(0,0,0,0.4)");
    // The shadow runs from 124 to 328, so the blur is centred at 328.
    for (const [x, expected] of [[300, 0.6], [328, 0.8], [348, 1]]) {
        Expect.near(outer.seenAt(x, 180)[1], expected, "outer at " + x, 0.05);
    }
});

suite.test("box-shadow", "small radii grow by less than the spread, in each dimension by itself", (runner) => {
    const at = (css) => fixture.render(runner, "width: 100px; height: 100px; " + css);
    // A radius of 10px with a spread of 20px becomes 27.5px; one of 30px would leave 88.4 outside.
    fixture.colors(at("border-radius: 10px; box-shadow: 0 0 0 20px red"), [[88.4, 88.4, RED], [87.6, 87.6, WHITE]], "10px");
    fixture.curve(at("border-top-left-radius: 10px 40px; box-shadow: 0 0 0 20px red"), [80, 80, 1, 1], 27.5, 60, "10px across and 40px down");
    // The hole of the inner shadow grows by 20px and moves by 40px, so its corner is at 120,120.
    fixture.colors(at("border-radius: 10px; box-shadow: inset 40px 40px 0 -20px red"), [[127.6, 127.6, RED], [128.4, 128.4, WHITE], [110, 160, RED]],
        "negative spread of an inner shadow");
});

suite.test("box-shadow", "blurs the edges of outer and inner shadows with half the blur radius", (runner) => {
    const at = (css) => fixture.render(runner, "width: 100px; height: 100px; box-shadow: " + css);
    const check = (page, points, message) => {
        for (const [x, y, expected] of points) {
            Expect.near(page.seenAt(x, y)[1], expected, message + " at " + x + "," + y, 0.06);
        }
    };
    // A normal distribution leaves 0.480 beyond 0.05 deviations, 0.147 beyond 1.05 and 0.018 beyond 2.1.
    check(at("0 0 20px black"), [[99.5, 150, 0.52], [89.5, 150, 0.853], [94.5, 94.5, 0.915]], "outer, 20px");
    check(at("0 0 10px black"), [[99.5, 150, 0.54], [89.5, 150, 0.982]], "outer, 10px");
    check(at("inset 0 0 20px black"), [[100.5, 150, 0.52], [110.5, 150, 0.853], [150, 150, 1]], "inner, 20px");
});

suite.test("box-shadow", "adds no pages and may overlap other boxes", (runner) => {
    const long = runner.render({ xml: "<r><a/></r>", css: "a { display: block; height: 50px; box-shadow: 0 2000px red, 0 0 0 700px blue }" });
    assert.equal(long.count, 1, "pages");
    const page = runner.render({
        xml: "<r><b/><a/><c/></r>",
        css: "a, b, c { display: block; width: 100px; height: 40px } a { box-shadow: 0 0 0 20px red } b { background: blue } c { background: yellow }"
    }).page();
    fixture.colors(page, [[50, 10, BLUE], [50, 30, RED], [50, 90, YELLOW], [110, 60, RED]], "over the box before it and under the one after it");
});
