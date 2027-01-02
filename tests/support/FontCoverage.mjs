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

import { readFileSync } from "node:fs";

// The code points that the character map of a TrueType or OpenType font gives a glyph.
export class FontCoverage {
    constructor(path) {
        this.data = readFileSync(path);
        this.points = new Set();
        const cmap = this.table("cmap");
        const count = this.data.readUInt16BE(cmap + 2);
        for (let i = 0; i < count; i++) {
            const start = cmap + this.data.readUInt32BE(cmap + 4 + i * 8 + 4);
            const format = this.data.readUInt16BE(start);
            if (format === 4) {
                this.segments(start);
            } else if (format === 12) {
                this.groups(start);
            }
        }
    }

    table(tag) {
        const count = this.data.readUInt16BE(4);
        for (let i = 0; i < count; i++) {
            const record = 12 + i * 16;
            if (this.data.toString("latin1", record, record + 4) === tag) {
                return this.data.readUInt32BE(record + 8);
            }
        }
        throw new Error("The font has no " + tag + " table");
    }

    segments(start) {
        const size = this.data.readUInt16BE(start + 6);
        const ends = start + 14;
        const starts = ends + size + 2;
        const deltas = starts + size;
        const offsets = deltas + size;
        for (let i = 0; i < size; i += 2) {
            const first = this.data.readUInt16BE(starts + i);
            const last = this.data.readUInt16BE(ends + i);
            const delta = this.data.readUInt16BE(deltas + i);
            const offset = this.data.readUInt16BE(offsets + i);
            for (let code = first; code <= last && code !== 0xffff; code++) {
                const glyph = offset === 0 ? (code + delta) & 0xffff
                    : this.data.readUInt16BE(offsets + i + offset + (code - first) * 2);
                if (glyph !== 0) {
                    this.points.add(code);
                }
            }
        }
    }

    groups(start) {
        const count = this.data.readUInt32BE(start + 12);
        for (let i = 0; i < count; i++) {
            const group = start + 16 + i * 12;
            const last = this.data.readUInt32BE(group + 4);
            for (let code = this.data.readUInt32BE(group); code <= last; code++) {
                this.points.add(code);
            }
        }
    }

    has(code) {
        return this.points.has(code);
    }
}
