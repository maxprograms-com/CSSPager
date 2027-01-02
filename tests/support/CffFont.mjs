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

import { OpenTypeFont } from "./OpenTypeFont.mjs";

const OPERATORS = {
    hstem: [1], vstem: [3], vmoveto: [4], rlineto: [5], hlineto: [6], vlineto: [7], rrcurveto: [8], callsubr: [10], return: [11], endchar: [14],
    vsindex: [15], blend: [16], hstemhm: [18], hintmask: [19], cntrmask: [20], rmoveto: [21], hmoveto: [22], vstemhm: [23], rcurveline: [24],
    rlinecurve: [25], vvcurveto: [26], hhcurveto: [27], callgsubr: [29], vhcurveto: [30], hvcurveto: [31], and: [12, 3], or: [12, 4], not: [12, 5],
    abs: [12, 9], add: [12, 10], sub: [12, 11], div: [12, 12], neg: [12, 14], eq: [12, 15], drop: [12, 18], put: [12, 20], get: [12, 21],
    ifelse: [12, 22], random: [12, 23], mul: [12, 24], sqrt: [12, 26], dup: [12, 27], exch: [12, 28], index: [12, 29], roll: [12, 30],
    hflex: [12, 34], flex: [12, 35], hflex1: [12, 36], flex1: [12, 37]
};

export class CharString {
    static number(value) {
        if (!Number.isInteger(value)) {
            const fixed = Buffer.alloc(5, 0xff);
            fixed.writeInt32BE(Math.round(value * 65536), 1);
            return fixed;
        }
        if (value >= -107 && value <= 107) {
            return Buffer.from([value + 139]);
        }
        if (value >= 108 && value <= 1131) {
            return Buffer.from([247 + ((value - 108) >> 8), (value - 108) & 0xff]);
        }
        if (value <= -108 && value >= -1131) {
            return Buffer.from([251 + ((-value - 108) >> 8), (-value - 108) & 0xff]);
        }
        return CharString.short(value);
    }

    static short(value) {
        return Buffer.from([28, (value >> 8) & 0xff, value & 0xff]);
    }

    static build(...items) {
        // Numbers, names of operators and bytes that are taken as they are, such as those of a mask.
        return Buffer.concat(items.flat(Infinity).map((item) => {
            if (Buffer.isBuffer(item)) {
                return item;
            }
            return typeof item === "number" ? CharString.number(item) : Buffer.from(OPERATORS[item]);
        }));
    }
}

export class Dict {
    static long(value) {
        const result = Buffer.alloc(5, 29);
        result.writeInt32BE(value, 1);
        return result;
    }

    static real(text) {
        const nibbles = [...text.replace("E-", "c")].map((character) => (character === "." ? "a" : character === "E" ? "b" : character === "-" ? "e"
            : character));
        const digits = nibbles.join("") + (nibbles.length % 2 === 0 ? "ff" : "f");
        return Buffer.concat([Buffer.from([30]), Buffer.from(digits, "hex")]);
    }

    static entry(operator, ...values) {
        return Buffer.concat([...values.map((value) => (Buffer.isBuffer(value) ? value : CharString.number(value))), Buffer.from([operator].flat())]);
    }
}

export class CffFont {
    static index(items, wide, size = 0) {
        // CFF2 counts the objects with four bytes and CFF with two.
        const count = Buffer.alloc(wide ? 4 : 2);
        count.writeUIntBE(items.length, 0, count.length);
        if (items.length === 0) {
            return count;
        }
        const total = 1 + items.reduce((sum, item) => sum + item.length, 0);
        const width = Math.max(size, total < 0x100 ? 1 : total < 0x10000 ? 2 : 3);
        const offsets = Buffer.alloc(width * (items.length + 1));
        let offset = 1;
        items.forEach((item, i) => {
            offsets.writeUIntBE(offset, width * i, width);
            offset += item.length;
        });
        offsets.writeUIntBE(offset, width * items.length, width);
        return Buffer.concat([count, Buffer.from([width]), offsets, ...items]);
    }

    static place(build) {
        // Offsets have a fixed size, so a first pass with zeros gives the position of every block.
        const draft = build(() => 0);
        const starts = {};
        let position = 0;
        for (const [name, block] of draft) {
            starts[name] = position;
            position += block.length;
        }
        return Buffer.concat(build((name) => starts[name]).map((item) => item[1]));
    }

    static privates(list, starts, wide, size) {
        // A Private DICT has its own entries and, right after it, its subroutines.
        return list.flatMap(({ entries = [], subrs }, i) => {
            const length = Buffer.concat(entries).length;
            const dict = Buffer.concat([...entries, ...(subrs === undefined ? [] : [Dict.entry(19, Dict.long(length + 6))])]);
            return [["private" + i, dict], ["subrs" + i, subrs === undefined ? Buffer.alloc(0) : CffFont.index(subrs, wide, size)]];
        });
    }

    static dictLength({ entries = [], subrs }) {
        return Buffer.concat(entries).length + (subrs === undefined ? 0 : 6);
    }

    static version1({ glyphs, gsubrs = [], privates = [{}], top = [], strings = [], charset, select, header = 4, size, name = "Other" }) {
        const keyed = select !== undefined;
        return CffFont.place((at) => {
            const start = Buffer.alloc(header);
            start.set([1, 0, header, 4]);
            const dict = Buffer.concat([
                ...(keyed ? [Dict.entry([12, 30], 391, 392, 0)] : []), ...top, ...(charset === undefined ? [] : [Dict.entry(15, Dict.long(at("charset")))]),
                Dict.entry(17, Dict.long(at("glyphs"))),
                ...(keyed ? [Dict.entry([12, 36], Dict.long(at("fonts"))), Dict.entry([12, 37], Dict.long(at("select")))]
                    : [Dict.entry(18, Dict.long(CffFont.dictLength(privates[0])), Dict.long(at("private0")))])
            ]);
            const fonts = privates.map((item, i) => Dict.entry(18, Dict.long(CffFont.dictLength(item)), Dict.long(at("private" + i))));
            const texts = (keyed ? ["Adobe", "Identity"] : strings).map((text) => Buffer.from(text, "latin1"));
            return [["header", start], ["names", CffFont.index([Buffer.from(name, "latin1")], false, size)], ["top", CffFont.index([dict], false, size)],
                ["strings", CffFont.index(texts, false, size)], ["gsubrs", CffFont.index(gsubrs, false, size)], ["charset", charset ?? Buffer.alloc(0)],
                ["select", select ?? Buffer.alloc(0)], ["glyphs", CffFont.index(glyphs, false, size)],
                ["fonts", keyed ? CffFont.index(fonts, false, size) : Buffer.alloc(0)], ...CffFont.privates(privates, at, false, size)];
        });
    }

    static version2({ glyphs, gsubrs = [], privates = [{}], top = [], select, store, header = 5, size }) {
        return CffFont.place((at) => {
            const dict = Buffer.concat([...top, Dict.entry(17, Dict.long(at("glyphs"))), Dict.entry([12, 36], Dict.long(at("fonts"))),
                ...(select === undefined ? [] : [Dict.entry([12, 37], Dict.long(at("select")))]),
                ...(store === undefined ? [] : [Dict.entry(24, Dict.long(at("store")))])]);
            const start = Buffer.alloc(header);
            start.set([2, 0, header, dict.length >> 8, dict.length & 0xff]);
            const fonts = privates.map((item, i) => {
                const length = CffFont.dictLength(item);
                return Dict.entry(18, Dict.long(length), Dict.long(length === 0 ? 0 : at("private" + i)));
            });
            const length = Buffer.alloc(2);
            length.writeUInt16BE(store?.length ?? 0);
            return [["header", start], ["top", dict], ["gsubrs", CffFont.index(gsubrs, true, size)],
                ["store", store === undefined ? Buffer.alloc(0) : Buffer.concat([length, store])], ["select", select ?? Buffer.alloc(0)],
                ["glyphs", CffFont.index(glyphs, true, size)], ["fonts", CffFont.index(fonts, true, size)], ...CffFont.privates(privates, at, true, size)];
        });
    }

    static file(tag, table, count, options = {}) {
        // The rest of the font comes from OpenTypeFont; maxp has the short version that belongs to these outlines.
        const base = new OpenTypeFont();
        const data = Buffer.from(new OpenTypeFont({
            ...options, count,
            tables: { "glyf": undefined, "loca": undefined, "maxp": Buffer.concat([base.longs(0x5000), base.words(count)]), [tag]: table, ...options.tables }
        }).build());
        data.write("OTTO", 0, "latin1");
        return data;
    }
}
