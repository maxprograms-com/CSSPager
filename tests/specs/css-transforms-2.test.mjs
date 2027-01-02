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

class Placed {
    page(runner, css, outer = "") {
        return runner.render({
            xml: "<r><p><a/></p></r>",
            css: "p { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; " + outer + " }"
                + " a { display: block; width: 100px; height: 100px; background: red; " + css + " }"
        }).page();
    }

    box(runner, css, outer = "") {
        return this.page(runner, css, outer).box("#ff0000");
    }
}

const suite = new SpecSuite("css-transforms-2");
const fixture = new Placed();
// Two absolute children sharing the 100px square of a parent at (100, 100).
const pair = (runner, parent, first, second) => runner.render({
    xml: "<r><p><m><a/><b/></m></p></r>",
    css: "p { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px }"
        + " m { display: block; width: 100px; height: 100px; " + parent + " }"
        + " a, b { display: block; position: absolute; left: 0; top: 0; width: 100px; height: 100px }"
        + " a { background: red; " + first + " } b { background: blue; " + second + " }"
}).page();

suite.test("transform", "keeps painting order outside a 3D rendering context", (runner) => {
    const page = pair(runner, "", "transform: translateZ(10px)", "transform: translateZ(0)");
    Expect.color(page.colorAt(150, 150), "#0000ff", "a positive z does not raise the box");
});

suite.test("transform-style", "sorts the boxes of a 3D rendering context by depth", (runner) => {
    const flat = pair(runner, "", "transform: translateZ(40px)", "transform: translateZ(0)");
    Expect.color(flat.colorAt(150, 150), "#0000ff", "flat");
    const deep = pair(runner, "transform-style: preserve-3d", "transform: translateZ(40px)", "transform: translateZ(0)");
    Expect.color(deep.colorAt(150, 150), "#ff0000", "nearer box on top");
    const behind = pair(runner, "transform-style: preserve-3d; background: lime", "transform: translateZ(-10px)",
        "display: none");
    Expect.color(behind.colorAt(150, 150), "#00ff00", "a negative z is behind the establishing element");
});

suite.test("backface-visibility", "shows the face of a flipped card that looks at the viewer", (runner) => {
    const faces = ["backface-visibility: hidden", "backface-visibility: hidden; transform: rotateY(180deg)"];
    Expect.color(pair(runner, "transform-style: preserve-3d", faces[0], faces[1]).colorAt(150, 150), "#ff0000", "front");
    Expect.color(pair(runner, "transform-style: preserve-3d; transform: rotateY(180deg)", faces[0], faces[1]).colorAt(150, 150),
        "#0000ff", "back");
});

suite.test("transform", "does not show the parts of a box that are behind the viewer", (runner) => {
    const gone = fixture.page(runner, "transform: perspective(50px) translateZ(100px)");
    assert.equal(gone.fills("#ff0000").length, 0, "every corner is behind");
    const cut = fixture.page(runner, "width: 50px; height: 50px; background: lime; border: 25px solid blue; transform-origin: left;"
        + " transform: perspective(50px) rotateY(-45deg)");
    Expect.color(cut.colorAt(390, 150), "#00ff00", "stretched content, with the right border sliced away");
    const eye = fixture.page(runner, "background: radial-gradient(yellow, blue); transform: perspective(50px) translateZ(50px)");
    const color = eye.colorAt(20, 20);
    assert.ok(color[0] > 0.8 && color[1] > 0.8 && color[2] < 0.2, "the middle of the gradient fills the view");
});

suite.test(["translate", "rotate", "scale"], "create a containing block for every value but none", (runner) => {
    const at = (value) => runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p { display: block; margin: 50px 0 0 50px; width: 100px; height: 100px; " + value + " }"
            + " a { display: block; position: absolute; left: 0; top: 0; width: 10px; height: 10px; background: red }"
    }).page().box("#ff0000");
    for (const value of ["translate: 0px", "rotate: 0deg", "scale: 1"]) {
        Expect.box(at(value), { x: 50, y: 50 }, value);
    }
    for (const value of ["translate: none", "rotate: none", "scale: none"]) {
        Expect.box(at(value), { x: 0, y: 0 }, value);
    }
});

suite.test("translate", "resolves percentages per axis and does not apply to inline boxes", (runner) => {
    Expect.box(fixture.box(runner, "translate: 10% 50%"), { x: 110, y: 150 }, "two percentages");
    Expect.box(fixture.box(runner, "translate: 10px 20px 0"), { x: 110, y: 120, width: 100 }, "a zero depth is 2D");
    const inline = runner.render({ xml: "<r><p><m>ab</m></p></r>", css: "p { display: block } m { translate: 100px; scale: 3 }" }).page();
    Expect.near(inline.find("ab").x, 0, "inline box");
});

suite.test("rotate", "treats every rotation about the z axis alike", (runner) => {
    const half = 50 * Math.SQRT2;
    for (const value of ["45deg", "z 45deg", "45deg z", "0 0 1 45deg", "45deg 0 0 2", "0.125turn", "50grad"]) {
        Expect.box(fixture.box(runner, "rotate: " + value), { x: 150 - half, width: 2 * half }, value);
    }
    for (const value of ["45", "x", "1 0 45deg"]) {
        Expect.box(fixture.box(runner, "rotate: " + value), { x: 100, width: 100 }, value);
    }
});

suite.test("scale", "defaults y to x and takes percentages as numbers", (runner) => {
    Expect.box(fixture.box(runner, "scale: 100%"), { x: 100, width: 100 }, "100% is 1");
    Expect.box(fixture.box(runner, "scale: 200% 50%"), { x: 50, y: 125, width: 200, height: 50 }, "percentages");
    Expect.box(fixture.box(runner, "scale: 2 2 100%"), { x: 50, width: 200 }, "a unit depth is 2D");
    Expect.box(fixture.box(runner, "scale: 2; scale: 1 2 3 4"), { width: 200 }, "four values are invalid");
});

suite.test("transform", "applies the remaining 3D primitives", (runner) => {
    Expect.box(fixture.box(runner, "transform: rotateX(60deg)"), { y: 125, height: 50 }, "rotateX");
    Expect.box(fixture.box(runner, "transform: rotateZ(90deg)"), { x: 100, width: 100 }, "rotateZ");
    Expect.box(fixture.box(runner, "transform: rotate3d(0, 0, 1, 45deg)"), { width: 100 * Math.SQRT2 }, "rotate3d about z");
    Expect.box(fixture.box(runner, "transform: perspective(100px) scaleZ(2) translateZ(25px)"), { x: 50, width: 200 }, "scaleZ", 0.5);
    Expect.box(fixture.box(runner, "transform: perspective(none) translateZ(50px)"), { width: 100 }, "perspective(none)");
    Expect.box(fixture.box(runner, "transform: translate3d(10%, 10%, 0)"), { x: 110, y: 110 }, "percentages");
});

suite.test("transform-style", "is flat for every grouping property value but not for overflow clip", (runner) => {
    const width = (value) => runner.render({
        xml: "<r><p><m><a/></m></p></r>",
        css: "p { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px }"
            + " m { display: block; height: 100px; transform: rotateY(60deg); transform-style: preserve-3d; " + value + " }"
            + " a { display: block; width: 100px; height: 100px; background: red; transform: rotateY(-60deg) }"
    }).page().box("#ff0000").width;
    for (const value of ["overflow: hidden", "filter: opacity(1)", "clip-path: inset(0)", "isolation: isolate",
        "mask-image: linear-gradient(black, black)", "mix-blend-mode: multiply", "contain: paint"]) {
        Expect.near(width(value), 25, value, 0.5);
    }
    Expect.near(width("overflow: clip"), 100, "overflow clip", 0.5);
});

suite.test(["perspective", "transform-style"], "hold positioned descendants", (runner) => {
    for (const value of ["perspective: 500px", "transform-style: preserve-3d"]) {
        const page = runner.render({
            xml: "<r><p><a/></p></r>",
            css: "p { display: block; margin: 50px 0 0 50px; width: 100px; height: 100px; " + value + " }"
                + " a { display: block; position: fixed; left: 0; top: 0; width: 10px; height: 10px; background: red }"
        }).page();
        Expect.box(page.box("#ff0000"), { x: 50, y: 50 }, value);
    }
});

suite.test("perspective", "treats distances under 1px as 1px and only affects children", (runner) => {
    Expect.box(fixture.box(runner, "transform: translateZ(0.5px)", "perspective: 0"), { x: 50, width: 200 }, "clamped to 1px", 0.5);
    Expect.box(fixture.box(runner, "perspective: 100px; transform: translateZ(50px)"), { width: 100 }, "not the element itself");
});

suite.test("perspective-origin", "takes a position", (runner) => {
    const at = (value) => fixture.box(runner, "transform: translateZ(50px)", "perspective: 100px; perspective-origin: " + value);
    Expect.box(at("50% 50%"), { x: 50, y: 50 }, "initial", 0.5);
    Expect.box(at("right bottom"), { x: 0, y: 0 }, "keywords", 0.5);
    Expect.box(at("100% 100%"), { x: 0, y: 0 }, "percentages", 0.5);
    Expect.box(at("left"), { x: 100, y: 50 }, "one value", 0.5);
    Expect.box(at("20px 30px"), { x: 80, y: 70 }, "lengths", 0.5);
    Expect.box(at("top"), { x: 50, y: 100 }, "top alone centres horizontally", 0.5);
    Expect.box(at("center"), { x: 50, y: 50 }, "center", 0.5);
    Expect.box(at("bottom right"), { x: 0, y: 0 }, "keywords in either order", 0.5);
});

suite.test("translate", "moves the box", (runner) => {
    Expect.box(fixture.box(runner, "translate: 10px 20px"), { x: 110, y: 120 }, "two values");
    Expect.box(fixture.box(runner, "translate: 50%"), { x: 150, y: 100 }, "one value is x");
    Expect.box(fixture.box(runner, "translate: none"), { x: 100, y: 100 }, "none");
    Expect.box(fixture.box(runner, "translate: 10px; translate: 1px 2px 3px 4px"), { x: 110 }, "invalid value");
});

suite.test("rotate", "turns the box about its centre", (runner) => {
    const half = 50 * Math.SQRT2;
    Expect.box(fixture.box(runner, "rotate: 45deg"), { x: 150 - half, y: 150 - half, width: 2 * half, height: 2 * half }, "45deg");
    Expect.box(fixture.box(runner, "rotate: z 45deg"), { width: 2 * half }, "z axis");
    Expect.box(fixture.box(runner, "rotate: y 60deg"), { x: 125, width: 50, height: 100 }, "y axis foreshortens");
    Expect.box(fixture.box(runner, "rotate: none"), { x: 100, width: 100 }, "none");
});

suite.test("scale", "scales the box about its centre", (runner) => {
    Expect.box(fixture.box(runner, "scale: 2"), { x: 50, y: 50, width: 200, height: 200 }, "one value");
    Expect.box(fixture.box(runner, "scale: 2 0.5"), { x: 50, y: 125, width: 200, height: 50 }, "two values");
    Expect.box(fixture.box(runner, "scale: 50%"), { x: 125, y: 125, width: 50 }, "percentage");
});

suite.test(["translate", "rotate", "scale"], "apply in the order translate, rotate, scale, then transform", (runner) => {
    const box = fixture.box(runner, "transform: translate(10px); scale: 2; rotate: 90deg; translate: 100px");
    // The transform offset is scaled and rotated, the translate property is not.
    Expect.box(box, { x: 150, y: 70, width: 200, height: 200 });
});

suite.test("perspective", "makes nearer parts of the children larger", (runner) => {
    const flat = fixture.box(runner, "transform: translateZ(50px)");
    Expect.box(flat, { width: 100 }, "no perspective");
    const near = fixture.box(runner, "transform: translateZ(50px)", "perspective: 100px");
    Expect.box(near, { x: 50, y: 50, width: 200, height: 200 }, "twice the size", 0.5);
    Expect.box(fixture.box(runner, "transform: translateZ(50px)", "perspective: none"), { width: 100 }, "none");
});

suite.test("rotate", "takes the x axis or a vector", (runner) => {
    Expect.box(fixture.box(runner, "rotate: x 60deg"), { x: 100, y: 125, width: 100, height: 50 }, "x axis");
    Expect.box(fixture.box(runner, "rotate: 0 1 0 60deg"), { x: 125, width: 50 }, "vector");
});

suite.test("translate", "takes a depth that perspective magnifies", (runner) => {
    Expect.box(fixture.box(runner, "translate: 0 0 50px", "perspective: 100px"), { x: 50, y: 50, width: 200 }, "z", 0.5);
});

suite.test("transform", "applies the three dimensional functions", (runner) => {
    Expect.box(fixture.box(runner, "transform: translate3d(10px, 20px, 0)"), { x: 110, y: 120, width: 100 }, "translate3d");
    Expect.box(fixture.box(runner, "transform: scale3d(2, 1, 1)"), { x: 50, width: 200, height: 100 }, "scale3d");
    Expect.box(fixture.box(runner, "transform: rotate3d(0, 1, 0, 60deg)"), { x: 125, width: 50 }, "rotate3d");
    Expect.box(fixture.box(runner, "transform: matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 7, 8, 0, 1)"), { x: 107, y: 108 }, "matrix3d");
    Expect.box(fixture.box(runner, "transform: perspective(100px) translateZ(50px)"), { x: 50, width: 200 }, "perspective()", 0.5);
});

suite.test("perspective", "rejects negative distances", (runner) => {
    Expect.box(fixture.box(runner, "transform: translateZ(50px)", "perspective: 100px; perspective: -5px"), { width: 200 }, "negative", 0.5);
});

suite.test("transform-style", "is used as flat when a grouping property is set", (runner) => {
    const box = runner.render({
        xml: "<r><p><m><a/></m></p></r>",
        css: "p { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px }"
            + " m { display: block; transform: rotateY(60deg); transform-style: preserve-3d; opacity: 0.9 }"
            + " a { display: block; width: 100px; height: 100px; background: red; transform: rotateY(-60deg) }"
    }).page().box("#ff0000");
    Expect.box(box, { width: 25 }, "opacity flattens", 0.5);
});

suite.test("perspective-origin", "sets the vanishing point", (runner) => {
    const box = fixture.box(runner, "transform: translateZ(50px)", "perspective: 100px; perspective-origin: 0 0");
    Expect.box(box, { x: 100, y: 100, width: 200, height: 200 }, "top left", 0.5);
});

suite.test("backface-visibility", "hides a box seen from behind", (runner) => {
    const fills = (value) => fixture.page(runner, "transform: rotateY(180deg); backface-visibility: " + value).fills("#ff0000").length;
    assert.ok(fills("visible") > 0, "visible");
    assert.equal(fills("hidden"), 0, "hidden");
    assert.ok(fixture.page(runner, "backface-visibility: hidden").has("#ff0000"), "a front face stays");
});

suite.test("transform-style", "preserve-3d keeps children in the parent's 3D space", (runner) => {
    const at = (style) => runner.render({
        xml: "<r><p><m><a/></m></p></r>",
        css: "p { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px }"
            + " m { display: block; transform: rotateY(60deg); transform-style: " + style + " }"
            + " a { display: block; width: 100px; height: 100px; background: red; transform: rotateY(-60deg) }"
    }).page().box("#ff0000");
    // Flattened, each rotation foreshortens by half; preserved, the two rotations cancel.
    Expect.box(at("flat"), { width: 25 }, "flat", 0.5);
    Expect.box(at("preserve-3d"), { width: 100 }, "preserve-3d", 0.5);
});

suite.test("transform", "leaves a box unchanged for the three dimensional identity functions", (runner) => {
    for (const value of ["translate3d(0, 0, 0)", "translateZ(0)", "scaleZ(1)", "rotate3d(1, 1, 1, 0)", "rotateX(0)", "rotateY(0)", "rotateZ(0)",
        "matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)", "rotate3d(0, 0, 0, 45deg)", "matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 7, 8, 0)",
        "translate3d(10px, 10px, 10%)", "translateZ(10%)", "perspective(-1px)"]) {
        Expect.box(fixture.box(runner, "transform: " + value), { x: 100, y: 100, width: 100, height: 100 }, value);
    }
});

suite.test("transform", "takes percentages in scale functions", (runner) => {
    Expect.box(fixture.box(runner, "transform: scale(200%)"), { x: 50, width: 200, height: 200 }, "scale");
    Expect.box(fixture.box(runner, "transform: scale(50%, 200%)"), { width: 50, height: 200 }, "two values");
    Expect.box(fixture.box(runner, "transform: scaleX(200%)"), { width: 200, height: 100 }, "scaleX");
    Expect.box(fixture.box(runner, "transform: scaleY(50%)"), { width: 100, height: 50 }, "scaleY");
    Expect.box(fixture.box(runner, "transform: scale3d(50%, 200%, 100%)"), { width: 50, height: 200 }, "scale3d");
});

suite.test(["transform", "transform-origin"], "uses the depth of the origin", (runner) => {
    const box = fixture.box(runner, "transform-origin: 50% 50% 50px; transform: rotateY(180deg)", "perspective: 200px");
    Expect.box(box, { x: 50, width: 200 }, "the face ends 100px nearer", 0.5);
});

suite.test("perspective", "shrinks farther boxes, clamps the function and reaches only children", (runner) => {
    Expect.box(fixture.box(runner, "transform: translateZ(-100px)", "perspective: 100px"), { x: 125, width: 50 }, "behind the plane", 0.5);
    Expect.box(fixture.box(runner, "transform: perspective(0) translateZ(0.5px)"), { x: 50, width: 200 }, "perspective() under 1px", 0.5);
    const grandchild = runner.render({
        xml: "<r><p><m><a/></m></p></r>",
        css: "p { display: block; margin: 100px; width: 100px; perspective: 100px } m { display: block }"
            + " a { display: block; width: 100px; height: 100px; background: red; transform: translateZ(50px) }"
    }).page();
    Expect.box(grandchild.box("#ff0000"), { width: 100 }, "grandchild");
});

suite.test("perspective-origin", "takes the edge offset syntax of positions", (runner) => {
    const at = (value) => fixture.box(runner, "transform: translateZ(50px)", "perspective: 100px; perspective-origin: " + value);
    Expect.box(at("right 0px bottom 0px"), { x: 0, y: 0 }, "from the far edges", 0.5);
    Expect.box(at("left 20px top 30px"), { x: 80, y: 70 }, "from the near edges", 0.5);
});

suite.test("transform-style", "intersects crossing planes and paints coplanar ones in order", (runner) => {
    const crossed = pair(runner, "transform-style: preserve-3d", "transform: rotateY(45deg)", "transform: rotateY(-45deg)");
    Expect.color(crossed.colorAt(130, 150), "#ff0000", "the first plane is nearer on the left");
    Expect.color(crossed.colorAt(170, 150), "#0000ff", "the second on the right");
    const coplanar = pair(runner, "transform-style: preserve-3d", "transform: translateZ(5px)", "transform: translateZ(5px)");
    Expect.color(coplanar.colorAt(150, 150), "#0000ff", "painting order");
});

suite.test("transform-style", "is also flat for the other grouping values and still holds fixed descendants", (runner) => {
    const width = (value) => runner.render({
        xml: "<r><p><m><a/></m></p></r>",
        css: "p { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px }"
            + " m { display: block; position: absolute; width: 100px; height: 100px; transform: rotateY(60deg); transform-style: preserve-3d; "
            + value + " } a { display: block; width: 100px; height: 100px; background: red; transform: rotateY(-60deg) }"
    }).page().box("#ff0000").width;
    for (const value of ["overflow: auto", "overflow: scroll", "clip: rect(0, 100px, 100px, 0)", "contain: strict", "contain: content",
        "mask-border-source: linear-gradient(black, black)"]) {
        Expect.near(width(value), 25, value, 0.5);
    }
    const held = runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p { display: block; margin: 50px 0 0 50px; width: 100px; height: 100px; transform-style: preserve-3d; opacity: 0.9 }"
            + " a { display: block; position: fixed; left: 0; top: 0; width: 10px; height: 10px; background: red }"
    }).page();
    Expect.box(held.box("#ff0000"), { x: 50, y: 50 }, "computed value");
});

suite.test("backface-visibility", "looks at the depth component of the matrix", (runner) => {
    for (const value of ["rotateX(180deg)", "scaleZ(-1)"]) {
        const page = fixture.page(runner, "transform: " + value + "; backface-visibility: hidden");
        assert.equal(page.fills("#ff0000").length, 0, value);
    }
});

suite.test(["rotate", "translate"], "reverse vectors, reject percentage depths and skip inline boxes", (runner) => {
    const turned = fixture.box(runner, "width: 100px; height: 40px; rotate: 0 0 -1 90deg");
    Expect.box(turned, { x: 130, y: 70, width: 40, height: 100 }, "negative z");
    Expect.box(fixture.box(runner, "translate: 10px 10px 10%"), { x: 100, y: 100 }, "percentage depth");
    const inline = runner.render({ xml: "<r><p><m>ab</m></p></r>", css: "p { display: block } m { rotate: 90deg }" }).page();
    Expect.near(inline.find("b").x, 12, "inline box");
});

suite.test("transform", "takes three dimensional functions in SVG but ignores such lists on paint servers and clip paths", (runner) => {
    const drawn = (body) => runner.render({
        xml: "<r><a/></r>", css: "a { display: block; position: absolute; left: 100px; top: 100px; content: url(shape.svg) }",
        files: { "shape.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"100\">" + body + "</svg>" }
    }).page();
    const rect = drawn("<rect width=\"100\" height=\"100\" fill=\"red\" style=\"transform: rotateY(60deg)\"/>");
    Expect.box(rect.box("#ff0000"), { x: 100, width: 50 }, "a graphics element");
    const clipped = drawn("<clipPath id=\"c\" style=\"transform: translate(50px) translateZ(1px)\"><rect width=\"100\" height=\"100\"/></clipPath>"
        + "<rect width=\"100\" height=\"100\" fill=\"red\" clip-path=\"url(#c)\"/>");
    Expect.color(clipped.colorAt(125, 150), "#ff0000", "the whole list is ignored");
    const paint = " style=\"transform: translate(50px) translateZ(1px)\"";
    const gradient = drawn("<linearGradient id=\"g\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" x2=\"100\"" + paint + ">"
        + "<stop offset=\"0.5\" stop-color=\"red\"/><stop offset=\"0.5\" stop-color=\"blue\"/></linearGradient>"
        + "<rect width=\"100\" height=\"100\" fill=\"url(#g)\"/>");
    Expect.color(gradient.colorAt(175, 150), "#0000ff", "linear gradient");
    const radial = drawn("<radialGradient id=\"g\" gradientUnits=\"userSpaceOnUse\" cx=\"25\" cy=\"50\" r=\"20\"" + paint + ">"
        + "<stop offset=\"1\" stop-color=\"red\"/><stop offset=\"1\" stop-color=\"blue\"/></radialGradient>"
        + "<rect width=\"100\" height=\"100\" fill=\"url(#g)\"/>");
    Expect.color(radial.colorAt(125, 150), "#ff0000", "radial gradient");
    const pattern = drawn("<pattern id=\"p\" patternUnits=\"userSpaceOnUse\" width=\"100\" height=\"100\"" + paint + ">"
        + "<rect width=\"50\" height=\"100\" fill=\"red\"/></pattern><rect width=\"100\" height=\"100\" fill=\"url(#p)\"/>");
    Expect.color(pattern.colorAt(125, 150), "#ff0000", "pattern");
});

suite.test("transform-style", "leaves non-scaling strokes without effect in a 3D rendering context", (runner) => {
    const width = (style) => runner.render({
        xml: "<r><a/></r>", css: "a { display: block; content: url(shape.svg) }",
        files: {
            "shape.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"100\"><g style=\"transform-style: " + style + "\">"
                + "<rect x=\"10\" y=\"10\" width=\"20\" height=\"20\" fill=\"none\" stroke=\"red\" stroke-width=\"10\""
                + " vector-effect=\"non-scaling-stroke\" style=\"transform: scale(2)\"/></g></svg>"
        }
    }).page().ink("#ff0000").width;
    Expect.near(width("flat"), 50, "the stroke keeps its width", 0.5);
    Expect.near(width("preserve-3d"), 60, "the stroke scales", 0.5);
});
