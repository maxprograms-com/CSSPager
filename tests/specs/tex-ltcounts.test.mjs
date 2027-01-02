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

class Counters {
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
    }

    fails(runner, message, body, preamble = "") {
        const result = this.render(runner, body, preamble);
        assert.ok(result.warnings.some((warning) => warning.includes(message)),
            preamble + body + ": " + JSON.stringify(result.warnings));
    }
}

const suite = new SpecSuite("tex-ltcounts");
const counters = new Counters();
const N = "\\newcounter{n}\n";

suite.test("newcounter", "defines a counter that starts at zero and prints in arabic", (runner) => {
    counters.prints(runner, "\\then", "0", N);
    counters.prints(runner, "$\\then$", "0", N);
});

suite.test("newcounter", "reports a counter that exists and an unknown outer counter", (runner) => {
    counters.fails(runner, "already defined", "x", N + N);
    counters.fails(runner, "No counter", "x", "\\newcounter{n}[nowhere]\n");
});

suite.test("newcounter", "resets the new counter when the outer counter is stepped, at every depth", (runner) => {
    const preamble = "\\newcounter{a}\n\\newcounter{b}[a]\n\\newcounter{c}[b]\n";
    counters.prints(runner, "\\setcounter{b}{4}\\setcounter{c}{7}\\stepcounter{a}\\thea,\\arabic{b},\\arabic{c}",
        "1,0,0", preamble);
    counters.prints(runner, "\\setcounter{a}{2}\\setcounter{c}{7}\\stepcounter{b}\\arabic{a},\\arabic{b},\\arabic{c}",
        "2,1,0", preamble);
});

suite.test(["setcounter", "addtocounter", "stepcounter", "value"], "change the value of a counter",
    (runner) => {
        counters.prints(runner, "\\setcounter{n}{5}$\\then$", "5", N);
        counters.prints(runner, "\\setcounter{n}{5}\\addtocounter{n}{-7}\\then", "-2", N);
        counters.prints(runner, "\\stepcounter{n}\\stepcounter{n}\\then", "2", N);
        counters.prints(runner, "\\setcounter{n}{3}\\addtocounter{n}{\\value{n}}\\then", "6", N);
        counters.prints(runner, "{\\setcounter{n}{4}}\\then", "4", N);
        counters.prints(runner, "${\\stepcounter{n}}$\\then", "1", N);
    });

suite.test(["setcounter", "addtocounter", "stepcounter", "newcounteralias"], "report a counter that is not defined",
    (runner) => {
        for (const body of ["\\setcounter{nowhere}{1}", "\\addtocounter{nowhere}{1}", "\\stepcounter{nowhere}",
            "\\newcounteralias{m}{nowhere}"]) {
            counters.fails(runner, "No counter", body);
        }
    });

suite.test("stepcounter", "adds no atom to a formula", (runner) => {
    const changed = counters.render(runner, "$a\\stepcounter{n}+b$", N);
    const plain = counters.render(runner, "$a+b$");
    assert.equal(changed.glyphs.length, plain.glyphs.length);
    for (let i = 0; i < plain.glyphs.length; i++) {
        Expect.near(changed.glyphs[i].x, plain.glyphs[i].x, "glyph " + i, 0.05);
    }
});

suite.test("*", "names the counter stepped by the last refstepcounter", (runner) => {
    counters.prints(runner, "\\setcounter{n}{2}\\refstepcounter{n}\\alph{*}", "c", N);
    counters.prints(runner, "\\refstepcounter{n}\\stepcounter{*}\\then", "2", N);
});

suite.test("newcounteralias", "gives one counter a second name", (runner) => {
    const preamble = N + "\\newcounteralias{m}{n}\n";
    counters.prints(runner, "\\stepcounter{n}\\stepcounter{m}$\\then,\\them$", "2,2", preamble);
    counters.prints(runner, "\\setcounter{m}{3}\\renewcommand\\then{\\Roman{n}}\\them", "III", preamble);
    counters.fails(runner, "already defined", "x", N + "\\newcounter{m}\n\\newcounteralias{m}{n}\n");
});

suite.test(["newcounteralias", "counterwithin", "counterwithout"], "do not take an alias in a reset list",
    (runner) => {
        const preamble = N + "\\newcounter{k}\n\\newcounteralias{m}{n}\n";
        for (const body of ["\\counterwithin{m}{k}", "\\counterwithin{k}{m}", "\\counterwithout{m}{k}",
            "\\counterwithout{k}{m}"]) {
            counters.fails(runner, "Alias counters", body, preamble);
        }
    });

for (const [name, value, expected] of [["arabic", 1984, "1984"], ["arabic", -3, "-3"], ["roman", 1984, "mcmlxxxiv"],
    ["roman", 4, "iv"], ["Roman", 1984, "MCMLXXXIV"], ["Roman", 9, "IX"], ["alph", 1, "a"], ["alph", 26, "z"],
    ["Alph", 1, "A"], ["Alph", 26, "Z"]]) {
    suite.test(name, "represents " + value + " in text and in a formula", (runner) => {
        const set = "\\setcounter{n}{" + value + "}";
        counters.prints(runner, set + "\\" + name + "{n}", expected, N);
        const math = counters.render(runner, set + "$\\" + name + "{n}$", N);
        counters.tex.clean(math, name);
        assert.equal(math.text, expected.replace("-", "\u2212"), name);
    });
}

suite.test(["roman", "Roman", "alph", "Alph", "fnsymbol"], "print nothing for zero", (runner) => {
    for (const name of ["roman", "Roman", "alph", "Alph", "fnsymbol"]) {
        counters.prints(runner, "a\\" + name + "{n}b", "ab", N);
    }
});

suite.test(["alph", "Alph", "fnsymbol"], "report a value that has no representation", (runner) => {
    for (const [name, value] of [["alph", 27], ["Alph", 27], ["fnsymbol", 10]]) {
        counters.fails(runner, "Counter too large", "\\setcounter{n}{" + value + "}\\" + name + "{n}", N);
    }
});

suite.test("fnsymbol", "uses the footnote symbols in text and in a formula", (runner) => {
    const expected = ["[*\u2217]", "\u2020", "\u2021", "\u00a7", "\u00b6", "[\u2016\u2225]", "[*\u2217]{2}",
        "\u2020\u2020", "\u2021\u2021"];
    for (let i = 0; i < expected.length; i++) {
        for (const body of ["\\fnsymbol{n}", "$\\fnsymbol{n}$"]) {
            const result = counters.render(runner, "\\setcounter{n}{" + (i + 1) + "}" + body, N);
            counters.tex.clean(result, body + " " + (i + 1));
            assert.match(result.text, new RegExp("^" + expected[i] + "$"), body + " " + (i + 1));
        }
    }
});

suite.test("TextOrMath", "takes the argument of the current mode", (runner) => {
    counters.prints(runner, "\\TextOrMath{t}{m}", "t");
    counters.prints(runner, "$\\TextOrMath{t}{m}$", "m");
});

suite.test("counterwithin", "resets the counter and puts the outer number before it", (runner) => {
    const preamble = N + "\\newcounter{k}\n";
    const body = "\\counterwithin{n}{k}\\setcounter{n}{5}\\stepcounter{k}\\stepcounter{n}$\\then$";
    counters.prints(runner, body, "1.1", preamble);
    counters.prints(runner, "\\counterwithin[\\roman]{n}{k}\\setcounter{k}{2}\\setcounter{n}{4}\\then", "2.iv",
        preamble);
});

suite.test("counterwithin", "keeps the representation in the star form", (runner) => {
    counters.prints(runner, "\\counterwithin*{n}{k}\\setcounter{n}{5}\\then,\\stepcounter{k}\\then", "5,0",
        N + "\\newcounter{k}\n");
});

suite.test("counterwithout", "ends the reset and the outer number", (runner) => {
    const preamble = "\\newcounter{k}\n\\newcounter{n}\n\\counterwithin{n}{k}\n";
    counters.prints(runner, "\\counterwithout{n}{k}\\setcounter{n}{5}\\stepcounter{k}\\then", "5", preamble);
    counters.prints(runner, "\\counterwithout[\\Alph]{n}{k}\\setcounter{n}{5}\\then", "E", preamble);
    counters.prints(runner, "\\counterwithout*{n}{k}\\setcounter{n}{5}\\stepcounter{k}\\then", "1.5", preamble);
});

suite.test(["counterwithin", "counterwithout"], "report a counter that is not defined", (runner) => {
    for (const name of ["counterwithin", "counterwithout"]) {
        counters.fails(runner, "No counter", "\\" + name + "{nowhere}{n}", N);
        counters.fails(runner, "No counter", "\\" + name + "{n}{nowhere}", N);
    }
});
