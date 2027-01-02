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
import type { BoxFragment, BreakToken } from "./Fragment.js";
import { GapSegments } from "./GapSegments.js";

export interface Breakable {
    key: number;
    box: ElementBox;
    fragment: BoxFragment;
    after: number;
    stretched: boolean;
    lay: (space: number | undefined, token: BreakToken | undefined) => BoxFragment;
}

interface LineCut {
    placed: Array<readonly [Breakable, BoxFragment, number, BreakToken]>;
    bottom: number;
    was: number;
    broken: boolean;
}

const TOLERANCE: number = 0.001;
const FORCED: ReadonlySet<string> = new Set<string>(["page", "left", "right", "recto", "verso", "column", "always", "region"]);

export class ItemBreaks {

    private readonly host: BlockLayout;

    constructor(host: BlockLayout) {
        this.host = host;
    }

    cut(flows: ReadonlyArray<ReadonlyArray<ReadonlyArray<Breakable>>>, result: FlexResult, room: number | undefined,
        incoming: ReadonlyArray<BreakToken | undefined> | undefined): Map<number, BoxFragment> {
        // CSS Fragmentation 4 §2.1: each flow is fragmented on its own; its lines follow one another, the items of a line being parallel flows.
        const tokens: Array<BreakToken | undefined> = incoming === undefined ? [] : [...incoming];
        const kept: Map<number, BoxFragment> = new Map<number, BoxFragment>();
        const originals: Set<BoxFragment> = new Set<BoxFragment>();
        const replaced: Map<BoxFragment, BoxFragment> = new Map<BoxFragment, BoxFragment>();
        let broken: boolean = false;
        let forced: string | undefined;
        let extent: number = 0;
        let origin: number | undefined;
        for (const flow of flows) {
            for (const line of flow) {
                for (const item of line) {
                    originals.add(item.fragment);
                }
            }
            let first: number = 0;
            while (first < flow.length && flow[first].every((item: Breakable): boolean => tokens[item.key]?.ended === true)) {
                first++;
            }
            if (first === flow.length) {
                continue;
            }
            const start: number = incoming === undefined ? 0 : this.reached(flow[first], tokens);
            origin = origin === undefined ? start : Math.min(origin, start);
            const cuts: Array<LineCut> = [];
            let shift: number = -start;
            for (let index: number = first; index < flow.length; index++) {
                const type: string | undefined = index > first ? this.forcedBreak(flow[index - 1], flow[index]) : undefined;
                if (type !== undefined) {
                    forced = type;
                    break;
                }
                const cut: LineCut | undefined = this.cutLine(flow[index], tokens, shift, room, index === first, incoming !== undefined);
                if (cut === undefined) {
                    // CSS Fragmentation 4 §4.4: an unforced break is not taken where break-before or break-after avoid it, while another one can be.
                    let end: number = index;
                    while (end > first && this.keptTogether(flow[end - 1], flow[end])) {
                        end--;
                    }
                    if (end > first) {
                        cuts.length = end - first;
                    }
                    break;
                }
                cuts.push(cut);
                if (cut.broken) {
                    break;
                }
                shift = cut.bottom - cut.was;
            }
            let bottom: number = 0;
            for (const cut of cuts) {
                bottom = Math.max(bottom, cut.bottom);
                for (const [item, fragment, block, token] of cut.placed) {
                    fragment.block = block;
                    kept.set(item.key, fragment);
                    replaced.set(item.fragment, fragment);
                    tokens[item.key] = token;
                }
            }
            const unfinished: boolean = flow.some((line: ReadonlyArray<Breakable>): boolean => line.some((item: Breakable): boolean => tokens[item.key]?.ended !== true));
            broken = broken || unfinished;
            // What overflows the container takes no room in the flow; only what breaking added makes it longer.
            extent = Math.max(extent, unfinished ? bottom : result.extent + shift);
        }
        const children: Array<BoxFragment> = [];
        for (const child of result.children) {
            const fragment: BoxFragment | undefined = originals.has(child) ? replaced.get(child) : child;
            if (fragment !== undefined) {
                children.push(fragment);
            }
        }
        result.children = children;
        result.extent = extent;
        result.items = tokens;
        GapSegments.clip(result, origin ?? 0, (origin ?? 0) + extent);
        if (broken) {
            result.broken = tokens.filter((token: BreakToken | undefined): boolean => token?.ended === true).length;
            if (forced !== undefined) {
                result.forced = forced;
            }
        }
        return kept;
    }

    private reached(line: ReadonlyArray<Breakable>, tokens: ReadonlyArray<BreakToken | undefined>): number {
        // How far down the whole layout the earlier fragments went, in the line that goes on.
        let spent: number | undefined;
        let top: number = Number.POSITIVE_INFINITY;
        for (const item of line) {
            const token: BreakToken | undefined = tokens[item.key];
            if (token?.ended === true) {
                continue;
            }
            top = Math.min(top, item.fragment.block);
            if (token !== undefined) {
                spent = Math.max(spent ?? 0, item.fragment.block + (token.spent ?? 0));
            }
        }
        return spent ?? top;
    }

    private cutLine(line: ReadonlyArray<Breakable>, tokens: ReadonlyArray<BreakToken | undefined>, shift: number, room: number | undefined,
        first: boolean, resumed: boolean): LineCut | undefined {
        // What of one line goes in this fragment, or nothing when the whole line goes to the next one.
        const open: Array<Breakable> = line.filter((item: Breakable): boolean => tokens[item.key]?.ended !== true);
        const top: number = Math.min(...open.map((item: Breakable): number => item.fragment.block)) + shift;
        if (!first && room !== undefined && top >= room - TOLERANCE) {
            return undefined;
        }
        const cut: LineCut = { placed: [], bottom: 0, was: 0, broken: false };
        const relaid: Array<readonly [Breakable, BoxFragment, number]> = [];
        for (const item of open) {
            const fragment: BoxFragment = item.fragment;
            const token: BreakToken | undefined = tokens[item.key];
            cut.was = Math.max(cut.was, fragment.block + fragment.blockSize + item.after);
            const block: number = token !== undefined ? 0 : (resumed ? Math.max(0, fragment.block + shift) : fragment.block + shift);
            if (token === undefined && (room === undefined || block + fragment.blockSize <= room + TOLERANCE)) {
                cut.placed.push([item, fragment, block, this.ended(item.box)]);
                cut.bottom = Math.max(cut.bottom, block + fragment.blockSize + item.after);
                continue;
            }
            if (room !== undefined && block >= room - TOLERANCE) {
                cut.broken = true;
                continue;
            }
            const space: number | undefined = room === undefined ? undefined : room - block;
            const laid: BoxFragment = item.lay(space, token);
            const overflows: boolean = space !== undefined && this.host.overflowed(laid.token);
            const unwanted: boolean = overflows || (laid.token !== undefined && this.host.avoidsBreak(this.keyword(item.box, "break-inside")));
            if (!first && (unwanted || (laid.token === undefined && space !== undefined && laid.blockSize > space + TOLERANCE))) {
                return undefined;
            }
            if (unwanted && !resumed && this.host.restartBreak()) {
                // The layout starts again with the break before the container, so this pass keeps the item whole.
                cut.placed.push([item, fragment, block, this.ended(item.box)]);
                cut.bottom = Math.max(cut.bottom, block + fragment.blockSize + item.after);
                continue;
            }
            laid.inline = fragment.inline;
            if (laid.token === undefined) {
                cut.placed.push([item, laid, block, this.ended(item.box)]);
            } else {
                cut.broken = true;
                cut.placed.push([item, laid, block, { ...laid.token, spent: (token?.spent ?? 0) + (space ?? 0) }]);
            }
            cut.bottom = Math.max(cut.bottom, block + laid.blockSize + item.after);
            relaid.push([item, laid, block]);
        }
        if (cut.broken && room !== undefined) {
            cut.bottom = Math.max(cut.bottom, room);
        }
        // CSS Flexbox 1 §12.1 and CSS Grid 1 §13.2: an item stretched to the end of its line stays stretched in each fragment of it.
        for (const [item, fragment, block] of relaid) {
            if (item.stretched && item.fragment.block + item.fragment.blockSize + item.after >= cut.was - TOLERANCE) {
                fragment.blockSize = Math.max(fragment.blockSize, cut.bottom - block - item.after);
            }
        }
        return cut;
    }

    private ended(box: ElementBox): BreakToken {
        return { box, consumed: 0, child: box.children.length, sequence: box.inline?.length ?? 0, ended: true };
    }

    private keyword(box: ElementBox, property: string): string {
        const value: CssValue | undefined = box.style.values[property];
        return value !== undefined && value.kind === "ident" ? value.lower : "";
    }

    private keptTogether(before: ReadonlyArray<Breakable>, after: ReadonlyArray<Breakable>): boolean {
        return before.some((item: Breakable): boolean => this.host.avoidsBreak(this.keyword(item.box, "break-after")))
            || after.some((item: Breakable): boolean => this.host.avoidsBreak(this.keyword(item.box, "break-before")));
    }

    private forcedBreak(before: ReadonlyArray<Breakable>, after: ReadonlyArray<Breakable>): string | undefined {
        const values: Array<string> = [...after.map((item: Breakable): string => this.keyword(item.box, "break-before")),
            ...before.map((item: Breakable): string => this.keyword(item.box, "break-after"))];
        return values.find((value: string): boolean => FORCED.has(value));
    }
}
