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
import { INK, Shape } from "../support/Shape.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const STRIPES = "linear-gradient(to right, red 50%, blue 50%)";
const UNDERLINED = "font-size: 40px; line-height: 60px; color: black; text-decoration-line: underline; text-decoration-thickness: 20px;"
    + " text-underline-offset: 6px; ";
const MARKED = "font-size: 40px; line-height: 80px; color: black; text-emphasis: filled circle; ";

class Decorations extends Shape {
    underline(runner, css, outer = "") {
        return this.text(runner, UNDERLINED + css, "MMMM", outer);
    }

    area(runner, extra = "") {
        // The rectangle of the underline is taken from a rendering that paints it in one plain color.
        return this.underline(runner, extra + "text-decoration-fill-color: blue").box("#0000ff");
    }

    across(page, box, positions) {
        return positions.map((x) => {
            const color = page.colorAt(box.x0 + x, (box.y0 + box.y1) / 2);
            return color[0] > 0.5 && color[1] < 0.5 ? "red" : color[2] > 0.5 && color[1] < 0.5 ? "blue" : color[1] < 0.5 ? "black" : "white";
        });
    }

    marked(runner, css, outer = "") {
        return this.text(runner, MARKED + css, "MMMM", outer);
    }

    marks(page) {
        return page.of("glyph").filter((glyph) => glyph.text !== "M" && glyph.mode !== 3);
    }

    markColors(page, part = "color") {
        const marks = this.marks(page);
        assert.equal(marks.length, 4, "one mark for each character");
        return marks.map((mark) => {
            const x = (mark.box.x0 + mark.box.x1) / 2;
            const y = (mark.box.y0 + mark.box.y1) / 2;
            const color = mark.mode === 7 ? page.colorAt(x, y) : page.colorOf({ kind: "fill", color: mark[part] }, x, y);
            if (color === undefined) {
                return "white";
            }
            const found = Object.keys(INK).find((name) => page.matches({ rgb: color }, INK[name]));
            return found ?? "other";
        });
    }

    markStroke(runner, css) {
        const stroke = this.stroke(this.marked(runner, "text-emphasis-stroke-color: red; " + css), "red");
        assert.ok(stroke !== undefined, "the marks are stroked for " + css);
        return stroke;
    }

    signature(page) {
        return JSON.stringify(page.records.map((record) => [record.kind, record.mode, record.lineWidth, record.clips.length, record.dash, record.cap,
            record.join, record.segments]));
    }

    edge(page, box) {
        return Array.from({ length: 40 }, (unused, i) => page.matches({ rgb: page.colorAt(box.x0 + 2.4 * i + 1, box.y0 - 1) }, INK.red));
    }
}

const suite = new SpecSuite("fill-stroke-3-decorations");
const shape = new Decorations();
const SPREAD = [6, 30, 54, 78];
const ALTERNATE = ["red", "blue", "red", "blue"];
const TILES = "text-decoration-fill-image: " + STRIPES + "; text-decoration-fill-size: 48px 500px; ";
const MARK_TILES = "text-emphasis-fill-image: " + STRIPES + "; text-emphasis-fill-size: 48px 500px; ";

suite.test("text-decoration-fill-color", "colors decoration lines, matching the text initially", (runner) => {
    const own = shape.underline(runner, "text-decoration-fill-color: blue");
    assert.ok(own.has("#0000ff"), "own color");
    Expect.color(own.find("M").glyphs[0].color.rgb, "#000000", "text keeps its color");
    assert.ok(shape.underline(runner, "fill-color: green").has("#00ff00"), "match-text");
    assert.ok(!shape.underline(runner, "", "r { text-decoration-fill-color: red }").has("#ff0000"), "not inherited");
});

suite.test(["text-decoration-fill-color", "text-emphasis-fill-color"], "take the element's value with match-text",
        (runner) => {
    const line = shape.underline(runner, "fill-color: green; text-decoration-fill-color: match-text");
    assert.ok(line.has("#00ff00"), "decoration");
    const marks = shape.marked(runner, "fill-color: green; text-emphasis-fill-color: match-text",
        "r { text-emphasis-fill-color: red }");
    assert.deepEqual(shape.markColors(marks), ["green", "green", "green", "green"], "over an inherited value");
});

suite.test("text-decoration-fill-image", "paints the line with an image", (runner) => {
    const box = shape.area(runner);
    assert.deepEqual(shape.across(shape.underline(runner, TILES), box, SPREAD), ALTERNATE, "stripes");
    assert.deepEqual(shape.across(shape.underline(runner, "fill-image: " + STRIPES + "; fill-size: 48px 500px"), box, SPREAD), ALTERNATE, "match-text");
    assert.deepEqual(shape.across(shape.underline(runner, "", "r { " + TILES + "}"), box, SPREAD), ["black", "black", "black", "black"], "not inherited");
});

suite.test("text-decoration-fill-size", "scales the image", (runner) => {
    const box = shape.area(runner);
    const at = shape.underline(runner, "text-decoration-fill-image: " + STRIPES + "; text-decoration-fill-size: 96px 500px");
    assert.deepEqual(shape.across(at, box, SPREAD), ["red", "red", "blue", "blue"]);
});

suite.test("text-decoration-fill-position", "moves the image", (runner) => {
    const box = shape.area(runner);
    assert.deepEqual(shape.across(shape.underline(runner, TILES + "text-decoration-fill-position: 24px 0"), box, SPREAD), ["blue", "red", "blue", "red"]);
});

suite.test("text-decoration-fill-repeat", "tiles the image", (runner) => {
    const box = shape.area(runner);
    assert.deepEqual(shape.across(shape.underline(runner, TILES + "text-decoration-fill-repeat: no-repeat"), box, SPREAD),
        ["red", "blue", "white", "white"]);
});

suite.test("text-decoration-fill-origin", "chooses the positioning area", (runner) => {
    const box = shape.area(runner, "padding-left: 24px; ");
    const at = (value) => shape.across(shape.underline(runner, "padding-left: 24px; " + TILES + "text-decoration-fill-repeat: no-repeat;"
        + " text-decoration-fill-origin: " + value), box, SPREAD);
    assert.deepEqual(at("content-box"), ["red", "blue", "white", "white"], "content-box");
    assert.deepEqual(at("padding-box"), ["blue", "white", "white", "white"], "padding-box");
});

suite.test("text-decoration-fill", "sets the decoration fill longhands", (runner) => {
    assert.ok(shape.underline(runner, "text-decoration-fill: blue").has("#0000ff"), "color");
    const box = shape.area(runner);
    const image = shape.underline(runner, "text-decoration-fill: " + STRIPES + " 0 0 / 48px 500px");
    assert.deepEqual(shape.across(image, box, SPREAD), ALTERNATE, "image");
});

suite.test("text-decoration-fill-opacity", "sets the alpha of the line", (runner) => {
    const page = shape.underline(runner, "text-decoration-fill-color: blue; text-decoration-fill-opacity: 0.5");
    Expect.near(page.fills("#0000ff")[0].alpha, 0.5, "alpha", 0.005);
    Expect.near(page.find("M").glyphs[0].alpha, 1, "the text stays opaque", 0.005);
});

suite.test("text-decoration-fill-rule", "has no effect on a decoration line", (runner) => {
    const box = shape.area(runner);
    for (const value of ["nonzero", "evenodd", "match-text"]) {
        const page = shape.underline(runner, "text-decoration-fill-color: blue; text-decoration-fill-rule: " + value);
        Expect.near(page.box("#0000ff").width, box.width, value);
    }
});

suite.test("text-decoration-fill-break", "chooses how a broken line is filled", (runner) => {
    const at = (value) => {
        const page = runner.render({
            xml: "<r><a>aaaa bbbb</a></r>", css: "r { margin: 100px; width: 48px; line-height: 40px } a { color: black; text-decoration-line: underline;"
                + " text-decoration-thickness: 10px; text-underline-offset: 4px; text-decoration-fill-origin: content-box; text-decoration-fill-image: "
                + STRIPES + "; text-decoration-fill-break: " + value + " }"
        }).page();
        return page.lines().map((line) => [106, 142].map((x) => (page.colorAt(x, line.y + 9)[0] > 0.5 ? "red" : "blue")));
    };
    assert.deepEqual(at("clone"), [["red", "blue"], ["red", "blue"]], "clone");
    assert.deepEqual(at("slice"), [["red", "red"], ["blue", "blue"]], "slice");
    assert.deepEqual(at("bounding-box"), [["red", "blue"], ["red", "blue"]], "bounding-box");
});

suite.test(["text-decoration-stroke-color", "text-decoration-stroke-width"], "outline the line", (runner) => {
    const box = shape.area(runner);
    const page = shape.underline(runner, "text-decoration-stroke-color: red; text-decoration-stroke-width: 8px");
    const middle = (box.x0 + box.x1) / 2;
    Expect.color(page.colorAt(middle, box.y0 - 3), "#ff0000", "outside the line");
    Expect.color(page.colorAt(middle, box.y0 + 3), "#ff0000", "inside the line");
    Expect.color(page.colorAt(middle, box.y0 - 6), "#ffffff", "beyond the stroke");
    const inherited = shape.underline(runner, "", "r { text-decoration-stroke-color: red; text-decoration-stroke-width: 8px }");
    Expect.color(inherited.colorAt(middle, box.y0 - 3), "#ffffff", "not inherited");
    const matched = shape.underline(runner, "stroke-color: red; stroke-width: 8px");
    Expect.color(matched.colorAt(middle, box.y0 - 3), "#ff0000", "match-text");
});

suite.test("text-decoration-stroke", "sets the decoration stroke longhands", (runner) => {
    const box = shape.area(runner);
    const page = shape.underline(runner, "text-decoration-stroke: red; text-decoration-stroke-width: 8px");
    Expect.color(page.colorAt((box.x0 + box.x1) / 2, box.y0 - 3), "#ff0000", "color");
});

suite.test("text-decoration-stroke-align", "puts the stroke inside or outside the line", (runner) => {
    const box = shape.area(runner);
    const middle = (box.x0 + box.x1) / 2;
    const at = (value) => shape.underline(runner, "text-decoration-stroke: red; text-decoration-stroke-width: 6px; text-decoration-stroke-align: " + value);
    Expect.color(at("inset").colorAt(middle, box.y0 - 2), "#ffffff", "inset outside");
    Expect.color(at("inset").colorAt(middle, box.y0 + 4), "#ff0000", "inset inside");
    Expect.color(at("outset").colorAt(middle, box.y0 - 4), "#ff0000", "outset outside");
    Expect.color(at("outset").colorAt(middle, box.y0 + 2), "#000000", "outset inside");
});

suite.test("text-decoration-stroke-linejoin", "shapes the corners of the line", (runner) => {
    const box = shape.area(runner);
    const at = (value) => shape.underline(runner, "text-decoration-stroke: red; text-decoration-stroke-width: 8px; text-decoration-stroke-linejoin: " + value)
        .colorAt(box.x0 - 3.3, box.y0 - 3.3);
    Expect.color(at("miter"), "#ff0000", "miter");
    Expect.color(at("round"), "#ffffff", "round");
    Expect.color(at("bevel"), "#ffffff", "bevel");
});

suite.test("text-decoration-stroke-miterlimit", "limits the miter of the corners", (runner) => {
    const box = shape.area(runner);
    const at = (value) => shape.underline(runner, "text-decoration-stroke: red; text-decoration-stroke-width: 8px; text-decoration-stroke-miterlimit: "
        + value).colorAt(box.x0 - 3.3, box.y0 - 3.3);
    Expect.color(at("4"), "#ff0000", "within");
    Expect.color(at("1"), "#ffffff", "beyond");
});

suite.test(["text-decoration-stroke-dasharray", "text-decoration-stroke-dashoffset"], "dash the outline of the line", (runner) => {
    const box = shape.area(runner);
    const at = (css) => shape.edge(shape.underline(runner, "text-decoration-stroke: red; text-decoration-stroke-width: 4px; " + css), box);
    const solid = at("");
    const dashed = at("text-decoration-stroke-dasharray: 10px 10px");
    const shifted = at("text-decoration-stroke-dasharray: 10px 10px; text-decoration-stroke-dashoffset: 10px");
    assert.ok(solid.every(Boolean), "solid without dashes");
    assert.ok(dashed.some(Boolean) && !dashed.every(Boolean), "dashes and gaps");
    assert.ok(dashed.filter((value, i) => value !== shifted[i]).length > 20, "an offset of one dash swaps dashes and gaps");
});

suite.test("text-decoration-stroke-linecap", "shapes the ends of the dashes", (runner) => {
    const box = shape.area(runner);
    const at = (cap) => shape.edge(shape.underline(runner, "text-decoration-stroke: red; text-decoration-stroke-width: 6px;"
        + " text-decoration-stroke-dasharray: 8px 16px; text-decoration-stroke-linecap: " + cap), box).filter(Boolean).length;
    assert.ok(at("square") > at("butt"), "square caps lengthen the dashes");
    assert.ok(at("round") > at("butt"), "round caps lengthen the dashes");
});

suite.test("text-decoration-stroke-dash-corner", "paints a dash at the corners of the line", (runner) => {
    const box = shape.area(runner);
    const page = shape.underline(runner, "text-decoration-stroke: red; text-decoration-stroke-width: 4px; text-decoration-stroke-dasharray: 0 1000px;"
        + " text-decoration-stroke-dash-corner: 16px");
    Expect.color(page.colorAt(box.x0 + 4, box.y0 - 1), "#ff0000", "first corner");
    Expect.color(page.colorAt(box.x1 - 4, box.y0 - 1), "#ff0000", "second corner");
    Expect.color(page.colorAt((box.x0 + box.x1) / 2, box.y0 - 1), "#ffffff", "between corners");
});

suite.test("text-decoration-stroke-dash-justify", "fits whole patterns along the line", (runner) => {
    const box = shape.area(runner);
    const at = (value) => shape.edge(shape.underline(runner, "text-decoration-stroke: red; text-decoration-stroke-width: 4px;"
        + " text-decoration-stroke-dasharray: 30px 26px; text-decoration-stroke-dash-justify: " + value), box);
    assert.notDeepEqual(at("stretch dashes gaps"), at("none"), "stretch");
    assert.notDeepEqual(at("compress dashes gaps"), at("stretch dashes gaps"), "compress");
});

suite.test("text-decoration-stroke-opacity", "sets the alpha of the outline", (runner) => {
    const page = shape.underline(runner, "text-decoration-stroke: red; text-decoration-stroke-width: 8px; text-decoration-stroke-opacity: 0.5");
    const painted = page.records.filter((record) => (record.kind === "stroke" || record.kind === "fill") && page.matches(record.color, INK.red));
    assert.ok(painted.length > 0, "painted");
    Expect.near(painted[0].alpha, 0.5, "alpha", 0.005);
});

suite.test("text-decoration-stroke-image", "paints the outline with an image", (runner) => {
    const box = shape.area(runner);
    const page = shape.underline(runner, "text-decoration-stroke-width: 8px; text-decoration-stroke-image: " + STRIPES
        + "; text-decoration-stroke-size: 48px 500px");
    Expect.color(page.colorAt(box.x0 + 6, box.y0 - 3), "#ff0000", "first stripe");
    Expect.color(page.colorAt(box.x0 + 30, box.y0 - 3), "#0000ff", "second stripe");
});

suite.test(["text-decoration-stroke-size", "text-decoration-stroke-position", "text-decoration-stroke-repeat", "text-decoration-stroke-origin"],
    "size, place and tile the outline image", (runner) => {
        const box = shape.area(runner);
        const at = (css) => {
            const page = shape.underline(runner, "text-decoration-stroke-width: 8px; text-decoration-stroke-origin: content-box;"
                + " text-decoration-stroke-image: " + STRIPES + "; " + css);
            return shape.across(page, { x0: box.x0, y0: box.y0 - 6, y1: box.y0 }, SPREAD);
        };
        const size = "text-decoration-stroke-size: 48px 500px; ";
        assert.deepEqual(at("text-decoration-stroke-size: 96px 500px"), ["red", "red", "blue", "blue"], "size");
        assert.deepEqual(at(size + "text-decoration-stroke-position: 24px 0"), ["blue", "red", "blue", "red"], "position");
        assert.deepEqual(at(size + "text-decoration-stroke-repeat: no-repeat"), ["red", "blue", "white", "white"], "repeat");
        const padded = "padding-left: 24px; " + size + "text-decoration-stroke-repeat: no-repeat; text-decoration-stroke-origin: ";
        const inner = shape.area(runner, "padding-left: 24px; ");
        const origin = (value) => shape.across(shape.underline(runner, "text-decoration-stroke-width: 8px; text-decoration-stroke-image: " + STRIPES + "; "
            + padded + value), { x0: inner.x0, y0: inner.y0 - 6, y1: inner.y0 }, [6, 30]);
        assert.deepEqual(origin("content-box"), ["red", "blue"], "content-box origin");
        assert.deepEqual(origin("padding-box"), ["blue", "white"], "padding-box origin");
    });

suite.test("text-decoration-stroke-break", "chooses how the outline of a broken line is painted", (runner) => {
    const at = (value) => {
        const page = runner.render({
            xml: "<r><a>aaaa bbbb</a></r>", css: "r { margin: 100px; width: 48px; line-height: 40px } a { color: black; text-decoration-line: underline;"
                + " text-decoration-thickness: 10px; text-underline-offset: 4px; text-decoration-stroke-width: 4px;"
                + " text-decoration-stroke-origin: content-box; text-decoration-stroke-image: " + STRIPES + "; text-decoration-stroke-break: " + value + " }"
        }).page();
        const box = page.lines().map((line) => [106, 142].map((x) => {
            const found = Array.from({ length: 12 }, (unused, i) => page.colorAt(x, line.y + i)).find((color) => color[1] < 0.5 && color[0] !== color[2]);
            return found === undefined ? "white" : found[0] > found[2] ? "red" : "blue";
        }));
        return box;
    };
    assert.deepEqual(at("clone"), [["red", "blue"], ["red", "blue"]], "clone");
    assert.deepEqual(at("slice"), [["red", "red"], ["blue", "blue"]], "slice");
});

suite.test("text-emphasis-fill-color", "colors emphasis marks, matching the text initially", (runner) => {
    const own = shape.marked(runner, "text-emphasis-fill-color: blue");
    assert.deepEqual(shape.markColors(own), ["blue", "blue", "blue", "blue"], "own color");
    Expect.color(own.find("M").glyphs[0].color.rgb, "#000000", "text keeps its color");
    assert.deepEqual(shape.markColors(shape.marked(runner, "fill-color: green")), ["green", "green", "green", "green"], "match-text");
    assert.deepEqual(shape.markColors(shape.marked(runner, "", "r { text-emphasis-fill-color: red }")), ["red", "red", "red", "red"], "inherited");
});

suite.test("text-emphasis-fill-image", "paints the marks with an image", (runner) => {
    assert.deepEqual(shape.markColors(shape.marked(runner, MARK_TILES)), ALTERNATE);
});

suite.test("text-emphasis-fill-size", "scales the image", (runner) => {
    const page = shape.marked(runner, "text-emphasis-fill-image: " + STRIPES + "; text-emphasis-fill-size: 96px 500px");
    assert.deepEqual(shape.markColors(page), ["red", "red", "blue", "blue"]);
});

suite.test("text-emphasis-fill-position", "moves the image", (runner) => {
    assert.deepEqual(shape.markColors(shape.marked(runner, MARK_TILES + "text-emphasis-fill-position: 24px 0")), ["blue", "red", "blue", "red"]);
});

suite.test("text-emphasis-fill-repeat", "tiles the image", (runner) => {
    assert.deepEqual(shape.markColors(shape.marked(runner, MARK_TILES + "text-emphasis-fill-repeat: no-repeat")), ["red", "blue", "white", "white"]);
});

suite.test("text-emphasis-fill-origin", "chooses the positioning area", (runner) => {
    const at = (value) => shape.markColors(shape.marked(runner, "padding-left: 24px; " + MARK_TILES + "text-emphasis-fill-repeat: no-repeat;"
        + " text-emphasis-fill-origin: " + value));
    assert.deepEqual(at("content-box"), ["red", "blue", "white", "white"], "content-box");
    assert.deepEqual(at("padding-box"), ["blue", "white", "white", "white"], "padding-box");
});

suite.test("text-emphasis-fill", "sets the emphasis fill longhands", (runner) => {
    assert.deepEqual(shape.markColors(shape.marked(runner, "text-emphasis-fill: blue")), ["blue", "blue", "blue", "blue"], "color");
    assert.deepEqual(shape.markColors(shape.marked(runner, "text-emphasis-fill: " + STRIPES + " 0 0 / 48px 500px")), ALTERNATE, "image");
});

suite.test("text-emphasis-fill-opacity", "sets the alpha of the marks", (runner) => {
    const page = shape.marked(runner, "text-emphasis-fill-opacity: 0.5");
    Expect.near(shape.marks(page)[0].alpha, 0.5, "mark", 0.005);
    Expect.near(page.find("M").glyphs[0].alpha, 1, "text", 0.005);
});

suite.test("text-emphasis-fill-rule", "has no effect on marks made of glyphs", (runner) => {
    for (const value of ["nonzero", "evenodd", "match-text"]) {
        const page = shape.marked(runner, "text-emphasis-fill-color: blue; text-emphasis-fill-rule: " + value);
        assert.deepEqual(shape.markColors(page), ["blue", "blue", "blue", "blue"], value);
    }
});

suite.test("text-emphasis-fill-break", "keeps every mark painted for each value", (runner) => {
    for (const value of ["bounding-box", "slice", "clone"]) {
        const page = shape.marked(runner, "text-emphasis-fill-color: blue; text-emphasis-fill-break: " + value);
        assert.deepEqual(shape.markColors(page), ["blue", "blue", "blue", "blue"], value);
    }
});

suite.test(["text-emphasis-stroke-color", "text-emphasis-stroke-width", "text-emphasis-stroke"], "outline the marks", (runner) => {
    Expect.near(shape.markStroke(runner, "text-emphasis-stroke-width: 3px").width, 3, "width");
    const short = shape.stroke(shape.marked(runner, "text-emphasis-stroke: red; text-emphasis-stroke-width: 2px"), "red");
    Expect.near(short.width, 2, "shorthand");
    const matched = shape.stroke(shape.marked(runner, "stroke-color: green; stroke-width: 2px"), "green");
    assert.ok(matched !== undefined, "match-text");
    assert.equal(shape.stroke(shape.marked(runner, ""), "red"), undefined, "no outline initially");
});

suite.test("text-emphasis-stroke-linecap", "sets the cap of the outline", (runner) => {
    for (const [value, cap] of [["butt", 0], ["round", 1], ["square", 2]]) {
        assert.equal(shape.markStroke(runner, "text-emphasis-stroke-width: 2px; text-emphasis-stroke-linecap: " + value).cap, cap, value);
    }
});

suite.test("text-emphasis-stroke-linejoin", "sets the join of the outline", (runner) => {
    for (const [value, join] of [["miter", 0], ["round", 1], ["bevel", 2]]) {
        assert.equal(shape.markStroke(runner, "text-emphasis-stroke-width: 2px; text-emphasis-stroke-linejoin: " + value).join, join, value);
    }
});

suite.test("text-emphasis-stroke-miterlimit", "limits the miter of the outline", (runner) => {
    const at = (value) => shape.signature(shape.marked(runner, "text-emphasis-stroke: red; text-emphasis-stroke-width: 2px;"
        + " text-emphasis-stroke-miterlimit: " + value));
    assert.equal(at("4"), shape.signature(shape.marked(runner, "text-emphasis-stroke: red; text-emphasis-stroke-width: 2px")), "initial 4");
    assert.equal(at("0.5"), at("4"), "below one is invalid");
});

suite.test("text-emphasis-stroke-dasharray", "dashes the outline", (runner) => {
    const at = (value) => shape.signature(shape.marked(runner, "text-emphasis-stroke: red; text-emphasis-stroke-width: 2px;"
        + " text-emphasis-stroke-dasharray: " + value));
    assert.notEqual(at("3px 3px"), at("none"), "dashes");
});

suite.test(["text-emphasis-stroke-dashoffset", "text-emphasis-stroke-dash-corner", "text-emphasis-stroke-dash-justify", "text-emphasis-stroke-align"],
    "change how the outline is laid around the marks", (runner) => {
        const base = "text-emphasis-stroke: red; text-emphasis-stroke-width: 2px; text-emphasis-stroke-dasharray: 7px 5px; ";
        const at = (css) => shape.signature(shape.marked(runner, base + css));
        const plain = at("");
        assert.notEqual(at("text-emphasis-stroke-dashoffset: 6px"), plain, "dashoffset");
        assert.notEqual(at("text-emphasis-stroke-dash-corner: 4px"), plain, "dash-corner");
        assert.notEqual(at("text-emphasis-stroke-dash-justify: stretch dashes gaps"), plain, "dash-justify");
        assert.notEqual(at("text-emphasis-stroke-align: outset"), plain, "align outset");
        assert.notEqual(at("text-emphasis-stroke-align: inset"), at("text-emphasis-stroke-align: outset"), "align inset");
    });

suite.test("text-emphasis-stroke-opacity", "sets the alpha of the outline", (runner) => {
    const page = shape.marked(runner, "text-emphasis-stroke: red; text-emphasis-stroke-width: 2px; text-emphasis-stroke-opacity: 0.5");
    const stroked = shape.marks(page).find((mark) => page.matches(mark.stroke, INK.red));
    assert.ok(stroked !== undefined, "stroked");
    Expect.near(stroked.strokeAlpha, 0.5, "alpha", 0.005);
});

suite.test(["text-emphasis-stroke-image", "text-emphasis-stroke-size", "text-emphasis-stroke-position", "text-emphasis-stroke-repeat",
    "text-emphasis-stroke-origin"], "paint, size, place and tile the outline image", (runner) => {
    const base = "text-emphasis-stroke-width: 2px; text-emphasis-stroke-origin: content-box; text-emphasis-stroke-image: " + STRIPES + "; ";
    const at = (css) => shape.markColors(shape.marked(runner, base + css), "stroke");
    const size = "text-emphasis-stroke-size: 48px 500px; ";
    assert.deepEqual(at(size), ALTERNATE, "image");
    assert.deepEqual(at("text-emphasis-stroke-size: 96px 500px"), ["red", "red", "blue", "blue"], "size");
    assert.deepEqual(at(size + "text-emphasis-stroke-position: 24px 0"), ["blue", "red", "blue", "red"], "position");
    assert.deepEqual(at(size + "text-emphasis-stroke-repeat: no-repeat"), ["red", "blue", "white", "white"], "repeat");
    const padded = "padding-left: 24px; " + size + "text-emphasis-stroke-repeat: no-repeat; text-emphasis-stroke-origin: ";
    assert.deepEqual(at(padded + "padding-box"), ["blue", "white", "white", "white"], "origin");
});

suite.test("text-emphasis-stroke-break", "keeps every mark stroked for each value", (runner) => {
    for (const value of ["bounding-box", "slice", "clone"]) {
        Expect.near(shape.markStroke(runner, "text-emphasis-stroke-width: 2px; text-emphasis-stroke-break: " + value).width, 2, value);
    }
});
