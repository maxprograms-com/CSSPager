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

import type { FontResource } from "./PdfFont.js";

const LAST_CODE: number = 0xFFFF;

export class CodeSegment {

    readonly resource: FontResource;
    readonly targets: Array<number> = [];
    readonly glyphs: Array<number> = [];
    readonly texts: Map<number, string> = new Map<number, string>();
    readonly used: Set<number> = new Set<number>([0]);

    constructor(resource: FontResource) {
        this.resource = resource;
    }

    full(): boolean {
        // ISO 32000-2 §9.7.5.2: a code of two bytes has 65,536 values; a font that needs more codes continues in another segment.
        return this.targets.length > LAST_CODE;
    }

    add(glyph: number, cid: number, text: string): number {
        const code: number = this.targets.length;
        this.targets.push(cid);
        this.glyphs.push(glyph);
        if (text.length > 0) {
            this.texts.set(code, text);
        }
        return code;
    }
}
