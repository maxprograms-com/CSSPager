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
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const BLUE = "#0000ff";
const LIME = "#00ff00";
const GREEN = "#008000";
const YELLOW = "#ffff00";
const BLACK = "#000000";
const NS = "http://example.com/ns";
const NESTED = "<r><a><b>x</b></a></r>";
const PREFIXED = "<r><p:a xmlns:p=\"" + NS + "\">x</p:a></r>";
const KEYWORDS = ["initial", "inherit", "unset", "revert", "revert-layer"];

class Values {
    render(runner, css, xml = NESTED) {
        return runner.render({ xml, css, files: { "dot.png": new PngWriter().image(10, 10, () => [0, 255, 0]) } }).page();
    }

    document(runner, head, css = "", files = {}, xml = "<r><a>x</a></r>") {
        // Imports must come before the base rules, so the style sheet is written whole here.
        return runner.render({ xml, files, base: false, css: (folder) => head + "\n" + runner.baseStyles(folder) + css });
    }

    imported(runner, head, css = "", files = { "red.css": "a { color: red }", "blue.css": "a { color: blue }" }, xml = undefined) {
        return this.document(runner, head, css, files, xml).page().find("x").glyphs[0].color.rgb;
    }

    color(page, text = "x") {
        return page.find(text).glyphs[0].color.rgb;
    }

    fontName(font) {
        return font.replace(/^[A-Z]{6}\+/, "");
    }
}

const suite = new SpecSuite("css-cascade-5-values");
const values = new Values();

suite.test("text nodes", "get their values by defaulting, since no selector matches them", (runner) => {
    const page = values.render(runner, "r * { padding-left: 10px; color: red }", "<r>1<a>2</a></r>");
    Expect.near(page.find("1").x, 0, "the text of r");
    Expect.color(values.color(page, "1"), BLACK, "inherited from r");
    Expect.near(page.find("2").x, 22, "the padding belongs to the element, not to its text");
    Expect.color(values.color(page, "2"), RED, "inherited from the element");
});

suite.test("@import", "does not carry the namespaces of one style sheet into the other", (runner) => {
    const mixed = "<r xmlns=\"" + NS + "\"><a xmlns=\"\">x</a></r>";
    const head = "@import \"in.css\"; @namespace url(" + NS + ");";
    Expect.color(values.imported(runner, head, "a { color: blue }", { "in.css": "a { color: red }" }, mixed), RED,
        "the default namespace of the importing sheet");
    const prefix = "@import \"in.css\"; @namespace p url(" + NS + ");";
    Expect.color(values.imported(runner, prefix, "", { "in.css": "p|a { color: red }" }, PREFIXED), BLACK,
        "a prefix of the importing sheet");
    const inner = { "in.css": "@namespace p url(" + NS + "); p|a { background: lime }" };
    Expect.color(values.imported(runner, "@import \"in.css\";", "p|a { color: red }", inner, PREFIXED), BLACK, "a prefix of the imported sheet");
});

suite.test("@import", "applies the ordering rules within each style sheet only", (runner) => {
    const files = {
        "one.css": "a { color: blue }", "two.css": "@namespace p url(" + NS + "); p|a { color: red }",
        "three.css": "@import \"four.css\";", "four.css": "*|a { color: red }"
    };
    Expect.color(values.imported(runner, "@import \"one.css\"; @import \"two.css\";", "", files, PREFIXED), RED,
        "@namespace after the rules of an earlier import");
    Expect.color(values.imported(runner, "@import \"one.css\"; @import \"three.css\";", "", files), RED,
        "@import after the rules of an earlier import");
});

suite.test("@import", "is invalid after any other valid at-rule and unaffected by invalid ones", (runner) => {
    for (const rule of ["@namespace p url(" + NS + ");", "@page { margin: 0 }", "@media print { }", "@supports (color: red) { }",
        "@font-face { font-family: F; src: url(\"" + runner.fontUrl("NotoSans-Regular.ttf") + "\") }", "@counter-style s { system: cyclic; symbols: \"A\" }"]) {
        Expect.color(values.imported(runner, rule + " @import \"red.css\";"), BLACK, "after " + rule);
    }
    for (const rule of ["@layer;", "@import;", "@layer one two;"]) {
        Expect.color(values.imported(runner, rule + " @import \"red.css\";"), RED, "after the invalid " + rule);
    }
});

suite.test("@import", "takes layer, supports() and media in that order", (runner) => {
    const color = (tail, css = "") => values.imported(runner, "@import \"red.css\" " + tail + ";", css);
    Expect.color(color("layer(one) supports(display: flex) print"), RED, "all three");
    Expect.color(color("LAYER(one) SUPPORTS(display: flex) PRINT"), RED, "in capitals");
    Expect.color(color("layer(one) supports(display: flex) print", "@layer one { a { color: blue } }"), BLUE, "the layer is one");
    for (const tail of ["supports(display: flex) layer(one)", "print layer(one)", "print supports(display: flex)"]) {
        Expect.color(color(tail), BLACK, tail);
    }
});

suite.test("@import", "the conditional imports of sections 2 and 2.1", (runner) => {
    const color = (tail) => values.imported(runner, "@import url(\"red.css\") " + tail + ";");
    Expect.color(color("supports(display: flex) handheld and (max-width: 400px)"), BLACK, "narrow.css");
    Expect.color(color("print"), RED, "fineprint.css");
    Expect.color(color("projection, tv"), BLACK, "bluish.css");
    Expect.color(color("handheld and (max-width: 400px)"), BLACK, "narrow.css without supports()");
    Expect.color(color("supports(not (display: flex))"), BLACK, "fallback-layout.css");
});

suite.test("@import", "neither loads the sheet nor declares its layer when supports() is false", (runner) => {
    const css = "@layer two { a { color: red } } @layer one { a { color: blue } }";
    const rendered = values.document(runner, "@import \"missing.css\" layer(one) supports(frobnicate: 1);", css);
    Expect.color(values.color(rendered.page()), BLUE, "layer order is two, one");
    assert.deepEqual(rendered.warnings.filter((warning) => warning.includes("missing.css")), [], "not requested");
});

suite.test("@import", "treats a sheet imported into several layers as independent sheets", (runner) => {
    const head = "@import \"red.css\" layer(one); @import \"blue.css\" layer(two); @import \"red.css\" layer(three);";
    Expect.color(values.imported(runner, head), RED, "the copy in the last layer");
});

suite.test("@import", "takes a resource without Content-Type metadata as text/css", (runner) => {
    Expect.color(values.imported(runner, "@import \"styles.txt\";", "", { "styles.txt": "a { color: red }" }), RED, "another extension");
    Expect.color(values.imported(runner, "@import \"styles\";", "", { "styles": "a { color: red }" }), RED, "no extension");
});

suite.test("@import", "takes a resource with Content-Type metadata as a style sheet only if it is text/css", (runner) => {
    const color = (type) => values.imported(runner, "@import url(\"data:" + type + ",a%7Bcolor:red%7D\");");
    Expect.color(color("text/css"), RED, "text/css");
    Expect.color(color("text/css;charset=utf-8"), RED, "text/css with a parameter");
    Expect.color(color("text/plain"), BLACK, "text/plain");
    Expect.color(color(""), BLACK, "a data URL without a type is text/plain");
});

suite.test("shorthand", "acts as its longhands written in its place", (runner) => {
    const render = (css) => values.render(runner, "b { display: block } " + css, "<r><b>x</b></r>");
    const after = render("b { border: 5px solid red; border-top-color: blue }");
    Expect.color(after.colorAt(200, 2), BLUE, "a longhand after the shorthand");
    Expect.color(after.colorAt(2, 15), RED, "the other sides");
    const specific = render("r b { border-top-color: blue } b { border: 5px solid red }");
    Expect.color(specific.colorAt(200, 2), BLUE, "a longhand of higher specificity");
    Expect.color(specific.colorAt(2, 15), RED, "the longhands without a rival");
    const before = render("b { border-top-color: blue; border: 5px solid red }");
    Expect.color(before.colorAt(200, 2), RED, "a longhand before the shorthand");
});

suite.test("shorthand", "background resets an image set before it, and background-color does not", (runner) => {
    const color = (css) => values.render(runner, "b { display: block; background-image: url(dot.png) } b { " + css + " }", "<r><b>x</b></r>")
        .colorAt(200, 10);
    Expect.color(color("background: green"), GREEN, "background");
    Expect.color(color("background-color: green"), LIME, "background-color");
});

suite.test("shorthand", "the font example of section 3", (runner) => {
    const measure = (css) => {
        const page = values.render(runner, "a { display: block; white-space: pre; " + css + " }", "<r><a>Ab&#10;Cd</a></r>");
        const lines = page.lines();
        return {
            text: page.strings(), sizes: page.glyphs().filter((glyph) => glyph.text.trim() !== "").map((glyph) => glyph.size.toFixed(1)),
            step: (lines[1].y - lines[0].y).toFixed(1), font: values.fontName(page.glyphs()[0].font)
        };
    };
    const longhands = measure("font-weight: bold; font-size: 12pt; line-height: 14pt; font-family: Sans; font-variant: normal; font-style: normal");
    const shorthand = measure("font-variant: small-caps; font-style: italic; font: bold 12pt/14pt Sans");
    assert.deepEqual(longhands.sizes, ["16.0", "16.0", "16.0", "16.0"], "12pt");
    assert.equal(longhands.step, "18.7", "14pt");
    assert.deepEqual(shorthand, longhands);
});

suite.test("shorthand", "gives omitted longhands the initial value, not the inherited one", (runner) => {
    const page = values.render(runner, "r { font-style: italic; font-weight: bold } a { font: 20px Sans } "
        + "b { font-family: Sans; font-style: normal; font-weight: normal }", "<r><a>x</a><b>y</b></r>");
    assert.equal(page.find("x").font, page.find("y").font);
});

suite.test("shorthand", "an important shorthand makes its reset-only longhands important", (runner) => {
    const page = values.render(runner, "b { display: block } b { border: 5px solid red !important } r b { border-image: url(dot.png) 3 }",
        "<r><b>x</b></r>");
    assert.equal(page.images().length, 0, "no border image");
    Expect.color(page.colorAt(200, 2), RED, "the border");
});

suite.test("shorthand", "passes a CSS-wide keyword to every longhand", (runner) => {
    const box = (css) => values.render(runner, "a { display: block; margin: 0 20px 0 30px } b { display: block; background: red; margin: 0 5px } "
        + css).box(RED);
    Expect.box(box("b { margin: inherit }"), { x: 60, width: 300 }, "margin: inherit");
    Expect.box(box("b { margin: INHERIT }"), { x: 60, width: 300 }, "the keyword in capitals");
    Expect.box(box("b { margin: unset }"), { x: 30, width: 350 }, "margin: unset");
    const size = (css) => values.render(runner, "a { font-size: 30px } b { font-size: 40px } " + css).find("x").size;
    Expect.near(size("b { font: unset }"), 30, "font: unset inherits");
    Expect.near(size("b { font: initial }"), 16, "font: initial");
});

suite.test("shorthand", "revert-layer also rolls back reset-only longhands", (runner) => {
    const page = values.render(runner, "b { display: block } @layer one { b { border: 5px solid red; border-image: url(dot.png) 3 } } "
        + "@layer two { b { border: 5px solid blue; border: revert-layer } }", "<r><b>x</b></r>");
    Expect.color(page.colorAt(2, 2), LIME, "the border image of the layer below");
});

suite.test("legacy name alias", "is the same property as the new name in the cascade", (runner) => {
    const lines = (css) => values.render(runner, "a { display: block; width: 60px } " + css, "<r><a>aaaaaaaaaa</a></r>").strings().length;
    assert.equal(lines("a { word-wrap: break-word }"), 2, "old name alone");
    assert.equal(lines("a { word-wrap: break-word; overflow-wrap: normal }"), 1, "the new name later");
    assert.equal(lines("a { overflow-wrap: break-word; word-wrap: normal }"), 1, "the old name later");
    assert.equal(lines("a { word-wrap: break-word !important; overflow-wrap: normal }"), 2, "importance");
    assert.equal(lines("r a { word-wrap: break-word } a { overflow-wrap: normal }"), 2, "specificity");
});

suite.test("legacy shorthand", "expands at parse time and cascades with the longhand it sets", (runner) => {
    const count = (css) => runner.render({ xml: "<r><a>x</a><b>y</b></r>", css: "a, b { display: block } " + css }).count;
    assert.equal(count("b { break-before: auto; page-break-before: always }"), 2, "the shorthand later");
    assert.equal(count("b { page-break-before: always; break-before: auto }"), 1, "the longhand later");
    assert.equal(count("r b { page-break-before: always } b { break-before: auto }"), 2, "specificity");
    assert.equal(count("b { page-break-before: always !important; break-before: auto }"), 2, "importance");
});

suite.test("all", "resets inherited, non-inherited and reset-only properties alike", (runner) => {
    const page = values.render(runner, "r { word-spacing: 30px; text-transform: uppercase } a { display: block; border: 5px solid red; "
        + "border-image: url(dot.png) 3; background: blue; padding: 10px; column-count: 2; letter-spacing: 10px; text-indent: 40px; "
        + "transform: translate(50px, 50px); all: initial; font: 20px Mono }", "<r><a>x y</a></r>");
    assert.equal(page.fills().length + page.images().length, 0, "no background, border or border image");
    assert.deepEqual(page.strings(), ["x y"], "no text-transform");
    const found = page.find("x y");
    Expect.near(found.x, 0, "no padding, indent or transform");
    Expect.near(found.width, 36, "no letter-spacing or word-spacing");
});

suite.test("computed value", "is made absolute before it is inherited", (runner) => {
    const spaced = values.render(runner, "a { letter-spacing: 1em } b { font-size: 40px }", "<r><a><b>ii</b></a></r>").glyphs();
    Expect.near(spaced[1].x - spaced[0].x, 44, "1em of the parent, 20px");
    const step = (height) => {
        const lines = values.render(runner, "a, b { display: block; white-space: pre } a { line-height: " + height + " } b { font-size: 40px }",
            "<r><a><b>x&#10;y</b></a></r>").lines();
        return lines[1].y - lines[0].y;
    };
    Expect.near(step("150%"), 30, "a percentage of the parent's font size");
    Expect.near(step("1.5em"), 30, "em of the parent");
    Expect.near(step("1.5"), 60, "a number is inherited as it is");
});

suite.test("computed value", "replaces relative keywords by what they stand for", (runner) => {
    const page = values.render(runner, "r { font-family: Sans } a { font-weight: bolder } b { font-weight: lighter }",
        "<r>x<a>y<b>z</b></a></r>");
    assert.notEqual(page.find("y").font, page.find("x").font, "bolder is bold");
    assert.equal(page.find("z").font, page.find("x").font, "lighter than bold is normal");
    const size = values.render(runner, "a { font-size: 2em } b { font-size: inherit }").find("x").size;
    Expect.near(size, 40, "an inherited 2em is not applied twice");
});

suite.test("computed value", "holds an absolute URL, resolved against the sheet of the declaration", (runner) => {
    const files = {
        "sub/theme.css": "r { list-style-image: url(dot.png); background-image: url(dot.png); background-size: 0 0 }",
        "sub/dot.png": new PngWriter().image(10, 10, () => [0, 255, 0])
    };
    const css = "a { display: list-item; margin-left: 50px; height: 20px; padding-top: 30px } "
        + "b { display: block; background-image: inherit; height: 10px }";
    const page = values.document(runner, "@import \"sub/theme.css\";", css, files, "<r><a>x<b/></a></r>").page();
    Expect.color(page.colorAt(200, 55), LIME, "background-image inherited by a rule of the outer sheet");
    assert.ok(page.images().some((image) => image.visible.x1 <= 50), "list-style-image inherited by an element");
});

suite.test("computed value", "keeps a percentage that depends on layout", (runner) => {
    const page = values.render(runner, "a, b { display: block } a { width: 50% } b { width: inherit; background: red }");
    Expect.near(page.box(RED).width, 100, "50% of 50%");
});

suite.test("used value", "does not exist where the property does not apply", (runner) => {
    const page = values.render(runner, "a { display: block; flex: 0 0 100px; background: red }", "<r><a>x</a></r>");
    Expect.near(page.box(RED).width, 400, "flex on a box that is not a flex item");
});

suite.test("used value", "a property that does not apply still has indirect effects", (runner) => {
    const height = (css) => values.render(runner, "t { display: table } w { display: table-row; height: 5ch; " + css + " } "
        + "c { display: table-cell; writing-mode: horizontal-tb; background: red }", "<r><t><w><c>x</c></w></t></r>").box(RED).height;
    Expect.near(height(""), 60, "ch is the advance of the digit zero");
    assert.ok(height("writing-mode: vertical-rl; text-orientation: upright") > 90, "ch is a vertical advance");
    const page = values.render(runner, "a { display: block; text-transform: uppercase }", "<r><a>x</a></r>");
    assert.deepEqual(page.strings(), ["X"], "text-transform on a block reaches its inline content");
});

suite.test(["::before", "::after"], "accept the properties that apply to all elements", (runner) => {
    const page = values.render(runner, "a { display: block } a::before { content: \"\"; display: block; width: 50px; height: 30px; margin-left: 20px; "
        + "background: red } a::after { content: \"\"; display: block; width: 60px; height: 10px; transform: translate(5px, 0); background: blue }",
        "<r><a>x</a></r>");
    Expect.box(page.box(RED), { x: 20, y: 0, width: 50, height: 30 }, "::before");
    Expect.box(page.box(BLUE), { x: 5, y: 50, width: 60, height: 10 }, "::after");
});

suite.test("value stages", "the examples of section 4.7", (runner) => {
    const border = values.render(runner, "a, b { display: block } a { border: 4.2px solid red } b { border-style: solid; border-width: inherit }");
    Expect.near(border.find("x").x, 8.4, "(b) border-width: inherit", 0.5);
    const marker = (value) => values.render(runner, "a { display: block; list-style-position: inside } "
        + "b { display: list-item; margin-left: 50px; list-style-type: \"-\"; list-style-position: " + value + " }").find("x").x;
    Expect.near(marker("inherit"), 62, "(d) inside");
    Expect.near(marker("initial"), 50, "(e) outside");
    Expect.near(values.render(runner, "b { font-size: 1.2em }").find("x").size, 24, "(f) font-size: 1.2em");
    const box = (css) => values.render(runner, "a, b { display: block } b { background: red; " + css + " }").box(RED);
    Expect.near(box("").width, 400, "(c) no width");
    Expect.near(box("width: 80%").width, 320, "(g) width: 80%");
    Expect.near(box("width: auto").width, 400, "(h) width: auto");
    Expect.near(box("height: auto").height, 20, "(i) height: auto");
});

suite.test("per-fragment values", "an inline box wholly on one line takes the color of that line", (runner) => {
    const css = "r { white-space: pre; color: blue } r::first-line { color: yellow } s { border: 2px solid currentcolor }";
    const first = values.render(runner, css, "<r><s>one</s></r>");
    assert.deepEqual(first.strings(YELLOW), ["one"], "text on the first line");
    assert.ok(first.has(YELLOW) && !first.has(BLUE), "border on the first line");
    const second = values.render(runner, css, "<r>one&#10;<s>two</s></r>");
    assert.deepEqual(second.strings(BLUE), ["two"], "text on the second line");
    assert.ok(second.has(BLUE) && !second.has(YELLOW), "border on the second line");
});

suite.test("per-fragment values", "em units follow the font size of each fragment", (runner) => {
    const page = values.render(runner, "r { white-space: pre; line-height: 80px } r::first-line { font-size: 40px } s { border-bottom: 0.5em solid red }",
        "<r><s>one&#10;two</s></r>");
    const heights = page.boxes(RED).map((box) => box.height);
    Expect.near(Math.max(...heights), 20, "on the first line");
    Expect.near(Math.min(...heights), 10, "on the second line");
});

suite.test("declaration", "is dropped whole when one of its component values is invalid", (runner) => {
    const render = (css) => values.render(runner, "b { display: block; background: red } " + css, "<r><b>x</b></r>");
    Expect.near(render("b { margin: 0 0 0 30px; margin: 0 0 0 nonsense }").box(RED).x, 30, "margin");
    Expect.color(render("b { background: blue nonsense }").colorAt(200, 10), RED, "background");
    Expect.near(render("b { font: 40px/40px Mono, 12 }").find("x").size, 20, "font");
    Expect.color(values.color(render("b { color: blue } b { color: 12px !important }")), BLUE, "an important invalid declaration");
});

suite.test("defaulting", "inherits inherited properties and gives the initial value to the others", (runner) => {
    const page = values.render(runner, "a, b { display: block } a { margin-left: 30px; border-left: 10px solid red; color: blue; letter-spacing: 5px }",
        "<r><a><b>xy</b></a></r>");
    const found = page.find("xy");
    Expect.near(found.x, 40, "margin and border once");
    Expect.color(found.glyphs[0].color.rgb, BLUE, "color");
    Expect.near(found.glyphs[1].x - found.glyphs[0].x, 17, "letter-spacing");
    Expect.near(page.box(RED).width, 10, "one border");
});

suite.test("inheritance", "follows the document tree, whatever boxes are generated", (runner) => {
    for (const css of ["a { display: contents }", "a { display: inline } b { display: block }", "b { position: absolute; top: 50px }",
        "b { float: right }", "b { display: table-cell }", "a { display: flex }"]) {
        Expect.color(values.color(values.render(runner, "a { color: red } " + css)), RED, css);
    }
    const page = values.render(runner, "a { display: contents; margin-left: 30px } b { display: block; margin-left: inherit }");
    Expect.near(page.find("x").x, 30, "inherit from an element without a box");
});

suite.test("inheritance", "a pseudo-element inherits from its originating element", (runner) => {
    const page = values.render(runner, "a { display: block; color: blue; border-left: 10px solid red } "
        + "a::before { content: \"y\"; border-left: inherit }", "<r><a>x</a></r>");
    Expect.near(page.find("y").x, 20, "border-left: inherit");
    Expect.color(values.color(page, "y"), BLUE, "color");
    Expect.near(page.find("x").x, 32, "the text after it");
});

suite.test("inheritance", "the root element inherits initial values", (runner) => {
    const page = values.render(runner, "r { margin-left: 40px; margin-left: inherit; font-size: inherit }", "<r>x</r>");
    Expect.near(page.find("x").x, 0, "margin-left");
    Expect.near(page.find("x").size, 16, "font-size is medium");
});

suite.test("CSS-wide keywords", "are accepted by every property", (runner) => {
    const names = ["all", "align-content", "align-items", "background", "background-color", "background-position", "border", "border-collapse",
        "border-image", "border-radius", "border-spacing", "bottom", "box-shadow", "box-sizing", "break-after", "break-inside", "caption-side",
        "clear", "clip-path", "color", "column-count", "column-gap", "column-rule", "column-width", "content", "counter-increment", "counter-reset",
        "counter-set", "direction", "display", "empty-cells", "filter", "flex", "flex-flow", "float", "font", "font-family", "font-feature-settings",
        "font-kerning", "font-size", "font-stretch", "font-style", "font-variant", "font-weight", "gap", "grid", "grid-area", "height", "hyphens",
        "inset", "justify-content", "letter-spacing", "line-height", "list-style", "margin", "margin-inline", "mask", "max-height", "min-width",
        "mix-blend-mode", "object-fit", "opacity", "order", "orphans", "outline", "overflow", "overflow-wrap", "padding", "page", "position", "quotes",
        "table-layout", "text-align", "text-decoration", "text-indent", "text-orientation", "text-shadow", "text-transform", "transform",
        "transform-origin", "unicode-bidi", "vertical-align", "visibility", "white-space", "widows", "width", "word-break", "word-spacing",
        "writing-mode", "z-index", "--custom"];
    const rules = names.map((name) => "@supports " + KEYWORDS.map((keyword) => "(" + name + ": " + keyword + ")").join(" and ")
        + " { e[n=\"" + name + "\"] { color: red } }");
    const rendered = runner.render({
        xml: "<r>" + names.map((name) => "<e n=\"" + name + "\">" + name + "</e>").join("") + "</r>", css: "e { display: block } " + rules.join(" ")
    });
    assert.deepEqual(rendered.pages.flatMap((page) => page.strings(BLACK)), [], "properties that reject a keyword");
});

suite.test("CSS-wide keywords", "are not accepted as part of a longer value", (runner) => {
    for (const declaration of ["margin: 1px inherit", "font-family: Mono, initial", "background-image: none, revert", "border: 1px revert-layer",
        "counter-reset: unset 1", "color: inherit inherit"]) {
        const page = values.render(runner, "@supports (" + declaration + ") { b { color: red } }");
        Expect.color(values.color(page), BLACK, declaration);
    }
});
