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

export class Matcher {
    matched(runner, xml, selector, extra = "") {
        // Each element of interest starts with its own letter or digit, so a "+" before it names a match.
        const page = runner.render({ xml, css: extra + " * { display: block } " + selector + "::before { content: \"+\" }" }).page();
        return (page.text().match(/\+\s*\w/g) ?? []).map((found) => found.slice(-1)).join("");
    }

    check(runner, xml, cases, extra) {
        for (const [selector, expected] of cases) {
            assert.equal(this.matched(runner, xml, selector, extra), expected, selector);
        }
    }

    never(runner, selector) {
        // A valid selector that matches nothing leaves its list styling the other selector.
        const page = runner.render({
            xml: "<r><a id=\"a\">1</a><b>2</b></r>", css: "* { display: block } " + selector + ", b { color: red } " + selector + " { color: blue }"
        }).page();
        assert.deepEqual(page.glyphs("#0000ff").map((glyph) => glyph.text), [], selector + " matches nothing");
        assert.deepEqual(page.glyphs("#ff0000").map((glyph) => glyph.text), ["2"], selector + " is a valid selector");
    }
}
