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

import type { FontInstance } from "../Typeface.js";
import { DiacriticShaper } from "./DiacriticShaper.js";
import type { ShapeRequest } from "./FeatureShaper.js";
import type { GlyphInfo } from "./GlyphInfo.js";

const SPLIT_VOWELS: ReadonlyMap<number, readonly [number, number]> = new Map<number, readonly [number, number]>([[0x0E33, [0x0E4D, 0x0E32]], [0x0EB3, [0x0ECD, 0x0EB2]]]);
const TONE_MARKS: ReadonlyArray<readonly [number, number]> = [[0x0E48, 0x0E4C], [0x0E4E, 0x0E4E], [0x0EC8, 0x0ECC]];

export class ThaiShaper extends DiacriticShaper {

    static readonly SCRIPTS: ReadonlySet<string> = new Set<string>(["thai", "lao "]);

    shape(codepoints: ReadonlyArray<number>, request: ShapeRequest, instance: FontInstance): Array<GlyphInfo> {
        // Thai and Lao shaping engines: the AM character "needs to be broken into two glyphs and some reordering might be
        // required so that the ring is the base glyph", so the ring goes before the tone marks that precede the AM.
        const codes: Array<number> = [];
        const origins: Array<number> = [];
        codepoints.forEach((code: number, index: number) => {
            const split: readonly [number, number] | undefined = SPLIT_VOWELS.get(code);
            let target: number = codes.length;
            while (split !== undefined && target > 0 && TONE_MARKS.some((range: readonly [number, number]) => codes[target - 1] >= range[0] && codes[target - 1] <= range[1])) {
                target--;
            }
            if (split !== undefined) {
                codes.splice(target, 0, split[0]);
                origins.splice(target, 0, index);
            }
            codes.push(split === undefined ? code : split[1]);
            origins.push(index);
        });
        const infos: Array<GlyphInfo> = super.shape(codes, request, instance);
        for (const info of infos) {
            info.cluster = origins[info.cluster];
        }
        return infos;
    }
}
