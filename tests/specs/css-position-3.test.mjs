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
const GREEN = "#00ff00";
const BLUE = "#0000ff";

class Positioning {
    render(runner, css, xml = "<r><c><a/></c></r>") {
        return runner.render({
            xml, css: "c { display: block; position: relative; width: 200px; height: 200px; margin: 100px 0 0 100px; background: " + BLUE
                + " } a { display: block; position: absolute; width: 40px; height: 20px; background: " + RED + " } b { display: block; height: 20px; background: "
                + GREEN + " } " + css
        });
    }

    red(runner, css) {
        return this.render(runner, "a { " + css + " }").page().box(RED);
    }
}

const suite = new SpecSuite("css-position-3");
const fixture = new Positioning();
const MODES = [
    ["horizontal-tb", "ltr", "top", "bottom", "left", "right"], ["horizontal-tb", "rtl", "top", "bottom", "right", "left"],
    ["vertical-rl", "ltr", "right", "left", "top", "bottom"], ["vertical-lr", "rtl", "left", "right", "bottom", "top"]
];
const PLACE = {
    top: (amount) => ({ y: 100 + amount }), left: (amount) => ({ x: 100 + amount }), bottom: (amount) => ({ y: 280 - amount }),
    right: (amount) => ({ x: 260 - amount })
};

for (const side of ["top", "right", "bottom", "left"]) {
    suite.test(side, "offsets an absolutely positioned box from the padding edge of its containing block", (runner) => {
        const at = (value, message, amount) => Expect.box(fixture.red(runner, side + ": " + value), PLACE[side](amount), message);
        at("10px", "length", 10);
        at("-10px", "negative", -10);
        at("25%", "percentage", 50);
        at("calc(10% + 5px)", "calc", 25);
        for (const value of ["10", "none", "10px 10px"]) {
            Expect.box(fixture.red(runner, side + ": 30px; " + side + ": " + value), PLACE[side](30), "invalid " + value);
        }
    });

    suite.test(side, "shifts a relatively positioned box without moving what follows it", (runner) => {
        const page = fixture.render(runner, "a { position: relative; " + side + ": 10px }", "<r><c><a/><b/></c></r>").page();
        const shift = { top: { x: 100, y: 110 }, left: { x: 110, y: 100 }, bottom: { x: 100, y: 90 }, right: { x: 90, y: 100 } };
        Expect.box(page.box(RED), shift[side], "shifted");
        Expect.near(page.box(GREEN).y, 120, "follower stays");
    });

    suite.test(side, "has no effect on a static box", (runner) => {
        Expect.box(fixture.red(runner, "position: static; " + side + ": 10px"), { x: 100, y: 100 }, "static");
    });
}

suite.test(["top", "bottom", "left", "right"], "over-constrained relative offsets keep the start side", (runner) => {
    const box = fixture.red(runner, "position: relative; top: 10px; bottom: 50px; left: 20px; right: 50px");
    Expect.box(box, { x: 120, y: 110 }, "ltr");
    const rtl = fixture.render(runner, "c { direction: rtl } a { position: relative; left: 20px; right: 50px }").page().box(RED);
    Expect.near(rtl.x, 210, "rtl keeps right");
});

suite.test(["left", "right", "top", "bottom"], "opposite insets stretch an automatic size", (runner) => {
    const box = fixture.red(runner, "width: auto; height: auto; left: 10px; right: 30px; top: 20px; bottom: 40px");
    Expect.box(box, { x: 110, y: 120, width: 160, height: 140 }, "stretched");
});

suite.test(["left", "right", "top", "bottom"], "leave the free space to auto margins of an absolute box", (runner) => {
    const box = fixture.red(runner, "left: 0; right: 0; top: 0; bottom: 0; margin: auto");
    Expect.box(box, { x: 180, y: 190, width: 40, height: 20 }, "centred");
    Expect.box(fixture.red(runner, "left: 0; right: 0; margin-left: auto"), { x: 260 }, "one auto margin");
});

suite.test(["left", "right"], "ignore the end inset of an over-constrained absolute box", (runner) => {
    Expect.box(fixture.red(runner, "left: 10px; right: 10px"), { x: 110 }, "left to right");
    Expect.box(fixture.render(runner, "c { direction: rtl } a { left: 10px; right: 10px }").page().box(RED), { x: 250 }, "right to left");
});

suite.test("position", "shrinks an absolute box with an automatic width to its content", (runner) => {
    const page = fixture.render(runner, "a { width: auto }", "<r><c><a>ab</a></c></r>").page();
    Expect.box(page.box(RED), { width: 24 }, "shrink to fit");
});

suite.test("position", "static, relative, absolute and fixed", (runner) => {
    Expect.box(fixture.red(runner, "position: static; left: 10px; top: 10px"), { x: 100, y: 100 }, "static");
    Expect.box(fixture.red(runner, "position: relative; left: 10px; top: 10px"), { x: 110, y: 110 }, "relative");
    Expect.box(fixture.red(runner, "position: absolute; left: 10px; top: 10px"), { x: 110, y: 110 }, "absolute");
    // §3.2: the containing block of a fixed box in paged media is the page area.
    Expect.box(fixture.red(runner, "position: fixed; left: 10px; top: 10px"), { x: 10, y: 10 }, "fixed");
    Expect.box(fixture.red(runner, "position: absolute; position: floating; left: 10px; top: 10px"), { x: 110, y: 110 }, "invalid value");
});

suite.test("position", "absolute uses the initial containing block when no ancestor is positioned", (runner) => {
    const page = fixture.render(runner, "c { position: static } a { left: 10px; top: 10px }").page();
    Expect.box(page.box(RED), { x: 10, y: 10 }, "initial containing block");
});

suite.test("position", "an absolutely positioned box with automatic insets stays at its static position", (runner) => {
    const page = fixture.render(runner, "", "<r><c><b/><a/></c></r>").page();
    Expect.box(page.box(RED), { x: 100, y: 120 }, "static position");
});

suite.test("position", "a fixed box is repeated on every page", (runner) => {
    const document = fixture.render(runner, "@page { size: 400px 200px; margin: 0 } c { display: block; position: static; margin: 0; height: 500px }"
        + " a { position: fixed; left: 10px; top: 10px }");
    assert.equal(document.count, 3, "pages");
    for (const page of document.pages) {
        Expect.box(page.box(RED), { x: 10, y: 10, width: 40, height: 20 }, "page " + page.number);
    }
});

suite.test("position", "sticky stays in flow where nothing scrolls", (runner) => {
    const page = fixture.render(runner, "a { position: sticky; top: 10px }", "<r><c><a/><b/></c></r>").page();
    Expect.box(page.box(RED), { x: 100, y: 100 }, "sticky box");
    Expect.near(page.box(GREEN).y, 120, "follower");
});

suite.test("inset", "one to four values set top, right, bottom and left", (runner) => {
    const box = (value) => fixture.red(runner, "width: auto; height: auto; inset: " + value);
    Expect.box(box("10px"), { x: 110, y: 110, width: 180, height: 180 }, "one");
    Expect.box(box("10px 20px"), { x: 120, y: 110, width: 160, height: 180 }, "two");
    Expect.box(box("10px 20px 30px"), { x: 120, y: 110, width: 160, height: 160 }, "three");
    Expect.box(box("10px 20px 30px 40px"), { x: 140, y: 110, width: 140, height: 160 }, "four");
    Expect.box(box("10px; inset: 1px 2px 3px 4px 5px"), { x: 110, y: 110, width: 180, height: 180 }, "five values are invalid");
    Expect.box(box("10px; inset: auto"), { x: 100, y: 100 }, "auto resets");
});

for (const axis of ["block", "inline"]) {
    for (const edge of ["start", "end"]) {
        const property = "inset-" + axis + "-" + edge;
        suite.test(property, "offsets from the side its writing mode and direction give", (runner) => {
            for (const [mode, direction, blockStart, blockEnd, inlineStart, inlineEnd] of MODES) {
                const side = axis === "block" ? (edge === "start" ? blockStart : blockEnd) : (edge === "start" ? inlineStart : inlineEnd);
                const box = fixture.red(runner, "writing-mode: " + mode + "; direction: " + direction + "; " + property + ": 10px");
                Expect.box(box, PLACE[side](10), mode + " " + direction);
            }
        });
    }

    suite.test("inset-" + axis, "sets both sides of the axis", (runner) => {
        for (const [mode, direction, blockStart, blockEnd, inlineStart, inlineEnd] of MODES) {
            const start = axis === "block" ? blockStart : inlineStart;
            const end = axis === "block" ? blockEnd : inlineEnd;
            const box = fixture.red(runner, "width: auto; height: auto; writing-mode: " + mode + "; direction: " + direction + "; inset-" + axis + ": 10px 30px");
            const gaps = { top: box.y - 100, left: box.x - 100, right: 300 - box.x - box.width, bottom: 300 - box.y - box.height };
            Expect.near(gaps[start], 10, mode + " " + direction + " start");
            Expect.near(gaps[end], 30, mode + " " + direction + " end");
            const single = fixture.red(runner, "width: auto; height: auto; writing-mode: " + mode + "; direction: " + direction + "; inset-" + axis + ": 15px");
            const vertical = start === "top" || start === "bottom";
            Expect.near(vertical ? single.height : single.width, 170, mode + " one value");
        }
    });
}

suite.test("position", "a transformed, contained or will-change ancestor holds absolute and fixed boxes", (runner) => {
    for (const property of ["transform: translate(0px)", "contain: layout", "contain: paint", "will-change: transform"]) {
        for (const scheme of ["absolute", "fixed"]) {
            const page = fixture.render(runner, "c { position: static; " + property + " } a { position: " + scheme + "; left: 10px; top: 10px }").page();
            Expect.box(page.box(RED), { x: 110, y: 110 }, scheme + " in " + property);
        }
    }
});

suite.test("position", "forms the containing block of an inline ancestor from its fragments", (runner) => {
    const at = (value) => fixture.render(runner, "p { display: block; margin: 0 } i { position: relative } a { top: 0; " + value + " }",
        "<r><p>xx <i>abc<a/></i></p></r>").page().box(RED);
    Expect.near(at("left: 0").x, 36, "start of the inline box");
    Expect.near(at("right: 0").x, 32, "end of the inline box");
});

suite.test("position", "an absolute box is blockified and does not float", (runner) => {
    const box = fixture.red(runner, "display: inline; float: right; left: 10px; top: 10px");
    Expect.box(box, { x: 110, y: 110, width: 40, height: 20 }, "float computes to none");
});

suite.test("position", "resolves a fixed box against the page area and never paginates it", (runner) => {
    const inside = fixture.render(runner, "@page { margin: 30px } a { position: fixed; left: 10%; top: 10px }").page();
    Expect.box(inside.box(RED), { x: 64, y: 40 }, "page area");
    const tall = fixture.render(runner, "@page { size: 400px 200px; margin: 0 } c { margin: 0; height: 100px } a { position: fixed; left: 0; top: 0;"
        + " height: 500px }");
    assert.equal(tall.count, 1);
});

suite.test("z-index", "paints positioned boxes over the flow, and only fixed and sticky ones form contexts when auto", (runner) => {
    const over = fixture.render(runner, "a { left: 0; top: 0 }", "<r><c><a/><b/></c></r>").page();
    Expect.color(over.colorAt(110, 110), RED, "over later content");
    const behind = (container) => fixture.render(runner, container + " a { z-index: -1; left: 10px; top: 10px }").page().colorAt(130, 120);
    Expect.color(behind(""), BLUE, "a relative box with z-index auto forms no context");
    Expect.color(behind("c { z-index: 0 }"), RED, "a stacking context");
    Expect.color(behind("c { position: fixed; left: 0; top: 0 }"), RED, "fixed forms a context");
    Expect.color(behind("c { position: sticky }"), RED, "sticky forms a context");
});

suite.test(["left", "right", "top", "bottom"], "take percentages from the size of the containing block in their axis", (runner) => {
    const box = fixture.render(runner, "c { height: 100px } a { left: 10%; top: 10% }").page().box(RED);
    Expect.box(box, { x: 120, y: 110 }, "width and height");
    const sized = fixture.red(runner, "left: 100px; width: 50%");
    Expect.near(sized.width, 100, "the original containing block, not the inset one");
});

suite.test(["left", "right"], "shift a relative box by one em in the three equivalent ways", (runner) => {
    for (const value of ["left: -1em; right: auto", "left: auto; right: 1em", "left: -1em; right: 5em"]) {
        Expect.near(fixture.red(runner, "position: relative; font-size: 20px; " + value).x, 80, value);
    }
});

suite.test("position", "a relative table row moves the cells that originate in it", (runner) => {
    const page = runner.render({
        xml: "<r><t><w><d/></w><w><d/></w></t></r>",
        css: "t { display: table; border-spacing: 0 } w { display: table-row } w + w { position: relative; top: 10px }"
            + " d { display: table-cell; width: 40px; height: 20px; background: red }"
    }).page();
    assert.deepEqual(page.boxes(RED).map((box) => Math.round(box.y)), [0, 30]);
});

suite.test(["justify-self", "align-self"], "align an absolute box inside its inset-modified containing block", (runner) => {
    const box = (value) => fixture.red(runner, "left: 0; right: 0; top: 0; bottom: 0; " + value);
    Expect.box(box("justify-self: center"), { x: 180, y: 100 }, "centre");
    Expect.box(box("justify-self: end; align-self: end"), { x: 260, y: 280 }, "end");
    Expect.box(box("align-self: center"), { y: 190 }, "block centre");
    Expect.box(box("left: 10px; right: 30px; justify-self: center"), { x: 170 }, "between the insets");
    Expect.box(box("width: 240px; justify-self: safe center"), { x: 100 }, "safe");
    Expect.box(box("width: 240px; justify-self: unsafe center"), { x: 80 }, "unsafe");
    const free = (value) => fixture.red(runner, value);
    Expect.box(free("justify-self: center"), { x: 180 }, "centred on the static position");
    Expect.box(free("justify-self: self-end"), { x: 260 }, "end of the containing block");
});

suite.test(["left", "right", "top", "bottom"], "divide negative space between auto margins and weaken an inset", (runner) => {
    const wide = fixture.red(runner, "width: 240px; left: 0; right: 0; margin: 0 auto");
    Expect.near(wide.x, 100, "the start margin is zero");
    const tall = fixture.red(runner, "height: 240px; top: 0; bottom: 0; margin: auto 0");
    Expect.near(tall.y, 80, "block margins stay equal");
    Expect.near(fixture.red(runner, "left: 10px; margin-left: auto").x, 110, "auto margin beside an auto inset");
    Expect.near(fixture.red(runner, "left: 150px; right: 150px").x, 250, "the end inset is the weaker one");
    Expect.near(fixture.red(runner, "right: 300px").x, -40, "the auto inset is the weaker one");
});

suite.test("position", "sizes an automatic absolute box by stretch or content, its limits and its ratio", (runner) => {
    const box = (value) => fixture.red(runner, "width: auto; height: auto; " + value);
    Expect.box(box("left: 0; right: 0; max-width: 50px; height: 20px"), { x: 100, width: 50 }, "maximum");
    Expect.box(box("left: 0; min-width: 70px; height: 20px"), { width: 70 }, "minimum");
    Expect.box(box("top: 0; bottom: 0; left: 0; aspect-ratio: 2 / 1"), { width: 400, height: 200 }, "the axis with an auto inset follows");
    Expect.box(box("top: 0; bottom: 0; left: 0; right: 0; aspect-ratio: 2 / 1"), { width: 200, height: 100 }, "the block axis follows");
    const replaced = runner.render({
        xml: "<r><c><a/></c></r>", files: { "dot.png": new PngWriter().solid(10, 10, [255, 0, 0]) },
        css: "c { display: block; position: relative; width: 200px; height: 200px } a { position: absolute; content: url(dot.png);"
            + " left: 0; right: 0; top: 0; bottom: 0 }"
    }).page();
    Expect.near(replaced.images()[0].visible.width, 10, "a replaced box is not stretched");
});

suite.test("position", "sizes a replaced absolute box from its height and ratio, or with the default sizes", (runner) => {
    const svg = (attributes) => "<svg xmlns=\"http://www.w3.org/2000/svg\" " + attributes + "></svg>";
    const box = (file, data, value) => runner.render({
        xml: "<r><c><a/></c></r>", files: { [file]: data },
        css: "c { display: block; position: relative; width: 200px; height: 200px } a { display: block; position: absolute; left: 0; top: 0;"
            + " content: url(" + file + "); background: red; " + value + " }"
    }).page();
    const dot = box("dot.png", new PngWriter().solid(10, 10, [0, 0, 255]), "height: 40px");
    Expect.near(dot.images()[0].visible.width, 40, "used height times the ratio");
    Expect.box(box("none.svg", svg(""), "").box(RED), { width: 300, height: 150 }, "no intrinsic size and no ratio");
    Expect.box(box("ratio.svg", svg("viewBox=\"0 0 2 1\""), "").box(RED), { width: 200, height: 100 }, "a ratio only");
});

suite.test("position", "offsets nested relative inline boxes as the comparison example does", (runner) => {
    const page = runner.render({
        xml: "<r><p>aa <o>bb <i>cc</i> dd</o> ee</p></r>",
        css: "p { display: block; margin: 40px 0 0 0 } o { position: relative; top: -12px; color: red }"
            + " i { position: relative; top: 12px; color: blue }"
    }).page();
    const base = page.find("aa").y;
    Expect.near(page.find("bb").y, base - 12, "outer moves up");
    Expect.near(page.find("cc").y, base, "inner comes back to its line");
    Expect.near(page.find("ee").y, base, "what follows stays");
    Expect.near(page.find("ee").x, 144, "and keeps its place");
});

suite.test("position", "takes an absolute inline box out of the text and flows its own content inside it", (runner) => {
    const page = runner.render({
        xml: "<r><p>before <o>outer <i>inner</i></o>after</p></r>",
        css: "p { display: block; margin: 0 } o { position: absolute; top: 200px; left: 200px; width: 200px }"
    }).page();
    Expect.near(page.find("outer").x, 200, "positioned from the initial containing block");
    Expect.near(page.find("inner").x, 272, "its child follows");
    Expect.near(page.find("after").x, 84, "the text around it joins");
    Expect.near(page.find("after").y, page.find("before").y, "on one line");
});

suite.test("position", "offsets from the first fragment of a positioned inline box that wraps", (runner) => {
    const render = (css) => runner.render({
        xml: "<r><p>body text <o>outer text that is long enough to wrap<i/></o></p></r>",
        css: "p { display: block; margin: 0 } i { display: block; position: absolute; top: 200px; left: -100px; width: 130px;"
            + " height: 130px; background: red } " + css
    }).page().box(RED);
    Expect.near(render("o { position: relative }").x, 20, "from the start of the first fragment");
    Expect.near(render("o { position: relative }").y, 200, "from the top of the first fragment", 3);
    Expect.near(render("").x, -100, "from the initial containing block");
    Expect.near(render("").y, 200, "from the initial containing block");
});

suite.test(["position", "left", "top"], "places a change bar beside its line", (runner) => {
    const page = runner.render({
        xml: "<r><p>one two three four five six seven THIS<b>--</b> word</p></r>",
        css: "r { padding: 0 40px } p { display: block; margin: 0 10px 0 0; position: relative; left: 10px }"
            + " b { position: absolute; top: auto; left: -1em; color: red }"
    }).page();
    const bar = page.find("--");
    Expect.near(bar.x, 30, "one em left of the paragraph in its final place");
    Expect.near(bar.y, page.find("THIS").y, "on the line of the word");
});

suite.test("position", "takes the static position of an inline box from its line and of a flex child from the alignment", (runner) => {
    const line = fixture.render(runner, "p { display: block; margin: 0 } a { display: inline }", "<r><c><p>ab<a/>cd</p></c></r>").page();
    Expect.box(line.box(RED), { x: 124, y: 100 }, "inline position");
    const flex = fixture.render(runner, "c { display: flex; justify-content: center; align-items: flex-end }").page();
    Expect.box(flex.box(RED), { x: 180, y: 280 }, "flex container");
});
