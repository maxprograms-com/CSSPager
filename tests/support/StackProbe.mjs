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

import { Color } from "./Rendered.mjs";

const RULE = "#ff0000";

export class StackProbe {
    draw(runner, body, { css = "", attributes = "" } = {}) {
        // All the digits of the font have the same advance, and one em is 100px.
        const page = runner.render({
            xml: "<r><a><math xmlns=\"http://www.w3.org/1998/Math/MathML\"" + attributes + ">" + body + "</math></a></r>",
            css: "@font-face { font-family: Math; src: url(" + runner.fontUrl("NotoSansMath-Regular.ttf") + ") } @page { size: 2400px 2600px }"
                + " a { display: block; padding: 900px 400px 0; font-size: 100px; line-height: 100px } math { font-family: Math } " + css
        }).page();
        return new Stack(page);
    }
}

class Stack {
    constructor(page) {
        this.page = page;
        const shown = page.of("glyph").filter((glyph) => glyph.text.trim() !== "");
        this.digits = shown.filter((glyph) => glyph.size > 99);
        this.carries = shown.filter((glyph) => glyph.size <= 99).sort((a, b) => a.y - b.y || a.x - b.x);
    }

    end(glyph) {
        return glyph.x + glyph.width;
    }

    centre(glyph) {
        return glyph.x + glyph.width / 2;
    }

    rows(skip = "") {
        const rows = [];
        for (const glyph of this.digits.filter((item) => !skip.includes(item.text)).sort((a, b) => a.y - b.y)) {
            const last = rows[rows.length - 1];
            if (last !== undefined && Math.abs(last[0].y - glyph.y) < 1) {
                last.push(glyph);
            } else {
                rows.push([glyph]);
            }
        }
        return rows.map((row) => row.sort((a, b) => a.x - b.x));
    }

    grid(skip = "") {
        // The entries of a column are aligned at the right, so that each column is known by its right edge.
        const rows = this.rows(skip);
        const edges = [];
        for (const edge of rows.flat().map((glyph) => this.end(glyph)).sort((a, b) => a - b)) {
            if (edges.length === 0 || edge - edges[edges.length - 1] > 1.5) {
                edges.push(edge);
            }
        }
        return rows.map((row) => edges.map((edge) => row.find((glyph) => Math.abs(this.end(glyph) - edge) <= 1.5)?.text ?? " ").join("").trimEnd());
    }

    rules() {
        // The lines of the color of the element, whether they are filled or stroked.
        const boxes = [...this.page.fills(RULE).map((fill) => fill.visible), ...this.page.strokes(RULE).map((stroke) => {
            const half = stroke.lineWidth / 2;
            const { x0, y0, x1, y1 } = stroke.box;
            return x1 - x0 < y1 - y0 ? { x0: x0 - half, y0, x1: x1 + half, y1 } : { x0, y0: y0 - half, x1, y1: y1 + half };
        })];
        return boxes.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
    }

    flat() {
        return this.rules().filter((rule) => rule.x1 - rule.x0 > 3 * (rule.y1 - rule.y0));
    }

    upright() {
        return this.rules().filter((rule) => rule.y1 - rule.y0 > 3 * (rule.x1 - rule.x0));
    }

    marks(x, y, dx, dy, length) {
        // The distances from a point at which a ray enters something painted in the color of the lines.
        const found = [];
        let inside = false;
        for (let distance = 0; distance <= length; distance += 0.2) {
            const now = Color.same(this.page.colorAt(x + dx * distance, y + dy * distance), RULE);
            if (now && !inside) {
                found.push(distance);
            }
            inside = now;
        }
        return found;
    }
}
