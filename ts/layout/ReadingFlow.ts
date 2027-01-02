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
import type { BoxFragment, LineFragment } from "./Fragment.js";
import { ItemFlow } from "./ItemFlow.js";

interface ReadingItem {
    index: number;
    fragment: BoxFragment;
    document: number;
    modified: number;
    reading: number;
    line: number;
    main: number;
}

const TOLERANCE: number = 0.001;

export class ReadingFlow {

    order(box: ElementBox, children: ReadonlyArray<BoxFragment | LineFragment>, areas?: ReadonlyArray<readonly [BoxFragment, number, number]>): Array<number> | undefined {
        // CSS Display 4 §5: the reading flow of a container lists its children by reading-order, the ties broken by what reading-flow says; it affects
        // neither layout nor painting, so the result is the order of the indices of the children, which stay where they are.
        if (box.replaced) {
            return undefined;
        }
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        const flow: CssValue | undefined = values["reading-flow"];
        if (flow === undefined || flow.kind !== "ident" || flow.lower === "normal") {
            return undefined;
        }
        const flex: boolean = box.display.inner === "flex";
        const grid: boolean = box.display.inner === "grid" || box.display.inner === "grid-lanes";
        const documents: Map<ElementBox, number> = new Map<ElementBox, number>();
        const boxes: Array<ElementBox> = [];
        for (const node of box.children) {
            if (node.kind === "box") {
                documents.set(node, boxes.length);
                boxes.push(node);
            }
        }
        // §4: order only applies to flex items and grid items, in the order-modified document order.
        const modified: Map<ElementBox, number> = new Map<ElementBox, number>();
        const ranked: Array<ElementBox> = flex || grid ? [...boxes].sort((a: ElementBox, b: ElementBox): number => this.integer(a, "order") - this.integer(b, "order")
            || (documents.get(a) as number) - (documents.get(b) as number)) : boxes;
        for (const [rank, node] of ranked.entries()) {
            modified.set(node, rank);
        }
        const items: Array<ReadingItem> = [];
        for (const [index, child] of children.entries()) {
            if (child.kind !== "box" || child.box.placement !== "in-flow" || !documents.has(child.box)) {
                continue;
            }
            items.push({ index, fragment: child, document: documents.get(child.box) as number, modified: modified.get(child.box) as number,
                reading: this.integer(child.box, "reading-order"), line: 0, main: 0 });
        }
        const keyword: string = flow.lower;
        const placed: Map<BoxFragment, readonly [number, number]> = new Map<BoxFragment, readonly [number, number]>();
        for (const area of areas ?? []) {
            placed.set(area[0], [area[1], area[2]]);
        }
        let tie: (a: ReadingItem, b: ReadingItem) => number = (a: ReadingItem, b: ReadingItem): number => a.document - b.document;
        if (keyword === "flex-visual" && flex) {
            this.visual(items, (ItemFlow.direction(values) ?? this.axis(values["flex-direction"])).startsWith("column"));
            tie = (a: ReadingItem, b: ReadingItem): number => a.line - b.line || a.main - b.main || a.modified - b.modified;
        } else if ((keyword === "flex-flow" && flex) || (keyword === "grid-order" && grid)) {
            tie = (a: ReadingItem, b: ReadingItem): number => a.modified - b.modified;
        } else if ((keyword === "grid-rows" || keyword === "grid-columns") && grid) {
            const rows: boolean = keyword === "grid-rows";
            const at: (item: ReadingItem) => readonly [number, number] = (item: ReadingItem): readonly [number, number] => placed.get(item.fragment) ?? [0, 0];
            tie = (a: ReadingItem, b: ReadingItem): number => {
                const first: readonly [number, number] = at(a);
                const second: readonly [number, number] = at(b);
                return (rows ? first[0] - second[0] || first[1] - second[1] : first[1] - second[1] || first[0] - second[0]) || a.modified - b.modified;
            };
        }
        items.sort((a: ReadingItem, b: ReadingItem): number => a.reading - b.reading || tie(a, b));
        return items.map((item: ReadingItem): number => item.index);
    }

    private visual(items: Array<ReadingItem>, column: boolean): void {
        // §5: flex-visual follows the visual order of the items in the writing mode; the items of a line are those whose cross extents overlap.
        const cross: (item: ReadingItem) => readonly [number, number] = (item: ReadingItem): readonly [number, number] => column
            ? [item.fragment.inline, item.fragment.inline + item.fragment.inlineSize] : [item.fragment.block, item.fragment.block + item.fragment.blockSize];
        const sorted: Array<ReadingItem> = [...items].sort((a: ReadingItem, b: ReadingItem): number => cross(a)[0] - cross(b)[0]);
        let line: number = -1;
        let end: number = Number.NEGATIVE_INFINITY;
        for (const item of sorted) {
            const extent: readonly [number, number] = cross(item);
            if (line < 0 || extent[0] >= end - TOLERANCE) {
                line++;
                end = extent[1];
            } else {
                end = Math.max(end, extent[1]);
            }
            item.line = line;
            item.main = column ? item.fragment.block : item.fragment.inline;
        }
    }

    private integer(box: ElementBox, name: string): number {
        const value: CssValue | undefined = box.style.values[name];
        return value !== undefined && value.kind === "number" ? Math.trunc(value.value) : 0;
    }

    private axis(value: CssValue | undefined): string {
        // flex-direction is row, row-reverse, column or column-reverse; a column direction runs along the block axis.
        return value !== undefined && value.kind === "ident" && value.lower.startsWith("column") ? "column" : "row";
    }
}
