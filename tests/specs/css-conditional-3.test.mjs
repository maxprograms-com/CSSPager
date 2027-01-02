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

const RED = "1,0,0";
const BLUE = "0,0,1";
const BLACK = "0,0,0";
const TRUE_GROUPS = ["@media print", "@supports (color: red)"];
const FALSE_GROUPS = ["@media screen", "@supports (frobnicate: 1)"];
const SHADOW = "box-shadow: 0 0 2px black inset";

class Groups {
    page(runner, css, xml = "<r><a>x</a></r>") {
        return runner.render({ xml, css }).page();
    }

    ink(page, text = "x") {
        return page.find(text).glyphs[0].color.rgb.join();
    }

    color(runner, css, xml) {
        return this.ink(this.page(runner, css, xml));
    }

    bare(runner, css, xml = "<r><a>x</a></r>") {
        return this.ink(runner.render({ xml, css, base: false, files: { "red.css": "a { color: red }" } }).page());
    }

    truth(runner, cases, glue = " {") {
        const names = cases.map((unused, i) => "c" + i);
        const rules = cases.map(([prelude], i) => {
            const groups = Array.isArray(prelude) ? prelude : [prelude];
            return groups.map((group) => group + glue).join(" ") + " c" + i + " { color: red } " + "}".repeat(groups.length);
        });
        const page = this.page(runner, "@page { size: 400px 2000px } c0, z" + names.map((name) => ", " + name).join("")
            + " { display: block }\n" + rules.join("\n") + "\nz { color: blue }",
            "<r>" + names.map((name) => "<" + name + ">x</" + name + ">").join("") + "<z>end</z></r>");
        const lines = page.lines();
        assert.equal(lines.length, cases.length + 1, "one line for each condition and one for the end");
        cases.forEach(([prelude, expected], i) => {
            const label = Array.isArray(prelude) ? prelude.join(" { ") : prelude;
            assert.equal(lines[i].glyphs[0].color.rgb.join(), expected ? RED : BLACK, label);
        });
        assert.equal(this.ink(page, "end"), BLUE, "the rule after the groups");
    }

    supports(runner, cases) {
        this.truth(runner, cases.map(([condition, expected]) => ["@supports " + condition, expected]));
    }

    alone(runner, cases) {
        // A condition with unusual tokens gets its own style sheet, so that one failure cannot swallow the other cases.
        for (const entry of cases) {
            this.supports(runner, [entry]);
        }
    }

    inEach(check) {
        for (const group of TRUE_GROUPS) {
            check(group, true);
        }
        for (const group of FALSE_GROUPS) {
            check(group, false);
        }
    }
}

const suite = new SpecSuite("css-conditional-3");
const groups = new Groups();

suite.test("@media", "applies the rules inside for the print medium and not for others (§2 example)", (runner) => {
    const xml = "<r><navigation>menu</navigation><a>x</a></r>";
    const rule = " { navigation { display: none } }";
    assert.deepEqual(groups.page(runner, "@media print" + rule, xml).strings(), ["x"], "print");
    assert.deepEqual(groups.page(runner, "@media screen" + rule, xml).strings(), ["menux"], "screen");
});

suite.test(["@media", "@supports"], "rules inside act as though they were at the place of the group rule (§2)", (runner) => {
    for (const group of TRUE_GROUPS) {
        assert.equal(groups.color(runner, "a { color: blue } " + group + " { a { color: red } }"), RED, "after another rule, " + group);
        assert.equal(groups.color(runner, group + " { a { color: red } } a { color: blue }"), BLUE, "before another rule, " + group);
        assert.equal(groups.color(runner, group + " { a { color: red } } " + group + " { a { color: blue } }"), BLUE, "two groups, " + group);
    }
});

suite.test(["@media", "@supports"], "the group adds no specificity to the rules inside (§2)", (runner) => {
    for (const group of TRUE_GROUPS) {
        assert.equal(groups.color(runner, "r a { color: blue } " + group + " { a { color: red } }"), BLUE, "weaker inside, " + group);
        assert.equal(groups.color(runner, group + " { r a { color: red } } a { color: blue }"), RED, "stronger inside, " + group);
    }
});

suite.test("@media", "nested in @media applies when both conditions are true (§2 example)", (runner) => {
    // CSS Paged Media 3, 7.1: media queries do not honor size, they take the sheet chosen without @page rules, here one of 21cm.
    const check = (size, medium, limit, applies) => {
        const page = groups.page(runner, "@page { size: " + size + " 10cm } note { display: block; float: right } @media " + medium
            + " { @media (max-width: " + limit + ") { note { float: none } } }", "<r><note>x</note></r>");
        Expect.near(page.find("x").x, applies ? 0 : page.width - 12, medium + " and " + limit + " on a page of " + size);
    };
    for (const size of ["8cm", "13cm"]) {
        check(size, "print", "22cm", true);
        check(size, "print", "12cm", false);
        check(size, "screen", "22cm", false);
    }
});

suite.test(["@media", "@supports"], "nested groups apply only when every condition is true (§2)", (runner) => {
    const [media, supports] = TRUE_GROUPS;
    const [screen, unsupported] = FALSE_GROUPS;
    const narrow = "@media (max-width: 22cm)";
    const wide = "@media (min-width: 23cm)";
    groups.truth(runner, [[[media, supports], true], [[media, unsupported], false], [[screen, supports], false], [[screen, unsupported], false],
        [[supports, media], true], [[supports, screen], false], [[unsupported, media], false], [[supports, supports], true],
        [[supports, unsupported], false], [[unsupported, supports], false], [[media, supports, narrow], true], [[screen, supports, narrow], false],
        [[media, unsupported, narrow], false], [[media, supports, wide], false]]);
});

suite.test("@font-face", "inside a group rule counts only when the condition is true (§2, §3)", (runner) => {
    const face = " { @font-face { font-family: Late; src: url(\"" + runner.fontUrl("NotoSans-Regular.ttf") + "\") } } ";
    groups.inEach((group, applies) => {
        const page = groups.page(runner, group + face + "a, b { display: block } a { font-family: Late, Mono } b { font-family: "
            + (applies ? "Sans" : "Mono") + " }", "<r><a>mmmm</a><b>mmmm</b></r>");
        const [tested, wanted] = page.lines();
        Expect.near(tested.end - tested.x, wanted.end - wanted.x, group);
    });
});

suite.test("@page", "inside a group rule counts only when the condition is true (§2, §3)", (runner) => {
    groups.inEach((group, applies) => {
        const page = groups.page(runner, group + " { @page { size: 200px 300px } }");
        Expect.near(page.width, applies ? 200 : 400, "width, " + group);
        Expect.near(page.height, applies ? 300 : 600, "height, " + group);
    });
});

suite.test("@counter-style", "inside a group rule counts only when the condition is true (§2, §3)", (runner) => {
    groups.inEach((group, applies) => {
        const page = groups.page(runner, group + " { @counter-style marks { system: cyclic; symbols: \"@\"; suffix: \"\" } } "
            + "r { counter-reset: n 1 } a::before { content: counter(n, marks) }");
        assert.deepEqual(page.strings(), [applies ? "@x" : "1x"], group);
    });
});

suite.test("@layer", "blocks and statements inside a group rule count only when the condition is true (§2, §3)", (runner) => {
    groups.inEach((group, applies) => {
        assert.equal(groups.color(runner, group + " { @layer one { a { color: red } } }"), applies ? RED : BLACK, "block, " + group);
        assert.equal(groups.color(runner, "a { color: blue } " + group + " { @layer one { a { color: red } } }"), BLUE,
            "a layer is weaker than unlayered styles, " + group);
        assert.equal(groups.color(runner, group + " { @layer two, one; } @layer one { a { color: red } } @layer two { a { color: blue } }"),
            applies ? RED : BLUE, "statement, " + group);
    });
});

suite.test("@scope", "inside a group rule counts only when the condition is true (§2, §3)", (runner) => {
    groups.inEach((group, applies) => {
        assert.equal(groups.color(runner, group + " { @scope (r) { a { color: red } } }"), applies ? RED : BLACK, group);
        assert.equal(groups.color(runner, group + " { @scope (other) { a { color: red } } }"), BLACK, "no scope root, " + group);
    });
});

suite.test("@container", "inside a group rule counts only when the condition is true (§2, §3)", (runner) => {
    const container = "r { container-type: inline-size } ";
    groups.inEach((group, applies) => {
        assert.equal(groups.color(runner, container + group + " { @container (width > 100px) { a { color: red } } }"), applies ? RED : BLACK, group);
        assert.equal(groups.color(runner, container + group + " { @container (width > 9999px) { a { color: red } } }"), BLACK,
            "false container query, " + group);
    });
});

suite.test("@property", "inside a group rule counts only when the condition is true (§2, §3)", (runner) => {
    groups.inEach((group, applies) => {
        assert.equal(groups.color(runner, group + " { @property --c { syntax: \"<color>\"; inherits: false; initial-value: red } } "
            + "a { color: var(--c, blue) }"), applies ? RED : BLUE, group);
    });
});

suite.test(["@media", "@supports"], "an invalid or unknown rule inside does not invalidate the group (§3)", (runner) => {
    for (const group of TRUE_GROUPS) {
        for (const rule of ["@frobnicate { a { color: blue } }", "@frobnicate x;", "a:nonsense { color: blue }", "a & & > { color: blue }",
            "@supports color: red { a { color: blue } }", "@supports { a { color: blue } }"]) {
            assert.equal(groups.color(runner, group + " { " + rule + " a { color: red } }"), RED, "before, " + group + ", " + rule);
            assert.equal(groups.color(runner, group + " { a { color: red } " + rule + " }"), RED, "after, " + group + ", " + rule);
        }
    }
});

suite.test("@namespace", "an undeclared prefix inside a group drops its rule, a declared one matches (§3)", (runner) => {
    const xml = "<r xmlns:p=\"urn:x\"><p:a>x</p:a></r>";
    for (const group of TRUE_GROUPS) {
        assert.equal(groups.bare(runner, "@namespace p url(\"urn:x\"); " + group + " { p|a { color: red } }", xml), RED, "declared, " + group);
        assert.equal(groups.bare(runner, group + " { p|a { color: red } }", xml), BLACK, "undeclared, " + group);
        assert.equal(groups.color(runner, group + " { a { color: red } n|a { color: blue } }"), RED, "the other rule stays, " + group);
    }
});

suite.test(["@media", "@supports"], "are allowed wherever style rules are (§4)", (runner) => {
    for (const group of TRUE_GROUPS) {
        const block = group + " { a { color: red } }";
        for (const css of [block, "b { color: blue } " + block + " b { color: blue }", "@layer one { b { color: blue } " + block + " }",
            "@scope (r) { b { color: blue } " + block + " }", "@media print { b { color: blue } " + block + " }",
            "@supports (color: red) { b { color: blue } " + block + " }"]) {
            assert.equal(groups.color(runner, css), RED, css);
        }
    }
});

suite.test("@import", "is invalid after a group rule, whatever its condition or contents (§4)", (runner) => {
    const load = " @import url(\"red.css\");";
    assert.equal(groups.bare(runner, load), RED, "alone");
    for (const group of [...TRUE_GROUPS, ...FALSE_GROUPS]) {
        assert.equal(groups.bare(runner, group + " { }" + load), BLACK, "empty " + group);
        assert.equal(groups.bare(runner, group + " { b { color: blue } }" + load), BLACK, group);
    }
});

suite.test("@import", "is invalid inside @supports (§4)", (runner) => {
    assert.equal(groups.bare(runner, "@supports (color: red) { @import url(\"red.css\"); }"), BLACK);
});

suite.test("@import", "may follow an @supports rule that is invalid, since such a rule is ignored (§4, §6)", (runner) => {
    for (const condition of ["color: red", "(color: red) and (width: 1px) or (color: red)", ""]) {
        assert.equal(groups.bare(runner, "@supports " + condition + " { } @import url(\"red.css\");"), RED, "@supports " + condition);
    }
});

suite.test("@namespace", "is invalid after and inside a group rule (§4)", (runner) => {
    const xml = "<r xmlns:p=\"urn:x\"><p:a>x</p:a></r>";
    const declaration = "@namespace p url(\"urn:x\");";
    const rule = " p|a { color: red }";
    assert.equal(groups.bare(runner, declaration + rule, xml), RED, "alone");
    for (const group of [...TRUE_GROUPS, ...FALSE_GROUPS]) {
        assert.equal(groups.bare(runner, group + " { } " + declaration + rule, xml), BLACK, "after " + group);
        assert.equal(groups.bare(runner, group + " { " + declaration + " }" + rule, xml), BLACK, "inside " + group);
    }
});

suite.test("@charset", "after a group rule is ignored and the rules that follow apply (§4)", (runner) => {
    for (const group of TRUE_GROUPS) {
        assert.equal(groups.bare(runner, group + " { } @charset \"utf-8\"; a { color: red }"), RED, group);
    }
});

suite.test("@media", "is case-insensitive and needs white space only where tokens require it (§5)", (runner) => {
    const cases = [["@media print", true], ["@MEDIA print", true], ["@media PRINT", true], ["@media/**/print", true],
        ["@media(min-width: 1px)", true], ["@media print and (min-width: 1px)", true], ["@media print and(min-width: 1px)", false],
        ["@media (min-width: 1px)and (max-width: 999px)", true], ["@media not (min-width: 999px)", true],
        ["@media not(min-width: 999px)", false]];
    groups.truth(runner, cases);
    groups.truth(runner, cases, "{");
});

suite.test("@media", "has the condition of its media query list (§5 example)", (runner) => {
    const place = (width, group) => groups.page(runner, "@page { size: " + width + "px 600px } " + group
        + " { navigation { float: left; width: 10em } }", "<r><navigation>n</navigation>x</r>").find("x").x;
    const list = (screen, print) => "@media screen and (min-width: " + screen + "em), print and (min-width: " + print + "em)";
    // The default sheet is about 50 times the initial font size of 16px wide, whatever size the @page rule gives.
    for (const width of [400, 1200]) {
        Expect.near(place(width, list(35, 40)), 200, "the example on a page of " + width);
        Expect.near(place(width, list(35, 60)), 12, "wide enough for screen only, on a page of " + width);
        Expect.near(place(width, list(60, 60)), 12, "narrower than both, on a page of " + width);
    }
    Expect.near(place(400, list(60, 45)), 200, "the font size of the root element does not count");
});

suite.test("@media", "is true when any query of the list is true (§5)", (runner) => {
    groups.truth(runner, [["@media screen, print", true], ["@media print, screen", true], ["@media screen, speech", false],
        ["@media screen, (min-width: 9999px)", false], ["@media (min-width: 9999px), (min-width: 1px)", true], ["@media &bad, print", true],
        ["@media", true], ["@media print, print", true]]);
});

suite.test("@supports", "applies its rules when display: flex is supported (§6 examples)", (runner) => {
    const css = "@supports ( display: flex ) { body, navigation, content { display: flex } navigation { background: blue; color: white } "
        + "article { background: white; color: black } } "
        + "@supports not ( display: flex ) { body { width: 100%; height: 100%; background: white; color: black } "
        + "navigation { width: 25% } article { width: 75% } }";
    const page = groups.page(runner, css, "<r><body><navigation>n</navigation><article>x</article></body></r>");
    Expect.box(page.box("#0000ff"), { x: 0, y: 0, width: 12, height: 20 }, "navigation");
    assert.equal(groups.ink(page, "n"), "1,1,1");
    assert.equal(groups.ink(page, "x"), BLACK);
    Expect.near(page.find("x").x, 12, "the article is beside the navigation");
});

suite.test("@supports", "tests the prefixed versions of box-shadow with or (§6 example)", (runner) => {
    const shadow = (prefix) => "( " + prefix + SHADOW + " )";
    const css = "noticebox { display: block; margin: 20px; border: 1px solid black; padding: 1px } @supports " + shadow("") + " or "
        + shadow("-moz-") + " or " + shadow("-webkit-") + " or " + shadow("-o-") + " { noticebox { -moz-" + SHADOW + "; -webkit-" + SHADOW
        + "; -o-" + SHADOW + "; " + SHADOW + "; border: none; padding: 2px } }";
    const page = groups.page(runner, css, "<r><noticebox>x</noticebox></r>");
    Expect.near(page.find("x").x, 22, "padding of 2px and no border");
    const edge = page.seenAt(200, 20.5)[0];
    assert.ok(edge > 0.1 && edge < 0.98, "a blurred shadow and no solid border at the edge, got " + edge);
    groups.supports(runner, [["(-moz-" + SHADOW + ") or (-o-" + SHADOW + ")", false]]);
});

suite.test("@supports", "does not mix operators without parentheses (§6 example)", (runner) => {
    const [yes, no] = ["(color: red)", "(frobnicate: 1)"];
    const rotate = "(transform: rotate(10deg))";
    groups.supports(runner, [[yes + " or " + no + " and " + rotate, false], ["(" + yes + " or " + no + ") and " + rotate, true],
        [yes + " or (" + no + " and " + rotate + ")", true], ["(" + yes + " or " + no + ") and " + no, false],
        [yes + " or (" + no + " and " + no + ")", true], [yes + " and " + yes + " or " + yes, false], ["not " + no + " and " + yes, false],
        ["not " + no + " or " + yes, false], [yes + " and not " + no, false], [yes + " or not " + no, false],
        [yes + " and (not " + no + ")", true], ["(not " + no + ") and " + yes, true], [no + " or (not " + no + ")", true]]);
});

suite.test("@supports", "negates one parenthesized term (§6)", (runner) => {
    groups.supports(runner, [["not (frobnicate: 1)", true], ["not (color: red)", false], ["not not (color: red)", false],
        ["not (not (color: red))", true], ["not (not (frobnicate: 1))", false], ["not ((color: red) and (frobnicate: 1))", true],
        ["not ((color: red) or (frobnicate: 1))", false]]);
});

suite.test("@supports", "and is true when all terms are, or is false when all terms are false (§6)", (runner) => {
    const [yes, no] = ["(color: red)", "(frobnicate: 1)"];
    groups.supports(runner, [[[yes, yes, yes].join(" and "), true], [[no, yes, yes].join(" and "), false], [[yes, no, yes].join(" and "), false],
        [[yes, yes, no].join(" and "), false], [[no, no, no].join(" and "), false], [[no, no, no].join(" or "), false],
        [[yes, no, no].join(" or "), true], [[no, yes, no].join(" or "), true], [[no, no, yes].join(" or "), true],
        [[yes, yes, yes].join(" or "), true]]);
});

suite.test("@supports", "takes no commas or spaces in place of and and or (§6)", (runner) => {
    groups.supports(runner, [["(color: red), (color: red)", false], ["(color: red) (color: red)", false], ["(color: red)(color: red)", false],
        ["(color: red) & (color: red)", false], ["(color: red) and", false], ["(color: red) or", false], ["and (color: red)", false],
        ["or (color: red)", false], ["(color: red) and and (color: red)", false], ["(color: red) xor (color: red)", false]]);
});

suite.test("@supports", "needs the declaration in parentheses (§6 example)", (runner) => {
    groups.supports(runner, [["display: flex", false], ["(display: flex)", true], ["not frobnicate: 1", false], ["(color: red) and color: red", false],
        ["color: red and (color: red)", false], ["(color: red) or color: red", false]]);
});

suite.test("@supports", "allows extra parentheses (§6 example)", (runner) => {
    groups.supports(runner, [["((display: flex))", true], ["(((( display: flex ))))", true], ["((frobnicate: 1))", false],
        ["(((frobnicate: 1)))", false], ["not ((frobnicate: 1))", true], ["((color: red) and (display: flex))", true],
        ["(((color: red)) or ((frobnicate: 1)))", true]]);
});

suite.test("@supports", "allows !important, which does not change validity (§6 example)", (runner) => {
    groups.supports(runner, [["(display: flex !important)", true], ["(color: red ! important)", true], ["(color: red!IMPORTANT)", true],
        ["(color: nonsense !important)", false], ["(frobnicate: 1 !important)", false], ["not (color: nonsense !important)", true],
        ["(color: red !nonsense)", false], ["not (color: red !nonsense)", true], ["(color: red !important !important)", false],
        ["(color: !important)", false]]);
});

suite.test("@supports", "what fits only the general form is false and not invalid (§6)", (runner) => {
    groups.alone(runner, [["frob(x)", false], ["not frob(x)", true], ["frob()", false], ["not frob()", true], ["()", false], ["not ()", true],
        ["(frob)", false], ["not (frob)", true], ["(color red)", false], ["not (color red)", true], ["(color: red;)", false],
        ["not (color: red;)", true], ["not (a [b] (c) {d: e;} f(g))", true], ["not not(frobnicate: 1)", true],
        ["not ((color: red) or (color: red) and (color: red))", true], ["frob(x) or (color: red)", true], ["frob(x) and (color: red)", false]]);
});

suite.test("@supports", "with unbalanced brackets is invalid (§6)", (runner) => {
    groups.alone(runner, [["not (color: ])", false], ["not frob(])", false], ["(color: red) or (frob ])", false], ["not (--x: ])", false]]);
});

suite.test("@supports", "keywords and property names are case-insensitive (§6)", (runner) => {
    groups.truth(runner, [["@SUPPORTS (color: red)", true], ["@supports NOT (frobnicate: 1)", true],
        ["@supports (color: red) AND (display: block)", true], ["@supports (color: red) And (frobnicate: 1)", false],
        ["@supports (frobnicate: 1) OR (color: red)", true], ["@supports (COLOR: RED)", true]]);
});

suite.test("@supports", "needs white space only where tokens require it (§6)", (runner) => {
    const cases = [["@supports(color: red)", true], ["@supports (color:red)", true], ["@supports ( color : red )", true],
        ["@supports (color: red)and (display: block)", true], ["@supports (frobnicate: 1)or (color: red)", true],
        ["@supports not/**/(frobnicate: 1)", true], ["@supports (color: red) and/**/(display: block)", true],
        ["@supports/**/(color: red)", true], ["@supports\n\t(color:\n\tred)\n\tand\n\t(display: block)", true],
        ["@supports not(frobnicate: 1)", false], ["@supports (color: red) and(display: block)", false],
        ["@supports (frobnicate: 1) or(color: red)", false]];
    groups.truth(runner, cases);
    groups.truth(runner, cases, "{");
});

suite.test("@supports", "that is invalid is ignored with all its contents, and what follows applies (§6)", (runner) => {
    for (const condition of ["", "color: red", "(color: red) and (color: red) or (color: red)", "(color: red) and"]) {
        const page = groups.page(runner, "a { color: blue } @supports " + condition + " { a { color: red } @media print { a { color: red } } "
            + "@supports (color: red) { a { color: red } } @page { size: 200px 300px } } b { color: lime }", "<r><a>x</a><b>y</b></r>");
        assert.equal(groups.ink(page), BLUE, "contents, @supports " + condition);
        assert.equal(groups.ink(page, "y"), "0,1,0", "next rule, @supports " + condition);
        Expect.near(page.width, 400, "page width, @supports " + condition);
    }
});

suite.test(["@media", "@supports"], "without a block are invalid and end at the semicolon (§5, §6)", (runner) => {
    for (const group of TRUE_GROUPS) {
        assert.equal(groups.color(runner, group + "; a { color: red }"), RED, group);
        assert.equal(groups.bare(runner, group + "; @import url(\"red.css\");"), RED, group + " before @import");
    }
});

suite.test("@supports", "supports a declaration exactly when a style rule accepts it (§6.1)", (runner) => {
    for (const [value, width] of [["50px", 50], ["calc(1px + 2%)", 9], ["25%", 100], ["-1px", undefined], ["5", undefined],
        ["calc(1px + 2)", undefined], ["nonsense", undefined], ["50px 50px", undefined], ["50px nonsense", undefined], ["50px,", undefined]]) {
        const page = groups.page(runner, "a { display: block; background: #00ff00; width: 200px; width: " + value + " } @supports (width: " + value
            + ") { a { color: red } }");
        Expect.near(page.box("#00ff00").width, width ?? 200, "style rule, width: " + value);
        assert.equal(groups.ink(page), width === undefined ? BLACK : RED, "@supports (width: " + value + ")");
    }
});

suite.test("@supports", "needs support for every part of a compound value (§6.1)", (runner) => {
    for (const [before, declaration, x, supported] of [["border-left: 20px solid blue", "border-left: 10px solid blue", 10, true],
        ["border-left: 20px solid blue", "border-left: 10px solid nonsense", 20, false],
        ["border-left: 20px solid blue", "border-left: 10px solid blue blue", 20, false],
        ["padding: 20px", "padding: 1px 2px 3px 4px", 4, true], ["padding: 20px", "padding: 1px 2px 3px 4px 5px", 20, false],
        ["margin: 20px", "margin: 10px nonsense", 20, false], ["margin: 20px", "margin: 10px, 10px", 20, false]]) {
        const page = groups.page(runner, "a { display: block; " + before + "; " + declaration + " } @supports (" + declaration
            + ") { a { color: red } }");
        Expect.near(page.find("x").x, x, "style rule, " + declaration);
        assert.equal(groups.ink(page), supported ? RED : BLACK, "@supports (" + declaration + ")");
    }
});

suite.test("@supports", "discards a list with one invalid item (§6.1)", (runner) => {
    const value = "linear-gradient(#ff0000, #ff0000), nonsense";
    const page = groups.page(runner, "a { display: block; background: #0000ff; background: " + value + " }");
    Expect.color(page.colorAt(300, 10), "#0000ff", "style rule");
    groups.supports(runner, [["(background: " + value + ")", false], ["(background: linear-gradient(#ff0000, #ff0000), #0000ff)", true],
        ["(background: #ff0000, #0000ff)", false], ["(font-family: Mono, Sans)", true], ["(font-family: Mono,, Sans)", false]]);
});

suite.test("@supports", "accepts the CSS-wide keywords alone and no empty value (§6.1)", (runner) => {
    groups.supports(runner, [["(color: inherit)", true], ["(width: initial)", true], ["(width: unset)", true], ["(all: initial)", true],
        ["(all: red)", false], ["(margin: 1px inherit)", false], ["(color:)", false], ["(color: )", false], ["(: red)", false]]);
});

suite.test("@supports", "does not support descriptors, which no style rule accepts (§6.1)", (runner) => {
    groups.supports(runner, [["(src: url(x))", false], ["(size: 10px)", false], ["(font-display: swap)", false], ["(suffix: \"x\")", false],
        ["(symbols: \"x\")", false], ["(ascent-override: 90%)", false], ["(inherits: false)", false], ["not (font-display: swap)", true]]);
});

suite.test("@supports", "supports a custom property with any valid value (§6.1)", (runner) => {
    groups.alone(runner, [["(--x: red)", true], ["(--X: 1px solid nonsense)", true], ["(--x:)", true], ["(--x: initial)", true],
        ["(--x: {a: b})", true], ["(--x: [1] (2) f(3))", true], ["(--x: red !important)", true], ["(--x: a;b)", false], ["(--x: !)", false],
        ["not (--x: !)", true], ["(--x: a !nonsense)", false], ["(--x)", false]]);
});

suite.test("@supports", "tests declarations and combinations", (runner) => {
    groups.supports(runner, [["(color: red)", true], ["(frobnicate: 1)", false], ["(color: nonsense)", false], ["not (frobnicate: 1)", true],
        ["(color: red) and (display: block)", true], ["(color: red) and (frobnicate: 1)", false], ["(frobnicate: 1) or (color: red)", true],
        ["(color: red) and (display: block) or (color: red)", false], ["((frobnicate: 1) or (color: red)) and (display: block)", true],
        ["(--anything: whatever)", true]]);
});

suite.test("@supports", "follows the grammar, where what it does not know is false", (runner) => {
    groups.alone(runner, [["not frob(x)", true], ["not (frob)", true], ["(frob()) or (color: red)", true], ["((color: red))", true],
        ["(color: red !important)", true], ["(--empty:)", true], ["(color: var(--x))", true], ["(margin: 0 auto)", true],
        ["(color: red) and (display: block) and (width: 1px)", true], ["(frobnicate: 1) or (color: x) or (color: red)", true]]);
});

suite.test("@supports", "ignores invalid rules inside without losing the group", (runner) => {
    assert.equal(groups.color(runner, "@supports (color: red) { a:nonsense { color: blue } a { color: red } }"), RED);
    assert.equal(groups.color(runner, "@media print { @supports (color: red) { a { color: red } } }"), RED, "nested");
    assert.equal(groups.color(runner, "a { color: blue } @supports (color: red) and (width: 1px) or (color: red) { a { color: red } }"),
        BLUE, "and with or at one level is invalid");
});

suite.test("@supports", "requires declared namespace prefixes in a declaration (§3 examples)", (runner) => {
    const rule = "@supports (content: attr(x|href)) { a { color: red } }";
    assert.equal(groups.bare(runner, "@namespace x url(http://www.w3.org/1999/xlink); " + rule), RED, "declared");
    assert.equal(groups.bare(runner, "@supports (content: attr(n|tooltip)) { a { color: red } }"), BLACK, "undeclared");
});

suite.test("@supports", "an undeclared prefix makes the declaration unsupported and leaves the rule valid (§3, §6)", (runner) => {
    // The condition fits the grammar of §6, so the rule is not ignored, and not gives the negation of a false term.
    const at = (condition) => groups.bare(runner, "@supports " + condition + " { a { color: red } }");
    assert.equal(at("not (content: attr(n|tooltip))"), RED, "not");
    assert.equal(at("(content: attr(n|tooltip)) or (color: red)"), RED, "or");
    assert.equal(at("(content: attr(n|tooltip)) and (color: red)"), BLACK, "and");
});

suite.test("@supports", "needs parentheses and white space after its operators", (runner) => {
    groups.alone(runner, [["color: red", false], ["(color: red))", false], ["not(frobnicate: 1)", false],
        ["(color: red) and(display: block)", false], ["(color: red) or(display: block)", false], ["(display: flex !important)", true],
        ["( display: flex )", true], ["(-moz-box-shadow: 0 0 2px black inset)", false],
        ["(box-shadow: 0 0 2px black inset) or (-moz-box-shadow: 0 0 2px black inset)", true],
        ["(transition-property: color) or (animation-name: foo) and (color: red)", false]]);
});

suite.test("@media", "holds any top level rule and keeps the rules it does not know from spreading", (runner) => {
    assert.equal(groups.color(runner, "@media { a { color: red } }"), RED, "an empty query list is true");
    assert.equal(groups.color(runner, "@media print { @nonsense { } a { color: red } }"), RED, "unknown rule inside");
    assert.equal(groups.color(runner, "@media print { @media (max-width: 22cm) { a { color: red } } }"), RED, "both true");
    assert.equal(groups.color(runner, "@media print { @media (min-width: 23cm) { a { color: red } } }"), BLACK, "inner false");
    const page = groups.page(runner, "@media print { @page { size: 200px 300px } }");
    assert.equal(Math.round(page.width), 200, "@page inside");
});

suite.test("@media", "does not let @import follow or sit inside a conditional rule", (runner) => {
    assert.equal(groups.bare(runner, "@media print { } @import url(\"red.css\");"), BLACK, "after");
    assert.equal(groups.bare(runner, "@media print { @import url(\"red.css\"); }"), BLACK, "inside");
});
