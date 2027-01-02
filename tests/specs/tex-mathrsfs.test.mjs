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

// The letters that Unicode had already encoded outside the mathematical script block.
const EARLIER = { B: 0x212c, E: 0x2130, F: 0x2131, H: 0x210b, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211b };

const suite = new SpecSuite("tex-mathrsfs");
const tex = new TexRender();

suite.test(["mathrsfs", "mathscr"], "sets the capitals in script", (runner) => {
    const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
    const result = tex.formula(runner, "$\\mathscr{" + letters.join("") + "}$", ["{mathrsfs}"]);
    tex.clean(result, "mathscr");
    const painted = result.glyphs.map((glyph) => glyph.text.replace("\ufe01", ""));
    assert.deepEqual(painted, letters.map((letter, at) => String.fromCodePoint(EARLIER[letter] ?? 0x1d49c + at)));
});

suite.test("mathscr", "applies to its argument only and takes scripts", (runner) => {
    const result = tex.formula(runner, "$\\mathscr{L}^{2} L$", ["{mathrsfs}"]);
    tex.clean(result, "argument");
    assert.equal(result.glyphs.map((glyph) => glyph.text.replace("\ufe01", "")).join(""),
        "\u21122\ud835\udc3f");
    assert.ok(result.glyphs[1].y < result.glyphs[0].y);
});

suite.test("mathscr", "is defined by the package only", (runner) => {
    tex.undefinedCommand(tex.formula(runner, "$\\mathscr{A}$"), "\\mathscr");
});
