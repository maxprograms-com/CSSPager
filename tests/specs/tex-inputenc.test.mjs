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

class InputEnc {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, preamble = "") {
        return this.tex.formula(runner, body, ["[utf8]{inputenc}"], preamble);
    }
}

const suite = new SpecSuite("tex-inputenc");
const inputenc = new InputEnc();

suite.test(["inputenc", "utf8"], "reads UTF-8 characters in text and math", (runner) => {
    const text = inputenc.render(runner, "\u00e4\u00f1\u00c6");
    assert.equal(text.text, "\u00e4\u00f1\u00c6");
    const math = inputenc.render(runner, "$a\u00b1b\u00d7c$");
    assert.ok(math.text.includes("\u00b1") && math.text.includes("\u00d7"), math.text);
});

suite.test("DeclareUnicodeCharacter", "maps a code point to a definition", (runner) => {
    const preamble = "\\DeclareUnicodeCharacter{2603}{\\ensuremath{\\mu}}\n";
    for (const body of ["\u2603", "$\u2603$"]) {
        const result = inputenc.render(runner, body, preamble);
        assert.equal(result.text, "\u03bc", body);
    }
    const script = inputenc.render(runner, "$w_{\u2603}$", preamble);
    assert.ok(script.glyphs[1].size < script.glyphs[0].size, "follows the math style");
    assert.equal(inputenc.render(runner, "\u00e4", "\\DeclareUnicodeCharacter{00E4}{x}\n").text, "x");
});

suite.test("DeclareUnicodeCharacter", "refuses a code point below 00A0", (runner) => {
    const result = inputenc.render(runner, "x", "\\DeclareUnicodeCharacter{0041}{y}\n");
    assert.ok(result.warnings.some((warning) => warning.includes("Cannot define Unicode char value")),
        JSON.stringify(result.warnings));
});
