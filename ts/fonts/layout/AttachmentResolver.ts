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

import type { GlyphInfo } from "./GlyphInfo.js";
import { ATTACH_CURSIVE } from "./GlyphInfo.js";

export class AttachmentResolver {

    resolve(infos: Array<GlyphInfo>, rtl: boolean, vertical: boolean): void {
        // An attached glyph was placed relative to the origin of the glyph it attaches to; its offset becomes relative to its
        // own pen position by taking the offset of that glyph, vertical origin included, and the advances between the two.
        const done: Array<boolean> = new Array<boolean>(infos.length).fill(false);
        for (let index: number = 0; index < infos.length; index++) {
            this.propagate(infos, index, rtl, vertical, done);
        }
    }

    private propagate(infos: Array<GlyphInfo>, index: number, rtl: boolean, vertical: boolean, done: Array<boolean>): void {
        if (done[index]) {
            return;
        }
        done[index] = true;
        const info: GlyphInfo = infos[index];
        if (info.attachmentKind === 0 || info.attachment === 0) {
            return;
        }
        const parent: number = index + info.attachment;
        if (parent < 0 || parent >= infos.length) {
            return;
        }
        this.propagate(infos, parent, rtl, vertical, done);
        const base: GlyphInfo = infos[parent];
        if (info.attachmentKind === ATTACH_CURSIVE) {
            if (vertical) {
                info.xOffset += base.xOffset;
            } else {
                info.yOffset += base.yOffset;
            }
            return;
        }
        info.xOffset += base.xOffset;
        info.yOffset += base.yOffset;
        // Only a backwards 'kerx' subtable attaches a glyph to one that comes after it, which the second loops are for.
        if (vertical) {
            for (let between: number = parent; between < index; between++) {
                info.yOffset += infos[between].xAdvance;
            }
            for (let between: number = index; between < parent; between++) {
                info.yOffset -= infos[between].xAdvance;
            }
        } else if (!rtl) {
            for (let between: number = parent; between < index; between++) {
                info.xOffset -= infos[between].xAdvance;
            }
            for (let between: number = index; between < parent; between++) {
                info.xOffset += infos[between].xAdvance;
            }
        } else {
            for (let between: number = parent + 1; between <= index; between++) {
                info.xOffset += infos[between].xAdvance;
            }
            for (let between: number = index + 1; between <= parent; between++) {
                info.xOffset -= infos[between].xAdvance;
            }
        }
    }
}
