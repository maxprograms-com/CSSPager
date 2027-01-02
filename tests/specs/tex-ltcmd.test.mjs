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

class DocumentCommands {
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

    command(spec, code, name = "\\f") {
        return "\\NewDocumentCommand" + name + "{" + spec + "}{" + code + "}\n";
    }

    environment(spec, code) {
        return "\\NewDocumentEnvironment{e}{" + spec + "}{" + code + "}{}\n";
    }
}

const suite = new SpecSuite("tex-ltcmd");
const commands = new DocumentCommands();

suite.test("NewDocumentCommand", "takes mandatory arguments as tokens or groups", (runner) => {
    commands.prints(runner, "\\f a{bc}$\\f{d}e$", "[a/bc][d/e]", commands.command("mm", "[#1/#2]"));
    commands.prints(runner, "\\f", "x", commands.command("", "x"));
});

suite.test("NewDocumentCommand", "takes an optional argument, with NoValue when it is missing", (runner) => {
    const preamble = commands.command("o", "\\IfNoValueTF{#1}{none}{(#1)}");
    commands.prints(runner, "\\f,\\f[a],$\\f [b]$", "none,(a),(b)", preamble);
    commands.prints(runner, "\\f", "-NoValue-", commands.command("o", "#1"));
    commands.prints(runner, "\\f[]", "()", preamble);
});

suite.test("NewDocumentCommand", "nests optional arguments", (runner) => {
    const preamble = commands.command("om", "[#1/#2]") + commands.command("o", "#1-#1", "\\g");
    commands.prints(runner, "\\f[\\g[s]]{m}", "[s-s/m]", preamble);
});

suite.test("NewDocumentCommand", "gives a default, which may be another argument", (runner) => {
    commands.prints(runner, "\\f\\f[b]", "(d)(b)", commands.command("O{d}", "(#1)"));
    commands.prints(runner, "\\f{x}\\f[y]{x}", "(xx)(yx)", commands.command("O{#2}m", "(#1#2)"));
});

suite.test(["NewDocumentCommand", "IfBooleanTF"], "reads a star and another token", (runner) => {
    const preamble = commands.command("st+", "\\IfBooleanTF{#1}{S}{s}\\IfBooleanTF{#2}{P}{p}");
    commands.prints(runner, "\\f,\\f*,$\\f+$,\\f*+", "sp,Sp,sP,SP", preamble);
});

suite.test("NewDocumentCommand", "reads delimited optional arguments", (runner) => {
    const preamble = commands.command("d<> D(){z}", "\\IfNoValueTF{#1}{n}{#1}#2");
    commands.prints(runner, "\\f<a>(b),\\f,$\\f(c)$", "ab,nz,nc", preamble);
});

suite.test("NewDocumentCommand", "reads required delimited arguments", (runner) => {
    commands.prints(runner, "\\f(a)", "[a]", commands.command("r()", "[#1]"));
    const missing = commands.fails(runner, "Required argument missing", "\\f a", commands.command("r()", "[#1]"));
    assert.equal(missing.text, "[-NoValue-]a");
    const recovered = commands.fails(runner, "Required argument missing", "\\f a",
        commands.command("R(){z}", "[#1]"));
    assert.equal(recovered.text, "[z]a");
});

suite.test("NewDocumentCommand", "reads embellishments in any order", (runner) => {
    const preamble = commands.command("E{^_}{{U}{D}}", "(#1#2)");
    commands.prints(runner, "$\\f_a^b$,$\\f^b_a$,$\\f$,$\\f^x$", "(ba),(ba),(UD),(xD)", preamble);
    const test = "\\IfNoValueTF{#1}{n}{#1}\\IfNoValueTF{#2}{n}{#2}";
    commands.prints(runner, "$\\f_a$,$\\f$", "na,nn", commands.command("e{^_}", test));
    commands.prints(runner, "$\\f$", "Un", commands.command("E{^_}{{U}}", test));
});

suite.test("NewDocumentCommand", "takes paragraphs only in arguments marked with a plus", (runner) => {
    commands.prints(runner, "\\f{a\n\nb}", "ab", commands.command("+m", "#1"));
    commands.fails(runner, "ended before", "\\f{a\n\nb}", commands.command("m", "#1"));
    commands.fails(runner, "ended before", "\\f[x]{a\n\nb}", commands.command("+o m", "#2"));
});

suite.test("NewDocumentCommand", "refuses space before a trailing argument marked with an exclamation mark",
    (runner) => {
        const code = "#1\\IfNoValueTF{#2}{n}{y}";
        commands.prints(runner, "\\f{a} [b]", "ay", commands.command("m o", code));
        commands.prints(runner, "\\f{a} [b]", "an[b]", commands.command("m !o", code));
        commands.prints(runner, "\\f{a}[b]", "ay", commands.command("m !o", code));
    });

suite.test(["IfNoValueTF", "IfValueTF", "IfBlankTF"], "tell a missing argument from a blank one", (runner) => {
    const preamble = commands.command("m !o",
        "#1:\\IfNoValueTF{#2}{N}{\\IfBlankTF{#2}{B}{R}};");
    commands.prints(runner, "\\f{1}[bar] \\f{2}[  ] \\f{3}[] \\f{4}[\\space] \\f{5} [x]",
        "1:R;2:B;3:B;4:R;5:N;[x]", preamble);
    const all = commands.command("o", "\\IfNoValueT{#1}{a}\\IfNoValueF{#1}{b}\\IfValueT{#1}{c}"
        + "\\IfValueF{#1}{d}\\IfValueTF{#1}{e}{f}\\IfBlankT{#1}{g}\\IfBlankF{#1}{h};");
    commands.prints(runner, "\\f\\f[x]\\f[]", "adfh;bceh;bceg;", all);
});

suite.test(["IfBooleanTF", "IfBooleanT", "IfBooleanF"], "take only a boolean", (runner) => {
    commands.prints(runner, "\\f\\f*", "bac", commands.command("s",
        "\\IfBooleanT{#1}{a}\\IfBooleanF{#1}{b}\\IfBooleanT{\\BooleanTrue}{}\\IfBooleanF{\\BooleanFalse}{}"
        + "\\IfBooleanT{#1}{c}"));
    const result = commands.fails(runner, "Invalid argument", "\\IfBooleanTF{x}{t}{f}");
    assert.equal(result.text, "f");
});

suite.test("NewDocumentCommand", "converts an argument to key and value form", (runner) => {
    const preamble = commands.command("={k} +O{#2} +m", "(#1)");
    commands.prints(runner, "\\f[ab]{c}", "(k=ab)", preamble);
    commands.prints(runner, "\\f[x=y]{c}", "(x=y)", preamble);
    commands.prints(runner, "\\f[a $=$ b]{c}", "(k=a=b)", preamble);
    commands.prints(runner, "\\f[=,x=y]{c}", "(x=y)", preamble);
    commands.prints(runner, "\\f[ ]{c}", "()", preamble);
});

suite.test(["SplitArgument", "ProcessedArgument"], "split an argument into a fixed number of parts", (runner) => {
    const preamble = "\\newcommand\\three[3]{(#1)(#2)(#3)}\n"
        + commands.command(">{\\SplitArgument{2}{;}} m", "\\three#1");
    commands.prints(runner, "\\f{ a ; b;c }", "(a)(b)(c)", preamble);
    commands.prints(runner, "\\f{a}", "(a)(-NoValue-)(-NoValue-)", preamble);
    commands.fails(runner, "separators in argument", "\\f{a;b;c;d}", preamble);
});

suite.test(["SplitList", "ProcessList"], "split an argument into items and map them", (runner) => {
    const preamble = "\\newcommand\\one[1]{(#1)}\n"
        + commands.command(">{\\SplitList{,}} m", "\\ProcessList{#1}{\\one}");
    commands.prints(runner, "\\f{a, b,{c}}", "(a)(b)(c)", preamble);
    commands.prints(runner, "\\f{{a}b}", "(ab)", preamble);
});

suite.test(["ReverseBoolean", "TrimSpaces"], "change an argument before the code gets it", (runner) => {
    commands.prints(runner, "\\f\\f*", "yn", commands.command(">{\\ReverseBoolean} s", "\\IfBooleanTF{#1}{y}{n}"));
    const result = commands.prints(runner, "a\\f{  b  }c", "abc", commands.command(">{\\TrimSpaces} m", "#1"));
    Expect.near(result.glyphs[1].x, result.glyphs[0].x + result.glyphs[0].width, "no space", 0.3);
});

suite.test("ProcessedArgument", "is filled by processors from right to left, also for defaults", (runner) => {
    const preamble = "\\newcommand\\adda[1]{\\def\\ProcessedArgument{#1a}}\n"
        + "\\newcommand\\addb[1]{\\def\\ProcessedArgument{#1b}}\n";
    commands.prints(runner, "\\f{x}", "xab", preamble + commands.command(">{\\addb} >{\\adda} m", "#1"));
    commands.prints(runner, "\\f", "da", preamble + commands.command(">{\\adda} O{d}", "#1"));
    commands.prints(runner, "\\f", "n", preamble + commands.command(">{\\adda} o", "\\IfNoValueTF{#1}{n}{#1}"));
});

suite.test("NewDocumentCommand", "reads a verbatim argument", (runner) => {
    const preamble = commands.command("v", "\\texttt{#1}");
    commands.prints(runner, "\\f|a_$|", "a_$", preamble);
    commands.prints(runner, "\\f{x^y}", "x^y", preamble);
    commands.fails(runner, "ended by end of line", "\\f|abc\n\nd", preamble);
    commands.fails(runner, "illegal in argument", "\\mbox{\\f|a|}", preamble);
});

suite.test("NewDocumentCommand", "warns when an optional and a mandatory argument share a delimiter",
    (runner) => {
        commands.fails(runner, "same delimiter", "x", commands.command("o r[]", "#1#2"));
    });

suite.test(["RenewDocumentCommand", "ProvideDocumentCommand", "DeclareDocumentCommand"],
    "differ when the command exists", (runner) => {
        const first = commands.command("", "1");
        commands.prints(runner, "\\f", "2", first + "\\RenewDocumentCommand\\f{}{2}\n");
        commands.prints(runner, "\\f", "1", first + "\\ProvideDocumentCommand\\f{}{2}\n");
        commands.prints(runner, "\\f", "2", "\\ProvideDocumentCommand\\f{}{2}\n");
        commands.prints(runner, "\\f", "2", first + "\\DeclareDocumentCommand\\f{}{2}\n");
        commands.prints(runner, "\\f", "2", "\\DeclareDocumentCommand\\f{}{2}\n");
        const kept = commands.fails(runner, "already defined", "\\f", first + commands.command("", "2"));
        assert.equal(kept.text, "1");
        commands.fails(runner, "undefined", "x", "\\RenewDocumentCommand\\nowhere{}{2}\n");
    });

suite.test("NewCommandCopy", "copies a document command", (runner) => {
    const preamble = commands.command("s", "\\IfBooleanTF{#1}{y}{n}") + "\\NewCommandCopy\\g\\f\n"
        + "\\RenewDocumentCommand\\f{}{z}\n";
    commands.prints(runner, "\\f\\g\\g*", "zny", preamble);
});

suite.test("NewExpandableDocumentCommand", "expands fully with its arguments", (runner) => {
    const preamble = "\\NewExpandableDocumentCommand\\f{O{a}m}{#1#2}\n";
    commands.prints(runner, "\\edef\\x{\\f{b}\\f[c]{d}}$\\x$", "abcd", preamble);
    commands.prints(runner, "\\f", "2", preamble + "\\RenewExpandableDocumentCommand\\f{}{2}\n");
    commands.prints(runner, "\\f{b}", "ab", preamble + "\\ProvideExpandableDocumentCommand\\f{}{2}\n");
    commands.prints(runner, "\\f", "2", preamble + "\\DeclareExpandableDocumentCommand\\f{}{2}\n");
    commands.fails(runner, "already defined", "x", preamble + "\\NewExpandableDocumentCommand\\f{}{2}\n");
});

for (const [spec, message] of [["o", "Bad argument specification"], ["v", "Invalid argument type"],
    [">{\\TrimSpaces} m", "Invalid argument prefix"], ["={k} O{} m", "Invalid argument prefix"],
    ["+m m", "Invalid argument prefix"]]) {
    suite.test("NewExpandableDocumentCommand", "refuses the specification " + spec, (runner) => {
        commands.fails(runner, message, "x", "\\NewExpandableDocumentCommand\\f{" + spec + "}{}\n");
    });
}

for (const [spec, message] of [["b", "Invalid argument type"], ["c", "Invalid argument type"],
    ["q", "Invalid argument type"], ["g", "Invalid argument type"], ["mmmmmmmmmm", "Too many arguments"],
    ["r(", "Bad argument specification"], ["!m", "Invalid argument prefix"],
    ["d{ab}c", "Argument delimiter"]]) {
    suite.test("NewDocumentCommand", "refuses the specification " + spec, (runner) => {
        commands.fails(runner, message, "x", commands.command(spec, ""));
    });
}

suite.test("NewDocumentCommand", "needs a command to define", (runner) => {
    commands.fails(runner, "must be a command", "x", "\\NewDocumentCommand{a}{}{}\n");
});

suite.test("NewDocumentEnvironment", "gives its arguments to the code of both ends", (runner) => {
    const preamble = "\\NewDocumentEnvironment{ e }{O{d} m}{(#1#2}{#2)}\n";
    commands.prints(runner, "\\begin{e}{a}x\\end{e}\\begin{e}[b]{c}y\\end{e}", "(daxa)(bcyc)", preamble);
    commands.prints(runner, "$\\begin{e}{a}x\\end{e}$", "(daxa)", preamble);
});

suite.test(["RenewDocumentEnvironment", "ProvideDocumentEnvironment", "DeclareDocumentEnvironment"],
    "differ when the environment exists", (runner) => {
        const first = commands.environment("", "1");
        const use = "\\begin{e}\\end{e}";
        commands.prints(runner, use, "2", first + "\\RenewDocumentEnvironment{e}{}{2}{}\n");
        commands.prints(runner, use, "1", first + "\\ProvideDocumentEnvironment{e}{}{2}{}\n");
        commands.prints(runner, use, "2", "\\ProvideDocumentEnvironment{e}{}{2}{}\n");
        commands.prints(runner, use, "2", first + "\\DeclareDocumentEnvironment{e}{}{2}{}\n");
        commands.fails(runner, "already defined", "x", first + commands.environment("", "2"));
        commands.fails(runner, "already defined", "x", "\\def\\ende{}\n" + commands.environment("", "2"));
        commands.fails(runner, "undefined", "x", "\\RenewDocumentEnvironment{nowhere}{}{}{}\n");
    });

suite.test("NewDocumentEnvironment", "takes the body as an argument", (runner) => {
    const preamble = commands.environment("b", "[#1#1]");
    const result = commands.prints(runner, "\\begin{e}\n x \n\\end{e}", "[xx]", preamble);
    Expect.near(result.glyphs[1].x, result.glyphs[0].x + result.glyphs[0].width, "trimmed", 0.3);
    commands.prints(runner, "$\\begin{e}y\\end{e}$", "[yy]", preamble);
    commands.prints(runner, "\\begin{e}\\begin{e}z\\end{e}\\end{e}", "[[zz][zz]]", preamble);
    const spaced = commands.render(runner, "\\begin{e} x \\end{e}", commands.environment("!b", "[#1]"));
    assert.ok(spaced.glyphs[1].x > spaced.glyphs[0].x + spaced.glyphs[0].width + 2, "spaces kept");
    commands.prints(runner, "\\begin{e}a\n\nb\\end{e}", "ab", commands.environment("+b", "#1"));
    commands.fails(runner, "ended before", "\\begin{e}a\n\nb\\end{e}", commands.environment("b", "#1"));
    commands.fails(runner, "must be last", "x", commands.environment("b m", ""));
});

suite.test("NewDocumentEnvironment", "takes the body verbatim", (runner) => {
    const preamble = commands.environment("!O{\\ttfamily} c", "#1#2");
    commands.prints(runner, "\\begin{e}\n$a_1$\\b\n\\end{e}", "$a_1$\\b", preamble);
    commands.fails(runner, "dropped on first line", "\\begin{e}[\\itshape]z\ny\n\\end{e}", preamble);
});
