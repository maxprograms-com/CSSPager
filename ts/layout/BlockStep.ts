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

const TOLERANCE: number = 0.001;
const ALIGN_SELF: ReadonlySet<string> = new Set<string>(["start", "end", "center"]);

export class BlockStep {

    static readonly MARGIN_BOX: string = "margin-box";
    static readonly PADDING_BOX: string = "padding-box";
    static readonly CONTENT_BOX: string = "content-box";

    unit(values: Readonly<Record<string, CssValue>>): number | undefined {
        // CSS Rhythmic Sizing 1 §2.1: a positive <length> is the step unit; none, the initial value, has no effect.
        const size: CssValue | undefined = values["block-step-size"];
        return size !== undefined && size.kind === "length" && size.px > 0 ? size.px : undefined;
    }

    insertion(values: Readonly<Record<string, CssValue>>): string {
        const insert: CssValue | undefined = values["block-step-insert"];
        return insert !== undefined && insert.kind === "ident" ? insert.lower : BlockStep.MARGIN_BOX;
    }

    adjustment(values: Readonly<Record<string, CssValue>>, outer: number, unit: number): number {
        // §2.4: up inserts positive space, down negative space, and nearest the one of the smaller absolute change, up when both are equal.
        const steps: number = outer / unit;
        const near: number = Math.round(steps);
        if (Math.abs(outer - near * unit) <= TOLERANCE) {
            return 0;
        }
        const up: number = Math.ceil(steps) * unit - outer;
        const down: number = Math.floor(steps) * unit - outer;
        const round: CssValue | undefined = values["block-step-round"];
        const method: string = round !== undefined && round.kind === "ident" ? round.lower : "up";
        if (method === "down") {
            return down;
        }
        return method === "nearest" && -down < up ? down : up;
    }

    split(values: Readonly<Record<string, CssValue>>, insertion: string, extra: number, startTruncated: boolean, endTruncated: boolean): readonly [number, number] {
        // §2.3: start puts the space on the end side and end on the start side; with margin-box, "additional spacing cannot be added to margins
        // that are truncated" by an unforced break, so all of it goes on the opposite side of the fragment.
        if (insertion === BlockStep.MARGIN_BOX && (startTruncated || endTruncated)) {
            return startTruncated && endTruncated ? [0, 0] : (startTruncated ? [0, extra] : [extra, 0]);
        }
        const align: CssValue | undefined = values["block-step-align"];
        let keyword: string = align !== undefined && align.kind === "ident" ? align.lower : "auto";
        if (keyword === "auto") {
            const self: CssValue | undefined = values["align-self"];
            keyword = insertion === BlockStep.MARGIN_BOX && self !== undefined && self.kind === "ident" && ALIGN_SELF.has(self.lower) ? self.lower : "center";
        }
        if (keyword === "start") {
            return [0, extra];
        }
        return keyword === "end" ? [extra, 0] : [extra / 2, extra / 2];
    }
}
