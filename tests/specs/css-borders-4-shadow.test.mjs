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
import { Color } from "../support/Rendered.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const BLUE = "#0000ff";
const BLACK = "#000000";
const WHITE = "#ffffff";

class Shadows {
    render(runner, css, extra = "") {
        return runner.render({
            xml: "<r><a/></r>",
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; " + css + " } " + extra
        }).page();
    }

    colors(page, points, message) {
        for (const [x, y, color] of points) {
            Expect.color(page.colorAt(x, y), color, message + " at " + x + "," + y);
        }
    }

    offset(color) {
        return [[210, 150, color], [150, 210, color], [215, 215, color], [110, 210, WHITE], [210, 110, WHITE], [150, 150, WHITE], [90, 150, WHITE]];
    }

    spread(color) {
        return [[95, 150, color], [205, 150, color], [150, 95, color], [150, 205, color], [85, 150, WHITE], [215, 150, WHITE], [150, 150, WHITE]];
    }

    inset(color) {
        return [[110, 150, color], [150, 110, color], [150, 150, WHITE], [190, 190, WHITE], [210, 210, WHITE]];
    }

    shade(page, x, y) {
        return page.seenAt(x, y)[1];
    }
}

const suite = new SpecSuite("css-borders-4-shadow");
const fixture = new Shadows();

suite.test("box-shadow", "offset, spread, color and inset", (runner) => {
    const at = (value) => fixture.render(runner, "box-shadow: " + value);
    fixture.colors(at("20px 20px red"), fixture.offset(RED), "offset");
    fixture.colors(at("red 20px 20px 0"), fixture.offset(RED), "color first");
    fixture.colors(at("0 0 0 10px blue"), fixture.spread(BLUE), "spread");
    fixture.colors(at("inset 20px 20px red"), fixture.inset(RED), "inset");
    fixture.colors(at("20px 20px 0 0 red inset"), fixture.inset(RED), "inset last");
    fixture.colors(at("none"), [[210, 150, WHITE]], "none");
    fixture.colors(at("-20px -20px red"), [[90, 100, RED], [210, 150, WHITE]], "negative offsets");
    fixture.colors(at("20px 20px 0 -10px red"), [[205, 150, RED], [215, 150, WHITE], [150, 205, RED]], "negative spread");
});

suite.test("box-shadow", "a list is painted with the first shadow on top", (runner) => {
    fixture.colors(fixture.render(runner, "box-shadow: 10px 0 red, 20px 0 blue"), [[205, 150, RED], [215, 150, BLUE]], "two shadows");
});

suite.test("box-shadow", "the color defaults to currentcolor", (runner) => {
    fixture.colors(fixture.render(runner, "color: blue; box-shadow: 20px 20px"), fixture.offset(BLUE), "currentcolor");
});

suite.test("box-shadow", "invalid values are ignored", (runner) => {
    for (const value of ["20px", "20px 20px -5px red", "20px 20px 0 0 0 red", "20px inset 20px red", "10% 10% red", "red", "20px 20px red blue"]) {
        fixture.colors(fixture.render(runner, "box-shadow: 20px 20px red; box-shadow: " + value), fixture.offset(RED), value);
    }
});

suite.test(["box-shadow", "box-shadow-blur"], "a blur fades across twice its radius around the edge", (runner) => {
    for (const css of ["box-shadow: 0 0 20px black", "box-shadow-offset: 0 0; box-shadow-color: black; box-shadow-blur: 20px"]) {
        const page = fixture.render(runner, css);
        // The Gaussian has half its weight at the edge itself, and 1.4% is left at 78px, within the 5% allowed.
        const samples = [78, 90, 99].map((x) => fixture.shade(page, x, 150));
        assert.ok(samples[0] > 0.93, css + " almost nothing past the blur radius: " + samples[0]);
        assert.ok(samples[1] < 0.99 && samples[1] > samples[2], css + " fades outwards: " + samples);
        assert.ok(samples[2] > 0.3 && samples[2] < 0.7, css + " half at the edge: " + samples[2]);
        Expect.color(page.seenAt(105, 150), WHITE, css + " clipped inside the box");
    }
});

suite.test("box-shadow", "follows the border radius", (runner) => {
    const page = fixture.render(runner, "border-radius: 50px; box-shadow: 0 0 0 10px red");
    fixture.colors(page, [[95, 150, RED], [95, 95, WHITE]], "round");
});

suite.test("box-shadow-offset", "none, or a horizontal and a vertical length per shadow", (runner) => {
    const at = (value) => fixture.render(runner, "box-shadow-color: red; box-shadow-offset: " + value);
    fixture.colors(at("20px 20px"), fixture.offset(RED), "two lengths");
    fixture.colors(at("20px"), fixture.offset(RED), "one length for both");
    fixture.colors(at("none"), [[210, 150, WHITE]], "none");
    fixture.colors(at("20px 20px; box-shadow-offset: 1px 2px 3px"), fixture.offset(RED), "invalid value");
    fixture.colors(fixture.render(runner, "box-shadow-color: red"), [[210, 150, WHITE]], "initial none");
    fixture.colors(at("10px 0, 20px 0; box-shadow-color: red, blue"), [[205, 150, RED], [215, 150, BLUE]], "list");
});

suite.test("box-shadow-color", "one color for each shadow, currentcolor by default", (runner) => {
    const at = (value) => fixture.render(runner, "color: black; box-shadow-offset: 20px 20px; " + value);
    fixture.colors(at(""), fixture.offset(BLACK), "initial currentcolor");
    fixture.colors(at("box-shadow-color: blue"), fixture.offset(BLUE), "color");
    fixture.colors(at("box-shadow-color: blue; box-shadow-color: 4px"), fixture.offset(BLUE), "invalid value");
});

suite.test("box-shadow-blur", "takes non-negative lengths", (runner) => {
    const sharp = (value) => fixture.render(runner, "box-shadow-offset: 20px 20px; box-shadow-color: black; " + value);
    fixture.colors(sharp("box-shadow-blur: 0"), fixture.offset(BLACK), "zero");
    fixture.colors(sharp("box-shadow-blur: -4px"), fixture.offset(BLACK), "negative is invalid");
    const soft = fixture.shade(sharp("box-shadow-blur: 10px"), 219, 170);
    assert.ok(soft > 0.1 && soft < 0.9, "blurred edge " + Color.hex([soft, soft, soft]));
});

suite.test("box-shadow-spread", "grows or shrinks the shadow", (runner) => {
    const at = (value) => fixture.render(runner, "box-shadow-offset: 0 0; box-shadow-color: blue; box-shadow-spread: " + value);
    fixture.colors(at("10px"), fixture.spread(BLUE), "positive");
    fixture.colors(at("-10px"), [[95, 150, WHITE]], "negative");
    fixture.colors(at("10px; box-shadow-spread: 10%"), fixture.spread(BLUE), "percentage is invalid");
});

suite.test("box-shadow-position", "outset or inset", (runner) => {
    const at = (value) => fixture.render(runner, "box-shadow-offset: 20px 20px; box-shadow-color: red; " + value);
    fixture.colors(at(""), fixture.offset(RED), "initial outset");
    fixture.colors(at("box-shadow-position: outset"), fixture.offset(RED), "outset");
    fixture.colors(at("box-shadow-position: inset"), fixture.inset(RED), "inset");
    fixture.colors(at("box-shadow-position: inset; box-shadow-position: inside"), fixture.inset(RED), "invalid value");
});

suite.test(["box-shadow-offset", "box-shadow-color", "box-shadow-blur", "box-shadow-spread", "box-shadow-position"],
    "the offsets form the list and the other properties follow it", (runner) => {
        const at = (css) => fixture.render(runner, css);
        fixture.colors(at("box-shadow-offset: 10px 0, 20px 0, 30px 0; box-shadow-color: red, blue"),
            [[205, 150, RED], [215, 150, BLUE], [225, 150, RED]], "a short list repeats");
        fixture.colors(at("box-shadow-offset: 20px 20px; box-shadow-color: red, blue"), fixture.offset(RED), "extra colors are ignored");
        fixture.colors(at("box-shadow-offset: none, 20px 20px; box-shadow-color: blue, red; box-shadow-spread: 30px, 0"),
            fixture.offset(RED), "none draws nothing and its other values have no effect");
        fixture.colors(at("box-shadow-offset: 0 0, 0 0; box-shadow-color: red, blue; box-shadow-spread: 5px, 15px"),
            [[97, 150, RED], [90, 150, BLUE]], "spread list");
        fixture.colors(at("box-shadow-offset: 20px 20px, 20px 20px; box-shadow-color: red, blue; box-shadow-position: outset, inset"),
            [[210, 150, RED], [110, 150, BLUE]], "position list");
    });

suite.test("box-shadow", "the shorthand resets every longhand", (runner) => {
    fixture.colors(fixture.render(runner, "box-shadow-blur: 20px; box-shadow-spread: 30px; box-shadow-position: inset; "
        + "box-shadow: 20px 20px red"), fixture.offset(RED), "omitted values");
    fixture.colors(fixture.render(runner, "box-shadow-offset: 20px 20px; box-shadow: none"), [[210, 150, WHITE]], "none");
    fixture.colors(fixture.render(runner, "box-shadow: blue 20px 20px; box-shadow: 20px 20px"), fixture.offset(BLACK), "color");
});

suite.test("box-shadow", "outer shadows lie below the background and inner ones between background and border", (runner) => {
    const page = fixture.render(runner, "background: blue; box-shadow: 20px 20px red");
    fixture.colors(page, [[150, 150, BLUE], [190, 190, BLUE], [210, 150, RED]], "outer");
    const inner = fixture.render(runner, "background: blue; border: 10px solid black; box-shadow: inset 20px 20px red");
    fixture.colors(inner, [[105, 150, BLACK], [120, 170, RED], [180, 180, BLUE], [225, 150, BLACK], [235, 150, WHITE]],
        "inner is inside the padding edge");
});

suite.test(["box-shadow", "box-shadow-spread"], "spread keeps sharp corners and adjusts rounded ones", (runner) => {
    const at = (css) => fixture.render(runner, "box-shadow: 0 0 0 20px red; " + css);
    fixture.colors(at(""), [[81, 81, RED], [219, 219, RED]], "square corners stay square");
    // A radius far below the spread grows by much less than the spread.
    fixture.colors(at("border-radius: 1px"), [[83, 83, RED]], "nearly square corners stay nearly square");
    fixture.colors(at("border-radius: 30px"), [[83, 83, WHITE], [96, 96, RED]], "radius plus spread");
    const inner = fixture.render(runner, "border-radius: 50px; box-shadow: inset 0 0 0 20px red");
    fixture.colors(inner, [[110, 150, RED], [150, 150, WHITE], [133, 133, WHITE], [105, 105, WHITE]], "inner radius shrinks");
    fixture.colors(fixture.render(runner, "box-shadow: 0 0 0 -60px red"), [[150, 150, WHITE], [95, 150, WHITE]], "size floors at zero");
    fixture.colors(fixture.render(runner, "box-shadow: inset 0 0 0 60px red"), [[150, 150, RED]], "inner size floors at zero");
});

suite.test(["box-shadow", "box-shadow-blur"], "the blur approximates a Gaussian of half the blur radius", (runner) => {
    const page = fixture.render(runner, "box-shadow: 0 0 20px black");
    // Expected coverage from the standard deviation of 10px, within the 5% the section allows.
    for (const [x, expected] of [[99.5, 0.52], [89.5, 0.853]]) {
        const value = fixture.shade(page, x, 150);
        assert.ok(Math.abs(value - expected) < 0.06, "at " + x + ": " + value + " for " + expected);
    }
});

suite.test("box-shadow", "shadows take no room and the border image does not shape them", (runner) => {
    const page = runner.render({
        xml: "<r><a/><b/></r>",
        css: "a, b { display: block; width: 100px; height: 40px } a { box-shadow: 0 30px 0 20px red } b { background: blue }"
    }).page();
    Expect.box(page.box(BLUE), { x: 0, y: 40, width: 100, height: 40 }, "layout");
    const image = fixture.render(runner, "border: 10px solid transparent; width: 80px; height: 80px; "
        + "border-image: linear-gradient(blue, blue) 1; box-shadow: 0 0 0 10px red");
    fixture.colors(image, [[91, 91, RED], [105, 105, BLUE]], "border image");
});

suite.test("box-shadow", "fragments of an inline box follow box-decoration-break", (runner) => {
    const render = (mode) => runner.render({
        xml: "<r><p><a>aaaa bbbb</a></p></r>",
        css: "p { display: block; position: absolute; left: 100px; top: 100px; width: 100px } "
            + "a { box-shadow: 0 0 0 5px red; box-decoration-break: " + mode + " }"
    }).page();
    fixture.colors(render("slice"), [[97, 110, RED], [151, 110, WHITE], [97, 130, WHITE], [151, 130, RED]], "slice");
    fixture.colors(render("clone"), [[97, 110, RED], [151, 110, RED], [97, 130, RED], [151, 130, RED]], "clone");
});

suite.test("box-shadow", "takes color, lengths and position in any order and none in a list", (runner) => {
    const at = (value) => fixture.render(runner, "box-shadow: " + value);
    fixture.colors(at("inset red 20px 20px"), fixture.inset(RED), "inset color lengths");
    fixture.colors(at("20px 20px red, none"), fixture.offset(RED), "none in a list");
    fixture.colors(fixture.render(runner, "box-shadow: 20px 20px red; box-shadow: none red"), [[210, 150, WHITE]], "none with a color");
    fixture.colors(at("10px 0 red, inset 10px 10px blue"), [[205, 150, RED], [105, 150, BLUE]], "outer and inset");
});

suite.test("box-shadow", "fragments of a block broken across pages follow box-decoration-break", (runner) => {
    const render = (mode) => runner.render({
        xml: "<r><a/></r>",
        css: "@page { margin: 50px } a { display: block; margin-left: 50px; width: 100px; height: 800px; box-shadow: 0 0 0 5px red; "
            + "box-decoration-break: " + mode + " }"
    });
    const sliced = render("slice");
    fixture.colors(sliced.page(1), [[97, 300, RED], [150, 553, WHITE]], "slice, first page");
    fixture.colors(sliced.page(2), [[97, 200, RED], [150, 47, WHITE]], "slice, second page");
    const cloned = render("clone");
    fixture.colors(cloned.page(1), [[150, 553, RED]], "clone, first page");
    fixture.colors(cloned.page(2), [[150, 47, RED]], "clone, second page");
});

suite.test("box-shadow", "applies to generated content and not to cells of a collapsed table", (runner) => {
    const generated = runner.render({
        xml: "<r><a/></r>",
        css: "a { display: block } a::before { content: \"\"; display: block; margin: 100px; width: 100px; height: 100px; "
            + "box-shadow: 20px 20px red }"
    }).page();
    fixture.colors(generated, [[210, 150, RED]], "before");
    const table = (collapse) => runner.render({
        xml: "<r><t><tr><td/></tr></t></r>",
        css: "t { display: table; position: absolute; left: 100px; top: 100px; border-spacing: 0; border-collapse: " + collapse + " } "
            + "tr { display: table-row } td { display: table-cell; width: 100px; height: 50px; padding: 0; box-shadow: 20px 20px red }"
    }).page();
    fixture.colors(table("separate"), [[210, 140, RED]], "separate");
    fixture.colors(table("collapse"), [[210, 140, WHITE]], "collapse");
});

for (const [property, value, base, other, initial, inherited] of [
    ["box-shadow-offset", "20px 20px", "box-shadow-color: red; ", "-20px -20px", [[210, 150, WHITE], [90, 150, WHITE]], fixture.offset(RED)],
    ["box-shadow-color", "blue", "box-shadow-offset: 20px 20px; ", "red", fixture.offset(BLACK), fixture.offset(BLUE)],
    ["box-shadow-spread", "10px", "box-shadow-offset: 0 0; box-shadow-color: blue; ", "20px", [[95, 150, WHITE], [205, 150, WHITE]], fixture.spread(BLUE)],
    ["box-shadow-position", "inset", "box-shadow-offset: 20px 20px; box-shadow-color: red; ", "inset", fixture.offset(RED), fixture.inset(RED)]
]) {
    suite.test(property, "is not inherited and takes the CSS-wide keywords", (runner) => {
        const at = (css) => fixture.render(runner, base + css, "r { " + property + ": " + value + " }");
        fixture.colors(at(""), initial, "not declared");
        for (const keyword of ["initial", "unset", "revert"]) {
            fixture.colors(at(property + ": " + other + "; " + property + ": " + keyword), initial, keyword);
        }
        fixture.colors(at(property + ": inherit"), inherited, "inherit");
    });
}

suite.test("box-shadow-blur", "is not inherited and takes the CSS-wide keywords", (runner) => {
    const at = (css) => fixture.render(runner, "box-shadow-offset: 20px 20px; box-shadow-color: black; " + css, "r { box-shadow-blur: 20px }");
    fixture.colors(at(""), fixture.offset(BLACK), "not declared");
    Expect.near(fixture.shade(at(""), 219, 170), 0, "sharp without a declaration", 0.01);
    for (const keyword of ["initial", "unset", "revert"]) {
        Expect.near(fixture.shade(at("box-shadow-blur: 10px; box-shadow-blur: " + keyword), 219, 170), 0, keyword, 0.01);
    }
    // The edge of the shadow is at 220, where a blur leaves half of it.
    Expect.near(fixture.shade(at("box-shadow-blur: inherit"), 220, 170), 0.5, "inherit", 0.06);
});

suite.test(["box-shadow-offset", "box-shadow-color", "box-shadow-blur", "box-shadow-spread", "box-shadow-position"],
    "refuse values outside their grammar", (runner) => {
        const base = "box-shadow-offset: 20px 20px; box-shadow-color: red; ";
        for (const css of [
            "box-shadow-offset: 10%", "box-shadow-offset: none 20px", "box-shadow-offset: none none", "box-shadow-offset: 5px 5px,",
            "box-shadow-offset: 5", "box-shadow-color: blue blue", "box-shadow-color: blue, 4px", "box-shadow-color: none", "box-shadow-blur: 10%",
            "box-shadow-blur: 5px 5px", "box-shadow-blur: 5px, -5px", "box-shadow-blur: none", "box-shadow-spread: 5px 5px", "box-shadow-spread: none",
            "box-shadow-position: inset outset", "box-shadow-position: inset, none"
        ]) {
            fixture.colors(fixture.render(runner, base + css), [...fixture.offset(RED), [219, 170, RED], [221, 170, WHITE]], "invalid " + css);
        }
    });

suite.test("box-shadow-blur", "takes a list, one blur for each shadow", (runner) => {
    const page = fixture.render(runner, "box-shadow-offset: 20px 20px, -20px -20px; box-shadow-color: black; box-shadow-blur: 0, 10px");
    Expect.near(fixture.shade(page, 219, 170), 0, "the first shadow is sharp, inside", 0.01);
    Expect.near(fixture.shade(page, 221, 170), 1, "the first shadow is sharp, outside", 0.01);
    Expect.near(fixture.shade(page, 80, 130), 0.5, "the second shadow is blurred", 0.06);
});

suite.test("box-shadow-offset", "one length sets both offsets of a shadow, negative and in a list", (runner) => {
    const page = fixture.render(runner, "box-shadow-offset: -20px, 10px; box-shadow-color: red, blue");
    fixture.colors(page, [[90, 90, RED], [90, 170, RED], [90, 190, WHITE], [205, 205, BLUE], [205, 105, WHITE]], "negative and positive");
});

suite.test(["box-shadow", "box-shadow-color"], "a longhand after the shorthand changes one part of every shadow", (runner) => {
    const page = fixture.render(runner, "box-shadow: 10px 0 red, -10px 0 blue; box-shadow-color: #00ff00");
    fixture.colors(page, [[205, 150, "#00ff00"], [95, 150, "#00ff00"]], "color");
    const inset = fixture.render(runner, "box-shadow: 20px 20px red; box-shadow-position: inset");
    fixture.colors(inset, fixture.inset(RED), "position");
});

suite.test("box-shadow", "none takes the other parts of a shadow and draws nothing", (runner) => {
    for (const value of ["none 10px", "none 10px 20px red", "red none", "none inset", "inset red none 10px 20px"]) {
        const page = fixture.render(runner, "box-shadow: 20px 20px blue; box-shadow: " + value);
        fixture.colors(page, [[210, 150, WHITE], [90, 150, WHITE], [105, 150, WHITE]], value);
    }
    fixture.colors(fixture.render(runner, "box-shadow: none 0 0 red, 20px 20px red"), fixture.offset(RED), "in a list");
});
