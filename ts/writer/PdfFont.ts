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

import type { FontInstance } from "../fonts/Typeface.js";

export interface FontResource {
    key: string;
    object: number;
}

export type FontRun = readonly [FontResource, string];

const CMAP_BLOCK: number = 100;

export abstract class PdfFont {

    readonly instance: FontInstance;
    readonly vertical: boolean;

    constructor(instance: FontInstance, vertical: boolean) {
        this.instance = instance;
        this.vertical = vertical;
    }

    abstract show(glyph: number, text: string): FontRun;

    abstract width(glyph: number): number;

    abstract write(): void;

    abstract codeBytes(object: number): number | undefined;

    abstract glyph(object: number, code: number): number | undefined;

    abstract metrics(glyph: number): readonly [number, number, number];

    protected unicodeMap(entries: ReadonlyArray<readonly [number, string]>, bytes: 1 | 2): Buffer {
        // ISO 32000-2 §9.10.3: a codespace as long as the codes of the font, one byte for a simple font, and bfchar
        // mappings to UTF-16BE; Adobe Technical Note 5014 allows at most 100 mappings in each block.
        const digits: number = bytes * 2;
        let body: string = "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n"
            + "/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<" + "0".repeat(digits) + "> <" + "F".repeat(digits) + ">\nendcodespacerange\n";
        const mapped: Array<readonly [number, string]> = entries.filter((entry: readonly [number, string]) => entry[1].length > 0);
        mapped.sort((first: readonly [number, string], second: readonly [number, string]) => first[0] - second[0]);
        for (let start: number = 0; start < mapped.length; start += CMAP_BLOCK) {
            const block: Array<readonly [number, string]> = mapped.slice(start, start + CMAP_BLOCK);
            body += block.length + " beginbfchar\n";
            for (const [code, text] of block) {
                body += "<" + code.toString(16).toUpperCase().padStart(digits, "0") + "> <" + Buffer.from(text, "utf16le").swap16().toString("hex").toUpperCase() + ">\n";
            }
            body += "endbfchar\n";
        }
        return Buffer.from(body + "endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n", "latin1");
    }
}
