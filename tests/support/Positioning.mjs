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

import { Packed, Substitution } from "./LayoutTable.mjs";

const FIELDS = ["xPlacement", "yPlacement", "xAdvance", "yAdvance", "xPlacementDevice", "yPlacementDevice", "xAdvanceDevice", "yAdvanceDevice"];

export class Positioning {
    static format(...values) {
        return FIELDS.reduce((sum, field, i) => (values.some((value) => value[field] !== undefined) ? sum + 2 ** i : sum), 0);
    }

    static value(value, format) {
        // Only the fields of the format are written; the last four are offsets to device or variation index tables.
        return FIELDS.flatMap((field, i) => ((format & (2 ** i)) === 0 ? [] : [i < 4 ? value[field] ?? 0 : Packed.at(value[field] ?? undefined)]));
    }

    static single(glyphs, value) {
        const format = Positioning.format(value);
        return { type: 1, subtables: [Packed.pack(1, Packed.at(Packed.coverage(glyphs)), format, Positioning.value(value, format))] };
    }

    static singles(map) {
        const list = Substitution.ordered(map);
        const format = Positioning.format(...list.map((item) => item[1]));
        return { type: 1, subtables: [Packed.pack(2, Packed.at(Packed.coverage(list.map((item) => item[0]))), format, list.length,
            list.map((item) => Positioning.value(item[1], format)))] };
    }

    static pairs(map, second = 0) {
        // Each first glyph has a list of second glyph, value of the first and value of the second.
        const list = Substitution.ordered(map);
        const all = list.flatMap((item) => item[1]);
        const one = Positioning.format(...all.map((pair) => pair[1]));
        const two = second === 0 ? Positioning.format(...all.map((pair) => pair[2] ?? {})) : second;
        const sets = list.map(([, entries]) => Packed.at(Packed.pack(entries.length, entries.map(([glyph, first, other]) =>
            [glyph, Positioning.value(first, one), Positioning.value(other ?? {}, two)]))));
        return { type: 2, subtables: [Packed.pack(1, Packed.at(Packed.coverage(list.map((item) => item[0]))), one, two, list.length, sets)] };
    }

    static classPairs(coverage, first, second, rows) {
        const one = Positioning.format(...rows.flat());
        return { type: 2, subtables: [Packed.pack(2, Packed.at(Packed.coverage(coverage)), one, 0, Packed.at(first), Packed.at(second), rows.length,
            rows[0].length, rows.map((row) => row.map((value) => Positioning.value(value, one))))] };
    }

    static anchor(point) {
        // An anchor is x and y, with a contour point for format 2 or two device tables for format 3.
        if (point === undefined || point === null) {
            return Packed.at(undefined);
        }
        if (point.length === 2) {
            return Packed.at(Packed.pack(1, point));
        }
        return Packed.at(point.length === 3 ? Packed.pack(2, point) : Packed.pack(3, point[0], point[1], Packed.at(point[2]), Packed.at(point[3])));
    }

    static cursive(map, flag = 0) {
        const list = Substitution.ordered(map);
        return { type: 3, flag, subtables: [Packed.pack(1, Packed.at(Packed.coverage(list.map((item) => item[0]))), list.length,
            list.map(([, { entry, exit }]) => [Positioning.anchor(entry), Positioning.anchor(exit)]))] };
    }

    static markArray(marks) {
        return Packed.pack(marks.length, marks.map(([, [value, point]]) => [value, Positioning.anchor(point)]));
    }

    static marks(type, marks, bases, classes, flags = {}) {
        // Marks give their class and anchor; bases, or the marks under them in type 6, one anchor for each class.
        const own = Substitution.ordered(marks);
        const list = Substitution.ordered(bases);
        return { type, ...flags, subtables: [Packed.pack(1, Packed.at(Packed.coverage(own.map((item) => item[0]))),
            Packed.at(Packed.coverage(list.map((item) => item[0]))), classes, Packed.at(Positioning.markArray(own)),
            Packed.at(Packed.pack(list.length, list.map((item) => item[1].map((point) => Positioning.anchor(point))))))] };
    }

    static ligatureMarks(marks, ligatures, classes) {
        const own = Substitution.ordered(marks);
        const list = Substitution.ordered(ligatures);
        const attached = list.map(([, components]) => Packed.at(Packed.pack(components.length,
            components.map((component) => component.map((point) => Positioning.anchor(point))))));
        return { type: 5, subtables: [Packed.pack(1, Packed.at(Packed.coverage(own.map((item) => item[0]))),
            Packed.at(Packed.coverage(list.map((item) => item[0]))), classes, Packed.at(Positioning.markArray(own)),
            Packed.at(Packed.pack(list.length, attached)))] };
    }

    static extension(type, table, gap = 0) {
        return { type: 9, subtables: [Substitution.extended(type, table, gap)] };
    }
}
