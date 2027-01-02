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

import type { ElementBox } from "../pdf/BoxTree.js";
import type { BlockLayout } from "./BlockLayout.js";
import type { BoxFragment, BreakToken } from "./Fragment.js";

export class FragmentChain {

    private readonly host: BlockLayout;
    private readonly highest: Map<ElementBox, number> = new Map<ElementBox, number>();
    private readonly starts: Map<ElementBox, Array<BreakToken | undefined>> = new Map<ElementBox, Array<BreakToken | undefined>>();
    private readonly wanted: Map<ElementBox, number> = new Map<ElementBox, number>();

    constructor(host: BlockLayout) {
        this.host = host;
    }

    boxes(source: ElementBox): Array<readonly [ElementBox, number]> {
        if (this.host.fragments === undefined || !this.host.fragmentBox(source)) {
            return [[source, 1]];
        }
        const result: Array<readonly [ElementBox, number]> = [];
        let last: number | undefined = this.highest.get(source);
        if (last === undefined) {
            const first: readonly [ElementBox, BreakToken | undefined, number] | undefined = this.host.styledBox(source, 1, undefined);
            if (first === undefined) {
                return result;
            }
            last = first[2];
            this.highest.set(source, last);
        }
        for (let number: number = 1; number <= last; number++) {
            const variant: ElementBox | null = this.host.fragments(source, number);
            if (variant !== null) {
                result.push([variant, number]);
            }
        }
        return result;
    }

    follows(source: ElementBox): boolean {
        return this.highest.has(source);
    }

    start(source: ElementBox, number: number): BreakToken | undefined {
        return this.starts.get(source)?.[number];
    }

    record(source: ElementBox, number: number, fragment: BoxFragment): void {
        const last: number | undefined = this.highest.get(source);
        if (last === undefined) {
            return;
        }
        let list: Array<BreakToken | undefined> | undefined = this.starts.get(source);
        if (list === undefined) {
            list = [];
            this.starts.set(source, list);
        }
        const token: BreakToken | undefined = fragment.token;
        if (token?.continues !== true) {
            // A box already made after this one has nothing left, and without a token it would repeat the whole content.
            const empty: readonly [ElementBox, BreakToken | undefined, number] | undefined = number < last
                ? this.host.styledBox(source, number + 1, undefined) : undefined;
            if (empty !== undefined) {
                list[empty[2]] = { box: empty[0], consumed: 0, child: empty[0].children.length, sequence: empty[0].inline?.length ?? 0, ended: true };
            }
            return;
        }
        delete fragment.token;
        const next: readonly [ElementBox, BreakToken | undefined, number] | undefined = this.host.styledBox(source, number + 1, token);
        if (next === undefined) {
            return;
        }
        const before: BreakToken | undefined = list[number];
        if (next[2] > last && (before === undefined || FragmentChain.reached(before) !== FragmentChain.reached(token))) {
            this.wanted.set(source, next[2]);
        }
        list[next[2]] = { ...(next[1] as BreakToken), consumed: 0 };
    }

    grow(): boolean {
        if (this.wanted.size === 0) {
            return false;
        }
        for (const [source, number] of this.wanted) {
            this.highest.set(source, number);
        }
        this.wanted.clear();
        return true;
    }

    static reached(token: BreakToken): string {
        let where: string = "";
        for (let level: BreakToken | undefined = token; level !== undefined; level = level.inner) {
            where += level.child + ":" + level.sequence + ":" + (level.line ?? -1) + ";";
        }
        return where;
    }
}
