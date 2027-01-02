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
import { FLOWS } from "../support/BorderBox.mjs";
import { CORNER_NAMES, CornerBox, DEPTHS, LOGICAL_CORNERS, SIDE_CORNERS } from "../support/CornerBox.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const NAMES = CORNER_NAMES;
const RADIUS = 60;

const suite = new SpecSuite("css-borders-4-corner");
const fixture = new CornerBox();
const all = CornerBox.all;
const some = CornerBox.some;
const cornerOf = CornerBox.cornerOf;
const BASE = "border-radius: " + RADIUS + "px; ";

for (const corner of NAMES) {
    const property = "corner-" + corner + "-shape";
    suite.test(property, "every corner shape value", (runner) => {
        for (const value of Object.keys(DEPTHS)) {
            fixture.check(runner, BASE + property + ": " + value, some([corner], [value], "round"), all(RADIUS), value);
        }
    });

    suite.test(property, "initial round, no effect without a radius, invalid values ignored", (runner) => {
        fixture.check(runner, BASE, all("round"), all(RADIUS), "initial");
        fixture.check(runner, property + ": scoop", all("round"), all(0), "no radius");
        for (const value of ["angle", "superellipse()", "superellipse(1px)", "bevel bevel"]) {
            fixture.check(runner, BASE + property + ": bevel; " + property + ": " + value, some([corner], ["bevel"], "round"), all(RADIUS), value);
        }
    });

    suite.test("corner-" + corner, "sets radius and shape of one corner, resetting the omitted one", (runner) => {
        const short = "corner-" + corner;
        const only = (radius) => some([corner], [radius], 0);
        fixture.check(runner, short + ": 60px bevel", some([corner], ["bevel"], "round"), only(60), "both");
        fixture.check(runner, short + ": scoop 60px", some([corner], ["scoop"], "round"), only(60), "any order");
        fixture.check(runner, short + ": 80px 40px squircle", some([corner], ["squircle"], "round"), only([80, 40]), "two radii");
        fixture.check(runner, short + ": 80px / 40px", all("round"), only([80, 40]), "slash radii, shape reset");
        fixture.check(runner, "corner-" + corner + "-shape: notch; " + short + ": 60px", all("round"), only(60), "shape reset");
        fixture.check(runner, BASE + short + ": bevel", all("round"), some([corner], [0], RADIUS), "radius reset");
        fixture.check(runner, short + ": 60px bevel; " + short + ": bevel bevel", some([corner], ["bevel"], "round"), only(60), "invalid");
    });
}

for (const [name, block, inline] of LOGICAL_CORNERS) {
    suite.test("corner-" + name + "-shape", "shapes the corner its block and inline sides meet in", (runner) => {
        for (const mode of FLOWS) {
            const writing = mode.css.split(";")[0] + "; " + mode.css.split(";")[1];
            fixture.check(runner, BASE + writing + "; corner-" + name + "-shape: bevel", some([cornerOf(mode, block, inline)], ["bevel"], "round"),
                all(RADIUS), mode.name);
        }
        fixture.check(runner, BASE + "corner-" + name + "-shape: bevel; corner-" + name + "-shape: flat",
            some([cornerOf(FLOWS[0], block, inline)], ["bevel"], "round"), all(RADIUS), "invalid");
    });

    suite.test("corner-" + name, "sets radius and shape of the flow-relative corner", (runner) => {
        for (const mode of FLOWS) {
            const corner = cornerOf(mode, block, inline);
            fixture.check(runner, mode.css + "; corner-" + name + ": 60px bevel", some([corner], ["bevel"], "round"), some([corner], [60], 0), mode.name);
        }
    });
}

for (const [side, corners] of SIDE_CORNERS) {
    suite.test("corner-" + side + "-shape", "shapes the two corners of the side", (runner) => {
        const property = "corner-" + side + "-shape";
        fixture.check(runner, BASE + property + ": bevel", some(corners, ["bevel", "bevel"], "round"), all(RADIUS), "one");
        fixture.check(runner, BASE + property + ": bevel scoop", some(corners, ["bevel", "scoop"], "round"), all(RADIUS), "two");
        fixture.check(runner, BASE + property + ": bevel; " + property + ": notch notch notch", some(corners, ["bevel", "bevel"], "round"),
            all(RADIUS), "three are invalid");
    });

    suite.test("corner-" + side, "sets radius and shape of the two corners of the side", (runner) => {
        const property = "corner-" + side;
        const radius = (first, second) => some(corners, [first, second], 0);
        fixture.check(runner, property + ": 60px bevel", some(corners, ["bevel", "bevel"], "round"), radius(60, 60), "one of each");
        fixture.check(runner, property + ": 60px 40px bevel scoop", some(corners, ["bevel", "scoop"], "round"), radius(60, 40), "two of each");
        fixture.check(runner, property + ": scoop 60px / 40px", some(corners, ["scoop", "scoop"], "round"), radius([60, 40], [60, 40]), "slash");
        fixture.check(runner, BASE + property + ": bevel", all("round"), some(corners, [0, 0], RADIUS), "radius reset");
        fixture.check(runner, property + ": 60px bevel; " + property + ": 1px 2px 3px", some(corners, ["bevel", "bevel"], "round"), radius(60, 60),
            "invalid");
    });
}

suite.test("corner-shape", "one to four shapes from the top left corner", (runner) => {
    const at = (value, shapes) => fixture.check(runner, BASE + "corner-shape: " + value, shapes, all(RADIUS), value);
    at("bevel", all("bevel"));
    at("bevel scoop", ["bevel", "scoop", "bevel", "scoop"]);
    at("bevel scoop notch", ["bevel", "scoop", "notch", "scoop"]);
    at("bevel scoop notch squircle", ["bevel", "scoop", "notch", "squircle"]);
    at("square", all("square"));
    at("bevel; corner-shape: bevel bevel bevel bevel bevel", all("bevel"));
});

suite.test("corner", "sets all radii and shapes", (runner) => {
    fixture.check(runner, "corner: 60px bevel", all("bevel"), all(60), "one of each");
    fixture.check(runner, "corner: scoop 60px 40px", all("scoop"), [60, 40, 60, 40], "radius list");
    fixture.check(runner, "corner: 80px / 40px bevel scoop", ["bevel", "scoop", "bevel", "scoop"], all([80, 40]), "slash and shape list");
    fixture.check(runner, BASE + "corner: bevel", all("round"), all(0), "radius reset");
    fixture.check(runner, "corner-shape: notch; corner: 60px", all("round"), all(60), "shape reset");
    fixture.check(runner, "corner: 60px bevel; corner: bevel 60px bevel", all("bevel"), all(60), "invalid");
});

suite.test("corner-shape", "diagonally opposite concave corners are scaled down until they do not overlap", (runner) => {
    const radii = "border-top-left-radius: 80%; border-bottom-right-radius: 80%; ";
    // Unscaled, this point lies inside both scoops.
    expectAt(fixture.render(runner, radii + "corner-shape: scoop"), [[230, 130, "1,0,0"], [70, 70, "1,1,1"]], "scoop");
    fixture.check(runner, radii + "corner-shape: round", all("round"), [[240, 160], 0, [240, 160], 0], "convex corners keep their radii");
});

suite.test("corner-shape", "the border, shadows and clipped content follow the shape", (runner) => {
    const css = BASE + "corner-shape: bevel; ";
    const bordered = fixture.render(runner, css + "border: 20px solid #0000ff");
    expectAt(bordered, [[75, 75, "1,1,1"], [85, 85, "0,0,1"], [98, 98, "1,0,0"]], "border of even width along the bevel");
    const shadowed = fixture.render(runner, css + "box-shadow: 0 0 0 10px #00ff00");
    // §3.9.4: the shadow is offset along the axes, so its bevel of 70px starts at 40,40 and crosses the diagonal at 75.
    expectAt(shadowed, [[60, 60, "1,1,1"], [74, 74, "1,1,1"], [77, 77, "0,1,0"], [85, 85, "1,0,0"]], "shadow");
    const clipped = runner.render({
        xml: "<r><a><c/></a></r>",
        css: "a { display: block; position: absolute; left: 50px; top: 50px; width: 300px; height: 200px; overflow: hidden; " + css
            + "} c { display: block; height: 200px; background: #0000ff }"
    }).page();
    expectAt(clipped, [[70, 70, "1,1,1"], [90, 90, "0,0,1"]], "clip");
});

suite.test("border-shape", "none keeps the ordinary border box", (runner) => {
    fixture.check(runner, BASE + "border-shape: none", all("round"), all(RADIUS), "none");
    fixture.check(runner, BASE + "border-shape: none; border-shape: wavy", all("round"), all(RADIUS), "invalid");
});

suite.test("border-shape", "a basic shape shapes the box and overrides radius and corners", (runner) => {
    for (const value of ["circle(50%)", "circle(100px at 150px 100px)"]) {
        const page = fixture.render(runner, BASE + "border-shape: " + value);
        assert.equal(page.colorAt(200, 150).join(), "1,0,0", value + " centre");
        assert.equal(page.colorAt(60, 150).join(), "1,1,1", value + " beside the circle");
    }
    const inset = fixture.render(runner, "border-shape: inset(20px)");
    assert.equal(inset.colorAt(60, 150).join(), "1,1,1", "inset edge");
    assert.equal(inset.colorAt(80, 150).join(), "1,0,0", "inside the inset");
    const polygon = fixture.render(runner, "border-shape: polygon(50% 0, 100% 100%, 0 100%)");
    assert.equal(polygon.colorAt(60, 60).join(), "1,1,1", "outside the triangle");
    assert.equal(polygon.colorAt(200, 200).join(), "1,0,0", "inside the triangle");
});

suite.test("border-shape", "with two shapes the border fills the area between them", (runner) => {
    const page = fixture.render(runner, "background: none; border: 1px solid #0000ff; border-shape: inset(0px) inset(30px)");
    assert.equal(page.colorAt(65, 150).join(), "0,0,1", "between the shapes");
    assert.equal(page.colorAt(200, 150).join(), "1,1,1", "inside the inner shape");
});

suite.test("border-shape", "one shape is stroked with the border width and color", (runner) => {
    const page = fixture.render(runner, "background: none; border: 10px solid #0000ff; border-shape: inset(30px)");
    assert.ok(page.records.some((record) => record.kind !== "glyph" && record.color !== undefined && record.color.rgb?.join() === "0,0,1"), "stroked");
    assert.equal(page.colorAt(200, 160).join(), "1,1,1", "centre stays clear");
});

const expectAt = (page, points, message) => {
    for (const [x, y, color] of points) {
        assert.equal(page.colorAt(x, y).join(), color, message + " at " + x + "," + y);
    }
};

suite.test("border-shape", "one shape follows the half border box unless a box is named", (runner) => {
    const at = (shape) => fixture.render(runner, "background: none; border: 20px solid #0000ff; border-shape: " + shape);
    expectAt(at("inset(0px)"), [[51, 170, "0,0,1"], [69, 170, "0,0,1"], [73, 170, "1,1,1"], [47, 170, "1,1,1"]], "default");
    expectAt(at("inset(0px) half-border-box"), [[51, 170, "0,0,1"], [73, 170, "1,1,1"]], "half-border-box");
    expectAt(at("inset(0px) border-box"), [[43, 170, "0,0,1"], [57, 170, "0,0,1"], [63, 170, "1,1,1"]], "border-box");
    expectAt(at("inset(0px) padding-box"), [[63, 170, "0,0,1"], [77, 170, "0,0,1"], [57, 170, "1,1,1"]], "padding-box");
    expectAt(at("inset(0px) content-box"), [[63, 170, "0,0,1"], [83, 170, "1,1,1"]], "content-box without padding");
});

suite.test("border-shape", "two shapes default to the border box and the padding box", (runner) => {
    const at = (shape) => fixture.render(runner, "background: none; border: 20px solid #0000ff; border-shape: " + shape);
    expectAt(at("inset(0px) inset(0px)"), [[52, 170, "0,0,1"], [68, 170, "0,0,1"], [73, 170, "1,1,1"], [200, 170, "1,1,1"]], "default");
    expectAt(at("inset(0px) padding-box inset(20px)"), [[60, 170, "1,1,1"], [80, 170, "0,0,1"], [95, 170, "1,1,1"]], "named outer box");
    expectAt(at("inset(0px) inset(0px) border-box"), [[60, 170, "1,1,1"], [200, 170, "1,1,1"]], "both on the border box");
});

suite.test("border-shape", "width and color come from the first side that has a style", (runner) => {
    const css = "background: none; border-width: 4px 4px 4px 20px; border-color: #ff0000 #00ff00 #00ff00 #0000ff; border-shape: inset(0px); ";
    const start = fixture.render(runner, css + "border-style: none solid solid solid");
    expectAt(start, [[52, 150, "0,0,1"], [68, 150, "0,0,1"]], "inline-start after block-start");
    // The half border box is 10px into the left border of 20px, so a stroke of 4px covers 58 to 62.
    const top = fixture.render(runner, css + "border-style: solid");
    expectAt(top, [[60, 150, "1,0,0"], [55, 150, "1,1,1"], [65, 150, "1,1,1"]], "block-start first");
    const vertical = fixture.render(runner, css + "writing-mode: vertical-rl; border-style: solid");
    expectAt(vertical, [[60, 150, "0,1,0"], [55, 150, "1,1,1"], [65, 150, "1,1,1"]], "block-start of vertical-rl is the right side");
});

suite.test("border-shape", "border-radius and corner shapes are ignored", (runner) => {
    const page = fixture.render(runner, "border-radius: 80px; corner-shape: notch; border-shape: inset(0px)");
    expectAt(page, [[53, 53, "1,0,0"], [347, 247, "1,0,0"]], "square");
    const rounded = fixture.render(runner, "border-shape: inset(0px round 60px)");
    expectAt(rounded, [[53, 53, "1,1,1"], [200, 150, "1,0,0"]], "the shape's own radius applies");
});

suite.test(["border-shape", "box-shadow"], "shadows follow the shape, outside it or inside it", (runner) => {
    const outer = fixture.render(runner, "background: none; border-shape: inset(30px); box-shadow: 0 0 0 10px #00ff00");
    expectAt(outer, [[75, 150, "0,1,0"], [65, 150, "1,1,1"], [90, 150, "1,1,1"]], "outer");
    const inner = fixture.render(runner, "background: none; border-shape: inset(30px); box-shadow: inset 0 0 0 10px #00ff00");
    expectAt(inner, [[85, 150, "0,1,0"], [75, 150, "1,1,1"], [95, 150, "1,1,1"]], "inner");
});

suite.test("border-shape", "does not change layout and clips overflowing content to the inner shape", (runner) => {
    const page = runner.render({
        xml: "<r><a><c/></a><b/></r>",
        css: "a { display: block; width: 200px; height: 100px; overflow: hidden; border-shape: circle(40px at 100px 50px) } "
            + "c { display: block; height: 100px; background: #ff0000 } b { display: block; height: 40px; background: #0000ff }"
    }).page();
    expectAt(page, [[100, 50, "1,0,0"], [20, 50, "1,1,1"], [180, 50, "1,1,1"], [10, 110, "0,0,1"], [190, 130, "0,0,1"]], "clip");
});

suite.test("border-shape", "at most two shapes", (runner) => {
    const page = fixture.render(runner, BASE + "border-shape: inset(0px) inset(30px) inset(40px)");
    assert.equal(page.colorAt(51, 51).join(), "1,1,1", "the declaration is ignored and the radius stays");
    assert.equal(page.colorAt(200, 150).join(), "1,0,0", "background");
});

// In vertical-rl the block start side is the right one and the inline start side is the top one.
for (const [side, corners, mode] of [
    ["block-start", ["top-right", "bottom-right"], "writing-mode: vertical-rl; "],
    ["block-end", ["top-left", "bottom-left"], "writing-mode: vertical-rl; "],
    ["inline-start", ["top-right", "top-left"], "writing-mode: vertical-rl; "],
    ["inline-end", ["bottom-right", "bottom-left"], "writing-mode: vertical-rl; "],
    ["block-start", ["top-right", "top-left"], "direction: rtl; "]
]) {
    suite.test(["corner-" + side + "-shape", "corner-" + side], "takes its values in the start and end order of the other axis", (runner) => {
        fixture.check(runner, BASE + mode + "corner-" + side + "-shape: bevel scoop", some(corners, ["bevel", "scoop"], "round"), all(RADIUS),
            mode + "shape");
        fixture.check(runner, mode + "corner-" + side + ": 60px bevel scoop", some(corners, ["bevel", "scoop"], "round"),
            some(corners, [60, 60], 0), mode + "shorthand");
    });
}

suite.test("corner-shape", "the outline follows the outer contour", (runner) => {
    const page = fixture.render(runner, BASE + "corner-shape: bevel; outline: 10px solid #0000ff");
    expectAt(page, [[45, 45, "1,1,1"], [75, 76, "0,0,1"], [200, 45, "0,0,1"]], "outline");
});

suite.test("corner-shape", "the overflow clip edge keeps the shape when it is extended", (runner) => {
    const page = runner.render({
        xml: "<r><a><c/></a></r>",
        css: "a { display: block; position: absolute; left: 50px; top: 50px; width: 300px; height: 200px; overflow: clip; overflow-clip-margin: 10px; "
            + BASE + "corner-shape: bevel } c { display: block; margin: -20px; height: 240px; background: #0000ff }"
    }).page();
    expectAt(page, [[45, 150, "0,0,1"], [200, 45, "0,0,1"], [35, 150, "1,1,1"], [45, 45, "1,1,1"]], "clip margin");
});

suite.test("border-shape", "takes every basic shape function", (runner) => {
    for (const [value, inside, outside] of [
        ["ellipse(100px 50px at 150px 100px)", [[110, 150], [200, 110]], [[90, 150], [200, 90]]],
        ["rect(20px 280px 180px 40px)", [[100, 150], [320, 220]], [[80, 150], [340, 150], [200, 60]]],
        ["xywh(40px 20px 200px 100px)", [[100, 80], [280, 160]], [[80, 80], [300, 80], [100, 180]]],
        ["path(\"M 0 0 H 100 V 100 H 0 Z\")", [[60, 60], [140, 140]], [[160, 60], [60, 160]]],
        ["shape(from 0 0, hline to 100px, vline to 100px, hline to 0, close)", [[60, 60], [140, 140]], [[160, 60], [60, 160]]]
    ]) {
        const page = fixture.render(runner, "border-shape: " + value);
        expectAt(page, inside.map((point) => [...point, "1,0,0"]), value);
        expectAt(page, outside.map((point) => [...point, "1,1,1"]), value);
    }
});

suite.test("border-shape", "percentages of one shape follow the margin box when it is named", (runner) => {
    const page = fixture.render(runner, "margin: 30px; left: 20px; top: 20px; background: none; border: 10px solid #0000ff;"
        + " border-shape: inset(0px) margin-box");
    expectAt(page, [[22, 150, "0,0,1"], [28, 150, "1,1,1"], [52, 150, "1,1,1"]], "margin-box");
});

suite.test("border-shape", "applies to generated content", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "a { display: block } a::before { content: \"\"; display: block; width: 200px; height: 200px; background: " + RED
            + "; border-shape: circle(50%) }"
    }).page();
    expectAt(page, [[100, 100, "1,0,0"], [8, 8, "1,1,1"]], "::before");
});

suite.test("border-shape", "width and color follow the block end and inline end sides when the others have no style", (runner) => {
    const css = "background: none; border-width: 4px 10px 20px 30px; border-color: #ff0000 #00ff00 #0000ff #000000; border-shape: inset(0px); ";
    const blockEnd = fixture.render(runner, css + "border-style: none solid solid none");
    expectAt(blockEnd, [[55, 150, "0,0,1"], [65, 150, "1,1,1"]], "block-end");
    const inlineEnd = fixture.render(runner, css + "border-style: none solid none none");
    expectAt(inlineEnd, [[52, 150, "0,1,0"], [58, 150, "1,1,1"]], "inline-end");
});

suite.test("border-shape", "draws no border when no side has a style", (runner) => {
    const page = fixture.render(runner, "border-width: 20px; border-color: #0000ff; border-style: none; border-shape: inset(30px)");
    assert.equal(page.fills("#0000ff").length, 0, "no fill");
    expectAt(page, [[75, 150, "1,1,1"], [90, 150, "1,0,0"]], "the background still takes the shape");
});

suite.test(["border-shape", "box-shadow"], "an offset outer shadow follows the outer shape", (runner) => {
    const page = fixture.render(runner, "background: none; border-shape: inset(30px); box-shadow: 20px 0 0 0 #00ff00");
    expectAt(page, [[330, 150, "0,1,0"], [345, 150, "1,1,1"]], "offset");
});
