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
import type { Box } from "../geometry/PathGeometry.js";
import type { Matrix4 } from "../svg/SvgGeometry.js";
import type { ElementBox, InlineText, TextRun } from "../pdf/BoxTree.js";
import { DisplayTypes } from "../pdf/DisplayTypes.js";
import type { Transform } from "./BoxSizes.js";
import { BoxSizes } from "./BoxSizes.js";
import { BoxTransforms } from "./BoxTransforms.js";
import type { BoxFragment, LineFragment, Sides, TextPiece } from "./Fragment.js";
import { PieceSpans } from "./PieceSpans.js";

interface Character {
    piece: TextPiece | BoxFragment;
    from: number;
    to: number;
    start: number;
    end: number;
    detected: boolean;
    annotation?: BoxFragment;
}

export interface OverflowContent {
    text: InlineText;
    inlineSize: number;
    reversed: boolean;
    frame: number;
    fontSize: number;
    ascent: number;
    descent: number;
    detectFrom: number;
    detectTo: number;
    atomics: ReadonlySet<BoxFragment>;
    unitStart: (text: InlineText, position: number) => boolean;
    mark: (text: string) => BoxFragment | undefined;
}

const TOLERANCE: number = 0.001;
const ELLIPSIS: string = "\u2026";

export class TextOverflow {

    private readonly spans: PieceSpans = new PieceSpans();
    private readonly displays: DisplayTypes = new DisplayTypes();
    private readonly sizes: BoxSizes;
    private readonly transforms: BoxTransforms;

    constructor(sizes: BoxSizes) {
        this.sizes = sizes;
        this.transforms = new BoxTransforms(sizes);
    }

    apply(line: LineFragment, value: CssValue, content: OverflowContent): void {
        // CSS Overflow 4 §4.1: one value is for the end line box edge; two are for the line-left and the line-right edge.
        const items: ReadonlyArray<CssValue> = value.kind === "list" ? value.items : [value];
        const left: CssValue | undefined = items.length > 1 ? items[0] : undefined;
        const right: CssValue | undefined = items.length > 1 ? items[1] : undefined;
        const startValue: CssValue | undefined = content.reversed ? right : left;
        const endValue: CssValue | undefined = items.length > 1 ? (content.reversed ? left : right) : items[0];
        const characters: Array<Character> = this.characters(line, content);
        let overStart: boolean = false;
        let overEnd: boolean = false;
        for (const character of characters) {
            overStart = overStart || (character.detected && character.start < -TOLERANCE);
            overEnd = overEnd || (character.detected && character.end > content.inlineSize + TOLERANCE);
        }
        const startString: string | undefined = overStart ? this.markText(startValue) : undefined;
        const endString: string | undefined = overEnd ? this.markText(endValue) : undefined;
        const startFade: number = overStart ? this.fadeDistance(startValue, content) : 0;
        const endFade: number = overEnd ? this.fadeDistance(endValue, content) : 0;
        if (startFade > 0 || endFade > 0) {
            line.fade = [startFade, endFade, content.inlineSize];
        }
        if (startString === undefined && endString === undefined) {
            return;
        }
        const endMark: BoxFragment | undefined = endString === undefined || endString.length === 0 ? undefined : content.mark(endString);
        let startMark: BoxFragment | undefined = startString === undefined || startString.length === 0 ? undefined : content.mark(startString);
        let clipsStart: boolean = startString !== undefined;
        // "If there is insufficient space for both start and end ellipses/strings, then only the end ellipsis/string should be rendered."
        if (clipsStart && endString !== undefined && (startMark?.inlineSize ?? 0) + (endMark?.inlineSize ?? 0) > content.inlineSize) {
            startMark = undefined;
            clipsStart = false;
        }
        this.cut(line, content, characters, clipsStart, endString !== undefined, startMark, endMark);
    }

    private cut(line: LineFragment, content: OverflowContent, characters: ReadonlyArray<Character>, clipsStart: boolean, clipsEnd: boolean,
        startMark?: BoxFragment, endMark?: BoxFragment): void {
        const own: Array<Character> = characters.filter((character: Character) => character.annotation === undefined);
        if (own.length === 0) {
            return;
        }
        const low: number = clipsStart ? startMark?.inlineSize ?? 0 : Number.NEGATIVE_INFINITY;
        const high: number = clipsEnd ? content.inlineSize - (endMark?.inlineSize ?? 0) : Number.POSITIVE_INFINITY;
        let first: Character = own[0];
        let last: Character = own[0];
        for (const character of own) {
            first = character.start < first.start ? character : first;
            last = character.end > last.end ? character : last;
        }
        // "The first character or atomic inline-level element on a line must be clipped rather than ellipsed."
        const kept: Set<Character> = new Set<Character>(own.filter((character: Character) =>
            (character.end <= high + TOLERANCE || character === first) && (character.start >= low - TOLERANCE || (!clipsEnd && character === last))));
        if (kept.size === 0) {
            kept.add(first);
        }
        let keptLow: number = Number.POSITIVE_INFINITY;
        let keptHigh: number = Number.NEGATIVE_INFINITY;
        for (const character of kept) {
            keptLow = Math.min(keptLow, character.start);
            keptHigh = Math.max(keptHigh, character.end);
        }
        const startLink: ElementBox | undefined = clipsStart ? this.linkOf(line, content, this.nearest(own, kept, false)) : undefined;
        const endLink: ElementBox | undefined = clipsEnd ? this.linkOf(line, content, this.nearest(own, kept, true)) : undefined;
        const byPiece: Map<TextPiece | BoxFragment, Array<Character>> = new Map<TextPiece | BoxFragment, Array<Character>>();
        for (const character of characters) {
            const known: Array<Character> | undefined = byPiece.get(character.piece);
            if (known === undefined) {
                byPiece.set(character.piece, [character]);
            } else {
                known.push(character);
            }
        }
        const cutLow: number = clipsStart ? keptLow : Number.NEGATIVE_INFINITY;
        const cutHigh: number = clipsEnd ? keptHigh : Number.POSITIVE_INFINITY;
        const pieces: Array<TextPiece | BoxFragment> = [];
        for (const piece of line.pieces) {
            const held: Array<Character> | undefined = byPiece.get(piece);
            if (piece.kind === "text") {
                const rebuilt: TextPiece | undefined = held === undefined ? piece : this.trimmed(content.text, piece, held, kept, cutLow, cutHigh);
                if (rebuilt !== undefined) {
                    pieces.push(rebuilt);
                }
            } else if (piece.annotation !== undefined) {
                const annotated: BoxFragment | undefined = this.annotation(content, piece, piece.annotation, kept, byPiece, low, high);
                if (annotated !== undefined) {
                    pieces.push(annotated);
                }
            } else if (held !== undefined) {
                // A hidden box keeps its place, so that the destinations of its element stay.
                pieces.push(kept.has(held[0]) ? piece : { ...piece, hidden: true });
            } else if (this.isInline(piece)) {
                pieces.push(this.narrowed(piece, cutLow, cutHigh));
            } else {
                pieces.push(piece);
            }
        }
        if (startMark !== undefined) {
            pieces.push(this.placed(line, content, startMark, keptLow - startMark.inlineSize, startLink));
        }
        if (endMark !== undefined) {
            pieces.push(this.placed(line, content, endMark, keptHigh, endLink));
        }
        line.pieces = pieces;
        if (line.span !== undefined) {
            // The block decorates its ellipsis and not what the ellipsis hides.
            const start: number = clipsStart ? keptLow - (startMark?.inlineSize ?? 0) : line.span[0];
            const end: number = clipsEnd ? keptHigh + (endMark?.inlineSize ?? 0) : line.span[0] + line.span[1];
            line.span = [start, end - start];
        }
    }

    private characters(line: LineFragment, content: OverflowContent): Array<Character> {
        const result: Array<Character> = [];
        for (const piece of line.pieces) {
            if (piece.kind === "text") {
                this.textCharacters(content, content.text, piece, 0, result);
            } else if (piece.annotation !== undefined) {
                const own: LineFragment = this.annotationLine(piece);
                for (const inner of own.pieces) {
                    this.textCharacters(content, own.sequence.text as InlineText, inner as TextPiece, piece.inline, result, piece);
                }
            } else if (content.atomics.has(piece)) {
                const [start, end]: readonly [number, number] = this.extent(piece, content);
                result.push({ piece, from: 0, to: 0, start, end, detected: true });
            }
        }
        return result;
    }

    private textCharacters(content: OverflowContent, text: InlineText, piece: TextPiece, origin: number, result: Array<Character>,
        annotation?: BoxFragment): void {
        const offset: number = origin + piece.inline;
        if (piece.leader === true) {
            result.push({ piece, from: 0, to: 0, start: offset, end: offset + piece.inlineSize, detected: false });
            return;
        }
        const run: TextRun = piece.run;
        const base: number = text.clusters[piece.from];
        const limit: number = piece.to < run.glyphEnd ? text.clusters[piece.to] : run.end;
        const cells: Array<readonly [number, number]> = this.spans.of(text, piece, true);
        const hyphen: number = piece.hyphenated === true && run.hyphen !== undefined ? run.hyphen.advance : 0;
        let from: number = base;
        while (from < limit) {
            let to: number = from + 1;
            while (to < limit && (run.combined || !content.unitStart(text, to))) {
                to++;
            }
            let low: number = Number.POSITIVE_INFINITY;
            let high: number = Number.NEGATIVE_INFINITY;
            for (let position: number = from; position < to; position++) {
                low = Math.min(low, cells[position - base][0]);
                high = Math.max(high, cells[position - base][1]);
            }
            if (to === limit) {
                // The hyphen follows the last character, on its left in a right-to-left run.
                if ((run.level & 1) === 1) {
                    low -= hyphen;
                } else {
                    high += hyphen;
                }
            }
            const character: Character = {
                piece, from: from - base, to: to - base, start: content.reversed ? offset + piece.inlineSize - high : offset + low,
                end: content.reversed ? offset + piece.inlineSize - low : offset + high,
                // The range that can overflow is one of positions in the text of the line, which an annotation does not share.
                detected: annotation !== undefined || (to > content.detectFrom && from < content.detectTo)
            };
            if (annotation !== undefined) {
                character.annotation = annotation;
            }
            result.push(character);
            from = to;
        }
    }

    private annotationLine(fragment: BoxFragment): LineFragment {
        return (fragment.children as Array<BoxFragment | LineFragment>)[0] as LineFragment;
    }

    private annotation(content: OverflowContent, fragment: BoxFragment, bases: readonly [number, number], kept: ReadonlySet<Character>,
        byPiece: ReadonlyMap<TextPiece | BoxFragment, ReadonlyArray<Character>>, low: number, high: number): BoxFragment | undefined {
        // An annotation goes with its bases, and what of it reaches past the edge is hidden as their characters are.
        let based: boolean = false;
        for (const character of kept) {
            if (character.piece.kind === "text") {
                const position: number = content.text.clusters[character.piece.from] + character.from;
                based = based || (position >= bases[0] && position < bases[1]);
            }
        }
        if (!based) {
            return undefined;
        }
        const own: LineFragment = this.annotationLine(fragment);
        const pieces: Array<TextPiece> = [];
        for (const inner of own.pieces as Array<TextPiece>) {
            const held: ReadonlyArray<Character> = byPiece.get(inner) ?? [];
            const shown: Set<Character> = new Set<Character>(held.filter((character: Character) =>
                character.start >= low - TOLERANCE && character.end <= high + TOLERANCE));
            const rebuilt: TextPiece | undefined = shown.size === held.length ? inner
                : this.trimmed(own.sequence.text as InlineText, inner, held, shown, low - fragment.inline, high - fragment.inline);
            if (rebuilt !== undefined) {
                pieces.push(rebuilt === inner || inner.leader === true ? rebuilt : { ...rebuilt, inline: rebuilt.inline - fragment.inline });
            }
        }
        return { ...fragment, children: [{ ...own, pieces }] };
    }

    private extent(atomic: BoxFragment, content: OverflowContent): readonly [number, number] {
        // §4.1: "Ellipsing occurs after relative positioning and other graphical transformations", so a transformed box is where it is shown.
        const map: Transform = this.sizes.between(content.frame, 0, content.inlineSize, content.inlineSize);
        const matrix: Matrix4 | undefined = this.transforms.matrixOf(atomic, map, undefined);
        if (matrix === undefined) {
            const margin: Sides | undefined = atomic.margin;
            return [atomic.inline - (margin?.[BoxSizes.INLINE_START] ?? 0), atomic.inline + atomic.inlineSize + (margin?.[BoxSizes.INLINE_END] ?? 0)];
        }
        const shown: Box | undefined = this.transforms.projected(this.transforms.lens(undefined, matrix) ?? undefined,
            [...this.sizes.mapped(map, atomic.inline, atomic.block, atomic.inlineSize, atomic.blockSize)]);
        if (shown === undefined) {
            return [atomic.inline, atomic.inline];
        }
        const [inline, , inlineSize]: readonly [number, number, number, number] = this.sizes.mapped(this.sizes.inverse(map), shown[0], shown[1], shown[2], shown[3]);
        return [inline, inline + inlineSize];
    }

    private trimmed(text: InlineText, piece: TextPiece, own: ReadonlyArray<Character>, kept: ReadonlySet<Character>, cutLow: number,
        cutHigh: number): TextPiece | undefined {
        const shown: Array<Character> = own.filter((character: Character) => kept.has(character));
        if (shown.length === 0) {
            return undefined;
        }
        if (piece.leader === true) {
            const start: number = Math.max(piece.inline, cutLow);
            return { ...piece, inline: start, inlineSize: Math.max(0, Math.min(piece.inline + piece.inlineSize, cutHigh) - start) };
        }
        if (shown.length === own.length) {
            return piece;
        }
        const base: number = text.clusters[piece.from];
        const from: number = shown[0].from;
        const to: number = shown[shown.length - 1].to;
        let glyph: number = piece.from;
        while (glyph < piece.to && text.clusters[glyph] < base + from) {
            glyph++;
        }
        let stop: number = glyph;
        while (stop < piece.to && text.clusters[stop] < base + to) {
            stop++;
        }
        let low: number = Number.POSITIVE_INFINITY;
        let high: number = Number.NEGATIVE_INFINITY;
        for (const character of shown) {
            low = Math.min(low, character.start);
            high = Math.max(high, character.end);
        }
        const result: TextPiece = { ...piece, from: glyph, to: stop, inline: low, inlineSize: high - low };
        if (piece.advances !== undefined) {
            result.advances = piece.advances.slice(from, to);
        }
        if (piece.extras !== undefined) {
            result.extras = piece.extras.slice(from, to);
        }
        if (piece.shifts !== undefined) {
            result.shifts = piece.shifts.slice(from, to);
        }
        if (piece.lifts !== undefined) {
            result.lifts = piece.lifts.slice(from, to);
        }
        if (to !== own[own.length - 1].to) {
            delete result.hyphenated;
        }
        return result;
    }

    private narrowed(fragment: BoxFragment, cutLow: number, cutHigh: number): BoxFragment {
        const end: number = fragment.inline + fragment.inlineSize;
        const low: number = Math.max(fragment.inline, cutLow);
        const high: number = Math.min(end, cutHigh);
        if (low <= fragment.inline + TOLERANCE && high >= end - TOLERANCE) {
            return fragment;
        }
        if (high <= low + TOLERANCE) {
            return { ...fragment, inline: Math.min(Math.max(fragment.inline, cutLow), cutHigh), inlineSize: 0, hidden: true };
        }
        const result: BoxFragment = { ...fragment, inline: low, inlineSize: high - low };
        const sides: Array<number> = [];
        if (low > fragment.inline + TOLERANCE) {
            sides.push(BoxSizes.INLINE_START);
        }
        if (high < end - TOLERANCE) {
            sides.push(BoxSizes.INLINE_END);
        }
        for (const property of ["margin", "border", "padding"] as const) {
            const values: Sides | undefined = result[property];
            if (values !== undefined) {
                const changed: [number, number, number, number] = [values[0], values[1], values[2], values[3]];
                for (const side of sides) {
                    changed[side] = 0;
                }
                result[property] = changed;
            }
        }
        return result;
    }

    private placed(line: LineFragment, content: OverflowContent, mark: BoxFragment, inline: number, link?: ElementBox): BoxFragment {
        const laid: LineFragment = (mark.children as Array<BoxFragment | LineFragment>)[0] as LineFragment;
        mark.inline = inline;
        // Its line-height of 0 leaves the box no height, and the area of a link needs the height of the text.
        mark.block = line.baseline - content.ascent;
        mark.blockSize = content.ascent + content.descent;
        laid.block = content.ascent - laid.baseline;
        // §4.1: a pointer event on the ellipsis goes to the elided element, so it takes the link of what it hides.
        if (link !== undefined) {
            const box: ElementBox = { ...mark.box };
            if (link.linkUri !== undefined) {
                box.linkUri = link.linkUri;
            }
            if (link.linkDestination !== undefined) {
                box.linkDestination = link.linkDestination;
            }
            mark.box = box;
        }
        return mark;
    }

    private nearest(characters: ReadonlyArray<Character>, kept: ReadonlySet<Character>, after: boolean): Character | undefined {
        let found: Character | undefined;
        for (const character of characters) {
            if (!kept.has(character) && (found === undefined || (after ? character.start < found.start : character.end > found.end))) {
                found = character;
            }
        }
        return found;
    }

    private linkOf(line: LineFragment, content: OverflowContent, character: Character | undefined): ElementBox | undefined {
        if (character === undefined) {
            return undefined;
        }
        const linked: (box: ElementBox) => boolean = (box: ElementBox): boolean => box.linkUri !== undefined || box.linkDestination !== undefined;
        const piece: TextPiece | BoxFragment = character.piece;
        const position: number = piece.kind === "text" ? content.text.clusters[piece.from] + character.from : -1;
        const open: Array<ElementBox> = [];
        for (const [index, item] of line.sequence.items.entries()) {
            if (item.kind === "open") {
                open.push(item.node as ElementBox);
            } else if (item.kind === "close") {
                open.pop();
            } else if (piece.kind === "box" ? item.node === piece.box : position >= content.text.starts[index] && position < content.text.starts[index + 1]) {
                return piece.kind === "box" && linked(piece.box) ? piece.box : open.reverse().find(linked);
            }
        }
        return undefined;
    }

    private isInline(fragment: BoxFragment): boolean {
        return !fragment.box.replaced && this.displays.isInlineBox(fragment.box.display);
    }

    private markText(value: CssValue | undefined): string | undefined {
        if (value === undefined) {
            return undefined;
        }
        if (value.kind === "string") {
            return value.value;
        }
        return value.kind === "ident" && value.lower === "ellipsis" ? ELLIPSIS : undefined;
    }

    private fadeDistance(value: CssValue | undefined, content: OverflowContent): number {
        // §4.1: without an argument the distance is the UA's, for which "1em is suggested"; it is clipped to the width of the line box.
        let distance: number = 0;
        if (value?.kind === "ident" && value.lower === "fade") {
            distance = content.fontSize;
        } else if (value?.kind === "function" && value.name.toLowerCase() === "fade") {
            distance = this.sizes.pixels(value.args[0], content.inlineSize);
        }
        return Math.min(content.inlineSize, Math.max(0, distance));
    }
}
