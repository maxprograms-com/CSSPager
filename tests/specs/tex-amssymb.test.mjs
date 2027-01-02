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
import { Expect } from "../support/Expect.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { TexRender } from "../support/TexRender.mjs";

class AmsSymb {
    constructor() {
        this.tex = new TexRender();
        this.binary = new Set(("boxdot boxplus boxtimes centerdot boxminus veebar barwedge doublebarwedge Cup "
            + "doublecup Cap doublecap curlywedge curlyvee leftthreetimes rightthreetimes dotplus intercal "
            + "circledcirc circledast circleddash divideontimes lessdot gtrdot ltimes rtimes smallsetminus").split(" "));
        this.ordinary = new Set(("square blacksquare lozenge blacklozenge backprime bigstar blacktriangledown "
            + "blacktriangle triangledown angle measuredangle sphericalangle circledS complement diagup diagdown "
            + "varnothing nexists Finv Game mho eth beth gimel daleth digamma varkappa Bbbk hslash hbar "
            + "ulcorner urcorner llcorner lrcorner").split(" "));
    }

    space(name) {
        if (this.binary.has(name)) {
            return 4;
        }
        return this.ordinary.has(name) ? 0 : 5;
    }

    // One render gives both the glyph of 1 \name 2 and the spaces its class asks for.
    check(runner, name, accepted) {
        const result = this.tex.formula(runner, "$1\\" + name + " 2$", ["{amssymb}"]);
        this.tex.clean(result, name);
        const first = result.glyphs[0];
        const last = result.glyphs.at(-1);
        const middle = result.glyphs.slice(1, -1);
        const text = middle.map((glyph) => glyph.text).join("");
        assert.ok(AmsSymbols.accepts(accepted, text), "\\" + name + " gives " + JSON.stringify(text));
        const mu = this.space(name);
        const left = Math.min(...middle.map((glyph) => glyph.x));
        const right = Math.max(...middle.map((glyph) => glyph.x + glyph.width));
        Expect.near((left - first.x - first.width) * 18 / first.size, mu, "space before \\" + name, 0.7);
        Expect.near((last.x - right) * 18 / first.size, mu, "space after \\" + name, 0.7);
    }
}

const suite = new SpecSuite("tex-amssymb");
const symb = new AmsSymb();

for (const [font, table] of [["msam", AmsSymbols.first()], ["msbm", AmsSymbols.second()]]) {
    const names = [...table.keys()];
    for (let start = 0; start < names.length; start += 8) {
        const group = names.slice(start, start + 8);
        suite.test(group, "are the " + font + " symbols with their classes", (runner) => {
            for (const name of group) {
                symb.check(runner, name, table.get(name));
            }
        });
    }
}

suite.test("psamsfonts", "is accepted as an obsolete option", (runner) => {
    const result = symb.tex.formula(runner, "$\\square$", ["[psamsfonts]{amssymb}"]);
    assert.ok(result.warnings.some((warning) => warning.includes("psamsfonts")), JSON.stringify(result.warnings));
    assert.equal(result.glyphs.length, 1);
});
