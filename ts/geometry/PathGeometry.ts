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
import type { RelativeUnits } from "../pdf/LengthResolver.js";
import { LengthResolver } from "../pdf/LengthResolver.js";
import type { ContentStream } from "../writer/ContentStream.js";

export type Homography = ReadonlyArray<number>;

export type Matrix = readonly [number, number, number, number, number, number];

export type Box = readonly [number, number, number, number];

export type Point = readonly [number, number];

export interface PathData {
    verbs: Array<number>;
    points: Array<number>;
}

interface DashJustify {
    mode: string;
    dashes: boolean;
    gaps: boolean;
    strict?: boolean;
}

export interface StrokeStyle {
    width: number;
    cap: string;
    extension: string;
    shape: string;
    limit: number;
    dashes?: readonly [ReadonlyArray<number>, number];
    corner?: number;
    justify?: DashJustify;
}

interface Tangent {
    direction: Point;
    curvature: number;
}

interface Vertex {
    incoming: Tangent;
    outgoing: Tangent;
}

interface Subpath {
    points: Array<Point>;
    lengths: Array<number>;
    vertices: Map<number, Vertex>;
    corners: Array<number>;
    closed: boolean;
    drawn: boolean;
}

interface Run {
    points: Array<Point>;
    vertices: Array<Vertex | undefined>;
    direction?: Point;
}

interface Edge {
    point: Point;
    direction: Point;
    center?: Point;
    radius: number;
}

interface HotCell {
    column: number;
    row: number;
    centre: Point;
}

interface Fragment {
    from: Point;
    to: Point;
    count: number;
}

interface FragmentBands {
    low: number;
    high: number;
    height: number;
    bands: Array<Array<readonly [Point, Point, Fragment]>>;
}

interface ShapePiece {
    points: Array<Point>;
    count: number;
}

const STRAIGHT: number = 1e-12;
const W_LIMIT: number = 1e-6;
const SUBDIVISION: number = 16;
const MOVE: number = 0;
const LINE: number = 1;
const CURVE: number = 2;
const CLOSE: number = 3;
const ARC_PART: number = 4;
const NO_UNITS: RelativeUnits = { size: (): number | undefined => undefined };

export class PathGeometry {

    private readonly resolver: LengthResolver = new LengthResolver();

    static readonly MOVE: number = MOVE;
    static readonly LINE: number = LINE;
    static readonly CURVE: number = CURVE;
    static readonly CLOSE: number = CLOSE;
    static readonly ARC_PART: number = ARC_PART;
    static readonly IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
    static readonly IDENTITY3: Homography = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    static readonly W_LIMIT: number = W_LIMIT;

    concat(outer: Matrix, inner: Matrix): Matrix {
        return [
            inner[0] * outer[0] + inner[1] * outer[2], inner[0] * outer[1] + inner[1] * outer[3],
            inner[2] * outer[0] + inner[3] * outer[2], inner[2] * outer[1] + inner[3] * outer[3],
            inner[4] * outer[0] + inner[5] * outer[2] + outer[4], inner[4] * outer[1] + inner[5] * outer[3] + outer[5]
        ];
    }

    point(matrix: Matrix, x: number, y: number): readonly [number, number] {
        return [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]];
    }

    invert(matrix: Matrix): Matrix | undefined {
        const determinant: number = matrix[0] * matrix[3] - matrix[1] * matrix[2];
        if (determinant === 0 || !Number.isFinite(determinant)) {
            return undefined;
        }
        return [
            matrix[3] / determinant, -matrix[1] / determinant, -matrix[2] / determinant, matrix[0] / determinant,
            (matrix[2] * matrix[5] - matrix[3] * matrix[4]) / determinant, (matrix[1] * matrix[4] - matrix[0] * matrix[5]) / determinant
        ];
    }

    translation(x: number, y: number): Matrix {
        return [1, 0, 0, 1, x, y];
    }

    rotation(degrees: number): Matrix {
        const radians: number = degrees * Math.PI / 180;
        return [Math.cos(radians), Math.sin(radians), -Math.sin(radians), Math.cos(radians), 0, 0];
    }

    transformBox(matrix: Matrix, box: Box): Box {
        const xs: Array<number> = [];
        const ys: Array<number> = [];
        for (const [x, y] of [[box[0], box[1]], [box[0] + box[2], box[1]], [box[0], box[1] + box[3]], [box[0] + box[2], box[1] + box[3]]]) {
            const point: readonly [number, number] = this.point(matrix, x, y);
            xs.push(point[0]);
            ys.push(point[1]);
        }
        return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    }

    pixels(value: CssValue | undefined, basis: number): number {
        if (value === undefined) {
            return 0;
        }
        return value.kind === "number" ? value.value : this.resolver.pixelsOf(value, NO_UNITS, basis) ?? 0;
    }

    protected isKeyword(value: CssValue | undefined, keyword: string): boolean {
        return value !== undefined && value.kind === "ident" && value.lower === keyword;
    }

    protected keywordAt(keyword: string, rtl: boolean, vertical: boolean, flipped: boolean): readonly [string, number] | undefined {
        // CSS Values 5 §4.2: the axis and the fraction of the box each position keyword stands for; the inline axis is
        // vertical in a vertical writing mode, rtl reverses it, and flipped puts the block start on the right.
        const inline: string = vertical ? "y" : "x";
        const block: string = vertical ? "x" : "y";
        switch (keyword) {
            case "left":
                return ["x", 0];
            case "right":
                return ["x", 1];
            case "top":
                return ["y", 0];
            case "bottom":
                return ["y", 1];
            case "inline-start":
            case "inline-end":
                return [inline, (keyword === "inline-start") === rtl ? 1 : 0];
            case "block-start":
            case "block-end":
                return [block, (keyword === "block-start") === (vertical && flipped) ? 1 : 0];
            case "x-start":
            case "x-end":
                return ["x", (keyword === "x-start") === (vertical ? flipped : rtl) ? 1 : 0];
            case "y-start":
            case "y-end":
                return ["y", (keyword === "y-start") === (vertical && rtl) ? 1 : 0];
            case "center":
                return ["both", 0.5];
            default:
                return undefined;
        }
    }

    position(tokens: ReadonlyArray<CssValue>, width: number, height: number, rtl: boolean, vertical: boolean = false, flipped: boolean = false): readonly [number, number] {
        // CSS Values 5 §4.2: one value with the other centered, two values with keywords in either order (start and end
        // naming the block axis first), or four values that offset from the named edges.
        const sizes: Readonly<Record<string, number>> = { x: width, y: height };
        const keywordAt: (token: CssValue) => readonly [string, number] | undefined = (token: CssValue): readonly [string, number] | undefined =>
            token.kind === "ident" ? this.keywordAt(token.lower, rtl, vertical, flipped) : undefined;
        if (tokens.length === 4) {
            const result: Record<string, number> = { x: width / 2, y: height / 2 };
            for (const index of [0, 2]) {
                const at: readonly [string, number] | undefined = keywordAt(tokens[index]);
                if (at !== undefined && at[0] !== "both") {
                    const offset: number = this.pixels(tokens[index + 1], sizes[at[0]]);
                    result[at[0]] = at[1] === 0 ? offset : sizes[at[0]] - offset;
                }
            }
            return [result["x"], result["y"]];
        }
        if (tokens.length === 0) {
            return [width / 2, height / 2];
        }
        if (tokens.length === 1) {
            const token: CssValue = tokens[0];
            const at: readonly [string, number] | undefined = keywordAt(token);
            if (at === undefined) {
                return [this.pixels(token, width), height / 2];
            }
            return at[0] === "y" ? [width / 2, at[1] * height] : (at[0] === "x" ? [at[1] * width, height / 2] : [width / 2, height / 2]);
        }
        let [first, second]: readonly [CssValue, CssValue] = [tokens[0], tokens[1]];
        if ([first, second].some((token: CssValue) => this.isKeyword(token, "start") || this.isKeyword(token, "end"))) {
            const blockAt: readonly [string, number] = keywordAt({ kind: "ident", name: "", lower: this.isKeyword(first, "end") ? "block-end" : "block-start" }) as readonly [string, number];
            const inlineAt: readonly [string, number] = keywordAt({ kind: "ident", name: "", lower: this.isKeyword(second, "end") ? "inline-end" : "inline-start" }) as readonly [string, number];
            const result: Record<string, number> = { x: 0, y: 0 };
            result[blockAt[0]] = (this.isKeyword(first, "center") ? 0.5 : blockAt[1]) * sizes[blockAt[0]];
            result[inlineAt[0]] = (this.isKeyword(second, "center") ? 0.5 : inlineAt[1]) * sizes[inlineAt[0]];
            return [result["x"], result["y"]];
        }
        const axisOf: (token: CssValue) => string | undefined = (token: CssValue): string | undefined => keywordAt(token)?.[0];
        if (axisOf(first) === "y" || axisOf(second) === "x") {
            [first, second] = [second, first];
        }
        const resolve: (token: CssValue, size: number) => number = (token: CssValue, size: number): number => {
            const at: readonly [string, number] | undefined = keywordAt(token);
            return at === undefined ? this.pixels(token, size) : at[1] * size;
        };
        return [resolve(first, width), resolve(second, height)];
    }

    union(first: Box | undefined, second: Box | undefined): Box | undefined {
        if (first === undefined || second === undefined) {
            return first ?? second;
        }
        const left: number = Math.min(first[0], second[0]);
        const top: number = Math.min(first[1], second[1]);
        return [left, top, Math.max(first[0] + first[2], second[0] + second[2]) - left, Math.max(first[1] + first[3], second[1] + second[3]) - top];
    }

    protected mapped(homography: Homography, x: number, y: number): readonly [number, number, number] {
        return [homography[0] * x + homography[1] * y + homography[2], homography[3] * x + homography[4] * y + homography[5], homography[6] * x + homography[7] * y + homography[8]];
    }

    trace(path: PathData, content: ContentStream): void {
        let index: number = 0;
        const points: ReadonlyArray<number> = path.points;
        for (const verb of path.verbs) {
            if (verb === CLOSE) {
                content.closePath();
            } else if (verb === MOVE) {
                content.moveTo(points[index], points[index + 1]);
                index += 2;
            } else if (verb === LINE) {
                content.lineTo(points[index], points[index + 1]);
                index += 2;
            } else {
                content.curveTo(points[index], points[index + 1], points[index + 2], points[index + 3], points[index + 4], points[index + 5]);
                index += 6;
            }
        }
    }

    protected segments(path: PathData, visit: (verb: number, start: Point, points: ReadonlyArray<number>) => void): void {
        let index: number = 0;
        let current: Point = [0, 0];
        let start: Point = [0, 0];
        for (const verb of path.verbs) {
            if (verb === CLOSE) {
                visit(verb, current, [start[0], start[1]]);
                current = start;
                continue;
            }
            const count: number = verb === CURVE || verb === ARC_PART ? 6 : 2;
            const points: ReadonlyArray<number> = path.points.slice(index, index + count);
            index += count;
            visit(verb, current, points);
            current = [points[count - 2], points[count - 1]];
            if (verb === MOVE) {
                start = current;
            }
        }
    }

    protected flattened(path: PathData, tolerance: number, homography: Homography): Array<readonly [Array<Point>, boolean]> {
        const result: Array<[Array<Point>, boolean]> = [];
        const push: (point: Point) => void = (point: Point): void => {
            const points: Array<Point> = result[result.length - 1][0];
            const last: Point | undefined = points[points.length - 1];
            if (last === undefined || last[0] !== point[0] || last[1] !== point[1]) {
                points.push(point);
            }
        };
        this.segments(path, (verb: number, start: Point, points: ReadonlyArray<number>) => {
            if (verb === MOVE) {
                result.push([[[points[0], points[1]]], false]);
                return;
            }
            if (result.length === 0) {
                result.push([[start], false]);
            }
            if (verb === CLOSE) {
                result[result.length - 1][1] = true;
                return;
            }
            if (verb === LINE) {
                push([points[0], points[1]]);
                return;
            }
            this.flatCurve(start, [points[0], points[1]], [points[2], points[3]], [points[4], points[5]], tolerance, homography, push);
        });
        for (const entry of result) {
            const points: Array<Point> = entry[0];
            if (entry[1] && points.length > 1 && points[0][0] === points[points.length - 1][0] && points[0][1] === points[points.length - 1][1]) {
                points.pop();
            }
            if (entry[1] && points.length > 1) {
                points.push(points[0]);
            }
        }
        return result;
    }

    protected flatCurve(p0: Point, p1: Point, p2: Point, p3: Point, tolerance: number, homography: Homography, push: (point: Point) => void): void {
        // Flatness is measured where the curve is drawn, since a projection magnifies some parts of it.
        const middle: (a: Point, b: Point) => Point = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const q0: Point = middle(p0, p1);
        const q1: Point = middle(p1, p2);
        const q2: Point = middle(p2, p3);
        const r0: Point = middle(q0, q1);
        const r1: Point = middle(q1, q2);
        const split: Point = middle(r0, r1);
        // A piece that crosses w = 0 is never straight, so its splitting ends where doubles hold no point between its ends.
        if (this.straight([p0, p1, p2, p3], tolerance, homography) || this.same(split, p0) || this.same(split, p3)) {
            push(p3);
            return;
        }
        this.flatCurve(p0, q0, r0, split, tolerance, homography, push);
        this.flatCurve(split, r1, q2, p3, tolerance, homography, push);
    }

    protected straight(points: ReadonlyArray<Point>, tolerance: number, homography: Homography): boolean {
        // A piece wholly behind the viewer is cut away, so its shape does not matter; one that crosses w = 0 is split on.
        const drawn: Array<readonly [number, number, number]> = points.map((point: Point) => this.mapped(homography, point[0], point[1]));
        if (drawn.every((point: readonly [number, number, number]) => point[2] <= W_LIMIT)) {
            return true;
        }
        if (drawn.some((point: readonly [number, number, number]) => point[2] <= W_LIMIT)) {
            return false;
        }
        const [a, b, c, d]: ReadonlyArray<Point> = drawn.map((point: readonly [number, number, number]): Point => [point[0] / point[2], point[1] / point[2]]);
        return this.away(b, a, d) <= tolerance && this.away(c, a, d) <= tolerance;
    }

    protected same(first: Point, second: Point): boolean {
        return first[0] === second[0] && first[1] === second[1];
    }

    private away(point: Point, from: Point, to: Point): number {
        const dx: number = to[0] - from[0];
        const dy: number = to[1] - from[1];
        const length: number = dx * dx + dy * dy;
        const t: number = length === 0 ? 0 : Math.max(0, Math.min(1, ((point[0] - from[0]) * dx + (point[1] - from[1]) * dy) / length));
        return Math.hypot(point[0] - from[0] - t * dx, point[1] - from[1] - t * dy);
    }

    protected oriented(points: ReadonlyArray<Point>): ReadonlyArray<Point> {
        return this.area(points) > 0 ? [...points].reverse() : points;
    }

    protected area(points: ReadonlyArray<Point>): number {
        let area: number = 0;
        points.forEach((point: Point, index: number) => {
            const next: Point = points[(index + 1) % points.length];
            area += point[0] * next[1] - next[0] * point[1];
        });
        return area;
    }

    protected circle(center: Point, radius: number, tolerance: number, homography: Homography): Array<Point> {
        const points: Array<Point> = [];
        const at: (angle: number) => Point = (angle: number): Point => [center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)];
        const arc: (from: number, to: number, depth: number) => void = (from: number, to: number, depth: number): void => {
            // The quarter points are always kept, so the extremes of the circle are exact; the splitting ends where doubles hold
            // no angle between the ends.
            const middle: number = (from + to) / 2;
            if (middle !== from && middle !== to && (depth < 2 || !this.straight([at(from), at(middle), at(middle), at(to)], tolerance, homography))) {
                arc(from, middle, depth + 1);
                arc(middle, to, depth + 1);
                return;
            }
            points.push(at(from));
        };
        arc(0, 2 * Math.PI, 0);
        return points;
    }

    strokeOutline(path: PathData, stroke: StrokeStyle, tolerance: number, homography: Homography): PathData {
        // CSS Fill and Stroke 3 §4.6.2: the union of the dashes of each subpath, each with its caps and the joins inside it;
        // each piece winds once, so nonzero fills them. A closed subpath without dashes has a join where it closes, not caps.
        const result: PathData = { verbs: [], points: [] };
        const half: number = stroke.width / 2;
        if (half <= 0) {
            return result;
        }
        const piece: (points: ReadonlyArray<Point>) => void = (points: ReadonlyArray<Point>): void => {
            if (points.length < 3) {
                return;
            }
            this.oriented(points).forEach((point: Point, index: number) => {
                result.verbs.push(index === 0 ? MOVE : LINE);
                result.points.push(point[0], point[1]);
            });
            result.verbs.push(CLOSE);
        };
        for (const subpath of this.subpaths(path, tolerance, homography)) {
            const length: number = subpath.lengths[subpath.lengths.length - 1];
            const whole: boolean = subpath.closed && stroke.dashes === undefined && stroke.corner === undefined;
            const dashes: ReadonlyArray<readonly [number, number]> = whole ? [[0, length]] : this.positions(subpath, stroke);
            for (const [start, end] of dashes) {
                this.dash(subpath, start, end, whole, stroke, half, piece, tolerance, homography);
            }
        }
        return result;
    }

    thickened(path: PathData, stroke: StrokeStyle, tolerance: number): PathData {
        // A shape with a stroke around it as one path for the nonzero rule: the pieces of the stroke, which oriented() turns to a
        // negative area, wind as the outer contours of the shape do, the largest of its contours, so overlaps add up and never cancel.
        let outer: number = 0;
        for (const [points] of this.flattened(path, tolerance, PathGeometry.IDENTITY3)) {
            const area: number = this.area(points);
            outer = Math.abs(area) > Math.abs(outer) ? area : outer;
        }
        const pieces: PathData = this.strokeOutline(path, stroke, tolerance, PathGeometry.IDENTITY3);
        const result: PathData = { verbs: [...path.verbs], points: [...path.points] };
        let verb: number = 0;
        let coordinate: number = 0;
        while (verb < pieces.verbs.length) {
            let count: number = 0;
            while (pieces.verbs[verb + count] !== CLOSE) {
                count++;
            }
            const corners: Array<Point> = [];
            for (let index: number = 0; index < count; index++) {
                corners.push([pieces.points[coordinate + 2 * index], pieces.points[coordinate + 2 * index + 1]]);
            }
            (outer > 0 ? corners.reverse() : corners).forEach((point: Point, index: number) => {
                result.verbs.push(index === 0 ? MOVE : LINE);
                result.points.push(point[0], point[1]);
            });
            result.verbs.push(CLOSE);
            verb += count + 1;
            coordinate += 2 * count;
        }
        return result;
    }

    outlineOf(path: PathData, tolerance: number, grid: number, evenOdd: boolean = false): PathData {
        return this.boundary(path, tolerance, grid, (turns: number): boolean => evenOdd ? turns % 2 !== 0 : turns !== 0);
    }

    differenceOf(path: PathData, tolerance: number, grid: number): PathData {
        // Rings wound against the first one are cut out of it, and stay cut out where they overlap each other.
        return this.boundary(path, tolerance, grid, (turns: number): boolean => turns > 0);
    }

    private boundary(path: PathData, tolerance: number, grid: number, filled: (turns: number) => boolean): PathData {
        // The equivalent path (Fill and Stroke 3 §4.6.1) of the area that the fill rule fills, by snap rounding (Hobby 1999) on an
        // integer grid finer than the cells, so that every test is exact and the parts with the area on one side only form closed contours.
        const scale: number = SUBDIVISION / grid;
        const rings: Array<Array<Point>> = [];
        let outer: number = 0;
        for (const [points] of this.flattened(path, tolerance, PathGeometry.IDENTITY3)) {
            const ring: Array<Point> = points.length > 1 && this.same(points[0], points[points.length - 1]) ? points.slice(0, -1) : points;
            if (ring.length > 2) {
                rings.push(ring.map((point: Point): Point => [Math.round(point[0] * scale), Math.round(point[1] * scale)]));
                const area: number = this.area(ring);
                outer = Math.abs(area) > Math.abs(outer) ? area : outer;
            }
        }
        const edges: Array<readonly [Point, Point]> = [];
        for (const ring of rings) {
            ring.forEach((point: Point, index: number) => {
                const next: Point = ring[(index + 1) % ring.length];
                if (!this.same(point, next)) {
                    edges.push([point, next]);
                }
            });
        }
        // The hot cells hold a corner or a crossing of the edges; each edge goes through the centre of every hot cell it touches.
        const hot: Map<string, HotCell> = new Map<string, HotCell>();
        const mark: (column: number, row: number) => void = (column: number, row: number): void => {
            const key: string = column + "," + row;
            if (!hot.has(key)) {
                hot.set(key, { column, row, centre: [column * SUBDIVISION + SUBDIVISION / 2, row * SUBDIVISION + SUBDIVISION / 2] });
            }
        };
        for (const [a, b] of edges) {
            mark(Math.floor(a[0] / SUBDIVISION), Math.floor(a[1] / SUBDIVISION));
            mark(Math.floor(b[0] / SUBDIVISION), Math.floor(b[1] / SUBDIVISION));
        }
        this.crossings(edges, mark);
        const fragments: Map<string, Fragment> = new Map<string, Fragment>();
        for (const edge of edges) {
            // Iterated snap rounding (Halperin and Packer 2002): a piece between two centres that touches another hot cell is routed
            // through it too, until none does, so that no piece passes through a centre that is not one of its ends.
            let centres: Array<Point> = this.routed(edge, hot);
            let changed: boolean = true;
            while (changed) {
                const next: Array<Point> = centres.slice(0, 1);
                for (let at: number = 0; at + 1 < centres.length; at++) {
                    next.push(...this.routed([centres[at], centres[at + 1]], hot).slice(1));
                }
                changed = next.length !== centres.length;
                centres = next;
            }
            for (let at: number = 0; at + 1 < centres.length; at++) {
                const from: Point = centres[at];
                const to: Point = centres[at + 1];
                const forward: string = this.key(from) + "|" + this.key(to);
                const backward: string = this.key(to) + "|" + this.key(from);
                const known: Fragment | undefined = fragments.get(forward) ?? fragments.get(backward);
                if (known === undefined) {
                    fragments.set(forward, { from, to, count: 1 });
                } else {
                    known.count += known.from === from ? 1 : -1;
                }
            }
        }
        // The winding number on either side of a fragment differs by its count; the one at its middle without it is that of the side
        // that a ray along x, or along y for a horizontal fragment, leaves into.
        const across: FragmentBands = this.fragmentBands([...fragments.values()], false);
        const along: FragmentBands = this.fragmentBands([...fragments.values()], true);
        const following: Map<string, Array<readonly [Point, Point]>> = new Map<string, Array<readonly [Point, Point]>>();
        for (const fragment of fragments.values()) {
            if (fragment.count === 0) {
                continue;
            }
            const turned: boolean = fragment.from[1] === fragment.to[1];
            const bands: FragmentBands = turned ? along : across;
            const from: Point = this.framed(fragment.from, turned);
            const to: Point = this.framed(fragment.to, turned);
            const winding: number = this.windingAt(bands, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], fragment);
            const left: number = to[1] > from[1] ? winding + fragment.count : winding;
            const right: number = to[1] > from[1] ? winding : winding - fragment.count;
            if (filled(left) === filled(right)) {
                continue;
            }
            const part: readonly [Point, Point] = filled(left) === outer > 0 ? [fragment.from, fragment.to] : [fragment.to, fragment.from];
            const list: Array<readonly [Point, Point]> | undefined = following.get(this.key(part[0]));
            if (list === undefined) {
                following.set(this.key(part[0]), [part]);
            } else {
                list.push(part);
            }
        }
        const result: PathData = { verbs: [], points: [] };
        for (const list of following.values()) {
            while (list.length > 0) {
                const first: readonly [Point, Point] = list.pop() as readonly [Point, Point];
                const contour: Array<Point> = [first[0], first[1]];
                let next: readonly [Point, Point] | undefined = following.get(this.key(first[1]))?.pop();
                while (next !== undefined) {
                    contour.push(next[1]);
                    next = this.same(next[1], first[0]) ? undefined : following.get(this.key(next[1]))?.pop();
                }
                if (contour.length > 3 && this.same(contour[0], contour[contour.length - 1])) {
                    contour.slice(0, -1).forEach((point: Point, index: number) => {
                        result.verbs.push(index === 0 ? MOVE : LINE);
                        result.points.push(point[0] / scale, point[1] / scale);
                    });
                    result.verbs.push(CLOSE);
                }
            }
        }
        return result;
    }

    shapeOf(path: PathData, precision: number): PathData | undefined {
        const pieces: Array<Array<Point>> = this.shapePieces(path, precision);
        const splits: Array<Array<readonly [number, Point]>> = pieces.map((): Array<readonly [number, Point]> => []);
        for (let first: number = 0; first < pieces.length; first++) {
            for (let second: number = first + 1; second < pieces.length; second++) {
                this.crossPieces(pieces, first, second, precision, splits);
            }
        }
        let changed: boolean = false;
        const groups: Map<string, ShapePiece> = new Map<string, ShapePiece>();
        pieces.forEach((piece: Array<Point>, index: number) => {
            const parts: Array<Array<Point>> = this.splitAt(piece, splits[index], precision);
            changed = changed || parts.length > 1;
            for (const part of parts) {
                // Pieces lying on each other are counted as one, or each would be kept as an edge of the area.
                const forward: string = this.pieceKey(part, precision);
                const backward: string = this.pieceKey([...part].reverse(), precision);
                const same: ShapePiece | undefined = groups.get(forward);
                const reverse: ShapePiece | undefined = same === undefined ? groups.get(backward) : undefined;
                if (same !== undefined) {
                    same.count++;
                    changed = true;
                } else if (reverse !== undefined) {
                    reverse.count--;
                    changed = true;
                } else {
                    groups.set(forward, { points: part, count: 1 });
                }
            }
        });
        const kept: Array<ShapePiece> = [...groups.values()].filter((piece: ShapePiece) => piece.count !== 0);
        const following: Map<string, Array<Array<Point>>> = new Map<string, Array<Array<Point>>>();
        for (const piece of kept) {
            const [left, right]: readonly [number, number] = this.sides(piece, kept);
            if ((left !== 0) === (right !== 0)) {
                changed = true;
                continue;
            }
            const part: Array<Point> = left !== 0 ? piece.points : [...piece.points].reverse();
            const list: Array<Array<Point>> | undefined = following.get(this.key(part[0]));
            if (list === undefined) {
                following.set(this.key(part[0]), [part]);
            } else {
                list.push(part);
            }
        }
        return changed ? this.linked(following) : undefined;
    }

    private shapePieces(path: PathData, precision: number): Array<Array<Point>> {
        // A curve cut where it turns in x or in y cannot cross itself, and a ray along an axis meets it once at most.
        const pieces: Array<Array<Point>> = [];
        let start: Point = [0, 0];
        let current: Point = [0, 0];
        const add: (points: Array<Point>) => void = (points: Array<Point>): void => {
            const line: Array<Point> = points.length === 4 && this.onChord(points, precision) ? [points[0], points[3]] : points;
            for (const part of line.length === 4 ? this.monotonic(line) : [line]) {
                if (part.some((point: Point) => !this.same(point, part[0]))) {
                    pieces.push(part);
                }
            }
        };
        this.segments(path, (verb: number, from: Point, points: ReadonlyArray<number>) => {
            if (verb === MOVE) {
                if (!this.same(current, start)) {
                    add([current, start]);
                }
                start = [points[0], points[1]];
                current = start;
                return;
            }
            if (verb === CLOSE) {
                if (!this.same(from, start)) {
                    add([from, start]);
                }
                current = start;
                return;
            }
            const end: Point = [points[points.length - 2], points[points.length - 1]];
            add(verb === LINE ? [from, end] : [from, [points[0], points[1]], [points[2], points[3]], end]);
            current = end;
        });
        if (!this.same(current, start)) {
            add([current, start]);
        }
        return pieces;
    }

    private onChord(points: ReadonlyArray<Point>, precision: number): boolean {
        const [p0, p1, p2, p3]: ReadonlyArray<Point> = points;
        const dx: number = p3[0] - p0[0];
        const dy: number = p3[1] - p0[1];
        const length: number = Math.hypot(dx, dy);
        if (length === 0) {
            return false;
        }
        return [p1, p2].every((point: Point) => {
            const along: number = ((point[0] - p0[0]) * dx + (point[1] - p0[1]) * dy) / (length * length);
            return along >= 0 && along <= 1 && Math.abs((point[0] - p0[0]) * dy - (point[1] - p0[1]) * dx) / length <= precision;
        });
    }

    private monotonic(points: Array<Point>): Array<Array<Point>> {
        const roots: Array<number> = [];
        for (const axis of [0, 1]) {
            const [q0, q1, q2, q3]: ReadonlyArray<number> = points.map((point: Point) => point[axis]);
            const a: number = -q0 + 3 * q1 - 3 * q2 + q3;
            const b: number = 2 * (q0 - 2 * q1 + q2);
            const c: number = q1 - q0;
            if (a === 0) {
                if (b !== 0) {
                    roots.push(-c / b);
                }
                continue;
            }
            const discriminant: number = b * b - 4 * a * c;
            if (discriminant >= 0) {
                const root: number = Math.sqrt(discriminant);
                roots.push((-b - root) / (2 * a), (-b + root) / (2 * a));
            }
        }
        const cuts: Array<number> = roots.filter((t: number) => t > 0 && t < 1).sort((first: number, second: number) => first - second);
        const parts: Array<Array<Point>> = [];
        let rest: Array<Point> = points;
        let done: number = 0;
        for (const cut of cuts) {
            const local: number = (cut - done) / (1 - done);
            if (local <= 0 || local >= 1) {
                continue;
            }
            const [left, right]: readonly [Array<Point>, Array<Point>] = this.bezierSplit(rest, local);
            parts.push(left);
            rest = right;
            done = cut;
        }
        parts.push(rest);
        return parts;
    }

    private bezierAt(points: ReadonlyArray<Point>, t: number): Point {
        if (points.length === 2) {
            return [points[0][0] + (points[1][0] - points[0][0]) * t, points[0][1] + (points[1][1] - points[0][1]) * t];
        }
        const u: number = 1 - t;
        const [p0, p1, p2, p3]: ReadonlyArray<Point> = points;
        return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
            u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
    }

    private bezierDerivative(points: ReadonlyArray<Point>, t: number): Point {
        if (points.length === 2) {
            return [points[1][0] - points[0][0], points[1][1] - points[0][1]];
        }
        const u: number = 1 - t;
        const [p0, p1, p2, p3]: ReadonlyArray<Point> = points;
        return [3 * (u * u * (p1[0] - p0[0]) + 2 * u * t * (p2[0] - p1[0]) + t * t * (p3[0] - p2[0])),
            3 * (u * u * (p1[1] - p0[1]) + 2 * u * t * (p2[1] - p1[1]) + t * t * (p3[1] - p2[1]))];
    }

    private bezierSplit(points: ReadonlyArray<Point>, t: number): readonly [Array<Point>, Array<Point>] {
        const at: (a: Point, b: Point) => Point = (a: Point, b: Point): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        if (points.length === 2) {
            const middle: Point = at(points[0], points[1]);
            return [[points[0], middle], [middle, points[1]]];
        }
        const [p0, p1, p2, p3]: ReadonlyArray<Point> = points;
        const q0: Point = at(p0, p1);
        const q1: Point = at(p1, p2);
        const q2: Point = at(p2, p3);
        const r0: Point = at(q0, q1);
        const r1: Point = at(q1, q2);
        const middle: Point = at(r0, r1);
        return [[p0, q0, r0, middle], [middle, r1, q2, p3]];
    }

    private controlBox(points: ReadonlyArray<Point>): readonly [number, number, number, number] {
        let left: number = Number.POSITIVE_INFINITY;
        let bottom: number = Number.POSITIVE_INFINITY;
        let right: number = Number.NEGATIVE_INFINITY;
        let top: number = Number.NEGATIVE_INFINITY;
        for (const point of points) {
            left = Math.min(left, point[0]);
            bottom = Math.min(bottom, point[1]);
            right = Math.max(right, point[0]);
            top = Math.max(top, point[1]);
        }
        return [left, bottom, right, top];
    }

    private crossPieces(pieces: ReadonlyArray<Array<Point>>, first: number, second: number, precision: number, splits: Array<Array<readonly [number, Point]>>): void {
        const a: Array<Point> = pieces[first];
        const b: Array<Point> = pieces[second];
        const boxA: readonly [number, number, number, number] = this.controlBox(a);
        const boxB: readonly [number, number, number, number] = this.controlBox(b);
        if (boxA[0] > boxB[2] + precision || boxB[0] > boxA[2] + precision || boxA[1] > boxB[3] + precision || boxB[1] > boxA[3] + precision
            || this.pieceKey(a, precision) === this.pieceKey(b, precision) || this.pieceKey(a, precision) === this.pieceKey([...b].reverse(), precision)) {
            return;
        }
        const hits: Array<readonly [number, number]> = [];
        const line: (points: ReadonlyArray<Point>, point: Point) => number = (points: ReadonlyArray<Point>, point: Point): number => {
            const dx: number = points[1][0] - points[0][0];
            const dy: number = points[1][1] - points[0][1];
            return ((point[0] - points[0][0]) * dx + (point[1] - points[0][1]) * dy) / (dx * dx + dy * dy);
        };
        const reach: number = precision * Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1]);
        if (a.length === 2 && b.length === 2 && Math.abs(this.turn(a[0], a[1], b[0])) <= reach && Math.abs(this.turn(a[0], a[1], b[1])) <= reach) {
            // Subdividing lines that lie on each other would find a meeting at every point they share.
            for (const end of [0, 1]) {
                hits.push([line(a, b[end]), end], [end, line(b, a[end])]);
            }
        } else {
            this.subdivided(a, b, [0, 1, 0, 1], precision, hits);
        }
        const found: Array<Point> = [];
        for (const hit of hits) {
            const [s, t, distance]: readonly [number, number, number] = this.refined(a, b, Math.min(1, Math.max(0, hit[0])), Math.min(1, Math.max(0, hit[1])));
            const pa: Point = this.bezierAt(a, s);
            const pb: Point = this.bezierAt(b, t);
            if (distance > precision || found.some((point: Point) => Math.hypot(point[0] - pa[0], point[1] - pa[1]) <= precision)) {
                continue;
            }
            found.push(pa);
            const endA: Point | undefined = [a[0], a[a.length - 1]].find((end: Point) => Math.hypot(end[0] - pa[0], end[1] - pa[1]) <= precision);
            const endB: Point | undefined = [b[0], b[b.length - 1]].find((end: Point) => Math.hypot(end[0] - pb[0], end[1] - pb[1]) <= precision);
            if (endA !== undefined && endB !== undefined) {
                continue;
            }
            const node: Point = endA ?? endB ?? [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
            if (endA === undefined) {
                splits[first].push([s, node]);
            }
            if (endB === undefined) {
                splits[second].push([t, node]);
            }
        }
    }

    private subdivided(a: ReadonlyArray<Point>, b: ReadonlyArray<Point>, range: readonly [number, number, number, number], precision: number,
        hits: Array<readonly [number, number]>): void {
        const boxA: readonly [number, number, number, number] = this.controlBox(a);
        const boxB: readonly [number, number, number, number] = this.controlBox(b);
        if (boxA[0] > boxB[2] + precision || boxB[0] > boxA[2] + precision || boxA[1] > boxB[3] + precision || boxB[1] > boxA[3] + precision) {
            return;
        }
        const sizeA: number = Math.max(boxA[2] - boxA[0], boxA[3] - boxA[1]);
        const sizeB: number = Math.max(boxB[2] - boxB[0], boxB[3] - boxB[1]);
        if (sizeA <= precision && sizeB <= precision) {
            hits.push([(range[0] + range[1]) / 2, (range[2] + range[3]) / 2]);
            return;
        }
        if (sizeA >= sizeB) {
            const middle: number = (range[0] + range[1]) / 2;
            const [left, right]: readonly [Array<Point>, Array<Point>] = this.bezierSplit(a, 0.5);
            this.subdivided(left, b, [range[0], middle, range[2], range[3]], precision, hits);
            this.subdivided(right, b, [middle, range[1], range[2], range[3]], precision, hits);
            return;
        }
        const middle: number = (range[2] + range[3]) / 2;
        const [left, right]: readonly [Array<Point>, Array<Point>] = this.bezierSplit(b, 0.5);
        this.subdivided(a, left, [range[0], range[1], range[2], middle], precision, hits);
        this.subdivided(a, right, [range[0], range[1], middle, range[3]], precision, hits);
    }

    private refined(a: ReadonlyArray<Point>, b: ReadonlyArray<Point>, s: number, t: number): readonly [number, number, number] {
        // Where two pieces touch, Newton's method can move away from the meeting, so a step counts only if it brings them closer.
        let pa: Point = this.bezierAt(a, s);
        let pb: Point = this.bezierAt(b, t);
        let distance: number = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
        // Below the resolution of the coordinates a step only follows rounding noise, which can shrink the distance for ever.
        const resolution: number = Number.EPSILON * Math.max(1, Math.abs(pa[0]), Math.abs(pa[1]), Math.abs(pb[0]), Math.abs(pb[1]));
        while (distance > resolution) {
            const da: Point = this.bezierDerivative(a, s);
            const db: Point = this.bezierDerivative(b, t);
            const determinant: number = db[0] * da[1] - da[0] * db[1];
            if (determinant === 0) {
                break;
            }
            const rx: number = pb[0] - pa[0];
            const ry: number = pb[1] - pa[1];
            const nextS: number = Math.min(1, Math.max(0, s + (db[0] * ry - rx * db[1]) / determinant));
            const nextT: number = Math.min(1, Math.max(0, t + (da[0] * ry - da[1] * rx) / determinant));
            const nextA: Point = this.bezierAt(a, nextS);
            const nextB: Point = this.bezierAt(b, nextT);
            const next: number = Math.hypot(nextA[0] - nextB[0], nextA[1] - nextB[1]);
            if (!(next < distance)) {
                break;
            }
            [s, t, pa, pb, distance] = [nextS, nextT, nextA, nextB, next];
        }
        return [s, t, distance];
    }

    private splitAt(piece: Array<Point>, cuts: Array<readonly [number, Point]>, precision: number): Array<Array<Point>> {
        // The parts are linked by their exact ends, so a cut ends one part and starts the next at the same point.
        const ordered: Array<readonly [number, Point]> = [...cuts].sort((first: readonly [number, Point], second: readonly [number, Point]) => first[0] - second[0]);
        const parts: Array<Array<Point>> = [];
        let rest: Array<Point> = piece;
        let done: number = 0;
        let last: Point = piece[0];
        for (const [t, node] of ordered) {
            const local: number = (t - done) / (1 - done);
            if (local <= 0 || local >= 1 || Math.hypot(node[0] - last[0], node[1] - last[1]) <= precision
                || Math.hypot(node[0] - piece[piece.length - 1][0], node[1] - piece[piece.length - 1][1]) <= precision) {
                continue;
            }
            const [left, right]: readonly [Array<Point>, Array<Point>] = this.bezierSplit(rest, local);
            left[left.length - 1] = node;
            right[0] = node;
            parts.push(left);
            rest = right;
            done = t;
            last = node;
        }
        parts.push(rest);
        return parts;
    }

    private pieceKey(points: ReadonlyArray<Point>, precision: number): string {
        return points.map((point: Point) => Math.round(point[0] / precision) + "," + Math.round(point[1] / precision)).join(";");
    }

    private sides(piece: ShapePiece, pieces: ReadonlyArray<ShapePiece>): readonly [number, number] {
        // The windings on the two sides differ by the piece's count; a ray from its middle across it, along x or along y after a
        // quarter turn, which keeps every winding, gives the one of the side it leaves into.
        const middle: Point = this.bezierAt(piece.points, 0.5);
        const derivative: Point = this.bezierDerivative(piece.points, 0.5);
        const end: Point = piece.points[piece.points.length - 1];
        const tangent: Point = derivative[0] === 0 && derivative[1] === 0 ? [end[0] - piece.points[0][0], end[1] - piece.points[0][1]] : derivative;
        const turned: boolean = Math.abs(tangent[0]) > Math.abs(tangent[1]);
        const framed: (point: Point) => Point = (point: Point): Point => turned ? [point[1], -point[0]] : point;
        const origin: Point = framed(middle);
        let winding: number = 0;
        for (const other of pieces) {
            if (other !== piece) {
                winding += other.count * this.rayCrossing(other.points.map(framed), origin);
            }
        }
        const up: boolean = (turned ? -tangent[0] : tangent[1]) > 0;
        return up ? [winding + piece.count, winding] : [winding, winding - piece.count];
    }

    private rayCrossing(points: ReadonlyArray<Point>, origin: Point): number {
        // Half open at its ends, so a ray through the point where two pieces meet counts it once.
        const start: Point = points[0];
        const end: Point = points[points.length - 1];
        if (origin[1] < Math.min(start[1], end[1]) || origin[1] >= Math.max(start[1], end[1]) || Math.max(start[0], end[0]) <= origin[0]) {
            return 0;
        }
        const rising: boolean = end[1] > start[1];
        let low: number = 0;
        let high: number = 1;
        for (let middle: number = 0.5; middle !== low && middle !== high; middle = (low + high) / 2) {
            if ((this.bezierAt(points, middle)[1] < origin[1]) === rising) {
                low = middle;
            } else {
                high = middle;
            }
        }
        return this.bezierAt(points, low)[0] > origin[0] ? (rising ? 1 : -1) : 0;
    }

    private linked(following: Map<string, Array<Array<Point>>>): PathData {
        const result: PathData = { verbs: [], points: [] };
        for (const list of following.values()) {
            while (list.length > 0) {
                const first: Array<Point> = list.pop() as Array<Point>;
                const contour: Array<Array<Point>> = [first];
                let next: Array<Point> | undefined = following.get(this.key(first[first.length - 1]))?.pop();
                while (next !== undefined) {
                    contour.push(next);
                    next = this.same(next[next.length - 1], first[0]) ? undefined : following.get(this.key(next[next.length - 1]))?.pop();
                }
                const closing: Array<Point> = contour[contour.length - 1];
                if (!this.same(closing[closing.length - 1], first[0])) {
                    continue;
                }
                result.verbs.push(MOVE);
                result.points.push(first[0][0], first[0][1]);
                for (const part of contour) {
                    result.verbs.push(part.length === 2 ? LINE : CURVE);
                    for (const point of part.slice(1)) {
                        result.points.push(point[0], point[1]);
                    }
                }
                result.verbs.push(CLOSE);
            }
        }
        return result;
    }

    private key(point: Point): string {
        return point[0] + "," + point[1];
    }

    private crossings(edges: ReadonlyArray<readonly [Point, Point]>, mark: (column: number, row: number) => void): void {
        // The edges are taken in the order of their left ends, so each meets only those that start before it ends. Where two cross
        // away from their ends, the crossing has rational coordinates, and its cell is the floor of their quotients.
        const order: Array<number> = Array.from(edges.keys())
            .sort((first: number, second: number) => Math.min(edges[first][0][0], edges[first][1][0]) - Math.min(edges[second][0][0], edges[second][1][0]));
        for (let first: number = 0; first < order.length; first++) {
            const [a, b]: readonly [Point, Point] = edges[order[first]];
            const right: number = Math.max(a[0], b[0]);
            for (let second: number = first + 1; second < order.length; second++) {
                const [c, d]: readonly [Point, Point] = edges[order[second]];
                if (Math.min(c[0], d[0]) > right) {
                    break;
                }
                const atA: number = this.turn(c, d, a);
                const atB: number = this.turn(c, d, b);
                if (Math.sign(atA) * Math.sign(atB) >= 0 || Math.sign(this.turn(a, b, c)) * Math.sign(this.turn(a, b, d)) >= 0) {
                    continue;
                }
                // The crossing is a + (b - a) atA / (atA - atB).
                const denominator: bigint = BigInt(atA - atB) * BigInt(SUBDIVISION);
                const part: bigint = BigInt(atA);
                mark(this.floorDivision(BigInt(a[0]) * BigInt(atA - atB) + BigInt(b[0] - a[0]) * part, denominator),
                    this.floorDivision(BigInt(a[1]) * BigInt(atA - atB) + BigInt(b[1] - a[1]) * part, denominator));
            }
        }
    }

    private turn(a: Point, b: Point, c: Point): number {
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    }

    private floorDivision(numerator: bigint, denominator: bigint): number {
        const [top, bottom]: readonly [bigint, bigint] = denominator < 0n ? [-numerator, -denominator] : [numerator, denominator];
        const quotient: bigint = top / bottom;
        return Number(top % bottom !== 0n && top < 0n ? quotient - 1n : quotient);
    }

    private routed(edge: readonly [Point, Point], hot: ReadonlyMap<string, HotCell>): Array<Point> {
        // The centres of the hot cells that the edge touches, in the order it reaches them.
        const [a, b]: readonly [Point, Point] = edge;
        const touched: Array<readonly [readonly [number, number, number, number], Point]> = [];
        const left: number = Math.floor(Math.min(a[0], b[0]) / SUBDIVISION);
        const right: number = Math.floor(Math.max(a[0], b[0]) / SUBDIVISION);
        const bottom: number = Math.floor(Math.min(a[1], b[1]) / SUBDIVISION);
        const top: number = Math.floor(Math.max(a[1], b[1]) / SUBDIVISION);
        const visit: (cell: HotCell) => void = (cell: HotCell): void => {
            const entry: readonly [number, number, number, number] | undefined = this.entry(a, b, cell.column * SUBDIVISION, cell.row * SUBDIVISION,
                (cell.column + 1) * SUBDIVISION, (cell.row + 1) * SUBDIVISION);
            if (entry !== undefined) {
                touched.push([entry, cell.centre]);
            }
        };
        if ((right - left + 1) * (top - bottom + 1) <= hot.size) {
            for (let column: number = left; column <= right; column++) {
                for (let row: number = bottom; row <= top; row++) {
                    const cell: HotCell | undefined = hot.get(column + "," + row);
                    if (cell !== undefined) {
                        visit(cell);
                    }
                }
            }
        } else {
            for (const cell of hot.values()) {
                if (cell.column >= left && cell.column <= right && cell.row >= bottom && cell.row <= top) {
                    visit(cell);
                }
            }
        }
        // A cell met only at a point of its side is entered together with a neighbour; it is left first, and taken in the other
        // order an edge that starts there would not join the one before, so its contour would not close.
        touched.sort((first: readonly [readonly [number, number, number, number], Point], second: readonly [readonly [number, number, number, number], Point]) =>
            first[0][0] * second[0][1] - second[0][0] * first[0][1] || first[0][2] * second[0][3] - second[0][2] * first[0][3]);
        const centres: Array<Point> = [];
        for (const [, centre] of touched) {
            if (centres[centres.length - 1] !== centre) {
                centres.push(centre);
            }
        }
        return centres;
    }

    private entry(a: Point, b: Point, left: number, bottom: number, right: number, top: number): readonly [number, number, number, number] | undefined {
        // Liang and Barsky, with the parameters as fractions of integers. A cell holds its left and bottom sides only, as the floor of
        // a point gives its cell, so a segment that meets the square only on its right or top side, at its middle there, misses it.
        let enter: readonly [number, number] = [0, 1];
        let leave: readonly [number, number] = [1, 1];
        const dx: number = b[0] - a[0];
        const dy: number = b[1] - a[1];
        for (const [p, q] of [[-dx, a[0] - left], [dx, right - a[0]], [-dy, a[1] - bottom], [dy, top - a[1]]] as Array<readonly [number, number]>) {
            if (p === 0) {
                if (q < 0) {
                    return undefined;
                }
                continue;
            }
            const ratio: readonly [number, number] = p > 0 ? [q, p] : [-q, -p];
            if (p < 0 && ratio[0] * enter[1] > enter[0] * ratio[1]) {
                enter = ratio;
            } else if (p > 0 && ratio[0] * leave[1] < leave[0] * ratio[1]) {
                leave = ratio;
            }
        }
        if (enter[0] * leave[1] > leave[0] * enter[1]) {
            return undefined;
        }
        const middle: bigint = BigInt(enter[0]) * BigInt(leave[1]) + BigInt(leave[0]) * BigInt(enter[1]);
        const whole: bigint = 2n * BigInt(enter[1]) * BigInt(leave[1]);
        const x: bigint = BigInt(a[0]) * whole + BigInt(dx) * middle;
        const y: bigint = BigInt(a[1]) * whole + BigInt(dy) * middle;
        return x < BigInt(right) * whole && y < BigInt(top) * whole ? [enter[0], enter[1], leave[0], leave[1]] : undefined;
    }

    private framed(point: Point, turned: boolean): Point {
        // A quarter turn clockwise keeps every winding number and makes a horizontal fragment vertical.
        return turned ? [point[1], -point[0]] : point;
    }

    private fragmentBands(fragments: ReadonlyArray<Fragment>, turned: boolean): FragmentBands {
        // The fragments by horizontal bands of the frame, so that the winding number at a point counts only those of its band.
        const framed: Array<readonly [Point, Point, Fragment]> = fragments.filter((fragment: Fragment) => fragment.count !== 0)
            .map((fragment: Fragment): readonly [Point, Point, Fragment] => [this.framed(fragment.from, turned), this.framed(fragment.to, turned), fragment]);
        let low: number = Number.POSITIVE_INFINITY;
        let high: number = Number.NEGATIVE_INFINITY;
        for (const [a, b] of framed) {
            low = Math.min(low, a[1], b[1]);
            high = Math.max(high, a[1], b[1]);
        }
        const count: number = Math.max(1, Math.ceil(Math.sqrt(framed.length)));
        const height: number = high > low ? (high - low) / count : 1;
        const bands: Array<Array<readonly [Point, Point, Fragment]>> = [];
        for (let index: number = 0; index < count; index++) {
            bands.push([]);
        }
        for (const entry of framed) {
            const first: number = Math.min(count - 1, Math.floor((Math.min(entry[0][1], entry[1][1]) - low) / height));
            const last: number = Math.min(count - 1, Math.floor((Math.max(entry[0][1], entry[1][1]) - low) / height));
            for (let index: number = first; index <= last; index++) {
                bands[index].push(entry);
            }
        }
        return { low, high, height, bands };
    }

    private windingAt(bands: FragmentBands, point: Point, without: Fragment): number {
        // The winding number at the point of a ray along x, each fragment counted as many times as its count, the one given left out.
        if (point[1] < bands.low || point[1] > bands.high) {
            return 0;
        }
        let winding: number = 0;
        for (const [start, end, fragment] of bands.bands[Math.min(bands.bands.length - 1, Math.floor((point[1] - bands.low) / bands.height))]) {
            if (fragment === without) {
                continue;
            }
            const side: number = (end[0] - start[0]) * (point[1] - start[1]) - (point[0] - start[0]) * (end[1] - start[1]);
            if (start[1] <= point[1] && end[1] > point[1] && side > 0) {
                winding += fragment.count;
            } else if (start[1] > point[1] && end[1] <= point[1] && side < 0) {
                winding -= fragment.count;
            }
        }
        return winding;
    }


    outline(path: PathData, width: number, tolerance: number): PathData {
        // The edge of the stroke of smooth open subpaths with butt ends: each side offset by half the width, without the loops
        // that the inner side makes where the curve turns tighter than that. Fill and Stroke 3 §4.3.3 counts the ends of its segments
        // as vertices and not the points where they were flattened, so the pieces inside a segment are written as parts of one.
        const half: number = width / 2;
        const result: PathData = { verbs: [], points: [] };
        for (const subpath of this.subpaths(path, tolerance, PathGeometry.IDENTITY3)) {
            if (subpath.points.length < 2) {
                continue;
            }
            const ends: Set<Point> = new Set<Point>();
            const side: (distance: number) => Array<Point> = (distance: number): Array<Point> => {
                const moved: Array<Point> = this.offset(subpath.points, distance);
                for (const index of subpath.vertices.keys()) {
                    ends.add(moved[index]);
                }
                const kept: Array<Point> = this.untangled(moved, half);
                ends.add(kept[0]).add(kept[kept.length - 1]);
                return kept;
            };
            const contour: Array<Point> = [...side(half), ...side(-half).reverse()];
            contour.forEach((point: Point, index: number) => {
                if (index === 0) {
                    result.verbs.push(MOVE);
                } else if (ends.has(point)) {
                    result.verbs.push(LINE);
                } else {
                    const from: Point = contour[index - 1];
                    result.verbs.push(ARC_PART);
                    result.points.push(from[0] + (point[0] - from[0]) / 3, from[1] + (point[1] - from[1]) / 3,
                        from[0] + (point[0] - from[0]) * 2 / 3, from[1] + (point[1] - from[1]) * 2 / 3);
                }
                result.points.push(point[0], point[1]);
            });
            result.verbs.push(CLOSE);
        }
        return result;
    }

    private subpaths(path: PathData, tolerance: number, homography: Homography): Array<Subpath> {
        // §4.6.5 and §4.6.6: joins are made where two segments meet, with their tangents and curvatures there; the points
        // where a curve is flattened are not corners, and the parts of an arc make one segment.
        const result: Array<Subpath> = [];
        let current: Subpath | undefined;
        let first: Tangent | undefined;
        let last: Tangent | undefined;
        let continued: boolean = false;
        const finish: () => void = (): void => {
            if (current !== undefined) {
                current.corners.push(current.lengths[current.lengths.length - 1]);
            }
        };
        const open: (point: Point) => void = (point: Point): void => {
            finish();
            current = { points: [point], lengths: [0], vertices: new Map<number, Vertex>(), corners: [0], closed: false, drawn: false };
            result.push(current);
            first = undefined;
            last = undefined;
            continued = false;
        };
        const add: (point: Point) => void = (point: Point): void => {
            const subpath: Subpath = current as Subpath;
            const previous: Point = subpath.points[subpath.points.length - 1];
            if (previous[0] !== point[0] || previous[1] !== point[1]) {
                subpath.lengths.push(subpath.lengths[subpath.lengths.length - 1] + Math.hypot(point[0] - previous[0], point[1] - previous[1]));
                subpath.points.push(point);
            }
        };
        const segment: (start: Tangent, end: Tangent, draw: () => void, arc: boolean) => void = (start: Tangent, end: Tangent, draw: () => void, arc: boolean): void => {
            const subpath: Subpath = current as Subpath;
            if (last !== undefined && !continued) {
                subpath.vertices.set(subpath.points.length - 1, { incoming: last, outgoing: start });
                subpath.corners.push(subpath.lengths[subpath.lengths.length - 1]);
            }
            first = first ?? start;
            draw();
            last = end;
            continued = arc;
        };
        this.segments(path, (verb: number, start: Point, points: ReadonlyArray<number>) => {
            if (verb === MOVE) {
                open([points[0], points[1]]);
                return;
            }
            if (current === undefined || current.closed) {
                open(start);
            }
            const subpath: Subpath = current as Subpath;
            subpath.drawn = true;
            if (verb === LINE || verb === CLOSE) {
                const end: Point = [points[0], points[1]];
                const direction: Point | undefined = this.unit(end[0] - start[0], end[1] - start[1]);
                if (direction !== undefined) {
                    const tangent: Tangent = { direction, curvature: 0 };
                    segment(tangent, tangent, () => add(end), false);
                }
                if (verb === CLOSE) {
                    if (first !== undefined && last !== undefined) {
                        subpath.vertices.set(subpath.points.length - 1, { incoming: last, outgoing: first });
                    }
                    subpath.closed = true;
                }
                return;
            }
            const p1: Point = [points[0], points[1]];
            const p2: Point = [points[2], points[3]];
            const p3: Point = [points[4], points[5]];
            const ends: readonly [Tangent, Tangent] | undefined = this.ends(start, p1, p2, p3);
            if (ends !== undefined) {
                segment(ends[0], ends[1], () => this.flatCurve(start, p1, p2, p3, tolerance, homography, add), verb === ARC_PART);
            }
        });
        finish();
        return result.filter((subpath: Subpath) => subpath.drawn);
    }

    private ends(p0: Point, p1: Point, p2: Point, p3: Point): readonly [Tangent, Tangent] | undefined {
        // §4.6.6: the signed curvatures at the ends of a cubic Bézier curve; where a control point is on the end point the
        // curvature is infinite, and "a line should be used in constructing the join".
        const start: Point | undefined = this.unit(p1[0] - p0[0], p1[1] - p0[1]) ?? this.unit(p2[0] - p0[0], p2[1] - p0[1]) ?? this.unit(p3[0] - p0[0], p3[1] - p0[1]);
        const end: Point | undefined = this.unit(p3[0] - p2[0], p3[1] - p2[1]) ?? this.unit(p3[0] - p1[0], p3[1] - p1[1]) ?? this.unit(p3[0] - p0[0], p3[1] - p0[1]);
        if (start === undefined || end === undefined) {
            return undefined;
        }
        const first: number = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const last: number = Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
        const startCurvature: number = first === 0 ? 0 : 2 / 3 * ((p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0])) / (first * first * first);
        const endCurvature: number = last === 0 ? 0 : 2 / 3 * ((p3[0] - p2[0]) * (p1[1] - p2[1]) - (p3[1] - p2[1]) * (p1[0] - p2[0])) / (last * last * last);
        return [{ direction: start, curvature: startCurvature }, { direction: end, curvature: endCurvature }];
    }

    private unit(dx: number, dy: number): Point | undefined {
        const length: number = Math.hypot(dx, dy);
        return length === 0 || !Number.isFinite(length) ? undefined : [dx / length, dy / length];
    }

    private positions(subpath: Subpath, stroke: StrokeStyle): Array<readonly [number, number]> {
        // §4.3.3: with a corner length, a dash at each vertex, the first of an open subpath beginning at its start and the last
        // ending at its end, the others centered on the vertex; the dash pattern is repeated separately between them.
        const length: number = subpath.lengths[subpath.lengths.length - 1];
        if (stroke.corner === undefined) {
            return this.pattern(0, length, stroke);
        }
        const corner: number = stroke.corner;
        const corners: ReadonlyArray<number> = subpath.corners;
        const reach: (index: number) => readonly [number, number] = (index: number): readonly [number, number] => {
            if (!subpath.closed && index === 0) {
                return [0, Math.min(corner, length)];
            }
            if (!subpath.closed && index === corners.length - 1) {
                return [Math.max(0, length - corner), length];
            }
            return [corners[index] - corner / 2, corners[index] + corner / 2];
        };
        const result: Array<readonly [number, number]> = [];
        const count: number = subpath.closed ? corners.length - 1 : corners.length;
        for (let index: number = 0; index < count; index++) {
            const [from, to]: readonly [number, number] = reach(index);
            result.push(from < 0 ? [from + length, to + length] : [from, to]);
            const next: number = index + 1 < corners.length ? reach(index + 1)[0] : to;
            if (next > to) {
                result.push(...this.pattern(to, next, stroke));
            }
        }
        return result;
    }

    private pattern(from: number, to: number, stroke: StrokeStyle): Array<readonly [number, number]> {
        // §4.6.3: the dashes from the offset into the pattern on, each cut at the end of the length.
        const length: number = to - from;
        if (length < 0) {
            return [];
        }
        if (stroke.dashes === undefined) {
            return [[from, to]];
        }
        const dashes: ReadonlyArray<number> = this.justified(stroke.dashes[0], length, stroke.justify);
        const count: number = dashes.length;
        const sum: number = dashes.reduce((total: number, dash: number) => total + dash, 0);
        if (sum <= 0) {
            return [[from, to]];
        }
        let offset: number = stroke.dashes[1];
        if (offset < 0) {
            offset = sum - Math.abs(offset);
        }
        offset = ((offset % sum) + sum) % sum;
        let index: number = 0;
        let cumulative: number = dashes[0];
        while (cumulative < offset && index + 1 < count) {
            index++;
            cumulative += dashes[index];
        }
        let dashLength: number = Math.min(cumulative - offset, length);
        const result: Array<readonly [number, number]> = [];
        if (index % 2 === 0) {
            result.push([from, from + dashLength]);
        }
        let position: number = dashLength;
        while (position < length) {
            index = (index + 1) % count;
            dashLength = Math.min(dashes[index], length - position);
            if (index % 2 === 0) {
                result.push([from + position, from + position + dashLength]);
            }
            position += dashLength;
        }
        return result;
    }

    private justified(lengths: ReadonlyArray<number>, target: number, justify?: DashJustify): ReadonlyArray<number> {
        // §4.3.3: the adjusted lengths are scaled by the factor nearest to 1 that fits the pattern a whole number of times,
        // stretched up or compressed down. Fill and Stroke leaves the unnamed default open, and SVG Strokes §2 gives it: both are adjusted.
        if (justify === undefined || target <= 0) {
            return lengths;
        }
        const dashes: boolean = justify.dashes || !justify.gaps;
        const gaps: boolean = justify.gaps || !justify.dashes;
        const adjusted: (index: number) => boolean = (index: number): boolean => index % 2 === 0 ? dashes : gaps;
        let adjustable: number = 0;
        let fixed: number = 0;
        lengths.forEach((length: number, index: number) => {
            if (adjusted(index)) {
                adjustable += length;
            } else {
                fixed += length;
            }
        });
        const sum: number = adjustable + fixed;
        if (adjustable <= 0) {
            return lengths;
        }
        const factor: (repetitions: number) => number = (repetitions: number): number => (target / repetitions - fixed) / adjustable;
        const whole: number = Math.floor(target / sum);
        // A stretching factor lies between 1 and 2, and SVG Strokes §2 makes no adjustment where no factor serves, while §4.3.3
        // of Fill and Stroke sets to zero what cannot be compressed enough.
        const stretched: number | undefined = whole >= 1 && factor(whole) <= 2 + 1e-9 ? factor(whole) : undefined;
        const fitting: number = factor(Math.ceil(target / sum));
        if (justify.strict === true && justify.mode === "compress" && fitting < 0) {
            return lengths;
        }
        const compressed: number = Math.max(0, fitting);
        let scale: number;
        if (justify.mode === "stretch") {
            if (stretched === undefined) {
                return lengths;
            }
            scale = stretched;
        } else if (justify.mode === "compress") {
            scale = compressed;
        } else {
            scale = stretched !== undefined && Math.abs(stretched - 1) <= Math.abs(compressed - 1) ? stretched : compressed;
        }
        return lengths.map((length: number, index: number) => adjusted(index) ? length * scale : length);
    }

    private run(subpath: Subpath, start: number, end: number): Run {
        // The points of a subpath from one distance along it to another, the vertices between them, and the direction at the
        // start; a dash of a closed subpath may go on past its end into its start.
        const points: ReadonlyArray<Point> = subpath.points;
        const lengths: ReadonlyArray<number> = subpath.lengths;
        const total: number = lengths[lengths.length - 1];
        const at: (distance: number) => readonly [Point, number] = (distance: number): readonly [Point, number] => {
            let low: number = 0;
            let high: number = Math.max(0, points.length - 2);
            while (low < high) {
                const middle: number = (low + high + 1) >> 1;
                if (lengths[middle] <= distance) {
                    low = middle;
                } else {
                    high = middle - 1;
                }
            }
            if (points.length < 2) {
                return [points[0], 0];
            }
            const ratio: number = Math.max(0, Math.min(1, (distance - lengths[low]) / (lengths[low + 1] - lengths[low])));
            return [[points[low][0] + (points[low + 1][0] - points[low][0]) * ratio, points[low][1] + (points[low + 1][1] - points[low][1]) * ratio], low];
        };
        const [first, segment]: readonly [Point, number] = at(start);
        const run: Run = { points: [first], vertices: [undefined] };
        const direction: Point | undefined = points.length < 2 ? undefined
            : this.unit(points[segment + 1][0] - points[segment][0], points[segment + 1][1] - points[segment][1]);
        if (direction !== undefined) {
            run.direction = direction;
        }
        const wraps: boolean = subpath.closed && end > total;
        let limit: number = Math.min(end, total);
        let index: number = segment + 1;
        for (let pass: number = 0; pass < (wraps ? 2 : 1); pass++) {
            while (index < points.length && lengths[index] < limit) {
                run.points.push(points[index]);
                run.vertices.push(subpath.vertices.get(index));
                index++;
            }
            if (wraps && pass === 0) {
                run.points.push(points[points.length - 1]);
                run.vertices.push(subpath.vertices.get(points.length - 1));
                limit = Math.min(end - total, total);
                index = 1;
            }
        }
        run.points.push(at(limit)[0]);
        run.vertices.push(undefined);
        return run;
    }

    private dash(subpath: Subpath, start: number, end: number, whole: boolean, stroke: StrokeStyle, half: number, piece: (points: ReadonlyArray<Point>) => void,
        tolerance: number, homography: Homography): void {
        // §4.6.2: the band of the stroke along the dash, the joins at the vertices inside it and the caps at its ends; where a
        // curve was flattened, the gap between two pieces on the outer side is filled as the curve would.
        const run: Run = this.run(subpath, start, end);
        const points: Array<Point> = [];
        const vertices: Array<Vertex | undefined> = [];
        run.points.forEach((point: Point, index: number) => {
            const previous: Point | undefined = points[points.length - 1];
            if (previous === undefined || previous[0] !== point[0] || previous[1] !== point[1]) {
                points.push(point);
                vertices.push(run.vertices[index]);
            }
        });
        if (points.length < 2) {
            // §4.6.1: a zero length subpath or dash has the caps of its point, round as a circle and square as a square.
            this.cap(points[0], run.direction ?? [1, 0], half, stroke.cap, piece, tolerance, homography, true);
            return;
        }
        const directions: Array<Point> = [];
        for (let index: number = 0; index + 1 < points.length; index++) {
            const from: Point = points[index];
            const to: Point = points[index + 1];
            const direction: Point = this.unit(to[0] - from[0], to[1] - from[1]) as Point;
            directions.push(direction);
            const nx: number = -direction[1] * half;
            const ny: number = direction[0] * half;
            piece([[from[0] + nx, from[1] + ny], [to[0] + nx, to[1] + ny], [to[0] - nx, to[1] - ny], [from[0] - nx, from[1] - ny]]);
        }
        for (let index: number = 1; index + 1 < points.length; index++) {
            this.corner(points[index], directions[index - 1], directions[index], vertices[index], stroke, half, piece, tolerance, homography);
        }
        if (whole) {
            this.corner(points[0], directions[directions.length - 1], directions[0], subpath.vertices.get(subpath.points.length - 1), stroke, half, piece, tolerance, homography);
            return;
        }
        const last: Point = directions[directions.length - 1];
        this.cap(points[0], [-directions[0][0], -directions[0][1]], half, stroke.cap, piece, tolerance, homography, false);
        this.cap(points[points.length - 1], last, half, stroke.cap, piece, tolerance, homography, false);
    }

    private corner(point: Point, incoming: Point, outgoing: Point, vertex: Vertex | undefined, stroke: StrokeStyle, half: number, piece: (points: ReadonlyArray<Point>) => void,
        tolerance: number, homography: Homography): void {
        this.bevel(point, incoming, outgoing, half, piece);
        if (vertex !== undefined) {
            this.join(point, vertex, stroke, half, piece, tolerance, homography);
        }
    }

    private bevel(point: Point, incoming: Point, outgoing: Point, half: number, piece: (points: ReadonlyArray<Point>) => void): void {
        const cross: number = incoming[0] * outgoing[1] - incoming[1] * outgoing[0];
        const dot: number = incoming[0] * outgoing[0] + incoming[1] * outgoing[1];
        if (Math.abs(cross) < STRAIGHT && dot > 0) {
            return;
        }
        const side: number = cross > 0 ? -1 : 1;
        piece([point, [point[0] - side * incoming[1] * half, point[1] + side * incoming[0] * half], [point[0] - side * outgoing[1] * half, point[1] + side * outgoing[0] * half]]);
    }

    private join(point: Point, vertex: Vertex, stroke: StrokeStyle, half: number, piece: (points: ReadonlyArray<Point>) => void, tolerance: number, homography: Homography): void {
        // §4.2.4: crop forces the miter limit to 1; past the limit, fallback bevels, bevel cuts the join square at the limit's
        // length, and round adds an arc tangent to the cut edges.
        const a: Point = vertex.incoming.direction;
        const b: Point = vertex.outgoing.direction;
        const cross: number = a[0] * b[1] - a[1] * b[0];
        const dot: number = a[0] * b[0] + a[1] * b[1];
        if (Math.abs(cross) < STRAIGHT && dot > 0) {
            return;
        }
        if (stroke.extension === "crop") {
            if (stroke.shape === "round") {
                piece(this.circle(point, half, tolerance, homography));
            }
            return;
        }
        const side: number = cross > 0 ? -1 : 1;
        const first: Point = [point[0] - side * a[1] * half, point[1] + side * a[0] * half];
        const second: Point = [point[0] - side * b[1] * half, point[1] + side * b[0] * half];
        const bisector: Point = this.unit(first[0] + second[0] - 2 * point[0], first[1] + second[1] - 2 * point[1]) ?? a;
        const region: readonly [Array<Point>, number, Point, Point] | undefined = stroke.extension === "arcs"
            ? this.arcsRegion(point, vertex, first, second, bisector, stroke.limit * half, tolerance) : undefined;
        if (region !== undefined) {
            this.limited(region[0], region[1], region[2], region[3], stroke, half, piece, tolerance, homography);
            return;
        }
        // §4.2.5: the diagonal of a miter is stroke-width / sin(θ / 2) for the angle θ between the segments; half of it lies on
        // each side of the vertex, so the limit is reached at half the width times the limit.
        const sine: number = Math.sqrt(Math.max(0, (1 + dot) / 2));
        const reach: number = sine > 0 ? half / sine : Number.POSITIVE_INFINITY;
        const far: number = Math.min(reach, stroke.limit * half + half);
        const along: (from: Point, direction: Point) => Point = (from: Point, direction: Point): Point => {
            const speed: number = direction[0] * bisector[0] + direction[1] * bisector[1];
            const distance: number = speed > 0 ? (far - ((from[0] - point[0]) * bisector[0] + (from[1] - point[1]) * bisector[1])) / speed : 0;
            return [from[0] + direction[0] * distance, from[1] + direction[1] * distance];
        };
        const polygon: Array<Point> = [point, first, along(first, a), along(second, [-b[0], -b[1]]), second];
        const limit: Point = [point[0] + bisector[0] * stroke.limit * half, point[1] + bisector[1] * stroke.limit * half];
        this.limited(polygon, reach, bisector, limit, stroke, half, piece, tolerance, homography);
    }

    private limited(polygon: Array<Point>, length: number, direction: Point, limit: Point, stroke: StrokeStyle, half: number, piece: (points: ReadonlyArray<Point>) => void,
        tolerance: number, homography: Homography): void {
        // The join region, its length, and the direction of the line that measures it where it reaches the limit.
        if (length <= stroke.limit * half) {
            piece(polygon);
            return;
        }
        if (stroke.shape === "fallback") {
            return;
        }
        const clipped: Array<readonly [Point, boolean]> = this.clip(polygon, limit, direction);
        if (stroke.shape !== "round") {
            piece(clipped.map((entry: readonly [Point, boolean]) => entry[0]));
            return;
        }
        const count: number = clipped.length;
        const cut: number = clipped.findIndex((entry: readonly [Point, boolean], index: number) => entry[1] && clipped[(index + 1) % count][1]);
        if (cut < 0) {
            piece(clipped.map((entry: readonly [Point, boolean]) => entry[0]));
            return;
        }
        const before: Point = clipped[(cut + count - 1) % count][0];
        const start: Point = clipped[cut][0];
        const end: Point = clipped[(cut + 1) % count][0];
        const after: Point = clipped[(cut + 2) % count][0];
        const result: Array<Point> = [];
        for (let index: number = 0; index <= cut; index++) {
            result.push(clipped[index][0]);
        }
        result.push(...this.tipArc(start, this.unit(start[0] - before[0], start[1] - before[1]) ?? direction, end, this.unit(after[0] - end[0], after[1] - end[1]) ?? direction,
            tolerance, homography));
        for (let index: number = cut + 2; index < count; index++) {
            result.push(clipped[index][0]);
        }
        piece(result);
    }

    private arcsRegion(point: Point, vertex: Vertex, first: Point, second: Point, bisector: Point, travel: number,
        tolerance: number): readonly [Array<Point>, number, Point, Point] | undefined {
        // §4.6.6: each outer edge continues along its curvature circle, or tangent, to where the two meet nearest the vertex;
        // §4.2.5: the length is measured along the circle tangent to the bisector through that end, and cut square to it.
        const a: Point = vertex.incoming.direction;
        const b: Point = vertex.outgoing.direction;
        const edgeA: Edge = this.edgeOf(point, first, a, vertex.incoming.curvature);
        const edgeB: Edge = this.edgeOf(point, second, [-b[0], -b[1]], -vertex.outgoing.curvature);
        if (edgeA.center === undefined && edgeB.center === undefined) {
            return undefined;
        }
        let end: Point | undefined;
        let nearest: number = Number.POSITIVE_INFINITY;
        for (const candidate of this.meetings(edgeA, edgeB)) {
            const distance: number = Math.hypot(candidate[0] - point[0], candidate[1] - point[1]);
            if ((candidate[0] - point[0]) * bisector[0] + (candidate[1] - point[1]) * bisector[1] > 0 && distance < nearest) {
                nearest = distance;
                end = candidate;
            }
        }
        const along: Array<Point> | undefined = end === undefined ? undefined : this.edgePoints(edgeA, end, tolerance);
        const back: Array<Point> | undefined = end === undefined ? undefined : this.edgePoints(edgeB, end, tolerance);
        if (end === undefined || along === undefined || back === undefined) {
            return undefined;
        }
        const polygon: Array<Point> = [point, first, ...along, ...back.reverse().slice(1), second];
        const dx: number = end[0] - point[0];
        const dy: number = end[1] - point[1];
        const normal: Point = [-bisector[1], bisector[0]];
        const across: number = dx * normal[0] + dy * normal[1];
        const chord: number = Math.hypot(dx, dy);
        if (Math.abs(across) < STRAIGHT * Math.max(1, chord)) {
            return [polygon, chord, bisector, [point[0] + bisector[0] * travel, point[1] + bisector[1] * travel]];
        }
        // Turning by a positive angle takes the bisector towards its left normal, where the measuring circle's center is when
        // the end lies on that side.
        const turn: number = across > 0 ? 1 : -1;
        const radius: number = chord * chord / (2 * Math.abs(across));
        const center: Point = [point[0] + normal[0] * turn * radius, point[1] + normal[1] * turn * radius];
        const length: number = radius * 2 * Math.asin(Math.min(1, chord / (2 * radius)));
        const cosine: number = Math.cos(travel / radius * turn);
        const sine: number = Math.sin(travel / radius * turn);
        const fromCenter: Point = [point[0] - center[0], point[1] - center[1]];
        const at: Point = [center[0] + fromCenter[0] * cosine - fromCenter[1] * sine, center[1] + fromCenter[0] * sine + fromCenter[1] * cosine];
        const direction: Point = [bisector[0] * cosine - bisector[1] * sine, bisector[0] * sine + bisector[1] * cosine];
        return [polygon, length, direction, at];
    }

    private edgeOf(point: Point, start: Point, direction: Point, curvature: number): Edge {
        // The circle that the edge follows has the center of the path's osculating circle, on the left of the direction for a
        // positive curvature.
        if (curvature === 0 || !Number.isFinite(curvature)) {
            return { point: start, direction, radius: 0 };
        }
        const center: Point = [point[0] - direction[1] / curvature, point[1] + direction[0] / curvature];
        return { point: start, direction, center, radius: Math.hypot(start[0] - center[0], start[1] - center[1]) };
    }

    private meetings(first: Edge, second: Edge): Array<Point> {
        if (first.center === undefined) {
            return this.lineCircle(first, second);
        }
        if (second.center === undefined) {
            return this.lineCircle(second, first);
        }
        const [ax, ay]: Point = first.center;
        const [bx, by]: Point = second.center;
        const distance: number = Math.hypot(bx - ax, by - ay);
        if (distance === 0 || distance > first.radius + second.radius || distance < Math.abs(first.radius - second.radius)) {
            return [];
        }
        const along: number = (first.radius * first.radius - second.radius * second.radius + distance * distance) / (2 * distance);
        const height: number = Math.sqrt(Math.max(0, first.radius * first.radius - along * along));
        const mx: number = ax + (bx - ax) * along / distance;
        const my: number = ay + (by - ay) * along / distance;
        return [[mx + (by - ay) * height / distance, my - (bx - ax) * height / distance], [mx - (by - ay) * height / distance, my + (bx - ax) * height / distance]];
    }

    private lineCircle(line: Edge, circle: Edge): Array<Point> {
        const center: Point = circle.center as Point;
        const fx: number = line.point[0] - center[0];
        const fy: number = line.point[1] - center[1];
        const projection: number = fx * line.direction[0] + fy * line.direction[1];
        const discriminant: number = projection * projection - (fx * fx + fy * fy - circle.radius * circle.radius);
        if (discriminant < 0) {
            return [];
        }
        const root: number = Math.sqrt(discriminant);
        return [-projection - root, -projection + root].filter((t: number) => t >= 0)
            .map((t: number): Point => [line.point[0] + line.direction[0] * t, line.point[1] + line.direction[1] * t]);
    }

    private edgePoints(edge: Edge, end: Point, tolerance: number): Array<Point> | undefined {
        // The points of an edge from its start, going on in its direction, to the end; the start itself is left out. An end
        // that the edge reaches only by going more than half way round its circle is not the meeting of the extended edges.
        if (edge.center === undefined) {
            return [end];
        }
        const center: Point = edge.center;
        const radius: number = edge.radius;
        const from: number = Math.atan2(edge.point[1] - center[1], edge.point[0] - center[0]);
        const turn: number = (edge.point[0] - center[0]) * edge.direction[1] - (edge.point[1] - center[1]) * edge.direction[0] > 0 ? 1 : -1;
        let sweep: number = (Math.atan2(end[1] - center[1], end[0] - center[0]) - from) * turn;
        sweep = ((sweep % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        if (sweep > Math.PI) {
            return undefined;
        }
        const step: number = radius > tolerance ? 2 * Math.acos(Math.max(-1, 1 - tolerance / radius)) : Math.PI / 2;
        const count: number = Math.max(1, Math.ceil(sweep / step));
        const points: Array<Point> = [];
        for (let index: number = 1; index < count; index++) {
            const angle: number = from + turn * sweep * index / count;
            points.push([center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)]);
        }
        points.push(end);
        return points;
    }

    private clip(polygon: ReadonlyArray<Point>, limit: Point, direction: Point): Array<readonly [Point, boolean]> {
        // The part of the polygon on the vertex's side of the line through the limit square to the direction; the points made
        // on that line are marked.
        const result: Array<readonly [Point, boolean]> = [];
        const side: (point: Point) => number = (point: Point): number => (point[0] - limit[0]) * direction[0] + (point[1] - limit[1]) * direction[1];
        polygon.forEach((point: Point, index: number) => {
            const next: Point = polygon[(index + 1) % polygon.length];
            const here: number = side(point);
            const there: number = side(next);
            if (here <= 0) {
                result.push([point, false]);
            }
            if ((here <= 0) !== (there <= 0)) {
                const t: number = here / (here - there);
                result.push([[point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t], true]);
            }
        });
        return result;
    }

    private tipArc(start: Point, leaving: Point, end: Point, arriving: Point, tolerance: number, homography: Homography): Array<Point> {
        // A circular arc that leaves the start along one edge and reaches the end along the other, as a cubic Bézier curve
        // with its control points at 4/3 tan(φ / 4) of the radius for the turn φ; the start itself is left out.
        const points: Array<Point> = [];
        const turn: number = Math.acos(Math.max(-1, Math.min(1, leaving[0] * arriving[0] + leaving[1] * arriving[1])));
        const chord: number = Math.hypot(end[0] - start[0], end[1] - start[1]);
        if (turn < STRAIGHT || chord === 0) {
            return [end];
        }
        const radius: number = chord / (2 * Math.sin(turn / 2));
        const handle: number = 4 / 3 * Math.tan(turn / 4) * radius;
        this.flatCurve(start, [start[0] + leaving[0] * handle, start[1] + leaving[1] * handle], [end[0] - arriving[0] * handle, end[1] - arriving[1] * handle], end,
            tolerance, homography, (point: Point) => points.push(point));
        return points;
    }

    private cap(point: Point, outward: Point, half: number, cap: string, piece: (points: ReadonlyArray<Point>) => void, tolerance: number, homography: Homography,
        both: boolean): void {
        // §4.6.4: a round cap is a half disc and a square one reaches half the width past the end; the other half of the disc
        // lies on the stroke. A point alone has both caps, a whole disc or a square centered on it.
        if (cap === "round") {
            piece(this.circle(point, half, tolerance, homography));
        } else if (cap === "square") {
            const nx: number = -outward[1] * half;
            const ny: number = outward[0] * half;
            const back: Point = both ? [point[0] - outward[0] * half, point[1] - outward[1] * half] : point;
            const end: Point = [point[0] + outward[0] * half, point[1] + outward[1] * half];
            piece([[back[0] + nx, back[1] + ny], [end[0] + nx, end[1] + ny], [end[0] - nx, end[1] - ny], [back[0] - nx, back[1] - ny]]);
        }
    }

    private offset(points: ReadonlyArray<Point>, distance: number): Array<Point> {
        // Each point moves along the normal halfway between its two pieces, as far as keeps the moved pieces at the distance.
        const result: Array<Point> = [];
        for (let index: number = 0; index < points.length; index++) {
            const point: Point = points[index];
            const before: Point | undefined = index > 0 ? this.unit(point[0] - points[index - 1][0], point[1] - points[index - 1][1]) : undefined;
            const after: Point | undefined = index + 1 < points.length ? this.unit(points[index + 1][0] - point[0], points[index + 1][1] - point[1]) : undefined;
            const a: Point = (before ?? after) as Point;
            const b: Point = (after ?? before) as Point;
            const normal: Point = this.unit(-(a[1] + b[1]), a[0] + b[0]) ?? [-a[1], a[0]];
            const cosine: number = normal[0] * -a[1] + normal[1] * a[0];
            const scale: number = cosine > 0 ? distance / cosine : distance;
            result.push([point[0] + normal[0] * scale, point[1] + normal[1] * scale]);
        }
        return result;
    }

    private untangled(points: ReadonlyArray<Point>, half: number): Array<Point> {
        // A loop of an offset is cut out where its two ends cross; it is no longer than a turn round a circle of the distance. After
        // a cut the offset goes on from the crossing along the rest of the part it crossed, which can cross the offset again.
        if (points.length === 0) {
            return [];
        }
        const result: Array<Point> = [points[0]];
        const reach: number = 2 * Math.PI * half;
        let index: number = 0;
        let from: Point = points[0];
        while (index + 1 < points.length) {
            let crossing: readonly [number, Point] | undefined;
            let travelled: number = 0;
            for (let other: number = index + 2; other + 1 < points.length && travelled <= reach; other++) {
                travelled += Math.hypot(points[other][0] - points[other - 1][0], points[other][1] - points[other - 1][1]);
                const hit: Point | undefined = this.crossing(from, points[index + 1], points[other], points[other + 1]);
                if (hit !== undefined) {
                    crossing = [other, hit];
                }
            }
            if (crossing === undefined) {
                index++;
                from = points[index];
            } else {
                index = crossing[0];
                from = crossing[1];
            }
            result.push(from);
        }
        return result;
    }

    private crossing(a: Point, b: Point, c: Point, d: Point): Point | undefined {
        const rx: number = b[0] - a[0];
        const ry: number = b[1] - a[1];
        const sx: number = d[0] - c[0];
        const sy: number = d[1] - c[1];
        const denominator: number = rx * sy - ry * sx;
        if (denominator === 0) {
            return undefined;
        }
        const t: number = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / denominator;
        const u: number = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / denominator;
        return t > 0 && t < 1 && u > 0 && u < 1 ? [a[0] + rx * t, a[1] + ry * t] : undefined;
    }
}
