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
const BLACK = "#000000";
const SIDES = ["top", "right", "bottom", "left"];
const FLOWS = ["block-start", "inline-start", "block-end", "inline-end"];

const MODES = [
    { name: "horizontal-tb ltr", css: "writing-mode: horizontal-tb; direction: ltr", "block-start": "top", "block-end": "bottom", "inline-start": "left", "inline-end": "right" },
    { name: "horizontal-tb rtl", css: "writing-mode: horizontal-tb; direction: rtl", "block-start": "top", "block-end": "bottom", "inline-start": "right", "inline-end": "left" },
    { name: "vertical-rl ltr", css: "writing-mode: vertical-rl; direction: ltr", "block-start": "right", "block-end": "left", "inline-start": "top", "inline-end": "bottom" },
    { name: "vertical-rl rtl", css: "writing-mode: vertical-rl; direction: rtl", "block-start": "right", "block-end": "left", "inline-start": "bottom", "inline-end": "top" },
    { name: "vertical-lr ltr", css: "writing-mode: vertical-lr; direction: ltr", "block-start": "left", "block-end": "right", "inline-start": "top", "inline-end": "bottom" },
    { name: "sideways-rl ltr", css: "writing-mode: sideways-rl; direction: ltr", "block-start": "right", "block-end": "left", "inline-start": "top", "inline-end": "bottom" },
    { name: "sideways-lr ltr", css: "writing-mode: sideways-lr; direction: ltr", "block-start": "left", "block-end": "right", "inline-start": "bottom", "inline-end": "top" }
];

class Logical {
    render(runner, mode, css) {
        // An absolutely positioned outer box shrinks around the margin box of a, so that margin can be measured.
        return runner.render({
            xml: "<r><c><a><b/></a></c></r>",
            css: "c { display: block; position: absolute; left: 100px; top: 100px; background: " + BLUE + "; " + mode.css + " } a { display: flow-root;"
                + " background: " + RED + " } b { display: block; width: 20px; height: 20px; background: " + GREEN + " } " + css
        }).page();
    }

    gaps(outer, inner) {
        return {
            top: inner.y - outer.y, left: inner.x - outer.x, right: outer.x + outer.width - inner.x - inner.width,
            bottom: outer.y + outer.height - inner.y - inner.height
        };
    }

    check(runner, mode, css, property, expected, message) {
        const page = this.render(runner, mode, css);
        const gaps = property === "margin" ? this.gaps(page.box(BLUE), page.box(RED)) : this.gaps(page.box(RED), page.box(GREEN));
        for (const side of SIDES) {
            Expect.near(gaps[side], expected[side] ?? 0, mode.name + " " + message + " " + side);
        }
    }

    physical(mode, values) {
        const result = {};
        for (let i = 0; i < FLOWS.length; i++) {
            result[mode[FLOWS[i]]] = values[i];
        }
        return result;
    }

    colors(runner, mode, css, expected, message) {
        const page = runner.render({
            xml: "<r><a/></r>",
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 60px; height: 60px; color: " + GREEN + "; border: 10px solid "
                + BLACK + "; " + mode.css + " } " + css
        }).page();
        const middles = { top: [140, 105], right: [175, 140], bottom: [140, 175], left: [105, 140] };
        for (const side of SIDES) {
            Expect.color(page.colorAt(middles[side][0], middles[side][1]), expected[side] ?? BLACK, mode.name + " " + message + " " + side);
        }
    }

    rounded(runner, mode, css) {
        const page = runner.render({
            xml: "<r><a/></r>",
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 80px; height: 80px; background: " + RED + "; "
                + mode.css + " } " + css
        }).page();
        const corners = { "top left": [102, 102], "top right": [178, 102], "bottom left": [102, 178], "bottom right": [178, 178] };
        return Object.keys(corners).filter((name) => page.colorAt(corners[name][0], corners[name][1])[1] > 0.5);
    }

    size(runner, mode, css) {
        const box = runner.render({
            xml: "<r><a/></r>",
            css: "a { display: block; position: absolute; left: 0; top: 0; background: " + RED + "; " + mode.css + " } " + css
        }).page().box(RED);
        return [Math.round(box.width), Math.round(box.height)];
    }

    offset(runner, mode, css) {
        const box = runner.render({
            xml: "<r><c><b/></c></r>",
            css: "c { display: block; position: absolute; left: 100px; top: 100px; width: 200px; height: 200px; background: " + BLUE + " }"
                + " b { display: block; position: absolute; background: " + GREEN + "; " + mode.css + " } " + css
        }).page().box(GREEN);
        return [Math.round(box.x - 100), Math.round(box.y - 100), Math.round(box.width), Math.round(box.height)];
    }
}

const suite = new SpecSuite("css-logical-1");
const fixture = new Logical();

for (const property of ["margin", "padding"]) {
    for (const flow of ["block-start", "block-end", "inline-start", "inline-end"]) {
        const name = property + "-" + flow;
        suite.test(name, "maps to the physical side of the element's writing mode and direction", (runner) => {
            for (const mode of MODES) {
                fixture.check(runner, mode, "a { " + name + ": 15px }", property, { [mode[flow]]: 15 }, "15px");
            }
        });

        suite.test(name, "cascades with the physical property of the same side, the later declaration winning", (runner) => {
            for (const mode of [MODES[0], MODES[3]]) {
                const physical = property + "-" + mode[flow];
                fixture.check(runner, mode, "a { " + name + ": 15px; " + physical + ": 25px }", property, { [mode[flow]]: 25 }, "physical later");
                fixture.check(runner, mode, "a { " + physical + ": 25px; " + name + ": 15px }", property, { [mode[flow]]: 15 }, "logical later");
            }
            fixture.check(runner, MODES[0], "a { " + name + ": 15px; " + name + ": -5 }", property, { [MODES[0][flow]]: 15 }, "invalid");
        });
    }

    for (const axis of ["block", "inline"]) {
        const name = property + "-" + axis;
        suite.test(name, "sets the start and end sides of the axis from one or two values", (runner) => {
            for (const mode of [MODES[0], MODES[1], MODES[2], MODES[6]]) {
                const start = mode[axis + "-start"];
                const end = mode[axis + "-end"];
                fixture.check(runner, mode, "a { " + name + ": 15px }", property, { [start]: 15, [end]: 15 }, "one value");
                fixture.check(runner, mode, "a { " + name + ": 15px 30px }", property, { [start]: 15, [end]: 30 }, "two values");
                fixture.check(runner, mode, "a { " + name + ": 15px; " + name + ": 1px 2px 3px }", property, { [start]: 15, [end]: 15 }, "three values");
            }
        });
    }
}

suite.test(["padding-block", "padding-inline", "padding-block-start", "padding-inline-end"], "rejects negative values", (runner) => {
    const css = "a { padding: 15px; padding-block: -5px; padding-inline: -5px; padding-block-start: -5px; padding-inline-end: -5px }";
    fixture.check(runner, MODES[0], css, "padding", { top: 15, right: 15, bottom: 15, left: 15 }, "negative");
});

suite.test(["margin-inline-start", "margin-inline-end", "margin-inline"],"auto margins center a box in its inline axis", (runner) => {
    for (const css of ["margin-inline: auto", "margin-inline-start: auto; margin-inline-end: auto"]) {
        const page = runner.render({
            xml: "<r><a/></r>", css: "a { display: block; width: 100px; height: 20px; background: " + RED + "; " + css + " }"
        }).page();
        Expect.near(page.box(RED).x, 150, css);
    }
});

suite.test(["padding-block-start", "margin-block-start"], "percentages refer to the inline size of the containing block", (runner) => {
    const page = runner.render({
        xml: "<r><c><a><b/></a></c></r>",
        css: "c { display: block; position: absolute; left: 0; top: 0; writing-mode: vertical-lr; height: 200px; width: 300px } a { display: block;"
            + " background: " + RED + "; padding-block-start: 10%; margin-block-start: 5% } b { display: block; width: 20px; height: 20px; background: " + GREEN + " }"
    }).page();
    Expect.near(page.box(RED).x, 10, "margin");
    Expect.near(page.box(GREEN).x, 30, "padding");
});

for (const flow of FLOWS) {
    const width = "border-" + flow + "-width";
    suite.test(width, "maps to the border width of the physical side and cascades with it", (runner) => {
        const base = "a { border: 0 solid transparent } ";
        for (const mode of MODES) {
            fixture.check(runner, mode, base + "a { " + width + ": 15px }", "border", { [mode[flow]]: 15 }, "15px");
        }
        const mode = MODES[3];
        const physical = "border-" + mode[flow] + "-width";
        fixture.check(runner, mode, base + "a { " + width + ": 15px; " + physical + ": 25px }", "border", { [mode[flow]]: 25 }, "physical later");
        fixture.check(runner, mode, base + "a { " + physical + ": 25px; " + width + ": 15px }", "border", { [mode[flow]]: 15 }, "logical later");
        fixture.check(runner, mode, base + "a { " + width + ": 15px; " + width + ": -5px }", "border", { [mode[flow]]: 15 }, "negative");
    });

    const style = "border-" + flow + "-style";
    suite.test(style, "maps to the border style of the physical side and cascades with it", (runner) => {
        const base = "a { border: 15px none transparent } ";
        for (const mode of MODES) {
            fixture.check(runner, mode, base + "a { " + style + ": solid }", "border", { [mode[flow]]: 15 }, "solid");
        }
        const mode = MODES[1];
        const physical = "border-" + mode[flow] + "-style";
        fixture.check(runner, mode, base + "a { " + style + ": solid; " + physical + ": none }", "border", {}, "physical later");
        fixture.check(runner, mode, base + "a { " + physical + ": none; " + style + ": solid }", "border", { [mode[flow]]: 15 }, "logical later");
    });

    const color = "border-" + flow + "-color";
    suite.test(color, "maps to the border color of the physical side and cascades with it", (runner) => {
        for (const mode of MODES) {
            fixture.colors(runner, mode, "a { " + color + ": " + RED + " }", { [mode[flow]]: RED }, "red");
        }
        const mode = MODES[2];
        const physical = "border-" + mode[flow] + "-color";
        fixture.colors(runner, mode, "a { " + color + ": " + RED + "; " + physical + ": " + BLUE + " }", { [mode[flow]]: BLUE }, "physical later");
        fixture.colors(runner, mode, "a { " + physical + ": " + BLUE + "; " + color + ": " + RED + " }", { [mode[flow]]: RED }, "logical later");
    });

    const border = "border-" + flow;
    suite.test(border, "sets width, style and color of one side, omitted values taking their initial values", (runner) => {
        for (const mode of MODES) {
            fixture.check(runner, mode, "a { border: 0 none transparent } a { " + border + ": 15px solid transparent }", "border",
                { [mode[flow]]: 15 }, "all values");
            fixture.check(runner, mode, "a { border: 0 none transparent } a { " + border + ": solid transparent }", "border", { [mode[flow]]: 3 },
                "medium width");
            fixture.colors(runner, mode, "a { " + border + ": 10px solid }", { [mode[flow]]: GREEN }, "currentcolor");
            fixture.colors(runner, mode, "a { " + border + ": " + RED + " 10px solid }", { [mode[flow]]: RED }, "any order");
        }
        fixture.check(runner, MODES[0], "a { border: 0 none transparent } a { " + border + ": 15px solid transparent; " + border + ": 5px 5px }",
            "border", { [MODES[0][flow]]: 15 }, "invalid");
    });
}

for (const axis of ["block", "inline"]) {
    const whole = "border-" + axis;
    suite.test([whole + "-width", whole + "-style", whole + "-color"], "one or two values for the start and end sides", (runner) => {
        for (const mode of [MODES[0], MODES[1], MODES[2], MODES[6]]) {
            const start = mode[axis + "-start"];
            const end = mode[axis + "-end"];
            const widths = "a { border: 0 solid transparent } a { " + whole + "-width: ";
            fixture.check(runner, mode, widths + "15px }", "border", { [start]: 15, [end]: 15 }, "one width");
            fixture.check(runner, mode, widths + "15px 30px }", "border", { [start]: 15, [end]: 30 }, "two widths");
            const styles = "a { border: 15px none transparent } a { " + whole + "-style: ";
            fixture.check(runner, mode, styles + "solid }", "border", { [start]: 15, [end]: 15 }, "one style");
            fixture.check(runner, mode, styles + "none solid }", "border", { [end]: 15 }, "two styles");
            fixture.colors(runner, mode, "a { " + whole + "-color: " + RED + " }", { [start]: RED, [end]: RED }, "one color");
            fixture.colors(runner, mode, "a { " + whole + "-color: " + RED + " " + BLUE + " }", { [start]: RED, [end]: BLUE }, "two colors");
        }
        fixture.colors(runner, MODES[0], "a { " + whole + "-color: " + RED + " " + RED + " " + RED + " }", {}, "three colors");
    });

    suite.test(whole, "sets both sides of the axis to the same border", (runner) => {
        for (const mode of [MODES[0], MODES[3], MODES[5]]) {
            const start = mode[axis + "-start"];
            const end = mode[axis + "-end"];
            fixture.check(runner, mode, "a { border: 0 none transparent } a { " + whole + ": 15px solid transparent }", "border",
                { [start]: 15, [end]: 15 }, "width");
            fixture.colors(runner, mode, "a { " + whole + ": 10px solid " + RED + " }", { [start]: RED, [end]: RED }, "color");
        }
        fixture.colors(runner, MODES[0], "a { " + whole + ": 10px solid " + RED + " " + BLUE + " }", {}, "two colors are invalid");
    });
}

for (const block of ["start", "end"]) {
    for (const inline of ["start", "end"]) {
        const name = "border-" + block + "-" + inline + "-radius";
        suite.test(name, "rounds the corner named by the block side then the inline side", (runner) => {
            for (const mode of MODES) {
                const sides = [mode["block-" + block], mode["inline-" + inline]];
                const vertical = sides.find((side) => side === "top" || side === "bottom");
                const horizontal = sides.find((side) => side === "left" || side === "right");
                assert.deepEqual(fixture.rounded(runner, mode, "a { " + name + ": 30px }"), [vertical + " " + horizontal], mode.name);
            }
            assert.deepEqual(fixture.rounded(runner, MODES[0], "a { " + name + ": 30px; " + name + ": -1px }").length, 1, "negative");
        });
    }
}

suite.test("border-start-start-radius", "takes two radii and cascades with the physical corner", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>", css: "a { display: block; width: 80px; height: 80px; background: " + RED + "; border-start-start-radius: 60px 10px }"
    }).page();
    Expect.color(page.colorAt(5, 1.5), "#ffffff", "outside the flat ellipse");
    Expect.color(page.colorAt(1, 30), RED, "below the vertical radius");
    const mode = MODES[0];
    assert.deepEqual(fixture.rounded(runner, mode, "a { border-start-start-radius: 30px; border-top-left-radius: 0 }"), [], "physical later");
    assert.deepEqual(fixture.rounded(runner, mode, "a { border-top-left-radius: 0; border-start-start-radius: 30px }"), ["top left"], "logical later");
});

suite.test(["inline-size", "block-size"], "map to width or height according to the writing mode", (runner) => {
    for (const mode of MODES) {
        const vertical = mode["block-start"] === "left" || mode["block-start"] === "right";
        assert.deepEqual(fixture.size(runner, mode, "a { inline-size: 100px; block-size: 50px }"), vertical ? [50, 100] : [100, 50], mode.name);
        assert.deepEqual(fixture.size(runner, mode, "a { inline-size: 50%; block-size: 10% }"), vertical ? [40, 300] : [200, 60],
            mode.name + " percentages");
    }
    const mode = MODES[0];
    const sized = "a { width: 10px; height: 10px; ";
    assert.deepEqual(fixture.size(runner, mode, sized + "inline-size: 100px; block-size: 50px }"), [100, 50], "logical later");
    assert.deepEqual(fixture.size(runner, mode, "a { inline-size: 100px; block-size: 50px; width: 10px; height: 10px }"), [10, 10], "physical later");
    assert.deepEqual(fixture.size(runner, mode, sized + "inline-size: -1px; block-size: -1px }"), [10, 10], "negative");
});

suite.test(["min-inline-size", "min-block-size", "max-inline-size", "max-block-size"], "limit the dimension of their axis", (runner) => {
    for (const mode of MODES) {
        const vertical = mode["block-start"] === "left" || mode["block-start"] === "right";
        assert.deepEqual(fixture.size(runner, mode, "a { width: 10px; height: 10px; min-inline-size: 100px; min-block-size: 50px }"),
            vertical ? [50, 100] : [100, 50], mode.name + " min");
        assert.deepEqual(fixture.size(runner, mode, "a { width: 200px; height: 200px; max-inline-size: 100px; max-block-size: 50px }"),
            vertical ? [50, 100] : [100, 50], mode.name + " max");
    }
    const mode = MODES[0];
    assert.deepEqual(fixture.size(runner, mode, "a { width: 10px; height: 10px; min-inline-size: 100px; min-width: 20px }"), [20, 10],
        "physical minimum later");
    assert.deepEqual(fixture.size(runner, mode, "a { width: 200px; height: 10px; max-width: 20px; max-inline-size: 100px }"), [100, 10],
        "logical maximum later");
    assert.deepEqual(fixture.size(runner, mode, "a { width: 200px; height: 10px; max-inline-size: 100px; max-inline-size: -1px }"), [100, 10],
        "negative");
});

for (const flow of FLOWS) {
    const name = "inset-" + flow;
    suite.test(name, "offsets a positioned box from the physical side given by its own writing mode", (runner) => {
        const places = { top: [0, 15], right: [165, 0], bottom: [0, 165], left: [15, 0] };
        const size = "b { width: 20px; height: 20px } ";
        for (const mode of MODES) {
            assert.deepEqual(fixture.offset(runner, mode, size + "b { " + name + ": 15px }").slice(0, 2), places[mode[flow]], mode.name);
        }
        const mode = MODES[3];
        const side = mode[flow];
        assert.deepEqual(fixture.offset(runner, mode, size + "b { " + name + ": 40px; " + side + ": 15px }").slice(0, 2), places[side],
            "physical later");
        assert.deepEqual(fixture.offset(runner, mode, size + "b { " + side + ": 40px; " + name + ": 15px }").slice(0, 2), places[side],
            "logical later");
    });
}

suite.test(["inset-block", "inset-inline"], "one or two values for the start and end offsets", (runner) => {
    for (const mode of MODES) {
        for (const axis of ["block", "inline"]) {
            for (const [value, start, end] of [["10px", 10, 10], ["10px 30px", 10, 30]]) {
                const sides = { top: 0, right: 0, bottom: 0, left: 0, [mode[axis + "-start"]]: start, [mode[axis + "-end"]]: end };
                assert.deepEqual(fixture.offset(runner, mode, "b { inset: 0; inset-" + axis + ": " + value + " }"),
                    [sides.left, sides.top, 200 - sides.left - sides.right, 200 - sides.top - sides.bottom], mode.name + " " + axis + " " + value);
            }
        }
    }
    assert.deepEqual(fixture.offset(runner, MODES[0], "b { inset: 0; inset-block: 1px 2px 3px; inset-inline: 1px 2px 3px }"), [0, 0, 200, 200],
        "three values");
});

suite.test("inset", "takes one to four values as margin does", (runner) => {
    const mode = MODES[3];
    for (const [value, expected] of [["10px", [10, 10, 180, 180]], ["10px 20px", [20, 10, 160, 180]], ["10px 20px 30px", [20, 10, 160, 160]],
        ["10px 20px 30px 40px", [40, 10, 140, 160]], ["10%", [20, 20, 160, 160]]]) {
        assert.deepEqual(fixture.offset(runner, mode, "b { inset: " + value + " }"), expected, value);
    }
    assert.deepEqual(fixture.offset(runner, mode, "b { inset: 10px; inset: 1px 2px 3px 4px 5px }"), [10, 10, 180, 180], "five values");
});

suite.test(["inset-inline-start", "inset-block-start"], "move relatively positioned boxes and leave static boxes", (runner) => {
    const css = "b { position: relative; width: 20px; height: 20px; inset-inline-start: 15px; inset-block-start: 5px }";
    assert.deepEqual(fixture.offset(runner, MODES[0], css), [15, 5, 20, 20], "ltr");
    assert.deepEqual(fixture.offset(runner, MODES[1], css), [-15, 5, 20, 20], "the box's own direction");
    assert.deepEqual(fixture.offset(runner, MODES[0], css + " b { position: static }"), [0, 0, 20, 20], "static");
});

suite.test(["margin", "padding", "border-width", "border-style"], "the logical keyword assigns the values to the flow-relative sides", (runner) => {
    const lists = [["10px", [10, 10, 10, 10]], ["10px 20px", [10, 20, 10, 20]], ["10px 20px 30px", [10, 20, 30, 20]],
        ["10px 20px 30px 40px", [10, 20, 30, 40]]];
    for (const mode of MODES) {
        for (const [value, values] of lists) {
            const expected = fixture.physical(mode, values);
            fixture.check(runner, mode, "a { margin: logical " + value + " }", "margin", expected, "margin " + value);
            fixture.check(runner, mode, "a { padding: logical " + value + " }", "padding", expected, "padding " + value);
            fixture.check(runner, mode, "a { border: 0 solid transparent } a { border-width: logical " + value + " }", "border", expected,
                "border-width " + value);
        }
        fixture.check(runner, mode, "a { border: 15px none transparent } a { border-style: logical solid none none }", "border",
            fixture.physical(mode, [15, 0, 0, 0]), "border-style");
    }
});

suite.test(["border-color", "inset"], "the logical keyword maps colors and offsets to the flow-relative sides", (runner) => {
    for (const mode of MODES) {
        fixture.colors(runner, mode, "a { border-color: logical " + RED + " " + GREEN + " " + BLUE + " " + BLACK + " }",
            fixture.physical(mode, [RED, GREEN, BLUE, BLACK]), "border-color");
        const sides = fixture.physical(mode, [10, 20, 30, 40]);
        assert.deepEqual(fixture.offset(runner, mode, "b { inset: logical 10px 20px 30px 40px }"),
            [sides.left, sides.top, 200 - sides.left - sides.right, 200 - sides.top - sides.bottom], mode.name + " inset");
    }
});

suite.test(["margin-inline-start", "margin-inline-end"], "cascade with margin-left as in the specification example", (runner) => {
    const css = "a { margin-inline-start: 1px; margin-left: 2px; margin-inline-end: 3px }";
    fixture.check(runner, MODES[0], css, "margin", { left: 2, right: 3 }, "ltr");
    fixture.check(runner, MODES[1], css, "margin", { left: 3, right: 1 }, "rtl");
});

suite.test("margin-inline-start", "is mapped with the element's own writing mode, direction and text orientation", (runner) => {
    fixture.check(runner, MODES[0], "a { writing-mode: vertical-rl; margin-inline-start: 15px }", "margin", { top: 15 }, "own writing mode");
    fixture.check(runner, MODES[0], "a { direction: rtl; margin-inline-start: 15px }", "margin", { right: 15 }, "own direction");
    const upright = { name: "upright", css: "writing-mode: vertical-rl; direction: rtl; text-orientation: upright" };
    fixture.check(runner, upright, "a { margin-inline-start: 15px }", "margin", { top: 15 }, "upright text is used as ltr");
});

suite.test(["margin-inline-start", "margin-left"], "the CSS-wide keywords apply to the shared value", (runner) => {
    for (const keyword of ["initial", "unset", "revert"]) {
        fixture.check(runner, MODES[0], "a { margin-left: 25px; margin-inline-start: " + keyword + " }", "margin", {}, keyword);
    }
});

suite.test(["padding-inline-start", "all"], "flow-relative properties inherit from their namesake and all sets the physical longhands last",
    (runner) => {
        const render = (css) => runner.render({
            xml: "<r><c><a><b/></a></c></r>",
            css: "c { display: block; padding-left: 10px; padding-right: 30px } " + css + " b { display: block; width: 20px; height: 20px;"
                + " background: " + GREEN + " }"
        }).page();
        const own = " position: absolute; left: 100px; top: 100px; direction: rtl; background: " + RED + " }";
        for (const [css, left, right, message] of [
            ["a { display: block; padding-inline-start: inherit;" + own, 0, 10, "the parent's inline start"],
            ["a { display: block; padding-left: inherit;" + own, 10, 0, "the physical value"],
            ["a { all: inherit; display: block;" + own, 10, 30, "all"]]) {
            const page = render(css);
            const gaps = fixture.gaps(page.box(RED), page.box(GREEN));
            Expect.near(gaps.left, left, message + " left");
            Expect.near(gaps.right, right, message + " right");
        }
    });

suite.test("float", "inline-start and inline-end follow the writing mode of the containing block", (runner) => {
    const place = (container, value) => {
        const box = runner.render({
            xml: "<r><c><a/></c></r>",
            css: "c { display: block; position: absolute; left: 0; top: 0; width: 200px; height: 200px; " + container + " } a { float: " + value
                + "; direction: ltr; width: 20px; height: 20px; background: " + RED + " }"
        }).page().box(RED);
        return [Math.round(box.x), Math.round(box.y)];
    };
    assert.deepEqual(place("direction: ltr", "inline-start"), [0, 0], "ltr start");
    assert.deepEqual(place("direction: ltr", "inline-end"), [180, 0], "ltr end");
    assert.deepEqual(place("direction: rtl", "inline-start"), [180, 0], "rtl start");
    assert.deepEqual(place("direction: rtl", "inline-end"), [0, 0], "rtl end");
    assert.deepEqual(place("writing-mode: vertical-lr", "inline-start"), [0, 0], "vertical start");
    assert.deepEqual(place("writing-mode: vertical-lr", "inline-end"), [0, 180], "vertical end");
    assert.deepEqual(place("writing-mode: vertical-lr; direction: rtl", "inline-start"), [0, 180], "vertical rtl start");
});

suite.test("clear", "inline-start and inline-end follow the writing mode of the containing block", (runner) => {
    const top = (direction, value) => runner.render({
        xml: "<r><c><a/><b/><d/></c></r>",
        css: "c { display: block; width: 200px; direction: " + direction + " } a { float: left; width: 20px; height: 40px }"
            + " b { float: right; width: 20px; height: 60px } d { display: block; height: 10px; direction: ltr; background: " + BLUE + "; clear: "
            + value + " }"
    }).page().box(BLUE).y;
    Expect.near(top("ltr", "inline-start"), 40, "ltr start");
    Expect.near(top("ltr", "inline-end"), 60, "ltr end");
    Expect.near(top("rtl", "inline-start"), 60, "rtl start");
    Expect.near(top("rtl", "inline-end"), 40, "rtl end");
});

suite.test("caption-side", "top and bottom are the block-start and block-end sides of the table", (runner) => {
    for (const mode of [MODES[0], MODES[2], MODES[4]]) {
        for (const [value, side] of [["top", "block-start"], ["bottom", "block-end"]]) {
            const page = runner.render({
                xml: "<r><t><k>ab</k><w><d>cd</d></w></t></r>",
                css: "t { display: table; " + mode.css + " } w { display: table-row } d { display: table-cell; background: " + BLUE + " }"
                    + " k { display: table-caption; caption-side: " + value + "; background: " + RED + " }"
            }).page();
            const caption = page.box(RED);
            const cell = page.box(BLUE);
            const before = { top: caption.y < cell.y, left: caption.x < cell.x, right: caption.x > cell.x, bottom: caption.y > cell.y };
            assert.equal(before[mode[side]], true, mode.name + " " + value);
        }
    }
});

suite.test("text-align", "start and end are the line edges given by the direction", (runner) => {
    for (const [direction, value, x] of [["ltr", "start", 0], ["ltr", "end", 188], ["rtl", "start", 188], ["rtl", "end", 0]]) {
        const page = runner.render({
            xml: "<r><a>x</a></r>", css: "a { display: block; width: 200px; direction: " + direction + "; text-align: " + value + " }"
        }).page();
        Expect.near(page.find("x").x, x, direction + " " + value);
    }
});

suite.test(["page-break-before", "page-break-after"], "recto and verso are the first and second side of a spread", (runner) => {
    for (const [direction, first, second] of [["ltr", "right", "left"], ["rtl", "left", "right"]]) {
        for (const [css, number, side] of [["b { page-break-before: recto }", 3, first], ["a { page-break-after: recto }", 3, first],
            ["b { page-break-before: verso }", 2, second], ["a { page-break-after: verso }", 2, second]]) {
            const rendered = runner.render({
                xml: "<r><a/><b/></r>",
                css: "@page :" + side + " { background: " + BLUE + " } r { direction: " + direction + " } a, b { display: block; height: 20px }"
                    + " b { background: " + RED + " } " + css
            });
            assert.equal(rendered.count, number, direction + " " + css);
            assert.equal(rendered.page(number).has(RED), true, direction + " place " + css);
            assert.equal(rendered.page(number).has(BLUE), true, direction + " side " + css);
        }
    }
});

suite.test("@page", ":recto and :verso select pages with the specificity of :left and :right", (runner) => {
    const render = (direction, rules) => runner.render({
        xml: "<r><a/><b/></r>",
        css: rules + " r { direction: " + direction + " } a, b { display: block; height: 20px } b { page-break-before: always }"
    });
    const recto = "@page :recto { background: " + RED + " } ";
    const verso = "@page :verso { background: " + BLUE + " } ";
    for (const [direction, first, second] of [["ltr", ":right", ":left"], ["rtl", ":left", ":right"]]) {
        const plain = render(direction, recto + verso + "@page { background: " + GREEN + " }");
        assert.equal(plain.page(1).has(RED), true, direction + " recto");
        assert.equal(plain.page(2).has(BLUE), true, direction + " verso");
        const physical = "@page " + first + " { background: " + GREEN + " } ";
        assert.equal(render(direction, recto + physical).page(1).has(GREEN), true, direction + " later physical selector");
        assert.equal(render(direction, physical + recto).page(1).has(RED), true, direction + " later recto");
        const other = "@page " + second + " { background: " + GREEN + " } ";
        assert.equal(render(direction, verso + other).page(2).has(GREEN), true, direction + " later selector on verso");
        assert.equal(render(direction, other + verso).page(2).has(BLUE), true, direction + " later verso");
    }
});
