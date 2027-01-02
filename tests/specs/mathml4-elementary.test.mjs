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
import { StackProbe } from "../support/StackProbe.mjs";

const suite = new SpecSuite("mathml4-elementary");
const probe = new StackProbe();
const RED = " mathcolor=\"#ff0000\"";
const MN = (text) => "<mn>" + text + "</mn>";
const MO = (text) => "<mo>" + text + "</mo>";
const ROW = (content, attributes = "") => "<msrow" + attributes + ">" + content + "</msrow>";
const STACK = (content, attributes = "") => "<mstack" + attributes + ">" + content + "</mstack>";
const EMPTY = "<mrow></mrow>";
const LINE = (attributes = "") => "<msline" + attributes + "/>";

suite.test("3.6.8.1", "the digits of the example of addition are aligned on the implied decimal point", (runner) => {
    const plain = probe.draw(runner, STACK(MN("424") + ROW(MO("+") + MN("33")) + LINE(), RED));
    assert.deepEqual(plain.grid(), ["424", "+33"], "the operator takes the next column");
    const padded = probe.draw(runner, STACK(MN("424") + ROW(MO("+") + EMPTY + MN("33")) + LINE(), RED));
    assert.deepEqual(padded.grid(), [" 424", "+ 33"], "an empty row fills a column");
    const [line] = padded.flat();
    assert.ok(line.x0 <= padded.rows()[1][0].x + 1 && line.x1 >= padded.end(padded.rows()[0][2]) - 1, "the line spans all the columns");
    assert.ok(line.y0 >= padded.rows()[1][0].y - 1, "under the last row");
});

suite.test("3.6.8.1", "an operator after the number is at the right of the aligned digits", (runner) => {
    const stack = probe.draw(runner, STACK(MN("123") + ROW(MN("456") + MO("+")) + LINE() + MN("579"), RED));
    assert.deepEqual(stack.grid(), ["123", "456+", "579"]);
    const [line] = stack.flat();
    const [, second, third] = stack.rows();
    assert.ok(line.x1 >= stack.end(second[3]) - 1, "the line covers the column of the operator");
    assert.ok(line.y0 >= second[0].y - 1 && line.y1 <= third[0].y - 60, "between the rows");
});

suite.test("3.6.4.1", "a number is split into its digits and another element is one digit", (runner) => {
    const split = probe.draw(runner, STACK(MN("1,234") + ROW(MN("5") + "<mtext>ab</mtext>" + MN("6")))).rows();
    const step = split[0].slice(1).map((glyph, i) => glyph.x + glyph.width - split[0][i].x - split[0][i].width);
    assert.equal(split[0].length, 5, "each character of the number");
    assert.ok(step.every((value) => value > 0), "in columns from left to right");
    const [, [five, a, b, six]] = split;
    Expect.near(b.x, a.x + a.width, "the letters of the text stay together", 0.5);
    Expect.near(six.x + six.width, split[0][4].x + split[0][4].width, "the last digit is in the last column", 0.5);
    Expect.near(b.x + b.width, split[0][3].x + split[0][3].width, "the text in the one before", 0.5);
    Expect.near(five.x + five.width, split[0][2].x + split[0][2].width, "and the first digit in the one before it", 0.5);
});

suite.test("3.6.4.1", "mstyle in a row gives its style to its children, which are children of the row", (runner) => {
    const stack = probe.draw(runner, STACK(MN("999") + ROW("<mstyle mathcolor=\"#0000ff\">" + MN("12") + "</mstyle>" + MN("3"))));
    assert.deepEqual(stack.grid(), ["999", "123"]);
    assert.deepEqual(stack.rows()[1].map((glyph) => glyph.color.rgb), [[0, 0, 1], [0, 0, 1], [0, 0, 0]], "colors");
});

suite.test("3.6.1.1", "an empty column has the width of a 0", (runner) => {
    const stack = probe.draw(runner, STACK(ROW(MN("1") + EMPTY + MN("22"))));
    const [[one, two, last]] = stack.rows();
    Expect.near(two.x - one.x, 2 * (last.x - two.x), "two steps", 0.5);
});

suite.test("3.6.1.2", "stackalign chooses the column that aligns the rows", (runner) => {
    const grid = (value, rows) => probe.draw(runner, STACK(rows.map(MN).join(""), value === undefined ? "" : " stackalign=\"" + value + "\"")).grid();
    assert.deepEqual(grid("left", ["12", "3456"]), ["12", "3456"], "left");
    assert.deepEqual(grid("right", ["12", "3456"]), ["  12", "3456"], "right");
    assert.deepEqual(grid("Right", ["1.25", "36"]), ["1.25", "  36"], "right does not look at the decimal point");
    assert.deepEqual(grid("center", ["4567", "123", "89"]), ["4567", " 123", " 89"], "center: the column at the right of the middle when their number is even");
    assert.deepEqual(grid("decimalpoint", ["12.5", "3.75", "100"]), [" 12.5", "  3.75", "100"], "decimalpoint");
    assert.deepEqual(grid(undefined, ["12.5", "3.75", "100"]), [" 12.5", "  3.75", "100"], "the default");
});

suite.test(["3.1.9.2", "3.6.1.2"], "decimalcharacter is the character that aligns the rows", (runner) => {
    const rows = MN("12,5") + MN("3,75") + MN("100");
    const aligned = [" 12,5", "  3,75", "100"];
    assert.deepEqual(probe.draw(runner, "<mstyle decimalcharacter=\",\">" + STACK(rows) + "</mstyle>").grid(), aligned, "on mstyle");
    assert.deepEqual(probe.draw(runner, STACK(rows, " decimalcharacter=\",\"")).grid(), aligned, "on the stack");
    assert.deepEqual(probe.draw(runner, "<mstyle decimalpoint=\",\">" + STACK(rows) + "</mstyle>").grid(), aligned, "with the name of the last example of long division");
    assert.deepEqual(probe.draw(runner, STACK(MN("1,5") + MN("10"))).grid(), ["1,5", " 10"], "a comma is not the decimal point by default");
});

suite.test("3.6.1.2", "the decimal point used is the first one of each row", (runner) => {
    assert.deepEqual(probe.draw(runner, STACK(MN("1.2.3") + MN("45.6"))).grid(), [" 1.2.3", "45.6"]);
});

suite.test("3.6.1.2", "charalign aligns the entries of a column", (runner) => {
    const entries = (value) => {
        const stack = probe.draw(runner, STACK(ROW("<mtext>mmm</mtext>") + MN("1"), " charalign=\"" + value + "\""));
        const [wide, [one]] = stack.rows();
        return { left: one.x - wide[0].x, right: stack.end(wide[2]) - stack.end(one) };
    };
    Expect.near(entries("left").left, 0, "left");
    Expect.near(entries("RIGHT").right, 0, "right");
    const centred = entries("center");
    Expect.near(centred.left, centred.right, "center", 0.5);
    assert.ok(centred.left > 20, "away from both sides");
});

suite.test("3.6.1.2", "charspacing is a fixed space between the columns", (runner) => {
    const steps = (value) => {
        const [row] = probe.draw(runner, STACK(MN("1234"), value === undefined ? "" : " charspacing=\"" + value + "\"")).rows();
        return row.slice(1).map((glyph, i) => glyph.x - row[i].x - row[i].width);
    };
    steps("20px").forEach((step) => Expect.near(step, 20, "a length"));
    steps("0.5em").forEach((step) => Expect.near(step, 50, "in em"));
    steps("0").forEach((step) => Expect.near(step, 0, "zero"));
    const [tight, medium, loose] = ["tight", "medium", "loose"].map((value) => steps(value)[0]);
    assert.ok(tight <= medium && medium <= loose && tight < loose, "tight " + tight + ", medium " + medium + ", loose " + loose);
    Expect.near(steps(undefined)[0], medium, "medium is the default");
    const even = steps("medium");
    even.forEach((step) => Expect.near(step, even[0], "the same between all the columns"));
});

suite.test("3.6.1.2", "align places the stack or one of its rows on the baseline", (runner) => {
    const draw = (value) => {
        const attributes = value === undefined ? "" : " align=\"" + value + "\"";
        const stack = probe.draw(runner, MN("7") + STACK(MN("12") + MN("34"), attributes), { css: "mstack { background: #00ff00 }" });
        const find = (text) => stack.digits.find((glyph) => glyph.text === text).y;
        const box = stack.page.box("#00ff00");
        return { top: box.y - find("7"), middle: box.y + box.height / 2 - find("7"), bottom: box.y + box.height - find("7"), first: find("1") - find("7"), last: find("3") - find("7") };
    };
    Expect.near(draw(undefined).middle, 0, "baseline, the default, is the middle of the stack", 1);
    Expect.near(draw("center").middle, 0, "center", 1);
    Expect.near(draw("top").top, 0, "top", 1);
    Expect.near(draw("bottom").bottom, 0, "bottom", 1);
    Expect.near(draw("baseline 1").first, 0, "the first row");
    Expect.near(draw("baseline -1").last, 0, "the last row");
});

suite.test(["3.6", "3.6.4.1"], "the direction of the formula does not change the order of columns, operators or carries", (runner) => {
    const body = STACK("<mscarries>" + MN("8") + EMPTY + "</mscarries>" + MN("12") + ROW(MO("+") + MN("34")), RED);
    const [ltr, rtl] = ["", " dir=\"rtl\""].map((attributes) => probe.draw(runner, body, { attributes }));
    assert.deepEqual(rtl.grid(), [" 12", "+34"]);
    Expect.near(rtl.centre(rtl.carries[0]) - rtl.rows()[0][0].x, ltr.centre(ltr.carries[0]) - ltr.rows()[0][0].x, "the carry", 0.5);
});

suite.test("3.6.8.2", "the multiplication shifts each row of its group by one column", (runner) => {
    const first = "<msgroup>" + MN("123") + ROW(MO("\u00d7") + MN("321")) + "</msgroup>";
    const grid = ["  123", " \u00d7321", "  123", " 246", "369"];
    const grouped = probe.draw(runner, STACK(first + LINE() + "<msgroup shift=\"1\">" + MN("123") + MN("246") + MN("369") + "</msgroup>" + LINE(), RED));
    assert.deepEqual(grouped.grid(), grid, "msgroup");
    assert.equal(grouped.flat().length, 2, "two lines");
    const placed = probe.draw(runner, STACK(MN("123") + ROW(MO("\u00d7") + MN("321")) + LINE() + MN("123") + ROW(MN("246"), " position=\"1\"") + ROW(MN("369"), " position=\"2\"")));
    assert.deepEqual(placed.grid(), grid, "the same with the position of each row");
});

suite.test(["3.6.3.2", "3.6.4.2"], "positions are added to those of the containing groups", (runner) => {
    const grid = (content) => probe.draw(runner, STACK(MN("12345") + content)).grid().slice(1);
    assert.deepEqual(grid("<msgroup position=\"2\">" + MN("67") + "</msgroup>"), [" 67"], "a group");
    assert.deepEqual(grid("<msgroup position=\"1\">" + ROW(MN("67"), " position=\"1\"") + "</msgroup>"), [" 67"], "a row in a group");
    assert.deepEqual(grid("<msgroup position=\"1\"><msgroup position=\"1\">" + MN("67") + "</msgroup></msgroup>"), [" 67"], "a group in a group");
    assert.deepEqual(grid("<msgroup position=\"3\" shift=\"-1\">" + MN("67") + MN("89") + MN("10") + "</msgroup>"), ["67", " 89", "  10"], "a negative shift");
    assert.deepEqual(grid("<msgroup shift=\"1\"><msgroup>" + MN("6") + MN("7") + "</msgroup><msgroup>" + MN("8") + MN("9") + "</msgroup></msgroup>"),
        ["    6", "    7", "   8", "   9"], "the shift applies to each child of the group and not to what is inside");
    assert.deepEqual(probe.draw(runner, STACK(MN("12") + ROW(MN("3"), " position=\"-1\""))).grid(), ["12", "  3"], "a negative position");
});

suite.test("3.6.8.2", "the long multiplication of the example aligns its separators", (runner) => {
    const carries = "<mscarries>" + MN("1") + MN("1") + EMPTY + "</mscarries>";
    const body = STACK(carries + carries + MN("1,234") + ROW(MO("\u00d7") + MN("4,321")) + LINE()
        + "<mscarries position=\"2\">" + MN("1") + EMPTY + MN("1") + MN("1") + MN("1") + EMPTY + MN("1") + "</mscarries>"
        + "<msgroup shift=\"1\">" + MN("1,234") + MN("24,68") + MN("370,2") + ROW(MN("4,936"), " position=\"1\"") + "</msgroup>" + LINE() + MN("5,332,114"), RED);
    const stack = probe.draw(runner, body);
    assert.deepEqual(stack.grid(), ["    1,234", "   \u00d74,321", "    1,234", "   24,68", "  370,2", "4,936", "5,332,114"]);
    const total = stack.rows()[6];
    const column = (carry) => total.findIndex((glyph) => Math.abs(stack.centre(glyph) - stack.centre(carry)) < 25);
    assert.equal(stack.carries.length, 9, "all the carries");
    assert.deepEqual(stack.carries.slice(0, 2).map(column), [6, 7], "first row of carries");
    assert.deepEqual(stack.carries.slice(2, 4).map(column), [6, 7], "second row of carries");
    assert.ok(stack.carries[2].y > stack.carries[0].y + 10, "one under the other");
    assert.deepEqual(stack.carries.slice(4).map(column), [0, 2, 3, 4, 6], "the carries of the sum, two columns from the right");
});

class Carries {
    draw(runner, attributes, content, { number = "555", more = "" } = {}) {
        return probe.draw(runner, STACK("<mscarries" + attributes + ">" + content + "</mscarries>" + MN(number) + more));
    }

    crossed(stack) {
        // For each digit of the first row, the number of red marks that cross it from side to side and from top to bottom.
        return stack.rows()[0].map((glyph) => stack.marks(glyph.x + 2, glyph.y - 35, 1, 0, glyph.width - 4).length
            + stack.marks(stack.centre(glyph), glyph.y - 70, 0, 1, 70).length > 0);
    }
}

const carries = new Carries();

suite.test("3.6.5.1", "each child of mscarries goes with the same column of the next row", (runner) => {
    const stack = carries.draw(runner, "", MN("1") + "<none></none>" + "<mscarry>" + MN("2") + "</mscarry>");
    const digits = stack.rows()[0];
    assert.deepEqual(stack.carries.map((glyph) => glyph.text), ["1", "2"], "the empty ones are not drawn");
    [[0, 0], [1, 2]].forEach(([carry, digit]) => assert.ok(Math.abs(stack.centre(stack.carries[carry]) - stack.centre(digits[digit])) < 25, "carry " + carry));
    assert.ok(stack.carries.every((glyph) => glyph.y < digits[0].y - 60), "over the digits");
    const short = carries.draw(runner, "", MN("1"));
    assert.ok(Math.abs(short.centre(short.carries[0]) - short.centre(short.rows()[0][2])) < 25, "a single one is over the last digit");
});

suite.test("3.6.5.2", "position moves the carries by columns", (runner) => {
    const stack = carries.draw(runner, " position=\"1\"", MN("1"));
    assert.ok(Math.abs(stack.centre(stack.carries[0]) - stack.centre(stack.rows()[0][1])) < 25, "the second digit from the right");
});

suite.test(["3.6.5.1", "3.6.5.2"], "carries have 0.6 of the size, unless scriptsizemultiplier is set or inherited", (runner) => {
    Expect.near(carries.draw(runner, "", MN("1")).carries[0].size, 60, "the default");
    Expect.near(carries.draw(runner, " scriptsizemultiplier=\"0.5\"", MN("1")).carries[0].size, 50, "on mscarries");
    const inherited = (attributes) => probe.draw(runner, "<mstyle scriptsizemultiplier=\"0.8\">" + STACK("<mscarries" + attributes + ">" + MN("1") + "</mscarries>" + MN("5")) + "</mstyle>");
    Expect.near(inherited("").carries[0].size, 80, "inherited");
    Expect.near(inherited(" scriptsizemultiplier=\"0.5\"").carries[0].size, 50, "over the inherited one");
});

suite.test(["3.6.1.1", "3.6.6.1"], "a carry has no width, so that it does not move the digits", (runner) => {
    const places = (carry) => {
        const [row] = carries.draw(runner, "", EMPTY + carry + EMPTY).rows();
        return row.map((glyph) => glyph.x - row[0].x);
    };
    const plain = places(EMPTY);
    places("<mn>88888</mn>").forEach((place, i) => Expect.near(place, plain[i], "digit " + i));
});

suite.test(["3.6.5.2", "3.6.6.2"], "location places the carry around its digit", (runner) => {
    const offsets = { n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0], nw: [-1, -1] };
    const check = (stack, [across, down], title) => {
        const [carry] = stack.carries;
        const digit = stack.rows()[0][1];
        const dx = stack.centre(carry) - stack.centre(digit);
        // The middle of a figure is at about 0.36 of its size over the baseline.
        const dy = carry.y - 0.36 * carry.size - (digit.y - 36);
        assert.ok(across === 0 ? Math.abs(dx) < 25 : dx * across > 15, title + ", across: " + dx);
        assert.ok(down === 0 ? Math.abs(dy) < 15 : dy * down > 10, title + ", down: " + dy);
    };
    for (const [value, offset] of Object.entries(offsets)) {
        check(carries.draw(runner, " location=\"" + value + "\"", EMPTY + MN("1") + EMPTY), offset, value);
        check(carries.draw(runner, "", EMPTY + "<mscarry location=\"" + value.toUpperCase() + "\">" + MN("1") + "</mscarry>" + EMPTY), offset, value + " on mscarry");
    }
    check(carries.draw(runner, " location=\"s\"", EMPTY + "<mscarry location=\"n\">" + MN("1") + "</mscarry>" + EMPTY), offsets.n, "mscarry over mscarries");
});

suite.test(["3.6.5.2", "3.6.6.2"], "crossout strikes the digits that have a carry", (runner) => {
    const kinds = ["updiagonalstrike", "downdiagonalstrike", "verticalstrike", "horizontalstrike"];
    for (const kind of kinds) {
        const stack = carries.draw(runner, RED + " crossout=\"" + kind + "\"", MN("1") + EMPTY + "<mscarry>" + EMPTY + "</mscarry>");
        assert.deepEqual(carries.crossed(stack), [true, false, true], kind + ": an empty mscarry counts and an empty row does not");
    }
    const none = carries.draw(runner, RED + " crossout=\"none\"", MN("1") + MN("1") + MN("1"));
    assert.deepEqual(carries.crossed(none), [false, false, false], "none");
    const own = carries.draw(runner, RED + " crossout=\"updiagonalstrike\"", "<mscarry crossout=\"none\">" + MN("1") + "</mscarry>" + MN("1") + EMPTY);
    assert.deepEqual(carries.crossed(own), [false, true, false], "mscarry over mscarries");
});

suite.test("3.6.5.2", "each crossout has its own direction", (runner) => {
    const draw = (value) => {
        const stack = carries.draw(runner, RED + " crossout=\"" + value + "\"", MN("1"));
        const digit = stack.rows()[0][2];
        const down = (part) => stack.marks(digit.x + part * digit.width, digit.y - 80, 0, 1, 90);
        const across = (height) => stack.marks(digit.x - 5, digit.y - height, 1, 0, digit.width + 10);
        return { down, across };
    };
    const up = draw("updiagonalstrike");
    assert.ok(up.down(0.3)[0] > up.down(0.7)[0] + 3, "updiagonalstrike rises to the right");
    const falling = draw("DownDiagonalStrike");
    assert.ok(falling.down(0.3)[0] < falling.down(0.7)[0] - 3, "downdiagonalstrike falls to the right");
    const vertical = draw("verticalstrike");
    Expect.near(vertical.across(20)[0], vertical.across(50)[0], "verticalstrike");
    const horizontal = draw("horizontalstrike");
    Expect.near(horizontal.down(0.3)[0], horizontal.down(0.7)[0], "horizontalstrike");
    const both = draw("none updiagonalstrike downdiagonalstrike");
    assert.equal(both.down(0.25).length, 2, "two values are both drawn, and none is ignored beside them");
});

suite.test("3.6.5.1", "the first of two rows of carries annotates the second one", (runner) => {
    const row = (text) => "<mscarries>" + MN(text) + "</mscarries>";
    const stack = probe.draw(runner, STACK(row("1") + row("2") + MN("55")));
    const [first, second] = stack.carries;
    assert.deepEqual([first.text, second.text], ["1", "2"], "in order");
    assert.ok(second.y - first.y > 20 && stack.rows()[0][0].y - second.y > 50, "over one another");
});

suite.test("3.6.8.1", "the borrow of the first subtraction is over the digits that it crosses out", (runner) => {
    const body = STACK("<mscarries" + RED + " crossout=\"updiagonalstrike\">" + MN("2") + MN("12") + "<mscarry crossout=\"none\">" + EMPTY + "</mscarry></mscarries>" + MN("2,327")
        + ROW(MO("-") + MN(" 1,156")) + LINE() + MN("1,171"));
    const stack = probe.draw(runner, body);
    assert.deepEqual(stack.grid().map((row) => row.replace("\u2212", "-")), [" 2,327", "-1,156", " 1,171"]);
    assert.deepEqual(carries.crossed(stack), [false, false, true, true, false], "the 3 and the 2");
    const digits = stack.rows()[0];
    assert.ok(Math.abs(stack.centre(stack.carries[0]) - stack.centre(digits[2])) < 25, "the 2 over the 3");
});

suite.test("3.6.8.1", "the second subtraction has one borrow above and one above at the left", (runner) => {
    const body = STACK("<mscarries location=\"nw\">" + EMPTY + "<mscarry" + RED + " crossout=\"updiagonalstrike\" location=\"n\">" + MN("2") + "</mscarry>" + MN("1") + EMPTY
        + "</mscarries>" + MN("2,327") + ROW(MO("-") + MN(" 1,156")) + LINE() + MN("1,171"));
    const stack = probe.draw(runner, body);
    assert.deepEqual(carries.crossed(stack), [false, false, true, false, false], "only the 3");
    const digits = stack.rows()[0];
    const [two, one] = ["2", "1"].map((text) => stack.carries.find((glyph) => glyph.text === text));
    assert.ok(Math.abs(stack.centre(two) - stack.centre(digits[2])) < 25, "the 2 over the 3");
    assert.ok(stack.centre(one) < stack.centre(digits[3]) - 15 && one.y < digits[3].y - 10, "the 1 above at the left of the 2");
});

suite.test("3.6.8.1", "the Swedish subtraction underlines the borrowed amount and crosses out the digit before it", (runner) => {
    const body = STACK("<mscarries><mscarry" + RED + " crossout=\"updiagonalstrike\">" + EMPTY + "</mscarry><menclose notation=\"bottom\"" + RED + ">" + MN("10")
        + "</menclose></mscarries>" + MN("52") + ROW(MO("-") + MN(" 7")) + LINE() + MN("45"));
    const stack = probe.draw(runner, body);
    assert.deepEqual(stack.carries.map((glyph) => glyph.text).join(""), "10");
    const ten = stack.carries[0];
    const under = stack.marks(stack.centre(ten), ten.y - 1, 0, 1, 25);
    assert.ok(under.length > 0, "a line under the 10");
    assert.equal(carries.crossed(stack)[0], true, "the 5");
});

class Line {
    draw(runner, attributes, { stack = " stackalign=\"right\"", number = "12345" } = {}) {
        const result = probe.draw(runner, STACK(MN(number) + LINE(RED + attributes), stack));
        const [rule] = result.flat();
        const digits = result.rows()[0];
        return { rule, digits, covered: digits.filter((glyph) => rule.x0 < result.centre(glyph) && rule.x1 > result.centre(glyph)).map((glyph) => glyph.text).join("") };
    }
}

const line = new Line();

suite.test("3.6.7.2", "msline spans all the columns or those of its length and position", (runner) => {
    assert.equal(line.draw(runner, "").covered, "12345", "by default");
    assert.equal(line.draw(runner, " length=\"0\" position=\"2\"").covered, "12345", "zero means all, whatever the position");
    assert.equal(line.draw(runner, " length=\"2\"").covered, "45", "as a number of two digits");
    assert.equal(line.draw(runner, " length=\"2\" position=\"1\"").covered, "34", "moved towards the tens");
    assert.equal(line.draw(runner, " length=\"2\"", { stack: " stackalign=\"left\"" }).covered, "12", "aligned at the left");
    assert.equal(line.draw(runner, " length=\"2\"", { stack: "", number: "123.45" }).covered, "23", "aligned on the decimal point");
});

suite.test("3.6.7.2", "the overhangs make the line longer", (runner) => {
    for (const length of ["", " length=\"2\""]) {
        const plain = line.draw(runner, length).rule;
        const longer = line.draw(runner, length + " leftoverhang=\"30px\" rightoverhang=\"0.5em\"");
        const shift = longer.digits[0].x - line.draw(runner, length).digits[0].x;
        Expect.near(plain.x0 - (longer.rule.x0 - shift), 30, "left" + length);
        Expect.near(longer.rule.x1 - shift - plain.x1, 50, "right" + length);
    }
});

suite.test("3.6.7.2", "mslinethickness is a length or a keyword", (runner) => {
    const thickness = (value) => {
        const { rule } = line.draw(runner, value === undefined ? "" : " mslinethickness=\"" + value + "\"");
        return rule.y1 - rule.y0;
    };
    Expect.near(thickness("12px"), 12, "a length");
    Expect.near(thickness(undefined), thickness("medium"), "medium is the default");
    assert.ok(thickness("thin") > 0 && thickness("thin") < thickness("medium"), "thin");
    assert.ok(thickness("THICK") > thickness("medium"), "thick, in any case");
});

suite.test("3.6.8.4", "a repeating decimal has a line over or under the digits that repeat", (runner) => {
    const draw = (content) => {
        const stack = probe.draw(runner, STACK(content, " stackalign=\"right\"" + RED));
        const [rule] = stack.flat();
        const digits = stack.rows()[0];
        return { over: rule.y1 < digits[0].y - 60, covered: digits.filter((glyph) => rule.x0 < stack.centre(glyph) && rule.x1 > stack.centre(glyph)).length, count: digits.length };
    };
    assert.deepEqual(draw(LINE(" length=\"1\"") + MN(" 0.3333 ")), { over: true, covered: 1, count: 6 }, "one digit");
    assert.deepEqual(draw(LINE(" length=\"6\"") + MN(" 0.142857 ")), { over: true, covered: 6, count: 8 }, "six digits");
    assert.deepEqual(draw(MN(" 0.142857 ") + LINE(" length=\"6\"")), { over: false, covered: 6, count: 8 }, "under them");
});

suite.test("3.6.8.4", "a repeating decimal can have dots over its first and last repeated digits", (runner) => {
    const dots = ROW(MO(".") + EMPTY + EMPTY + EMPTY + EMPTY + MO("."));
    const stack = probe.draw(runner, STACK(dots + MN(" 0.142857 "), " stackalign=\"right\""));
    assert.deepEqual(stack.grid(), ["  .    .", "0.142857"]);
});

const WORK = (point) => MN(" 1306") + "<msgroup position=\"2\" shift=\"-1\"><msgroup>" + MN(" 12") + LINE(" length=\"2\"") + "</msgroup><msgroup>" + MN(" 10") + MN(" 9")
    + LINE(" length=\"2\"") + "</msgroup><msgroup>" + MN(" 16") + MN(" 15") + LINE(" length=\"2\"") + MN(" 1" + point + "0") + "</msgroup><msgroup position=\"-1\">" + MN(" 9")
    + LINE(" length=\"3\"") + MN(" 1") + "</msgroup></msgroup>";

class Division {
    draw(runner, style, point = ",") {
        const body = "<mlongdiv" + RED + (style === undefined ? "" : " longdivstyle=\"" + style + "\"") + ">" + MN(" 3 ") + MN(" 435" + point + "3") + WORK(point) + "</mlongdiv>";
        const stack = probe.draw(runner, "<mstyle decimalcharacter=\"" + point + "\">" + body + "</mstyle>");
        // Within a row the glyphs go from left to right, so that the text of a row tells where the parts are.
        const rows = stack.rows();
        const find = (text) => {
            for (const row of rows) {
                const at = row.map((glyph) => glyph.text).join("").indexOf(text);
                if (at !== -1) {
                    const last = row[at + text.length - 1];
                    return { x0: row[at].x, x1: last.x + last.width, y: row[at].y };
                }
            }
            throw new Error("No " + text + " in " + rows.map((row) => row.map((glyph) => glyph.text).join("")).join(" / "));
        };
        const dividend = find("1306");
        const result = find("435" + point + "3");
        const divisor = stack.digits.filter((glyph) => glyph.text === "3").map((glyph) => ({ x0: glyph.x, x1: stack.end(glyph), y: glyph.y }))
            .find((glyph) => !(Math.abs(glyph.y - dividend.y) < 1 && glyph.x0 >= dividend.x0 && glyph.x1 <= dividend.x1)
                && !(Math.abs(glyph.y - result.y) < 1 && glyph.x0 >= result.x0 && glyph.x1 <= result.x1));
        const signs = stack.digits.filter((glyph) => !"0123456789,.".includes(glyph.text)).sort((a, b) => a.x - b.x);
        return { stack, dividend, result, divisor, signs, last: Math.max(...stack.digits.map((glyph) => glyph.y)) };
    }

    upright(parts, from, to) {
        return parts.stack.upright().filter((rule) => rule.x0 >= from - 2 && rule.x1 <= to + 2 && rule.y1 - rule.y0 > 50);
    }

    over(parts, { x0, x1, y }) {
        return parts.stack.flat().some((rule) => rule.x0 <= x0 + 5 && rule.x1 >= x1 - 5 && rule.y0 > y - 130 && rule.y1 < y - 55);
    }

    under(parts, { x0, x1, y }) {
        return parts.stack.flat().some((rule) => rule.x0 <= x0 + 5 && rule.x1 >= x1 - 5 && rule.y0 > y - 5 && rule.y1 < y + 60);
    }
}

const division = new Division();
const SAME = (first, second) => Math.abs(first.y - second.y) < 1;

suite.test("3.6.8.3", "the first example places the steps of the division under the digits of the dividend", (runner) => {
    for (const style of ["lefttop", undefined]) {
        const { stack } = division.draw(runner, style, ".");
        // The divisor is at the left of the stack, and its sign may be a character.
        assert.deepEqual(stack.grid("()\u27cc"), ["  435.3", "31306", " 12", "  10", "   9", "   16", "   15", "    1.0", "      9", "      1"], "style " + style);
    }
});

suite.test("3.6.8.3", "the lines of the division are under the numbers that are subtracted", (runner) => {
    const parts = division.draw(runner, "lefttop", ".");
    const rows = parts.stack.rows("()\u27cc");
    for (const [row, title] of [[2, "12"], [6, "15"]]) {
        const digits = rows[row];
        assert.ok(division.under(parts, { x0: digits[0].x, x1: parts.stack.end(digits[1]), y: digits[0].y }), "under " + title);
    }
    const [nine] = rows[4];
    const short = parts.stack.flat().find((rule) => rule.y0 > nine.y - 5 && rule.y1 < nine.y + 60);
    assert.ok(short.x0 < nine.x - 20 && short.x1 >= parts.stack.end(nine) - 5, "two columns under the 9");
    const [last] = rows[8];
    const long = parts.stack.flat().find((rule) => rule.y0 > last.y - 5 && rule.y1 < last.y + 60);
    assert.ok(long.x0 <= rows[7][0].x + 5 && long.x1 >= parts.stack.end(last) - 5, "three columns under the last 9, with that of the decimal point");
});

suite.test("3.6.8.3", "lefttop: divisor at the left and result over a line on the dividend", (runner) => {
    const parts = division.draw(runner, "LeftTop");
    assert.ok(SAME(parts.divisor, parts.dividend) && parts.divisor.x1 < parts.dividend.x0, "divisor");
    assert.ok(parts.result.y < parts.dividend.y - 50, "result above");
    assert.ok(division.over(parts, parts.dividend), "line over the dividend");
});

suite.test("3.6.8.3", "stackedrightright: divisor over result at the right of a line as high as the stack", (runner) => {
    const parts = division.draw(runner, "stackedrightright");
    assert.ok(SAME(parts.divisor, parts.dividend) && parts.divisor.x0 > parts.dividend.x1, "divisor");
    assert.ok(parts.result.y > parts.divisor.y + 50 && parts.result.x0 > parts.dividend.x1, "result under it");
    const [line] = division.upright(parts, parts.dividend.x1, parts.divisor.x0);
    assert.ok(line !== undefined && line.y0 <= parts.dividend.y - 60 && line.y1 >= parts.last - 20, "a line down to the last row");
    assert.ok(division.over(parts, parts.result), "and one between divisor and result");
});

suite.test("3.6.8.3", "mediumstackedrightright: the line is as high as divisor and result", (runner) => {
    const parts = division.draw(runner, "mediumstackedrightright");
    assert.ok(SAME(parts.divisor, parts.dividend) && parts.divisor.x0 > parts.dividend.x1, "divisor");
    assert.ok(parts.result.y > parts.divisor.y + 50 && parts.result.x0 > parts.dividend.x1, "result under it");
    const [line] = division.upright(parts, parts.dividend.x1, parts.divisor.x0);
    assert.ok(line !== undefined && line.y0 <= parts.dividend.y - 60 && line.y1 >= parts.result.y - 20, "a line beside both");
    assert.ok(line.y1 < parts.result.y + 100, "and not longer");
    assert.ok(division.over(parts, parts.result), "a line between divisor and result");
});

suite.test("3.6.8.3", "shortstackedrightright: the line is as high as the divisor", (runner) => {
    const parts = division.draw(runner, "shortstackedrightright");
    assert.ok(SAME(parts.divisor, parts.dividend) && parts.divisor.x0 > parts.dividend.x1, "divisor");
    assert.ok(parts.result.y > parts.divisor.y + 50 && parts.result.x0 > parts.dividend.x1, "result under it");
    const [line] = division.upright(parts, parts.dividend.x1, parts.divisor.x0);
    assert.ok(line !== undefined && line.y0 <= parts.dividend.y - 60 && line.y1 < parts.result.y - 40, "a line beside the divisor only");
    assert.ok(division.under(parts, parts.divisor), "a line under the divisor");
});

suite.test("3.6.8.3", "righttop: divisor at the right in a corner and result over a line on the dividend", (runner) => {
    const parts = division.draw(runner, "righttop");
    assert.ok(SAME(parts.divisor, parts.dividend) && parts.divisor.x0 > parts.dividend.x1, "divisor");
    assert.ok(parts.result.y < parts.dividend.y - 50, "result above");
    assert.ok(division.over(parts, parts.dividend), "line over the dividend");
    assert.ok(division.upright(parts, parts.dividend.x1, parts.divisor.x0).length > 0, "line at the left of the divisor");
    assert.ok(division.under(parts, parts.divisor), "line under the divisor");
});

suite.test("3.6.8.3", "the styles in one row have signs between divisor, dividend and result", (runner) => {
    for (const [style, signs] of [["left/\\right", ["/", "\\"]], ["left)(right", [")", "("]]]) {
        const parts = division.draw(runner, style);
        assert.ok(SAME(parts.divisor, parts.dividend) && SAME(parts.result, parts.dividend), style + ": one row");
        assert.deepEqual(parts.signs.map((glyph) => glyph.text), signs, style + ": signs");
        const order = [parts.divisor.x0, parts.signs[0].x, parts.dividend.x0, parts.signs[1].x, parts.result.x0];
        assert.deepEqual(order, [...order].sort((a, b) => a - b), style + ": divisor, dividend and result");
    }
    const parts = division.draw(runner, ":right=right");
    assert.ok(SAME(parts.divisor, parts.dividend) && SAME(parts.result, parts.dividend), ":right=right: one row");
    assert.deepEqual(parts.signs.map((glyph) => glyph.text), [":", "="], ":right=right: signs");
    const order = [parts.dividend.x0, parts.signs[0].x, parts.divisor.x0, parts.signs[1].x, parts.result.x0];
    assert.deepEqual(order, [...order].sort((a, b) => a - b), ":right=right: dividend, divisor and result");
});

suite.test("3.6.8.3", "stackedleftleft: divisor over result at the left of a line as high as the stack", (runner) => {
    const parts = division.draw(runner, "stackedleftleft");
    assert.ok(SAME(parts.divisor, parts.dividend) && parts.divisor.x1 < parts.dividend.x0, "divisor");
    assert.ok(parts.result.y > parts.divisor.y + 50 && parts.result.x1 < parts.dividend.x0, "result under it");
    const [line] = division.upright(parts, parts.divisor.x1, parts.dividend.x0);
    assert.ok(line !== undefined && line.y0 <= parts.dividend.y - 60 && line.y1 >= parts.last - 20, "a line down to the last row");
    assert.ok(division.over(parts, parts.result), "and one between divisor and result");
});

suite.test("3.6.8.3", "stackedleftlinetop: divisor at the left over a line, and result over the dividend", (runner) => {
    const parts = division.draw(runner, "stackedleftlinetop");
    assert.ok(SAME(parts.divisor, parts.dividend) && parts.divisor.x1 < parts.dividend.x0, "divisor");
    assert.ok(parts.result.y < parts.dividend.y - 50, "result above");
    assert.ok(division.over(parts, parts.dividend), "line over the dividend");
    assert.ok(division.upright(parts, parts.divisor.x1, parts.dividend.x0).length > 0, "line at the left of the dividend");
    assert.ok(division.under(parts, parts.divisor), "line under the divisor");
});

suite.test("3.6.2.1", "an empty divisor or result leaves its place empty", (runner) => {
    const draw = (divisor, result) => probe.draw(runner, "<mlongdiv>" + divisor + result + MN("84") + MN("8") + "</mlongdiv>").rows("()\u27cc")
        .map((row) => row.map((glyph) => glyph.text).join(""));
    assert.deepEqual(draw(EMPTY, MN("21")), ["21", "84", "8"], "no divisor");
    assert.deepEqual(draw(MN("4"), EMPTY), ["484", "8"], "no result");
});

suite.test("3.7.1.1", "maction shows the child of selection, the first one by default", (runner) => {
    const shown = (attributes) => probe.draw(runner, "<maction" + attributes + ">" + MN("1") + MN("2") + MN("3") + "</maction>").digits.map((glyph) => glyph.text).join("");
    assert.equal(shown(""), "1", "default");
    assert.equal(shown(" selection=\"2\""), "2", "without an action type");
    for (const type of ["toggle", "statusline", "tooltip", "input", "something-else"]) {
        assert.equal(shown(" actiontype=\"" + type + "\" selection=\"3\""), "3", type);
        assert.equal(shown(" actiontype=\"" + type + "\""), "1", type + " without a selection");
    }
});
