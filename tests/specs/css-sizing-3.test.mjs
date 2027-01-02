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
const AHEAD = "writing-mode: horizontal-tb";
const DOWN = "writing-mode: vertical-rl";

class Sizing {
    red(runner, css, text = "abcd efgh", container = "") {
        // At 12px a glyph the default text has a min-content width of 48px and a max-content width of 108px.
        return runner.render({
            xml: "<r><c><a>" + text + "</a></c></r>",
            css: "c { display: block; width: 200px; height: 200px; background: " + BLUE + "; " + container + " } a { display: block; background: " + RED
                + "; " + css + " }"
        }).page().box(RED);
    }

    page(runner, xml, css, files) {
        return runner.render({ xml: "<r>" + xml + "</r>", css: css, files: files }).page();
    }

    picture(runner, css, svg) {
        return this.page(runner, "<c><a/></c>", "c { display: block; width: 200px } a { display: block; content: url(picture.svg); " + css + " }",
            { "picture.svg": svg }).box(RED);
    }
}

const suite = new SpecSuite("css-sizing-3");
const fixture = new Sizing();

for (const [property, key, mode] of [
    ["width", "width", AHEAD], ["height", "height", AHEAD], ["inline-size", "width", AHEAD], ["block-size", "height", AHEAD],
    ["inline-size", "height", DOWN], ["block-size", "width", DOWN]
]) {
    const size = (runner, value, extra = "") => fixture.red(runner, mode + "; " + property + ": " + value + "; " + extra)[key];
    suite.test(property, "lengths, percentages and invalid values in " + mode, (runner) => {
        Expect.near(size(runner, "70px"), 70, "length");
        Expect.near(size(runner, "3em"), 60, "em");
        Expect.near(size(runner, "25%"), 50, "percentage");
        Expect.near(size(runner, "calc(50% - 30px)"), 70, "calc");
        assert.throws(() => size(runner, "0"), /Nothing painted/, "a size of zero paints no background");
        for (const value of ["-5px", "5", "none", "10px 10px"]) {
            Expect.near(size(runner, "70px; " + property + ": " + value), 70, "invalid " + value);
        }
    });
}

for (const [property, key] of [["width", "width"], ["inline-size", "width"]]) {
    suite.test(property, "auto, min-content, max-content and fit-content", (runner) => {
        const size = (value, text) => fixture.red(runner, property + ": " + value, text)[key];
        Expect.near(size("auto"), 200, "auto stretches");
        Expect.near(size("min-content"), 48, "min-content");
        Expect.near(size("max-content"), 108, "max-content");
        Expect.near(size("fit-content"), 108, "fit-content with room");
        Expect.near(size("fit-content", "abcd efgh ijkl mnop qrst"), 200, "fit-content without room");
    });
}

for (const [property, key] of [["height", "height"], ["block-size", "height"]]) {
    suite.test(property, "intrinsic keywords give the content height", (runner) => {
        for (const value of ["auto", "min-content", "max-content", "fit-content"]) {
            Expect.near(fixture.red(runner, property + ": " + value + "; width: 60px")[key], 40, value);
        }
    });

    suite.test(property, "a percentage of an indefinite containing block behaves as auto", (runner) => {
        Expect.near(fixture.red(runner, property + ": 50%", "abcd", "height: auto")[key], 20, "percentage");
    });
}

for (const [property, key, size, mode] of [
    ["min-width", "width", "width", AHEAD], ["min-height", "height", "height", AHEAD], ["min-inline-size", "width", "inline-size", AHEAD],
    ["min-block-size", "height", "block-size", AHEAD], ["min-inline-size", "height", "inline-size", DOWN], ["min-block-size", "width", "block-size", DOWN]
]) {
    suite.test(property, "clamps a smaller size upwards in " + mode, (runner) => {
        const at = (value, base = "30px") => fixture.red(runner, mode + "; " + size + ": " + base + "; " + property + ": " + value)[key];
        Expect.near(at("70px"), 70, "length");
        Expect.near(at("25%"), 50, "percentage");
        Expect.near(at("10px"), 30, "smaller minimum");
        Expect.near(at("0"), 30, "zero");
        Expect.near(at("auto"), 30, "auto");
        for (const value of ["-5px", "none", "5"]) {
            Expect.near(at("70px; " + property + ": " + value), 70, "invalid " + value);
        }
    });

    suite.test(property, "wins over the maximum in " + mode, (runner) => {
        const maximum = property.replace("min-", "max-");
        const box = fixture.red(runner, mode + "; " + size + ": 100px; " + maximum + ": 40px; " + property + ": 60px");
        Expect.near(box[key], 60, "minimum over maximum");
    });
}

for (const [property, key, size, mode] of [
    ["max-width", "width", "width", AHEAD], ["max-height", "height", "height", AHEAD], ["max-inline-size", "width", "inline-size", AHEAD],
    ["max-block-size", "height", "block-size", AHEAD], ["max-inline-size", "height", "inline-size", DOWN], ["max-block-size", "width", "block-size", DOWN]
]) {
    suite.test(property, "clamps a larger size downwards in " + mode, (runner) => {
        const at = (value, base = "150px") => fixture.red(runner, mode + "; " + size + ": " + base + "; " + property + ": " + value)[key];
        Expect.near(at("70px"), 70, "length");
        Expect.near(at("25%"), 50, "percentage");
        Expect.near(at("190px"), 150, "larger maximum");
        Expect.near(at("none"), 150, "none");
        for (const value of ["-5px", "auto", "5"]) {
            Expect.near(at("70px; " + property + ": " + value), 70, "invalid " + value);
        }
    });
}

suite.test(["min-width", "max-width"], "take the intrinsic keywords", (runner) => {
    Expect.near(fixture.red(runner, "width: 10px; min-width: min-content").width, 48, "min-width min-content");
    Expect.near(fixture.red(runner, "width: 10px; min-width: max-content").width, 108, "min-width max-content");
    Expect.near(fixture.red(runner, "max-width: min-content").width, 48, "max-width min-content");
    Expect.near(fixture.red(runner, "max-width: max-content").width, 108, "max-width max-content");
    Expect.near(fixture.red(runner, "max-width: fit-content", "abcd efgh ijkl mnop qrst").width, 200, "max-width fit-content");
    Expect.near(fixture.red(runner, "width: 10px; min-width: fit-content").width, 108, "min-width fit-content");
});

suite.test(["width", "inline-size"], "stretch fills the containing block with the margin box", (runner) => {
    for (const property of ["width", "inline-size"]) {
        const at = (css) => fixture.red(runner, property + ": stretch; " + css);
        Expect.near(at("").width, 200, "no margins");
        Expect.near(at("margin: 0 10px").width, 180, "margins subtracted");
        Expect.near(at("margin: 0 auto").width, 200, "auto margins count as zero");
        Expect.near(at("padding: 0 10px; border-left: 5px solid " + RED + "; margin: 0 10px").width, 180, "border box inside margins");
        // The inner size cannot be negative, so the box keeps its padding.
        Expect.near(at("padding: 0 5px; margin: 0 150px").width, 10, "inner size floored at zero");
    }
});

suite.test(["min-width", "max-width"], "take stretch", (runner) => {
    Expect.near(fixture.red(runner, "width: 10px; margin: 0 10px; min-width: stretch").width, 180, "min-width");
    Expect.near(fixture.red(runner, "width: 500px; margin: 0 10px; max-width: stretch").width, 180, "max-width");
});

suite.test(["height", "block-size"], "stretch fills a definite containing block, simulating margin collapsing", (runner) => {
    for (const property of ["height", "block-size"]) {
        const at = (container) => fixture.red(runner, property + ": stretch; margin: 10px 0", "abcd", container).height;
        // Without border or padding on the parent the margins count as zero.
        Expect.near(at(""), 200, "margins collapse with the parent");
        Expect.near(at("padding: 1px 0"), 180, "padding stops collapsing");
        Expect.near(at("border-top: 1px solid " + BLUE), 190, "only the block-start side is stopped");
        Expect.near(at("display: flow-root"), 180, "independent formatting context");
    }
});

suite.test(["height", "min-height", "max-height"], "stretch against an indefinite height behaves as the initial value", (runner) => {
    const at = (css) => fixture.red(runner, css, "abcd", "height: auto").height;
    Expect.near(at("height: stretch"), 20, "height behaves as auto");
    Expect.near(at("height: 10px; min-height: stretch"), 10, "min-height behaves as 0");
    Expect.near(at("height: 50px; max-height: stretch"), 50, "max-height behaves as none");
    Expect.near(fixture.red(runner, "height: 10px; margin: 10px 0; min-height: stretch", "abcd", "padding: 1px 0").height, 180, "definite min-height");
    Expect.near(fixture.red(runner, "height: 500px; margin: 10px 0; max-height: stretch", "abcd", "padding: 1px 0").height, 180, "definite max-height");
});

suite.test("width", "stretch on a block formatting context next to a float leaves out the float", (runner) => {
    const box = fixture.page(runner, "<c><b/><a>ab</a></c>", "c { display: block; width: 200px } b { float: left; width: 50px; height: 100px } "
        + "a { display: flow-root; width: stretch; background: " + RED + " }").box(RED);
    Expect.box(box, { x0: 50, width: 150 }, "beside the float");
});

suite.test("width", "min-content keeps padding and border outside the content whatever box-sizing says", (runner) => {
    for (const sizing of ["content-box", "border-box"]) {
        Expect.near(fixture.red(runner, "width: min-content; padding: 0 10px; box-sizing: " + sizing).width, 68, sizing);
    }
});

suite.test("width", "max-content is floored by min-content when negative margins shrink it", (runner) => {
    const box = fixture.page(runner, "<a>abcd <b>efgh</b></a>", "a { display: block; width: max-content; background: " + RED
        + " } b { margin-left: -100px }").box(RED);
    Expect.near(box.width, 48, "floored");
});

suite.test("box-sizing", "follows the examples of the specification", (runner) => {
    const box = (sizing, side) => fixture.red(runner, "width: 100px; padding-left: " + side + "px; border-left: " + side + "px solid " + RED
        + "; box-sizing: " + sizing, "a");
    Expect.near(box("content-box", 10).width, 120, "content-box");
    Expect.near(box("border-box", 10).width, 100, "border-box");
    Expect.near(box("border-box", 60).width, 120, "padding and border larger than the width");
});

suite.test("height", "a percentage of a percentage of a definite length is definite", (runner) => {
    const page = fixture.page(runner, "<c><a><b/></a></c>", "c { display: block; height: 120px } a { display: block; height: 50% } "
        + "b { display: block; height: 50%; background: " + RED + " }");
    Expect.near(page.box(RED).height, 30, "grandchild");
});

suite.test("width", "a cyclic percentage counts as auto in the intrinsic size of a non-replaced box", (runner) => {
    const page = fixture.page(runner, "<c><a>abcdef</a></c>", "c { display: block; width: min-content; background: " + BLUE + " } "
        + "a { display: block; width: calc(20px + 50%); background: " + RED + " }");
    Expect.near(page.box(BLUE).width, 72, "container from the content");
    Expect.near(page.box(RED).width, 56, "percentage resolved afterwards");
});

suite.test("margin", "a cyclic percentage margin counts as zero in the intrinsic size", (runner) => {
    const page = fixture.page(runner, "<c><a>abcd</a></c>", "c { display: block; width: max-content; background: " + BLUE + " } "
        + "a { display: block; margin-left: 50%; background: " + RED + " }");
    Expect.near(page.box(BLUE).width, 48, "container");
    Expect.near(page.box(RED).x0, 24, "margin resolved afterwards");
});

suite.test("width", "a cyclic percentage on a replaced box has no min-content contribution", (runner) => {
    const picture = new PngWriter().image(40, 20, () => [255, 0, 0]);
    const width = (size, keyword) => {
        const page = fixture.page(runner, "<c><a/>ab</c>", "c { display: block; width: " + keyword + " } a { display: block; content: url(p.png); width: "
            + size + " }", { "p.png": picture });
        const box = page.images()[0].visible;
        return box.x1 - box.x0;
    };
    Expect.near(width("100%", "min-content"), 24, "zero for min-content, then resolved against the text");
    Expect.near(width("50%", "max-content"), 20, "initial value for max-content, then resolved against the picture");
});

suite.test("width", "a replaced element with only an aspect ratio is stretched to the containing block", (runner) => {
    const box = fixture.picture(runner, "",
        "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 2 1\"><rect width=\"2\" height=\"1\" fill=\"#ff0000\"/></svg>");
    Expect.box(box, { width: 200, height: 100 }, "stretch fit");
});

suite.test(["width", "min-width"], "a replaced element with no natural size is 300 by 150, or takes its minimum length", (runner) => {
    const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"100%\" height=\"100%\" fill=\"#ff0000\"/></svg>";
    Expect.box(fixture.picture(runner, "", svg), { width: 300, height: 150 }, "default");
    Expect.box(fixture.picture(runner, "min-width: 50px", svg), { width: 50, height: 150 }, "minimum length");
});

suite.test("column-width", "takes the sizing keywords", (runner) => {
    const at = (value, word, width = 400) => fixture.page(runner, "<a><b>abcd efgh</b><b>ijkl mnop</b></a>", "a { display: block; width: " + width
        + "px; column-gap: 0; column-width: " + value + " } b { display: block; orphans: 1; widows: 1 }").find(word).x;
    Expect.near(at("stretch", "ijkl"), 0, "stretch gives one column");
    Expect.near(at("max-content", "ijkl"), 400 / 3, "max-content gives three columns");
    Expect.near(at("fit-content", "ijkl"), 400 / 3, "fit-content with room");
    Expect.near(at("fit-content", "ijkl", 80), 0, "fit-content without room");
    Expect.near(at("min-content", "efgh"), 50, "min-content gives eight columns");
    Expect.near(at("min-content", "ijkl"), 100, "one line in each column");
});

suite.test("box-sizing", "content-box adds padding and border to the size and border-box includes them", (runner) => {
    const box = (value, extra = "") => fixture.red(runner, "width: 100px; height: 50px; padding: 10px; border: 5px solid " + RED + "; " + value + extra);
    Expect.box(box("box-sizing: content-box"), { width: 130, height: 80 }, "content-box");
    Expect.box(box("box-sizing: border-box"), { width: 100, height: 50 }, "border-box");
    Expect.box(box(""), { width: 130, height: 80 }, "initial");
    Expect.box(box("box-sizing: border-box; box-sizing: padding-box"), { width: 100, height: 50 }, "invalid value");
    // §3.3: the content box is floored at zero, so the border box is never smaller than padding and border.
    Expect.box(box("box-sizing: border-box", "; width: 10px; height: 10px"), { width: 30, height: 30 }, "floor");
    Expect.box(box("box-sizing: border-box", "; max-width: 60px; min-height: 90px"), { width: 60, height: 90 }, "limits follow box-sizing");
});

suite.test("box-sizing", "is not inherited", (runner) => {
    const box = fixture.red(runner, "width: 100px; padding: 10px", "abcd", "box-sizing: border-box; width: 200px");
    Expect.near(box.width, 120, "child keeps content-box");
});

suite.test("width", "fit-content takes the sizes of the specification example", (runner) => {
    for (const [container, width] of [["2ch", 36], ["9ch", 108], ["16ch", 132]]) {
        const box = fixture.red(runner, "width: fit-content", "abc def ehg", "width: " + container);
        Expect.near(box.width, width, "in " + container);
    }
});

suite.test(["min-height", "max-height"], "take the intrinsic keywords as the content height", (runner) => {
    for (const value of ["min-content", "max-content", "fit-content"]) {
        Expect.near(fixture.red(runner, "width: 60px; height: 10px; min-height: " + value).height, 40, "min-height " + value);
        Expect.near(fixture.red(runner, "width: 60px; height: 100px; max-height: " + value).height, 40, "max-height " + value);
    }
});

suite.test("width", "its keywords are taken by flex-basis", (runner) => {
    const at = (value) => fixture.red(runner, "flex: 0 0 " + value, "abcd efgh", "display: flex").width;
    Expect.near(at("min-content"), 48, "min-content");
    Expect.near(at("max-content"), 108, "max-content");
    Expect.near(at("fit-content"), 108, "fit-content");
});

suite.test("box-sizing", "affects flex-basis", (runner) => {
    const at = (value) => fixture.red(runner, "flex: 0 0 100px; padding: 0 10px; box-sizing: " + value, "a", "display: flex").width;
    Expect.near(at("border-box"), 100, "border-box");
    Expect.near(at("content-box"), 120, "content-box");
});

suite.test("box-sizing", "splits a container between two floats as in the specification example", (runner) => {
    const page = fixture.page(runner, "<c><a>ab</a><b>cd</b></c>", "c { display: block; width: 200px; border: 10px solid black } "
        + "a, b { box-sizing: border-box; width: 50%; border: 10px solid; float: left } a { background: " + RED + " } b { background: " + BLUE + " }");
    Expect.box(page.box(RED), { x: 10, y: 10, width: 100 }, "left half");
    Expect.box(page.box(BLUE), { x: 110, y: 10, width: 100 }, "right half");
});

suite.test("width", "a replaced element with only a ratio uses the initial containing block when the space is infinite", (runner) => {
    const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 2 1\"><rect width=\"2\" height=\"1\" fill=\"#ff0000\"/></svg>";
    const at = (css) => fixture.page(runner, "<c><a/></c>", "c { display: block; width: max-content } a { display: block; content: url(picture.svg); "
        + css + " }", { "picture.svg": svg }).box(RED);
    Expect.box(at(""), { width: 400, height: 200 }, "initial containing block");
    Expect.box(at("min-width: 50px"), { width: 50, height: 25 }, "minimum length");
});

suite.test("max-width", "a cyclic percentage counts as none in the intrinsic size", (runner) => {
    const page = fixture.page(runner, "<c><a>abcdef</a></c>", "c { display: block; width: min-content; background: " + BLUE + " } "
        + "a { display: block; max-width: 50%; background: " + RED + " }");
    Expect.near(page.box(BLUE).width, 72, "container");
    Expect.near(page.box(RED).width, 36, "resolved afterwards");
});

suite.test("width", "a cyclic percentage resolves against the intrinsic width of its containing block", (runner) => {
    const page = fixture.page(runner, "<c><a>abcdefgh</a></c>", "c { display: block; width: min-content; background: " + BLUE + " } "
        + "a { display: block; width: 50%; background: " + RED + " }");
    Expect.near(page.box(BLUE).width, 96, "the long word");
    Expect.near(page.box(RED).width, 48, "half of it");
});

suite.test("min-width", "resolves a cyclic percentage against zero for the intrinsic size", (runner) => {
    const page = fixture.page(runner, "<c><a>abcd</a></c>", "c { display: block; width: max-content; background: " + BLUE + " } "
        + "a { display: block; min-width: calc(80px + 50%); background: " + RED + " }");
    Expect.near(page.box(BLUE).width, 80, "only the length counts");
    Expect.near(page.box(RED).width, 120, "resolved afterwards");
});

suite.test("padding", "a cyclic percentage padding counts as zero in the intrinsic size", (runner) => {
    const page = fixture.page(runner, "<c><a>abcd</a></c>", "c { display: block; width: max-content; background: " + BLUE + " } "
        + "a { display: block; padding-left: 50%; background: " + RED + " }");
    Expect.near(page.box(BLUE).width, 48, "container");
    Expect.near(page.box(RED).width, 72, "padding resolved afterwards");
});

suite.test("column-gap", "a cyclic percentage gutter counts as zero in the intrinsic size", (runner) => {
    const page = fixture.page(runner, "<c><a>ab</a><b>cd</b></c>", "c { display: flex; width: max-content; column-gap: 10%; background: " + BLUE
        + " } b { background: " + RED + " }");
    Expect.near(page.box(BLUE).width, 48, "container");
    Expect.near(page.box(RED).x, 28.8, "gap resolved afterwards");
});

suite.test("max-width", "a cyclic percentage on a replaced box counts as zero for min-content", (runner) => {
    const picture = new PngWriter().image(40, 20, () => [255, 0, 0]);
    const width = (css) => {
        const page = fixture.page(runner, "<c><a/>ab</c>", "c { display: block; width: min-content; background: " + BLUE + " } "
            + "a { display: block; content: url(p.png); " + css + " }", { "p.png": picture });
        return page.box(BLUE).width;
    };
    Expect.near(width("max-width: 100%"), 24, "only the text");
    // §5.2.1: the minimum size of the other axis, transferred through the ratio, floors the contribution.
    Expect.near(width("width: 100%; min-height: 15px"), 30, "floored by the minimum height");
});

suite.test(["height", "min-height"], "resolve percentages again after a min-content minimum, as in the examples", (runner) => {
    const at = (article, aside) => {
        const page = fixture.page(runner, "<c><a><b/></a><d/></c>", "c { display: block; " + article + "; min-height: min-content; background: "
            + BLUE + " } a { display: block; height: " + aside + "; background: " + RED + " } b { display: block; height: 150px } "
            + "d { display: block; height: 30px }");
        return [page.box(BLUE).height, page.box(RED).height];
    };
    assert.deepEqual(at("height: 100px", "50%"), [180, 90], "a definite height");
    assert.deepEqual(at("height: auto", "50%"), [180, 150], "an indefinite height");
    assert.deepEqual(at("height: 100px", "200%"), [180, 360], "an overflowing percentage");
});
