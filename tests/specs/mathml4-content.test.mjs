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
import { ContentProbe } from "../support/ContentProbe.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("mathml4-content");
const probe = new ContentProbe();

const CI = (text, type) => "<ci" + (type === undefined ? "" : " type=\"" + type + "\"") + ">" + text + "</ci>";
const CN = (text, attributes = "") => "<cn" + attributes + ">" + text + "</cn>";
const CS = (name, cd) => "<csymbol cd=\"" + cd + "\">" + name + "</csymbol>";
const APPLY = (...parts) => "<apply>" + parts.join("") + "</apply>";
const BIND = (...parts) => "<bind>" + parts.join("") + "</bind>";
const BVAR = (...parts) => "<bvar>" + parts.join("") + "</bvar>";
const DOMAIN = (content) => "<domainofapplication>" + content + "</domainofapplication>";
const LIMITS = (low, high) => "<lowlimit>" + low + "</lowlimit><uplimit>" + high + "</uplimit>";
const MI = (text) => "<mi>" + text + "</mi>";
const MN = (text) => "<mn>" + text + "</mn>";
const MO = (text) => "<mo>" + text + "</mo>";
const ROW = (...parts) => "<mrow>" + parts.join("") + "</mrow>";
const PAREN = (...parts) => ROW(MO("("), ...parts, MO(")"));
const CALL = (name, ...args) => ROW(MI(name), MO("\u2061"), PAREN(args.join(MO(","))));
const [X, Y, Z, F] = ["x", "y", "z", "f"].map((name) => CI(name));
const PLUS = CS("plus", "arith1");
const TIMES = CS("times", "arith1");

suite.test("4.2.1", "numbers are drawn as mn, with the samples for each type", (runner) => {
    probe.compare(runner, [
        ["no type", CN("12.5"), MN("12.5")],
        ["integer", CN("-31", " type=\"integer\""), MN("-31"), ROW(MO("-"), MN("31"))],
        ["real", CN("0.3", " type=\"real\""), MN("0.3")],
        ["double", CN("1267.43233E12", " type=\"double\""), MN("1267.43233E12")],
        ["hexdouble", CN("7F800000", " type=\"hexdouble\""), MN("0x7F800000")],
        ["base", CN("7FE0", " base=\"16\""), "<msub>" + MN("7FE0") + MN("16") + "</msub>"],
        ["e-notation", CN("12.3<sep/>5", " type=\"e-notation\""), MN("12.3e5"), ROW(MN("12.3"), MO("\u00d7"), "<msup>" + MN("10") + MN("5") + "</msup>")],
        ["rational", CN("22<sep/>7", " type=\"rational\""), ROW(MN("22"), MO("/"), MN("7"))],
        ["complex-cartesian", CN(" 12.3 <sep/> 5 ", " type=\"complex-cartesian\""), ROW(MN("12.3"), MO("+"), MN("5"), MO("\u2062"), MI("i"))],
        ["complex-polar", CN(" 2 <sep/> 3.1415 ", " type=\"complex-polar\""),
            ROW(MN("2"), MO("\u2062"), "<msup>" + MI("e") + ROW(MI("i"), MO("\u2062"), MN("3.1415")) + "</msup>"), CALL("Polar", MN("2"), MN("3.1415"))],
        ["constant", CN("\u03c0", " type=\"constant\""), MN("\u03c0"), MI("\u03c0")]
    ]);
});

suite.test(["4.2.1.3", "4.2.2.3", "4.2.3.3"], "presentation markup inside a token is used as it is", (runner) => {
    const sub = "<msub>" + MI("v") + MN("1") + "</msub>";
    probe.compare(runner, [["cn", CN(sub), sub], ["ci", CI(sub), sub], ["csymbol", "<csymbol>" + sub + "</csymbol>", sub]]);
});

suite.test("4.2.2.3", "an identifier is drawn as mi, whatever its type", (runner) => {
    probe.compare(runner, [
        ["one letter", X, MI("x")],
        ["a name", CI("sin"), MI("sin")],
        ["with white space", CI("  a  b "), MI("a b")],
        ["an integer", CI("n", "integer"), MI("n")],
        ["a vector, which can be bold", CI("V", "vector"), MI("V"), "<mi mathvariant=\"bold\">V</mi>", "<mi mathvariant=\"bold-italic\">V</mi>"]
    ]);
});

suite.test("4.2.3.3", "a symbol without a known definition is drawn as mi", (runner) => {
    probe.compare(runner, [["a name", CS("DivisionByZero", "aritherror"), MI("DivisionByZero")], ["a letter", "<csymbol>b</csymbol>", MI("b")]]);
});

suite.test("4.2.3.2", "a symbol is found by its dictionary or by its URI, and the dictionary comes first", (runner) => {
    const sum = ROW(MI("x"), MO("+"), MI("y"));
    const uri = (name) => " definitionURL=\"http://www.openmath.org/cd/arith1#" + name + "\"";
    probe.compare(runner, [
        ["cd", APPLY(PLUS, X, Y), sum],
        ["definitionURL", APPLY("<csymbol" + uri("plus") + ">sum</csymbol>", X, Y), sum],
        ["both", APPLY("<csymbol cd=\"arith1\"" + uri("times") + ">plus</csymbol>", X, Y), sum]
    ]);
});

suite.test("4.2.4", "string literals are drawn as ms, with all their white space", (runner) => {
    probe.compare(runner, [
        ["the example", "<set><cs>A</cs><cs>B</cs><cs>  </cs></set>", ROW(MO("{"), "<ms>A</ms>", MO(","), "<ms>B</ms>", MO(","), "<ms>\u00a0\u00a0</ms>", MO("}"))],
        ["white space inside", "<cs>a  b</cs>", "<ms>a\u00a0\u00a0b</ms>"]
    ]);
});

suite.test("4.2.5.1", "applications are drawn from the nested structure of the expression", (runner) => {
    probe.compare(runner, [
        ["two operands", APPLY(PLUS, X, Y), ROW(MI("x"), MO("+"), MI("y"))],
        ["three operands", APPLY(PLUS, X, Y, Z), ROW(MI("x"), MO("+"), MI("y"), MO("+"), MI("z"))],
        ["nested", APPLY(PLUS, APPLY(TIMES, CI("a"), X), CI("b")), ROW(ROW(MI("a"), MO("\u2062"), MI("x")), MO("+"), MI("b"))],
        ["a sum as a function", APPLY(APPLY(PLUS, CI("F"), CI("G")), X), ROW(PAREN(MI("F"), MO("+"), MI("G")), MO("\u2061"), PAREN(MI("x")))],
        ["a function without operands", APPLY(CI("random")), CALL("random")]
    ]);
});

suite.test("4.2.5.1", "a sum that is a factor keeps its parentheses", (runner) => {
    const [signs] = probe.pages(runner, [APPLY(TIMES, APPLY(PLUS, CI("F"), CI("G")), X)]);
    const text = probe.text(signs);
    assert.ok(text.startsWith("(\u{1d439}+\u{1d43a})"), text);
});

suite.test("4.2.5.2", "the sample presentations of applications", (runner) => {
    probe.compare(runner, [
        ["arguments in parentheses", APPLY(F, CI("a1"), CI("a2"), CI("..."), CI("an")), CALL("f", MI("a1"), MI("a2"), MI("..."), MI("an"))],
        ["qualifiers under the operator", APPLY(CI("op"), BVAR(X), DOMAIN(CI("d")), CI("expression-in-x")),
            ROW("<munder>" + MI("op") + ROW(MI("x"), MO("\u2208"), MI("d")) + "</munder>", MO("\u2061"), PAREN(MI("expression-in-x")))]
    ]);
});

suite.test("4.2.6.4", "a binding is the operator, its variables, a dot and the body", (runner) => {
    probe.compare(runner, [
        ["the sample", BIND(CI("b"), BVAR(CI("x1")), BVAR(CI("...")), BVAR(CI("xn")), CI("s")),
            ROW(MI("b"), ROW(MI("x1"), MO(","), MI("..."), MO(","), MI("xn")), MO("."), MI("s"))],
        ["a variable with an annotation", BIND(CI("b"), BVAR("<semantics>" + X + "<annotation>type</annotation></semantics>"), CI("s")), ROW(MI("b"), ROW(MI("x")), MO("."), MI("s"))]
    ]);
});

suite.test("4.2.7", "share is drawn as the element that it refers to", (runner) => {
    const A = CI("a");
    const inner = APPLY(F, A, A);
    const middle = APPLY(F, inner, inner);
    const shared = "<apply>" + F + "<apply id=\"t1\">" + F + "<apply id=\"t11\">" + F + A + A + "</apply><share src=\"#t11\"/></apply><share src=\"#t1\"/></apply>";
    probe.compare(runner, [["the example", shared, APPLY(F, middle, middle)]]);
});

suite.test("4.2.7.2", "expressions that contain themselves do not stop the program", (runner) => {
    const one = CN("1");
    const first = "<apply id=\"badid1\">" + CS("divide", "arith1") + one + APPLY(PLUS, one, "<share src=\"#badid1\"/>") + "</apply>";
    const pair = "<apply id=\"bar\">" + PLUS + one + "<share src=\"#baz\"/></apply><apply id=\"baz\">" + PLUS + one + "<share src=\"#bar\"/></apply>";
    const [simple, crossed, after] = probe.pages(runner, [first, pair, CN("7")]);
    assert.ok(probe.text(simple).includes("1"), "the first example");
    assert.ok(probe.text(crossed).includes("1+"), "the second example");
    assert.equal(probe.text(after), "7", "the formula after them");
});

suite.test("4.2.7.3", "a shared expression is copied without renaming its variables", (runner) => {
    const lambda = CS("lambda", "fns1");
    const body = BIND(lambda, BVAR(X), APPLY(F, BIND(lambda, BVAR(X), "<share id=\"copy\" src=\"#orig\"/>"), "<apply id=\"orig\">" + CI("g") + X + "</apply>"));
    const direct = BIND(lambda, BVAR(X), APPLY(F, BIND(lambda, BVAR(X), APPLY(CI("g"), X)), APPLY(CI("g"), X)));
    probe.compare(runner, [["the example", body, direct]]);
});

suite.test("4.2.8", "semantics in content markup shows its first child", (runner) => {
    const typed = "<semantics>" + CI("n") + "<annotation-xml cd=\"mathmltypes\" name=\"type\" encoding=\"MathML-Content\">" + CS("integer_type", "mathmltypes") + "</annotation-xml></semantics>";
    probe.compare(runner, [["alone", typed, MI("n")], ["as an operand", APPLY(PLUS, typed, CN("1")), ROW(MI("n"), MO("+"), MN("1"))]]);
});

suite.test("4.2.9", "cerror is drawn as merror, with the error and its context", (runner) => {
    const division = APPLY(CS("divide", "arith1"), X, CN("0"));
    const error = "<cerror>" + CS("DivisionByZero", "aritherror") + division + "</cerror>";
    const shown = "<merror><mtext>DivisionByZero:\u00a0</mtext><mfrac>" + MI("x") + MN("0") + "</mfrac></merror>";
    probe.compare(runner, [
        ["the sample", error, shown],
        ["inside another expression", APPLY(CS("eq", "relation1"), error, CN("0")), ROW(shown, MO("="), MN("0"))],
        ["presentation markup as context", "<cerror>" + CS("DivisionByZero", "aritherror") + "<msqrt>" + MI("x") + "</msqrt></cerror>",
            "<merror><mtext>DivisionByZero:\u00a0</mtext><msqrt>" + MI("x") + "</msqrt></merror>"]
    ]);
});

suite.test("4.2.10", "cbytes is drawn as an empty row", (runner) => {
    const [alone, between, plain] = probe.pages(runner, ["<cbytes>TWF0aE1M</cbytes>", MN("1") + "<cbytes>TWF0aE1M</cbytes>" + MN("2"), MN("1") + MN("2")]);
    assert.equal(alone.length, 0, "nothing is drawn");
    assert.ok(probe.same(between, plain), "and it takes no room");
});

suite.test("4.3.1", "a container and the application of its constructor are drawn in the same way", (runner) => {
    const even = "<set>" + BVAR(X) + DOMAIN("<integers/>") + APPLY("<times/>", CN("2"), X) + "</set>";
    probe.compare(runner, [
        ["set", APPLY(CS("set", "set1"), CI("a"), CI("b"), CI("c")), ROW(MO("{"), MI("a"), MO(","), MI("b"), MO(","), MI("c"), MO("}"))],
        ["lambda", BIND(CS("lambda", "fns1"), BVAR(X), X), "<lambda>" + BVAR(X) + X + "</lambda>"],
        ["forall", APPLY("<forall/>", BVAR(X), APPLY("<geq/>", X, X)), BIND("<forall/>", BVAR(X), APPLY("<geq/>", X, X))]
    ]);
    const [signs] = probe.pages(runner, [even]);
    const text = probe.text(signs);
    assert.ok(text.startsWith("{") && text.endsWith("}") && text.includes("2\u{1d465}"), "a set given by a rule: " + text);
});

suite.test(["4.3.3.1", "4.3.8.1"], "the four forms of an integral from 0 to 1", (runner) => {
    const square = APPLY("<power/>", X, CN("2"));
    // The samples have the sign in mi; as an operator, in mo, it is the same sign with its display size.
    const both = (shape) => [MI("\u222b"), MO("\u222b")].map(shape);
    const limits = both((sign) => ROW("<msubsup>" + sign + MN("0") + MN("1") + "</msubsup>", "<msup>" + MI("x") + MN("2") + "</msup>", MI("d"), MI("x")));
    probe.compare(runner, [
        ["domainofapplication", APPLY("<int/>", DOMAIN(CI("C", "set")), CI("f", "function")), ...both((sign) => ROW("<msub>" + sign + MI("C") + "</msub>", MI("f"))),
            ...both((sign) => ROW("<munder>" + sign + MI("C") + "</munder>", MI("f")))],
        ["interval", APPLY("<int/>", BVAR(X), "<interval>" + CN("0") + CN("1") + "</interval>", square), ...limits],
        ["lowlimit and uplimit", APPLY("<int/>", BVAR(X), LIMITS(CN("0"), CN("1")), square), ...limits]
    ]);
    const between = (name) => APPLY("<leq/>", CN("0"), name) + APPLY("<leq/>", name, CN("1"));
    const [signs] = probe.pages(runner, [APPLY("<int/>", BVAR(X), "<condition>" + APPLY("<and/>", between(X)) + "</condition>", square)]);
    // There is no sample for a condition, but it cannot be left out.
    const text = probe.text(signs);
    assert.ok(["\u222b", "0", "1", "2"].every((sign) => text.includes(sign)) && text.split("\u2264").length === 3, "condition: " + text);
});

suite.test("4.3.3.1", "an integral over a set of pairs shows both variables and the set", (runner) => {
    const [t, u, y] = ["t", "u", "y"].map((name) => CI(name));
    const between = (name) => APPLY("<leq/>", CN("0"), name) + APPLY("<leq/>", name, CN("1"));
    const pairs = "<set>" + BVAR(t) + BVAR(u) + "<condition>" + APPLY("<and/>", between(t), between(u)) + "</condition><list>" + t + u + "</list></set>";
    const body = APPLY("<times/>", APPLY("<power/>", X, CN("2")), APPLY("<power/>", y, CN("3")));
    const [signs] = probe.pages(runner, [APPLY("<int/>", BVAR(X), BVAR(y), DOMAIN(pairs), body)]);
    const text = probe.text(signs);
    const count = (sign) => text.split(sign).length - 1;
    assert.equal(count("\u2264"), 4, "the condition of the set: " + text);
    assert.ok(count("{") === 1 && count("}") === 1, "its braces: " + text);
    // Each variable is in the integrand and after its differential sign.
    assert.ok(count("\u{1d465}") >= 2 && count("\u{1d466}") >= 2 && count("\u{1d451}") === 2, "the two variables: " + text);
});

suite.test("4.3.5.1", "plus, times, gcd and lcm", (runner) => {
    const args = ["a", "b", "c"];
    probe.compare(runner, [
        ["plus", APPLY("<plus/>", X, Y, Z), ROW(MI("x"), MO("+"), MI("y"), MO("+"), MI("z"))],
        ["times", APPLY("<times/>", CI("a"), X), ROW(MI("a"), MO("\u2062"), MI("x"))],
        ["gcd", APPLY("<gcd/>", ...args.map((name) => CI(name))), CALL("gcd", ...args.map(MI))],
        ["lcm", APPLY("<lcm/>", ...args.map((name) => CI(name))), CALL("lcm", ...args.map(MI))]
    ]);
});

suite.test(["4.3.5.2", "4.3.5.3"], "sum and product with limits, a condition or a domain", (runner) => {
    const call = CALL("f", MI("x"));
    const under = (sign, ...parts) => "<munder>" + MO(sign) + parts.join("") + "</munder>";
    const examples = [["sum", "\u2211"], ["product", "\u220f"]].flatMap(([name, sign]) => [
        [name + " with limits", APPLY("<" + name + "/>", BVAR(X), LIMITS(CI("a"), CI("b")), APPLY(F, X)),
            ROW("<munderover>" + MO(sign) + ROW(MI("x"), MO("="), MI("a")) + MI("b") + "</munderover>", call)],
        [name + " with a condition", APPLY("<" + name + "/>", BVAR(X), "<condition>" + APPLY("<in/>", X, CI("B", "set")) + "</condition>", APPLY(CI("f", "function"), X)),
            ROW(under(sign, ROW(MI("x"), MO("\u2208"), MI("B"))), call)],
        [name + " over a domain", APPLY("<" + name + "/>", DOMAIN(CI("B", "set")), CI("f", "function")), ROW(under(sign, MI("B")), MI("f"))]
    ]);
    probe.compare(runner, examples);
});

suite.test("4.3.5.4", "compose", (runner) => {
    probe.compare(runner, [
        ["three functions", APPLY("<compose/>", F, CI("g"), CI("h")), ROW(MI("f"), MO("\u2218"), MI("g"), MO("\u2218"), MI("h"))],
        ["applied to an argument", APPLY("<eq/>", APPLY(APPLY("<compose/>", F, CI("g")), X), APPLY(F, APPLY(CI("g"), X))),
            ROW(ROW(PAREN(MI("f"), MO("\u2218"), MI("g")), MO("\u2061"), PAREN(MI("x"))), MO("="), CALL("f", CALL("g", MI("x"))))]
    ]);
});

suite.test("4.3.5.5", "and, or and xor", (runner) => {
    const [a, b] = [CI("a"), CI("b")];
    probe.compare(runner, [
        ["and", APPLY("<and/>", a, b), ROW(MI("a"), MO("\u2227"), MI("b"))],
        ["strict and", APPLY(CS("and", "logic1"), a, b), ROW(MI("a"), MO("\u2227"), MI("b"))],
        ["or", APPLY("<or/>", a, b), ROW(MI("a"), MO("\u2228"), MI("b"))],
        ["xor", APPLY("<xor/>", a, b), CALL("xor", MI("a"), MI("b")), ROW(MI("a"), MO("xor"), MI("b")), ROW(MI("a"), MO("\u22bb"), MI("b"))],
        ["and with limits", APPLY("<and/>", BVAR(CI("i")), LIMITS(CN("0"), CI("n")), APPLY("<gt/>", APPLY("<selector/>", a, CI("i")), CN("0"))),
            ROW("<munderover>" + MO("\u22c0") + ROW(MI("i"), MO("="), MN("0")) + MI("n") + "</munderover>",
                PAREN("<msub>" + MI("a") + MI("i") + "</msub>", MO("&gt;"), MN("0")))]
    ]);
});

const TABLE = (...rows) => "<mtable>" + rows.map((row) => "<mtr>" + row.map((cell) => "<mtd>" + cell + "</mtd>").join("") + "</mtr>").join("") + "</mtable>";
const MATRIX = (...rows) => "<matrix>" + rows.map((row) => "<matrixrow>" + row.join("") + "</matrixrow>").join("") + "</matrix>";

suite.test("4.3.5.6", "selector", (runner) => {
    const [one, two, three, four] = ["1", "2", "3", "4"];
    probe.compare(runner, [
        ["a vector", APPLY("<selector/>", CI("V"), CN("1")), "<msub>" + MI("V") + MN("1") + "</msub>"],
        ["a matrix", APPLY("<eq/>", APPLY("<selector/>", MATRIX([CN(one), CN(two)], [CN(three), CN(four)]), CN("1")), MATRIX([CN(one), CN(two)])),
            ROW("<msub>" + PAREN(TABLE([MN(one), MN(two)], [MN(three), MN(four)])) + MN("1") + "</msub>", MO("="), PAREN(TABLE([MN(one), MN(two)])))],
        ["a row and a column", APPLY("<selector/>", CI("a"), CN("1"), CN("2")), "<msub>" + MI("a") + ROW(MN("1"), MO(","), MN("2")) + "</msub>"]
    ]);
});

suite.test("4.3.5.7", "union, intersect and cartesianproduct", (runner) => {
    const [a, b, c] = ["A", "B", "C"].map((name) => CI(name));
    const big = (name) => APPLY("<" + name + "/>", BVAR(CI("S", "set")), DOMAIN(CI("L", "list")), CI(" S", "set"));
    probe.compare(runner, [
        ["union", APPLY("<union/>", a, b), ROW(MI("A"), MO("\u222a"), MI("B"))],
        ["intersect", APPLY("<intersect/>", a, b, c), ROW(MI("A"), MO("\u2229"), MI("B"), MO("\u2229"), MI("C"))],
        ["cartesianproduct", APPLY("<cartesianproduct/>", a, b), ROW(MI("A"), MO("\u00d7"), MI("B"))],
        ["union over a list", big("union"), ROW("<munder>" + MO("\u22c3") + MI("L") + "</munder>", MI("S"))],
        ["intersection over a list", big("intersect"), ROW("<munder>" + MO("\u22c2") + MI("L") + "</munder>", MI("S"))]
    ]);
});

suite.test("4.3.5.8", "vector is a column or a row between parentheses", (runner) => {
    const sum = ROW(MI("x"), MO("+"), MI("y"));
    probe.compare(runner, [["the example", "<vector>" + APPLY("<plus/>", X, Y) + CN("3") + CN("7") + "</vector>",
        PAREN(TABLE([sum], [MN("3")], [MN("7")])), PAREN(sum, MO(","), MN("3"), MO(","), MN("7"))]]);
});

suite.test("4.3.5.8", "matrix is a table, or a rule for its entries", (runner) => {
    const entry = "<msub>" + MI("m") + ROW(MI("i"), MO(","), MI("j")) + "</msub>";
    const inside = (name, low, high) => APPLY("<in/>", CI(name), "<interval>" + CI(low) + CI(high) + "</interval>");
    const range = (name, low, high) => ROW(MI(name), MO("\u2208"), ROW(MO("["), MI(low), MO(","), MI(high), MO("]")));
    probe.compare(runner, [
        ["entries", MATRIX([CN("0"), CN("1")], [X, Y]), PAREN(TABLE([MN("0"), MN("1")], [MI("x"), MI("y")]))],
        ["a rule", "<matrix>" + BVAR(CI("i", "integer")) + BVAR(CI("j", "integer")) + "<condition>" + APPLY("<and/>", inside("i", "1", "5"), inside("j", "5", "9"))
            + "</condition>" + APPLY("<power/>", CI("i"), CI("j")) + "</matrix>",
        ROW(MO("["), entry, MO("|"), ROW(entry, MO("="), "<msup>" + MI("i") + MI("j") + "</msup>"), MO(";"),
            ROW(range("i", "1", "5"), MO("\u2227"), range("j", "5", "9")), MO("]"))]
    ]);
});

suite.test("4.3.5.9", "set and list, with their elements or with a condition", (runner) => {
    const names = ["a", "b", "c"];
    const listed = names.map(MI).join(MO(","));
    const under = ROW(MI("x"), MO("&lt;"), MN("5"));
    const condition = (content) => "<condition>" + content + "</condition>";
    const less = APPLY("<lt/>", X, CN("5"));
    probe.compare(runner, [
        ["set", "<set>" + names.map((name) => CI(name)).join("") + "</set>", ROW(MO("{"), listed, MO("}"))],
        ["list", "<list>" + names.map((name) => CI(name)).join("") + "</list>", PAREN(listed)],
        ["set with a condition", "<set>" + BVAR(X) + condition(less) + X + "</set>", ROW(MO("{"), MI("x"), MO("|"), under, MO("}"))],
        ["list with a condition", "<list order=\"numeric\">" + BVAR(X) + condition(less) + "</list>", PAREN(MI("x"), MO("|"), under)],
        ["set of sets", "<set>" + BVAR(CI("S", "set")) + condition(APPLY("<in/>", CI("S"), CI("T", "list"))) + CI("S") + "</set>",
            ROW(MO("{"), MI("S"), MO("|"), ROW(MI("S"), MO("\u2208"), MI("T")), MO("}"))],
        ["two conditions", "<set>" + BVAR(CI(" x ")) + condition(APPLY("<and/>", less, APPLY("<in/>", X, "<naturalnumbers/>"))) + X + "</set>",
            ROW(MO("{"), MI("x"), MO("|"), ROW(PAREN(MI("x"), MO("&lt;"), MN("5")), MO("\u2227"), ROW(MI("x"), MO("\u2208"), "<mi mathvariant=\"double-struck\">N</mi>")), MO("}"))]
    ]);
});
