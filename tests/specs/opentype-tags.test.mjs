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
import { FontProbe } from "../support/FontProbe.mjs";
import { GlyphDefinitions, LayoutTable, Substitution } from "../support/LayoutTable.mjs";
import { OpenTypeFont } from "../support/OpenTypeFont.mjs";
import { Positioning } from "../support/Positioning.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";
import { VariationTables } from "../support/VariationTables.mjs";

const ON = "font-feature-settings: \"test\"";
const UPRIGHT = "writing-mode: vertical-rl; text-orientation: upright; height: 400px";
// A letter of each script and the tag that the registry gives to the script.
const SCRIPTS = [["arab", 0x628], ["armn", 0x531], ["bali", 0x1b13], ["batk", 0x1bc0], ["bng2", 0x995], ["bopo", 0x3105], ["cans", 0x1401],
    ["cham", 0xaa00], ["cher", 0x13a0], ["hani", 0x4e00], ["copt", 0x2c80], ["cyrl", 0x416], ["dsrt", 0x10400], ["dev2", 0x915], ["ethi", 0x1200],
    ["geor", 0x10d0], ["goth", 0x10330], ["grek", 0x391], ["gjr2", 0xa95], ["gur2", 0xa15], ["hang", 0xac00], ["hebr", 0x5d0], ["java", 0xa98f],
    ["knd2", 0xc95], ["khmr", 0x1780], ["lao ", 0xe81], ["latn", 0x41], ["mlm2", 0xd15], ["mong", 0x1820], ["mym2", 0x1000], ["nko ", 0x7ca],
    ["ogam", 0x1681], ["ory2", 0xb15], ["olck", 0x1c5a], ["runr", 0x16a0], ["saur", 0xa882], ["sinh", 0xd9a], ["syrc", 0x710], ["tale", 0x1950],
    ["tml2", 0xb95], ["tel2", 0xc15], ["tfng", 0x2d30], ["tglg", 0x1700], ["thaa", 0x780], ["thai", 0xe01], ["tibt", 0xf40], ["vai ", 0xa500],
    ["yi  ", 0xa000]];
const RARE_SCRIPTS = [["adlm", 0x1e900], ["aghb", 0x10530], ["ahom", 0x11700], ["armi", 0x10840], ["avst", 0x10b00], ["bamu", 0xa6a0], ["bass", 0x16ad0],
    ["berf", 0x16ea0], ["bhks", 0x11c00], ["brah", 0x11005], ["brai", 0x2801], ["bugi", 0x1a00], ["buhd", 0x1740], ["cakm", 0x11103], ["cari", 0x102a0],
    ["chrs", 0x10fb0], ["cpmn", 0x12f90], ["cprt", 0x10800], ["diak", 0x11900], ["dogr", 0x11800], ["dupl", 0x1bc00], ["egyp", 0x13000], ["elba", 0x10500],
    ["elym", 0x10fe0], ["gara", 0x10d50], ["glag", 0x2c00], ["gong", 0x11d60], ["gonm", 0x11d00], ["gran", 0x11305], ["gukh", 0x16100], ["hano", 0x1720],
    ["hatr", 0x108e0], ["hluw", 0x14400], ["hmng", 0x16b00], ["hmnp", 0x1e100], ["hung", 0x10c80], ["ital", 0x10300], ["jurc", 0x18e00], ["kali", 0xa90a],
    ["kawi", 0x11f04], ["khar", 0x10a10], ["khoj", 0x11200], ["kits", 0x18b00], ["krai", 0x16d43], ["kthi", 0x11083], ["lana", 0x1a20], ["lepc", 0x1c00],
    ["limb", 0x1901], ["lina", 0x10600], ["linb", 0x10000], ["lisu", 0xa4d0], ["lyci", 0x10280], ["lydi", 0x10920], ["mahj", 0x11150], ["maka", 0x11ee0],
    ["mand", 0x840], ["mani", 0x10ac0], ["marc", 0x11c72], ["medf", 0x16e40], ["mend", 0x1e800], ["merc", 0x109a0], ["mero", 0x10980], ["modi", 0x11600],
    ["mroo", 0x16a40], ["mtei", 0xabc0], ["mult", 0x11280], ["nagm", 0x1e4d0], ["nand", 0x119a0], ["narb", 0x10a80], ["nbat", 0x10880], ["newa", 0x11400],
    ["nshu", 0x1b170], ["onao", 0x1e5d0], ["orkh", 0x10c00], ["osge", 0x104b0], ["osma", 0x10480], ["ougr", 0x10f70], ["palm", 0x10860], ["pauc", 0x11ac0],
    ["pcun", 0x125a8], ["perm", 0x10350], ["phag", 0xa840], ["phli", 0x10b60], ["phlp", 0x10b80], ["phnx", 0x10900], ["plrd", 0x16f00], ["prti", 0x10b40],
    ["rjng", 0xa930], ["rohg", 0x10d00], ["samr", 0x800], ["sarb", 0x10a60], ["seal", 0x3d000], ["sgnw", 0x1d800], ["shaw", 0x10450], ["shrd", 0x11183],
    ["sidd", 0x11580], ["sidt", 0x10940], ["sind", 0x112b0], ["sogd", 0x10f30], ["sogo", 0x10f00], ["sora", 0x110d0], ["soyo", 0x11a50], ["sund", 0x1b83],
    ["sunu", 0x11bc0], ["sylo", 0xa800], ["tagb", 0x1760], ["takr", 0x11680], ["talu", 0x1980], ["tang", 0x17000], ["tavt", 0xaa80], ["tayo", 0x1e6c0],
    ["tirh", 0x11481], ["tnsa", 0x16a70], ["todr", 0x105c0], ["tols", 0x11db0], ["toto", 0x1e290], ["tutg", 0x11380], ["ugar", 0x10380], ["vith", 0x10570],
    ["wara", 0x118a0], ["wcho", 0x1e2c0], ["xpeo", 0x103a0], ["xsux", 0x12000], ["yezi", 0x10e80], ["zanb", 0x11a00]];
const OLD_SCRIPTS = [["beng", 0x995], ["deva", 0x915], ["gujr", 0xa95], ["guru", 0xa15], ["knda", 0xc95], ["mlym", 0xd15], ["mymr", 0x1000],
    ["orya", 0xb15], ["taml", 0xb95], ["telu", 0xc15]];
const LANGUAGES = [["af", "AFK "], ["ar", "ARA "], ["ast", "AST "], ["bg", "BGR "], ["cnr", "SRB "], ["cs", "CSY "], ["cy", "WEL "], ["da", "DAN "],
    ["de", "DEU "], ["dsb", "LSB "], ["el", "ELL "], ["en", "ENG "], ["eo", "NTO "], ["es", "ESP "], ["et", "ETI "], ["eu", "EUQ "], ["fa", "FAR "],
    ["fi", "FIN "], ["fil", "PIL "], ["fr", "FRA "], ["ga", "IRI "], ["gd", "GAE "], ["gsw", "ALS "], ["haw", "HAW "], ["he", "IWR "], ["hi", "HIN "],
    ["hr", "HRV "], ["hsb", "USB "], ["hu", "HUN "], ["hy", "HYE "], ["is", "ISL "], ["it", "ITA "], ["ja", "JAN "], ["ko", "KOR "], ["lt", "LTH "],
    ["lv", "LVI "], ["mk", "MKD "], ["mr", "MAR "], ["nb", "NOR "], ["nl", "NLD "], ["nn", "NYN "], ["pl", "PLK "], ["pt", "PTG "], ["ro", "ROM "],
    ["ru", "RUS "], ["sk", "SKY "], ["sl", "SLV "], ["sq", "SQI "], ["sr", "SRB "], ["sv", "SVE "], ["tr", "TRK "], ["uk", "UKR "], ["ur", "URD "],
    ["vi", "VIT "], ["yi", "JII "], ["zh-Hans", "ZHS "], ["zh-Hant", "ZHT "], ["zh-Hant-HK", "ZHH "], ["zh-Hant-MO", "ZHTM"], ["en-fonipa", "IPPH"],
    ["en-fonnapa", "APPH"], ["se-fonupa", "UPPH"]];

class TagCases {
    font(features, options = {}) {
        // Every feature has one lookup of its own, stored in the order given, for the scripts named.
        const { scripts = ["DFLT", "latn"], table = "GSUB", tables, ...rest } = options;
        const sorted = features.map(([tag], i) => [tag, [i]]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
        const system = { usual: { features: sorted.map((unused, i) => i) } };
        const layout = new LayoutTable({
            features: sorted, lookups: features.map((feature) => feature[1]), scripts: Object.fromEntries(scripts.map((script) => [script, system]))
        });
        return new OpenTypeFont({ ...rest, tables: { [table]: layout.build(), ...tables } });
    }

    logical(runner, font, text, css) {
        // Text from right to left: the first letter is the one farthest to the right. Marks and joiners have no width here.
        const glyphs = probe.glyphs(runner, font, text, "direction: rtl; " + css);
        return glyphs.filter((glyph) => glyph.width > 0.5).sort((a, b) => b.x - a.x).map((glyph) => Math.round((glyph.width * 10 - 300) / 50));
    }

    scripts(runner, list) {
        // Each script turns its letter into the last glyph; the default script does nothing to it.
        const last = list.length + 1;
        const lookups = list.map((unused, i) => Substitution.single({ [i + 1]: last }));
        const systems = Object.fromEntries(list.map(([tag], i) => [tag, { usual: { features: [i] } }]));
        const table = new LayoutTable({ features: list.map((unused, i) => ["test", [i]]), lookups, scripts: { DFLT: { usual: { features: [] } }, ...systems } });
        const font = new OpenTypeFont({ count: last + 1, characters: list.map(([, code], i) => [code, i + 1]), tables: { "GSUB": table.build() } });
        const content = list.map(([, code]) => "<c>&#" + code + ";</c>").join("");
        const found = probe.indexes(runner, font, content, ON,
            { markup: true, extra: "@page { size: 5000px " + 100 * (list.length + 1) + "px } c { display: block }" });
        assert.deepEqual(list.map(([tag], i) => tag + " " + found[i]), list.map(([tag]) => tag + " " + last));
    }
}

const suite = new SpecSuite("opentype-tags");
const cases = new TagCases();
const probe = new FontProbe();

suite.test("Script tags", "are those of the registry for the script of the text", (runner) => {
    cases.scripts(runner, SCRIPTS);
    cases.scripts(runner, [["kana", 0x3042]]);
    cases.scripts(runner, [["kana", 0x30ab]]);
});

suite.test("Script tags", "are those of the registry for the rarer scripts too", (runner) => {
    cases.scripts(runner, RARE_SCRIPTS);
});

suite.test("Script tags", "may be the older ones of the Indic scripts and of Myanmar", (runner) => {
    cases.scripts(runner, OLD_SCRIPTS);
});

suite.test("Language system tags", "are those of the registry for the language of the text", (runner) => {
    const tags = [...new Set(LANGUAGES.map((item) => item[1]))].sort();
    const lookups = tags.map((unused, i) => Substitution.single({ 1: i + 2 }));
    const languages = Object.fromEntries(tags.map((tag, i) => [tag, { features: [i] }]));
    const table = new LayoutTable({ features: tags.map((unused, i) => ["locl", [i]]), lookups, scripts: { latn: { usual: { features: [] }, languages } } });
    const font = new OpenTypeFont({ count: tags.length + 2, characters: [[0x41, 1]], tables: { "GSUB": table.build() } });
    const content = LANGUAGES.map(([language]) => "<c xml:lang=\"" + language + "\">A</c>").join("");
    const found = probe.indexes(runner, font, content, "", { markup: true, extra: "@page { size: 5000px 7000px } c { display: block }" });
    assert.deepEqual(LANGUAGES.map(([language], i) => language + " " + tags[found[i] - 2]), LANGUAGES.map(([language, tag]) => language + " " + tag));
});

suite.test("Feature tags", "of what a font requires apply even when the other ligatures are off", (runner) => {
    const font = cases.font([["ccmp", Substitution.single({ 1: 21 })], ["locl", Substitution.single({ 2: 22 })], ["rlig", Substitution.single({ 3: 23 })],
        ["rclt", Substitution.single({ 4: 24 })], ["calt", Substitution.single({ 5: 25 })]], { count: 30 });
    assert.deepEqual(probe.indexes(runner, font, "ABCDE"), [21, 22, 23, 24, 25], "by default");
    assert.deepEqual(probe.indexes(runner, font, "ABCDE", "font-variant-ligatures: none"), [21, 22, 23, 24, 5], "only calt can be turned off");
});

suite.test("Feature tags", "of discretionary effects are off by default", (runner) => {
    const tags = ["aalt", "afrc", "c2pc", "c2sc", "cswh", "cv01", "dlig", "dnom", "smcp", "subs", "frac", "hist", "hlig", "lnum", "nalt", "numr",
        "onum", "ordn", "ornm", "pnum", "salt", "sinf", "ss01", "sups", "swsh", "titl"];
    const font = cases.font(tags.map((tag, i) => [tag, Substitution.single({ [i + 1]: 30 })]), { count: 31 });
    const letters = tags.map((unused, i) => String.fromCharCode(0x41 + i)).join("");
    const found = probe.indexes(runner, font, letters, "", { extra: "@page { size: 5000px 200px }" });
    assert.deepEqual(tags.map((tag, i) => tag + " " + found[i]), tags.map((tag, i) => tag + " " + (i + 1)));
});

suite.test("Feature tags", "of joining forms follow the joining types of the letters", (runner) => {
    // Beh joins on both sides, alef only to the right and hamza to neither; the fatha is transparent.
    const characters = [[0x628, 1], [0x627, 2], [0x621, 3], [0x64e, 4], [0x640, 5], [0x200c, 6], [0x200d, 6]];
    const forms = [["isol", { 1: 11, 2: 12, 3: 13 }], ["init", { 1: 14, 2: 21, 3: 22 }], ["medi", { 1: 15, 2: 23, 3: 24 }],
        ["fina", { 1: 16, 2: 17, 3: 25 }]];
    const font = cases.font(forms.map(([tag, map]) => [tag, Substitution.single(map)]), { count: 30, characters,
        advances: { 4: 0, 6: 0 }, scripts: ["DFLT", "arab"] });
    const [BEH, ALEF, HAMZA, FATHA, TATWEEL, ZWNJ, ZWJ] = ["\u0628", "\u0627", "\u0621", "\u064E", "\u0640", "\u200C", "\u200D"];
    for (const [message, text, expected] of [["alone", BEH, [11]], ["two", BEH + BEH, [14, 16]], ["three", BEH + BEH + BEH, [14, 15, 16]],
        ["alef in the middle", BEH + ALEF + BEH, [14, 17, 11]], ["two alefs", ALEF + ALEF, [12, 12]], ["after hamza", HAMZA + BEH, [13, 11]],
        ["over a vowel mark", BEH + FATHA + BEH, [14, 16]], ["after a tatweel", TATWEEL + BEH, [5, 16]], ["before a joiner", BEH + ZWJ, [14]],
        ["with a non-joiner", BEH + ZWNJ + BEH, [11, 11]]]) {
        assert.deepEqual(cases.logical(runner, font, text, ""), expected, message);
    }
});

suite.test("Feature tags", "of joining forms also serve scripts that go from left to right", (runner) => {
    // The Mongolian letters A, NA and A in one word, which is a line of horizontal text here.
    const forms = [["isol", { 1: 11, 2: 12 }], ["init", { 1: 13, 2: 14 }], ["medi", { 1: 15, 2: 16 }], ["fina", { 1: 17, 2: 18 }]];
    const font = cases.font(forms.map(([tag, map]) => [tag, Substitution.single(map)]), { count: 20, characters: [[0x1820, 1], [0x1828, 2]],
        scripts: ["DFLT", "mong"] });
    assert.deepEqual(probe.indexes(runner, font, "\u1820\u1828\u1820"), [13, 16, 17]);
    assert.deepEqual(probe.indexes(runner, font, "\u1828"), [12]);
});

suite.test("Feature tags", "of the Syriac alaph depend on the letter before it", (runner) => {
    // Alaph, beth that joins on both sides, dalath and he that join only to the right.
    const characters = [[0x710, 1], [0x712, 2], [0x715, 3], [0x717, 4]];
    const forms = [["fina", 11], ["fin2", 12], ["fin3", 13], ["med2", 14]];
    const font = cases.font(forms.map(([tag, glyph]) => [tag, Substitution.single({ 1: glyph })]), { count: 20, characters, scripts: ["DFLT", "syrc"] });
    for (const [message, text, expected] of [["fina after beth", "\u0712\u0710", [2, 11]], ["fin2 after he", "\u0717\u0710", [4, 12]],
        ["fin3 after dalath", "\u0715\u0710", [3, 13]], ["med2 inside a word", "\u0712\u0710\u0712", [2, 14, 2]]]) {
        assert.deepEqual(cases.logical(runner, font, text, ""), expected, message);
    }
});

suite.test("Feature tags", "stch stretches the Syriac abbreviation mark over its word", (runner) => {
    // The mark becomes a start, a line that is repeated and an end, each 100 units wide; the letters are 400 wide.
    const font = cases.font([["stch", Substitution.multiple({ 5: [6, 7, 8] })]], {
        characters: [[0x70f, 5], [0x712, 2]], advances: { 6: 100, 7: 100, 8: 100 }, scripts: ["DFLT", "syrc"],
        tables: { "GDEF": GlyphDefinitions.build({ classes: { 2: 1, 6: 3, 7: 3, 8: 3 } }) }
    });
    const glyphs = probe.glyphs(runner, font, "\u070F\u0712\u0712\u0712", "direction: rtl").sort((a, b) => a.x - b.x);
    const letters = glyphs.filter((glyph) => glyph.width > 20);
    const pieces = glyphs.filter((glyph) => glyph.width < 20);
    assert.equal(letters.length, 3, "letters");
    assert.ok(pieces.length >= 12, "enough pieces of 10px for a word of 120px");
    Expect.near(pieces[0].x, letters[0].x, "left end", 0.5);
    Expect.near(pieces[pieces.length - 1].x + 10, letters[2].x + 40, "right end", 0.5);
    pieces.slice(1).forEach((piece, i) => assert.ok(piece.x <= pieces[i].x + 10.5, "no gap after piece " + i));
});

suite.test("Feature tags", "of below-base, post-base and pre-base consonants follow the examples of the registry", (runner) => {
    // Odia gha and va, Gurmukhi ka and ya, Malayalam ka and ra, with the virama of each script between them.
    const characters = [[0xb18, 1], [0xb4d, 2], [0xb35, 3], [0xa15, 4], [0xa4d, 5], [0xa2f, 6], [0xd15, 7], [0xd4d, 8], [0xd30, 9]];
    const font = cases.font([["blwf", Substitution.ligature({ 2: [[11, 3]] })], ["pstf", Substitution.ligature({ 5: [[12, 6]] })],
        ["pref", Substitution.ligature({ 8: [[13, 9]] })]], { count: 20, characters, scripts: ["DFLT", "ory2", "gur2", "mlm2"] });
    assert.deepEqual(probe.indexes(runner, font, "\u0B18\u0B4D\u0B35"), [1, 11], "blwf");
    assert.deepEqual(probe.indexes(runner, font, "\u0A15\u0A4D\u0A2F"), [4, 12], "pstf");
    assert.deepEqual(probe.indexes(runner, font, "\u0D15\u0D4D\u0D30"), [13, 7], "pref goes before the base");
});

suite.test("Feature tags", "of Khmer place the subscript ro and split the vowel oe", (runner) => {
    const characters = [[0x1780, 1], [0x17d2, 2], [0x179a, 3], [0x1799, 4], [0x17be, 5], [0x17c1, 6]];
    const [KA, COENG, RO, YO, OE] = ["\u1780", "\u17D2", "\u179A", "\u1799", "\u17BE"];
    // The registry gives no stages for these features, so the lookup of cfar comes after the one that makes the form it changes.
    const font = cases.font([["pstf", Substitution.ligature({ 2: [[12, 4]] })], ["abvf", Substitution.single({ 5: 13 })],
        ["pref", Substitution.ligature({ 2: [[11, 3]] })], ["cfar", Substitution.single({ 12: 14 })]],
        { count: 20, characters, scripts: ["DFLT", "khmr"] });
    for (const [message, text, expected] of [["pref before the base", KA + COENG + RO, [11, 1]], ["pstf", KA + COENG + YO, [1, 12]],
        ["cfar after a subscript ro", KA + COENG + RO + COENG + YO, [11, 1, 14]], ["abvf and the pre-base part", KA + OE, [6, 1, 13]]]) {
        assert.deepEqual(probe.indexes(runner, font, text), expected, message);
    }
});

suite.test("Feature tags", "of the basic Indic forms are processed in the order of the registry", (runner) => {
    const characters = [[0x915, 1], [0x94d, 2], [0x937, 3], [0x93c, 4], [0x930, 5]];
    const [KA, VIRAMA, SSA, NUKTA, RA] = ["\u0915", "\u094D", "\u0937", "\u093C", "\u0930"];
    // The lookups are stored in an order that would give other results if the features did not go one by one.
    const features = [["half", Substitution.ligature({ 1: [[12, 2]], 13: [[14, 2]], 16: [[17, 2]] })], ["cjct", Substitution.ligature({ 3: [[19, 2, 3]] })],
        ["rkrf", Substitution.ligature({ 1: [[16, 2, 5]] })], ["rphf", Substitution.ligature({ 5: [[15, 2]] })],
        ["akhn", Substitution.ligature({ 1: [[11, 2, 3]] })], ["nukt", Substitution.ligature({ 1: [[13, 4]] })],
        ["haln", Substitution.ligature({ 1: [[18, 2]] })]];
    const font = cases.font(features, { count: 22, characters, scripts: ["DFLT", "dev2"] });
    for (const [message, text, expected] of [["akhn before half", KA + VIRAMA + SSA, [11]], ["half", KA + VIRAMA + KA, [12, 1]],
        ["half of a nukta form", KA + NUKTA + VIRAMA + SSA, [14, 3]], ["half of a rakar form", KA + VIRAMA + RA + VIRAMA + SSA, [17, 3]],
        ["reph after its base", RA + VIRAMA + KA, [1, 15]], ["cjct", SSA + VIRAMA + SSA, [19]], ["haln at the end", KA + VIRAMA, [18]]]) {
        assert.deepEqual(probe.indexes(runner, font, text), expected, message);
    }
});

suite.test("Feature tags", "of Indic presentation forms and marks are applied by default", (runner) => {
    const characters = [[0x915, 1], [0x916, 2], [0x917, 3], [0x918, 4]];
    const forms = cases.font([["pres", Substitution.single({ 1: 11 })], ["abvs", Substitution.single({ 2: 12 })], ["blws", Substitution.single({ 3: 13 })],
        ["psts", Substitution.single({ 4: 14 })]], { count: 20, characters, scripts: ["DFLT", "dev2"] });
    assert.deepEqual(probe.indexes(runner, forms, "\u0915\u0916\u0917\u0918"), [11, 12, 13, 14], "substitutions");
    const raise = (glyph, value) => Positioning.single([glyph], { yPlacement: value });
    const places = cases.font([["abvm", raise(1, 100)], ["blwm", raise(2, -100)], ["dist", raise(3, 200)]], { table: "GPOS", characters,
        scripts: ["DFLT", "dev2"] });
    const found = probe.glyphs(runner, places, "\u0915\u0916\u0917").map((glyph) => Math.round((80 - glyph.y) * 10));
    assert.deepEqual(found, [100, -100, 200], "positions");
});

suite.test("Feature tags", "of the jamos give the forms of a Hangul syllable", (runner) => {
    // Old jamos, since those that can form a modern syllable are composed and get no features.
    const font = cases.font([["ljmo", Substitution.single({ 1: 11, 2: 21, 3: 22 })], ["vjmo", Substitution.single({ 1: 23, 2: 12, 3: 24 })],
        ["tjmo", Substitution.single({ 1: 25, 2: 26, 3: 13 })]], { count: 30, characters: [[0x1113, 1], [0x1176, 2], [0x11c7, 3]],
        scripts: ["DFLT", "hang"] });
    assert.deepEqual(probe.indexes(runner, font, "\u1113\u1176\u11C7"), [11, 12, 13]);
    assert.deepEqual(probe.indexes(runner, font, "\u1113\u1176"), [11, 12]);
});

suite.test("Feature tags", "of vertical text are vert for upright glyphs and vrtr for sideways ones", (runner) => {
    const font = cases.font([["vert", Substitution.single({ 1: 11 })], ["vrtr", Substitution.single({ 1: 12 })], ["vrt2", Substitution.single({ 1: 13 })]],
        { count: 20 });
    // The outline of a glyph is 100 units narrower than its advance: 75px for glyph 11, 80px for glyph 12 and 85px for glyph 13.
    Expect.near(probe.ink(runner, font, "A", UPRIGHT).width, 75, "vert", 0.4);
    const sideways = probe.ink(runner, font, "A", "writing-mode: vertical-rl; text-orientation: sideways; height: 400px");
    Expect.near(sideways.height, 80, "vrtr", 0.4);
    assert.deepEqual(probe.indexes(runner, font, "A"), [1], "none of them in horizontal text");
});

suite.test("Feature tags", "vkrn kerns upright vertical text and kern horizontal text", (runner) => {
    const lookups = [Positioning.pairs({ 1: [[1, { xAdvance: -100, yAdvance: -300 }]] }), Positioning.pairs({ 1: [[1, { xAdvance: -200, yAdvance: -100 }]] })];
    const font = cases.font([["kern", lookups[0]], ["vkrn", lookups[1]]], { table: "GPOS" });
    // CSS Fonts 4 (6.3) leaves the kerning of the initial value, auto, to the program.
    Expect.near(probe.steps(runner, font, "AA", "font-kerning: normal")[0], 25, "horizontal");
    const height = (item) => probe.ink(runner, item, "AA", UPRIGHT + "; font-kerning: normal").height;
    Expect.near(height(new OpenTypeFont()) - height(font), 10, "vertical", 0.5);
    for (const tag of ["valt", "vchw", "vhal"]) {
        const fixed = cases.font([["vkrn", lookups[1]], [tag, Positioning.single([5], { yAdvance: -100 })]], { table: "GPOS" });
        const found = probe.ink(runner, fixed, "AA", UPRIGHT + "; font-feature-settings: \"" + tag + "\"").height;
        Expect.near(found, height(new OpenTypeFont()), "off with " + tag, 0.5);
    }
});

suite.test("Feature tags", "kern leaves out the glyphs of palt when palt is off, and apkn goes with palt", (runner) => {
    const kern = ["kern", Positioning.pairs({ 1: [[2, { xAdvance: -100 }]], 3: [[4, { xAdvance: -100 }]] })];
    const palt = ["palt", Positioning.singles({ 1: { xAdvance: -50 }, 2: { xAdvance: -50 } })];
    const apkn = ["apkn", Positioning.pairs({ 5: [[6, { xAdvance: -100 }]] })];
    const check = (features, css, expected, message) => {
        const found = probe.steps(runner, cases.font(features, { table: "GPOS" }), "ABCDEF", "font-kerning: normal; " + css);
        expected.forEach((step, i) => Expect.near(found[i], step, message + ", step " + i));
    };
    // CSS Fonts 4 (6.3.1) turns palt on with the kerning. C and D are not in palt and are kerned in every case.
    const off = "font-feature-settings: \"palt\" 0";
    check([kern, palt], "", [20, 35, 35, 50, 55], "palt and kern");
    check([kern, palt], off, [35, 40, 35, 50, 55], "kern without palt");
    check([kern, palt, apkn], "", [20, 35, 35, 50, 45], "palt, apkn and kern");
    // A font with apkn keeps the glyphs of palt out of kern itself, so that kern applies to all of its pairs.
    check([kern, palt, apkn], off, [25, 40, 35, 50, 55], "a font with apkn, without palt");
});

suite.test("Feature tags", "kern is off with the features that give fixed widths and stays with the proportional ones", (runner) => {
    const kern = new LayoutTable({ features: [["kern", [0]]], lookups: [Positioning.pairs({ 1: [[2, { xAdvance: -100 }]] })] }).build();
    const step = (tag) => {
        const font = cases.font([[tag, Substitution.single({ 5: 6 })]], { tables: { "GPOS": kern } });
        return probe.steps(runner, font, "AB", "font-kerning: normal; font-feature-settings: \"" + tag + "\"")[0];
    };
    for (const tag of ["fwid", "hwid", "halt", "qwid", "twid", "tnum", "chws"]) {
        Expect.near(step(tag), 35, tag);
    }
    for (const tag of ["pwid", "pkna", "smcp"]) {
        Expect.near(step(tag), 25, tag);
    }
});

suite.test("Feature tags", "rvrn is applied to an instance before locl and only with its single substitutions", (runner) => {
    // Lookup 0 is locl and works on the result of rvrn, whose lookups come later in the list.
    const lookups = [Substitution.single({ 5: 6 }), Substitution.single({ 1: 5 }), Substitution.ligature({ 3: [[9, 4]] })];
    const variations = VariationTables.features([{ conditions: [VariationTables.condition(0, 0.5, 1)], changes: { 1: [1, 2] } }]);
    const table = new LayoutTable({ features: [["locl", [0]], ["rvrn", []]], lookups, variations });
    const font = new OpenTypeFont({ tables: { "GSUB": table.build(), "fvar": VariationTables.fvar([["AAAA", 0, 0, 100]]) } });
    assert.deepEqual(probe.indexes(runner, font, "ACD"), [1, 3, 4], "default instance");
    assert.deepEqual(probe.indexes(runner, font, "ACD", "font-variation-settings: \"AAAA\" 100"), [6, 3, 4], "inside the range");
});

suite.test("Mirroring", "swaps the characters of the mirroring list in text from right to left", (runner) => {
    const pairs = [[0x28, 0x29], [0x3c, 0x3e], [0xab, 0xbb], [0x2208, 0x220b], [0x2264, 0x2265], [0x27e8, 0x27e9]];
    const characters = pairs.flatMap(([first, second], i) => [[first, 2 * i + 1], [second, 2 * i + 2]]);
    const font = new OpenTypeFont({ count: 14, characters });
    const override = (text) => "\u202E" + text + "\u202C";
    pairs.forEach(([first, second], i) => {
        const text = String.fromCodePoint(first) + String.fromCodePoint(second);
        assert.deepEqual(cases.logical(runner, font, override(text), ""), [2 * i + 2, 2 * i + 1], "U+" + first.toString(16));
        assert.deepEqual(probe.indexes(runner, font, text), [2 * i + 1, 2 * i + 2], "from left to right, U+" + first.toString(16));
    });
});

suite.test("Mirroring", "uses rtlm and rtla from right to left, and ltrm and ltra from left to right", (runner) => {
    // The contour integral of the example is mirrored, but has no counterpart in the list.
    const font = cases.font([["rtlm", Substitution.single({ 1: 11 })], ["rtla", Substitution.single({ 2: 12 })], ["ltrm", Substitution.single({ 1: 13 })],
        ["ltra", Substitution.single({ 2: 14 })]], { count: 20, characters: [[0x2232, 1], [0x5d0, 2], [0x41, 3]], scripts: ["DFLT", "latn", "hebr"] });
    assert.deepEqual(cases.logical(runner, font, "\u202E\u2232\u05D0\u202C", ""), [11, 12], "right to left");
    assert.deepEqual(probe.indexes(runner, font, "\u202D\u2232\u05D0\u202C"), [13, 14], "left to right");
});

suite.test("Axis tags", "wght, wdth, ital and slnt follow the font properties on the scales of the registry", (runner) => {
    const regions = [[[0, 1, 1]], [[-1, -1, 0]]];
    const make = (axis) => {
        const store = VariationTables.store(1, regions, [{ used: [0, 1], rows: [[400, -200]] }]);
        return new OpenTypeFont({
            tables: { "fvar": VariationTables.fvar([axis]), "HVAR": VariationTables.hvar(store, VariationTables.indexMap([[0, 0]], 1, 1)) }
        });
    };
    // Glyph 1 advances 350 units, 750 at the maximum of the axis and 150 at its minimum.
    for (const [axis, css, expected] of [[["wght", 100, 400, 900], "font-weight: 900", 750], [["wght", 100, 400, 900], "font-weight: 650", 550],
        [["wght", 100, 400, 900], "font-weight: 100", 150], [["wdth", 50, 100, 200], "font-width: 200%", 750],
        [["wdth", 50, 100, 200], "font-width: 75%", 250], [["ital", 0, 0, 1], "font-style: italic", 750],
        [["slnt", -20, 0, 20], "font-style: oblique 20deg", 150], [["slnt", -20, 0, 20], "font-style: oblique -10deg", 550]]) {
        // The descriptors declare the whole range of each axis.
        const face = { wght: "font-weight: 100 900", wdth: "font-width: 50% 200%", ital: "font-style: italic", slnt: "font-style: oblique -20deg 20deg" };
        Expect.near(probe.glyphs(runner, make(axis), "A", css, { face: face[axis[0]] })[0].width * 10, expected, axis[0] + ", " + css, 1.5);
    }
});
