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

import { BaseTable } from "../support/BaseTable.mjs";
import { Expect } from "../support/Expect.mjs";
import { FontProbe } from "../support/FontProbe.mjs";
import { LayoutTable, Packed, Substitution } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { VariationTables } from "../support/VariationTables.mjs";

class BaselineCases {
    font(base, options = {}) {
        // The scripts of BASE have to be scripts of GSUB or GPOS as well.
        const all = { usual: { features: [0] } };
        const { tables, ...rest } = options;
        const layout = new LayoutTable({
            features: [["test", [0]]], lookups: [Substitution.single({ 12: 11 })], scripts: { DFLT: all, latn: all, dev2: all, deva: all }
        });
        return new OpenTypeFont({ ...rest, tables: { "GSUB": layout.build(), ...(base === undefined ? {} : { "BASE": BaseTable.build(base) }), ...tables } });
    }

    coordinate(runner, font, baseline, css = "", letter = "A") {
        // Text of half the size is raised by half of the height of the baseline on which both are aligned.
        const glyphs = probe.glyphs(runner, font, letter + "<b>" + letter + "</b>", "dominant-baseline: " + baseline + "; " + css,
            { markup: true, extra: "b { font-size: 50px }" });
        return (glyphs[0].y - glyphs[1].y) * 20;
    }

    height(runner, font, edge) {
        const page = probe.render(runner, font, "A", "text-box: trim-both " + edge + "; background: #ff0000").page();
        return page.box("#ff0000").height * 10;
    }
}

const suite = new SpecSuite("opentype-base");
const cases = new BaselineCases();
const probe = new FontProbe();

suite.test("Baseline tags", "give the hanging, ideographic and mathematical baselines", (runner) => {
    const font = cases.font({ horizontal: { latn: { hang: 700, ideo: -140, math: 260, romn: 0 } } });
    for (const [baseline, expected] of [["hanging", 700], ["ideographic", -140], ["mathematical", 260], ["alphabetic", 0]]) {
        Expect.near(cases.coordinate(runner, font, baseline), expected, baseline, 4);
    }
});

suite.test("BaseScriptList", "has the baselines of each script", (runner) => {
    const font = cases.font({ horizontal: { deva: { hang: 600, romn: 0 }, latn: { hang: 760, romn: 0 } } }, { characters: [[0x41, 1], [0x905, 2]] });
    Expect.near(cases.coordinate(runner, font, "hanging"), 760, "Latin", 4);
    Expect.near(cases.coordinate(runner, font, "hanging", "", "\u0905"), 600, "Devanagari", 4);
});

suite.test("BaseCoord", "is read in its three formats", (runner) => {
    for (const [message, item] of [["format 1", 640], ["format 2", { value: 640, point: [1, 2] }], ["format 3", { value: 640, index: null }]]) {
        Expect.near(cases.coordinate(runner, cases.font({ horizontal: { latn: { hang: item, romn: 0 } } }), "hanging"), 640, message, 4);
    }
});

suite.test("BaseCoord", "varies with the store of the table", (runner) => {
    const store = VariationTables.store(1, [[[0, 1, 1]]], [{ used: [0], rows: [[0], [-200]] }]);
    const font = cases.font({ horizontal: { latn: { hang: { value: 700, index: VariationTables.index(0, 1) }, romn: 0 } }, store },
        { tables: { "fvar": VariationTables.fvar([["AAAA", 0, 0, 100]]) } });
    for (const [value, expected] of [[0, 700], [50, 600], [100, 500]]) {
        Expect.near(cases.coordinate(runner, font, "hanging", "font-variation-settings: \"AAAA\" " + value), expected, "axis at " + value, 4);
    }
});

suite.test("Ideographic em-box", "goes from ideo to idtp, or one em up from ideo, and has its center halfway", (runner) => {
    const at = (values) => cases.font({ horizontal: { latn: values } });
    for (const [message, values, bottom, top] of [["both tags", { ideo: -180, idtp: 700 }, -180, 700], ["ideo alone", { ideo: -100 }, -100, 900]]) {
        Expect.near(cases.coordinate(runner, at(values), "central"), (bottom + top) / 2, message + ", center", 4);
        Expect.near(cases.height(runner, at(values), "ideographic"), top - bottom, message + ", height", 4);
    }
});

suite.test("Ideographic em-box", "comes from the typographic metrics of OS/2 in a CJK font without the tags", (runner) => {
    const meta = Buffer.concat([Packed.pack(0, 1, 0, 0, 0, 0, 0, 1), Buffer.from("dlng"), Packed.pack(0, 28, 0, 4), Buffer.from("Jpan")]);
    const font = cases.font(undefined, { os2: { typo: [900, -100, 0] }, tables: { meta } });
    Expect.near(cases.coordinate(runner, font, "central"), 400, "center", 4);
    Expect.near(cases.height(runner, font, "ideographic"), 1000, "height", 4);
});

suite.test("Ideographic character face", "is a centered square when only its bottom is known, or has the top of icft", (runner) => {
    // The bottoms are those of the two weights of Kozuka Mincho in the examples of the chapter.
    for (const [message, values, height] of [["Extra Light", { icfb: -79, ideo: -120 }, 839 + 79], ["Heavy", { icfb: -94, ideo: -120 }, 854 + 94],
        ["with icft", { icfb: -79, icft: 700, ideo: -120 }, 779]]) {
        Expect.near(cases.height(runner, cases.font({ horizontal: { latn: values } }), "ideographic-ink"), height, message, 4);
    }
});
