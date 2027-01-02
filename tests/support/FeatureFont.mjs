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

export class FeatureFont extends ColorFont {
    constructor() {
        super("Features");
        this.count = 13;
    }

    advance(glyph) {
        // Glyph 1 is A and the others are its alternates: distinct advances show which one was drawn, even after subsetting.
        return 300 + 50 * glyph;
    }

    coverage() {
        return this.words(1, 1, 1);
    }

    single(to) {
        return { type: 1, table: Buffer.concat([this.words(2, 8, 1, to), this.coverage()]) };
    }

    alternates(...glyphs) {
        return { type: 3, table: Buffer.concat([this.words(1, 8, 1, 14), this.coverage(), this.words(glyphs.length, ...glyphs)]) };
    }

    tagged(entries) {
        let offset = 2 + 6 * entries.length;
        const records = [];
        const bodies = [];
        for (const [tag, body] of entries) {
            records.push(Buffer.concat([Buffer.from(tag, "latin1"), this.words(offset)]));
            bodies.push(body);
            offset += body.length;
        }
        return Buffer.concat([this.words(entries.length), ...records, ...bodies]);
    }

    features() {
        return [
            ["cv01", this.alternates(6, 7)],
            ["hist", this.single(12)],
            ["nalt", this.alternates(11)],
            ["ornm", this.alternates(10)],
            ["salt", this.alternates(2, 3)],
            ["ss01", this.single(4)],
            ["ss02", this.single(5)],
            ["swsh", this.alternates(8, 9)]
        ];
    }

    substitutions() {
        const features = this.features();
        const script = Buffer.concat([this.words(4, 0, 0, 0xffff, features.length), this.words(...features.map((item, i) => i))]);
        const scripts = this.tagged([["DFLT", script], ["latn", script]]);
        const featureList = this.tagged(features.map(([tag], i) => [tag, this.words(0, 1, i)]));
        const lookups = features.map(([, lookup]) => Buffer.concat([this.words(lookup.type, 0, 1, 8), lookup.table]));
        let offset = 2 + 2 * lookups.length;
        const offsets = lookups.map((lookup) => {
            const at = offset;
            offset += lookup.length;
            return at;
        });
        const lookupList = Buffer.concat([this.words(lookups.length, ...offsets), ...lookups]);
        return Buffer.concat([this.words(1, 0, 10, 10 + scripts.length, 10 + scripts.length + featureList.length), scripts, featureList,
            lookupList]);
    }

    build() {
        const glyphs = [Buffer.alloc(0)];
        for (let i = 1; i < this.count; i++) {
            glyphs.push(this.rectangle(50, this.advance(i) - 50));
        }
        const offsets = [0];
        for (const glyph of glyphs) {
            offsets.push(offsets[offsets.length - 1] + glyph.length);
        }
        const metrics = glyphs.flatMap((glyph, i) => [this.advance(i), i === 0 ? 0 : 50]);
        return this.assemble({
            "GSUB": this.substitutions(),
            "OS/2": Buffer.concat([this.words(4, 600, 400, 5, 0), this.words(650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0), Buffer.alloc(10),
                this.longs(1, 0, 0, 0), Buffer.from("NONE"), this.words(0x40, 0x41, 0x41, 800, -200, 0, 800, 200), this.longs(1, 0),
                this.words(500, 700, 0, 32, 1)]),
            "cmap": Buffer.concat([this.words(0, 1, 3, 1), this.longs(12), this.words(4, 32, 0, 4, 4, 1, 0, 0x41, 0xffff, 0, 0x41, 0xffff,
                1 - 0x41, 1, 0, 0)]),
            "glyf": Buffer.concat(glyphs),
            "head": Buffer.concat([this.longs(0x00010000, 0x00010000, 0, 0x5f0f3cf5), this.words(3, 1000), Buffer.alloc(16),
                this.words(50, 0, 900, 800, 0, 8, 2, 0, 0)]),
            "hhea": Buffer.concat([this.longs(0x00010000), this.words(800, -200, 0, 900, 0, 0, 900, 1, 0, 0, 0, 0, 0, 0, 0, this.count)]),
            "hmtx": this.words(...metrics),
            "loca": this.words(...offsets.map((value) => value / 2)),
            "maxp": Buffer.concat([this.longs(0x00010000), this.words(this.count, 4, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)]),
            "name": this.names(),
            "post": this.longs(0x00030000, 0, 0, 0, 0, 0, 0, 0)
        });
    }
}
