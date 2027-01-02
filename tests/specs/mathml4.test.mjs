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
import { LEFT, MathProbe, PLUS, RIGHT, ROOT } from "../support/MathProbe.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("mathml4");
const probe = new MathProbe();
const RED = "#ff0000";
const MATHML = "http://www.w3.org/1998/Math/MathML";
const MN = (letter) => "<mn>" + letter + "</mn>";
const SPACES = ["veryverythin", "verythin", "thin", "medium", "thick", "verythick", "veryverythick"];

class Words {
    page(runner, body, css = "") {
        return runner.render({
            xml: "<r><math xmlns=\"" + MATHML + "\">" + body + "</math></r>",
            css: "@font-face { font-family: Math; src: url(" + runner.fontUrl("NotoSansMath-Regular.ttf") + ") } math { font-family: Math } " + css
        }).page();
    }

    between(runner, body) {
        // The distance from the 0 before the content to the 9 after it.
        const glyphs = this.page(runner, "<mn>0</mn>" + body + "<mn>9</mn>").of("glyph");
        return glyphs.find((glyph) => glyph.text === "9").x - glyphs.find((glyph) => glyph.text === "0").x;
    }
}

const words = new Words();

suite.test("2.1.2", "a prefix bound to the MathML namespace makes a formula", (runner) => {
    const fraction = (prefix) => runner.render({
        xml: "<r xmlns:m=\"" + MATHML + "\"><" + prefix + "math><" + prefix + "mfrac mathcolor=\"" + RED + "\"><" + prefix + "mn>1</" + prefix + "mn><"
            + prefix + "mn>2</" + prefix + "mn></" + prefix + "mfrac></" + prefix + "math></r>"
    }).page();
    assert.ok(fraction("m:").has(RED), "the bar of a fraction");
    assert.equal(fraction("").has(RED), false, "elements without the namespace are no formula");
});

suite.test("2.1.5.2", "each named space is a number of eighteenths of an em", (runner) => {
    const gap = (value) => {
        const { letter, all } = probe.render(runner, {}, MN("A") + "<mo lspace=\"" + value + "\" rspace=\"0\">+</mo>" + MN("B"));
        return all(PLUS)[0].x - probe.end(letter("A"));
    };
    SPACES.forEach((name, i) => {
        Expect.near(gap(name + "mathspace"), (i + 1) * 100 / 18, name);
        Expect.near(gap("negative" + name + "mathspace"), -(i + 1) * 100 / 18, "negative " + name);
    });
    Expect.near(gap("VeryThickMathSpace"), 600 / 18, "any case");
});

suite.test("2.1.5.2", "a named space is a length in other attributes too", (runner) => {
    const gap = (element) => {
        const { letter } = probe.render(runner, {}, MN("A") + element + MN("B"));
        return letter("B").x - probe.end(letter("A"));
    };
    Expect.near(gap("<mspace width=\"veryverythickmathspace\"/>"), 700 / 18, "mspace");
    Expect.near(gap("<mpadded width=\"thinmathspace\"><mspace width=\"80px\"/></mpadded>"), 300 / 18, "mpadded");
    Expect.near(gap("<mo lspace=\"0\" rspace=\"mediummathspace\">+</mo>"), probe.width(PLUS) + 400 / 18, "rspace");
});

suite.test("2.1.5.2.1", "an em follows the changes of size made by the element and by its ancestors", (runner) => {
    const spaced = MN("B") + "<mspace width=\"1em\"/>" + MN("C");
    const gap = (body) => {
        const { letter } = probe.render(runner, {}, body);
        return letter("C").x - probe.end(letter("B"));
    };
    Expect.near(gap(spaced), 100, "the size of the formula");
    Expect.near(gap("<msup>" + MN("A") + "<mrow>" + spaced + "</mrow></msup>"), 70, "in a script");
    Expect.near(gap("<mfrac><mrow>" + spaced + "</mrow>" + MN("A") + "</mfrac>"), 70, "in an inline fraction");
    Expect.near(gap("<mstyle scriptlevel=\"2\">" + spaced + "</mstyle>"), 50, "under scriptlevel");
    const { letter, all } = probe.render(runner, {}, MN("A") + "<mo rspace=\"0\" lspace=\"1em\" mathsize=\"50px\">+</mo>" + MN("B"));
    Expect.near(all(PLUS)[0].x - probe.end(letter("A")), 50, "mathsize is processed before lspace");
});

suite.test("2.1.6", "href makes any element a link", (runner) => {
    const body = "<mn href=\"http://www.example.com/one\">A</mn><mrow href=\"http://www.example.com/two\">" + MN("B") + MN("C") + "</mrow>"
        + "<mfrac href=\"http://www.example.com/three\">" + MN("D") + MN("E") + "</mfrac>" + MN("F");
    const { page, letter } = probe.render(runner, {}, body);
    const link = (name) => page.links().filter((item) => item.uri === "http://www.example.com/" + name);
    for (const [name, first, last] of [["one", "A", "A"], ["two", "B", "C"], ["three", "D", "E"]]) {
        const found = link(name);
        assert.ok(found.length > 0, "link " + name);
        for (const text of [first, last]) {
            const middle = probe.centre(letter(text));
            assert.ok(found.some((item) => item.box.x0 <= middle && item.box.x1 >= middle), name + " covers " + text);
            assert.ok(found.every((item) => item.box.x1 < probe.centre(letter("F"))), name + " does not cover the rest");
        }
    }
});

suite.test("2.1.6", "href leads to the element with the id", (runner) => {
    const { page, letter } = probe.render(runner, {}, "<mn href=\"#target\">A</mn><mspace width=\"100px\"/><mn id=\"target\">B</mn>");
    const [link] = page.links();
    assert.equal(link.destination.page, 1);
    assert.ok(link.box.x1 < letter("B").x, "only the first number is a link");
});

suite.test("2.1.6", "lang and xml:lang set the language of the content", (runner) => {
    const { letter } = probe.render(runner, {}, "<mrow lang=\"es\">" + MN("A") + "</mrow><mrow xml:lang=\"es\">" + MN("B") + "</mrow>" + MN("C")
        + "<mrow lang=\"es\"><mn lang=\"\">D</mn></mrow>", { css: "mn:lang(es) { color: " + RED + " }" });
    [["A", RED], ["B", RED], ["C", "#000000"], ["D", "#000000"]].forEach(([name, color]) => Expect.color(letter(name).color.rgb, color, name));
});

suite.test("2.1.6", "xref and attributes of other namespaces are ignored", (runner) => {
    const places = (attributes) => probe.render(runner, {}, "<mrow><mn id=\"one\">A</mn><mo" + attributes + ">+</mo>" + MN("B") + "</mrow>")
        .glyphs.map((glyph) => [glyph.index, glyph.x, glyph.y]);
    assert.deepEqual(places(" xref=\"one\" xmlns:o=\"urn:other\" o:lspace=\"50px\" o:stretchy=\"true\""), places(""));
});

suite.test("2.1.7", "white space is trimmed and collapsed in every token", (runner) => {
    const tokens = [["mtext", "Theorem 1:", "\n  Theorem\n\t 1:\n "], ["mi", "sin x", " sin \n x "], ["mn", "1 000", "\t1  000\t"], ["mo", "(", " ( "],
        ["ms", "a b", "  a   b  "]];
    for (const [name, clean, loose] of tokens) {
        const measure = (content, attributes = "") => words.between(runner, "<" + name + attributes + ">" + content + "</" + name + ">");
        Expect.near(measure(loose), measure(clean), name);
        Expect.near(measure(loose, " xml:space=\"preserve\""), measure(clean), name + " with xml:space");
    }
});

suite.test("2.1.7", "no-break spaces are neither trimmed nor collapsed", (runner) => {
    const width = (content) => words.between(runner, "<mtext>" + content + "</mtext>");
    const hard = width("a&#xA0;b") - width("ab");
    assert.ok(hard > 2, "a no-break space has a width, got " + hard);
    Expect.near(width("\n&#xA0;Theorem &#xA0;1:\n"), width("Theorem 1:") + 2 * hard, "one before the word and one more inside");
});

suite.test("2.1.7", "white space between elements is ignored", (runner) => {
    const loose = "\n  <mrow>\n    <mn>1</mn>\n    <mo>+</mo>\n    <mn>2</mn>\n  </mrow>\n";
    Expect.near(words.between(runner, loose), words.between(runner, "<mrow><mn>1</mn><mo>+</mo><mn>2</mn></mrow>"));
});

suite.test("2.2.1", "the fallbacks for programs without MathML are not shown", (runner) => {
    const image = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"50\" height=\"50\"><rect width=\"50\" height=\"50\" fill=\"" + RED + "\"/></svg>";
    const { page, glyphs } = probe.render(runner, {}, MN("A"), {
        files: { "formula.svg": image }, attributes: " altimg=\"formula.svg\" altimg-width=\"50px\" altimg-height=\"50px\" altimg-valign=\"top\" alttext=\"B\""
    });
    assert.deepEqual(glyphs.map((glyph) => glyph.index), [1], "the formula");
    assert.equal(page.has(RED), false, "no image");
});

suite.test("3.1.3.1", "several children are one inferred row", (runner) => {
    const content = MN("A") + "<mo>+</mo>" + MN("B");
    for (const name of ["msqrt", "mstyle", "merror", "mpadded", "mphantom", "menclose", "mtd"]) {
        const build = (inside) => {
            const attributes = name === "menclose" ? " notation=\"box\"" : "";
            const element = "<" + name + attributes + ">" + inside + "</" + name + ">";
            return MN("C") + (name === "mtd" ? "<mtable><mtr>" + element + "</mtr></mtable>" : element) + MN("D");
        };
        const places = (inside) => probe.render(runner, {}, build(inside)).glyphs.map((glyph) => [glyph.index, glyph.x.toFixed(1), glyph.y.toFixed(1)]);
        assert.deepEqual(places(content), places("<mrow>" + content + "</mrow>"), name);
    }
});

suite.test("3.1.3.1", "an element without children takes an empty row as its argument", (runner) => {
    for (const body of ["<msqrt></msqrt>", "<msqrt><mrow></mrow></msqrt>"]) {
        assert.equal(probe.render(runner, {}, MN("A") + body + MN("B")).all(ROOT).length, 1, body);
    }
    const gap = (body) => {
        const { letter } = probe.render(runner, {}, MN("A") + body + MN("B"));
        return letter("B").x - probe.end(letter("A"));
    };
    for (const name of ["mstyle", "mpadded", "mphantom", "mrow"]) {
        Expect.near(gap("<" + name + "></" + name + ">"), 0, name);
    }
});

suite.test("3.1.5.1", "a right-to-left formula is the mirror image, with the same shifts up and down", (runner) => {
    const body = "<msup>" + MN("A") + MN("B") + "</msup><msqrt>" + MN("C") + "</msqrt><msub>" + MN("D") + MN("E") + "</msub>";
    const parts = { constants: { superscriptShiftUp: 400, subscriptShiftDown: 200, radicalRuleThickness: 50, radicalVerticalGap: 50 } };
    const ltr = probe.render(runner, parts, body);
    const rtl = probe.render(runner, parts, body, { attributes: " dir=\"rtl\"" });
    const order = ({ glyphs }) => [...glyphs].sort((a, b) => a.x - b.x).map((glyph) => glyph.index);
    assert.deepEqual(order(ltr), [1, 2, ROOT, 3, 4, 5], "left to right");
    assert.deepEqual(order(rtl), [5, 4, 3, ROOT, 2, 1], "right to left");
    for (const name of ["B", "E"]) {
        const base = name === "B" ? "A" : "D";
        Expect.near(probe.rise(rtl.letter(base), rtl.letter(name)), probe.rise(ltr.letter(base), ltr.letter(name)), "shift of " + name, 2);
    }
});

suite.test("3.1.5.1", "dir on mrow and mstyle switches one subexpression", (runner) => {
    for (const name of ["mrow", "mstyle"]) {
        const { glyphs } = probe.render(runner, {}, MN("A") + "<" + name + " dir=\"RTL\">" + MN("B") + MN("C") + "</" + name + ">" + MN("D"));
        assert.deepEqual([...glyphs].sort((a, b) => a.x - b.x).map((glyph) => glyph.index), [1, 3, 2, 4], name);
    }
});

class Hebrew {
    order(runner, body, attributes = "", files = {}) {
        // The letters alef to dalet, the digits 1 and 2 and the letter A, each with an advance of its own.
        const characters = [[0x5d0, 1], [0x5d1, 2], [0x5d2, 3], [0x5d3, 4], [0x31, 5], [0x32, 6], [0x41, 7], [0x2f, 9], [0x5c, 10], [0x2215, 11], [0x29f5, 12],
            [0x28, LEFT], [0x29, RIGHT]];
        const { page, glyphs } = probe.render(runner, { characters }, body, { attributes, files });
        const marks = [...glyphs, ...page.images().map((image) => ({ index: "image", x: image.box.x }))];
        return marks.sort((a, b) => a.x - b.x).map((mark) => mark.index);
    }
}

const hebrew = new Hebrew();

suite.test("3.1.5.2", "the bidirectional algorithm is applied to each token on its own", (runner) => {
    const tokens = "<mtext>\u05d0\u05d1</mtext><mtext>\u05d2\u05d3</mtext>";
    assert.deepEqual(hebrew.order(runner, tokens), [2, 1, 4, 3], "the tokens go from left to right");
    assert.deepEqual(hebrew.order(runner, tokens, " dir=\"rtl\""), [4, 3, 2, 1], "and from right to left");
    for (const name of ["mi", "mn", "mo", "mtext"]) {
        assert.deepEqual(hebrew.order(runner, "<" + name + ">\u05d0\u05d112</" + name + ">"), [5, 6, 2, 1], "numbers in " + name);
    }
});

suite.test("3.1.5.2", "the base direction of a token is that of the formula or its own dir", (runner) => {
    const token = (attributes) => "<mtext" + attributes + ">A\u05d0</mtext>";
    assert.deepEqual(hebrew.order(runner, token("")), [7, 1], "left to right");
    assert.deepEqual(hebrew.order(runner, token(""), " dir=\"rtl\""), [1, 7], "inherited");
    assert.deepEqual(hebrew.order(runner, token(" dir=\"rtl\"")), [1, 7], "on the token");
    assert.deepEqual(hebrew.order(runner, token(" dir=\"ltr\""), " dir=\"rtl\""), [7, 1], "over the inherited one");
});

suite.test("3.1.5.2", "mirrored characters are mirrored in a right-to-left token and the solidus is not", (runner) => {
    const drawn = (text, attributes) => hebrew.order(runner, "<mtext" + attributes + ">" + text + "</mtext>");
    for (const [text, plain, mirrored] of [["(", LEFT, RIGHT], [")", RIGHT, LEFT], ["/", 9, 9], ["\\", 10, 10], ["\u2215", 11, 12]]) {
        assert.deepEqual(drawn(text, ""), [plain], text);
        assert.deepEqual(drawn(text, " dir=\"rtl\""), [mirrored], text + " from right to left");
    }
});

suite.test("3.1.5.2", "an mglyph is neutral and has no effect on the order", (runner) => {
    const files = { "glyph.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"20\" height=\"20\"><rect width=\"20\" height=\"20\" fill=\"" + RED + "\"/></svg>" };
    const characters = [[0x5d0, 1], [0x5d1, 2]];
    const { page, glyphs } = probe.render(runner, { characters }, "<mtext>\u05d0<mglyph src=\"glyph.svg\" alt=\"square\"/>\u05d1</mtext>", { files });
    const [alef, bet] = [1, 2].map((index) => glyphs.find((glyph) => glyph.index === index));
    const box = page.box(RED);
    assert.ok(bet.x < box.x && box.x < alef.x, "between the letters, from right to left");
});

suite.test("3.1.6", "scriptsizemultiplier changes the size by its power of the change of level", (runner) => {
    const size = (body, name = "B") => probe.render(runner, {}, body).letter(name).size;
    const script = (attributes, name) => "<" + name + attributes + "><msup>" + MN("A") + MN("B") + "</msup></" + name + ">";
    Expect.near(size(script(" scriptsizemultiplier=\"0.5\"", "mstyle")), 50, "one level");
    Expect.near(size(script(" scriptsizemultiplier=\"0.5\"", "mrow")), 50, "on any presentation element");
    Expect.near(size("<mstyle scriptsizemultiplier=\"0.6\"><msup>" + MN("A") + "<msup>" + MN("C") + MN("B") + "</msup></msup></mstyle>"), 36, "two levels");
    Expect.near(size("<mstyle scriptsizemultiplier=\"0.6\" scriptlevel=\"2\">" + MN("B") + "</mstyle>"), 36, "two levels at once");
    Expect.near(size("<mstyle scriptsizemultiplier=\"0.5\" scriptlevel=\"-1\">" + MN("B") + "</mstyle>"), 200, "one level up");
    Expect.near(size("<mstyle scriptsizemultiplier=\"0.5\"><mfrac>" + MN("B") + MN("A") + "</mfrac></mstyle>"), 50, "an inline fraction");
});

suite.test(["3.1.6", "3.1.9.2"], "scriptminsize stops the reduction of scripts, at 8pt by default", (runner) => {
    const size = (body, css = "") => probe.render(runner, {}, body, { css }).letter("B").size;
    const deep = (attributes) => "<mstyle scriptlevel=\"4\"" + attributes + ">" + MN("B") + "</mstyle>";
    Expect.near(size(deep(""), "math { font-size: 20px }"), 32 / 3, "the default");
    Expect.near(size(deep(" scriptminsize=\"40px\"")), 40, "a length");
    Expect.near(size("<mrow scriptminsize=\"60px\"><msup>" + MN("A") + "<msup>" + MN("C") + MN("B") + "</msup></msup></mrow>"), 60, "inherited by the scripts");
    Expect.near(size("<mstyle scriptminsize=\"1px\" scriptlevel=\"2\">" + MN("B") + "</mstyle>", "math { font-size: 12px }"), 6, "a smaller one");
});

suite.test(["3.1.6", "3.1.9.2"], "scriptminsize does not limit mathsize", (runner) => {
    const size = (body) => probe.render(runner, {}, body).letter("B").size;
    Expect.near(size("<mn mathsize=\"5px\">B</mn>"), 5, "under the default");
    Expect.near(size("<mstyle scriptminsize=\"50px\"><mn mathsize=\"20px\">B</mn></mstyle>"), 20, "under an explicit one");
    Expect.near(size("<mstyle mathsize=\"5px\"><msup>" + MN("A") + MN("B") + "</msup></mstyle>"), 5, "a script of a text that is already smaller keeps its size");
});

suite.test("3.1.9.2.1", "the attributes that change the size are processed in the order of the list", (runner) => {
    const size = (attributes) => probe.render(runner, {}, "<mstyle" + attributes + ">" + MN("B") + "</mstyle>").letter("B").size;
    Expect.near(size(" scriptlevel=\"+1\" scriptsizemultiplier=\"0.5\""), 50, "the multiplier before the level");
    Expect.near(size(" scriptlevel=\"+3\" scriptminsize=\"60px\""), 60, "the smallest size before the level");
    Expect.near(size(" mathsize=\"30px\" scriptlevel=\"+1\" scriptminsize=\"60px\""), 30, "mathsize last");
});

class Picture {
    constructor() {
        this.files = { "images/glyph.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"20\"><rect width=\"40\" height=\"20\" fill=\"" + RED + "\"/></svg>" };
    }

    draw(runner, attributes, { token = "mtext", extra = "", css = "", files = this.files, options = "" } = {}) {
        const glyph = "<mglyph src=\"images/glyph.svg\" alt=\"bar\"" + attributes + "/>";
        const result = probe.render(runner, {}, MN("A") + "<" + token + options + ">" + extra + glyph + "</" + token + ">" + MN("B"), { files, css });
        return { ...result, baseline: result.letter("A").y, gap: result.letter("B").x - probe.end(result.letter("A")) };
    }
}

const picture = new Picture();

suite.test("3.2.1.1", "mglyph shows an image on the baseline, at its natural size", (runner) => {
    const { page, letter, baseline, gap } = picture.draw(runner, "");
    Expect.box(page.box(RED), { x: probe.end(letter("A")), y: baseline - 20, width: 40, height: 20 }, "image");
    Expect.near(gap, 40, "room in the line");
});

suite.test("3.2.1.1", "mglyph keeps the proportions when only one of width and height is given", (runner) => {
    for (const [attributes, width, height] of [[" width=\"80px\"", 80, 40], [" height=\"10px\"", 20, 10], [" width=\"30px\" height=\"60px\"", 30, 60],
        [" height=\"0.5em\"", 100, 50]]) {
        const { page, baseline, gap } = picture.draw(runner, attributes);
        Expect.box(page.box(RED), { y: baseline - height, width, height }, attributes);
        Expect.near(gap, width, "room for" + attributes);
    }
});

suite.test("3.2.1.1", "valign raises or lowers the bottom of an mglyph", (runner) => {
    for (const [value, shift] of [["15px", 15], ["-15px", -15], ["1ex", 50], ["0", 0]]) {
        const { page, baseline } = picture.draw(runner, " valign=\"" + value + "\"");
        const box = page.box(RED);
        Expect.near(box.y + box.height, baseline - shift, value);
    }
});

suite.test("3.2.1.1", "mglyph is allowed in every token, next to characters", (runner) => {
    for (const token of ["mi", "mn", "mo", "mtext", "ms"]) {
        const { page, letter } = picture.draw(runner, "", { token, extra: "C" });
        Expect.near(page.box(RED).width, 40, token);
        Expect.near(page.box(RED).x, probe.end(letter("C")), "after the letter in " + token);
        assert.ok(letter("B").x >= page.box(RED).x + 40 - 0.2, "before what follows " + token);
    }
});

suite.test("3.2.1.1", "mathcolor has no effect on an mglyph and mathbackground shows through it", (runner) => {
    const plain = picture.draw(runner, " mathcolor=\"#0000ff\"");
    assert.ok(plain.page.has(RED) && !plain.page.has("#0000ff"), "the color of the image");
    const half = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"20\"><rect width=\"20\" height=\"20\" fill=\"" + RED + "\"/></svg>";
    const { page, baseline, letter } = picture.draw(runner, " mathbackground=\"#00ff00\"", { files: { "images/glyph.svg": half } });
    const start = probe.end(letter("A"));
    Expect.color(page.seenAt(start + 10, baseline - 10), RED, "the painted half");
    Expect.color(page.seenAt(start + 30, baseline - 10), "#00ff00", "the transparent half");
});

suite.test("3.2.1.1", "an mglyph whose image is missing does not remove the rest of the formula", (runner) => {
    const { letter } = picture.draw(runner, "", { files: {} });
    assert.ok(letter("B").x >= probe.end(letter("A")) - 0.2);
});

suite.test("3.2.1.1.3", "the example with braids places each image between its operators", (runner) => {
    const body = "<mrow><mi><mglyph src=\"images/glyph.svg\" alt=\"2 3 braid\"/></mi><mo>+</mo><mi><mglyph src=\"images/glyph.svg\" alt=\"1 3 2 braid\"/></mi>"
        + "<mo>=</mo><mi><mglyph src=\"images/glyph.svg\" alt=\"1 3 braid\"/></mi></mrow>";
    const { page, glyphs } = probe.render(runner, {}, body, { files: picture.files });
    const boxes = page.boxes(RED).sort((a, b) => a.x - b.x);
    assert.equal(boxes.length, 3, "three images");
    assert.equal(glyphs.length, 2, "two operators");
    const [plus, equal] = glyphs;
    Expect.near(plus.x - boxes[0].x - 40, 400 / 18, "before the plus sign");
    Expect.near(boxes[1].x - probe.end(plus), 400 / 18, "after the plus sign");
    Expect.near(equal.x - boxes[1].x - 40, 500 / 18, "before the equals sign");
});

class Variant {
    check(runner, variant, pairs, token = "mn") {
        // The font has only the expected characters, each with its own advance, so that any other one is drawn with another font.
        for (let start = 0; start < pairs.length; start += 30) {
            const group = pairs.slice(start, start + 30);
            const characters = group.map(([, target], i) => [target, i + 1]);
            const body = group.map(([source]) => "<" + token + " mathvariant=\"" + variant + "\">&#" + source + ";</" + token + ">").join("");
            const { glyphs } = probe.render(runner, { characters }, body);
            assert.equal(glyphs.length, group.length, variant + ": one glyph for each character");
            glyphs.forEach((glyph, i) => assert.ok(glyph.font.includes("Test") && glyph.index === i + 1,
                variant + " of U+" + group[i][0].toString(16) + " is U+" + group[i][1].toString(16)));
        }
    }

    range(first, last, target, holes = {}) {
        return Array.from({ length: last - first + 1 }, (unused, i) => [first + i, holes[first + i] ?? target + i]);
    }

    latin(upper, lower, holes) {
        return [...this.range(0x41, 0x5a, upper, holes), ...this.range(0x61, 0x7a, lower, holes)];
    }

    greek(start) {
        const symbols = [0x2202, 0x3f5, 0x3d1, 0x3f0, 0x3d5, 0x3f1, 0x3d6].map((code, i) => [code, start + 0x33 + i]);
        return [...this.range(0x391, 0x3a1, start), [0x3f4, start + 0x11], ...this.range(0x3a3, 0x3a9, start + 0x12), [0x2207, start + 0x19],
            ...this.range(0x3b1, 0x3c9, start + 0x1a), ...symbols];
    }

    digits(start) {
        return this.range(0x30, 0x39, start);
    }

    arabic(start, slots) {
        const letters = [0x627, 0x628, 0x62c, 0x62f, 0x647, 0x648, 0x632, 0x62d, 0x637, 0x64a, 0x643, 0x644, 0x645, 0x646, 0x633, 0x639, 0x641, 0x635, 0x642, 0x631,
            0x634, 0x62a, 0x62b, 0x62e, 0x630, 0x636, 0x638, 0x63a, 0x66e, 0x6ba, 0x6a1, 0x66f];
        return slots.map((slot) => [letters[slot], start + slot]);
    }
}

const variant = new Variant();

suite.test(["3.2.2", "8.2"], "mathvariant bold, italic and bold-italic are the mathematical characters of Unicode", (runner) => {
    variant.check(runner, "bold", [...variant.latin(0x1d400, 0x1d41a), ...variant.greek(0x1d6a8), ...variant.digits(0x1d7ce)]);
    variant.check(runner, "italic", [...variant.latin(0x1d434, 0x1d44e, { 0x68: 0x210e }), ...variant.greek(0x1d6e2)]);
    variant.check(runner, "bold-italic", [...variant.latin(0x1d468, 0x1d482), ...variant.greek(0x1d71c)]);
});

suite.test(["3.2.2", "8.2"], "mathvariant script, fraktur and double-struck use the letterlike symbols that fill their holes", (runner) => {
    variant.check(runner, "script", variant.latin(0x1d49c, 0x1d4b6, { 0x42: 0x212c, 0x45: 0x2130, 0x46: 0x2131, 0x48: 0x210b, 0x49: 0x2110, 0x4c: 0x2112,
        0x4d: 0x2133, 0x52: 0x211b, 0x65: 0x212f, 0x67: 0x210a, 0x6f: 0x2134 }));
    variant.check(runner, "fraktur", variant.latin(0x1d504, 0x1d51e, { 0x43: 0x212d, 0x48: 0x210c, 0x49: 0x2111, 0x52: 0x211c, 0x5a: 0x2128 }));
    variant.check(runner, "double-struck", [...variant.latin(0x1d538, 0x1d552, { 0x43: 0x2102, 0x48: 0x210d, 0x4e: 0x2115, 0x50: 0x2119, 0x51: 0x211a,
        0x52: 0x211d, 0x5a: 0x2124 }), ...variant.digits(0x1d7d8)]);
    variant.check(runner, "bold-script", variant.latin(0x1d4d0, 0x1d4ea));
    variant.check(runner, "bold-fraktur", variant.latin(0x1d56c, 0x1d586));
});

suite.test(["3.2.2", "8.2"], "mathvariant of the sans-serif and monospace styles", (runner) => {
    variant.check(runner, "sans-serif", [...variant.latin(0x1d5a0, 0x1d5ba), ...variant.digits(0x1d7e2)]);
    variant.check(runner, "bold-sans-serif", [...variant.latin(0x1d5d4, 0x1d5ee), ...variant.greek(0x1d756), ...variant.digits(0x1d7ec)]);
    variant.check(runner, "sans-serif-italic", variant.latin(0x1d608, 0x1d622));
    variant.check(runner, "sans-serif-bold-italic", [...variant.latin(0x1d63c, 0x1d656), ...variant.greek(0x1d790)]);
    variant.check(runner, "monospace", [...variant.latin(0x1d670, 0x1d68a), ...variant.digits(0x1d7f6)]);
});

suite.test(["3.2.2", "8.2"], "mathvariant of the Arabic styles", (runner) => {
    const run = (first, last) => Array.from({ length: last - first + 1 }, (unused, i) => first + i);
    variant.check(runner, "initial", variant.arabic(0x1ee20, [1, 2, 4, 7, ...run(9, 0x12), ...run(0x14, 0x17), 0x19, 0x1b]));
    variant.check(runner, "tailed", variant.arabic(0x1ee40, [2, 7, 9, 0xb, 0xd, 0xe, 0xf, 0x11, 0x12, 0x14, 0x17, 0x19, 0x1b, 0x1d, 0x1f]));
    variant.check(runner, "stretched", variant.arabic(0x1ee60, [1, 2, 4, ...run(7, 0xa), ...run(0xc, 0x12), ...run(0x14, 0x17), ...run(0x19, 0x1c), 0x1e]));
    variant.check(runner, "looped", variant.arabic(0x1ee80, [...run(0, 9), ...run(0xb, 0x1b)]));
    variant.check(runner, "double-struck", variant.arabic(0x1eea0, [1, 2, 3, ...run(5, 9), ...run(0xb, 0x1b)]));
});

suite.test("3.2.2", "mathvariant applies to every token and ignores the case of its value", (runner) => {
    for (const token of ["mi", "mn", "mtext"]) {
        variant.check(runner, "Bold-Fraktur", variant.range(0x41, 0x43, 0x1d56c), token);
    }
    const drawn = (body) => {
        const { glyphs } = probe.render(runner, { characters: [[0x1d41a, 1], [0x1d41b, 2], [0x61, 3], [0x62, 4], [0x22, 5]] }, body);
        return glyphs.map((glyph) => glyph.index).filter((index) => index < 5);
    };
    assert.deepEqual(drawn("<mi mathvariant=\"bold\">ab</mi>"), [1, 2], "an identifier of two letters");
    assert.deepEqual(drawn("<mo mathvariant=\"bold\">ab</mo>"), [1, 2], "an operator");
    assert.deepEqual(drawn("<ms mathvariant=\"bold\">ab</ms>"), [1, 2], "a string");
});

suite.test("3.2.2", "mathvariant on math and mstyle sets the default of the tokens inside", (runner) => {
    const characters = [[0x1d400, 1], [0x41, 2], [0x1d504, 3]];
    const drawn = (body, attributes = "") => probe.render(runner, { characters }, body, { attributes }).glyphs.map((glyph) => glyph.index);
    assert.deepEqual(drawn("<mstyle mathvariant=\"bold\"><mn>A</mn><mn mathvariant=\"fraktur\">A</mn></mstyle><mn>A</mn>"), [1, 3, 2], "mstyle");
    assert.deepEqual(drawn("<mn>A</mn><mn mathvariant=\"normal\">A</mn>", " mathvariant=\"bold\""), [1, 2], "math");
});

suite.test("3.2.2", "a mathematical character is not altered by mathvariant", (runner) => {
    const characters = [[0x1d434, 1], [0x1d400, 2], [0x1d468, 3], [0x2115, 4]];
    const body = "<mi mathvariant=\"bold\">\u{1d434}</mi><mi>\u{1d400}</mi><mi mathvariant=\"bold\">\u2115</mi>";
    assert.deepEqual(probe.render(runner, { characters }, body).glyphs.map((glyph) => glyph.index), [1, 2, 4]);
});

suite.test("3.2.2", "mathsize small and big are under and over the current size and normal is equal to it", (runner) => {
    const size = (value) => probe.render(runner, {}, "<mn mathsize=\"" + value + "\">A</mn>").letter("A").size;
    assert.ok(size("small") < 99, "small " + size("small"));
    assert.ok(size("big") > 101, "big " + size("big"));
    Expect.near(size("normal"), 100, "normal");
    Expect.near(size("BIG"), size("big"), "any case");
});

suite.test("3.2.3", "an SVG drawing is shown inside mtext, as in the example", (runner) => {
    const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"4cm\" height=\"4cm\" viewBox=\"0 0 400 400\">"
        + "<rect x=\"1\" y=\"1\" width=\"398\" height=\"398\" style=\"fill:none; stroke:blue\"/>"
        + "<path d=\"M 100 100 L 300 100 L 200 300 z\" style=\"fill:red; stroke:blue; stroke-width:3\"/></svg>";
    const { page, letter } = probe.render(runner, {}, "<mtable><mtr><mtd>" + MN("A") + "</mtd></mtr><mtr><mtd><mtext>" + svg + "</mtext></mtd></mtr></mtable>");
    const box = page.box(RED);
    const scale = 4 * 96 / 2.54 / 400;
    Expect.near(box.width, 200 * scale, "width of the triangle");
    Expect.near(box.height, 200 * scale, "height of the triangle");
    assert.ok(box.y > letter("A").y, "in the second row");
    Expect.near(box.x + box.width / 2, probe.centre(letter("A")), "centred in the column", 1);
});

suite.test("3.2.3", "a formula is allowed inside mtext, in line with its text", (runner) => {
    const { letter } = probe.render(runner, {}, "<mtext>A<math>" + MN("B") + "</math>C</mtext>");
    Expect.near(letter("B").x, probe.end(letter("A")), "after the text");
    Expect.near(letter("C").x, probe.end(letter("B")), "before the text");
    Expect.near(letter("B").y, letter("A").y, "on its baseline");
});

suite.test(["3.2.4.3", "3.2.5.3"], "the tokens of the examples are drawn as their content", (runner) => {
    const text = (body) => words.page(runner, body).of("glyph").map((glyph) => glyph.text).join("").trim();
    for (const [body, expected] of [["<mi>x</mi>", "\u{1d465}"], ["<mi>D</mi>", "\u{1d437}"], ["<mi>sin</mi>", "sin"], ["<mi></mi>", ""],
        ["<mi mathvariant=\"script\">L</mi>", "\u2112"], ["<mi> \u2026 </mi>", "\u2026"], ["<mn> 0.123 </mn>", "0.123"], ["<mn> 1,000,000 </mn>", "1,000,000"],
        ["<mn> 2.1e10 </mn>", "2.1e10"], ["<mn> 0xFFEF </mn>", "0xFFEF"], ["<mn> MCMLXIX </mn>", "MCMLXIX"], ["<mn> twenty-one </mn>", "twenty-one"]]) {
        assert.equal(text(body), expected, body);
    }
});

suite.test("3.2.6.1", "an operator is drawn as literally as possible", (runner) => {
    const text = (content) => words.page(runner, "<mo>" + content + "</mo>").of("glyph").map((glyph) => glyph.text).join("").trim();
    assert.equal(text(" \u2264 "), "\u2264", "one character");
    assert.equal(text(" &lt;= "), "<=", "two characters");
});
