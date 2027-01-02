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

import type { CssValue } from "../css/values/CssValue.js";
import { CharacterMapLookup } from "../fonts/CharacterMapLookup.js";
import type { FontInstance } from "../fonts/Typeface.js";
import type { InlineText } from "../pdf/BoxTree.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import type { BoxFragment, LineFragment, TextPiece } from "./Fragment.js";

export interface AlignedLine {
    line: LineFragment;
    start: number;
    before: number;
    after: number;
}

export class CharacterAlignment {

    private readonly lookup: CharacterMapLookup = new CharacterMapLookup();

    character(style: ComputedStyle): string | undefined {
        const value: CssValue | undefined = style.values["text-align-all"];
        if (value === undefined) {
            return undefined;
        }
        if (value.kind === "string") {
            return value.value;
        }
        if (value.kind === "list") {
            for (const item of value.items) {
                if (item.kind === "string") {
                    return item.value;
                }
            }
        }
        return undefined;
    }

    keyword(style: ComputedStyle): string {
        // CSS Text 4 §7.2: a keyword given with the string slides the aligned contents, and "if it is not given, it defaults to right".
        const value: CssValue | undefined = style.values["text-align-all"];
        if (value !== undefined && value.kind === "list") {
            for (const item of value.items) {
                if (item.kind === "ident") {
                    return item.lower;
                }
            }
        }
        return "right";
    }

    measure(cell: BoxFragment, character: string): AlignedLine | undefined {
        // CSS Text 4 §7.2: a cell whose text wraps at unforced breaks takes the keyword alignment, so only a cell with one line is measured.
        const lines: Array<readonly [LineFragment, number]> = [];
        this.collect(cell, 0, lines);
        if (lines.length !== 1) {
            return undefined;
        }
        const [line, origin] = lines[0];
        const text: InlineText | undefined = line.sequence.text;
        let first: number = Number.POSITIVE_INFINITY;
        let last: number = Number.NEGATIVE_INFINITY;
        let centre: number | undefined;
        let ending: TextPiece | undefined;
        for (const piece of line.pieces) {
            const left: number = piece.inline;
            first = Math.min(first, left);
            if (left + piece.inlineSize >= last) {
                last = left + piece.inlineSize;
                ending = piece.kind === "text" ? piece : ending;
            }
            if (piece.kind === "text" && text !== undefined && centre === undefined) {
                centre = this.centreIn(text, piece, character);
            }
        }
        if (first === Number.POSITIVE_INFINITY) {
            return undefined;
        }
        // CSS Text 4 §7.2: without the character the contents align "as if the alignment character had been inserted at the end".
        const point: number = centre === undefined ? last + this.inserted(ending, character) / 2 : centre;
        return { line, start: origin + first, before: point - first, after: last - point };
    }

    move(cell: BoxFragment, delta: number): void {
        const lines: Array<readonly [LineFragment, number]> = [];
        this.collect(cell, 0, lines);
        if (lines.length === 1) {
            lines[0][0].inline = (lines[0][0].inline ?? 0) + delta;
        }
    }

    private collect(fragment: BoxFragment, origin: number, lines: Array<readonly [LineFragment, number]>): void {
        for (const child of fragment.children ?? []) {
            if (child.kind === "line") {
                lines.push([child, origin + (child.inline ?? 0)]);
            } else {
                this.collect(child, origin + child.inline, lines);
            }
        }
    }

    private inserted(piece: TextPiece | undefined, character: string): number {
        // The inserted character takes the font of the last text before it.
        if (piece === undefined) {
            return 0;
        }
        const font: FontInstance = piece.run.font;
        const glyph: number = this.lookup.glyphOf(font.typeface.characters, character.codePointAt(0) as number);
        return glyph >= font.advances.length ? 0 : font.advances[glyph] * piece.run.size / font.metrics.unitsPerEm;
    }

    private centreIn(text: InlineText, piece: TextPiece, character: string): number | undefined {
        // The alignment character is the first one found, and its center is the point that the cells of the column share.
        const run: TextPiece["run"] = piece.run;
        const reversed: boolean = (run.level & 1) === 1;
        const from: number = text.clusters[piece.from];
        const to: number = piece.to < run.glyphEnd ? text.clusters[piece.to] : run.end;
        const widths: Float64Array = new Float64Array(Math.max(0, to - from));
        for (let glyph: number = piece.from; glyph < piece.to; glyph++) {
            const position: number = text.clusters[glyph];
            if (position >= from && position < to) {
                widths[position - from] += text.advances[glyph];
            }
        }
        let pen: number = piece.inline;
        for (let step: number = 0; step < to - from; step++) {
            const position: number = reversed ? to - 1 - step : from + step;
            const index: number = position - from;
            const used: number = piece.advances === undefined ? widths[index] + text.spacingBefore[position] + text.spacingAfter[position] + (piece.extras?.[index] ?? 0)
                : piece.advances[index];
            if (String.fromCodePoint(text.codepoints[position]) === character) {
                return pen + used / 2;
            }
            pen += used;
        }
        return undefined;
    }
}
