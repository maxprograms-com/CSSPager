/*******************************************************************************
 * Copyright (c) 2026 Maxprograms.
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
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ColorFont } from "../support/ColorFont.mjs";
import { Expect } from "../support/Expect.mjs";
import { FeatureFont } from "../support/FeatureFont.mjs";
import { FontContainers } from "../support/FontContainers.mjs";
import { FontTables } from "../support/FontTables.mjs";
import { CaseRunner, ROOT, SpecSuite } from "../support/SpecSuite.mjs";

const MONO = "NotoSansMono-VariableFont_wdth,wght.ttf";

class Faces {
    page(runner, faces, css, content = "<p>abc</p>") {
        return runner.render({
            xml: "<r>" + content + "</r>",
            css: (folder) => faces.map(([file, descriptors, family = "F"]) => "@font-face { font-family: " + family + "; src: url(\""
                + CaseRunner.fontUrl(folder, file) + "\"); " + descriptors + " }").join("\n") + "\np { display: block; margin: 0; font-family: F } "
                + css
        }).page();
    }

    fonts(page) {
        return page.of("glyph").filter((glyph) => glyph.text.trim() !== "").map((glyph) => glyph.font.replace(/^.*?(Noto[^,]*).*$/, "$1"));
    }

    baselines(runner, descriptors) {
        const page = this.page(runner, [["NotoSans-Regular.ttf", descriptors]], "p { line-height: normal; white-space: pre }",
            "<p>A&#10;A</p>");
        return page.lines().map((line) => line.y);
    }

    raised(runner, value, descriptors) {
        const page = this.page(runner, [[MONO, descriptors]], "b { font-variant-position: " + value + " }", "<p>x<b>#</b></p>");
        const base = page.find("x");
        const mark = page.find("#");
        return { size: mark.size, rise: base.y - mark.y };
    }

    glyph(runner, css, rules = "") {
        const font = new FeatureFont();
        const page = runner.render({
            xml: "<r><p>A</p></r>", files: { "features.ttf": font.build() },
            css: "@font-face { font-family: F; src: url(features.ttf) } " + rules + " p { display: block; font-family: F; font-size: 100px;"
                + " line-height: 100px; " + css + " }"
        }).page();
        const width = page.of("glyph")[0].width;
        return Math.round((width * 10 - 300) / 50);
    }

    layers(runner, rules, value = "--p") {
        const page = runner.render({
            xml: "<r><a>A</a></r>", files: { "layers.ttf": new ColorFont().build() },
            css: "@font-face { font-family: Layers; src: url(layers.ttf) } " + rules + " a { display: block; margin: 100px;"
                + " font-family: Layers; font-size: 100px; line-height: 100px; font-palette: " + value + " }"
        }).page();
        return [[130, 150], [170, 150]].map(([x, y]) => {
            const painted = page.colorAt(x, y);
            const glyph = page.of("glyph").filter((item) => x >= item.box.x0 && x < item.box.x1).pop();
            return painted.join() === "1,1,1" && glyph !== undefined ? glyph.color.rgb : painted;
        });
    }

    colors(found, left, right, message) {
        Expect.color(found[0], left, message + " left");
        Expect.color(found[1], right, message + " right");
    }
}

const suite = new SpecSuite("css-fonts-4-rules");
const faces = new Faces();

suite.test(["@font-face", "@font-face / font-family", "@font-face / src"], "defines a family from a file", (runner) => {
    const used = (rules, family) => faces.fonts(runner.render({
        xml: "<r><p>a</p></r>",
        css: (folder) => rules.replace("FILE", "url(\"" + CaseRunner.fontUrl(folder, "NotoSans-Italic.ttf") + "\")")
            + " p { display: block; font-family: " + family + ", Mono }"
    }).page())[0];
    assert.match(used("@font-face { font-family: \"My Face\"; src: FILE }", "\"My Face\""), /Italic/, "quoted");
    assert.match(used("@font-face { font-family: My Face; src: FILE }", "my face"), /Italic/, "unquoted, any case");
    assert.match(used("@font-face { font-family: F; src: url(missing.ttf), FILE }", "F"), /Italic/, "next source");
    assert.match(used("@font-face { font-family: F; src: url(missing.ttf) format(\"nonsense\"), FILE }", "F"), /Italic/, "unknown format");
    assert.match(used("@font-face { src: FILE }", "F"), /Mono/, "no family name");
    assert.match(used("@font-face { font-family: F }", "F"), /Mono/, "no source");
});

suite.test(["@font-face", "@font-face / src"], "parses the list of sources as section 4.3 says", (runner) => {
    const used = (body) => faces.fonts(runner.render({
        xml: "<r><p>a</p></r>",
        css: (folder) => "@font-face { font-family: F; " + body.replaceAll("FILE", CaseRunner.fontUrl(folder, "NotoSans-Italic.ttf"))
            + " } p { display: block; font-family: F, Mono }"
    }).page())[0];
    for (const hint of ["format(truetype)", "format(opentype)", "format(\"truetype\")", "format(\"truetype-variations\")"]) {
        assert.match(used("src: url(\"FILE\") " + hint), /Italic/, hint);
    }
    assert.match(used("src: url(\"FILE\") tech(features-graphite)"), /Mono/, "unsupported technology");
    assert.match(used("src: url(missing.ttf); src: url(\"FILE\")"), /Italic/, "the last descriptor wins");
    assert.match(used("src: url(\"FILE\"); src: url(missing.ttf)"), /Mono/, "the earlier descriptor is ignored");
    assert.match(used("src: url(\"FILE#NotoSans-Italic\")"), /Italic/, "PostScript name");
    assert.match(used("src: url(\"FILE#NotoSans-Bold\")"), /Mono/, "another PostScript name");
    assert.match(used("frobnicate: 1; src: url(\"FILE\")"), /Italic/, "unknown descriptor");
    assert.match(used("src: local(\"No Such Face Anywhere\"), url(\"FILE\")"), /Italic/, "a local face that is not found");
    // §4.3.1: a source that does not parse is left out of the list and the others stay.
    for (const local of ["local(inherit)", "local(serif)"]) {
        assert.match(used("src: " + local + ", url(\"FILE\")"), /Italic/, local);
    }
    assert.match(used("src: url(\"FILE#notosans-italic\")"), /Mono/, "PostScript names match exactly");
    assert.match(used("src: url(\"FILE#Noto Sans Italic\")"), /Mono/, "not a PostScript name");
});

suite.test("@font-face / src", "resolves a relative address against the style sheet that holds the rule (§4.3.2)", (runner) => {
    const imported = faces.fonts(runner.render({
        xml: "<r><p>a</p></r>", base: false,
        files: {
            "sheets/deep/faces.css": "@font-face { font-family: F; src: url(\""
                + CaseRunner.fontUrl(join(runner.folder, "0", "sheets", "deep"), "NotoSans-Italic.ttf") + "\") }"
        },
        css: "@import url(sheets/deep/faces.css); r, p { display: block } p { font-family: F }"
    }).page());
    assert.match(imported[0], /Italic/);
});

suite.test("@font-face / src", "loads data addresses, WOFF, WOFF 2.0 and one face of a collection (§4.3)", (runner) => {
    const font = new FeatureFont().build();
    const used = (files, source) => runner.render({
        xml: "<r><p>A</p></r>", files,
        css: "@font-face { font-family: F; src: " + source + " } p { display: block; font-family: F, Mono; font-size: 100px;"
            + " line-height: 100px }"
    }).page().of("glyph")[0].width;
    Expect.near(used({}, "url(\"data:font/ttf;base64," + Buffer.from(font).toString("base64") + "\")"), 35, "data address");
    for (const hint of ["", " format(woff)", " format(\"woff\")"]) {
        Expect.near(used({ "f.woff": FontContainers.woff(Buffer.from(font)) }, "url(f.woff)" + hint), 35, "woff" + hint);
    }
    for (const hint of ["", " format(woff2)", " format(\"woff2\")"]) {
        Expect.near(used({ "f.woff2": FontContainers.woff2(Buffer.from(font)) }, "url(f.woff2)" + hint), 35, "woff2" + hint);
    }
    const read = (name) => readFileSync(join(ROOT, "manual", "fonts", name));
    const collection = FontContainers.collection([read("NotoSans-Regular.ttf"), read("NotoSans-Italic.ttf")]);
    const face = (fragment) => new Set(faces.fonts(runner.render({
        xml: "<r><p>abc</p></r>", files: { "two.ttc": collection },
        css: "@font-face { font-family: F; src: url(\"two.ttc" + fragment + "\") format(collection) } p { display: block;"
            + " font-family: F, Mono }"
    }).page()));
    assert.match([...face("#NotoSans-Italic")][0], /Italic/);
    assert.match([...face("#NotoSans-Regular")][0], /Regular/);
    assert.equal(face("").size, 1, "one face of the collection");
    assert.match([...face("#NotoSans-Bold")][0], /Mono/, "not in the collection");
});

suite.test("@font-face / font-family", "takes a family name and not a generic keyword (§4.2)", (runner) => {
    const found = faces.fonts(runner.render({
        xml: "<r><p>a</p></r>",
        css: (folder) => "@font-face { font-family: serif; src: url(\"" + CaseRunner.fontUrl(folder, "NotoSans-Italic.ttf")
            + "\") } p { display: block; font-family: \"serif\", Mono }"
    }).page());
    assert.match(found[0], /Mono/);
});

suite.test(["@font-face / font-weight", "@font-face / font-style", "@font-face / font-width"],
    "rejects relative keywords and out of range values and reads the legacy width name (§4.4)", (runner) => {
        const first = (list, css) => faces.fonts(faces.page(runner, list, "p { " + css + " }"))[0];
        for (const invalid of ["bolder", "lighter", "1001", "bold bold bold"]) {
            const list = [["NotoSans-Regular.ttf", "font-weight: 600"], ["NotoSans-Bold.ttf", "font-weight: 100; font-weight: " + invalid]];
            assert.match(first(list, "font-weight: 100"), /Bold/, invalid);
        }
        const slanted = [["NotoSans-Regular.ttf", "font-style: italic; font-style: oblique 100deg"],
            ["NotoSans-Bold.ttf", "font-style: normal; font-weight: normal"]];
        assert.match(first(slanted, "font-style: italic"), /Regular/, "an angle above 90deg");
        const stretched = [["NotoSans-Regular.ttf", "font-stretch: condensed"],
            ["NotoSans-Bold.ttf", "font-stretch: expanded; font-weight: normal"]];
        assert.match(first(stretched, "font-width: condensed"), /Regular/, "condensed");
        assert.match(first(stretched, "font-width: expanded"), /Bold/, "expanded");
    });

suite.test("@font-face / unicode-range", "takes the union of a list, in digits of any case (§4.5)", (runner) => {
    const list = [["NotoSans-Regular.ttf", "font-weight: 400; unicode-range: U+0-7F"],
        ["NotoSans-Bold.ttf", "font-weight: 400; unicode-range: u+62, U+64-65, U+6a-6B"]];
    const bold = faces.fonts(faces.page(runner, list, "", "<p>abcdejk</p>")).map((name) => name.includes("Bold"));
    assert.deepEqual(bold, [false, true, false, true, true, true, true]);
});

suite.test(["@font-face / font-feature-settings", "@font-face / font-variation-settings"],
    "omit the CSS-wide keywords (§4.6)", (runner) => {
        const rules = "@font-face { font-family: G; src: url(features.ttf); font-feature-settings: \"ss01\"; font-feature-settings: inherit }";
        assert.equal(faces.glyph(runner, "font-family: G", rules), 4, "features");
        const page = faces.page(runner, [[MONO, "font-variation-settings: \"wdth\" 62.5; font-variation-settings: initial"]], "");
        assert.ok(page.find("abc").width < 33, "variations");
    });

suite.test("@font-face / font-named-instance", "matches the instance name without case, before the variation settings (§4.7)", (runner) => {
    const narrow = new FontTables(join(ROOT, "manual", "fonts", MONO)).instances().find((item) => item.coordinates.wdth < 100);
    const width = (descriptors) => faces.page(runner, [[MONO, descriptors]], "").find("abc").width;
    assert.ok(width("font-named-instance: \"" + narrow.name.toUpperCase() + "\"") < 35, "case");
    Expect.near(width("font-named-instance: \"No Such Instance\""), 36, "an unknown name is auto");
    Expect.near(width("font-named-instance: \"" + narrow.name + "\"; font-variation-settings: \"wdth\" 100"), 36, "overridden");
});

suite.test("@font-face", "uses a face at once whatever its font-display (§4.9)", (runner) => {
    for (const value of ["auto", "block", "swap", "fallback", "optional", "nonsense"]) {
        const page = faces.page(runner, [["NotoSans-Italic.ttf", "font-display: " + value]], "");
        assert.match(faces.fonts(page)[0], /Italic/, value);
    }
    const rules = "@font-feature-values F { font-display: swap; @swash { a: 1 } }";
    assert.equal(faces.glyph(runner, "font-variant-alternates: swash(a)", rules), 8, "font-display of a family (§4.9.1)");
});

suite.test("@font-face / ascent-override", "resolves percentages against the used font size (§4.11)", (runner) => {
    const page = faces.page(runner, [["NotoSans-Regular.ttf", "ascent-override: 100%; descent-override: 50%; line-gap-override: 0%"]],
        "p { font-size: 40px; line-height: normal; white-space: pre }", "<p>A&#10;A</p>");
    const found = page.lines().map((line) => line.y);
    Expect.near(found[0], 40, "ascent");
    Expect.near(found[1] - found[0], 60, "ascent and descent");
});

suite.test("@font-face / font-family", "matches names by full case folding without normalizing", (runner) => {
    const used = (declared, asked) => faces.fonts(runner.render({
        xml: "<r><p>a</p></r>",
        css: (folder) => "@font-face { font-family: \"" + declared + "\"; src: url(\"" + CaseRunner.fontUrl(folder, "NotoSans-Italic.ttf")
            + "\") } p { display: block; font-family: \"" + asked + "\", Mono }"
    }).page())[0];
    assert.match(used("Stra\u00DFe", "STRASSE"), /Italic/, "full case folding");
    assert.match(used("\u00E5", "a\u030A"), /Mono/, "no normalization");
});

suite.test(["@font-face / unicode-range", "font-family"], "gives a whole cluster to one face", (runner) => {
    const list = [["NotoSans-Regular.ttf", "font-weight: 400; unicode-range: U+61", "A"],
        ["NotoSans-Bold.ttf", "font-weight: 400", "B"]];
    const found = faces.fonts(faces.page(runner, list, "p { font-family: A, B }", "<p>a\u0301</p>"));
    assert.ok(found.length > 0 && found.every((name) => name.includes("Bold")), found.join());
});

suite.test("@font-face / font-weight", "gives the weights of the face", (runner) => {
    const list = [["NotoSans-Regular.ttf", "font-weight: 100 500"], ["NotoSans-Italic.ttf", "font-weight: 600 900"]];
    const at = (weight) => faces.fonts(faces.page(runner, list, "p { font-weight: " + weight + " }"))[0];
    assert.match(at("400"), /Regular/);
    assert.match(at("100"), /Regular/);
    assert.match(at("700"), /Italic/);
    assert.match(at("900"), /Italic/);
});

suite.test(["@font-face / font-weight", "font-weight"], "searches the weights in the order of section 5.2", (runner) => {
    const chosen = (faceWeights, weight) => {
        const files = ["NotoSans-Regular.ttf", "NotoSans-Italic.ttf", "NotoSans-Bold.ttf", "NotoSans-BoldItalic.ttf"];
        const list = faceWeights.map((value, i) => [files[i], "font-style: normal; font-weight: " + value]);
        const name = faces.fonts(faces.page(runner, list, "p { font-weight: " + weight + " }"))[0];
        return faceWeights[files.findIndex((file) => new RegExp(file.replace(".ttf", "") + "(?![A-Za-z])").test(name))];
    };
    for (const [desired, expected] of [[400, 300], [450, 300], [500, 300], [350, 300], [200, 100], [550, 600], [700, 800], [900, 800]]) {
        assert.equal(chosen([100, 300, 600, 800], desired), expected, "weight " + desired);
    }
    assert.equal(chosen([300, 500], 400), 500, "up to 500 before going down");
    assert.equal(chosen([300, 600], 500), 300, "below before above 500");
});

suite.test(["@font-face / font-width", "@font-face / font-style"], "narrows by width, then style, then weight", (runner) => {
    const first = (list, css) => faces.fonts(faces.page(runner, list, "p { " + css + " }"))[0];
    const widths = [["NotoSans-Regular.ttf", "font-width: 75%"], ["NotoSans-Italic.ttf", "font-width: 125%; font-style: normal"]];
    assert.match(first(widths, "font-width: 100%"), /Regular/, "narrower first at 100% or less");
    assert.match(first(widths, "font-width: 110%"), /Italic/, "wider first above 100%");
    const style = [["NotoSans-Bold.ttf", "font-width: condensed; font-weight: 400"],
        ["NotoSans-Italic.ttf", "font-width: normal; font-style: italic"]];
    assert.match(first(style, "font-width: condensed; font-style: italic"), /Bold/, "width before style");
    const weight = [["NotoSans-Italic.ttf", "font-style: italic; font-weight: 400"],
        ["NotoSans-Bold.ttf", "font-style: normal; font-weight: 700"]];
    assert.match(first(weight, "font-style: italic; font-weight: 700"), /Italic/, "style before weight");
});

suite.test("@font-face / font-style", "gives the style of the face", (runner) => {
    const list = [["NotoSans-Regular.ttf", "font-style: italic"], ["NotoSans-Bold.ttf", "font-style: normal; font-weight: normal"]];
    const at = (style) => faces.fonts(faces.page(runner, list, "p { font-style: " + style + " }"))[0];
    assert.match(at("italic"), /Regular/);
    assert.match(at("normal"), /Bold/);
});

suite.test("@font-face / font-width", "gives the width of the face", (runner) => {
    const list = [["NotoSans-Regular.ttf", "font-width: condensed"], ["NotoSans-Bold.ttf", "font-width: expanded; font-weight: normal"]];
    const at = (width) => faces.fonts(faces.page(runner, list, "p { font-width: " + width + " }"))[0];
    assert.match(at("condensed"), /Regular/);
    assert.match(at("expanded"), /Bold/);
});

suite.test("@font-face / font-size", "limits the sizes that use the face", (runner) => {
    const list = [["NotoSans-Regular.ttf", "font-weight: 400; font-size: 0 15"], ["NotoSans-Bold.ttf", "font-weight: 400; font-size: 16 100"]];
    const at = (size) => faces.fonts(faces.page(runner, list, "p { font-size: " + size + " }"))[0];
    assert.match(at("10px"), /Regular/);
    assert.match(at("20px"), /Bold/);
});

suite.test("@font-face / font-size", "takes one size, a range or auto", (runner) => {
    const chosen = (descriptor, size) => faces.fonts(faces.page(runner,
        [["NotoSans-Regular.ttf", "font-weight: 400; font-size: auto"], ["NotoSans-Bold.ttf", "font-weight: 400; " + descriptor]],
        "p { font-family: F; font-size: " + size + " }"))[0];
    assert.match(chosen("font-size: 20", "20px"), /Bold/, "that size");
    assert.match(chosen("font-size: 20", "21px"), /Regular/, "no other size");
    assert.match(chosen("font-size: 10 30", "25px"), /Bold/, "inside the range");
});

suite.test("@font-face / unicode-range", "limits the characters of the face", (runner) => {
    const list = [["NotoSans-Regular.ttf", "font-weight: 400; unicode-range: U+61"],
        ["NotoSans-Bold.ttf", "font-weight: 400; unicode-range: U+62-63"]];
    assert.deepEqual(faces.fonts(faces.page(runner, list, "")).map((name) => name.includes("Bold")), [false, true, true]);
    const single = faces.fonts(faces.page(runner, [list[0]], "p { font-family: F, Mono }"));
    assert.match(single[0], /NotoSans-Regular/);
    assert.match(single[1], /Mono/, "outside the range");
    const wild = faces.fonts(faces.page(runner, [["NotoSans-Regular.ttf", "unicode-range: U+00??"]], "p { font-family: F, Mono }"));
    assert.ok(wild.every((name) => name.includes("NotoSans-Regular")), "wildcard");
});

suite.test("@font-face / font-weight", "swaps the ends of a decreasing range", (runner) => {
    const list = [["NotoSans-Regular.ttf", "font-weight: 500 100"], ["NotoSans-Italic.ttf", "font-weight: 900 600"]];
    const at = (weight) => faces.fonts(faces.page(runner, list, "p { font-weight: " + weight + " }"))[0];
    assert.match(at("200"), /Regular/);
    assert.match(at("800"), /Italic/);
});

suite.test("@font-face / unicode-range", "checks the last rule first and ignores invalid ranges", (runner) => {
    const bold = (ranges) => faces.fonts(faces.page(runner, ranges.map(([file, range]) => [file, "font-weight: 400; unicode-range: " + range]),
        "p { font-family: F, Mono }")).map((name) => name.includes("Bold"));
    const overlap = [["NotoSans-Regular.ttf", "U+0-7F"], ["NotoSans-Bold.ttf", "U+62"]];
    assert.deepEqual(bold(overlap), [false, true, false], "the later rule wins where they overlap");
    assert.deepEqual(bold([["NotoSans-Bold.ttf", "U+??"]]), [true, true, true], "wildcard without a leading digit");
    // An invalid range drops the declaration, so the face covers everything.
    for (const invalid of ["U+7F-0", "U+110000", "U+??????"]) {
        assert.deepEqual(bold([["NotoSans-Bold.ttf", invalid]]), [true, true, true], invalid);
    }
});

suite.test("@font-face / font-feature-settings", "turns features on for the face", (runner) => {
    const rules = (value) => "@font-face { font-family: G; src: url(features.ttf); font-feature-settings: " + value + " }";
    assert.equal(faces.glyph(runner, "font-family: G", rules("\"ss01\"")), 4);
    assert.equal(faces.glyph(runner, "font-family: G", rules("normal")), 1);
    assert.equal(faces.glyph(runner, "font-family: G; font-feature-settings: \"ss01\" 0", rules("\"ss01\"")), 1, "the property wins");
});

suite.test(["@font-face / font-feature-settings", "@font-face / font-language-override"],
    "comes before the properties in the order of section 7.2", (runner) => {
        const rules = "@font-face { font-family: G; src: url(features.ttf); font-feature-settings: \"ss01\" }";
        assert.equal(faces.glyph(runner, "font-family: G; font-variant: normal; font-feature-settings: normal", rules), 4,
            "normal changes nothing");
        const ligatures = (css) => faces.fonts(faces.page(runner, [["NotoSans-Regular.ttf", "font-feature-settings: \"liga\" 0"]],
            "p { " + css + " }", "<p>ffi</p>")).length;
        assert.equal(ligatures("font-variant-ligatures: normal"), 3, "normal keeps the descriptor");
        assert.ok(ligatures("font-variant-ligatures: common-ligatures") < 3, "another value overrides it");
        const turkish = faces.fonts(faces.page(runner, [["NotoSans-Regular.ttf", "font-language-override: \"ENG\""]],
            "p { font-language-override: \"TRK\" }", "<p>fi</p>"));
        assert.equal(turkish.length, 2, "the property comes after the descriptor");
    });

suite.test("@font-face / font-variation-settings", "sets axes for the face", (runner) => {
    const width = (value) => faces.page(runner, [[MONO, "font-variation-settings: " + value]], "").find("abc").width;
    Expect.near(width("normal"), 36, "normal");
    assert.ok(width("\"wdth\" 62.5") < 33, "width axis");
});

suite.test("@font-face / font-named-instance", "selects a named instance", (runner) => {
    const narrow = new FontTables(join(ROOT, "manual", "fonts", MONO)).instances().find((item) => item.coordinates.wdth < 100);
    assert.ok(narrow !== undefined, "the font has a narrow instance");
    const width = (value) => faces.page(runner, [[MONO, "font-named-instance: " + value]], "").find("abc").width;
    Expect.near(width("auto"), 36, "auto");
    assert.ok(width("\"" + narrow.name + "\"") < 35, narrow.name);
});

suite.test("@font-face / font-language-override", "sets the language system of the face", (runner) => {
    const count = (value) => faces.fonts(faces.page(runner, [["NotoSans-Regular.ttf", "font-language-override: " + value]], "",
        "<p>fi</p>")).length;
    assert.equal(count("normal"), 1);
    assert.equal(count("\"TRK\""), 2);
});

suite.test("@font-face / size-adjust", "scales glyphs and metrics", (runner) => {
    const width = (value) => faces.page(runner, [[MONO, "size-adjust: " + value]], "").find("abc").width;
    Expect.near(width("100%"), 36, "initial");
    Expect.near(width("200%"), 72, "double");
    Expect.near(width("50%"), 18, "half");
    Expect.near(width("200%; size-adjust: -50%"), 72, "a negative percentage is invalid");
});

suite.test(["@font-face / size-adjust", "@font-face / ascent-override", "@font-face / descent-override"],
    "scales the overridden metrics too, without changing the font size", (runner) => {
        const found = faces.baselines(runner, "size-adjust: 50%; ascent-override: 100%; descent-override: 50%; line-gap-override: 0%");
        Expect.near(found[0], 10, "ascent");
        Expect.near(found[1] - found[0], 15, "ascent and descent");
        const em = faces.page(runner, [[MONO, "size-adjust: 50%"]], "p { width: 10em; height: 5px; background-color: red }").box("#ff0000");
        Expect.near(em.width, 200, "em is not adjusted");
    });

suite.test(["@font-face / ascent-override", "@font-face / descent-override", "@font-face / line-gap-override"],
    "accepts normal and rejects negative percentages", (runner) => {
        const plain = faces.baselines(runner, "");
        const normal = faces.baselines(runner, "ascent-override: normal; descent-override: normal; line-gap-override: normal");
        Expect.near(normal[0], plain[0], "normal ascent");
        Expect.near(normal[1], plain[1], "normal spacing");
        const kept = faces.baselines(runner, "ascent-override: 100%; ascent-override: -10%");
        Expect.near(kept[0] - plain[0], faces.baselines(runner, "ascent-override: 100%")[0] - plain[0], "the valid value stays");
    });

suite.test(["@font-face / ascent-override", "@font-face / descent-override", "@font-face / line-gap-override"],
    "replace the metrics used by line-height normal", (runner) => {
        const base = "ascent-override: 100%; descent-override: 50%; line-gap-override: 0%";
        const [first, second] = faces.baselines(runner, base);
        Expect.near(first, 20, "ascent");
        Expect.near(second - first, 30, "ascent and descent");
        const tall = faces.baselines(runner, "ascent-override: 150%; descent-override: 50%; line-gap-override: 0%");
        Expect.near(tall[0], 30, "larger ascent");
        Expect.near(tall[1] - tall[0], 40, "larger ascent spacing");
        const deep = faces.baselines(runner, "ascent-override: 100%; descent-override: 100%; line-gap-override: 0%");
        Expect.near(deep[1] - deep[0], 40, "larger descent");
        const gap = faces.baselines(runner, "ascent-override: 100%; descent-override: 50%; line-gap-override: 50%");
        Expect.near(gap[1] - gap[0], 40, "line gap");
    });

suite.test("@font-face / superscript-size-override", "sets the size of synthesized superscripts", (runner) => {
    Expect.near(faces.raised(runner, "super", "superscript-size-override: 50%").size, 10, "percentage");
    const own = new FontTables(join(ROOT, "manual", "fonts", MONO)).superscriptSize();
    Expect.near(faces.raised(runner, "super", "superscript-size-override: from-font").size, 20 * own, "from-font");
    Expect.near(faces.raised(runner, "super", "superscript-size-override: 50%; superscript-size-override: -10%").size, 10,
        "a negative size is invalid");
});

suite.test("@font-face / superscript-position-override", "raises synthesized superscripts", (runner) => {
    Expect.near(faces.raised(runner, "super", "superscript-position-override: 50%").rise, 10, "half an em up");
    Expect.near(faces.raised(runner, "super", "superscript-position-override: 25%").rise, 5, "a quarter");
});

suite.test("@font-face / subscript-size-override", "sets the size of synthesized subscripts", (runner) => {
    Expect.near(faces.raised(runner, "sub", "subscript-size-override: 50%").size, 10, "percentage");
});

suite.test("@font-face / subscript-position-override", "lowers synthesized subscripts", (runner) => {
    Expect.near(faces.raised(runner, "sub", "subscript-position-override: 50%").rise, -10, "half an em down");
});

suite.test(["@font-feature-values", "@font-feature-values / @stylistic"], "names stylistic alternates", (runner) => {
    const rules = "@font-feature-values F { @stylistic { one: 1; two: 2 } }";
    assert.equal(faces.glyph(runner, "", rules), 1, "nothing asked");
    assert.equal(faces.glyph(runner, "font-variant-alternates: stylistic(one)", rules), 2);
    assert.equal(faces.glyph(runner, "font-variant-alternates: stylistic(two)", rules), 3);
    assert.equal(faces.glyph(runner, "font-variant-alternates: stylistic(one)", "@font-feature-values Other { @stylistic { one: 1 } }"), 1,
        "another family");
    assert.equal(faces.glyph(runner, "font-variant-alternates: stylistic(none-such)", rules), 1, "unknown name");
});

suite.test("@font-feature-values / @styleset", "names stylistic sets", (runner) => {
    const rules = "@font-feature-values F { @styleset { a: 1; b: 2; z: 0 } }";
    assert.equal(faces.glyph(runner, "font-variant-alternates: styleset(a)", rules), 4);
    assert.equal(faces.glyph(runner, "font-variant-alternates: styleset(b)", rules), 5);
    assert.equal(faces.glyph(runner, "font-variant-alternates: styleset(z)", rules), 1, "0 selects nothing");
});

suite.test("@font-feature-values / @character-variant", "names character variants", (runner) => {
    const rules = "@font-feature-values F { @character-variant { a: 1; b: 1 2 } }";
    assert.equal(faces.glyph(runner, "font-variant-alternates: character-variant(a)", rules), 6);
    assert.equal(faces.glyph(runner, "font-variant-alternates: character-variant(b)", rules), 7);
});

suite.test("@font-feature-values / @swash", "names swashes", (runner) => {
    const rules = "@font-feature-values F { @swash { a: 1; b: 2 } }";
    assert.equal(faces.glyph(runner, "font-variant-alternates: swash(a)", rules), 8);
    assert.equal(faces.glyph(runner, "font-variant-alternates: swash(b)", rules), 9);
});

suite.test("@font-feature-values / @ornaments", "names ornaments", (runner) => {
    assert.equal(faces.glyph(runner, "font-variant-alternates: ornaments(a)", "@font-feature-values F { @ornaments { a: 1 } }"), 10);
});

suite.test("@font-feature-values / @annotation", "names annotation forms", (runner) => {
    assert.equal(faces.glyph(runner, "font-variant-alternates: annotation(a)", "@font-feature-values F { @annotation { a: 1 } }"), 11);
});

suite.test("@font-feature-values / @historical-forms", "is accepted beside the other blocks", (runner) => {
    const rules = "@font-feature-values F { @historical-forms { old: 1 } @swash { a: 1 } }";
    assert.equal(faces.glyph(runner, "font-variant-alternates: swash(a)", rules), 8, "the rule stays valid");
    assert.equal(faces.glyph(runner, "font-variant-alternates: historical-forms", rules), 12, "historical forms");
});

suite.test("@font-feature-values", "collects definitions across blocks and rules", (runner) => {
    const swash = (rules, name = "a") => faces.glyph(runner, "font-variant-alternates: swash(" + name + ")", rules);
    assert.equal(swash("@font-feature-values F { @swash { a: 1; a: 2 } }"), 9, "the last definition wins");
    assert.equal(swash("@font-feature-values F { @swash { b: 1 } @swash { a: 2 } }"), 9, "two blocks");
    assert.equal(swash("@font-feature-values F { @swash { a: 2 } } @font-feature-values F { @swash { b: 1 } }"), 9, "two rules");
    assert.equal(swash("@font-feature-values Other, F { @swash { a: 1 } }"), 8, "list of families");
    assert.equal(swash("@font-feature-values F { @swash { a: 1; A: 2 } }"), 8, "names are case-sensitive");
    assert.equal(swash("@font-feature-values F { @swash { a: 1; A: 2 } }", "A"), 9, "names are case-sensitive");
});

suite.test("@font-feature-values", "ignores what section 6.9 calls a syntax error", (runner) => {
    const swash = (rules) => faces.glyph(runner, "font-variant-alternates: swash(a)", rules);
    assert.equal(swash("@font-feature-values F, serif { @swash { a: 1 } }"), 1, "a generic family invalidates the rule");
    assert.equal(swash("@font-feature-values F { @swash { a: 1; a: -1 } }"), 8, "negative value");
    assert.equal(swash("@font-feature-values F { @swash { a: 1; a: 1 2 } }"), 8, "two values for a swash");
    assert.equal(swash("@font-feature-values F { annotation { x: 4 } @swash { a: 1 } }"), 8, "a block without an at-keyword");
    assert.equal(swash("@font-feature-values F { @unknown { x: 4 } @swash { a: 1 } }"), 8, "unknown at-rule");
    assert.equal(swash("@font-feature-values F { @ornaments; @swash { a: 1 } }"), 8, "incomplete definition");
    assert.equal(swash("@font-feature-values F { @swash { a: 1 } redrum }"), 8, "stray text");
    assert.equal(faces.glyph(runner, "font-variant-alternates: character-variant(a)",
        "@font-feature-values F { @character-variant { a: 1 2; a: 1 2 3 } }"), 7, "three values");
});

suite.test(["@font-feature-values / @styleset", "@font-feature-values / @character-variant"], "reads lists and large indexes",
    (runner) => {
        const sets = "@font-feature-values F { @styleset { both: 3 2; large: 100 } }";
        assert.equal(faces.glyph(runner, "font-variant-alternates: styleset(both)", sets), 5, "every listed set");
        assert.equal(faces.glyph(runner, "font-variant-alternates: styleset(large)", sets), 1, "above 99");
        assert.equal(faces.glyph(runner, "font-variant-alternates: character-variant(large)",
            "@font-feature-values F { @character-variant { large: 100 } }"), 1, "above 99");
    });

suite.test(["@font-face / font-width", "font-width"], "clamps a variation axis to the range of the descriptor", (runner) => {
    const width = (descriptors, value) => faces.page(runner, [[MONO, descriptors]], "p { font-width: " + value + " }").find("abc").width;
    Expect.near(width("font-width: 80% 100%", "62.5%"), width("", "80%"), "below the range");
    Expect.near(width("font-width: auto", "62.5%"), width("", "62.5%"), "auto does not clamp");
});

suite.test("@font-face / src", "accepts a technology it supports", (runner) => {
    const found = faces.fonts(runner.render({
        xml: "<r><p>a</p></r>",
        css: (folder) => "@font-face { font-family: F; src: url(\"" + CaseRunner.fontUrl(folder, "NotoSans-Italic.ttf")
            + "\") format(opentype) tech(features-opentype) } p { display: block; font-family: F, Mono }"
    }).page());
    assert.match(found[0], /Italic/);
});

suite.test(["@font-palette-values", "@font-palette-values / base-palette"], "starts from a palette of the font", (runner) => {
    const rule = (value) => "@font-palette-values --p { font-family: Layers; " + value + " }";
    faces.colors(faces.layers(runner, rule("")), "#ff0000", "#00ff00", "first palette by default");
    faces.colors(faces.layers(runner, rule("base-palette: 1")), "#0000ff", "#000000", "index");
    faces.colors(faces.layers(runner, rule("base-palette: 2")), "#ffff00", "#808080", "index 2");
    faces.colors(faces.layers(runner, rule("base-palette: dark")), "#0000ff", "#000000", "dark");
    faces.colors(faces.layers(runner, rule("base-palette: light")), "#ffff00", "#808080", "light");
    faces.colors(faces.layers(runner, rule("base-palette: 9")), "#ff0000", "#00ff00", "missing palette");
});

suite.test("@font-palette-values", "uses the last rule and the last descriptor, and ignores what it does not know", (runner) => {
    const rule = (body, name = "--p") => "@font-palette-values " + name + " { font-family: Layers; " + body + " }";
    faces.colors(faces.layers(runner, rule("base-palette: 2") + rule("base-palette: 1")), "#0000ff", "#000000", "last rule");
    faces.colors(faces.layers(runner, rule("base-palette: 2; base-palette: 1")), "#0000ff", "#000000", "last descriptor");
    faces.colors(faces.layers(runner, rule("frobnicate: 1; base-palette: 1")), "#0000ff", "#000000", "unknown descriptor");
    faces.colors(faces.layers(runner, rule("base-palette: 1; base-palette: -1")), "#0000ff", "#000000", "negative index");
    faces.colors(faces.layers(runner, rule("base-palette: 1", "p"), "p"), "#ff0000", "#00ff00", "the name is a dashed identifier");
    faces.colors(faces.layers(runner, rule("base-palette: var(--index)") + " :root { --index: 1 }"), "#0000ff", "#000000",
        "var() is evaluated on the root");
    faces.colors(faces.layers(runner, rule("base-palette: calc(3 - 2)")), "#0000ff", "#000000", "math functions");
    faces.colors(faces.layers(runner, rule("override-colors: 1 var(--highlight)") + " :root { --highlight: #ff00ff }"), "#ff0000", "#ff00ff",
        "var() in override-colors");
});

suite.test("@font-palette-values / font-family", "names the families of the palette", (runner) => {
    const rule = (value) => "@font-palette-values --p { " + value + " base-palette: 1 }";
    faces.colors(faces.layers(runner, rule("font-family: Other, Layers;")), "#0000ff", "#000000", "list");
    faces.colors(faces.layers(runner, rule("font-family: Other;")), "#ff0000", "#00ff00", "other family");
    faces.colors(faces.layers(runner, rule("")), "#ff0000", "#00ff00", "required");
    faces.colors(faces.layers(runner, rule("font-family: Layers, serif;")), "#ff0000", "#00ff00", "a generic family is a syntax error");
});

suite.test("@font-palette-values / override-colors", "replaces colors of the base palette", (runner) => {
    const rule = (value) => "@font-palette-values --p { font-family: Layers; " + value + " }";
    faces.colors(faces.layers(runner, rule("override-colors: 0 #ff00ff")), "#ff00ff", "#00ff00", "one");
    faces.colors(faces.layers(runner, rule("override-colors: 0 #000000, 1 #ffffff")), "#000000", "#ffffff", "two");
    faces.colors(faces.layers(runner, rule("base-palette: 1; override-colors: 1 #ff0000")), "#0000ff", "#ff0000", "on another base");
    faces.colors(faces.layers(runner, rule("override-colors: 7 #000000")), "#ff0000", "#00ff00", "index out of range");
    faces.colors(faces.layers(runner, rule("override-colors: 7 #000000, 0 #000000")), "#000000", "#00ff00", "the other entries stay");
    faces.colors(faces.layers(runner, rule("override-colors: 0 #000000, 0 #ffffff")), "#ffffff", "#00ff00", "the last key wins");
    faces.colors(faces.layers(runner, rule("override-colors: 0 oklab(0 0 0), 1 rgb(0 0 255)")), "#000000", "#0000ff", "any color space");
    faces.colors(faces.layers(runner, rule("override-colors: 1 #000000, 0 currentcolor")), "#ff0000", "#00ff00",
        "a color that is not absolute invalidates the descriptor");
});
