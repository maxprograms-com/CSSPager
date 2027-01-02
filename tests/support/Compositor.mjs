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

import { ColorProbe } from "./ColorProbe.mjs";
import { ContentInterpreter } from "./ContentInterpreter.mjs";
import { EmbeddedFont } from "./EmbeddedFont.mjs";
import { Expect } from "./Expect.mjs";
import { IccReader } from "./IccReader.mjs";
import { Matrix } from "./Matrix.mjs";

export class Light {
    static decode(rgb) {
        return rgb.map((value) => (value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)));
    }

    static encode(rgb) {
        return rgb.map((value) => (value <= 0.0031308 ? 12.92 * value : 1.055 * Math.pow(value, 1 / 2.4) - 0.055));
    }
}

export class Blend {
    static separable(mode, cb, cs) {
        const hard = (under, over) => (over <= 0.5 ? under * 2 * over : under + 2 * over - 1 - under * (2 * over - 1));
        switch (mode) {
            case "Multiply": return cb * cs;
            case "Screen": return cb + cs - cb * cs;
            case "Overlay": return hard(cs, cb);
            case "Darken": return Math.min(cb, cs);
            case "Lighten": return Math.max(cb, cs);
            case "ColorDodge": return cb === 0 ? 0 : cs === 1 ? 1 : Math.min(1, cb / (1 - cs));
            case "ColorBurn": return cb === 1 ? 1 : cs === 0 ? 0 : 1 - Math.min(1, (1 - cb) / cs);
            case "HardLight": return hard(cb, cs);
            case "SoftLight": {
                const root = cb <= 0.25 ? ((16 * cb - 12) * cb + 4) * cb : Math.sqrt(cb);
                return cs <= 0.5 ? cb - (1 - 2 * cs) * cb * (1 - cb) : cb + (2 * cs - 1) * (root - cb);
            }
            case "Difference": return Math.abs(cb - cs);
            case "Exclusion": return cb + cs - 2 * cb * cs;
            case "Normal":
            case "Compatible": return cs;
            default: throw new Error("Unknown blend mode " + mode);
        }
    }

    static luminosity(color) {
        return 0.3 * color[0] + 0.59 * color[1] + 0.11 * color[2];
    }

    static withLuminosity(color, wanted) {
        const shift = wanted - Blend.luminosity(color);
        let result = color.map((value) => value + shift);
        const light = Blend.luminosity(result);
        const low = Math.min(...result);
        const high = Math.max(...result);
        if (low < 0) {
            result = result.map((value) => light + ((value - light) * light) / (light - low));
        }
        if (high > 1) {
            result = result.map((value) => light + ((value - light) * (1 - light)) / (high - light));
        }
        return result;
    }

    static saturation(color) {
        return Math.max(...color) - Math.min(...color);
    }

    static withSaturation(color, wanted) {
        const low = Math.min(...color);
        const range = Blend.saturation(color);
        return color.map((value) => (range === 0 ? 0 : ((value - low) * wanted) / range));
    }

    static mix(mode, cb, cs) {
        switch (mode) {
            case "Hue": return Blend.withLuminosity(Blend.withSaturation(cs, Blend.saturation(cb)), Blend.luminosity(cb));
            case "Saturation": return Blend.withLuminosity(Blend.withSaturation(cb, Blend.saturation(cs)), Blend.luminosity(cb));
            case "Color": return Blend.withLuminosity(cs, Blend.luminosity(cb));
            case "Luminosity": return Blend.withLuminosity(cb, Blend.luminosity(cs));
            default: return cb.map((value, i) => Blend.separable(mode, value, cs[i]));
        }
    }
}

export class Compositor {
    constructor(document, number = 1) {
        this.document = document;
        this.page = document.page(number);
        this.probe = new ColorProbe();
        this.fonts = new Map();
    }

    linear(space) {
        // Undefined when the group names no space of its own and blends in that of its parent.
        if (space === undefined || typeof space === "string") {
            return space === undefined ? undefined : false;
        }
        if (space.family === "ICCBased" && space.count === 3) {
            return new IccReader(space.profile.data()).toSrgb([0.5, 0.5, 0.5])[0] > 0.6;
        }
        if (space.family === "CalRGB") {
            const gamma = this.document.file.resolve(space.parameters.get("Gamma"));
            return gamma === undefined || gamma.every((value) => this.document.file.resolve(value) === 1);
        }
        return false;
    }

    convert(color, from, to) {
        return from === to ? color : to ? Light.decode(color) : Light.encode(color);
    }

    glyphBox(record) {
        // Glyphs without TrueType outlines are taken as their cells.
        const { face } = record;
        if (!this.fonts.has(face)) {
            const outlined = EmbeddedFont.entry(face).descriptor?.get("FontFile2") !== undefined;
            this.fonts.set(face, outlined ? new EmbeddedFont(this.document, record.font, face) : undefined);
        }
        return this.fonts.get(face)?.box(record.code);
    }

    covers(record, x, y) {
        if (record.kind !== "glyph") {
            if (record.kind === "shading" && record.shading.type > 3) {
                throw new Error("Shadings of type " + record.shading.type + " are not read");
            }
            return this.page.covers(record, x, y);
        }
        if (record.mode % 4 === 3 || record.clips.some((clip) => !this.page.inside(clip.segments, clip.evenOdd, x, y))) {
            return false;
        }
        const box = this.glyphBox(record);
        if (box === undefined) {
            return this.page.inCell(record, x, y);
        }
        const [a, b, c, d] = record.matrix;
        const size = record.size / Math.hypot(c, d);
        const [u, v] = Matrix.apply(Matrix.invert([a, b, c, d, record.startX, record.startY]), x, y).map((value) => (value * 1000) / size);
        return u >= box.x0 && u <= box.x1 && v >= box.y0 && v <= box.y1;
    }

    paint(record, x, y, linear) {
        const color = this.page.colorOf(record, x, y);
        if (color === undefined) {
            return undefined;
        }
        const space = this.probe.space(this.page, record);
        const calibrated = space !== undefined && space.family === "CalRGB" && this.linear(space);
        const rgb = calibrated ? Light.encode(color) : this.probe.convert(space, color);
        // The alpha of the groups is applied when each group is composed.
        const alpha = this.page.opacityAt({ ...record, groupAlpha: 1, groups: [] }, x, y);
        return { color: this.convert(rgb.map((value) => Math.min(1, Math.max(0, value))), false, linear), alpha, blend: record.blend };
    }

    compose(under, source) {
        const alpha = under.alpha + source.alpha - under.alpha * source.alpha;
        if (alpha === 0) {
            return { color: [0, 0, 0], alpha };
        }
        const mixed = Blend.mix(source.blend, under.color, source.color);
        const share = source.alpha / alpha;
        return {
            color: under.color.map((value, i) => (1 - share) * value + share * ((1 - under.alpha) * source.color[i] + under.alpha * mixed[i])), alpha
        };
    }

    group(group, records, depth, backdrop, place, linear) {
        const inner = this.linear(group.space) ?? linear;
        const start = group.isolated ? { color: [0, 0, 0], alpha: 0 } : { ...backdrop, color: this.convert(backdrop.color, linear, inner) };
        const { state, own } = this.run(records, depth + 1, start, group.knockout, place, inner);
        if (own === 0) {
            return undefined;
        }
        // ISO 32000-2, 11.4.8: the backdrop is removed from the result of a group that is not isolated.
        const color = state.color.map((value, i) => value + (value - start.color[i]) * (start.alpha / own - start.alpha));
        return {
            color: this.convert(color.map((value) => Math.min(1, Math.max(0, value))), inner, linear),
            alpha: own * group.alpha * this.page.maskAt(group.softMask, place.x, place.y), blend: group.blend
        };
    }

    run(records, depth, start, knockout, place, linear) {
        let state = start;
        let own = 0;
        let i = 0;
        while (i < records.length) {
            const group = records[i].groups[depth];
            const first = i++;
            let source;
            if (group === undefined) {
                source = this.paint(records[first], place.x, place.y, linear);
            } else {
                while (i < records.length && records[i].groups[depth] === group) {
                    i++;
                }
                source = this.group(group, records.slice(first, i), depth, knockout ? start : state, place, linear);
            }
            if (source !== undefined) {
                state = this.compose(knockout ? start : state, source);
                own = knockout ? source.alpha : own + source.alpha - own * source.alpha;
            }
        }
        return { state, own };
    }

    check(points, message, index = 0, tolerance = 0.012) {
        // FontProbe draws a font unit as a tenth of a pixel, with the baseline at 80px. The glyphs before the one at
        // the index are 1000 units wide. A point has its color, or null for nothing painted, and its alpha.
        for (const [x, y, color, alpha = 1] of points) {
            const found = this.at(100 * index + x / 10, 80 - y / 10);
            const place = message + " at " + x + "," + y;
            Expect.near(found.alpha, color === null ? 0 : alpha, "alpha, " + place, 0.02);
            if (color !== null) {
                Expect.color(found.color, color, place, tolerance);
            }
        }
    }

    at(x, y) {
        const file = this.document.file;
        const group = this.page.inherited("Group");
        const space = group instanceof Map ? file.resolve(group.get("CS")) : undefined;
        const linear = space !== undefined && this.linear(new ContentInterpreter(file, []).describeSpace(space)) === true;
        const records = this.page.records.filter((record) => this.covers(record, x, y));
        const { state } = this.run(records, 0, { color: [0, 0, 0], alpha: 0 }, false, { x, y }, linear);
        return { color: this.convert(state.color, linear, false), alpha: state.alpha };
    }
}
