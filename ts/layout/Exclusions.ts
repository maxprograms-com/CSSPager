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
import type { WrappingArea } from "./BlockLayout.js";

export class Exclusions {

    isExclusion(values: Readonly<Record<string, CssValue>>): boolean {
        // CSS Exclusions 1 §3.1: an element whose wrap-flow is not auto is an exclusion, and §2: "An element with a float computed value
        // other than none does not become an exclusion", for which the computed value of wrap-flow is auto.
        const flow: CssValue | undefined = values["wrap-flow"];
        const float: CssValue | undefined = values["float"];
        return flow !== undefined && flow.kind === "ident" && flow.lower !== "auto" && (float === undefined || float.kind !== "ident" || float.lower === "none");
    }

    isolated(values: Readonly<Record<string, CssValue>>): boolean {
        // CSS Exclusions 1 §3.3.1: none stops an element from inheriting the wrapping context of its parent.
        const through: CssValue | undefined = values["wrap-through"];
        return through !== undefined && through.kind === "ident" && through.lower === "none";
    }

    flow(values: Readonly<Record<string, CssValue>>): string {
        const flow: CssValue | undefined = values["wrap-flow"];
        return flow !== undefined && flow.kind === "ident" ? flow.lower : "auto";
    }

    resolve(flow: string, near: number, far: number, width: number): string {
        // The content flows around the edge with the least or the most room "within the flow content's containing block".
        if (flow === "minimum" || flow === "maximum") {
            const before: number = near;
            const after: number = width - far;
            return (flow === "minimum") === (before <= after) ? "start" : "end";
        }
        return flow;
    }

    stretch(flow: string, near: number, far: number, width: number): readonly [number, number] {
        // CSS Exclusions 1 §3.1.1: the stretch of the line that the exclusion keeps empty, from the inline-start edge of the box that wraps;
        // the exclusion area itself is always empty, and the sides that content "must leave empty" are added to it.
        const kind: string = this.resolve(flow, near, far, width);
        if (kind === "start") {
            return [near, width];
        }
        if (kind === "end") {
            return [0, far];
        }
        if (kind === "clear") {
            return [0, width];
        }
        return [near, far];
    }

    area(claims: ReadonlyArray<readonly [number, number, number, number, string]>, origin: number, sign: number, width: number,
        outlines?: ReadonlyArray<readonly [ReadonlyArray<number>, boolean, ReadonlyArray<number>] | undefined>): WrappingArea | undefined {
        // CSS Exclusions 1 §2: the wrapping area is the content area minus the exclusion areas; Shapes 2 §3: shape-outside "defines the exclusion area
        // for an exclusion". A claim is the inline and block stretches of a border box and its wrap-flow; an outline, the edges of its shape-outside, their fill rule and the edges of its shape-margin.
        let top: number = Number.POSITIVE_INFINITY;
        let bottom: number = Number.NEGATIVE_INFINITY;
        const kept: Array<readonly [number, number, number, number]> = [];
        const shaped: Array<readonly [string, number, number, readonly [ReadonlyArray<number>, boolean, ReadonlyArray<number>]]> = [];
        for (const [index, claim] of claims.entries()) {
            if (!(claim[3] > claim[1])) {
                continue;
            }
            const near: number = Math.max(0, Math.min(width, claim[0]));
            const far: number = Math.max(0, Math.min(width, claim[2]));
            const outline: readonly [ReadonlyArray<number>, boolean, ReadonlyArray<number>] | undefined = outlines?.[index];
            if (outline !== undefined && outline[0].length === 0) {
                continue;
            }
            if (outline !== undefined) {
                shaped.push([this.resolve(claim[4], near, far, width), claim[1], claim[3], outline]);
                top = Math.min(top, claim[1]);
                bottom = Math.max(bottom, claim[3]);
                for (const points of [outline[0], outline[2]]) {
                    for (let point: number = 1; point < points.length; point += 2) {
                        top = Math.min(top, points[point]);
                        bottom = Math.max(bottom, points[point]);
                    }
                }
                continue;
            }
            const stretch: readonly [number, number] = this.stretch(claim[4], near, far, width);
            if (stretch[1] > stretch[0]) {
                kept.push([stretch[0], claim[1], stretch[1], claim[3]]);
                top = Math.min(top, claim[1]);
                bottom = Math.max(bottom, claim[3]);
            }
        }
        if (kept.length === 0 && shaped.length === 0) {
            return undefined;
        }
        const edges: Array<number> = [];
        const rectangle: (from: number, up: number, to: number, down: number, group: number) => void = (from: number, up: number, to: number, down: number, group: number): void => {
            const left: number = origin + sign * from;
            const right: number = origin + sign * to;
            edges.push(left, up, right, up, group, right, up, right, down, group, right, down, left, down, group, left, down, left, up, group);
        };
        rectangle(0, top, width, bottom, 0);
        for (const zone of kept) {
            rectangle(zone[0], zone[1], zone[2], zone[3], 1);
        }
        const rules: Array<boolean> = [false, false];
        const cut: Array<boolean> = [false, true];
        const tag: (list: ReadonlyArray<number>, group: number) => void = (list: ReadonlyArray<number>, group: number): void => {
            for (let index: number = 0; index + 3 < list.length; index += 4) {
                edges.push(origin + sign * list[index], list[index + 1], origin + sign * list[index + 2], list[index + 3], group);
            }
        };
        for (const [kind, from, to, outline] of shaped) {
            tag(outline[0], rules.length);
            rules.push(outline[1]);
            cut.push(true);
            if (outline[2].length > 0) {
                tag(outline[2], rules.length);
                rules.push(false);
                cut.push(true);
            }
            if (kind === "clear") {
                rectangle(0, from, width, to, 1);
            } else if (kind === "start" || kind === "end") {
                // The side that content must leave empty is what lies beyond the outline on that side across the line: the union of
                // what each edge, from its points to the edge of the box, covers.
                const target: number = kind === "end" ? 0 : width;
                const group: number = rules.length;
                for (const list of [outline[0], outline[2]]) {
                    for (let index: number = 0; index + 3 < list.length; index += 4) {
                        const x0: number = list[index];
                        const y0: number = list[index + 1];
                        const x1: number = list[index + 2];
                        const y1: number = list[index + 3];
                        if (y0 === y1) {
                            continue;
                        }
                        const points: Array<number> = [x0, y0, x1, y1, target, y1, target, y0];
                        let twice: number = 0;
                        for (let point: number = 0; point < 8; point += 2) {
                            const next: number = (point + 2) % 8;
                            twice += points[point] * points[next + 1] - points[next] * points[point + 1];
                        }
                        const ordered: Array<number> = twice * sign >= 0 ? points : [points[6], points[7], points[4], points[5], points[2], points[3], points[0], points[1]];
                        for (let point: number = 0; point < 8; point += 2) {
                            const next: number = (point + 2) % 8;
                            edges.push(origin + sign * ordered[point], ordered[point + 1], origin + sign * ordered[next], ordered[next + 1], group);
                        }
                    }
                }
                rules.push(false);
                cut.push(true);
            }
        }
        const end: number = origin + sign * width;
        return { edges, rules, crossing: shaped.length > 0, area: [Math.min(origin, end), top, Math.max(origin, end), bottom], cut };
    }
}
