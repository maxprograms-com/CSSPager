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

const STRINGS = ["!!", "!=", "&&", "**", "*=", "++", "+=", "--", "-=", "->", "//", "/=", ":=", "<=", "<>", "==", ">=", "||"];

const ENTRIES = {
    A: ["infix", "2190-2195 219A-21AE 21B0-21B5 21B9 21BC-21D5 21DA-21F0 21F3-21FF 2794 2799 279B-27A1 27A5-27A6 27A8-27AF 27B1 27B3 27B5 27B8"
        + " 27BA-27BE 27F0-27F1 27F4-27FF 2900-2920 2934-2937 2942-2975 297C-297F 2B04-2B07 2B0C-2B11 2B30-2B3E 2B40-2B4C 2B60-2B65 2B6A-2B6D"
        + " 2B70-2B73 2B7A-2B7D 2B80-2B87 2B95 2BA0-2BAF 2BB8"],
    B: ["infix", "2B 2D B1 F7 322 2044 2212-2216 2227-222A 2236 2238 228C-228E 2293-2296 2298 229D-229F 22BB-22BD 22CE-22CF 22D2-22D3 2795-2797"
        + " 29B8 29BC 29C4-29C5 29F5-29FB 2A1F-2A2E 2A38-2A3A 2A3E 2A40-2A4F 2A51-2A63 2ADB 2AF6 2AFB 2AFD"],
    C: ["infix", "25 2A 2E 3F-40 5E B7 D7 323 32E 2022 2043 2217-2219 2240 2297 2299-229B 22A0-22A1 22BA 22C4-22C7 22C9-22CC 2305-2306 27CB 27CD"
        + " 29C6-29C8 29D4-29D7 29E2 2A1D-2A1E 2A2F-2A37 2A3B-2A3D 2A3F 2A50 2A64-2A65 2ADC-2ADD 2AFE"],
    D: ["prefix", "21 2B 2D AC B1 331 2018 201C 2200-2201 2203-2204 2207 2212-2213 221F-2222 2234-2235 223C 22BE-22BF 2310 2319 2795-2796 27C0"
        + " 299B-29AF 2AEC-2AED"],
    E: ["postfix", "21-22 25-27 60 A8 B0 B2-B4 B8-B9 2CA-2CB 2D8-2DA 2DD 311 320 325 327 331 2019-201B 201D-201F 2032-2037 2057 20DB-20DC 23CD"],
    F: ["prefix", "28 5B 7B 7C 2016 2308 230A 2329 2772 27E6 27E8 27EA 27EC 27EE 2980 2983 2985 2987 2989 298B 298D 298F 2991 2993 2995 2997 2999"
        + " 29D8 29DA 29FC"],
    G: ["postfix", "29 5D 7C 7D 2016 2309 230B 232A 2773 27E7 27E9 27EB 27ED 27EF 2980 2984 2986 2988 298A 298C 298E 2990 2992 2994 2996 2998 2999"
        + " 29D9 29DB 29FD"],
    H: ["prefix", "222B-2233 2A0B-2A1C"],
    I: ["postfix", "5E-5F 7E AF 2C6-2C7 2C9 2CD 2DC 2F7 302 203E 2322-2323 23B4-23B5 23DC-23E1 1EEF0-1EEF1"],
    J: ["prefix", "220F-2211 22C0-22C3 2A00-2A0A 2A1D-2A1E 2AFC 2AFF"],
    K: ["infix", "2F 5C 5F 2061-2064 2206"],
    L: ["prefix", "2145-2146 2202 221A-221C"],
    M: ["infix", "2C 3A 3B"]
};

const VALUES = {
    Default: [5, 5], A: [5, 5, "stretchy"], B: [4, 4], C: [3, 3], D: [0, 0], E: [0, 0], F: [0, 0, "stretchy", "symmetric"],
    G: [0, 0, "stretchy", "symmetric"], H: [3, 3, "symmetric", "largeop"], I: [0, 0, "stretchy"],
    J: [3, 3, "symmetric", "largeop", "movablelimits"], K: [0, 0], L: [3, 0], M: [0, 3]
};

const INLINE = "3D 5E-5F 7E AF 2C6-2C7 2C9 2CD 2DC 2F7 302 332 203E 20D0-20D1 20D6-20D7 20E1 2190 2192 2194 2198-219E 21A0 21A2-21A4 21A6 21A9-21AE 21B4"
    + " 21B9 21BC-21BD 21C0-21C1 21C4 21C6-21C7 21C9 21CB-21D0 21D2 21D4 21DA-21DD 21E0 21E2 21E4-21E6 21E8 21F0 21F4 21F6-21FF 2322-2323 23B4-23B5"
    + " 23DC-23E1 2500 2794 2799 279B-27A1 27A5-27A6 27A8-27AF 27B1 27B3 27B5 27B8 27BA-27BE 27F4-27FF 2900-2907 290C-2911 2914-2920 2942-2948"
    + " 294A-294B 294E 2950 2952-2953 2956-2957 295A-295B 295E-295F 2962 2964 2966-296D 2970-2975 297C-297D 2B04-2B05 2B0C 2B30-2B3E 2B40-2B4C 2B60"
    + " 2B62 2B64 2B6A 2B6C 2B70 2B72 2B7A 2B7C 2B80 2B82 2B84 2B86 2B95 FE35-FE38 1EEF0-1EEF1";

export class OperatorDictionary {
    static expand(text) {
        return text.split(" ").flatMap((item) => {
            const [first, last = first] = item.split("-").map((code) => parseInt(code, 16));
            return Array.from({ length: last - first + 1 }, (unused, i) => first + i);
        });
    }

    constructor() {
        // MathML Core, appendix B.1: figure 24 gives the strings, 25 the entries, 26 the values in eighteenths of an em and 28 the inline axis.
        this.categories = new Map();
        for (const [category, [form, ranges]] of Object.entries(ENTRIES)) {
            for (const code of OperatorDictionary.expand(ranges)) {
                this.categories.set(form + " " + code, category);
            }
        }
        this.inline = new Set(OperatorDictionary.expand(INLINE));
    }

    contents() {
        // The code points from U+0320 to U+03FF are keys of strings, not operators.
        const codes = [...new Set([...this.categories.keys()].map((key) => Number(key.split(" ")[1])))].sort((a, b) => a - b);
        return [...codes.filter((code) => code < 0x320 || code > 0x3ff).map((code) => String.fromCodePoint(code)), ...STRINGS];
    }

    values(content, form) {
        const key = STRINGS.includes(content) ? 0x320 + STRINGS.indexOf(content) : content.codePointAt(0);
        const [left, right, ...properties] = VALUES[this.categories.get(form + " " + key) ?? "Default"];
        return { left: left / 18, right: right / 18, properties };
    }

    stretchesInline(content) {
        return this.inline.has(content.codePointAt(0)) && [...content].length === 1;
    }
}
