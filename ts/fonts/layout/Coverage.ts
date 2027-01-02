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

export class Coverage {

    private readonly glyphs: Uint16Array;
    private readonly starts: Uint16Array;
    private readonly ends: Uint16Array;
    private readonly firstIndexes: Uint16Array;
    private readonly ranged: boolean;

    constructor(buffer: Buffer, offset: number) {
        const format: number = buffer.readUInt16BE(offset);
        const count: number = buffer.readUInt16BE(offset + 2);
        this.ranged = format === 2;
        this.glyphs = new Uint16Array(0);
        this.starts = new Uint16Array(0);
        this.ends = new Uint16Array(0);
        this.firstIndexes = new Uint16Array(0);
        if (format === 1) {
            const glyphs: Uint16Array = new Uint16Array(count);
            for (let index: number = 0; index < count; index++) {
                glyphs[index] = buffer.readUInt16BE(offset + 4 + index * 2);
            }
            this.glyphs = glyphs;
        } else if (format === 2) {
            const starts: Uint16Array = new Uint16Array(count);
            const ends: Uint16Array = new Uint16Array(count);
            const firstIndexes: Uint16Array = new Uint16Array(count);
            for (let index: number = 0; index < count; index++) {
                const record: number = offset + 4 + index * 6;
                starts[index] = buffer.readUInt16BE(record);
                ends[index] = buffer.readUInt16BE(record + 2);
                firstIndexes[index] = buffer.readUInt16BE(record + 4);
            }
            this.starts = starts;
            this.ends = ends;
            this.firstIndexes = firstIndexes;
        }
    }

    indexOf(glyph: number): number {
        if (!this.ranged) {
            let low: number = 0;
            let high: number = this.glyphs.length - 1;
            while (low <= high) {
                const middle: number = (low + high) >> 1;
                const value: number = this.glyphs[middle];
                if (value === glyph) {
                    return middle;
                }
                if (value < glyph) {
                    low = middle + 1;
                } else {
                    high = middle - 1;
                }
            }
            return -1;
        }
        let low: number = 0;
        let high: number = this.starts.length - 1;
        while (low <= high) {
            const middle: number = (low + high) >> 1;
            if (glyph < this.starts[middle]) {
                high = middle - 1;
            } else if (glyph > this.ends[middle]) {
                low = middle + 1;
            } else {
                return this.firstIndexes[middle] + glyph - this.starts[middle];
            }
        }
        return -1;
    }

    contains(glyph: number): boolean {
        return this.indexOf(glyph) >= 0;
    }
}
