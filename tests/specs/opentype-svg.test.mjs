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
import { gzipSync } from "node:zlib";
import { ColorTables } from "../support/ColorTables.mjs";
import { Compositor } from "../support/Compositor.mjs";
import { FontProbe } from "../support/FontProbe.mjs";
import { LayoutTable, Substitution } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { SvgTable } from "../support/SvgTable.mjs";

const [R, L, B, Y] = ["#ff0000", "#00ff00", "#0000ff", "#ffff00"];
const TEXT = "#008080";
const NONE = null;
const COLORS = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 0, 0, 102]];
// The gradient, the stem and the dot of the letter i in the examples of the chapter.
const GRADIENT = "<defs><linearGradient id=\"grad\" x1=\"0%\" y1=\"0%\" x2=\"0%\" y2=\"100%\"><stop offset=\"0%\" stop-color=\"darkblue\""
    + " stop-opacity=\"1\"/><stop offset=\"100%\" stop-color=\"#00aab3\" stop-opacity=\"1\"/></linearGradient></defs>";
const LETTER = [[200, 420, "#00048c"], [200, 215, "#00559f"], [200, 10, "#00a6b2"], [200, 570, "#00008b"], [200, 465, NONE], [50, 200, NONE],
    [350, 200, NONE]];

class SvgCases {
    font(records, options = {}) {
        // The outlines are rectangles over the whole glyph, so that one that is drawn is noticed anywhere.
        const { tables, colors, palettes, ...rest } = options;
        const plain = ColorTables.rectangle(0, 0, 1000, 800);
        const letters = Array.from({ length: 12 }, (unused, i) => i + 1);
        return new OpenTypeFont({
            advances: Object.fromEntries(letters.map((glyph) => [glyph, 1000])), outlines: Object.fromEntries(letters.map((glyph) => [glyph, plain])),
            ...rest, tables: {
                "SVG ": SvgTable.build(records), ...(colors === undefined ? {} : { "CPAL": ColorTables.palettes(colors, palettes) }), ...tables
            }
        });
    }

    each(contents, options) {
        // One document for each content; the first is that of the letter A.
        return this.font(contents.map((content, i) => [i + 1, i + 1, SvgTable.document("<g id=\"glyph" + (i + 1) + "\">" + content + "</g>")]), options);
    }

    look(runner, font, text = "A", css = "", extra = "") {
        return new Compositor(probe.render(runner, font, text, "color: " + TEXT + "; " + css, { extra: "@page { size: 3000px 200px } " + extra }));
    }

    square(attributes, x = 100) {
        // From 200 to 600 units above the baseline.
        return "<rect x=\"" + x + "\" y=\"-600\" width=\"400\" height=\"400\" " + attributes + "/>";
    }
}

const suite = new SpecSuite("opentype-svg");
const cases = new SvgCases();
const probe = new FontProbe();

suite.test("Coordinate systems", "puts the origin on the baseline, with y downwards and font units", (runner) => {
    const content = GRADIENT + "<rect x=\"100\" y=\"-430\" width=\"200\" height=\"430\" fill=\"url(#grad)\"/>"
        + "<rect x=\"100\" y=\"-635\" width=\"200\" height=\"135\" fill=\"darkblue\"/>";
    const font = cases.font([[1, 1, SvgTable.document(content, " id=\"glyph1\"")]]);
    cases.look(runner, font).check(LETTER, "example 2", 0, 0.03);
});

suite.test("Coordinate systems", "shifts and scales the glyph with a viewBox", (runner) => {
    const content = GRADIENT + "<rect x=\"100\" y=\"570\" width=\"200\" height=\"430\" fill=\"url(#grad)\"/>"
        + "<rect x=\"100\" y=\"365\" width=\"200\" height=\"135\" fill=\"darkblue\"/>";
    const shifted = cases.font([[1, 1, SvgTable.document(content, " id=\"glyph1\" viewBox=\"0 1000 1000 1000\"")]]);
    cases.look(runner, shifted).check(LETTER, "example 3", 0, 0.03);
    const halved = cases.font([[1, 1, SvgTable.document(cases.square("fill=\"" + B + "\""), " id=\"glyph1\" viewBox=\"0 0 2000 2000\"")]]);
    cases.look(runner, halved).check([[60, 110, B], [240, 290, B], [40, 200, NONE], [300, 200, NONE], [150, 350, NONE]], "2000 units");
    const sized = cases.font([[1, 1, SvgTable.document(cases.square("fill=\"" + B + "\""),
        " id=\"glyph1\" width=\"500\" height=\"500\" viewBox=\"0 0 1000 1000\"")]]);
    cases.look(runner, sized).check([[60, 110, B], [240, 290, B], [300, 200, NONE], [150, 350, NONE]], "width and height of 500");
});

suite.test("Coordinate systems", "has a viewport of one em, whatever the units of the font are", (runner) => {
    const document = SvgTable.document("<rect x=\"200\" y=\"-1200\" width=\"800\" height=\"800\" fill=\"" + B + "\"/>"
        + "<rect width=\"100%\" height=\"200\" fill=\"" + R + "\"/>", " id=\"glyph1\"");
    const font = cases.font([[1, 1, document]], { em: 2000, advances: { 1: 2000 } });
    cases.look(runner, font).check([[110, 210, B], [490, 590, B], [600, 400, NONE], [20, -50, R], [980, -50, R], [1050, -50, NONE]], "2000 units per em");
});

suite.test("Coordinate systems", "does not clip to the viewport", (runner) => {
    const content = "<rect x=\"-100\" y=\"-600\" width=\"1300\" height=\"700\" fill=\"" + B + "\"/>";
    const attributes = [" id=\"glyph1\"", " id=\"glyph1\" overflow=\"hidden\"", " id=\"glyph1\" clip=\"rect(0 10 10 0)\""];
    for (const attribute of attributes) {
        cases.look(runner, cases.font([[1, 1, SvgTable.document(content, attribute)]])).check([[500, 500, B], [500, -80, B], [1150, 300, B]], attribute);
    }
});

suite.test("SVG documents", "may be plain text or gzip data", (runner) => {
    const document = SvgTable.document("<g id=\"glyph1\">" + cases.square("fill=\"" + B + "\"") + "</g><g id=\"glyph2\">" + cases.square("fill=\"" + L
        + "\"") + "</g>");
    for (const data of [document, gzipSync(Buffer.from(document, "utf8"))]) {
        const canvas = cases.look(runner, cases.font([[1, 2, data]]), "AB");
        canvas.check([[300, 400, B], [700, 400, NONE]], "first glyph");
        canvas.check([[300, 400, L], [700, 400, NONE]], "second glyph", 1);
    }
});

suite.test("SVG documents", "serve separate ranges of glyphs and share elements, as example 4 does", (runner) => {
    const content = GRADIENT.replace("</defs>", "<g id=\"i-base\"><rect x=\"100\" y=\"570\" width=\"200\" height=\"430\" fill=\"url(#grad)\"/></g></defs>")
        + "<g id=\"glyph2\" transform=\"translate(0,-1000)\"><use xlink:href=\"#i-base\"/></g>"
        + "<g id=\"glyph5\" transform=\"translate(0,-1000)\"><use xlink:href=\"#i-base\"/>"
        + "<rect x=\"100\" y=\"365\" width=\"200\" height=\"135\" fill=\"darkblue\"/></g>"
        + "<g id=\"glyph6\" transform=\"translate(0,-1000)\"><use xlink:href=\"#i-base\"/>"
        + "<polygon fill=\"darkblue\" points=\"120,500 280,500 435,342 208,342\"/></g>";
    const shared = SvgTable.document(content);
    const other = SvgTable.document("<g id=\"glyph3\">" + cases.square("fill=\"" + R + "\"") + "</g>");
    const canvas = cases.look(runner, cases.font([[2, 2, shared], [3, 3, other], [5, 6, shared]]), "BEFC");
    canvas.check([...LETTER.slice(0, 3), [200, 570, NONE]], "glyph 2", 0, 0.03);
    canvas.check(LETTER, "glyph 5", 1, 0.03);
    canvas.check([...LETTER.slice(0, 3), [260, 580, "#00008b"], [120, 640, NONE]], "glyph 6", 2, 0.03);
    canvas.check([[300, 400, R], [700, 400, NONE]], "glyph 3", 3);
});

suite.test("Glyph identifiers", "render the element alone, as use does, wherever it is in the document", (runner) => {
    const document = SvgTable.document(cases.square("fill=\"" + R + "\"", 550) + "<g fill=\"" + R + "\" opacity=\"0.5\" transform=\"translate(300 0)\">"
        + "<g><g id=\"glyph1\"><rect x=\"100\" y=\"-600\" width=\"200\" height=\"400\"/>"
        + "<rect x=\"300\" y=\"-600\" width=\"200\" height=\"400\" fill=\"" + B + "\"/></g></g>" + cases.square("", 0) + "</g>");
    // Neither the fill, the opacity nor the transform of its ancestors reach the element.
    cases.look(runner, cases.font([[1, 1, document]])).check([[200, 400, "#000000"], [400, 400, B], [600, 400, NONE], [800, 400, NONE], [50, 400, NONE]],
        "nested element");
});

suite.test("Glyph identifiers", "render a shape that is the glyph itself, in or out of defs", (runner) => {
    const document = SvgTable.document("<defs>" + cases.square("id=\"glyph1\" fill=\"" + B + "\" transform=\"translate(100 0)\"") + "</defs>"
        + cases.square("id=\"glyph2\" fill=\"" + L + "\""));
    const canvas = cases.look(runner, cases.font([[1, 2, document]]), "AB");
    canvas.check([[150, 400, NONE], [550, 400, B], [650, 400, NONE]], "in defs");
    canvas.check([[150, 400, L], [550, 400, NONE]], "a rect", 1);
});

suite.test("Text layout", "is that of the font, and the outline replaces a description that is missing", (runner) => {
    const font = cases.each([cases.square("fill=\"" + B + "\""), cases.square("fill=\"" + L + "\"")], {
        advances: { 1: 600, 2: 1000, 3: 1000 }, tables: { "GSUB": LayoutTable.one(Substitution.single({ 3: 2 })) }
    });
    const canvas = cases.look(runner, font, "ABC");
    canvas.check([[300, 400, B], [650, 400, NONE], [750, 400, L], [950, 400, L], [1150, 400, NONE]], "B starts at 600");
    canvas.check([[1650, 50, TEXT], [2550, 750, TEXT]], "C has only an outline");
    cases.look(runner, font, "C", "font-feature-settings: \"test\"").check([[300, 400, L], [900, 700, NONE]], "after a substitution");
});

suite.test("Colors", "are numbers, keywords and the color of the text", (runner) => {
    const values = [["#ffbb00", [1, 187 / 255, 0]], ["#fb0", [1, 187 / 255, 0]], ["rgb(255,187,0)", [1, 187 / 255, 0]], ["rgb(100%,50%,0%)", [1, 0.5, 0]],
        ["darkolivegreen", "#556b2f"], ["lightgoldenrodyellow", "#fafad2"], ["grey", "#808080"], ["currentColor", "#123456"], ["currentcolor", "#123456"]];
    const font = cases.each(values.map(([value]) => cases.square("fill=\"" + value + "\"")));
    const canvas = cases.look(runner, font, "ABCDEFGHI", "color: #123456");
    values.forEach(([value, color], i) => canvas.check([[300, 400, color]], value, i));
});

suite.test("Colors", "take currentColor from a color property set in the document", (runner) => {
    const font = cases.each(["<g color=\"" + L + "\">" + cases.square("fill=\"currentColor\"") + "</g>"]);
    cases.look(runner, font).check([[300, 400, L]], "color attribute");
});

suite.test("Color palettes", "define a variable for each entry of the palette in use", (runner) => {
    const paint = (index) => cases.square("fill=\"var(--color" + index + ", yellow)\"");
    const contents = [paint(0), paint(1), paint(2), paint(9), paint("00")];
    const palettes = { entries: 2, starts: [0, 1] };
    const font = cases.each(contents, { colors: COLORS.slice(0, 3), palettes });
    const check = (canvas, colors, message) => colors.forEach((color, i) => canvas.check([[300, 400, color]], message + ", content " + i, i));
    check(cases.look(runner, font, "ABCDE"), [R, L, Y, Y, Y], "first palette by default");
    check(cases.look(runner, font, "ABCDE", "font-palette: --own", "@font-palette-values --own { font-family: Own; base-palette: 1;"
        + " override-colors: 1 #123456 }"), [L, "#123456", Y, Y, Y], "second palette with a color changed");
    check(cases.look(runner, cases.each(contents), "ABCDE"), [Y, Y, Y, Y, Y], "no CPAL table");
});

suite.test("Color palettes", "multiply the alpha of an entry into the opacity of the same property", (runner) => {
    const faint = "var(--color3, yellow)";
    const stops = "<linearGradient id=\"g\"><stop offset=\"0\" stop-color=\"" + faint + "\" stop-opacity=\"0.5\"/><stop offset=\"1\" stop-color=\"" + faint
        + "\" stop-opacity=\"0.5\"/></linearGradient>";
    const contents = [
        cases.square("fill=\"" + faint + "\""), cases.square("fill=\"" + faint + "\" fill-opacity=\"0.5\""),
        "<line x1=\"100\" y1=\"-400\" x2=\"500\" y2=\"-400\" stroke-width=\"400\" stroke=\"" + faint + "\" stroke-opacity=\"0.5\"/>",
        stops + cases.square("fill=\"url(#g)\""),
        "<g fill=\"" + faint + "\" fill-opacity=\"0.5\">" + cases.square("") + cases.square("fill=\"" + B + "\"", 550) + "</g>"
    ];
    const canvas = cases.look(runner, cases.each(contents, { colors: COLORS }), "ABCDE");
    ["fill", "fill and fill-opacity", "stroke and stroke-opacity", "stop-color and stop-opacity"].forEach((name, i) =>
        canvas.check([[300, 400, R, i === 0 ? 0.4 : 0.2]], name, i));
    // The child inherits the color with its alpha and the opacity as it was written.
    canvas.check([[300, 400, R, 0.2], [750, 400, B, 0.5]], "inherited", 4);
});

suite.test("SVG capabilities", "include gradients, clipping paths and opacity", (runner) => {
    const contents = [
        "<radialGradient id=\"g\"><stop offset=\"0.5\" stop-color=\"" + R + "\"/><stop offset=\"0.5\" stop-color=\"" + B + "\"/></radialGradient>"
            + cases.square("fill=\"url(#g)\""),
        "<clipPath id=\"c\"><rect x=\"100\" y=\"-400\" width=\"200\" height=\"200\"/></clipPath>" + cases.square("clip-path=\"url(#c)\" fill=\"" + B + "\""),
        "<g opacity=\"0.5\">" + cases.square("fill=\"" + R + "\"") + cases.square("fill=\"" + B + "\"", 300) + "</g>",
        "<g transform=\"rotate(-90)\"><rect x=\"200\" y=\"100\" width=\"400\" height=\"400\" fill=\"" + L + "\"/></g>",
        "<path d=\"M100-200H500V-600Z\" fill=\"" + B + "\"/><circle cx=\"800\" cy=\"-400\" r=\"100\" fill=\"" + R + "\"/>"
    ];
    const canvas = cases.look(runner, cases.each(contents), "ABCDE");
    canvas.check([[300, 400, R], [350, 400, R], [480, 400, B]], "radial gradient");
    canvas.check([[200, 300, B], [400, 300, NONE], [200, 500, NONE]], "clipping path", 1);
    canvas.check([[200, 400, R, 0.5], [400, 400, B, 0.5], [600, 400, B, 0.5]], "group opacity", 2);
    canvas.check([[300, 400, L], [700, 400, NONE]], "transform", 3);
    canvas.check([[450, 250, B], [150, 550, NONE], [800, 400, R], [890, 490, NONE]], "shapes", 4);
});

suite.test("SVG capabilities", "include PNG images, as in example 7", (runner) => {
    const image = new PngWriter().quadrants(20, [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0]]).toString("base64");
    const content = "<image x=\"100\" y=\"400\" width=\"400\" height=\"400\" xlink:href=\"data:image/png;base64," + image + "\"/>";
    const font = cases.font([[1, 1, SvgTable.document(content, " id=\"glyph1\" viewBox=\"0 1000 1000 1000\"")]]);
    cases.look(runner, font).check([[200, 500, R], [400, 500, L], [200, 300, B], [400, 300, Y], [700, 400, NONE]], "quadrants");
});

suite.test("SVG restrictions", "leave out the elements that OpenType does not allow", (runner) => {
    const red = cases.square("fill=\"" + R + "\"", 550);
    const nested = Buffer.from(SvgTable.document("<rect width=\"400\" height=\"400\" fill=\"" + R + "\"/>", " width=\"400\" height=\"400\""), "utf8");
    const restricted = [
        "<text x=\"550\" y=\"-200\" font-size=\"400\" fill=\"" + R + "\">MMM</text>",
        "<foreignObject x=\"550\" y=\"-600\" width=\"400\" height=\"400\"><svg width=\"400\" height=\"400\"><rect width=\"400\" height=\"400\" fill=\"" + R
            + "\"/></svg></foreignObject>",
        "<switch>" + red + "</switch>", "<a xlink:href=\"other\">" + red + "</a>",
        "<image x=\"550\" y=\"-600\" width=\"400\" height=\"400\" xlink:href=\"data:image/svg+xml;base64," + nested.toString("base64") + "\"/>",
        "<script>red</script>", "<title>red</title><desc>red</desc><metadata>red</metadata>"
    ];
    const canvas = cases.look(runner, cases.each(restricted.map((content) => cases.square("fill=\"" + B + "\"") + content)), "ABCDEFG");
    restricted.forEach((content, i) => canvas.check([[300, 400, B], [600, 400, NONE], [750, 400, NONE]], content, i));
    assert.equal(canvas.page.glyphs(R).length, 0, "no text");
});

suite.test("Animations", "are not run", (runner) => {
    const contents = ["<animate attributeName=\"fill\" from=\"" + R + "\" to=\"" + R + "\" dur=\"1s\" fill=\"freeze\"/>",
        "<set attributeName=\"fill\" to=\"" + R + "\"/>", "<animateTransform attributeName=\"transform\" type=\"translate\" from=\"450 0\" to=\"450 0\" dur=\"1s\"/>"]
        .map((animation) => "<rect x=\"100\" y=\"-600\" width=\"400\" height=\"400\" fill=\"" + B + "\">" + animation + "</rect>");
    const canvas = cases.look(runner, cases.each(contents), "ABC");
    contents.forEach((content, i) => canvas.check([[300, 400, B], [700, 400, NONE]], content, i));
});
