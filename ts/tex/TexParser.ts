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

import { TexAlignment } from "./TexAlignment.js";
import { TexColors } from "./TexColors.js";
import { TexCommands } from "./TexCommands.js";
import { TexMacros } from "./TexMacros.js";
import type { TexAtom, TexClass, TexDocument, TexFormula, TexFraction, TexGlue, TexGraphicBox, TexHItem, TexHList, TexList, TexMathFont, TexMeaning, TexNode, TexNucleus,
    TexRow, TexTable as TexTableNode, TexToken, TexVBox } from "./TexNodes.js";
import { TexPrelude } from "./TexPrelude.js";
import { TexState, TexTable } from "./TexState.js";
import type { TexSymbol } from "./TexSymbols.js";
import { TexSymbols } from "./TexSymbols.js";
import { TexTokenizer } from "./TexTokenizer.js";

export interface TexTarget {
    math?: TexList;
    text?: TexHList;
    mode: number;
}

export interface TexNumbering {
    tag?: TexHList;
    tagTokens?: ReadonlyArray<TexToken>;
    suppressed: boolean;
    labels: Array<string>;
}

interface TexTerminator {
    name: string;
    group: number;
}

const CONTROL: number = TexTokenizer.CONTROL;
const ACTIVE: number = TexTokenizer.ACTIVE;
const UNITY: number = TexMacros.UNITY;
const CLASS_NAMES: ReadonlyArray<TexClass> = ["ord", "op", "bin", "rel", "open", "close", "punct", "ord"];
const SYMBOL_CLASSES: ReadonlyMap<string, number> = new Map<string, number>([["ord", 0], ["op", 1], ["bin", 2], ["rel", 3], ["open", 4], ["close", 5],
    ["punct", 6], ["alpha", 7], ["fence", 8], ["accent", 9], ["accentwide", 10], ["botaccent", 11], ["botaccentwide", 12], ["over", 13], ["under", 14],
    ["accentoverlay", 15]]);
const LETTER: RegExp = /^\p{L}$/u;
const DIGIT: RegExp = /^\p{Nd}$/u;
const TRANSPARENT: ReadonlySet<number> = new Set<number>([TexState.SEMI_SIMPLE_GROUP, TexState.MATH_SHIFT_GROUP, TexState.MATH_LEFT_GROUP]);
const DELIMITER_CODES: ReadonlyArray<readonly [string, number]> = [["(", 0x28], [")", 0x29], ["[", 0x5B], ["]", 0x5D], ["<", 0x27E8], [">", 0x27E9],
    ["/", 0x2F], ["|", 0x7C], ["\\", 0x5C]];
const SELF_DELIMITERS: ReadonlyArray<number> = [0x2191, 0x2193, 0x2195, 0x219F, 0x21A1, 0x21A5, 0x21A7, 0x21A8, 0x21BE, 0x21BF, 0x21C2, 0x21C3, 0x21C5, 0x21F5,
    0x21C8, 0x21CA, 0x21D1, 0x21D3, 0x21D5, 0x21DE, 0x21DF, 0x21E1, 0x21E3, 0x21E7, 0x21E9, 0x21EA, 0x21F3];
const SLASHES: ReadonlyArray<number> = [0x2F, 0x2044, 0x2215];
const DELIMITER_CLASSES: ReadonlySet<string> = new Set<string>(["open", "close", "fence"]);
const OML: ReadonlyMap<number, number> = new Map<number, number>([[0x0B, 0x3B1], [0x0C, 0x3B2], [0x0D, 0x3B3], [0x0E, 0x3B4], [0x0F, 0x3F5], [0x10, 0x3B6],
    [0x11, 0x3B7], [0x12, 0x3B8], [0x13, 0x3B9], [0x14, 0x3BA], [0x15, 0x3BB], [0x16, 0x3BC], [0x17, 0x3BD], [0x18, 0x3BE], [0x19, 0x3C0], [0x1A, 0x3C1],
    [0x1B, 0x3C3], [0x1C, 0x3C4], [0x1D, 0x3C5], [0x1E, 0x3D5], [0x1F, 0x3C7], [0x20, 0x3C8], [0x21, 0x3C9], [0x22, 0x3B5], [0x23, 0x3D1], [0x24, 0x3D6],
    [0x25, 0x3F1], [0x26, 0x3C2], [0x27, 0x3C6], [0x3A, 0x2E], [0x3B, 0x2C], [0x3C, 0x3C], [0x3D, 0x2F], [0x3E, 0x3E], [0x3F, 0x22C6], [0x40, 0x2202],
    [0x7B, 0x131], [0x7C, 0x237], [0x7D, 0x2118]]);
const OMS: ReadonlyMap<number, number> = new Map<number, number>([[0x00, 0x2212], [0x01, 0x22C5], [0x02, 0xD7], [0x03, 0x2217], [0x04, 0xF7], [0x05, 0x22C4],
    [0x06, 0xB1], [0x07, 0x2213], [0x08, 0x2295], [0x09, 0x2296], [0x0A, 0x2297], [0x0B, 0x2298], [0x0C, 0x2299], [0x0D, 0x25EF], [0x0E, 0x2218],
    [0x0F, 0x2219], [0x10, 0x224D], [0x11, 0x2261], [0x12, 0x2286], [0x13, 0x2287], [0x14, 0x2264], [0x15, 0x2265], [0x16, 0x2AAF], [0x17, 0x2AB0],
    [0x18, 0x223C], [0x19, 0x2248], [0x1A, 0x2282], [0x1B, 0x2283], [0x1C, 0x226A], [0x1D, 0x226B], [0x1E, 0x227A], [0x1F, 0x227B], [0x20, 0x2190],
    [0x21, 0x2192], [0x22, 0x2191], [0x23, 0x2193], [0x24, 0x2194], [0x25, 0x2197], [0x26, 0x2198], [0x27, 0x2243], [0x28, 0x21D0], [0x29, 0x21D2],
    [0x2A, 0x21D1], [0x2B, 0x21D3], [0x2C, 0x21D4], [0x2D, 0x2196], [0x2E, 0x2199], [0x2F, 0x221D], [0x30, 0x2032], [0x31, 0x221E], [0x32, 0x2208],
    [0x33, 0x220B], [0x34, 0x25B3], [0x35, 0x25BD], [0x36, 0x338], [0x38, 0x2200], [0x39, 0x2203], [0x3A, 0xAC], [0x3B, 0x2205], [0x3C, 0x211C],
    [0x3D, 0x2111], [0x3E, 0x22A4], [0x3F, 0x22A5], [0x40, 0x2135], [0x5B, 0x222A], [0x5C, 0x2229], [0x5D, 0x228E], [0x5E, 0x2227], [0x5F, 0x2228],
    [0x60, 0x22A2], [0x61, 0x22A3], [0x62, 0x230A], [0x63, 0x230B], [0x64, 0x2308], [0x65, 0x2309], [0x66, 0x7B], [0x67, 0x7D], [0x68, 0x27E8], [0x69, 0x27E9],
    [0x6A, 0x7C], [0x6B, 0x2016], [0x6C, 0x2195], [0x6D, 0x21D5], [0x6E, 0x5C], [0x6F, 0x2240], [0x70, 0x221A], [0x71, 0x2A3F], [0x72, 0x2207], [0x73, 0x222B],
    [0x74, 0x2294], [0x75, 0x2293], [0x76, 0x2291], [0x77, 0x2292], [0x78, 0xA7], [0x79, 0x2020], [0x7A, 0x2021], [0x7B, 0xB6], [0x7C, 0x2663], [0x7D, 0x2662],
    [0x7E, 0x2661], [0x7F, 0x2660]]);
const OT1_GREEK: ReadonlyArray<number> = [0x393, 0x394, 0x398, 0x39B, 0x39E, 0x3A0, 0x3A3, 0x3A5, 0x3A6, 0x3A8, 0x3A9];
const INTERWORD: number = 0.333334;
const PRIMITIVE_NATIVES: ReadonlyArray<string> = ["\\"];
const NOLIMITS_OPERATORS: ReadonlyArray<string> = ["\\int", "\\iint", "\\iiint", "\\iiiint", "\\oint", "\\oiint", "\\oiiint", "\\intclockwise",
    "\\varointclockwise", "\\ointctrclockwise", "\\sumint", "\\intbar", "\\intBar", "\\fint", "\\cirfnint", "\\awint", "\\rppolint", "\\scpolint", "\\npolint",
    "\\pointint", "\\sqint", "\\intlarhk", "\\intx", "\\intcap", "\\intcup", "\\upint", "\\lowint"];

export class TexParser {

    static readonly PARAGRAPH: number = 0;
    static readonly HBOX: number = 1;
    static readonly VBOX: number = 2;
    static readonly MATH: number = 3;
    static readonly LIMITS: number = 1;
    static readonly NOLIMITS: number = 2;

    readonly state: TexState;
    readonly macros: TexMacros;
    readonly problems: Array<string> = [];
    readonly symbols: TexSymbols = new TexSymbols();
    readonly colors: TexColors = new TexColors();
    readonly graphics: Array<TexGraphicBox> = [];
    readonly labels: Map<string, ReadonlyArray<TexToken>> = new Map<string, ReadonlyArray<TexToken>>();
    readonly known: ReadonlyMap<string, ReadonlyArray<TexToken>>;
    readonly referenced: Set<string> = new Set<string>();
    private readonly referencedBefore: ReadonlySet<string>;
    unresolved: boolean = false;
    classLoaded: boolean = false;
    baseSize: number = 10;
    leqno: boolean = false;
    finished: boolean = false;
    inDocument: boolean = false;
    ignoreAfterEnd: boolean = false;
    numbering: TexNumbering | undefined;
    rightDelimiter: string | undefined;
    cellToken: TexToken | undefined;
    vTemplate: ReadonlyArray<TexToken> | undefined;
    readonly mathFonts: Array<TexMathFont> = [];
    readonly versions: Set<string> = new Set<string>(["normal", "bold"]);
    readonly boxes: TexTable<number, TexHList> = new TexTable<number, TexHList>();
    readonly nolimits: Array<string> = [...NOLIMITS_OPERATORS];
    private readonly commands: TexCommands;
    private readonly alignment: TexAlignment;
    private readonly terminators: Array<TexTerminator> = [];
    private readonly marks: Array<number> = [];
    private ligature: boolean = false;
    private accent: string | undefined;

    constructor(known: ReadonlyMap<string, ReadonlyArray<TexToken>>, referencedBefore: ReadonlySet<string>) {
        this.known = known;
        this.referencedBefore = referencedBefore;
        this.state = new TexState((name: string): TexMeaning | undefined => this.symbolMeaning(name));
        this.macros = new TexMacros(this.state, this.problems, (): number => Math.round(this.size() * UNITY));
        this.commands = new TexCommands(this);
        this.alignment = new TexAlignment(this);
        for (const name of [...PRIMITIVE_NATIVES, ...this.commands.names(), ...this.alignment.names()]) {
            this.state.define(this.state.meanings, name, { type: "primitive", name, code: 1 }, true);
        }
        this.state.define(this.state.meanings, "@sptoken", { type: "character", category: TexTokenizer.SPACER, text: " " }, true);
        this.state.define(this.state.registers, "@size", this.baseSize, true);
        this.state.define(this.state.registers, "@font", 0, true);
        this.state.define(this.state.registers, "@null", 0, true);
        this.state.define(this.state.registers, "@bold", 0, true);
        this.state.define(this.state.registers, "@version", "normal", true);
        this.defaultCodes();
    }

    private symbolMeaning(name: string): TexMeaning | undefined {
        // amsmath's \varGamma and the other italic capitals are the capitals in the letter family.
        if (name.startsWith("var") && /^var[A-Z]/.test(name)) {
            const capital: TexSymbol | undefined = this.symbols.greekLetter(name.substring(3));
            if (capital !== undefined) {
                return { type: "symbol", codepoint: capital.codepoint, texClass: 0, family: 1 };
            }
        }
        const greek: TexSymbol | undefined = this.symbols.greekLetter(name);
        if (greek !== undefined) {
            // fontdef.dtx: lowercase Greek is \mathord in the letters, capitals are \mathalpha in operators, upright.
            const capital: boolean = /^[A-Z]/.test(name);
            return { type: "symbol", codepoint: greek.codepoint, texClass: capital ? 7 : 0, family: capital ? 0 : 1 };
        }
        // um-code-compat.dtx: beside mathtools, \Uoverbracket and \Uunderbracket are unicode-math's \overbracket and \underbracket.
        const symbol: TexSymbol | undefined = this.symbols.named(name === "Uoverbracket" || name === "Uunderbracket" ? name.substring(1) : name);
        if (symbol === undefined) {
            return undefined;
        }
        const texClass: number = SYMBOL_CLASSES.get(symbol.texClass) ?? 0;
        return { type: "symbol", codepoint: symbol.codepoint, texClass, family: texClass === 7 ? 1 : 0 };
    }

    private defaultCodes(): void {
        // fontdef.dtx, \DeclareMathSymbol for the ASCII characters, as unicode-math gives them Unicode code points.
        for (let code: number = 0x41; code <= 0x7A; code++) {
            if (code <= 0x5A || code >= 0x61) {
                this.state.define(this.state.mathcodes, code, TexMacros.extendedMathcode(7, 1, code), true);
            }
        }
        for (let code: number = 0x30; code <= 0x39; code++) {
            this.state.define(this.state.mathcodes, code, TexMacros.extendedMathcode(7, 0, code), true);
        }
        const codes: ReadonlyArray<readonly [string, number, number]> = [["+", 2, 0x2B], ["-", 2, 0x2212], ["*", 2, 0x2217], ["=", 3, 0x3D], ["<", 3, 0x3C],
            [">", 3, 0x3E], [":", 3, 0x3A], [",", 6, 0x2C], [";", 6, 0x3B], ["!", 5, 0x21], ["?", 5, 0x3F], ["(", 4, 0x28], ["[", 4, 0x5B], [")", 5, 0x29],
            ["]", 5, 0x5D], [".", 0, 0x2E], ["/", 0, 0x2F], ["|", 0, 0x7C]];
        for (const [character, texClass, codepoint] of codes) {
            this.state.define(this.state.mathcodes, character.charCodeAt(0), TexMacros.extendedMathcode(texClass, 0, codepoint), true);
        }
        for (const [character, codepoint] of DELIMITER_CODES) {
            this.state.define(this.state.delcodes, character.charCodeAt(0), TexMacros.UNICODE_DELIMITER + codepoint, true);
        }
        // um-code-main.dtx, \@@_setup_delcodes: the vertical arrows are delimiters too, and the slashes the slash-delimiter character.
        for (const code of SELF_DELIMITERS) {
            this.state.define(this.state.delcodes, code, TexMacros.UNICODE_DELIMITER + code, true);
        }
        this.slashDelimiter(0x2F);
        this.state.define(this.state.delcodes, 0x2E, 0, true);
    }

    slashDelimiter(codepoint: number): void {
        for (const code of SLASHES) {
            this.state.define(this.state.delcodes, code, TexMacros.UNICODE_DELIMITER + codepoint, true);
        }
    }

    private delcodeOf(code: number): number {
        // um-code-setchar.dtx, \@@_set_mathsymbol: an open, close or fence character is a delimiter of itself.
        const value: number | undefined = this.state.delcodes.get(code);
        if (value !== undefined) {
            return value;
        }
        const symbol: TexSymbol | undefined = this.symbols.character(code);
        return symbol !== undefined && DELIMITER_CLASSES.has(symbol.texClass) ? TexMacros.UNICODE_DELIMITER + code : -1;
    }

    parse(source: string): TexDocument {
        this.macros.pushFile(new TexPrelude().source());
        this.run([]);
        this.macros.pushFile(source);
        const items: TexHList = [];
        const reason: string = this.textList(items, TexState.BOTTOM_GROUP, TexParser.PARAGRAPH);
        if (reason === "eof" && !this.finished) {
            this.endLines(items);
            this.endOfFile();
        }
        return { items, classLoaded: this.classLoaded, baseSize: this.baseSize, leqno: this.leqno, graphics: this.graphics, mathFonts: this.mathFonts };
    }

    private run(items: TexHList): void {
        // The prelude is read as the format is, in vertical mode, and gives no material.
        this.textList(items, TexState.BOTTOM_GROUP, TexParser.PARAGRAPH);
        this.macros.mode = 1;
    }

    private endOfFile(): void {
        // The end of a formula file ends the document as \end{document} would: an open environment is LaTeX's error, an open
        // group or condition TeX's warning.
        const environment: string = this.expandText([this.control("@currenvir")]);
        if (environment !== "" && environment !== "document") {
            const line: string = this.expandText([this.control("@currenvline")]);
            throw new Error("\\begin{" + environment + "} on input line " + line + " ended by \\end{document}");
        }
        // The group of \begin{document} is the one \end{document} would have closed.
        const depth: number = this.state.depth - (this.inDocument ? 1 : 0);
        if (depth > 0) {
            this.problem("(\\end occurred inside a group at level " + depth + ")");
        }
        const condition: string | undefined = this.macros.openCondition;
        if (condition !== undefined) {
            this.problem("(\\end occurred when " + condition + " was incomplete)");
        }
    }

    problem(message: string): void {
        this.macros.problem(message);
    }

    control(name: string): TexToken {
        return { category: CONTROL, text: name };
    }

    tokenize(text: string): Array<TexToken> {
        const tokenizer: TexTokenizer = new TexTokenizer(text, (code: number) => this.state.catcode(code), () => -1, () => undefined);
        const tokens: Array<TexToken> = [];
        for (let token: TexToken | undefined = tokenizer.next(); token !== undefined; token = tokenizer.next()) {
            tokens.push(token);
        }
        return tokens;
    }

    expandText(tokens: ReadonlyArray<TexToken>): string {
        return this.macros.expandedText(tokens);
    }

    execute(tokens: ReadonlyArray<TexToken>): void {
        // Assignments given as tokens, such as \refstepcounter, run before what follows them.
        this.marks.push(this.state.depth);
        this.macros.backList([...tokens, TexMacros.END_MARK]);
        const ignored: TexHList = [];
        const mode: number = this.macros.mode;
        this.textList(ignored, TexState.BOTTOM_GROUP, TexParser.HBOX);
        this.macros.mode = mode;
        this.marks.pop();
    }

    dimension(tokens: ReadonlyArray<TexToken>): number {
        // A length given as an argument is scanned as TeX scans one, and what follows it in the argument is dropped.
        this.macros.backList([...tokens, TexMacros.END_MARK]);
        const value: number = this.macros.scanDimen(false, false);
        this.skipToMark();
        return value;
    }

    integer(tokens: ReadonlyArray<TexToken>): number {
        this.macros.backList([...tokens, TexMacros.END_MARK]);
        const value: number = this.macros.scanInt();
        this.skipToMark();
        return value;
    }

    glue(tokens: ReadonlyArray<TexToken>): TexGlue {
        this.macros.backList([...tokens, TexMacros.END_MARK]);
        const value: TexGlue = this.macros.scanGlue(false);
        this.skipToMark();
        return value;
    }

    private endArgument(): void {
        // A box closed before the end of its argument: the rest is read outside the box, as TeX reads it, and the brace that
        // closed the argument is one too many.
        const rest: Array<TexToken> = [];
        for (let token: TexToken | undefined = this.macros.getNext(); token !== undefined && token.category !== TexTokenizer.END_MARK;
            token = this.macros.getNext()) {
            rest.push(token);
        }
        this.problem("Too many }'s");
        this.macros.backList(rest);
    }

    skipToMark(): void {
        for (let token: TexToken | undefined = this.macros.getNext(); token !== undefined; token = this.macros.getNext()) {
            if (token.category === TexTokenizer.END_MARK) {
                return;
            }
        }
    }

    size(): number {
        return this.state.integer("@size");
    }

    color(): string | undefined {
        return this.state.text("@color");
    }

    bold(): boolean {
        return this.state.integer("@bold") > 0;
    }

    version(): string {
        return this.state.text("@version") ?? "normal";
    }

    rem(sp: number): number {
        return sp / UNITY / 10;
    }

    cssLength(rem: number): string {
        // tex.web §103: a dimension prints rounded, so 26214sp is 0.4pt and not the binary fraction it stands for.
        return Math.round(rem * 10000) / 10000 + "rem";
    }

    mu(sp: number): number {
        return sp / UNITY / 18;
    }

    pushTerminator(name: string, group: number): void {
        this.terminators.push({ name, group });
    }

    popTerminator(): void {
        this.terminators.pop();
    }

    reachesCell(): boolean {
        return this.state.reaches(TexState.ALIGN_GROUP, TRANSPARENT);
    }

    offSave(token: TexToken): void {
        // tex.web §1064: the token that would close another group is put back after the closing of the current one.
        this.macros.backInput(token);
        switch (this.state.groupType) {
            case TexState.BOTTOM_GROUP:
                return;
            case TexState.SEMI_SIMPLE_GROUP:
                this.problem("Missing \\endgroup inserted");
                this.macros.backInput(this.control("endgroup"));
                return;
            case TexState.MATH_SHIFT_GROUP:
                this.problem("Missing $ inserted");
                this.macros.backInput({ category: TexTokenizer.MATH_SHIFT, text: "$" });
                return;
            case TexState.MATH_LEFT_GROUP:
                this.problem("Missing \\right. inserted");
                this.macros.backList([this.control("right"), { category: TexTokenizer.OTHER, text: "." }]);
                return;
            default:
                this.problem("Missing } inserted");
                this.macros.backInput({ category: TexTokenizer.RIGHT_BRACE, text: "}" });
                return;
        }
    }

    insertDollar(token: TexToken): void {
        // tex.web §1047: a math-only command outside math starts a formula there.
        this.problem("Missing $ inserted");
        this.macros.backInput(token);
        this.macros.backInput({ category: TexTokenizer.MATH_SHIFT, text: "$" });
    }

    private endMark(): boolean {
        // An argument given as tokens ends at its mark; a mark met inside a group of its own closes that group first.
        const depth: number | undefined = this.marks[this.marks.length - 1];
        if (depth === undefined || this.state.depth <= depth) {
            return true;
        }
        this.offSave(TexMacros.END_MARK);
        return false;
    }

    leaveGroup(): void {
        const after: Array<TexToken> = this.state.leaveGroup();
        if (after.length > 0) {
            this.macros.backList(after);
        }
    }

    textArgument(tokens: ReadonlyArray<TexToken>, mode: number): TexHList {
        // A text argument read as a box of its own: a group in restricted horizontal mode.
        const items: TexHList = [];
        const saved: readonly [number, boolean] = this.setMode(mode === TexParser.VBOX ? 1 : 2, true);
        this.marks.push(this.state.depth);
        this.macros.backList([...tokens, TexMacros.END_MARK]);
        this.state.enterGroup(TexState.BOX_GROUP);
        this.marks[this.marks.length - 1] = this.state.depth;
        if (this.textList(items, TexState.BOX_GROUP, mode) !== "endmark") {
            this.endArgument();
        }
        this.leaveGroup();
        this.marks.pop();
        this.restoreMode(saved);
        return items;
    }

    mathArgument(tokens: ReadonlyArray<TexToken>): TexList {
        return this.versionedArgument(tokens)[0];
    }

    versionedArgument(tokens: ReadonlyArray<TexToken>): readonly [TexList, string] {
        // The math version of an argument set as a formula of its own is the one in force where the argument ends.
        const list: TexList = [];
        const saved: readonly [number, boolean] = this.setMode(3, this.macros.inner);
        this.marks.push(this.state.depth);
        this.macros.backList([...tokens, TexMacros.END_MARK]);
        this.state.enterGroup(TexState.MATH_GROUP);
        this.marks[this.marks.length - 1] = this.state.depth;
        if (this.mathList(list, TexState.MATH_GROUP, false) !== "endmark") {
            this.endArgument();
        }
        const version: string = this.version();
        this.leaveGroup();
        this.marks.pop();
        this.restoreMode(saved);
        return [list, version];
    }

    textGroup(mode: number): TexHList {
        return this.boxGroup(mode, (items: TexHList): TexHList => items);
    }

    verticalGroup(height: number | undefined, vertical: string): TexTableNode {
        // tex.web §1086: the box is packaged before its group ends, with the interline glue in force inside it.
        return this.boxGroup(TexParser.VBOX, (items: TexHList): TexTableNode => this.verticalBox(items, height, vertical));
    }

    private boxGroup<T>(mode: number, finish: (items: TexHList) => T): T {
        // The braces of a box: a left brace, then text up to the matching right brace.
        this.macros.scanLeftBrace();
        // tex.web §1083: a \vbox, \vtop or \vcenter starts internal vertical mode, an \hbox restricted horizontal mode.
        const saved: readonly [number, boolean] = this.setMode(mode === TexParser.VBOX ? 1 : 2, true);
        this.state.enterGroup(TexState.BOX_GROUP);
        const items: TexHList = [];
        this.macros.backList(this.state.tokens(mode === TexParser.VBOX ? "everyvbox" : "everyhbox"));
        this.textList(items, TexState.BOX_GROUP, mode);
        const result: T = finish(items);
        this.leaveGroup();
        this.restoreMode(saved);
        return result;
    }

    private verticalBox(items: TexHList, height: number | undefined, vertical: string): TexTableNode {
        // A vertical box is a column of its lines, the boxes and the paragraphs of its list, and of its glue.
        const rows: Array<TexRow> = [];
        let line: TexHList = [];
        const close: () => void = (): void => {
            if (line.length > 0) {
                rows.push({ cells: [{ text: line, span: 1, align: "left", paddingStart: 0, paddingEnd: 0, style: -1 }], depth: 0, gap: 0 });
            }
            line = [];
        };
        for (const item of items) {
            if (item.kind !== "par" && item.kind !== "newline") {
                line.push(item);
                continue;
            }
            close();
            if (item.kind === "par" && item.glue !== undefined) {
                const glue: TexGlue = item.glue;
                rows.push({ cells: [], depth: 0, gap: 0, glue: { width: this.rem(glue.width), stretch: this.rem(glue.stretch), stretchOrder: glue.stretchOrder,
                    shrink: this.rem(glue.shrink), shrinkOrder: glue.shrinkOrder } });
            }
        }
        close();
        const vbox: TexVBox = { items, size: this.size(), baselineskip: this.rem(this.state.glue("baselineskip").width), lineskip: this.rem(this.state.glue("lineskip").width),
            lineskiplimit: this.rem(this.state.integer("lineskiplimit")) };
        if (height !== undefined) {
            vbox.height = height;
        }
        return { kind: "table", rows, columns: 1, layout: "vbox", display: false, vertical, strut: true, pairs: 1, vbox };
    }

    mathGroup(): TexList {
        this.macros.scanLeftBrace();
        return this.mathGroupBody();
    }

    private mathGroupBody(): TexList {
        this.state.enterGroup(TexState.MATH_GROUP);
        const list: TexList = [];
        this.mathList(list, TexState.MATH_GROUP, false);
        this.leaveGroup();
        return list;
    }

    setMode(mode: number, inner: boolean): readonly [number, boolean] {
        const saved: readonly [number, boolean] = [this.macros.mode, this.macros.inner];
        this.macros.mode = mode;
        this.macros.inner = inner;
        return saved;
    }

    restoreMode(saved: readonly [number, boolean]): void {
        this.macros.mode = saved[0];
        this.macros.inner = saved[1];
    }

    formula(list: TexList, display: boolean, tag?: TexHList, leqno: boolean = false): TexFormula {
        // tex.web §1194 and §1196: the math glue, the null delimiter space and the fonts are those in force where the formula ends,
        // before the group of the formula closes.
        const spacing: readonly [number, number, number] = [this.muGlue("thinmuskip"), this.muGlue("medmuskip"), this.muGlue("thickmuskip")];
        const formula: TexFormula = { list, display, spacing, nulldelimiter: this.rem(this.state.integer("nulldelimiterspace")), leqno,
            version: this.version(), fonts: this.mathFonts.length };
        if (tag !== undefined) {
            formula.tag = tag;
        }
        return formula;
    }

    private muGlue(name: string): number {
        return this.state.glue(name).width / UNITY;
    }

    chars(text: string): TexHItem {
        const item: TexHItem = { kind: "chars", text, caps: false, size: this.size() };
        const color: string | undefined = this.color();
        if (color !== undefined) {
            item.color = color;
        }
        return item;
    }

    appendNucleus(target: TexTarget, nucleus: TexNucleus, texClass: TexClass = "ord"): void {
        if (target.math !== undefined) {
            target.math.push({ kind: "atom", texClass, nucleus });
            return;
        }
        const items: TexHList = target.text as TexHList;
        const item: TexHItem = { kind: "box", nucleus, size: this.size() };
        const color: string | undefined = this.color();
        if (color !== undefined) {
            item.color = color;
        }
        items.push(item);
        if (this.macros.mode === 1 && (target.mode === TexParser.PARAGRAPH || target.mode === TexParser.VBOX)) {
            // tex.web §1076: a box in vertical mode is a line of its own between paragraphs.
            items.push({ kind: "par" });
        }
        this.ligature = false;
    }

    leaveVertical(): void {
        if (this.macros.mode === 1) {
            this.newParagraph();
        }
    }

    beginParagraph(token: TexToken, target: TexTarget): boolean {
        // tex.web §1090: a horizontal command in vertical mode is read again once the paragraph has started and \everypar has
        // been inserted before it.
        if (target.text === undefined || this.macros.mode !== 1) {
            return false;
        }
        this.macros.backInput(token);
        this.newParagraph();
        return true;
    }

    private newParagraph(): void {
        // tex.web §1091: horizontal mode starts, then \everypar.
        this.macros.mode = 2;
        this.macros.inner = false;
        if (this.classLoaded && !this.inDocument) {
            this.problem("Missing \\begin{document}");
        }
        this.ligature = false;
        this.macros.backList(this.state.tokens("everypar"));
    }

    private undefinedCommand(token: TexToken, target: TexTarget): void {
        // TeX reports "Undefined control sequence"; the image shows the name where the command was.
        this.problem("Undefined control sequence " + this.macros.tokenText(token));
        this.appendNucleus(target, { kind: "error", text: this.macros.tokenText(token) });
    }

    textList(items: TexHList, own: number, mode: number): string {
        const target: TexTarget = { text: items, mode };
        for (;;) {
            if (this.finished) {
                return "eof";
            }
            const token: TexToken | undefined = this.macros.getXToken(true);
            if (token === undefined) {
                return "eof";
            }
            let category: number = token.category;
            let text: string = token.text;
            if (category === CONTROL || category === ACTIVE) {
                const meaning: TexMeaning | undefined = this.macros.meaning(token);
                if (meaning === undefined) {
                    this.undefinedCommand(token, target);
                    continue;
                }
                if (meaning.type === "chardef") {
                    if (!this.beginParagraph(token, target)) {
                        this.textCharacter(items, meaning.value);
                    }
                    continue;
                }
                if (meaning.type === "mathchardef" || meaning.type === "symbol") {
                    this.insertDollar(token);
                    continue;
                }
                if (meaning.type === "register") {
                    this.macros.prefixed(token, meaning);
                    continue;
                }
                if (meaning.type === "primitive") {
                    const reason: string | undefined = this.textPrimitive(meaning, token, target, own);
                    if (reason !== undefined) {
                        return reason;
                    }
                    continue;
                }
                if (meaning.type !== "character") {
                    continue;
                }
                category = meaning.category;
                text = meaning.text;
            }
            switch (category) {
                case TexTokenizer.LEFT_BRACE:
                    this.state.enterGroup(TexState.SIMPLE_GROUP);
                    this.ligature = false;
                    continue;
                case TexTokenizer.RIGHT_BRACE:
                    if (this.rightBrace()) {
                        return "}";
                    }
                    this.ligature = false;
                    continue;
                case TexTokenizer.MATH_SHIFT:
                    if (!this.beginParagraph(token, target)) {
                        this.startMath(items, mode);
                    }
                    continue;
                case TexTokenizer.TAB_MARK: {
                    const reason: string | undefined = this.cellEnd(token);
                    if (reason !== undefined) {
                        return reason;
                    }
                    continue;
                }
                case TexTokenizer.PARAMETER:
                    this.problem("You can't use `macro parameter character " + text + "' in " + (this.macros.mode === 1 ? "vertical" : "horizontal") + " mode");
                    continue;
                case TexTokenizer.SUPERSCRIPT:
                case TexTokenizer.SUBSCRIPT:
                    this.insertDollar(token);
                    continue;
                case TexTokenizer.SPACER:
                    if (this.macros.mode !== 1) {
                        this.textSpace(items, mode);
                    }
                    continue;
                case TexTokenizer.END_MARK:
                    if (this.endMark()) {
                        return "endmark";
                    }
                    continue;
                default:
                    if (!this.beginParagraph(token, target)) {
                        this.textCharacter(items, text.codePointAt(0) as number);
                    }
                    continue;
            }
        }
    }

    private rightBrace(): boolean {
        // tex.web §1068: a right brace ends the group it belongs to; an extra one is dropped.
        const type: number = this.state.groupType;
        if (type === TexState.SIMPLE_GROUP) {
            this.leaveGroup();
            return false;
        }
        switch (type) {
            case TexState.BOTTOM_GROUP:
                this.problem("Too many }'s");
                return false;
            case TexState.SEMI_SIMPLE_GROUP:
                this.problem("Extra }, or forgotten \\endgroup");
                return false;
            case TexState.MATH_SHIFT_GROUP:
                this.problem("Extra }, or forgotten $");
                return false;
            case TexState.MATH_LEFT_GROUP:
                this.problem("Extra }, or forgotten \\right");
                return false;
            case TexState.ALIGN_GROUP:
                this.problem("Missing \\cr inserted");
                this.macros.backInput({ category: TexTokenizer.RIGHT_BRACE, text: "}" });
                this.macros.backInput(this.control("cr"));
                return false;
            default:
                return true;
        }
    }

    cellEnd(token: TexToken): string | undefined {
        // tex.web §789: & and \cr end a cell only at the level of the alignment, after any open group or formula has been closed.
        if (this.insertTemplate(token, this.state.groupType === TexState.ALIGN_GROUP || this.reachesCell())) {
            return undefined;
        }
        if (this.state.groupType === TexState.ALIGN_GROUP) {
            this.cellToken = token;
            return "cell";
        }
        if (this.reachesCell()) {
            this.offSave(token);
            return undefined;
        }
        if (token.category === TexTokenizer.TAB_MARK) {
            this.problem("Misplaced alignment tab character &");
        } else {
            this.problem("Misplaced " + this.macros.tokenText(token));
        }
        return undefined;
    }

    private insertTemplate(token: TexToken, reachable: boolean): boolean {
        // tex.web §342: the v part of the template goes in where the & or \cr is read at brace level zero, so that it can close
        // the formula or the group that its u part opened.
        const template: ReadonlyArray<TexToken> | undefined = this.vTemplate;
        if (template === undefined || !reachable) {
            return false;
        }
        this.vTemplate = undefined;
        this.macros.backInput(token);
        this.macros.backList(template);
        return true;
    }

    private terminator(name: string, token: TexToken): string | undefined | null {
        // The end of an environment that a native command reads ends the group it opened, which inner groups close first.
        const top: TexTerminator | undefined = this.terminators[this.terminators.length - 1];
        if (top === undefined || top.name !== name) {
            return null;
        }
        // ltxtabular and amsmath: the end of an alignment environment starts with \crcr, which inserts the v part of the template.
        if (top.group === TexState.ALIGN_GROUP && this.insertTemplate(token, this.state.groupType === top.group || this.state.reaches(top.group, TRANSPARENT))) {
            return undefined;
        }
        if (this.state.groupType === top.group) {
            this.cellToken = token;
            return "end";
        }
        if (this.state.reaches(top.group, TRANSPARENT) || this.state.groupType !== TexState.BOTTOM_GROUP) {
            this.offSave(token);
        }
        return undefined;
    }

    private textCharacter(items: TexHList, code: number): void {
        if (this.state.integer("@null") > 0) {
            return;
        }
        let text: string = String.fromCodePoint(code);
        if (this.accent !== undefined) {
            text = (text + this.accent).normalize("NFC");
            this.accent = undefined;
        }
        const font: number = this.state.integer("@font");
        const last: TexHItem | undefined = items[items.length - 1];
        const variant: string | undefined = this.textVariant(font);
        const caps: boolean = (font & 8) !== 0;
        const size: number = this.size();
        const color: string | undefined = this.color();
        if (last !== undefined && last.kind === "chars" && last.variant === variant && last.caps === caps && last.size === size && last.color === color) {
            last.text = this.ligatures(last.text, text, (font & 32) === 0 && this.ligature);
        } else {
            const item: TexHItem = { kind: "chars", text: this.ligatures("", text, false), caps, size };
            if (variant !== undefined) {
                item.variant = variant;
            }
            if (color !== undefined) {
                item.color = color;
            }
            items.push(item);
        }
        this.ligature = true;
    }

    private ligatures(before: string, text: string, joined: boolean): string {
        // The ligatures of the TeX fonts that fontspec's tex-text mapping gives in Unicode: quotes, dashes, inverted marks.
        if (!joined || before.length === 0) {
            switch (text) {
                case "`":
                    return before + "‘";
                case "'":
                    return before + "’";
                case "\"":
                    return before + "”";
                default:
                    return before + text;
            }
        }
        const previous: string = before.charAt(before.length - 1);
        const head: string = before.substring(0, before.length - 1);
        const pair: string = previous + text;
        switch (pair) {
            case "‘`":
                return head + "“";
            case "’'":
                return head + "”";
            case "--":
                return head + "\u{2013}";
            case "\u{2013}-":
                return head + "\u{2014}";
            case "!`":
                return head + "¡";
            case "?`":
                return head + "¿";
            case ",,":
                return head + "„";
            case "<<":
                return head + "«";
            case ">>":
                return head + "»";
            default:
                return this.ligatures(before, text, false);
        }
    }

    textVariant(font: number): string | undefined {
        const bold: boolean = (font & 1) !== 0;
        const italic: boolean = (font & 6) !== 0;
        if ((font & 32) !== 0) {
            return "monospace";
        }
        if ((font & 16) !== 0) {
            return bold ? (italic ? "sans-serif-bold-italic" : "bold-sans-serif") : (italic ? "sans-serif-italic" : "sans-serif");
        }
        return bold ? (italic ? "bold-italic" : "bold") : (italic ? "italic" : undefined);
    }

    private textSpace(items: TexHList, mode: number): void {
        // tex.web §1041: a space in text is the interword space of the font, 0.333334em in Computer Modern Roman.
        this.ligature = false;
        items.push({ kind: "hspace", width: INTERWORD, unit: "em", fill: false, breakable: mode === TexParser.PARAGRAPH, glue: true, size: this.size() });
    }

    setAccent(mark: string): void {
        this.accent = mark;
    }

    private startMath(items: TexHList, mode: number): void {
        // tex.web §1138: $$ in a paragraph starts a display; anywhere else $ starts a formula in the text.
        const next: TexToken | undefined = this.macros.getNext();
        if (next !== undefined && this.isMathShift(next) && mode === TexParser.PARAGRAPH) {
            this.displayMath(items, undefined, false);
            return;
        }
        if (next !== undefined) {
            this.macros.backInput(next);
        }
        this.inlineMath(items);
    }

    private isMathShift(token: TexToken): boolean {
        if (token.category === TexTokenizer.MATH_SHIFT) {
            return true;
        }
        const meaning: TexMeaning | undefined = token.category === CONTROL || token.category === ACTIVE ? this.macros.meaning(token) : undefined;
        return meaning !== undefined && meaning.type === "character" && meaning.category === TexTokenizer.MATH_SHIFT;
    }

    private inlineMath(items: TexHList): void {
        const saved: readonly [number, boolean] = this.setMode(3, true);
        this.state.enterGroup(TexState.MATH_SHIFT_GROUP);
        this.state.define(this.state.registers, "fam", -1, false);
        this.macros.backList(this.state.tokens("everymath"));
        const list: TexList = [];
        const reason: string = this.mathList(list, TexState.MATH_SHIFT_GROUP, false);
        if (reason !== "$") {
            this.problem("Missing $ inserted");
        }
        const formula: TexFormula = this.formula(list, false);
        this.leaveGroup();
        this.restoreMode(saved);
        const item: TexHItem = { kind: "math", formula, size: this.size() };
        const color: string | undefined = this.color();
        if (color !== undefined) {
            item.color = color;
        }
        items.push(item);
        this.ligature = false;
    }

    displayMath(items: TexHList, terminator: string | undefined, numbered: boolean): void {
        // tex.web §1145: a display interrupts the paragraph; its glue and number come from \eqno or \leqno, or from LaTeX's
        // equation numbering; after it the paragraph goes on without an indent. The lines before it are made as a paragraph's are.
        this.endLines(items);
        const saved: readonly [number, boolean] = this.setMode(3, false);
        const numbering: TexNumbering | undefined = this.numbering;
        this.numbering = { suppressed: false, labels: [] };
        this.state.enterGroup(TexState.MATH_SHIFT_GROUP);
        this.state.define(this.state.registers, "fam", -1, false);
        if (terminator !== undefined) {
            this.pushTerminator(terminator, TexState.MATH_SHIFT_GROUP);
        }
        this.macros.backList(this.state.tokens("everydisplay"));
        const list: TexList = [];
        let reason: string = this.mathList(list, TexState.MATH_SHIFT_GROUP, true);
        let tag: TexHList | undefined;
        let leqno: boolean = this.leqno;
        if (reason === "eqno" || reason === "leqno") {
            leqno = reason === "leqno";
            this.state.enterGroup(TexState.MATH_SHIFT_GROUP);
            this.state.define(this.state.registers, "fam", -1, false);
            this.macros.backList(this.state.tokens("everymath"));
            const number: TexList = [];
            const inner: readonly [number, boolean] = this.setMode(3, true);
            const end: string = this.mathList(number, TexState.MATH_SHIFT_GROUP, false);
            this.restoreMode(inner);
            const numberFormula: TexFormula = this.formula(number, false);
            this.leaveGroup();
            tag = [{ kind: "math", formula: numberFormula, size: this.size() }];
            if (end === "$") {
                this.secondDollar();
            }
            reason = end;
        }
        if (terminator !== undefined) {
            this.popTerminator();
        }
        if (reason !== "$" && reason !== "end") {
            this.problem("Missing $$ inserted");
        }
        const current: TexNumbering = this.numbering;
        this.numbering = numbering;
        const formula: TexFormula = this.formula(list, true, undefined, leqno);
        this.leaveGroup();
        this.restoreMode(saved);
        const number: TexHList | undefined = this.finishNumber(current, numbered);
        const shown: TexHList | undefined = tag ?? number;
        if (shown !== undefined) {
            formula.tag = shown;
        }
        const item: TexHItem = { kind: "math", formula, size: this.size() };
        const color: string | undefined = this.color();
        if (color !== undefined) {
            item.color = color;
        }
        items.push(item);
        this.macros.mode = 2;
        this.ligature = false;
        // tex.web §1200: one space after a display is skipped.
        const next: TexToken | undefined = this.macros.getXToken(true);
        if (next !== undefined && next.category !== TexTokenizer.SPACER) {
            this.macros.backInput(next);
        }
    }

    private secondDollar(): void {
        // tex.web §1197: a display ends with $$.
        const next: TexToken | undefined = this.macros.getXToken(true);
        if (next === undefined || !this.isMathShift(next)) {
            this.problem("Display math should end with $$");
            if (next !== undefined) {
                this.macros.backInput(next);
            }
        }
    }

    finishNumber(numbering: TexNumbering, numbered: boolean): TexHList | undefined {
        // amsmath: \tag gives the number of its row or display, \notag and \nonumber take it away, and a \label inside refers to
        // the number written there.
        let tag: TexHList | undefined;
        let label: ReadonlyArray<TexToken> | undefined;
        // mathtools.dtx, \MT_extended_tagform:n: with showonlyrefs only the numbers of labels referred to in the previous run are
        // shown, and a manual tag too with showmanualtags; an unlabelled manual tag that is not shown still steps the counter.
        const onlyReferenced: boolean = this.isTrue("ifMT@showonlyrefs");
        const referred: boolean = numbering.labels.some((key: string) => this.referencedBefore.has(key));
        if (numbering.tag !== undefined) {
            label = numbering.tagTokens;
            if (!onlyReferenced || this.isTrue("ifMT@showmanualtags") || referred) {
                tag = numbering.tag;
            } else if (numbering.labels.length === 0) {
                this.execute(this.tokenize("\\stepcounter{equation}"));
            }
        } else if (numbered && !numbering.suppressed && (!onlyReferenced || referred)) {
            this.execute(this.tokenize("\\refstepcounter{equation}"));
            const text: string = this.expandText([this.control("theequation")]);
            label = this.macros.stringTokens(text);
            tag = this.textArgument([this.control("tagform@"), this.control("theequation")], TexParser.HBOX);
        }
        for (const key of numbering.labels) {
            this.labels.set(key, label ?? this.currentLabel());
        }
        return tag;
    }

    currentLabel(): ReadonlyArray<TexToken> {
        return this.macros.stringTokens(this.expandText([this.control("@currentlabel")]));
    }

    isTrue(conditional: string): boolean {
        return this.expandText([this.control(conditional), { category: TexTokenizer.OTHER, text: "1" }, this.control("else"),
            { category: TexTokenizer.OTHER, text: "0" }, this.control("fi")]) === "1";
    }

    mathList(list: TexList, own: number, display: boolean): string {
        const target: TexTarget = { math: list, mode: TexParser.MATH };
        let fraction: TexFraction | undefined;
        const finish: (reason: string) => string = (reason: string): string => {
            if (fraction !== undefined) {
                fraction.denominator = target.math as TexList;
                list.push({ kind: "atom", texClass: "inner", nucleus: fraction });
            }
            return reason;
        };
        for (;;) {
            const token: TexToken | undefined = this.macros.getXToken(true);
            if (token === undefined) {
                return finish("eof");
            }
            const current: TexList = target.math as TexList;
            let category: number = token.category;
            let text: string = token.text;
            if (category === CONTROL || category === ACTIVE) {
                const meaning: TexMeaning | undefined = this.macros.meaning(token);
                if (meaning === undefined) {
                    this.undefinedCommand(token, target);
                    continue;
                }
                if (meaning.type === "chardef") {
                    this.mathCharacter(current, meaning.value);
                    continue;
                }
                if (meaning.type === "mathchardef") {
                    this.mathCode(current, meaning.value);
                    continue;
                }
                if (meaning.type === "symbol") {
                    if (meaning.texClass >= 9) {
                        this.symbolAccent(current, meaning.texClass, meaning.codepoint);
                    } else {
                        this.symbol(current, meaning.texClass, meaning.family, meaning.codepoint);
                        this.operatorLimits(current, meaning.codepoint);
                    }
                    continue;
                }
                if (meaning.type === "register") {
                    this.macros.prefixed(token, meaning);
                    continue;
                }
                if (meaning.type === "primitive") {
                    const name: string = meaning.name;
                    if (name === "over" || name === "atop" || name === "above" || name === "overwithdelims" || name === "atopwithdelims" || name === "abovewithdelims") {
                        if (fraction !== undefined) {
                            this.problem("Ambiguous; you need another { and }");
                            this.fractionParts(name);
                            continue;
                        }
                        fraction = this.fractionParts(name);
                        fraction.numerator = current.splice(0, current.length);
                        target.math = [];
                        continue;
                    }
                    const reason: string | undefined = this.mathPrimitive(meaning, token, target, own, display);
                    if (reason !== undefined) {
                        return finish(reason);
                    }
                    continue;
                }
                if (meaning.type !== "character") {
                    continue;
                }
                category = meaning.category;
                text = meaning.text;
            }
            switch (category) {
                case TexTokenizer.LEFT_BRACE: {
                    const inner: TexList = this.mathGroupBody();
                    current.push(this.groupAtom(inner));
                    continue;
                }
                case TexTokenizer.RIGHT_BRACE:
                    if (this.rightBrace()) {
                        return finish("}");
                    }
                    continue;
                case TexTokenizer.MATH_SHIFT:
                    if (this.state.groupType === TexState.MATH_SHIFT_GROUP && own === TexState.MATH_SHIFT_GROUP) {
                        if (display) {
                            this.secondDollar();
                        }
                        return finish("$");
                    }
                    this.offSave(token);
                    continue;
                case TexTokenizer.TAB_MARK: {
                    const reason: string | undefined = this.cellEnd(token);
                    if (reason !== undefined) {
                        return finish(reason);
                    }
                    continue;
                }
                case TexTokenizer.PARAMETER:
                    this.problem("You can't use `macro parameter character " + text + "' in math mode");
                    continue;
                case TexTokenizer.SUPERSCRIPT:
                case TexTokenizer.SUBSCRIPT:
                    this.script(current, category === TexTokenizer.SUPERSCRIPT);
                    continue;
                case TexTokenizer.SPACER:
                    continue;
                case TexTokenizer.END_MARK:
                    if (this.endMark()) {
                        return finish("endmark");
                    }
                    continue;
                default:
                    this.mathCharacter(current, text.codePointAt(0) as number);
                    continue;
            }
        }
    }

    groupAtom(inner: TexList): TexAtom {
        // tex.web §1186: a group that is one ord atom without scripts is that atom.
        const only: TexNode | undefined = inner.length === 1 ? inner[0] : undefined;
        if (only !== undefined && only.kind === "atom" && only.texClass === "ord" && only.superscript === undefined && only.subscript === undefined) {
            return only;
        }
        return { kind: "atom", texClass: "ord", nucleus: { kind: "list", list: inner } };
    }

    nucleusOf(field: TexList): TexNucleus {
        const only: TexNode | undefined = field.length === 1 ? field[0] : undefined;
        if (only !== undefined && only.kind === "atom" && only.superscript === undefined && only.subscript === undefined && only.nucleus.kind === "char"
            && only.texClass === "ord") {
            return only.nucleus;
        }
        return { kind: "list", list: field };
    }

    private fractionParts(name: string): TexFraction {
        // tex.web §1181: the delimiters of \...withdelims, then the thickness of \above.
        const fraction: TexFraction = { kind: "fraction", numerator: [], denominator: [] };
        if (name.endsWith("withdelims")) {
            const left: string | undefined = this.scanDelimiter();
            const right: string | undefined = this.scanDelimiter();
            if (left !== undefined) {
                fraction.left = left;
            }
            if (right !== undefined) {
                fraction.right = right;
            }
        }
        if (name.startsWith("above")) {
            fraction.thickness = this.rem(this.macros.scanDimen(false, false));
        } else if (name.startsWith("atop")) {
            fraction.thickness = 0;
        }
        return fraction;
    }

    private script(list: TexList, superscript: boolean): void {
        // tex.web §1176: a script goes on the last atom if it has none of that kind, else on a new empty atom.
        const tail: TexNode | undefined = list[list.length - 1];
        let atom: TexAtom;
        if (tail !== undefined && tail.kind === "atom" && (superscript ? tail.superscript : tail.subscript) === undefined) {
            atom = tail;
        } else {
            if (tail !== undefined && tail.kind === "atom") {
                this.problem(superscript ? "Double superscript" : "Double subscript");
            }
            atom = { kind: "atom", texClass: "ord", nucleus: { kind: "list", list: [] } };
            list.push(atom);
        }
        const field: TexList = this.mathField();
        if (superscript) {
            atom.superscript = field;
        } else {
            atom.subscript = field;
        }
    }

    mathField(): TexList {
        // tex.web §1151: a character, a math character code, or a group; anything else gets a left brace inserted before it.
        for (;;) {
            const token: TexToken | undefined = this.macros.nonBlankNonRelax();
            if (token === undefined) {
                return [];
            }
            const list: TexList = [];
            let category: number = token.category;
            let code: number = token.text.codePointAt(0) ?? 0;
            if (category === CONTROL || category === ACTIVE) {
                const meaning: TexMeaning | undefined = this.macros.meaning(token);
                if (meaning === undefined) {
                    this.problem("Undefined control sequence " + this.macros.tokenText(token));
                    continue;
                }
                if (meaning.type === "chardef") {
                    if (this.mathCharacter(list, meaning.value)) {
                        return list;
                    }
                    continue;
                }
                if (meaning.type === "mathchardef") {
                    this.mathCode(list, meaning.value);
                    return list;
                }
                if (meaning.type === "symbol" && meaning.texClass <= 8) {
                    this.symbol(list, meaning.texClass, meaning.family, meaning.codepoint);
                    this.operatorLimits(list, meaning.codepoint);
                    return list;
                }
                if (meaning.type === "primitive" && (meaning.name === "char" || meaning.name === "mathchar" || meaning.name === "Umathchar"
                    || meaning.name === "Umathcharnum" || meaning.name === "delimiter" || meaning.name === "Udelimiter")) {
                    this.mathCharCommand(list, meaning.name);
                    return list;
                }
                if (meaning.type !== "character") {
                    this.macros.backInput(token);
                    this.problem("Missing { inserted");
                    return this.mathGroupBody();
                }
                category = meaning.category;
                code = meaning.text.codePointAt(0) ?? 0;
            }
            if (category === TexTokenizer.LEFT_BRACE) {
                return this.mathGroupBody();
            }
            if (category === TexTokenizer.LETTER || category === TexTokenizer.OTHER) {
                if (this.mathCharacter(list, code)) {
                    return list;
                }
                continue;
            }
            this.macros.backInput(token);
            this.problem("Missing { inserted");
            return this.mathGroupBody();
        }
    }

    mathCharacter(list: TexList, code: number): boolean {
        // tex.web §1155: a character takes its \mathcode; "8000 makes it its active meaning.
        const value: number = this.mathcodeOf(code);
        if (value === 0x8000) {
            this.macros.backInput({ category: ACTIVE, text: String.fromCodePoint(code) });
            return false;
        }
        this.mathCode(list, value);
        if (this.state.mathcodes.get(code) === undefined) {
            // um-code-setchar.dtx: unicode-math makes a big operator character active to the \X_sym of its command.
            this.operatorLimits(list, code);
        }
        return true;
    }

    private operatorLimits(list: TexList, codepoint: number): void {
        // um-code-setchar.dtx: \X_sym is \Xop, followed by \nolimits when \X is in \l_@@_nolimits_tl at the time it is used.
        const tail: TexNode | undefined = list[list.length - 1];
        const symbol: TexSymbol | undefined = this.symbols.character(codepoint);
        if (symbol !== undefined && tail !== undefined && tail.kind === "atom" && tail.texClass === "op" && this.nolimits.includes("\\" + symbol.name)) {
            tail.limits = TexParser.NOLIMITS;
        }
    }

    private mathcodeOf(code: number): number {
        const value: number | undefined = this.state.mathcodes.get(code);
        if (value !== undefined) {
            return value;
        }
        const symbol: TexSymbol | undefined = this.symbols.character(code);
        if (symbol !== undefined) {
            const texClass: number = SYMBOL_CLASSES.get(symbol.texClass) ?? 0;
            return TexMacros.extendedMathcode(texClass <= 7 ? texClass : 0, texClass === 7 ? 1 : 0, code);
        }
        const text: string = String.fromCodePoint(code);
        if (LETTER.test(text)) {
            return TexMacros.extendedMathcode(7, 1, code);
        }
        if (DIGIT.test(text)) {
            return TexMacros.extendedMathcode(7, 0, code);
        }
        return TexMacros.extendedMathcode(0, 0, code);
    }

    mathCode(list: TexList, value: number): void {
        // TeX's 15-bit codes give a class, a family and a position in the family's font, which the Computer Modern encodings
        // map to Unicode; XeTeX's codes give the Unicode character itself.
        if (value >= 0x10000000) {
            const code: number = value - 0x10000000;
            this.symbol(list, Math.floor(code / 0x2000000) & 7, Math.floor(code / 0x200000) & 15, code % 0x200000);
            return;
        }
        const texClass: number = (value >> 12) & 7;
        const family: number = (value >> 8) & 15;
        this.symbol(list, texClass, family, this.familyCharacter(family, value & 0xFF));
    }

    familyCharacter(family: number, position: number): number {
        if (family === 1) {
            return OML.get(position) ?? position;
        }
        if (family === 2) {
            return OMS.get(position) ?? position;
        }
        if (family === 0 && position < OT1_GREEK.length) {
            return OT1_GREEK[position];
        }
        return position;
    }

    symbol(list: TexList, texClass: number, family: number, codepoint: number): void {
        // tex.web §1155: class 7 takes the family of \fam when that is a family, and is an ordinary atom; XeTeX has 256 families,
        // and unicode-math's \symbfcal, \symbfscr and \symbbit are families 16 to 18 here.
        let atomClass: number = texClass >= 8 ? 0 : texClass;
        let atomFamily: number = family;
        let styled: boolean = false;
        if (atomClass === 7) {
            const current: number = this.state.integer("fam");
            if (current >= 0 && current < 256) {
                atomFamily = current;
                styled = true;
            }
            atomClass = 0;
        }
        const text: string = String.fromCodePoint(codepoint);
        list.push({ kind: "atom", texClass: CLASS_NAMES[atomClass], nucleus: { kind: "char", text, family: atomFamily, letter: LETTER.test(text),
            bold: this.bold(), styled } });
    }

    private symbolAccent(list: TexList, texClass: number, codepoint: number): void {
        // unicode-math's \mathaccent, \mathaccentwide, \mathbotaccent and \mathbotaccentwide take a math field; \mathover and
        // \mathunder make an operator whose scripts go above or below; \mathaccentoverlay puts the mark over the character.
        const body: TexList = this.mathField();
        const mark: string = String.fromCodePoint(codepoint);
        switch (texClass) {
            case 13:
            case 14:
                list.push({ kind: "atom", texClass: "op", limits: TexParser.LIMITS, nucleus: { kind: "accent", body, mark, stretchy: true, under: texClass === 14 } });
                return;
            case 15: {
                const only: TexNucleus = this.nucleusOf(body);
                if (only.kind === "char") {
                    list.push({ kind: "atom", texClass: "ord", nucleus: { ...only, text: (only.text + mark).normalize("NFC") } });
                    return;
                }
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "accent", body, mark, stretchy: false, under: false } });
                return;
            }
            default:
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "accent", body, mark, stretchy: texClass === 10 || texClass === 12,
                    under: texClass === 11 || texClass === 12 } });
                return;
        }
    }

    private mathCharCommand(list: TexList, name: string): void {
        switch (name) {
            case "char":
                this.mathCharacter(list, this.macros.scanCharCode());
                return;
            case "mathchar":
            case "Umathcharnum":
                this.mathCode(list, this.macros.scanInt());
                return;
            case "Umathchar":
            case "Udelimiter": {
                // XeTeX: \Udelimiter in a formula is the character with its class and family, as \Umathchar gives one.
                const texClass: number = this.macros.scanInt();
                const family: number = this.macros.scanInt();
                this.symbol(list, texClass, family, this.macros.scanCharCode());
                return;
            }
            default:
                // tex.web §1160: \delimiter in a formula is the character of its small variant.
                this.mathCode(list, Math.floor(this.macros.scanInt() / 4096) & 0x7FFF);
                return;
        }
    }

    scanDelimiter(): string | undefined {
        // tex.web §1160: a character with a \delcode, \delimiter, or \Udelimiter; else "Missing delimiter". unicode-math's symbol
        // commands are their characters, so they take the \delcode of their character.
        const token: TexToken | undefined = this.macros.nonBlankNonRelax();
        if (token === undefined) {
            return undefined;
        }
        let code: number = -1;
        let value: number = -1;
        if (token.category === CONTROL || token.category === ACTIVE) {
            const meaning: TexMeaning | undefined = this.macros.meaning(token);
            if (meaning !== undefined && meaning.type === "symbol") {
                code = meaning.codepoint;
            } else if (meaning !== undefined && meaning.type === "primitive" && meaning.name === "delimiter") {
                value = this.macros.scanInt();
            } else if (meaning !== undefined && meaning.type === "primitive" && meaning.name === "Udelimiter") {
                this.macros.scanInt();
                this.macros.scanInt();
                return String.fromCodePoint(this.macros.scanCharCode());
            } else if (meaning !== undefined && meaning.type === "character" && (meaning.category === TexTokenizer.LETTER || meaning.category === TexTokenizer.OTHER)) {
                code = meaning.text.codePointAt(0) as number;
            }
        } else if (token.category === TexTokenizer.LETTER || token.category === TexTokenizer.OTHER) {
            code = token.text.codePointAt(0) as number;
        }
        if (code >= 0) {
            value = this.delcodeOf(code);
        }
        if (value === 0) {
            return undefined;
        }
        if (value >= TexMacros.UNICODE_DELIMITER) {
            return String.fromCodePoint(value - TexMacros.UNICODE_DELIMITER);
        }
        if (value > 0) {
            return String.fromCodePoint(this.familyCharacter((value >> 20) & 15, (value >> 12) & 0xFF));
        }
        this.problem("Missing delimiter (. inserted)");
        this.macros.backInput(token);
        return undefined;
    }

    private mathPrimitive(meaning: TexMeaning & { type: "primitive" }, token: TexToken, target: TexTarget, own: number, display: boolean): string | undefined {
        const list: TexList = target.math as TexList;
        const name: string = meaning.name;
        if (meaning.code === 1) {
            const end: string | undefined | null = this.terminator(name, token);
            if (end !== null) {
                return end;
            }
            return this.native(name, token, target);
        }
        if (this.commonPrimitive(name, token, target)) {
            return undefined;
        }
        switch (name) {
            case "par":
            case "vskip":
            case "vfil":
            case "vfill":
            case "vss":
            case "vfilneg":
            case "hrule":
            case "end":
            case "dump":
            case "unvbox":
            case "unvcopy":
            case "valign":
                this.insertDollar(token);
                return undefined;
            case "cr":
            case "crcr":
            case "span":
                return this.cellEnd(token);
            case "omit":
            case "noalign":
                this.problem("Misplaced " + this.macros.tokenText(token));
                return undefined;
            case "char":
            case "mathchar":
            case "Umathchar":
            case "Umathcharnum":
            case "delimiter":
            case "Udelimiter":
                this.mathCharCommand(list, name);
                return undefined;
            case "left":
                this.leftRight(list, display);
                return undefined;
            case "right":
            case "middle":
                return this.rightOrMiddle(name, token, list);
            case "displaystyle":
            case "textstyle":
            case "scriptstyle":
            case "scriptscriptstyle":
                list.push({ kind: "style", style: ["displaystyle", "textstyle", "scriptstyle", "scriptscriptstyle"].indexOf(name) });
                return undefined;
            case "mathord":
            case "mathop":
            case "mathbin":
            case "mathrel":
            case "mathopen":
            case "mathclose":
            case "mathpunct":
            case "mathinner": {
                const texClass: TexClass = name.substring(4) as TexClass;
                list.push({ kind: "atom", texClass, nucleus: this.nucleusOf(this.mathField()) });
                return undefined;
            }
            case "limits":
            case "nolimits":
            case "displaylimits": {
                const tail: TexNode | undefined = list[list.length - 1];
                if (tail !== undefined && tail.kind === "atom" && tail.texClass === "op") {
                    tail.limits = name === "limits" ? TexParser.LIMITS : (name === "nolimits" ? TexParser.NOLIMITS : 0);
                } else {
                    this.problem("Limit controls must follow a math operator");
                }
                return undefined;
            }
            case "underline":
            case "overline":
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "enclose", notation: name === "underline" ? "bottom" : "top", body: this.mathField() } });
                return undefined;
            case "vcenter": {
                // tex.web §1167 and §736: a \vbox centered on the axis; tex.web §645: "to" gives its height.
                const height: number | undefined = this.boxSpecification();
                list.push({ kind: "atom", texClass: "ord", nucleus: this.verticalGroup(height, "center") });
                return undefined;
            }
            case "mathchoice": {
                const choices: Array<TexList> = [];
                for (let index: number = 0; index < 4; index++) {
                    choices.push(this.mathGroup());
                }
                list.push({ kind: "choice", lists: [choices[0], choices[1], choices[2], choices[3]] });
                return undefined;
            }
            case "nonscript":
                list.push({ kind: "nonscript" });
                return undefined;
            case "mkern":
                list.push({ kind: "space", width: this.mu(this.macros.scanDimen(true, false)), unit: "em", fill: false });
                return undefined;
            case "mskip": {
                const glue: TexGlue = this.macros.scanGlue(true);
                list.push({ kind: "space", width: this.mu(glue.width), unit: "em", fill: glue.stretchOrder > 0 && glue.stretch > 0 });
                return undefined;
            }
            case "mathaccent":
            case "Umathaccent":
                this.mathAccent(name, list);
                return undefined;
            case "accent":
                this.problem("Please use \\mathaccent for accents in math mode");
                this.mathAccent("mathaccent", list);
                return undefined;
            case "radical":
            case "Uradical":
                if (name === "radical") {
                    this.macros.scanInt();
                } else {
                    this.macros.scanInt();
                    this.macros.scanCharCode();
                }
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "radical", body: this.mathField() } });
                return undefined;
            case "eqno":
            case "leqno":
                if (display && own === TexState.MATH_SHIFT_GROUP && this.state.groupType === TexState.MATH_SHIFT_GROUP) {
                    return name;
                }
                if (display) {
                    this.offSave(token);
                } else {
                    this.problem("You can't use `" + this.macros.tokenText(token) + "' in math mode");
                }
                return undefined;
            case "halign":
                this.alignment.halign({ math: list, mode: TexParser.MATH });
                return undefined;
            case "moveleft":
            case "moveright":
                this.problem("You can't use `" + this.macros.tokenText(token) + "' in math mode");
                return undefined;
            case "indent":
            case "noindent":
            case "/":
            case "-":
            case "discretionary":
                if (name === "discretionary") {
                    this.macros.scanGeneralText();
                    this.macros.scanGeneralText();
                    this.macros.scanGeneralText();
                }
                return undefined;
            case " ":
                list.push({ kind: "space", width: INTERWORD * this.size() / 10, unit: "rem", fill: false });
                return undefined;
            default:
                this.problem("You can't use `" + this.macros.tokenText(token) + "' in math mode");
                return undefined;
        }
    }

    private mathAccent(name: string, list: TexList): void {
        let mark: number;
        let under: boolean = false;
        if (name === "Umathaccent") {
            if (this.macros.scanKeyword("bottom")) {
                under = true;
            }
            this.macros.scanKeyword("fixed");
            // XeTeX: the class and family of the accent character come before it; the character alone is the mark.
            this.macros.scanInt();
            this.macros.scanInt();
            mark = this.macros.scanCharCode();
        } else {
            const value: number = this.macros.scanInt();
            mark = this.familyCharacter((value >> 8) & 15, value & 0xFF);
        }
        list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "accent", body: this.mathField(), mark: String.fromCodePoint(mark), stretchy: false, under } });
    }

    private leftRight(list: TexList, display: boolean): void {
        // tex.web §1191 and e-TeX's \middle: \left starts a group that \right ends; the whole is an inner atom.
        const left: string | undefined = this.scanDelimiter();
        this.state.enterGroup(TexState.MATH_LEFT_GROUP);
        const body: TexList = [];
        const reason: string = this.mathList(body, TexState.MATH_LEFT_GROUP, display);
        this.leaveGroup();
        const fenced: TexNucleus = { kind: "fenced", body };
        if (left !== undefined) {
            fenced.left = left;
        }
        if (reason === "right" && this.rightDelimiter !== undefined) {
            fenced.right = this.rightDelimiter;
        }
        this.rightDelimiter = undefined;
        list.push({ kind: "atom", texClass: "inner", nucleus: fenced });
    }

    private rightOrMiddle(name: string, token: TexToken, list: TexList): string | undefined {
        if (this.state.groupType === TexState.MATH_LEFT_GROUP) {
            const delimiter: string | undefined = this.scanDelimiter();
            if (name === "right") {
                this.rightDelimiter = delimiter;
                return "right";
            }
            this.leaveGroup();
            this.state.enterGroup(TexState.MATH_LEFT_GROUP);
            const middle: TexNode = { kind: "middle" };
            if (delimiter !== undefined) {
                middle.delimiter = delimiter;
            }
            list.push(middle);
            return undefined;
        }
        if (this.state.groupType === TexState.MATH_SHIFT_GROUP) {
            this.scanDelimiter();
            this.problem("Extra \\" + name);
            return undefined;
        }
        this.offSave(token);
        return undefined;
    }

    boxSpecification(): number | undefined {
        // tex.web §645: "to" a width or "spread" an amount, before the brace of a box.
        if (this.macros.scanKeyword("to")) {
            return this.rem(this.macros.scanDimen(false, false));
        }
        if (this.macros.scanKeyword("spread")) {
            this.macros.scanDimen(false, false);
        }
        return undefined;
    }

    private commonPrimitive(name: string, token: TexToken, target: TexTarget): boolean {
        // The commands that do the same in every mode.
        const meaning: TexMeaning | undefined = this.macros.meaning(token);
        if (meaning !== undefined && this.macros.isAssignment(meaning)) {
            const global: boolean | undefined = this.macros.prefixed(token, meaning);
            if (global !== undefined) {
                this.setBox(global);
            }
            return true;
        }
        switch (name) {
            case "relax":
            case "batchmode":
            case "nonstopmode":
            case "scrollmode":
            case "errorstopmode":
                return true;
            case "ignorespaces": {
                const next: TexToken | undefined = this.macros.nonBlank();
                if (next !== undefined) {
                    this.macros.backInput(next);
                }
                return true;
            }
            case "aftergroup":
                this.state.afterGroup(this.macros.needNext("aftergroup"));
                return true;
            case "afterassignment":
                this.macros.setAfterAssignment(this.macros.needNext("afterassignment"));
                return true;
            case "uppercase":
            case "lowercase":
                this.macros.changeCase(name === "uppercase");
                return true;
            case "message":
                this.macros.expandedTokens(this.macros.scanGeneralText());
                return true;
            case "errmessage":
                this.problem(this.macros.expandedText(this.macros.scanGeneralText()));
                return true;
            case "show":
            case "showthe":
                if (name === "show") {
                    this.macros.needNext("show");
                } else {
                    this.macros.expandedTokens([this.control("the"), this.macros.needNext("showthe")]);
                }
                return true;
            case "showbox":
            case "showgroups":
            case "showifs":
            case "showlists":
                if (name === "showbox") {
                    this.macros.scanRegisterIndex();
                }
                return true;
            case "showtokens":
                this.macros.scanGeneralText();
                return true;
            case "immediate":
                return true;
            case "write": {
                this.macros.scanInt();
                this.macros.scanToks("write", false, false);
                return true;
            }
            case "openout":
            case "openin":
                this.macros.scanInt();
                this.macros.scanOptionalEquals();
                this.fileName();
                return true;
            case "closeout":
            case "closein":
                this.macros.scanInt();
                return true;
            case "special":
            case "mark":
                this.macros.scanToks(name, false, false);
                return true;
            case "marks":
                this.macros.scanInt();
                this.macros.scanToks(name, false, false);
                return true;
            case "insert":
            case "vadjust":
                if (name === "insert") {
                    this.macros.scanInt();
                }
                this.textGroup(TexParser.VBOX);
                return true;
            case "begingroup":
                this.state.enterGroup(TexState.SEMI_SIMPLE_GROUP);
                return true;
            case "endgroup":
                if (this.state.groupType === TexState.SEMI_SIMPLE_GROUP) {
                    this.leaveGroup();
                    if (this.ignoreAfterEnd) {
                        // ltmiscen.dtx: \@ignoretrue after a display environment makes \end skip the spaces that follow it.
                        this.ignoreAfterEnd = false;
                        const next: TexToken | undefined = this.macros.nonBlank();
                        if (next !== undefined) {
                            this.macros.backInput(next);
                        }
                    }
                } else if (this.state.groupType === TexState.BOTTOM_GROUP) {
                    this.problem("Extra \\endgroup");
                } else {
                    this.offSave(token);
                }
                return true;
            case "endcsname":
                this.problem("Extra \\endcsname");
                return true;
            case "penalty":
                this.macros.scanInt();
                return true;
            case "unskip":
            case "unkern":
            case "unpenalty":
                if (name !== "unpenalty") {
                    this.removeSpace(target, name === "unskip");
                }
                return true;
            case "shipout":
                this.boxValue();
                return true;
            case "lastbox":
            case "vsplit":
                if (name === "vsplit") {
                    this.macros.scanInt();
                    this.macros.scanKeyword("to");
                    this.macros.scanDimen(false, false);
                }
                return true;
            case "kern":
            case "hskip":
            case "hfil":
            case "hfill":
            case "hss":
            case "hfilneg":
                if (name === "kern" || !this.beginParagraph(token, target)) {
                    this.horizontalSpace(name, target);
                }
                return true;
            case "leaders":
            case "cleaders":
            case "xleaders":
                this.leaders(target);
                return true;
            case "box":
            case "copy":
            case "hbox":
            case "vbox":
            case "vtop":
            case "raise":
            case "lower": {
                if (target.math === undefined && (name === "raise" || name === "lower") && this.macros.mode === 1) {
                    this.problem("You can't use `" + this.macros.tokenText(token) + "' in vertical mode");
                    return true;
                }
                this.boxCommand(name, target);
                return true;
            }
            case "vrule":
                if (!this.beginParagraph(token, target)) {
                    this.rule(target);
                }
                return true;
            default:
                return false;
        }
    }

    private fileName(): void {
        for (;;) {
            const token: TexToken | undefined = this.macros.getXToken();
            if (token === undefined || token.category === TexTokenizer.SPACER) {
                return;
            }
            if (token.category === CONTROL) {
                this.macros.backInput(token);
                return;
            }
        }
    }

    private removeSpace(target: TexTarget, glue: boolean): void {
        if (target.math !== undefined) {
            const last: TexNode | undefined = target.math[target.math.length - 1];
            if (last !== undefined && last.kind === "space") {
                target.math.pop();
            }
            return;
        }
        // tex.web §1105: \unskip takes away the last glue and \unkern the last kern.
        const items: TexHList = target.text as TexHList;
        const last: TexHItem | undefined = items[items.length - 1];
        if (last !== undefined && last.kind === "hspace" && last.glue === glue) {
            items.pop();
        }
    }

    endLines(items: TexHList): void {
        // tex.web §816: the paragraph loses its last glue before its lines are made.
        const last: TexHItem | undefined = items[items.length - 1];
        if (this.macros.mode === 2 && last !== undefined && last.kind === "hspace" && last.glue) {
            items.pop();
        }
    }

    private horizontalSpace(name: string, target: TexTarget): void {
        let width: number = 0;
        let fill: boolean = false;
        let breakable: boolean = true;
        switch (name) {
            case "kern":
                width = this.rem(this.macros.scanDimen(false, false));
                breakable = false;
                break;
            case "hskip": {
                const glue: TexGlue = this.macros.scanGlue(false);
                width = this.rem(glue.width);
                fill = glue.stretchOrder > 0 && glue.stretch > 0;
                break;
            }
            case "hfilneg":
                return;
            default:
                fill = true;
                break;
        }
        if (target.math !== undefined) {
            target.math.push({ kind: "space", width, unit: "rem", fill });
            return;
        }
        const items: TexHList = target.text as TexHList;
        if (this.macros.mode === 1) {
            // A kern or leaders in vertical mode are vertical space between paragraphs.
            return;
        }
        items.push({ kind: "hspace", width, unit: "rem", fill, breakable: breakable && target.mode === TexParser.PARAGRAPH, glue: name !== "kern",
            size: this.size() });
        this.ligature = false;
    }

    private leaders(target: TexTarget): void {
        // tex.web §1078: the box or rule to repeat, then the glue that the leaders fill.
        const token: TexToken | undefined = this.macros.nonBlankNonRelax();
        const name: string | undefined = token === undefined ? undefined : this.macros.primitiveName(token);
        if (name === "hrule" || name === "vrule") {
            this.ruleSpecification(name === "hrule");
        } else if (name === "hbox" || name === "vbox" || name === "vtop") {
            this.boxSpecification();
            this.textGroup(TexParser.HBOX);
        } else if (name === "box" || name === "copy") {
            this.macros.scanRegisterIndex();
        } else if (token !== undefined) {
            this.problem("A <box> was supposed to be here");
            this.macros.backInput(token);
        }
        const glue: TexToken | undefined = this.macros.nonBlankNonRelax();
        const glueName: string | undefined = glue === undefined ? undefined : this.macros.primitiveName(glue);
        if (glueName === "hskip" || glueName === "hfil" || glueName === "hfill" || glueName === "hss") {
            this.horizontalSpace(glueName, target);
        } else if (glue !== undefined) {
            this.problem("Leaders not followed by proper glue");
            this.macros.backInput(glue);
        }
    }

    private ruleSpecification(horizontal: boolean): readonly [number | undefined, number, number] {
        // tex.web §463: a vertical rule is 0.4pt wide and as high and deep as its box unless the keywords say otherwise.
        let width: number | undefined = horizontal ? undefined : 26214;
        let height: number = horizontal ? 26214 : 0;
        let depth: number = 0;
        for (;;) {
            if (this.macros.scanKeyword("width")) {
                width = this.macros.scanDimen(false, false);
            } else if (this.macros.scanKeyword("height")) {
                height = this.macros.scanDimen(false, false);
            } else if (this.macros.scanKeyword("depth")) {
                depth = this.macros.scanDimen(false, false);
            } else {
                return [width, height, depth];
            }
        }
    }

    private rule(target: TexTarget): void {
        const [width, height, depth]: readonly [number | undefined, number, number] = this.ruleSpecification(false);
        const rule: TexNode = { kind: "rule", width: this.rem(width ?? 0), height: this.rem(height), depth: this.rem(depth), visible: true };
        if (target.math !== undefined) {
            target.math.push(rule);
            return;
        }
        this.appendNucleus(target, { kind: "list", list: [rule] });
    }

    private boxValue(): TexHList | undefined {
        // tex.web §1084: a box command where a box is expected.
        const token: TexToken | undefined = this.macros.nonBlankNonRelax();
        const name: string | undefined = token === undefined ? undefined : this.macros.primitiveName(token);
        switch (name) {
            case "box":
            case "copy": {
                const index: number = this.macros.scanRegisterIndex();
                const items: TexHList | undefined = this.boxes.get(index);
                if (name === "box") {
                    // tex.web §1110: \box empties the register where it stands, without a save entry.
                    this.boxes.values.delete(index);
                }
                return items;
            }
            case "hbox":
            case "vbox":
            case "vtop": {
                // tex.web §645: "to" is the width of an \hbox and the height of a \vbox or \vtop; §1087: a \vtop's baseline is that of its
                // first box, a \vbox's that of its last.
                const size: number | undefined = this.boxSpecification();
                if (name !== "hbox") {
                    return [{ kind: "box", nucleus: this.verticalGroup(size, name === "vtop" ? "top" : "bottom"), size: this.size() }];
                }
                const items: TexHList = this.textGroup(TexParser.HBOX);
                return size === undefined ? items : [{ kind: "box", nucleus: this.alignment.boxTo(items, size), size: this.size() }];
            }
            case "lastbox":
                return undefined;
            case "vsplit":
                this.macros.scanInt();
                this.macros.scanKeyword("to");
                this.macros.scanDimen(false, false);
                return undefined;
            default:
                this.problem("A <box> was supposed to be here");
                if (token !== undefined) {
                    this.macros.backInput(token);
                }
                return undefined;
        }
    }

    private setBox(global: boolean): void {
        // tex.web §1241: \setbox is an assignment, local unless \global, of the box built after it.
        const index: number = this.macros.scanRegisterIndex();
        this.macros.scanOptionalEquals();
        const items: TexHList | undefined = this.boxValue();
        this.state.define(this.boxes, index, items, global);
    }

    private boxCommand(name: string, target: TexTarget): void {
        let shift: number | undefined;
        if (name === "raise" || name === "lower") {
            const amount: number = this.rem(this.macros.scanDimen(false, false));
            shift = name === "raise" ? amount : -amount;
            this.macros.backInput(this.macros.nonBlankNonRelax() ?? this.control("relax"));
        } else {
            this.macros.backInput(this.control(name));
        }
        const items: TexHList | undefined = this.boxValue();
        if (items === undefined) {
            return;
        }
        const nucleus: TexNucleus = shift === undefined ? { kind: "text", items } : { kind: "padded", text: items, voffset: shift, phantom: false };
        this.appendNucleus(target, nucleus);
    }

    private textPrimitive(meaning: TexMeaning & { type: "primitive" }, token: TexToken, target: TexTarget, own: number): string | undefined {
        const items: TexHList = target.text as TexHList;
        const name: string = meaning.name;
        if (meaning.code === 1) {
            const end: string | undefined | null = this.terminator(name, token);
            if (end !== null) {
                return end;
            }
            return this.native(name, token, target);
        }
        if (this.commonPrimitive(name, token, target)) {
            return undefined;
        }
        switch (name) {
            case "par":
                this.endLines(items);
                if (target.mode === TexParser.VBOX) {
                    const last: TexHItem | undefined = items[items.length - 1];
                    if (last !== undefined && last.kind !== "par" && last.kind !== "newline") {
                        items.push({ kind: "par" });
                    }
                    this.macros.mode = 1;
                } else if (target.mode === TexParser.PARAGRAPH && this.macros.mode === 2) {
                    items.push({ kind: "par" });
                    this.macros.mode = 1;
                }
                this.ligature = false;
                return undefined;
            case "indent":
            case "noindent":
                if (this.macros.mode === 1) {
                    this.newParagraph();
                }
                return undefined;
            case " ":
                if (!this.beginParagraph(token, target)) {
                    this.textSpace(items, target.mode);
                }
                return undefined;
            case "/":
            case "-":
                return undefined;
            case "char":
                if (!this.beginParagraph(token, target)) {
                    this.textCharacter(items, this.macros.scanCharCode());
                }
                return undefined;
            case "accent": {
                if (this.beginParagraph(token, target)) {
                    return undefined;
                }
                const value: number = this.macros.scanInt();
                const mark: string | undefined = this.combining(value);
                if (mark !== undefined) {
                    this.accent = mark;
                }
                return undefined;
            }
            case "discretionary": {
                this.macros.scanGeneralText();
                this.macros.scanGeneralText();
                const tokens: Array<TexToken> = this.macros.scanGeneralText();
                this.macros.backList([{ category: TexTokenizer.LEFT_BRACE, text: "{" }, ...tokens, { category: TexTokenizer.RIGHT_BRACE, text: "}" }]);
                return undefined;
            }
            case "cr":
            case "crcr":
            case "span":
                return this.cellEnd(token);
            case "omit":
            case "noalign":
                this.problem("Misplaced " + this.macros.tokenText(token));
                return undefined;
            case "halign":
            case "valign":
                if (name === "halign" && this.macros.mode === 2 && target.mode === TexParser.PARAGRAPH) {
                    this.endLines(items);
                    items.push({ kind: "par" });
                    this.macros.mode = 1;
                }
                if (name === "halign") {
                    this.alignment.halign(target);
                } else {
                    this.alignment.valign(target);
                }
                return undefined;
            case "vskip":
            case "vfil":
            case "vfill":
            case "vss":
            case "vfilneg": {
                // tex.web §1094: vertical glue ends the paragraph; §1058: \vfil, \vfill, \vss and \vfilneg are glue of infinite stretch.
                const glue: TexGlue = name === "vskip" ? this.macros.scanGlue(false) : {
                    width: 0, stretch: name === "vfilneg" ? -UNITY : UNITY, stretchOrder: name === "vfill" ? 2 : 1, shrink: name === "vss" ? UNITY : 0,
                    shrinkOrder: name === "vss" ? 1 : 0
                };
                this.endLines(items);
                if (target.mode === TexParser.PARAGRAPH && this.macros.mode === 2) {
                    items.push({ kind: "par" });
                    this.macros.mode = 1;
                } else if (target.mode === TexParser.VBOX) {
                    items.push({ kind: "par", glue });
                    this.macros.mode = 1;
                }
                return undefined;
            }
            case "hrule":
                this.ruleSpecification(true);
                if (target.mode === TexParser.PARAGRAPH && this.macros.mode === 2) {
                    this.endLines(items);
                    items.push({ kind: "par" });
                    this.macros.mode = 1;
                } else if (target.mode === TexParser.HBOX) {
                    this.problem("You can't use `\\hrule' here except with leaders");
                }
                return undefined;
            case "end":
            case "dump":
                if (target.mode === TexParser.PARAGRAPH && own === TexState.BOTTOM_GROUP) {
                    this.endLines(items);
                    this.finished = true;
                    return "eof";
                }
                this.problem("You can't use `" + this.macros.tokenText(token) + "' in internal vertical mode");
                return undefined;
            case "unhbox":
            case "unhcopy":
            case "unvbox":
            case "unvcopy": {
                if (name.startsWith("unh") && this.beginParagraph(token, target)) {
                    return undefined;
                }
                const index: number = this.macros.scanRegisterIndex();
                const box: TexHList | undefined = this.boxes.get(index);
                if (box !== undefined) {
                    // tex.web §1110: \unvbox puts the list of the vertical box back, not the box.
                    const only: TexHItem | undefined = box.length === 1 ? box[0] : undefined;
                    const vertical: TexHList | undefined = name.startsWith("unv") && only !== undefined && only.kind === "box" && only.nucleus.kind === "table"
                        ? only.nucleus.vbox?.items : undefined;
                    items.push(...(vertical ?? box));
                    if (name === "unhbox" || name === "unvbox") {
                        this.boxes.values.delete(index);
                    }
                }
                return undefined;
            }
            case "moveleft":
            case "moveright":
                if (this.macros.mode === 1) {
                    this.macros.scanDimen(false, false);
                    const box: TexHList | undefined = this.boxValue();
                    if (box !== undefined) {
                        this.appendNucleus(target, { kind: "text", items: box });
                    }
                } else {
                    this.problem("You can't use `" + this.macros.tokenText(token) + "' in horizontal mode");
                }
                return undefined;
            case "left":
            case "right":
            case "middle":
            case "over":
            case "atop":
            case "above":
            case "overwithdelims":
            case "atopwithdelims":
            case "abovewithdelims":
            case "mathchar":
            case "Umathchar":
            case "Umathcharnum":
            case "delimiter":
            case "Udelimiter":
            case "mathaccent":
            case "Umathaccent":
            case "radical":
            case "Uradical":
            case "displaystyle":
            case "textstyle":
            case "scriptstyle":
            case "scriptscriptstyle":
            case "mathchoice":
            case "vcenter":
            case "nonscript":
            case "mkern":
            case "mskip":
            case "limits":
            case "nolimits":
            case "displaylimits":
            case "mathord":
            case "mathop":
            case "mathbin":
            case "mathrel":
            case "mathopen":
            case "mathclose":
            case "mathpunct":
            case "mathinner":
            case "underline":
            case "overline":
            case "eqno":
            case "leqno":
                if (name === "underline") {
                    // ltfsstrc.dtx: LaTeX's \underline in text is the math command around a box of the text.
                    if (this.beginParagraph(token, target)) {
                        return undefined;
                    }
                    const box: TexHList = this.textArgument(this.macros.readArgument("underline"), TexParser.HBOX);
                    this.appendNucleus(target, { kind: "enclose", notation: "bottom", body: [{ kind: "atom", texClass: "ord", nucleus: { kind: "text", items: box } }] });
                    return undefined;
                }
                this.insertDollar(token);
                return undefined;
            default:
                this.problem("You can't use `" + this.macros.tokenText(token) + "' in " + (this.macros.mode === 1 ? "vertical" : "horizontal") + " mode");
                return undefined;
        }
    }

    combining(code: number): string | undefined {
        // The accents of the text fonts as combining marks.
        const marks: ReadonlyMap<number, number> = new Map<number, number>([[0x60, 0x300], [0xB4, 0x301], [0x27, 0x301], [0x5E, 0x302], [0x7E, 0x303],
            [0xAF, 0x304], [0x2D9, 0x307], [0xA8, 0x308], [0x22, 0x308], [0x2DA, 0x30A], [0x2DD, 0x30B], [0x2C7, 0x30C], [0x2D8, 0x306], [0xB8, 0x327],
            [0x2DB, 0x328], [0x12, 0x300], [0x13, 0x301], [0x14, 0x30C], [0x15, 0x306], [0x16, 0x304], [0x17, 0x30A], [0x7F, 0x308], [0x7D, 0x30B]]);
        const mark: number | undefined = marks.get(code);
        return mark === undefined ? undefined : String.fromCodePoint(mark);
    }

    private native(name: string, token: TexToken, target: TexTarget): string | undefined {
        if (name === "\\") {
            return this.lineBreak(token, target);
        }
        if (this.alignment.handles(name)) {
            return this.alignment.run(name, token, target);
        }
        return this.commands.run(name, token, target);
    }

    private lineBreak(token: TexToken, target: TexTarget): string | undefined {
        // LaTeX's \\: the end of a row in an alignment, a line break in a paragraph or a box of lines, a forced break in a formula.
        if (this.state.groupType === TexState.ALIGN_GROUP || this.reachesCell()) {
            return this.cellEnd(token);
        }
        // ltspace.dtx: \\ is \unskip\nobreak\hfil\break in horizontal mode, and "There's no line here to end" elsewhere; the
        // space it asks for is vertical space under the line.
        this.macros.readStar();
        const space: Array<TexToken> | undefined = this.macros.readOptional("\\");
        if (space !== undefined) {
            this.glue(space);
        }
        if (target.math !== undefined || this.macros.mode === 1) {
            this.problem("There's no line here to end");
            return undefined;
        }
        const items: TexHList = target.text as TexHList;
        if (target.mode === TexParser.HBOX) {
            return undefined;
        }
        items.push({ kind: "newline" });
        this.ligature = false;
        return undefined;
    }

    space(target: TexTarget, width: number, unit: "rem" | "em"): void {
        if (target.math !== undefined) {
            target.math.push({ kind: "space", width, unit, fill: false });
            return;
        }
        const items: TexHList = target.text as TexHList;
        this.leaveVertical();
        items.push({ kind: "hspace", width, unit, fill: false, breakable: false, glue: true, size: this.size() });
    }

    resetLigature(): void {
        this.ligature = false;
    }

    lastAtom(list: TexList): TexAtom | undefined {
        const tail: TexNode | undefined = list[list.length - 1];
        return tail !== undefined && tail.kind === "atom" ? tail : undefined;
    }

    meaningOf(token: TexToken): TexMeaning | undefined {
        return this.macros.tokenMeaning(token);
    }
}
