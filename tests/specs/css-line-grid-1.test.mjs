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

class Gridded {
    page(runner, css, root = "line-grid: create; ") {
        // A 7px box before the paragraph pushes its first line off the 30px grid.
        return runner.render({
            xml: "<r><s/><p>aa bb cc</p></r>",
            css: "r { line-height: 30px; " + root + "} s { display: block; height: 7px } p { display: block; margin: 0; width: 30px; line-height: 20px; " + css
                + " }"
        }).page();
    }

    offsets(page, reference) {
        return page.lines().map((line) => (((line.y - reference) % 30) + 30) % 30);
    }

    reference(runner) {
        return runner.render({ xml: "<r>aa</r>", css: "r { line-height: 30px; line-grid: create }" }).page().lines()[0].y;
    }

    snapped(runner, xml, css) {
        const sheet = "r { line-height: 30px; line-grid: create } s { display: block; height: 7px } p, q, d { display: block; margin: 0 } ";
        return runner.render({ xml, css: sheet + css }).page();
    }

    top(runner, css) {
        return this.snapped(runner, "<r><s/><p/></r>", "p { width: 100px; height: 20px; background: red } " + css).box("#ff0000").y0;
    }
}

const suite = new SpecSuite("css-line-grid-1");
const gridded = new Gridded();

suite.test(["line-grid", "line-snap"], "snap line baselines to the grid", (runner) => {
    const reference = gridded.reference(runner);
    for (const value of ["baseline", "contain"]) {
        const offsets = gridded.offsets(gridded.page(runner, "line-snap: " + value), reference);
        assert.equal(offsets.length, 3, value);
        for (const offset of offsets) {
            assert.ok(Math.min(offset, 30 - offset) < (value === "baseline" ? 0.3 : 6.5), value + " line on the grid, offset " + offset);
        }
    }
    const rows = gridded.page(runner, "line-snap: baseline").lines();
    Expect.near(rows[1].y - rows[0].y, 30, "snapped lines follow the grid pitch");
    const loose = gridded.page(runner, "line-snap: none").lines();
    Expect.near(loose[1].y - loose[0].y, 20, "none");
});

suite.test("box-snap", "snaps a block box to the grid", (runner) => {
    const top = (value) => runner.render({
        xml: "<r><s/><p/></r>",
        css: "r { line-height: 30px; line-grid: create } s { display: block; height: 7px } p { display: block; margin: 0; width: 100px; height: 20px;"
            + " background: red; box-snap: " + value + " }"
    }).page().box("#ff0000").y;
    Expect.near(top("none"), 7, "none");
    for (const value of ["block-start", "block-end", "center"]) {
        assert.ok(Math.abs(top(value) - 7) > 0.3, value + " moves the box to a grid line");
    }
});

suite.test("box-snap", "puts the first or last baseline of a block on the grid", (runner) => {
    const reference = gridded.reference(runner);
    const offsets = (value) => gridded.offsets(gridded.page(runner, "box-snap: " + value), reference);
    const first = offsets("first-baseline")[0];
    assert.ok(Math.min(first, 30 - first) < 0.3, "first baseline, offset " + first);
    const last = offsets("last-baseline")[2];
    assert.ok(Math.min(last, 30 - last) < 0.3, "last baseline, offset " + last);
});

suite.test("box-snap", "has no effect on an empty block that collapses through and is inherited", (runner) => {
    const top = (css) => runner.render({
        xml: "<r><s/><e/><p/></r>",
        css: "r { line-height: 30px; line-grid: create } s { display: block; height: 7px } e, p { display: block; margin: 0 } "
            + "p { width: 100px; height: 20px; background: red } " + css
    }).page().box("#ff0000").y;
    Expect.near(top("e { box-snap: block-start }"), 7, "empty block");
    assert.ok(Math.abs(top("r { box-snap: block-start }") - 7) > 0.3, "inherited");
});

suite.test("line-grid", "takes a new grid from the line height of the element that creates it", (runner) => {
    const page = gridded.page(runner, "line-grid: create; line-height: 24px; line-snap: baseline");
    const rows = page.lines();
    Expect.near(rows[1].y - rows[0].y, 24, "own pitch");
});

suite.test(["line-grid", "line-snap"], "keeps the grid of the parent and restarts it on each page", (runner) => {
    const reference = gridded.reference(runner);
    const matched = gridded.offsets(gridded.page(runner, "line-grid: match-parent; line-snap: baseline"), reference);
    for (const offset of matched) {
        assert.ok(Math.min(offset, 30 - offset) < 0.3, "match-parent, offset " + offset);
    }
    const paged = runner.render({
        xml: "<r><p>aa</p><q>bb</q></r>", css: "r { line-height: 30px; line-grid: create; line-snap: baseline } p, q { display: block; line-height: 20px } "
            + "p { padding-bottom: 7px } q { break-before: page }"
    });
    Expect.near(paged.page(2).lines()[0].y, reference, "second page", 0.3);
});

suite.test("line-snap", "shifts line boxes down to the next grid line, or not at all", (runner) => {
    // Grid baselines: half-leading plus ascent, every 30px.
    const first = (xml, css) => gridded.snapped(runner, xml, css).find("aa").y;
    Expect.near(first("<r><p>aa</p></r>", "p { line-snap: baseline; line-height: 20px }"), 22.76, "5px down", 0.1);
    Expect.near(first("<r><p>aa</p></r>", "p { line-snap: baseline }"), 22.76, "already there", 0.1);
    Expect.near(first("<r><s/><p>aa</p></r>", "p { line-snap: baseline; line-height: 20px }"), 52.76, "never up to the line above", 0.1);
    Expect.near(first("<r><p>aa</p></r>", "p { line-height: 20px }"), 17.76, "initial none", 0.1);
    Expect.near(first("<r><p>aa</p></r>", "p { line-height: 20px; line-snap: grid }"), 17.76, "invalid", 0.1);
    Expect.near(first("<r><p>aa</p></r>", "r { line-snap: baseline } p { line-height: 20px }"), 22.76, "inherited", 0.1);
});

suite.test("line-snap", "lays out what follows from the shifted position", (runner) => {
    const page = gridded.snapped(runner, "<r><s/><p>aa</p><q>bb</q></r>", "p, q { line-height: 20px } p { line-snap: baseline }");
    Expect.near(page.find("bb").y - page.find("aa").y, 20, "the next line stacks under it", 0.1);
});

suite.test("line-snap", "centers the central baseline of contained lines between text edges", (runner) => {
    const page = gridded.snapped(runner, "<r><p>aa</p></r>", "p { font-size: 40px; line-height: 50px; line-snap: contain }");
    // Central baseline of the 40px text, halfway between ascent and descent.
    const central = page.find("aa").y - 15.52;
    Expect.near(central / 30, Math.round(central / 30), "middle of two grid rows", 0.02);
});

suite.test("line-grid", "is used by descendants of the box that creates it", (runner) => {
    const pitch = (css) => {
        const rows = gridded.snapped(runner, "<r><d><p>aa bb</p></d></r>", "p { width: 30px; line-height: 20px; line-snap: baseline } " + css).lines();
        return rows[1].y - rows[0].y;
    };
    Expect.near(pitch("d { line-grid: create; line-height: 24px }"), 24, "grid of the parent box");
    Expect.near(pitch("d { line-grid: match-parent; line-height: 24px }"), 30, "match-parent");
    Expect.near(pitch("d { line-height: 24px }"), 30, "initial is match-parent");
    Expect.near(pitch("d { line-grid: new; line-height: 24px }"), 30, "invalid");
});

suite.test("line-snap", "applies only to the line boxes the element contains directly", (runner) => {
    const page = gridded.snapped(runner, "<r><s/><d><p>aa</p></d></r>", "d { line-snap: baseline } p { line-snap: none; line-height: 20px }");
    Expect.near(page.find("aa").y, 24.76, "the child does not snap", 0.1);
});

suite.test("line-snap", "keeps a line with mixed fonts on the grid line it would otherwise miss", (runner) => {
    const page = gridded.snapped(runner, "<r><p>aa <a>bb</a></p></r>", "p { line-snap: baseline } a { font-family: serif }");
    Expect.near(page.find("aa").y, 22.76, "first row", 0.1);
});

suite.test("line-grid", "places the lines of a new grid from the box that creates it", (runner) => {
    const page = gridded.snapped(runner, "<r><s/><d><p>aa</p></d></r>", "d { line-grid: create } p { line-snap: baseline; line-height: 20px }");
    Expect.near(page.find("aa").y, 29.76, "from the content edge of the box", 0.1);
});

suite.test("line-grid", "takes its lines from its own font, not from the contents", (runner) => {
    const page = gridded.snapped(runner, "<r><s/><p>aa bb</p></r>", "p { width: 50px; line-snap: baseline; font-size: 40px; line-height: 20px }");
    for (const line of page.lines()) {
        Expect.near((line.y - 22.76) / 30, Math.round((line.y - 22.76) / 30), "on the grid of the root", 0.01);
    }
});

suite.test("line-snap", "aligns lines between columns", (runner) => {
    const page = gridded.snapped(runner, "<r><d><p>aa</p><p>bb</p><p>cc</p><p>dd</p></d></r>",
        "d { column-count: 2; column-fill: auto; height: 60px } p { line-snap: baseline; line-height: 20px; margin-bottom: 7px }");
    for (const text of ["aa", "bb", "cc", "dd"]) {
        const y = page.find(text).y;
        Expect.near((y - 22.76) / 30, Math.round((y - 22.76) / 30), text, 0.01);
    }
    assert.ok(page.find("cc").x > page.find("aa").x, "second column");
});

suite.test("box-snap", "snaps the edges of rows and row groups except at the ends of the table", (runner) => {
    const rows = (css, xml = "<r><s/><t><a><c/></a><b><d/></b></t></r>") => {
        const page = gridded.snapped(runner, xml,
            "t { display: table } a, b { display: table-row } g { display: table-row-group } "
            + "c, d { display: table-cell; padding: 0; width: 50px; height: 20px } c { background: red } d { background: blue } " + css);
        return [page.box("#ff0000"), page.box("#0000ff")];
    };
    Expect.near(rows("a { box-snap: block-end }")[1].y0, 28.62, "after edge of the first row", 0.1);
    Expect.near(rows("b { box-snap: block-end }")[1].y1, 47, "end of the table", 0.1);
    const grouped = rows("g { box-snap: block-start }", "<r><s/><t><a><c/></a><g><b><d/></b></g></t></r>");
    Expect.near(grouped[1].y0, 31.38, "row group", 0.1);
});

suite.test("box-snap", "snaps each edge to the matching text baseline by adding margin", (runner) => {
    const top = (value) => gridded.top(runner, "p { box-snap: " + value + " }");
    Expect.near(top("block-start"), 31.38, "next text-over", 0.1);
    Expect.near(top("block-end"), 8.62, "next text-under", 0.1);
    const middle = top("center") + 10;
    assert.ok(middle >= 17, "only adds space");
    Expect.near(middle / 15, Math.round(middle / 15), "centered between a text-over and a text-under", 0.01);
    Expect.near(top("auto"), 7, "invalid value");
});

suite.test("box-snap", "moves what follows with the snapped box", (runner) => {
    const page = gridded.snapped(runner, "<r><s/><p/><q/></r>", "p { width: 100px; height: 20px; background: red; box-snap: block-start } "
        + "q { width: 100px; height: 10px; background: blue }");
    Expect.near(page.box("#0000ff").y0, 51.38, "next box", 0.1);
});

suite.test("box-snap", "does not apply to inline boxes or table cells", (runner) => {
    const page = gridded.snapped(runner, "<r><s/><p><a>aa</a></p></r>", "p { line-height: 20px } a { box-snap: block-start }");
    Expect.near(page.find("aa").y, 24.76, "inline box", 0.1);
    const table = gridded.snapped(runner, "<r><s/><t><row><c/></row></t></r>",
        "t { display: table } row { display: table-row } c { display: table-cell; padding: 0; width: 50px; height: 20px; background: red; "
        + "box-snap: block-start }");
    Expect.near(table.box("#ff0000").y0, 7, "table cell", 0.1);
});

suite.test("box-snap", "snaps table rows inside the table only", (runner) => {
    const rows = (css) => {
        const page = gridded.snapped(runner, "<r><s/><t><a><c/></a><b><d/></b></t></r>",
            "t { display: table } a, b { display: table-row } c, d { display: table-cell; padding: 0; width: 50px; height: 20px } "
            + "c { background: red } d { background: blue } " + css);
        return [page.box("#ff0000"), page.box("#0000ff")];
    };
    const inner = rows("b { box-snap: block-start }");
    Expect.near(inner[1].y0, 31.38, "second row", 0.1);
    Expect.near(inner[0].y1, 31.38, "the preceding row grows", 0.1);
    Expect.near(rows("a { box-snap: block-start }")[0].y0, 7, "start of the table", 0.1);
});
