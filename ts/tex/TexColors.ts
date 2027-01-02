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

import { TEX_COLORS } from "./generated/TexData.js";

type RGB = readonly [number, number, number];
type ModelColor = readonly [string, ReadonlyArray<number>];
const COLOR_RANGES: ReadonlyMap<string, ReadonlyArray<readonly [number, number]>> = new Map<string, ReadonlyArray<readonly [number, number]>>([
    ["rgb", [[0, 1], [0, 1], [0, 1]]], ["RGB", [[0, 255], [0, 255], [0, 255]]],
    ["gray", [[0, 1]]], ["Gray", [[0, 15]]], ["cmy", [[0, 1], [0, 1], [0, 1]]],
    ["cmyk", [[0, 1], [0, 1], [0, 1], [0, 1]]], ["hsb", [[0, 1], [0, 1], [0, 1]]],
    ["Hsb", [[0, 360], [0, 1], [0, 1]]], ["HSB", [[0, 240], [0, 240], [0, 240]]],
    ["tHsb", [[0, 360], [0, 1], [0, 1]]], ["wave", [[363, 814]]]
]);

export class TexColors {

    private readonly named: Map<string, string> = new Map<string, string>();
    private readonly modelValues: Map<string, ModelColor> = new Map<string, ModelColor>();

    constructor() {
        for (const [name, model, values] of TEX_COLORS) {
            const color: string | undefined = this.modelColor(model, values);
            if (color !== undefined) {
                this.named.set(name, color);
                this.modelValues.set(name, this.naturalModel(model, values));
            }
        }
    }

    color(name: string): string | undefined {
        const direct: string | undefined = this.named.get(name);
        if (direct !== undefined) {
            return direct;
        }
        const mixed: ModelColor | undefined = this.mixed(name);
        return mixed === undefined ? undefined : this.modelColor(mixed[0], mixed[1]);
    }

    alias(name: string, expression: string): boolean {
        // xcolor's \colorlet: the name takes the color of the expression, in the model the expression was mixed in.
        const model: ModelColor | undefined = this.modelValues.get(expression) ?? this.mixed(expression);
        const color: string | undefined = this.color(expression);
        if (model === undefined || color === undefined) {
            return false;
        }
        this.named.set(name, color);
        this.modelValues.set(name, model);
        return true;
    }

    private mixed(name: string): ModelColor | undefined {
        const parts: Array<string> = name.split("!");
        const prefix: string = parts[0];
        const minus: RegExpMatchArray | null = prefix.match(/^-+/);
        const minusCount: number = minus === null ? 0 : minus[0].length;
        if (parts.length < 2 && minusCount === 0) {
            return undefined;
        }
        const inverse: boolean = minusCount % 2 === 1;
        const firstName: string = prefix.substring(minusCount);
        let current: ModelColor | undefined = this.modelValues.get(firstName);
        if (current === undefined) {
            return undefined;
        }
        let index: number = 1;
        while (index < parts.length) {
            const percentageText: string = parts[index];
            const percentage: number = Number.parseFloat(percentageText);
            if (!/^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(percentageText)
                || !Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
                return undefined;
            }
            let next: ModelColor | undefined = this.modelValues.get(parts[index + 1]);
            if (index + 1 >= parts.length) {
                const white: ReadonlyArray<number> | undefined = this.whiteValues(current[0]);
                next = white === undefined ? undefined : [current[0], white];
            }
            if (next === undefined) {
                return undefined;
            }
            const amount: number = percentage / 100;
            const model: string = current[0] === "gray" && next[0] !== "gray" ? next[0] : current[0];
            const firstValues: ReadonlyArray<number> | undefined = this.convertModel(current[0], current[1], model);
            const nextValues: ReadonlyArray<number> | undefined = this.convertModel(next[0], next[1], model);
            if (firstValues === undefined || nextValues === undefined || firstValues.length !== nextValues.length) {
                return undefined;
            }
            current = [model, firstValues.map((value: number, component: number): number =>
                value * amount + (nextValues[component] ?? 0) * (1 - amount))];
            index += index + 1 < parts.length ? 2 : 1;
        }
        if (inverse) {
            const complemented: ReadonlyArray<number> | undefined = this.complement(current[0], current[1]);
            if (complemented === undefined) {
                return undefined;
            }
            current = [current[0], complemented];
        }
        return current;
    }

    has(name: string): boolean {
        return this.named.has(name);
    }

    define(name: string, model: string, value: string): boolean {
        const values: Array<number> | undefined = this.parseValues(model, value);
        if (values === undefined) {
            return false;
        }
        const color: string | undefined = this.modelColor(model, values);
        if (color === undefined) {
            return false;
        }
        this.named.set(name, color);
        this.modelValues.set(name, this.naturalModel(model, values));
        return true;
    }

    fromModel(model: string, value: string): string | undefined {
        const values: Array<number> | undefined = this.parseValues(model, value);
        return values === undefined ? undefined : this.modelColor(model, values);
    }

    private parseValues(model: string, input: string): Array<number> | undefined {
        if (model === "HTML") {
            const hex: string = input.trim().replace(/^#/, "");
            return /^[0-9A-Fa-f]{6}$/.test(hex) ? [Number.parseInt(hex.substring(0, 2), 16) / 255,
                Number.parseInt(hex.substring(2, 4), 16) / 255, Number.parseInt(hex.substring(4, 6), 16) / 255] : undefined;
        }
        const values: Array<number> = input.split(",").map((part: string) => Number.parseFloat(part.trim()));
        if (values.some((value: number) => !Number.isFinite(value))) {
            return undefined;
        }
        const count: number = model === "gray" || model === "Gray" || model === "wave" ? 1 : (model === "cmyk" ? 4 : 3);
        if (values.length !== count) {
            return undefined;
        }
        const limits: ReadonlyArray<readonly [number, number]> | undefined = COLOR_RANGES.get(model);
        if (limits !== undefined && values.some((value: number, index: number): boolean =>
            value < limits[index][0] || value > limits[index][1])) {
            return undefined;
        }
        return values;
    }

    private modelColor(model: string, values: ReadonlyArray<number>): string | undefined {
        switch (model) {
            case "rgb":
                return values.length === 3 ? this.rgbPercent(values[0], values[1], values[2]) : undefined;
            case "RGB":
                return values.length === 3 ? this.rgbColor([values[0] / 255, values[1] / 255, values[2] / 255]) : undefined;
            case "gray":
                return values.length === 1 ? this.rgbPercent(values[0], values[0], values[0]) : undefined;
            case "Gray":
                return values.length === 1 ? this.rgbColor([values[0] / 15, values[0] / 15, values[0] / 15]) : undefined;
            case "HTML":
                return values.length === 3 ? this.htmlColor(values) : undefined;
            case "cmy":
                return values.length === 3 ? this.rgbPercent(1 - values[0], 1 - values[1], 1 - values[2]) : undefined;
            case "cmyk":
                return values.length === 4 ? "device-cmyk(" + values.join(" ") + ")" : undefined;
            case "hsb":
                return values.length === 3 ? this.rgbColor(this.hsb(values[0] * 360, values[1], values[2])) : undefined;
            case "Hsb":
                return values.length === 3 ? this.rgbColor(this.hsb(values[0], values[1], values[2])) : undefined;
            case "tHsb":
                return values.length === 3 ? this.rgbColor(this.hsb(this.tHsbToHsb(values[0]), values[1], values[2])) : undefined;
            case "HSB":
                return values.length === 3 ? this.rgbColor(this.hsb(values[0] * 360 / 240, values[1] / 240, values[2] / 240)) : undefined;
            case "wave":
                return values.length === 1 ? this.rgbColor(this.wavelength(values[0])) : undefined;
            default:
                return undefined;
        }
    }

    private toRgb(model: string, values: ReadonlyArray<number>): RGB | undefined {
        switch (model) {
            case "rgb":
                return values.length === 3 ? [values[0], values[1], values[2]] : undefined;
            case "RGB":
                return values.length === 3 ? [values[0] / 255, values[1] / 255, values[2] / 255] : undefined;
            case "gray":
                return values.length === 1 ? [values[0], values[0], values[0]] : undefined;
            case "Gray":
                return values.length === 1 ? [values[0] / 15, values[0] / 15, values[0] / 15] : undefined;
            case "HTML":
                return values.length === 3 ? [values[0], values[1], values[2]] : undefined;
            case "cmyk":
                return values.length === 4 ? [
                    1 - Math.min(1, values[0] + values[3]),
                    1 - Math.min(1, values[1] + values[3]),
                    1 - Math.min(1, values[2] + values[3])
                ] : undefined;
            case "cmy":
                return values.length === 3 ? [1 - values[0], 1 - values[1], 1 - values[2]] : undefined;
            case "hsb":
                return values.length === 3 ? this.hsb(values[0] * 360, values[1], values[2]) : undefined;
            case "Hsb":
                return values.length === 3 ? this.hsb(values[0], values[1], values[2]) : undefined;
            case "tHsb":
                return values.length === 3 ? this.hsb(this.tHsbToHsb(values[0]), values[1], values[2]) : undefined;
            case "HSB":
                return values.length === 3 ? this.hsb(values[0] * 360 / 240, values[1] / 240, values[2] / 240) : undefined;
            case "wave":
                return values.length === 1 ? this.wavelength(values[0]) : undefined;
            default:
                return undefined;
        }
    }

    private convertModel(model: string, values: ReadonlyArray<number>, target: string): ReadonlyArray<number> | undefined {
        if (model === target) {
            return values;
        }
        if (model === "cmyk" && target === "gray" && values.length === 4) {
            return [1 - Math.min(1, 0.3 * values[0] + 0.59 * values[1] + 0.11 * values[2] + values[3])];
        }
        const rgb: RGB | undefined = this.toRgb(model, values);
        return rgb === undefined ? undefined : this.fromRgb(target, rgb);
    }

    private fromRgb(model: string, values: RGB): ReadonlyArray<number> | undefined {
        switch (model) {
            case "rgb":
                return values;
            case "HTML":
                return values.map((value: number): number => Math.round(value * 255) / 255);
            case "RGB":
                return values.map((value: number): number => Math.round(value * 255));
            case "gray":
                return [0.3 * values[0] + 0.59 * values[1] + 0.11 * values[2]];
            case "Gray":
                return [Math.round((0.3 * values[0] + 0.59 * values[1] + 0.11 * values[2]) * 15)];
            case "cmy":
                return [1 - values[0], 1 - values[1], 1 - values[2]];
            case "cmyk": {
                const cyan: number = 1 - values[0];
                const magenta: number = 1 - values[1];
                const yellow: number = 1 - values[2];
                const black: number = Math.min(cyan, magenta, yellow);
                return [cyan - black, magenta - black, yellow - black, black];
            }
            case "hsb": {
                const hsb: readonly [number, number, number] = this.rgbToHsb(values);
                return hsb;
            }
            case "Hsb": {
                const hsb: readonly [number, number, number] = this.rgbToHsb(values);
                return [hsb[0] * 360, hsb[1], hsb[2]];
            }
            case "tHsb": {
                const hsb: readonly [number, number, number] = this.rgbToHsb(values);
                return [this.hsbToTHsb(hsb[0] * 360), hsb[1], hsb[2]];
            }
            case "HSB": {
                const hsb: readonly [number, number, number] = this.rgbToHsb(values);
                return [Math.round(hsb[0] * 240), Math.round(hsb[1] * 240), Math.round(hsb[2] * 240)];
            }
            default:
                return undefined;
        }
    }

    private whiteValues(model: string): ReadonlyArray<number> | undefined {
        switch (model) {
            case "rgb":
            case "HTML":
                return [1, 1, 1];
            case "RGB":
                return [255, 255, 255];
            case "gray":
                return [1];
            case "Gray":
                return [15];
            case "cmy":
                return [0, 0, 0];
            case "cmyk":
                return [0, 0, 0, 0];
            case "hsb":
            case "Hsb":
            case "tHsb":
                return [0, 0, 1];
            case "HSB":
                return [0, 0, 240];
            default:
                return undefined;
        }
    }

    private naturalModel(model: string, values: ReadonlyArray<number>): ModelColor {
        switch (model) {
            case "RGB":
                return ["rgb", values.map((value: number): number => value / 255)];
            case "HTML":
                return ["rgb", values];
            case "Gray":
                return ["gray", [values[0] / 15]];
            case "HSB":
                return ["hsb", [values[0] / 240, values[1] / 240, values[2] / 240]];
            case "Hsb":
                return ["hsb", [values[0] / 360, values[1], values[2]]];
            case "tHsb":
                return ["hsb", [this.tHsbToHsb(values[0]) / 360, values[1], values[2]]];
            case "wave": {
                const hsb: readonly [number, number, number] = this.wavelengthHsb(values[0]);
                return ["hsb", hsb];
            }
            default:
                return [model, values];
        }
    }

    private complement(model: string, values: ReadonlyArray<number>): ReadonlyArray<number> | undefined {
        switch (model) {
            case "rgb":
            case "cmy":
                return values.map((value: number): number => 1 - value);
            case "gray":
                return [1 - values[0]];
            case "Gray":
                return [15 - values[0]];
            case "RGB":
                return values.map((value: number): number => 255 - value);
            case "HTML":
                return values.map((value: number): number => 1 - value);
            case "cmyk": {
                const cyan: number = Math.min(1, values[0] + values[3]);
                const magenta: number = Math.min(1, values[1] + values[3]);
                const yellow: number = Math.min(1, values[2] + values[3]);
                const inverse: RGB = [1 - cyan, 1 - magenta, 1 - yellow];
                return this.fromRgb("cmyk", inverse);
            }
            case "hsb":
            case "Hsb":
            case "tHsb":
            case "HSB": {
                const scale: number = model === "hsb" ? 1 : (model === "HSB" ? 240 : 360);
                const hue: number = model === "hsb" ? values[0]
                    : (model === "tHsb" ? this.tHsbToHsb(values[0]) / 360 : values[0] / scale);
                const saturation: number = values[1] / (model === "HSB" ? 240 : 1);
                const brightness: number = values[2] / (model === "HSB" ? 240 : 1);
                const oppositeBrightness: number = 1 - brightness * (1 - saturation);
                const oppositeSaturation: number = oppositeBrightness === 0 ? 0 : brightness * saturation / oppositeBrightness;
                let oppositeHue: number = (hue + 0.5) % 1;
                if (model === "hsb") {
                    return [oppositeHue, oppositeSaturation, oppositeBrightness];
                }
                if (model === "Hsb") {
                    return [oppositeHue * 360, oppositeSaturation, oppositeBrightness];
                }
                if (model === "tHsb") {
                    return [this.hsbToTHsb(oppositeHue * 360), oppositeSaturation, oppositeBrightness];
                }
                return [oppositeHue * 240, oppositeSaturation * 240, oppositeBrightness * 240];
            }
            default: {
                const rgb: RGB | undefined = this.toRgb(model, values);
                return rgb === undefined ? undefined : this.fromRgb(model, [1 - rgb[0], 1 - rgb[1], 1 - rgb[2]]);
            }
        }
    }

    private rgbToHsb(values: RGB): readonly [number, number, number] {
        const maximum: number = Math.max(values[0], values[1], values[2]);
        const minimum: number = Math.min(values[0], values[1], values[2]);
        const range: number = maximum - minimum;
        let hue: number = 0;
        if (range > 0) {
            if (maximum === values[0]) {
                hue = ((values[1] - values[2]) / range) % 6;
            } else if (maximum === values[1]) {
                hue = (values[2] - values[0]) / range + 2;
            } else {
                hue = (values[0] - values[1]) / range + 4;
            }
            hue = ((hue / 6) % 1 + 1) % 1;
        }
        return [hue, maximum === 0 ? 0 : range / maximum, maximum];
    }

    private hsbToTHsb(hue: number): number {
        const points: ReadonlyArray<readonly [number, number]> = [[0, 0], [60, 30], [120, 60], [180, 120], [210, 180], [240, 240], [360, 360]];
        for (let index: number = 1; index < points.length; index++) {
            const start: readonly [number, number] = points[index - 1];
            const end: readonly [number, number] = points[index];
            if (hue <= end[1]) {
                return start[0] + (end[0] - start[0]) * (hue - start[1]) / (end[1] - start[1]);
            }
        }
        return hue;
    }

    private tHsbToHsb(hue: number): number {
        const points: ReadonlyArray<readonly [number, number]> = [[0, 0], [60, 30], [120, 60], [180, 120], [210, 180], [240, 240], [360, 360]];
        for (let index: number = 1; index < points.length; index++) {
            const start: readonly [number, number] = points[index - 1];
            const end: readonly [number, number] = points[index];
            if (hue <= end[0]) {
                return start[1] + (end[1] - start[1]) * (hue - start[0]) / (end[0] - start[0]);
            }
        }
        return hue;
    }

    private hsb(hue: number, saturation: number, brightness: number): RGB {
        const angle: number = ((hue % 360) + 360) % 360;
        const chroma: number = brightness * saturation;
        const intermediate: number = chroma * (1 - Math.abs((angle / 60) % 2 - 1));
        const offset: number = brightness - chroma;
        if (angle < 60) {
            return [chroma + offset, intermediate + offset, offset];
        }
        if (angle < 120) {
            return [intermediate + offset, chroma + offset, offset];
        }
        if (angle < 180) {
            return [offset, chroma + offset, intermediate + offset];
        }
        if (angle < 240) {
            return [offset, intermediate + offset, chroma + offset];
        }
        if (angle < 300) {
            return [intermediate + offset, offset, chroma + offset];
        }
        return [chroma + offset, offset, intermediate + offset];
    }

    private wavelength(wavelength: number): RGB {
        const hsb: readonly [number, number, number] = this.wavelengthHsb(wavelength);
        return this.hsb(hsb[0] * 360, hsb[1], hsb[2]);
    }

    private wavelengthHsb(wavelength: number): readonly [number, number, number] {
        let hue: number = 0;
        if (wavelength < 440) {
            hue = 4 + this.reduceToUnitInterval(7.33333 - 0.0166667 * wavelength);
        } else if (wavelength < 490) {
            hue = 4 - this.reduceToUnitInterval(-8.8 + 0.02 * wavelength);
        } else if (wavelength < 510) {
            hue = 2 + this.reduceToUnitInterval(25.5 - 0.05 * wavelength);
        } else if (wavelength < 580) {
            hue = 2 - this.reduceToUnitInterval(-7.28571 + 0.0142857 * wavelength);
        } else if (wavelength < 645) {
            hue = this.reduceToUnitInterval(9.92308 - 0.0153846 * wavelength);
        }
        let brightness: number = 1;
        if (wavelength < 420) {
            brightness = this.reduceToUnitInterval(0.0175 * wavelength - 6.35);
        } else if (wavelength > 700) {
            brightness = this.reduceToUnitInterval(7.125 - 0.00875 * wavelength);
        }
        return [hue / 6, 1, brightness];
    }

    private reduceToUnitInterval(value: number): number {
        return Math.min(1, Math.max(0, value));
    }

    private rgbColor(values: RGB): string {
        return "rgb(" + this.channel(values[0]) + " " + this.channel(values[1]) + " " + this.channel(values[2]) + ")";
    }

    private rgbPercent(red: number, green: number, blue: number): string {
        return "rgb(" + this.number(red * 100) + "% " + this.number(green * 100) + "% " + this.number(blue * 100) + "%)";
    }

    private htmlColor(values: ReadonlyArray<number>): string {
        const hex: (value: number) => string = (value: number): string => Math.round(value * 255).toString(16).padStart(2, "0").toUpperCase();
        return "#" + hex(values[0]) + hex(values[1]) + hex(values[2]);
    }

    private channel(value: number): string {
        return this.number(value * 255);
    }

    private number(value: number): string {
        return Number(value.toFixed(5)).toString();
    }
}
