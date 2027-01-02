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
import type { BlockLayout } from "./BlockLayout.js";
import type { FlexResult } from "./FlexLayout.js";
import type { UsedSizes } from "./BoxSizes.js";
import { BoxSizes } from "./BoxSizes.js";
import type { BoxFragment, BreakToken, GapRule } from "./Fragment.js";
import { FragmentChain } from "./FragmentChain.js";
import { ItemBreaks } from "./ItemBreaks.js";
import type { Breakable } from "./ItemBreaks.js";
import { ItemFlow } from "./ItemFlow.js";
import { MarginTrim } from "./MarginTrim.js";
import { AnchorPositioning } from "./AnchorPositioning.js";
import { TrackSizing } from "./TrackSizing.js";
import type { Track, TrackSize, TrackSpace } from "./TrackSizing.js";

interface Part {
    names?: Array<string>;
    track?: TrackSize;
    count?: number;
    fill?: string;
    parts?: Array<Part>;
}

interface Template {
    parts: Array<Part>;
    subgrid: boolean;
}

interface Lines {
    tracks: Array<TrackSize>;
    names: Array<Array<string>>;
    fit: Set<number>;
}

interface Edge {
    auto: boolean;
    span: number;
    line: number;
    name: string;
}

interface Extent {
    start: number | undefined;
    end: number | undefined;
    span: number;
}

interface Inherited {
    columns?: ReadonlyArray<number>;
    rows?: ReadonlyArray<number>;
    columnGap: number;
    rowGap: number;
}

interface GridItem {
    box: ElementBox;
    sizes: UsedSizes;
    orthogonal: boolean;
    order: number;
    index: number;
    rows: [number, number];
    columns: [number, number];
    rowEdges: [Edge, Edge];
    columnEdges: [Edge, Edge];
    placed: boolean;
    inlineAlign: string;
    blockAlign: string;
    inlineSafe: boolean;
    blockSafe: boolean;
    fragment?: BoxFragment;
    own?: boolean;
    inlineSize: number;
    span: number;
    offset: number;
    outer: number;
    extra: number;
    chain: FragmentChain;
    source: ElementBox;
    number: number;
    key: number;
}

const OUT_OF_FLOW: ReadonlySet<string> = new Set<string>(["absolute", "fixed"]);
const NOT_ITEMS: ReadonlySet<string> = new Set<string>(["running", "footnote", "page-float", "marker"]);
const FORCED: ReadonlySet<string> = new Set<string>(["page", "left", "right", "recto", "verso", "column", "always", "region"]);
const SCROLLING: ReadonlySet<string> = new Set<string>(["hidden", "scroll", "auto"]);
const INTRINSIC: ReadonlySet<string> = new Set<string>(["auto", "min-content", "max-content"]);
const AUTO: TrackSize = { minKind: "auto", minValue: 0, maxKind: "auto", maxValue: 0 };
const TOLERANCE: number = 0.001;
const INFINITE: number = Number.POSITIVE_INFINITY;
const MIN_CONTENT: number = TrackSizing.MIN_CONTENT;
const MAX_CONTENT: number = TrackSizing.MAX_CONTENT;

export class GridLayout {

    private readonly host: BlockLayout;
    private readonly sizes: BoxSizes;
    private readonly inheritedTracks: WeakMap<ElementBox, Inherited> = new WeakMap<ElementBox, Inherited>();
    private readonly stacked: WeakMap<ElementBox, boolean> = new WeakMap<ElementBox, boolean>();

    private readonly breaks: ItemBreaks;
    private readonly tracking: TrackSizing;
    private readonly anchors: AnchorPositioning;

    constructor(host: BlockLayout, sizes: BoxSizes) {
        this.host = host;
        this.sizes = sizes;
        this.breaks = new ItemBreaks(host);
        this.tracking = new TrackSizing(sizes);
        this.anchors = new AnchorPositioning(sizes);
    }

    isGrid(box: ElementBox): boolean {
        return !box.replaced && box.display.box === undefined && box.display.internal === undefined && (box.display.inner === "grid" || box.display.inner === "grid-lanes");
    }

    private lanesBox(box: ElementBox): boolean {
        return box.display.inner === "grid-lanes" || this.stacked.has(box);
    }

    private orientation(box: ElementBox): boolean {
        return this.stacked.get(box) ?? this.byRows(box.style.values);
    }

    private convert(items: ReadonlyArray<GridItem>, byRows: boolean): void {
        // CSS Grid 3 §3.2: a subgrid in the stacking axis of its parent converts to a grid lanes container whose stacking axis is that axis.
        for (const item of items) {
            if (this.isGrid(item.box) && this.template(item.box.style.values[byRows ? "grid-template-columns" : "grid-template-rows"]).subgrid) {
                this.stacked.set(item.box, byRows);
            }
        }
    }

    layout(box: ElementBox, left: UsedSizes, whole: UsedSizes, inlineSize: number, room?: number, incoming?: BreakToken): FlexResult {
        const chain: FragmentChain = new FragmentChain(this.host);
        for (; ;) {
            const result: FlexResult | undefined = this.attempt(box, left, whole, inlineSize, room, incoming, chain);
            if (result !== undefined) {
                return result;
            }
        }
    }

    private attempt(box: ElementBox, left: UsedSizes, whole: UsedSizes, inlineSize: number, room: number | undefined, incoming: BreakToken | undefined,
        chain: FragmentChain): FlexResult | undefined {
        // CSS Grid 1 §7 to §12: the explicit grid, the placement of the items, the sizes of the tracks, and the alignment of the items in their grid areas.
        // A grid that goes on is laid out as the whole that it was; lanes stacked in the block axis place what is left in the size that is left.
        const sizes: UsedSizes = this.lanesBox(box) && !this.orientation(box) ? left : whole;
        const frame: number = this.sizes.frame(box.style);
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        const blockSize: number | undefined = sizes.blockSize === undefined ? undefined : this.clamped(sizes.blockSize, sizes.minBlockSize, sizes.maxBlockSize);
        const items: Array<GridItem> = [];
        const outside: Array<ElementBox> = [];
        this.collect(box, frame, inlineSize, items, outside, chain);
        if (this.lanesBox(box)) {
            const stacked: FlexResult = this.lanes(box, sizes, inlineSize, blockSize, frame, items, room, incoming);
            if (chain.grow()) {
                return undefined;
            }
            if (incoming === undefined) {
                this.outsiders(outside, sizes, inlineSize, stacked.extent, stacked.children);
            }
            return stacked;
        }
        const inherited: Inherited | undefined = this.inheritedTracks.get(box);
        const columnGap: number = inherited?.columns !== undefined && this.isNormal(values["column-gap"]) ? inherited.columnGap : this.gap(values["column-gap"], inlineSize);
        let rowGap: number = inherited?.rows !== undefined && this.isNormal(values["row-gap"]) ? inherited.rowGap : this.gap(values["row-gap"], blockSize ?? 0);
        const areaValue: CssValue | undefined = values["grid-template-areas"];
        const areas: Map<string, readonly [number, number, number, number]> = this.areas(areaValue);
        const columns: Lines = this.expand(this.template(values["grid-template-columns"]), inlineSize, columnGap, inherited?.columns);
        const rows: Lines = this.expand(this.template(values["grid-template-rows"]), blockSize ?? sizes.maxBlockSize, rowGap, inherited?.rows, sizes.minBlockSize);
        this.fillAreas(columns, rows, areaValue, areas);
        const grid: readonly [number, number, number, number] = this.placed(items, columns, rows, values);
        const columnTracks: Array<Track> = this.build(columns, this.autoTracks(values["grid-auto-columns"]), grid[0], grid[1], items, false);
        const rowTracks: Array<Track> = this.build(rows, this.autoTracks(values["grid-auto-rows"]), grid[2], grid[3], items, true);
        this.trim(box, frame, items, columnTracks, rowTracks);
        const columnContent: string = this.keyword(values["justify-content"], "normal");
        const rowContent: string = this.keyword(values["align-content"], "normal");
        this.sizeColumns(columnTracks, this.flattened(items, false), inlineSize, columnGap, columnContent, blockSize, inherited?.columns !== undefined);
        let rowItems: Array<GridItem> = this.fitted(items, columnTracks, columnGap, rowGap, frame);
        this.sizeRows(rowTracks, rowItems, blockSize, rowGap, rowContent, frame, inherited?.rows !== undefined, sizes);
        // CSS Grid 2 §12.1 steps 3 and 4: the columns, and then the rows, once more when the row sizes change a min-content contribution.
        const heights: Map<GridItem, number> = new Map<GridItem, number>(rowItems.map((item: GridItem): [GridItem, number] =>
            [item, this.span(rowTracks, item.rows, rowGap)]));
        if (this.flattened(items, false).some((item: GridItem): boolean =>
            Math.abs(this.host.intrinsic(item.box, heights.get(item) ?? blockSize)[0] - this.host.intrinsic(item.box, blockSize)[0]) > TOLERANCE)) {
            this.sizeColumns(columnTracks, this.flattened(items, false), inlineSize, columnGap, columnContent, blockSize, inherited?.columns !== undefined, undefined, heights);
            rowItems = this.fitted(items, columnTracks, columnGap, rowGap, frame);
            this.sizeRows(rowTracks, rowItems, blockSize, rowGap, rowContent, frame, inherited?.rows !== undefined, sizes);
        }
        const columnOffsets: Array<number> = this.offsets(columnTracks, columnGap, inlineSize, this.sided(columnContent, frame), values["justify-content"]);
        const used: number = blockSize ?? this.clamped(this.extent(rowTracks, rowGap), sizes.minBlockSize, sizes.maxBlockSize);
        // §5.2: percentages that were cyclic while the height was found refer to that height once it is known.
        const gapValue: CssValue | undefined = values["row-gap"];
        const relativeGap: boolean = gapValue !== undefined && (gapValue.kind === "percentage" || gapValue.kind === "calc");
        if (blockSize === undefined && inherited?.rows === undefined && (relativeGap || rowTracks.some((track: Track): boolean => this.relative(track.size)))) {
            rowGap = relativeGap ? this.gap(gapValue, used) : rowGap;
            this.sizeRows(rowTracks, rowItems, used, rowGap, rowContent, frame, false);
        }
        const rowOffsets: Array<number> = this.offsets(rowTracks, rowGap, used, rowContent, values["align-content"]);
        const children: Array<BoxFragment> = [];
        this.position(items, columnTracks, rowTracks, columnOffsets, rowOffsets, columnGap, rowGap, frame, children);
        if (chain.grow()) {
            return undefined;
        }
        if (incoming === undefined) {
            this.outsiders(outside, sizes, inlineSize, used, children);
            this.anchored(outside, box, sizes, [columns, rows], [columnOffsets, rowOffsets], [columnGap, rowGap], [-Math.min(grid[0], 0), -Math.min(grid[2], 0)], inlineSize, used);
        }
        const result: FlexResult = { children, extent: used, areas: this.areasOf(items) };
        const across: Array<GapRule> = this.gapRules(items, columnTracks, rowTracks, columnOffsets, rowOffsets, columnGap, true,
            this.keyword(values["column-rule-break"], "normal"), used);
        const down: Array<GapRule> = this.gapRules(items, rowTracks, columnTracks, rowOffsets, columnOffsets, rowGap, false,
            this.keyword(values["row-rule-break"], "normal"), inlineSize);
        if (across.length > 0) {
            result.rules = across;
        }
        if (down.length > 0) {
            result.rowRules = down;
        }
        if (room !== undefined || incoming !== undefined) {
            this.cut(items, frame, result, room, incoming?.items);
        }
        this.baselines(items.filter((item: GridItem): boolean => result.areas?.some((area: readonly [BoxFragment, number, number]): boolean => area[0] === item.fragment) === true), result);
        return result;
    }

    edgeItems(box: ElementBox, first: boolean): Array<ElementBox> {
        // CSS Grid 2 §13: the break values of the items are those of their rows, and those of the first and last row are the container's.
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        const items: Array<GridItem> = [];
        this.collect(box, this.sizes.frame(box.style), undefined, items, [], new FragmentChain(this.host));
        if (this.lanesBox(box) || items.length === 0) {
            return [];
        }
        const areaValue: CssValue | undefined = values["grid-template-areas"];
        const columns: Lines = this.expand(this.template(values["grid-template-columns"]), undefined, 0, undefined);
        const rows: Lines = this.expand(this.template(values["grid-template-rows"]), undefined, 0, undefined);
        this.fillAreas(columns, rows, areaValue, this.areas(areaValue));
        this.placed(items, columns, rows, values);
        const edge: number = first ? Math.min(...items.map((item: GridItem): number => item.rows[0])) : Math.max(...items.map((item: GridItem): number => item.rows[1]));
        return items.filter((item: GridItem): boolean => item.rows[first ? 0 : 1] === edge).map((item: GridItem): ElementBox => item.box);
    }

    private fitted(items: ReadonlyArray<GridItem>, columns: ReadonlyArray<Track>, columnGap: number, rowGap: number, frame: number): Array<GridItem> {
        for (const item of items) {
            this.resize(item, frame, this.span(columns, item.columns, columnGap), undefined);
            this.fitInline(item, this.span(columns, item.columns, columnGap));
            this.passDown(item, columns, undefined, columnGap, rowGap);
        }
        const result: Array<GridItem> = this.flattened(items, true);
        for (const item of result) {
            if (!items.includes(item) && item.own !== true) {
                this.fitInline(item, this.span(columns, item.columns, columnGap));
            }
        }
        return result;
    }

    private relative(size: TrackSize): boolean {
        return size.minKind === "percent" || size.maxKind === "percent" || (size.maxKind === "fit-content" && (size.formula !== undefined || size.maxValue < 0));
    }

    private gapRules(items: ReadonlyArray<GridItem>, along: ReadonlyArray<Track>, cross: ReadonlyArray<Track>, alongOffsets: ReadonlyArray<number>, crossOffsets: ReadonlyArray<number>,
        alongGap: number, byColumn: boolean, kind: string, crossTotal: number): Array<GapRule> {
        const result: Array<GapRule> = [];
        if (alongGap <= 0 || along.length < 2) {
            return result;
        }
        const alongRange: (item: GridItem) => [number, number] = (item: GridItem): [number, number] => byColumn ? item.columns : item.rows;
        const crossRange: (item: GridItem) => [number, number] = (item: GridItem): [number, number] => byColumn ? item.rows : item.columns;
        const covers: (item: GridItem, gap: number, band: number, to: number) => boolean = (item: GridItem, gap: number, band: number, to: number): boolean => {
            const a: [number, number] = alongRange(item);
            const c: [number, number] = crossRange(item);
            return a[0] <= gap && a[1] > gap && c[0] <= band && c[1] > to;
        };
        // CSS Gaps 1 §3.1.2: a break is kept at a "T" and, for intersection, also at a "cross" unless spanning items flank both sides.
        for (let gap: number = 0; gap < along.length - 1; gap++) {
            if (along[gap].collapsed || along[gap + 1].collapsed) {
                continue;
            }
            const centre: number = alongOffsets[gap + 1] - alongGap / 2;
            const bands: Array<number> = [];
            for (let band: number = 0; band < cross.length; band++) {
                if (!cross[band].collapsed) {
                    bands.push(band);
                }
            }
            const spanned: (band: number) => boolean = (band: number): boolean => items.some((item: GridItem): boolean => {
                const a: [number, number] = alongRange(item);
                const c: [number, number] = crossRange(item);
                return a[0] <= gap && a[1] > gap + 1 && c[0] <= band && c[1] > band;
            });
            const startOf: (band: number) => number = (band: number): number => band === bands[0] ? 0 : crossOffsets[band];
            const endOf: (band: number) => number = (band: number): number => band === bands[bands.length - 1] ? crossTotal : crossOffsets[band] + cross[band].base;
            const emit: (first: number, last: number) => void = (first: number, last: number): void => {
                let sides: number = 0;
                for (const side of [gap, gap + 1]) {
                    if (items.some((item: GridItem): boolean => {
                        const a: [number, number] = alongRange(item);
                        const c: [number, number] = crossRange(item);
                        return a[0] <= side && a[1] > side && c[0] <= last && c[1] > first;
                    })) {
                        sides++;
                    }
                }
                const start: number = startOf(first);
                const near: readonly [number, number] = this.junction(items, cross, crossOffsets, bands, first, last, gap, covers, true);
                const far: readonly [number, number] = this.junction(items, cross, crossOffsets, bands, first, last, gap, covers, false);
                result.push([centre, start, endOf(last) - start, gap, along.length - 1, sides, near[0], near[1], far[0], far[1]]);
            };
            if (kind === "none") {
                if (bands.length > 0) {
                    emit(bands[0], bands[bands.length - 1]);
                }
                continue;
            }
            let open: number = -1;
            let previous: number = -1;
            for (const band of bands) {
                if (spanned(band)) {
                    if (open >= 0) {
                        emit(open, previous);
                        open = -1;
                    }
                    previous = band;
                    continue;
                }
                if (open >= 0) {
                    const leftSeen: boolean = !items.some((item: GridItem): boolean => covers(item, gap, previous, band));
                    const rightSeen: boolean = !items.some((item: GridItem): boolean => covers(item, gap + 1, previous, band));
                    const joined: boolean = leftSeen === rightSeen ? (!leftSeen || kind === "normal") : false;
                    if (!joined) {
                        emit(open, previous);
                        open = band;
                    }
                } else {
                    open = band;
                }
                previous = band;
            }
            if (open >= 0) {
                emit(open, previous);
            }
        }
        return result;
    }

    private junction(items: ReadonlyArray<GridItem>, cross: ReadonlyArray<Track>, crossOffsets: ReadonlyArray<number>, bands: ReadonlyArray<number>, first: number, last: number,
        gap: number, covers: (item: GridItem, gap: number, band: number, to: number) => boolean, atStart: boolean): readonly [number, number] {
        // CSS Gaps 1 §3.3: an endpoint at the content edge is a cap; at a junction it is a junction endpoint when a segment of the crossing gap
        // is present there, and a cap otherwise; the crossing gap width is the room between the two tracks.
        const position: number = bands.indexOf(atStart ? first : last);
        const other: number | undefined = bands[atStart ? position - 1 : position + 1];
        if (other === undefined) {
            return [0, 0];
        }
        const earlier: number = atStart ? other : last;
        const later: number = atStart ? first : other;
        const width: number = Math.max(0, crossOffsets[later] - (crossOffsets[earlier] + cross[earlier].base));
        const present: boolean = !items.some((item: GridItem): boolean => covers(item, gap, earlier, later)) || !items.some((item: GridItem): boolean => covers(item, gap + 1, earlier, later));
        return [present ? 2 : 1, width];
    }

    private trim(box: ElementBox, frame: number, items: ReadonlyArray<GridItem>, columns: ReadonlyArray<Track>, rows: ReadonlyArray<Track>): void {
        // CSS Box 4 §3.3.3: the margin of each item in the track next to the trimmed edge is discarded, ignoring collapsed tracks.
        for (const item of items) {
            MarginTrim.clear(item.box.style);
        }
        const wanted: number = MarginTrim.sides(box.style);
        if (wanted === 0) {
            return;
        }
        const edges: (tracks: ReadonlyArray<Track>) => readonly [number, number] = (tracks: ReadonlyArray<Track>): readonly [number, number] => {
            let first: number = -1;
            let last: number = -1;
            for (let index: number = 0; index < tracks.length; index++) {
                if (!tracks[index].collapsed) {
                    first = first < 0 ? index : first;
                    last = index;
                }
            }
            return [first, last];
        };
        const across: readonly [number, number] = edges(columns);
        const down: readonly [number, number] = edges(rows);
        const sides: ReadonlyArray<readonly [number, boolean, number]> = [[BoxSizes.BLOCK_START, true, down[0]], [BoxSizes.BLOCK_END, true, down[1]],
            [BoxSizes.INLINE_START, false, across[0]], [BoxSizes.INLINE_END, false, across[1]]];
        for (const item of items) {
            for (const side of sides) {
                const range: readonly [number, number] = side[1] ? item.rows : item.columns;
                if ((wanted & (1 << side[0])) === 0 || side[2] < 0 || range[0] > side[2] || range[1] <= side[2]) {
                    continue;
                }
                MarginTrim.mark(item.box.style, side[0], frame);
                if (item.sizes.margin !== undefined) {
                    item.sizes.margin[side[0]] = 0;
                }
            }
        }
    }

    private cut(items: ReadonlyArray<GridItem>, frame: number, result: FlexResult, room: number | undefined,
        incoming: ReadonlyArray<BreakToken | undefined> | undefined): void {
        // CSS Grid 1 §13.1: a grid container breaks between its rows and inside its items; the rows that an item spans are one line of
        // items, each of them a flow of its own.
        const rows: Array<Array<Breakable>> = [];
        let end: number = 0;
        for (const item of items.filter((each: GridItem): boolean => each.fragment !== undefined).sort((a: GridItem, b: GridItem): number => a.rows[0] - b.rows[0])) {
            if (rows.length === 0 || item.rows[0] >= end) {
                rows.push([]);
            }
            end = Math.max(end, item.rows[1]);
            rows[rows.length - 1].push(this.breakable(item, item.fragment as BoxFragment, frame, room));
        }
        const kept: Map<number, BoxFragment> = this.breaks.cut([rows], result, room, incoming);
        const areas: Array<readonly [BoxFragment, number, number]> = [];
        for (const item of items) {
            const fragment: BoxFragment | undefined = kept.get(item.key);
            if (fragment !== undefined) {
                item.fragment = fragment;
                areas.push([fragment, item.rows[0], item.columns[0]]);
            }
        }
        result.areas = areas;
    }

    private breakable(item: GridItem, fragment: BoxFragment, frame: number, room: number | undefined): Breakable {
        const before: number | undefined = this.margin(item, BoxSizes.BLOCK_START);
        const after: number | undefined = this.margin(item, BoxSizes.BLOCK_END);
        const margins: [number, number, number, number] = [before ?? 0, this.margin(item, BoxSizes.INLINE_END) ?? 0, after ?? 0, this.margin(item, BoxSizes.INLINE_START) ?? 0];
        const edges: number = this.sizes.edges(item.sizes, BoxSizes.BLOCK_START) + this.sizes.edges(item.sizes, BoxSizes.BLOCK_END);
        // CSS Grid 1 §13.2: an item with an automatic block size grows to hold its content where it breaks.
        const blockSize: number | undefined = item.sizes.blockSize === undefined ? undefined
            : this.clamped(item.sizes.blockSize, item.sizes.minBlockSize, item.sizes.maxBlockSize) + edges;
        const stretched: boolean = item.sizes.blockSize === undefined && this.stretches(item) && before !== undefined && after !== undefined;
        return {
            key: item.key, box: item.box, fragment, after: after ?? 0, stretched,
            lay: (space: number | undefined, token: BreakToken | undefined): BoxFragment => {
                const laid: BoxFragment = this.host.parallel((): BoxFragment => this.host.item(item.box, frame, item.inlineSize, blockSize, margins, false,
                    room === undefined ? undefined : space, token ?? item.chain.start(item.source, item.number)), token);
                // A box that ended at its own limit is not a box that the page broke.
                if (laid.token?.continues === true) {
                    delete laid.token;
                }
                return laid;
            }
        };
    }

    private anchored(outside: ReadonlyArray<ElementBox>, box: ElementBox, sizes: UsedSizes, lines: readonly [Lines, Lines], offsets: readonly [ReadonlyArray<number>, ReadonlyArray<number>],
        gaps: readonly [number, number], before: readonly [number, number], inlineSize: number, blockSize: number): void {
        // CSS Grid 1 §9.2: an edge of the containing block of an absolutely positioned child is the grid line its grid-placement property names, or the padding
        // edge of the container when the property is auto or names a line that the grid does not have.
        const padding: ReadonlyArray<number> = sizes.padding ?? [0, 0, 0, 0];
        const pads: readonly [number, number] = [padding[BoxSizes.INLINE_START], padding[BoxSizes.BLOCK_START]];
        const wide: number = inlineSize + padding[BoxSizes.INLINE_START] + padding[BoxSizes.INLINE_END];
        const high: number = blockSize + padding[BoxSizes.BLOCK_START] + padding[BoxSizes.BLOCK_END];
        for (const node of outside) {
            if (!OUT_OF_FLOW.has(node.placement)) {
                continue;
            }
            const style: Readonly<Record<string, CssValue>> = node.style.values;
            const edges: ReadonlyArray<readonly [Edge, Edge]> = [[this.edge(style["grid-column-start"]), this.edge(style["grid-column-end"])],
                [this.edge(style["grid-row-start"]), this.edge(style["grid-row-end"])]];
            if (edges.every((pair: readonly [Edge, Edge]): boolean => pair[0].auto && pair[1].auto)) {
                continue;
            }
            const region: Array<number> = [];
            for (let axis: number = 0; axis < 2; axis++) {
                const count: number = lines[axis].tracks.length;
                const found: Extent = this.resolveAxis(edges[axis], lines[axis], count);
                const first: number | undefined = found.start === undefined ? undefined : found.start + before[axis];
                const last: number | undefined = found.end === undefined ? undefined : found.end + before[axis];
                const known: (line: number | undefined) => boolean = (line: number | undefined): boolean => line !== undefined && line >= before[axis] && line <= count + before[axis];
                region.push(known(first) ? pads[axis] + offsets[axis][first as number] : 0);
                region.push(known(last) ? pads[axis] + Math.max(0, offsets[axis][last as number] - gaps[axis]) : (axis === 0 ? wide : high));
            }
            this.host.gridArea(node, box, [region[0], region[1], region[2], region[3]]);
        }
    }

    private flattened(items: ReadonlyArray<GridItem>, rows: boolean): Array<GridItem> {
        // CSS Grid 2 §9: the items of a subgrid take part in the track sizing of its parent as if they were items of the parent, the margin, border and
        // padding of the subgrid being added to the contribution of the items at its first and last lines.
        const result: Array<GridItem> = [];
        for (const item of items) {
            result.push(...(this.nested(item, rows) ?? [item]));
        }
        return result;
    }

    private nested(item: GridItem, rows: boolean): Array<GridItem> | undefined {
        if (!this.isGrid(item.box)) {
            return undefined;
        }
        if (this.lanesBox(item.box)) {
            return this.lanesNested(item, rows);
        }
        const values: Readonly<Record<string, CssValue>> = item.box.style.values;
        const subColumns: boolean = this.template(values["grid-template-columns"]).subgrid;
        const subRows: boolean = this.template(values["grid-template-rows"]).subgrid;
        if (!(rows ? subRows : subColumns)) {
            return undefined;
        }
        const inner: Array<GridItem> = [];
        this.collect(item.box, this.sizes.frame(item.box.style), undefined, inner, [], new FragmentChain(this.host));
        const columnCount: number = item.columns[1] - item.columns[0];
        const rowCount: number = item.rows[1] - item.rows[0];
        const areaValue: CssValue | undefined = values["grid-template-areas"];
        // CSS Grid 2 §9: a subgrid in rows only has columns of its own, sized in its content box, and its items are as wide as those columns make them.
        const own: number = Math.max(0, item.inlineSize - this.sizes.edges(item.sizes, BoxSizes.INLINE_START) - this.sizes.edges(item.sizes, BoxSizes.INLINE_END));
        const columnGap: number = this.gap(values["column-gap"], own);
        const columns: Lines = this.expand(this.template(values["grid-template-columns"]), subColumns ? undefined : own, subColumns ? 0 : columnGap,
            subColumns ? new Array<number>(columnCount).fill(0) : undefined);
        const lines: Lines = this.expand(this.template(values["grid-template-rows"]), undefined, 0, subRows ? new Array<number>(rowCount).fill(0) : undefined);
        this.fillAreas(columns, lines, areaValue, this.areas(areaValue));
        const grid: readonly [number, number, number, number] = this.placed(inner, columns, lines, values);
        if (rows && !subColumns) {
            const tracks: Array<Track> = this.build(columns, this.autoTracks(values["grid-auto-columns"]), grid[0], grid[1], inner, false);
            this.sizeColumns(tracks, this.flattened(inner, false), own, columnGap, this.keyword(values["justify-content"], "normal"), undefined, false);
            for (const member of inner) {
                this.fitInline(member, this.span(tracks, member.columns, columnGap));
            }
        }
        const edge: (side: number) => number = (side: number): number => this.sizes.edges(item.sizes, side) + (this.margin(item, side) ?? 0);
        const result: Array<GridItem> = [];
        for (const member of inner) {
            const virtual: GridItem = { ...member };
            virtual.columns = subColumns ? [item.columns[0] + member.columns[0], item.columns[0] + member.columns[1]] : [item.columns[0], item.columns[1]];
            virtual.rows = subRows ? [item.rows[0] + member.rows[0], item.rows[0] + member.rows[1]] : [item.rows[0], item.rows[1]];
            virtual.extra = item.extra;
            if (rows && !subColumns) {
                // The member is as wide as the columns of the subgrid make it, which the parent's tracks do not change.
                virtual.own = true;
            }
            const range: readonly [number, number] = rows ? member.rows : member.columns;
            const count: number = rows ? rowCount : columnCount;
            virtual.extra += (range[0] === 0 ? edge(rows ? BoxSizes.BLOCK_START : BoxSizes.INLINE_START) : 0) + (range[1] === count ? edge(rows ? BoxSizes.BLOCK_END : BoxSizes.INLINE_END) : 0);
            result.push(...(this.nested(virtual, rows) ?? [virtual]));
        }
        return result;
    }

    private lanesNested(item: GridItem, rows: boolean): Array<GridItem> | undefined {
        // CSS Grid 3 §3.4.1: the items of a grid lanes subgrid contribute to the tracks that the subgrid spans; one with an automatic grid position is
        // placed in every position it could take in them, and gets the edges of the subgrid at each end it could reach, both when it spans all.
        if (this.orientation(item.box) !== rows) {
            return undefined;
        }
        const values: Readonly<Record<string, CssValue>> = item.box.style.values;
        const template: Template = this.template(values[rows ? "grid-template-rows" : "grid-template-columns"]);
        if (!template.subgrid) {
            return undefined;
        }
        const range: readonly [number, number] = rows ? item.rows : item.columns;
        const count: number = range[1] - range[0];
        if (count <= 0) {
            return undefined;
        }
        const inner: Array<GridItem> = [];
        this.collect(item.box, this.sizes.frame(item.box.style), undefined, inner, [], new FragmentChain(this.host));
        const lines: Lines = this.expand(template, undefined, 0, new Array<number>(count).fill(0));
        const edge: (side: number) => number = (side: number): number => this.sizes.edges(item.sizes, side) + (this.margin(item, side) ?? 0);
        const result: Array<GridItem> = [];
        for (const member of inner) {
            const axis: Extent = this.resolveAxis(rows ? member.rowEdges : member.columnEdges, lines, count);
            const span: number = Math.min(Math.max(1, axis.span), count);
            const starts: Array<number> = [];
            if (axis.start !== undefined) {
                starts.push(Math.max(0, Math.min(axis.start, count - span)));
            } else {
                for (let start: number = 0; start + span <= count; start++) {
                    starts.push(start);
                }
            }
            for (const start of starts) {
                const virtual: GridItem = { ...member };
                const first: number = range[0] + start;
                const along: [number, number] = [first, first + span];
                const across: [number, number] = rows ? [item.columns[0], item.columns[1]] : [item.rows[0], item.rows[1]];
                virtual.rows = rows ? along : across;
                virtual.columns = rows ? across : along;
                virtual.span = span;
                virtual.placed = true;
                virtual.extra = item.extra + (start === 0 ? edge(rows ? BoxSizes.BLOCK_START : BoxSizes.INLINE_START) : 0)
                    + (start + span === count ? edge(rows ? BoxSizes.BLOCK_END : BoxSizes.INLINE_END) : 0);
                result.push(...(this.nested(virtual, rows) ?? [virtual]));
            }
        }
        return result;
    }

    private areasOf(items: ReadonlyArray<GridItem>): Array<readonly [BoxFragment, number, number]> {
        const result: Array<readonly [BoxFragment, number, number]> = [];
        for (const item of items) {
            if (item.fragment !== undefined) {
                result.push([item.fragment, item.rows[0], item.columns[0]]);
            }
        }
        return result;
    }

    private outsiders(outside: ReadonlyArray<ElementBox>, sizes: UsedSizes, inlineSize: number, blockSize: number, children: Array<BoxFragment>): void {
        // CSS Grid 2 §10.2: an absolutely positioned child is not an item; it stands as the sole item would in an area whose edges are the
        // padding edges of the container.
        const padding: ReadonlyArray<number> = sizes.padding ?? [0, 0, 0, 0];
        for (const node of outside) {
            if (OUT_OF_FLOW.has(node.placement)) {
                const placeholder: BoxFragment = this.host.placeholder(node);
                placeholder.inline = -padding[BoxSizes.INLINE_START];
                placeholder.block = -padding[BoxSizes.BLOCK_START];
                placeholder.inlineSize = inlineSize + padding[BoxSizes.INLINE_START] + padding[BoxSizes.INLINE_END];
                placeholder.staticBlock = blockSize + padding[BoxSizes.BLOCK_START] + padding[BoxSizes.BLOCK_END];
                children.push(placeholder);
            } else {
                children.push(this.host.emptyPlace(node, 0));
            }
        }
    }

    intrinsic(box: ElementBox, blockBasis?: number): readonly [number, number] {
        // CSS Grid 1 §12.1: the intrinsic sizes of a grid container are the sizes of its columns sized under a min-content and under a max-content constraint.
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        const frame: number = this.sizes.frame(box.style);
        const items: Array<GridItem> = [];
        const outside: Array<ElementBox> = [];
        const chain: FragmentChain = new FragmentChain(this.host);
        this.collect(box, frame, undefined, items, outside, chain);
        // CSS Regions 1 §7.2.1: the intrinsic sizes are those of the whole content, so every box that it takes is made first.
        for (; ;) {
            for (const item of items) {
                if (!chain.follows(item.source)) {
                    continue;
                }
                const edges: number = this.sizes.edges(item.sizes, BoxSizes.BLOCK_START) + this.sizes.edges(item.sizes, BoxSizes.BLOCK_END);
                const given: number | undefined = item.sizes.blockSize === undefined ? undefined
                    : this.clamped(item.sizes.blockSize, item.sizes.minBlockSize, item.sizes.maxBlockSize) + edges;
                chain.record(item.source, item.number, this.host.item(item.box, frame, this.host.intrinsic(item.box, blockBasis)[1], given, [0, 0, 0, 0], true,
                    undefined, chain.start(item.source, item.number)));
            }
            if (!chain.grow()) {
                break;
            }
            items.length = 0;
            outside.length = 0;
            this.collect(box, frame, undefined, items, outside, chain);
        }
        if (this.lanesBox(box)) {
            return this.lanesIntrinsic(box, items, blockBasis);
        }
        const columnGap: number = this.gap(values["column-gap"], 0);
        const areaValue: CssValue | undefined = values["grid-template-areas"];
        const columns: Lines = this.expand(this.template(values["grid-template-columns"]), undefined, columnGap, undefined);
        const rows: Lines = this.expand(this.template(values["grid-template-rows"]), undefined, 0, undefined);
        this.fillAreas(columns, rows, areaValue, this.areas(areaValue));
        const grid: readonly [number, number, number, number] = this.placed(items, columns, rows, values);
        const tracks: Array<Track> = this.build(columns, this.autoTracks(values["grid-auto-columns"]), grid[0], grid[1], items, false);
        const result: Array<number> = [0, 0];
        for (const mode of [MIN_CONTENT, MAX_CONTENT]) {
            const copy: Array<Track> = tracks.map((track: Track): Track => ({ ...track }));
            this.sizeColumns(copy, this.flattened(items, false), undefined, columnGap, "normal", blockBasis, false, mode);
            const live: Array<Track> = copy.filter((track: Track) => !track.collapsed);
            result[mode - 1] = live.reduce((sum: number, track: Track): number => sum + track.base, 0) + (live.length > 1 ? (live.length - 1) * columnGap : 0);
        }
        return [result[0], result[1]];
    }

    private isNormal(value: CssValue | undefined): boolean {
        return value === undefined || value.kind === "ident";
    }

    private keyword(value: CssValue | undefined, fallback: string): string {
        return value !== undefined && value.kind === "ident" ? value.lower : fallback;
    }

    private words(value: CssValue | undefined): Array<string> {
        if (value === undefined) {
            return [];
        }
        const result: Array<string> = [];
        for (const item of value.kind === "list" ? value.items : [value]) {
            if (item.kind === "ident") {
                result.push(item.lower);
            }
        }
        return result;
    }

    private gap(value: CssValue | undefined, basis: number): number {
        // CSS Box Alignment 3 §8.1: normal is zero in grid containers, and a percentage refers to the content box.
        return value === undefined || value.kind === "ident" ? 0 : Math.max(0, this.sizes.pixels(value, basis));
    }

    private collect(box: ElementBox, frame: number, inlineSize: number | undefined, items: Array<GridItem>, outside: Array<ElementBox>, chain: FragmentChain): void {
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        let index: number = 0;
        for (const node of box.children) {
            if (node.kind !== "box") {
                continue;
            }
            if (OUT_OF_FLOW.has(node.placement) || NOT_ITEMS.has(node.placement)) {
                outside.push(node);
                continue;
            }
            for (const [variant, number] of chain.boxes(node)) {
                const itemFrame: number = this.sizes.frame(variant.style);
                const orthogonal: boolean = this.sizes.isOrthogonal(frame, itemFrame);
                // A percentage height refers to the grid area, which is not known until the rows are sized.
                const own: UsedSizes = orthogonal ? this.sizes.of(variant.style, undefined, inlineSize, inlineSize) : this.sizes.of(variant.style, inlineSize);
                const style: Readonly<Record<string, CssValue>> = variant.style.values;
                const order: CssValue | undefined = style["order"];
                const justify: [string, boolean] = this.self(style["justify-self"], values["justify-items"]);
                const align: [string, boolean] = this.self(style["align-self"], values["align-items"]);
                justify[0] = this.sided(this.own(justify[0], "inline", frame, itemFrame), frame);
                align[0] = this.own(align[0], "block", frame, itemFrame);
                items.push({
                    box: variant, sizes: orthogonal ? this.sizes.contained(own, frame, itemFrame) : own, orthogonal, order: order !== undefined && order.kind === "number" ? Math.trunc(order.value) : 0,
                    index, rows: [0, 1], columns: [0, 1], rowEdges: [this.edge(style["grid-row-start"]), this.edge(style["grid-row-end"])],
                    columnEdges: [this.edge(style["grid-column-start"]), this.edge(style["grid-column-end"])], placed: false, inlineAlign: justify[0], blockAlign: align[0],
                    inlineSafe: justify[1], blockSafe: align[1], inlineSize: 0, span: 1, offset: 0, outer: 0, extra: 0,
                    chain, source: node, number, key: index + box.children.length * (number - 1)
                });
            }
            index++;
        }
        items.sort((first: GridItem, second: GridItem): number => first.order - second.order || first.index - second.index || first.number - second.number);
    }

    private own(keyword: string, axis: string, frame: number, itemFrame: number): string {
        // CSS Box Alignment 3 §4.1: self-start and self-end are the sides where the item's own writing mode starts and ends the axis.
        if (keyword !== "self-start" && keyword !== "self-end") {
            return keyword;
        }
        const forward: boolean = this.anchors.startSide(axis, frame, itemFrame) === (axis === "inline" ? BoxSizes.INLINE_START : BoxSizes.BLOCK_START);
        return (keyword === "self-start") === forward ? "start" : "end";
    }

    private sided(keyword: string, frame: number): string {
        // §4.1: left and right are physical sides of the inline axis.
        if (keyword !== "left" && keyword !== "right") {
            return keyword;
        }
        const leftIsStart: boolean = (frame & BoxSizes.VERTICAL) !== 0 || (frame & BoxSizes.INLINE_REVERSED) === 0;
        return (keyword === "left") === leftIsStart ? "start" : "end";
    }

    private resize(item: GridItem, frame: number, width: number, height: number | undefined): void {
        // CSS Grid 2 §12: the percentages of an item, its margins and padding included, refer to its grid area.
        const style: ElementBox["style"] = item.box.style;
        const own: UsedSizes = item.orthogonal ? this.sizes.of(style, height, width, width) : this.sizes.of(style, width, height);
        item.sizes = item.orthogonal ? this.sizes.contained(own, frame, this.sizes.frame(style)) : own;
    }

    private self(value: CssValue | undefined, items: CssValue | undefined): [string, boolean] {
        // CSS Box Alignment 3 §6: auto takes the items value of the container; normal behaves as stretch for a grid item that is not replaced.
        let words: Array<string> = this.words(value);
        if (words.length === 0 || words[0] === "auto") {
            words = this.words(items).filter((word: string) => word !== "legacy");
        }
        let safe: boolean = false;
        let last: boolean = false;
        let keyword: string = "normal";
        for (const word of words) {
            if (word === "safe" || word === "unsafe") {
                safe = word === "safe";
            } else if (word === "last") {
                last = true;
            } else if (word !== "first") {
                keyword = word;
            }
        }
        return [last && keyword === "baseline" ? "last-baseline" : keyword, safe];
    }

    private edge(value: CssValue | undefined): Edge {
        // CSS Grid 1 §8.3: a grid line is auto, a name, an integer with an optional name, or a span of an integer or a name.
        const edge: Edge = { auto: true, span: 0, line: 0, name: "" };
        if (value === undefined) {
            return edge;
        }
        let spanning: boolean = false;
        for (const part of value.kind === "list" ? value.items : [value]) {
            if (part.kind === "ident" && part.lower === "auto") {
                return edge;
            }
            edge.auto = false;
            if (part.kind === "ident" && part.lower === "span") {
                spanning = true;
            } else if (part.kind === "ident") {
                edge.name = part.name;
            } else if (part.kind === "number" && spanning) {
                edge.span = Math.max(1, Math.trunc(part.value));
            } else if (part.kind === "number") {
                edge.line = Math.trunc(part.value);
            }
        }
        if (spanning && edge.span === 0) {
            edge.span = 1;
        }
        return edge;
    }

    private template(value: CssValue | undefined): Template {
        const template: Template = { parts: [], subgrid: false };
        if (value === undefined || (value.kind === "ident" && (value.lower === "none" || value.lower === "masonry"))) {
            return template;
        }
        const items: ReadonlyArray<CssValue> = value.kind === "list" && value.separator === "space" ? value.items : [value];
        template.subgrid = items[0].kind === "ident" && items[0].lower === "subgrid";
        this.parts(items, template.parts);
        return template;
    }

    private parts(items: ReadonlyArray<CssValue>, out: Array<Part>): void {
        for (const item of items) {
            if (item.kind === "block") {
                out.push({ names: this.words(item.content) });
            } else if (item.kind === "function" && item.name === "repeat") {
                const first: CssValue | undefined = item.args[0];
                const rest: Array<CssValue> = [];
                for (const argument of item.args.slice(1)) {
                    rest.push(...(argument.kind === "list" && argument.separator === "space" ? argument.items : [argument]));
                }
                const part: Part = { parts: [] };
                if (first !== undefined && first.kind === "number") {
                    part.count = Math.max(1, Math.trunc(first.value));
                } else if (first !== undefined && first.kind === "ident") {
                    part.fill = first.lower;
                } else {
                    part.count = 1;
                }
                this.parts(rest, part.parts as Array<Part>);
                out.push(part);
            } else if (!(item.kind === "ident" && (item.lower === "subgrid" || item.lower === "masonry" || item.lower === "none"))) {
                out.push({ track: this.trackSize(item) });
            }
        }
    }

    private trackSize(value: CssValue): TrackSize {
        // CSS Grid 1 §7.2.3: a track size is a track breadth, minmax() of two, or fit-content() of a length or percentage.
        if (value.kind === "function" && value.name === "minmax" && value.args.length >= 2) {
            const low: TrackSize = this.breadth(value.args[0]);
            const high: TrackSize = this.breadth(value.args[1]);
            return { minKind: low.minKind === "flex" ? "auto" : low.minKind, minValue: low.minValue, maxKind: high.maxKind, maxValue: high.maxValue };
        }
        if (value.kind === "function" && value.name === "fit-content" && value.args.length > 0) {
            const limit: TrackSize = this.breadth(value.args[0]);
            const size: TrackSize = { minKind: "auto", minValue: 0, maxKind: "fit-content", maxValue: limit.maxKind === "percent" ? -limit.maxValue : limit.maxValue };
            if (limit.formula !== undefined) {
                size.formula = limit.formula;
            }
            return size;
        }
        return this.breadth(value);
    }

    private breadth(value: CssValue): TrackSize {
        if (value.kind === "ident") {
            const kind: string = INTRINSIC.has(value.lower) ? value.lower : "auto";
            return { minKind: kind, minValue: 0, maxKind: kind, maxValue: 0 };
        }
        if (value.kind === "dimension" && value.unit.toLowerCase() === "fr") {
            return { minKind: "flex", minValue: 0, maxKind: "flex", maxValue: Math.max(0, value.value) };
        }
        if (value.kind === "percentage") {
            return { minKind: "percent", minValue: value.value, maxKind: "percent", maxValue: value.value };
        }
        if (value.kind === "calc") {
            // A calculation that is still one has percentages, which refer to the size of the container.
            return { minKind: "percent", minValue: 0, maxKind: "percent", maxValue: 0, formula: value };
        }
        if (value.kind === "length") {
            const px: number = Math.max(0, value.px);
            return { minKind: "length", minValue: px, maxKind: "length", maxValue: px };
        }
        return AUTO;
    }

    private autoTracks(value: CssValue | undefined): Array<TrackSize> {
        if (value === undefined) {
            return [AUTO];
        }
        const parts: Array<Part> = [];
        this.parts(value.kind === "list" && value.separator === "space" ? value.items : [value], parts);
        const tracks: Array<TrackSize> = parts.filter((part: Part) => part.track !== undefined).map((part: Part): TrackSize => part.track as TrackSize);
        return tracks.length === 0 ? [AUTO] : tracks;
    }

    private areaRows(value: CssValue | undefined): Array<Array<string>> {
        if (value === undefined || value.kind === "ident") {
            return [];
        }
        const rows: Array<Array<string>> = [];
        for (const item of value.kind === "list" ? value.items : [value]) {
            if (item.kind === "string") {
                rows.push(item.value.trim().split(/\s+/));
            }
        }
        return rows;
    }

    private areas(value: CssValue | undefined): Map<string, readonly [number, number, number, number]> {
        // CSS Grid 1 §7.3: each named area is the rectangle of the cells that carry its name, its lines numbered from 1.
        const result: Map<string, readonly [number, number, number, number]> = new Map<string, readonly [number, number, number, number]>();
        const rows: Array<Array<string>> = this.areaRows(value);
        for (let row: number = 0; row < rows.length; row++) {
            for (let column: number = 0; column < rows[row].length; column++) {
                const name: string = rows[row][column];
                if (name === ".") {
                    continue;
                }
                const known: readonly [number, number, number, number] | undefined = result.get(name);
                result.set(name, known === undefined ? [row + 1, row + 2, column + 1, column + 2]
                    : [Math.min(known[0], row + 1), Math.max(known[1], row + 2), Math.min(known[2], column + 1), Math.max(known[3], column + 2)]);
            }
        }
        return result;
    }

    private fillAreas(columns: Lines, rows: Lines, value: CssValue | undefined, areas: ReadonlyMap<string, readonly [number, number, number, number]>): void {
        // CSS Grid 1 §7.3: the template areas make the explicit grid as large as they are, and name the lines name-start and name-end around each area.
        const table: Array<Array<string>> = this.areaRows(value);
        const wide: number = table.reduce((most: number, row: Array<string>): number => Math.max(most, row.length), 0);
        while (columns.tracks.length < wide) {
            columns.tracks.push(AUTO);
            columns.names.push([]);
        }
        while (rows.tracks.length < table.length) {
            rows.tracks.push(AUTO);
            rows.names.push([]);
        }
        for (const [name, area] of areas) {
            rows.names[area[0] - 1].push(name + "-start");
            rows.names[area[1] - 1].push(name + "-end");
            columns.names[area[2] - 1].push(name + "-start");
            columns.names[area[3] - 1].push(name + "-end");
        }
    }

    private expand(template: Template, available: number | undefined, gap: number, inherited: ReadonlyArray<number> | undefined, least?: number): Lines {
        // CSS Grid 1 §7.2.3.2: auto-fill repeats as many times as fit the available space, at least once; auto-fit then collapses the repeated
        // tracks that no item occupies. CSS Grid 2 §9: a subgrid has the tracks of its parent, and the line names that it lists.
        const lines: Lines = { tracks: [], names: [[]], fit: new Set<number>() };
        if (inherited !== undefined && template.subgrid) {
            for (const size of inherited) {
                lines.tracks.push({ minKind: "length", minValue: size, maxKind: "length", maxValue: size });
                lines.names.push([]);
            }
            let line: number = 0;
            for (const part of template.parts) {
                if (part.names !== undefined && line < lines.names.length) {
                    lines.names[line++].push(...part.names);
                }
            }
            return lines;
        }
        const repeating: Part | undefined = template.parts.find((part: Part) => part.fill !== undefined);
        let times: number = 1;
        const space: number | undefined = available ?? least;
        if (repeating !== undefined && space !== undefined) {
            let others: number = 0;
            for (const part of template.parts) {
                if (part.track !== undefined) {
                    others += this.fixedSize(part.track) + gap;
                } else if (part.parts !== undefined && part !== repeating) {
                    for (const inner of part.parts) {
                        others += (inner.track === undefined ? 0 : this.fixedSize(inner.track) + gap) * (part.count ?? 1);
                    }
                }
            }
            let width: number = 0;
            for (const inner of repeating.parts as Array<Part>) {
                width += inner.track === undefined ? 0 : this.fixedSize(inner.track) + gap;
            }
            // §7.2.3.2: within a size or a maximum size as many as do not overflow it, and for a minimum size alone as few as fill it.
            const count: number = (space - others + gap) / width;
            times = width <= 0 ? 1 : Math.max(1, available === undefined ? Math.ceil(count - TOLERANCE) : Math.floor(count + TOLERANCE));
        }
        const emit: (parts: ReadonlyArray<Part>, fit: boolean) => void = (parts: ReadonlyArray<Part>, fit: boolean): void => {
            for (const part of parts) {
                if (part.names !== undefined) {
                    lines.names[lines.names.length - 1].push(...part.names);
                } else if (part.track !== undefined) {
                    if (fit) {
                        lines.fit.add(lines.tracks.length);
                    }
                    lines.tracks.push(part.track);
                    lines.names.push([]);
                } else if (part.parts !== undefined) {
                    const count: number = part.fill !== undefined ? times : (part.count ?? 1);
                    for (let step: number = 0; step < count; step++) {
                        emit(part.parts, fit || part.fill === "auto-fit");
                    }
                }
            }
        };
        emit(template.parts, false);
        return lines;
    }

    private fixedSize(size: TrackSize): number {
        // The size that a repeated track counts for when the repeat count is found: its fixed maximum, or else its fixed minimum.
        if (size.maxKind === "length") {
            return size.maxValue;
        }
        return size.minKind === "length" ? size.minValue : 0;
    }

    private lineIndex(edge: Edge, lines: Lines, count: number, end: boolean): number | undefined {
        // CSS Grid 1 §8.3: the line that an edge names, as an index from 0; a negative integer counts from the end of the explicit grid, and the
        // implicit lines of the grid are all taken to have a name that no explicit line has.
        if (edge.auto || edge.span > 0) {
            return undefined;
        }
        if (edge.name === "") {
            return edge.line > 0 ? edge.line - 1 : count + 1 + edge.line;
        }
        // §8.3: a name alone takes the edge of the area of that name before a line of that name.
        if (edge.line === 0) {
            const area: number = lines.names.findIndex((names: Array<string>): boolean => names.includes(edge.name + (end ? "-end" : "-start")));
            if (area >= 0) {
                return area;
            }
        }
        const wanted: number = edge.line === 0 ? 1 : edge.line;
        const found: Array<number> = [];
        for (let index: number = 0; index < lines.names.length; index++) {
            if (lines.names[index].includes(edge.name)) {
                found.push(index);
            }
        }
        if (wanted > 0) {
            return wanted <= found.length ? found[wanted - 1] : count + (wanted - found.length);
        }
        return -wanted <= found.length ? found[found.length + wanted] : -(-wanted - found.length);
    }

    private spanOf(edge: Edge, lines: Lines, start: number, forward: boolean): number {
        // The span of an edge: its count, or for a named span the distance to the Nth line with that name, the lines beyond the explicit grid having it.
        if (edge.span === 0) {
            return 1;
        }
        if (edge.name === "") {
            return edge.span;
        }
        let remaining: number = edge.span;
        for (let position: number = start + (forward ? 1 : -1); position >= 0 && position < lines.names.length; position += forward ? 1 : -1) {
            if (lines.names[position].includes(edge.name)) {
                remaining--;
                if (remaining === 0) {
                    return Math.abs(position - start);
                }
            }
        }
        return (forward ? Math.max(0, lines.names.length - 1 - start) : Math.max(0, start)) + remaining;
    }

    private resolveAxis(edges: readonly [Edge, Edge], lines: Lines, count: number): Extent {
        // CSS Grid 1 §8.3.1: the start line, the end line and the span of an item in one axis; a definite line and a span give the other line.
        let start: number | undefined = this.lineIndex(edges[0], lines, count, false);
        let end: number | undefined = this.lineIndex(edges[1], lines, count, true);
        let span: number = 1;
        if (start !== undefined && end !== undefined) {
            if (end < start) {
                const swap: number = start;
                start = end;
                end = swap;
            }
            if (end === start) {
                end = start + 1;
            }
            span = end - start;
        } else if (start !== undefined) {
            span = this.spanOf(edges[1], lines, start, true);
            end = start + span;
        } else if (end !== undefined) {
            span = this.spanOf(edges[0], lines, end, false);
            start = end - span;
        } else {
            span = edges[0].span > 0 ? this.spanOf(edges[0], lines, 0, true) : (edges[1].span > 0 ? this.spanOf(edges[1], lines, 0, true) : 1);
        }
        return { start, end, span };
    }

    private placed(items: Array<GridItem>, columns: Lines, rows: Lines, values: Readonly<Record<string, CssValue>>): readonly [number, number, number, number] {
        // CSS Grid 3 §2.2 and §2.3: item-direction and item-wrap give the axis of the placement, whether it wraps, and whether the tracks
        // and the items in them are placed from the end; the items that the auto-placement put are mirrored in the axes that run reversed.
        const flow: ReadonlyArray<string> = ItemFlow.gridFlow(values, this.words(values["grid-auto-flow"]));
        const wrap: readonly [string | undefined, boolean] = ItemFlow.wrap(values);
        const automatic: Set<GridItem> = new Set<GridItem>(items.filter((item: GridItem): boolean => item.columnEdges[0].auto && item.columnEdges[1].auto
            && item.rowEdges[0].auto && item.rowEdges[1].auto));
        const grid: readonly [number, number, number, number] = this.place(items, columns, rows, flow.includes("column"), flow.includes("dense"), wrap[0] !== "nowrap");
        const direction: string | undefined = ItemFlow.direction(values);
        const byColumn: boolean = flow.includes("column");
        const along: boolean = direction !== undefined && direction.endsWith("reverse");
        for (const item of automatic) {
            const flip: (range: [number, number], low: number, high: number) => [number, number] = (range: [number, number], low: number, high: number): [number, number] =>
                [low + high - range[1], low + high - range[0]];
            if (along) {
                if (byColumn) {
                    item.rows = flip(item.rows, grid[2], grid[3]);
                } else {
                    item.columns = flip(item.columns, grid[0], grid[1]);
                }
            }
            if (wrap[1]) {
                if (byColumn) {
                    item.columns = flip(item.columns, grid[0], grid[1]);
                } else {
                    item.rows = flip(item.rows, grid[2], grid[3]);
                }
            }
        }
        return grid;
    }

    private place(items: Array<GridItem>, columns: Lines, rows: Lines, byColumn: boolean, dense: boolean, wrap: boolean = true): readonly [number, number, number, number] {
        // CSS Grid 1 §8.5: items with a definite place in both axes first, then those definite in the major axis, then the others by the auto-placement cursor.
        const occupied: Set<string> = new Set<string>();
        let minRow: number = 0;
        let minColumn: number = 0;
        let maxRow: number = rows.tracks.length;
        let maxColumn: number = columns.tracks.length;
        const key: (row: number, column: number) => string = (row: number, column: number): string => row + "," + column;
        const mark: (item: GridItem) => void = (item: GridItem): void => {
            for (let row: number = item.rows[0]; row < item.rows[1]; row++) {
                for (let column: number = item.columns[0]; column < item.columns[1]; column++) {
                    occupied.add(key(row, column));
                }
            }
            minRow = Math.min(minRow, item.rows[0]);
            minColumn = Math.min(minColumn, item.columns[0]);
            maxRow = Math.max(maxRow, item.rows[1]);
            maxColumn = Math.max(maxColumn, item.columns[1]);
            item.placed = true;
        };
        const free: (row: number, column: number, rowSpan: number, columnSpan: number) => boolean = (row: number, column: number, rowSpan: number, columnSpan: number): boolean => {
            for (let r: number = row; r < row + rowSpan; r++) {
                for (let c: number = column; c < column + columnSpan; c++) {
                    if (occupied.has(key(r, c))) {
                        return false;
                    }
                }
            }
            return true;
        };
        const extents: Map<GridItem, readonly [Extent, Extent]> = new Map<GridItem, readonly [Extent, Extent]>();
        for (const item of items) {
            const row: Extent = this.resolveAxis(item.rowEdges, rows, rows.tracks.length);
            const column: Extent = this.resolveAxis(item.columnEdges, columns, columns.tracks.length);
            extents.set(item, [row, column]);
            if (row.start !== undefined && column.start !== undefined) {
                item.rows = [row.start, row.start + row.span];
                item.columns = [column.start, column.start + column.span];
                mark(item);
            }
        }
        const majorRows: boolean = !byColumn;
        const past: Map<number, number> = new Map<number, number>();
        for (const item of items) {
            if (item.placed) {
                continue;
            }
            const pair: readonly [Extent, Extent] = extents.get(item) as readonly [Extent, Extent];
            const major: Extent = majorRows ? pair[0] : pair[1];
            const minor: Extent = majorRows ? pair[1] : pair[0];
            if (major.start === undefined) {
                continue;
            }
            // The earliest line of the minor axis that is past the items this step placed in the same row (or column) and overlaps no occupied cell.
            let at: number = dense ? 0 : (past.get(major.start) ?? 0);
            for (;;) {
                const rowAt: number = majorRows ? major.start : at;
                const columnAt: number = majorRows ? at : major.start;
                if (free(rowAt, columnAt, majorRows ? major.span : minor.span, majorRows ? minor.span : major.span)) {
                    item.rows = [rowAt, rowAt + (majorRows ? major.span : minor.span)];
                    item.columns = [columnAt, columnAt + (majorRows ? minor.span : major.span)];
                    break;
                }
                at++;
            }
            mark(item);
            past.set(major.start, majorRows ? item.columns[1] : item.rows[1]);
        }
        let minorLimit: number = majorRows ? maxColumn : maxRow;
        for (const item of items) {
            const pair: readonly [Extent, Extent] = extents.get(item) as readonly [Extent, Extent];
            minorLimit = Math.max(minorLimit, (majorRows ? pair[1] : pair[0]).span);
        }
        // CSS Grid 3 §2.3: nowrap places the items along the primary axis "forever", in implicit tracks, so the cursor never wraps.
        minorLimit = wrap ? minorLimit : Number.POSITIVE_INFINITY;
        const cursor: [number, number] = [majorRows ? minColumn : minRow, majorRows ? minRow : minColumn];
        for (const item of items) {
            if (item.placed) {
                continue;
            }
            const pair: readonly [Extent, Extent] = extents.get(item) as readonly [Extent, Extent];
            const rowSpan: number = pair[0].span;
            const columnSpan: number = pair[1].span;
            const minorSpan: number = majorRows ? columnSpan : rowSpan;
            const minorStart: number | undefined = majorRows ? pair[1].start : pair[0].start;
            if (dense) {
                cursor[1] = majorRows ? minRow : minColumn;
                cursor[0] = majorRows ? minColumn : minRow;
            }
            if (minorStart !== undefined) {
                if (cursor[0] > minorStart && !dense) {
                    cursor[1]++;
                }
                cursor[0] = minorStart;
                for (;;) {
                    const rowAt: number = majorRows ? cursor[1] : minorStart;
                    const columnAt: number = majorRows ? minorStart : cursor[1];
                    if (free(rowAt, columnAt, rowSpan, columnSpan)) {
                        break;
                    }
                    cursor[1]++;
                }
            } else {
                for (;;) {
                    if (cursor[0] + minorSpan > minorLimit) {
                        cursor[0] = majorRows ? minColumn : minRow;
                        cursor[1]++;
                        continue;
                    }
                    const rowAt: number = majorRows ? cursor[1] : cursor[0];
                    const columnAt: number = majorRows ? cursor[0] : cursor[1];
                    if (free(rowAt, columnAt, rowSpan, columnSpan)) {
                        break;
                    }
                    cursor[0]++;
                }
            }
            const rowAt: number = majorRows ? cursor[1] : cursor[0];
            const columnAt: number = majorRows ? cursor[0] : cursor[1];
            item.rows = [rowAt, rowAt + rowSpan];
            item.columns = [columnAt, columnAt + columnSpan];
            mark(item);
            cursor[0] = majorRows ? item.columns[1] : item.rows[1];
        }
        return [minColumn, maxColumn, minRow, maxRow];
    }

    private byRows(values: Readonly<Record<string, CssValue>>): boolean {
        // CSS Grid 3 §2.3: with grid-auto-flow normal, the block axis is the grid axis when grid-template-columns is none and grid-template-rows is not.
        const none: (value: CssValue | undefined) => boolean = (value: CssValue | undefined): boolean => value === undefined || (value.kind === "ident" && value.lower === "none");
        // CSS Grid 3 §2.2: an item-track of row means tracks that are rows, and column means tracks that are columns.
        const direction: string | undefined = ItemFlow.direction(values);
        if (direction !== undefined) {
            return direction.startsWith("row");
        }
        return none(values["grid-template-columns"]) && !none(values["grid-template-rows"]);
    }

    private tolerance(values: Readonly<Record<string, CssValue>>, basis: number): number {
        // CSS Grid 3 §4.2: normal is 1em in grid lanes layout, infinite never differentiates tracks, and a percentage refers to the grid-axis content box.
        const value: CssValue | undefined = values["flow-tolerance"];
        if (value === undefined || (value.kind === "ident" && value.lower === "normal")) {
            const size: CssValue | undefined = values["font-size"];
            return size === undefined ? 0 : this.sizes.pixels(size, 0);
        }
        if (value.kind === "ident" && value.lower === "infinite") {
            return INFINITE;
        }
        return Math.max(0, this.sizes.pixels(value, basis));
    }

    private laneTracks(items: Array<GridItem>, lines: Lines, auto: CssValue | undefined, byRows: boolean): Array<Track> {
        // CSS Grid 3 §3 and §3.3.1: the tracks of the grid axis are those of a grid container; an auto-placed item takes no track until it is placed, and
        // for auto-fit the tracks of the explicit items count as occupied, then as many of the others as the spans of the auto-placed items add up to.
        let lowest: number = 0;
        let highest: number = lines.tracks.length;
        let needed: number = 0;
        for (const item of items) {
            const axis: Extent = this.resolveAxis(byRows ? item.rowEdges : item.columnEdges, lines, lines.tracks.length);
            item.span = Math.max(1, axis.span);
            item.placed = axis.start !== undefined;
            const range: [number, number] = axis.start === undefined ? [0, 0] : [axis.start, axis.start + item.span];
            if (byRows) {
                item.rows = range;
                item.columns = [0, 1];
            } else {
                item.columns = range;
                item.rows = [0, 1];
            }
            lowest = Math.min(lowest, range[0]);
            highest = Math.max(highest, range[1], axis.start === undefined ? item.span : 0);
            needed += axis.start === undefined ? item.span : 0;
        }
        const tracks: Array<Track> = this.build(lines, this.autoTracks(auto), lowest, highest, items, byRows);
        for (const [index, track] of tracks.entries()) {
            const explicit: boolean = items.some((item: GridItem): boolean => {
                const range: readonly [number, number] = byRows ? item.rows : item.columns;
                return item.placed && range[0] <= index && range[1] > index;
            });
            if (!explicit && needed > 0) {
                needed--;
                track.collapsed = false;
            }
        }
        return tracks;
    }

    private at(item: GridItem, start: number, byRows: boolean): GridItem {
        const copy: GridItem = { ...item };
        if (byRows) {
            copy.rows = [start, start + item.span];
        } else {
            copy.columns = [start, start + item.span];
        }
        return copy;
    }

    private sizingItems(items: ReadonlyArray<GridItem>, count: number, byRows: boolean): Array<GridItem> {
        // CSS Grid 3 §3.4: an item that is placed contributes to the tracks it is placed in, and an item with an automatic position contributes at
        // every position that it could take.
        const result: Array<GridItem> = [];
        for (const item of items) {
            if (item.placed) {
                result.push(item);
                continue;
            }
            for (let start: number = 0; start + item.span <= count; start++) {
                result.push(this.at(item, start, byRows));
            }
        }
        return result;
    }

    private stack(items: ReadonlyArray<GridItem>, tracks: ReadonlyArray<Track>, gridGap: number, stackGap: number, tolerance: number, dense: boolean, byRows: boolean,
        reverse: boolean, measure: (item: GridItem, line: number) => number, room?: number, pushed?: Array<GridItem>, forced?: Array<string>,
        part?: (item: GridItem, top: number) => readonly [number, boolean] | undefined): void {
        // CSS Grid 3 §4.4: each track has a running position; an item with an automatic position takes the line whose tracks have the smallest maximum
        // running position, the first of those within the tie threshold that is at or after the auto-placement cursor, else the first of them.
        // §7.1: in a fragment an item that is broken or pushed closes its tracks, as a forced break before or after it does.
        const count: number = tracks.length;
        const running: Array<number> = new Array<number>(count).fill(0);
        const spaces: Array<Array<[number, number]>> = tracks.map((): Array<[number, number]> => []);
        let cursor: number = reverse ? count : 0;
        for (const item of items) {
            const span: number = Math.min(item.span, count);
            const saved: Array<number> = [...running];
            const earlier: number = cursor;
            let line: number = (byRows ? item.rows : item.columns)[0];
            if (!item.placed) {
                const maxima: Array<number> = [];
                for (let start: number = 0; start + span <= count; start++) {
                    maxima.push(tracks.slice(start, start + span).some((track: Track): boolean => track.collapsed) ? INFINITE : Math.max(...running.slice(start, start + span)));
                }
                const least: number = Math.min(...maxima);
                const possible: Array<number> = [];
                for (const [start, value] of maxima.entries()) {
                    if (Number.isFinite(least) && value <= least + tolerance + TOLERANCE) {
                        possible.push(start);
                    }
                }
                // CSS Grid 3 §2.3: item-wrap reverse resolves the ties from the end, so the cursor runs backwards.
                line = reverse ? ([...possible].reverse().find((start: number): boolean => start + span <= cursor) ?? possible[possible.length - 1] ?? 0)
                    : (possible.find((start: number): boolean => start >= cursor) ?? possible[0] ?? 0);
                cursor = reverse ? line : line + span;
            }
            const top: number = Math.max(...running.slice(line, line + span));
            let size: number = measure(item, line);
            let broke: boolean = false;
            let place: number = line;
            let offset: number = top;
            const found: readonly [number, number] | undefined = dense && !item.placed ? this.backfill(spaces, tracks, gridGap, stackGap, tolerance, size, span, line) : undefined;
            if (found === undefined && room !== undefined && pushed !== undefined) {
                const before: string | undefined = top > TOLERANCE ? this.forcedValue(item, "break-before") : undefined;
                item.outer = size;
                // A broken item keeps the lane that it is placed in here, so it has to be known before it is broken.
                if (byRows) {
                    item.rows = [line, line + span];
                } else {
                    item.columns = [line, line + span];
                }
                const placed: readonly [number, boolean] | undefined = before === undefined ? part?.(item, top) : undefined;
                if (placed === undefined) {
                    if (before !== undefined) {
                        forced?.push(before);
                    }
                    pushed.push(item);
                    for (let track: number = line; track < line + span; track++) {
                        running[track] = Math.max(running[track], room);
                    }
                    continue;
                }
                size = placed[0];
                broke = placed[1];
            }
            if (found !== undefined) {
                place = found[0];
                offset = found[1];
                running.splice(0, count, ...saved);
                cursor = earlier;
                for (let track: number = place; track < place + span; track++) {
                    const index: number = spaces[track].findIndex((space: [number, number]): boolean => space[0] <= offset + TOLERANCE && space[1] >= offset + size + stackGap - TOLERANCE);
                    const space: [number, number] = spaces[track][index];
                    const rest: Array<[number, number]> = [];
                    if (offset - space[0] > TOLERANCE) {
                        rest.push([space[0], offset]);
                    }
                    if (space[1] - (offset + size + stackGap) > TOLERANCE) {
                        rest.push([offset + size + stackGap, space[1]]);
                    }
                    spaces[track].splice(index, 1, ...rest);
                }
            } else {
                for (let track: number = line; track < line + span; track++) {
                    if (running[track] < top - TOLERANCE) {
                        spaces[track].push([running[track], top]);
                    }
                    running[track] = top + size + stackGap;
                }
            }
            if (byRows) {
                item.rows = [place, place + span];
            } else {
                item.columns = [place, place + span];
            }
            item.offset = offset;
            item.outer = size;
            const after: string | undefined = room === undefined || broke ? undefined : this.forcedValue(item, "break-after");
            if (room !== undefined && (broke || after !== undefined)) {
                if (after !== undefined) {
                    forced?.push(after);
                }
                for (let track: number = place; track < place + span; track++) {
                    running[track] = Math.max(running[track], room);
                }
            }
        }
    }

    private forcedValue(item: GridItem, name: string): string | undefined {
        const value: CssValue | undefined = item.box.style.values[name];
        return value !== undefined && value.kind === "ident" && FORCED.has(value.lower) ? value.lower : undefined;
    }

    private backfill(spaces: ReadonlyArray<ReadonlyArray<readonly [number, number]>>, tracks: ReadonlyArray<Track>, gridGap: number, stackGap: number, tolerance: number,
        size: number, span: number, line: number): readonly [number, number] | undefined {
        // CSS Grid 3 §4.4 step 4: a skipped space that the item fits in, over tracks of the same total size as those it was placed in, the highest
        // of them, and the start-most of those within the tie threshold of the highest.
        const width: number = this.span(tracks, [line, line + span], gridGap);
        const options: Array<readonly [number, number]> = [];
        for (let start: number = 0; start + span <= tracks.length; start++) {
            if (Math.abs(this.span(tracks, [start, start + span], gridGap) - width) > TOLERANCE) {
                continue;
            }
            const offsets: Array<number> = [];
            for (let track: number = start; track < start + span; track++) {
                offsets.push(...spaces[track].map((space: readonly [number, number]): number => space[0]));
            }
            for (const offset of offsets.sort((a: number, b: number): number => a - b)) {
                let fits: boolean = true;
                for (let track: number = start; track < start + span && fits; track++) {
                    fits = spaces[track].some((space: readonly [number, number]): boolean => space[0] <= offset + TOLERANCE && space[1] >= offset + size + stackGap - TOLERANCE);
                }
                if (fits) {
                    options.push([start, offset]);
                    break;
                }
            }
        }
        if (options.length === 0) {
            return undefined;
        }
        const highest: number = Math.min(...options.map((option: readonly [number, number]): number => option[1]));
        return options.find((option: readonly [number, number]): boolean => option[1] <= highest + tolerance + TOLERANCE);
    }

    private lanes(box: ElementBox, sizes: UsedSizes, inlineSize: number, blockSize: number | undefined, frame: number, items: Array<GridItem>, room: number | undefined,
        incoming: BreakToken | undefined): FlexResult {
        const from: number = incoming?.child ?? 0;
        // CSS Grid 3 §2 to §6: the tracks of the grid axis are sized first, with the auto-placed items counted in every track they could take; the items
        // are then placed and laid out one after another in the stacking axis, and the stacking range is aligned in the container.
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        const byRows: boolean = this.orientation(box);
        this.convert(items, byRows);
        const inherited: Inherited | undefined = this.inheritedTracks.get(box);
        const shared: ReadonlyArray<number> | undefined = this.template(values[byRows ? "grid-template-rows" : "grid-template-columns"]).subgrid ? inherited?.[byRows ? "rows" : "columns"] : undefined;
        const columnGap: number = shared !== undefined && !byRows && this.isNormal(values["column-gap"]) && inherited !== undefined ? inherited.columnGap : this.gap(values["column-gap"], inlineSize);
        const rowGap: number = shared !== undefined && byRows && this.isNormal(values["row-gap"]) && inherited !== undefined ? inherited.rowGap : this.gap(values["row-gap"], blockSize ?? 0);
        const gridGap: number = byRows ? rowGap : columnGap;
        const stackGap: number = byRows ? columnGap : rowGap;
        const areaValue: CssValue | undefined = values["grid-template-areas"];
        const columns: Lines = this.expand(this.template(values["grid-template-columns"]), inlineSize, columnGap, byRows ? undefined : shared);
        const rows: Lines = this.expand(this.template(values["grid-template-rows"]), blockSize, rowGap, byRows ? shared : undefined);
        this.fillAreas(columns, rows, areaValue, this.areas(areaValue));
        const tracks: Array<Track> = this.laneTracks(items, byRows ? rows : columns, byRows ? values["grid-auto-rows"] : values["grid-auto-columns"], byRows);
        const gridContent: string = this.keyword(values[byRows ? "align-content" : "justify-content"], "normal");
        if (byRows) {
            for (const item of items) {
                this.fitInline(item, inlineSize, false);
            }
            const sizing: Array<GridItem> = this.sizingItems(items, tracks.length, true);
            const flat: Array<GridItem> = this.flattened(sizing, true);
            for (const item of flat) {
                if (!sizing.includes(item)) {
                    this.fitInline(item, inlineSize, false);
                }
            }
            this.sizeRows(tracks, flat, blockSize, rowGap, gridContent, frame, shared !== undefined);
        } else {
            this.sizeColumns(tracks, this.flattened(this.sizingItems(items, tracks.length, false), false), inlineSize, columnGap, gridContent, blockSize, shared !== undefined);
        }
        const gridSize: number = byRows ? this.clamped(blockSize ?? this.extent(tracks, gridGap), sizes.minBlockSize, sizes.maxBlockSize) : inlineSize;
        const offsets: Array<number> = this.offsets(tracks, gridGap, gridSize, gridContent, values[byRows ? "align-content" : "justify-content"]);
        const measure: (item: GridItem, line: number) => number = (item: GridItem, line: number): number => {
            const area: number = this.span(tracks, [line, line + item.span], gridGap);
            const before: number | undefined = this.margin(item, BoxSizes.BLOCK_START);
            const after: number | undefined = this.margin(item, BoxSizes.BLOCK_END);
            const start: number | undefined = this.margin(item, BoxSizes.INLINE_START);
            const end: number | undefined = this.margin(item, BoxSizes.INLINE_END);
            const margins: [number, number, number, number] = [before ?? 0, end ?? 0, after ?? 0, start ?? 0];
            const edges: number = this.sizes.edges(item.sizes, BoxSizes.BLOCK_START) + this.sizes.edges(item.sizes, BoxSizes.BLOCK_END);
            let given: number | undefined;
            if (item.sizes.blockSize !== undefined) {
                given = this.clamped(item.sizes.blockSize, item.sizes.minBlockSize, item.sizes.maxBlockSize) + edges;
            } else if (byRows && (item.blockAlign === "normal" || item.blockAlign === "stretch") && before !== undefined && after !== undefined && !item.box.replaced) {
                given = this.clamped(area - before - after - edges, item.sizes.minBlockSize, item.sizes.maxBlockSize) + edges;
            }
            if (!byRows) {
                this.fitInline(item, area);
            }
            if (byRows) {
                this.passDown(this.at(item, line, true), undefined, tracks, columnGap, rowGap);
            } else {
                this.passDown(this.at(item, line, false), tracks, undefined, columnGap, rowGap);
            }
            const fragment: BoxFragment = this.host.item(item.box, frame, item.inlineSize, given, margins, false, undefined, item.chain.start(item.source, item.number));
            item.chain.record(item.source, item.number, fragment);
            item.fragment = fragment;
            return Math.max(0, byRows ? fragment.inlineSize + margins[1] + margins[3] : fragment.blockSize + margins[0] + margins[2]);
        };
        const tolerance: number = this.tolerance(values, byRows ? (blockSize ?? 0) : inlineSize);
        const dense: boolean = ItemFlow.gridFlow(values, this.words(values["grid-auto-flow"])).includes("dense");
        const reverse: boolean = ItemFlow.wrap(values)[1];
        const fragmenting: boolean = room !== undefined || incoming !== undefined;
        const leftover: Array<GridItem> = [];
        const reasons: Array<string> = [];
        const tokens: Array<BreakToken | undefined> = incoming?.items === undefined ? [] : [...incoming.items];
        let split: boolean = false;
        if (fragmenting && !byRows) {
            // CSS Grid 3 §7.1: each track is fragmented on its own; a broken item "retains its placement in the grid axis for all its
            // fragments", and a pushed one "is placed again by the next grid container fragment".
            const broken: (item: GridItem) => boolean = (item: GridItem): boolean => tokens[item.key] !== undefined && tokens[item.key]?.ended !== true;
            const pending: Array<GridItem> = [...items.filter(broken), ...items.filter((item: GridItem): boolean => tokens[item.key] === undefined)];
            for (const item of pending.filter(broken)) {
                const lane: number = tokens[item.key]?.lane ?? 0;
                item.placed = true;
                item.columns = [lane, lane + Math.min(item.span, tracks.length)];
            }
            const part: (item: GridItem, top: number) => readonly [number, boolean] | undefined = (item: GridItem, top: number): readonly [number, boolean] | undefined => {
                const whole: number = item.outer;
                const token: BreakToken | undefined = tokens[item.key];
                const before: number = token === undefined ? this.margin(item, BoxSizes.BLOCK_START) ?? 0 : 0;
                const after: number = this.margin(item, BoxSizes.BLOCK_END) ?? 0;
                const space: number = (room ?? INFINITE) - top - before;
                if (room === undefined || (token === undefined && top + whole <= room + TOLERANCE)) {
                    return [whole, false];
                }
                if (space <= TOLERANCE && top > TOLERANCE) {
                    return undefined;
                }
                const margins: [number, number, number, number] = [before, this.margin(item, BoxSizes.INLINE_END) ?? 0, after, this.margin(item, BoxSizes.INLINE_START) ?? 0];
                const edges: number = this.sizes.edges(item.sizes, BoxSizes.BLOCK_START) + this.sizes.edges(item.sizes, BoxSizes.BLOCK_END);
                const given: number | undefined = item.sizes.blockSize === undefined ? undefined
                    : this.clamped(item.sizes.blockSize, item.sizes.minBlockSize, item.sizes.maxBlockSize) + edges;
                const laid: BoxFragment = this.host.parallel((): BoxFragment => this.host.item(item.box, frame, item.inlineSize, given, margins, false, space,
                    token ?? item.chain.start(item.source, item.number)), token);
                if (laid.token?.continues === true) {
                    delete laid.token;
                }
                const overflows: boolean = this.host.overflowed(laid.token);
                const avoided: boolean = laid.token !== undefined && this.host.avoidsBreak(this.keyword(item.box.style.values["break-inside"], "auto"));
                const unwanted: boolean = overflows || avoided || (laid.token === undefined && laid.blockSize > space + TOLERANCE);
                if (unwanted && top > TOLERANCE) {
                    return undefined;
                }
                if (unwanted && incoming === undefined && this.host.restartBreak()) {
                    // The layout starts again with the break before the container, so this pass keeps the item whole.
                    return [whole, false];
                }
                item.fragment = laid;
                const size: number = before + laid.blockSize + after;
                if (laid.token === undefined) {
                    return [size, false];
                }
                split = true;
                tokens[item.key] = { ...laid.token, spent: (token?.spent ?? 0) + space, lane: item.columns[0] };
                return [size, true];
            };
            this.stack(pending, tracks, gridGap, stackGap, tolerance, dense, byRows, reverse, measure, room, leftover, reasons, part);
            items = pending.filter((item: GridItem): boolean => !leftover.includes(item));
            for (const item of items) {
                const token: BreakToken | undefined = tokens[item.key];
                // A token of this fragment counts more progress than the one that the item came with.
                if (token === undefined || token === incoming?.items?.[item.key]) {
                    tokens[item.key] = { box: item.box, consumed: 0, child: item.box.children.length, sequence: item.box.inline?.length ?? 0, ended: true };
                }
            }
        } else {
            this.stack(items, tracks, gridGap, stackGap, tolerance, dense, byRows, reverse, measure);
        }
        let first: number = INFINITE;
        let last: number = 0;
        for (const item of items) {
            first = Math.min(first, item.offset);
            last = Math.max(last, item.offset + item.outer);
        }
        first = Number.isFinite(first) ? first : 0;
        const range: number = last - first;
        const stackAvailable: number | undefined = byRows ? inlineSize : blockSize;
        const stackSize: number = fragmenting && !byRows && (leftover.length > 0 || split || incoming !== undefined) ? range
            : stackAvailable ?? this.clamped(range, sizes.minBlockSize, sizes.maxBlockSize);
        const stackValue: CssValue | undefined = values[byRows ? "justify-content" : "align-content"];
        const shift: number = this.align(this.keyword(stackValue, "normal"), stackSize - range, this.words(stackValue).includes("safe")) - first;
        const byTrack: Array<Array<GridItem>> = tracks.map((): Array<GridItem> => []);
        for (const item of [...items].sort((a: GridItem, b: GridItem): number => a.offset - b.offset)) {
            const span: readonly [number, number] = byRows ? item.rows : item.columns;
            for (let track: number = span[0]; track < span[1]; track++) {
                byTrack[track].push(item);
            }
        }
        const children: Array<BoxFragment> = [];
        for (const item of items) {
            const fragment: BoxFragment = item.fragment as BoxFragment;
            const span: readonly [number, number] = byRows ? item.rows : item.columns;
            const startMargin: number | undefined = this.margin(item, BoxSizes.INLINE_START);
            const endMargin: number | undefined = this.margin(item, BoxSizes.INLINE_END);
            const beforeMargin: number | undefined = this.margin(item, BoxSizes.BLOCK_START);
            const afterMargin: number | undefined = this.margin(item, BoxSizes.BLOCK_END);
            // CSS Grid 3 §6.4: only an item with a gap after it in its tracks, being last or before a spanning item, responds to the self-alignment.
            let limit: number = last;
            for (let track: number = span[0]; track < span[1]; track++) {
                const next: GridItem | undefined = byTrack[track].find((other: GridItem): boolean => other.offset > item.offset + TOLERANCE);
                if (next !== undefined) {
                    limit = Math.min(limit, next.offset - stackGap);
                }
            }
            const freeStack: number = limit - (item.offset + item.outer);
            const extra: number = freeStack > TOLERANCE ? this.align(byRows ? item.inlineAlign : item.blockAlign, freeStack, byRows ? item.inlineSafe : item.blockSafe) : 0;
            const area: number = this.span(tracks, span, gridGap);
            if (byRows) {
                const freeGrid: number = area - fragment.blockSize - (beforeMargin ?? 0) - (afterMargin ?? 0);
                let block: number = (beforeMargin ?? 0) + this.align(item.blockAlign, freeGrid, item.blockSafe);
                if (beforeMargin === undefined || afterMargin === undefined) {
                    block = beforeMargin === undefined ? Math.max(0, freeGrid) / (afterMargin === undefined ? 2 : 1) : beforeMargin;
                }
                fragment.block = offsets[span[0]] + block;
                fragment.inline = shift + item.offset + extra + (startMargin ?? 0);
            } else {
                const freeGrid: number = area - fragment.inlineSize - (startMargin ?? 0) - (endMargin ?? 0);
                let inline: number = (startMargin ?? 0) + this.align(item.inlineAlign, freeGrid, item.inlineSafe);
                if (startMargin === undefined || endMargin === undefined) {
                    inline = startMargin === undefined ? Math.max(0, freeGrid) / (endMargin === undefined ? 2 : 1) : startMargin;
                }
                fragment.inline = offsets[span[0]] + inline;
                fragment.block = shift + item.offset + extra + (beforeMargin ?? 0);
            }
            children.push(fragment);
        }
        const result: FlexResult = { children, extent: byRows ? gridSize : stackSize, areas: this.areasOf(items) };
        // CSS Gaps 1 §3.3: gap decorations apply to grid lanes containers; a gap between two lanes is one segment along the whole stacking range.
        const laneRules: Array<GapRule> = [];
        for (let gap: number = 0; gridGap > 0 && gap < tracks.length - 1; gap++) {
            if (!tracks[gap].collapsed && !tracks[gap + 1].collapsed) {
                laneRules.push([offsets[gap + 1] - gridGap / 2, 0, stackSize, gap, tracks.length - 1, 2, 0, 0, 0, 0]);
            }
        }
        if (laneRules.length > 0) {
            result[byRows ? "rowRules" : "rules"] = laneRules;
        }
        if (fragmenting && byRows) {
            this.cut(items, frame, result, room, incoming?.items);
            this.baselines(items.filter((item: GridItem): boolean => result.areas?.some((area: readonly [BoxFragment, number, number]): boolean => area[0] === item.fragment) === true), result);
            return result;
        }
        if (fragmenting && !byRows) {
            result.items = tokens;
        }
        if (leftover.length > 0 || split) {
            result.broken = from + 1;
            if (reasons.length > 0) {
                result.forced = reasons[0];
            }
        }
        this.baselines(items, result);
        return result;
    }

    private lanesIntrinsic(box: ElementBox, items: Array<GridItem>, blockBasis: number | undefined): readonly [number, number] {
        // CSS Grid 3 §5: in the grid axis the sizes are those of its tracks under each constraint; in the stacking axis they are the size of the
        // stacking range when the items are sized under that constraint.
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        const byRows: boolean = this.orientation(box);
        this.convert(items, byRows);
        const columnGap: number = this.gap(values["column-gap"], 0);
        const rowGap: number = this.gap(values["row-gap"], 0);
        const areaValue: CssValue | undefined = values["grid-template-areas"];
        const columns: Lines = this.expand(this.template(values["grid-template-columns"]), undefined, columnGap, undefined);
        const rows: Lines = this.expand(this.template(values["grid-template-rows"]), undefined, rowGap, undefined);
        this.fillAreas(columns, rows, areaValue, this.areas(areaValue));
        const tracks: Array<Track> = this.laneTracks(items, byRows ? rows : columns, byRows ? values["grid-auto-rows"] : values["grid-auto-columns"], byRows);
        const sizing: Array<GridItem> = byRows ? [] : this.flattened(this.sizingItems(items, tracks.length, false), false);
        const result: Array<number> = [0, 0];
        for (const mode of [MIN_CONTENT, MAX_CONTENT]) {
            if (!byRows) {
                const copy: Array<Track> = tracks.map((track: Track): Track => ({ ...track }));
                this.sizeColumns(copy, sizing, undefined, columnGap, "normal", blockBasis, false, mode);
                const live: Array<Track> = copy.filter((track: Track) => !track.collapsed);
                result[mode - 1] = live.reduce((sum: number, track: Track): number => sum + track.base, 0) + (live.length > 1 ? (live.length - 1) * columnGap : 0);
                continue;
            }
            const contributions: Map<GridItem, number> = new Map<GridItem, number>();
            for (const item of items) {
                const outer: number = this.host.intrinsic(item.box, blockBasis)[mode - 1];
                const margins: number = (this.margin(item, BoxSizes.INLINE_START) ?? 0) + (this.margin(item, BoxSizes.INLINE_END) ?? 0);
                item.inlineSize = Math.max(0, outer - margins);
                contributions.set(item, Math.max(0, outer));
            }
            const copy: Array<Track> = tracks.map((track: Track): Track => ({ ...track }));
            const flat: Array<GridItem> = this.flattened(this.sizingItems(items, copy.length, true), true);
            for (const member of flat) {
                if (!items.includes(member) && member.inlineSize === 0) {
                    const outer: number = this.host.intrinsic(member.box, blockBasis)[mode - 1];
                    member.inlineSize = Math.max(0, outer - (this.margin(member, BoxSizes.INLINE_START) ?? 0) - (this.margin(member, BoxSizes.INLINE_END) ?? 0));
                }
            }
            this.sizeRows(copy, flat, blockBasis, rowGap, "normal", this.sizes.frame(box.style), false);
            this.stack(items, copy, rowGap, columnGap, this.tolerance(values, blockBasis ?? 0), ItemFlow.gridFlow(values, this.words(values["grid-auto-flow"])).includes("dense"), true,
                ItemFlow.wrap(values)[1], (item: GridItem): number => contributions.get(item) as number);
            let first: number = INFINITE;
            let last: number = 0;
            for (const item of items) {
                first = Math.min(first, item.offset);
                last = Math.max(last, item.offset + item.outer);
            }
            result[mode - 1] = Number.isFinite(first) ? last - first : 0;
        }
        return [result[0], result[1]];
    }

    private build(lines: Lines, auto: ReadonlyArray<TrackSize>, minimum: number, maximum: number, items: Array<GridItem>, rows: boolean): Array<Track> {
        // CSS Grid 1 §7.6: the implicit tracks take the sizes of grid-auto-rows and grid-auto-columns in turn, before and after the explicit grid; the items
        // are renumbered so that the first track has the index 0.
        const explicit: number = lines.tracks.length;
        const before: number = -Math.min(minimum, 0);
        const total: number = Math.max(maximum, explicit) + before;
        const tracks: Array<Track> = [];
        for (let index: number = 0; index < total; index++) {
            const position: number = index - before;
            let size: TrackSize;
            if (position >= 0 && position < explicit) {
                size = lines.tracks[position];
            } else if (position < 0) {
                size = auto[(((-position - 1) % auto.length) + auto.length) % auto.length];
            } else {
                size = auto[(position - explicit) % auto.length];
            }
            tracks.push({ size, base: 0, limit: 0, flex: 0, collapsed: lines.fit.has(position), min: "", max: "", argument: INFINITE, growable: false });
        }
        if (before > 0) {
            for (const item of items) {
                const range: [number, number] = rows ? item.rows : item.columns;
                range[0] += before;
                range[1] += before;
            }
        }
        for (const [index, track] of tracks.entries()) {
            const range: (item: GridItem) => readonly [number, number] = (item: GridItem): readonly [number, number] => rows ? item.rows : item.columns;
            if (track.collapsed && items.some((item: GridItem) => range(item)[0] <= index && range(item)[1] > index)) {
                track.collapsed = false;
            }
        }
        return tracks;
    }

    private span(tracks: ReadonlyArray<Track>, range: readonly [number, number], gap: number): number {
        let size: number = 0;
        let counted: number = 0;
        for (let index: number = range[0]; index < range[1]; index++) {
            if (!tracks[index].collapsed) {
                size += tracks[index].base;
                counted++;
            }
        }
        return size + (counted > 1 ? (counted - 1) * gap : 0);
    }

    private margin(item: GridItem, side: number): number | undefined {
        return this.sizes.margin(item.sizes, side);
    }

    private fitInline(item: GridItem, area: number, stretching: boolean = true): void {
        // CSS Grid 1 §6.2 and CSS Box Alignment 3 §6.1: a stretched item fills its area less its margins; otherwise it has its fit-content size, as
        // an item does in the stacking axis of CSS Grid 3 §6.4, where only the items next to a gap align.
        const startMargin: number | undefined = this.margin(item, BoxSizes.INLINE_START);
        const endMargin: number | undefined = this.margin(item, BoxSizes.INLINE_END);
        const edges: number = this.sizes.edges(item.sizes, BoxSizes.INLINE_START) + this.sizes.edges(item.sizes, BoxSizes.INLINE_END);
        const margins: number = (startMargin ?? 0) + (endMargin ?? 0);
        let size: number;
        const keyword: string = item.sizes.keywords === undefined ? "" : item.sizes.keywords[BoxSizes.PREFERRED_INLINE];
        if (item.sizes.inlineSize !== undefined) {
            size = item.sizes.inlineSize + edges;
        } else if (stretching && (keyword === "" || keyword === "stretch") && (item.inlineAlign === "stretch" || (item.inlineAlign === "normal" && item.sizes.ratio === undefined && !item.box.replaced))
            && startMargin !== undefined && endMargin !== undefined) {
            size = area - margins;
        } else if (keyword === "min-content" || keyword === "max-content") {
            size = this.host.intrinsic(item.box)[keyword === "min-content" ? 0 : 1] - margins;
        } else {
            const content: readonly [number, number] = this.host.intrinsic(item.box);
            size = Math.min(Math.max(content[0] - margins, area - margins), content[1] - margins);
        }
        item.inlineSize = Math.max(0, this.clamped(size - edges, item.sizes.minInlineSize, item.sizes.maxInlineSize) + edges);
    }

    private sizeColumns(tracks: Array<Track>, items: ReadonlyArray<GridItem>, available: number | undefined, gap: number, content: string, blockSize: number | undefined,
        fixed: boolean, constraint?: number, heights?: ReadonlyMap<GridItem, number>): void {
        for (const track of tracks) {
            this.tracking.initialize(track, available);
        }
        if (fixed) {
            return;
        }
        const measure: (item: GridItem, kind: number) => number = (item: GridItem, kind: number): number =>
            this.host.intrinsic(item.box, heights?.get(item) ?? blockSize)[kind - 1] + item.extra;
        const space: TrackSpace = { gap, stretch: content === "normal" || content === "stretch" };
        if (available !== undefined) {
            space.available = available;
        }
        if (constraint !== undefined) {
            space.constraint = constraint;
        }
        this.tracking.size(tracks, items, {
            range: (item: GridItem): readonly [number, number] => item.columns,
            minimum: (item: GridItem, spanned: ReadonlyArray<Track>): number => this.minimum(item, false, measure(item, MIN_CONTENT) - item.extra, spanned, gap) + item.extra,
            content: measure
        }, space);
    }

    private minimum(item: GridItem, rows: boolean, content: number, spanned: ReadonlyArray<Track>, gap: number): number {
        // CSS Grid 2 §12.5 and §6.6: the outer size with the used minimum size as the preferred one, unless the preferred size is definite; the
        // automatic minimum is the content size only over an auto minimum, and not over several tracks of which one is flexible.
        const own: UsedSizes = this.sizes.of(item.box.style);
        if ((rows !== item.orthogonal ? own.blockSize : own.inlineSize) !== undefined) {
            return content;
        }
        const first: number = rows ? BoxSizes.BLOCK_START : BoxSizes.INLINE_START;
        const last: number = rows ? BoxSizes.BLOCK_END : BoxSizes.INLINE_END;
        const margins: number = (this.margin(item, first) ?? 0) + (this.margin(item, last) ?? 0);
        const around: number = this.sizes.edges(item.sizes, first) + this.sizes.edges(item.sizes, last) + margins;
        // Sizing 3 §5.2.1: a cyclic percentage in a minimum or a maximum does not count while the tracks are sized.
        const block: boolean = rows !== item.orthogonal;
        const minimum: number | undefined = block ? own.minBlockSize : own.minInlineSize;
        if (minimum !== undefined) {
            return minimum + around;
        }
        const horizontal: boolean = (this.sizes.frame(item.box.style) & BoxSizes.VERTICAL) === 0;
        const overflow: CssValue | undefined = item.box.style.values[rows === horizontal ? "overflow-y" : "overflow-x"];
        const scrolls: boolean = overflow !== undefined && overflow.kind === "ident" && SCROLLING.has(overflow.lower);
        const automatic: boolean = spanned.some((track: Track): boolean => track.min === "auto")
            && !(spanned.length > 1 && spanned.some((track: Track): boolean => track.flex > 0));
        if (scrolls || !automatic) {
            return around;
        }
        let size: number = content;
        if (spanned.every((track: Track): boolean => track.max === "fixed")) {
            size = Math.min(size, Math.max(around, spanned.reduce((sum: number, track: Track): number => sum + track.limit, (spanned.length - 1) * gap)));
        }
        const maximum: number | undefined = block ? own.maxBlockSize : own.maxInlineSize;
        return maximum === undefined ? size : Math.min(size, maximum + around);
    }

    private sizeRows(tracks: Array<Track>, items: ReadonlyArray<GridItem>, available: number | undefined, gap: number, content: string, frame: number, fixed: boolean,
        bounds?: UsedSizes): void {
        // CSS Grid 2 §12.3: the rows are sized once the columns are, the contribution of an item being its height at the width of its area.
        for (const track of tracks) {
            this.tracking.initialize(track, available);
        }
        if (fixed) {
            return;
        }
        const shims: Map<GridItem, number> = this.shims(items, frame);
        const height: (item: GridItem) => number = (item: GridItem): number => {
            const laid: BoxFragment = this.probed(item, frame);
            return laid.blockSize + (this.margin(item, BoxSizes.BLOCK_START) ?? 0) + (this.margin(item, BoxSizes.BLOCK_END) ?? 0);
        };
        const space: TrackSpace = { gap, stretch: content === "normal" || content === "stretch" };
        if (available !== undefined) {
            space.available = available;
        } else if (bounds !== undefined) {
            if (bounds.minBlockSize !== undefined) {
                space.minimum = bounds.minBlockSize;
            }
            if (bounds.maxBlockSize !== undefined) {
                space.maximum = bounds.maxBlockSize;
            }
        }
        const measure: (item: GridItem) => number = (item: GridItem): number => height(item) + (shims.get(item) ?? 0) + item.extra;
        this.tracking.size(tracks, items, {
            range: (item: GridItem): readonly [number, number] => item.rows,
            minimum: (item: GridItem, spanned: ReadonlyArray<Track>): number => this.minimum(item, true, measure(item) - item.extra, spanned, gap) + item.extra,
            content: measure
        }, space);
    }

    private probed(item: GridItem, frame: number): BoxFragment {
        const edges: number = this.sizes.edges(item.sizes, BoxSizes.BLOCK_START) + this.sizes.edges(item.sizes, BoxSizes.BLOCK_END);
        const size: number | undefined = item.sizes.blockSize ?? this.proportional(item);
        const given: number | undefined = size === undefined ? undefined : this.clamped(size, item.sizes.minBlockSize, item.sizes.maxBlockSize) + edges;
        return this.host.item(item.box, frame, item.inlineSize, given, [0, 0, 0, 0], true, undefined, item.chain.start(item.source, item.number));
    }

    private proportional(item: GridItem): number | undefined {
        // CSS Sizing 4 §4.1: an automatic block size follows the inline size through the preferred aspect ratio.
        if (item.sizes.ratio === undefined || item.box.replaced || item.blockAlign === "stretch") {
            return undefined;
        }
        const edges: number = this.sizes.edges(item.sizes, BoxSizes.INLINE_START) + this.sizes.edges(item.sizes, BoxSizes.INLINE_END);
        return this.sizes.transferred(item.sizes, Math.max(0, item.inlineSize - edges), false);
    }

    private stretches(item: GridItem): boolean {
        // CSS Grid 2 §6.2: normal stretches the automatic block size of a box that has no preferred aspect ratio.
        return (item.blockAlign === "stretch" || (item.blockAlign === "normal" && item.sizes.ratio === undefined && !item.box.replaced))
            && (item.sizes.keywords === undefined || item.sizes.keywords[BoxSizes.PREFERRED_BLOCK] === "" || item.sizes.keywords[BoxSizes.PREFERRED_BLOCK] === "stretch");
    }

    private shims(items: ReadonlyArray<GridItem>, frame: number): Map<GridItem, number> {
        // CSS Grid 2 §12.5: the items that share a baseline are given the room that aligning them takes.
        const distances: Map<GridItem, readonly [string, number]> = new Map<GridItem, readonly [string, number]>();
        const most: Map<string, number> = new Map<string, number>();
        for (const item of items) {
            const last: boolean = item.blockAlign === "last-baseline";
            if (!last && item.blockAlign !== "baseline" && item.blockAlign !== "first-baseline") {
                continue;
            }
            const laid: BoxFragment = this.probed(item, frame);
            const distance: number = last ? laid.blockSize - (laid.baseline ?? laid.blockSize) + (this.margin(item, BoxSizes.BLOCK_END) ?? 0)
                : (this.margin(item, BoxSizes.BLOCK_START) ?? 0) + (laid.firstBaseline ?? laid.blockSize);
            const group: string = last ? "last " + item.rows[1] : "first " + item.rows[0];
            distances.set(item, [group, distance]);
            most.set(group, Math.max(most.get(group) ?? 0, distance));
        }
        const result: Map<GridItem, number> = new Map<GridItem, number>();
        for (const [item, [group, distance]] of distances) {
            result.set(item, (most.get(group) as number) - distance);
        }
        return result;
    }

    private offsets(tracks: ReadonlyArray<Track>, gap: number, available: number, content: string, value: CssValue | undefined): Array<number> {
        // CSS Grid 1 §10.5 and CSS Box Alignment 3 §5.1: the tracks are packed by justify-content or align-content in the space that the container has.
        const live: Array<Track> = tracks.filter((track: Track) => !track.collapsed);
        const free: number = available - live.reduce((sum: number, track: Track): number => sum + track.base, 0) - (live.length > 1 ? (live.length - 1) * gap : 0);
        const safe: boolean = this.words(value).includes("safe");
        const kind: string = content === "normal" || content === "stretch" ? "start" : content;
        let lead: number = 0;
        let between: number = 0;
        if (!(free < 0 && (safe || kind.startsWith("space-")))) {
            switch (kind) {
                case "end":
                case "flex-end":
                case "right":
                    lead = free;
                    break;
                case "center":
                    lead = free / 2;
                    break;
                case "space-between":
                    between = live.length > 1 ? free / (live.length - 1) : 0;
                    break;
                case "space-around":
                    lead = free / live.length / 2;
                    between = free / live.length;
                    break;
                case "space-evenly":
                    lead = free / (live.length + 1);
                    between = lead;
                    break;
                default:
                    break;
            }
        }
        const result: Array<number> = [];
        let cursor: number = lead;
        for (const track of tracks) {
            result.push(cursor);
            cursor += track.collapsed ? 0 : track.base + gap + between;
        }
        result.push(cursor);
        return result;
    }

    private extent(tracks: ReadonlyArray<Track>, gap: number): number {
        const live: Array<Track> = tracks.filter((track: Track) => !track.collapsed);
        return live.reduce((sum: number, track: Track): number => sum + track.base, 0) + (live.length > 1 ? (live.length - 1) * gap : 0);
    }

    private position(items: Array<GridItem>, columns: ReadonlyArray<Track>, rows: ReadonlyArray<Track>, columnOffsets: ReadonlyArray<number>, rowOffsets: ReadonlyArray<number>,
        columnGap: number, rowGap: number, frame: number, out: Array<BoxFragment>): void {
        // CSS Grid 1 §10.6: an item is aligned in its grid area, its auto margins taking the free space first; the items that share a first baseline in a
        // row are put on it.
        for (const item of items) {
            this.resize(item, frame, this.span(columns, item.columns, columnGap), this.span(rows, item.rows, rowGap));
        }
        const shims: Map<GridItem, number> = this.shims(items, frame);
        for (const item of items) {
            const width: number = this.span(columns, item.columns, columnGap);
            const height: number = this.span(rows, item.rows, rowGap);
            const startMargin: number | undefined = this.margin(item, BoxSizes.INLINE_START);
            const endMargin: number | undefined = this.margin(item, BoxSizes.INLINE_END);
            const beforeMargin: number | undefined = this.margin(item, BoxSizes.BLOCK_START);
            const afterMargin: number | undefined = this.margin(item, BoxSizes.BLOCK_END);
            const edges: number = this.sizes.edges(item.sizes, BoxSizes.BLOCK_START) + this.sizes.edges(item.sizes, BoxSizes.BLOCK_END);
            let blockSize: number | undefined;
            if (item.sizes.blockSize !== undefined) {
                blockSize = this.clamped(item.sizes.blockSize, item.sizes.minBlockSize, item.sizes.maxBlockSize) + edges;
            } else if (this.stretches(item) && beforeMargin !== undefined && afterMargin !== undefined) {
                blockSize = this.clamped(height - beforeMargin - afterMargin - edges, item.sizes.minBlockSize, item.sizes.maxBlockSize) + edges;
            } else {
                const proportional: number | undefined = this.proportional(item);
                if (proportional !== undefined) {
                    blockSize = this.clamped(proportional, item.sizes.minBlockSize, item.sizes.maxBlockSize) + edges;
                }
            }
            this.passDown(item, columns, rows, columnGap, rowGap);
            const margins: [number, number, number, number] = [beforeMargin ?? 0, endMargin ?? 0, afterMargin ?? 0, startMargin ?? 0];
            const fragment: BoxFragment = this.host.item(item.box, frame, item.inlineSize, blockSize, margins, false, undefined, item.chain.start(item.source, item.number));
            item.chain.record(item.source, item.number, fragment);
            const freeInline: number = width - fragment.inlineSize - (startMargin ?? 0) - (endMargin ?? 0);
            const freeBlock: number = height - fragment.blockSize - (beforeMargin ?? 0) - (afterMargin ?? 0);
            let inline: number = (startMargin ?? 0) + this.align(item.inlineAlign, freeInline, item.inlineSafe);
            let block: number = (beforeMargin ?? 0) + this.align(item.blockAlign, freeBlock, item.blockSafe);
            if (startMargin === undefined || endMargin === undefined) {
                inline = startMargin === undefined ? Math.max(0, freeInline) / (endMargin === undefined ? 2 : 1) : startMargin;
            }
            if (beforeMargin === undefined || afterMargin === undefined) {
                block = beforeMargin === undefined ? Math.max(0, freeBlock) / (afterMargin === undefined ? 2 : 1) : beforeMargin;
            }
            const shim: number | undefined = shims.get(item);
            if (shim !== undefined) {
                block = item.blockAlign === "last-baseline" ? freeBlock - shim + (beforeMargin ?? 0) : (beforeMargin ?? 0) + shim;
            }
            fragment.inline = columnOffsets[item.columns[0]] + inline;
            fragment.block = rowOffsets[item.rows[0]] + block;
            item.fragment = fragment;
            out.push(fragment);
        }
    }

    private passDown(item: GridItem, columns: ReadonlyArray<Track> | undefined, rows: ReadonlyArray<Track> | undefined, columnGap: number, rowGap: number): void {
        // CSS Grid 2 §9: an item that is a grid container with subgrid for an axis takes the sizes of the tracks that it spans, its own edges coming out of
        // the first and the last of them; the rows are known only once they are sized, so before that the columns alone are passed down.
        if (!this.isGrid(item.box)) {
            return;
        }
        const values: Readonly<Record<string, CssValue>> = item.box.style.values;
        const subColumns: boolean = this.template(values["grid-template-columns"]).subgrid;
        const subRows: boolean = this.template(values["grid-template-rows"]).subgrid;
        if (!subColumns && !subRows) {
            return;
        }
        const inner: (tracks: ReadonlyArray<Track>, range: readonly [number, number], first: number, last: number) => Array<number> =
            (tracks: ReadonlyArray<Track>, range: readonly [number, number], first: number, last: number): Array<number> => {
                const sizes: Array<number> = tracks.slice(range[0], range[1]).filter((track: Track) => !track.collapsed).map((track: Track): number => track.base);
                if (sizes.length > 0) {
                    sizes[0] = Math.max(0, sizes[0] - first);
                    sizes[sizes.length - 1] = Math.max(0, sizes[sizes.length - 1] - last);
                }
                return sizes;
            };
        const inlineEdge: (side: number) => number = (side: number): number => this.sizes.edges(item.sizes, side) + (this.margin(item, side) ?? 0);
        const record: Inherited = { columnGap, rowGap };
        if (subColumns && columns !== undefined) {
            record.columns = inner(columns, item.columns, inlineEdge(BoxSizes.INLINE_START), inlineEdge(BoxSizes.INLINE_END));
        }
        if (subRows && rows !== undefined) {
            record.rows = inner(rows, item.rows, inlineEdge(BoxSizes.BLOCK_START), inlineEdge(BoxSizes.BLOCK_END));
        }
        this.inheritedTracks.set(item.box, record);
    }

    private align(keyword: string, free: number, safe: boolean): number {
        // CSS Box Alignment 3 §6: start, end and center place the margin box in its area; safe alignment does not let it overflow at the start.
        if (safe && free < 0) {
            return 0;
        }
        switch (keyword) {
            case "end":
            case "flex-end":
            case "self-end":
            case "last-baseline":
                return free;
            case "center":
                return free / 2;
            default:
                return 0;
        }
    }

    private baselines(items: ReadonlyArray<GridItem>, result: FlexResult): void {
        // CSS Grid 1 §10.7: the first baseline of the container comes from the first row's first item, and the last one from the last row's last item.
        const fragments: Array<BoxFragment> = [];
        for (const item of items) {
            if (item.fragment !== undefined) {
                fragments.push(item.fragment);
            }
        }
        if (fragments.length === 0) {
            return;
        }
        const first: BoxFragment = fragments.reduce((best: BoxFragment, fragment: BoxFragment): BoxFragment => fragment.block < best.block - TOLERANCE ? fragment : best);
        const last: BoxFragment = fragments.reduce((best: BoxFragment, fragment: BoxFragment): BoxFragment => fragment.block > best.block + TOLERANCE ? fragment : best);
        result.firstBaseline = first.block + (first.firstBaseline ?? first.blockSize);
        result.baseline = last.block + (last.baseline ?? last.blockSize);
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
