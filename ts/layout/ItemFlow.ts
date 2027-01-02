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

export class ItemFlow {

    static direction(values: Readonly<Record<string, CssValue>>): string | undefined {
        // CSS Grid 3 §2.2: item-track is another name of item-direction, and auto leaves the direction to the layout mode.
        // Both properties carry their initial value auto when unset, so the first one that is not auto decides.
        const words: ReadonlyArray<string> = [ItemFlow.words(values["item-track"])[0], ItemFlow.words(values["item-direction"])[0]].filter((word: string | undefined): boolean => word !== undefined && word !== "auto") as ReadonlyArray<string>;
        return words[0];
    }

    static wrap(values: Readonly<Record<string, CssValue>>): readonly [string | undefined, boolean] {
        // CSS Grid 3 §2.3: wrap-reverse computes to wrap reverse; the first member is wrap, nowrap or undefined for auto, the second is reverse.
        const words: ReadonlyArray<string> = ItemFlow.words(values["item-cross"]).concat(ItemFlow.words(values["item-wrap"]));
        const reverse: boolean = words.includes("reverse") || words.includes("wrap-reverse");
        if (words.includes("wrap") || words.includes("wrap-reverse")) {
            return ["wrap", reverse];
        }
        return [words.includes("nowrap") ? "nowrap" : undefined, reverse];
    }

    static pack(values: Readonly<Record<string, CssValue>>): readonly [boolean, boolean] {
        const words: ReadonlyArray<string> = ItemFlow.words(values["item-pack"]);
        return [words.includes("dense"), words.includes("balance")];
    }

    static gridFlow(values: Readonly<Record<string, CssValue>>, base: ReadonlyArray<string>): ReadonlyArray<string> {
        // CSS Grid 3 §2.2 and §2.4: item-direction names the axis that items are placed along, and item-pack dense is grid-auto-flow dense.
        const result: Array<string> = [...base];
        const direction: string | undefined = ItemFlow.direction(values);
        if (direction !== undefined) {
            const axis: string = direction.startsWith("column") ? "column" : "row";
            const kept: Array<string> = result.filter((word: string): boolean => word !== "row" && word !== "column");
            kept.push(axis);
            result.length = 0;
            result.push(...kept);
        }
        if (ItemFlow.pack(values)[0] && !result.includes("dense")) {
            result.push("dense");
        }
        return result;
    }

    private static words(value: CssValue | undefined): Array<string> {
        if (value === undefined) {
            return [];
        }
        if (value.kind === "ident") {
            return [value.lower];
        }
        const result: Array<string> = [];
        if (value.kind === "list") {
            for (const item of value.items) {
                if (item.kind === "ident") {
                    result.push(item.lower);
                }
            }
        }
        return result;
    }
}
