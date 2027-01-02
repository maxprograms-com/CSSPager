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
const BLUE = "#0000ff";
const WHITE = "#ffffff";
const NS = "xmlns=\"http://www.w3.org/2000/svg\"";
const CM = 96 / 2.54;

class Coords {
    page(runner, body, root = "width=\"300\" height=\"200\"", css = "") {
        const xml = "<r><svg " + NS + " " + root + ">" + body + "</svg></r>";
        return runner.render({ xml, css: "svg { display: block } @page { size: 500px 600px } " + css }).page();
    }

    box(page, expected, message = "box", color = RED) {
        const actual = page.box(color);
        assert.ok(actual, message + " is painted");
        Expect.box(actual, expected, message, 0.5);
    }

    samples(page, list, message = "color") {
        for (const [x, y, color] of list) {
            Expect.color(page.colorAt(x, y), color, message + " at " + x + "," + y);
        }
    }

    rect(x, y, width, height, attributes = "") {
        return "<rect x=\"" + x + "\" y=\"" + y + "\" width=\"" + width + "\" height=\"" + height + "\" fill=\"red\" "
            + attributes + "/>";
    }

    offset(align, free) {
        return align === "Min" ? 0 : align === "Mid" ? free / 2 : free;
    }

    // Steps of the spec algorithm that computes the equivalent transform of a viewport.
    fitted(width, height, x, y, slice, part) {
        const [px, py, pw, ph] = part;
        const scale = slice ? Math.max(width / 30, height / 40) : Math.min(width / 30, height / 40);
        const tx = this.offset(x, width - 30 * scale);
        const ty = this.offset(y, height - 40 * scale);
        const left = Math.max(0, tx + px * scale);
        const top = Math.max(0, ty + py * scale);
        const right = Math.min(width, tx + (px + pw) * scale);
        const bottom = Math.min(height, ty + (py + ph) * scale);
        return { x: left, y: top, width: right - left, height: bottom - top };
    }

    aligned(runner, width, height, slice) {
        for (const x of ["Min", "Mid", "Max"]) {
            for (const y of ["Min", "Mid", "Max"]) {
                const value = "x" + x + "Y" + y + (slice ? " slice" : " meet");
                const root = "width=\"" + width + "\" height=\"" + height + "\" viewBox=\"0 0 30 40\" preserveAspectRatio=\""
                    + value + "\"";
                const page = this.page(runner, this.rect(10, 15, 10, 10), root);
                this.box(page, this.fitted(width, height, x, y, slice, [10, 15, 10, 10]), value);
            }
        }
    }

    clipped(units, body) {
        return "<clipPath id=\"c\" clipPathUnits=\"objectBoundingBox\">" + units + "</clipPath>" + body;
    }

    effect(runner, value, group, own = "") {
        const attributes = "vector-effect=\"" + value + "\"" + (own === "" ? "" : " transform=\"" + own + "\"");
        return this.page(runner, "<g transform=\"" + group + "\">" + this.rect(10, 10, 20, 20, attributes) + "</g>");
    }

    sized(runner, attributes, css = "") {
        const file = "<svg " + NS + " " + attributes + "><rect width=\"100%\" height=\"100%\" fill=\"red\"/></svg>";
        return runner.render({
            xml: "<r><i/></r>", files: { "a.svg": file },
            css: "@page { size: 900px 900px } r { width: 600px } i { display: block; content: url(a.svg) } " + css
        }).page();
    }
}

const suite = new SpecSuite("svg2-coords");
const coords = new Coords();

suite.test(["viewBox", "preserveAspectRatio"], "align a meet layout in a wide viewport", (runner) => {
    coords.aligned(runner, 150, 90, false);
});

suite.test(["viewBox", "preserveAspectRatio"], "align a meet layout in a tall viewport", (runner) => {
    coords.aligned(runner, 90, 180, false);
});

suite.test(["viewBox", "preserveAspectRatio"], "align a slice layout in a wide viewport", (runner) => {
    coords.aligned(runner, 150, 90, true);
});

suite.test(["viewBox", "preserveAspectRatio"], "align a slice layout in a tall viewport", (runner) => {
    coords.aligned(runner, 90, 180, true);
});

suite.test("preserveAspectRatio", "defaults to xMidYMid meet and meet is the default", (runner) => {
    for (const value of ["", "preserveAspectRatio=\"xMidYMid\""]) {
        const root = "width=\"150\" height=\"90\" viewBox=\"0 0 30 40\" " + value;
        coords.box(coords.page(runner, coords.rect(0, 0, 30, 40), root), { x: 41.25, y: 0, width: 67.5, height: 90 }, value);
    }
});

suite.test("preserveAspectRatio", "none scales the axes independently and ignores slice", (runner) => {
    for (const value of ["none", "none slice", "none meet"]) {
        const root = "width=\"150\" height=\"90\" viewBox=\"0 0 30 40\" preserveAspectRatio=\"" + value + "\"";
        coords.box(coords.page(runner, coords.rect(10, 20, 10, 10), root), { x: 50, y: 45, width: 50, height: 22.5 }, value);
    }
});

suite.test("preserveAspectRatio", "is ignored without viewBox", (runner) => {
    const root = "width=\"150\" height=\"90\" preserveAspectRatio=\"xMaxYMax slice\"";
    coords.box(coords.page(runner, coords.rect(10, 20, 30, 40), root), { x: 10, y: 20, width: 30, height: 40 });
});

suite.test("viewBox", "maps min-x and min-y with commas or spaces as separators", (runner) => {
    for (const value of ["100 200 30 40", "100,200,30,40", "100, 200 , 30 40"]) {
        const root = "width=\"60\" height=\"80\" viewBox=\"" + value + "\"";
        coords.box(coords.page(runner, coords.rect(110, 210, 10, 10), root), { x: 20, y: 20, width: 20, height: 20 }, value);
    }
    const negative = "width=\"60\" height=\"80\" viewBox=\"-10 -10 30 40\"";
    coords.box(coords.page(runner, coords.rect(0, 0, 10, 10), negative), { x: 20, y: 20, width: 20, height: 20 }, "negative");
});

suite.test("viewBox", "with a negative width or height is ignored", (runner) => {
    for (const value of ["0 0 -30 40", "0 0 30 -40"]) {
        const root = "width=\"60\" height=\"80\" viewBox=\"" + value + "\"";
        coords.box(coords.page(runner, coords.rect(5, 5, 10, 10), root), { x: 5, y: 5, width: 10, height: 10 }, value);
    }
});

suite.test("viewBox", "with a zero width or height disables rendering", (runner) => {
    for (const value of ["0 0 0 40", "0 0 30 0"]) {
        const root = "width=\"60\" height=\"80\" viewBox=\"" + value + "\"";
        assert.equal(coords.page(runner, coords.rect(0, 0, 10, 10), root).fills(RED).length, 0, value);
    }
});

suite.test("viewBox", "of example ViewBox stretches to fit the viewport", (runner) => {
    for (const width of [300, 150]) {
        const root = "width=\"" + width + "px\" height=\"200px\" viewBox=\"0 0 1500 1000\" preserveAspectRatio=\"none\"";
        const page = coords.page(runner, coords.rect(0, 0, 1500, 1000), root);
        coords.box(page, { x: 0, y: 0, width, height: 200 }, "width " + width);
    }
});

suite.test("viewBox", "does not affect x, y, width and height of its own element", (runner) => {
    const body = "<svg x=\"50\" y=\"60\" width=\"40\" height=\"40\" viewBox=\"0 0 4 4\">" + coords.rect(0, 0, 4, 4) + "</svg>";
    coords.box(coords.page(runner, body), { x: 50, y: 60, width: 40, height: 40 });
});

suite.test(["viewBox", "markerWidth"], "does not scale the marker size", (runner) => {
    const body = "<marker id=\"m\" markerUnits=\"userSpaceOnUse\" markerWidth=\"20\" markerHeight=\"20\" viewBox=\"0 0 2 2\">"
        + coords.rect(0, 0, 2, 2) + "</marker><path d=\"M 50 50 h 1\" marker-start=\"url(#m)\"/>";
    coords.box(coords.page(runner, body), { x: 50, y: 50, width: 20, height: 20 });
});

suite.test("initial viewport", "takes the size of the outermost svg attributes with unitless values in px", (runner) => {
    const body = coords.rect(0, 0, "100%", "100%");
    coords.box(coords.page(runner, body, "width=\"100\" height=\"50\""), { width: 100, height: 50 }, "user units");
    coords.box(coords.page(runner, body, "width=\"100px\" height=\"200px\""), { width: 100, height: 200 }, "px");
    coords.box(coords.page(runner, body, "width=\"4cm\" height=\"1in\""), { width: 4 * CM, height: 96 }, "absolute units");
});

suite.test("initial viewport", "is sized by CSS properties over the attributes", (runner) => {
    const body = coords.rect(0, 0, "100%", "100%");
    const page = coords.page(runner, body, "width=\"300\" height=\"200\"", "svg { width: 120px; height: 80px }");
    coords.box(page, { x: 0, y: 0, width: 120, height: 80 });
});

suite.test("initial coordinate system", "of example InitialCoords has its origin at the top left", (runner) => {
    const body = coords.rect(0, 0, 3, 3) + coords.rect(297, 0, 3, 3) + coords.rect(0, 97, 3, 3)
        + "<text x=\"10\" y=\"20\" font-family=\"Mono\" font-size=\"14\">(0,0)</text>";
    const page = coords.page(runner, body, "width=\"300px\" height=\"100px\"");
    coords.samples(page, [[1.5, 1.5, RED], [298.5, 1.5, RED], [1.5, 98.5, RED], [298.5, 98.5, WHITE]]);
    const text = page.find("(0,0)");
    Expect.near(text.x, 10, "text x", 0.5);
    Expect.near(text.y, 20, "baseline with upright glyphs", 0.5);
});

suite.test("transform", "on the svg element applies outside its viewBox as attribute or property", (runner) => {
    const root = "width=\"40\" height=\"40\" viewBox=\"0 0 4 4\"";
    const expected = { x: 100, y: 0, width: 80, height: 80 };
    const attribute = coords.page(runner, coords.rect(0, 0, 4, 4), root + " transform=\"matrix(2 0 0 2 100 0)\"",
        "svg { transform-origin: 0 0 }");
    coords.box(attribute, expected, "attribute");
    const property = coords.page(runner, coords.rect(0, 0, 4, 4), root,
        "svg { transform-origin: 0 0; transform: matrix(2, 0, 0, 2, 100, 0) }");
    coords.box(property, expected, "property");
});

suite.test(["transform", "viewBox"], "apply the transform first and then the viewBox", (runner) => {
    const body = "<svg width=\"40\" height=\"40\" viewBox=\"0 0 4 4\" transform=\"translate(50 20)\">" + coords.rect(1, 1, 2, 2)
        + "</svg>";
    coords.box(coords.page(runner, body), { x: 60, y: 30, width: 20, height: 20 });
});

suite.test("svg", "nested establishes a viewport at x and y with the same unit size", (runner) => {
    const body = "<svg x=\"25%\" y=\"25%\" width=\"50%\" height=\"50%\">" + coords.rect(0, 0, 10, 10)
        + "<rect x=\"50%\" y=\"50%\" width=\"10%\" height=\"10%\" fill=\"blue\"/></svg>";
    const page = coords.page(runner, body);
    coords.box(page, { x: 75, y: 50, width: 10, height: 10 }, "origin of the new viewport");
    coords.box(page, { x: 150, y: 100, width: 15, height: 10 }, "percentages of the new viewport", BLUE);
});

suite.test("overflow", "determines whether a new viewport clips", (runner) => {
    const body = "<svg width=\"50\" height=\"50\">" + coords.rect(0, 0, 100, 100) + "</svg>";
    coords.box(coords.page(runner, body), { width: 50, height: 50 }, "hidden by default");
    coords.box(coords.page(runner, body, undefined, "svg svg { overflow: visible }"), { width: 100, height: 100 }, "visible");
});

suite.test(["pattern", "marker", "clipPath"], "do not establish a viewport for percentages", (runner) => {
    const body = "<clipPath id=\"c\"><rect width=\"50%\" height=\"50%\"/></clipPath>"
        + coords.rect(0, 0, 40, 40, "clip-path=\"url(#c)\"")
        + "<marker id=\"m\" markerUnits=\"userSpaceOnUse\" markerWidth=\"100\" markerHeight=\"100\" viewBox=\"0 0 100 100\">"
        + "<rect width=\"10%\" height=\"10%\" fill=\"blue\"/></marker><path d=\"M 100 100 h 1\" marker-start=\"url(#m)\"/>";
    const page = coords.page(runner, body);
    coords.box(page, { x: 0, y: 0, width: 40, height: 40 }, "clip path of 150 by 100");
    coords.box(page, { x: 100, y: 100, width: 30, height: 20 }, "marker content of 300 by 200", BLUE);
});

suite.test("percentage", "refers to the viewBox of the viewport", (runner) => {
    const root = "width=\"400\" height=\"200\" viewBox=\"0 0 4000 2000\"";
    coords.box(coords.page(runner, coords.rect("10%", "10%", "10%", "10%"), root), { x: 40, y: 20, width: 40, height: 20 });
});

suite.test("percentage", "of other lengths refers to the normalized diagonal", (runner) => {
    const body = "<path d=\"M 1000 1000 h 2000\" stroke=\"red\" stroke-width=\"1%\"/>";
    const page = coords.page(runner, body, "width=\"400\" height=\"200\" viewBox=\"0 0 4000 2000\"");
    Expect.near(page.strokes(RED)[0].lineWidth, 3.162, "viewBox diagonal", 0.01);
    const plain = coords.page(runner, "<circle cx=\"200\" cy=\"100\" r=\"10%\" fill=\"red\"/>", "width=\"400\" height=\"200\"");
    coords.box(plain, { width: 63.25, height: 63.25 }, "viewport diagonal");
});

suite.test("units", "of example Units give equal sizes for absolute, relative and percentage values", (runner) => {
    const root = "width=\"400px\" height=\"200px\" viewBox=\"0 0 4000 2000\"";
    const cases = [["4in", "2in", 38.4, 19.2], ["384", "192", 38.4, 19.2], ["2.5em", "1.25em", 37.5, 18.75],
        ["10%", "10%", 40, 20]];
    for (const [width, height, pxWidth, pxHeight] of cases) {
        const body = "<g font-size=\"150\">" + coords.rect(0, 0, width, height) + "</g>";
        coords.box(coords.page(runner, body, root), { x: 0, y: 0, width: pxWidth, height: pxHeight }, width);
        const scaled = "<g font-size=\"150\" transform=\"scale(2)\">" + coords.rect(0, 0, width, height) + "</g>";
        coords.box(coords.page(runner, scaled, root), { width: 2 * pxWidth, height: 2 * pxHeight }, width + " scaled");
    }
});

suite.test("bounding box", "used by objectBoundingBox excludes the stroke and markers", (runner) => {
    const body = coords.clipped("<rect width=\"1\" height=\"1\"/>",
        coords.rect(50, 50, 40, 40, "stroke=\"blue\" stroke-width=\"20\" stroke-dasharray=\"5\" clip-path=\"url(#c)\""));
    coords.samples(coords.page(runner, body), [[70, 70, RED], [45, 70, WHITE], [95, 70, WHITE], [70, 45, WHITE]]);
});

suite.test("bounding box", "of a curve excludes control points outside the curve", (runner) => {
    const body = coords.clipped("<rect width=\"1\" height=\"0.25\"/>",
        "<path d=\"M20,50 L35,100 H120 V50 Q70,10 20,50\" fill=\"red\" clip-path=\"url(#c)\"/>");
    coords.samples(coords.page(runner, body), [[70, 35, RED], [70, 45, RED], [70, 52, WHITE]]);
});

suite.test("bounding box", "of a group covers rendered children only, hidden ones included", (runner) => {
    const clip = "<clipPath id=\"c\" clipPathUnits=\"objectBoundingBox\"><rect width=\"0.5\" height=\"1\"/></clipPath>";
    const defs = "<defs><rect id=\"q\" x=\"20\" y=\"20\" width=\"40\" height=\"40\" fill=\"red\"/></defs>";
    const none = "<g display=\"none\"><rect x=\"10\" y=\"10\" width=\"100\" height=\"100\"/></g>";
    const page = coords.page(runner, clip + defs + "<g clip-path=\"url(#c)\"><use href=\"#q\" x=\"10\" y=\"10\"/>" + none + "</g>");
    coords.samples(page, [[31, 50, RED], [48, 50, RED], [52, 50, WHITE]], "display none excluded");
    const hidden = "<g clip-path=\"url(#c)\">" + coords.rect(0, 0, 20, 20)
        + "<rect x=\"80\" width=\"20\" height=\"20\" visibility=\"hidden\"/></g>";
    coords.box(coords.page(runner, clip + hidden), { x: 0, width: 20, height: 20 }, "hidden child counts");
});

suite.test("bounding box", "of text uses the advance of each glyph", (runner) => {
    const body = coords.clipped("<rect width=\"0.5\" height=\"1\"/>",
        "<text x=\"10\" y=\"60\" font-family=\"Mono\" font-size=\"40\" fill=\"red\" clip-path=\"url(#c)\">ab</text>");
    const glyph = coords.page(runner, body).glyphs(RED)[0];
    const points = glyph.clips[glyph.clips.length - 1].segments.flatMap((segment) => segment.points);
    Expect.near(Math.min(...points.map((point) => point[0])), 10, "left of the first cell", 0.5);
    Expect.near(Math.max(...points.map((point) => point[0])), 34, "one advance of two", 0.5);
});

suite.test("objectBoundingBox", "allows fractions and percentages outside 0 to 1", (runner) => {
    const body = coords.clipped("<rect x=\"-0.5\" y=\"0\" width=\"200%\" height=\"1\"/>", "<g clip-path=\"url(#c)\">"
        + coords.rect(100, 50, 40, 40, "stroke=\"blue\" stroke-width=\"60\"") + "</g>");
    coords.samples(coords.page(runner, body), [[85, 70, BLUE], [75, 70, WHITE], [155, 70, BLUE], [165, 70, WHITE], [120, 45, WHITE]]);
});

suite.test("objectBoundingBox", "on geometry without width or height ignores the gradient", (runner) => {
    const body = "<linearGradient id=\"g\"><stop stop-color=\"blue\"/></linearGradient>"
        + "<path d=\"M 50 10 v 100\" stroke=\"url(#g) red\" stroke-width=\"10\"/>";
    coords.samples(coords.page(runner, body), [[50, 60, RED]]);
});

suite.test("intrinsic size", "of example 1 comes from absolute width and height", (runner) => {
    const root = "width=\"10cm\" height=\"5cm\"";
    coords.box(coords.sized(runner, root), { width: 10 * CM, height: 5 * CM }, "natural size");
    coords.box(coords.sized(runner, root, "i { width: 100px }"), { width: 100, height: 50 }, "ratio 2:1");
});

suite.test("intrinsic size", "of example 2 has only the ratio of the viewBox", (runner) => {
    const root = "width=\"100%\" height=\"50%\" viewBox=\"0 0 200 200\"";
    coords.box(coords.sized(runner, root, "i { width: 100px }"), { width: 100, height: 100 }, "width given");
    coords.box(coords.sized(runner, root, "i { height: 120px; width: auto }"), { width: 120, height: 120 }, "height given");
});

suite.test("intrinsic size", "of examples 3 and 4 takes one absolute dimension and the viewBox ratio", (runner) => {
    const side = 10 * CM;
    coords.box(coords.sized(runner, "width=\"10cm\" viewBox=\"0 0 200 200\""), { width: side, height: side }, "width");
    coords.box(coords.sized(runner, "width=\"75%\" height=\"10cm\" viewBox=\"0 0 200 200\""), { width: side, height: side }, "height");
});

suite.test("intrinsic aspect ratio", "prefers absolute width and height over the viewBox", (runner) => {
    const root = "width=\"200\" height=\"100\" viewBox=\"0 0 10 10\" preserveAspectRatio=\"none\"";
    coords.box(coords.sized(runner, root, "i { width: 100px }"), { width: 100, height: 50 });
});

suite.test("intrinsic size", "of an inline svg without size fills the width with the viewBox ratio", (runner) => {
    const page = coords.page(runner, coords.rect(0, 0, 2, 1), "viewBox=\"0 0 2 1\"");
    coords.box(page, { x: 0, y: 0, width: 500, height: 250 });
});

suite.test("vector-effect", "non-scaling-stroke keeps the stroke width and none does not", (runner) => {
    const line = "<path d=\"M 10 10 h 20\" stroke=\"red\" stroke-width=\"5\" vector-effect=\"";
    const scaled = (value) => coords.page(runner, "<g transform=\"scale(4)\">" + line + value + "\"/></g>");
    Expect.near(scaled("none").strokes(RED)[0].lineWidth, 20, "none", 0.01);
    const fixed = scaled("non-scaling-stroke").strokes(RED)[0];
    Expect.near(fixed.lineWidth, 5, "non-scaling-stroke", 0.01);
    Expect.near(fixed.box.x0, 40, "geometry still scaled", 0.5);
    Expect.near(fixed.box.x1, 120, "geometry end", 0.5);
});

suite.test("vector-effect", "non-scaling-size removes the scale and keeps rotation and origin", (runner) => {
    coords.box(coords.effect(runner, "non-scaling-size", "translate(50 50) scale(3)"), { x: 60, y: 60, width: 20, height: 20 });
    const rotated = coords.effect(runner, "non-scaling-size", "translate(150 100) rotate(90) scale(3)");
    coords.box(rotated, { x: 120, y: 110, width: 20, height: 20 }, "rotated");
});

suite.test("vector-effect", "non-rotation removes rotation and keeps the scale", (runner) => {
    const page = coords.effect(runner, "non-rotation", "translate(150 100) rotate(90) scale(3)");
    coords.box(page, { x: 180, y: 130, width: 60, height: 60 });
});

suite.test("vector-effect", "combines non-scaling-size and non-rotation", (runner) => {
    const page = coords.effect(runner, "non-scaling-size non-rotation", "translate(150 100) rotate(90) scale(3)");
    coords.box(page, { x: 160, y: 110, width: 20, height: 20 });
});

suite.test("vector-effect", "fixed-position consumes the transform of the element as its origin", (runner) => {
    const group = "translate(50 50) rotate(90) scale(3)";
    const cases = [
        ["fixed-position", { x: 10, y: 50, width: 60, height: 60 }],
        ["fixed-position non-scaling-size", { x: 70, y: 30, width: 20, height: 20 }],
        ["fixed-position non-rotation", { x: 130, y: 50, width: 60, height: 60 }],
        ["fixed-position non-scaling-size non-rotation", { x: 110, y: 30, width: 20, height: 20 }]
    ];
    for (const [value, expected] of cases) {
        coords.box(coords.effect(runner, value, group, "translate(100 20)"), expected, value);
    }
});

suite.test("vector-effect", "uses the outermost viewport as host coordinate space", (runner) => {
    const body = "<svg x=\"20\" y=\"20\" width=\"100\" height=\"100\" viewBox=\"0 0 10 10\">"
        + coords.rect(0, 0, 10, 10, "vector-effect=\"non-scaling-size\"") + "</svg>";
    coords.box(coords.page(runner, body), { x: 20, y: 20, width: 10, height: 10 });
});

suite.test("vector-effect", "applies to use and is not inherited from a group", (runner) => {
    const used = "<defs>" + coords.rect(0, 0, 20, 20, "id=\"q\"") + "</defs><g transform=\"scale(3)\">"
        + "<use href=\"#q\" vector-effect=\"non-scaling-size\"/></g>";
    coords.box(coords.page(runner, used), { x: 0, y: 0, width: 20, height: 20 }, "use");
    const group = "<g transform=\"scale(3)\"><g vector-effect=\"non-scaling-size\">" + coords.rect(0, 0, 20, 20) + "</g></g>";
    coords.box(coords.page(runner, group), { width: 60, height: 60 }, "children of a group");
});
