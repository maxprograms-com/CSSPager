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
import type { ElementBox } from "../pdf/BoxTree.js";
import type { WrappingArea } from "./BlockLayout.js";
import type { UsedSizes } from "./BoxSizes.js";
import { BoxSizes } from "./BoxSizes.js";
import type { InlineLayout } from "./InlineLayout.js";

const MARGIN_BOX: CssValue = { kind: "ident", name: "margin-box", lower: "margin-box" };

export class ShapeInside {

    private readonly inline: InlineLayout;
    private readonly sizes: BoxSizes;

    constructor(inline: InlineLayout, sizes: BoxSizes) {
        this.inline = inline;
        this.sizes = sizes;
    }

    applies(box: ElementBox): boolean {
        // CSS Shapes 2 §9.2: auto is the content box; CSS Round Display 1 §5.1: display is the shape of the display, and a page is as
        // wide and as tall as its own rectangle, so the content area stays what it is.
        const value: CssValue | undefined = box.style.values["shape-inside"];
        return value !== undefined && !(value.kind === "ident" && (value.lower === "auto" || value.lower === "display"));
    }

    area(box: ElementBox, sizes: UsedSizes, inlineSize: number, blockSize: number, frame: number, origin: number, sign: number, top: number, basis: number): WrappingArea | undefined {
        // CSS Shapes 2 §9.2: "The exclusion areas are defined by subtracting the shape from the element's content area"; the shape is kept
        // here as the area that stays free, in the axes of the block formatting context, as the wrapping of an SVG text keeps it.
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        const value: CssValue = values["shape-inside"] as CssValue;
        let source: CssValue = value;
        let reference: string = "content-box";
        let grow: number = 0;
        if (value.kind === "ident" && value.lower === "outside-shape") {
            // The shape of shape-outside, the margin box for none, grown by shape-margin.
            const outside: CssValue | undefined = values["shape-outside"];
            source = outside === undefined || (outside.kind === "ident" && outside.lower === "none") ? MARGIN_BOX : outside;
            reference = "margin-box";
            const margin: CssValue | undefined = values["shape-margin"];
            grow = margin === undefined ? 0 : this.sizes.pixels(margin, basis);
        }
        const startInline: number = (this.sizes.margin(sizes, BoxSizes.INLINE_START) ?? 0) + this.sizes.edges(sizes, BoxSizes.INLINE_START);
        const endInline: number = (this.sizes.margin(sizes, BoxSizes.INLINE_END) ?? 0) + this.sizes.edges(sizes, BoxSizes.INLINE_END);
        const startBlock: number = (this.sizes.margin(sizes, BoxSizes.BLOCK_START) ?? 0) + this.sizes.edges(sizes, BoxSizes.BLOCK_START);
        const endBlock: number = (this.sizes.margin(sizes, BoxSizes.BLOCK_END) ?? 0) + this.sizes.edges(sizes, BoxSizes.BLOCK_END);
        const fill: [boolean] = [false];
        const found: Array<number> | undefined = this.inline.marginShape(source, box.style, sizes, frame, startInline + inlineSize + endInline,
            startBlock + blockSize + endBlock, fill, reference);
        if (found === undefined) {
            // The image or the reference cannot be read: the effect is as if auto had been specified.
            return undefined;
        }
        const placed: Array<number> = [];
        for (let index: number = 0; index < found.length; index += 2) {
            placed.push(origin + sign * (found[index] - startInline), top + found[index + 1] - startBlock);
        }
        const edges: Array<number> = [];
        const rules: Array<boolean> = [fill[0]];
        const cut: Array<boolean> = [false];
        const tag: (list: ReadonlyArray<number>, group: number) => void = (list: ReadonlyArray<number>, group: number): void => {
            for (let index: number = 0; index < list.length; index += 4) {
                edges.push(list[index], list[index + 1], list[index + 2], list[index + 3], group);
            }
        };
        tag(placed, 0);
        let crossing: boolean = false;
        if (grow > 0) {
            tag(this.inline.grownEdges(placed, grow), rules.length);
            rules.push(false);
            cut.push(false);
            crossing = true;
        }
        const padding: CssValue | undefined = values["shape-padding"];
        const inset: number = padding === undefined ? 0 : Math.max(0, this.sizes.pixels(padding, basis));
        if (inset > 0) {
            // §9.6: "every point is the specified distance from the shape-inside", so what lies within that distance of its edge is cut away.
            tag(this.inline.grownEdges(placed, inset), rules.length);
            rules.push(false);
            cut.push(true);
            crossing = true;
        }
        const end: number = origin + sign * inlineSize;
        return { edges, rules, crossing, area: [Math.min(origin, end), Number.NEGATIVE_INFINITY, Math.max(origin, end), Number.POSITIVE_INFINITY], cut };
    }
}
