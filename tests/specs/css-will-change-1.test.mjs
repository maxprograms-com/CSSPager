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

class Hinted {
    render(runner, hint, position = "fixed") {
        return runner.render({
            xml: "<r><p><a/></p><b/></r>",
            css: "p { display: block; margin-left: 50px; width: 100px; height: 100px; will-change: " + hint + " }"
                + " a { display: block; position: " + position + "; left: 10px; top: 10px; width: 20px; height: 20px; background: red; z-index: 5 }"
                + " b { display: block; position: relative; top: -100px; margin-left: 50px; width: 100px; height: 100px; background: blue; z-index: 1 }"
        }).page();
    }
}

const suite = new SpecSuite("css-will-change-1");
const fixture = new Hinted();

suite.test("will-change", "creates the containing block that the named property would create", (runner) => {
    Expect.box(fixture.render(runner, "auto").box("#ff0000"), { x: 10, y: 10 }, "auto");
    Expect.box(fixture.render(runner, "color").box("#ff0000"), { x: 10, y: 10 }, "a property without effect");
    for (const hint of ["transform", "perspective", "filter", "contain"]) {
        Expect.box(fixture.render(runner, hint).box("#ff0000"), { x: 60, y: 10 }, hint);
    }
});

suite.test("will-change", "names properties in a list, case-insensitively, and ignores what it does not know", (runner) => {
    for (const hint of ["color, transform", "scroll-position, TRANSFORM", "nothing-known, filter"]) {
        Expect.box(fixture.render(runner, hint).box("#ff0000"), { x: 60, y: 10 }, hint);
    }
    Expect.box(fixture.render(runner, "contents").box("#ff0000"), { x: 10, y: 10 }, "contents");
});

suite.test("will-change", "rejects the excluded keywords", (runner) => {
    for (const hint of ["transform, none", "transform, all", "transform, auto", "transform, will-change", "transform filter"]) {
        Expect.box(fixture.render(runner, hint).box("#ff0000"), { x: 10, y: 10 }, hint);
    }
});

suite.test("will-change", "position makes a containing block for absolute boxes only", (runner) => {
    Expect.box(fixture.render(runner, "position", "absolute").box("#ff0000"), { x: 60, y: 10 }, "absolute");
    Expect.box(fixture.render(runner, "position", "fixed").box("#ff0000"), { x: 10, y: 10 }, "fixed");
});

suite.test("will-change", "creates the stacking context that the named property would create", (runner) => {
    // Inside a stacking context at level zero, the child's z-index cannot rise above the later sibling.
    for (const hint of ["opacity", "transform", "translate", "rotate", "scale", "perspective", "filter", "isolation", "mix-blend-mode",
        "clip-path", "mask", "offset-path", "offset", "position"]) {
        Expect.color(fixture.render(runner, hint, "relative").colorAt(70, 20), "#0000ff", hint);
    }
    // z-index makes no stacking context on a box that is not positioned.
    for (const hint of ["auto", "color", "scroll-position", "contents", "z-index", "--custom"]) {
        Expect.color(fixture.render(runner, hint, "relative").colorAt(70, 20), "#ff0000", hint);
    }
});

suite.test("will-change", "a property that only stacks makes no containing block", (runner) => {
    for (const hint of ["opacity", "isolation", "mix-blend-mode", "mask"]) {
        Expect.box(fixture.render(runner, hint).box("#ff0000"), { x: 10, y: 10 }, hint);
    }
});

suite.test("will-change", "expands shorthands, the individual transforms and offset included", (runner) => {
    for (const hint of ["translate", "rotate", "scale", "offset-path", "offset", "background"]) {
        const expected = hint === "background" ? 10 : 60;
        Expect.box(fixture.render(runner, hint).box("#ff0000"), { x: expected, y: 10 }, hint);
    }
});

suite.test("will-change", "a custom property has no effect", (runner) => {
    Expect.box(fixture.render(runner, "--transform").box("#ff0000"), { x: 10, y: 10 }, "custom property");
    Expect.box(fixture.render(runner, "--x, transform").box("#ff0000"), { x: 60, y: 10 }, "listed with a real one");
});

suite.test("will-change", "is not inherited and accepts the CSS-wide keywords", (runner) => {
    const page = runner.render({
        xml: "<r><p><q><a/></q></p></r>",
        css: "p { display: block; margin-left: 50px; will-change: transform } q { display: block; margin-left: 30px }"
            + " a { display: block; position: absolute; left: 10px; width: 20px; height: 20px; background: red }"
    }).page();
    Expect.box(page.box("#ff0000"), { x: 60 }, "the ancestor with the hint is the containing block, not its child");
    for (const hint of ["initial", "unset"]) {
        Expect.box(fixture.render(runner, "transform; will-change: " + hint).box("#ff0000"), { x: 10, y: 10 }, hint);
    }
});

suite.test("will-change", "covers every property that stacks or contains", (runner) => {
    for (const hint of ["contain", "transform-style", "backdrop-filter"]) {
        Expect.box(fixture.render(runner, hint).box("#ff0000"), { x: 60, y: 10 }, hint + " containing block");
        Expect.color(fixture.render(runner, hint, "relative").colorAt(70, 20), "#0000ff", hint + " stacking context");
    }
    for (const hint of ["contents, transform", "scroll-position, opacity, filter"]) {
        Expect.box(fixture.render(runner, hint).box("#ff0000"), { x: 60, y: 10 }, hint);
    }
    for (const hint of ["transform, inherit", "transform, default", "transform, initial"]) {
        Expect.box(fixture.render(runner, hint).box("#ff0000"), { x: 10, y: 10 }, hint);
    }
});

suite.test("will-change", "z-index stacks only where the property itself would", (runner) => {
    const page = runner.render({
        xml: "<r><p><a/></p><b/></r>",
        css: "p { display: block; position: relative; width: 100px; height: 100px; will-change: z-index }"
            + " a { display: block; position: relative; width: 100px; height: 100px; background: red; z-index: 5 }"
            + " b { display: block; position: relative; top: -100px; width: 100px; height: 100px; background: blue; z-index: 1 }"
    }).page();
    Expect.color(page.colorAt(50, 50), "#0000ff", "the positioned parent is a stacking context at level zero");
});

suite.test("will-change", "has no other effect on the element", (runner) => {
    const plain = fixture.render(runner, "auto", "relative");
    const hinted = fixture.render(runner, "width, height, color, left", "relative");
    for (const color of ["#ff0000", "#0000ff"]) {
        Expect.box(hinted.box(color), plain.box(color), color);
    }
});
