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

const IMAGE_FUNCTIONS: ReadonlySet<string> = new Set<string>([
    "src", "image", "image-set", "cross-fade", "linear-gradient", "radial-gradient", "conic-gradient",
    "repeating-linear-gradient", "repeating-radial-gradient", "repeating-conic-gradient"
]);

export class ContentValues {

    items(value?: CssValue): Array<CssValue> | undefined {
        // CSS Content 3 §1: normal and none give no list; otherwise the list goes up to the slash that starts the alternative text.
        if (value === undefined || (value.kind === "ident" && (value.lower === "normal" || value.lower === "none"))) {
            return undefined;
        }
        const items: ReadonlyArray<CssValue> = value.kind === "list" && value.separator === "space" ? value.items : [value];
        const slash: number = items.findIndex((item: CssValue) => item.kind === "slash");
        return [...(slash < 0 ? items : items.slice(0, slash))];
    }

    alternative(value?: CssValue): Array<CssValue> | undefined {
        // CSS Content 3 §1.2: "alternative text to be specified after a slash (/) after the last <content-list>".
        if (value === undefined || value.kind !== "list" || value.separator !== "space") {
            return undefined;
        }
        const slash: number = value.items.findIndex((item: CssValue) => item.kind === "slash");
        return slash < 0 ? undefined : value.items.slice(slash + 1);
    }

    isReplacement(items: ReadonlyArray<CssValue>): boolean {
        // CSS Content 3 §1: <content-replacement> is a single <image>, which makes the element or pseudo-element a replaced element.
        return items.length === 1 && this.isImage(items[0]);
    }

    usesContents(items: ReadonlyArray<CssValue>): boolean {
        return items.some((item: CssValue) => item.kind === "ident" && item.lower === "contents");
    }

    isImage(value: CssValue): boolean {
        // CSS Images 4 §2: <image> is a url, image(), image-set(), cross-fade(), element( <id-selector> ) or a gradient; the
        // element() of GCPM 3 takes a name and is a running element instead.
        if (value.kind === "url") {
            return true;
        }
        if (value.kind !== "function") {
            return false;
        }
        return IMAGE_FUNCTIONS.has(value.name) || (value.name === "element" && value.args[0] !== undefined && value.args[0].kind === "hash");
    }
}
