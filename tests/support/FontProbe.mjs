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

export class FontProbe {
    constructor(file = "own.ttf") {
        this.file = file;
    }

    escape(text) {
        return [...text].map((character) => "&#" + character.codePointAt(0) + ";").join("");
    }

    render(runner, font, content, css = "", options = {}) {
        // One em is 100px, so that ten font units are one pixel; the baseline of the first line is at 80px.
        const data = Buffer.isBuffer(font) ? font : font.build();
        return runner.render({
            xml: "<r><a" + (options.attributes ?? "") + ">" + (options.markup === true ? content : this.escape(content)) + "</a></r>",
            files: { [this.file]: data, ...options.files },
            css: "@font-face { font-family: Own; src: url(\"" + this.file + (options.fragment ?? "") + "\"); " + (options.face ?? "") + " } "
                + "a { display: block; font-family: Own, Mono; font-size: 100px; line-height: 100px; " + css + " } " + (options.extra ?? "")
        });
    }

    glyphs(runner, font, content, css, options) {
        return this.render(runner, font, content, css, options).page().of("glyph");
    }

    indexes(runner, font, content, css, options) {
        // OpenTypeFont gives glyph n an advance of 300 + 50n units; anything drawn with another font is reported by its name.
        return this.glyphs(runner, font, content, css, options).map((glyph) => (glyph.font.includes("Test")
            ? Math.round((glyph.width * 10 - 300) / 50) : glyph.font));
    }

    steps(runner, font, content, css, options) {
        const glyphs = this.glyphs(runner, font, content, css, options);
        return glyphs.slice(1).map((glyph, i) => glyph.x - glyphs[i].x);
    }

    ink(runner, font, content, css = "", options = {}) {
        // Corner dashes make CSSPager draw the outlines itself, which shows how it reads them.
        const page = this.render(runner, font, content, "color: blue; stroke-color: #ff0000; stroke-width: 0.1px; stroke-dasharray: 3px 1px;"
            + " stroke-dash-corner: 3px; " + css, options).page();
        return page.ink("#ff0000");
    }
}
