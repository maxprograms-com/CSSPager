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

import type { ItemVariationStore } from "../Typeface.js";
import { VariationReader } from "../VariationReader.js";
import { ClassDefinition } from "./ClassDefinition.js";
import { Coverage } from "./Coverage.js";

export class GlyphDefinition {

    static readonly BASE: number = 1;
    static readonly LIGATURE: number = 2;
    static readonly MARK: number = 3;

    readonly variationStore?: ItemVariationStore;
    private readonly glyphClasses?: ClassDefinition;
    private readonly markAttachClasses?: ClassDefinition;
    private readonly markGlyphSets: Array<Coverage> = [];

    constructor(buffer: Buffer) {
        // OpenType GDEF header: version 1.2 adds the mark glyph sets and version 1.3 the item variation store that the
        // VariationIndex tables of GPOS refer to.
        const minorVersion: number = buffer.readUInt16BE(2);
        const glyphClassOffset: number = buffer.readUInt16BE(4);
        const markAttachOffset: number = buffer.readUInt16BE(10);
        if (glyphClassOffset !== 0) {
            this.glyphClasses = new ClassDefinition(buffer, glyphClassOffset);
        }
        if (markAttachOffset !== 0) {
            this.markAttachClasses = new ClassDefinition(buffer, markAttachOffset);
        }
        const setsOffset: number = minorVersion >= 2 ? buffer.readUInt16BE(12) : 0;
        if (setsOffset !== 0) {
            const count: number = buffer.readUInt16BE(setsOffset + 2);
            for (let index: number = 0; index < count; index++) {
                this.markGlyphSets.push(new Coverage(buffer, setsOffset + buffer.readUInt32BE(setsOffset + 4 + index * 4)));
            }
        }
        const storeOffset: number = minorVersion >= 3 ? buffer.readUInt32BE(14) : 0;
        if (storeOffset !== 0) {
            this.variationStore = new VariationReader().store(buffer, storeOffset);
        }
    }

    hasGlyphClasses(): boolean {
        return this.glyphClasses !== undefined && !this.glyphClasses.isEmpty();
    }

    glyphClassOf(glyph: number): number {
        return this.glyphClasses === undefined ? 0 : this.glyphClasses.classOf(glyph);
    }

    markAttachClassOf(glyph: number): number {
        return this.markAttachClasses === undefined ? 0 : this.markAttachClasses.classOf(glyph);
    }

    inMarkGlyphSet(setIndex: number, glyph: number): boolean {
        const set: Coverage | undefined = this.markGlyphSets[setIndex];
        return set !== undefined && set.contains(glyph);
    }
}
