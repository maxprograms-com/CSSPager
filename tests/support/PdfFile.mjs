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

import { inflateSync } from "node:zlib";
import { PdfKeyword, PdfLexer, PdfName, PdfRef } from "./PdfLexer.mjs";

export class PdfStream {
    constructor(dict, raw, file) {
        this.dict = dict;
        this.raw = raw;
        this.file = file;
        this.decoded = undefined;
    }

    get(key) {
        return this.file.resolve(this.dict.get(key));
    }

    filters() {
        const filter = this.get("Filter");
        if (filter === undefined || filter === null) {
            return [];
        }
        return (Array.isArray(filter) ? filter : [filter]).map((item) => this.file.resolve(item).value);
    }

    data() {
        if (this.decoded === undefined) {
            let data = this.raw;
            const parms = this.get("DecodeParms");
            const names = this.filters();
            for (let i = 0; i < names.length; i++) {
                const parm = this.file.resolve(Array.isArray(parms) ? parms[i] : parms);
                if (names[i] === "FlateDecode") {
                    data = this.predict(inflateSync(data), parm);
                } else if (names[i] === "ASCIIHexDecode") {
                    data = Buffer.from(data.toString("latin1").replace(/[^0-9A-Fa-f]/g, ""), "hex");
                } else if (names[i] === "ASCII85Decode") {
                    data = this.ascii85(data);
                } else {
                    break;
                }
            }
            this.decoded = data;
        }
        return this.decoded;
    }

    ascii85(data) {
        const text = data.toString("latin1").replace(/\s/g, "").replace(/~>.*$/, "");
        const bytes = [];
        let group = [];
        const flush = (count) => {
            let value = 0;
            for (let i = 0; i < 5; i++) {
                value = value * 85 + (i < group.length ? group[i] : 84);
            }
            const four = [Math.floor(value / 16777216) % 256, Math.floor(value / 65536) % 256, Math.floor(value / 256) % 256, value % 256];
            bytes.push(...four.slice(0, count));
            group = [];
        };
        for (const character of text) {
            if (character === "z" && group.length === 0) {
                bytes.push(0, 0, 0, 0);
                continue;
            }
            group.push(character.charCodeAt(0) - 33);
            if (group.length === 5) {
                flush(4);
            }
        }
        if (group.length > 0) {
            flush(group.length - 1);
        }
        return Buffer.from(bytes);
    }

    predict(data, parms) {
        if (!(parms instanceof Map)) {
            return data;
        }
        const predictor = this.file.resolve(parms.get("Predictor")) ?? 1;
        if (predictor < 10) {
            return data;
        }
        const colors = this.file.resolve(parms.get("Colors")) ?? 1;
        const bits = this.file.resolve(parms.get("BitsPerComponent")) ?? 8;
        const columns = this.file.resolve(parms.get("Columns")) ?? 1;
        const pixel = Math.max(1, Math.ceil((colors * bits) / 8));
        const row = Math.ceil((colors * bits * columns) / 8);
        const rows = Math.floor(data.length / (row + 1));
        const result = Buffer.alloc(rows * row);
        for (let y = 0; y < rows; y++) {
            const type = data[y * (row + 1)];
            for (let x = 0; x < row; x++) {
                const left = x >= pixel ? result[y * row + x - pixel] : 0;
                const up = y > 0 ? result[(y - 1) * row + x] : 0;
                const corner = y > 0 && x >= pixel ? result[(y - 1) * row + x - pixel] : 0;
                let base = 0;
                if (type === 1) {
                    base = left;
                } else if (type === 2) {
                    base = up;
                } else if (type === 3) {
                    base = Math.floor((left + up) / 2);
                } else if (type === 4) {
                    const estimate = left + up - corner;
                    const a = Math.abs(estimate - left);
                    const b = Math.abs(estimate - up);
                    const c = Math.abs(estimate - corner);
                    base = a <= b && a <= c ? left : b <= c ? up : corner;
                }
                result[y * row + x] = (data[y * (row + 1) + 1 + x] + base) & 0xff;
            }
        }
        return result;
    }
}

export class PdfFile {
    constructor(buffer) {
        this.buffer = buffer;
        this.entries = new Map();
        this.cache = new Map();
        this.trailer = new Map();
        this.readCrossReferences();
    }

    readCrossReferences() {
        const marker = this.buffer.lastIndexOf("startxref");
        if (marker === -1) {
            throw new Error("Not a PDF file: no startxref");
        }
        const lexer = new PdfLexer(this.buffer, marker + 9);
        const pending = [lexer.next()];
        const visited = new Set();
        while (pending.length > 0) {
            const offset = pending.shift();
            if (typeof offset !== "number" || visited.has(offset)) {
                continue;
            }
            visited.add(offset);
            const trailer = this.readSection(offset);
            for (const [key, value] of trailer) {
                if (!this.trailer.has(key)) {
                    this.trailer.set(key, value);
                }
            }
            if (trailer.has("XRefStm")) {
                pending.push(trailer.get("XRefStm"));
            }
            if (trailer.has("Prev")) {
                pending.push(trailer.get("Prev"));
            }
        }
    }

    readSection(offset) {
        const lexer = new PdfLexer(this.buffer, offset);
        const first = lexer.next();
        if (first instanceof PdfKeyword && first.value === "xref") {
            for (;;) {
                const start = lexer.next();
                if (start instanceof PdfKeyword) {
                    return lexer.next();
                }
                const count = lexer.next();
                for (let i = 0; i < count; i++) {
                    const position = lexer.next();
                    lexer.next();
                    const kind = lexer.next().value;
                    if (kind === "n" && !this.entries.has(start + i)) {
                        this.entries.set(start + i, { offset: position });
                    }
                }
            }
        }
        const stream = this.readObjectAt(offset);
        const widths = stream.dict.get("W");
        const index = stream.dict.get("Index") ?? [0, stream.dict.get("Size")];
        const data = stream.data();
        let at = 0;
        const field = (width, fallback) => {
            if (width === 0) {
                return fallback;
            }
            let value = 0;
            for (let i = 0; i < width; i++) {
                value = value * 256 + data[at++];
            }
            return value;
        };
        for (let section = 0; section < index.length; section += 2) {
            for (let i = 0; i < index[section + 1]; i++) {
                const type = field(widths[0], 1);
                const second = field(widths[1], 0);
                const third = field(widths[2], 0);
                const number = index[section] + i;
                if (this.entries.has(number)) {
                    continue;
                }
                if (type === 1) {
                    this.entries.set(number, { offset: second });
                } else if (type === 2) {
                    this.entries.set(number, { container: second, index: third });
                }
            }
        }
        return stream.dict;
    }

    readObjectAt(offset) {
        const lexer = new PdfLexer(this.buffer, offset);
        lexer.next();
        lexer.next();
        const header = lexer.next();
        let value;
        if (header instanceof PdfKeyword && header.value === "obj") {
            value = lexer.next();
        } else {
            value = header;
        }
        if (!(value instanceof Map)) {
            return value;
        }
        lexer.skip();
        if (this.buffer.toString("latin1", lexer.position, lexer.position + 6) !== "stream") {
            return value;
        }
        let start = lexer.position + 6;
        if (this.buffer[start] === 13) {
            start++;
        }
        if (this.buffer[start] === 10) {
            start++;
        }
        const length = this.resolve(value.get("Length"));
        return new PdfStream(value, this.buffer.subarray(start, start + length), this);
    }

    object(number) {
        if (this.cache.has(number)) {
            return this.cache.get(number);
        }
        const entry = this.entries.get(number);
        let value = null;
        if (entry !== undefined && entry.offset !== undefined) {
            value = this.readObjectAt(entry.offset);
        } else if (entry !== undefined) {
            const container = this.object(entry.container);
            const data = container.data();
            const first = container.get("First");
            const header = new PdfLexer(data, 0);
            let position = 0;
            for (let i = 0; i <= entry.index; i++) {
                header.next();
                position = header.next();
            }
            value = new PdfLexer(data, first + position).next();
        }
        this.cache.set(number, value);
        return value;
    }

    resolve(value) {
        let current = value;
        while (current instanceof PdfRef) {
            current = this.object(current.num);
        }
        return current;
    }

    get(dictionary, ...path) {
        let current = this.resolve(dictionary);
        for (const key of path) {
            if (current instanceof PdfStream) {
                current = current.dict;
            }
            if (current instanceof Map) {
                current = this.resolve(current.get(key));
            } else if (Array.isArray(current)) {
                current = this.resolve(current[key]);
            } else {
                return undefined;
            }
        }
        return current;
    }

    name(value) {
        const resolved = this.resolve(value);
        return resolved instanceof PdfName ? resolved.value : undefined;
    }

    catalog() {
        return this.resolve(this.trailer.get("Root"));
    }
}
