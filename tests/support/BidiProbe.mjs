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
import { LayoutTable, Substitution } from "./LayoutTable.mjs";
import { OpenTypeFont } from "./OpenTypeFont.mjs";

const SIZE = 10;
const LINE = 20;
// The advances of the characters start at 350 units, so that no character is as wide as the space.
const SPACE_UNITS = 250;
const SPACE = (SPACE_UNITS * SIZE) / 1000;
const CONTROLS = { "\u202A": "lre", "\u202B": "rle", "\u202D": "lro", "\u202E": "rlo", "\u2066": "lri", "\u2067": "rli", "\u2068": "fsi" };
const INVISIBLE = /[\s\u061C\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069]/;

export class BidiProbe {
    // The notation is that of UAX #9: uppercase letters stand for Hebrew ones, everything else for itself.
    encode(text) {
        return text.replace(/[A-Z]/g, (letter) => String.fromCharCode(0x5d0 + letter.charCodeAt(0) - 0x41));
    }

    decode(code) {
        return code >= 0x5d0 && code < 0x5ea ? String.fromCharCode(0x41 + code - 0x5d0) : String.fromCodePoint(code);
    }

    escape(text, markup) {
        return [...text].map((character) => {
            if (markup && CONTROLS[character] !== undefined) {
                return "<s k=\"" + CONTROLS[character] + "\">";
            }
            return markup && (character === "\u202C" || character === "\u2069") ? "</s>" : "&#" + character.codePointAt(0) + ";";
        }).join("");
    }

    shown(runner, rows, { markup = false, extra = "", also = "" } = {}) {
        // Each row is a direction and a text; it takes one line of 20px and gives the visible characters from left to right.
        const texts = rows.map(([, text]) => this.encode(text));
        const codes = [...new Set([...texts.join("") + also].filter((character) => !INVISIBLE.test(character)))].map((character) => character.codePointAt(0));
        const last = codes.length + 1;
        // Nonspacing marks have no width, which leaves them out of what is shown.
        const marks = Object.fromEntries(codes.flatMap((code, i) => (code >= 0x20d0 && code <= 0x20d2 ? [[i + 1, 0]] : [])));
        // The only feature is one that no text turns on, so that every character keeps its own glyph.
        const layout = new LayoutTable({
            features: [["test", [0]]], lookups: [Substitution.single({ 1: 1 })],
            scripts: LayoutTable.everyScript({ features: [0] })
        });
        const font = new OpenTypeFont({ count: last + 1, characters: [...codes.map((code, i) => [code, i + 1]), [0x20, last]],
            advances: { ...marks, [last]: SPACE_UNITS }, tables: { "GSUB": layout.build() } });
        const page = runner.render({
            xml: "<r>" + rows.map(([direction], i) => "<p d=\"" + direction + "\">" + this.escape(texts[i], markup) + "</p>").join("") + "</r>",
            files: { "own.ttf": font.build() },
            css: "@page { size: 9000px " + LINE * (rows.length + 1) + "px } @font-face { font-family: Own; src: url(own.ttf) }"
                // Spacing beside CJK characters is a matter of CSS Text, and would be read as spaces of the text.
                + " r { font-family: Own; font-size: " + SIZE + "px; text-autospace: no-autospace; text-spacing-trim: space-all } p { display: block; height: " + LINE + "px; white-space: pre }"
                + " [d=rtl] { direction: rtl } [d=auto] { unicode-bidi: plaintext }"
                + " [k^=r] { direction: rtl } [k^=l] { direction: ltr } [k$=e] { unicode-bidi: embed } [k$=o] { unicode-bidi: bidi-override }"
                + " [k$=i] { unicode-bidi: isolate } [k=fsi] { unicode-bidi: plaintext } " + extra
        }).page();
        const lines = rows.map(() => []);
        for (const glyph of page.of("glyph")) {
            const index = Math.round((glyph.width * 100 - 300) / 50);
            if (glyph.font.includes("Test") && index >= 1 && index < last) {
                lines[Math.floor(glyph.y / LINE)]?.push({ x: glyph.x, end: glyph.x + glyph.width, text: this.decode(codes[index - 1]) });
            } else if (!glyph.font.includes("Test") && glyph.text !== "" && !INVISIBLE.test(glyph.text)) {
                // Left out in silence, a character of another font would look like an error of the order.
                lines[Math.floor(glyph.y / LINE)]?.push({ x: glyph.x, end: glyph.x + glyph.width, text: "[" + glyph.text + ":" + glyph.font + "]" });
            }
        }
        return lines.map((line) => line.sort((a, b) => a.x - b.x));
    }

    display(runner, rows, options) {
        // Spaces are read from the gaps between the glyphs, whether the PDF has glyphs for them or not.
        return this.shown(runner, rows, options).map((line) => line.map((glyph, i) => (i === 0 ? "" : " ".repeat(Math.max(0,
            Math.round((glyph.x - line[i - 1].end) / SPACE)))) + glyph.text).join(""));
    }

    check(runner, list, options) {
        // Each item is a direction, the text in memory, the text on the page and what it shows.
        const found = this.display(runner, list, options);
        const label = (item, text) => (item[3] ?? item[0] + " " + JSON.stringify(item[1])) + ": " + text;
        assert.deepEqual(list.map((item, i) => label(item, found[i])), list.map((item) => label(item, item[2])));
    }
}
