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
import { TexRender } from "../support/TexRender.mjs";

const PT = 96 / 72.27;

class Cancel {
    constructor() {
        this.tex = new TexRender();
    }

    render(runner, body, options = "", preamble = "") {
        return this.tex.formula(runner, body, [options + "{cancel}"], preamble);
    }

    clean(runner, body, options = "", preamble = "") {
        const result = this.render(runner, body, options, preamble);
        this.tex.clean(result, body);
        return result;
    }

    boxes(page) {
        return page.fills().map((record) => record.visible).concat(page.strokes().map((record) => record.box));
    }

    extent(page) {
        const boxes = this.boxes(page);
        assert.ok(boxes.length > 0, "a line is painted");
        return {
            x0: Math.min(...boxes.map((box) => box.x0)), y0: Math.min(...boxes.map((box) => box.y0)),
            x1: Math.max(...boxes.map((box) => box.x1)), y1: Math.max(...boxes.map((box) => box.y1))
        };
    }

    // Whether there is ink at a place given as fractions of the extent of the lines, y from the top.
    inked(page, x, y) {
        const box = this.extent(page);
        const [red, green, blue] = page.colorAt(box.x0 + x * (box.x1 - box.x0), box.y0 + y * (box.y1 - box.y0));
        return red + green + blue < 2.9;
    }

    slopes(page) {
        return [this.inked(page, 0.2, 0.8) && this.inked(page, 0.8, 0.2),
        this.inked(page, 0.2, 0.2) && this.inked(page, 0.8, 0.8)];
    }

    thickness(runner, options) {
        const result = this.clean(runner, "$\\hcancel{abc}$", options);
        const stroke = result.page.strokes()[0];
        if (stroke) {
            return stroke.lineWidth / PT;
        }
        const box = this.extent(result.page);
        return (box.y1 - box.y0) / PT;
    }

    same(runner, plain, struck) {
        const before = this.clean(runner, plain).glyphs;
        const after = this.clean(runner, struck).glyphs;
        assert.equal(after.length, before.length, struck);
        for (let i = 0; i < before.length; i++) {
            Expect.near(after[i].x, before[i].x, struck + " glyph " + i, 0.2);
        }
    }

    value(runner, body, options, points) {
        const result = this.clean(runner, body, options);
        const zero = result.glyphs.find((glyph) => glyph.text === "0");
        assert.ok(zero, result.text);
        Expect.near(zero.size, points * PT, options + " " + body, 0.1);
    }
}

const suite = new SpecSuite("tex-cancel");
const cancel = new Cancel();

suite.test(["cancel", "bcancel", "xcancel"], "draw diagonal lines through math and text", (runner) => {
    for (const [command, rising, falling] of [["\\cancel", true, false], ["\\bcancel", false, true],
        ["\\xcancel", true, true]]) {
        for (const body of ["$" + command + "{MMMM}$", command + "{MMMM}"]) {
            const page = cancel.clean(runner, "\\Huge " + body).page;
            const [up, down] = cancel.slopes(page);
            if (rising) {
                assert.ok(up, body + " rises");
            }
            if (falling) {
                assert.ok(down, body + " falls");
            }
            assert.equal(cancel.boxes(page).length >= (rising && falling ? 2 : 1), true, body);
        }
    }
});

suite.test("hcancel", "draws a horizontal line through math", (runner) => {
    const result = cancel.clean(runner, "$\\hcancel{abc}$");
    const line = cancel.extent(result.page);
    const [first] = result.glyphs;
    assert.ok(line.y1 - line.y0 < 1.5 * PT, "horizontal");
    assert.ok(line.y0 < first.y && line.y0 > first.y - first.size, "through the letters");
    assert.ok(line.x1 - line.x0 >= result.glyphs.at(-1).x - first.x, "spans the argument");
});

suite.test(["cancel", "bcancel", "xcancel", "hcancel"], "do not change the horizontal spacing", (runner) => {
    for (const command of ["\\cancel", "\\bcancel", "\\xcancel", "\\hcancel"]) {
        cancel.same(runner, "$a+x+b$", "$a+" + command + "{x}+b$");
    }
});

suite.test("cancel", "follows the math style", (runner) => {
    const result = cancel.clean(runner, "$w^{\\cancel{x}}$");
    Expect.near(result.glyphs[1].size, 7 * PT, "script", 0.1);
    assert.ok(cancel.extent(result.page).y1 < result.glyphs[0].y);
});

suite.test("cancelto", "draws an arrow to the value", (runner) => {
    const result = cancel.clean(runner, "\\[\\cancelto{0}{abc}\\]");
    const zero = result.glyphs.find((glyph) => glyph.text === "0");
    const last = result.glyphs.filter((glyph) => glyph !== zero).at(-1);
    assert.ok(zero.x + zero.width / 2 > last.x, "value at the far end");
    assert.ok(zero.y < last.y, "value raised");
    assert.ok(cancel.boxes(result.page).length > 0, "arrow");
});

suite.test("cancelto", "is only for math mode", (runner) => {
    const result = cancel.render(runner, "\\cancelto{0}{x}");
    assert.ok(result.warnings.length > 0);
});

suite.test(["smaller", "Smaller", "samesize"], "choose the size of the value", (runner) => {
    const display = "\\[\\cancelto{0}{x}\\]";
    const text = "$\\cancelto{0}{x}$";
    const script = "$w^{\\cancelto{0}{x}}$";
    for (const [options, sizes] of [["", [10, 7, 5]], ["[smaller]", [10, 7, 5]], ["[Smaller]", [7, 7, 5]],
        ["[samesize]", [10, 10, 7]]]) {
        cancel.value(runner, display, options, sizes[0]);
        cancel.value(runner, text, options, sizes[1]);
        cancel.value(runner, script, options, sizes[2]);
    }
});

suite.test(["makeroom", "overlap"], "choose whether the value takes space", (runner) => {
    const after = (options) => {
        const glyphs = cancel.clean(runner, "$\\cancelto{1234567}{x}+b$", options).glyphs;
        return glyphs.find((glyph) => glyph.text === "+").x;
    };
    const plain = cancel.clean(runner, "$x+b$").glyphs[1].x;
    Expect.near(after(""), plain, "overlap by default", 0.2);
    Expect.near(after("[overlap]"), plain, "overlap", 0.2);
    assert.ok(after("[makeroom]") > plain + 10);
});

suite.test("thicklines", "asks for heavier lines", (runner) => {
    Expect.near(cancel.thickness(runner, ""), 0.4, "thin", 0.05);
    Expect.near(cancel.thickness(runner, "[thicklines]"), 0.8, "thick", 0.05);
});

suite.test("CancelColor", "colors the marks but not the argument", (runner) => {
    const result = cancel.clean(runner, "$\\cancel{x}$", "",
        "\\usepackage{color}\n\\renewcommand{\\CancelColor}{\\color{blue}}\n");
    const painted = result.page.fills("#0000ff").length + result.page.strokes("#0000ff").length;
    assert.ok(painted > 0, "blue line");
    Expect.color(result.glyphs[0].color.rgb, "#000000", "letter");
});
