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

class Stepped {
    // A 50px high red box, followed by a blue one.
    boxes(runner, css) {
        const page = runner.render({
            xml: "<r><a/><b/></r>",
            css: "a { display: block; width: 100px; height: 50px; background: red; " + css + " } b { display: block; width: 100px; height: 10px; background: blue }"
        }).page();
        return { red: page.box("#ff0000"), blue: page.box("#0000ff") };
    }

    check(found, y, height, next, message) {
        Expect.box(found.red, { y, height }, message);
        Expect.box(found.blue, { y: next }, message + " next");
    }
}

const suite = new SpecSuite("css-rhythm-1");
const stepped = new Stepped();

suite.test("block-step-size", "makes the outer height a multiple of the step", (runner) => {
    // The extra 10px is split between the two margins and rounding is up.
    stepped.check(stepped.boxes(runner, "block-step-size: 30px"), 5, 50, 60, "30px");
    stepped.check(stepped.boxes(runner, "block-step-size: none"), 0, 50, 50, "none");
    stepped.check(stepped.boxes(runner, "block-step-size: 25px"), 0, 50, 50, "already a multiple");
});

suite.test("block-step-insert", "chooses where the extra space goes", (runner) => {
    const at = (value) => stepped.boxes(runner, "block-step-size: 30px; block-step-insert: " + value);
    stepped.check(at("margin-box"), 5, 50, 60, "margin-box");
    stepped.check(at("padding-box"), 0, 60, 60, "padding grows the box");
    stepped.check(at("content-box"), 0, 60, 60, "content grows the box");
});

suite.test("block-step-align", "chooses the side that receives the space", (runner) => {
    const at = (value) => stepped.boxes(runner, "block-step-size: 30px; block-step-align: " + value);
    stepped.check(at("auto"), 5, 50, 60, "auto splits");
    stepped.check(at("center"), 5, 50, 60, "center");
    stepped.check(at("start"), 0, 50, 60, "start keeps the start side fixed");
    stepped.check(at("end"), 10, 50, 60, "end");
});

suite.test("block-step-round", "rounds up, down or to the nearest step", (runner) => {
    const at = (value) => stepped.boxes(runner, "block-step-size: 30px; block-step-insert: content-box; block-step-round: " + value);
    stepped.check(at("up"), 0, 60, 60, "up");
    stepped.check(at("down"), 0, 30, 30, "down");
    stepped.check(at("nearest"), 0, 60, 60, "nearest");
});

suite.test("block-step", "is the shorthand", (runner) => {
    stepped.check(stepped.boxes(runner, "block-step: 30px content-box down"), 0, 30, 30, "all parts");
    stepped.check(stepped.boxes(runner, "block-step-size: 30px; block-step: none"), 0, 50, 50, "none");
    stepped.check(stepped.boxes(runner, "block-step: 30px start"), 0, 50, 60, "alignment");
});

suite.test("block-step-round", "takes the smaller change for nearest and grows on a tie", (runner) => {
    const at = (height) => stepped.boxes(runner, "height: " + height + "; block-step: 30px content-box nearest");
    stepped.check(at("40px"), 0, 30, 30, "closer below");
    stepped.check(at("45px"), 0, 60, 60, "tie");
});

suite.test("block-step-align", "follows align-self when auto inserts margin", (runner) => {
    const at = (value) => stepped.boxes(runner, "block-step-size: 30px; align-self: " + value);
    stepped.check(at("start"), 0, 50, 60, "start");
    stepped.check(at("end"), 10, 50, 60, "end");
});

suite.test("block-step-size", "counts the box's own margins and rejects negative lengths", (runner) => {
    // Outer height 70px grows to 90px, 10px on each side beyond the 10px margins.
    stepped.check(stepped.boxes(runner, "margin: 10px 0; block-step-size: 30px"), 20, 50, 90, "margins");
    stepped.check(stepped.boxes(runner, "block-step-size: -30px"), 0, 50, 50, "negative");
    stepped.check(stepped.boxes(runner, "block-step-size: 30px; block-step: 30px start; block-step: 30px"), 5, 50, 60, "shorthand resets");
});

suite.test("block-step-size", "takes no percentages, accepts CSS-wide keywords and is not inherited", (runner) => {
    stepped.check(stepped.boxes(runner, "block-step-size: 30%"), 0, 50, 50, "percentage");
    stepped.check(stepped.boxes(runner, "block-step-size: 30px; block-step-size: initial"), 0, 50, 50, "initial");
    const page = runner.render({
        xml: "<r><g><a/></g></r>",
        css: "g { display: block; block-step-size: 80px; block-step-align: start } a { display: block; width: 100px; height: 50px; background: red }"
    }).page();
    Expect.box(page.box("#ff0000"), { y: 0, height: 50 }, "the child is not stepped");
});

suite.test("block-step-size", "applies to block-level boxes, replaced ones included", (runner) => {
    const image = (display) => runner.render({
        xml: "<r><n/><b/></r>",
        css: "n { content: url(dot.png); display: " + display + " } b { display: block; width: 100px; height: 10px; background: blue }"
            + " n { block-step-size: 30px }",
        files: { "dot.png": PngWriter.solid(10, 50, [0, 0, 0]) }
    }).page();
    Expect.near(image("block").box("#0000ff").y, 60, "block-level image");
    assert.ok(image("inline").box("#0000ff").y < 60, "an inline image is not stepped");
});

suite.test("block-step-size", "establishes an independent formatting context", (runner) => {
    const page = runner.render({
        xml: "<r><a><c/></a><b/></r>",
        css: "a { display: block; width: 100px; background: red; block-step-size: 30px; block-step-align: start }"
            + " c { float: left; width: 10px; height: 50px } b { display: block; clear: none; width: 100px; height: 10px; background: blue }"
    }).page();
    Expect.box(page.box("#ff0000"), { y: 0, height: 50 }, "the float is contained");
    Expect.near(page.box("#0000ff").y, 60, "and the outer height stepped");
});

suite.test(["block-step-insert", "block-step-align"], "moves the space of a truncated margin to the other side", (runner) => {
    const document = runner.render({
        xml: "<r><f/><a/><b/></r>",
        css: "@page { size: 400px 100px } f { display: block; height: 90px } a { display: block; width: 100px; height: 50px; background: red;"
            + " block-step-size: 30px; block-step-align: end } b { display: block; width: 100px; height: 10px; background: blue }"
    });
    Expect.box(document.page(2).box("#ff0000"), { y: 0, height: 50 }, "nothing above at the top of the page");
    Expect.near(document.page(2).box("#0000ff").y, 60, "all of it below");
});

suite.test("block-step-size", "steps each fragment of a broken box", (runner) => {
    const document = runner.render({
        xml: "<r><a/><b/></r>",
        css: "@page { size: 400px 100px } a { display: block; width: 100px; height: 130px; background: red; block-step: 50px content-box }"
            + " b { display: block; width: 100px; height: 10px; background: blue }"
    });
    Expect.near(document.page(1).box("#ff0000").height, 100, "first fragment");
    Expect.near(document.page(2).box("#ff0000").height, 50, "second fragment");
    Expect.near(document.page(2).box("#0000ff").y, 50, "content after it");
});

suite.test("line-height-step", "gives a tall line as many steps as it needs and takes no percentages", (runner) => {
    const rows = (css) => runner.render({
        xml: "<r><p>aa bb</p></r>", css: "p { display: block; width: 60px; font-size: 40px; line-height: 40px; " + css + " }"
    }).page().lines();
    const tall = rows("line-height-step: 30px");
    Expect.near(tall[1].y - tall[0].y, 60, "two steps");
    Expect.near(tall[0].y - rows("")[0].y, 10, "centred in them");
    const percent = rows("line-height-step: 150%");
    Expect.near(percent[1].y - percent[0].y, 40, "percentage");
});

suite.test("line-height-step", "centres the line in the stepped height, is inherited and rejects negative lengths", (runner) => {
    const rows = (css) => runner.render({
        xml: "<r><g><p>aa bb</p></g></r>", css: "g, p { display: block; width: 30px; line-height: 20px } " + css
    }).page().lines();
    const plain = rows("");
    const stepped36 = rows("g { line-height-step: 36px }");
    Expect.near(stepped36[0].y - plain[0].y, 8, "half of the added space goes over the line");
    Expect.near(stepped36[1].y - stepped36[0].y, 36, "inherited");
    const negative = rows("p { line-height-step: -18px }");
    Expect.near(negative[1].y - negative[0].y, 20, "negative");
});

suite.test("line-height-step", "rounds line box heights up to a multiple of the step", (runner) => {
    const pitch = (value) => {
        const rows = runner.render({
            xml: "<r><p>aa bb</p></r>", css: "p { display: block; width: 30px; line-height: 20px; line-height-step: " + value + " }"
        }).page().lines();
        return rows[1].y - rows[0].y;
    };
    Expect.near(pitch("0"), 20, "zero");
    Expect.near(pitch("18px"), 36, "rounded up");
    Expect.near(pitch("20px"), 20, "exact");
});
