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
import { VERTICAL_UPRIGHT_RANGES } from "./generated/VerticalOrientationData.js";

export type TextOrientation = "horizontal" | "upright" | "mixed";

const ENCLOSING_MARK: RegExp = /\p{Me}/u;

export class VerticalOrientation {

    of(values: Readonly<Record<string, CssValue>>): TextOrientation {
        // CSS Writing Modes 4 §3.2: with sideways-rl and sideways-lr "the typographic mode is horizontal"; §5.1: with
        // text-orientation: sideways all text is typeset "as if in a horizontal layout, but rotated 90° clockwise".
        const mode: CssValue | undefined = values["writing-mode"];
        if (mode === undefined || mode.kind !== "ident" || (mode.lower !== "vertical-rl" && mode.lower !== "vertical-lr")) {
            return "horizontal";
        }
        const orientation: CssValue | undefined = values["text-orientation"];
        const keyword: string = orientation !== undefined && orientation.kind === "ident" ? orientation.lower : "mixed";
        return keyword === "sideways" ? "horizontal" : (keyword === "upright" ? "upright" : "mixed");
    }

    typographicVertical(values: Readonly<Record<string, CssValue>>): boolean {
        // CSS Writing Modes 4 §3.2: vertical-rl and vertical-lr make "both the writing mode and the typographic mode" vertical,
        // whatever text-orientation is; with sideways-rl and sideways-lr "the typographic mode is horizontal".
        const mode: CssValue | undefined = values["writing-mode"];
        return mode !== undefined && mode.kind === "ident" && (mode.lower === "vertical-rl" || mode.lower === "vertical-lr");
    }

    verticalWritingMode(values: Readonly<Record<string, CssValue>>): boolean {
        const mode: CssValue | undefined = values["writing-mode"];
        return mode !== undefined && mode.kind === "ident" && mode.lower !== "horizontal-tb";
    }

    isUprightCluster(cluster: string): boolean {
        // UTR #50 §3.2.1: a grapheme cluster takes "the orientation of the first character in the cluster", but "if the cluster
        // contains an enclosing combining mark (general category Me), then the whole cluster has the Vertical_Orientation property value U".
        return ENCLOSING_MARK.test(cluster) || this.isUpright(cluster.codePointAt(0) as number);
    }

    isUpright(codepoint: number): boolean {
        // CSS Writing Modes 4 §5.1.2: upright "if its orientation property is U, Tu, or Tr", sideways if it is R.
        let low: number = 0;
        let high: number = VERTICAL_UPRIGHT_RANGES.length - 1;
        while (low <= high) {
            const middle: number = (low + high) >> 1;
            if (codepoint < VERTICAL_UPRIGHT_RANGES[middle][0]) {
                high = middle - 1;
            } else if (codepoint > VERTICAL_UPRIGHT_RANGES[middle][1]) {
                low = middle + 1;
            } else {
                return true;
            }
        }
        return false;
    }
}
