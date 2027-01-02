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

import type { CompactOutlines, SubroutineUsage } from "../fonts/CompactOutlines.js";
import type { FontInstance } from "../fonts/Typeface.js";
import type { PathData } from "../geometry/PathGeometry.js";
import { PathGeometry } from "../geometry/PathGeometry.js";

interface Entry {
    operator: number;
    operands: Buffer;
    values: Array<number>;
}

interface Index {
    offsets: Array<number>;
    end: number;
}

interface Block {
    size: number;
    data: Buffer;
}

interface Offsets {
    charset: number;
    select: number;
    charStrings: number;
    fonts: number;
    privates: number;
}

const CHARSET: number = 15;
const ENCODING: number = 16;
const CHAR_STRINGS: number = 17;
const PRIVATE: number = 18;
const SUBROUTINES: number = 19;
const ESCAPED: number = 1200;
const FONT_DICTIONARIES: number = ESCAPED + 36;
const FONT_DICTIONARY_SELECT: number = ESCAPED + 37;
const LAST_PREDEFINED_CHARSET: number = 2;
const ESCAPE: number = 12;
const ENDCHAR: Buffer = Buffer.from([14]);
const RETURN: Buffer = Buffer.from([11]);
const FONT_BOUNDS: number = 5;
const FONT_MATRIX: number = ESCAPED + 7;
const ROS: number = ESCAPED + 30;
const CID_COUNT: number = ESCAPED + 34;
const STANDARD_STRINGS: number = 391;
const DEFAULT_UNITS: number = 1000;
const RLINETO: number = 5;
const RRCURVETO: number = 8;
const RMOVETO: number = 21;
const FIXED: number = 65536;

export class CffSubsetter {

    convert(compact: CompactOutlines, used: ReadonlySet<number>, name: string, instance: FontInstance): Buffer {
        // ISO 32000-2 §9.9.1 embeds "CFF " and not CFF2, so the outlines of the instance are written as a CID-keyed CFF
        // font (Technical Note 5176 §18) whose CIDs are the glyph indexes.
        const count: number = compact.count();
        const glyphs: Array<Buffer> = [];
        for (let glyph: number = 0; glyph < count; glyph++) {
            glyphs.push(glyph === 0 || used.has(glyph) ? this.charString(compact.outline(glyph), instance.advances[glyph] ?? 0) : ENDCHAR);
        }
        const charStrings: Buffer = this.writeIndex(glyphs);
        const charset: Buffer = Buffer.from(count > 1 ? [2, 0, 1, (count - 2) >> 8, (count - 2) & 0xFF] : [2]);
        const select: Buffer = Buffer.from([3, 0, 1, 0, 0, 0, count >> 8, count & 0xFF]);
        const header: Buffer = Buffer.from([1, 0, 4, 4]);
        const names: Buffer = this.writeIndex([Buffer.from(name, "latin1")]);
        const strings: Buffer = this.writeIndex([Buffer.from("Adobe", "latin1"), Buffer.from("Identity", "latin1")]);
        const globals: Buffer = this.writeIndex([]);
        const units: number = instance.metrics.unitsPerEm;
        const bounds: Array<number> = instance.metrics.bounds.map((value: number, index: number) => index < 2 ? Math.floor(value) : Math.ceil(value));
        const top: (charsetAt: number, selectAt: number, charStringsAt: number, fontsAt: number) => Buffer =
            (charsetAt: number, selectAt: number, charStringsAt: number, fontsAt: number): Buffer => {
                const parts: Array<Buffer> = [this.entry(ROS, [STANDARD_STRINGS, STANDARD_STRINGS + 1, 0])];
                if (units !== DEFAULT_UNITS) {
                    parts.push(this.entry(FONT_MATRIX, [1 / units, 0, 0, 1 / units, 0, 0]));
                }
                parts.push(this.entry(FONT_BOUNDS, bounds), this.entry(CID_COUNT, [count]), this.entry(CHARSET, [charsetAt]),
                    this.entry(FONT_DICTIONARY_SELECT, [selectAt]), this.entry(CHAR_STRINGS, [charStringsAt]), this.entry(FONT_DICTIONARIES, [fontsAt]));
                return this.writeIndex([Buffer.concat(parts)]);
            };
        const charsetAt: number = header.length + names.length + top(0, 0, 0, 0).length + strings.length + globals.length;
        const selectAt: number = charsetAt + charset.length;
        const charStringsAt: number = selectAt + select.length;
        const fontsAt: number = charStringsAt + charStrings.length;
        // §15: a Private DICT is required but has a length of 0 when every value is the default one.
        const fonts: Buffer = this.writeIndex([this.entry(PRIVATE, [0, fontsAt])]);
        return Buffer.concat([header, names, top(charsetAt, selectAt, charStringsAt, fontsAt), strings, globals, charset, select, charStrings, fonts]);
    }

    private charString(path: PathData | undefined, advance: number): Buffer {
        // Technical Note 5177 §3 and §4: the width comes before the arguments of the first operator and is left out when it is
        // defaultWidthX, which is 0 here; a contour closes by itself at the next rmoveto or at endchar.
        const bytes: Array<number> = [];
        const width: number = Math.round(advance * FIXED) / FIXED;
        if (width !== 0) {
            this.number(bytes, width);
        }
        let x: number = 0;
        let y: number = 0;
        let index: number = 0;
        const add: () => void = (): void => {
            // Each difference is taken between rounded positions, so rounding does not accumulate along the outline.
            const nextX: number = Math.round((path as PathData).points[index++] * FIXED) / FIXED;
            const nextY: number = Math.round((path as PathData).points[index++] * FIXED) / FIXED;
            this.number(bytes, nextX - x);
            this.number(bytes, nextY - y);
            x = nextX;
            y = nextY;
        };
        for (const verb of path?.verbs ?? []) {
            if (verb === PathGeometry.CLOSE) {
                continue;
            }
            add();
            if (verb === PathGeometry.CURVE) {
                add();
                add();
                bytes.push(RRCURVETO);
            } else {
                bytes.push(verb === PathGeometry.MOVE ? RMOVETO : RLINETO);
            }
        }
        bytes.push(ENDCHAR[0]);
        return Buffer.from(bytes);
    }

    private number(bytes: Array<number>, value: number): void {
        // Technical Note 5177 §3.2: the integer forms by magnitude, and 255 for a 16.16 fixed number.
        if (!Number.isInteger(value) || value < -32768 || value > 32767) {
            const fixed: number = Math.round(value * FIXED);
            bytes.push(255, (fixed >>> 24) & 0xFF, (fixed >>> 16) & 0xFF, (fixed >>> 8) & 0xFF, fixed & 0xFF);
        } else if (value >= -107 && value <= 107) {
            bytes.push(value + 139);
        } else if (value >= 108 && value <= 1131) {
            bytes.push(((value - 108) >> 8) + 247, (value - 108) & 0xFF);
        } else if (value >= -1131 && value <= -108) {
            bytes.push(((-value - 108) >> 8) + 251, (-value - 108) & 0xFF);
        } else {
            bytes.push(28, (value >> 8) & 0xFF, value & 0xFF);
        }
    }

    private entry(operator: number, values: ReadonlyArray<number>): Buffer {
        // Technical Note 5176 §4, Tables 3 to 5: a five byte integer, or a real number in nibbles ended by 0xf.
        const operands: Array<Buffer> = values.map((value: number): Buffer => {
            if (Number.isInteger(value)) {
                const operand: Buffer = Buffer.alloc(5);
                operand[0] = 29;
                operand.writeInt32BE(value, 1);
                return operand;
            }
            const nibbles: Array<number> = (String(value).match(/e-|[0-9.e-]/g) ?? []).map((text: string): number =>
                text === "." ? 0xA : (text === "e" ? 0xB : (text === "e-" ? 0xC : (text === "-" ? 0xE : Number(text)))));
            nibbles.push(0xF);
            if (nibbles.length % 2 !== 0) {
                nibbles.push(0xF);
            }
            const operand: Array<number> = [30];
            for (let index: number = 0; index < nibbles.length; index += 2) {
                operand.push((nibbles[index] << 4) | nibbles[index + 1]);
            }
            return Buffer.from(operand);
        });
        operands.push(Buffer.from(operator >= ESCAPED ? [ESCAPE, operator - ESCAPED] : [operator]));
        return Buffer.concat(operands);
    }

    subset(table: Buffer, used: ReadonlySet<number>, compact: CompactOutlines): Buffer {
        // Technical Note 5176 §5 to §19: the glyphs keep their indexes, so the charset and the CIDs stay as they are; the
        // CharStrings and the subroutines that no used glyph reaches become an endchar and a return.
        const requested: Set<number> = new Set<number>(used);
        requested.add(0);
        const usage: SubroutineUsage = compact.trace(requested);
        const names: Index = this.index(table, table[2]);
        const tops: Index = this.index(table, names.end);
        const strings: Index = this.index(table, tops.end);
        const globals: Index = this.index(table, strings.end);
        const top: Array<Entry> = this.dictionary(table, tops.offsets[0], tops.offsets[1]).filter((entry: Entry): boolean => entry.operator !== ENCODING);
        const charStringsAt: number | undefined = this.operand(top, CHAR_STRINGS);
        if (charStringsAt === undefined) {
            throw new Error("The font has no CharStrings INDEX");
        }
        const charStrings: Index = this.index(table, charStringsAt);
        const count: number = charStrings.offsets.length - 1;
        const kept: Array<Buffer> = [];
        for (let glyph: number = 0; glyph < count; glyph++) {
            kept.push(usage.glyphs.has(glyph) ? table.subarray(charStrings.offsets[glyph], charStrings.offsets[glyph + 1]) : ENDCHAR);
        }
        const charStringsIndex: Buffer = this.writeIndex(kept);
        const globalsIndex: Buffer = this.writeIndex(this.keep(table, globals, usage.globals));
        const charsetAt: number | undefined = this.operand(top, CHARSET);
        const charset: Buffer = charsetAt !== undefined && charsetAt > LAST_PREDEFINED_CHARSET
            ? table.subarray(charsetAt, charsetAt + this.charsetLength(table, charsetAt, count)) : Buffer.alloc(0);
        const selectAt: number | undefined = this.operand(top, FONT_DICTIONARY_SELECT);
        const select: Buffer = selectAt !== undefined ? table.subarray(selectAt, selectAt + this.selectLength(table, selectAt, count)) : Buffer.alloc(0);
        const fontsAt: number | undefined = this.operand(top, FONT_DICTIONARIES);
        const fonts: Array<Array<Entry>> = [];
        const privates: Array<Block | undefined> = [];
        if (fontsAt === undefined) {
            privates.push(this.block(table, top, usage.locals[0]));
        } else {
            const list: Index = this.index(table, fontsAt);
            for (let font: number = 0; font + 1 < list.offsets.length; font++) {
                const entries: Array<Entry> = this.dictionary(table, list.offsets[font], list.offsets[font + 1]);
                fonts.push(entries);
                privates.push(this.block(table, entries, usage.locals[font]));
            }
        }
        const fontObjects: (offsets: ReadonlyArray<number>) => Array<Buffer> = (offsets: ReadonlyArray<number>): Array<Buffer> => fonts.map((entries: Array<Entry>, font: number): Buffer => {
            const block: Block | undefined = privates[font];
            return this.serialize(entries, block === undefined ? new Map<number, Array<number>>() : new Map<number, Array<number>>([[PRIVATE, [block.size, offsets[font]]]]));
        });
        const topBytes: (offsets: Offsets, privateAt: number) => Buffer = (offsets: Offsets, privateAt: number): Buffer => {
            const patches: Map<number, Array<number>> = new Map<number, Array<number>>([[CHAR_STRINGS, [offsets.charStrings]]]);
            if (charset.length > 0) {
                patches.set(CHARSET, [offsets.charset]);
            }
            if (selectAt !== undefined) {
                patches.set(FONT_DICTIONARY_SELECT, [offsets.select]);
            }
            if (fontsAt !== undefined) {
                patches.set(FONT_DICTIONARIES, [offsets.fonts]);
            } else if (privates[0] !== undefined) {
                patches.set(PRIVATE, [privates[0].size, privateAt]);
            }
            return this.serialize(top, patches);
        };
        // Every offset is written with four bytes, so the sizes of the DICTs do not depend on the offsets and the layout can
        // be computed before they are known.
        const zero: Offsets = { charset: 0, select: 0, charStrings: 0, fonts: 0, privates: 0 };
        const base: number = names.end + this.writeIndex([topBytes(zero, 0)]).length + (strings.end - tops.end) + globalsIndex.length;
        const offsets: Offsets = { charset: base, select: 0, charStrings: 0, fonts: 0, privates: 0 };
        offsets.select = offsets.charset + charset.length;
        offsets.charStrings = offsets.select + select.length;
        offsets.fonts = offsets.charStrings + charStringsIndex.length;
        const fontsLength: number = fontsAt === undefined ? 0 : this.writeIndex(fontObjects(fonts.map((): number => 0))).length;
        offsets.privates = offsets.fonts + fontsLength;
        const places: Array<number> = [];
        let place: number = offsets.privates;
        for (const block of privates) {
            places.push(place);
            place += block === undefined ? 0 : block.data.length;
        }
        const output: Array<Buffer> = [
            table.subarray(0, names.end),
            this.writeIndex([topBytes(offsets, offsets.privates)]),
            table.subarray(tops.end, strings.end),
            globalsIndex,
            charset,
            select,
            charStringsIndex
        ];
        if (fontsAt !== undefined) {
            output.push(this.writeIndex(fontObjects(places)));
        }
        for (const block of privates) {
            if (block !== undefined) {
                output.push(block.data);
            }
        }
        return Buffer.concat(output);
    }

    private block(table: Buffer, entries: ReadonlyArray<Entry>, kept: ReadonlySet<number> | undefined): Block | undefined {
        // The Private DICT gives its size and its offset; the offset of its local subroutines counts from its own start, and
        // the INDEX of the subroutines is written right after the DICT.
        const location: Array<number> | undefined = entries.find((entry: Entry): boolean => entry.operator === PRIVATE)?.values;
        if (location === undefined || location.length < 2 || location[0] === 0) {
            return undefined;
        }
        const [size, offset]: [number, number] = [location[0], location[1]];
        const inner: Array<Entry> = this.dictionary(table, offset, offset + size);
        const subroutines: Array<number> | undefined = inner.find((entry: Entry): boolean => entry.operator === SUBROUTINES)?.values;
        if (subroutines === undefined) {
            return { size, data: table.subarray(offset, offset + size) };
        }
        const dictionary: Buffer = this.serialize(inner, new Map<number, Array<number>>([[SUBROUTINES, [this.serialize(inner, new Map<number, Array<number>>([[SUBROUTINES, [0]]])).length]]]));
        const list: Buffer = this.writeIndex(this.keep(table, this.index(table, offset + subroutines[0]), kept ?? new Set<number>()));
        return { size: dictionary.length, data: Buffer.concat([dictionary, list]) };
    }

    private keep(table: Buffer, index: Index, used: ReadonlySet<number>): Array<Buffer> {
        const objects: Array<Buffer> = [];
        for (let subroutine: number = 0; subroutine + 1 < index.offsets.length; subroutine++) {
            objects.push(used.has(subroutine) ? table.subarray(index.offsets[subroutine], index.offsets[subroutine + 1]) : RETURN);
        }
        return objects;
    }

    private operand(entries: ReadonlyArray<Entry>, operator: number): number | undefined {
        return entries.find((entry: Entry): boolean => entry.operator === operator)?.values[0];
    }

    private index(data: Buffer, offset: number): Index {
        // Technical Note 5176 §5: the offsets count "from the byte preceding object data", and an empty INDEX is the count alone.
        const count: number = data.readUInt16BE(offset);
        const header: number = offset + 2;
        if (count === 0) {
            return { offsets: [header], end: header };
        }
        const size: number = data[header];
        const base: number = header + (count + 1) * size;
        const offsets: Array<number> = [];
        for (let entry: number = 0; entry <= count; entry++) {
            offsets.push(base + data.readUIntBE(header + 1 + entry * size, size));
        }
        return { offsets, end: offsets[count] };
    }

    private writeIndex(objects: ReadonlyArray<Buffer>): Buffer {
        if (objects.length === 0) {
            return Buffer.alloc(2);
        }
        let total: number = 0;
        for (const object of objects) {
            total += object.length;
        }
        const size: number = total + 1 > 0xFFFFFF ? 4 : (total + 1 > 0xFFFF ? 3 : (total + 1 > 0xFF ? 2 : 1));
        const header: Buffer = Buffer.alloc(3 + (objects.length + 1) * size);
        header.writeUInt16BE(objects.length, 0);
        header[2] = size;
        let offset: number = 1;
        for (let entry: number = 0; entry <= objects.length; entry++) {
            header.writeUIntBE(offset, 3 + entry * size, size);
            if (entry < objects.length) {
                offset += objects[entry].length;
            }
        }
        const parts: Array<Buffer> = [header];
        for (const object of objects) {
            parts.push(object);
        }
        return Buffer.concat(parts);
    }

    private dictionary(data: Buffer, start: number, end: number): Array<Entry> {
        // Technical Note 5176 §4: operands come before their operator, and the bytes of the operands are kept as they are.
        const entries: Array<Entry> = [];
        let values: Array<number> = [];
        let begin: number = start;
        let position: number = start;
        while (position < end) {
            const byte: number = data[position];
            if (byte === 28) {
                values.push(data.readInt16BE(position + 1));
                position += 3;
            } else if (byte === 29) {
                values.push(data.readInt32BE(position + 1));
                position += 5;
            } else if (byte === 30) {
                position++;
                let more: boolean = true;
                while (more && position < end) {
                    const pair: number = data[position++];
                    more = (pair & 0x0F) !== 0x0F && (pair >> 4) !== 0x0F;
                }
                values.push(0);
            } else if (byte >= 32 && byte <= 246) {
                values.push(byte - 139);
                position++;
            } else if (byte >= 247 && byte <= 250) {
                values.push((byte - 247) * 256 + data[position + 1] + 108);
                position += 2;
            } else if (byte >= 251 && byte <= 254) {
                values.push(-(byte - 251) * 256 - data[position + 1] - 108);
                position += 2;
            } else {
                const escaped: boolean = byte === ESCAPE;
                entries.push({ operator: escaped ? ESCAPED + data[position + 1] : byte, operands: data.subarray(begin, position), values });
                position += escaped ? 2 : 1;
                values = [];
                begin = position;
            }
        }
        return entries;
    }

    private serialize(entries: ReadonlyArray<Entry>, patches: ReadonlyMap<number, Array<number>>): Buffer {
        const parts: Array<Buffer> = [];
        for (const entry of entries) {
            const values: Array<number> | undefined = patches.get(entry.operator);
            if (values === undefined) {
                parts.push(entry.operands);
            } else {
                for (const value of values) {
                    const operand: Buffer = Buffer.alloc(5);
                    operand[0] = 29;
                    operand.writeInt32BE(value, 1);
                    parts.push(operand);
                }
            }
            parts.push(entry.operator >= ESCAPED ? Buffer.from([ESCAPE, entry.operator - ESCAPED]) : Buffer.from([entry.operator]));
        }
        return Buffer.concat(parts);
    }

    private charsetLength(table: Buffer, offset: number, glyphs: number): number {
        // Technical Note 5176 §13: format 0 has a SID for each glyph after .notdef, and formats 1 and 2 have ranges, each
        // with the number of glyphs that follow its first one.
        const format: number = table[offset];
        if (format === 0) {
            return 1 + 2 * (glyphs - 1);
        }
        const step: number = format === 2 ? 4 : 3;
        let position: number = offset + 1;
        let left: number = glyphs - 1;
        while (left > 0) {
            left -= (format === 2 ? table.readUInt16BE(position + 2) : table[position + 2]) + 1;
            position += step;
        }
        return position - offset;
    }

    private selectLength(table: Buffer, offset: number, glyphs: number): number {
        // Technical Note 5176 §19: format 0 has a Font DICT for each glyph; format 3 has the ranges and a sentinel glyph.
        return table[offset] === 0 ? 1 + glyphs : 3 + 3 * table.readUInt16BE(offset + 1) + 2;
    }
}
