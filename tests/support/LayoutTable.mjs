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

const SCRIPTS = ("DFLT adlm aghb ahom arab armi armn avst bali bamu bass batk beng berf bhks bng2 bopo brah brai bugi buhd cakm cans cari cham cher"
    + " chrs copt cpmn cprt cyrl dev2 deva diak dogr dsrt dupl egyp elba elym ethi gara geor gjr2 glag gong gonm goth gran grek gujr gukh gur2 guru"
    + " hang hani hano hatr hebr hluw hmng hmnp hung ital java jurc kali kana kawi khar khmr khoj kits knd2 knda krai kthi lana latn lepc limb lina"
    + " linb lisu lyci lydi mahj maka mand mani marc medf mend merc mero mlm2 mlym modi mong mroo mtei mult mym2 mymr nagm nand narb nbat newa nshu"
    + " ogam olck onao orkh ory2 orya osge osma ougr palm pauc pcun perm phag phli phlp phnx plrd prti rjng rohg runr samr sarb saur seal sgnw shaw"
    + " shrd sidd sidt sind sinh sogd sogo sora soyo sund sunu sylo syrc tagb takr tale talu taml tang tavt tayo tel2 telu tfng tglg thaa thai tibt"
    + " tirh tml2 tnsa todr tols toto tutg ugar vith wara wcho xpeo xsux yezi zanb").split(" ").concat("lao ", "nko ", "vai ", "yi  ");

export class Packed {
    static at(table) {
        // An Offset16 to a subtable, from the start of the table that holds it; undefined is a NULL offset.
        return { table, size: 2 };
    }

    static far(table) {
        return { table, size: 4 };
    }

    static pack(...parts) {
        const flat = parts.flat(Infinity);
        const size = (part) => (typeof part === "number" ? 2 : Buffer.isBuffer(part) ? part.length : part.size);
        let end = flat.reduce((sum, part) => sum + size(part), 0);
        const head = [];
        const tail = [];
        for (const part of flat) {
            if (Buffer.isBuffer(part)) {
                head.push(part);
                continue;
            }
            const field = Buffer.alloc(size(part));
            if (typeof part === "number") {
                field.writeUInt16BE(part & 0xffff);
            } else if (part.table !== undefined) {
                field.writeUIntBE(end, 0, part.size);
                tail.push(part.table);
                end += part.table.length;
            }
            head.push(field);
        }
        return Buffer.concat([...head, ...tail]);
    }

    static tagged(entries) {
        return Packed.pack(entries.length, entries.map(([tag, table]) => [Buffer.from(tag, "latin1"), Packed.at(table)]));
    }

    static coverage(glyphs) {
        const sorted = [...glyphs].sort((a, b) => a - b);
        return Packed.pack(1, sorted.length, sorted);
    }

    static coverageRanges(ranges) {
        let index = 0;
        return Packed.pack(2, ranges.length, ranges.map(([first, last]) => {
            const record = [first, last, index];
            index += last - first + 1;
            return record;
        }));
    }

    static classes(map) {
        const entries = Object.entries(map).map(([glyph, value]) => [Number(glyph), value]).sort((a, b) => a[0] - b[0]);
        return Packed.pack(2, entries.length, entries.map(([glyph, value]) => [glyph, glyph, value]));
    }

    static classArray(first, values) {
        return Packed.pack(1, first, values.length, values);
    }
}

export class LayoutTable {
    constructor(options) {
        this.options = options;
    }

    system(definition) {
        return Packed.pack(0, definition.required ?? 0xffff, definition.features.length, definition.features);
    }

    script(definition) {
        const languages = Object.entries(definition.languages ?? {}).sort((a, b) => (a[0] < b[0] ? -1 : 1));
        return Packed.pack(Packed.at(definition.usual === undefined ? undefined : this.system(definition.usual)), languages.length,
            languages.map(([tag, system]) => [Buffer.from(tag, "latin1"), Packed.at(this.system(system))]));
    }

    static feature(lookups) {
        return Packed.pack(0, lookups.length, lookups);
    }

    static lookup({ type, flag = 0, set, subtables }) {
        const filtered = set === undefined ? [] : [set];
        return Packed.pack(type, flag, subtables.length, subtables.map((table) => Packed.at(table)), filtered);
    }

    build() {
        // Without scripts of its own, a table offers all its features to the default and the Latin script.
        const { features, lookups, variations } = this.options;
        const all = { usual: { features: features.map((unused, i) => i) } };
        const scripts = Object.entries(this.options.scripts ?? { DFLT: all, latn: all }).sort((a, b) => (a[0] < b[0] ? -1 : 1));
        return Packed.pack(1, variations === undefined ? 0 : 1, Packed.at(Packed.tagged(scripts.map(([tag, item]) => [tag, this.script(item)]))),
            Packed.at(Packed.tagged(features.map(([tag, list]) => [tag, LayoutTable.feature(list)]))),
            Packed.at(Packed.pack(lookups.length, lookups.map((item) => Packed.at(LayoutTable.lookup(item))))),
            variations === undefined ? [] : Packed.far(variations));
    }

    static everyScript(system) {
        // CSS Fonts 4 (5.2) passes over a font without shaping data for a script that needs it, so the font names every script of the registry.
        return Object.fromEntries(SCRIPTS.map((tag) => [tag, { usual: system }]));
    }

    static one(...lookups) {
        // One feature, 'test', that uses the first lookup; the others are there for contextual lookups.
        return new LayoutTable({ features: [["test", [0]]], lookups }).build();
    }
}

export class Substitution {
    static ordered(map) {
        return Object.entries(map).map(([glyph, value]) => [Number(glyph), value]).sort((a, b) => a[0] - b[0]);
    }

    static single(map) {
        const list = Substitution.ordered(map);
        return { type: 1, subtables: [Packed.pack(2, Packed.at(Packed.coverage(list.map((item) => item[0]))), list.length, list.map((item) => item[1]))] };
    }

    static delta(coverage, delta) {
        return { type: 1, subtables: [Packed.pack(1, Packed.at(coverage), delta)] };
    }

    static sets(type, map) {
        const list = Substitution.ordered(map);
        return { type, subtables: [Packed.pack(1, Packed.at(Packed.coverage(list.map((item) => item[0]))), list.length,
            list.map((item) => Packed.at(Packed.pack(item[1].length, item[1]))))] };
    }

    static multiple(map) {
        return Substitution.sets(2, map);
    }

    static alternate(map) {
        return Substitution.sets(3, map);
    }

    static ligature(map, flags = {}) {
        // Each first glyph has its ligatures in order of preference: the ligature, then the other components.
        const list = Substitution.ordered(map);
        const sets = list.map(([, ligatures]) => Packed.at(Packed.pack(ligatures.length, ligatures.map(([glyph, ...rest]) =>
            Packed.at(Packed.pack(glyph, rest.length + 1, rest))))));
        return { type: 4, ...flags, subtables: [Packed.pack(1, Packed.at(Packed.coverage(list.map((item) => item[0]))), list.length, sets)] };
    }

    static extension(type, table, gap = 0) {
        return { type: 7, subtables: [Substitution.extended(type, table, gap)] };
    }

    static extended(type, table, gap) {
        const head = Buffer.alloc(8 + gap);
        head.writeUInt16BE(1, 0);
        head.writeUInt16BE(type, 2);
        head.writeUInt32BE(8 + gap, 4);
        return Buffer.concat([head, table]);
    }

    static reverse(map, backtrack, lookahead) {
        const list = Substitution.ordered(map);
        const covers = (sets) => [sets.length, sets.map((set) => Packed.at(Packed.coverage(set)))];
        return { type: 8, subtables: [Packed.pack(1, Packed.at(Packed.coverage(list.map((item) => item[0]))), covers(backtrack), covers(lookahead),
            list.length, list.map((item) => item[1]))] };
    }
}

export class Context {
    // The formats are the same in GSUB (types 5 and 6) and GPOS (types 7 and 8), so they give only the subtables.
    static rule(rest, records) {
        return Packed.pack(rest.length + 1, records.length, rest, records);
    }

    static chained({ back = [], rest = [], ahead = [], records }) {
        return Packed.pack(back.length, back, rest.length + 1, rest, ahead.length, ahead, records.length, records);
    }

    static ruleSet(rules, write) {
        return rules === undefined ? Packed.at(undefined) : Packed.at(Packed.pack(rules.length, rules.map((rule) => Packed.at(write(rule)))));
    }

    static plain(rule) {
        return Context.rule(rule.rest, rule.records);
    }

    static glyphs(map) {
        const list = Substitution.ordered(map);
        return Packed.pack(1, Packed.at(Packed.coverage(list.map((item) => item[0]))), list.length,
            list.map((item) => Context.ruleSet(item[1], Context.plain)));
    }

    static byClass(coverage, classes, sets) {
        return Packed.pack(2, Packed.at(Packed.coverage(coverage)), Packed.at(classes), sets.length,
            sets.map((rules) => Context.ruleSet(rules, Context.plain)));
    }

    static byCoverage(sets, records) {
        return Packed.pack(3, sets.length, records.length, sets.map((set) => Packed.at(Packed.coverage(set))), records);
    }

    static chainedGlyphs(map) {
        const list = Substitution.ordered(map);
        return Packed.pack(1, Packed.at(Packed.coverage(list.map((item) => item[0]))), list.length,
            list.map((item) => Context.ruleSet(item[1], Context.chained)));
    }

    static chainedByClass(coverage, back, input, ahead, sets) {
        return Packed.pack(2, Packed.at(Packed.coverage(coverage)), Packed.at(back), Packed.at(input), Packed.at(ahead), sets.length,
            sets.map((rules) => Context.ruleSet(rules, Context.chained)));
    }

    static chainedByCoverage(back, input, ahead, records) {
        const covers = (sets) => [sets.length, sets.map((set) => Packed.at(Packed.coverage(set)))];
        return Packed.pack(3, covers(back), covers(input), covers(ahead), records.length, records);
    }
}

export class GlyphDefinitions {
    static build({ classes, attachment, sets, variations }) {
        // Class 1 is a base glyph, 2 a ligature, 3 a mark and 4 a component.
        const minor = variations !== undefined ? 3 : sets !== undefined ? 2 : 0;
        const marks = sets === undefined ? undefined : Packed.pack(1, sets.length, sets.map((set) => Packed.far(Packed.coverage(set))));
        return Packed.pack(1, minor, Packed.at(classes === undefined ? undefined : Packed.classes(classes)), 0, 0,
            Packed.at(attachment === undefined ? undefined : Packed.classes(attachment)), minor >= 2 ? Packed.at(marks) : [],
            minor >= 3 ? Packed.far(variations) : []);
    }
}
