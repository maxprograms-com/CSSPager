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

import assert from "node:assert/strict";
import { Color } from "./Rendered.mjs";

export class Outline {
    static path(text) {
        // Absolute M, L, C and Z commands, in font units.
        const segments = [];
        const counts = { M: 1, L: 1, C: 3, Z: 0 };
        const tokens = text.trim().split(/[\s,]+/);
        let command = "";
        let i = 0;
        while (i < tokens.length) {
            if (counts[tokens[i]] !== undefined) {
                command = tokens[i++];
            }
            const points = Array.from({ length: counts[command] }, (unused, n) => [Number(tokens[i + 2 * n]), Number(tokens[i + 2 * n + 1])]);
            i += 2 * points.length;
            segments.push({ op: command === "Z" ? "h" : command.toLowerCase(), points });
        }
        return segments;
    }

    static polygons(segments, closed = true) {
        const result = [];
        let polygon = [];
        const finish = () => {
            if (polygon.length > 1) {
                result.push(closed ? [...polygon, polygon[0]] : polygon);
            }
        };
        for (const { op, points } of segments) {
            if (op === "m") {
                finish();
                polygon = [points[0]];
            } else if (op === "l") {
                polygon.push(points[0]);
            } else if (op === "c") {
                const [x0, y0] = polygon[polygon.length - 1];
                const [[x1, y1], [x2, y2], [x3, y3]] = points;
                for (let step = 1; step <= 32; step++) {
                    const t = step / 32;
                    const u = 1 - t;
                    polygon.push([u ** 3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3,
                        u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3]);
                }
            } else {
                polygon.push(polygon[0]);
                finish();
                polygon = [polygon[0]];
            }
        }
        finish();
        return result;
    }

    static drawn(page, color) {
        // What CSSPager strokes itself, back in font units: 100px for an em of 1000 and the baseline at 80px.
        const painted = page.records.filter((record) => (record.kind === "stroke" || record.kind === "fill") && Color.same(record.color.rgb, color));
        return painted.flatMap((record) => Outline.polygons(record.segments, record.kind === "fill"))
            .map((polygon) => polygon.map(([x, y]) => [10 * x, 10 * (80 - y)]));
    }

    static samples(polygons) {
        return polygons.flatMap((polygon) => polygon.slice(1).flatMap(([x, y], i) => {
            const [px, py] = polygon[i];
            const parts = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 20));
            return Array.from({ length: parts }, (unused, n) => [px + ((x - px) * (n + 1)) / parts, py + ((y - py) * (n + 1)) / parts]);
        }));
    }

    static distance([x, y], polygons) {
        let nearest = Infinity;
        for (const polygon of polygons) {
            for (let i = 1; i < polygon.length; i++) {
                const [ax, ay] = polygon[i - 1];
                const [bx, by] = polygon[i];
                const square = (bx - ax) ** 2 + (by - ay) ** 2;
                const along = square === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / square));
                nearest = Math.min(nearest, Math.hypot(x - ax - along * (bx - ax), y - ay - along * (by - ay)));
            }
        }
        return nearest;
    }

    static same(found, expected, message, tolerance) {
        // Every place of each outline has to be on the other one.
        assert.ok(found.length > 0, message + ": nothing is drawn");
        for (const [from, to, text] of [[expected, found, "missing"], [found, expected, "not expected"]]) {
            for (const point of Outline.samples(from)) {
                const distance = Outline.distance(point, to);
                assert.ok(distance <= tolerance, message + ": " + text + " at " + point.map(Math.round).join() + ", " + distance.toFixed(1) + " units away");
            }
        }
    }
}
