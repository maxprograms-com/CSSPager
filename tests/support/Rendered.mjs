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

import { readFileSync } from "node:fs";
import { ContentInterpreter } from "./ContentInterpreter.mjs";
import { Box, Matrix } from "./Matrix.mjs";
import { PdfFile, PdfStream } from "./PdfFile.mjs";
import { PdfFunction } from "./PdfFunction.mjs";
import { PdfName, PdfRef, PdfString } from "./PdfLexer.mjs";

const PX = 0.75;

export class Color {
    static rgb(value) {
        if (Array.isArray(value)) {
            return value;
        }
        const hex = value.replace("#", "");
        return [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
    }

    static same(rgb, expected, tolerance = 0.012) {
        const wanted = Color.rgb(expected);
        return rgb !== undefined && rgb.every((value, i) => Math.abs(value - wanted[i]) <= tolerance);
    }

    static hex(rgb) {
        return rgb === undefined ? "none" : "#" + rgb.map((value) => Math.round(value * 255).toString(16).padStart(2, "0")).join("");
    }
}

export class Page {
    constructor(document, dictionary, number) {
        const file = document.file;
        this.document = document;
        this.file = file;
        this.dictionary = dictionary;
        this.number = number;
        const box = (name) => {
            const value = this.inherited(name);
            return value === undefined ? undefined : value.map((item) => file.resolve(item));
        };
        this.mediaBox = box("MediaBox");
        this.cropBox = box("CropBox");
        this.bleedBox = box("BleedBox");
        this.trimBox = box("TrimBox");
        this.rotate = this.inherited("Rotate") ?? 0;
        const origin = this.trimBox ?? this.cropBox ?? this.mediaBox;
        this.originX = origin[0];
        this.originTop = origin[3];
        this.width = (origin[2] - origin[0]) / PX;
        this.height = (origin[3] - origin[1]) / PX;
        this.toPixels = [1 / PX, 0, 0, -1 / PX, -this.originX / PX, this.originTop / PX];
        this.cache = undefined;
    }

    inherited(name) {
        const file = this.file;
        let node = this.dictionary;
        while (node instanceof Map) {
            if (node.has(name)) {
                return file.resolve(node.get(name));
            }
            node = file.resolve(node.get("Parent"));
        }
        return undefined;
    }

    content() {
        const file = this.file;
        const contents = file.resolve(this.dictionary.get("Contents"));
        if (contents === undefined || contents === null) {
            return Buffer.alloc(0);
        }
        const parts = Array.isArray(contents) ? contents.map((item) => file.resolve(item)) : [contents];
        return Buffer.concat(parts.flatMap((part) => [part.data(), Buffer.from("\n")]));
    }

    get records() {
        if (this.cache === undefined) {
            const records = [];
            const interpreter = new ContentInterpreter(this.file, records);
            const state = interpreter.initialState(this.toPixels);
            state.clip = new Box(-1e6, -1e6, 1e6, 1e6);
            interpreter.run(this.content(), this.inherited("Resources"), state, this.toPixels);
            this.cache = records;
        }
        return this.cache;
    }

    of(kind) {
        return this.records.filter((record) => record.kind === kind);
    }

    fills(color) {
        return this.of("fill").filter((record) => (color === undefined || Color.same(record.color.rgb, color)) && !record.visible.isEmpty());
    }

    strokes(color) {
        return this.of("stroke").filter((record) => color === undefined || Color.same(record.color.rgb, color));
    }

    images() {
        return this.of("image");
    }

    shadings() {
        return this.of("shading");
    }

    glyphs(color) {
        return this.of("glyph").filter((record) => color === undefined || Color.same(record.color.rgb, color));
    }

    has(color) {
        return this.fills(color).length > 0;
    }

    matches(paint, color) {
        return Color.same(paint.rgb, color);
    }

    union(records, what) {
        if (records.length === 0) {
            throw new Error("Nothing painted for " + what + " on page " + this.number);
        }
        return records.reduce((box, record) => box.union(record.visible), Box.empty());
    }

    box(color) {
        return this.union(this.fills(color), "color " + color);
    }

    boxes(color) {
        return this.fills(color).map((record) => record.visible);
    }

    ink(color) {
        const painted = this.records.filter((record) => {
            if (record.kind === "fill" || record.kind === "stroke") {
                return Color.same(record.color.rgb, color);
            }
            return false;
        });
        return this.union(painted.map((record) => {
            if (record.kind === "fill") {
                return record;
            }
            const half = record.lineWidth / 2;
            const box = record.box;
            return { visible: new Box(box.x0 - half, box.y0 - half, box.x1 + half, box.y1 + half) };
        }), "color " + color);
    }

    lines(color) {
        const glyphs = this.glyphs(color).filter((glyph) => !glyph.vertical);
        const sorted = glyphs.slice().sort((a, b) => a.y - b.y || a.x - b.x);
        const groups = [];
        for (const glyph of sorted) {
            const last = groups[groups.length - 1];
            if (last !== undefined && Math.abs(glyph.y - last.y) < 1) {
                last.glyphs.push(glyph);
            } else {
                groups.push({ y: glyph.y, glyphs: [glyph] });
            }
        }
        return groups.map((group) => {
            const ordered = group.glyphs.sort((a, b) => a.x - b.x);
            let text = "";
            let end;
            for (const glyph of ordered) {
                if (end !== undefined && glyph.x - end > glyph.size * 0.25 && !text.endsWith(" ")) {
                    text += " ";
                }
                text += glyph.text;
                end = glyph.x + glyph.width;
            }
            const visible = ordered.filter((glyph) => glyph.text.trim() !== "");
            const first = visible[0] ?? ordered[0];
            const final = visible[visible.length - 1] ?? ordered[ordered.length - 1];
            return { y: group.y, text: text.trim(), x: first.x, end: final.x + final.width, size: first.size, glyphs: ordered };
        }).filter((line) => line.text !== "");
    }

    strings(color) {
        return this.lines(color).map((line) => line.text);
    }

    text() {
        return this.strings().join("\n");
    }

    find(string) {
        for (const line of this.lines()) {
            let joined = "";
            const owners = [];
            let end;
            for (const glyph of line.glyphs) {
                if (end !== undefined && glyph.x - end > glyph.size * 0.25 && !joined.endsWith(" ")) {
                    joined += " ";
                    owners.push(glyph);
                }
                for (let i = 0; i < glyph.text.length; i++) {
                    owners.push(glyph);
                }
                joined += glyph.text;
                end = glyph.x + glyph.width;
            }
            const at = joined.indexOf(string);
            if (at !== -1) {
                const glyphs = owners.slice(at, at + string.length);
                const first = glyphs[0];
                const last = glyphs[glyphs.length - 1];
                return {
                    x: first.x, y: first.y, end: last.x + last.width, width: last.x + last.width - first.x, size: first.size,
                    font: first.font, glyphs
                };
            }
        }
        throw new Error("Text not found on page " + this.number + ": " + string + " in " + JSON.stringify(this.strings()));
    }

    flatten(segments) {
        const polygons = [];
        let polygon = [];
        for (const segment of segments) {
            if (segment.op === "m") {
                if (polygon.length > 1) {
                    polygons.push(polygon);
                }
                polygon = [segment.points[0]];
            } else if (segment.op === "l") {
                polygon.push(segment.points[0]);
            } else if (segment.op === "c") {
                const [x0, y0] = polygon[polygon.length - 1];
                const [[x1, y1], [x2, y2], [x3, y3]] = segment.points;
                for (let step = 1; step <= 24; step++) {
                    const t = step / 24;
                    const u = 1 - t;
                    polygon.push([
                        u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
                        u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3
                    ]);
                }
            } else if (polygon.length > 0) {
                polygon.push(polygon[0]);
                polygons.push(polygon);
                polygon = [polygon[0]];
            }
        }
        if (polygon.length > 1) {
            polygons.push(polygon);
        }
        return polygons;
    }

    inside(segments, evenOdd, x, y) {
        let winding = 0;
        let crossings = 0;
        for (const polygon of this.flatten(segments)) {
            for (let i = 0; i < polygon.length; i++) {
                const [ax, ay] = polygon[i];
                const [bx, by] = polygon[(i + 1) % polygon.length];
                if ((ay <= y) !== (by <= y) && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) {
                    winding += by > ay ? 1 : -1;
                    crossings++;
                }
            }
        }
        return evenOdd ? crossings % 2 === 1 : winding !== 0;
    }

    nearStroke(record, x, y) {
        const half = record.lineWidth / 2;
        const pattern = record.dash.array.length % 2 === 1 ? [...record.dash.array, ...record.dash.array] : record.dash.array;
        const total = pattern.reduce((sum, value) => sum + value, 0);
        for (const polygon of this.flatten(record.segments)) {
            const points = polygon.filter((point, i) => i === 0 || Math.hypot(point[0] - polygon[i - 1][0], point[1] - polygon[i - 1][1]) > 1e-6);
            if (points.length === 1) {
                const [dx, dy] = [x - points[0][0], y - points[0][1]];
                if ((record.cap === 1 && Math.hypot(dx, dy) <= half) || (record.cap === 2 && Math.abs(dx) <= half && Math.abs(dy) <= half)) {
                    return true;
                }
                continue;
            }
            const first = points[0];
            const last = points[points.length - 1];
            const closed = Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-6;
            let travelled = record.dash.phase;
            for (let i = 0; i + 1 < points.length; i++) {
                const [ax, ay] = points[i];
                const [bx, by] = points[i + 1];
                const length = Math.hypot(bx - ax, by - ay);
                const along = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length;
                const across = Math.abs((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / length;
                const before = i === 0 && !closed && record.cap !== 0 ? half : 0;
                const after = i + 2 === points.length && !closed && record.cap !== 0 ? half : 0;
                if (along >= -before && along <= length + after && across <= half) {
                    const beyond = along < 0 ? -along : along > length ? along - length : 0;
                    if (total === 0) {
                        if (record.cap !== 1 || Math.hypot(beyond, across) <= half) {
                            return true;
                        }
                    } else {
                        const place = (travelled + Math.min(length, Math.max(0, along))) % total;
                        if (this.onDash(pattern, total, place, record.cap, half, across, beyond)) {
                            return true;
                        }
                    }
                }
                travelled += length;
            }
            const corners = closed ? points.length - 1 : points.length - 2;
            for (let i = 1; total === 0 && i <= corners; i++) {
                if (this.inJoin(record, points[i - 1], points[i], points[i === points.length - 1 ? 1 : i + 1], x, y)) {
                    return true;
                }
            }
        }
        return false;
    }

    onDash(pattern, total, place, cap, half, across, beyond) {
        let start = 0;
        for (let i = 0; i < pattern.length; i++) {
            const end = start + pattern[i];
            if (i % 2 === 0) {
                if (cap === 0 && place >= start && place < end) {
                    return true;
                }
                for (const shift of [-total, 0, total]) {
                    const gap = Math.max(start + shift - place, place - end - shift, 0) + beyond;
                    if (cap !== 0 && (cap === 1 ? Math.hypot(gap, across) : gap) <= half) {
                        return true;
                    }
                }
            }
            start = end;
        }
        return false;
    }

    inJoin(record, previous, vertex, next, x, y) {
        const half = record.lineWidth / 2;
        const unit = (from, to) => {
            const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
            return [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
        };
        const incoming = unit(previous, vertex);
        const outgoing = unit(vertex, next);
        if (Math.abs(incoming[0] * outgoing[1] - incoming[1] * outgoing[0]) < 1e-6) {
            return false;
        }
        if (record.join === 1) {
            return Math.hypot(x - vertex[0], y - vertex[1]) <= half;
        }
        const outer = (direction, other, sign) => {
            const normal = [-direction[1], direction[0]];
            return (normal[0] * other[0] + normal[1] * other[1]) * sign > 0 ? [-normal[0], -normal[1]] : normal;
        };
        const one = outer(incoming, outgoing, 1);
        const two = outer(outgoing, incoming, -1);
        const corners = [vertex, [vertex[0] + one[0] * half, vertex[1] + one[1] * half]];
        const spread = 1 + one[0] * two[0] + one[1] * two[1];
        if (record.join === 0 && Math.sqrt(2 / spread) <= record.miter) {
            corners.push([vertex[0] + ((one[0] + two[0]) * half) / spread, vertex[1] + ((one[1] + two[1]) * half) / spread]);
        }
        corners.push([vertex[0] + two[0] * half, vertex[1] + two[1] * half]);
        const outline = corners.map((point, i) => ({ op: i === 0 ? "m" : "l", points: [point] }));
        outline.push({ op: "h", points: [] });
        return this.inside(outline, false, x, y);
    }

    covers(record, x, y) {
        if (record.clips.some((clip) => !this.inside(clip.segments, clip.evenOdd, x, y))) {
            return false;
        }
        if (record.kind === "fill") {
            return this.inside(record.segments, record.evenOdd, x, y);
        }
        if (record.kind === "stroke") {
            return this.nearStroke(record, x, y);
        }
        if (record.kind === "image") {
            const [u, v] = Matrix.apply(Matrix.invert(record.matrix), x, y);
            return u >= 0 && u <= 1 && v >= 0 && v <= 1;
        }
        return record.kind === "shading" && x >= record.visible.x0 && x <= record.visible.x1 && y >= record.visible.y0 && y <= record.visible.y1;
    }

    shadingColor(shading, matrix, x, y) {
        const [u, v] = Matrix.apply(Matrix.invert(matrix), x, y);
        const coords = shading.coords;
        const domain = shading.domain ?? [0, 1];
        const extend = shading.extend ?? [false, false];
        let t;
        if (shading.type === 2) {
            const dx = coords[2] - coords[0];
            const dy = coords[3] - coords[1];
            t = ((u - coords[0]) * dx + (v - coords[1]) * dy) / (dx * dx + dy * dy);
        } else if (shading.type === 3) {
            const [x0, y0, r0, x1, y1, r1] = coords;
            // Circles that are all points make a line without width, which has no color of its own.
            if (r0 === 0 && r1 === 0) {
                return undefined;
            }
            const dx = x1 - x0;
            const dy = y1 - y0;
            const dr = r1 - r0;
            const a = dx * dx + dy * dy - dr * dr;
            const b = -2 * ((u - x0) * dx + (v - y0) * dy + r0 * dr);
            const c = (u - x0) * (u - x0) + (v - y0) * (v - y0) - r0 * r0;
            let roots = [];
            if (Math.abs(a) < 1e-9) {
                roots = [-c / b];
            } else if (b * b - 4 * a * c >= 0) {
                const root = Math.sqrt(b * b - 4 * a * c);
                roots = [(-b + root) / (2 * a), (-b - root) / (2 * a)];
            }
            t = roots.filter((value) => r0 + value * dr >= 0 && (value >= 0 || extend[0]) && (value <= 1 || extend[1]))
                .sort((first, second) => second - first)[0];
        } else if (shading.type === 1) {
            // ISO 32000-2, 8.7.4.5: the matrix maps the domain to the space of the shading, and nothing is painted outside of it.
            const place = shading.matrix === undefined ? [u, v] : Matrix.apply(Matrix.invert(shading.matrix), u, v);
            const [x0, x1, y0, y1] = shading.domain ?? [0, 1, 0, 1];
            if (place[0] < x0 || place[0] > x1 || place[1] < y0 || place[1] > y1) {
                return undefined;
            }
            return new PdfFunction(this.file).evaluate(shading.function, place);
        }
        if (t === undefined || (t < 0 && !extend[0]) || (t > 1 && !extend[1])) {
            return undefined;
        }
        const clamped = Math.min(1, Math.max(0, t));
        return new PdfFunction(this.file).evaluate(shading.function, [domain[0] + clamped * (domain[1] - domain[0])]);
    }

    imagePixel(record, column, row) {
        const stream = record.stream;
        const file = this.file;
        const data = stream.data();
        const bits = stream.get("BitsPerComponent") ?? 1;
        let space = stream.get("ColorSpace");
        const interpreter = new ContentInterpreter(file, []);
        space = space === undefined ? "DeviceGray" : interpreter.describeSpace(space);
        const family = typeof space === "string" ? space : space.family;
        const count = family === "DeviceRGB" || family === "CalRGB" ? 3 : family === "DeviceCMYK" ? 4 : family === "DeviceGray" ? 1 : space.count;
        const rowBytes = Math.ceil((record.pixelWidth * count * bits) / 8);
        const read = (component) => {
            let value = 0;
            let bit = row * rowBytes * 8 + (column * count + component) * bits;
            for (let i = 0; i < bits; i++, bit++) {
                value = value * 2 + ((data[bit >> 3] >> (7 - (bit & 7))) & 1);
            }
            return value;
        };
        const maximum = Math.pow(2, bits) - 1;
        const raw = Array.from({ length: count }, (unused, component) => read(component));
        if (family === "Indexed") {
            const base = space.base;
            const size = typeof base === "string" ? (base === "DeviceRGB" ? 3 : base === "DeviceCMYK" ? 4 : 1) : base.count;
            const lookup = space.lookup instanceof PdfStream ? space.lookup.data() : space.lookup.bytes;
            const entry = Array.from({ length: size }, (unused, i) => lookup[raw[0] * size + i] / 255);
            return interpreter.rgb(base, entry);
        }
        const decode = stream.get("Decode");
        const values = raw.map((value, i) => {
            const low = decode === undefined ? 0 : decode[2 * i];
            const high = decode === undefined ? 1 : decode[2 * i + 1];
            return low + (value / maximum) * (high - low);
        });
        return interpreter.rgb(space, values);
    }

    colorOf(record, x, y) {
        if (record.kind === "shading") {
            const values = this.shadingColor(record.shading, record.matrix, x, y);
            return values === undefined ? undefined : new ContentInterpreter(this.file, []).rgb(record.shading.space, values);
        }
        if (record.kind === "image") {
            const [u, v] = Matrix.apply(Matrix.invert(record.matrix), x, y);
            if (record.stream.filters().includes("DCTDecode") || record.stream.filters().includes("JPXDecode")) {
                return undefined;
            }
            const column = Math.min(record.pixelWidth - 1, Math.floor(u * record.pixelWidth));
            const row = Math.min(record.pixelHeight - 1, Math.floor((1 - v) * record.pixelHeight));
            return record.stencil ? record.color.rgb : this.imagePixel(record, column, row);
        }
        const color = record.color;
        if (color.pattern !== undefined) {
            const pattern = color.pattern;
            if (pattern.type === "shading") {
                const values = this.shadingColor(pattern.shading, pattern.matrix, x, y);
                return values === undefined ? undefined : new ContentInterpreter(this.file, []).rgb(pattern.shading.space, values);
            }
            const [u, v] = Matrix.apply(Matrix.invert(pattern.matrix), x, y);
            const wrap = (value, start, step) => start + ((((value - start) % step) + step) % step);
            const [px, py] = Matrix.apply(pattern.matrix, wrap(u, pattern.bbox[0], Math.abs(pattern.xStep)),
                wrap(v, pattern.bbox[1], Math.abs(pattern.yStep)));
            for (let i = pattern.paints.length - 1; i >= 0; i--) {
                if (this.covers(pattern.paints[i], px, py)) {
                    return this.colorOf(pattern.paints[i], px, py);
                }
            }
            return undefined;
        }
        return color.rgb;
    }

    colorAt(x, y) {
        const records = this.records;
        for (let i = records.length - 1; i >= 0; i--) {
            const record = records[i];
            if (record.kind !== "glyph" && this.covers(record, x, y)) {
                const color = this.colorOf(record, x, y);
                // A paint that its mask or its alpha hides completely at this point lets what is under it show.
                if (color !== undefined && this.opacityAt(record, x, y) > 0) {
                    return color;
                }
            }
        }
        return [1, 1, 1];
    }

    maskAt(mask, x, y) {
        if (mask === null || mask === undefined) {
            return 1;
        }
        const { color, alpha } = this.composite(mask.paints, x, y, mask.backdrop, true);
        const value = mask.type === "Alpha" ? alpha : 0.3 * color[0] + 0.59 * color[1] + 0.11 * color[2];
        return mask.transfer === undefined ? value : new PdfFunction(this.file).evaluate(mask.transfer, [value])[0];
    }

    opacityAt(record, x, y) {
        let opacity = record.alpha * record.groupAlpha * this.maskAt(record.softMask, x, y);
        for (const group of record.groups) {
            opacity *= this.maskAt(group.softMask, x, y);
        }
        const mask = record.kind === "image" ? record.stream.get("SMask") : undefined;
        if (mask instanceof PdfStream) {
            const pixels = { kind: "image", stream: mask, matrix: record.matrix, pixelWidth: mask.get("Width"), pixelHeight: mask.get("Height") };
            opacity *= this.colorOf(pixels, x, y)[0];
        }
        return opacity;
    }

    inCell(record, x, y) {
        if (record.mode % 4 === 3 || record.clips.some((clip) => !this.inside(clip.segments, clip.evenOdd, x, y))) {
            return false;
        }
        return x >= record.box.x0 && x <= record.box.x1 && y >= record.box.y0 && y <= record.box.y1;
    }

    composite(records, x, y, backdrop, cells = false) {
        let color = backdrop;
        let alpha = 0;
        for (const record of records) {
            // A mask made of text counts its glyph cells, as a text clip does.
            const covered = record.kind === "glyph" ? cells && this.inCell(record, x, y) : this.covers(record, x, y);
            const paint = covered ? this.colorOf(record, x, y) : undefined;
            if (paint !== undefined) {
                const opacity = this.opacityAt(record, x, y);
                color = color.map((value, i) => value * (1 - opacity) + paint[i] * opacity);
                alpha += opacity - alpha * opacity;
            }
        }
        return { color, alpha };
    }

    seenAt(x, y) {
        // colorAt gives the topmost paint as it is, which cannot measure a blurred or translucent one.
        return this.composite(this.records, x, y, [1, 1, 1]).color;
    }

    get annotations() {
        const file = this.file;
        const list = file.resolve(this.dictionary.get("Annots")) ?? [];
        return list.map((item) => {
            const annotation = file.resolve(item);
            const rect = annotation.get("Rect") === undefined ? [0, 0, 0, 0] : file.resolve(annotation.get("Rect")).map((value) => file.resolve(value));
            const box = Box.ofPoints([Matrix.apply(this.toPixels, rect[0], rect[1]), Matrix.apply(this.toPixels, rect[2], rect[3])]);
            const action = file.resolve(annotation.get("A"));
            const destination = annotation.get("Dest") ?? (action !== undefined ? action.get("D") : undefined);
            const uri = action !== undefined && action.has("URI") ? file.resolve(action.get("URI")).text() : undefined;
            return {
                subtype: file.name(annotation.get("Subtype")), box, uri, dictionary: annotation,
                destination: destination === undefined ? undefined : this.document.destination(destination)
            };
        });
    }

    links() {
        return this.annotations.filter((annotation) => annotation.subtype === "Link");
    }
}

export class Rendered {
    constructor(path, warnings) {
        this.path = path;
        this.warnings = warnings;
        this.bytes = readFileSync(path);
        this.file = new PdfFile(this.bytes);
        this.pages = [];
        this.pageObjects = [];
        this.walk(this.file.catalog().get("Pages"));
    }

    walk(reference) {
        const node = this.file.resolve(reference);
        const kids = this.file.resolve(node.get("Kids"));
        if (kids === undefined) {
            this.pageObjects.push(reference instanceof PdfRef ? reference.num : 0);
            this.pages.push(new Page(this, node, this.pages.length + 1));
            return;
        }
        for (const kid of kids) {
            this.walk(kid);
        }
    }

    page(number = 1) {
        const page = this.pages[number - 1];
        if (page === undefined) {
            throw new Error("No page " + number + ": the document has " + this.pages.length);
        }
        return page;
    }

    get count() {
        return this.pages.length;
    }

    strings() {
        return this.pages.flatMap((page) => page.strings());
    }

    text() {
        return this.pages.map((page) => page.text()).join("\f");
    }

    pageOf(string) {
        const found = this.pages.findIndex((page) => page.text().includes(string));
        if (found === -1) {
            throw new Error("Text on no page: " + string);
        }
        return found + 1;
    }

    destinations() {
        const file = this.file;
        const result = new Map();
        const catalog = file.catalog();
        const visit = (reference) => {
            const node = file.resolve(reference);
            if (!(node instanceof Map)) {
                return;
            }
            const names = file.resolve(node.get("Names")) ?? [];
            for (let i = 0; i + 1 < names.length; i += 2) {
                result.set(file.resolve(names[i]).text(), names[i + 1]);
            }
            for (const kid of file.resolve(node.get("Kids")) ?? []) {
                visit(kid);
            }
        };
        visit(file.get(catalog, "Names", "Dests"));
        const old = file.resolve(catalog.get("Dests"));
        if (old instanceof Map) {
            for (const [name, value] of old) {
                result.set(name, value);
            }
        }
        return result;
    }

    destination(value) {
        const file = this.file;
        let target = file.resolve(value);
        let name;
        if (target instanceof PdfString || target instanceof PdfName) {
            name = target instanceof PdfName ? target.value : target.text();
            target = file.resolve(this.destinations().get(name));
        }
        if (target instanceof Map) {
            target = file.resolve(target.get("D"));
        }
        if (!Array.isArray(target)) {
            return { name };
        }
        const page = this.pageObjects.indexOf(target[0].num) + 1;
        const kind = file.name(target[1]);
        const left = kind === "XYZ" ? file.resolve(target[2]) : undefined;
        const top = kind === "XYZ" ? file.resolve(target[3]) : kind === "FitH" ? file.resolve(target[2]) : undefined;
        const holder = this.pages[page - 1];
        return {
            name, page, kind,
            x: left === undefined || left === null ? undefined : (left - holder.originX) / PX,
            y: top === undefined || top === null ? undefined : (holder.originTop - top) / PX
        };
    }

    outlines() {
        const file = this.file;
        const read = (first) => {
            const result = [];
            let item = file.resolve(first);
            while (item instanceof Map) {
                const action = file.resolve(item.get("A"));
                const target = item.get("Dest") ?? (action === undefined ? undefined : action.get("D"));
                const count = file.resolve(item.get("Count")) ?? 0;
                result.push({
                    title: file.resolve(item.get("Title")).text(), open: count > 0, count,
                    destination: target === undefined ? undefined : this.destination(target), children: read(item.get("First"))
                });
                item = file.resolve(item.get("Next"));
            }
            return result;
        };
        const root = file.get(file.catalog(), "Outlines");
        return root === undefined || root === null ? [] : read(root.get("First"));
    }

    get language() {
        const value = this.file.resolve(this.file.catalog().get("Lang"));
        return value === undefined ? undefined : value.text();
    }

    fontNames() {
        return new Set(this.pages.flatMap((page) => page.of("glyph").map((glyph) => glyph.font)));
    }
}
