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

import type { CssValue, IdentValue } from "../css/values/CssValue.js";
import type { AppliedFallback } from "../pdf/ComputedStyle.js";
import type { Area } from "./AnchorPositioning.js";
import { AnchorPositioning } from "./AnchorPositioning.js";
import { BoxSizes } from "./BoxSizes.js";

export class FallbackQuery {

    private readonly anchoring: AnchorPositioning = new AnchorPositioning(new BoxSizes((): number | undefined => undefined));

    matches(applied: AppliedFallback | undefined, words: ReadonlyArray<string>): boolean {
        // CSS Anchor Positioning 2 §2.3.1: none, the name and try tactics of the applied option, or the physical area that its
        // position-area gives.
        if (words.length === 1 && words[0] === "none") {
            return applied === undefined;
        }
        if (applied === undefined) {
            return false;
        }
        if (words.some((word: string) => word.startsWith("--") || word.startsWith("flip-"))) {
            const name: string | undefined = words.find((word: string) => word.startsWith("--"));
            const tactics: Array<string> = words.filter((word: string) => !word.startsWith("--"));
            return applied.area === undefined && applied.name === name && applied.tactics.length === tactics.length
                && tactics.every((tactic: string, index: number) => applied.tactics[index] === tactic);
        }
        if (applied.area === undefined) {
            return false;
        }
        const items: Array<IdentValue> = words.map((word: string): IdentValue => ({ kind: "ident", name: word, lower: word }));
        const value: CssValue = { kind: "list", separator: "space", items };
        const wanted: Area | undefined = this.anchoring.area(value, applied.containing, applied.own, true);
        const given: Area | undefined = this.anchoring.area(applied.area, applied.containing, applied.own);
        if (wanted === undefined || given === undefined) {
            return false;
        }
        // An axis queried as any has tracks before the first one.
        return (wanted.inline[0] < 0 || (wanted.inline[0] === given.inline[0] && wanted.inline[1] === given.inline[1]))
            && (wanted.block[0] < 0 || (wanted.block[0] === given.block[0] && wanted.block[1] === given.block[1]));
    }
}
