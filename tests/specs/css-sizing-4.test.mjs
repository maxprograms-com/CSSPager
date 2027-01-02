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
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const BLUE = "#0000ff";

class Ratios {
    box(runner, css, content = "", container = "") {
        return runner.render({
            xml: "<r><c><a>" + content + "</a></c></r>",
            css: "c { display: block; width: 200px; height: 300px; " + container + " } a { display: block; background: " + RED + "; " + css + " } b { display:"
                + " block; width: 60px; height: 40px }"
        }).page().box(RED);
    }

    contained(runner, css) {
        // A shrink-wrapped box with size containment takes exactly its contain-intrinsic size.
        return this.box(runner, "position: absolute; contain: size; " + css, "<b/>");
    }
}

const suite = new SpecSuite("css-sizing-4");
const fixture = new Ratios();
const PICTURE = new PngWriter().image(40, 20, () => [255, 0, 0]);

suite.test(["width", "inline-size"], "fit-content() is the fit-content formula with the argument as the available space", (runner) => {
    for (const property of ["width", "inline-size"]) {
        const at = (value) => fixture.box(runner, property + ": " + value, "abcd efgh").width;
        Expect.near(at("fit-content(80px)"), 80, "between");
        Expect.near(at("fit-content(20px)"), 48, "below min-content");
        Expect.near(at("fit-content(300px)"), 108, "above max-content");
        Expect.near(at("fit-content(30%)"), 60, "percentage");
        Expect.near(at("70px; " + property + ": fit-content(-5px)"), 70, "negative argument");
    }
});

suite.test(["min-width", "max-width"], "take fit-content()", (runner) => {
    Expect.near(fixture.box(runner, "max-width: fit-content(70px)", "abcd efgh").width, 70, "max-width");
    Expect.near(fixture.box(runner, "width: 10px; min-width: fit-content(70px)", "abcd efgh").width, 70, "min-width");
});

suite.test(["width", "height"], "contain keeps the aspect ratio inside the containing block", (runner) => {
    const at = (css) => fixture.box(runner, "width: contain; height: contain; " + css);
    Expect.box(at("aspect-ratio: 1"), { width: 200, height: 200 }, "square");
    Expect.box(at("aspect-ratio: 1 / 2"), { width: 150, height: 300 }, "limited by the height");
    Expect.box(at("aspect-ratio: 2"), { width: 200, height: 100 }, "limited by the width");
    Expect.box(at("aspect-ratio: 1; max-width: 100px"), { width: 100, height: 100 }, "maximum clamps the target");
    Expect.box(at(""), { width: 200, height: 300 }, "no ratio is stretch-fit");
});

suite.test("aspect-ratio", "carries minimum and maximum sizes to the other axis", (runner) => {
    const at = (css) => fixture.box(runner, "aspect-ratio: 2; " + css);
    Expect.box(at("max-height: 50px"), { width: 100, height: 50 }, "transferred maximum");
    Expect.box(at("min-height: 150px"), { width: 300, height: 150 }, "transferred minimum");
    Expect.box(at("min-height: 150px; max-width: 250px"), { width: 250, height: 150 }, "capped by the maximum");
    Expect.box(at("min-height: 150px; width: 100px"), { width: 100, height: 150 }, "a definite size is unaffected");
});

suite.test("aspect-ratio", "the automatic minimum is capped by the maximum and absent for scroll containers", (runner) => {
    const at = (css) => fixture.box(runner, "width: 100px; aspect-ratio: 10 / 1; " + css, "<b/>").height;
    Expect.near(at("max-height: 30px"), 30, "capped");
    Expect.near(at("overflow: hidden"), 10, "scroll container");
});

suite.test("aspect-ratio", "the automatic minimum also works on the width", (runner) => {
    const box = runner.render({
        xml: "<r><a><b/><e/></a></r>",
        css: "a { display: block; position: absolute; height: 100px; aspect-ratio: 1; background: " + RED + " } b { display: inline-block; width: 50px } "
            + "e { display: inline-block; width: 150px }"
    }).page().box(RED);
    Expect.near(box.width, 150, "widest content");
});

suite.test("aspect-ratio", "a percentage height resolves through the ratio, or behaves as auto", (runner) => {
    const at = (height) => runner.render({
        xml: "<r><c><a>content</a></c></r>",
        css: "c { display: block; float: left; " + height + " background: " + BLUE + " } a { display: block; height: 100%; aspect-ratio: 1; background: "
            + RED + " }"
    }).page();
    const definite = at("height: 100px;");
    Expect.box(definite.box(RED), { width: 100, height: 100 }, "definite container");
    Expect.near(definite.box(BLUE).width, 100, "container width");
    Expect.box(at("").box(RED), { width: 84, height: 84 }, "indefinite container");
});

suite.test("aspect-ratio", "a ratio-dependent height is not auto for margin collapsing", (runner) => {
    const page = runner.render({
        xml: "<r><a><b/></a><d/></r>",
        css: "a { display: block; width: 100px; aspect-ratio: 1 } b { display: block; height: 40px; margin-bottom: 40px } d { display: block; height: 10px;"
            + " background: " + RED + " }"
    }).page();
    Expect.near(page.box(RED).y0, 100, "the child margin stays inside");
});

suite.test("aspect-ratio", "a replaced element keeps its natural ratio only with auto", (runner) => {
    const at = (value) => {
        const page = runner.render({
            xml: "<r><a/></r>", files: { "p.png": PICTURE }, css: "a { display: block; content: url(p.png); width: 100px; aspect-ratio: " + value + " }"
        }).page();
        const box = page.images()[0].visible;
        return box.y1 - box.y0;
    };
    Expect.near(at("auto 1 / 1"), 50, "natural ratio");
    Expect.near(at("1 / 1"), 100, "specified ratio");
});

suite.test("aspect-ratio", "gives an SVG image with only a natural width its height", (runner) => {
    const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\"><rect width=\"100%\" height=\"100%\" fill=\"#ff0000\"/></svg>";
    const box = runner.render({
        xml: "<r><a/></r>", files: { "p.svg": svg }, css: "a { display: block; content: url(p.svg); width: auto; aspect-ratio: 2 }"
    }).page().box(RED);
    Expect.box(box, { width: 40, height: 20 }, "transferred");
});

suite.test("contain-intrinsic-size", "gives a max-content box its size, without scrollbars", (runner) => {
    Expect.box(fixture.box(runner, "width: max-content; contain: size; contain-intrinsic-size: 100px 100px; overflow: auto", "<b/>"),
        { width: 100, height: 100 }, "example");
    Expect.near(fixture.contained(runner, "width: 50px; height: 20px; contain-intrinsic-height: none").height, 20, "none");
});

suite.test("min-intrinsic-sizing", "keeps the contribution of an explicit content-based size", (runner) => {
    const page = runner.render({
        xml: "<r><c><a><b/></a></c></r>",
        css: "c { display: block; width: min-content; background: " + BLUE + " } a { display: block; overflow: hidden; width: min-content; "
            + "min-intrinsic-sizing: zero-if-scroll } b { display: block; width: 60px; height: 10px }"
    }).page();
    Expect.near(page.box(BLUE).width, 60, "min-content asked for");
});

suite.test("column-width", "takes fit-content() with a length", (runner) => {
    const page = runner.render({
        xml: "<r><a><b>abcd efgh</b><b>ijkl mnop</b></a></r>",
        css: "a { display: block; width: 400px; column-gap: 0; column-width: fit-content(80px) } b { display: block }"
    }).page();
    Expect.near(page.find("efgh").x, 80, "five columns of 80px");
});

suite.test("aspect-ratio", "computes the automatic dimension from the other", (runner) => {
    Expect.box(fixture.box(runner, "width: 100px; aspect-ratio: 2 / 1"), { width: 100, height: 50 }, "height from width");
    Expect.box(fixture.box(runner, "width: 100px; aspect-ratio: 2"), { width: 100, height: 50 }, "one number");
    Expect.box(fixture.box(runner, "height: 60px; aspect-ratio: 2 / 1"), { width: 120, height: 60 }, "width from height");
    Expect.box(fixture.box(runner, "aspect-ratio: 4 / 1"), { width: 200, height: 50 }, "stretched width");
    Expect.box(fixture.box(runner, "width: 100px; height: 30px; aspect-ratio: 1"), { width: 100, height: 30 }, "both definite");
});

suite.test("aspect-ratio", "auto, degenerate and invalid ratios", (runner) => {
    const at = (value) => fixture.box(runner, "width: 100px; min-height: 0; aspect-ratio: " + value, "<b/>");
    Expect.near(at("auto").height, 40, "auto follows the content");
    Expect.near(at("auto 2 / 1").height, 50, "auto with a ratio on a box without a natural ratio");
    Expect.near(at("0 / 1").height, 40, "degenerate ratio behaves as auto");
    for (const value of ["-1 / 1", "2 /", "2 2", "1px"]) {
        // The explicit zero minimum lets the ratio make the box shorter than its content.
        Expect.near(at("4 / 1; aspect-ratio: " + value).height, 25, "invalid " + value + " keeps 4 / 1");
    }
});

suite.test("aspect-ratio", "behaves as auto for a degenerate ratio beside auto", (runner) => {
    Expect.near(fixture.box(runner, "width: 100px; aspect-ratio: auto 0 / 1", "<b/>").height, 40, "height of the content");
});

suite.test("aspect-ratio", "does not make a non-replaced absolute box shrink to fit", (runner) => {
    const box = fixture.box(runner, "position: absolute; left: 0; right: 0; aspect-ratio: 2", "", "position: relative");
    Expect.box(box, { width: 200, height: 100 }, "justify-self normal still stretches");
});

suite.test("aspect-ratio", "keeps the items of the grid example square", (runner) => {
    const page = runner.render({
        xml: "<r><u><l/><l/><l/></u></r>",
        css: "u { display: grid; width: 200px; grid-template-columns: repeat(auto-fill, minmax(90px, 1fr)) } l { display: block; aspect-ratio: 1 / 1;"
            + " overflow: auto; background: " + RED + " }"
    }).page();
    const boxes = page.boxes(RED);
    Expect.box(boxes[1], { x: 100, width: 100, height: 100 }, "second item");
    Expect.box(boxes[2], { x: 0, y: 100, width: 100, height: 100 }, "second row");
});

suite.test("aspect-ratio", "the automatic minimum keeps the box as tall as its content", (runner) => {
    Expect.near(fixture.box(runner, "width: 100px; aspect-ratio: 10 / 1", "<b/>").height, 40, "content minimum");
    Expect.near(fixture.box(runner, "width: 100px; aspect-ratio: 10 / 1; min-height: 0", "<b/>").height, 10, "explicit minimum of zero");
});

suite.test("aspect-ratio", "applies to the box that box-sizing selects", (runner) => {
    Expect.box(fixture.box(runner, "width: 100px; aspect-ratio: 2; padding: 10px"), { width: 120, height: 70 }, "content-box");
    Expect.box(fixture.box(runner, "width: 100px; aspect-ratio: 2; padding: 10px; box-sizing: border-box"), { width: 100, height: 50 }, "border-box");
    // §4.2: with auto and a ratio the ratio works on the content box.
    Expect.box(fixture.box(runner, "width: 100px; aspect-ratio: auto 2; padding: 10px; box-sizing: border-box"), { width: 100, height: 60 }, "auto ratio");
});

suite.test(["width", "height"], "take stretch to fill the containing block less the margins", (runner) => {
    Expect.box(fixture.box(runner, "width: stretch; height: stretch; margin: 10px"), { width: 180, height: 280 }, "stretch");
    Expect.box(fixture.box(runner, "position: absolute; height: stretch"), { height: 600 }, "absolute in the initial containing block");
});

suite.test("contain-intrinsic-width", "is the width of a size-contained box's content", (runner) => {
    Expect.near(fixture.contained(runner, "contain-intrinsic-width: 80px").width, 80, "length");
    Expect.near(fixture.contained(runner, "contain-intrinsic-width: auto 70px").width, 70, "auto length");
    Expect.near(fixture.contained(runner, "contain-intrinsic-width: 80px; contain-intrinsic-width: -1px").width, 80, "negative");
    Expect.near(fixture.contained(runner, "contain-intrinsic-width: 80px; contain-intrinsic-width: 10%").width, 80, "percentage");
});

suite.test("contain-intrinsic-height", "is the height of a size-contained box's content", (runner) => {
    const at = (value) => fixture.contained(runner, "width: 50px; contain-intrinsic-height: " + value).height;
    Expect.near(at("60px"), 60, "length");
    Expect.near(at("auto 50px"), 50, "auto length");
    Expect.near(at("60px; contain-intrinsic-height: -2px"), 60, "negative");
});

suite.test("contain-intrinsic-size", "sets width then height, one value for both", (runner) => {
    Expect.box(fixture.contained(runner, "contain-intrinsic-size: 80px"), { width: 80, height: 80 }, "one");
    Expect.box(fixture.contained(runner, "contain-intrinsic-size: 80px 50px"), { width: 80, height: 50 }, "two");
    Expect.box(fixture.contained(runner, "contain-intrinsic-size: auto 80px auto 50px"), { width: 80, height: 50 }, "auto forms");
    Expect.box(fixture.contained(runner, "contain-intrinsic-size: 80px; contain-intrinsic-size: 1px 2px 3px"), { width: 80, height: 80 }, "invalid");
});

suite.test(["contain-intrinsic-inline-size", "contain-intrinsic-block-size"], "follow the writing mode", (runner) => {
    const css = "contain-intrinsic-inline-size: 80px; contain-intrinsic-block-size: 50px";
    Expect.box(fixture.contained(runner, css), { width: 80, height: 50 }, "horizontal");
    Expect.box(fixture.contained(runner, "writing-mode: vertical-rl; " + css), { width: 50, height: 80 }, "vertical");
});

suite.test("frame-sizing", "auto sizes an element without a frame as usual", (runner) => {
    for (const value of ["auto", "content-width", "content-height", "content-block-size", "content-inline-size"]) {
        // §6.3: it applies to replaced elements that embed a document; a block box is not one.
        Expect.box(fixture.box(runner, "frame-sizing: " + value, "<b/>"), { width: 200, height: 40 }, value);
    }
});

suite.test("min-intrinsic-sizing", "legacy lets a percentage-sized box give up its min-content contribution", (runner) => {
    const width = (value) => runner.render({
        xml: "<r><c><a><b/></a></c></r>",
        css: "c { display: block; width: min-content; background: " + BLUE + " } a { display: block; width: 100%; " + value + " } b { display: block;"
            + " width: 60px; height: 10px }"
    }).page();
    for (const value of ["", "min-intrinsic-sizing: legacy", "min-intrinsic-sizing: zero-if-scroll", "min-intrinsic-sizing: zero-if-extrinsic"]) {
        const page = width(value);
        const expected = value.endsWith("extrinsic") ? 0 : 60;
        if (expected === 0) {
            Expect.near(page.fills(BLUE).length, 0, value);
        } else {
            Expect.near(page.box(BLUE).width, expected, value);
        }
    }
});

suite.test("min-intrinsic-sizing", "compresses scroll containers, and combines both keywords", (runner) => {
    const fills = (value) => runner.render({
        xml: "<r><c><a><b/></a></c></r>",
        css: "c { display: block; width: min-content; background: " + BLUE + " } a { display: block; " + value + " } b { display: block;"
            + " width: 60px; height: 10px }"
    }).page().fills(BLUE).length;
    Expect.near(fills("overflow: hidden; min-intrinsic-sizing: zero-if-scroll"), 0, "scroll container");
    Expect.near(fills("max-width: 100%; min-intrinsic-sizing: zero-if-extrinsic"), 0, "extrinsic maximum");
    Expect.near(fills("overflow: hidden; min-intrinsic-sizing: zero-if-extrinsic zero-if-scroll"), 0, "both keywords");
    Expect.near(Math.min(fills("overflow: hidden; min-intrinsic-sizing: legacy"), 1), 1, "legacy");
    Expect.near(Math.min(fills("min-intrinsic-sizing: zero-if-extrinsic"), 1), 1, "an automatic size is not extrinsic");
});

for (const [property, key] of [["size", "size"], ["min-size", "min"], ["max-size", "max"]]) {
    suite.test(property, "sets the width and the height, one value for both", (runner) => {
        const base = key === "size" ? "" : key === "min" ? "width: 10px; height: 10px; " : "width: 180px; height: 180px; ";
        const at = (value) => fixture.box(runner, base + property + ": " + value);
        Expect.box(at("80px"), { width: 80, height: 80 }, "one value");
        Expect.box(at("80px 50px"), { width: 80, height: 50 }, "two values");
        Expect.box(at("40% 10%"), { width: 80, height: 30 }, "percentages");
        Expect.box(at("80px; " + property + ": 1px 2px 3px"), { width: 80, height: 80 }, "three values are invalid");
        Expect.box(at("80px; " + property + ": -1px"), { width: 80, height: 80 }, "negative is invalid");
    });
}
