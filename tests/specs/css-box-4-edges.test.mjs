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

import { FLOWS, SIDES } from "../support/BorderBox.mjs";
import { Expect } from "../support/Expect.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const CYAN = "#00ffff";
const WHITE = "#ffffff";
const WIDE = "c { width: 200px } b { width: auto } ";

class Areas {
    render(runner, css, extra = "", xml = "<r><c><a><b/></a></c></r>", files = {}) {
        // The outer box shrinks around the margin box of a, so that every margin can be measured.
        return runner.render({
            xml, files,
            css: "c { display: block; position: absolute; left: 100px; top: 100px; background: " + BLUE + " } a { display: block; background: " + RED
                + " } b { display: block; width: 20px; height: 20px; background: " + GREEN + " } " + extra + " a { " + css + " }"
        }).page();
    }

    gaps(outer, inner) {
        return {
            top: inner.y - outer.y, left: inner.x - outer.x, right: outer.x + outer.width - inner.x - inner.width,
            bottom: outer.y + outer.height - inner.y - inner.height
        };
    }

    compare(page, kind, expected, message) {
        const gaps = kind === "margin" ? this.gaps(page.box(BLUE), page.box(RED)) : this.gaps(page.box(RED), page.box(GREEN));
        for (const side of SIDES) {
            Expect.near(gaps[side], expected[side] ?? 0, message + " " + kind + " " + side);
        }
    }

    check(runner, kind, css, expected, message, extra = "") {
        this.compare(this.render(runner, css, extra), kind, expected, message);
    }
}

const suite = new SpecSuite("css-box-4-edges");
const fixture = new Areas();

function four(top, right, bottom, left) {
    return { top, right, bottom, left };
}

// Each property with the sides it sets.
const PROPERTIES = ["margin", "padding"].flatMap((kind) => [...SIDES.map((side) => [kind + "-" + side, kind, [side]]), [kind, kind, SIDES]]);

function sides(names, value) {
    return Object.fromEntries(names.map((side) => [side, value]));
}

for (const [property, kind, names] of PROPERTIES) {
    suite.test(property, "is not inherited and takes the CSS-wide keywords", (runner) => {
        const outside = "c { " + property + ": 12px }";
        fixture.check(runner, kind, "", {}, "not declared", outside);
        for (const keyword of ["initial", "unset", "revert"]) {
            fixture.check(runner, kind, property + ": 9px; " + property + ": " + keyword, {}, keyword, outside);
        }
        fixture.check(runner, kind, property + ": 9px; " + property + ": inherit", sides(names, 12), "inherit", outside);
    });

    suite.test(property, "sets the physical sides in every writing mode", (runner) => {
        for (const mode of FLOWS) {
            const shorthand = property === kind;
            fixture.check(runner, kind, property + ": " + (shorthand ? "10px 20px 30px 40px" : "15px"),
                shorthand ? four(10, 20, 30, 40) : sides(names, 15), mode.name, "c { " + mode.css + " }");
        }
    });

    suite.test(property, "percentages refer to the logical width of a containing block in vertical writing", (runner) => {
        const vertical = "c { writing-mode: vertical-rl; height: 300px } ";
        fixture.check(runner, kind, property + ": 10%", sides(names, 30), "same writing mode", vertical + "b { height: auto }");
        if (property === kind) {
            fixture.check(runner, kind, property + ": 10% 5%", four(30, 15, 30, 15), "two percentages", vertical + "b { height: auto }");
        } else if (property !== "margin-bottom") {
            // The space below a box that does not fill the containing block says nothing about its bottom margin.
            const page = fixture.render(runner, "writing-mode: horizontal-tb; " + property + ": 10%", vertical);
            const gaps = kind === "margin" ? fixture.gaps(page.box(BLUE), page.box(RED)) : fixture.gaps(page.box(RED), page.box(GREEN));
            Expect.near(gaps[names[0]], 30, "the writing mode of the element does not matter");
        }
    });
}

for (const side of SIDES) {
    suite.test("margin-" + side, "zero without a unit, and calc() with positive and negative results", (runner) => {
        const property = "margin-" + side;
        for (const [value, expected] of [["0", 0], ["calc(5% + 3px)", 13], ["calc(3px - 10%)", -17]]) {
            fixture.check(runner, "margin", property + ": 9px; " + property + ": " + value, { [side]: expected }, value, WIDE);
        }
    });

    suite.test("padding-" + side, "zero without a unit, and calc() with a negative result is limited to zero", (runner) => {
        const property = "padding-" + side;
        for (const value of ["0", "calc(5px - 10px)", "calc(5% - 30px)"]) {
            fixture.check(runner, "padding", "padding: 9px; " + property + ": " + value, { ...four(9, 9, 9, 9), [side]: 0 }, value, WIDE);
        }
    });
}

suite.test("margin-right", "lengths, percentages, negative values, auto and invalid values", (runner) => {
    const at = (value, expected, extra = "") => fixture.check(runner, "margin", "margin-right: 7px; margin-right: " + value, { right: expected }, value, extra);
    at("15px", 15);
    at("2em", 40);
    at("10%", 20, WIDE);
    at("-8px", -8);
    at("auto", 0);
    for (const value of ["5", "none", "1px 2px", "thick"]) {
        at(value, 7);
    }
});

suite.test("margin", "takes auto for any side", (runner) => {
    // Vertical automatic margins are zero and horizontal ones share the 100 pixels left of the containing block.
    for (const [value, expected] of [["auto", four(0, 50, 0, 50)], ["10px auto", four(10, 50, 10, 50)], ["10px auto 30px", four(10, 50, 30, 50)],
        ["10px 20px 30px auto", four(10, 20, 30, 80)], ["10px auto 30px 20px", four(10, 80, 30, 20)]]) {
        fixture.check(runner, "margin", "width: 100px; margin: " + value, expected, value, WIDE);
    }
});

suite.test("margin", "takes negative values for any side", (runner) => {
    for (const [value, expected] of [["-5px", four(-5, -5, -5, -5)], ["-5px -10px", four(-5, -10, -5, -10)], ["10px -20px 30px", four(10, -20, 30, -20)],
        ["10px 20px -5px -30px", four(10, 20, -5, -30)]]) {
        fixture.check(runner, "margin", "margin: " + value, expected, value, WIDE);
    }
});

for (const [property, values] of [
    ["margin", ["1px none", "5 1px", "1px 2px thick", "1px 2px 3px 4", "inherit 1px", "1px 2px 3px initial"]],
    ["padding", ["-1px", "1px -1px", "1px 2px -3px", "1px 2px 3px -4px", "auto", "1px auto", "1px none", "5 1px", "inherit 1px"]]
]) {
    suite.test(property, "one invalid component makes the whole declaration invalid", (runner) => {
        for (const value of values) {
            fixture.check(runner, property, property + ": 5px; " + property + ": " + value, four(5, 5, 5, 5), "invalid " + value);
        }
    });

    suite.test(property, "the declarations of the specification example", (runner) => {
        const longhands = property + "-top: 1em; " + property + "-right: 2em; " + property + "-bottom: 3em; " + property + "-left: 2em";
        for (const [css, expected] of [[property + ": 2em", four(40, 40, 40, 40)], [property + ": 1em 2em", four(20, 40, 20, 40)],
            [property + ": 1em 2em 3em", four(20, 40, 60, 40)], [longhands, four(20, 40, 60, 40)]]) {
            fixture.check(runner, property, css, expected, css);
        }
    });
}

for (const zero of SIDES) {
    suite.test(["margin", "border", "padding"], "the four edges enclose one another and coincide where the " + zero + " widths are zero", (runner) => {
        const width = (value) => SIDES.map((side) => (side === zero ? "0" : value + "px")).join(" ");
        const css = "margin: " + width(5) + "; border: 0 solid transparent; border-width: " + width(10) + "; padding: " + width(15) + "; background-clip: ";
        for (const [box, distance] of [["border-box", 5], ["padding-box", 15], ["content-box", 30]]) {
            const page = fixture.render(runner, css + box);
            fixture.compare(page, "margin", { ...sides(SIDES, distance), [zero]: 0 }, box + " from the margin edge");
            const child = fixture.gaps(page.box(BLUE), page.box(GREEN));
            for (const side of SIDES) {
                Expect.near(child[side], side === zero ? 0 : 30, "child in the content box " + side);
            }
        }
    });
}

const AROUND = "margin: 5px 10px 15px 20px; padding: 4px 8px 12px 16px";
const MARGINS = four(5, 10, 15, 20);
const PADDINGS = four(4, 8, 12, 16);

suite.test(["margin", "padding"], "surround the content of a replaced element", (runner) => {
    const image = new PngWriter().image(20, 20, () => [255, 255, 255]);
    const page = fixture.render(runner, "content: url(white.png); " + AROUND, "", "<r><c><a/></c></r>", { "white.png": image });
    fixture.compare(page, "margin", MARGINS, "replaced element");
    const gaps = fixture.gaps(page.box(RED), page.images()[0].visible);
    for (const side of SIDES) {
        Expect.near(gaps[side], PADDINGS[side], "padding " + side);
    }
});

suite.test(["margin", "padding"], "surround text", (runner) => {
    const page = fixture.render(runner, AROUND, "", "<r><c><a>MM</a></c></r>");
    fixture.compare(page, "margin", MARGINS, "text");
    const outer = page.box(RED);
    Expect.box(outer, { width: 48, height: 36 }, "24 by 20 pixels of text and the padding");
    Expect.near(page.find("MM").x - outer.x, 16, "start of the text");
});

for (const [name, css] of [
    ["inline blocks", "c { line-height: 0 } a { display: inline-block; vertical-align: top }"],
    ["floats", "a { float: left }"],
    ["relatively positioned boxes", "a { position: relative }"],
    ["absolutely positioned boxes", "c { width: 200px; height: 200px } a { position: absolute; top: 0; right: 0; bottom: 0; left: 0 }"
        + " b { width: auto; height: 100% }"],
    ["flex items", "c { display: flex }"],
    ["grid items", "c { display: grid }"],
    ["flow roots", "a { display: flow-root }"],
    ["flex containers", "a { display: flex }"],
    ["grid containers", "a { display: grid }"],
    ["multi-column containers", "a { column-count: 1 }"],
    ["list items", "a { display: list-item; list-style: none }"],
    ["tables", "a { display: table; border-spacing: 0 }"],
    ["inline tables", "c { line-height: 0 } a { display: inline-table; border-spacing: 0; vertical-align: top }"]
]) {
    suite.test(["margin", "padding"], "apply to " + name, (runner) => {
        const page = fixture.render(runner, AROUND, css);
        fixture.compare(page, "margin", MARGINS, name);
        fixture.compare(page, "padding", PADDINGS, name);
    });
}

suite.test(["margin", "padding"], "apply to table captions", (runner) => {
    const page = fixture.render(runner, AROUND, "t { display: table; border-spacing: 0 } a { display: table-caption } w { display: table-row }"
        + " d { display: table-cell; height: 10px; background: " + CYAN + " }", "<r><c><t><a><b/></a><w><d/></w></t></c></r>");
    const caption = page.box(RED);
    const margins = fixture.gaps(page.box(BLUE), caption);
    for (const side of ["top", "right", "left"]) {
        Expect.near(margins[side], MARGINS[side], "margin " + side);
    }
    Expect.near(page.box(CYAN).y - caption.y - caption.height, 15, "margin bottom");
    fixture.compare(page, "padding", PADDINGS, "caption");
});

function table(runner, css) {
    return fixture.render(runner, "display: table-cell", "t { display: table; border-spacing: 0 } k { display: table-column-group }"
        + " j { display: table-column } g { display: table-row-group } w { display: table-row } " + css,
        "<r><c><t><k><j/></k><g><w><a><b/></a></w></g></t></c></r>");
}

for (const [display, selector] of [["table-row-group", "g"], ["table-header-group", "g"], ["table-footer-group", "g"], ["table-row", "w"],
    ["table-column-group", "k"], ["table-column", "j"], ["table-cell", "a"]]) {
    // Only table cells, among the internal table elements, take padding.
    for (const property of display === "table-cell" ? ["margin"] : ["margin", "padding"]) {
        suite.test(property, "does not apply to " + display, (runner) => {
            const plain = table(runner, selector + " { display: " + display + " }");
            const page = table(runner, selector + " { display: " + display + "; " + property + ": 10px 15px }");
            for (const [color, name] of [[BLUE, "around the table"], [RED, "cell"], [GREEN, "content"]]) {
                const { x, y, width, height } = plain.box(color);
                Expect.box(page.box(color), { x, y, width, height }, name);
            }
        });
    }
}

for (const property of ["margin", "padding"]) {
    suite.test(property, "does not apply to ruby base containers", (runner) => {
        const at = (css) => fixture.render(runner, "", "p { display: ruby } z { display: ruby-base-container } x { display: ruby-base } y { display: ruby-text } " + css,
            "<r><c><p><z><x>ab</x></z><y>cd</y></p><b/></c></r>");
        const plain = at("");
        const page = at("z { " + property + ": 20px }");
        for (const text of ["ab", "cd"]) {
            Expect.near(page.find(text).x, plain.find(text).x, text + " x");
            Expect.near(page.find(text).y, plain.find(text).y, text + " y");
        }
        const { x, y } = plain.box(GREEN);
        Expect.box(page.box(GREEN), { x, y }, "block after the ruby");
    });
}

suite.test(["margin", "padding"], "a rounded shape of the edges does not affect layout", (runner) => {
    const page = fixture.render(runner, AROUND + "; border-radius: 15px");
    fixture.compare(page, "margin", MARGINS, "rounded");
    fixture.compare(page, "padding", PADDINGS, "rounded");
});

suite.test(["margin", "padding"], "the boxes fragment across pages", (runner) => {
    // A sliced box has its top padding on the first page and its bottom padding on the last one.
    const document = runner.render({
        xml: "<r><a><b/></a></r>",
        css: "a { display: block; margin: 0 30px; padding: 10px 20px; background: " + RED + " } b { display: block; height: 800px; background: " + GREEN + " }"
    });
    Expect.box(document.page(1).box(RED), { x: 30, y: 0, width: 340, height: 600 }, "padding box on page 1");
    Expect.box(document.page(1).box(GREEN), { x: 50, y: 10, width: 300, height: 590 }, "content box on page 1");
    Expect.box(document.page(2).box(RED), { x: 30, y: 0, width: 340, height: 220 }, "padding box on page 2");
    Expect.box(document.page(2).box(GREEN), { x: 50, y: 0, width: 300, height: 210 }, "content box on page 2");
});

suite.test(["margin", "padding"], "the boxes fragment across lines", (runner) => {
    const page = fixture.render(runner, "display: inline; margin: 0 10px; padding: 0 5px", "c { width: 100px }", "<r><c><a>MMMM MMMM</a></c></r>");
    const [first, second] = page.boxes(RED).sort((one, two) => one.y - two.y);
    Expect.box(first, { x: 110, width: 53 }, "margin and padding at the start of the first line");
    Expect.box(second, { x: 100, width: 53 }, "padding at the end of the second line");
});

function letter(runner, css) {
    // The first letter leaves 48 pixels: AA goes beside it and BBBB to the second line.
    return runner.render({
        xml: "<r><a>MAA BBBB</a></r>",
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 60px } a::first-letter { float: left; line-height: 20px;"
            + " background: " + GREEN + "; " + css + " }"
    }).page();
}

function line(runner, css) {
    return runner.render({
        xml: "<r><a>MMMM MMMM MMMM</a></r>",
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 150px } a::first-line { background: " + GREEN + "; " + css + " }"
    }).page();
}

for (const side of SIDES) {
    const horizontal = side === "left" || side === "right";

    suite.test("padding-" + side, "applies to the first letter", (runner) => {
        const plain = letter(runner, "").box(GREEN);
        const padded = letter(runner, "padding-" + side + ": 10px").box(GREEN);
        Expect.box(padded, { x: plain.x, y: plain.y, width: plain.width + (horizontal ? 10 : 0), height: plain.height + (horizontal ? 0 : 10) });
    });

    suite.test("margin-" + side, "applies to the first letter", (runner) => {
        const plain = letter(runner, "");
        const page = letter(runner, "margin-" + side + ": 10px");
        const before = plain.box(GREEN);
        const after = page.box(GREEN);
        Expect.box(after, {
            x: before.x + (side === "left" ? 10 : 0), y: before.y + (side === "top" ? 10 : 0), width: before.width, height: before.height
        });
        if (side === "right") {
            Expect.near(page.find("AA").x - plain.find("AA").x, 10, "text beside the letter");
        } else if (side === "bottom") {
            Expect.near(plain.find("BBBB").x, 100, "second line without a margin");
            Expect.near(page.find("BBBB").x, 112, "second line beside the margin");
        }
    });

    suite.test("padding-" + side, "applies to the first line", (runner) => {
        const plain = line(runner, "");
        const page = line(runner, "padding-" + side + ": 10px");
        const before = plain.box(GREEN);
        Expect.box(page.box(GREEN), {
            x: before.x, y: before.y - (side === "top" ? 10 : 0), width: before.width + (horizontal ? 10 : 0), height: before.height + (horizontal ? 0 : 10)
        });
        Expect.near(page.find("MMMM").x - plain.find("MMMM").x, side === "left" ? 10 : 0, "text");
        Expect.near(page.lines()[1].y, plain.lines()[1].y, "second line");
    });

    suite.test("margin-" + side, "applies to the first line", (runner) => {
        const plain = line(runner, "");
        // A right margin of 50 pixels leaves no room for the second word of 48.
        const page = line(runner, "margin-" + side + ": " + (side === "right" ? "50px" : "10px"));
        const before = plain.box(GREEN);
        Expect.near(before.width, 108, "two words without a margin");
        Expect.box(page.box(GREEN), {
            x: before.x + (side === "left" ? 10 : 0), y: before.y, width: side === "right" ? 48 : 108, height: before.height
        });
        Expect.near(page.lines()[1].y, plain.lines()[1].y, "vertical margins do not move the lines");
    });
}

function clipped(runner, attributes, body, points) {
    const page = runner.render({
        xml: "<r><a/></r>",
        files: { "pic.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"100\" " + attributes + ">" + body + "</svg>" },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; width: 100px; height: 100px; background: url(pic.svg) no-repeat }"
    }).page();
    for (const [x, y, color] of points) {
        Expect.color(page.seenAt(x, y), color, "at " + x + "," + y);
    }
}

suite.test("clip-path", "view-box is anchored at the origin of the coordinate system and not at the offsets of the viewBox", (runner) => {
    // The viewBox starts at 20,20, so the origin box covers 80 to 180 on the page.
    const rect = (value) => "<rect x=\"20\" y=\"20\" width=\"100\" height=\"100\" fill=\"red\" style=\"clip-path: " + value + "\"/>";
    clipped(runner, "viewBox=\"20 20 100 100\"", rect("view-box"), [[110, 110, RED], [170, 170, RED], [190, 150, WHITE], [150, 190, WHITE]]);
    clipped(runner, "viewBox=\"20 20 100 100\"", rect("inset(0 50% 0 0) view-box"), [[120, 150, RED], [140, 150, WHITE]]);
});

suite.test("clip-path", "view-box is the box of the nearest SVG viewport", (runner) => {
    clipped(runner, "viewBox=\"0 0 100 100\"", "<svg width=\"100\" height=\"100\" viewBox=\"0 0 50 50\"><rect width=\"50\" height=\"50\" fill=\"red\""
        + " style=\"clip-path: inset(0 50% 0 0) view-box\"/></svg>", [[120, 150, RED], [140, 150, RED], [160, 150, WHITE], [190, 150, WHITE]]);
});

suite.test("offset-path", "view-box is the border box of a CSS box and margin-box is not a coord-box", (runner) => {
    const at = (value) => runner.render({
        xml: "<r><p><a/></p></r>",
        css: "p { display: block; position: absolute; left: 100px; top: 100px; width: 200px; height: 200px; border: 10px solid black; padding: 10px }"
            + " a { display: block; width: 40px; height: 20px; background: red; offset-rotate: 0deg; offset-path: " + value + " }"
    }).page().box(RED);
    Expect.box(at("view-box"), { x: 80, y: 90 }, "view-box");
    Expect.box(at("margin-box"), { x: 120, y: 120 }, "margin-box");
});
