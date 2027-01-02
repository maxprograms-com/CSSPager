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
import { Expect } from "../support/Expect.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class Styles {
    fonts(characters) {
        return {
            files: { "codes.ttf": new CodeFont().build(characters) },
            css: "@font-face { font-family: Codes; src: url(codes.ttf) } p { font-family: Codes, Mono } "
        };
    }

    coded(runner, style, values, expected, rules = "") {
        const font = this.fonts(expected.join("").replace(/[\x20-\x7e]/g, "") || "\u2022");
        return runner.render({
            xml: "<r>" + values.map(() => "<p/>").join("") + "</r>",
            files: font.files,
            css: font.css + rules + " p { display: block } p::before { content: counter(c, " + style + ") } "
                + values.map((value, i) => "p:nth-child(" + (i + 1) + ") { counter-reset: c " + value + " }").join(" ")
        }).page().strings();
    }

    listed(runner, style, value, characters, rules = "") {
        const font = this.fonts(characters.replace(/[\x20-\x7e]/g, ""));
        return runner.render({
            xml: "<r><p>x</p></r>",
            files: font.files,
            css: font.css + rules + " p { display: list-item; list-style: " + style + " inside; counter-reset: list-item " + (value - 1)
                + " }"
        }).page().strings()[0];
    }

    written(runner, rule, values, others = "") {
        return this.named(runner, "s", values, others + " @counter-style s { " + rule + " }");
    }

    named(runner, style, values, rules = "") {
        return runner.render({
            xml: "<r>" + values.map(() => "<p/>").join("") + "</r>",
            css: rules + " p { display: block } p::before { content: counter(c, " + style + ") } "
                + values.map((value, i) => "p:nth-child(" + (i + 1) + ") { counter-reset: c " + value + " }").join(" ")
        }).page().strings();
    }

    marker(runner, rule, others = "", item = "") {
        return this.item(runner, others + " @counter-style s { " + rule + " }", "list-style: s inside;" + item);
    }

    item(runner, rules, declarations) {
        return runner.render({
            xml: "<r><p>x</p></r>",
            css: rules + " p { display: list-item; " + declarations + " }"
        }).page().strings()[0];
    }
}

const suite = new SpecSuite("css-counter-styles-3");
const styles = new Styles();
const DIGITS = "system: numeric; symbols: \"0\" \"1\" \"2\" \"3\" \"4\" \"5\" \"6\" \"7\" \"8\" \"9\";";

suite.test(["@counter-style", "@counter-style / system", "@counter-style / symbols"], "builds representations with each system", (runner) => {
    const check = (rule, values, expected) => assert.deepEqual(styles.written(runner, rule, values), expected, rule);
    check("system: cyclic; symbols: a b c", [1, 3, 4, 0, -1], ["a", "c", "a", "c", "b"]);
    check("system: fixed 3; symbols: p q", [3, 4, 5, 2], ["p", "q", "5", "2"]);
    check("system: symbolic; symbols: \"*\" \"+\"", [1, 2, 3, 6], ["*", "+", "**", "+++"]);
    check("system: alphabetic; symbols: A B", [1, 2, 3, 4, 7], ["A", "B", "AA", "AB", "AAA"]);
    check("system: numeric; symbols: \"0\" \"1\"", [0, 1, 5], ["0", "1", "101"]);
    check("system: extends lower-alpha", [1, 27], ["a", "aa"]);
    // Without the descriptor the system is symbolic.
    check("symbols: a b c", [4], ["aa"]);
});

suite.test("@counter-style / additive-symbols", "adds up the weights", (runner) => {
    const rule = "system: additive; additive-symbols: 10 X, 5 V, 1 I;";
    assert.deepEqual(styles.written(runner, rule, [1, 8, 16, 30]), ["I", "VIII", "XVI", "XXX"]);
    assert.deepEqual(styles.written(runner, rule, [0]), ["0"], "no symbol for zero");
    assert.deepEqual(styles.written(runner, "system: additive; additive-symbols: 5 V, 0 N;", [0, 3]), ["N", "3"], "zero and gaps");
    assert.deepEqual(styles.written(runner, "system: additive; additive-symbols: 1 I, 5 V;", [6]), ["6"], "weights must descend");
});

suite.test("@counter-style / negative", "marks negative values", (runner) => {
    assert.deepEqual(styles.written(runner, DIGITS, [-5]), ["-5"], "initial");
    assert.deepEqual(styles.written(runner, DIGITS + " negative: \"(\" \")\"", [-5, 5]), ["(5)", "5"], "around");
    assert.deepEqual(styles.written(runner, DIGITS + " negative: \"~\"", [-5]), ["~5"], "before");
});

suite.test("@counter-style / pad", "fills up to a length", (runner) => {
    assert.deepEqual(styles.written(runner, DIGITS + " pad: 3 \"0\"", [7, 42, 1234]), ["007", "042", "1234"]);
    assert.deepEqual(styles.written(runner, DIGITS + " pad: 4 \"0\"", [-5]), ["-005"], "the negative sign counts");
});

suite.test("@counter-style / range", "limits the values", (runner) => {
    assert.deepEqual(styles.written(runner, DIGITS.replace("\"1\"", "\"A\"") + " range: 2 4", [1, 2]), ["1", "2"], "outside uses the fallback");
    const letters = "system: cyclic; symbols: z;";
    assert.deepEqual(styles.written(runner, letters + " range: 2 4", [1, 2, 4, 5]), ["1", "z", "z", "5"], "bounds");
    assert.deepEqual(styles.written(runner, letters + " range: infinite 0, 3 infinite", [-9, 0, 1, 3]), ["z", "z", "1", "z"], "two ranges");
});

suite.test("@counter-style / fallback", "writes the values the style cannot", (runner) => {
    const rule = "system: cyclic; symbols: z; range: 1 2; fallback: ";
    assert.deepEqual(styles.written(runner, rule + "upper-roman", [3]), ["III"]);
    assert.deepEqual(styles.written(runner, rule + "t", [3], "@counter-style t { system: cyclic; symbols: t }"), ["t"], "own style");
    assert.deepEqual(styles.written(runner, rule + "unknown", [3]), ["3"], "unknown is decimal");
});

suite.test(["@counter-style / prefix", "@counter-style / suffix"], "surround the marker", (runner) => {
    assert.equal(styles.marker(runner, DIGITS), "1. x", "initial suffix");
    assert.equal(styles.marker(runner, DIGITS + " prefix: \"[\"; suffix: \"] \""), "[1] x", "both");
    assert.deepEqual(styles.written(runner, DIGITS + " prefix: \"[\"; suffix: \"]\"", [1]), ["1"], "not used by counter()");
    assert.equal(styles.marker(runner, DIGITS + " prefix: \"[\"; suffix: \"]\"", "", " counter-reset: list-item -6"),
        "[-5]x", "the prefix comes before the negative sign");
    assert.equal(styles.marker(runner, "system: cyclic; symbols: z; range: 1 1; fallback: upper-roman; prefix: \"<\"; suffix: \">\"",
        "", " counter-reset: list-item 2"), "<III>x", "the specified style gives them to a fallback representation");
});

suite.test(["@counter-style / system", "@counter-style / symbols"], "drops a style with too few symbols", (runner) => {
    for (const rule of ["system: cyclic", "system: fixed", "system: symbolic", "system: alphabetic; symbols: A",
        "system: numeric; symbols: \"0\"", "system: additive; symbols: a"]) {
        assert.deepEqual(styles.written(runner, rule, [3]), ["3"], rule);
    }
});

suite.test("@counter-style / system", "takes what it does not say from the extended style", (runner) => {
    const base = "@counter-style b { system: cyclic; symbols: q; suffix: \"]\" }";
    assert.equal(styles.marker(runner, "system: extends b", base), "q]x", "symbols and suffix");
    assert.equal(styles.marker(runner, "system: extends b; suffix: \")\"", base), "q)x", "own descriptor");
    assert.deepEqual(styles.written(runner, "system: extends b; symbols: z", [3], base), ["3"],
        "symbols make the rule invalid");
    assert.deepEqual(styles.written(runner, "system: extends b; additive-symbols: 1 z", [3], base), ["3"],
        "additive symbols too");
    assert.deepEqual(styles.written(runner, "system: extends nothing; pad: 2 \"0\"", [3]), ["03"], "unknown is decimal");
    assert.deepEqual(styles.written(runner, "system: extends t; pad: 2 \"0\"", [3], "@counter-style t { system: extends s }"),
        ["03"], "a cycle extends decimal");
});

suite.test("@counter-style / system", "ignores the sign where the system has none", (runner) => {
    assert.deepEqual(styles.written(runner, "system: fixed; symbols: p q r; negative: \"(\" \")\"", [-1]), ["-1"],
        "outside fixed is the fallback");
    assert.deepEqual(styles.written(runner, "system: fixed -2; symbols: p q r; negative: \"(\" \")\"", [-2, -1]), ["p", "q"]);
    assert.deepEqual(styles.written(runner, "system: cyclic; symbols: z; negative: \"(\" \")\"", [-1]), ["z"]);
    assert.deepEqual(styles.written(runner, "system: alphabetic; symbols: A B; range: infinite infinite", [-3]), ["-AA"]);
    assert.deepEqual(styles.written(runner, "system: symbolic; symbols: a; range: infinite infinite", [-2]), ["-aa"]);
});

suite.test("@counter-style / range", "has automatic bounds for each system", (runner) => {
    assert.deepEqual(styles.written(runner, "system: alphabetic; symbols: A B", [0, -1]), ["0", "-1"]);
    assert.deepEqual(styles.written(runner, "system: symbolic; symbols: a", [0]), ["0"]);
    assert.deepEqual(styles.written(runner, "system: additive; additive-symbols: 1 I", [-2]), ["-2"]);
    assert.deepEqual(styles.written(runner, "system: cyclic; symbols: z; range: 4 2", [9]), ["z"],
        "a lower bound above the upper one is invalid");
});

suite.test("@counter-style / pad", "counts grapheme clusters and both signs", (runner) => {
    assert.equal(styles.written(runner, "system: cyclic; symbols: \"e\\301\"; pad: 3 \"0\"", [1])[0].normalize("NFD"),
        "00e\u0301");
    assert.deepEqual(styles.written(runner, DIGITS + " negative: \"(\" \")\"; pad: 5 \"0\"", [-5]), ["(005)"]);
    assert.deepEqual(styles.written(runner, DIGITS + " pad: 3 \"0\"; pad: -1 \"0\"", [7]), ["007"], "negative is invalid");
});

suite.test("@counter-style / fallback", "follows the chain and stops a loop", (runner) => {
    const rule = "system: cyclic; symbols: z; range: 1 1; fallback: t";
    assert.deepEqual(styles.written(runner, rule, [3], "@counter-style t { system: cyclic; symbols: t; range: 1 1; "
        + "fallback: upper-alpha }"), ["C"]);
    assert.deepEqual(styles.written(runner, rule, [3], "@counter-style t { system: cyclic; symbols: t; range: 1 1; "
        + "fallback: s }"), ["3"]);
    assert.deepEqual(styles.written(runner, "system: cyclic; symbols: z; range: 1 1", [-5]), ["-5"], "initial is decimal");
    assert.deepEqual(styles.written(runner, "system: additive; additive-symbols: 3 a, 2 b", [4]), ["4"],
        "a remainder is not representable");
});

suite.test("@counter-style", "names styles and replaces them whole", (runner) => {
    assert.deepEqual(styles.named(runner, "nothing", [3]), ["3"], "unknown is decimal");
    assert.deepEqual(styles.named(runner, "foo", [3], "@counter-style Foo { system: cyclic; symbols: z }"), ["3"],
        "case sensitive");
    assert.deepEqual(styles.named(runner, "LOWER-ALPHA", [3]), ["c"], "predefined names are lowercased");
    assert.deepEqual(styles.named(runner, "lower-alpha", [3], "@counter-style lower-alpha { system: cyclic; symbols: z }"),
        ["z"], "a predefined style can be replaced");
    assert.deepEqual(styles.named(runner, "decimal", [3], "@counter-style decimal { system: cyclic; symbols: z }"),
        ["3"], "decimal cannot be named");
    assert.deepEqual(styles.named(runner, "disc", [3], "@counter-style disc { system: cyclic; symbols: z }"),
        ["\u2022"], "disc cannot be named");
    assert.equal(styles.marker(runner, "system: cyclic; symbols: b",
        "@counter-style s { system: cyclic; symbols: a; suffix: \"]\" }"), "b. x", "the last rule is all");
    assert.deepEqual(styles.written(runner, "system: cyclic; symbols: a; symbols: b; symbols: ; bogus: 1", [1]), ["b"],
        "the last valid descriptor wins");
});

suite.test(["@counter-style / system", "list-style-type"], "defines the predefined styles", (runner) => {
    assert.deepEqual(styles.named(runner, "decimal-leading-zero", [1, 12, 100, -1]), ["01", "12", "100", "-1"]);
    assert.deepEqual(styles.named(runner, "lower-roman", [4, 1999, 4000, 0]), ["iv", "mcmxcix", "4000", "0"]);
    assert.deepEqual(styles.named(runner, "upper-roman", [14, 3999]), ["XIV", "MMMCMXCIX"]);
    assert.deepEqual(styles.named(runner, "lower-latin", [26, 27, 703]), ["z", "aa", "aaa"]);
    assert.deepEqual(styles.named(runner, "upper-latin", [28]), ["AB"]);
    assert.deepEqual(styles.named(runner, "upper-alpha", [2]), ["B"]);
    assert.deepEqual(styles.named(runner, "lower-greek", [1, 18, 24, 25]),
        ["\u03b1", "\u03c3", "\u03c9", "\u03b1\u03b1"]);
});

suite.test(["@counter-style / system", "list-style-type"], "defines the numeric styles of every script (§6.1)", (runner) => {
    const scripts = {
        "arabic-indic": 0x660, bengali: 0x9e6, cambodian: 0x17e0, khmer: 0x17e0, devanagari: 0x966, gujarati: 0xae6, gurmukhi: 0xa66,
        kannada: 0xce6, lao: 0xed0, malayalam: 0xd66, mongolian: 0x1810, myanmar: 0x1040, oriya: 0xb66, persian: 0x6f0, tamil: 0xbe6,
        telugu: 0xc66, thai: 0xe50, tibetan: 0xf20
    };
    for (const [style, zero] of Object.entries(scripts)) {
        const expected = ["1234567890".replace(/\d/g, (digit) => String.fromCodePoint(zero + Number(digit)))];
        assert.deepEqual(styles.coded(runner, style, [1234567890], expected), expected, style);
    }
});

suite.test(["@counter-style / system", "@counter-style / range", "list-style-type"],
    "defines the Armenian, Georgian and Hebrew styles with their ranges (§6.1)", (runner) => {
        const check = (style, values, expected) => assert.deepEqual(styles.coded(runner, style, values, expected), expected, style);
        for (const style of ["armenian", "upper-armenian"]) {
            check(style, [1, 9999, 10000, 0], ["\u0531", "\u0554\u054B\u0542\u0539", "10000", "0"]);
        }
        check("lower-armenian", [1, 9999, 10000], ["\u0561", "\u0584\u057B\u0572\u0569", "10000"]);
        check("georgian", [1, 19999, 20000], ["\u10D0", "\u10F5\u10F0\u10E8\u10DF\u10D7", "20000"]);
        // Hebrew letters run right to left, so the page shows each representation reversed.
        const visual = ["\u05D0", "\u05D8\u05D5", "\u05D8\u05D6", "\u05D4\u05F3", "\u05D9\u05F3\u05EA\u05EA\u05E7\u05E6\u05D8"]
            .map((text) => [...text].reverse().join(""));
        check("hebrew", [1, 15, 16, 5000, 10999, 11000], [...visual, "11000"]);
    });

suite.test(["@counter-style / system", "@counter-style / suffix", "list-style-type"],
    "defines the kana and cjk styles (§6.1, §6.2, §6.4)", (runner) => {
        const check = (style, values, expected) => assert.deepEqual(styles.coded(runner, style, values, expected), expected, style);
        check("cjk-decimal", [1234567890, -1], ["\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u4E03\u516B\u4E5D\u3007", "-1"]);
        check("hiragana", [1, 48, 49, 0], ["\u3042", "\u3093", "\u3042\u3042", "0"]);
        check("hiragana-iroha", [1, 47, 48], ["\u3044", "\u3059", "\u3044\u3044"]);
        check("katakana", [1, 48, 49], ["\u30A2", "\u30F3", "\u30A2\u30A2"]);
        check("katakana-iroha", [1, 47, 48], ["\u30A4", "\u30B9", "\u30A4\u30A4"]);
        check("cjk-earthly-branch", [1, 12, 13], ["\u5B50", "\u4EA5", "13"]);
        check("cjk-heavenly-stem", [1, 10, 11], ["\u7532", "\u7678", "11"]);
        for (const [style, first] of [["cjk-decimal", "\u4E00"], ["hiragana", "\u3042"], ["hiragana-iroha", "\u3044"],
            ["katakana", "\u30A2"], ["katakana-iroha", "\u30A4"], ["cjk-earthly-branch", "\u5B50"], ["cjk-heavenly-stem", "\u7532"]]) {
            assert.equal(styles.listed(runner, style, 1, first + "\u3001"), first + "\u3001x", style + " suffix");
        }
    });

suite.test(["@counter-style / system", "list-style-type"], "defines the symbolic bullet styles (§6.3)", (runner) => {
    const bullets = "\u2022\u25E6\u25AA\u25B8\u25C2\u25BE\u25B6\u25C0\u25BC\u25BA\u25C4";
    for (const [style, symbol] of [["disc", "\u2022"], ["circle", "\u25E6"], ["square", "\u25AA"]]) {
        assert.deepEqual(styles.coded(runner, style, [1, 5], [bullets]), [symbol, symbol], style);
    }
    assert.equal(styles.listed(runner, "s", 1, bullets, "@counter-style s { system: extends CIRCLE }"), "\u25E6 x",
        "extends the standard definition, whatever the case");
    const open = styles.coded(runner, "disclosure-open", [1], [bullets])[0];
    const closed = styles.coded(runner, "disclosure-closed", [1], [bullets])[0];
    assert.notEqual(open, closed, "open and closed differ");
    assert.notEqual(styles.coded(runner, "disclosure-closed", [1], [bullets], "r { direction: rtl }")[0], closed,
        "closed follows the direction of the text");
});

suite.test(["@counter-style / negative", "@counter-style / suffix", "list-style-type"],
    "defines the longhand East Asian styles (§7.1)", (runner) => {
        const values = [0, 1, 2, 10, 11, 99, 100, 101, 6001];
        const tables = {
            "japanese-informal": "\u3007 \u4E00 \u4E8C \u5341 \u5341\u4E00 \u4E5D\u5341\u4E5D \u767E \u767E\u4E00 \u516D\u5343\u4E00",
            "japanese-formal": "\u96F6 \u58F1 \u5F10 \u58F1\u62FE \u58F1\u62FE\u58F1 \u4E5D\u62FE\u4E5D \u58F1\u767E \u58F1\u767E\u58F1 "
                + "\u516D\u9621\u58F1",
            "korean-hangul-formal": "\uC601 \uC77C \uC774 \uC77C\uC2ED \uC77C\uC2ED\uC77C \uAD6C\uC2ED\uAD6C \uC77C\uBC31 "
                + "\uC77C\uBC31\uC77C \uC721\uCC9C\uC77C",
            "korean-hanja-informal": "\u96F6 \u4E00 \u4E8C \u5341 \u5341\u4E00 \u4E5D\u5341\u4E5D \u767E \u767E\u4E00 \u516D\u5343\u4E00",
            "korean-hanja-formal": "\u96F6 \u58F9 \u8CB3 \u58F9\u62FE \u58F9\u62FE\u58F9 \u4E5D\u62FE\u4E5D \u58F9\u767E "
                + "\u58F9\u767E\u58F9 \u516D\u4EDF\u58F9",
            "simp-chinese-informal": "\u96F6 \u4E00 \u4E8C \u5341 \u5341\u4E00 \u4E5D\u5341\u4E5D \u4E00\u767E "
                + "\u4E00\u767E\u96F6\u4E00 \u516D\u5343\u96F6\u4E00",
            "simp-chinese-formal": "\u96F6 \u58F9 \u8D30 \u58F9\u62FE \u58F9\u62FE\u58F9 \u7396\u62FE\u7396 \u58F9\u4F70 "
                + "\u58F9\u4F70\u96F6\u58F9 \u9646\u4EDF\u96F6\u58F9",
            "trad-chinese-informal": "\u96F6 \u4E00 \u4E8C \u5341 \u5341\u4E00 \u4E5D\u5341\u4E5D \u4E00\u767E "
                + "\u4E00\u767E\u96F6\u4E00 \u516D\u5343\u96F6\u4E00",
            "trad-chinese-formal": "\u96F6 \u58F9 \u8CB3 \u58F9\u62FE \u58F9\u62FE\u58F9 \u7396\u62FE\u7396 \u58F9\u4F70 "
                + "\u58F9\u4F70\u96F6\u58F9 \u9678\u4EDF\u96F6\u58F9"
        };
        for (const [style, row] of Object.entries(tables)) {
            const expected = row.split(" ");
            assert.deepEqual(styles.coded(runner, style, values, expected), expected, style);
        }
        for (const [style, expected] of [["japanese-informal", "\u30DE\u30A4\u30CA\u30B9\u5341\u4E00"],
            ["japanese-formal", "\u30DE\u30A4\u30CA\u30B9\u58F1\u62FE\u58F1"],
            ["korean-hangul-formal", "\uB9C8\uC774\uB108\uC2A4 \uC77C\uC2ED\uC77C"],
            ["korean-hanja-informal", "\uB9C8\uC774\uB108\uC2A4 \u5341\u4E00"],
            ["korean-hanja-formal", "\uB9C8\uC774\uB108\uC2A4 \u58F9\u62FE\u58F9"],
            ["simp-chinese-informal", "\u8D1F\u5341\u4E00"], ["simp-chinese-formal", "\u8D1F\u58F9\u62FE\u58F9"],
            ["trad-chinese-informal", "\u8CA0\u5341\u4E00"], ["trad-chinese-formal", "\u8CA0\u58F9\u62FE\u58F9"]]) {
            assert.deepEqual(styles.coded(runner, style, [-11], [expected]), [expected], style + " negative");
        }
        const zeros = ["\u4E00\u5343", "\u4E00\u5343\u96F6\u4E00", "\u4E00\u5343\u96F6\u4E00\u5341", "\u4E00\u767E\u4E00\u5341",
            "\u4E00\u767E\u4E00\u5341\u4E00", "\u4E5D\u5343\u4E5D\u767E\u4E5D\u5341\u4E5D"];
        assert.deepEqual(styles.coded(runner, "simp-chinese-informal", [1000, 1001, 1010, 110, 111, 9999], zeros), zeros,
            "zeros collapse and only ten to nineteen lose the tens digit");
        const legacy = ["\u4E00\u767E\u96F6\u4E00", "\u8CA0\u4E8C"];
        assert.deepEqual(styles.coded(runner, "cjk-ideographic", [101, -2], legacy), legacy, "cjk-ideographic");
        assert.equal(styles.listed(runner, "japanese-informal", 11, "\u5341\u4E00\u3001"), "\u5341\u4E00\u3001x", "japanese suffix");
        assert.equal(styles.listed(runner, "trad-chinese-formal", 1, "\u58F9\u3001"), "\u58F9\u3001x", "chinese suffix");
        assert.equal(styles.listed(runner, "korean-hangul-formal", 1, "\uC77C"), "\uC77C, x", "korean suffix");
        assert.equal(styles.listed(runner, "s", 11, "\u5341\u4E00", "@counter-style s { system: extends japanese-informal; suffix: \")\" }"),
            "\u5341\u4E00)x", "extends reuses the algorithm");
    });

suite.test(["@counter-style / system", "@counter-style / suffix", "list-style-type"], "defines ethiopic-numeric (§7.2)", (runner) => {
    const values = [1, 11, 100, 101, 2000, 10000, 78010092, 0];
    const expected = ["\u1369", "\u1372\u1369", "\u137B", "\u137B\u1369", "\u1373\u137B", "\u137C",
        "\u1378\u1370\u137B\u1369\u137C\u137A\u136A", "0"];
    assert.deepEqual(styles.coded(runner, "ethiopic-numeric", values, expected), expected);
    assert.equal(styles.listed(runner, "ethiopic-numeric", 2, "\u136A"), "\u136A/ x", "suffix");
    assert.deepEqual(styles.coded(runner, "s", [0], ["0"], "@counter-style s { system: extends ethiopic-numeric }"), ["0"],
        "extending keeps its range");
});

suite.test(["@counter-style", "@counter-style / system", "@counter-style / symbols", "@counter-style / additive-symbols"],
    "builds the examples of the specification (§3)", (runner) => {
        const check = (rule, values, expected) => assert.deepEqual(
            styles.coded(runner, "s", values, expected, "@counter-style s { " + rule + " }"), expected, rule);
        check("system: cyclic; symbols: \u2023; suffix: \" \"", [1, 2], ["\u2023", "\u2023"]);
        check("system: fixed; symbols: \u25F0 \u25F3 \u25F2 \u25F1; suffix: \": \"", [1, 4, 5], ["\u25F0", "\u25F1", "5"]);
        check("system: symbolic; symbols: \"*\" \u2051 \u2020 \u2021", [1, 2, 5, 6], ["*", "\u2051", "**", "\u2051\u2051"]);
        check("system: symbolic; symbols: A B C D E F G H I J K L M N O P Q R S T U V W X Y Z", [27, 28, 53],
            ["AA", "BB", "AAA"]);
        check("system: numeric; symbols: \"0\" \"1\" \"2\"", [1, 3, 4, 6], ["1", "10", "11", "20"]);
        check("system: additive; additive-symbols: 6 \u2685, 5 \u2684, 4 \u2683, 3 \u2682, 2 \u2681, 1 \u2680", [3, 11, 13],
            ["\u2682", "\u2685\u2684", "\u2685\u2685\u2680"]);
        // Without two spaces the space ends the escape and both characters belong to one identifier.
        check("system: cyclic; symbols: \\660 \\661", [2], ["\u0660\u0661"]);
        check("system: cyclic; symbols: \\660  \\661", [2], ["\u0661"]);
        assert.deepEqual(styles.written(runner, DIGITS + " pad: 3 \"0\"", [1, 20, 300, 4000, -5]),
            ["001", "020", "300", "4000", "-05"], "pad example");
        assert.equal(styles.marker(runner, "system: extends decimal; suffix: \") \""), "1) x", "extends example");
    });

suite.test(["@counter-style / symbols", "list-style"], "draws image symbols as inline replaced elements of 1em (§3.8, §4)", (runner) => {
    const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"100%\" height=\"100%\" fill=\"#00ff00\"/></svg>";
    const page = (rules, style, value) => runner.render({
        xml: "<r><p/></r>", files: { "s.svg": svg, "p.png": new PngWriter().solid(10, 10, [0, 0, 255]) },
        css: rules + " p { display: block; counter-reset: c " + value + " } p::before { content: counter(c, " + style + ") }"
    }).page();
    const rule = "@counter-style s { system: alphabetic; symbols: url(s.svg) t }";
    Expect.box(page(rule, "s", 1).box("#00ff00"), { width: 20, height: 20 }, "default size");
    const mixed = page(rule, "s", 4);
    assert.deepEqual(mixed.strings(), ["t"], "identifiers are text");
    assert.equal(mixed.boxes("#00ff00").length, 1, "mixed with an image");
    assert.equal(page(rule, "s", 3).boxes("#00ff00").length, 2, "images are concatenated");
    assert.equal(page("", "symbols(cyclic url(s.svg))", 2).boxes("#00ff00").length, 1, "in symbols()");
    assert.equal(page("@counter-style s { system: cyclic; symbols: url(p.png) }", "s", 1).images().length, 1, "raster image");
});

suite.test(["list-style-type", "list-style"], "lays out the symbols() examples (§4)", (runner) => {
    const symbols = "\"*\" \"\\2020\" \"\\2021\" \"\\A7\"";
    const characters = "\u2020\u2021\u00A7";
    for (const [value, plain, cyclic] of [[4, "\u00A7", "\u00A7"], [5, "**", "*"], [6, "\u2020\u2020", "\u2020"]]) {
        assert.equal(styles.listed(runner, "symbols(" + symbols + ")", value, characters), plain + " x", "symbolic " + value);
        assert.equal(styles.listed(runner, "symbols(cyclic " + symbols + ")", value, characters), cyclic + " x", "cyclic " + value);
    }
});

suite.test(["@counter-style", "@counter-style / fallback", "@counter-style / range", "@counter-style / system"],
    "uses the descriptors of each style along the fallbacks and extensions (§2, §3)", (runner) => {
        const odd = "@counter-style t { system: cyclic; symbols: t; range: 2 2; fallback: s }";
        assert.deepEqual(styles.written(runner, "system: cyclic; symbols: z; range: 1 1; fallback: t", [1, 2], odd), ["z", "t"],
            "a circular fallback graph without a loop for the value");
        assert.deepEqual(styles.written(runner, "system: cyclic; symbols: z; range: 1 1; fallback: t; pad: 4 \"_\"", [2],
            "@counter-style t { system: numeric; symbols: \"0\" \"1\"; pad: 3 \"0\"; negative: \"~\" }"), ["010"],
        "the fallback style pads with its own descriptor");
        assert.deepEqual(styles.written(runner, "system: cyclic; symbols: z; range: -32768 32767", [-32768, 32767]), ["z", "z"],
            "two byte bounds");
        assert.deepEqual(styles.written(runner, "system: extends lower-alpha", [0, -1]), ["0", "-1"],
            "automatic range of the extended system");
        assert.deepEqual(styles.written(runner, "system: extends lower-alpha; range: infinite infinite", [-2]), ["-b"],
            "extending an alphabetic style uses the sign");
        for (const name of ["none", "initial", "inherit", "unset"]) {
            assert.equal(styles.item(runner, "@counter-style " + name + " { system: cyclic; symbols: z }", "list-style: none inside"),
                "x", name + " cannot name a style");
        }
        assert.equal(styles.item(runner, "", "list-style: unknown inside; counter-reset: list-item 2"), "3. x",
            "an unknown name acts as decimal");
    });

suite.test(["@counter-style / system", "@counter-style / symbols"], "writes representations of at least 60 code points (§2)", (runner) => {
    assert.deepEqual(styles.written(runner, "system: symbolic; symbols: a", [60]), ["a".repeat(60)]);
});

suite.test("@counter-style", "lowercases predefined names and ignores speech descriptors (§3)", (runner) => {
    assert.deepEqual(styles.named(runner, "lower-alpha", [3], "@counter-style LOWER-ALPHA { system: cyclic; symbols: z }"), ["z"],
        "in the rule");
    assert.equal(styles.item(runner, "", "list-style: UPPER-ROMAN inside; counter-reset: list-item 3"), "IV. x", "in list-style");
    for (const value of ["auto", "bullets", "numbers", "words", "spell-out", "lower-latin"]) {
        assert.deepEqual(styles.written(runner, "system: alphabetic; symbols: A B; speak-as: " + value, [3]), ["AA"], value);
    }
});

suite.test(["@counter-style / prefix", "@counter-style / suffix"], "take identifiers and images (§3.3, §3.4)", (runner) => {
    assert.equal(styles.marker(runner, DIGITS + " prefix: p; suffix: q"), "p1qx", "identifiers");
    const page = runner.render({
        xml: "<r><p>x</p></r>", files: { "s.png": new PngWriter().solid(10, 10, [0, 0, 255]) },
        css: "@counter-style s { " + DIGITS + " prefix: url(s.png); suffix: url(s.png) } p { display: list-item; list-style: s inside }"
    }).page();
    assert.equal(page.images().length, 2, "images");
});

suite.test(["@counter-style / range", "@counter-style / fallback"], "leaves the longhand East Asian styles beyond 9999 (§7.1)", (runner) => {
    const many = ["\u4E00\u3007\u3007\u3007\u3007", "-10000"];
    for (const style of ["japanese-informal", "korean-hangul-formal", "simp-chinese-informal", "trad-chinese-formal"]) {
        assert.deepEqual(styles.coded(runner, style, [10000, -10000], many), many, style);
    }
    assert.deepEqual(styles.coded(runner, "s", [10000], [many[0]], "@counter-style s { system: extends japanese-informal }"),
        [many[0]], "extending keeps the range and the fallback");
});

suite.test(["list-style-type", "list-style"], "takes an anonymous style from symbols()", (runner) => {
    const marker = (value, start = 1) => styles.item(runner, "",
        "list-style: " + value + " inside; counter-reset: list-item " + (start - 1));
    assert.equal(marker("symbols(\"*\" \"+\")", 3), "** x", "symbolic is the default");
    assert.equal(marker("symbols(cyclic \"*\" \"+\")", 3), "* x");
    assert.equal(marker("symbols(numeric \"0\" \"1\")", 5), "101 x");
    assert.equal(marker("symbols(alphabetic \"A\" \"B\")", 3), "AA x");
    assert.equal(marker("symbols(fixed \"p\" \"q\")", 2), "q x", "fixed starts at 1");
    assert.equal(marker("symbols(fixed \"p\" \"q\")", 3), "3 x", "decimal fallback, own suffix");
    for (const value of ["symbols(numeric \"0\")", "symbols(alphabetic \"A\")", "symbols(a b)",
        "symbols(additive \"a\")", "symbols()"]) {
        assert.equal(styles.item(runner, "", "list-style: upper-alpha inside; list-style: " + value + " inside"),
            "A. x", value);
    }
    assert.deepEqual(styles.named(runner, "symbols(\"*\")", [3]), ["***"], "in counter()");
});
