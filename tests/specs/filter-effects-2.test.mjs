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

class Backdrop {
    render(runner, filter, xml = "<r><a/><b/></r>", extra = "") {
        // The root background makes the white canvas part of the painted backdrop.
        return runner.render({
            xml,
            css: extra + " r { background: white }"
                + " a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: red }"
                + " b { display: block; position: absolute; left: 150px; top: 80px; width: 100px; height: 140px; backdrop-filter: " + filter + " }"
        }).page();
    }
}

const suite = new SpecSuite("filter-effects-2");
const fixture = new Backdrop();

suite.test("backdrop-filter", "filters what is behind the element, only inside its border box", (runner) => {
    const page = fixture.render(runner, "invert(1)");
    Expect.color(page.colorAt(125, 150), "#ff0000", "outside the element", 0.02);
    Expect.color(page.colorAt(175, 150), "#00ffff", "red behind the element", 0.02);
    // The white canvas is part of the backdrop.
    Expect.color(page.colorAt(225, 150), "#000000", "canvas behind the element", 0.02);
    Expect.color(page.colorAt(275, 150), "#ffffff", "beyond the element", 0.02);
});

suite.test("backdrop-filter", "none and invalid values leave the backdrop", (runner) => {
    for (const value of ["none", "sharpen(2)"]) {
        const page = fixture.render(runner, value);
        Expect.color(page.colorAt(175, 150), "#ff0000", value);
    }
});

suite.test("backdrop-filter", "is clipped to the rounded border box and lies under the element's own painting", (runner) => {
    const rounded = fixture.render(runner, "invert(1); border-radius: 50px");
    Expect.color(rounded.colorAt(245, 85), "#ffffff", "outside the rounded corner", 0.02);
    Expect.color(rounded.colorAt(175, 150), "#00ffff", "inside", 0.02);
    const painted = fixture.render(runner, "invert(1); background: blue");
    Expect.color(painted.colorAt(175, 150), "#0000ff", "own background on top", 0.02);
});

suite.test("backdrop-filter", "sees nothing above the nearest backdrop root", (runner) => {
    for (const root of ["opacity: 0.99", "filter: opacity(1)", "mix-blend-mode: multiply"]) {
        const page = fixture.render(runner, "invert(1)", "<r><a/><g><b/></g></r>", "g { display: block; " + root + " }");
        Expect.color(page.colorAt(175, 150), "#ff0000", root, 0.02);
    }
});

suite.test("backdrop-filter", "makes a containing block for absolute and fixed boxes", (runner) => {
    const page = runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p { display: block; margin-left: 50px; width: 100px; height: 100px; backdrop-filter: invert(0) }"
            + " a { display: block; position: fixed; left: 10px; top: 10px; width: 20px; height: 20px; background: red }"
    }).page();
    Expect.box(page.box("#ff0000"), { x: 60, y: 10 }, "fixed");
});

suite.test("backdrop-filter", "is a backdrop root for its descendants and is not inherited", (runner) => {
    const page = fixture.render(runner, "invert(1)", "<r><a/><g><b/></g></r>", "g { display: block; backdrop-filter: blur(0) }");
    Expect.color(page.colorAt(175, 150), "#ff0000", "the descendant sees only its backdrop root", 0.02);
    const child = runner.render({
        xml: "<r><a/><g><c/></g></r>",
        css: "r { background: white } a { display: block; position: absolute; left: 0; top: 0; width: 100px; height: 100px; background: red }"
            + " g { display: block; position: absolute; left: 0; top: 0; width: 100px; height: 100px; backdrop-filter: invert(1) }"
            + " c { display: block; width: 100px; height: 100px }"
    }).page();
    Expect.color(child.colorAt(50, 50), "#00ffff", "applied once", 0.02);
});

suite.test("backdrop-filter", "clip paths, masks and will-change form backdrop roots, transforms and z-index do not", (runner) => {
    const at = (css) => fixture.render(runner, "invert(1)", "<r><a/><g><b/></g></r>", "g { display: block; " + css + " }").colorAt(175, 150);
    for (const root of ["clip-path: inset(-500px)", "mask-image: linear-gradient(black, black); height: 600px", "will-change: opacity"]) {
        Expect.color(at(root), "#ff0000", root, 0.02);
    }
    for (const other of ["position: relative; z-index: 3", "transform: translate(0px)"]) {
        Expect.color(at(other), "#00ffff", other, 0.02);
    }
});

suite.test("backdrop-filter", "shows through the element's opacity and clips to its border box whatever its children do", (runner) => {
    const faded = fixture.render(runner, "invert(1); opacity: 0.5");
    Expect.color(faded.colorAt(175, 150), "#808080", "half of the filtered backdrop over the original", 0.02);
    const page = runner.render({
        xml: "<r><a/><b><c/></b></r>",
        css: "r { background: white } a { display: block; position: absolute; left: 0; top: 0; width: 200px; height: 100px; background: red }"
            + " b { display: block; position: absolute; left: 0; top: 0; width: 50px; height: 50px; border: 10px solid transparent;"
            + " backdrop-filter: invert(1) } c { display: block; width: 100px; height: 20px }"
    }).page();
    Expect.color(page.colorAt(5, 5), "#00ffff", "the border area is filtered", 0.02);
    Expect.color(page.colorAt(90, 15), "#ff0000", "an overflowing child does not grow the clip", 0.02);
});

suite.test("backdrop-filter", "creates a stacking context", (runner) => {
    const page = runner.render({
        xml: "<r><p><a/></p><b/></r>",
        css: "p { display: block; height: 100px; backdrop-filter: invert(0) } a { display: block; position: relative; z-index: 9; width: 100px;"
            + " height: 100px; background: red } b { display: block; position: relative; z-index: 1; margin-top: -100px; width: 100px;"
            + " height: 100px; background: blue }"
    }).page();
    Expect.color(page.colorAt(50, 50), "#0000ff", "the child stays inside", 0.02);
});

suite.test("backdrop-filter", "blurs with mirrored edges", (runner) => {
    // The backdrop is uniform inside the element, so a mirrored blur leaves it uniform up to the edges.
    const page = runner.render({
        xml: "<r><a/><b/></r>",
        css: "r { background: white } a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
            + " background: red } b { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px;"
            + " backdrop-filter: blur(10px) }"
    }).page();
    Expect.color(page.colorAt(102, 150), "#ff0000", "edge", 0.03);
});

suite.test("backdrop-filter", "takes a list of functions", (runner) => {
    const page = fixture.render(runner, "invert(1) brightness(0.5)");
    Expect.color(page.colorAt(175, 150), "#008080", "both functions", 0.02);
});

suite.test("backdrop-filter", "applies the functions in the order given", (runner) => {
    const page = fixture.render(runner, "brightness(0.5) invert(1)");
    Expect.color(page.colorAt(175, 150), "#80ffff", "brightness before invert", 0.02);
});

suite.test("backdrop-filter", "takes filter references, each using the previous output", (runner) => {
    const filter = "<s:svg xmlns:s=\"http://www.w3.org/2000/svg\" width=\"0\" height=\"0\">"
        + "<s:filter id=\"f\" color-interpolation-filters=\"sRGB\"><s:feColorMatrix type=\"matrix\""
        + " values=\"-1 0 0 0 1  0 -1 0 0 1  0 0 -1 0 1  0 0 0 1 0\"/></s:filter></s:svg>";
    const at = (value) => fixture.render(runner, value, "<r>" + filter + "<a/><b/></r>").colorAt(175, 150);
    Expect.color(at("url(#f)"), "#00ffff", "a reference alone", 0.02);
    Expect.color(at("invert(1) url(#f)"), "#ff0000", "after a function", 0.02);
});

suite.test("backdrop-filter", "keeps the backdrop in place when the element is transformed", (runner) => {
    const page = fixture.render(runner, "invert(1); transform: translate(-50px, 0px)");
    Expect.color(page.colorAt(125, 150), "#00ffff", "under the moved element", 0.02);
    Expect.color(page.colorAt(225, 150), "#ffffff", "where the element was", 0.02);
    Expect.color(page.colorAt(105, 90), "#000000", "the canvas under the moved element", 0.02);
});

suite.test("backdrop-filter", "sees the painting of its backdrop root itself", (runner) => {
    const page = fixture.render(runner, "invert(1)", "<r><a/><g><b/></g></r>",
        "g { display: block; position: absolute; left: 0; top: 0; width: 400px; height: 400px; background: blue;"
        + " filter: opacity(1) }");
    Expect.color(page.colorAt(175, 150), "#ffff00", "the background of the root", 0.02);
});

suite.test("backdrop-filter", "other masking and will-change properties form backdrop roots", (runner) => {
    const at = (css) => fixture.render(runner, "invert(1)", "<r><a/><g><b/></g></r>",
        "g { display: block; height: 600px; " + css + " }").colorAt(175, 150);
    for (const root of ["mask: linear-gradient(black, black)", "mask-border-source: linear-gradient(black, black)",
        "will-change: filter", "will-change: clip-path", "will-change: mask-image", "will-change: backdrop-filter",
        "will-change: mix-blend-mode"]) {
        Expect.color(at(root), "#ff0000", root, 0.02);
    }
    for (const other of ["will-change: transform", "will-change: z-index", "opacity: 1", "filter: none"]) {
        Expect.color(at(other), "#00ffff", other, 0.02);
    }
});
