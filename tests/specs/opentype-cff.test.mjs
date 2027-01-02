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
import { CffFont, CharString, Dict } from "../support/CffFont.mjs";
import { CffReader } from "../support/CffReader.mjs";
import { EmbeddedFont } from "../support/EmbeddedFont.mjs";
import { Expect } from "../support/Expect.mjs";
import { FontProbe } from "../support/FontProbe.mjs";
import { Outline } from "../support/Outline.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { VariationTables } from "../support/VariationTables.mjs";

const RED = "#ff0000";
const AXIS = [["AAAA", 0, 0, 100]];
const UP = [[0, 1, 1]];
// A square from 100 to 500 units both ways.
const SQUARE = [100, 100, "rmoveto", 400, 400, -400, "hlineto"];
const SQUARE_PATH = "M 100 100 L 500 100 500 500 100 500 Z";

class CffCases {
    first(glyphs, options, file) {
        // A charstring of CFF ends with endchar, unless it says otherwise.
        const finished = [["endchar"], ...glyphs].map((items) => CharString.build(...items, ...(items.includes("endchar") ? [] : ["endchar"])));
        return CffFont.file("CFF ", CffFont.version1({ glyphs: finished, ...options }), finished.length, file);
    }

    second(glyphs, options, file) {
        const built = [[], ...glyphs].map((items) => CharString.build(...items));
        return CffFont.file("CFF2", CffFont.version2({ glyphs: built, ...options }), built.length, file);
    }

    store(...subtables) {
        // Regions 0 and 1 have their peaks at the maximum and at the middle of the axis.
        return VariationTables.store(1, [UP, [[0, 0.5, 1]]], subtables.map((used) => ({ used, rows: [], words: 0 })));
    }

    varied(glyphs, options, axes = AXIS) {
        return this.second(glyphs, { store: this.store([0], [0, 1]), ...options }, { tables: { "fvar": VariationTables.fvar(axes) } });
    }

    outline(runner, font, path, message, { text = "A", css = "", em = 1000 } = {}) {
        // The outline is checked in the font program of the PDF and where CSSPager draws it by itself.
        const expected = Outline.polygons(Outline.path(path)).map((polygon) => polygon.map((point) => point.map((value) => (value * 1000) / em)));
        const plain = probe.render(runner, font, text, css);
        const code = plain.page().of("glyph")[0].code;
        const program = CffReader.program(plain, "Test");
        if (program !== undefined) {
            Outline.same(Outline.polygons(program.outline(code)), expected, message + ", embedded", 2);
        } else {
            const embedded = new EmbeddedFont(plain, "Test").box(code);
            const xs = expected.flat().map((point) => point[0]);
            const ys = expected.flat().map((point) => point[1]);
            Expect.box(embedded, { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs),
                height: Math.max(...ys) - Math.min(...ys) }, message + ", embedded", 2);
        }
        const page = probe.render(runner, font, text, "color: blue; stroke-color: " + RED + "; stroke-width: 0.1px; stroke-dasharray: 2px 0.2px;"
            + " stroke-dash-corner: 2px; " + css).page();
        Outline.same(Outline.drawn(page, RED), expected, message + ", drawn", 5);
    }

    both(runner, items, path, message) {
        this.outline(runner, this.first([items]), path, message + ", CFF");
        this.outline(runner, this.second([items]), path, message + ", CFF2");
    }

    lines(runner, list) {
        for (const [message, items, path] of list) {
            this.both(runner, items, path, message);
        }
    }
}

const suite = new SpecSuite("opentype-cff");
const cases = new CffCases();
const probe = new FontProbe();

suite.test("Path operators", "move and draw straight lines", (runner) => {
    cases.lines(runner, [
        ["rmoveto and rlineto", [100, 50, "rmoveto", 400, 100, -100, 500, -200, -300, "rlineto"], "M 100 50 L 500 150 400 650 200 350 Z"],
        ["hmoveto and hlineto with three operands", [100, "hmoveto", 400, 300, -400, "hlineto"], "M 100 0 L 500 0 500 300 100 300 Z"],
        ["vmoveto and vlineto with three operands", [100, "vmoveto", 500, 300, -500, "vlineto"], "M 0 100 L 0 600 300 600 300 100 Z"],
        ["hlineto with an even number of operands", [100, "hmoveto", 400, 300, -200, 200, "hlineto", -200, "hlineto"],
            "M 100 0 L 500 0 500 300 300 300 300 500 100 500 Z"],
        ["vlineto with one operand", [100, "hmoveto", 400, "vlineto", 300, "hlineto"], "M 100 0 L 100 400 400 400 Z"]
    ]);
});

suite.test("Path operators", "start a contour from the current point and close the one that is open", (runner) => {
    const items = [100, 100, "rmoveto", 200, 200, -200, "hlineto", 300, 200, "rmoveto", 100, 100, -100, "hlineto"];
    cases.both(runner, items, "M 100 100 L 300 100 300 300 100 300 Z M 400 500 L 500 500 500 600 400 600 Z", "two contours");
});

suite.test("Path operators", "draw curves", (runner) => {
    cases.lines(runner, [
        ["rrcurveto with two curves", [100, 100, "rmoveto", 50, 300, 200, 100, 150, -100, 100, -50, -100, -200, -200, -100, "rrcurveto"],
            "M 100 100 C 150 400 350 500 500 400 C 600 350 500 150 300 50 Z"],
        ["rcurveline", [100, 100, "rmoveto", 0, 300, 200, 100, 200, 0, 100, -400, "rcurveline"], "M 100 100 C 100 400 300 500 500 500 L 600 100 Z"],
        ["rlinecurve", [100, 100, "rmoveto", 400, 0, 100, 200, 0, 200, -200, 100, -300, 0, "rlinecurve"],
            "M 100 100 L 500 100 600 300 C 600 500 400 600 100 600 Z"],
        ["hhcurveto", [100, 100, "rmoveto", 200, 100, 300, 200, "hhcurveto"], "M 100 100 C 300 100 400 400 600 400 Z"],
        ["hhcurveto with a first operand in y", [100, 100, "rmoveto", 150, 100, 100, 250, 100, 200, 50, -300, 100, "hhcurveto"],
            "M 100 100 C 200 250 300 500 400 500 C 600 500 650 200 750 200 Z"],
        ["vvcurveto", [100, 100, "rmoveto", 200, 300, 100, 200, "vvcurveto"], "M 100 100 C 100 300 400 400 400 600 Z"],
        ["vvcurveto with a first operand in x", [100, 100, "rmoveto", 150, 100, 250, 100, 100, 100, -200, 50, 100, "vvcurveto"],
            "M 100 100 C 250 200 500 300 500 400 C 500 500 300 550 300 650 Z"]
    ]);
});

suite.test("Path operators", "alternate horizontal and vertical tangents", (runner) => {
    cases.lines(runner, [
        ["hvcurveto with one curve", [100, 100, "rmoveto", 300, 100, 100, 300, "hvcurveto"], "M 100 100 C 400 100 500 200 500 500 Z"],
        ["hvcurveto with a last operand in x", [100, 100, "rmoveto", 300, 100, 100, 300, 100, "hvcurveto"], "M 100 100 C 400 100 500 200 600 500 Z"],
        ["hvcurveto with two curves", [100, 100, "rmoveto", 200, 200, 100, 200, 150, -50, 100, -300, "hvcurveto"],
            "M 100 100 C 300 100 500 200 500 400 C 500 550 450 650 150 650 Z"],
        ["hvcurveto with two curves and a last operand in y", [100, 100, "rmoveto", 200, 200, 100, 200, 150, -50, 100, -300, -100, "hvcurveto"],
            "M 100 100 C 300 100 500 200 500 400 C 500 550 450 650 150 550 Z"],
        ["hvcurveto with three curves", [200, 100, "rmoveto", 200, 100, 50, 150, 100, -50, 100, -150, -100, -100, -50, -100, "hvcurveto"],
            "M 200 100 C 400 100 500 150 500 300 C 500 400 450 500 300 500 C 200 500 100 450 100 350 Z"],
        ["vhcurveto with one curve", [100, 100, "rmoveto", 300, 100, 100, 300, "vhcurveto"], "M 100 100 C 100 400 200 500 500 500 Z"],
        ["vhcurveto with a last operand in y", [100, 100, "rmoveto", 300, 100, 100, 300, 100, "vhcurveto"], "M 100 100 C 100 400 200 500 500 600 Z"],
        ["vhcurveto with two curves", [100, 100, "rmoveto", 200, 100, 200, 200, 150, 100, -50, -300, "vhcurveto"],
            "M 100 100 C 100 300 200 500 400 500 C 550 500 650 450 650 150 Z"],
        ["vhcurveto with two curves and a last operand in x", [100, 100, "rmoveto", 200, 100, 200, 200, 150, 100, -50, -300, -100, "vhcurveto"],
            "M 100 100 C 100 300 200 500 400 500 C 550 500 650 450 550 150 Z"]
    ]);
});

suite.test("Path operators", "draw the two curves of the flex operators", (runner) => {
    // The deepest point is 60 units, which is 6 pixels here, far above the threshold of half a pixel.
    const close = [-400, "vlineto", -600, "hlineto"];
    cases.lines(runner, [
        ["flex", [100, 500, "rmoveto", 100, 10, 100, 50, 100, 0, 100, 5, 100, -45, 100, -20, 50, "flex", ...close],
            "M 100 500 C 200 510 300 560 400 560 C 500 565 600 520 700 500 L 700 100 100 100 Z"],
        ["hflex", [100, 500, "rmoveto", 100, 100, 60, 100, 100, 100, 100, "hflex", ...close],
            "M 100 500 C 200 500 300 560 400 560 C 500 560 600 500 700 500 L 700 100 100 100 Z"],
        ["hflex1", [100, 500, "rmoveto", 100, 20, 100, 40, 100, 100, 100, -50, 100, "hflex1", ...close],
            "M 100 500 C 200 520 300 560 400 560 C 500 560 600 510 700 500 L 700 100 100 100 Z"],
        ["flex1, mostly horizontal", [100, 500, "rmoveto", 100, 20, 100, 40, 100, 0, 100, -10, 100, -20, 100, "flex1", ...close],
            "M 100 500 C 200 520 300 560 400 560 C 500 550 600 530 700 500 L 700 100 100 100 Z"],
        ["flex1, mostly vertical", [500, 100, "rmoveto", 20, 100, 40, 100, 0, 100, -10, 100, -20, 100, 100, "flex1", -400, "hlineto"],
            "M 500 100 C 520 200 560 300 560 400 C 550 500 530 600 500 700 L 100 700 Z"]
    ]);
});

suite.test("Numbers", "are read in every encoding and at the limits of each", (runner) => {
    const list = [];
    for (const [x, y] of [[107, 108], [-107, -108], [363, 364], [-363, -364], [1131, 1132], [-1131, -1132], [0.5, 100.25]]) {
        // Two moves lead to the corner of the square only if all four numbers are read right.
        list.push([x + " and " + y, [x, y, "rmoveto", 100 - x, 100 - y, "rmoveto", 400, 400, -400, "hlineto"], SQUARE_PATH]);
    }
    const short = CharString.build(CharString.short(100), CharString.short(100), "rmoveto", CharString.short(400), CharString.short(400),
        CharString.short(-400), "hlineto");
    list.push(["16-bit numbers", [short], SQUARE_PATH]);
    // 0.75 of a unit is lost in each step unless the fractions are kept: 40 steps make 30 units.
    const fractions = Array.from({ length: 20 }, () => [0.75, 0]).flat();
    list.push(["fractions", [100, 100, "rmoveto", ...fractions, "rlineto", ...fractions, "rlineto", 370, 400, -400, "hlineto"], SQUARE_PATH]);
    cases.lines(runner, list);
});

suite.test("Hint operators", "leave the outline as it is", (runner) => {
    const mask = (...bytes) => Buffer.from(bytes);
    // The bytes of a mask are values that would be numbers or operators if they were not skipped.
    const nine = Array.from({ length: 9 }, () => [10, 20]).flat();
    cases.lines(runner, [
        ["hstem and vstem", [0, 80, 230, 80, "hstem", 100, 50, "vstem", ...SQUARE], SQUARE_PATH],
        ["edge hints", [121, -21, 400, -20, "hstem", ...SQUARE], SQUARE_PATH],
        ["the example with overlapping stems", [280, 100, -70, 40, "hstemhm", 400, 50, "vstemhm", "hintmask", mask(0x60), ...SQUARE], SQUARE_PATH],
        ["vstemhm left out before hintmask", [280, 100, -70, 40, "hstemhm", 400, 50, "hintmask", mask(0xa0), ...SQUARE], SQUARE_PATH],
        ["vstemhm left out before cntrmask", [280, 100, 70, 40, "hstemhm", 400, 50, "cntrmask", mask(0xe0), "hintmask", mask(0x20), ...SQUARE],
            SQUARE_PATH],
        ["nine stems, two bytes of mask", [...nine, "hstemhm", "hintmask", mask(0x16, 0x80), ...SQUARE], SQUARE_PATH],
        ["seventeen stems, three bytes", [...nine, "hstemhm", ...nine.slice(2), "hintmask", mask(0x50, 0x16, 0x00), ...SQUARE], SQUARE_PATH],
        ["hintmask inside a path", [100, 50, "hstemhm", 100, 100, "rmoveto", 400, "hlineto", "hintmask", mask(0x80), 400, -400, "vlineto"], SQUARE_PATH]
    ]);
});

suite.test("Subroutines", "are local or global, nested, and share the stack", (runner) => {
    const side = [400, "hlineto"];
    const gsubrs = [["return"], [400, 400, "return"], [-400, "hlineto", "return"]];
    const subrs = [["return"], [100, 100, "rmoveto", 1 - 107, "callgsubr", 2 - 107, "callgsubr", "return"], [...side, "return"]];
    const glyph = [1 - 107, "callsubr"];
    const strip = (list) => list.map((items) => CharString.build(...items.filter((item) => item !== "return")));
    const keep = (list) => list.map((items) => CharString.build(...items));
    cases.outline(runner, cases.first([glyph], { gsubrs: keep(gsubrs), privates: [{ subrs: keep(subrs) }] }), SQUARE_PATH, "CFF");
    // CFF2 has no return operator: a subroutine ends where its data ends.
    cases.outline(runner, cases.second([glyph], { gsubrs: strip(gsubrs), privates: [{ subrs: strip(subrs) }] }), SQUARE_PATH, "CFF2");
    const ending = keep([[...SQUARE, "endchar"]]);
    cases.outline(runner, cases.first([[-107, "callsubr", "endchar"]], { privates: [{ subrs: ending }] }), SQUARE_PATH, "endchar in a subroutine");
});

suite.test("Subroutines", "have a bias that depends on how many there are", (runner) => {
    for (const [count, bias] of [[1239, 107], [1240, 1131]]) {
        const make = (end) => Array.from({ length: count }, (unused, i) => CharString.build(...(i === 200 ? SQUARE : [50, 50, "rlineto"]), ...end));
        const glyph = [200 - bias, "callsubr"];
        cases.outline(runner, cases.first([glyph], { privates: [{ subrs: make(["return"]) }] }), SQUARE_PATH, count + " subroutines, CFF");
        cases.outline(runner, cases.second([glyph], { privates: [{ subrs: make([]) }] }), SQUARE_PATH, count + " subroutines, CFF2");
    }
});

suite.test("CFF", "takes the first operand of the first operator as the width", (runner) => {
    const box = "M 100 0 L 500 0 500 300 100 300 Z";
    const line = [400, 300, -400, "hlineto"];
    for (const [message, items, path] of [["rmoveto", [-50, ...SQUARE], SQUARE_PATH], ["hmoveto", [-50, 100, "hmoveto", ...line], box],
        ["vmoveto", [-50, 100, "vmoveto", 400, 300, -400, "hlineto"], "M 0 100 L 400 100 400 400 0 400 Z"],
        ["hstem", [-50, 0, 80, "hstem", ...SQUARE], SQUARE_PATH], ["hintmask", [-50, 0, 80, "hintmask", Buffer.from([0x80]), ...SQUARE], SQUARE_PATH]]) {
        const font = cases.first([items], { privates: [{ entries: [Dict.entry(20, 500), Dict.entry(21, 600)] }] });
        cases.outline(runner, font, path, message);
        Expect.near(probe.glyphs(runner, font, "A")[0].width, 35, "the advance is that of hmtx, " + message);
    }
});

suite.test("CFF", "computes operands with the arithmetic, storage and conditional operators", (runner) => {
    // Each program leaves 100 on the stack for hmoveto.
    const programs = {
        abs: [-100, "abs"], add: [60, 40, "add"], sub: [160, 60, "sub"], div: [300, 3, "div"], neg: [-100, "neg"], mul: [25, 4, "mul"],
        sqrt: [10000, "sqrt"], drop: [100, 7, "drop"], exch: [40, 140, "exch", "sub"], index: [100, 7, 8, 2, "index", "exch", "drop", "exch", "drop",
            "exch", "drop"], dup: [50, "dup", "add"], roll: [10, 2, 120, 3, 1, "roll", "mul", "sub"], put: [100, 5, "put", 5, "get"],
        and: [100, 3, 4, "and", "mul"], or: [100, 0, 4, "or", "mul"], not: [100, 0, "not", "mul"], eq: [100, 7, 7, "eq", "mul"],
        ifelse: [100, 200, 1, 2, "ifelse"], "ifelse, greater": [200, 100, 2, 1, "ifelse"], random: [100, "random", 0, "mul", "add"]
    };
    for (const [name, items] of Object.entries(programs)) {
        const font = cases.first([[...items, "hmoveto", 400, 300, -400, "hlineto"]]);
        cases.outline(runner, font, "M 100 0 L 500 0 500 300 100 300 Z", name);
    }
});

suite.test("CFF", "composes an accented character with the deprecated form of endchar", (runner) => {
    // Glyph 1 is A and glyph 2 is grave; 65 and 193 are their codes in the standard encoding.
    const charset = Buffer.from([0, 0, 34, 0, 124, 0, 174]);
    const accent = [0, "hmoveto", 100, 50, -100, "hlineto"];
    const font = cases.first([SQUARE, accent, [250, 600, 65, 193, "endchar"]], { charset });
    cases.outline(runner, font, SQUARE_PATH + " M 250 600 L 350 600 350 650 250 650 Z", "Agrave", { text: "C" });
});

suite.test("CFF", "finds its parts whatever the size of the header and of the offsets", (runner) => {
    for (const options of [{ header: 9 }, { size: 2 }, { size: 3 }, { size: 4 }, { strings: ["Extra"], top: [Dict.entry(2, 391)] }]) {
        cases.outline(runner, cases.first([SQUARE], options), SQUARE_PATH, "CFF " + JSON.stringify(options));
    }
    for (const options of [{ header: 9 }, { size: 2 }, { size: 3 }, { size: 4 }]) {
        cases.outline(runner, cases.second([SQUARE], options), SQUARE_PATH, "CFF2 " + JSON.stringify(options));
    }
});

suite.test("CFF", "is named by the name table and finds its glyphs by index", (runner) => {
    // The charsets give the names of A and B in reverse; the glyph index is the same all the same.
    const wide = [100, 100, "rmoveto", 600, 100, -600, "hlineto"];
    for (const [format, charset] of [[0, [0, 0, 35, 0, 34]], [1, [1, 0, 35, 0, 0, 34, 0]], [2, [2, 0, 35, 0, 0, 0, 34, 0, 0]]]) {
        const font = cases.first([SQUARE, wide], { charset: Buffer.from(charset), name: "SomethingElse" });
        cases.outline(runner, font, SQUARE_PATH, "charset format " + format);
        cases.outline(runner, font, "M 100 100 L 700 100 700 200 100 200 Z", "charset format " + format + ", second glyph", { text: "B" });
        assert.equal(probe.glyphs(runner, font, "A")[0].font, "Test", "name");
    }
});

suite.test("CFF", "selects the Font DICT of each glyph in a CID-keyed font", (runner) => {
    const side = (length) => [CharString.build(length, length, -length, "hlineto", "return")];
    const glyph = [100, 100, "rmoveto", -107, "callsubr"];
    const privates = [{ subrs: side(100) }, { subrs: side(300) }, { subrs: side(500) }];
    // The glyphs 0 to 4 use the Font DICTs 0, 1, 1, 2 and 0.
    const formats = { 0: [0, 0, 1, 1, 2, 0], 3: [3, 0, 4, 0, 0, 0, 0, 1, 1, 0, 3, 2, 0, 4, 0, 0, 5] };
    // The CIDs run backwards, which must not change the glyph index.
    const charset = Buffer.from([0, 0, 4, 0, 3, 0, 2, 0, 1]);
    for (const [format, bytes] of Object.entries(formats)) {
        const font = cases.first([glyph, glyph, glyph, glyph], { privates, select: Buffer.from(bytes), charset });
        for (const [text, end] of [["A", 400], ["B", 400], ["C", 600], ["D", 200]]) {
            cases.outline(runner, font, "M 100 100 L " + end + " 100 " + end + " " + end + " 100 " + end + " Z", "FDSelect format " + format + ", " + text,
                { text });
        }
    }
});

suite.test("FontMatrix", "matches the units per em of the font", (runner) => {
    const matrix = Dict.entry([12, 7], Dict.real("0.0005"), 0, 0, Dict.real("5E-4"), 0, 0);
    const file = { em: 2000, advances: { 1: 1000 } };
    const glyph = [200, 200, "rmoveto", 800, 800, -800, "hlineto"];
    const path = "M 200 200 L 1000 200 1000 1000 200 1000 Z";
    cases.outline(runner, cases.first([glyph], { top: [matrix] }, file), path, "CFF", { em: 2000 });
    cases.outline(runner, cases.second([glyph], { top: [matrix] }, file), path, "CFF2", { em: 2000 });
    Expect.near(probe.glyphs(runner, cases.second([glyph], { top: [matrix] }, file), "A")[0].width, 50, "advance");
});

suite.test("CFF2", "keeps a glyph without data empty", (runner) => {
    const document = probe.render(runner, cases.second([SQUARE, [], SQUARE]), "ABC");
    const glyphs = document.page().of("glyph");
    assert.equal(glyphs.length, 3);
    Expect.near(glyphs[2].x - glyphs[1].x, 40, "it still advances");
    const program = CffReader.program(document, "Test");
    if (program !== undefined) {
        assert.equal(program.outline(glyphs[1].code).length, 0, "no contours");
    }
});

suite.test("CFF2", "selects the Font DICT of each glyph in the three formats", (runner) => {
    const side = (length) => [CharString.build(length, length, -length, "hlineto")];
    const glyph = [100, 100, "rmoveto", -107, "callsubr"];
    const privates = [{ subrs: side(100) }, { subrs: side(300) }, { subrs: side(500) }];
    const formats = {
        0: [0, 0, 1, 1, 2, 0], 3: [3, 0, 4, 0, 0, 0, 0, 1, 1, 0, 3, 2, 0, 4, 0, 0, 5],
        4: [4, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 3, 0, 2, 0, 0, 0, 4, 0, 0, 0, 0, 0, 5]
    };
    for (const [format, bytes] of Object.entries(formats)) {
        const font = cases.second([glyph, glyph, glyph, glyph], { privates, select: Buffer.from(bytes) });
        for (const [text, end] of [["B", 400], ["C", 600], ["D", 200]]) {
            cases.outline(runner, font, "M 100 100 L " + end + " 100 " + end + " " + end + " 100 " + end + " Z", "format " + format + ", " + text, { text });
        }
    }
});

suite.test("CFF2", "holds up to 513 operands on the stack", (runner) => {
    // 512 operands in one operator: a slope in 256 parts, and a staircase that stays less than 2 units away from it.
    const steps = Array.from({ length: 256 }, () => [2, 2]).flat();
    for (const operator of ["rlineto", "hlineto"]) {
        const font = cases.second([[100, 100, "rmoveto", ...steps, operator, -512, "hlineto"]]);
        cases.outline(runner, font, "M 100 100 L 612 612 100 612 Z", operator);
    }
});

suite.test("CFF2", "ignores an operator that it does not know and clears the stack", (runner) => {
    cases.outline(runner, cases.second([[70, 80, 90, Buffer.from([2]), ...SQUARE, 60, Buffer.from([12, 99])]]), SQUARE_PATH, "reserved operators");
});

suite.test("CFF2 blend", "adds the deltas scaled by the regions, as the examples of the chapter do", (runner) => {
    const wide = (end) => "M 100 100 L " + end + " 100 " + end + " 300 Z";
    const at = (value) => ({ css: "font-variation-settings: \"AAAA\" " + value });
    const one = cases.varied([[100, 100, "rmoveto", 120, 52, 1, "blend", "hlineto", 200, "vlineto"]]);
    for (const [value, width] of [[0, 120], [75, 159], [100, 172]]) {
        cases.outline(runner, one, wide(100 + width), "one region at " + value, at(value));
    }
    // At 75 the regions of the store give 0.75 and 0.5.
    const two = cases.varied([[1, "vsindex", 100, 100, "rmoveto", 120, 52, 36, 1, "blend", "hlineto", 200, "vlineto"]]);
    for (const [value, width] of [[0, 120], [75, 177], [50, 182], [100, 172]]) {
        cases.outline(runner, two, wide(100 + width), "two regions at " + value, at(value));
    }
});

suite.test("CFF2 blend", "blends several operands at once or only some of those of an operator", (runner) => {
    const full = { css: "font-variation-settings: \"AAAA\" 100" };
    const rest = [400, 400, -400, "hlineto"];
    const several = cases.varied([[100, 100, 50, -40, 2, "blend", "rmoveto", ...rest]]);
    cases.outline(runner, several, "M 150 60 L 550 60 550 460 150 460 Z", "both operands of a move", full);
    cases.outline(runner, several, SQUARE_PATH, "default");
    const some = cases.varied([[100, 100, "rmoveto", 0, 300, 100, 1, "blend", 200, 100, 200, 0, "rrcurveto", 0, -400, "rlineto"]]);
    cases.outline(runner, some, "M 100 100 C 100 500 300 600 500 600 L 500 200 Z", "the second operand of a curve", full);
    // A delta that is blended itself makes the width follow a curve: 200 + s (100 + 60 s).
    const twice = cases.varied([[100, 100, "rmoveto", 200, 100, 60, 1, "blend", 1, "blend", "hlineto", 200, "vlineto"]]);
    for (const [value, end] of [[50, 365], [100, 460]]) {
        cases.outline(runner, twice, "M 100 100 L " + end + " 100 " + end + " 300 Z", "a blended delta at " + value,
            { css: "font-variation-settings: \"AAAA\" " + value });
    }
});

suite.test("CFF2 blend", "takes the regions that vsindex selects in the Private DICT, unless the charstring selects others", (runner) => {
    const privates = [{ entries: [Dict.entry(22, 1)] }];
    const middle = { css: "font-variation-settings: \"AAAA\" 50" };
    const usual = [100, 100, "rmoveto", 100, 50, 200, 1, "blend", "hlineto", 200, "vlineto"];
    cases.outline(runner, cases.varied([usual], { privates }), "M 100 100 L 425 100 425 300 Z", "from the Private DICT", middle);
    const own = [0, "vsindex", 100, 100, "rmoveto", 100, 50, 1, "blend", "hlineto", 200, "vlineto"];
    cases.outline(runner, cases.varied([own], { privates }), "M 100 100 L 225 100 225 300 Z", "from the charstring", middle);
});

suite.test("CFF2 blend", "takes the advance from HVAR and not from the charstring", (runner) => {
    const store = VariationTables.store(1, [UP], [{ used: [0], rows: [[100]] }]);
    const font = cases.second([SQUARE], { store: cases.store([0]) }, {
        tables: { "fvar": VariationTables.fvar(AXIS), "HVAR": VariationTables.hvar(store, VariationTables.indexMap([[0, 0]], 1, 1)) }
    });
    for (const [value, width] of [[0, 35], [100, 45]]) {
        Expect.near(probe.glyphs(runner, font, "A", "font-variation-settings: \"AAAA\" " + value)[0].width, width, "axis at " + value);
    }
});

suite.test("CFF2", "reads the example table of the chapter", (runner) => {
    const table = Buffer.from([
        "0200050007CF0C24C3119B1800000000", "002600010000000C00010000001C0001", "0002C000E0000000C000C000E0000000", "00000002000000010000000201010305",
        "200A200A00000001010105F706DA1277", "9FF86C9DAE9AF49A959FB39F8B8B8B8B", "859A8B8B97738B8B8C808B8B8B8D8B8B", "8C8A8B8B971706FB8E95869D8B8B8D17",
        "07779FF86D9DAD9AF39A959FB39F08FB", "8D95091EA0375F0C098B0C0BC26E9E8C", "170ADB57F7028C170BB39A779F828A8D", "170C0CDB9557F702858B8D170C0DF706",
        "130000000101011BBDBDEF8C108B15F8", "8827FB5C8C1006F88807FC88EFF75C8C", "1006"
    ].join(""), "hex");
    assert.equal(table.length, 226, "size of the dump");
    // The axis goes from -1 to its default at 0; the regions have their peaks at -0.5 and at -1.
    const font = CffFont.file("CFF2", table, 2, { tables: { "fvar": VariationTables.fvar([["AAAA", 0, 100, 100]]) } });
    for (const [value, left, right] of [[100, 50, 550], [50, 100, 500], [0, 150, 450]]) {
        cases.outline(runner, font, "M " + left + " 0 L " + right + " 0 " + right + " 500 " + left + " 500 Z", "axis at " + value,
            { css: "font-variation-settings: \"AAAA\" " + value });
    }
});
