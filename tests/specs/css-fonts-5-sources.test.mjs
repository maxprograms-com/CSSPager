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
import { CffFont } from "../support/CffFont.mjs";
import { Expect } from "../support/Expect.mjs";
import { FontContainers } from "../support/FontContainers.mjs";
import { FontProbe } from "../support/FontProbe.mjs";
import { Packed } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { Outline } from "../support/Outline.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { VariationTables } from "../support/VariationTables.mjs";

const RED = "#ff0000";
const CUBIC = 0x80;

const TECHS = ["features-opentype", "features-aat", "features-graphite", "color-COLRv0", "color-COLRv1", "color-SVG", "color-sbix", "color-CBDT", "variations",
    "palettes", "incremental", "variations-avarv2", "variations-varcv1", "cubic-glyf", "glyph-id-24bit"];

class SourceCases {
    constructor() {
        // The widths of A, 35 and 50 pixels, tell the two files apart.
        this.first = new OpenTypeFont().build();
        this.second = new OpenTypeFont({ advances: { 1: 500 } }).build();
    }

    width(runner, files, body, css = "") {
        return runner.render({
            xml: "<r><a>A</a></r>", files,
            css: "@font-face { font-family: F; " + body + " } a { display: block; font-family: F, Mono; font-size: 100px; line-height: 100px; " + css + " }"
        }).page().of("glyph")[0].width;
    }

    supports(runner, tech) {
        const page = runner.render({
            xml: "<r><a/></r>", css: "a { display: block; height: 10px; background: #ff0000 } @supports font-tech(" + tech + ") { a { background: #00ff00 } }"
        }).page();
        return page.has("#00ff00");
    }

    remapped() {
        // Only the second axis changes the advance, and avar gives it the value of the first one.
        const store = VariationTables.store(2, [[[0, 1, 1], [0, 0, 0]]], [{ used: [0], rows: [[0], [16384]] }]);
        const map = VariationTables.indexMap([[0, 0], [0, 1]], 1, 1);
        const widths = VariationTables.store(2, [[[0, 0, 0], [0, 1, 1]]], [{ used: [0], rows: [[400]] }]);
        return new OpenTypeFont({
            tables: {
                "fvar": VariationTables.fvar([["AAAA", 0, 0, 100], ["BBBB", 0, 0, 100]]),
                "avar": Packed.pack(2, 0, 0, 0, Packed.far(map), Packed.far(store)),
                "HVAR": VariationTables.hvar(widths, VariationTables.indexMap([[0, 0]], 1, 1))
            }
        }).build();
    }

    composite() {
        // The VARC table draws glyph 1, which has no outline of its own, as glyph 2 moved 100 units to the right.
        const record = Buffer.from([0x10, 0, 2, 0, 100]);
        const none = Packed.far(undefined);
        const table = Packed.pack(1, 0, Packed.far(Packed.coverage([1])), none, none, none, Packed.far(CffFont.index([record], true)));
        return new OpenTypeFont({ outlines: { 1: Buffer.alloc(0) }, tables: { "VARC": table } }).build();
    }

    simple(points) {
        // One contour of points, each with x, y and its flags: 1 is on the curve, 0 off it and 0x80 off it in a cubic segment.
        const maker = new OpenTypeFont();
        const steps = (axis) => points.map((point, i) => point[axis] - (i === 0 ? 0 : points[i - 1][axis]));
        const limits = [Math.min, Math.max].flatMap((limit) => [0, 1].map((axis) => limit(...points.map((point) => point[axis]))));
        const data = Buffer.concat([maker.words(1, ...limits, points.length - 1, 0), Buffer.from(points.map((point) => point[2])), maker.words(...steps(0), ...steps(1))]);
        return data.length % 2 === 0 ? data : Buffer.concat([data, Buffer.alloc(1)]);
    }

    wide(count, glyphs) {
        // The tables with names in capitals replace the older ones. Each glyph has its character, its index, its advance and its outline.
        const maker = new OpenTypeFont();
        const metrics = Buffer.alloc(4 * count);
        const places = Buffer.alloc(4 * (count + 1));
        let end = 0;
        for (let i = 0; i < count; i++) {
            const glyph = glyphs.find((item) => item[1] === i);
            metrics.writeUInt16BE(glyph?.[2] ?? 1000, 4 * i);
            metrics.writeInt16BE(glyph?.[3].readInt16BE(2) ?? 0, 4 * i + 2);
            end += glyph?.[3].length ?? 0;
            places.writeUInt32BE(end, 4 * (i + 1));
        }
        const total = Buffer.alloc(3);
        total.writeUIntBE(count, 0, 3);
        return new OpenTypeFont({
            longOffsets: true, tables: {
                "glyf": undefined, "loca": undefined, "hmtx": undefined, "hhea": undefined, "maxp": undefined,
                "GLYF": Buffer.concat(glyphs.map((glyph) => glyph[3])), "LOCA": places, "HMTX": metrics,
                "HHEA": Buffer.concat([maker.longs(0x00010000), maker.words(800, -200, 0, 1000, 0, 0, 1000, 1, 0, 0, 0, 0, 0, 0, 0), maker.longs(count)]),
                "MAXP": Buffer.concat([maker.longs(0x00010000), total, maker.words(64, 8, 64, 8, 1, 0, 0, 0, 0, 0, 0, 8, 4)]),
                "cmap": maker.encodings([3, 10, maker.format12(glyphs.map(([code, index]) => [code, code, index]))])
            }
        }).build();
    }

    drawn(runner, font, tech, letter) {
        // Corner dashes make CSSPager draw the outlines itself.
        const page = new FontProbe().render(runner, font, letter, "color: blue; stroke-color: " + RED + "; stroke-width: 0.1px; stroke-dasharray: 2px 0.2px;"
            + " stroke-dash-corner: 2px", { face: "src: url(own.ttf) tech(" + tech + "), url(plain.ttf)", files: { "plain.ttf": this.first } }).page();
        return { outline: Outline.drawn(page, RED), width: page.of("glyph")[0]?.width };
    }
}

const suite = new SpecSuite("css-fonts-5-sources");
const cases = new SourceCases();

suite.test("@font-face / src", "uses a source only if its technology is supported, as @supports says (§4.2.1, §8.1)", (runner) => {
    const files = { "first.ttf": cases.first, "second.ttf": cases.second };
    for (const tech of TECHS) {
        const expected = cases.supports(runner, tech) ? 50 : 35;
        Expect.near(cases.width(runner, files, "src: url(second.ttf) tech(" + tech + "), url(first.ttf)"), expected, tech + " in a list");
        Expect.near(cases.width(runner, files, "src: url(first.ttf); src: url(second.ttf) tech(" + tech + ")"), expected, tech + " in a later descriptor");
    }
});

suite.test("@font-face / src", "needs every technology of a list (§4.2.1)", (runner) => {
    const files = { "first.ttf": cases.first, "second.ttf": cases.second };
    for (const tech of TECHS) {
        const expected = cases.supports(runner, "features-opentype") && cases.supports(runner, tech) ? 50 : 35;
        Expect.near(cases.width(runner, files, "src: url(second.ttf) format(truetype) tech(features-opentype, " + tech + "), url(first.ttf)"), expected, tech);
    }
});

suite.test("@font-face / src", "does not know the former names of the technologies (§13)", (runner) => {
    const files = { "first.ttf": cases.first, "second.ttf": cases.second };
    for (const source of ["tech(avar2)", "tech(feature-opentype)", "technology(features-opentype)", "tech(incremental-patch)"]) {
        Expect.near(cases.width(runner, files, "src: url(second.ttf) " + source + ", url(first.ttf)"), 35, source);
    }
});

suite.test("@font-face / src", "falls back to the compressed font without incremental transfer, as in the example (§4.2.1)", (runner) => {
    const files = { "fallback.woff2": FontContainers.woff2(cases.first), "raw.otf": cases.second };
    const found = cases.width(runner, files, "src: url(\"fallback.woff2\") format(\"woff2\"); src: url(\"raw.otf\") format(opentype) tech(incremental)");
    Expect.near(found, cases.supports(runner, "incremental") ? 50 : 35);
});

suite.test("@font-face / src", "loads a font with version 2 of avar only if it is supported, and then remaps its axes (§8.1)", (runner) => {
    const files = { "flex.woff2": FontContainers.woff2(cases.remapped()), "plain.woff2": FontContainers.woff2(cases.second) };
    const body = "src: url(flex.woff2) format(woff2) tech(variations, variations-avarv2), url(plain.woff2) format(woff2)";
    const supported = cases.supports(runner, "variations-avarv2");
    for (const [settings, expected] of [["\"AAAA\" 0", 35], ["\"AAAA\" 50", 55], ["\"AAAA\" 100", 75], ["\"AAAA\" 50, \"BBBB\" 25", 65],
        ["\"AAAA\" 100, \"BBBB\" 100", 75]]) {
        Expect.near(cases.width(runner, files, body, "font-variation-settings: " + settings), supported ? expected : 50, settings, 0.3);
    }
});

suite.test("@font-face / src", "takes the last descriptor with a supported source, as the two of the example of Roboto Flex (§4.2.1, §8.1)", (runner) => {
    const files = { "flex.woff2": FontContainers.woff2(cases.remapped()), "plain.woff2": FontContainers.woff2(cases.second) };
    const found = cases.width(runner, files, "src: url('flex.woff2') format(woff2) tech(variations, variations-avarv2);"
        + " src: url('plain.woff2') format(woff2) tech(variations)");
    assert.equal(cases.supports(runner, "variations"), true, "variations are supported");
    Expect.near(found, 50, "the second descriptor");
});

suite.test("@font-face / src", "loads a font with variable components only if they are supported, and then draws them (§8.1)", (runner) => {
    const face = "src: url(own.ttf) tech(variations-varcv1), url(plain.ttf)";
    const ink = new FontProbe().ink(runner, cases.composite(), "A", "", { face, files: { "plain.ttf": cases.first } });
    // Glyph 2 goes from 50 to 350 units, and glyph 1 of the plain font from 50 to 300.
    Expect.box(ink, cases.supports(runner, "variations-varcv1") ? { x: 15, width: 30 } : { x: 5, width: 25 }, "outline", 0.5);
});

suite.test("@font-face / src", "loads a font with cubic curves in GLYF only if they are supported, and then draws them (§8.1)", (runner) => {
    // A has one cubic segment; B only cubic points, with implied points between each pair; C a quadratic segment and a cubic one.
    const shapes = [
        ["A", 400, [[50, 0, 1], [50, 800, CUBIC], [350, 800, CUBIC], [350, 0, 1]], "M 50 0 C 50 800 350 800 350 0 Z"],
        ["B", 600, [[100, 600, CUBIC], [500, 600, CUBIC], [500, 100, CUBIC], [100, 100, CUBIC]],
            "M 100 350 C 100 600 500 600 500 350 C 500 100 100 100 100 350 Z"],
        ["C", 550, [[50, 0, 1], [50, 400, 0], [250, 400, 1], [400, 400, CUBIC], [500, 200, CUBIC], [500, 0, 1]],
            "M 50 0 C 50 266.67 116.67 400 250 400 C 400 400 500 200 500 0 Z"]
    ];
    const font = cases.wide(4, shapes.map(([letter, advance, points], i) => [letter.charCodeAt(0), i + 1, advance, cases.simple(points)]));
    const supported = cases.supports(runner, "cubic-glyf");
    shapes.forEach(([letter, advance, , path], i) => {
        // The glyphs of the plain font are rectangles from 50 units to 50 before their advance, which is 350, 400 and 450.
        const right = 300 + 50 * i;
        const plain = "M 50 0 L " + right + " 0 " + right + " 800 50 800 Z";
        const { outline, width } = cases.drawn(runner, font, "cubic-glyf", letter);
        Outline.same(outline, Outline.polygons(Outline.path(supported ? path : plain)), letter, 5);
        if (width !== undefined) {
            Expect.near(width, (supported ? advance : right + 50) / 10, letter + " advance");
        }
    });
});

suite.test("@font-face / src", "loads a font with more than 65535 glyphs only if they are supported, and then reaches them all (§8.1)", (runner) => {
    const rectangle = (right) => cases.simple([[50, 0, 1], [right, 0, 1], [right, 800, 1], [50, 800, 1]]);
    // Cut to 16 bits, the indexes of A and B would lead to the empty glyphs 0 and 1.
    const font = cases.wide(65538, [[0x41, 65536, 700, rectangle(650)], [0x42, 65537, 800, rectangle(750)]]);
    const supported = cases.supports(runner, "glyph-id-24bit");
    for (const [letter, wide, plain] of [["A", 650, 300], ["B", 750, 350]]) {
        const right = supported ? wide : plain;
        const { outline, width } = cases.drawn(runner, font, "glyph-id-24bit", letter);
        Outline.same(outline, Outline.polygons(Outline.path("M 50 0 L " + right + " 0 " + right + " 800 50 800 Z")), letter, 5);
        if (width !== undefined) {
            Expect.near(width, (right + 50) / 10, letter + " advance");
        }
    }
});
