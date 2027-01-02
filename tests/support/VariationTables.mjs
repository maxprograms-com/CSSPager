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

import { LayoutTable, Packed } from "./LayoutTable.mjs";

export class VariationTables {
    static f2(value) {
        return Math.round(value * 16384);
    }

    static fixed(...values) {
        const result = Buffer.alloc(4 * values.length);
        values.forEach((value, i) => result.writeInt32BE(Math.round(value * 65536), 4 * i));
        return result;
    }

    static fvar(axes, instances = [], extra = { axis: 0, instance: 0 }) {
        // Axes are tag, minimum, default and maximum; instances a name identifier and their coordinates.
        const axisSize = 20 + extra.axis;
        const instanceSize = 4 + 4 * axes.length + extra.instance;
        return Packed.pack(1, 0, 16, 2, axes.length, axisSize, instances.length, instanceSize, axes.map(([tag, ...values]) =>
            [Buffer.from(tag, "latin1"), VariationTables.fixed(...values), 0, 256, Buffer.alloc(extra.axis, 0xff)]),
            instances.map(([name, ...values]) => [name, 0, VariationTables.fixed(...values), Buffer.alloc(extra.instance, 0xff)]));
    }

    static avar(...axes) {
        return Packed.pack(1, 0, 0, axes.length, axes.map((maps) => [maps.length, maps.map((pair) => pair.map(VariationTables.f2))]));
    }

    static store(axisCount, regions, subtables) {
        // A region has start, peak and end for each axis; a subtable its regions, its rows and how many deltas are words.
        const list = Packed.pack(axisCount, regions.length, regions.map((region) => region.map((axis) => axis.map(VariationTables.f2))));
        const data = subtables.map((subtable) => {
            if (subtable === undefined) {
                return Packed.far(undefined);
            }
            const { used, rows, words = used.length } = subtable;
            const cells = rows.map((row) => row.map((delta, i) => {
                const cell = Buffer.alloc(i < words ? 2 : 1);
                cell.writeIntBE(delta, 0, cell.length);
                return cell;
            }));
            return Packed.far(Packed.pack(rows.length, words, used.length, used, cells));
        });
        return Packed.pack(1, Packed.far(list), data.length, data);
    }

    static indexMap(entries, innerBits, size) {
        const head = Buffer.from([0, ((size - 1) << 4) | (innerBits - 1), entries.length >> 8, entries.length & 0xff]);
        return Buffer.concat([head, ...entries.map(([outer, inner]) => {
            const entry = Buffer.alloc(size);
            entry.writeUIntBE(outer * 2 ** innerBits + inner, 0, size);
            return entry;
        })]);
    }

    static hvar(store, advances, left, right) {
        return Packed.pack(1, 0, Packed.far(store), Packed.far(advances), Packed.far(left), Packed.far(right));
    }

    static vvar(store, advances, top) {
        return Packed.pack(1, 0, Packed.far(store), Packed.far(advances), Packed.far(top), Packed.far(undefined), Packed.far(undefined));
    }

    static mvar(records, store, extra = 0) {
        const sorted = Object.entries(records).sort((a, b) => (a[0] < b[0] ? -1 : 1));
        return Packed.pack(1, 0, 0, 8 + extra, sorted.length, Packed.at(store), sorted.map(([tag, [outer, inner]]) =>
            [Buffer.from(tag, "latin1"), outer, inner, Buffer.alloc(extra, 0xff)]));
    }

    static index(outer, inner) {
        return Packed.pack(outer, inner, 0x8000);
    }

    static points(list, words = false) {
        if (list === undefined) {
            return Buffer.from([0]);
        }
        const steps = list.map((point, i) => point - (i === 0 ? 0 : list[i - 1]));
        const run = Buffer.alloc(words ? 2 * list.length : list.length);
        steps.forEach((step, i) => (words ? run.writeUInt16BE(step, 2 * i) : run.writeUInt8(step, i)));
        return Buffer.concat([Buffer.from([list.length, (words ? 0x80 : 0) | (list.length - 1)]), run]);
    }

    static deltas(list) {
        if (list.every((delta) => delta === 0)) {
            return Buffer.from([0x80 | (list.length - 1)]);
        }
        const words = list.some((delta) => delta < -128 || delta > 127);
        const run = Buffer.alloc(words ? 2 * list.length : list.length);
        list.forEach((delta, i) => (words ? run.writeInt16BE(delta, 2 * i) : run.writeInt8(delta, i)));
        return Buffer.concat([Buffer.from([(words ? 0x40 : 0) | (list.length - 1)]), run]);
    }

    static glyphData({ shared, tuples }) {
        // A tuple has its peak, or the index of a shared one, its own points if any, and its deltas, already packed or not.
        const f2 = (tuple) => tuple.map(VariationTables.f2);
        const heads = [];
        const bodies = [];
        for (const tuple of tuples) {
            const pack = (list) => (Buffer.isBuffer(list) ? list : VariationTables.deltas(list));
            const own = tuple.all === true || tuple.points !== undefined;
            const body = Buffer.concat([own ? VariationTables.points(tuple.points, tuple.words) : Buffer.alloc(0), pack(tuple.xs), pack(tuple.ys)]);
            const flags = (tuple.peak !== undefined ? 0x8000 : 0) | (tuple.start !== undefined ? 0x4000 : 0) | (own ? 0x2000 : 0);
            heads.push(Packed.pack(body.length, flags | (tuple.index ?? 0), f2(tuple.peak ?? []), f2(tuple.start ?? []), f2(tuple.end ?? [])));
            bodies.push(body);
        }
        const header = Buffer.concat(heads);
        const common = shared === undefined ? Buffer.alloc(0) : VariationTables.points(shared);
        const data = Buffer.concat([Packed.pack((shared === undefined ? 0 : 0x8000) | tuples.length, 4 + header.length), header, common, ...bodies]);
        return data.length % 2 === 0 ? data : Buffer.concat([data, Buffer.alloc(1)]);
    }

    static gvar(axisCount, count, glyphs, tuples = [], long = false) {
        const data = Array.from({ length: count }, (unused, i) => (glyphs[i] === undefined ? Buffer.alloc(0) : VariationTables.glyphData(glyphs[i])));
        const offsets = [0];
        for (const item of data) {
            offsets.push(offsets[offsets.length - 1] + item.length);
        }
        const places = Buffer.alloc((long ? 4 : 2) * offsets.length);
        offsets.forEach((offset, i) => (long ? places.writeUInt32BE(offset, 4 * i) : places.writeUInt16BE(offset / 2, 2 * i)));
        const shared = Packed.pack(tuples.map((tuple) => tuple.map(VariationTables.f2)));
        const start = 20 + places.length;
        const head = Packed.pack(1, 0, axisCount, tuples.length, 0, start, count, long ? 1 : 0, 0, start + shared.length);
        return Buffer.concat([head, places, shared, ...data]);
    }

    static condition(axis, minimum, maximum, format = 1) {
        return Packed.pack(format, axis, VariationTables.f2(minimum), VariationTables.f2(maximum));
    }

    static features(records) {
        // A record has its conditions, none at all for a null offset, and the lookups that replace those of each feature.
        return Packed.pack(1, 0, 0, records.length, records.map(({ conditions, changes, version = 1 }) => {
            const set = conditions === undefined ? undefined : Packed.pack(conditions.length, conditions.map((item) => Packed.far(item)));
            const list = Object.entries(changes).map(([feature, lookups]) => [Number(feature), Packed.far(LayoutTable.feature(lookups))]);
            return [Packed.far(set), Packed.far(Packed.pack(version, 0, list.length, list))];
        }));
    }
}
