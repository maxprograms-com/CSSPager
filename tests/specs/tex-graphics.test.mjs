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

class Graphics {
    constructor() {
        this.tex = new TexRender();
    }

    clean(runner, body, options = "", name = "graphicx") {
        const result = this.tex.formula(runner, body, [options + "{" + name + "}"]);
        this.tex.clean(result, body);
        return result;
    }

    // Width taken between the two bars around the box.
    advance(runner, box, options = "", name = "graphicx") {
        const glyphs = this.clean(runner, "\\noindent L" + box + "R", options, name).glyphs;
        const first = glyphs[0];
        return (glyphs.at(-1).x - first.x - first.width) / PT;
    }

    painted(runner, body) {
        const fills = this.clean(runner, body, "[demo]").page.fills();
        assert.equal(fills.length, 1, body);
        const box = fills[0].visible;
        return [(box.x1 - box.x0) / PT, (box.y1 - box.y0) / PT];
    }

    // The direction the letters of a box advance in, as steps between the first two.
    direction(runner, box) {
        const [first, second] = this.clean(runner, box).glyphs;
        return [second.x - first.x, second.y - first.y];
    }

    turned(runner, box, x, y) {
        const [dx, dy] = this.direction(runner, box);
        const length = Math.hypot(dx, dy);
        assert.ok(length > 1, box);
        Expect.near(dx / length, x, box + " x", 0.05);
        Expect.near(dy / length, y, box + " y", 0.05);
    }
}

const suite = new SpecSuite("tex-graphics");
const graphics = new Graphics();

suite.test("scalebox", "scales a box by one or two factors", (runner) => {
    for (const name of ["graphics", "graphicx"]) {
        const width = graphics.advance(runner, "\\mbox{MM}", "", name);
        Expect.near(graphics.advance(runner, "\\scalebox{2}{MM}", "", name), 2 * width, name, 0.3);
        Expect.near(graphics.advance(runner, "\\scalebox{0.5}{MM}", "", name), width / 2, name, 0.3);
        Expect.near(graphics.advance(runner, "\\scalebox{2}[3]{MM}", "", name), 2 * width, name, 0.3);
        Expect.near(graphics.advance(runner, "\\scalebox{1}[3]{MM}", "", name), width, name, 0.3);
    }
});

suite.test(["scalebox", "reflectbox"], "mirror a box with a negative factor", (runner) => {
    const width = graphics.advance(runner, "\\mbox{ab}");
    for (const box of ["\\reflectbox{ab}", "\\scalebox{-1}[1]{ab}"]) {
        Expect.near(graphics.advance(runner, box), width, box, 0.3);
        graphics.turned(runner, box, -1, 0);
    }
});

suite.test("scalebox", "follows the style of a formula it holds", (runner) => {
    const result = graphics.clean(runner, "$w^{\\scalebox{1}{$x$}}$");
    assert.equal(result.glyphs.length, 2);
    assert.ok(result.glyphs[1].y < result.glyphs[0].y);
});

suite.test("resizebox", "scales to the given lengths", (runner) => {
    const width = graphics.advance(runner, "\\mbox{MM}");
    Expect.near(graphics.advance(runner, "\\resizebox{60pt}{!}{MM}"), 60, "width", 0.3);
    Expect.near(graphics.advance(runner, "\\resizebox{60pt}{5pt}{MM}"), 60, "both", 0.3);
    Expect.near(graphics.advance(runner, "\\resizebox{!}{!}{MM}"), width, "neither", 0.3);
    Expect.near(graphics.advance(runner, "\\resizebox{3\\width}{!}{MM}"), 3 * width, "\\width", 0.3);
    Expect.near(graphics.advance(runner, "\\resizebox{!}{2\\height}{MM}"), 2 * width, "\\height", 0.3);
    Expect.near(graphics.advance(runner, "\\resizebox*{!}{2\\totalheight}{Mg}"),
        2 * graphics.advance(runner, "\\mbox{Mg}"), "star", 0.3);
});

suite.test("rotatebox", "turns a box anticlockwise", (runner) => {
    graphics.turned(runner, "\\rotatebox{90}{abc}", 0, -1);
    graphics.turned(runner, "\\rotatebox{180}{abc}", -1, 0);
    graphics.turned(runner, "\\rotatebox{-90}{abc}", 0, 1);
    graphics.turned(runner, "\\rotatebox{270}{abc}", 0, 1);
    graphics.turned(runner, "\\rotatebox{45}{abc}", Math.SQRT1_2, -Math.SQRT1_2);
});

suite.test("rotatebox", "leaves room for the rotated box", (runner) => {
    const upright = graphics.advance(runner, "\\mbox{MMMMMM}");
    const turned = graphics.advance(runner, "\\rotatebox{90}{MMMMMM}");
    assert.ok(turned < upright / 3, "width is the old height");
    Expect.near(graphics.advance(runner, "\\rotatebox{180}{MMMMMM}"), upright, "180", 0.3);
    Expect.near(graphics.advance(runner, "\\rotatebox[origin=c]{180}{MMMMMM}"), upright, "origin=c", 0.3);
});

suite.test("units", "says how many make a turn", (runner) => {
    graphics.turned(runner, "\\rotatebox[units=-360]{90}{abc}", 0, 1);
    graphics.turned(runner, "\\rotatebox[units=6.283185]{1.570796}{abc}", 0, -1);
});

suite.test(["origin", "x", "y"], "choose the center of rotation", (runner) => {
    const baseline = (box) => graphics.clean(runner, "\\noindent L" + box).glyphs[1];
    const about = baseline("\\rotatebox[origin=lB]{180}{ab}");
    for (const box of ["\\rotatebox[x=0pt,y=0pt]{180}{ab}", "\\rotatebox{180}{ab}"]) {
        const found = baseline(box);
        Expect.near(found.x, about.x, box + " x", 0.3);
        Expect.near(found.y, about.y, box + " y", 0.3);
    }
    for (const origin of ["l", "r", "t", "b", "B", "c", "lt", "rb"]) {
        graphics.turned(runner, "\\rotatebox[origin=" + origin + "]{90}{ab}", 0, -1);
    }
});

suite.test(["hiderotate", "hidescale"], "leave the space without the text", (runner) => {
    for (const [option, box] of [["[hiderotate]", "\\rotatebox{180}{MM}"], ["[hidescale]", "\\scalebox{2}{MM}"]]) {
        const result = graphics.clean(runner, "\\noindent L" + box + "R", option);
        assert.equal(result.text, "LR", option);
        Expect.near(graphics.advance(runner, box, option), graphics.advance(runner, box), option, 0.3);
    }
});

suite.test("demo", "puts a black box in place of a graphic", (runner) => {
    for (const body of ["\\includegraphics{figure}", "$\\includegraphics{figure}$", "\\includegraphics*{figure}"]) {
        const [width, height] = graphics.painted(runner, body);
        Expect.near(width, 150, body + " width", 0.3);
        Expect.near(height, 100, body + " height", 0.3);
    }
});

suite.test(["width", "height", "totalheight", "angle"], "size and turn an included graphic", (runner) => {
    for (const [keys, width, height] of [["width=20pt,height=30pt", 20, 30], ["width=20pt", 20, 100],
        ["height=30pt", 150, 30], ["width=20pt,totalheight=30pt", 20, 30], ["width=20pt,height=30pt,angle=90", 30, 20],
        ["width=20pt,height=30pt,quiet,interpolate,page=1,alt=x,draft=false", 20, 30]]) {
        const size = graphics.painted(runner, "\\includegraphics[" + keys + "]{figure}");
        Expect.near(size[0], width, keys + " width", 0.3);
        Expect.near(size[1], height, keys + " height", 0.3);
    }
});

suite.test("includegraphics", "warns about a missing file", (runner) => {
    const result = graphics.tex.formula(runner, "\\includegraphics{nothing}", ["{graphicx}"]);
    assert.ok(result.warnings.some((warning) => warning.includes("not found")), JSON.stringify(result.warnings));
});
