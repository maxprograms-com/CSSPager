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

import type { ImageReader } from "./ImageFormats.js";

export type IsoBox = readonly [string, number, number];

export class IsoBoxes {

    children(read: ImageReader, start: number, end: number): Array<IsoBox> {
        // ISO/IEC 14496-12 §4.2: a box is a 32-bit size and a four-character type; the size 1 is followed by a 64-bit size,
        // and a box with the size 0 is the last one and reaches the end of the file.
        const found: Array<IsoBox> = [];
        for (let position: number = start; position < end;) {
            const header: Buffer = read(position, 16);
            if (header.length < 8) {
                break;
            }
            const large: boolean = header.readUInt32BE(0) === 1 && header.length === 16;
            const size: number = large ? Number(header.readBigUInt64BE(8)) : header.readUInt32BE(0);
            const body: number = position + (large ? 16 : 8);
            if (size !== 0 && position + size < body) {
                break;
            }
            const next: number = size === 0 ? end : Math.min(end, position + size);
            found.push([header.toString("latin1", 4, 8), body, next]);
            position = next;
        }
        return found;
    }
}
