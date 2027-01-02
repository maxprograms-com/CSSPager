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
import { LEFT, MathProbe, RIGHT } from "../support/MathProbe.mjs";
import { Color } from "../support/Rendered.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("mathml4-enclosures");
const probe = new MathProbe();
const RED = "#ff0000";
const MN = (letter) => "<mn>" + letter + "</mn>";
const MO = (text) => "<mo>" + text + "</mo>";

class Fences {
    constructor() {
        // The letters A to H, a comma, a semicolon, the square brackets and the parentheses.
        const letters = Array.from({ length: 8 }, (unused, i) => [0x41 + i, i + 1]);
        this.characters = [...letters, [0x2c, 9], [0x3b, 10], [0x5b, 11], [0x5d, 12], [0x28, LEFT], [0x29, RIGHT], [0x7c, 17]];
    }

    places(runner, body, attributes = "") {
        const vertical = { [LEFT]: { variants: [[LEFT, 800], [22, 1600]] }, [RIGHT]: { variants: [[RIGHT, 800], [23, 1600]] } };
        const parts = { characters: this.characters, constants: { axisHeight: 250 }, inks: { 22: [0, 1600], 23: [0, 1600] }, vertical };
        return probe.render(runner, parts, MN("H") + body + MN("H"), { attributes }).glyphs.map((glyph) => [glyph.index, glyph.x.toFixed(1), glyph.y.toFixed(1)]);
    }

    same(runner, attributes, args, expanded, title, math = "") {
        const fenced = this.places(runner, "<mfenced" + attributes + ">" + args.join("") + "</mfenced>", math);
        assert.deepEqual(fenced, this.places(runner, "<mrow>" + expanded + "</mrow>", math), title);
        return fenced;
    }
}

const fences = new Fences();
const [A, B, C, D] = ["A", "B", "C", "D"].map(MN);
const ROW = (content) => "<mrow>" + content + "</mrow>";

suite.test("3.3.8.1", "mfenced is drawn as its expanded form, with parentheses and commas", (runner) => {
    const one = fences.same(runner, "", [A], MO("(") + A + MO(")"), "one argument");
    assert.deepEqual(one.map(([index]) => index), [8, LEFT, 1, RIGHT, 8], "its characters");
    fences.same(runner, "", [A, B], MO("(") + ROW(A + MO(",") + B) + MO(")"), "two arguments");
    fences.same(runner, "", [A, B, C], MO("(") + ROW(A + MO(",") + B + MO(",") + C) + MO(")"), "three arguments");
});

suite.test("3.3.8.2", "mfenced without arguments is the two fences", (runner) => {
    fences.same(runner, " separators=\";\"", [], MO("(") + MO(")"), "no arguments");
});

suite.test("3.3.8.2", "open and close change the fences", (runner) => {
    fences.same(runner, " open=\"[\"", [A, B], MO("[") + ROW(A + MO(",") + B) + MO(")"), "open, as in the example");
    fences.same(runner, " open=\"[\" close=\"]\"", [A], MO("[") + A + MO("]"), "both");
    fences.same(runner, " open=\" [ \" close=\"\n]\"", [A], MO("[") + A + MO("]"), "white space is trimmed");
    fences.same(runner, " open=\"||\" close=\"||\"", [A], MO("||") + A + MO("||"), "several characters");
    fences.same(runner, " close=\"(\"", [A], MO("(") + A + MO("("), "the closing fence has the postfix form");
});

suite.test("3.3.8.2", "the separators are taken in order, the last one is repeated and the excess is ignored", (runner) => {
    const expanded = (...signs) => MO("(") + ROW(A + MO(signs[0]) + B + MO(signs[1]) + C + MO(signs[2]) + D) + MO(")");
    const args = [A, B, C, D];
    fences.same(runner, " separators=\";,;\"", args, expanded(";", ",", ";"), "one for each gap");
    fences.same(runner, " separators=\";,\"", args, expanded(";", ",", ","), "too few");
    fences.same(runner, " separators=\";,;,,,\"", args, expanded(";", ",", ";"), "too many");
    fences.same(runner, " separators=\" ;  , ;\"", args, expanded(";", ",", ";"), "white space is ignored");
    fences.same(runner, " separators=\",,,\"", args, expanded(",", ",", ","), "the default written in full");
});

suite.test("3.3.8.2", "empty separators leave no operator at all", (runner) => {
    for (const value of ["", " "]) {
        fences.same(runner, " separators=\"" + value + "\"", [A, B, C], MO("(") + ROW(A + B + C) + MO(")"), "separators \"" + value + "\"");
    }
});

suite.test("3.3.8.3", "an operator that is an argument of mfenced gets separators, and one in a row does not", (runner) => {
    const count = (body) => fences.places(runner, body).filter(([index]) => index === 9).length;
    assert.equal(count("<mfenced>" + ROW(A + "<mo>|</mo>" + B) + "</mfenced>"), 0, "one argument");
    assert.equal(count("<mfenced>" + A + "<mo>|</mo>" + B + "</mfenced>"), 2, "three arguments");
});

suite.test("3.3.8.1", "the fences of mfenced stretch to its content", (runner) => {
    const drawn = fences.same(runner, "", [probe.sized(100, 30)], MO("(") + probe.sized(100, 30) + MO(")"), "a tall argument");
    assert.deepEqual(drawn.map(([index]) => index), [8, 22, 4, 23, 8], "the larger variants");
});

suite.test("3.3.8.2", "the fences of a right-to-left mfenced are mirrored", (runner) => {
    const drawn = fences.same(runner, "", [A, B], MO("(") + ROW(A + MO(",") + B) + MO(")"), "expanded form", " dir=\"rtl\"");
    const order = drawn.sort((a, b) => a[1] - b[1]).map(([index]) => index);
    assert.deepEqual(order, [8, LEFT, 2, 9, 1, RIGHT, 8], "a parenthesized sequence");
});

suite.test("3.3.8.2", "mathcolor paints the fences and the separators", (runner) => {
    const { glyphs } = probe.render(runner, { characters: fences.characters }, "<mfenced mathcolor=\"" + RED + "\"><mn mathcolor=\"#0000ff\">A</mn><mn mathcolor=\"#0000ff\">B</mn></mfenced>");
    assert.equal(glyphs.length, 5, "all the signs");
    glyphs.forEach((glyph) => Expect.color(glyph.color.rgb, glyph.index <= 2 ? "#0000ff" : RED, "glyph " + glyph.index));
});

class Enclosure {
    draw(runner, notation, { attributes = "", width = 200, height = 100, depth = 100 } = {}) {
        // The content is a box of a known size with a small letter at its left end.
        const inside = "<mpadded width=\"" + width + "px\" height=\"" + height + "px\" depth=\"" + depth + "px\" mathcolor=\"#000000\">" + MN("B") + "</mpadded>";
        const own = notation === undefined ? "" : " notation=\"" + notation + "\"";
        const { page, letter } = probe.render(runner, {}, MN("A") + "<menclose mathcolor=\"" + RED + "\"" + own + ">" + inside + "</menclose>" + MN("C"), { attributes });
        const left = attributes.includes("rtl") ? probe.end(letter("B")) - width : letter("B").x;
        const box = { left, top: letter("B").y - height, right: left + width, bottom: letter("B").y + depth };
        return new Drawing(page, letter, box);
    }
}

class Drawing {
    constructor(page, letter, box) {
        this.page = page;
        this.letter = letter;
        this.box = box;
        this.cx = (box.left + box.right) / 2;
        this.cy = (box.top + box.bottom) / 2;
    }

    red(x, y) {
        return Color.same(this.page.colorAt(x, y), RED);
    }

    hits(x, y, dx, dy, length = 120) {
        // The distances from a point at which a ray enters something painted.
        const found = [];
        let inside = false;
        for (let distance = 0; distance <= length; distance += 0.2) {
            const now = this.red(x + dx * distance, y + dy * distance);
            if (now && !inside) {
                found.push(distance);
            }
            inside = now;
        }
        return found;
    }

    sides() {
        // The rays start just inside each edge of the content, at its middle.
        const { box, cx, cy } = this;
        const rays = { left: [box.left + 2, cy, -1, 0], right: [box.right - 2, cy, 1, 0], top: [cx, box.top + 2, 0, -1], bottom: [cx, box.bottom - 2, 0, 1] };
        return Object.keys(rays).filter((name) => this.hits(...rays[name]).length > 0);
    }

    get painted() {
        return this.page.fills(RED).length + this.page.strokes(RED).length > 0;
    }

    area(x, y, radius = 9) {
        let count = 0;
        for (let i = -radius; i <= radius; i += 0.5) {
            for (let j = -radius; j <= radius; j += 0.5) {
                count += this.red(x + i, y + j) ? 1 : 0;
            }
        }
        return count;
    }
}

const enclosure = new Enclosure();

suite.test("3.3.9.2", "menclose without a notation draws nothing around its content", (runner) => {
    for (const notation of [undefined, "", "nothing-known"]) {
        const drawing = enclosure.draw(runner, notation);
        assert.equal(drawing.painted, false, "notation " + notation);
        Expect.near(drawing.box.left, probe.end(drawing.letter("A")), "content of " + notation);
        Expect.near(drawing.letter("C").x, drawing.box.right, "what follows " + notation);
    }
});

suite.test("3.3.9.2", "left, right, top and bottom draw one line each", (runner) => {
    for (const side of ["left", "right", "top", "bottom"]) {
        assert.deepEqual(enclosure.draw(runner, side).sides(), [side], side);
    }
    assert.deepEqual(enclosure.draw(runner, "top right").sides(), ["right", "top"], "two of them");
    assert.deepEqual(enclosure.draw(runner, "LEFT\n Bottom").sides(), ["left", "bottom"], "any case and white space");
});

suite.test("3.3.9.2", "the lines of the sides reach from one corner of the content to the other", (runner) => {
    for (const side of ["left", "right", "top", "bottom"]) {
        const { page, box } = enclosure.draw(runner, side);
        const ink = page.ink(RED);
        if (side === "left" || side === "right") {
            assert.ok(ink.y <= box.top + 1 && ink.y + ink.height >= box.bottom - 1, side);
        } else {
            assert.ok(ink.x <= box.left + 1 && ink.x + ink.width >= box.right - 1, side);
        }
    }
});

suite.test("3.3.9.2", "actuarial is a line at the top and one at the right", (runner) => {
    const drawing = enclosure.draw(runner, "actuarial");
    assert.deepEqual(drawing.sides(), ["right", "top"]);
    const ink = drawing.page.ink(RED);
    assert.ok(drawing.red(ink.x + ink.width - 0.3, ink.y + 0.3), "they meet at the corner");
});

suite.test("3.3.9.2", "box, roundedbox and circle enclose the content", (runner) => {
    for (const notation of ["box", "roundedbox", "circle"]) {
        const drawing = enclosure.draw(runner, notation);
        const { box } = drawing;
        assert.deepEqual(drawing.sides(), ["left", "right", "top", "bottom"], notation);
        assert.equal(drawing.red(drawing.cx, drawing.cy), false, notation + " is not filled");
        const ink = drawing.page.ink(RED);
        assert.ok(ink.x < box.left && ink.x + ink.width > box.right && ink.y < box.top && ink.y + ink.height > box.bottom, notation + " is outside of the content");
        const corner = drawing.red(ink.x + 0.3, ink.y + 0.3);
        assert.equal(corner, notation === "box", "corner of " + notation);
        for (const [x, y] of [[box.left, box.top], [box.right, box.top], [box.left, box.bottom], [box.right, box.bottom]]) {
            const outward = drawing.hits(x, y, x < drawing.cx ? -1 : 1, 0, 200);
            assert.ok(outward.length > 0, notation + " encloses the corner at " + x + ", " + y);
        }
        assert.ok(drawing.letter("C").x >= ink.x + ink.width - 1, "what follows is outside of " + notation);
    }
});

suite.test("3.3.9.2", "the notations of a list are drawn as if each one were alone", (runner) => {
    const first = (notation, dx, dy) => {
        const drawing = enclosure.draw(runner, notation);
        return drawing.hits(drawing.cx, drawing.cy, dx, dy, 300);
    };
    for (const [dx, dy] of [[0, -1], [1, 0]]) {
        const both = first("circle box", dx, dy);
        for (const notation of ["circle", "box"]) {
            const [alone] = first(notation, dx, dy);
            assert.ok(both.some((distance) => Math.abs(distance - alone) < 0.7), notation + " at " + alone + " is among " + both.join(", "));
        }
    }
});

suite.test("3.3.9.2", "horizontalstrike and verticalstrike cross the middle of the content", (runner) => {
    const flat = enclosure.draw(runner, "horizontalstrike");
    const { box } = flat;
    for (const x of [box.left + 5, flat.cx, box.right - 5]) {
        assert.ok(flat.hits(x, flat.cy - 15, 0, 1, 30).length > 0, "horizontal at " + x);
    }
    assert.ok(flat.page.ink(RED).height < 15, "a horizontal line");
    const upright = enclosure.draw(runner, "verticalstrike");
    for (const y of [upright.box.top + 5, upright.cy, upright.box.bottom - 5]) {
        assert.ok(upright.hits(upright.cx - 15, y, 1, 0, 30).length > 0, "vertical at " + y);
    }
    assert.ok(upright.page.ink(RED).width < 15, "a vertical line");
});

suite.test("3.3.9.2", "the diagonal strikes go from corner to corner", (runner) => {
    for (const [notation, up] of [["updiagonalstrike", true], ["downdiagonalstrike", false]]) {
        const drawing = enclosure.draw(runner, notation);
        const ink = drawing.page.ink(RED);
        assert.ok(ink.width >= 198 && ink.height >= 198, notation + " covers the content");
        for (const part of [0.1, 0.25, 0.5, 0.75, 0.9]) {
            const x = ink.x + part * ink.width;
            const y = ink.y + (up ? 1 - part : part) * ink.height;
            assert.ok(drawing.hits(x, y - 4, 0, 1, 8).length > 0, notation + " at " + part);
            if (part !== 0.5) {
                assert.equal(drawing.hits(x, ink.y + (up ? part : 1 - part) * ink.height - 4, 0, 1, 8).length, 0, notation + " is a single line");
            }
        }
    }
});

suite.test("3.3.9.2", "each arrow goes across the content and has its head at the named end", (runner) => {
    const ends = { uparrow: [0, -1], rightarrow: [1, 0], downarrow: [0, 1], leftarrow: [-1, 0], northeastarrow: [1, -1], northwestarrow: [-1, -1], southwestarrow: [-1, 1],
        southeastarrow: [1, 1] };
    const inset = (drawing, [dx, dy]) => {
        const ink = drawing.page.ink(RED);
        const [cx, cy] = [ink.x + ink.width / 2, ink.y + ink.height / 2];
        return [cx + dx * (ink.width / 2 - 8), cy + dy * (ink.height / 2 - 8)];
    };
    for (const [name, direction] of Object.entries(ends)) {
        const drawing = enclosure.draw(runner, name);
        const tip = drawing.area(...inset(drawing, direction));
        const tail = drawing.area(...inset(drawing, direction.map((value) => -value)));
        assert.ok(tail > 0, name + " starts at the other end");
        assert.ok(tip > tail * 1.3, name + ": " + tip + " at the head and " + tail + " at the tail");
    }
    for (const [name, direction] of [["updownarrow", [0, 1]], ["leftrightarrow", [1, 0]], ["northwestsoutheastarrow", [1, 1]], ["northeastsouthwestarrow", [1, -1]]]) {
        const drawing = enclosure.draw(runner, name);
        const middle = drawing.area(drawing.cx, drawing.cy);
        assert.ok(middle > 0, name + " crosses the content");
        for (const sign of [1, -1]) {
            assert.ok(drawing.area(...inset(drawing, direction.map((value) => value * sign))) > middle, name + " has two heads");
        }
    }
});

suite.test("3.3.9.3", "phasorangle is a line under the content and a slanted one before it", (runner) => {
    const drawing = enclosure.draw(runner, "phasorangle");
    assert.deepEqual(drawing.sides(), ["left", "bottom"], "its two lines");
    const { box } = drawing;
    const low = drawing.hits(box.left + 2, box.bottom - 10, -1, 0, 300)[0];
    const high = drawing.hits(box.left + 2, box.top + 10, -1, 0, 300)[0];
    assert.ok(low > high + 5, "the line leans towards the content: " + low + " below, " + high + " above");
});

suite.test("3.3.9.2", "phasorangle is the only notation that depends on the direction", (runner) => {
    const attributes = " dir=\"rtl\"";
    assert.deepEqual(enclosure.draw(runner, "phasorangle", { attributes }).sides(), ["right", "bottom"], "phasorangle");
    assert.deepEqual(enclosure.draw(runner, "actuarial", { attributes }).sides(), ["right", "top"], "actuarial");
    assert.deepEqual(enclosure.draw(runner, "madruwb", { attributes }).sides(), ["right", "bottom"], "madruwb");
    assert.deepEqual(enclosure.draw(runner, "left", { attributes }).sides(), ["left"], "left");
});

suite.test("3.3.9.3", "madruwb is a line at the right and one under the content", (runner) => {
    assert.deepEqual(enclosure.draw(runner, "madruwb").sides(), ["right", "bottom"]);
});

suite.test("3.3.9.2", "the deprecated longdiv and radical keep a line over the content and a sign before it", (runner) => {
    const division = enclosure.draw(runner, "longdiv").sides();
    assert.ok(division.includes("top") && !division.includes("right") && !division.includes("bottom"), "longdiv: " + division.join(", "));
    const root = enclosure.draw(runner, "radical").sides();
    assert.ok(root.includes("top") && !root.includes("right") && !root.includes("bottom"), "radical: " + root.join(", "));
});

suite.test("3.3.9.2", "the baseline of menclose is that of its content", (runner) => {
    for (const notation of ["box", "circle", "actuarial", "phasorangle", "madruwb", "updiagonalstrike"]) {
        const { letter } = enclosure.draw(runner, notation, { height: 90, depth: 30 });
        Expect.near(letter("B").y, letter("A").y, notation);
    }
});

suite.test("3.3.9.2", "the lines have the color of the element and not that of its content", (runner) => {
    const { page, letter } = enclosure.draw(runner, "box");
    assert.ok(page.ink(RED).width > 200, "lines");
    Expect.color(letter("B").color.rgb, "#000000", "content");
});

suite.test("3.3.9.3", "the actuarial example is a subscript with its own lines", (runner) => {
    const body = "<msub>" + MN("A") + "<mrow><menclose notation=\"actuarial\" mathcolor=\"" + RED + "\">" + MN("B") + "</menclose><mo>\u2063</mo>" + MN("C") + "</mrow></msub>";
    const { page, letter } = probe.render(runner, { constants: { subscriptShiftDown: 200 } }, body);
    Expect.near(letter("B").size, 70, "size");
    Expect.near(letter("B").y, letter("C").y, "one baseline");
    const ink = page.ink(RED);
    assert.ok(ink.y <= letter("B").y - 56 + 0.5, "the line is over the letter");
    assert.ok(ink.x + ink.width >= probe.end(letter("B")) - 4 && ink.x + ink.width <= letter("C").x + 1, "and between the two letters");
});
