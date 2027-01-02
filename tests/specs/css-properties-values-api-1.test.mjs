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

class Registered {
    side(runner, syntax, value) {
        const page = runner.render({
            xml: "<r><p/></r>",
            css: "@property --w { syntax: \"" + syntax + "\"; inherits: false; initial-value: right }"
                + " p { display: block; height: 10px; width: 100px; background: red; --w: " + value + "; float: var(--w) }"
        }).page();
        return page.box("#ff0000").x;
    }

    width(runner, rule, css = "") {
        const page = runner.render({
            xml: "<r><p/></r>", css: rule + " p { display: block; height: 10px; background: red; width: var(--w, 70px) } " + css
        }).page();
        return page.box("#ff0000").width;
    }

    rule(body) {
        return "@property --w { " + body + " }";
    }
}

const suite = new SpecSuite("css-properties-values-api-1");
const registered = new Registered();
const LENGTH = "syntax: \"<length>\"; inherits: false; initial-value: 40px";

suite.test("@property", "registers a custom property", (runner) => {
    const rule = registered.rule(LENGTH);
    Expect.near(registered.width(runner, rule), 40, "initial value");
    Expect.near(registered.width(runner, rule, "p { --w: 100px }"), 100, "set");
    Expect.near(registered.width(runner, rule, "p { --w: red }"), 40, "invalid at computed value time");
    Expect.near(registered.width(runner, rule, "@property --w { " + LENGTH.replace("40px", "50px") + " }"), 50, "the last rule wins");
});

suite.test("@property / syntax", "gives the grammar of the value", (runner) => {
    const rule = (syntax, initial) => registered.rule("syntax: \"" + syntax + "\"; inherits: false; initial-value: " + initial);
    const set = (syntax, initial, value) => registered.width(runner, rule(syntax, initial), "p { --w: " + value + " }");
    Expect.near(set("<length> | auto", "40px", "auto"), 400, "alternative keyword");
    Expect.near(set("<percentage>", "10%", "50%"), 200, "percentage");
    Expect.near(set("<length-percentage>", "40px", "calc(25% + 1px)"), 101, "length or percentage");
    Expect.near(set("<length>", "40px", "50%"), 40, "percentage is not a length");
    Expect.near(set("*", "40px", "90px"), 90, "universal");
    const without = registered.rule("inherits: false; initial-value: 40px");
    Expect.near(registered.width(runner, without), 70, "syntax is required");
    Expect.near(registered.width(runner, registered.rule("syntax: \"<nonsense>\"; inherits: false; initial-value: 40px")), 70, "unknown type");
});

suite.test("@property / syntax", "supports data types, keywords, combinators and multipliers", (runner) => {
    const rule = (syntax, initial) => registered.rule("syntax: \"" + syntax + "\"; inherits: false; initial-value: " + initial);
    const set = (syntax, initial, value, use) => registered.width(runner, rule(syntax, initial), "p { --w: " + value + "; " + (use ?? "") + " }");
    Expect.near(set("<integer>", "40", "90", "width: calc(var(--w) * 1px)"), 90, "integer");
    Expect.near(set("<integer>", "40", "9.5", "width: calc(var(--w) * 1px)"), 40, "not an integer");
    Expect.near(set("<number>", "40", "9.5", "width: calc(var(--w) * 10px)"), 95, "number");
    Expect.near(set("<length>#", "40px", "10px, 90px", "width: max(var(--w))"), 90, "comma list");
    Expect.near(set("<length>#", "40px", "10px 90px", "width: max(var(--w))"), 40, "spaces do not make a comma list");
    Expect.near(set("<length>+", "0px", "0px 20px", "width: 100px; margin: var(--w)"), 100, "space list");
    Expect.near(registered.side(runner, "left | right", "left"), 0, "keywords");
    const page = runner.render({
        xml: "<r><p/></r>",
        css: "@property --c { syntax: \"<color>\"; inherits: false; initial-value: red } p { display: block; height: 10px; --c: 12px; background: var(--c) }"
    }).page();
    Expect.color(page.colorAt(10, 5), "#ff0000", "a value that is not a color gives the initial one");
    for (const syntax of ["<transform-list>+", "<length> |", "<length>!", ""]) {
        Expect.near(registered.width(runner, rule(syntax, "40px")), 70, "invalid syntax " + syntax);
    }
});

suite.test("@property / syntax", "names the other data types", (runner) => {
    // A registered property always has a value, so the fallback is not used and the width it gives is invalid.
    for (const [syntax, initial] of [["<angle>", "0deg"], ["<time>", "0s"], ["<resolution>", "96dpi"], ["<custom-ident>", "name"],
        ["<url>", "url(a.png)"], ["<image>", "linear-gradient(red, red)"], ["<transform-function>", "scale(1)"],
        ["<transform-list>", "scale(1) rotate(1deg)"]]) {
        const page = runner.render({
            xml: "<r><p/></r>",
            css: "@property --v { syntax: \"" + syntax + "\"; inherits: false; initial-value: " + initial + " }"
                + " p { display: block; height: 10px; background: red; width: var(--v, 100px) }"
        }).page();
        Expect.near(page.box("#ff0000").width, 400, syntax + " is a valid registration");
    }
    const rotated = runner.render({
        xml: "<r><p/></r>",
        css: "@property --a { syntax: \"<angle>\"; inherits: false; initial-value: 90deg } p { display: block; width: 40px; height: 10px;"
            + " background: red; --a: 3px; rotate: var(--a) }"
    }).page();
    Expect.box(rotated.box("#ff0000"), { width: 10, height: 40 }, "a value of another type gives the initial angle");
});

suite.test("@property / syntax", "parses the syntax string as section 5 says", (runner) => {
    const rule = (syntax, initial) => registered.rule("syntax: \"" + syntax + "\"; inherits: false; initial-value: " + initial);
    const set = (syntax, initial, value, use) => registered.width(runner, rule(syntax, initial), "p { --w: " + value + "; " + (use ?? "") + " }");
    Expect.near(set(" <length> ", "40px", "90px"), 90, "surrounding space is stripped");
    Expect.near(set("<length>|auto", "40px", "90px"), 90, "no space around the bar");
    Expect.near(set("foo | <color># | <integer>", "foo", "90", "width: calc(var(--w) * 1px)"), 90, "several alternatives");
    Expect.near(registered.side(runner, "left | right", "Left"), 300, "identifiers are case sensitive");
    Expect.near(set("<length> | <percentage>", "40px", "calc(25% + 1px)"), 40, "no mix of length and percentage");
    for (const syntax of ["* | <length>", "<length> | *", "*+", "<length> +", "<transform-list>#", "<length>++", "<length> <color>",
        "| <length>", "inherit", "default", "1a", "<length", "<le ngth>", "<LENGTH>", "<string>", "<length> | "]) {
        Expect.near(registered.width(runner, rule(syntax, "40px")), 70, "invalid syntax " + syntax);
    }
    Expect.near(registered.side(runner, "l\\\\65 ft | right", "left"), 0, "escaped identifier");
});

suite.test("@property / syntax", "accepts a comma-separated list of colors", (runner) => {
    const page = runner.render({
        xml: "<r><p/></r>",
        css: "@property --c { syntax: \"<color>#\"; inherits: false; initial-value: red }"
            + " p { display: block; height: 10px; --c: blue, lime; background: linear-gradient(var(--c)) }"
    }).page();
    const top = page.colorAt(10, 1);
    const bottom = page.colorAt(10, 9);
    assert.notDeepEqual(top, bottom);
});

suite.test(["@property / syntax", "@property / inherits"], "ignores a rule whose required descriptor is invalid", (runner) => {
    for (const body of ["syntax: <length>; inherits: false; initial-value: 40px",
        "syntax: \"<length>\"; inherits: yes; initial-value: 40px"]) {
        Expect.near(registered.width(runner, registered.rule(body)), 70, body);
    }
});

suite.test("@property / syntax", "is checked at computed value time, not at parse time", (runner) => {
    const rule = registered.rule(LENGTH);
    Expect.near(registered.width(runner, rule, "p { --w: 100px } p { --w: red }"), 40, "the invalid later value replaces the valid one");
    Expect.near(registered.width(runner, rule, "@supports (--w: red) { p { width: 90px } }"), 90, "any value is supported");
});

suite.test("@property", "accepts the CSS-wide keywords", (runner) => {
    const rule = (inherits) => registered.rule("syntax: \"<length>\"; inherits: " + inherits + "; initial-value: 40px");
    const parent = "r { --w: 100px } ";
    Expect.near(registered.width(runner, rule("true"), parent + "p { --w: unset }"), 100, "unset inherits");
    Expect.near(registered.width(runner, rule("false"), parent + "p { --w: unset }"), 40, "unset takes the initial value");
    Expect.near(registered.width(runner, rule("true"), parent + "p { --w: initial }"), 40, "initial");
    Expect.near(registered.width(runner, rule("false"), "p { --w: 90px } p { --w: revert }"), 40, "revert drops the author value");
});

suite.test("@property", "substitutes the computed value and checks the fallback", (runner) => {
    const rule = registered.rule(LENGTH);
    Expect.near(registered.width(runner, rule, "p { font-size: 10px; --w: 8em; --y: var(--w); width: var(--y) }"), 80, "computed value");
    Expect.near(registered.width(runner, rule, "p { width: var(--w, 90px) }"), 40, "matching fallback is not used");
    Expect.near(registered.width(runner, rule, "p { width: var(--w, red) }"), 400, "a fallback outside the syntax invalidates");
});

suite.test("@property", "breaks a cycle through font-relative units", (runner) => {
    const page = runner.render({
        xml: "<r><p/></r>",
        css: registered.rule(LENGTH) + " p { display: block; --w: 10em; font-size: var(--w); height: 1em; width: var(--w); background: red }"
    }).page();
    Expect.box(page.box("#ff0000"), { width: 40, height: 20 }, "initial value and inherited font size");
});

suite.test("@property / syntax", "resolves a registered url against its own style sheet", (runner) => {
    const image = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"40\"><rect width=\"40\" height=\"40\" fill=\"red\"/></svg>";
    const page = runner.render({
        xml: "<r><p/></r>",
        base: false,
        files: {
            "sub/a.css": "@property --u { syntax: \"<url>\"; inherits: false; initial-value: url(none.png) } p { --u: url(red.svg) }",
            "sub/red.svg": image
        },
        css: "@import \"sub/a.css\"; @page { size: 400px 600px; margin: 0 }"
            + " r { display: block } p { display: block; width: 40px; height: 40px; background-image: var(--u) }"
    }).page();
    Expect.color(page.colorAt(20, 20), "#ff0000", "the image next to the imported sheet");
});

suite.test("@property", "needs a dashed name and ignores unknown descriptors", (runner) => {
    Expect.near(registered.width(runner, "@property w { " + LENGTH + " }"), 70, "name");
    Expect.near(registered.width(runner, registered.rule(LENGTH + "; initial: 90px")), 40, "unknown descriptor");
    Expect.near(registered.width(runner, registered.rule("syntax: \"*\"; inherits: false"), "r { --w: 100px }"), 70, "universal syntax without a value");
});

suite.test("@property / inherits", "says whether the value is inherited", (runner) => {
    const rule = (inherits) => registered.rule("syntax: \"<length>\"; inherits: " + inherits + "; initial-value: 40px");
    Expect.near(registered.width(runner, rule("true"), "r { --w: 100px }"), 100, "true");
    Expect.near(registered.width(runner, rule("false"), "r { --w: 100px }"), 40, "false");
    Expect.near(registered.width(runner, rule("false"), "r { --w: 100px } p { --w: inherit }"), 100, "inherit");
    Expect.near(registered.width(runner, rule("true"), "r { --w: 2em } p { font-size: 10px }"), 40, "computed where it is declared");
    Expect.near(registered.width(runner, registered.rule("syntax: \"<length>\"; initial-value: 40px")), 70, "required");
});

suite.test("@property / initial-value", "is the value when none is set", (runner) => {
    Expect.near(registered.width(runner, registered.rule("syntax: \"<length>\"; inherits: false")), 70, "required with a syntax");
    Expect.near(registered.width(runner, registered.rule("syntax: \"*\"; inherits: false")), 70, "not required for *");
    Expect.near(registered.width(runner, registered.rule("syntax: \"<length>\"; inherits: false; initial-value: red")), 70, "wrong type");
    Expect.near(registered.width(runner, registered.rule("syntax: \"<length>\"; inherits: false; initial-value: 2em")), 70,
        "depends on the element");
    assert.equal(registered.width(runner, registered.rule(LENGTH), "p { --w: 100px; --w: initial }"), 40);
});

suite.test("@property / initial-value", "must be computationally independent", (runner) => {
    for (const initial of ["2rem", "var(--x)", "1lh"]) {
        const rule = registered.rule("syntax: \"<length>\"; inherits: false; initial-value: " + initial);
        Expect.near(registered.width(runner, rule, "r { --x: 10px }"), 70, initial);
    }
});

suite.test("@property", "takes the last valid rule of the active style sheets, by its case-sensitive name", (runner) => {
    const rule = registered.rule(LENGTH);
    Expect.near(registered.width(runner, rule + " @property --w { syntax: \"<length>\"; initial-value: 90px }"), 40, "a later invalid rule");
    Expect.near(registered.width(runner, rule.replace("--w", "--W")), 70, "another name");
    Expect.near(registered.width(runner, "@media print { " + rule + " }"), 40, "print");
    Expect.near(registered.width(runner, "@media screen { " + rule + " }"), 70, "screen");
});

suite.test("@property", "breaks cycles through line-height and root units", (runner) => {
    const box = (css) => runner.render({
        xml: "<r><p/></r>", css: registered.rule(LENGTH) + " p { display: block; height: 10px; width: var(--w); background: red } " + css
    }).page().box("#ff0000");
    Expect.near(box("p { --w: 2lh; line-height: var(--w) }").width, 40, "lh");
    Expect.near(box("r { --w: 2rem; font-size: var(--w) }").width, 40, "rem at the root");
});
