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
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const GREEN = "#00ff00";
const BLUE = "#0000ff";

class Fragmentation {
    render(runner, css, content) {
        // Pages of 100px hold five 20px lines, which makes every break position predictable.
        return runner.render({
            xml: "<r>" + content + "</r>",
            css: "@page { size: 400px 100px; margin: 0 } a, b, d, g { display: block } " + css
        });
    }

    lines(element, prefix, count) {
        return Array.from({ length: count }, (unused, i) => "<" + element + ">" + prefix + (i + 1) + "</" + element + ">").join("");
    }

    broken(prefix, count) {
        return Array.from({ length: count }, (unused, i) => prefix + (i + 1)).join("&#10;");
    }

    pages(document) {
        return document.pages.map((page) => page.strings());
    }
}

const suite = new SpecSuite("css-break-4");
const fixture = new Fragmentation();

for (const property of ["break-before", "break-after"]) {
    const content = property === "break-before" ? "<a>one</a><b>two</b>" : "<b>one</b><a>two</a>";
    const element = "b";

    suite.test(property, "page, always and all force a page break", (runner) => {
        for (const value of ["page", "always", "all"]) {
            const document = fixture.render(runner, element + " { " + property + ": " + value + " }", content);
            assert.deepEqual(fixture.pages(document), [["one"], ["two"]], value);
        }
    });

    suite.test(property, "auto, avoid values and non-page forced breaks leave one page", (runner) => {
        for (const value of ["auto", "avoid", "avoid-page", "avoid-column", "avoid-region", "column", "region"]) {
            const document = fixture.render(runner, element + " { " + property + ": " + value + " }", content);
            assert.deepEqual(fixture.pages(document), [["one", "two"]], value);
        }
    });

    suite.test(property, "left, right, recto and verso break to that kind of page, adding a blank page when needed", (runner) => {
        // The first page of a left-to-right document is a right page.
        for (const [value, count] of [["left", 2], ["verso", 2], ["right", 3], ["recto", 3]]) {
            const document = fixture.render(runner, element + " { " + property + ": " + value + " }", content);
            assert.equal(document.count, count, value);
            assert.deepEqual(document.page(count).strings(), ["two"], value + " target page");
        }
    });

    suite.test(property, "an invalid value is ignored and the property is not inherited", (runner) => {
        const document = fixture.render(runner, element + " { " + property + ": page; " + property + ": sheet }", content);
        assert.equal(document.count, 2, "invalid keeps page");
        const nested = fixture.render(runner, "g { " + property + ": page }", "<g>" + content + "</g>");
        assert.equal(nested.count, 1, "not inherited by children");
    });
}

suite.test("break-before", "no blank page and no empty first page is made at the start of the document", (runner) => {
    const document = fixture.render(runner, "a { break-before: page }", "<a>one</a>");
    assert.deepEqual(fixture.pages(document), [["one"]]);
});

suite.test("break-before", "avoid moves the previous box along to the next page", (runner) => {
    const content = fixture.lines("a", "a", 4) + "<b>keep</b><d>b1&#10;b2</d>";
    const document = fixture.render(runner, "d { white-space: pre; break-before: avoid }", content);
    assert.deepEqual(fixture.pages(document), [["a1", "a2", "a3", "a4"], ["keep", "b1", "b2"]]);
});

suite.test("break-after", "avoid keeps a box with the one that follows it", (runner) => {
    const content = fixture.lines("a", "a", 4) + "<b>keep</b><d>b1&#10;b2</d>";
    const document = fixture.render(runner, "d { white-space: pre } b { break-after: avoid-page }", content);
    assert.deepEqual(fixture.pages(document), [["a1", "a2", "a3", "a4"], ["keep", "b1", "b2"]]);
    const plain = fixture.render(runner, "d { white-space: pre; orphans: 1; widows: 1 }", content);
    assert.deepEqual(fixture.pages(plain), [["a1", "a2", "a3", "a4", "keep"], ["b1", "b2"]], "without avoid");
});

suite.test("break-before", "a forced break wins over an avoid on the other side of it", (runner) => {
    const document = fixture.render(runner, "a { break-after: avoid } b { break-before: page }", "<a>one</a><b>two</b>");
    assert.equal(document.count, 2);
});

suite.test("break-inside", "avoid and avoid-page move a box that fits on a page to the next one", (runner) => {
    const content = fixture.lines("a", "a", 3) + "<g>" + fixture.lines("b", "b", 3) + "</g>";
    for (const value of ["avoid", "avoid-page"]) {
        const document = fixture.render(runner, "g { break-inside: " + value + " }", content);
        assert.deepEqual(fixture.pages(document), [["a1", "a2", "a3"], ["b1", "b2", "b3"]], value);
    }
    for (const value of ["auto", "avoid-column", "avoid-region", "avoid; break-inside: never"]) {
        const document = fixture.render(runner, "g { break-inside: " + value + " }", content);
        const expected = value.startsWith("avoid;") ? [["a1", "a2", "a3"], ["b1", "b2", "b3"]] : [["a1", "a2", "a3", "b1", "b2"], ["b3"]];
        assert.deepEqual(fixture.pages(document), expected, value);
    }
});

suite.test("break-inside", "a box taller than a page still breaks", (runner) => {
    const document = fixture.render(runner, "g { break-inside: avoid }", "<g>" + fixture.lines("b", "b", 7) + "</g>");
    assert.equal(document.count, 2);
    assert.equal(document.strings().length, 7);
});

suite.test("orphans", "lines a block must leave before a break", (runner) => {
    const content = fixture.lines("a", "a", 4) + "<d>" + fixture.broken("b", 4) + "</d>";
    const at = (value) => fixture.pages(fixture.render(runner, "d { white-space: pre; widows: 1; " + value + " }", content))[0];
    assert.deepEqual(at("orphans: 1"), ["a1", "a2", "a3", "a4", "b1"], "one");
    assert.deepEqual(at(""), ["a1", "a2", "a3", "a4"], "initial two");
    assert.deepEqual(at("orphans: 3"), ["a1", "a2", "a3", "a4"], "three");
    for (const value of ["0", "-1", "1.5", "none"]) {
        assert.deepEqual(at("orphans: 1; orphans: " + value), ["a1", "a2", "a3", "a4", "b1"], "invalid " + value);
    }
    const inherited = fixture.render(runner, "d { white-space: pre; widows: 1 } r { orphans: 1 }", content);
    assert.deepEqual(fixture.pages(inherited)[0], ["a1", "a2", "a3", "a4", "b1"], "inherited");
});

suite.test("widows", "lines a block must carry past a break", (runner) => {
    const content = fixture.lines("a", "a", 2) + "<d>" + fixture.broken("b", 4) + "</d>";
    const second = (value) => fixture.pages(fixture.render(runner, "d { white-space: pre; orphans: 1; " + value + " }", content))[1];
    assert.deepEqual(second("widows: 1"), ["b4"], "one");
    assert.deepEqual(second(""), ["b3", "b4"], "initial two");
    assert.deepEqual(second("widows: 3"), ["b2", "b3", "b4"], "three");
    for (const value of ["0", "-1", "1.5"]) {
        assert.deepEqual(second("widows: 3; widows: " + value), ["b2", "b3", "b4"], "invalid " + value);
    }
    const inherited = fixture.render(runner, "d { white-space: pre; orphans: 1 } r { widows: 3 }", content);
    assert.deepEqual(fixture.pages(inherited)[1], ["b2", "b3", "b4"], "inherited");
});

suite.test(["break-before", "break-after"], "a break on the first or last child is propagated to its container", (runner) => {
    // §3.1.1: the value takes effect outside the container, so no empty fragment of it stays behind.
    const first = fixture.render(runner, "g { background: " + RED + " } b { break-before: page }", "<a>one</a><g><b>two</b></g>");
    assert.equal(first.page(1).boxes(RED).length, 0, "container starts on the second page");
    assert.equal(first.page(2).boxes(RED).length, 1);
    const last = fixture.render(runner, "g { background: " + RED + " } b { break-after: page }", "<g><b>one</b></g><a>two</a>");
    assert.equal(last.page(1).boxes(RED).length, 1);
    assert.equal(last.page(2).boxes(RED).length, 0, "container ends on the first page");
});

suite.test(["break-before", "break-after"], "combined left and right values take the one of the later element", (runner) => {
    const left = fixture.render(runner, "a { break-after: right } b { break-before: left }", "<a>one</a><b>two</b>");
    assert.equal(left.count, 2, "left wins");
    const right = fixture.render(runner, "a { break-after: left } b { break-before: right }", "<a>one</a><b>two</b>");
    assert.equal(right.count, 3, "right wins");
});

suite.test(["break-before", "break-after"], "apply to table rows and flex items but not to inline boxes", (runner) => {
    const rows = fixture.render(runner, "t { display: table } g, h { display: table-row } d { display: table-cell } h { break-before: page }",
        "<t><g><d>one</d></g><h><d>two</d></h></t>");
    assert.deepEqual(fixture.pages(rows), [["one"], ["two"]], "table row");
    const items = fixture.render(runner, "g { display: flex; flex-direction: column } b { break-before: page }", "<g><a>one</a><b>two</b></g>");
    assert.deepEqual(fixture.pages(items), [["one"], ["two"]], "flex item");
    const inline = fixture.render(runner, "s { break-before: page }", "<a>one <s>two</s></a>");
    assert.equal(inline.count, 1, "inline box");
});

suite.test(["break-before", "break-after"], "column breaks within columns and page breaks through them", (runner) => {
    const css = "g { display: block; column-count: 2; column-gap: 0; column-fill: auto } ";
    const content = "<g><a>one</a><b>two</b></g>";
    const plain = fixture.render(runner, css, content);
    Expect.near(plain.page(1).find("two").x, 0, "no break");
    for (const value of ["column", "all"]) {
        const document = fixture.render(runner, css + "b { break-before: " + value + " }", content);
        if (value === "column") {
            assert.equal(document.count, 1, value);
            Expect.near(document.page(1).find("two").x, 200, value);
        } else {
            assert.equal(document.count, 2, value);
        }
    }
    const after = fixture.render(runner, css + "a { break-after: column }", content);
    Expect.near(after.page(1).find("two").x, 200, "break-after");
    const paged = fixture.render(runner, css + "b { break-before: page }", content);
    assert.deepEqual(fixture.pages(paged), [["one"], ["two"]], "page inside columns");
});

suite.test("break-inside", "does not hold back a forced break inside the box", (runner) => {
    const document = fixture.render(runner, "g { break-inside: avoid } b { break-before: page }", "<g><a>one</a><b>two</b></g>");
    assert.deepEqual(fixture.pages(document), [["one"], ["two"]]);
});

suite.test(["orphans", "widows"], "a block with fewer lines than asked for is kept together", (runner) => {
    const content = fixture.lines("a", "a", 4) + "<d>" + fixture.broken("b", 2) + "</d>";
    for (const value of ["orphans: 3; widows: 1", "orphans: 1; widows: 3"]) {
        const document = fixture.render(runner, "d { white-space: pre; " + value + " }", content);
        assert.deepEqual(fixture.pages(document), [["a1", "a2", "a3", "a4"], ["b1", "b2"]], value);
    }
});

suite.test("margin-break", "auto, keep and discard at unforced and forced breaks", (runner) => {
    const unforced = fixture.lines("a", "a", 4) + "<b>x</b>";
    const forced = "<a>one</a><b>x</b>";
    const top = (value, content, extra) => {
        const document = fixture.render(runner, "b { background: " + RED + "; margin-top: 30px; margin-break: " + value + " } " + extra, content);
        return document.page(2).box(RED).y;
    };
    // §5.2: at an unforced break the margins adjoining it are truncated unless kept.
    Expect.near(top("auto", unforced, ""), 0, "auto unforced");
    Expect.near(top("discard", unforced, ""), 0, "discard unforced");
    Expect.near(top("keep", unforced, ""), 30, "keep unforced");
    Expect.near(top("auto", forced, "b { break-before: page }"), 30, "auto after a forced break");
    Expect.near(top("discard", forced, "b { break-before: page }"), 0, "discard forced");
    Expect.near(top("keep", forced, "b { break-before: page }"), 30, "keep forced");
    Expect.near(top("keep; margin-break: cut", unforced, ""), 30, "invalid value");
    // §5.2: discard also truncates at the start of the fragmentation context.
    const start = (value) => fixture.render(runner, "b { background: " + RED + "; margin-top: 30px; margin-break: " + value + " }", "<b>x</b>")
        .page(1).box(RED).y;
    Expect.near(start("discard"), 0, "discard at the start");
    Expect.near(start("auto"), 30, "auto at the start");
});

suite.test(["break-before", "break-after", "break-inside"], "the page-break properties are aliases", (runner) => {
    const content = "<a>one</a><b>two</b>";
    for (const [css, count] of [["b { page-break-before: always }", 2], ["a { page-break-after: always }", 2], ["b { page-break-before: right }", 3],
        ["a { page-break-after: left }", 2], ["b { page-break-before: auto }", 1], ["b { page-break-before: page }", 1],
        ["b { break-before: page; page-break-before: auto }", 1]]) {
        assert.equal(fixture.render(runner, css, content).count, count, css);
    }
    const grouped = fixture.lines("a", "a", 3) + "<g>" + fixture.lines("b", "b", 3) + "</g>";
    const document = fixture.render(runner, "g { page-break-inside: avoid }", grouped);
    assert.deepEqual(fixture.pages(document), [["a1", "a2", "a3"], ["b1", "b2", "b3"]], "page-break-inside");
});

suite.test(["break-before", "break-after"], "every forced break value on a break point is honored", (runner) => {
    for (const css of ["a { break-after: page } b { break-before: right }", "a { break-after: right } b { break-before: page }"]) {
        assert.equal(fixture.render(runner, css, "<a>one</a><b>two</b>").count, 3, css);
    }
});

suite.test("break-inside", "forbids breaks between the lines of its descendants too", (runner) => {
    const content = fixture.lines("a", "a", 3) + "<g><d>b1&#10;b2&#10;b3</d></g>";
    const document = fixture.render(runner, "g { break-inside: avoid } d { white-space: pre; orphans: 1; widows: 1 }", content);
    assert.deepEqual(fixture.pages(document), [["a1", "a2", "a3"], ["b1", "b2", "b3"]]);
});

suite.test(["break-before", "break-after", "break-inside", "orphans", "widows"],
    "the rules are dropped when they leave no break point", (runner) => {
        const chained = fixture.render(runner, "a { break-after: avoid }", fixture.lines("a", "a", 8));
        assert.equal(chained.count, 2, "avoid everywhere");
        assert.equal(chained.strings().length, 8, "no line is lost");
        const lines = fixture.render(runner, "d { white-space: pre; orphans: 10; widows: 10 }", "<d>" + fixture.broken("b", 7) + "</d>");
        assert.equal(lines.count, 2, "orphans and widows larger than the page");
        assert.equal(lines.strings().length, 7, "all lines");
    });

suite.test(["orphans", "widows"], "the example of section 4.5 with four lines left on the page", (runner) => {
    const render = (count) => fixture.pages(fixture.render(runner, "d { white-space: pre; orphans: 4; widows: 2 }",
        "<a>a1</a><d>" + fixture.broken("b", count) + "</d>"));
    assert.deepEqual(render(4), [["a1", "b1", "b2", "b3", "b4"]], "fits");
    assert.deepEqual(render(5), [["a1"], ["b1", "b2", "b3", "b4", "b5"]], "moves");
    assert.deepEqual(render(6), [["a1", "b1", "b2", "b3", "b4"], ["b5", "b6"]], "splits");
});

suite.test(["break-before", "break-inside"], "replaced content is not split", (runner) => {
    const image = (height) => ({ "tall.png": new PngWriter().image(20, height, () => [255, 0, 0]) });
    const render = (height, content) => runner.render({
        xml: "<r>" + content + "<d/></r>", files: image(height),
        css: "@page { size: 400px 100px; margin: 0 } a, b, d { display: block } d { content: url(tall.png) }"
    });
    const moved = render(40, fixture.lines("a", "a", 4));
    assert.equal(moved.page(1).images().length, 0, "not split");
    assert.equal(moved.page(2).images().length, 1, "on the next page");
    const tall = render(150, "<a>one</a>");
    assert.deepEqual(tall.page(1).strings(), ["one"], "progress on the first page");
    assert.ok(tall.pages.some((page) => page.images().length === 1), "an image taller than a page is kept");
});

suite.test("break-inside", "the gap below the content of a taller block is a break point and counts toward its height", (runner) => {
    const content = fixture.lines("a", "a", 3) + "<g><b>one</b></g>";
    const document = fixture.render(runner, "g { height: 150px; background: " + RED + " }", content);
    assert.equal(document.count, 3, "pages");
    Expect.near(document.page(1).box(RED).height, 40, "first");
    Expect.near(document.page(2).box(RED).height, 100, "second");
    Expect.near(document.page(3).box(RED).height, 10, "third");
});

suite.test("break-before", "a box of zero size stays on the earlier page", (runner) => {
    const content = fixture.lines("a", "a", 5) + "<g/>" + "<b>next</b>";
    const document = fixture.render(runner, "g { position: relative; height: 0 } g::after { content: \"\"; position: absolute; "
        + "top: -10px; left: 300px; width: 10px; height: 10px; background: " + RED + " }", content);
    assert.equal(document.page(1).boxes(RED).length, 1);
});

suite.test("margin-break", "margins before an unforced break are truncated to the page, and two keywords are invalid", (runner) => {
    const content = fixture.lines("a", "a", 3) + "<b>x</b><d>y</d>";
    const document = fixture.render(runner, "b { margin-bottom: 60px } d { background: " + RED + " }", content);
    Expect.near(document.page(2).box(RED).y, 0, "after the break");
    const invalid = fixture.render(runner, "b { background: " + RED + "; margin-top: 30px; margin-break: keep discard }",
        fixture.lines("a", "a", 4) + "<b>x</b>");
    Expect.near(invalid.page(2).box(RED).y, 0, "invalid");
});

suite.test(["break-before", "box-decoration-break"], "a continuation takes the size of its own page", (runner) => {
    const content = "<g>" + fixture.lines("b", "b", 7) + "</g>";
    const document = fixture.render(runner, "@page :first { size: 300px 100px } g { background: " + RED + " }", content);
    Expect.near(document.page(1).box(RED).width, 300, "first page");
    Expect.near(document.page(2).box(RED).width, 400, "second page");
});

suite.test("box-decoration-break", "slice applies radius and backgrounds to the unbroken box and clone to each fragment", (runner) => {
    const content = "<g>" + fixture.lines("b", "b", 7) + "</g>";
    const render = (mode, extra) => runner.render({
        xml: "<r>" + content + "</r>",
        files: { "dot.png": new PngWriter().image(10, 10, () => [0, 0, 255]) },
        css: "@page { size: 400px 100px; margin: 0 } b, g { display: block } g { box-decoration-break: " + mode + "; " + extra + " }"
    });
    const round = "border-radius: 20px; background: " + RED;
    const sliced = render("slice", round);
    Expect.color(sliced.page(1).colorAt(2, 97), RED, "no corner at the end of the first fragment");
    Expect.color(sliced.page(2).colorAt(2, 2), RED, "no corner at the start of the second");
    const cloned = render("clone", round);
    Expect.color(cloned.page(1).colorAt(2, 97), "#ffffff", "cloned bottom corner");
    Expect.color(cloned.page(2).colorAt(2, 2), "#ffffff", "cloned top corner");
    const image = "background: url(dot.png) no-repeat right bottom";
    Expect.color(render("slice", image).page(1).colorAt(395, 95), "#ffffff", "once in the composite box");
    Expect.color(render("slice", image).page(2).colorAt(395, 35), BLUE, "at its end");
    Expect.color(render("clone", image).page(1).colorAt(395, 95), BLUE, "once in the first fragment");
    Expect.color(render("clone", image).page(2).colorAt(395, 35), BLUE, "once in the second");
    const margin = render("clone", "margin-top: 15px; background: " + RED);
    Expect.near(margin.page(2).box(RED).y, 0, "cloned margin is truncated on a block");
});

suite.test("box-decoration-break", "the broken edges of an inline follow the direction of its parent", (runner) => {
    const page = runner.render({
        xml: "<r><s>aaaa bbbb</s></r>",
        css: "r { width: 100px; direction: rtl } s { padding: 0 10px; background: " + RED + " }"
    }).page();
    const boxes = page.boxes(RED);
    Expect.near(boxes[0].width, 58, "first line has its right padding only");
    Expect.near(boxes[0].x, 42, "first line position");
    Expect.near(boxes[1].width, 58, "second line has its left padding only");
    Expect.near(boxes[1].x, 42, "second line position");
});

suite.test("box-decoration-break", "an inline split by a block is sliced", (runner) => {
    const page = runner.render({
        xml: "<r><s>one<d>two</d>three</s></r>",
        css: "d { display: block } s { border-left: 5px solid " + BLUE + "; border-right: 5px solid " + BLUE + " }"
    }).page();
    Expect.near(page.find("one").x, 5, "start edge");
    Expect.near(page.find("three").x, 0, "no border at the split");
});

suite.test("box-decoration-break", "sliced fragments of an inline share one background", (runner) => {
    const page = runner.render({
        xml: "<r><s>aaaa bbbb</s></r>",
        css: "r { width: 100px } s { color: transparent; background: linear-gradient(to right, #ff0000, #0000ff) }"
    }).page();
    const first = page.colorAt(24, 10)[0];
    const second = page.colorAt(24, 30)[0];
    assert.ok(Math.abs(first - 0.75) < 0.06, "first line: " + first);
    assert.ok(Math.abs(second - 0.25) < 0.06, "second line: " + second);
});

suite.test("box-decoration-break", "slice cuts the box and clone wraps every fragment", (runner) => {
    const content = "<g>" + fixture.lines("b", "b", 7) + "</g>";
    const css = "g { border: 5px solid " + BLUE + "; padding: 0; background: " + RED + "; box-decoration-break: ";
    const slice = fixture.render(runner, css + "slice }", content);
    // 5px of top border and four lines on the first page, three lines and the bottom border on the second.
    assert.deepEqual(fixture.pages(slice)[0], ["b1", "b2", "b3", "b4"], "slice first page");
    Expect.near(slice.page(1).find("b1").x, 5, "border start");
    Expect.near(slice.page(2).box(RED).y, 0, "no top border on the continuation");
    Expect.near(slice.page(2).box(RED).height, 65, "three lines and the bottom border");
    // §5.3: the content box of a broken box extends to fill the rest of the page.
    Expect.color(slice.page(1).colorAt(200, 98), RED, "no bottom border on the first fragment");
    const clone = fixture.render(runner, css + "clone }", content);
    assert.deepEqual(fixture.pages(clone), [["b1", "b2", "b3", "b4"], ["b5", "b6", "b7"]], "clone pages");
    Expect.color(clone.page(1).colorAt(200, 97), BLUE, "bottom border on the first fragment");
    Expect.color(clone.page(2).colorAt(200, 2), BLUE, "top border on the continuation");
    Expect.near(clone.page(2).box(BLUE).height, 70, "cloned height");
});

suite.test("box-decoration-break", "clone repeats the decorations of an inline box on every line", (runner) => {
    const render = (value) => runner.render({
        xml: "<r><s>aaaa bbbb</s></r>",
        css: "r { width: 100px } s { padding: 0 10px; background: " + RED + "; box-decoration-break: " + value + " }"
    }).page();
    const slice = render("slice");
    Expect.near(slice.find("aaaa").x, 10, "start padding once");
    Expect.near(slice.find("bbbb").x, 0, "no padding on the next line");
    const clone = render("clone");
    Expect.near(clone.find("bbbb").x, 10, "padding cloned");
    const boxes = clone.boxes(RED);
    Expect.near(boxes[0].width, 68, "first fragment");
    Expect.near(boxes[1].width, 68, "second fragment");
    Expect.near(render("clone; box-decoration-break: copy").find("bbbb").x, 10, "invalid value");
});

suite.test(["break-before", "break-after"], "apply to floats, row groups and grid items but not to absolutely positioned boxes", (runner) => {
    const floated = fixture.render(runner, "b { float: left; break-before: page }", "<a>one</a><b>two</b>");
    assert.deepEqual(fixture.pages(floated), [["one"], ["two"]], "float");
    const groups = fixture.render(runner, "t { display: table } g, h { display: table-row-group } a { display: table-row } "
        + "d { display: table-cell } h { break-before: page }", "<t><g><a><d>one</d></a></g><h><a><d>two</d></a></h></t>");
    assert.deepEqual(fixture.pages(groups), [["one"], ["two"]], "row group");
    const grid = fixture.render(runner, "g { display: grid } b { break-before: page }", "<g><a>one</a><b>two</b></g>");
    assert.deepEqual(fixture.pages(grid), [["one"], ["two"]], "grid item");
    const positioned = fixture.render(runner, "b { position: absolute; top: 40px; break-before: page }", "<a>one</a><b>two</b>");
    assert.equal(positioned.count, 1, "absolutely positioned");
});

suite.test(["break-before", "orphans"], "the CSS-wide keywords are accepted", (runner) => {
    const content = "<g><a>one</a><b>two</b></g>";
    const inherited = fixture.render(runner, "g { break-before: page } b { break-before: inherit }", content);
    assert.deepEqual(fixture.pages(inherited), [["one"], ["two"]], "inherit");
    for (const value of ["initial", "unset", "revert"]) {
        const document = fixture.render(runner, "b { break-before: page; break-before: " + value + " }", content);
        assert.equal(document.count, 1, value);
    }
    const lines = fixture.lines("a", "a", 4) + "<d>" + fixture.broken("b", 4) + "</d>";
    const reset = fixture.render(runner, "r { orphans: 1 } d { white-space: pre; widows: 1; orphans: initial }", lines);
    assert.deepEqual(fixture.pages(reset)[0], ["a1", "a2", "a3", "a4"], "orphans initial");
});

suite.test(["break-before", "break-after"], "left, right, recto and verso follow a right-to-left page progression", (runner) => {
    // The first page is a left page, and the second page of a spread is the left one.
    for (const [value, count] of [["right", 2], ["verso", 2], ["left", 3], ["recto", 3]]) {
        const document = fixture.render(runner, "r { direction: rtl } b { break-before: " + value + " }", "<a>one</a><b>two</b>");
        assert.equal(document.count, count, value);
    }
});

suite.test(["break-before", "break-after", "break-inside"], "the column values act on column breaks only inside columns", (runner) => {
    const css = "g { column-count: 2; column-gap: 0; column-fill: auto } h { display: block } ";
    const content = "<g>" + fixture.lines("a", "a", 3) + "<h>" + fixture.lines("b", "b", 3) + "</h></g>";
    for (const value of ["avoid", "avoid-column"]) {
        const page = fixture.render(runner, css + "h { break-inside: " + value + " }", content).page(1);
        Expect.near(page.find("b1").x, 200, value);
    }
    const split = fixture.render(runner, css + "h { break-inside: avoid-page }", content).page(1);
    Expect.near(split.find("b1").x, 0, "avoid-page does not hold a column break back");
    const forced = fixture.render(runner, css + "b { break-before: always }", "<g><a>one</a><b>two</b></g>");
    assert.equal(forced.count, 1, "always in columns");
    Expect.near(forced.page(1).find("two").x, 200, "always is a column break");
});

suite.test("break-inside", "a multi-column container continues in a new row of columns on the next page", (runner) => {
    const document = fixture.render(runner, "g { column-count: 2; column-gap: 0 }", "<g>" + fixture.lines("b", "b", 12) + "</g>");
    assert.equal(document.count, 2);
    Expect.near(document.page(1).find("b6").x, 200, "second column of the first page");
    Expect.near(document.page(2).find("b11").x, 0, "first column of the second page");
    Expect.near(document.page(2).find("b12").x, 200, "second column of the second page");
});

suite.test("break-before", "a forced break in a parallel flow does not affect the content beside it", (runner) => {
    const floated = fixture.render(runner, "f { display: block; float: left; width: 100px } b { break-before: page }",
        "<f><a>f1</a><b>f2</b></f><d>x1</d><d>x2</d><d>x3</d>");
    Expect.near(floated.page(1).find("x3").x, 100, "beside a float");
    assert.ok(floated.page(2).text().includes("f2"), "float continues");
    const cells = "<g><h><a>f1</a><b>f2</b></h><h><d>x1</d><d>x2</d><d>x3</d></h></g>";
    for (const css of ["g { display: table; width: 400px; table-layout: fixed } h { display: table-cell }",
        "g { display: flex } h { display: block; width: 200px }", "g { display: grid; grid-template-columns: 200px 200px } h { display: block }"]) {
        const document = fixture.render(runner, css + " b { break-before: page }", cells);
        Expect.near(document.page(1).find("x3").x, 200, css);
        assert.ok(document.page(2).text().includes("f2"), css);
    }
});

suite.test("break-inside", "overflow of a box with a fixed height runs parallel to the content after it", (runner) => {
    const content = "<g>" + fixture.lines("b", "b", 7) + "</g><a>after</a>";
    const document = fixture.render(runner, "g { height: 40px } a { margin-left: 200px }", content);
    Expect.near(document.page(1).find("after").x, 200, "after the box");
    assert.deepEqual(document.page(2).strings(), ["b6", "b7"], "overflow");
});

suite.test(["break-before", "break-after", "break-inside"], "the page-break aliases take only the values of CSS 2", (runner) => {
    const content = "<a>one</a><b>two</b>";
    for (const [css, count] of [["b { page-break-before: left }", 2], ["a { page-break-after: right }", 3], ["b { page-break-before: recto }", 1],
        ["b { page-break-before: all }", 1], ["b { page-break-before: column }", 1]]) {
        assert.equal(fixture.render(runner, css, content).count, count, css);
    }
    const kept = fixture.lines("a", "a", 4) + "<b>keep</b><d>b1&#10;b2</d>";
    for (const css of ["d { page-break-before: avoid }", "b { page-break-after: avoid }"]) {
        const document = fixture.render(runner, "d { white-space: pre } " + css, kept);
        assert.deepEqual(fixture.pages(document), [["a1", "a2", "a3", "a4"], ["keep", "b1", "b2"]], css);
    }
    const grouped = fixture.lines("a", "a", 3) + "<g>" + fixture.lines("b", "b", 3) + "</g>";
    for (const value of ["auto", "avoid-column", "avoid-page"]) {
        const document = fixture.render(runner, "g { page-break-inside: " + value + " }", grouped);
        assert.deepEqual(fixture.pages(document)[0], ["a1", "a2", "a3", "b1", "b2"], "page-break-inside " + value);
    }
});

suite.test(["orphans", "widows", "break-before"], "orphans and widows are dropped before the other rules", (runner) => {
    const document = fixture.render(runner, "d { white-space: pre; break-before: avoid; orphans: 10; widows: 10 }",
        "<a>a1</a><d>" + fixture.broken("b", 6) + "</d>");
    assert.deepEqual(fixture.pages(document), [["a1", "b1", "b2", "b3", "b4"], ["b5", "b6"]]);
});

suite.test("box-decoration-break", "cloned padding is truncated rather than losing content", (runner) => {
    const document = fixture.render(runner, "g { padding: 60px 0; box-decoration-break: clone }",
        "<g>" + fixture.lines("b", "b", 7) + "</g>");
    assert.equal(document.strings().length, 7);
});

suite.test("break-inside", "every page holds content even when the page area has no height", (runner) => {
    const document = fixture.render(runner, "@page { margin: 50px 0 }", fixture.lines("a", "a", 3));
    assert.deepEqual(document.strings(), ["a1", "a2", "a3"]);
});

suite.test(["orphans", "widows"], "the examples of section 4.5", (runner) => {
    const render = (height, before, count, values) => fixture.pages(fixture.render(runner,
        "@page { size: 400px " + height + "px } d { white-space: pre; " + values + " }",
        fixture.lines("a", "a", before) + "<d>" + fixture.broken("b", count) + "</d>"));
    const block = (page) => page.filter((text) => text.startsWith("b")).length;
    const first = "orphans: 4; widows: 2";
    assert.equal(render(500, 5, 20, first).length, 1, "twenty lines fit");
    for (const count of [21, 22]) {
        const pages = render(500, 5, count, first);
        assert.equal(pages.length, 2, count + " lines");
        assert.ok(block(pages[0]) >= 4, count + " lines, first fragment");
        assert.ok(block(pages[1]) >= 2, count + " lines, second fragment");
    }
    const long = render(500, 5, 23, first);
    assert.equal(block(long[0]), 20, "twenty lines on the first page");
    assert.equal(block(long[1]), 3, "the rest");
    const second = "orphans: 10; widows: 20";
    assert.equal(render(600, 22, 8, second).length, 1, "eight lines fit");
    assert.equal(block(render(600, 22, 9, second)[1]), 9, "nine lines move together");
});

suite.test("margin-break", "it is not inherited, and collapsed or oversized margins at a break are truncated", (runner) => {
    const inherited = fixture.render(runner, "r { margin-break: discard } b { margin-top: 30px; background: " + RED + " }", "<b>x</b>");
    Expect.near(inherited.page(1).box(RED).y, 30, "not inherited");
    const collapsed = fixture.render(runner, "g, b { margin-top: 30px } b { background: " + RED + " }",
        fixture.lines("a", "a", 5) + "<g><b>x</b></g>");
    Expect.near(collapsed.page(2).box(RED).y, 0, "adjoining margins of two boxes");
    const forced = fixture.render(runner, "a { margin-bottom: 500px } b { break-before: page; background: " + RED + " }",
        "<a>one</a><b>two</b>");
    assert.equal(forced.count, 2, "margin before a forced break");
    Expect.near(forced.page(2).box(RED).y, 0, "nothing carried over");
});

suite.test("box-decoration-break", "sizes are computed again for each page width", (runner) => {
    const content = "<g>" + fixture.lines("b", "b", 7) + "</g>";
    for (const [width, first, second] of [["50%", 150, 200], ["200px", 200, 200], ["max-content", 24, 24]]) {
        const document = fixture.render(runner, "@page :first { size: 300px 100px } g { width: " + width + "; background: " + RED + " }",
            content);
        Expect.near(document.page(1).box(RED).width, first, width + " first page");
        Expect.near(document.page(2).box(RED).width, second, width + " second page");
    }
});

suite.test("box-decoration-break", "the example of progress through pages of different sizes", (runner) => {
    const document = runner.render({
        xml: "<r>x<d/></r>",
        css: "@page { size: 400px 600px; margin: 0 } @page :first { size: 400px 400px } @page :nth(2) { size: 400px 200px } "
            + "d { display: block; position: absolute; left: 100px; width: 100px; top: calc(150% + 30px); height: calc(100% - 10px); "
            + "background: " + RED + " }"
    });
    assert.equal(document.count, 3);
    assert.equal(document.page(1).boxes(RED).length, 0, "nothing on the first page");
    Expect.box(document.page(2).box(RED), { y: 120.5, height: 79.5 }, "second page", 0.6);
    Expect.box(document.page(3).box(RED), { y: 0, height: 343.1 }, "third page", 0.6);
});

suite.test("box-decoration-break", "fragmentation comes before relative positioning and transforms", (runner) => {
    const content = fixture.lines("a", "a", 4) + "<b>x</b><g>y</g>";
    for (const css of ["", "b { position: relative; top: 30px }", "b { transform: translateY(30px) }"]) {
        // The moved box may print on the second page, so what counts is where the content after it goes.
        const moved = fixture.render(runner, css + " g { background: " + BLUE + " }", content);
        assert.equal(moved.count, 2, css + " pages");
        assert.equal(moved.page(1).boxes(BLUE).length, 0, css + " first page");
        Expect.near(moved.page(2).box(BLUE).y, 0, css + " second page");
    }
    const sliced = fixture.render(runner, "b { transform: translateY(10px); background: " + RED + " } d { break-before: page }",
        fixture.lines("a", "a", 4) + "<b>x</b><d>y</d>");
    Expect.color(sliced.page(2).colorAt(300, 5), RED, "the part past the page edge prints on the next page");
});

suite.test("box-decoration-break", "a transform turns every fragment around its own origin", (runner) => {
    const content = "<g><d>b1</d>" + fixture.lines("b", "c", 4) + "<d>b6</d><b>b7</b></g>";
    const document = fixture.render(runner, "g { transform: rotate(180deg); background: " + RED + " } d { background: " + BLUE + " }",
        content);
    Expect.color(document.page(1).colorAt(300, 90), BLUE, "first fragment, first line at the bottom");
    Expect.color(document.page(1).colorAt(300, 10), RED, "first fragment, top");
    Expect.color(document.page(2).colorAt(300, 30), BLUE, "second fragment, first line at its bottom");
    Expect.color(document.page(2).colorAt(300, 10), RED, "second fragment, top");
});

suite.test("box-decoration-break", "absolutely positioned boxes fragment with their containing block", (runner) => {
    const document = fixture.render(runner, "g { position: relative } h { display: block; position: absolute; top: 120px; left: 300px; "
        + "width: 10px; height: 10px; background: " + RED + " }", "<g>" + fixture.lines("b", "b", 7) + "<h/></g>");
    assert.equal(document.page(1).boxes(RED).length, 0, "not on the first page");
    Expect.box(document.page(2).box(RED), { x: 300, y: 20 }, "second page");
});

suite.test("box-decoration-break", "shadows, border images and masks follow slice or clone", (runner) => {
    const content = "<g>" + fixture.lines("b", "b", 7) + "</g>";
    const render = (mode, css) => runner.render({
        xml: "<r>" + content + "</r>",
        files: { "dot.png": new PngWriter().image(10, 10, () => [0, 0, 255]) },
        css: "@page { size: 400px 120px; margin: 10px 0 } b, g { display: block } g { margin: 0 20px; box-decoration-break: "
            + mode + "; " + css + " }"
    });
    const shadow = "background: " + RED + "; box-shadow: 0 0 0 5px " + BLUE;
    Expect.color(render("slice", shadow).page(1).colorAt(200, 112), "#ffffff", "no shadow at a broken bottom edge");
    Expect.color(render("slice", shadow).page(2).colorAt(200, 7), "#ffffff", "no shadow at a broken top edge");
    Expect.color(render("clone", shadow).page(1).colorAt(200, 112), BLUE, "shadow below the first fragment");
    Expect.color(render("clone", shadow).page(2).colorAt(200, 7), BLUE, "shadow above the second");
    const frame = "background: " + RED + "; border: 5px solid " + GREEN + "; border-image: url(dot.png) 3";
    Expect.color(render("slice", frame).page(2).colorAt(200, 12), RED, "no border image at a broken edge");
    Expect.color(render("clone", frame).page(2).colorAt(200, 12), BLUE, "border image on every fragment");
    const mask = "background: " + RED + "; margin: 0; mask: url(dot.png) no-repeat right bottom";
    Expect.color(render("slice", mask).page(1).seenAt(395, 105), "#ffffff", "one mask for the composite box");
    Expect.color(render("slice", mask).page(2).seenAt(395, 45), RED, "at its end");
    Expect.color(render("clone", mask).page(1).seenAt(395, 105), RED, "a mask for the first fragment");
    Expect.color(render("clone", mask).page(2).seenAt(395, 45), RED, "a mask for the second");
});

suite.test("box-decoration-break", "it is not inherited", (runner) => {
    const document = fixture.render(runner, "r { box-decoration-break: clone } g { border: 5px solid " + BLUE + " }",
        "<g>" + fixture.lines("b", "b", 7) + "</g>");
    Expect.color(document.page(1).colorAt(200, 97), "#ffffff", "sliced");
});

suite.test("box-decoration-break", "sliced backgrounds over pages of different widths keep one image size", (runner) => {
    const render = (css) => runner.render({
        xml: "<r><g>" + fixture.lines("b", "b", 7) + "</g></r>",
        files: { "dot.png": new PngWriter().image(10, 10, () => [0, 0, 255]) },
        css: "@page { size: 400px 100px; margin: 0 } @page :first { size: 300px 100px } b, g { display: block } "
            + "g { background: " + css + " }"
    });
    const aligned = render("url(dot.png) no-repeat right top");
    Expect.color(aligned.page(1).colorAt(295, 5), BLUE, "right aligned on the narrow page");
    // §5.4.1: the size follows the widest fragment, so 10% is 40px on both pages.
    const sized = render("url(dot.png) left top / 10% auto no-repeat");
    Expect.color(sized.page(1).colorAt(35, 35), BLUE, "size taken from the widest fragment");
});

suite.test("box-decoration-break", "sliced fragments are joined across columns and in the inline base direction", (runner) => {
    const columns = fixture.render(runner, "g { column-count: 2; column-gap: 0 } h { display: block; color: transparent; "
        + "background: linear-gradient(to bottom, #ff0000, #0000ff) }", "<g><h>" + fixture.lines("b", "b", 4) + "</h></g>").page(1);
    assert.ok(Math.abs(columns.colorAt(150, 10)[0] - 0.875) < 0.06, "first column: " + columns.colorAt(150, 10)[0]);
    assert.ok(Math.abs(columns.colorAt(350, 10)[0] - 0.375) < 0.06, "second column: " + columns.colorAt(350, 10)[0]);
    const page = runner.render({
        xml: "<r><s>aaaa bbbb</s></r>",
        css: "r { width: 100px; direction: rtl } s { color: transparent; background: linear-gradient(to right, #ff0000, #0000ff) }"
    }).page();
    const first = page.colorAt(76, 10)[0];
    const second = page.colorAt(76, 30)[0];
    assert.ok(Math.abs(first - 0.25) < 0.06, "first line: " + first);
    assert.ok(Math.abs(second - 0.75) < 0.06, "second line: " + second);
});

suite.test("box-decoration-break", "clone applies to inlines split by a block or by bidi reordering", (runner) => {
    const css = "s { border-left: 5px solid " + BLUE + "; border-right: 5px solid " + BLUE + "; box-decoration-break: ";
    const split = runner.render({ xml: "<r><s>one<d>two</d>three</s></r>", css: "d { display: block } " + css + "clone }" }).page();
    Expect.near(split.find("three").x, 5, "border after the split");
    const xml = "<r><s>aa &#x202E;bb </s>cc&#x202C;</r>";
    assert.equal(runner.render({ xml, css: css + "slice }" }).page().boxes(BLUE).length, 2, "slice");
    assert.equal(runner.render({ xml, css: css + "clone }" }).page().boxes(BLUE).length, 4, "clone");
});
