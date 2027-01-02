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

const INVISIBLE = /^[\s\u2061-\u2064]*$/;

export class ContentProbe {
    pages(runner, formulas) {
        // Each formula has a page of its own, so that one run measures many of them.
        const rendered = runner.render({
            xml: "<r>" + formulas.map((formula) => "<p><math xmlns=\"http://www.w3.org/1998/Math/MathML\" display=\"block\">" + formula + "</math></p>").join("") + "</r>",
            css: "@font-face { font-family: Math; src: url(" + runner.fontUrl("NotoSansMath-Regular.ttf") + ") } @page { size: 1600px 800px }"
                + " r { font-size: 40px; line-height: 50px } p { display: block; height: 700px; break-inside: avoid } p + p { break-before: page } math { font-family: Math }"
        });
        assert.equal(rendered.count, formulas.length, "one page for each formula");
        return rendered.pages.map((page) => this.signs(page));
    }

    signs(page) {
        const glyphs = page.of("glyph").filter((glyph) => !INVISIBLE.test(glyph.text)).map((glyph) => ({ text: glyph.text, x: glyph.x, y: glyph.y, size: glyph.size }));
        const lines = [...page.fills(), ...page.strokes()].map((mark) => ({ text: "line", x: mark.box.x, y: mark.box.y, size: mark.box.width }));
        return [...glyphs, ...lines].sort((a, b) => Math.round(a.x) - Math.round(b.x) || Math.round(a.y) - Math.round(b.y) || (a.text < b.text ? -1 : 1));
    }

    text(signs) {
        return signs.filter((sign) => sign.text !== "line").map((sign) => sign.text).join("");
    }

    same(first, second) {
        return first.length === second.length && first.every((sign, i) => sign.text === second[i].text
            && ["x", "y", "size"].every((key) => Math.abs(sign[key] - second[i][key]) < 0.6));
    }

    compare(runner, examples) {
        // An example is a title, the content markup and one or more presentations; it has to be drawn as one of them.
        const pages = this.pages(runner, examples.flatMap(([, ...formulas]) => formulas));
        const wrong = [];
        let next = 0;
        for (const [title, , ...presentations] of examples) {
            const [drawn, ...expected] = pages.slice(next, next + 1 + presentations.length);
            next += 1 + presentations.length;
            assert.ok(expected.every((signs) => signs.length > 0), title + ": the presentation is drawn");
            if (!expected.some((signs) => this.same(drawn, signs))) {
                wrong.push(title + ": " + this.text(drawn) + " instead of " + expected.map((signs) => this.text(signs)).join(" or "));
            }
        }
        assert.deepEqual(wrong, [], "examples that are not drawn as their sample presentation");
    }
}
