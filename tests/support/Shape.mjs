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

import { Expect } from "./Expect.mjs";
import { PngWriter } from "./PngWriter.mjs";

export const INK = {
    white: "#ffffff", red: "#ff0000", green: "#00ff00", blue: "#0000ff", black: "#000000", gray: "#808080"
};

export class Shape {
    constructor() {
        // 20px square: red, green on top, blue and gray below.
        this.tile = new PngWriter().quadrants(20, [[255, 0, 0], [0, 255, 0], [0, 0, 255], [128, 128, 128]]);
    }

    svg(runner, content, options = {}) {
        const width = options.width ?? 200;
        const height = options.height ?? 100;
        const document = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"" + width + "\" height=\"" + height + "\">" + content + "</svg>";
        return runner.render({
            xml: "<r><a/></r>", files: { "shape.svg": document, "tile.png": this.tile, ...(options.files ?? {}) },
            css: "a { display: block; position: absolute; left: 100px; top: 100px; content: url(shape.svg) }"
        }).page();
    }

    check(page, samples, message) {
        // Samples are in the coordinates of the SVG document, which sits at 100px, 100px.
        for (const [x, y, color] of samples) {
            Expect.color(page.colorAt(100 + x, 100 + y), INK[color] ?? color, message + " at " + x + "," + y, 0.02);
        }
    }

    text(runner, css, content = "MMMM", extra = "") {
        return runner.render({
            xml: "<r><a>" + content + "</a></r>",
            css: "a { display: block; position: absolute; left: 100px; top: 100px; white-space: nowrap; " + css + " } " + extra
        }).page();
    }

    ink(page, x, y) {
        // Glyph outlines are not available to the tests, so the cell of the glyph stands for its shape.
        const glyphs = page.of("glyph").filter((glyph) => glyph.mode !== 3 && glyph.mode !== 7 && x >= glyph.box.x0 && x < glyph.box.x1
            && y >= glyph.box.y0 && y <= glyph.box.y1);
        const glyph = glyphs[glyphs.length - 1];
        if (glyph === undefined) {
            return page.colorAt(x, y);
        }
        return page.colorOf({ kind: "fill", color: glyph.color }, x, y);
    }

    stroke(page, color) {
        // A producer may stroke the glyphs through the text mode or as paths.
        const wanted = INK[color] ?? color;
        const glyphs = page.of("glyph").filter((glyph) => [1, 2, 5, 6].includes(glyph.mode) && page.matches(glyph.stroke, wanted));
        const paths = page.strokes(wanted);
        const found = glyphs[0] ?? paths[0];
        if (found === undefined) {
            return undefined;
        }
        return { width: found.lineWidth, cap: found.cap, join: found.join, dash: found.dash.array };
    }
}
