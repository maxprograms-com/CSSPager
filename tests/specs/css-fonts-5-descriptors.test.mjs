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
import { BaseTable } from "../support/BaseTable.mjs";
import { Expect } from "../support/Expect.mjs";
import { FontProbe } from "../support/FontProbe.mjs";
import { FontTables } from "../support/FontTables.mjs";
import { KernFont, TaggedFont } from "../support/FontVariants.mjs";
import { LayoutTable, Substitution } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { CaseRunner, ROOT, SpecSuite } from "../support/SpecSuite.mjs";

const MONO = "NotoSansMono-VariableFont_wdth,wght.ttf";
const NORMAL = "line-height: normal; white-space: pre";
const VERTICAL = "writing-mode: vertical-rl; text-orientation: upright; height: 400px; ";

class DescriptorCases {
    page(runner, faces, css, content = "<p>abc</p>") {
        return runner.render({
            xml: "<r>" + content + "</r>",
            css: (folder) => faces.map(([file, descriptors]) => "@font-face { font-family: F; src: url(\"" + CaseRunner.fontUrl(folder, file) + "\"); "
                + descriptors + " }").join("\n") + "\np { display: block; margin: 0; font-family: F } " + css
        }).page();
    }

    fonts(page) {
        return page.of("glyph").filter((glyph) => glyph.text.trim() !== "").map((glyph) => glyph.font.replace(/^.*?(Noto[^,]*).*$/, "$1"));
    }

    sized(runner, descriptors, size) {
        // The bold face is declared last, so it is taken whenever its sizes match; the regular one takes every size.
        const page = this.page(runner, [["NotoSans-Regular.ttf", "font-weight: 400; font-size: auto"], ["NotoSans-Bold.ttf", "font-weight: 400; " + descriptors]],
            "p { font-size: " + size + " }");
        return this.fonts(page)[0].includes("Bold");
    }

    baselines(runner, descriptors) {
        const page = this.page(runner, [["NotoSans-Regular.ttf", descriptors]], "p { line-height: normal; white-space: pre }", "<p>A&#10;A</p>");
        return page.lines().map((line) => line.y);
    }

    raised(runner, value, descriptors) {
        const page = this.page(runner, [[MONO, descriptors]], "b { font-variant-position: " + value + " }", "<p>x<b>#</b></p>");
        const base = page.find("x");
        const mark = page.find("#");
        return { size: mark.size, rise: base.y - mark.y };
    }

    font(options = {}) {
        // The metrics for vertical text are half an em to each side of the center.
        const maker = new OpenTypeFont();
        const { tables, ...rest } = options;
        return new OpenTypeFont({
            ...rest, tables: {
                "vhea": Buffer.concat([maker.longs(0x00010000), maker.words(500, -500, 0, 1000, 0, 0, 1000, 0, 1, 0, 0, 0, 0, 0, 0, 1)]),
                "vmtx": maker.words(1000, 100, ...Array.from({ length: 12 }, () => 100)), ...tables
            }
        });
    }

    glyphs(runner, face, css, content = "A", options = {}) {
        return probe.glyphs(runner, options.font ?? this.font(), content, css, { markup: true, face, extra: options.extra })
            .filter((glyph) => glyph.text.trim() !== "");
    }

    box(runner, face, css) {
        return probe.render(runner, this.font(), "", css + "; height: 10px; background: #ff0000", { markup: true, face }).page().box("#ff0000");
    }

    lines(runner, face, css = "") {
        const [first, second] = this.glyphs(runner, face, NORMAL + "; " + css, "A\nA");
        return { first: first.y, pitch: css.includes("vertical") ? first.x - second.x : second.y - first.y };
    }

    shifted(runner, value, face, css = "", options = {}) {
        // How far the synthesized glyph is over the base one, which is to the right in vertical lines.
        const [base, own] = this.glyphs(runner, face, css, "A<b>A</b>", { ...options, extra: "b { font-variant-position: " + value + " }" });
        return { size: own.size, width: own.width, rise: css.includes("vertical") ? own.x - base.x : base.y - own.y };
    }

    same(found, expected, message) {
        for (const key of Object.keys(expected)) {
            Expect.near(found[key], expected[key], message + " " + key);
        }
    }

    underline(runner, face, css) {
        const page = probe.render(runner, this.font({ underline: [-120, 40] }), "A", "text-decoration: underline red; text-decoration-skip-ink: none; " + css,
            { face }).page();
        const ink = page.ink("#ff0000");
        return { offset: ink.y - page.of("glyph")[0].y, height: ink.height };
    }
}

const suite = new SpecSuite("css-fonts-5-descriptors");
const cases = new DescriptorCases();
const probe = new FontProbe();

suite.test("@font-face / font-size", "limits the sizes that use the face", (runner) => {
    const list = [["NotoSans-Regular.ttf", "font-weight: 400; font-size: 0 15"], ["NotoSans-Bold.ttf", "font-weight: 400; font-size: 16 100"]];
    const at = (size) => cases.fonts(cases.page(runner, list, "p { font-size: " + size + " }"))[0];
    assert.match(at("10px"), /Regular/);
    assert.match(at("20px"), /Bold/);
});

suite.test("@font-face / font-size", "takes one size, a range or auto", (runner) => {
    assert.equal(cases.sized(runner, "font-size: 20", "20px"), true, "that size");
    assert.equal(cases.sized(runner, "font-size: 20", "21px"), false, "no other size");
    assert.equal(cases.sized(runner, "font-size: 10 30", "25px"), true, "inside the range");
    assert.equal(cases.sized(runner, "font-size: auto", "25px"), true, "auto");
    assert.equal(cases.sized(runner, "", "25px"), true, "auto is the initial value");
});

suite.test("@font-face / font-size", "includes both ends of the range, which can have decimals (§4.3)", (runner) => {
    for (const [size, expected] of [["10.5px", true], ["15.5px", true], ["13px", true], ["10px", false], ["16px", false]]) {
        assert.equal(cases.sized(runner, "font-size: 10.5 15.5", size), expected, size);
    }
});

suite.test("@font-face / font-size", "takes the ends of the range in any order, as CSS Fonts 4 (§4.4) does in the other descriptors (§4.3)", (runner) => {
    for (const [size, expected] of [["10px", true], ["20px", true], ["30px", true], ["9px", false], ["31px", false]]) {
        assert.equal(cases.sized(runner, "font-size: 30 10", size), expected, size);
    }
});

suite.test("@font-face / font-size", "is compared with the computed size, whatever its unit (§4.3)", (runner) => {
    for (const [size, expected] of [["15pt", true], ["1em", true], ["100%", true], ["x-large", false], ["20pt", false]]) {
        assert.equal(cases.sized(runner, "font-size: 20", size), expected, size);
    }
});

suite.test("@font-face / font-size", "leaves the text to the next family when no face has its size (§4.3)", (runner) => {
    const at = (size) => cases.fonts(cases.page(runner, [["NotoSans-Regular.ttf", "font-size: 20"]], "p { font-family: F, Mono; font-size: " + size + " }"))[0];
    assert.match(at("20px"), /NotoSans-Regular/);
    assert.match(at("30px"), /Mono/);
});

suite.test("@font-face / font-size", "chooses the face of each element from its own size (§4.3)", (runner) => {
    const list = [["NotoSans-Regular.ttf", "font-weight: 400; font-size: 0 15"], ["NotoSans-Bold.ttf", "font-weight: 400; font-size: 16 100"]];
    const found = cases.fonts(cases.page(runner, list, "p { font-size: 10px } b { font-size: 200% }", "<p>a<b>b</b>c</p>"));
    assert.deepEqual(found.map((name) => name.includes("Bold")), [false, true, false]);
});

suite.test("@font-face / font-size", "drops what is not auto or one or two numbers (§4.3)", (runner) => {
    for (const invalid of ["30px", "10 20 30", "auto 30", "none", "medium", "150%", "inherit", "10, 30"]) {
        const descriptors = "font-size: 20; font-size: " + invalid;
        assert.equal(cases.sized(runner, descriptors, "20px"), true, invalid + ", the earlier size");
        assert.equal(cases.sized(runner, descriptors, "30px"), false, invalid + ", another size");
    }
});

suite.test("@font-face / size-adjust", "scales glyphs and metrics", (runner) => {
    const width = (value) => cases.page(runner, [[MONO, "size-adjust: " + value]], "").find("abc").width;
    Expect.near(width("100%"), 36, "initial");
    Expect.near(width("200%"), 72, "double");
    Expect.near(width("50%"), 18, "half");
    Expect.near(width("200%; size-adjust: -50%"), 72, "a negative percentage is invalid");
});

suite.test(["@font-face / size-adjust", "@font-face / ascent-override", "@font-face / descent-override"],
    "scales the overridden metrics too, without changing the font size", (runner) => {
        const found = cases.baselines(runner, "size-adjust: 50%; ascent-override: 100%; descent-override: 50%; line-gap-override: 0%");
        Expect.near(found[0], 10, "ascent");
        Expect.near(found[1] - found[0], 15, "ascent and descent");
        const em = cases.page(runner, [[MONO, "size-adjust: 50%"]], "p { width: 10em; height: 5px; background-color: red }").box("#ff0000");
        Expect.near(em.width, 200, "em is not adjusted");
    });

suite.test("@font-face / size-adjust", "takes one percentage that is not negative (§4.4)", (runner) => {
    const width = (value) => cases.glyphs(runner, "size-adjust: 200%; size-adjust: " + value, "")[0].width;
    for (const invalid of ["normal", "auto", "0.5", "50% 50%", "1em", "inherit", "-1%"]) {
        Expect.near(width(invalid), 70, invalid);
    }
    Expect.near(width("calc(25% * 2)"), 17.5, "a math function");
    Expect.near(width("96%"), 33.6, "the value of the example in §4.5");
});

suite.test("@font-face / size-adjust", "accepts 0%, which leaves the text without a width (§4.4)", (runner) => {
    const found = cases.glyphs(runner, "size-adjust: 200%; size-adjust: 0%", "", "A<b>x</b>", { extra: "b { font-family: Mono }" });
    Expect.near(found[found.length - 1].x, 0, "place of the text that follows");
});

suite.test("@font-face / size-adjust", "scales the outlines that are painted (§4.4)", (runner) => {
    // The outline of A goes from 50 to 300 units, and from 0 to 800 over the baseline.
    for (const [value, scale] of [["100%", 1], ["50%", 0.5], ["150%", 1.5]]) {
        const ink = probe.ink(runner, cases.font(), "A", "", { face: "size-adjust: " + value });
        Expect.box(ink, { x: 5 * scale, width: 25 * scale, height: 80 * scale }, value, 0.5);
    }
});

suite.test("@font-face / size-adjust", "scales the units that come from font metrics, and not em (§4.4)", (runner) => {
    const widths = (unit) => ["", "size-adjust: 50%"].map((face) => cases.box(runner, face, "width: 1" + unit).width);
    Expect.near(widths("ex")[1], 25, "ex");
    Expect.near(widths("cap")[1], 35, "cap");
    Expect.near(widths("em")[1], 100, "em");
    const digits = cases.page(runner, [[MONO, "size-adjust: 50%"]], "p { width: 10ch; height: 5px; background-color: red }").box("#ff0000");
    Expect.near(digits.width, 60, "ch");
});

suite.test("@font-face / size-adjust", "scales the spacing of lines of a normal line-height, and not that of a number (§4.4)", (runner) => {
    cases.same(cases.lines(runner, "size-adjust: 50%"), { first: 40, pitch: 50 }, "normal");
    Expect.near(cases.lines(runner, "size-adjust: 50%", "line-height: 1.5").pitch, 150, "a number uses the computed font size");
});

suite.test("@font-face / size-adjust", "scales the position and the thickness that decorations take from the font (§4.4)", (runner) => {
    const css = "text-decoration-thickness: from-font; text-underline-position: from-font";
    cases.same(cases.underline(runner, "", css), { offset: 12, height: 4 }, "100%");
    cases.same(cases.underline(runner, "size-adjust: 50%", css), { offset: 6, height: 2 }, "50%");
    cases.same(cases.underline(runner, "size-adjust: 200%", css), { offset: 24, height: 8 }, "200%");
});

suite.test("@font-face / size-adjust", "does not change a percentage in text-underline-offset (§4.4)", (runner) => {
    const css = "text-decoration-thickness: 2px; text-underline-offset: 30%";
    cases.same(cases.underline(runner, "size-adjust: 50%", css), cases.underline(runner, "", css), "30%");
});

suite.test("@font-face / size-adjust", "scales kerning (§4.4)", (runner) => {
    // The pair A A moves 100 units closer than the advance of 350.
    const step = (face) => {
        const [first, second] = cases.glyphs(runner, face, "font-kerning: normal", "AA", { font: new KernFont() });
        return second.x - first.x;
    };
    Expect.near(step(""), 25, "100%");
    Expect.near(step("size-adjust: 50%"), 12.5, "50%");
});

suite.test("@font-face / size-adjust", "scales the baseline tables (§4.4)", (runner) => {
    const all = { usual: { features: [0] } };
    const layout = new LayoutTable({ features: [["test", [0]]], lookups: [Substitution.single({ 12: 11 })], scripts: { DFLT: all, latn: all } });
    const font = new OpenTypeFont({ tables: { "GSUB": layout.build(), "BASE": BaseTable.build({ horizontal: { latn: { hang: 700, romn: 0 } } }) } });
    const rise = (face) => {
        // Text of half the size is raised by half of the height of the baseline on which both are aligned.
        const [base, small] = cases.glyphs(runner, face, "dominant-baseline: hanging", "A<b>A</b>", { font, extra: "b { font-size: 50px }" });
        return base.y - small.y;
    };
    Expect.near(rise(""), 35, "100%", 0.4);
    Expect.near(rise("size-adjust: 50%"), 17.5, "50%", 0.4);
});

suite.test("@font-face", "applies descriptors to the glyphs of the font and not to the element (§4.1)", (runner) => {
    const found = runner.render({
        xml: "<r><a>ABA</a></r>",
        files: { "one.ttf": new OpenTypeFont({ characters: [[0x41, 1]] }).build(), "two.ttf": new OpenTypeFont({ characters: [[0x42, 1]] }).build() },
        css: "@font-face { font-family: One; src: url(one.ttf); size-adjust: 50% } @font-face { font-family: Two; src: url(two.ttf) }"
            + " a { display: block; font-family: One, Two; font-size: 100px; line-height: 100px }"
    }).page().of("glyph").map((glyph) => glyph.width);
    [17.5, 35, 17.5].forEach((expected, i) => Expect.near(found[i], expected, "glyph " + (i + 1)));
});

suite.test("@font-face / ascent-override", "resolves the percentage against the size of each element, as in the example (§4.5)", (runner) => {
    const baseline = (content) => cases.glyphs(runner, "ascent-override: 50%; descent-override: 0%; line-gap-override: 0%", "font-size: 20px; line-height: normal",
        content, { extra: "b { font-size: 150% }" })[0].y;
    Expect.near(baseline("A"), 10, "outer span");
    Expect.near(baseline("A<b>A</b>"), 15, "with the inner span");
});

suite.test(["@font-face / ascent-override", "@font-face / descent-override", "@font-face / line-gap-override", "@font-face / size-adjust"],
    "match the metrics of another font, as in the example (§4.5)", (runner) => {
        const found = cases.lines(runner, "ascent-override: 125%; descent-override: 25%; line-gap-override: 0%; size-adjust: 96%");
        cases.same(found, { first: 120, pitch: 144 }, "normal line-height");
    });

suite.test(["@font-face / ascent-override", "@font-face / descent-override", "font-size-adjust"],
    "resolve percentages against the font size after its adjustment (§4.5)", (runner) => {
        // The x height of the font is 0.5em, so its used size is half of the computed one.
        const found = cases.lines(runner, "ascent-override: 100%; descent-override: 50%; line-gap-override: 0%", "font-size-adjust: 0.25");
        cases.same(found, { first: 50, pitch: 75 }, "normal line-height");
    });

suite.test(["@font-face / ascent-override", "@font-face / descent-override", "@font-face / line-gap-override"],
    "move the baseline but change neither a numeric line-height nor relative lengths (§4.5)", (runner) => {
        for (const [ascent, descent, first] of [[100, 0, 100], [50, 50, 50], [20, 80, 20]]) {
            const face = "ascent-override: " + ascent + "%; descent-override: " + descent + "%; line-gap-override: 90%";
            cases.same(cases.lines(runner, face, "line-height: 1"), { first, pitch: 100 }, ascent + "% and " + descent + "%");
            Expect.near(cases.box(runner, face, "width: 1ex").width, 50, "ex");
            Expect.near(cases.box(runner, face, "width: 1em").width, 100, "em");
        }
    });

suite.test(["@font-face / ascent-override", "@font-face / descent-override", "@font-face / line-gap-override"],
    "use the first of two values in horizontal text (§4.5)", (runner) => {
        const found = cases.lines(runner, "ascent-override: 100% 10%; descent-override: 50% 10%; line-gap-override: 0% 10%");
        cases.same(found, { first: 100, pitch: 150 }, "two percentages");
        const plain = cases.lines(runner, "");
        cases.same(cases.lines(runner, "ascent-override: normal 300%; descent-override: normal 300%; line-gap-override: normal 300%"), plain, "normal first");
    });

suite.test(["@font-face / ascent-override", "@font-face / descent-override", "@font-face / line-gap-override"],
    "use the second value in upright vertical text, normal if it is omitted (§4.5)", (runner) => {
        const pitch = (face) => cases.lines(runner, face, VERTICAL).pitch;
        Expect.near(pitch("ascent-override: 10% 80%; descent-override: 10% 70%; line-gap-override: 10% 0%"), 150, "ascent and descent");
        Expect.near(pitch("ascent-override: 10% 80%; descent-override: 10% 70%; line-gap-override: 10% 25%"), 175, "line gap");
        Expect.near(pitch("ascent-override: 300%; descent-override: 300%; line-gap-override: 300%"), pitch(""), "omitted");
    });

suite.test(["@font-face / ascent-override", "@font-face / descent-override", "@font-face / line-gap-override"],
    "use the first value in vertical text that is set sideways (§4.5)", (runner) => {
        const css = "writing-mode: vertical-rl; text-orientation: sideways; height: 400px";
        Expect.near(cases.lines(runner, "ascent-override: 60% 10%; descent-override: 30% 10%; line-gap-override: 0% 10%", css).pitch, 90);
    });

suite.test(["@font-face / ascent-override", "@font-face / descent-override", "@font-face / line-gap-override"],
    "drop what is not one or two of normal and percentages from 0 (§4.5)", (runner) => {
        const valid = "ascent-override: 100%; descent-override: 50%; line-gap-override: 20%";
        for (const name of ["ascent-override", "descent-override", "line-gap-override"]) {
            for (const invalid of ["-10%", "70% -10%", "auto", "0.7", "70px", "70% 70% 70%", "from-font", "70%, 70%"]) {
                Expect.near(cases.lines(runner, valid + "; " + name + ": " + invalid).pitch, 170, name + ": " + invalid);
            }
        }
    });

suite.test("@font-face / superscript-size-override", "sets the size of synthesized superscripts", (runner) => {
    Expect.near(cases.raised(runner, "super", "superscript-size-override: 50%").size, 10, "percentage");
    const own = new FontTables(join(ROOT, "manual", "fonts", MONO)).superscriptSize();
    Expect.near(cases.raised(runner, "super", "superscript-size-override: from-font").size, 20 * own, "from-font");
    Expect.near(cases.raised(runner, "super", "superscript-size-override: 50%; superscript-size-override: -10%").size, 10,
        "a negative size is invalid");
});

suite.test("@font-face / superscript-position-override", "raises synthesized superscripts", (runner) => {
    Expect.near(cases.raised(runner, "super", "superscript-position-override: 50%").rise, 10, "half an em up");
    Expect.near(cases.raised(runner, "super", "superscript-position-override: 25%").rise, 5, "a quarter");
});

suite.test("@font-face / subscript-size-override", "sets the size of synthesized subscripts", (runner) => {
    Expect.near(cases.raised(runner, "sub", "subscript-size-override: 50%").size, 10, "percentage");
});

suite.test("@font-face / subscript-position-override", "lowers synthesized subscripts", (runner) => {
    Expect.near(cases.raised(runner, "sub", "subscript-position-override: 50%").rise, -10, "half an em down");
});

suite.test(["@font-face / superscript-position-override", "@font-face / subscript-position-override"], "take negative percentages (§4.6)", (runner) => {
    Expect.near(cases.shifted(runner, "super", "superscript-position-override: -40%").rise, -40, "a superscript goes down");
    Expect.near(cases.shifted(runner, "sub", "subscript-position-override: -40%").rise, 40, "a subscript goes up");
});

suite.test(["@font-face / superscript-size-override", "@font-face / superscript-position-override", "@font-face / subscript-size-override",
    "@font-face / subscript-position-override"], "belong to superscripts or to subscripts only (§4.6)", (runner) => {
    const face = "superscript-size-override: 40%; superscript-position-override: 60%; subscript-size-override: 70%; subscript-position-override: 20%";
    cases.same(cases.shifted(runner, "super", face), { size: 40, rise: 60 }, "super");
    cases.same(cases.shifted(runner, "sub", face), { size: 70, rise: -20 }, "sub");
    cases.same(cases.shifted(runner, "normal", face), { size: 100, rise: 0 }, "normal");
});

suite.test(["@font-face / superscript-size-override", "@font-face / superscript-position-override", "@font-face / subscript-size-override",
    "@font-face / subscript-position-override"], "use the first of two values in horizontal text (§4.6)", (runner) => {
    const both = (name) => name + "-size-override: 50% 25%; " + name + "-position-override: 40% 10%";
    cases.same(cases.shifted(runner, "super", both("superscript")), { size: 50, rise: 40 }, "super");
    cases.same(cases.shifted(runner, "sub", both("subscript")), { size: 50, rise: -40 }, "sub");
});

suite.test(["@font-face / superscript-size-override", "@font-face / superscript-position-override", "@font-face / subscript-size-override",
    "@font-face / subscript-position-override"], "use the second value in upright vertical text, the first if it is omitted (§4.6)", (runner) => {
    for (const [value, name, sign] of [["super", "superscript", 1], ["sub", "subscript", -1]]) {
        const at = (size, position) => cases.shifted(runner, value, name + "-size-override: " + size + "; " + name + "-position-override: " + position, VERTICAL);
        const near = at("50% 25%", "0% 10%");
        const far = at("50% 25%", "0% 30%");
        Expect.near(near.size, 25, value + " size");
        // The glyphs have the same size, so only the offsets tell their places apart.
        Expect.near(far.rise - near.rise, 20 * sign, value + " offset");
        cases.same(at("25%", "30%"), { size: far.size, rise: far.rise }, value + " with one value");
    }
});

suite.test(["@font-face / superscript-size-override", "@font-face / superscript-position-override", "@font-face / subscript-size-override",
    "@font-face / subscript-position-override"], "are normal at first and when the font lacks the metric of from-font (§4.6)", (runner) => {
    const all = (value) => ["superscript-size", "superscript-position", "subscript-size", "subscript-position"].map((name) => name + "-override: " + value).join("; ");
    const font = cases.font({ tables: { "OS/2": undefined } });
    for (const value of ["super", "sub"]) {
        const { size, rise } = cases.shifted(runner, value, all("normal"));
        cases.same(cases.shifted(runner, value, ""), { size, rise }, value + " without descriptors");
        const own = cases.shifted(runner, value, all("normal"), "", { font });
        cases.same(cases.shifted(runner, value, all("from-font"), "", { font }), { size: own.size, rise: own.rise }, value + " without the metrics");
    }
});

suite.test(["@font-face / superscript-size-override", "@font-face / superscript-position-override", "@font-face / subscript-size-override",
    "@font-face / subscript-position-override"], "drop what their grammar does not have (§4.6)", (runner) => {
    for (const [value, name, sign] of [["super", "superscript", 1], ["sub", "subscript", -1]]) {
        const valid = name + "-size-override: 50%; " + name + "-position-override: 40%; ";
        for (const invalid of ["auto", "0.7", "70px", "70% 70% 70%", "none", "70%, 70%"]) {
            cases.same(cases.shifted(runner, value, valid + name + "-size-override: " + invalid + "; " + name + "-position-override: " + invalid),
                { size: 50, rise: 40 * sign }, value + " " + invalid);
        }
        Expect.near(cases.shifted(runner, value, valid + name + "-size-override: 70% -10%").size, 50, value + " with a negative second size");
    }
});

suite.test(["@font-face / superscript-size-override", "@font-face / superscript-position-override", "@font-face / size-adjust"],
    "are scaled by size-adjust (§4.4, §4.6)", (runner) => {
        const found = cases.shifted(runner, "super", "superscript-size-override: 50%; superscript-position-override: 40%; size-adjust: 50%");
        cases.same(found, { width: 8.75, rise: 20 }, "half of each");
    });

suite.test(["@font-face / superscript-position-override", "@font-face / superscript-size-override", "font-size-adjust"],
    "resolve percentages against the used font size (§4.6)", (runner) => {
        const found = cases.shifted(runner, "super", "superscript-size-override: 50%; superscript-position-override: 40%", "font-size-adjust: 0.25");
        cases.same(found, { size: 25, rise: 20 }, "used size of 50px");
    });

suite.test(["@font-face / superscript-size-override", "@font-face / superscript-position-override"], "apply to synthesized glyphs only (§4.6)", (runner) => {
    const face = "superscript-size-override: 50%; superscript-position-override: 40%";
    const real = cases.shifted(runner, "super", face, "", { font: new TaggedFont("sups") });
    cases.same(real, { size: 100, width: 50, rise: 0 }, "a font with superscripts of its own");
    cases.same(cases.shifted(runner, "super", face, "font-synthesis-position: none"), { size: 100, rise: 0 }, "without synthesis");
});
