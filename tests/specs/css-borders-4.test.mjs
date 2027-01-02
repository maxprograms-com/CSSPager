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
import { BorderBox, FLOWS, LOGICAL_SIDES, SIDES } from "../support/BorderBox.mjs";
import { Expect } from "../support/Expect.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const BLACK = "#000000";
const WHITE = "#ffffff";

const suite = new SpecSuite("css-borders-4");
const fixture = new BorderBox();

function check(runner, css, expected, message) {
    fixture.check(runner, css, expected, message);
}

function all(width, color) {
    return { top: [width, color], right: [width, color], bottom: [width, color], left: [width, color] };
}

for (const side of SIDES) {
    suite.test("border-" + side + "-width", "keywords, lengths, snapping and invalid values", (runner) => {
        const property = "border-" + side + "-width";
        const at = (value, width, message) => check(runner, "border: 6px solid " + RED + "; " + property + ": " + value,
            { ...all(6, RED), [side]: [width, RED] }, message ?? value);
        // §2.3: thin, medium and thick are 1px, 3px and 5px.
        at("thin", 1);
        at("medium", 3);
        at("thick", 5);
        at("10px", 10);
        at("0.5em", 10);
        // A computed width is snapped: below 1px up to 1px, otherwise down to a whole number of pixels.
        at("2.75px", 2);
        at("0.4px", 1);
        at("0", 0);
        for (const value of ["-2px", "10%", "4", "wide", "1px 2px"]) {
            at("10px; " + property + ": " + value, 10, "invalid " + value);
        }
        check(runner, "border-style: solid; border-color: " + RED, all(3, RED), "initial medium");
    });

    suite.test("border-" + side + "-style", "none and hidden remove the border and the others draw it", (runner) => {
        const property = "border-" + side + "-style";
        const base = "border: 8px solid " + RED + "; " + property + ": ";
        for (const value of ["none", "hidden"]) {
            check(runner, base + value, { ...all(8, RED), [side]: [0, RED] }, value);
        }
        check(runner, base + "solid", all(8, RED), "solid");
        for (const value of ["dotted", "dashed", "double", "groove", "ridge", "inset", "outset"]) {
            const page = fixture.render(runner, base + value);
            const widths = { top: 8, right: 8, bottom: 8, left: 8 };
            const outer = fixture.outer(widths);
            const along = side === "top" || side === "bottom" ? outer.width : outer.height;
            const colors = new Set();
            for (let step = 8; step < along - 8; step += 0.5) {
                for (let depth = 0.5; depth < 8; depth += 0.5) {
                    const x = side === "left" ? outer.x + depth : side === "right" ? outer.x + outer.width - depth : outer.x + step;
                    const y = side === "top" ? outer.y + depth : side === "bottom" ? outer.y + outer.height - depth : outer.y + step;
                    colors.add(page.colorAt(x, y).join());
                }
            }
            if (value === "dotted" || value === "dashed" || value === "double") {
                assert.ok(colors.has("1,1,1") && colors.has("1,0,0"), value + " has painted parts and gaps");
            } else if (value === "groove" || value === "ridge") {
                assert.ok(colors.size >= 2 && !colors.has("1,1,1"), value + " uses two shades");
            } else {
                assert.ok(!colors.has("1,1,1"), value + " is continuous");
            }
        }
        check(runner, "border-width: 8px; border-color: " + RED, {}, "initial none");
        check(runner, base + "none; " + property + ": wavy", { ...all(8, RED), [side]: [0, RED] }, "invalid value");
    });

    suite.test("border-" + side + "-color", "every color form, currentcolor by default", (runner) => {
        const property = "border-" + side + "-color";
        const base = "border: 8px solid " + RED + "; " + property + ": ";
        const at = (value, color, message) => check(runner, base + value, { ...all(8, RED), [side]: [8, color] }, message ?? value);
        at("blue", BLUE);
        at("#0f0", GREEN);
        at("rgb(0 0 255)", BLUE);
        at("hsl(120 100% 50%)", GREEN);
        at("blue; color: black", BLUE);
        at("currentcolor; color: " + BLUE, BLUE);
        at("blue; " + property + ": 7", BLUE, "invalid value");
        check(runner, "border-style: solid; border-width: 8px; color: " + GREEN, all(8, GREEN), "initial currentcolor");
        const clear = fixture.render(runner, base + "transparent");
        const found = fixture.measure(clear, fixture.outer({ top: 8, right: 8, bottom: 8, left: 8 }));
        assert.equal(found[side].width, 0, "transparent paints nothing");
    });

    suite.test("border-" + side, "sets width, style and color in any order and resets the omitted ones", (runner) => {
        const property = "border-" + side;
        check(runner, property + ": 10px solid " + RED, { [side]: [10, RED] }, "width style color");
        check(runner, property + ": " + RED + " solid 10px", { [side]: [10, RED] }, "reversed");
        check(runner, "color: " + BLUE + "; " + property + ": solid", { [side]: [3, BLUE] }, "style only");
        check(runner, property + ": 10px solid " + RED + "; " + property + ": 4px " + GREEN, {}, "style reset to none");
        check(runner, property + ": 10px solid " + RED + "; " + property + ": solid", { [side]: [3, BLACK] }, "width and color reset");
        for (const value of ["1px 2px solid", "solid solid", "10px wavy"]) {
            check(runner, property + ": 10px solid " + RED + "; " + property + ": " + value, { [side]: [10, RED] }, "invalid " + value);
        }
    });
}

for (const flow of LOGICAL_SIDES) {
    const base = "border: 6px solid " + RED + "; ";

    suite.test("border-" + flow + "-width", "maps to the physical side of the writing mode", (runner) => {
        for (const mode of FLOWS) {
            const side = mode[flow];
            check(runner, base + mode.css + "; border-" + flow + "-width: 12px", { ...all(6, RED), [side]: [12, RED] }, mode.name);
            check(runner, base + mode.css + "; border-" + flow + "-width: 12px; border-" + side + "-width: 9px", { ...all(6, RED), [side]: [9, RED] },
                mode.name + " physical later");
        }
        check(runner, base + "border-" + flow + "-width: thick; border-" + flow + "-width: -1px", { ...all(6, RED), [FLOWS[0][flow]]: [5, RED] }, "invalid");
    });

    suite.test("border-" + flow + "-style", "maps to the physical side of the writing mode", (runner) => {
        for (const mode of FLOWS) {
            check(runner, base + mode.css + "; border-" + flow + "-style: none", { ...all(6, RED), [mode[flow]]: [0, RED] }, mode.name);
        }
        check(runner, base + "border-" + flow + "-style: none; border-" + flow + "-style: wavy", { ...all(6, RED), [FLOWS[0][flow]]: [0, RED] }, "invalid");
    });

    suite.test("border-" + flow + "-color", "maps to the physical side of the writing mode", (runner) => {
        for (const mode of FLOWS) {
            check(runner, base + mode.css + "; border-" + flow + "-color: " + BLUE, { ...all(6, RED), [mode[flow]]: [6, BLUE] }, mode.name);
        }
        check(runner, base + "border-" + flow + "-color: blue; border-" + flow + "-color: 4px", { ...all(6, RED), [FLOWS[0][flow]]: [6, BLUE] }, "invalid");
    });

    suite.test("border-" + flow, "sets the three longhands of one flow-relative side", (runner) => {
        for (const mode of FLOWS) {
            check(runner, mode.css + "; border-" + flow + ": 10px solid " + RED, { [mode[flow]]: [10, RED] }, mode.name);
        }
        check(runner, "border-" + flow + ": 10px solid " + RED + "; border-" + flow + ": 4px", {}, "style reset");
    });
}

for (const axis of ["block", "inline"]) {
    const sidesOf = (mode) => [mode[axis + "-start"], mode[axis + "-end"]];
    const base = "border: 6px solid " + RED + "; ";

    suite.test("border-" + axis, "sets both sides of the axis alike", (runner) => {
        for (const mode of [FLOWS[0], FLOWS[2]]) {
            const [start, end] = sidesOf(mode);
            check(runner, mode.css + "; border-" + axis + ": 10px solid " + BLUE, { [start]: [10, BLUE], [end]: [10, BLUE] }, mode.name);
        }
        check(runner, "border-" + axis + ": 10px solid " + BLUE + "; border-" + axis + ": 10px 4px", axis === "block"
            ? { top: [10, BLUE], bottom: [10, BLUE] } : { left: [10, BLUE], right: [10, BLUE] }, "two widths are invalid");
    });

    for (const [kind, one, two, expected] of [
        ["width", "12px", "12px 9px", [[12, RED], [9, RED]]], ["style", "none", "none solid", [[0, RED], [6, RED]]],
        ["color", BLUE, BLUE + " " + GREEN, [[6, BLUE], [6, GREEN]]]
    ]) {
        suite.test("border-" + axis + "-" + kind, "one value for both sides or start then end", (runner) => {
            const property = "border-" + axis + "-" + kind;
            for (const mode of [FLOWS[0], FLOWS[3]]) {
                const [start, end] = sidesOf(mode);
                check(runner, base + mode.css + "; " + property + ": " + two, { ...all(6, RED), [start]: expected[0], [end]: expected[1] }, mode.name + " two");
                check(runner, base + mode.css + "; " + property + ": " + one, { ...all(6, RED), [start]: expected[0], [end]: expected[0] }, mode.name + " one");
            }
            const [start, end] = sidesOf(FLOWS[0]);
            check(runner, base + property + ": " + one + "; " + property + ": " + one + " " + one + " " + one,
                { ...all(6, RED), [start]: expected[0], [end]: expected[0] }, "three values are invalid");
        });
    }
}

suite.test("border", "sets all four sides and resets border-image", (runner) => {
    check(runner, "border: 8px solid " + RED, all(8, RED), "all");
    check(runner, "border-left: 20px dotted " + BLUE + "; border: 8px solid " + RED, all(8, RED), "resets the sides");
    check(runner, "border: 8px solid " + RED + "; border: 4px", {}, "style reset");
    check(runner, "border: 8px solid " + RED + "; border: 1px 2px solid", all(8, RED), "one value per component");
    const image = fixture.render(runner, "border-image: linear-gradient(blue, blue) 1; border: 8px solid " + RED);
    Expect.color(image.colorAt(104, 130), RED, "border-image reset");
});

for (const [property, values] of [
    ["border-width", [["4px", [4, 4, 4, 4]], ["4px 8px", [4, 8, 4, 8]], ["4px 8px 12px", [4, 8, 12, 8]], ["4px 8px 12px 16px", [4, 8, 12, 16]]]],
    ["border-style", [["none", [0, 0, 0, 0]], ["solid none", [6, 0, 6, 0]], ["solid none hidden", [6, 0, 0, 0]], ["none solid solid none", [0, 6, 6, 0]]]]
]) {
    suite.test(property, "one to four values in the order top, right, bottom, left", (runner) => {
        for (const [value, widths] of values) {
            const expected = Object.fromEntries(SIDES.map((side, i) => [side, [widths[i], RED]]));
            check(runner, "border: 6px solid " + RED + "; " + property + ": " + value, expected, value);
        }
        check(runner, "border: 6px solid " + RED + "; " + property + ": " + (property === "border-width" ? "1px 1px 1px 1px 1px" : "none wavy"),
            all(6, RED), "invalid");
    });
}

suite.test("border-color", "one to four values in the order top, right, bottom, left", (runner) => {
    const [r, g, b, k] = [RED, GREEN, BLUE, BLACK];
    for (const [value, colors] of [[b, [b, b, b, b]], [b + " " + g, [b, g, b, g]], [b + " " + g + " " + k, [b, g, k, g]],
        [b + " " + g + " " + k + " " + r, [b, g, k, r]]]) {
        check(runner, "border: 6px solid " + RED + "; border-color: " + value, Object.fromEntries(SIDES.map((side, i) => [side, [6, colors[i]]])), value);
    }
    check(runner, "border: 6px solid " + RED + "; border-color: blue blue blue blue blue", all(6, RED), "five values are invalid");
});

for (const [property, list] of [["border-color", "stripes(red, blue)"], ["border-top-color", "stripes(red, blue)"]]) {
    suite.test(property, "draws the stripes of an image-1D from the padding edge outwards", (runner) => {
        const page = fixture.render(runner, "border: 20px solid black; " + property + ": " + list);
        const outer = fixture.outer({ top: 20, right: 20, bottom: 20, left: 20 });
        const x = outer.x + outer.width / 2;
        Expect.color(page.colorAt(x, outer.y + 15), RED, "first stripe inside");
        Expect.color(page.colorAt(x, outer.y + 5), BLUE, "second stripe outside");
    });
}

suite.test("border-color", "takes a list of stripes for each side, each drawn outwards from the padding edge", (runner) => {
    const page = fixture.render(runner, "border: 20px solid black; border-color: stripes(red, blue) stripes(#00ff00, black)");
    const outer = fixture.outer({ top: 20, right: 20, bottom: 20, left: 20 });
    const x = outer.x + outer.width / 2;
    const y = outer.y + outer.height / 2;
    Expect.color(page.colorAt(x, outer.y + 15), RED, "top inner");
    Expect.color(page.colorAt(x, outer.y + outer.height - 15), RED, "bottom inner");
    Expect.color(page.colorAt(x, outer.y + outer.height - 5), BLUE, "bottom outer");
    Expect.color(page.colorAt(outer.x + 15, y), GREEN, "left inner");
    Expect.color(page.colorAt(outer.x + 5, y), BLACK, "left outer");
    Expect.color(page.colorAt(outer.x + outer.width - 15, y), GREEN, "right inner");
});

suite.test("border-color", "stripes take their thickness from the list", (runner) => {
    const page = fixture.render(runner, "border: 20px solid black; border-color: stripes(red 5px, blue)");
    const outer = fixture.outer({ top: 20, right: 20, bottom: 20, left: 20 });
    const x = outer.x + outer.width / 2;
    Expect.color(page.colorAt(x, outer.y + 17), RED, "5px at the padding edge");
    Expect.color(page.colorAt(x, outer.y + 12), BLUE, "the rest");
});

const CORNERS = { "top-left": [100, 100, 1, 1], "top-right": [300, 100, -1, 1], "bottom-right": [300, 200, -1, -1], "bottom-left": [100, 200, 1, -1] };
const NAMES = Object.keys(CORNERS);

class Radii {
    render(runner, css) {
        return runner.render({
            xml: "<r><a/></r>",
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 200px; height: 100px; background: " + RED + "; " + css + " }"
        }).page();
    }

    painted(page, corner, x, y) {
        const [cornerX, cornerY, inwardX, inwardY] = CORNERS[corner];
        return page.colorAt(cornerX + inwardX * x, cornerY + inwardY * y).join() === "1,0,0";
    }

    corner(page, corner, rx, ry, message) {
        if (rx === 0 || ry === 0) {
            assert.ok(this.painted(page, corner, 0.6, 0.6), message + " " + corner + " is square");
            return;
        }
        // Along the diagonal of the ellipse's box the curve is at 1 - 1/sqrt(2) = 0.29 of each radius.
        assert.ok(!this.painted(page, corner, rx * 0.22, ry * 0.22), message + " " + corner + " outside the curve");
        assert.ok(this.painted(page, corner, rx * 0.37, ry * 0.37), message + " " + corner + " inside the curve");
    }

    check(runner, css, radii, message) {
        const page = this.render(runner, css);
        NAMES.forEach((corner, i) => this.corner(page, corner, radii[i][0], radii[i][1], message));
    }
}

const radii = new Radii();
const only = (corner, rx, ry) => NAMES.map((name) => (name === corner ? [rx, ry] : [0, 0]));

for (const corner of NAMES) {
    const property = "border-" + corner + "-radius";
    suite.test(property, "lengths, percentages, two radii and invalid values", (runner) => {
        radii.check(runner, property + ": 40px", only(corner, 40, 40), "circle");
        radii.check(runner, property + ": 60px 30px", only(corner, 60, 30), "legacy two values");
        radii.check(runner, property + ": 60px / 30px", only(corner, 60, 30), "slash form");
        radii.check(runner, property + ": 25% 50%", only(corner, 50, 50), "percentages of width and height");
        radii.check(runner, property + ": 0 40px", only(corner, 0, 0), "zero makes a square corner");
        radii.check(runner, property + ": 40px; " + property + ": -1px", only(corner, 40, 40), "negative");
        radii.check(runner, property + ": 40px; " + property + ": 1px 2px 3px", only(corner, 40, 40), "three values");
        radii.check(runner, "", only(corner, 0, 0), "initial");
    });
}

suite.test("border-radius", "one to four radii from the top left, with vertical radii after a slash", (runner) => {
    const same = (values) => values.map((value) => [value, value]);
    radii.check(runner, "border-radius: 40px", same([40, 40, 40, 40]), "one");
    radii.check(runner, "border-radius: 40px 20px", same([40, 20, 40, 20]), "two");
    radii.check(runner, "border-radius: 40px 20px 30px", same([40, 20, 30, 20]), "three");
    radii.check(runner, "border-radius: 40px 20px 30px 16px", same([40, 20, 30, 16]), "four");
    radii.check(runner, "border-radius: 40px / 20px", [[40, 20], [40, 20], [40, 20], [40, 20]], "slash");
    radii.check(runner, "border-radius: 40px 20px / 16px 30px", [[40, 16], [20, 30], [40, 16], [20, 30]], "lists on both sides");
    radii.check(runner, "border-radius: 40px; border-radius: 1px 2px 3px 4px 5px", same([40, 40, 40, 40]), "invalid");
});

suite.test(["border-radius", "border-top-left-radius"], "curves that overlap are scaled down together", (runner) => {
    // §3.3: f = min(200 / 300, 100 / 150) for two 150px radii on the top side and 150px on the left.
    const page = radii.render(runner, "border-radius: 150px 150px 0 0");
    radii.corner(page, "top-left", 100, 100, "scaled");
    radii.corner(page, "top-right", 100, 100, "scaled");
});

suite.test("border-radius", "gives the inner curve the outer radius less the border width", (runner) => {
    const page = radii.render(runner, "border: 20px solid " + BLUE + "; border-radius: 60px");
    Expect.color(page.colorAt(110, 110), WHITE, "outside the outer curve");
    Expect.color(page.colorAt(126, 126), BLUE, "between the curves");
    Expect.color(page.colorAt(136, 136), RED, "inside the inner curve");
});

suite.test("border-radius", "leaves the inner corner square when the border is wider than the radius", (runner) => {
    const page = radii.render(runner, "border: 40px solid " + BLUE + "; border-radius: 20px");
    Expect.color(page.colorAt(139, 139), BLUE, "border up to the padding edge");
    Expect.color(page.colorAt(141, 141), RED, "square padding edge");
});

suite.test("border-radius", "curves the content edge by the padding edge radius less the padding", (runner) => {
    const page = radii.render(runner, "padding: 30px; border-radius: 50px; background-clip: content-box");
    Expect.color(page.colorAt(132, 132), WHITE, "outside the content curve");
    Expect.color(page.colorAt(150, 132), RED, "content side");
});

suite.test("border-radius", "reduces every radius when the curves of one side overlap", (runner) => {
    const page = radii.render(runner, "border-radius: 300px 0 0 40px");
    radii.corner(page, "bottom-left", 40 * 100 / 340, 40 * 100 / 340, "reduced with the rest");
    radii.corner(page, "top-left", 300 * 100 / 340, 300 * 100 / 340, "reduced");
});

suite.test(["border-radius", "border-image"], "does not shape a border image", (runner) => {
    const page = radii.render(runner, "border: 10px solid transparent; border-image: linear-gradient(blue, blue) 1; border-radius: 50px");
    Expect.color(page.colorAt(102, 102), BLUE, "square corner");
});

suite.test(["border-radius", "border-style"], "styles follow the curve of the border", (runner) => {
    const page = radii.render(runner, "border: 30px double " + BLUE + "; border-radius: 80px");
    const runs = [];
    for (let distance = 90; distance > 40; distance -= 0.5) {
        const at = 180 - distance / Math.SQRT2;
        const color = page.colorAt(at, at).join();
        if (runs[runs.length - 1] !== color) {
            runs.push(color);
        }
    }
    assert.deepEqual(runs, ["1,1,1", "0,0,1", "1,0,0", "0,0,1", "1,0,0"], "two curved lines along the corner diagonal");
});

suite.test(["border", "border-style"], "takes the CSS wide keywords", (runner) => {
    const render = (css) => runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p { display: contents; border: 8px solid " + BLUE + " } a { display: block; position: absolute; left: 100px; top: 100px; "
            + "width: 100px; height: 50px; " + css + " }"
    }).page();
    Expect.color(render("border: inherit").colorAt(104, 130), BLUE, "inherit");
    Expect.color(render("border: 8px solid " + BLUE + "; border-style: initial").colorAt(104, 130), WHITE, "initial");
    Expect.color(render("").colorAt(104, 130), WHITE, "not inherited");
});

suite.test(["border", "border-color"], "does not apply to first lines or to ruby containers", (runner) => {
    const line = runner.render({ xml: "<r><a>aaaa</a></r>", css: "a { display: block } a::first-line { border: 10px solid " + BLUE + " }" }).page();
    assert.equal(line.fills(BLUE).length, 0, "::first-line");
    const ruby = runner.render({
        xml: "<r><a><c><b>xx</b></c></a></r>",
        css: "a { display: ruby } b { display: ruby-base } c { display: ruby-base-container; border: 5px solid " + BLUE + " }"
    }).page();
    assert.equal(ruby.fills(BLUE).length, 0, "ruby base container");
});

suite.test("border-radius", "clips the content of a box that does not leave overflow visible and replaced content", (runner) => {
    const clipped = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; margin: 100px 0 0 100px; width: 200px; height: 100px; border-radius: 60px; overflow: hidden }"
            + " b { display: block; height: 100px; background: " + BLUE + " }"
    }).page();
    Expect.color(clipped.colorAt(103, 103), WHITE, "corner of the content");
    Expect.color(clipped.colorAt(103, 150), BLUE, "side");
    const image = runner.render({
        xml: "<r><a/></r>", files: { "blue.png": new PngWriter().image(20, 10, () => [0, 0, 255]) },
        css: "a { display: block; margin: 100px 0 0 100px; content: url(blue.png); width: 200px; height: 100px; border-radius: 60px }"
    }).page();
    Expect.color(image.colorAt(103, 103), WHITE, "corner of an image");
    Expect.color(image.colorAt(200, 150), BLUE, "middle of an image");
});

suite.test("border-radius", "lets one border take the whole corner when the adjoining one has no width", (runner) => {
    const page = radii.render(runner, "border-top: 20px solid " + BLUE + "; border-radius: 60px");
    Expect.color(page.colorAt(150, 110), BLUE, "top side");
    Expect.color(page.colorAt(124, 120), BLUE, "corner");
});

suite.test("border-radius", "applies to tables and cells with separate borders only", (runner) => {
    const corner = (collapse, target) => runner.render({
        xml: "<r><a><b><c/></b></a></r>",
        css: "a { display: table; margin: 100px 0 0 100px; width: 200px; border-spacing: 0; border-collapse: " + collapse + " }"
            + " b { display: table-row } c { display: table-cell; height: 100px } " + target + " { background: " + RED + "; border-radius: 60px }"
    }).page().colorAt(103, 103);
    Expect.color(corner("separate", "a"), WHITE, "table");
    Expect.color(corner("separate", "c"), WHITE, "cell");
    Expect.color(corner("collapse", "a"), RED, "collapsed table");
    Expect.color(corner("collapse", "c"), RED, "collapsed cell");
});

for (const [property, corners] of [
    ["border-top-radius", ["top-left", "top-right"]], ["border-right-radius", ["top-right", "bottom-right"]],
    ["border-bottom-radius", ["bottom-left", "bottom-right"]], ["border-left-radius", ["top-left", "bottom-left"]],
    ["border-block-start-radius", ["top-left", "top-right"]], ["border-block-end-radius", ["bottom-left", "bottom-right"]],
    ["border-inline-start-radius", ["top-left", "bottom-left"]], ["border-inline-end-radius", ["top-right", "bottom-right"]]
]) {
    suite.test(property, "sets the two corners of the side, horizontal radii before the slash", (runner) => {
        const expect = (first, second) => NAMES.map((name) => (name === corners[0] ? first : name === corners[1] ? second : [0, 0]));
        radii.check(runner, property + ": 40px", expect([40, 40], [40, 40]), "one");
        // §3.6.1: without a slash each value is both radii of one corner.
        radii.check(runner, property + ": 40px 20px", expect([40, 40], [20, 20]), "two");
        radii.check(runner, property + ": 40px / 20px", expect([40, 20], [40, 20]), "slash");
        radii.check(runner, property + ": 40px 20px / 16px 30px", expect([40, 16], [20, 30]), "both lists");
        radii.check(runner, property + ": 40px; " + property + ": 1px 2px 3px", expect([40, 40], [40, 40]), "invalid");
    });
}

for (const [property, block, inline] of [
    ["border-start-start-radius", "block-start", "inline-start"], ["border-start-end-radius", "block-start", "inline-end"],
    ["border-end-start-radius", "block-end", "inline-start"], ["border-end-end-radius", "block-end", "inline-end"]
]) {
    suite.test(property, "maps to the corner its block and inline sides meet in", (runner) => {
        for (const mode of FLOWS) {
            const sides = [mode[block], mode[inline]];
            const corner = (sides.includes("top") ? "top" : "bottom") + "-" + (sides.includes("left") ? "left" : "right");
            const css = "writing-mode: " + mode.css.split("writing-mode: ")[1] + "; " + property + ": 40px";
            radii.check(runner, css, only(corner, 40, 40), mode.name);
        }
    });
}
