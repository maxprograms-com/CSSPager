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

const PICTURE = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"40\"><rect width=\"40\" height=\"40\" style=\"fill: env(--ink, blue)\"/></svg>";

const suite = new SpecSuite("css-link-params-1");

suite.test("link-parameters", "passes values to the environment of a linked image", (runner) => {
    const color = (css) => runner.render({
        xml: "<r><a/></r>", files: { "picture.svg": PICTURE }, css: "a { display: block; content: url(picture.svg); " + css + " }"
    }).page().colorAt(20, 20);
    Expect.color(color(""), "#0000ff", "fallback");
    Expect.color(color("link-parameters: none"), "#0000ff", "none");
    Expect.color(color("link-parameters: param(--ink, red)"), "#ff0000", "parameter");
    Expect.color(color("link-parameters: param(--other, red), param(--ink, lime)"), "#00ff00", "list");
    Expect.color(color("link-parameters: param(--ink, red); link-parameters: param(ink)"), "#ff0000", "invalid value");
    Expect.color(color("link-parameters: param(--ink, red), param(--ink, lime)"), "#00ff00", "last of one name");
    // an omitted value is an empty one, so the fallback is not used and fill falls to its initial value
    Expect.color(color("link-parameters: param(--ink)"), "#000000", "empty value");
});

suite.test("link-parameters", "substitutes var() in its value", (runner) => {
    const color = runner.render({
        xml: "<r><a/></r>", files: { "picture.svg": PICTURE },
        css: "a { display: block; --tone: lime; content: url(picture.svg); link-parameters: param(--ink, var(--tone)) }"
    }).page().colorAt(20, 20);
    Expect.color(color, "#00ff00", "var()");
});

suite.test("link-parameters", "takes parameters from the URL fragment and from url()", (runner) => {
    const color = (address, css) => runner.render({
        xml: "<r><a/></r>", files: { "picture.svg": PICTURE }, css: "a { display: block; content: url(" + address + "); " + (css ? css : "") + " }"
    }).page().colorAt(20, 20);
    Expect.color(color("\"picture.svg#param(--ink,red)\""), "#ff0000", "fragment");
    Expect.color(color("\"picture.svg#param(--other,red)&param(--ink,lime)\""), "#00ff00", "joined fragments");
    Expect.color(color("\"picture.svg\" param(--ink, red)"), "#ff0000", "url modifier");
    Expect.color(color("\"picture.svg\" param(--ink, var(--tone))", "--tone: lime"), "#00ff00", "custom property in modifier");
    Expect.color(color("\"picture.svg#param(--ink,lime)\"", "link-parameters: param(--ink, red)"), "#00ff00", "fragment after property");
    Expect.color(color("\"picture.svg#param(--ink,red)\" param(--ink, lime)"), "#00ff00", "modifier after fragment");
});

suite.test("link-parameters", "combines parameters with other fragments and takes several in url()", (runner) => {
    const color = (address) => runner.render({
        xml: "<r><a/></r>", files: { "picture.svg": PICTURE }, css: "a { display: block; content: url(" + address + ") }"
    }).page().colorAt(20, 20);
    Expect.color(color("\"picture.svg#other&param(--ink,red)\""), "#ff0000", "beside another fragment");
    Expect.color(color("\"picture.svg#param(--ink, rgb(0, 255, 0))\""), "#00ff00", "spaces in the fragment");
    Expect.color(color("\"picture.svg\" param(--ink, red) param(--ink, lime)"), "#00ff00", "the last modifier");
    Expect.color(color("\"picture.svg\" param(--ink)"), "#000000", "an omitted value in url()");
    Expect.color(color("\"picture.svg#param(--INK,red)\""), "#0000ff", "names are case sensitive");
    Expect.color(color("\"picture.svg#param(ink,red)\""), "#0000ff", "the name must be a dashed ident");
});

suite.test("link-parameters", "carries values that are not colors and can be inherited on request", (runner) => {
    const sized = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"40\">"
        + "<rect height=\"40\" style=\"width: env(--w, 40px); fill: blue\"/></svg>";
    const page = runner.render({
        xml: "<r><a/></r>", files: { "picture.svg": sized },
        css: "a { display: block; content: url(picture.svg); link-parameters: param(--w, 10px) }"
    }).page();
    Expect.color(page.colorAt(5, 20), "#0000ff", "inside the width");
    Expect.color(page.colorAt(20, 20), "#ffffff", "outside it");
    const inherited = runner.render({
        xml: "<r><a><b/></a></r>", files: { "picture.svg": PICTURE },
        css: "a { display: block; link-parameters: param(--ink, red) } b { display: block; content: url(picture.svg); link-parameters: inherit }"
    }).page();
    Expect.color(inherited.colorAt(20, 20), "#ff0000", "inherit");
});

suite.test("link-parameters", "applies to mask images", (runner) => {
    const mask = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"40\">"
        + "<rect width=\"40\" height=\"40\" style=\"fill: env(--ink, transparent)\"/></svg>";
    const color = (css) => runner.render({
        xml: "<r><a/></r>", files: { "mask.svg": mask },
        css: "a { display: block; width: 40px; height: 40px; background: red; mask-image: url(mask.svg); " + css + " }"
    }).page().colorAt(20, 20);
    Expect.color(color(""), "#ffffff", "transparent mask");
    Expect.color(color("link-parameters: param(--ink, black)"), "#ff0000", "opaque through the parameter");
});

suite.test("link-parameters", "applies to the resource an SVG image element represents", (runner) => {
    const page = runner.render({
        xml: "<r><s:svg xmlns:s=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"40\"><s:image href=\"picture.svg\" width=\"40\" height=\"40\" "
            + "style=\"link-parameters: param(--ink, red)\"/></s:svg></r>",
        files: { "picture.svg": PICTURE }, css: "r { display: block }"
    }).page();
    Expect.color(page.colorAt(20, 20), "#ff0000");
});

suite.test("link-parameters", "applies to every external resource of an element and is not inherited", (runner) => {
    const page = runner.render({
        xml: "<r><a><b/></a></r>",
        files: { "picture.svg": PICTURE },
        css: "a { display: block; height: 80px; background: url(picture.svg) no-repeat; link-parameters: param(--ink, red) }" +
            "b { display: block; width: 40px; height: 40px; margin-left: 100px; background: url(picture.svg) no-repeat }"
    }).page();
    Expect.color(page.colorAt(20, 20), "#ff0000", "background image");
    Expect.color(page.colorAt(120, 20), "#0000ff", "child keeps none");
});

suite.test("link-parameters", "applies to pseudo-elements and to every image property", (runner) => {
    const color = (css, x, y) => runner.render({
        xml: "<r><a/></r>", files: { "picture.svg": PICTURE }, css: "a { display: block; link-parameters: none } " + css
    }).page().colorAt(x, y);
    const red = "link-parameters: param(--ink, red)";
    Expect.color(color("a::before { display: block; content: url(picture.svg); " + red + " }", 20, 20), "#ff0000", "pseudo-element");
    Expect.color(color("a { height: 60px; border: 40px solid transparent; border-image: url(picture.svg) 10; " + red + " }", 20, 20),
        "#ff0000", "border image");
    const marked = runner.render({
        xml: "<r><a>x</a></r>", files: { "picture.svg": PICTURE },
        css: "a { display: list-item; margin-left: 100px; list-style-image: url(picture.svg); " + red + " }"
    }).page();
    Expect.color(marked.images().length > 0 ? marked.colorAt(marked.images()[0].visible.x0 + 1, marked.images()[0].visible.y0 + 1)
        : marked.colorAt(marked.fills("#ff0000")[0].visible.x0 + 1, marked.fills("#ff0000")[0].visible.y0 + 1), "#ff0000", "marker image");
});

suite.test("link-parameters", "passes any declaration value", (runner) => {
    const color = (value) => runner.render({
        xml: "<r><a/></r>", files: { "picture.svg": PICTURE },
        css: "a { display: block; content: url(picture.svg); link-parameters: " + value + " }"
    }).page().colorAt(20, 20);
    Expect.color(color("param(--ink, rgb(0, 255, 0))"), "#00ff00", "a function with commas");
    Expect.color(color("param(--ink,)"), "#000000", "empty after the comma");
    Expect.color(color("param(--ink, red), none"), "#0000ff", "none cannot be listed");
});

suite.test("link-parameters", "establishes environment variables for every use of env() in the resource", (runner) => {
    const svg = (inner) => "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"40\">" + inner + "</svg>";
    const color = (inner, address) => runner.render({
        xml: "<r><a/></r>", files: { "picture.svg": svg(inner) }, css: "a { display: block; content: url(\"picture.svg" + address + "\") }"
    }).page().colorAt(20, 20);
    const rect = "<rect width=\"40\" height=\"40\"/>";
    const attribute = "<rect width=\"40\" height=\"40\" fill=\"env(--ink, blue)\"/>";
    const group = "<g style=\"fill: env(--ink)\">" + rect + "</g>";
    const sheet = "<style>:root { --tone: env(--ink, blue) } rect { fill: var(--tone) }</style>" + rect;
    Expect.color(color(attribute, "#param(--ink,red)"), "#ff0000", "presentation attribute");
    Expect.color(color(attribute, ""), "#0000ff", "attribute fallback");
    Expect.color(color(group, "#param(--ink,red)"), "#ff0000", "inherited from a group");
    Expect.color(color(group, ""), "#000000", "no parameter and no fallback");
    Expect.color(color(sheet, "#param(--ink,red)"), "#ff0000", "default kept in a custom property");
    Expect.color(color(sheet, ""), "#0000ff", "default");
    Expect.color(color(attribute, "#param(--ink)"), "#000000", "empty value in the fragment");
});
