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

const CM = 96 / 2.54;
const RED = "#ff0000";
const BLUE = "#0000ff";
const YELLOW = "#ffff00";
const ADVANCE = 12;
const ELLIPSIS = "\u2026";
const FONT = "font-family=\"Mono\" font-size=\"20\"";

class Texts {
    page(runner, body, css = "", attributes = "width=\"400\" height=\"300\"") {
        const xml = "<r><svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" "
            + attributes + ">" + body + "</svg></r>";
        return runner.render({ xml, css: "svg { display: block } @page { size: 500px 600px } " + css }).page();
    }

    text(attributes, content) {
        return "<text " + FONT + " " + attributes + ">" + content + "</text>";
    }

    onPath(d, pathAttributes, content, textAttributes = "") {
        return "<defs><path id=\"p\" d=\"" + d + "\"/></defs>"
            + this.text(textAttributes, "<textPath href=\"#p\" " + pathAttributes + ">" + content + "</textPath>");
    }

    visible(page) {
        return page.glyphs().filter((glyph) => glyph.text.trim() !== "");
    }

    word(page) {
        return this.visible(page).map((glyph) => glyph.text).join("");
    }

    glyph(page, character, occurrence = 0) {
        const found = this.visible(page).filter((glyph) => glyph.text === character);
        assert.ok(found.length > occurrence, "glyph " + character + " is painted, painted: " + this.word(page));
        return found[occurrence];
    }

    at(page, character, x, y, message = "") {
        const glyph = this.glyph(page, character);
        Expect.near(glyph.x, x, message + " x of " + character);
        if (y !== undefined) {
            Expect.near(glyph.y, y, message + " y of " + character);
        }
    }

    angle(glyph) {
        return Math.atan2(glyph.matrix[1], glyph.matrix[0]) * 180 / Math.PI;
    }

    turned(glyph, degrees, message, tolerance = 0.5) {
        const difference = ((this.angle(glyph) - degrees) % 360 + 540) % 360 - 180;
        assert.ok(Math.abs(difference) <= tolerance, message + ": angle " + this.angle(glyph) + " expected " + degrees);
    }

    angles(page, expected, message) {
        const glyphs = this.visible(page);
        assert.equal(glyphs.length, expected.length, message + ": glyphs painted " + this.word(page));
        glyphs.forEach((glyph, i) => this.turned(glyph, expected[i], message + " glyph " + i + " " + glyph.text));
    }

    lines(page) {
        const rows = new Map();
        for (const glyph of this.visible(page)) {
            const key = Math.round(glyph.y);
            rows.set(key, [...(rows.get(key) ?? []), glyph]);
        }
        return [...rows.keys()].sort((a, b) => a - b).map((key) => {
            const glyphs = rows.get(key);
            return {
                y: key, text: glyphs.map((glyph) => glyph.text).join(""), left: Math.min(...glyphs.map((glyph) => glyph.x)),
                right: Math.max(...glyphs.map((glyph) => glyph.x + glyph.width))
            };
        });
    }

    bezier(curves) {
        const points = [];
        for (const [a, b, c, d] of curves) {
            for (let step = 0; step <= 200; step++) {
                const t = step / 200;
                const u = 1 - t;
                points.push([0, 1].map((i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]));
            }
        }
        return points;
    }

    follows(page, points, scale, message) {
        for (const glyph of this.visible(page)) {
            const turn = this.angle(glyph) * Math.PI / 180;
            const x = glyph.x + Math.cos(turn) * glyph.width / 2;
            const y = glyph.y + Math.sin(turn) * glyph.width / 2;
            const distance = Math.min(...points.map((point) => Math.hypot(point[0] * scale - x, point[1] * scale - y)));
            assert.ok(distance < 1, message + ": mid-point of " + glyph.text + " is " + distance + " from the path");
        }
    }
}

const suite = new SpecSuite("svg2-text");
const texts = new Texts();
const LINE = "M 10 50 L 310 50";
const SQUARE = "M 10 10 L 110 10 L 110 110 L 10 110 Z";

suite.test("addressable characters", "collapsed white space counts once, as in the x list example", (runner) => {
    const page = texts.page(runner, texts.text("x=\"100 200 300\" y=\"40\"", "\n  A\n  B\n"));
    texts.at(page, "A", 100, 40);
    texts.at(page, "B", 300, 40);
});

suite.test("addressable characters", "leave out trimmed leading and trailing spaces", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10 50\" y=\"40\"", "   AB   "));
    texts.at(page, "A", 10, 40);
    texts.at(page, "B", 50, 40);
});

suite.test("addressable characters", "leave out the content of display:none elements", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10 50 90\" y=\"40\"", "A<tspan display=\"none\">Z</tspan>B"));
    assert.equal(texts.word(page), "AB");
    texts.at(page, "B", 50, 40);
});

suite.test("addressable characters", "leave out soft hyphens and bidi control characters", (runner) => {
    const body = texts.text("x=\"10 50 90\" y=\"40\"", "A&#173;B") + texts.text("x=\"10 50 90\" y=\"80\"", "C&#x200E;D");
    const page = texts.page(runner, body);
    texts.at(page, "B", 50, 40);
    texts.at(page, "D", 50, 80);
});

suite.test("addressable characters", "are counted in code points", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10 50 90\" y=\"40\"", "A\u{1D400}B"));
    texts.at(page, "B", 90, 40);
});

suite.test("addressable characters", "are indexed before text-transform", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10 50\" y=\"40\" style=\"text-transform: uppercase\"", "\u00DFb"));
    Expect.near(texts.glyph(page, "S", 0).x, 10, "first letter of the transformed character");
    Expect.near(texts.glyph(page, "S", 1).x, 10 + ADVANCE, "second letter of the transformed character");
    texts.at(page, "B", 50, 40);
});

suite.test("text", "shows Hello, out there as in the spec example", (runner) => {
    const body = "<text x=\"250\" y=\"180\" font-family=\"Mono\" font-size=\"64\" fill=\"blue\">\n    Hello, out there!\n  </text>";
    const page = texts.page(runner, body, "", "width=\"10cm\" height=\"3cm\" viewBox=\"0 0 1000 300\"");
    const scale = CM / 100;
    texts.at(page, "H", 250 * scale, 180 * scale);
    const first = texts.glyph(page, "H");
    Expect.near(first.size, 64 * scale, "font size in user units");
    Expect.color(first.color.rgb, BLUE, "fill");
    assert.equal(texts.word(page), "Hello,outthere!");
});

suite.test("tspan", "changes the styling of a word as in the spec example", (runner) => {
    const body = "<g font-family=\"Mono\" font-size=\"64\"><text x=\"160\" y=\"180\" fill=\"blue\">\n      You are\n      "
        + "<tspan font-weight=\"bold\" fill=\"red\">not</tspan>\n      a banana.\n    </text></g>";
    const page = texts.page(runner, body, "", "width=\"10cm\" height=\"3cm\" viewBox=\"0 0 1000 300\"");
    const red = page.glyphs(RED).map((glyph) => glyph.text).join("");
    assert.equal(red.trim(), "not");
    assert.equal(texts.word(page), "Youarenotabanana.");
    texts.at(page, "Y", 160 * CM / 100, 180 * CM / 100);
});

suite.test(["tspan", "text dx", "text dy"], "reposition words as in the spec example", (runner) => {
    const body = "<g font-family=\"Mono\" font-size=\"64\"><text x=\"100\" y=\"180\" fill=\"blue\">\n      But you\n      "
        + "<tspan dx=\"2em\" dy=\"-50\" fill=\"red\">\n        are\n      </tspan>\n      "
        + "<tspan dy=\"100\">\n        a peach!\n      </tspan>\n    </text></g>";
    const page = texts.page(runner, body, "", "width=\"10cm\" height=\"3cm\" viewBox=\"0 0 1000 300\"");
    const scale = CM / 100;
    const are = page.glyphs(RED).filter((glyph) => glyph.text.trim() !== "")[0];
    Expect.near(are.x, (100 + 8 * 38.4 + 128) * scale, "dx of 2em after But you");
    Expect.near(are.y, 130 * scale, "dy of -50");
    Expect.near(texts.glyph(page, "p").y, 230 * scale, "dy of 100 adds to the previous shift");
});

suite.test(["text x", "text y"], "are 0 when not given", (runner) => {
    const page = texts.page(runner, texts.text("", "A"));
    texts.at(page, "A", 0, 0);
});

suite.test(["text x", "text y"], "give one position to each of the first characters, extra values having no effect", (runner) => {
    const body = texts.text("x=\"10, 100\" y=\"40 80\"", "ABC") + texts.text("x=\"10 30 50 70\" y=\"120\"", "DE");
    const page = texts.page(runner, body);
    texts.at(page, "A", 10, 40);
    texts.at(page, "B", 100, 80);
    texts.at(page, "C", 100 + ADVANCE, 80);
    texts.at(page, "D", 10, 120);
    texts.at(page, "E", 30, 120);
});

suite.test(["text x", "text y"], "accept percentages of the viewport", (runner) => {
    const page = texts.page(runner, texts.text("x=\"50%\" y=\"50%\"", "A"), "", "width=\"200\" height=\"100\"");
    texts.at(page, "A", 100, 50);
});

suite.test(["text x", "text y"], "are not presentation attributes and cannot be set by CSS", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\"", "A"), "text { x: 200px; y: 200px }");
    texts.at(page, "A", 10, 40);
});

suite.test("tspan x", "of a descendant overrides the ancestor value for its characters", (runner) => {
    const body = texts.text("x=\"10 30 50\" y=\"40\"", "A<tspan x=\"150\">B</tspan>C");
    const page = texts.page(runner, body);
    texts.at(page, "A", 10, 40);
    texts.at(page, "B", 150, 40);
    texts.at(page, "C", 50, 40, "ancestor value of the third character");
});

suite.test("tspan x", "takes the value of the nearest ancestor that gives one", (runner) => {
    const body = texts.text("x=\"10 20 30\" y=\"40\"", "<tspan x=\"100 130 160\">A<tspan>B</tspan><tspan x=\"250\">C</tspan></tspan>");
    const page = texts.page(runner, body);
    texts.at(page, "A", 100, 40);
    texts.at(page, "B", 130, 40);
    texts.at(page, "C", 250, 40);
});

suite.test("tspan x", "continues from the current text position when nothing gives a value", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\"", "A<tspan>B</tspan>C"));
    texts.at(page, "B", 10 + ADVANCE, 40);
    texts.at(page, "C", 10 + 2 * ADVANCE, 40);
});

suite.test(["text dx", "text dy"], "are shifts that accumulate along the text", (runner) => {
    const body = texts.text("x=\"10\" y=\"40\" dx=\"5 10\" dy=\"0 10\"", "ABC");
    const page = texts.page(runner, body);
    texts.at(page, "A", 15, 40);
    texts.at(page, "B", 15 + ADVANCE + 10, 50);
    texts.at(page, "C", 25 + 2 * ADVANCE + 0, 50);
});

suite.test(["text dx", "tspan dx"], "take the nearest ancestor value, ignore extra values and may be negative", (runner) => {
    const body = texts.text("x=\"100\" y=\"40\" dx=\"0 5 -8\"", "A<tspan dx=\"20 0 0 9\">B</tspan>C");
    const page = texts.page(runner, body);
    texts.at(page, "B", 100 + ADVANCE + 20, 40);
    texts.at(page, "C", 100 + 2 * ADVANCE + 20 - 8, 40);
});

suite.test("text rotate", "rotates each glyph about its position and repeats the last value", (runner) => {
    const page = texts.page(runner, texts.text("x=\"20\" y=\"50\" rotate=\"0 30\"", "ABC"));
    texts.angles(page, [0, 30, 30], "rotate list");
    texts.at(page, "B", 20 + ADVANCE, 50, "rotation does not move the text position");
    texts.at(page, "C", 20 + 2 * ADVANCE, 50, "rotation does not move the text position");
});

suite.test("tspan rotate", "applies the last value to the remaining characters as in example tspan04", (runner) => {
    const body = "<text font-family=\"Mono\" font-size=\"55\" fill=\"blue\"><tspan x=\"250\" y=\"150\" rotate=\"-30,0,30\">\n"
        + "      Hello, out there\n    </tspan></text>";
    const page = texts.page(runner, body, "", "width=\"10cm\" height=\"3cm\" viewBox=\"0 0 1000 300\"");
    texts.angles(page, [-30, 0].concat(new Array(12).fill(30)), "tspan04");
    texts.at(page, "H", 250 * CM / 100, 150 * CM / 100);
});

suite.test("tspan rotate", "propagates through nested elements as in example tspan05", (runner) => {
    const body = "<text font-family=\"Mono\" font-size=\"16\" fill=\"red\" x=\"40\" y=\"40\" rotate=\"5,15,25,35,45,55\">\n    Not\n\n"
        + "    <tspan rotate=\"-10,-20,-30,-40\" fill=\"orange\">\n      all characters\n\n"
        + "      <tspan rotate=\"70,60,50,40,30,20,10\" fill=\"yellow\">\n        in\n\n"
        + "        <tspan>\n          the\n        </tspan>\n      </tspan>\n\n"
        + "      <tspan fill=\"orange\" x=\"40\" y=\"90\">\n        text\n      </tspan>\n\n"
        + "      have a\n    </tspan>\n\n"
        + "    <tspan rotate=\"-10\" fill=\"blue\">\n      specified\n    </tspan>\n\n    rotation\n  </text>";
    const page = texts.page(runner, body, "", "width=\"500\" height=\"120\" viewBox=\"0 0 500 120\"");
    const expected = [5, 15, 25, -10, -20, -30].concat(new Array(10).fill(-40), [70, 60, 40, 30, 20], new Array(9).fill(-40),
        new Array(9).fill(-10), new Array(8).fill(55));
    assert.equal(texts.word(page), "Notallcharactersinthetexthaveaspecifiedrotation");
    texts.angles(page, expected, "tspan05");
});

suite.test("text textLength", "spreads the characters so that the first and last glyphs align", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\" textLength=\"96\"", "ABCD"));
    ["A", "B", "C", "D"].forEach((character, i) => texts.at(page, character, 10 + 28 * i, 40));
    Expect.near(texts.glyph(page, "D").width, ADVANCE, "glyphs are not stretched");
});

suite.test("text textLength", "compresses the text when shorter than its natural length", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\" textLength=\"36\" lengthAdjust=\"spacing\"", "ABCD"));
    ["A", "B", "C", "D"].forEach((character, i) => texts.at(page, character, 10 + 8 * i, 40));
});

suite.test("text lengthAdjust", "spacingAndGlyphs stretches the glyphs along the inline axis", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\" textLength=\"96\" lengthAdjust=\"spacingAndGlyphs\"", "ABCD"));
    ["A", "B", "C", "D"].forEach((character, i) => {
        texts.at(page, character, 10 + 24 * i, 40);
        Expect.near(texts.glyph(page, character).width, 24, "stretched width of " + character);
        Expect.near(texts.glyph(page, character).size, 20, "height of " + character);
    });
});

suite.test("text textLength", "includes letter-spacing, ignoring the spacing after the last character", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\" textLength=\"96\" letter-spacing=\"4\"", "ABCD"));
    const last = texts.glyph(page, "D");
    Expect.near(last.x + last.width, 106, "end of the last glyph");
});

suite.test("text textLength", "includes the dx adjustments", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\" textLength=\"96\" dx=\"0 10\"", "ABCD"));
    const last = texts.glyph(page, "D");
    Expect.near(last.x + last.width, 106, "end of the last glyph");
});

suite.test("tspan textLength", "controls its own content exclusively inside an element with textLength", (runner) => {
    const body = texts.text("x=\"10\" y=\"40\" textLength=\"120\"", "AB<tspan textLength=\"48\">CD</tspan>EF");
    const page = texts.page(runner, body);
    const first = texts.glyph(page, "C");
    const second = texts.glyph(page, "D");
    const last = texts.glyph(page, "F");
    Expect.near(second.x + second.width - first.x, 48, "length of the inner element");
    Expect.near(last.x + last.width, 130, "length of the outer element");
});

suite.test("text textLength", "accepts a percentage of the viewport", (runner) => {
    const page = texts.page(runner, texts.text("x=\"0\" y=\"40\" textLength=\"50%\"", "ABCD"), "", "width=\"200\" height=\"100\"");
    const last = texts.glyph(page, "D");
    Expect.near(last.x + last.width, 100, "half of the viewport width");
});

suite.test("text textLength", "is an error when negative and then has no effect", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\" textLength=\"-50\"", "ABCD"));
    texts.at(page, "D", 10 + 3 * ADVANCE, 40);
});

suite.test("text textLength", "is not applied to elements with forced line breaks", (runner) => {
    const body = texts.text("x=\"10\" y=\"40\" textLength=\"200\" style=\"white-space: pre-line\"", "ABCD\nEF");
    const page = texts.page(runner, body);
    texts.at(page, "D", 10 + 3 * ADVANCE, 40);
});

suite.test(["text textLength", "inline-size"], "is not applied when inline-size defines the wrapping area", (runner) => {
    const body = texts.text("x=\"10\" y=\"40\" textLength=\"200\" style=\"inline-size: 300px\"", "ABCD");
    const page = texts.page(runner, body);
    texts.at(page, "D", 10 + 3 * ADVANCE, 40);
});

suite.test("inline-size", "wraps the text in a content area starting at x", (runner) => {
    const page = texts.page(runner, texts.text("x=\"50\" y=\"30\" style=\"inline-size: 200px\"", "one two three four five six"));
    const lines = texts.lines(page);
    assert.deepEqual(lines.map((line) => line.text), ["onetwothree", "fourfivesix"]);
    Expect.near(lines[0].left, 50, "first line starts at x");
    Expect.near(lines[1].left, 50, "second line starts at x");
    Expect.near(lines[0].y, 30, "first baseline at y");
    Expect.near(lines[1].y, 50, "second baseline one line-height lower");
});

suite.test("inline-size", "as an attribute gives the same wrapping area", (runner) => {
    const page = texts.page(runner, texts.text("x=\"50\" y=\"30\" inline-size=\"200\"", "one two three four five six"));
    assert.equal(texts.lines(page).length, 2);
});

suite.test("inline-size", "starts each line at the right edge for right-to-left text", (runner) => {
    const body = texts.text("x=\"250\" y=\"30\" style=\"inline-size: 200px; direction: rtl\"", "one two three four five six");
    const lines = texts.lines(texts.page(runner, body));
    assert.equal(lines.length, 2);
    Expect.near(lines[0].right, 250, "first line ends at x");
    Expect.near(lines[1].right, 250, "second line ends at x");
});

suite.test("inline-size", "wraps vertical text into columns below y", (runner) => {
    const body = texts.text("x=\"162.5\" y=\"25\" style=\"inline-size: 200px; writing-mode: vertical-rl\"", "one two three four five six");
    const glyphs = texts.visible(texts.page(runner, body));
    const columns = [...new Set(glyphs.map((glyph) => Math.round(glyph.x)))];
    assert.equal(columns.length, 2, "two columns");
    assert.ok(columns[1] < columns[0], "columns advance to the left");
    Expect.near(Math.min(...glyphs.map((glyph) => glyph.y)), 25, "columns start at y");
    assert.ok(glyphs.every((glyph) => glyph.y <= 225), "columns stay within the inline size");
});

suite.test(["inline-size", "text-anchor"], "anchors the wrapping area of each line at x", (runner) => {
    const content = "one two three four five six";
    const middle = texts.lines(texts.page(runner, texts.text("x=\"150\" y=\"30\" text-anchor=\"middle\" style=\"inline-size: 200px\"", content)));
    const end = texts.lines(texts.page(runner, texts.text("x=\"250\" y=\"30\" text-anchor=\"end\" style=\"inline-size: 200px\"", content)));
    assert.equal(middle.length, 2);
    for (const line of middle) {
        Expect.near((line.left + line.right) / 2, 150, "centred line");
    }
    for (const line of end) {
        Expect.near(line.right, 250, "line ending at x");
    }
});

suite.test("inline-size", "is auto by default and 0 disables wrapping", (runner) => {
    const content = "one two three four five six";
    const body = texts.text("x=\"0\" y=\"30\"", content) + texts.text("x=\"0\" y=\"80\" style=\"inline-size: 0\"", content);
    assert.equal(texts.lines(texts.page(runner, body, "", "width=\"100\" height=\"100\"")).length, 2);
});

suite.test("inline-size", "takes percentages of the viewport width", (runner) => {
    const body = texts.text("x=\"0\" y=\"30\" style=\"inline-size: 50%\"", "one two three four five six");
    assert.equal(texts.lines(texts.page(runner, body)).length, 2);
});

suite.test("inline-size", "is not inherited", (runner) => {
    const body = "<g style=\"inline-size: 100px\">" + texts.text("x=\"0\" y=\"30\"", "one two three four five six") + "</g>";
    assert.equal(texts.lines(texts.page(runner, body)).length, 1);
});

suite.test(["inline-size", "text x", "text dx", "text rotate"], "ignore the positioning attributes of wrapped text", (runner) => {
    const body = texts.text("x=\"10\" y=\"30\" style=\"inline-size: 200px\"",
        "AB<tspan x=\"150\" y=\"200\" dx=\"30\" dy=\"30\" rotate=\"45\">CD</tspan>");
    const page = texts.page(runner, body);
    texts.at(page, "C", 10 + 2 * ADVANCE, 30);
    texts.turned(texts.glyph(page, "C"), 0, "rotate is ignored");
});

suite.test(["tspan x", "tspan y"], "make multi-line pre-formatted text as in the spec example", (runner) => {
    const body = texts.text("x=\"20\" y=\"45\"", "\n       Example of multi-line,\n       <tspan x=\"20\" y=\"75\">pre-formatted text.</tspan>\n     ");
    const lines = texts.lines(texts.page(runner, body));
    assert.equal(lines.length, 2);
    assert.deepEqual(lines.map((line) => [line.y, Math.round(line.left)]), [[45, 20], [75, 20]]);
});

suite.test(["text margin", "text padding", "text position", "text float", "text border"], "have no effect on text", (runner) => {
    const css = "text, tspan { margin: 30px; padding: 30px; position: relative; top: 30px; left: 30px; float: right; border: 10px solid red }";
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\"", "A<tspan>B</tspan>"), css);
    texts.at(page, "A", 10, 40);
    texts.at(page, "B", 10 + ADVANCE, 40);
    assert.equal(page.fills(RED).length + page.strokes(RED).length, 0, "no border");
});

suite.test("text ::before and ::after", "do not apply to SVG text elements", (runner) => {
    const css = "text::before, tspan::after { content: \"Z\" } text { content: \"Y\" }";
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\"", "A<tspan>B</tspan>"), css);
    assert.equal(texts.word(page), "AB");
});

suite.test("display", "other than none makes a tspan inline", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\"", "A<tspan style=\"display: block\">B</tspan>C"));
    texts.at(page, "B", 10 + ADVANCE, 40);
    texts.at(page, "C", 10 + 2 * ADVANCE, 40);
});

suite.test("tspan transform", "has no effect", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\"", "A<tspan transform=\"translate(50 50)\">B</tspan>"));
    texts.at(page, "B", 10 + ADVANCE, 40);
});

suite.test("text", "does not render graphics or misplaced elements among its descendants", (runner) => {
    const body = texts.text("x=\"10\" y=\"40\"", "A<rect width=\"50\" height=\"50\" fill=\"red\"/><g><text>Z</text></g>B");
    const page = texts.page(runner, body);
    assert.equal(texts.word(page), "AB");
    assert.equal(page.fills(RED).length, 0);
});

suite.test("visibility", "hidden characters are not painted but still take their advance", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\"", "A<tspan visibility=\"hidden\">B</tspan>C"));
    const shown = texts.visible(page).filter((glyph) => glyph.mode !== 3).map((glyph) => glyph.text).join("");
    assert.equal(shown, "AC");
    texts.at(page, "C", 10 + 2 * ADVANCE, 40);
});

suite.test("text-anchor", "start, middle and end place the text around the current position", (runner) => {
    const body = texts.text("x=\"100\" y=\"40\" text-anchor=\"start\"", "AB")
        + texts.text("x=\"100\" y=\"80\" text-anchor=\"middle\"", "CD")
        + texts.text("x=\"100\" y=\"120\" style=\"text-anchor: end\"", "EF");
    const page = texts.page(runner, body);
    texts.at(page, "A", 100, 40);
    texts.at(page, "C", 100 - ADVANCE, 80);
    texts.at(page, "E", 100 - 2 * ADVANCE, 120);
});

suite.test("text-anchor", "is inherited", (runner) => {
    const body = "<g text-anchor=\"end\">" + texts.text("x=\"100\" y=\"40\"", "AB") + "</g>";
    texts.at(texts.page(runner, body), "A", 100 - 2 * ADVANCE, 40);
});

suite.test("text-anchor", "anchors each chunk on its own, as in the x and y list example", (runner) => {
    const body = "<text x=\"100 100 100\" y=\"50 95 140\" font-family=\"Mono\" style=\"font-size: 40px; text-anchor: middle\">I*SVG</text>";
    const page = texts.page(runner, body);
    texts.at(page, "I", 88, 50);
    texts.at(page, "*", 88, 95);
    texts.at(page, "S", 64, 140);
});

suite.test(["text-anchor", "white-space"], "anchors each line of preserved line feeds, as in the spec example", (runner) => {
    const body = "<text x=\"150\" y=\"30\" font-family=\"Mono\" style=\"font-size: 16px; white-space: pre-line; text-anchor: middle\">"
        + "\n    This multi-line text is\n    anchored to the middle.</text>";
    const lines = texts.lines(texts.page(runner, body));
    assert.equal(lines.length, 2);
    for (const line of lines) {
        Expect.near((line.left + line.right) / 2, 150, "centred line " + line.text);
    }
});

suite.test(["text-anchor", "direction"], "swaps the sides of start and end for right-to-left text", (runner) => {
    const body = texts.text("x=\"100\" y=\"40\" direction=\"rtl\"", "AB")
        + texts.text("x=\"100\" y=\"80\" direction=\"rtl\" text-anchor=\"end\"", "CD");
    const page = texts.page(runner, body);
    texts.at(page, "A", 100 - 2 * ADVANCE, 40);
    texts.at(page, "C", 100, 80);
});

suite.test(["text-anchor", "writing-mode"], "anchors vertical text at its top or bottom", (runner) => {
    const body = texts.text("x=\"50\" y=\"100\" writing-mode=\"vertical-rl\"", "AB")
        + texts.text("x=\"150\" y=\"100\" writing-mode=\"vertical-rl\" text-anchor=\"end\"", "CD");
    const page = texts.page(runner, body);
    Expect.near(texts.glyph(page, "A").y, 100, "top of the text at y");
    Expect.near(texts.glyph(page, "C").y, 100 - 2 * ADVANCE, "bottom of the text at y");
});

suite.test("text-anchor", "follows the value at the first character of each chunk", (runner) => {
    const body = texts.text("x=\"100\" y=\"40\"", "AB<tspan x=\"200\" text-anchor=\"end\">CD</tspan><tspan text-anchor=\"middle\">EF</tspan>");
    const page = texts.page(runner, body);
    texts.at(page, "A", 100, 40);
    texts.at(page, "C", 200 - 4 * ADVANCE, 40, "the chunk of four characters ends at 200");
    texts.at(page, "E", 200 - 2 * ADVANCE, 40);
});

suite.test(["text-anchor", "text dx"], "is applied before the relative shifts", (runner) => {
    const page = texts.page(runner, texts.text("x=\"100\" y=\"40\" dx=\"10\" text-anchor=\"middle\"", "ABCD"));
    texts.at(page, "A", 100 - 2 * ADVANCE + 10, 40);
});

suite.test("direction and unicode-bidi", "reorder the positioning values with their characters", (runner) => {
    const body = texts.text("x=\"10\" y=\"40\" rotate=\"10 20 30 40\"",
        "AB<tspan direction=\"rtl\" unicode-bidi=\"bidi-override\">CD</tspan>");
    const page = texts.page(runner, body);
    texts.at(page, "D", 10 + 2 * ADVANCE, 40);
    texts.at(page, "C", 10 + 3 * ADVANCE, 40);
    texts.turned(texts.glyph(page, "C"), 30, "C keeps its value");
    texts.turned(texts.glyph(page, "D"), 40, "D keeps its value");
});

suite.test("direction", "set on the outermost svg element is inherited and embedded text keeps its own", (runner) => {
    const body = texts.text("x=\"200\" y=\"40\"", "AB<tspan direction=\"ltr\" unicode-bidi=\"embed\">CD</tspan>");
    const page = texts.page(runner, body, "", "width=\"400\" height=\"100\" direction=\"rtl\"");
    const embedded = texts.glyph(page, "C");
    assert.ok(embedded.x < texts.glyph(page, "D").x, "embedded text runs left to right");
    assert.ok(embedded.x < texts.glyph(page, "A").x, "the later run is to the left in a right-to-left line");
    Expect.near(texts.glyph(page, "B").x + ADVANCE, 200, "the line starts at x on the right");
});

suite.test("glyph-orientation-vertical", "maps its SVG 1.1 values to text-orientation", (runner) => {
    const values = [["auto", 90], ["0", 0], ["0deg", 0], ["90", 90], ["90deg", 90], ["180", 90]];
    const body = values.map((value, i) => texts.text("x=\"" + (30 + 40 * i) + "\" y=\"20\" writing-mode=\"vertical-rl\" "
        + "style=\"glyph-orientation-vertical: " + value[0] + "\"", "A")).join("");
    const page = texts.page(runner, body);
    values.forEach((value, i) => texts.turned(texts.glyph(page, "A", i), value[1], "value " + value[0]));
});

suite.test(["kerning", "glyph-orientation-horizontal"], "were removed from SVG and have no effect", (runner) => {
    const body = texts.text("x=\"10\" y=\"40\" kerning=\"50\" style=\"glyph-orientation-horizontal: 90deg\"", "AB");
    const page = texts.page(runner, body);
    texts.at(page, "B", 10 + ADVANCE, 40);
    texts.turned(texts.glyph(page, "B"), 0, "upright");
});

suite.test("writing-mode", "accepts the SVG 1.1 values", (runner) => {
    const vertical = ["tb", "tb-rl"];
    const horizontal = ["lr", "lr-tb", "rl", "rl-tb"];
    for (const value of vertical) {
        const page = texts.page(runner, texts.text("x=\"100\" y=\"40\" writing-mode=\"" + value + "\"", "AB"));
        assert.ok(texts.glyph(page, "B").y > texts.glyph(page, "A").y + 5, value + " is vertical");
    }
    for (const value of horizontal) {
        const page = texts.page(runner, texts.text("x=\"100\" y=\"40\" writing-mode=\"" + value + "\"", "AB"));
        texts.at(page, "B", 100 + ADVANCE, 40, value);
    }
});

suite.test("line-height", "sets the distance between the lines of multi-line text", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\" style=\"white-space: pre; line-height: 35px\"", "A\nB"));
    texts.at(page, "B", 10, 75);
});

suite.test("dominant-baseline", "aligns the chosen baseline with y", (runner) => {
    const body = ["auto", "alphabetic", "hanging", "central", "middle"].map((value, i) =>
        texts.text("x=\"" + (10 + 40 * i) + "\" y=\"100\" dominant-baseline=\"" + value + "\"", "A")).join("");
    const page = texts.page(runner, body);
    const y = [0, 1, 2, 3, 4].map((i) => texts.glyph(page, "A", i).y);
    Expect.near(y[0], 100, "auto is alphabetic in horizontal text");
    Expect.near(y[1], 100, "alphabetic");
    assert.ok(y[2] > 111, "hanging puts the letter below y: " + y[2]);
    assert.ok(y[3] > 103 && y[3] < 111, "central: " + y[3]);
    assert.ok(y[4] > 103 && y[4] < 108, "middle is half the x-height: " + y[4]);
});

suite.test("dominant-baseline", "is inherited", (runner) => {
    const body = "<g dominant-baseline=\"hanging\">" + texts.text("x=\"10\" y=\"100\"", "A") + "</g>";
    assert.ok(texts.glyph(texts.page(runner, body), "A").y > 111);
});

suite.test(["dominant-baseline", "text-orientation"], "uses the central baseline for sideways vertical text", (runner) => {
    const body = texts.text("x=\"100\" y=\"40\" style=\"writing-mode: vertical-rl; text-orientation: sideways\"", "A");
    const glyph = texts.glyph(texts.page(runner, body), "A");
    assert.ok(glyph.x < 98 && glyph.x > 88, "glyph centred on x: " + glyph.x);
});

suite.test("alignment-baseline", "maps text-before-edge and text-after-edge to text-top and text-bottom", (runner) => {
    const values = ["text-top", "text-before-edge", "text-bottom", "text-after-edge"];
    const content = values.map((value) => "H<tspan font-size=\"20\" alignment-baseline=\"" + value + "\">A</tspan>").join("");
    const page = texts.page(runner, "<text x=\"10\" y=\"100\" font-family=\"Mono\" font-size=\"40\">" + content + "</text>");
    const y = [0, 1, 2, 3].map((i) => texts.glyph(page, "A", i).y);
    assert.ok(y[0] < 99, "text-top raises the smaller text");
    Expect.near(y[1], y[0], "text-before-edge");
    assert.ok(y[2] > 100.5, "text-bottom lowers the smaller text");
    Expect.near(y[3], y[2], "text-after-edge");
});

suite.test(["baseline-shift", "vertical-align"], "move text up or down from the baseline", (runner) => {
    const body = texts.text("x=\"10\" y=\"100\"", "H<tspan baseline-shift=\"10px\">A</tspan><tspan baseline-shift=\"50%\">B</tspan>"
        + "<tspan baseline-shift=\"super\">C</tspan><tspan baseline-shift=\"sub\">D</tspan><tspan style=\"vertical-align: 10px\">E</tspan>");
    const page = texts.page(runner, body);
    Expect.near(texts.glyph(page, "A").y, 90, "a positive length raises");
    Expect.near(texts.glyph(page, "B").y, 90, "a percentage refers to line-height");
    assert.ok(texts.glyph(page, "C").y < 98, "super raises");
    assert.ok(texts.glyph(page, "D").y > 102, "sub lowers");
    Expect.near(texts.glyph(page, "E").y, 90, "vertical-align shorthand");
});

suite.test("letter-spacing", "adds space after each character", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\" letter-spacing=\"4\"", "ABC"));
    texts.at(page, "B", 10 + ADVANCE + 4, 40);
    texts.at(page, "C", 10 + 2 * (ADVANCE + 4), 40);
});

suite.test("word-spacing", "adds space at word separators", (runner) => {
    const body = texts.text("x=\"10\" y=\"40\" word-spacing=\"10\"", "A B") + texts.text("x=\"10\" y=\"80\" word-spacing=\"100%\"", "C D");
    const page = texts.page(runner, body);
    texts.at(page, "B", 10 + 2 * ADVANCE + 10, 40);
    texts.at(page, "D", 10 + 3 * ADVANCE, 80, "a percentage of the width of the space");
});

suite.test("font-variant-ligatures", "none keeps the characters apart", (runner) => {
    const body = "<text x=\"10\" y=\"40\" font-family=\"Sans\" font-size=\"20\" style=\"font-variant-ligatures: none\">fi</text>";
    assert.deepEqual(texts.visible(texts.page(runner, body)).map((glyph) => glyph.text), ["f", "i"]);
});

suite.test("ligatures", "are not formed across element boundaries", (runner) => {
    const body = "<text x=\"10\" y=\"40\" font-family=\"Sans\" font-size=\"20\">f<tspan fill=\"red\">i</tspan></text>";
    const page = texts.page(runner, body);
    assert.deepEqual(texts.visible(page).map((glyph) => glyph.text), ["f", "i"]);
    Expect.color(texts.glyph(page, "i").color.rgb, RED, "fill of the second letter");
});

suite.test("text ::first-letter", "is supported", (runner) => {
    const page = texts.page(runner, texts.text("x=\"10\" y=\"40\"", "ABC"), "text::first-letter { fill: red }");
    assert.equal(page.glyphs(RED).map((glyph) => glyph.text).join(""), "A");
});

suite.test("text ::first-line", "is supported", (runner) => {
    const body = texts.text("x=\"10\" y=\"40\" style=\"white-space: pre\"", "AB\nCD");
    const page = texts.page(runner, body, "text::first-line { fill: red }");
    assert.equal(page.glyphs(RED).map((glyph) => glyph.text).join("").trim(), "AB");
});

suite.test("text-overflow", "clip and ellipsis work whatever overflow is, as in the spec example", (runner) => {
    const common = "x=\"50\" inline-size=\"100\" ";
    const body = texts.text(common + "y=\"35\" style=\"overflow: visible\"", "SVG is awesome")
        + texts.text(common + "y=\"85\" style=\"text-overflow: clip\"", "SVG is awesome")
        + texts.text(common + "y=\"135\" style=\"text-overflow: ellipsis\"", "SVG is awesome");
    const page = texts.page(runner, body, "text { white-space: pre }");
    const row = (y) => texts.visible(page).filter((glyph) => Math.abs(glyph.y - y) < 1 && !glyph.visible.isEmpty());
    assert.equal(row(35).map((glyph) => glyph.text).join(""), "SVGisawesome", "without text-overflow all is shown");
    assert.ok(row(85).every((glyph) => glyph.visible.x1 <= 150.1), "clip cuts at the end of the area");
    assert.equal(row(85)[0].text, "S");
    const shortened = row(135);
    assert.equal(shortened[shortened.length - 1].text, ELLIPSIS);
    const last = shortened[shortened.length - 1];
    assert.ok(last.x + last.width <= 150.1, "the ellipsis fits in the area");
});

suite.test("text-overflow", "has no effect on pre-formatted text or text on a path", (runner) => {
    const body = texts.text("x=\"0\" y=\"200\" style=\"white-space: pre; text-overflow: ellipsis\"", "ABCDEFGH")
        + texts.onPath(LINE, "", "IJKL", "style=\"text-overflow: ellipsis; white-space: nowrap\"");
    const page = texts.page(runner, body, "", "width=\"40\" height=\"300\"");
    assert.ok(!texts.word(page).includes(ELLIPSIS), texts.word(page));
});

suite.test("white-space", "collapses white space by default and pre preserves it", (runner) => {
    const body = texts.text("x=\"10\" y=\"40\"", "A   B") + texts.text("x=\"10\" y=\"80\" style=\"white-space: pre\"", "C   D");
    const page = texts.page(runner, body);
    texts.at(page, "B", 10 + 2 * ADVANCE, 40);
    texts.at(page, "D", 10 + 4 * ADVANCE, 80);
});

suite.test("white-space", "pre-line makes vertical lines that stack to the left", (runner) => {
    const body = texts.text("x=\"150\" y=\"30\" style=\"writing-mode: vertical-rl; white-space: pre-line\"", "\n   AB\n   CD");
    const page = texts.page(runner, body);
    assert.ok(texts.glyph(page, "C").x < texts.glyph(page, "A").x - 10, "second line to the left");
    Expect.near(texts.glyph(page, "C").y, texts.glyph(page, "A").y, "lines start at the same height");
});

suite.test(["word-break", "overflow-wrap", "text-align"], "do not apply to pre-formatted text", (runner) => {
    const body = texts.text("x=\"100\" y=\"40\" style=\"word-break: break-all; overflow-wrap: anywhere; text-align: right\"", "ABCDEFGH");
    const page = texts.page(runner, body, "", "width=\"120\" height=\"100\"");
    assert.equal(texts.lines(page).length, 1);
    texts.at(page, "A", 100, 40);
});

suite.test(["text-align", "inline-size"], "text-align does not apply when inline-size defines the area", (runner) => {
    const body = texts.text("x=\"10\" y=\"30\" style=\"inline-size: 200px; text-align: right\"", "AB");
    texts.at(texts.page(runner, body), "A", 10, 30);
});

suite.test(["text-indent", "inline-size"], "text-indent applies to auto-wrapped text", (runner) => {
    const body = texts.text("x=\"10\" y=\"30\" style=\"inline-size: 200px; text-indent: 24px\"", "AB");
    texts.at(texts.page(runner, body), "A", 34, 30);
});

suite.test("xml:space", "default removes newlines, strips and consolidates, as in the spec example", (runner) => {
    const body = texts.text("x=\"0\" y=\"40\" xml:space=\"default\"", "\n    WS example\n    indented lines\n  ")
        + texts.text("x=\"0\" y=\"80\" xml:space=\"default\"", "\nWS example\nnon-indented lines\n  ");
    const page = texts.page(runner, body);
    const lines = page.lines();
    assert.deepEqual(lines.map((line) => line.text), ["WS example indented lines", "WS examplenon-indented lines"]);
    texts.at(page, "W", 0, 40);
});

suite.test("xml:space", "preserve draws every space, with tabs and newlines turned into spaces", (runner) => {
    const body = texts.text("x=\"0\" y=\"40\" xml:space=\"preserve\"", "  a   b")
        + texts.text("x=\"0\" y=\"80\" xml:space=\"preserve\"", "c&#9;&#10;d");
    const page = texts.page(runner, body);
    texts.at(page, "a", 2 * ADVANCE, 40);
    texts.at(page, "b", 6 * ADVANCE, 40);
    texts.at(page, "d", 3 * ADVANCE, 80);
});

suite.test("xml:space", "on a child element applies to the text of the child", (runner) => {
    const body = texts.text("x=\"0\" y=\"40\"", "a<tspan xml:space=\"preserve\">   </tspan>b");
    texts.at(texts.page(runner, body), "b", 4 * ADVANCE, 40);
});

suite.test(["xml:space", "white-space"], "xml:space is ignored when white-space is set", (runner) => {
    const body = texts.text("x=\"0\" y=\"40\" xml:space=\"preserve\" style=\"white-space: normal\"", "a   b");
    texts.at(texts.page(runner, body), "b", 2 * ADVANCE, 40);
});

suite.test("text-decoration", "is none by default, and underline and line-through are painted", (runner) => {
    const plain = texts.page(runner, texts.text("x=\"10\" y=\"40\" fill=\"red\"", "ABCD"));
    assert.equal(plain.fills(RED).length + plain.strokes(RED).length, 0);
    const under = texts.page(runner, texts.text("x=\"10\" y=\"40\" fill=\"red\" text-decoration=\"underline\"", "ABCD")).ink(RED);
    Expect.near(under.x, 10, "underline start");
    Expect.near(under.width, 4 * ADVANCE, "underline length");
    assert.ok(under.y > 40, "below the baseline");
    const through = texts.page(runner, texts.text("x=\"10\" y=\"40\" fill=\"red\" text-decoration=\"line-through\"", "ABCD")).ink(RED);
    assert.ok(through.y > 28 && through.y < 40, "through the letters");
});

suite.test(["text-decoration-line", "text-decoration-style"], "double gives two lines", (runner) => {
    const body = texts.text("x=\"10\" y=\"40\" fill=\"red\" style=\"text-decoration-line: underline; text-decoration-style: double\"", "ABCD");
    const page = texts.page(runner, body);
    const painted = [...page.fills(RED), ...page.strokes(RED)];
    const heights = new Set(painted.map((record) => Math.round(record.box.y0 * 2)));
    assert.equal(heights.size, 2);
});

suite.test("text-decoration", "takes fill and stroke from the element that declares it, as in example textdecoration01", (runner) => {
    const body = "<g font-family=\"Mono\" font-size=\"60\" fill=\"blue\" stroke=\"red\" stroke-width=\"1\">"
        + "<text x=\"100\" y=\"345\" text-decoration=\"underline\">\n      <tspan>One </tspan>\n"
        + "      <tspan fill=\"yellow\" stroke=\"purple\">word </tspan>\n      <tspan fill=\"yellow\" stroke=\"black\">has </tspan>\n"
        + "      <tspan fill=\"yellow\" stroke=\"darkgreen\" text-decoration=\"underline\">different </tspan>\n"
        + "      <tspan fill=\"yellow\" stroke=\"blue\">underlining</tspan>\n    </text></g>";
    const page = texts.page(runner, body, "", "width=\"1200\" height=\"400\"");
    const outer = page.ink(BLUE);
    const inner = page.ink(YELLOW);
    Expect.near(outer.x, 100, "underline of the text starts with the text", 1);
    Expect.near(outer.width, 34 * 36, "underline of the text spans all the words", 37);
    Expect.near(inner.x, 100 + 13 * 36, "underline of the word different", 1);
    assert.ok(inner.width < 11 * 36, "only the declaring tspan");
    assert.ok(page.strokes("#006400").length > 0, "stroke of the declaring tspan");
});

suite.test("text rendering order", "fills all the glyphs of a chunk before stroking them", (runner) => {
    const paint = "x=\"10\" y=\"60\" fill=\"red\" stroke=\"blue\" stroke-width=\"2\" letter-spacing=\"-6\"";
    const page = texts.page(runner, texts.text(paint, "ABC"));
    const glyphs = page.glyphs();
    const fills = glyphs.map((glyph, i) => ([0, 2].includes(glyph.mode) ? i : -1)).filter((i) => i !== -1);
    const strokes = glyphs.map((glyph, i) => ([1, 2].includes(glyph.mode) ? i : -1)).filter((i) => i !== -1);
    assert.equal(fills.length, 3);
    assert.equal(strokes.length, 3);
    assert.ok(Math.max(...fills) < Math.min(...strokes), "modes " + glyphs.map((glyph) => glyph.mode).join(","));
});

suite.test(["text rendering order", "paint-order"], "strokes the whole chunk before filling it", (runner) => {
    const paint = "x=\"10\" y=\"60\" fill=\"red\" stroke=\"blue\" stroke-width=\"2\" paint-order=\"stroke\"";
    const glyphs = texts.page(runner, texts.text(paint, "ABC")).glyphs();
    const fills = glyphs.map((glyph, i) => ([0, 2].includes(glyph.mode) ? i : -1)).filter((i) => i !== -1);
    const strokes = glyphs.map((glyph, i) => ([1, 2].includes(glyph.mode) ? i : -1)).filter((i) => i !== -1);
    assert.ok(Math.max(...strokes) < Math.min(...fills), "modes " + glyphs.map((glyph) => glyph.mode).join(","));
});

suite.test("objectBoundingBox", "of a paint on a tspan is the box of the whole text element", (runner) => {
    const body = "<defs><linearGradient id=\"g\"><stop offset=\"0\" stop-color=\"red\"/><stop offset=\"1\" stop-color=\"blue\"/>"
        + "</linearGradient></defs>" + texts.text("x=\"0\" y=\"40\"", "AAAA<tspan fill=\"url(#g)\">BBBB</tspan>");
    const page = texts.page(runner, body);
    const glyph = texts.glyph(page, "B");
    const x = 5 * ADVANCE;
    const color = glyph.color.pattern === undefined ? page.colorAt(x, 35) : page.colorOf(glyph, x, 35);
    Expect.color(color, [1 - x / 96, 0, x / 96], "gradient position over eight characters");
});

suite.test("textPath", "places the glyphs along the path from its start, ignoring y", (runner) => {
    const page = texts.page(runner, texts.onPath(LINE, "", "ABC", "y=\"200\""));
    ["A", "B", "C"].forEach((character, i) => {
        texts.at(page, character, 10 + ADVANCE * i, 50);
        texts.turned(texts.glyph(page, character), 0, "along a horizontal path");
    });
});

suite.test("textPath", "turns each glyph to the direction of the path", (runner) => {
    const down = texts.page(runner, texts.onPath("M 50 10 L 50 200", "", "AB"));
    texts.at(down, "B", 50, 10 + ADVANCE);
    texts.turned(texts.glyph(down, "B"), 90, "downward path");
    const back = texts.page(runner, texts.onPath("M 310 50 L 10 50", "", "AB"));
    texts.at(back, "A", 310, 50);
    texts.turned(texts.glyph(back, "A"), 180, "leftward path");
});

suite.test("textPath side", "right puts the text on the reversed path", (runner) => {
    const page = texts.page(runner, texts.onPath(LINE, "side=\"right\"", "AB"));
    texts.at(page, "A", 310, 50);
    texts.turned(texts.glyph(page, "A"), 180, "reversed");
    const normal = texts.page(runner, texts.onPath(LINE, "side=\"left\"", "AB"));
    texts.at(normal, "A", 10, 50);
});

suite.test("textPath startOffset", "is a distance or a percentage along the path", (runner) => {
    texts.at(texts.page(runner, texts.onPath(LINE, "startOffset=\"30\"", "A")), "A", 40, 50);
    texts.at(texts.page(runner, texts.onPath(LINE, "startOffset=\"50%\"", "A")), "A", 160, 50);
    texts.at(texts.page(runner, texts.onPath(LINE, "startOffset=\"2em\"", "A")), "A", 50, 50);
});

suite.test(["textPath startOffset", "pathLength"], "lengths are scaled by the pathLength of the path", (runner) => {
    const body = "<path id=\"p\" d=\"" + LINE + "\" pathLength=\"100\" fill=\"none\"/>"
        + texts.text("", "<textPath href=\"#p\" startOffset=\"50\">A</textPath>");
    texts.at(texts.page(runner, body), "A", 160, 50);
});

suite.test(["textPath startOffset", "text-anchor"], "text-anchor places the text around the offset", (runner) => {
    const middle = texts.page(runner, texts.onPath(LINE, "startOffset=\"50%\"", "ABCD", "text-anchor=\"middle\""));
    texts.at(middle, "A", 160 - 2 * ADVANCE, 50);
    const end = texts.page(runner, texts.onPath(LINE, "startOffset=\"100%\"", "ABCD", "text-anchor=\"end\""));
    texts.at(end, "A", 310 - 4 * ADVANCE, 50);
});

suite.test("textPath", "does not render glyphs whose mid-point is before the start of the path", (runner) => {
    const page = texts.page(runner, texts.onPath(LINE, "startOffset=\"-28\"", "ABCDE"));
    assert.equal(texts.word(page), "CDE");
    texts.at(page, "C", 6, 50);
});

suite.test("textPath", "does not render glyphs whose mid-point is past the end of the path", (runner) => {
    const page = texts.page(runner, texts.onPath("M 10 50 L 70 50", "", "ABCDEFGH"));
    assert.equal(texts.word(page), "ABCDE");
    const nothing = texts.page(runner, texts.onPath(LINE, "startOffset=\"150%\"", "ABC"));
    assert.equal(texts.word(nothing), "");
});

suite.test("textPath", "renders one circuit of a closed path, going past its start", (runner) => {
    const page = texts.page(runner, texts.onPath(SQUARE, "startOffset=\"90%\"", "ABCDEFGH"));
    assert.equal(texts.word(page), "ABCDEFGH");
    texts.at(page, "E", 18, 10);
    texts.turned(texts.glyph(page, "E"), 0, "back on the top side");
});

suite.test("textPath", "stops after one circuit of a closed path", (runner) => {
    const page = texts.page(runner, texts.onPath(SQUARE, "", "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmn"));
    assert.equal(texts.word(page), "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefg");
});

suite.test(["textPath", "text-anchor"], "wraps end and middle anchored text around a closed path", (runner) => {
    const end = texts.page(runner, texts.onPath(SQUARE, "", "ABCDEFGH", "text-anchor=\"end\""));
    assert.equal(texts.word(end), "ABCDEFGH");
    texts.at(end, "A", 10, 106);
    texts.turned(texts.glyph(end, "A"), -90, "going up the left side");
    const middle = texts.page(runner, texts.onPath(SQUARE, "", "ABCDEFGH", "text-anchor=\"middle\""));
    assert.equal(texts.word(middle), "ABCDEFGH");
    texts.at(middle, "E", 10, 10);
});

suite.test("textPath href", "may refer to a basic shape", (runner) => {
    const rectangle = "<rect id=\"s\" x=\"20\" y=\"30\" width=\"100\" height=\"60\" fill=\"none\"/>"
        + texts.text("", "<textPath href=\"#s\">A</textPath>");
    texts.at(texts.page(runner, rectangle), "A", 20, 30);
    const circle = "<circle id=\"s\" cx=\"100\" cy=\"100\" r=\"60\" fill=\"none\"/>" + texts.text("", "<textPath href=\"#s\">A</textPath>");
    const glyph = texts.glyph(texts.page(runner, circle), "A");
    Expect.near(glyph.x, 160, "circle starts at the right", 1);
    Expect.near(glyph.y, 100, "circle starts at the right", 1);
    texts.turned(glyph, 95.7, "clockwise", 1);
});

suite.test(["textPath side", "circle"], "right runs a shape in the other direction", (runner) => {
    const body = "<circle id=\"s\" cx=\"100\" cy=\"100\" r=\"60\" fill=\"none\"/>"
        + texts.text("", "<textPath href=\"#s\" side=\"right\">A</textPath>");
    texts.turned(texts.glyph(texts.page(runner, body), "A"), -95.7, "counter-clockwise", 1);
});

suite.test("textPath href", "uses the transform of the path but not those of its ancestors", (runner) => {
    const body = "<g transform=\"translate(100 100)\"><defs><path id=\"p\" transform=\"translate(0 30)\" d=\"M 10 20 L 300 20\"/></defs></g>"
        + texts.text("", "<textPath href=\"#p\">A</textPath>") + texts.text("transform=\"translate(5 100)\"", "<textPath href=\"#p\">B</textPath>");
    const page = texts.page(runner, body);
    texts.at(page, "A", 10, 50);
    texts.at(page, "B", 15, 150);
});

suite.test("textPath href", "scaling the path does not scale the text", (runner) => {
    const body = "<defs><path id=\"p\" transform=\"scale(2)\" d=\"M 5 25 L 150 25\"/></defs>" + texts.text("", "<textPath href=\"#p\">AB</textPath>");
    const page = texts.page(runner, body);
    texts.at(page, "B", 10 + ADVANCE, 50);
    Expect.near(texts.glyph(page, "B").size, 20, "font size");
});

suite.test("textPath path", "gives the path data directly and takes precedence over href", (runner) => {
    const alone = texts.text("", "<textPath path=\"M 10 80 L 300 80\">A</textPath>");
    texts.at(texts.page(runner, alone), "A", 10, 80);
    const both = texts.onPath(LINE, "path=\"M 10 80 L 300 80\"", "A");
    texts.at(texts.page(runner, both), "A", 10, 80);
});

suite.test("textPath path", "without any valid segment falls back to href", (runner) => {
    for (const data of ["", "garbage", "L 10 10"]) {
        texts.at(texts.page(runner, texts.onPath(LINE, "path=\"" + data + "\"", "A")), "A", 10, 50, "path \"" + data + "\"");
    }
});

suite.test("textPath path", "with a later error is used up to the error", (runner) => {
    const page = texts.page(runner, texts.onPath(LINE, "path=\"M 10 80 L 46 80 L oops\"", "ABCDE"));
    assert.equal(texts.word(page), "ABC");
    texts.at(page, "A", 10, 80);
});

suite.test("textPath xlink:href", "is used only when href is absent", (runner) => {
    const paths = "<defs><path id=\"p\" d=\"" + LINE + "\"/><path id=\"q\" d=\"M 10 90 L 300 90\"/></defs>";
    const old = paths + texts.text("", "<textPath xlink:href=\"#q\">A</textPath>");
    texts.at(texts.page(runner, old), "A", 10, 90);
    const both = paths + texts.text("", "<textPath href=\"#p\" xlink:href=\"#q\">A</textPath>");
    texts.at(texts.page(runner, both), "A", 10, 50);
});

suite.test("textPath href", "that is invalid leaves the content of the textPath unrendered", (runner) => {
    const body = "<g id=\"group\"/>" + texts.text("x=\"10\" y=\"40\"", "A<textPath href=\"#missing\">BC</textPath>")
        + texts.text("x=\"10\" y=\"80\"", "D<textPath href=\"#group\">EF</textPath>");
    assert.equal(texts.word(texts.page(runner, body)), "AD");
});

suite.test("textPath", "is followed by text positioned at the end of the path", (runner) => {
    const body = texts.onPath(LINE, "", "AB").replace("</textPath>", "</textPath>CD");
    const page = texts.page(runner, body);
    texts.at(page, "C", 310, 50);
    texts.at(page, "D", 310 + ADVANCE, 50);
});

suite.test(["textPath", "tspan x"], "x gives an offset along the path and y is ignored", (runner) => {
    const page = texts.page(runner, texts.onPath(LINE, "", "AB<tspan x=\"100\" y=\"200\">CD</tspan>"));
    texts.at(page, "C", 110, 50);
    texts.at(page, "D", 110 + ADVANCE, 50);
});

suite.test(["textPath", "tspan dx", "tspan dy"], "shift along and across the path", (runner) => {
    const content = "AB<tspan dx=\"20\" dy=\"-30\" fill=\"red\">up</tspan><tspan dy=\"30\">C</tspan>";
    const page = texts.page(runner, texts.onPath(LINE, "", content));
    texts.at(page, "u", 10 + 2 * ADVANCE + 20, 20);
    texts.at(page, "C", 10 + 4 * ADVANCE + 20, 50);
    Expect.color(texts.glyph(page, "p").color.rgb, RED, "tspan fill");
});

suite.test(["textPath", "letter-spacing", "rotate"], "apply spacing and supplemental rotation on the path", (runner) => {
    const page = texts.page(runner, texts.onPath(LINE, "", "ABC", "letter-spacing=\"5\" rotate=\"20\""));
    texts.at(page, "C", 10 + 2 * (ADVANCE + 5), 50);
    texts.turned(texts.glyph(page, "C"), 20, "rotate");
});

suite.test(["textPath textLength", "lengthAdjust"], "textLength applies to text on a path", (runner) => {
    const page = texts.page(runner, texts.onPath(LINE, "textLength=\"96\"", "ABCD"));
    texts.at(page, "D", 10 + 84, 50);
});

suite.test(["textPath", "unicode-bidi"], "applies bidirectional reordering on the path", (runner) => {
    const page = texts.page(runner, texts.onPath(LINE, "", "AB", "direction=\"rtl\" unicode-bidi=\"bidi-override\" text-anchor=\"end\""));
    texts.at(page, "B", 10, 50);
    texts.at(page, "A", 10 + ADVANCE, 50);
});

suite.test(["textPath", "writing-mode"], "maps the start of the path to the top for vertical text", (runner) => {
    const attributes = "style=\"writing-mode: vertical-rl; text-orientation: upright\"";
    const page = texts.page(runner, texts.onPath("M 50 10 L 50 280", "", "AB", attributes));
    const first = texts.glyph(page, "A");
    const second = texts.glyph(page, "B");
    texts.turned(first, 0, "up is 180 degrees from the direction of the path");
    assert.ok(second.y > first.y + 8, "advances down the path");
    Expect.near(first.x + first.width / 2, 50, "centred on the path", 1.5);
});

suite.test("textPath", "follows the curve of example toap01", (runner) => {
    const data = "M 100 200 C 200 100 300 0 400 100 C 500 200 600 300 700 200 C 800 100 900 100 900 100";
    const body = "<defs><path id=\"p\" d=\"" + data + "\"/></defs><text font-family=\"Mono\" font-size=\"42.5\" fill=\"blue\">"
        + "<textPath href=\"#p\">\n      We go up, then we go down, then up again\n    </textPath></text>";
    const page = texts.page(runner, body, "", "width=\"12cm\" height=\"3.6cm\" viewBox=\"0 0 1000 300\"");
    const curve = texts.bezier([[[100, 200], [200, 100], [300, 0], [400, 100]], [[400, 100], [500, 200], [600, 300], [700, 200]],
        [[700, 200], [800, 100], [900, 100], [900, 100]]]);
    assert.ok(texts.word(page).startsWith("Wegoup,thenwegodown"), texts.word(page));
    texts.follows(page, curve, 12 * CM / 1000, "toap01");
});

suite.test("textPath startOffset", "drops the glyphs that fall off the end as in example toap03", (runner) => {
    const body = "<defs><path id=\"p\" d=\"M 100 200 C 200 100 300 0 400 100 C 500 200 600 300 700 200 C 800 100 900 100 900 100\"/></defs>"
        + "<text font-family=\"Mono\" font-size=\"42.5\"><textPath href=\"#p\" startOffset=\"80%\">"
        + "We go up, then we go down, then up again</textPath></text>";
    const page = texts.page(runner, body, "", "width=\"12cm\" height=\"3.6cm\" viewBox=\"0 0 1000 300\"");
    const shown = texts.word(page);
    assert.ok(shown.startsWith("We") && shown.length < 12, shown);
});

suite.test(["textPath", "letter-spacing"], "follows the path of example toap04", (runner) => {
    const data = "M 100 125 C 150 125 250 175 300 175 C 350 175 450 125 500 125 C 550 125 650 175 700 175 C 750 175 850 125 900 125";
    const body = "<defs><path id=\"p\" d=\"" + data + "\"/></defs><text font-family=\"Mono\" font-size=\"60\" letter-spacing=\"2\">"
        + "<textPath href=\"#p\">\n      Choose shame or get war\n    </textPath></text>";
    const page = texts.page(runner, body, "", "width=\"1000\" height=\"300\"");
    const curve = texts.bezier([[[100, 125], [150, 125], [250, 175], [300, 175]], [[300, 175], [350, 175], [450, 125], [500, 125]],
        [[500, 125], [550, 125], [650, 175], [700, 175]], [[700, 175], [750, 175], [850, 125], [900, 125]]]);
    assert.ok(texts.word(page).startsWith("Chooseshame"), texts.word(page));
    texts.follows(page, curve, 1, "toap04");
});

suite.test("textPath method", "align keeps the glyphs and stretch bends their outlines along the path", (runner) => {
    const circle = "M 250 150 A 100 100 0 1 1 249.9 149.9";
    const aligned = texts.page(runner, texts.onPath(circle, "method=\"align\"", "ABCDEFGH", "fill=\"red\""));
    assert.equal(texts.word(aligned), "ABCDEFGH");
    const stretched = texts.page(runner, texts.onPath(circle, "method=\"stretch\"", "ABCDEFGH", "fill=\"red\""));
    const fills = stretched.fills(RED);
    assert.ok(fills.length > 0, "outlines painted as paths");
    for (const fill of fills) {
        for (const point of fill.segments.flatMap((segment) => segment.points)) {
            const radius = Math.hypot(point[0] - 150, point[1] - 150);
            assert.ok(radius > 92 && radius < 122, "outline point at radius " + radius);
        }
    }
});

suite.test("textPath spacing", "exact follows the layout rules and auto still renders the text", (runner) => {
    const exact = texts.page(runner, texts.onPath(LINE, "spacing=\"exact\"", "ABCD"));
    texts.at(exact, "D", 10 + 3 * ADVANCE, 50);
    const automatic = texts.page(runner, texts.onPath(LINE, "spacing=\"auto\"", "ABCD"));
    assert.equal(texts.word(automatic), "ABCD");
});
