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

import { Expect } from "../support/Expect.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class Adjustments {
    check(runner, declaration, message) {
        // Print forces no colors and the document asks for no economy, so the stylesheet's colors must be painted.
        const page = runner.render({
            xml: "<r><a>x</a></r>", css: "a { display: block; width: 100px; height: 40px; color: #0000ff; background: #ff0000; " + declaration + " }"
        }).page();
        Expect.box(page.box("#ff0000"), { width: 100, height: 40 }, message + " background");
        Expect.color(page.find("x").glyphs[0].color.rgb, "#0000ff", message + " text");
    }

    grammar(runner, property, valid, invalid) {
        for (const [values, expected] of [[valid, "#00ff00"], [invalid, "#ff0000"]]) {
            for (const value of values) {
                const page = runner.render({
                    xml: "<r><a/></r>",
                    css: "a { display: block; width: 100px; height: 40px; background: #ff0000 } "
                        + "@supports (" + property + ": " + value + ") { a { background: #00ff00 } }"
                }).page();
                Expect.color(page.colorAt(50, 20), expected, property + ": " + value);
            }
        }
    }
}

const suite = new SpecSuite("css-color-adjust-1");
const fixture = new Adjustments();

suite.test("print-color-adjust", "exact keeps every color (§4.1)", (runner) => {
    // economy lets the user agent change any color, so only exact has a required result.
    fixture.check(runner, "print-color-adjust: exact", "exact");
    fixture.check(runner, "print-color-adjust: exact; print-color-adjust: none", "invalid value dropped");
});

suite.test("print-color-adjust", "takes economy or exact (§4.1)", (runner) => {
    fixture.grammar(runner, "print-color-adjust", ["economy", "exact", "inherit"], ["auto", "none", "exact economy"]);
});

suite.test("color-adjust", "is the shorthand of print-color-adjust (§4.2)", (runner) => {
    fixture.check(runner, "color-adjust: exact", "exact");
    fixture.check(runner, "color-adjust: exact; color-adjust: auto", "invalid value dropped");
    fixture.grammar(runner, "color-adjust", ["economy", "exact", "initial"], ["auto", "exact exact"]);
});

suite.test("forced-color-adjust", "takes auto, none or preserve-parent-color (§3.2)", (runner) => {
    fixture.grammar(runner, "forced-color-adjust", ["auto", "none", "preserve-parent-color", "unset"], ["never", "auto none"]);
});

suite.test("color-scheme", "takes normal, or schemes with an optional only (§2.1)", (runner) => {
    fixture.grammar(runner, "color-scheme",
        ["normal", "light", "dark", "light dark", "light light", "only light", "light only", "dark light only", "custom-name"],
        ["only", "normal light", "only light only", "light only dark", "light, dark", "12"]);
});

suite.test("forced-color-adjust", "has no effect where no colors are forced", (runner) => {
    for (const value of ["auto", "none", "preserve-parent-color", "auto; forced-color-adjust: never"]) {
        fixture.check(runner, "forced-color-adjust: " + value, value);
    }
});

suite.test("color-scheme", "does not change the author's colors", (runner) => {
    for (const value of ["normal", "light", "dark", "light dark", "only light", "dark only", "custom-name"]) {
        fixture.check(runner, "color-scheme: " + value, value);
    }
});

suite.test("color-scheme", "light and only light give light system colors", (runner) => {
    for (const value of ["light", "only light", "normal", "light dark", "dark light", "light light"]) {
        const page = runner.render({
            xml: "<r><a/></r>", css: "a { display: block; width: 100px; height: 40px; color-scheme: " + value + "; background: Canvas; border: 4px solid CanvasText }"
        }).page();
        Expect.color(page.colorAt(50, 20), "#ffffff", value + " Canvas");
        Expect.color(page.colorAt(2, 2), "#000000", value + " CanvasText");
    }
});
