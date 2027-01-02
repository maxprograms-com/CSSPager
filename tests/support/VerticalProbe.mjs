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
const [PLAIN, ALTERNATE, MARK, CHANGING] = [1, 2, 3, 4];
// The advances of each glyph in horizontal and in vertical lines, all of them different, tell how a character was set.
const HORIZONTAL = { [PLAIN]: 500, [ALTERNATE]: 700, [MARK]: 0, [CHANGING]: 500 };
const VERTICAL = { [PLAIN]: 1000, [ALTERNATE]: 1500, [MARK]: 0, [CHANGING]: 1000 };
const STATES = [["sideways", 5, 90], ["upright", 10, 0], ["alternate", 15, 0]];

export class VerticalProbe {
    // The characters in "alternates" have a glyph of their own for vertical text, which the feature 'vert' gives.
    font(text, alternates) {
        // Shaping splits some vowels in their parts, for which the font must have glyphs too.
        const codes = [...new Set([...(text + text.normalize("NFD"))].map((character) => character.codePointAt(0)))];
        const glyph = (code) => (/\p{M}/u.test(String.fromCodePoint(code)) ? MARK : alternates.has(code) ? CHANGING : PLAIN);
        const count = CHANGING + 1;
        const maker = new OpenTypeFont();
        const layout = new LayoutTable({ features: [["vert", [0]]], lookups: [Substitution.single({ [CHANGING]: ALTERNATE })],
            scripts: LayoutTable.everyScript({ features: [0] }) });
        return new OpenTypeFont({
            count, characters: codes.map((code) => [code, glyph(code)]), advances: HORIZONTAL,
            tables: {
                "GSUB": layout.build(),
                "vhea": Buffer.concat([maker.longs(0x00010000), maker.words(500, -500, 0, 1500, 0, 0, 1000, 0, 1, 0, 0, 0, 0, 0, 0, count)]),
                "vmtx": maker.words(...Array.from({ length: count }, (unused, i) => [VERTICAL[i] ?? 1000, 100]).flat())
            }
        });
    }

    escape(text) {
        return [...text].map((character) => "&#" + character.codePointAt(0) + ";").join("");
    }

    measure(runner, rows, { alternates = "", markup = false, mode = "vertical-rl", css = "" } = {}) {
        // Each row takes one vertical line; the result has its length and the angles of its glyphs from top to bottom.
        const text = rows.join("");
        const changing = new Set([...alternates].map((character) => character.codePointAt(0)));
        const width = LINE * (rows.length + 1);
        const page = runner.render({
            xml: "<r>" + rows.map((row) => "<c><i>" + (markup ? row : this.escape(row)) + "</i></c>").join("") + "</r>",
            files: { "own.ttf": this.font(text, changing).build() },
            css: "@page { size: " + width + "px 200px } @font-face { font-family: Own; src: url(own.ttf) }"
                + " r { font-family: Own; font-size: " + SIZE + "px; line-height: " + LINE + "px; white-space: pre; writing-mode: " + mode
                + "; font-variant-emoji: text; text-spacing-trim: space-all; text-autospace: no-autospace }"
                + " c { display: block } i { background: #0000ff } " + css
        }).page();
        const found = rows.map(() => ({ length: 0, glyphs: [] }));
        const at = (x) => found[Math.floor((mode === "vertical-lr" ? x : width - x) / LINE)];
        for (const box of page.boxes("#0000ff")) {
            const line = at((box.x0 + box.x1) / 2);
            if (line !== undefined) {
                line.length += box.y1 - box.y0;
            }
        }
        for (const glyph of page.of("glyph")) {
            at(glyph.x)?.glyphs.push(glyph);
        }
        return found.map(({ length, glyphs }) => ({
            length, angles: glyphs.sort((a, b) => a.y - b.y).map((glyph) => Math.round(Math.atan2(glyph.matrix[1], glyph.matrix[0]) * 180 / Math.PI))
        }));
    }

    states(runner, rows, options) {
        // For rows of one cluster. Angles are clockwise from the orientation of the code charts.
        return this.measure(runner, rows, options).map(({ length, angles }, i) => {
            // A sideways vowel that shaping splits is as long as all its parts.
            const parts = [...rows[i].normalize("NFD")].filter((character) => !/\p{M}/u.test(character)).length;
            const fits = (name, size) => Math.abs(length - size) < 0.6
                || (name === "sideways" && angles.length === parts && Math.abs(length - size * parts) < 0.6);
            const state = STATES.find(([name, size, angle]) => fits(name, size) && angles.every((value) => value === angle));
            return state === undefined ? "length " + length.toFixed(1) + " and angles " + angles.join(" ") : state[0];
        });
    }

    check(runner, items, options) {
        // Each item is a text and the state it must have.
        const label = (text, state) => [...text].map((character) => "U+" + character.codePointAt(0).toString(16).toUpperCase()).join(" ") + " " + state;
        const found = this.states(runner, items.map(([text]) => text), options);
        assert.deepEqual(items.map(([text], i) => label(text, found[i])), items.map(([text, state]) => label(text, state)));
    }
}
