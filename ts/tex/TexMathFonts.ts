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

import { MATH_VARIANTS } from "../mathml/generated/MathVariants.js";
import { TexCommands } from "./TexCommands.js";
import type { TexFontAlphabet, TexFontRange, TexMathFont } from "./TexNodes.js";
import type { TexSymbol, TexSymbols } from "./TexSymbols.js";

export interface TexFontResolver {
    family(name: string | undefined): string | undefined;
    has(name: string, code: number): boolean;
    scaleDowns(name: string): readonly [number, number] | undefined;
    standard(name: string | undefined): boolean;
}

export interface TexCharacterFont {
    style: string;
    changed: boolean;
    bold: boolean;
    standard: boolean;
    family?: string;
}

const STYLE_VARIANTS: ReadonlyMap<string, string> = new Map<string, string>([["up", "normal"], ["it", "italic"], ["bb", "double-struck"], ["bbit", "normal"],
    ["cal", "script"], ["scr", "script"], ["bfcal", "bold-script"], ["bfscr", "bold-script"], ["frak", "fraktur"], ["bffrak", "bold-fraktur"], ["tt", "monospace"],
    ["sfup", "sans-serif"], ["sfit", "sans-serif-italic"], ["bfup", "bold"], ["bfit", "bold-italic"], ["bfsfup", "bold-sans-serif"], ["bfsfit", "sans-serif-bold-italic"]]);
const BOLD_VARIANTS: ReadonlyMap<string, string> = new Map<string, string>([["normal", "bold"], ["italic", "bold-italic"], ["script", "bold-script"],
    ["fraktur", "bold-fraktur"], ["sans-serif", "bold-sans-serif"], ["sans-serif-italic", "sans-serif-bold-italic"]]);
const SELECTORS: ReadonlyMap<string, string> = new Map<string, string>([["cal", "\u{FE00}"], ["bfcal", "\u{FE00}"], ["scr", "\u{FE01}"], ["bfscr", "\u{FE01}"]]);
const FAMILY_STYLES: ReadonlyArray<string> = ["up", "", "cal", "up", "it", "bfup", "sfup", "tt", "bb", "frak", "scr", "bfit", "bfsfup", "sfit", "bfsfit", "bffrak",
    "bfcal", "bfscr", "bbit"];
const COMMAND_FAMILIES: ReadonlySet<number> = new Set<number>([5, 6, 12]);
const MISC_STYLES: ReadonlySet<string> = new Set<string>(["up", "it", "bb", "bbit", "bfup", "bfit", "bfsfup", "bfsfit"]);
const ALPHABETS: ReadonlyArray<string> = ["Latin", "latin", "Greek", "greek", "num"];
const STARTS: ReadonlyMap<string, number> = new Map<string, number>([["Latin", 0x41], ["latin", 0x61], ["Greek", 0x391], ["greek", 0x3B1], ["num", 0x30]]);
const MISC: ReadonlyMap<number, string> = new Map<number, string>([[0x2202, "it"], [0x2207, "up"], [0x131, "it"], [0x237, "it"], [0x3DC, "up"], [0x3DD, "up"]]);
const GREEK_VARIANTS: ReadonlySet<number> = new Set<number>([0x3D1, 0x3D5, 0x3D6, 0x3F0, 0x3F1, 0x3F5]);
const SPECIALS: ReadonlyMap<string, ReadonlyMap<number, number>> = new Map<string, ReadonlyMap<number, number>>([
    ["bb", new Map<number, number>([[0x3B3, 0x213D], [0x3C0, 0x213C], [0x393, 0x213E], [0x3A0, 0x213F]])],
    ["bbit", new Map<number, number>([[0x44, 0x2145], [0x64, 0x2146], [0x65, 0x2147], [0x69, 0x2148], [0x6A, 0x2149]])]]);
const VARIANT_CODES: ReadonlyMap<string, ReadonlyMap<number, number>> = new Map<string, ReadonlyMap<number, number>>(MATH_VARIANTS.map(
    ([variant, pairs]: readonly [string, ReadonlyArray<readonly [number, number]>]): [string, ReadonlyMap<number, number>] => [variant, new Map<number, number>(pairs)]));

export class TexMathFonts {

    readonly rootFamily: string | undefined;
    private readonly fonts: ReadonlyArray<TexMathFont>;
    private readonly resolver: TexFontResolver;
    private readonly symbols: TexSymbols;
    private readonly glyphs: Map<string, boolean> = new Map<string, boolean>();
    private readonly families: Map<string, string | undefined> = new Map<string, string | undefined>();
    private readonly standards: Map<string, boolean> = new Map<string, boolean>();
    private readonly scales: Map<string, readonly [number, number] | undefined> = new Map<string, readonly [number, number] | undefined>();
    private readonly noFont: TexCharacterFont;
    private readonly noFontBold: TexCharacterFont;

    constructor(fonts: ReadonlyArray<TexMathFont>, resolver: TexFontResolver, symbols: TexSymbols) {
        this.fonts = fonts;
        this.resolver = resolver;
        this.symbols = symbols;
        // The formula's own font is the operators font of the normal version that the file sets last.
        const face: number = this.face("normal", fonts.length);
        this.rootFamily = resolver.family(face < 0 ? undefined : fonts[face].name);
        const standard: boolean = this.standard(undefined);
        this.noFont = { style: "", changed: false, bold: false, standard };
        this.noFontBold = { style: "", changed: false, bold: true, standard };
    }

    declared(): boolean {
        return this.fonts.length > 0;
    }

    static variant(style: string, bold: boolean): string {
        const variant: string = STYLE_VARIANTS.get(style) ?? "normal";
        return bold ? BOLD_VARIANTS.get(variant) ?? variant : variant;
    }

    static selector(style: string): string | undefined {
        return SELECTORS.get(style);
    }

    substitute(style: string, text: string): string {
        // um-code-alphabets.dtx: the double-struck italic letters and the double-struck Greek letters are single characters of their own.
        const specials: ReadonlyMap<number, number> | undefined = SPECIALS.get(style);
        if (specials === undefined) {
            return text;
        }
        let result: string = "";
        for (const letter of text) {
            const code: number | undefined = specials.get(letter.codePointAt(0) as number);
            result += code === undefined ? letter : String.fromCodePoint(code);
        }
        return result;
    }

    character(code: number, family: number, styled: boolean, bold: boolean, version: string, count: number, points: number, style: number): TexCharacterFont {
        // The weight of a version that has a font of its own is the weight of that font.
        const bolded: boolean = bold && !this.versionFont(version, count);
        if (this.fonts.length === 0) {
            return bolded ? this.noFontBold : this.noFont;
        }
        const alphabet: string | undefined = this.alphabet(code);
        if (alphabet === undefined) {
            return this.result("", "", this.symbolFace(code, version, count), bolded, count, points, style);
        }
        const normal: string = alphabet === "misc" ? MISC.get(code) as string : (alphabet === "Greek" || alphabet === "num" ? "up" : "it");
        const command: boolean = styled && family >= 0 && family < FAMILY_STYLES.length && family !== 1;
        const input: string = command ? FAMILY_STYLES[family] : normal;
        let current: string = input;
        let explicit: boolean = command;
        let index: number = count - 1;
        while (index >= 0) {
            const font: TexMathFont = this.fonts[index];
            const range: TexFontRange | undefined = font.range;
            if (range !== undefined) {
                const output: string | undefined = this.inRange(font.name, range, code, alphabet, current, explicit);
                if (output !== undefined) {
                    return this.result(input, output, index, bolded, count, points, style);
                }
                index--;
                continue;
            }
            if (this.exists(font.name, current, code)) {
                return this.result(input, current, this.face(version, count), bolded, count, points, style);
            }
            // um-code-alphabets.dtx: a style that the font sets up but whose alphabet it lacks maps that alphabet to the normal
            // letters, which take the mathcodes in force; a style it does not set up leaves the earlier fonts' mapping.
            if (current !== normal && this.initialized(font.name, current, explicit && COMMAND_FAMILIES.has(family))) {
                current = normal;
                explicit = false;
                index = count - 1;
                continue;
            }
            index--;
        }
        return this.result(input, current, -1, bolded, count, points, style);
    }

    private result(input: string, output: string, face: number, bold: boolean, count: number, points: number, style: number): TexCharacterFont {
        const name: string | undefined = face < 0 ? undefined : this.sized(face, count, points, style);
        const family: string | undefined = this.family(name);
        const result: TexCharacterFont = { style: output, changed: output !== input, bold, standard: this.standard(name) };
        if (family !== this.rootFamily && family !== undefined) {
            result.family = family;
        }
        return result;
    }

    private family(name: string | undefined): string | undefined {
        const key: string = name ?? "";
        if (!this.families.has(key)) {
            this.families.set(key, this.resolver.family(name));
        }
        return this.families.get(key);
    }

    private standard(name: string | undefined): boolean {
        const key: string = name ?? "";
        let found: boolean | undefined = this.standards.get(key);
        if (found === undefined) {
            found = this.resolver.standard(name);
            this.standards.set(key, found);
        }
        return found;
    }

    private alphabet(code: number): string | undefined {
        if (code >= 0x41 && code <= 0x5A) {
            return "Latin";
        }
        if (code >= 0x61 && code <= 0x7A) {
            return "latin";
        }
        if (code >= 0x30 && code <= 0x39) {
            return "num";
        }
        if ((code >= 0x391 && code <= 0x3A9 && code !== 0x3A2) || code === 0x3F4) {
            return "Greek";
        }
        if ((code >= 0x3B1 && code <= 0x3C9) || GREEK_VARIANTS.has(code)) {
            return "greek";
        }
        return MISC.has(code) ? "misc" : undefined;
    }

    private styled(style: string, code: number): number | undefined {
        // um-code-usv.dtx: the code point of a character in a style; upright is the character itself.
        const special: number | undefined = SPECIALS.get(style)?.get(code);
        if (special !== undefined) {
            return special;
        }
        if (style === "up") {
            return code;
        }
        if (style === "bbit") {
            return undefined;
        }
        const variant: string | undefined = STYLE_VARIANTS.get(style);
        return variant === undefined ? undefined : VARIANT_CODES.get(variant)?.get(code);
    }

    private exists(name: string, style: string, code: number): boolean {
        // um-code-alphabets.dtx: an alphabet is in the font when the glyph of its first letter is; a character of its own, such as
        // the partial sign, when its glyph is.
        const own: boolean = MISC.has(code) || SPECIALS.get(style)?.has(code) === true;
        const alphabet: string | undefined = own ? undefined : this.alphabet(code);
        const probe: number | undefined = this.styled(style, alphabet === undefined ? code : STARTS.get(alphabet) as number);
        return probe !== undefined && this.has(name, probe);
    }

    private initialized(name: string, style: string, command: boolean): boolean {
        // um-code-alphabets.dtx: a style is set up when it has characters of its own, when a command of the bf, sf or bfsf
        // families reaches it, or when the font has one of its alphabets.
        if (MISC_STYLES.has(style) || command) {
            return true;
        }
        for (const alphabet of ALPHABETS) {
            const probe: number | undefined = this.styled(style, STARTS.get(alphabet) as number);
            if (probe !== undefined && this.has(name, probe)) {
                return true;
            }
        }
        return false;
    }

    private has(name: string, code: number): boolean {
        const key: string = name + "\u{0}" + code;
        let found: boolean | undefined = this.glyphs.get(key);
        if (found === undefined) {
            found = this.resolver.has(name, code);
            this.glyphs.set(key, found);
        }
        return found;
    }

    private inRange(name: string, range: TexFontRange, code: number, alphabet: string, style: string, explicit: boolean): string | undefined {
        // um-code-fontopt.dtx: a named range maps its alphabets to the style after ->, or upright where the font lacks it; a slot or
        // class takes a letter by its own slot, and a letter of a style command by its styled slot, which must be \mathalpha.
        const alphabets: ReadonlyArray<TexFontAlphabet> = range.alphabets;
        for (let index: number = alphabets.length - 1; index >= 0; index--) {
            const entry: TexFontAlphabet = alphabets[index];
            if (entry.style === style && (entry.alphabets.length === 0 || entry.alphabets.includes(alphabet))) {
                return this.exists(name, entry.remap, code) ? entry.remap : "up";
            }
        }
        if (!explicit) {
            return this.inSlots(range, code) || (alphabet !== "num" && range.classes.includes("alpha")) ? style : undefined;
        }
        const output: number | undefined = this.styled(style, code);
        const symbol: TexSymbol | undefined = output === undefined ? undefined : this.symbols.character(output);
        return symbol !== undefined && symbol.texClass === "alpha" && (this.inSlots(range, symbol.codepoint) || range.classes.includes("alpha")) ? style : undefined;
    }

    private inSlots(range: TexFontRange, code: number): boolean {
        for (const [from, to] of range.slots) {
            if (code >= from && code <= to) {
                return true;
            }
        }
        return false;
    }

    private symbolFace(code: number, version: string, count: number): number {
        // um-code-fontopt.dtx: a range takes the symbols of its slots and classes; a font without a range takes every symbol.
        const symbol: TexSymbol | undefined = this.symbols.character(code);
        for (let index: number = count - 1; index >= 0; index--) {
            const range: TexFontRange | undefined = this.fonts[index].range;
            if (range === undefined) {
                return this.face(version, count);
            }
            if (this.inSlots(range, code) || (symbol !== undefined && range.classes.includes(symbol.texClass))) {
                return index;
            }
        }
        return -1;
    }

    private face(version: string, count: number): number {
        // um-code-main.dtx: a font without a range is the operators font of its version, and one of the normal version also of
        // the bold version; a version that no font names keeps the fonts of the normal version.
        for (let index: number = count - 1; index >= 0; index--) {
            const font: TexMathFont = this.fonts[index];
            if (font.range === undefined && (font.version === version || (version === "bold" && font.version === "normal"))) {
                return index;
            }
        }
        return version === "normal" || version === "bold" ? -1 : this.face("normal", count);
    }

    private versionFont(version: string, count: number): boolean {
        if (version === "normal") {
            return false;
        }
        for (let index: number = 0; index < count && index < this.fonts.length; index++) {
            const font: TexMathFont = this.fonts[index];
            if (font.range === undefined && font.version === version) {
                return true;
            }
        }
        return false;
    }

    private sized(face: number, count: number, points: number, style: number): string {
        // um-code-main.dtx: the script font serves sizes from halfway between the script and scriptscript sizes up to halfway
        // between the text and script sizes, the scriptscript font the sizes below; both from the last font without a range.
        const font: TexMathFont = this.fonts[face];
        if (font.script === font.name && font.scriptScript === font.name) {
            return font.name;
        }
        let size: number = points;
        if (style >= 2) {
            const [script, scriptScript]: readonly [number, number] = this.scriptSizes(points, count);
            size = style === 2 ? script : scriptScript;
        }
        const [textScript, scriptScriptLimit]: readonly [number, number] = this.thresholds(face);
        if (size >= textScript) {
            return font.name;
        }
        return size >= scriptScriptLimit ? font.script : font.scriptScript;
    }

    private scriptSizes(points: number, count: number): readonly [number, number] {
        // um-code-main.dtx: \DeclareMathSizes gives the size at which a font is set the script sizes of its MATH table.
        for (let index: number = Math.min(count, this.fonts.length) - 1; index >= 0; index--) {
            const font: TexMathFont = this.fonts[index];
            if (font.range === undefined && font.size === points) {
                const scales: readonly [number, number] | undefined = this.scaleDowns(font.name);
                if (scales !== undefined) {
                    return [points * scales[0], points * scales[1]];
                }
            }
        }
        return TexCommands.scriptSizes(points);
    }

    private thresholds(face: number): readonly [number, number] {
        let main: number = face;
        while (main >= 0 && this.fonts[main].range !== undefined) {
            main--;
        }
        if (main < 0) {
            return [0, 0];
        }
        const font: TexMathFont = this.fonts[main];
        const scales: readonly [number, number] | undefined = this.scaleDowns(font.name);
        const script: number = scales === undefined ? 0 : font.size * scales[0];
        const scriptScript: number = scales === undefined ? 0 : font.size * scales[1];
        return [(font.size + script) / 2, (script + scriptScript) / 2];
    }

    private scaleDowns(name: string): readonly [number, number] | undefined {
        if (!this.scales.has(name)) {
            this.scales.set(name, this.resolver.scaleDowns(name));
        }
        return this.scales.get(name);
    }
}
