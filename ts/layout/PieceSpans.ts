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

import type { InlineText, TextRun } from "../pdf/BoxTree.js";
import type { TextPiece } from "./Fragment.js";

export class PieceSpans {

    of(text: InlineText, piece: TextPiece, cells: boolean = false): Array<readonly [number, number]> {
        // Where the glyphs of each character of a piece are along its line, from the start of the piece, as they are placed: a
        // right-to-left run is placed from its last character, and shifts move a glyph within the room its character takes.
        const run: TextRun = piece.run;
        const from: number = text.clusters[piece.from];
        const to: number = piece.to < run.glyphEnd ? text.clusters[piece.to] : run.end;
        const firsts: Array<number> = [];
        let glyph: number = piece.from;
        for (let position: number = from; position < to; position++) {
            firsts.push(glyph);
            while (glyph < piece.to && text.clusters[glyph] === position) {
                glyph++;
            }
        }
        firsts.push(piece.to);
        const reversed: boolean = (run.level & 1) === 1;
        const spans: Array<readonly [number, number]> = new Array<readonly [number, number]>(to - from);
        let pen: number = 0;
        for (let step: number = 0; step < to - from; step++) {
            const position: number = reversed ? to - 1 - step : from + step;
            const index: number = position - from;
            let natural: number = text.spacingBefore[position] + text.spacingAfter[position];
            let glyphs: number = 0;
            for (let current: number = firsts[index]; current < firsts[index + 1]; current++) {
                natural += text.advances[current];
                glyphs += text.advances[current];
            }
            // The space that a ruby adds around a character on this line is part of what the character takes, and where it goes
            // is in shifts: the part of it before the glyph on the left.
            natural += piece.extras?.[index] ?? 0;
            const used: number = piece.advances === undefined ? natural : piece.advances[index];
            const start: number = pen + (reversed ? text.spacingAfter[position] : text.spacingBefore[position]) + (piece.shifts?.[index] ?? 0);
            spans[index] = cells ? [pen, pen + used] : [start, start + glyphs];
            pen += used;
        }
        return spans;
    }
}
