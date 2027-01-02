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

const RED = "#ff0000";
const BLUE = "#0000ff";
const BLACK = "#000000";
const WHITE = "#ffffff";
const SNOW = "#fffafa";
const RECT = "<rect width=\"40\" height=\"20\"/>";
const LOWER = "<rect y=\"40\" width=\"40\" height=\"20\"/>";
const CARDS = "<r><card><a>1</a><card><a>2</a></card></card></r>";
const LIMITED = "<r><card><a>1</a><body><a>2</a></body></card></r>";

class Scopes {
    text(page, color) {
        return page.glyphs(color).map((glyph) => glyph.text).join("").trim();
    }

    red(runner, css, xml, expected, message = css) {
        assert.equal(this.text(runner.render({ xml, css }).page(), RED), expected, message);
    }

    drawing(runner, body, css = "", files = {}) {
        const xml = "<r><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"200\" height=\"100\">" + body + "</svg></r>";
        return runner.render({ xml, css: "svg { display: block } " + css, files }).page();
    }

    rects(runner, body, upper, lower, message, files = {}) {
        const page = this.drawing(runner, body, "", files);
        Expect.color(page.colorAt(10, 10), upper, message + ", upper rectangle");
        Expect.color(page.colorAt(10, 50), lower, message + ", lower rectangle");
    }

    fontName(font) {
        return font.replace(/^[A-Z]{6}\+/, "");
    }
}

const suite = new SpecSuite("css-cascade-6");
const scopes = new Scopes();

suite.test("scope proximity", "the color scheme example: the nearest root wins at any depth and in any order", (runner) => {
    const xml = "<r><light><a>1</a><dark><a>2</a><light><a>3</a></light></dark></light><dark><a>4</a></dark></r>";
    const light = "@scope (light) { a { color: red } } ";
    const dark = "@scope (dark) { a { color: blue } } ";
    scopes.red(runner, light + dark, xml, "13");
    scopes.red(runner, dark + light, xml, "13");
});

suite.test("scope proximity", "is zero hops for the root itself", (runner) => {
    scopes.red(runner, "@scope (card) { & { color: red } } @scope (r) { card { color: blue } }", "<r><card>1</card></r>", "1");
});

suite.test("scope proximity", "is measured to the nearest root when one rule makes several scopes", (runner) => {
    const xml = "<r><card><mid><card><a>1</a></card><a>2</a></mid></card></r>";
    scopes.red(runner, "@scope (card) { a { color: red } } @scope (mid) { a { color: blue } }", xml, "1");
});

suite.test("scope proximity", "the #hero example: the prelude adds no specificity, but a scoped rule beats an equal one without a scope", (runner) => {
    const xml = "<r><hero id=\"hero\"><img>1</img></hero><img>2</img></r>";
    const scoped = "@scope ([id=\"hero\"]) { img { color: red } } ";
    scopes.red(runner, scoped + ":where([id=\"hero\"]) img { color: blue }", xml, "1", "same specificity");
    scopes.red(runner, scoped + "hero img { color: blue }", xml, "", "a more specific rule");
});

suite.test("scope proximity", "comes after importance and layers, and favors the nearer root for important declarations too", (runner) => {
    const xml = "<r><card><a>1</a></card></r>";
    scopes.red(runner, "@scope (card) { a { color: red } } a { color: blue !important }", xml, "", "importance");
    scopes.red(runner, "a { color: red } @layer one { @scope (card) { a { color: blue } } }", xml, "1", "layers");
    scopes.red(runner, "@scope (card) { a { color: red !important } } a { color: blue !important }", xml, "1", "both important");
});

suite.test("scope proximity", "comes after specificity when both rules are scoped", (runner) => {
    const xml = "<r><light><dark><a>1</a></dark></light></r>";
    scopes.red(runner, "@scope (light) { dark a { color: red } } @scope (dark) { a { color: blue } }", xml, "1");
});

suite.test("scope proximity", "leaves equal distances to order of appearance", (runner) => {
    const xml = "<r><light><dark><a>1</a></dark></light></r>";
    const first = "@scope (dark) { a { color: red } } ";
    const second = "@scope (light > dark) { a { color: blue } } ";
    scopes.red(runner, first + second, xml, "", "the second rule");
    scopes.red(runner, second + first, xml, "1", "in the other order");
});

suite.test("scope proximity", "of nested @scope rules is that of the innermost", (runner) => {
    const xml = "<r><light><mid><dark><a>1</a></dark></mid></light></r>";
    scopes.red(runner, "@scope (light) { @scope (dark) { a { color: red } } } @scope (mid) { a { color: blue } }", xml, "1");
});

suite.test("style attribute", "wins over a scoped rule", (runner) => {
    const body = "<rect id=\"one\" width=\"40\" height=\"20\" style=\"fill: red\"/>";
    Expect.color(scopes.drawing(runner, body, "@scope (svg) { :scope #one { fill: blue } }").colorAt(10, 10), RED);
});

suite.test("in scope", "excludes the limit and its descendants, not what follows it", (runner) => {
    const xml = "<r><card><a>1</a><body>2<a>3</a></body><a>4</a></card></r>";
    scopes.red(runner, "@scope (card) to (body) { a, body { color: red } }", xml, "14");
});

suite.test("in scope", "the media object example with a limit", (runner) => {
    const xml = "<r><media><img>1</img><content><img>2</img><p><img>3</img></p></content><img>4</img></media><img>5</img></r>";
    const page = runner.render({
        xml, css: "media, content { display: block } @scope (media) to (content > *) { img { color: red } content { padding: 1em } }"
    }).page();
    assert.equal(scopes.text(page, RED), "14", "images outside the children of content");
    Expect.near(page.find("2").x, 20, "content itself is in scope");
});

suite.test("scope", "the media object example without a limit", (runner) => {
    const page = runner.render({
        xml: "<r><media><image/></media><image/></r>", css: "media, image { display: block } image { width: 40px; height: 40px; background: blue } "
            + "@scope (media) { image { border-radius: 50% } }"
    }).page();
    Expect.color(page.colorAt(20, 20), BLUE, "the image inside");
    Expect.color(page.colorAt(2, 2), WHITE, "its corner is rounded");
    Expect.color(page.colorAt(2, 42), BLUE, "the corner of the image outside is not");
});

suite.test("scope", "scopes of different rules may overlap on the same elements", (runner) => {
    const page = runner.render({
        xml: "<r><light><media><a>ii</a></media></light></r>",
        css: "@scope (light) { a { color: red } } @scope (media) { a { letter-spacing: 5px } }"
    }).page();
    const glyphs = page.glyphs(RED);
    assert.equal(glyphs.length, 2, "color from the outer scope");
    Expect.near(glyphs[1].x - glyphs[0].x, 17, "letter-spacing from the inner scope");
});

suite.test("@scope", "the component example with its two kinds of boundary", (runner) => {
    const xml = "<r><s d=\"main\"><p>1</p><s d=\"sub\"><p>2</p></s></s></r>";
    const rules = (limit) => "s, p { display: block } @scope ([d='main']) to (" + limit + ") { p { color: red } s { background: snow } } "
        + "@scope ([d='sub']) to (" + limit + ") { p { color: blue } s { color: ghostwhite } }";
    for (const [limit, heights] of [["[d]", [40]], ["[d] > *", [40, 20]]]) {
        const page = runner.render({ xml, css: rules(limit) }).page();
        assert.equal(scopes.text(page, RED), "1", limit + ", outer paragraph");
        assert.equal(scopes.text(page, BLUE), "2", limit + ", inner paragraph");
        assert.deepEqual(page.boxes(SNOW).map((box) => Math.round(box.height)), heights, limit + ", sections with a background");
    }
});

suite.test("@scope syntax", "takes any case, optional white space and comments", (runner) => {
    for (const prelude of ["@scope (card) to (body)", "@SCOPE (card) TO (body)", "@scope(card)to (body)", "@scope ( card ) to ( body )",
        "@scope/**/(card)/**/to/**/(body)"]) {
        scopes.red(runner, prelude + " { a { color: red } }", LIMITED, "1", prelude);
    }
});

suite.test("@scope syntax", "a list of limits ends the scope at each of them", (runner) => {
    const xml = "<r><card><a>1</a><body><a>2</a></body><box><a>3</a></box></card></r>";
    scopes.red(runner, "@scope (card) to (body, box) { a { color: red } }", xml, "1");
});

suite.test("@scope syntax", "a prelude that does not follow the grammar drops the rule alone", (runner) => {
    for (const prelude of ["()", "(card) to ()", "(card) to", "to", "(card) (body)", "(card) to body", "to (body) (card)", "(card), (body)",
        "(card) to(body)", "(card) from (body)"]) {
        scopes.red(runner, "@scope " + prelude + " { a { color: red } } body a { color: red }", LIMITED, "2", prelude);
    }
    scopes.red(runner, "@scope (card); body a { color: red }", LIMITED, "2", "no block");
});

suite.test("@scope syntax", "its block is a list of rules, with no place for declarations", (runner) => {
    scopes.red(runner, "@scope (card) { color: red }", LIMITED, "");
});

suite.test("scoped style rules", "take a list of relative selectors, each with its own combinator", (runner) => {
    const xml = "<r><card><a>1</a><box><a>2</a></box><body><a>3</a></body></card><a>4</a></r>";
    scopes.red(runner, "@scope (card) { > a, box a { color: red } }", xml, "12");
    scopes.red(runner, "@scope (card) { > a, :scope > body > a { color: red } }", xml, "13", "relative and not relative");
});

suite.test("scoped style rules", "a selector that starts with a combinator is relative even if it contains & or :scope", (runner) => {
    scopes.red(runner, "@scope (card) { > & { color: red } }", CARDS, "2", "a card that is a child of the root");
    scopes.red(runner, "@scope (card) { > :scope { color: red } }", CARDS, "", "the root is not its own child");
});

suite.test("scoped style rules", "never match a subject out of scope, whatever the rest of the selector", (runner) => {
    const xml = "<r><card><body><a>1</a></body></card><a>2</a><a>3</a></r>";
    for (const selector of ["+ a", "~ a", ":scope + a", ":scope ~ a", "& + a", "r:has(:scope) > a"]) {
        scopes.red(runner, "@scope (card) { " + selector + " { color: red } }", xml, "", selector);
    }
    scopes.red(runner, "@scope (card) to (body) { :scope body a { color: red } }", xml, "", "beyond a limit");
});

suite.test("scoped style rules", ":scope inside a functional pseudo-class makes the selector not relative", (runner) => {
    scopes.red(runner, "@scope (card) { r > :is(:scope) > a { color: red } }", LIMITED, "1", ":is()");
    scopes.red(runner, "@scope (card) { :not(:scope) { color: red } }", "<r>1<card>2<a>3</a></card></r>", "3", ":not()");
});

suite.test("scoped style rules", "may have pseudo-elements of elements in scope as subject", (runner) => {
    const page = runner.render({
        xml: "<r><a>1</a><card><a>2</a></card></r>",
        css: "@scope (card) { a::before { content: \"b\"; color: red } :scope::after { content: \"c\"; color: red } }"
    }).page();
    assert.deepEqual(page.strings(), ["1b2c"]);
    assert.equal(scopes.text(page, RED), "bc");
});

suite.test("&", "has the specificity of the most specific selector of the list, even if another one matched", (runner) => {
    const xml = "<r><card><a>1</a></card></r>";
    scopes.red(runner, "@scope (card, [n=\"1\"]) { & a { color: red } } r card a { color: blue }", xml, "1");
});

suite.test("&", "stands for :scope when there is no scope start", (runner) => {
    const xml = "<r><a>1</a><card><a>2</a></card></r>";
    scopes.red(runner, "@scope { & > a { color: red } }", xml, "1", "matching");
    scopes.red(runner, "@scope { & a { color: red } } r card a { color: blue }", xml, "12", "specificity of a pseudo-class");
});

suite.test("scope start", "interprets :scope and & as its outer context does", (runner) => {
    const xml = "<r><card><a>1</a><box><card><a>2</a></card></box></card></r>";
    scopes.red(runner, "@scope (:scope > card) { > a { color: red } }", xml, "1", ":scope is the root element");
    scopes.red(runner, "@scope (& > card) { > a { color: red } }", xml, "1", "& is the root element");
});

suite.test("scope end", "interprets & as every element of the scope start and :scope as the root alone", (runner) => {
    const xml = "<r><card><a>1</a><card><body><a>2</a></body></card></card></r>";
    scopes.red(runner, "@scope (card) to (& > body) { a { color: red } }", xml, "1", "&");
    scopes.red(runner, "@scope (card) to (:scope > body) { a { color: red } }", xml, "12", ":scope: the outer scope has no limit");
});

suite.test("scope end", "sets the limits of each scope on its own", (runner) => {
    scopes.red(runner, "@scope (card) to (card) { > a { color: red } }", CARDS, "12", "the inner card is a root and not its own limit");
    scopes.red(runner, "@scope (r > card) to (card) { a { color: red } }", CARDS, "1", "the inner card is a limit of the outer one");
    scopes.red(runner, "@scope (card) to (r > card > body) { a { color: red } }", LIMITED, "12", "r is not inside the scope");
});

suite.test("scoping root", "without a scope start is the parent of the style element", (runner) => {
    const body = (attributes, prelude, rule) => "<g" + attributes + "><style>@scope " + prelude + "{ " + rule + " }</style>" + RECT + "</g>" + LOWER;
    const rule = "rect { fill: red }";
    scopes.rects(runner, body("", "", rule), RED, BLACK, "the style element example");
    scopes.rects(runner, body(" id=\"foo\"", "(#foo) ", rule), RED, BLACK, "its equivalent with an id");
    scopes.rects(runner, body("", "", ":scope { fill: red }"), RED, BLACK, ":scope is the parent");
    scopes.rects(runner, body("", "", ":scope > rect { fill: red }"), RED, BLACK, "a child of the parent");
});

suite.test("scoping root", "without a scope start is the parent of the link element", (runner) => {
    const link = "<link xmlns=\"http://www.w3.org/1999/xhtml\" rel=\"stylesheet\" href=\"scope.css\"/>";
    scopes.rects(runner, "<g>" + link + RECT + "</g>" + LOWER, RED, BLACK, "link", { "scope.css": "@scope { rect { fill: red } }" });
});

suite.test("scoping root", "without a scope start still takes limits", (runner) => {
    scopes.rects(runner, "<g><style>@scope to (g) { rect { fill: red } }</style>" + RECT + "<g>" + LOWER + "</g></g>", RED, BLACK, "limit only");
});

suite.test("scoping root", "of a style element counts for proximity", (runner) => {
    const style = (color) => "<style>@scope { rect { fill: " + color + " } }</style>";
    scopes.rects(runner, "<g><g>" + style("red") + RECT + "</g>" + LOWER + style("blue") + "</g>", RED, BLUE, "the inner style element comes first");
});

suite.test("scope nesting", "the inner scope is limited by the outer one", (runner) => {
    const xml = "<r><card><box><a>1</a><body><a>2</a></body></box><body><box><a>3</a></box></body></card><box><a>4</a></box></r>";
    scopes.red(runner, "@scope (card) to (body) { @scope (box) { a { color: red } } }", xml, "1");
});

suite.test("scope nesting", "the inner scope start is relative to the outer root", (runner) => {
    scopes.red(runner, "@scope (card) { @scope (card) { a { color: red } } }", CARDS, "2", "a card inside a card");
});

suite.test("scope nesting", ":scope is the root of the innermost scope", (runner) => {
    const xml = "<r><card><a>1</a><box><a>2</a></box></card></r>";
    scopes.red(runner, "@scope (card) { @scope (box) { :scope > a { color: red } } }", xml, "2");
});

suite.test("scope nesting", "inside a style rule the scope start is relative to that rule", (runner) => {
    const xml = "<r><card><body><a>1</a></body><box><body><a>2</a></body></box></card><body><a>3</a></body></r>";
    scopes.red(runner, "card { @scope (& > body) { a { color: red } } }", xml, "1", "& is the element of the style rule");
    scopes.red(runner, "card { @scope (body) { a { color: red } } }", xml, "12", "a descendant is implied");
    scopes.red(runner, "card { @scope (& > body) { & > a { color: red } } }", xml, "1", "& in the scoped rule is the scope start");
});

suite.test("scope nesting", "style rules nested in a scoped style rule are scoped, with & for their parent rule", (runner) => {
    const xml = "<r><card><a>1</a><body><a>2</a></body></card><body><a>3</a></body></r>";
    scopes.red(runner, "@scope (card) { body { & > a { color: red } } }", xml, "2", "& is the scoped body");
    scopes.red(runner, "@scope (card) { :scope { + body a { color: red } } }", xml, "", "a subject out of scope");
});

suite.test("scope nesting", "conditional rules work inside and around @scope", (runner) => {
    const xml = "<r><a>1</a><card><a>2</a></card></r>";
    for (const [condition, expected] of [["@media print", "2"], ["@media screen", ""], ["@supports (color: red)", "2"], ["@supports (frobnicate: 1)", ""]]) {
        scopes.red(runner, "@scope (card) { " + condition + " { a { color: red } } }", xml, expected, condition + " inside");
        scopes.red(runner, condition + " { @scope (card) { a { color: red } } }", xml, expected, condition + " around");
    }
});

suite.test(["@scope", "@font-face"], "a font defined inside a scope is available everywhere", (runner) => {
    const css = "@scope (card) { @font-face { font-family: Scoped; src: url(\"" + runner.fontUrl("NotoSans-Bold.ttf") + "\") } } "
        + "a { font-family: Scoped } b { font-family: Sans; font-weight: bold }";
    const page = runner.render({ xml: "<r><a>x</a><b>y</b></r>", css }).page();
    assert.equal(scopes.fontName(page.find("x").font), scopes.fontName(page.find("y").font));
});

suite.test(["@scope", "@property"], "a property registered inside a scope is registered everywhere", (runner) => {
    const css = "@scope (card) { @property --p { syntax: \"<color>\"; inherits: false; initial-value: red } } a { color: var(--p) }";
    scopes.red(runner, css, "<r><a>1</a></r>", "1");
});
