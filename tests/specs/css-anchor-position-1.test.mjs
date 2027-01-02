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

const ANCHOR = "r { position: relative; width: 400px; height: 600px } a { display: block; position: absolute; left: 150px; top: 200px; width: 100px;"
    + " height: 60px; anchor-name: --a; background: blue } t { display: block; position: absolute; width: 40px; height: 20px; background: red; ";

class Anchored {
    page(runner, css, extra = "", xml = "<r><a/><t/></r>") {
        return runner.render({ xml, css: ANCHOR + css + " } " + extra }).page();
    }

    box(runner, css, extra, xml) {
        return this.page(runner, css, extra, xml).box("#ff0000");
    }
}

const suite = new SpecSuite("css-anchor-position-1");
const anchored = new Anchored();

suite.test(["anchor-name", "position-anchor"], "choose the anchor that anchor() refers to", (runner) => {
    const at = "position-anchor: --a; left: anchor(right); top: anchor(bottom)";
    Expect.box(anchored.box(runner, at), { x: 250, y: 260 }, "default anchor");
    Expect.box(anchored.box(runner, "left: anchor(--a left); top: anchor(--a top)"), { x: 150, y: 200 }, "named anchor");
    Expect.box(anchored.box(runner, "left: anchor(--none left, 7px); top: 9px"), { x: 7, y: 9 }, "fallback");
    Expect.box(anchored.box(runner, "position-anchor: --a; width: anchor-size(width); left: 0; top: 0"), { width: 100 }, "anchor-size");
});

suite.test("anchor-name", "names a list, and the last element in tree order with the name wins", (runner) => {
    const at = "position-anchor: --a; left: anchor(left); top: anchor(top)";
    const listed = " a { anchor-name: --b, --a }";
    Expect.box(anchored.box(runner, "left: anchor(--b left); top: anchor(--a top)", listed), { x: 150, y: 200 }, "list");
    const two = "<r><a/><a n=\"2\"/><t/></r>";
    Expect.box(anchored.box(runner, at, "a[n] { left: 20px; top: 30px }", two), { x: 20, y: 30 }, "last one");
    // An absolutely positioned anchor after the querying box is not laid out before it.
    Expect.box(anchored.box(runner, "left: anchor(--a left, 3px); top: 4px", "", "<r><t/><a/></r>"), { x: 3, y: 4 }, "later anchor");
});

suite.test("position-anchor", "anchor() takes every side keyword and percentages", (runner) => {
    const left = (value) => anchored.box(runner, "position-anchor: --a; top: 0; left: anchor(" + value + ")").x;
    for (const [value, x] of [["left", 150], ["right", 250], ["center", 200], ["25%", 175], ["start", 150], ["end", 250],
        ["self-start", 150], ["self-end", 250], ["inside", 150], ["outside", 250]]) {
        Expect.near(left(value), x, value);
    }
    Expect.near(anchored.box(runner, "position-anchor: --a; top: 0; right: anchor(right)").x, 210, "right inset");
    Expect.near(anchored.box(runner, "position-anchor: --a; top: 0; right: anchor(inside)").x, 210, "inside of the right inset");
    Expect.near(left("top, 7px"), 7, "a side of the other axis uses the fallback");
});

suite.test("position-anchor", "anchor-size() takes a dimension, a default one and a fallback", (runner) => {
    const at = "position-anchor: --a; left: 0; top: 0; ";
    Expect.box(anchored.box(runner, at + "width: anchor-size(height)"), { width: 60 }, "the other dimension");
    Expect.box(anchored.box(runner, at + "height: anchor-size()"), { height: 60 }, "from the property");
    Expect.box(anchored.box(runner, at + "width: anchor-size(inline); height: anchor-size(block)"), { width: 100, height: 60 }, "logical");
    Expect.box(anchored.box(runner, at + "width: anchor-size(--none width, 33px)"), { width: 33 }, "fallback");
    Expect.box(anchored.box(runner, at + "width: calc(anchor-size(width) / 2)"), { width: 50 }, "in calc()");
});

suite.test(["position-anchor", "justify-self", "align-self"], "anchor-center centers the box on the anchor", (runner) => {
    const at = "position-anchor: --a; left: 0; right: 0; top: 0; bottom: 0; justify-self: anchor-center; align-self: anchor-center";
    Expect.box(anchored.box(runner, at), { x: 180, y: 220 }, "anchor-center");
});

suite.test("position-area", "spans two tracks and aligns toward the anchor", (runner) => {
    const at = (value) => anchored.box(runner, "position-anchor: --a; position-area: " + value);
    Expect.box(at("bottom span-left"), { x: 210, y: 260 }, "span-left");
    Expect.box(at("bottom span-right"), { x: 150, y: 260 }, "span-right");
    Expect.box(at("span-top left"), { x: 110, y: 240 }, "span-top");
    Expect.box(at("span-bottom right"), { x: 250, y: 200 }, "span-bottom");
    Expect.box(at("y-start x-end"), { x: 250, y: 180 }, "physical start and end");
    Expect.box(at("block-end inline-start"), { x: 110, y: 260 }, "logical");
    Expect.box(at("left"), { x: 110, y: 220 }, "one keyword spans the other axis");
});

suite.test("position-visibility", "hides the box of an invisible anchor by default", (runner) => {
    const count = (css) => anchored.page(runner, "position-anchor: --a; left: 0; top: 0; " + css, "a { visibility: hidden }").fills("#ff0000").length;
    assert.equal(count(""), 0, "initial value anchors-visible");
    assert.ok(count("position-visibility: always") > 0, "always");
});

suite.test("position-area", "places the box in the grid around the anchor", (runner) => {
    const at = (value) => anchored.box(runner, "position-anchor: --a; position-area: " + value);
    Expect.box(at("top left"), { x: 110, y: 180 }, "top left");
    Expect.box(at("bottom right"), { x: 250, y: 260 }, "bottom right");
    Expect.box(at("top center"), { x: 180, y: 180 }, "top centre");
    Expect.box(at("center right"), { x: 250, y: 220 }, "centre right");
    Expect.box(at("center"), { x: 180, y: 220 }, "centre");
    Expect.box(at("bottom span-all"), { x: 180, y: 260 }, "spanning");
});

suite.test("anchor-scope", "limits where an anchor name is visible", (runner) => {
    const xml = "<r><p><a/></p><t/></r>";
    const css = "position-anchor: --a; left: anchor(--a left, 5px); top: 0";
    Expect.box(anchored.box(runner, css, "p { display: block }", xml), { x: 150 }, "none");
    Expect.box(anchored.box(runner, css, "p { display: block; anchor-scope: --a }", xml), { x: 5 }, "scoped to the subtree");
    Expect.box(anchored.box(runner, css, "p { display: block; anchor-scope: all }", xml), { x: 5 }, "all");
});

const FLOW = "p { display: block; margin: 40px 0 0 30px; width: 100px; height: 10px; anchor-name: --a }";

suite.test("anchor-name", "prefers the nearest ancestor and accepts a later anchor that is not absolutely positioned", (runner) => {
    const at = "left: anchor(--a left, 3px); top: anchor(--a top, 4px)";
    Expect.box(anchored.box(runner, at, FLOW, "<r><p><t/></p><a/></r>"), { x: 30, y: 40 }, "ancestor over the last in tree order");
    Expect.box(anchored.box(runner, at, FLOW, "<r><t/><p/></r>"), { x: 30, y: 40 }, "in flow anchor later in the tree");
});

suite.test("anchor-name", "has no effect with none or without a principal box, and containment does not scope it", (runner) => {
    const at = "left: anchor(--a left, 3px); top: 0";
    Expect.box(anchored.box(runner, at, "a { anchor-name: none }"), { x: 3 }, "none");
    Expect.box(anchored.box(runner, at, "p { display: contents; anchor-name: --a } a { anchor-name: none }", "<r><p><a/></p><t/></r>"), { x: 3 },
        "display contents");
    Expect.box(anchored.box(runner, at, "p { display: block; contain: layout style }", "<r><p><a/></p><t/></r>"), { x: 150 }, "containment");
});

suite.test("anchor-name", "gives the box of the anchor after relative positioning and transforms", (runner) => {
    const at = "position-anchor: --a; left: anchor(left); top: anchor(top)";
    Expect.box(anchored.box(runner, at, "a { position: relative; left: 10px; top: 5px }"), { x: 10, y: 5 }, "relative");
    Expect.box(anchored.box(runner, at, "a { transform: rotate(90deg) }"), { x: 170, y: 180 }, "bounding rectangle of the rotated box");
});

suite.test("position-anchor", "normal, none and auto give an ordinary element no default anchor", (runner) => {
    for (const value of ["normal", "none", "auto"]) {
        const box = anchored.box(runner, "position-anchor: " + value + "; left: anchor(left, 3px); top: 4px");
        Expect.box(box, { x: 3, y: 4 }, value);
    }
});

suite.test("position-anchor", "auto names the originating element of a pseudo element and match-parent the anchor of the parent", (runner) => {
    const pseudo = runner.render({
        xml: "<r><p/></r>", css: "r { position: relative } p { display: block; width: 100px; height: 20px } p::after { content: \"\"; position: absolute;"
            + " position-anchor: auto; width: anchor-size(width, 7px); height: 10px; background: red }"
    }).page();
    Expect.box(pseudo.box("#ff0000"), { width: 100 }, "auto");
    // A fixed box is not in the containing block of its parent, where the anchor would not be an acceptable one.
    const match = anchored.box(runner, "position: fixed; position-anchor: match-parent; width: anchor-size(width, 7px); left: 0; top: 0",
        "p { display: block; position: absolute; left: 0; top: 0; position-anchor: --a }", "<r><a/><p><t/></p></r>");
    Expect.box(match, { width: 100 }, "match-parent");
});

const FULL = "position-anchor: --a; width: 100%; height: 100%; position-area: ";

suite.test("position-area", "makes the selected region the containing block for every keyword pairing", (runner) => {
    for (const [value, expected] of [
        ["top", { x: 0, y: 0, width: 400, height: 200 }],
        ["block-start", { x: 0, y: 0, width: 400, height: 200 }],
        ["inline-end", { x: 250, y: 0, width: 150, height: 600 }],
        ["x-start", { x: 0, y: 0, width: 150, height: 600 }],
        ["center", { x: 150, y: 200, width: 100, height: 60 }],
        ["span-all", { x: 0, y: 0, width: 400, height: 600 }],
        ["start", { x: 0, y: 0, width: 150, height: 200 }],
        ["end", { x: 250, y: 260, width: 150, height: 340 }],
        ["span-start", { x: 0, y: 0, width: 250, height: 260 }],
        ["span-all start", { x: 0, y: 0, width: 150, height: 600 }],
        ["block-start center", { x: 150, y: 0, width: 100, height: 200 }],
        ["left top", { x: 0, y: 0, width: 150, height: 200 }],
        ["left center", { x: 0, y: 200, width: 150, height: 60 }]
    ]) {
        Expect.box(anchored.box(runner, FULL + value), expected, value);
    }
});

suite.test("position-area", "resolves logical keywords by the containing block and self keywords by the box", (runner) => {
    Expect.box(anchored.box(runner, FULL + "x-start; direction: rtl"), { x: 0, width: 150 }, "x-start ignores the box");
    Expect.box(anchored.box(runner, FULL + "self-x-start; direction: rtl"), { x: 250, width: 150 }, "self-x-start");
    Expect.box(anchored.box(runner, FULL + "start", "r { direction: rtl }"), { x: 250, y: 0, width: 150, height: 200 }, "rtl containing block");
    Expect.box(anchored.box(runner, FULL + "start center", "r { writing-mode: vertical-rl }"), { x: 250, y: 200, width: 150, height: 60 },
        "the first ambiguous keyword is the block axis");
});

suite.test("position-area", "has no effect with none, without a default anchor, in flow or when invalid", (runner) => {
    const at = (css) => anchored.box(runner, "position-anchor: --a; " + css);
    Expect.box(at("position-area: none"), { x: 0, y: 0 }, "none");
    Expect.box(anchored.box(runner, "position-anchor: --none; position-area: bottom right"), { x: 0, y: 0 }, "no default anchor");
    Expect.box(at("position: relative; position-area: bottom right"), { x: 0, y: 0 }, "not absolutely positioned");
    for (const value of ["top bottom", "left right", "top block-start", "bottom self-inline-start", "top left center"]) {
        Expect.box(at("position-area: " + value), { x: 0, y: 0, width: 40, height: 20 }, value);
    }
});

suite.test("position-area", "resolves auto margins to zero, offsets insets from the area and grows the grid to the anchor", (runner) => {
    const at = "position-anchor: --a; position-area: bottom right; ";
    Expect.box(anchored.box(runner, at + "margin: auto"), { x: 250, y: 260 }, "auto margins");
    Expect.box(anchored.box(runner, at + "left: 10px; top: 5px"), { x: 260, y: 265 }, "insets");
    Expect.box(anchored.box(runner, FULL + "bottom span-all", "a { left: -50px }"), { x: -50, width: 450 }, "anchor before the start edge");
    Expect.box(anchored.box(runner, FULL + "bottom span-all", "a { left: 350px }"), { x: 0, width: 450 }, "anchor past the end edge");
});

suite.test("position-anchor", "anchor() resolves start, end and percentages by writing mode", (runner) => {
    const left = (value, box = "", extra = "") => anchored.box(runner, "position-anchor: --a; top: 0; " + box + "left: anchor(" + value + ")", extra).x;
    Expect.near(left("self-start", "direction: rtl; "), 250, "self-start of an rtl box");
    Expect.near(left("start", "direction: rtl; "), 150, "start follows the containing block");
    Expect.near(left("start", "", "r { direction: rtl }"), 250, "start in an rtl containing block");
    Expect.near(left("25%", "", "r { direction: rtl }"), 225, "percentage from the start side");
    Expect.near(left("right --a"), 250, "the name may follow the side");
});

suite.test("position-anchor", "anchor() works in logical insets and math functions", (runner) => {
    const at = (css) => anchored.box(runner, "position-anchor: --a; " + css);
    Expect.box(at("inset-inline-start: anchor(end); inset-block-start: anchor(top)"), { x: 250, y: 200 }, "start insets");
    Expect.box(at("left: 0; inset-block-end: anchor(top)"), { y: 180 }, "the same side in the end inset");
    Expect.box(at("top: 0; left: calc(anchor(right) + 5px)"), { x: 255 }, "calc()");
    const two = "<r><a/><a n=\"2\"/><t/></r>";
    const second = "a[n] { left: 20px; anchor-name: --b }";
    Expect.box(anchored.box(runner, "top: 0; left: max(anchor(--a left), anchor(--b left))", second, two), { x: 150 }, "max()");
    Expect.box(anchored.box(runner, "top: 0; left: min(anchor(--a left), anchor(--b left))", second, two), { x: 20 }, "min()");
});

suite.test("position-anchor", "an unresolvable anchor() takes its fallback or makes the declaration invalid", (runner) => {
    const at = (css) => anchored.box(runner, "position-anchor: --a; top: 0; " + css);
    Expect.box(at("left: 9px; left: anchor(--none left)"), { x: 0 }, "invalid at computed value time");
    Expect.box(at("left: anchor(top)"), { x: 0 }, "wrong axis without fallback");
    Expect.box(at("left: anchor(--none left, 50%)"), { x: 200 }, "percentage fallback");
    Expect.box(at("position: relative; left: anchor(left, 7px)"), { x: 7 }, "not absolutely positioned");
    Expect.box(at("left: 0; width: anchor(right)"), { width: 40 }, "only allowed in insets");
    Expect.box(at("left: 0; margin-left: anchor(right)"), { x: 0 }, "not in margins");
});

suite.test("position-area", "aligns toward the anchor, toward a single non auto inset, and shifts to stay in the containing block", (runner) => {
    const at = (css, extra) => anchored.box(runner, "position-anchor: --a; position-area: " + css, extra);
    Expect.box(at("span-x-start top"), { x: 210, y: 180 }, "end alignment in both axes");
    Expect.box(at("bottom right; right: 0"), { x: 360, y: 260 }, "toward the non auto inset");
    Expect.box(at("bottom span-right; width: 200px", "a { left: 250px }"), { x: 200 }, "shifted into the containing block");
    Expect.box(at("bottom span-right; width: 200px; left: 0", "a { left: 250px }"), { x: 250 }, "a single inset is unsafe");
    Expect.box(at("bottom span-all; width: 200px", "a { left: 0 }"), { x: 0 }, "anchor-center shifts");
});

suite.test(["justify-self", "align-self"], "anchor-center zeroes auto insets and is center without a default anchor", (runner) => {
    Expect.box(anchored.box(runner, "position-anchor: --a; justify-self: anchor-center"), { x: 180, y: 0 }, "auto insets");
    Expect.box(anchored.box(runner, "position-anchor: --a; align-self: anchor-center; left: 0"), { x: 0, y: 220 }, "block axis");
    Expect.box(anchored.box(runner, "position-anchor: --a; justify-self: anchor-center; width: 200px", "a { left: 0 }"), { x: 0 }, "shifted");
    Expect.box(anchored.box(runner, "position-anchor: --none; left: 0; right: 0; top: 0; justify-self: anchor-center"), { x: 180 }, "no anchor");
});

suite.test("position-anchor", "anchor-size() works in sizing properties, insets and margins only", (runner) => {
    const at = (css) => anchored.box(runner, "position-anchor: --a; left: 0; top: 0; " + css);
    Expect.box(at("width: 200px; max-width: anchor-size(width)"), { width: 100 }, "max-width");
    Expect.box(at("min-width: anchor-size(width)"), { width: 100 }, "min-width");
    Expect.box(at("min-height: anchor-size(height)"), { height: 60 }, "min-height");
    Expect.box(at("height: 200px; max-height: anchor-size(height)"), { height: 60 }, "max-height");
    Expect.box(at("left: anchor-size(width)"), { x: 100 }, "inset");
    Expect.box(at("margin-left: anchor-size(height); margin-top: anchor-size(width)"), { x: 60, y: 100 }, "margins");
    Expect.box(at("width: anchor-size(height --a)"), { width: 60 }, "size before name");
    Expect.box(at("width: anchor-size(--a)"), { width: 100 }, "name only");
    Expect.box(at("padding-left: anchor-size(width)"), { width: 40 }, "not allowed in padding");
});

suite.test("position-anchor", "anchor-size() maps logical keywords by writing mode and falls back when unresolvable", (runner) => {
    const at = (css) => anchored.box(runner, "position-anchor: --a; left: 0; top: 0; " + css);
    Expect.box(at("writing-mode: vertical-rl; width: anchor-size(self-inline)"), { width: 60 }, "self-inline of the box");
    Expect.box(at("writing-mode: vertical-rl; height: anchor-size(self-block)"), { height: 100 }, "self-block of the box");
    Expect.box(at("writing-mode: vertical-rl; width: anchor-size(inline)"), { width: 100 }, "inline of the containing block");
    Expect.box(at("position: relative; width: anchor-size(width, 7px)"), { width: 7 }, "not absolutely positioned");
    Expect.box(at("width: anchor-size(--none width, 50%)"), { width: 200 }, "percentage fallback");
    Expect.box(at("margin-left: 9px; margin-left: anchor-size(--none width)"), { x: 0 }, "invalid at computed value time");
});

const EDGE = " a { left: 300px }";
const RIGHT = "position-anchor: --a; left: anchor(right); top: anchor(top); ";

suite.test("position-try-fallbacks", "takes the next option that does not overflow", (runner) => {
    Expect.box(anchored.box(runner, RIGHT, EDGE), { x: 400 }, "none overflows");
    Expect.box(anchored.box(runner, RIGHT + "position-try-fallbacks: flip-inline", EDGE), { x: 260 }, "flip-inline");
    Expect.box(anchored.box(runner, "position-anchor: --a; position-area: top; position-try-fallbacks: flip-block", " a { top: 0 }"), { y: 60 },
        "flip-block");
    const named = " @position-try --left { left: auto; right: anchor(left) }";
    Expect.box(anchored.box(runner, RIGHT + "position-try-fallbacks: --left", EDGE + named), { x: 260 }, "named option");
});

suite.test("position-try-fallbacks", "combines tactics, takes position areas and keeps the base style when nothing fits", (runner) => {
    const corner = " r { height: 500px } a { left: 300px; top: 440px }";
    const below = "position-anchor: --a; left: anchor(right); top: anchor(bottom); position-try-fallbacks: ";
    Expect.box(anchored.box(runner, below + "flip-block flip-inline", corner), { x: 260, y: 420 }, "both axes");
    Expect.box(anchored.box(runner, below + "flip-block, flip-inline", corner), { x: 400, y: 500 }, "neither alone fits");
    Expect.box(anchored.box(runner, "position-anchor: --a; position-area: right; position-try-fallbacks: left", EDGE), { x: 260 }, "position area");
    Expect.box(anchored.box(runner, RIGHT + "position-try-fallbacks: flip-start", " a { left: 300px; top: 100px }"), { x: 300, y: 160 }, "flip-start");
});

const SQUEEZED = "position-anchor: --a; left: anchor(left); top: anchor(bottom); bottom: 330px; ";
const SIDES = " @position-try --above { top: auto; bottom: anchor(top) } @position-try --below { top: anchor(bottom); bottom: auto }";

suite.test("position-try-order", "orders the options by the space they give when the box overflows", (runner) => {
    // §6.5: only a box that overflows tries its options, so the base style leaves 10px for a box of 20px.
    const at = (value) => anchored.box(runner, SQUEEZED + "position-try-fallbacks: --above, --below; position-try-order: " + value, SIDES);
    Expect.box(at("normal"), { y: 180 }, "normal keeps the order of the list");
    Expect.box(at("most-height"), { y: 260 }, "most height is below");
    const fits = "position-anchor: --a; left: anchor(left); bottom: anchor(top); position-try-fallbacks: --below; position-try-order: most-height";
    Expect.box(anchored.box(runner, fits, SIDES), { y: 180 }, "a box that does not overflow keeps its base style");
});

suite.test("position-try", "is the shorthand of order and fallbacks", (runner) => {
    Expect.box(anchored.box(runner, RIGHT + "position-try: flip-inline", EDGE), { x: 260 }, "fallbacks");
    Expect.box(anchored.box(runner, RIGHT + "position-try: most-width flip-inline", EDGE), { x: 260 }, "order and fallbacks");
});

suite.test("position-try-fallbacks", "ignores unknown names, keeps list order and applies only to absolutely positioned boxes", (runner) => {
    const at = (value, extra = "") => anchored.box(runner, RIGHT + "position-try-fallbacks: " + value, EDGE + extra).x;
    const two = " @position-try --a1 { left: 10px } @position-try --a2 { left: 20px }";
    Expect.near(at("none"), 400, "none");
    Expect.near(at("--nope"), 400, "unknown name alone");
    Expect.near(at("--nope, flip-inline"), 260, "unknown name skipped");
    Expect.near(at("--a2, --a1", two), 20, "the first that fits");
    Expect.near(at("flip-x"), 260, "flip-x");
    Expect.near(anchored.box(runner, "position-anchor: --a; position-area: top; position-try-fallbacks: flip-y", " a { top: 0 }").y, 60, "flip-y");
    Expect.near(anchored.box(runner, RIGHT + "position: relative; left: 390px; position-try-fallbacks: --a1", EDGE + two).x, 390, "in flow");
});

suite.test("position-try-fallbacks", "flips margins, transforms a named option and flips a position area", (runner) => {
    const tactic = RIGHT + "margin-left: 5px; position-try-fallbacks: flip-inline";
    Expect.box(anchored.box(runner, tactic, EDGE), { x: 255 }, "margins swap");
    const named = " @position-try --m { margin-left: 10px }";
    Expect.box(anchored.box(runner, RIGHT + "position-try-fallbacks: --m flip-inline", EDGE + named), { x: 250 }, "option then tactic");
    Expect.box(anchored.box(runner, RIGHT + "position-try-fallbacks: flip-inline --m", EDGE + named), { x: 250 }, "either order in the value");
    Expect.box(anchored.box(runner, "position-anchor: --a; position-area: bottom right; position-try-fallbacks: flip-inline", EDGE),
        { x: 260, y: 260 }, "position area");
});

suite.test("position-try-fallbacks", "tests the margin box and skips an option with a negative containing block", (runner) => {
    const margin = " @position-try --m { margin-right: 0; margin-left: 5px }";
    Expect.box(anchored.box(runner, RIGHT + "margin-right: 120px; position-try-fallbacks: --m", margin), { x: 255 }, "margin box overflows");
    const negative = " @position-try --n { left: 390px; right: 390px; width: 0 }";
    Expect.box(anchored.box(runner, RIGHT + "position-try-fallbacks: --n, flip-inline", EDGE + negative), { x: 260, width: 40 }, "negative size");
});

const NARROW = "position-anchor: --a; top: 0; left: anchor(right); right: 190px; position-try-fallbacks: --left, --right; ";
const ENDS = " a { left: 100px } @position-try --left { left: auto; right: anchor(left) } @position-try --right { left: anchor(right); right: auto }";

suite.test("position-try-order", "sorts by the logical and physical sizes and keeps the order of equal ones", (runner) => {
    // The base style leaves 10px for a box of 40px, --left gives it 100px and --right 200px.
    const at = (value) => anchored.box(runner, NARROW + "position-try-order: " + value, ENDS).x;
    Expect.near(at("normal"), 60, "normal");
    Expect.near(at("most-width"), 200, "most-width");
    Expect.near(at("most-inline-size"), 200, "most-inline-size");
    Expect.near(at("most-height"), 60, "equal heights keep the order");
    Expect.near(at("most-block-size"), 60, "equal block sizes keep the order");
    const block = SQUEEZED + "position-try-fallbacks: --above, --below; position-try-order: ";
    Expect.box(anchored.box(runner, block + "most-block-size", SIDES), { y: 260 }, "most-block-size");
    Expect.box(anchored.box(runner, block + "most-inline-size", SIDES), { y: 180 }, "equal inline sizes keep the order");
});

suite.test("position-try", "resets the order to normal when it is omitted", (runner) => {
    const at = SQUEEZED + "position-try-order: most-height; position-try: --above, --below";
    Expect.box(anchored.box(runner, at, SIDES), { y: 180 }, "order reset");
});

suite.test("@position-try", "accepts only positioning, sizing and alignment properties", (runner) => {
    const rule = " @position-try --o { left: auto; right: anchor(left); background: green; width: 30px; margin-top: 5px }";
    const box = anchored.box(runner, RIGHT + "position-try-fallbacks: --o", EDGE + rule);
    Expect.box(box, { x: 270, y: 205, width: 30 }, "accepted properties apply and the color stays");
    const area = " @position-try --p { left: auto; top: auto; position-area: left }";
    Expect.box(anchored.box(runner, RIGHT + "position-try-fallbacks: --p", EDGE + area), { x: 260, y: 220 }, "position-area");
    const anchor = " a[n] { left: 20px; anchor-name: --b } @position-try --q { position-anchor: --b }";
    Expect.box(anchored.box(runner, RIGHT + "position-try-fallbacks: --q", EDGE + anchor, "<r><a n=\"2\"/><a/><t/></r>"), { x: 120 },
        "position-anchor");
});

suite.test("@position-try", "cascades between the author and important declarations", (runner) => {
    const at = (rules, css = RIGHT) => anchored.box(runner, css + "position-try-fallbacks: --o", EDGE + rules).x;
    Expect.near(at(" @position-try --o { left: 10px } @position-try --o { left: 20px }"), 20, "the last rule of a name wins");
    Expect.near(at(" @position-try --o { left: revert; right: anchor(left) }"), 260, "revert");
    Expect.near(at(" @position-try --o { left: 10px !important; right: anchor(left); left: auto }"), 260, "important is invalid");
    const important = "position-anchor: --a; left: anchor(right) !important; top: anchor(top); ";
    Expect.near(at(" @position-try --o { left: 10px }", important), 400, "author important wins");
    Expect.near(at(" @position-try o { left: 10px }"), 400, "the name must be a dashed ident");
});

suite.test("position-try-fallbacks", "try tactics mirror percentages, alignment, sizes and position areas", (runner) => {
    const percent = "position-anchor: --a; left: anchor(75%); top: 0; position-try-fallbacks: flip-inline";
    Expect.box(anchored.box(runner, percent, EDGE), { x: 285 }, "100% minus the percentage");
    const aligned = "position-anchor: --a; left: anchor(left); right: 0; top: 0; width: 120px; justify-self: start;"
        + " position-try-fallbacks: flip-inline";
    Expect.box(anchored.box(runner, aligned, EDGE), { x: 280 }, "self alignment");
    const sized = RIGHT + "width: anchor-size(width); position-try-fallbacks: flip-start";
    Expect.box(anchored.box(runner, sized, " a { left: 300px; top: 100px }"), { x: 300, y: 160, width: 20, height: 60 }, "swapped sizes");
    const area = "position-anchor: --a; position-area: left span-bottom; position-try-fallbacks: flip-start";
    Expect.box(anchored.box(runner, area, " a { left: 0 }"), { x: 0, y: 160, width: 20, height: 40 }, "left span-bottom becomes top span-right");
    const variable = "position-anchor: --a; --l: anchor(right); left: var(--l); top: 0; position-try-fallbacks: flip-inline";
    Expect.box(anchored.box(runner, variable, EDGE), { x: 260 }, "variables are substituted first");
});

suite.test("position-visibility", "hides for an anchor clipped by an intervening box and hides what is anchored to a hidden box", (runner) => {
    const at = "position-anchor: --a; left: 0; top: 0; ";
    const nested = "<r><p><a/></p><t/></r>";
    const clip = (size) => "p { display: block; position: relative; overflow: hidden; width: " + size + "; height: " + size + " }";
    const count = (css, extra, xml) => anchored.page(runner, css, extra, xml).fills("#ff0000").length;
    assert.equal(count(at, clip("50px"), nested), 0, "fully clipped");
    assert.ok(count(at, clip("230px"), nested) > 0, "partly clipped");
    assert.ok(count(at + "position-visibility: always", clip("50px"), nested) > 0, "always");
    const chain = "u { display: block; position: absolute; width: 10px; height: 10px; left: 0; top: 0; background: #00ff00;"
        + " position-anchor: --t } a { visibility: hidden }";
    assert.equal(anchored.page(runner, at + "anchor-name: --t", chain, "<r><a/><t/><u/></r>").fills("#00ff00").length, 0, "chain");
    const child = "c { display: block; width: 10px; height: 10px; visibility: visible; background: #00ff00 } a { visibility: hidden }";
    assert.equal(anchored.page(runner, at, child, "<r><a/><t><c/></t></r>").fills("#00ff00").length, 0, "force-hidden hides descendants");
});

suite.test("position-visibility", "needs a default anchor, looks at overflow after position-try and combines conditions", (runner) => {
    const count = (css, extra) => anchored.page(runner, css, extra).fills("#ff0000").length;
    assert.ok(count("position-anchor: none; left: anchor(--a left); top: 0", "a { visibility: hidden }") > 0, "no default anchor");
    assert.ok(count(RIGHT + "position-visibility: no-overflow; position-try-fallbacks: flip-inline", EDGE) > 0, "a fallback fits");
    assert.equal(count(RIGHT + "position-visibility: anchors-valid no-overflow", EDGE), 0, "combined");
    assert.ok(count(RIGHT + "position-visibility: always no-overflow", EDGE) > 0, "always does not combine");
    assert.ok(count(RIGHT + "position-visibility: anchors-valid", EDGE) > 0, "a replaced value no longer hides overflow");
});

suite.test("position-visibility", "hides a box by the chosen condition", (runner) => {
    const count = (css, extra) => anchored.page(runner, css, extra).fills("#ff0000").length;
    assert.ok(count(RIGHT + "position-visibility: always", EDGE) > 0, "always");
    assert.equal(count(RIGHT + "position-visibility: no-overflow", EDGE), 0, "no-overflow hides an overflowing box");
    assert.equal(count("top: 0; left: anchor(--none right); position-visibility: anchors-valid", ""), 0, "anchors-valid");
    assert.ok(count(RIGHT + "position-visibility: anchors-visible", "") > 0, "anchors-visible");
});

suite.test("anchor-name", "uses the border box of the anchor and is not moved by filters", (runner) => {
    const at = "position-anchor: --a; left: anchor(left); top: anchor(top); width: anchor-size(width); height: anchor-size(height)";
    const edges = "a { margin: 10px; border: 5px solid black; padding: 3px }";
    Expect.box(anchored.box(runner, at, edges), { x: 160, y: 210, width: 116, height: 76 }, "border box");
    Expect.box(anchored.box(runner, at, "a { filter: drop-shadow(50px 50px 0 black) }"), { x: 150, y: 200, width: 100, height: 60 }, "filter");
});

suite.test("anchor-name", "takes the bounding rectangle of the fragments of an anchor seen from outside its columns", (runner) => {
    const columns = "a { position: static; width: auto; height: 100px } m { display: block; column-count: 2; column-gap: 0 }";
    const outside = "position-anchor: --a; left: anchor(left); top: anchor(top); width: anchor-size(width); height: anchor-size(height)";
    Expect.box(anchored.box(runner, outside, columns, "<r><m><a/></m><t/></r>"), { x: 0, y: 0, width: 400, height: 50 }, "outside");
    const inside = "position-anchor: --a; left: 0; top: 0; width: anchor-size(width); height: 10px";
    const wrapper = columns + " w { display: block; position: relative }";
    Expect.box(anchored.box(runner, inside, wrapper, "<r><m><w><a/><t/></w></m></r>"), { x: 0, width: 200 }, "unfragmented inside");
});

suite.test("anchor-name", "names inline boxes and ignores anchors whose contents are skipped", (runner) => {
    const inline = "p { display: block; margin-left: 30px } s { anchor-name: --i }";
    Expect.box(anchored.box(runner, "left: anchor(--i left, 3px); top: 100px", inline, "<r><p><s>x</s></p><t/></r>"), { x: 30 }, "inline box");
    const hidden = "p { display: block; content-visibility: hidden }";
    Expect.box(anchored.box(runner, "left: anchor(--a left, 3px); top: 0", hidden, "<r><p><a/></p><t/></r>"), { x: 3 }, "skipped contents");
});

suite.test("anchor-name", "accepts a later absolutely positioned anchor whose containing block is laid out before", (runner) => {
    const relative = "p { display: block; position: relative; margin-left: 30px; height: 10px }";
    const at = "left: anchor(--a left, 3px); top: anchor(--a top, 4px)";
    Expect.box(anchored.box(runner, at, relative, "<r><t/><p><a/></p></r>"), { x: 180, y: 200 }, "through the containing block");
});

suite.test("anchor-scope", "limits lookups of the scoped names to the subtree", (runner) => {
    const at = "left: anchor(--a left, 5px); top: 0";
    const nested = "<r><a/><p><t/></p></r>";
    Expect.box(anchored.box(runner, at, "p { display: block; anchor-scope: --a }", nested), { x: 5 }, "outside anchor out of reach");
    Expect.box(anchored.box(runner, at, "p { display: block; anchor-scope: all }", nested), { x: 5 }, "all");
    Expect.box(anchored.box(runner, at, "p { display: block; anchor-scope: --b }", nested), { x: 150 }, "another name");
    Expect.box(anchored.box(runner, at, "p { display: block; anchor-scope: --b, --a }", nested), { x: 5 }, "list");
    const page = runner.render({
        xml: "<r><p><c/><t/></p><p><c/><u/></p></r>",
        css: "r { position: relative } p { display: block; height: 100px; anchor-scope: --i } c { display: block; height: 20px; anchor-name: --i }"
            + " t, u { display: block; position: absolute; left: 0; top: anchor(--i top); width: 10px; height: 10px; background: red }"
            + " u { background: #00ff00 }"
    }).page();
    Expect.box(page.box("#ff0000"), { y: 0 }, "first component");
    Expect.box(page.box("#00ff00"), { y: 100 }, "second component");
});

suite.test("position-anchor", "normal takes the implicit anchor when there is a position area, and position resets it", (runner) => {
    const pseudo = (css) => runner.render({
        xml: "<r><p/></r>", css: "r { position: relative; height: 100px } p { display: block; margin-left: 100px; width: 50px; height: 20px; anchor-scope: all }"
            + " p::after { content: \"\"; position: absolute; width: 10px; height: 10px; background: red; position-area: bottom right; " + css + " }"
    }).page().box("#ff0000");
    Expect.box(pseudo(""), { x: 150, y: 20 }, "normal behaves as auto");
    const none = pseudo("position-anchor: none; left: 0; top: 0");
    Expect.box(none, { x: 0, y: 0 }, "none");
    Expect.box(anchored.box(runner, "position-anchor: --a; position: absolute; left: anchor(left, 3px); top: 0"), { x: 3 }, "reset by position");
});

suite.test("position-anchor", "match-parent and inherit take the anchor of the parent or originating element", (runner) => {
    const at = (value) => "position-anchor: " + value + "; width: anchor-size(width, 7px); left: 0; top: 0";
    const parent = "p { display: block; position-anchor: --a }";
    const xml = "<r><a/><p><t/></p></r>";
    Expect.box(anchored.box(runner, at("inherit"), parent, xml), { width: 100 }, "inherit");
    Expect.box(anchored.box(runner, at("match-parent"), "p { display: block }", xml), { width: 7 }, "parent without anchor");
    const originating = "p { display: block; position: absolute; position-anchor: --a } p::after { content: \"\"; position: fixed; left: 0; top: 0;"
        + " height: 10px; background: #00ff00; position-anchor: match-parent; width: anchor-size(width, 7px) }";
    Expect.box(anchored.page(runner, at("none"), originating, "<r><a/><p/><t/></r>").box("#00ff00"), { width: 100 }, "pseudo element");
});

suite.test("position-anchor", "anchor() takes inside and outside in both axes, nested fallbacks, inset and logical insets", (runner) => {
    const at = (css) => anchored.box(runner, "position-anchor: --a; " + css);
    Expect.box(at("left: 0; top: anchor(inside)"), { y: 200 }, "inside of top");
    Expect.box(at("left: 0; top: anchor(outside)"), { y: 260 }, "outside of top");
    Expect.box(at("left: 0; bottom: anchor(inside)"), { y: 240 }, "inside of bottom");
    Expect.box(at("left: 0; bottom: anchor(outside)"), { y: 180 }, "outside of bottom");
    Expect.box(at("top: 0; left: anchor(200%)"), { x: 350 }, "over 100%");
    Expect.box(at("top: 0; left: anchor(-50%)"), { x: 100 }, "negative percentage");
    Expect.box(at("top: 0; left: anchor(--none left, anchor(right))"), { x: 250 }, "anchor() as fallback");
    Expect.box(at("inset: anchor(bottom) auto auto anchor(right)"), { x: 250, y: 260 }, "inset shorthand");
    Expect.box(at("top: 0; inset-inline-start: anchor(left)"), { x: 150 }, "physical side in its axis");
    Expect.box(at("left: 0; inset-block-start: anchor(left, 7px)"), { y: 7 }, "physical side in the other axis");
});

suite.test("position-anchor", "anchor-size() defaults to the axis of insets, margins and logical sizes", (runner) => {
    const at = (css) => anchored.box(runner, "position-anchor: --a; left: 0; top: 0; " + css);
    Expect.box(at("inline-size: anchor-size(); block-size: anchor-size()"), { width: 100, height: 60 }, "logical sizes");
    Expect.box(at("left: anchor-size(); top: anchor-size()"), { x: 100, y: 60 }, "insets");
    Expect.box(at("margin-left: anchor-size(); margin-top: anchor-size()"), { x: 100, y: 60 }, "margins");
    Expect.box(at("margin-inline-start: anchor-size()"), { x: 100 }, "logical margin");
});

suite.test("position-area", "takes every physical, logical and self keyword", (runner) => {
    for (const [value, expected] of [
        ["right", { x: 250, y: 0, width: 150, height: 600 }],
        ["left", { x: 0, y: 0, width: 150, height: 600 }],
        ["bottom", { x: 0, y: 260, width: 400, height: 340 }],
        ["y-start", { x: 0, y: 0, width: 400, height: 200 }],
        ["y-end", { x: 0, y: 260, width: 400, height: 340 }],
        ["x-end", { x: 250, y: 0, width: 150, height: 600 }],
        ["block-end", { x: 0, y: 260, width: 400, height: 340 }],
        ["inline-start", { x: 0, y: 0, width: 150, height: 600 }],
        ["span-left", { x: 0, y: 0, width: 250, height: 600 }],
        ["span-right", { x: 150, y: 0, width: 250, height: 600 }],
        ["span-top", { x: 0, y: 0, width: 400, height: 260 }],
        ["span-bottom", { x: 0, y: 200, width: 400, height: 400 }],
        ["span-x-start", { x: 0, y: 0, width: 250, height: 600 }],
        ["span-x-end", { x: 150, y: 0, width: 250, height: 600 }],
        ["span-y-start", { x: 0, y: 0, width: 400, height: 260 }],
        ["span-y-end", { x: 0, y: 200, width: 400, height: 400 }],
        ["span-block-start", { x: 0, y: 0, width: 400, height: 260 }],
        ["span-block-end", { x: 0, y: 200, width: 400, height: 400 }],
        ["span-inline-start", { x: 0, y: 0, width: 250, height: 600 }],
        ["span-inline-end", { x: 150, y: 0, width: 250, height: 600 }],
        ["span-end", { x: 150, y: 200, width: 250, height: 400 }],
        ["start end", { x: 250, y: 0, width: 150, height: 200 }],
        ["self-start", { x: 0, y: 0, width: 150, height: 200 }],
        ["self-end", { x: 250, y: 260, width: 150, height: 340 }],
        ["span-self-start", { x: 0, y: 0, width: 250, height: 260 }],
        ["span-self-end", { x: 150, y: 200, width: 250, height: 400 }],
        ["self-x-end", { x: 250, y: 0, width: 150, height: 600 }],
        ["self-y-start", { x: 0, y: 0, width: 400, height: 200 }],
        ["self-y-end", { x: 0, y: 260, width: 400, height: 340 }],
        ["span-self-x-start", { x: 0, y: 0, width: 250, height: 600 }],
        ["span-self-x-end", { x: 150, y: 0, width: 250, height: 600 }],
        ["span-self-y-start", { x: 0, y: 0, width: 400, height: 260 }],
        ["span-self-y-end", { x: 0, y: 200, width: 400, height: 400 }],
        ["self-block-start", { x: 0, y: 0, width: 400, height: 200 }],
        ["self-block-end", { x: 0, y: 260, width: 400, height: 340 }],
        ["self-inline-start", { x: 0, y: 0, width: 150, height: 600 }],
        ["self-inline-end", { x: 250, y: 0, width: 150, height: 600 }],
        ["span-self-block-start", { x: 0, y: 0, width: 400, height: 260 }],
        ["span-self-block-end", { x: 0, y: 200, width: 400, height: 400 }],
        ["span-self-inline-start", { x: 0, y: 0, width: 250, height: 600 }],
        ["span-self-inline-end", { x: 150, y: 0, width: 250, height: 600 }]
    ]) {
        Expect.box(anchored.box(runner, FULL + value), expected, value);
    }
    for (const value of ["self-start end", "block-start left", "inline-start self-block-end", "x-start block-end"]) {
        Expect.box(anchored.box(runner, "position-anchor: --a; position-area: " + value), { x: 0, y: 0 }, value);
    }
});

suite.test("position-area", "yields to an explicit self alignment and to a single block inset", (runner) => {
    const at = (css) => anchored.box(runner, "position-anchor: --a; " + css);
    Expect.box(at("position-area: bottom left; justify-self: start"), { x: 0, y: 260 }, "justify-self");
    Expect.box(at("position-area: bottom right; align-self: end"), { x: 250, y: 580 }, "align-self");
    Expect.box(at("position-area: bottom right; bottom: 0"), { x: 250, y: 580 }, "single bottom inset");
});

suite.test("position-try-fallbacks", "resolves flip-inline in the writing mode of the containing block", (runner) => {
    const at = "position-anchor: --a; top: anchor(bottom); left: anchor(left); position-try-fallbacks: flip-inline";
    const vertical = "r { writing-mode: vertical-rl } a { top: 560px }";
    Expect.box(anchored.box(runner, at, vertical), { x: 150, y: 540 }, "inline axis is vertical");
});

suite.test("position-try-fallbacks", "flip-start swaps margins and sizes, and a tactic on an unknown name does nothing", (runner) => {
    const css = RIGHT + "margin-left: 5px; margin-top: 9px; position-try-fallbacks: flip-start";
    Expect.box(anchored.box(runner, css, " a { left: 300px; top: 100px }"), { x: 309, y: 165, width: 20, height: 40 }, "flip-start");
    Expect.box(anchored.box(runner, RIGHT + "position-try-fallbacks: --nope flip-inline", EDGE), { x: 400 }, "unknown name");
});

suite.test("position-try-fallbacks", "tests the inset modified containing block and tries at least five options", (runner) => {
    const inset = " @position-try --in { left: 20px; right: auto }";
    const narrow = "position-anchor: --a; left: 200px; right: 170px; top: 0; position-try-fallbacks: --in";
    Expect.box(anchored.box(runner, narrow, inset), { x: 20 }, "narrower than the box");
    const many = " @position-try --w1 { left: 401px } @position-try --w2 { left: 402px } @position-try --w3 { left: 403px }"
        + " @position-try --w4 { left: 404px } @position-try --in { left: 20px }";
    Expect.box(anchored.box(runner, RIGHT + "position-try-fallbacks: --w1, --w2, --w3, --w4, --in", EDGE + many), { x: 20 }, "fifth");
    const child = "c { display: block; width: 500px; height: 5px }";
    const fits = "position-anchor: --a; left: 200px; top: 0; position-try-fallbacks: --in";
    Expect.box(anchored.box(runner, fits, child + inset, "<r><a/><t><c/></t></r>"), { x: 200 }, "descendants do not count");
});

suite.test("position-try-order", "resolves logical sizes by the writing mode of the containing block", (runner) => {
    const at = (value) => anchored.box(runner, NARROW + "position-try-order: " + value, "r { writing-mode: vertical-rl }" + ENDS).x;
    Expect.near(at("most-block-size"), 200, "the block size is the width");
    Expect.near(at("most-inline-size"), 60, "equal inline sizes keep the order");
});

suite.test("@position-try", "cascades by layers like other name defining rules", (runner) => {
    const layered = " @position-try --o { left: 10px } @layer x { @position-try --o { left: 20px } }";
    Expect.box(anchored.box(runner, RIGHT + "position-try-fallbacks: --o", EDGE + layered), { x: 10 }, "unlayered wins");
});

suite.test("position-visibility", "counts clipping by clip-path and paint containment between the anchor and the containing block", (runner) => {
    const at = "position-anchor: --a; left: 0; top: 0; ";
    const nested = "<r><p><a/></p><t/></r>";
    const count = (css, extra, xml) => anchored.page(runner, css, extra, xml).fills("#ff0000").length;
    const box = "p { display: block; position: relative; width: 50px; height: 50px; ";
    assert.equal(count(at, box + "contain: paint }", nested), 0, "paint containment");
    assert.equal(count(at, "p { display: block; clip-path: inset(0 0 100% 0) }", nested), 0, "clip-path");
    assert.ok(count(at, box + "overflow: hidden }", "<r><p><a/><t/></p></r>") > 0, "clipper is the containing block");
    const shadow = box + "overflow: hidden } a { box-shadow: -150px -200px 0 black }";
    assert.ok(count(at, shadow, nested) > 0, "ink overflow is not clipped");
});

suite.test(["position-anchor", "position-area", "position-try"], "place the tooltip of the introduction over its anchor, or under it when there is no room", (runner) => {
    const tooltip = "position: fixed; position-anchor: --a; position-area: block-start; position-try: flip-block; max-inline-size: 20em; width: 500px";
    Expect.box(anchored.box(runner, tooltip), { x: 0, y: 180, width: 400 }, "over the anchor");
    Expect.box(anchored.box(runner, tooltip, "a { top: 0 }"), { x: 0, y: 60, width: 400 }, "under the anchor");
});

suite.test(["anchor-name", "anchor-scope", "position-area"], "are not inherited and take the CSS-wide keywords", (runner) => {
    const named = "p { display: block; margin-left: 30px; anchor-name: --p } c { display: block; margin-left: 20px; height: 10px } ";
    const name = (extra) => anchored.box(runner, "left: anchor(--p left, 3px); top: 0", named + extra, "<r><p><c/></p><t/></r>").x;
    Expect.near(name(""), 30, "anchor-name is not inherited");
    Expect.near(name("c { anchor-name: inherit }"), 50, "anchor-name: inherit");
    for (const keyword of ["initial", "unset", "revert"]) {
        Expect.near(name("p { anchor-name: " + keyword + " }"), 3, "anchor-name: " + keyword);
    }
    const scoped = "p, c, d { display: block } p { anchor-scope: --a } ";
    const scope = (extra) => anchored.box(runner, "left: anchor(--a left, 3px); top: 0", scoped + extra, "<r><p><c><a/></c><d><t/></d></p></r>").x;
    Expect.near(scope(""), 150, "anchor-scope is not inherited");
    Expect.near(scope("d { anchor-scope: inherit }"), 3, "anchor-scope: inherit");
    const area = (css) => anchored.box(runner, "position-anchor: --a; " + css, "p { display: block; margin-left: 30px; position-area: bottom right }",
        "<r><a/><p><t/></p></r>");
    Expect.box(area(""), { x: 30, y: 0 }, "position-area is not inherited");
    Expect.box(area("position-area: inherit"), { x: 250, y: 260 }, "position-area: inherit");
});

suite.test(["position-try-fallbacks", "position-try-order", "position-visibility"], "are not inherited and take inherit", (runner) => {
    const xml = "<r><a/><p><t/></p></r>";
    const fallbacks = (css) => anchored.box(runner, RIGHT + css, EDGE + " p { display: block; position-try-fallbacks: flip-inline }", xml).x;
    Expect.near(fallbacks(""), 400, "position-try-fallbacks is not inherited");
    Expect.near(fallbacks("position-try-fallbacks: inherit"), 260, "position-try-fallbacks: inherit");
    const order = (css) => anchored.box(runner, SQUEEZED + "position-try-fallbacks: --above, --below; " + css,
        "p { display: block; position-try-order: most-height }" + SIDES, xml).y;
    Expect.near(order(""), 180, "position-try-order is not inherited");
    Expect.near(order("position-try-order: inherit"), 260, "position-try-order: inherit");
    const visible = (css) => anchored.page(runner, RIGHT + css, EDGE + " p { display: block; position-visibility: no-overflow }", xml).fills("#ff0000").length;
    assert.ok(visible("") > 0, "position-visibility is not inherited");
    assert.equal(visible("position-visibility: inherit"), 0, "position-visibility: inherit");
});

suite.test(["anchor-name", "anchor-scope", "position-anchor"], "take only dashed names, which are case-sensitive", (runner) => {
    const at = "left: anchor(--a left, 5px); top: 0";
    for (const name of ["a", "\"--a\"", "--a --b", "--b, none"]) {
        Expect.near(anchored.box(runner, at, "a { anchor-name: " + name + " }").x, 150, "anchor-name: " + name);
        Expect.near(anchored.box(runner, at, "p { display: block; anchor-scope: --a; anchor-scope: " + name + " }", "<r><p><a/></p><t/></r>").x, 5,
            "anchor-scope: " + name);
    }
    for (const name of ["a", "--b --c", "--b, --c"]) {
        Expect.near(anchored.box(runner, "position-anchor: --a; position-anchor: " + name + "; left: anchor(left, 5px); top: 0").x, 150,
            "position-anchor: " + name);
    }
    Expect.near(anchored.box(runner, "left: 9px; left: anchor(a left, 5px); top: 0").x, 9, "anchor() with a plain name");
    Expect.near(anchored.box(runner, "left: anchor(--A left, 5px); top: 0").x, 5, "another case");
});

suite.test("anchor-name", "gives the bounding rectangle after every kind of transform", (runner) => {
    const at = "position-anchor: --a; left: anchor(left); top: anchor(top); width: anchor-size(width); height: anchor-size(height)";
    for (const [css, expected] of [
        ["transform: translate(20px, 10px)", { x: 170, y: 210, width: 100, height: 60 }],
        ["translate: 20px 10px", { x: 170, y: 210, width: 100, height: 60 }],
        ["transform: scale(2)", { x: 100, y: 170, width: 200, height: 120 }],
        ["left: 0; top: 0; offset-path: path(\"M 200 300 L 300 300\"); offset-rotate: 0deg", { x: 150, y: 270, width: 100, height: 60 }]
    ]) {
        Expect.box(anchored.box(runner, at, "a { " + css + " }"), expected, css);
    }
    const parent = "p { display: block; transform: translateX(30px) }";
    Expect.box(anchored.box(runner, at, parent, "<r><p><a/></p><t/></r>"), { x: 180, y: 200 }, "transform of an ancestor");
});

suite.test("anchor-name", "gives the box of the anchor after zoom", (runner) => {
    const at = "position-anchor: --a; left: anchor(left); top: anchor(top); width: anchor-size(width); height: anchor-size(height)";
    Expect.box(anchored.box(runner, at, "a { left: 50px; top: 100px; zoom: 2 }"), { x: 100, y: 200, width: 200, height: 120 }, "zoom");
});

suite.test("anchor-name", "a box inside the fragmentation context of its anchor is fragmented itself", (runner) => {
    const page = anchored.page(runner, "left: anchor(--p left); top: anchor(--p bottom); height: 40px",
        "m { display: block; column-count: 2; column-gap: 0; column-fill: auto; height: 100px } w { display: block; position: relative; height: 180px }"
        + " p { display: block; height: 80px; anchor-name: --p }", "<r><m><w><p/><t/></w></m></r>");
    for (const [x, y, color, message] of [[20, 70, "#ffffff", "beside the anchor"], [20, 90, "#ff0000", "end of the first column"],
        [220, 10, "#ff0000", "start of the second column"], [220, 30, "#ffffff", "after the box"]]) {
        Expect.color(page.colorAt(x, y), color, message);
    }
});

suite.test("anchor-name", "places a box beside an anchor that is on a later page", (runner) => {
    const page = runner.render({
        xml: "<r><p/><q/><t/></r>",
        css: ANCHOR + "left: anchor(--q left); top: anchor(--q bottom) } r { height: 1200px } p { display: block; height: 650px }"
            + " q { display: block; height: 20px; margin-left: 30px; anchor-name: --q }"
    }).page(2);
    Expect.box(page.box("#ff0000"), { x: 30, y: 70 }, "second page");
});

suite.test("anchor-name", "a pseudo-element can be an anchor", (runner) => {
    const css = "p { display: block } p::before { content: \"\"; display: block; margin-left: 30px; width: 50px; height: 10px; anchor-name: --p }";
    Expect.box(anchored.box(runner, "left: anchor(--p right, 3px); top: anchor(--p bottom, 4px)", css, "<r><p/><t/></r>"), { x: 80, y: 10 }, "::before");
});

suite.test("anchor-name", "an element that is not laid out before the box is no anchor for it", (runner) => {
    const inner = "p { display: block; position: relative; margin-left: 30px; height: 100px; anchor-name: --p }";
    const xml = "<r><a/><p><t/></p></r>";
    Expect.box(anchored.box(runner, "left: anchor(--p right, 3px); top: 0", inner, xml), { x: 33 }, "the containing block itself");
    Expect.box(anchored.box(runner, "left: anchor(--a left, 3px); top: 0", inner, xml), { x: 33 }, "outside the containing block");
    Expect.box(anchored.box(runner, "anchor-name: --t; left: anchor(--t right, 3px); top: 0"), { x: 3 }, "the box itself");
    const child = "c { display: block; width: 10px; height: 5px; anchor-name: --c }";
    Expect.box(anchored.box(runner, "left: anchor(--c right, 3px); top: 0", child, "<r><t><c/></t></r>"), { x: 3 }, "content of the box");
});

suite.test("anchor-name", "an anchor under content-visibility: auto is laid out for a box outside", (runner) => {
    const css = "position-visibility: always; left: anchor(--a left, 3px); top: anchor(--a top, 4px)";
    Expect.box(anchored.box(runner, css, "p { display: block; content-visibility: auto }", "<r><p><a/></p><t/></r>"), { x: 150, y: 200 }, "auto");
});

suite.test("anchor-scope", "holds the name of the element itself, and a scope inside another hides its names from the outer one", (runner) => {
    const own = "p { display: block; margin-left: 30px; height: 10px; anchor-name: --p; anchor-scope: --p }";
    const at = "left: anchor(--p left, 3px); top: 0";
    Expect.box(anchored.box(runner, at, own, "<r><p><t/></p></r>"), { x: 30 }, "from a descendant");
    Expect.box(anchored.box(runner, at, own, "<r><p/><t/></r>"), { x: 3 }, "from outside");
    const nested = "q, p { display: block; anchor-scope: --c } c { display: block; margin-left: 30px; height: 10px; anchor-name: --c }";
    const inner = "left: anchor(--c left, 3px); top: 0";
    Expect.box(anchored.box(runner, inner, nested, "<r><q><p><c/></p><t/></q></r>"), { x: 3 }, "between the two scopes");
    Expect.box(anchored.box(runner, inner, nested, "<r><q><p><c/><t/></p></q></r>"), { x: 30 }, "in the inner scope");
});

suite.test(["anchor-scope", "position-area"], "place the positioned element of each list item beside its own item", (runner) => {
    const page = anchored.page(runner, "position-anchor: --li; position-area: inline-start",
        "i { display: block; margin-left: 100px; height: 40px; anchor-name: --li; anchor-scope: --li } u { display: block; position: absolute;"
        + " width: 40px; height: 20px; background: #00ff00; position-anchor: --li; position-area: inline-start }", "<r><i><t/></i><i><u/></i></r>");
    Expect.box(page.box("#ff0000"), { x: 60, y: 10 }, "first item");
    Expect.box(page.box("#00ff00"), { x: 60, y: 50 }, "second item");
});

suite.test("position-anchor", "match-parent gives no default anchor when that of the parent is not acceptable", (runner) => {
    const match = anchored.box(runner, "position-anchor: match-parent; width: anchor-size(width, 7px); left: 0; top: 0",
        "p { display: block; position: absolute; left: 0; top: 0; position-anchor: --a }", "<r><a/><p><t/></p></r>");
    Expect.box(match, { width: 7 }, "the anchor is outside the containing block of the box");
});

suite.test("position-anchor", "the same positioning declarations follow the anchor of each element", (runner) => {
    const page = anchored.page(runner, "position-anchor: --a; top: calc(.5em + anchor(outside)); left: 0",
        "a[n] { top: 30px; anchor-name: --b } u { display: block; position: absolute; left: 0; width: 10px; height: 10px; background: #00ff00;"
        + " position-anchor: --b; top: calc(.5em + anchor(outside)) }", "<r><a/><a n=\"2\"/><t/><u/></r>");
    Expect.box(page.box("#ff0000"), { y: 270 }, "first anchor");
    Expect.box(page.box("#00ff00"), { y: 100 }, "second anchor");
});

suite.test("position-area", "percentages of the box are relative to the area", (runner) => {
    const at = "position-anchor: --a; position-area: bottom right; ";
    Expect.box(anchored.box(runner, at + "width: 50%"), { width: 75 }, "width");
    Expect.box(anchored.box(runner, at + "height: 500px; max-height: 50%"), { height: 170 }, "max-height");
    Expect.box(anchored.box(runner, at + "padding-left: 10%"), { width: 55 }, "padding");
    Expect.box(anchored.box(runner, at + "left: 10%; top: 10%"), { x: 265, y: 294 }, "insets");
});

suite.test(["position-area", "justify-self"], "use the scrollable containing block of a scroll container", (runner) => {
    const scroller = "p { display: block; position: relative; overflow: hidden; width: 200px; height: 300px } c { display: block; width: 500px; height: 10px } ";
    const xml = "<r><p><c/><a/><t/></p></r>";
    const area = "position-anchor: --a; position-area: top span-all; justify-self: start; width: 25%";
    Expect.box(anchored.box(runner, area, scroller + "a { left: 50px }", xml), { x: 0, y: 180, width: 125 }, "position-area");
    const centered = "position-anchor: --a; justify-self: anchor-center; top: 0; width: 200px";
    // The box goes from 130px to 330px and the scroll container shows its first 200px.
    Expect.box(anchored.box(runner, centered, scroller + "a { left: 180px }", xml), { x: 130, width: 70 }, "anchor-center");
});

suite.test("position-area", "self keywords follow the direction and the writing mode of the box", (runner) => {
    for (const [value, css, expected] of [
        ["span-self-x-start", "direction: rtl", { x: 150, y: 0, width: 250, height: 600 }],
        ["self-start", "direction: rtl", { x: 250, y: 0, width: 150, height: 200 }],
        ["self-inline-end", "direction: rtl", { x: 0, y: 0, width: 150, height: 600 }],
        ["span-self-inline-end", "direction: rtl", { x: 0, y: 0, width: 250, height: 600 }],
        ["self-block-start", "writing-mode: vertical-rl", { x: 250, y: 0, width: 150, height: 600 }],
        ["self-inline-start", "writing-mode: vertical-rl", { x: 0, y: 0, width: 400, height: 200 }],
        ["self-x-start", "writing-mode: vertical-rl", { x: 250, y: 0, width: 150, height: 600 }],
        ["self-y-start", "writing-mode: vertical-rl; direction: rtl", { x: 0, y: 260, width: 400, height: 340 }],
        ["self-start self-end", "writing-mode: vertical-rl", { x: 0, y: 0, width: 150, height: 200 }]
    ]) {
        Expect.box(anchored.box(runner, FULL + value + "; " + css), expected, value + " with " + css);
    }
});

suite.test("position-area", "takes its keywords in any order when their axes are known and block first when they are not", (runner) => {
    for (const [value, expected] of [
        ["inline-start block-end", { x: 0, y: 260, width: 150, height: 340 }],
        ["span-all top", { x: 0, y: 0, width: 400, height: 200 }],
        ["center block-start", { x: 150, y: 0, width: 100, height: 200 }],
        ["center span-all", { x: 0, y: 200, width: 400, height: 60 }],
        ["span-all center", { x: 150, y: 0, width: 100, height: 600 }],
        ["end start", { x: 0, y: 260, width: 150, height: 340 }],
        ["self-inline-end self-block-start", { x: 250, y: 0, width: 150, height: 200 }]
    ]) {
        Expect.box(anchored.box(runner, FULL + value), expected, value);
    }
});

suite.test("position-area", "the grid reaches an anchor that is completely outside the containing block", (runner) => {
    Expect.box(anchored.box(runner, FULL + "right", "a { left: -300px }"), { x: -200, width: 600 }, "before the start edge");
    Expect.box(anchored.box(runner, FULL + "left", "a { left: 500px }"), { x: 0, width: 500 }, "after the end edge");
});

suite.test("position-area", "keeps its default alignment between two insets", (runner) => {
    const at = (css) => anchored.box(runner, "position-anchor: --a; position-area: " + css);
    Expect.box(at("bottom right; left: 10px; right: 10px"), { x: 260, y: 260 }, "end track");
    Expect.box(at("top left; left: 10px; right: 20px; top: 5px; bottom: 15px"), { x: 90, y: 165 }, "start track");
    Expect.box(at("center; left: 0; right: 20px"), { x: 170, y: 220 }, "center track");
});

suite.test("position-anchor", "anchor() resolves every kind of side in the block axis and in vertical writing modes", (runner) => {
    const y = (css) => anchored.box(runner, "position-anchor: --a; left: 0; " + css).y;
    for (const [css, expected] of [["top: anchor(25%)", 215], ["top: anchor(center)", 230], ["top: anchor(start)", 200], ["top: anchor(end)", 260],
        ["top: anchor(self-end)", 260], ["bottom: anchor(25%)", 195], ["bottom: anchor(start)", 180], ["bottom: anchor(end)", 240],
        ["inset-block-start: anchor(start)", 200], ["inset-block-end: anchor(start)", 180]]) {
        Expect.near(y(css), expected, css);
    }
    const x = (value, css, extra) => anchored.box(runner, "position-anchor: --a; top: 0; " + css + "left: anchor(" + value + ")", extra).x;
    const vertical = "r { writing-mode: vertical-rl }";
    Expect.near(x("start", "writing-mode: horizontal-tb; ", vertical), 250, "start of a vertical-rl containing block");
    Expect.near(x("25%", "writing-mode: horizontal-tb; ", vertical), 225, "percentage in a vertical-rl containing block");
    Expect.near(x("self-start", "writing-mode: vertical-rl; ", ""), 250, "self-start of a vertical-rl box");
});

suite.test("position-anchor", "min() and max() find the lowest and the highest of three bars", (runner) => {
    const tops = "(anchor(--n1 top), anchor(--n2 top), anchor(--n3 top))";
    const line = "left: anchor(--chart left); right: anchor(--chart right); width: auto; height: 2px; ";
    const page = anchored.page(runner, line + "bottom: max" + tops,
        "p, b, c, d, u { display: block; position: absolute } p { left: 20px; top: 0; width: 300px; height: 300px; anchor-name: --chart }"
        + " b, c, d { width: 20px; height: 100px } b { left: 40px; top: 200px; anchor-name: --n1 } c { left: 80px; top: 100px; anchor-name: --n2 }"
        + " d { left: 120px; top: 150px; anchor-name: --n3 } u { background: #00ff00; " + line + "bottom: min" + tops + " }",
        "<r><p/><b/><c/><d/><t/><u/></r>");
    Expect.box(page.box("#ff0000"), { x: 20, y: 98, width: 300 }, "highest bar");
    Expect.box(page.box("#00ff00"), { x: 20, y: 198, width: 300 }, "lowest bar");
});

suite.test("position-anchor", "anchor() and anchor-size() outside their grammar make the declaration invalid", (runner) => {
    for (const value of ["anchor()", "anchor(--a)", "anchor(left right)", "anchor(--a --b left)", "anchor(5px)", "anchor(left 5px)", "anchor(left, auto)",
        "anchor(width)", "anchor(left, 1px, 2px)"]) {
        Expect.near(anchored.box(runner, "position-anchor: --a; top: 0; left: 9px; left: " + value).x, 9, value);
    }
    for (const value of ["anchor-size(left)", "anchor-size(width height)", "anchor-size(--a --b)", "anchor-size(width 5px)", "anchor-size(width, auto)",
        "anchor-size(50% width)"]) {
        Expect.near(anchored.box(runner, "position-anchor: --a; top: 0; left: 0; width: 9px; width: " + value).width, 9, value);
    }
});

suite.test("position-anchor", "anchor-size() may hold only its fallback", (runner) => {
    const width = (anchor) => anchored.box(runner, "position-anchor: " + anchor + "; left: 0; top: 0; width: anchor-size(33px)").width;
    Expect.near(width("--a"), 100, "with an anchor");
    Expect.near(width("none"), 33, "without an anchor");
});

suite.test("position-anchor", "anchor-size() works in the logical sizing and inset properties", (runner) => {
    const at = (css) => anchored.box(runner, "position-anchor: --a; left: 0; top: 0; " + css);
    Expect.box(at("min-inline-size: anchor-size()"), { width: 100 }, "min-inline-size");
    Expect.box(at("min-block-size: anchor-size()"), { height: 60 }, "min-block-size");
    Expect.box(at("inline-size: 300px; max-inline-size: anchor-size()"), { width: 100 }, "max-inline-size");
    Expect.box(at("block-size: 300px; max-block-size: anchor-size()"), { height: 60 }, "max-block-size");
    Expect.box(at("inset-inline-start: anchor-size(height); inset-block-start: anchor-size(width)"), { x: 60, y: 100 }, "insets");
});

suite.test(["justify-self", "align-self", "place-self"], "anchor-center zeroes auto margins and works in the shorthand", (runner) => {
    const edge = "a { left: 0 }";
    Expect.box(anchored.box(runner, "position-anchor: --a; justify-self: anchor-center; margin-left: auto", edge), { x: 30 }, "auto margin");
    Expect.box(anchored.box(runner, "position-anchor: --a; place-self: anchor-center", edge), { x: 30, y: 220 }, "place-self");
    Expect.box(anchored.box(runner, "position: static; position-anchor: --a; justify-self: anchor-center", edge), { x: 180, y: 0 }, "center in flow");
});

suite.test(["align-items", "justify-items"], "do not take anchor-center", (runner) => {
    const box = "p { display: grid; width: 200px; height: 100px; grid-template: 100px / 200px; align-items: end; justify-items: end;"
        + " align-items: anchor-center; justify-items: anchor-center }";
    Expect.box(anchored.box(runner, "position: static", box, "<r><p><t/></p></r>"), { x: 160, y: 80 }, "the earlier values stay");
});

suite.test("position-try-fallbacks", "finds a place for the popover of the overview", (runner) => {
    const popover = "position-anchor: --a; position-area: bottom span-x-end; position-try-fallbacks: flip-x, flip-y, flip-x flip-y, bottom, top;"
        + " width: auto; height: auto; min-width: anchor-size(width); min-height: 6em; ";
    Expect.box(anchored.box(runner, popover), { x: 150, y: 260, width: 100, height: 120 }, "below, at the start of the anchor");
    Expect.box(anchored.box(runner, popover, "a { top: 500px }"), { x: 150, y: 380, width: 100, height: 120 }, "above");
    Expect.box(anchored.box(runner, popover + "width: 200px", "a { left: 200px }"), { x: 200, y: 260 }, "fits at the start");
    Expect.box(anchored.box(runner, popover + "width: 350px", "a { left: 100px }"), { x: 0, y: 260 }, "the whole horizontal space");
});

suite.test(["position-try-order", "position-try-fallbacks"], "move the list of the example to the larger side when it overflows and stretch it when it is too long", (runner) => {
    const list = "position-anchor: --a; position-area: block-end span-inline-end; position-try-fallbacks: --bottom-scrollable, flip-block, --top-scrollable;"
        + " position-try-order: most-height; height: auto; overflow: hidden";
    const rules = " @position-try --bottom-scrollable { align-self: stretch } @position-try --top-scrollable { position-area: block-start span-inline-end;"
        + " align-self: stretch } c { display: block; height: ";
    const at = (top, height) => anchored.box(runner, list, "a { top: " + top + "px }" + rules + height + "px }", "<r><a/><t><c/></t></r>");
    // The example of this version contradicts §6.5; the one of 7 October 2025 agrees with it: below, "but if that overflows" the larger side.
    Expect.box(at(400, 100), { x: 150, y: 460, height: 100 }, "fits below, with more space above");
    Expect.box(at(400, 200), { x: 150, y: 200, height: 200 }, "natural height above");
    Expect.box(at(400, 500), { x: 150, y: 0, height: 400 }, "stretched above");
    Expect.box(at(100, 100), { x: 150, y: 160, height: 100 }, "natural height below");
    Expect.box(at(100, 500), { x: 150, y: 160, height: 440 }, "stretched below");
});

suite.test(["position-try-fallbacks", "position-try-order", "position-try"], "ignore values outside their grammar", (runner) => {
    const rules = EDGE + " @position-try --left { left: auto; right: anchor(left) }";
    const kept = (css) => anchored.box(runner, RIGHT + css, rules).x;
    for (const value of ["flip-inline flip-inline", "none, flip-block", "--left --left", "--left bottom", "flip-block bottom", "flip-block flip-z"]) {
        Expect.near(kept("position-try-fallbacks: flip-inline; position-try-fallbacks: " + value), 260, "fallbacks " + value);
    }
    for (const value of ["most-width", "flip-block most-width", "most-width most-height flip-block", "normal"]) {
        Expect.near(kept("position-try: flip-inline; position-try: " + value), 260, "position-try: " + value);
    }
    Expect.near(kept("position-try: flip-inline; position-try: none"), 400, "position-try: none");
    const order = (value) => anchored.box(runner, SQUEEZED + "position-try-fallbacks: --above, --below; position-try-order: most-height;"
        + " position-try-order: " + value, SIDES).y;
    for (const value of ["none", "most-width most-height", "most-size"]) {
        Expect.near(order(value), 260, "position-try-order: " + value);
    }
});

suite.test("position-try-fallbacks", "a position area changes nothing but position-area", (runner) => {
    const at = "position-anchor: --a; position-area: right; left: 10px; position-try-fallbacks: left";
    Expect.box(anchored.box(runner, at, EDGE), { x: 10, y: 220 }, "the inset stays");
});

suite.test("position-try-fallbacks", "composes the tactics in the order they are written", (runner) => {
    const at = (value) => anchored.box(runner, RIGHT + "position-try-fallbacks: " + value, " a { left: 300px; top: 100px }");
    Expect.box(at("flip-block flip-start"), { x: 380, y: 160, width: 20, height: 40 }, "flip-block first");
    Expect.box(at("flip-start flip-block"), { x: 300, y: 60, width: 20, height: 40 }, "flip-start first");
    const corner = " r { height: 500px } a { left: 300px; top: 440px }";
    const below = "position-anchor: --a; left: anchor(right); top: anchor(bottom); position-try-fallbacks: flip-x flip-y";
    Expect.box(anchored.box(runner, below, corner), { x: 260, y: 420 }, "physical axes");
});

suite.test("position-try-fallbacks", "logical tactics follow the containing block and physical ones do not", (runner) => {
    const down = "position-anchor: --a; writing-mode: horizontal-tb; top: anchor(bottom); left: anchor(left); position-try-fallbacks: ";
    const across = RIGHT + "writing-mode: horizontal-tb; position-try-fallbacks: ";
    const vertical = "r { writing-mode: vertical-rl } ";
    Expect.box(anchored.box(runner, across + "flip-block", vertical + EDGE), { x: 260 }, "flip-block is horizontal");
    Expect.box(anchored.box(runner, across + "flip-inline", vertical + EDGE), { x: 400 }, "flip-inline is not");
    Expect.box(anchored.box(runner, across + "flip-x", vertical + EDGE), { x: 260 }, "flip-x");
    Expect.box(anchored.box(runner, down + "flip-y", vertical + "a { top: 560px }"), { y: 540 }, "flip-y");
    const start = RIGHT + "position-try-fallbacks: flip-start";
    Expect.box(anchored.box(runner, start, "r { direction: rtl } a { left: 300px; top: 100px }"), { x: 380, y: 60, width: 20, height: 40 },
        "flip-start from the top right corner");
});

suite.test("position-try-fallbacks", "tactics keep the relation of every anchor() side to the new direction", (runner) => {
    const at = (css) => anchored.box(runner, "position-anchor: --a; top: 0; " + css + "; position-try-fallbacks: flip-inline", EDGE).x;
    for (const [css, expected] of [["left: anchor(outside)", 260], ["left: anchor(end)", 260], ["left: anchor(self-end)", 260],
        ["inset-inline-start: anchor(end)", 260], ["left: calc(anchor(right) + 10px)", 250], ["left: anchor(--a right)", 260]]) {
        Expect.near(at(css), expected, css);
    }
    const quarter = "position-anchor: --a; left: anchor(25%); top: 0; width: 100px; position-try-fallbacks: flip-start";
    Expect.box(anchored.box(runner, quarter, " a { left: 300px; top: 100px }"), { x: 0, y: 115, width: 20, height: 100 },
        "a percentage stays in a perpendicular swap");
    Expect.box(anchored.box(runner, RIGHT + "width: anchor-size(width); position-try-fallbacks: flip-inline", EDGE), { x: 200, width: 100 },
        "a size stays in an opposing swap");
});

suite.test("position-try-fallbacks", "tactics mirror the self-alignment properties or exchange them", (runner) => {
    const across = (value) => anchored.box(runner, "position-anchor: --a; left: anchor(left); right: 0; top: 0; width: 120px; justify-self: " + value
        + "; position-try-fallbacks: flip-inline", EDGE).x;
    for (const [value, expected] of [["left", 280], ["right", 0], ["end", 0], ["self-start", 280], ["center", 140]]) {
        Expect.near(across(value), expected, "justify-self: " + value);
    }
    const down = "position-anchor: --a; left: 0; top: anchor(top); bottom: 0; height: 120px; align-self: start; position-try-fallbacks: flip-block";
    Expect.box(anchored.box(runner, down, "a { top: 500px }"), { y: 440 }, "align-self");
    const swapped = "position-anchor: --a; left: anchor(left); right: 0; top: 0; bottom: 0; width: 120px; justify-self: end; align-self: start;"
        + " position-try-fallbacks: flip-start";
    Expect.box(anchored.box(runner, swapped, "a { left: 300px; top: 100px }"), { x: 0, y: 480, width: 20, height: 120 }, "flip-start");
});

suite.test("@position-try", "takes only the last rule of a name and does not merge it with the others", (runner) => {
    const rules = " @position-try --o { left: 10px } @position-try --o { top: 5px }";
    Expect.box(anchored.box(runner, RIGHT + "position-try-fallbacks: --o", EDGE + rules), { x: 400, y: 200 }, "the last rule does not fit");
    const layers = " @layer x { @position-try --o { left: 10px } } @layer y { @position-try --o { left: 20px } }";
    Expect.box(anchored.box(runner, RIGHT + "position-try-fallbacks: --o", EDGE + layers), { x: 20 }, "the last layer");
});

suite.test("@position-try", "takes the CSS-wide keywords, var() and the anchor functions", (runner) => {
    const at = (body, css = RIGHT) => anchored.box(runner, css + "--x: 30px; position-try-fallbacks: --o", EDGE + " @position-try --o { " + body + " }");
    Expect.box(at("left: initial; right: anchor(left)"), { x: 260 }, "initial");
    Expect.box(at("left: unset; right: anchor(left)"), { x: 260 }, "unset");
    Expect.box(at("left: var(--x)"), { x: 30 }, "var()");
    Expect.box(at("left: 0; width: anchor-size(width)"), { x: 0, width: 100 }, "anchor-size()");
    Expect.box(at("left: revert-layer; width: 20px", "position-anchor: --a; top: 0; left: 370px; "), { x: 370, width: 20 },
        "revert-layer goes back to the author origin");
    Expect.box(at("left: 0; min-height: 50px; align-self: end; bottom: 0"), { x: 0, y: 550, height: 50 }, "minimum size and alignment");
});

suite.test("position-visibility", "needs an intersection with some area, unless the anchor has none", (runner) => {
    const count = (extra) => anchored.page(runner, "position-anchor: --a; left: 0; top: 0", "p { display: block; position: relative; overflow: hidden;"
        + " width: 150px; height: 300px } " + extra, "<r><p><a/></p><t/></r>").fills("#ff0000").length;
    assert.equal(count(""), 0, "the anchor only touches the clip edge");
    assert.ok(count("a { left: 149px }") > 0, "one pixel inside");
    assert.ok(count("a { left: 100px; width: 0 }") > 0, "an anchor without area inside");
});

suite.test("position-visibility", "no-overflow looks at the insets, and the property does nothing in flow or with an invalid value", (runner) => {
    const count = (css, extra) => anchored.page(runner, css, extra).fills("#ff0000").length;
    const narrow = "position-anchor: --a; top: 0; left: 200px; right: 170px; position-visibility: ";
    assert.equal(count(narrow + "no-overflow"), 0, "wider than its inset area");
    assert.ok(count(narrow + "always") > 0, "always");
    assert.ok(count("position: relative; top: anchor(--none top); position-visibility: anchors-valid") > 0, "in flow");
    for (const value of ["no-overflow no-overflow", "none", "anchors-visible always"]) {
        assert.equal(count(narrow + "no-overflow; position-visibility: " + value), 0, value);
    }
    assert.ok(count("position-anchor: --a; left: 0; top: 0", "a { display: none }") > 0, "an anchor without a box is no anchor");
});

suite.test("position-visibility", "each condition looks only at its own cause, and a combination hides for any of them", (runner) => {
    const count = (value, extra) => anchored.page(runner, RIGHT + "position-visibility: " + value, extra).fills("#ff0000").length;
    const invisible = "a { visibility: hidden }";
    for (const value of ["anchors-valid", "no-overflow", "anchors-valid no-overflow"]) {
        assert.ok(count(value, invisible) > 0, value + " with an invisible anchor");
    }
    for (const value of ["anchors-valid anchors-visible", "no-overflow anchors-visible", "anchors-visible no-overflow anchors-valid"]) {
        assert.equal(count(value, invisible), 0, value + " with an invisible anchor");
    }
    assert.ok(count("anchors-visible", EDGE) > 0, "anchors-visible with an overflowing box");
    assert.equal(count("anchors-visible no-overflow", EDGE), 0, "anchors-visible no-overflow with an overflowing box");
});

suite.test("position-try-fallbacks", "flip-block swaps margins, mirrors percentages and keeps center and baseline alignment", (runner) => {
    const at = (css, top) => anchored.box(runner, "position-anchor: --a; left: 0; position-try-fallbacks: flip-block; " + css, "a { top: " + top + "px }").y;
    Expect.near(at("top: anchor(bottom); margin-top: 7px", 540), 513, "margins");
    Expect.near(at("top: anchor(75%)", 540), 535, "percentage");
    const between = "top: anchor(top); bottom: 0; height: 120px; align-self: ";
    Expect.near(at(between + "center", 500), 220, "center");
    Expect.near(at(between + "first baseline", 500), 0, "first baseline");
});

suite.test("position-try-fallbacks", "flip-start exchanges the minimum and maximum sizes of both axes", (runner) => {
    const at = (css) => anchored.box(runner, RIGHT + "position-try-fallbacks: flip-start; " + css, " a { left: 300px; top: 100px }");
    Expect.box(at("min-width: 70px"), { x: 300, y: 160, width: 20, height: 70 }, "min-width becomes min-height");
    Expect.box(at("min-width: anchor-size(width)"), { x: 300, y: 160, width: 20, height: 60 }, "anchor-size() changes its axis");
    Expect.box(at("width: 90px; max-width: 50px"), { x: 300, y: 160, width: 20, height: 50 }, "max-width becomes max-height");
});

suite.test("@position-try", "serves several boxes, each with its own default anchor", (runner) => {
    const page = anchored.page(runner, RIGHT + "position-try-fallbacks: --l", EDGE + " a[n] { left: 340px; top: 30px; anchor-name: --b }"
        + " @position-try --l { left: auto; right: anchor(left) } u { display: block; position: absolute; width: 10px; height: 10px; background: #00ff00;"
        + " position-anchor: --b; left: anchor(right); top: anchor(top); position-try-fallbacks: --l }", "<r><a/><a n=\"2\"/><t/><u/></r>");
    Expect.box(page.box("#ff0000"), { x: 260, y: 200 }, "first box");
    Expect.box(page.box("#00ff00"), { x: 330, y: 30 }, "second box");
});

suite.test("position-anchor", "anchor-size() takes a name with the other dimension and the axes of a vertical containing block", (runner) => {
    const width = (value) => anchored.box(runner, "position-anchor: --a; writing-mode: horizontal-tb; left: 0; top: 0; width: anchor-size(" + value + ")",
        "r { writing-mode: vertical-rl }").width;
    for (const [value, expected] of [["--a height", 60], ["inline", 60], ["block", 100], ["self-inline", 100], ["self-block", 60]]) {
        Expect.near(width(value), expected, value);
    }
});

suite.test("position-try", "sets the order together with none", (runner) => {
    const at = SQUEEZED + "position-try: --above; position-try: most-height none";
    Expect.box(anchored.box(runner, at, SIDES), { y: 260 }, "no fallbacks");
    Expect.box(anchored.box(runner, at + "; position-try-fallbacks: --above, --below", SIDES), { y: 260 }, "the order stays");
});
