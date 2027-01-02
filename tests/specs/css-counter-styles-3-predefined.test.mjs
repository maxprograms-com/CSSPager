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
import { CodeFont } from "../support/CodeFont.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class Predefined {
    // The tables below are the code points of the normative stylesheet of the specification.
    symbols(codes) {
        return codes.split(" ").map((code) => String.fromCodePoint(parseInt(code, 16)));
    }

    join(codes) {
        return this.symbols(codes).join("");
    }

    font(texts) {
        const characters = texts.join("").replace(/[\x20-\x7e]/g, "");
        return {
            files: { "codes.ttf": new CodeFont().build(characters === "" ? "\u2022" : characters) },
            css: "@font-face { font-family: Codes; src: url(codes.ttf) } p { display: block; font-family: Codes, Mono } "
        };
    }

    check(runner, style, pairs, rules = "") {
        const expected = pairs.map(([, text]) => text);
        const font = this.font(expected);
        const page = runner.render({
            xml: "<r>" + pairs.map(() => "<p/>").join("") + "</r>", files: font.files,
            css: "@page { size: 400px 1600px } " + font.css + rules + " p::before { content: counter(c, " + style + ") } "
                + pairs.map(([value], i) => "p:nth-child(" + (i + 1) + ") { counter-reset: c " + value + " }").join(" ")
        }).page();
        assert.deepEqual(page.strings(), expected, style);
    }

    marker(runner, style, value, characters, rules = "") {
        const font = this.font([characters]);
        return runner.render({
            xml: "<r><p>x</p></r>", files: font.files,
            css: font.css + rules + " p { display: list-item; list-style-position: inside; list-style-type: " + style
                + "; counter-reset: list-item " + (value - 1) + " }"
        }).page().strings()[0];
    }

    // Ascending weights: 1 to 9, 10 to 90, 100 to 900 and so on.
    weights(symbols) {
        return symbols.map((symbol, i) => [(i % 9 + 1) * Math.pow(10, Math.floor(i / 9)), symbol]);
    }

    alphabet(symbols) {
        return [...symbols.map((symbol, i) => [i + 1, symbol]), [symbols.length + 1, symbols[0] + symbols[0]],
            [symbols.length + 2, symbols[0] + symbols[1]]];
    }

    reversed(pairs) {
        return pairs.map(([value, text]) => [value, [...text].reverse().join("")]);
    }
}

const suite = new SpecSuite("css-counter-styles-3-predefined");
const predefined = new Predefined();
const INFORMAL = "4E00 4E8C 4E09 56DB 4E94 516D 4E03 516B 4E5D";

suite.test("@counter-style / additive-symbols", "every symbol of the Armenian styles (§6.1)", (runner) => {
    const letters = (first) => Array.from({ length: 36 }, (unused, i) => String.fromCodePoint(first + i));
    predefined.check(runner, "armenian", predefined.weights(letters(0x531)));
    predefined.check(runner, "upper-armenian", predefined.weights(letters(0x531)));
    predefined.check(runner, "lower-armenian", predefined.weights(letters(0x561)));
    predefined.check(runner, "armenian", [[98, "\u0542\u0538"], [99, "\u0542\u0539"]]);
    predefined.check(runner, "lower-armenian", [[98, "\u0572\u0568"], [99, "\u0572\u0569"]]);
});

suite.test("@counter-style / additive-symbols", "every symbol of georgian (§6.1)", (runner) => {
    const letters = predefined.symbols("10D0 10D1 10D2 10D3 10D4 10D5 10D6 10F1 10D7 10D8 10D9 10DA 10DB 10DC 10F2 10DD 10DE 10DF "
        + "10E0 10E1 10E2 10F3 10E4 10E5 10E6 10E7 10E8 10E9 10EA 10EB 10EC 10ED 10EE 10F4 10EF 10F0 10F5");
    predefined.check(runner, "georgian", [...predefined.weights(letters), [98, "\u10DF\u10F1"], [99, "\u10DF\u10D7"]]);
});

suite.test("@counter-style / additive-symbols", "every symbol of hebrew and its special numbers (§6.1)", (runner) => {
    const units = predefined.symbols("5D0 5D1 5D2 5D3 5D4 5D5 5D6 5D7 5D8");
    const tens = predefined.symbols("5D9 5DB 5DC 5DE 5E0 5E1 5E2 5E4 5E6");
    const hundreds = predefined.symbols("5E7 5E8 5E9 5EA");
    const thousands = [...units, tens[0]].map((letter, i) => [(i + 1) * 1000, letter + "\u05F3"]);
    // The page shows these letters from right to left.
    predefined.check(runner, "hebrew", predefined.reversed([...predefined.weights([...units, ...tens, ...hundreds]), ...thousands,
        [15, "\u05D8\u05D5"], [16, "\u05D8\u05D6"], [17, "\u05D9\u05D6"], [18, "\u05D9\u05D7"], [19, "\u05D9\u05D8"],
        [98, "\u05E6\u05D7"], [115, "\u05E7\u05D8\u05D5"], [500, "\u05EA\u05E7"]]));
});

suite.test("@counter-style / additive-symbols", "every symbol of the Roman styles (§6.1)", (runner) => {
    const pairs = [[1, "i"], [2, "ii"], [3, "iii"], [4, "iv"], [5, "v"], [6, "vi"], [7, "vii"], [8, "viii"], [9, "ix"], [10, "x"], [40, "xl"],
        [50, "l"], [90, "xc"], [98, "xcviii"], [99, "xcix"], [100, "c"], [400, "cd"], [500, "d"], [900, "cm"], [1000, "m"], [3999, "mmmcmxcix"]];
    predefined.check(runner, "lower-roman", pairs);
    predefined.check(runner, "upper-roman", pairs.map(([value, text]) => [value, text.toUpperCase()]));
});

suite.test("@counter-style / symbols", "every symbol of the Latin and Greek styles (§6.2)", (runner) => {
    const latin = [..."abcdefghijklmnopqrstuvwxyz"];
    for (const style of ["lower-alpha", "lower-latin"]) {
        predefined.check(runner, style, predefined.alphabet(latin));
    }
    for (const style of ["upper-alpha", "upper-latin"]) {
        predefined.check(runner, style, predefined.alphabet(latin.map((letter) => letter.toUpperCase())));
    }
    predefined.check(runner, "lower-greek", predefined.alphabet(predefined.symbols("3B1 3B2 3B3 3B4 3B5 3B6 3B7 3B8 3B9 3BA 3BB 3BC 3BD 3BE 3BF 3C0 "
        + "3C1 3C3 3C4 3C5 3C6 3C7 3C8 3C9")));
});

suite.test("@counter-style / symbols", "every symbol of hiragana and katakana (§6.2)", (runner) => {
    predefined.check(runner, "hiragana", predefined.alphabet(predefined.symbols("3042 3044 3046 3048 304A 304B 304D 304F 3051 3053 3055 3057 3059 "
        + "305B 305D 305F 3061 3064 3066 3068 306A 306B 306C 306D 306E 306F 3072 3075 3078 307B 307E 307F 3080 3081 3082 3084 3086 3088 3089 308A "
        + "308B 308C 308D 308F 3090 3091 3092 3093")));
    predefined.check(runner, "katakana", predefined.alphabet(predefined.symbols("30A2 30A4 30A6 30A8 30AA 30AB 30AD 30AF 30B1 30B3 30B5 30B7 30B9 "
        + "30BB 30BD 30BF 30C1 30C4 30C6 30C8 30CA 30CB 30CC 30CD 30CE 30CF 30D2 30D5 30D8 30DB 30DE 30DF 30E0 30E1 30E2 30E4 30E6 30E8 30E9 30EA "
        + "30EB 30EC 30ED 30EF 30F0 30F1 30F2 30F3")));
});

suite.test("@counter-style / symbols", "every symbol of the iroha styles (§6.2)", (runner) => {
    predefined.check(runner, "hiragana-iroha", predefined.alphabet(predefined.symbols("3044 308D 306F 306B 307B 3078 3068 3061 308A 306C 308B 3092 "
        + "308F 304B 3088 305F 308C 305D 3064 306D 306A 3089 3080 3046 3090 306E 304A 304F 3084 307E 3051 3075 3053 3048 3066 3042 3055 304D 3086 "
        + "3081 307F 3057 3091 3072 3082 305B 3059")));
    predefined.check(runner, "katakana-iroha", predefined.alphabet(predefined.symbols("30A4 30ED 30CF 30CB 30DB 30D8 30C8 30C1 30EA 30CC 30EB 30F2 "
        + "30EF 30AB 30E8 30BF 30EC 30BD 30C4 30CD 30CA 30E9 30E0 30A6 30F0 30CE 30AA 30AF 30E4 30DE 30B1 30D5 30B3 30A8 30C6 30A2 30B5 30AD 30E6 "
        + "30E1 30DF 30B7 30F1 30D2 30E2 30BB 30B9")));
});

suite.test("@counter-style / symbols", "every symbol of the branch and stem styles (§6.4)", (runner) => {
    const fixed = (codes) => predefined.symbols(codes).map((symbol, i) => [i + 1, symbol]);
    predefined.check(runner, "cjk-earthly-branch", [...fixed("5B50 4E11 5BC5 536F 8FB0 5DF3 5348 672A 7533 9149 620C 4EA5"), [0, "0"], [13, "13"]]);
    predefined.check(runner, "cjk-heavenly-stem", [...fixed("7532 4E59 4E19 4E01 620A 5DF1 5E9A 8F9B 58EC 7678"), [0, "0"], [11, "11"]]);
});

suite.test(["@counter-style / suffix", "@counter-style / negative"], "the other simple styles have the initial suffix and sign (§6.1, §6.2)", (runner) => {
    const digits = {
        "arabic-indic": 0x661, bengali: 0x9e7, cambodian: 0x17e1, khmer: 0x17e1, devanagari: 0x967, gujarati: 0xae7, gurmukhi: 0xa67, kannada: 0xce7,
        lao: 0xed1, malayalam: 0xd67, mongolian: 0x1811, myanmar: 0x1041, oriya: 0xb67, persian: 0x6f1, tamil: 0xbe7, telugu: 0xc67, thai: 0xe51,
        tibetan: 0xf21, armenian: 0x531, "upper-armenian": 0x531, "lower-armenian": 0x561, georgian: 0x10d0, "lower-greek": 0x3b1
    };
    for (const [style, code] of Object.entries(digits)) {
        const symbol = String.fromCodePoint(code);
        assert.equal(predefined.marker(runner, style, 1, symbol), symbol + ". x", style);
    }
    for (const [style, text] of [["decimal-leading-zero", "01"], ["lower-roman", "i"], ["upper-roman", "I"], ["lower-alpha", "a"], ["upper-latin", "A"]]) {
        assert.equal(predefined.marker(runner, style, 1, ""), text + ". x", style);
    }
    predefined.check(runner, "thai", [[-1, "-\u0E51"], [100, "\u0E51\u0E50\u0E50"]]);
});

suite.test("@counter-style / suffix", "the bullet styles show one symbol and a space for any value (§6.3)", (runner) => {
    const bullets = "\u2022\u25E6\u25AA\u25B8\u25C2\u25BE\u25B6\u25C0\u25BC\u25BA\u25C4";
    for (const style of ["disclosure-open", "disclosure-closed"]) {
        assert.equal(predefined.marker(runner, "s", 5, bullets, "@counter-style s { system: extends " + style + "; suffix: \")\" }").length, 3,
            style + " with another suffix");
    }
    for (const [style, symbol] of [["disc", "\u2022"], ["circle", "\u25E6"], ["square", "\u25AA"]]) {
        assert.equal(predefined.marker(runner, "s", -3, bullets, "@counter-style s { system: extends " + style + " }"), symbol + " x", style);
    }
});

suite.test("@counter-style / additive-symbols", "every digit and marker of the longhand East Asian styles (§7.1)", (runner) => {
    // The last column lists the markers that stand without the digit one.
    const table = [
        ["japanese-informal", INFORMAL, "5341 767E 5343", [10, 100, 1000]],
        ["japanese-formal", "58F1 5F10 53C2 56DB 4F0D 516D 4E03 516B 4E5D", "62FE 767E 9621", []],
        ["korean-hangul-formal", "C77C C774 C0BC C0AC C624 C721 CE60 D314 AD6C", "C2ED BC31 CC9C", []],
        ["korean-hanja-informal", INFORMAL, "5341 767E 5343", [10, 100, 1000]],
        ["korean-hanja-formal", "58F9 8CB3 53C3 56DB 4E94 516D 4E03 516B 4E5D", "62FE 767E 4EDF", []],
        ["simp-chinese-informal", INFORMAL, "5341 767E 5343", [10]],
        ["simp-chinese-formal", "58F9 8D30 53C1 8086 4F0D 9646 67D2 634C 7396", "62FE 4F70 4EDF", []],
        ["trad-chinese-informal", INFORMAL, "5341 767E 5343", [10]],
        ["trad-chinese-formal", "58F9 8CB3 53C3 8086 4F0D 9678 67D2 634C 7396", "62FE 4F70 4EDF", []]
    ];
    for (const [style, digits, markers, bare] of table) {
        const pairs = [];
        ["", ...predefined.symbols(markers)].forEach((marker, power) => {
            predefined.symbols(digits).forEach((digit, i) => {
                const value = (i + 1) * Math.pow(10, power);
                pairs.push([value, (bare.includes(value) ? "" : digit) + marker]);
            });
        });
        predefined.check(runner, style, pairs);
    }
});

suite.test("@counter-style / system", "1111 in every longhand East Asian style (§7.1)", (runner) => {
    const chinese = "4E00 5343 4E00 767E 4E00 5341 4E00";
    const formal = "58F9 4EDF 58F9 4F70 58F9 62FE 58F9";
    const table = {
        "japanese-informal": "5343 767E 5341 4E00", "japanese-formal": "58F1 9621 58F1 767E 58F1 62FE 58F1",
        "korean-hangul-formal": "C77C CC9C C77C BC31 C77C C2ED C77C", "korean-hanja-informal": "5343 767E 5341 4E00",
        "korean-hanja-formal": "58F9 4EDF 58F9 767E 58F9 62FE 58F9", "simp-chinese-informal": chinese, "simp-chinese-formal": formal,
        "trad-chinese-informal": chinese, "trad-chinese-formal": formal, "cjk-ideographic": chinese
    };
    for (const [style, codes] of Object.entries(table)) {
        predefined.check(runner, style, [[1111, predefined.join(codes)]]);
    }
});

suite.test("@counter-style / system", "the Chinese styles drop and collapse zeros and shorten ten to nineteen (§7.1.3)", (runner) => {
    const pair = ([value, codes]) => [value, predefined.join(codes)];
    predefined.check(runner, "trad-chinese-informal", [[10, "5341"], [19, "5341 4E5D"], [20, "4E8C 5341"], [110, "4E00 767E 4E00 5341"],
        [1010, "4E00 5343 96F6 4E00 5341"], [1100, "4E00 5343 4E00 767E"], [2005, "4E8C 5343 96F6 4E94"], [-10, "8CA0 5341"], [-101, "8CA0 4E00 767E 96F6 4E00"]]
        .map(pair));
    for (const [style, two, minus] of [["trad-chinese-formal", "8CB3", "8CA0"], ["simp-chinese-formal", "8D30", "8D1F"]]) {
        predefined.check(runner, style, [[10, "58F9 62FE"], [19, "58F9 62FE 7396"], [1010, "58F9 4EDF 96F6 58F9 62FE"], [1100, "58F9 4EDF 58F9 4F70"],
            [2005, two + " 4EDF 96F6 4F0D"], [-10, minus + " 58F9 62FE"]].map(pair));
    }
});

suite.test("@counter-style / suffix", "every longhand East Asian style has its suffix (§7.1)", (runner) => {
    const table = {
        "japanese-informal": "\u4E00\u3001", "japanese-formal": "\u58F1\u3001", "korean-hangul-formal": "\uC77C, ", "korean-hanja-informal": "\u4E00, ",
        "korean-hanja-formal": "\u58F9, ", "simp-chinese-informal": "\u4E00\u3001", "simp-chinese-formal": "\u58F9\u3001",
        "trad-chinese-informal": "\u4E00\u3001", "trad-chinese-formal": "\u58F9\u3001", "cjk-ideographic": "\u4E00\u3001"
    };
    for (const [style, text] of Object.entries(table)) {
        assert.equal(predefined.marker(runner, style, 1, text), text + "x", style);
    }
});

suite.test("@counter-style / system", "a style that extends a complex one changes its other descriptors (§7)", (runner) => {
    const style = (rule) => "@counter-style s { system: extends trad-chinese-informal; " + rule + " }";
    predefined.check(runner, "s", [[-11, "~\u5341\u4E00"]], style("negative: \"~\""));
    predefined.check(runner, "s", [[2, "__\u4E8C"], [11, "_\u5341\u4E00"]], style("pad: 3 \"_\""));
    predefined.check(runner, "s", [[5, "\u4E94"], [6, "VI"]], style("range: 1 5; fallback: upper-roman"));
    predefined.check(runner, "s", [[1, "\u1369"], [7, "7"]], "@counter-style s { system: extends ethiopic-numeric; range: 1 5 }");
});

suite.test("@counter-style / system", "every digit of ethiopic-numeric (§7.2)", (runner) => {
    predefined.check(runner, "ethiopic-numeric", Array.from({ length: 9 }, (unused, i) => [(i + 1) * 11,
        String.fromCodePoint(0x1372 + i) + String.fromCodePoint(0x1369 + i)]));
    predefined.check(runner, "ethiopic-numeric", Array.from({ length: 9 }, (unused, i) => [(i + 1) * 10, String.fromCodePoint(0x1372 + i)]));
});

suite.test("@counter-style / system", "ethiopic-numeric leaves out ones and zeros by the place of their group (§7.2)", (runner) => {
    predefined.check(runner, "ethiopic-numeric", [[200, "136A 137B"], [1100, "1372 1369 137B"], [10001, "137C 1369"], [10100, "137C 137B"],
        [1010000, "137B 1369 137C"], [100000092, "137C 137C 137A 136A"]].map(([value, codes]) => [value, predefined.join(codes)]));
});
