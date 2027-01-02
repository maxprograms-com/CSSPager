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

import { Box, Matrix } from "./Matrix.mjs";
import { PdfStream } from "./PdfFile.mjs";
import { PdfFont } from "./PdfFont.mjs";

export class EmbeddedFont {
    static entry(face) {
        const { base, dict, holder } = face;
        return { base, face, font: dict, holder, descriptor: face.file.resolve(holder.get("FontDescriptor")) };
    }

    static descriptors(document) {
        const found = [];
        for (const page of document.pages) {
            const fonts = document.file.get(page.inherited("Resources"), "Font");
            for (const reference of fonts instanceof Map ? fonts.values() : []) {
                found.push(EmbeddedFont.entry(new PdfFont(document.file, reference)));
            }
        }
        return found;
    }

    constructor(document, name, face) {
        // Two instances of one font share its name, so a glyph record gives its own face.
        const entry = face === undefined ? EmbeddedFont.descriptors(document).find((item) => item.base === name) : EmbeddedFont.entry(face);
        if (entry === undefined) {
            throw new Error("The document has no font " + name);
        }
        const program = document.file.resolve(entry.descriptor.get("FontFile2") ?? entry.descriptor.get("FontFile3"));
        if (!(program instanceof PdfStream)) {
            throw new Error("The font " + name + " is not embedded");
        }
        this.face = entry.face;
        this.data = program.data();
        const map = document.file.resolve(entry.holder.get("CIDToGIDMap"));
        this.map = map instanceof PdfStream ? map.data() : undefined;
        this.tables = new Map();
        for (let i = 0; i < this.data.readUInt16BE(4); i++) {
            const at = 12 + 16 * i;
            const offset = this.data.readUInt32BE(at + 8);
            this.tables.set(this.data.toString("latin1", at, at + 4), this.data.subarray(offset, offset + this.data.readUInt32BE(at + 12)));
        }
    }

    get em() {
        return this.tables.get("head").readUInt16BE(18);
    }

    get count() {
        return this.tables.get("maxp").readUInt16BE(4);
    }

    glyphOf(code) {
        const cid = this.face.cid(code);
        return this.map === undefined ? cid : this.map.readUInt16BE(2 * cid);
    }

    bytes(glyph) {
        const loca = this.tables.get("loca");
        const long = this.tables.get("head").readInt16BE(50) === 1;
        const at = (index) => (long ? loca.readUInt32BE(4 * index) : 2 * loca.readUInt16BE(2 * index));
        return this.tables.get("glyf").subarray(at(glyph), at(glyph + 1));
    }

    points(glyph) {
        const data = this.bytes(glyph);
        if (data.length === 0) {
            return [];
        }
        return data.readInt16BE(0) < 0 ? this.composite(data) : this.simple(data);
    }

    simple(data) {
        const contours = data.readInt16BE(0);
        if (contours === 0) {
            return [];
        }
        const count = data.readUInt16BE(10 + 2 * (contours - 1)) + 1;
        let at = 10 + 2 * contours;
        at += 2 + data.readUInt16BE(at);
        const flags = [];
        while (flags.length < count) {
            const flag = data[at++];
            const repeated = (flag & 8) !== 0 ? data[at++] : 0;
            for (let i = 0; i <= repeated; i++) {
                flags.push(flag);
            }
        }
        const read = (short, same) => {
            let value = 0;
            return flags.map((flag) => {
                if ((flag & short) !== 0) {
                    value += (flag & same) !== 0 ? data[at] : -data[at];
                    at++;
                } else if ((flag & same) === 0) {
                    value += data.readInt16BE(at);
                    at += 2;
                }
                return value;
            });
        };
        const xs = read(2, 16);
        const ys = read(4, 32);
        return xs.map((x, i) => [x, ys[i]]);
    }

    composite(data) {
        const result = [];
        let at = 10;
        let flags;
        do {
            flags = data.readUInt16BE(at);
            const glyph = data.readUInt16BE(at + 2);
            at += 4;
            const wide = (flags & 1) !== 0;
            const signed = (flags & 2) !== 0;
            const argument = (index) => (wide ? (signed ? data.readInt16BE(at + 2 * index) : data.readUInt16BE(at + 2 * index))
                : signed ? data.readInt8(at + index) : data.readUInt8(at + index));
            const first = argument(0);
            const second = argument(1);
            at += wide ? 4 : 2;
            const matrix = [1, 0, 0, 1, 0, 0];
            const scale = () => {
                at += 2;
                return data.readInt16BE(at - 2) / 16384;
            };
            if ((flags & 8) !== 0) {
                matrix[0] = scale();
                matrix[3] = matrix[0];
            } else if ((flags & 0x40) !== 0) {
                matrix[0] = scale();
                matrix[3] = scale();
            } else if ((flags & 0x80) !== 0) {
                for (let i = 0; i < 4; i++) {
                    matrix[i] = scale();
                }
            }
            const child = this.points(glyph).map(([x, y]) => Matrix.apply(matrix, x, y));
            let offset = [first, second];
            if (!signed) {
                offset = [result[first][0] - child[second][0], result[first][1] - child[second][1]];
            } else if ((flags & 0x1800) === 0x0800) {
                offset = Matrix.apply(matrix, first, second);
            }
            result.push(...child.map(([x, y]) => [x + offset[0], y + offset[1]]));
        } while ((flags & 0x20) !== 0);
        return result;
    }

    box(code) {
        // Thousandths of an em, whatever the units of the embedded font are.
        const points = this.points(this.glyphOf(code)).map(([x, y]) => [(x * 1000) / this.em, (y * 1000) / this.em]);
        return Box.ofPoints(points);
    }
}
