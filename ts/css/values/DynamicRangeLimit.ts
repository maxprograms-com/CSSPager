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

import type { CssValue } from "./CssValue.js";

const MIX: string = "dynamic-range-limit-mix";
const LIMITS: ReadonlyArray<string> = ["standard", "constrained", "no-limit"];
const INITIAL: string = "no-limit";
const PRECISION: number = 1000000;

export class DynamicRangeLimit {

    static computed(value: CssValue): CssValue {
        // CSS Color HDR 1 §3.3: a mix computes to one keyword, or to the shares of the three keywords in this order.
        if (value.kind !== "function" || value.name !== MIX) {
            return value;
        }
        const shares: ReadonlyArray<number> | undefined = DynamicRangeLimit.shares(value);
        if (shares === undefined) {
            return value;
        }
        const whole: number = shares.findIndex((share: number) => share === 100);
        if (whole >= 0) {
            return DynamicRangeLimit.keyword(LIMITS[whole]);
        }
        const parts: Array<CssValue> = [];
        shares.forEach((share: number, index: number) => {
            if (share > 0) {
                parts.push({ kind: "list", separator: "space", items: [DynamicRangeLimit.keyword(LIMITS[index]), { kind: "percentage", value: share }] });
            }
        });
        return parts.length === 0 ? DynamicRangeLimit.keyword(INITIAL) : { ...value, args: parts };
    }

    private static shares(value: CssValue): ReadonlyArray<number> | undefined {
        if (value.kind === "ident") {
            const index: number = LIMITS.indexOf(value.lower);
            return index < 0 ? undefined : LIMITS.map((_limit: string, at: number) => at === index ? 100 : 0);
        }
        if (value.kind !== "function" || value.name !== MIX) {
            return undefined;
        }
        const mixed: Array<number> = [0, 0, 0];
        let total: number = 0;
        for (const parameter of value.args) {
            const items: ReadonlyArray<CssValue> = parameter.kind === "list" ? parameter.items : [parameter];
            let weight: number | undefined;
            let own: ReadonlyArray<number> | undefined;
            for (const item of items) {
                if (item.kind === "percentage") {
                    weight = item.value;
                } else {
                    own = DynamicRangeLimit.shares(item);
                }
            }
            if (weight === undefined || own === undefined) {
                return undefined;
            }
            total += weight;
            for (let index: number = 0; index < mixed.length; index++) {
                mixed[index] += own[index] * weight;
            }
        }
        return mixed.map((sum: number) => total === 0 ? 0 : Math.round(sum / total * PRECISION) / PRECISION);
    }

    private static keyword(name: string): CssValue {
        return { kind: "ident", name, lower: name };
    }
}
