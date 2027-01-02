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

class Wrapped {
    constructor() {
        // 100px square, opaque in the left 40px, half transparent up to 60px, transparent beyond.
        this.image = new PngWriter().image(100, 100, (x) => [0, 0, 0, x < 40 ? 255 : x < 60 ? 102 : 0], { alpha: true });
    }

    starts(runner, css) {
        // Five lines of 20px lie beside a float of 100px.
        const page = runner.render({
            xml: "<r><a/><p>" + "ab ".repeat(120).trim() + "</p></r>", files: { "shape.png": this.image },
            css: "a { display: block; float: left; width: 100px; height: 100px; " + css + " } p { display: block; margin: 0 }"
        }).page();
        return page.lines().slice(0, 5).map((line) => line.x);
    }

    check(found, expected, message) {
        expected.forEach((x, i) => Expect.near(found[i], x, message + " line " + (i + 1), 0.6));
    }
}

const suite = new SpecSuite("css-shapes-1");
const wrapped = new Wrapped();

suite.test("shape-outside", "wraps lines around the shape", (runner) => {
    wrapped.check(wrapped.starts(runner, "shape-outside: none"), [100, 100, 100, 100, 100], "none");
    wrapped.check(wrapped.starts(runner, "shape-outside: margin-box"), [100, 100, 100, 100, 100], "box");
    wrapped.check(wrapped.starts(runner, "shape-outside: inset(0 50px 0 0)"), [50, 50, 50, 50, 50], "inset");
    wrapped.check(wrapped.starts(runner, "shape-outside: polygon(0 0, 100px 0, 0 100px)"), [100, 80, 60, 40, 20], "polygon");
    const half = (top) => 50 + Math.sqrt(2500 - (50 - top) * (50 - top));
    // Each line takes the widest part of the circle within its band.
    wrapped.check(wrapped.starts(runner, "shape-outside: circle(50%)"), [half(20), half(40), 100, half(40), half(20)], "circle");
    wrapped.check(wrapped.starts(runner, "shape-outside: url(shape.png)"), [60, 60, 60, 60, 60], "image");
    wrapped.check(wrapped.starts(runner, "shape-outside: inset(0 50px 0 0); shape-outside: blob()"), [50, 50], "invalid value");
});

suite.test("shape-outside", "a box value follows its rounded corners and boxes", (runner) => {
    const css = "margin-right: 20px; padding: 10px; width: 80px; height: 80px; shape-outside: ";
    wrapped.check(wrapped.starts(runner, css + "content-box"), [90], "content-box");
    wrapped.check(wrapped.starts(runner, css + "border-box"), [100], "border-box");
    wrapped.check(wrapped.starts(runner, css + "margin-box"), [120], "margin-box");
});

suite.test("shape-outside", "takes every basic shape function", (runner) => {
    const at = (value) => wrapped.starts(runner, "shape-outside: " + value);
    for (const value of ["rect(0 50px 100% 0)", "xywh(0 0 50px 100%)", "path(\"M0 0 H50 V100 H0 Z\")",
        "shape(from 0 0, hline to 50px, vline to 100%, hline to 0, close)", "linear-gradient(to right, black 50px, transparent 50px)"]) {
        wrapped.check(at(value), [50, 50, 50, 50, 50], value);
    }
    wrapped.check(at("ellipse(30px 50px at 0 50%)"), [24, 29.39, 30, 29.39, 24], "ellipse");
});

suite.test("shape-outside", "follows the rounded corners of a box value and applies to floats only", (runner) => {
    const half = (top) => 50 + Math.sqrt(2500 - (50 - top) * (50 - top));
    wrapped.check(wrapped.starts(runner, "border-radius: 50%; shape-outside: border-box"),
        [half(20), half(40), 100, half(40), half(20)], "rounded");
    const page = runner.render({
        xml: "<r><a/><p>ab</p></r>",
        css: "a { display: block; width: 100px; height: 100px; shape-outside: circle(50%) } p { display: block; margin: 0 }"
    }).page();
    Expect.near(page.find("ab").y > 100 ? 0 : 1, 0, "a box that does not float keeps its place");
    Expect.near(page.find("ab").x, 0, "and does not wrap the text");
});

suite.test("shape-outside", "clips to the margin box and keeps the edges of a shape without area", (runner) => {
    const at = (value) => wrapped.starts(runner, "shape-outside: " + value);
    wrapped.check(at("polygon(0 0, 100px 100px, 0 100px)"), [20, 40, 60, 80, 100], "triangle");
    wrapped.check(at("polygon(0 0, 500% 500%, 0 500%)"), [20, 40, 60, 80, 100], "larger than the margin box");
    wrapped.check(at("inset(0% 75% 0% 75%)"), [50, 50, 50, 50, 50], "insets reduced to a vertical line");
    wrapped.check(at("inset(50% 0 50% 0)"), [0, 0, 0, 0, 0], "a horizontal line is empty");
    wrapped.check(at("inset(50% 0 50% 0); shape-margin: 5px"), [0, 0, 100, 0, 0], "until a margin gives it area");
    wrapped.check(at("rect(0 10px 100% 30px)"), [30, 30, 30, 30, 30], "right floored by left");
    wrapped.check(at("rect(auto 50px auto auto)"), [50, 50, 50, 50, 50], "auto edges");
    wrapped.check(at("polygon(evenodd, 0 0, 50% 0, 50% 100%, 0 100%)"), [50, 50, 50, 50, 50], "fill rule and percentages");
});

suite.test("shape-outside", "sizes and places circles, ellipses and round corners", (runner) => {
    const at = (value) => wrapped.starts(runner, "shape-outside: " + value);
    const half = (top) => 50 + Math.sqrt(2500 - (50 - top) * (50 - top));
    const round = [half(20), half(40), 100, half(40), half(20)];
    wrapped.check(at("circle()"), round, "defaults");
    wrapped.check(at("inset(0 round 50px)"), round, "inset with a radius");
    wrapped.check(at("polygon(round 50px, 0 0, 100px 0, 100px 100px, 0 100px)"), round, "rounded vertices");
    wrapped.check(at("polygon(round 500px, 0 0, 100px 0, 100px 100px, 0 100px)"), round, "clamped to half a side");
    wrapped.check(at("circle(closest-side at 30px 50px)").slice(2, 3), [60], "closest side");
    wrapped.check(at("circle(farthest-side at 30px 50px)").slice(2, 3), [100], "farthest side");
    wrapped.check(at("inset(0 50px 0 0); shape-outside: circle(10px 20px)"), [50], "two lengths are invalid for a circle");
    wrapped.check(at("inset(0 50px 0 0); shape-outside: path(\"nonsense\")"), [50], "invalid path data");
    wrapped.check(at("path(\"M0 0 H50 V100 H0\")"), [50, 50, 50, 50, 50], "a path is closed");
});

suite.test("shape()", "draws each line command", (runner) => {
    const at = (commands) => wrapped.starts(runner, "shape-outside: shape(from 0 0, " + commands + ")");
    const half = [50, 50, 50, 50, 50];
    wrapped.check(at("line to 50px 0, line by 0 100px, line to 0 100px, close"), half, "line");
    wrapped.check(at("hline by 50px, vline by 100px, hline to left, close"), half, "by and keywords");
    wrapped.check(at("hline to center, vline to bottom, hline to x-start"), half, "center and bottom");
    wrapped.check(at("hline to right, vline to 100%, hline to 0"), [100, 100, 100, 100, 100], "right");
    wrapped.check(at("hline to calc(100% - 50px), vline to 100%, hline to 0"), half, "calc");
    wrapped.check(at("hline to 10px, vline to 100%, hline to 0, close, move to 30px 0, hline by 20px, vline by 100%, hline by -20px, close"),
        half, "move starts another subpath");
});

suite.test("shape()", "draws curves, smooth curves and arcs", (runner) => {
    const at = (commands) => wrapped.starts(runner, "shape-outside: shape(from 0 0, " + commands + ")");
    const quadratic = [32, 48, 50, 48, 32];
    wrapped.check(at("curve to 0 100% with 100px 50px, close"), quadratic, "quadratic");
    wrapped.check(at("curve by 0 100% with 100px 50px, close"), quadratic, "relative to the start");
    wrapped.check(at("curve to 0 100% with 100px -50px from end, close"), quadratic, "from end");
    wrapped.check(at("curve to 0 100% with 100px 50px from origin, close"), quadratic, "from origin");
    wrapped.check(at("curve to 0 100% with 100px 0 / 100px 100%, close").slice(2, 3), [75], "cubic");
    wrapped.check(at("curve to 0 50% with 80px 25%, smooth to 0 100%, close"), [38.4, 40, 25.6, 0, 0], "smooth");
    const half = (top) => Math.sqrt(2500 - (50 - top) * (50 - top));
    const round = [half(20), half(40), 50, half(40), half(20)];
    wrapped.check(at("arc to 0 100% of 50px cw, close"), round, "clockwise");
    wrapped.check(at("arc to 0 100% of 10px cw, close"), round, "radius too small is scaled up");
    wrapped.check(at("arc to 0 100% of 50px, close"), [0, 0, 0, 0, 0], "counter-clockwise by default");
    wrapped.check(at("arc to 0 100% of 0px cw, close"), [0, 0, 0, 0, 0], "no radius is a line");
    wrapped.check(at("arc to 0 100% of 100px cw small, close").slice(2, 3), [13.4], "small arc");
    wrapped.check(at("arc to 0 100% of 100px cw large, close").slice(2, 3), [100], "large arc");
    wrapped.check(at("arc to 0 100% of 20px 50px cw, close").slice(2, 3), [20], "two radiuses");
    wrapped.check(at("arc to 0 100% of 20px 50px cw rotate 90deg, close").slice(2, 3), [100], "rotated");
});

suite.test("shape-outside", "takes a box as reference for a shape or an image", (runner) => {
    const boxed = "width: 80px; height: 80px; padding: 10px; shape-outside: ";
    wrapped.check(wrapped.starts(runner, boxed + "inset(0 50px 0 0) content-box"), [40, 40, 40, 40, 40], "box after the shape");
    wrapped.check(wrapped.starts(runner, boxed + "content-box inset(0 50px 0 0)"), [40, 40], "box before the shape");
    wrapped.check(wrapped.starts(runner, boxed + "url(shape.png)"), [58, 58, 58, 58, 58], "image sized to the content box");
    wrapped.check(wrapped.starts(runner, "shape-outside: url(missing.png)"), [100, 100], "a failed image is none");
});

suite.test("shape-outside", "follows the corner radii of each box", (runner) => {
    const inner = (top) => 50 + Math.sqrt(1600 - (50 - top) * (50 - top));
    const small = [inner(20), inner(40), 90, inner(40), inner(20)];
    const sized = "width: 80px; height: 80px; border-radius: 50px; ";
    wrapped.check(wrapped.starts(runner, sized + "border: 10px solid; shape-outside: padding-box"), small, "padding-box");
    wrapped.check(wrapped.starts(runner, sized + "padding: 10px; shape-outside: content-box"), small, "content-box");
    const half = (top) => 50 + Math.sqrt(2500 - (50 - top) * (50 - top));
    wrapped.check(wrapped.starts(runner, "width: 80px; height: 80px; margin: 10px; border-radius: 40px; shape-outside: margin-box"),
        [half(20), half(40), 100, half(40), half(20)], "margin-box adds the margin to the radius");
    // A radius smaller than the margin grows by margin * (1 + (ratio - 1)^3) only.
    const corner = 92.5 + Math.sqrt(27.5 * 27.5 - 7.5 * 7.5);
    wrapped.check(wrapped.starts(runner, "width: 80px; height: 80px; margin: 20px; border-radius: 10px; shape-outside: margin-box"),
        [corner, 120, 120], "margin-box with a small radius");
});

suite.test("shape-outside", "only reduces one side of a float and applies to initial letters", (runner) => {
    const page = runner.render({
        xml: "<r><a/><p>" + "ab ".repeat(120).trim() + "</p></r>",
        css: "a { display: block; float: right; width: 100px; height: 100px; shape-outside: inset(0 0 0 50px) } p { display: block; margin: 0 }"
    }).page();
    const first = page.lines()[0];
    Expect.near(first.x, 0, "a right float wraps on its left");
    assert.ok(first.end > 312 && first.end <= 350, "up to the shape: " + first.end);
    const second = (css) => runner.render({
        xml: "<r><p>L" + "ab ".repeat(120).trim() + "</p></r>",
        css: "p { display: block; margin: 0 } p::first-letter { initial-letter: 3; " + css + " }"
    }).page().lines().filter((line) => line.size === 20)[1].x;
    assert.ok(second("shape-outside: inset(0 50% 0 0)") < second(""), "the initial letter box takes the shape");
});

suite.test("inset()", "expands omitted values and reduces insets over 100%", (runner) => {
    const at = (value) => wrapped.starts(runner, "shape-outside: " + value);
    wrapped.check(at("inset(10px)"), [90, 90, 90, 90, 90], "one value");
    wrapped.check(at("inset(0 50px)"), [50, 50, 50, 50, 50], "two values");
    wrapped.check(at("inset(50% 75% 0)"), [0, 0, 50, 50, 50], "three values");
    wrapped.check(at("inset(75% 0 50% 0); shape-margin: 5px"), [0, 0, 100, 100, 0], "reduced to a line at 60%");
    wrapped.check(at("rect(10px 0 0 20px); shape-margin: 5px"), [25, 0, 0, 0, 0], "rect edges floored to a point");
});

suite.test(["circle()", "ellipse()"], "resolves radius keywords, percentages and positions", (runner) => {
    const at = (value) => wrapped.starts(runner, "shape-outside: " + value);
    const half = (top) => 50 + Math.sqrt(2500 - (50 - top) * (50 - top));
    wrapped.check(at("ellipse()"), [half(20), half(40), 100, half(40), half(20)], "ellipse defaults");
    wrapped.check(at("circle(50px at left top)"), [50, 45.83, 30, 0, 0], "keyword position");
    wrapped.check(at("circle(closest-corner at 20px 20px)").slice(1, 2), [48.28], "closest corner");
    wrapped.check(at("circle(farthest-corner at 0 0)"), [100, 100, 100, 100, 100], "farthest corner");
    const oblong = (value) => wrapped.starts(runner, "height: 60px; shape-outside: " + value).slice(1, 2);
    wrapped.check(oblong("circle(50%)"), [91.23], "percentage of the normalized diagonal");
    wrapped.check(oblong("ellipse(40% 50% at 0 50%)"), [40], "percentage of each axis");
});

suite.test("shape-outside", "rejects malformed basic shapes", (runner) => {
    for (const value of ["xywh(0 0 -5px 100%)", "inset(1px 2px 3px 4px 5px)", "rect(0 0 0)", "polygon(0 0, 100px)",
        "shape(hline to 10px, vline to 10px)", "path(\"\")", "path(\"M0 0 H10px\")"]) {
        wrapped.check(wrapped.starts(runner, "shape-outside: inset(0 50px 0 0); shape-outside: " + value), [50, 50], value);
    }
    wrapped.check(wrapped.starts(runner, "shape-outside: path(evenodd, \"M0 0 H50 V100 H0 Z\")"), [50, 50], "path with a fill rule");
});

suite.test("shape()", "takes every position keyword and relative command", (runner) => {
    const at = (commands) => wrapped.starts(runner, "shape-outside: shape(from 0 0, " + commands + ")");
    const half = [50, 50, 50, 50, 50];
    wrapped.check(at("hline to 50px, vline to center, hline to 0"), [50, 50, 50, 0, 0], "vline to center");
    wrapped.check(at("vline to bottom, hline to 50px, vline to top, close"), half, "top and bottom");
    wrapped.check(at("vline to y-end, hline to 50px, vline to y-start, close"), half, "y-start and y-end");
    wrapped.check(at("hline to x-end, vline to 100%, hline to x-start"), [100, 100, 100, 100, 100], "x-end");
    wrapped.check(at("line by 50px 0, line by 0 100px, line by -50px 0, close"), half, "line by");
    wrapped.check(wrapped.starts(runner, "--w: 50px; shape-outside: shape(from 0 0, hline to var(--w), vline to 100%, hline to 0)"),
        half, "a custom property");
});

suite.test("shape()", "accepts the arc, curve and smooth forms", (runner) => {
    const at = (commands) => wrapped.starts(runner, "shape-outside: shape(from 0 0, " + commands + ")");
    const chord = (top) => Math.sqrt(2500 - (50 - top) * (50 - top));
    const round = [chord(20), chord(40), 50, chord(40), chord(20)];
    wrapped.check(at("arc by 0 100px of 50px cw, close"), round, "arc by");
    wrapped.check(at("arc to 0 100% cw of 50px, close"), round, "arc parts in any order");
    wrapped.check(at("arc to 0 100% of -50px cw, close"), round, "negative radius");
    wrapped.check(at("arc to 0 100% of 50% cw, close"), round, "percentage radius");
    wrapped.check(at("hline to 50px, arc by 0 0 of 50px cw, vline to 100%, hline to 0"), [50, 50, 50, 50, 50], "arc to the same point");
    wrapped.check(at("curve by 0 100px with 100px 0 / 100px 100px, close").slice(2, 3), [75], "relative cubic");
    wrapped.check(at("smooth to 0 100% with 100px 100px, close").slice(3, 4), [44.44], "smooth cubic without a previous curve");
    wrapped.check(at("hline to 50px, smooth to 50px 100%, hline to 0"), [50, 50, 50, 50, 50], "smooth without a previous curve");
    const quadratic = [32, 48, 50, 48, 32];
    wrapped.check(at("curve to 0 100% with right center, close"), quadratic, "control point as a position");
    wrapped.check(at("curve to 0 100% with 100px 50px from start, close"), quadratic, "from start");
});

suite.test("shape-outside", "is not changed by transforms", (runner) => {
    wrapped.check(wrapped.starts(runner, "shape-outside: inset(0 50px 0 0); transform: scaleX(-1)"), [50, 50, 50, 50, 50], "mirrored");
});

suite.test("shape-margin", "offsets the polygon of the specification example", (runner) => {
    const css = "shape-outside: polygon(10px 10px, 90px 50px, 40px 50px, 90px 90px, 10px 90px); shape-margin: 10px";
    wrapped.check(wrapped.starts(runner, css), [52.36, 92.36, 100, 93.51, 100], "every point within 10px");
});

suite.test("shape-margin", "grows the shape of an image", (runner) => {
    const css = "shape-outside: url(shape.png); shape-image-threshold: 0.5; shape-margin: 10px";
    wrapped.check(wrapped.starts(runner, css), [50, 50, 50, 50, 50], "opaque part plus margin");
});

suite.test("shape-image-threshold", "clamps values outside zero and one", (runner) => {
    const at = (value) => wrapped.starts(runner, "shape-outside: url(shape.png); shape-image-threshold: " + value);
    wrapped.check(at("-1"), [60, 60, 60], "below zero");
    assert.ok(at("2").every((x) => x < 40), "above one");
});

suite.test("shape-margin", "grows the shape up to the float's margin box", (runner) => {
    const at = (value) => wrapped.starts(runner, "shape-outside: inset(0 70px 0 0); shape-margin: " + value);
    wrapped.check(at("0"), [30, 30, 30], "zero");
    wrapped.check(at("20px"), [50, 50, 50], "length");
    wrapped.check(at("10%"), [70, 70], "percentage of the containing block width");
    wrapped.check(at("200px"), [100, 100], "clipped to the margin box");
    wrapped.check(at("20px; shape-margin: -1px"), [50], "invalid value");
});

suite.test("shape-margin", "grows a circle by the margin", (runner) => {
    const found = wrapped.starts(runner, "shape-outside: circle(30px); shape-margin: 10px");
    wrapped.check(found.slice(2, 3), [90], "radius of 40px at the middle line");
});

suite.test("shape-image-threshold", "takes the pixels above the alpha threshold", (runner) => {
    const at = (value) => wrapped.starts(runner, "shape-outside: url(shape.png); shape-image-threshold: " + value);
    wrapped.check(at("0.0"), [60, 60, 60], "initial");
    wrapped.check(at("0.5"), [40, 40, 40], "above the half transparent band");
    wrapped.check(at("0.3"), [60, 60, 60], "below it");
    wrapped.check(at("50%"), [40, 40], "percentage");
    assert.ok(at("1").every((x) => x < 40), "nothing is above one");
});
