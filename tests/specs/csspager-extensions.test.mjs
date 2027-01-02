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

class Extensions {
    red(page) {
        return page.glyphs("#ff0000").map((glyph) => glyph.text).join("").trim();
    }

    links(runner, xml, css) {
        return runner.render({ xml, css: "p { display: block; margin: 0 } " + css }).page().links();
    }

    uri(runner, xml, css) {
        const links = this.links(runner, xml, css);
        assert.equal(links.length, 1, "one link annotation");
        return links[0].uri;
    }

    toc(runner, extra = "", base = "") {
        return runner.render({
            xml: "<r><toc/><h>Alpha</h><s>Beta</s></r>",
            css: "toc { display: block } toc::before { content: -csspager-toc(); display: block; " + base + " } "
                + "h { display: block; bookmark-level: 1; break-before: page } s { display: block; bookmark-level: 2 } " + extra
        });
    }

    entry(rendered, text) {
        const line = rendered.page(1).lines().find((item) => item.text.startsWith(text));
        assert.ok(line !== undefined, "entry " + text + " in " + JSON.stringify(rendered.page(1).strings()));
        return line;
    }

    formula(runner, css) {
        return runner.render({
            xml: "<r><f src=\"f.tex\"/></r>",
            files: { "f.tex": "$x+y$\n" },
            css: "f { content: attr(src url) } @font-face { font-family: Math; src: url(" + runner.fontUrl("NotoSansMath-Regular.ttf") + ") } " + css
        }).page();
    }
}

const suite = new SpecSuite("csspager-extensions");
const fixture = new Extensions();

suite.test("-csspager-lang", "takes the language of an element from the stylesheet", (runner) => {
    const red = (xml, css) => fixture.red(runner.render({ xml, css: "p { display: block } " + css }).page());
    assert.equal(red("<r><p lang=\"de\">x</p><p>y</p></r>", "* { -csspager-lang: attr(lang) } p:lang(de) { color: red }"), "x", "attr()");
    assert.equal(red("<r><p>x</p></r>", "p { -csspager-lang: \"el\" } p:lang(el) { color: red }"), "x", "string");
    assert.equal(red("<r lang=\"de\"><p>x</p></r>", "r { -csspager-lang: attr(lang) } p:lang(de) { color: red }"), "x", "reaches the content");
    assert.equal(red("<r><p lang=\"de\" xml:lang=\"fr\">x</p></r>", "p { -csspager-lang: attr(lang) } p:lang(de) { color: red }"), "x",
        "wins over xml:lang");
    assert.equal(red("<r><p xml:lang=\"fr\">x</p></r>", "p { -csspager-lang: none } p:lang(fr) { color: red }"), "x", "none");
    assert.equal(red("<r><p xml:lang=\"fr\">x</p></r>", "p { -csspager-lang: \"\" } p:lang(fr) { color: red }"), "x", "empty string");
    assert.equal(red("<r><p xml:lang=\"fr\">x</p></r>", "p:lang(fr) { -csspager-lang: \"de\"; color: red }"), "x",
        "a :lang() rule does not decide the language");
});

suite.test("-csspager-link", "makes a link to an external address", (runner) => {
    const xml = "<r><p><x target=\"a.html\">go</x></p></r>";
    assert.equal(fixture.uri(runner, xml, "x { -csspager-link: \"https://example.org/\" attr(target) }"), "https://example.org/a.html",
        "values are joined without spaces");
    assert.equal(fixture.uri(runner, xml, "x { -csspager-link: url(\"https://example.org/b.html\") }"), "https://example.org/b.html", "url()");
    assert.equal(fixture.links(runner, xml, "x { -csspager-link: attr(target) } x { -csspager-link: none }").length, 0, "none");
    assert.equal(fixture.links(runner, xml, "x { csspager-link: attr(target) }").length, 0, "the name without prefix is ignored");
    const relative = fixture.uri(runner, xml, "x { -csspager-link: \"chapter-2.xml#installation\" }");
    assert.ok(relative.startsWith("file:") && relative.endsWith("/chapter-2.xml#installation"), "resolved against the document: " + relative);
});

suite.test("-csspager-link", "links to an element of the document and covers the text", (runner) => {
    const rendered = runner.render({
        xml: "<r><p><x target=\"details\">go</x></p><q xml:id=\"details\">there</q></r>",
        css: "p { display: block } q { display: block; break-before: page } x { -csspager-link: \"#\" attr(target) }"
    });
    const link = rendered.page(1).links()[0];
    assert.equal(link.destination.page, 2);
    Expect.near(link.box.x, 0, "x");
    Expect.near(link.box.width, 24, "width", 0.5);
});

suite.test("-csspager-link", "is not inherited", (runner) => {
    const page = runner.render({
        xml: "<r><x target=\"a.html\"><y>go</y></x></r>",
        css: "x { -csspager-link: attr(target) } *:any-link::before { content: \"+\" }"
    }).page();
    assert.equal(page.strings()[0], "+go");
});

suite.test("-csspager-link-counter()", "gives a counter of the destination of the link", (runner) => {
    const text = (style) => runner.render({
        xml: "<r><p>a</p><p xml:id=\"n\">b</p><ref t=\"n\"/></r>",
        css: "p { display: block; counter-increment: c } ref { display: block; -csspager-link: \"#\" attr(t); content: -csspager-link-counter(c"
            + style + ") }"
    }).page().strings()[2];
    assert.equal(text(""), "2");
    assert.equal(text(", lower-alpha"), "b", "counter style");
});

suite.test("-csspager-url()", "gives an attribute as a URL resolved against the document", (runner) => {
    const address = (xml, value) => fixture.uri(runner, xml, "x { -csspager-link: " + value + " }");
    const local = address("<r><x href=\"pump.pdf\">go</x></r>", "-csspager-url(href)");
    assert.ok(local.startsWith("file:") && local.endsWith("/pump.pdf"), local);
    assert.equal(address("<r><x xml:base=\"https://example.org/d/\" href=\"pump.pdf\">go</x></r>", "-csspager-url(href)"),
        "https://example.org/d/pump.pdf", "xml:base");
    const based = "<r><x xml:base=\"https://example.org/d/\" href=\"pump.pdf\">go</x></r>";
    assert.equal(address(based, "attr(href url)"), "https://example.org/d/pump.pdf", "attr() with the url type gives the same link");
    const sheet = address(based, "url(\"b.html\")");
    assert.ok(sheet.startsWith("file:") && sheet.endsWith("/b.html"), "url() is resolved against the stylesheet: " + sheet);
    assert.equal(address("<r><x>go</x></r>", "-csspager-url(href, \"https://example.org/f\")"), "https://example.org/f", "fallback");
});

suite.test("-csspager-url()", "names an image", (runner) => {
    const page = runner.render({
        xml: "<r><logo src=\"a.png\"/></r>",
        files: { "a.png": new PngWriter().solid(10, 10, [255, 0, 0]) },
        css: "logo { content: -csspager-url(src) }"
    }).page();
    assert.equal(page.images().length, 1);
});

suite.test("-csspager-toc()", "lists the headings with their pages as links", (runner) => {
    const rendered = fixture.toc(runner);
    for (const name of ["Alpha", "Beta"]) {
        const line = fixture.entry(rendered, name);
        assert.ok(line.text.endsWith("2"), "page number: " + line.text);
        assert.ok(line.text.includes("."), "dotted leader: " + line.text);
    }
    const links = rendered.page(1).links();
    assert.ok(links.length >= 2, "entries are links");
    assert.ok(links.every((link) => link.destination.page === 2), "destinations");
    const outlines = rendered.outlines();
    assert.equal(outlines[0].title, "Alpha");
    assert.equal(outlines[0].children[0].title, "Beta");
});

suite.test("-csspager-toc()", "is left out without bookmarks", (runner) => {
    const page = runner.render({
        xml: "<r><toc/><h>Alpha</h></r>",
        css: "toc::before { content: -csspager-toc(); -csspager-toc-title: \"Contents\"; display: block } h { display: block }"
    }).page();
    assert.deepEqual(page.strings(), ["Alpha"]);
});

suite.test("-csspager-toc-title", "adds a title, and none by default", (runner) => {
    assert.equal(fixture.toc(runner, "", "-csspager-toc-title: \"Contents\"").page(1).strings()[0], "Contents");
    assert.ok(fixture.toc(runner).page(1).strings()[0].startsWith("Alpha"));
    assert.ok(fixture.toc(runner, "", "-csspager-toc-title: none").page(1).strings()[0].startsWith("Alpha"), "none");
});

suite.test("-csspager-toc-depth", "limits the levels of the table but not the bookmarks", (runner) => {
    const limited = fixture.toc(runner, "", "-csspager-toc-depth: 1");
    assert.equal(limited.page(1).strings().length, 1);
    fixture.entry(limited, "Alpha");
    assert.equal(limited.outlines()[0].children[0].title, "Beta");
    assert.equal(fixture.toc(runner, "", "-csspager-toc-depth: all").page(1).strings().length, 2);
});

suite.test("-csspager-toc-label", "changes the text of an entry only", (runner) => {
    const rendered = fixture.toc(runner, "s { -csspager-toc-label: \"X \" content() }");
    fixture.entry(rendered, "X Beta");
    assert.equal(rendered.outlines()[0].children[0].title, "Beta");
    const inherited = fixture.toc(runner, "s { bookmark-label: \"Lbl\" }");
    fixture.entry(inherited, "Lbl");
    fixture.entry(fixture.toc(runner, "s { bookmark-label: \"Lbl\"; -csspager-toc-label: auto }"), "Lbl");
});

suite.test("-csspager-toc-divider", "adds a line before the entry", (runner) => {
    const strings = fixture.toc(runner, "s { -csspager-toc-divider: \"Part\" }").page(1).strings();
    assert.equal(strings.length, 3);
    assert.equal(strings[1], "Part");
    assert.equal(fixture.toc(runner, "s { -csspager-toc-divider: none }").page(1).strings().length, 2);
});

suite.test("-csspager-toc-leader", "chooses the leader of an entry", (runner) => {
    const line = (value) => fixture.entry(fixture.toc(runner, "@-csspager-toc-entry { -csspager-toc-leader: " + value + " }"), "Alpha").text;
    assert.ok(line("dotted").includes("..."), "dotted");
    assert.ok(line("solid").includes("___"), "solid");
    assert.match(line("space"), /^Alpha +2$/, "space");
    assert.ok(line("\"*\"").includes("***"), "string");
});

suite.test("@-csspager-toc-title", "styles the title", (runner) => {
    const rendered = fixture.toc(runner, "@-csspager-toc-title { font-size: 40px; color: red; bookmark-level: 1 }",
        "-csspager-toc-title: \"Contents\"");
    Expect.near(rendered.page(1).find("Contents").size, 40, "size");
    assert.equal(fixture.red(rendered.page(1)), "Contents");
    assert.equal(rendered.outlines()[0].title, "Contents", "the title is a bookmark");
});

suite.test("@-csspager-toc-entry", "styles all entries or those of one level", (runner) => {
    const all = fixture.toc(runner, "@-csspager-toc-entry { color: red }");
    assert.ok(fixture.red(all.page(1)).includes("Alpha") && fixture.red(all.page(1)).includes("Beta"));
    const level = fixture.toc(runner, "@-csspager-toc-entry 2 { margin-left: 24px }");
    Expect.near(fixture.entry(level, "Alpha").x, 0, "level 1");
    Expect.near(fixture.entry(level, "Beta").x, 24, "level 2");
    // The rule with a level wins even when the general rule is written after it.
    const order = fixture.toc(runner, "@-csspager-toc-entry 1 { color: red } @-csspager-toc-entry { color: blue }");
    assert.ok(fixture.red(order.page(1)).startsWith("Alpha"));
    assert.ok(!fixture.red(order.page(1)).includes("Beta"));
});

suite.test("@-csspager-toc-divider", "styles all dividers or those of one level", (runner) => {
    const dividers = "h { -csspager-toc-divider: \"One\" } s { -csspager-toc-divider: \"Two\" } ";
    assert.equal(fixture.red(fixture.toc(runner, dividers + "@-csspager-toc-divider { color: red }").page(1)), "OneTwo");
    assert.equal(fixture.red(fixture.toc(runner, dividers + "@-csspager-toc-divider 2 { color: red }").page(1)), "Two");
});

suite.test("-csspager-link", "joins several values in order and takes attr() with a fallback", (runner) => {
    const xml = "<r><p><x a=\"one\" b=\"two\">go</x></p></r>";
    assert.equal(fixture.uri(runner, xml, "x { -csspager-link: \"https://example.org/\" attr(a) \"/\" attr(b) }"), "https://example.org/one/two");
    assert.equal(fixture.uri(runner, xml, "x { -csspager-link: \"https://example.org/\" attr(c, \"none\") }"), "https://example.org/none", "fallback");
    assert.equal(fixture.uri(runner, xml, "x { -csspager-link: \"https://example.org/\" attr(c) }"), "https://example.org/", "missing attribute");
});

suite.test("-csspager-toc()", "gives its boxes the inherited values of the element that holds it", (runner) => {
    const rendered = fixture.toc(runner, "", "color: red; -csspager-toc-title: \"Con\" \"tents\"");
    assert.ok(fixture.red(rendered.page(1)).startsWith("Contents"), "a title made of two strings");
    assert.ok(fixture.red(rendered.page(1)).includes("Alpha") && fixture.red(rendered.page(1)).includes("Beta"), "entries");
});

suite.test("-csspager-toc-label", "takes strings, attr() and content()", (runner) => {
    const rendered = runner.render({
        xml: "<r><toc/><h n=\"7\">Alpha</h></r>",
        css: "toc { display: block } toc::before { content: -csspager-toc(); display: block } h { display: block; bookmark-level: 1;"
            + " break-before: page; -csspager-toc-label: \"No \" attr(n) \" \" content() }"
    });
    fixture.entry(rendered, "No 7 Alpha");
});

suite.test("-csspager-toc-depth", "ignores values that are not a level or all", (runner) => {
    for (const value of ["0", "-1", "1.5"]) {
        assert.equal(fixture.toc(runner, "", "-csspager-toc-depth: " + value).page(1).strings().length, 2, value);
    }
});

suite.test("-csspager-default-tex-font", "chooses the font of TeX files", (runner) => {
    const fonts = (css) => [...new Set(fixture.formula(runner, css).of("glyph").map((glyph) => glyph.font))].join(" ");
    assert.match(fonts(":root { -csspager-default-tex-font: \"Math\" }"), /NotoSansMath/);
    assert.match(fonts(""), /Times/, "standard fonts without it");
});
