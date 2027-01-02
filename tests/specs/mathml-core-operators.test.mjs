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
import { ARROW, EQUAL, HAT, INTEGRAL, LEFT, MathProbe, PERCENT, PLUS, RIGHT, SUM, UP } from "../support/MathProbe.mjs";
import { OperatorDictionary } from "../support/OperatorDictionary.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const MN = (letter) => "<mn>" + letter + "</mn>";
const MO = (text, attributes = "") => "<mo" + attributes + ">" + text + "</mo>";
const EM = 100 / 18;

class Operators {
    constructor() {
        this.dictionary = new OperatorDictionary();
    }

    escape(text) {
        return [...text].map((character) => "&#" + character.codePointAt(0) + ";").join("");
    }

    rows(runner, parts, formulas) {
        // Each formula has a row of 100px of its own, with a font of 20px, so that the place of a glyph tells its formula.
        const codes = [...new Set(this.dictionary.contents().flatMap((text) => [...text].map((character) => character.codePointAt(0))))];
        const characters = [[0x41, 1], [0x42, 2], [0x43, 3], ...codes.map((code) => [code, PLUS])];
        const rendered = runner.render({
            xml: "<r>" + formulas.map((formula) => "<p>" + formula + "</p>").join("") + "</r>",
            files: { "own.ttf": probe.font({ ...parts, characters }).build() },
            css: "@font-face { font-family: Own; src: url(own.ttf) } @page { size: 400px 2000px } r { font-family: Own }"
                + " p { display: block; height: 100px; line-height: 100px } math { font-family: Own }"
        });
        const result = formulas.map(() => []);
        rendered.pages.forEach((page, number) => {
            for (const glyph of page.of("glyph").filter((item) => item.width > 0)) {
                const index = Math.round((glyph.width / glyph.size * 1000 - 300) / 50);
                result[20 * number + Math.floor(glyph.y / 100)].push({ ...glyph, index });
            }
        });
        return result.map((glyphs) => glyphs.sort((a, b) => a.x - b.x));
    }

    spacing(runner, form) {
        const contents = this.dictionary.contents();
        const formulas = contents.map((text) => probe.markup(MN("A") + MO(this.escape(text), " form=\"" + form + "\" stretchy=\"false\"") + MN("B")));
        const wrong = [];
        this.rows(runner, { bare: true }, formulas).forEach((glyphs, i) => {
            const { left, right } = this.dictionary.values(contents[i], form);
            const first = glyphs[0];
            const last = glyphs[glyphs.length - 1];
            const middle = glyphs.slice(1, -1);
            // An invisible operator shows only the sum of its spaces.
            const before = middle.length === 0 ? left * 20 : middle[0].x - probe.end(first);
            const after = last.x - Math.max(...[first, ...middle].map((glyph) => probe.end(glyph))) - (middle.length === 0 ? before : 0);
            if (Math.abs(before - left * 20) > 0.2 || Math.abs(after - right * 20) > 0.2) {
                wrong.push(this.escape(contents[i]) + " " + before.toFixed(2) + " " + after.toFixed(2));
            }
        });
        assert.deepEqual(wrong, [], "operators with the wrong space before and after");
    }

    property(runner, name, formula, expected) {
        // The strings of two characters have no properties and cannot stretch.
        const entries = ["infix", "prefix", "postfix"].flatMap((form) => this.dictionary.contents().filter((text) => [...text].length === 1)
            .map((text) => ({ text, form, properties: this.dictionary.values(text, form).properties })));
        const parts = {
            constants: { displayOperatorMinHeight: 1500, subscriptShiftDown: 200 }, inks: { 22: [0, 2000] },
            vertical: { [PLUS]: { variants: [[PLUS, 800], [22, 2000]] } }, horizontal: { [PLUS]: { variants: [[PLUS, 1150], [23, 6000]] } }
        };
        const rows = this.rows(runner, parts, entries.map((entry) => formula(MO(this.escape(entry.text), " form=\"" + entry.form + "\""))));
        const wrong = entries.filter((entry, i) => {
            const operator = rows[i].find((glyph) => ![1, 2, 3].includes(glyph.index));
            // The invisible operators paint nothing, and have none of these properties.
            return operator !== undefined && !expected(entry, operator, rows[i]);
        });
        assert.deepEqual(wrong.map((entry) => this.escape(entry.text) + " " + entry.form), [], "operators with the wrong " + name);
    }
}

const suite = new SpecSuite("mathml-core-operators");
const probe = new MathProbe();
const operators = new Operators();
const TALL = { inks: { 22: [0, 1000], 23: [0, 1600] } };
const VARIANTS = (glyph) => ({ ...TALL, vertical: { [glyph]: { variants: [[glyph, 800], [22, 1000], [23, 1600]] } } });

suite.test("B.1", "the spaces of every operator in infix form", (runner) => {
    operators.spacing(runner, "infix");
});

suite.test("B.1", "the spaces of every operator in prefix form", (runner) => {
    operators.spacing(runner, "prefix");
});

suite.test("B.1", "the spaces of every operator in postfix form", (runner) => {
    operators.spacing(runner, "postfix");
});

suite.test("B.1", "the operators that stretch along the block axis", (runner) => {
    const formula = (operator) => probe.markup("<mrow>" + probe.sized(40, 0, "A") + operator + "</mrow>");
    operators.property(runner, "block stretching", formula, ({ text, properties }, operator) =>
        (operator.index === 22) === (properties.includes("stretchy") && !operators.dictionary.stretchesInline(text)));
});

suite.test("B.1", "the operators that stretch along the inline axis", (runner) => {
    const formula = (operator) => probe.markup("<munder>" + operator + "<mpadded width=\"100px\">" + MN("A") + "</mpadded></munder>");
    operators.property(runner, "inline stretching", formula, ({ text, properties }, operator) =>
        (operator.index === 23) === (properties.includes("stretchy") && operators.dictionary.stretchesInline(text)));
});

suite.test("B.1", "the operators that are large in display style", (runner) => {
    operators.property(runner, "largeop", (operator) => probe.markup(operator, " displaystyle=\"true\""), ({ properties }, operator) =>
        (operator.index === 22) === properties.includes("largeop"));
});

suite.test("B.1", "the operators with movable limits", (runner) => {
    const formula = (operator) => probe.markup("<munder>" + operator + MN("A") + "</munder>");
    operators.property(runner, "movablelimits", formula, ({ properties }, operator, glyphs) =>
        (glyphs.find((glyph) => glyph.index === 1).x > probe.end(operator) - 1) === properties.includes("movablelimits"));
});

suite.test("3.2.4.2", "an operator without an entry for its form takes that of the infix, postfix and prefix forms, in this order", (runner) => {
    const spaces = (operator) => {
        const { letter, glyphs } = probe.render(runner, {}, MN("A") + operator + MN("B"));
        const middle = glyphs.filter((glyph) => glyph.index > 12)[0];
        return [middle.x - probe.end(letter("A")), letter("B").x - probe.end(middle)];
    };
    const cases = [[MO("("), 0, 0, "only a prefix entry"], [MO(")"), 0, 0, "only a postfix entry"], [MO("\u2211"), 3, 3, "a prefix entry with spaces"],
        [MO("+", " form=\"postfix\""), 5, 5, "a given form has no other"], [MO("(", " form=\"infix\""), 5, 5, "a given infix form has no other"],
        [MO("(", " form=\"Infix\""), 5, 5, "a given form in another case"], [MO("(", " form=\"none\""), 0, 0, "an invalid form does not count"]];
    for (const [operator, before, after, title] of cases) {
        const found = spaces(operator);
        Expect.near(found[0], before * EM, title + ", before");
        Expect.near(found[1], after * EM, title + ", after");
    }
});

suite.test("3.2.4.2", "a postfix operator without a postfix entry is taken as infix", (runner) => {
    const { letter, all } = probe.render(runner, {}, "<mrow>" + MN("A") + MO("+") + "</mrow>");
    Expect.near(all(PLUS)[0].x - probe.end(letter("A")), 4 * EM, "space of the infix form");
});

suite.test("3.2.4.2", "the form depends on the place among the children that are not space-like", (runner) => {
    const lead = (content) => {
        const { letter, all } = probe.render(runner, {}, content);
        return letter("A").x - probe.end(all(PLUS)[0]);
    };
    const trail = (content) => {
        const { letter, all } = probe.render(runner, {}, content);
        return all(PERCENT)[0].x - probe.end(letter("A"));
    };
    const space = "<mspace/>";
    for (const element of ["mrow", "mstyle", "mphantom", "merror", "mpadded", "msqrt", "nothing"]) {
        const wrap = (content) => "<" + element + ">" + content + "</" + element + ">";
        const draw = (content, glyph) => probe.render(runner, {}, wrap(content), { css: "mphantom { visibility: visible }" })
            .glyphs.filter((item) => item.index === glyph || item.index === 1).sort((a, b) => a.x - b.x);
        const first = draw(MO("+") + MN("A"), PLUS);
        Expect.near(first[1].x - probe.end(first[0]), 0, element + ", prefix");
        const last = draw(MN("A") + MO("%"), PERCENT);
        Expect.near(last[1].x - probe.end(last[0]), 0, element + ", postfix");
    }
    Expect.near(lead("<mtable><mtr><mtd>" + MO("+") + MN("A") + "</mtd></mtr></mtable>"), 0, "the row inside a cell");
    for (const blank of [space, "<mtext></mtext>", "<mrow></mrow>", "<mrow>" + space + "<mtext></mtext></mrow>", "<mpadded>" + space + "</mpadded>",
        "<mphantom>" + space + "</mphantom>"]) {
        Expect.near(lead(blank + MO("+") + MN("A")), 0, "before the operator: " + blank);
        Expect.near(trail(MN("A") + MO("%") + blank), 0, "after the operator: " + blank);
    }
    Expect.near(lead("<mphantom>" + MN("B") + "</mphantom>" + MO("+") + MN("A")), 4 * EM, "an mphantom with a number is not space-like");
    Expect.near(trail(MN("A") + MO("%") + "<mi></mi>"), 3 * EM, "an empty mi is not space-like");
});

suite.test("3.2.4.2", "an operator that is a script has the postfix form", (runner) => {
    // The circumflex stretches only as a postfix operator.
    const parts = { horizontal: { [HAT]: { variants: [[HAT, 1350], [24, 4000]] } } };
    const wide = "<mpadded width=\"200px\">" + MN("A") + "</mpadded>";
    assert.equal(probe.render(runner, parts, "<mover>" + wide + MO("^") + "</mover>").all(24).length, 1, "over");
    assert.equal(probe.render(runner, parts, "<munder>" + wide + MO("^") + "</munder>").all(24).length, 1, "under");
    assert.equal(probe.render(runner, parts, "<mover>" + MO("^") + wide + "</mover>").all(24).length, 0, "the base is infix");
});

suite.test("3.2.4.1", "the spaces of an operator go around the element that it embellishes", (runner) => {
    const constants = { subscriptShiftDown: 200, spaceAfterScript: 50, fractionRuleThickness: 50 };
    const plus = MO("+", " lspace=\"10px\" rspace=\"20px\"");
    const cases = [["<msub>" + plus + MN("C") + "</msub>", "msub"], ["<msup>" + plus + MN("C") + "</msup>", "msup"],
        ["<msubsup>" + plus + MN("C") + MN("C") + "</msubsup>", "msubsup"], ["<munder>" + plus + MN("C") + "</munder>", "munder"],
        ["<mover>" + plus + MN("C") + "</mover>", "mover"], ["<munderover>" + plus + MN("C") + MN("C") + "</munderover>", "munderover"],
        ["<mmultiscripts>" + plus + MN("C") + MN("C") + "</mmultiscripts>", "mmultiscripts"], ["<mfrac>" + plus + MN("C") + "</mfrac>", "mfrac"],
        ["<mrow>" + plus + "<mspace/></mrow>", "mrow"], ["<mstyle>" + plus + "</mstyle>", "mstyle"], ["<mpadded>" + plus + "</mpadded>", "mpadded"],
        ["<semantics>" + plus + "</semantics>", "semantics"], ["<maction>" + plus + "</maction>", "maction"],
        ["<nothing>" + plus + "</nothing>", "unknown element"], ["<mrow><msub>" + plus + MN("C") + "</msub></mrow>", "nested"]];
    for (const [content, title] of cases) {
        const { page, letter } = probe.render(runner, { constants }, MN("A") + content + MN("B"), { css: "math > :nth-child(2) { background: #ff0000 }" });
        const box = page.box("#ff0000");
        Expect.near(box.x - probe.end(letter("A")), 10, title + ", before");
        Expect.near(letter("B").x - box.x - box.width, 20, title + ", after");
    }
    const row = probe.render(runner, {}, MN("A") + "<mrow>" + plus + MN("C") + "</mrow>" + MN("B"));
    Expect.near(row.all(PLUS)[0].x - probe.end(row.letter("A")), 10, "a row with an operand keeps its spaces inside");
    Expect.near(row.letter("B").x, probe.end(row.letter("C")), "and has none outside");
});

suite.test("3.2.4.2", "the spaces are relative to the font of the operator and not to that of what embellishes it", (runner) => {
    const { page, letter } = probe.render(runner, {}, MN("A") + "<mstyle mathsize=\"50%\">" + MO("+", " mathsize=\"40px\" lspace=\"1em\" rspace=\"2em\"")
        + "</mstyle>" + MN("B"), { css: "mstyle { background: #ff0000 }" });
    const box = page.box("#ff0000");
    Expect.near(box.x - probe.end(letter("A")), 40, "lspace");
    Expect.near(letter("B").x - box.x - box.width, 80, "rspace");
});

suite.test("3.2.4", "fence and separator have no effect", (runner) => {
    const places = (attributes) => probe.render(runner, {}, MN("A") + MO("+", attributes) + MN("B")).glyphs.map((glyph) => glyph.x);
    assert.deepEqual(places(" fence=\"true\" separator=\"true\""), places(""));
});

suite.test("3.2.4.3", "a symmetric operator is centred on the axis and one that is not covers its siblings", (runner) => {
    const shape = (content) => {
        const parts = { constants: { axisHeight: 250 }, ...VARIANTS(LEFT) };
        const { letter, glyphs } = probe.render(runner, parts, "<mrow>" + content + "</mrow>");
        const sign = glyphs.find((glyph) => glyph.index > 12);
        return [sign.index, probe.rise(sign, letter("D"))];
    };
    // The siblings go up 1000 units: with the axis at 250, a symmetric sign goes from 1000 to -500.
    const both = shape(MO("(") + probe.sized(100, 0));
    assert.equal(both[0], 23, "1500 units need the variant of 1600");
    Expect.near(both[1], (1600 - 500) / 2, "centred on the axis", 3);
    const one = shape(MO("(", " symmetric=\"false\"") + probe.sized(100, 0));
    assert.equal(one[0], 22, "1000 units");
    Expect.near(one[1], 0, "from the baseline", 3);
    const uneven = shape(MO("(", " symmetric=\"false\"") + probe.sized(100, 50));
    assert.equal(uneven[0], 23, "1500 units");
    Expect.near(uneven[1], (1600 - 500) / 2, "centre of the target", 3);
});

suite.test("3.2.4.3", "an arrow is not symmetric unless asked, as in the example", (runner) => {
    const index = (attributes) => {
        const { glyphs } = probe.render(runner, { constants: { axisHeight: 250 }, ...VARIANTS(UP) }, probe.sized(100, 0) + MO("\u2191", attributes));
        return glyphs.find((glyph) => glyph.index > 12).index;
    };
    assert.equal(index(""), 22, "1000 units");
    assert.equal(index(" symmetric=\"true\""), 23, "1500 units");
    assert.equal(index(" stretchy=\"false\""), UP, "no stretching");
    assert.equal(index(" minsize=\"150px\""), 23, "minsize");
    assert.equal(index(" maxsize=\"80px\""), UP, "maxsize");
});

suite.test("3.2.4.3", "minsize and maxsize change the target around the axis", (runner) => {
    const shape = (attributes, sibling = probe.sized(100, 0)) => {
        const parts = { constants: { axisHeight: 250 }, ...VARIANTS(LEFT) };
        // Without a sibling the baseline is that of a letter outside the formula, which does not stretch the operator.
        const { letter, glyphs } = probe.render(runner, parts, "<mrow>" + MO("(", attributes) + sibling + "</mrow>",
            { wrap: (math) => math + (sibling === "" ? "D" : "") });
        const sign = glyphs.find((glyph) => glyph.index > 12);
        return [sign.index, probe.rise(sign, letter("D"))];
    };
    // Without limits the target goes from 1000 to -500. A limit scales both parts from the axis, so that they always differ by 500.
    const cases = [
        [" maxsize=\"95px\"", undefined, 22, (1000 - 500) / 2, "maxsize"],
        [" minsize=\"155px\"", undefined, 23, (1600 - 500) / 2, "minsize"],
        [" maxsize=\"120%\"", undefined, 22, (1000 - 500) / 2, "maxsize as a percentage of the height of the glyph"],
        [" minsize=\"155px\" maxsize=\"10px\"", undefined, 23, (1600 - 500) / 2, "minsize wins over maxsize"],
        [" maxsize=\"large\"", undefined, 23, (1600 - 500) / 2, "an invalid maxsize is no limit"],
        // Alone and not symmetric its target is zero: half of minsize over the axis, and the rest under it.
        [" symmetric=\"false\" minsize=\"95px\"", "", 22, (1000 - 500) / 2, "minsize with a target of zero"],
        [" symmetric=\"false\" minsize=\"120%\"", "", 22, (1000 - 500) / 2, "minsize as a percentage"]
    ];
    for (const [attributes, sibling, index, shift, title] of cases) {
        const found = shape(attributes, sibling);
        assert.equal(found[0], index, title);
        Expect.near(found[1], shift, title + ", position", 3);
    }
});

suite.test("3.2.4.3", "minsize is the height of the glyph by default and a negative one is zero", (runner) => {
    const index = (attributes) => probe.render(runner, { inks: { 22: [0, 1000] }, vertical: { [LEFT]: { variants: [[22, 1000]] } } },
        "<mrow>" + MO("(", attributes) + probe.sized(10, 0) + "</mrow>").glyphs.find((glyph) => glyph.index > 12).index;
    assert.equal(index(""), LEFT, "default");
    assert.equal(index(" minsize=\"-50px\""), LEFT, "negative");
    assert.equal(index(" minsize=\"81px\""), 22, "one pixel more than the glyph");
});

suite.test("3.3.1.1", "a stretch constraint goes through embellished operators to their core operator", (runner) => {
    const parts = { constants: { axisHeight: 250, subscriptShiftDown: 200 }, ...VARIANTS(RIGHT) };
    const sibling = probe.sized(100, 0);
    for (const content of ["<msub>" + MO(")") + MN("A") + "</msub>", "<msup>" + MO(")") + MN("A") + "</msup>", "<mfrac>" + MO(")") + MN("A") + "</mfrac>",
        "<mrow>" + MO(")") + "<mspace/></mrow>", "<mpadded>" + MO(")") + "</mpadded>", "<mmultiscripts>" + MO(")") + MN("A") + MN("B") + "</mmultiscripts>",
        "<munder>" + MO(")") + MN("A") + "</munder>"]) {
        const { glyphs } = probe.render(runner, parts, sibling + content);
        assert.equal(glyphs.find((glyph) => glyph.index > 12).index, 23, content);
    }
    const script = probe.render(runner, parts, sibling + "<msub>" + MN("A") + MO(")") + "</msub>");
    assert.equal(script.all(RIGHT).length, 1, "an operator that is a script does not stretch");
});

suite.test("3.3.1.1", "a row that is itself an operator does not stretch to its own space", (runner) => {
    const space = "<mspace width=\"10px\" height=\"100px\"/>";
    const inside = probe.render(runner, VARIANTS(LEFT), "<mrow>" + MO("(") + space + "</mrow>");
    assert.equal(inside.all(LEFT).length, 1, "the row around it has nothing else");
    const root = probe.render(runner, VARIANTS(LEFT), MO("(") + space);
    assert.equal(root.all(LEFT).length, 0, "the math element is not stretched by anything and lays out its own children");
});

suite.test("3.3.1.1", "the target is the ink of the margin boxes of the siblings", (runner) => {
    const index = (css) => probe.render(runner, { inks: { 22: [0, 1000] }, vertical: { [LEFT]: { variants: [[LEFT, 800], [22, 1000]] } } },
        "<mrow>" + MO("(", " symmetric=\"false\"") + MN("D") + "</mrow>", { css }).glyphs.find((glyph) => glyph.index > 12).index;
    assert.equal(index(""), LEFT, "the ink of D");
    assert.equal(index("mn { border-top: 10px solid }"), 22, "the border is part of the ink");
});

suite.test("3.4.2.2", "operators stretch to the widest child that does not stretch", (runner) => {
    const parts = { horizontal: { [ARROW]: { variants: [[ARROW, 1050], [24, 2000], [25, 4000]] } } };
    const wide = (width) => "<mpadded width=\"" + width + "px\">" + MN("A") + "</mpadded>";
    const indexes = (content) => probe.render(runner, parts, content).glyphs.filter((glyph) => glyph.index > 12).map((glyph) => glyph.index);
    assert.deepEqual(indexes("<mover>" + MO("\u2192") + wide(150) + "</mover>"), [24], "base");
    // At 70 percent the variants cover 73.5, 140 and 280px.
    assert.deepEqual(indexes("<mover>" + wide(200) + MO("\u2192") + "</mover>"), [25], "script");
    assert.deepEqual(indexes("<munderover>" + wide(120) + MO("\u2192") + MO("\u2192") + "</munderover>"), [24, 24], "both scripts");
    assert.deepEqual(indexes("<mover>" + MO("\u2192") + MO("\u2192") + "</mover>"), [ARROW, ARROW], "nothing to cover");
    assert.deepEqual(indexes("<mover>" + MO("\u2192", " stretchy=\"false\"") + wide(150) + "</mover>"), [ARROW], "stretchy false");
    assert.deepEqual(indexes(wide(150) + MO("\u2192")), [ARROW], "a row does not stretch along the inline axis");
});

suite.test("3.4.2.2", "an operator of the block axis does not stretch over a wide base", (runner) => {
    const { all } = probe.render(runner, VARIANTS(UP), "<mover><mpadded width=\"300px\" height=\"200px\">" + MN("A") + "</mpadded>" + MO("\u2191") + "</mover>");
    assert.equal(all(UP).length, 1, "base glyph");
});

suite.test("3.2.4.1", "the stretch axis of an operator with one character is that of the character", (runner) => {
    // The equals sign is not stretchy but its axis is inline.
    const parts = { horizontal: { [EQUAL]: { variants: [[EQUAL, 1850], [24, 4000]] } }, vertical: { [EQUAL]: { variants: [[EQUAL, 800], [25, 2000]] } } };
    const over = "<mover><mpadded width=\"250px\">" + MN("A") + "</mpadded>";
    assert.equal(probe.render(runner, parts, over + MO("=", " stretchy=\"true\"") + "</mover>").all(24).length, 1, "inline");
    assert.equal(probe.render(runner, parts, over + MO("=") + "</mover>").all(24).length, 0, "not stretchy by default");
    assert.equal(probe.render(runner, parts, probe.sized(150, 0) + MO("=", " stretchy=\"true\"")).all(25).length, 0, "not along the block axis");
});

suite.test("3.2.4.3", "a large operator takes the first variant of displayOperatorMinHeight or else the largest", (runner) => {
    const parts = (height) => ({ constants: { displayOperatorMinHeight: height }, ...VARIANTS(SUM) });
    const index = (height, attributes = "") => probe.display(runner, parts(height), MO("\u2211", attributes)).glyphs[0].index;
    assert.equal(index(900), 22, "first that is high enough");
    assert.equal(index(1500), 23, "second");
    assert.equal(index(5000), 23, "none is high enough: the largest");
    assert.equal(index(900, " largeop=\"false\""), SUM, "switched off");
    assert.equal(probe.render(runner, parts(900), MO("\u2211")).glyphs[0].index, SUM, "compact style");
    const plain = probe.display(runner, { constants: { displayOperatorMinHeight: 900 } }, MO("\u2211"));
    assert.equal(plain.glyphs[0].index, SUM, "no variants");
});

suite.test("3.2.4.3", "a large operator has the box of its glyph, on the baseline", (runner) => {
    const parts = { constants: { axisHeight: 250, displayOperatorMinHeight: 1500 }, inks: { 23: [-400, 1200] },
        vertical: { [INTEGRAL]: { variants: [[INTEGRAL, 800], [23, 1600]] } } };
    const { page, letter, all } = probe.display(runner, parts, MN("A") + MO("\u222b"), { css: "mo { background: #ff0000 }" });
    Expect.near(all(23)[0].y, letter("A").y, "baseline");
    Expect.box(page.box("#ff0000"), { y: letter("A").y - 120, height: 160, width: probe.width(23) }, "box");
});

suite.test("3.2.4.3", "a stretched operator has the box of its glyph", (runner) => {
    const { page, letter } = probe.render(runner, { constants: { axisHeight: 250 }, ...VARIANTS(LEFT) }, "<mrow>" + MO("(") + probe.sized(100, 0) + "</mrow>",
        { css: "mo { background: #ff0000 }" });
    // The glyph of 1600 units goes from 1050 to -550.
    Expect.box(page.box("#ff0000"), { y: letter("D").y - 105, height: 160, width: probe.width(23) }, "box");
});

suite.test("5.3.1", "a horizontal assembly repeats its extender with even overlaps", (runner) => {
    const assembly = [[26, 100, 100, 500], [27, 100, 100, 400, true], [28, 100, 100, 500]];
    const parts = { overlap: 20, horizontal: { [ARROW]: { variants: [[ARROW, 1050]], assembly } } };
    const { page, glyphs } = probe.render(runner, parts, "<mover>" + MO("\u2192") + "<mpadded width=\"200px\">" + MN("A") + "</mpadded></mover>",
        { css: "mo { background: #ff0000 }" });
    const pieces = glyphs.filter((glyph) => glyph.index > 25).sort((a, b) => a.x - b.x);
    // Two extenders reach at most 1740 units; three of them reach 2000 with overlaps of 50.
    assert.deepEqual(pieces.map((glyph) => glyph.index), [26, 27, 27, 27, 28], "parts");
    [0, 45, 80, 115, 150].forEach((place, i) => Expect.near(pieces[i].x - pieces[0].x, place, "piece " + i, 0.3));
    Expect.near(page.box("#ff0000").width, 200, "width of the operator");
});

suite.test("5.3.1", "the overlap is limited by the shortest connector", (runner) => {
    const assembly = [[26, 30, 30, 500], [27, 30, 30, 400, true], [28, 30, 30, 500]];
    const parts = { overlap: 20, horizontal: { [ARROW]: { variants: [[ARROW, 1050]], assembly } } };
    const { glyphs } = probe.render(runner, parts, "<mover>" + MO("\u2192") + "<mpadded width=\"200px\">" + MN("A") + "</mpadded></mover>");
    const pieces = glyphs.filter((glyph) => glyph.index > 25).sort((a, b) => a.x - b.x);
    [0, 47, 84, 121, 158].forEach((place, i) => Expect.near(pieces[i].x - pieces[0].x, place, "piece " + i, 0.3));
});

suite.test("5.3.1", "an assembly that cannot grow is ignored", (runner) => {
    const index = (overlap, assembly) => {
        const parts = { overlap, inks: { 22: [0, 1000] }, vertical: { [LEFT]: { variants: [[LEFT, 800], [22, 1000]], assembly } } };
        return probe.render(runner, parts, "<mrow>" + MO("(") + probe.sized(300, 300) + "</mrow>").glyphs.filter((glyph) => glyph.index > 12)
            .map((glyph) => glyph.index);
    };
    assert.deepEqual(index(20, [[26, 100, 100, 500], [28, 100, 100, 500]]), [22], "no extender");
    assert.deepEqual(index(400, [[26, 400, 400, 500], [27, 400, 400, 400, true], [28, 400, 400, 500]]), [22], "extenders that add nothing");
    assert.deepEqual(index(50, [[26, 100, 20, 500], [27, 100, 100, 400, true], [28, 100, 100, 500]]), [22], "a connector under the smallest overlap");
    assert.ok(index(50, [[26, 100, 100, 500], [27, 100, 100, 400, true], [28, 100, 100, 500]]).includes(27), "a valid one is used");
});

suite.test("5.3.2", "without an assembly the largest variant is used for a target out of reach", (runner) => {
    const { all } = probe.render(runner, VARIANTS(LEFT), "<mrow>" + MO("(") + probe.sized(300, 300) + "</mrow>");
    assert.equal(all(23).length, 1, "last variant");
});

suite.test("5.3.2", "the preferred size of a stretchy operator is its widest form", (runner) => {
    const wrap = (math) => "<w>" + math + "</w>";
    const css = "w { display: inline-block; background: #ff0000 } math { display: block math }";
    const { page } = probe.render(runner, VARIANTS(LEFT), "<mrow>" + MO("(") + MN("A") + "</mrow>", { css, wrap });
    Expect.near(page.box("#ff0000").width, probe.width(23) + 35, "box around the formula");
});
