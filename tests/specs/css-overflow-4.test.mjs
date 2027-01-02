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

const RED = "#ff0000";
const BLUE = "#0000ff";
const WHITE = "#ffffff";
const ELLIPSIS = "\u2026";

class Clamping {
    render(runner, css) {
        return runner.render({
            xml: "<r><c>one&#10;two&#10;three&#10;four&#10;five&#10;six</c><z/></r>",
            css: "c { display: block; white-space: pre; background: " + RED + "; width: 200px } z { display: block; height: 10px; background: " + BLUE
                + " } " + css
        });
    }

    shown(runner, css) {
        return this.render(runner, css).page().strings();
    }

    clipped(runner, css) {
        // The child overflows the container by more than any tested clip margin on all four sides.
        return runner.render({
            xml: "<r><c><a/></c></r>",
            css: "c { display: block; width: 100px; height: 100px; margin: 100px 0 0 100px; overflow: clip } a { display: block; width: 300px;"
                + " height: 300px; margin: 0 0 0 -50px; position: relative; top: -50px; background: " + RED + " } " + css
        }).page();
    }

    extents(page) {
        const reach = (x, y, dx, dy) => {
            let distance = 0;
            while (distance < 60 && page.colorAt(x + dx * (distance + 0.5), y + dy * (distance + 0.5)).join() === "1,0,0") {
                distance++;
            }
            return distance;
        };
        return { top: reach(150, 100, 0, -1), right: reach(200, 150, 1, 0), bottom: reach(150, 200, 0, 1), left: reach(100, 150, -1, 0) };
    }
}

const suite = new SpecSuite("css-overflow-4");
const fixture = new Clamping();
const ALL = ["one", "two", "three", "four", "five", "six"];
const THREE = ["one", "two", "three" + ELLIPSIS];

suite.test("line-clamp", "an integer shows that many lines with an ellipsis and ends the box there", (runner) => {
    const document = fixture.render(runner, "c { line-clamp: 3 }");
    assert.deepEqual(document.page().strings(), THREE);
    Expect.near(document.page().box(RED).height, 60, "box height");
    Expect.near(document.page().box(BLUE).y, 60, "what follows moves up");
    assert.deepEqual(fixture.shown(runner, "c { line-clamp: 1 }"), ["one" + ELLIPSIS], "one line");
    assert.deepEqual(fixture.shown(runner, "c { line-clamp: 8 }"), ALL, "more lines than there are");
    assert.deepEqual(fixture.shown(runner, "c { line-clamp: 6 }"), ALL, "exactly as many, no ellipsis");
    assert.deepEqual(fixture.shown(runner, "c { line-clamp: none }"), ALL, "none");
});

suite.test("line-clamp", "takes a block-ellipsis value and rejects invalid ones", (runner) => {
    assert.deepEqual(fixture.shown(runner, "c { line-clamp: 3 no-ellipsis }"), ["one", "two", "three"], "no-ellipsis");
    assert.deepEqual(fixture.shown(runner, "c { line-clamp: 3 \" more\" }"), ["one", "two", "three more"], "string");
    assert.deepEqual(fixture.shown(runner, "c { line-clamp: 3 auto }"), THREE, "auto");
    for (const value of ["0", "-1", "2.5", "3 3", "clamp"]) {
        assert.deepEqual(fixture.shown(runner, "c { line-clamp: 3; line-clamp: " + value + " }"), THREE, "invalid " + value);
    }
});

suite.test("-webkit-line-clamp", "clamps only a vertical -webkit-box", (runner) => {
    const legacy = "c { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3 }";
    assert.deepEqual(fixture.shown(runner, legacy), THREE, "clamped");
    assert.deepEqual(fixture.shown(runner, "c { display: -webkit-inline-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2 }"),
        ["one", "two" + ELLIPSIS], "inline box");
    assert.deepEqual(fixture.shown(runner, "c { -webkit-line-clamp: 3 }"), ALL, "plain block");
    assert.deepEqual(fixture.shown(runner, "c { display: -webkit-box; -webkit-line-clamp: 3 }"), ALL, "without the orientation");
    assert.deepEqual(fixture.shown(runner, legacy + " c { -webkit-line-clamp: none }"), ALL, "none");
    assert.deepEqual(fixture.shown(runner, legacy + " c { -webkit-line-clamp: 0 }"), THREE, "zero is invalid");
});

suite.test("-webkit-box-orient", "vertical is what lets the legacy clamp apply and horizontal does not", (runner) => {
    const box = "c { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: ";
    assert.deepEqual(fixture.shown(runner, box + "vertical }"), THREE, "vertical");
    assert.deepEqual(fixture.shown(runner, box + "block-axis }"), ALL, "block-axis is not the vertical keyword");
    assert.deepEqual(fixture.shown(runner, box + "horizontal }"), ALL, "horizontal");
    assert.deepEqual(fixture.shown(runner, box + "vertical; -webkit-box-orient: column }"), THREE, "invalid value");
});

suite.test("max-lines", "limits the lines of a box that continues by discarding", (runner) => {
    assert.deepEqual(fixture.shown(runner, "c { continue: discard; max-lines: 3 }"), ["one", "two", "three"], "clamped");
    assert.deepEqual(fixture.shown(runner, "c { max-lines: 3 }"), ALL, "no effect with continue auto");
    assert.deepEqual(fixture.shown(runner, "c { continue: discard; max-lines: none }"), ALL, "none");
    for (const value of ["0", "-1", "1.5"]) {
        assert.deepEqual(fixture.shown(runner, "c { continue: discard; max-lines: 2; max-lines: " + value + " }"), ["one", "two"], "invalid " + value);
    }
});

suite.test("continue", "auto lets content overflow and discard drops what does not fit", (runner) => {
    const height = "c { height: 40px } ";
    assert.deepEqual(fixture.shown(runner, height + "c { continue: auto }"), ALL, "auto");
    assert.deepEqual(fixture.shown(runner, height), ALL, "initial");
    assert.deepEqual(fixture.shown(runner, height + "c { continue: discard }"), ["one", "two"], "discard");
    assert.deepEqual(fixture.shown(runner, height + "c { continue: discard; continue: drop }"), ["one", "two"], "invalid value");
});

suite.test("continue", "discard ends the box after the clamped lines", (runner) => {
    const document = fixture.render(runner, "c { continue: discard; max-lines: 2 }");
    assert.deepEqual(document.page().strings(), ["one", "two"]);
    Expect.near(document.page().box(BLUE).y, 40, "box height follows the clamp");
});

suite.test("continue", "fragments lays the rest out in further boxes of the same element", (runner) => {
    const page = fixture.render(runner, "c { height: 40px; continue: fragments }").page();
    assert.deepEqual(page.strings(), ALL, "nothing is lost");
    Expect.near(page.boxes(RED).length, 3, "three boxes of two lines");
    Expect.near(page.box(BLUE).y, 120, "what follows comes after the last");
});

suite.test(["max-lines", "line-clamp"], "count the lines of one block formatting context, nested clamps included", (runner) => {
    const nested = (css) => runner.render({
        xml: "<r><a>a1&#10;a2<b>b1&#10;b2&#10;b3&#10;b4</b>a3&#10;a4</a></r>", css: "a, b { display: block; white-space: pre } " + css
    }).page().strings();
    assert.deepEqual(nested("a { line-clamp: 5 } b { line-clamp: 2 }"), ["a1", "a2", "b1", "b2" + ELLIPSIS, "a3" + ELLIPSIS], "both clamps");
    assert.deepEqual(nested("a { line-clamp: 3 } b { line-clamp: 2 }"), ["a1", "a2", "b1" + ELLIPSIS], "the outer one comes first");
    assert.deepEqual(nested("a { line-clamp: 3 } b { display: flow-root }"), ["a1", "a2", "b1", "b2", "b3", "b4", "a3" + ELLIPSIS],
        "an independent formatting context is skipped");
});

suite.test("block-ellipsis", "goes after the last wrap opportunity that leaves room for it", (runner) => {
    const shown = runner.render({
        xml: "<r><c>aaaa bbbb cccc</c></r>", css: "c { display: block; width: 120px; line-clamp: 1 \" etc\" }"
    }).page().strings();
    assert.deepEqual(shown, ["aaaa etc"], "a word makes room");
});

suite.test("block-ellipsis", "marks the last shown line", (runner) => {
    const clamp = "c { continue: discard; max-lines: 2; block-ellipsis: ";
    assert.deepEqual(fixture.shown(runner, clamp + "auto }"), ["one", "two" + ELLIPSIS], "auto");
    assert.deepEqual(fixture.shown(runner, clamp + "no-ellipsis }"), ["one", "two"], "no-ellipsis");
    assert.deepEqual(fixture.shown(runner, clamp + "\" etc\" }"), ["one", "two etc"], "string");
    assert.deepEqual(fixture.shown(runner, clamp + "auto; block-ellipsis: dots }"), ["one", "two" + ELLIPSIS], "invalid value");
});

suite.test("overflow-clip-margin", "moves the clip edge outwards from a box edge", (runner) => {
    const all = (value, extra = "") => fixture.extents(fixture.clipped(runner, "c { overflow-clip-margin: " + value + "; " + extra + " }"));
    assert.deepEqual(all("0px"), { top: 0, right: 0, bottom: 0, left: 0 }, "zero");
    assert.deepEqual(all("10px"), { top: 10, right: 10, bottom: 10, left: 10 }, "length");
    const content = fixture.clipped(runner, "c { overflow-clip-margin: content-box; padding: 5px; width: 90px; height: 90px }");
    Expect.color(content.colorAt(102, 150), WHITE, "content box clips the padding");
    Expect.color(content.colorAt(107, 150), RED, "content box shows the content");
    assert.deepEqual(all("border-box 5px", "border: 10px solid transparent; width: 80px; height: 80px"), { top: 5, right: 5, bottom: 5, left: 5 },
        "border box plus length");
    for (const value of ["-5px", "10%", "margin-box", "5px 6px"]) {
        assert.deepEqual(all("10px; overflow-clip-margin: " + value), { top: 10, right: 10, bottom: 10, left: 10 }, "invalid " + value);
    }
});

suite.test("overflow-clip-margin", "has no effect when the box does not clip", (runner) => {
    const found = fixture.extents(fixture.clipped(runner, "c { overflow: hidden; overflow-clip-margin: 20px }"));
    // §3.2: it applies to overflow clip, not to scroll containers.
    assert.deepEqual(found, { top: 0, right: 0, bottom: 0, left: 0 });
});

for (const side of ["top", "right", "bottom", "left"]) {
    suite.test("overflow-clip-margin-" + side, "extends the clip on that side only", (runner) => {
        const found = fixture.extents(fixture.clipped(runner, "c { overflow-clip-margin-" + side + ": 12px }"));
        assert.deepEqual(found, { top: 0, right: 0, bottom: 0, left: 0, [side]: 12 });
    });
}

for (const [property, horizontal, vertical] of [
    ["overflow-clip-margin-block-start", "top", "right"], ["overflow-clip-margin-block-end", "bottom", "left"],
    ["overflow-clip-margin-inline-start", "left", "top"], ["overflow-clip-margin-inline-end", "right", "bottom"]
]) {
    suite.test(property, "extends the side the writing mode gives", (runner) => {
        const none = { top: 0, right: 0, bottom: 0, left: 0 };
        const across = fixture.extents(fixture.clipped(runner, "c { " + property + ": 12px }"));
        assert.deepEqual(across, { ...none, [horizontal]: 12 }, "horizontal-tb");
        const down = fixture.extents(fixture.clipped(runner, "c { writing-mode: vertical-rl; " + property + ": 12px } a { margin: 0 -50px 0 0; top: -50px }"));
        assert.deepEqual(down, { ...none, [vertical]: 12 }, "vertical-rl");
    });
}

suite.test("overflow-clip-margin-block", "extends both block sides", (runner) => {
    const found = fixture.extents(fixture.clipped(runner, "c { overflow-clip-margin-block: 12px }"));
    assert.deepEqual(found, { top: 12, right: 0, bottom: 12, left: 0 });
});

suite.test("overflow-clip-margin-inline", "extends both inline sides", (runner) => {
    const found = fixture.extents(fixture.clipped(runner, "c { overflow-clip-margin-inline: 12px }"));
    assert.deepEqual(found, { top: 0, right: 12, bottom: 0, left: 12 });
});

suite.test("overflow", "clip with visible on one axis keeps the other open", (runner) => {
    const page = fixture.clipped(runner, "c { overflow: clip visible }");
    Expect.color(page.colorAt(150, 210), RED, "below");
    Expect.color(page.colorAt(210, 150), WHITE, "right");
});

class Edges {
    render(runner, css) {
        return runner.render({
            xml: "<r><c>abcdefghijkl</c></r>",
            css: "c { display: block; width: 96px; overflow: hidden; white-space: nowrap } " + css
        }).page();
    }

    shown(page) {
        return page.lines()[0].glyphs.filter((glyph) => !glyph.visible.isEmpty()).map((glyph) => glyph.text).join("");
    }
}

const edges = new Edges();

suite.test("text-overflow", "takes a string, and one value for the end or two for line-left and line-right", (runner) => {
    const at = (value) => edges.shown(edges.render(runner, "c { text-overflow: " + value + " }"));
    assert.equal(at("\"~\""), "abcdefg~", "a string");
    assert.equal(at("\"<\" \">\""), "abcdefg>", "line-right of two");
    assert.equal(edges.shown(edges.render(runner, "c { direction: rtl; text-overflow: \"<\" \">\" }")), "<fghijkl", "line-left of two");
    assert.equal(at("clip ellipsis"), "abcdefg" + ELLIPSIS, "clip on the left only");
    assert.equal(at("ellipsis clip"), "abcdefgh", "clip on the right");
    assert.equal(at("ellipsis; text-overflow: clip clip clip"), "abcdefg" + ELLIPSIS, "three values are invalid");
});

suite.test("text-overflow", "fade and fade() fade the clipped end without an ellipsis", (runner) => {
    for (const value of ["fade", "fade(40px)", "fade(50%)"]) {
        const page = edges.render(runner, "c { text-overflow: " + value + " }");
        assert.equal(edges.shown(page), "abcdefgh", value);
        const last = page.glyphs().filter((glyph) => !glyph.visible.isEmpty()).pop();
        const faded = last.softMask !== null || last.alpha < 1 || last.groups.some((group) => group.softMask !== null);
        assert.ok(faded, value + " makes the end transparent");
    }
});

suite.test("-webkit-line-clamp", "passes the clamp of a -webkit-box to its children", (runner) => {
    const box = "c { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2 } d { display: block; -webkit-line-clamp: 5 }";
    const page = runner.render({ xml: "<r><c><d>one&#10;two&#10;three</d></c></r>", css: "c, d { white-space: pre } " + box }).page();
    assert.deepEqual(page.strings(), ["one", "two" + ELLIPSIS], "the values of the child are ignored");
});

suite.test("continue", "-webkit-discard takes effect only inside a vertical -webkit-box", (runner) => {
    assert.deepEqual(fixture.shown(runner, "c { continue: -webkit-discard; max-lines: 2 }"), ALL, "a plain block");
});

suite.test("max-lines", "has no effect on a multi-column container and is not moved by orphans or widows", (runner) => {
    const columns = fixture.shown(runner, "c { column-count: 2; continue: discard; max-lines: 2 }");
    assert.equal(columns.join(" ").includes("six"), true, "columns are formatting contexts of their own");
    assert.deepEqual(fixture.shown(runner, "c { continue: discard; max-lines: 1; orphans: 3; widows: 3 }"), ["one"], "orphans and widows");
});

suite.test("continue", "discard drops what follows a region break", (runner) => {
    const page = runner.render({
        xml: "<r><c><d>one</d><d>two</d></c></r>", css: "c, d { display: block } c { continue: discard } d { break-after: region }"
    }).page();
    assert.deepEqual(page.strings(), ["one"], "after a forced region break");
});

suite.test(["line-clamp", "block-ellipsis"], "leave intrinsic sizes to the whole content", (runner) => {
    const wide = runner.render({
        xml: "<r><c>ab&#10;abcdefgh</c></r>", css: "c { display: block; white-space: pre; width: max-content; line-clamp: 1; background: " + RED + " }"
    }).page();
    Expect.near(wide.box(RED).width, 96, "discarded lines count");
    const short = runner.render({
        xml: "<r><c>ab&#10;cd</c></r>", css: "c { display: block; white-space: pre; width: max-content; line-clamp: 1 \" etc\"; background: " + RED + " }"
    }).page();
    Expect.near(short.box(RED).width, 24, "the ellipsis does not");
});

suite.test("block-ellipsis", "is aligned with the line, kept out of ::first-line and inherited", (runner) => {
    const right = fixture.render(runner, "c { line-clamp: 1; text-align: right }").page();
    Expect.near(right.lines()[0].end, 200, "measured with the line");
    const first = fixture.render(runner, "c { line-clamp: 1 } c::first-line { color: " + BLUE + " }").page();
    assert.ok(first.glyphs("#000000").some((glyph) => glyph.text === ELLIPSIS), "not part of ::first-line");
    const nested = (css) => runner.render({
        xml: "<r><c><d>one&#10;two</d></c></r>", css: "c, d { display: block; white-space: pre } c { continue: discard; max-lines: 1;"
            + " block-ellipsis: \"~\" } " + css
    }).page().strings();
    assert.deepEqual(nested(""), ["one~"], "inherited by the block with the line");
    assert.deepEqual(nested("d { block-ellipsis: none }"), ["one"], "unless overridden");
});

suite.test("block-ellipsis", "ignores the wrap opportunities of overflow-wrap", (runner) => {
    const page = runner.render({
        xml: "<r><c>aaaa bbbb cccc</c></r>", css: "c { display: block; width: 120px; overflow-wrap: anywhere; line-clamp: 1 \" etc\" }"
    }).page();
    assert.deepEqual(page.strings(), ["aaaa etc"]);
});
