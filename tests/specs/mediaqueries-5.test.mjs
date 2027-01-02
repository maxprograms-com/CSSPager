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
import { SpecSuite } from "../support/SpecSuite.mjs";

class Media {
    matching(runner, queries, rules = "") {
        // One run answers all the queries, so each one has its own element.
        const page = runner.render({
            xml: "<r>" + queries.map((query, i) => "<q" + i + ">x</q" + i + ">").join("") + "</r>",
            css: rules + " " + queries.map((query, i) => "q" + i + " { display: block } @media " + query + " { q" + i + " { color: red } }")
                .join(" ")
        }).page();
        return page.lines().map((line) => line.glyphs[0].color.rgb[0] === 1);
    }

    check(runner, cases, rules) {
        const results = this.matching(runner, cases.map(([query]) => query), rules);
        cases.forEach(([query, expected], i) => assert.equal(results[i], expected, "@media " + query));
    }

    keywords(runner, feature, values, current) {
        this.check(runner, values.map((value) => ["(" + feature + ": " + value + ")", value === current]));
    }
}

const suite = new SpecSuite("mediaqueries-5");
const media = new Media();

suite.test("@media", "matches media types and boolean combinations", (runner) => {
    media.check(runner, [["print", true], ["all", true], ["screen", false], ["not screen", true], ["not print", false], ["only print", true],
        ["screen, print", true], ["speech", false], ["print and (color)", true], ["screen and (color)", false], ["(color) and (grid)", false],
        ["(color) or (grid)", true], ["not (grid)", true], ["((color) or (grid)) and (not (hover))", true], ["(nonsense)", false],
        ["not (nonsense)", false], ["(color) and (grid) or (color)", false], ["not all and (grid)", true]]);
});

suite.test("@media", "evaluates unknown terms with three-valued logic", (runner) => {
    media.check(runner, [["not unknown", true], ["unknown", false], ["(nonsense) or (color)", true], ["(nonsense) and (color)", false],
        ["not ((nonsense) and (grid))", true], ["not ((nonsense) or (color))", false], ["not ((nonsense) and (color))", false],
        ["not (color: 20example)", false], ["not (min-orientation: portrait)", false], ["not (width: 2)", false],
        ["not func(color)", false], ["(color) or func(x)", true], ["(max-weight: 3kg) and (color), (color)", true]]);
});

suite.test("@media", "turns a malformed query into not all", (runner) => {
    media.check(runner, [["(color) and (grid) or (color)", false], ["not (grid) and (color)", false],
        ["print and (color) or (color)", false], ["or and (color)", false], ["not layer", false], ["&test, print", true],
        ["(color) (grid), all", true], ["PRINT AND (COLOR)", true], ["ONLY Print", true], ["only screen", false],
        ["(600px < width > 500px)", false], ["(width < = 900px)", false], ["(900px > width > 600px)", true],
        ["(width = 210mm)", true]]);
});

suite.test("@media", "recognizes the deprecated media types and matches nothing with them", (runner) => {
    const cases = [];
    for (const type of ["tty", "tv", "projection", "handheld", "braille", "embossed", "aural", "speech"]) {
        cases.push([type, false], ["not " + type, true]);
    }
    media.check(runner, cases);
});

suite.test("@media", "negates an unknown media type and recovers at top level commas", (runner) => {
    media.check(runner, [["unknown", false], ["not unknown", true], ["(example, all,), speech", false], ["(example, all,), print", true],
        ["&test, speech", false]]);
});

suite.test("@media", "rejects min- and max- on discrete features and in a boolean context", (runner) => {
    media.check(runner, [["not (min-grid: 1)", false], ["(min-grid: 0)", false], ["not (min-width)", false], ["(max-color)", false],
        ["not (max-color)", false]]);
});

suite.test("@media", "groups and and or only with parentheses", (runner) => {
    media.check(runner, [["((grid) and (hover)) or (color)", true], ["(grid) and ((hover) or (color))", false],
        ["not ((nonsense) or (grid))", false], ["(update: fast) or (update: slow)", false], ["(color > 0)", true],
        ["(700px < width)", true], ["(400px <= width <= 700px)", false], ["(900px >= width > 600px)", true],
        ["(210mm >= width)", true]]);
});

suite.test(["@media / width", "@media / color"], "are false in the negative range", (runner) => {
    media.check(runner, [["(width: -1px)", false], ["not (width: -1px)", true], ["(width < -1px)", false], ["(width <= -1px)", false],
        ["(width > -1px)", true], ["(min-width: -1px)", true], ["(max-width: -1px)", false], ["(height >= -1px)", true],
        ["(color: -1)", false], ["(color > -1)", true]]);
});

suite.test("@custom-media", "is a syntax error outside a boolean context", (runner) => {
    media.check(runner, [["(--yes > 1)", false], ["not (--yes > 1)", false], ["(--self)", false], ["not (--self)", false],
        ["(--yes) and (color)", true]], "@custom-media --yes true; @custom-media --self (--self);");
});

suite.test(["@media / width", "@media / height"], "take relative units from initial values and accept math", (runner) => {
    media.check(runner, [["(min-width: 49em)", true], ["(min-width: 50em)", false], ["(min-width: 49rem)", true],
        ["(min-width: calc(200mm + 5mm))", true], ["(min-height: calc(298mm))", false]], "r { font-size: 100px }");
});

suite.test(["@media / width", "@media / device-width"], "describe the default page width, not the @page size", (runner) => {
    const cases = [];
    for (const name of ["width", "device-width"]) {
        cases.push(["(" + name + ": 210mm)", true], ["(min-" + name + ": 211mm)", false], ["(max-" + name + ": 210mm)", true],
            ["(" + name + " > 700px)", true], ["(" + name + " <= 400px)", false], ["(600px < " + name + " < 900px)", true],
            ["(" + name + ")", true]);
    }
    media.check(runner, cases);
});

suite.test(["@media / height", "@media / device-height"], "describe the default page height", (runner) => {
    const cases = [];
    for (const name of ["height", "device-height"]) {
        cases.push(["(" + name + ": 297mm)", true], ["(min-" + name + ": 298mm)", false], ["(max-" + name + ": 297mm)", true],
            ["(" + name + " >= 11in)", true]);
    }
    media.check(runner, cases);
});

suite.test(["@media / aspect-ratio", "@media / device-aspect-ratio"], "compare the ratio of the page", (runner) => {
    const cases = [];
    for (const name of ["aspect-ratio", "device-aspect-ratio"]) {
        cases.push(["(" + name + ": 210/297)", true], ["(min-" + name + ": 1/1)", false], ["(max-" + name + ": 1/1)", true],
            ["(" + name + " > 1/2)", true]);
    }
    media.check(runner, cases);
});

suite.test("@media / orientation", "is portrait", (runner) => {
    media.keywords(runner, "orientation", ["portrait", "landscape"], "portrait");
});

suite.test("@media / resolution", "is infinite for vector output", (runner) => {
    media.check(runner, [["(resolution: infinite)", true], ["(min-resolution: 300dpi)", true], ["(max-resolution: 300dpi)", false],
        ["(resolution: 96dpi)", false], ["(resolution)", true]]);
});

suite.test("@media / color", "has 8 bits for each component", (runner) => {
    media.check(runner, [["(color)", true], ["(color: 8)", true], ["(min-color: 9)", false], ["(color > 1)", true]]);
});

suite.test(["@media / color-index", "@media / monochrome", "@media / grid"], "are zero", (runner) => {
    const cases = [];
    for (const name of ["color-index", "monochrome", "grid"]) {
        cases.push(["(" + name + ")", false], ["(" + name + ": 0)", true], ["(" + name + ": 1)", false]);
    }
    media.check(runner, cases);
});

suite.test(["@media / horizontal-viewport-segments", "@media / vertical-viewport-segments"], "are one", (runner) => {
    const cases = [];
    for (const name of ["horizontal-viewport-segments", "vertical-viewport-segments"]) {
        cases.push(["(" + name + ": 1)", true], ["(" + name + ": 2)", false], ["(min-" + name + ": 1)", true]);
    }
    media.check(runner, cases);
});

suite.test(["@media / hover", "@media / any-hover"], "no device can hover", (runner) => {
    media.keywords(runner, "hover", ["none", "hover"], "none");
    media.keywords(runner, "any-hover", ["none", "hover"], "none");
    media.check(runner, [["(hover)", false], ["(any-hover)", false]]);
});

suite.test(["@media / pointer", "@media / any-pointer"], "there is no pointing device", (runner) => {
    media.keywords(runner, "pointer", ["none", "coarse", "fine"], "none");
    media.keywords(runner, "any-pointer", ["none", "coarse", "fine"], "none");
    media.check(runner, [["(pointer)", false], ["(any-pointer)", false]]);
});

suite.test("@media / update", "a PDF does not update", (runner) => {
    media.keywords(runner, "update", ["none", "slow", "fast"], "none");
    media.check(runner, [["(update)", false]]);
});

suite.test("@media / overflow-block", "is paged", (runner) => {
    media.keywords(runner, "overflow-block", ["none", "scroll", "paged"], "paged");
    media.check(runner, [["(overflow-block)", true]]);
});

suite.test("@media / overflow-inline", "is none", (runner) => {
    media.keywords(runner, "overflow-inline", ["none", "scroll"], "none");
    media.check(runner, [["(overflow-inline)", false]]);
});

suite.test("@media / scripting", "is none", (runner) => {
    media.keywords(runner, "scripting", ["none", "initial-only", "enabled"], "none");
});

suite.test("@media / scan", "does not apply to print", (runner) => {
    media.keywords(runner, "scan", ["interlace", "progressive"], undefined);
});

suite.test("@media / display-mode", "no display mode applies", (runner) => {
    media.keywords(runner, "display-mode", ["fullscreen", "standalone", "minimal-ui", "browser", "picture-in-picture"], undefined);
});

suite.test(["@media / color-gamut", "@media / video-color-gamut"], "are srgb", (runner) => {
    media.keywords(runner, "color-gamut", ["srgb", "p3", "rec2020"], "srgb");
    media.keywords(runner, "video-color-gamut", ["srgb", "p3", "rec2020"], "srgb");
});

suite.test(["@media / dynamic-range", "@media / video-dynamic-range"], "are standard", (runner) => {
    media.keywords(runner, "dynamic-range", ["standard", "high"], "standard");
    media.keywords(runner, "video-dynamic-range", ["standard", "high"], "standard");
});

suite.test("@media / environment-blending", "is opaque", (runner) => {
    media.keywords(runner, "environment-blending", ["opaque", "additive", "subtractive"], "opaque");
});

suite.test(["@media / forced-colors", "@media / inverted-colors", "@media / nav-controls"], "are none", (runner) => {
    media.keywords(runner, "forced-colors", ["none", "active"], "none");
    media.keywords(runner, "inverted-colors", ["none", "inverted"], "none");
    media.keywords(runner, "nav-controls", ["none", "back"], "none");
    media.check(runner, [["(forced-colors)", false], ["(inverted-colors)", false], ["(nav-controls)", false]]);
});

suite.test("@media / prefers-color-scheme", "is light", (runner) => {
    media.keywords(runner, "prefers-color-scheme", ["light", "dark"], "light");
});

suite.test("@media / prefers-contrast", "has no preference", (runner) => {
    media.keywords(runner, "prefers-contrast", ["no-preference", "less", "more", "custom"], "no-preference");
    media.check(runner, [["(prefers-contrast)", false]]);
});

suite.test(["@media / prefers-reduced-data", "@media / prefers-reduced-motion", "@media / prefers-reduced-transparency"], "have no preference",
    (runner) => {
        for (const name of ["prefers-reduced-data", "prefers-reduced-motion", "prefers-reduced-transparency"]) {
            media.keywords(runner, name, ["no-preference", "reduce"], "no-preference");
            media.check(runner, [["(" + name + ")", false]]);
        }
    });

suite.test("@media / shape", "is rect", (runner) => {
    media.keywords(runner, "shape", ["rect", "round"], "rect");
});

suite.test("@media", "negates the whole query and accepts only before a media type", (runner) => {
    media.check(runner, [["", true], ["not screen and (color)", true], ["not print and (color)", false], ["only screen and (color)", false],
        ["only print and (color)", true], ["only (color)", false], ["not only print", false], ["not and", false], ["not or", false],
        ["not only", false]]);
});

suite.test("@media", "needs white space after keywords and follows the grammar of conditions", (runner) => {
    media.check(runner, [["not(color)", false], ["(color) and(color)", false], ["(color)and (color)", true], ["((color))", true],
        ["not (not (color))", true], ["not not (color)", false], ["(color) or (foo bar)", true], ["not (foo bar)", false],
        ["(MIN-WIDTH: 100PX)", true], ["(Orientation: PORTRAIT)", true]]);
});

suite.test("@media", "evaluates comparisons with the value on either side", (runner) => {
    media.check(runner, [["(700px >= width)", false], ["(800px >= width)", true], ["(800px = width)", false],
        ["(400px = width = 700px)", false], ["not (400px = width = 700px)", false], ["(grid = 0)", false], ["not (grid = 0)", false]]);
});

suite.test(["@media / grid", "@media / width", "@media / orientation"], "is unknown for a value outside the feature syntax", (runner) => {
    media.check(runner, [["(grid: -0)", true], ["(grid: 2)", false], ["not (grid: 2)", false], ["not (width: portrait)", false],
        ["not (orientation: 1)", false]]);
});

suite.test("@media / resolution", "treats infinite as larger than any resolution", (runner) => {
    media.check(runner, [["(resolution > 1000dpi)", true], ["(resolution >= 2dppx)", true], ["(min-resolution: 118dpcm)", true],
        ["(resolution <= 1000dpi)", false], ["not (resolution: -300dpi)", true], ["(resolution > -300dpi)", true],
        ["(resolution < -300dpi)", false]]);
});

suite.test(["@media / color-index", "@media / monochrome", "@media / horizontal-viewport-segments",
    "@media / vertical-viewport-segments"], "are false in the negative range", (runner) => {
    media.check(runner, [["(color-index: -1)", false], ["(color-index > -1)", true], ["(monochrome: -1)", false],
        ["(monochrome >= -1)", true], ["(horizontal-viewport-segments: -1)", false], ["(vertical-viewport-segments > -1)", true]]);
});

suite.test(["@media / color", "@media / color-index", "@media / monochrome", "@media / width", "@media / height",
    "@media / horizontal-viewport-segments"], "answer the examples of the specification", (runner) => {
    media.check(runner, [["(color >= 8)", true], ["(min-color: 1)", true], ["(color-index >= 1)", false], ["(min-color-index: 256)", false],
        ["(monochrome >= 2)", false], ["print and (min-width: 25cm)", false], ["(min-width: 20em)", true],
        ["not (width <= -100px)", true], ["(height > -100px)", true],
        ["(horizontal-viewport-segments: 2) and (vertical-viewport-segments: 1)", false]]);
});

suite.test("@media / aspect-ratio", "accepts a ratio with spaces or as a single number", (runner) => {
    media.check(runner, [["(aspect-ratio: 210 / 297)", true], ["(aspect-ratio > 0.5)", true], ["(aspect-ratio < 0.5)", false]]);
});

suite.test(["@media / color-gamut", "@media / dynamic-range"], "are true in a boolean context", (runner) => {
    media.check(runner, [["(color-gamut)", true], ["(dynamic-range)", true]]);
});

suite.test("@media", "ends the rule at a semicolon", (runner) => {
    const page = runner.render({
        xml: "<r><q>x</q><s>y</s></r>",
        css: "q, s { display: block } @media test;,all { q { color: red } } s { color: red }"
    }).page();
    assert.deepEqual(page.lines().map((line) => line.glyphs[0].color.rgb[0] === 1), [false, true]);
});

suite.test("@media", "gives an unclosed parenthesis the rest of the style sheet", (runner) => {
    const page = runner.render({
        xml: "<r><q>x</q><s>y</s></r>",
        css: "q, s { display: block } @media (example, print { q { color: red } } s { color: red }"
    }).page();
    assert.deepEqual(page.lines().map((line) => line.glyphs[0].color.rgb[0] === 1), [false, false]);
});

suite.test("@custom-media", "is false when its list does not match and needs a dashed name", (runner) => {
    media.check(runner, [["(--u)", false], ["not (--u)", true], ["(bad)", false], ["not (bad)", false]],
        "@custom-media --u (--nothing); @custom-media bad true;");
});

suite.test("@custom-media", "names a media query", (runner) => {
    const rules = "@custom-media --yes true; @custom-media --no false; @custom-media --paged (overflow-block: paged); "
        + "@custom-media --list screen, print; @custom-media --nested (--paged) and (--yes); @custom-media --twice false; "
        + "@custom-media --twice true; @custom-media --a (--b); @custom-media --b (--a);";
    media.check(runner, [["(--yes)", true], ["(--no)", false], ["not (--no)", true], ["(--paged)", true], ["(--list)", true],
        ["(--nested)", true], ["(--twice)", true], ["(--unknown)", false], ["not (--unknown)", false], ["(--a)", false],
        ["not (--a)", false], ["not (--yes: 1)", false], ["(--no), (--yes)", true]], rules);
});

suite.test("@custom-media", "is evaluated as a whole, not substituted as text", (runner) => {
    media.check(runner, [["(--modern) and (width > 1024px)", false], ["(--modern) and (width > 500px)", true],
        ["not (--modern)", false], ["(--narrow)", false], ["(--wide)", true]],
        "@custom-media --modern (color), (hover); @custom-media --narrow (max-width: 30em); "
        + "@custom-media --wide (min-width: 30em);");
});
