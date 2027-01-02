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

import { ScriptTags } from "../fonts/layout/ScriptTags.js";
import type { PathData, Point } from "../geometry/PathGeometry.js";
import { PathGeometry } from "../geometry/PathGeometry.js";

export type Interval = readonly [number, number];

const FLATNESS: number = 0.05;
const TOLERANCE: number = 0.001;
const CJK_SCRIPTS: ReadonlySet<number> = new Set<number>(["Hani", "Hira", "Kana", "Bopo", "Hang"].map((code: string) => ScriptTags.indexOf(code)));
const NARROW_NO_BREAK_SPACE: number = 0x202F;
const WHITE_SPACE: RegExp = /^\p{White_Space}$/u;
const WORD_SEPARATORS: ReadonlySet<number> = new Set<number>([0x20, 0xA0, 0x1361, 0x10100, 0x10101, 0x1039F, 0x1091F]);

export class DecorationSkipping extends PathGeometry {

    spacer(code: number): boolean {
        // CSS Text Decoration 4 §2.10.4: a spacer is a unit with White_Space "except U+202F", or a word separator.
        return WORD_SEPARATORS.has(code) || (code !== NARROW_NO_BREAK_SPACE && WHITE_SPACE.test(String.fromCodePoint(code)));
    }

    cjk(script: number): boolean {
        // §2.10.5: with auto the line does not skip the ink of CJK scripts; the scripts of the text are already resolved in runs.
        return CJK_SCRIPTS.has(script);
    }

    subtract(spans: ReadonlyArray<Interval>, holes: ReadonlyArray<Interval>): Array<Interval> {
        let result: Array<Interval> = this.merge(spans);
        for (const [from, to] of holes) {
            if (to - from <= TOLERANCE) {
                continue;
            }
            const next: Array<Interval> = [];
            for (const [left, right] of result) {
                if (to <= left || from >= right) {
                    next.push([left, right]);
                    continue;
                }
                if (from - left > TOLERANCE) {
                    next.push([left, from]);
                }
                if (right - to > TOLERANCE) {
                    next.push([to, right]);
                }
            }
            result = next;
        }
        return result;
    }

    intersect(spans: ReadonlyArray<Interval>, zones: ReadonlyArray<Interval>): Array<Interval> {
        const result: Array<Interval> = [];
        for (const [left, right] of this.merge(spans)) {
            for (const [from, to] of this.merge(zones)) {
                const low: number = Math.max(left, from);
                const high: number = Math.min(right, to);
                if (high - low > TOLERANCE) {
                    result.push([low, high]);
                }
            }
        }
        return result;
    }

    merge(spans: ReadonlyArray<Interval>): Array<Interval> {
        const sorted: Array<Interval> = [...spans].sort((a: Interval, b: Interval) => a[0] - b[0]);
        const result: Array<[number, number]> = [];
        for (const [from, to] of sorted) {
            const last: [number, number] | undefined = result[result.length - 1];
            if (last !== undefined && from <= last[1] + TOLERANCE) {
                last[1] = Math.max(last[1], to);
            } else {
                result.push([from, to]);
            }
        }
        return result;
    }

    ink(outline: PathData, top: number, bottom: number): Array<Interval> {
        // A stem or bowl that crosses the whole band has no contour across its inside there, so the nonzero fill at the upper
        // edge is needed besides the extents of the contours.
        const result: Array<Interval> = [];
        const crossings: Array<readonly [number, number]> = [];
        // A line that only touches the ink does not cross it, as one whose edge is on the baseline under flat feet does not.
        const upper: number = top + TOLERANCE;
        const lower: number = bottom - TOLERANCE;
        for (const [points] of this.flattened(outline, FLATNESS, PathGeometry.IDENTITY3)) {
            for (let index: number = 0; index < points.length; index++) {
                const from: Point = points[index];
                const to: Point = points[(index + 1) % points.length];
                if ((from[1] <= upper) !== (to[1] <= upper)) {
                    crossings.push([from[0] + (to[0] - from[0]) * (upper - from[1]) / (to[1] - from[1]), to[1] > from[1] ? 1 : -1]);
                }
                if (Math.max(from[1], to[1]) < upper || Math.min(from[1], to[1]) > lower) {
                    continue;
                }
                const rise: number = to[1] - from[1];
                const first: number = rise === 0 ? 0 : Math.max(0, Math.min((upper - from[1]) / rise, (lower - from[1]) / rise));
                const last: number = rise === 0 ? 1 : Math.min(1, Math.max((upper - from[1]) / rise, (lower - from[1]) / rise));
                const start: number = from[0] + (to[0] - from[0]) * first;
                const end: number = from[0] + (to[0] - from[0]) * last;
                result.push([Math.min(start, end), Math.max(start, end)]);
            }
        }
        crossings.sort((a: readonly [number, number], b: readonly [number, number]) => a[0] - b[0]);
        let winding: number = 0;
        for (let index: number = 0; index + 1 < crossings.length; index++) {
            winding += crossings[index][1];
            if (winding !== 0) {
                result.push([crossings[index][0], crossings[index + 1][0]]);
            }
        }
        return this.merge(result);
    }
}
