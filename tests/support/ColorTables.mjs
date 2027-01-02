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

import { Packed } from "./LayoutTable.mjs";
import { VariationTables } from "./VariationTables.mjs";

export class Paint {
    static byte(value) {
        return Buffer.from([value]);
    }

    static long(value) {
        const result = Buffer.alloc(4);
        result.writeUInt32BE(value);
        return result;
    }

    static child(table) {
        // An Offset24, from the start of the paint table that holds it.
        return { table, size: 3 };
    }

    static base(value) {
        return value === undefined ? [] : Paint.long(value);
    }

    static format(plain, base) {
        // The variable format of each pair follows the plain one.
        return Paint.byte(base === undefined ? plain : plain + 1);
    }

    static layers(count, first) {
        return Packed.pack(Paint.byte(1), Paint.byte(count), Paint.long(first));
    }

    static solid(entry, alpha = 1, base = undefined) {
        return Packed.pack(Paint.format(2, base), entry, VariationTables.f2(alpha), Paint.base(base));
    }

    static line(stops, extend, varies) {
        // A stop has its offset, its palette entry, its alpha and, in a variable line, the index of its deltas.
        return Paint.child(Packed.pack(Paint.byte(extend), stops.length, stops.map(([offset, entry, alpha = 1, base = 0xffffffff]) =>
            [VariationTables.f2(offset), entry, VariationTables.f2(alpha), varies ? Paint.long(base) : []])));
    }

    static linear(stops, points, extend = 0, base = undefined) {
        return Packed.pack(Paint.format(4, base), Paint.line(stops, extend, base !== undefined), points, Paint.base(base));
    }

    static radial(stops, circles, extend = 0, base = undefined) {
        return Packed.pack(Paint.format(6, base), Paint.line(stops, extend, base !== undefined), circles, Paint.base(base));
    }

    static sweep(stops, center, start, end, extend = 0, base = undefined) {
        const angle = (degrees) => VariationTables.f2(degrees / 180 - 1);
        return Packed.pack(Paint.format(8, base), Paint.line(stops, extend, base !== undefined), center, angle(start), angle(end), Paint.base(base));
    }

    static glyph(glyph, paint) {
        return Packed.pack(Paint.byte(10), Paint.child(paint), glyph);
    }

    static colorGlyph(glyph) {
        return Packed.pack(Paint.byte(11), glyph);
    }

    static transform(paint, matrix, base = undefined) {
        return Packed.pack(Paint.format(12, base), Paint.child(paint), Paint.child(Packed.pack(VariationTables.fixed(...matrix), Paint.base(base))));
    }

    static translate(paint, x, y, base = undefined) {
        return Packed.pack(Paint.format(14, base), Paint.child(paint), x, y, Paint.base(base));
    }

    static around(plain, paint, values, center, base) {
        // The formats with a center are the pair after those that use the origin.
        const format = center === undefined ? plain : plain + 2;
        return Packed.pack(Paint.format(format, base), Paint.child(paint), values.map(VariationTables.f2), center ?? [], Paint.base(base));
    }

    static scale(paint, x, y, center = undefined, base = undefined) {
        return Paint.around(16, paint, [x, y], center, base);
    }

    static uniform(paint, scale, center = undefined, base = undefined) {
        return Paint.around(20, paint, [scale], center, base);
    }

    static rotate(paint, degrees, center = undefined, base = undefined) {
        return Paint.around(24, paint, [degrees / 180], center, base);
    }

    static skew(paint, x, y, center = undefined, base = undefined) {
        return Paint.around(28, paint, [x / 180, y / 180], center, base);
    }

    static composite(mode, source, backdrop) {
        return Packed.pack(Paint.byte(32), Paint.child(source), Paint.byte(mode), Paint.child(backdrop));
    }

    static twice(mode, paint) {
        // Both offsets lead to the same table, right after this one.
        return Buffer.concat([Buffer.from([32, 0, 0, 8, mode, 0, 0, 8]), paint]);
    }
}

export class ColorTables {
    static records(glyphs) {
        // Glyph identifiers with their first layer and the number of layers.
        return Object.entries(glyphs).flatMap(([glyph, slice]) => [Number(glyph), ...slice]);
    }

    static version0(glyphs, layers) {
        return Packed.pack(0, Object.keys(glyphs).length, Packed.far(Packed.pack(ColorTables.records(glyphs))), Packed.far(Packed.pack(layers)),
            layers.length);
    }

    static clips(list) {
        return Packed.pack(Paint.byte(1), Paint.long(list.length), list.map(([first, last, box, base]) =>
            [first, last, Paint.child(Packed.pack(Paint.format(1, base), box, Paint.base(base)))]));
    }

    static version1(paints, { layers, clips, map, store, old } = {}) {
        const list = Packed.pack(Paint.long(Object.keys(paints).length), Object.entries(paints).map(([glyph, paint]) =>
            [Number(glyph), Packed.far(paint)]));
        const layerList = layers === undefined ? undefined : Packed.pack(Paint.long(layers.length), layers.map((paint) => Packed.far(paint)));
        return Packed.pack(1, old === undefined ? 0 : Object.keys(old.glyphs).length,
            Packed.far(old === undefined ? undefined : Packed.pack(ColorTables.records(old.glyphs))),
            Packed.far(old === undefined ? undefined : Packed.pack(old.layers)), old === undefined ? 0 : old.layers.length, Packed.far(list),
            Packed.far(layerList), Packed.far(clips === undefined ? undefined : ColorTables.clips(clips)), Packed.far(map), Packed.far(store));
    }

    static palettes(colors, { entries = colors.length, starts = [0], types } = {}) {
        // Colors are red, green, blue and alpha; the table stores them as blue, green, red and alpha.
        const records = Buffer.from(colors.flatMap(([r, g, b, a = 255]) => [b, g, r, a]));
        const head = [types === undefined ? 0 : 1, entries, starts.length, colors.length, Packed.far(records), starts];
        if (types === undefined) {
            return Packed.pack(head);
        }
        const flags = types === null ? undefined : Buffer.concat(types.map((type) => Paint.long(type)));
        return Packed.pack(head, Packed.far(flags), Packed.far(undefined), Packed.far(undefined));
    }

    static rectangle(x0, y0, x1, y1) {
        return Buffer.concat([Packed.pack(1, x0, y0, x1, y1, 3, 0), Buffer.from([1, 1, 1, 1]), Packed.pack(x0, x1 - x0, 0, x0 - x1, y0, 0, y1 - y0, 0)]);
    }
}
