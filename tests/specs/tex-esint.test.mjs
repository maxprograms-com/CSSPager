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

class EsInt {
    constructor() {
        this.tex = new TexRender();
        // Code points are left out where Unicode has no character for the sign.
        this.signs = [["int", "\u222b"], ["iint", "\u222c"], ["iiint", "\u222d"], ["iiiint", "\u2a0c"],
            ["dotsint", ""], ["idotsint", ""], ["oint", "\u222e"], ["oiint", "\u222f"], ["varoiint", "\u222f"],
            ["sqint", "\u2a16"], ["sqiint", ""], ["ointctrclockwise", "\u2233"], ["ointclockwise", "\u2232"],
            ["varointclockwise", "\u2232"], ["varointctrclockwise", "\u2233"], ["fint", "\u2a0f"],
            ["landupint", ""], ["landdownint", ""]];
    }

    glyphs(runner, body, options = "", packages = []) {
        const result = this.tex.formula(runner, body, [...packages, options + "{esint}"]);
        this.tex.clean(result, body);
        return result.glyphs;
    }

    below(runner, body, options = "") {
        const glyphs = this.glyphs(runner, body, options);
        const limit = glyphs.find((glyph) => glyph.text === "9");
        const sign = glyphs.find((glyph) => glyph !== limit);
        assert.ok(limit.y > sign.y, body + " limit is low");
        return limit.x + limit.width / 2 < sign.x + sign.width;
    }
}

const suite = new SpecSuite("tex-esint");
const esint = new EsInt();

suite.test(esint.signs.map((sign) => sign[0]), "are integral signs in text and display style", (runner) => {
    for (const [name, character] of esint.signs) {
        for (const body of ["$\\" + name + "$", "\\[\\" + name + "\\]"]) {
            const glyphs = esint.glyphs(runner, body);
            assert.ok(glyphs.length > 0, body);
            if (character !== "") {
                assert.equal(glyphs.map((glyph) => glyph.text).join(""), character, body);
            }
        }
    }
});

suite.test(["int", "oint", "fint"], "are math operators", (runner) => {
    for (const name of ["int", "oint", "fint"]) {
        const glyphs = esint.glyphs(runner, "$1\\" + name + " 2$");
        Expect.near((glyphs[1].x - glyphs[0].x - glyphs[0].width) * 18 / glyphs[0].size, 3, name, 0.8);
    }
});

suite.test("nointlimits", "keeps limits beside the sign and is the default", (runner) => {
    for (const options of ["", "[nointlimits]"]) {
        for (const name of ["int", "iint", "oint", "fint"]) {
            assert.equal(esint.below(runner, "\\[\\" + name + "_{9}\\]", options), false, options + name);
        }
    }
    assert.equal(esint.below(runner, "\\[\\int\\limits_{9}\\]"), true, "\\limits");
});

suite.test("intlimits", "puts limits under the sign in display style only", (runner) => {
    for (const [name] of esint.signs.filter((sign) => sign[1] !== "")) {
        assert.equal(esint.below(runner, "\\[\\" + name + "_{9}\\]", "[intlimits]"), true, name);
    }
    assert.equal(esint.below(runner, "$\\int_{9}$", "[intlimits]"), false, "text style");
    assert.equal(esint.below(runner, "\\[\\int\\nolimits_{9}\\]", "[intlimits]"), false, "\\nolimits");
});

suite.test("esint", "replaces the integrals of amsmath when loaded after it", (runner) => {
    for (const name of ["iint", "iiint", "iiiint"]) {
        const sign = esint.signs.find((entry) => entry[0] === name)[1];
        const glyphs = esint.glyphs(runner, "$\\" + name + "$", "", ["{amsmath}"]);
        assert.equal(glyphs.map((glyph) => glyph.text).join(""), sign, name);
    }
    assert.ok(esint.glyphs(runner, "$\\idotsint$", "", ["{amsmath}"]).length > 0);
});
