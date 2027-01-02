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
import { PathGeometry } from "../geometry/PathGeometry.js";
import type { Box, SvgPath } from "./SvgGeometry.js";
import { SvgGeometry } from "./SvgGeometry.js";

export interface MotionFrame {
    area: Box;
    radii: ReadonlyArray<CssValue>;
    shape?: SvgPath;
}

export interface Placement {
    x: number;
    y: number;
    angle: number;
    anchor?: readonly [number, number];
}

const COORD_BOXES: ReadonlySet<string> = new Set<string>(["content-box", "padding-box", "border-box", "fill-box", "stroke-box", "view-box"]);
const RAY_SIZES: ReadonlySet<string> = new Set<string>(["closest-side", "closest-corner", "farthest-side", "farthest-corner", "sides"]);
const ANGLE_UNITS: ReadonlySet<string> = new Set<string>(["deg", "grad", "rad", "turn"]);
const NEGLIGIBLE: number = 1e-9;

export class MotionPath {

    private readonly geometry: SvgGeometry = new SvgGeometry();

    static moves(value: CssValue | undefined): boolean {
        return value !== undefined && !(value.kind === "ident" && value.lower === "none");
    }

    static coordBox(value: CssValue | undefined): string {
        const item: CssValue | undefined = MotionPath.items(value).find((candidate: CssValue) => candidate.kind === "ident" && COORD_BOXES.has(candidate.lower));
        return item !== undefined && item.kind === "ident" ? item.lower : "border-box";
    }

    static url(value: CssValue | undefined): string | undefined {
        const item: CssValue | undefined = MotionPath.items(value).find((candidate: CssValue) => candidate.kind === "url");
        return item !== undefined && item.kind === "url" ? item.href : undefined;
    }

    private static items(value: CssValue | undefined): ReadonlyArray<CssValue> {
        if (value === undefined) {
            return [];
        }
        return value.kind === "list" && value.separator === "space" ? value.items : [value];
    }

    placement(values: Readonly<Record<string, CssValue>>, border: Box, reference: Box, frame: MotionFrame): Placement | undefined {
        // Motion Path 1 §2.7: frame.area is relative to the border box of the element, and the result is in the coordinates of that box.
        const path: CssValue | undefined = values["offset-path"];
        if (!MotionPath.moves(path)) {
            return undefined;
        }
        const rtl: boolean = this.isKeyword(values["direction"], "rtl");
        const area: Box = [border[0] + frame.area[0], border[1] + frame.area[1], frame.area[2], frame.area[3]];
        const start: readonly [number, number] | undefined = this.startingPosition(values["offset-position"], border, area, rtl);
        const shape: CssValue | undefined = MotionPath.items(path).find((item: CssValue) => item.kind === "function");
        const distance: CssValue | undefined = values["offset-distance"];
        const point: readonly [number, number, number] = shape !== undefined && shape.kind === "function" && shape.name.toLowerCase() === "ray"
            ? this.ray(shape.args, area, start, distance, border, rtl)
            : this.onPath(this.outline(path, shape, area, frame, start, rtl), area, distance);
        const placement: Placement = { x: point[0], y: point[1], angle: this.rotation(values["offset-rotate"], point[2]) };
        const anchor: CssValue | undefined = values["offset-anchor"];
        if (anchor !== undefined && !(anchor.kind === "ident" && anchor.lower === "auto")) {
            const found: readonly [number, number] = this.geometry.position(MotionPath.items(anchor), reference[2], reference[3], rtl);
            placement.anchor = [reference[0] + found[0], reference[1] + found[1]];
        }
        return placement;
    }

    private startingPosition(value: CssValue | undefined, border: Box, area: Box, rtl: boolean): readonly [number, number] | undefined {
        // Motion Path 1 §2.3: auto is the top left corner of the element's own box; a position is in the containing block.
        if (value === undefined || (value.kind === "ident" && value.lower === "normal")) {
            return undefined;
        }
        if (value.kind === "ident" && value.lower === "auto") {
            return [border[0], border[1]];
        }
        const found: readonly [number, number] = this.geometry.position(MotionPath.items(value), area[2], area[3], rtl);
        return [area[0] + found[0], area[1] + found[1]];
    }

    private outline(path: CssValue | undefined, shape: CssValue | undefined, area: Box, frame: MotionFrame, start: readonly [number, number] | undefined, rtl: boolean): SvgPath {
        if (MotionPath.url(path) !== undefined) {
            // §2.1: a reference to anything but an SVG shape element behaves as path("m 0 0"), in the coordinate system of the coord box.
            const found: SvgPath = frame.shape ?? this.geometry.parse("M0 0");
            return this.geometry.transformPath(found, this.geometry.translation(area[0], area[1]));
        }
        const given: CssValue = shape ?? this.roundedInset(frame.radii);
        const center: readonly [number, number] | undefined = start === undefined ? undefined : [start[0] - area[0], start[1] - area[1]];
        const outline: readonly [SvgPath, boolean] | undefined = this.geometry.basicShape(given, area, rtl, center);
        return outline === undefined ? this.geometry.transformPath(this.geometry.parse("M0 0"), this.geometry.translation(area[0], area[1])) : outline[0];
    }

    private roundedInset(radii: ReadonlyArray<CssValue>): CssValue {
        // §2.1: an omitted path is inset(0 round X), X the border-radius of the element that establishes the containing block.
        const items: Array<CssValue> = [{ kind: "number", value: 0, integer: true }];
        if (radii.length > 0) {
            items.push({ kind: "ident", name: "round", lower: "round" }, ...radii);
        }
        return { kind: "function", name: "inset", args: [{ kind: "list", separator: "space", items }] };
    }

    private onPath(path: SvgPath, area: Box, distance: CssValue | undefined): readonly [number, number, number] {
        // §2.2.1: a path whose last command is a closepath is a closed loop; any other is an interval.
        const total: number = this.geometry.length(path);
        const given: number = distance === undefined ? 0 : this.geometry.pixels(distance, total);
        const closed: boolean = path.verbs[path.verbs.length - 1] === PathGeometry.CLOSE;
        const used: number = closed ? (total > 0 ? ((given % total) + total) % total : 0) : Math.min(total, Math.max(0, given));
        const found: readonly [number, number, number] | undefined = this.geometry.along(path, used);
        if (found === undefined) {
            return path.points.length >= 2 ? [path.points[0], path.points[1], 0] : [area[0], area[1], 0];
        }
        return [found[0], found[1], found[2] * 180 / Math.PI];
    }

    private ray(args: ReadonlyArray<CssValue>, area: Box, start: readonly [number, number] | undefined, distance: CssValue | undefined, border: Box,
        rtl: boolean): readonly [number, number, number] {
        const tokens: ReadonlyArray<CssValue> = MotionPath.items(args[0]);
        let bearing: number = 0;
        let size: string = "closest-side";
        let contain: boolean = false;
        let at: ReadonlyArray<CssValue> | undefined;
        for (let index: number = 0; index < tokens.length; index++) {
            const token: CssValue = tokens[index];
            if (token.kind === "ident" && token.lower === "at") {
                let end: number = index + 1;
                while (end < tokens.length && !this.endsPosition(tokens[end])) {
                    end++;
                }
                at = tokens.slice(index + 1, end);
                index = end - 1;
            } else if (token.kind === "ident" && RAY_SIZES.has(token.lower)) {
                size = token.lower;
            } else if (token.kind === "ident" && token.lower === "contain") {
                contain = true;
            } else {
                bearing = this.geometry.degrees(token);
            }
        }
        let origin: readonly [number, number] = start ?? [area[0] + area[2] / 2, area[1] + area[3] / 2];
        if (at !== undefined) {
            const found: readonly [number, number] = this.geometry.position(at, area[2], area[3], rtl);
            origin = [area[0] + found[0], area[1] + found[1]];
        }
        // §2.1.1: a bearing angle, 0deg up and clockwise.
        const radians: number = bearing * Math.PI / 180;
        const dx: number = Math.abs(Math.sin(radians)) < NEGLIGIBLE ? 0 : Math.sin(radians);
        const dy: number = Math.abs(Math.cos(radians)) < NEGLIGIBLE ? 0 : -Math.cos(radians);
        let length: number = this.rayLength(size, origin, area, dx, dy);
        if (contain) {
            length = Math.max(0, length - Math.max(border[2], border[3]) / 2);
        }
        let used: number = distance === undefined ? 0 : this.geometry.pixels(distance, length);
        if (contain) {
            used = Math.min(length, Math.max(0, used));
        }
        return [origin[0] + dx * used, origin[1] + dy * used, bearing - 90];
    }

    private endsPosition(token: CssValue): boolean {
        if (token.kind === "dimension") {
            return ANGLE_UNITS.has(token.unit.toLowerCase());
        }
        return token.kind === "ident" && (RAY_SIZES.has(token.lower) || token.lower === "contain");
    }

    private rayLength(size: string, origin: readonly [number, number], area: Box, dx: number, dy: number): number {
        // §2.1.1: the distances to the lines of the sides extend them to infinity for an origin outside the box.
        const left: number = origin[0] - area[0];
        const right: number = area[0] + area[2] - origin[0];
        const top: number = origin[1] - area[1];
        const bottom: number = area[1] + area[3] - origin[1];
        const sides: ReadonlyArray<number> = [left, right, top, bottom].map(Math.abs);
        const corners: ReadonlyArray<number> = [Math.hypot(left, top), Math.hypot(right, top), Math.hypot(left, bottom), Math.hypot(right, bottom)];
        switch (size) {
            case "farthest-side":
                return Math.max(...sides);
            case "closest-corner":
                return Math.min(...corners);
            case "farthest-corner":
                return Math.max(...corners);
            case "sides": {
                if (left <= 0 || right <= 0 || top <= 0 || bottom <= 0) {
                    return 0;
                }
                const across: number = dx === 0 ? Infinity : (dx > 0 ? right : left) / Math.abs(dx);
                const down: number = dy === 0 ? Infinity : (dy > 0 ? bottom : top) / Math.abs(dy);
                return Math.min(across, down);
            }
            default:
                return Math.min(...sides);
        }
    }

    private rotation(value: CssValue | undefined, direction: number): number {
        // §2.5: auto and reverse follow the path and add the angle; an angle alone is fixed.
        const items: ReadonlyArray<CssValue> = MotionPath.items(value);
        const angle: CssValue | undefined = items.find((item: CssValue) => item.kind !== "ident");
        const reverse: boolean = items.some((item: CssValue) => item.kind === "ident" && item.lower === "reverse");
        const automatic: boolean = items.length === 0 || reverse || items.some((item: CssValue) => item.kind === "ident" && item.lower === "auto");
        return (automatic ? direction + (reverse ? 180 : 0) : 0) + (angle === undefined ? 0 : this.geometry.degrees(angle));
    }

    private isKeyword(value: CssValue | undefined, keyword: string): boolean {
        return value !== undefined && value.kind === "ident" && value.lower === keyword;
    }
}
