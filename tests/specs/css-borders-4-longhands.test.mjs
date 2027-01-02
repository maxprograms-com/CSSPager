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
import { CORNER_NAMES, CornerBox, LOGICAL_CORNERS, SIDE_CORNERS } from "../support/CornerBox.mjs";
import { Expect } from "../support/Expect.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const BLUE = "#0000ff";
const BLACK = "#000000";
const WHITE = "#ffffff";

const suite = new SpecSuite("css-borders-4-longhands");
const borders = new BorderBox();
const corners = new CornerBox();
const HORIZONTAL = FLOWS[0];
const NOT_INHERITED = ["", "initial", "unset", "revert"];

function parent(css) {
    return "r { " + css + " }";
}

function sides(names, value, others) {
    return Object.fromEntries(SIDES.map((side) => [side, names.includes(side) ? value : others]));
}

function own(property, other, keyword) {
    // An earlier declaration of another value shows that the keyword replaces it.
    return keyword === "" ? "" : property + ": " + other + "; " + property + ": " + keyword;
}

const LINE_SIDES = [
    ...SIDES.map((side) => [side, [side]]), ...LOGICAL_SIDES.map((side) => [side, [HORIZONTAL[side]]]),
    ["block", ["top", "bottom"]], ["inline", ["left", "right"]]
];

const LINE_KINDS = [
    { kind: "width", base: "border-style: solid; border-color: red; ", value: "12px", other: "9px", initial: [3, RED], inherited: [12, RED] },
    { kind: "style", base: "border-width: 6px; border-color: red; ", value: "solid", other: "solid", initial: [0, RED], inherited: [6, RED] },
    { kind: "color", base: "border-style: solid; border-width: 6px; ", value: BLUE, other: RED, initial: [6, BLACK], inherited: [6, BLUE] }
];

for (const [name, names] of LINE_SIDES) {
    for (const { kind, base, value, other, initial, inherited } of LINE_KINDS) {
        const property = "border-" + name + "-" + kind;
        suite.test(property, "is not inherited and takes the CSS-wide keywords", (runner) => {
            const outside = parent("border: 6px solid black; " + property + ": " + value);
            for (const keyword of NOT_INHERITED) {
                borders.check(runner, base + own(property, other, keyword), sides(names, initial, initial), keyword === "" ? "not declared" : keyword, outside);
            }
            const before = kind === "style" ? "none" : other;
            borders.check(runner, base + own(property, before, "inherit"), sides(names, inherited, initial), "inherit", outside);
        });
    }

    suite.test("border-" + name, "is not inherited and takes the CSS-wide keywords", (runner) => {
        const property = "border-" + name;
        const outside = parent(property + ": 10px solid " + BLUE);
        for (const keyword of NOT_INHERITED) {
            borders.check(runner, own(property, "4px solid red", keyword), {}, keyword === "" ? "not declared" : keyword, outside);
        }
        borders.check(runner, own(property, "4px solid red", "inherit"), sides(names, [10, BLUE], [0, BLUE]), "inherit", outside);
    });
}

const only = (names, radius) => CornerBox.some(names, names.map(() => radius), 0);
const shaped = (names, shape) => CornerBox.some(names, names.map(() => shape), "round");
const ROUND = CornerBox.all("round");

// The corners a list of properties names, in horizontal left to right text.
const NAMED_CORNERS = [
    ...CORNER_NAMES.map((name) => [name, [name]]),
    ...LOGICAL_CORNERS.map(([name, block, inline]) => [name, [CornerBox.cornerOf(HORIZONTAL, block, inline)]]), ...SIDE_CORNERS
];

for (const [name, names] of NAMED_CORNERS) {
    const radius = "border-" + name + "-radius";
    // The case of border-bottom-right-radius is in css-borders-4-decorations.
    if (name !== "bottom-right") {
        suite.test(radius, "is not inherited and takes the CSS-wide keywords", (runner) => {
            const outside = parent(radius + ": 60px");
            for (const keyword of NOT_INHERITED) {
                corners.check(runner, own(radius, "40px", keyword), ROUND, CornerBox.all(0), keyword === "" ? "not declared" : keyword, outside);
            }
            corners.check(runner, own(radius, "20px", "inherit"), ROUND, only(names, 60), "inherit", outside);
        });
    }
}

for (const [name, names] of [...NAMED_CORNERS, ["", CORNER_NAMES]]) {
    const prefix = name === "" ? "corner" : "corner-" + name;
    const shape = prefix + "-shape";

    suite.test(shape, "is not inherited and takes the CSS-wide keywords", (runner) => {
        const base = "border-radius: 60px; ";
        const outside = parent(shape + ": bevel");
        for (const keyword of NOT_INHERITED) {
            corners.check(runner, base + own(shape, "scoop", keyword), ROUND, CornerBox.all(60), keyword === "" ? "not declared" : keyword, outside);
        }
        corners.check(runner, base + own(shape, "scoop", "inherit"), shaped(names, "bevel"), CornerBox.all(60), "inherit", outside);
    });

    suite.test(prefix, "is not inherited and takes the CSS-wide keywords", (runner) => {
        const outside = parent(prefix + ": 60px bevel");
        for (const keyword of NOT_INHERITED) {
            corners.check(runner, own(prefix, "40px scoop", keyword), ROUND, CornerBox.all(0), keyword === "" ? "not declared" : keyword, outside);
        }
        corners.check(runner, own(prefix, "40px scoop", "inherit"), shaped(names, "bevel"), only(names, 60), "inherit", outside);
    });
}

suite.test("border-shape", "is not inherited and takes the CSS-wide keywords", (runner) => {
    const outside = parent("border-shape: circle(50px)");
    for (const keyword of NOT_INHERITED) {
        const page = corners.render(runner, own("border-shape", "inset(40px)", keyword), outside);
        corners.points(page, [[2, 2, RED], [150, 100, RED], [298, 198, RED]], keyword === "" ? "not declared" : keyword);
    }
    const page = corners.render(runner, own("border-shape", "inset(40px)", "inherit"), outside);
    corners.points(page, [[150, 100, RED], [150, 55, RED], [60, 100, WHITE], [240, 100, WHITE]], "inherit");
});

for (const flow of LOGICAL_SIDES) {
    const base = "border: 6px solid red; ";
    const each = (run) => {
        for (const mode of FLOWS) {
            run(mode, mode[flow]);
        }
    };

    suite.test("border-" + flow + "-width", "a later flow-relative declaration replaces the physical one", (runner) => {
        each((mode, side) => borders.check(runner, base + mode.css + "; border-" + side + "-width: 9px; border-" + flow + "-width: 12px",
            sides([side], [12, RED], [6, RED]), mode.name));
    });

    suite.test("border-" + flow + "-style", "the last of the physical and flow-relative declarations wins", (runner) => {
        const at = (mode, side, first, second, width) => borders.check(runner, base + mode.css + "; " + first + "; " + second,
            sides([side], [width, RED], [6, RED]), mode.name + " " + first + " then " + second);
        each((mode, side) => {
            at(mode, side, "border-" + side + "-style: none", "border-" + flow + "-style: solid", 6);
            at(mode, side, "border-" + flow + "-style: solid", "border-" + side + "-style: none", 0);
        });
    });

    suite.test("border-" + flow + "-color", "the last of the physical and flow-relative declarations wins", (runner) => {
        const at = (mode, side, first, second) => borders.check(runner, base + mode.css + "; border-" + first + "-color: black; border-" + second
            + "-color: blue", sides([side], [6, BLUE], [6, RED]), mode.name + " " + first + " then " + second);
        each((mode, side) => {
            at(mode, side, side, flow);
            at(mode, side, flow, side);
        });
    });

    suite.test("border-" + flow, "the last of the physical and flow-relative declarations wins", (runner) => {
        const at = (mode, side, first, second) => borders.check(runner, mode.css + "; border-" + first + ": 4px solid red; border-" + second
            + ": 10px solid blue", { [side]: [10, BLUE] }, mode.name + " " + first + " then " + second);
        each((mode, side) => {
            at(mode, side, side, flow);
            at(mode, side, flow, side);
        });
    });
}

for (const [name, block, inline] of LOGICAL_CORNERS) {
    suite.test("border-" + name + "-radius", "the last of the physical and flow-relative declarations wins", (runner) => {
        for (const mode of FLOWS) {
            const corner = CornerBox.cornerOf(mode, block, inline);
            for (const [first, second] of [[corner, name], [name, corner]]) {
                corners.check(runner, mode.css + "; border-" + first + "-radius: 20px; border-" + second + "-radius: 60px", ROUND, only([corner], 60),
                    mode.name + " " + first + " then " + second);
            }
        }
    });

    suite.test("corner-" + name + "-shape", "the last of the physical and flow-relative declarations wins", (runner) => {
        for (const mode of FLOWS) {
            const corner = CornerBox.cornerOf(mode, block, inline);
            for (const [first, second] of [[corner, name], [name, corner]]) {
                corners.check(runner, "border-radius: 60px; " + mode.css + "; corner-" + first + "-shape: scoop; corner-" + second + "-shape: bevel",
                    shaped([corner], "bevel"), CornerBox.all(60), mode.name + " " + first + " then " + second);
            }
        }
    });
}

// The start and end corners of each side in vertical-rl and in right to left text.
for (const [side, names, mode] of [
    ["block-start", ["top-right", "bottom-right"], "writing-mode: vertical-rl"], ["block-end", ["top-left", "bottom-left"], "writing-mode: vertical-rl"],
    ["inline-start", ["top-right", "top-left"], "writing-mode: vertical-rl"],
    ["inline-end", ["bottom-right", "bottom-left"], "writing-mode: vertical-rl"], ["block-start", ["top-right", "top-left"], "direction: rtl"]
]) {
    suite.test("border-" + side + "-radius", "takes its radii in the start and end order of the other axis with " + mode, (runner) => {
        const property = mode + "; border-" + side + "-radius: ";
        corners.check(runner, property + "80px 40px", ROUND, CornerBox.some(names, [80, 40], 0), "two radii");
        corners.check(runner, property + "80px 40px / 30px 60px", ROUND, CornerBox.some(names, [[80, 30], [40, 60]], 0), "two lists");
    });
}

for (const [side, names] of SIDE_CORNERS) {
    suite.test("border-" + side + "-radius", "percentages, and invalid radii on either side of the slash", (runner) => {
        const property = "border-" + side + "-radius";
        corners.check(runner, property + ": 20%", ROUND, CornerBox.some(names, [[60, 40], [60, 40]], 0), "percentages of each dimension");
        for (const value of ["-1px", "20px -1px", "20px / -1px", "20px / 1px 2px 3px", "1px 2px 3px / 20px", "20px /", "/ 20px", "20px / 20px / 20px", "20"]) {
            corners.check(runner, property + ": 60px; " + property + ": " + value, ROUND, only(names, 60), "invalid " + value);
        }
    });
}

for (const name of CORNER_NAMES) {
    suite.test("border-" + name + "-radius", "takes one radius at each side of a slash", (runner) => {
        const property = "border-" + name + "-radius";
        corners.check(runner, property + ": 20% / 10%", ROUND, CornerBox.some([name], [[60, 20]], 0), "percentages");
        for (const value of ["20px 20px / 20px", "20px / 20px 20px", "20px / -1px", "20px /", "/ 20px"]) {
            corners.check(runner, property + ": 60px; " + property + ": " + value, ROUND, only([name], 60), "invalid " + value);
        }
    });
}

function letter(runner, css) {
    // The first letter is a float of 52 by 60 pixels at 100,100: 12 by 20 of text and 20 of padding around it.
    return runner.render({
        xml: "<r><a>MM</a></r>",
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 200px } a::first-letter { float: left; padding: 20px; "
            + "line-height: 20px; background: red; " + css + " }"
    }).page();
}

for (const [property, css, points] of [
    ["border-radius", "border-radius: 25px", [[103, 103, WHITE], [110, 110, RED], [126, 102, RED], [149, 157, WHITE]]],
    ["corner-shape", "border-radius: 25px; corner-shape: bevel", [[110, 110, WHITE], [115, 115, RED], [126, 102, RED]]],
    ["border-shape", "border-shape: circle(20px)", [[126, 115, RED], [103, 130, WHITE], [126, 105, WHITE]]]
]) {
    suite.test(property, "applies to the first letter", (runner) => {
        const square = letter(runner, "");
        Expect.color(square.colorAt(103, 103), RED, "without the property");
        const page = letter(runner, css);
        for (const [x, y, color] of points) {
            Expect.color(page.colorAt(x, y), color, css + " at " + x + "," + y);
        }
    });
}

suite.test("border-radius", "applies to the first line", (runner) => {
    const at = (css) => runner.render({
        xml: "<r><a>MMMMMMMMMM MMMMMMMMMM</a></r>",
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 130px } a::first-line { background: red; " + css + " }"
    }).page();
    const plain = at("");
    const box = plain.box(RED);
    Expect.color(plain.colorAt(box.x + 1, box.y + 1), RED, "without a radius");
    const page = at("border-radius: 8px");
    Expect.color(page.colorAt(box.x + 1, box.y + 1), WHITE, "corner");
    Expect.color(page.colorAt(box.x + 60, box.y + 1), RED, "top side");
    assert.ok(box.height < 40, "only the first line has the background");
});
