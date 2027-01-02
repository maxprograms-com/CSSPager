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

class Moved {
    box(runner, css, parent) {
        return runner.render({
            xml: "<r><p><a/></p></r>",
            css: "p { display: block; position: absolute; left: 100px; top: 100px; width: 200px; height: 200px; " + (parent || "") + " }"
                + " a { display: block; width: 40px; height: 20px; background: red; " + css + " }"
        }).page().box("#ff0000");
    }
}

const suite = new SpecSuite("motion-1");
const fixture = new Moved();
const PATH = "offset-path: path(\"M0 0 H100 V100\"); ";

suite.test("offset-path", "places the box on the path with its anchor", (runner) => {
    // At distance zero the centre of the box sits on the start of the path, in the box's own position.
    Expect.box(fixture.box(runner, "offset-path: none"), { x: 100, y: 100 }, "none");
    Expect.box(fixture.box(runner, PATH), { x: 80, y: 90, width: 40, height: 20 }, "start of the path");
});

suite.test("offset-path", "takes a basic shape, and a missing reference is a single point", (runner) => {
    Expect.box(fixture.box(runner, "offset-path: polygon(0 0, 100px 0, 100px 100px); offset-distance: 50px"), { x: 130, y: 90 }, "polygon");
    // An unresolved url() behaves as path("m 0 0"), at the corner of the containing block.
    Expect.box(fixture.box(runner, "offset-path: url(#nothing); offset-distance: 50px"), { x: 80, y: 90 }, "url");
});

suite.test("offset-distance", "moves along the path",(runner) => {
    Expect.box(fixture.box(runner, PATH + "offset-distance: 50px"), { x: 130, y: 90 }, "first segment");
    Expect.box(fixture.box(runner, PATH + "offset-distance: 25%"), { x: 130, y: 90 }, "percentage of the length");
    // Down the second segment the box is turned a quarter turn.
    Expect.box(fixture.box(runner, PATH + "offset-distance: 150px"), { x: 190, y: 130, width: 20, height: 40 }, "second segment");
    Expect.box(fixture.box(runner, PATH + "offset-distance: 1000px"), { x: 190, y: 180 }, "clamped at the end of an open path");
    const closed = "offset-path: path(\"M0 0 H100 V100 H0 Z\"); offset-distance: ";
    Expect.box(fixture.box(runner, closed + "450px"), { x: 130, y: 90 }, "a closed path wraps around");
    Expect.box(fixture.box(runner, closed + "-50px"), { x: 90, y: 130, width: 20, height: 40 }, "modulo is never negative");
});

suite.test("offset-path", "ray() shortens with contain and reaches the chosen side or corner", (runner) => {
    const at = (size) => fixture.box(runner, "offset-path: ray(90deg " + size + " at 30% 50%); offset-rotate: 0deg; offset-distance: 100%");
    // The ray starts at (160, 200) and the box is centred on the end of it.
    Expect.box(at("closest-side"), { x: 200, y: 190 }, "closest side");
    Expect.box(at("farthest-side"), { x: 280, y: 190 }, "farthest side");
    Expect.box(at("closest-side contain"), { x: 180, y: 190 }, "half the wider side is taken off");
});

suite.test("offset-rotate", "follows the path or takes a fixed angle", (runner) => {
    const at = (value) => fixture.box(runner, PATH + "offset-distance: 150px; offset-rotate: " + value);
    Expect.box(at("auto"), { width: 20, height: 40 }, "auto");
    Expect.box(at("0deg"), { x: 180, y: 140, width: 40, height: 20 }, "fixed");
    Expect.box(at("reverse"), { width: 20, height: 40 }, "reverse");
    Expect.box(at("auto 90deg"), { width: 40, height: 20 }, "auto plus angle");
    Expect.box(at("90deg"), { width: 20, height: 40 }, "fixed quarter turn");
});

suite.test("offset-anchor", "chooses the point of the box on the path", (runner) => {
    const at = (value) => fixture.box(runner, PATH + "offset-distance: 50px; offset-anchor: " + value);
    Expect.box(at("auto"), { x: 130, y: 90 }, "auto is the transform origin");
    Expect.box(at("left top"), { x: 150, y: 100 }, "top left");
    Expect.box(at("100% 100%"), { x: 110, y: 80 }, "bottom right");
});

suite.test("offset-position", "gives the starting point of a path without one", (runner) => {
    const at = (value) => fixture.box(runner, "offset-path: ray(90deg closest-side); offset-rotate: 0deg; offset-position: " + value);
    Expect.box(at("50px 60px"), { x: 130, y: 150 }, "ray from the position");
    Expect.box(fixture.box(runner, "offset-path: ray(90deg closest-side); offset-rotate: 0deg; offset-position: 50px 60px; offset-distance: 30px"),
        { x: 160, y: 150 }, "along the ray");
    Expect.box(at("center"), { x: 180, y: 190 }, "center");
    Expect.box(at("auto"), { x: 80, y: 90 }, "auto is the box's own top left corner");
    Expect.box(at("normal"), { x: 180, y: 190 }, "without a starting position a ray starts at the center");
});

suite.test("offset-path", "takes circle(), inset() and the reference boxes", (runner) => {
    // Section 3: a circle path starts at its rightmost point and runs clockwise.
    Expect.box(fixture.box(runner, "offset-path: circle(50px at 100px 100px); offset-rotate: 0deg"), { x: 230, y: 190 }, "circle");
    Expect.box(fixture.box(runner, "offset-path: circle(50px at 100px 100px); offset-rotate: 0deg; offset-distance: 25%"), { x: 180, y: 240 },
        "a quarter round");
    Expect.box(fixture.box(runner, "offset-path: inset(20px); offset-rotate: 0deg"), { x: 100, y: 110 }, "inset starts at its top left");
    Expect.box(fixture.box(runner, "offset-path: border-box; offset-rotate: 0deg"), { x: 80, y: 90 }, "a box alone");
});

suite.test("offset-rotate", "accepts the angle before the keyword and reverse with an angle", (runner) => {
    const at = (value) => fixture.box(runner, PATH + "offset-distance: 150px; offset-rotate: " + value);
    Expect.box(at("90deg auto"), { width: 40, height: 20 }, "angle first");
    Expect.box(at("reverse 90deg"), { width: 40, height: 20 }, "reverse plus angle");
    Expect.box(at("0deg; offset-rotate: 45"), { width: 40, height: 20 }, "a number is no angle");
});

suite.test(["offset-distance", "offset-path"], "have no effect without a path, and the path makes a containing block and stacking context",
    (runner) => {
        Expect.box(fixture.box(runner, "offset-distance: 50px; offset-anchor: left top; offset-rotate: 90deg"), { x: 100, y: 100 }, "no path");
        Expect.box(fixture.box(runner, "offset-path: none; offset-position: 90% 20%; offset-anchor: center"), { x: 100, y: 100 },
            "none is no offset transform");
        const fixed = runner.render({
            xml: "<r><p><q><a/></q></p></r>",
            css: "p { display: block } q { display: block; width: 100px; height: 100px; offset-path: path(\"M50 0\"); offset-anchor: left top }"
                + " a { display: block; position: fixed; left: 10px; top: 10px; width: 20px; height: 20px; background: red }"
        }).page();
        Expect.box(fixed.box("#ff0000"), { x: 60, y: 10, width: 20, height: 20 }, "containing block of fixed descendants");
        const layered = (value) => runner.render({
            xml: "<r><p><q><a/></q></p></r>",
            css: "p { display: block } q { display: block; width: 100px; height: 100px; background: blue; offset-anchor: left top; " + value + " }"
                + " a { display: block; position: relative; z-index: -1; width: 20px; height: 20px; background: red }"
        }).page().colorAt(10, 10);
        Expect.color(layered("offset-path: path(\"M0 0\")"), "#ff0000", "a stacking context keeps the negative child");
        Expect.color(layered("offset-path: none"), "#0000ff", "no stacking context");
    });

suite.test(["offset-path", "offset-distance"], "are not inherited and apply to transformable elements only", (runner) => {
    Expect.box(fixture.box(runner, PATH, "offset-distance: 50px"), { x: 80, y: 90 }, "the distance of the parent is not taken");
    Expect.box(fixture.box(runner, PATH + "offset-distance: 50px; display: inline"), { x: 100 }, "a non-replaced inline box stays");
});

suite.test("offset-path", "ray() offers every size, closest-side by default", (runner) => {
    const at = (ray) => fixture.box(runner, "offset-path: " + ray + "; offset-rotate: 0deg; offset-distance: 100%");
    Expect.box(at("ray(90deg at 30% 50%)"), { x: 200, y: 190 }, "omitted size");
    Expect.box(at("ray(90deg closest-corner at 30% 50%)"), { x: 256.6, y: 190 }, "closest corner");
    Expect.box(at("ray(90deg farthest-corner at 30% 50%)"), { x: 312, y: 190 }, "farthest corner");
    Expect.box(at("ray(90deg sides at 30% 50%)"), { x: 280, y: 190 }, "sides to the right");
    Expect.box(at("ray(270deg sides at 30% 50%)"), { x: 80, y: 190 }, "sides to the left");
    Expect.box(at("ray(90deg sides at 120% 50%)"), { x: 320, y: 190 }, "sides from outside is zero");
    Expect.box(at("ray(90deg closest-side at 0% 50%)"), { x: 80, y: 190 }, "on an edge the closest side is at zero");
    Expect.box(at("ray(270deg closest-side at 120% 50%)"), { x: 280, y: 190 }, "from outside, the nearest edge line");
    Expect.box(at("ray(270deg farthest-side at 120% 50%)"), { x: 80, y: 190 }, "from outside, the farthest edge line");
});

suite.test("offset-path", "ray() takes a bearing angle and turns the box along it", (runner) => {
    const at = (angle) => fixture.box(runner, "offset-path: ray(" + angle + " closest-side at 30% 50%); offset-rotate: 0deg; offset-distance: 100%");
    Expect.box(at("0deg"), { x: 140, y: 130 }, "up");
    Expect.box(at("180deg"), { x: 140, y: 250 }, "down");
    Expect.box(at("-90deg"), { x: 80, y: 190 }, "left");
    Expect.box(at("0.25turn"), { x: 200, y: 190 }, "turns");
    Expect.box(fixture.box(runner, "offset-path: ray(180deg)"), { width: 20, height: 40 }, "auto rotation follows the ray");
});

suite.test("offset-distance", "is unbounded on a ray and held inside a contained one", (runner) => {
    const at = (size, distance) => fixture.box(runner, "offset-path: ray(90deg " + size + " at 30% 50%); offset-rotate: 0deg; offset-distance: "
        + distance);
    Expect.box(at("closest-side", "200px"), { x: 340, y: 190 }, "past the length");
    Expect.box(at("closest-side", "-50px"), { x: 90, y: 190 }, "behind the origin");
    Expect.box(at("farthest-side", "50%"), { x: 210, y: 190 }, "percentage of the ray");
    Expect.box(at("closest-side contain", "1000px"), { x: 180, y: 190 }, "clamped to the end");
    Expect.box(at("closest-side contain", "-50px"), { x: 140, y: 190 }, "clamped to the start");
    // The length left after half the wider side is floored at zero.
    Expect.box(fixture.box(runner, "offset-path: ray(90deg closest-side contain at 10px 50%); offset-rotate: 0deg; offset-distance: 100%"),
        { x: 90, y: 190 }, "floored at zero");
});

suite.test("offset-distance", "clamps on open paths and wraps on closed ones, over all subpaths", (runner) => {
    const at = (path, distance) => fixture.box(runner, "offset-path: path(\"" + path + "\"); offset-rotate: 0deg; offset-distance: " + distance);
    Expect.box(at("m 0 0 h 100 v 100", "-280%"), { x: 80, y: 90 }, "open, before the start");
    Expect.box(at("m 0 0 h 100 v 100", "190%"), { x: 180, y: 190 }, "open, past the end");
    Expect.box(at("M0 0 H100 V100 H0 V0", "1000px"), { x: 80, y: 90 }, "back at the start without closepath is still open");
    Expect.box(at("M10 10 Z", "50px"), { x: 90, y: 100 }, "a closed path of no length");
    Expect.box(at("M0 0 H50 M50 50 H100", "75px"), { x: 155, y: 140 }, "the length counts every subpath");
    Expect.box(at("m 0 0 h 100 v 100 h -100 z", "-280%"), { x: 160, y: 90 }, "a closed path takes percentages modulo, before the start");
    Expect.box(at("m 0 0 h 100 v 100 h -100 z", "190%"), { x: 80, y: 130 }, "and past the end");
});

suite.test("offset-path", "traces each basic shape from its own start", (runner) => {
    const at = (value) => fixture.box(runner, "offset-rotate: 0deg; " + value);
    Expect.box(at("offset-path: ellipse(60px 30px at 100px 100px)"), { x: 240, y: 190 }, "ellipse starts rightmost");
    Expect.box(at("offset-path: ellipse(60px 30px at 100px 100px); offset-distance: 50%"), { x: 120, y: 190 }, "halfway round");
    Expect.box(at("offset-path: rect(20px 80px 80px 20px)"), { x: 100, y: 110 }, "rect");
    Expect.box(at("offset-path: xywh(20px 30px 50px 50px)"), { x: 100, y: 120 }, "xywh");
    Expect.box(at("offset-path: inset(20px round 30px)"), { x: 130, y: 110 }, "after the rounded corner");
    Expect.box(at("offset-path: circle(50px); offset-position: 50px 60px"), { x: 180, y: 150 }, "a shape without at takes the position");
    Expect.box(at("offset-path: circle(50px); offset-position: auto"), { x: 130, y: 90 }, "a shape at the box's own corner");
    Expect.box(at("offset-path: circle(50px); offset-position: normal"), { x: 230, y: 190 }, "the shape's own default");
});

suite.test("offset-path", "sizes into the coord-box of the containing block", (runner) => {
    const edges = "border: 10px solid black; padding: 10px";
    const at = (path, parent) => fixture.box(runner, "offset-rotate: 0deg; offset-path: " + path, parent);
    Expect.box(at("border-box", edges), { x: 80, y: 90 }, "border box");
    Expect.box(at("padding-box", edges), { x: 90, y: 100 }, "padding box");
    Expect.box(at("content-box", edges), { x: 100, y: 110 }, "content box");
    Expect.box(at("fill-box", edges), { x: 100, y: 110 }, "fill-box is the content box");
    Expect.box(at("stroke-box", edges), { x: 80, y: 90 }, "stroke-box is the border box");
    Expect.box(at("path(\"M0 0 H50\") content-box", edges), { x: 100, y: 110 }, "a path in the content box");
    Expect.box(at("ray(90deg closest-side) content-box; offset-distance: 100%", edges), { x: 300, y: 210 }, "a ray in the content box");
    // Without a shape the path is inset(0 round X), X being the radius of the containing block.
    Expect.box(at("border-box", "border-radius: 50px"), { x: 130, y: 90 }, "starts after the rounded corner");
    Expect.box(at("border-box; offset-position: 50px 60px", ""), { x: 80, y: 90 }, "offset-position is ignored");
});

suite.test("offset-path", "follows an SVG shape named by url()", (runner) => {
    const shapes = "<svg xmlns=\"http://www.w3.org/2000/svg\"><path id=\"l\" d=\"M10 20 H100\"/><circle id=\"c\" cx=\"100\" cy=\"100\" r=\"50\"/>"
        + "<line id=\"n\" x1=\"0\" y1=\"0\" x2=\"100\" y2=\"0\"/><g id=\"g\"/></svg>";
    const at = (value) => runner.render({
        xml: "<r><p><a/></p></r>",
        files: { "shapes.svg": shapes },
        css: "p { display: block; position: absolute; left: 100px; top: 100px; width: 200px; height: 200px }"
            + " a { display: block; width: 40px; height: 20px; background: red; offset-rotate: 0deg; " + value + " }"
    }).page().box("#ff0000");
    Expect.box(at("offset-path: url(shapes.svg#l)"), { x: 90, y: 110 }, "path element");
    Expect.box(at("offset-path: url(shapes.svg#c)"), { x: 230, y: 190 }, "a circle starts rightmost");
    Expect.box(at("offset-path: url(shapes.svg#c); offset-distance: 125%"), { x: 180, y: 240 }, "and is closed");
    Expect.box(at("offset-path: url(shapes.svg#n); offset-distance: 500px"), { x: 180, y: 90 }, "a line is open");
    Expect.box(at("offset-path: url(shapes.svg#g); offset-distance: 50px"), { x: 80, y: 90 }, "no shape element");
});

suite.test("offset-anchor", "takes lengths and percentages of the box, auto following transform-origin", (runner) => {
    const at = (value) => fixture.box(runner, PATH + "offset-distance: 50px; " + value);
    Expect.box(at("offset-anchor: 25% 75%"), { x: 140, y: 85 }, "percentages");
    Expect.box(at("offset-anchor: 10px 5px"), { x: 140, y: 95 }, "lengths");
    Expect.box(at("transform-origin: left top"), { x: 150, y: 100 }, "auto");
});

suite.test("offset-rotate", "turns about the anchor point, reverse adding half a turn", (runner) => {
    const at = (value) => fixture.box(runner, PATH + "offset-distance: 150px; offset-anchor: left top; offset-rotate: " + value);
    Expect.box(at("auto"), { x: 180, y: 150, width: 20, height: 40 }, "auto");
    Expect.box(at("reverse"), { x: 200, y: 110, width: 20, height: 40 }, "reverse");
    Expect.box(at("auto 90deg"), { x: 160, y: 130, width: 40, height: 20 }, "added to auto");
    Expect.box(at("reverse 90deg"), { x: 200, y: 150, width: 40, height: 20 }, "added to reverse");
    Expect.box(at("-45deg"), { width: 42.43, height: 42.43 }, "a fixed angle of its own");
});

suite.test("offset-path", "moves the box between the individual transforms and transform", (runner) => {
    const at = (value) => fixture.box(runner, PATH + "offset-distance: 50px; " + value);
    Expect.box(at("rotate: 90deg"), { x: 120, y: 120, width: 20, height: 40 }, "rotate turns the offset too");
    Expect.box(at("transform: rotate(90deg)"), { x: 140, y: 80, width: 20, height: 40 }, "transform does not");
    Expect.box(at("scale: 2"), { x: 140, y: 70, width: 80, height: 40 }, "scale enlarges the offset");
    Expect.box(at("transform: scale(2)"), { x: 110, y: 80, width: 80, height: 40 }, "transform scales about the moved origin");
});

suite.test("offset", "takes a position, rotate before distance, and resets what it omits", (runner) => {
    Expect.box(fixture.box(runner, "offset: 50px 60px ray(90deg closest-side) 0deg"), { x: 130, y: 150 }, "position and path");
    Expect.box(fixture.box(runner, "offset: 50px 60px"), { x: 100, y: 100 }, "a position alone has no path");
    Expect.box(fixture.box(runner, "offset: path(\"M0 0 H100 V100\") 0deg 150px"), { x: 180, y: 140 }, "rotate first");
    Expect.box(fixture.box(runner, "offset-position: 50px 60px; offset: ray(90deg closest-side) 0deg"), { x: 180, y: 190 }, "position reset");
    Expect.box(fixture.box(runner, "offset-anchor: left top; offset: path(\"M0 0 H100\") 50px"), { x: 130, y: 90 }, "anchor reset");
    Expect.box(fixture.box(runner, PATH + "offset: / left top"), { x: 80, y: 90 }, "an anchor alone is invalid");
});

suite.test("offset", "sets position, path, distance, rotate and anchor", (runner) => {
    Expect.box(fixture.box(runner, "offset: path(\"M0 0 H100 V100\") 50px 0deg / left top"), { x: 150, y: 100 }, "full");
    Expect.box(fixture.box(runner, "offset-distance: 50px; offset: path(\"M0 0 H100\")"), { x: 80, y: 90 }, "distance reset");
    Expect.box(fixture.box(runner, PATH + "offset: none"), { x: 100, y: 100 }, "none");
});
