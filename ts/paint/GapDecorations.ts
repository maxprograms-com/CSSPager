/*******************************************************************************
 * Copyright (c) 2026 Maxprograms. All rights reserved.
 *
 * Licensed under the Business Source License 1.1 (the "License");
 * you may not use this file except in compliance with the License.
 *
 * Change Date: 2030-11-01
 * Change License: Mozilla Public License, v. 2.0
 *
 * Additional Use Grant:
 * You may make production use of the Licensed Work for personal use,
 * educational use, and academic research. "Personal use" means use by an
 * individual for their own purposes, and not on behalf of an employer, client
 * or other organization. You may also make production use of the Licensed Work
 * for trial purposes for a period of up to 30 days.
 *
 * You may obtain a copy of the License at https://spdx.org/licenses/BUSL-1.1.html
 * or in the LICENSE file provided in the root of this repository.
 *******************************************************************************/

import type { CssValue } from "../css/values/CssValue.js";

export class GapDecorations {

    valueFor(list: CssValue, gap: number, gaps: number): CssValue | undefined {
        // CSS Gaps 1 §4.5 and §4.6: the values of a rule list go to the gaps in order, integer repeaters expanded, the list repeating when
        // it is shorter than the gaps; an auto repeater takes the gaps that the values before and after it leave over.
        const items: ReadonlyArray<CssValue> = list.kind === "list" && list.separator === "comma" ? list.items : [list];
        const expanded: Array<CssValue> = [];
        let auto: ReadonlyArray<CssValue> | undefined;
        let leading: number = 0;
        for (const item of items) {
            if (item.kind === "function" && item.name === "repeat" && item.args.length > 1) {
                const count: CssValue = item.args[0];
                if (count.kind === "ident" && count.lower === "auto") {
                    auto = item.args.slice(1);
                    leading = expanded.length;
                    continue;
                }
                const times: number = count.kind === "number" ? count.value : 0;
                for (let time: number = 0; time < times; time++) {
                    expanded.push(...item.args.slice(1));
                }
                continue;
            }
            expanded.push(item);
        }
        if (expanded.length === 0 && auto === undefined) {
            return undefined;
        }
        if (auto === undefined) {
            return expanded[gap % expanded.length];
        }
        const trailing: number = expanded.length - leading;
        const leadingGaps: number = Math.min(leading, gaps);
        const trailingGaps: number = Math.min(trailing, gaps - leadingGaps);
        if (gap < leadingGaps) {
            return expanded[gap];
        }
        if (gap >= gaps - trailingGaps) {
            return expanded[leading + gap - (gaps - trailingGaps)];
        }
        return auto[(gap - leadingGaps) % auto.length];
    }
}
