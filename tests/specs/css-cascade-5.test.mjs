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

class Cascade {
    color(runner, css, xml = "<r><a><b>x</b></a></r>", files = {}) {
        return runner.render({ xml, css, files }).page().find("x").glyphs[0].color.rgb;
    }
}

const suite = new SpecSuite("css-cascade-5");
const cascade = new Cascade();
const RED = "#ff0000";
const BLUE = "#0000ff";
const BLACK = "#000000";

suite.test("all", "resets every property except direction, unicode-bidi and custom properties", (runner) => {
    const page = (value) => runner.render({
        xml: "<r><a><b>x</b></a></r>", css: "a { color: red } b { color: blue; display: block; margin-left: 50px; all: " + value + " }"
    }).page();
    Expect.color(page("initial").find("x").glyphs[0].color.rgb, BLACK, "initial color");
    Expect.near(page("initial").find("x").x, 0, "initial margin");
    Expect.near(page("initial").find("x").size, 16, "initial font size");
    Expect.color(page("inherit").find("x").glyphs[0].color.rgb, RED, "inherit");
    Expect.color(page("unset").find("x").glyphs[0].color.rgb, RED, "unset inherits color");
    Expect.near(page("unset").find("x").x, 0, "unset resets margin");
    Expect.near(page("unset").find("x").size, 20, "unset inherits size");
    Expect.color(page("revert").find("x").glyphs[0].color.rgb, RED, "revert");
    const kept = runner.render({
        xml: "<r><a>abc</a></r>", css: "a { --c: red; direction: rtl; all: initial; display: block; color: var(--c); font-family: Mono }"
    }).page().find("abc");
    Expect.color(kept.glyphs[0].color.rgb, RED, "custom properties stay");
    assert.ok(kept.end > 390, "direction stays");
    Expect.color(cascade.color(runner, "b { all: initial; color: red }"), RED, "a later declaration wins");
});

suite.test("all", "leaves unicode-bidi alone and takes CSS-wide keywords only", (runner) => {
    const kept = runner.render({
        xml: "<r><a>abc</a></r>",
        css: "a { display: block; direction: rtl; unicode-bidi: bidi-override; all: initial; font-family: Mono }"
    }).page();
    assert.equal(kept.glyphs().slice().sort((one, two) => one.x - two.x).map((glyph) => glyph.text).join(""), "cba");
    Expect.color(cascade.color(runner, "b { color: blue } b { all: red }"), BLUE, "no other value");
    Expect.color(cascade.color(runner, "a { color: red } b { color: blue; all: inherit !important; color: blue }"), RED,
        "important beats a later declaration");
    Expect.color(cascade.color(runner, "a { color: red } b { all: initial } b { color: blue }"), BLUE, "a later rule wins");
});

suite.test("all", "rolls back a layer", (runner) => {
    Expect.color(cascade.color(runner, "@layer one { b { color: red } } @layer two { b { color: blue; all: revert-layer } }"), RED);
    Expect.color(cascade.color(runner, "b { color: red } b { color: blue; all: nonsense }"), BLUE, "invalid value");
});

suite.test("all", "a shorthand resets omitted longhands, and its keywords and importance reach all of them", (runner) => {
    const render = (css) => runner.render({
        xml: "<r><b>x</b></r>",
        files: { "dot.png": new PngWriter().image(10, 10, () => [0, 255, 0]) },
        css: "b { display: block } " + css
    }).page();
    const omitted = render("b { border-top-color: red; color: blue; border-top: 5px solid }");
    Expect.near(omitted.box(BLUE).height, 5, "the border takes the current color");
    assert.equal(omitted.fills(RED).length, 0, "the omitted color is initial");
    const important = render("b { border-top: 5px solid red !important } b { border-top-color: blue; border-top-width: 1px }");
    Expect.near(important.box(RED).height, 5, "important reaches every longhand");
    const reset = render("b { border-image: url(dot.png) 3; border: 5px solid red }");
    assert.equal(reset.images().length, 0, "border resets border-image");
    Expect.color(reset.colorAt(200, 2), RED, "border color");
    const keyword = render("b { border: 5px solid red; border-image: url(dot.png) 3; border: initial }");
    assert.equal(keyword.images().length, 0, "keyword on the reset-only longhand");
    Expect.color(keyword.colorAt(200, 2), "#ffffff", "keyword on the other longhands");
    const combined = render("b { background: red; background: blue inherit }");
    Expect.color(combined.colorAt(200, 10), RED, "a keyword cannot be combined with values");
});

suite.test("all", "!important is the last two tokens of the value", (runner) => {
    for (const value of ["red !important", "red ! /* c */ important", "red !IMPORTANT"]) {
        Expect.color(cascade.color(runner, "b { color: " + value + " } r a b { color: blue }"), RED, value);
    }
    Expect.color(cascade.color(runner, "b { color: red !urgent } b { color: blue }"), BLUE, "not an importance");
    const size = runner.render({
        xml: "<r><a>x</a></r>", css: "a { display: block; font: normal 12pt Mono !important } r a { font-size: 24pt }"
    }).page();
    Expect.near(size.find("x").size, 16, "an important shorthand beats a more specific longhand");
});

suite.test("all", "the CSS-wide keywords default a single property", (runner) => {
    const render = (css) => runner.render({ xml: "<r><a><b>x</b></a></r>", css: "a, b { display: block } " + css }).page();
    const inherited = render("a { margin-left: 30px } b { margin-left: inherit }");
    Expect.near(inherited.find("x").x, 60, "inherit on a property that is not inherited");
    Expect.color(cascade.color(runner, "a { color: red } b { color: blue; color: initial }"), BLACK, "initial");
    Expect.color(cascade.color(runner, "a { color: red } b { color: blue; color: unset }"), RED, "unset inherited");
    Expect.near(render("b { margin-left: 30px; margin-left: unset }").find("x").x, 0, "unset not inherited");
    Expect.color(cascade.color(runner, "a { color: red } b { color: blue; color: revert }"), RED, "revert inherited");
    Expect.near(render("b { margin-left: 30px; margin-left: revert }").find("x").x, 0, "revert not inherited");
    Expect.color(cascade.color(runner, "r { color: red; color: inherit }"), BLACK, "the root inherits the initial value");
});

suite.test("all", "a computed value exists and is inherited where the property does not apply", (runner) => {
    const page = runner.render({
        xml: "<r><a><b>x</b></a></r>",
        css: "a { display: inline; width: 100px } b { display: block; width: inherit; background: red }"
    }).page();
    Expect.near(page.box(RED).width, 100, "width");
});

suite.test("all", "a declaration that does not parse leaves the earlier one", (runner) => {
    Expect.color(cascade.color(runner, "b { color: red; color: 12px; colour: blue }"), RED);
});

suite.test("all", "an important revert-layer also removes what lies between the two levels of its layer", (runner) => {
    Expect.color(cascade.color(runner, "@layer base { b { color: lime } } @layer one { b { color: revert-layer !important } } "
        + "@layer two { b { color: red !important } } b { color: blue }"), "#00ff00");
    Expect.color(cascade.color(runner, "a { color: red } @layer one { b { color: blue; color: revert-layer } }"), RED,
        "with no lower layer the value is defaulted");
});

suite.test("all", "name-defining rules such as @font-face follow the layer order", (runner) => {
    const face = (file) => "@font-face { font-family: F; src: url(\"" + runner.fontUrl(file) + "\") } ";
    const width = (css) => runner.render({ xml: "<r><a>iiii</a></r>", css: css + "a { font-family: F }" }).page().find("iiii").width;
    const mono = face("NotoSansMono-VariableFont_wdth,wght.ttf");
    const sans = face("NotoSans-Regular.ttf");
    Expect.near(width("@layer one, two; @layer two { " + mono + "} @layer one { " + sans + "} "), 48, "later layer wins");
    Expect.near(width(mono + "@layer one { " + sans + "} "), 48, "unlayered wins");
});

suite.test("all", "a layer named under a true condition takes its place in the order", (runner) => {
    Expect.color(cascade.color(runner, "@media print { @layer one {} } @layer two { b { color: red } } @layer one { b { color: blue } }"),
        RED);
});

suite.test("all", "a layer order stated before an import holds, and supports() takes a bare declaration", (runner) => {
    const render = (head, css = "") => runner.render({
        xml: "<r><a>x</a></r>", files: { "theme.css": "a { color: red }" }, base: false,
        css: (folder) => head + "\n" + runner.baseStyles(folder) + css
    }).page().find("x").glyphs[0].color.rgb;
    Expect.color(render("@layer default, theme, components; @import url(theme.css) layer(theme);", "@layer default { r a { color: blue } }"),
        RED, "statement order");
    Expect.color(render("@layer default; @import url(theme.css) layer(theme); @layer components;", "@layer default { r a { color: blue } }"),
        RED, "statements around the import");
    for (const condition of ["supports(display: flex)", "supports((display: flex))", "all", "supports(display: flex) all"]) {
        Expect.color(render("@import \"theme.css\" " + condition + ";"), RED, condition);
    }
});

suite.test("all", "an imported style sheet takes the encoding of the one that imports it", (runner) => {
    const page = runner.render({
        xml: "<r><a>x</a></r>", base: false,
        files: {
            "main.css": Buffer.from("@charset \"ISO-8859-1\";\n@import \"inner.css\";", "latin1"),
            "inner.css": Buffer.from("a::after { content: \"\u00e9\" }", "latin1")
        },
        css: (folder) => "@import \"main.css\";\n" + runner.baseStyles(folder)
    }).page();
    assert.equal(page.strings()[0], "x\u00e9");
});

suite.test("all", "values that depend on color are resolved for each fragment of the first line", (runner) => {
    const page = runner.render({
        xml: "<r><s>one&#10;two</s></r>",
        css: "r { white-space: pre; color: blue } r::first-line { color: yellow } s { border: 2px solid currentcolor }"
    }).page();
    assert.deepEqual(page.strings("#ffff00"), ["one"], "first line text");
    assert.deepEqual(page.strings(BLUE), ["two"], "second line text");
    Expect.near(page.box(BLUE).y - page.box("#ffff00").y, 20, "each fragment has a border of its own color");
});
