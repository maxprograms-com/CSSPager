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
import { Color } from "./Rendered.mjs";

export const SIDES = ["top", "right", "bottom", "left"];

export const FLOWS = [
    { name: "horizontal-tb ltr", css: "writing-mode: horizontal-tb; direction: ltr", "block-start": "top", "block-end": "bottom", "inline-start": "left", "inline-end": "right" },
    { name: "horizontal-tb rtl", css: "writing-mode: horizontal-tb; direction: rtl", "block-start": "top", "block-end": "bottom", "inline-start": "right", "inline-end": "left" },
    { name: "vertical-rl ltr", css: "writing-mode: vertical-rl; direction: ltr", "block-start": "right", "block-end": "left", "inline-start": "top", "inline-end": "bottom" },
    { name: "vertical-lr rtl", css: "writing-mode: vertical-lr; direction: rtl", "block-start": "left", "block-end": "right", "inline-start": "bottom", "inline-end": "top" }
];

export const LOGICAL_SIDES = ["block-start", "block-end", "inline-start", "inline-end"];

export class BorderBox {
    render(runner, css, extra = "") {
        return runner.render({
            xml: "<r><a/></r>",
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 60px; " + css + " } " + extra
        }).page();
    }

    measure(page, outer) {
        // Each border is read along the middle of its side, from the outer edge inwards.
        const result = {};
        for (const side of SIDES) {
            const horizontal = side === "top" || side === "bottom";
            const middle = horizontal ? outer.x + outer.width / 2 : outer.y + outer.height / 2;
            const edge = side === "top" ? outer.y : side === "bottom" ? outer.y + outer.height : side === "left" ? outer.x : outer.x + outer.width;
            const inward = side === "top" || side === "left" ? 1 : -1;
            const at = (depth) => {
                const across = edge + inward * depth;
                return Color.hex(page.colorAt(horizontal ? middle : across, horizontal ? across : middle));
            };
            const color = at(0.25);
            let width = 0;
            if (color !== "#ffffff") {
                while (width < 40 && at(width + 0.25) === color) {
                    width += 0.5;
                }
            }
            result[side] = { width, color };
        }
        return result;
    }

    check(runner, css, expected, message, extra = "") {
        // Sides that the expectation does not name must have no border.
        const widths = Object.fromEntries(SIDES.map((side) => [side, expected[side]?.[0] ?? 0]));
        const page = this.render(runner, css, extra);
        const found = this.measure(page, this.outer(widths));
        for (const side of SIDES) {
            Expect.near(found[side].width, widths[side], message + " " + side + " width", 0.6);
            if (expected[side] !== undefined && widths[side] > 0) {
                assert.equal(found[side].color, expected[side][1], message + " " + side + " color");
            }
        }
    }

    outer(widths) {
        return { x: 100, y: 100, width: 100 + (widths.left ?? 0) + (widths.right ?? 0), height: 60 + (widths.top ?? 0) + (widths.bottom ?? 0) };
    }
}
