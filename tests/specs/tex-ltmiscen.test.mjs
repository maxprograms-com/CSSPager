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

class Environments {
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

    fails(runner, message, body) {
        const result = this.render(runner, body);
        assert.ok(result.warnings.some((warning) => warning.includes(message)),
            body + ": " + JSON.stringify(result.warnings));
    }
}

const suite = new SpecSuite("tex-ltmiscen");
const environments = new Environments();

suite.test("begin", "calls the command of the environment inside a group", (runner) => {
    const preamble = "\\newenvironment{wrap}{[\\bfseries}{]}\n";
    const result = environments.prints(runner, "\\begin{wrap}a\\end{wrap}b", "[a]b", preamble);
    assert.notEqual(result.glyphs[1].font, result.glyphs[3].font, "the change ends with the environment");
});

suite.test(["begin", "end"], "report unknown and unmatched environments", (runner) => {
    environments.fails(runner, "undefined", "\\begin{nowhere}x\\end{nowhere}");
    environments.fails(runner, "ended by", "\\begin{math}x\\end{displaymath}");
});

suite.test("ignorespacesafterend", "drops the spaces after an environment", (runner) => {
    const preamble = "\\newenvironment{keep}{}{}\n\\newenvironment{drop}{}{\\ignorespacesafterend}\n";
    const gap = (name) => {
        const result = environments.render(runner, "\\begin{" + name + "}a\\end{" + name + "} b", preamble);
        return result.glyphs[1].x - result.glyphs[0].x - result.glyphs[0].width;
    };
    Expect.near(gap("drop"), 0, "no space", 0.3);
    assert.ok(gap("keep") > 2, "a space");
});

suite.test(["BeforeBeginEnvironment", "AtBeginEnvironment", "AtEndEnvironment", "AfterEndEnvironment"],
    "add code around an environment", (runner) => {
        const preamble = "\\BeforeBeginEnvironment{math}{1}\n\\AtBeginEnvironment{math}{2}\n"
            + "\\AtEndEnvironment{math}{3}\n\\AfterEndEnvironment{math}{4}\n";
        environments.prints(runner, "\\begin{math}x\\end{math}", "12x34", preamble);
    });

suite.test("verb", "sets its argument literally in the typewriter font", (runner) => {
    const result = environments.prints(runner, "a\\verb|x_1{$\\y--<>|", "ax_1{$\\y--<>");
    assert.notEqual(result.glyphs[1].font, result.glyphs[0].font);
    environments.prints(runner, "\\verb+a|b+", "a|b");
});

suite.test("verb", "works in a formula as a box at text size", (runner) => {
    const result = environments.prints(runner, "$y_{\\verb|a^2|}$", "ya^2");
    Expect.near(result.glyphs[1].size, 10 * PT, "size", 0.1);
});

suite.test("verb", "keeps every space, and shows them in the star form", (runner) => {
    const spaced = environments.prints(runner, "\\verb|a  b|", "ab");
    const [a, b] = spaced.glyphs;
    Expect.near((b.x - a.x) / a.width, 3, "two spaces", 0.05);
    environments.prints(runner, "\\verb*|a b|", "a\u2423b");
    environments.prints(runner, "$\\verb*|a b|$", "a\u2423b");
});

suite.test("verb", "reports a missing delimiter and use in an argument", (runner) => {
    environments.fails(runner, "ended by end of line", "\\verb|abc\n\nd");
    environments.fails(runner, "illegal in", "\\mbox{\\verb|a|}");
});

suite.test(["verbatim", "verbatim*"], "set lines literally", (runner) => {
    const result = environments.prints(runner, "\\begin{verbatim}\n$a_1$\n  \\b\n\\end{verbatim}", "$a_1$\\b");
    const dollar = result.glyphs[0];
    const backslash = result.glyphs.at(-2);
    assert.ok(backslash.y > dollar.y, "a new line");
    Expect.near((backslash.x - dollar.x) / dollar.width, 2, "leading spaces", 0.05);
    environments.prints(runner, "\\begin{verbatim*}\na b\n\\end{verbatim*}", "a\u2423b");
});
