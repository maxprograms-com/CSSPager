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

import { TexMacros } from "./TexMacros.js";
import type { TexAtom, TexCell, TexClass, TexEnclosure, TexFontAlphabet, TexFontRange, TexGraphicBox, TexHList, TexList, TexMacro, TexMathFont, TexMeasuredBox, TexMeaning,
    TexNode, TexNucleus, TexRadical, TexRegisterKind, TexRow, TexTable, TexToken } from "./TexNodes.js";
import type { TexTarget } from "./TexParser.js";
import { TexParser } from "./TexParser.js";
import { TexPrelude } from "./TexPrelude.js";
import { TexState } from "./TexState.js";
import type { TexSymbol } from "./TexSymbols.js";
import { TexTokenizer } from "./TexTokenizer.js";

const CONTROL: number = TexTokenizer.CONTROL;
const UNITY: number = 65536;
const DEFINITIONS: ReadonlyArray<string> = ["newcommand", "renewcommand", "providecommand", "DeclareRobustCommand", "newenvironment", "renewenvironment",
    "@ifdefinable", "newcount", "newdimen", "newskip", "newmuskip", "newtoks", "newbox", "newif", "@latexerror", "@foreigncommand", "@envundefined", "@badend",
    "@badmath", "documentclass", "usepackage", "document", "enddocument", "nobreakspace", "setmathfont", "NewNegationCommand", "RenewNegationCommand",
    "addnolimits", "removenolimits", "unimathsetup", "setmathfontface", "setoperatorfont"];
const BOXES: ReadonlyArray<string> = ["text", "mbox", "makebox", "framebox", "fbox", "raisebox", "rule", "phantom", "hphantom", "vphantom", "smash",
    "llap", "rlap", "clap", "mathllap", "mathrlap", "mathclap", "lefteqn", "strut", "color", "textcolor", "colorbox", "fcolorbox", "definecolor", "colorlet",
    "rotatebox", "reflectbox", "scalebox", "resizebox", "cancel", "bcancel", "xcancel", "cancelto"];
const NOT_HORIZONTAL: ReadonlySet<string> = new Set<string>(["color", "definecolor", "colorlet"]);
const FONTS: ReadonlyMap<string, readonly [number, number]> = new Map<string, readonly [number, number]>([["rmfamily", [~48, 0]], ["sffamily", [~48, 16]],
    ["ttfamily", [~48, 32]], ["bfseries", [~1, 1]], ["mdseries", [~1, 0]], ["itshape", [~14, 2]], ["slshape", [~14, 4]], ["scshape", [~14, 8]], ["upshape", [~14, 0]],
    ["normalfont", [0, 0]]]);
const OLD_FONTS: ReadonlyMap<string, readonly [string, number]> = new Map<string, readonly [string, number]>([["rm", ["rmfamily", 0]], ["sf", ["sffamily", 6]],
    ["tt", ["ttfamily", 7]], ["bf", ["bfseries", 5]], ["it", ["itshape", 4]], ["sl", ["slshape", -1]], ["sc", ["scshape", -1]], ["cal", ["", 2]], ["mit", ["", 1]]]);
const SIZES: ReadonlyArray<string> = ["tiny", "scriptsize", "footnotesize", "small", "normalsize", "large", "Large", "LARGE", "huge", "Huge"];
const SIZE_TABLES: ReadonlyMap<number, ReadonlyArray<number>> = new Map<number, ReadonlyArray<number>>([
    [10, [5, 7, 8, 9, 10, 12, 14.4, 17.28, 20.74, 24.88]], [10.95, [6, 8, 9, 10, 10.95, 12, 14.4, 17.28, 20.74, 24.88]],
    [12, [6, 8, 10, 10.95, 12, 14.4, 17.28, 20.74, 24.88, 24.88]]]);
const MATH_SIZES: ReadonlyMap<number, readonly [number, number]> = new Map<number, readonly [number, number]>([[5, [5, 5]], [6, [5, 5]], [7, [5, 5]],
    [8, [6, 5]], [9, [6, 5]], [10, [7, 5]], [10.95, [8, 6]], [12, [8, 6]], [14.4, [10, 7]], [17.28, [12, 10]], [20.74, [14.4, 12]], [24.88, [20.74, 17.28]]]);
const ALPHABETS: ReadonlyMap<string, number> = new Map<string, number>([["mathrm", 0], ["mathnormal", 1], ["mathcal", 2], ["mathit", 4], ["mathbf", 5],
    ["mathsf", 6], ["mathtt", 7], ["mathbb", 8], ["mathfrak", 9], ["mathscr", 10], ["mathbfit", 11], ["mathbfsf", 12], ["mathsfit", 13], ["mathbfsfit", 14],
    ["mathbffrak", 15], ["symrm", 0], ["symnormal", 1], ["symcal", 2], ["symit", 4], ["symbf", 5], ["symsf", 6], ["symtt", 7], ["symbb", 8], ["symfrak", 9],
    ["symscr", 10], ["symbfit", 11], ["symbfsf", 12], ["symsfit", 13], ["symbfsfit", 14], ["symbffrak", 15], ["symup", 0], ["symliteral", 0], ["symbfup", 5],
    ["symsfup", 6], ["symbfsfup", 12], ["symbfcal", 16], ["symbfscr", 17], ["symbbit", 18], ["mathup", 0], ["mathbfup", 5], ["mathsfup", 6], ["mathbfsfup", 12],
    ["mathbfcal", 16], ["mathbfscr", 17], ["mathbbit", 18], ["mathtextrm", 0], ["mathtextit", 4], ["mathtextbf", 5], ["mathtextsf", 6], ["mathtexttt", 7]]);
const BIG: ReadonlyMap<string, readonly [number, TexClass]> = new Map<string, readonly [number, TexClass]>([["big", [1, "ord"]], ["Big", [1.5, "ord"]],
    ["bigg", [2, "ord"]], ["Bigg", [2.5, "ord"]], ["bigl", [1, "open"]], ["Bigl", [1.5, "open"]], ["biggl", [2, "open"]], ["Biggl", [2.5, "open"]],
    ["bigr", [1, "close"]], ["Bigr", [1.5, "close"]], ["biggr", [2, "close"]], ["Biggr", [2.5, "close"]], ["bigm", [1, "rel"]], ["Bigm", [1.5, "rel"]],
    ["biggm", [2, "rel"]], ["Biggm", [2.5, "rel"]]]);
const EXTENSIBLE: ReadonlyMap<string, number> = new Map<string, number>([["xrightarrow", 0x2192], ["xleftarrow", 0x2190], ["xleftrightarrow", 0x2194],
    ["xLeftarrow", 0x21D0], ["xRightarrow", 0x21D2], ["xLeftrightarrow", 0x21D4], ["xhookleftarrow", 0x21A9], ["xhookrightarrow", 0x21AA], ["xmapsto", 0x21A6],
    ["xrightharpoonup", 0x21C0], ["xrightharpoondown", 0x21C1], ["xleftharpoonup", 0x21BC], ["xleftharpoondown", 0x21BD], ["xleftrightharpoons", 0x21CB],
    ["xrightleftharpoons", 0x21CC], ["xlongrightarrow", 0x27F6], ["xlongleftarrow", 0x27F5], ["xLongrightarrow", 0x27F9], ["xLongleftarrow", 0x27F8]]);
const ARROW_KERNS: ReadonlyMap<string, readonly [string, string]> = new Map<string, readonly [string, string]>([["xrightarrow", ["0359", "0359"]],
    ["xleftarrow", ["3095", "3095"]], ["xleftrightarrow", ["3095", "3095"]], ["xLeftarrow", ["0055", "0055"]], ["xRightarrow", ["0055", "0055"]],
    ["xLeftrightarrow", ["0055", "0055"]], ["xhookleftarrow", ["3095", "3095"]], ["xhookrightarrow", ["3095", "3095"]], ["xmapsto", ["0395", "0395"]],
    ["xrightharpoonup", ["0359", "0359"]], ["xrightharpoondown", ["0359", "0359"]], ["xleftharpoonup", ["3095", "3095"]],
    ["xleftharpoondown", ["3095", "3095"]], ["xleftrightharpoons", ["3095", "0359"]], ["xrightleftharpoons", ["0359", "3095"]],
    ["xlongrightarrow", ["0359", "0359"]], ["xlongleftarrow", ["3095", "3095"]], ["xLongrightarrow", ["0359", "0359"]], ["xLongleftarrow", ["3095", "3095"]]]);
const ARROW_SPACES: ReadonlyMap<string, readonly [boolean, boolean]> = new Map<string, readonly [boolean, boolean]>([["xLeftarrow", [true, false]],
    ["xRightarrow", [false, true]], ["xLeftrightarrow", [true, true]], ["xLongrightarrow", [false, true]], ["xLongleftarrow", [true, false]]]);
const WIDE_ARROWS: ReadonlyMap<string, readonly [number, boolean]> = new Map<string, readonly [number, boolean]>([["overrightarrow", [0x2192, false]],
    ["overleftarrow", [0x2190, false]], ["overleftrightarrow", [0x2194, false]], ["underrightarrow", [0x2192, true]], ["underleftarrow", [0x2190, true]],
    ["underleftrightarrow", [0x2194, true]]]);
const TEXT_ACCENTS: ReadonlyMap<string, number> = new Map<string, number>([["'", 0x301], ["`", 0x300], ["^", 0x302], ["\"", 0x308], ["~", 0x303], ["=", 0x304],
    [".", 0x307], ["u", 0x306], ["v", 0x30C], ["H", 0x30B], ["c", 0x327], ["d", 0x323], ["b", 0x331], ["r", 0x30A], ["k", 0x328], ["t", 0x361]]);
const SPACING_ACCENTS: ReadonlyMap<number, number> = new Map<number, number>([[0x300, 0x60], [0x301, 0xB4], [0x302, 0x5E], [0x303, 0x2DC], [0x304, 0xAF],
    [0x306, 0x2D8], [0x307, 0x2D9], [0x308, 0xA8], [0x30A, 0x2DA], [0x30B, 0x2DD], [0x30C, 0x2C7], [0x327, 0xB8], [0x328, 0x2DB]]);
const BOTTOM_ACCENTS: ReadonlySet<string> = new Set<string>(["c", "d", "b", "k"]);
const MATH_COMMANDS: ReadonlyArray<string> = ["boldsymbol", "bm", "bm@inversion", "pmb", "sqrtsign", "@root", "overset", "underset", "not", "dots", "cdots", "dotso", "dotsc",
    "sideset", "MT@prescript", "boldmath", "unboldmath", "mathversion", "tag", "notag", "nonumber", "label",
    "ref", "MT@newlabel", "MT@noeqref", "MT@smashop", "MT@overlay", "MT@halfwidth", "MT@cramped", "MT@xmathstrut", "MT@depthof", "MT@deeper", "mathmakebox", "overbracket", "underbracket", "downbracefill", "upbracefill",
    "um@sscript", "um@prime"];
const SMASH_POSITIONS: ReadonlySet<string> = new Set<string>(["l", "r", "lr", "rl"]);
const ACCENT_CLASSES: ReadonlySet<number> = new Set<number>([9, 10, 11, 12, 15]);
const BRACE_RULE: number = 0.04;
const SYMBOL_X_HEIGHT: number = 0.430555;
const OVERLAY_ALIGNS: ReadonlyMap<string, string> = new Map<string, string>([["l", "left"], ["r", "right"], ["c", "center"], ["s", "left"]]);
const SUPPORTED_PACKAGES: ReadonlySet<string> = new Set<string>(["amsmath", "amsopn", "amsbsy", "amstext", "amssymb", "amsfonts", "amsxtra", "amscd", "amsgen",
    "mathtools", "stmaryrd", "mathrsfs", "esint", "wasysym", "txfonts", "pxfonts", "bm", "cancel", "color", "xcolor", "graphicx", "graphics", "inputenc",
    "fontenc", "array", "unicode-math", "fontspec"]);
const CLASSES: ReadonlySet<string> = new Set<string>(["article", "report", "book", "minimal", "standalone"]);
const CLASS_SIZES: ReadonlyMap<string, readonly [number, number]> = new Map<string, readonly [number, number]>([["10pt", [10, 12]], ["11pt", [10.95, 13.6]],
    ["12pt", [12, 14.5]]]);
const RIGHT_DELIMITERS: ReadonlySet<string> = new Set<string>(["rbrack", "}", "rbrace", "rangle", "rceil", "rfloor", "rgroup", "rmoustache", "right", "bigr",
    "biggr", "Bigr", "Biggr", "rvert", "rVert"]);
const NAMED_RANGES: ReadonlySet<string> = new Set<string>(["up", "it", "bb", "bbit", "scr", "cal", "bfcal", "frak", "tt", "sfup", "sfit", "bfup", "bfit", "bfscr",
    "bffrak", "bfsfup", "bfsfit"]);
const INPUT_ALPHABETS: ReadonlySet<string> = new Set<string>(["bf", "sf", "bfsf"]);
const RANGE_CLASSES: ReadonlyMap<string, string> = new Map<string, string>([["mathord", "ord"], ["mathalpha", "alpha"], ["mathbin", "bin"], ["mathrel", "rel"],
    ["mathpunct", "punct"], ["mathop", "op"], ["mathopen", "open"], ["mathclose", "close"], ["mathfence", "fence"], ["mathover", "over"], ["mathunder", "under"],
    ["mathaccent", "accent"], ["mathaccentoverlay", "accentoverlay"], ["mathbotaccent", "botaccent"], ["mathaccentwide", "accentwide"],
    ["mathbotaccentwide", "botaccentwide"]]);
const NO_MAIN_FONT: string = "No main maths font has been set up yet.\nIf you simply want \u{2018}the default\u{2019}, use:\n    \\setmathfont{latinmodern-math.otf}";
const RANGE_NOT_BF_SF: string = "Range alphabets cannot include alphabets referring to `bf`, `sf`, or `bfsf` since they relate to input commands not output glyphs. "
    + "Use `bfit` or `bfup` (etc.) to specify which.";
const MATHTOOLS_OVERBRACKET: string = "Using \\overbracket  and \\underbracket  from `mathtools' package.\n\nUse \\Uoverbracket  and \\Uunderbracket  for original `unicode-math' definition.";
const MATHTOOLS_COLON: string = "I'm going to overwrite the following commands from the `mathtools' package:\n\n    \\dblcolon , \\coloneqq , \\Coloneqq , \\eqqcolon .\n\n"
    + "Note that since I won't overwrite the other colon-like commands, using them will lead to inconsistencies.";
const LAST_SLOT: number = 0x10FFFF;
const BINARY_CHARACTERS: string = "+=<>-*:";
const LIMITS_OPTIONS: ReadonlyMap<string, string> = new Map<string, string>([["int", "ilimits@"], ["sum", "slimits@"], ["name", "nmlimits@"]]);
const TEXT_OR_SYM: ReadonlyArray<string> = ["sym", "text"];
const MATH_STYLES: ReadonlyArray<string> = ["ISO", "TeX", "french", "upright", "literal"];
const SHAPES: ReadonlyArray<string> = ["upright", "italic", "literal"];
const UNICODE_MATH_KEYS: ReadonlyMap<string, ReadonlyArray<string> | undefined> = new Map<string, ReadonlyArray<string> | undefined>([["mathup", TEXT_OR_SYM],
    ["mathrm", TEXT_OR_SYM], ["mathit", TEXT_OR_SYM], ["mathbf", TEXT_OR_SYM], ["mathsf", TEXT_OR_SYM], ["mathtt", TEXT_OR_SYM], ["normal-style", MATH_STYLES],
    ["math-style", MATH_STYLES], ["bold-style", ["ISO", "TeX", "upright", "literal"]], ["sans-style", SHAPES], ["nabla", SHAPES], ["partial", SHAPES],
    ["colon", ["literal", "TeX"]], ["slash-delimiter", ["ascii", "frac", "div"]], ["active-frac", ["small", "normalsize"]], ["warnings-off", undefined],
    ["trace", ["on", "debug", "off"]]]);
const SLASH_DELIMITERS: ReadonlyMap<string, number> = new Map<string, number>([["ascii", 0x2F], ["frac", 0x2044], ["div", 0x2215]]);
const RATIO: number = 0x2236;
const PRIME_CHARACTERS: ReadonlyArray<number> = [0x2032, 0x2033, 0x2034, 0x2057];
const BACKPRIME_CHARACTERS: ReadonlyArray<number> = [0x2035, 0x2036, 0x2037];

export class TexCommands {

    private readonly parser: TexParser;
    private cancelSizes: readonly [number, number, number, number] = [1, 2, 3, 3];
    private classOptions: ReadonlyArray<string> = [];
    private unicodeMath: boolean = false;
    private mathtools: boolean = false;
    private colonWarned: boolean = false;
    private literalColon: boolean = false;
    private slashCodepoint: number = 0x2F;

    constructor(parser: TexParser) {
        this.parser = parser;
    }

    names(): ReadonlyArray<string> {
        return [...DEFINITIONS, ...BOXES, ...FONTS.keys(), ...OLD_FONTS.keys(), ...SIZES, ...ALPHABETS.keys(), ...BIG.keys(), ...EXTENSIBLE.keys(),
            ...WIDE_ARROWS.keys(), ...TEXT_ACCENTS.keys(), ...MATH_COMMANDS, "em", "nullfont"];
    }

    run(name: string, token: TexToken, target: TexTarget): string | undefined {
        if (FONTS.has(name) || name === "em" || name === "nullfont") {
            this.fontShape(name, target);
        } else if (OLD_FONTS.has(name)) {
            this.oldFont(name, target);
        } else if (SIZES.includes(name)) {
            this.fontSize(name, target);
        } else if (ALPHABETS.has(name)) {
            this.alphabet(name, token, target);
        } else if (BIG.has(name)) {
            this.big(name, token, target);
        } else if (EXTENSIBLE.has(name)) {
            this.extensible(name, token, target);
        } else if (WIDE_ARROWS.has(name)) {
            this.wideArrow(name, token, target);
        } else if (TEXT_ACCENTS.has(name)) {
            this.textAccent(name, token, target);
        } else if (DEFINITIONS.includes(name)) {
            this.definition(name, token, target);
        } else if (BOXES.includes(name)) {
            this.box(name, token, target);
        } else {
            this.mathCommand(name, token, target);
        }
        return undefined;
    }

    private group(tokens: ReadonlyArray<TexToken>): Array<TexToken> {
        return [{ category: TexTokenizer.LEFT_BRACE, text: "{" }, ...tokens, { category: TexTokenizer.RIGHT_BRACE, text: "}" }];
    }

    private other(text: string): TexToken {
        return { category: TexTokenizer.OTHER, text };
    }

    private argumentText(name: string): string {
        return this.parser.expandText(this.parser.macros.readArgument(name)).trim();
    }

    private optionList(tokens: ReadonlyArray<TexToken> | undefined): Array<string> {
        // keyval.dtx, \KV@do: each item is a delimited argument that ends at a comma, so a comma inside braces stays in its item;
        // \KV@@sp@def takes away the spaces around it.
        if (tokens === undefined) {
            return [];
        }
        const macros: TexMacros = this.parser.macros;
        const items: Array<string> = [];
        let item: string = "";
        let depth: number = 0;
        for (const token of [...macros.expandedTokens(tokens), this.other(",")]) {
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE) {
                depth--;
            }
            if (depth === 0 && token.category === TexTokenizer.OTHER && token.text === ",") {
                if (item.trim() !== "") {
                    items.push(item.trim());
                }
                item = "";
            } else {
                item += macros.tokenText(token);
            }
        }
        return items;
    }

    private unbraced(value: string): string {
        // keyval.dtx, \KV@@sp@def: one brace group around the whole value is taken away, and only one.
        if (!value.startsWith("{") || !value.endsWith("}")) {
            return value;
        }
        let depth: number = 0;
        for (let index: number = 0; index < value.length - 1; index++) {
            if (value.charAt(index) === "{") {
                depth++;
            } else if (value.charAt(index) === "}" && --depth === 0) {
                return value;
            }
        }
        return value.substring(1, value.length - 1);
    }

    private controlToken(tokens: ReadonlyArray<TexToken>): TexToken | undefined {
        const significant: ReadonlyArray<TexToken> = tokens.filter((item: TexToken) => item.category !== TexTokenizer.SPACER);
        if (significant.length !== 1 || (significant[0].category !== CONTROL && significant[0].category !== TexTokenizer.ACTIVE)) {
            return undefined;
        }
        return significant[0];
    }

    private isRelax(meaning: TexMeaning | undefined): boolean {
        return meaning !== undefined && meaning.type === "primitive" && meaning.name === "relax" && meaning.code === 0;
    }

    private definable(command: TexToken): boolean {
        // ltdefns.dtx, \@ifdefinable: undefined or \relax, and neither \relax itself nor a name that starts with "end".
        const meaning: TexMeaning | undefined = this.parser.macros.meaning(command);
        return (meaning === undefined || this.isRelax(meaning)) && command.text !== "relax" && !command.text.startsWith("end");
    }

    private notDefinable(command: TexToken): string {
        // lterror.dtx, \@notdefinable; \MessageBreak is the line break of the problem text.
        return "Command " + this.parser.macros.tokenText(command) + " already defined.\nOr name \\end... illegal, see p.192 of the manual";
    }

    private isUndefined(command: TexToken): boolean {
        const meaning: TexMeaning | undefined = this.parser.macros.meaning(command);
        return meaning === undefined || this.isRelax(meaning);
    }

    private isBareMark(command: TexToken): boolean {
        const meaning: TexMeaning | undefined = this.parser.macros.meaning(command);
        return meaning !== undefined && ((meaning.type === "symbol" && ACCENT_CLASSES.has(meaning.texClass))
            || (meaning.type === "primitive" && meaning.name === "sqrtsign"));
    }

    private length(text: string): number {
        return this.parser.rem(this.parser.dimension(this.parser.tokenize(text)));
    }

    private definition(name: string, token: TexToken, target: TexTarget): void {
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        switch (name) {
            case "newcommand":
            case "renewcommand":
            case "providecommand":
            case "DeclareRobustCommand":
                this.newCommand(name);
                return;
            case "newenvironment":
            case "renewenvironment":
                this.newEnvironment(name);
                return;
            case "@ifdefinable": {
                // ltdefns.dtx: the code runs only if the name may be defined.
                const command: TexToken | undefined = this.controlToken(macros.readArgument(name));
                const code: Array<TexToken> = macros.readArgument(name);
                if (command === undefined) {
                    parser.problem("Missing control sequence inserted");
                } else if (this.definable(command)) {
                    macros.backList(code);
                } else {
                    parser.problem(this.notDefinable(command));
                }
                return;
            }
            case "newcount":
            case "newdimen":
            case "newskip":
            case "newmuskip":
            case "newtoks":
            case "newbox":
                this.allocate(name);
                return;
            case "newif":
                this.newIf();
                return;
            case "@latexerror":
                // \errmessage prints every token of the message, a space at its end included.
                parser.problem(parser.expandText(macros.readArgument(name)));
                return;
            case "@foreigncommand":
                // amsmath.dtx: \over and its relatives still work, with a warning.
                parser.problem("Foreign command \\" + this.argumentText(name) + "; \\frac or \\genfrac should be used instead");
                return;
            case "@envundefined": {
                const environment: string = this.argumentText(name);
                parser.problem("Environment " + environment + " undefined");
                parser.appendNucleus(target, { kind: "error", text: "\\begin{" + environment + "}" });
                return;
            }
            case "@badend": {
                // ltmiscen.dtx, \@checkend: LaTeX stops on an \end that does not match its \begin.
                const environment: string = this.argumentText(name);
                const current: string = parser.expandText([parser.control("@currenvir")]);
                const line: string = parser.expandText([parser.control("@currenvline")]);
                throw new Error("\\begin{" + current + "} on input line " + line + " ended by \\end{" + environment + "}");
            }
            case "@badmath":
                parser.problem("Bad math environment delimiter");
                return;
            case "documentclass":
                this.documentClass();
                return;
            case "usepackage":
                this.usePackage();
                return;
            case "document":
                if (parser.inDocument) {
                    parser.problem("Can be used only in preamble");
                }
                parser.inDocument = true;
                // um-code-main.dtx: at the start of the document unicode-math sets the default font when no \setmathfont came before.
                if (this.unicodeMath && parser.mathFonts.length === 0) {
                    this.unicodeSetup(undefined);
                }
                if (this.unicodeMath) {
                    parser.execute([parser.control("um@primechars")]);
                }
                if (this.unicodeMath && this.mathtools) {
                    // um-code-compat.dtx: \AtBeginDocument of the patch for mathtools' brackets.
                    parser.problem(MATHTOOLS_OVERBRACKET);
                }
                return;
            case "setmathfontface": {
                // um-code-ui.dtx: \setmathfontface{\cs}[options]{font}[options] makes \cs a text font alphabet, which maps letters as
                // \mathrm does; it is only for the preamble.
                const command: TexToken | undefined = this.controlToken(macros.readArgument(name));
                macros.readOptional(name);
                macros.readArgument(name);
                macros.readOptional(name);
                if (parser.inDocument) {
                    parser.problem("Can be used only in preamble");
                } else if (command !== undefined) {
                    macros.defineToken(command, { type: "primitive", name: "mathrm", code: 1 }, true);
                }
                return;
            }
            case "setoperatorfont": {
                // um-code-mathtext.dtx: \operator@font switches to the alphabet that \setoperatorfont names.
                const command: TexToken | undefined = this.controlToken(macros.readArgument(name));
                const meaning: TexMeaning | undefined = command === undefined ? undefined : macros.meaning(command);
                const family: number | undefined = meaning !== undefined && meaning.type === "primitive" ? ALPHABETS.get(meaning.name) : undefined;
                if (family !== undefined) {
                    macros.defineToken(parser.control("operator@font"), { type: "macro", delimiters: [[]], brace: false, body: [parser.control("mathgroup"),
                        ...macros.stringTokens(String(family)), parser.control("relax")], long: false, outer: false, protected: false }, true);
                }
                return;
            }
            case "unimathsetup":
                // um-code-ui.dtx: \unimathsetup is \keys_set:nn {unicode-math}, which rejects unknown keys.
                for (const option of this.optionList(macros.readArgument(name))) {
                    if (!this.unicodeOption(option)) {
                        parser.problem("The key 'unicode-math/" + this.optionKey(option) + "' is unknown and is being ignored.");
                    }
                }
                return;
            case "enddocument":
                parser.finished = true;
                return;
            case "nobreakspace":
                // ltspace.dtx: ~ is \leavevmode\nobreak\ , an interword space where no line breaks.
                if (parser.beginParagraph(token, target)) {
                    return;
                }
                if (target.math !== undefined) {
                    parser.space(target, 0.333334 * parser.size() / 10, "rem");
                } else {
                    parser.space(target, 0.333334, "em");
                }
                return;
            case "setmathfont":
                this.setMathFont();
                return;
            case "NewNegationCommand":
            case "RenewNegationCommand":
                this.negationCommand(name);
                return;
            default:
                this.nolimitsList(name === "addnolimits");
                return;
        }
    }

    private newCommand(name: string): void {
        // ltdefns.dtx: \newcommand*{\cs}[n][default]{body}; without the star the macro is \long.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const star: boolean = macros.readStar();
        const command: TexToken | undefined = this.controlToken(macros.readArgument(name));
        const count: Array<TexToken> | undefined = macros.readOptional(name);
        let parameters: number = count === undefined ? 0 : parser.integer(count);
        if (parameters < 0 || parameters > 9) {
            parser.problem("Illegal parameter number in definition of " + (command === undefined ? "" : macros.tokenText(command)));
            parameters = 0;
        }
        const optional: Array<TexToken> | undefined = parameters > 0 ? macros.readOptional(name) : undefined;
        const [delimiters, body]: readonly [Array<ReadonlyArray<TexToken>>, Array<TexToken>, boolean] = macros.scanToks(command?.text ?? name, true, false, parameters);
        if (command === undefined) {
            parser.problem("Missing control sequence inserted");
            return;
        }
        if (name === "newcommand" && !this.definable(command)) {
            parser.problem(this.notDefinable(command));
            return;
        }
        const missing: boolean = this.isUndefined(command);
        if (name === "renewcommand" && missing) {
            parser.problem("Command " + macros.tokenText(command) + " undefined");
        }
        if (name === "providecommand" && !missing) {
            return;
        }
        const macro: TexMacro = { type: "macro", delimiters, brace: false, body, long: !star, outer: false, protected: name === "DeclareRobustCommand" };
        if (optional !== undefined) {
            macro.optional = optional;
        }
        macros.defineToken(command, macro, macros.isGlobal(false));
    }

    private newEnvironment(name: string): void {
        // ltdefns.dtx: \newenvironment{name}[n][default]{begin}{end} defines \name and \endname.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const star: boolean = macros.readStar();
        const environment: string = this.argumentText(name);
        const count: Array<TexToken> | undefined = macros.readOptional(name);
        const parameters: number = count === undefined ? 0 : Math.max(0, Math.min(9, parser.integer(count)));
        const optional: Array<TexToken> | undefined = parameters > 0 ? macros.readOptional(name) : undefined;
        const [delimiters, begin]: readonly [Array<ReadonlyArray<TexToken>>, Array<TexToken>, boolean] = macros.scanToks(environment, true, false, parameters);
        const end: Array<TexToken> = macros.scanToks("end" + environment, true, false, 0)[1];
        const command: TexToken = parser.control(environment);
        const missing: boolean = this.isUndefined(command);
        if (name === "newenvironment" && !missing) {
            parser.problem(this.notDefinable(command));
            return;
        }
        if (name === "renewenvironment" && missing) {
            parser.problem("Environment " + environment + " undefined");
        }
        const macro: TexMacro = { type: "macro", delimiters, brace: false, body: begin, long: !star, outer: false, protected: false };
        if (optional !== undefined) {
            macro.optional = optional;
        }
        const global: boolean = macros.isGlobal(false);
        macros.defineToken(command, macro, global);
        macros.defineToken(parser.control("end" + environment), { type: "macro", delimiters: [[]], brace: false, body: end, long: !star, outer: false,
            protected: false }, global);
    }

    private allocate(name: string): void {
        // ltalloc.dtx: each \new... takes the next free register of its kind, globally; e-TeX's registers from 256 on.
        const macros: TexMacros = this.parser.macros;
        const command: TexToken = macros.getRToken(name);
        const index: number = macros.allocate(name, 256);
        if (name === "newbox") {
            macros.defineToken(command, { type: "chardef", value: index }, true);
            return;
        }
        const kinds: Readonly<Record<string, TexRegisterKind>> = { newcount: "int", newdimen: "dimen", newskip: "glue", newmuskip: "mu", newtoks: "toks" };
        const kind: TexRegisterKind = kinds[name];
        macros.defineToken(command, { type: "register", kind, key: macros.registerKey(kind, index) }, true);
    }

    private newIf(): void {
        // plain.tex: \newif\ifname makes \ifname false and defines \nametrue and \namefalse to \let it.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const command: TexToken = macros.getRToken("newif");
        if (!command.text.startsWith("if")) {
            parser.problem("Use of \\newif doesn't match its definition");
            return;
        }
        const base: string = command.text.substring(2);
        const global: boolean = macros.isGlobal(false);
        macros.defineToken(command, { type: "primitive", name: "iffalse", code: 0 }, global);
        for (const value of ["true", "false"]) {
            macros.defineToken(parser.control(base + value), { type: "macro", delimiters: [[]], brace: false,
                body: [parser.control("let"), command, parser.control("if" + value)], long: false, outer: false, protected: false }, global);
        }
    }

    private documentClass(): void {
        // classes.dtx: the size option gives the font size and the baseline skip; a class option is also an option of every
        // package, so leqno and the limits options reach amsmath.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        if (parser.inDocument) {
            parser.problem("Can be used only in preamble");
            return;
        }
        if (parser.classLoaded) {
            parser.problem("Two \\documentclass or \\documentstyle commands");
            return;
        }
        const options: ReadonlyArray<string> = this.optionList(macros.readOptional("documentclass"));
        const name: string = this.argumentText("documentclass");
        macros.readOptional("documentclass");
        if (!CLASSES.has(name)) {
            parser.problem("File `" + name + ".cls' not found.");
        }
        parser.classLoaded = true;
        this.classOptions = options;
        let size: readonly [number, number] = CLASS_SIZES.get("10pt") as readonly [number, number];
        for (const option of name === "minimal" ? [] : options) {
            const classSize: readonly [number, number] | undefined = CLASS_SIZES.get(option);
            if (classSize !== undefined) {
                size = classSize;
            } else if (option === "leqno") {
                // ltclass.dtx: a class option is also an option of every package; amsmath's leqno sets \iftagsleft@ and \veqno.
                parser.leqno = true;
                macros.backList([parser.control("global"), parser.control("let"), parser.control("veqno"), parser.control("leqno"), parser.control("global"),
                    parser.control("let"), parser.control("iftagsleft@"), parser.control("iftrue")]);
            } else {
                const limits: readonly [string, string] | undefined = this.limitsOption(option);
                if (limits !== undefined) {
                    macros.backList([parser.control("global"), parser.control("let"), parser.control(limits[0]), parser.control(limits[1])]);
                }
            }
        }
        const [fontSize, skip]: readonly [number, number] = size;
        parser.baseSize = fontSize;
        parser.state.define(parser.state.registers, "@size", fontSize, true);
        parser.state.define(parser.state.registers, "baselineskip", { width: Math.round(skip * UNITY), stretch: 0, stretchOrder: 0, shrink: 0, shrinkOrder: 0 }, true);
    }

    private usePackage(): void {
        // ltclass.dtx: \usepackage[options]{list}[version] belongs in the preamble after \documentclass; a package of the list
        // is part of this engine, any other cannot be loaded.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const options: ReadonlyArray<string> = this.optionList(macros.readOptional("usepackage"));
        const packages: ReadonlyArray<string> = this.optionList(macros.readArgument("usepackage"));
        macros.readOptional("usepackage");
        if (parser.inDocument) {
            parser.problem("Can be used only in preamble");
            return;
        }
        if (!parser.classLoaded) {
            parser.problem("\\usepackage before \\documentclass");
        }
        for (const name of packages) {
            if (!SUPPORTED_PACKAGES.has(name)) {
                parser.problem("File `" + name + ".sty' not found.");
                continue;
            }
            if (name === "cancel") {
                // cancel.sty: Smaller, smaller (the default) and samesize choose the styles of the \cancelto value.
                for (const option of options) {
                    if (option === "Smaller") {
                        this.cancelSizes = [2, 2, 3, 3];
                    } else if (option === "smaller") {
                        this.cancelSizes = [1, 2, 3, 3];
                    } else if (option === "samesize") {
                        this.cancelSizes = [1, 1, 2, 3];
                    }
                }
                continue;
            }
            if (name === "unicode-math") {
                this.unicodeMathOptions(options);
                this.compatibility();
                continue;
            }
            if (name !== "amsmath" && name !== "mathtools") {
                continue;
            }
            if (name === "mathtools") {
                this.mathtools = true;
                this.compatibility();
            }
            const settings: Array<TexToken> = [];
            for (const option of options) {
                if (option === "legacycolonsymbols" && name === "mathtools") {
                    // mathtools.dtx: the legacy names differ from the others only where unicode-math has no symbol of that name.
                    settings.push(parser.control("gdef"), parser.control("Eqcolon"), ...this.group(parser.tokenize("\\mathrel{-\\mkern-1.2mu\\dblcolon}")));
                } else if (option === "leqno" || option === "reqno") {
                    // amsmath.dtx: leqno and reqno set \iftagsleft@, which chooses \veqno.
                    parser.leqno = option === "leqno";
                    settings.push(parser.control("global"), parser.control("let"), parser.control("veqno"), parser.control(parser.leqno ? "leqno" : "eqno"));
                    settings.push(parser.control("global"), parser.control("let"), parser.control("iftagsleft@"), parser.control(parser.leqno ? "iftrue" : "iffalse"));
                } else {
                    const limits: readonly [string, string] | undefined = this.limitsOption(option);
                    if (limits !== undefined) {
                        settings.push(parser.control("global"), parser.control("let"), parser.control(limits[0]), parser.control(limits[1]));
                    }
                }
            }
            macros.backList(settings);
        }
    }

    private compatibility(): void {
        // um-code-compat.dtx: \@@_after_package:nNn { mathtools } warns once, whichever of the two packages comes first.
        if (this.unicodeMath && this.mathtools && !this.colonWarned) {
            this.colonWarned = true;
            this.parser.problem(MATHTOOLS_COLON);
        }
    }

    private limitsOption(option: string): readonly [string, string] | undefined {
        // amsmath.dtx: intlimits and sumlimits set \ilimits@ and \slimits@ to \displaylimits, their no forms to \nolimits;
        // namelimits and nonamelimits do the same to amsopn's \nmlimits@.
        const negative: boolean = option.startsWith("no");
        const base: string = negative ? option.substring(2) : option;
        if (!base.endsWith("limits")) {
            return undefined;
        }
        const macro: string | undefined = LIMITS_OPTIONS.get(base.substring(0, base.length - 6));
        return macro === undefined ? undefined : [macro, negative ? "nolimits" : "displaylimits"];
    }

    private nolimitsList(add: boolean): void {
        // um-code-ui.dtx: \addnolimits appends its argument to \l_@@_nolimits_tl and \removenolimits takes away every occurrence of it.
        const parser: TexParser = this.parser;
        const items: Array<string> = parser.macros.readArgument(add ? "addnolimits" : "removenolimits")
            .filter((token: TexToken) => token.category !== TexTokenizer.SPACER)
            .map((token: TexToken) => token.category === CONTROL ? "\\" + token.text : token.text);
        const list: Array<string> = parser.nolimits;
        if (add) {
            list.push(...items);
            return;
        }
        if (items.length === 0) {
            return;
        }
        for (let index: number = 0; index + items.length <= list.length;) {
            if (items.every((item: string, offset: number) => list[index + offset] === item)) {
                list.splice(index, items.length);
            } else {
                index++;
            }
        }
    }

    private setMathFont(): void {
        // um-code-ui.dtx: \setmathfont[options]{font}[options], whose two lists are read as one, in order; um-code-fontopt.dtx:
        // version= declares the math version and sets the font for it, script-font and sscript-font default to the font itself.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const before: Array<TexToken> = macros.readOptional("setmathfont") ?? [];
        const name: string = this.argumentText("setmathfont");
        const after: Array<TexToken> = macros.readOptional("setmathfont") ?? [];
        const font: TexMathFont = { name, script: name, scriptScript: name, version: "normal", size: parser.size() };
        let range: Array<TexToken> | undefined;
        for (const option of this.items([...before, this.other(","), ...after])) {
            const equals: number = this.topLevel(option, "=");
            const key: string = macros.listText(equals < 0 ? option : option.slice(0, equals)).trim();
            const value: Array<TexToken> = equals < 0 ? [] : this.item(option.slice(equals + 1));
            if (key === "range") {
                range = value;
            } else if (key === "version") {
                font.version = parser.expandText(value).trim();
            } else if (key === "script-font") {
                font.script = parser.expandText(value).trim();
            } else if (key === "sscript-font") {
                font.scriptScript = parser.expandText(value).trim();
            } else {
                // um-code-main.dtx: \keys_set_known takes the unicode-math keys and leaves the others to fontspec.
                this.unicodeOption(equals < 0 ? key : key + "=" + parser.expandText(value).trim());
            }
        }
        if (range !== undefined && !parser.mathFonts.some((declared: TexMathFont) => declared.range === undefined)) {
            parser.problem(NO_MAIN_FONT);
            return;
        }
        parser.versions.add(font.version);
        if (range !== undefined) {
            font.range = this.fontRange(range);
        }
        parser.mathFonts.push(font);
        this.unicodeSetup(font.range);
    }

    private unicodeMathOptions(options: ReadonlyArray<string>): void {
        // ltkeys.dtx, \ProcessKeyOptions: the class options that are keys of the package come first, then the package's own
        // options; an own option that is not a key is "option-unknown".
        for (const option of this.classOptions) {
            if (UNICODE_MATH_KEYS.has(this.optionKey(option))) {
                this.unicodeOption(option);
            }
        }
        for (const option of options) {
            if (!this.unicodeOption(option)) {
                this.parser.problem("Unknown option '" + this.optionKey(option) + "' for package unicode-math.");
            }
        }
        this.unicodeMath = true;
    }

    private optionKey(option: string): string {
        const equals: number = option.indexOf("=");
        return (equals < 0 ? option : option.substring(0, equals)).trim();
    }

    private unicodeOption(option: string): boolean {
        // um-code-pkgopt.dtx: the choice keys of unicode-math. Only those that choose characters or structure change the MathML; the
        // style keys choose shapes, which are left to the MathML layout, except that math-style=literal also sets colon=literal.
        const key: string = this.optionKey(option);
        if (!UNICODE_MATH_KEYS.has(key)) {
            return false;
        }
        const choices: ReadonlyArray<string> | undefined = UNICODE_MATH_KEYS.get(key);
        const equals: number = option.indexOf("=");
        const value: string = equals < 0 ? "" : this.unbraced(option.substring(equals + 1).trim()).trim();
        if (choices === undefined) {
            return true;
        }
        if (!choices.includes(value)) {
            // l3keys.dtx, choice-unknown.
            this.parser.problem("Key 'unicode-math/" + key + "' accepts only a fixed set of choices.");
            return true;
        }
        const parser: TexParser = this.parser;
        switch (key) {
            case "colon":
                this.literalColon = value === "literal";
                break;
            case "math-style":
                if (value === "literal") {
                    this.literalColon = true;
                }
                break;
            case "slash-delimiter":
                this.slashCodepoint = SLASH_DELIMITERS.get(value) as number;
                break;
            case "active-frac":
                parser.execute([parser.control("global"), parser.control(value === "small" ? "um@smallfractrue" : "um@smallfracfalse")]);
                break;
            default:
                break;
        }
        return true;
    }

    private unicodeSetup(range: TexFontRange | undefined): void {
        // um-code-main.dtx, \@@_remap_symbols and \@@_setup_delcodes at each \setmathfont: : becomes the ratio relation unless
        // colon=literal, and the slashes delimit with the slash-delimiter character; with a range, only for characters in it.
        const parser: TexParser = this.parser;
        if (!this.literalColon && this.inFontRange(range, RATIO, "rel")) {
            parser.state.define(parser.state.mathcodes, 0x3A, TexMacros.extendedMathcode(3, 0, RATIO), true);
        }
        if (this.inFontRange(range, this.slashCodepoint, undefined)) {
            parser.slashDelimiter(this.slashCodepoint);
        }
    }

    private inFontRange(range: TexFontRange | undefined, code: number, texClass: string | undefined): boolean {
        // um-code-fontopt.dtx, \@@_if_char_spec:nNT: a character is in the range by its slot or by its class.
        if (range === undefined) {
            return true;
        }
        if (texClass !== undefined && range.classes.includes(texClass)) {
            return true;
        }
        return range.slots.some(([from, to]: readonly [number, number]) => code >= from && code <= to);
    }

    private fontRange(tokens: ReadonlyArray<TexToken>): TexFontRange {
        // um-code-fontopt.dtx, \@@_mathalph_decl:nF: an item whose text, without \math and \sym, is a named range is a style, with
        // the alphabets after a slash and the style it is drawn in after ->; any other item goes to \@@_range_decl.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const math: string = macros.tokenText(parser.control("math"));
        const sym: string = macros.tokenText(parser.control("sym"));
        const slots: Array<readonly [number, number]> = [];
        const classes: Array<string> = [];
        const alphabets: Array<TexFontAlphabet> = [];
        for (const item of this.items(tokens)) {
            const arrow: number = this.arrow(item);
            const head: Array<TexToken> = arrow < 0 ? item : item.slice(0, arrow);
            const slash: number = this.topLevel(head, "/");
            const style: string = macros.listText(slash < 0 ? head : head.slice(0, slash)).split(math).join("").split(sym).join("").trim();
            if (INPUT_ALPHABETS.has(style)) {
                parser.problem(RANGE_NOT_BF_SF);
            } else if (NAMED_RANGES.has(style)) {
                // A delimited argument that is one brace group loses its braces before the list is split.
                const names: ReadonlyArray<string> = slash < 0 ? [] : this.items(this.item(head.slice(slash + 1))).map((entry: Array<TexToken>) => macros.listText(entry).trim());
                alphabets.push({ style, alphabets: names, remap: arrow < 0 ? style : macros.listText(item.slice(arrow + 2)).trim() });
            } else {
                this.rangeItem(item, slots, classes);
            }
        }
        return { slots, classes, alphabets };
    }

    private rangeItem(item: ReadonlyArray<TexToken>, slots: Array<readonly [number, number]>, classes: Array<string>): void {
        // um-code-fontopt.dtx, \@@_range_decl: a control sequence is a math class or a symbol of unicode-math-table.tex; anything
        // else is a slot, a slot and a dash, a dash and a slot, or two slots with a dash between them.
        const parser: TexParser = this.parser;
        const control: TexToken | undefined = this.controlToken(item);
        if (control !== undefined) {
            const texClass: string | undefined = RANGE_CLASSES.get(control.text);
            const symbol: TexSymbol | undefined = parser.symbols.entry(control.text);
            if (texClass !== undefined) {
                classes.push(texClass);
            } else if (symbol !== undefined) {
                slots.push([symbol.codepoint, symbol.codepoint]);
            } else {
                parser.problem("Command `" + parser.macros.listText([control]) + "` in math range is not recognised as a maths symbol. Check file "
                    + "\"unicode-math-table.tex\" for allowable commands.");
            }
            return;
        }
        const dash: number = this.topLevel(item, "-");
        if (dash < 0) {
            const slot: number = parser.integer(item);
            slots.push([slot, slot]);
            return;
        }
        const from: number = dash === 0 ? 0 : parser.integer(item.slice(0, dash));
        const to: number = dash === item.length - 1 ? LAST_SLOT : parser.integer(item.slice(dash + 1));
        slots.push([from, to]);
    }

    private items(tokens: ReadonlyArray<TexToken>): Array<Array<TexToken>> {
        // expl3's comma lists: an item ends at a comma outside braces, loses the spaces around it and one pair of braces around
        // the whole, and an empty item is dropped.
        const items: Array<Array<TexToken>> = [];
        let current: Array<TexToken> = [];
        let depth: number = 0;
        for (const token of [...tokens, this.other(",")]) {
            if (depth === 0 && token.category === TexTokenizer.OTHER && token.text === ",") {
                const item: Array<TexToken> = this.item(current);
                if (item.length > 0) {
                    items.push(item);
                }
                current = [];
                continue;
            }
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE) {
                depth--;
            }
            current.push(token);
        }
        return items;
    }

    private item(tokens: ReadonlyArray<TexToken>): Array<TexToken> {
        let start: number = 0;
        let end: number = tokens.length;
        while (start < end && tokens[start].category === TexTokenizer.SPACER) {
            start++;
        }
        while (end > start && tokens[end - 1].category === TexTokenizer.SPACER) {
            end--;
        }
        if (end - start >= 2 && tokens[start].category === TexTokenizer.LEFT_BRACE && this.closingBrace(tokens, start) === end - 1) {
            return tokens.slice(start + 1, end - 1);
        }
        return tokens.slice(start, end);
    }

    private closingBrace(tokens: ReadonlyArray<TexToken>, open: number): number {
        let depth: number = 0;
        for (let index: number = open; index < tokens.length; index++) {
            if (tokens[index].category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (tokens[index].category === TexTokenizer.RIGHT_BRACE && --depth === 0) {
                return index;
            }
        }
        return -1;
    }

    private topLevel(tokens: ReadonlyArray<TexToken>, text: string): number {
        let depth: number = 0;
        for (let index: number = 0; index < tokens.length; index++) {
            const token: TexToken = tokens[index];
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE) {
                depth--;
            } else if (depth === 0 && token.category === TexTokenizer.OTHER && token.text === text) {
                return index;
            }
        }
        return -1;
    }

    private arrow(tokens: ReadonlyArray<TexToken>): number {
        let depth: number = 0;
        for (let index: number = 0; index + 1 < tokens.length; index++) {
            const token: TexToken = tokens[index];
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE) {
                depth--;
            } else if (depth === 0 && token.category === TexTokenizer.OTHER && token.text === "-" && tokens[index + 1].category === TexTokenizer.OTHER
                && tokens[index + 1].text === ">") {
                return index;
            }
        }
        return -1;
    }

    private fontShape(name: string, target: TexTarget): void {
        // ltfntcmd.dtx: each declaration changes one axis of the text font; \em turns an italic or slanted shape upright and
        // any other italic.
        const parser: TexParser = this.parser;
        if (name === "nullfont") {
            // tex.web §553: \nullfont has no characters, so the text after it shows none until another font is selected.
            parser.state.define(parser.state.registers, "@null", 1, false);
            return;
        }
        if (target.math !== undefined) {
            parser.problem("Command \\" + name + " invalid in math mode");
            return;
        }
        parser.state.define(parser.state.registers, "@null", 0, false);
        const font: number = parser.state.integer("@font");
        if (name === "em") {
            this.fontShape((font & 6) !== 0 ? "upshape" : "itshape", target);
            return;
        }
        const [mask, bits]: readonly [number, number] = FONTS.get(name) as readonly [number, number];
        parser.state.define(parser.state.registers, "@font", (font & mask) | bits, false);
    }

    private oldFont(name: string, target: TexTarget): void {
        // ltfntcmd.dtx, \DeclareOldFontCommand: \rm, \bf and the others are \normalfont and a declaration in text and select a
        // family in math; \sl and \sc have no math family, \cal and \mit no text font.
        const parser: TexParser = this.parser;
        const [declaration, family]: readonly [string, number] = OLD_FONTS.get(name) as readonly [string, number];
        if (target.math !== undefined) {
            if (family < 0) {
                parser.problem("Command \\" + name + " invalid in math mode");
                return;
            }
            parser.state.define(parser.state.registers, "fam", family, false);
            return;
        }
        if (declaration === "") {
            return;
        }
        parser.state.define(parser.state.registers, "@font", 0, false);
        this.fontShape(declaration, target);
    }

    private fontSize(name: string, target: TexTarget): void {
        // size10.clo, size11.clo and size12.clo: the size of each size command; ltfssini.dtx, \@nomath: in math a size command
        // only warns.
        const parser: TexParser = this.parser;
        if (target.math !== undefined) {
            parser.problem("Command \\" + name + " invalid in math mode");
            return;
        }
        const table: ReadonlyArray<number> = SIZE_TABLES.get(parser.baseSize) ?? SIZE_TABLES.get(10) as ReadonlyArray<number>;
        parser.state.define(parser.state.registers, "@size", table[SIZES.indexOf(name)], false);
    }

    static scriptSizes(size: number): readonly [number, number] {
        // fontdef.dtx, \DeclareMathSizes: the script and scriptscript sizes of each text size; other sizes take 70% and 50%.
        return MATH_SIZES.get(size) ?? [Math.round(size * 70) / 100, Math.round(size * 50) / 100];
    }

    private alphabet(name: string, token: TexToken, target: TexTarget): void {
        // fontdef.dtx: a math alphabet is a group that selects its family; in text it is an error, and the argument stays text.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const argument: Array<TexToken> = macros.readArgument(name);
        if (target.math === undefined) {
            parser.problem(macros.tokenText(token) + " allowed only in math mode");
            macros.backList(argument);
            return;
        }
        const family: number = ALPHABETS.get(name) as number;
        macros.backList(this.group([parser.control("fam"), ...macros.stringTokens(String(family)), parser.control("relax"), ...argument]));
    }

    private big(name: string, token: TexToken, target: TexTarget): void {
        // amsmath.dtx, \bBigg@: a delimiter for a box of 1, 1.5, 2 or 2.5 times \big@size, which is 1.2 times height plus depth of
        // the "(" of the math font (0.75em and 0.25em in the Computer Modern fonts), in an \hbox, so that it also works in text;
        // with l, r or m it is an opening, closing or relation atom.
        const parser: TexParser = this.parser;
        const [factor, texClass]: readonly [number, TexClass] = BIG.get(name) as readonly [number, TexClass];
        if (target.math === undefined && texClass !== "ord") {
            parser.insertDollar(token);
            return;
        }
        if (parser.beginParagraph(token, target)) {
            return;
        }
        const delimiter: string | undefined = parser.scanDelimiter();
        const box: number = factor * 1.2 * (0.75 + 0.25);
        const nucleus: TexNucleus = { kind: "delimiter", size: box, inline: false };
        if (delimiter !== undefined) {
            nucleus.text = delimiter;
        }
        if (target.math !== undefined) {
            target.math.push({ kind: "atom", texClass, nucleus });
            return;
        }
        parser.appendNucleus(target, { kind: "list", list: [{ kind: "atom", texClass, nucleus }] });
    }

    private extensible(name: string, token: TexToken, target: TexTarget): void {
        // amsmath.dtx and mathtools.dtx, \ext@arrow: an arrow as wide as the wider label, the labels in script style above and
        // below it; the whole is a relation.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const list: TexList | undefined = target.math;
        if (list === undefined) {
            parser.insertDollar(token);
            return;
        }
        const codepoint: number = EXTENSIBLE.get(name) as number;
        const [aboveKerns, belowKerns]: readonly [string, string] = ARROW_KERNS.get(name) ?? ["0359", "0359"];
        // mathtools.dtx, \xLeftarrow and its relatives: a control space before or after each label, empty or not.
        const [spaceBefore, spaceAfter]: readonly [boolean, boolean] = ARROW_SPACES.get(name) ?? [false, false];
        const space: Array<TexToken> = [parser.control(" ")];
        const spaced: (label: Array<TexToken>) => Array<TexToken> = (label: Array<TexToken>): Array<TexToken> =>
            [...(spaceBefore ? space : []), ...label, ...(spaceAfter ? space : [])];
        const below: Array<TexToken> = spaced(macros.readOptional(name) ?? []);
        const above: Array<TexToken> = spaced(macros.readArgument(name));
        const operator: TexAtom = { kind: "atom", texClass: "op", limits: TexParser.LIMITS, nucleus: { kind: "delimiter", text: String.fromCodePoint(codepoint),
            size: 0, inline: true } };
        if (above.length > 0) {
            operator.superscript = this.arrowLabel(above, aboveKerns);
        }
        if (below.length > 0) {
            operator.subscript = this.arrowLabel(below, belowKerns);
        }
        list.push({ kind: "atom", texClass: "rel", nucleus: { kind: "list", list: [operator] } });
    }

    private arrowLabel(label: Array<TexToken>, kerns: string): TexList {
        // amsmath.dtx, \ext@arrow#1#2#3#4: the label, with \mkern#1mu before it and \mkern#2mu after it unless the digit is 0, is
        // centered over the arrow, which is as wide as the label with \mkern#3mu and \mkern#4mu around it.
        const parser: TexParser = this.parser;
        const kern: (digit: string, always: boolean) => Array<TexToken> = (digit: string, always: boolean): Array<TexToken> =>
            digit === "0" && !always ? [] : parser.tokenize("\\mkern" + digit + "mu");
        const body: TexList = parser.mathArgument([...kern(kerns.charAt(0), false), ...this.group(label), ...kern(kerns.charAt(1), false)]);
        const reference: TexList = parser.mathArgument([...kern(kerns.charAt(2), true), ...this.group(label), ...kern(kerns.charAt(3), true)]);
        return [{ kind: "atom", texClass: "ord", nucleus: { kind: "overlay", body, reference, align: "center" } }];
    }

    private wideArrow(name: string, token: TexToken, target: TexTarget): void {
        // amsmath.dtx: \overrightarrow and its relatives put an arrow as wide as the argument above or below it.
        const parser: TexParser = this.parser;
        const list: TexList | undefined = target.math;
        if (list === undefined) {
            parser.insertDollar(token);
            return;
        }
        const [codepoint, under]: readonly [number, boolean] = WIDE_ARROWS.get(name) as readonly [number, boolean];
        list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "accent", body: parser.mathArgument(parser.macros.readArgument(name)),
            mark: String.fromCodePoint(codepoint), stretchy: true, under } });
    }

    private textAccent(name: string, token: TexToken, target: TexTarget): void {
        // ltoutenc.dtx: an accent command puts its mark on the first character of the argument; on an empty argument the
        // accent stands alone.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        if (parser.beginParagraph(token, target)) {
            return;
        }
        const argument: Array<TexToken> = macros.readArgument(name);
        const code: number = TEXT_ACCENTS.get(name) as number;
        const mark: string = String.fromCodePoint(code);
        if (target.math !== undefined) {
            parser.problem("Command \\" + name + " invalid in math mode");
            target.math.push({ kind: "atom", texClass: "ord", nucleus: { kind: "accent", body: parser.mathArgument(argument), mark, stretchy: false,
                under: BOTTOM_ACCENTS.has(name) } });
            return;
        }
        if (argument.length === 0) {
            const spacing: number | undefined = SPACING_ACCENTS.get(code);
            if (spacing !== undefined) {
                macros.backInput(this.other(String.fromCodePoint(spacing)));
                return;
            }
            parser.setAccent(mark);
            macros.backInput(this.other("\u{A0}"));
            return;
        }
        parser.setAccent(mark);
        macros.backList(argument);
    }

    private box(name: string, token: TexToken, target: TexTarget): void {
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        if (!NOT_HORIZONTAL.has(name) && parser.beginParagraph(token, target)) {
            return;
        }
        switch (name) {
            case "text":
                this.text(target);
                return;
            case "mbox":
                parser.appendNucleus(target, { kind: "text", items: parser.textArgument(macros.readArgument(name), TexParser.HBOX) });
                return;
            case "makebox":
            case "framebox":
                this.makebox(name, target);
                return;
            case "fbox":
                parser.appendNucleus(target, { kind: "styled", style: this.frameStyle(undefined), text: parser.textArgument(macros.readArgument(name), TexParser.HBOX) });
                return;
            case "raisebox":
                this.raisebox(target);
                return;
            case "rule":
                this.rule(target);
                return;
            case "phantom":
            case "hphantom":
            case "vphantom":
            case "smash":
                this.phantom(name, target);
                return;
            case "llap":
            case "rlap":
            case "clap":
            case "mathllap":
            case "mathrlap":
            case "mathclap":
            case "lefteqn":
                this.lap(name, token, target);
                return;
            case "strut": {
                // ltboxes.dtx: \strutbox is 0.7\baselineskip high and 0.3\baselineskip deep, with no width.
                const skip: number = parser.rem(parser.state.glue("baselineskip").width);
                const rule: TexNode = { kind: "rule", width: 0, height: 0.7 * skip, depth: 0.3 * skip, visible: false };
                if (target.math !== undefined) {
                    target.math.push(rule);
                } else {
                    parser.appendNucleus(target, { kind: "list", list: [rule] });
                }
                return;
            }
            case "color":
                this.color(target);
                return;
            case "textcolor": {
                // color.dtx: \textcolor[model]{color}{text} is {\color[model]{color}text}.
                const model: Array<TexToken> | undefined = macros.readOptional(name);
                const color: Array<TexToken> = macros.readArgument(name);
                const text: Array<TexToken> = macros.readArgument(name);
                const optional: Array<TexToken> = model === undefined ? [] : [this.other("["), ...model, this.other("]")];
                macros.backList(this.group([parser.control("color"), ...optional, ...this.group(color), ...text]));
                return;
            }
            case "colorbox":
            case "fcolorbox":
                this.colorbox(name, target);
                return;
            case "definecolor": {
                // xcolor.dtx: \definecolor[type]{name}{model-list}{spec-list}; the first model of a list is the one used.
                macros.readOptional(name);
                const colorName: string = this.argumentText(name);
                const model: string = this.argumentText(name).split("/")[0].trim();
                const spec: string = this.argumentText(name).split("/")[0].trim();
                if (!parser.colors.define(colorName, model, spec)) {
                    parser.problem("Undefined color model `" + model + "'");
                }
                return;
            }
            case "colorlet": {
                // xcolor.dtx: \colorlet[type]{name}[model]{expression}.
                macros.readOptional(name);
                const colorName: string = this.argumentText(name);
                macros.readOptional(name);
                const expression: string = this.argumentText(name);
                if (!parser.colors.alias(colorName, expression)) {
                    parser.problem("Undefined color `" + expression + "'");
                }
                return;
            }
            case "rotatebox":
            case "reflectbox":
            case "scalebox":
            case "resizebox":
                this.graphicBox(name, target);
                return;
            default:
                this.cancel(name, target);
                return;
        }
    }

    private text(target: TexTarget): void {
        // amstext.dtx: \text is \mbox in text; in math it is text at the size of the style, which the script level gives.
        const parser: TexParser = this.parser;
        const items: TexHList = parser.textArgument(parser.macros.readArgument("text"), TexParser.HBOX);
        parser.appendNucleus(target, { kind: "text", items });
    }

    private frameStyle(color: string | undefined): string {
        // ltboxes.dtx: \fbox draws a frame of \fboxrule at \fboxsep from the text.
        const parser: TexParser = this.parser;
        return "border: " + parser.cssLength(parser.rem(parser.state.integer("fboxrule"))) + " solid" + (color === undefined ? "" : " " + color) + "; padding: "
            + parser.cssLength(parser.rem(parser.state.integer("fboxsep")));
    }

    private makebox(name: string, target: TexTarget): void {
        // ltboxes.dtx: \makebox[width][position]{text} sets the text flush left, flush right, centered or spread in a box of
        // that width; \framebox frames that box.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const width: Array<TexToken> | undefined = macros.readOptional(name);
        const position: Array<TexToken> | undefined = width === undefined ? undefined : macros.readOptional(name);
        const items: TexHList = parser.textArgument(macros.readArgument(name), TexParser.HBOX);
        const style: string | undefined = name === "framebox" ? this.frameStyle(undefined) : undefined;
        if (width === undefined) {
            parser.appendNucleus(target, style === undefined ? { kind: "text", items } : { kind: "styled", style, text: items });
            return;
        }
        const place: string = position === undefined ? "c" : parser.expandText(position).trim();
        const align: string = place === "l" ? "left" : (place === "r" ? "right" : (place === "s" ? "justify" : "center"));
        const cell: TexTable = this.singleCell(items, parser.rem(parser.dimension(width)), align);
        parser.appendNucleus(target, style === undefined ? cell : { kind: "styled", style, body: [{ kind: "atom", texClass: "ord", nucleus: cell }] });
    }

    private singleCell(items: TexHList, width: number, align: string): TexTable {
        return { kind: "table", rows: [{ cells: [{ text: items, span: 1, align, paddingStart: 0, paddingEnd: 0, width, style: -1 }], depth: 0, gap: 0 }],
            columns: 1, layout: "box", display: false, vertical: "baseline", pairs: 1 };
    }

    private raisebox(target: TexTarget): void {
        // ltboxes.dtx: \raisebox{distance}[height][depth]{text}.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const distance: readonly [number, number, number, number] = this.boxLength(macros.readArgument("raisebox"));
        const height: Array<TexToken> | undefined = macros.readOptional("raisebox");
        const depth: Array<TexToken> | undefined = height === undefined ? undefined : macros.readOptional("raisebox");
        const items: TexHList = parser.textArgument(macros.readArgument("raisebox"), TexParser.HBOX);
        // \raise moves the box and its height and depth with it, unless the optional arguments set them.
        const measured: TexMeasuredBox = { raise: [distance[1], distance[2], distance[3]] };
        const nucleus: TexNucleus = { kind: "padded", text: items, voffset: distance[0], phantom: false, measured };
        if (height !== undefined) {
            const length: readonly [number, number, number, number] = this.boxLength(height);
            nucleus.height = length[0];
            measured.height = [length[1], length[2], length[3]];
        }
        if (depth !== undefined) {
            const length: readonly [number, number, number, number] = this.boxLength(depth);
            nucleus.depth = length[0];
            measured.depth = [length[1], length[2], length[3]];
        }
        parser.appendNucleus(target, nucleus);
    }

    private boxLength(tokens: ReadonlyArray<TexToken>): readonly [number, number, number, number] {
        // ltboxes.dtx, \@begin@tempboxa: \height, \depth, \width and \totalheight are those of the box; a length is linear in them, so it
        // is scanned with all of them zero and with each at a probe value, which gives its constant and its multiple of each.
        const parser: TexParser = this.parser;
        const state: TexState = parser.state;
        const probe: number = 1000 * TexMacros.UNITY;
        const scan: (height: number, depth: number, width: number) => number = (height: number, depth: number, width: number): number => {
            state.enterGroup(TexState.SEMI_SIMPLE_GROUP);
            const values: ReadonlyArray<readonly [string, number]> = [["height", height], ["depth", depth], ["width", width], ["totalheight", height + depth]];
            for (const [name, value] of values) {
                state.define(state.meanings, name, { type: "register", kind: "dimen", key: "@box " + name }, false);
                state.define(state.registers, "@box " + name, value, false);
            }
            const value: number = parser.dimension(tokens);
            parser.leaveGroup();
            return value;
        };
        const base: number = scan(0, 0, 0);
        return [parser.rem(base), (scan(probe, 0, 0) - base) / probe, (scan(0, probe, 0) - base) / probe, (scan(0, 0, probe) - base) / probe];
    }

    private rule(target: TexTarget): void {
        // ltboxes.dtx: \rule[raise]{width}{height}.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const raise: Array<TexToken> | undefined = macros.readOptional("rule");
        const width: number = parser.rem(parser.dimension(macros.readArgument("rule")));
        const height: number = parser.rem(parser.dimension(macros.readArgument("rule")));
        const nucleus: TexNucleus = { kind: "padded", body: [{ kind: "rule", width, height, depth: 0, visible: true }], phantom: false };
        if (raise !== undefined) {
            nucleus.voffset = parser.rem(parser.dimension(raise));
        }
        parser.appendNucleus(target, nucleus);
    }

    private phantom(name: string, target: TexTarget): void {
        // ltmath.dtx and amsmath.dtx: \phantom keeps the size of its argument and nothing else, \hphantom only its width,
        // \vphantom only its height and depth; \smash, \smash[t] and \smash[b] take away both, the height, or the depth.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const side: Array<TexToken> | undefined = name === "smash" ? macros.readOptional(name) : undefined;
        const argument: Array<TexToken> = macros.readArgument(name);
        const nucleus: TexNucleus = { kind: "padded", phantom: name !== "smash" };
        if (target.math !== undefined) {
            nucleus.body = parser.mathArgument(argument);
        } else {
            nucleus.text = parser.textArgument(argument, TexParser.HBOX);
        }
        if (name === "vphantom") {
            nucleus.width = 0;
        } else if (name === "hphantom") {
            nucleus.height = 0;
            nucleus.depth = 0;
        } else if (name === "smash") {
            const which: string = side === undefined ? "" : parser.expandText(side).trim();
            if (which !== "b") {
                nucleus.height = 0;
            }
            if (which !== "t") {
                nucleus.depth = 0;
            }
        }
        parser.appendNucleus(target, nucleus);
    }

    private lap(name: string, token: TexToken, target: TexTarget): void {
        // plain.tex \llap and \rlap and mathtools.dtx \clap are boxes of no width with the text left of the point, right of it or centered;
        // mathtools' \mathllap and the others work only in math; ltmath.dtx \lefteqn is \rlap of a display-style formula.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        // mathtools.dtx: \mathllap[style]{math} sets the math in that style, or in the current one through \mathpalette.
        const style: Array<TexToken> | undefined = name.startsWith("math") ? macros.readOptional(name) : undefined;
        const argument: Array<TexToken> = macros.readArgument(name);
        if (name.startsWith("math") && target.math === undefined) {
            macros.backList([...(style === undefined ? [] : [this.other("["), ...style, this.other("]")]), ...this.group(argument)]);
            parser.insertDollar(token);
            return;
        }
        const base: string = name.startsWith("math") ? name.substring(4) : (name === "lefteqn" ? "rlap" : name);
        const nucleus: TexNucleus = { kind: "padded", width: 0, shift: base === "llap" ? -100 : (base === "clap" ? -50 : 0), phantom: false };
        if (name === "lefteqn") {
            nucleus.body = [{ kind: "style", style: 0 }, ...parser.mathArgument(argument)];
        } else if (name.startsWith("math")) {
            nucleus.body = parser.mathArgument(style === undefined ? argument : [...style, ...argument]);
        } else {
            nucleus.text = parser.textArgument(argument, TexParser.HBOX);
        }
        parser.appendNucleus(target, nucleus);
    }

    private colorValue(name: string): string | undefined {
        // color.dtx and xcolor.dtx: a color is a name or an expression, or a model in brackets and its values.
        return this.colorSpecification(this.parser.macros.readOptional(name), this.argumentText(name));
    }

    private colorSpecification(model: ReadonlyArray<TexToken> | undefined, value: string): string | undefined {
        const parser: TexParser = this.parser;
        if (model !== undefined) {
            const modelName: string = parser.expandText(model).trim();
            const fromModel: string | undefined = parser.colors.fromModel(modelName, value);
            if (fromModel === undefined) {
                parser.problem("Undefined color model `" + modelName + "'");
            }
            return fromModel;
        }
        const color: string | undefined = parser.colors.color(value);
        if (color === undefined) {
            parser.problem("Undefined color `" + value + "'");
        }
        return color;
    }

    private color(target: TexTarget): void {
        // color.dtx: \color sets the color for the rest of the group.
        const parser: TexParser = this.parser;
        const color: string | undefined = this.colorValue("color");
        if (color === undefined) {
            return;
        }
        parser.state.define(parser.state.registers, "@color", color, false);
        if (target.math !== undefined) {
            target.math.push({ kind: "color", color });
        }
    }

    private colorbox(name: string, target: TexTarget): void {
        // color.dtx: \colorbox{color}{text} is the text at \fboxsep from the edges of a box of that color; \fcolorbox{frame}
        // {background}{text} adds a frame of \fboxrule in the first color.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        let background: string | undefined;
        let style: string;
        if (name === "fcolorbox") {
            // xcolor.dtx, \color@fb@x: the model before the frame color is also the model of the background, unless the
            // background has a model of its own.
            const model: Array<TexToken> | undefined = macros.readOptional(name);
            const frame: string | undefined = this.colorSpecification(model, this.argumentText(name));
            const own: Array<TexToken> | undefined = macros.readOptional(name);
            background = this.colorSpecification(own ?? model, this.argumentText(name));
            style = this.frameStyle(frame);
        } else {
            background = this.colorValue(name);
            style = "padding: " + parser.cssLength(parser.rem(parser.state.integer("fboxsep")));
        }
        const items: TexHList = parser.textArgument(macros.readArgument(name), TexParser.HBOX);
        if (background !== undefined) {
            style += "; background-color: " + background;
        }
        parser.appendNucleus(target, { kind: "styled", style, text: items });
    }

    private keys(tokens: ReadonlyArray<TexToken> | undefined): Map<string, string> {
        // graphicx.dtx: a list of key=value pairs separated by commas; a key alone is true.
        const result: Map<string, string> = new Map<string, string>();
        for (const part of this.optionList(tokens)) {
            const equals: number = part.indexOf("=");
            const key: string = (equals < 0 ? part : part.substring(0, equals)).trim();
            if (key !== "") {
                result.set(key, equals < 0 ? "true" : this.unbraced(part.substring(equals + 1).trim()));
            }
        }
        return result;
    }

    private graphicBox(name: string, target: TexTarget): void {
        // graphicx.dtx: \rotatebox turns the box about its reference point unless origin, x and y say otherwise; in \resizebox ! keeps
        // the proportions and the star makes the height the total height.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const graphic: TexGraphicBox = { content: [], operation: name === "rotatebox" ? "rotate" : (name === "resizebox" ? "resize" : "scale"), angle: 0,
            origin: "lB", horizontal: 1, vertical: 1, totalHeight: false };
        if (name === "rotatebox") {
            const keys: Map<string, string> = this.keys(macros.readOptional(name));
            const origin: string | undefined = keys.get("origin");
            const x: string | undefined = keys.get("x");
            const y: string | undefined = keys.get("y");
            if (origin !== undefined) {
                graphic.origin = origin;
            }
            if (x !== undefined) {
                graphic.x = this.length(x);
            }
            if (y !== undefined) {
                graphic.y = this.length(y);
            }
            const angle: number = Number.parseFloat(this.argumentText(name));
            const units: number = Number.parseFloat(keys.get("units") ?? "360");
            graphic.angle = Number.isFinite(angle) && Number.isFinite(units) && units !== 0 ? angle * 360 / units : 0;
        } else if (name === "scalebox") {
            const horizontal: number = Number.parseFloat(this.argumentText(name));
            graphic.horizontal = Number.isFinite(horizontal) ? horizontal : 1;
            const vertical: Array<TexToken> | undefined = macros.readOptional(name);
            const verticalValue: number = vertical === undefined ? graphic.horizontal : Number.parseFloat(parser.expandText(vertical));
            graphic.vertical = Number.isFinite(verticalValue) ? verticalValue : graphic.horizontal;
        } else if (name === "reflectbox") {
            graphic.horizontal = -1;
        } else {
            graphic.totalHeight = macros.readStar();
            const width: string = this.argumentText(name);
            const height: string = this.argumentText(name);
            if (width !== "!") {
                graphic.width = this.length(width);
            }
            if (height !== "!") {
                graphic.height = this.length(height);
            }
        }
        graphic.content = parser.textArgument(macros.readArgument(name), TexParser.HBOX);
        parser.appendNucleus(target, this.addGraphic(graphic));
    }

    private addGraphic(graphic: TexGraphicBox): TexNucleus {
        this.parser.graphics.push(graphic);
        return { kind: "graphic", index: this.parser.graphics.length - 1 };
    }

    private cancel(name: string, target: TexTarget): void {
        // cancel.sty: a stroke through the argument, rising, falling or both; \cancelto{value}{x} is a rising arrow with the
        // value, in math, at its tip.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const value: Array<TexToken> | undefined = name === "cancelto" ? macros.readArgument(name) : undefined;
        const argument: Array<TexToken> = macros.readArgument(name);
        const body: TexList = target.math !== undefined ? parser.mathArgument(argument)
            : [{ kind: "atom", texClass: "ord", nucleus: { kind: "text", items: parser.textArgument(argument, TexParser.HBOX) } }];
        const notation: string = name === "cancel" ? "updiagonalstrike" : (name === "bcancel" ? "downdiagonalstrike"
            : (name === "xcancel" ? "updiagonalstrike downdiagonalstrike" : "updiagonalarrow"));
        const enclosure: TexEnclosure = { kind: "enclose", notation, body };
        // cancel.sty, \@can@slash and \canto@vector: \CancelColor comes before the stroke only, so the argument keeps its color.
        const stroke: string | undefined = this.cancelColor();
        if (stroke !== undefined) {
            enclosure.color = stroke;
        }
        if (value === undefined) {
            parser.appendNucleus(target, enclosure);
            return;
        }
        // cancel.sty: \cancelto sets the value in the style its option gives for each style of the formula.
        const label: TexList = parser.mathArgument(value);
        const variant: (style: number) => TexList = (style: number): TexList => [{ kind: "atom", texClass: "ord", nucleus: enclosure,
            superscript: [{ kind: "style", style }, ...label] }];
        const sizes: readonly [number, number, number, number] = this.cancelSizes;
        const choice: TexNode = { kind: "choice", lists: [variant(sizes[0]), variant(sizes[1]), variant(sizes[2]), variant(sizes[3])] };
        if (target.math !== undefined) {
            target.math.push(choice);
            return;
        }
        parser.appendNucleus(target, { kind: "list", list: [choice] });
    }

    private cancelColor(): string | undefined {
        // cancel.sty: \CancelColor is empty unless the document defines it, for example as \color{red}.
        const parser: TexParser = this.parser;
        if (this.isUndefined(parser.control("CancelColor"))) {
            return undefined;
        }
        const outer: string | undefined = parser.color();
        parser.state.enterGroup(TexState.SIMPLE_GROUP);
        parser.execute([parser.control("CancelColor")]);
        const color: string | undefined = parser.color();
        parser.leaveGroup();
        return color === outer ? undefined : color;
    }

    private mathCommand(name: string, token: TexToken, target: TexTarget): void {
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        switch (name) {
            case "boldmath":
            case "unboldmath":
                // ltfssini.dtx: \boldmath is \@nomath\boldmath\mathversion{bold} and \unboldmath \@nomath\unboldmath\mathversion{normal},
                // a warning in math and the change anyway.
                if (target.math !== undefined) {
                    parser.problem("Command \\" + name + " invalid in math mode");
                }
                this.mathVersion(name === "boldmath" ? "bold" : "normal", target);
                return;
            case "mathversion":
                this.mathVersion(this.argumentText(name), target);
                return;
            case "tag":
            case "notag":
            case "nonumber":
            case "label":
            case "MT@newlabel":
            case "MT@noeqref":
            case "ref":
                this.numbering(name, target);
                return;
            case "downbracefill":
            case "upbracefill":
                // plain.tex: a formula of its own of brace pieces and rule leaders, the ends of \upbracefill turned up as under
                // \underbrace and those of \downbracefill down as over \overbrace.
                if (!parser.beginParagraph(token, target)) {
                    parser.appendNucleus(target, { kind: "delimiter", text: name === "upbracefill" ? "\u{23DF}" : "\u{23DE}", size: 0, inline: true, fill: true });
                }
                return;
            case "MT@cramped": {
                // mathtools.dtx, \MT_cramped_internal:Nn: an \hbox of the math in the given style, cramped by an empty \radical whose
                // clearance is taken back from the height; as a box it works in text too.
                const style: Array<TexToken> = macros.readArgument(name);
                const body: Array<TexToken> = macros.readArgument(name);
                const nucleus: TexNucleus = { kind: "padded", phantom: false, cramped: true };
                if (target.math !== undefined) {
                    nucleus.body = parser.mathArgument([...style, ...this.group(body)]);
                } else {
                    const shift: TexToken = { category: TexTokenizer.MATH_SHIFT, text: "$" };
                    nucleus.text = parser.textArgument([shift, parser.control("m@th"), ...style, ...this.group(body), shift], TexParser.HBOX);
                }
                parser.appendNucleus(target, nucleus);
                return;
            }
            default:
                break;
        }
        const list: TexList | undefined = target.math;
        if (list === undefined) {
            if (name === "dots") {
                // amsmath.dtx: \dots in text is \textellipsis.
                macros.backInput(parser.control("textellipsis"));
                return;
            }
            parser.insertDollar(token);
            return;
        }
        switch (name) {
            case "boldsymbol":
            case "bm":
            case "bm@inversion":
            case "pmb": {
                // amsbsy.dtx: \boldsymbol sets its argument as a formula of its own in the bold math version, and \pmb overprints it in
                // the version in force; one math character keeps its class.
                let wanted: string = "bold";
                if (name === "bm@inversion") {
                    // bm.dtx, \bm@declare: only the bold and heavy versions have a table; without a heavy version \heavymath is \boldmath.
                    const requested: string = this.argumentText(name);
                    if (requested === "heavy" && parser.versions.has("heavy")) {
                        wanted = "heavy";
                    } else if (requested !== "bold" && requested !== "heavy") {
                        parser.problem("Missing number, treated as zero");
                    }
                }
                const argument: Array<TexToken> = macros.readArgument(name);
                const lone: TexToken | undefined = name === "bm" || name === "bm@inversion" ? this.controlToken(argument) : undefined;
                if (lone !== undefined && this.isBareMark(lone)) {
                    // bm.dtx: an accent or radical command without its argument makes only its mark bold, and takes the next field.
                    const marked: TexList = parser.mathArgument([lone, ...this.group(macros.readArgument(name))]);
                    for (const node of marked) {
                        if (node.kind === "atom" && (node.nucleus.kind === "accent" || node.nucleus.kind === "radical")) {
                            node.nucleus.version = wanted;
                        }
                    }
                    list.push(...marked);
                    return;
                }
                parser.state.enterGroup(TexState.SIMPLE_GROUP);
                parser.state.define(parser.state.registers, "@bold", 1, false);
                if (name !== "pmb") {
                    parser.state.define(parser.state.registers, "@version", wanted, false);
                }
                const [body, version]: readonly [TexList, string] = parser.versionedArgument(argument);
                parser.leaveGroup();
                if (name === "bm" || name === "bm@inversion") {
                    // bm.dtx, \bm@general: the emboldened tokens run in the formula itself, so each atom keeps its class and spacing.
                    for (const node of body) {
                        if (node.kind === "atom") {
                            node.version = version;
                        }
                    }
                    list.push(...body);
                    return;
                }
                const only: TexNode | undefined = body.length === 1 ? body[0] : undefined;
                const atom: TexAtom = only !== undefined && only.kind === "atom" ? only : { kind: "atom", texClass: "ord", nucleus: { kind: "list", list: body } };
                if (name !== "pmb") {
                    atom.version = version;
                }
                list.push(atom);
                return;
            }
            case "sqrtsign":
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "radical", body: parser.mathField() } });
                return;
            case "@root":
                this.root(list);
                return;
            case "overset":
            case "underset": {
                // amsmath.dtx: the base as an operator with the script as its limit, a relation or binary operation if the base is one.
                const script: TexList = parser.mathArgument(macros.readArgument(name));
                const base: TexList = parser.mathArgument(macros.readArgument(name));
                const only: TexNode | undefined = base.length === 1 ? base[0] : undefined;
                const texClass: TexClass = only !== undefined && only.kind === "atom" && (only.texClass === "rel" || only.texClass === "bin") ? only.texClass : "ord";
                const operator: TexAtom = { kind: "atom", texClass: "op", limits: TexParser.LIMITS, nucleus: { kind: "list", list: base } };
                if (name === "overset") {
                    operator.superscript = script;
                } else {
                    operator.subscript = script;
                }
                list.push({ kind: "atom", texClass, nucleus: { kind: "list", list: [operator] } });
                return;
            }
            case "not":
                this.not();
                return;
            case "um@sscript":
                this.scriptChain();
                return;
            case "um@prime":
                this.primeChain();
                return;
            case "dots":
            case "cdots":
            case "dotso":
            case "dotsc":
                this.dots(name);
                return;
            case "sideset": {
                // amsmath.dtx: \sideset{pre}{post}\op puts the scripts of the first argument before the operator and those of the
                // second after it, so that its limits stay above and below.
                const before: TexList = parser.mathArgument([...this.group([]), ...macros.readArgument(name)]);
                const after: TexList = parser.mathArgument([...this.group([]), ...macros.readArgument(name)]);
                const base: TexList = parser.mathField();
                list.push({ kind: "atom", texClass: "op", nucleus: { kind: "multiscripts", base, post: this.scripts(after), pre: this.scripts(before) } });
                return;
            }
            case "MT@prescript": {
                // mathtools.dtx, \MT_prescript_inner: \mathopen{\vphantom{arg}}^{\box\z@}\sb{\box\tw@}, the narrower script boxed flush
                // right to the width of the wider, which are prescripts.
                const superscript: TexList = parser.mathArgument(macros.readArgument(name));
                const subscript: TexList = parser.mathArgument(macros.readArgument(name));
                const base: TexList = parser.mathArgument(macros.readArgument(name));
                list.push({ kind: "atom", texClass: "open", nucleus: { kind: "multiscripts", base, post: [], pre: [[subscript, superscript]] } });
                return;
            }
            case "MT@smashop":
                this.smashOperator(list);
                return;
            case "MT@overlay": {
                const align: string = OVERLAY_ALIGNS.get(this.argumentText(name)) ?? "center";
                const reference: TexList = parser.mathArgument(macros.readArgument(name));
                const body: TexList = parser.mathArgument(macros.readArgument(name));
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "overlay", body, reference, align } });
                return;
            }
            case "MT@halfwidth":
                // mathtools.dtx, \MakeAboxedCommand: \settowidth of the empty box, kerned by half on each side of the alignment point.
                list.push({ kind: "halfkern", wider: parser.mathArgument(macros.readArgument(name)), narrower: [] });
                return;
            case "mathmakebox":
                this.mathMakebox(list);
                return;
            case "MT@depthof": {
                const body: TexList = parser.mathArgument(macros.readArgument(name));
                const reference: TexList = parser.mathArgument(macros.readArgument(name));
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "depthof", body, reference } });
                return;
            }
            case "MT@deeper": {
                // mathtools.dtx, \adjustlimits: \MH_if_dim:w \dp0>\dp2 chooses between two typesettings once the depths of the operators are known.
                const first: TexList = parser.mathArgument(macros.readArgument(name));
                const second: TexList = parser.mathArgument(macros.readArgument(name));
                const deeper: TexList = parser.mathArgument(macros.readArgument(name));
                const otherwise: TexList = parser.mathArgument(macros.readArgument(name));
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "deeper", first, second, deeper, otherwise } });
                return;
            }
            case "MT@xmathstrut":
                // mathtools.dtx, \xmathstrut@do: #2\xmathstrut@dim, a factor of a dimension, so a number that is not one is TeX's error.
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "strut", up: this.factor(name), down: this.factor(name) } });
                return;
            default:
                this.bracket(name, list);
                return;
        }
    }

    private root(list: TexList): void {
        // amsmath.dtx, \root: \futurelet looks for \uproot or \leftroot at the start of the index, then after one optional space for
        // the other one; each takes one argument, a number, and what follows is the index.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const tokens: Array<TexToken> = macros.readArgument("@root");
        const radical: TexRadical = { kind: "radical", body: [], index: [] };
        let position: number = 0;
        const seen: Set<string> = new Set<string>();
        for (;;) {
            const token: TexToken | undefined = tokens[position];
            const name: string | undefined = token === undefined || (token.category !== CONTROL && token.category !== TexTokenizer.ACTIVE) ? undefined
                : ["uproot", "leftroot"].find((item: string) => {
                    const meaning: TexMeaning | undefined = macros.meaning(parser.control(item));
                    return !seen.has(item) && meaning !== undefined && macros.meaning(token) === meaning;
                });
            if (name === undefined) {
                break;
            }
            seen.add(name);
            position++;
            const argument: Array<TexToken> = [];
            while (tokens[position] !== undefined && tokens[position].category === TexTokenizer.SPACER) {
                position++;
            }
            const first: TexToken | undefined = tokens[position];
            if (first !== undefined && first.category === TexTokenizer.LEFT_BRACE) {
                let depth: number = 0;
                for (; position < tokens.length; position++) {
                    const item: TexToken = tokens[position];
                    depth += item.category === TexTokenizer.LEFT_BRACE ? 1 : (item.category === TexTokenizer.RIGHT_BRACE ? -1 : 0);
                    if (depth === 0) {
                        break;
                    }
                    if (depth > 1 || item.category !== TexTokenizer.LEFT_BRACE) {
                        argument.push(item);
                    }
                }
                position++;
            } else if (first !== undefined) {
                argument.push(first);
                position++;
            }
            const value: number = parser.integer(argument);
            if (name === "uproot") {
                radical.up = value;
            } else {
                radical.left = value;
            }
            if (tokens[position] !== undefined && tokens[position].category === TexTokenizer.SPACER) {
                position++;
            }
        }
        radical.index = parser.mathArgument(tokens.slice(position));
        radical.body = parser.mathField();
        list.push({ kind: "atom", texClass: "ord", nucleus: radical });
    }

    private factor(name: string): number {
        // tex.web §448, scan_dimen: signs, then a decimal constant whose point may be a comma.
        const text: string = this.argumentText(name).replace(/\s+/g, "");
        const match: RegExpExecArray | null = /^([+-]*)(\d+[.,]?\d*|[.,]\d+)$/.exec(text);
        if (match === null) {
            this.parser.problem("Missing number, treated as zero");
            return 0;
        }
        const negative: boolean = (match[1].split("-").length - 1) % 2 === 1;
        return (negative ? -1 : 1) * Number.parseFloat(match[2].replace(",", "."));
    }

    private mathVersion(version: string, target: TexTarget): void {
        // ltfssbas.dtx, \mathversion: \@nomath first, then an error for a version that \DeclareMathVersion did not declare.
        const parser: TexParser = this.parser;
        if (target.math !== undefined) {
            parser.problem("Command \\mathversion invalid in math mode");
        }
        if (!parser.versions.has(version)) {
            parser.problem("Math version `" + version + "' is not defined");
            return;
        }
        parser.state.define(parser.state.registers, "@version", version, false);
        parser.state.define(parser.state.registers, "@bold", version === "bold" ? 1 : 0, false);
    }

    private scripts(list: TexList): ReadonlyArray<readonly [TexList | undefined, TexList | undefined]> {
        const result: Array<readonly [TexList | undefined, TexList | undefined]> = [];
        for (const node of list) {
            if (node.kind === "atom" && (node.subscript !== undefined || node.superscript !== undefined)) {
                result.push([node.subscript, node.superscript]);
            }
        }
        return result;
    }

    private smashOperator(list: TexList): void {
        // mathtools.dtx, \MT_smop_needed_args:NNNNN: the operator in display style with \limits, and its limits in cramped script
        // style centered on it in boxes of no width, so that only the operator takes room.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const position: string = this.argumentText("MT@smashop");
        const argument: Array<TexToken> = macros.readArgument("MT@smashop");
        if (!SMASH_POSITIONS.has(position)) {
            // mathtools.dtx, \smashoperator: an unknown position is an error, and the operator is dropped.
            parser.problem("Opt arg '" + position + "' for \\smashoperator is not supported.\nUse l, r or lr (default)");
            return;
        }
        const body: TexList = parser.mathArgument(argument);
        let index: number = body.length - 1;
        while (index >= 0 && body[index].kind !== "atom") {
            index--;
        }
        const last: TexNode | undefined = index >= 0 ? body[index] : undefined;
        if (last === undefined || last.kind !== "atom" || (last.subscript === undefined && last.superscript === undefined)) {
            list.push({ kind: "style", style: 0 }, ...body);
            return;
        }
        // \MT_smop_measure:NNNNN: half the width that the limits add to the operator, kept after it with l and before it with r.
        const full: TexAtom = { ...last, limits: TexParser.LIMITS };
        const bare: TexAtom = { ...last };
        delete bare.subscript;
        delete bare.superscript;
        const kern: TexNode = { kind: "halfkern", wider: [{ kind: "style", style: 0 }, ...body.slice(0, index), full, ...body.slice(index + 1)],
            narrower: [{ kind: "style", style: 0 }, ...body.slice(0, index), bare, ...body.slice(index + 1)] };
        const atom: TexAtom = { ...last, limits: TexParser.LIMITS };
        if (last.subscript !== undefined) {
            atom.subscript = this.clapped(last.subscript);
        }
        if (last.superscript !== undefined) {
            atom.superscript = this.clapped(last.superscript);
        }
        body[index] = atom;
        if (position === "r") {
            list.push(kern);
        }
        list.push({ kind: "style", style: 0 }, ...body);
        if (position === "l") {
            list.push(kern);
        }
    }

    private clapped(script: TexList): TexList {
        return [{ kind: "atom", texClass: "ord", nucleus: { kind: "padded", width: 0, shift: -50, phantom: false, cramped: true,
            body: [{ kind: "style", style: 2 }, ...script] } }];
    }

    private mathMakebox(list: TexList): void {
        // mathtools.dtx: \mathmakebox[width][position]{math} is \makebox of the math in the current style; calc.dtx: \widthof{text}
        // is the width of the text in an \hbox; ltboxes.dtx: s spreads the glue, so a box without stretch is flush left.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const width: Array<TexToken> | undefined = macros.readOptional("mathmakebox");
        const position: Array<TexToken> | undefined = width === undefined ? undefined : macros.readOptional("mathmakebox");
        const body: TexList = parser.mathArgument(macros.readArgument("mathmakebox"));
        if (width === undefined) {
            list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "list", list: body } });
            return;
        }
        const align: string = OVERLAY_ALIGNS.get(position === undefined ? "c" : parser.expandText(position).trim()) ?? "center";
        const significant: ReadonlyArray<TexToken> = width.filter((token: TexToken) => token.category !== TexTokenizer.SPACER);
        let reference: TexList;
        if (significant.length > 0 && significant[0].category === CONTROL && significant[0].text === "widthof") {
            const text: TexHList = parser.textArgument(this.item(significant.slice(1)), TexParser.HBOX);
            reference = [{ kind: "atom", texClass: "ord", nucleus: { kind: "padded", text, height: 0, depth: 0, phantom: true } }];
        } else {
            reference = [{ kind: "rule", width: parser.rem(parser.dimension(width)), height: 0, depth: 0, visible: false }];
        }
        list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "overlay", body, reference, align } });
    }

    private bracket(name: string, list: TexList): void {
        // mathtools.dtx, \MT_overbracket_II:w: an operator with \limits, an \ialign of x in display style and a bracket row as wide as x,
        // .2\fontdimen5\textfont2 apart with no interline glue; the line is as thick as \braceld is high, the ends .7\fontdimen5\textfont2 long.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const over: boolean = name === "overbracket";
        const thickness: Array<TexToken> | undefined = macros.readOptional(name);
        const height: Array<TexToken> | undefined = thickness === undefined ? undefined : macros.readOptional(name);
        const content: TexList = parser.mathArgument(macros.readArgument(name));
        const em: number = parser.size() / 10;
        const rule: number = thickness === undefined ? BRACE_RULE * em : parser.rem(parser.dimension(thickness));
        const reach: number = height === undefined ? 0.7 * SYMBOL_X_HEIGHT * em : parser.rem(parser.dimension(height));
        const kern: number = 0.2 * SYMBOL_X_HEIGHT * em;
        // The bracket row is the ends and the leaders between them across the column: a cell as long as the ends, ruled on three sides.
        const bracket: TexCell = this.bracketCell([{ kind: "rule", width: 0, height: over ? 0 : reach, depth: over ? reach : 0, visible: false }]);
        // um-code-compat.dtx: beside unicode-math there is no \braceld, and \l_MT_bracketheight_fdim is the .27ex that mathtools suggests.
        const border: string = (thickness === undefined && this.unicodeMath && this.mathtools ? "0.27ex" : parser.cssLength(rule)) + " solid";
        bracket.borderStart = border;
        bracket.borderEnd = border;
        if (over) {
            bracket.borderTop = border;
        } else {
            bracket.borderBottom = border;
        }
        const space: TexCell = this.bracketCell([{ kind: "rule", width: 0, height: kern, depth: 0, visible: false }]);
        const rows: Array<TexRow> = [{ cells: [bracket], depth: 0, gap: 0 }, { cells: [space], depth: 0, gap: 0 }, { cells: [this.bracketCell(content)], depth: 0, gap: 0 }];
        // A \vbox has the baseline of its last row and a \vtop that of its first, which is x in both.
        const table: TexTable = { kind: "table", rows: over ? rows : rows.reverse(), columns: 1, layout: name, display: false, vertical: over ? "bottom" : "top",
            strut: true, pairs: 1 };
        list.push({ kind: "atom", texClass: "op", limits: TexParser.LIMITS, nucleus: table });
    }

    private bracketCell(list: TexList): TexCell {
        return { list, span: 1, align: "center", paddingStart: 0, paddingEnd: 0, style: 0 };
    }

    private not(): void {
        // um-code-epilogue.dtx, \not: \not<name> if it exists, else \n<name>, else \notaccent before the argument, with {} for $.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const argument: Array<TexToken> = macros.readArgument("not");
        const name: string = this.negationName(argument);
        const negation: TexToken = parser.control("not" + name);
        const predefined: string | undefined = parser.symbols.negation(name);
        if (!this.isUndefined(negation)) {
            macros.backInput(negation);
        } else if (predefined !== undefined) {
            macros.backInput(parser.control(predefined));
        } else if (!this.isUndefined(parser.control("n" + name))) {
            macros.backInput(parser.control("n" + name));
        } else if (argument.length === 1 && argument[0].category === TexTokenizer.MATH_SHIFT) {
            macros.backList([parser.control("notaccent"), ...this.group([]), ...argument]);
        } else {
            macros.backList([parser.control("notaccent"), ...argument]);
        }
    }

    private scriptChain(): void {
        // um-code-sscript.dtx, \@@_scan_sscript: each next token that is a character of the same kind, with no space or brace before
        // it, joins the chain, which is then the argument of \sp or \sb.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const marker: TexToken = macros.getNext() as TexToken;
        const chain: Array<TexToken> = macros.readArgument("um@sscript");
        const scripts: ReadonlyMap<number, string> = TexPrelude.scripts(marker.category === TexTokenizer.SUPERSCRIPT);
        for (let next: TexToken | undefined = macros.getNext(); next !== undefined; next = macros.getNext()) {
            const character: boolean = next.category === TexTokenizer.LETTER || next.category === TexTokenizer.OTHER || next.category === TexTokenizer.ACTIVE;
            const replacement: string | undefined = character ? scripts.get(next.text.codePointAt(0) as number) : undefined;
            if (replacement === undefined) {
                macros.backInput(next);
                break;
            }
            chain.push(...parser.tokenize(replacement));
        }
        macros.backList([marker, ...this.group(chain)]);
    }

    private primeChain(): void {
        // um-code-primes.dtx, \@@_scanprime_collect:N: the prime characters right after add their count; two to four primes are
        // the multiple prime character, more are single primes with \mskip -\thinmuskip/2 between them.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const back: boolean = this.argumentText("um@prime") === "b";
        let count: number = parser.integer(macros.readArgument("um@prime"));
        const weights: ReadonlyMap<number, number> = TexPrelude.primes(back);
        for (let next: TexToken | undefined = macros.getNext(); next !== undefined; next = macros.getNext()) {
            const weight: number | undefined = next.category === TexTokenizer.OTHER ? weights.get(next.text.codePointAt(0) as number) : undefined;
            if (weight === undefined) {
                macros.backInput(next);
                break;
            }
            count += weight;
        }
        const characters: ReadonlyArray<number> = back ? BACKPRIME_CHARACTERS : PRIME_CHARACTERS;
        const single: string = "\\Umathchar\"0\"0\"" + characters[0].toString(16).toUpperCase() + "\\relax";
        let primes: string = single;
        if (count <= characters.length) {
            primes = "\\Umathchar\"0\"0\"" + characters[count - 1].toString(16).toUpperCase() + "\\relax";
        } else {
            for (let index: number = 1; index < count; index++) {
                primes += "\\mskip-1.5mu\\relax" + single;
            }
        }
        // \@@_superscript:n: a ^ right after the primes adds its argument to their superscript.
        const content: Array<TexToken> = parser.tokenize(primes);
        const after: TexToken | undefined = macros.getNext();
        if (after !== undefined && this.isSuperscript(after)) {
            content.push(...macros.readArgument("um@prime"));
        } else if (after !== undefined) {
            macros.backInput(after);
        }
        macros.backList([{ category: TexTokenizer.SUPERSCRIPT, text: "^" }, ...this.group(content)]);
    }

    private isSuperscript(token: TexToken): boolean {
        if (token.category === TexTokenizer.SUPERSCRIPT) {
            return true;
        }
        const meaning: TexMeaning | undefined = token.category === CONTROL || token.category === TexTokenizer.ACTIVE ? this.parser.macros.meaning(token) : undefined;
        return meaning !== undefined && meaning.type === "character" && meaning.category === TexTokenizer.SUPERSCRIPT;
    }

    private negationName(argument: ReadonlyArray<TexToken>): string {
        // um-code-epilogue.dtx: \cs_to_str:N drops the first character of the first token's string, which is the escape character
        // of a command and the character itself otherwise; an empty name falls back to \token_to_str:N. The rest is expanded.
        const parser: TexParser = this.parser;
        const first: TexToken | undefined = argument[0];
        if (first === undefined) {
            return "";
        }
        const rest: string = argument.length > 1 ? parser.expandText(argument.slice(1)) : "";
        const name: string = (first.category === CONTROL ? first.text : "") + rest;
        return name !== "" ? name : parser.macros.tokenText(first) + rest;
    }

    private negationCommand(name: string): void {
        // um-code-epilogue.dtx: \NewNegationCommand{token}{code} is \cs_new_protected:cpn of \not<name>, which reports a command
        // that exists, the predefined negations among them, and defines it anyway; \RenewNegationCommand is \cs_set_protected:cpn.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const global: boolean = macros.isGlobal(false);
        const negated: string = this.negationName(macros.readArgument(name));
        const body: Array<TexToken> = macros.readArgument(name);
        const command: TexToken = parser.control("not" + negated);
        const isNew: boolean = name === "NewNegationCommand";
        if (isNew && (!this.isUndefined(command) || parser.symbols.negation(negated) !== undefined)) {
            parser.problem("Control sequence " + macros.listText([command]) + " already defined.");
        }
        macros.defineToken(command, { type: "macro", delimiters: [[]], brace: false, body, long: true, outer: false, protected: true }, isNew || global);
    }

    private dots(name: string): void {
        // amsmath.dtx: \dots looks at the next token: \dotsc before a comma, \dotsb before a binary operation or a relation, \dotsi before an
        // integral, \dotso otherwise; a thin space follows before a closing delimiter or the end, and before punctuation but for \dotsc.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const next: TexToken | undefined = macros.getNext();
        if (next !== undefined) {
            macros.backInput(next);
        }
        const kind: string = name === "dots" ? this.dotsKind(next) : (name === "cdots" ? "b" : (name === "dotsc" ? "c" : "o"));
        if (kind === "i") {
            macros.backInput(parser.control("dotsi"));
            return;
        }
        const punctuation: boolean = next !== undefined && next.category !== CONTROL && (next.text === "," || next.text === ";" || next.text === ".");
        const space: boolean = this.closing(next) || (kind !== "c" && punctuation);
        const tokens: Array<TexToken> = [parser.control(kind === "b" ? "@cdots" : "mathellipsis")];
        if (space) {
            tokens.push(parser.control(","));
        }
        macros.backList(tokens);
    }

    private dotsKind(next: TexToken | undefined): string {
        if (next === undefined) {
            return "o";
        }
        if (next.category !== CONTROL && next.category !== TexTokenizer.ACTIVE) {
            if (next.text === ",") {
                return "c";
            }
            return BINARY_CHARACTERS.includes(next.text) ? "b" : "o";
        }
        if (next.text === "not") {
            return "b";
        }
        const meaning: TexMeaning | undefined = this.parser.macros.meaning(next);
        if (meaning === undefined) {
            return "o";
        }
        if (meaning.type === "symbol") {
            if (meaning.texClass === 1) {
                const codepoint: number = meaning.codepoint;
                return (codepoint >= 0x222B && codepoint <= 0x2233) || (codepoint >= 0x2A0B && codepoint <= 0x2A1C) ? "i" : "b";
            }
            return meaning.texClass === 2 || meaning.texClass === 3 ? "b" : "o";
        }
        if (meaning.type === "mathchardef") {
            const texClass: number = meaning.value >= 0x10000000 ? Math.floor((meaning.value - 0x10000000) / 0x2000000) & 7 : (meaning.value >> 12) & 7;
            return texClass === 2 || texClass === 3 ? "b" : "o";
        }
        if (meaning.type === "macro" && meaning.body.length > 0) {
            // amsmath.dtx, \mdots@@: a macro that starts with \not or \DOTSB gives \dotsb, with \DOTSI \dotsi, with \DOTSX \dotso.
            const first: TexToken = meaning.body[0];
            if (first.category === CONTROL && (first.text === "DOTSB" || first.text === "not" || first.text === "mathbin" || first.text === "mathrel")) {
                return "b";
            }
            if (first.category === CONTROL && first.text === "DOTSI") {
                return "i";
            }
        }
        if (meaning.type === "primitive" && (EXTENSIBLE.has(meaning.name) || meaning.name === "mathbin" || meaning.name === "mathrel")) {
            return "b";
        }
        return "o";
    }

    private closing(next: TexToken | undefined): boolean {
        if (next === undefined || next.category === TexTokenizer.MATH_SHIFT || next.category === TexTokenizer.RIGHT_BRACE) {
            return true;
        }
        if (next.category !== CONTROL) {
            return next.text === ")" || next.text === "]";
        }
        // amsmath.dtx, \extra@: a macro that starts with \DOTSX also gets the thin space.
        const meaning: TexMeaning | undefined = this.parser.macros.meaning(next);
        if (meaning !== undefined && meaning.type === "macro" && meaning.body.length > 0 && meaning.body[0].category === CONTROL
            && meaning.body[0].text === "DOTSX") {
            return true;
        }
        return RIGHT_DELIMITERS.has(next.text);
    }

    private numbering(name: string, target: TexTarget): void {
        // amsmath.dtx: \tag{text} and \tag*{text} replace the number of a line or a display, \notag and \nonumber take it away;
        // ltxref.dtx: \label keeps the current label, \ref gives it back, and bold ?? while it is not known.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        switch (name) {
            case "tag": {
                const star: boolean = macros.readStar();
                const argument: Array<TexToken> = macros.readArgument(name);
                if (parser.numbering === undefined) {
                    parser.problem("\\tag not allowed here");
                    return;
                }
                if (parser.numbering.tag !== undefined) {
                    parser.problem("Multiple \\tag");
                    return;
                }
                // amsmath.dtx, \make@df@tag@@ and \make@df@tag@@@: \tag* is \maketag@@@ of its text, \tag \tagform@ of it.
                parser.numbering.tag = parser.textArgument([parser.control(star ? "maketag@@@" : "tagform@"), ...this.group(argument)], TexParser.HBOX);
                parser.numbering.tagTokens = argument;
                return;
            }
            case "notag":
            case "nonumber":
                if (parser.numbering !== undefined) {
                    parser.numbering.suppressed = true;
                }
                return;
            case "MT@newlabel":
                // mathtools.dtx, \MT_extended_eqref:n and \noeqref: \MT@newlabel goes to the aux file and marks the label as referred
                // to in the next run.
                parser.referenced.add(this.argumentText(name));
                return;
            case "MT@noeqref": {
                const key: string = this.argumentText(name);
                if (!parser.labels.has(key) && !parser.known.has(key)) {
                    parser.problem("Reference `" + key + "' on page 1 undefined (\\noeqref)");
                }
                parser.referenced.add(key);
                return;
            }
            case "label": {
                const key: string = this.argumentText(name);
                if (parser.labels.has(key) || (parser.numbering?.labels.includes(key) ?? false)) {
                    parser.problem("Label `" + key + "' multiply defined");
                }
                if (parser.numbering !== undefined) {
                    parser.numbering.labels.push(key);
                } else {
                    parser.labels.set(key, parser.currentLabel());
                }
                return;
            }
            default: {
                const key: string = this.argumentText(name);
                const known: ReadonlyArray<TexToken> | undefined = parser.labels.get(key) ?? parser.known.get(key);
                if (known === undefined) {
                    parser.unresolved = true;
                    parser.problem("Reference `" + key + "' on page 1 undefined");
                    const marks: Array<TexToken> = this.group([parser.control("bfseries"), this.other("?"), this.other("?")]);
                    macros.backList(target.math === undefined ? marks : [parser.control("text"), ...marks]);
                    return;
                }
                macros.backList(known);
                return;
            }
        }
    }
}
