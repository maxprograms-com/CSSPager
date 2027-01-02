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
import { Expect } from "../support/Expect.mjs";
import { GlyphFont, KernFont } from "../support/FontVariants.mjs";
import { CaseRunner, SpecSuite } from "../support/SpecSuite.mjs";

class Paragraph {
    page(runner, content, css, extra = "", language = "en") {
        return runner.render({
            xml: "<r xml:lang=\"" + language + "\"><p>" + content + "</p></r>", css: "p { display: block; margin: 0; " + css + " } " + extra
        }).page();
    }

    lines(runner, content, css, extra, language) {
        return this.page(runner, content, css, extra, language).strings();
    }

    first(runner, content, css, extra, language) {
        return this.page(runner, content, css, extra, language).lines()[0];
    }

    japanese(runner, content, css, language = "ja", extra = "") {
        return runner.render({
            xml: "<r xml:lang=\"" + language + "\"><p>" + content + "</p></r>", css: (folder) => "@font-face { font-family: Japanese; src: url("
                + CaseRunner.fontUrl(folder, "NotoSansCJKjp-Regular.otf") + ") } p { display: block; margin: 0; font-family: Japanese; " + css
                + " } " + extra
        }).page();
    }

    own(runner, font, content, css, extra = "") {
        return runner.render({
            xml: "<r><p>" + content + "</p></r>", files: { "own.ttf": font.build() },
            css: "@font-face { font-family: Own; src: url(own.ttf) } p { display: block; margin: 0; font-family: Own, Mono; font-size: 100px;"
                + " line-height: 100px; " + css + " } " + extra
        }).page();
    }

    glyphs(page, character) {
        return page.of("glyph").filter((glyph) => glyph.text === character).sort((a, b) => a.x - b.x);
    }

    between(page, first, second) {
        return page.find(second).x - page.find(first).x;
    }

    breaks(line) {
        return line.replace(/\u2010/g, "-");
    }
}

const suite = new SpecSuite("css-text-4");
const text = new Paragraph();
const SHY = "\u00AD";

suite.test("text-transform", "changes case and width without changing the document", (runner) => {
    const at = (value, content = "hELLo wORLD", language = "en") => text.lines(runner, content, "text-transform: " + value, "", language)[0];
    assert.equal(at("none"), "hELLo wORLD", "none");
    assert.equal(at("uppercase"), "HELLO WORLD", "uppercase");
    assert.equal(at("lowercase"), "hello world", "lowercase");
    assert.equal(at("capitalize"), "HELLo WORLD", "capitalize");
    assert.equal(at("uppercase", "\u00DF"), "SS", "full case mapping");
    assert.equal(at("uppercase", "i", "tr"), "\u0130", "Turkish dotted i");
    assert.equal(at("full-width", "a1"), "\uFF41\uFF11", "full-width");
    assert.equal(at("uppercase; text-transform: shout", "a"), "A", "invalid value");
});

suite.test("text-align", "aligns the lines", (runner) => {
    const at = (value) => text.first(runner, "abcd", "width: 200px; text-align: " + value).x;
    for (const [value, x] of [["left", 0], ["start", 0], ["right", 152], ["end", 152], ["center", 76], ["justify", 0]]) {
        Expect.near(at(value), x, value);
    }
    Expect.near(text.first(runner, "abcd", "width: 200px; direction: rtl; text-align: start").end, 200, "start of right to left");
    const all = text.page(runner, "aa bb ccc", "width: 100px; text-align: justify-all; text-justify: inter-word").lines();
    Expect.near(all[0].end, 100, "justify-all first line");
    // A line that cannot stretch is centred when text-align-last is justify.
    Expect.near(all[1].x, 32, "a lone word cannot stretch");
});

suite.test("text-align", "start-aligns overflow and lines before a forced break, and takes one character only", (runner) => {
    Expect.near(text.first(runner, "abcdefgh", "width: 48px; text-align: right").x, 0, "overflowing content");
    Expect.near(text.page(runner, "aa bb\ncc dd ee ff", "width: 100px; text-align: justify; white-space: pre-line").lines()[0].end, 60,
        "line before a forced break");
    Expect.near(text.first(runner, "abcd", "width: 200px; text-align: \"ab\"").x, 0, "two characters are invalid");
    Expect.near(text.first(runner, "1.5", "width: 200px; text-align: \".\"").end, 200, "right is the default beside a string");
});

suite.test("overflow-wrap", "word-wrap is its legacy name", (runner) => {
    assert.deepEqual(text.lines(runner, "abcdefgh", "width: 48px; word-wrap: anywhere"), ["abcd", "efgh"]);
});

suite.test("white-space", "keeps the forced breaks of line separators whatever its value", (runner) => {
    assert.deepEqual(text.lines(runner, "aa\u2028bb", "white-space: nowrap"), ["aa", "bb"]);
});

suite.test("text-align", "justify stretches all lines but the last", (runner) => {
    const lines = text.page(runner, "aa bb cc dd", "width: 100px; text-align: justify").lines();
    Expect.near(lines[0].end, 100, "first line");
    Expect.near(lines[1].end, 24, "last line");
});

suite.test(["text-align-last", "text-align"], "the shorthand resets the last line and match-parent applies to it", (runner) => {
    const last = (css, extra) => text.page(runner, "<b>aa bb cc dd</b>", "width: 100px; " + css, extra).lines()[1];
    Expect.near(last("text-align-last: right; text-align: left").x, 0, "reset to auto");
    Expect.near(last("text-align: left; text-align-last: right").end, 100, "set after");
    Expect.near(last("direction: rtl; text-align-last: start", "b { display: block; direction: ltr; text-align-last: match-parent }").end, 100,
        "match-parent");
});

suite.test("text-justify", "distribute is inter-character, ruby leaves word separators alone and spacing adds up", (runner) => {
    const line = (css) => text.page(runner, "aa bb cc dd", "width: 100px; text-align: justify; " + css).lines()[0];
    const gap = (css) => line(css).glyphs.filter((glyph) => glyph.text.trim() !== "")[1].x - line(css).glyphs[0].x;
    Expect.near(gap("text-justify: distribute"), gap("text-justify: inter-character"), "distribute");
    Expect.near(gap("text-justify: auto no-compress"), gap("text-justify: auto"), "no-compress changes nothing on Latin text");
    const separator = (value) => {
        const glyphs = line("text-justify: " + value).glyphs.filter((glyph) => glyph.text.trim() !== "");
        return glyphs[2].x - glyphs[1].x;
    };
    assert.ok(separator("ruby") < separator("inter-word"), "no opportunity at the word separator");
    Expect.near(line("text-justify: inter-word; word-spacing: 1px").end, 100, "added to word-spacing");
});

suite.test("text-transform", "takes full-size-kana, math-auto and combinations with full-width", (runner) => {
    assert.equal(text.japanese(runner, "\u3041\u30A1", "text-transform: full-size-kana").strings()[0], "\u3042\u30A2", "full-size-kana");
    assert.equal(text.lines(runner, "ab", "text-transform: uppercase full-width")[0], "\uFF21\uFF22", "combined");
    assert.equal(text.lines(runner, "(ab) cd", "text-transform: capitalize")[0], "(Ab) Cd", "first letter unit of each word");
    const math = text.lines(runner, "x", "text-transform: math-auto")[0];
    assert.equal(math, "\u{1D465}", "math-auto italicises a single letter");
});

suite.test("text-align", "match-parent takes the parent's direction", (runner) => {
    const page = text.page(runner, "<b>abcd</b>", "width: 200px; direction: rtl; text-align: start",
        "b { display: block; direction: ltr; text-align: match-parent }");
    Expect.near(page.find("abcd").end, 200, "start of a right to left parent");
});

suite.test("text-align", "a string aligns the cells of a column on that character", (runner) => {
    const page = runner.render({
        xml: "<r><t><w><c>1.5</c></w><w><c>100.25</c></w></t></r>",
        css: "t { display: table; width: 200px; border-spacing: 0 } w { display: table-row } c { display: table-cell; padding: 0; text-align: \".\" center }"
    }).page();
    const points = page.lines().map((line) => line.glyphs.find((glyph) => glyph.text === ".").x);
    Expect.near(points[0], points[1], "the points line up");
});

suite.test("text-align-all", "aligns every line but the last", (runner) => {
    const lines = text.page(runner, "aa bb cc dd", "width: 100px; text-align-all: right").lines();
    Expect.near(lines[0].end, 100, "first line");
    Expect.near(lines[1].x, 0, "last line keeps start");
});

suite.test("text-align-last", "aligns the last line", (runner) => {
    const at = (value) => text.page(runner, "aa bb cc dd", "width: 100px; text-align-last: " + value).lines()[1];
    Expect.near(at("right").end, 100, "right");
    Expect.near(at("center").x, 38, "center");
    Expect.near(at("justify").end, 100, "justify");
    Expect.near(at("auto").x, 0, "auto");
});

suite.test("text-group-align", "moves the lines as a group", (runner) => {
    const lines = text.page(runner, "aaaa bb", "width: 60px; text-group-align: center").lines();
    Expect.near(lines[0].x, 6, "widest line is centred");
    Expect.near(lines[1].x, 6, "the group keeps its alignment");
});

suite.test("text-group-align", "takes start, end, left, right and none", (runner) => {
    const starts = (css) => text.page(runner, "aaaa bb", "width: 60px; " + css).lines().map((line) => Math.round(line.x));
    assert.deepEqual(starts("text-group-align: none; text-align: right"), [12, 36], "none aligns each line");
    assert.deepEqual(starts("text-group-align: end"), [12, 12], "end");
    assert.deepEqual(starts("text-group-align: right"), [12, 12], "right");
    assert.deepEqual(starts("text-group-align: start; text-align: right"), [0, 0], "start pads the end side");
    assert.deepEqual(starts("text-group-align: left; direction: rtl"), [0, 0], "left");
});

suite.test("word-spacing", "takes percentages of the font size and only counts word separators", (runner) => {
    const width = (content, value) => text.page(runner, content, "word-spacing: " + value).lines()[0].end;
    Expect.near(width("a b", "50%"), 46, "percentage");
    Expect.near(width("a\u00A0b", "10px"), 46, "no-break space");
    Expect.near(width("a\u200Bb", "10px"), 24, "zero width space");
});

suite.test("letter-spacing", "averages between boxes, ignores format characters and takes percentages", (runner) => {
    const page = text.page(runner, "aa<b>bb</b>cc", "letter-spacing: 20px", "b { letter-spacing: 40px }");
    const glyphs = page.lines()[0].glyphs;
    Expect.near(glyphs[2].x - glyphs[1].x, 42, "boundary takes the average");
    Expect.near(glyphs[3].x - glyphs[2].x, 52, "inside the box");
    Expect.near(text.first(runner, "a\u200Bb", "letter-spacing: 5px").end, 29, "zero width space");
    Expect.near(text.first(runner, "abcd", "letter-spacing: 50%").end, 78, "percentage");
});

suite.test("text-justify", "chooses where justification adds space", (runner) => {
    const at = (value) => text.page(runner, "aa bb cc dd", "width: 100px; text-align: justify; text-justify: " + value).lines()[0];
    const gap = (line) => line.glyphs.filter((glyph) => glyph.text.trim() !== "")[1].x - line.glyphs[0].x;
    Expect.near(gap(at("inter-word")), 12, "inter-word keeps letters together");
    Expect.near(at("inter-word").end, 100, "inter-word fills");
    assert.ok(gap(at("inter-character")) > 13, "inter-character spreads letters");
    Expect.near(at("none").end, 96, "none does not stretch");
});

suite.test("text-indent", "indents the first line", (runner) => {
    const lines = (value) => text.page(runner, "aa bb cc", "width: 100px; text-indent: " + value).lines();
    Expect.near(lines("20px")[0].x, 20, "first line");
    Expect.near(lines("20px")[1].x, 0, "second line");
    Expect.near(lines("10%")[0].x, 10, "percentage");
    Expect.near(lines("-10px")[0].x, -10, "negative");
    Expect.near(lines("20px hanging")[0].x, 0, "hanging first");
    Expect.near(lines("20px hanging")[1].x, 20, "hanging second");
    const forced = text.page(runner, "aa<br/>bb", "text-indent: 20px each-line", "br::before { content: \"\\A\"; white-space: pre }").lines();
    Expect.near(forced[1].x, 20, "each-line");
});

suite.test("text-spacing", "sets the omitted longhand to its initial value", (runner) => {
    const measure = (css) => {
        const page = text.japanese(runner, "\u3002\u300D\u65E5A", css);
        return [page.find("\u65E5").x, page.find("A").x - page.find("\u65E5").x].map((value) => Math.round(value * 10) / 10);
    };
    const reset = "text-spacing-trim: space-all; text-autospace: no-autospace; text-spacing: ";
    const normal = measure("text-spacing: normal");
    assert.deepEqual(measure(reset + "normal"), normal, "normal resets both");
    assert.deepEqual(measure(reset + "no-autospace"), [normal[0], 20], "autospace alone resets the trimming");
    assert.deepEqual(measure(reset + "space-all"), [40, 22.5], "trimming alone resets the autospace");
    assert.deepEqual(measure("text-spacing: space-all no-autospace"), [40, 20], "both");
});

suite.test("text-indent", "indents only the first formatted line, inherits into inline-blocks and is zero for intrinsic sizes", (runner) => {
    const split = text.page(runner, "aa<b>bb</b>cc", "text-indent: 20px", "b { display: block }").lines();
    assert.deepEqual(split.map((line) => Math.round(line.x)), [20, 20, 0], "later anonymous blocks are not indented");
    const atomic = text.page(runner, "<b>aa</b>", "text-indent: 20px", "b { display: inline-block }");
    Expect.near(atomic.find("aa").x, 40, "inherited by the inline-block");
    const intrinsic = text.page(runner, "aaaa", "width: max-content; text-indent: 50%; background: red");
    Expect.near(intrinsic.box("#ff0000").width, 48, "percentage counts as zero");
    Expect.near(text.first(runner, "aa", "width: 100px; text-indent: 20px hanging each-line").x, 0, "both keywords");
});

suite.test("hanging-punctuation", "hangs the last mark, only forces what force-end says and stops at padding", (runner) => {
    const at = (content, css, extra) => text.page(runner, content, "width: 100px; " + css, extra).lines()[0];
    Expect.near(at("ab\u201D", "text-align: right; hanging-punctuation: last").end, 112, "last");
    Expect.near(at("ab\u201D", "text-align: right; hanging-punctuation: none").end, 100, "none");
    Expect.near(at("ab.", "text-align: right; hanging-punctuation: force-end").end, 112, "force-end hangs though it fits");
    Expect.near(at("ab.", "text-align: right; hanging-punctuation: allow-end").end, 100, "allow-end does not");
    Expect.near(at("<b>ab.</b>", "text-align: right; hanging-punctuation: force-end", "b { padding-right: 4px }").end, 96, "padding");
    const both = at("\u201Cab\u201D", "hanging-punctuation: first last");
    Expect.near(both.x, -12, "first and last together");
});

suite.test("letter-spacing", "adds space between characters", (runner) => {
    const width = (value) => text.page(runner, "abcd", "letter-spacing: " + value).find("abcd").width;
    Expect.near(width("normal"), 48, "normal");
    Expect.near(width("5px"), 63, "length");
    Expect.near(width("-2px"), 42, "negative");
    Expect.near(text.first(runner, "abcd", "width: 200px; letter-spacing: 5px; text-align: right").end, 200, "none added at the line end");
});

suite.test("word-spacing", "adds space between words", (runner) => {
    const width = (value) => text.page(runner, "a b", "word-spacing: " + value).find("a b").width;
    Expect.near(width("normal"), 36, "normal");
    Expect.near(width("10px"), 46, "length");
    Expect.near(width("-4px"), 32, "negative");
});

suite.test("white-space", "collapses, preserves and wraps as its value says", (runner) => {
    const at = (value) => text.lines(runner, "aa   bb\ncc", "width: 60px; white-space: " + value);
    assert.deepEqual(at("normal"), ["aa bb", "cc"], "normal");
    assert.deepEqual(at("nowrap"), ["aa bb cc"], "nowrap");
    const pre = text.page(runner, "aa   bb\ncc", "width: 60px; white-space: pre").lines();
    Expect.near(pre.length, 2, "pre keeps the newline", 0);
    Expect.near(pre[0].end - pre[0].x, 84, "pre keeps the spaces");
    assert.deepEqual(at("pre-line"), ["aa bb", "cc"], "pre-line");
    Expect.near(at("pre-wrap").length, 3, "pre-wrap wraps and keeps breaks", 0);
});

suite.test("white-space-collapse", "chooses what white space is kept", (runner) => {
    const lines = (value) => text.page(runner, "a   b\nc", "white-space-collapse: " + value).lines().map((line) => [line.text.replace(/ +/g, " "),
        Math.round(line.end - line.x)]);
    assert.deepEqual(lines("collapse"), [["a b c", 60]], "collapse");
    assert.deepEqual(lines("preserve"), [["a b", 60], ["c", 12]], "preserve");
    assert.deepEqual(lines("preserve-breaks"), [["a b", 36], ["c", 12]], "preserve-breaks");
    assert.deepEqual(lines("preserve-spaces"), [["a b c", 84]], "preserve-spaces");
});

suite.test("white-space-trim", "removes white space around an element", (runner) => {
    const width = (value) => text.page(runner, "a <b> x </b> c", "", "b { white-space-trim: " + value + " }").lines()[0].end;
    Expect.near(width("none"), 60, "none");
    Expect.near(width("discard-before"), 48, "before");
    Expect.near(width("discard-after"), 48, "after");
    Expect.near(width("discard-before discard-after"), 36, "both");
});

suite.test(["text-wrap", "text-wrap-mode"], "allow or forbid soft wraps", (runner) => {
    for (const property of ["text-wrap", "text-wrap-mode"]) {
        assert.deepEqual(text.lines(runner, "aa bb", "width: 30px; " + property + ": wrap"), ["aa", "bb"], property + " wrap");
        assert.deepEqual(text.lines(runner, "aa bb", "width: 30px; " + property + ": nowrap"), ["aa bb"], property + " nowrap");
    }
});

suite.test("text-wrap-style", "chooses the line breaking strategy", (runner) => {
    const at = (value) => text.lines(runner, "aaaa bbbb cccc dd", "width: 168px; text-wrap-style: " + value);
    assert.deepEqual(at("auto"), ["aaaa bbbb cccc", "dd"], "auto");
    assert.deepEqual(at("stable"), ["aaaa bbbb cccc", "dd"], "stable");
    assert.deepEqual(at("balance"), ["aaaa bbbb", "cccc dd"], "balance evens the lines");
    assert.equal(at("pretty").length, 2, "pretty keeps the line count");
});

suite.test("wrap-before", "controls breaking before an element", (runner) => {
    const at = (value) => text.lines(runner, "aa bb <b>cc</b>", "width: 100px", "b { wrap-before: " + value + " }");
    assert.deepEqual(at("auto"), ["aa bb cc"], "auto");
    assert.deepEqual(at("line"), ["aa bb", "cc"], "line forces a break");
    assert.deepEqual(text.lines(runner, "aa <b>bb</b>", "width: 40px", "b { wrap-before: avoid }"), ["aa bb"], "avoid leaves no other break");
});

suite.test("wrap-after", "controls breaking after an element", (runner) => {
    const at = (value) => text.lines(runner, "<b>aa</b> bb cc", "width: 100px", "b { wrap-after: " + value + " }");
    assert.deepEqual(at("auto"), ["aa bb cc"], "auto");
    assert.deepEqual(at("line"), ["aa", "bb cc"], "line");
});

suite.test(["wrap-before", "wrap-after"], "avoid, avoid-line and avoid-flex suppress only their own kind of break", (runner) => {
    const after = (value) => text.lines(runner, "xx <b>aa</b> bb", "width: 60px", "b { wrap-after: " + value + " }");
    assert.deepEqual(after("auto"), ["xx aa", "bb"], "auto");
    assert.deepEqual(after("avoid"), ["xx", "aa bb"], "avoid");
    assert.deepEqual(after("avoid-line"), ["xx", "aa bb"], "avoid-line");
    assert.deepEqual(after("avoid-flex"), ["xx aa", "bb"], "avoid-flex leaves line breaks alone");
    assert.deepEqual(after("flex"), ["xx aa", "bb"], "flex forces no line break");
    const before = text.lines(runner, "aa bb <b>cc</b>", "width: 70px", "b { wrap-before: avoid-line }");
    assert.deepEqual(before, ["aa", "bb cc"], "avoid-line before");
});

suite.test(["wrap-before", "wrap-after"], "flex forces a new flex line", (runner) => {
    for (const [property, selector] of [["wrap-before", "b"], ["wrap-after", "a"]]) {
        const page = runner.render({
            xml: "<r><f><a>aa</a><b>bb</b></f></r>",
            css: "f { display: flex; flex-wrap: wrap } a, b { display: block } " + selector + " { " + property + ": flex }"
        }).page();
        Expect.near(page.find("bb").x, 0, property);
        Expect.near(page.find("bb").y - page.find("aa").y, 20, property + " line");
    }
});

suite.test("wrap-inside", "breaks an outer box before an inner one and only when nothing else can", (runner) => {
    const css = "b, i { wrap-inside: avoid }";
    assert.deepEqual(text.lines(runner, "<b>aa <i>bb cc</i></b>", "width: 60px", css), ["aa", "bb cc"], "outer box first");
    assert.deepEqual(text.lines(runner, "<b>bb cc</b>", "width: 40px", css), ["bb", "cc"], "no other break");
});

suite.test(["text-wrap-style", "text-wrap"], "avoid-short-last-line and balance work from the shorthand and by forced line groups", (runner) => {
    const at = (css, content = "aaaa bbbb cccc dd") => text.lines(runner, content, "width: 168px; " + css);
    const short = at("text-wrap-style: avoid-short-last-line");
    assert.equal(short.length, 2, "same line count");
    assert.notEqual(short[1], "dd", "no short last line");
    assert.deepEqual(at("text-wrap: balance"), ["aaaa bbbb", "cccc dd"], "shorthand");
    assert.deepEqual(at("text-wrap: wrap balance"), ["aaaa bbbb", "cccc dd"], "both longhands");
    assert.deepEqual(at("white-space-collapse: preserve-breaks; text-wrap-style: balance", "aaaa bbbb cccc dd\naaaa bbbb cccc dd"),
        ["aaaa bbbb", "cccc dd", "aaaa bbbb", "cccc dd"], "each group by itself");
});

suite.test("wrap-inside", "avoids breaking inside an element", (runner) => {
    const at = (value) => text.lines(runner, "aa <b>bb cc</b>", "width: 70px", "b { wrap-inside: " + value + " }");
    assert.deepEqual(at("auto"), ["aa bb", "cc"], "auto");
    assert.deepEqual(at("avoid"), ["aa", "bb cc"], "avoid");
});

suite.test("overflow-wrap", "breaks an unbreakable word only when allowed", (runner) => {
    const at = (value) => text.lines(runner, "abcdefgh", "width: 48px; overflow-wrap: " + value);
    assert.deepEqual(at("normal"), ["abcdefgh"], "normal");
    assert.deepEqual(at("break-word"), ["abcd", "efgh"], "break-word");
    assert.deepEqual(at("anywhere"), ["abcd", "efgh"], "anywhere");
});

suite.test("word-break", "chooses the break opportunities inside words", (runner) => {
    assert.deepEqual(text.lines(runner, "aa bbbbbb", "width: 72px; word-break: normal"), ["aa", "bbbbbb"], "normal");
    assert.deepEqual(text.lines(runner, "aa bbbbbb", "width: 72px; word-break: break-all"), ["aa bbb", "bbb"], "break-all");
    const japanese = (value) => text.japanese(runner, "\u65E5\u672C\u8A9E \u65E5\u672C\u8A9E", "width: 100px; word-break: " + value).strings();
    assert.equal(japanese("normal")[0].replace(/ /g, "").length, 4, "ideographs break");
    assert.deepEqual(japanese("keep-all"), ["\u65E5\u672C\u8A9E", "\u65E5\u672C\u8A9E"], "keep-all breaks at the space only");
});

suite.test("word-break", "break-word, manual and auto-phrase keep their relation to normal", (runner) => {
    assert.deepEqual(text.lines(runner, "aa bbbbbb", "width: 48px; word-break: break-word"), ["aa", "bbbb", "bb"], "break-word");
    assert.deepEqual(text.lines(runner, "abcdefgh", "width: 48px; overflow-wrap: normal; word-break: break-word"), ["abcd", "efgh"],
        "whatever overflow-wrap says");
    assert.deepEqual(text.lines(runner, "aa bbbbbb", "width: 72px; word-break: manual"), ["aa", "bbbbbb"], "manual");
    assert.deepEqual(text.lines(runner, "aa bbbbbb", "width: 72px; word-break: auto-phrase"), ["aa", "bbbbbb"], "auto-phrase");
    const word = "extra" + SHY + "ordinary";
    assert.deepEqual(text.lines(runner, word, "width: 100px; word-break: auto-phrase"), ["extraordinary"], "auto-phrase does not hyphenate");
});

suite.test("word-break", "keep-all leaves the opportunities of a zero width space", (runner) => {
    const lines = text.japanese(runner, "\u7A93\u304E\u308F\u306E\u200B\u30C8\u30C3\u30C8\u3061\u3083\u3093", "width: 140px; word-break: keep-all").strings();
    assert.deepEqual(lines.map((line) => line.replace(/\u200B/g, "")), ["\u7A93\u304E\u308F\u306E", "\u30C8\u30C3\u30C8\u3061\u3083\u3093"]);
});

suite.test("line-break", "sets the strictness of line breaking", (runner) => {
    // A small kana may start a line only under the loose rules.
    const lines = (value) => text.japanese(runner, "\u3042\u3042\u3041\u3042", "width: 40px; line-break: " + value).strings();
    assert.equal(lines("strict")[1].startsWith("\u3041"), false, "strict");
    assert.equal(lines("normal")[1].startsWith("\u3041"), false, "normal forbids it too");
    assert.equal(lines("loose")[1].startsWith("\u3041"), true, "loose");
    assert.equal(lines("anywhere")[1].startsWith("\u3041"), true, "anywhere");
});

suite.test("line-break", "allows the CJK breaks the specification lists for each strictness", (runner) => {
    const starts = (mark, value) => text.japanese(runner, "\u3042\u3042" + mark + "\u3042", "width: 40px; line-break: " + value)
        .strings()[1].startsWith(mark);
    // Iteration marks and centred punctuation break only when loose; the wave dash also when normal.
    for (const mark of ["\u3005", "\u30FB"]) {
        assert.equal(starts(mark, "strict"), false, "strict " + mark);
        assert.equal(starts(mark, "normal"), false, "normal " + mark);
        assert.equal(starts(mark, "loose"), true, "loose " + mark);
    }
    assert.equal(starts("\u301C", "strict"), false, "strict wave dash");
    assert.equal(starts("\u301C", "normal"), true, "normal wave dash");
    assert.equal(starts("\u301C", "loose"), true, "loose wave dash");
});

suite.test("line-break", "anywhere disregards prohibitions and hyphenation", (runner) => {
    const at = (content, width) => text.lines(runner, content, "width: " + width + "px; line-break: anywhere; hyphens: auto");
    assert.deepEqual(at("aa bbbbbb", 72), ["aa bbb", "bbb"], "no priority for the space");
    assert.equal(at("ab\u2060cd", 24).length, 2, "word joiner");
    assert.deepEqual(at("extraordinary", 100), ["extraord", "inary"], "no hyphen");
});

suite.test("hyphens", "prefers soft hyphens to automatic points and leaves hard hyphens breakable", (runner) => {
    const marked = text.lines(runner, "extraor" + SHY + "dinary", "width: 100px; hyphens: auto");
    assert.equal(marked.length, 2, "two lines");
    assert.match(marked[0], /^extraor[\u2010-]$/, "the soft hyphen wins over automatic points");
    assert.deepEqual(text.lines(runner, "aaaa-bbbb", "width: 72px; hyphens: none"), ["aaaa-", "bbbb"], "visible hyphen");
});

suite.test("hyphens", "allows manual or automatic hyphenation", (runner) => {
    const word = "extra" + SHY + "ordinary";
    assert.deepEqual(text.lines(runner, word, "width: 100px; hyphens: none"), ["extraordinary"], "none");
    assert.equal(text.lines(runner, word, "width: 100px; hyphens: manual")[0].startsWith("extra"), true, "manual");
    assert.equal(text.lines(runner, word, "width: 100px; hyphens: manual").length, 2, "manual breaks");
    assert.equal(text.lines(runner, "extraordinary", "width: 100px; hyphens: manual").length, 1, "no soft hyphen");
    assert.ok(text.lines(runner, "extraordinary", "width: 100px; hyphens: auto")[0].endsWith("\u2010")
        || text.lines(runner, "extraordinary", "width: 100px; hyphens: auto")[0].endsWith("-"), "auto");
});

suite.test("hyphenate-character", "sets the character shown at a hyphenation break", (runner) => {
    const first = (value) => text.lines(runner, "extra" + SHY + "ordinary", "width: 100px; hyphenate-character: " + value)[0];
    assert.equal(first("\"=\""), "extra=", "string");
    assert.match(first("auto"), /^extra[\u2010-]$/, "auto");
    assert.equal(first("\"\""), "extra", "empty");
});

suite.test("hyphenate-limit-chars", "sets the minimum word and fragment lengths", (runner) => {
    const count = (value) => text.lines(runner, "extraordinary", "width: 100px; hyphens: auto; hyphenate-limit-chars: " + value).length;
    assert.ok(count("auto") > 1, "auto");
    assert.equal(count("20"), 1, "word too short");
    assert.equal(count("5 12 2"), 1, "nothing leaves twelve characters before the break");
});

suite.test("hyphenate-limit-lines", "limits consecutive hyphenated lines", (runner) => {
    const word = ("abcde" + SHY).repeat(4) + "abcde";
    const hyphenated = (value) => text.lines(runner, word, "width: 72px; hyphenate-limit-lines: " + value).filter((line) => /[\u2010-]$/.test(line)).length;
    assert.equal(hyphenated("no-limit"), 4, "no-limit");
    assert.ok(hyphenated("1") < 4, "one");
});

suite.test("hyphenate-limit-last", "forbids hyphenation before the last line", (runner) => {
    const lines = (value) => text.lines(runner, "aaaaaaaa extra" + SHY + "ordinary", "width: 180px; hyphenate-limit-last: " + value);
    assert.match(lines("none")[0], /extra[\u2010-]$/, "none");
    assert.equal(lines("always")[0], "aaaaaaaa", "always");
});

suite.test("hyphenate-limit-zone", "skips hyphenation when little space would be left", (runner) => {
    const first = (value) => text.lines(runner, "aaaaaaaa extra" + SHY + "ordinary", "width: 180px; hyphenate-limit-zone: " + value)[0];
    assert.match(first("0"), /extra[\u2010-]$/, "zero");
    assert.equal(first("100px"), "aaaaaaaa", "the unfilled space is inside the zone");
});

suite.test("text-transform", "applies to the first line and ignores inline boundaries for words", (runner) => {
    assert.deepEqual(text.lines(runner, "aa bb cc", "width: 60px", "p::first-line { text-transform: uppercase }"), ["AA BB", "cc"], "first line");
    assert.equal(text.lines(runner, "<b>h</b>ello", "text-transform: capitalize")[0], "Hello", "one word across boxes");
    assert.equal(text.lines(runner, "a b", "white-space: pre; text-transform: full-width")[0], "\uFF41\u3000\uFF42", "preserved space");
});

suite.test("word-space-transform", "keeps separators beside forced breaks and needs a value beside auto-phrase", (runner) => {
    const second = text.page(runner, "a\n\u200Bb", "white-space: pre; word-space-transform: space").find("b");
    Expect.near(second.x, 0, "after a forced break");
    Expect.near(text.page(runner, "a\u200Bb", "word-space-transform: space auto-phrase").find("b").x, 24, "with auto-phrase");
    Expect.near(text.page(runner, "a\u200Bb", "word-space-transform: auto-phrase").find("b").x, 12, "auto-phrase alone is invalid");
});

suite.test("white-space-collapse", "collapses across boxes and consecutive segment breaks", (runner) => {
    Expect.near(text.first(runner, "a <b> b </b> c", "").end, 60, "across element boundaries");
    Expect.near(text.first(runner, "a\n\n\nb", "").end, 36, "several segment breaks");
    const carriage = text.page(runner, "a&#13;b", "white-space: pre").lines();
    Expect.near(carriage.length, 1, "a carriage return is a space", 0);
    Expect.near(carriage[0].end, 36, "width of the carriage return");
});

suite.test(["white-space", "white-space-collapse"], "break-spaces lets preserved spaces take room on the lines", (runner) => {
    const fall = (css) => {
        const page = text.page(runner, "aa    bb", "width: 36px; " + css);
        return page.find("bb").y - page.find("aa").y;
    };
    Expect.near(fall("white-space: pre-wrap"), 20, "spaces hang");
    Expect.near(fall("white-space-collapse: break-spaces"), 40, "longhand");
    Expect.near(fall("white-space: break-spaces"), 40, "shorthand");
});

suite.test("white-space", "hangs preserved spaces unless a forced break follows and they fit", (runner) => {
    const starts = (content, css) => text.page(runner, content, "white-space: pre-wrap; " + css).lines()
        .map((line) => line.glyphs.find((glyph) => glyph.text === "0").x);
    Expect.near(starts(" 0 ", "width: 60px; text-align: center")[0], 24, "conditionally hanging space that fits");
    const right = starts(" 0 0 0 0 ", "width: 36px; text-align: right");
    assert.deepEqual(right.map((x) => Math.round(x)), [24, 0, 12], "specification example");
    Expect.near(starts("0 0 0 0 ", "width: 36px").length, 2, "conditionally hung space is not measured", 0);
});

suite.test(["white-space", "text-wrap-mode"], "nowrap still breaks at preserved segment breaks", (runner) => {
    assert.deepEqual(text.lines(runner, "a\nbb cc", "width: 30px; white-space-collapse: preserve-breaks; text-wrap-mode: nowrap"), ["a", "bb cc"]);
});

suite.test("white-space-trim", "discard-inner removes the white space inside the element", (runner) => {
    const block = text.page(runner, "\n\n  some\n  text\n\n", "white-space: pre; white-space-trim: discard-inner").lines();
    Expect.near(block.length, 2, "blank lines removed", 0);
    Expect.near(block[0].glyphs.find((glyph) => glyph.text === "s").x, 24, "indentation of the content stays");
    const inline = text.first(runner, "[<b>\n  some\n  text\n</b>]", "", "b { white-space-trim: discard-inner }");
    Expect.near(inline.end, 132, "inline element");
});

suite.test("hyphens", "hyphenates automatically only when the language is known", (runner) => {
    assert.deepEqual(text.lines(runner, "extraordinary", "width: 100px; hyphens: auto", "", ""), ["extraordinary"]);
});

suite.test(["hyphenate-limit-chars", "hyphenate-character", "hyphenate-limit-lines", "hyphenate-limit-zone"],
    "take the other forms of their values", (runner) => {
        const at = (css, content = "extraordinary", width = 100) => text.lines(runner, content, "width: " + width + "px; hyphens: auto; " + css);
        const after = at("hyphenate-limit-chars: 5 2 8");
        assert.ok(after.length === 1 || after[1].length >= 8, "third value is the minimum after the break");
        const both = at("hyphenate-limit-chars: auto 7");
        assert.ok(both.length === 1 || (both[0].length - 1 >= 7 && both[1].length >= 7), "a missing third value repeats the second");
        assert.deepEqual(at("hyphenate-limit-chars: 1 2 3 4"), at("hyphenate-limit-chars: auto"), "four values are invalid");
        assert.ok(at("hyphenate-character: \"=\"")[0].endsWith("="), "automatic hyphens use the string");
        const word = ("abcde" + SHY).repeat(4) + "abcde";
        const count = (limit) => at("hyphenate-limit-lines: " + limit, word, 72).filter((line) => /[\u2010-]$/.test(line)).length;
        assert.equal(count("0"), 0, "no hyphenated lines");
        const zone = at("hyphenate-limit-zone: 50%", "aaaaaaaa extra" + SHY + "ordinary", 180)[0];
        assert.equal(zone, "aaaaaaaa", "percentage of the line box");
    });

suite.test("hyphenate-limit-last", "column, page and spread protect the line before their own break", (runner) => {
    const word = "extra" + SHY + "ordinary";
    const pages = (value) => {
        const document = runner.render({
            xml: "<r xml:lang=\"en\"><p>aaaaaaaa aaaaaaaa " + word + "</p></r>",
            css: "@page { size: 400px 20px } p { display: block; margin: 0; width: 180px; orphans: 1; widows: 1; hyphenate-limit-last: " + value + " }"
        });
        return document.page(2).strings()[0];
    };
    assert.match(pages("none"), /extra[\u2010-]$/, "none");
    assert.match(pages("spread"), /extra[\u2010-]$/, "pages two and three are one spread");
    assert.equal(pages("page"), "aaaaaaaa", "page");
    assert.equal(pages("column"), "aaaaaaaa", "column also protects page breaks");
    assert.equal(pages("always"), "aaaaaaaa", "always");
    const columns = (value) => text.lines(runner, "aaaaaaaa " + word,
        "width: 400px; height: 20px; columns: 2; column-gap: 40px; orphans: 1; widows: 1; hyphenate-limit-last: " + value);
    assert.match(columns("page")[0], /extra[\u2010-]$/, "page ignores column breaks");
    assert.equal(columns("column")[0], "aaaaaaaa", "column break");
});

suite.test("overflow-wrap", "anywhere counts for min-content and nothing applies without wrapping", (runner) => {
    const count = (css) => text.lines(runner, "abcd", css).length;
    assert.equal(count("width: min-content; overflow-wrap: anywhere"), 4, "anywhere");
    assert.equal(count("width: min-content; overflow-wrap: break-word"), 1, "break-word");
    assert.equal(count("width: 24px; white-space: nowrap; overflow-wrap: anywhere"), 1, "nowrap");
});

suite.test("tab-size", "counts letter and word spacing and skips a stop closer than half a ch", (runner) => {
    const at = (css, content = "\tx") => text.page(runner, content, "white-space: pre; " + css).find("x").x;
    Expect.near(at("tab-size: 4; letter-spacing: 2px"), 56, "letter-spacing");
    Expect.near(at("tab-size: 4; word-spacing: 3px"), 60, "word-spacing");
    Expect.near(at("tab-size: 28px", "aa\tx"), 56, "next stop");
    Expect.near(at("tab-size: 30px", "aa\tx"), 30, "exactly half a ch");
    Expect.near(at("tab-size: -4"), 96, "negative is invalid");
});

suite.test("tab-size", "sets the width of preserved tabs", (runner) => {
    const at = (value) => text.page(runner, "\tx", "white-space: pre; tab-size: " + value).find("x").x;
    Expect.near(at("8"), 96, "initial");
    Expect.near(at("4"), 48, "number");
    Expect.near(at("30px"), 30, "length");
    Expect.near(at("0"), 0, "zero");
});

suite.test("hanging-punctuation", "lets punctuation hang outside the line box", (runner) => {
    const x = (value) => text.page(runner, "\u201Cab", "hanging-punctuation: " + value).find("a").x;
    Expect.near(x("none"), 12, "none");
    Expect.near(x("first"), 0, "first");
    const end = (value) => text.page(runner, "abc. def", "width: 36px; hanging-punctuation: " + value).lines().map((line) => line.text);
    assert.deepEqual(end("force-end"), ["abc.", "def"], "force-end lets the stop hang");
    assert.deepEqual(end("allow-end"), ["abc.", "def"], "allow-end");
});

suite.test("line-padding", "pads the start and end of each line inside inline boxes", (runner) => {
    const page = text.page(runner, "<b>aa bb</b>", "width: 50px", "b { line-padding: 5px; background: red }");
    Expect.near(page.lines()[0].x, 5, "start");
    Expect.near(page.lines()[1].x, 5, "every line");
    Expect.near(page.boxes("#ff0000")[0].width, 34, "the box includes the padding", 0.5);
});

suite.test("word-space-transform", "replaces word separators", (runner) => {
    const page = (value) => text.lines(runner, "a\u200Bb", "word-space-transform: " + value)[0];
    assert.equal(page("none").replace(/\u200B/g, ""), "ab", "none");
    assert.equal(text.page(runner, "a\u200Bb", "word-space-transform: space").find("b").x, 24, "space");
    assert.equal(text.page(runner, "a\u200Bb", "word-space-transform: ideographic-space; font-family: Mono").find("b").x > 12, true, "ideographic space");
});

suite.test("text-autospace", "adds space between ideographs and other letters", (runner) => {
    const gap = (value) => {
        const page = text.japanese(runner, "\u65E5A", "text-autospace: " + value);
        return page.find("A").x - page.find("\u65E5").x;
    };
    Expect.near(gap("no-autospace"), 20, "none");
    assert.ok(gap("normal") > 21.5, "normal adds space");
    assert.ok(gap("ideograph-alpha") > 21.5, "ideograph-alpha");
    Expect.near(gap("ideograph-numeric"), 20, "letters are not numbers");
});

suite.test("text-autospace", "inserts an eighth of an ic, adds to letter-spacing and replaces spaces only when asked", (runner) => {
    const at = (content, css) => {
        const page = text.japanese(runner, content, css);
        return page.find("A").x - page.find("\u65E5").x;
    };
    Expect.near(at("\u65E5A", "text-autospace: normal"), 22.5, "one eighth");
    Expect.near(at("\u65E5A", "text-autospace: ideograph-alpha insert"), 22.5, "insert keyword");
    Expect.near(at("\u65E5A", "text-autospace: normal; letter-spacing: 4px"), 26.5, "additive");
    const spaced = at("\u65E5 A", "text-autospace: no-autospace");
    Expect.near(at("\u65E5 A", "text-autospace: ideograph-alpha insert"), spaced, "a space suppresses insertion");
    Expect.near(at("\u65E5 A", "text-autospace: ideograph-alpha replace"), 22.5, "replace removes the space");
    Expect.near(at("\u65E5\u3000A", "text-autospace: ideograph-alpha replace"), 40, "other spaces stay");
});

suite.test("text-autospace", "punctuation follows French conventions and nothing else", (runner) => {
    const mark = (value, language) => text.page(runner, "a!", "text-autospace: " + value, "", language).find("!").x;
    assert.ok(mark("punctuation", "fr") > 13, "French");
    Expect.near(mark("punctuation", "en"), 12, "English");
    Expect.near(mark("normal", "fr"), 12, "normal");
});

suite.test("line-padding", "is applied by the innermost box only", (runner) => {
    const page = text.page(runner, "<b><i>aa</i></b>", "", "b { line-padding: 9px; background: red } i { line-padding: 3px; background: lime }");
    Expect.near(page.lines()[0].x, 3, "innermost");
    Expect.near(page.box("#00ff00").width, 30, "its own padding");
    Expect.near(page.box("#ff0000").width, 30, "none from the outer box");
});

suite.test("text-spacing-trim", "trims at the start and end of lines as each value says", (runner) => {
    const starts = (value) => {
        const page = text.japanese(runner, "\u300C\u65E5\n\u300C\u65E5", "white-space: pre-line; text-spacing-trim: " + value);
        const lines = page.lines();
        return lines.map((line) => Math.round(line.glyphs.find((glyph) => glyph.text === "\u65E5").x));
    };
    assert.deepEqual(starts("space-all"), [20, 20], "space-all");
    assert.deepEqual(starts("normal"), [20, 20], "normal");
    assert.deepEqual(starts("space-first"), [20, 20], "after a forced break");
    assert.deepEqual(starts("trim-start"), [10, 10], "trim-start");
    assert.deepEqual(starts("trim-both"), [10, 10], "trim-both");
    const wrapped = (value) => text.japanese(runner, "\u65E5\u65E5\u300C\u65E5", "width: 40px; text-spacing-trim: " + value).lines()[1]
        .glyphs.find((glyph) => glyph.text === "\u65E5").x;
    Expect.near(wrapped("space-first"), 10, "wrapped line trims under space-first");
    Expect.near(wrapped("normal"), 20, "and not under normal");
    const ends = (value) => text.japanese(runner, "\u65E5\u3002", "width: 30px; text-spacing-trim: " + value).strings().length;
    assert.equal(ends("normal"), 1, "closing punctuation trimmed to fit");
    assert.equal(ends("space-all"), 2, "space-all keeps its width");
    assert.equal(ends("auto"), 1, "auto");
});

suite.test(["text-spacing-trim", "text-spacing"], "trim the blank half of full width punctuation", (runner) => {
    const width = (css) => {
        const page = text.japanese(runner, "\u3002\u300D\u65E5", css);
        return page.find("\u65E5").x;
    };
    Expect.near(width("text-spacing-trim: space-all"), 40, "space-all");
    assert.ok(width("text-spacing-trim: normal") < 35, "adjacent punctuation is trimmed");
    assert.ok(width("text-spacing-trim: trim-all") < width("text-spacing-trim: space-all"), "trim-all");
    Expect.near(width("text-spacing: none"), 40, "shorthand none");
    assert.ok(width("text-spacing: auto") < 35, "shorthand auto");
});

suite.test(["white-space", "overflow-wrap"], "ignore out of flow elements and inline boundaries for adjacency", (runner) => {
    const spaced = text.page(runner, "a <f></f> b", "", "f { position: absolute }");
    Expect.near(spaced.find("b").x, 24, "one space across an out of flow element");
    assert.deepEqual(text.lines(runner, "aaaa<f></f>bbbb", "width: 72px", "f { position: absolute }"), ["aaaabbbb"], "no opportunity at a box");
    assert.deepEqual(text.lines(runner, "aaaa<b>bbbb</b>", "width: 72px"), ["aaaabbbb"], "no opportunity at an inline boundary");
});

suite.test("text-transform", "rejects other combinations and takes the keywords in any order", (runner) => {
    const at = (value) => text.lines(runner, "aB", "text-transform: none; text-transform: " + value)[0];
    for (const value of ["uppercase lowercase", "full-width none", "math-auto uppercase", "capitalize capitalize"]) {
        assert.equal(at(value), "aB", value);
    }
    assert.equal(at("full-width lowercase"), "\uFF41\uFF42", "order");
});

suite.test("text-transform", "uses titlecase, conditional and language mappings", (runner) => {
    const at = (value, content, language) => text.lines(runner, content, "text-transform: " + value, "", language)[0];
    assert.equal(at("capitalize", "\u01C6a", "en"), "\u01C5a", "titlecase");
    assert.equal(at("lowercase", "\u039F\u0394\u039F\u03A3", "el"), "\u03BF\u03B4\u03BF\u03C2", "final sigma");
    assert.equal(at("lowercase", "I", "tr"), "\u0131", "Turkish dotless i");
    assert.equal(at("lowercase", "I", "az"), "\u0131", "Azeri follows Turkish");
    assert.equal(at("lowercase", "I", "en"), "i", "other languages");
    assert.equal(at("capitalize", "istanbul", "tr"), "\u0130stanbul", "Turkish titlecase");
    assert.equal(at("full-width", "\u00E9", "en"), "\u00E9", "no full-width form");
});

suite.test("text-transform", "maps half width forms and then small kana", (runner) => {
    const at = (value, content) => text.japanese(runner, content, "text-transform: " + value).strings()[0];
    assert.equal(at("full-width", "\uFF76"), "\u30AB", "narrow forms become wide");
    assert.equal(at("full-width full-size-kana", "\uFF67"), "\u30A2", "full-width first");
});

suite.test("text-transform", "maps every small kana of the appendix", (runner) => {
    const pairs = [["\u3041\u3043\u3045\u3047\u3049\u3095\u3096\u{1B132}", "\u3042\u3044\u3046\u3048\u304A\u304B\u3051\u3053"],
        ["\u3063\u3083\u3085\u3087\u308E\u{1B150}\u{1B151}\u{1B152}", "\u3064\u3084\u3086\u3088\u308F\u3090\u3091\u3092"],
        ["\u30A1\u30A3\u30A5\u30A7\u30A9\u30F5\u31F0\u30F6\u{1B155}", "\u30A2\u30A4\u30A6\u30A8\u30AA\u30AB\u30AF\u30B1\u30B3"],
        ["\u31F1\u31F2\u30C3\u31F3\u31F4\u31F5\u31F6\u31F7\u31F8", "\u30B7\u30B9\u30C4\u30C8\u30CC\u30CF\u30D2\u30D5\u30D8"],
        ["\u31F9\u31FA\u30E3\u30E5\u30E7\u31FB\u31FC\u31FD\u31FE\u31FF", "\u30DB\u30E0\u30E4\u30E6\u30E8\u30E9\u30EA\u30EB\u30EC\u30ED"],
        ["\u30EE\u{1B164}\u{1B165}\u{1B166}\u{1B167}", "\u30EF\u30F0\u30F1\u30F2\u30F3"],
        ["\uFF67\uFF68\uFF69\uFF6A\uFF6B\uFF6F\uFF6C\uFF6D\uFF6E", "\uFF71\uFF72\uFF73\uFF74\uFF75\uFF82\uFF94\uFF95\uFF96"]];
    for (const [small, full] of pairs) {
        assert.equal(text.japanese(runner, small, "text-transform: full-size-kana; white-space: nowrap").strings()[0], full, small);
    }
});

suite.test(["word-space-transform", "text-transform"], "transforms after collapsing and before the case and width mappings", (runner) => {
    const preserved = text.japanese(runner, "a\u200Bb", "white-space: pre; word-space-transform: space; text-transform: full-width");
    assert.equal(preserved.strings()[0], "\uFF41\u3000\uFF42", "the new space is then made full-width");
    Expect.near(text.page(runner, "a \u200B b", "word-space-transform: space").find("b").x, 48, "spaces are not collapsed again");
});

suite.test("word-space-transform", "replaces only the separators of its own text and none before a forced break", (runner) => {
    Expect.near(text.page(runner, "a<b>\u200Bb</b>", "word-space-transform: space", "b { word-space-transform: none }").find("b").x, 12,
        "the child text of another element");
    Expect.near(text.page(runner, "a\u200Bb", "word-space-transform: auto-phrase space").find("b").x, 24, "either order");
    Expect.near(text.page(runner, "a\u200B\nb", "white-space: pre; word-space-transform: space").lines()[0].end, 12, "before a forced break");
    const wide = text.japanese(runner, "a\u200Bb", "word-space-transform: ideographic-space");
    const narrow = text.japanese(runner, "ab", "");
    Expect.near(text.between(wide, "a", "b") - text.between(narrow, "a", "b"), 20, "an ideographic space");
});

suite.test("white-space", "combines its longhands in any order and resets the omitted ones", (runner) => {
    const at = (css) => text.lines(runner, "aa   bb\ncc", "width: 60px; " + css).map((line) => line.replace(/ +/g, " "));
    const pre = at("white-space: pre");
    assert.deepEqual(at("white-space: preserve nowrap"), pre, "both longhands");
    assert.deepEqual(at("white-space: nowrap preserve"), pre, "either order");
    assert.deepEqual(at("white-space-collapse: preserve; text-wrap-mode: nowrap; white-space: wrap"), at("white-space: normal"), "reset");
    assert.deepEqual(at("white-space: normal nowrap"), at("white-space: normal"), "invalid combination");
});

suite.test(["white-space-collapse", "white-space"], "discard removes all white space and preserve-spaces converts tabs", (runner) => {
    Expect.near(text.first(runner, " a b\n c ", "white-space-collapse: discard").end, 36, "discard");
    Expect.near(text.first(runner, " a b\n c ", "white-space: discard").end, 36, "shorthand");
    Expect.near(text.page(runner, "a\tb", "white-space-collapse: preserve-spaces").find("b").x, 24, "a tab is a space");
});

suite.test("white-space-collapse", "shows control characters and ignores default ignorable and bidi controls", (runner) => {
    assert.ok(text.page(runner, "a&#127;b", "").find("b").x > 12, "a control character is visible");
    Expect.near(text.first(runner, "a\u2060b", "").end, 24, "word joiner");
    Expect.near(text.first(runner, "a \u200E b", "").end, 36, "spaces around a bidi control collapse");
    const lines = text.page(runner, "a \n b", "white-space-collapse: preserve-breaks").lines();
    Expect.near(lines[1].x, 0, "spaces after a segment break are removed");
    Expect.near(lines[0].end, 12, "spaces before a segment break are removed");
    Expect.near(text.first(runner, "  aa", "").x, 0, "spaces at the start of a line");
});

suite.test("white-space-collapse", "keeps one space of each embedding level in the bidirectional example", (runner) => {
    const page = text.page(runner, "<l>A <t> B </t> C</l>", "", "l, t { unicode-bidi: embed; direction: ltr } t { direction: rtl }");
    Expect.near(page.find("A").x, 0, "A");
    Expect.near(page.find("B").x, 36, "two spaces before B");
    Expect.near(page.find("C").x, 48, "none before C");
});

suite.test(["white-space", "text-wrap-mode"], "take the opportunity from the box of the space and from the common ancestor", (runner) => {
    const nowrap = "n { white-space: nowrap } i { display: inline-block; width: 40px; height: 10px; background: red }";
    assert.deepEqual(text.lines(runner, "<n>aa </n> bb", "width: 30px", nowrap), ["aa", "bb"], "a collapsed space keeps its opportunity");
    assert.deepEqual(text.lines(runner, "aa<n> </n>bb", "width: 30px", nowrap), ["aa bb"], "the box of the space forbids it");
    const boxes = text.page(runner, "<n><i></i><i></i></n>", "width: 60px", nowrap).boxes("#ff0000");
    Expect.near(boxes[1].y0, boxes[0].y0, "the common ancestor forbids it");
});

suite.test("white-space", "hangs or removes other space separators at the end of a line", (runner) => {
    const x = (content, css) => text.page(runner, content, "width: 100px; text-align: right; " + css).find("aa").x;
    Expect.near(x("aa\u1680", ""), 76, "a trailing Ogham space mark is removed");
    Expect.near(x("aa\u2003", ""), 76, "other separators hang");
    assert.ok(x("aa\u2003", "white-space: break-spaces") < 75, "break-spaces gives them room");
    Expect.near(x("aa  ", "white-space: pre"), 52, "nowrap preserves them");
    Expect.near(x("aa  ", "white-space: pre-wrap"), 76, "pre-wrap hangs them");
});

suite.test("white-space-trim", "is not inherited and rejects none beside another keyword", (runner) => {
    Expect.near(text.first(runner, "a <b>q <i>x</i></b>", "", "b { white-space-trim: discard-before }").end, 48, "not inherited");
    Expect.near(text.first(runner, "a <b>x</b>", "", "b { white-space-trim: none discard-before }").end, 36, "invalid");
});

suite.test("white-space-trim", "renders the list and inline element examples", (runner) => {
    const list = text.page(runner, "<d>a</d>\n<d>b</d>", "", "d + d::before { content: \", \"; white-space-trim: discard-before }");
    assert.deepEqual(list.strings(), ["a, b"], "comma separated list");
    const inline = text.page(runner, "start[<b>\n\n  some\ninline\n  text\n\n</b>]end", "", "b { white-space: normal; white-space-trim: discard-inner }");
    assert.deepEqual(inline.strings(), ["start[some inline text]end"], "inline element");
});

suite.test("tab-size", "measures from the block container with the space of the block", (runner) => {
    const at = (content, css, extra) => text.page(runner, content, "white-space: pre; tab-size: 4; " + css, extra).find("x").x;
    Expect.near(at("\tx", "padding-left: 10px"), 58, "from the content edge");
    Expect.near(at("a<b>\tx</b>", ""), 48, "inside an inline box");
    Expect.near(at("<b>\t</b>x", "", "b { font-size: 40px }"), 48, "the advance of the block space");
});

suite.test(["white-space", "text-wrap-mode"], "force a break at paragraph separators and next line characters", (runner) => {
    for (const separator of ["\u2029", "\u0085"]) {
        assert.deepEqual(text.lines(runner, "aa" + separator + "bb", "white-space: nowrap"), ["aa", "bb"], separator.codePointAt(0).toString(16));
    }
});

suite.test("wrap-inside", "groups the footer of the specification example", (runner) => {
    const footer = "<f><v>27th Internationalization and Unicode Conference</v> \u2022 <d>April 7, 2005</d> \u2022 <l>Berlin, Germany</l></f>";
    const at = (width) => text.lines(runner, footer, "width: " + width + "px; font-size: 10px", "f, v, d, l { wrap-inside: avoid }");
    assert.deepEqual(at(342), ["27th Internationalization and Unicode Conference \u2022", "April 7, 2005 \u2022 Berlin, Germany"], "narrow");
    assert.deepEqual(at(240), ["27th Internationalization and Unicode", "Conference \u2022 April 7, 2005 \u2022", "Berlin, Germany"], "narrower");
});

suite.test(["wrap-before", "wrap-after"], "avoid, avoid-flex and avoid-line on flex items", (runner) => {
    const place = (css) => {
        const page = runner.render({
            xml: "<r><f><a>aa</a><b>bb</b><c>cc</c></f></r>",
            css: "f { display: flex; flex-wrap: wrap; width: 100px } a, b, c { display: block; width: 40px } " + css
        }).page();
        return [page.find("bb").x, page.find("cc").x];
    };
    assert.deepEqual(place(""), [40, 0], "auto");
    assert.deepEqual(place("c { wrap-before: avoid }"), [0, 40], "avoid");
    assert.deepEqual(place("c { wrap-before: avoid-flex }"), [0, 40], "avoid-flex");
    assert.deepEqual(place("c { wrap-before: avoid-line }"), [40, 0], "avoid-line leaves flex lines alone");
    assert.deepEqual(place("a { wrap-after: line }"), [40, 0], "line forces no flex line");
    // The three items shrink to a third of the line each.
    Expect.near(place("f { flex-wrap: nowrap } a { wrap-after: flex }")[0], 100 / 3, "a single line container");
});

suite.test(["wrap-before", "wrap-after"], "force only inline level boxes and propagate through inline parents", (runner) => {
    assert.deepEqual(text.lines(runner, "x <i><b>bb</b></i>", "", "b { wrap-before: line }"), ["x", "bb"], "through the parent");
    const block = text.lines(runner, "aa bb <b>cc</b>", "width: 70px", "b { display: inline-block; wrap-before: avoid }");
    assert.deepEqual(block, ["aa", "bb cc"], "an atomic inline");
    const forced = text.page(runner, "aa <b>bb</b>", "", "b { display: inline-block; wrap-before: line }");
    Expect.near(forced.find("bb").y - forced.find("aa").y, 20, "line on an atomic inline");
});

suite.test("text-wrap-style", "balance counts the space beside a float and works after clamping", (runner) => {
    const beside = text.lines(runner, "<f></f>aaaa bbbb cccc", "width: 200px; text-wrap-style: balance",
        "f { float: left; width: 80px; height: 20px }");
    assert.deepEqual(beside, ["aaaa", "bbbb cccc"], "float");
    const clamped = text.lines(runner, "aaaa bbbb cccc dd eeeeeeeeeeeeee", "width: 168px; line-clamp: 2; text-wrap-style: balance");
    assert.deepEqual(clamped, ["aaaa bbbb", "cccc dd\u2026"], "line-clamp");
});

suite.test("text-wrap-style", "avoid-short-last-line keeps the better of the specification renderings", (runner) => {
    const lines = text.lines(runner, "Circumnavigating the Mississippi river", "width: 204px; text-wrap-style: avoid-short-last-line");
    assert.deepEqual(lines, ["Circumnavigating", "the Mississippi", "river"]);
});

suite.test("text-wrap", "resets the omitted longhand and rejects two styles", (runner) => {
    const at = (css) => text.lines(runner, "aaaa bbbb cccc dd", "width: 168px; " + css);
    const auto = ["aaaa bbbb cccc", "dd"];
    assert.deepEqual(at("text-wrap-mode: nowrap; text-wrap: balance"), ["aaaa bbbb", "cccc dd"], "mode reset");
    assert.deepEqual(at("text-wrap-style: balance; text-wrap: nowrap; text-wrap-mode: wrap"), auto, "style reset");
    assert.deepEqual(at("text-wrap: balance pretty"), auto, "invalid");
});

suite.test("word-break", "break-all breaks numbers, keeps punctuation rules and does not hyphenate", (runner) => {
    assert.deepEqual(text.lines(runner, "123456", "width: 36px; word-break: break-all"), ["123", "456"], "numbers");
    for (const line of text.lines(runner, "abc.de", "width: 36px; word-break: break-all")) {
        assert.equal(line.startsWith("."), false, "punctuation");
    }
    assert.deepEqual(text.lines(runner, "extraordinary", "width: 100px; word-break: break-all; hyphens: auto"), ["extraord", "inary"],
        "no hyphenation");
});

suite.test("word-break", "handles Korean both ways and keeps keep-all whatever line-break says", (runner) => {
    const word = "\uD55C\uAE00\uD55C\uAE00";
    const korean = (value) => text.japanese(runner, word + " " + word, "width: 105px; word-break: " + value, "ko").strings();
    assert.ok(korean("normal")[0].length > 4, "normal breaks between syllables");
    assert.deepEqual(korean("keep-all"), [word, word], "keep-all");
    const loose = text.japanese(runner, "\u65E5\u672C\u8A9E \u65E5\u672C\u8A9E", "width: 100px; word-break: keep-all; line-break: loose");
    assert.deepEqual(loose.strings(), ["\u65E5\u672C\u8A9E", "\u65E5\u672C\u8A9E"], "loose");
});

suite.test("word-break", "keeps the opportunities of atomic inlines and counts for intrinsic sizes", (runner) => {
    const box = text.page(runner, "aaaa<b></b>", "width: 60px; word-break: keep-all",
        "b { display: inline-block; width: 48px; height: 10px; background: red }").box("#ff0000");
    assert.ok(box.y0 >= 20, "the box wraps");
    const count = (css, content = "abcd") => text.lines(runner, content, "width: min-content; " + css).length;
    assert.equal(count("word-break: break-all"), 4, "break-all");
    assert.equal(count("word-break: break-word"), 4, "break-word");
    const japanese = (value) => text.japanese(runner, "\u65E5\u672C\u8A9E", "width: min-content; word-break: " + value).strings().length;
    assert.equal(japanese("normal"), 3, "ideographs");
    assert.equal(japanese("keep-all"), 1, "keep-all");
});

suite.test("word-break", "analyzes Thai unless manual", (runner) => {
    const word = "\u0E20\u0E32\u0E29\u0E32\u0E44\u0E17\u0E22";
    const font = new GlyphFont(0x0e20, 0x0e32, 0x0e29, 0x0e44, 0x0e17, 0x0e22);
    const at = (value) => text.own(runner, font, word + word, "width: 300px; word-break: " + value).strings();
    assert.deepEqual(at("normal"), [word, word], "a word boundary");
    assert.deepEqual(at("manual"), [word + word], "no analysis");
});

suite.test("overflow-wrap", "breaks only when nothing else can and never inside a character", (runner) => {
    assert.deepEqual(text.lines(runner, "aa bbbbbb", "width: 72px; overflow-wrap: anywhere"), ["aa", "bbbbbb"], "other break points first");
    const lines = text.page(runner, "a\u0301a\u0301", "width: 12px; overflow-wrap: anywhere").lines();
    Expect.near(lines.length, 2, "grapheme clusters stay together", 0);
});

suite.test("line-break", "follows the writing system for the hyphen like characters", (runner) => {
    const starts = (mark, language) => text.japanese(runner, "\u3042\u3042" + mark + "\u3042", "width: 40px; line-break: normal", language)
        .strings()[1].startsWith(mark);
    for (const language of ["ja", "zh", "ko-Hani", "und-Hans", "en-Jpan"]) {
        assert.equal(starts("\u301C", language), true, "wave dash " + language);
        assert.equal(starts("\u30A0", language), true, "double hyphen " + language);
    }
    for (const language of ["ko", "ja-Latn", "en"]) {
        assert.equal(starts("\u301C", language), false, "forbidden for " + language);
    }
});

suite.test("line-break", "allows every other listed mark only when loose", (runner) => {
    const starts = (mark, value, language = "ja") => text.japanese(runner, "\u3042\u3042" + mark + "\u3042",
        "width: 40px; text-spacing-trim: space-all; line-break: " + value, language).strings()[1].startsWith(mark);
    // Small kana and iteration marks, then centered punctuation, hyphens and suffixes.
    for (const mark of ["\u30FC", "\u303B", "\u309D", "\u309E", "\u30FD", "\u30FE", "\uFF1A", "\uFF1B", "\uFF65", "\u203C", "\u2047", "\u2048",
        "\u2049", "\uFF01", "\uFF1F", "\u2010", "\u2013", "\uFF05", "\u2030", "\u2103", "\u00B0"]) {
        const code = mark.codePointAt(0).toString(16);
        assert.equal(starts(mark, "strict"), false, "strict " + code);
        assert.equal(starts(mark, "normal"), false, "normal " + code);
        assert.equal(starts(mark, "loose"), true, "loose " + code);
    }
    assert.equal(starts("\uFF1A", "loose", "ko"), false, "centered punctuation in another writing system");
});

suite.test("line-break", "allows breaks after prefixes and between inseparable characters only when loose", (runner) => {
    for (const prefix of ["\uFFE5", "\uFF04", "\u20AC", "\u2116"]) {
        const first = (value) => text.japanese(runner, "\u3042" + prefix + "\u3042", "width: 40px; line-break: " + value).strings()[0];
        const code = prefix.codePointAt(0).toString(16);
        assert.equal(first("loose"), "\u3042" + prefix, "loose " + code);
        assert.equal(first("normal"), "\u3042", "normal " + code);
    }
    for (const leader of ["\u2025", "\u2026"]) {
        const second = (value) => text.japanese(runner, "\u3042\u3042" + leader + leader + "\u3042", "width: 60px; line-break: " + value).strings()[1];
        assert.equal(second("loose").startsWith(leader), true, "loose");
        assert.equal(second("normal").startsWith(leader), false, "normal");
        assert.equal(second("strict").startsWith(leader), false, "strict");
    }
});

suite.test("line-break", "treats letters as ideographs under break-all before hyphens", (runner) => {
    const second = (value) => text.lines(runner, "aaaa\u2010a", "width: 48px; word-break: break-all; line-break: " + value)[1];
    assert.equal(second("loose").startsWith("\u2010"), true, "loose");
    assert.equal(second("normal").startsWith("\u2010"), false, "normal");
});

suite.test("line-break", "anywhere overrides glue, keep-all and the space rules", (runner) => {
    Expect.near(text.page(runner, "aa\u00A0bb", "width: 36px; line-break: anywhere").lines().length, 2, "no-break space", 0);
    const japanese = text.japanese(runner, "\u65E5\u672C\u8A9E\u65E5\u672C\u8A9E", "width: 60px; word-break: keep-all; line-break: anywhere");
    assert.equal(japanese.strings().length, 2, "keep-all");
    const x = (css) => text.page(runner, "aaaa b", "width: 48px; white-space: break-spaces; " + css).find("b").x;
    Expect.near(x(""), 0, "no break before the first space");
    Expect.near(x("line-break: anywhere"), 12, "the space wraps");
});

suite.test("overflow-wrap", "honors glue classes and zero width spaces and prefers spaces", (runner) => {
    Expect.near(text.page(runner, "aa\u00A0bb", "width: 36px").lines().length, 1, "no-break space", 0);
    Expect.near(text.page(runner, "aaaa-\u2060bbbb", "width: 72px").lines().length, 1, "word joiner", 0);
    Expect.near(text.page(runner, "aaaa\u200Bbbbb", "width: 48px").lines().length, 2, "zero width space", 0);
    assert.deepEqual(text.lines(runner, "check /etc", "width: 90px"), ["check", "/etc"], "a space before a slash");
});

suite.test("line-break", "wraps around atomic inlines, even beside a no-break space, at the margin edge of boxes", (runner) => {
    const inline = "b { display: inline-block; width: 48px; height: 10px; background: red }";
    const top = (content) => text.page(runner, content, "width: 72px", inline).box("#ff0000").y0;
    assert.ok(top("aaaa<b></b>") >= 20, "after a letter");
    assert.ok(top("aaaa\u00A0<b></b>") >= 20, "after a no-break space");
    assert.ok(top("aaaa\u2060<b></b>") < 20, "not after a word joiner");
    Expect.near(text.page(runner, "aa <b>bb</b>", "width: 30px", "b { padding-left: 5px }").find("bb").x, 5, "the padding goes with the box");
});

suite.test("hyphens", "counts for min-content and ignores inline boundaries", (runner) => {
    const count = (value) => text.lines(runner, "extra" + SHY + "ordinary", "width: min-content; hyphens: " + value).length;
    assert.equal(count("manual"), 2, "manual");
    assert.equal(count("none"), 1, "none");
    const plain = text.lines(runner, "extraordinary", "width: 100px; hyphens: auto");
    assert.deepEqual(text.lines(runner, "extraor<b>dinary</b>", "width: 100px; hyphens: auto"), plain, "one word across boxes");
});

suite.test(["hyphens", "hyphenate-character"], "apply the spelling changes of the specification table", (runner) => {
    const at = (content, width, language) => text.lines(runner, content, "width: " + width + "px", "", language).map((line) => text.breaks(line));
    assert.deepEqual(at("cafee" + SHY + "tje", 60, "nl"), ["caf\u00E9-", "tje"], "Dutch");
    assert.deepEqual(at("\u00D6s" + SHY + "szeg", 48, "hu"), ["\u00D6sz-", "szeg"], "Hungarian");
    assert.deepEqual(at("t\u00FA\u2019" + SHY + "\u00E0n", 48, "zh-Latn-pinyin"), ["t\u00FA-", "\u00E0n"], "pinyin");
});

suite.test("hyphens", "styles the hyphen of a soft hyphen by its own properties", (runner) => {
    const page = text.page(runner, "extra<b>" + SHY + "</b>ordinary", "width: 100px", "b { font-size: 40px }");
    Expect.near(page.lines()[0].end, 84, "the hyphen takes the large size");
});

suite.test("hyphenate-limit-chars", "does not count punctuation or combining marks and takes auto with a number", (runner) => {
    const count = (content) => text.lines(runner, content, "width: 100px; hyphens: auto; hyphenate-limit-chars: 14").length;
    assert.equal(count("extraordinary."), 1, "punctuation");
    assert.equal(count("extraordina\u0301ry"), 1, "combining mark");
    for (const width of [48, 72, 96, 120]) {
        const lines = text.lines(runner, "extraordinary", "width: " + width + "px; hyphens: auto; hyphenate-limit-chars: auto 3");
        for (const line of lines) {
            assert.ok(line.replace(/[\u2010-]$/, "").length >= 3, "three at each side at " + width);
        }
    }
});

suite.test("hyphenate-limit-last", "always moves the whole word of the specification example", (runner) => {
    const lines = text.lines(runner, "This is just a simple example to show Antarctica.",
        "width: 180px; hyphens: auto; text-align: justify; hyphenate-limit-last: always").map((line) => line.replace(/ +/g, " "));
    assert.deepEqual(lines, ["This is just a", "simple example", "to show", "Antarctica."]);
});

suite.test("text-align", "a string aligns at the first occurrence, supplies a missing one and sizes the column", (runner) => {
    const table = (cells, css, extra = "") => runner.render({
        xml: "<r><t>" + cells.map((cell) => "<w><c>" + cell + "</c></w>").join("") + "</t></r>",
        css: "t { display: table; border-spacing: 0; " + css + " } w { display: table-row }"
            + " c { display: table-cell; padding: 0; text-align: \".\" center } " + extra
    }).page();
    const money = table(["$1.30", "$2.50", "$10.80", "$111.01", "$85.", "N/A", "$.05"], "width: 200px").lines();
    const points = money.filter((line) => line.text.includes(".")).map((line) => line.glyphs.find((glyph) => glyph.text === ".").x);
    for (const point of points) {
        Expect.near(point, points[0], "one axis");
    }
    Expect.near(money[5].end, points[0], "as if the character were at the end");
    const first = table(["1.2.3", "10.5"], "width: 200px").lines();
    Expect.near(first[0].glyphs.find((glyph) => glyph.text === ".").x, first[1].glyphs.find((glyph) => glyph.text === ".").x, "first instance");
    Expect.near(table(["1.25", "100"], "background: red").box("#ff0000").width, 72, "room for the alignment");
});

suite.test("text-align", "the keyword beside a string places the group and the wrapped lines", (runner) => {
    const table = (cells, width, value) => runner.render({
        xml: "<r><t>" + cells.map((cell) => "<w><c>" + cell + "</c></w>").join("") + "</t></r>",
        css: "t { display: table; table-layout: fixed; border-spacing: 0; width: " + width + "px } w { display: table-row }"
            + " c { display: table-cell; padding: 0; text-align: " + value + " }"
    }).page().lines();
    Expect.near(Math.max(...table(["1.5", "100.25"], 200, "\".\"").map((line) => line.end)), 200, "right by default");
    Expect.near(Math.min(...table(["1.5", "100.25"], 200, "\".\" left").map((line) => line.x)), 0, "left");
    Expect.near(table(["aaaa bbbb cccc"], 72, "\".\" left")[0].x, 0, "wrapped lines, left");
    Expect.near(table(["aaaa bbbb cccc"], 72, "\".\"")[0].end, 72, "wrapped lines, right");
});

suite.test(["text-align", "text-align-last"], "take each keyword, apply before forced breaks and inherit", (runner) => {
    const forced = text.page(runner, "aa\nbb", "width: 100px; white-space: pre-line; text-align-last: right").lines();
    Expect.near(forced[0].end, 100, "before a forced break");
    for (const [value, x] of [["left", 0], ["start", 0], ["end", 76]]) {
        Expect.near(text.page(runner, "aa bb cc dd", "width: 100px; text-align: right; text-align-last: " + value).lines()[1].x, x, value);
    }
    Expect.near(text.first(runner, "abcdefgh", "width: 48px; text-align: center").x, 0, "overflow is start aligned");
    const inherited = runner.render({ xml: "<r><p>ab</p></r>", css: "r { text-align: right } p { display: block; margin: 0 }" }).page();
    Expect.near(inherited.find("ab").end, 400, "inherited");
    const root = runner.render({ xml: "<r>ab</r>", css: "r { direction: rtl; text-align: match-parent }" }).page();
    Expect.near(root.find("ab").end, 400, "match-parent on the root is start");
});

suite.test("text-justify", "follows the nearest common ancestor, accepts no-compress alone and adds to letter-spacing", (runner) => {
    const page = text.page(runner, "aa <b>bbbb</b> cc", "width: 200px; text-align: justify-all; text-justify: inter-word",
        "b { text-justify: inter-character }");
    const a = text.glyphs(page, "a");
    const b = text.glyphs(page, "b");
    Expect.near(a[1].x - a[0].x, 12, "the parent keeps letters together");
    assert.ok(b[1].x - b[0].x > 13, "the child spreads them");
    const alone = text.page(runner, "aa bb cc dd", "width: 100px; text-align: justify; text-justify: none; text-justify: no-compress");
    Expect.near(alone.lines()[0].end, 100, "no-compress alone");
    const tracked = text.page(runner, "aa bb", "width: 100px; text-align: justify-all; text-justify: inter-word; letter-spacing: 2px");
    Expect.near(text.glyphs(tracked, "a")[1].x - text.glyphs(tracked, "a")[0].x, 14, "letter-spacing stays");
    Expect.near(tracked.lines()[0].end, 100, "and the line fills");
});

suite.test("text-justify", "ruby adds no space between Bopomofo characters", (runner) => {
    const page = text.japanese(runner, "\u3105\u3106\u3107", "width: 100px; text-align: justify-all; text-justify: ruby");
    Expect.near(text.between(page, "\u3105", "\u3106"), 20, "first pair");
    Expect.near(text.between(page, "\u3106", "\u3107"), 20, "second pair");
});

suite.test(["letter-spacing", "text-justify"], "add nothing between the letters of a cursive script", (runner) => {
    const beh = "\u0628";
    const font = new GlyphFont(0x0628);
    const step = (css) => {
        const glyphs = text.glyphs(text.own(runner, font, beh + beh + " " + beh + beh, css), beh);
        return glyphs[1].x - glyphs[0].x;
    };
    Expect.near(step("letter-spacing: 10px"), 35, "letter-spacing");
    Expect.near(step("width: 300px; text-align: justify-all; text-justify: inter-character"), 35, "justification");
});

suite.test("letter-spacing", "percentages inherit intact, em lengths do not", (runner) => {
    const step = (css) => {
        const page = text.page(runner, "<b>aaa</b>", css, "b { font-size: 40px }");
        return text.glyphs(page, "a")[1].x - text.glyphs(page, "a")[0].x;
    };
    Expect.near(step("letter-spacing: 50%"), 44, "percentage");
    Expect.near(step("letter-spacing: 0.5em"), 34, "em");
    const word = text.page(runner, "<b>a b</b>", "word-spacing: 50%", "b { font-size: 40px }");
    Expect.near(text.between(word, "a", "b"), 68, "word-spacing percentage");
});

suite.test("letter-spacing", "treats a run of atomic inlines as one character and ignores word joiners across boxes", (runner) => {
    const page = text.page(runner, "a<i></i><i></i>b", "letter-spacing: 10px", "i { display: inline-block; width: 10px; height: 10px; background: red }");
    const boxes = page.boxes("#ff0000");
    Expect.near(boxes[0].x0, 22, "before the run");
    Expect.near(boxes[1].x0, 32, "inside the run");
    Expect.near(page.find("b").x, 52, "after the run");
    Expect.near(text.page(runner, "a<b>\u2060</b>b", "letter-spacing: 5px").find("b").x, 17, "format character");
});

suite.test("letter-spacing", "is applied after bidirectional reordering", (runner) => {
    const page = text.page(runner, "ab<b>c<o>d</o></b><o>ef</o>", "letter-spacing: 10px",
        "b { letter-spacing: 20px } o { unicode-bidi: bidi-override; direction: rtl }");
    for (const [first, second, step] of [["a", "b", 22], ["b", "c", 27], ["c", "f", 27], ["f", "e", 22], ["e", "d", 27]]) {
        Expect.near(text.between(page, first, second), step, first + " to " + second);
    }
});

suite.test("letter-spacing", "disables optional ligatures and adds to kerning", (runner) => {
    const width = (content) => text.first(runner, content, "font-family: Sans; letter-spacing: 10px").end;
    Expect.near(width("fi"), width("f") + width("i") + 10, "no ligature");
    const page = text.own(runner, new KernFont(), "AA", "letter-spacing: 10px");
    Expect.near(text.glyphs(page, "A")[1].x, 35, "kerned and spaced");
});

suite.test("word-spacing", "applies to Ethiopic word spaces and not to fixed width spaces", (runner) => {
    const font = new GlyphFont(0x41, 0x1361);
    const step = (spacing) => {
        const glyphs = text.glyphs(text.own(runner, font, "A\u1361A", "word-spacing: " + spacing), "A");
        return glyphs[1].x - glyphs[0].x;
    };
    Expect.near(step("10px") - step("0"), 10, "Ethiopic word space");
    for (const content of ["a\u3000b", "a \u0301b"]) {
        const place = (spacing) => text.japanese(runner, content, "word-spacing: " + spacing).find("b").x;
        Expect.near(place("10px"), place("0"), content.codePointAt(1).toString(16));
    }
});

suite.test("line-padding", "applies to the root inline box, to atomic inlines and adds no justification opportunity", (runner) => {
    Expect.near(text.first(runner, "aa", "line-padding: 6px").x, 6, "root inline box");
    const line = text.page(runner, "aa bb", "width: 100px; line-padding: 6px; text-align: justify-all; text-justify: inter-word").lines()[0];
    Expect.near(line.x, 6, "start");
    Expect.near(line.end, 94, "end");
    const atomic = text.page(runner, "<i></i>", "line-padding: 6px", "i { display: inline-block; width: 10px; height: 10px; background: red }");
    Expect.near(atomic.box("#ff0000").x0, 6, "atomic inline");
});

suite.test("line-padding", "goes to whichever box is innermost at each edge in the specification example", (runner) => {
    const page = text.page(runner, "<s>Here is <e>some text</e></s>", "width: 170px; line-padding: 10px",
        "s { background: blue } e { background: lime }");
    const inner = page.boxes("#00ff00");
    Expect.near(inner[0].x0, 106, "first line start");
    Expect.near(inner[0].x1, 164, "green pads the first line end");
    Expect.near(inner[1].x0, 0, "green pads the second line start");
    Expect.near(inner[1].x1, 68, "and its end");
    Expect.near(page.boxes("#0000ff")[0].x0, 0, "black pads the first line start");
});

suite.test("text-autospace", "spaces numerals and leaves wide forms, punctuation and separated characters alone", (runner) => {
    const gap = (content, css, last = "A", extra = "") => text.between(text.japanese(runner, content, css, "ja", extra), "\u65E5", last);
    Expect.near(gap("\u65E51", "text-autospace: normal", "1"), 22.5, "normal");
    Expect.near(gap("\u65E51", "text-autospace: ideograph-numeric", "1"), 22.5, "ideograph-numeric");
    Expect.near(gap("\u65E51", "text-autospace: ideograph-alpha", "1"), 20, "alpha only");
    Expect.near(gap("\u65E51", "text-autospace: ideograph-numeric ideograph-alpha", "1"), 22.5, "both");
    Expect.near(gap("\u65E5\uFF21", "", "\uFF21"), 20, "fullwidth letter");
    Expect.near(gap("\u65E5\uFF11", "", "\uFF11"), 20, "fullwidth digit");
    Expect.near(gap("\u65E5<b>A</b>", "", "A", "b { padding-left: 1px }"), 21, "padding");
    Expect.near(gap("\u65E5<b>A</b>", "", "A", "b { margin-left: 1px }"), 21, "margin");
    Expect.near(gap("\u65E5\"A", ""), gap("\u65E5\"A", "text-autospace: no-autospace"), "a quote intervenes");
    const dot = text.japanese(runner, "\u30FBA", "text-autospace: normal; text-spacing-trim: space-all");
    Expect.near(dot.find("A").x, 20, "punctuation is not an ideograph");
});

suite.test("text-autospace", "takes its amount from the innermost element holding the boundary", (runner) => {
    const gap = (content, extra) => text.between(text.japanese(runner, content, "", "ja", extra), "\u65E5", "A");
    Expect.near(gap("\u65E5<b>A</b>", "b { font-size: 40px }"), 22.5, "the parent holds the boundary");
    Expect.near(gap("<b>\u65E5A</b>", "b { font-size: 40px }"), 45, "the child holds it");
    Expect.near(gap("\u65E5<b>A</b>", "b { text-autospace: no-autospace }"), 22.5, "the parent decides");
});

suite.test("text-autospace", "works on one line, after reordering, and rejects no-autospace with a keyword", (runner) => {
    Expect.near(text.japanese(runner, "\u65E5A", "width: 22px; line-break: anywhere").find("A").x, 0, "across lines");
    const override = "o { unicode-bidi: bidi-override; direction: rtl }";
    const gap = (value) => text.between(text.japanese(runner, "\u65E5<o>A1</o>", "text-autospace: " + value, "ja", override), "\u65E5", "1");
    Expect.near(gap("ideograph-alpha"), 20, "the visual neighbor is a digit");
    Expect.near(gap("ideograph-numeric"), 22.5, "and it is spaced as one");
    const plain = (value) => text.between(text.japanese(runner, "\u65E5A", "text-autospace: " + value), "\u65E5", "A");
    Expect.near(plain("no-autospace ideograph-alpha"), 22.5, "invalid value");
    assert.ok(plain("auto") >= 19.9, "auto");
});

suite.test("text-autospace", "inserts non-breaking French spacing around colons and guillemets", (runner) => {
    const at = (content, mark) => text.page(runner, content, "text-autospace: punctuation", "", "fr").find(mark).x;
    assert.ok(at("a:", ":") > 13, "colon");
    assert.ok(at("\u00ABa\u00BB", "a") > 13, "after the opening guillemet");
    assert.ok(at("\u00ABa\u00BB", "\u00BB") > at("\u00ABa\u00BB", "a") + 13, "before the closing guillemet");
    assert.equal(text.page(runner, "aa!", "width: 24px; text-autospace: punctuation", "", "fr").lines().length, 1, "non-breaking");
});

suite.test("text-spacing-trim", "collapses each listed pair of adjacent punctuation", (runner) => {
    const at = (content, value = "normal", extra = "") => text.japanese(runner, content, "text-spacing-trim: " + value, "ja", extra).find("\u65E5").x;
    for (const pair of ["\u3014\uFF08", "\u30FB\uFF08", "\u3015\uFF08", "\u3000\uFF08", "\uFF09\u3015", "\uFF09\u30FB", "\uFF09\u3000", "\uFF1A\uFF08"]) {
        const label = pair.codePointAt(0).toString(16) + " " + pair.codePointAt(1).toString(16);
        Expect.near(at(pair + "\u65E5"), 30, label);
        Expect.near(at(pair + "\u65E5", "space-all"), 40, "space-all " + label);
    }
    Expect.near(at("\uFF08\u65E5\uFF08\u65E5"), 20, "punctuation that is not adjacent");
    const large = "b { font-size: 40px }";
    Expect.near(at("<b>\uFF09</b>\uFF08\u65E5", "normal", large), 50, "after a larger closing mark");
    Expect.near(at("\uFF09<b>\uFF08</b>\u65E5", "normal", large), 50, "before a larger opening mark");
});

suite.test("text-spacing-trim", "collapses beside narrow brackets, trims middle dots only under trim-all and trims line ends", (runner) => {
    const before = (content, value) => text.japanese(runner, content, "text-spacing-trim: " + value);
    const step = (content, first, second, value) => text.between(before(content, value), first, second);
    Expect.near(step("(\uFF08\u65E5", "(", "\u65E5", "space-all") - step("(\uFF08\u65E5", "(", "\u65E5", "normal"), 10,
        "after a narrow opening bracket");
    Expect.near(step("\u65E5\uFF09)", "\u65E5", ")", "space-all") - step("\u65E5\uFF09)", "\u65E5", ")", "normal"), 10,
        "before a narrow closing bracket");
    Expect.near(before("\u30FB\u65E5", "normal").find("\u65E5").x, 20, "middle dot");
    Expect.near(before("\u30FB\u65E5", "trim-all").find("\u65E5").x, 10, "middle dot under trim-all");
    const place = (value) => text.japanese(runner, "\u65E5\u3002", "width: 100px; text-align: right; text-spacing-trim: " + value).find("\u65E5").x;
    Expect.near(place("trim-both"), 70, "trim-both");
    for (const value of ["normal", "trim-start", "space-first", "space-all"]) {
        Expect.near(place(value), 60, value);
    }
});

suite.test(["text-spacing-trim", "text-indent", "hanging-punctuation"], "set the three Japanese paragraph starts", (runner) => {
    const at = (css) => text.japanese(runner, "\u300C\u65E5", "text-indent: 20px; " + css).find("\u65E5").x;
    Expect.near(at("text-spacing-trim: trim-both"), 30, "flush with the indent");
    Expect.near(at("text-spacing-trim: space-all"), 40, "full width");
    Expect.near(at("text-spacing-trim: trim-both; hanging-punctuation: first"), 20, "hung in the indent");
});

suite.test("text-spacing-trim", "shapes across boxes unless spacing, alignment or isolation separates them", (runner) => {
    const font = new KernFont();
    const step = (css) => {
        const page = text.own(runner, font, "A<b>A</b>", "", "b { " + css + " }");
        return text.glyphs(page, "A")[1].x;
    };
    Expect.near(step(""), 25, "no change");
    Expect.near(step("color: red"), 25, "color only");
    Expect.near(step("text-decoration: underline"), 25, "decoration only");
    Expect.near(step("padding-left: 1px"), 36, "padding");
    Expect.near(step("margin-left: 1px"), 36, "margin");
    Expect.near(step("border-left: 1px solid"), 36, "border");
    Expect.near(step("vertical-align: 10px"), 35, "vertical-align");
    Expect.near(step("unicode-bidi: isolate"), 35, "bidi isolation");
});

suite.test("text-indent", "follows the direction, resolves percentages in layout and needs a length", (runner) => {
    Expect.near(text.page(runner, "aa", "width: 100px; direction: rtl; text-indent: 20px").find("aa").end, 80, "right to left");
    Expect.near(text.page(runner, "aaaa", "width: max-content; text-indent: 50%").find("aaaa").x, 24, "percentage in layout");
    Expect.near(text.first(runner, "aa", "text-indent: hanging").x, 0, "keyword alone");
    Expect.near(text.first(runner, "aa", "text-indent: each-line hanging 20px").x, 0, "any order");
});

suite.test("text-indent", "each-line and hanging follow forced and soft breaks", (runner) => {
    const starts = (content, value) => text.page(runner, content, "width: 100px; white-space: pre-line; text-indent: " + value).lines()
        .map((line) => Math.round(line.x));
    assert.deepEqual(starts("aa bb cc dd\nee", "20px each-line"), [20, 0, 20], "soft and forced");
    assert.deepEqual(starts("aa bb\ncc dd ee ff", "20px hanging each-line"), [0, 0, 20], "inverted");
});

suite.test("hanging-punctuation", "leaves hanging marks out of intrinsic sizes", (runner) => {
    const width = (content, value, size) => text.page(runner, content,
        "background: red; width: " + size + "; hanging-punctuation: " + value).box("#ff0000").width;
    Expect.near(width("\u201Cab", "first", "max-content"), 24, "max-content");
    Expect.near(width("\u201Cab", "first", "min-content"), 24, "min-content");
    Expect.near(width("ab.", "force-end", "max-content"), 24, "force-end");
    Expect.near(width("ab.", "allow-end", "max-content"), 36, "allow-end counts for max-content");
    Expect.near(width("ab.", "allow-end", "min-content"), 24, "and not for min-content");
});

suite.test("hanging-punctuation", "pushes a forced mark out of a justified line and lets an allowed one fit", (runner) => {
    const end = (value) => text.page(runner, "aa bb. cc dd", "width: 72px; text-align: justify; hanging-punctuation: " + value).lines()[0].end;
    Expect.near(end("force-end"), 84, "force-end");
    Expect.near(end("allow-end"), 72, "allow-end");
});

suite.test("hanging-punctuation", "hangs one mark of each listed kind at an edge", (runner) => {
    const line = (content, value) => text.page(runner, content, "width: 100px; text-align: right; hanging-punctuation: " + value).lines()[0];
    for (const mark of ["(", "\u201C", "\u2019", "'", "\""]) {
        Expect.near(text.first(runner, mark + "ab", "hanging-punctuation: first").x, -12, "first " + mark);
    }
    for (const mark of [")", "\u201D", "\u201C", "'", "\""]) {
        Expect.near(line("ab" + mark, "last").end, 112, "last " + mark);
    }
    Expect.near(line("ab,", "force-end").end, 112, "comma");
    Expect.near(line("ab..", "force-end").end, 112, "only one");
    Expect.near(line("ab.", "force-end allow-end").end, 100, "force-end and allow-end exclude each other");
    Expect.near(line("\u201Cab.", "first force-end last").end, 112, "all three");
    Expect.near(line("<b>ab.</b>", "force-end").end, 112, "an inline box without border");
    Expect.near(text.page(runner, "<b>ab.</b>", "width: 100px; text-align: right; hanging-punctuation: force-end",
        "b { border-right: 4px solid }").lines()[0].end, 96, "border");
});

suite.test("hanging-punctuation", "hangs ideographic stops, commas and spaces", (runner) => {
    const at = (content, value) => text.japanese(runner, content,
        "width: 100px; text-align: right; text-spacing-trim: space-all; hanging-punctuation: " + value).find("\u65E5").x;
    for (const mark of ["\u3001", "\u3002", "\uFF0C", "\uFF0E", "\uFE50", "\uFE51", "\uFE52", "\uFF61", "\uFF64"]) {
        Expect.near(at("\u65E5" + mark, "force-end"), 80, mark.codePointAt(0).toString(16));
    }
    Expect.near(text.japanese(runner, "\u3000\u65E5", "hanging-punctuation: first").find("\u65E5").x, 0, "ideographic space");
});

suite.test("hanging-punctuation", "hangs at the first and last formatted lines only", (runner) => {
    const first = text.page(runner, "\u201Caa \u201Cbb", "width: 48px; hanging-punctuation: first").lines();
    Expect.near(first[0].x, -12, "first line");
    Expect.near(first[1].x, 0, "second line");
    const last = text.page(runner, "aa\u201D bb\u201D", "width: 36px; text-align: right; hanging-punctuation: last").lines();
    Expect.near(last[0].end, 36, "earlier line");
    Expect.near(last[1].end, 48, "last line");
    const kept = text.page(runner, "ab. \ncd", "width: 100px; text-align: right; white-space: pre-wrap; hanging-punctuation: force-end");
    Expect.near(kept.find("a").x, 52, "a mark before a space that does not hang");
});

suite.test(["text-align", "text-indent"], "follow the direction of each line under plaintext", (runner) => {
    const css = "width: 200px; direction: rtl; unicode-bidi: plaintext; white-space: pre";
    const lines = text.page(runner, "123\nabc\n456", css).lines();
    Expect.near(lines[0].end, 200, "a first line without strong characters follows the block");
    Expect.near(lines[1].x, 0, "a left to right paragraph");
    Expect.near(lines[2].x, 0, "a neutral line follows the preceding one");
    Expect.near(text.page(runner, "abc", css + "; text-indent: 20px").find("abc").x, 20, "indentation");
});

suite.test("text-group-align", "includes block descendants and skips independent formatting contexts", (runner) => {
    const at = (content, css, extra = "") => text.page(runner, content, "width: 100px; " + css, "d, e { display: block } " + extra);
    const grouped = at("<d>aaaa</d><d>bb</d>", "text-group-align: center");
    Expect.near(grouped.find("aaaa").x, 26, "widest");
    Expect.near(grouped.find("bb").x, 26, "other block");
    const apart = at("<d>aaaa</d><e>bbbbbbbb</e>", "text-group-align: center", "e { display: flow-root }");
    Expect.near(apart.find("aaaa").x, 26, "the independent context is skipped");
    Expect.near(apart.find("bbbbbbbb").x, 0, "and not padded");
    Expect.near(at("aa", "text-group-align: center; text-align: right").find("aa").end, 62, "text alignment applies inside");
});
