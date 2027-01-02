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
import { Color } from "../support/Rendered.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const BLACK = "#000000";
const WHITE = "#ffffff";

class Stripes {
    constructor() {
        this.box = new BorderBox();
    }

    render(runner, css) {
        return this.box.render(runner, css);
    }

    at(widths, side, depth, along) {
        const outer = this.box.outer(widths);
        const across = side === "top" || side === "left" ? depth : (side === "bottom" ? outer.height : outer.width) - depth;
        const horizontal = side === "top" || side === "bottom";
        const place = along ?? (horizontal ? outer.width : outer.height) / 2;
        return horizontal ? [outer.x + place, outer.y + across] : [outer.x + across, outer.y + place];
    }

    bands(page, widths, side, bands, message) {
        // Each band is a depth from the border edge and the color expected there, in the middle of the side.
        for (const [depth, color] of bands) {
            const [x, y] = this.at(widths, side, depth);
            Expect.color(page.colorAt(x, y), color, message + " " + side + " at a depth of " + depth);
        }
    }

    points(page, points, message) {
        for (const [x, y, color] of points) {
            Expect.color(page.colorAt(100 + x, 100 + y), color, message + " at " + x + "," + y);
        }
    }
}

const suite = new SpecSuite("css-borders-4-stripes");
const fixture = new Stripes();
const EVEN = { top: 20, right: 20, bottom: 20, left: 20 };
const STRIPED = [[2, BLUE], [8, BLUE], [12, RED], [18, RED], [22, WHITE]];
const PLAIN = [[2, BLACK], [18, BLACK], [22, WHITE]];

function check(page, striped, message) {
    for (const side of SIDES) {
        fixture.bands(page, EVEN, side, striped.includes(side) ? STRIPED : PLAIN, message);
    }
}

for (const side of SIDES) {
    suite.test("border-" + side + "-color", "takes stripes, the first one at the padding edge", (runner) => {
        check(fixture.render(runner, "border: 20px solid black; border-" + side + "-color: stripes(red, blue)"), [side], "stripes");
    });
}

for (const flow of LOGICAL_SIDES) {
    suite.test("border-" + flow + "-color", "takes stripes on the physical side of the writing mode", (runner) => {
        for (const mode of FLOWS) {
            const page = fixture.render(runner, "border: 20px solid black; " + mode.css + "; border-" + flow + "-color: stripes(red, blue)");
            check(page, [mode[flow]], mode.name);
        }
    });
}

for (const axis of ["block", "inline"]) {
    suite.test("border-" + axis + "-color", "takes stripes for one or both sides", (runner) => {
        const property = "border: 20px solid black; border-" + axis + "-color: ";
        for (const mode of [FLOWS[0], FLOWS[3]]) {
            const [start, end] = [mode[axis + "-start"], mode[axis + "-end"]];
            check(fixture.render(runner, mode.css + "; " + property + "stripes(red, blue)"), [start, end], mode.name + " one");
            check(fixture.render(runner, mode.css + "; " + property + "stripes(red, blue) black"), [start], mode.name + " start");
            check(fixture.render(runner, mode.css + "; " + property + "black stripes(red, blue)"), [end], mode.name + " end");
        }
    });
}

suite.test("border-color", "mixes colors and stripes", (runner) => {
    const page = fixture.render(runner, "border: 20px solid; border-color: black stripes(red, blue) black");
    check(page, ["right", "left"], "a missing left is the same as right");
});

const EXAMPLE = {
    top: ["#1e90ff", "#87ceeb"], right: ["#ffff00", "#ffd700"], bottom: ["#90ee90", "#32cd32"], left: ["#cd5c5c", "#ffa500"]
};
const EXAMPLE_CSS = "border: 30px solid; border-color: stripes(dodgerblue, skyblue) stripes(yellow, gold) stripes(lightgreen, limegreen)"
    + " stripes(indianred, orange); ";
const THIRTY = { top: 30, right: 30, bottom: 30, left: 30 };

suite.test("border-color", "draws two colors on each side as in the example", (runner) => {
    const page = fixture.render(runner, EXAMPLE_CSS);
    for (const side of SIDES) {
        const [inner, outer] = EXAMPLE[side];
        fixture.bands(page, THIRTY, side, [[2, outer], [13, outer], [17, inner], [28, inner], [32, WHITE]], "example");
    }
});

suite.test(["border-color", "border-style"], "shows the stripes through the dots of a dotted border as in the example", (runner) => {
    const page = fixture.render(runner, EXAMPLE_CSS + "border-style: dotted");
    for (const side of SIDES) {
        const seen = (depth) => {
            const colors = new Set();
            for (let along = 40; along <= (side === "top" || side === "bottom" ? 120 : 80); along += 0.5) {
                colors.add(Color.hex(page.colorAt(...fixture.at(THIRTY, side, depth, along))));
            }
            return [...colors].sort();
        };
        for (const [depth, color] of [[7, EXAMPLE[side][1]], [23, EXAMPLE[side][0]]]) {
            const colors = seen(depth);
            assert.ok(colors.every((found) => found === color || found === WHITE), side + " at a depth of " + depth + ": " + colors);
            // The short sides may have no dot between their corners, as the spacing of the dots is not defined.
            assert.ok(side === "left" || side === "right" || colors.length === 2, side + " has dots and gaps: " + colors);
        }
    }
});

suite.test(["border-color", "border-radius"], "stripes follow a rounded corner", (runner) => {
    // Three concentric curves around 40,40 with radii of 40, 30 and 20 pixels.
    const page = fixture.render(runner, "border: 20px solid; border-color: stripes(red, blue); border-radius: 40px");
    const at = (radius, color) => [40 - radius * Math.SQRT1_2, 40 - radius * Math.SQRT1_2, color];
    fixture.points(page, [at(42, WHITE), at(38, BLUE), at(32, BLUE), at(28, RED), at(22, RED), at(18, WHITE)], "diagonal");
    for (const angle of [15, 30, 60, 75]) {
        const turn = (angle * Math.PI) / 180;
        for (const [radius, color] of [[35, BLUE], [25, RED]]) {
            fixture.points(page, [[40 - radius * Math.cos(turn), 40 - radius * Math.sin(turn), color]], angle + " degrees");
        }
    }
});

suite.test(["border-color", "corner-shape"], "stripes follow a shaped corner", (runner) => {
    // The bevel is the line x + y = 40; offset by 20 it is x + y = 68.3, and the stripes meet at 54.1.
    const page = fixture.render(runner, "border: 20px solid; border-color: stripes(red, blue); border-radius: 40px; corner-shape: bevel");
    fixture.points(page, [[18, 18, WHITE], [23, 23, BLUE], [31, 31, RED], [37, 37, WHITE]], "bevel");
});

suite.test("border-color", "the width of the border at each side is the total width of its stripes", (runner) => {
    const widths = { top: 8, right: 16, bottom: 24, left: 32 };
    const page = fixture.render(runner, "border: solid; border-width: 8px 16px 24px 32px; border-color: stripes(red, blue)");
    for (const side of SIDES) {
        const half = widths[side] / 2;
        fixture.bands(page, widths, side, [[1, BLUE], [half - 1, BLUE], [half + 1, RED], [widths[side] - 1, RED], [widths[side] + 1, WHITE]], "stripes");
    }
});

suite.test(["border-color", "border-radius"], "the total width changes along a corner between different widths", (runner) => {
    // The outer ellipse has radii of 60px, the inner one of 20px across and 50px down from the padding corner.
    const page = fixture.render(runner, "border: solid; border-width: 10px 0 0 40px; border-color: stripes(red, blue); border-radius: 60px 0 0 0");
    const from = 60 * (1 - Math.SQRT1_2);
    const to = [40 + 20 * (1 - Math.SQRT1_2), 10 + 50 * (1 - Math.SQRT1_2)];
    const between = (part) => [from + (to[0] - from) * part, from + (to[1] - from) * part];
    fixture.points(page, [[...between(0.15), BLUE], [...between(0.85), RED], [...between(1.15), WHITE]], "corner");
});

suite.test(["border", "border-top"], "take a color only, so stripes make them invalid", (runner) => {
    for (const property of ["border", ...SIDES.map((side) => "border-" + side), "border-block", "border-inline",
        ...LOGICAL_SIDES.map((side) => "border-" + side)]) {
        const page = fixture.render(runner, "border: 20px solid " + GREEN + "; " + property + ": 20px solid stripes(red, blue)");
        for (const side of SIDES) {
            fixture.bands(page, EVEN, side, [[5, GREEN], [15, GREEN]], property);
        }
    }
});
