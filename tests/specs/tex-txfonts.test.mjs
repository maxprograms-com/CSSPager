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
import { AmsSymbols } from "../support/AmsSymbols.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { TimesPalatinoCases } from "../support/TimesPalatinoCases.mjs";

const suite = new SpecSuite("tex-txfonts");
const cases = new TimesPalatinoCases("txfonts");

cases.register(suite);

suite.test("txfonts", "defines the other variant letters", (runner) => {
    cases.table(runner, AmsSymbols.table("vary:79 varv:76 varw:77 varBbbk:6b,1d55c"));
});

suite.test("varmathbb", "sets each character double struck", (runner) => {
    const result = cases.math(runner, "\\varmathbb{CNR}");
    cases.tex.clean(result, "varmathbb");
    assert.equal(result.glyphs.map((glyph) => glyph.text).join(""), "\u2102\u2115\u211d");
});
