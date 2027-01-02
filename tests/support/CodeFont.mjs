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

import { ColorFont } from "./ColorFont.mjs";

export class CodeFont extends ColorFont {
    constructor() {
        super("Codes");
    }

    cmap(codes) {
        // One segment for each character, then the closing segment the format requires.
        const count = codes.length + 1;
        const power = 1 << Math.floor(Math.log2(count));
        const format = Buffer.concat([this.words(4, 16 + 8 * count, 0, count * 2, power * 2, Math.log2(power), (count - power) * 2),
            this.words(...codes, 0xffff), this.words(0), this.words(...codes, 0xffff),
            this.words(...codes.map((code, i) => i + 1 - code), 1), Buffer.alloc(count * 2)]);
        return Buffer.concat([this.words(0, 1, 3, 1), this.longs(12), format]);
    }

    build(text) {
        // Every character of the text gets the same square glyph, so that any script can be read back from the page.
        const codes = [...new Set([...text].map((character) => character.codePointAt(0)))].sort((a, b) => a - b);
        const shape = this.rectangle(100, 900);
        const count = codes.length + 1;
        const offsets = [0, 0];
        for (let i = 1; i < count; i++) {
            offsets.push(offsets[offsets.length - 1] + shape.length);
        }
        return this.assemble({
            "OS/2": this.metrics(),
            "cmap": this.cmap(codes),
            "glyf": Buffer.concat(codes.map(() => shape)),
            "head": Buffer.concat([this.longs(0x00010000, 0x00010000, 0, 0x5f0f3cf5), this.words(3, 1000), Buffer.alloc(16),
                this.words(100, 0, 900, 800, 0, 8, 2, 0, 0)]),
            "hhea": Buffer.concat([this.longs(0x00010000), this.words(800, -200, 0, 1000, 100, 100, 900, 1, 0, 0, 0, 0, 0, 0, 0, count)]),
            "hmtx": this.words(...Array.from({ length: count }, () => [1000, 100]).flat()),
            "loca": this.words(...offsets.map((value) => value / 2)),
            "maxp": Buffer.concat([this.longs(0x00010000), this.words(count, 4, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)]),
            "name": this.names(),
            "post": this.longs(0x00030000, 0, 0, 0, 0, 0, 0, 0)
        });
    }
}
