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
import { BitmapTables } from "../support/BitmapTables.mjs";
import { ColorTables } from "../support/ColorTables.mjs";
import { Compositor } from "../support/Compositor.mjs";
import { Expect } from "../support/Expect.mjs";
import { FontProbe } from "../support/FontProbe.mjs";
import { JpegWriter } from "../support/JpegWriter.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const [R, L, B, Y] = ["#ff0000", "#00ff00", "#0000ff", "#ffff00"];
const TEXT = "#008080";
const NONE = null;
const png = new PngWriter();
const QUARTERS = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0]];
// An image from 100 to 500 units in x and from 200 to 600 in y, with its four quarters in their places.
const PLACED = [[110, 590, R], [490, 590, L], [110, 210, B], [490, 210, Y], [50, 400, NONE], [550, 400, NONE], [300, 100, NONE], [300, 650, NONE]];
// The same place in a strike of 100 pixels per em: 40 by 40 pixels, 10 from the origin, with the top at 60.
const SMALL = [40, 40, 10, 60, 100];
const BIG = [40, 40, 10, 60, 100, -20, 30, 100];

class BitmapCases {
    font(tables, options = {}) {
        const letters = Array.from({ length: 12 }, (unused, i) => i + 1);
        return new OpenTypeFont({
            advances: Object.fromEntries(letters.map((glyph) => [glyph, 1000])), ...options,
            outlines: { ...Object.fromEntries(letters.map((glyph) => [glyph, Buffer.alloc(0)])), ...options.outlines }, tables
        });
    }

    document(runner, font, text = "A", css = "") {
        return probe.render(runner, font, text, "color: " + TEXT + "; " + css, { extra: "@page { size: 3000px 200px }" });
    }

    look(runner, font, text, css) {
        return new Compositor(this.document(runner, font, text, css));
    }

    sbix(strikes, options) {
        return this.font({ "sbix": BitmapTables.sbix(13, strikes) }, options);
    }

    color(...strikes) {
        return this.font(BitmapTables.color(strikes));
    }

    raw(width, height, pixel) {
        // Blue, green, red and alpha, the colors multiplied by the alpha.
        const data = [];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const [r, g, b, a = 255] = pixel(x, y);
                data.push(...[b, g, r].map((value) => Math.round((value * a) / 255)), a);
            }
        }
        return Buffer.from(data);
    }

    quarter(x, y) {
        return QUARTERS[(y < 20 ? 0 : 2) + (x < 20 ? 0 : 1)];
    }

    solid(color) {
        return png.solid(40, 40, color);
    }
}

const suite = new SpecSuite("opentype-bitmap");
const cases = new BitmapCases();
const probe = new FontProbe();

suite.test("sbix", "places a graphic by its origin offsets", (runner) => {
    // With 1000 pixels per em a pixel is one font unit.
    const image = png.quadrants(400, QUARTERS);
    const font = cases.sbix([{ ppem: 1000, glyphs: { 1: [100, 200, "png ", image], 2: [0, -100, "png ", image] } }]);
    const canvas = cases.look(runner, font, "AB");
    canvas.check(PLACED, "offset 100,200");
    canvas.check([[10, 290, R], [390, -90, Y], [450, 100, NONE], [200, 350, NONE]], "offset 0,-100", 1);
});

suite.test("sbix", "scales a strike to the font size", (runner) => {
    const font = cases.sbix([{ ppem: 100, glyphs: { 1: [0, 0, "png ", png.quadrants(40, QUARTERS)] } }]);
    cases.look(runner, font).check([[10, 390, R], [390, 390, L], [10, 10, B], [390, 10, Y], [450, 200, NONE], [200, 450, NONE]], "40 of 100 pixels");
    const box = cases.document(runner, font, "A", "font-size: 50px").page().images()[0].box;
    Expect.near(box.width, 20, "width at half the size");
    Expect.near(box.height, 20, "height at half the size");
});

suite.test("sbix", "measures the offsets from the corner of the outline when there is one, and does not draw it", (runner) => {
    const font = cases.sbix([{ ppem: 1000, glyphs: { 1: [40, 90, "png ", png.quadrants(400, QUARTERS)] } }],
        { outlines: { 1: ColorTables.rectangle(60, 110, 950, 790) } });
    cases.look(runner, font).check([...PLACED, [900, 700, NONE]], "outline from 60,110");
});

suite.test("sbix", "uses the graphic of another glyph for the type dupe", (runner) => {
    const image = png.quadrants(400, QUARTERS);
    const font = cases.sbix([{ ppem: 1000, glyphs: { 1: [100, 200, "dupe", BitmapTables.words(2)], 2: [100, 200, "png ", image] } }]);
    cases.look(runner, font).check(PLACED, "dupe");
});

suite.test("sbix", "takes JPEG graphics", (runner) => {
    const font = cases.sbix([{ ppem: 16, glyphs: { 1: [0, 0, "jpg ", new JpegWriter().solid([255, 0, 0])] } }]);
    const images = cases.document(runner, font).page().images();
    assert.equal(images.length, 1, "one image");
    Expect.box(images[0].box, { x: 0, y: 30, width: 50, height: 50 }, "8 of 16 pixels");
});

suite.test("sbix", "draws a graphic from any strike, and the outline of a glyph that has none", (runner) => {
    const strike = (glyph, ppem, color) => ({ ppem, glyphs: { [glyph]: [0, 0, "png ", cases.solid(color)] } });
    const font = cases.sbix([strike(1, 50, [255, 0, 0]), strike(2, 100, [0, 0, 255])], { outlines: { 3: ColorTables.rectangle(0, 0, 500, 500) } });
    const canvas = cases.look(runner, font, "ABC");
    canvas.check([[700, 700, R], [850, 400, NONE]], "first strike, 40 of 50 pixels");
    canvas.check([[300, 300, B], [450, 200, NONE]], "second strike, 40 of 100 pixels", 1);
    canvas.check([[450, 450, TEXT], [550, 200, NONE]], "no graphic", 2);
});

suite.test("sbix", "advances by hmtx", (runner) => {
    const image = cases.solid([255, 0, 0]);
    const font = cases.sbix([{ ppem: 100, glyphs: { 1: [0, 0, "png ", image], 2: [0, 0, "png ", image] } }], { advances: { 1: 700, 2: 700 } });
    cases.look(runner, font, "AB").check([[200, 200, R], [650, 200, NONE], [750, 200, R], [1050, 200, R], [1150, 200, NONE]], "700 units");
});

suite.test("CBDT", "places PNG data by small, big and shared metrics", (runner) => {
    const image = png.quadrants(40, QUARTERS);
    for (const [message, subtable] of [["format 17", { format: 1, image: 17, glyphs: { 1: BitmapTables.png(SMALL, image) } }],
        ["format 18", { format: 1, image: 18, glyphs: { 1: BitmapTables.png(BIG, image) } }],
        ["format 19", { format: 2, image: 19, metrics: BIG, glyphs: { 1: BitmapTables.png([], image) } }]]) {
        cases.look(runner, cases.color({ ppem: 100, subtables: [subtable] })).check(PLACED, message);
    }
});

suite.test("CBDT", "scales the pixels of each direction to the font size", (runner) => {
    const subtables = [{ format: 1, image: 17, glyphs: { 1: BitmapTables.png(SMALL, png.quadrants(40, QUARTERS)) } }];
    // Half as many pixels per em horizontally make the image twice as wide: from 200 to 1000 units.
    cases.look(runner, cases.color({ ppem: [50, 100], subtables })).check([[210, 590, R], [990, 590, L], [210, 210, B], [990, 210, Y], [150, 400, NONE],
        [500, 650, NONE]], "50 by 100 pixels per em");
});

suite.test("CBDT", "holds uncompressed pixels as premultiplied blue, green, red and alpha", (runner) => {
    const pixels = cases.raw(40, 40, cases.quarter);
    for (const [message, subtable] of [["format 1", { format: 1, image: 1, glyphs: { 1: Buffer.concat([BitmapTables.bytes(...SMALL), pixels]) } }],
        ["format 2", { format: 1, image: 2, glyphs: { 1: Buffer.concat([BitmapTables.bytes(...SMALL), pixels]) } }],
        ["format 5", { format: 2, image: 5, metrics: BIG, glyphs: { 1: pixels } }],
        ["format 6", { format: 1, image: 6, glyphs: { 1: Buffer.concat([BitmapTables.bytes(...BIG), pixels]) } }],
        ["format 7", { format: 1, image: 7, glyphs: { 1: Buffer.concat([BitmapTables.bytes(...BIG), pixels]) } }]]) {
        cases.look(runner, cases.color({ ppem: 100, subtables: [subtable] })).check(PLACED, message);
    }
    // The example of the chapter: full green, half translucent, is 00 80 00 80.
    const green = Buffer.concat(Array.from({ length: 1600 }, () => Buffer.from([0, 0x80, 0, 0x80])));
    const half = cases.color({ ppem: 100, subtables: [{ format: 2, image: 5, metrics: BIG, glyphs: { 1: green } }] });
    cases.look(runner, half).check([[300, 400, L, 0.5], [550, 400, NONE]], "translucent");
});

suite.test("CBDT", "composes a glyph from the bitmaps of others", (runner) => {
    const block = (color) => Buffer.concat([BitmapTables.bytes(20, 20, 0, 20, 100), cases.raw(20, 20, () => color)]);
    const parts = { format: 1, image: 1, glyphs: { 5: block(QUARTERS[0]), 6: block(QUARTERS[1]) } };
    const list = [[5, 0, 0], [6, 20, 20]];
    for (const [image, metrics] of [[8, SMALL], [9, BIG]]) {
        const composite = { format: 1, image, glyphs: { 1: BitmapTables.components(metrics, list) } };
        cases.look(runner, cases.color({ ppem: 100, subtables: [composite, parts] })).check([[110, 590, R], [290, 410, R], [310, 390, L], [490, 210, L],
            [400, 500, NONE], [200, 300, NONE]], "format " + image);
    }
});

suite.test("CBLC", "finds the data of a glyph in every format of index subtable", (runner) => {
    const colors = [[255, 0, 0], [0, 0, 255], [0, 255, 0]];
    for (const format of [1, 2, 3, 4, 5]) {
        const shared = format === 2 || format === 5;
        // Formats 2 and 5 need data of one size, which uncompressed pixels have. Format 2 has no gaps.
        const data = (color) => (shared ? cases.raw(40, 40, () => color) : BitmapTables.png(SMALL, cases.solid(color)));
        const ids = format === 2 ? [1, 2, 3] : [1, 2, 4];
        const glyphs = Object.fromEntries(ids.map((id, i) => [id, data(colors[i])]));
        const canvas = cases.look(runner, cases.color({ ppem: 100, subtables: [{ format, image: shared ? 5 : 17, metrics: BIG, glyphs }] }), "ABCD");
        [R, B, L].forEach((color, i) => canvas.check([[300, 400, color], [50, 400, NONE]], "format " + format + ", glyph " + ids[i], ids[i] - 1));
        if (format !== 2) {
            canvas.check([[300, 400, NONE]], "format " + format + ", the glyph left out", 2);
        }
    }
});

suite.test("CBLC", "has several ranges in a strike and several strikes", (runner) => {
    const one = (glyph, color, metrics = SMALL) => ({ format: 1, image: 17, glyphs: { [glyph]: BitmapTables.png(metrics, cases.solid(color)) } });
    const font = cases.color({ ppem: 100, subtables: [one(1, [255, 0, 0]), one(3, [0, 0, 255])] }, { ppem: 50, subtables: [one(2, [0, 255, 0],
        [40, 40, 0, 40, 50])] });
    const canvas = cases.look(runner, font, "ABC");
    canvas.check([[300, 400, R], [550, 400, NONE]], "first range");
    canvas.check([[50, 50, L], [750, 750, L], [850, 400, NONE]], "a glyph of the strike of 50 pixels per em", 1);
    canvas.check([[300, 400, B], [550, 400, NONE]], "second range", 2);
});

suite.test("CBDT", "places vertical text by the vertical metrics", (runner) => {
    const image = png.quadrants(40, QUARTERS);
    // The block is as wide as its only line, 100px, at the left edge of its parent, so the vertical origin is at 50px and at the
    // top of the page. The left edge of the image is 20px before the origin and its top edge 30px below it.
    const small = [40, 40, 30, -20, 100];
    for (const [message, strike] of [["big metrics", { ppem: 100, subtables: [{ format: 1, image: 18, glyphs: { 1: BitmapTables.png(BIG, image) } }] }],
        ["small vertical metrics", { ppem: 100, flags: 2, subtables: [{ format: 1, image: 17, glyphs: { 1: BitmapTables.png(small, image) } }] }]]) {
        const page = cases.document(runner, cases.color(strike), "A", "writing-mode: vertical-rl; text-orientation: upright").page();
        assert.equal(page.images().length, 1, message);
        Expect.box(page.images()[0].box, { x: 30, y: 30, width: 40, height: 40 }, message);
    }
});

suite.test("CBDT", "leaves the outline to a glyph without a bitmap", (runner) => {
    const tables = BitmapTables.color([{ ppem: 100, subtables: [{ format: 1, image: 17, glyphs: { 1: BitmapTables.png(SMALL, cases.solid([255, 0, 0])) } }] }]);
    const canvas = cases.look(runner, cases.font(tables, { outlines: { 2: ColorTables.rectangle(0, 0, 500, 500) } }), "AB");
    canvas.check([[300, 400, R]], "bitmap");
    canvas.check([[250, 250, TEXT], [600, 250, NONE]], "outline", 1);
});
