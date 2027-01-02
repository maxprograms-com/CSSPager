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

class Definitions {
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

    fails(runner, message, body, preamble = "") {
        const result = this.render(runner, body, preamble);
        assert.ok(result.warnings.some((warning) => warning.includes(message)),
            preamble + body + ": " + JSON.stringify(result.warnings));
        return result;
    }
}

const suite = new SpecSuite("tex-ltdefns");
const definitions = new Definitions();

suite.test("newcommand", "defines a command for text and formulas", (runner) => {
    definitions.prints(runner, "\\two,$\\two$", "2,2", "\\newcommand{\\two}{2}\n");
    definitions.prints(runner, "$\\two$", "2", "\\newcommand\\two{2}\n");
});

suite.test("newcommand", "takes up to nine arguments", (runner) => {
    definitions.prints(runner, "$\\pair{3}4$", "43", "\\newcommand{\\pair}[2]{#2#1}\n");
    definitions.prints(runner, "$\\all123456789$", "987654321",
        "\\newcommand{\\all}[9]{#9#8#7#6#5#4#3#2#1}\n");
});

suite.test("newcommand", "gives the first argument a default value", (runner) => {
    const preamble = "\\newcommand{\\pair}[2][d]{(#1#2)}\n";
    definitions.prints(runner, "$\\pair{a}\\pair[b]{c}$", "(da)(bc)", preamble);
    definitions.prints(runner, "\\pair  [b]{c}\\pair[{]}]{c}", "(bc)(]c)", preamble);
    definitions.prints(runner, "\\one\\one[b]", "ab", "\\newcommand{\\one}[1][a]{#1}\n");
});

suite.test("newcommand", "takes a paragraph in an argument unless starred", (runner) => {
    definitions.prints(runner, "\\same{a\n\nb}", "ab", "\\newcommand{\\same}[1]{#1}\n");
    definitions.fails(runner, "ended before", "\\same{a\n\nb}", "\\newcommand*{\\same}[1]{#1}\n");
});

suite.test("newcommand", "refuses a name in use, relax and a name that starts with end", (runner) => {
    const result = definitions.fails(runner, "already defined", "\\frac{1}{2}",
        "\\newcommand{\\frac}{x}\n");
    assert.equal(result.text, "12", "the old definition stays");
    definitions.fails(runner, "already defined", "x", "\\newcommand{\\relax}{x}\n");
    definitions.fails(runner, "already defined", "x", "\\newcommand{\\endnothing}{x}\n");
});

suite.test("renewcommand", "replaces a command that exists", (runner) => {
    definitions.prints(runner, "$\\two$", "3", "\\newcommand\\two{2}\n\\renewcommand\\two{3}\n");
    definitions.prints(runner, "\\two{a}", "[a]", "\\newcommand\\two{2}\n\\renewcommand*{\\two}[1]{[#1]}\n");
    definitions.fails(runner, "undefined", "x", "\\renewcommand{\\nowhere}{3}\n");
});

suite.test("providecommand", "defines a command only when the name is free", (runner) => {
    definitions.prints(runner, "\\two", "2", "\\providecommand\\two{2}\n\\providecommand\\two{3}\n");
    definitions.prints(runner, "$\\frac{1}{2}$", "12", "\\providecommand{\\frac}[2]{x}\n");
});

suite.test("DeclareRobustCommand", "defines or redefines a command that expands safely", (runner) => {
    const preamble = "\\DeclareRobustCommand\\two[1][2]{#1}\n";
    definitions.prints(runner, "\\two$\\two[3]$", "23", preamble);
    definitions.prints(runner, "\\two", "4", preamble + "\\DeclareRobustCommand\\two{4}\n");
    definitions.prints(runner, "\\edef\\x{\\two}\\renewcommand\\inner{5}\\x", "5",
        "\\newcommand\\inner{1}\n\\DeclareRobustCommand\\two{\\inner}\n");
});

suite.test("CheckCommand", "warns when a command is not as expected", (runner) => {
    const preamble = "\\newcommand\\two{2}\n";
    definitions.prints(runner, "\\two", "2", preamble + "\\CheckCommand\\two{2}\n");
    definitions.fails(runner, "has changed", "\\two", preamble + "\\CheckCommand\\two{3}\n");
    definitions.fails(runner, "preamble", "\\CheckCommand\\relax{}");
});

suite.test("newenvironment", "defines an environment with arguments and a default", (runner) => {
    const preamble = "\\newenvironment{pair}[2][d]{(#1#2}{)}\n";
    definitions.prints(runner, "\\begin{pair}{a}x\\end{pair}\\begin{pair}[b]{c}y\\end{pair}", "(dax)(bcy)",
        preamble);
    definitions.prints(runner, "$\\begin{pair}{a}x\\end{pair}$", "(dax)", preamble);
});

suite.test("newenvironment", "keeps its definitions inside and refuses a name in use", (runner) => {
    definitions.fails(runner, "Undefined control sequence", "\\begin{e}\\end{e}\\inside",
        "\\newenvironment{e}{\\newcommand\\inside{1}}{}\n");
    definitions.fails(runner, "already defined", "x", "\\newenvironment{center}{}{}\n");
});

suite.test("renewenvironment", "replaces an environment that exists", (runner) => {
    definitions.prints(runner, "\\begin{e}x\\end{e}", "[x]",
        "\\newenvironment{e}{(}{)}\n\\renewenvironment{e}{[}{]}\n");
    definitions.fails(runner, "undefined", "x", "\\renewenvironment{nowhere}{}{}\n");
});

suite.test("newif", "makes a switch for formulas", (runner) => {
    const preamble = "\\newif\\iflong\n";
    definitions.prints(runner, "$\\iflong a\\else b\\fi\\longtrue\\iflong c\\else d\\fi\\longfalse"
        + "\\iflong e\\else f\\fi$", "bcf", preamble);
});

suite.test(["NewCommandCopy", "RenewCommandCopy", "DeclareCommandCopy"], "copy a command with its argument",
    (runner) => {
        const preamble = "\\newcommand\\one[1][a]{#1}\n\\NewCommandCopy\\two\\one\n\\renewcommand\\one{z}\n";
        definitions.prints(runner, "\\one\\two\\two[b]", "zab", preamble);
        definitions.prints(runner, "$\\two{9}$", "9",
            "\\newcommand\\two{1}\n\\DeclareRobustCommand\\one[1]{#1}\n\\RenewCommandCopy\\two\\one\n");
        definitions.prints(runner, "\\two", "2", "\\newcommand\\one{2}\n\\DeclareCommandCopy\\two\\one\n");
        definitions.fails(runner, "already defined", "x", "\\NewCommandCopy\\frac\\sqrt\n");
        definitions.fails(runner, "undefined", "x", "\\RenewCommandCopy\\nowhere\\sqrt\n");
    });

suite.test(["NewEnvironmentCopy", "RenewEnvironmentCopy", "DeclareEnvironmentCopy"], "copy an environment",
    (runner) => {
        const preamble = "\\newenvironment{one}{(}{)}\n\\NewEnvironmentCopy{two}{one}\n"
            + "\\renewenvironment{one}{[}{]}\n";
        definitions.prints(runner, "\\begin{one}a\\end{one}\\begin{two}b\\end{two}", "[a](b)", preamble);
        definitions.prints(runner, "\\begin{one}a\\end{one}", "(a)",
            preamble + "\\RenewEnvironmentCopy{one}{two}\n");
        definitions.prints(runner, "\\begin{three}a\\end{three}", "(a)",
            preamble + "\\DeclareEnvironmentCopy{three}{two}\n");
        definitions.fails(runner, "already defined", "x", preamble + "\\NewEnvironmentCopy{one}{two}\n");
        definitions.fails(runner, "undefined", "x", preamble + "\\RenewEnvironmentCopy{nowhere}{two}\n");
    });

suite.test("MakeRobust", "keeps a command and its optional argument", (runner) => {
    const preamble = "\\newcommand\\two[1][2]{#1}\n\\MakeRobust\\two\n";
    definitions.prints(runner, "\\two$\\two[3]$", "23", preamble);
    definitions.fails(runner, "nothing here to make robust", "x", "\\MakeRobust\\nowhere\n");
});

suite.test(["makeatletter", "makeatother"], "make internal names usable", (runner) => {
    const preamble = "\\makeatletter\n\\newcommand\\my@two{2}\n\\newcommand\\two{\\my@two}\n\\makeatother\n";
    definitions.prints(runner, "$\\two$", "2", preamble);
});

suite.test(["@namedef", "@nameuse", "@ifundefined", "@ifstar", "@ifnextchar", "@dblarg", "g@addto@macro",
    "two@digits"], "work as the kernel defines them", (runner) => {
    const preamble = "\\makeatletter\n\\@namedef{my two}{2}\n\\def\\star{\\@ifstar{s}{n}}\n"
        + "\\def\\next{\\@ifnextchar[{y}{n}}\n\\def\\take[#1]#2{#1#2}\n\\def\\list{a}\\g@addto@macro\\list{b}\n";
    definitions.prints(runner, "\\@nameuse{my two}\\@ifundefined{my two}{u}{d}\\@ifundefined{nowhere}{u}{d}",
        "2du", preamble);
    definitions.prints(runner, "\\star*,\\star,\\next [,\\next x", "s,n,y[,nx", preamble);
    definitions.prints(runner, "$\\@dblarg\\take{c}$,\\list,\\two@digits{7}", "cc,ab,07", preamble);
});

suite.test(["typeout", "ShowCommand"], "write to the terminal and print nothing", (runner) => {
    const result = definitions.render(runner, "a\\typeout{hidden}\\ShowCommand\\frac b");
    assert.equal(result.text, "ab");
});
