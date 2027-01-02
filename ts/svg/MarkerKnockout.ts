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

export type KnockoutPoint = readonly [number, number];

const SHAPES: ReadonlySet<string> = new Set<string>(["circle", "ellipse", "rectangle", "triangle"]);
const ARC_STEPS: number = 64;
const EPSILON: number = 1e-9;

export class MarkerKnockout {

    private readonly length: (value: CssValue, basis: number) => number;

    constructor(length: (value: CssValue, basis: number) => number) {
        this.length = length;
    }

    region(left: CssValue | undefined, right: CssValue | undefined, stroke: number, viewport: readonly [number, number]): ReadonlyArray<KnockoutPoint> | undefined {
        // SVG Markers §8: the two sides are joined with straight lines, and nothing is knocked out where they intersect.
        const first: ReadonlyArray<KnockoutPoint> = this.side(left, -1, stroke, viewport);
        const second: ReadonlyArray<KnockoutPoint> = this.side(right, 1, stroke, viewport);
        if (this.cross(first, second)) {
            return undefined;
        }
        const outline: ReadonlyArray<KnockoutPoint> = [...first, ...[...second].reverse()];
        return this.empty(outline) ? undefined : outline;
    }

    private side(value: CssValue | undefined, outwards: number, stroke: number, viewport: readonly [number, number]): ReadonlyArray<KnockoutPoint> {
        // One side, from the top edge of the stroke to the bottom one; x grows towards the end of the path.
        const items: ReadonlyArray<CssValue> = value === undefined ? [] : (value.kind === "list" ? value.items : [value]);
        const at: number = items.findIndex((item: CssValue) => this.keyword(item) === "at");
        const named: number = items.findIndex((item: CssValue) => SHAPES.has(this.keyword(item) ?? ""));
        const offset: CssValue | undefined = named < 0 ? items[0] : (at < 0 ? undefined : items[at + 1]);
        const x: number = offset === undefined ? 0 : outwards * this.length(offset, viewport[0]);
        const half: number = stroke / 2;
        if (named < 0) {
            return [[x, -half], [x, half]];
        }
        const shape: string = this.keyword(items[named]) as string;
        const inverted: boolean = items.some((item: CssValue) => this.keyword(item) === "inverted");
        const sizes: ReadonlyArray<CssValue> = items.slice(0, named).filter((item: CssValue) => this.keyword(item) !== "inverted");
        if (shape === "circle" || shape === "ellipse") {
            const diagonal: number = Math.hypot(viewport[0], viewport[1]) / Math.SQRT2;
            const rx: number = this.length(sizes[0], shape === "circle" ? diagonal : viewport[0]);
            const ry: number = shape === "circle" ? rx : this.length(sizes[1], viewport[1]);
            return rx > 0 && ry > 0 ? this.arc(x, outwards, rx, ry, half, inverted) : [[x, -half], [x, half]];
        }
        const width: number = Math.max(0, this.length(sizes[0], viewport[0]));
        const height: number | undefined = sizes[1] === undefined ? undefined : Math.max(0, this.length(sizes[1], viewport[1]));
        const far: number = x + outwards * width;
        if (shape === "rectangle") {
            if (!inverted) {
                const tall: number = Math.max(stroke, height ?? 0) / 2;
                return [[x, -tall], [far, -tall], [far, tall], [x, tall]];
            }
            const thickness: number = height === undefined ? 0 : Math.max(0, stroke - height) / 2;
            return [[far, -half], [far, thickness - half], [x, thickness - half], [x, half - thickness], [far, half - thickness], [far, half]];
        }
        // §8 leaves the triangle without prose; its figure draws two straight lines meeting at a point.
        const tall: number = (height ?? stroke) / 2;
        if (!inverted) {
            return [[x, -tall], [far, 0], [x, tall]];
        }
        const edge: number = Math.max(half, tall);
        return [[far, -edge], [far, -tall], [x, 0], [far, tall], [far, edge]];
    }

    private arc(x: number, outwards: number, rx: number, ry: number, half: number, inverted: boolean): ReadonlyArray<KnockoutPoint> {
        const center: number = inverted ? x + outwards * 2 * rx : x;
        const facing: number = inverted ? -outwards : outwards;
        const limit: number = Math.asin(Math.min(1, half / ry));
        const points: Array<KnockoutPoint> = [];
        for (let step: number = 0; step <= ARC_STEPS; step++) {
            const angle: number = limit * (2 * step / ARC_STEPS - 1);
            points.push([center + facing * rx * Math.cos(angle), ry * Math.sin(angle)]);
        }
        if (ry < half) {
            points.unshift([points[0][0], -half]);
            points.push([points[points.length - 1][0], half]);
        }
        return points;
    }

    private cross(first: ReadonlyArray<KnockoutPoint>, second: ReadonlyArray<KnockoutPoint>): boolean {
        // Sides that only touch do not intersect.
        for (let one: number = 1; one < first.length; one++) {
            for (let other: number = 1; other < second.length; other++) {
                if (this.turn(first[one - 1], first[one], second[other - 1]) * this.turn(first[one - 1], first[one], second[other]) < -EPSILON
                    && this.turn(second[other - 1], second[other], first[one - 1]) * this.turn(second[other - 1], second[other], first[one]) < -EPSILON) {
                    return true;
                }
            }
        }
        return false;
    }

    private turn(from: KnockoutPoint, to: KnockoutPoint, point: KnockoutPoint): number {
        return (to[0] - from[0]) * (point[1] - from[1]) - (to[1] - from[1]) * (point[0] - from[0]);
    }

    private empty(outline: ReadonlyArray<KnockoutPoint>): boolean {
        let area: number = 0;
        for (let index: number = 0; index < outline.length; index++) {
            const next: KnockoutPoint = outline[(index + 1) % outline.length];
            area += outline[index][0] * next[1] - next[0] * outline[index][1];
        }
        return Math.abs(area) < EPSILON;
    }

    private keyword(value: CssValue | undefined): string | undefined {
        return value !== undefined && value.kind === "ident" ? value.lower : undefined;
    }
}
