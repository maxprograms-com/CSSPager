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
import { BoxBuilder } from "../pdf/BoxBuilder.js";
import type { BoxNode, ElementBox, Placement } from "../pdf/BoxTree.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import type { DisplayType } from "../pdf/DisplayTypes.js";
import type { BlockLayout, Crossing } from "./BlockLayout.js";
import type { UsedSizes } from "./BoxSizes.js";
import { BoxSizes } from "./BoxSizes.js";
import type { AlignedLine } from "./CharacterAlignment.js";
import { CharacterAlignment } from "./CharacterAlignment.js";
import { ContentAlignment } from "./ContentAlignment.js";
import type { BoxFragment, BreakToken, CollapsedBorders, EdgeSource, LineFragment, ObjectArea, Sides } from "./Fragment.js";
import { FragmentChain } from "./FragmentChain.js";

interface Slot {
    cell: ElementBox;
    row: number;
    column: number;
    source: ElementBox;
    number: number;
}

interface Grid {
    table: ElementBox;
    rows: Array<ElementBox>;
    cells: Array<Array<Slot>>;
    count: number;
    declared: number;
    header: number;
    footer: number;
    groups?: Map<ElementBox, ElementBox>;
    columns?: Map<number, ElementBox>;
    columnGroups?: Map<number, ElementBox>;
    edges?: Map<number, EdgeSource>;
    resolved?: Uint8Array;
    hidden?: Uint8Array;
    shifts?: Map<Slot, number>;
}

const SIDES: number = 4;
const CELL_ORIGIN: number = 6;
const ROW_ORIGIN: number = 5;
const ROW_GROUP_ORIGIN: number = 4;
const COLUMN_ORIGIN: number = 3;
const COLUMN_GROUP_ORIGIN: number = 2;
const TABLE_ORIGIN: number = 1;
const STYLE_RANKS: ReadonlyArray<string> = ["inset", "groove", "outset", "ridge", "dotted", "dashed", "solid", "double"];
const ROW_GROUPS: ReadonlySet<string> = new Set<string>(["table-row-group", "table-header-group", "table-footer-group"]);
const UNFRAGMENTED: readonly [number, number, boolean] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, false];
const TOLERANCE: number = 0.001;
const MISSING_CELL: DisplayType = { internal: "table-cell", outer: "block", inner: "flow-root", listItem: false };
const HIDDEN: ReadonlySet<string> = new Set<string>(["hidden", "collapse", "force-hidden"]);
const OUT_OF_FLOW: ReadonlySet<Placement> = new Set<Placement>(["absolute", "fixed", "running"]);

export class TableLayout {

    private readonly host: BlockLayout;
    private readonly sizes: BoxSizes;
    private readonly grids: WeakMap<ElementBox, Grid> = new WeakMap<ElementBox, Grid>();
    private readonly chains: WeakMap<ElementBox, FragmentChain> = new WeakMap<ElementBox, FragmentChain>();
    private readonly alignment: ContentAlignment = new ContentAlignment();
    private readonly characters: CharacterAlignment = new CharacterAlignment();
    private gridWidth?: number;
    private measured?: readonly [ElementBox, readonly [Float64Array, Float64Array], number | undefined];
    private constraints?: readonly [ElementBox, Uint8Array, Uint8Array, Float64Array, Uint8Array];

    constructor(host: BlockLayout, sizes: BoxSizes) {
        this.host = host;
        this.sizes = sizes;
    }

    forget(): void {
        delete this.measured;
        delete this.constraints;
    }

    isGrid(box: ElementBox): boolean {
        return box.display.inner === "table" && box.display.internal === undefined && box.display.box === undefined;
    }

    isRowGroup(box: ElementBox): boolean {
        return box.display.internal !== undefined && ROW_GROUPS.has(box.display.internal);
    }

    edgeItem(box: ElementBox, first: boolean): ElementBox | undefined {
        // CSS Fragmentation 4 §3.1.1: the first and the last row, in the order they are laid out, are at the edges of the
        // table and of their row group.
        if (this.isGrid(box)) {
            const grid: Grid = this.structure(box);
            const row: ElementBox | undefined = grid.rows[first ? 0 : grid.rows.length - 1];
            return row === undefined ? undefined : grid.groups?.get(row) ?? row;
        }
        const rows: Array<ElementBox> = box.children.filter((node: BoxNode): node is ElementBox => node.kind === "box" && node.placement === "in-flow"
            && node.display.internal === "table-row");
        return rows[first ? 0 : rows.length - 1];
    }

    isWrapper(box: ElementBox): boolean {
        return box.element === undefined && box.display.inner === "flow-root" && box.children.some((child: BoxNode) => child.kind === "box" && this.isGrid(child));
    }

    rowBox(box: ElementBox, index: number): ElementBox | undefined {
        return this.structure(box).rows[index];
    }

    wrapperSize(wrapper: ElementBox, available: number): number {
        // CSS 2 §17.5.2: "The width of the table wrapper box is the border-edge width of the table box inside it", and a
        // caption is at least as wide as its minimum content.
        let size: number = 0;
        for (const child of wrapper.children) {
            if (child.kind !== "box" || child.placement !== "in-flow") {
                continue;
            }
            if (!this.isGrid(child)) {
                size = Math.max(size, this.host.intrinsic(child)[0]);
                continue;
            }
            const content: readonly [number, number] = this.intrinsic(child);
            const sizes: UsedSizes = this.sizes.of(child.style, available);
            const grid: Grid = this.structure(child);
            const edges: number = this.tableEdges(child, grid, sizes, BoxSizes.INLINE_START) + this.tableEdges(child, grid, sizes, BoxSizes.INLINE_END);
            this.gridWidth = Math.max(content[0], this.preferred(sizes, content, edges, available) ?? this.automatic(sizes, content, edges, available));
            size = Math.max(size, this.gridWidth);
        }
        return size;
    }

    intrinsic(box: ElementBox): readonly [number, number] {
        const grid: Grid = this.structure(box);
        const sizes: UsedSizes = this.sizes.of(box.style);
        const tracks: readonly [Float64Array, Float64Array] = this.tracks(box, grid);
        const collapse: boolean = this.collapses(box);
        if (this.chained(box, grid, (slot: Slot): number => tracks[1][slot.column], collapse)) {
            return this.intrinsic(box);
        }
        const edges: number = this.tableEdges(box, grid, sizes, BoxSizes.INLINE_START) + this.tableEdges(box, grid, sizes, BoxSizes.INLINE_END);
        const live: number = this.liveColumns(grid);
        const outer: number = edges + this.spacing(box)[0] * (live === 0 ? 0 : live + 1);
        let minimum: number = outer;
        let maximum: number = outer;
        for (let column: number = 0; column < grid.count; column++) {
            minimum += tracks[0][column];
            maximum += tracks[1][column];
        }
        // CSS 2 §17.6.1: the width of the table box holds the border spacing at its two ends, so only its edges are added.
        const given: number | undefined = this.preferred(sizes, [minimum, maximum], edges);
        return given === undefined ? [minimum, maximum] : [Math.max(minimum, given), Math.max(minimum, given)];
    }

    private preferred(sizes: UsedSizes, content: readonly [number, number], edges: number, available?: number): number | undefined {
        // CSS Sizing 3 §3.2 and CSS Sizing 4 §4.2: the border-box inline size that the table box asks for, with the sizing
        // keywords and, when only the block size is given, the size that the preferred aspect ratio gives.
        const keyword: string = sizes.keywords === undefined ? "" : sizes.keywords[BoxSizes.PREFERRED_INLINE];
        let size: number | undefined = sizes.inlineSize === undefined ? undefined : sizes.inlineSize + edges;
        if (keyword === "min-content" || keyword === "max-content") {
            size = keyword === "min-content" ? content[0] : content[1];
        } else if (keyword === BoxSizes.FIT_FUNCTION && sizes.fits !== undefined) {
            size = Math.min(Math.max(content[0], sizes.fits[BoxSizes.PREFERRED_INLINE] + edges), content[1]);
        } else if ((keyword === "stretch" || keyword === "contain") && available !== undefined) {
            size = available;
        } else if (size === undefined && keyword === "" && sizes.ratio !== undefined && sizes.blockSize !== undefined) {
            size = this.sizes.transferred(sizes, sizes.blockSize, true) + edges;
        }
        return size === undefined || sizes.inlineSize !== undefined ? size : this.sizes.adjusted(sizes, BoxSizes.PREFERRED_INLINE, size - edges) + edges;
    }

    private automatic(sizes: UsedSizes, content: readonly [number, number], edges: number, available: number): number {
        // CSS 2 §17.5.2.2: an auto width is the available width held between the minimum and the maximum of the columns.
        return this.sizes.adjusted(sizes, BoxSizes.PREFERRED_INLINE, Math.min(Math.max(content[0], available), content[1]) - edges) + edges;
    }

    layout(box: ElementBox, containerInline: number, containerBlock?: number, space?: number, incoming?: BreakToken, origin: number = 0): BoxFragment {
        const grid: Grid = this.structure(box);
        const sizes: UsedSizes = this.sizes.of(box.style, containerInline, containerBlock);
        const collapse: boolean = this.collapses(box);
        const spacing: readonly [number, number] = this.spacing(box);
        const border: [number, number, number, number] = [0, 0, 0, 0];
        const padding: [number, number, number, number] = [0, 0, 0, 0];
        for (let side: number = 0; side < SIDES; side++) {
            // CSS 2 §17.6.2: in the collapsing model the table has no padding, and half of its outer border is its own.
            border[side] = collapse ? this.outerBorder(box, grid, side) / 2 : (sizes.border === undefined ? 0 : sizes.border[side]);
            padding[side] = collapse || sizes.padding === undefined ? 0 : sizes.padding[side];
        }
        const inlineEdges: number = border[BoxSizes.INLINE_START] + padding[BoxSizes.INLINE_START] + padding[BoxSizes.INLINE_END] + border[BoxSizes.INLINE_END];
        const live: number = this.liveColumns(grid);
        const gaps: number = spacing[0] * (live === 0 ? 0 : live + 1);
        const tracks: readonly [Float64Array, Float64Array] = this.tracks(box, grid);
        const content: [number, number] = [inlineEdges + gaps, inlineEdges + gaps];
        for (let column: number = 0; column < grid.count; column++) {
            content[0] += tracks[0][column];
            content[1] += tracks[1][column];
        }
        const given: number | undefined = this.preferred(sizes, content, inlineEdges, containerInline);
        const wrapped: number | undefined = this.gridWidth;
        let outer: number = wrapped ?? Math.max(content[0], given ?? this.automatic(sizes, content, inlineEdges, containerInline));
        delete this.gridWidth;
        const widths: Float64Array = this.isFixed(box) ?this.fixedWidths(box, grid, outer - inlineEdges - gaps) : this.distributed(box, tracks, outer - inlineEdges - gaps);
        // CSS Line Grid 1 §3.2: "The resulting table must not exceed its original measure if it had a non-auto measure", and with an auto one
        // it must not overflow its containing block any more than without box-snap.
        outer += this.snapColumns(box, grid, widths, border[BoxSizes.INLINE_START] + padding[BoxSizes.INLINE_START] + spacing[0], spacing[0],
            given === undefined, outer);
        const offsets: Float64Array = new Float64Array(grid.count + 1);
        const collapsedColumns: Uint8Array = this.hiddenColumns(grid);
        for (let column: number = 0; column < grid.count; column++) {
            offsets[column + 1] = offsets[column] + widths[column] + (collapsedColumns[column] === 1 ? 0 : spacing[0]);
        }
        const rowsInline: number = live === 0 ? 0 : offsets[grid.count] - spacing[0];
        if (this.chained(box, grid, (slot: Slot): number => offsets[slot.column + 1] - offsets[slot.column] - spacing[0], collapse)) {
            // The new cells are new columns, so the widths are found again.
            if (wrapped !== undefined) {
                this.gridWidth = wrapped;
            }
            return this.layout(box, containerInline, containerBlock, space, incoming, origin);
        }
        this.aligned(grid, offsets, spacing[0]);
        const fragmenting: boolean = space !== undefined && this.host.isFragmenting();
        const room: number = space ?? Number.POSITIVE_INFINITY;
        const page: readonly [number, number, boolean] = fragmenting ? this.host.fragmentainer() : UNFRAGMENTED;
        const firstRow: number = incoming?.child ?? 0;
        const laid: Array<BoxFragment | undefined> = [];
        const whole: (index: number) => BoxFragment = (index: number): BoxFragment => {
            const fragment: BoxFragment = laid[index] ?? this.row(grid, index, offsets, rowsInline, collapse, spacing[0]);
            laid[index] = fragment;
            return fragment;
        };
        // CSS Tables 3 §6.2: in paged media a header or footer group that avoids breaks inside it is repeated on each page
        // of the table, when it takes at most a quarter of the page and no row of it would show twice there.
        const header: number | undefined = page[2] ? this.repeatable(grid, 0, grid.header, page[0] / 4, spacing[1], whole) : undefined;
        const footer: number | undefined = page[2] ? this.repeatable(grid, grid.rows.length - grid.footer, grid.footer, page[0] / 4, spacing[1], whole) : undefined;
        const resumed: boolean = incoming !== undefined;
        const repeatsHeader: boolean = header !== undefined && incoming !== undefined && incoming.child >= grid.header;
        // CSS Tables 3 §6.1, "Expected rendering of table containing a tall row fragmented across two pages": the table keeps its
        // border and padding on both sides of every break, and only its cells are cut there.
        const blockStart: number = border[BoxSizes.BLOCK_START] + padding[BoxSizes.BLOCK_START];
        const blockEnd: number = border[BoxSizes.BLOCK_END] + padding[BoxSizes.BLOCK_END];
        const startEdge: number = blockStart;
        const limit: number = room - startEdge - blockEnd - (footer ?? 0);
        const children: Array<BoxFragment | LineFragment> = [];
        const rows: Array<BoxFragment> = [];
        const indexes: Array<number> = [];
        let block: number = spacing[1];
        const place: (fragment: BoxFragment, index: number) => void = (fragment: BoxFragment, index: number): void => {
            fragment.inline = spacing[0];
            fragment.block = block;
            rows.push(fragment);
            indexes.push(index);
            block += fragment.blockSize + spacing[1];
        };
        const avoiding: boolean = fragmenting && this.host.enterBreaks(box);
        for (let index: number = 0; repeatsHeader && index < grid.header; index++) {
            if (!this.collapsed(grid.rows[index])) {
                place(whole(index), index);
            }
        }
        const last: number = grid.rows.length - (footer === undefined ? 0 : grid.footer);
        let token: BreakToken | undefined;
        let restarted: boolean = false;
        let previous: number = -1;
        for (let index: number = firstRow; index < last; index++) {
            const row: ElementBox = grid.rows[index];
            if (this.collapsed(row)) {
                continue;
            }
            const resuming: BreakToken | undefined = incoming !== undefined && incoming.child === index ? incoming.inner : undefined;
            let best: boolean = false;
            if (fragmenting && previous >= 0) {
                // CSS Fragmentation 4 §4.1: the gap between two rows is a class A break point.
                const point: readonly [string | undefined, boolean, boolean] = this.host.breakPoint(index, this.boundary(grid, previous, index));
                if (point[1]) {
                    token = this.breakToken(box, index, undefined, point[0]);
                    break;
                }
                best = point[2];
            }
            if (rows.length > 0 && this.snapsEdge(grid, index, false)) {
                // CSS Line Grid 1 §3.2: "To snap a before edge on a table row or row group, the preceding row's height is increased."
                const lift: number = this.host.snapEdge(origin + startEdge + block, false);
                if (lift > TOLERANCE) {
                    this.stretch(grid, rows[rows.length - 1], lift);
                    block += lift;
                }
            }
            previous = index;
            let fragment: BoxFragment = resuming === undefined ? whole(index)
                : this.row(grid, index, offsets, rowsInline, collapse, spacing[0], Math.max(0, limit - block), resuming);
            if (fragmenting && resuming === undefined && block + fragment.blockSize > limit + TOLERANCE) {
                // CSS Tables 3 §6.1: a row that does not fit and is not freely fragmentable goes to the next fragmentainer; else its
                // cells get the remaining height and "fit as much content as it can", so if none can break there the row goes whole.
                const free: boolean = this.isFree(grid, index, fragment.blockSize, page);
                const spaced: BoxFragment | undefined = free ? this.row(grid, index, offsets, rowsInline, collapse, spacing[0], Math.max(0, limit - block)) : undefined;
                const stuck: boolean = spaced !== undefined && spaced.token === undefined && block + spaced.blockSize > limit + TOLERANCE;
                const weak: boolean = spaced !== undefined && spaced.token !== undefined && this.host.betterBreak(spaced.token);
                // The first row too, since a break before the table can take it; at the top of a fragmentainer no break can.
                if (!free || stuck || weak) {
                    if (best) {
                        token = this.breakToken(box, index, undefined, undefined);
                        break;
                    }
                    if (this.host.restartBreak()) {
                        restarted = true;
                        break;
                    }
                    this.host.contentOverflows();
                }
                fragment = spaced ?? this.row(grid, index, offsets, rowsInline, collapse, spacing[0], Math.max(0, limit - block));
            }
            if (fragment.token === undefined && this.snapsEdge(grid, index, true) && this.followed(grid, index)) {
                // §3.2: "To snap an after edge on a table row or row group, the affected row's height is increased", and only when the edge is not
                // at the end of the table.
                const lift: number = this.host.snapEdge(origin + startEdge + block + fragment.blockSize, true);
                if (lift > TOLERANCE) {
                    this.stretch(grid, fragment, lift);
                }
            }
            place(fragment, index);
            if (fragment.token !== undefined) {
                token = this.breakToken(box, index, fragment.token, undefined);
                this.host.keepRowBreak(fragment.token);
                break;
            }
            if (fragmenting) {
                this.host.fill();
            }
        }
        // §6.1: "the footer must come directly after the last row in the fragmentainer and the vertical gap must be inserted
        // after the repeated footer."
        for (let index: number = last; !restarted && index < grid.rows.length; index++) {
            if (!this.collapsed(grid.rows[index])) {
                place(whole(index), index);
            }
        }
        if (fragmenting) {
            this.host.leaveBreaks(avoiding);
        }
        // CSS 2 §17.6.2: a collapsed border is centered on its grid line, so each line is painted once, by the cell after it,
        // and the cells of the last row of this fragment paint the line below them.
        const final: BoxFragment | undefined = rows[rows.length - 1];
        // A row that goes on from the page before paints no line before it (§6.1), so a repeated header row above it paints the
        // line below itself, which is not broken.
        const repeated: number = repeatsHeader ? indexes.filter((index: number) => index < grid.header).length : 0;
        const continued: BoxFragment | undefined = rows[repeated]?.resumed === true ? rows[repeated] : undefined;
        const above: BoxFragment | undefined = repeated > 0 && continued !== undefined ? rows[repeated - 1] : undefined;
        for (const row of collapse ? [final, above] : []) {
            for (const cell of row?.children ?? []) {
                if (cell.kind === "box" && cell.collapsed !== undefined) {
                    cell.collapsed.lastBlock = true;
                }
            }
        }
        // §6.1, "Expected rendering of table containing a tall row fragmented across two pages": cells are open at the break and the table border
        // closes each fragment, so the line there is the table's block-end edge, and a continued row with no header above starts with its block-start.
        const cut: BoxFragment | undefined = rows.find((row: BoxFragment) => row.token !== undefined);
        for (const [row, side] of collapse ? [[cut, BoxSizes.BLOCK_END], [above === undefined ? continued : undefined, BoxSizes.BLOCK_START]] as const : []) {
            for (const cell of row?.children ?? []) {
                if (cell.kind === "box" && cell.collapsed !== undefined) {
                    cell.collapsed[side === BoxSizes.BLOCK_END ? "blockEnd" : "blockStart"] = [box, side];
                    cell.collapsed.lastBlock = cell.collapsed.lastBlock === true || side === BoxSizes.BLOCK_END;
                }
            }
        }
        if (fragmenting && !restarted && token === undefined && startEdge + (rows.length === 0 ? 0 : block) + blockEnd > room + TOLERANCE) {
            // CSS Fragmentation 4 §4.4: the block-end edge that does not fit is pushed with what comes before it.
            this.host.restartBreak();
        }
        // CSS Sizing 4 §4.2: with a preferred aspect ratio, an automatic block size follows from the inline size.
        const tall: number | undefined = sizes.blockSize ?? (sizes.ratio === undefined ? undefined : this.sizes.transferred(sizes, Math.max(0, outer - inlineEdges), false));
        // CSS Fragmentation 4 §5.3: the earlier fragments count towards the table height.
        const left: number | undefined = tall === undefined ? undefined : Math.max(0, tall - (incoming?.consumed ?? 0));
        if (tall !== undefined && left !== undefined && rows.length > 0 && token === undefined && left > block + TOLERANCE) {
            block += this.shareHeight(grid, rows, indexes, tall, left - block);
        }
        const endEdge: number = blockEnd;
        let extent: number = rows.length === 0 ? 0 : block;
        if (token !== undefined) {
            // §5.3: the content box of a box that breaks "extends to fill any remaining fragmentainer extent".
            extent = Math.max(extent, room - startEdge - endEdge);
            token.consumed = (incoming?.consumed ?? 0) + extent;
        }
        // CSS Align 3 §9.1: "The first/last baseline set of a table box is the first/last baseline set of its first/last row", taken before
        // the rows go into their groups.
        const head: BoxFragment | undefined = rows[0];
        const tail: BoxFragment | undefined = rows[rows.length - 1];
        const firstBaseline: number | undefined = resumed || head?.firstBaseline === undefined ? undefined : startEdge + head.block + head.firstBaseline;
        const lastBaseline: number | undefined = token !== undefined || tail?.baseline === undefined ? undefined : startEdge + tail.block + tail.baseline;
        // §5.3: a column box that breaks extends to the end of the fragmentainer, as the table box does.
        this.columns(grid, rows, offsets, widths, spacing, token === undefined ? block - 2 * spacing[1] : extent - spacing[1], children);
        this.grouped(grid, rows, children);
        const fragment: BoxFragment = { kind: "box", box, inline: 0, block: 0, inlineSize: outer, blockSize: startEdge + extent + endEdge, children };
        if (border.some((width: number) => width !== 0)) {
            fragment.border = border;
        }
        if (padding.some((width: number) => width !== 0)) {
            fragment.padding = padding;
        }
        if (resumed) {
            fragment.resumed = true;
        }
        if (token !== undefined) {
            fragment.token = token;
        }
        if (firstBaseline !== undefined) {
            fragment.firstBaseline = firstBaseline;
        }
        if (lastBaseline !== undefined) {
            fragment.baseline = lastBaseline;
        }
        return fragment;
    }

    private chain(box: ElementBox): FragmentChain {
        let chain: FragmentChain | undefined = this.chains.get(box);
        if (chain === undefined) {
            chain = new FragmentChain(this.host);
            this.chains.set(box, chain);
        }
        return chain;
    }

    private chained(box: ElementBox, grid: Grid, width: (slot: Slot) => number, collapse: boolean): boolean {
        // CSS Overflow 4 Appendix A: what a cell leaves over goes into one more cell of its row, which is found by laying it out.
        const chain: FragmentChain = this.chain(box);
        const tableFrame: number = this.sizes.frame(box.style);
        const hidden: Uint8Array = this.hiddenColumns(grid);
        for (const origins of grid.cells) {
            for (const slot of origins) {
                if (hidden[slot.column] === 1 || !chain.follows(slot.source)) {
                    continue;
                }
                const edges: [number, number, number, number] | undefined = collapse ? this.cellBorders(grid, slot) : undefined;
                chain.record(slot.source, slot.number, this.host.cell(slot.cell, tableFrame, width(slot), edges, undefined, chain.start(slot.source, slot.number)));
            }
        }
        if (!chain.grow()) {
            return false;
        }
        this.grids.delete(box);
        this.forget();
        return true;
    }

    private shareHeight(grid: Grid, rows: ReadonlyArray<BoxFragment>, indexes: ReadonlyArray<number>, tableHeight: number, excess: number): number {
        // CSS Tables 3 §3.10.5: a reference size counts percentages against the table height. Up to the sum of those, rows take
        // "the weighted mean of the base and the reference size"; beyond it the auto-height rows, if any, take the rest.
        const references: Array<number> = [];
        const automatic: Array<boolean> = [];
        let base: number = 0;
        let reference: number = 0;
        rows.forEach((row: BoxFragment, position: number) => {
            const heights: readonly [number, boolean] = this.referenceOf(grid, row, indexes[position], tableHeight);
            references.push(heights[0]);
            automatic.push(heights[1]);
            base += row.blockSize;
            reference += heights[0];
        });
        const total: number = base + excess;
        const autos: number = automatic.filter((auto: boolean) => auto).length;
        const increment: number = total <= reference ? 0 : (total - reference) / (autos === 0 ? rows.length : autos);
        const share: number = total <= reference ? excess / (reference - base) : 1;
        let moved: number = 0;
        rows.forEach((row: BoxFragment, position: number) => {
            const extra: number = (references[position] - row.blockSize) * share + (autos === 0 || automatic[position] ? increment : 0);
            row.block += moved;
            if (extra > 0) {
                this.stretch(grid, row, extra);
            }
            moved += extra;
        });
        return moved;
    }

    private referenceOf(grid: Grid, row: BoxFragment, index: number, tableHeight: number): readonly [number, boolean] {
        // The specified heights of a row and of its cells; heights on row groups are not among them (§3.10.2).
        const own: number | undefined = this.sizes.of(grid.rows[index].style, undefined, tableHeight).blockSize;
        let reference: number = Math.max(row.blockSize, own ?? 0);
        let automatic: boolean = own === undefined;
        const tableFrame: number = this.sizes.frame(grid.table.style);
        for (const slot of grid.cells[index]) {
            // A cell in an orthogonal flow asks for its height as its inline size.
            const turned: boolean = this.sizes.isOrthogonal(tableFrame, this.sizes.frame(slot.cell.style));
            const asked: number | undefined = turned ? this.sizes.of(slot.cell.style, tableHeight).inlineSize : this.sizes.of(slot.cell.style, undefined, tableHeight).blockSize;
            const cell: BoxFragment | LineFragment | undefined = asked === undefined ? undefined : row.children?.find((child: BoxFragment | LineFragment) => child.kind === "box" && child.box === slot.cell);
            if (asked !== undefined && cell !== undefined && cell.kind === "box") {
                automatic = false;
                reference = Math.max(reference, asked + cell.blockSize - this.contentBlock(grid, cell));
            }
        }
        return [reference, automatic];
    }

    private ended(cell: ElementBox): BreakToken {
        // A cell whose content ended before the break continues as an empty fragment.
        return { box: cell, consumed: 0, child: cell.children.length, sequence: cell.inline?.length ?? 0 };
    }

    private repeatable(grid: Grid, from: number, count: number, most: number, gap: number, whole: (index: number) => BoxFragment): number | undefined {
        const group: ElementBox | undefined = count === 0 ? undefined : grid.groups?.get(grid.rows[from]);
        if (group === undefined || !this.host.avoidsBreak(this.keyword(group.style, "break-inside"))) {
            return undefined;
        }
        let extent: number = 0;
        for (let index: number = from; index < from + count; index++) {
            extent += this.collapsed(grid.rows[index]) ? 0 : whole(index).blockSize + gap;
        }
        return extent <= most ? extent : undefined;
    }

    private isFree(grid: Grid, index: number, height: number, page: readonly [number, number, boolean]): boolean {
        // CSS Tables 3 §6.1: a row is kept whole when it is "at least twice smaller" than the fragmentainer both ways, and
        // CSS Fragmentation 4 §4.4 rule 1 keeps it whole when it avoids breaks inside.
        if (this.host.avoidsBreak(this.keyword(grid.rows[index].style, "break-inside"))) {
            return false;
        }
        return height * 2 > page[0] || height * 2 > page[1];
    }

    private boundary(grid: Grid, previous: number, next: number): Array<string> {
        // CSS Fragmentation 4 §3.1.1: the break values of a row at the edge of its group are propagated to the group; §4.4
        // rule 2: a group whose break-inside avoids breaks avoids the break between two of its rows.
        const values: Array<string> = [];
        const before: ElementBox = grid.rows[previous];
        const after: ElementBox = grid.rows[next];
        const ending: ElementBox | undefined = grid.groups?.get(before);
        const starting: ElementBox | undefined = grid.groups?.get(after);
        this.breakValue(values, before.style, "break-after");
        if (ending !== starting) {
            if (ending !== undefined) {
                this.breakValue(values, ending.style, "break-after");
            }
            if (starting !== undefined) {
                this.breakValue(values, starting.style, "break-before");
            }
        } else if (ending !== undefined) {
            this.breakValue(values, ending.style, "break-inside");
        }
        this.breakValue(values, after.style, "break-before");
        // CSS Paged Media 3 §8.1: rows whose page values do not match force a page break between them.
        if (before.endPage !== after.startPage) {
            values.push("page");
        }
        return values;
    }

    private breakValue(values: Array<string>, style: ComputedStyle, property: string): void {
        const keyword: string = this.keyword(style, property);
        if (keyword !== "" && keyword !== "auto") {
            values.push(keyword);
        }
    }

    private breakToken(box: ElementBox, child: number, inner: BreakToken | undefined, forced: string | undefined): BreakToken {
        const token: BreakToken = { box, consumed: 0, child, sequence: 0 };
        if (inner !== undefined) {
            token.inner = inner;
        }
        if (forced !== undefined) {
            token.forced = forced;
        }
        return token;
    }

    private sliceCell(fragment: BoxFragment, cell: ElementBox, tableFrame: number, opens: boolean, closes: boolean): void {
        if ((!opens && !closes) || this.keyword(cell.style, "box-decoration-break") === "clone") {
            return;
        }
        if (fragment.collapsed !== undefined) {
            if (opens) {
                delete fragment.collapsed.blockStart;
            }
            if (closes) {
                delete fragment.collapsed.blockEnd;
            }
        }
        // The cell's own edges are on the sides of its writing mode, which face the table's block start and end.
        const frame: number = this.sizes.frame(cell.style);
        const start: number = this.sizes.side(tableFrame, frame, BoxSizes.BLOCK_START);
        const end: number = this.sizes.side(tableFrame, frame, BoxSizes.BLOCK_END);
        const cut: (sides: Sides) => Sides = (sides: Sides): Sides => {
            const kept: [number, number, number, number] = [sides[0], sides[1], sides[2], sides[3]];
            if (opens) {
                kept[start] = 0;
            }
            if (closes) {
                kept[end] = 0;
            }
            return kept;
        };
        if (fragment.border !== undefined) {
            fragment.border = cut(fragment.border);
        }
        if (fragment.padding !== undefined) {
            fragment.padding = cut(fragment.padding);
        }
    }

    private isEmpty(cell: ElementBox): boolean {
        // CSS Tables 3 §5.2: an empty cell holds neither floating content nor in-flow content other than collapsed white space.
        return cell.children.every((node: BoxNode) => node.kind === "box" ? OUT_OF_FLOW.has(node.placement) : node.kind === "text" && BoxBuilder.collapsesAway(node));
    }

    private snapColumns(box: ElementBox, grid: Grid, widths: Float64Array, start: number, gap: number, auto: boolean, outer: number): number {
        // §3.2: box-snap on columns affects only the start and end edges that are not at the table's ends; an edge that needs more than the
        // room left stays unsnapped, as "some column edges may remain unsnapped".
        const crossed: Crossing | undefined = this.host.crossedGrid(box);
        if (crossed === undefined) {
            return 0;
        }
        const room: number = auto ? Math.max(0, crossed.space - outer) : 0;
        let position: number = start;
        let added: number = 0;
        for (let column: number = 0; column < grid.count; column++) {
            if (column > 0 && this.snapsColumn(grid, column, false)) {
                const lift: number = this.host.snapEdge(crossed.origin + position, false, crossed.grid);
                if (lift > TOLERANCE && lift <= room - added + TOLERANCE) {
                    widths[column - 1] += lift;
                    position += lift;
                    added += lift;
                }
            }
            position += widths[column];
            if (column < grid.count - 1 && this.snapsColumn(grid, column, true)) {
                const lift: number = this.host.snapEdge(crossed.origin + position, true, crossed.grid);
                if (lift > TOLERANCE && lift <= room - added + TOLERANCE) {
                    widths[column] += lift;
                    position += lift;
                    added += lift;
                }
            }
            position += this.hiddenColumns(grid)[column] === 1 ? 0 : gap;
        }
        return added;
    }

    private snapsColumn(grid: Grid, column: number, after: boolean): boolean {
        const wanted: string = after ? "block-end" : "block-start";
        const own: ElementBox | undefined = grid.columns?.get(column);
        if (own !== undefined && this.keyword(own.style, "box-snap") === wanted) {
            return true;
        }
        const group: ElementBox | undefined = grid.columnGroups?.get(column);
        return group !== undefined && this.keyword(group.style, "box-snap") === wanted && grid.columnGroups?.get(column + (after ? 1 : -1)) !== group;
    }

    private snapsEdge(grid: Grid, index: number, after: boolean): boolean {
        // CSS Line Grid 1 §3.2: on row group and row boxes box-snap "only affects the before and after edges"; the before edge of a group is that
        // of its first row and its after edge that of its last.
        const row: ElementBox = grid.rows[index];
        const group: ElementBox | undefined = grid.groups?.get(row);
        const wanted: string = after ? "block-end" : "block-start";
        if (this.keyword(row.style, "box-snap") === wanted) {
            return true;
        }
        const neighbour: ElementBox | undefined = grid.rows[index + (after ? 1 : -1)];
        return group !== undefined && this.keyword(group.style, "box-snap") === wanted && (neighbour === undefined || grid.groups?.get(neighbour) !== group);
    }

    private followed(grid: Grid, index: number): boolean {
        for (let next: number = index + 1; next < grid.rows.length; next++) {
            if (!this.collapsed(grid.rows[next])) {
                return true;
            }
        }
        return false;
    }

    private collapsed(row: ElementBox): boolean {
        return this.keyword(row.style, "visibility") === "collapse";
    }

    private row(grid: Grid, index: number, offsets: Float64Array, inlineSize: number, collapse: boolean, gap: number, space?: number, incoming?: BreakToken): BoxFragment {
        // CSS 2 §17.5.3: the height of a row is the largest that its cells need, the cells with vertical-align: baseline
        // being put on one baseline, which is that of the first line box of a cell, or the bottom of its content edge.
        const row: ElementBox = grid.rows[index];
        const slots: ReadonlyArray<Slot> = grid.cells[index];
        const tableFrame: number = this.sizes.frame(grid.table.style);
        const cells: Array<BoxFragment> = [];
        const alignments: Array<string> = [];
        const baselines: Array<number> = [];
        const tokens: Array<BreakToken> = [];
        let broken: boolean = false;
        let above: number = 0;
        let below: number = 0;
        let lastAbove: number = 0;
        let lastBelow: number = 0;
        let lastGroup: boolean = false;
        let height: number = incoming === undefined ? this.sizes.of(row.style).blockSize ?? 0 : 0;
        let appeal: number = Number.POSITIVE_INFINITY;
        for (const [position, slot] of slots.entries()) {
            const cell: ElementBox = slot.cell;
            const disappears: boolean = this.hiddenColumns(grid)[slot.column] === 1;
            const width: number = disappears ? 0 : offsets[slot.column + 1] - offsets[slot.column] - gap;
            const edges: [number, number, number, number] | undefined = collapse ? this.cellBorders(grid, slot) : undefined;
            const resuming: BreakToken | undefined = incoming?.parallel?.[position];
            const from: BreakToken | undefined = resuming ?? this.chain(grid.table).start(slot.source, slot.number);
            // CSS Fragmentation 4 §2.1: the contents of the cells of a row are parallel flows, each breaking on its own;
            // a cell that ended before the break continues as an empty fragment.
            const fragment: BoxFragment = space === undefined ? this.host.cell(cell, tableFrame, width, edges, undefined, from)
                : this.host.parallel((): BoxFragment => this.host.cell(cell, tableFrame, width, edges, space, from), resuming);
            // A cell that ended at its own limit is not one that the page broke.
            if (fragment.token?.continues === true) {
                delete fragment.token;
            }
            if (space !== undefined) {
                broken = broken || fragment.token !== undefined;
                appeal = Math.min(appeal, this.host.breakAppeal(fragment.token));
                tokens.push(fragment.token ?? this.ended(cell));
            }
            if (disappears) {
                fragment.unrendered = true;
            } else if (collapse) {
                fragment.collapsed = this.collapsedBorders(grid, slot);
            } else if (this.keyword(cell.style, "empty-cells") === "hide" && this.isEmpty(cell)) {
                fragment.unrendered = true;
            }
            fragment.inline = offsets[slot.column];
            const shifted: number | undefined = grid.shifts?.get(slot);
            if (shifted !== undefined) {
                this.characters.move(fragment, shifted);
            }
            const asked: UsedSizes = this.sizes.of(cell.style);
            const blockEdges: number = fragment.blockSize - this.contentBlock(grid, fragment);
            // A cell in an orthogonal flow is sized in its own axes, where the height of the row is its inline size.
            const askedHeight: number | undefined = this.sizes.isOrthogonal(tableFrame, this.sizes.frame(cell.style)) ? asked.inlineSize : asked.blockSize;
            height = disappears ? height : Math.max(height, fragment.blockSize, askedHeight === undefined || incoming !== undefined ? 0 : askedHeight + blockEdges);
            const aligned: string = this.cellAlignment(cell, tableFrame);
            const synthesized: number = this.underEdge(grid, fragment);
            const baseline: number = aligned === "baseline" ? fragment.firstBaseline ?? synthesized : (aligned === "last" ? fragment.baseline ?? synthesized : Number.NaN);
            if (aligned === "baseline") {
                above = Math.max(above, baseline);
                below = Math.max(below, fragment.blockSize - baseline);
            } else if (aligned === "last") {
                lastAbove = Math.max(lastAbove, baseline);
                lastBelow = Math.max(lastBelow, fragment.blockSize - baseline);
                lastGroup = true;
            }
            alignments.push(aligned);
            baselines.push(baseline);
            cells.push(fragment);
        }
        // CSS Tables 3 §6.1: a row that breaks gives "all the remaining height in the fragmentainer to the cells", and each
        // continues "where it was stopped in its previous fragment", so no fragment of it aligns its cells.
        height = broken && space !== undefined ? space : Math.max(height, above + below, lastAbove + lastBelow);
        // CSS Tables 3 §6.1: "top borders must not be repainted in continuation fragments"; Fragmentation 4 §5.4: with slice "no border and no
        // padding are inserted at a break". The break is the row's, so a cell whose content ended before it breaks there too, empty.
        for (const [position, fragment] of cells.entries()) {
            this.sliceCell(fragment, slots[position].cell, tableFrame, incoming !== undefined, broken);
        }
        for (const [position, fragment] of cells.entries()) {
            const aligned: string = alignments[position];
            const baseline: number = baselines[position];
            const free: number = height - fragment.blockSize;
            // CSS Align 3 §9.3: a baseline-sharing group is placed by its fallback alignment, start for the first baselines and end for the
            // last ones, the cells of the group padded so that their baselines meet.
            let distance: number = 0;
            if (aligned === "baseline") {
                distance = above - baseline;
            } else if (aligned === "last") {
                distance = height - lastBelow - baseline;
            } else if (aligned === "bottom") {
                distance = free;
            } else if (aligned === "middle") {
                distance = free / 2;
            }
            if (!broken && incoming === undefined) {
                this.lower(grid, fragment, distance);
            }
            fragment.blockSize = height;
        }
        // CSS Align 3 §9.1: without cells in first or last baseline alignment, the baseline set of the row "is synthesized from the lowest
        // and highest content edges of the cells", the alphabetic baseline from the line-under side of them.
        const flipped: boolean = this.underAtStart(grid);
        let under: number | undefined;
        for (const fragment of cells) {
            const edge: number = this.underEdge(grid, fragment);
            under = under === undefined ? edge : (flipped ? Math.min(under, edge) : Math.max(under, edge));
        }
        const fragment: BoxFragment = { kind: "box", box: row, inline: 0, block: 0, inlineSize, blockSize: height };
        if (cells.length > 0) {
            fragment.children = cells;
        }
        if (broken) {
            fragment.token = { box: row, consumed: 0, child: 0, sequence: 0, parallel: tokens, appeal };
        }
        if (incoming !== undefined) {
            fragment.resumed = true;
        }
        // "If any cells in the row participate in first baseline/last baseline alignment", the set comes from their shared baseline.
        const firstGroup: boolean = alignments.includes("baseline");
        const first: number | undefined = firstGroup ? above : under;
        const last: number | undefined = lastGroup && !broken && incoming === undefined ? height - lastBelow : under;
        if (first !== undefined) {
            fragment.firstBaseline = first;
        }
        if (last !== undefined) {
            fragment.baseline = last;
        }
        return fragment;
    }

    private underAtStart(grid: Grid): boolean {
        // CSS Writing Modes 4 §6.3: "in vertical-lr writing modes, the line-relative “top” corresponds to the block-end side", so its
        // line-under side is the block-start one.
        return this.keyword(grid.table.style, "writing-mode") === "vertical-lr";
    }

    private underEdge(grid: Grid, fragment: BoxFragment): number {
        // CSS Align 3 §9.1: "table cells synthesize from their content edges", the alphabetic baseline "from the line-under line"; the
        // place is counted from the cell's block-start edge in the table's block axis.
        const tableFrame: number = this.sizes.frame(grid.table.style);
        const own: number = this.sizes.frame(fragment.box.style);
        if (this.underAtStart(grid)) {
            const start: number = this.sizes.side(tableFrame, own, BoxSizes.BLOCK_START);
            return this.side(start, fragment.border) + this.side(start, fragment.padding);
        }
        const end: number = this.sizes.side(tableFrame, own, BoxSizes.BLOCK_END);
        return fragment.blockSize - (this.side(end, fragment.border) + this.side(end, fragment.padding));
    }

    private contribution(style: ComputedStyle): number {
        // CSS Tables 3 §3.8.2: min(percentage width, percentage max-width), where a width that is not a percentage counts as 0%
        // and a max-width that is not a percentage as infinite.
        const width: CssValue | undefined = style.values["inline-size"];
        if (width === undefined || width.kind !== "percentage") {
            return 0;
        }
        const maximum: CssValue | undefined = style.values["max-inline-size"];
        return maximum !== undefined && maximum.kind === "percentage" ? Math.min(width.value, maximum.value) : width.value;
    }

    private stretch(grid: Grid, row: BoxFragment, extra: number): void {
        row.blockSize += extra;
        if (row.children === undefined) {
            return;
        }
        const tableFrame: number = this.sizes.frame(grid.table.style);
        let firstGroup: boolean = false;
        let lastGroup: boolean = false;
        for (const cell of row.children) {
            if (cell.kind === "box") {
                // CSS Align 3 §9.3: the group of last baselines stays at the end of the row, as a cell aligned to the bottom does.
                const aligned: string = this.cellAlignment(cell.box, tableFrame);
                this.lower(grid, cell, aligned === "bottom" || aligned === "last" ? extra : (aligned === "middle" ? extra / 2 : 0));
                cell.blockSize += extra;
                firstGroup = firstGroup || aligned === "baseline";
                lastGroup = lastGroup || aligned === "last";
            }
        }
        // §9.1: a baseline that a group gives stays with its group, and one synthesized from the content edges moves with the edge.
        const flipped: boolean = this.underAtStart(grid);
        if (row.firstBaseline !== undefined && !firstGroup && !flipped) {
            row.firstBaseline += extra;
        }
        if (row.baseline !== undefined && (lastGroup || !flipped)) {
            row.baseline += extra;
        }
    }

    private lower(grid: Grid, cell: BoxFragment, distance: number): void {
        // The content moves towards the table's block-end, which is a side of the cell's own writing mode that its children are placed in.
        if (distance === 0) {
            return;
        }
        const side: number = this.sizes.side(this.sizes.frame(grid.table.style), this.sizes.frame(cell.box.style), BoxSizes.BLOCK_START);
        const step: number = side === BoxSizes.BLOCK_START || side === BoxSizes.INLINE_START ? distance : -distance;
        const along: boolean = side === BoxSizes.INLINE_START || side === BoxSizes.INLINE_END;
        if (cell.children !== undefined) {
            for (const child of cell.children) {
                if (!along) {
                    child.block += step;
                } else if (child.kind === "line") {
                    child.inline = (child.inline ?? 0) + step;
                } else {
                    child.inline += step;
                }
            }
        }
        if (cell.firstBaseline !== undefined) {
            cell.firstBaseline += distance;
        }
        if (cell.baseline !== undefined) {
            cell.baseline += distance;
        }
    }

    private cellAlignment(cell: ElementBox, tableFrame: number): string {
        // CSS Align 3 §5.1.1: align-content other than normal aligns the content of the cell; with normal, CSS Inline 3 §4.2: top and
        // bottom come from baseline-shift, middle from alignment-baseline, and every other value is baseline.
        const style: ComputedStyle = cell.style;
        const content: string | undefined = this.alignment.cellAlignment(style.values["align-content"], !this.sizes.isOrthogonal(tableFrame, this.sizes.frame(style)));
        if (content !== undefined) {
            return content;
        }
        const shift: string = this.keyword(style, "baseline-shift");
        if (shift === "top" || shift === "bottom") {
            return shift;
        }
        return this.keyword(style, "alignment-baseline") === "middle" ? "middle" : "baseline";
    }

    private contentBlock(grid: Grid, fragment: BoxFragment): number {
        // The edges of a cell are on the sides of its own writing mode; those across the table's block axis are taken off.
        const tableFrame: number = this.sizes.frame(grid.table.style);
        const own: number = this.sizes.frame(fragment.box.style);
        const start: number = this.sizes.side(tableFrame, own, BoxSizes.BLOCK_START);
        const end: number = this.sizes.side(tableFrame, own, BoxSizes.BLOCK_END);
        return fragment.blockSize - this.side(start, fragment.border) - this.side(start, fragment.padding) - this.side(end, fragment.padding) - this.side(end, fragment.border);
    }

    private columns(grid: Grid, rows: ReadonlyArray<BoxFragment>, offsets: Float64Array, widths: Float64Array, spacing: readonly [number, number], blockSize: number,
        children: Array<BoxFragment | LineFragment>): void {
        // CSS 2 §17.5.1: the backgrounds of the column groups and of the columns are layers under the rows, so they come first.
        // CSS Tables 3 §5.3.2: the cells draw them, so each shows only where the cells that originate in it are.
        const originating: (from: number, to: number) => Array<ObjectArea> = (from: number, to: number): Array<ObjectArea> => {
            const areas: Array<ObjectArea> = [];
            for (const row of rows) {
                for (let column: number = from; column <= to; column++) {
                    areas.push(...this.cellAreas(row, -offsets[from], row.block - spacing[1], offsets[column]));
                }
            }
            return areas;
        };
        let group: ElementBox | undefined;
        for (let column: number = 0; column < grid.count; column++) {
            const current: ElementBox | undefined = grid.columnGroups?.get(column);
            if (current !== undefined && current !== group) {
                let last: number = column;
                while (last + 1 < grid.count && grid.columnGroups?.get(last + 1) === current) {
                    last++;
                }
                children.push({
                    kind: "box", box: current, inline: spacing[0] + offsets[column], block: spacing[1], inlineSize: offsets[last] + widths[last] - offsets[column],
                    blockSize: Math.max(0, blockSize), cells: originating(column, last)
                });
            }
            group = current;
        }
        for (let column: number = 0; column < grid.count; column++) {
            const box: ElementBox | undefined = grid.columns?.get(column);
            if (box !== undefined) {
                children.push({
                    kind: "box", box, inline: spacing[0] + offsets[column], block: spacing[1], inlineSize: widths[column], blockSize: Math.max(0, blockSize),
                    cells: originating(column, column)
                });
            }
        }
    }

    private cellAreas(row: BoxFragment, inline: number, block: number, at?: number): Array<ObjectArea> {
        // CSS Tables 3 §5.3.2: missing cells "do not render any of their backgrounds", and hidden empty cells are not rendered at all,
        // "as if visibility: hidden was specified on them".
        const areas: Array<ObjectArea> = [];
        for (const cell of row.children ?? []) {
            if (cell.kind === "box" && cell.box.display !== MISSING_CELL && cell.unrendered !== true
                && !HIDDEN.has(this.keyword(cell.box.style, "visibility")) && (at === undefined || cell.inline === at)) {
                areas.push([inline + cell.inline, block + cell.block, cell.inlineSize, cell.blockSize]);
            }
        }
        return areas;
    }

    private grouped(grid: Grid, rows: ReadonlyArray<BoxFragment>, children: Array<BoxFragment | LineFragment>): void {
        let fragment: BoxFragment | undefined;
        for (const row of rows) {
            const group: ElementBox | undefined = grid.groups?.get(row.box);
            row.cells = this.cellAreas(row, 0, 0);
            if (group === undefined) {
                fragment = undefined;
                children.push(row);
                continue;
            }
            if (fragment === undefined || fragment.box !== group) {
                fragment = { kind: "box", box: group, inline: row.inline, block: row.block, inlineSize: row.inlineSize, blockSize: 0 };
                children.push(fragment);
            }
            fragment.blockSize = row.block + row.blockSize - fragment.block;
            row.block -= fragment.block;
            row.inline = 0;
            fragment.cells = fragment.cells ?? [];
            fragment.cells.push(...this.cellAreas(row, 0, row.block));
            if (fragment.children === undefined) {
                fragment.children = [row];
            } else {
                fragment.children.push(row);
            }
        }
    }

    private structure(box: ElementBox): Grid {
        // CSS 2 §17.2: the first header group and the first footer group go before and after the row groups; "the others
        // are treated as if they had display: table-row-group".
        const known: Grid | undefined = this.grids.get(box);
        if (known !== undefined) {
            return known;
        }
        const bodies: Array<ElementBox> = [];
        const grid: Grid = { table: box, rows: [], cells: [], count: 0, declared: 0, header: 0, footer: 0 };
        let header: ElementBox | undefined;
        let footer: ElementBox | undefined;
        for (const child of box.children) {
            if (child.kind !== "box" || child.placement !== "in-flow") {
                continue;
            }
            const internal: string | undefined = child.display.internal;
            if (internal === "table-header-group" && header === undefined) {
                header = child;
            } else if (internal === "table-footer-group" && footer === undefined) {
                footer = child;
            } else if (internal === "table-column") {
                grid.columns = grid.columns ?? new Map<number, ElementBox>();
                grid.columns.set(grid.declared++, child);
            } else if (internal === "table-column-group") {
                // CSS 2 §17.2: a column group with no column in it stands for one column.
                const inside: Array<ElementBox> = child.children.filter((node: BoxNode): node is ElementBox => node.kind === "box" && node.display.internal === "table-column");
                grid.columnGroups = grid.columnGroups ?? new Map<number, ElementBox>();
                grid.columnGroups.set(grid.declared, child);
                for (const column of inside) {
                    grid.columns = grid.columns ?? new Map<number, ElementBox>();
                    grid.columns.set(grid.declared, column);
                    grid.columnGroups.set(grid.declared++, child);
                }
                grid.declared += inside.length === 0 ? 1 : 0;
            } else if (internal !== undefined && internal !== "table-caption") {
                bodies.push(child);
            }
        }
        if (header !== undefined) {
            bodies.unshift(header);
        }
        if (footer !== undefined) {
            bodies.push(footer);
        }
        for (const item of bodies) {
            const rows: ReadonlyArray<BoxNode> = item.display.internal === "table-row" ? [item] : item.children;
            for (const row of rows) {
                if (row.kind === "box" && row.placement === "in-flow" && row.display.internal === "table-row") {
                    grid.rows.push(row);
                    grid.header += item === header ? 1 : 0;
                    grid.footer += item === footer ? 1 : 0;
                    if (row !== item) {
                        grid.groups = grid.groups ?? new Map<ElementBox, ElementBox>();
                        grid.groups.set(row, item);
                    }
                }
            }
        }
        this.form(grid, this.chain(box));
        grid.count = Math.max(grid.count, grid.declared);
        this.fillMissing(grid);
        this.grids.set(box, grid);
        return grid;
    }

    private fillMissing(grid: Grid): void {
        // CSS Tables 3 §3.4: "Once the amount of columns in a table is known, any table-row box must be modified such that it owns
        // enough cells to fill all the columns of the table"; §2.2.2: the anonymous cells inherit and have no styling of their own.
        for (let index: number = 0; index < grid.rows.length; index++) {
            const row: ElementBox = grid.rows[index];
            let style: ComputedStyle | undefined;
            for (let column: number = grid.cells[index].length; column < grid.count; column++) {
                style = style ?? { values: row.style.inherited, inherited: row.style.inherited, custom: row.style.custom };
                const cell: ElementBox = {
                    kind: "box", style, display: MISSING_CELL, placement: "in-flow", replaced: false, hasStartEdge: true, hasEndEdge: true,
                    usedPage: row.usedPage, startPage: row.usedPage, endPage: row.usedPage, children: []
                };
                grid.cells[index].push({ cell, row: index, column, source: cell, number: 1 });
            }
        }
    }

    private form(grid: Grid, chain: FragmentChain): void {
        // CSS Tables 3 §3.3.1: "There is no way to specify the span of a cell in css", so each cell takes the next column of its row.
        for (let row: number = 0; row < grid.rows.length; row++) {
            const origins: Array<Slot> = [];
            for (const node of grid.rows[row].children) {
                if (node.kind === "box" && node.placement === "in-flow" && node.display.internal === "table-cell") {
                    for (const [cell, number] of chain.boxes(node)) {
                        origins.push({ cell, row, column: origins.length, source: node, number });
                    }
                }
            }
            grid.cells.push(origins);
            grid.count = Math.max(grid.count, origins.length);
        }
    }

    private isFixed(box: ElementBox): boolean {
        // CSS Tables 3 §3.5.1: fixed mode needs table-layout: fixed and "the specified width of the table root is either a
        // <length-percentage>, min-content or fit-content".
        const size: CssValue | undefined = box.style.values["inline-size"];
        if (this.keyword(box.style, "table-layout") !== "fixed" || size === undefined) {
            return false;
        }
        if (size.kind === "ident") {
            return size.lower === "min-content" || size.lower === "fit-content";
        }
        return size.kind === "function" ? size.name === "fit-content" : true;
    }

    private tracks(box: ElementBox, grid: Grid): readonly [Float64Array, Float64Array] {
        // CSS 2 §17.5.2.2: a width given to a cell or column counts for both its minimum and maximum when larger.
        const limit: number | undefined = this.host.cellLimit(box);
        if (this.measured !== undefined && this.measured[0] === box && this.measured[2] === limit) {
            return this.measured[1];
        }
        const minimum: Float64Array = new Float64Array(grid.count);
        const maximum: Float64Array = new Float64Array(grid.count);
        const constrained: Uint8Array = new Uint8Array(grid.count);
        const originating: Uint8Array = new Uint8Array(grid.count);
        const percents: Float64Array = new Float64Array(grid.count);
        const hidden: Uint8Array = this.hiddenColumns(grid);
        const collapse: boolean = this.collapses(box);
        const tableFrame: number = this.sizes.frame(box.style);
        for (const origins of grid.cells) {
            for (const slot of origins) {
                if (hidden[slot.column] === 0) {
                    percents[slot.column] = Math.max(percents[slot.column], this.contribution(slot.cell.style));
                }
                const sizes: UsedSizes = this.sizes.of(slot.cell.style);
                // The edges of a cell are on the sides of its own writing mode, and the collapsed borders on those of the table.
                const frame: number = this.sizes.frame(slot.cell.style);
                const start: number = this.sizes.side(tableFrame, frame, BoxSizes.INLINE_START);
                const end: number = this.sizes.side(tableFrame, frame, BoxSizes.INLINE_END);
                const collapsed: [number, number, number, number] | undefined = collapse ? this.cellBorders(grid, slot) : undefined;
                const borders: number = collapsed !== undefined ? collapsed[BoxSizes.INLINE_START] + collapsed[BoxSizes.INLINE_END]
                    : (sizes.border === undefined ? 0 : sizes.border[start] + sizes.border[end]);
                const edges: number = borders + (sizes.padding === undefined ? 0 : sizes.padding[start] + sizes.padding[end]);
                // CSS Writing Modes 4 §7.3: a cell in an orthogonal flow gives the table its used block size as its contribution.
                const turned: boolean = this.sizes.isOrthogonal(tableFrame, frame);
                const content: readonly [number, number] = turned ? this.host.crossedContent(slot.cell) : this.host.contentSizes(slot.cell);
                const given: number | undefined = turned ? sizes.blockSize : sizes.inlineSize;
                const least: number = Math.max(content[0], given ?? 0, (turned ? sizes.minBlockSize : sizes.minInlineSize) ?? 0) + edges;
                // §7.3.3 and §7.3.2: in infinite inline space a cell's content is as wide as min(max-content, max(min-content, constraint)).
                const widest: number = limit === undefined || turned ? content[1] : Math.min(content[1], Math.max(content[0], limit - edges));
                const most: number = given === undefined ? Math.max(widest + edges, least) : least;
                originating[slot.column] = 1;
                minimum[slot.column] = Math.max(minimum[slot.column], least);
                maximum[slot.column] = Math.max(maximum[slot.column], most);
                constrained[slot.column] = given === undefined ? constrained[slot.column] : 1;
            }
        }
        if (grid.columns !== undefined) {
            for (const [column, element] of grid.columns) {
                const width: number | undefined = this.sizes.of(element.style).inlineSize;
                if (width !== undefined && column < grid.count) {
                    minimum[column] = Math.max(minimum[column], width);
                    maximum[column] = Math.max(minimum[column], width);
                    constrained[column] = 1;
                }
                if (column < grid.count && hidden[column] === 0) {
                    percents[column] = Math.max(percents[column], this.contribution(element.style));
                }
            }
        }
        if (grid.columnGroups !== undefined) {
            for (const [column, element] of grid.columnGroups) {
                if (column >= grid.count) {
                    continue;
                }
                const width: number | undefined = this.sizes.of(element.style).inlineSize;
                if (width !== undefined) {
                    minimum[column] = Math.max(minimum[column], width);
                    maximum[column] = Math.max(maximum[column], width);
                    constrained[column] = 1;
                }
                if (hidden[column] === 0) {
                    percents[column] = Math.max(percents[column], this.contribution(element.style));
                }
            }
        }
        // CSS Tables 3 §3.8.3: the intrinsic percentage width of a column is at most 100% minus that of the columns before it.
        let assigned: number = 0;
        for (let column: number = 0; column < grid.count; column++) {
            if (hidden[column] === 1) {
                minimum[column] = 0;
                maximum[column] = 0;
                percents[column] = 0;
                continue;
            }
            percents[column] = Math.max(0, Math.min(percents[column], 100 - assigned));
            assigned += percents[column];
        }
        // The widths of a table are asked for more than once while it is laid out, and measuring its cells is the costly part.
        this.measured = [box, [minimum, maximum], limit];
        this.constraints = [box, constrained, originating, percents, hidden];
        return this.measured[1];
    }

    private distributed(box: ElementBox, tracks: readonly [Float64Array, Float64Array], space: number): Float64Array {
        // CSS Tables 3 §3.9.3: four sizing-guesses, the used widths being the linear combination of the two that bound the assignable
        // width, or the max-content guess plus the excess width distributed by §3.9.3.2.
        const count: number = tracks[0].length;
        const flags: readonly [ElementBox, Uint8Array, Uint8Array, Float64Array, Uint8Array] = this.constraints !== undefined && this.constraints[0] === box ? this.constraints
            : [box, new Uint8Array(count), new Uint8Array(count).fill(1), new Float64Array(count), new Uint8Array(count)];
        const constrained: Uint8Array = flags[1];
        const percents: Float64Array = flags[3];
        const hidden: Uint8Array = flags[4];
        const guesses: Array<Float64Array> = [new Float64Array(count), new Float64Array(count), new Float64Array(count), new Float64Array(count)];
        const sums: Array<number> = [0, 0, 0, 0];
        for (let column: number = 0; column < count; column++) {
            if (hidden[column] === 1) {
                continue;
            }
            const minimum: number = tracks[0][column];
            const maximum: number = tracks[1][column];
            const percent: boolean = percents[column] > 0;
            const share: number = Math.max(percents[column] / 100 * space, minimum);
            guesses[0][column] = minimum;
            guesses[1][column] = percent ? share : minimum;
            guesses[2][column] = percent ? share : (constrained[column] === 1 ? maximum : minimum);
            guesses[3][column] = percent ? share : maximum;
            for (let guess: number = 0; guess < guesses.length; guess++) {
                sums[guess] += guesses[guess][column];
            }
        }
        if (space <= sums[0]) {
            return guesses[0];
        }
        if (space <= sums[3]) {
            let low: number = 0;
            while (low < 2 && space > sums[low + 1]) {
                low++;
            }
            const span: number = sums[low + 1] - sums[low];
            const weight: number = span > 0 ? (space - sums[low]) / span : 0;
            const widths: Float64Array = new Float64Array(count);
            for (let column: number = 0; column < count; column++) {
                widths[column] = guesses[low][column] + (guesses[low + 1][column] - guesses[low][column]) * weight;
            }
            return widths;
        }
        return this.excess(tracks[1], flags, guesses[3], space - sums[3]);
    }

    private excess(maximum: Float64Array, flags: readonly [ElementBox, Uint8Array, Uint8Array, Float64Array, Uint8Array], widths: Float64Array, extra: number): Float64Array {
        // CSS Tables 3 §3.9.3.2, the rules for distributing excess width to columns, in the order of the specification.
        const constrained: Uint8Array = flags[1];
        const originating: Uint8Array = flags[2];
        const percents: Float64Array = flags[3];
        const hidden: Uint8Array = flags[4];
        const rules: ReadonlyArray<(column: number) => boolean> = [
            (column: number): boolean => constrained[column] === 0 && originating[column] !== 0 && percents[column] === 0 && maximum[column] > 0,
            (column: number): boolean => constrained[column] === 0 && originating[column] !== 0 && percents[column] === 0,
            (column: number): boolean => constrained[column] !== 0 && percents[column] === 0 && maximum[column] > 0,
            (column: number): boolean => percents[column] > 0,
            (column: number): boolean => originating[column] !== 0,
            (): boolean => true
        ];
        const measures: ReadonlyArray<((column: number) => number) | undefined> = [
            (column: number): number => maximum[column], undefined, (column: number): number => maximum[column], (column: number): number => percents[column], undefined, undefined
        ];
        for (const [index, applies] of rules.entries()) {
            let count: number = 0;
            let total: number = 0;
            for (let column: number = 0; column < widths.length; column++) {
                if (hidden[column] === 0 && applies(column)) {
                    count++;
                    total += measures[index]?.(column) ?? 1;
                }
            }
            if (count === 0) {
                continue;
            }
            for (let column: number = 0; column < widths.length; column++) {
                if (hidden[column] === 0 && applies(column)) {
                    widths[column] += extra * (measures[index]?.(column) ?? 1) / total;
                }
            }
            break;
        }
        return widths;
    }

    private aligned(grid: Grid, offsets: Float64Array, gap: number): void {
        // CSS Text 4 §7.2: the alignment characters of a column are centered on one axis, and the keyword of the first such cell
        // slides the aligned contents inside the column.
        delete grid.shifts;
        const frame: number = this.sizes.frame(grid.table.style);
        const collapse: boolean = this.collapses(grid.table);
        const hidden: Uint8Array = this.hiddenColumns(grid);
        const columns: Map<number, Array<readonly [Slot, AlignedLine, number]>> = new Map<number, Array<readonly [Slot, AlignedLine, number]>>();
        for (const origins of grid.cells) {
            for (const slot of origins) {
                const character: string | undefined = this.characters.character(slot.cell.style);
                if (character === undefined || hidden[slot.column] === 1) {
                    continue;
                }
                const width: number = offsets[slot.column + 1] - offsets[slot.column] - gap;
                const edges: [number, number, number, number] | undefined = collapse ? this.cellBorders(grid, slot) : undefined;
                const fragment: BoxFragment = this.host.cell(slot.cell, frame, width, edges, undefined, this.chain(grid.table).start(slot.source, slot.number));
                const line: AlignedLine | undefined = this.characters.measure(fragment, character);
                if (line === undefined) {
                    continue;
                }
                const inner: number = fragment.inlineSize - (fragment.border?.[BoxSizes.INLINE_START] ?? 0) - (fragment.border?.[BoxSizes.INLINE_END] ?? 0)
                    - (fragment.padding?.[BoxSizes.INLINE_START] ?? 0) - (fragment.padding?.[BoxSizes.INLINE_END] ?? 0);
                const members: Array<readonly [Slot, AlignedLine, number]> = columns.get(slot.column) ?? [];
                members.push([slot, line, inner]);
                columns.set(slot.column, members);
            }
        }
        for (const members of columns.values()) {
            let axis: number = 0;
            let reach: number = 0;
            for (const member of members) {
                axis = Math.max(axis, member[1].before);
                reach = Math.max(reach, member[1].after);
            }
            const keyword: string = this.characters.keyword(members[0][0].cell.style);
            const slack: number = Math.max(0, members[0][2] - axis - reach);
            const lead: number = keyword === "left" || keyword === "start" ? 0 : (keyword === "center" ? slack / 2 : slack);
            grid.shifts ??= new Map<Slot, number>();
            for (const member of members) {
                grid.shifts.set(member[0], lead + axis - (member[1].start + member[1].before));
            }
        }
    }

    private hiddenColumns(grid: Grid): Uint8Array {
        // CSS 2 §17.5.5 and CSS Tables 3 §3.5.4: a column or column group with visibility: collapse removes its columns from the table.
        if (grid.hidden === undefined) {
            const result: Uint8Array = new Uint8Array(grid.count);
            for (let column: number = 0; column < grid.count; column++) {
                const element: ElementBox | undefined = grid.columns?.get(column);
                const group: ElementBox | undefined = grid.columnGroups?.get(column);
                if ((element !== undefined && this.keyword(element.style, "visibility") === "collapse") || (group !== undefined && this.keyword(group.style, "visibility") === "collapse")) {
                    result[column] = 1;
                }
            }
            grid.hidden = result;
        }
        return grid.hidden;
    }

    private liveColumns(grid: Grid): number {
        const hidden: Uint8Array = this.hiddenColumns(grid);
        let live: number = 0;
        for (let column: number = 0; column < grid.count; column++) {
            live += hidden[column] === 1 ? 0 : 1;
        }
        return live;
    }

    private fixedWidths(box: ElementBox, grid: Grid, space: number): Float64Array {
        // CSS 2 §17.5.2.1: a column takes the width of its column element, or else of its cell in the first row, and "Any
        // remaining columns equally divide the remaining horizontal table space".
        const widths: Float64Array = new Float64Array(grid.count).fill(Number.NaN);
        const collapse: boolean = this.collapses(box);
        const first: ReadonlyArray<Slot> = grid.cells[0] ?? [];
        const outer: (slot: Slot) => number | undefined = (slot: Slot): number | undefined => {
            const sizes: UsedSizes = this.sizes.of(slot.cell.style, space);
            const borders: [number, number, number, number] | undefined = collapse ? this.cellBorders(grid, slot) : sizes.border;
            return sizes.inlineSize === undefined ? undefined : sizes.inlineSize + (borders === undefined ? 0 : borders[BoxSizes.INLINE_START] + borders[BoxSizes.INLINE_END])
                + (sizes.padding === undefined ? 0 : sizes.padding[BoxSizes.INLINE_START] + sizes.padding[BoxSizes.INLINE_END]);
        };
        const hidden: Uint8Array = this.hiddenColumns(grid);
        for (let column: number = 0; column < grid.count; column++) {
            if (hidden[column] === 1) {
                widths[column] = 0;
                continue;
            }
            const element: ElementBox | undefined = grid.columns?.get(column);
            const cell: Slot | undefined = first[column];
            const width: number | undefined = element === undefined ? undefined : this.sizes.of(element.style, space).inlineSize;
            const given: number | undefined = width ?? (cell === undefined ? undefined : outer(cell));
            if (given !== undefined) {
                widths[column] = given;
            }
        }
        let used: number = 0;
        let open: number = 0;
        for (let column: number = 0; column < grid.count; column++) {
            if (Number.isNaN(widths[column])) {
                open++;
            } else {
                used += widths[column];
            }
        }
        for (let column: number = 0; column < grid.count; column++) {
            if (Number.isNaN(widths[column])) {
                widths[column] = Math.max(0, space - used) / open;
            } else if (open === 0 && used > 0) {
                widths[column] *= Math.max(space, used) / used;
            }
        }
        return widths;
    }

    private tableEdges(box: ElementBox, grid: Grid, sizes: UsedSizes, side: number): number {
        return this.collapses(box) ? this.outerBorder(box, grid, side) / 2 : this.sizes.edges(sizes, side);
    }

    private outerBorder(box: ElementBox, grid: Grid, side: number): number {
        // CSS 2 §17.6.2: the border of the table is as wide as the widest collapsed border along that edge.
        let width: number = grid.rows.length === 0 || grid.count === 0 ? this.sizes.border(box.style, side) : 0;
        const block: boolean = side === BoxSizes.BLOCK_START || side === BoxSizes.BLOCK_END;
        for (let index: number = 0; grid.rows.length > 0 && index < (block ? grid.count : grid.rows.length); index++) {
            const row: number = block ? (side === BoxSizes.BLOCK_START ? 0 : grid.rows.length - 1) : index;
            const column: number = block ? index : (side === BoxSizes.INLINE_START ? 0 : grid.count - 1);
            const winner: EdgeSource | undefined = this.edge(grid, row, column, side);
            width = Math.max(width, winner === undefined ? 0 : this.sizes.border(winner[0].style, winner[1]));
        }
        return width;
    }

    private cellBorders(grid: Grid, slot: Slot): [number, number, number, number] {
        const borders: [number, number, number, number] = [0, 0, 0, 0];
        for (let side: number = 0; side < SIDES; side++) {
            const winner: EdgeSource | undefined = this.edge(grid, slot.row, slot.column, side);
            borders[side] = winner === undefined ? 0 : this.sizes.border(winner[0].style, winner[1]) / 2;
        }
        return borders;
    }

    private collapsedBorders(grid: Grid, slot: Slot): CollapsedBorders {
        const borders: CollapsedBorders = {};
        const blockStart: EdgeSource | undefined = this.edge(grid, slot.row, slot.column, BoxSizes.BLOCK_START);
        const inlineEnd: EdgeSource | undefined = this.edge(grid, slot.row, slot.column, BoxSizes.INLINE_END);
        const blockEnd: EdgeSource | undefined = this.edge(grid, slot.row, slot.column, BoxSizes.BLOCK_END);
        const inlineStart: EdgeSource | undefined = this.edge(grid, slot.row, slot.column, BoxSizes.INLINE_START);
        if (blockStart !== undefined) {
            borders.blockStart = blockStart;
        }
        if (inlineEnd !== undefined) {
            borders.inlineEnd = inlineEnd;
        }
        if (blockEnd !== undefined) {
            borders.blockEnd = blockEnd;
        }
        if (inlineStart !== undefined) {
            borders.inlineStart = inlineStart;
        }
        if (slot.column + 1 >= grid.count) {
            borders.lastInline = true;
        }
        return borders;
    }

    private edge(grid: Grid, row: number, column: number, side: number): EdgeSource | undefined {
        // CSS Tables 3 §3.7.1.1: the borders on a section of the grid line are harmonized into one, whose winner is kept for each
        // slot and side.
        const slot: number = (row * grid.count + column) * SIDES + side;
        grid.resolved = grid.resolved ?? new Uint8Array(grid.rows.length * grid.count * SIDES);
        if (grid.resolved[slot] !== 0) {
            return grid.edges?.get(slot);
        }
        grid.resolved[slot] = 1;
        const candidates: Array<readonly [ElementBox, number, number]> = [];
        this.segment(grid, row, column, side, candidates);
        const winner: EdgeSource | undefined = this.winner(candidates);
        if (winner !== undefined) {
            grid.edges = grid.edges ?? new Map<number, EdgeSource>();
            grid.edges.set(slot, winner);
        }
        return winner;
    }

    private segment(grid: Grid, row: number, column: number, side: number, candidates: Array<readonly [ElementBox, number, number]>): void {
        const block: boolean = side === BoxSizes.BLOCK_START || side === BoxSizes.BLOCK_END;
        const before: boolean = side === BoxSizes.BLOCK_START || side === BoxSizes.INLINE_START;
        const opposite: number = (side + 2) % SIDES;
        // The neighbour across the edge, when there is one, sees the same edge from its other side.
        const farRow: number = block ? row + (before ? -1 : 1) : row;
        const farColumn: number = block ? column : column + (before ? -1 : 1);
        const inside: boolean = farRow >= 0 && farRow < grid.rows.length && farColumn >= 0 && farColumn < grid.count;
        this.candidate(candidates, side, CELL_ORIGIN, grid.cells[row][column]?.cell);
        this.candidate(candidates, opposite, CELL_ORIGIN, inside ? grid.cells[farRow][farColumn]?.cell : undefined);
        const group: ElementBox | undefined = grid.groups?.get(grid.rows[row]);
        const columnGroup: ElementBox | undefined = grid.columnGroups?.get(column);
        if (block) {
            const farGroup: ElementBox | undefined = inside ? grid.groups?.get(grid.rows[farRow]) : undefined;
            this.candidate(candidates, side, ROW_ORIGIN, grid.rows[row]);
            this.candidate(candidates, opposite, ROW_ORIGIN, inside ? grid.rows[farRow] : undefined);
            this.candidate(candidates, side, ROW_GROUP_ORIGIN, !inside || group !== farGroup ? group : undefined);
            this.candidate(candidates, opposite, ROW_GROUP_ORIGIN, group !== farGroup ? farGroup : undefined);
            this.candidate(candidates, side, COLUMN_ORIGIN, inside ? undefined : grid.columns?.get(column));
            this.candidate(candidates, side, COLUMN_GROUP_ORIGIN, inside ? undefined : columnGroup);
        } else {
            const farColumnGroup: ElementBox | undefined = inside ? grid.columnGroups?.get(farColumn) : undefined;
            this.candidate(candidates, side, COLUMN_ORIGIN, grid.columns?.get(column));
            this.candidate(candidates, opposite, COLUMN_ORIGIN, inside ? grid.columns?.get(farColumn) : undefined);
            this.candidate(candidates, side, COLUMN_GROUP_ORIGIN, !inside || columnGroup !== farColumnGroup ? columnGroup : undefined);
            this.candidate(candidates, opposite, COLUMN_GROUP_ORIGIN, columnGroup !== farColumnGroup ? farColumnGroup : undefined);
            this.candidate(candidates, side, ROW_ORIGIN, inside ? undefined : grid.rows[row]);
            this.candidate(candidates, side, ROW_GROUP_ORIGIN, inside ? undefined : group);
        }
        this.candidate(candidates, side, TABLE_ORIGIN, inside ? undefined : grid.table);
    }

    private candidate(candidates: Array<readonly [ElementBox, number, number]>, side: number, origin: number, box?: ElementBox): void {
        if (box !== undefined) {
            candidates.push([box, side, origin]);
        }
    }

    private winner(candidates: ReadonlyArray<readonly [ElementBox, number, number]>): EdgeSource | undefined {
        // CSS 2 §17.6.2.1: hidden suppresses the border; then the wider border wins, then the style in the order double,
        // solid, dashed, dotted, ridge, outset, groove, inset, then the cell, row, row group, column, column group and table.
        let best: EdgeSource | undefined;
        let bestWidth: number = 0;
        let bestStyle: number = -1;
        let bestOrigin: number = 0;
        for (const [box, side, origin] of candidates) {
            const style: string = this.sizes.borderStyle(box.style, side);
            if (style === "none") {
                continue;
            }
            if (style === "hidden") {
                return undefined;
            }
            const width: number = this.sizes.border(box.style, side);
            const rank: number = STYLE_RANKS.indexOf(style);
            if (width > bestWidth || (width === bestWidth && (rank > bestStyle || (rank === bestStyle && origin > bestOrigin)))) {
                best = [box, side];
                bestWidth = width;
                bestStyle = rank;
                bestOrigin = origin;
            }
        }
        return best;
    }

    private collapses(box: ElementBox): boolean {
        return this.keyword(box.style, "border-collapse") === "collapse";
    }

    private spacing(box: ElementBox): readonly [number, number] {
        // CSS 2 §17.6.1: border-spacing is the distance between the borders of adjoining cells, first in the inline axis.
        const value: CssValue | undefined = box.style.values["border-spacing"];
        if (value === undefined || this.collapses(box)) {
            return [0, 0];
        }
        const items: ReadonlyArray<CssValue> = value.kind === "list" ? value.items : [value];
        const across: number = this.sizes.pixels(items[0], 0);
        return [across, items.length > 1 ? this.sizes.pixels(items[1], 0) : across];
    }

    private side(side: number, sides?: readonly [number, number, number, number]): number {
        return sides === undefined ? 0 : sides[side];
    }

    private keyword(style: ComputedStyle, property: string): string {
        const value: CssValue | undefined = style.values[property];
        return value !== undefined && value.kind === "ident" ? value.lower : "";
    }
}
