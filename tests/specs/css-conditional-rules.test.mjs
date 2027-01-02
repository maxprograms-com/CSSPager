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

class Conditions {
    color(runner, css) {
        const page = runner.render({ xml: "<r><a>x</a></r>", css }).page();
        return page.find("x").glyphs[0].color.rgb.join();
    }

    supports(runner, condition, rules = "") {
        return this.color(runner, rules + " @supports " + condition + " { a { color: red } }") === "1,0,0";
    }

    bare(runner, css, files) {
        const page = runner.render({ xml: "<r><a>x</a></r>", css, base: false, files }).page();
        return page.find("x").glyphs[0].color.rgb.join();
    }

    check(runner, cases, rules) {
        for (const [condition, expected] of cases) {
            assert.equal(this.supports(runner, condition, rules), expected, "@supports " + condition);
        }
    }
}

const suite = new SpecSuite("css-conditional-rules");
const conditions = new Conditions();
const RED = "1,0,0";
const BLUE = "0,0,1";

suite.test("@supports", "tests selectors, at-rules and font formats", (runner) => {
    conditions.check(runner, [["selector(a > b)", true], ["selector(a:nonsense)", false], ["at-rule(@media)", true],
        ["at-rule(@nonsense)", false], ["font-format(truetype)", true], ["font-tech(color-colrv0)", true]]);
});

suite.test("@supports", "follows the grammar of its functions, where what it does not know is false", (runner) => {
    conditions.check(runner, [["selector(a >)", false], ["not selector(a:nonsense)", true], ["at-rule(@font-face)", true],
        ["at-rule(@charset)", false], ["font-format(\"truetype\")", false], ["font-tech(features-opentype)", true]]);
});

suite.test("@supports", "answers whether a selector is supported (Conditional 4 §2)", (runner) => {
    conditions.check(runner, [["selector(col || td)", true], ["selector(a::-webkit-nonsense)", false], ["selector(:is(a, :nonsense))", false],
        ["selector(a, b)", false], ["not selector(a, b)", true]]);
});

suite.test("@supports", "requires declared namespace prefixes in a selector", (runner) => {
    const rule = "@supports selector(a[x|href]) { a { color: red } }";
    assert.equal(conditions.bare(runner, "@namespace x url(http://www.w3.org/1999/xlink); " + rule), RED, "declared");
    assert.equal(conditions.bare(runner, rule), "0,0,0", "undeclared");
});

suite.test("@supports-condition", "tests the whole block and styles nothing", (runner) => {
    const rules = "@supports-condition --nest { & { } } @supports-condition --rule { @media print { } } "
        + "@supports-condition --wrong { a:nonsense { } }";
    conditions.check(runner, [["(--nest)", true], ["(--rule)", true], ["(--wrong)", false]], rules);
    assert.equal(conditions.color(runner, "a { color: blue } @supports-condition --c { color: red }"), BLUE);
});

suite.test("@supports-condition", "names a group of tests", (runner) => {
    const rules = "@supports-condition --good { display: block; color: navy } @supports-condition --bad { color: navy; frobnicate: 1 } "
        + "@supports-condition --twice { frobnicate: 1 } @supports-condition --twice { color: navy }";
    conditions.check(runner, [["(--good)", true], ["(--bad)", false], ["(--twice)", true], ["(--unknown)", false], ["not (--bad)", true]], rules);
});

suite.test("@supports-condition", "may precede @import and be tested by it (Conditional 5 §8)", (runner) => {
    const color = (css) => conditions.bare(runner, css, { "red.css": "a { color: red }" });
    assert.equal(color("@supports-condition --n { & { } } @import url(\"red.css\") supports(--n);"), RED, "true condition");
    assert.equal(color("@supports-condition --w { a:nonsense { } } @import url(\"red.css\") supports(--w);"), "0,0,0", "false condition");
});

suite.test("@supports", "knows the import rule and the OpenType format", (runner) => {
    conditions.check(runner, [["at-rule(@import)", true], ["at-rule(@supports-condition)", true], ["font-format(opentype)", true]]);
});

suite.test("@when", "joins media and support tests", (runner) => {
    const when = (condition) => conditions.color(runner, "@when " + condition + " { a { color: red } }") === RED;
    assert.equal(when("media(overflow-block: paged)"), true);
    assert.equal(when("media(hover)"), false);
    assert.equal(when("supports(color: red)"), true);
    assert.equal(when("supports(frobnicate: 1)"), false);
    assert.equal(when("media(color) and supports(color: red)"), true);
    assert.equal(when("media(grid) or supports(color: red)"), true);
    assert.equal(when("not media(grid)"), true);
    assert.equal(when("(media(grid) or media(color)) and supports(color: red)"), true);
    assert.equal(when("media(width >= 300px)"), true, "range");
    // CSS Paged Media 3, 7.1: media queries do not honor size, so the page of 400px is not seen, and the default sheet is.
    assert.equal(when("media(width >= 500px)"), true, "range above the width that @page gives");
    assert.equal(when("media(width >= 900px)"), false, "range above the width of the default sheet");
    assert.equal(when("media(min-width: 1000px)"), false, "plain");
    assert.equal(when("not supports(color: red)"), false);
});

suite.test("@when", "drops a condition outside its grammar together with the chain it would start", (runner) => {
    const color = (css) => conditions.color(runner, "a { color: blue } " + css);
    for (const condition of ["media(color) and supports(color: red) or media(color)", "not", "supports(color: red) supports(color: red)",
        "(color: red) and"]) {
        assert.equal(color("@when " + condition + " { a { color: red } }"), BLUE, condition);
        assert.equal(color("@when " + condition + " { } @else { a { color: red } }"), BLUE, "no chain after " + condition);
    }
});

suite.test("@supports", "answers false for unknown font techs and formats and true for conditional at-rules", (runner) => {
    conditions.check(runner, [["font-tech(nonsense)", false], ["font-format(nonsense)", false], ["not font-tech(nonsense)", true],
        ["at-rule(@when)", true], ["at-rule(@else)", true], ["at-rule(@container)", true], ["at-rule(@supports)", true]]);
});

suite.test("@supports", "takes one complex selector and no relative one (Conditional 4 §2)", (runner) => {
    conditions.check(runner, [["selector(*)", true], ["selector(r > a:first-child)", true], ["selector(a::before)", true],
        ["selector(:not(a, b))", true], ["selector(> a)", false], ["selector()", false], ["not selector(> a)", true],
        ["selector(a) and selector(b)", true], ["selector(a) and (frobnicate: 1)", false], ["SELECTOR(a)", true]]);
});

suite.test("@supports", "does not support a forgiving selector with an unknown argument (Conditional 4 §2.1)", (runner) => {
    conditions.check(runner, [["selector(:where(a, b))", true], ["selector(:where(a, :nonsense))", false],
        ["selector(r > :is(a, :where(b, :nonsense)))", false], ["not selector(:is(:nonsense))", true]]);
});

suite.test("@supports", "applies a rule that uses the column combinator when it is supported (Conditional 4 §2 example)", (runner) => {
    const page = runner.render({
        xml: "<r><t><c/><c n=\"m\"/><w><d>x</d><d>y</d></w></t></r>",
        css: "t { display: table } c { display: table-column } w { display: table-row } d { display: table-cell } "
            + "@supports selector(c || d) { c[n] || d, d:first-child { color: red } }"
    }).page();
    // Selectors 5, 8.1: columns come from the document language only, not from display, and plain XML defines none.
    assert.equal(page.find("x").glyphs[0].color.rgb.join(), RED, "the rule applies and its list is valid");
    assert.equal(page.find("y").glyphs[0].color.rgb.join(), "0,0,0", "display gives no column");
});

suite.test("@supports", "answers true for the at-rules that any context accepts (§2.1.2)", (runner) => {
    conditions.check(runner, ["@page", "@namespace", "@layer", "@scope", "@property", "@counter-style", "@font-feature-values",
        "@font-palette-values", "@position-try", "@top-left", "@bottom-center", "@footnote", "@swash", "@MEDIA"]
        .map((name) => ["at-rule(" + name + ")", true]));
});

suite.test("@supports", "at-rule() takes a single at-keyword (§2)", (runner) => {
    conditions.check(runner, [["at-rule(media)", false], ["at-rule(@media print)", false], ["at-rule(@media, @page)", false],
        ["at-rule()", false], ["at-rule(\"@media\")", false], ["not at-rule(media)", true], ["not at-rule(@charset)", true],
        ["at-rule( @media )", true], ["at-rule(@media) and at-rule(@nonsense)", false], ["at-rule(@media) or at-rule(@nonsense)", true]]);
});

suite.test("@supports", "agrees with @font-face on the font techs (§2.1.1)", (runner) => {
    for (const tech of ["features-opentype", "features-aat", "features-graphite", "color-COLRv0", "color-COLRv1", "color-SVG", "color-sbix",
        "color-CBDT", "variations", "palettes", "incremental"]) {
        const page = runner.render({
            xml: "<r><a>mmmm</a><b>mmmm</b></r>",
            css: "@font-face { font-family: Tech; src: url(\"" + runner.fontUrl("NotoSans-Regular.ttf") + "\") tech(" + tech + ") } "
                + "a, b { display: block } a { font-family: Tech, Mono } b { font-family: Mono } @supports font-tech(" + tech
                + ") { b { font-family: Sans } }"
        }).page();
        const [used, claimed] = page.lines();
        Expect.near(claimed.end - claimed.x, used.end - used.x, "font-tech(" + tech + ")");
    }
});

suite.test("@supports", "agrees with @font-face on the font formats (§2.1.1)", (runner) => {
    for (const format of ["collection", "embedded-opentype", "opentype", "svg", "truetype", "woff", "woff2"]) {
        const page = runner.render({
            xml: "<r><a>mmmm</a><b>mmmm</b></r>",
            css: "@font-face { font-family: Kind; src: url(\"" + runner.fontUrl("NotoSans-Regular.ttf") + "\") format(" + format + ") } "
                + "a, b { display: block } a { font-family: Kind, Mono } b { font-family: Mono } @supports font-format(" + format
                + ") { b { font-family: Sans } }"
        }).page();
        const [used, claimed] = page.lines();
        Expect.near(claimed.end - claimed.x, used.end - used.x, "font-format(" + format + ")");
    }
});

suite.test("@supports", "font-tech() and font-format() take one keyword in any case (§2)", (runner) => {
    conditions.check(runner, [["font-tech(FEATURES-OPENTYPE)", true], ["font-format(TrueType)", true], ["font-tech()", false],
        ["font-format()", false], ["font-tech(features-opentype features-opentype)", false],
        ["font-tech(features-opentype, features-opentype)", false], ["font-format(truetype opentype)", false],
        ["font-tech(\"features-opentype\")", false], ["not font-format(\"truetype\")", true],
        ["font-tech(features-opentype) and font-format(truetype)", true]]);
});

suite.test("@supports-condition", "defines the query of the underline example (§8 example)", (runner) => {
    const rules = "@supports-condition --thicker-underlines { text-decoration-thickness: 0.2em; text-underline-offset: 0.3em; }";
    conditions.check(runner, [["(--thicker-underlines)", true], ["((--thicker-underlines))", true],
        ["(--thicker-underlines) and (color: red)", true], ["(--thicker-underlines) and (frobnicate: 1)", false]], rules);
});

suite.test("@supports-condition", "needs a dashed name, compared by case (§8)", (runner) => {
    conditions.check(runner, [["(good)", false], ["(--Good)", false], ["(--good)", true], ["(--good --good)", false]],
        "@supports-condition good { color: red } @supports-condition --good { color: red }");
});

suite.test("@supports-condition", "is false when any content is not supported (§8)", (runner) => {
    const rules = "@supports-condition --rule { @frobnicate x; } @supports-condition --value { color: red; width: nonsense } "
        + "@supports-condition --inner { b { frobnicate: 1 } } @supports-condition --mixed { color: red; b { color: red } } "
        + "@supports-condition --query { @container (width > 1px) { } }";
    conditions.check(runner, [["(--rule)", false], ["(--value)", false], ["(--inner)", false], ["(--mixed)", true], ["(--query)", true]],
        rules);
});

suite.test("@supports-condition", "ignores all rules before the last one with the same name (§8)", (runner) => {
    conditions.check(runner, [["(--twice)", false], ["not (--twice)", true]],
        "@supports-condition --twice { color: red } @supports-condition --twice { frobnicate: 1 }");
});

suite.test("@supports-condition", "can be used only in the conditions that follow it (§8)", (runner) => {
    const [good, bad] = ["@supports-condition --x { color: red } ", "@supports-condition --x { frobnicate: 1 } "];
    const use = "@supports (--x) { a { color: red } } ";
    assert.equal(conditions.color(runner, good + use), RED, "after the definition");
    assert.equal(conditions.color(runner, use + good), "0,0,0", "before the definition");
    assert.equal(conditions.color(runner, "@when supports(--x) { a { color: red } } " + good), "0,0,0", "@when before the definition");
    // The first of the two is ignored, and the one that wins is not defined yet.
    assert.equal(conditions.color(runner, good + use + bad), "0,0,0", "between a true and a false definition");
    assert.equal(conditions.color(runner, bad + use + good), "0,0,0", "between a false and a true definition");
});

suite.test("@supports-condition", "is defined only when the group around it applies (§8)", (runner) => {
    conditions.check(runner, [["(--print)", true], ["(--screen)", false]],
        "@media print { @supports-condition --print { color: red } } @media screen { @supports-condition --screen { color: red } }");
});

suite.test("@supports-condition", "has no effect on the document, whatever it holds (§8)", (runner) => {
    const page = runner.render({
        xml: "<r><a>x</a></r>",
        css: "@supports-condition --all { @page { size: 200px 300px } a { color: red; padding-left: 50px } @layer z { a { color: red } } }"
    }).page();
    Expect.near(page.width, 400, "page");
    Expect.near(page.find("x").x, 0, "padding");
    assert.equal(page.find("x").glyphs[0].color.rgb.join(), "0,0,0", "color");
});

suite.test("@supports-condition", "may precede @namespace and follow @charset (§8)", (runner) => {
    const page = runner.render({
        xml: "<r xmlns:p=\"urn:x\"><p:a>x</p:a></r>", base: false,
        css: "@charset \"utf-8\"; @supports-condition --n { color: red } @namespace p url(\"urn:x\"); @supports (--n) { p|a { color: red } }"
    }).page();
    assert.equal(page.find("x").glyphs[0].color.rgb.join(), RED);
});

suite.test(["@supports-condition", "@when"], "may be tested by @when and @else (§8)", (runner) => {
    const rules = "@supports-condition --yes { color: red } @supports-condition --no { frobnicate: 1 } ";
    assert.equal(conditions.color(runner, rules + "@when supports(--yes) { a { color: red } }"), RED, "@when, true");
    assert.equal(conditions.color(runner, rules + "@when supports(--no) { a { color: red } } @else supports(--yes) { a { color: blue } }"),
        BLUE, "@else, true");
});

suite.test("@when", "is a conditional group rule in the cascade (§3)", (runner) => {
    const block = "@when media(color) { a { color: red } }";
    assert.equal(conditions.color(runner, "a { color: blue } " + block), RED, "after");
    assert.equal(conditions.color(runner, block + " a { color: blue }"), BLUE, "before");
    assert.equal(conditions.color(runner, "r a { color: blue } " + block), BLUE, "no specificity of its own");
    for (const outer of ["@media print", "@supports (color: red)", "@layer one", "@scope (r)", "@when media(color)"]) {
        assert.equal(conditions.color(runner, outer + " { " + block + " }"), RED, "inside " + outer);
    }
    assert.equal(conditions.color(runner, "@media screen { " + block + " }"), "0,0,0", "inside a false group");
});

suite.test("@when", "holds any rule list (§3)", (runner) => {
    const width = (condition) => runner.render({
        xml: "<r>x</r>", css: "@when " + condition + " { @page { size: 200px 300px } }"
    }).page().width;
    Expect.near(width("media(color)"), 200, "true");
    Expect.near(width("media(grid)"), 400, "false");
    assert.equal(conditions.bare(runner, "@when media(color) { } @import url(\"red.css\");", { "red.css": "a { color: red }" }), "0,0,0",
        "@import after it is invalid");
});

suite.test("@when", "negates, groups and nests its functions (§3)", (runner) => {
    const [yes, no] = ["supports(color: red)", "supports(frobnicate: 1)"];
    for (const [condition, expected] of [["not " + no, true], ["(" + yes + ")", true], ["((" + yes + "))", true], ["not (" + yes + ")", false],
        ["not (not " + yes + ")", true], [yes + " and (not " + no + ")", true], [no + " or " + no + " or " + yes, true],
        [yes + " and " + yes + " and " + no, false], ["(" + yes + " and " + no + ") or " + yes, true], ["MEDIA(color) AND SUPPORTS(color: red)", true],
        ["media( min-width : 100px )", true], ["media(100px <= width <= 900px)", true], ["media(100px <= width <= 400px)", false]]) {
        assert.equal(conditions.color(runner, "@when " + condition + " { a { color: red } }") === RED, expected, condition);
    }
});

suite.test("@when", "is invalid without a condition or with a list, and what follows applies (§3)", (runner) => {
    for (const condition of ["", "media(color), media(color)", "(color)", "print", "not not media(color)"]) {
        assert.equal(conditions.color(runner, "@when " + condition + " { a { color: red } } "), "0,0,0", condition);
        assert.equal(conditions.color(runner, "@when " + condition + " { } a { color: red }"), RED, "next rule, " + condition);
    }
});

suite.test(["@when", "@else"], "choose exactly one branch (§4 example)", (runner) => {
    const strings = runner.render({
        xml: "<r><a/></r>",
        css: "@when media(width >= 400px) and media(pointer: fine) and supports(display: flex) { a::before { content: \"A\" } } "
            + "@else supports(caret-color: pink) and supports(background: double-rainbow()) { a::before { content: \"B\" } } "
            + "@else { a::before { content: \"C\" } }"
    }).page().strings();
    // A PDF has no pointing device, and double-rainbow() does not exist.
    assert.deepEqual(strings, ["C"]);
});

suite.test(["@when", "@else"], "choose a font by its technology (§4 example)", (runner) => {
    const face = (file) => " { @font-face { font-family: icons; src: url(\"" + runner.fontUrl(file) + "\") } } ";
    const chain = "@when font-tech(nonsense) and font-tech(features-opentype)" + face("NotoSansMono-VariableFont_wdth,wght.ttf")
        + "@else font-tech(features-opentype)" + face("NotoSans-Regular.ttf") + "@else" + face("NotoSansMono-VariableFont_wdth,wght.ttf");
    const [used, wanted] = runner.render({
        xml: "<r><a>mmmm</a><b>mmmm</b></r>", css: chain + "a, b { display: block } a { font-family: icons } b { font-family: Sans }"
    }).page().lines();
    Expect.near(used.end - used.x, wanted.end - wanted.x, "the first branch that holds");
});

suite.test("@else", "with an omitted condition may stand before the end of the chain, and stops it (§4)", (runner) => {
    assert.equal(conditions.color(runner, "@when media(grid) { } @else { a { color: blue } } @else media(color) { a { color: red } }"), BLUE);
});

suite.test("@else", "in a chain without a branch that holds applies nothing (§4)", (runner) => {
    assert.equal(conditions.color(runner, "a { color: blue } @when media(grid) { a { color: red } } @else media(grid) { a { color: red } } "
        + "@else supports(frobnicate: 1) { a { color: red } }"), BLUE);
});

suite.test("@else", "forms chains inside other rules, each on its own (§4)", (runner) => {
    const chain = "@when media(grid) { a { color: red } } @else { a { color: blue } }";
    for (const outer of ["@media print", "@layer one", "@supports (color: red)"]) {
        assert.equal(conditions.color(runner, outer + " { " + chain + " }"), BLUE, outer);
    }
    assert.equal(conditions.color(runner, "@media print { @media screen { } } @else { a { color: red } }"), "0,0,0",
        "the outer rule is the one before it");
    assert.equal(conditions.color(runner, "@media screen { } @media print { @else { a { color: red } } }"), "0,0,0",
        "a chain does not enter a group");
});

suite.test("@else", "applies only when no branch before it applied", (runner) => {
    const color = (css) => conditions.color(runner, css);
    const chain = (first) => "@when " + first + " { a { color: red } } @else supports(color: blue) { a { color: blue } } "
        + "@else { a { color: lime } }";
    assert.equal(color(chain("media(color)")), RED, "first branch");
    assert.equal(color(chain("media(grid)")), BLUE, "second branch");
    assert.equal(color("@when media(grid) { a { color: red } } @else media(hover) { a { color: red } } @else { a { color: blue } }"), BLUE,
        "last fallback");
    assert.equal(color("@media screen { a { color: red } } @else { a { color: blue } }"), BLUE, "after @media");
    assert.equal(color("@supports (frobnicate: 1) { a { color: red } } @else { a { color: blue } }"), BLUE, "after @supports");
    assert.equal(color("r { container-type: inline-size } @container (width > 9999px) { a { color: red } } @else { a { color: blue } }"), BLUE,
        "after @container");
    assert.equal(color("a { color: red } @media screen { a { color: red } } b { color: red } @else { a { color: blue } }"), RED,
        "another rule ends the chain");
    assert.equal(color("a { color: blue } @else { a { color: red } }"), BLUE, "outside a chain it is invalid");
    assert.equal(color("@when media(grid) { a { color: red } } /* c */ @else { a { color: blue } }"), BLUE, "comments may separate");
    assert.equal(color("@when media(grid) { } @else { a { color: blue } } @else { a { color: red } }"), BLUE,
        "nothing after a branch that always holds");
    assert.equal(color("@when media(color) { a { color: blue } } @else media(grid) { } @else { a { color: red } }"), BLUE,
        "a branch that held stops all that follow");
});
