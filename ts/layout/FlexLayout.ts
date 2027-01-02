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
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import { AnchorPositioning } from "./AnchorPositioning.js";
import type { BlockLayout } from "./BlockLayout.js";
import type { UsedSizes } from "./BoxSizes.js";
import { BoxSizes } from "./BoxSizes.js";
import type { BoxFragment, BreakToken, GapRule } from "./Fragment.js";
import { FragmentChain } from "./FragmentChain.js";
import { ItemBreaks } from "./ItemBreaks.js";
import type { Breakable } from "./ItemBreaks.js";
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
    items?: Array<BreakToken | undefined>;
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
    chain: FragmentChain;
}

interface FlexItem {
    chain: FragmentChain;
    source: ElementBox;
    number: number;
    key: number;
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
    strut: number;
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
    private readonly breaks: ItemBreaks;
    private readonly anchors: AnchorPositioning;

    constructor(host: BlockLayout, sizes: BoxSizes) {
        this.host = host;
        this.sizes = sizes;
        this.breaks = new ItemBreaks(host);
        this.anchors = new AnchorPositioning(sizes);
    }

    isFlex(box: ElementBox): boolean {
        return !box.replaced && box.display.box === undefined && box.display.internal === undefined && box.display.inner === "flex";
    }

    layout(box: ElementBox, sizes: UsedSizes, inlineSize: number, room?: number, incoming?: BreakToken): FlexResult {
        const chain: FragmentChain = new FragmentChain(this.host);
        for (; ;) {
            const result: FlexResult | undefined = this.attempt(box, sizes, inlineSize, room, incoming, chain);
            if (result !== undefined) {
                return result;
            }
        }
    }

    private attempt(box: ElementBox, sizes: UsedSizes, inlineSize: number, room: number | undefined, incoming: BreakToken | undefined,
        chain: FragmentChain): FlexResult | undefined {
        // CSS Flexbox 1 §9: the layout algorithm, run in the logical axes of the flex container; the item order is the order-modified document order.
        const context: FlexContext = this.context(box, inlineSize, sizes);
        context.chain = chain;
        const items: Array<FlexItem> = [];
        const outside: Array<ElementBox> = [];
        this.collect(context, items, outside);
        this.struts(items, context);
        const [lines, main]: readonly [Array<FlexLine>, number] = this.sized(items, context);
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
                const fragment: BoxFragment = this.finish(item, context, main, total);
                placed.set(item, fragment);
                children.push(fragment);
            }
        }
        if (chain.grow()) {
            return undefined;
        }
        for (const node of incoming !== undefined ? [] : outside) {
            if (OUT_OF_FLOW.has(node.placement)) {
                const placeholder: BoxFragment = this.host.placeholder(node);
                placeholder.block = 0;
                placeholder.inlineSize = inlineSize;
                placeholder.staticBlock = context.row ? total : main;
                children.push(placeholder);
            } else {
                children.push(this.host.emptyPlace(node, 0));
            }
        }
        const result: FlexResult = { children, extent: context.row ? total : main };
        this.gapRules(box, lines, placed, context, main, total, result);
        if (room !== undefined || incoming !== undefined) {
            this.cut(lines, placed, result, context, room, incoming?.items);
        }
        this.baselines(lines, placed, context, result);
        return result;
    }

    private sized(items: Array<FlexItem>, context: FlexContext): readonly [Array<FlexLine>, number] {
        // CSS Flexbox 1 §9.2 to §9.4 step 8: the lines, the main size and the sizes of the items and lines.
        for (const item of items) {
            MarginTrim.clear(item.box.style);
            this.prepare(item, context);
        }
        const lines: Array<FlexLine> = this.lines(items, context);
        this.trim(lines, context);
        let main: number = context.mainSize ?? 0;
        if (context.mainSize === undefined) {
            for (const line of lines) {
                main = Math.max(main, this.hypotheticalExtent(line.items, context));
            }
            main = this.clamped(main, context.row ? undefined : context.minBlock, context.row ? undefined : context.maxBlock);
        }
        for (const line of lines) {
            this.resolve(line.items, main, context);
            for (const item of line.items) {
                this.determineCross(item, context);
            }
        }
        this.lineSizes(lines, context);
        return [lines, main];
    }

    private struts(items: Array<FlexItem>, context: FlexContext): void {
        // CSS Flexbox 1 §9.4 step 10: a first round with the collapsed items shown gives each one the cross size of its line as its strut.
        const hidden: Array<FlexItem> = items.filter((item: FlexItem): boolean => item.collapsed);
        if (hidden.length === 0) {
            return;
        }
        for (const item of hidden) {
            item.collapsed = false;
        }
        const lines: Array<FlexLine> = this.sized(items, context)[0];
        this.alignLines(lines, this.containerCross(lines, context), context);
        for (const line of lines) {
            for (const item of line.items) {
                item.strut = line.cross;
            }
        }
        for (const item of hidden) {
            item.collapsed = true;
        }
    }

    private cut(lines: ReadonlyArray<FlexLine>,placed: Map<FlexItem, BoxFragment>, result: FlexResult, context: FlexContext, room: number | undefined,
        incoming: ReadonlyArray<BreakToken | undefined> | undefined): void {
        // CSS Flexbox 1 §12: the lines of a row container follow one another, the items of one line being parallel flows; each line of a
        // column container is a parallel flow of its own, whose items follow one another.
        const entries: Map<FlexItem, Breakable> = new Map<FlexItem, Breakable>();
        for (const [item, fragment] of placed) {
            entries.set(item, this.breakable(item, fragment, context, room));
        }
        const live: Array<Array<Breakable>> = lines.map((line: FlexLine): Array<Breakable> => line.items.filter((item: FlexItem): boolean => entries.has(item))
            .map((item: FlexItem): Breakable => entries.get(item) as Breakable)).filter((line: Array<Breakable>): boolean => line.length > 0);
        const top: (line: Array<Breakable>) => number = (line: Array<Breakable>): number => Math.min(...line.map((entry: Breakable): number => entry.fragment.block));
        const flows: Array<Array<Array<Breakable>>> = context.row ? [live.sort((a: Array<Breakable>, b: Array<Breakable>): number => top(a) - top(b))]
            : live.map((line: Array<Breakable>): Array<Array<Breakable>> => line.sort((a: Breakable, b: Breakable): number => a.fragment.block - b.fragment.block)
                .map((entry: Breakable): Array<Breakable> => [entry]));
        const kept: Map<number, BoxFragment> = this.breaks.cut(flows, result, room, incoming);
        for (const item of [...placed.keys()]) {
            const fragment: BoxFragment | undefined = kept.get(item.key);
            if (fragment === undefined) {
                placed.delete(item);
            } else {
                placed.set(item, fragment);
            }
        }
    }

    private breakable(item: FlexItem, fragment: BoxFragment, context: FlexContext, room: number | undefined): Breakable {
        const stretched: boolean = this.stretches(item, context);
        // CSS Flexbox 1 §12.1: an item that breaks with an automatic block size grows to hold its content.
        const automatic: boolean = this.inner(item, context, BoxSizes.PREFERRED_BLOCK) === undefined
            && (context.row ? (stretched || !item.crossGiven) : Math.abs(item.target - item.base) <= TOLERANCE);
        const inlineSize: number = context.row ? item.target + item.mainEdges : item.cross;
        const blockSize: number | undefined = automatic ? undefined : (context.row ? item.cross : item.target + item.mainEdges);
        const margins: [number, number, number, number] = this.used(item, context);
        return {
            key: item.key, box: item.box, fragment, after: context.row ? item.crossMargins[1] : item.mainMargins[1], stretched: context.row && stretched,
            lay: (space: number | undefined, token: BreakToken | undefined): BoxFragment => {
                const laid: BoxFragment = this.host.parallel((): BoxFragment => this.host.item(item.box, context.frame, inlineSize, blockSize, margins, false,
                    room === undefined ? undefined : space, token ?? item.chain.start(item.source, item.number)), token);
                // A box that ended at its own limit is not a box that the page broke.
                if (laid.token?.continues === true) {
                    delete laid.token;
                }
                return laid;
            }
        };
    }

    intrinsic(box: ElementBox, blockBasis?: number): readonly [number, number] {
        // CSS Flexbox 1 §9.9.1: the intrinsic main size is found from the flex fractions of the items, and the cross size of a column container
        // is the largest contribution of its items.
        const context: FlexContext = this.context(box, undefined, this.sizes.of(box.style, undefined, blockBasis));
        const items: Array<FlexItem> = [];
        const outside: Array<ElementBox> = [];
        this.collect(context, items, outside);
        // CSS Regions 1 §7.2.1: the intrinsic sizes are those of the whole content, so every box that it takes is made first.
        for (; ;) {
            for (const item of items) {
                if (!context.chain.follows(item.source)) {
                    continue;
                }
                const sizes: UsedSizes = this.view(item, context);
                const edges: number = this.sizes.edges(sizes, BoxSizes.BLOCK_START) + this.sizes.edges(sizes, BoxSizes.BLOCK_END);
                const given: number | undefined = sizes.blockSize === undefined ? undefined : this.clamped(sizes.blockSize, sizes.minBlockSize, sizes.maxBlockSize) + edges;
                context.chain.record(item.source, item.number, this.host.item(item.box, context.frame, this.host.intrinsic(item.box, blockBasis)[1], given, [0, 0, 0, 0],
                    true, undefined, context.chain.start(item.source, item.number)));
            }
            if (!context.chain.grow()) {
                break;
            }
            items.length = 0;
            outside.length = 0;
            this.collect(context, items, outside);
        }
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
            if (context.wraps) {
                // CSS Flexbox 1 §9.9.2: the max-content size of a multi-line column container is that of its lines, laid out with the largest
                // max-content contribution as the space across.
                const wide: FlexContext = this.context(box, most, this.sizes.of(box.style, undefined, blockBasis));
                const lines: Array<FlexLine> = this.sized(live, wide)[0];
                most = lines.reduce((sum: number, line: FlexLine): number => sum + line.cross, (lines.length - 1) * wide.crossGap);
            }
            return [least, most];
        }
        const gaps: number = live.length > 1 ? (live.length - 1) * context.mainGap : 0;
        const largest: (minimum: boolean) => number = (minimum: boolean): number => {
            let chosen: number = Number.NEGATIVE_INFINITY;
            let growth: number = 0;
            let shrinkage: number = 0;
            for (const item of live) {
                const contribution: number = this.contribution(item, context, minimum, blockBasis);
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
                shrinkage += item.shrink;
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
            // §9.9.1: each contribution is capped by the base of an item that cannot grow and floored by that of one that cannot shrink.
            let least: number = 0;
            for (const item of live) {
                const around: number = item.mainEdges + item.mainMargins[0] + item.mainMargins[1];
                let size: number = this.contribution(item, context, true, blockBasis) - around;
                size = item.grow === 0 ? Math.min(size, item.base) : size;
                size = item.shrink === 0 ? Math.max(size, item.base) : size;
                least = Math.max(least, this.clamped(size, item.minimum, item.maximum) + around);
            }
            return [least, maximum];
        }
        return [largest(true), maximum];
    }

    private contribution(item: FlexItem, context: FlexContext, minimum: boolean, blockBasis: number | undefined): number {
        // CSS Flexbox 1 §9.9.3: the larger of the outer content size and the outer preferred size, clamped by the min and max main sizes.
        const around: number = item.mainEdges + item.mainMargins[0] + item.mainMargins[1];
        const index: number = minimum ? 0 : 1;
        let size: number = this.host.intrinsic(item.box, blockBasis)[index] - around;
        if (this.inner(item, context, BoxSizes.PREFERRED_INLINE) !== undefined) {
            size = Math.max(size, this.widths(item, context)[index]);
        }
        return this.clamped(size, item.minimum, item.maximum) + around;
    }

    private context(box: ElementBox, inlineSize: number | undefined, sizes: UsedSizes): FlexContext {
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        const direction: string = this.direction(values);
        const row: boolean = direction === "row" || direction === "row-reverse";
        const wrap: string = this.wrapping(values);
        const frame: number = this.sizes.frame(box.style);
        const columnGap: number = this.gap(values["column-gap"], inlineSize ?? 0);
        const rowGap: number = this.gap(values["row-gap"], sizes.blockSize ?? 0);
        const justify: readonly [string, boolean] = this.alignment(values["justify-content"], "flex-start");
        const content: readonly [string, boolean] = this.alignment(values["align-content"], "stretch");
        const items: readonly [string, boolean] = this.alignment(values["align-items"], "stretch");
        const context: FlexContext = {
            box, frame, row, reverse: direction.endsWith("reverse"), wrapReverse: wrap === "wrap-reverse", wraps: wrap !== "nowrap", dense: ItemFlow.pack(values)[0], balance: ItemFlow.pack(values)[1],
            mainGap: row ? columnGap : rowGap, crossGap: row ? rowGap : columnGap, justify: justify[0], justifySafe: justify[1], content: content[0], contentSafe: content[1],
            items: items[0], itemsSafe: items[1], chain: new FragmentChain(this.host)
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

    edgeItems(box: ElementBox, first: boolean, inlineSize: number): Array<ElementBox> {
        // CSS Flexbox 1 §10: a row container takes the break values of the items of its first or last line, a column container those of
        // its first or last item, in order-modified document order.
        const context: FlexContext = this.context(box, inlineSize, this.sizes.of(box.style, inlineSize));
        const items: Array<FlexItem> = [];
        this.collect(context, items, []);
        if (items.length === 0) {
            return [];
        }
        if (!context.row) {
            return [items[first ? 0 : items.length - 1].box];
        }
        let edge: Array<FlexItem> = items;
        if (context.wraps) {
            for (const item of items) {
                this.prepare(item, context);
            }
            const lines: Array<FlexLine> = this.lines(items, context);
            edge = lines[first !== context.wrapReverse ? 0 : lines.length - 1].items;
        }
        return edge.map((item: FlexItem): ElementBox => item.box);
    }

    staticAlignment(container: ComputedStyle, child: ComputedStyle, inline: boolean, own: number): string {
        // CSS Flexbox 1 §4.1: an absolutely positioned child stands where the sole flex item would, by justify-content along the main axis and
        // align-self across it; the answer is start, center or end of the container's writing mode.
        const values: Readonly<Record<string, CssValue>> = container.values;
        const frame: number = this.sizes.frame(container);
        const direction: string = this.direction(values);
        const main: boolean = inline === (direction === "row" || direction === "row-reverse");
        let kind: string;
        let flipped: boolean;
        if (main) {
            kind = this.alignment(values["justify-content"], "flex-start")[0];
            flipped = direction.endsWith("reverse");
        } else {
            const self: string = this.alignment(child.values["align-self"], "auto")[0];
            kind = self === "auto" ? this.alignment(values["align-items"], "stretch")[0] : self;
            flipped = this.wrapping(values) === "wrap-reverse";
        }
        if (kind === "center" || kind === "anchor-center" || kind === "space-around" || kind === "space-evenly") {
            return "center";
        }
        if (kind === "start" || kind === "end") {
            return kind;
        }
        if (kind === "self-start" || kind === "self-end") {
            const side: number = inline ? BoxSizes.INLINE_START : BoxSizes.BLOCK_START;
            return (kind === "self-start") === (this.anchors.startSide(inline ? "inline" : "block", frame, own) === side) ? "start" : "end";
        }
        if (kind === "left" || kind === "right") {
            const leftIsStart: boolean = (frame & BoxSizes.VERTICAL) !== 0 || (frame & BoxSizes.INLINE_REVERSED) === 0;
            return (kind === "left") === leftIsStart ? "start" : "end";
        }
        return flipped === (kind === "flex-end" || kind === "last-baseline") ? "start" : "end";
    }

    private direction(values: Readonly<Record<string, CssValue>>): string {
        // CSS Grid 3 §2.2 and §2.3: item-direction and item-wrap, when they are not auto, give the direction and the wrapping of a flex container.
        return ItemFlow.direction(values) ?? this.words(values["flex-direction"])[0] ?? "row";
    }

    private wrapping(values: Readonly<Record<string, CssValue>>): string {
        const itemWrap: readonly [string | undefined, boolean] = ItemFlow.wrap(values);
        return itemWrap[0] === undefined ? this.words(values["flex-wrap"])[0] ?? "nowrap" : (itemWrap[0] === "wrap" && itemWrap[1] ? "wrap-reverse" : itemWrap[0]);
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
            for (const [variant, number] of context.chain.boxes(node)) {
                const frame: number = this.sizes.frame(variant.style);
                const order: CssValue | undefined = variant.style.values["order"];
                const visibility: CssValue | undefined = variant.style.values["visibility"];
                items.push({
                    box: variant, sizes: {}, frame, orthogonal: this.sizes.isOrthogonal(context.frame, frame), order: order !== undefined && order.kind === "number" ? Math.trunc(order.value) : 0,
                    index, grow: 0, shrink: 1, collapsed: visibility !== undefined && visibility.kind === "ident" && visibility.lower === "collapse", mainEdges: 0, crossEdges: 0,
                    mainMargins: [0, 0], crossMargins: [0, 0], mainAuto: [false, false], crossAuto: [false, false], base: 0, hypothetical: 0, minimum: 0, maximum: Number.POSITIVE_INFINITY,
                    target: 0, frozen: false, cross: 0, crossGiven: false, align: "stretch", safe: false, baseline: 0, lastBaseline: 0, position: 0, crossPosition: 0,
                    measured: new Map<string, BoxFragment>(), strut: 0, chain: context.chain, source: node, number, key: index + context.box.children.length * (number - 1)
                });
            }
            index++;
        }
        items.sort((first: FlexItem, second: FlexItem): number => first.order - second.order || first.index - second.index || first.number - second.number);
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
        const rows: Array<Array<FlexItem>> = lines.map((line: FlexLine): Array<FlexItem> => line.items)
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
        const automatic: boolean = basis === undefined || (basis.kind === "ident" && basis.lower === "auto");
        // §7.2.1: auto takes the main size property, which is read again here so that box-sizing does not floor it at zero.
        const declared: CssValue | undefined = automatic ? values[context.row !== item.orthogonal ? "inline-size" : "block-size"] : basis;
        let size: number | undefined = declared === undefined ? undefined : this.basisSize(item, context, declared);
        if (size === undefined && automatic) {
            size = specified;
        }
        if (size !== undefined) {
            return size;
        }
        const cross: number | undefined = item.sizes.ratio === undefined || item.orthogonal ? undefined : this.definiteCross(item, context);
        return cross === undefined ? this.contentMain(item, context) : this.sizes.transferred(item.sizes, cross, context.row);
    }

    private definiteCross(item: FlexItem, context: FlexContext): number | undefined {
        // CSS Flexbox 1 §9.8 rule 1: in a single-line container of definite cross size, the size of a stretched item is definite.
        const specified: number | undefined = this.inner(item, context, context.row ? BoxSizes.PREFERRED_BLOCK : BoxSizes.PREFERRED_INLINE);
        if (specified !== undefined || context.wraps || context.crossSize === undefined || !this.stretches(item, context)) {
            return specified;
        }
        const minimum: number | undefined = this.inner(item, context, context.row ? BoxSizes.MINIMUM_BLOCK : BoxSizes.MINIMUM_INLINE);
        const maximum: number | undefined = this.inner(item, context, context.row ? BoxSizes.MAXIMUM_BLOCK : BoxSizes.MAXIMUM_INLINE);
        const size: number = context.crossSize - item.crossMargins[0] - item.crossMargins[1] - item.crossEdges;
        return Math.max(0, this.clamped(size, minimum, maximum));
    }

    private basisSize(item: FlexItem, context: FlexContext, value: CssValue): number | undefined {
        // The content-box main size that a definite flex basis gives, or one that depends on the available space.
        const sizing: CssValue | undefined = item.box.style.values["box-sizing"];
        const edges: number = sizing !== undefined && sizing.kind === "ident" && sizing.lower === "border-box" ? item.mainEdges : 0;
        const available: number | undefined = context.mainSize === undefined ? undefined
            : Math.max(0, context.mainSize - item.mainMargins[0] - item.mainMargins[1] - item.mainEdges);
        if (value.kind === "function" && value.name === "calc-size") {
            return this.sizes.calculatedSize(value, (inner: CssValue): number | undefined => this.basisSize(item, context, inner) ?? this.contentMain(item, context));
        }
        if (value.kind === "ident") {
            if (value.lower === "stretch") {
                return available;
            }
            // In the block axis the intrinsic keywords are the content size.
            if (!context.row || item.orthogonal) {
                return undefined;
            }
            const widths: readonly [number, number] = this.widths(item, context);
            if (value.lower === "min-content") {
                return widths[0];
            }
            if (value.lower === "max-content") {
                return widths[1];
            }
            return value.lower === "fit-content" && available !== undefined ? Math.min(widths[1], Math.max(widths[0], available)) : undefined;
        }
        if (value.kind === "function") {
            const limit: CssValue | undefined = value.args[0];
            if (value.name !== "fit-content" || limit === undefined || !context.row || item.orthogonal) {
                return undefined;
            }
            const clamp: number | undefined = this.basisSize(item, context, limit);
            const widths: readonly [number, number] = this.widths(item, context);
            return clamp === undefined ? undefined : Math.min(widths[1], Math.max(widths[0], clamp));
        }
        // A percentage against a main size that is not definite makes the basis content.
        return value.kind !== "length" && context.mainSize === undefined ? undefined : this.sizes.pixels(value, context.mainSize ?? 0) - edges;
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
        } else if (!context.wraps && this.stretches(item, context) && context.inlineSize !== undefined) {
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
        // CSS Flexbox 1 §4.5: the content and transferred size suggestions, the smaller for a replaced element and else the larger, capped by the
        // specified size suggestion; zero for a scroll container.
        const axis: string = (context.row === ((context.frame & BoxSizes.VERTICAL) === 0)) ? "overflow-x" : "overflow-y";
        const overflow: CssValue | undefined = item.box.style.values[axis];
        if (overflow !== undefined && overflow.kind === "ident" && SCROLLING.has(overflow.lower)) {
            return 0;
        }
        let suggestion: number = context.row ? this.widths(item, context)[0] : this.contentMain(item, context);
        if (item.sizes.ratio !== undefined && !item.orthogonal) {
            const low: number | undefined = this.inner(item, context, context.row ? BoxSizes.MINIMUM_BLOCK : BoxSizes.MINIMUM_INLINE);
            const high: number | undefined = this.inner(item, context, context.row ? BoxSizes.MAXIMUM_BLOCK : BoxSizes.MAXIMUM_INLINE);
            suggestion = this.clamped(suggestion, low === undefined ? undefined : this.sizes.transferred(item.sizes, low, context.row),
                high === undefined ? undefined : this.sizes.transferred(item.sizes, high, context.row));
            const cross: number | undefined = this.definiteCross(item, context);
            if (cross !== undefined) {
                const transferred: number = this.sizes.transferred(item.sizes, this.clamped(cross, low, high), context.row);
                suggestion = item.box.replaced ? Math.min(suggestion, transferred) : Math.max(suggestion, transferred);
            }
        }
        return specified === undefined ? suggestion : Math.min(suggestion, specified);
    }

    private measure(item: FlexItem, context: FlexContext, inlineSize: number, blockSize: number | undefined): BoxFragment {
        const key: string = inlineSize + "x" + blockSize;
        let fragment: BoxFragment | undefined = item.measured.get(key);
        if (fragment === undefined) {
            fragment = this.host.item(item.box, context.frame, inlineSize, blockSize, [0, 0, 0, 0], true, undefined, item.chain.start(item.source, item.number));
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
        // CSS Flexbox 1 §9.4 step 10: from here on a collapsed item is gone, leaving its line the strut.
        return groups.map((group: Array<FlexItem>): FlexLine => this.line(group.filter((item: FlexItem): boolean => !item.collapsed),
            Math.max(0, ...group.filter((item: FlexItem): boolean => item.collapsed).map((item: FlexItem): number => item.strut))));
    }

    private broken(items: ReadonlyArray<FlexItem>, limit: number, context: FlexContext, dense: boolean): Array<Array<FlexItem>> {
        // Flexbox 1 §9.3 puts an item on the last line or starts a new one; item-pack: dense also puts it on an earlier line that has room left.
        const groups: Array<Array<FlexItem>> = [];
        const used: Array<number> = [];
        const shown: Array<number> = [];
        for (const item of items) {
            const outer: number = item.collapsed ? 0 : item.hypothetical + item.mainEdges + item.mainMargins[0] + item.mainMargins[1];
            let target: number = groups.length - 1;
            const fits: (index: number) => boolean = (index: number): boolean =>
                !context.wraps || item.collapsed || shown[index] === 0 || used[index] + context.mainGap + outer <= limit + TOLERANCE;
            if (dense) {
                target = groups.findIndex((_group: Array<FlexItem>, index: number): boolean => fits(index));
            } else if (target >= 0 && !fits(target)) {
                target = -1;
            }
            if (target < 0) {
                groups.push([]);
                used.push(0);
                shown.push(0);
                target = groups.length - 1;
            }
            if (!item.collapsed) {
                used[target] += (shown[target] === 0 ? 0 : context.mainGap) + outer;
                shown[target]++;
            }
            groups[target].push(item);
        }
        if (groups.length === 0) {
            groups.push([]);
        }
        return groups;
    }

    private line(items: Array<FlexItem>, strut: number): FlexLine {
        return { items, cross: 0, offset: 0, above: 0, below: 0, lastAbove: 0, lastBelow: 0, strut };
    }

    private hypotheticalExtent(items: ReadonlyArray<FlexItem>, context: FlexContext): number {
        let sum: number = items.length > 1 ? (items.length - 1) * context.mainGap : 0;
        for (const item of items) {
            sum += item.hypothetical + item.mainEdges + item.mainMargins[0] + item.mainMargins[1];
        }
        return sum;
    }

    private resolve(items: ReadonlyArray<FlexItem>, available: number, context: FlexContext): void {
        // CSS Flexbox 1 §9.7: the flexible lengths, resolved by freezing the items whose violations settle them until all are frozen.
        const gaps: number = items.length > 1 ? (items.length - 1) * context.mainGap : 0;
        const outer: (item: FlexItem, size: number) => number = (item: FlexItem, size: number): number => size + item.mainEdges + item.mainMargins[0] + item.mainMargins[1];
        let used: number = gaps;
        for (const item of items) {
            used += outer(item, item.hypothetical);
        }
        const growing: boolean = used < available;
        for (const item of items) {
            const factor: number = growing ? item.grow : item.shrink;
            item.frozen = factor === 0 || (growing ? item.base > item.hypothetical : item.base < item.hypothetical);
            item.target = item.frozen ? item.hypothetical : item.base;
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
        item.cross = this.hypotheticalCross(item, context, item.target + item.mainEdges);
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
                    const fragment: BoxFragment = this.measure(item, context, item.target + item.mainEdges, item.crossGiven ? item.cross : undefined);
                    const first: number = fragment.firstBaseline ?? fragment.blockSize;
                    const last: number = fragment.baseline ?? fragment.blockSize;
                    // With wrap-reverse the line is built from its other edge, so the distances are taken from that one.
                    item.baseline = context.wrapReverse ? item.cross - first : first;
                    item.lastBaseline = context.wrapReverse ? item.cross - last : last;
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
        if (!context.wraps) {
            const minimum: number | undefined = context.row ? context.minBlock : undefined;
            const maximum: number | undefined = context.row ? context.maxBlock : undefined;
            lines[0].cross = context.crossSize !== undefined ? context.crossSize : this.clamped(lines[0].cross, minimum, maximum);
        }
        for (const line of lines) {
            line.cross = Math.max(line.cross, line.strut);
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
        if (!context.wraps) {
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
        // CSS Box Alignment 3 §5.3: the offset before the first item and the space between items; with negative free space space-between falls
        // back to flex-start, and space-around, space-evenly and safe alignment to start.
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
        if (free < 0 && (safe || kind === "space-around" || kind === "space-evenly")) {
            return [startNear ? 0 : free, 0];
        }
        if (free < 0 && kind === "space-between") {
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
            free -=item.target + item.mainEdges + item.mainMargins[0] + item.mainMargins[1];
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
            cursor += item.target + item.mainEdges + item.mainMargins[0] + item.mainMargins[1] + context.mainGap + between;
        }
    }

    private crossAlign(line: FlexLine, context: FlexContext): void {
        // CSS Flexbox 1 §9.4 steps 11 and 12 and §9.6: stretch, auto margins and align-self decide where the item stands in its line.
        for (const item of line.items) {
            if (this.stretches(item, context)) {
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
                // §9.6 step 13: an item too large for its line overflows at the end of its writing mode, not of the reversed cross axis.
                item.crossPosition = line.offset + (context.wrapReverse ? Math.min(0, free) : 0);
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
            let keyword: string = item.align === "stretch" || item.align === "normal" ? "flex-start" : item.align;
            if (keyword === "self-start" || keyword === "self-end") {
                const side: number = context.row ? BoxSizes.BLOCK_START : BoxSizes.INLINE_START;
                const own: boolean = this.anchors.startSide(context.row ? "block" : "inline", context.frame, item.frame) === side;
                keyword = (keyword === "self-start") === own ? "start" : "end";
            }
            const lead: readonly [number, number] = this.distribute(keyword, free, 1, item.safe, !context.wrapReverse, context);
            item.crossPosition = line.offset + lead[0];
        }
    }

    private finish(item: FlexItem, context: FlexContext, main: number, total: number): BoxFragment {
        // The item is laid out at its used sizes and put where its margin box stands, mirrored for a reversed main or cross axis.
        const border: number = item.target + item.mainEdges;
        const inlineSize: number = context.row ? border : item.cross;
        const blockSize: number | undefined = context.row ? (item.crossGiven ? item.cross : undefined) : border;
        const fragment: BoxFragment = this.host.item(item.box, context.frame, inlineSize, blockSize, this.used(item, context), false, undefined,
            item.chain.start(item.source, item.number));
        item.chain.record(item.source, item.number, fragment);
        const forward: number = item.position + item.mainMargins[0];
        const mainPlace: number = context.reverse ? main - (forward + border) : forward;
        const crossSize: number = context.row ? fragment.blockSize : fragment.inlineSize;
        const forwardCross: number = item.crossPosition + item.crossMargins[0];
        const crossPlace: number = context.wrapReverse ? total - (forwardCross + crossSize) : forwardCross;
        fragment.inline = context.row ? mainPlace : crossPlace;
        fragment.block = context.row ? crossPlace : mainPlace;
        return fragment;
    }

    private stretches(item: FlexItem, context: FlexContext): boolean {
        // CSS Flexbox 1 §9.4 step 11: only an item whose cross size property is auto, or behaves as auto, and whose cross margins are not auto.
        const slot: number = context.row ? BoxSizes.PREFERRED_BLOCK : BoxSizes.PREFERRED_INLINE;
        const keyword: string = item.sizes.keywords === undefined ? "" : item.sizes.keywords[slot];
        return (item.align === "stretch" || item.align === "normal") && !item.crossAuto[0] && !item.crossAuto[1]
            && item.sizes[BoxSizes.FIELDS[slot]] === undefined && (keyword === "" || keyword === "stretch");
    }

    private used(item: FlexItem, context: FlexContext): [number, number, number, number] {
        const margins: [number, number, number, number] = [0, 0, 0, 0];
        margins[this.forwardStart(context, true)] = item.mainMargins[0];
        margins[this.forwardEnd(context, true)] = item.mainMargins[1];
        margins[this.forwardStart(context, false)] = item.crossMargins[0];
        margins[this.forwardEnd(context, false)] = item.crossMargins[1];
        return margins;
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
