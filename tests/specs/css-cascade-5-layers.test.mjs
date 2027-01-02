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
const LIME = "#00ff00";
const BLACK = "#000000";
const WHITE = "#ffffff";
const NS = "http://example.com/ns";
const PREFIXED = "<r><p:a xmlns:p=\"" + NS + "\">x</p:a></r>";
const SHEETS = { "red.css": "a { color: red }", "blue.css": "a { color: blue }", "strong.css": "r a { color: red }" };
const RECT = "<rect width=\"40\" height=\"20\"/>";

class Layers {
    check(runner, css, expected, message = css) {
        const page = runner.render({ xml: "<r><a><b>x</b></a></r>", css }).page();
        Expect.color(page.find("x").glyphs[0].color.rgb, expected, message);
    }

    head(runner, head, css, expected, message = head, xml = "<r><a>x</a></r>") {
        // Imports and namespaces must come before the base rules, so the style sheet is written whole here.
        const page = runner.render({ xml, files: SHEETS, base: false, css: (folder) => head + "\n" + runner.baseStyles(folder) + css }).page();
        Expect.color(page.find("x").glyphs[0].color.rgb, expected, message);
    }

    drawing(runner, body, css = "", files = {}) {
        const xml = "<r><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"200\" height=\"100\">" + body + "</svg></r>";
        return runner.render({ xml, css: "svg { display: block } " + css, files }).page();
    }

    fill(runner, body, css, expected, message = css, files = {}) {
        Expect.color(this.drawing(runner, body, css, files).colorAt(10, 10), expected, message);
    }

    scaled(runner, css) {
        return this.drawing(runner, "<polygon points=\"10,10 30,10 30,20 10,20\"/>", css).box(BLACK);
    }
}

const suite = new SpecSuite("css-cascade-5-layers");
const layers = new Layers();

suite.test("cascade order", "specificity decides before order of appearance, which decides between equals", (runner) => {
    layers.check(runner, "a b { color: red } b { color: blue }", RED, "two types against one");
    layers.check(runner, "b { color: red } b { color: blue }", BLUE, "the last of two equal rules");
    layers.check(runner, "b { color: blue; color: red }", RED, "the last declaration of a rule");
    layers.check(runner, "r a b { color: red !important } b { color: blue !important }", RED, "specificity of important declarations");
    layers.check(runner, "b { color: red !important } b { color: blue !important }", BLUE, "order of important declarations");
});

suite.test("cascade order", "style sheets of the document are joined in order", (runner) => {
    const red = "<style>rect { fill: red }</style>";
    const blue = "<style>rect { fill: blue }</style>";
    layers.fill(runner, red + blue + RECT, "", BLUE, "the second sheet wins");
    layers.fill(runner, blue + red + RECT, "", RED, "in the other order");
    const link = "<link xmlns=\"http://www.w3.org/1999/xhtml\" rel=\"stylesheet\" href=\"lime.css\"/>";
    const files = { "lime.css": "rect { fill: lime }" };
    layers.fill(runner, red + link + RECT, "", LIME, "a linked sheet after a style element", files);
    layers.fill(runner, link + red + RECT, "", RED, "a linked sheet before a style element", files);
    layers.fill(runner, blue + "<style>@import url(lime.css);</style>" + RECT, "", LIME, "@import at the start of a second sheet", files);
});

suite.test("cascade layers", "are shared by the style sheets of the document", (runner) => {
    layers.fill(runner, "<style>@layer one, two;</style><style>@layer two { rect { fill: red } } @layer one { rect { fill: blue } }</style>" + RECT,
        "", RED, "the order set in the first sheet");
    layers.fill(runner, "<style>@layer one { svg rect { fill: blue } }</style><style>@layer one { rect { fill: lime } } "
        + "@layer two { rect { fill: red } }</style>" + RECT, "", RED, "a layer of the second sheet comes later");
});

suite.test("origins", "a normal author declaration beats the user agent style sheet at any specificity", (runner) => {
    Expect.box(layers.scaled(runner, "polygon { transform: scale(0.5) }"), { x: 5, y: 5 }, "the user agent sets the origin at 0 0");
    Expect.box(layers.scaled(runner, "polygon { transform: scale(0.5) } * { transform-origin: 40px 40px }"), { x: 25, y: 25 }, "specificity 0");
    Expect.box(layers.scaled(runner, "polygon { transform: scale(0.5) } @layer one { * { transform-origin: 40px 40px } }"), { x: 25, y: 25 },
        "in a layer");
});

suite.test("origins", "important author declarations do not display what the user agent hides for good", (runner) => {
    const body = "<defs style=\"display: inline !important\"><rect width=\"40\" height=\"20\" fill=\"red\"/></defs>";
    layers.fill(runner, body, "defs, defs rect { display: block !important }", WHITE, "defs");
});

suite.test("element-attached styles", "come before layers and specificity", (runner) => {
    const body = "<rect id=\"one\" class=\"two\" width=\"40\" height=\"20\" style=\"fill: red\"/>";
    layers.fill(runner, body, "r svg #one.two { fill: blue }", RED, "a rule of high specificity");
    layers.fill(runner, body, "@layer one { rect { fill: blue !important } }", BLUE, "an important rule in a layer");
});

suite.test("element-attached styles", "important ones win over the first layer, where important rules are strongest", (runner) => {
    const body = "<rect width=\"40\" height=\"20\" style=\"fill: red !important\"/>";
    layers.fill(runner, body, "@layer one { svg rect { fill: blue !important } } rect { fill: lime !important }", RED);
});

suite.test("!important", "the example of section 6.3 hides an element against stronger rules", (runner) => {
    const page = runner.render({
        xml: "<r><a hidden=\"hidden\">x</a><a>y</a></r>", css: "[hidden] { display: none !important } r a[hidden] { display: block }"
    }).page();
    assert.deepEqual(page.strings(), ["y"]);
});

suite.test("!important", "must be the end of the value and appear once", (runner) => {
    for (const value of ["!important red", "red !important !important", "red important", "red !", "red ! !important"]) {
        layers.check(runner, "b { color: blue } b { color: " + value + " }", BLUE, value);
    }
    layers.check(runner, "b { color: red!important } b { color: blue }", RED, "no white space before it");
});

suite.test("cascade layers", "rules of one layer cascade together wherever they are written", (runner) => {
    layers.check(runner, "@layer one { a b { color: red } } @layer two { } @layer one { b { color: blue } }", RED, "specificity within the layer");
    layers.check(runner, "@layer one { b { color: red } } @layer two { } @layer one { b { color: blue } }", BLUE, "order within the layer");
    layers.check(runner, "@layer one { b { color: lime } } @layer two { b { color: red } } @layer one { a b { color: blue } }", RED,
        "a later block does not move the layer");
});

suite.test("layer name", "is compared as an identifier, by case and after escapes", (runner) => {
    layers.check(runner, "@layer One { b { color: lime } } @layer two { b { color: blue } } @layer one { b { color: red } }", RED,
        "One and one are two layers");
    layers.check(runner, "@layer one { b { color: lime } } @layer two { b { color: red } } @layer \\6f ne { b { color: blue } }", RED,
        "an escaped name is the same layer");
});

suite.test("layer name", "is invalid with a CSS-wide keyword in any segment", (runner) => {
    for (const keyword of ["initial", "inherit", "unset", "revert", "revert-layer", "INHERIT"]) {
        layers.check(runner, "@layer " + keyword + " { b { color: red } } @layer one." + keyword + " { b { color: red } } "
            + "@layer " + keyword + ".one { b { color: red } }", BLACK, keyword);
    }
    layers.check(runner, "@layer default { b { color: red } }", RED, "default is not one of them");
});

suite.test("layer name", "is a list of identifiers separated by periods", (runner) => {
    for (const name of ["\"one\"", "1one", "one.", ".one", "one..two", "one two", "one, two", "one/two"]) {
        layers.check(runner, "@layer " + name + " { b { color: red } }", BLACK, name);
    }
});

suite.test("@layer statement", "is invalid as a whole when one of its names is", (runner) => {
    const rules = " @layer one { b { color: red } } @layer two { b { color: blue } }";
    layers.check(runner, "@layer two, one;" + rules, RED, "a valid list");
    for (const list of ["two, initial, one", "two, one,", "two one", "two, , one"]) {
        layers.check(runner, "@layer " + list + ";" + rules, BLUE, list);
    }
});

suite.test("@import", "does not apply with a layer name that is not valid", (runner) => {
    for (const layer of ["layer(initial)", "layer(one.revert)", "layer(one, two)", "layer(1one)"]) {
        layers.head(runner, "@import \"red.css\" " + layer + ";", "", BLACK, layer);
    }
});

suite.test("layer name", "with periods stands for nested layers", (runner) => {
    layers.check(runner, "@layer one.two.three { b { color: lime } } @layer four { b { color: red } } "
        + "@layer one { @layer two { @layer three { a b { color: blue } } } }", RED, "nested blocks reach the dotted layer");
    layers.check(runner, "@layer one { @layer two.three { a b { color: blue } } @layer two { b { color: red } } }", RED,
        "a dotted name inside a layer");
    layers.check(runner, "@layer one.two { b { color: red } } @layer one { @layer two { b { color: blue } } }", BLUE, "both are one layer");
});

suite.test("@layer statement", "orders sublayers inside a block, a conditional rule or a dotted list", (runner) => {
    layers.check(runner, "@layer one { @layer y, x; } @layer one.x { b { color: red } } @layer one.y { b { color: blue } }", RED, "in a block");
    layers.check(runner, "@media print { @layer y, x; } @layer x { b { color: red } } @layer y { b { color: blue } }", RED, "in @media");
    const list = "@layer one.y, two, one.x; ";
    layers.check(runner, list + "@layer one.x { b { color: red } } @layer one.y { b { color: blue } }", RED, "sublayers in order");
    layers.check(runner, list + "@layer two { b { color: red } } @layer one.x { b { color: blue } }", RED, "grouped in their parent");
});

suite.test("anonymous layers", "each import with the layer keyword makes one", (runner) => {
    layers.head(runner, "@import \"strong.css\" layer; @import \"blue.css\" layer;", "", BLUE, "the second layer wins over specificity");
    layers.head(runner, "@import \"strong.css\" layer(one); @import \"blue.css\" layer(one);", "", RED, "in one layer specificity decides");
    layers.check(runner, "@layer { @layer f { a b { color: red } } } @layer f { b { color: blue } }", BLUE,
        "a layer inside one is not the outer layer of the same name");
});

suite.test("layer order", "@supports with a false condition declares no layers", (runner) => {
    const rules = " @layer two { b { color: red } } @layer one { b { color: blue } }";
    layers.check(runner, "@supports (frobnicate: 1) { @layer one { } }" + rules, BLUE, "false");
    layers.check(runner, "@supports (color: red) { @layer one { } }" + rules, RED, "true");
});

suite.test("layer order", "the media query example of section 6.4.3", (runner) => {
    const css = (first, second) => "@media " + first + " { @layer layout { b { color: red } } } "
        + "@media " + second + " { @layer theme { b { color: blue } } } @layer theme, layout; "
        + "@layer theme { b { background: blue } } @layer layout { b { background: red } }";
    const top = (first, second) => {
        const page = runner.render({ xml: "<r><b>x</b></r>", css: "b { display: block } " + css(first, second) }).page();
        return page.colorAt(200, 10);
    };
    const yes = "(min-width: 1px)";
    const no = "(min-width: 99999px)";
    Expect.color(top(yes, no), BLUE, "the first matches: layout, theme");
    Expect.color(top(no, yes), RED, "the second matches: theme, layout");
    Expect.color(top(no, no), RED, "neither matches: theme, layout");
    Expect.color(top(yes, yes), BLUE, "both match: layout, theme");
});

suite.test("layer order", "a condition that depends on the element declares its layers whatever its result", (runner) => {
    layers.check(runner, "r { container-type: inline-size } @container (min-width: 99999px) { @layer one { } } "
        + "@layer two { b { color: red } } @layer one { b { color: blue } }", RED, "a false container query");
    layers.check(runner, "@container (min-width: 1px) { @layer one { } } @layer two { b { color: red } } @layer one { b { color: blue } }", RED,
        "no container");
});

suite.test("@layer block", "holds conditional rules, which stay in the layer", (runner) => {
    const framework = (media) => "@layer framework { b { color: blue } @media " + media + " { b { color: red } } }";
    layers.check(runner, framework("print"), RED, "a true condition");
    layers.check(runner, framework("screen"), BLUE, "a false condition");
    layers.check(runner, "b { color: lime } " + framework("print"), LIME, "unlayered rules win over both");
    layers.check(runner, "@media print { @layer one { a b { color: red } } } b { color: blue }", BLUE, "a layer inside a condition");
});

suite.test("@layer block", "ignores @import and @namespace inside it", (runner) => {
    layers.head(runner, "", "@layer one { @import \"red.css\"; a { font-style: normal } }", BLACK, "@import");
    layers.head(runner, "", "@layer one { @namespace p url(" + NS + "); p|a { color: red } }", BLACK, "@namespace", PREFIXED);
});

suite.test("@layer block", "drops only the rules that are not valid", (runner) => {
    layers.check(runner, "@layer one { @nonsense { } b:nonsense { color: blue } b { color: red } }", RED);
});

suite.test("@layer block", "holds @page rules, whose declarations follow the layer order", (runner) => {
    const width = (css, base) => runner.render({ xml: "<r>x</r>", css, base }).page().width;
    const one = "@layer one { @page { size: 200px 200px } } ";
    const two = "@layer two { @page { size: 300px 300px } } ";
    Expect.near(width("@layer one, two; " + two + one, false), 300, "the last layer");
    Expect.near(width(two, undefined), 400, "an @page outside layers wins");
});

suite.test(["@layer", "@property"], "a registration in a later layer wins", (runner) => {
    const property = (color) => "@property --p { syntax: \"<color>\"; inherits: false; initial-value: " + color + " }";
    layers.check(runner, "@layer one, two; @layer two { " + property("red") + " } @layer one { " + property("blue") + " } b { color: var(--p) }",
        RED, "layer order");
    layers.check(runner, property("red") + " @layer one { " + property("blue") + " } b { color: var(--p) }", RED, "outside layers");
});

suite.test("@layer statement", "may precede @namespace but not separate it from what comes before", (runner) => {
    const namespace = "@namespace p url(" + NS + ");";
    const rule = "p|a { color: red }";
    layers.head(runner, "@layer one, two; " + namespace, rule, RED, "before @namespace", PREFIXED);
    layers.head(runner, "@import \"blue.css\"; " + namespace, rule, RED, "@import and @namespace together", PREFIXED);
    layers.head(runner, "@import \"blue.css\"; @layer one; " + namespace, "a { color: lime } " + rule, LIME, "between @import and @namespace", PREFIXED);
    layers.head(runner, "@namespace q url(http://example.com/other); @layer one; " + namespace, rule, BLACK, "between two @namespace rules",
        PREFIXED);
});

suite.test("revert", "removes the declarations of the whole author origin, layers included", (runner) => {
    layers.check(runner, "a { color: lime } @layer one { b { color: red } } b { color: blue } a b { color: revert }", LIME, "all layers");
    layers.check(runner, "a { color: lime } b { color: revert !important } a b { color: blue }", LIME, "an important revert");
    layers.check(runner, "a { color: lime } @layer one { b { color: revert !important } } b { color: blue !important }", LIME,
        "important declarations of other layers");
    layers.check(runner, "a { color: lime } @layer one { b { color: revert } } b { color: red }", RED, "a revert that loses has no effect");
});

suite.test(["revert", "revert-layer"], "fall back to the user agent style sheet, unlike initial and unset", (runner) => {
    const box = (value) => layers.scaled(runner, "polygon { transform: scale(0.5); transform-origin: 40px 40px; transform-origin: " + value + " }");
    Expect.box(box("revert"), { x: 5, y: 5 }, "revert");
    Expect.box(box("revert-layer"), { x: 5, y: 5 }, "revert-layer with no lower layer");
    Expect.box(box("initial"), { x: 55, y: 30 }, "initial is the center of the view box");
    Expect.box(box("unset"), { x: 55, y: 30 }, "unset");
    Expect.box(layers.scaled(runner, "polygon { transform-origin: 40px 40px; all: revert; transform: scale(0.5) }"), { x: 5, y: 5 }, "all: revert");
    Expect.box(layers.scaled(runner, "polygon { transform-origin: 40px 40px; all: initial; transform: scale(0.5) }"), { x: 55, y: 30 },
        "all: initial");
});

suite.test("revert", "takes presentational hints as part of the author origin", (runner) => {
    layers.fill(runner, "<g fill=\"blue\"><rect width=\"40\" height=\"20\" fill=\"red\"/></g>", "rect { fill: revert }", BLUE);
});

suite.test("revert", "in a style attribute removes the rules of the style sheets too", (runner) => {
    layers.fill(runner, "<g fill=\"blue\"><rect width=\"40\" height=\"20\" style=\"fill: revert\"/></g>", "rect { fill: red }", BLUE);
});

suite.test("revert-layer", "removes every declaration of its layer for that property alone", (runner) => {
    const css = "@layer one { b { color: red; letter-spacing: 5px } } @layer two { b { color: blue; letter-spacing: 10px } "
        + "a b { color: revert-layer } b { color: lime } }";
    layers.check(runner, css, RED, "rules of any specificity and order");
    const glyphs = runner.render({ xml: "<r><a><b>ii</b></a></r>", css }).page().glyphs();
    Expect.near(glyphs[1].x - glyphs[0].x, 22, "another property keeps the value of the layer");
});

suite.test("revert-layer", "goes down one layer at a time through sublayers and other layers", (runner) => {
    layers.check(runner, "@layer one { @layer in { b { color: red } } b { color: blue; color: revert-layer } }", RED, "to a sublayer");
    layers.check(runner, "@layer zero { b { color: red } } @layer one { @layer in { b { color: blue; color: revert-layer } } }", RED,
        "from the first sublayer to the layer before its parent");
    layers.check(runner, "@layer one { b { color: red } } @layer two { b { color: revert-layer } } @layer three { b { color: revert-layer } } "
        + "b { color: revert-layer }", RED, "through several layers");
});

suite.test("revert-layer", "important and outside layers, it leaves the normal declarations of the layers", (runner) => {
    layers.check(runner, "@layer one { b { color: red } } b { color: blue } b { color: revert-layer !important }", RED);
});

suite.test("revert-layer", "in a style attribute reverts the attribute only", (runner) => {
    layers.fill(runner, "<rect width=\"40\" height=\"20\" style=\"fill: lime; fill: revert-layer\"/>",
        "@layer one { rect { fill: red } } rect { fill: blue }", BLUE, "to the unlayered rules");
});

suite.test("revert-layer", "important in a style attribute keeps the important author rules", (runner) => {
    const body = "<rect width=\"40\" height=\"20\" style=\"fill: lime; fill: revert-layer !important\"/>";
    layers.fill(runner, body, "rect { fill: red !important } svg rect { fill: blue }", RED, "an important rule");
    layers.fill(runner, body, "rect { fill: blue }", BLUE, "a normal rule");
});
