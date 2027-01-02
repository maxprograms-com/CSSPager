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
import { SpecSuite } from "../support/SpecSuite.mjs";
import { TexRender } from "../support/TexRender.mjs";

class FontSelection {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "") {
        return this.tex.formula(runner, body, [], preamble);
    }

    clean(runner, body, preamble = "") {
        const result = this.render(runner, body, preamble);
        this.tex.clean(result, preamble + body);
        return result;
    }

    raw(result) {
        return result.glyphs.map((glyph) => glyph.text).join("").replace(/\s/g, "");
    }

    fails(runner, message, body) {
        const result = this.render(runner, body);
        assert.ok(result.warnings.some((warning) => warning.includes(message)),
            body + ": " + JSON.stringify(result.warnings));
        return result;
    }
}

const suite = new SpecSuite("tex-ltfssini");
const fonts = new FontSelection();

for (const name of ["rmfamily", "sffamily", "ttfamily", "bfseries", "mdseries", "upshape", "slshape", "scshape",
    "itshape"]) {
    suite.test(name, "is invalid in math mode and leaves the math letters alone", (runner) => {
        const result = fonts.fails(runner, "invalid in math mode", "$\\" + name + " x$");
        assert.ok(result.warnings.some((warning) => warning.includes(name)), JSON.stringify(result.warnings));
        assert.equal(fonts.raw(result), "\ud835\udc65", name);
        fonts.fails(runner, "invalid in math mode", "\\[\\" + name + " x\\]");
    });

    suite.test(name, "is allowed in text, also in a box inside a formula", (runner) => {
        fonts.clean(runner, "{\\" + name + " x}");
        fonts.clean(runner, "$\\mbox{\\" + name + " x}$");
    });
}

suite.test("normalfont", "gives no error in math mode and leaves the math letters alone", (runner) => {
    assert.equal(fonts.raw(fonts.clean(runner, "$\\normalfont x$")), "\ud835\udc65");
});

suite.test(["boldmath", "unboldmath"], "switch between the bold and the normal math version", (runner) => {
    const result = fonts.clean(runner, "$x$ \\boldmath$x$ \\unboldmath$x$");
    assert.equal(fonts.raw(result), "\ud835\udc65\ud835\udc99\ud835\udc65");
    assert.equal(fonts.raw(fonts.clean(runner, "\\boldmath\\[x\\]")), "\ud835\udc99");
});

suite.test("boldmath", "ends with its group", (runner) => {
    assert.equal(fonts.raw(fonts.clean(runner, "{\\boldmath $x$} $x$")), "\ud835\udc99\ud835\udc65");
});

suite.test("boldmath", "applies to a formula in a box inside a formula", (runner) => {
    const result = fonts.clean(runner, "$x \\mbox{\\boldmath$x$} x$");
    assert.equal(fonts.raw(result), "\ud835\udc65\ud835\udc99\ud835\udc65");
});

suite.test(["boldmath", "unboldmath"], "are invalid in math mode", (runner) => {
    for (const name of ["boldmath", "unboldmath"]) {
        const result = fonts.fails(runner, "invalid in math mode", "$\\" + name + " x$");
        assert.ok(result.warnings.some((warning) => warning.includes(name)), JSON.stringify(result.warnings));
    }
});

suite.test("symbol", "sets the character of a code, with its math meaning in a formula", (runner) => {
    assert.equal(fonts.raw(fonts.clean(runner, "\\symbol{65}")), "A");
    assert.equal(fonts.raw(fonts.clean(runner, "$\\symbol{65}$")), "\ud835\udc34");
    assert.equal(fonts.raw(fonts.clean(runner, "$\\symbol{\"41}$")), "\ud835\udc34");
});

for (const name of ["mho", "Join", "Box", "Diamond", "leadsto", "sqsubset", "sqsupset", "lhd", "unlhd", "rhd",
    "unrhd"]) {
    suite.test(name, "is not provided without a symbol package", (runner) => {
        const result = fonts.fails(runner, "not provided in base", "$\\" + name + "$");
        assert.ok(result.warnings.some((warning) => warning.includes(name)), JSON.stringify(result.warnings));
    });
}
