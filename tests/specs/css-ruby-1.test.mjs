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
import { SpecSuite } from "../support/SpecSuite.mjs";

class Ruby {
    page(runner, body, css = "") {
        return runner.render({
            xml: "<r><p>" + body + "</p></r>",
            css: "p { display: block; margin-top: 100px } u { display: ruby } rb { display: ruby-base } rt { display: ruby-text; font-size: 10px; "
                + "line-height: 10px } " + css
        }).page();
    }
}

const suite = new SpecSuite("css-ruby-1");
const ruby = new Ruby();
const WIDE = "<u><rb>AB</rb><rt>abcdefgh</rt></u>";
const PAIRS = "<u><rb>A</rb><rt>x</rt><rb>B</rb><rt>yyyyyy</rt></u>";

suite.test("ruby-position", "puts the annotation over or under the base", (runner) => {
    const offset = (value) => {
        const page = ruby.page(runner, "<u><rb>AB</rb><rt>cd</rt></u>", "u { ruby-position: " + value + " }");
        return page.find("cd").y - page.find("AB").y;
    };
    assert.ok(offset("over") < -10, "over");
    assert.ok(offset("under") > 0, "under");
    assert.ok(offset("alternate") < -10, "the first level is over");
});

suite.test("ruby-position", "alternates annotation levels and can set them between characters", (runner) => {
    const levels = (value) => {
        const page = ruby.page(runner, "<u><rb>AB</rb><v><rt>cd</rt></v><v><rt>ef</rt></v></u>",
            "v { display: ruby-text-container } u { ruby-position: " + value + " }");
        return [page.find("cd").y - page.find("AB").y, page.find("ef").y - page.find("AB").y];
    };
    const over = levels("alternate");
    assert.ok(over[0] < 0 && over[1] > 0, "alternate starts over");
    const under = levels("alternate under");
    assert.ok(under[0] > 0 && under[1] < 0, "alternate under starts under");
    const stacked = levels("over");
    assert.ok(stacked[1] < stacked[0] && stacked[0] < 0, "levels stack outward");
    const side = ruby.page(runner, "<u><rb>AB</rb><rt>cd</rt></u>", "u { ruby-position: inter-character }");
    assert.ok(side.find("c").x >= 23.5, "to the right of the base");
    assert.ok(side.find("d").y > side.find("c").y, "written downwards");
});

suite.test("ruby-align", "distributes the narrower of base and annotation", (runner) => {
    const at = (value, annotation = "a b") => {
        const page = ruby.page(runner, "<u><rb>ABCDEFGH</rb><rt>" + annotation + "</rt></u>",
            "rt { text-justify: inter-word } u { ruby-align: " + value + " }");
        return [page.find("a").x, page.find("b").x + 6];
    };
    // A 96px base with an 18px annotation that has one justification opportunity.
    const [start, startEnd] = at("start");
    Expect.near(start, 0, "start");
    Expect.near(startEnd, 18, "start packs");
    Expect.near(at("center")[0], 39, "center");
    Expect.near(at("space-between")[0], 0, "space-between starts at the start");
    Expect.near(at("space-between")[1], 96, "space-between reaches the end");
    Expect.near(at("space-around")[0], 19.5, "space-around puts half a share before");
    Expect.near(at("space-around")[1], 76.5, "and half after");
    Expect.near(at("space-between", "ab")[0], 42, "no opportunity means centred");
});

suite.test("ruby-merge", "keeps annotations paired or merges them", (runner) => {
    const at = (value) => ruby.page(runner, PAIRS, "u { ruby-merge: " + value + " }");
    const separate = at("separate");
    Expect.near(separate.find("B").x, separate.find("y").x + 12, "B stays under its own annotation");
    Expect.near(separate.find("y").x - separate.find("x").end, 3, "each annotation is centred over its base");
    const merged = at("merge");
    Expect.near(merged.find("y").x, merged.find("x").end, "the annotations are set as one run");
    const fitting = "<u><rb>AB</rb><rt>x</rt><rb>CD</rb><rt>y</rt></u>";
    const paired = (value) => ruby.page(runner, fitting, "u { ruby-merge: " + value + " }");
    Expect.near(paired("auto").find("y").x, paired("separate").find("y").x, "auto is separate when everything fits");
});

suite.test("ruby-position", "adds leading only when the line height cannot hold the annotation", (runner) => {
    const pitch = (height) => {
        const page = ruby.page(runner, "<u><rb>AB</rb><rt>cd</rt></u> <u><rb>EF</rb><rt>gh</rt></u>",
            "p { width: 24px; line-height: " + height + " }");
        return page.find("EF").y - page.find("AB").y;
    };
    Expect.near(pitch("40px"), 40, "annotations do not add to a tall line");
    assert.ok(pitch("20px") >= 29.5, "ruby on consecutive lines does not overlap");
});

suite.test("ruby-position", "keeps a base and its annotation on one line and pairs text outside a base box", (runner) => {
    const wrapped = ruby.page(runner, "aaaa <u><rb>BB</rb><rt>cd</rt></u>", "p { width: 66px }");
    Expect.near(wrapped.find("BB").x, 0, "the base wraps whole");
    Expect.near(wrapped.find("cd").x, wrapped.find("BB").x + 6, "with its annotation centred over it");
    const anonymous = ruby.page(runner, "<u>AB<rt>cd</rt></u>");
    assert.ok(anonymous.find("cd").y < anonymous.find("AB").y - 10, "an anonymous base is made");
});

suite.test("display", "makes a block box around the ruby and anonymous boxes for the missing parts", (runner) => {
    const block = ruby.page(runner, "xx<u><rb>AB</rb><rt>cd</rt></u>", "u { display: block ruby }");
    assert.ok(block.find("AB").y > block.find("xx").y, "a block of its own");
    Expect.near(block.find("cd").x, 6, "with the ruby inside");
    const loose = ruby.page(runner, "<rb>AB</rb><rt>cd</rt>");
    assert.ok(loose.find("cd").y < loose.find("AB").y - 10, "a ruby container is made around stray parts");
    const span = ruby.page(runner, "<u><rb>A</rb><rb>B</rb><v>xy</v></u>", "v { display: ruby-text-container; font-size: 10px }");
    Expect.near(span.find("xy").x, 6, "a sole anonymous annotation spans all the bases");
});

suite.test("display", "trims white space at the ends and keeps it between bases", (runner) => {
    const trimmed = ruby.page(runner, "x<u> <rb>AB</rb> <rt>cd</rt> </u>y");
    Expect.near(trimmed.find("AB").x, 12, "no space before");
    Expect.near(trimmed.find("y").x, 36, "none after or between levels");
    const spaced = ruby.page(runner, "<u><rb>W</rb> <rb>V</rb><rt>a</rt> <rt>b</rt></u>");
    Expect.near(spaced.find("V").x, 24, "inter-base white space");
});

suite.test("display", "keeps pairing for a collapsed annotation but not for a removed one", (runner) => {
    const body = "<u><rb>AAAA</rb><rb>BBBB</rb><rb>CCCC</rb><rt>a</rt><m>b</m><rt>c</rt></u>";
    const collapsed = ruby.page(runner, body, "m { display: ruby-text; visibility: collapse; font-size: 10px }");
    assert.equal(collapsed.text().includes("b"), false, "not visible");
    Expect.near(collapsed.find("c").x, 117, "the third annotation stays on the third base");
    const removed = ruby.page(runner, body, "m { display: none }");
    Expect.near(removed.find("c").x, 69, "it moves to the second base");
    const narrow = ruby.page(runner, "<u><rb>A</rb><rt>longlong</rt></u>z", "rt { visibility: collapse }");
    Expect.near(narrow.find("z").x, 12, "a hidden annotation takes no room");
});

suite.test("display", "hides an annotation equal to its base unless merged", (runner) => {
    const count = (css) => ruby.page(runner, "<u><rb>ri</rb><rt>ri</rt></u>", css).glyphs()
        .filter((glyph) => glyph.text.toLowerCase() === "r").length;
    assert.equal(count(""), 1, "auto-hidden");
    assert.equal(count("rb { text-transform: uppercase }"), 1, "compared before text-transform");
    assert.equal(count("u { ruby-merge: merge }"), 2, "merging disables hiding");
});

suite.test("display", "breaks a line between bases and keeps each annotation with its base", (runner) => {
    const page = ruby.page(runner, "<u><rb>one</rb> <rb>two</rb><rt>1</rt> <rt>2</rt></u>", "p { width: 48px; line-height: 40px }");
    Expect.near(page.find("two").x, 0, "the space goes at the break");
    assert.ok(page.find("two").y > page.find("one").y);
    Expect.near(page.find("2").x, 15, "its annotation went with it");
});

suite.test("display", "ignores line-height on annotations and margins on their containers", (runner) => {
    const body = "<u><rb>AB</rb><v><rt>cd</rt></v></u>";
    const container = "v { display: ruby-text-container } ";
    const plain = ruby.page(runner, body, container + "p { line-height: 60px }");
    const tall = ruby.page(runner, body, container + "p { line-height: 60px } rt { line-height: 100px }");
    Expect.near(tall.find("cd").y, plain.find("cd").y, "line-height");
    const pushed = ruby.page(runner, body, container + "p { line-height: 60px } v { margin-left: 30px; padding-left: 10px }");
    Expect.near(pushed.find("cd").x, plain.find("cd").x, "margin and padding");
});

suite.test("direction", "orders the ruby columns and their annotations", (runner) => {
    const page = ruby.page(runner, "<u><rb>A</rb><rb>B</rb><rt>x</rt><rt>y</rt></u>", "u { direction: rtl }");
    assert.ok(page.find("B").x < page.find("A").x, "bases run right to left");
    assert.ok(page.find("y").x < page.find("x").x, "with their annotations");
});

suite.test("ruby-position", "is inherited and takes no space between lines in vertical-align", (runner) => {
    const under = ruby.page(runner, "<u><rb>AB</rb><rt>cd</rt></u>", "p { ruby-position: under }");
    assert.ok(under.find("cd").y > under.find("AB").y, "inherited");
    const shifted = ruby.page(runner, "xx<u><rb>AB</rb><rt>cd</rt></u>", "rb { vertical-align: top; font-size: 10px }");
    Expect.near(shifted.find("AB").y, shifted.find("xx").y, "line-relative values are ignored on bases");
});

suite.test("ruby-align", "is inherited and ignores text without justification opportunities", (runner) => {
    const inherited = ruby.page(runner, "<u><rb>ABCDEF</rb><rt>cd</rt></u>", "p { ruby-align: start }");
    Expect.near(inherited.find("cd").x, 0, "from the block");
    const latin = ruby.page(runner, "<u><rb>ABCDEF</rb><rt>cd</rt></u>", "rt { ruby-align: space-between }");
    Expect.near(latin.find("cd").x, 30, "no opportunity, so centred");
    const spaced = ruby.page(runner, "<u><rb>ABCDEF</rb><rt>c d</rt></u>", "rt { ruby-align: space-between }");
    Expect.near(spaced.find("c").x, 0, "first word at the start");
    Expect.near(spaced.find("d").end, 72, "last word at the end");
});

suite.test("ruby-align", "takes the container value for a merged annotation", (runner) => {
    const page = ruby.page(runner, "<u><rb>AAAA</rb><rb>BBBB</rb><v><rt>a</rt><rt>b</rt></v></u>",
        "v { display: ruby-text-container; ruby-merge: merge; ruby-align: start } rt { ruby-align: center }");
    Expect.near(page.find("a").x, 0, "at the start of the container");
    Expect.near(page.find("b").x, 6, "joined to the next");
});

suite.test("text-decoration", "does not reach annotations and covers the added space from an ancestor only", (runner) => {
    const body = "<u><rb>A</rb><rt>xxxxxxxx</rt></u>";
    const line = "text-decoration: underline #ff0000";
    const around = ruby.page(runner, body, "p { " + line + " }").ink("#ff0000");
    Expect.near(around.x0, 0, "the whole base container, left", 0.6);
    Expect.near(around.x1, 48, "and right", 0.6);
    assert.ok(around.y1 - around.y0 < 3, "one line: none on the annotation");
    const own = ruby.page(runner, body, "rb { " + line + " }").ink("#ff0000");
    Expect.near(own.x0, 18, "only the base content, left", 0.6);
    Expect.near(own.x1, 30, "and right", 0.6);
});

suite.test("text-decoration", "is drawn across a container and between its boxes", (runner) => {
    const page = ruby.page(runner, "<u><rb>AAAA</rb><rb>BBBB</rb><v><rt>x</rt><rt>y</rt></v></u>",
        "v { display: ruby-text-container; text-decoration: underline #ff0000 }");
    const found = page.ink("#ff0000");
    assert.ok(found.x0 <= 21.6 && found.x1 >= 74.4, "under both annotations");
    Expect.color(page.colorAt(48, (found.y0 + found.y1) / 2), "#ff0000", "and between them");
});

suite.test("text-decoration", "keeps a base overline between the base and its annotation", (runner) => {
    const page = ruby.page(runner, "<u><rb>AB</rb><rt>cd</rt></u>", "p { text-decoration: overline #ff0000 }");
    const found = page.ink("#ff0000");
    assert.ok(page.find("cd").y <= found.y0 + 1, "the annotation sits above the line");
    assert.ok(found.y1 < page.find("AB").y, "which is above the base baseline");
});

suite.test("ruby-overhang", "is inherited", (runner) => {
    const page = ruby.page(runner, "x<u><rb>A</rb><rt>abcdefgh</rt></u>y", "p { ruby-overhang: none }");
    Expect.near(page.find("y").x, 60, "the neighbour stays outside the annotation");
});

suite.test("display", "inlinifies block boxes and takes floated or positioned annotations out of the ruby", (runner) => {
    const inner = ruby.page(runner, "<u><rb>A<m>B</m></rb><rt>x</rt></u>", "m { display: block }");
    Expect.near(inner.find("B").y, inner.find("A").y, "a block child is inlinified");
    const floated = ruby.page(runner, "<u><rb>AB</rb><rt>cd</rt></u>", "rt { float: right }");
    Expect.near(floated.find("cd").end, 400, "a floated annotation is a block float");
    const positioned = ruby.page(runner, "<u><rb>AB</rb><rt>cd</rt></u>", "rt { position: absolute; top: 0; right: 0 }");
    Expect.near(positioned.find("cd").end, 400, "and so is a positioned one");
    const block = ruby.page(runner, "<u><rb>AB</rb><rt>cd</rt></u>", "u { display: block ruby; background: #ff0000 }");
    Expect.near(block.box("#ff0000").width, 400, "the properties apply to the principal box");
});

suite.test("display", "keeps white space between segments and inside bases, and converts forced breaks", (runner) => {
    const segments = ruby.page(runner, "<u><rb>AB</rb><rt>1</rt> <rb>CD</rb><rt>2</rt></u>");
    Expect.near(segments.find("CD").x, 36, "inter-segment white space");
    const annotated = ruby.page(runner, "<u><rb>Aer</rb><rb> </rb><rb>Gai</rb><rt>x</rt><rt>-</rt><rt>y</rt></u>");
    Expect.near(annotated.find("Gai").x, 48, "annotated white space is kept");
    Expect.near(annotated.find("-").x, 39, "with its annotation over it");
    const forced = ruby.page(runner, "<u><rb>AB</rb><rt>c&#10;d</rt></u>", "rt { white-space: pre }");
    Expect.near(forced.find("d").y, forced.find("c").y, "no forced break in an annotation");
});

suite.test("display", "compares the text content before white space processing to hide an annotation", (runner) => {
    const count = (body) => ruby.page(runner, body).glyphs().filter((glyph) => glyph.text === "r").length;
    assert.equal(count("<u><rb>r<i>i</i></rb><rt>ri</rt></u>"), 1, "elements are ignored");
    assert.equal(count("<u><rb>r i</rb><rt>r  i</rt></u>"), 2, "spaces differ before collapsing");
});

suite.test("display", "pairs missing bases, missing annotations and missing containers", (runner) => {
    const extra = ruby.page(runner, "<u><rb>A</rb><rt>x</rt><rt>y</rt></u>z", "u { ruby-overhang: none }");
    Expect.near(extra.find("y").x, 12, "an empty base takes the extra annotation");
    Expect.near(extra.find("z").x, 18, "and has its width");
    const single = ruby.page(runner, "<u><rb>AAAA</rb><rb>BBBB</rb><rt>c</rt></u>");
    Expect.near(single.find("c").x, 21, "an element annotation does not span");
    const leading = ruby.page(runner, "<u><v><rt>cd</rt></v><rb>AB</rb></u>",
        "v { display: ruby-text-container } u { ruby-overhang: none }");
    Expect.near(leading.find("AB").x, 12, "an empty base container goes before a first annotation container");
    const two = ruby.page(runner, "<u><b><rb>AB</rb></b><b><rb>CD</rb></b><v><rt>x</rt></v></u>",
        "b { display: ruby-base-container } v { display: ruby-text-container }");
    Expect.near(two.find("x").x, 33, "the annotations belong to the second base container");
});

suite.test("ruby-merge", "separates merged sequences at a hidden annotation and is inherited", (runner) => {
    const hidden = ruby.page(runner, "<u><rb>AAAA</rb><rb>BBBB</rb><rb>CCCC</rb><rt>a</rt><m>b</m><rt>c</rt></u>",
        "m { display: ruby-text; visibility: collapse; font-size: 10px } u { ruby-merge: merge }");
    Expect.near(hidden.find("a").x, 21, "the first sequence");
    Expect.near(hidden.find("c").x, 117, "the second");
    const inherited = ruby.page(runner, PAIRS, "p { ruby-merge: merge }");
    Expect.near(inherited.find("y").x, inherited.find("x").end, "from the block");
    const invalid = ruby.page(runner, PAIRS, "u { ruby-merge: both }");
    Expect.near(invalid.find("B").x, invalid.find("y").x + 12, "an invalid value leaves separate");
});

suite.test("ruby-merge", "keeps merged annotations with their bases across lines", (runner) => {
    const page = ruby.page(runner, "<u><rb>one</rb> <rb>two</rb><rt>1111</rt> <rt>2222</rt></u>",
        "p { width: 48px; line-height: 40px } u { ruby-merge: merge }");
    assert.ok(page.find("two").y > page.find("one").y, "the bases break");
    assert.ok(page.find("2222").y > page.find("one").y && page.find("2222").y < page.find("two").y,
        "the second annotation goes with the second base");
});

suite.test("display", "distributes the excess of a spanning annotation equally", (runner) => {
    const page = ruby.page(runner, "<u><rb>A</rb><rb>B</rb><v>abcdefgh</v></u>",
        "v { display: ruby-text-container; font-size: 10px; line-height: 10px } u { ruby-overhang: none }");
    Expect.near(page.find("A").x, 6, "first column grows by half");
    Expect.near(page.find("B").x, 30, "so does the second");
});

suite.test("ruby-position", "places inter-character annotations to the right of their bases", (runner) => {
    const side = "u { ruby-position: inter-character } ";
    const spaced = ruby.page(runner, "<u><rb>A</rb> <rb>B</rb><rt>x</rt> <rt>y</rt></u>", side);
    assert.ok(spaced.find("x").x >= 11.5 && spaced.find("x").x < 22, "before the inter-base white space");
    Expect.near(spaced.find("B").x, 34, "base, annotation, space, base");
    const spanning = ruby.page(runner, "<u><rb>A</rb><rb>B</rb><v>x</v></u>",
        side + "v { display: ruby-text-container; font-size: 10px; line-height: 10px }");
    assert.ok(spanning.find("x").x >= 23.5, "after the rightmost base");
    const levels = ruby.page(runner, "<u><rb>A</rb><v><rt>x</rt></v><w><rt>y</rt></w></u>",
        side + "v, w { display: ruby-text-container }");
    assert.ok(levels.find("x").x >= 11.5 && levels.find("y").x > levels.find("x").x, "levels stack rightwards");
    const aligned = (value) => ruby.page(runner, "<u><rb>A</rb><rt>c</rt></u>", side + "rt { ruby-align: " + value + " }").find("c").y;
    assert.ok(aligned("start") < aligned("center"), "start aligns with the top of the base");
});

suite.test("ruby-position", "resolves inter-character in vertical text and alternate after it", (runner) => {
    const at = (value) => {
        const page = ruby.page(runner, "<u><rb>AB</rb><rt>cd</rt></u>",
            "p { writing-mode: vertical-rl } u { ruby-position: " + value + " }");
        return [page.find("c").x - page.find("A").x, page.find("c").y - page.find("A").y];
    };
    Expect.near(at("inter-character")[0], at("over")[0], "the same as over, across");
    Expect.near(at("inter-character")[1], at("over")[1], "and along the line");
    const after = ruby.page(runner, "<u><rb>AB</rb><v><rt>x</rt></v><w><rt>y</rt></w></u>",
        "v, w { display: ruby-text-container } v { ruby-position: inter-character } w { ruby-position: alternate }");
    assert.ok(after.find("y").y < after.find("AB").y, "the first interlinear level is over");
    const levels = (value) => {
        const page = ruby.page(runner, "<u><rb>AB</rb><v><rt>cd</rt></v><v><rt>ef</rt></v></u>",
            "v { display: ruby-text-container } u { ruby-position: " + value + " }");
        return [page.find("cd").y < page.find("AB").y, page.find("ef").y < page.find("AB").y];
    };
    assert.deepEqual(levels("alternate over"), [true, false], "alternate over");
    assert.deepEqual(levels("over under"), [true, false], "an invalid value leaves alternate");
});

suite.test("display", "styles bases and annotations as inline boxes", (runner) => {
    const body = "<u><rb>AB</rb><rt>cd</rt></u>";
    const padded = ruby.page(runner, body, "rt { padding-left: 30px } u { ruby-overhang: none }");
    Expect.near(padded.find("AB").x, 9, "annotation padding widens the column");
    Expect.near(padded.find("cd").x, 30, "and moves its content");
    Expect.near(ruby.page(runner, body, "rb { margin-left: 10px }").find("AB").x, 10, "base margin");
    Expect.near(ruby.page(runner, body, "rb { background: #ff0000 }").box("#ff0000").width, 24, "base background");
    Expect.near(ruby.page(runner, body, "rt { vertical-align: top }").find("cd").y, ruby.page(runner, body).find("cd").y,
        "line-relative values are ignored on annotations");
});

suite.test("display", "breaks only where every level allows it", (runner) => {
    const narrow = "p { width: 48px; line-height: 40px } ";
    const joined = ruby.page(runner, "<u><rb>one</rb><rb>two</rb><rt>1</rt><rt>2</rt></u>", narrow);
    Expect.near(joined.find("two").y, joined.find("one").y, "no opportunity between the bases");
    const spanned = ruby.page(runner, "<u><rb>one</rb> <rb>two</rb><v>x</v></u>", narrow + "v { display: ruby-text-container }");
    Expect.near(spanned.find("two").y, spanned.find("one").y, "bases under one annotation");
    const within = "<u><rb>aaa bbb</rb><rt>ccc ddd</rt></u>";
    const broken = ruby.page(runner, within, narrow);
    assert.ok(broken.find("bbb").y > broken.find("aaa").y, "inside a base");
    const whole = ruby.page(runner, within, narrow + "rt { white-space: nowrap }");
    Expect.near(whole.find("bbb").y, whole.find("aaa").y, "not when the annotation forbids it");
});

suite.test("direction", "orders segments, bases and merged annotations by their containers", (runner) => {
    const pair = "<u><rb>A</rb><rb>B</rb><v><rt>x</rt><rt>y</rt></v></u>";
    const container = "v { display: ruby-text-container; direction: rtl } ";
    const ignored = ruby.page(runner, pair, container);
    assert.ok(ignored.find("x").x < ignored.find("y").x, "ignored on a container of separate annotations");
    const merged = ruby.page(runner, pair, container + "v { ruby-merge: merge }");
    assert.ok(merged.find("y").x < merged.find("x").x, "orders merged annotations");
    const segments = ruby.page(runner, "<u><rb>AB</rb><rt>1</rt><rb>CD</rb><rt>2</rt></u>", "u { direction: rtl }");
    assert.ok(segments.find("CD").x < segments.find("AB").x, "segments follow the ruby container");
    const based = ruby.page(runner, "<u><b><rb>A</rb><rb>B</rb></b><v><rt>x</rt><rt>y</rt></v></u>",
        "b { display: ruby-base-container; direction: ltr } v { display: ruby-text-container } u { direction: rtl }");
    assert.ok(based.find("A").x < based.find("B").x, "bases follow the base container");
    assert.ok(based.find("x").x < based.find("y").x, "and take their annotations");
});

suite.test("ruby-align", "starts as space-around and applies to bases", (runner) => {
    const body = "<u><rb>XY</rb><rt>abcdefgh</rt></u>";
    const base = (css) => ruby.page(runner, body, "u { ruby-overhang: none } " + css).find("XY").x;
    Expect.near(base("rb { ruby-align: start }"), 0, "start");
    Expect.near(base("rb { ruby-align: center }"), 12, "center");
    Expect.near(base(""), 12, "no opportunity under the initial value");
    Expect.near(base("rb { ruby-align: start; ruby-align: left }"), 0, "an invalid value is dropped");
    const spaced = ruby.page(runner, "<u><rb>ABCDEFGH</rb><rt>a b</rt></u>", "rt { text-justify: inter-word }");
    Expect.near(spaced.find("a").x, 19.5, "the initial value is space-around");
});

suite.test("ruby-overhang", "does not let annotations collide", (runner) => {
    const page = ruby.page(runner, "<u><rb>A</rb><rt>abcdefg</rt></u><u><rb>B</rb><rt>ijklmnop</rt></u>");
    assert.ok(page.find("ijklmnop").x >= page.find("abcdefg").end - 0.5, "one annotation after the other");
});

suite.test("ruby-overhang", "lets the annotation extend over the text beside it", (runner) => {
    const after = (value) => ruby.page(runner, "xx" + WIDE + "xx", "u { ruby-overhang: " + value + " }").lines().pop().glyphs
        .filter((glyph) => glyph.text === "x")[2].x;
    Expect.near(after("none"), 24 + 48, "none reserves the annotation width");
    // Whether and how far to overhang is the user agent's choice under auto.
    assert.ok(after("auto") <= 72.5 && after("auto") >= 23.5, "auto may only close up");
});
