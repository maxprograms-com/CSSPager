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
import { ColorFont } from "../support/ColorFont.mjs";
import { ColorProbe } from "../support/ColorProbe.mjs";
import { Expect } from "../support/Expect.mjs";
import { IccProfile } from "../support/IccProfile.mjs";
import { IccReader } from "../support/IccReader.mjs";
import { JpegWriter } from "../support/JpegWriter.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const SAMPLE = [128, 178, 128];

class Layers {
    page(runner, xml, css) {
        return runner.render({ xml, css }).page();
    }

    total(record) {
        return record.alpha * record.groupAlpha;
    }

    group(record) {
        return record.groups[record.groups.length - 1];
    }

    visible(records) {
        return records.filter((record) => this.total(record) > 0);
    }

    contrast(first, second) {
        const luminance = (rgb) => {
            const linear = rgb.map((value) => (value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)));
            return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
        };
        const [one, two] = [luminance(first), luminance(second)];
        return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
    }

    halves(runner, entry, css) {
        const page = runner.render({
            xml: "<r><a>A</a></r>", files: { "layers.ttf": new ColorFont().build(entry) },
            css: "@font-face { font-family: Layers; src: url(layers.ttf) } a { display: block; margin: 100px; font-family: Layers;"
                + " font-size: 100px; line-height: 100px; " + css + " }"
        }).page();
        return [130, 170].map((x) => {
            const painted = page.colorAt(x, 150);
            const glyph = page.of("glyph").filter((item) => x >= item.box.x0 && x < item.box.x1).pop();
            return painted.join() === "1,1,1" && glyph !== undefined ? glyph.color.rgb : painted;
        });
    }
}

class Images {
    wide() {
        // The primaries of Display P3 adapted to D50, with a gamma of 2.2.
        const profile = new IccProfile();
        const curve = profile.typed("curv", Buffer.concat([profile.long(1), Buffer.from([0x02, 0x33])]));
        return profile.assemble("mntrRGB XYZ ", [
            ["desc", profile.description("Wide")], ["cprt", profile.typed("text", Buffer.from("Public domain\0", "latin1"))],
            ["wtpt", profile.xyz(0.9642, 1, 0.8249)], ["rXYZ", profile.xyz(0.51512, 0.2412, -0.00105)],
            ["gXYZ", profile.xyz(0.29198, 0.69225, 0.04189)], ["bXYZ", profile.xyz(0.1571, 0.06657, 0.78407)],
            ["rTRC", curve], ["gTRC", curve], ["bTRC", curve]
        ]);
    }

    embedded(profile) {
        return [["iCCP", Buffer.concat([Buffer.from("Wide\0\0", "latin1"), deflateSync(profile)])]];
    }

    page(runner, name, data) {
        return runner.render({ xml: "<r><a/></r>", css: "a { display: block; content: url(" + name + ") }", files: { [name]: data } }).page();
    }

    png(runner, options) {
        const page = this.page(runner, "sample.png", new PngWriter().solid(10, 10, SAMPLE, options));
        return probe.at(page, 5, 5).rgb;
    }

    jpeg(runner, profile) {
        const page = this.page(runner, "sample.jpg", new JpegWriter().solid(SAMPLE, profile));
        const record = page.images()[0];
        const decoded = page.colorAt(4, 4);
        // The samples of an image that is embedded as it is are read here, since the helper does not decode JPEG.
        const embedded = record.stream.filters().includes("DCTDecode");
        return probe.convert(probe.space(page, record), embedded ? this.plain() : decoded);
    }

    plain() {
        return SAMPLE.map((value) => value / 255);
    }
}

const suite = new SpecSuite("css-color-4-opacity");
const probe = new ColorProbe();
const layers = new Layers();
const images = new Images();

suite.test("color", "is the fill color of the text, with its alpha (§3.2)", (runner) => {
    const page = layers.page(runner, "<r><a>x</a><b>y</b></r>", "a { color: rgb(255 0 0 / 0.5) } b { color: #0000ff80 }");
    const [first] = page.find("x").glyphs;
    const [second] = page.find("y").glyphs;
    Expect.color(first.color.rgb, "#ff0000", "first");
    Expect.near(layers.total(first), 0.5, "alpha", 0.005);
    Expect.color(second.color.rgb, "#0000ff", "second");
    Expect.near(layers.total(second), 128 / 255, "hexadecimal alpha", 0.005);
});

suite.test("color", "the initial value is CanvasText (§3.2)", (runner) => {
    const initial = probe.painted(runner, "background: currentcolor");
    const named = probe.painted(runner, "background: CanvasText");
    Expect.color(initial.rgb, named.rgb, "CanvasText");
});

suite.test("color", "is the initial color of the borders and of the emphasis marks (§3.2, §6.4)", (runner) => {
    const page = probe.box(runner, "color: #ff0000; border: 10px solid; box-sizing: border-box");
    for (const [x, y] of [[50, 5], [95, 50], [50, 95], [5, 50]]) {
        Expect.color(probe.at(page, x, y).rgb, "#ff0000", "border at " + x + ", " + y);
    }
    const marks = layers.page(runner, "<r><a>x</a></r>", "a { display: block; color: #ff0000; line-height: 60px; text-emphasis: dot }");
    assert.equal(marks.glyphs("#ff0000").length + marks.fills("#ff0000").length, 2, "the letter and its mark");
});

suite.test(["color", "opacity"], "take the CSS-wide keywords (§3.2, §3.3)", (runner) => {
    const color = (value) => layers.page(runner, "<r><a><b>x</b></a></r>", "a { color: #ff0000 } b { color: #0000ff; color: " + value + " }")
        .find("x").glyphs[0].color.rgb;
    for (const value of ["inherit", "unset", "revert", "revert-layer"]) {
        Expect.color(color(value), "#ff0000", "color: " + value);
    }
    Expect.color(color("initial"), probe.painted(runner, "background: CanvasText").rgb, "color: initial");
    const opacity = (value) => layers.total(layers.page(runner, "<r><a><b/></a></r>", "a { display: block; opacity: 0.5 } "
        + "b { display: block; height: 20px; background: #ff0000; opacity: 0.2; opacity: " + value + " }").fills("#ff0000")[0]);
    Expect.near(opacity("inherit"), 0.25, "opacity: inherit", 0.005);
    for (const value of ["initial", "unset", "revert", "revert-layer"]) {
        Expect.near(opacity(value), 0.5, "opacity: " + value, 0.005);
    }
});

suite.test("color", "does not change the palette of a color font (§3.2)", (runner) => {
    const [left, right] = layers.halves(runner, 1, "color: #0000ff");
    Expect.color(left, "#ff0000", "first palette entry");
    Expect.color(right, "#00ff00", "second palette entry");
});

suite.test("color", "paints the layers of a color font that ask for the text color (§3.2)", (runner) => {
    // The palette entry 0xFFFF of the COLR table stands for the foreground color.
    const [left, right] = layers.halves(runner, 0xffff, "color: #0000ff");
    Expect.color(left, "#ff0000", "palette entry");
    Expect.color(right, "#0000ff", "foreground color");
});

suite.test("color", "does not change images (§3.2)", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>", css: "a { display: block; color: #0000ff; content: url(red.png) }",
        files: { "red.png": new PngWriter().solid(10, 10, [255, 0, 0]) }
    }).page();
    Expect.color(probe.at(page, 5, 5).rgb, "#ff0000", "image");
});

suite.test("opacity", "the initial value is 1 (§3.3)", (runner) => {
    const page = layers.page(runner, "<r><a/></r>", "a { display: block; height: 20px; background: #ff0000 }");
    assert.equal(layers.total(page.fills("#ff0000")[0]), 1);
});

suite.test("opacity", "is applied after the element is painted, so that a child still hides the background (§3.3)", (runner) => {
    const page = layers.page(runner, "<r><g><a/></g></r>", "g { display: block; width: 100px; height: 100px; background: #ff0000; opacity: 0.5 } "
        + "a { display: block; width: 100px; height: 50px; background: #0000ff }");
    const back = page.fills("#ff0000")[0];
    const front = page.fills("#0000ff")[0];
    // Only one transparency group for both gives the blue over white with no red in it.
    assert.ok(back.groups.length > 0 && layers.group(back) === layers.group(front), "both are in the same group");
    Expect.near(layers.group(back).alpha, 0.5, "alpha of the group", 0.005);
    assert.ok(back.alpha === 1 && front.alpha === 1, "opaque inside the group");
    assert.ok(front.order > back.order, "the child is above");
});

suite.test("opacity", "overlapping glyphs are one group, unlike with a translucent color (§3.3)", (runner) => {
    const text = (css) => layers.page(runner, "<r><a>xxxx</a></r>", "a { display: block; letter-spacing: -8px; " + css + " }").of("glyph");
    const grouped = text("color: #ff0000; opacity: 0.5");
    assert.equal(grouped.length, 4);
    assert.ok(grouped.every((glyph) => glyph.alpha === 1 && layers.group(glyph) !== undefined && layers.group(glyph) === layers.group(grouped[0])),
        "one group of opaque glyphs");
    Expect.near(layers.group(grouped[0]).alpha, 0.5, "group alpha", 0.005);
    for (const glyph of text("color: rgb(255 0 0 / 0.5)")) {
        Expect.near(glyph.alpha, 0.5, "alpha of each glyph", 0.005);
        Expect.near(glyph.groupAlpha, 1, "no group alpha", 0.005);
    }
});

suite.test("opacity", "multiplies the alpha of the colors inside the element (§3.3)", (runner) => {
    const page = layers.page(runner, "<r><a/></r>", "a { display: block; height: 20px; background: rgb(255 0 0 / 0.5); opacity: 0.5 }");
    Expect.near(layers.total(page.fills("#ff0000")[0]), 0.25, "product", 0.005);
});

suite.test("opacity", "applies to inline boxes, borders, ::after and images (§3.3)", (runner) => {
    const inline = layers.page(runner, "<r>x<a>y</a></r>", "a { color: #ff0000; background: #0000ff; opacity: 0.5 }");
    Expect.near(layers.total(inline.find("y").glyphs[0]), 0.5, "inline text", 0.005);
    Expect.near(layers.total(inline.fills("#0000ff")[0]), 0.5, "inline background", 0.005);
    Expect.near(layers.total(inline.find("x").glyphs[0]), 1, "text outside", 0.005);
    const border = probe.at(probe.box(runner, "border: 10px solid #ff0000; opacity: 0.5"), 5, 50);
    Expect.near(border.alpha, 0.5, "border", 0.005);
    const after = layers.page(runner, "<r><a>x</a></r>", "a::after { content: \"y\"; opacity: 0.5 }");
    Expect.near(layers.total(after.find("y").glyphs[0]), 0.5, "::after", 0.005);
    Expect.near(layers.total(after.find("x").glyphs[0]), 1, "beside ::after", 0.005);
    const image = runner.render({
        xml: "<r><a/></r>", css: "a { display: block; content: url(red.png); opacity: 0.5 }",
        files: { "red.png": new PngWriter().solid(10, 10, [255, 0, 0]) }
    }).page().images()[0];
    Expect.near(layers.total(image), 0.5, "image", 0.005);
});

suite.test("opacity", "a transparent element keeps its place (§3.3)", (runner) => {
    const page = layers.page(runner, "<r><a>hidden</a><b/></r>", "a { display: block; height: 40px; background: #ff0000; opacity: 0 } "
        + "b { display: block; height: 20px; background: #0000ff }");
    assert.equal(layers.visible(page.of("glyph")).length, 0, "no visible text");
    assert.equal(layers.visible(page.fills("#ff0000")).length, 0, "no visible background");
    Expect.near(page.box("#0000ff").y, 40, "the next block");
});

suite.test("opacity", "a float inside an inline box is in its group (§3.3)", (runner) => {
    const page = layers.page(runner, "<r><a>x<b/></a></r>", "a { opacity: 0.5 } b { float: left; width: 50px; height: 50px; background: #ff0000 }");
    Expect.near(layers.total(page.fills("#ff0000")[0]), 0.5, "float", 0.005);
});

suite.test("opacity", "applies to table cells, list markers and flex items (§3.3)", (runner) => {
    const cell = layers.page(runner, "<r><t><w><c/><d/></w></t></r>", "t { display: table; border-spacing: 0 } w { display: table-row } "
        + "c, d { display: table-cell; width: 50px; height: 20px; background: #ff0000; opacity: 0.5 } d { background: #0000ff; opacity: 1 }");
    Expect.near(layers.total(cell.fills("#ff0000")[0]), 0.5, "cell", 0.005);
    Expect.near(layers.total(cell.fills("#0000ff")[0]), 1, "next cell", 0.005);
    const item = layers.page(runner, "<r><f><a/></f></r>", "f { display: flex } a { width: 50px; height: 20px; background: #ff0000; opacity: 0.5 }");
    Expect.near(layers.total(item.fills("#ff0000")[0]), 0.5, "flex item", 0.005);
    const list = layers.page(runner, "<r><l>x</l></r>", "l { display: list-item; margin-left: 100px; list-style-type: decimal; opacity: 0.5 }");
    assert.ok(list.of("glyph").length >= 2, "the marker and the text");
    for (const glyph of list.of("glyph")) {
        Expect.near(layers.total(glyph), 0.5, "marker and text", 0.005);
    }
});

suite.test("opacity", "a positioned element follows its z-index and auto is a stacking context at level 0 (§3.3)", (runner) => {
    const top = (css) => layers.page(runner, "<r><a><c/></a><b/></r>", "a, b { display: block; position: relative; width: 100px; height: 40px;"
        + " background: #ff0000 } a { opacity: 0.99 } b { margin-top: -40px; background: #0000ff } c { display: none } " + css);
    Expect.color(top("a { z-index: 1 }").colorAt(50, 20), "#ff0000", "z-index 1 is above");
    Expect.color(top("a { z-index: -1 }").colorAt(50, 20), "#0000ff", "z-index -1 is below");
    Expect.color(top("").colorAt(50, 20), "#0000ff", "auto is in the order of the document");
    const child = "c { display: block; position: relative; height: 40px; background: #00ff00; ";
    Expect.color(top(child + "z-index: 5 }").colorAt(50, 20), "#0000ff", "a high z-index does not leave the element");
    Expect.color(top("b { display: none } " + child + "z-index: -5 }").colorAt(50, 20), "#00ff00", "nor does a negative one");
});

suite.test("opacity", "an element that is not positioned is painted as if it were, with z-index 0 (§3.3)", (runner) => {
    const color = (css) => layers.page(runner, "<r><a/><b/></r>", "a, b { display: block; width: 100px; height: 40px; background: #ff0000 } "
        + "b { margin-top: -40px; background: #0000ff } a { opacity: 0.99 } " + css).colorAt(50, 20);
    Expect.color(color("b { position: relative }"), "#0000ff", "a later positioned box is above");
    Expect.color(color("a { z-index: 5 } b { position: relative }"), "#0000ff", "z-index does not apply to it");
    Expect.color(color("b { opacity: 0.99 }"), "#0000ff", "a later box with opacity is above");
    Expect.color(color("b { position: relative; z-index: -1 }"), "#ff0000", "a negative box is below");
});

suite.test("opacity", "the value 1 makes no stacking context (§3.3)", (runner) => {
    const page = layers.page(runner, "<r><a><c/></a></r>", "a { display: block; width: 100px; height: 40px; background: #ff0000; opacity: 1 } "
        + "c { display: block; position: relative; z-index: -1; height: 40px; background: #0000ff }");
    Expect.color(page.colorAt(50, 20), "#ff0000", "the negative child goes below the background");
});

suite.test("opacity", "does not change the painting order of SVG elements (§3.3)", (runner) => {
    const page = layers.page(runner, "<r><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"100\">"
        + "<rect width=\"100\" height=\"100\" fill=\"#ff0000\" opacity=\"0.5\"/><rect width=\"100\" height=\"50\" fill=\"#0000ff\"/></svg></r>",
        "svg { display: block }");
    Expect.color(page.colorAt(50, 25), "#0000ff", "the later rectangle is above");
    Expect.near(layers.total(page.fills("#ff0000")[0]), 0.5, "opacity of the first", 0.005);
    Expect.near(layers.total(page.fills("#0000ff")[0]), 1, "opacity of the second", 0.005);
});

suite.test("color", "a translucent color is composited over what is below (§10.13)", (runner) => {
    const page = layers.page(runner, "<r><g><a/></g></r>", "g { display: block; width: 100px; height: 100px; background: rgb(100% 0% 0%) } "
        + "a { display: block; width: 100px; height: 50px; background: rgb(0% 0% 100% / 25%) }");
    Expect.color(page.seenAt(50, 25), [0.75, 0, 0.25], "a quarter of blue over red");
    Expect.color(page.seenAt(50, 75), "#ff0000", "red alone");
});

suite.test("color", "GrayText and AccentColorText are readable (§6.2)", (runner) => {
    const painted = (value) => probe.painted(runner, "background: " + value).rgb;
    for (const background of ["Canvas", "ButtonFace", "Field"]) {
        assert.ok(layers.contrast(painted("GrayText"), painted(background)) > 1.5, "GrayText on " + background);
    }
    for (const accent of ["yellow", "navy", "white", "black"]) {
        const text = probe.painted(runner, "accent-color: " + accent + "; background: AccentColorText").rgb;
        assert.ok(layers.contrast(text, painted(accent)) >= 4.5, "AccentColorText on " + accent);
    }
});

suite.test("color", "the currentcolor examples of §6.4", (runner) => {
    const box = probe.box(runner, "color: red; background-color: currentcolor");
    Expect.color(probe.at(box, 50, 50).rgb, "#ff0000", "background of the text color");
    const page = layers.page(runner, "<r><p>Some <s>really</s> text</p></r>", "p { display: block; color: black; line-height: 60px; "
        + "text-emphasis: dot } s { color: red }");
    const letters = (color) => page.glyphs(color).filter((glyph) => /[A-Za-z]/.test(glyph.text)).length;
    const marks = (color) => page.glyphs(color).filter((glyph) => glyph.text.trim() !== "" && !/[A-Za-z]/.test(glyph.text)).length;
    assert.deepEqual([letters("#000000"), marks("#000000")], [8, 8], "black letters and marks");
    assert.deepEqual([letters("#ff0000"), marks("#ff0000")], [6, 6], "red letters and marks");
});

suite.test("color", "currentcolor is not restricted to sRGB (§6.4)", (runner) => {
    for (const value of ["color(display-p3 0.5 0.6 0.7)", "lab(50 20 30)", "oklch(0.6 0.1 200 / 0.5)", "color(display-p3 0 1 0)"]) {
        const direct = probe.painted(runner, "background: " + value);
        const current = probe.painted(runner, "color: " + value + "; background: currentcolor");
        Expect.color(current.rgb, direct.rgb, value, 0.002);
        Expect.near(current.alpha, direct.alpha, value + " alpha", 0.002);
    }
});

suite.test("color", "an image with an embedded ICC profile is in the space of that profile (§3.4)", (runner) => {
    const profile = images.wide();
    const expected = new IccReader(profile).toSrgb(images.plain());
    Expect.color(images.png(runner, { chunks: images.embedded(profile) }), expected, "PNG", 0.015);
    Expect.color(images.jpeg(runner, profile), expected, "JPEG", 0.015);
});

suite.test("color", "the tag that counts is the one the image format says, in PNG the cICP chunk before the profile (§3.4)", (runner) => {
    // 1, 13, 0 and 1 are the code points of sRGB in ITU-T H.273.
    const both = images.png(runner, { cicp: [1, 13, 0, 1], chunks: images.embedded(images.wide()) });
    Expect.color(both, images.plain(), "sRGB code points", 0.015);
});

suite.test("color", "an image tagged as sRGB and an untagged one are the same (§3.4, §3.5)", (runner) => {
    Expect.color(images.png(runner, { chunks: [["sRGB", Buffer.from([0])]] }), images.plain(), "sRGB chunk", 0.015);
    Expect.color(images.png(runner, {}), images.plain(), "untagged PNG", 0.015);
    Expect.color(images.jpeg(runner), images.plain(), "untagged JPEG", 0.015);
});

suite.test("color", "an image with an invalid profile is untagged (§3.4)", (runner) => {
    const garbage = Buffer.from("this is not a color profile", "latin1");
    Expect.color(images.png(runner, { chunks: images.embedded(garbage) }), images.plain(), "PNG", 0.015);
    Expect.color(images.jpeg(runner, garbage), images.plain(), "JPEG", 0.015);
});
