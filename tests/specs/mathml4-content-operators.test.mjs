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

const suite = new SpecSuite("mathml4-content-operators");
const probe = new ContentProbe();

const CI = (text, type) => "<ci" + (type === undefined ? "" : " type=\"" + type + "\"") + ">" + text + "</ci>";
const CN = (text, attributes = "") => "<cn" + attributes + ">" + text + "</cn>";
const APPLY = (name, ...parts) => "<apply>" + (name.startsWith("<") ? name : "<" + name + "/>") + parts.join("") + "</apply>";
const BVAR = (...parts) => "<bvar>" + parts.join("") + "</bvar>";
const CONDITION = (content) => "<condition>" + content + "</condition>";
const RATIONAL = (top, bottom) => CN(top + "<sep/>" + bottom, " type=\"rational\"");
const MI = (text) => "<mi>" + text + "</mi>";
const MN = (text) => "<mn>" + text + "</mn>";
const MO = (text) => "<mo>" + text + "</mo>";
const ROW = (...parts) => "<mrow>" + parts.join("") + "</mrow>";
const SUP = (base, script) => "<msup>" + base + script + "</msup>";
const PAREN = (...parts) => ROW(MO("("), ...parts, MO(")"));
const BRACES = (...parts) => ROW(MO("{"), ...parts, MO("}"));
const CALL = (name, ...args) => ROW(name, MO("\u2061"), PAREN(args.join(MO(","))));
const NAMED = (name, argument) => ROW(MI(name), MO("\u2061"), argument);
const TIMES = (...parts) => ROW(parts.join(MO("\u2062")));
const COLUMN = (...cells) => PAREN("<mtable>" + cells.map((cell) => "<mtr><mtd>" + cell + "</mtd></mtr>").join("") + "</mtable>");
const DOUBLE = (letter) => "<mi mathvariant=\"double-struck\">" + letter + "</mi>";
const FRACTION = (top, bottom) => "<mfrac>" + top + bottom + "</mfrac>";
const DEGREE = (content) => "<degree>" + content + "</degree>";
const [A, B, X, Y] =["a", "b", "x", "y"].map((name) => CI(name));
const [SA, SB, SC] = ["A", "B", "C"].map((name) => CI(name, "set"));

suite.test("4.3.5.10", "eq, gt, lt, geq and leq, with chains of relations", (runner) => {
    const fraction = (top, bottom) => ROW(MN(top), MO("/"), MN(bottom));
    probe.compare(runner, [
        ["eq", APPLY("eq", X, RATIONAL("2", "4"), RATIONAL("1", "2")), ROW(MI("x"), MO("="), fraction("2", "4"), MO("="), fraction("1", "2"))],
        ["gt", APPLY("gt", X, Y), ROW(MI("x"), MO("&gt;"), MI("y"))],
        ["lt", APPLY("lt", Y, X), ROW(MI("y"), MO("&lt;"), MI("x"))],
        ["geq", APPLY("geq", CN("4"), CN("3"), CN("3")), ROW(MN("4"), MO("\u2265"), MN("3"), MO("\u2265"), MN("3"))],
        ["leq", APPLY("leq", CN("3"), CN("3"), CN("4")), ROW(MN("3"), MO("\u2264"), MN("3"), MO("\u2264"), MN("4"))]
    ]);
});

suite.test("4.3.5.11", "subset and prsubset", (runner) => {
    probe.compare(runner, [
        ["subset", APPLY("subset", SA, SB), ROW(MI("A"), MO("\u2286"), MI("B"))],
        ["prsubset", APPLY("prsubset", SA, SB, SC), ROW(MI("A"), MO("\u2282"), MI("B"), MO("\u2282"), MI("C"))]
    ]);
});

suite.test("4.3.5.12", "min and max, with arguments or with a condition", (runner) => {
    const unit = "<interval>" + CN("0") + CN("1") + "</interval>";
    const range = ROW(MO("["), MN("0"), MO(","), MN("1"), MO("]"));
    const cube = SUP(MI("y"), MN("3"));
    probe.compare(runner, [
        ["min", APPLY("min", A, B), ROW(MI("min"), BRACES(MI("a"), MO(","), MI("b")))],
        ["max", APPLY("max", CN("2"), CN("3"), CN("5")), ROW(MI("max"), BRACES(MN("2"), MO(","), MN("3"), MO(","), MN("5")))],
        ["min with a condition", APPLY("min", BVAR(X), CONDITION(APPLY("notin", X, SB)), APPLY("power", X, CN("2"))),
            ROW(MI("min"), BRACES(SUP(MI("x"), MN("2")), MO("|"), ROW(MI("x"), MO("\u2209"), MI("B"))))],
        // The sample has the variable and the power in each other's place, unlike that of min.
        ["max with a condition", APPLY("max", BVAR(Y), CONDITION(APPLY("in", Y, unit)), APPLY("power", Y, CN("3"))),
            ROW(MI("max"), BRACES(cube, MO("|"), ROW(MI("y"), MO("\u2208"), range))), ROW(MI("max"), BRACES(MI("y"), MO("|"), ROW(cube, MO("\u2208"), range)))]
    ]);
});

suite.test("4.3.5.13", "mean, median, mode, sdev and variance", (runner) => {
    const numbers = (...list) => [list.map((number) => CN(number)).join(""), list.map(MN).join(MO(","))];
    const [five, fiveShown] = numbers("3", "4", "3", "7", "4");
    const [four, fourShown] = numbers("3", "4", "2", "2");
    const random = CI("X", "discrete_random_variable");
    const square = SUP(MO("\u03c3"), MN("2"));
    probe.compare(runner, [
        ["mean of numbers", APPLY("mean", five), ROW(MO("\u27e8"), fiveShown, MO("\u27e9"))],
        ["mean of a variable", APPLY("mean", CI("X")), ROW(MO("\u27e8"), MI("X"), MO("\u27e9")), "<mover>" + MI("X") + MO("\u00af") + "</mover>"],
        ["sdev of numbers", APPLY("sdev", four), CALL(MO("\u03c3"), fourShown)],
        ["sdev of a variable", APPLY("sdev", random), CALL(MO("\u03c3"), MI("X"))],
        ["variance of numbers", APPLY("variance", four), CALL(square, fourShown)],
        ["variance of a variable", APPLY("variance", random), CALL(square, MI("X"))],
        // There is no sample for these two: they are functions with a name, as gcd and lcm.
        ["median", APPLY("median", A, B), CALL(MI("median"), MI("a"), MI("b"))],
        ["mode", APPLY("mode", A, B), CALL(MI("mode"), MI("a"), MI("b"))]
    ]);
});

suite.test("4.3.6.1", "quotient, divide, minus, power, rem and root", (runner) => {
    probe.compare(runner, [
        ["quotient", APPLY("quotient", A, B), ROW(MO("\u230a"), MI("a"), MO("/"), MI("b"), MO("\u230b"))],
        ["divide", APPLY("divide", A, B), ROW(MI("a"), MO("/"), MI("b"))],
        ["minus", APPLY("minus", X, Y), ROW(MI("x"), MO("\u2212"), MI("y"))],
        ["power", APPLY("power", X, CN("3")), SUP(MI("x"), MN("3"))],
        ["rem", APPLY("rem", CI(" a "), CI(" b ")), ROW(MI("a"), MO("mod"), MI("b"))],
        ["root with a degree", APPLY("root", "<degree>" + CI("n", "integer") + "</degree>", A), "<mroot>" + MI("a") + MI("n") + "</mroot>"],
        ["root without a degree", APPLY("root", A), "<msqrt>" + MI("a") + "</msqrt>"]
    ]);
});

suite.test("4.3.6.2", "implies and equivalent", (runner) => {
    const not = (content) => ROW(MO("\u00ac"), content);
    probe.compare(runner, [
        ["implies", APPLY("implies", CI("A"), CI("B")), ROW(MI("A"), MO("\u21d2"), MI("B"))],
        ["equivalent", APPLY("equivalent", A, APPLY("not", APPLY("not", A))), ROW(MI("a"), MO("\u2261"), not(not(MI("a"))))]
    ]);
});

suite.test("4.3.6.3", "neq, approx, factorof and tendsto", (runner) => {
    const both = (name) => APPLY(CI(name, "function"), X, Y);
    const shown = (name) => CALL(MI(name), MI("x"), MI("y"));
    const square = (name) => APPLY("power", CI(name), CN("2"));
    probe.compare(runner, [
        ["neq", APPLY("neq", CN("3"), CN("4")), ROW(MN("3"), MO("\u2260"), MN("4"))],
        ["approx", APPLY("approx", "<pi/>", RATIONAL("22", "7")), ROW(MI("\u03c0"), MO("\u2243"), ROW(MN("22"), MO("/"), MN("7")))],
        ["factorof", APPLY("factorof", A, B), ROW(MI("a"), MO("|"), MI("b"))],
        ["tendsto from above", APPLY("<tendsto type=\"above\"/>", square("x"), square("a")),
            ROW(SUP(MI("x"), MN("2")), MO("\u2192"), SUP(SUP(MI("a"), MN("2")), MO("+")))],
        ["tendsto between vectors", APPLY("tendsto", "<vector>" + X + Y + "</vector>", "<vector>" + both("f") + both("g") + "</vector>"),
            COLUMN(MI("x"), MI("y")) + MO("\u2192") + COLUMN(shown("f"), shown("g"))]
    ]);
});

suite.test("4.3.6.4", "vectorproduct, scalarproduct and outerproduct", (runner) => {
    const [first, second] = [CI(" A ", "vector"), CI(" B ", "vector")];
    const theta = CI("\u03b8");
    const plain = (sign, name, ...more) => ROW(ROW(MI("A"), MO(sign), MI("B")), MO("="), TIMES(MI("a"), MI("b"), NAMED(name, MI("\u03b8")), ...more));
    probe.compare(runner, [
        ["vectorproduct", APPLY("eq", APPLY("vectorproduct", first, second), APPLY("times", A, B, APPLY("sin", theta), CI(" N ", "vector"))), plain("\u00d7", "sin", MI("N"))],
        ["scalarproduct", APPLY("eq", APPLY("scalarproduct", first, second), APPLY("times", A, B, APPLY("cos", theta))), plain(".", "cos")],
        ["outerproduct", APPLY("outerproduct", first, second), ROW(MI("A"), MO("\u2297"), MI("B"))]
    ]);
});

suite.test("4.3.6.5", "in, notin, notsubset, notprsubset and setdiff", (runner) => {
    const signs = { notsubset: "\u2288", notprsubset: "\u2284", setdiff: "\u2216" };
    probe.compare(runner, [
        ["in", APPLY("in", A, SA), ROW(MI("a"), MO("\u2208"), MI("A"))],
        ["notin", APPLY("notin", A, SA), ROW(MI("a"), MO("\u2209"), MI("A"))],
        ...Object.entries(signs).map(([name, sign]) => [name, APPLY(name, SA, SB), ROW(MI("A"), MO(sign), MI("B"))])
    ]);
});

suite.test("4.3.7.1", "not", (runner) => {
    probe.compare(runner, [["the example", APPLY("not", A), ROW(MO("\u00ac"), MI("a"))]]);
});

suite.test("4.3.7.2", "the arithmetic operators of one argument", (runner) => {
    const complex = (unit) => APPLY("plus", X, APPLY("times", unit, Y));
    const shown = (unit) => ROW(MI("x"), MO("+"), TIMES(unit, MI("y")));
    const imaginary = complex("<imaginaryi/>");
    probe.compare(runner, [
        ["factorial", APPLY("factorial", CI("n")), ROW(MI("n"), MO("!"))],
        ["abs", APPLY("abs", X), ROW(MO("|"), MI("x"), MO("|"))],
        ["conjugate", APPLY("conjugate", complex(CN("\u2148"))), "<mover>" + shown(MN("\u2148")) + MO("\u00af") + "</mover>"],
        ["arg", APPLY("arg", imaginary), CALL(MI("arg"), shown(MI("i")))],
        ["real", APPLY("real", imaginary), CALL(MO("\u211b"), shown(MI("i")))],
        ["imaginary", APPLY("imaginary", imaginary), CALL(MO("\u2111"), shown(MI("i")))],
        ["floor", APPLY("floor", A), ROW(MO("\u230a"), MI("a"), MO("\u230b"))],
        ["ceiling", APPLY("ceiling", A), ROW(MO("\u2308"), MI("a"), MO("\u2309"))],
        ["exp", APPLY("exp", X), SUP(MI("e"), MI("x"))],
        ["minus", APPLY("minus", CN("3")), ROW(MO("\u2212"), MN("3"))]
    ]);
});

suite.test("4.3.7.3", "determinant and transpose", (runner) => {
    const matrix = CI("A", "matrix");
    probe.compare(runner, [["determinant", APPLY("determinant", matrix), NAMED("det", MI("A"))], ["transpose", APPLY("transpose", matrix), SUP(MI("A"), MI("T"))]]);
});

suite.test("4.3.7.4", "inverse, ident, domain, codomain, image and ln", (runner) => {
    const f = CI("f", "function");
    const inverse = (name) => SUP(MI(name), PAREN(MN("-1")));
    probe.compare(runner, [
        ["inverse", APPLY("inverse", CI("f")), inverse("f")],
        ["inverse applied", "<apply>" + APPLY("inverse", CI("A", "matrix")) + A + "</apply>", CALL(inverse("A"), MI("a"))],
        ["ident", APPLY("eq", APPLY("compose", f, APPLY("inverse", f)), "<ident/>"), ROW(ROW(MI("f"), MO("\u2218"), inverse("f")), MO("="), MI("id"))],
        ["domain", APPLY("eq", APPLY("domain", CI("f")), "<reals/>"), ROW(CALL(MI("domain"), MI("f")), MO("="), DOUBLE("R"))],
        ["codomain", APPLY("eq", APPLY("codomain", CI("f")), "<rationals/>"), ROW(CALL(MI("codomain"), MI("f")), MO("="), DOUBLE("Q"))],
        ["image", APPLY("eq", APPLY("image", "<sin/>"), "<interval>" + CN("-1") + CN(" 1") + "</interval>"),
            ROW(CALL(MI("image"), MI("sin")), MO("="), ROW(MO("["), MN("-1"), MO(","), MN("1"), MO("]")))],
        ["ln", APPLY("ln", A), NAMED("ln", MI("a"))]
    ]);
});

suite.test("4.3.7.5", "card", (runner) => {
    probe.compare(runner, [["the example", APPLY("eq", APPLY("card", CI("A")), CN("5")), ROW(ROW(MO("|"), MI("A"), MO("|")), MO("="), MN("5"))]]);
});

suite.test("4.3.7.6", "trigonometric and hyperbolic functions and their inverses", (runner) => {
    const names = ["sin", "cos", "tan", "sec", "csc", "cot", "sinh", "cosh", "tanh", "sech", "csch", "coth"];
    const sum = APPLY("plus", APPLY("cos", X), APPLY("power", X, CN("3")));
    probe.compare(runner, [
        ...names.map((name) => [name, APPLY(name, X), NAMED(name, MI("x"))]),
        ...names.map((name) => ["arc" + name, APPLY("arc" + name, X), NAMED("arc" + name, MI("x")),
            ROW(SUP(MI(name), ROW(MO("-"), MN("1"))), MO("\u2061"), MI("x"))]),
        ["a sum as argument", APPLY("sin", sum), CALL(MI("sin"), NAMED("cos", MI("x")) + MO("+") + SUP(MI("x"), MN("3")))]
    ]);
});

suite.test("4.3.7.7", "divergence, grad, curl and laplacian", (runner) => {
    const nabla = MO("\u2207");
    const field = CI("E", "vector");
    probe.compare(runner, [
        ["divergence", APPLY("divergence", A), CALL(MI("div"), MI("a")), ROW(nabla, MO("\u22c5"), MI("a"))],
        ["divergence of a vector", APPLY("divergence", field), CALL(MI("div"), MI("E")), ROW(nabla, MO("\u22c5"), MI("E"))],
        ["grad", APPLY("grad", CI("f", "function")), CALL(MI("grad"), MI("f")), CALL(nabla, MI("f"))],
        ["curl", APPLY("curl", A), CALL(MI("curl"), MI("a")), ROW(nabla, MO("\u00d7"), MI("a"))],
        ["laplacian", APPLY("laplacian", field), CALL(SUP(nabla, MN("2")), MI("E"))]
    ]);
});

suite.test("4.3.7.7", "vector calculus with coordinate names as bound variables", (runner) => {
    const Z = CI("z");
    const bound = [X, Y, Z].map((name) => BVAR(name)).join("");
    const plus = (first, second) => APPLY("plus", CI(first), CI(second));
    const cell = (name, first, second) => MI(name) + MO("\u21a6") + ROW(MI(first), MO("+"), MI(second));
    const mapped = (body) => PAREN(PAREN(["x", "y", "z"].map(MI).join(MO(","))), MO("\u21a6"), body);
    probe.compare(runner, [
        ["divergence", APPLY("divergence", bound, "<vector>" + plus("x", "y") + plus("x", "z") + plus("z", "y") + "</vector>"),
            ROW(MI("div"), MO("\u2061"), COLUMN(cell("x", "x", "y"), cell("y", "x", "z"), cell("z", "z", "y")))],
        ["grad", APPLY("grad", bound, APPLY("times", X, Y, Z)), ROW(MI("grad"), MO("\u2061"), mapped(TIMES(MI("x"), MI("y"), MI("z"))))],
        ["laplacian", APPLY("laplacian", bound, APPLY(CI("f"), X, Y)), ROW(SUP(MO("\u2207"), MN("2")), MO("\u2061"), mapped(CALL(MI("f"), MI("x"), MI("y"))))]
    ]);
});

suite.test("4.3.7.8", "moment with degree and momentabout", (runner) => {
    const numbers = ["6", "4", "2", "2", "5"];
    const moment = (about, ...data) => APPLY("moment", "<degree>" + CN("3") + "</degree>", "<momentabout>" + about + "</momentabout>", ...data);
    const shown = (data, about) => "<msub>" + ROW(MO("\u27e8"), SUP(data, MN("3")), MO("\u27e9")) + MI(about) + "</msub>";
    probe.compare(runner, [
        ["numbers about their mean", moment("<mean/>", ...numbers.map((number) => CN(number))), shown(PAREN(numbers.map(MN).join(MO(","))), "mean")],
        ["a variable about a point", moment(CI("p"), CI("X")), shown(MI("X"), "p")]
    ]);
});

suite.test("4.3.7.9", "log with and without logbase", (runner) => {
    probe.compare(runner, [
        ["logbase", APPLY("log", "<logbase>" + CN("3") + "</logbase>", X), ROW("<msub>" + MI("log") + MN("3") + "</msub>", MO("\u2061"), MI("x"))],
        ["no logbase", APPLY("log", X), NAMED("log", MI("x"))]
    ]);
});

suite.test("4.3.8.1", "int of a function and of an expression", (runner) => {
    // The samples have the sign in mi; as an operator, in mo, it is the same sign with its display size.
    const both = (formula) => [MI("\u222b"), MO("\u222b")].map(formula);
    const limits = "<lowlimit>" + CN("0") + "</lowlimit><uplimit>" + CN("1") + "</uplimit>";
    probe.compare(runner, [
        ["indefinite", APPLY("eq", APPLY("int", "<sin/>"), "<cos/>"), ...both((sign) => ROW(ROW(sign, MI("sin")), MO("="), MI("cos")))],
        ["over an interval", APPLY("int", "<interval>" + A + B + "</interval>", "<cos/>"), ...both((sign) => ROW("<msubsup>" + sign + MI("a") + MI("b") + "</msubsup>", MI("cos")))],
        ["with limits", APPLY("int", BVAR(X), limits, APPLY("power", X, CN("2"))),
            ...both((sign) => ROW("<msubsup>" + sign + MN("0") + MN("1") + "</msubsup>", SUP(MI("x"), MN("2")), MI("d"), MI("x")))]
    ]);
});

suite.test("4.3.8.2", "diff of a function, of an expression and of a higher order", (runner) => {
    const d = MI("d");
    probe.compare(runner, [
        ["a function", APPLY("diff", CI("f")), SUP(MI("f"), MO("\u2032"))],
        ["an expression", APPLY("eq", APPLY("diff", BVAR(X), APPLY("sin", X)), APPLY("cos", X)),
            ROW(FRACTION(ROW(d, NAMED("sin", MI("x"))), ROW(d, MI("x"))), MO("="), NAMED("cos", MI("x")))],
        ["a second derivative", APPLY("diff", BVAR(X, DEGREE(CN("2"))), APPLY("power", X, CN("4"))),
            FRACTION(ROW(SUP(d, MN("2")), SUP(MI("x"), MN("4"))), ROW(d, SUP(MI("x"), MN("2"))))]
    ]);
});

suite.test("4.3.8.3", "partialdiff with a list of positions and with bound variables", (runner) => {
    const d = MO("\u2202");
    const names = ["x", "y", "z"];
    const list = "<list>" + CN("1") + CN("1") + CN("3") + "</list>";
    const f = CI("f", "function");
    const lambda = "<lambda>" + names.map((name) => BVAR(CI(name))).join("") + APPLY(CI("f"), ...names.map((name) => CI(name))) + "</lambda>";
    const pair = CALL(MI("f"), MI("x"), MI("y"));
    probe.compare(runner, [
        ["a function", APPLY("partialdiff", list, f), ROW("<msub>" + MI("D") + ROW(MN("1"), MO(","), MN("1"), MO(","), MN("3")) + "</msub>", MI("f"))],
        ["a lambda", APPLY("partialdiff", list, lambda), FRACTION(ROW(SUP(d, MN("3")), CALL(MI("f"), ...names.map(MI))), ROW(ROW(d, SUP(MI("x"), MN("2"))), ROW(d, MI("z"))))],
        ["two variables", APPLY("partialdiff", BVAR(X), BVAR(Y), APPLY(f, X, Y)), FRACTION(ROW(SUP(d, MN("2")), pair), ROW(ROW(d, MI("x")), ROW(d, MI("y"))))],
        ["with degrees", APPLY("partialdiff", BVAR(X, DEGREE(CI("m"))), BVAR(Y, DEGREE(CI("n"))), DEGREE(CI("k")), APPLY(f, X, Y)),
            FRACTION(ROW(SUP(d, MI("k")), pair), ROW(ROW(d, SUP(MI("x"), MI("m"))), ROW(d, SUP(MI("y"), MI("n")))))]
    ]);
});

suite.test("4.3.9.1", "the arithmetic constants", (runner) => {
    const P = CI("P", "boolean");
    probe.compare(runner, [
        ["exponentiale", APPLY("eq", APPLY("ln", "<exponentiale/>"), CN("1")), ROW(NAMED("ln", MI("e")), MO("="), MN("1"))],
        ["imaginaryi", APPLY("eq", APPLY("power", "<imaginaryi/>", CN("2")), CN("-1")), ROW(SUP(MI("i"), MN("2")), MO("="), MN("-1"))],
        ["notanumber", APPLY("eq", APPLY("divide", CN("0"), CN("0")), "<notanumber/>"), ROW(ROW(MN("0"), MO("/"), MN("0")), MO("="), MI("NaN"))],
        ["true", APPLY("eq", APPLY("or", "<true/>", P), "<true/>"), ROW(ROW(MI("true"), MO("\u2228"), MI("P")), MO("="), MI("true"))],
        ["false", APPLY("eq", APPLY("and", "<false/>", P), "<false/>"), ROW(ROW(MI("false"), MO("\u2227"), MI("P")), MO("="), MI("false"))],
        ["pi", "<pi/>", MI("\u03c0")],
        ["eulergamma", APPLY("approx", "<eulergamma/>", CN("0.5772156649")), ROW(MI("\u03b3"), MO("\u2243"), MN("0.5772156649"))],
        ["infinity", "<infinity/>", MI("\u221e")]
    ]);
});

suite.test("4.3.9.2", "the constants of set theory", (runner) => {
    const typed = (type, text) => CN(text, " type=\"" + type + "\"");
    const member = (title, number, shown, letter) => [title, APPLY("in", number, "<" + title + "/>"), ROW(shown, MO("\u2208"), DOUBLE(letter))];
    probe.compare(runner, [
        member("integers", typed("integer", "42"), MN("42"), "Z"),
        member("reals", typed("real", "44.997"), MN("44.997"), "R"),
        member("rationals", RATIONAL("22", "7"), ROW(MN("22"), MO("/"), MN("7")), "Q"),
        member("naturalnumbers", typed("integer", "1729"), MN("1729"), "N"),
        member("complexes", typed("complex-cartesian", "17<sep/>29"), ROW(MN("17"), MO("+"), MN("29"), MO("\u2062"), MI("i")), "C"),
        member("primes", typed("integer", "17"), MN("17"), "P"),
        ["emptyset", APPLY("neq", "<integers/>", "<emptyset/>"), ROW(DOUBLE("Z"), MO("\u2260"), MI("\u2205"))]
    ]);
});

suite.test("4.3.10.1", "forall and exists, without and with a domain", (runner) => {
    const zero = (content) => ROW(content, MO("="), MN("0"));
    const call = APPLY("eq", APPLY(CI("f"), X), CN("0"));
    const shown = (sign, ...body) => ROW(MO(sign), MI("x"), MO("."), PAREN(...body));
    probe.compare(runner, [
        ["forall", "<bind><forall/>" + BVAR(X) + APPLY("eq", APPLY("minus", X, X), CN("0")) + "</bind>", shown("\u2200", zero(ROW(MI("x"), MO("\u2212"), MI("x"))))],
        ["exists", "<bind><exists/>" + BVAR(X) + call + "</bind>", shown("\u2203", zero(CALL(MI("f"), MI("x"))))],
        ["exists in a domain", APPLY("exists", BVAR(X), "<domainofapplication><integers/></domainofapplication>", call),
            shown("\u2203", ROW(MI("x"), MO("\u2208"), DOUBLE("Z")), MO("\u2227"), zero(CALL(MI("f"), MI("x"))))]
    ]);
});

suite.test("4.3.10.2", "lambda", (runner) => {
    const body = CALL(MI("sin"), MI("x") + MO("+") + MN("1"));
    probe.compare(runner, [["the example", "<lambda>" + BVAR(X) + APPLY("sin", APPLY("plus", X, CN("1"))) + "</lambda>",
        ROW(MI("\u03bb"), MI("x"), MO("."), PAREN(body)), ROW(MI("x"), MO("\u21a6"), body)]]);
});

suite.test("4.3.10.3", "interval with each closure, closed when there is none", (runner) => {
    const interval = (closure, low = CN("0")) => "<interval" + (closure === "" ? "" : " closure=\"" + closure + "\"") + ">" + low + CN("1") + "</interval>";
    const shown = (open, close, low = MN("0")) => ROW(MO(open), low, MO(","), MN("1"), MO(close));
    probe.compare(runner, [
        ["open", interval("open", X), shown("(", ")", MI("x"))],
        ["closed", interval("closed"), shown("[", "]")],
        ["open-closed", interval("open-closed"), shown("(", "]")],
        ["closed-open", interval("closed-open"), shown("[", ")")],
        ["no closure", interval(""), shown("[", "]")]
    ]);
});

suite.test("4.3.10.4", "limit with lowlimit or with a condition", (runner) => {
    const limit = (qualifier) => APPLY("limit", BVAR(X), qualifier, APPLY("sin", X));
    const shown = (point) => ROW("<munder>" + MI("lim") + ROW(MI("x"), MO("\u2192"), point) + "</munder>", NAMED("sin", MI("x")));
    probe.compare(runner, [
        ["lowlimit", limit("<lowlimit>" + CN("0") + "</lowlimit>"), shown(MN("0"))],
        ["a condition", limit(CONDITION(APPLY("tendsto", X, CN("0")))), shown(MN("0"))],
        ["from above", limit(CONDITION(APPLY("<tendsto type=\"above\"/>", X, A))), shown(SUP(MI("a"), MO("+")))]
    ]);
});

suite.test("4.3.10.5", "piecewise", (runner) => {
    const piece = (value, relation) => "<piece>" + value + APPLY(relation, X, CN("0")) + "</piece>";
    const row = (value, sign) => "<mtr><mtd>" + value + "</mtd><mtd columnalign=\"left\"><mtext>\u00a0 if \u00a0</mtext></mtd><mtd>" + ROW(MI("x"), MO(sign), MN("0")) + "</mtd></mtr>";
    probe.compare(runner, [["the example", "<piecewise>" + piece(APPLY("minus", X), "lt") + piece(CN("0"), "eq") + piece(X, "gt") + "</piecewise>",
        ROW(MO("{"), "<mtable>" + row(ROW(MO("\u2212"), MI("x")), "&lt;") + row(MN("0"), "=") + row(MI("x"), "&gt;") + "</mtable>")]]);
});

suite.test("4.3.10.5", "the value of otherwise has a row of its own", (runner) => {
    const [signs] = probe.pages(runner, ["<piecewise><piece>" + CN("3") + APPLY("lt", X, CN("0")) + "</piece><otherwise>" + CN("7") + "</otherwise></piecewise>"]);
    const [three, seven] = ["3", "7"].map((digit) => signs.find((sign) => sign.text === digit));
    assert.ok(three !== undefined && seven !== undefined, "both values are drawn");
    assert.ok(Math.abs(three.x - seven.x) < 1, "the values are in one column");
    assert.ok(Math.abs(three.y - seven.y) > 20, "and in different rows");
});

const SYMBOL = (name, dictionary) => "<csymbol cd=\"" + dictionary + "\">" + name + "</csymbol>";

suite.test(["E.3", "F.8"], "each operator is drawn as the symbol that the table gives for it", (runner) => {
    // The elements of each dictionary, with the name of the symbol after a colon when it is another one.
    const one = {
        arith1: "minus:unary_minus abs", integer1: "factorial", logic1: "not", complex1: "conjugate arg:argument real imaginary", rounding1: "floor ceiling", minmax1: "max min",
        linalg1: "determinant transpose", fns1: "inverse domain codomain:range image", set1: "card:size", veccalc1: "divergence grad curl laplacian:Laplacian",
        transc1: "exp ln sin cos tan sec csc cot arcsin arccos arctan arcsec arccsc arccot sinh cosh tanh sech csch coth arcsinh arccosh arctanh arcsech arccsch arccoth"
    };
    const two = {
        arith1: "plus times gcd lcm divide minus power", fns1: "compose:left_compose", logic1: "and or xor implies equivalent", integer1: "quotient rem:remainder factorof",
        set1: "union intersect cartesianproduct:cartesian_product subset prsubset in notin notsubset notprsubset setdiff", relation1: "eq gt lt geq leq neq approx",
        s_data1: "mean median mode sdev variance", linalg1: "vectorproduct scalarproduct outerproduct"
    };
    const examples = (table, ...operands) => Object.entries(table).flatMap(([dictionary, names]) => names.split(" ").map((item) => {
        const [element, name = element] = item.split(":");
        return [element + " with " + operands.length, APPLY(SYMBOL(name, dictionary), ...operands), APPLY(element, ...operands)];
    }));
    probe.compare(runner, [...examples(one, X), ...examples(two, X, Y)]);
});

suite.test(["E.3", "F.8"], "each constant is drawn as the symbol that the table gives for it", (runner) => {
    const table = { nums1: "exponentiale:e imaginaryi:i notanumber:NaN pi:pi eulergamma:gamma infinity:infinity", logic1: "true:true false:false",
        setname1: "integers:Z reals:R rationals:Q naturalnumbers:N complexes:C primes:P", set1: "emptyset:emptyset", fns1: "ident:identity" };
    probe.compare(runner, Object.entries(table).flatMap(([dictionary, names]) => names.split(" ").map((item) => {
        const [element, name] = item.split(":");
        return [element, SYMBOL(name, dictionary), "<" + element + "/>"];
    })));
});

suite.test("F.7.1", "numbers with presentation markup, and the constants of the table", (runner) => {
    const constant = (text, ...others) => ["U+" + text.codePointAt(0).toString(16), CN(text, " type=\"constant\""), MN(text), MI(text), ...others.map(MI)];
    probe.compare(runner, [
        ["a rational number", CN(MI("P") + "<sep/>" + MI("Q"), " type=\"rational\""), ROW(MI("P"), MO("/"), MI("Q"))],
        constant("\u03c0"), constant("\u2147", "e"), constant("\u2148", "i"), constant("\u03b3"), constant("\u221e")
    ]);
});
