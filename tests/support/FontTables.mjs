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

export class FontTables {
    constructor(path) {
        this.data = readFileSync(path);
        this.tables = new Map();
        const count = this.data.readUInt16BE(4);
        for (let i = 0; i < count; i++) {
            const at = 12 + 16 * i;
            const offset = this.data.readUInt32BE(at + 8);
            this.tables.set(this.data.toString("latin1", at, at + 4), this.data.subarray(offset, offset + this.data.readUInt32BE(at + 12)));
        }
    }

    get unitsPerEm() {
        return this.tables.get("head").readUInt16BE(18);
    }

    superscriptSize() {
        return this.tables.get("OS/2").readInt16BE(20) / this.unitsPerEm;
    }

    mathScales() {
        const table = this.tables.get("MATH");
        const constants = table.readUInt16BE(4);
        return { script: table.readInt16BE(constants) / 100, scriptScript: table.readInt16BE(constants + 2) / 100 };
    }

    name(id) {
        const table = this.tables.get("name");
        const count = table.readUInt16BE(2);
        const start = table.readUInt16BE(4);
        for (let i = 0; i < count; i++) {
            const at = 6 + 12 * i;
            if (table.readUInt16BE(at) === 3 && table.readUInt16BE(at + 4) === 0x409 && table.readUInt16BE(at + 6) === id) {
                const offset = start + table.readUInt16BE(at + 10);
                return Buffer.from(table.subarray(offset, offset + table.readUInt16BE(at + 8))).swap16().toString("utf16le");
            }
        }
        return undefined;
    }

    instances() {
        const table = this.tables.get("fvar");
        const axesStart = table.readUInt16BE(4);
        const axisCount = table.readUInt16BE(8);
        const axisSize = table.readUInt16BE(10);
        const instanceCount = table.readUInt16BE(12);
        const instanceSize = table.readUInt16BE(14);
        const tags = Array.from({ length: axisCount }, (unused, i) => table.toString("latin1", axesStart + i * axisSize,
            axesStart + i * axisSize + 4));
        return Array.from({ length: instanceCount }, (unused, i) => {
            const at = axesStart + axisCount * axisSize + i * instanceSize;
            const coordinates = Object.fromEntries(tags.map((tag, axis) => [tag, table.readInt32BE(at + 4 + 4 * axis) / 65536]));
            return { name: this.name(table.readUInt16BE(at)), coordinates };
        });
    }
}
