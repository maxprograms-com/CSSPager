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

const suite = new SpecSuite("css-sizing-3-box-sizing");

const BOXED = "a { display: block; width: 100px; height: 60px; padding: 10px; border: 5px solid red; background: #00ff00 }"
    + " b { display: block; height: 4px; background: blue } ";
const boxed = (runner, css, content = "<b/>") => runner.render({ xml: "<r><a>" + content + "</a></r>", css: BOXED + css }).page();

suite.test("box-sizing", "applies width and height to the content box or to the border box", (runner) => {
    for (const css of ["", "a { box-sizing: content-box }", "a { box-sizing: padding-box }"]) {
        const page = boxed(runner, css);
        Expect.box(page.box("#00ff00"), { width: 130, height: 90 }, "content box " + css);
        Expect.near(page.box("#0000ff").width, 100, "content width " + css);
    }
    const page = boxed(runner, "a { box-sizing: border-box }");
    Expect.box(page.box("#00ff00"), { width: 100, height: 60 }, "border box");
    Expect.near(page.box("#0000ff").width, 70, "padding and border are subtracted");
});

suite.test("box-sizing", "floors the content size at zero", (runner) => {
    const page = boxed(runner, "a { box-sizing: border-box; width: 10px; height: 10px }", "");
    Expect.box(page.box("#00ff00"), { width: 30, height: 30 }, "padding and border remain");
});

suite.test("box-sizing", "gives min and max sizes the same meaning", (runner) => {
    const sized = (css) => boxed(runner, "a { box-sizing: border-box; " + css + " }", "").box("#00ff00");
    Expect.box(sized("width: 300px; height: 300px; max-width: 100px; max-height: 50px"), { width: 100, height: 50 }, "max");
    Expect.box(sized("width: 40px; height: 40px; min-width: 100px; min-height: 80px"), { width: 100, height: 80 }, "min");
    Expect.box(sized("max-width: 20px; max-height: 20px"), { width: 30, height: 30 }, "max inner size floored at zero");
    Expect.box(sized("min-width: 20px; width: 5px"), { width: 30 }, "min inner size floored at zero");
    Expect.box(sized("min-width: 120px; max-width: 80px; min-height: 90px; max-height: 70px"), { width: 120, height: 90 }, "min wins");
});

suite.test("box-sizing", "resolves percentages against the border box", (runner) => {
    const page = runner.render({
        xml: "<r><c><a/></c></r>",
        css: BOXED + "c { display: block; width: 200px; height: 200px } a { box-sizing: border-box; width: 50%; height: 50% }"
    }).page();
    Expect.box(page.box("#00ff00"), { width: 100, height: 100 }, "half of the container");
});

suite.test("box-sizing", "does not influence auto or keyword sizes", (runner) => {
    for (const value of ["content-box", "border-box"]) {
        const auto = boxed(runner, "a { box-sizing: " + value + "; width: auto; height: auto }");
        Expect.box(auto.box("#00ff00"), { width: 400, height: 34 }, "auto " + value);
        const keyword = boxed(runner, "a { box-sizing: " + value + "; width: min-content }", "aaaa");
        Expect.near(keyword.box("#00ff00").width, 78, "min-content " + value);
    }
});

suite.test("box-sizing", "is not inherited", (runner) => {
    const page = runner.render({
        xml: "<r><c><a/></c></r>", css: BOXED + "c { display: block; width: 200px; box-sizing: border-box }"
    }).page();
    Expect.box(page.box("#00ff00"), { width: 130, height: 90 }, "the child is content-box");
});

suite.test("box-sizing", "applies to absolutely positioned boxes", (runner) => {
    const sized = boxed(runner, "a { box-sizing: border-box; position: absolute; left: 10px; top: 20px }", "");
    Expect.box(sized.box("#00ff00"), { x: 10, y: 20, width: 100, height: 60 }, "given sizes");
    const stretched = boxed(runner, "a { box-sizing: border-box; position: absolute; left: 10px; right: 10px; width: auto }", "");
    Expect.box(stretched.box("#00ff00"), { x: 10, width: 380 }, "auto width");
});

suite.test("box-sizing", "splits a container between two floats", (runner) => {
    // The specification's example: borders of 50% boxes stay inside their halves.
    const page = runner.render({
        xml: "<r><c><d/><e/></c></r>",
        css: "c { display: flow-root; width: 380px; border: 10px solid black }"
            + " d, e { display: block; float: left; box-sizing: border-box; width: 50%; height: 40px; border: 10px ridge silver }"
            + " d { background: #00ff00 } e { background: blue }"
    }).page();
    Expect.box(page.box("#00ff00"), { x: 10, y: 10, width: 190, height: 40 }, "left half");
    Expect.box(page.box("#0000ff"), { x: 200, y: 10, width: 190, height: 40 }, "right half");
});

suite.test("box-sizing", "applies to SVG replaced elements and their constraints", (runner) => {
    const drawing = (css) => runner.render({
        xml: "<r><svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 10 5\"><rect width=\"10\" height=\"5\" fill=\"blue\"/></svg></r>",
        css: "svg { display: block; padding: 10px; box-sizing: border-box; background: #00ff00; " + css + " }"
    }).page();
    const sized = drawing("width: 100px");
    Expect.box(sized.box("#00ff00"), { width: 100, height: 60 }, "border box");
    Expect.box(sized.box("#0000ff"), { x: 10, y: 10, width: 80, height: 40 }, "content keeps the ratio");
    const limited = drawing("width: 100px; max-width: 60px");
    Expect.box(limited.box("#00ff00"), { width: 60, height: 40 }, "max inner width");
    Expect.box(limited.box("#0000ff"), { width: 40, height: 20 }, "constrained content");
});
