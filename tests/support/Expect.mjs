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
import { Color } from "./Rendered.mjs";

export class Expect {
    static near(actual, expected, message = "value", tolerance = 0.2) {
        assert.ok(Math.abs(actual - expected) <= tolerance, message + ": expected " + expected + ", got " + actual);
    }

    static box(actual, expected, message = "box", tolerance = 0.2) {
        const found = "x " + actual.x + ", y " + actual.y + ", width " + actual.width + ", height " + actual.height;
        // Every key given is checked, so that a misspelt or unexpected one cannot pass unnoticed.
        for (const key of Object.keys(expected)) {
            if (expected[key] !== undefined) {
                assert.ok(Math.abs(actual[key] - expected[key]) <= tolerance,
                    message + " " + key + ": expected " + expected[key] + ", got " + actual[key] + " (" + found + ")");
            }
        }
    }

    static color(actual, expected, message = "color", tolerance = 0.012) {
        assert.ok(Color.same(actual, expected, tolerance), message + ": expected " + expected + ", got " + Color.hex(actual));
    }
}
