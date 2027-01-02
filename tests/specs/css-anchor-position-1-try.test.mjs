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

class Fallback {
    box(runner, rules, fallbacks) {
        // The box overflows its containing block of 400px, which is what makes an option apply.
        const page = runner.render({
            xml: "<r><a/></r>",
            css: "r { position: relative; width: 400px; height: 200px } a { display: block; position: absolute; left: 380px; top: 0;"
                + " width: 40px; height: 40px; background: red; position-try-fallbacks: " + fallbacks + " } " + rules
        }).page();
        return page.box("#ff0000");
    }
}

const suite = new SpecSuite("css-anchor-position-1-try");
const fallback = new Fallback();

suite.test("@position-try", "gives the styles of a position option", (runner) => {
    Expect.near(fallback.box(runner, "", "none").x, 380, "no option");
    Expect.near(fallback.box(runner, "@position-try --in { left: 100px }", "--in").x, 100, "inset");
    Expect.near(fallback.box(runner, "", "--unknown").x, 380, "unknown name");
    Expect.near(fallback.box(runner, "@position-try --wide { left: 401px } @position-try --in { left: 20px }", "--wide, --in").x, 20,
        "the first that fits");
    Expect.near(fallback.box(runner, "@position-try --in { left: 100px } @position-try --in { left: 50px }", "--in").x, 50, "the last rule wins");
    const small = fallback.box(runner, "@position-try --in { width: 20px; margin-left: 0 }", "--in");
    Expect.near(small.width, 20, "size");
    Expect.near(small.x, 380, "position kept");
    // fallback.box() finds the red background, so it fails if the option could change it.
    Expect.near(fallback.box(runner, "@position-try --in { left: 100px; background: blue }", "--in").x, 100, "other properties are ignored");
    Expect.near(fallback.box(runner, "@position-try --in { left: 100px !important }", "--in").x, 380, "!important is invalid");
});

suite.test("@position-try", "accepts margins, limits, alignment and anchor properties", (runner) => {
    const at = (body) => fallback.box(runner, "r { anchor-name: --none } @position-try --in { " + body + " }", "--in");
    Expect.near(at("left: 0; margin-left: 30px").x, 30, "margin");
    Expect.near(at("left: 0; right: 0; justify-self: center").x, 180, "self-alignment");
    Expect.near(at("left: 0; max-width: 25px").width, 25, "max-width");
    const anchored = fallback.box(runner, "r::before { content: \"\"; position: absolute; left: 100px; top: 50px; width: 50px; height: 50px;"
        + " anchor-name: --b } @position-try --in { position-anchor: --b; left: anchor(right); top: anchor(bottom) }", "--in");
    Expect.box(anchored, { x: 150, y: 100 }, "position-anchor");
    Expect.near(fallback.box(runner, "@position-try in { left: 100px }", "in").x, 380, "the name is a dashed identifier");
    Expect.near(at("inset: 0 auto auto 20px").x, 20, "inset shorthand");
    Expect.near(at("inset-inline-start: 25px").x, 25, "logical inset");
    Expect.near(at("left: 0; margin: 0 0 0 15px").x, 15, "margin shorthand");
    Expect.near(at("left: 0; inline-size: 25px").width, 25, "logical size");
    Expect.near(at("left: 0; right: 0; place-self: start center").x, 180, "place-self");
    Expect.near(at("left: 0; padding-left: 10px").width, 40, "padding is not accepted");
});
