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

import { Expect } from "../support/Expect.mjs";
import { FeatureFont } from "../support/FeatureFont.mjs";
import { CaseRunner, SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("css-fonts-5");

suite.test("font-size-adjust", "scales the font so a metric matches the given ratio", (runner) => {
    // NotoSansMono: x height 536 and cap height 714 units in 1000.
    const size = (value) => runner.render({ xml: "<r><a>x</a></r>", css: "a { font-size-adjust: " + value + " }" }).page().find("x").size;
    Expect.near(size("none"), 20, "none");
    Expect.near(size("0.536"), 20, "the font's own ratio");
    Expect.near(size("0.268"), 10, "half");
    Expect.near(size("ex-height 0.268"), 10, "ex-height");
    Expect.near(size("cap-height 0.357"), 10, "cap-height");
    Expect.near(size("ch-width 0.3"), 10, "ch-width");
    Expect.near(size("from-font"), 20, "from-font of the first font");
    Expect.near(size("0.268; font-size-adjust: -1"), 10, "invalid value");
    Expect.near(size("0"), 0, "zero is allowed", 0.01);
});

suite.test("font-size-adjust", "measures the CJK water ideograph for ic-width and ic-height", (runner) => {
    // The ideograph is one em wide and one em high.
    for (const metric of ["ic-width", "ic-height"]) {
        const glyph = runner.render({
            xml: "<r><a>\u6C34</a></r>", css: (folder) => "@font-face { font-family: J; src: url("
                + CaseRunner.fontUrl(folder, "NotoSansCJKjp-Regular.otf") + ") } a { font-family: J; font-size-adjust: " + metric + " 0.5 }"
        }).page().of("glyph")[0];
        Expect.near(glyph.size, 10, metric);
    }
});

suite.test("font-size-adjust", "changes the used size but not the computed one", (runner) => {
    const box = runner.render({
        xml: "<r><a>x</a></r>",
        css: "a { display: block; font-size-adjust: 0.268; width: 10em; height: 5px; background-color: red }"
    }).page().box("#ff0000");
    Expect.near(box.width, 200, "em keeps the computed size");
});

suite.test("font-size-adjust", "takes the metric before the value and is inherited", (runner) => {
    const size = (css) => runner.render({ xml: "<r><a><b>x</b></a></r>", css }).page().find("x").size;
    Expect.near(size("b { font-size-adjust: cap-height from-font }"), 20, "from-font with a metric");
    Expect.near(size("b { font-size-adjust: 0.268; font-size-adjust: 0.536 ex-height }"), 10, "value before the metric is invalid");
    Expect.near(size("b { font-size-adjust: 0.268; font-size-adjust: none 0.5 }"), 10, "none takes nothing else");
    Expect.near(size("a { font-size-adjust: 0.268 }"), 10, "inherited");
});

suite.test("font-size-adjust", "gives each font its own used size, with from-font taken from the first one", (runner) => {
    // The first font has an x height of 500 units and only the letter A; the fallback has 536.
    for (const value of ["from-font", "0.5"]) {
        const page = runner.render({
            xml: "<r><a>Ab</a></r>", files: { "own.ttf": new FeatureFont().build() },
            css: "@font-face { font-family: Own; src: url(own.ttf) } a { display: block; font-family: Own, Mono; font-size-adjust: " + value + " }"
        }).page();
        const found = page.of("glyph").filter((glyph) => glyph.text.trim() !== "");
        Expect.near(found[0].size, 20, value + " first font");
        Expect.near(found[1].size, 20 * 500 / 536, value + " fallback");
    }
});

suite.test(["font-size-adjust", "@font-face / size-adjust"], "is applied after size-adjust", (runner) => {
    const glyph = runner.render({
        xml: "<r><a>x</a></r>", css: (folder) => "@font-face { font-family: H; src: url(\""
            + CaseRunner.fontUrl(folder, "NotoSansMono-VariableFont_wdth,wght.ttf") + "\"); size-adjust: 50% } "
            + "a { font-family: H; font-size-adjust: 0.536 }"
    }).page().find("x");
    // The adjusted metric is matched again, so the earlier scaling cannot be seen.
    Expect.near(glyph.width, 12, "advance");
});
