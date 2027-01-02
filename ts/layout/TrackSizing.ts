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
import type { BoxSizes } from "./BoxSizes.js";

export interface TrackSize {
    minKind: string;
    minValue: number;
    maxKind: string;
    maxValue: number;
    formula?: CssValue;
}

export interface Track {
    size: TrackSize;
    base: number;
    limit: number;
    flex: number;
    collapsed: boolean;
    min: string;
    max: string;
    argument: number;
    growable: boolean;
}

export interface TrackItems<Item> {
    range: (item: Item) => readonly [number, number];
    minimum: (item: Item, spanned: ReadonlyArray<Track>) => number;
    content: (item: Item, kind: number) => number;
}

export interface TrackSpace {
    available?: number;
    minimum?: number;
    maximum?: number;
    constraint?: number;
    gap: number;
    stretch: boolean;
}

interface Phase<Item> {
    base: boolean;
    affects: (track: Track) => boolean;
    size: (item: Item, spanned: ReadonlyArray<Track>) => number;
    beyond: (track: Track) => boolean;
}

const INTRINSIC_MAXIMUMS: ReadonlySet<string> = new Set<string>(["auto", "min-content", "max-content", "fit-content"]);
const MAX_CONTENT_MAXIMUMS: ReadonlySet<string> = new Set<string>(["auto", "max-content", "fit-content"]);
const TOLERANCE: number = 0.001;

export class TrackSizing {

    static readonly MIN_CONTENT: number = 1;
    static readonly MAX_CONTENT: number = 2;

    private readonly sizes: BoxSizes;

    constructor(sizes: BoxSizes) {
        this.sizes = sizes;
    }

    initialize(track: Track, available: number | undefined): void {
        // CSS Grid 2 §12.2 and §12.4: a percentage with nothing to refer to behaves as auto, and so does a flexible minimum.
        const size: TrackSize = track.size;
        const known: (kind: string) => boolean = (kind: string): boolean => kind === "length" || (kind === "percent" && available !== undefined);
        track.flex = size.maxKind === "flex" ? size.maxValue : 0;
        track.min = known(size.minKind) ? "fixed" : (size.minKind === "percent" || size.minKind === "flex" ? "auto" : size.minKind);
        track.max = known(size.maxKind) ? "fixed" : (size.maxKind === "percent" ? "auto" : size.maxKind);
        track.argument = Number.POSITIVE_INFINITY;
        if (size.maxKind === "fit-content") {
            const relative: boolean = size.formula !== undefined || size.maxValue < 0;
            if (!relative) {
                track.argument = size.maxValue;
            } else if (available !== undefined) {
                track.argument = size.formula !== undefined ? this.sizes.pixels(size.formula, available) : available * -size.maxValue / 100;
            }
        }
        track.base = track.min === "fixed" ? this.fixed(size, size.minKind, size.minValue, available) : 0;
        track.limit = track.max === "fixed" ? this.fixed(size, size.maxKind, size.maxValue, available) : Number.POSITIVE_INFINITY;
        track.limit = Math.max(track.limit, track.base);
        track.growable = false;
    }

    private fixed(size: TrackSize, kind: string, value: number, available: number | undefined): number {
        if (kind === "length") {
            return value;
        }
        const basis: number = available ?? 0;
        return Math.max(0, size.formula !== undefined ? this.sizes.pixels(size.formula, basis) : basis * value / 100);
    }

    size<Item>(tracks: ReadonlyArray<Track>, items: ReadonlyArray<Item>, access: TrackItems<Item>, space: TrackSpace): void {
        // CSS Grid 2 §12.3: initialize the tracks, resolve the intrinsic sizes, maximize the tracks, expand the flexible ones, stretch the auto ones.
        this.intrinsic(tracks, items, access, space);
        const live: Array<Track> = tracks.filter((track: Track): boolean => !track.collapsed);
        for (const track of tracks) {
            if (!Number.isFinite(track.limit)) {
                track.limit = track.base;
            }
        }
        const gaps: number = live.length > 1 ? (live.length - 1) * space.gap : 0;
        this.maximize(live, gaps, space);
        this.flexible(tracks, items, access, live, gaps, space);
        // §12.8: auto tracks take the definite free space, or what a minimum size of the container leaves.
        const target: number | undefined = space.available ?? space.minimum;
        if (space.stretch && target !== undefined) {
            const free: number = target - gaps - this.total(live);
            const automatic: Array<Track> = live.filter((track: Track): boolean => track.max === "auto");
            if (free > TOLERANCE) {
                for (const track of automatic) {
                    track.base += free / automatic.length;
                }
            }
        }
    }

    private total(tracks: ReadonlyArray<Track>): number {
        return tracks.reduce((sum: number, track: Track): number => sum + track.base, 0);
    }

    private intrinsic<Item>(tracks: ReadonlyArray<Track>, items: ReadonlyArray<Item>, access: TrackItems<Item>, space: TrackSpace): void {
        // §12.5: items by their span, those that cross no flexible track first; then all that cross one, sharing among the flexible tracks only.
        const spanned: (item: Item) => Array<Track> = (item: Item): Array<Track> => {
            const range: readonly [number, number] = access.range(item);
            return tracks.slice(range[0], range[1]).filter((track: Track): boolean => !track.collapsed);
        };
        const groups: Map<number, Array<Item>> = new Map<number, Array<Item>>();
        const crossing: Array<Item> = [];
        for (const item of items) {
            const among: Array<Track> = spanned(item);
            if (among.some((track: Track): boolean => track.flex > 0)) {
                crossing.push(item);
            } else if (among.length > 0) {
                const group: Array<Item> = groups.get(among.length) ?? [];
                group.push(item);
                groups.set(among.length, group);
            }
        }
        const content: (item: Item, among: ReadonlyArray<Track>, kind: number) => number = (item: Item, among: ReadonlyArray<Track>, kind: number): number => {
            // The limited contribution: no more than the fixed maximums of the tracks, and no less than the minimum contribution.
            let limit: number = (among.length - 1) * space.gap;
            for (const track of among) {
                limit += track.max === "fixed" ? track.limit : (track.max === "fit-content" ? track.argument : Number.POSITIVE_INFINITY);
            }
            return Math.max(Math.min(access.content(item, kind), limit), access.minimum(item, among));
        };
        const intrinsicMaximum: (track: Track) => boolean = (track: Track): boolean => INTRINSIC_MAXIMUMS.has(track.max);
        const maxContentMaximum: (track: Track) => boolean = (track: Track): boolean => MAX_CONTENT_MAXIMUMS.has(track.max);
        const phases: Array<Phase<Item>> = [{
            base: true, affects: (track: Track): boolean => track.min !== "fixed", beyond: intrinsicMaximum,
            size: (item: Item, among: ReadonlyArray<Track>): number => space.constraint === undefined ? access.minimum(item, among) : content(item, among, TrackSizing.MIN_CONTENT)
        }, {
            base: true, affects: (track: Track): boolean => track.min === "min-content" || track.min === "max-content", beyond: intrinsicMaximum,
            size: (item: Item): number => access.content(item, TrackSizing.MIN_CONTENT)
        }];
        if (space.constraint === TrackSizing.MAX_CONTENT) {
            phases.push({
                base: true, affects: (track: Track): boolean => track.min === "auto" || track.min === "max-content", beyond: maxContentMaximum,
                size: (item: Item, among: ReadonlyArray<Track>): number => content(item, among, TrackSizing.MAX_CONTENT)
            });
        }
        phases.push({
            base: true, affects: (track: Track): boolean => track.min === "max-content", beyond: maxContentMaximum,
            size: (item: Item): number => access.content(item, TrackSizing.MAX_CONTENT)
        }, {
            base: false, affects: intrinsicMaximum, beyond: intrinsicMaximum, size: (item: Item): number => access.content(item, TrackSizing.MIN_CONTENT)
        }, {
            base: false, affects: maxContentMaximum, beyond: intrinsicMaximum, size: (item: Item): number => access.content(item, TrackSizing.MAX_CONTENT)
        });
        const ordered: Array<Array<Item>> = [...groups.keys()].sort((a: number, b: number): number => a - b).map((count: number): Array<Item> => groups.get(count) as Array<Item>);
        for (const group of ordered) {
            this.accommodate(phases, group, spanned, space.gap, false);
        }
        this.accommodate(phases, crossing, spanned, space.gap, true);
    }

    private accommodate<Item>(phases: ReadonlyArray<Phase<Item>>, items: ReadonlyArray<Item>, spanned: (item: Item) => Array<Track>, gap: number, flexible: boolean): void {
        const grown: Set<Track> = new Set<Track>();
        for (const phase of phases) {
            // §12.5.1: the planned increase of a track is the largest that any one item asks of it, so that the order of the items does not count.
            const planned: Map<Track, number> = new Map<Track, number>();
            const current: (track: Track) => number = (track: Track): number => phase.base || !Number.isFinite(track.limit) ? track.base : track.limit;
            for (const item of items) {
                const among: Array<Track> = spanned(item);
                const affected: Array<Track> = among.filter((track: Track): boolean => phase.affects(track) && (!flexible || track.flex > 0));
                if (affected.length === 0) {
                    continue;
                }
                let extra: number = phase.size(item, among) - (among.length - 1) * gap;
                for (const track of among) {
                    extra -= current(track);
                }
                extra = Math.max(0, extra);
                const incurred: Map<Track, number> = new Map<Track, number>();
                if (flexible) {
                    const sum: number = affected.reduce((total: number, track: Track): number => total + track.flex, 0);
                    for (const track of affected) {
                        incurred.set(track, extra * (sum >= 1 ? track.flex / sum : track.flex + (1 - sum) / affected.length));
                    }
                } else {
                    const limit: (track: Track) => number = (track: Track): number => {
                        if (phase.base) {
                            return Math.min(track.limit, track.argument);
                        }
                        if (Number.isFinite(track.limit) && !track.growable) {
                            return track.limit;
                        }
                        return track.argument;
                    };
                    extra = this.share(affected, incurred, extra, current, limit);
                    extra = this.share(among.filter((track: Track): boolean => !affected.includes(track)), incurred, extra, current, limit);
                    if (extra > TOLERANCE) {
                        let chosen: Array<Track> = affected.filter(phase.beyond);
                        chosen = chosen.length === 0 && phase.base ? affected : chosen;
                        this.share(chosen, incurred, extra, current, (track: Track): number => track.argument);
                    }
                }
                for (const track of affected) {
                    planned.set(track, Math.max(planned.get(track) ?? 0, incurred.get(track) ?? 0));
                }
            }
            for (const [track, increase] of planned) {
                if (phase.base) {
                    track.base += increase;
                    track.limit = Math.max(track.limit, track.base);
                } else if (Number.isFinite(track.limit)) {
                    track.limit += increase;
                } else {
                    track.limit = track.base + increase;
                    track.growable = true;
                    grown.add(track);
                }
            }
        }
        for (const track of grown) {
            track.growable = false;
        }
    }

    private share(tracks: ReadonlyArray<Track>, incurred: Map<Track, number>, space: number, current: (track: Track) => number,
        limit: (track: Track) => number): number {
        // Equal shares, a track being frozen when it reaches its limit; the result is what is left.
        const room: (track: Track) => number = (track: Track): number => limit(track) - current(track) - (incurred.get(track) ?? 0);
        let rest: number = space;
        let open: Array<Track> = tracks.filter((track: Track): boolean => room(track) > TOLERANCE);
        while (rest > TOLERANCE && open.length > 0) {
            const each: number = rest / open.length;
            for (const track of open) {
                const grant: number = Math.min(each, room(track));
                incurred.set(track, (incurred.get(track) ?? 0) + grant);
                rest -= grant;
            }
            open = open.filter((track: Track): boolean => room(track) > TOLERANCE);
        }
        return rest;
    }

    private maximize(live: ReadonlyArray<Track>, gaps: number, space: TrackSpace): void {
        // §12.6: the free space is infinite under a max-content constraint, which an automatic size is, and zero under a min-content one.
        const before: Array<number> = live.map((track: Track): number => track.base);
        const grow: (free: number) => void = (free: number): void => {
            const incurred: Map<Track, number> = new Map<Track, number>();
            this.share(live, incurred, free, (track: Track): number => track.base, (track: Track): number => track.limit);
            for (const [track, increase] of incurred) {
                track.base += increase;
            }
        };
        if (space.available !== undefined) {
            grow(space.available - gaps - this.total(live));
            return;
        }
        if (space.constraint === TrackSizing.MIN_CONTENT) {
            return;
        }
        for (const track of live) {
            track.base = Math.max(track.base, track.limit);
        }
        if (space.maximum !== undefined && this.total(live) + gaps > space.maximum) {
            live.forEach((track: Track, index: number): void => { track.base = before[index]; });
            grow(space.maximum - gaps - this.total(live));
        }
    }

    private flexible<Item>(tracks: ReadonlyArray<Track>, items: ReadonlyArray<Item>, access: TrackItems<Item>, live: ReadonlyArray<Track>, gaps: number, space: TrackSpace): void {
        // §12.7: the used flex fraction.
        const flexible: Array<Track> = live.filter((track: Track): boolean => track.flex > 0);
        if (flexible.length === 0 || (space.available === undefined && space.constraint === TrackSizing.MIN_CONTENT)) {
            return;
        }
        let fraction: number = 0;
        if (space.available !== undefined) {
            fraction = space.available - gaps - this.total(live) > TOLERANCE ? this.fraction(live, space.available, space.gap) : 0;
        } else {
            for (const track of flexible) {
                fraction = Math.max(fraction, track.flex > 1 ? track.base / track.flex : track.base);
            }
            for (const item of items) {
                const range: readonly [number, number] = access.range(item);
                const crossed: Array<Track> = tracks.slice(range[0], range[1]).filter((track: Track): boolean => !track.collapsed);
                if (crossed.some((track: Track): boolean => track.flex > 0)) {
                    fraction = Math.max(fraction, this.fraction(crossed, access.content(item, TrackSizing.MAX_CONTENT), space.gap));
                }
            }
            const used: number = live.reduce((sum: number, track: Track): number => sum + Math.max(track.base, fraction * track.flex), gaps);
            if (space.minimum !== undefined && used < space.minimum) {
                fraction = this.fraction(live, space.minimum, space.gap);
            } else if (space.maximum !== undefined && used > space.maximum) {
                fraction = this.fraction(live, space.maximum, space.gap);
            }
        }
        for (const track of flexible) {
            track.base = Math.max(track.base, fraction * track.flex);
        }
    }

    private fraction(tracks: ReadonlyArray<Track>, fill: number, gap: number): number {
        // §12.7.1: the size of an fr, a track whose base is larger than its share being treated as inflexible.
        let leftover: number = fill - (tracks.length - 1) * gap;
        for (const track of tracks) {
            leftover -= track.flex > 0 ? 0 : track.base;
        }
        let open: Array<Track> = tracks.filter((track: Track): boolean => track.flex > 0);
        while (open.length > 0) {
            const sum: number = open.reduce((total: number, track: Track): number => total + track.flex, 0);
            const size: number = Math.max(0, leftover) / Math.max(1, sum);
            const inflexible: Array<Track> = open.filter((track: Track): boolean => track.flex * size < track.base - TOLERANCE);
            if (inflexible.length === 0) {
                return size;
            }
            for (const track of inflexible) {
                leftover -= track.base;
            }
            open = open.filter((track: Track): boolean => !inflexible.includes(track));
        }
        return 0;
    }
}
