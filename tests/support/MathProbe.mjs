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

import { ColorTables } from "./ColorTables.mjs";
import { FontProbe } from "./FontProbe.mjs";
import { MathTable } from "./MathTable.mjs";
import { OpenTypeFont } from "./OpenTypeFont.mjs";

export const [LEFT, RIGHT, ARROW, UP, PLUS, SUM, INTEGRAL, ROOT, HAT] = [13, 14, 15, 16, 17, 18, 19, 20, 21];
export const [PERCENT, EQUAL] = [30, 31];
const SIGNS = [[0x28, LEFT], [0x29, RIGHT], [0x2192, ARROW], [0x2191, UP], [0x2b, PLUS], [0x2211, SUM], [0x222b, INTEGRAL], [0x221a, ROOT],
    [0x5e, HAT], [0x25, PERCENT], [0x3d, EQUAL]];

export class MathProbe {
    constructor() {
        this.probe = new FontProbe();
    }

    width(glyph, size = 100) {
        // OpenTypeFont gives glyph n an advance of 300 + 50n units.
        return (300 + 50 * glyph) * size / 1000;
    }

    font({ constants, inks = {}, bare = false, characters, os2, hhea, ...parts }) {
        // Every glyph goes from the baseline to 800 units, unless the test gives its bottom and its top.
        // The glyphs 22 to 29 have no character: they are there for variants and parts.
        const outlines = Object.fromEntries(Object.entries(inks).map(([glyph, [bottom, top]]) => [glyph,
            ColorTables.rectangle(50, bottom, 250 + 50 * glyph, top)]));
        const letters = Array.from({ length: 12 }, (unused, i) => [0x41 + i, i + 1]);
        const scales = { scriptPercentScaleDown: 70, scriptScriptPercentScaleDown: 50 };
        return new OpenTypeFont({
            count: 32, outlines, characters: characters ?? [...letters, ...SIGNS], os2, hhea,
            tables: bare ? {} : { "MATH": MathTable.build({ constants: { ...scales, ...constants }, ...parts }) }
        });
    }

    markup(content, attributes = "") {
        return "<math xmlns=\"http://www.w3.org/1998/Math/MathML\"" + attributes + ">" + content + "</math>";
    }

    render(runner, parts, content, { attributes = "", css = "", wrap = (math) => math, files = {} } = {}) {
        // One em is 100px, so that ten font units are one pixel.
        const page = this.probe.render(runner, this.font(parts), wrap(this.markup(content, attributes)), "", {
            markup: true, files, extra: "@page { size: 2000px 1200px } a { padding-top: 400px } math { font-family: Own } " + css
        }).page();
        const glyphs = page.of("glyph").filter((glyph) => glyph.width > 0)
            .map((glyph) => ({ ...glyph, index: Math.round((glyph.width / glyph.size * 1000 - 300) / 50) }));
        const all = (index) => glyphs.filter((glyph) => glyph.index === index);
        const letter = (name) => {
            const found = all(name.charCodeAt(0) - 0x40)[0];
            if (found === undefined) {
                throw new Error("No letter " + name + " among the glyphs " + glyphs.map((glyph) => glyph.index).join(", "));
            }
            return found;
        };
        return { page, glyphs, all, letter };
    }

    display(runner, parts, content, options = {}) {
        return this.render(runner, parts, content, { ...options, attributes: " displaystyle=\"true\"" + (options.attributes ?? "") });
    }

    rise(from, to) {
        // In font units at the size of the formula, positive when the second glyph is higher.
        return (from.y - to.y) * 10;
    }

    end(glyph) {
        return glyph.x + glyph.width;
    }

    centre(glyph) {
        return glyph.x + glyph.width / 2;
    }

    sized(height, depth, letter = "D") {
        // A box of a known size that is not space-like, unlike an mspace: a row with an operator and an mspace is itself an operator.
        return "<mpadded height=\"" + height + "px\" depth=\"" + depth + "px\"><mn>" + letter + "</mn></mpadded>";
    }
}
