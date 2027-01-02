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

import { ColorProbe } from "../support/ColorProbe.mjs";
import { Expect } from "../support/Expect.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class HighRange {
    constructor() {
        this.probe = new ColorProbe();
    }

    painted(runner, value) {
        // The standard limit fixes the headroom at zero, which makes every HDR color have one result.
        return this.probe.painted(runner, "dynamic-range-limit: standard; background: #808000; background: " + value).rgb;
    }

    is(runner, value, expected, tolerance) {
        Expect.color(this.painted(runner, value), expected, value, tolerance);
    }

    same(runner, value, other) {
        this.is(runner, value, this.painted(runner, other));
    }
}

const suite = new SpecSuite("css-color-hdr-1");
const fixture = new HighRange();

suite.test("color", "the ictcp(), jzazbz() and jzczhz() colors of the examples (§6)", (runner) => {
    for (const [value, expected] of [["ictcp(53.97603% -0.2812479 -0.0494845)", "#00ff00"], ["ictcp(58.06889% 0 0)", "#ffffff"],
        ["ictcp(42.78803% -0.1157044 0.2787289)", "#ff0000"], ["jzazbz(0.22207 -0.00016 -0.00012)", "#ffffff"],
        ["jzazbz(0.17542 -0.1179 0.1092)", "#00ff00"]]) {
        fixture.is(runner, value, expected, 0.02);
    }
    fixture.same(runner, "jzczhz(0.15 0.05 90)", "jzazbz(0.15 0 0.05)");
    fixture.same(runner, "jzczhz(0.15 0.05 180deg)", "jzazbz(0.15 -0.05 0)");
});

suite.test("color", "the percentages and component keywords of the HDR notations (§6)", (runner) => {
    for (const [value, other] of [["ictcp(50% 20% -20%)", "ictcp(0.5 0.1 -0.1)"], ["jzazbz(15% 50% -50%)", "jzazbz(0.15 0.105 -0.105)"],
        ["jzczhz(15% 50% 90)", "jzczhz(0.15 0.13 90)"], ["ictcp(from ictcp(50% 100% 0) i calc(ct - 0.5) cp)", "ictcp(50% 0 0)"],
        ["jzazbz(from jzazbz(0.15 100% 0) j calc(a - 0.21) b)", "jzazbz(0.15 0 0)"],
        ["jzczhz(from jzczhz(0.15 100% 30) j calc(c - 0.26) h)", "jzazbz(0.15 0 0)"]]) {
        fixture.same(runner, value, other);
    }
});

suite.test("color", "the HDR color spaces of color() (§8)", (runner) => {
    fixture.is(runner, "color(rec2100-pq 0.58 0.58 0.58)", "#ffffff", 0.02);
    // The conversion of §8.1 gives 16.4 cd/m², which is 0.0808 of the reference white.
    fixture.is(runner, "color(rec2100-pq 0.34 0.34 0.34)", [0.31475, 0.31475, 0.31475]);
    fixture.is(runner, "color(rec2100-pq 1 1 1)", "#ffffff");
    fixture.is(runner, "color(rec2100-hlg 0.75 0.75 0.75)", "#ffffff", 0.02);
    fixture.is(runner, "color(rec2100-linear 1 1 1)", "#ffffff");
    fixture.is(runner, "color(rec2100-hlg 0.38 0.38 0.38)", [0.46632, 0.46632, 0.46632], 0.02);
    fixture.is(runner, "color(rec2100-linear 9.852 9.852 9.852)", "#ffffff");
    fixture.same(runner, "color(rec2100-linear 20% 10% 5%)", "color(rec2100-linear 0.2 0.1 0.05)");
    fixture.same(runner, "color(rec2100-linear 0.2 0.1 0.05)", "color(from color(rec2100-linear 0.2 0.1 0.05) xyz-d65 x y z)");
});

suite.test("color", "color-hdr() takes the color of the headroom in use (§5)", (runner) => {
    const low = "color(rec2100-linear 0.3 0.4 0.2)";
    const high = "color(rec2100-linear 1.8 2.0 1.5)";
    fixture.same(runner, "color-hdr(" + low + " 0, " + high + " 2)", low);
    fixture.same(runner, "color-hdr(" + high + " 2, " + low + " 0)", low);
    fixture.same(runner, "color-hdr(0.5 " + low + ", 4 " + high + ")", low);
    for (const value of ["color-hdr(red 0)", "color-hdr(red 1, blue 1)", "color-hdr(red -1, blue 2)", "color-hdr(red 0, blue 1, lime 2)"]) {
        fixture.is(runner, value, "#808000");
    }
});

suite.test("dynamic-range-limit", "takes a keyword or a mix of limits with percentages (§3)", (runner) => {
    const nested = "dynamic-range-limit-mix(no-limit 10%, dynamic-range-limit-mix(standard 25%, constrained 75%) 20%, "
        + "dynamic-range-limit-mix(constrained 10%, no-limit 30%) 20%)";
    const valid = ["standard", "no-limit", "constrained", "dynamic-range-limit-mix(standard 100%)",
        "dynamic-range-limit-mix(50% standard, constrained 50%)", nested];
    const invalid = ["high", "dynamic-range-limit-mix(standard)", "dynamic-range-limit-mix(standard 101%)",
        "dynamic-range-limit-mix(standard -1%)", "dynamic-range-limit-mix()", "standard no-limit"];
    for (const [values, expected] of [[valid, "#00ff00"], [invalid, "#ff0000"]]) {
        for (const value of values) {
            const page = runner.render({
                xml: "<r><a/></r>",
                css: "a { display: block; width: 100px; height: 40px; background: #ff0000 } "
                    + "@supports (dynamic-range-limit: " + value + ") { a { background: #00ff00 } }"
            }).page();
            Expect.color(page.colorAt(50, 20), expected, value);
        }
    }
});

suite.test("dynamic-range-limit", "does not change standard range colors", (runner) => {
    // Every color of the document is within the standard range, so no limit can alter it.
    for (const value of ["standard", "no-limit", "constrained", "dynamic-range-limit-mix(standard 50%, constrained 50%)", "high; dynamic-range-limit: wide"]) {
        const page = runner.render({
            xml: "<r><a/></r>", css: "a { display: block; width: 100px; height: 40px; background: #ff8000; dynamic-range-limit: " + value + " }"
        }).page();
        Expect.color(page.colorAt(50, 20), "#ff8000", value);
    }
});
