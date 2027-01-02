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

import type { FlexResult } from "./FlexLayout.js";
import type { GapRule } from "./Fragment.js";

export class GapSegments {

    static clip(result: FlexResult, begin: number, end: number): void {
        // CSS Gaps 1 §4.6: a gap decoration is painted in the fragment that holds its gap, and a segment that crosses a break is cut there,
        // so the cut end is an endpoint at the edge of the fragment.
        if (result.rules !== undefined) {
            const kept: Array<GapRule> = [];
            for (const rule of result.rules) {
                const from: number = Math.max(rule[1], begin);
                const to: number = Math.min(rule[1] + rule[2], end);
                if (to > from) {
                    kept.push([rule[0], from - begin, to - from, rule[3], rule[4], rule[5],
                        rule[1] < begin ? 0 : rule[6], rule[1] < begin ? 0 : rule[7], rule[1] + rule[2] > end ? 0 : rule[8], rule[1] + rule[2] > end ? 0 : rule[9]]);
                }
            }
            if (kept.length > 0) {
                result.rules = kept;
            } else {
                delete result.rules;
            }
        }
        if (result.rowRules !== undefined) {
            const kept: Array<GapRule> = [];
            for (const rule of result.rowRules) {
                if (rule[0] >= begin && rule[0] < end) {
                    kept.push([rule[0] - begin, rule[1], rule[2], rule[3], rule[4], rule[5], rule[6], rule[7], rule[8], rule[9]]);
                }
            }
            if (kept.length > 0) {
                result.rowRules = kept;
            } else {
                delete result.rowRules;
            }
        }
    }
}
