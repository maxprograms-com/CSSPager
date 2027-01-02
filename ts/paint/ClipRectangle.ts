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

export class ClipRectangle {

    static of(value: CssValue | undefined, width: number, height: number, pixels: (length: CssValue) => number): [number, number, number, number] | undefined {
        // CSS Masking 1 appendix A: top and bottom are offsets from the top edge, right and left from the left edge, and auto
        // is the edge of the box itself. The result is left, top, width and height within that box.
        if (value === undefined || value.kind !== "function" || value.name !== "rect") {
            return undefined;
        }
        const items: ReadonlyArray<CssValue> = value.args.length === 1 && value.args[0].kind === "list" ? value.args[0].items : value.args;
        if (items.length !== 4) {
            return undefined;
        }
        const edge: (index: number, automatic: number) => number = (index: number, automatic: number): number => {
            const item: CssValue = items[index];
            return item.kind === "ident" ? automatic : pixels(item);
        };
        const top: number = edge(0, 0);
        const right: number = edge(1, width);
        const bottom: number = edge(2, height);
        const left: number = edge(3, 0);
        return [left, top, Math.max(0, right - left), Math.max(0, bottom - top)];
    }
}
