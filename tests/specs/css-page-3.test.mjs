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
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";

class PagedMedia {
    render(runner, css, content = "<a>body</a>") {
        return runner.render({ xml: "<r>" + content + "</r>", css: "a, b { display: block } " + css });
    }

    marginBox(runner, name, extra = "") {
        return this.render(runner, "@page { margin: 50px; @" + name + " { content: \"M\"; font-family: Mono; font-size: 20px; background: " + RED
            + "; " + extra + " } }").page();
    }

    framed(runner, rules) {
        return this.render(runner, "@page { margin: 50px; font-family: Mono; font-size: 20px; line-height: 20px; " + rules + " }").page();
    }

    filled(name, color, extra = "", content = "") {
        return "@" + name + " { content: \"" + content + "\"; background: " + color + "; " + extra + " } ";
    }
}

const suite = new SpecSuite("css-page-3");
const fixture = new PagedMedia();

suite.test("@page", "sets the size and margins of the pages", (runner) => {
    const page = fixture.render(runner, "@page { size: 300px 200px; margin: 10px 20px 30px 40px } r { background: " + RED + " }").page();
    Expect.near(page.width, 300, "width");
    Expect.near(page.height, 200, "height");
    Expect.box(page.box(RED), { x: 40, y: 10, width: 240 }, "page area");
});

suite.test("@page", "selects the first, left, right and blank pages and nth pages", (runner) => {
    const margins = (rules) => fixture.render(runner, "@page { size: 400px 200px; margin: 0 } a { background: " + RED + " } b { display: block; break-before: page;"
        + " background: " + RED + " } " + rules, "<a>one</a><b>two</b><b>three</b>").pages.map((page) => Math.round(page.box(RED).x));
    assert.deepEqual(margins("@page :first { margin-left: 30px }"), [30, 0, 0], "first");
    assert.deepEqual(margins("@page :left { margin-left: 20px }"), [0, 20, 0], "left");
    assert.deepEqual(margins("@page :right { margin-left: 10px }"), [10, 0, 10], "right");
    assert.deepEqual(margins("@page :nth(3) { margin-left: 40px }"), [0, 0, 40], "nth");
    assert.deepEqual(margins("@page :nth(2n+1) { margin-left: 5px }"), [5, 0, 5], "nth with a step");
    // §4: :first is more specific than :right, and :right more specific than the unqualified rule.
    assert.deepEqual(margins("@page :first { margin-left: 30px } @page :right { margin-left: 10px } @page { margin-left: 2px }"), [30, 2, 10], "specificity");
});

suite.test("@page", "a named page and the blank page have their own rules", (runner) => {
    const document = fixture.render(runner, "@page { size: 400px 200px; margin: 0 } @page wide { size: 500px 200px } @page :blank { size: 123px 200px }"
        + " b { page: wide; break-before: right }", "<a>one</a><b>two</b>");
    assert.equal(document.count, 3);
    Expect.near(document.page(1).width, 400, "first");
    Expect.near(document.page(2).width, 123, "blank");
    Expect.near(document.page(3).width, 500, "named");
});

suite.test("@page", "takes selector lists, compound selectors and names with their specificity", (runner) => {
    const margins = (rules, extra = "") => fixture.render(runner, "@page { size: 400px 200px; margin: 0 } a, b { background: " + RED + " }"
        + " b { break-before: page } " + extra + " " + rules, "<a>one</a><b>two</b><b>three</b>").pages.map((page) => Math.round(page.box(RED).x));
    assert.deepEqual(margins("@page :first, :left { margin-left: 30px }"), [30, 30, 0], "list");
    assert.deepEqual(margins("@page :FIRST { margin-left: 30px }"), [30, 0, 0], "pseudo-classes ignore case");
    assert.deepEqual(margins("@page wide { margin-left: 8px } @page :first { margin-left: 30px }", "r { page: wide }"), [8, 8, 8],
        "a name is more specific than :first");
    assert.deepEqual(margins("@page wide:first { margin-left: 9px }", "r { page: wide }"), [9, 0, 0], "name and pseudo-class");
    assert.deepEqual(margins("@page Wide { margin-left: 9px }", "r { page: wide }"), [0, 0, 0], "names are case sensitive");
    assert.deepEqual(margins("@page auto { margin-left: 9px }"), [0, 0, 0], "auto never matches");
    assert.deepEqual(margins("@page wide :first { margin-left: 9px }", "r { page: wide }"), [0, 0, 0], "no white space in a selector");
    assert.deepEqual(margins("@page :middle { margin-left: 9px }"), [0, 0, 0], "unknown pseudo-class");
});

suite.test("@page", "takes the first page as left or right from the page progression or a break on the root", (runner) => {
    const rules = "@page { size: 400px 200px; margin: 0 } @page :left { margin-left: 20px } @page :right { margin-left: 10px }"
        + " a { background: " + RED + " } ";
    const first = (extra) => {
        const document = fixture.render(runner, rules + extra);
        return [document.count, Math.round(document.page().box(RED).x)];
    };
    assert.deepEqual(first(""), [1, 10], "left to right starts on the right");
    assert.deepEqual(first("r { direction: rtl }"), [1, 20], "right to left starts on the left");
    assert.deepEqual(first("r { break-before: left }"), [1, 20], "forced left, with no empty page before");
});

suite.test("@page", "a blank page rule beats the spread rule whatever their order", (runner) => {
    const document = fixture.render(runner, "@page { size: 400px 200px; margin: 30px } @page :blank { @top-center { content: none } }"
        + " @page :left { @top-center { content: \"head\" } @bottom-center { content: \"foot\" } }"
        + " b { break-before: right }", "<a>one</a><b>two</b>");
    assert.equal(document.count, 3);
    assert.deepEqual(document.page(2).strings(), ["foot"], "only the box the blank rule leaves");
});

suite.test("page", "names the page a box is placed on, breaking when the name changes", (runner) => {
    const css = "@page { size: 400px 200px; margin: 0 } @page other { size: 200px 300px } ";
    const document = fixture.render(runner, css + "b { page: other }", "<a>one</a><b>two</b><b>three</b><a>four</a>");
    assert.equal(document.count, 3);
    assert.deepEqual(document.pages.map((page) => Math.round(page.width)), [400, 200, 400]);
    assert.deepEqual(document.page(2).strings(), ["two", "three"]);
    const inherited = fixture.render(runner, css + "g { display: block; page: other }", "<a>one</a><g><a>two</a></g>");
    assert.equal(inherited.count, 2, "children use the name of their parent");
    Expect.near(inherited.page(2).width, 200, "child page");
    const automatic = fixture.render(runner, css + "b { page: other; page: auto }", "<a>one</a><b>two</b>");
    assert.equal(automatic.count, 1, "auto");
    const invalid = fixture.render(runner, css + "b { page: other; page: 12 }", "<a>one</a><b>two</b>");
    assert.equal(invalid.count, 2, "invalid value");
});

suite.test("@page", "paints its background, border and padding around the page area", (runner) => {
    const page = fixture.render(runner, "@page { size: 300px 200px; margin: 10px; border: 5px solid " + BLUE + "; padding: 15px; background: " + GREEN
        + " } a { background: " + RED + " }").page();
    Expect.color(page.colorAt(2, 2), GREEN, "the margin shows the page background");
    Expect.color(page.colorAt(12, 100), BLUE, "border");
    Expect.box(page.box(RED), { x: 30, y: 30, width: 240 }, "page area");
});

suite.test("@top-center", "inherits the text properties of the page context", (runner) => {
    const page = fixture.render(runner, "@page { margin: 50px; font-size: 30px; color: " + BLUE + "; @top-center { content: \"M\" } }").page();
    const mark = page.find("M");
    Expect.near(mark.size, 30, "size");
    Expect.color(mark.glyphs[0].color.rgb, BLUE, "color");
});

suite.test("@top-center", "shows a page counter that the style sheet steps or restarts", (runner) => {
    const numbers = (rules, extra = "") => fixture.render(runner, "@page { size: 400px 200px; margin: 30px; " + rules
        + " @top-center { content: \"p\" counter(page) } } b { break-before: page } " + extra, "<a>one</a><b>two</b>")
        .pages.map((page) => page.strings().find((text) => text.startsWith("p")));
    assert.deepEqual(numbers("counter-increment: page 2;"), ["p2", "p4"], "step");
    assert.deepEqual(numbers("", "b { counter-reset: page 10 }"), ["p1", "p10"], "restarted");
});

suite.test("@page", "counts nth() of a named page within its group", (runner) => {
    const document = fixture.render(runner, "@page { size: 400px 200px; margin: 0 } @page :nth(1 of part) { margin-left: 40px } "
        + "g { display: block; page: part; break-before: page } a, b { background: " + RED + " } b { break-before: page }",
        "<g><a>one</a><b>two</b></g><g><a>three</a><b>four</b></g>");
    assert.deepEqual(document.pages.map((page) => Math.round(page.box(RED).x)), [40, 0, 40, 0]);
});

suite.test("@page / size", "lengths, page size names and orientation", (runner) => {
    const at = (value) => {
        const page = fixture.render(runner, "@page { size: " + value + " }").page();
        return [page.width, page.height];
    };
    const mm = 96 / 25.4;
    const inch = 96;
    const expected = {
        "100px": [100, 100], "100px 200px": [100, 200], "2in 3in": [192, 288], A5: [148 * mm, 210 * mm], A4: [210 * mm, 297 * mm],
        A3: [297 * mm, 420 * mm], B5: [176 * mm, 250 * mm], B4: [250 * mm, 353 * mm], "JIS-B5": [182 * mm, 257 * mm],
        "JIS-B4": [257 * mm, 364 * mm], letter: [8.5 * inch, 11 * inch], legal: [8.5 * inch, 14 * inch], ledger: [11 * inch, 17 * inch],
        "A4 landscape": [297 * mm, 210 * mm], "portrait A4": [210 * mm, 297 * mm]
    };
    for (const [value, [width, height]] of Object.entries(expected)) {
        const [w, h] = at(value);
        Expect.near(w, width, value + " width", 0.5);
        Expect.near(h, height, value + " height", 0.5);
    }
    const [landscapeWidth, landscapeHeight] = at("landscape");
    assert.ok(landscapeWidth > landscapeHeight, "landscape alone");
    const [portraitWidth, portraitHeight] = at("portrait");
    assert.ok(portraitHeight > portraitWidth, "portrait alone");
    for (const value of ["10%", "-10px 20px", "A4 100px", "1px 2px 3px", "C9"]) {
        const [w, h] = at("120px 130px; size: " + value);
        Expect.near(w, 120, "invalid " + value);
        Expect.near(h, 130, "invalid " + value);
    }
});

suite.test("@page / bleed", "extends the bleed box past the trim box", (runner) => {
    const at = (value) => {
        const page = fixture.render(runner, "@page { size: 100px 100px; margin: 0; marks: crop; " + value + " }").page();
        return { bleed: page.bleedBox, trim: page.trimBox };
    };
    const extent = (boxes) => (boxes.trim[0] - boxes.bleed[0]) / 0.75;
    Expect.near(extent(at("bleed: 20px")), 20, "length");
    // §7.3: auto computes to 6pt when marks has crop, and to zero otherwise.
    Expect.near(extent(at("bleed: auto")), 8, "auto with crop marks");
    Expect.near(extent(at("")), 8, "initial");
    Expect.near(extent(at("bleed: 20px; bleed: 10%")), 20, "percentage is invalid");
    const none = fixture.render(runner, "@page { size: 100px 100px; margin: 0 }").page();
    Expect.near(none.width, 100, "no marks");
    Expect.near((none.mediaBox[2] - none.mediaBox[0]) / 0.75, 100, "no bleed");
});

suite.test("@page / marks", "draws crop and cross marks outside the trim box", (runner) => {
    const count = (value) => {
        const page = fixture.render(runner, "@page { size: 100px 100px; margin: 0; bleed: 10px; marks: " + value + " }").page();
        return { page, painted: page.of("stroke").length + page.of("fill").length };
    };
    assert.equal(count("none").painted, 0, "none");
    for (const value of ["crop", "cross", "crop cross"]) {
        const { page, painted } = count(value);
        assert.ok(painted > 0, value + " paints marks");
        for (const record of [...page.of("stroke"), ...page.of("fill")]) {
            const box = record.box;
            const inside = box.x0 > 0 && box.x1 < 100 && box.y0 > 0 && box.y1 < 100;
            assert.ok(!inside, value + " marks stay outside the trim box");
        }
        assert.ok(page.mediaBox[2] - page.mediaBox[0] > 75, value + " enlarges the media box");
    }
    assert.ok(count("crop cross").painted > count("crop").painted, "both");
    assert.equal(count("none; marks: registration").painted, 0, "invalid value");
});

suite.test("@page / page-orientation", "rotates the finished page", (runner) => {
    const rotate = (value) => fixture.render(runner, "@page { size: 100px 200px; page-orientation: " + value + " }").page().rotate;
    assert.equal(rotate("upright"), 0, "upright");
    // §7.2: rotate-left turns the page a quarter turn counter-clockwise, /Rotate 270 in the PDF.
    assert.equal(rotate("rotate-left"), 270, "rotate-left");
    assert.equal(rotate("rotate-right"), 90, "rotate-right");
    assert.equal(rotate("rotate-left; page-orientation: flip"), 270, "invalid value");
});

for (const [name, region] of [
    ["top-left-corner", { x: 0, y: 0, width: 50, height: 50 }], ["top-right-corner", { x: 350, y: 0, width: 50, height: 50 }],
    ["bottom-left-corner", { x: 0, y: 550, width: 50, height: 50 }], ["bottom-right-corner", { x: 350, y: 550, width: 50, height: 50 }],
    ["top-left", { x: 50, y: 0, height: 50 }], ["top-center", { y: 0, height: 50 }], ["top-right", { y: 0, height: 50 }],
    ["bottom-left", { x: 50, y: 550, height: 50 }], ["bottom-center", { y: 550, height: 50 }], ["bottom-right", { y: 550, height: 50 }],
    ["left-top", { x: 0, y: 50, width: 50 }], ["left-middle", { x: 0, width: 50 }], ["left-bottom", { x: 0, width: 50 }],
    ["right-top", { x: 350, y: 50, width: 50 }], ["right-middle", { x: 350, width: 50 }], ["right-bottom", { x: 350, width: 50 }]
]) {
    suite.test("@" + name, "occupies its margin area and shows its content", (runner) => {
        // §5: each margin box sits in its own part of the margin area.
        const page = fixture.marginBox(runner, name);
        const box = page.box(RED);
        Expect.box(box, region, name);
        const glyph = page.find("M");
        assert.ok(glyph.x >= box.x - 0.5 && glyph.end <= box.x + box.width + 0.5, "content inside horizontally");
        assert.ok(glyph.y > box.y && glyph.y <= box.y + box.height + 0.5, "content inside vertically");
        const horizontal = name.startsWith("top-") || name.startsWith("bottom-");
        if (name.endsWith("-right") && horizontal) {
            Expect.near(box.x + box.width, 350, "ends at the page area");
        }
        if (name.endsWith("-center")) {
            Expect.near(box.x + box.width / 2, 200, "centred");
        }
        if (name.endsWith("-middle")) {
            Expect.near(box.y + box.height / 2, 300, "middle");
        }
        if (name.endsWith("-bottom") && !horizontal) {
            Expect.near(box.y + box.height, 550, "ends at the page area");
        }
    });

    suite.test("@" + name, "makes no box without content", (runner) => {
        for (const value of ["none", "normal"]) {
            const page = fixture.marginBox(runner, name, "content: " + value);
            assert.equal(page.fills(RED).length, 0, value);
        }
    });
}

for (const [name, horizontal, vertical] of [
    ["top-left-corner", "end", "middle"], ["top-left", "start", "middle"], ["top-center", "center", "middle"], ["top-right", "end", "middle"],
    ["top-right-corner", "start", "middle"], ["left-top", "center", "top"], ["left-middle", "center", "middle"], ["left-bottom", "center", "bottom"],
    ["right-top", "center", "top"], ["right-middle", "center", "middle"], ["right-bottom", "center", "bottom"],
    ["bottom-left-corner", "end", "middle"], ["bottom-left", "start", "middle"], ["bottom-center", "center", "middle"],
    ["bottom-right", "end", "middle"], ["bottom-right-corner", "start", "middle"]
]) {
    suite.test("@" + name, "aligns its content " + horizontal + " and " + vertical + " by default", (runner) => {
        // §6.2 gives the default alignment of the content of each margin box.
        const side = name.startsWith("left-") || name.startsWith("right-");
        const size = side ? "height: 100px" : (name.endsWith("corner") ? "" : "width: 100px");
        const page = fixture.marginBox(runner, name, size);
        const box = page.box(RED);
        const glyph = page.find("M");
        const centerX = glyph.x + glyph.width / 2;
        const x = horizontal === "start" ? box.x + 6 : horizontal === "end" ? box.x + box.width - 6 : box.x + box.width / 2;
        Expect.near(centerX, x, "horizontal", 1);
        // The baseline of a 20px line of 16px text lies below the middle of the line.
        const middle = glyph.y - 6;
        if (vertical === "top") {
            assert.ok(middle < box.y + 20, "top: " + middle);
        } else if (vertical === "bottom") {
            assert.ok(middle > box.y + box.height - 20, "bottom: " + middle);
        } else {
            Expect.near(middle, box.y + box.height / 2, "middle", 5);
        }
    });
}

suite.test(["@top-left", "@top-center", "@top-right"], "the centre box stays centred and the three share the width", (runner) => {
    const page = fixture.render(runner, "@page { margin: 50px; @top-left { content: \"" + "aaaaaaaaaa" + "\"; background: " + RED + " }"
        + " @top-center { content: \"bb\"; background: " + GREEN + " } @top-right { content: \"cc\"; background: " + BLUE + " } }").page();
    const [left, center, right] = [RED, GREEN, BLUE].map((color) => page.box(color));
    Expect.near(center.x + center.width / 2, 200, "centred");
    Expect.near(left.x, 50, "left edge");
    Expect.near(right.x + right.width, 350, "right edge");
    assert.ok(left.x + left.width <= center.x + 0.5 && center.x + center.width <= right.x + 0.5, "no overlap");
    // §5.3: without the centre box the space the sides leave is shared in proportion to their max-content widths.
    const two = fixture.render(runner, "@page { margin: 50px; @top-left { content: \"aaaaaaaaaa\"; font-family: Mono; background: " + RED + " }"
        + " @top-right { content: \"cc\"; font-family: Mono; background: " + BLUE + " } }").page();
    Expect.near(two.box(RED).width, 250, "ten of twelve");
    Expect.near(two.box(BLUE).width, 50, "two of twelve");
});

suite.test(["@top-center", "@bottom-center"], "counters number the pages", (runner) => {
    const document = fixture.render(runner, "@page { size: 400px 200px; margin: 30px; @top-center { content: counter(page) }"
        + " @bottom-center { content: \"of \" counter(pages) } } b { display: block; break-before: page }", "<a>one</a><b>two</b><b>three</b>");
    assert.equal(document.count, 3);
    document.pages.forEach((page, i) => {
        assert.ok(page.strings().includes(String(i + 1)), "page number " + (i + 1));
        assert.ok(page.strings().includes("of 3"), "page count");
    });
});

suite.test("@page", "paints the page background, the canvas, the page borders, the contents and the margin boxes in that order", (runner) => {
    const page = fixture.render(runner, "@page { margin: 50px; border: 10px solid " + BLUE + "; background: " + GREEN + " } r { background: " + RED + " }").page();
    Expect.color(page.colorAt(2, 300), GREEN, "page background in the margin");
    Expect.color(page.colorAt(55, 300), BLUE, "border over the canvas");
    // §3.1: the canvas covers the border box of the page box, not only what the root box covers.
    Expect.color(page.colorAt(200, 500), RED, "canvas");
    const clipped = fixture.render(runner, "@page { margin: 50px; padding: 20px } r { background: " + RED + "; background-clip: content-box }").page();
    Expect.color(clipped.colorAt(60, 300), "#ffffff", "the canvas follows the clip of the root");
    Expect.color(clipped.colorAt(200, 500), RED, "page content box");
    const whole = fixture.render(runner, "@page { margin: 50px; background: " + GREEN + "; background-clip: content-box }").page();
    Expect.color(whole.colorAt(2, 2), GREEN, "background-clip does not clip the page background");
    const bled = fixture.render(runner, "@page { size: 100px 100px; margin: 10px; bleed: 10px; background: " + GREEN + " }").page();
    Expect.color(bled.colorAt(-5, -5), GREEN, "bleed area");
});

suite.test("@page", "anchors its background image in the padding area, or in the margin box when fixed", (runner) => {
    const image = new PngWriter().solid(10, 10, [255, 0, 0]);
    const at = (extra) => runner.render({
        xml: "<r/>", files: { "dot.png": image },
        css: "@page { margin: 50px; border: 10px solid " + BLUE + "; background-image: url(dot.png); background-repeat: no-repeat; " + extra + " }"
    }).page();
    const plain = at("");
    Expect.color(plain.colorAt(65, 65), RED, "padding area");
    Expect.color(plain.colorAt(5, 5), "#ffffff", "not at the page corner");
    Expect.color(at("background-attachment: fixed").colorAt(5, 5), RED, "fixed");
});

suite.test("@page", "keeps its declarations away from the document and ignores what does not belong in it", (runner) => {
    const document = fixture.render(runner, "@page { color: " + RED + "; font-size: 40px }");
    const word = document.page().find("body");
    Expect.near(word.size, 20, "size of the document text");
    Expect.color(word.glyphs[0].color.rgb, "#000000", "color of the document text");
    const ignored = fixture.render(runner, "@page { display: none; margin: 50px; @top-center { content: \"M\"; display: none; position: absolute;"
        + " top: 300px } } @top-left { content: \"N\" }");
    assert.equal(ignored.count, 1);
    assert.ok(ignored.page().find("M").y < 50, "display and position do not apply to margin boxes");
    assert.ok(!ignored.page().text().includes("N"), "a margin rule outside @page");
});

suite.test("@page", "computes the width and margins of the page box like a block and keeps over-constrained margins", (runner) => {
    const centred = fixture.render(runner, "@page { size: 400px 200px; margin: auto; width: 200px; height: 100px } a { background: " + RED + " }").page();
    Expect.box(centred.box(RED), { x: 100, y: 50, width: 200 }, "auto margins centre the page area");
    const tight = fixture.render(runner, "@page { size: 400px 200px; margin: 10px; width: 200px } a { background: " + RED + " }").page();
    Expect.box(tight.box(RED), { x: 10, y: 10, width: 200 }, "no margin is ignored");
    // §3: the containing block is resized to the margin edges of the page box.
    Expect.near(tight.width, 220, "resized");
});

suite.test("@page", "resolves percentages and font relative units in the page context", (runner) => {
    const percent = fixture.render(runner, "@page { margin: 10% } a { background: " + RED + " }").page();
    Expect.box(percent.box(RED), { x: 40, y: 60, width: 320 }, "margin percentages");
    const em = fixture.render(runner, "@page { font-size: 10px; margin: 5em } a { background: " + RED + " }").page();
    Expect.box(em.box(RED), { x: 50, y: 50, width: 300 }, "em margins");
    const sized = fixture.render(runner, "@page { font-size: 10px; size: 30em }").page();
    Expect.near(sized.width, 300, "em size");
    Expect.near(sized.height, 300, "square");
    const box = fixture.framed(runner, fixture.filled("top-center", RED, "font-size: 10px; width: 5em")).box(RED);
    Expect.near(box.width, 50, "em in a margin box");
    const relative = fixture.render(runner, "@page { margin: 80px; font-size: 30px; @top-center { content: \"M\"; font-size: 2em } }").page();
    Expect.near(relative.find("M").size, 60, "font size of a margin box");
    const inherited = fixture.framed(runner, "background: " + GREEN + "; @top-center { content: \"\"; width: 100px; background-color: inherit }");
    assert.ok(inherited.boxes(GREEN).some((area) => Math.abs(area.width - 100) < 0.5), "explicit inherit from the page context");
});

suite.test("@page", "cascades declarations like style rules", (runner) => {
    const rules = "@page { size: 400px 200px; margin: 0 } a, b { background: " + RED + " } b { break-before: page } ";
    const left = (extra) => fixture.render(runner, rules + extra, "<a>one</a><b>two</b>").pages.map((page) => Math.round(page.box(RED).x));
    assert.deepEqual(left("@page { margin-left: 10px !important } @page :first { margin-left: 30px }"), [10, 10], "important");
    assert.deepEqual(left("@page { margin-left: 10px } @page { font-size: 14pt }"), [10, 10], "rules add up");
    assert.deepEqual(left("@page { margin-left: 10px } @page { margin-left: 15px }"), [15, 15], "order");
    // §4.4: specificity is (names, :first and :blank, :left and :right), and repetitions count.
    assert.deepEqual(left("@page :left:left { margin-left: 30px } @page :left { margin-left: 20px }"), [0, 30], "repeated");
    assert.deepEqual(left("@page :first { margin-left: 30px } @page :right:right { margin-left: 20px }"), [30, 0], "first beats two sides");
});

suite.test("@page", "cascades the example of the page and margin contexts", (runner) => {
    const document = fixture.render(runner, "@page { size: 400px 200px; margin: 40px }"
        + " @page :first { color: " + GREEN + "; @top-left { content: \"foo\"; color: " + BLUE + " } @top-right { content: \"bar\" } }"
        + " @page { color: " + RED + "; @top-center { content: \"Page \" counter(page) } } b { break-before: page }", "<a>one</a><b>two</b>");
    Expect.color(document.page(1).find("foo").glyphs[0].color.rgb, BLUE, "top left");
    Expect.color(document.page(1).find("bar").glyphs[0].color.rgb, GREEN, "top right");
    Expect.color(document.page(2).find("Page 2").glyphs[0].color.rgb, RED, "later pages");
    assert.ok(!document.page(2).text().includes("foo"), "only on the first page");
});

suite.test("@page", "takes the first page as left or right from a vertical writing mode", (runner) => {
    const first = (mode) => fixture.render(runner, "r { writing-mode: " + mode + " } @page { margin: 50px }"
        + " @page :left { @top-center { content: \"L\" } } @page :right { @top-center { content: \"R\" } }").page().glyphs()
        .map((glyph) => glyph.text).filter((text) => text === "L" || text === "R");
    assert.deepEqual(first("vertical-rl"), ["L"], "right to left progression");
    assert.deepEqual(first("vertical-lr"), ["R"], "left to right progression");
});

suite.test("page", "compares the values of the deepest boxes meeting at a break point", (runner) => {
    const css = "@page { size: 400px 200px; margin: 0 } @page x { size: 300px 200px } @page y { size: 200px 200px } g { display: block; page: x }"
        + " b { page: y } ";
    const nested = fixture.render(runner, css + "a { page: x }", "<a>1</a><g><b>2</b><a>3</a></g>");
    assert.deepEqual(nested.pages.map((page) => Math.round(page.width)), [300, 200, 300], "breaks inside the parent");
    const joined = fixture.render(runner, css, "<g><a>1</a><b>2</b></g><b>3</b>");
    assert.deepEqual(joined.pages.map((page) => Math.round(page.width)), [300, 200], "the last child gives the end value");
    assert.deepEqual(joined.page(2).strings(), ["2", "3"]);
});

suite.test("page", "is case sensitive, takes auto in any case and applies only where a class A break can be", (runner) => {
    const css = "@page { size: 400px 200px; margin: 0 } @page Other { size: 200px 200px } ";
    const count = (rules, content = "<a>one</a><b>two</b>") => fixture.render(runner, css + rules, content).count;
    assert.equal(count("a { page: Other } b { page: other }"), 2, "names differ by case");
    assert.equal(count("b { page: AUTO }"), 1, "auto");
    assert.equal(count("i { page: Other }", "<a>one <i>two</i> three</a>"), 1, "inline box");
    const first = fixture.render(runner, css + "a { page: Other }", "<a>one</a>");
    assert.equal(first.count, 1, "no empty page before the first");
    Expect.near(first.page().width, 200, "start value of the root");
});

suite.test("page", "keeps two tables on one rotated page and moves the text after them to the narrow page", (runner) => {
    const document = fixture.render(runner, "@page narrow { size: 9cm 18cm } @page rotated { size: landscape } g { display: block; page: narrow }"
        + " a { page: rotated }", "<g><a>one</a><a>two</a><b>text</b></g>");
    assert.equal(document.count, 2);
    assert.deepEqual(document.page(1).strings(), ["one", "two"]);
    assert.ok(document.page(1).width > document.page(1).height, "landscape");
    Expect.near(document.page(2).width, 90 * 96 / 25.4, "narrow width", 0.5);
    Expect.near(document.page(2).height, 180 * 96 / 25.4, "narrow height", 0.5);
});

suite.test(["@top-left", "@top-center", "@top-right"], "a box alone takes the whole available width", (runner) => {
    for (const name of ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"]) {
        const box = fixture.framed(runner, fixture.filled(name, RED, "", "M")).box(RED);
        Expect.box(box, { x: 50, width: 300 }, name);
    }
});

suite.test(["@top-left", "@top-right"], "share the width by their min-content and max-content widths", (runner) => {
    const widths = (left, right) => {
        const page = fixture.framed(runner, fixture.filled("top-left", RED, "", left) + fixture.filled("top-right", BLUE, "", right));
        return [page.box(RED).width, page.box(BLUE).width];
    };
    const word = "aaaaaaaaaa";
    // §5.3.2.2: 120px of min-content in the left box, and 264px to share by max-content minus min-content.
    const [wrapped, short] = widths(word + " " + word + " " + word, "cc");
    Expect.near(wrapped, 276, "between min and max content");
    Expect.near(short, 24, "nothing to shrink");
    const [long, half] = widths(word + word, word);
    Expect.near(long, 200, "narrower than the min-content widths");
    Expect.near(half, 100, "in proportion to them");
});

suite.test(["@top-left", "@top-center", "@top-right"], "resolve explicit widths, auto margins and the sides around the centre box", (runner) => {
    const boxes = (left, center, right) => {
        const page = fixture.framed(runner, fixture.filled("top-left", RED, left, "aa") + (center === undefined ? "" : fixture.filled("top-center",
            GREEN, center, "bbbbbbbbbb")) + fixture.filled("top-right", BLUE, right, "cccccc"));
        return { left: page.box(RED), center: center === undefined ? undefined : page.box(GREEN), right: page.box(BLUE) };
    };
    Expect.near(boxes("width: 100px", undefined, "").right.width, 200, "the only auto box fills the rest");
    Expect.near(boxes("width: 50%", undefined, "").left.width, 150, "percentage width");
    Expect.near(boxes("margin-left: auto; width: 100px", undefined, "").left.x, 50, "auto margin is zero");
    const three = boxes("", "", "");
    const middle = 120 + 36 * 120 / 264;
    Expect.near(three.center.width, middle, "centre box against twice the widest side");
    Expect.near(three.center.x, 200 - middle / 2, "centred");
    Expect.near(three.left.width, (300 - middle) / 2, "left side");
    Expect.near(three.right.width, (300 - middle) / 2, "right side");
    Expect.near(three.right.x + three.right.width, 350, "flush right");
    const fixed = boxes("", "width: 100px", "");
    Expect.near(fixed.left.width, 100, "half of what the centre box leaves");
    Expect.near(fixed.right.width, 100, "half of what the centre box leaves");
});

suite.test(["@top-left", "@top-center", "@top-right"], "apply min-width and max-width to the three boxes together", (runner) => {
    const centred = fixture.framed(runner, fixture.filled("top-center", RED, "max-width: 100px", "M")).box(RED);
    Expect.box(centred, { x: 150, width: 100 }, "maximum of the centre box");
    const sides = (left, right) => {
        const page = fixture.framed(runner, fixture.filled("top-left", RED, left, "aa") + fixture.filled("top-right", BLUE, right, "aa"));
        return [page.box(RED).width, page.box(BLUE).width];
    };
    const [narrow, rest] = sides("max-width: 50px", "");
    Expect.near(narrow, 50, "maximum");
    Expect.near(rest, 250, "the other box is computed again");
    const [other, wide] = sides("", "min-width: 200px");
    Expect.near(wide, 200, "minimum");
    Expect.near(other, 100, "the other box is computed again");
});

suite.test(["@left-top", "@left-middle", "@left-bottom", "@right-middle"], "resolve their heights by the rules of the widths", (runner) => {
    for (const name of ["left-middle", "right-middle"]) {
        Expect.box(fixture.framed(runner, fixture.filled(name, RED, "", "M")).box(RED), { y: 50, height: 500 }, name);
    }
    const shared = fixture.framed(runner, fixture.filled("left-top", RED, "", "x") + fixture.filled("left-bottom", BLUE, "", "x"));
    Expect.box(shared.box(RED), { y: 50, height: 250 }, "top half");
    Expect.box(shared.box(BLUE), { y: 300, height: 250 }, "bottom half");
    const set = fixture.framed(runner, fixture.filled("left-top", RED, "height: 100px") + fixture.filled("left-bottom", BLUE));
    Expect.box(set.box(BLUE), { y: 150, height: 400 }, "the auto box takes the rest");
});

suite.test(["@top-center", "@bottom-center", "@left-middle", "@right-middle"], "solve margins and size in the fixed dimension", (runner) => {
    const box = (name, extra) => fixture.framed(runner, fixture.filled(name, RED, extra)).box(RED);
    const top = (extra) => box("top-center", "width: 100px; " + extra);
    Expect.box(top("height: 20px"), { y: 30, height: 20 }, "over-constrained drops the top margin");
    Expect.box(top("height: 20px; margin-top: auto; margin-bottom: auto"), { y: 15, height: 20 }, "centred");
    Expect.box(top("height: 20px; margin-bottom: 10px"), { y: 20, height: 20 }, "bottom margin");
    Expect.box(top("margin-top: auto; margin-bottom: 10px"), { y: 0, height: 40 }, "auto height");
    Expect.box(top("height: 80px; margin-top: auto; margin-bottom: auto"), { y: -30, height: 80 }, "taller than the margin");
    Expect.box(top("height: 20px; padding: 5px 0; border-top: 5px solid " + RED), { y: 15, height: 35 }, "padding and border");
    Expect.box(top("height: 20px; margin-bottom: 20%"), { y: 20, height: 20 }, "percentage of the margin height");
    Expect.box(top("height: 10px; min-height: 30px"), { y: 20, height: 30 }, "min-height");
    Expect.box(box("bottom-center", "width: 100px; height: 20px"), { y: 550, height: 20 }, "bottom drops the bottom margin");
    Expect.box(box("left-middle", "height: 100px; width: 20px"), { x: 30, width: 20 }, "left drops the left margin");
    Expect.box(box("right-middle", "height: 100px; width: 20px"), { x: 350, width: 20 }, "right drops the right margin");
    Expect.box(box("top-left-corner", "width: 20px; height: 20px"), { x: 30, y: 30, width: 20, height: 20 }, "corner");
    Expect.box(box("top-left-corner", "width: 20px; height: 20px; margin: auto"), { x: 15, y: 15, width: 20 }, "centred corner");
});

suite.test(["@top-left-corner", "@top-right-corner", "@bottom-left-corner", "@bottom-right-corner"], "are generated by any content but none", (runner) => {
    const corner = (name, content) => "@" + name + " { content: " + content + "; border: solid " + GREEN + " } ";
    const page = runner.render({
        xml: "<r/>", files: { "foo.png": new PngWriter().solid(10, 10, [255, 0, 0]) },
        css: "@page { margin: 50px; " + corner("top-left-corner", "\" \"") + corner("top-right-corner", "url(foo.png)")
            + corner("bottom-right-corner", "counter(page)") + corner("bottom-left-corner", "normal") + "}"
    }).page();
    Expect.color(page.colorAt(1.5, 25), GREEN, "a space");
    Expect.color(page.colorAt(398.5, 25), GREEN, "an image");
    Expect.color(page.colorAt(398.5, 575), GREEN, "a counter");
    Expect.color(page.colorAt(1.5, 575), "#ffffff", "normal");
    assert.equal(page.images().length, 1, "the image");
});

suite.test(["@top-left-corner", "@top-left", "@left-top", "@top-center"], "stack clockwise from the top left corner unless z-index says otherwise", (runner) => {
    const corner = (extra) => fixture.framed(runner, fixture.filled("top-left-corner", RED, extra)
        + fixture.filled("left-top", GREEN, "height: 60px; margin-top: -30px")).colorAt(25, 30);
    Expect.color(corner(""), GREEN, "a later box is painted over an earlier one");
    Expect.color(corner("z-index: 1"), RED, "z-index");
    const over = fixture.framed(runner, fixture.filled("top-left-corner", RED) + fixture.filled("top-left", BLUE, "margin-left: -20px; width: 100px"));
    Expect.color(over.colorAt(40, 25), BLUE, "top-left after its corner");
    // §3.1: the canvas and the contents form one layer at z-index 0.
    const layered = (extra) => fixture.render(runner, "r { background: " + GREEN + " } @page { margin: 50px; background: " + BLUE + "; "
        + fixture.filled("top-center", RED, "width: 100px; height: 50px; margin-bottom: -50px; " + extra) + "}").page().colorAt(200, 75);
    Expect.color(layered(""), RED, "in front of the contents");
    Expect.color(layered("z-index: -1"), GREEN, "behind the canvas");
    const behind = fixture.framed(runner, "background: " + BLUE + "; " + fixture.filled("top-center", RED, "width: 100px; z-index: -1"));
    Expect.color(behind.colorAt(200, 25), RED, "never behind the page background");
});

suite.test(["@top-center", "@top-left-corner"], "take text-align and vertical-align from their own rules", (runner) => {
    const at = (name, extra) => {
        const page = fixture.marginBox(runner, name, extra);
        return { box: page.box(RED), glyph: page.find("M") };
    };
    const top = at("top-left-corner", "vertical-align: top");
    assert.ok(top.glyph.y <= 21, "top");
    const bottom = at("top-left-corner", "vertical-align: bottom");
    assert.ok(bottom.glyph.y > 35, "bottom");
    const left = at("top-center", "width: 100px; text-align: left");
    Expect.near(left.glyph.x, left.box.x, "left");
});

suite.test(["@top-center", "@bottom-center"], "counters of the page and margin contexts step with every page", (runner) => {
    const rules = (page, top, bottom) => "@page { size: 400px 200px; margin: 30px; " + page + " @top-center { " + top + " } @bottom-center { "
        + bottom + " } } b { break-before: page } ";
    const shown = (css, extra = "") => fixture.render(runner, css + extra, "<a>one</a><b>two</b>").pages
        .map((each) => each.strings().filter((text) => text.startsWith("n")));
    assert.deepEqual(shown(rules("counter-increment: n;", "content: \"n\" counter(n)", ""), "r { counter-reset: n 40 }"),
        [["n1"], ["n2"]], "a page counter hides the document counter");
    assert.deepEqual(shown(rules("counter-increment: n 10;", "content: \"nt\" counter(n); counter-increment: n", "content: \"nb\" counter(n)")),
        [["nt1", "nb10"], ["nt2", "nb20"]], "a margin counter hides the page counter in its box only");
    assert.deepEqual(shown(rules("counter-increment: other;", "content: \"n\" counter(page)", "")), [["n1"], ["n2"]],
        "page still steps");
    assert.deepEqual(shown(rules("counter-reset: pages 9; counter-increment: pages 5;",
        "content: \"n\" counter(pages); counter-increment: pages 7", "")), [["n2"], ["n2"]], "pages cannot be changed");
});

suite.test("@page", "applies the valid declarations of a block that has errors, wherever a rule set is allowed", (runner) => {
    const page = fixture.render(runner, "@media print { @page { margin: 50px; junk; margin-left: red; @top-center { content: \"M\"; color: 12; "
        + "unknown: 1 } } } a { background: " + RED + " }").page();
    Expect.box(page.box(RED), { x: 50, y: 50 }, "margins");
    assert.ok(page.strings().includes("M"), "margin box");
});

suite.test("@page", "takes selectors without space after the keyword, in lists and with two pseudo-classes", (runner) => {
    const rules = "@page { size: 400px 200px; margin: 0 } a, b { background: " + RED + " } b { break-before: page } ";
    const left = (extra, content) => fixture.render(runner, rules + extra, content ?? "<a>one</a><b>two</b>").pages
        .map((page) => Math.round(page.box(RED).x));
    assert.deepEqual(left("@page:first { margin-left: 30px }"), [30, 0], "no space");
    assert.deepEqual(left("@page toc, index { margin-left: 30px } a { page: toc } b { page: index }"), [30, 30], "names");
    assert.deepEqual(left("@page :blank:first { margin-left: 30px }"), [0, 0], "the first page is not blank");
});

suite.test("@page", "starts on a left page for a forced break on the root", (runner) => {
    const document = fixture.render(runner, "@page { size: 400px 200px; margin: 0 } @page :left { margin-left: 20px } a { background: "
        + RED + " } r { break-before: always }");
    assert.equal(document.count, 1);
    Expect.near(document.page().box(RED).x, 20, "left page");
});

suite.test("@page / size", "is ignored inside a media query on the size of the paper", (runner) => {
    const page = fixture.render(runner, "@page { size: 4in 6in } @media (max-width: 100in) { @page { size: letter; margin: 0 } }").page();
    Expect.near(page.width, 384, "width");
    Expect.near(page.height, 576, "height");
});

suite.test(["@top-left", "@top-right"], "share the width equally when both are empty", (runner) => {
    const page = fixture.framed(runner, fixture.filled("top-left", RED) + fixture.filled("top-right", BLUE));
    Expect.near(page.box(RED).width, 150, "left");
    Expect.near(page.box(BLUE).width, 150, "right");
});

suite.test("@top-center", "joins nested document counters with counters()", (runner) => {
    const document = fixture.render(runner, "@page { size: 400px 200px; margin: 30px; @top-center { content: \"s\" counters(s, \".\") } }"
        + " r, g { counter-reset: s } g { display: block; counter-increment: s } b { break-before: page }",
    "<g><a>one</a><b>two</b></g>");
    assert.ok(document.page(2).strings().includes("s0.1"), "as inside the group");
});

suite.test("@top-center", "shows document counters as at the start of the page", (runner) => {
    const document = fixture.render(runner, "@page { size: 400px 200px; margin: 30px; @top-center { content: \"s\" counter(s) } }"
        + " r { counter-reset: s } g { display: block; counter-increment: s } g + g, b { break-before: page }",
    "<g><a>one</a><b>two</b></g><g><a>three</a><b>four</b></g>");
    assert.equal(document.count, 4);
    assert.ok(document.page(2).strings().includes("s1"), "inside the first group");
    assert.ok(document.page(4).strings().includes("s2"), "inside the second group");
});
