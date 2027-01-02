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
import { ContentInterpreter } from "./ContentInterpreter.mjs";
import { Expect } from "./Expect.mjs";
import { IccReader } from "./IccReader.mjs";

const LIME = "#00ff00";

export class ColorProbe {
    space(page, record) {
        if (record.kind === "shading") {
            return record.shading.space;
        }
        if (record.kind === "image") {
            const value = record.stream.get("ColorSpace");
            const space = value === undefined ? undefined : new ContentInterpreter(page.file, []).describeSpace(value);
            return space !== undefined && space.family === "Indexed" ? space.base : space;
        }
        const pattern = record.color.pattern;
        return pattern !== undefined && pattern.type === "shading" ? pattern.shading.space : record.color.space;
    }

    convert(space, components) {
        // A color may stay in the ICC based space it was given in, whose components are not sRGB values.
        if (space !== undefined && space.family === "ICCBased" && space.count === 3) {
            return new IccReader(space.profile.data()).toSrgb(components);
        }
        return components;
    }

    at(page, x, y) {
        for (const record of page.records.slice().reverse()) {
            if (record.kind !== "glyph" && page.covers(record, x, y)) {
                const color = page.colorOf(record, x, y);
                if (color !== undefined) {
                    return { rgb: this.convert(this.space(page, record), color), alpha: page.opacityAt(record, x, y), record };
                }
            }
        }
        return { rgb: undefined, alpha: 0, record: undefined };
    }

    box(runner, declarations) {
        return runner.render({ xml: "<r><a/></r>", css: "a { display: block; width: 100px; height: 100px; " + declarations + " }" }).page();
    }

    painted(runner, declarations) {
        return this.at(this.box(runner, declarations), 50, 50);
    }

    batch(runner, values) {
        // One strip for each value. A declaration that is dropped leaves the inherited lime.
        let xml = "<r>";
        let css = "@page { size: 100px " + (values.length * 2) + "px; margin: 0 } r { color: " + LIME + " } "
            + "r > * { display: block; width: 100px; height: 2px; background: currentcolor }";
        values.forEach((value, i) => {
            xml += "<c" + i + "/>";
            css += "\nc" + i + " { color: " + value + " }";
        });
        const page = runner.render({ xml: xml + "</r>", css }).page();
        return values.map((value, i) => this.at(page, 50, i * 2 + 1));
    }

    check(runner, expectations, tolerance = 0.012) {
        const found = this.batch(runner, expectations.map(([value]) => value));
        expectations.forEach(([value, color, alpha], i) => {
            Expect.color(found[i].rgb, color, value, tolerance);
            if (alpha !== undefined) {
                Expect.near(found[i].alpha, alpha, value + " alpha", 0.005);
            }
        });
    }

    same(runner, pairs, tolerance = 0.012) {
        const found = this.batch(runner, pairs.flat());
        pairs.forEach(([first, second], i) => {
            const [one, two] = [found[i * 2], found[i * 2 + 1]];
            // Two invalid values would also be equal, since both leave the lime.
            assert.notDeepEqual(two.rgb, [0, 1, 0], second + " is valid");
            assert.ok(one.rgb !== undefined && two.rgb !== undefined, first + " and " + second + " are painted");
            Expect.color(one.rgb, two.rgb, first + " as " + second, tolerance);
            Expect.near(one.alpha, two.alpha, first + " alpha as " + second, 0.005);
        });
    }

    invalid(runner, values) {
        this.batch(runner, values).forEach((found, i) => Expect.color(found.rgb, LIME, "invalid " + values[i], 0.002));
    }

    valid(runner, values) {
        this.batch(runner, values).forEach((found, i) => assert.notDeepEqual(found.rgb, [0, 1, 0], "valid " + values[i]));
    }

    percent(red, green, blue) {
        return [red / 100, green / 100, blue / 100];
    }

    oklch(rgb) {
        const [r, g, b] = rgb.map((value) => {
            const size = Math.abs(value);
            return Math.sign(value) * (size <= 0.04045 ? size / 12.92 : Math.pow((size + 0.055) / 1.055, 2.4));
        });
        const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
        const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
        const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
        const first = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
        const second = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
        return {
            lightness: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, chroma: Math.hypot(first, second),
            hue: (Math.atan2(second, first) * 180 / Math.PI + 360) % 360
        };
    }
}
