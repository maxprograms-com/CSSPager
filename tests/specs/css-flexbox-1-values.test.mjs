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

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";

class FlexValues {
    render(runner, css, xml = "<r><c><a/><b/><d/></c></r>") {
        return runner.render({
            xml, css: "c { display: block; width: 300px } a, b, d { display: block; height: 20px } a { background: " + RED + " } b { background: " + GREEN
                + " } d { background: " + BLUE + " } " + css
        }).page();
    }

    computes(runner, css, condition) {
        // The child is styled by the values of its parent, so its color tells the computed values.
        const page = this.render(runner, "n { display: block } " + css + " @container " + condition + " { q { color: " + BLUE + " } }",
            "<r><c><n><q>x</q></n></c></r>");
        return page.glyphs(BLUE).length === 1;
    }

    flex(grow, shrink, basis) {
        return "style(flex-grow: " + grow + ") and style(flex-shrink: " + shrink + ") and style(flex-basis: " + basis + ")";
    }

    expectPlaces(page, expected, message) {
        [RED, GREEN, BLUE].forEach((color, i) => Expect.box(page.box(color), expected[i], message + " item " + (i + 1)));
    }

    corner(main, cross) {
        // Three items of 40px in a square of 100px: two on the first line and one on the second.
        const at = (side, step) => side === "left" || side === "top" ? step * 40 : 60 - step * 40;
        const place = (along, across) => main === "left" || main === "right" ? { x: at(main, along), y: at(cross, across) }
            : { x: at(cross, across), y: at(main, along) };
        return [place(0, 0), place(1, 0), place(0, 1)];
    }
}

const suite = new SpecSuite("css-flexbox-1-values");
const fixture = new FlexValues();

suite.test("flex-direction", "accepts its four keywords and nothing else (§5.1)", (runner) => {
    for (const value of ["row", "row-reverse", "column", "column-reverse"]) {
        assert.equal(fixture.computes(runner, "n { flex-direction: " + value + " }", "style(flex-direction: " + value + ")"), true, value);
    }
    for (const value of ["row column", "row wrap", "reverse", "none", "auto", "1"]) {
        assert.equal(fixture.computes(runner, "n { flex-direction: column; flex-direction: " + value + " }", "style(flex-direction: column)"), true,
            "invalid " + value);
    }
});

suite.test("flex-wrap", "accepts its three keywords and nothing else (§5.2)", (runner) => {
    for (const value of ["nowrap", "wrap", "wrap-reverse"]) {
        assert.equal(fixture.computes(runner, "n { flex-wrap: " + value + " }", "style(flex-wrap: " + value + ")"), true, value);
    }
    for (const value of ["wrap wrap-reverse", "nowrap wrap", "reverse", "none", "row", "1"]) {
        assert.equal(fixture.computes(runner, "n { flex-wrap: wrap-reverse; flex-wrap: " + value + " }", "style(flex-wrap: wrap-reverse)"), true,
            "invalid " + value);
    }
});

suite.test("flex-flow", "sets both longhands, the omitted one to its initial value (§5.3)", (runner) => {
    const both = (direction, wrap) => "style(flex-direction: " + direction + ") and style(flex-wrap: " + wrap + ")";
    const before = "n { flex-direction: column-reverse; flex-wrap: wrap-reverse; flex-flow: ";
    for (const [value, direction, wrap] of [
        ["row", "row", "nowrap"], ["column", "column", "nowrap"], ["wrap", "row", "wrap"], ["nowrap", "row", "nowrap"], ["column wrap", "column", "wrap"],
        ["wrap column", "column", "wrap"], ["row-reverse wrap-reverse", "row-reverse", "wrap-reverse"],
        ["wrap-reverse column-reverse", "column-reverse", "wrap-reverse"], ["initial", "row", "nowrap"]
    ]) {
        assert.equal(fixture.computes(runner, before + value + " }", both(direction, wrap)), true, value);
    }
    for (const value of ["row row", "row column", "wrap nowrap", "row wrap column", "column none", "row, wrap"]) {
        assert.equal(fixture.computes(runner, before + value + " }", both("column-reverse", "wrap-reverse")), true, "invalid " + value);
    }
});

suite.test(["flex-grow", "flex-shrink"], "accept any number that is not negative (§7.2.1, §7.2.2)", (runner) => {
    for (const property of ["flex-grow", "flex-shrink"]) {
        for (const [value, computed] of [["0", "0"], ["3", "3"], [".5", "0.5"], ["2.25", "2.25"], ["1e1", "10"], ["calc(1 + 2)", "3"]]) {
            assert.equal(fixture.computes(runner, "n { " + property + ": 7; " + property + ": " + value + " }", "style(" + property + ": " + computed + ")"),
                true, property + " " + value);
        }
        for (const value of ["-1", "-0.5", "10px", "50%", "auto", "none", "1 2"]) {
            assert.equal(fixture.computes(runner, "n { " + property + ": 7; " + property + ": " + value + " }", "style(" + property + ": 7)"), true,
                property + " invalid " + value);
        }
    }
});

suite.test("flex-basis", "accepts content and the values of width (§7.2.3)", (runner) => {
    for (const [value, computed] of [
        ["content", "content"], ["auto", "auto"], ["10px", "10px"], ["0", "0px"], ["20%", "20%"], ["2em", "40px"], ["min-content", "min-content"],
        ["max-content", "max-content"], ["fit-content(50px)", "fit-content(50px)"]
    ]) {
        assert.equal(fixture.computes(runner, "n { flex-basis: 70px; flex-basis: " + value + " }", "style(flex-basis: " + computed + ")"), true, value);
    }
    for (const value of ["-10px", "-5%", "10", "none", "content 10px", "10px 20px", "main-size"]) {
        assert.equal(fixture.computes(runner, "n { flex-basis: 70px; flex-basis: " + value + " }", "style(flex-basis: 70px)"), true, "invalid " + value);
    }
});

suite.test("flex", "expands to its three longhands in every form of its grammar (§7.1)", (runner) => {
    for (const [value, grow, shrink, basis] of [
        ["none", 0, 0, "auto"], ["auto", 1, 1, "auto"], ["initial", 0, 1, "auto"], ["2", 2, 1, "0px"], ["0", 0, 1, "0px"], ["2 3", 2, 3, "0px"],
        ["0 0", 0, 0, "0px"], ["10px", 1, 1, "10px"], ["0px", 1, 1, "0px"], ["30%", 1, 1, "30%"], ["content", 1, 1, "content"],
        ["2 10px", 2, 1, "10px"], ["10px 2", 2, 1, "10px"], ["2 3 10px", 2, 3, "10px"], ["10px 2 3", 2, 3, "10px"], ["2 3 0", 2, 3, "0px"],
        ["2 3 min-content", 2, 3, "min-content"], ["0 auto", 0, 1, "auto"]
    ]) {
        assert.equal(fixture.computes(runner, "n { flex: 5 6 70px; flex: " + value + " }", fixture.flex(grow, shrink, basis)), true, value);
    }
});

suite.test("flex", "values outside the grammar leave the longhands alone (§7.1)", (runner) => {
    for (const value of ["-1", "1 -1", "1 1 -1px", "1 2 3 4", "1 1 5", "1 10px 2", "none 1", "none none", "auto auto", "10px 20px", "1, 1", "1 / 1"]) {
        assert.equal(fixture.computes(runner, "n { flex: 5 6 70px; flex: " + value + " }", fixture.flex(5, 6, "70px")), true, value);
    }
});

const LONGHANDS = [
    ["flex-direction", "column", "row"], ["flex-wrap", "wrap", "nowrap"], ["flex-grow", "3", "0"], ["flex-shrink", "3", "1"], ["flex-basis", "30px", "auto"]
];

suite.test(["flex-direction", "flex-wrap", "flex-grow", "flex-shrink", "flex-basis"], "have the initial values of their tables and are not inherited (§5, §7)",
    (runner) => {
        for (const [property, value, initial] of LONGHANDS) {
            assert.equal(fixture.computes(runner, "", "style(" + property + ": " + initial + ")"), true, property + " initial");
            assert.equal(fixture.computes(runner, "c { " + property + ": " + value + " }", "style(" + property + ": " + initial + ")"), true,
                property + " not inherited");
        }
    });

suite.test(["flex-direction", "flex-wrap", "flex-grow", "flex-shrink", "flex-basis"], "accept the CSS-wide keywords (§1.3)", (runner) => {
    for (const [property, value, initial] of LONGHANDS) {
        const css = "c { " + property + ": " + value + " } n { " + property + ": ";
        assert.equal(fixture.computes(runner, css + "inherit }", "style(" + property + ": " + value + ")"), true, property + " inherit");
        for (const keyword of ["initial", "unset", "revert"]) {
            assert.equal(fixture.computes(runner, css + value + "; " + property + ": " + keyword + " }", "style(" + property + ": " + initial + ")"), true,
                property + " " + keyword);
        }
    }
});

suite.test(["flex", "flex-flow"], "pass inherit on to their longhands (§1.3)", (runner) => {
    assert.equal(fixture.computes(runner, "c { flex: 5 6 70px } n { flex: inherit }", fixture.flex(5, 6, "70px")), true, "flex");
    assert.equal(fixture.computes(runner, "c { flex-flow: column wrap } n { flex-flow: inherit }", "style(flex-direction: column) and style(flex-wrap: wrap)"),
        true, "flex-flow");
});

suite.test(["flex-direction", "flex-wrap", "flex"], "apply to flex containers and flex items only (§5.1, §5.2, §7.1)", (runner) => {
    const block = fixture.render(runner, "c { height: 100px; flex-flow: column-reverse wrap-reverse } a, b, d { width: 40px }");
    fixture.expectPlaces(block, [{ x: 0, y: 0 }, { x: 0, y: 20 }, { x: 0, y: 40 }], "block container");
    const grid = fixture.render(runner, "c { display: grid; grid-template-columns: 100px 100px 100px; flex-flow: row-reverse wrap-reverse } a { flex: 0 0 20px }");
    fixture.expectPlaces(grid, [{ x: 0, width: 100 }, { x: 100, width: 100 }, { x: 200, width: 100 }], "grid container and item");
    const deep = fixture.render(runner, "c { display: flex } p { display: block; flex: none; width: 200px } a { flex: 0 0 20px }", "<r><c><p><a/></p></c></r>");
    Expect.near(deep.box(RED).width, 200, "child of an item");
});

const AXES = {
    "left to right horizontal": ["direction: ltr", {
        "row wrap": ["left", "top"], "row-reverse wrap": ["right", "top"], "row wrap-reverse": ["left", "bottom"], "row-reverse wrap-reverse": ["right", "bottom"],
        "column wrap": ["top", "left"], "column-reverse wrap": ["bottom", "left"], "column wrap-reverse": ["top", "right"],
        "column-reverse wrap-reverse": ["bottom", "right"]
    }],
    "right to left horizontal": ["direction: rtl", {
        "row wrap": ["right", "top"], "row-reverse wrap": ["left", "top"], "row wrap-reverse": ["right", "bottom"], "row-reverse wrap-reverse": ["left", "bottom"],
        "column wrap": ["top", "right"], "column-reverse wrap": ["bottom", "right"], "column wrap-reverse": ["top", "left"],
        "column-reverse wrap-reverse": ["bottom", "left"]
    }],
    "vertical-rl": ["writing-mode: vertical-rl", {
        "row wrap": ["top", "right"], "row-reverse wrap": ["bottom", "right"], "row wrap-reverse": ["top", "left"], "row-reverse wrap-reverse": ["bottom", "left"],
        "column wrap": ["right", "top"], "column-reverse wrap": ["left", "top"], "column wrap-reverse": ["right", "bottom"],
        "column-reverse wrap-reverse": ["left", "bottom"]
    }]
};

for (const [name, [mode, flows]] of Object.entries(AXES)) {
    suite.test("flex-flow", "maps its axes in " + name + " writing as the tables say (Appendix A)", (runner) => {
        for (const [flow, [main, cross]] of Object.entries(flows)) {
            const page = fixture.render(runner, "c { display: flex; width: 100px; height: 100px; align-content: flex-start; align-items: flex-start; " + mode
                + "; flex-flow: " + flow + " } a, b, d { flex: none; width: 40px; height: 40px }");
            fixture.expectPlaces(page, fixture.corner(main, cross), flow);
        }
    });
}

suite.test("flex-wrap", "nowrap keeps the cross axis of the writing mode (Appendix A)", (runner) => {
    for (const [css, places] of [
        ["flex-direction: row-reverse", [{ x: 60, y: 0 }, { x: 20, y: 0 }]], ["flex-direction: column; direction: rtl", [{ x: 60, y: 0 }, { x: 60, y: 40 }]],
        ["flex-direction: column-reverse", [{ x: 0, y: 60 }, { x: 0, y: 20 }]], ["writing-mode: vertical-rl", [{ x: 60, y: 0 }, { x: 60, y: 40 }]]
    ]) {
        const page = fixture.render(runner, "c { display: flex; width: 100px; height: 100px; align-items: flex-start; " + css
            + " } a, b { flex: none; width: 40px; height: 40px }", "<r><c><a/><b/></c></r>");
        Expect.box(page.box(RED), places[0], css + " first");
        Expect.box(page.box(GREEN), places[1], css + " second");
    }
});

suite.test("-webkit- aliases", "set the standard properties of the flex module (Appendix B)", (runner) => {
    for (const [property, value] of [
        ["align-content", "center"], ["align-items", "center"], ["align-self", "center"], ["flex-basis", "30px"], ["flex-direction", "column"],
        ["flex-grow", "3"], ["flex-shrink", "3"], ["flex-wrap", "wrap"], ["justify-content", "center"], ["order", "3"]
    ]) {
        assert.equal(fixture.computes(runner, "n { -webkit-" + property + ": " + value + " }", "style(" + property + ": " + value + ")"), true, property);
    }
    assert.equal(fixture.computes(runner, "n { -webkit-flex: 2 3 10px }", fixture.flex(2, 3, "10px")), true, "flex");
    assert.equal(fixture.computes(runner, "n { -webkit-flex-flow: column wrap }", "style(flex-direction: column) and style(flex-wrap: wrap)"), true,
        "flex-flow");
});
