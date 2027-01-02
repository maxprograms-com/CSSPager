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

class AmsXtra {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "") {
        return this.tex.formula(runner, body, ["{amsxtra}"], preamble);
    }

    clean(runner, body, preamble = "") {
        const result = this.render(runner, body, preamble);
        this.tex.clean(result, body);
        return result;
    }

    // A superscript accent follows its base and stands above the baseline.
    accent(runner, command) {
        const result = this.clean(runner, "$A" + command + "$");
        const [base, ...marks] = result.glyphs;
        assert.ok(marks.length > 0, command + " paints a mark");
        for (const mark of marks) {
            assert.ok(mark.x >= base.x + base.width / 2, command + " mark is after the base");
            assert.ok(mark.y < base.y, command + " mark is raised");
        }
        return marks;
    }
}

const suite = new SpecSuite("tex-amsxtra");
const xtra = new AmsXtra();

suite.test("amsxtra", "loads amsmath", (runner) => {
    xtra.clean(runner, "$\\dfrac12 \\text{a}$");
});

suite.test(["spcheck", "sptilde"], "are superscript vee and tilde operators", (runner) => {
    for (const [command, accepted] of [["\\spcheck", "\u2228"], ["\\sptilde", "\u223c~"]]) {
        const marks = xtra.accent(runner, command);
        assert.equal(marks.length, 1, command);
        assert.ok(accepted.includes(marks[0].text), command + " gives " + JSON.stringify(marks[0].text));
        Expect.near(marks[0].size, 7 * PT, command, 0.1);
    }
});

suite.test(["spdot", "spddot", "spdddot"], "raise full size dots of the normal font", (runner) => {
    for (const [command, dots] of [["\\spdot", "."], ["\\spddot", ".."], ["\\spdddot", "..."]]) {
        const marks = xtra.accent(runner, command);
        assert.equal(marks.map((mark) => mark.text).join("").normalize("NFKC"), dots, command);
        Expect.near(marks[0].size, 10 * PT, command, 0.1);
    }
});

suite.test("sphat", "is a hat in superscript position", (runner) => {
    const result = xtra.clean(runner, "$A\\sphat$");
    const [base] = result.glyphs;
    assert.ok(result.glyphs.length + result.page.fills().length > 1, "a hat is painted");
    for (const mark of result.glyphs.slice(1)) {
        assert.ok(mark.x >= base.x + base.width / 2 && mark.y < base.y, "hat is after and above");
    }
});

suite.test("spbreve", "is a breve in superscript position", (runner) => {
    const marks = xtra.accent(runner, "\\spbreve");
    assert.ok("\u02d8\u0306".includes(marks[0].text), JSON.stringify(marks[0].text));
});

suite.test("accentedsymbol", "saves an accented symbol under a command", (runner) => {
    const preamble = "\\accentedsymbol{\\Ahat}{\\hat{A}}\n";
    const saved = xtra.clean(runner, "$\\Ahat+\\Ahat$", preamble).glyphs;
    const direct = xtra.clean(runner, "$\\hat{A}+\\hat{A}$").glyphs;
    assert.equal(saved.map((glyph) => glyph.text).join(""), direct.map((glyph) => glyph.text).join(""));
    for (let i = 0; i < saved.length; i++) {
        Expect.near(saved[i].x, direct[i].x, "x " + i, 0.2);
        Expect.near(saved[i].y, direct[i].y, "y " + i, 0.2);
    }
});

suite.test("accentedsymbol", "keeps the size it was saved in", (runner) => {
    const result = xtra.clean(runner, "$w_{\\Ahat}$", "\\accentedsymbol{\\Ahat}{\\hat{A}}\n");
    const letter = result.glyphs.find((glyph) => glyph.text.normalize("NFKC") === "A");
    Expect.near(letter.size, 10 * PT, "size", 0.1);
});

suite.test(["~", "nobreakspace"], "remove the spaces around them", (runner) => {
    const reference = xtra.clean(runner, "a b").glyphs;
    for (const body of ["a~b", "a ~b", "a~ b", "a ~ b", "a \\nobreakspace b"]) {
        const glyphs = xtra.clean(runner, body).glyphs;
        Expect.near(glyphs[1].x - glyphs[0].x, reference[1].x - reference[0].x, body, 0.1);
    }
});

suite.test("fracwithdelims", "is left out when amsmath is the base package", (runner) => {
    const result = xtra.render(runner, "$\\fracwithdelims(){1}{2}$");
    xtra.tex.undefinedCommand(result, "\\fracwithdelims");
});
