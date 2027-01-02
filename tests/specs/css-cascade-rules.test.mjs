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

class Cascade {
    page(runner, head, css = "", files = {}, xml = "<r><a>x</a></r>") {
        // Imports must come before the base rules, so the style sheet is written whole here.
        return runner.render({ xml, files, base: false, css: (folder) => head + "\n" + runner.baseStyles(folder) + css }).page();
    }

    color(page, text = "x") {
        return page.find(text).glyphs[0].color.rgb.join();
    }

    styled(runner, css, xml) {
        return this.color(this.page(runner, "", css, {}, xml));
    }

    red(runner, css, xml) {
        const page = runner.render({ xml, css }).page();
        return page.glyphs("#ff0000").map((glyph) => glyph.text).join("").trim();
    }
}

const suite = new SpecSuite("css-cascade-rules");
const cascade = new Cascade();
const RED = "1,0,0";
const BLUE = "0,0,1";
const BLACK = "0,0,0";
const SHEET = { "red.css": "a { color: red }" };

suite.test("@charset", "gives the encoding of a style sheet file", (runner) => {
    const files = { "latin.css": Buffer.from("@charset \"ISO-8859-1\";\na::after { content: \"\u00e9\" }", "latin1") };
    assert.equal(cascade.page(runner, "@import \"latin.css\";", "", files).strings()[0], "x\u00e9");
});

suite.test("@import", "loads the rules of another style sheet", (runner) => {
    const color = (head, css, files = SHEET) => cascade.color(cascade.page(runner, head, css, files));
    assert.equal(color("@import \"red.css\";", ""), RED, "string");
    assert.equal(color("@import url(\"red.css\");", ""), RED, "url()");
    assert.equal(color("@import \"red.css\";", "a { color: blue }"), BLUE, "later rules win");
    assert.equal(color("", "@import \"red.css\";"), BLACK, "ignored after a style rule");
    const nested = { "sub/first.css": "@import \"second.css\";", "sub/second.css": "a { color: red }" };
    assert.equal(color("@import \"sub/first.css\";", "", nested), RED, "relative to the importing sheet");
});

suite.test("@import", "applies its layer and conditions", (runner) => {
    const color = (head, css = "") => cascade.color(cascade.page(runner, head, css, SHEET));
    assert.equal(color("@import \"red.css\" print;"), RED, "media");
    assert.equal(color("@import \"red.css\" screen;"), BLACK, "other media");
    assert.equal(color("@import \"red.css\" supports(color: red);"), RED, "supports");
    assert.equal(color("@import \"red.css\" supports(frobnicate: 1);"), BLACK, "not supported");
    assert.equal(color("@import \"red.css\" layer(base);", "r a { color: blue } a { color: blue }"), BLUE, "layer");
    assert.equal(color("@import \"red.css\" layer;", "a { color: blue }"), BLUE, "anonymous layer");
});

suite.test("@layer", "orders declarations by layer before specificity", (runner) => {
    const color = (css) => cascade.styled(runner, css);
    assert.equal(color("@layer one { r a { color: red } } @layer two { a { color: blue } }"), BLUE, "later layer wins");
    assert.equal(color("@layer two, one; @layer one { a { color: red } } @layer two { a { color: blue } }"), RED, "statement order");
    assert.equal(color("a { color: blue } @layer one { r a { color: red } }"), BLUE, "unlayered wins");
    assert.equal(color("@layer one { a { color: red !important } } @layer two { a { color: blue !important } }"), RED,
        "important reverses the order");
    assert.equal(color("@layer one { a { color: red !important } } a { color: blue !important }"), RED, "important layered wins");
    assert.equal(color("@layer one { @layer in { a { color: red } } } @layer one.in { a { color: blue } }"), BLUE, "dotted name");
    assert.equal(color("@layer one { a { color: red } @layer in { a { color: blue } } }"), RED, "a layer wins over its sublayers");
    assert.equal(color("@layer { a { color: red } } @layer { a { color: blue } }"), BLUE, "anonymous layers are distinct");
    assert.equal(color("a { color: blue } @layer one { a { color: red } } a { color: revert-layer }"), RED, "revert-layer");
});

suite.test("@scope", "limits selectors to a subtree", (runner) => {
    const xml = "<r><a>1</a><card><a>2</a><body><a>3</a></body></card></r>";
    assert.equal(cascade.red(runner, "@scope (card) { a { color: red } }", xml), "23", "root");
    assert.equal(cascade.red(runner, "@scope (card) to (body) { a { color: red } }", xml), "2", "limit");
    assert.equal(cascade.red(runner, "@scope (card) { > a { color: red } }", xml), "2", "relative selector");
    assert.equal(cascade.red(runner, "@scope (card) { :scope > a { color: red } }", xml), "2", ":scope");
    assert.equal(cascade.red(runner, "@scope (card) { :scope { color: red } }", xml), "23", "the root itself");
    assert.equal(cascade.red(runner, "@scope (none-such) { a { color: red } }", xml), "", "no root");
});

suite.test("@charset", "leaves a style sheet without it in UTF-8", (runner) => {
    const files = { "plain.css": "a::after { content: \"\u00e9\" }" };
    assert.equal(cascade.page(runner, "@import \"plain.css\";", "", files).strings()[0], "x\u00e9");
});

suite.test("@import", "must precede every other rule", (runner) => {
    const color = (head, css = "") => cascade.color(cascade.page(runner, head, css, SHEET));
    assert.equal(color("@charset \"UTF-8\"; @layer one, two; @import \"red.css\";"), RED, "after @charset and layer statements");
    assert.equal(color("@frobnicate; @import \"red.css\";"), RED, "an invalid rule does not count");
    assert.equal(color("@layer one {} @import \"red.css\";"), BLACK, "after a layer block");
    assert.equal(color("@media print { @import \"red.css\"; }"), BLACK, "inside a conditional rule");
    const two = { "red.css": "a { color: red }", "blue.css": "a { color: blue }" };
    const both = (head) => cascade.color(cascade.page(runner, head, "", two));
    assert.equal(both("@import \"red.css\"; @import \"blue.css\";"), BLUE, "substituted in order");
    assert.equal(both("@import \"red.css\"; @layer one; @import \"blue.css\";"), RED, "a layer statement between imports");
});

suite.test("@import", "goes on without a style sheet that cannot be loaded", (runner) => {
    assert.equal(cascade.color(cascade.page(runner, "@import \"none.css\";", "a { color: red }")), RED);
});

suite.test("@import", "takes a media query list and a selector() condition", (runner) => {
    const color = (head) => cascade.color(cascade.page(runner, head, "", SHEET));
    assert.equal(color("@import \"red.css\" screen, print;"), RED, "list");
    assert.equal(color("@import \"red.css\" supports(selector(a > b));"), RED, "selector()");
    assert.equal(color("@import \"red.css\" supports(not (color: red));"), BLACK, "not");
    assert.equal(color("@import \"red.css\" supports(color: red) screen;"), BLACK, "both conditions must hold");
});

suite.test(["@import", "@layer"], "puts an imported style sheet into a nested layer", (runner) => {
    const color = (head, css, files = SHEET) => cascade.color(cascade.page(runner, head, css, files));
    assert.equal(color("@import \"red.css\" layer(one.in);", "@layer one { a { color: blue } }"), BLUE, "sublayer");
    const nested = { "in.css": "@layer in { a { color: red } }" };
    assert.equal(color("@import \"in.css\" layer(one);", "@layer one.in { a { color: blue } }", nested), BLUE, "same layer");
    assert.equal(color("@import \"none.css\" layer(one);", "@layer two { a { color: red } } @layer one { a { color: blue } }"), RED,
        "a failed import still declares its layer");
    assert.equal(color("@import \"none.css\" layer(one) screen;",
        "@layer two { a { color: red } } @layer one { a { color: blue } }"), BLUE, "but not under a false condition");
});

suite.test("@layer", "groups nested layers inside their parent", (runner) => {
    const color = (css) => cascade.styled(runner, css);
    assert.equal(color("@layer one { @layer x {} } @layer two { a { color: blue } } @layer one.y { a { color: red } }"), BLUE,
        "a late sublayer stays with its parent");
    assert.equal(color("@layer one { a { color: red !important } @layer in { a { color: blue !important } } }"), BLUE,
        "important prefers the sublayer");
    assert.equal(color("@layer { @layer f { a { color: red } } } @layer { @layer f { a { color: blue } } }"), BLUE,
        "anonymous parents keep sublayers apart");
    assert.equal(color("@layer { @layer f {} @layer g { a { color: blue } } @layer f { a { color: red } } }"), BLUE,
        "one anonymous parent shares its sublayers");
    assert.equal(color("@media screen { @layer one {} } @layer two { a { color: red } } @layer one { a { color: blue } }"), BLUE,
        "a layer under a false condition is not ordered");
});

suite.test("@layer", "rejects names and lists the grammar does not allow", (runner) => {
    const color = (css) => cascade.styled(runner, css);
    assert.equal(color("@layer initial { a { color: red } }"), BLACK, "CSS-wide keyword");
    assert.equal(color("@layer one . in { a { color: red } }"), BLACK, "white space in a dotted name");
    assert.equal(color("@layer one, two { a { color: red } }"), BLACK, "a list with a block");
});

suite.test("@import", "treats a style sheet imported twice as two sheets", (runner) => {
    const files = { "red.css": "a { color: red }", "blue.css": "a { color: blue }" };
    const head = "@import \"red.css\"; @import \"blue.css\"; @import \"red.css\";";
    assert.equal(cascade.color(cascade.page(runner, head, "", files)), RED);
});

suite.test(["@import", "@layer"], "the layer examples of sections 6.4.2 and 6.4.3", (runner) => {
    const color = (head, css, files) => cascade.color(cascade.page(runner, head, css, files));
    const files = { "headings.css": "r a { color: lime }", "links.css": "a { color: blue }" };
    const shared = "@import url(headings.css) layer(default); @import url(links.css) layer(default);";
    assert.equal(color(shared, "@layer default { r a { color: red } }", files), RED, "imports and a block share a layer");
    assert.equal(color(shared, "@layer later { a { color: red } }", files), RED, "the layer keeps its place");
    const library = {
        "base.css": "a { color: red }", "boot-base.css": "@import url(base.css) layer;",
        "boot.css": "@import url(boot-base.css) layer(base);"
    };
    const wrapped = "@import url(boot.css) layer(bootstrap);";
    assert.equal(color(wrapped, "@layer bootstrap.base { a { color: blue } }", library), BLUE,
        "rules added to bootstrap.base come after its unnamed sublayer");
    assert.equal(color(wrapped, "@layer before { a { color: blue } }", library), BLUE, "bootstrap comes before a later layer");
    const style = (css) => cascade.styled(runner, css);
    assert.equal(style("a { color: blue } @layer reset { r a { color: red } }"), BLUE, "unlayered beats a more specific layered rule");
    assert.equal(style("@layer base { r a { color: red } } @layer framework { @layer base { a { color: blue } } }"), BLUE,
        "framework.base is not base");
    assert.equal(style("@layer reset.type { r a { color: red } } @layer reset { a { color: blue } }"), BLUE,
        "a layer's own rules follow its sublayers");
    assert.equal(style("@layer reset.type { a { color: red } } @layer framework { @layer theme { a { color: blue } } } "
        + "@layer reset { r a { color: lime } }"), BLUE, "framework follows reset and its sublayers");
    assert.equal(style("@layer framework { a { color: red } @layer theme { r a { color: blue } } }"), RED,
        "the implicit sublayer of framework follows framework.theme");
});

suite.test(["@layer", "@counter-style"], "orders name-defining rules by layer", (runner) => {
    const css = "@layer one, two; @layer two { @counter-style s { system: cyclic; symbols: \"A\" } } "
        + "@layer one { @counter-style s { system: cyclic; symbols: \"B\" } } "
        + "a { counter-increment: c } a::after { content: counter(c, s) }";
    assert.equal(cascade.page(runner, "", css).strings()[0], "xA");
});

suite.test("@scope", "matches only subjects in scope", (runner) => {
    const xml = "<r><a>1</a><card><a>2</a></card></r>";
    assert.equal(cascade.red(runner, "@scope (card) { r card a { color: red } }", xml), "", "relative to the root by default");
    assert.equal(cascade.red(runner, "@scope (card) { r :scope > a { color: red } }", xml), "2", "with :scope the rest is free");
    assert.equal(cascade.red(runner, "@scope (card) { r & > a { color: red } }", xml), "2", "with & the rest is free");
    const nested = "<r><a>1<a>2</a></a></r>";
    assert.equal(cascade.red(runner, "@scope (r > a) { a { color: red } }", nested), "2", "a plain selector skips the root");
    const two = "<r><a>1</a><card><a>2</a></card><box><a>3</a></box></r>";
    assert.equal(cascade.red(runner, "@scope (card, box) { a { color: red } }", two), "23", "selector list");
    assert.equal(cascade.red(runner, "@scope (card::before) { a { color: red } }", two), "", "pseudo-element root");
});

suite.test("@scope", "uses the document root and relative limits", (runner) => {
    const xml = "<r><a>1</a><card><a>2</a></card></r>";
    assert.equal(cascade.red(runner, "@scope { :scope > a { color: red } }", xml), "1", "no prelude");
    assert.equal(cascade.red(runner, "@scope to (card) { a { color: red } }", xml), "1", "limit only");
    const deep = "<r><card><a>1</a><box><body><a>2</a></body></box><body><a>3</a></body></card></r>";
    assert.equal(cascade.red(runner, "@scope (card) to (:scope > body) { a { color: red } }", deep), "12", ":scope in the limit");
    const outer = "<r><body><a>1</a></body><card><body><a>2</a></body></card></r>";
    assert.equal(cascade.red(runner, "@scope (card) { @scope (:scope > body) { a { color: red } } }", outer), "2", "nested");
});

suite.test("@scope", "lower boundaries make scopes that do not overlap, or overlap at the inner root", (runner) => {
    const xml = "<r><s d=\"main\"><p>1</p><s d=\"sub\"><p>2</p></s></s></r>";
    const red = (css) => cascade.red(runner, css, xml);
    assert.equal(red("@scope ([d=\"main\"]) to ([d]) { p { color: red } }"), "1", "upper scope stops at the next root");
    assert.equal(red("@scope ([d=\"main\"]) to ([d]) { s { color: red } }"), "12", "the outer section is in scope and its color is inherited");
    assert.equal(red("@scope ([d=\"main\"]) to ([d] > *) { p { color: red } }"), "1", "children of the inner root are out");
    assert.equal(red("@scope ([d=\"main\"]) to ([d] > *) { s { color: red } } s[d=\"sub\"] > p { color: black }"), "1",
        "the inner root is in both scopes");
    assert.equal(red("@scope ([d=\"main\"]) to (p::before) { p { color: red } }"), "", "a pseudo-element is no limit");
});

suite.test("@scope", "gives :scope and & their own specificity", (runner) => {
    const xml = "<r><card n=\"1\"><a>x</a></card></r>";
    const color = (css) => cascade.styled(runner, css, xml);
    assert.equal(color("@scope (card) { :scope a { color: red } } r card a { color: blue }"), RED, ":scope is a pseudo-class");
    assert.equal(color("@scope (card[n]) { & a { color: red } } r card a { color: blue }"), RED, "& takes the root selector");
    assert.equal(color("@scope (card[n]) { a { color: red } } r a { color: blue }"), BLUE, "the prelude adds nothing");
    assert.equal(color("@scope (card) { a { color: red } } a { color: blue }"), RED, "proximity before order");
});

suite.test("@scope", "prefers the nearer scoping root", (runner) => {
    const xml = "<r><light><dark><a>x</a></dark></light></r>";
    assert.equal(cascade.styled(runner, "@scope (dark) { a { color: red } } @scope (light) { a { color: blue } }", xml), RED, "proximity");
    assert.equal(cascade.styled(runner, "@scope (dark) { a { color: red } } r a { color: blue }", xml), BLUE, "specificity comes first");
});

suite.test("@charset", "is recognized only as the exact bytes at the start of the file, and a byte order mark wins", (runner) => {
    const content = "a::after { content: \"\u00e9\" }";
    const utf8 = (before) => Buffer.from(before + content, "utf8");
    const read = (bytes) => cascade.page(runner, "@import \"sheet.css\";", "", { "sheet.css": bytes }).strings()[0];
    for (const [label, before] of [["single quotes", "@charset 'ISO-8859-1';\n"], ["two spaces", "@charset  \"ISO-8859-1\";\n"],
        ["not first", " @charset \"ISO-8859-1\";\n"], ["UTF-16 declared in ASCII", "@charset \"utf-16le\";\n"],
        ["unknown label", "@charset \"nonesuch\";\n"]]) {
        assert.equal(read(utf8(before)), "x\u00e9", label);
    }
    assert.equal(read(utf8("\ufeff@charset \"ISO-8859-1\";\n")), "x\u00e9", "UTF-8 byte order mark");
    assert.equal(read(Buffer.from("\ufeff" + content, "utf16le")), "x\u00e9", "UTF-16LE byte order mark");
    assert.equal(read(Buffer.from("\ufeff" + content, "utf16le").swap16()), "x\u00e9", "UTF-16BE byte order mark");
});

suite.test("@charset", "carriage returns and form feeds are line feeds before tokenization", (runner) => {
    for (const end of ["\r\n", "\r", "\f"]) {
        const css = "a::after { content: \"y\\" + end + "z\" }";
        assert.equal(cascade.page(runner, "@import \"sheet.css\";", "", { "sheet.css": css }).strings()[0], "xyz", JSON.stringify(end));
    }
});

suite.test("@scope", "a scoping limit is relative to the root, which is a limit only as :scope, and may look outside it", (runner) => {
    const xml = "<r><card><a>1</a></card></r>";
    assert.equal(cascade.red(runner, "@scope (card) to (card) { a { color: red } }", xml), "1", "card stands for :scope card");
    assert.equal(cascade.red(runner, "@scope (card) to (:scope) { a { color: red } }", xml), "", "the root is a limit");
    const deep = "<r><side><card><body><a>1</a></body><a>2</a></card></side><card><body><a>3</a></body></card></r>";
    assert.equal(cascade.red(runner, "@scope (card) to (side :scope body) { a { color: red } }", deep), "23", "outside the root");
});

suite.test("@scope", "a selector list in the prelude that does not parse drops the rule", (runner) => {
    const xml = "<r><card><a>1</a></card></r>";
    for (const prelude of ["(card, !!)", "(card) to (body, !!)", "(card) to (::before)", "card"]) {
        assert.equal(cascade.red(runner, "@scope " + prelude + " { a { color: red } }", xml), "", prelude);
    }
});

suite.test("@scope", "& matches the root by the root selector, and :scope only the root itself", (runner) => {
    const xml = "<r><card><a>1</a><card><a>2</a></card></card></r>";
    assert.equal(cascade.red(runner, "@scope (card) { & { color: red } }", xml), "12", "& alone");
    assert.equal(cascade.red(runner, "@scope (card) { :scope { color: red } }", xml), "12", ":scope alone");
    assert.equal(cascade.red(runner, "@scope (r > card) { & & > a { color: red } }", "<r><card><card><a>1</a></card></card></r>"), "",
        "& stands for the whole start selector");
    assert.equal(cascade.red(runner, "@scope (card) { & & > a { color: red } }", xml), "2", "& matches any card");
    assert.equal(cascade.red(runner, "@scope (card) { :scope :scope > a { color: red } }", xml), "", "one root per scope");
});

suite.test("@scope", "the nested scope example of section 2.5.5", (runner) => {
    const xml = "<r><outer><inner><c>1</c><limit><c>2</c></limit></inner><c>3</c></outer><inner><c>4</c></inner></r>";
    assert.equal(cascade.red(runner, "@scope (outer) { @scope (:scope > inner) to (:scope limit) { :scope c { color: red } } }", xml),
        "1");
});

suite.test(["@scope", "@layer", "@counter-style"], "name-defining rules inside a scope are global and their style rules scoped", (runner) => {
    const xml = "<r><a>1</a><card><a>2</a></card></r>";
    assert.equal(cascade.red(runner, "@scope (card) { @layer one { a { color: red } } }", xml), "2", "layered rules are scoped");
    assert.equal(cascade.red(runner, "@scope (card) { @layer one; } @layer two { a { color: red } } @layer one { a { color: blue } }",
        xml), "12", "the layer is ordered");
    const css = "@scope (card) { @counter-style s { system: cyclic; symbols: \"A\" } } a { counter-increment: c } "
        + "a::after { content: counter(c, s) }";
    assert.equal(cascade.page(runner, "", css, {}, "<r><a>x</a></r>").strings()[0], "xA");
});
