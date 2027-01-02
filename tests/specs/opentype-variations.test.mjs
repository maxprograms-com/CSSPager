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
import { EmbeddedFont } from "../support/EmbeddedFont.mjs";
import { Expect } from "../support/Expect.mjs";
import { FontProbe } from "../support/FontProbe.mjs";
import { Context, GlyphDefinitions, LayoutTable, Packed, Substitution } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { Positioning } from "../support/Positioning.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { VariationTables } from "../support/VariationTables.mjs";

const AXIS = [["AAAA", 0, 0, 100]];
const TWO = [["AAAA", 0, 0, 100], ["BBBB", 0, 0, 100]];
const UP = [[0, 1, 1]];
const UPRIGHT = "writing-mode: vertical-rl; text-orientation: upright; height: 400px";

class VariationCases {
    font(axes, tables, options = {}) {
        return new OpenTypeFont({ ...options, tables: { "fvar": VariationTables.fvar(axes), ...tables } });
    }

    widths(axisCount, regions, deltas) {
        // The advance of every glyph changes by the same deltas, one for each region.
        const store = VariationTables.store(axisCount, regions, [{ used: regions.map((region, i) => i), rows: [deltas] }]);
        return VariationTables.hvar(store, VariationTables.indexMap([[0, 0]], 1, 1));
    }

    settings(values) {
        return "font-variation-settings: " + Object.entries(values).map(([tag, value]) => "\"" + tag + "\" " + value).join(", ");
    }

    advance(runner, font, values, text = "A") {
        return probe.glyphs(runner, font, text, Object.keys(values).length === 0 ? "" : this.settings(values))[0].width * 10;
    }

    outline(runner, font, values, content = "A") {
        const document = probe.render(runner, font, content, this.settings(values));
        const embedded = new EmbeddedFont(document, "Test");
        return embedded.points(embedded.glyphOf(document.page().of("glyph")[0].code));
    }

    points(runner, font, values, expected, message) {
        const found = this.outline(runner, font, values);
        assert.equal(found.length, expected.length, message + " number of points");
        expected.forEach(([x, y], i) => {
            Expect.near(found[i][0], x, message + " x of point " + i, 1);
            Expect.near(found[i][1], y, message + " y of point " + i, 1);
        });
    }

    shaped(glyphs, options = {}, tables = {}) {
        const { axes = AXIS, shared = [], long = false, ...rest } = options;
        const store = VariationTables.store(axes.length, [axes.map(() => [0, 1, 1])], [{ used: [0], rows: [[0]] }]);
        return this.font(axes, {
            "gvar": VariationTables.gvar(axes.length, 13, glyphs, shared, long),
            "HVAR": VariationTables.hvar(store, VariationTables.indexMap([[0, 0]], 1, 1)), ...tables
        }, rest);
    }

    substituted(records, axes = AXIS) {
        // Feature 0 turns A into glyph 5 by default; the feature variations offer lookups 1 and 2, glyphs 6 and 7.
        const lookups = [5, 6, 7].map((glyph) => Substitution.single({ 1: glyph }));
        const table = new LayoutTable({ features: [["test", [0]]], lookups, variations: VariationTables.features(records) });
        return this.font(axes, { "GSUB": table.build() });
    }

    chosen(runner, font, values) {
        return probe.indexes(runner, font, "A", "font-feature-settings: \"test\"; " + this.settings(values))[0];
    }
}

const suite = new SpecSuite("opentype-variations");
const cases = new VariationCases();
const probe = new FontProbe();

suite.test("Coordinate normalization", "maps the minimum, default and maximum to -1, 0 and 1 and clamps the rest", (runner) => {
    const font = cases.font([["AAAA", 100, 400, 900]], { "HVAR": cases.widths(1, [[[-1, -1, 0]], UP], [-300, 500]) });
    for (const [value, expected] of [[400, 350], [100, 50], [250, 200], [900, 850], [650, 600], [525, 475], [-50, 50], [2000, 850]]) {
        Expect.near(cases.advance(runner, font, { AAAA: value }), expected, "value " + value, 1.5);
    }
    Expect.near(cases.advance(runner, font, {}), 350, "an axis without a value takes its default", 1.5);
});

suite.test("avar", "changes the normalization as the example of the chapter does", (runner) => {
    const maps = [[-1, -1], [-0.75, -0.5], [0, 0], [0.4, 0.4], [0.6, 0.9], [1, 1]];
    const font = cases.font([["AAAA", 100, 400, 900]], {
        "avar": VariationTables.avar(maps), "HVAR": cases.widths(1, [[[-1, -1, 0]], UP], [-300, 1000])
    });
    for (const [normalized, final] of [[-1, -1], [-0.75, -0.5], [-0.5, -0.3333], [-0.25, -0.1667], [0, 0], [0.25, 0.25], [0.5, 0.65], [0.75, 0.9375],
        [1, 1]]) {
        const value = 400 + normalized * (normalized < 0 ? 300 : 500);
        Expect.near(cases.advance(runner, font, { AAAA: value }), 350 + final * (final < 0 ? 300 : 1000), "normalized " + normalized, 1.5);
    }
});

suite.test("avar", "changes nothing for an axis that lacks one of the three required maps", (runner) => {
    const font = cases.font(AXIS, { "avar": VariationTables.avar([[-1, -1], [0, 0], [0.5, 0.9]]), "HVAR": cases.widths(1, [UP], [400]) });
    Expect.near(cases.advance(runner, font, { AAAA: 50 }), 550, "1 to 1 is missing", 1.5);
});

suite.test("avar", "has a segment map for each axis in the order of fvar", (runner) => {
    const same = [[-1, -1], [0, 0], [1, 1]];
    const font = cases.font(TWO, {
        "avar": VariationTables.avar(same, [[-1, -1], [0, 0], [0.5, 0.25], [1, 1]]),
        "HVAR": cases.widths(2, [[[0, 1, 1], [0, 0, 0]], [[0, 0, 0], [0, 1, 1]]], [400, 400])
    });
    Expect.near(cases.advance(runner, font, { AAAA: 50 }), 550, "first axis", 1.5);
    Expect.near(cases.advance(runner, font, { BBBB: 50 }), 450, "second axis", 1.5);
});

suite.test("Interpolation", "rises and falls inside an intermediate region and stops at its ends", (runner) => {
    const font = cases.font(AXIS, { "HVAR": cases.widths(1, [[[0.2, 0.5, 0.9]]], [400]) });
    for (const [value, scalar] of [[0, 0], [10, 0], [20, 0], [35, 0.5], [50, 1], [70, 0.5], [90, 0], [100, 0]]) {
        Expect.near(cases.advance(runner, font, { AAAA: value }), 350 + 400 * scalar, "value " + value, 1.5);
    }
});

suite.test("Interpolation", "multiplies the scalars of the axes as the example of the chapter does", (runner) => {
    const font = cases.font(TWO, { "HVAR": cases.widths(2, [[[0.3, 0.7, 1], [0.15, 0.5, 1]]], [1000]) });
    Expect.near(cases.advance(runner, font, { AAAA: 50, BBBB: 35 }), 635.7, "0.5 x 0.571429", 1.5);
    Expect.near(cases.advance(runner, font, { AAAA: 50, BBBB: 10 }), 350, "out of the region on one axis", 1.5);
});

suite.test("Interpolation", "ignores an axis whose peak is zero and adds up all the regions that apply", (runner) => {
    const regions = [[[0, 1, 1], [0, 0, 0]], [[-1, 0, 1], [0, 1, 1]], [[0, 1, 1], [0, 1, 1]]];
    const font = cases.font(TWO, { "HVAR": cases.widths(2, regions, [200, 100, 50]) });
    Expect.near(cases.advance(runner, font, { AAAA: 100 }), 550, "first axis alone", 1.5);
    Expect.near(cases.advance(runner, font, { BBBB: 100 }), 450, "second axis alone", 1.5);
    Expect.near(cases.advance(runner, font, { AAAA: 100, BBBB: 100 }), 700, "all three regions", 1.5);
    // The scalars of the chapter for (0.2, 0.7): 0.2, 0.7 and 0.14.
    Expect.near(cases.advance(runner, font, { AAAA: 20, BBBB: 70 }), 350 + 40 + 70 + 7, "between", 1.5);
});

suite.test("Interpolation", "ignores an axis for which the region is not valid", (runner) => {
    const regions = [[[0, 1, 1], [0.8, 0.5, 1]], [[0, 1, 1], [-0.5, 0.5, 1]]];
    const font = cases.font(TWO, { "HVAR": cases.widths(2, regions, [100, 200]) });
    Expect.near(cases.advance(runner, font, { AAAA: 100 }), 650, "start after peak, and a region that crosses zero", 1.5);
});

suite.test("fvar", "takes the sizes of its records from the header", (runner) => {
    const store = cases.widths(2, [[[0, 0, 0], [0, 1, 1]]], [400]);
    const names = [[1, "Test"], [2, "Regular"], [4, "Test"], [6, "Test"], [256, "Axis"], [257, "Halfway"], [258, "Full"]];
    const strings = names.map(([, text]) => Buffer.from(text, "utf16le").swap16());
    let offset = 0;
    const records = names.map(([id], i) => {
        offset += strings[i].length;
        return [3, 1, 0x409, id, strings[i].length, offset - strings[i].length];
    });
    const table = Buffer.concat([Packed.pack(0, names.length, 6 + 12 * names.length, records), ...strings]);
    const font = new OpenTypeFont({
        tables: { "fvar": VariationTables.fvar(TWO, [[257, 0, 50], [258, 0, 100]], { axis: 4, instance: 6 }), "HVAR": store, "name": table }
    });
    Expect.near(cases.advance(runner, font, { BBBB: 100 }), 750, "second axis", 1.5);
    for (const [name, expected] of [["Halfway", 550], ["Full", 750]]) {
        const glyph = probe.glyphs(runner, font, "A", "", { face: "font-named-instance: \"" + name + "\"" })[0];
        Expect.near(glyph.width * 10, expected, name, 1.5);
    }
});

suite.test("fvar", "without axes leaves the font as a font that does not vary", (runner) => {
    const font = cases.font([], { "HVAR": cases.widths(1, [UP], [400]) });
    Expect.near(cases.advance(runner, font, { AAAA: 100 }), 350);
});

suite.test("Item variation store", "mixes 16-bit and 8-bit deltas and several subtables", (runner) => {
    const low = [[0, 1, 1], [0, 0, 0]];
    const high = [[0, 0, 0], [0, 1, 1]];
    const store = VariationTables.store(2, [low, high], [{ used: [1, 0], rows: [[300, -100], [-200, 50]], words: 1 }, undefined,
        { used: [0], rows: [[10], [20], [30]], words: 0 }]);
    const map = VariationTables.indexMap([[0, 0], [0, 0], [0, 1], [2, 2], [1, 0], [0xffff, 0xffff]], 16, 4);
    const font = cases.font(TWO, { "HVAR": VariationTables.hvar(store, map) });
    const at = (values, text) => cases.advance(runner, font, values, text);
    Expect.near(at({ AAAA: 100 }, "A"), 250, "glyph 1, region order of the subtable", 1.5);
    Expect.near(at({ BBBB: 100 }, "A"), 650, "glyph 1, a 16-bit delta", 1.5);
    Expect.near(at({ AAAA: 100, BBBB: 100 }, "B"), 250, "glyph 2, second row", 1.5);
    Expect.near(at({ AAAA: 100 }, "C"), 480, "glyph 3, third subtable", 1.5);
    Expect.near(at({ AAAA: 100 }, "D"), 500, "glyph 4, no subtable at that index", 1.5);
    Expect.near(at({ AAAA: 100, BBBB: 100 }, "E"), 550, "glyph 5, the index for no variation", 1.5);
});

suite.test("HVAR", "uses glyph indices when it has no map", (runner) => {
    const rows = Array.from({ length: 13 }, (unused, i) => [10 * i]);
    const store = VariationTables.store(1, [UP], [{ used: [0], rows }]);
    const font = cases.font(AXIS, { "HVAR": VariationTables.hvar(store) });
    Expect.near(cases.advance(runner, font, { AAAA: 100 }, "A"), 360, "glyph 1", 1.5);
    Expect.near(cases.advance(runner, font, { AAAA: 100 }, "L"), 1020, "glyph 12", 1.5);
});

suite.test("HVAR", "reads every entry size of its map and repeats the last entry", (runner) => {
    const store = VariationTables.store(1, [UP], [{ used: [0], rows: [[0], [100]] }, { used: [0], rows: [[200], [300]] }]);
    const entries = [[0, 0], [0, 1], [1, 0], [1, 1]];
    for (const [bits, size] of [[1, 1], [4, 1], [8, 2], [12, 2], [10, 3], [16, 4]]) {
        const font = cases.font(AXIS, { "HVAR": VariationTables.hvar(store, VariationTables.indexMap(entries, bits, size)) });
        const found = ["A", "B", "C", "L"].map((letter) => Math.round(cases.advance(runner, font, { AAAA: 100 }, letter)));
        [450, 600, 750, 1200].forEach((expected, i) => Expect.near(found[i], expected, bits + " bits in " + size + " bytes, glyph " + i, 1.5));
    }
});

suite.test("gvar", "gives the advance width by its phantom points when there is no HVAR", (runner) => {
    const tuples = [{ peak: [1], all: true, xs: [0, 0, 0, 0, 0, 100, 0, 0], ys: [0, 0, 0, 0, 0, 0, 0, 0] }];
    const font = cases.font(AXIS, { "gvar": VariationTables.gvar(1, 13, { 1: { tuples } }) });
    Expect.near(cases.advance(runner, font, { AAAA: 100 }), 450, "full", 1.5);
    Expect.near(cases.advance(runner, font, { AAAA: 50 }), 400, "half", 1.5);
});

suite.test("gvar", "moves all the points of an outline by scaled deltas", (runner) => {
    const tuples = [{ peak: [1], all: true, xs: [-40, 200, 200, -40, 0, 0, 0, 0], ys: [0, 0, 100, 100, 0, 0, 0, 0] }];
    for (const long of [false, true]) {
        const font = cases.shaped({ 1: { tuples } }, { long });
        cases.points(runner, font, { AAAA: 100 }, [[10, 0], [500, 0], [500, 900], [10, 900]], "full, long offsets " + long);
        cases.points(runner, font, { AAAA: 50 }, [[30, 0], [400, 0], [400, 850], [30, 850]], "half, long offsets " + long);
        cases.points(runner, font, { AAAA: 0 }, [[50, 0], [300, 0], [300, 800], [50, 800]], "default, long offsets " + long);
    }
});

suite.test("gvar", "draws what it computes", (runner) => {
    const tuples = [{ peak: [1], all: true, xs: [-40, 200, 200, -40, 0, 0, 0, 0], ys: [0, 0, 100, 100, 0, 0, 0, 0] }];
    const drawn = probe.ink(runner, cases.shaped({ 1: { tuples } }), "A", cases.settings({ AAAA: 50 }));
    Expect.box(drawn, { x: 3, y: -5, width: 37, height: 85 }, "ink", 0.4);
});

suite.test("gvar", "takes shared points, points of its own, shared peaks and intermediate regions", (runner) => {
    const tuples = [{ index: 1, xs: [30, 30], ys: [0, 0] }, { index: 0, points: [0, 1, 2, 3], xs: [0, 0, 0, 0], ys: [0, 0, 100, 100] },
        { peak: [0.5], start: [0.25], end: [0.75], points: [0, 1, 2, 3], words: true, xs: [-10, -10, -10, -10], ys: [0, 0, 0, 0] }];
    const font = cases.shaped({ 1: { shared: [1, 2], tuples } }, { shared: [[1], [0.5]] });
    // At 50 the peak at 0.5 is full, the one at 1 is half and the intermediate region is full. The two points
    // that the first tuple does not list get its delta too, because the two it lists have the same x and delta.
    cases.points(runner, font, { AAAA: 50 }, [[70, 0], [320, 0], [320, 850], [70, 850]], "middle");
    cases.points(runner, font, { AAAA: 100 }, [[50, 0], [300, 0], [300, 900], [50, 900]], "end");
});

suite.test("gvar", "reads packed deltas in runs of bytes, words and zeros", (runner) => {
    // The control bytes of the chapter: two bytes, then two zeros, then four words.
    const xs = Buffer.from([0x01, 0xce, 0x64, 0x81, 0x43, 0, 0, 0, 0, 0, 0, 0, 0]);
    const ys = Buffer.from([0x81, 0x41, 0x01, 0x2c, 0xff, 0x38, 0x83]);
    const font = cases.shaped({ 1: { tuples: [{ peak: [1], all: true, xs, ys }] } });
    cases.points(runner, font, { AAAA: 100 }, [[0, 0], [400, 0], [300, 1100], [50, 600]], "runs");
});

suite.test("gvar", "adds up the deltas of a point that is listed twice", (runner) => {
    const tuples = [{ peak: [1], points: [0, 1, 2, 2, 3], xs: [0, 0, 20, 30, 0], ys: [0, 0, 10, 10, 0] }];
    cases.points(runner, cases.shaped({ 1: { tuples } }), { AAAA: 100 }, [[50, 0], [300, 0], [350, 820], [50, 800]], "point 2");
});

suite.test("gvar", "infers the deltas of points that are not listed", (runner) => {
    const make = (points, xs, ys, outline) => cases.shaped({ 1: { tuples: [{ peak: [1], points, xs, ys }] } },
        outline === undefined ? {} : { outlines: { 1: outline } });
    const all = { AAAA: 100 };
    cases.points(runner, make([1], [25], [-10]), all, [[75, -10], [325, -10], [325, 790], [75, 790]], "one listed point moves the contour");
    cases.points(runner, make([0, 2], [-20, 30], [-10, 40]), all, [[30, -10], [330, -10], [330, 840], [30, 840]], "outside, the nearer one");
    cases.points(runner, make([0, 3], [-20, 40], [0, 0]), all, [[30, 0], [300, 0], [300, 800], [90, 800]], "same coordinate, other deltas");
    // The example of the chapter: P2 gets +10.5 between P1 and P3 in x, and the delta of P3 in y.
    const font = cases.font(AXIS, {});
    const triangle = Buffer.concat([font.words(1, 245, 600, 305, 750, 2, 0), Buffer.from([1, 1, 1]), font.words(245, 15, 45, 600, 150, -50)]);
    cases.points(runner, make([0, 2], [28, -42], [-62, -57], triangle), all, [[273, 538], [270.5, 693], [263, 643]], "interpolated");
});

suite.test("gvar", "leaves alone a contour of which no point is listed", (runner) => {
    const font = cases.font(AXIS, {});
    // Two squares of 100 units, at 0 and at 200.
    const squares = Buffer.concat([font.words(2, 0, 0, 300, 100, 3, 7, 0), Buffer.alloc(8, 1),
        font.words(0, 100, 0, -100, 200, 100, 0, -100, 0, 0, 100, 0, -100, 0, 100, 0)]);
    const varied = cases.shaped({ 1: { tuples: [{ peak: [1], points: [4], xs: [50], ys: [50] }] } }, { outlines: { 1: squares } });
    cases.points(runner, varied, { AAAA: 100 }, [[0, 0], [100, 0], [100, 100], [0, 100], [250, 50], [350, 50], [350, 150], [250, 150]], "contours");
});

suite.test("gvar", "moves the components of a composite glyph and varies them too", (runner) => {
    const font = cases.font(AXIS, {});
    const pair = Buffer.concat([font.words(-1, 50, 0, 450, 900), font.words(0x23, 2, 0, 0), font.words(0x03, 2, 100, 100)]);
    const child = [{ peak: [1], all: true, xs: [0, 10, 10, 0, 0, 0, 0, 0], ys: [0, 0, 0, 0, 0, 0, 0, 0] }];
    const parent = [{ peak: [1], points: [1], xs: [50], ys: [-20] }];
    const varied = cases.shaped({ 1: { tuples: parent }, 2: { tuples: child } }, { outlines: { 1: pair } });
    cases.points(runner, varied, { AAAA: 100 }, [[50, 0], [360, 0], [360, 800], [50, 800], [200, 80], [510, 80], [510, 880], [200, 880]], "components");
});

suite.test("MVAR", "varies the line metrics of OS/2 and the units that depend on it", (runner) => {
    const store = VariationTables.store(1, [UP], [{ used: [0], rows: [[100], [-50], [200], [150]] }]);
    const records = { hasc: [0, 0], hdsc: [0, 1], hlgp: [0, 2], xhgt: [0, 3], cpht: [0, 0] };
    for (const extra of [0, 4]) {
        const font = cases.font(AXIS, { "MVAR": VariationTables.mvar(records, store, extra) }, { os2: { selection: 0xc0 } });
        const lines = probe.glyphs(runner, font, "A\nA", "line-height: normal; white-space: pre; " + cases.settings({ AAAA: 100 }));
        Expect.near(lines[1].y - lines[0].y, 135, "900 + 250 + 200, records of " + (8 + extra) + " bytes");
        const height = (unit) => probe.render(runner, font, "", "height: 1" + unit + "; background: red; " + cases.settings({ AAAA: 100 })).page()
            .box("#ff0000").height;
        Expect.near(height("ex"), 65, "sxHeight");
        Expect.near(height("cap"), 80, "sCapHeight");
    }
});

suite.test("MVAR", "varies the underline, the strikeout and the synthesized positions", (runner) => {
    const store = VariationTables.store(1, [UP], [{ used: [0], rows: [[-60], [40], [80], [100]] }]);
    const records = { undo: [0, 0], unds: [0, 1], stro: [0, 2], strs: [0, 1], spyo: [0, 3], spys: [0, 3], spxs: [0, 3] };
    const font = cases.font(AXIS, { "MVAR": VariationTables.mvar(records, store) });
    const set = cases.settings({ AAAA: 100 });
    const underline = probe.render(runner, font, "A", "text-decoration: underline red; text-decoration-thickness: from-font;"
        + " text-underline-position: from-font; text-decoration-skip-ink: none; " + set).page();
    Expect.box(underline.ink("#ff0000"), { y: 96, height: 9 }, "from -100 to -160 and from 50 to 90");
    const strike = probe.render(runner, font, "A", "text-decoration: line-through red; text-decoration-thickness: from-font; " + set).page();
    Expect.box(strike.ink("#ff0000"), { y: 42, height: 9 }, "from 300 to 380 and from 50 to 90");
    const [base, raised] = probe.glyphs(runner, font, "A<b>A</b>", set, { markup: true, extra: "b { font-variant-position: super }",
        face: "superscript-size-override: from-font; superscript-position-override: from-font" });
    Expect.near(raised.size, 70, "600 + 100");
    Expect.near(base.y - raised.y, 45, "350 + 100");
});

suite.test("VVAR", "varies the advance heights of vertical text", (runner) => {
    const font = new OpenTypeFont();
    const vhea = Buffer.concat([font.longs(0x00011000), font.words(500, -500, 0, 1000, 0, 0, 1000, 0, 1, 0, 0, 0, 0, 0, 0, 1)]);
    const vmtx = font.words(700, 50, ...Array.from({ length: 12 }, () => 50));
    const store = VariationTables.store(1, [UP], [{ used: [0], rows: [[300]] }]);
    const varied = cases.font(AXIS, { vhea, vmtx, "VVAR": VariationTables.vvar(store, VariationTables.indexMap([[0, 0]], 1, 1)) });
    const height = (value) => probe.ink(runner, varied, "AA", UPRIGHT + "; " + cases.settings({ AAAA: value })).height;
    Expect.near(height(100) - height(0), 30, "300 units", 0.4);
});

suite.test("VariationIndex", "varies the values and the anchors of GPOS with the store of GDEF", (runner) => {
    const store = VariationTables.store(1, [UP], [{ used: [0], rows: [[-100], [80]] }]);
    const pair = Positioning.pairs({ 1: [[2, { xAdvance: -50, xAdvanceDevice: VariationTables.index(0, 0) }]] });
    const kerned = cases.font(AXIS, { "GPOS": LayoutTable.one(pair), "GDEF": GlyphDefinitions.build({ variations: store }) });
    const step = (value) => probe.steps(runner, kerned, "AB", "font-feature-settings: \"test\"; " + cases.settings({ AAAA: value }))[0];
    Expect.near(step(0), 30, "default");
    Expect.near(step(100), 20, "maximum");
    Expect.near(step(50), 25, "middle");
    const anchor = [175, 800, undefined, VariationTables.index(0, 1)];
    const table = new LayoutTable({ features: [["mark", [0]]], lookups: [Positioning.marks(4, { 3: [0, [0, 0]] }, { 1: [anchor] }, 1)] });
    const marked = cases.font(AXIS, { "GPOS": table.build(), "GDEF": GlyphDefinitions.build({ classes: { 1: 1, 3: 3 }, variations: store }) },
        { characters: [[0x41, 1], [0x301, 3]], advances: { 3: 0 } });
    const rise = (value) => 80 - probe.glyphs(runner, marked, "A\u0301", cases.settings({ AAAA: value }))[1].y;
    Expect.near(rise(0), 80, "anchor of the default instance");
    Expect.near(rise(100), 88, "anchor of the maximum");
});

suite.test("FeatureVariations", "replaces the lookups of a feature inside a range of an axis", (runner) => {
    const font = cases.substituted([{ conditions: [VariationTables.condition(0, 0.4, 0.8)], changes: { 0: [1] } }]);
    for (const [value, glyph] of [[0, 5], [30, 5], [40, 6], [60, 6], [80, 6], [90, 5]]) {
        assert.equal(cases.chosen(runner, font, { AAAA: value }), glyph, "value " + value);
    }
});

suite.test("FeatureVariations", "uses the first record whose conditions are all met", (runner) => {
    const both = [VariationTables.condition(0, 0.5, 1), VariationTables.condition(1, 0.5, 1)];
    const font = cases.substituted([{ conditions: both, changes: { 0: [1] } }, { conditions: [VariationTables.condition(0, 0.5, 1)],
        changes: { 0: [2] } }], TWO);
    assert.equal(cases.chosen(runner, font, { AAAA: 100, BBBB: 100 }), 6, "both conditions");
    assert.equal(cases.chosen(runner, font, { AAAA: 100, BBBB: 0 }), 7, "only the second record");
    assert.equal(cases.chosen(runner, font, { AAAA: 0, BBBB: 100 }), 5, "none");
});

suite.test("FeatureVariations", "takes a record without conditions as one that always applies", (runner) => {
    for (const [conditions, message] of [[undefined, "no condition set"], [[], "an empty condition set"]]) {
        const font = cases.substituted([{ conditions: [VariationTables.condition(0, 0.5, 1)], changes: { 0: [2] } }, { conditions, changes: { 0: [1] } }]);
        assert.equal(cases.chosen(runner, font, { AAAA: 0 }), 6, message);
        assert.equal(cases.chosen(runner, font, { AAAA: 100 }), 7, message + ", after a record that matches");
    }
});

suite.test("FeatureVariations", "passes over conditions and versions it does not know", (runner) => {
    const always = { conditions: [], changes: { 0: [2] } };
    const format = cases.substituted([{ conditions: [VariationTables.condition(0, 0, 1, 9)], changes: { 0: [1] } }, always]);
    assert.equal(cases.chosen(runner, format, { AAAA: 50 }), 7, "condition format");
    const axis = cases.substituted([{ conditions: [VariationTables.condition(5, 0, 1)], changes: { 0: [1] } }, always]);
    assert.equal(cases.chosen(runner, axis, { AAAA: 50 }), 7, "axis that the font does not have");
    const version = cases.substituted([{ conditions: [], changes: { 0: [1] }, version: 2 }, always]);
    assert.equal(cases.chosen(runner, version, { AAAA: 50 }), 7, "version of the substitution table");
});

suite.test("FeatureVariations", "changes the features of GPOS as well", (runner) => {
    const lookups = [Positioning.single([1], { yPlacement: 100 }), Positioning.single([1], { yPlacement: 300 })];
    const variations = VariationTables.features([{ conditions: [VariationTables.condition(0, 0.5, 1)], changes: { 0: [1] } }]);
    const font = cases.font(AXIS, { "GPOS": new LayoutTable({ features: [["test", [0]]], lookups, variations }).build() });
    const rise = (value) => 80 - probe.glyphs(runner, font, "A", "font-feature-settings: \"test\"; " + cases.settings({ AAAA: value }))[0].y;
    Expect.near(rise(0), 10, "default");
    Expect.near(rise(100), 30, "replaced");
});

suite.test("Layout and variations", "does not join glyphs of two instances of a font", (runner) => {
    const lookups = [Substitution.ligature({ 1: [[9, 2]] }), { type: 6, subtables: [Context.chainedByCoverage([[1]], [[2]], [], [[0, 2]])] },
        Substitution.single({ 2: 8 })];
    const font = cases.font(AXIS, { "GSUB": new LayoutTable({ features: [["test", [0, 1]]], lookups }).build() });
    const css = "font-feature-settings: \"test\"";
    const options = { markup: true, extra: "b { " + cases.settings({ AAAA: 100 }) + " }" };
    assert.deepEqual(probe.indexes(runner, font, "AB", css), [9], "one instance");
    assert.deepEqual(probe.indexes(runner, font, "A<b>B</b>", css, options), [1, 2], "two instances are two style runs");
});
