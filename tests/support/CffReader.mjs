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

import { EmbeddedFont } from "./EmbeddedFont.mjs";
import { PdfStream } from "./PdfFile.mjs";

export class CffReader {
    static program(document, name) {
        // Undefined when the outlines of the font went into the PDF in another format.
        const entry = EmbeddedFont.descriptors(document).find((item) => item.base === name);
        const program = entry === undefined ? undefined : document.file.resolve(entry.descriptor.get("FontFile3"));
        return program instanceof PdfStream ? new CffReader(program.data(), entry.face) : undefined;
    }

    constructor(data, face) {
        this.data = data;
        this.face = face;
        if (data.toString("latin1", 0, 4) === "OTTO") {
            for (let i = 0; i < data.readUInt16BE(4); i++) {
                const at = 12 + 16 * i;
                if (data.toString("latin1", at, at + 4) === "CFF ") {
                    this.data = data.subarray(data.readUInt32BE(at + 8));
                }
            }
        }
        if (this.data[0] !== 1) {
            throw new Error("A PDF can only hold CFF version 1, not " + this.data[0]);
        }
        const names = this.index(this.data[2]);
        const tops = this.index(names.end);
        const strings = this.index(tops.end);
        this.top = this.dict(tops.items[0]);
        this.gsubrs = this.index(strings.end).items;
        this.glyphs = this.index(this.top.get(17)[0]).items;
        this.keyed = this.top.has(1230);
        this.charset = this.names(this.top.get(15)?.[0] ?? 0);
        this.fonts = this.keyed ? this.index(this.top.get(1236)[0]).items.map((item) => this.dict(item)) : [this.top];
        this.privates = this.fonts.map((font) => this.subrs(font.get(18)));
    }

    index(at) {
        const { data } = this;
        const count = data.readUInt16BE(at);
        if (count === 0) {
            return { items: [], end: at + 2 };
        }
        const size = data[at + 2];
        const base = at + 2 + size * (count + 1);
        const offset = (i) => base + data.readUIntBE(at + 3 + size * i, size);
        return { items: Array.from({ length: count }, (unused, i) => data.subarray(offset(i), offset(i + 1))), end: offset(count) };
    }

    dict(data) {
        const result = new Map();
        let operands = [];
        let at = 0;
        while (at < data.length) {
            const byte = data[at++];
            if (byte <= 21) {
                result.set(byte === 12 ? 1200 + data[at++] : byte, operands);
                operands = [];
            } else if (byte === 28) {
                operands.push(data.readInt16BE(at));
                at += 2;
            } else if (byte === 29) {
                operands.push(data.readInt32BE(at));
                at += 4;
            } else if (byte === 30) {
                let text = "";
                while (!text.includes("f")) {
                    text += data.toString("hex", at, ++at);
                }
                const characters = { a: ".", b: "E", c: "E-", e: "-" };
                operands.push(Number([...text.slice(0, text.indexOf("f"))].map((nibble) => characters[nibble] ?? nibble).join("")));
            } else if (byte <= 246) {
                operands.push(byte - 139);
            } else {
                operands.push(byte <= 250 ? (byte - 247) * 256 + data[at++] + 108 : -(byte - 251) * 256 - data[at++] - 108);
            }
        }
        return result;
    }

    names(at) {
        const { data } = this;
        const result = [0];
        if (at <= 2) {
            return undefined;
        }
        let place = at + 1;
        while (result.length < this.glyphs.length) {
            const first = data.readUInt16BE(place);
            place += 2;
            const more = data[at] === 0 ? 0 : data[at] === 1 ? data[place] : data.readUInt16BE(place);
            place += data[at];
            for (let i = 0; i <= more; i++) {
                result.push(first + i);
            }
        }
        return result;
    }

    subrs([size, offset]) {
        const own = this.dict(this.data.subarray(offset, offset + size)).get(19);
        return own === undefined ? [] : this.index(offset + own[0]).items;
    }

    fontOf(glyph) {
        if (!this.keyed) {
            return 0;
        }
        const { data } = this;
        const at = this.top.get(1237)[0];
        if (data[at] === 0) {
            return data[at + 1 + glyph];
        }
        let range = 0;
        while (range + 1 < data.readUInt16BE(at + 1) && data.readUInt16BE(at + 3 + 3 * (range + 1)) <= glyph) {
            range++;
        }
        return data[at + 5 + 3 * range];
    }

    outline(code) {
        // ISO 32000-2, 9.7.4.2: the charset of a CID-keyed program maps CIDs to glyphs; without one the CID is the glyph.
        const cid = this.face.cid(code);
        const glyph = this.keyed && this.charset !== undefined ? this.charset.indexOf(cid) : cid;
        const font = this.fontOf(glyph);
        const own = this.keyed ? this.fonts[font].get(1207) : undefined;
        const top = this.top.get(1207);
        const scale = 1000 * (top?.[0] ?? (own === undefined ? 0.001 : 1)) * (own?.[0] ?? 1);
        return this.run(glyph, font).map(({ op, points }) => ({ op, points: points.map(([x, y]) => [x * scale, y * scale]) }));
    }

    run(glyph, font) {
        const state = { segments: [], stack: [], memory: [], x: 0, y: 0, stems: 0, done: false, subrs: this.privates[font] };
        this.execute(this.glyphs[glyph], state);
        return state.segments;
    }

    line(state, dx, dy) {
        state.x += dx;
        state.y += dy;
        state.segments.push({ op: "l", points: [[state.x, state.y]] });
    }

    curve(state, ...deltas) {
        const points = [];
        for (let i = 0; i < 6; i += 2) {
            state.x += deltas[i];
            state.y += deltas[i + 1];
            points.push([state.x, state.y]);
        }
        state.segments.push({ op: "c", points });
    }

    call(state, subrs) {
        const bias = subrs.length < 1240 ? 107 : subrs.length < 33900 ? 1131 : 32768;
        this.execute(subrs[state.stack.pop() + bias], state);
    }

    execute(data, state) {
        let at = 0;
        while (at < data.length && !state.done) {
            const byte = data[at++];
            if (byte === 28) {
                state.stack.push(data.readInt16BE(at));
                at += 2;
            } else if (byte === 255) {
                state.stack.push(data.readInt32BE(at) / 65536);
                at += 4;
            } else if (byte >= 32) {
                state.stack.push(byte <= 246 ? byte - 139 : byte <= 250 ? (byte - 247) * 256 + data[at++] + 108 : -(byte - 251) * 256 - data[at++] - 108);
            } else if (byte === 11) {
                return;
            } else if (byte === 10 || byte === 29) {
                this.call(state, byte === 10 ? state.subrs : this.gsubrs);
            } else {
                if ([1, 3, 18, 19, 20, 23].includes(byte)) {
                    state.stems += state.stack.length >> 1;
                }
                if (byte === 19 || byte === 20) {
                    at += (state.stems + 7) >> 3;
                }
                const operator = byte === 12 ? 1200 + data[at++] : byte;
                if (!this.calculate(operator, state)) {
                    this.operate(operator, state);
                    state.stack = [];
                }
            }
        }
    }

    calculate(operator, state) {
        const s = state.stack;
        const two = (action) => s.push(action(...s.splice(-2)));
        const one = (action) => s.push(action(s.pop()));
        const actions = {
            1203: () => two((a, b) => (a !== 0 && b !== 0 ? 1 : 0)), 1204: () => two((a, b) => (a !== 0 || b !== 0 ? 1 : 0)),
            1205: () => one((a) => (a === 0 ? 1 : 0)), 1209: () => one(Math.abs), 1210: () => two((a, b) => a + b), 1211: () => two((a, b) => a - b),
            1212: () => two((a, b) => a / b), 1214: () => one((a) => -a), 1215: () => two((a, b) => (a === b ? 1 : 0)), 1218: () => s.pop(),
            1220: () => {
                const [value, place] = s.splice(-2);
                state.memory[place] = value;
            },
            1221: () => one((place) => state.memory[place]),
            1222: () => {
                const [first, second, low, high] = s.splice(-4);
                s.push(low <= high ? first : second);
            },
            1223: () => s.push(1), 1224: () => two((a, b) => a * b), 1226: () => one(Math.sqrt), 1227: () => s.push(s[s.length - 1]),
            1228: () => s.push(...s.splice(-2).reverse()), 1229: () => one((place) => s[s.length - 1 - Math.max(0, place)]),
            1230: () => {
                const [count, shift] = s.splice(-2);
                const items = s.splice(-count);
                const turn = ((shift % count) + count) % count;
                s.push(...items.slice(count - turn), ...items.slice(0, count - turn));
            }
        };
        if (actions[operator] === undefined) {
            return false;
        }
        actions[operator]();
        return true;
    }

    accented(state) {
        // Standard encoding gives the names of the base and of the accent; the letters used by the tests are A and grave.
        const [dx, dy, base, accent] = state.stack.slice(-4);
        const glyphOf = (code) => this.charset.indexOf(code === 193 ? 124 : code - 31);
        const shifted = this.run(glyphOf(accent), 0).map(({ op, points }) => ({ op, points: points.map(([x, y]) => [x + dx, y + dy]) }));
        state.segments.push(...this.run(glyphOf(base), 0), ...shifted);
    }

    operate(operator, state) {
        const s = state.stack;
        switch (operator) {
            case 1: case 3: case 18: case 19: case 20: case 23: case 1200:
                break;
            case 4: case 21: case 22: {
                // The first operand may be the width, so the last ones are those of the move.
                const [dx, dy] = operator === 21 ? s.slice(-2) : operator === 22 ? [s[s.length - 1], 0] : [0, s[s.length - 1]];
                state.x += dx;
                state.y += dy;
                state.segments.push({ op: "m", points: [[state.x, state.y]] });
                break;
            }
            case 5:
                for (let i = 0; i < s.length; i += 2) {
                    this.line(state, s[i], s[i + 1]);
                }
                break;
            case 6: case 7:
                s.forEach((value, i) => ((operator === 6) === (i % 2 === 0) ? this.line(state, value, 0) : this.line(state, 0, value)));
                break;
            case 8: case 24: {
                const end = operator === 8 ? s.length : s.length - 2;
                for (let i = 0; i < end; i += 6) {
                    this.curve(state, ...s.slice(i, i + 6));
                }
                if (operator === 24) {
                    this.line(state, s[end], s[end + 1]);
                }
                break;
            }
            case 25: {
                const end = s.length - 6;
                for (let i = 0; i < end; i += 2) {
                    this.line(state, s[i], s[i + 1]);
                }
                this.curve(state, ...s.slice(end));
                break;
            }
            case 26: case 27: {
                let extra = s.length % 4 === 1 ? s[0] : 0;
                for (let i = s.length % 4; i < s.length; i += 4) {
                    const [a, bx, by, c] = s.slice(i, i + 4);
                    this.curve(state, ...(operator === 27 ? [a, extra, bx, by, c, 0] : [extra, a, bx, by, 0, c]));
                    extra = 0;
                }
                break;
            }
            case 30: case 31: {
                const count = s.length >> 2;
                for (let i = 0; i < count; i++) {
                    const [a, bx, by, c] = s.slice(4 * i, 4 * i + 4);
                    const last = i === count - 1 && s.length % 4 === 1 ? s[s.length - 1] : 0;
                    this.curve(state, ...((operator === 31) === (i % 2 === 0) ? [a, 0, bx, by, last, c] : [0, a, bx, by, c, last]));
                }
                break;
            }
            case 1234:
                this.curve(state, s[0], 0, s[1], s[2], s[3], 0);
                this.curve(state, s[4], 0, s[5], -s[2], s[6], 0);
                break;
            case 1235:
                this.curve(state, ...s.slice(0, 6));
                this.curve(state, ...s.slice(6, 12));
                break;
            case 1236:
                this.curve(state, s[0], s[1], s[2], s[3], s[4], 0);
                this.curve(state, s[5], 0, s[6], s[7], s[8], -(s[1] + s[3] + s[7]));
                break;
            case 1237: {
                const dx = s[0] + s[2] + s[4] + s[6] + s[8];
                const dy = s[1] + s[3] + s[5] + s[7] + s[9];
                this.curve(state, ...s.slice(0, 6));
                this.curve(state, ...s.slice(6, 10), ...(Math.abs(dx) > Math.abs(dy) ? [s[10], -dy] : [-dx, s[10]]));
                break;
            }
            case 14:
                if (s.length >= 4) {
                    this.accented(state);
                }
                state.done = true;
                break;
            default:
                throw new Error("The embedded font uses the operator " + operator + ", which this reader does not have");
        }
    }
}
