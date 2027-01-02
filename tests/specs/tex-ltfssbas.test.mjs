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
import { Expect } from "../support/Expect.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { TexRender } from "../support/TexRender.mjs";

const PT = 96 / 72.27;

class MathSizes {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "") {
        return this.tex.formula(runner, body, [], preamble);
    }

    sizes(result, points, message) {
        assert.equal(result.glyphs.length, points.length, message + ": " + result.text);
        for (let i = 0; i < points.length; i++) {
            Expect.near(result.glyphs[i].size, points[i] * PT, message + " glyph " + i, 0.1);
        }
    }

    fails(runner, message, body, preamble = "") {
        const result = this.render(runner, body, preamble);
        assert.ok(result.warnings.some((warning) => warning.includes(message)),
            preamble + body + ": " + JSON.stringify(result.warnings));
    }
}

const suite = new SpecSuite("tex-ltfssbas");
const math = new MathSizes();

suite.test("DeclareMathSizes", "gives the text, script and scriptscript sizes of a text size", (runner) => {
    const preamble = "\\DeclareMathSizes{10}{12}{8}{6}\n";
    const result = math.render(runner, "$x^{y^{z}}$", preamble);
    math.tex.clean(result, preamble);
    math.sizes(result, [12, 8, 6], preamble);
});

suite.test("DeclareMathSizes", "takes sizes with units", (runner) => {
    const preamble = "\\DeclareMathSizes{10pt}{10pt}{7.5pt}{5.5pt}\n";
    math.sizes(math.render(runner, "$x^{y^{z}}$", preamble), [10, 7.5, 5.5], preamble);
});

suite.test("DeclareMathSizes", "works in the preamble only", (runner) => {
    math.fails(runner, "preamble", "\\DeclareMathSizes{10}{10}{8}{6}");
});

suite.test(["defaultscriptratio", "defaultscriptscriptratio", "fontsize"],
    "give the script sizes of an undeclared size", (runner) => {
        const body = "\\fontsize{18}{22}\\selectfont $x^{y^{z}}$";
        math.sizes(math.render(runner, body), [18, 12.6, 9], "default ratios");
        const preamble = "\\renewcommand\\defaultscriptratio{.8}\n\\renewcommand\\defaultscriptscriptratio{.6}\n";
        math.sizes(math.render(runner, body, preamble), [18, 14.4, 10.8], preamble);
    });

suite.test("mathversion", "reports a version that is not defined", (runner) => {
    math.fails(runner, "is not defined", "\\mathversion{heavy}$x$");
});

suite.test(["mathversion", "large", "small", "fontsize", "em", "strongem"], "are invalid in math mode",
    (runner) => {
        for (const command of ["\\mathversion{bold}", "\\large", "\\small", "\\em", "\\strongem"]) {
            math.fails(runner, "invalid in math mode", "$" + command + " x$");
        }
    });
