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
import { CodeFont } from "../support/CodeFont.mjs";
import { Expect } from "../support/Expect.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const BLUE = "#0000ff";
const DIGITS = "system: numeric; symbols: \"0\" \"1\" \"2\" \"3\" \"4\" \"5\" \"6\" \"7\" \"8\" \"9\"; ";

class Rules {
    page(runner, style, values, rules) {
        return runner.render({
            xml: "<r>" + values.map(() => "<p/>").join("") + "</r>",
            files: { "p.png": new PngWriter().solid(10, 10, [0, 0, 255]) },
            css: rules + " p { display: block } p::before { content: counter(c, " + style + ") } "
                + values.map((value, i) => "p:nth-child(" + (i + 1) + ") { counter-reset: c " + value + " }").join(" ")
        }).page();
    }

    named(runner, style, values, rules) {
        return this.page(runner, style, values, rules).strings();
    }

    written(runner, rule, values, others = "") {
        return this.named(runner, "s", values, others + " @counter-style s { " + rule + " }");
    }

    marker(runner, style, value, rules = "") {
        return runner.render({
            xml: "<r><p>x</p></r>",
            css: rules + " p { display: list-item; list-style-position: inside; list-style-type: " + style
                + "; counter-reset: list-item " + (value - 1) + " }"
        }).page().strings()[0];
    }

    // Each value comes after a valid one for the same descriptor, which must stay in force.
    keeps(runner, before, values, number, expected) {
        for (const value of values) {
            assert.deepEqual(this.written(runner, before + value, [number]), [expected], value);
        }
    }
}

const suite = new SpecSuite("css-counter-styles-3-rule");
const rules = new Rules();

suite.test("@counter-style", "the names of decimal and of the bullet styles cannot be redefined, whatever their case (§3)", (runner) => {
    for (const name of ["decimal", "DECIMAL", "disc", "circle", "Circle", "square", "disclosure-open", "disclosure-closed"]) {
        const text = rules.named(runner, name, [3], "@counter-style " + name + " { system: cyclic; symbols: z }");
        assert.notDeepEqual(text, ["z"], name);
    }
});

suite.test("@counter-style", "a keyword of another property is a valid name (§3)", (runner) => {
    const inside = "@counter-style inside { system: cyclic; symbols: z }";
    assert.deepEqual(rules.named(runner, "inside", [3], inside), ["z"], "in counter()");
    assert.equal(rules.marker(runner, "inside", 3, inside), "z. x", "in list-style-type");
});

suite.test("@counter-style", "drops a rule with a malformed name and keeps the next one (§3)", (runner) => {
    const good = " @counter-style u { system: cyclic; symbols: u }";
    for (const name of ["", "s t", "\"s\"", "s, t", "5"]) {
        const text = rules.named(runner, "s", [3], "@counter-style " + name + " { system: cyclic; symbols: z }" + good);
        assert.deepEqual(text, ["3"], "name: " + name);
        assert.deepEqual(rules.named(runner, "u", [3], "@counter-style " + name + " { system: cyclic; symbols: z }" + good), ["u"],
            "rule after " + name);
    }
});

suite.test("@counter-style", "cascades with order, layers and conditional rules (§3)", (runner) => {
    const rule = (symbol) => "@counter-style s { system: cyclic; symbols: " + symbol + " } ";
    const at = (css) => rules.named(runner, "s", [1], css)[0];
    assert.equal(at(rule("a") + rule("b")), "b", "the last rule");
    assert.equal(at(rule("a") + "@layer x { " + rule("b") + "}"), "a", "a rule outside layers wins");
    assert.equal(at("@layer lo, hi; @layer hi { " + rule("a") + "} @layer lo { " + rule("b") + "}"), "a", "order of layers");
    assert.equal(at("@media print { " + rule("a") + "}"), "a", "print");
    assert.equal(at("@media screen { " + rule("a") + "}"), "1", "screen");
});

suite.test("@counter-style", "is available to the whole document, before and after the rule (§3)", (runner) => {
    const page = runner.render({
        xml: "<r><d><p>x</p></d></r>",
        css: "@page { margin: 40px; @top-left { content: counter(page, s); font-family: Mono } } "
            + "d, p { display: block } p::before { content: counter(c, s) } @counter-style s { system: cyclic; symbols: z }"
    }).page();
    assert.deepEqual(page.strings(), ["z", "zx"], "margin box and nested element");
});

suite.test("@counter-style", "a rule that defines no style does not replace an earlier one (§3.1, §3.8)", (runner) => {
    const first = "@counter-style s { system: cyclic; symbols: a }";
    for (const rule of ["system: cyclic", "system: alphabetic; symbols: b", "system: additive; symbols: b", "system: extends decimal; symbols: b"]) {
        assert.deepEqual(rules.written(runner, rule, [3], first), ["a"], rule);
    }
});

suite.test("@counter-style / system", "ignores values outside its grammar (§3.1)", (runner) => {
    const values = ["cyclic numeric", "fixed 1.5", "fixed 1 2", "extends", "extends a b", "extends \"a\"", "additive 2", "none", "\"cyclic\""];
    for (const value of values) {
        assert.deepEqual(rules.written(runner, "system: cyclic; system: " + value + "; symbols: a b", [3]), ["a"], value);
    }
});

suite.test(["@counter-style / negative", "@counter-style / range", "@counter-style / pad", "@counter-style / fallback"],
    "ignore values outside their grammar (§3.2 to §3.7)", (runner) => {
        rules.keeps(runner, DIGITS + "negative: \"~\"; negative: ", ["\"(\" \")\" \"x\"", "5", "\"(\", \")\"", "a inherit"], -5, "~5");
        const cyclic = "system: cyclic; symbols: z; ";
        rules.keeps(runner, cyclic + "range: 1 2; range: ", ["1", "1 2 3", "infinite", "auto 3", "1 9, auto", "1 9, 5 4", "a b", "1.5 9"], 3, "3");
        rules.keeps(runner, DIGITS + "pad: 3 \"0\"; pad: ", ["4", "\"0\"", "4 \"0\" \"1\"", "4.5 \"0\"", "\"0\" \"1\"", "-4 \"0\""], 7, "007");
        rules.keeps(runner, cyclic + "range: 1 1; fallback: upper-roman; fallback: ", ["none", "\"a\"", "a b", "symbols(\"x\")", "inherit"], 3, "III");
    });

suite.test(["@counter-style / prefix", "@counter-style / suffix"], "ignore values outside their grammar (§3.3, §3.4)", (runner) => {
    for (const value of ["\"a\" \"b\"", "5", "", "\"a\", \"b\"", "inherit"]) {
        assert.equal(rules.marker(runner, "s", 1, "@counter-style s { " + DIGITS + "prefix: \"<\"; suffix: \">\"; prefix: " + value
            + "; suffix: " + value + " }"), "<1>x", "value: " + value);
    }
});

suite.test("@counter-style / symbols", "ignores values outside its grammar and takes any custom identifier (§3.8)", (runner) => {
    rules.keeps(runner, "system: cyclic; symbols: k; symbols: ", ["a, b", "5", "a inherit", "initial", "unset b", "*", "a 5"], 1, "k");
    assert.deepEqual(rules.written(runner, "system: cyclic; symbols: none auto", [1, 2]), ["none", "auto"], "keywords of other properties");
    assert.deepEqual(rules.written(runner, "system: cyclic; symbols: \"\" b", [1, 2]), ["b"], "an empty string is a symbol");
});

suite.test("@counter-style / additive-symbols", "ignores values outside its grammar and takes the weight in either place (§3.8)", (runner) => {
    rules.keeps(runner, "system: additive; additive-symbols: 1 k; additive-symbols: ",
        ["1", "a", "2 a 1 b", "-1 a", "2 a, 2 b", "1 a, 2 b", "1.5 a", "2 a,", "2 a, 0 b, 0 c", "2 a b"], 2, "kk");
    assert.deepEqual(rules.written(runner, "system: additive; additive-symbols: V 5, 1 \"I\"", [6]), ["VI"]);
});

suite.test(["@counter-style / symbols", "@counter-style / additive-symbols"], "are used only by the systems they belong to (§3.8)", (runner) => {
    const both = "symbols: a b; additive-symbols: 5 V, 1 I; system: ";
    assert.deepEqual(rules.written(runner, both + "cyclic", [2]), ["b"], "cyclic");
    assert.deepEqual(rules.written(runner, both + "additive", [6]), ["VI"], "additive");
});

suite.test("@counter-style / system", "fixed takes zero as its first value and the additive system skips a zero weight (§3.1.2, §3.1.6)", (runner) => {
    assert.deepEqual(rules.written(runner, "system: fixed 0; symbols: p q", [-1, 0, 1, 2]), ["-1", "p", "q", "2"]);
    assert.deepEqual(rules.written(runner, "system: additive; additive-symbols: 5 V, 0 N", [0, 5, 7]), ["N", "V", "7"]);
});

suite.test("@counter-style / system", "extends takes every descriptor that the rule leaves out (§3.1.7)", (runner) => {
    const base = "@counter-style b { " + DIGITS + "negative: \"(\" \")\"; prefix: \"<\"; suffix: \">\"; pad: 4 \"_\"; range: -9 9; fallback: t } "
        + "@counter-style t { system: cyclic; symbols: t } ";
    assert.deepEqual(rules.written(runner, "system: extends b", [5, -5, 10], base), ["___5", "(_5)", "t"], "negative, pad, range and fallback");
    assert.equal(rules.marker(runner, "s", 5, base + "@counter-style s { system: extends b }"), "<___5>x", "prefix and suffix");
    assert.deepEqual(rules.written(runner, "system: extends b; negative: \"~\"; pad: 0 \"\"; range: -5 5; fallback: upper-alpha", [5, -5, 6], base),
        ["5", "~5", "F"], "own descriptors");
    assert.deepEqual(rules.written(runner, "system: extends b; range: auto", [10], base), ["__10"], "the automatic range of the extended system");
});

suite.test("@counter-style / system", "extends follows a chain and turns every style of a cycle into decimal (§3.1.7)", (runner) => {
    const chain = "@counter-style a { system: cyclic; symbols: z; suffix: \"]\" } @counter-style b { system: extends a; prefix: \"[\" } ";
    assert.equal(rules.marker(runner, "s", 1, chain + "@counter-style s { system: extends b }"), "[z]x", "chain");
    assert.deepEqual(rules.written(runner, "system: extends s; pad: 2 \"0\"", [3]), ["03"], "a style that extends itself");
    const cycle = "@counter-style a { system: extends b } @counter-style b { system: extends c } @counter-style c { system: extends a; suffix: \"]\" } "
        + "@counter-style d { system: extends c } ";
    assert.equal(rules.marker(runner, "a", 1, cycle), "1. x", "nothing comes from the other styles of the cycle");
    assert.equal(rules.marker(runner, "c", 1, cycle), "1]x", "its own descriptors stay");
    assert.equal(rules.marker(runner, "d", 1, cycle), "1]x", "a style outside the cycle still extends its own");
});

suite.test("@counter-style / system", "extends predefined styles (§3.1.7, §6.1)", (runner) => {
    assert.deepEqual(rules.written(runner, "system: extends decimal-leading-zero", [7]), ["07"], "pad");
    assert.deepEqual(rules.written(runner, "system: extends lower-roman", [4000]), ["4000"], "range");
    assert.deepEqual(rules.written(runner, "system: extends lower-roman; range: auto", [4000]), ["mmmm"], "without its range");
    assert.deepEqual(rules.written(runner, "system: extends LOWER-ROMAN", [4]), ["iv"], "case");
});

suite.test("@counter-style / negative", "goes with the systems that use a sign, also through extends (§3.2)", (runner) => {
    assert.deepEqual(rules.written(runner, DIGITS + "negative: \"(\" \")\"", [-2, -1, 0, 1, 2]), ["(2)", "(1)", "0", "1", "2"], "example");
    assert.deepEqual(rules.written(runner, DIGITS + "negative: minus", [-2]), ["minus2"], "identifier");
    assert.deepEqual(rules.written(runner, "system: additive; additive-symbols: 1 I; range: infinite infinite; negative: \"~\"", [-2]), ["~II"], "additive");
    assert.deepEqual(rules.written(runner, "system: extends t; negative: \"~\"", [-1], "@counter-style t { system: cyclic; symbols: a b }"), ["a"],
        "extending a cyclic style");
});

suite.test(["@counter-style / prefix", "@counter-style / suffix", "@counter-style / pad"], "surround the sign, which surrounds the padding (§2, §3.6)",
    (runner) => {
        const rule = "@counter-style s { " + DIGITS + "negative: \"(\" \")\"; pad: 4 \"0\"; prefix: \"[\"; suffix: \"]\" }";
        assert.equal(rules.marker(runner, "s", -5, rule), "[(05)]x");
        assert.equal(rules.marker(runner, "s", 5, rule), "[0005]x", "prefix and suffix do not count for the length");
    });

suite.test("@counter-style / range", "joins its ranges and takes bounds beyond any supported value (§3.5)", (runner) => {
    const letters = "system: cyclic; symbols: z; range: ";
    assert.deepEqual(rules.written(runner, letters + "1 3, 2 5, 8 8", [0, 1, 5, 6, 8, 9]), ["0", "z", "z", "6", "z", "9"], "union");
    assert.deepEqual(rules.written(runner, letters + "-99999999999999999999 99999999999999999999", [-32768, 32767]), ["z", "z"], "huge bounds");
    assert.deepEqual(rules.written(runner, letters + "infinite infinite", [-7, 7]), ["z", "z"], "infinite");
    assert.deepEqual(rules.written(runner, letters + "1 1; range: auto", [7]), ["z"], "auto");
});

suite.test("@counter-style / pad", "takes its parts in any order and repeats the whole symbol (§3.6)", (runner) => {
    assert.deepEqual(rules.written(runner, DIGITS + "pad: \"0\" 3", [7]), ["007"], "symbol first");
    assert.deepEqual(rules.written(runner, DIGITS + "pad: 3 o", [7]), ["oo7"], "identifier");
    assert.deepEqual(rules.written(runner, DIGITS + "pad: 3 \"ab\"", [7]), ["abab7"], "a symbol of two characters");
    assert.deepEqual(rules.written(runner, DIGITS + "pad: 0 \"0\"", [7]), ["7"], "zero");
    assert.deepEqual(rules.written(runner, "system: cyclic; symbols: z; pad: 3 \"0\"", [-1]), ["00z"], "a system without a sign does not count it");
});

suite.test("@counter-style / fallback", "uses the sign and the range of each fallback style (§2, §3.7)", (runner) => {
    const rule = "system: cyclic; symbols: z; range: 1 1; negative: \"!\"; fallback: ";
    assert.deepEqual(rules.written(runner, rule + "t", [-5], "@counter-style t { " + DIGITS + "negative: \"~\" }"), ["~5"], "sign");
    const chain = "@counter-style t { system: fixed; symbols: a b; fallback: u } @counter-style u { system: symbolic; symbols: c }";
    assert.deepEqual(rules.written(runner, rule + "t", [1, 2, 3, 0], chain), ["z", "b", "ccc", "0"], "down to decimal");
    assert.deepEqual(rules.written(runner, rule + "UPPER-ROMAN", [4]), ["IV"], "case of a predefined name");
});

suite.test(["@counter-style / pad", "@counter-style / additive-symbols"], "write representations of 60 characters (§2)", (runner) => {
    assert.deepEqual(rules.written(runner, DIGITS + "pad: 60 \"0\"", [7]), ["0".repeat(59) + "7"], "pad");
    assert.deepEqual(rules.written(runner, "system: additive; additive-symbols: 1 I", [60]), ["I".repeat(60)], "additive");
});

suite.test(["@counter-style / additive-symbols", "@counter-style / negative", "@counter-style / pad"], "take images (§3.2, §3.6, §3.8)", (runner) => {
    const at = (rule, value) => rules.page(runner, "s", [value], "@counter-style s { " + rule + " }");
    const additive = at("system: additive; additive-symbols: 5 url(p.png), 1 I", 6);
    assert.equal(additive.images().length, 1, "additive symbol");
    assert.deepEqual(additive.strings(), ["I"]);
    Expect.box(additive.images()[0].visible, { x: 0, width: 10, height: 10 }, "natural size");
    const negative = at(DIGITS + "negative: url(p.png)", -5);
    assert.equal(negative.images().length, 1, "sign");
    assert.deepEqual(negative.strings(), ["5"]);
    assert.equal(at(DIGITS + "pad: 3 url(p.png)", 7).images().length, 2, "padding");
});

suite.test("@counter-style / symbols", "a gradient symbol is a square of 1em (§3.8)", (runner) => {
    const page = rules.page(runner, "s", [1], "@counter-style s { system: cyclic; symbols: linear-gradient(red, red) }");
    Expect.color(page.colorAt(18, 10), RED, "inside");
    Expect.color(page.colorAt(23, 10), "#ffffff", "outside");
});

suite.test("@counter-style / symbols", "the go stones example counts with two images (§3.1.4)", (runner) => {
    const stone = (color) => "<svg xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"100%\" height=\"100%\" fill=\"" + color + "\"/></svg>";
    const count = (value) => {
        const page = runner.render({
            xml: "<r><p/></r>",
            files: { "white.svg": stone(RED), "black.svg": stone(BLUE) },
            css: "@counter-style go { system: alphabetic; symbols: url(white.svg) url(black.svg); suffix: \" \" } "
                + "p { display: block; counter-reset: c " + value + " } p::before { content: counter(c, go) }"
        }).page();
        return [page.boxes(RED).length, page.boxes(BLUE).length];
    };
    const expected = [[1, 0], [0, 1], [2, 0], [1, 1], [1, 1], [0, 2], [3, 0]];
    expected.forEach((stones, i) => assert.deepEqual(count(i + 1), stones, "value " + (i + 1)));
});

suite.test("@counter-style", "the list examples show their markers (§3.1.5, §3.9)", (runner) => {
    const trinary = "@counter-style trinary { system: numeric; symbols: '0' '1' '2' }";
    assert.equal(rules.marker(runner, "trinary", 3, trinary), "10. x", "trinary");
    const letters = Array.from({ length: 26 }, (unused, i) => String.fromCodePoint(0x24d0 + i));
    const page = runner.render({
        xml: "<r><p/><p/><p/></r>", files: { "codes.ttf": new CodeFont().build(letters.join("")) },
        css: "@font-face { font-family: Codes; src: url(codes.ttf) } @counter-style circled { system: alphabetic; speak-as: lower-latin; suffix: \" \"; "
            + "symbols: " + letters.join(" ") + " } p { display: block; font-family: Codes } p::before { content: counter(c, circled) } "
            + "p:nth-child(1) { counter-reset: c 1 } p:nth-child(2) { counter-reset: c 26 } p:nth-child(3) { counter-reset: c 28 }"
    }).page();
    assert.deepEqual(page.strings(), [letters[0], letters[25], letters[0] + letters[1]], "circled-lower-latin");
});

suite.test(["list-style-type", "content"], "symbols() has the automatic range, sign and decimal fallback of its system (§4)", (runner) => {
    assert.equal(rules.marker(runner, "symbols(\"*\" \"+\")", -2), "-2 x", "symbolic falls back");
    assert.equal(rules.marker(runner, "symbols(alphabetic \"A\" \"B\")", 0), "0 x", "alphabetic falls back");
    assert.equal(rules.marker(runner, "symbols(numeric \"0\" \"1\")", -5), "-101 x", "numeric uses the sign");
    assert.equal(rules.marker(runner, "symbols(cyclic \"*\" \"+\")", 0), "+ x", "cyclic takes any value");
    assert.equal(rules.marker(runner, "symbols(CYCLIC \"*\" \"+\")", 3), "* x", "case of the keyword");
});

suite.test("content", "an invalid symbols() makes the declaration invalid in counter() and counters() (§4, §5)", (runner) => {
    for (const value of ["symbols(numeric \"0\")", "symbols(alphabetic \"A\")", "symbols(a b)", "symbols(\"a\", \"b\")", "symbols()"]) {
        for (const content of ["counter(c, " + value + ")", "counters(c, \".\", " + value + ")"]) {
            const page = runner.render({ xml: "<r><p/></r>", css: "p { display: block } p::before { content: \"v\"; content: " + content + " }" }).page();
            assert.deepEqual(page.strings(), ["v"], content);
        }
    }
});

suite.test("content", "counters() formats every level with the style (§5)", (runner) => {
    const at = (style) => runner.render({
        xml: "<r><l><p/><l><p/><p/></l></l></r>",
        css: "@counter-style s { system: alphabetic; symbols: A B; suffix: \"]\" } l { display: block; counter-reset: c } "
            + "p { display: block; counter-increment: c } p::before { content: counters(c, \"-\", " + style + ") }"
    }).page().strings();
    assert.deepEqual(at("s"), ["A", "A-A", "A-B"], "own style, without its suffix");
    assert.deepEqual(at("symbols(\"*\" \"+\")"), ["*", "*-*", "*-+"], "symbols()");
    assert.deepEqual(at("unknown"), ["1", "1-1", "1-2"], "an unknown name acts as decimal");
});

suite.test("list-style-type", "an unknown name does not compute to decimal (§5)", (runner) => {
    const matches = (query) => runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p { display: block; list-style-type: nowhere } a { display: block; width: 20px; height: 20px } "
            + "@container style(list-style-type: " + query + ") { a { background: blue } }"
    }).page().has(BLUE);
    assert.ok(matches("nowhere"), "it keeps the name");
    assert.ok(!matches("decimal"), "not decimal");
});
