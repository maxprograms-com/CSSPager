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

export class BitmapTables {
    static words(...values) {
        const result = Buffer.alloc(2 * values.length);
        values.forEach((value, i) => result.writeUInt16BE(value & 0xffff, 2 * i));
        return result;
    }

    static longs(...values) {
        const result = Buffer.alloc(4 * values.length);
        values.forEach((value, i) => result.writeUInt32BE(value, 4 * i));
        return result;
    }

    static bytes(...values) {
        return Buffer.from(values.map((value) => value & 0xff));
    }

    static sbix(count, strikes, flags = 1) {
        // A strike has its pixels per em and, for each glyph, the origin offsets, the type and the data of its graphic.
        const data = strikes.map(({ ppem, glyphs }) => {
            const start = 4 + 4 * (count + 1);
            const offsets = [];
            const items = [];
            let end = start;
            for (let glyph = 0; glyph < count; glyph++) {
                offsets.push(end);
                if (glyphs[glyph] !== undefined) {
                    const [x, y, type, graphic] = glyphs[glyph];
                    const item = Buffer.concat([BitmapTables.words(x, y), Buffer.from(type, "latin1"), graphic]);
                    items.push(item);
                    end += item.length;
                }
            }
            return Buffer.concat([BitmapTables.words(ppem, 72), BitmapTables.longs(...offsets, end), ...items]);
        });
        const starts = data.map((unused, i) => data.slice(0, i).reduce((sum, item) => sum + item.length, 8 + 4 * data.length));
        return Buffer.concat([BitmapTables.words(1, flags), BitmapTables.longs(data.length, ...starts), ...data]);
    }

    static index({ format, image, metrics, glyphs }, position) {
        // The glyphs are the data of each one in CBDT, all of them in one run that starts at the given position.
        const ids = Object.keys(glyphs).map(Number);
        const [first, last] = [ids[0], ids[ids.length - 1]];
        const head = Buffer.concat([BitmapTables.words(format, image), BitmapTables.longs(position)]);
        const size = glyphs[first].length;
        const starts = ids.map((unused, i) => ids.slice(0, i).reduce((sum, id) => sum + glyphs[id].length, 0));
        const end = starts[starts.length - 1] + glyphs[last].length;
        // A glyph that is missing from a contiguous range has the offset of the next one.
        const range = Array.from({ length: last - first + 1 }, (unused, i) => starts[ids.findIndex((id) => id >= first + i)]);
        const pad = (table) => Buffer.concat([table, Buffer.alloc((4 - (table.length % 4)) % 4)]);
        const body = {
            1: () => BitmapTables.longs(...range, end),
            2: () => Buffer.concat([BitmapTables.longs(size), BitmapTables.bytes(...metrics)]),
            3: () => BitmapTables.words(...range, end),
            4: () => Buffer.concat([BitmapTables.longs(ids.length), BitmapTables.words(...ids.flatMap((id, i) => [id, starts[i]]), 0, end)]),
            5: () => Buffer.concat([BitmapTables.longs(size), BitmapTables.bytes(...metrics), BitmapTables.longs(ids.length), BitmapTables.words(...ids)])
        }[format]();
        return { first, last, table: pad(Buffer.concat([head, body])), data: Buffer.concat(ids.map((id) => glyphs[id])) };
    }

    static color(strikes) {
        // Returns CBLC and CBDT. A strike has its pixels per em, its bit depth, its flags and its index subtables.
        const data = [BitmapTables.words(3, 0)];
        const sizes = [];
        const lists = [];
        let position = 4;
        let offset = 8 + 48 * strikes.length;
        for (const { ppem, depth = 32, flags = 1, subtables } of strikes) {
            const built = subtables.map((subtable) => {
                const result = BitmapTables.index(subtable, position);
                data.push(result.data);
                position += result.data.length;
                return result;
            });
            let start = 8 * built.length;
            const records = built.map(({ first, last, table }) => {
                start += table.length;
                return Buffer.concat([BitmapTables.words(first, last), BitmapTables.longs(start - table.length)]);
            });
            const list = Buffer.concat([...records, ...built.map((item) => item.table)]);
            const [horizontal, vertical] = Array.isArray(ppem) ? ppem : [ppem, ppem];
            sizes.push(BitmapTables.longs(offset, list.length, built.length, 0), Buffer.alloc(24),
                BitmapTables.words(Math.min(...built.map((item) => item.first)), Math.max(...built.map((item) => item.last))),
                BitmapTables.bytes(horizontal, vertical, depth, flags));
            lists.push(list);
            offset += list.length;
        }
        return {
            "CBLC": Buffer.concat([BitmapTables.words(3, 0), BitmapTables.longs(strikes.length), ...sizes, ...lists]), "CBDT": Buffer.concat(data)
        };
    }

    static png(metrics, image) {
        // Formats 17 and 18 start with small or big metrics; format 19 has none, they are in the index subtable.
        return Buffer.concat([BitmapTables.bytes(...metrics), BitmapTables.longs(image.length), image]);
    }

    static components(metrics, list) {
        // Small metrics need a byte of padding before the count.
        const pad = metrics.length === 5 ? [0] : [];
        return Buffer.concat([BitmapTables.bytes(...metrics, ...pad), BitmapTables.words(list.length),
            ...list.map(([glyph, x, y]) => Buffer.concat([BitmapTables.words(glyph), BitmapTables.bytes(x, y)]))]);
    }
}
