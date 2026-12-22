/*******************************************************************************
 * Copyright (c) 2026 Maxprograms.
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
import type { BlockLayout } from "./BlockLayout.js";
import type { UsedSizes } from "./BoxSizes.js";
import { BoxSizes } from "./BoxSizes.js";
import type { BoxFragment, GapRule } from "./Fragment.js";
import { GapSegments } from "./GapSegments.js";
import { ItemFlow } from "./ItemFlow.js";
import { MarginTrim } from "./MarginTrim.js";

export interface FlexResult {
    children: Array<BoxFragment>;
    extent: number;
    firstBaseline?: number;
    baseline?: number;
    areas?: Array<readonly [BoxFragment, number, number]>;
    rules?: Array<GapRule>;
    rowRules?: Array<GapRule>;
    broken?: number;
    forced?: string;
}

interface FlexContext {
    box: ElementBox;
    frame: number;
    row: boolean;
    inlineSize?: number;
    blockSize?: number;
    minBlock?: number;
    maxBlock?: number;
    mainSize?: number;
    crossSize?: number;
    reverse: boolean;
    wrapReverse: boolean;
    dense: boolean;
    balance: boolean;
    wraps: boolean;
    mainGap: number;
    crossGap: number;
    justify: string;
    justifySafe: boolean;
    content: string;
    contentSafe: boolean;
    items: string;
    itemsSafe: boolean;
}

interface FlexItem {
    box: ElementBox;
    sizes: UsedSizes;
    frame: number;
    orthogonal: boolean;
    order: number;
    index: number;
    grow: number;
    shrink: number;
    collapsed: boolean;
    mainEdges: number;
    crossEdges: number;
    mainMargins: [number, number];
    crossMargins: [number, number];
    mainAuto: [boolean, boolean];
    crossAuto: [boolean, boolean];
    base: number;
    hypothetical: number;
    minimum: number;
    maximum: number;
    target: number;
    frozen: boolean;
    cross: number;
    crossGiven: boolean;
    align: string;
    safe: boolean;
    baseline: number;
    lastBaseline: number;
    position: number;
    crossPosition: number;
    measured: Map<string, BoxFragment>;
    strut: number;
}

interface FlexLine {
    items: Array<FlexItem>;
    cross: number;
    offset: number;
    above: number;
    below: number;
    lastAbove: number;
    lastBelow: number;
}

const OUT_OF_FLOW: ReadonlySet<string> = new Set<string>(["absolute", "fixed"]);
const NOT_ITEMS: ReadonlySet<string> = new Set<string>(["running", "footnote", "page-float", "marker"]);
const SCROLLING: ReadonlySet<string> = new Set<string>(["hidden", "scroll", "auto"]);
const OVERFLOW: ReadonlySet<string> = new Set<string>(["safe", "unsafe"]);
const TOLERANCE: number = 0.001;
const BALANCE_STEPS: number = 40;

export class FlexLayout {

    private readonly host: BlockLayout;
    private readonly sizes: BoxSizes;

    constructor(host: BlockLayout, sizes: BoxSizes) {
        this.host = host;
        this.sizes = sizes;
    }

    isFlex(box: ElementBox): boolean {
        return !box.replaced && box.display.box === undefined && box.display.internal === undefined && box.display.inner === "flex";
    }

    layout(box: ElementBox, sizes: UsedSizes, inlineSize: number, room?: number, from: number = 0): FlexResult {
        // CSS Flexbox 1 §9: the layout algorithm, run in the logical axes of the flex container; the item order is the order-modified document order.
        const context: FlexContext = this.context(box, inlineSize, sizes);
        const items: Array<FlexItem> = [];
        const outside: Array<ElementBox> = [];
        this.collect(context, items, outside);
        for (const item of items) {
            MarginTrim.clear(item.box.style);
            this.prepare(item, context);
        }
        const lines: Array<FlexLine> = this.lines(items, context);
        this.trim(lines, context);
        const available: number | undefined = context.mainSize;
        let main: number = available ?? 0;
        if (available === undefined) {
            for (const line of lines) {
                main = Math.max(main, this.hypotheticalExtent(line.items, context));
            }
            main = this.clamped(main, context.row ? undefined : context.minBlock, context.row ? undefined : context.maxBlock);
        }
        for (const line of lines) {
            this.resolve(line.items, main, context);
        }
        for (const item of items) {
            this.determineCross(item, context);
        }
        this.lineSizes(lines, context);
        const total: number = this.containerCross(lines, context);
        this.alignLines(lines, total, context);
        for (const line of lines) {
            this.placeLine(line, main, context);
        }
        const children: Array<BoxFragment> = [];
        const placed: Map<FlexItem, BoxFragment> = new Map<FlexItem, BoxFragment>();
        for (const line of lines) {
            this.crossAlign(line, context);
            for (const item of line.items) {
                if (!item.collapsed) {
                    const fragment: BoxFragment = this.finish(item, context, main, total);
                    placed.set(item, fragment);
                    children.push(fragment);
                }
            }
        }
        for (const node of from > 0 ? [] : outside) {
            if (OUT_OF_FLOW.has(node.placement)) {
                const placeholder: BoxFragment = this.host.placeholder(node);
                placeholder.block = 0;
                placeholder.inlineSize = inlineSize;
                children.push(placeholder);
            } else {
                children.push(this.host.emptyPlace(node, 0));
            }
        }
        const result: FlexResult = { children, extent: context.row ? total : main };
        this.gapRules(box, lines, placed, context, main, total, result);
        if (room !== undefined || from > 0) {
            this.cut(placed, result, room, from);
            for (const [item, fragment] of [...placed]) {
                if (!result.children.includes(fragment)) {
                    placed.delete(item);
                }
            }
        }
        this.baselines(lines, placed, context, result);
        return result;
    }

    private cut(placed: ReadonlyMap<FlexItem, BoxFragment>, result: FlexResult, room: number | undefined, from: number): void {
        // CSS Flexbox 1 §12 and CSS Fragmentation 4 §3.1: a flex container breaks between the lines of a row container and between the items of a
        // column container, never inside an item; the break is forced by a forced break value of an item, or else is the last one that leaves the content in the room.
        const entries: Array<readonly [FlexItem, BoxFragment]> = [...placed.entries()];
        const starts: Array<number> = [];
        for (const value of entries.map((entry: readonly [FlexItem, BoxFragment]): number => entry[1].block).sort((a: number, b: number): number => a - b)) {
            if (starts.length === 0 || value - starts[starts.length - 1] > TOLERANCE) {
                starts.push(value);
            }
        }
        const begin: number = from > 0 && from < starts.length ? starts[from] : 0;
        let chosen: number | undefined;
        let forced: string | undefined;
        // Fragmentation 4 §3.1: a break is taken only where the content does not fit, so a container whose remaining lines fit in the room does not break.
        const fits: boolean = room === undefined || Math.max(result.extent, ...entries.map((entry: readonly [FlexItem, BoxFragment]): number => entry[1].block + entry[1].blockSize)) - begin <= room + TOLERANCE;
        for (let index: number = from + 1; index < starts.length; index++) {
            const at: number = starts[index];
            if (entries.some((entry: readonly [FlexItem, BoxFragment]): boolean => entry[1].block < at - TOLERANCE && entry[1].block + entry[1].blockSize > at + TOLERANCE)) {
                continue;
            }
            let end: number = 0;
            for (const entry of entries) {
                if (entry[1].block < at - TOLERANCE) {
                    end = Math.max(end, entry[1].block + entry[1].blockSize);
                }
            }
            const type: string | undefined = this.forcedBreak(entries, at, end);
            if (type !== undefined) {
                chosen = index;
                forced = type;
                break;
            }
            if (!fits && room !== undefined && end - begin <= room + TOLERANCE) {
                chosen = index;
            }
        }
        const limit: number = chosen === undefined ? Number.POSITIVE_INFINITY : starts[chosen];
        const kept: Set<BoxFragment> = new Set<BoxFragment>();
        let last: number = 0;
        for (const entry of entries) {
            const fragment: BoxFragment = entry[1];
            if (fragment.block >= begin - TOLERANCE && fragment.block < limit - TOLERANCE) {
                kept.add(fragment);
                last = Math.max(last, fragment.block + fragment.blockSize);
                fragment.block -= begin;
            }
        }
        result.children = result.children.filter((child: BoxFragment): boolean => kept.has(child) || !entries.some((entry: readonly [FlexItem, BoxFragment]): boolean => entry[1] === child));
        result.extent = chosen === undefined ? Math.max(result.extent, last) - begin : last - begin;
        GapSegments.clip(result, begin, begin + result.extent);
        if (chosen !== undefined) {
            result.broken = chosen;
            if (forced !== undefined) {
                result.forced = forced;
            }
        }
    }

    private forcedBreak(entries: ReadonlyArray<readonly [FlexItem, BoxFragment]>, at: number, end: number): string | undefined {
        const forcing: ReadonlySet<string> = new Set<string>(["page", "left", "right", "recto", "verso", "column", "always", "region"]);
        for (const entry of entries) {
            const fragment: BoxFragment = entry[1];
            const values: Readonly<Record<string, CssValue>> = entry[0].box.style.values;
            const before: CssValue | undefined = Math.abs(fragment.block - at) <= TOLERANCE ? values["break-before"] : undefined;
            const after: CssValue | undefined = fragment.block < at - TOLERANCE && fragment.block + fragment.blockSize >= end - TOLERANCE ? values["break-after"] : undefined;
            for (const value of [before, after]) {
                if (value !== undefined && value.kind === "ident" && forcing.has(value.lower)) {
                    return value.lower;
                }
            }
        }
        return undefined;
    }

    intrinsic(box: ElementBox, blockBasis?: number): readonly [number, number] {
        // CSS Flexbox 1 §9.9.1: the intrinsic main size is found from the flex fractions of the items, and the cross size of a column container
        // is the largest contribution of its items.
        const context: FlexContext = this.context(box, undefined, this.sizes.of(box.style, undefined, blockBasis));
        const items: Array<FlexItem> = [];
        const outside: Array<ElementBox> = [];
        this.collect(context, items, outside);
        const live: Array<FlexItem> = items.filter((item: FlexItem) => !item.collapsed);
        for (const item of live) {
            this.prepare(item, context);
        }
        if (!context.row) {
            let least: number = 0;
            let most: number = 0;
            for (const item of live) {
                const contribution: readonly [number, number] = this.host.intrinsic(item.box, blockBasis);
                least = Math.max(least, contribution[0]);
                most = Math.max(most, contribution[1]);
            }
            return [least, most];
        }
        const gaps: number = live.length > 1 ? (live.length - 1) * context.mainGap : 0;
        const largest: (minimum: boolean) => number = (minimum: boolean): number => {
            let chosen: number = Number.NEGATIVE_INFINITY;
            let growth: number = 0;
            let shrinkage: number = 0;
            for (const item of live) {
                const contribution: number = this.host.intrinsic(item.box, blockBasis)[minimum ? 0 : 1];
                const outerBase: number = item.base + item.mainEdges + item.mainMargins[0] + item.mainMargins[1];
                const difference: number = contribution - outerBase;
                let fraction: number;
                if (difference > 0) {
                    fraction = item.grow === 0 ? 0 : (item.grow > 1 ? difference / item.grow : difference * item.grow);
                } else {
                    const scaled: number = item.shrink * item.base;
                    fraction = scaled === 0 ? Number.NEGATIVE_INFINITY : difference / scaled;
                }
                chosen = Math.max(chosen, fraction);
                growth += item.grow;
                shrinkage += item.shrink * item.base;
            }
            if (chosen > 0 && growth < 1 && growth > 0) {
                chosen /= growth;
            } else if (chosen < 0 && shrinkage < 1 && shrinkage > 0) {
                chosen *= shrinkage;
            }
            let sum: number = gaps;
            for (const item of live) {
                const factor: number = chosen >= 0 ? item.grow : item.shrink * item.base;
                const flexed: number = Number.isFinite(chosen) ? item.base + factor * chosen : item.base;
                sum += this.clamped(flexed, item.minimum, item.maximum) + item.mainEdges + item.mainMargins[0] + item.mainMargins[1];
            }
            return sum;
        };
        const maximum: number = largest(false);
        if (context.wraps) {
            let least: number = 0;
            for (const item of live) {
                least = Math.max(least, this.host.intrinsic(item.box, blockBasis)[0]);
            }
            return [least, maximum];
        }
        return [largest(true), maximum];
    }

    private context(box: ElementBox, inlineSize: number | undefined, sizes: UsedSizes): FlexContext {
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        // CSS Grid 3 §2.2 and §2.3: item-direction and item-wrap, when they are not auto, give the direction and the wrapping of a flex container.
        const direction: string = ItemFlow.direction(values) ?? this.words(values["flex-direction"])[0] ?? "row";
        const row: boolean = direction === "row" || direction === "row-reverse";
        const itemWrap: readonly [string | undefined, boolean] = ItemFlow.wrap(values);
        const wrap: string = itemWrap[0] === undefined ? this.words(values["flex-wrap"])[0] ?? "nowrap" : (itemWrap[0] === "wrap" && itemWrap[1] ? "wrap-reverse" : itemWrap[0]);
        const frame: number = this.sizes.frame(box.style);
        const columnGap: number = this.gap(values["column-gap"], inlineSize ?? 0);
        const rowGap: number = this.gap(values["row-gap"], sizes.blockSize ?? 0);
        const justify: readonly [string, boolean] = this.alignment(values["justify-content"], "flex-start");
        const content: readonly [string, boolean] = this.alignment(values["align-content"], "stretch");
        const items: readonly [string, boolean] = this.alignment(values["align-items"], "stretch");
        const context: FlexContext = {
            box, frame, row, reverse: direction.endsWith("reverse"), wrapReverse: wrap === "wrap-reverse", wraps: wrap !== "nowrap", dense: ItemFlow.pack(values)[0], balance: ItemFlow.pack(values)[1],
            mainGap: row ? columnGap : rowGap, crossGap: row ? rowGap : columnGap, justify: justify[0], justifySafe: justify[1], content: content[0], contentSafe: content[1],
            items: items[0], itemsSafe: items[1]
        };
        if (inlineSize !== undefined) {
            context.inlineSize = inlineSize;
        }
        if (sizes.blockSize !== undefined) {
            context.blockSize = this.clamped(sizes.blockSize, sizes.minBlockSize, sizes.maxBlockSize);
        }
        if (sizes.minBlockSize !== undefined) {
            context.minBlock = sizes.minBlockSize;
        }
        if (sizes.maxBlockSize !== undefined) {
            context.maxBlock = Math.max(sizes.maxBlockSize, sizes.minBlockSize ?? 0);
        }
        const main: number | undefined = row ? inlineSize : context.blockSize;
        const cross: number | undefined = row ? context.blockSize : inlineSize;
        if (main !== undefined) {
            context.mainSize = main;
        }
        if (cross !== undefined) {
            context.crossSize = cross;
        }
        return context;
    }

    private gap(value: CssValue | undefined, basis: number): number {
        // CSS Box Alignment 3 §8.1: normal is zero in flex containers, and a percentage refers to the content box.
        return value === undefined || value.kind === "ident" ? 0 : Math.max(0, this.sizes.pixels(value, basis));
    }

    private words(value: CssValue | undefined): Array<string> {
        if (value === undefined) {
            return [];
        }
        const items: ReadonlyArray<CssValue> = value.kind === "list" ? value.items : [value];
        const result: Array<string> = [];
        for (const item of items) {
            if (item.kind === "ident") {
                result.push(item.lower);
            }
        }
        return result;
    }

    private alignment(value: CssValue | undefined, fallback: string): readonly [string, boolean] {
        // CSS Box Alignment 3 §4: an optional overflow position and a keyword; first baseline is baseline, and last baseline a keyword of its own.
        const words: Array<string> = this.words(value);
        let safe: boolean = false;
        let last: boolean = false;
        let keyword: string | undefined;
        for (const word of words) {
            if (OVERFLOW.has(word)) {
                safe = word === "safe";
            } else if (word === "last") {
                last = true;
            } else if (word !== "first") {
                keyword = word;
            }
        }
        if (keyword === undefined) {
            return [fallback, safe];
        }
        return [last && keyword === "baseline" ? "last-baseline" : keyword, safe];
    }

    private collect(context: FlexContext, items: Array<FlexItem>, outside: Array<ElementBox>): void {
        let index: number = 0;
        for (const node of context.box.children) {
            if (node.kind !== "box") {
                continue;
            }
            if (OUT_OF_FLOW.has(node.placement) || NOT_ITEMS.has(node.placement)) {
                outside.push(node);
                continue;
            }
            const frame: number = this.sizes.frame(node.style);
            const order: CssValue | undefined = node.style.values["order"];
            const visibility: CssValue | undefined = node.style.values["visibility"];
            items.push({
                box: node, sizes: {}, frame, orthogonal: this.sizes.isOrthogonal(context.frame, frame), order: order !== undefined && order.kind === "number" ? Math.trunc(order.value) : 0,
                index: index++, grow: 0, shrink: 1, collapsed: visibility !== undefined && visibility.kind === "ident" && visibility.lower === "collapse", mainEdges: 0, crossEdges: 0,
                mainMargins: [0, 0], crossMargins: [0, 0], mainAuto: [false, false], crossAuto: [false, false], base: 0, hypothetical: 0, minimum: 0, maximum: Number.POSITIVE_INFINITY,
                target: 0, frozen: false, cross: 0, crossGiven: false, align: "stretch", safe: false, baseline: 0, lastBaseline: 0, position: 0, crossPosition: 0,
                measured: new Map<string, BoxFragment>(), strut: 0
            });
        }
        items.sort((first: FlexItem, second: FlexItem): number => first.order - second.order || first.index - second.index);
    }

    private view(item: FlexItem, context: FlexContext): UsedSizes {
        // The sizes of an item in the axes of the container: an item in an orthogonal flow has its inline and block sizes the other way round.
        const style: UsedSizes = item.orthogonal ? this.sizes.of(item.box.style, context.blockSize, context.inlineSize, context.inlineSize)
            : this.sizes.of(item.box.style, context.inlineSize, context.blockSize);
        return item.orthogonal ? this.sizes.contained(style, context.frame, item.frame) : style;
    }

    private prepare(item: FlexItem, context: FlexContext): void {
        const values: Readonly<Record<string, CssValue>> = item.box.style.values;
        this.margins(item, context);
        const grow: CssValue | undefined = values["flex-grow"];
        const shrink: CssValue | undefined = values["flex-shrink"];
        item.grow = grow !== undefined && grow.kind === "number" ? Math.max(0, grow.value) : 0;
        item.shrink = shrink !== undefined && shrink.kind === "number" ? Math.max(0, shrink.value) : 1;
        const own: readonly [string, boolean] = this.alignment(values["align-self"], "auto");
        item.align = own[0] === "auto" ? context.items : own[0];
        item.safe = own[0] === "auto" ? context.itemsSafe : own[1];
        const maximum: number | undefined = this.inner(item, context, context.row ? BoxSizes.MAXIMUM_INLINE : BoxSizes.MAXIMUM_BLOCK);
        item.maximum = maximum === undefined ? Number.POSITIVE_INFINITY : maximum;
        const specified: number | undefined = this.inner(item, context, context.row ? BoxSizes.PREFERRED_INLINE : BoxSizes.PREFERRED_BLOCK);
        item.base = this.flexBase(item, context, specified);
        let minimum: number | undefined = this.inner(item, context, context.row ? BoxSizes.MINIMUM_INLINE : BoxSizes.MINIMUM_BLOCK);
        if (minimum === undefined) {
            minimum = this.automaticMinimum(item, context, specified);
        }
        item.minimum = Math.max(0, Math.min(minimum, item.maximum));
        item.hypothetical = this.clamped(item.base, item.minimum, item.maximum);
        if (item.collapsed) {
            item.strut = item.hypothetical;
        }
    }

    private margins(item: FlexItem, context: FlexContext): void {
        item.sizes = this.view(item, context);
        const first: number = this.forwardStart(context, true);
        const second: number = this.forwardEnd(context, true);
        const crossFirst: number = this.forwardStart(context, false);
        const crossSecond: number = this.forwardEnd(context, false);
        const margin: (side: number) => number | undefined = (side: number): number | undefined => this.sizes.margin(item.sizes, side);
        item.mainAuto = [margin(first) === undefined, margin(second) === undefined];
        item.crossAuto = [margin(crossFirst) === undefined, margin(crossSecond) === undefined];
        item.mainMargins = [margin(first) ?? 0, margin(second) ?? 0];
        item.crossMargins = [margin(crossFirst) ?? 0, margin(crossSecond) ?? 0];
        item.mainEdges = this.sizes.edges(item.sizes, first) + this.sizes.edges(item.sizes, second);
        item.crossEdges = this.sizes.edges(item.sizes, crossFirst) + this.sizes.edges(item.sizes, crossSecond);
    }

    private trim(lines: ReadonlyArray<FlexLine>, context: FlexContext): void {
        // CSS Box 4 §3.3.2: an edge parallel to the main axis trims the margin of every item on the closest flex line, an edge parallel to the
        // cross axis the margin of the first or last item of each line; collapsed items are ignored.
        const wanted: number = MarginTrim.sides(context.box.style);
        const rows: Array<Array<FlexItem>> = lines.map((line: FlexLine): Array<FlexItem> => line.items.filter((item: FlexItem): boolean => !item.collapsed))
            .filter((row: Array<FlexItem>): boolean => row.length > 0);
        if (wanted === 0 || rows.length === 0) {
            return;
        }
        const marks: Array<readonly [FlexItem, number]> = [];
        for (let side: number = 0; side < 4; side++) {
            if ((wanted & (1 << side)) === 0) {
                continue;
            }
            if (side === this.forwardStart(context, true)) {
                rows.forEach((row: Array<FlexItem>): void => { marks.push([row[0], side]); });
            } else if (side === this.forwardEnd(context, true)) {
                rows.forEach((row: Array<FlexItem>): void => { marks.push([row[row.length - 1], side]); });
            } else {
                const closest: Array<FlexItem> = side === this.forwardStart(context, false) ? rows[0] : rows[rows.length - 1];
                closest.forEach((item: FlexItem): void => { marks.push([item, side]); });
            }
        }
        for (const mark of marks) {
            MarginTrim.mark(mark[0].box.style, mark[1], context.frame);
        }
        for (const item of new Set<FlexItem>(marks.map((mark: readonly [FlexItem, number]): FlexItem => mark[0]))) {
            item.measured.clear();
            this.margins(item, context);
        }
    }

    private forwardStart(context: FlexContext, main: boolean): number {
        if (main) {
            return context.row ? (context.reverse ? BoxSizes.INLINE_END : BoxSizes.INLINE_START) : (context.reverse ? BoxSizes.BLOCK_END : BoxSizes.BLOCK_START);
        }
        return context.row ? (context.wrapReverse ? BoxSizes.BLOCK_END : BoxSizes.BLOCK_START) : (context.wrapReverse ? BoxSizes.INLINE_END : BoxSizes.INLINE_START);
    }

    private forwardEnd(context: FlexContext, main: boolean): number {
        const start: number = this.forwardStart(context, main);
        return start === BoxSizes.INLINE_START ? BoxSizes.INLINE_END : (start === BoxSizes.INLINE_END ? BoxSizes.INLINE_START
            : (start === BoxSizes.BLOCK_START ? BoxSizes.BLOCK_END : BoxSizes.BLOCK_START));
    }

    private inner(item: FlexItem, context: FlexContext, slot: number): number | undefined {
        // The content-box size that a sizing property gives; the keywords of the inline axis come from the intrinsic sizes of the item's content.
        const value: number | undefined = item.sizes[BoxSizes.FIELDS[slot]];
        if (value !== undefined) {
            return value;
        }
        const inline: boolean = slot === BoxSizes.PREFERRED_INLINE || slot === BoxSizes.MINIMUM_INLINE || slot === BoxSizes.MAXIMUM_INLINE;
        const keyword: string = item.sizes.keywords === undefined ? "" : item.sizes.keywords[slot];
        if (keyword === "" || !inline || item.orthogonal) {
            return undefined;
        }
        const widths: readonly [number, number] = this.widths(item, context);
        const available: number = Math.max(0, (context.inlineSize ?? Number.POSITIVE_INFINITY) - this.inlineExtras(item));
        if (keyword === "min-content") {
            return widths[0];
        }
        if (keyword === "max-content") {
            return widths[1];
        }
        if (keyword === "fit-content") {
            return Math.min(Math.max(widths[0], available), widths[1]);
        }
        if (keyword === BoxSizes.FIT_FUNCTION && item.sizes.fits !== undefined) {
            return Math.min(Math.max(widths[0], item.sizes.fits[slot]), widths[1]);
        }
        return Number.isFinite(available) ? available : undefined;
    }

    private inlineExtras(item: FlexItem): number {
        // The inline edges and margins of an item in the axes of the container, whichever axis of the container the main axis is.
        const margins: number = (this.sizes.margin(item.sizes, BoxSizes.INLINE_START) ?? 0) + (this.sizes.margin(item.sizes, BoxSizes.INLINE_END) ?? 0);
        return margins + this.sizes.edges(item.sizes, BoxSizes.INLINE_START) + this.sizes.edges(item.sizes, BoxSizes.INLINE_END);
    }

    private widths(item: FlexItem, context: FlexContext): readonly [number, number] {
        // The min-content and max-content inline sizes of the item's content box, whatever inline size the item is given.
        if (item.box.replaced || item.orthogonal) {
            const outer: readonly [number, number] = this.host.intrinsic(item.box, context.blockSize);
            const extras: number = this.inlineExtras(item);
            return [Math.max(0, outer[0] - extras), Math.max(0, outer[1] - extras)];
        }
        return this.host.contentSizes(item.box, context.blockSize);
    }

    private flexBase(item: FlexItem, context: FlexContext, specified: number | undefined): number {
        // CSS Flexbox 1 §9.2 step 3: the flex basis if definite; else a preferred aspect ratio with a definite cross size; else the content size.
        const values: Readonly<Record<string, CssValue>> = item.box.style.values;
        const basis: CssValue | undefined = values["flex-basis"];
        let size: number | undefined;
        if (basis !== undefined && basis.kind !== "ident" && basis.kind !== "function") {
            if (basis.kind !== "percentage" || context.mainSize !== undefined) {
                const border: CssValue | undefined = values["box-sizing"];
                const edges: number = border !== undefined && border.kind === "ident" && border.lower === "border-box" ? item.mainEdges : 0;
                size = Math.max(0, this.sizes.pixels(basis, context.mainSize ?? 0) - edges);
            }
        } else if (basis === undefined || (basis.kind === "ident" && basis.lower === "auto")) {
            size = specified;
        } else if (basis.kind === "ident" && context.row && !item.orthogonal) {
            const widths: readonly [number, number] = this.widths(item, context);
            if (basis.lower === "min-content") {
                size = widths[0];
            } else if (basis.lower === "max-content") {
                size = widths[1];
            }
        }
        if (size !== undefined) {
            return size;
        }
        const ratio: number | undefined = item.sizes.ratio;
        const crossSpecified: number | undefined = this.inner(item, context, context.row ? BoxSizes.PREFERRED_BLOCK : BoxSizes.PREFERRED_INLINE);
        if (ratio !== undefined && crossSpecified !== undefined && !item.orthogonal) {
            return this.sizes.transferred(item.sizes, crossSpecified, context.row);
        }
        return this.contentMain(item, context);
    }

    private contentMain(item: FlexItem, context: FlexContext): number {
        // The size of the item's content along the main axis, as laid out in the space the container's cross axis gives it.
        if (context.row) {
            return this.widths(item, context)[1];
        }
        const cross: number = this.tentativeCross(item, context);
        const laid: BoxFragment = this.measure(item, context, cross, undefined);
        return Math.max(0, laid.blockSize - item.mainEdges);
    }

    private tentativeCross(item: FlexItem, context: FlexContext): number {
        // The border-box inline size that an item of a column container has before its line is known.
        const specified: number | undefined = this.inner(item, context, BoxSizes.PREFERRED_INLINE);
        const available: number = context.inlineSize ?? 0;
        const margins: number = item.crossMargins[0] + item.crossMargins[1];
        let size: number;
        if (specified !== undefined) {
            size = specified + item.crossEdges;
        } else if (item.align === "stretch" && !item.crossAuto[0] && !item.crossAuto[1] && context.inlineSize !== undefined) {
            size = Math.max(0, available - margins);
        } else if (item.orthogonal) {
            size = Math.min(available, this.host.intrinsic(item.box, context.blockSize)[1]) - margins;
        } else {
            const widths: readonly [number, number] = this.widths(item, context);
            size = Math.min(Math.max(widths[0] + item.crossEdges, available - margins), widths[1] + item.crossEdges);
        }
        const minimum: number | undefined = this.inner(item, context, BoxSizes.MINIMUM_INLINE);
        const maximum: number | undefined = this.inner(item, context, BoxSizes.MAXIMUM_INLINE);
        return Math.max(0, this.clamped(size - item.crossEdges, minimum, maximum) + item.crossEdges);
    }

    private automaticMinimum(item: FlexItem, context: FlexContext, specified: number | undefined): number {
        // CSS Flexbox 1 §4.5: the content-based minimum size is the smaller of the specified size suggestion and the content size suggestion, and zero
        // for a scroll container.
        const axis: string = (context.row === ((context.frame & BoxSizes.VERTICAL) === 0)) ? "overflow-x" : "overflow-y";
        const overflow: CssValue | undefined = item.box.style.values[axis];
        if (overflow !== undefined && overflow.kind === "ident" && SCROLLING.has(overflow.lower)) {
            return 0;
        }
        const content: number = context.row ? this.widths(item, context)[0] : this.contentMain(item, context);
        let suggestion: number = content;
        if (specified !== undefined) {
            suggestion = Math.min(specified, content);
        }
        const ratio: number | undefined = item.sizes.ratio;
        const crossSpecified: number | undefined = this.inner(item, context, context.row ? BoxSizes.PREFERRED_BLOCK : BoxSizes.PREFERRED_INLINE);
        if (specified === undefined && ratio !== undefined && crossSpecified !== undefined && !item.orthogonal) {
            suggestion = Math.min(content, this.sizes.transferred(item.sizes, crossSpecified, context.row));
        }
        return suggestion;
    }

    private measure(item: FlexItem, context: FlexContext, inlineSize: number, blockSize: number | undefined): BoxFragment {
        const key: string = inlineSize + "x" + blockSize;
        let fragment: BoxFragment | undefined = item.measured.get(key);
        if (fragment === undefined) {
            fragment = this.host.item(item.box, context.frame, inlineSize, blockSize, [0, 0, 0, 0], true);
            item.measured.set(key, fragment);
        }
        return fragment;
    }

    private lines(items: Array<FlexItem>, context: FlexContext): Array<FlexLine> {
        // CSS Flexbox 1 §9.3: a single-line container has one line; a multi-line one breaks before the item that would overflow the main size.
        const limit: number = context.mainSize ?? (context.row ? Number.POSITIVE_INFINITY : (context.maxBlock ?? Number.POSITIVE_INFINITY));
        let groups: Array<Array<FlexItem>> = this.broken(items, limit, context, context.dense);
        if (context.balance && context.wraps && groups.length > 1 && Number.isFinite(limit)) {
            // CSS Grid 3 §2.4: balance gives each line, the last included, about the same amount of content, as text-wrap-style: balance does;
            // the narrowest measure that keeps the number of lines is found by bisection.
            let low: number = 0;
            let high: number = limit;
            for (const item of items) {
                low = Math.max(low, item.collapsed ? 0 : item.hypothetical + item.mainEdges + item.mainMargins[0] + item.mainMargins[1]);
            }
            for (let step: number = 0; step < BALANCE_STEPS && high - low > TOLERANCE; step++) {
                const middle: number = (low + high) / 2;
                if (this.broken(items, middle, context, context.dense).length <= groups.length) {
                    high = middle;
                } else {
                    low = middle;
                }
            }
            groups = this.broken(items, high, context, context.dense);
        }
        return groups.map((group: Array<FlexItem>): FlexLine => this.line(group));
    }

    private broken(items: ReadonlyArray<FlexItem>, limit: number, context: FlexContext, dense: boolean): Array<Array<FlexItem>> {
        // Flexbox 1 §9.3 puts an item on the last line or starts a new one; item-pack: dense also puts it on an earlier line that has room left.
        const groups: Array<Array<FlexItem>> = [];
        const used: Array<number> = [];
        for (const item of items) {
            const outer: number = item.collapsed ? 0 : item.hypothetical + item.mainEdges + item.mainMargins[0] + item.mainMargins[1];
            let target: number = groups.length - 1;
            const fits: (index: number) => boolean = (index: number): boolean =>
                !context.wraps || groups[index].length === 0 || used[index] + context.mainGap + outer <= limit + TOLERANCE;
            if (dense) {
                target = groups.findIndex((_group: Array<FlexItem>, index: number): boolean => fits(index));
            } else if (target >= 0 && !fits(target)) {
                target = -1;
            }
            if (target < 0) {
                groups.push([]);
                used.push(0);
                target = groups.length - 1;
            }
            used[target] += (groups[target].length === 0 ? 0 : context.mainGap) + outer;
            groups[target].push(item);
        }
        if (groups.length === 0) {
            groups.push([]);
        }
        return groups;
    }

    private line(items: Array<FlexItem>): FlexLine {
        return { items, cross: 0, offset: 0, above: 0, below: 0, lastAbove: 0, lastBelow: 0 };
    }

    private hypotheticalExtent(items: ReadonlyArray<FlexItem>, context: FlexContext): number {
        let sum: number = 0;
        let count: number = 0;
        for (const item of items) {
            if (!item.collapsed) {
                sum += item.hypothetical + item.mainEdges + item.mainMargins[0] + item.mainMargins[1];
            }
            count++;
        }
        return sum + (count > 1 ? (count - 1) * context.mainGap : 0);
    }

    private resolve(items: ReadonlyArray<FlexItem>, available: number, context: FlexContext): void {
        // CSS Flexbox 1 §9.7: the flexible lengths, resolved by freezing the items whose violations settle them until all are frozen.
        const gaps: number = items.length > 1 ? (items.length - 1) * context.mainGap : 0;
        const outer: (item: FlexItem, size: number) => number = (item: FlexItem, size: number): number => item.collapsed ? 0 : size + item.mainEdges + item.mainMargins[0] + item.mainMargins[1];
        let used: number = gaps;
        for (const item of items) {
            used += outer(item, item.hypothetical);
        }
        const growing: boolean = used < available;
        for (const item of items) {
            const factor: number = growing ? item.grow : item.shrink;
            item.frozen = item.collapsed || factor === 0 || (growing ? item.base > item.hypothetical : item.base < item.hypothetical);
            item.target = item.frozen ? (item.collapsed ? 0 : item.hypothetical) : item.base;
        }
        const taken: () => number = (): number => {
            let sum: number = gaps;
            for (const item of items) {
                sum += item.frozen ? outer(item, item.target) : outer(item, item.base);
            }
            return sum;
        };
        const initial: number = available - taken();
        for (let step: number = 0; step < items.length + 1; step++) {
            const open: Array<FlexItem> = items.filter((item: FlexItem) => !item.frozen);
            if (open.length === 0) {
                break;
            }
            let remaining: number = available - taken();
            let sum: number = 0;
            for (const item of open) {
                sum += growing ? item.grow : item.shrink;
            }
            if (sum < 1) {
                const scaled: number = initial * sum;
                if (Math.abs(scaled) < Math.abs(remaining)) {
                    remaining = scaled;
                }
            }
            if (Math.abs(remaining) > 0) {
                if (growing) {
                    for (const item of open) {
                        item.target = item.base + remaining * (item.grow / sum);
                    }
                } else {
                    let scaledSum: number = 0;
                    for (const item of open) {
                        scaledSum += item.shrink * item.base;
                    }
                    for (const item of open) {
                        item.target = scaledSum === 0 ? item.base : item.base - Math.abs(remaining) * ((item.shrink * item.base) / scaledSum);
                    }
                }
            }
            let violation: number = 0;
            const clamps: Map<FlexItem, number> = new Map<FlexItem, number>();
            for (const item of open) {
                const clamped: number = Math.max(0, this.clamped(item.target, item.minimum, item.maximum));
                clamps.set(item, clamped - item.target);
                violation += clamped - item.target;
                item.target = clamped;
            }
            for (const item of open) {
                const change: number = clamps.get(item) as number;
                if (Math.abs(violation) < TOLERANCE || (violation > 0 && change > 0) || (violation < 0 && change < 0)) {
                    item.frozen = true;
                }
            }
        }
    }

    private determineCross(item: FlexItem, context: FlexContext): void {
        // CSS Flexbox 1 §9.4 step 7: the hypothetical cross size of an item is its cross size property, or what its content takes at its used main size.
        if (item.collapsed) {
            item.cross = this.hypotheticalCross(item, context, item.strut);
            return;
        }
        const main: number = item.target + item.mainEdges;
        item.cross = this.hypotheticalCross(item, context, main);
    }

    private hypotheticalCross(item: FlexItem, context: FlexContext, mainBorder: number): number {
        const preferred: number | undefined = this.inner(item, context, context.row ? BoxSizes.PREFERRED_BLOCK : BoxSizes.PREFERRED_INLINE);
        const minimum: number | undefined = this.inner(item, context, context.row ? BoxSizes.MINIMUM_BLOCK : BoxSizes.MINIMUM_INLINE);
        const maximum: number | undefined = this.inner(item, context, context.row ? BoxSizes.MAXIMUM_BLOCK : BoxSizes.MAXIMUM_INLINE);
        let size: number;
        item.crossGiven = preferred !== undefined;
        if (preferred !== undefined) {
            size = preferred;
        } else if (context.row) {
            size = Math.max(0, this.measure(item, context, mainBorder, undefined).blockSize - item.crossEdges);
        } else {
            size = Math.max(0, this.tentativeCross(item, context) - item.crossEdges);
        }
        const clamped: number = this.clamped(size, minimum, maximum);
        item.crossGiven = item.crossGiven || Math.abs(clamped - size) > TOLERANCE;
        return Math.max(0, clamped) + item.crossEdges;
    }

    private lineSizes(lines: Array<FlexLine>, context: FlexContext): void {
        // CSS Flexbox 1 §9.4 steps 8 and 9: a line is as tall as its tallest item, with the baseline-aligned items sharing a baseline; a
        // single-line container with a definite cross size gives its line that size.
        for (const line of lines) {
            let largest: number = 0;
            for (const item of line.items) {
                const outer: number = item.cross + item.crossMargins[0] + item.crossMargins[1];
                if ((item.align === "baseline" || item.align === "last-baseline") && context.row && !item.orthogonal && !item.crossAuto[0] && !item.crossAuto[1]) {
                    const fragment: BoxFragment = this.measure(item, context, item.collapsed ? item.strut + item.mainEdges : item.target + item.mainEdges, item.crossGiven ? item.cross : undefined);
                    item.baseline = fragment.firstBaseline ?? fragment.blockSize;
                    item.lastBaseline = fragment.baseline ?? fragment.blockSize;
                    if (item.align === "baseline") {
                        line.above = Math.max(line.above, item.crossMargins[0] + item.baseline);
                        line.below = Math.max(line.below, item.cross - item.baseline + item.crossMargins[1]);
                    } else {
                        line.lastAbove = Math.max(line.lastAbove, item.crossMargins[0] + item.lastBaseline);
                        line.lastBelow = Math.max(line.lastBelow, item.cross - item.lastBaseline + item.crossMargins[1]);
                    }
                } else {
                    largest = Math.max(largest, outer);
                }
            }
            line.cross = Math.max(largest, line.above + line.below, line.lastAbove + line.lastBelow);
        }
        if (lines.length === 1) {
            const minimum: number | undefined = context.row ? context.minBlock : undefined;
            const maximum: number | undefined = context.row ? context.maxBlock : undefined;
            lines[0].cross = context.crossSize !== undefined ? context.crossSize : this.clamped(lines[0].cross, minimum, maximum);
        }
    }

    private containerCross(lines: ReadonlyArray<FlexLine>, context: FlexContext): number {
        // CSS Flexbox 1 §9.4 step 15: a container with an automatic cross size is as tall as its lines and gaps, within its minimum and maximum.
        if (context.crossSize !== undefined) {
            return context.crossSize;
        }
        let sum: number = lines.length > 1 ? (lines.length - 1) * context.crossGap : 0;
        for (const line of lines) {
            sum += line.cross;
        }
        return this.clamped(sum, context.row ? context.minBlock : undefined, context.row ? context.maxBlock : undefined);
    }

    private alignLines(lines: Array<FlexLine>, total: number, context: FlexContext): void {
        // CSS Flexbox 1 §9.4 steps 9 and 16: with several lines, align-content stretches them or distributes the free cross space.
        let used: number = lines.length > 1 ? (lines.length - 1) * context.crossGap : 0;
        for (const line of lines) {
            used += line.cross;
        }
        const free: number = total - used;
        let lead: number = 0;
        let between: number = 0;
        if (lines.length === 1) {
            lines[0].offset = 0;
            return;
        }
        let keyword: string = context.content === "normal" ? "stretch" : context.content;
        if (keyword === "stretch" && free > 0) {
            for (const line of lines) {
                line.cross += free / lines.length;
            }
        } else {
            keyword = keyword === "stretch" ? "flex-start" : keyword;
            const spread: readonly [number, number] = this.distribute(keyword, free, lines.length, context.contentSafe, !context.wrapReverse, context);
            lead = spread[0];
            between = spread[1];
        }
        let cursor: number = lead;
        for (const line of lines) {
            line.offset = cursor;
            cursor += line.cross + context.crossGap + between;
        }
    }

    private distribute(keyword: string, free: number, count: number, safe: boolean, startNear: boolean, context: FlexContext): readonly [number, number] {
        // CSS Box Alignment 3 §5.1 and §8: the offset before the first item and the space between items; with negative free space the space
        // distributions fall back to start, and safe alignment to start.
        let kind: string = keyword;
        if (kind === "start" || kind === "self-start") {
            kind = startNear ? "flex-start" : "flex-end";
        } else if (kind === "end" || kind === "self-end") {
            kind = startNear ? "flex-end" : "flex-start";
        } else if (kind === "left" || kind === "right") {
            const horizontal: boolean = (context.frame & BoxSizes.VERTICAL) === 0;
            const leftIsStart: boolean = !horizontal || (context.frame & BoxSizes.INLINE_REVERSED) === 0;
            const atStart: boolean = (kind === "left") === leftIsStart;
            kind = atStart === startNear ? "flex-start" : "flex-end";
        } else if (kind === "normal" || kind === "stretch" || kind === "baseline" || kind === "first-baseline") {
            kind = "flex-start";
        } else if (kind === "last-baseline") {
            kind = "flex-end";
        }
        if (free < 0 && (safe || kind === "space-between" || kind === "space-around" || kind === "space-evenly")) {
            return [0, 0];
        }
        switch (kind) {
            case "flex-end":
                return [free, 0];
            case "center":
                return [free / 2, 0];
            case "space-between":
                return [0, count > 1 ? free / (count - 1) : 0];
            case "space-around":
                return [free / count / 2, free / count];
            case "space-evenly":
                return [free / (count + 1), free / (count + 1)];
            default:
                return [0, 0];
        }
    }

    private placeLine(line: FlexLine, main: number, context: FlexContext): void {
        // CSS Flexbox 1 §9.5: auto margins in the main axis take the free space; else justify-content distributes it.
        let free: number = main - (line.items.length > 1 ? (line.items.length - 1) * context.mainGap : 0);
        let autos: number = 0;
        for (const item of line.items) {
            if (item.collapsed) {
                continue;
            }
            free -= item.target + item.mainEdges + item.mainMargins[0] + item.mainMargins[1];
            autos += (item.mainAuto[0] ? 1 : 0) + (item.mainAuto[1] ? 1 : 0);
        }
        let lead: number = 0;
        let between: number = 0;
        if (autos > 0 && free > 0) {
            for (const item of line.items) {
                item.mainMargins = [item.mainAuto[0] ? free / autos : item.mainMargins[0], item.mainAuto[1] ? free / autos : item.mainMargins[1]];
            }
        } else {
            const spread: readonly [number, number] = this.distribute(context.justify, free, line.items.length, context.justifySafe, !context.reverse, context);
            lead = spread[0];
            between = spread[1];
        }
        let cursor: number = lead;
        for (const item of line.items) {
            item.position = cursor;
            if (!item.collapsed) {
                cursor += item.target + item.mainEdges + item.mainMargins[0] + item.mainMargins[1];
            }
            cursor += context.mainGap + between;
        }
    }

    private crossAlign(line: FlexLine, context: FlexContext): void {
        // CSS Flexbox 1 §9.4 steps 11 and 12 and §9.6: stretch, auto margins and align-self decide where the item stands in its line.
        for (const item of line.items) {
            const stretch: boolean = (item.align === "stretch" || item.align === "normal") && !item.crossAuto[0] && !item.crossAuto[1]
                && this.inner(item, context, context.row ? BoxSizes.PREFERRED_BLOCK : BoxSizes.PREFERRED_INLINE) === undefined;
            if (stretch) {
                const minimum: number | undefined = this.inner(item, context, context.row ? BoxSizes.MINIMUM_BLOCK : BoxSizes.MINIMUM_INLINE);
                const maximum: number | undefined = this.inner(item, context, context.row ? BoxSizes.MAXIMUM_BLOCK : BoxSizes.MAXIMUM_INLINE);
                const size: number = line.cross - item.crossMargins[0] - item.crossMargins[1] - item.crossEdges;
                item.cross = Math.max(0, this.clamped(size, minimum, maximum)) + item.crossEdges;
                item.crossGiven = true;
            }
            const outer: number = item.cross + item.crossMargins[0] + item.crossMargins[1];
            const free: number = line.cross - outer;
            if (item.crossAuto[0] || item.crossAuto[1]) {
                const share: number = Math.max(0, free) / ((item.crossAuto[0] ? 1 : 0) + (item.crossAuto[1] ? 1 : 0));
                item.crossMargins = [item.crossAuto[0] ? share : item.crossMargins[0], item.crossAuto[1] ? share : item.crossMargins[1]];
                item.crossPosition = line.offset;
                continue;
            }
            const baseline: boolean = (item.align === "baseline" || item.align === "last-baseline") && context.row && !item.orthogonal;
            if (baseline && item.align === "baseline") {
                item.crossPosition = line.offset + line.above - item.baseline - item.crossMargins[0];
                continue;
            }
            if (baseline) {
                item.crossPosition = line.offset + line.cross - line.lastBelow - item.lastBaseline - item.crossMargins[0];
                continue;
            }
            const lead: readonly [number, number] = this.distribute(item.align === "stretch" || item.align === "normal" ? "flex-start" : item.align, free, 1, item.safe, !context.wrapReverse, context);
            item.crossPosition = line.offset + lead[0];
        }
    }

    private finish(item: FlexItem, context: FlexContext, main: number, total: number): BoxFragment {
        // The item is laid out at its used sizes and put where its margin box stands, mirrored for a reversed main or cross axis.
        const border: number = item.target + item.mainEdges;
        const margins: [number, number, number, number] = [0, 0, 0, 0];
        margins[this.forwardStart(context, true)] = item.mainMargins[0];
        margins[this.forwardEnd(context, true)] = item.mainMargins[1];
        margins[this.forwardStart(context, false)] = item.crossMargins[0];
        margins[this.forwardEnd(context, false)] = item.crossMargins[1];
        const inlineSize: number = context.row ? border : item.cross;
        const blockSize: number | undefined = context.row ? (item.crossGiven ? item.cross : undefined) : border;
        const fragment: BoxFragment = this.host.item(item.box, context.frame, inlineSize, blockSize, margins, false);
        const forward: number = item.position + item.mainMargins[0];
        const mainPlace: number = context.reverse ? main - (forward + border) : forward;
        const crossSize: number = context.row ? fragment.blockSize : fragment.inlineSize;
        const forwardCross: number = item.crossPosition + item.crossMargins[0];
        const crossPlace: number = context.wrapReverse ? total - (forwardCross + crossSize) : forwardCross;
        fragment.inline = context.row ? mainPlace : crossPlace;
        fragment.block = context.row ? crossPlace : mainPlace;
        return fragment;
    }

    private gapRules(box: ElementBox, lines: ReadonlyArray<FlexLine>, placed: ReadonlyMap<FlexItem, BoxFragment>, context: FlexContext, main: number, total: number, result: FlexResult): void {
        // CSS Gaps 1 §3.1: the gaps between the items of a line and between the lines; break "normal" is none for a flex container.
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        const crossKind: string = this.words(values[context.row ? "row-rule-break" : "column-rule-break"])[0] ?? "normal";
        const mainGaps: Array<GapRule> = [];
        const crossGaps: Array<GapRule> = [];
        const start: (fragment: BoxFragment) => number = (fragment: BoxFragment): number => context.row ? fragment.inline : fragment.block;
        const size: (fragment: BoxFragment) => number = (fragment: BoxFragment): number => context.row ? fragment.inlineSize : fragment.blockSize;
        const bands: Array<readonly [number, number, Array<readonly [number, number]>]> = [];
        for (const line of lines) {
            const members: Array<FlexItem> = line.items.filter((item: FlexItem): boolean => placed.has(item));
            if (members.length === 0) {
                continue;
            }
            const first: number = context.wrapReverse ? total - (line.offset + line.cross) : line.offset;
            const band: readonly [number, number] = [first, first + line.cross];
            const ordered: Array<FlexItem> = [...members].sort((a: FlexItem, b: FlexItem): number =>
                start(placed.get(a) as BoxFragment) - start(placed.get(b) as BoxFragment));
            const spots: Array<readonly [number, number]> = [];
            for (let index: number = 0; index < ordered.length - 1; index++) {
                const before: FlexItem = ordered[index];
                const after: FlexItem = ordered[index + 1];
                const left: BoxFragment = placed.get(before) as BoxFragment;
                const right: BoxFragment = placed.get(after) as BoxFragment;
                const trailing: number = context.reverse ? before.mainMargins[0] : before.mainMargins[1];
                const leading: number = context.reverse ? after.mainMargins[1] : after.mainMargins[0];
                const from: number = start(left) + size(left) + trailing;
                const to: number = start(right) - leading;
                spots.push([from, to]);
            }
            bands.push([band[0], band[1], spots]);
        }
        bands.sort((a: readonly [number, number, Array<readonly [number, number]>], b: readonly [number, number, Array<readonly [number, number]>]): number => a[0] - b[0]);
        // An endpoint at the edge of the container is a cap, and one at the line next to it is a junction with the gap between the lines.
        for (let line: number = 0; line < bands.length; line++) {
            const band: readonly [number, number, Array<readonly [number, number]>] = bands[line];
            const above: number = line === 0 ? -1 : band[0] - bands[line - 1][1];
            const below: number = line === bands.length - 1 ? -1 : bands[line + 1][0] - band[1];
            for (let index: number = 0; index < band[2].length; index++) {
                mainGaps.push([(band[2][index][0] + band[2][index][1]) / 2, band[0], band[1] - band[0], index, band[2].length, 2,
                    above < 0 ? 0 : 2, Math.max(0, above), below < 0 ? 0 : 2, Math.max(0, below)]);
            }
        }
        for (let index: number = 0; index < bands.length - 1; index++) {
            const upper: readonly [number, number, Array<readonly [number, number]>] = bands[index];
            const lower: readonly [number, number, Array<readonly [number, number]>] = bands[index + 1];
            const centre: number = (upper[1] + lower[0]) / 2;
            const pieces: Array<readonly [number, number, number, number]> = [];
            if (crossKind === "intersection") {
                const cuts: Array<readonly [number, number]> = [...upper[2], ...lower[2]].sort((a: readonly [number, number], b: readonly [number, number]): number => a[0] - b[0]);
                let cursor: number = 0;
                let opening: number = -1;
                for (const cut of cuts) {
                    if (cut[0] > cursor) {
                        pieces.push([cursor, cut[0], opening, cut[1] - cut[0]]);
                    }
                    if (cut[1] > cursor) {
                        opening = cut[1] - cut[0];
                    }
                    cursor = Math.max(cursor, cut[1]);
                }
                pieces.push([cursor, main, opening, -1]);
            } else {
                pieces.push([0, main, -1, -1]);
            }
            for (const piece of pieces) {
                if (piece[1] > piece[0]) {
                    crossGaps.push([centre, piece[0], piece[1] - piece[0], index, bands.length - 1, 2,
                        piece[2] < 0 ? 0 : 2, Math.max(0, piece[2]), piece[3] < 0 ? 0 : 2, Math.max(0, piece[3])]);
                }
            }
        }
        if (mainGaps.length > 0) {
            result[context.row ? "rules" : "rowRules"] = mainGaps;
        }
        if (crossGaps.length > 0) {
            result[context.row ? "rowRules" : "rules"] = crossGaps;
        }
    }

    private baselines(lines: ReadonlyArray<FlexLine>, placed: ReadonlyMap<FlexItem, BoxFragment>, context: FlexContext, result: FlexResult): void {
        // CSS Flexbox 1 §8.5: the baseline of the container is that of the items of its first or last line that share a baseline, or else
        // of its first or last item, which a column container takes along its main axis.
        const live: Array<FlexItem> = [];
        for (const line of lines) {
            live.push(...line.items.filter((item: FlexItem) => placed.has(item)));
        }
        if (live.length === 0) {
            return;
        }
        const firstLine: Array<FlexItem> = lines[0].items.filter((item: FlexItem) => placed.has(item));
        const lastLine: Array<FlexItem> = lines[lines.length - 1].items.filter((item: FlexItem) => placed.has(item));
        const sharing: (group: Array<FlexItem>, name: string) => FlexItem | undefined = (group: Array<FlexItem>, name: string): FlexItem | undefined =>
            context.row ? group.find((item: FlexItem) => item.align === name) : undefined;
        const first: FlexItem | undefined = sharing(firstLine, "baseline");
        const last: FlexItem | undefined = sharing(lastLine, "last-baseline");
        const byBlock: (a: FlexItem, b: FlexItem) => number = (a: FlexItem, b: FlexItem): number =>
            (placed.get(a) as BoxFragment).block - (placed.get(b) as BoxFragment).block;
        const ordered: Array<FlexItem> = [...live].sort(byBlock);
        const startmost: FlexItem = first ?? ordered[0];
        const endmost: FlexItem = last ?? ordered[ordered.length - 1];
        const head: BoxFragment = placed.get(startmost) as BoxFragment;
        const tail: BoxFragment = placed.get(endmost) as BoxFragment;
        result.firstBaseline = head.block + (head.firstBaseline ?? head.blockSize);
        result.baseline = tail.block + (tail.baseline ?? tail.blockSize);
    }

    private clamped(value: number, minimum?: number, maximum?: number): number {
        let size: number = value;
        if (maximum !== undefined) {
            size = Math.min(size, maximum);
        }
        if (minimum !== undefined) {
            size = Math.max(size, minimum);
        }
        return size;
    }
}
