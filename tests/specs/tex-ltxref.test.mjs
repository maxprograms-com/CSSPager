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

class CrossReferences {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "") {
        return this.tex.formula(runner, body, [], preamble);
    }

    prints(runner, body, expected, preamble = "") {
        const result = this.render(runner, body, preamble);
        this.tex.clean(result, preamble + body);
        assert.equal(result.text, expected, preamble + body);
        return result;
    }

    warns(runner, message, body) {
        const result = this.render(runner, body);
        assert.ok(result.warnings.some((warning) => warning.includes(message)),
            body + ": " + JSON.stringify(result.warnings));
        return result;
    }
}

const suite = new SpecSuite("tex-ltxref");
const references = new CrossReferences();
const EQUATION = "\\begin{equation}a\\label{e}\\end{equation}";

suite.test(["label", "ref"], "give the number of a formula, also in another formula", (runner) => {
    references.prints(runner, EQUATION + "\\ref{e},$\\ref{e}$,$x^{\\ref{e}}$", "a(1)1,1,x1");
});

suite.test(["ref", "label"], "refer forward to a label", (runner) => {
    const result = references.render(runner, "\\ref{e} " + EQUATION);
    assert.equal(result.text, "1a(1)");
});

suite.test("ref", "has a starred form", (runner) => {
    references.prints(runner, EQUATION + "\\ref*{e}\\pageref*{e}", "a(1)11");
});

suite.test("pageref", "gives the page of the label", (runner) => {
    references.prints(runner, EQUATION + "$\\pageref{e}$", "a(1)1");
});

suite.test(["ref", "pageref"], "set bold question marks for an unknown label and warn", (runner) => {
    for (const body of ["\\ref{nowhere}", "\\pageref{nowhere}", "$\\ref{nowhere}$"]) {
        const result = references.warns(runner, "undefined", body + " ?");
        assert.ok(result.warnings.some((warning) => warning.includes("nowhere")), JSON.stringify(result.warnings));
        assert.equal(result.text, "???", body);
        assert.notEqual(result.glyphs[0].font, result.glyphs[2].font, body + " is bold");
    }
});

suite.test("label", "warns for a label defined twice", (runner) => {
    references.warns(runner, "multiply defined", "a\\label{x} b\\label{x}");
});

suite.test("label", "takes no extra space", (runner) => {
    const labelled = references.render(runner, "a \\label{x} b");
    const plain = references.render(runner, "a b");
    Expect.near(labelled.glyphs[1].x, plain.glyphs[1].x, "space", 0.05);
});

suite.test("refstepcounter", "steps a counter and gives labels its value", (runner) => {
    const preamble = "\\newcounter{n}\n";
    references.prints(runner, "\\refstepcounter{n}\\refstepcounter{n}\\label{x}\\ref{x}", "2", preamble);
    references.prints(runner, "\\refstepcounter{n}{\\refstepcounter{n}\\label{in}}\\label{out}\\ref{in},\\ref{out}",
        "2,1", preamble);
    references.prints(runner, "\\refstepcounter{n}\\stepcounter{n}\\label{x}\\ref{x},\\then", "1,2", preamble);
});

suite.test("refstepcounter", "gives the printed form of the counter", (runner) => {
    const preamble = "\\newcounter{n}\n\\renewcommand\\then{\\Roman{n}}\n";
    references.prints(runner, "\\refstepcounter{n}\\label{x}$\\ref{x}$", "I", preamble);
});

suite.test("labelformat", "sets the form of the references to a counter", (runner) => {
    const preamble = "\\labelformat{equation}{eq.~(#1)}\n";
    references.prints(runner, EQUATION + "\\ref{e}", "a(1)eq.(1)", preamble);
    references.prints(runner, EQUATION + "$\\ref{e}$", "a(1)eq.(1)", preamble);
});

suite.test("Ref", "starts the reference with a capital", (runner) => {
    const preamble = "\\labelformat{equation}{eq.~(#1)}\n";
    references.prints(runner, EQUATION + "\\Ref{e},\\Ref*{e}", "a(1)Eq.(1),Eq.(1)", preamble);
});
