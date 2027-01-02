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

import { Expect } from "../support/Expect.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class Functions {
    page(runner, rules, value, css = "", xml = "<r><p/></r>") {
        return runner.render({
            xml: xml, css: rules + " p { display: block; height: 10px; background: red; width: " + value + " } " + css
        }).page();
    }

    width(runner, rules, value, css = "") {
        // An invalid width computes to auto, so the block then fills the 400px page.
        return this.page(runner, rules, value, css).box("#ff0000").width;
    }
}

const suite = new SpecSuite("css-mixins-1");
const functions = new Functions();

suite.test("@function", "defines a function with parameters", (runner) => {
    const double = "@function --double(--v <length>) returns <length> { result: calc(var(--v) * 2) }";
    Expect.near(functions.width(runner, double, "--double(20px)"), 40, "argument");
    Expect.near(functions.width(runner, double, "--double(--double(20px))"), 80, "nested call");
    Expect.near(functions.width(runner, double, "--double(1em)"), 40, "typed argument is computed by the caller");
    Expect.near(functions.width(runner, double, "--double(red)"), 400, "wrong argument type");
    Expect.near(functions.width(runner, double, "--double()"), 400, "missing argument");
    Expect.near(functions.width(runner, double, "--unknown(20px)"), 400, "unknown function");
    const fallback = "@function --f(--a, --b: 30px) { result: calc(var(--a) + var(--b)) }";
    Expect.near(functions.width(runner, fallback, "--f(10px)"), 40, "default value");
    Expect.near(functions.width(runner, fallback, "--f(10px, 50px)"), 60, "default replaced");
    const later = "@function --f() { result: 40px } @function --f() { result: 60px }";
    Expect.near(functions.width(runner, later, "--f()"), 60, "the last definition wins");
});

suite.test("@function", "has its own scope of custom properties", (runner) => {
    const local = "@function --f() { --x: 30px; result: var(--x) }";
    Expect.near(functions.width(runner, local, "--f()", "p { --x: 90px }"), 30, "local");
    const outer = "@function --f() { result: var(--x) }";
    Expect.near(functions.width(runner, outer, "--f()", "p { --x: 90px }"), 90, "sees the caller");
    const cycle = "@function --f() { result: --f() }";
    Expect.near(functions.width(runner, cycle, "--f()"), 400, "cycle");
    const media = "@function --f() { result: 30px; @media print { result: 50px } @media screen { result: 90px } }";
    Expect.near(functions.width(runner, media, "--f()"), 50, "conditional rules");
});

suite.test("@function", "checks its parameter list and arguments", (runner) => {
    const double = "@function --double(--v <length>) { result: calc(var(--v) * 2) }";
    Expect.near(functions.width(runner, double, "--double(20px, 30px)"), 400, "too many arguments");
    const typed = "@function --f(--a <length>: 30px) { result: var(--a) }";
    Expect.near(functions.width(runner, typed, "--f(red)"), 30, "a wrong argument takes the default");
    const union = "@function --f(--a type(<number> | <percentage>)) returns <length> { result: calc(var(--a) * 1px) }";
    Expect.near(functions.width(runner, union, "--f(70)"), 70, "a combined type");
    const repeated = "@function --f(--a, --a) { result: 30px }";
    Expect.near(functions.width(runner, repeated, "--f(1px, 2px)"), 400, "a repeated name");
    const list = "@function --f(--list, --x) { result: calc(max(var(--list)) + var(--x)) }";
    Expect.near(functions.width(runner, list, "--f({ 1px, 70px, 2px }, 3px)"), 73, "braces keep commas in one argument");
    const layered = "@layer low, high; @layer high { @function --f() { result: 30px } } @layer low { @function --f() { result: 50px } }";
    Expect.near(functions.width(runner, layered, "--f()"), 30, "the stronger layer wins");
});

suite.test("@function", "resolves local variables, then parameters, then the caller's properties", (runner) => {
    const order = "@function --f(--b, --c) { --c: 300px; result: calc(var(--a) + var(--b) + var(--c)) }";
    Expect.near(functions.width(runner, order, "--f(20px, 30px)", "p { --a: 1px; --b: 2px; --c: 3px }"), 321, "shadowing");
    const initial = "@function --f(--a) { --a: initial; result: var(--a) }";
    Expect.near(functions.width(runner, initial, "--f(40px)", "p { --a: 90px }"), 40, "initial is the parameter");
    const inherited = "@function --f(--a) { --a: inherit; result: var(--a) }";
    Expect.near(functions.width(runner, inherited, "--f(40px)", "p { --a: 90px }"), 90, "inherit is the caller's");
    const nested = "@function --outer(--arg) { --local: 20px; result: --inner() }"
        + " @function --inner() { result: calc(var(--arg) + var(--local)) }";
    Expect.near(functions.width(runner, nested, "--outer(10px)"), 30, "a called function sees them");
});

suite.test("@function", "finds cycles only in what it evaluates", (runner) => {
    const local = "@function --f() { --x: --f(); result: 30px }";
    Expect.near(functions.width(runner, local, "--f()"), 400, "cycle through an unused local");
    const skipped = "@function --f() { @media screen { result: --f() } result: 30px }";
    Expect.near(functions.width(runner, skipped, "--f()"), 30, "a rule that does not apply");
});

suite.test("@function / result", "gives the value returned", (runner) => {
    Expect.near(functions.width(runner, "@function --f() { result: 30px }", "--f()"), 30, "value");
    Expect.near(functions.width(runner, "@function --f() { result: 30px; result: 50px }", "--f()"), 50, "last declaration");
    Expect.near(functions.width(runner, "@function --f() { }", "--f()"), 400, "no result");
    Expect.near(functions.width(runner, "@function --f() returns <length> { result: red }", "--f()"), 400, "does not match returns");
});

suite.test("@function / result", "may refer to locals declared after it", (runner) => {
    const area = "@function --area(--r) { result: calc(pi * var(--r2) * 1px); --r2: calc(var(--r) * var(--r)) }";
    Expect.near(functions.width(runner, area, "--area(5)"), 78.54, "a later local");
});

suite.test("@function / returns", "types the value returned", (runner) => {
    const union = "@function --f() returns type(<length> | <percentage>) { result: 50% }";
    Expect.near(functions.width(runner, union, "--f()"), 200, "a combined type");
    const number = "@function --f() returns <number> { result: 3 }";
    Expect.near(functions.width(runner, number, "calc(--f() * 10px)"), 30, "a number inside calc()");
    const em = "@function --f() returns <length> { result: 2em }";
    Expect.near(functions.width(runner, em, "--f()", "p { font-size: 30px }"), 60, "units of the calling element");
});

suite.test("@function", "takes parameter types in the forms of its grammar", (runner) => {
    const bare = "@function --f(--a <number> | <percentage>) { result: 30px }";
    Expect.near(functions.width(runner, bare, "--f(1)"), 400, "a combinator needs type()");
    const list = "@function --m(--a <length>+) { result: var(--a) }";
    const box = functions.page(runner, list, "100px", "p { margin: --m(10px 20px) }").box("#ff0000");
    Expect.near(box.x, 20, "second item of a list");
    Expect.near(box.y, 10, "first item of a list");
});

suite.test("@function", "resolves default values", (runner) => {
    const sibling = "@function --f(--a, --b: var(--a)) { result: calc(var(--a) + var(--b)) }";
    Expect.near(functions.width(runner, sibling, "--f(10px)"), 20, "another parameter");
    const caller = "@function --f(--a: var(--w)) { result: var(--a) }";
    Expect.near(functions.width(runner, caller, "--f()", "p { --w: 30px }"), 30, "a property of the caller");
    const given = "@function --f(--a: 50px) { result: var(--a) }";
    Expect.near(functions.width(runner, given, "--f(var(--w))", "p { --w: 30px }"), 30, "var() in an argument");
    Expect.near(functions.width(runner, given, "--f(var(--nothing))"), 50, "an invalid argument takes the default");
});

suite.test("@function", "can take a parameter from the property of the same name", (runner) => {
    const shade = "@function --shade(--color <color>: inherit) { result: var(--color, black) }";
    const property = functions.page(runner, shade, "100px", "p { --color: blue; background: --shade() }");
    Expect.near(property.box("#0000ff").width, 100, "the property");
    const argument = functions.page(runner, shade, "100px", "p { --color: blue; background: --shade(lime) }");
    Expect.near(argument.box("#00ff00").width, 100, "the argument");
    const neither = functions.page(runner, shade, "100px", "p { background: --shade() }");
    Expect.near(neither.box("#000000").width, 100, "the var() fallback");
});

suite.test("@function", "handles CSS-wide keywords", (runner) => {
    const unset = "@function --f(--a) { --a: unset; result: var(--a, 30px) }";
    Expect.near(functions.width(runner, unset, "--f(90px)"), 30, "other keywords are invalid on a local");
    const inherited = "@function --f() { result: inherit }";
    Expect.near(functions.width(runner, inherited, "--f()", "r { display: block; width: 150px }"), 150,
        "result: inherit reaches the calling property");
});

suite.test("@function", "can be used wherever var() is allowed", (runner) => {
    const thirty = "@function --f() { result: 30px }";
    Expect.near(functions.width(runner, thirty, "var(--w)", "p { --w: --f() }"), 30, "in a custom property");
    Expect.near(functions.width(runner, thirty, "var(--nothing, --f())"), 30, "in a var() fallback");
    const shorthand = functions.page(runner, thirty, "100px", "p { margin: 0 0 0 --f() }");
    Expect.near(shorthand.box("#ff0000").x, 30, "inside a shorthand");
    const negative = "@function --negative(--value) { result: calc(-1 * var(--value)) }";
    const pulled = functions.page(runner, negative, "100px", "p { --gap: 1em; margin-left: --negative(var(--gap)) }");
    Expect.near(pulled.box("#ff0000").x, -20, "negated value");
    const text = functions.page(runner, "@function --f(--s) { result: var(--s) }", "100px", "p::before { content: --f(\"ab\") }");
    text.find("ab");
});

suite.test("@function", "is assumed valid when the declaration is parsed", (runner) => {
    // The earlier declaration has already lost the cascade when substitution fails.
    Expect.near(functions.width(runner, "", "100px", "p { width: 50px; width: --unknown() }"), 400, "no fallback to it");
});

suite.test("@function", "matches its name exactly and ignores what it does not accept", (runner) => {
    const lower = "@function --f() { result: 30px }";
    Expect.near(functions.width(runner, lower, "--F()"), 400, "names are case-sensitive");
    Expect.near(functions.width(runner, lower, "--f(1px)"), 400, "an argument without parameters");
    const extra = "@function --f() { color: blue; p { height: 90px } result: 30px }";
    Expect.near(functions.width(runner, extra, "--f()"), 30, "unknown descriptors and style rules");
    const layered = "@layer low { @function --f() { result: 50px } } @function --f() { result: 30px }"
        + " @layer later { @function --f() { result: 90px } }";
    Expect.near(functions.width(runner, layered, "--f()"), 30, "unlayered beats layers");
});

suite.test("@function", "passes lists in braces and detects indirect cycles", (runner) => {
    const max = "@function --max-plus-x(--list, --x) { result: calc(max(var(--list)) + var(--x)) }";
    Expect.near(functions.width(runner, max, "--max-plus-x({ 1px, 7px, 2px }, 3px)"), 10, "the specification example");
    const self = "@function --foo(--x) { result: --foo(10) }";
    Expect.near(functions.width(runner, self, "--foo(1)"), 400, "a call with other arguments");
    const pair = "@function --a() { result: --b() } @function --b() { result: --a() }";
    Expect.near(functions.width(runner, pair, "--a()"), 400, "through another function");
});

suite.test("@function", "does not make a cycle with names it shadows", (runner) => {
    const rules = "@function --baz(--x) { --y: 10px; result: calc(var(--x) + var(--y)) }";
    const box = functions.page(runner, rules, "var(--x)",
        "p { --x: --baz(1px); --y: --baz(2px); height: var(--y) }").box("#ff0000");
    Expect.near(box.width, 11, "parameter and local");
    Expect.near(box.height, 12, "parameter and local, second use");
});

suite.test("@function", "processes conditional rules in order", (runner) => {
    const wide = "@function --size() { result: 16px; @media (width > 300px) { result: 20px } }";
    Expect.near(functions.width(runner, wide, "--size()"), 20, "condition true");
    const narrow = "@function --size() { result: 16px; @media (width > 1000px) { result: 20px } }";
    Expect.near(functions.width(runner, narrow, "--size()"), 16, "condition false");
    const early = "@function --size() { @media (width > 300px) { result: 20px } result: 16px }";
    Expect.near(functions.width(runner, early, "--size()"), 16, "no early return");
    const local = "@function --size() { --s: 16px; @media (width > 300px) { --s: 20px } result: var(--s) }";
    Expect.near(functions.width(runner, local, "--size()"), 20, "a local inside the rule");
    const supports = "@function --size() { result: 16px; @supports (width: 1px) { result: 20px } }";
    Expect.near(functions.width(runner, supports, "--size()"), 20, "@supports");
    const container = "@function --size() { result: 16px; @container (width > 200px) { result: 20px } }";
    Expect.near(functions.width(runner, container, "--size()", "r { display: block; width: 300px; container-type: inline-size }"), 20,
        "@container queries the calling element");
});

suite.test("@function", "reads attr() from the calling element", (runner) => {
    const rules = "@function --f() { result: attr(w px) }";
    const box = functions.page(runner, rules, "--f()", "", "<r><p w=\"30\"/></r>").box("#ff0000");
    Expect.near(box.width, 30, "attribute of the caller");
});
