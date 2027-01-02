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
import { Color } from "./Rendered.mjs";

const MARGIN = 10;
const ROWS = 50;

export class GapProbe {
    render(runner, css, content) {
        // The container starts at 10,10 so that a rule can be seen outside of it; every position is counted from there.
        return runner.render({
            xml: "<r><g>" + content + "</g></r>",
            css: "r { padding: " + MARGIN + "px } g > * { display: block } " + css
        }).page();
    }

    items(content) {
        return typeof content === "number" ? "<a/>".repeat(content) : content;
    }

    grid(runner, columns, rows, css, content = columns * rows, extra = "") {
        // Tracks of 80px with gaps of 20px: the middles of the gaps are at 90, 190 and 290.
        return this.render(runner, "g { display: grid; width: " + (columns * 100 - 20) + "px; grid-template: repeat(" + rows
            + ", 80px) / repeat(" + columns + ", 80px); gap: 20px; " + css + " } " + extra, this.items(content));
    }

    flex(runner, widths, css, extra = "") {
        // Items of 60px of height in lines 20px apart.
        return this.render(runner, "g { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 20px; " + css + " } "
            + widths.map((width, i) => "i" + i + " { flex: none; width: " + width + "px; height: 60px }").join(" ") + " " + extra,
        widths.map((width, i) => "<i" + i + "/>").join(""));
    }

    runs(limit, color, sample) {
        const found = [];
        let start;
        for (let at = 0; at <= limit; at++) {
            const painted = at < limit && Color.same(sample(at + 0.5), color);
            if (painted && start === undefined) {
                start = at;
            } else if (!painted && start !== undefined) {
                found.push([start - MARGIN, at - MARGIN]);
                start = undefined;
            }
        }
        return found;
    }

    down(page, x, color) {
        return this.runs(page.height, color, (at) => page.colorAt(x + MARGIN, at));
    }

    across(page, y, color) {
        return this.runs(page.width, color, (at) => page.colorAt(at, y + MARGIN));
    }

    at(page, x, y) {
        return page.colorAt(x + MARGIN, y + MARGIN);
    }

    expect(found, wanted, message) {
        const same = found.length === wanted.length
            && found.every((run, i) => Math.abs(run[0] - wanted[i][0]) <= 1 && Math.abs(run[1] - wanted[i][1]) <= 1);
        assert.ok(same, message + ": expected " + JSON.stringify(wanted) + ", got " + JSON.stringify(found));
    }

    pages(list, draw) {
        const result = [];
        for (let first = 0; first < list.length; first += ROWS) {
            result.push(...draw(list.slice(first, first + ROWS)));
        }
        return result;
    }

    swatches(runner, declarations) {
        // One grid of 10px of height for each declaration, with a gap from 20 to 40 and a red rule of 4px unless it says otherwise.
        return this.pages(declarations, (part) => {
            const page = runner.render({
                xml: "<r>" + part.map((unused, i) => "<g" + i + "><a/><a/></g" + i + ">").join("") + "</r>",
                css: "a { display: block } " + part.map((declaration, i) => "g" + i + " { display: grid; width: 60px; height: 10px;"
                    + " grid-template: 10px / 20px 20px; column-gap: 20px; column-rule: 4px solid red; " + declaration + " }").join("\n")
            }).page();
            return part.map((unused, i) => (x, y = 5) => page.colorAt(x, i * 10 + y));
        });
    }

    supports(runner, conditions) {
        return this.pages(conditions, (part) => {
            const page = runner.render({
                xml: "<r>" + part.map((unused, i) => "<s" + i + "/>").join("") + "</r>",
                css: part.map((condition, i) => "s" + i + " { display: block; width: 20px; height: 10px; background: #ff0000 }\n"
                    + "@supports (" + condition + ") { s" + i + " { background: #008000 } }").join("\n")
            }).page();
            return part.map((unused, i) => Color.same(page.colorAt(10, i * 10 + 5), "#008000"));
        });
    }
}
