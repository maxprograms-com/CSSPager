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

import { CharacterMapLookup } from "../CharacterMapLookup.js";
import type { Typeface } from "../Typeface.js";
import { GlyphDefinition } from "./GlyphDefinition.js";
import { LayoutTable } from "./LayoutTable.js";

export class FontLayout {

    private static readonly layouts: WeakMap<Typeface, FontLayout> = new WeakMap<Typeface, FontLayout>();

    readonly typeface: Typeface;
    readonly gsub?: LayoutTable;
    readonly gpos?: LayoutTable;
    readonly gdef?: GlyphDefinition;
    readonly aat: boolean;
    private readonly lookup: CharacterMapLookup = new CharacterMapLookup();

    private constructor(typeface: Typeface, damaged: boolean) {
        this.typeface = typeface;
        this.aat = !damaged;
        if (damaged) {
            return;
        }
        const gsub: LayoutTable | undefined = this.layoutTable(false, typeface.tables["GSUB"]);
        const gpos: LayoutTable | undefined = this.layoutTable(true, typeface.tables["GPOS"]);
        const gdef: GlyphDefinition | undefined = this.glyphDefinition(typeface.tables["GDEF"]);
        if (gsub !== undefined) {
            this.gsub = gsub;
        }
        if (gpos !== undefined) {
            this.gpos = gpos;
        }
        if (gdef !== undefined) {
            this.gdef = gdef;
        }
    }

    static of(typeface: Typeface): FontLayout {
        let layout: FontLayout | undefined = FontLayout.layouts.get(typeface);
        if (layout === undefined) {
            layout = new FontLayout(typeface, false);
            FontLayout.layouts.set(typeface, layout);
        }
        return layout;
    }

    static discard(typeface: Typeface): FontLayout {
        // OpenType: a layout table that cannot be read is treated as missing, so a font whose lookups lie outside their tables
        // is shaped by its character map alone.
        const layout: FontLayout = new FontLayout(typeface, true);
        FontLayout.layouts.set(typeface, layout);
        return layout;
    }

    glyphOf(codepoint: number): number {
        return this.lookup.glyphOf(this.typeface.characters, codepoint);
    }

    variantOf(codepoint: number, selector: number): number | undefined {
        return this.lookup.variantOf(this.typeface.characters, codepoint, selector);
    }

    private layoutTable(isPositioning: boolean, table?: Buffer): LayoutTable | undefined {
        // OpenType: a table whose major version is not recognized, or that cannot be read, is treated as missing.
        if (table === undefined || table.length < 10 || table.readUInt16BE(0) !== 1) {
            return undefined;
        }
        try {
            return new LayoutTable(table, isPositioning);
        } catch {
            return undefined;
        }
    }

    private glyphDefinition(table?: Buffer): GlyphDefinition | undefined {
        if (table === undefined || table.length < 12 || table.readUInt16BE(0) !== 1) {
            return undefined;
        }
        try {
            return new GlyphDefinition(table);
        } catch {
            return undefined;
        }
    }
}
