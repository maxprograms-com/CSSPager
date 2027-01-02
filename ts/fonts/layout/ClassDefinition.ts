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

export class ClassDefinition {

    private readonly startGlyph: number;
    private readonly classValues: Uint16Array;
    private readonly starts: Uint16Array;
    private readonly ends: Uint16Array;
    private readonly classes: Uint16Array;

    constructor(buffer: Buffer, offset: number) {
        const format: number = buffer.readUInt16BE(offset);
        this.startGlyph = 0;
        this.classValues = new Uint16Array(0);
        this.starts = new Uint16Array(0);
        this.ends = new Uint16Array(0);
        this.classes = new Uint16Array(0);
        if (format === 1) {
            this.startGlyph = buffer.readUInt16BE(offset + 2);
            const count: number = buffer.readUInt16BE(offset + 4);
            const values: Uint16Array = new Uint16Array(count);
            for (let index: number = 0; index < count; index++) {
                values[index] = buffer.readUInt16BE(offset + 6 + index * 2);
            }
            this.classValues = values;
        } else if (format === 2) {
            const count: number = buffer.readUInt16BE(offset + 2);
            const starts: Uint16Array = new Uint16Array(count);
            const ends: Uint16Array = new Uint16Array(count);
            const classes: Uint16Array = new Uint16Array(count);
            for (let index: number = 0; index < count; index++) {
                const record: number = offset + 4 + index * 6;
                starts[index] = buffer.readUInt16BE(record);
                ends[index] = buffer.readUInt16BE(record + 2);
                classes[index] = buffer.readUInt16BE(record + 4);
            }
            this.starts = starts;
            this.ends = ends;
            this.classes = classes;
        }
    }

    classOf(glyph: number): number {
        if (this.classValues.length > 0) {
            const index: number = glyph - this.startGlyph;
            return index >= 0 && index < this.classValues.length ? this.classValues[index] : 0;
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
                return this.classes[middle];
            }
        }
        return 0;
    }

    isEmpty(): boolean {
        return this.classValues.length === 0 && this.starts.length === 0;
    }
}
