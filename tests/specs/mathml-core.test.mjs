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
import { FontTables } from "../support/FontTables.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class Formula {
    render(runner, body, css = "", attributes = "") {
        return runner.render({
            xml: "<r><math xmlns=\"http://www.w3.org/1998/Math/MathML\"" + attributes + ">" + body + "</math></r>",
            css: "@font-face { font-family: Math; src: url(" + runner.fontUrl("NotoSansMath-Regular.ttf") + ") } math { font-family: Math } " + css
        }).page();
    }

    place(runner, body, css, attributes) {
        const page = this.render(runner, body, css, attributes);
        return page.of("glyph").filter((glyph) => glyph.text.trim() !== "");
    }

    centre(glyph) {
        return glyph.x + glyph.width / 2;
    }

    glyph(page, index) {
        return page.of("glyph").filter((glyph) => glyph.text.trim() !== "")[index];
    }

    tall(height, depth) {
        // A row with an operator and an mspace is itself an operator, which does not stretch to its own space: the number prevents it.
        return "<mpadded height=\"" + height + "px\" depth=\"" + depth + "px\"><mn>1</mn></mpadded>";
    }

    fence(runner, attributes, inside, describe) {
        const page = this.render(runner, "<mrow><mo" + attributes + ">(</mo>" + inside + "</mrow>");
        return JSON.stringify(page.of("glyph").filter((glyph) => glyph.text !== "1").map(describe));
    }
}

const suite = new SpecSuite("mathml-core");
const fixture = new Formula();
const PAIR = "<mn>1</mn><mn>2</mn>";

suite.test("math", "the display attribute selects a centred block or an inline formula", (runner) => {
    const centre = (attributes) => fixture.centre(fixture.place(runner, "<mn>1</mn>", "", attributes)[0]);
    Expect.near(centre(" display=\"block\""), 200, "block is centred", 1);
    Expect.near(centre(" display=\"BLOCK\""), 200, "the value is case insensitive", 1);
    assert.ok(centre(" display=\"inline\"") < 20, "inline");
    assert.ok(centre(" display=\"InLine\"") < 20, "inline in another case");
    assert.ok(centre(" display=\"centred\"") < 20, "an invalid value is inline");
    assert.ok(centre("") < 20, "no attribute is inline");
});

suite.test("math", "is laid out as CSS says when its display is not a math display", (runner) => {
    const glyph = fixture.place(runner, "<mn>1</mn>", "math { display: block }", " display=\"block\"")[0];
    assert.ok(glyph.x < 1, "x " + glyph.x);
});

suite.test("math", "the user agent style sheet resets inherited text properties", (runner) => {
    const measure = (css) => {
        const glyphs = fixture.place(runner, PAIR, css);
        return [glyphs[1].x - glyphs[0].x, glyphs[0].size];
    };
    const plain = measure("");
    const styled = measure("r { letter-spacing: 10px; word-spacing: 10px; direction: rtl; font-style: italic; font-weight: bold }");
    Expect.near(styled[0], plain[0], "no inherited spacing or direction");
    Expect.near(measure("r { font-size: 30px }")[1], 30, "the font size is inherited");
    const indented = fixture.place(runner, "<mn>1</mn>", "r { text-indent: 50px }", " display=\"block\"")[0];
    Expect.near(fixture.centre(indented), 200, "text-indent is zero", 1);
});

suite.test("dir", "is a presentational hint for direction and is case insensitive", (runner) => {
    const order = (body, attributes) => {
        const glyphs = fixture.place(runner, body, "", attributes);
        const x = (text) => glyphs.find((glyph) => glyph.text === text).x;
        return x("1") < x("2");
    };
    assert.equal(order(PAIR, ""), true, "left to right");
    assert.equal(order(PAIR, " dir=\"rtl\""), false, "right to left");
    assert.equal(order(PAIR, " dir=\"RTL\""), false, "any case");
    assert.equal(order(PAIR, " dir=\"auto\""), true, "no other value");
    assert.equal(order("<mrow dir=\"rtl\">" + PAIR + "</mrow>", ""), false, "on any element");
});

suite.test(["mathcolor", "mathbackground"], "set color and background color with the weight of a hint", (runner) => {
    const color = (css, value) => fixture.place(runner, "<mn mathcolor=\"" + value + "\">1</mn>", css)[0].color.rgb;
    assert.deepEqual(color("", "#ff0000"), [1, 0, 0], "a colour");
    assert.deepEqual(color("", "blue"), [0, 0, 1], "a named colour");
    assert.deepEqual(color("", "nonsense"), [0, 0, 0], "no colour");
    assert.deepEqual(color("* { color: blue }", "red"), [0, 0, 1], "any author rule wins");
    const page = fixture.render(runner, "<mn mathbackground=\"#00ff00\">1</mn>");
    assert.ok(page.box("#00ff00") !== undefined, "a background");
});

suite.test("mathsize", "is a presentational hint for font-size", (runner) => {
    const size = (css, value) => fixture.place(runner, "<mn mathsize=\"" + value + "\">1</mn>", css)[0].size;
    Expect.near(size("", "30px"), 30, "a length");
    Expect.near(size("", "150%"), 30, "a percentage");
    Expect.near(size("", "huge"), 20, "no length");
    Expect.near(size("mn { font-size: 24px }", "30px"), 24, "an author rule wins");
});

suite.test("displaystyle", "maps true and false to math-style normal and compact", (runner) => {
    const numerator = (attributes) => fixture.place(runner, "<mfrac><mn>1</mn><mn>2</mn></mfrac>", "", attributes)[0].size;
    Expect.near(numerator(" displaystyle=\"TRUE\""), 20, "true");
    assert.ok(numerator(" displaystyle=\"False\" display=\"block\"") < 18, "false");
    Expect.near(numerator(" display=\"block\" displaystyle=\"yes\""), 20, "another value is ignored");
});

suite.test("scriptlevel", "is a presentational hint for math-depth", (runner) => {
    const scales = new FontTables(new URL("../../manual/fonts/NotoSansMath-Regular.ttf", import.meta.url)).mathScales();
    const size = (value) => fixture.place(runner, "<mn scriptlevel=\"" + value + "\">1</mn>", "")[0].size;
    Expect.near(size("1"), 20 * scales.script, "one level");
    Expect.near(size("+1"), 20 * scales.script, "an addition");
    Expect.near(size("2"), 20 * scales.scriptScript, "two levels");
    Expect.near(size("-1"), 20 / 0.71, "a subtraction");
    Expect.near(size("1.5"), 20, "no unsigned integer");
    Expect.near(size("+-1"), 20, "two signs");
});

suite.test(["displaystyle", "scriptlevel"], "follows the example with a summation", (runner) => {
    const under = (attributes, script = "") => fixture.place(runner, "<munder" + attributes + "><mo>\u2211</mo><mi" + script
        + ">A</mi></munder>", "");
    const plain = under("");
    const display = under(" displaystyle=\"true\"");
    assert.ok(plain[0].code !== display[0].code || display[0].size > plain[0].size, "the summation is bigger in display style");
    assert.ok(plain[1].size < 20, "the script is scaled down");
    Expect.near(under("", " scriptlevel=\"0\"")[1].size, 20, "scriptlevel 0 keeps the size of the root");
});

suite.test("math", "does not wrap, float its children or take first-letter styles", (runner) => {
    const many = "<mn>1</mn><mo>+</mo>".repeat(40);
    const lines = new Set(fixture.place(runner, many, "mrow, math { white-space: normal }").map((glyph) => glyph.y.toFixed(1)));
    assert.equal(lines.size, 1, "one line");
    const floated = fixture.place(runner, PAIR, "mn + mn { float: left }");
    assert.ok(floated[0].text === "1" ? floated[1].x > floated[0].x : floated[0].x > floated[1].x, "a child does not float");
    const styled = fixture.place(runner, "<mn>1</mn>",
        "r::first-letter, r::first-line, math::first-letter, math::first-line { color: red }", " display=\"block\"");
    assert.deepEqual(styled[0].color.rgb, [0, 0, 0]);
});

suite.test("math", "keeps a horizontal writing mode on every element", (runner) => {
    const glyphs = fixture.place(runner, "<mrow>" + PAIR + "</mrow>", "math, mrow { writing-mode: vertical-rl }");
    Expect.near(glyphs[1].y, glyphs[0].y, "same baseline");
    assert.ok(glyphs[1].x > glyphs[0].x, "left to right");
});

suite.test("display: contents", "removes a MathML element with its content", (runner) => {
    const glyphs = fixture.place(runner, "<mn>1</mn><mrow><mn>2</mn></mrow>", "mrow { display: contents }");
    assert.deepEqual(glyphs.map((glyph) => glyph.text), ["1"]);
});

suite.test(["semantics", "maction"], "show their first child only", (runner) => {
    const text = (body) => fixture.place(runner, body, "").map((glyph) => glyph.text);
    assert.deepEqual(text("<semantics><mn>1</mn><annotation>2</annotation></semantics>"), ["1"], "semantics");
    assert.deepEqual(text("<maction><mn>3</mn><mn>4</mn></maction>"), ["3"], "maction");
});

suite.test("math", "adds padding, border and margin around a math box and aligns a given width at its start", (runner) => {
    const measure = (css) => {
        const glyphs = fixture.place(runner, PAIR, css);
        return { first: glyphs[0].x, gap: glyphs[1].x - glyphs[0].x };
    };
    const plain = measure("");
    Expect.near(measure("mn + mn { padding-left: 10px }").gap, plain.gap + 10, "padding");
    Expect.near(measure("mn + mn { margin-left: 10px }").gap, plain.gap + 10, "margin");
    Expect.near(measure("mn + mn { border-left: 10px solid }").gap, plain.gap + 10, "border");
    const wide = measure("mn { width: 100px }");
    Expect.near(wide.gap, 100, "a specified width is used");
    Expect.near(wide.first, plain.first, "with the content at its start");
});

suite.test(["mi", "mathvariant"], "draws a single letter identifier in italic unless the variant is normal", (runner) => {
    const text = (body) => fixture.place(runner, body, "").map((glyph) => glyph.text).join("");
    assert.equal(text("<mi>c</mi>"), "\u{1D450}", "one letter");
    assert.equal(text("<mi>cos</mi>"), "cos", "three letters");
    assert.equal(text("<mi mathvariant=\"normal\">c</mi>"), "c", "normal");
    assert.equal(text("<mi mathvariant=\"NORMAL\">c</mi>"), "c", "any case");
    assert.equal(text("<mi mathvariant=\"heavy\">c</mi>"), "\u{1D450}", "an invalid value has no effect");
    assert.equal(text("<mi>\u221E</mi>"), "\u221E", "no italic form");
    assert.equal(text("<mn>c</mn>"), "c", "only identifiers");
    assert.equal(text("<mtext>c</mtext>"), "c", "text stays");
});

suite.test("mo", "paints its text with its own color and visibility", (runner) => {
    const glyphs = fixture.place(runner, "<mn>1</mn><mo>+</mo><mn>2</mn>", "mo { color: red }");
    assert.deepEqual(glyphs.map((glyph) => glyph.color.rgb[0]), [0, 1, 0], "colour");
    const hidden = fixture.place(runner, "<mn>1</mn><mo>+</mo><mn>2</mn>", "mo { visibility: hidden }");
    assert.deepEqual(hidden.map((glyph) => glyph.text), ["1", "2"], "hidden");
    assert.ok(hidden[1].x - hidden[0].x > hidden[0].width + 5, "the hidden operator keeps its space");
});

suite.test(["lspace", "rspace"], "put the given space before and after an operator", (runner) => {
    const spaces = (attributes, css = "") => {
        const glyphs = fixture.place(runner, "<mn>1</mn><mo" + attributes + ">+</mo><mn>2</mn>", css);
        return [glyphs[1].x - glyphs[0].x - glyphs[0].width, glyphs[2].x - glyphs[1].x - glyphs[1].width];
    };
    const given = spaces(" lspace=\"10px\" rspace=\"20px\"");
    Expect.near(given[0], 10, "lspace");
    Expect.near(given[1], 20, "rspace");
    const relative = spaces(" lspace=\"2em\" rspace=\"3em\"", "mo { font-size: 10px }");
    Expect.near(relative[0], 20, "em of the operator");
    Expect.near(relative[1], 30, "em of the operator after it");
    const dictionary = spaces("");
    const doubled = spaces(" lspace=\"200%\"");
    Expect.near(doubled[0], 2 * dictionary[0], "a percentage of the dictionary value");
    Expect.near(spaces(" lspace=\"wide\"")[0], dictionary[0], "an invalid value is ignored");
});

suite.test("form", "decides the spacing of an operator by its place or by the attribute", (runner) => {
    const before = (body) => {
        const glyphs = fixture.place(runner, body, "");
        const index = glyphs.findIndex((glyph) => glyph.text === "+" || glyph.text === "\u2212");
        return glyphs[index + 1].x - glyphs[index].x - glyphs[index].width;
    };
    const infix = before("<mn>1</mn><mo>+</mo><mn>2</mn>");
    const prefix = before("<mo>+</mo><mn>2</mn>");
    assert.ok(infix > prefix + 1, "infix " + infix + ", prefix " + prefix);
    Expect.near(before("<mn>1</mn><mo form=\"prefix\">+</mo><mn>2</mn>"), prefix, "form attribute");
    Expect.near(before("<mn>1</mn><mo form=\"PREFIX\">+</mo><mn>2</mn>"), prefix, "any case");
    Expect.near(before("<mn>1</mn><mo form=\"middle\">+</mo><mn>2</mn>"), infix, "an invalid form is ignored");
    Expect.near(before("<mtext></mtext><mo>+</mo><mn>2</mn>"), prefix, "space-like children are not counted");
});

suite.test("mspace", "takes its width, ascent and depth from the attributes", (runner) => {
    const gap = (space) => {
        const glyphs = fixture.place(runner, "<mn>1</mn>" + space + "<mn>2</mn>", "");
        return glyphs[1].x - glyphs[0].x - glyphs[0].width;
    };
    Expect.near(gap("<mspace width=\"30px\"/>"), 30, "width");
    Expect.near(gap("<mspace width=\"1em\"/>"), 20, "em");
    Expect.near(gap("<mspace width=\"50%\"/>"), 0, "a percentage is no hint");
    Expect.near(gap("<mspace/>"), 0, "empty");
    const drawn = (attributes) => {
        const page = fixture.render(runner, "<mn>1</mn><mspace width=\"10px\"" + attributes + "/>", "mspace { background: red }");
        const box = page.box("#ff0000");
        const baseline = page.of("glyph").find((glyph) => glyph.text === "1").y;
        return { height: box.height, ascent: baseline - box.y };
    };
    const both = drawn(" height=\"30px\" depth=\"10px\"");
    Expect.near(both.height, 40, "height and depth");
    Expect.near(both.ascent, 30, "ascent");
    Expect.near(drawn(" height=\"30px\"").height, 30, "height only");
    const depth = drawn(" depth=\"10px\"");
    Expect.near(depth.height, 10, "depth only");
    Expect.near(depth.ascent, 0, "below the baseline");
});

suite.test("ms", "is laid out as text", (runner) => {
    // MathML 4 puts quotes around it, unless these attributes are empty.
    assert.equal(fixture.place(runner, "<ms lquote=\"\" rquote=\"\">ab</ms>", "").map((glyph) => glyph.text).join(""), "ab");
});

suite.test("mrow", "aligns the alphabetic baselines of its children", (runner) => {
    const glyphs = fixture.place(runner, "<mrow><mn mathsize=\"40px\">1</mn><mn>2</mn></mrow>", "");
    Expect.near(glyphs[1].y, glyphs[0].y, "baseline");
});

suite.test(["stretchy", "minsize", "maxsize"], "stretch a fence along the block axis", (runner) => {
    const shape = (attributes, inside = fixture.tall(50, 50)) => fixture.fence(runner, attributes, inside, (glyph) => [glyph.code, glyph.size]);
    const base = shape("", "");
    assert.notEqual(shape(""), base, "stretched to its siblings");
    assert.equal(shape(" stretchy=\"false\""), base, "stretchy false");
    assert.equal(shape(" stretchy=\"FALSE\""), base, "any case");
    assert.notEqual(shape(" maxsize=\"40px\""), shape(""), "maxsize limits the size");
    assert.notEqual(shape(" minsize=\"100px\"", ""), base, "minsize without siblings");
});

suite.test("largeop", "draws a large glyph only in normal math-style", (runner) => {
    const shape = (attributes, style) => {
        const glyph = fixture.place(runner, "<mo" + attributes + ">\u2211</mo>", "math { math-style: " + style + " }")[0];
        return JSON.stringify([glyph.code, glyph.size]);
    };
    const small = shape("", "compact");
    assert.notEqual(shape("", "normal"), small, "large in normal style");
    assert.equal(shape(" largeop=\"false\"", "normal"), small, "largeop false");
    assert.equal(shape(" largeop=\"true\"", "compact"), small, "compact keeps the base glyph");
});

suite.test("movablelimits", "false keeps a limit under the operator in compact style", (runner) => {
    const beside = (attributes) => {
        const glyphs = fixture.place(runner, "<munder><mo" + attributes + ">\u2211</mo><mn>7</mn></munder>", "math { math-style: compact }");
        return glyphs[1].x >= glyphs[0].x + glyphs[0].width - 0.5;
    };
    assert.equal(beside(""), true, "a summation has movable limits");
    assert.equal(beside(" movablelimits=\"false\""), false, "switched off");
});

suite.test(["mfrac", "linethickness"], "sets the thickness of the fraction bar", (runner) => {
    const draw = (attributes) => fixture.render(runner, "<mfrac" + attributes + "><mn>1</mn><mn>234</mn></mfrac>", "mfrac { color: red }");
    const bar = (attributes) => draw(attributes).box("#ff0000");
    const usual = bar("").height;
    assert.ok(usual > 0.3 && usual < 3, "default thickness " + usual);
    Expect.near(bar(" linethickness=\"10px\"").height, 10, "a length");
    Expect.near(bar(" linethickness=\"200%\"").height, 2 * usual, "a percentage of the default");
    Expect.near(bar(" linethickness=\"heavy\"").height, usual, "an invalid value is the default");
    assert.equal(draw(" linethickness=\"0\"").has("#ff0000"), false, "no bar");
    assert.equal(draw(" linethickness=\"-5px\"").has("#ff0000"), false, "a negative value is zero");
});

suite.test("mfrac", "centres numerator and denominator over a bar of the wider width", (runner) => {
    const page = fixture.render(runner, "<mn>0</mn><mfrac><mn>1</mn><mn>234</mn></mfrac>", "mfrac { color: red }");
    const bar = page.box("#ff0000");
    const glyphs = page.of("glyph").filter((glyph) => glyph.text.trim() !== "");
    const first = glyphs[2];
    const last = glyphs[glyphs.length - 1];
    Expect.near(bar.width, last.x + last.width - first.x, "as wide as the denominator");
    Expect.near(fixture.centre(glyphs[1]), bar.x + bar.width / 2, "numerator centred");
    Expect.near(bar.x - glyphs[0].x - glyphs[0].width, 1, "one pixel of padding around the fraction");
    assert.ok(glyphs[1].y < bar.y && first.y > bar.y + bar.height, "above and below the bar");
    assert.ok(bar.y < glyphs[0].y - 3, "the bar is on the math axis, above the baseline");
});

suite.test("mfrac", "paints the bar only when visible and needs exactly two children", (runner) => {
    const bar = (body, css = "") => fixture.render(runner, body, "mfrac { color: red } " + css).has("#ff0000");
    assert.equal(bar("<mfrac><mn>1</mn><mn>2</mn></mfrac>"), true, "visible");
    assert.equal(bar("<mfrac><mn>1</mn><mn>2</mn></mfrac>", "mfrac { visibility: hidden }"), false, "hidden");
    assert.equal(bar("<mfrac><mn>1</mn></mfrac>"), false, "one child");
    assert.equal(bar("<mfrac><mn>1</mn><mn>2</mn><mn>3</mn></mfrac>"), false, "three children");
    const glyphs = fixture.place(runner, "<mfrac><mn>1</mn><mn>2</mn><mn>3</mn></mfrac>", "");
    assert.ok(glyphs[2].x > glyphs[1].x && Math.abs(glyphs[2].y - glyphs[0].y) < 0.2, "laid out as a row");
});

suite.test(["mfrac", "math-shift"], "compacts the shift in the denominator", (runner) => {
    const power = "<msup><mi>x</mi><mn>2</mn></msup>";
    const glyphs = fixture.place(runner, "<mfrac>" + power + power + "</mfrac>", "");
    assert.ok(glyphs[0].y - glyphs[1].y > glyphs[2].y - glyphs[3].y + 0.5, "the denominator superscript is lower");
});

suite.test("msqrt", "draws a radical sign and an overbar over its whole content", (runner) => {
    const page = fixture.render(runner, "<msqrt><mn>1</mn><mo>+</mo><mn>2</mn></msqrt>", "msqrt { color: red }");
    const bar = page.box("#ff0000");
    const glyphs = page.of("glyph").filter((glyph) => glyph.text.trim() !== "");
    const surd = glyphs.find((glyph) => glyph.text === "\u221A");
    assert.deepEqual(surd.color.rgb, [1, 0, 0], "the sign has the color of the element");
    const content = glyphs.filter((glyph) => glyph.text !== "\u221A");
    Expect.near(bar.x, content[0].x, "the bar starts at the content");
    Expect.near(bar.width, content[2].x + content[2].width - content[0].x, "and covers all of it");
    assert.ok(surd.x < bar.x, "the sign is first");
    assert.ok(bar.y + bar.height < content[0].y, "the bar is above");
    assert.ok(content[1].x - content[0].x > content[0].width + 2, "the children form a row with operator spacing");
});

suite.test(["msqrt", "mroot"], "paint the radical only when visible", (runner) => {
    const page = fixture.render(runner, "<msqrt><mn>1</mn></msqrt>", "msqrt { color: red; visibility: hidden } mn { visibility: visible }");
    assert.equal(page.has("#ff0000"), false, "no bar");
    assert.deepEqual(page.of("glyph").map((glyph) => glyph.text), ["1"], "no sign");
    const root = fixture.render(runner, "<mroot><mn>1</mn><mn>2</mn></mroot>", "mroot { color: red; visibility: hidden } mn { visibility: visible }");
    assert.equal(root.has("#ff0000"), false, "no bar in a root with a degree");
    assert.equal(root.of("glyph").length, 2, "no sign in a root with a degree");
});

suite.test("mroot", "draws a small index before the radical", (runner) => {
    const scales = new FontTables(new URL("../../manual/fonts/NotoSansMath-Regular.ttf", import.meta.url)).mathScales();
    const glyphs = fixture.place(runner, "<mroot><mn>8</mn><mn>3</mn></mroot>", "");
    const find = (text) => glyphs.find((glyph) => glyph.text === text);
    Expect.near(find("8").size, 20, "base");
    Expect.near(find("3").size, 20 * scales.scriptScript, "the index is two levels down");
    assert.ok(find("3").x < find("8").x, "the index is first");
    assert.ok(find("3").y < find("8").y, "and raised");
    const three = fixture.place(runner, "<mroot><mn>8</mn><mn>3</mn><mn>2</mn></mroot>", "");
    assert.equal(three.length, 3, "three children are a row without a radical sign");
});

suite.test(["msqrt", "mroot", "math-shift"], "compact the shift of their content", (runner) => {
    const power = "<msup><mi>x</mi><mn>2</mn></msup>";
    const raise = (body) => {
        const glyphs = fixture.place(runner, body, "", " display=\"block\"").filter((glyph) => glyph.text !== "\u221A");
        return glyphs[0].y - glyphs[1].y;
    };
    assert.ok(raise(power) > raise("<msqrt>" + power + "</msqrt>") + 0.5, "square root");
    assert.ok(raise(power) > raise("<mroot>" + power + "<mn>3</mn></mroot>") + 0.5, "root");
});

suite.test("mstyle", "changes the style of its content and lays it out as a row", (runner) => {
    const scales = new FontTables(new URL("../../manual/fonts/NotoSansMath-Regular.ttf", import.meta.url)).mathScales();
    const glyphs = fixture.place(runner, "<mstyle scriptlevel=\"1\"><mn>1</mn><mo>+</mo><mn>2</mn></mstyle>", "");
    Expect.near(glyphs[0].size, 20 * scales.script, "script level one");
    Expect.near(glyphs[2].y, glyphs[0].y, "one row");
    assert.ok(glyphs[1].x > glyphs[0].x + glyphs[0].width, "with operator spacing");
});

suite.test("merror", "frames its content in red on light yellow", (runner) => {
    const page = fixture.render(runner, "<merror><mn>1</mn></merror><merror><mn>2</mn></merror>", "");
    const glyphs = page.of("glyph").filter((glyph) => glyph.text.trim() !== "");
    assert.ok(page.box("#ffffe0") !== undefined, "background");
    assert.ok(page.ink("#ff0000").width > 0, "border");
    Expect.near(glyphs[1].x - glyphs[0].x - glyphs[0].width, 2, "one pixel of border on each side");
});

suite.test(["mpadded", "width", "lspace"], "sets the width of the box and the position of its content", (runner) => {
    const glyphs = (attributes) => fixture.place(runner,
        "<mn>1</mn><mpadded" + attributes + "><mn>2</mn></mpadded><mn>3</mn>", "");
    const plain = glyphs("");
    Expect.near(plain[1].x, plain[0].x + plain[0].width, "no attribute");
    Expect.near(plain[2].x, plain[1].x + plain[1].width, "the content width");
    const wide = glyphs(" width=\"100px\"");
    Expect.near(wide[2].x - wide[1].x, 100, "width");
    Expect.near(glyphs(" width=\"5em\"")[2].x - plain[1].x, 100, "width in em");
    Expect.near(glyphs(" width=\"50%\"")[2].x, plain[2].x, "a percentage width is not a hint");
    const moved = glyphs(" lspace=\"15px\" width=\"100px\"");
    Expect.near(moved[1].x - plain[1].x, 15, "lspace");
    Expect.near(moved[2].x - plain[1].x, 100, "lspace does not add to the width");
    Expect.near(glyphs(" lspace=\"-15px\"")[1].x, plain[1].x, "a negative lspace is zero");
    Expect.near(glyphs(" lspace=\"50%\"")[1].x, plain[1].x, "a percentage lspace is ignored");
});

suite.test(["mpadded", "height", "depth"], "sets the ascent and descent of the box", (runner) => {
    const box = (attributes) => fixture.render(runner, "<mpadded" + attributes + "><mn>2</mn></mpadded>",
        "mpadded { background: red }").box("#ff0000");
    Expect.near(box(" height=\"30px\" depth=\"20px\"").height, 50, "height and depth");
    Expect.near(box(" height=\"2em\" depth=\"0\"").height, 40, "height in em");
    Expect.near(box(" height=\"-30px\" depth=\"20px\"").height, 20, "a negative height is zero");
    Expect.near(box(" height=\"30px\" depth=\"-20px\"").height, 30, "a negative depth is zero");
});

suite.test(["mpadded", "voffset"], "shifts the content towards the line over", (runner) => {
    const glyphs = (attributes) => fixture.place(runner,
        "<mn>1</mn><mpadded" + attributes + "><mn>2</mn></mpadded>", "");
    const baseline = glyphs("")[0].y;
    Expect.near(glyphs("")[1].y, baseline, "no offset");
    Expect.near(glyphs(" voffset=\"10px\"")[1].y, baseline - 10, "raised");
    Expect.near(glyphs(" voffset=\"-10px\"")[1].y, baseline + 10, "a negative offset is not clamped");
    Expect.near(glyphs(" voffset=\"50%\"")[1].y, baseline, "a percentage is ignored");
});

suite.test("mphantom", "takes the space of its content without painting it", (runner) => {
    const body = "<mn>1</mn><mphantom><mo>+</mo><mn>2</mn></mphantom><mn>3</mn>";
    const hidden = fixture.place(runner, body, "");
    const shown = fixture.place(runner, body, "mphantom { visibility: visible }");
    assert.equal(hidden.length, 2);
    assert.equal(shown.length, 4);
    Expect.near(hidden[1].x, shown[3].x, "same position after it");
});

suite.test(["msub", "msup", "msubsup"], "attach smaller scripts after the base", (runner) => {
    const scales = new FontTables(new URL("../../manual/fonts/NotoSansMath-Regular.ttf", import.meta.url)).mathScales();
    const sub = fixture.place(runner, "<msub><mn>1</mn><mn>2</mn></msub><mn>3</mn>", "");
    Expect.near(sub[1].size, 20 * scales.script, "subscript size");
    Expect.near(sub[1].x, sub[0].x + sub[0].width, "subscript after the base");
    assert.ok(sub[1].y > sub[0].y + 1, "subscript lowered");
    Expect.near(sub[2].y, sub[0].y, "the base stays on the baseline");
    assert.ok(sub[2].x > sub[1].x + sub[1].width, "space after the script");
    const sup = fixture.place(runner, "<msup><mn>1</mn><mn>2</mn></msup>", "");
    Expect.near(sup[1].size, 20 * scales.script, "superscript size");
    assert.ok(sup[1].y < sup[0].y - 3, "superscript raised");
    const both = fixture.place(runner, "<msubsup><mn>5</mn><mn>6</mn><mn>7</mn></msubsup>", "");
    Expect.near(both[1].x, both[2].x, "the scripts share their position");
    assert.ok(both[1].y > both[0].y && both[2].y < both[0].y, "below and above");
});

suite.test(["msub", "msup", "msubsup"], "are rows with another number of children", (runner) => {
    for (const body of ["<msub><mn>1</mn></msub><mn>2</mn>", "<msup><mn>1</mn><mn>2</mn><mn>3</mn></msup>",
        "<msubsup><mn>1</mn><mn>2</mn></msubsup>"]) {
        const glyphs = fixture.place(runner, body, "");
        for (const glyph of glyphs) {
            Expect.near(glyph.y, glyphs[0].y, "baseline");
            Expect.near(glyph.size, glyphs[0].size, "size");
        }
    }
});

suite.test("msubsup", "moves the subscript back by the italic correction of a large operator", (runner) => {
    const glyphs = fixture.place(runner, "<msubsup><mo>\u222B</mo><mn>0</mn><mn>1</mn></msubsup>", "",
        " display=\"block\"");
    assert.ok(glyphs[2].x > glyphs[1].x + 1, "the superscript is further than the subscript");
});

suite.test(["munder", "mover", "munderover"], "stack smaller scripts centred on the base", (runner) => {
    const scales = new FontTables(new URL("../../manual/fonts/NotoSansMath-Regular.ttf", import.meta.url)).mathScales();
    const under = fixture.place(runner, "<munder><mn>100</mn><mn>2</mn></munder>", "");
    Expect.near(under[3].size, 20 * scales.script, "underscript size");
    Expect.near(fixture.centre(under[3]), fixture.centre(under[1]), "underscript centred");
    assert.ok(under[3].y > under[0].y + 5, "underscript below");
    const over = fixture.place(runner, "<mover><mn>100</mn><mn>2</mn></mover>", "");
    Expect.near(over[3].size, 20 * scales.script, "overscript size");
    assert.ok(over[3].y < over[0].y - 10, "overscript above");
    const both = fixture.place(runner, "<munderover><mn>100</mn><mn>2</mn><mn>3</mn></munderover>", "");
    assert.ok(both[3].y > both[0].y && both[4].y < both[0].y, "second below, third above");
    Expect.near(fixture.centre(both[3]), fixture.centre(both[1]), "underscript centred");
});

suite.test(["munder", "mover", "munderover"], "are rows with another number of children", (runner) => {
    for (const body of ["<munder><mn>1</mn></munder><mn>2</mn>", "<mover><mn>1</mn><mn>2</mn><mn>3</mn></mover>",
        "<munderover><mn>1</mn><mn>2</mn></munderover>"]) {
        const glyphs = fixture.place(runner, body, "");
        for (const glyph of glyphs) {
            Expect.near(glyph.y, glyphs[0].y, "baseline");
        }
    }
});

suite.test(["mover", "accent", "accentunder"], "keep the size of accent scripts", (runner) => {
    const scales = new FontTables(new URL("../../manual/fonts/NotoSansMath-Regular.ttf", import.meta.url)).mathScales();
    const size = (body) => fixture.place(runner, body, "")[1].size;
    Expect.near(size("<mover accent=\"TRUE\"><mn>1</mn><mn>2</mn></mover>"), 20, "accent");
    Expect.near(size("<munder accentunder=\"true\"><mn>1</mn><mn>2</mn></munder>"), 20, "accentunder");
    Expect.near(size("<mover accent=\"yes\"><mn>1</mn><mn>2</mn></mover>"), 20 * scales.script, "invalid is false");
    Expect.near(size("<mover accentunder=\"true\"><mn>1</mn><mn>2</mn></mover>"), 20 * scales.script,
        "accentunder has no effect on an overscript");
    const both = (attributes) => fixture.place(runner,
        "<munderover" + attributes + "><mn>1</mn><mn>2</mn><mn>3</mn></munderover>", "");
    const accent = both(" accent=\"true\"");
    Expect.near(accent[1].size, 20 * scales.script, "underscript");
    Expect.near(accent[2].size, 20, "overscript accent");
    const accentunder = both(" accentunder=\"true\"");
    Expect.near(accentunder[1].size, 20, "underscript accent");
    Expect.near(accentunder[2].size, 20 * scales.script, "overscript");
});

suite.test(["munder", "mover", "movablelimits"], "place the scripts beside the base in compact style", (runner) => {
    const under = "<munder><mo>\u2211</mo><mn>1</mn></munder>";
    const inline = fixture.place(runner, under, "");
    assert.ok(inline[1].x >= inline[0].x + inline[0].width - 0.2, "beside the base inline");
    const block = fixture.place(runner, under, "", " display=\"block\"");
    assert.ok(block[1].x < block[0].x + block[0].width - 1, "below the base in a block");
    const fixed = fixture.place(runner, "<munder><mo movablelimits=\"false\">\u2211</mo><mn>1</mn></munder>", "");
    assert.ok(fixed[1].x < fixed[0].x + fixed[0].width - 1, "movablelimits false stays below");
    const over = fixture.place(runner, "<mover><mo>\u2211</mo><mn>1</mn></mover>", "");
    assert.ok(over[1].x >= over[0].x + over[0].width - 0.2, "superscript position");
});

suite.test(["munder", "mover", "stretchy"], "stretch an operator along the inline axis to the widest child",
    (runner) => {
        const narrow = fixture.place(runner, "<mo>\u2192</mo>", "");
        const wide = fixture.render(runner, "<mover><mo>\u2192</mo><mspace width=\"100px\"/></mover><mn>1</mn>", "");
        const after = wide.of("glyph").filter((glyph) => glyph.text.trim() !== "").pop();
        const fixedPage = fixture.render(runner,
            "<mover><mo stretchy=\"false\">\u2192</mo><mspace width=\"100px\"/></mover><mn>1</mn>", "");
        const fixedAfter = fixedPage.of("glyph").filter((glyph) => glyph.text.trim() !== "").pop();
        Expect.near(after.x, fixedAfter.x, "the box is as wide as the widest child either way");
        assert.ok(narrow[0].width < 100, "unstretched arrow");
        const fixedArrow = fixedPage.of("glyph").find((glyph) => glyph.text === "\u2192");
        Expect.near(fixedArrow.width, narrow[0].width, "stretchy false keeps its width");
        const arrow = wide.of("glyph").filter((glyph) => glyph.text !== "1");
        const reach = Math.max(...arrow.map((glyph) => glyph.x + glyph.width)) - Math.min(...arrow.map((glyph) => glyph.x));
        assert.ok(reach >= 99, "the arrow covers the other child, got " + reach);
    });

suite.test("mmultiscripts", "places pairs of scripts before and after the base", (runner) => {
    const scales = new FontTables(new URL("../../manual/fonts/NotoSansMath-Regular.ttf", import.meta.url)).mathScales();
    const body = "<mmultiscripts><mn>1</mn><mn>2</mn><mn>3</mn><mrow></mrow><mn>5</mn><mprescripts></mprescripts>"
        + "<mn>6</mn><mrow></mrow><mn>8</mn><mn>9</mn></mmultiscripts>";
    const glyphs = fixture.place(runner, body, "");
    const find = (text) => glyphs.find((glyph) => glyph.text === text);
    const base = find("1");
    Expect.near(base.size, 20, "base");
    for (const text of ["2", "3", "5", "6", "8", "9"]) {
        Expect.near(find(text).size, 20 * scales.script, "script " + text);
    }
    assert.ok(find("6").x < find("8").x && find("8").x < base.x, "prescripts in order");
    Expect.near(find("8").x, find("9").x, "a prescript pair is aligned at its end");
    assert.ok(base.x < find("2").x && find("2").x < find("5").x, "postscripts in order");
    Expect.near(find("2").x, find("3").x, "a postscript pair is aligned at its start");
    assert.ok(find("2").y > base.y && find("3").y < base.y, "first below, second above");
    assert.ok(find("8").y > base.y && find("9").y < base.y, "prescripts likewise");
    Expect.near(find("6").y, find("8").y, "all subscripts share one shift");
    Expect.near(find("5").y, find("3").y, "all superscripts share one shift");
});

suite.test("mmultiscripts", "is a row when its children are not pairs", (runner) => {
    for (const body of ["<mn>1</mn><mn>2</mn>", "<mn>1</mn><mn>2</mn><mn>3</mn><mprescripts></mprescripts><mn>4</mn>",
        "<mprescripts></mprescripts><mn>1</mn><mn>2</mn>"]) {
        const glyphs = fixture.place(runner, "<mmultiscripts>" + body + "</mmultiscripts>", "");
        for (const glyph of glyphs) {
            Expect.near(glyph.y, glyphs[0].y, "baseline");
        }
    }
});

suite.test(["mtable", "mtr", "mtd"], "lay out a table with padded cells and centred content", (runner) => {
    const row = (first, second) => "<mtr><mtd><mn>" + first + "</mn></mtd><mtd><mn>" + second + "</mn></mtd></mtr>";
    const glyphs = fixture.place(runner, "<mn>0</mn><mtable>" + row("1", "2") + row("333", "4") + "</mtable>", "");
    const find = (text) => glyphs.filter((glyph) => glyph.text === text);
    const one = find("1")[0];
    const two = find("2")[0];
    const wide = find("3");
    const four = find("4")[0];
    Expect.near(two.y, one.y, "one row");
    Expect.near(four.x, two.x, "one column");
    Expect.near(fixture.centre(one), fixture.centre(wide[1]), "content is centred in its cell");
    Expect.near(two.x - wide[2].x - wide[2].width, 16, "0.4em of padding on each side of a cell");
    assert.ok(one.y < find("0")[0].y && four.y > find("0")[0].y, "the table is centred on the axis");
});

suite.test(["mtd", "columnspan", "rowspan"], "span columns and rows", (runner) => {
    const cell = (text, attributes = "") => "<mtd" + attributes + "><mn>" + text + "</mn></mtd>";
    const columns = fixture.place(runner, "<mtable><mtr>" + cell("1") + cell("2") + "</mtr><mtr>"
        + cell("3", " columnspan=\"2\"") + "</mtr></mtable>", "");
    Expect.near(fixture.centre(columns[2]), (fixture.centre(columns[0]) + fixture.centre(columns[1])) / 2,
        "centred over two columns");
    const rows = fixture.place(runner, "<mtable><mtr>" + cell("1", " rowspan=\"2\"") + cell("2") + "</mtr><mtr>"
        + cell("3") + "</mtr></mtable>", "");
    Expect.near(rows[2].x, rows[1].x, "the next row starts in the second column");
});

suite.test(["mtable", "math-style"], "is compact and its cells are rows", (runner) => {
    const fraction = fixture.place(runner, "<mtable><mtr><mtd><mfrac><mn>1</mn><mn>2</mn></mfrac></mtd></mtr></mtable>",
        "", " display=\"block\"");
    assert.ok(fraction[0].size < 18, "compact style in a table");
    const sum = fixture.place(runner, "<mtable><mtr><mtd><mn>1</mn><mo>+</mo><mn>2</mn></mtd></mtr></mtable>", "");
    Expect.near(sum[2].y, sum[0].y, "one row in the cell");
    assert.ok(sum[1].x > sum[0].x + sum[0].width + 1, "operator spacing in the cell");
});

suite.test(["semantics", "annotation", "annotation-xml"], "render annotations when style sheets ask for them",
    (runner) => {
        const body = "<semantics><mn>1</mn><annotation>tex</annotation><annotation-xml><mn>3</mn></annotation-xml>"
            + "</semantics>";
        const text = (css) => fixture.place(runner, body, css).map((glyph) => glyph.text).join("");
        assert.equal(text(""), "1");
        assert.equal(text("semantics > :first-child { display: none } semantics > annotation { display: inline }"),
            "tex");
    });

suite.test(["display", "block math", "inline math"], "compute to flow layout outside MathML", (runner) => {
    const rows = (display) => {
        const page = runner.render({
            xml: "<r><p>x <a>y</a></p></r>", css: "p { display: block } a { display: " + display + " }"
        }).page();
        return page.find("y").y > page.find("x").y + 1;
    };
    assert.equal(rows("inline math"), false, "inline flow");
    assert.equal(rows("block math"), true, "block flow");
    // CSS Display 4, 2.2: without an outer display type it is block, except for ruby.
    assert.equal(rows("math"), true, "block by default");
});

suite.test(["text-transform", "math-auto"], "converts a text of a single character with an italic form", (runner) => {
    const text = (content) => runner.render({
        xml: "<r><a>" + content + "</a></r>",
        css: "@font-face { font-family: Math; src: url(" + runner.fontUrl("NotoSansMath-Regular.ttf")
            + ") } r { font-family: Math } a { text-transform: math-auto }"
    }).page().of("glyph").map((glyph) => glyph.text).join("").trim();
    assert.equal(text("x"), "\u{1D465}", "one letter");
    assert.equal(text("xy"), "xy", "two letters");
    assert.equal(text("1"), "1", "no italic mapping");
});

suite.test(["mmultiscripts", "math-shift"], "compacts the shift of subscripts before and after the separator",
    (runner) => {
        const power = "<msup><mi>x</mi><mn>2</mn></msup>";
        const blank = "<mrow></mrow>";
        const raise = (body) => {
            const glyphs = fixture.place(runner, "<mmultiscripts><mn>0</mn>" + body + "</mmultiscripts>", "",
                " display=\"block\"");
            return glyphs[1].y - glyphs[2].y;
        };
        const after = [raise(power + blank), raise(blank + power)];
        assert.ok(after[1] > after[0] + 0.5, "a postsubscript is compact and a postsuperscript is not");
        const before = [raise("<mprescripts></mprescripts>" + power + blank),
            raise("<mprescripts></mprescripts>" + blank + power)];
        assert.ok(before[1] > before[0] + 0.5, "the same for prescripts");
    });

suite.test(["mo", "lspace", "rspace"], "take the spacing of an infix operator from its dictionary category",
    (runner) => {
        const cases = [["<", 5, 5], ["\u2192", 5, 5], ["+", 4, 4], ["\u2212", 4, 4], ["\u00D7", 3, 3], [".", 3, 3],
            ["?", 3, 3], ["/", 0, 0], ["\\", 0, 0], [",", 0, 3], [";", 0, 3], [":", 0, 3], ["|", 5, 5],
            ["\u223C", 5, 5], ["&amp;&amp;", 4, 4], ["**", 3, 3], ["=\u0338", 5, 5], ["+\u20D2", 4, 4],
            ["+++", 5, 5], ["ab", 5, 5], ["\u03B1", 5, 5]];
        const widths = [0, 0, 0, 3.3333, 4.4444, 5.5556];
        for (const [text, left, right] of cases) {
            const page = fixture.render(runner, "<mn>1</mn><mo stretchy=\"false\">" + text + "</mo><mn>2</mn>", "");
            const glyphs = page.of("glyph").filter((glyph) => glyph.text.trim() !== "");
            const first = glyphs[0];
            const last = glyphs[glyphs.length - 1];
            const before = glyphs[1].x - first.x - first.width;
            // A combining overlay is drawn back over its base, so the operator ends where the furthest of its glyphs does.
            const after = last.x - Math.max(...glyphs.slice(1, -1).map((glyph) => glyph.x + glyph.width));
            Expect.near(before, widths[left], "lspace of " + text);
            Expect.near(after, widths[right], "rspace of " + text);
        }
    });

suite.test(["mo", "form"], "take the spacing of a prefix or postfix operator from its category", (runner) => {
    const em = 20 / 6;
    const prefix = [["\u2212", 0, 0], ["(", 0, 0], ["\u2202", em, 0], ["\u2211", em, em], ["\u222B", em, em]];
    for (const [text, left, right] of prefix) {
        const glyphs = fixture.place(runner, "<mn>0</mn><mrow><mo>" + text + "</mo><mn>1</mn></mrow>", "");
        Expect.near(glyphs[1].x - glyphs[0].x - glyphs[0].width, left, "lspace of prefix " + text);
        Expect.near(glyphs[2].x - glyphs[1].x - glyphs[1].width, right, "rspace of prefix " + text);
    }
    for (const text of ["!", ")", "%", "\u2032"]) {
        const glyphs = fixture.place(runner, "<mrow><mn>1</mn><mo>" + text + "</mo></mrow><mn>2</mn>", "");
        Expect.near(glyphs[1].x - glyphs[0].x - glyphs[0].width, 0, "lspace of postfix " + text);
        Expect.near(glyphs[2].x - glyphs[1].x - glyphs[1].width, 0, "rspace of postfix " + text);
    }
});

suite.test(["mo", "stretchy"], "assembles a fence from parts beyond the largest variant", (runner) => {
    const page = fixture.render(runner, "<mrow><mo>(</mo>" + fixture.tall(150, 150) + "</mrow>", "");
    const parts = page.of("glyph").filter((glyph) => glyph.text !== "1");
    assert.ok(parts.length > 2, "several parts, got " + parts.length);
    const positions = parts.map((glyph) => glyph.y);
    assert.ok(Math.max(...positions) - Math.min(...positions) > 200, "stacked over the target height");
});

suite.test(["mover", "stretchy"], "assembles an arrow from parts to cover a wide base", (runner) => {
    const parts = fixture.render(runner, "<mover><mspace width=\"300px\" height=\"10px\"/><mo>\u2192</mo></mover>",
        "").of("glyph");
    const left = Math.min(...parts.map((glyph) => glyph.x));
    const right = Math.max(...parts.map((glyph) => glyph.x + glyph.width));
    assert.ok(right - left >= 299, "width " + (right - left));
});

suite.test(["text-transform", "math-auto", "mi"], "maps every character of the italic table", (runner) => {
    const pairs = [[0x131, 0x1D6A4], [0x237, 0x1D6A5], [0x3F4, 0x1D6F3], [0x2207, 0x1D6FB], [0x2202, 0x1D715],
        [0x3F5, 0x1D716], [0x3D1, 0x1D717], [0x3F0, 0x1D718], [0x3D5, 0x1D719], [0x3F1, 0x1D71A], [0x3D6, 0x1D71B]];
    const ranges = [[0x41, 0x5A, 0x1D3F3], [0x61, 0x7A, 0x1D3ED], [0x391, 0x3A1, 0x1D351], [0x3A3, 0x3A9, 0x1D351],
        [0x3B1, 0x3C9, 0x1D34B]];
    for (const [first, last, delta] of ranges) {
        for (let code = first; code <= last; code += 1) {
            pairs.push([code, code === 0x68 ? 0x210E : code + delta]);
        }
    }
    for (let start = 0; start < pairs.length; start += 12) {
        const group = pairs.slice(start, start + 12);
        const body = group.map((pair) => "<mi>" + String.fromCodePoint(pair[0]) + "</mi>").join("");
        const actual = fixture.place(runner, body, "").map((glyph) => glyph.text).join("");
        assert.equal(actual, group.map((pair) => String.fromCodePoint(pair[1])).join(""));
    }
});

suite.test(["mo", "symmetric"], "stretches symmetrically about the math axis unless switched off", (runner) => {
    const shape = (attributes) => fixture.fence(runner, attributes, fixture.tall(60, 0), (glyph) => [glyph.code, glyph.y.toFixed(1)]);
    assert.notEqual(shape(" symmetric=\"false\""), shape(""), "a fence");
    assert.equal(shape(" symmetric=\"true\""), shape(""), "symmetric by default");
});

suite.test(["mo", "maxsize", "minsize"], "accept percentages of the unstretched size", (runner) => {
    const shape = (attributes) => fixture.fence(runner, attributes, fixture.tall(60, 60), (glyph) => [glyph.code, glyph.size]);
    const plain = fixture.place(runner, "<mo>(</mo>", "");
    assert.equal(shape(" maxsize=\"100%\""), JSON.stringify([[plain[0].code, plain[0].size]]), "no stretching");
    assert.notEqual(shape(" maxsize=\"300%\""), shape(""), "three times the base glyph");
});

suite.test(["mo", "mrow"], "add the spacing of an embellished operator once, outside it", (runner) => {
    const gaps = (operator) => {
        const glyphs = fixture.place(runner, "<mn>1</mn>" + operator + "<mn>2</mn>", "");
        const last = glyphs[glyphs.length - 1];
        return [glyphs[1].x - glyphs[0].x - glyphs[0].width, last.x - glyphs[0].x];
    };
    const plain = gaps("<mo>+</mo>");
    const wrapped = gaps("<mrow><mo>+</mo></mrow>");
    Expect.near(wrapped[0], plain[0], "lspace");
    Expect.near(wrapped[1], plain[1], "and not twice");
});

suite.test("math", "lays out an unknown MathML element as a row", (runner) => {
    const glyphs = fixture.place(runner, "<nothing>" + PAIR + "</nothing>", "");
    Expect.near(glyphs[1].y, glyphs[0].y, "same baseline");
    assert.ok(glyphs[1].x > glyphs[0].x, "in order");
});

suite.test("math-depth", "scales font-size: math by 0.71 for each level", (runner) => {
    const size = (css) => runner.render({
        xml: "<r><p><a>x</a></p></r>", css: "p { math-depth: 0 } a { font-size: math; " + css + " }"
    }).page().find("x").size;
    Expect.near(size("math-depth: 0"), 20, "same depth");
    Expect.near(size("math-depth: 1"), 20 * 0.71, "one level");
    Expect.near(size("math-depth: 2"), 20 * 0.71 * 0.71, "two levels");
    Expect.near(size("math-depth: add(1)"), 20 * 0.71, "add");
    Expect.near(size("math-depth: -1"), 20 / 0.71, "negative depth");
});

suite.test("math-depth", "takes the first two levels from the MATH table of the inherited font", (runner) => {
    const font = new FontTables(new URL("../../manual/fonts/NotoSansMath-Regular.ttf", import.meta.url));
    const scales = font.mathScales();
    const size = (from, to) => runner.render({
        xml: "<r><p><a>x</a></p></r>",
        css: "@font-face { font-family: Math; src: url(" + runner.fontUrl("NotoSansMath-Regular.ttf") + ") } p { font-family: Math; math-depth: "
            + from + " } a { font-size: math; math-depth: " + to + " }"
    }).page().find("x").size;
    Expect.near(size(0, 1), 20 * scales.script, "script level");
    Expect.near(size(0, 2), 20 * scales.scriptScript, "script script level");
    Expect.near(size(0, 3), 20 * scales.scriptScript * 0.71, "beyond the table");
    Expect.near(size(1, 2), 20 * scales.scriptScript / scales.script, "from script to script script");
});

suite.test("math-depth", "auto-add adds one level under compact style", (runner) => {
    const size = (style) => runner.render({
        xml: "<r><p><a>x</a></p></r>", css: "p { math-style: " + style + " } a { math-depth: auto-add; font-size: math }"
    }).page().find("x").size;
    Expect.near(size("compact"), 20 * 0.71, "compact");
    Expect.near(size("normal"), 20, "normal");
});

suite.test("math-depth", "is inherited, accepts negative additions and ignores invalid values", (runner) => {
    const size = (css) => runner.render({
        xml: "<r><p><q><a>x</a></q></p></r>", css: "p { math-depth: 1 } a { font-size: math } " + css
    }).page().find("x").size;
    Expect.near(size("a { math-depth: add(0) }"), 20, "the same depth as the parent");
    Expect.near(size("q { math-depth: 2 } a { math-depth: add(1) }"), 20 * 0.71, "added to the inherited depth");
    Expect.near(size("a { math-depth: add(-1) }"), 20 / 0.71, "negative addition");
    Expect.near(size("a { math-depth: add(1); math-depth: 1.5 }"), 20 * 0.71, "a number that is no integer is invalid");
    Expect.near(size("p { math-depth: 3 } a { math-depth: 3 }"), 20, "font-size: math follows the change of depth, not the depth");
    Expect.near(runner.render({ xml: "<r><a>x</a></r>", css: "a { math-depth: 2 }" }).page().find("x").size, 20,
        "without font-size: math the size does not change");
});

suite.test("math-style", "is inherited and normal initially, and math elements set it by their display", (runner) => {
    const numerator = (body, css) => fixture.glyph(fixture.render(runner, body, css), 0).size;
    const fraction = "<mrow><mfrac><mi>a</mi><mi>b</mi></mfrac></mrow>";
    assert.ok(numerator(fraction, "mrow { math-style: compact }") < 18, "inherited by the fraction");
    assert.ok(numerator(fraction, "") < 18, "an inline math element is compact");
    Expect.near(numerator(fraction, "math { display: block math; math-style: normal }"), 20, "normal");
});

suite.test("math-style", "compact makes large operators and fractions smaller", (runner) => {
    const sum = (style) => {
        const page = fixture.render(runner, "<mo largeop=\"true\">\u2211</mo>", "math { math-style: " + style + " }");
        return fixture.glyph(page, 0);
    };
    const height = (glyph) => JSON.stringify([glyph.code, glyph.size]);
    assert.notEqual(height(sum("normal")), height(sum("compact")), "a larger glyph is used for display style");
    const numerator = (style) => fixture.glyph(fixture.render(runner, "<mfrac><mi>a</mi><mi>b</mi></mfrac>", "math { math-style: " + style + " }"), 0).size;
    Expect.near(numerator("normal"), 20, "normal fraction keeps the size");
    assert.ok(numerator("compact") < 18, "compact fraction shrinks its parts");
});

suite.test("math-depth", "follows each step of the scale factor procedure with the MATH table", (runner) => {
    const scales = new FontTables(new URL("../../manual/fonts/NotoSansMath-Regular.ttf", import.meta.url)).mathScales();
    const size = (from, to) => runner.render({
        xml: "<r><p><a>x</a></p></r>",
        css: "@font-face { font-family: Math; src: url(" + runner.fontUrl("NotoSansMath-Regular.ttf") + ") } p { font-family: Math; math-depth: "
            + from + " } a { font-size: math; math-depth: " + to + " }"
    }).page().find("x").size;
    Expect.near(size(-1, 1), 20 * scales.script * 0.71, "to depth one from below zero");
    Expect.near(size(-1, 2), 20 * scales.scriptScript * 0.71, "from below zero past two");
    Expect.near(size(2, 0), 20 / scales.scriptScript, "a smaller depth inverts the factor");
    Expect.near(size(2, 4), 20 * 0.71 * 0.71, "deep levels use 0.71");
});

suite.test("math-style", "compact draws movable limits as scripts", (runner) => {
    const limit = (style) => {
        const page = fixture.render(runner, "<munder><mo movablelimits=\"true\">*</mo><mi>A</mi></munder>", "math { math-style: " + style + " }");
        const operator = fixture.glyph(page, 0);
        return fixture.glyph(page, 1).x >= operator.x + operator.width - 0.5;
    };
    assert.equal(limit("normal"), false, "under the operator");
    assert.equal(limit("compact"), true, "beside the operator");
});

suite.test("math-shift", "is inherited, normal initially and ignores other values", (runner) => {
    const raise = (css) => {
        const page = fixture.render(runner, "<mrow><msup><mi>x</mi><mn>2</mn></msup></mrow>", css);
        return fixture.glyph(page, 0).y - fixture.glyph(page, 1).y;
    };
    Expect.near(raise("mrow { math-shift: compact }"), raise("msup { math-shift: compact }"), "inherited");
    Expect.near(raise(""), raise("msup { math-shift: normal }"), "initial");
    Expect.near(raise("msup { math-shift: compact; math-shift: cramped }"), raise("msup { math-shift: compact }"), "invalid");
});

suite.test("math-shift", "compact lowers superscripts", (runner) => {
    const raise = (shift) => {
        const page = fixture.render(runner, "<msup><mi>x</mi><mn>2</mn></msup>", "msup { math-shift: " + shift + " }");
        return fixture.glyph(page, 0).y - fixture.glyph(page, 1).y;
    };
    assert.ok(raise("normal") > raise("compact") + 0.5, "normal " + raise("normal") + ", compact " + raise("compact"));
});
