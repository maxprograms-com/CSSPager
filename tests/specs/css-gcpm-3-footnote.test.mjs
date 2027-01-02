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

class Area {
    page(runner, area, xml = "<r><p>a<f>note</f></p></r>") {
        return runner.render({
            xml, css: "p { display: block } f { float: footnote } @page { @footnote { background: red; " + area + " } }"
        }).page();
    }
}

const suite = new SpecSuite("css-gcpm-3-footnote");
const area = new Area();

suite.test("@footnote", "styles the footnote area at the foot of the page", (runner) => {
    const box = area.page(runner, "").box("#ff0000");
    Expect.near(box.x, 0, "x");
    Expect.near(box.width, 400, "width");
    Expect.near(box.y + box.height, 600, "bottom");
    const padded = area.page(runner, "padding-top: 10px").box("#ff0000");
    Expect.near(padded.height, box.height + 10, "padding");
    Expect.near(padded.y, box.y - 10, "the area grows upwards");
    const spaced = area.page(runner, "margin-left: 40px").box("#ff0000");
    Expect.near(spaced.x, 40, "margin");
});

suite.test("@footnote", "has no box without footnotes", (runner) => {
    assert.equal(area.page(runner, "padding-top: 10px", "<r><p>a</p></r>").fills("#ff0000").length, 0);
});

suite.test("@footnote", "has no separator without footnotes", (runner) => {
    const rule = "border-top: 2px solid #0000ff";
    const painted = (page) => page.fills("#0000ff").length + page.strokes("#0000ff").length;
    assert.ok(painted(area.page(runner, rule)) > 0, "drawn with footnotes");
    assert.equal(painted(area.page(runner, rule, "<r><p>a</p></r>")), 0, "absent without them");
});
