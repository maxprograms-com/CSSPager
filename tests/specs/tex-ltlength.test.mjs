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

class Lengths {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body) {
        return this.tex.formula(runner, body, [], "\\newlength{\\len}\n");
    }

    prints(runner, body, expected) {
        const result = this.render(runner, body);
        this.tex.clean(result, body);
        assert.equal(result.text, expected, body);
    }

    gap(runner, body) {
        const result = this.render(runner, body);
        this.tex.clean(result, body);
        const [left, right] = result.glyphs;
        return right.x - left.x - left.width;
    }
}

const suite = new SpecSuite("tex-ltlength");
const lengths = new Lengths();

suite.test("newlength", "declares a length that starts at zero", (runner) => {
    lengths.prints(runner, "\\the\\len", "0.0pt");
});

suite.test("newlength", "reports a command that exists", (runner) => {
    const result = lengths.render(runner, "\\newlength{\\len}x");
    assert.ok(result.warnings.some((warning) => warning.includes("already defined")),
        JSON.stringify(result.warnings));
});

suite.test(["setlength", "addtolength"], "set and increase a length with its stretch and shrink", (runner) => {
    lengths.prints(runner, "\\setlength{\\len}{12pt}\\the\\len", "12.0pt");
    lengths.prints(runner, "\\setlength{\\len}{12pt}\\addtolength{\\len}{-15pt}$\\the\\len$", "\u22123.0pt");
    lengths.prints(runner, "\\setlength{\\len}{3pt plus 1pt minus 2pt}\\the\\len", "3.0ptplus1.0ptminus2.0pt");
});

suite.test(["setlength", "addtolength"], "give the space of a length in a formula", (runner) => {
    const plain = lengths.gap(runner, "$ab$");
    Expect.near(lengths.gap(runner, "\\setlength{\\len}{20pt}$a\\hspace{\\len}b$") - plain, 20 * PT, "set", 0.1);
    Expect.near(lengths.gap(runner, "\\setlength{\\len}{20pt}\\addtolength{\\len}{5pt}$a\\kern\\len b$") - plain,
        25 * PT, "added", 0.1);
});

suite.test(["settowidth", "settoheight", "settodepth"], "measure the box of their argument", (runner) => {
    const rule = "{\\rule[-2pt]{7pt}{3pt}}\\the\\len";
    lengths.prints(runner, "\\settowidth{\\len}" + rule, "7.0pt");
    lengths.prints(runner, "\\settoheight{\\len}" + rule, "1.0pt");
    lengths.prints(runner, "\\settodepth{\\len}" + rule, "2.0pt");
});

suite.test("settowidth", "measures a formula", (runner) => {
    const measured = lengths.gap(runner, "\\settowidth{\\len}{$x^2$}$a\\hspace{\\len}b$") - lengths.gap(runner, "$ab$");
    const formula = lengths.render(runner, "$x^2$b").glyphs;
    Expect.near(measured, formula.at(-1).x - formula[0].x, "width", 0.2);
});
