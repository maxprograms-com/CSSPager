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
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Expect } from "../support/Expect.mjs";
import { Packed } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { CaseRunner, ROOT, SpecSuite } from "../support/SpecSuite.mjs";
import { VariationTables } from "../support/VariationTables.mjs";

const MATH = "NotoSansMath-Regular.ttf";
const REGULAR = "NotoSans-Regular.ttf";
const ITALIC = "NotoSans-Italic.ttf";
const BOLD = "NotoSans-Bold.ttf";
const FILES = [REGULAR, ITALIC, BOLD, "NotoSans-BoldItalic.ttf"];
const US = 0x409;
const FINNISH = 0x40b;
const SWEDISH = 0x41d;
const RUSSIAN = 0x419;

class Faces {
    glyphs(rendered) {
        return rendered.page().of("glyph").filter((glyph) => glyph.text.trim() !== "");
    }

    rendered(runner, list, css, content = "abc") {
        return runner.render({
            xml: "<r><a>" + content + "</a></r>",
            css: (folder) => list.map(([file, descriptors, family = "F"]) => "@font-face { font-family: " + family + "; src: url(\""
                + CaseRunner.fontUrl(folder, file) + "\"); " + descriptors + " }").join("\n") + "\na { display: block; font-family: F; " + css + " }"
        });
    }

    page(runner, list, css, content) {
        return this.glyphs(this.rendered(runner, list, css, content));
    }

    names(glyphs) {
        return glyphs.map((glyph) => glyph.font.replace(/^.*?(Noto[^,]*).*$/, "$1"));
    }

    chosen(runner, descriptors, css) {
        // The files only tell the faces apart: what they are comes from the descriptors.
        const list = descriptors.map((item, i) => [FILES[i], "font-style: normal; font-weight: 400; " + item]);
        const name = this.page(runner, list, css, "a")[0].font;
        return FILES.findIndex((file) => new RegExp(file.replace(".ttf", "") + "(?![A-Za-z])").test(name));
    }

    source(runner, body, options = {}) {
        return this.names(this.glyphs(runner.render({
            xml: "<r><a>a</a></r>", files: options.files,
            css: (folder) => "@font-face { font-family: F; " + body.replaceAll("FILE", CaseRunner.fontUrl(folder, ITALIC))
                + " } a { display: block; font-family: F, Mono }"
        })))[0];
    }

    named(records, extra = {}) {
        // A record has its language, the identifier of the name and the text, all of them for Windows.
        const sorted = [...records].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const strings = sorted.map((record) => Buffer.from(record[2], "utf16le").swap16());
        let offset = 0;
        const entries = sorted.map(([language, id], i) => {
            offset += strings[i].length;
            return [3, 1, language, id, strings[i].length, offset - strings[i].length];
        });
        const name = Buffer.concat([Packed.pack(0, entries.length, 6 + 12 * entries.length, entries), ...strings]);
        return new OpenTypeFont({ ...extra, tables: { ...extra.tables, name } });
    }

    installed(runner, font, css, content = "A") {
        return this.glyphs(this.beside(runner, font, css, content))[0].width;
    }

    beside(runner, font, css, content, files = {}) {
        // The folder given with -f holds the installed fonts of CSSPager.
        const folder = join(runner.folder, String(runner.number + 1), "installed");
        return runner.render({
            xml: "<r><a>" + content + "</a></r>", files: { "installed/probe.ttf": font.build(), ...files }, args: ["-f", folder],
            css: css + " a { display: block; font-size: 100px; line-height: 100px }"
        });
    }

    probe(extra) {
        return this.named([[US, 1, "Probe"], [US, 2, "Regular"], [US, 4, "Probe Regular"], [US, 6, "Probe-Regular"]], extra);
    }

    sequence(selector) {
        // U+2764 is glyph 5, and glyph 7 when the selector follows it.
        const plain = new OpenTypeFont();
        const three = (value) => Buffer.from([value >> 16, (value >> 8) & 0xff, value & 0xff]);
        const mapping = Buffer.concat([plain.longs(1), three(0x2764), plain.words(7)]);
        const format14 = Buffer.concat([plain.words(14), plain.longs(21 + mapping.length, 1), three(selector), plain.longs(0, 21), mapping]);
        return plain.encodings([0, 5, format14], [3, 1, plain.format4([[0x2764, 5]])]);
    }

    painted(page) {
        return page.records.filter((record) => (record.kind === "glyph" && record.mode !== 3) || record.kind === "fill" || record.kind === "stroke");
    }

    variable(axis) {
        // Glyph 1 advances 350 units, 750 at the maximum of the axis and 150 at its minimum.
        const store = VariationTables.store(1, [[[0, 1, 1]], [[-1, -1, 0]]], [{ used: [0, 1], rows: [[400, -200]] }]);
        return new OpenTypeFont({
            tables: { "fvar": VariationTables.fvar([axis]), "HVAR": VariationTables.hvar(store, VariationTables.indexMap([[0, 0]], 1, 1)) }
        });
    }

    own(runner, fonts, css, content = "A") {
        // Each font has a family of its own, One, Two and so on, and descriptors if it needs them.
        const families = ["One", "Two", "Three"];
        return runner.render({
            xml: "<r><a>" + content + "</a></r>", files: Object.fromEntries(fonts.map(([font], i) => [families[i] + ".ttf", font.build()])),
            css: fonts.map(([, descriptors = ""], i) => "@font-face { font-family: " + families[i] + "; src: url(" + families[i] + ".ttf); " + descriptors + " }")
                .join(" ") + " a { display: block; font-family: One, Two, Three; font-size: 100px; line-height: 100px; " + css + " }"
        }).page();
    }

    single(runner, font, css, descriptors) {
        return this.own(runner, [[font, descriptors]], css).of("glyph")[0];
    }
}

const suite = new SpecSuite("css-fonts-4-faces");
const faces = new Faces();

suite.test("@font-face / src", "leaves out the sources whose format or technology is not supported or not known (§4.3.1, §4.3.3)", (runner) => {
    for (const hint of ["format(svg)", "format(embedded-opentype)", "format(\"zebra\")", "format(zebra)", "format(opentype) tech(zebra)",
        "format(opentype) tech(features-opentype, zebra)", "tech(features-opentype) format(opentype)", "format()", "format(truetype, opentype)",
        "tech()", "format(truetype) format(opentype)", "zebra"]) {
        assert.match(faces.source(runner, "src: url(\"FILE\") " + hint), /Mono/, hint + " alone");
    }
    const found = faces.source(runner, "src: url(a.woff2) format(\"woff2\"), url(b.zeb) format(\"zebra\"), url(\"FILE\") format(\"opentype\")");
    assert.match(found, /Italic/, "the example with the zebra format");
});

suite.test("@font-face / src", "is a parse error when no source is supported, so that an earlier one stays (§4.3.1)", (runner) => {
    for (const later of ["url(b.zeb) format(\"zebra\")", "url(b.ttf) tech(zebra), local(inherit)", "none", "\"b.ttf\""]) {
        assert.match(faces.source(runner, "src: url(\"FILE\"); src: " + later), /Italic/, later);
    }
});

suite.test("@font-face / src", "takes every string of the table of formats and lists of technologies (§4.3.1)", (runner) => {
    for (const hint of ["format(\"opentype\")", "format(\"opentype-variations\")", "format(\"truetype-variations\")", "format(opentype) tech(variations)",
        "format(truetype) tech(variations, features-opentype)", "tech(color-COLRv0, color-COLRv1, palettes)", "FORMAT(OpenType)", "tech(Features-OpenType)"]) {
        assert.match(faces.source(runner, "src: url(\"FILE\") " + hint), /Italic/, hint);
    }
});

suite.test("@font-face / src", "goes on to the next source when a file holds no valid font (§4.3)", (runner) => {
    const files = { "text.ttf": "This is not a font", "empty.ttf": "", "cut.ttf": new OpenTypeFont().build().subarray(0, 40) };
    for (const name of Object.keys(files)) {
        assert.match(faces.source(runner, "src: url(" + name + "), url(\"FILE\")", { files }), /Italic/, name);
        assert.match(faces.source(runner, "src: url(" + name + ")", { files }), /Mono/, name + " alone");
    }
});

suite.test("@font-face / src", "loads a font from an absolute address (§4.3.2)", (runner) => {
    const address = pathToFileURL(join(ROOT, "manual", "fonts", ITALIC)).href;
    assert.match(faces.source(runner, "src: url(\"" + address + "\")"), /Italic/);
});

suite.test("@font-face / src", "finds a local face by its full or its PostScript name only (§4.3.3.1)", (runner) => {
    const font = faces.named([[US, 1, "Probe Sans"], [US, 2, "Heavy"], [US, 4, "Probe Grand Heavy"], [US, 6, "ProbeSans-Heavy"],
        [FINNISH, 4, "Probe Lihavoitu"]]);
    const width = (local) => faces.installed(runner, font, "@font-face { font-family: F; src: local(" + local + ") } a { font-family: F, Mono }");
    for (const local of ["\"Probe Grand Heavy\"", "Probe Grand Heavy", "Probe   Grand   Heavy", "ProbeSans-Heavy", "\"ProbeSans-Heavy\""]) {
        Expect.near(width(local), 35, local);
    }
    for (const [local, message] of [["\"Probe Sans\"", "family name"], ["\"Probe Sans Heavy\"", "family and style names"], ["Heavy", "style name"],
        ["\"Probe Lihavoitu\"", "localized full name"], ["\"Probe Grand\"", "part of a name"]]) {
        Expect.near(width(local), 60, message);
    }
});

suite.test("@font-face / src", "uses the first full name when none is in US English (§4.3.3.1)", (runner) => {
    const font = faces.named([[US, 1, "Probe"], [US, 2, "Regular"], [US, 6, "Probe"], [FINNISH, 4, "Toinen Nimi"], [SWEDISH, 4, "Andra Namnet"]]);
    const width = (local) => faces.installed(runner, font, "@font-face { font-family: F; src: local(\"" + local + "\") } a { font-family: F, Mono }");
    Expect.near(width("Toinen Nimi"), 35, "first localization");
    Expect.near(width("Andra Namnet"), 60, "second localization");
});

suite.test("@font-face / src", "falls from a missing local face to a file, and applies the descriptors to a local face (§4.3.3.1, §4.11)", (runner) => {
    const font = faces.named([[US, 1, "Probe"], [US, 2, "Regular"], [US, 4, "Probe Regular"], [US, 6, "Probe-Regular"]]);
    const width = (body) => faces.installed(runner, font, "@font-face { font-family: F; " + body + " } a { font-family: F, Mono }");
    Expect.near(width("src: local(Missing Face), local(Probe-Regular)"), 35, "second name");
    Expect.near(width("src: url(gentium.eot); src: local(\"Probe Regular\"), url(gentium.woff)"), 35, "last example of the section");
    Expect.near(width("src: local(Probe-Regular); unicode-range: U+42"), 60, "outside of the range");
});

suite.test("font-family", "matches every localized family name of an installed font without regard to case (§5.1)", (runner) => {
    const font = faces.named([[US, 1, "Probe Stra\u00DFe"], [US, 2, "Regular"], [US, 4, "Probe Full"], [US, 6, "Probe-Regular"],
        [RUSSIAN, 1, "\u041F\u0440\u043E\u0431\u0430"]]);
    const width = (family) => faces.installed(runner, font, "a { font-family: \"" + family + "\", Mono }");
    for (const family of ["Probe Stra\u00DFe", "PROBE STRASSE", "\u041F\u0440\u043E\u0431\u0430", "\u043F\u0420\u041E\u0411\u0410"]) {
        Expect.near(width(family), 35, family);
    }
    for (const family of ["Probe Full", "Probe-Regular", "Probe"]) {
        Expect.near(width(family), 60, family);
    }
});

suite.test("@font-face / font-family", "replaces the names of the font data and hides an installed family (§4.1, §4.2)", (runner) => {
    const inner = faces.own(runner, [[new OpenTypeFont()]], "font-family: Test, Mono").of("glyph")[0];
    Expect.near(inner.width, 60, "the name inside the file is not known");
    const font = faces.named([[US, 1, "Probe"], [US, 2, "Regular"], [US, 4, "Probe"], [US, 6, "Probe"]]);
    const hidden = faces.installed(runner, font, "@font-face { font-family: Probe; src: url(missing.ttf) } a { font-family: Probe, Mono }");
    Expect.near(hidden, 60, "a family without faces does not give way to the installed one");
    const standard = faces.page(runner, [[ITALIC, "", "Helvetica"]], "font-family: Helvetica");
    assert.match(standard[0].font, /NotoSans-Italic/, "over a standard font");
});

suite.test("@font-face", "treats a face that cannot be loaded as absent from its family (§5.2)", (runner) => {
    const found = faces.glyphs(runner.render({
        xml: "<r><a>abc</a></r>",
        css: (folder) => "@font-face { font-family: F; src: url(\"" + CaseRunner.fontUrl(folder, MATH) + "\") }"
            + " @font-face { font-family: F; src: url(missing.ttf); font-weight: bold } a { display: block; font-family: F, Mono; font-weight: bold }"
    }))[0];
    assert.match(found.font, /Math/, "the other face of the family");
    assert.equal(found.mode, 2, "with a synthesized bold");
});

suite.test("@font-face", "shows the text when no font can be loaded, and never loads a font that is not used (§4.8.1)", (runner) => {
    const failed = faces.glyphs(runner.render({
        xml: "<r><a>abc</a></r>", css: "@font-face { font-family: F; src: url(missing.ttf); font-display: block } a { display: block; font-family: F }"
    }));
    assert.equal(failed.map((glyph) => glyph.text).join(""), "abc");
    assert.ok(failed.every((glyph) => glyph.mode === 0 && glyph.alpha === 1), "visible");
    const unused = runner.render({
        xml: "<r><a>abc</a></r>",
        css: (folder) => "@font-face { font-family: G; src: url(unused.ttf) } @font-face { font-family: F; src: url(\"" + CaseRunner.fontUrl(folder, REGULAR)
            + "\") } @font-face { font-family: F; src: url(range.ttf); unicode-range: U+400-4FF } a { display: block; font-family: F } b { font-family: G }"
    });
    assert.deepEqual(unused.warnings.filter((warning) => /unused|range/.test(warning)), []);
});

suite.test(["@font-face / font-style", "@font-face / font-weight", "@font-face / font-width"], "are normal for selection when auto or omitted (§4.4)", (runner) => {
    const list = (descriptors) => [[BOLD, descriptors], [ITALIC, "font-weight: 700; font-style: normal"], [REGULAR, "font-width: 50%; font-weight: 400"]];
    for (const descriptors of ["", "font-style: auto; font-weight: auto; font-width: auto", "font-weight: 700; font-weight: auto"]) {
        const [glyph] = faces.page(runner, list(descriptors), "");
        assert.match(glyph.font, /NotoSans-Bold/, "chosen for normal text: " + descriptors);
    }
});

suite.test(["@font-face / font-style", "@font-face / font-weight", "@font-face / font-width"], "drop values out of range or of a wrong form (§4.4)", (runner) => {
    const kept = (property, asked, near, invalid) => {
        // The second face has the value asked for, and the first would be the nearest one if the second lost it.
        const list = [property + ": " + near, property + ": " + asked + "; " + property + ": " + invalid];
        assert.equal(faces.chosen(runner, list, property + ": " + asked), 1, property + ": " + invalid);
    };
    for (const invalid of ["0", "400 1001", "normal bold 900", "50%", "inherit", "900, 900"]) {
        kept("font-weight", "100", "50", invalid);
    }
    for (const invalid of ["-5%", "-10% -5%", "200", "condensed normal expanded", "initial"]) {
        kept("font-width", "50%", "40%", invalid);
    }
    for (const invalid of ["oblique 60deg 95deg", "oblique 10deg 20deg 30deg", "italic 10deg", "normal italic", "oblique 10"]) {
        kept("font-style", "oblique 45deg", "oblique 50deg", invalid);
    }
});

suite.test(["@font-face / font-style", "@font-face / font-weight", "@font-face / font-width"], "take ranges with both ends included, in any order (§4.4)", (runner) => {
    const weights = ["font-weight: 100 399", "font-weight: 700 400"];
    for (const [asked, expected] of [[100, 0], [399, 0], [400, 1], [700, 1], [50, 0], [900, 1]]) {
        assert.equal(faces.chosen(runner, weights, "font-weight: " + asked), expected, "weight " + asked);
    }
    const widths = ["font-width: condensed 90%", "font-width: 200% 91%"];
    for (const [asked, expected] of [["75%", 0], ["90%", 0], ["91%", 1], ["200%", 1], ["50%", 0], ["300%", 1]]) {
        assert.equal(faces.chosen(runner, widths, "font-width: " + asked), expected, "width " + asked);
    }
    const styles = ["font-style: oblique 5deg 15deg", "font-style: oblique 40deg 16deg"];
    for (const [asked, expected] of [[5, 0], [15, 0], [16, 1], [40, 1], [2, 0], [60, 1]]) {
        assert.equal(faces.chosen(runner, styles, "font-style: oblique " + asked + "deg"), expected, "angle " + asked);
    }
});

suite.test("@font-face / font-style", "takes left and right (§4.4)", (runner) => {
    const list = ["font-style: left", "font-style: right"];
    assert.equal(faces.chosen(runner, list, "font-style: left"), 0, "left");
    assert.equal(faces.chosen(runner, list, "font-style: right"), 1, "right");
});

suite.test(["@font-face / font-style", "@font-face / font-weight"], "decide the synthesis, and not the data of the font (§4.4)", (runner) => {
    const first = (file, descriptors, css) => faces.page(runner, [[file, descriptors]], css)[0];
    assert.equal(first(BOLD, "font-weight: 400", "font-weight: 700").mode, 2, "a bold font declared as normal is emboldened");
    assert.equal(first(BOLD, "font-weight: 400", "").mode, 0, "and drawn as it is for normal text");
    assert.equal(first(REGULAR, "font-weight: 700", "font-weight: 700").mode, 0, "a regular font declared as bold is not emboldened");
    assert.equal(first(REGULAR, "font-weight: 100 900", "font-weight: 700").mode, 0, "nor one that declares a range");
    assert.ok(Math.abs(first(ITALIC, "font-style: normal", "font-style: italic").matrix[2]) > 0.01, "an italic font declared as normal is sheared");
    Expect.near(first(REGULAR, "font-style: italic", "font-style: italic").matrix[2], 0, "a regular font declared as italic is not", 0.001);
});

suite.test(["@font-face / font-style", "@font-face / font-weight", "@font-face / font-width"], "clamp the axes of a variable font, unless they are auto (§4.4)", (runner) => {
    const wght = ["wght", 100, 400, 900];
    const wdth = ["wdth", 50, 100, 200];
    const slnt = ["slnt", -20, 0, 20];
    for (const [axis, descriptors, css, expected] of [[wght, "font-weight: 400 500", "font-weight: 900", 43], [wght, "font-weight: 700", "", 59],
        [wght, "font-weight: 100 900", "font-weight: 900", 75], [wght, "font-weight: auto", "font-weight: 900", 75], [wght, "", "font-weight: 100", 15],
        [wdth, "font-width: 50% 80%", "", 27], [wdth, "font-width: auto", "font-width: 200%", 75], [wdth, "font-width: 50% 1000%", "font-width: 500%", 75],
        [slnt, "font-style: oblique 0deg 10deg", "font-style: oblique 20deg", 25]]) {
        Expect.near(faces.single(runner, faces.variable(axis), css, descriptors).width, expected, axis[0] + ", " + descriptors + ", " + css, 0.3);
    }
});

suite.test("font-style", "uses ital and slnt axes before any shearing, and never ital for oblique (§5.2)", (runner) => {
    const skew = (glyph) => glyph.matrix[2] / -glyph.matrix[3];
    const ital = faces.variable(["ital", 0, 0, 1]);
    const italic = faces.single(runner, ital, "font-style: italic");
    Expect.near(italic.width, 75, "italic sets ital to 1", 0.3);
    Expect.near(skew(italic), 0, "without shearing", 0.01);
    const oblique = faces.single(runner, ital, "font-style: oblique 20deg");
    Expect.near(oblique.width, 35, "oblique leaves ital alone", 0.3);
    Expect.near(skew(oblique), Math.tan(20 * Math.PI / 180), "oblique is sheared", 0.01);
    const slanted = faces.single(runner, faces.variable(["slnt", -20, 0, 20]), "font-style: oblique 20deg", "font-style: oblique -20deg 20deg");
    Expect.near(slanted.width, 15, "slnt goes the other way", 0.3);
    Expect.near(skew(slanted), 0, "a slnt axis needs no shearing", 0.01);
});

suite.test("@font-face / unicode-range", "accepts the three forms up to U+10FFFF and nothing beyond (§4.5)", (runner) => {
    const covers = (range) => faces.names(faces.page(runner, [[BOLD, "font-weight: 400; unicode-range: " + range]], "font-family: F, Mono", "a"))[0]
        .includes("Bold");
    for (const range of ["U+61", "U+000061", "U+0-10FFFF", "U+5a-7A", "U+???", "U+6?", "U+0000??", "U+400, U+61", "U+61-61"]) {
        assert.equal(covers(range), true, range);
    }
    for (const range of ["U+10????", "U+62", "U+4??", "U+100000-10FFFF", "U+7?"]) {
        assert.equal(covers(range), false, range + " is valid and does not hold the letter");
    }
    // The declaration before the invalid one leaves the letter out, so the face is used only if the invalid one is accepted.
    for (const range of ["U+1?????", "U+0-110000", "U+00000061", "U+0-7F-FF", "U+0-7?", "61", "U+", "all", "U+61 U+62", "U+?6"]) {
        assert.equal(covers("U+400; unicode-range: " + range), false, range + " is invalid");
    }
});

suite.test("@font-face / unicode-range", "is narrowed by the character map of the font, as in the DroidSans example (§4.5.1)", (runner) => {
    const list = [[MATH, ""], [BOLD, "font-weight: 400; unicode-range: U+3000-9FFF, U+ff??"], [REGULAR, "unicode-range: U+000-5FF, U+1e00-1fff, U+2000-2B00"]];
    const found = faces.names(faces.page(runner, list, "", "This \u2A00 that"));
    assert.ok(found.filter((name) => name.includes("NotoSans-Regular")).length === 8, "the letters come from the last rule: " + found.join());
    assert.equal(found.filter((name) => name.includes("Math")).length, 1, "the operator comes from the fallback");
});

suite.test("@font-face / font-feature-settings", "belong to the face, so other glyphs of the element do not get them (§4.6)", (runner) => {
    const at = (feature) => faces.page(runner, [[REGULAR, "unicode-range: U+30-34; " + feature], [REGULAR, "unicode-range: U+35-39"]], "", "35")
        .map((glyph) => glyph.width.toFixed(2) + " " + glyph.code);
    const plain = at("");
    const changed = at("font-feature-settings: \"sups\"");
    assert.notEqual(changed[0], plain[0], "the digit of the face");
    assert.equal(changed[1], plain[1], "the digit of the other face");
});

suite.test(["@font-face / font-feature-settings", "@font-face / font-variation-settings", "@font-face / font-language-override", "@font-face / font-named-instance"],
    "keep the earlier value when a later one is invalid (§4.6, §4.7, §4.10)", (runner) => {
        const count = (descriptors, content) => faces.page(runner, [[REGULAR, descriptors]], "", content).length;
        assert.equal(count("font-language-override: \"TRK\"; font-language-override: inherit", "fi"), 2, "inherit is left out of the language descriptor");
        assert.equal(count("font-language-override: \"TRK\"; font-language-override: TRK", "fi"), 2, "the language is a string");
        assert.equal(count("font-feature-settings: \"liga\" 0; font-feature-settings: liga", "ffi"), 3, "the tag is a string");
        const width = (descriptors) => faces.single(runner, faces.variable(["AAAA", 0, 0, 100]), "", descriptors).width;
        Expect.near(width("font-variation-settings: \"AAAA\" 100; font-variation-settings: \"AAAA\""), 75, "an axis needs a number", 0.3);
        Expect.near(width("font-variation-settings: \"AAAA\" 100; font-named-instance: Regular"), 75, "an instance is a string", 0.3);
    });

suite.test("font-width", "takes the nearest range in the direction of section 5.2", (runner) => {
    const ranges = [[50, 80], [90, 110], [130, 150]];
    for (const [kept, asked, expected] of [[[0, 1, 2], 85, 0], [[0, 1, 2], 125, 2], [[0, 1], 125, 1], [[1, 2], 85, 1], [[0, 1, 2], 100, 1], [[0, 2], 100, 0],
        [[0, 2], 101, 2], [[0, 1, 2], 180, 2]]) {
        const descriptors = kept.map((i) => "font-width: " + ranges[i][0] + "% " + ranges[i][1] + "%");
        assert.equal(kept[faces.chosen(runner, descriptors, "font-width: " + asked + "%")], expected, asked + "% among " + kept.join());
    }
});

suite.test("font-weight", "takes the nearest range in the direction of section 5.2", (runner) => {
    const ranges = [[100, 200], [300, 390], [450, 480], [510, 900]];
    for (const [kept, asked, expected] of [[[0, 1, 2, 3], 400, 2], [[0, 1, 3], 400, 1], [[0, 3], 400, 0], [[0, 1, 2, 3], 490, 2], [[0, 1, 2, 3], 500, 2],
        [[1, 2], 250, 1], [[0, 1], 250, 0], [[0, 1, 2], 505, 2], [[1, 3], 505, 3], [[2, 3], 1000, 3]]) {
        const descriptors = kept.map((i) => "font-weight: " + ranges[i][0] + " " + ranges[i][1]);
        assert.equal(kept[faces.chosen(runner, descriptors, "font-weight: " + asked)], expected, asked + " among " + kept.join());
    }
});

suite.test("font-style", "searches for italic among oblique faces in the order of section 5.2", (runner) => {
    const chosen = (list, css = "font-style: italic") => faces.chosen(runner, list.map((style) => "font-style: " + style), css);
    assert.equal(chosen(["oblique 30deg", "oblique 20deg"]), 1, "11deg or more in ascending order");
    assert.equal(chosen(["oblique 5deg", "oblique 8deg"]), 1, "less than 11deg in descending order");
    assert.equal(chosen(["oblique 8deg", "oblique 11deg"]), 1, "11deg is in the first group");
    assert.equal(chosen(["oblique -20deg", "oblique 3deg"]), 1, "positive angles before negative ones");
    assert.equal(chosen(["oblique 20deg", "italic"]), 1, "italic before any angle");
    assert.equal(chosen(["oblique -10deg", "normal"]), 1, "0deg before negative angles");
});

suite.test("font-style", "searches for oblique and normal in the order of section 5.2", (runner) => {
    const chosen = (list, asked) => faces.chosen(runner, list.map((style) => "font-style: " + style), "font-synthesis-style: none; font-style: " + asked);
    for (const [list, asked, expected, message] of [[["oblique 5deg", "oblique 20deg"], "oblique 10.9deg", 0, "below 11deg the smaller angle"],
        [["oblique 5deg", "oblique 20deg"], "oblique 11deg", 1, "from 11deg the larger angle"], [["oblique 20deg", "oblique 25deg"], "oblique 40deg", 1, "then smaller"],
        [["oblique -5deg", "oblique -20deg"], "oblique -11deg", 1, "the same with negative angles"],
        [["oblique -5deg", "oblique 3deg"], "oblique -8deg", 0, "of the same sign"], [["normal", "italic"], "oblique 20deg", 1, "then italic"],
        [["normal", "italic"], "oblique 5deg", 1, "then italic, for small angles too"], [["oblique -20deg", "normal"], "oblique 20deg", 1, "then 0deg"],
        [["oblique 10deg", "oblique 5deg"], "normal", 1, "normal in ascending order"], [["oblique -5deg", "italic"], "normal", 1, "italic before negative angles"],
        [["oblique -20deg", "oblique -5deg"], "normal", 1, "negative angles in descending order"]]) {
        assert.equal(chosen(list, asked), expected, asked + ": " + message);
    }
});

suite.test("font-family", "takes the first available font from the ranges and not from the glyphs (§5.2)", (runner) => {
    // The first font has no space and an x height of 0.5em; that of the second is 0.3em.
    const fonts = (descriptors) => [[new OpenTypeFont(), descriptors], [new OpenTypeFont({ os2: { x: 300 } })]];
    const width = (descriptors) => faces.own(runner, fonts(descriptors), "width: 1ex; height: 10px; background: #ff0000", "").box("#ff0000").width;
    Expect.near(width(""), 50, "a font without a space glyph");
    Expect.near(width("unicode-range: U+20"), 50, "a range that holds only the space");
    Expect.near(width("unicode-range: U+41-5A"), 30, "a range without the space");
});

suite.test("font-family", "splits a cluster that no font supports as a whole (§5.3)", (runner) => {
    const base = new OpenTypeFont({ characters: [[0x41, 1]] });
    const mark = new OpenTypeFont({ characters: [[0x1dce, 3]] });
    const found = faces.own(runner, [[base], [mark]], "", "A\u1DCE").of("glyph").map((glyph) => Math.round((glyph.width * 10 - 300) / 50));
    assert.deepEqual(found, [1, 3], "the base from one font and the mark from the other");
});

suite.test("font-family", "looks for a font that has the text presentation sequence, and for no other sequence (§5.3, §9.3)", (runner) => {
    const plain = new OpenTypeFont({ characters: [[0x2764, 1]] });
    const varied = (selector) => new OpenTypeFont({ tables: { "cmap": faces.sequence(selector) } });
    const drawn = (selector, content) => Math.round((faces.own(runner, [[plain], [varied(selector)]], "", content).of("glyph")[0].width * 10 - 300) / 50);
    assert.equal(drawn(0xfe0e, "\u2764\uFE0E"), 7, "the second font has the sequence");
    assert.equal(drawn(0xfe0e, "\u2764"), 1, "without a selector the first font is used");
    // §9.3: selectors other than U+FE0E and U+FE0F have no effect on font selection.
    assert.equal(drawn(0xfe00, "\u2764\uFE00"), 1, "another selector, even if the second font has the sequence");
    assert.equal(drawn(0xfe00, "\u2764\uFE01"), 1, "a sequence that no font has");
});

suite.test("font-family", "shows a symbol for a private use character that no named family has (§5.4)", (runner) => {
    const page = runner.render({ xml: "<r><a>\uE123</a></r>", css: "a { display: block; font-family: Sans, serif }" }).page();
    assert.ok(faces.painted(page).length > 0);
});

suite.test("font-family", "falls back to an installed font for a character that no listed family has (§5.2)", (runner) => {
    // A letter of a script encoded in 2025, so that the probe is the only installed font with it.
    const font = faces.probe({ characters: [[0x41, 1], [0x16ea0, 2]] });
    const found = faces.glyphs(faces.beside(runner, font, "a { font-family: Mono, Missing } b { font-family: Sans }", "A\u{16EA0}A<b>\u{16EA0}</b>"));
    assert.deepEqual(found.map((glyph) => /Probe/.test(glyph.font)), [false, true, false, true], "only for the characters that are missing");
    Expect.near(found[1].width, 40, "its glyph");
    const listed = faces.beside(runner, font, "@font-face { font-family: Two; src: url(two.ttf) } a { font-family: Mono, Two }", "\u{16EA0}",
        { "two.ttf": new OpenTypeFont({ characters: [[0x16ea0, 3]] }).build() });
    Expect.near(faces.glyphs(listed)[0].width, 45, "a listed family comes first");
});

suite.test("font-family", "never falls back to an installed font for a private use character (§5.4)", (runner) => {
    const font = faces.probe({ characters: [[0x41, 1], [0xe123, 2]] });
    const own = (family) => faces.beside(runner, font, "a { font-family: " + family + " }", "\uE123").page();
    const page = own("Mono, serif");
    assert.ok(page.of("glyph").every((glyph) => !/Probe/.test(glyph.font)), "the installed font is not used");
    assert.ok(faces.painted(page).length > 0, "a symbol is shown");
    Expect.near(own("Mono, Probe").of("glyph")[0].width, 40, "unless the list names it");
});

suite.test("font-family", "looks for a presentation sequence in the installed fonts before it uses the plain character (§5.3, §9.3)", (runner) => {
    const files = { "one.ttf": new OpenTypeFont({ characters: [[0x2764, 1]] }).build() };
    const width = (selector, content) => faces.glyphs(faces.beside(runner, faces.probe({ tables: { "cmap": faces.sequence(selector) } }),
        "@font-face { font-family: One; src: url(one.ttf) } a { font-family: One }", content, files))[0].width;
    Expect.near(width(0xfe0e, "\u2764\uFE0E"), 65, "the installed font has the sequence");
    Expect.near(width(0xfe0e, "\u2764"), 35, "no selector");
    // Section 9.3: selectors other than U+FE0E and U+FE0F have no effect on font selection.
    Expect.near(width(0xfe00, "\u2764\uFE00"), 35, "another selector");
});

suite.test("font-family", "shows that a character is missing when no font has it (§5.2)", (runner) => {
    // U+0378 is not assigned, so no font maps it.
    const page = runner.render({ xml: "<r><a>\u0378</a></r>", css: "a { display: block; font-family: Sans, serif }" }).page();
    assert.ok(faces.painted(page).length > 0);
});
