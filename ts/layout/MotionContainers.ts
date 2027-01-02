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
import type { ImageFormats } from "../images/ImageFormats.js";
import type { SourceElement } from "../parse/SourceElement.js";
import { DisplayTypes } from "../pdf/DisplayTypes.js";
import { MotionPath } from "../svg/MotionPath.js";
import type { MotionFrame } from "../svg/MotionPath.js";
import type { SvgPath } from "../svg/SvgGeometry.js";
import type { BoxSizes, Transform } from "./BoxSizes.js";
import type { BoxFragment, LineFragment, Sides } from "./Fragment.js";

export interface MotionHolder {
    fragment: BoxFragment;
    border: Box;
    transform: Transform;
    frame: number;
}

const RADII: ReadonlyArray<string> = ["border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"];
const NO_SIDES: Sides = [0, 0, 0, 0];

export class MotionContainers {

    private readonly sizes: BoxSizes;
    private readonly images: ImageFormats;
    private readonly displays: DisplayTypes = new DisplayTypes();
    private readonly marked: WeakSet<BoxFragment> = new WeakSet<BoxFragment>();

    constructor(sizes: BoxSizes, images: ImageFormats) {
        this.sizes = sizes;
        this.images = images;
    }

    mark(fragment: BoxFragment, transform: Transform, frame: number, initial: Box): void {
        if (!this.marked.has(fragment)) {
            this.marked.add(fragment);
            this.box(fragment, transform, frame, [], initial);
        }
    }

    markChildren(children: ReadonlyArray<BoxFragment | LineFragment>, transform: Transform, frame: number, holders: Array<MotionHolder>, initial: Box): void {
        for (const child of children) {
            if (child.kind === "box") {
                this.box(child, transform, frame, holders, initial);
                continue;
            }
            const line: Transform = this.sizes.compose(transform, [1, 0, 0, 1, child.inline ?? 0, child.block]);
            for (const piece of child.pieces) {
                if (piece.kind === "box") {
                    this.box(piece, line, frame, holders, initial);
                }
            }
        }
    }

    private box(fragment: BoxFragment, transform: Transform, frame: number, holders: Array<MotionHolder>, initial: Box): void {
        const moving: boolean = MotionPath.moves(fragment.box.style.values["offset-path"]);
        if (moving) {
            fragment.motion = this.frameOf(fragment, transform, holders, initial);
        }
        if (fragment.children === undefined) {
            return;
        }
        // Anonymous boxes are not the containing block of anything (CSS 2 §9.2.1.1).
        const named: boolean = fragment.box.element !== undefined || fragment.box.pseudoElement !== undefined;
        const inner: Transform = this.sizes.compose(transform, this.sizes.inside(fragment, frame));
        const own: number = this.sizes.frame(fragment.box.style);
        if (named) {
            holders.push({ fragment, border: this.borderBox(fragment, transform), transform: inner, frame: own });
        }
        this.markChildren(fragment.children, inner, own, holders, initial);
        if (named) {
            holders.pop();
        }
    }

    private borderBox(fragment: BoxFragment, transform: Transform): Box {
        const area: readonly [number, number, number, number] = this.sizes.mapped(transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
        return [area[0], area[1], area[2], area[3]];
    }

    private frameOf(fragment: BoxFragment, transform: Transform, holders: ReadonlyArray<MotionHolder>, initial: Box): MotionFrame {
        // Motion Path 1 §2.1: the boxes are of the element that establishes the containing block; with none it is the initial containing block.
        const value: CssValue | undefined = fragment.box.style.values["offset-path"];
        const holder: MotionHolder | undefined = this.containingBlock(fragment, holders);
        const own: Box = this.borderBox(fragment, transform);
        const block: Box = holder === undefined ? initial : this.coordBox(holder, MotionPath.coordBox(value));
        const frame: MotionFrame = {
            area: [block[0] - own[0], block[1] - own[1], block[2], block[3]],
            radii: holder === undefined ? [] : this.radii(holder.fragment)
        };
        const url: string | undefined = MotionPath.url(value);
        if (url !== undefined) {
            const shape: SvgPath | undefined = this.images.shape(url, block[2], block[3]);
            if (shape !== undefined) {
                frame.shape = shape;
            }
        }
        return frame;
    }

    private containingBlock(fragment: BoxFragment, holders: ReadonlyArray<MotionHolder>): MotionHolder | undefined {
        const position: string = this.keyword(fragment.box.style.values["position"]);
        const positioned: boolean = position === "absolute" || position === "fixed";
        for (let index: number = holders.length - 1; index >= 0; index--) {
            const holder: MotionHolder = holders[index];
            if (!positioned) {
                if (this.isBlockContainer(holder.fragment)) {
                    return holder;
                }
                continue;
            }
            // CSS Position 3 §2.1: a positioned inline box between is a containing block too.
            const inline: MotionHolder | undefined = this.inlineHolder(fragment, holder, position);
            if (inline !== undefined) {
                return inline;
            }
            if (this.contains(holder.fragment, position)) {
                return holder;
            }
        }
        return undefined;
    }

    private contains(fragment: BoxFragment, position: string): boolean {
        // CSS Transforms 1 §3: a transform makes a containing block "for all descendants", so absolute boxes do not need position here.
        const fixed: boolean = this.displays.containsFixed(fragment.box);
        if (fixed || position === "fixed") {
            return fixed;
        }
        const style: Readonly<Record<string, CssValue>> = fragment.box.style.values;
        const placed: string = this.keyword(style["position"]);
        return (placed !== "" && placed !== "static") || this.displays.changesContaining(style, fragment.box.display, fragment.box.replaced, false);
    }

    private inlineHolder(fragment: BoxFragment, holder: MotionHolder, position: string): MotionHolder | undefined {
        const pieces: Array<readonly [BoxFragment, Box]> = [];
        this.inlinePieces(holder.fragment.children ?? [], holder.transform, holder.frame, pieces);
        let element: SourceElement | undefined = fragment.box.pseudoElement === undefined ? fragment.box.element?.getParent() : fragment.box.element;
        for (; element !== undefined && pieces.length > 0; element = element.getParent()) {
            const own: Array<readonly [BoxFragment, Box]> = pieces.filter(([piece]: readonly [BoxFragment, Box]) => piece.box.element === element && this.contains(piece, position));
            if (own.length > 0) {
                const left: number = Math.min(...own.map(([, area]: readonly [BoxFragment, Box]) => area[0]));
                const top: number = Math.min(...own.map(([, area]: readonly [BoxFragment, Box]) => area[1]));
                const right: number = Math.max(...own.map(([, area]: readonly [BoxFragment, Box]) => area[0] + area[2]));
                const bottom: number = Math.max(...own.map(([, area]: readonly [BoxFragment, Box]) => area[1] + area[3]));
                return { fragment: own[0][0], border: [left, top, right - left, bottom - top], transform: holder.transform, frame: holder.frame };
            }
        }
        return undefined;
    }

    private inlinePieces(children: ReadonlyArray<BoxFragment | LineFragment>, transform: Transform, frame: number, found: Array<readonly [BoxFragment, Box]>): void {
        for (const child of children) {
            if (child.kind === "box") {
                if (child.box.element === undefined && child.box.pseudoElement === undefined && child.children !== undefined) {
                    this.inlinePieces(child.children, this.sizes.compose(transform, this.sizes.inside(child, frame)), this.sizes.frame(child.box.style), found);
                }
                continue;
            }
            const line: Transform = this.sizes.compose(transform, [1, 0, 0, 1, child.inline ?? 0, child.block]);
            for (const piece of child.pieces) {
                if (piece.kind === "box" && piece.box.pseudoElement === undefined && this.displays.isInlineBox(piece.box.display)) {
                    found.push([piece, this.borderBox(piece, line)]);
                }
            }
        }
    }

    private isBlockContainer(fragment: BoxFragment): boolean {
        const internal: string | undefined = fragment.box.display.internal;
        return !this.displays.isInlineBox(fragment.box.display) && (internal === undefined || internal === "table-cell" || internal === "table-caption");
    }

    private coordBox(holder: MotionHolder, name: string): Box {
        // For a box of the CSS box model fill-box is the content box, and stroke-box and view-box are the border box (CSS Masking 1 §5.1).
        const fragment: BoxFragment = holder.fragment;
        const own: number = this.sizes.frame(fragment.box.style);
        let insets: Sides = NO_SIDES;
        if (name === "padding-box") {
            insets = this.physical(own, fragment.border);
        } else if (name === "content-box" || name === "fill-box") {
            const border: Sides = this.physical(own, fragment.border);
            const padding: Sides = this.physical(own, fragment.padding);
            insets = [border[0] + padding[0], border[1] + padding[1], border[2] + padding[2], border[3] + padding[3]];
        }
        const area: Box = holder.border;
        return [area[0] + insets[3], area[1] + insets[0], Math.max(0, area[2] - insets[1] - insets[3]), Math.max(0, area[3] - insets[0] - insets[2])];
    }

    private physical(frame: number, sides: Sides | undefined): Sides {
        const result: [number, number, number, number] = [0, 0, 0, 0];
        for (let side: number = 0; side < 4; side++) {
            result[this.sizes.physicalSide(frame, side)] = sides?.[side] ?? 0;
        }
        return result;
    }

    private radii(fragment: BoxFragment): ReadonlyArray<CssValue> {
        const horizontal: Array<CssValue> = [];
        const vertical: Array<CssValue> = [];
        for (const property of RADII) {
            const value: CssValue | undefined = fragment.box.style.values[property];
            const items: ReadonlyArray<CssValue> = value === undefined ? [] : (value.kind === "list" ? value.items : [value]);
            const first: CssValue = items[0] ?? { kind: "number", value: 0, integer: true };
            horizontal.push(first);
            vertical.push(items[1] ?? first);
        }
        return [...horizontal, { kind: "slash" }, ...vertical];
    }

    private keyword(value: CssValue | undefined): string {
        return value !== undefined && value.kind === "ident" ? value.lower : "";
    }
}
