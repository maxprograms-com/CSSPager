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

import { brotliCompressSync, deflateSync } from "node:zlib";

export class FontContainers {
    static tables(sfnt) {
        return Array.from({ length: sfnt.readUInt16BE(4) }, (unused, i) => {
            const at = 12 + 16 * i;
            const offset = sfnt.readUInt32BE(at + 8);
            return {
                tag: sfnt.subarray(at, at + 4), checksum: sfnt.readUInt32BE(at + 4),
                data: sfnt.subarray(offset, offset + sfnt.readUInt32BE(at + 12))
            };
        });
    }

    static padded(data) {
        return Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4)]);
    }

    static sfntSize(tables) {
        return tables.reduce((size, table) => size + FontContainers.padded(table.data).length, 12 + 16 * tables.length);
    }

    static woff(sfnt) {
        const tables = FontContainers.tables(sfnt);
        const header = Buffer.alloc(44);
        const directory = Buffer.alloc(20 * tables.length);
        const bodies = [];
        let offset = header.length + directory.length;
        tables.forEach((table, i) => {
            const deflated = deflateSync(table.data);
            // WOFF 1.0 §5: a table that does not get smaller is stored as it is.
            const stored = deflated.length < table.data.length ? deflated : table.data;
            table.tag.copy(directory, 20 * i);
            directory.writeUInt32BE(offset, 20 * i + 4);
            directory.writeUInt32BE(stored.length, 20 * i + 8);
            directory.writeUInt32BE(table.data.length, 20 * i + 12);
            directory.writeUInt32BE(table.checksum, 20 * i + 16);
            const body = FontContainers.padded(stored);
            bodies.push(body);
            offset += body.length;
        });
        header.write("wOFF", 0, "latin1");
        sfnt.copy(header, 4, 0, 4);
        header.writeUInt32BE(offset, 8);
        header.writeUInt16BE(tables.length, 12);
        header.writeUInt32BE(FontContainers.sfntSize(tables), 16);
        return Buffer.concat([header, directory, ...bodies]);
    }

    static base128(value) {
        const bytes = [value % 128];
        for (let rest = Math.floor(value / 128); rest > 0; rest = Math.floor(rest / 128)) {
            bytes.unshift(128 + (rest % 128));
        }
        return Buffer.from(bytes);
    }

    static woff2(sfnt) {
        const tables = FontContainers.tables(sfnt);
        const entries = tables.map((table) => {
            const tag = table.tag.toString("latin1");
            // WOFF 2.0 §5: the null transform of glyf and loca is version 3, and 63 announces a tag written in full.
            const flags = tag === "glyf" || tag === "loca" ? 0xff : 0x3f;
            return Buffer.concat([Buffer.from([flags]), table.tag, FontContainers.base128(table.data.length)]);
        });
        const compressed = brotliCompressSync(Buffer.concat(tables.map((table) => table.data)));
        const header = Buffer.alloc(48);
        const directory = Buffer.concat(entries);
        const length = header.length + directory.length + compressed.length;
        const padding = Buffer.alloc((4 - (length % 4)) % 4);
        header.write("wOF2", 0, "latin1");
        sfnt.copy(header, 4, 0, 4);
        header.writeUInt32BE(length + padding.length, 8);
        header.writeUInt16BE(tables.length, 12);
        header.writeUInt32BE(FontContainers.sfntSize(tables), 16);
        header.writeUInt32BE(compressed.length, 20);
        return Buffer.concat([header, directory, compressed, padding]);
    }

    static collection(fonts) {
        const header = Buffer.alloc(12 + 4 * fonts.length);
        header.write("ttcf", 0, "latin1");
        header.writeUInt32BE(0x00010000, 4);
        header.writeUInt32BE(fonts.length, 8);
        const bodies = [];
        let offset = header.length;
        fonts.forEach((font, i) => {
            const body = Buffer.from(FontContainers.padded(font));
            header.writeUInt32BE(offset, 12 + 4 * i);
            // Table offsets in a collection count from the start of the file.
            for (let table = 0; table < body.readUInt16BE(4); table++) {
                const at = 12 + 16 * table + 8;
                body.writeUInt32BE(body.readUInt32BE(at) + offset, at);
            }
            bodies.push(body);
            offset += body.length;
        });
        return Buffer.concat([header, ...bodies]);
    }
}
