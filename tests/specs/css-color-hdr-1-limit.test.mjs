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
import { ColorProbe } from "../support/ColorProbe.mjs";
import { Expect } from "../support/Expect.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const PROPERTY = "dynamic-range-limit: ";
const MIX = "dynamic-range-limit-mix";

class Limit {
    computed(runner, cases) {
        for (const [css, query, expected] of cases) {
            const page = runner.render({
                xml: "<r><p><a/></p></r>",
                css: "p, a { display: block } a { height: 40px; background: #ff0000 } " + css
                    + " @container style(" + PROPERTY + query + ") { a { background: #00ff00 } }"
            }).page();
            assert.equal(page.has("#00ff00"), expected, "style(" + query + ") with " + css);
        }
    }

    mixed(runner, cases) {
        this.computed(runner, cases.map(([value, query, expected]) => ["p { " + PROPERTY + value + " }", query, expected]));
    }

    supported(runner, values, expected) {
        for (const value of values) {
            const page = runner.render({
                xml: "<r><a/></r>",
                css: "a { display: block; height: 40px; background: #ff0000 } @supports (" + PROPERTY + value + ") { a { background: #00ff00 } }"
            }).page();
            Expect.color(page.colorAt(50, 20), expected ? "#00ff00" : "#ff0000", value);
        }
    }
}

const suite = new SpecSuite("css-color-hdr-1-limit");
const limit = new Limit();

suite.test("dynamic-range-limit", "is no-limit initially (§3.1)", (runner) => {
    limit.computed(runner, [["", "no-limit", true], ["", "standard", false], ["", "constrained", false]]);
});

suite.test("dynamic-range-limit", "keywords compute to themselves (§3.3)", (runner) => {
    limit.mixed(runner, [["standard", "standard", true], ["constrained", "constrained", true], ["no-limit", "no-limit", true],
        ["constrained", "standard", false], ["constrained", "no-limit", false]]);
});

suite.test("dynamic-range-limit", "is inherited (§3.1)", (runner) => {
    limit.computed(runner, [["r { " + PROPERTY + "standard }", "standard", true],
        ["r { " + PROPERTY + "standard } p { " + PROPERTY + "constrained }", "constrained", true],
        ["r { " + PROPERTY + MIX + "(standard 50%, no-limit 50%) }", MIX + "(standard 50%, no-limit 50%)", true]]);
});

suite.test("dynamic-range-limit", "takes the CSS-wide keywords (§1.1)", (runner) => {
    const root = "r { " + PROPERTY + "standard } p { " + PROPERTY;
    limit.computed(runner, [[root + "initial }", "no-limit", true], [root + "inherit }", "standard", true], [root + "unset }", "standard", true],
        [root + "revert }", "standard", true], [root + "revert-layer }", "standard", true]]);
});

suite.test("dynamic-range-limit", "keywords and function names are case-insensitive (§3.1)", (runner) => {
    limit.mixed(runner, [["STANDARD", "standard", true], ["No-Limit", "no-limit", true],
        ["Dynamic-Range-Limit-MIX(Standard 50%, CONSTRAINED 50%)", MIX + "(standard 50%, constrained 50%)", true]]);
});

suite.test("dynamic-range-limit", "an invalid declaration leaves the previous one (§3.1)", (runner) => {
    limit.mixed(runner, [["standard; " + PROPERTY + "high", "standard", true], ["constrained; " + PROPERTY + "constrained-high", "constrained", true],
        ["standard; " + PROPERTY + MIX + "(constrained 101%)", "standard", true]]);
});

suite.test("dynamic-range-limit-mix()", "computes the nested mix of the example (§3.3)", (runner) => {
    const nested = MIX + "(no-limit 10%, " + MIX + "(standard 25%, constrained 75%) 20%, " + MIX + "(constrained 10%, no-limit 30%) 20%)";
    limit.mixed(runner, [[nested, MIX + "(standard 10%, constrained 40%, no-limit 50%)", true],
        [nested, MIX + "(standard 20%, constrained 40%, no-limit 40%)", false], [nested, "no-limit", false]]);
});

suite.test("dynamic-range-limit-mix()", "normalizes the percentages to a sum of 100% (§3.3)", (runner) => {
    limit.mixed(runner, [[MIX + "(standard 10%, constrained 30%)", MIX + "(standard 25%, constrained 75%)", true],
        [MIX + "(standard 100%, no-limit 100%)", MIX + "(standard 50%, no-limit 50%)", true],
        [MIX + "(standard 10%, constrained 30%)", MIX + "(standard 50%, constrained 50%)", false]]);
});

suite.test("dynamic-range-limit-mix()", "computes to a keyword that gets 100% (§3.3)", (runner) => {
    limit.mixed(runner, [[MIX + "(standard 100%)", "standard", true], [MIX + "(constrained 40%)", "constrained", true],
        [MIX + "(no-limit 10%, no-limit 20%)", "no-limit", true], [MIX + "(standard 0%, constrained 5%)", "constrained", true],
        [MIX + "(" + MIX + "(standard 20%) 30%, standard 10%)", "standard", true]]);
});

suite.test("dynamic-range-limit-mix()", "adds the parts of a repeated value and puts the values in order (§3.3)", (runner) => {
    limit.mixed(runner, [[MIX + "(no-limit 50%, standard 50%)", MIX + "(standard 50%, no-limit 50%)", true],
        [MIX + "(standard 20%, no-limit 50%, standard 30%)", MIX + "(standard 50%, no-limit 50%)", true],
        [MIX + "(no-limit 25%, constrained 25%, standard 50%)", MIX + "(standard 50%, constrained 25%, no-limit 25%)", true]]);
});

suite.test("dynamic-range-limit-mix()", "omits the values that get 0% (§3.3)", (runner) => {
    limit.mixed(runner, [[MIX + "(standard 0%, constrained 50%, no-limit 50%)", MIX + "(constrained 50%, no-limit 50%)", true]]);
});

suite.test("dynamic-range-limit-mix()", "is the initial value when every value gets 0% (§3.3)", (runner) => {
    const root = "r { " + PROPERTY + "standard } p { " + PROPERTY;
    limit.computed(runner, [[root + MIX + "(standard 0%) }", "no-limit", true], [root + MIX + "(standard 0%, constrained 0%) }", "no-limit", true],
        [root + MIX + "(standard 0%, constrained 0%) }", "standard", false]]);
});

suite.test("dynamic-range-limit-mix()", "takes one or more values, each with its percentage on either side (§3.2)", (runner) => {
    limit.supported(runner, [MIX + "(0% standard)", MIX + "(100% no-limit)", MIX + "(standard 10%, 20% constrained, no-limit 30%, 40% standard)",
        MIX + "(50% " + MIX + "(20% standard, no-limit 80%), constrained 50%)"], true);
    limit.mixed(runner, [[MIX + "(50% standard, 50% constrained)", MIX + "(standard 50%, constrained 50%)", true]]);
});

suite.test("dynamic-range-limit-mix()", "invalid mixes and values are dropped (§3.1, §3.2)", (runner) => {
    limit.supported(runner, ["none", "auto", "50%", "constrained-high", MIX + "(50%)", MIX + "(standard 50)", MIX + "(standard 50% constrained 50%)",
        MIX + "(standard 50%, constrained)", MIX + "(standard 50%,)", MIX + "(standard 50% 50%)", MIX + "(inherit 50%, standard 50%)",
        MIX + "(high 50%, standard 50%)", MIX + "(in srgb, standard 50%, constrained 50%)", MIX + "(standard 50%) standard"], false);
});

suite.test("dynamic-range-limit", "does not change HDR notations within the standard range (§3.1)", (runner) => {
    const values = [["color(rec2100-linear 0.4 0.3 0.2)", [0.71751, 0.5734, 0.46883]], ["ictcp(50% 0 0)", [0.70449, 0.70449, 0.70449]],
        ["color(rec2100-hlg 0.5 0.5 0.5)", [0.59654, 0.59654, 0.59654]], ["color(rec2100-pq 0.4 0.4 0.4)", [0.43642, 0.43642, 0.43642]]];
    const limits = ["standard", "constrained", "no-limit", MIX + "(standard 50%, no-limit 50%)"];
    new ColorProbe().check(runner, values.flatMap(([value, color]) => limits.map((name) => [value + "; " + PROPERTY + name, color])));
});

suite.test("dynamic-range-limit", "does not change the images of the photo grid example within the standard range (§3.1)", (runner) => {
    const page = runner.render({
        xml: "<r><a/><b/></r>",
        css: "r { " + PROPERTY + "standard } a, b { display: block; width: 40px; height: 40px; background: url(photo.png) } b { " + PROPERTY + "constrained }",
        files: { "photo.png": new PngWriter().solid(40, 40, [51, 102, 153]) }
    }).page();
    Expect.color(page.colorAt(20, 20), "#336699", "standard");
    Expect.color(page.colorAt(20, 60), "#336699", "constrained");
});
