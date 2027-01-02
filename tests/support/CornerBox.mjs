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
import { Expect } from "./Expect.mjs";

export const CORNERS = {
    "top-left": [50, 50, 1, 1], "top-right": [350, 50, -1, 1], "bottom-right": [350, 250, -1, -1], "bottom-left": [50, 250, 1, -1]
};

export const CORNER_NAMES = Object.keys(CORNERS);

export const LOGICAL_CORNERS = [
    ["start-start", "block-start", "inline-start"], ["start-end", "block-start", "inline-end"], ["end-start", "block-end", "inline-start"],
    ["end-end", "block-end", "inline-end"]
];

export const SIDE_CORNERS = [
    ["top", ["top-left", "top-right"]], ["right", ["top-right", "bottom-right"]], ["bottom", ["bottom-left", "bottom-right"]],
    ["left", ["top-left", "bottom-left"]], ["block-start", ["top-left", "top-right"]], ["block-end", ["bottom-left", "bottom-right"]],
    ["inline-start", ["top-left", "bottom-left"]], ["inline-end", ["top-right", "bottom-right"]]
];

export const DEPTHS = {
    square: 0, squircle: 0.159, round: 0.293, bevel: 0.5, scoop: 0.707, notch: 1, "superellipse(2)": 0.159, "superellipse(1)": 0.293,
    "superellipse(0)": 0.5, "superellipse(-1)": 0.707, "superellipse(-2)": 0.841, "superellipse(infinity)": 0, "superellipse(-infinity)": 1
};

export class CornerBox {
    static cornerOf(mode, block, inline) {
        const sides = [mode[block], mode[inline]];
        return (sides.includes("top") ? "top" : "bottom") + "-" + (sides.includes("left") ? "left" : "right");
    }

    static all(value) {
        return [value, value, value, value];
    }

    static some(corners, values, others) {
        return CORNER_NAMES.map((name) => (corners.includes(name) ? values[corners.indexOf(name)] : others));
    }

    render(runner, css, extra = "") {
        return runner.render({
            xml: "<r><a/></r>",
            css: "a { display: block; position: absolute; left: 50px; top: 50px; width: 300px; height: 200px; background: #ff0000; " + css + " } " + extra
        }).page();
    }

    depth(page, corner, rx, ry) {
        // §3.7: a superellipse of exponent 2^K crosses the corner diagonal at 1 - 2^(-1/2^K) of the radius, which
        // is what the table of depths holds; concave shapes mirror the convex ones.
        const [x, y, inwardX, inwardY] = CORNERS[corner];
        for (let step = 0; step <= 200; step++) {
            const t = (step + 0.5) / 200;
            if (page.colorAt(x + inwardX * t * rx, y + inwardY * t * ry).join() === "1,0,0") {
                return step / 200;
            }
        }
        return 1;
    }

    check(runner, css, shapes, radii, message, extra = "") {
        const page = this.render(runner, css, extra);
        CORNER_NAMES.forEach((corner, i) => {
            const [rx, ry] = Array.isArray(radii[i]) ? radii[i] : [radii[i], radii[i]];
            if (rx === 0) {
                assert.ok(page.colorAt(CORNERS[corner][0] + CORNERS[corner][2] * 0.6, CORNERS[corner][1] + CORNERS[corner][3] * 0.6).join() === "1,0,0",
                    message + " " + corner + " is square");
                return;
            }
            const expected = typeof shapes[i] === "number" ? shapes[i] : DEPTHS[shapes[i]];
            const found = this.depth(page, corner, rx, ry);
            assert.ok(Math.abs(found - expected) <= 0.04, message + " " + corner + " " + shapes[i] + ": depth " + expected + " expected, got " + found);
        });
    }

    points(page, points, message) {
        for (const [x, y, color] of points) {
            Expect.color(page.colorAt(50 + x, 50 + y), color, message + " at " + x + "," + y + " of the box");
        }
    }
}
