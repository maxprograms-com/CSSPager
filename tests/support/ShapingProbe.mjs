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
import { FontProbe } from "./FontProbe.mjs";
import { LayoutTable, Substitution } from "./LayoutTable.mjs";
import { OpenTypeFont } from "./OpenTypeFont.mjs";

const CIRCLE = 0x25cc;
const JOINERS = [0x200c, 0x200d];
const LINE = 100;

export class ShapingProbe extends FontProbe {
    codes(...lists) {
        // The glyph of each character is its place in the list, from 1 on; the last one is the dotted circle.
        return [...new Set([...lists.flat(Infinity).filter((code) => code !== CIRCLE), CIRCLE])];
    }

    table(script, features) {
        // Each feature has one lookup; the lookups are stored in the order given, whatever the order of the tags.
        const sorted = features.map(([tag], i) => [tag, [i]]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
        const system = { usual: { features: sorted.map((unused, i) => i) } };
        return new LayoutTable({ features: sorted, lookups: features.map((feature) => feature[1]), scripts: { DFLT: system, [script]: system } }).build();
    }

    font(script, codes, { features = [], positions = [], tables = {} } = {}) {
        const joiners = Object.fromEntries(codes.flatMap((code, i) => (JOINERS.includes(code) ? [[i + 1, 0]] : [])));
        return new OpenTypeFont({ count: 80, characters: codes.map((code, i) => [code, i + 1]), advances: joiners, tables: {
            "GSUB": this.table(script, features.length > 0 ? features : [["test", Substitution.single({ 79: 78 })]]),
            ...(positions.length > 0 ? { "GPOS": this.table(script, positions) } : {}), ...tables
        } });
    }

    lines(runner, font, texts, css = "") {
        // Each text is a list of characters and takes one line of its own.
        const content = texts.map((text) => "<c>" + text.map((code) => "&#" + code + ";").join("") + "</c>").join("");
        const extra = "@page { size: 3000px " + LINE * (texts.length + 1) + "px } c { display: block }";
        const found = texts.map(() => []);
        for (const glyph of this.glyphs(runner, font, content, css, { markup: true, extra })) {
            found[Math.floor(glyph.y / LINE)]?.push(glyph);
        }
        return found;
    }

    names(codes, glyphs) {
        // A glyph of a character is shown as its code, one made by a feature as its number; joiners have no width and are left out.
        return glyphs.map((glyph) => (glyph.font.includes("Test") ? Math.round((glyph.width * 10 - 300) / 50) : glyph.font))
            .filter((index) => typeof index === "string" || index > 0)
            .map((index) => (codes[index - 1] === undefined ? String(index) : "U+" + codes[index - 1].toString(16).toUpperCase())).join(" ");
    }

    check(runner, script, features, items, css) {
        // Each item is a message, the characters in memory and what is painted from left to right: characters, or glyphs from 40 on.
        const codes = this.codes(items.map((item) => [item[1], item[2].filter((code) => code >= 80)]));
        const made = typeof features === "function" ? features((code) => codes.indexOf(code) + 1) : features;
        const found = this.lines(runner, this.font(script, codes, { features: made }), items.map((item) => item[1]), css);
        const expected = items.map(([message, , list]) => message + ": " + list.map((code) => (code >= 80 ? "U+" + code.toString(16).toUpperCase() : code)).join(" "));
        assert.deepEqual(items.map(([message], i) => message + ": " + this.names(codes, found[i])), expected);
    }

    painted(runner, script, features, texts, css) {
        // The names of what each text paints, for the cases that leave part of the result to the program.
        const codes = this.codes(texts);
        const found = this.lines(runner, this.font(script, codes, { features: features((code) => codes.indexOf(code) + 1) }), texts, css);
        return found.map((glyphs) => this.names(codes, glyphs).split(" "));
    }

    circles(runner, script, items, css, others = []) {
        // Each item is a message, the characters in memory and the number of dotted circles that the shaping inserts; others are characters that only the font needs.
        const codes = this.codes(items.map((item) => item[1]), others);
        const found = this.lines(runner, this.font(script, codes), items.map((item) => item[1]), css);
        const count = (glyphs) => this.names(codes, glyphs).split(" ").filter((name) => name === "U+25CC").length;
        assert.deepEqual(items.map(([message], i) => message + ": " + count(found[i])), items.map(([message, , number]) => message + ": " + number));
    }

    chain(runner, script, letter, stages, css) {
        // Each feature changes the glyph of the one before it. The lookups of a later stage are stored first, so that the stages have to go in order.
        const codes = this.codes(letter);
        const start = (at) => (at === 0 ? 1 : 39 + at);
        let at = 0;
        const groups = stages.map((tags) => tags.map((tag) => [tag, Substitution.single({ [start(at)]: start(++at) })]));
        const font = this.font(script, codes, { features: groups.reverse().flat() });
        const [found] = this.lines(runner, font, [[letter]], css);
        const all = ["none", ...stages.flat()];
        const last = Number(this.names(codes, found));
        assert.equal(script + " stops after " + (all[last - 39] ?? all[0]), script + " stops after " + all[all.length - 1]);
    }

    applied(runner, script, letters, tags, css, make) {
        // Every positioning feature raises the mark by its own power of two, so that the height tells which ones were applied.
        const positions = tags.map((tag, i) => [tag, make(2, 10 * 2 ** i)]);
        const font = this.font(script, this.codes(letters), { positions });
        const [found] = this.lines(runner, font, [letters], css);
        const mark = found.find((glyph) => Math.abs(glyph.width - 40) < 0.5);
        const sum = Math.round((80 - mark.y));
        assert.deepEqual(tags.filter((unused, i) => (sum & (2 ** i)) !== 0), tags, script);
    }
}
