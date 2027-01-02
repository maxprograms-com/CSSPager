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
import type { BoxNode, ElementBox } from "../pdf/BoxTree.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";

const BLOCK_START: number = 0;
const INLINE_END: number = 1;
const BLOCK_END: number = 2;
const INLINE_START: number = 3;
const SIDE_KEYWORDS: ReadonlyMap<string, number> = new Map<string, number>([
    ["block-start", 1 << BLOCK_START], ["inline-end", 1 << INLINE_END], ["block-end", 1 << BLOCK_END], ["inline-start", 1 << INLINE_START],
    ["block", (1 << BLOCK_START) | (1 << BLOCK_END)], ["inline", (1 << INLINE_START) | (1 << INLINE_END)]
]);
const VISIBLE_OVERFLOW: ReadonlySet<string> = new Set<string>(["visible", "clip"]);
const CONTAINING: ReadonlySet<string> = new Set<string>(["layout", "paint", "strict", "content"]);
const BLOCK_CONTAINERS: ReadonlySet<string> = new Set<string>(["flow", "flow-root"]);
const BLOCK_CONTAINER_PARTS: ReadonlySet<string> = new Set<string>(["table-cell", "table-caption"]);

export class MarginTrim {

    private static readonly trims: WeakMap<ComputedStyle, readonly [number, number]> = new WeakMap<ComputedStyle, readonly [number, number]>();

    static sides(style: ComputedStyle): number {
        // CSS Box 4 §3.3: the sides of the container that "margin-trim" names, block and inline standing for both sides of their axis.
        const value: CssValue | undefined = style.values["margin-trim"];
        if (value === undefined) {
            return 0;
        }
        let mask: number = 0;
        for (const item of value.kind === "list" ? value.items : [value]) {
            if (item.kind === "ident") {
                mask |= SIDE_KEYWORDS.get(item.lower) ?? 0;
            }
        }
        return mask;
    }

    static of(style: ComputedStyle): readonly [number, number] | undefined {
        return MarginTrim.trims.get(style);
    }

    static mark(style: ComputedStyle, side: number, frame: number): void {
        const known: readonly [number, number] | undefined = MarginTrim.trims.get(style);
        MarginTrim.trims.set(style, [(known !== undefined && known[1] === frame ? known[0] : 0) | (1 << side), frame]);
    }

    static clear(style: ComputedStyle): void {
        MarginTrim.trims.delete(style);
    }

    static register(box: ElementBox, frame: number): void {
        // CSS Box 4 §3.3.1: a block container discards the block-start margin of a block-level first child and the block-end margin of a
        // block-level last child, "and any margin collapsed with these margins"; its inline-axis margins stay.
        const wanted: number = MarginTrim.sides(box.style);
        if (wanted === 0 || box.replaced || !MarginTrim.holdsBlocks(box)) {
            return;
        }
        if ((wanted & (1 << BLOCK_START)) !== 0) {
            MarginTrim.chain(box, true, frame);
        }
        if ((wanted & (1 << BLOCK_END)) !== 0) {
            MarginTrim.chain(box, false, frame);
        }
    }

    private static holdsBlocks(box: ElementBox): boolean {
        const display: ElementBox["display"] = box.display;
        return BLOCK_CONTAINERS.has(display.inner) && (display.internal === undefined || BLOCK_CONTAINER_PARTS.has(display.internal)) && display.box === undefined;
    }

    private static chain(container: ElementBox, start: boolean, frame: number): void {
        let current: ElementBox = container;
        for (; ;) {
            const child: ElementBox | undefined = MarginTrim.edgeChild(current, start);
            if (child === undefined) {
                return;
            }
            MarginTrim.mark(child.style, start ? BLOCK_START : BLOCK_END, frame);
            if (!MarginTrim.collapsesThrough(child, start)) {
                return;
            }
            current = child;
        }
    }

    private static edgeChild(container: ElementBox, start: boolean): ElementBox | undefined {
        const nodes: ReadonlyArray<BoxNode> = container.children;
        for (let index: number = start ? 0 : nodes.length - 1; index >= 0 && index < nodes.length; index += start ? 1 : -1) {
            const node: BoxNode = nodes[index];
            if (node.kind === "text") {
                if (node.text.length === 0) {
                    continue;
                }
                return undefined;
            }
            if (node.kind !== "box") {
                return undefined;
            }
            if (node.placement !== "in-flow") {
                continue;
            }
            return node.display.outer === "block" ? node : undefined;
        }
        return undefined;
    }

    private static collapsesThrough(box: ElementBox, start: boolean): boolean {
        // CSS 2 §8.3.1: the margin of a box adjoins that of its first (last) in-flow child unless padding or a border separates them or the box
        // establishes an independent formatting context; at the end, the box must also have an auto height.
        if (box.replaced || !MarginTrim.holdsBlocks(box) || box.display.inner !== "flow" || box.display.internal !== undefined || MarginTrim.independent(box)) {
            return false;
        }
        const side: string = start ? "block-start" : "block-end";
        if (MarginTrim.separated(box.style, side)) {
            return false;
        }
        if (!start) {
            const height: CssValue | undefined = box.style.values["block-size"];
            if (height !== undefined && !(height.kind === "ident" && height.lower === "auto")) {
                return false;
            }
            const least: CssValue | undefined = box.style.values["min-block-size"];
            if (least !== undefined && !(least.kind === "ident" && least.lower === "auto") && !(least.kind === "length" && least.px === 0)) {
                return false;
            }
        }
        return true;
    }

    private static independent(box: ElementBox): boolean {
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        for (const name of ["overflow-x", "overflow-y"]) {
            const overflow: CssValue | undefined = values[name];
            if (overflow !== undefined && overflow.kind === "ident" && !VISIBLE_OVERFLOW.has(overflow.lower)) {
                return true;
            }
        }
        const contain: CssValue | undefined = values["contain"];
        if (contain !== undefined) {
            for (const item of contain.kind === "list" ? contain.items : [contain]) {
                if (item.kind === "ident" && CONTAINING.has(item.lower)) {
                    return true;
                }
            }
        }
        const count: CssValue | undefined = values["column-count"];
        const width: CssValue | undefined = values["column-width"];
        return (count !== undefined && count.kind !== "ident") || (width !== undefined && width.kind !== "ident");
    }

    private static separated(style: ComputedStyle, side: string): boolean {
        const values: Readonly<Record<string, CssValue>> = style.values;
        const padding: CssValue | undefined = values["padding-" + side];
        if (padding !== undefined && !((padding.kind === "length" && padding.px === 0) || (padding.kind === "percentage" && padding.value === 0))) {
            return true;
        }
        const kind: CssValue | undefined = values["border-" + side + "-style"];
        if (kind === undefined || (kind.kind === "ident" && (kind.lower === "none" || kind.lower === "hidden"))) {
            return false;
        }
        const width: CssValue | undefined = values["border-" + side + "-width"];
        return width === undefined || !(width.kind === "length" && width.px === 0);
    }
}
