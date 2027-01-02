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
import { deflateSync } from "node:zlib";
import { Expect } from "../support/Expect.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const BLUE = "#0000ff";
const WHITE = "#ffffff";
const writer = new PngWriter();

const HALF = writer.image(20, 20, (x) => [0, 0, 0, x < 10 ? 255 : 0], { alpha: true });
const LUMA = writer.image(20, 20, (x) => (x < 10 ? [255, 255, 255] : [0, 0, 0]));
const FRAME = writer.image(30, 30, (x, y) => [0, 0, 0, x >= 10 && x < 20 && y >= 10 && y < 20 ? 0 : 255], { alpha: true });
const INNER = writer.image(30, 30, (x, y) => [0, 0, 0, x >= 10 && x < 20 && y >= 10 && y < 20 ? 255 : 0], { alpha: true });
// Only the first half of each edge slice is opaque, so that the ways of tiling an edge differ.
const DASHED = writer.image(30, 30, (x, y) => [0, 0, 0, (x >= 10 && x < 15) || (y >= 10 && y < 15) ? 255 : 0], { alpha: true });

class Masking {
    render(runner, css, extra = "") {
        return runner.render({
            xml: "<r><a/></r>", files: { "half.png": HALF, "luma.png": LUMA, "frame.png": FRAME, "inner.png": INNER, "dashed.png": DASHED },
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: " + RED + "; " + css + " } "
                + extra
        }).page();
    }

    svg(body, attributes = "") {
        return "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"100\" " + attributes + ">" + body + "</svg>";
    }

    resource(runner, body, css) {
        return runner.render({
            xml: "<r><a/></r>", files: { "res.svg": this.svg(body), "half.png": HALF },
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: " + RED + "; " + css + " }"
        }).page();
    }

    picture(runner, body, attributes = "") {
        return runner.render({
            xml: "<r><a/></r>", files: { "pic.svg": this.svg(body, attributes), "half.png": HALF },
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: url(pic.svg) no-repeat }"
        }).page();
    }

    gray(width, height, value) {
        const header = Buffer.alloc(13);
        header.writeUInt32BE(width, 0);
        header.writeUInt32BE(height, 4);
        header[8] = 8;
        const rows = Buffer.alloc((width + 1) * height);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                rows[y * (width + 1) + x + 1] = value(x, y);
            }
        }
        return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), writer.chunk("IHDR", header),
            writer.chunk("IDAT", deflateSync(rows)), writer.chunk("IEND", Buffer.alloc(0))]);
    }

    coverage(page, x, y) {
        // What shows of the element depends on the clips and on every soft mask over the paint.
        const records = page.records.filter((record) => record.kind !== "glyph" && page.covers(record, x, y));
        const record = records[records.length - 1];
        if (record === undefined) {
            return 0;
        }
        let coverage = record.alpha * record.groupAlpha;
        const masks = [record.softMask, ...record.groups.map((group) => group.softMask)].filter((mask) => mask !== null && mask !== undefined);
        for (const mask of masks) {
            coverage *= this.maskValue(page, mask, x, y);
        }
        if (record.kind === "image" && record.stream.dict.has("SMask")) {
            coverage *= this.imageAlpha(page, record, x, y);
        }
        return coverage;
    }

    maskValue(page, mask, x, y) {
        const painted = mask.paints.filter((record) => record.kind !== "glyph" && page.covers(record, x, y));
        const record = painted[painted.length - 1];
        if (record === undefined) {
            return 0;
        }
        let alpha = record.alpha * record.groupAlpha;
        for (const inner of [record.softMask, ...record.groups.map((group) => group.softMask)].filter((item) => item !== null && item !== undefined)) {
            alpha *= this.maskValue(page, inner, x, y);
        }
        if (record.kind === "image" && record.stream.dict.has("SMask")) {
            alpha *= this.imageAlpha(page, record, x, y);
        }
        if (mask.type === "Alpha") {
            return alpha;
        }
        // These are the weights a PDF viewer applies to the group of a luminosity mask.
        const [r, g, b] = page.colorOf(record, x, y) ?? [0, 0, 0];
        return (0.3 * r + 0.59 * g + 0.11 * b) * alpha;
    }

    imageAlpha(page, record, x, y) {
        const file = page.file;
        const mask = file.resolve(record.stream.dict.get("SMask"));
        const [a, b, c, d, e, f] = record.matrix;
        const determinant = a * d - b * c;
        const u = (d * (x - e) - c * (y - f)) / determinant;
        const v = (a * (y - f) - b * (x - e)) / determinant;
        const width = mask.get("Width");
        const height = mask.get("Height");
        const column = Math.min(width - 1, Math.max(0, Math.floor(u * width)));
        const row = Math.min(height - 1, Math.max(0, Math.floor((1 - v) * height)));
        return mask.data()[row * width + column] / 255;
    }

    check(page, points, message) {
        for (const [x, y, expected] of points) {
            Expect.near(this.coverage(page, x, y), expected, message + " at " + x + "," + y, 0.03);
        }
    }
}

const suite = new SpecSuite("css-masking-1");
const fixture = new Masking();
const LEFT = [[110, 150, 1], [190, 150, 0]];
const RIGHT = [[110, 150, 0], [190, 150, 1]];
const WHOLE = [[110, 110, 1], [150, 150, 1], [190, 190, 1]];
const NOTHING = [[110, 110, 0], [150, 150, 0], [190, 190, 0]];

suite.test("clip-path", "basic shapes clip the element", (runner) => {
    const at = (value) => fixture.render(runner, "clip-path: " + value);
    fixture.check(at("none"), WHOLE, "none");
    fixture.check(at("inset(10px 20px 30px 40px)"), [[145, 115, 1], [135, 150, 0], [185, 150, 0], [150, 175, 0], [150, 105, 0]], "inset");
    fixture.check(at("circle(50%)"), [[150, 150, 1], [105, 105, 0]], "circle");
    fixture.check(at("circle(20px at 20px 20px)"), [[120, 120, 1], [150, 150, 0]], "circle at");
    fixture.check(at("ellipse(50px 20px)"), [[150, 150, 1], [150, 120, 0], [110, 150, 1]], "ellipse");
    fixture.check(at("polygon(0 0, 100% 0, 0 100%)"), [[120, 120, 1], [190, 190, 0]], "polygon");
    fixture.check(at("path(\"M0 0 L50 0 L50 100 L0 100 Z\")"), [[120, 150, 1], [180, 150, 0]], "path");
    fixture.check(at("rect(10px 90px 90px 10px)"), [[150, 150, 1], [105, 150, 0]], "rect");
    fixture.check(at("xywh(10px 20px 30px 40px)"), [[120, 130, 1], [150, 130, 0]], "xywh");
    fixture.check(at("circle(20px at 20px 20px); clip-path: square(1px)"), [[120, 120, 1], [150, 150, 0]], "invalid value");
});

suite.test("clip-path", "the polygon of the specification example", (runner) => {
    const points = "15px 99px, 30px 87px, 65px 99px, 85px 55px, 122px 57px, 184px 73px, 198px 105px, 199px 150px, 145px 159px, 155px 139px,"
        + " 126px 120px, 112px 138px, 80px 128px, 39px 126px, 24px 104px";
    const samples = [[200, 200, 1], [270, 245, 1], [230, 245, 0], [140, 140, 0], [200, 250, 0]];
    fixture.check(fixture.render(runner, "width: 200px; height: 200px; clip-path: polygon(" + points + ")"), samples, "polygon()");
    const list = points.replaceAll("px", "").replaceAll(", ", "  ").replaceAll(/(\d+) (\d+)/g, "$1,$2");
    fixture.check(fixture.resource(runner, "<clipPath id=\"clip1\"><polygon points=\"" + list + "\"/></clipPath>",
        "width: 200px; height: 200px; clip-path: url(\"res.svg#clip1\")"), samples, "clipPath");
});

suite.test("clip-path", "a geometry box chooses the reference box", (runner) => {
    const boxed = "padding: 10px; border: 10px solid transparent; clip-path: ";
    fixture.check(fixture.render(runner, boxed + "content-box"), [[125, 170, 1], [115, 170, 0]], "content-box");
    fixture.check(fixture.render(runner, boxed + "padding-box"), [[115, 170, 1], [105, 170, 0]], "padding-box");
    fixture.check(fixture.render(runner, boxed + "inset(0) content-box"), [[125, 170, 1], [115, 170, 0]], "shape and box");
    fixture.check(fixture.render(runner, boxed + "content-box inset(0)"), [[125, 170, 1], [115, 170, 0]], "box and shape");
    fixture.check(fixture.render(runner, boxed + "inset(0)"), [[105, 170, 1]], "a shape alone uses the border box");
    // An element with a CSS layout box has no SVG boxes, so each maps to a CSS box.
    fixture.check(fixture.render(runner, boxed + "fill-box"), [[125, 170, 1], [115, 170, 0]], "fill-box");
    fixture.check(fixture.render(runner, boxed + "stroke-box"), [[105, 170, 1]], "stroke-box");
    fixture.check(fixture.render(runner, boxed + "view-box"), [[105, 170, 1]], "view-box");
    fixture.check(fixture.render(runner, "margin: 10px; box-shadow: 0 0 0 30px red; clip-path: margin-box"), [[105, 150, 1], [95, 150, 0]], "margin-box");
});

suite.test("clip-path", "a geometry box alone follows the rounded corners", (runner) => {
    const page = fixture.render(runner, "border-radius: 40px; clip-path: border-box");
    fixture.check(page, [[103, 103, 0], [150, 103, 1], [150, 150, 1]], "rounded");
    fixture.check(fixture.render(runner, "border-radius: 40px; background-clip: border-box; clip-path: margin-box"),
        [[103, 103, 0]], "margin box");
});

suite.test("clip-path", "clips the descendants and the outline, adding to the clips of the ancestors", (runner) => {
    const page = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; clip-path: inset(0 50% 0 0) }"
            + " b { display: block; width: 100px; height: 100px; background: " + RED + "; clip-path: inset(0 0 50% 0) }"
    }).page();
    fixture.check(page, [[120, 120, 1], [180, 120, 0], [120, 180, 0]], "intersection");
    fixture.check(fixture.render(runner, "outline: 10px solid " + BLUE + "; clip-path: inset(0 50% 0 0)"), [[95, 150, 0], [205, 150, 0]], "outline");
});

suite.test("clip-path", "does not change the geometry of the element", (runner) => {
    const page = runner.render({
        xml: "<r><a/><b/></r>", css: "a { display: block; height: 100px; clip-path: inset(50px) } b { display: block; height: 20px; background: " + BLUE + " }"
    }).page();
    Expect.near(page.box(BLUE).y, 100, "following box");
});

suite.test(["clip-path", "mask-image", "mask-border-source"], "a value other than none creates a stacking context", (runner) => {
    const top = (css) => runner.render({
        xml: "<r><a/><b/></r>", files: { "frame.png": FRAME },
        css: "a { display: block; height: 20px; background: " + RED + "; " + css + " } b { display: block; height: 20px; margin-top: -20px; background: "
            + BLUE + " }"
    }).page().colorAt(50, 10);
    Expect.color(top(""), BLUE, "tree order");
    Expect.color(top("clip-path: inset(0)"), RED, "clip-path");
    Expect.color(top("mask-image: linear-gradient(black, black)"), RED, "mask-image");
    Expect.color(top("mask-border-source: url(frame.png)"), RED, "mask-border-source");
});

suite.test("clip-path", "url refers to an SVG clipPath", (runner) => {
    const page = fixture.resource(runner, "<clipPath id=\"c\"><rect width=\"40\" height=\"100\"/></clipPath>", "clip-path: url(res.svg#c)");
    fixture.check(page, [[120, 150, 1], [160, 150, 0]], "clipPath");
});

suite.test("clip-path", "a reference to nothing or to another kind of element applies no clipping", (runner) => {
    const body = "<rect id=\"q\" width=\"40\" height=\"100\"/>";
    fixture.check(fixture.resource(runner, body, "clip-path: url(res.svg#missing)"), WHOLE, "missing object");
    fixture.check(fixture.resource(runner, body, "clip-path: url(res.svg#q)"), WHOLE, "not a clipPath");
});

suite.test("clip-path", "the clipPathUnits attribute of a clipPath", (runner) => {
    const clip = (attributes, rect) => fixture.resource(runner, "<clipPath id=\"c\" " + attributes + "><rect " + rect + "/></clipPath>",
        "clip-path: url(res.svg#c)");
    fixture.check(clip("clipPathUnits=\"objectBoundingBox\"", "width=\"0.5\" height=\"1\""), LEFT, "objectBoundingBox");
    fixture.check(clip("clipPathUnits=\"userSpaceOnUse\"", "width=\"50\" height=\"100\""), LEFT, "userSpaceOnUse");
    fixture.check(clip("", "width=\"50\" height=\"100\""), LEFT, "default");
});

suite.test("clip-path", "the silhouettes of the children of a clipPath are added up", (runner) => {
    const clip = (children, attributes = "") => fixture.resource(runner, "<clipPath id=\"c\" " + attributes + ">" + children + "</clipPath>",
        "clip-path: url(res.svg#c)");
    const left = "<rect width=\"20\" height=\"100\"/>";
    const right = "<rect x=\"80\" width=\"20\" height=\"100\"/>";
    const samples = [[110, 150, 1], [150, 150, 0], [190, 150, 1]];
    fixture.check(clip(left + right), samples, "union");
    fixture.check(clip(left + "<rect x=\"10\" width=\"20\" height=\"100\"/>"), [[115, 150, 1], [125, 150, 1]], "overlap");
    fixture.check(clip(left + "<rect x=\"80\" width=\"20\" height=\"100\" display=\"none\"/>"), [[110, 150, 1], [190, 150, 0]], "display");
    fixture.check(clip(left + "<rect x=\"80\" width=\"20\" height=\"100\" visibility=\"hidden\"/>"), [[110, 150, 1], [190, 150, 0]], "visibility");
    fixture.check(clip(left + right, "style=\"display: none\""), samples, "display none on the clipPath itself");
    fixture.check(clip("<rect width=\"20\" height=\"100\" fill=\"none\" stroke=\"black\" stroke-width=\"40\"/>"), [[110, 150, 1], [130, 150, 0]],
        "fill and stroke are not geometry");
    fixture.check(clip(""), NOTHING, "empty clipping path");
});

suite.test("clip-path", "a clipPath and its children can be clipped themselves", (runner) => {
    const other = "<clipPath id=\"d\"><rect width=\"100\" height=\"50\"/></clipPath>";
    const whole = fixture.resource(runner, other + "<clipPath id=\"c\" clip-path=\"url(#d)\"><rect width=\"50\" height=\"100\"/></clipPath>",
        "clip-path: url(res.svg#c)");
    fixture.check(whole, [[120, 120, 1], [120, 180, 0], [180, 120, 0]], "clipPath element");
    const child = fixture.resource(runner, other + "<clipPath id=\"c\"><rect width=\"50\" height=\"100\" clip-path=\"url(#d)\"/>"
        + "<rect x=\"50\" y=\"50\" width=\"50\" height=\"50\"/></clipPath>", "clip-path: url(res.svg#c)");
    fixture.check(child, [[120, 120, 1], [120, 180, 0], [180, 180, 1], [180, 120, 0]], "child element");
});

suite.test("clip-path", "a clipPath may hold use and text", (runner) => {
    const shape = "<defs><rect id=\"s\" width=\"50\" height=\"100\"/><use id=\"u\" href=\"#s\"/></defs>";
    const clip = (child) => fixture.resource(runner, shape + "<clipPath id=\"c\">" + child + "</clipPath>", "clip-path: url(res.svg#c)");
    fixture.check(clip("<use href=\"#s\"/>"), LEFT, "use of a shape");
    fixture.check(clip("<use href=\"#u\"/>"), WHOLE, "an indirect reference makes the clipPath ignored");
    const text = clip("<text x=\"0\" y=\"80\" font-size=\"40\">HHHH</text>");
    assert.equal(fixture.coverage(text, 105, 195), 0, "below the text");
    assert.equal(fixture.coverage(text, 105, 105), 0, "above the text");
});

suite.test("clip-rule", "chooses the winding rule of a clipPath", (runner) => {
    // Two nested squares drawn in the same direction: nonzero fills the hole and evenodd leaves it.
    const path = "M0 0H100V100H0Z M30 30H70V70H30Z";
    const clip = (body, css = "") => fixture.resource(runner, body, "clip-path: url(res.svg#c); " + css);
    for (const [rule, centre] of [["nonzero", 1], ["evenodd", 0]]) {
        fixture.check(clip("<clipPath id=\"c\"><path style=\"clip-rule: " + rule + "\" d=\"" + path + "\"/></clipPath>"),
            [[110, 110, 1], [150, 150, centre]], rule);
    }
    fixture.check(clip("<clipPath id=\"c\"><path d=\"" + path + "\"/></clipPath>"), [[150, 150, 1]], "initial");
    fixture.check(clip("<g clip-rule=\"nonzero\"><clipPath id=\"c\"><path clip-rule=\"evenodd\" d=\"" + path + "\"/></clipPath></g>"),
        [[150, 150, 0]], "on the shape");
    fixture.check(clip("<g clip-rule=\"evenodd\"><clipPath id=\"c\"><path d=\"" + path + "\"/></clipPath></g>"), [[150, 150, 0]],
        "inherited from the ancestors of the clipPath");
    fixture.check(clip("<clipPath id=\"c\"><path d=\"" + path + "\"/></clipPath>", "clip-rule: evenodd"), [[150, 150, 1]],
        "not inherited from the referencing element");
    fixture.check(fixture.render(runner, "clip-rule: evenodd; clip-path: path(\"" + path + "\")"), [[150, 150, 1]], "no effect on basic shapes");
});

suite.test("clip-path", "applies to SVG elements, containers and use", (runner) => {
    const clip = "<clipPath id=\"c\"><rect width=\"50\" height=\"100\"/></clipPath>";
    const square = "<rect width=\"100\" height=\"100\" fill=\"red\"";
    for (const [body, message] of [
        [square + " clip-path=\"url(#c)\"/>", "presentation attribute"],
        ["<g clip-path=\"url(#c)\">" + square + "/></g>", "container"],
        ["<defs>" + square + " id=\"q\"/></defs><use href=\"#q\" clip-path=\"url(#c)\"/>", "use"],
        [square + " style=\"clip-path: url(#c)\"/>", "style"],
        [square + " clip-path=\"none\" style=\"clip-path: url(#c)\"/>", "the property overrides the attribute"]]) {
        fixture.check(fixture.picture(runner, clip + body), LEFT, message);
    }
});

suite.test("clip-path", "the reference boxes of SVG elements", (runner) => {
    const at = (value) => fixture.picture(runner, "<rect x=\"20\" y=\"20\" width=\"60\" height=\"60\" fill=\"red\" stroke=\"blue\" stroke-width=\"20\""
        + " style=\"clip-path: inset(0 70% 0 0) " + value + "\"/>", "viewBox=\"0 0 100 100\"");
    for (const value of ["fill-box", "content-box", "padding-box"]) {
        fixture.check(at(value), [[115, 150, 0], [132, 150, 1], [136, 150, 1], [140, 150, 0]], value);
    }
    for (const value of ["stroke-box", "border-box", "margin-box", ""]) {
        fixture.check(at(value), [[115, 150, 1], [132, 150, 1], [136, 150, 0]], "stroke box from " + value);
    }
    fixture.check(at("view-box"), [[115, 150, 1], [132, 150, 0]], "view-box");
});

suite.test("clip-path", "the stroke bounding box grows with a square cap", (runner) => {
    const page = fixture.picture(runner, "<line x1=\"30\" y1=\"50\" x2=\"70\" y2=\"50\" stroke=\"red\" stroke-width=\"20\" stroke-linecap=\"square\""
        + " stroke-linejoin=\"round\" style=\"clip-path: inset(0 90% 0 0) stroke-box\"/>");
    // Half the width times the square root of two puts the left edge of the box at 15.86.
    fixture.check(page, [[121, 150, 1], [124, 150, 0]], "square cap");
});

suite.test("clip", "rect() clips an absolutely positioned element", (runner) => {
    const at = (value) => fixture.render(runner, "clip: " + value);
    fixture.check(at("rect(10px, 60px, 90px, 20px)"), [[140, 150, 1], [110, 150, 0], [170, 150, 0], [140, 105, 0]], "rect");
    fixture.check(at("rect(10px 60px 90px 20px)"), [[140, 150, 1], [170, 150, 0]], "without commas");
    fixture.check(at("rect(auto, 60px, auto, auto)"), [[105, 105, 1], [170, 150, 0]], "auto edges");
    fixture.check(at("auto"), WHOLE, "auto");
    fixture.check(fixture.render(runner, "position: static; clip: rect(10px, 60px, 90px, 20px)"), [[5, 5, 1]], "no effect when not positioned");
    fixture.check(fixture.render(runner, "position: relative; left: 0; top: 0; clip: rect(10px, 60px, 90px, 20px)"), [[5, 5, 1]], "relative");
    fixture.check(fixture.render(runner, "position: fixed; clip: rect(10px, 60px, 90px, 20px)"), [[140, 150, 1], [170, 150, 0]], "fixed");
    fixture.check(at("rect(0, 50px, 100px, 0); clip: rect(10%)"), [[120, 150, 1], [180, 150, 0]], "invalid value");
    fixture.check(at("rect(0, 50px, 100px, 0); clip: rect(0, 100px 100px, 0)"), LEFT, "commas and spaces mixed");
    fixture.check(at("rect(0, 50px, 100px, 50px)"), [[140, 150, 0], [150, 150, 0], [160, 150, 0]], "equal left and right");
});

suite.test("clip", "offsets are from the border box, negative lengths allowed", (runner) => {
    const shadowed = "box-shadow: 0 0 0 30px " + BLUE + "; clip: ";
    fixture.check(fixture.render(runner, shadowed + "rect(-10px, 110px, 110px, -10px)"), [[95, 150, 1], [85, 150, 0], [205, 150, 1], [215, 150, 0]],
        "negative");
    fixture.check(fixture.render(runner, "padding: 10px; border: 10px solid " + BLUE + "; clip: rect(auto, auto, auto, auto)"),
        [[101, 101, 1], [239, 239, 1]], "auto is the border box");
    for (const [right, expected] of [["40px", 0], ["55px", 1]]) {
        const page = fixture.render(runner, "width: 50px; height: 55px; clip: rect(5px, " + right + ", 45px, 5px)");
        fixture.check(page, [[120, 120, 1], [145, 120, expected], [103, 120, 0], [120, 103, 0], [120, 148, 0]], "example " + right);
    }
});

suite.test("clip", "applies to SVG elements that establish a viewport", (runner) => {
    const page = fixture.picture(runner, "<svg width=\"100\" height=\"100\" overflow=\"hidden\" style=\"clip: rect(0, 50px, 100px, 0)\">"
        + "<rect width=\"100\" height=\"100\" fill=\"red\"/></svg>");
    fixture.check(page, LEFT, "nested svg");
});

suite.test("mask-image", "counts a missing image as transparent black and none as an empty layer", (runner) => {
    const at = (value) => fixture.render(runner, "mask-repeat: no-repeat; mask-size: 100% 100%; mask-image: " + value);
    fixture.check(at("url(missing.png)"), [[110, 110, 0], [150, 150, 0]], "missing");
    fixture.check(at("url(mask.svg#nothing)"), [[150, 150, 0]], "a reference to nothing");
    fixture.check(at("none, url(half.png)"), LEFT, "none beside an image");
    fixture.check(fixture.resource(runner, "<rect id=\"q\" width=\"100\" height=\"100\" fill=\"white\"/>", "mask-image: url(res.svg#q)"), NOTHING,
        "not a mask element");
});

suite.test("mask-image", "an image masks by its alpha and none does not", (runner) => {
    const at = (value) => fixture.render(runner, "mask-repeat: no-repeat; mask-size: 100% 100%; mask-image: " + value);
    fixture.check(at("url(half.png)"), LEFT, "url");
    fixture.check(at("none"), WHOLE, "none");
    fixture.check(at("linear-gradient(to right, black 50%, transparent 50%)"), LEFT, "gradient");
    fixture.check(at("linear-gradient(to right, black 0%, transparent 100%)"), [[125, 150, 0.745], [175, 150, 0.245]], "fading gradient");
    fixture.check(at("url(half.png); mask-image: 3px"), LEFT, "invalid value");
});

suite.test("mask-image", "masks the element and its descendants as one group", (runner) => {
    const page = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: " + RED
            + "; mask-image: linear-gradient(rgba(0,0,0,0.5), rgba(0,0,0,0.5)) } b { display: block; width: 100px; height: 100px; background: "
            + BLUE + " }"
    }).page();
    fixture.check(page, [[150, 150, 0.5]], "descendant");
    for (const record of page.records.filter((item) => item.kind === "fill" && page.covers(item, 150, 150))) {
        assert.ok(!record.softMask, "no mask on the single paint");
        assert.ok(record.groups.some((group) => group.softMask), "mask on a group");
    }
});

suite.test("mask-mode", "alpha, luminance and match-source", (runner) => {
    const at = (image, value) => fixture.render(runner, "mask-repeat: no-repeat; mask-size: 100% 100%; mask-image: url(" + image + "); mask-mode: " + value);
    fixture.check(at("luma.png", "alpha"), WHOLE, "alpha of an opaque image");
    fixture.check(at("luma.png", "luminance"), LEFT, "luminance");
    fixture.check(at("luma.png", "match-source"), WHOLE, "a raster image matches as alpha");
    fixture.check(at("half.png", "luminance"), [[110, 150, 0], [190, 150, 0]], "black is transparent by luminance");
    fixture.check(at("luma.png", "luminance; mask-mode: red"), LEFT, "invalid value");
});

suite.test("mask-mode", "luminance uses the luminance-to-alpha coefficients times the alpha", (runner) => {
    const at = (color) => fixture.render(runner, "mask-mode: luminance; mask-image: linear-gradient(" + color + ", " + color + ")");
    for (const [color, value] of [["#ff0000", 0.2125], ["#00ff00", 0.7154], ["#0000ff", 0.0721], ["#808080", 0.502],
        ["rgba(255, 0, 0, 0.5)", 0.106], ["rgba(255, 255, 255, 0.25)", 0.25]]) {
        fixture.check(at(color), [[150, 150, value]], color);
    }
});

suite.test("mask-mode", "a single channel image gives the three color channels", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>", files: { "gray.png": fixture.gray(20, 20, (x) => (x < 10 ? 255 : 128)) },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: " + RED
            + "; mask-image: url(gray.png); mask-mode: luminance; mask-size: 100% 100% }"
    }).page();
    fixture.check(page, [[120, 150, 1], [180, 150, 0.502]], "gray");
});

suite.test(["mask-mode", "mask-type"], "match-source follows mask-type and another mode overrides it", (runner) => {
    const body = "<mask id=\"m\" style=\"mask-type: TYPE\" maskContentUnits=\"objectBoundingBox\">"
        + "<rect width=\"1\" height=\"1\" fill=\"black\"/></mask>";
    const at = (type, mode) => fixture.resource(runner, body.replace("TYPE", type), "mask-image: url(res.svg#m); mask-mode: " + mode);
    fixture.check(at("luminance", "match-source"), NOTHING, "match luminance");
    fixture.check(at("alpha", "match-source"), WHOLE, "match alpha");
    fixture.check(at("luminance", "alpha"), WHOLE, "alpha over luminance");
    fixture.check(at("alpha", "luminance"), NOTHING, "luminance over alpha");
});

suite.test("mask-mode", "the radial mask of the specification example", (runner) => {
    const body = "<mask id=\"SVGMask\" mask-type=\"alpha\" maskContentUnits=\"objectBoundingBox\"><radialGradient id=\"f\">"
        + "<stop stop-color=\"white\" offset=\"0\"/><stop stop-color=\"black\" offset=\"1\"/></radialGradient>"
        + "<circle fill=\"url(#f)\" cx=\"0.5\" cy=\"0.5\" r=\"0.5\"/></mask>";
    const page = fixture.resource(runner, body, "mask-image: url(res.svg#SVGMask); mask-mode: luminance");
    fixture.check(page, [[150, 150, 1], [175, 150, 0.5], [105, 105, 0]], "luminance of the gradient");
});

suite.test("mask-repeat", "tiles the mask image", (runner) => {
    const at = (value) => fixture.render(runner, "mask-image: url(half.png); mask-repeat: " + value);
    fixture.check(at("repeat"), [[105, 105, 1], [115, 105, 0], [185, 185, 1]], "repeat");
    fixture.check(at("no-repeat"), [[105, 105, 1], [125, 105, 0], [105, 125, 0]], "no-repeat");
    fixture.check(at("repeat-x"), [[185, 105, 1], [105, 125, 0]], "repeat-x");
    fixture.check(at("repeat-y"), [[105, 185, 1], [125, 105, 0]], "repeat-y");
    fixture.check(at("no-repeat; mask-repeat: tile"), [[105, 105, 1], [105, 125, 0]], "invalid value");
    fixture.check(at("repeat no-repeat"), [[185, 105, 1], [105, 125, 0]], "two keywords");
    fixture.check(at("space; mask-size: 30px 30px"), [[105, 105, 1], [132, 105, 0], [140, 105, 1], [175, 105, 1]], "space");
    fixture.check(at("round; mask-size: 30px 30px"), [[110, 105, 1], [125, 105, 0], [140, 105, 1]], "round");
});

suite.test("mask-position", "places the mask image", (runner) => {
    const at = (value) => fixture.render(runner, "mask-image: url(half.png); mask-repeat: no-repeat; mask-position: " + value);
    fixture.check(at("0 0"), [[105, 105, 1]], "initial");
    fixture.check(at("right bottom"), [[185, 190, 1], [195, 190, 0], [105, 105, 0]], "keywords");
    fixture.check(at("100% 100%"), [[185, 190, 1], [105, 105, 0]], "lower right corner");
    fixture.check(at("50% 0"), [[145, 105, 1], [155, 105, 0], [135, 105, 0]], "percentage of the space left");
    fixture.check(at("30px 40px"), [[135, 145, 1], [105, 105, 0]], "lengths");
    fixture.check(at("right 3em bottom 10px"), [[125, 180, 1], [135, 180, 0], [125, 165, 0]], "from other corners");
    fixture.check(at("center"), [[145, 150, 1], [155, 150, 0]], "center");
    fixture.check(at("30px 40px; mask-position: top top"), [[135, 145, 1]], "invalid value");
});

suite.test("mask-size", "scales the mask image", (runner) => {
    const at = (value) => fixture.render(runner, "mask-image: url(half.png); mask-repeat: no-repeat; mask-size: " + value);
    fixture.check(at("auto"), [[105, 105, 1], [125, 105, 0]], "auto");
    fixture.check(at("60px"), [[125, 150, 1], [135, 150, 0], [125, 170, 0]], "length");
    fixture.check(at("100% 50%"), [[140, 130, 1], [140, 160, 0]], "percentages");
    fixture.check(at("60px auto"), [[125, 155, 1], [125, 165, 0]], "auto height keeps the ratio");
    fixture.check(at("cover"), LEFT, "cover");
    fixture.check(at("contain"), LEFT, "contain");
    fixture.check(at("60px; mask-size: -1px"), [[125, 150, 1], [135, 150, 0]], "invalid value");
});

suite.test("mask-origin", "chooses the box the mask is positioned in", (runner) => {
    const css = "padding: 10px; border: 10px solid red; mask-image: url(half.png); mask-repeat: no-repeat; mask-origin: ";
    fixture.check(fixture.render(runner, css + "border-box"), [[105, 105, 1]], "border-box");
    fixture.check(fixture.render(runner, css + "padding-box"), [[105, 105, 0], [115, 115, 1]], "padding-box");
    fixture.check(fixture.render(runner, css + "content-box"), [[115, 115, 0], [125, 125, 1]], "content-box");
    for (const value of ["fill-box", "stroke-box", "view-box"]) {
        fixture.check(fixture.render(runner, css + value), [[105, 105, 1]], value + " computes to the initial value");
    }
});

suite.test("mask-clip", "limits the area the mask paints", (runner) => {
    const css = "padding: 10px; border: 10px solid red; mask-image: linear-gradient(black, black); mask-clip: ";
    fixture.check(fixture.render(runner, css + "border-box"), [[105, 170, 1]], "border-box");
    fixture.check(fixture.render(runner, css + "padding-box"), [[105, 170, 0], [115, 170, 1]], "padding-box");
    fixture.check(fixture.render(runner, css + "content-box"), [[115, 170, 0], [125, 170, 1]], "content-box");
    fixture.check(fixture.render(runner, css + "fill-box"), [[115, 170, 0], [125, 170, 1]], "fill-box is content-box");
    fixture.check(fixture.render(runner, css + "stroke-box"), [[105, 170, 1]], "stroke-box is border-box");
    fixture.check(fixture.render(runner, css + "view-box"), [[105, 170, 1]], "view-box is border-box");
    fixture.check(fixture.render(runner, css + "no-clip; box-shadow: 0 0 0 20px red"), [[85, 150, 1]], "no-clip lets the tiles reach the shadow");
    fixture.check(fixture.render(runner, css + "no-clip; mask-repeat: no-repeat; box-shadow: 0 0 0 20px red"), [[85, 150, 0]],
        "nothing outside the single tile");
    fixture.check(fixture.render(runner, css + "border-box; box-shadow: 0 0 0 20px red"), [[85, 150, 0]], "the painted content is restricted");
});

suite.test(["mask-clip", "mask-origin", "mask-repeat", "mask-position", "mask-size"], "have no effect on a mask element reference", (runner) => {
    const body = "<mask id=\"m\" maskContentUnits=\"objectBoundingBox\"><rect width=\"0.5\" height=\"1\" fill=\"white\"/></mask>";
    const page = fixture.resource(runner, body, "padding: 10px; border: 10px solid red; mask-image: url(res.svg#m); mask-clip: content-box;"
        + " mask-origin: content-box; mask-repeat: repeat; mask-position: right bottom; mask-size: 10px");
    fixture.check(page, [[105, 170, 1], [160, 170, 1], [180, 170, 0], [235, 170, 0]], "element region");
});

suite.test("mask-composite", "combines the layers", (runner) => {
    // The first layer covers the left half and the second the top half.
    const at = (value) => fixture.render(runner, "mask-image: linear-gradient(black, black), linear-gradient(black, black); mask-repeat: no-repeat;"
        + " mask-size: 50px 100px, 100px 50px; mask-composite: " + value);
    const samples = (both, onlyFirst, onlySecond, none) => [[125, 125, both], [125, 175, onlyFirst], [175, 125, onlySecond], [175, 175, none]];
    fixture.check(at("add"), samples(1, 1, 1, 0), "add");
    fixture.check(at("subtract"), samples(0, 1, 0, 0), "subtract");
    fixture.check(at("intersect"), samples(1, 0, 0, 0), "intersect");
    fixture.check(at("exclude"), samples(0, 1, 1, 0), "exclude");
    fixture.check(at("add, exclude"), samples(1, 1, 1, 0), "the operator of the last layer is ignored");
    fixture.check(at("intersect; mask-composite: xor"), samples(1, 0, 0, 0), "invalid value");
});

suite.test("mask-composite", "composites the layers below before each operator", (runner) => {
    const css = "mask-image: linear-gradient(black, black), linear-gradient(black, black), linear-gradient(black, black); mask-repeat: no-repeat;"
        + " mask-size: 50px 100px, 100px 50px, 50px 50px; mask-position: 0 0, 0 0, 100% 100%; mask-composite: subtract, add";
    fixture.check(fixture.render(runner, css), [[125, 125, 0], [125, 175, 1], [175, 125, 0], [175, 175, 0]], "three layers");
    const single = fixture.render(runner, "mask-image: url(half.png); mask-size: 100% 100%; mask-composite: subtract");
    fixture.check(single, LEFT, "one layer is not composited with the content");
});

suite.test(["mask-image", "mask-mode", "mask-position", "mask-size"], "the images make the layers and the other lists are matched to them", (runner) => {
    const two = "mask-image: url(luma.png), url(luma.png); mask-size: 100% 100%; mask-composite: intersect; mask-mode: ";
    fixture.check(fixture.render(runner, two + "alpha, luminance"), LEFT, "one mode each");
    fixture.check(fixture.render(runner, two + "alpha"), WHOLE, "repeated mode");
    fixture.check(fixture.render(runner, "mask-image: url(half.png); mask-repeat: no-repeat; mask-position: 0 0, 50px 50px"),
        [[105, 105, 1], [155, 155, 0]], "excess values");
    fixture.check(fixture.render(runner, "mask-image: url(half.png), url(half.png); mask-repeat: no-repeat; mask-position: 0 0, 100% 0;"
        + " mask-size: 50px 100px"), [[110, 150, 1], [140, 150, 0], [160, 150, 1], [190, 150, 0]], "repeated size");
});

suite.test("mask", "sets the layer longhands and resets mask-border", (runner) => {
    fixture.check(fixture.render(runner, "mask: url(half.png) no-repeat 0 0 / 100% 100%"), LEFT, "full");
    fixture.check(fixture.render(runner, "mask: url(luma.png) luminance no-repeat center / 100% 100%"), LEFT, "mode");
    fixture.check(fixture.render(runner, "mask-repeat: no-repeat; mask: url(half.png)"), [[185, 185, 0], [105, 185, 1]], "repeat reset");
    fixture.check(fixture.render(runner, "mask-image: url(half.png); mask: none"), WHOLE, "none");
    fixture.check(fixture.render(runner, "mask-border-source: url(inner.png); mask-border-slice: 10; mask: none"), WHOLE, "mask-border reset");
    fixture.check(fixture.render(runner, "mask: none; mask: url(half.png) url(half.png)"), WHOLE, "invalid value");
    fixture.check(fixture.render(runner, "mask: none; mask: url(half.png) no-repeat 0 0 luminance / 100% 100%"), WHOLE,
        "a mode between position and size");
    fixture.check(fixture.render(runner, "mask: url(luma.png) luminance exclude no-repeat 0 0 / 100% 100%, linear-gradient(black, black)"), RIGHT,
        "layers with an operator");
});

suite.test("mask", "one geometry box sets origin and clip, two set the origin then the clip", (runner) => {
    const boxed = "padding: 10px; border: 10px solid red; box-shadow: 0 0 0 20px red; mask: ";
    const image = boxed + "url(half.png) no-repeat ";
    const fill = boxed + "linear-gradient(black, black) ";
    fixture.check(fixture.render(runner, image + "content-box"), [[115, 115, 0], [125, 125, 1]], "origin from one box");
    fixture.check(fixture.render(runner, fill + "content-box"), [[115, 170, 0], [125, 170, 1]], "clip from one box");
    fixture.check(fixture.render(runner, image + "padding-box border-box"), [[105, 105, 0], [115, 115, 1]], "origin first");
    fixture.check(fixture.render(runner, fill + "content-box border-box"), [[105, 170, 1], [85, 170, 0]], "clip second");
    fixture.check(fixture.render(runner, image + "padding-box no-clip"), [[105, 105, 0], [115, 115, 1]], "origin beside no-clip");
    fixture.check(fixture.render(runner, fill + "content-box no-clip"), [[85, 170, 1]], "no-clip sets the clip");
});

suite.test("mask-type", "applies to the SVG mask element", (runner) => {
    const body = "<mask id=\"m\" ATTRIBUTE maskContentUnits=\"objectBoundingBox\">"
        + "<rect width=\"0.5\" height=\"1\" fill=\"white\"/><rect x=\"0.5\" width=\"0.5\" height=\"1\" fill=\"black\"/></mask>";
    for (const [attribute, right] of [["style=\"mask-type: luminance\"", 0], ["style=\"mask-type: alpha\"", 1], ["mask-type=\"alpha\"", 1],
        ["", 0], ["style=\"mask-type: none\"", 0]]) {
        const page = fixture.resource(runner, body.replace("ATTRIBUTE", attribute), "mask-image: url(res.svg#m)");
        fixture.check(page, [[120, 150, 1], [180, 150, right]], attribute);
    }
    const inherited = fixture.resource(runner, "<g style=\"mask-type: alpha\">" + body.replace("ATTRIBUTE", "") + "</g>",
        "mask-type: alpha; mask-image: url(res.svg#m)");
    fixture.check(inherited, [[180, 150, 0]], "not inherited");
});

suite.test("mask-mode", "the color-interpolation of the mask element chooses the color space of the luminance", (runner) => {
    const body = "<mask id=\"m\" color-interpolation=\"linearRGB\" maskContentUnits=\"objectBoundingBox\">"
        + "<rect width=\"1\" height=\"1\" fill=\"#808080\"/></mask>";
    fixture.check(fixture.resource(runner, body, "mask-image: url(res.svg#m)"), [[150, 150, 0.216]], "linearRGB");
});

suite.test("mask-image", "the region and units of a mask element", (runner) => {
    const at = (attributes, content, css = "") => fixture.resource(runner, "<mask id=\"m\" " + attributes + ">" + content + "</mask>",
        "mask-image: url(res.svg#m); " + css);
    const huge = "<rect x=\"-100\" y=\"-100\" width=\"400\" height=\"400\" fill=\"white\"/>";
    fixture.check(at("maskUnits=\"userSpaceOnUse\" x=\"0\" y=\"0\" width=\"50\" height=\"100\"", huge), LEFT, "userSpaceOnUse");
    fixture.check(at("maskUnits=\"objectBoundingBox\" x=\"0\" y=\"0\" width=\"0.5\" height=\"1\"", huge), LEFT, "fractions");
    fixture.check(at("x=\"0\" y=\"0\" width=\"50%\" height=\"100%\"", huge), LEFT, "percentages");
    const shadow = "box-shadow: 0 0 0 30px " + RED;
    fixture.check(at("x=\"-10%\"", huge, shadow), [[95, 150, 1], [85, 150, 0], [205, 150, 1], [215, 150, 0]], "missing attributes");
    fixture.check(at("width=\"0\"", huge), NOTHING, "zero width");
    fixture.check(at("height=\"-1\"", huge), NOTHING, "negative height");
    fixture.check(at("", "<rect width=\"50\" height=\"100\" fill=\"white\"/>"), LEFT, "content in user space by default");
    fixture.check(at("style=\"display: none; opacity: 0\" maskContentUnits=\"objectBoundingBox\"",
        "<rect width=\"0.5\" height=\"1\" fill=\"white\"/>"), LEFT, "display and opacity do not apply to mask");
});

suite.test("mask-image", "masks SVG elements and containers", (runner) => {
    const mask = "<mask id=\"m\" maskContentUnits=\"objectBoundingBox\"><rect width=\"0.5\" height=\"1\" fill=\"white\"/></mask>";
    const square = "<rect width=\"100\" height=\"100\" fill=\"red\"";
    fixture.check(fixture.picture(runner, mask + square + " mask=\"url(#m)\"/>"), LEFT, "presentation attribute");
    fixture.check(fixture.picture(runner, mask + "<g style=\"mask-image: url(#m)\">" + square + "/></g>"), LEFT, "container");
    const image = fixture.picture(runner, "<rect x=\"20\" width=\"60\" height=\"100\" fill=\"red\""
        + " style=\"mask-image: url(half.png); mask-repeat: no-repeat; mask-size: 100% 100%\"/>");
    // An SVG element has no border box, so the initial origin is its fill box.
    fixture.check(image, [[125, 150, 1], [155, 150, 0]], "image layer on a shape");
});

const BORDERED = "border: 10px solid red; width: 80px; height: 80px; mask-border-source: url(frame.png); mask-border-slice: 10 fill;"
    + " mask-border-width: 10px; ";
const RING = [[105, 150, 1], [195, 150, 1], [150, 105, 1], [150, 195, 1], [150, 150, 0]];

suite.test("mask-image", "an empty image or an unsupported format is a layer of transparent black", (runner) => {
    for (const [name, content] of [["empty.svg", "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"0\" height=\"0\"/>"], ["bad.xyz", "not an image"]]) {
        const page = runner.render({
            xml: "<r><a/></r>", files: { [name]: content },
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: " + RED
                + "; mask-image: url(" + name + ") }"
        }).page();
        fixture.check(page, NOTHING, name);
    }
});

suite.test("mask-image", "does not change the geometry of the element", (runner) => {
    const page = runner.render({
        xml: "<r><a/><b/></r>",
        css: "a { display: block; height: 100px; mask-image: linear-gradient(transparent, transparent) } b { display: block; height: 20px; background: "
            + BLUE + " }"
    }).page();
    Expect.near(page.box(BLUE).y, 100, "following box");
});

suite.test(["mask-origin", "mask-image"], "box-decoration-break chooses the positioning area of a box split over pages", (runner) => {
    const at = (value) => runner.render({
        xml: "<r><a/></r>",
        css: "a { display: block; width: 100px; height: 800px; background: " + RED + "; mask-image: linear-gradient(black 50%, transparent 50%);"
            + " box-decoration-break: " + value + " }"
    });
    const sliced = at("slice");
    fixture.check(sliced.page(1), [[50, 350, 1], [50, 450, 0]], "slice, first page");
    fixture.check(sliced.page(2), [[50, 50, 0]], "slice, second page");
    const cloned = at("clone");
    fixture.check(cloned.page(1), [[50, 250, 1], [50, 350, 0]], "clone, first page");
    fixture.check(cloned.page(2), [[50, 50, 1], [50, 150, 0]], "clone, second page");
});

suite.test(["mask-clip", "mask-origin"], "the reference boxes of SVG elements", (runner) => {
    const at = (css) => fixture.picture(runner, "<rect x=\"20\" y=\"20\" width=\"60\" height=\"60\" fill=\"red\" stroke=\"red\" stroke-width=\"20\""
        + " style=\"" + css + "\"/>", "viewBox=\"0 0 100 100\"");
    const painted = "mask-image: linear-gradient(black, black); mask-clip: ";
    for (const value of ["fill-box", "content-box", "padding-box"]) {
        fixture.check(at(painted + value), [[115, 150, 0], [150, 150, 1]], "clip " + value);
    }
    for (const value of ["stroke-box", "border-box", "margin-box", "view-box"]) {
        fixture.check(at(painted + value), [[115, 150, 1], [150, 150, 1]], "clip " + value);
    }
    const placed = "mask-image: url(half.png); mask-repeat: no-repeat; mask-size: 100% 100%; mask-origin: ";
    for (const value of ["fill-box", "content-box", "padding-box", "border-box"]) {
        fixture.check(at(placed + value), [[115, 150, 0], [130, 150, 1], [160, 150, 0]], "origin " + value);
    }
    fixture.check(at(placed + "stroke-box"), [[115, 150, 1], [160, 150, 0]], "origin stroke-box");
    fixture.check(at(placed + "view-box"), [[115, 150, 1], [145, 150, 1], [160, 150, 0]], "origin view-box");
});

suite.test("mask-image", "a mask element inherits from its ancestors and is usable under display none", (runner) => {
    const content = "<rect width=\"0.5\" height=\"1\"/></mask>";
    const opening = "<mask id=\"m\" maskContentUnits=\"objectBoundingBox\">";
    const inherited = fixture.resource(runner, "<g fill=\"white\">" + opening + content + "</g>", "fill: black; mask-image: url(res.svg#m)");
    fixture.check(inherited, LEFT, "from its ancestors, not from the referencing element");
    const hidden = fixture.resource(runner, "<g display=\"none\" fill=\"white\">" + opening + content + "</g>", "mask-image: url(res.svg#m)");
    fixture.check(hidden, LEFT, "ancestor with display none");
});

suite.test(["mask-image", "clip-path"], "mask and clipPath elements are never rendered directly", (runner) => {
    const square = "<rect width=\"100\" height=\"100\" fill=\"red\"/>";
    fixture.check(fixture.picture(runner, "<mask id=\"m\">" + square + "</mask><clipPath id=\"c\">" + square + "</clipPath>"), NOTHING, "not painted");
});

suite.test("clip-path", "a clipPath does not inherit the clipping paths of its ancestors", (runner) => {
    const body = "<clipPath id=\"d\"><rect width=\"100\" height=\"50\"/></clipPath><g style=\"clip-path: url(#d)\">"
        + "<clipPath id=\"c\"><rect width=\"50\" height=\"100\"/></clipPath></g>";
    fixture.check(fixture.resource(runner, body, "clip-path: url(res.svg#c)"), [[120, 180, 1], [180, 150, 0]], "ancestors of the clipPath");
});

suite.test("clip-path", "SVG elements are clipped by their own clipping path and those of their ancestors", (runner) => {
    const body = "<clipPath id=\"d\"><rect width=\"100\" height=\"50\"/></clipPath><clipPath id=\"c\"><rect width=\"50\" height=\"100\"/></clipPath>"
        + "<g clip-path=\"url(#d)\"><rect width=\"100\" height=\"100\" fill=\"red\" clip-path=\"url(#c)\"/></g>";
    fixture.check(fixture.picture(runner, body), [[120, 120, 1], [120, 180, 0], [180, 120, 0]], "intersection");
});

suite.test("clip-path", "the transform attribute of a clipPath", (runner) => {
    const body = "<clipPath id=\"c\" transform=\"translate(50 0)\"><rect width=\"50\" height=\"100\"/></clipPath>";
    fixture.check(fixture.resource(runner, body, "clip-path: url(res.svg#c)"), RIGHT, "moved");
});

suite.test("clip-rule", "nonzero leaves the hole of a path drawn the other way round", (runner) => {
    const body = "<clipPath id=\"c\"><path clip-rule=\"nonzero\" d=\"M0 0H100V100H0Z M30 30V70H70V30Z\"/></clipPath>";
    fixture.check(fixture.resource(runner, body, "clip-path: url(res.svg#c)"), [[110, 110, 1], [150, 150, 0]], "hole");
});

suite.test("clip-path", "the stroke bounding box grows with a miter join", (runner) => {
    const path = "<path d=\"M30 40H70V60H30Z\" fill=\"none\" stroke=\"red\" stroke-width=\"10\" style=\"clip-path: inset(0 75% 0 0) stroke-box\" ";
    // The miter limit of 4 puts the box at 10 to 90 and a limit of 1 keeps it at 25 to 75.
    fixture.check(fixture.picture(runner, path + "/>"), [[127, 150, 1], [133, 150, 0]], "miter limit 4");
    fixture.check(fixture.picture(runner, path + "stroke-miterlimit=\"1\"/>"), [[127, 150, 1], [133, 150, 1], [140, 150, 0]], "miter limit 1");
});

suite.test("clip-path", "the stroke bounding box of a container or a use is the union of its children", (runner) => {
    const children = "<rect x=\"20\" y=\"20\" width=\"20\" height=\"60\"/><rect x=\"60\" y=\"20\" width=\"20\" height=\"60\"/>";
    const style = " fill=\"red\" stroke=\"red\" stroke-width=\"10\" style=\"clip-path: inset(0 80% 0 0) stroke-box\"";
    for (const [body, message] of [["<g" + style + ">" + children + "</g>", "container"],
        ["<defs><g id=\"q\">" + children + "</g></defs><use href=\"#q\"" + style + "/>", "use"]]) {
        fixture.check(fixture.picture(runner, body), [[117, 150, 1], [126, 150, 1], [133, 150, 0], [160, 150, 0]], message);
    }
});

suite.test("mask-border-source", "masks an SVG element, whose border widths are zero", (runner) => {
    const body = "<rect width=\"100\" height=\"100\" fill=\"red\" style=\"mask-border-source: url(frame.png); mask-border-slice: 10 fill\"/>";
    const page = runner.render({
        xml: "<r><a/></r>", files: { "pic.svg": fixture.svg(body), "frame.png": FRAME },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: url(pic.svg) no-repeat }"
    }).page();
    fixture.check(page, [[105, 150, 1], [195, 150, 1], [150, 150, 0]], "auto widths take the slice size");
});

suite.test("mask-border-source", "an image in an unsupported format or of no size does not mask", (runner) => {
    for (const [name, content] of [["empty.svg", "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"0\" height=\"0\"/>"], ["bad.xyz", "not an image"]]) {
        const page = runner.render({
            xml: "<r><a/></r>", files: { [name]: content },
            css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: " + RED
                + "; mask-border-source: url(" + name + "); mask-border-slice: 10; mask-border-width: 10px }"
        }).page();
        fixture.check(page, WHOLE, name);
    }
});

suite.test("mask-border-source", "masks with a sliced image, none leaving the element whole", (runner) => {
    fixture.check(fixture.render(runner, BORDERED), RING, "url");
    fixture.check(fixture.render(runner, BORDERED + "mask-border-source: none"), WHOLE, "none");
    fixture.check(fixture.render(runner, BORDERED + "mask-border-source: url(missing.png)"), WHOLE, "a missing image does not mask");
    fixture.check(fixture.render(runner, BORDERED + "mask-border-source: linear-gradient(transparent, transparent)"),
        [[105, 150, 0], [150, 105, 0]], "gradient");
});

suite.test(["mask-border-source", "mask-image"], "both masks apply one after the other", (runner) => {
    const page = fixture.render(runner, BORDERED + "mask-image: url(half.png); mask-size: 100% 100%");
    fixture.check(page, [[105, 150, 1], [195, 150, 0], [150, 150, 0]], "both");
});

suite.test("mask-border-slice", "cuts the image and fill keeps the middle", (runner) => {
    fixture.check(fixture.render(runner, BORDERED + "mask-border-slice: 10"), WHOLE, "the middle is opaque white without fill");
    fixture.check(fixture.render(runner, BORDERED + "mask-border-source: url(inner.png); mask-border-slice: 10"),
        [[105, 150, 0], [150, 105, 0], [150, 150, 1]], "transparent edges");
    fixture.check(fixture.render(runner, BORDERED + "mask-border-slice: 33.3333% fill"), RING, "percentage");
    fixture.check(fixture.render(runner, BORDERED + "mask-border-slice: -1"), RING, "invalid value");
    fixture.check(fixture.render(runner, "mask-border-source: url(inner.png)"), WHOLE, "initially zero, all of the image is middle");
});

suite.test("mask-border-width", "sizes the edges of the mask border", (runner) => {
    fixture.check(fixture.render(runner, BORDERED + "mask-border-width: 20px"), [[115, 150, 1], [125, 150, 0]], "length");
    fixture.check(fixture.render(runner, BORDERED + "mask-border-width: 2"), [[115, 150, 1], [125, 150, 0]], "border widths");
    fixture.check(fixture.render(runner, BORDERED + "mask-border-width: 20%"), [[115, 150, 1], [125, 150, 0]], "percentage of the area");
    fixture.check(fixture.render(runner, BORDERED + "border-width: 20px; width: 60px; height: 60px; mask-border-width: auto"),
        [[105, 150, 1], [115, 150, 0]], "auto takes the size of the slice");
    fixture.check(fixture.render(runner, BORDERED + "mask-border-width: -1px"), [[105, 150, 1], [115, 150, 0]], "invalid value");
});

suite.test("mask-border-outset", "extends the mask border area", (runner) => {
    const shadowed = BORDERED + "box-shadow: 0 0 0 20px red; mask-border-outset: ";
    const moved = [[95, 150, 1], [105, 150, 0], [85, 150, 0]];
    fixture.check(fixture.render(runner, shadowed + "10px"), moved, "length");
    fixture.check(fixture.render(runner, shadowed + "1"), moved, "border widths");
    fixture.check(fixture.render(runner, shadowed + "0 0 0 10px"), [[95, 150, 1], [205, 150, 0], [195, 150, 1]], "four values");
    fixture.check(fixture.render(runner, shadowed + "10px; mask-border-outset: -1px"), moved, "negative");
    fixture.check(fixture.render(runner, shadowed + "10px; mask-border-outset: 10%"), moved, "percentage");
});

suite.test("mask-border-repeat", "stretch, repeat, round and space fill the edges", (runner) => {
    const at = (value) => fixture.render(runner, BORDERED + "mask-border-source: url(dashed.png); mask-border-repeat: " + value);
    fixture.check(at("stretch"), [[112, 105, 1], [140, 105, 1], [160, 105, 0], [105, 140, 1], [105, 160, 0]], "stretch");
    for (const value of ["round", "space"]) {
        fixture.check(at(value), [[112, 105, 1], [117, 105, 0], [105, 112, 1], [105, 117, 0]], value);
    }
    fixture.check(at("repeat"), [[112, 105, 0], [117, 105, 1], [105, 112, 0], [105, 117, 1]], "repeat centres a tile");
    fixture.check(at("round stretch"), [[117, 105, 0], [105, 140, 1], [105, 117, 1]], "horizontal then vertical");
    fixture.check(at("stretch; mask-border-repeat: tile"), [[140, 105, 1], [160, 105, 0]], "invalid value");
});

suite.test("mask-border-mode", "alpha or luminance", (runner) => {
    fixture.check(fixture.render(runner, BORDERED + "mask-border-mode: alpha"), RING, "alpha");
    // The opaque pixels of the image are black, so by luminance nothing shows.
    fixture.check(fixture.render(runner, BORDERED + "mask-border-mode: luminance"), [[105, 150, 0], [150, 105, 0]], "luminance");
    fixture.check(fixture.render(runner, BORDERED + "mask-mode: luminance"), RING, "mask-mode has no effect");
    fixture.check(fixture.render(runner, BORDERED + "mask-type: luminance"), RING, "mask-type has no effect");
    fixture.check(fixture.render(runner, BORDERED + "mask-border-mode: match-source"), RING, "invalid value");
});

suite.test("mask-border", "sets every mask-border longhand", (runner) => {
    const base = "border: 10px solid red; width: 80px; height: 80px; mask-border: ";
    fixture.check(fixture.render(runner, base + "url(frame.png) 10 fill / 10px"), RING, "source slice width");
    fixture.check(fixture.render(runner, base + "url(frame.png) 10 fill / 10px / 0 stretch alpha"), RING, "full");
    fixture.check(fixture.render(runner, base + "alpha stretch url(frame.png) 10 fill"), RING, "any order");
    fixture.check(fixture.render(runner, "mask-border-mode: luminance; " + base + "url(frame.png) 10 fill"), RING, "omitted values are reset");
    const shadowed = fixture.render(runner, "box-shadow: 0 0 0 20px red; " + base + "url(frame.png) 10 fill / 10px / 10px");
    fixture.check(shadowed, [[95, 150, 1], [105, 150, 0]], "outset");
    fixture.check(fixture.render(runner, "mask-border-source: url(inner.png); mask-border-slice: 10; mask-border: none"), WHOLE, "none");
});
