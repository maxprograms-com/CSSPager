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

import { Box, Matrix } from "./Matrix.mjs";
import { PdfStream } from "./PdfFile.mjs";
import { PdfFont } from "./PdfFont.mjs";
import { PdfKeyword, PdfLexer, PdfName, PdfString } from "./PdfLexer.mjs";

export class ContentInterpreter {
    constructor(file, records) {
        this.file = file;
        this.records = records;
        this.fonts = new Map();
    }

    initialState(matrix) {
        const black = { space: "DeviceGray", components: [0], rgb: [0, 0, 0] };
        return {
            ctm: matrix, clip: Box.everything(), clips: [], fill: black, stroke: black, fillSpace: "DeviceGray", strokeSpace: "DeviceGray",
            lineWidth: 1, cap: 0, join: 0, miter: 10, dash: { array: [], phase: 0 }, fillAlpha: 1, strokeAlpha: 1, blend: "Normal",
            softMask: null, overprint: false, intent: undefined, groups: [], font: undefined, size: 0, charSpacing: 0, wordSpacing: 0,
            horizontal: 1, leading: 0, mode: 0, rise: 0
        };
    }

    run(content, resources, state, base) {
        const lexer = new PdfLexer(content, 0);
        const operands = [];
        const stack = [];
        const context = { state, resources, base, path: [], clipRule: undefined, textMatrix: Matrix.identity(), lineMatrix: Matrix.identity(), marks: [] };
        while (!lexer.atEnd()) {
            const token = lexer.next();
            if (!(token instanceof PdfKeyword)) {
                operands.push(token);
                continue;
            }
            const operator = token.value;
            if (operator === "q") {
                stack.push({ ...context.state });
            } else if (operator === "Q") {
                context.state = stack.pop() ?? context.state;
            } else if (operator === "BI") {
                this.inlineImage(lexer, context);
            } else {
                this.execute(operator, operands, context);
            }
            operands.length = 0;
        }
    }

    resource(context, category, name) {
        return this.file.get(context.resources, category, name);
    }

    execute(operator, operands, context) {
        const state = context.state;
        const numbers = operands.map((value) => (typeof value === "number" ? value : 0));
        switch (operator) {
            case "cm":
                state.ctm = Matrix.multiply(numbers, state.ctm);
                break;
            case "w":
                state.lineWidth = numbers[0];
                break;
            case "J":
                state.cap = numbers[0];
                break;
            case "j":
                state.join = numbers[0];
                break;
            case "M":
                state.miter = numbers[0];
                break;
            case "d":
                state.dash = { array: operands[0], phase: numbers[1] };
                break;
            case "ri":
                state.intent = operands[0].value;
                break;
            case "gs":
                this.graphicsState(this.resource(context, "ExtGState", operands[0].value), context);
                break;
            case "m":
                context.path.push({ op: "m", points: [Matrix.apply(state.ctm, numbers[0], numbers[1])] });
                break;
            case "l":
                context.path.push({ op: "l", points: [Matrix.apply(state.ctm, numbers[0], numbers[1])] });
                break;
            case "c":
                context.path.push({ op: "c", points: [0, 2, 4].map((i) => Matrix.apply(state.ctm, numbers[i], numbers[i + 1])) });
                break;
            case "v": {
                const current = this.currentPoint(context);
                const second = Matrix.apply(state.ctm, numbers[0], numbers[1]);
                context.path.push({ op: "c", points: [current, second, Matrix.apply(state.ctm, numbers[2], numbers[3])] });
                break;
            }
            case "y": {
                const end = Matrix.apply(state.ctm, numbers[2], numbers[3]);
                context.path.push({ op: "c", points: [Matrix.apply(state.ctm, numbers[0], numbers[1]), end, end] });
                break;
            }
            case "h":
                context.path.push({ op: "h", points: [] });
                break;
            case "re": {
                const [x, y, width, height] = numbers;
                context.path.push({ op: "m", points: [Matrix.apply(state.ctm, x, y)] });
                context.path.push({ op: "l", points: [Matrix.apply(state.ctm, x + width, y)] });
                context.path.push({ op: "l", points: [Matrix.apply(state.ctm, x + width, y + height)] });
                context.path.push({ op: "l", points: [Matrix.apply(state.ctm, x, y + height)] });
                context.path.push({ op: "h", points: [] });
                break;
            }
            case "W":
            case "W*":
                context.clipRule = operator;
                break;
            case "f":
            case "F":
            case "f*":
                this.paint(context, true, false, operator === "f*");
                break;
            case "S":
            case "s":
                this.paint(context, false, true, false);
                break;
            case "B":
            case "B*":
            case "b":
            case "b*":
                this.paint(context, true, true, operator.endsWith("*"));
                break;
            case "n":
                this.paint(context, false, false, false);
                break;
            case "CS":
                state.strokeSpace = this.colorSpace(operands[0], context);
                state.stroke = this.initialColor(state.strokeSpace);
                break;
            case "cs":
                state.fillSpace = this.colorSpace(operands[0], context);
                state.fill = this.initialColor(state.fillSpace);
                break;
            case "SC":
            case "SCN":
                state.stroke = this.color(state.strokeSpace, operands, context);
                break;
            case "sc":
            case "scn":
                state.fill = this.color(state.fillSpace, operands, context);
                break;
            case "G":
            case "g":
                this.device(state, operator === "g", "DeviceGray", numbers);
                break;
            case "RG":
            case "rg":
                this.device(state, operator === "rg", "DeviceRGB", numbers);
                break;
            case "K":
            case "k":
                this.device(state, operator === "k", "DeviceCMYK", numbers);
                break;
            case "sh":
                this.shading(this.resource(context, "Shading", operands[0].value), context);
                break;
            case "Do":
                this.external(this.resource(context, "XObject", operands[0].value), context);
                break;
            case "BMC":
                context.marks.push({ tag: operands[0].value });
                break;
            case "BDC":
                context.marks.push({ tag: operands[0].value });
                break;
            case "EMC":
                context.marks.pop();
                break;
            case "BT":
                context.textMatrix = Matrix.identity();
                context.lineMatrix = Matrix.identity();
                context.textClip = [];
                break;
            case "ET":
                this.clipToText(context);
                break;
            case "Tc":
                state.charSpacing = numbers[0];
                break;
            case "Tw":
                state.wordSpacing = numbers[0];
                break;
            case "Tz":
                state.horizontal = numbers[0] / 100;
                break;
            case "TL":
                state.leading = numbers[0];
                break;
            case "Tr":
                state.mode = numbers[0];
                break;
            case "Ts":
                state.rise = numbers[0];
                break;
            case "Tf":
                state.font = this.font(context, operands[0].value);
                state.size = numbers[1];
                break;
            case "Td":
                this.moveLine(context, numbers[0], numbers[1]);
                break;
            case "TD":
                state.leading = -numbers[1];
                this.moveLine(context, numbers[0], numbers[1]);
                break;
            case "Tm":
                context.lineMatrix = numbers;
                context.textMatrix = numbers;
                break;
            case "T*":
                this.moveLine(context, 0, -state.leading);
                break;
            case "Tj":
                this.show(context, operands[0]);
                break;
            case "TJ":
                for (const item of operands[0]) {
                    if (typeof item === "number") {
                        this.adjust(context, item);
                    } else {
                        this.show(context, item);
                    }
                }
                break;
            case "'":
                this.moveLine(context, 0, -state.leading);
                this.show(context, operands[0]);
                break;
            case "\"":
                state.wordSpacing = numbers[0];
                state.charSpacing = numbers[1];
                this.moveLine(context, 0, -state.leading);
                this.show(context, operands[2]);
                break;
            default:
                break;
        }
    }

    clipToText(context) {
        const boxes = context.textClip ?? [];
        if (boxes.length === 0) {
            return;
        }
        // Without glyph outlines a text clip is taken as the union of the glyph cells.
        const segments = boxes.flatMap((box) => [
            { op: "m", points: [[box.x0, box.y0]] }, { op: "l", points: [[box.x1, box.y0]] }, { op: "l", points: [[box.x1, box.y1]] },
            { op: "l", points: [[box.x0, box.y1]] }, { op: "h", points: [] }
        ]);
        const union = boxes.reduce((whole, box) => whole.union(box), Box.empty());
        const state = context.state;
        state.clip = state.clip.intersect(union);
        state.clips = [...state.clips, { segments, evenOdd: false, box: union }];
        context.textClip = [];
    }

    currentPoint(context) {
        for (let i = context.path.length - 1; i >= 0; i--) {
            const points = context.path[i].points;
            if (points.length > 0) {
                return points[points.length - 1];
            }
        }
        return [0, 0];
    }

    graphicsState(dictionary, context) {
        const state = context.state;
        const file = this.file;
        for (const [key, raw] of dictionary) {
            const value = file.resolve(raw);
            if (key === "ca") {
                state.fillAlpha = value;
            } else if (key === "CA") {
                state.strokeAlpha = value;
            } else if (key === "BM") {
                state.blend = Array.isArray(value) ? file.name(value[0]) : value.value;
            } else if (key === "SMask") {
                state.softMask = value instanceof Map ? this.mask(value, context) : null;
            } else if (key === "OP") {
                state.overprint = value;
            } else if (key === "LW") {
                state.lineWidth = value;
            } else if (key === "RI") {
                state.intent = value.value;
            }
        }
    }

    mask(dictionary, context) {
        const form = this.file.resolve(dictionary.get("G"));
        const records = [];
        const inner = new ContentInterpreter(this.file, records);
        const matrix = this.matrixOf(form, context.state.ctm);
        inner.run(form.data(), form.get("Resources") ?? context.resources, inner.initialState(matrix), matrix);
        // ISO 32000-2, 11.6.5: BC is the backdrop of a luminosity mask, and TR maps the values of the mask.
        const outside = this.file.resolve(dictionary.get("BC"));
        const space = this.file.get(form.get("Group"), "CS");
        const backdrop = outside === undefined || space === undefined ? undefined
            : this.rgb(this.describeSpace(space), outside.map((value) => this.file.resolve(value)));
        const transfer = this.file.resolve(dictionary.get("TR"));
        return {
            type: this.file.name(dictionary.get("S")), paints: records, backdrop: backdrop ?? [0, 0, 0],
            transfer: transfer === undefined || transfer instanceof PdfName ? undefined : transfer
        };
    }

    matrixOf(form, outer) {
        const matrix = form.get("Matrix");
        return matrix === undefined ? outer : Matrix.multiply(matrix.map((value) => this.file.resolve(value)), outer);
    }

    common(context) {
        const state = context.state;
        let alpha = 1;
        let blend = "Normal";
        for (const group of state.groups) {
            alpha *= group.alpha;
            if (group.blend !== "Normal") {
                blend = group.blend;
            }
        }
        return {
            order: this.records.length, clip: state.clip, clips: state.clips, groups: state.groups, groupAlpha: alpha, groupBlend: blend,
            softMask: state.softMask, marks: context.marks.map((mark) => mark.tag), matrix: state.ctm, intent: state.intent
        };
    }

    paint(context, fill, stroke, evenOdd) {
        const state = context.state;
        const points = context.path.flatMap((segment) => segment.points);
        const bounds = Box.ofPoints(points);
        const scale = Matrix.scale(state.ctm);
        if (fill && points.length > 0) {
            this.records.push({
                kind: "fill", ...this.common(context), box: bounds, visible: bounds.intersect(state.clip), color: state.fill,
                alpha: state.fillAlpha, blend: state.blend, evenOdd, segments: context.path, overprint: state.overprint
            });
        }
        if (stroke && points.length > 0) {
            this.records.push({
                kind: "stroke", ...this.common(context), box: bounds, visible: bounds, color: state.stroke, alpha: state.strokeAlpha,
                blend: state.blend, segments: context.path, lineWidth: state.lineWidth * scale, cap: state.cap, join: state.join,
                miter: state.miter, dash: { array: state.dash.array.map((value) => value * scale), phase: state.dash.phase * scale }
            });
        }
        if (context.clipRule !== undefined) {
            state.clip = state.clip.intersect(bounds);
            state.clips = [...state.clips, { segments: context.path, evenOdd: context.clipRule === "W*", box: bounds }];
            context.clipRule = undefined;
        }
        context.path = [];
    }

    colorSpace(operand, context) {
        const name = operand.value;
        if (name === "DeviceGray" || name === "DeviceRGB" || name === "DeviceCMYK" || name === "Pattern") {
            return name;
        }
        return this.describeSpace(this.resource(context, "ColorSpace", name));
    }

    describeSpace(space) {
        const file = this.file;
        if (space instanceof PdfName) {
            return space.value;
        }
        const family = file.name(space[0]);
        if (family === "ICCBased") {
            const profile = file.resolve(space[1]);
            return { family, count: profile.get("N"), profile };
        }
        if (family === "Separation") {
            return { family, count: 1, names: [file.name(space[1])], alternate: this.describeSpace(file.resolve(space[2])), transform: space[3] };
        }
        if (family === "DeviceN") {
            const names = file.resolve(space[1]).map((item) => file.name(item));
            return { family, count: names.length, names, alternate: this.describeSpace(file.resolve(space[2])), transform: space[3] };
        }
        if (family === "Indexed") {
            return { family, count: 1, base: this.describeSpace(file.resolve(space[1])), lookup: file.resolve(space[3]) };
        }
        if (family === "Pattern") {
            return space.length > 1 ? { family, base: this.describeSpace(file.resolve(space[1])) } : "Pattern";
        }
        return { family, count: family === "CalGray" ? 1 : 3, parameters: file.resolve(space[1]) };
    }

    rgb(space, components) {
        const family = typeof space === "string" ? space : space.family;
        const count = components.length;
        if (family === "Lab") {
            return this.labToRgb(components);
        }
        if (family === "Separation" || family === "DeviceN") {
            return undefined;
        }
        if (count === 1) {
            return [components[0], components[0], components[0]];
        }
        if (count === 3) {
            return [...components];
        }
        if (count === 4) {
            const [c, m, y, k] = components;
            return [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)];
        }
        return undefined;
    }

    labToRgb([l, a, b]) {
        const fy = (l + 16) / 116;
        const fx = fy + a / 500;
        const fz = fy - b / 200;
        const cube = (value) => (value > 6 / 29 ? value * value * value : 3 * (6 / 29) * (6 / 29) * (value - 4 / 29));
        const x = 0.9642 * cube(fx);
        const y = cube(fy);
        const z = 0.8249 * cube(fz);
        const linear = [
            3.1338561 * x - 1.6168667 * y - 0.4906146 * z,
            -0.9787684 * x + 1.9161415 * y + 0.033454 * z,
            0.0719453 * x - 0.2289914 * y + 1.4052427 * z
        ];
        return linear.map((value) => {
            const clipped = Math.min(1, Math.max(0, value));
            return clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * Math.pow(clipped, 1 / 2.4) - 0.055;
        });
    }

    initialColor(space) {
        const count = typeof space === "string" ? (space === "DeviceRGB" ? 3 : space === "DeviceCMYK" ? 4 : 1) : (space.count ?? 1);
        const components = new Array(count).fill(0);
        return { space, components, rgb: this.rgb(space, components) };
    }

    device(state, fill, space, components) {
        const color = { space, components: components.slice(0), rgb: this.rgb(space, components) };
        if (fill) {
            state.fillSpace = space;
            state.fill = color;
        } else {
            state.strokeSpace = space;
            state.stroke = color;
        }
    }

    color(space, operands, context) {
        const last = operands[operands.length - 1];
        const components = operands.filter((value) => typeof value === "number");
        if (last instanceof PdfName) {
            const pattern = this.pattern(this.resource(context, "Pattern", last.value), context);
            return { space: "Pattern", components, rgb: undefined, pattern };
        }
        return { space, components, rgb: this.rgb(space, components) };
    }

    pattern(object, context) {
        const file = this.file;
        const dict = object instanceof PdfStream ? object.dict : object;
        const get = (key) => file.resolve(dict.get(key));
        const own = get("Matrix");
        const matrix = own === undefined ? context.base : Matrix.multiply(own.map((value) => file.resolve(value)), context.base);
        if (get("PatternType") === 2) {
            return { type: "shading", matrix, shading: this.describeShading(get("Shading")) };
        }
        const records = [];
        const inner = new ContentInterpreter(file, records);
        inner.run(object.data(), get("Resources"), inner.initialState(matrix), matrix);
        const bbox = get("BBox").map((value) => file.resolve(value));
        return { type: "tiling", matrix, bbox, xStep: get("XStep"), yStep: get("YStep"), paints: records };
    }

    describeShading(object) {
        const file = this.file;
        const dict = object instanceof PdfStream ? object.dict : object;
        const list = (key) => {
            const value = file.resolve(dict.get(key));
            return value === undefined ? undefined : value.map((item) => file.resolve(item));
        };
        return {
            type: file.resolve(dict.get("ShadingType")), space: this.describeSpace(file.resolve(dict.get("ColorSpace"))),
            coords: list("Coords"), domain: list("Domain"), matrix: list("Matrix"), extend: list("Extend"), function: dict.get("Function"), object
        };
    }

    shading(object, context) {
        const state = context.state;
        this.records.push({
            kind: "shading", ...this.common(context), box: state.clip, visible: state.clip, alpha: state.fillAlpha, blend: state.blend,
            shading: this.describeShading(object)
        });
    }

    external(object, context) {
        if (object.file.name(object.dict.get("Subtype")) === "Image") {
            this.image(object, context);
            return;
        }
        const state = context.state;
        const matrix = this.matrixOf(object, state.ctm);
        const inner = { ...state, ctm: matrix };
        const bbox = object.get("BBox").map((value) => this.file.resolve(value));
        const corners = [[bbox[0], bbox[1]], [bbox[2], bbox[1]], [bbox[2], bbox[3]], [bbox[0], bbox[3]]].map(([x, y]) => Matrix.apply(matrix, x, y));
        inner.clip = state.clip.intersect(Box.ofPoints(corners));
        const group = object.get("Group");
        if (group instanceof Map) {
            const space = this.file.resolve(group.get("CS"));
            inner.groups = [...state.groups, {
                alpha: state.fillAlpha, blend: state.blend, softMask: state.softMask, isolated: this.file.resolve(group.get("I")) === true,
                knockout: this.file.resolve(group.get("K")) === true, space: space === undefined ? undefined : this.describeSpace(space)
            }];
            inner.fillAlpha = 1;
            inner.strokeAlpha = 1;
            inner.blend = "Normal";
            inner.softMask = null;
        }
        this.run(object.data(), object.get("Resources") ?? context.resources, inner, matrix);
    }

    image(stream, context) {
        const state = context.state;
        const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => Matrix.apply(state.ctm, x, y));
        const bounds = Box.ofPoints(corners);
        this.records.push({
            kind: "image", ...this.common(context), box: bounds, visible: bounds.intersect(state.clip), alpha: state.fillAlpha,
            blend: state.blend, pixelWidth: stream.get("Width"), pixelHeight: stream.get("Height"), corners, stream,
            stencil: stream.get("ImageMask") === true, color: state.fill, interpolate: stream.get("Interpolate") === true,
            intent: stream.dict.has("Intent") ? this.file.name(stream.dict.get("Intent")) : state.intent
        });
    }

    inlineImage(lexer, context) {
        const dict = new Map();
        for (;;) {
            const key = lexer.next();
            if (key instanceof PdfKeyword) {
                break;
            }
            dict.set(key.value, lexer.next());
        }
        const buffer = lexer.buffer;
        let end = lexer.position + 1;
        while (end < buffer.length && !(buffer[end] === 69 && buffer[end + 1] === 73 && lexer.isWhite(buffer[end - 1]))) {
            end++;
        }
        const raw = buffer.subarray(lexer.position + 1, end - 1);
        lexer.position = end + 2;
        const width = dict.get("W") ?? dict.get("Width");
        const height = dict.get("H") ?? dict.get("Height");
        const full = new Map([["Width", width], ["Height", height], ["Subtype", new PdfName("Image")]]);
        this.image(new PdfStream(full, raw, this.file), context);
    }

    font(context, name) {
        const reference = this.file.get(context.resources, "Font");
        const value = reference.get(name);
        const key = value !== null && typeof value === "object" && value.num !== undefined ? value.num : value;
        let font = this.fonts.get(key);
        if (font === undefined) {
            font = new PdfFont(this.file, value);
            this.fonts.set(key, font);
        }
        return font;
    }

    moveLine(context, x, y) {
        context.lineMatrix = Matrix.multiply([1, 0, 0, 1, x, y], context.lineMatrix);
        context.textMatrix = context.lineMatrix;
    }

    adjust(context, amount) {
        const state = context.state;
        const shift = (-amount / 1000) * state.size;
        const step = state.font.vertical ? [1, 0, 0, 1, 0, shift] : [1, 0, 0, 1, shift * state.horizontal, 0];
        context.textMatrix = Matrix.multiply(step, context.textMatrix);
    }

    show(context, string) {
        if (!(string instanceof PdfString)) {
            return;
        }
        const state = context.state;
        const font = state.font;
        for (const code of font.codes(string.bytes)) {
            const render = Matrix.multiply(context.textMatrix, state.ctm);
            const origin = Matrix.apply(render, 0, state.rise);
            const spacing = state.charSpacing + (!font.composite && code === 32 ? state.wordSpacing : 0);
            const yAxis = Matrix.apply(render, 0, state.rise + state.size);
            const across = font.width(code) * state.size * state.horizontal;
            let step;
            let start = origin;
            let corners;
            if (font.vertical) {
                // The text position is the vertical origin; the outline of the glyph starts at the horizontal one.
                const metrics = font.verticalMetrics(code);
                const advance = metrics.advance * state.size;
                const left = -metrics.x * state.size * state.horizontal;
                step = [1, 0, 0, 1, 0, advance + spacing];
                start = Matrix.apply(render, left, state.rise - metrics.y * state.size);
                corners = [[left, 0], [left + across, advance]].map(([x, y]) => Matrix.apply(render, x, state.rise + y));
            } else {
                step = [1, 0, 0, 1, across + spacing * state.horizontal, 0];
            }
            context.textMatrix = Matrix.multiply(step, context.textMatrix);
            const next = Matrix.apply(Matrix.multiply(context.textMatrix, state.ctm), 0, state.rise);
            const size = Math.hypot(yAxis[0] - origin[0], yAxis[1] - origin[1]);
            const box = Box.ofPoints(corners ?? [origin, next, yAxis]);
            if (state.mode >= 4) {
                context.textClip.push(box);
            }
            const record = {
                kind: "glyph", ...this.common(context), text: font.text(code), code, x: origin[0], y: origin[1], endX: next[0],
                endY: next[1], startX: start[0], startY: start[1], width: Math.hypot(render[0], render[1]) * across, size, font: font.base,
                vertical: font.vertical, mode: state.mode, color: state.fill,
                stroke: state.stroke, alpha: state.fillAlpha, strokeAlpha: state.strokeAlpha, blend: state.blend,
                lineWidth: state.lineWidth * Matrix.scale(state.ctm), dash: state.dash, cap: state.cap, join: state.join,
                matrix: render, horizontalScale: state.horizontal, box, visible: box.intersect(state.clip)
            };
            // The font holds its whole file, which must not count when the records of two documents are compared.
            Object.defineProperty(record, "face", { value: font });
            this.records.push(record);
        }
    }
}
