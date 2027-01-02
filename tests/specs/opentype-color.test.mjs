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
import { ColorTables, Paint } from "../support/ColorTables.mjs";
import { Blend, Compositor, Light } from "../support/Compositor.mjs";
import { FontProbe } from "../support/FontProbe.mjs";
import { LayoutTable, Substitution } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { VariationTables } from "../support/VariationTables.mjs";

const [RED, LIME, BLUE, BLACK, YELLOW, FAINT, TEXT] = [0, 1, 2, 3, 4, 5, 0xffff];
const COLORS = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [0, 0, 0], [255, 255, 0], [255, 0, 0, 102]];
const [R, L, B, Y] = ["#ff0000", "#00ff00", "#0000ff", "#ffff00"];
const [PAD, REPEAT, REFLECT] = [0, 1, 2];
const NONE = null;
// Rectangles 800 units high that start at the origin and are as wide as their advance: 1000, 600 and 200 units.
const [FULL, WIDE, BAR] = [27, 28, 29];
const NO_DELTAS = 0xffffffff;

class ColorCases {
    font(color, options = {}) {
        // The letters A to Z are the base glyphs 1 to 26, whose own outlines are a tiny square at the origin.
        const letters = Array.from({ length: 26 }, (unused, i) => i + 1);
        const tiny = ColorTables.rectangle(0, 0, 20, 20);
        const { colors = COLORS, palettes, outlines, tables, ...rest } = options;
        return new OpenTypeFont({
            count: 30, ...rest,
            advances: { ...Object.fromEntries(letters.map((glyph) => [glyph, 1000])), [FULL]: 1000, [WIDE]: 600, [BAR]: 200, ...rest.advances },
            outlines: {
                ...Object.fromEntries(letters.map((glyph) => [glyph, tiny])), [FULL]: ColorTables.rectangle(0, 0, 1000, 800),
                [WIDE]: ColorTables.rectangle(0, 0, 600, 800), [BAR]: ColorTables.rectangle(0, 0, 200, 800), ...outlines
            },
            tables: { "COLR": color, "CPAL": ColorTables.palettes(colors, palettes), ...tables }
        });
    }

    graph(paint, extras, options) {
        return this.font(ColorTables.version1(Array.isArray(paint) ? Object.fromEntries(paint.map((item, i) => [i + 1, item])) : { 1: paint }, extras),
            options);
    }

    document(runner, font, text = "A", css = "", extra = "") {
        return probe.render(runner, font, text, "color: #008080; " + css, { extra: "@page { size: 3000px 200px } " + extra });
    }

    look(runner, font, text, css, extra) {
        return new Compositor(this.document(runner, font, text, css, extra));
    }

    points(canvas, points, message, index = 0, tolerance = 0.012) {
        canvas.check(points, message, index, tolerance);
    }

    check(runner, paint, points, message = "paint", extras = undefined) {
        this.points(this.look(runner, this.graph(paint, extras)), points, message);
    }

    mix(first, second, share, alphas = [1, 1]) {
        // Interpolation of CPAL: linear light, with the alpha multiplied in, and divided out at the end.
        const ends = [first, second].map((color) => Light.decode([1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255)));
        const alpha = alphas[0] * (1 - share) + alphas[1] * share;
        const color = ends[0].map((value, i) => (value * alphas[0] * (1 - share) + ends[1][i] * alphas[1] * share) / alpha);
        return [Light.encode(color), alpha];
    }

    gradient(runner, paint, points, message = "gradient") {
        // A point has the first color, the last one and how far it is between them, or a color alone.
        const expected = points.map(([x, y, first, second, share, alphas]) => (share === undefined ? [x, y, first, second]
            : [x, y, ...this.mix(first, second, share, alphas)]));
        this.points(this.look(runner, this.graph(Paint.glyph(FULL, paint))), expected, message, 0, 0.03);
    }

    across(stops, extend = PAD, points = [0, 0, 1000, 0, 0, 100]) {
        // Unless told otherwise, the color line goes from the left edge of the glyph to the right one.
        return Paint.linear(stops, points, extend);
    }

    polar(angle, center = [500, 400]) {
        const turn = (angle * Math.PI) / 180;
        return [center[0] + 300 * Math.cos(turn), center[1] + 300 * Math.sin(turn)];
    }

    porterDuff(mode, source, backdrop) {
        const [as, ab] = [source[1], backdrop[1]];
        const [fa, fb] = [[0, 0], [1, 0], [0, 1], [1, 1 - as], [1 - ab, 1], [ab, 0], [0, as], [1 - ab, 0], [0, 1 - as], [ab, 1 - as], [1 - ab, as],
            [1 - ab, 1 - as], [1, 1]][mode];
        const alpha = Math.min(1, as * fa + ab * fb);
        if (alpha === 0) {
            return [NONE, 0];
        }
        const color = Light.decode(source[0]).map((value, i) => (value * as * fa + Light.decode(backdrop[0])[i] * ab * fb) / alpha);
        return [Light.encode(color.map((value) => Math.min(1, value))), alpha];
    }

    varied(runner, paint, rows, before, after, message, extras = {}) {
        const store = extras.store === undefined ? VariationTables.store(1, [[[0, 1, 1]]], [{ used: [0], rows: rows.map((row) => [row]) }])
            : extras.store;
        const font = this.graph(paint, { ...extras, store: store ?? undefined }, { tables: { "fvar": VariationTables.fvar([["AAAA", 0, 0, 100]]) } });
        for (const [value, points] of [[0, before], [100, after]]) {
            this.points(this.look(runner, font, "A", "font-variation-settings: \"AAAA\" " + value), points, message + ", axis at " + value, 0, 0.03);
        }
    }
}

const suite = new SpecSuite("opentype-color");
const cases = new ColorCases();
const probe = new FontProbe();
const TWO_STOPS = [[0, RED], [1, LIME]];
const fill = (glyph, entry, alpha) => Paint.glyph(glyph, Paint.solid(entry, alpha));

suite.test("COLR version 0", "stacks its layers from the bottom up", (runner) => {
    const font = cases.font(ColorTables.version0({ 1: [0, 2], 2: [2, 2] }, [[FULL, RED], [28, BLUE], [28, BLUE], [FULL, RED]]),
        { advances: { [WIDE]: 1000 } });
    const canvas = cases.look(runner, font, "AB");
    cases.points(canvas, [[300, 400, B], [800, 400, R]], "blue on top");
    cases.points(canvas, [[300, 400, R], [800, 400, R]], "red on top", 1);
});

suite.test("COLR version 0", "lets two glyphs share layer records", (runner) => {
    const font = cases.font(ColorTables.version0({ 1: [0, 2], 2: [1, 2] }, [[FULL, RED], [WIDE, BLUE], [BAR, LIME]]),
        { advances: { [WIDE]: 1000, [BAR]: 1000 } });
    const canvas = cases.look(runner, font, "AB");
    cases.points(canvas, [[100, 400, B], [400, 400, B], [800, 400, R]], "layers 0 and 1");
    cases.points(canvas, [[100, 400, L], [400, 400, B], [800, 400, NONE]], "layers 1 and 2", 1);
});

suite.test("COLR version 0", "uses the alpha of the palette entry and that of the foreground color", (runner) => {
    const font = cases.font(ColorTables.version0({ 1: [0, 1], 2: [1, 1] }, [[FULL, FAINT], [FULL, TEXT]]));
    const canvas = cases.look(runner, font, "AB", "color: rgb(0 0 255 / 0.5)");
    cases.points(canvas, [[500, 400, R, 0.4]], "palette entry");
    cases.points(canvas, [[500, 400, B, 0.5]], "entry 0xFFFF", 1);
});

suite.test("COLR", "is ignored when the font has no CPAL table", (runner) => {
    for (const table of [ColorTables.version0({ 1: [0, 1] }, [[FULL, RED]]), ColorTables.version1({ 1: fill(FULL, RED) })]) {
        const canvas = cases.look(runner, cases.font(table, { tables: { "CPAL": undefined } }));
        cases.points(canvas, [[10, 10, "#008080"], [500, 400, NONE]], "plain outline");
    }
});

suite.test("COLR", "leaves a glyph without a color definition as a plain glyph", (runner) => {
    const canvas = cases.look(runner, cases.graph(fill(FULL, RED)), "AB");
    cases.points(canvas, [[500, 400, R]], "color glyph");
    cases.points(canvas, [[10, 10, "#008080"], [500, 400, NONE]], "plain glyph", 1);
});

suite.test("COLR", "is applied to the glyphs that result from the layout", (runner) => {
    const font = cases.font(ColorTables.version1({ 1: fill(FULL, RED), 5: fill(FULL, BLUE) }),
        { tables: { "GSUB": LayoutTable.one(Substitution.single({ 1: 5 })) } });
    cases.points(cases.look(runner, font), [[500, 400, R]], "glyph of the character");
    cases.points(cases.look(runner, font, "A", "font-feature-settings: \"test\""), [[500, 400, B]], "substitute");
});

suite.test("COLR", "does not simulate bold or oblique forms of a color glyph", (runner) => {
    const outlines = { [FULL]: ColorTables.rectangle(400, 0, 600, 800) };
    for (const table of [ColorTables.version0({ 1: [0, 1] }, [[FULL, RED]]), ColorTables.version1({ 1: fill(FULL, RED) })]) {
        const document = cases.document(runner, cases.font(table, { outlines }), "A", "font-weight: bold; font-style: oblique 20deg");
        cases.points(new Compositor(document), [[410, 780, R], [590, 20, R], [650, 780, NONE], [390, 400, NONE], [610, 400, NONE]], "upright");
        const stroked = document.page().records.filter((record) => record.kind === "stroke" || (record.kind === "glyph" && [1, 2].includes(record.mode)));
        assert.deepEqual(stroked, [], "no stroke that makes it bolder");
    }
});

suite.test("COLR version 1", "advances by the base glyph and not by the glyphs that it paints", (runner) => {
    const canvas = cases.look(runner, cases.graph([fill(BAR, RED), fill(BAR, BLUE)], {}, { advances: { 1: 400 } }), "AB");
    cases.points(canvas, [[100, 400, R], [300, 400, NONE], [500, 400, B], [700, 400, NONE]], "second glyph at 400");
});

suite.test("COLR version 1", "is preferred to a version 0 definition, which serves the glyphs that are not in the list", (runner) => {
    const old = { glyphs: { 1: [0, 1], 2: [1, 1] }, layers: [[FULL, BLUE], [FULL, LIME]] };
    const canvas = cases.look(runner, cases.graph(fill(FULL, RED), { old }), "AB");
    cases.points(canvas, [[500, 400, R]], "both definitions");
    cases.points(canvas, [[500, 400, L]], "version 0 only", 1);
});

suite.test("CPAL", "lets the color records of two palettes overlap", (runner) => {
    const font = cases.graph([fill(FULL, 0), fill(FULL, 1)], {}, { palettes: { entries: 2, starts: [0, 1, 0] } });
    for (const [palette, first, second] of [[0, R, L], [1, L, B], [2, R, L]]) {
        const canvas = cases.look(runner, font, "AB", "font-palette: --own", "@font-palette-values --own { font-family: Own; base-palette: "
            + palette + " }");
        cases.points(canvas, [[500, 400, first]], "entry 0 of palette " + palette);
        cases.points(canvas, [[500, 400, second]], "entry 1 of palette " + palette, 1);
    }
    cases.points(cases.look(runner, font), [[500, 400, R]], "palette 0 is the default");
});

suite.test("CPAL", "marks a palette for light backgrounds, for dark ones or for both", (runner) => {
    const check = (types, light, dark) => {
        const font = cases.graph(fill(FULL, 0), {}, { palettes: { entries: 1, starts: [0, 1, 2], types } });
        cases.points(cases.look(runner, font, "A", "font-palette: light"), [[500, 400, light]], "light with types " + types);
        cases.points(cases.look(runner, font, "A", "font-palette: dark"), [[500, 400, dark]], "dark with types " + types);
    };
    check([0, 1, 2], L, B);
    check([0, 2, 1], B, L);
    check([0, 3, 0], L, L);
    // A table of version 1 may give no types at all.
    check(null, R, R);
});

suite.test("PaintSolid", "multiplies its alpha into that of the palette entry or of the text color", (runner) => {
    const paints = [fill(FULL, BLUE, 0.25), fill(FULL, FAINT, 0.5), fill(FULL, TEXT, 0.5), fill(FULL, RED, 1.5), fill(FULL, RED, -0.5)];
    const canvas = cases.look(runner, cases.graph(paints), "ABCDE", "color: rgb(0 0 255 / 0.5)");
    cases.points(canvas, [[500, 400, B, 0.25]], "opaque entry");
    cases.points(canvas, [[500, 400, R, 0.2]], "translucent entry", 1);
    cases.points(canvas, [[500, 400, B, 0.25]], "text color", 2);
    cases.points(canvas, [[500, 400, R]], "clamped to 1", 3);
    cases.points(canvas, [[500, 400, NONE]], "clamped to 0", 4);
});

suite.test("Color lines", "interpolate in linear light", (runner) => {
    cases.gradient(runner, cases.across(TWO_STOPS), [[250, 400, R, L, 0.25], [500, 400, R, L, 0.5], [750, 100, R, L, 0.75]]);
});

suite.test("Color lines", "interpolate with the alpha multiplied in", (runner) => {
    cases.gradient(runner, cases.across([[0, RED], [1, LIME, 0]]), [[250, 400, R, L, 0.25, [1, 0]], [750, 400, R, L, 0.75, [1, 0]]], "fading out");
    cases.gradient(runner, cases.across([[0, FAINT, 0.5], [1, BLUE]]), [[500, 400, R, B, 0.5, [0.2, 1]]], "alpha of the entry and of the stop");
});

suite.test("Color lines", "use the stops in the order of their offsets", (runner) => {
    cases.gradient(runner, cases.across([[1, LIME], [0.5, BLUE], [0, RED]]), [[250, 400, R, B, 0.5], [750, 400, B, L, 0.5]]);
});

suite.test("Color lines", "use the first and the last of the stops at one offset", (runner) => {
    const stops = [[0, RED], [0.5, LIME], [0.5, BLACK], [0.5, BLUE], [1, YELLOW]];
    cases.gradient(runner, cases.across(stops), [[250, 400, R, L, 0.5], [490, 400, R, L, 0.98], [510, 400, B, Y, 0.02], [750, 400, B, Y, 0.5]]);
});

suite.test("Color lines", "paint one color with one stop and nothing without stops", (runner) => {
    cases.gradient(runner, cases.across([[0.5, BLUE]]), [[100, 400, B], [500, 400, B], [900, 400, B]], "one stop");
    cases.gradient(runner, cases.across([]), [[100, 400, NONE], [900, 400, NONE]], "no stops");
});

suite.test("Color lines", "extend with the nearest color, by repeating and by reflecting", (runner) => {
    const stops = [[0.4, RED], [0.6, LIME]];
    cases.gradient(runner, cases.across(stops, PAD), [[100, 400, R], [450, 400, R, L, 0.25], [900, 400, L]], "pad");
    cases.gradient(runner, cases.across(stops, REPEAT), [[250, 400, R, L, 0.25], [450, 400, R, L, 0.25], [650, 400, R, L, 0.25], [850, 400, R, L, 0.25]],
        "repeat");
    cases.gradient(runner, cases.across(stops, REFLECT), [[50, 400, R, L, 0.25], [250, 400, R, L, 0.75], [450, 400, R, L, 0.25], [650, 400, R, L, 0.75],
        [850, 400, R, L, 0.25]], "reflect");
    cases.gradient(runner, cases.across(stops, 9), [[100, 400, R], [900, 400, L]], "a mode that does not exist");
});

suite.test("Color lines", "with all stops at one offset have two colors, and are ill-formed when they repeat", (runner) => {
    const stops = [[0.5, RED], [0.5, BLACK], [0.5, LIME]];
    cases.gradient(runner, cases.across(stops, PAD), [[100, 400, R], [480, 400, R], [520, 400, L], [900, 400, L]], "pad");
    for (const extend of [REPEAT, REFLECT]) {
        cases.gradient(runner, cases.across(stops, extend), [[100, 400, NONE], [500, 400, NONE], [900, 400, NONE]], "mode " + extend);
    }
});

suite.test("Color lines", "may go beyond 0 and 1", (runner) => {
    cases.gradient(runner, cases.across([[-1, RED], [1.5, LIME]]), [[250, 400, R, L, 0.5], [750, 400, R, L, 0.7]]);
});

suite.test("PaintLinearGradient", "projects the colors along the line from the first to the third point", (runner) => {
    for (const third of [[500, 500], [-500, -500], [100, 100]]) {
        cases.gradient(runner, cases.across(TWO_STOPS, PAD, [0, 0, 1000, 0, ...third]), [[500, 300, R, L, 0.2], [800, 200, R, L, 0.6], [200, 200, R],
            [900, 100, R, L, 0.8]], "rotated by " + third);
    }
    cases.gradient(runner, cases.across(TWO_STOPS, PAD, [0, 800, 0, 0, 100, 800]), [[500, 600, R, L, 0.25], [100, 200, R, L, 0.75]], "downwards");
});

suite.test("PaintLinearGradient", "is not rendered when its points do not define a direction", (runner) => {
    for (const [points, message] of [[[100, 100, 100, 100, 0, 500], "p1 is p0"], [[0, 0, 1000, 0, 0, 0], "p2 is p0"],
        [[0, 0, 1000, 0, 300, 0], "parallel"], [[0, 0, 1000, 0, -300, 0], "parallel, the other way"]]) {
        cases.gradient(runner, cases.across(TWO_STOPS, PAD, points), [[100, 400, NONE], [500, 400, NONE], [900, 400, NONE]], message);
    }
});

suite.test("PaintRadialGradient", "fills the surface when one circle holds the other", (runner) => {
    cases.gradient(runner, Paint.radial(TWO_STOPS, [500, 400, 0, 500, 400, 400]), [[600, 400, R, L, 0.25], [500, 200, R, L, 0.5], [200, 400, R, L, 0.75],
        [980, 400, L]], "from the center");
    cases.gradient(runner, Paint.radial(TWO_STOPS, [500, 400, 100, 500, 400, 300]), [[540, 400, R], [700, 400, R, L, 0.5], [900, 400, L]], "ring");
    // On the line through the centers the circles meet 700 + 100 t and 500 - 500 t.
    cases.gradient(runner, Paint.radial(TWO_STOPS, [600, 400, 100, 400, 400, 400]), [[750, 400, R, L, 0.5], [250, 400, R, L, 0.5]], "not concentric");
});

suite.test("PaintRadialGradient", "extends beyond the circles by repeating and by reflecting", (runner) => {
    const circles = [500, 400, 0, 500, 400, 200];
    cases.gradient(runner, Paint.radial(TWO_STOPS, circles, REPEAT), [[550, 400, R, L, 0.25], [750, 400, R, L, 0.25], [950, 400, R, L, 0.25]], "repeat");
    cases.gradient(runner, Paint.radial(TWO_STOPS, circles, REFLECT), [[550, 400, R, L, 0.25], [750, 400, R, L, 0.75], [950, 400, R, L, 0.25]], "reflect");
});

suite.test("PaintRadialGradient", "paints a cone, the circle with the largest offset first", (runner) => {
    // The near side of the circles is at 100 + 400 t and the far side at 300 + 600 t.
    cases.gradient(runner, Paint.radial(TWO_STOPS, [200, 400, 100, 700, 400, 200]), [[200, 400, R, L, 0.25], [300, 400, R, L, 0.5], [900, 400, L],
        [200, 700, NONE], [200, 100, NONE]], "small circle first");
    cases.gradient(runner, Paint.radial(TWO_STOPS, [700, 400, 200, 200, 400, 100]), [[600, 400, R, L, 0.5], [450, 400, R, L, 0.75], [200, 700, NONE]],
        "large circle first");
});

suite.test("PaintRadialGradient", "paints a strip for circles of one size", (runner) => {
    cases.gradient(runner, Paint.radial(TWO_STOPS, [200, 400, 200, 800, 400, 200]), [[150, 400, R, L, 0.25], [300, 400, R, L, 0.5], [900, 400, L],
        [500, 700, NONE], [500, 100, NONE]]);
});

suite.test("PaintRadialGradient", "paints nothing for identical circles and for two points", (runner) => {
    for (const extend of [PAD, REPEAT]) {
        cases.gradient(runner, Paint.radial(TWO_STOPS, [500, 400, 200, 500, 400, 200], extend), [[500, 400, NONE], [900, 400, NONE]], "identical");
        cases.gradient(runner, Paint.radial(TWO_STOPS, [200, 400, 0, 800, 400, 0], extend), [[500, 400, NONE], [900, 400, NONE]], "radii of zero");
    }
});

suite.test("PaintSweepGradient", "turns counterclockwise from the start angle to the end angle", (runner) => {
    const at = (angle, ...rest) => [...cases.polar(angle), ...rest];
    // The examples of the chapter: from 110 to 230 degrees, and the same color line from 210 back to 110.
    const stops = [[0, YELLOW], [1, RED]];
    cases.gradient(runner, Paint.sweep(stops, [500, 400], 110, 230), [at(5, Y), at(100, Y), at(140, Y, R, 0.25), at(170, Y, R, 0.5), at(200, Y, R, 0.75),
        at(240, R), at(355, R)], "110 to 230");
    cases.gradient(runner, Paint.sweep(stops, [500, 400], 210, 110), [at(5, R), at(100, R), at(135, Y, R, 0.75), at(160, Y, R, 0.5), at(220, Y),
        at(355, Y)], "210 to 110");
});

suite.test("PaintSweepGradient", "samples only the angles from 0 to 360", (runner) => {
    const at = (angle, ...rest) => [...cases.polar(angle), ...rest];
    const stops = [[0, YELLOW], [1, RED]];
    cases.gradient(runner, Paint.sweep(stops, [500, 400], 330, 400), [at(5, Y), at(300, Y), at(344, Y, R, 0.2), at(351, Y, R, 0.3)], "330 to 400");
    cases.gradient(runner, Paint.sweep(stops, [500, 400], -30, 60), [at(15, Y, R, 0.5), at(90, R), at(345, R)], "-30 to 60");
    cases.gradient(runner, Paint.sweep([[-0.5, YELLOW], [0.5, RED]], [500, 400], 90, 270), [at(5, Y, R, 0.0278), at(90, Y, R, 0.5), at(270, R)],
        "stops at -0.5 and 0.5");
});

suite.test("PaintSweepGradient", "extends by repeating and by reflecting around the circle", (runner) => {
    const at = (angle, ...rest) => [...cases.polar(angle), ...rest];
    cases.gradient(runner, Paint.sweep(TWO_STOPS, [500, 400], 90, 180, REPEAT), [at(30, R, L, 1 / 3), at(120, R, L, 1 / 3), at(210, R, L, 1 / 3),
        at(300, R, L, 1 / 3)], "repeat");
    cases.gradient(runner, Paint.sweep(TWO_STOPS, [500, 400], 90, 180, REFLECT), [at(30, R, L, 2 / 3), at(120, R, L, 1 / 3), at(210, R, L, 2 / 3),
        at(300, R, L, 1 / 3)], "reflect");
});

suite.test("PaintSweepGradient", "with equal angles has two colors, or nothing when it repeats", (runner) => {
    const at = (angle, ...rest) => [...cases.polar(angle), ...rest];
    cases.gradient(runner, Paint.sweep(TWO_STOPS, [500, 400], 120, 120), [at(60, R), at(115, R), at(125, L), at(300, L)], "pad");
    for (const extend of [REPEAT, REFLECT]) {
        cases.gradient(runner, Paint.sweep(TWO_STOPS, [500, 400], 120, 120, extend), [at(60, NONE), at(300, NONE)], "mode " + extend);
    }
});

suite.test("PaintGlyph", "clips the composition below it, other shapes included", (runner) => {
    const inner = Paint.translate(Paint.glyph(WIDE, cases.across(TWO_STOPS)), 400, 0);
    cases.points(cases.look(runner, cases.graph(Paint.glyph(WIDE, inner))), [[200, 400, NONE], [500, 400, ...cases.mix(R, L, 0.1)], [800, 400, NONE]],
        "intersection", 0, 0.03);
});

suite.test("PaintGlyph", "takes only the outline of a glyph that has a color definition too", (runner) => {
    const table = ColorTables.version1({ 1: fill(WIDE, RED), [WIDE]: fill(FULL, BLUE) }, { old: { glyphs: { [WIDE]: [0, 1] }, layers: [[FULL, LIME]] } });
    cases.points(cases.look(runner, cases.font(table)), [[300, 400, R], [800, 400, NONE]], "outline");
});

suite.test("PaintColrLayers", "stacks a slice of the layer list, also as a layer of another slice", (runner) => {
    const layers = [fill(FULL, RED), fill(WIDE, BLUE), fill(BAR, LIME), fill(FULL, YELLOW), Paint.layers(2, 1)];
    const canvas = cases.look(runner, cases.graph([Paint.layers(3, 0), Paint.layers(2, 1), Paint.layers(2, 3)], { layers }), "ABC");
    cases.points(canvas, [[100, 400, L], [400, 400, B], [800, 400, R]], "layers 0 to 2");
    cases.points(canvas, [[100, 400, L], [400, 400, B], [800, 400, NONE]], "layers 1 and 2", 1);
    cases.points(canvas, [[100, 400, L], [400, 400, B], [800, 400, Y]], "nested slice", 2);
});

suite.test("PaintColrLayers", "composes translucent layers in linear light", (runner) => {
    const layers = [fill(FULL, BLUE), fill(WIDE, RED, 0.5)];
    cases.check(runner, Paint.layers(2, 0), [[300, 400, cases.mix(B, R, 0.5)[0]], [800, 400, B]], "half red over blue", { layers });
});

suite.test("PaintColrGlyph", "brings in the whole definition of another glyph", (runner) => {
    const layers = [Paint.colorGlyph(3), fill(BAR, LIME), fill(FULL, RED), fill(WIDE, BLUE)];
    const paints = [Paint.layers(2, 0), Paint.translate(Paint.colorGlyph(3), 200, 0), Paint.layers(2, 2)];
    const canvas = cases.look(runner, cases.graph(paints, { layers }), "ACB");
    cases.points(canvas, [[100, 400, L], [400, 400, B], [800, 400, R]], "as a layer");
    cases.points(canvas, [[100, 400, B], [800, 400, R]], "on its own", 1);
    cases.points(canvas, [[100, 400, NONE], [700, 400, B], [900, 400, R]], "moved", 2);
});

suite.test("Color glyph graph", "ignores a paint that is not valid and renders the rest", (runner) => {
    const broken = [["a missing base glyph", Paint.colorGlyph(9)], ["the glyph itself", Paint.colorGlyph(1)], ["the same layers", Paint.layers(2, 0)],
        ["a slice outside of the list", Paint.layers(3, 9)], ["a format that does not exist", Buffer.concat([Buffer.from([40]), Buffer.alloc(16)])],
        ["an invalid paint inside a shape", Paint.glyph(FULL, Paint.colorGlyph(9))]];
    for (const [message, paint] of broken) {
        cases.check(runner, Paint.layers(2, 0), [[300, 400, R], [800, 400, NONE]], message, { layers: [fill(WIDE, RED), paint] });
    }
});

suite.test("Color glyph graph", "does not render a definition without bounds", (runner) => {
    const layers = [fill(WIDE, BLUE), Paint.solid(RED)];
    const paints = [Paint.solid(RED), Paint.translate(cases.across(TWO_STOPS), 100, 0), Paint.layers(2, 0),
        Paint.composite(3, fill(WIDE, BLUE), Paint.solid(RED))];
    const canvas = cases.look(runner, cases.graph(paints, { layers }), "ABCD");
    paints.forEach((unused, i) => cases.points(canvas, [[900, 400, NONE], [500, -100, NONE]], "definition " + i, i));
});

suite.test("Color glyph graph", "finds the bounds of a composite from its mode", (runner) => {
    const paints = [Paint.composite(1, fill(WIDE, RED), Paint.solid(BLUE)), Paint.composite(2, Paint.solid(BLUE), fill(WIDE, RED)),
        Paint.composite(8, Paint.solid(BLUE, 0.4), fill(WIDE, RED)), Paint.composite(5, Paint.solid(RED), fill(WIDE, BLUE)),
        Paint.composite(6, fill(WIDE, BLUE), Paint.solid(RED)), Paint.composite(7, fill(WIDE, RED), Paint.solid(BLUE, 0.4))];
    const canvas = cases.look(runner, cases.graph(paints), "ABCDEF");
    ["source", "destination", "destination out", "source in", "destination in", "source out"].forEach((name, i) =>
        cases.points(canvas, [[300, 400, R, name.endsWith("out") ? 0.6 : 1], [800, 400, NONE], [300, -100, NONE]], name, i));
});

suite.test("ClipList", "clips every glyph of a range and gives bounds to an unbounded one", (runner) => {
    const clips = [[1, 2, [200, 100, 500, 600]], [4, 4, [0, 0, 300, 300]]];
    const canvas = cases.look(runner, cases.graph([fill(FULL, RED), Paint.solid(BLUE), fill(FULL, LIME), fill(FULL, YELLOW)], { clips }), "ABCD");
    [R, B].forEach((color, i) => cases.points(canvas, [[210, 110, color], [490, 590, color], [100, 400, NONE], [600, 400, NONE], [300, 50, NONE],
        [300, 700, NONE]], "first range", i));
    cases.points(canvas, [[100, 50, L], [900, 700, L]], "no clip box", 2);
    cases.points(canvas, [[100, 100, Y], [100, 400, NONE]], "second range", 3);
});

suite.test("Transformations", "of every format move, scale, turn and skew the shape below them", (runner) => {
    const bar = fill(BAR, RED);
    const list = [
        ["PaintTransform", Paint.transform(bar, [0, 1, -1, 0, 900, 100]), [[200, 200], [850, 200]], [[500, 400], [50, 200]]],
        ["PaintTranslate", Paint.translate(bar, 300, 100), [[400, 500], [320, 700]], [[100, 400], [400, 50]]],
        ["PaintTranslate, negative", Paint.translate(bar, -100, -300), [[50, 400]], [[150, 200], [50, 600]]],
        ["PaintScale", Paint.scale(bar, 1.5, 0.5), [[280, 350]], [[100, 600], [350, 200]]],
        ["PaintScale, mirrored", Paint.translate(Paint.scale(bar, -1, 1), 500, 0), [[320, 400], [480, 400]], [[100, 400], [600, 400]]],
        ["PaintScaleAroundCenter", Paint.scale(bar, 1.5, 0.5, [100, 400]), [[240, 300], [20, 500]], [[230, 100], [100, 700]]],
        ["PaintScaleUniform", Paint.uniform(bar, 0.5), [[50, 350]], [[150, 200], [50, 600]]],
        ["PaintScaleUniformAroundCenter", Paint.uniform(bar, 0.5, [200, 800]), [[150, 700], [110, 450]], [[50, 700], [150, 200]]],
        ["PaintRotate", Paint.translate(Paint.rotate(bar, 90), 900, 100), [[200, 200], [850, 200]], [[500, 400], [50, 200]]],
        ["PaintRotate, clockwise", Paint.translate(Paint.rotate(bar, -90), 100, 700), [[200, 600], [850, 600]], [[500, 400], [50, 600]]],
        ["PaintRotateAroundCenter", Paint.rotate(bar, 90, [500, 500]), [[900, 100], [250, 100]], [[100, 100], [100, 400]]],
        ["PaintSkew in x", Paint.translate(Paint.skew(bar, 45, 0), 800, 0), [[500, 400], [200, 700]], [[900, 700], [200, 50]]],
        ["PaintSkew in y", Paint.skew(bar, 0, 45), [[150, 700], [50, 100]], [[150, 100]]],
        ["PaintSkewAroundCenter", Paint.skew(bar, 45, 0, [0, 400]), [[100, 400], [400, 100]], [[100, 100], [400, 400]]]
    ];
    const canvas = cases.look(runner, cases.graph(list.map((item) => item[1])), "ABCDEFGHIJKLMN");
    list.forEach(([name, , inside, outside], i) =>
        cases.points(canvas, [...inside.map((point) => [...point, R]), ...outside.map((point) => [...point, NONE])], name, i));
});

suite.test("Transformations", "apply to the shape and the fill, and combine when they are nested", (runner) => {
    const scaled = Paint.transform(cases.across(TWO_STOPS), [0.5, 0, 0, 1, 0, 0]);
    const paint = Paint.translate(Paint.glyph(WIDE, scaled), 200, 0);
    cases.points(cases.look(runner, cases.graph(paint)), [[100, 400, NONE], [325, 400, ...cases.mix(R, L, 0.25)], [450, 400, ...cases.mix(R, L, 0.5)],
        [750, 400, L], [900, 400, NONE]], "nested", 0, 0.03);
});

suite.test("Transformations", "turn and mirror the gradients", (runner) => {
    cases.gradient(runner, Paint.rotate(cases.across(TWO_STOPS), 90, [500, 500]), [[300, 500, R, L, 0.5], [800, 250, R, L, 0.25]], "linear");
    // A circle scaled to half of its height is an ellipse.
    cases.gradient(runner, Paint.scale(Paint.radial(TWO_STOPS, [500, 400, 0, 500, 400, 400]), 1, 0.5, [500, 400]), [[700, 400, R, L, 0.5],
        [500, 500, R, L, 0.5]], "radial");
    cases.gradient(runner, Paint.scale(Paint.sweep(TWO_STOPS, [500, 400], 0, 180), -1, 1, [500, 400]), [[...cases.polar(45), R, L, 0.75],
        [...cases.polar(135), R, L, 0.25]], "sweep");
});

suite.test("Transformations", "that flatten a radial gradient to a line leave nothing to paint", (runner) => {
    const flat = Paint.scale(Paint.radial(TWO_STOPS, [500, 400, 100, 500, 400, 400]), 1, 0, [500, 400]);
    cases.gradient(runner, flat, [[500, 100, NONE], [500, 700, NONE], [900, 300, NONE]]);
});

suite.test("PaintComposite", "has the Porter-Duff modes, and clears for a mode that does not exist", (runner) => {
    for (const alpha of [1, 0.5]) {
        const [source, backdrop] = [fill(WIDE, RED, alpha), Paint.translate(fill(WIDE, BLUE, alpha), 400, 0)];
        const modes = [...Array.from({ length: 13 }, (unused, i) => i), 28, 255];
        const canvas = cases.look(runner, cases.graph(modes.map((mode) => Paint.composite(mode, source, backdrop))), "ABCDEFGHIJKLMNO");
        modes.forEach((mode, i) => {
            const at = (as, ab) => cases.porterDuff(mode > 12 ? 0 : mode, [[1, 0, 0], as], [[0, 0, 1], ab]);
            cases.points(canvas, [[200, 400, ...at(alpha, 0)], [500, 400, ...at(alpha, alpha)], [800, 400, ...at(0, alpha)]],
                "mode " + mode + ", alpha " + alpha, i);
        });
    }
});

suite.test("PaintComposite", "has the blend modes, computed in linear light", (runner) => {
    const names = ["Screen", "Overlay", "Darken", "Lighten", "ColorDodge", "ColorBurn", "HardLight", "SoftLight", "Difference", "Exclusion", "Multiply",
        "Hue", "Saturation", "Color", "Luminosity"];
    for (const [under, over] of [[[204, 102, 51], [51, 153, 204]], [[51, 102, 153], [128, 179, 64]], [[255, 153, 230], [153, 230, 204]]]) {
        const paints = names.map((unused, i) => Paint.composite(13 + i, fill(WIDE, 1), Paint.translate(fill(WIDE, 0), 400, 0)));
        const canvas = cases.look(runner, cases.graph(paints, {}, { colors: [under, over] }), "ABCDEFGHIJKLMNO");
        const [cb, cs] = [under, over].map((color) => color.map((value) => value / 255));
        names.forEach((name, i) => {
            const mixed = Light.encode(Blend.mix(name, Light.decode(cb), Light.decode(cs)).map((value) => Math.min(1, Math.max(0, value))));
            cases.points(canvas, [[200, 400, cs], [500, 400, mixed], [800, 400, cb]], name + " of " + over + " over " + under, i, 0.02);
        });
    }
});

suite.test("PaintComposite", "composes its result over the layers below it", (runner) => {
    // The example of the chapter: a shape punched out of another one shows the layer below.
    const punched = Paint.composite(7, fill(FULL, BLUE), Paint.translate(fill(BAR, LIME), 400, 0));
    cases.check(runner, Paint.layers(2, 0), [[100, 400, B], [500, 400, R], [800, 400, B]], "punched", { layers: [fill(FULL, RED), punched] });
    const multiplied = Paint.composite(23, fill(WIDE, YELLOW), Paint.translate(fill(WIDE, LIME), 400, 0));
    cases.check(runner, Paint.layers(2, 0), [[200, 400, Y], [500, 400, L], [800, 400, L]], "blends only its two paints",
        { layers: [fill(FULL, RED), multiplied] });
});

suite.test("PaintComposite", "makes a mask of a gradient of alpha", (runner) => {
    const mask = cases.across([[0, BLACK], [1, BLACK, 0]]);
    const paint = Paint.composite(5, fill(FULL, RED), mask);
    cases.points(cases.look(runner, cases.graph(paint)), [[100, 400, R, 0.9], [500, 400, R, 0.5], [900, 400, R, 0.1]], "mask");
});

suite.test("Paint tables", "can be the child of more than one table", (runner) => {
    cases.check(runner, Paint.twice(3, fill(WIDE, FAINT)), [[300, 400, R, 0.64], [800, 400, NONE]], "the same paint over itself");
});

suite.test("COLR variations", "change the alpha of a color and the stops of a color line", (runner) => {
    cases.varied(runner, Paint.glyph(FULL, Paint.solid(RED, 1, 0)), [-8192], [[500, 400, R]], [[500, 400, R, 0.5]], "PaintVarSolid");
    // The first stop moves behind the second one and becomes translucent.
    const line = Paint.linear([[0, RED, 1, 0], [0.25, LIME, 1, 2]], [0, 0, 1000, 0, 0, 100], PAD, NO_DELTAS);
    cases.varied(runner, Paint.glyph(FULL, line), [8192, -8192, 0, 0], [[125, 400, ...cases.mix(R, L, 0.5)], [800, 400, L]],
        [[100, 400, L], [375, 400, ...cases.mix(L, R, 0.5, [1, 0.5])], [800, 400, R, 0.5]], "VarColorStop");
});

suite.test("COLR variations", "change the geometry of the gradients", (runner) => {
    const half = (share) => cases.mix(R, L, share);
    cases.varied(runner, Paint.glyph(FULL, Paint.linear(TWO_STOPS, [0, 0, 1000, 0, 0, 100], PAD, 0)), [200, 0, -200, 0, 200, 0],
        [[250, 400, ...half(0.25)]], [[350, 400, ...half(0.25)], [500, 400, ...half(0.5)]], "PaintVarLinearGradient");
    cases.varied(runner, Paint.glyph(FULL, Paint.radial(TWO_STOPS, [500, 400, 0, 500, 400, 400], PAD, 0)), [100, 0, 0, 100, 0, -200],
        [[650, 400, ...half(0.375)]], [[650, 400, ...half(0.25)], [700, 400, ...half(0.5)]], "PaintVarRadialGradient");
    cases.varied(runner, Paint.glyph(FULL, Paint.sweep(TWO_STOPS, [500, 400], 0, 180, PAD, 0)), [100, 0, 0, 8192],
        [[...cases.polar(135), ...half(0.75)]], [[...cases.polar(135, [600, 400]), ...half(0.5)]], "PaintVarSweepGradient");
});

suite.test("COLR variations", "paint a radial gradient only where the radius is positive", (runner) => {
    const strip = Paint.radial(TWO_STOPS, [200, 400, 200, 800, 400, 200], PAD, 0);
    cases.varied(runner, Paint.glyph(FULL, strip), [0, 0, -300, 0, 0, -300], [[300, 400, ...cases.mix(R, L, 0.5)]], [[300, 400, NONE], [900, 400, NONE]],
        "negative radii");
    // With radii of -100 and 300, the cone starts where the radius is zero, at 0.25.
    const ring = Paint.radial(TWO_STOPS, [500, 400, 0, 500, 400, 300], PAD, 0);
    cases.varied(runner, Paint.glyph(FULL, ring), [0, 0, -100, 0, 0, 0], [[650, 400, ...cases.mix(R, L, 0.5)]],
        [[600, 400, ...cases.mix(R, L, 0.5)], [700, 400, ...cases.mix(R, L, 0.75)]], "one negative radius");
});

suite.test("COLR variations", "change the arguments of every transformation", (runner) => {
    const bar = fill(BAR, RED);
    const list = [
        ["PaintVarTransform", Paint.transform(bar, [1, 0, 0, 1, 0, 0], 0), [16384, 0, 0, -32768, 0, 0], [[230, 300], [100, 600]]],
        ["PaintVarTranslate", Paint.translate(bar, 0, 0, 0), [300, 100], [[400, 700], [100, 400]]],
        ["PaintVarScale", Paint.scale(bar, 1, 1, undefined, 0), [8192, -8192], [[280, 300], [100, 600]]],
        ["PaintVarScaleAroundCenter", Paint.scale(bar, 1, 1, [100, 400], 0), [8192, -8192, -100, 0], [[280, 400], [100, 700]]],
        ["PaintVarScaleUniform", Paint.translate(Paint.uniform(bar, 0.5, undefined, 0), 100, 0), [8192], [[250, 700], undefined]],
        ["PaintVarScaleUniformAroundCenter", Paint.uniform(bar, 1, [200, 800], 0), [-8192, 200, 0], [[250, 700], [150, 700]]],
        ["PaintVarRotate", Paint.translate(Paint.rotate(bar, 0, undefined, 0), 800, 100), [8192], [[300, 200], [900, 600]]],
        ["PaintVarRotateAroundCenter", Paint.rotate(bar, 0, [0, 0], 0), [8192, 500, 500], [[900, 100], [100, 400]]],
        ["PaintVarSkew", Paint.translate(Paint.skew(bar, 0, 0, undefined, 0), 800, 0), [4096, 0], [[500, 400], [900, 700]]],
        ["PaintVarSkewAroundCenter", Paint.skew(bar, 0, 0, [0, 0], 0), [4096, 0, 0, 400], [[400, 100], [100, 100]]]
    ];
    for (const [name, paint, rows, [gained, lost]] of list) {
        const points = (first, second) => [[...gained, first], ...(lost === undefined ? [] : [[...lost, second]])];
        cases.varied(runner, paint, rows, points(NONE, R), points(R, NONE), name);
    }
});

suite.test("COLR variations", "change the clip box", (runner) => {
    cases.varied(runner, fill(FULL, RED), [100, 0, -400, 0], [[50, 400, R], [600, 400, R], [900, 400, NONE]],
        [[50, 400, NONE], [300, 400, R], [600, 400, NONE]], "ClipBoxFormat2", { clips: [[1, 1, [0, 0, 800, 800], 0]] });
});

suite.test("COLR variations", "find their deltas through the index map", (runner) => {
    const moved = (base) => Paint.translate(fill(BAR, RED), 0, 0, base);
    const none = [0xffff, 0xffff];
    // The rows of the store move by 0, 300 and 600 units.
    for (const [entries, base, place, message] of [[[[0, 1], [0, 0]], 0, 300, "first entry for x"], [[[0, 0], [0, 0], [0, 2], [0, 0]], 2, 600, "base 2"],
        [[[0, 0], none, [0, 0]], 1, 0, "an entry without variation"], [[[0, 1], [0, 1]], NO_DELTAS, 0, "a base without variation"]]) {
        cases.varied(runner, moved(base), [0, 300, 600], [[100, 400, R]], [[place + 100, 400, R], [place === 300 ? 700 : 400, 400, NONE]], message,
            { map: VariationTables.indexMap(entries, 16, 4) });
    }
    // Both fields use the last entry, which moves the bar by 300 units in x and in y.
    cases.varied(runner, moved(7), [0, 300], [[100, 100, R]], [[400, 400, R], [400, 200, NONE]], "past the end of the map",
        { map: VariationTables.indexMap([[0, 0], [0, 1]], 16, 4) });
});

suite.test("COLR variations", "use the base as an index of the store when there is no map, and ignore it when there is no store", (runner) => {
    const store = VariationTables.store(1, [[[0, 1, 1]]], [{ used: [0], rows: [[600], [0]] }, { used: [0], rows: [[0], [300], [0]] }]);
    const moved = (base) => Paint.translate(fill(BAR, RED), 0, 0, base);
    cases.varied(runner, moved(0x10001), [], [[100, 400, R]], [[400, 400, R], [100, 400, NONE]], "subtable 1, row 1", { store });
    cases.varied(runner, moved(1), [], [[100, 400, R]], [[100, 400, R]], "no store", { store: null });
});

suite.test("COLR variations", "come with the variations of the outlines, in both versions", (runner) => {
    const tuples = [{ peak: [1], all: true, xs: [0, -500, -500, 0, 0, 0, 0, 0], ys: [0, 0, 0, 0, 0, 0, 0, 0] }];
    const tables = { "fvar": VariationTables.fvar([["AAAA", 0, 0, 100]]), "gvar": VariationTables.gvar(1, 30, { [FULL]: { tuples } }) };
    for (const table of [ColorTables.version0({ 1: [0, 1] }, [[FULL, RED]]), ColorTables.version1({ 1: fill(FULL, RED) })]) {
        const font = cases.font(table, { tables });
        cases.points(cases.look(runner, font), [[300, 400, R], [700, 400, R]], "default");
        cases.points(cases.look(runner, font, "A", "font-variation-settings: \"AAAA\" 100"), [[300, 400, R], [700, 400, NONE]], "half as wide");
    }
});
