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
