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
import { BidiProbe } from "../support/BidiProbe.mjs";
import { BidiRules } from "../support/BidiRules.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { UnicodeFiles } from "../support/UnicodeFiles.mjs";

const HIDDEN = /[\p{M}\p{C}\p{Z}\p{Default_Ignorable_Code_Point}]/u;
const CONTROL = /[\u007F-\u009F]/;
const SIGN = "\u25A1";
const PREFIXED = /[\u0D4E\u{111C2}\u{111C3}\u{113D1}\u{1193F}\u{11941}\u{11A84}-\u{11A89}\u{11D46}\u{11F02}]/u;
const TYPES = { a: "L", b: "L", A: "R", B: "R", 1: "EN", 2: "EN", "+": "ES", "\u0661": "AN", "\u0662": "AN" };
// What goes before and after a character, so that each type gives an order of its own in some of them.
const CONTEXTS = [["ltr", "A", "b"], ["rtl", "a", "B"], ["rtl", "1", "2"], ["ltr", "", "1+2"], ["rtl", "", "1"], ["rtl", "1", ""], ["rtl", "\u0661", "\u0662"]];

class DataCases {
    constructor() {
        this.mirrors = new Map(UnicodeFiles.mirrors());
    }

    depicted(code, level) {
        // Marks belong to their base, and format characters and ignorable ones, such as U+FFA0, need not be seen, so that none is compared.
        const character = String.fromCodePoint(code);
        if (CONTROL.test(character)) {
            return SIGN;
        }
        return HIDDEN.test(character) ? "" : probe.decode(level % 2 === 1 ? this.mirrors.get(code) ?? code : code);
    }

    type(code, type) {
        // CSS Text 4 (4.1) treats control characters as symbols of the category So, which are neutral.
        return CONTROL.test(String.fromCodePoint(code)) ? "ON" : type;
    }

    visible(glyphs, item) {
        const texts = glyphs.map((glyph) => glyph.text);
        if (!CONTROL.test(item.text)) {
            return texts.filter((character) => !HIDDEN.test(character)).join("");
        }
        // The program chooses the visible glyph of a control character, or several of them, so all that is not of the context is its sign.
        return texts.map((text) => (item.around.includes(text) ? text : SIGN)).join("").replace(/\u25A1+/g, SIGN);
    }

    contexts(code) {
        // Shaping moves these signs after the base that follows them, and a European digit is such a base.
        return PREFIXED.test(String.fromCodePoint(code)) ? CONTEXTS.filter(([, , after]) => !/^[0-9]/.test(after)) : CONTEXTS;
    }

    seen(text) {
        // Shaping may split the Thai and Lao vowels AM in a ring, which is a mark, and the vowel AA.
        return text.normalize("NFC").replaceAll("\u0E33", "\u0E32").replaceAll("\u0EB3", "\u0EB2");
    }

    parts(text) {
        // The font needs glyphs for the characters that shaping may put in the place of others.
        return [...text.normalize("NFD")].filter((character) => !HIDDEN.test(character)).join("")
            + (text.includes("\u0E33") ? "\u0E4D\u0E32" : "") + (text.includes("\u0EB3") ? "\u0ECD\u0EB2" : "");
    }

    compare(runner, items, size) {
        const wrong = [];
        for (let start = 0; start < items.length; start += size) {
            const part = items.slice(start, start + size);
            const also = [...new Set(part.flatMap((item) => [...item.text]))].map((character) => this.mirrors.get(character.codePointAt(0)))
                .filter((code) => code !== undefined).map((code) => String.fromCodePoint(code)).join("") + this.parts(part.map((item) => item.text).join(""));
            const found = probe.shown(runner, part.map((item) => [item.direction, item.text]), { also, extra: "r { font-variant-emoji: text }" });
            part.forEach((item, i) => {
                const shown = this.visible(found[i], item);
                if (this.seen(shown) !== this.seen(item.expected)) {
                    wrong.push(item.label + ": " + shown + " and not " + item.expected);
                }
            });
        }
        assert.deepEqual(wrong.slice(0, 200), [], wrong.length + " of " + items.length + " in another order");
    }
}

const suite = new SpecSuite("uax9-data");
const probe = new BidiProbe();
const cases = new DataCases();

suite.test("4.4", "passes the conformance tests of BidiCharacterTest.txt", (runner) => {
    const items = UnicodeFiles.bidiTests().filter((item) => item.codes.every(UnicodeFiles.inXml)).map((item) => {
        // The probe writes Hebrew letters as capitals, so that Latin capitals have to be small letters, which have the same type.
        const codes = item.codes.map((code) => (code >= 0x41 && code <= 0x5a ? code + 0x20 : code));
        return {
            text: String.fromCodePoint(...codes), direction: item.direction,
            expected: item.order.map((at) => cases.depicted(codes[at], Number(item.levels[at]))).join(""),
            label: item.direction + " " + codes.map((code) => code.toString(16)).join(" ")
        };
    });
    assert.ok(items.length > 0, "the file has tests");
    cases.compare(runner, items, 600);
});

suite.test("3.2", "gives the characters at both ends of every range their type", (runner) => {
    const items = UnicodeFiles.bidiClasses().filter(([code, type]) => type !== "B" && UnicodeFiles.inXml(code)).flatMap(([code, type]) =>
        cases.contexts(code).map(([direction, before, after]) => {
            const codes = [...[...before].map((character) => probe.encode(character).codePointAt(0)), code,
                ...[...after].map((character) => probe.encode(character).codePointAt(0))];
            const rules = new BidiRules([...[...before].map((character) => TYPES[character]), cases.type(code, type), ...[...after].map((character) => TYPES[character])],
                direction === "rtl" ? 1 : 0);
            // Reordering sets the levels of white space, which come before the characters are mirrored.
            const order = rules.order();
            return {
                text: String.fromCodePoint(...codes), direction, around: [...before + after], expected: order.map((at) => cases.depicted(codes[at], rules.levels[at])).join(""),
                label: "U+" + code.toString(16) + " " + type + ", " + direction + " after '" + before + "' and before '" + after + "'"
            };
        })).filter((item) => !/[A-Z]/.test(item.text));
    cases.compare(runner, items, 560);
});
