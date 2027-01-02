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

import type { TexGlue, TexMacro, TexMeaning, TexRegisterKind, TexToken, TexValue } from "./TexNodes.js";
import { TexState } from "./TexState.js";
import { TexTokenizer } from "./TexTokenizer.js";

interface TexLevel {
    tokens?: ReadonlyArray<TexToken>;
    location: number;
    file?: TexTokenizer;
}

interface TexCondition {
    limit: number;
    line: number;
    name: string;
}

interface TexInternal {
    level: number;
    value: number | TexGlue | ReadonlyArray<TexToken>;
}

const IF_CODE: number = 1;
const FI_CODE: number = 2;
const ELSE_CODE: number = 3;
const OR_CODE: number = 4;
const INT_LEVEL: number = 0;
const DIMEN_LEVEL: number = 1;
const GLUE_LEVEL: number = 2;
const MU_LEVEL: number = 3;
const TOKENS_LEVEL: number = 5;
const UNITY: number = 65536;
const MAX_DIMEN: number = 0x3FFFFFFF;
const INFINITY: number = 0x7FFFFFFF;
const EXPANSION_LIMIT: number = 100000;
const INPUT_LIMIT: number = 5000;
const ROMAN: string = "m2d5c2l5x2v5i";
const X_HEIGHT: number = 0.430554;
const CONDITIONALS: ReadonlySet<string> = new Set<string>(["if", "ifcat", "ifnum", "ifdim", "ifodd", "ifvmode", "ifhmode", "ifmmode", "ifinner", "ifvoid", "ifhbox",
    "ifvbox", "ifx", "ifeof", "iftrue", "iffalse", "ifcase", "ifdefined", "ifcsname", "iffontchar"]);
const EXPANDABLE: ReadonlySet<string> = new Set<string>([...CONDITIONALS, "fi", "else", "or", "unless", "expandafter", "noexpand", "csname", "string", "number",
    "romannumeral", "meaning", "the", "unexpanded", "detokenize", "jobname", "fontname", "eTeXrevision", "input", "endinput", "scantokens", "topmark", "firstmark",
    "botmark", "splitfirstmark", "splitbotmark", "topmarks", "firstmarks", "botmarks", "splitfirstmarks", "splitbotmarks"]);
const INTERNAL: ReadonlySet<string> = new Set<string>(["count", "dimen", "skip", "muskip", "toks", "catcode", "mathcode", "delcode", "lccode", "uccode", "sfcode",
    "Umathcode", "Umathcodenum", "Udelcode", "lastpenalty", "lastkern", "lastskip", "inputlineno", "badness", "wd", "ht", "dp", "fontdimen", "hyphenchar", "skewchar",
    "spacefactor", "prevdepth", "prevgraf", "deadcycles", "insertpenalties", "parshape", "numexpr", "dimexpr", "glueexpr", "muexpr", "eTeXversion", "lastnodetype",
    "currentgrouplevel", "currentgrouptype", "currentiflevel", "currentiftype", "currentifbranch", "fontcharwd", "fontcharht", "fontchardp", "fontcharic",
    "gluestretch", "glueshrink", "gluestretchorder", "glueshrinkorder", "mutoglue", "gluetomu", "textfont", "scriptfont", "scriptscriptfont", "font",
    "pagegoal", "pagetotal", "pagestretch", "pagefilstretch", "pagefillstretch", "pagefilllstretch", "pageshrink", "pagedepth", "interactionmode", "parshapelength",
    "parshapeindent", "parshapedimen"]);
const ASSIGNMENTS: ReadonlySet<string> = new Set<string>(["def", "gdef", "edef", "xdef", "let", "futurelet", "global", "long", "outer", "protected", "chardef",
    "mathchardef", "countdef", "dimendef", "skipdef", "muskipdef", "toksdef", "count", "dimen", "skip", "muskip", "toks", "advance", "multiply", "divide", "catcode",
    "mathcode", "delcode", "lccode", "uccode", "sfcode", "Umathcode", "Umathcodenum", "Udelcode", "Umathchardef", "Umathcharnumdef", "read", "readline", "setbox",
    "font", "textfont", "scriptfont", "scriptscriptfont", "fontdimen", "hyphenchar", "skewchar", "hyphenation", "patterns", "interactionmode", "parshape", "spacefactor",
    "prevdepth", "prevgraf", "deadcycles", "insertpenalties", "wd", "ht", "dp", "pagegoal", "pagetotal", "pagestretch", "pagefilstretch", "pagefillstretch",
    "pagefilllstretch", "pageshrink", "pagedepth"]);
const INTEGER_PARAMETERS: ReadonlyArray<readonly [string, number]> = [["pretolerance", 100], ["tolerance", 200], ["hbadness", 1000], ["vbadness", 1000],
    ["linepenalty", 10], ["hyphenpenalty", 50], ["exhyphenpenalty", 50], ["binoppenalty", 700], ["relpenalty", 500], ["clubpenalty", 150], ["widowpenalty", 150],
    ["displaywidowpenalty", 50], ["brokenpenalty", 100], ["predisplaypenalty", 10000], ["postdisplaypenalty", 0], ["interlinepenalty", 0], ["floatingpenalty", 0],
    ["outputpenalty", 0], ["doublehyphendemerits", 10000], ["finalhyphendemerits", 5000], ["adjdemerits", 10000], ["looseness", 0], ["pausing", 0],
    ["holdinginserts", 0], ["tracingonline", 0], ["tracingmacros", 0], ["tracingstats", 0], ["tracingparagraphs", 0], ["tracingpages", 0], ["tracingoutput", 0],
    ["tracinglostchars", 1], ["tracingcommands", 0], ["tracingrestores", 0], ["tracingassigns", 0], ["tracinggroups", 0], ["tracingifs", 0], ["tracingscantokens", 0],
    ["tracingnesting", 0], ["language", 0], ["uchyph", 1], ["lefthyphenmin", 2], ["righthyphenmin", 3], ["globaldefs", 0], ["defaulthyphenchar", 45],
    ["defaultskewchar", -1], ["escapechar", 92], ["endlinechar", 13], ["newlinechar", -1], ["maxdeadcycles", 25], ["hangafter", 1], ["fam", 0], ["mag", 1000],
    ["delimiterfactor", 901], ["showboxbreadth", 5], ["showboxdepth", 3], ["errorcontextlines", 5], ["lastlinefit", 0], ["savingvdiscards", 0],
    ["savinghyphcodes", 0], ["predisplaydirection", 0], ["TeXXeTstate", 0]];
const DIMEN_PARAMETERS: ReadonlyArray<readonly [string, number]> = [["parindent", 0], ["mathsurround", 0], ["lineskiplimit", 0], ["hsize", 0], ["vsize", 0],
    ["maxdepth", 0], ["splitmaxdepth", MAX_DIMEN], ["boxmaxdepth", MAX_DIMEN], ["hfuzz", 6554], ["vfuzz", 6554], ["delimitershortfall", 5 * UNITY],
    ["nulldelimiterspace", 78643], ["scriptspace", 32768], ["predisplaysize", 0], ["displaywidth", 0], ["displayindent", 0], ["overfullrule", 0],
    ["hangindent", 0], ["hoffset", 0], ["voffset", 0], ["emergencystretch", 0], ["textwidth", 0], ["linewidth", 0], ["columnwidth", 0], ["columnsep", 10 * UNITY],
    ["textheight", 0], ["arraycolsep", 5 * UNITY], ["tabcolsep", 6 * UNITY], ["arrayrulewidth", 26214], ["doublerulesep", 2 * UNITY], ["jot", 3 * UNITY],
    ["fboxsep", 3 * UNITY], ["fboxrule", 26214], ["mathindent", 0], ["multlinegap", 10 * UNITY], ["multlinetaggap", 10 * UNITY], ["unitlength", UNITY],
    ["paperwidth", 40258437], ["paperheight", 52099153], ["leftmargini", 0], ["labelsep", 5 * UNITY], ["marginparwidth", 0], ["footskip", 0], ["headheight", 0],
    ["headsep", 0], ["topmargin", 0], ["oddsidemargin", 0], ["evensidemargin", 0], ["minCDarrowwidth", 30 * UNITY]];
const GLUE_PARAMETERS: ReadonlyArray<readonly [string, TexGlue]> = [["lineskip", { width: UNITY, stretch: 0, stretchOrder: 0, shrink: 0, shrinkOrder: 0 }],
    ["baselineskip", { width: 12 * UNITY, stretch: 0, stretchOrder: 0, shrink: 0, shrinkOrder: 0 }],
    ["parskip", { width: 0, stretch: UNITY, stretchOrder: 0, shrink: 0, shrinkOrder: 0 }],
    ["abovedisplayskip", { width: 10 * UNITY, stretch: 2 * UNITY, stretchOrder: 0, shrink: 5 * UNITY, shrinkOrder: 0 }],
    ["belowdisplayskip", { width: 10 * UNITY, stretch: 2 * UNITY, stretchOrder: 0, shrink: 5 * UNITY, shrinkOrder: 0 }],
    ["abovedisplayshortskip", { width: 0, stretch: 3 * UNITY, stretchOrder: 0, shrink: 0, shrinkOrder: 0 }],
    ["belowdisplayshortskip", { width: 6 * UNITY, stretch: 3 * UNITY, stretchOrder: 0, shrink: 3 * UNITY, shrinkOrder: 0 }],
    ["leftskip", TexState.ZERO_GLUE], ["rightskip", TexState.ZERO_GLUE], ["topskip", { width: 10 * UNITY, stretch: 0, stretchOrder: 0, shrink: 0, shrinkOrder: 0 }],
    ["splittopskip", { width: 10 * UNITY, stretch: 0, stretchOrder: 0, shrink: 0, shrinkOrder: 0 }], ["tabskip", TexState.ZERO_GLUE],
    ["spaceskip", TexState.ZERO_GLUE], ["xspaceskip", TexState.ZERO_GLUE], ["parfillskip", { width: 0, stretch: UNITY, stretchOrder: 1, shrink: 0, shrinkOrder: 0 }]];
const MU_PARAMETERS: ReadonlyArray<readonly [string, TexGlue]> = [["thinmuskip", { width: 3 * UNITY, stretch: 0, stretchOrder: 0, shrink: 0, shrinkOrder: 0 }],
    ["medmuskip", { width: 4 * UNITY, stretch: 2 * UNITY, stretchOrder: 0, shrink: 4 * UNITY, shrinkOrder: 0 }],
    ["thickmuskip", { width: 5 * UNITY, stretch: 5 * UNITY, stretchOrder: 0, shrink: 0, shrinkOrder: 0 }]];
const TOKEN_PARAMETERS: ReadonlyArray<string> = ["output", "everypar", "everymath", "everydisplay", "everyhbox", "everyvbox", "everyjob", "everycr", "errhelp", "everyeof"];
const OTHER_PRIMITIVES: ReadonlyArray<string> = ["relax", "endcsname", "aftergroup", "afterassignment", "ignorespaces", "uppercase", "lowercase", "message",
    "errmessage", "show", "showthe", "showbox", "showlists", "showtokens", "showgroups", "showifs", "immediate", "write", "openout", "closeout", "special", "openin",
    "closein", "begingroup", "endgroup", "par", "hskip", "vskip", "hfil", "hfill", "hss", "hfilneg", "vfil", "vfill", "vss", "vfilneg", "kern", "mskip", "mkern",
    "penalty", "unskip", "unkern", "unpenalty", "char", "mathchar", "Umathchar", "Umathcharnum", "delimiter", "Udelimiter", "mathaccent", "Umathaccent", "radical",
    "Uradical", "left", "right", "middle", "over", "atop", "above", "overwithdelims", "atopwithdelims", "abovewithdelims", "displaystyle", "textstyle", "scriptstyle",
    "scriptscriptstyle", "mathord", "mathop", "mathbin", "mathrel", "mathopen", "mathclose", "mathpunct", "mathinner", "limits", "nolimits", "displaylimits", "vcenter",
    "underline", "overline", "mathchoice", "nonscript", "eqno", "leqno", "hbox", "vbox", "vtop", "box", "copy", "raise", "lower", "moveleft", "moveright", "noindent",
    "indent", "vrule", "hrule", "cr", "crcr", "noalign", "omit", "span", "halign", "valign", "end", "dump", "mark", "marks", "insert", "vadjust", "discretionary", "-",
    " ", "/", "accent", "unhbox", "unhcopy", "unvbox", "unvcopy", "lastbox", "vsplit", "leaders", "cleaders", "xleaders", "shipout", "batchmode", "nonstopmode",
    "scrollmode", "errorstopmode", "Ustartmath", "Ustopmath", "Ustartdisplaymath", "Ustopdisplaymath"];

export class TexMacros {

    static readonly RELAX: TexMeaning = { type: "primitive", name: "relax", code: 0 };
    static readonly END_MARK: TexToken = { category: TexTokenizer.END_MARK, text: "" };
    static readonly UNITY: number = UNITY;
    static readonly MAX_DIMEN: number = MAX_DIMEN;
    static readonly UNICODE_DELIMITER: number = 0x1000000;

    readonly state: TexState;
    readonly problems: Array<string>;
    mode: number = 1;
    inner: boolean = false;
    order: number = 0;
    private readonly input: Array<TexLevel> = [];
    private readonly conditions: Array<TexCondition> = [];
    private ifLimit: number = 0;
    private expansions: number = 0;
    private afterAssignment: TexToken | undefined;
    private readonly allocated: Map<string, number> = new Map<string, number>();
    private readonly quad: () => number;
    private arithmeticError: boolean = false;
    private overflow: boolean = false;
    private remainder: number = 0;
    private pending: Array<TexToken> = [];

    constructor(state: TexState, problems: Array<string>, quad: () => number) {
        this.state = state;
        this.problems = problems;
        this.quad = quad;
        for (const name of [...EXPANDABLE, ...ASSIGNMENTS, ...INTERNAL, ...OTHER_PRIMITIVES]) {
            this.state.define(this.state.meanings, name, { type: "primitive", name, code: 0 }, true);
        }
        this.parameters();
    }

    private parameters(): void {
        for (const [name, value] of INTEGER_PARAMETERS) {
            this.parameter(name, "int", value);
        }
        // tex.web §241: \time, \day, \month and \year are the time when the job starts.
        const now: Date = new Date();
        this.parameter("time", "int", now.getHours() * 60 + now.getMinutes());
        this.parameter("day", "int", now.getDate());
        this.parameter("month", "int", now.getMonth() + 1);
        this.parameter("year", "int", now.getFullYear());
        for (const [name, value] of DIMEN_PARAMETERS) {
            this.parameter(name, "dimen", value);
        }
        for (const [name, value] of GLUE_PARAMETERS) {
            this.parameter(name, "glue", value);
        }
        for (const [name, value] of MU_PARAMETERS) {
            this.parameter(name, "mu", value);
        }
        for (const name of TOKEN_PARAMETERS) {
            this.parameter(name, "toks", TexState.NO_TOKENS);
        }
    }

    private parameter(name: string, kind: TexRegisterKind, value: TexValue): void {
        this.state.define(this.state.meanings, name, { type: "register", kind, key: name }, true);
        this.state.define(this.state.registers, name, value, true);
    }

    problem(message: string): void {
        if (!this.problems.includes(message)) {
            this.problems.push(message);
        }
    }

    pushFile(source: string): void {
        const tokenizer: TexTokenizer = new TexTokenizer(source, (code: number) => this.state.catcode(code), () => this.state.integer("endlinechar"),
            () => this.problem("Text line contains an invalid character"));
        this.input.push({ location: 0, file: tokenizer });
    }

    get lineNumber(): number {
        for (let index: number = this.input.length - 1; index >= 0; index--) {
            const file: TexTokenizer | undefined = this.input[index].file;
            if (file !== undefined) {
                return file.lineNumber;
            }
        }
        return 0;
    }

    getNext(): TexToken | undefined {
        for (;;) {
            const level: TexLevel | undefined = this.input[this.input.length - 1];
            if (level === undefined) {
                return undefined;
            }
            if (level.tokens !== undefined) {
                if (level.location < level.tokens.length) {
                    return level.tokens[level.location++];
                }
                this.input.pop();
                continue;
            }
            const token: TexToken | undefined = (level.file as TexTokenizer).next();
            if (token !== undefined) {
                return token;
            }
            this.input.pop();
            if (this.input.length === 0) {
                return undefined;
            }
            this.backList(this.state.tokens("everyeof"));
        }
    }

    needNext(name: string): TexToken {
        const token: TexToken | undefined = this.getNext();
        if (token === undefined) {
            throw new Error("File ended while scanning use of \\" + name);
        }
        return token;
    }

    backInput(token: TexToken): void {
        // tex.web §325: finished token lists are removed first, which keeps the input stack small.
        this.conserve();
        this.input.push({ tokens: [token], location: 0 });
        this.checkDepth();
    }

    backList(tokens: ReadonlyArray<TexToken>): void {
        if (tokens.length === 0) {
            return;
        }
        this.conserve();
        this.input.push({ tokens, location: 0 });
        this.checkDepth();
    }

    private conserve(): void {
        for (;;) {
            const level: TexLevel | undefined = this.input[this.input.length - 1];
            if (level === undefined || level.tokens === undefined || level.location < level.tokens.length) {
                return;
            }
            this.input.pop();
        }
    }

    private checkDepth(): void {
        if (this.input.length > INPUT_LIMIT) {
            throw new Error("TeX capacity exceeded, sorry [input stack size=" + INPUT_LIMIT + "]");
        }
    }

    meaning(token: TexToken): TexMeaning | undefined {
        if (token.noexpand === true) {
            return TexMacros.RELAX;
        }
        return this.state.meaning(token);
    }

    isExpandable(token: TexToken): boolean {
        if (token.noexpand === true || (token.category !== TexTokenizer.CONTROL && token.category !== TexTokenizer.ACTIVE)) {
            return false;
        }
        const meaning: TexMeaning | undefined = this.state.meaning(token);
        return meaning === undefined || meaning.type === "macro" || (meaning.type === "primitive" && EXPANDABLE.has(meaning.name));
    }

    isDefined(token: TexToken): boolean {
        return this.state.meaning(token) !== undefined;
    }

    primitiveName(token: TexToken): string | undefined {
        if (token.category !== TexTokenizer.CONTROL && token.category !== TexTokenizer.ACTIVE) {
            return undefined;
        }
        const meaning: TexMeaning | undefined = this.meaning(token);
        return meaning !== undefined && meaning.type === "primitive" ? meaning.name : undefined;
    }

    getXToken(keepUndefined: boolean = false): TexToken | undefined {
        // tex.web §380: expand until the token is not a macro or an expandable primitive.
        for (;;) {
            const token: TexToken | undefined = this.getNext();
            if (token === undefined) {
                return undefined;
            }
            if ((token.category !== TexTokenizer.CONTROL && token.category !== TexTokenizer.ACTIVE) || token.noexpand === true) {
                return token;
            }
            const meaning: TexMeaning | undefined = this.state.meaning(token);
            if (meaning === undefined) {
                if (keepUndefined) {
                    return token;
                }
                this.problem("Undefined control sequence " + this.tokenText(token));
                continue;
            }
            if (meaning.type === "macro") {
                this.macroCall(token, meaning);
            } else if (meaning.type === "primitive" && EXPANDABLE.has(meaning.name)) {
                this.expand(meaning.name);
            } else {
                return token;
            }
        }
    }

    needXToken(name: string): TexToken {
        const token: TexToken | undefined = this.getXToken();
        if (token === undefined) {
            throw new Error("File ended while scanning use of \\" + name);
        }
        return token;
    }

    nonBlank(): TexToken | undefined {
        for (;;) {
            const token: TexToken | undefined = this.getXToken();
            if (token === undefined || token.category !== TexTokenizer.SPACER) {
                return token;
            }
        }
    }

    nonBlankNonRelax(): TexToken | undefined {
        // tex.web §404: spaces and \relax are skipped.
        for (;;) {
            const token: TexToken | undefined = this.getXToken();
            if (token === undefined) {
                return undefined;
            }
            if (token.category !== TexTokenizer.SPACER && this.primitiveName(token) !== "relax") {
                return token;
            }
        }
    }

    private expand(name: string): void {
        switch (name) {
            case "expandafter": {
                const first: TexToken = this.needNext("expandafter");
                const second: TexToken = this.needNext("expandafter");
                if (this.isExpandable(second)) {
                    this.expandToken(second);
                } else {
                    this.backInput(second);
                }
                this.backInput(first);
                return;
            }
            case "noexpand": {
                // tex.web §367: the next token is not expanded; it means \relax if it would have been.
                const next: TexToken = this.needNext("noexpand");
                this.backInput(this.isExpandable(next) ? { category: next.category, text: next.text, noexpand: true } : next);
                return;
            }
            case "csname": {
                const text: string = this.csnameText();
                const control: TexToken = { category: TexTokenizer.CONTROL, text };
                // tex.web §372: an undefined name becomes \relax, at the current level.
                if (!this.isDefined(control)) {
                    this.state.define(this.state.meanings, text, TexMacros.RELAX, false);
                }
                this.backInput(control);
                return;
            }
            case "string":
                this.backList(this.stringTokens(this.tokenText(this.needNext("string"))));
                return;
            case "number":
                this.backList(this.stringTokens(String(this.scanInt())));
                return;
            case "romannumeral":
                this.backList(this.stringTokens(this.roman(this.scanInt())));
                return;
            case "meaning":
                this.backList(this.stringTokens(this.meaningText(this.needNext("meaning"))));
                return;
            case "the":
                this.backList(this.theTokens());
                return;
            case "unexpanded":
                this.backList(this.scanGeneralText());
                return;
            case "detokenize":
                this.backList(this.stringTokens(this.listText(this.scanGeneralText())));
                return;
            case "jobname":
                this.backList(this.stringTokens("texput"));
                return;
            case "fontname":
                this.scanFontIdentifier();
                this.backList(this.stringTokens("cmr10"));
                return;
            case "eTeXrevision":
                this.backList(this.stringTokens(".6"));
                return;
            case "input":
                this.problem("I can't find file `" + this.scanFileName() + "'");
                return;
            case "endinput":
                for (let index: number = this.input.length - 1; index >= 0; index--) {
                    const file: TexTokenizer | undefined = this.input[index].file;
                    if (file !== undefined) {
                        file.endInput();
                        break;
                    }
                }
                return;
            case "scantokens": {
                // e-TeX: the text is read again as a file of its own, \newlinechar ending its lines.
                const text: string = this.listText(this.scanGeneralText());
                const newline: number = this.state.integer("newlinechar");
                this.pushFile(newline >= 0 && newline <= 0x10FFFF ? text.split(String.fromCodePoint(newline)).join("\n") : text);
                return;
            }
            case "fi":
            case "else":
            case "or":
                this.fiOrElse(name);
                return;
            case "unless": {
                const next: TexToken = this.needNext("unless");
                const nextName: string | undefined = this.primitiveName(next);
                if (nextName !== undefined && CONDITIONALS.has(nextName) && nextName !== "ifcase") {
                    this.conditional(nextName, true);
                } else {
                    this.problem("You can't use `\\unless' before `" + this.tokenText(next) + "'");
                    this.backInput(next);
                }
                return;
            }
            default:
                if (CONDITIONALS.has(name)) {
                    this.conditional(name, false);
                }
                return;
        }
    }

    expandToken(token: TexToken): void {
        const meaning: TexMeaning | undefined = this.state.meaning(token);
        if (meaning === undefined) {
            this.problem("Undefined control sequence " + this.tokenText(token));
        } else if (meaning.type === "macro") {
            this.macroCall(token, meaning);
        } else if (meaning.type === "primitive") {
            this.expand(meaning.name);
        }
    }

    private csnameText(): string {
        let text: string = "";
        for (;;) {
            const token: TexToken = this.needXToken("csname");
            if (token.category === TexTokenizer.CONTROL || token.category === TexTokenizer.ACTIVE) {
                if (this.primitiveName(token) !== "endcsname") {
                    this.problem("Missing \\endcsname inserted");
                    this.backInput(token);
                }
                return text;
            }
            text += token.text;
        }
    }

    macroCall(token: TexToken, macro: TexMacro): void {
        // tex.web §389: the arguments are scanned as the parameter text says, then the body replaces the macro.
        if (++this.expansions > EXPANSION_LIMIT) {
            throw new Error("TeX capacity exceeded, sorry [expansion limit=" + EXPANSION_LIMIT + "]");
        }
        const name: string = token.text;
        const parameters: number = macro.delimiters.length - 1;
        const values: Array<ReadonlyArray<TexToken>> = [];
        let first: number = 1;
        if (macro.optional !== undefined) {
            // LaTeX's \@testopt and \@ifnextchar: an optional first argument in brackets, the spaces before it skipped.
            const bracketed: Array<TexToken> | undefined = this.readOptional(name);
            values.push(bracketed ?? macro.optional);
            first = 2;
        }
        for (const delimiter of this.delimiter(macro, 0)) {
            const next: TexToken = this.needNext(name);
            if (!this.same(next, delimiter)) {
                this.problem("Use of \\" + name + " doesn't match its definition");
                return;
            }
        }
        for (let index: number = first; index <= parameters; index++) {
            const delimiter: ReadonlyArray<TexToken> = this.delimiter(macro, index);
            const value: ReadonlyArray<TexToken> | undefined = delimiter.length === 0 ? this.undelimited(name, macro.long)
                : this.delimited(name, delimiter, macro.long);
            if (value === undefined) {
                return;
            }
            values.push(value);
        }
        this.conserve();
        this.input.push({ tokens: values.length === 0 ? macro.body : this.substitute(macro.body, values), location: 0 });
        this.checkDepth();
    }

    private delimiter(macro: TexMacro, index: number): ReadonlyArray<TexToken> {
        if (!macro.brace || index !== macro.delimiters.length - 1) {
            return macro.delimiters[index];
        }
        // tex.web §476: the left brace of #{ is the last token of the parameter text, matched like any other.
        return [...macro.delimiters[index], { category: TexTokenizer.LEFT_BRACE, text: "{" }];
    }

    private substitute(body: ReadonlyArray<TexToken>, values: ReadonlyArray<ReadonlyArray<TexToken>>): Array<TexToken> {
        const result: Array<TexToken> = [];
        for (const token of body) {
            if (token.category === TexTokenizer.OUT_PARAMETER) {
                const value: ReadonlyArray<TexToken> | undefined = values[token.text.charCodeAt(0) - 0x31];
                if (value !== undefined) {
                    for (const item of value) {
                        result.push(item);
                    }
                }
            } else {
                result.push(token);
            }
        }
        return result;
    }

    private bracketed(name: string): Array<TexToken> {
        const result: Array<TexToken> = [];
        let depth: number = 0;
        for (;;) {
            const token: TexToken = this.needNext(name);
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE) {
                depth--;
            } else if (depth === 0 && token.category === TexTokenizer.OTHER && token.text === "]") {
                return this.stripped(result);
            }
            result.push(token);
        }
    }

    private stripped(tokens: Array<TexToken>): Array<TexToken> {
        // tex.web §400: an argument that is one group loses its outer braces.
        if (tokens.length >= 2 && tokens[0].category === TexTokenizer.LEFT_BRACE && tokens[tokens.length - 1].category === TexTokenizer.RIGHT_BRACE) {
            let depth: number = 0;
            for (let index: number = 0; index < tokens.length; index++) {
                const category: number = tokens[index].category;
                depth += category === TexTokenizer.LEFT_BRACE ? 1 : (category === TexTokenizer.RIGHT_BRACE ? -1 : 0);
                if (depth === 0) {
                    return index === tokens.length - 1 ? tokens.slice(1, -1) : tokens;
                }
            }
        }
        return tokens;
    }

    private isPar(token: TexToken): boolean {
        // tex.web §392: the test is for the token \par itself, whatever its meaning.
        return token.category === TexTokenizer.CONTROL && token.text === "par";
    }

    private undelimited(name: string, long: boolean): ReadonlyArray<TexToken> | undefined {
        let token: TexToken = this.needNext(name);
        while (token.category === TexTokenizer.SPACER) {
            token = this.needNext(name);
        }
        if (!long && this.isPar(token)) {
            this.problem("Paragraph ended before \\" + name + " was complete");
            this.backInput(token);
            return undefined;
        }
        if (token.category === TexTokenizer.RIGHT_BRACE) {
            // tex.web §395 and §396: the \par inserted before the brace is a runaway, which ends the call and stays in the input.
            this.extraBrace(name, token);
            this.problem("Paragraph ended before \\" + name + " was complete");
            return undefined;
        }
        if (token.category !== TexTokenizer.LEFT_BRACE) {
            return [token];
        }
        return this.group(name, long);
    }

    private extraBrace(name: string, token: TexToken): void {
        this.backInput(token);
        this.problem("Argument of \\" + name + " has an extra }");
        this.backInput({ category: TexTokenizer.CONTROL, text: "par" });
    }

    private group(name: string, long: boolean): Array<TexToken> | undefined {
        const result: Array<TexToken> = [];
        let depth: number = 1;
        for (;;) {
            const token: TexToken = this.needNext(name);
            if (!long && this.isPar(token)) {
                this.problem("Paragraph ended before \\" + name + " was complete");
                this.backInput(token);
                return undefined;
            }
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE && --depth === 0) {
                return result;
            }
            result.push(token);
        }
    }

    private delimited(name: string, delimiter: ReadonlyArray<TexToken>, long: boolean): ReadonlyArray<TexToken> | undefined {
        // tex.web §392: a token that continues the delimiter is matched before any other test, so a delimiter may hold \par or
        // the left brace of #{.
        const result: Array<TexToken> = [];
        let matched: number = 0;
        let paragraphs: boolean = long;
        for (;;) {
            const token: TexToken = this.needNext(name);
            if (this.same(token, delimiter[matched])) {
                if (++matched === delimiter.length) {
                    return this.stripped(result);
                }
                continue;
            }
            if (matched > 0) {
                matched = this.rematch(result, delimiter, matched, token);
                if (matched > 0) {
                    continue;
                }
            }
            if (!paragraphs && this.isPar(token)) {
                this.problem("Paragraph ended before \\" + name + " was complete");
                this.backInput(token);
                return undefined;
            }
            if (token.category === TexTokenizer.RIGHT_BRACE) {
                // tex.web §395: the inserted \par is read next, and ends the call unless it continues the delimiter.
                this.extraBrace(name, token);
                paragraphs = false;
                continue;
            }
            if (token.category !== TexTokenizer.LEFT_BRACE) {
                result.push(token);
                continue;
            }
            const inner: Array<TexToken> | undefined = this.group(name, paragraphs);
            if (inner === undefined) {
                return undefined;
            }
            result.push(token);
            for (const item of inner) {
                result.push(item);
            }
            result.push({ category: TexTokenizer.RIGHT_BRACE, text: "}" });
        }
    }

    private rematch(result: Array<TexToken>, delimiter: ReadonlyArray<TexToken>, matched: number, token: TexToken): number {
        // tex.web §397: the matched tokens join the argument one by one until the rest of them, with the new token, begins the
        // delimiter again.
        for (let shift: number = 1; shift <= matched; shift++) {
            result.push(delimiter[shift - 1]);
            let fits: boolean = this.same(token, delimiter[matched - shift]);
            for (let index: number = 0; fits && index < matched - shift; index++) {
                fits = this.same(delimiter[shift + index], delimiter[index]);
            }
            if (fits) {
                return matched - shift + 1;
            }
        }
        return 0;
    }

    same(first: TexToken, second: TexToken): boolean {
        return first.category === second.category && first.text === second.text;
    }

    private conditional(name: string, negated: boolean): void {
        // tex.web §498: the condition is pushed, evaluated, and the text of the false branch skipped.
        const saved: number = this.conditions.length;
        this.conditions.push({ limit: this.ifLimit, line: this.lineNumber, name });
        this.ifLimit = IF_CODE;
        let result: boolean = false;
        switch (name) {
            case "if":
            case "ifcat": {
                const first: readonly [number, string] = this.comparable();
                const second: readonly [number, string] = this.comparable();
                result = name === "if" ? first[1] === second[1] : first[0] === second[0];
                break;
            }
            case "ifnum":
            case "ifdim": {
                const left: number = name === "ifnum" ? this.scanInt() : this.scanDimen(false, false);
                const relation: TexToken | undefined = this.nonBlank();
                if (relation === undefined || !this.isRelation(relation)) {
                    this.problem("Missing = inserted for \\" + name);
                    if (relation !== undefined) {
                        this.backInput(relation);
                    }
                    result = left === (name === "ifnum" ? this.scanInt() : this.scanDimen(false, false));
                } else {
                    const right: number = name === "ifnum" ? this.scanInt() : this.scanDimen(false, false);
                    result = relation.text === "<" ? left < right : (relation.text === "=" ? left === right : left > right);
                }
                break;
            }
            case "ifodd":
                result = Math.abs(this.scanInt()) % 2 === 1;
                break;
            case "ifvmode":
                result = this.mode === 1;
                break;
            case "ifhmode":
                result = this.mode === 2;
                break;
            case "ifmmode":
                result = this.mode === 3;
                break;
            case "ifinner":
                result = this.inner;
                break;
            case "ifvoid":
            case "ifhbox":
            case "ifvbox":
                this.scanRegisterIndex();
                result = name === "ifvoid";
                break;
            case "ifx":
                result = this.sameMeaning(this.needNext("ifx"), this.needNext("ifx"));
                break;
            case "ifeof":
                this.scanInt();
                result = true;
                break;
            case "iftrue":
                result = true;
                break;
            case "ifdefined": {
                const next: TexToken = this.needNext("ifdefined");
                result = (next.category !== TexTokenizer.CONTROL && next.category !== TexTokenizer.ACTIVE) || this.isDefined(next);
                break;
            }
            case "ifcsname":
                result = this.isDefined({ category: TexTokenizer.CONTROL, text: this.csnameText() });
                break;
            case "iffontchar":
                this.scanFontIdentifier();
                this.scanCharCode();
                result = true;
                break;
            case "ifcase": {
                // tex.web §509: the case is selected by skipping as many \or as the number.
                let count: number = this.scanInt();
                while (count !== 0) {
                    const code: number = this.passText();
                    if (this.conditions.length === saved + 1) {
                        if (code === OR_CODE) {
                            count--;
                        } else {
                            this.endCondition(code, saved);
                            return;
                        }
                    } else if (code === FI_CODE) {
                        this.popCondition();
                    }
                }
                this.changeLimit(OR_CODE, saved);
                return;
            }
            default:
                break;
        }
        if (negated) {
            result = !result;
        }
        if (result) {
            this.changeLimit(ELSE_CODE, saved);
            return;
        }
        for (;;) {
            const code: number = this.passText();
            if (this.conditions.length === saved + 1) {
                if (code !== OR_CODE) {
                    this.endCondition(code, saved);
                    return;
                }
                this.problem("Extra \\or");
            } else if (code === FI_CODE) {
                this.popCondition();
            }
        }
    }

    private endCondition(code: number, saved: number): void {
        if (code === FI_CODE) {
            this.popCondition();
        } else {
            this.changeLimit(FI_CODE, saved);
        }
    }

    private changeLimit(limit: number, saved: number): void {
        // tex.web §497: the limit of the condition just evaluated, which inner conditions may have pushed down.
        if (this.conditions.length === saved + 1) {
            this.ifLimit = limit;
        } else {
            this.conditions[saved + 1].limit = limit;
        }
    }

    private popCondition(): void {
        const condition: TexCondition | undefined = this.conditions.pop();
        this.ifLimit = condition === undefined ? 0 : condition.limit;
    }

    private passText(): number {
        // tex.web §494: tokens are skipped without expansion up to the \fi, \else or \or of this level.
        let level: number = 0;
        for (;;) {
            const token: TexToken | undefined = this.getNext();
            if (token === undefined) {
                const condition: TexCondition | undefined = this.conditions[this.conditions.length - 1];
                throw new Error("Incomplete \\" + (condition?.name ?? "if") + "; all text was ignored after line " + (condition?.line ?? 0));
            }
            const name: string | undefined = this.primitiveName(token);
            if (name === undefined) {
                continue;
            }
            if (CONDITIONALS.has(name)) {
                level++;
            } else if (name === "fi" || name === "else" || name === "or") {
                if (level === 0) {
                    return name === "fi" ? FI_CODE : (name === "else" ? ELSE_CODE : OR_CODE);
                }
                if (name === "fi") {
                    level--;
                }
            }
        }
    }

    private fiOrElse(name: string): void {
        // tex.web §510: \else and \or end a true branch; one beyond the current limit is an error, and one met while the
        // condition is evaluated gets a \relax before it (§379).
        const code: number = name === "fi" ? FI_CODE : (name === "else" ? ELSE_CODE : OR_CODE);
        if (code > this.ifLimit) {
            if (this.ifLimit === IF_CODE) {
                this.backInput({ category: TexTokenizer.CONTROL, text: name });
                this.backInput({ category: TexTokenizer.CONTROL, text: "relax", noexpand: true });
            } else {
                this.problem("Extra \\" + name);
            }
            return;
        }
        let current: number = code;
        while (current !== FI_CODE) {
            current = this.passText();
        }
        this.popCondition();
    }

    get openCondition(): string | undefined {
        const condition: TexCondition | undefined = this.conditions[this.conditions.length - 1];
        return condition === undefined ? undefined : "\\" + condition.name + " on line " + condition.line;
    }

    private isRelation(token: TexToken): boolean {
        return token.category === TexTokenizer.OTHER && (token.text === "<" || token.text === "=" || token.text === ">");
    }

    private comparable(): readonly [number, string] {
        // tex.web §506: a character, or a control sequence let to one, compares by its category and code; another unexpandable
        // control sequence is \relax with code 256.
        const token: TexToken = this.needXToken("if");
        if (token.category !== TexTokenizer.CONTROL && token.category !== TexTokenizer.ACTIVE) {
            return [token.category, token.text];
        }
        if (token.noexpand === true) {
            return token.category === TexTokenizer.ACTIVE ? [TexTokenizer.ACTIVE, token.text] : [TexTokenizer.CONTROL, "\u0000relax"];
        }
        const meaning: TexMeaning | undefined = this.meaning(token);
        if (meaning !== undefined && meaning.type === "character") {
            return [meaning.category, meaning.text];
        }
        return [TexTokenizer.CONTROL, "\u0000relax"];
    }

    sameMeaning(first: TexToken, second: TexToken): boolean {
        // tex.web §507: both are characters with the same category and code, or have the same meaning.
        const left: TexMeaning | undefined = this.tokenMeaning(first);
        const right: TexMeaning | undefined = this.tokenMeaning(second);
        if (left === undefined || right === undefined) {
            return left === right;
        }
        if (left.type === "macro" && right.type === "macro") {
            return left.long === right.long && left.outer === right.outer && left.protected === right.protected && left.brace === right.brace
                && left.delimiters.length === right.delimiters.length
                && left.delimiters.every((delimiter: ReadonlyArray<TexToken>, index: number) => this.sameLists(delimiter, right.delimiters[index]))
                && this.sameLists(left.body, right.body) && (left.optional === undefined) === (right.optional === undefined)
                && this.sameLists(left.optional ?? [], right.optional ?? []);
        }
        if (left.type === "primitive" && right.type === "primitive") {
            return left.name === right.name && left.code === right.code;
        }
        if (left.type === "character" && right.type === "character") {
            return left.category === right.category && left.text === right.text;
        }
        if ((left.type === "chardef" && right.type === "chardef") || (left.type === "mathchardef" && right.type === "mathchardef")) {
            return left.value === right.value;
        }
        if (left.type === "register" && right.type === "register") {
            return left.key === right.key && left.kind === right.kind;
        }
        if (left.type === "symbol" && right.type === "symbol") {
            return left.codepoint === right.codepoint && left.texClass === right.texClass && left.family === right.family;
        }
        return false;
    }

    tokenMeaning(token: TexToken): TexMeaning | undefined {
        if (token.category === TexTokenizer.CONTROL || token.category === TexTokenizer.ACTIVE) {
            return this.meaning(token);
        }
        return { type: "character", category: token.category, text: token.text };
    }

    private sameLists(first: ReadonlyArray<TexToken>, second: ReadonlyArray<TexToken>): boolean {
        if (first.length !== second.length) {
            return false;
        }
        for (let index: number = 0; index < first.length; index++) {
            if (!this.same(first[index], second[index])) {
                return false;
            }
        }
        return true;
    }

    isInternal(token: TexToken): boolean {
        if (token.category !== TexTokenizer.CONTROL && token.category !== TexTokenizer.ACTIVE) {
            return false;
        }
        const meaning: TexMeaning | undefined = this.meaning(token);
        if (meaning === undefined) {
            return false;
        }
        return meaning.type === "register" || meaning.type === "chardef" || meaning.type === "mathchardef" || (meaning.type === "primitive" && INTERNAL.has(meaning.name));
    }

    private signs(name: string): readonly [boolean, TexToken] {
        // tex.web §441: optional signs and spaces.
        let negative: boolean = false;
        for (;;) {
            const token: TexToken = this.needXToken(name);
            if (token.category === TexTokenizer.SPACER) {
                continue;
            }
            if (token.category === TexTokenizer.OTHER && token.text === "-") {
                negative = !negative;
                continue;
            }
            if (token.category === TexTokenizer.OTHER && token.text === "+") {
                continue;
            }
            return [negative, token];
        }
    }

    scanInt(): number {
        const [negative, token]: readonly [boolean, TexToken] = this.signs("number");
        let value: number;
        if (this.isBackQuote(token)) {
            value = this.alphabetic();
        } else if (this.isInternal(token)) {
            value = this.coerce(this.internal(token, INT_LEVEL));
        } else {
            value = this.digits(token)[0];
        }
        return negative ? -value : value;
    }

    private isBackQuote(token: TexToken): boolean {
        return token.category === TexTokenizer.OTHER && token.text === "`";
    }

    private alphabetic(): number {
        // tex.web §442: an alphabetic constant, a character or a control sequence of one character.
        let value: number;
        const next: TexToken = this.needNext("number");
        if (next.category === TexTokenizer.CONTROL && [...next.text].length !== 1) {
            this.problem("Improper alphabetic constant");
            value = 0x30;
            this.backInput(next);
        } else {
            value = next.text.codePointAt(0) ?? 0;
        }
        this.optionalSpace();
        return value;
    }

    private digits(token: TexToken): readonly [number, number, TexToken | undefined] {
        // tex.web §444: decimal, octal after ', hexadecimal after "; one space after the digits is consumed, another
        // token ending them is put back and returned.
        let radix: number = 10;
        let current: TexToken = token;
        if (current.category === TexTokenizer.OTHER && current.text === "'") {
            radix = 8;
            current = this.needXToken("number");
        } else if (current.category === TexTokenizer.OTHER && current.text === "\"") {
            radix = 16;
            current = this.needXToken("number");
        }
        let value: number = 0;
        let count: number = 0;
        let big: boolean = false;
        for (;;) {
            const digit: number = this.digitValue(current, radix);
            if (digit < 0) {
                break;
            }
            value = value * radix + digit;
            if (value > INFINITY) {
                big = true;
                value = INFINITY;
            }
            count++;
            const next: TexToken | undefined = this.getXToken();
            if (next === undefined) {
                return [value, radix, undefined];
            }
            current = next;
        }
        if (count === 0) {
            this.problem("Missing number, treated as zero");
            this.backInput(current);
            return [0, radix, current];
        }
        if (big) {
            this.problem("Number too big");
        }
        if (current.category !== TexTokenizer.SPACER) {
            this.backInput(current);
            return [value, radix, current];
        }
        return [value, radix, undefined];
    }

    private digitValue(token: TexToken, radix: number): number {
        if (token.text.length !== 1) {
            return -1;
        }
        const code: number = token.text.charCodeAt(0);
        if (token.category === TexTokenizer.OTHER && code >= 0x30 && code <= 0x39 && code - 0x30 < radix) {
            return code - 0x30;
        }
        if (radix === 16 && (token.category === TexTokenizer.OTHER || token.category === TexTokenizer.LETTER) && code >= 0x41 && code <= 0x46) {
            return code - 0x37;
        }
        return -1;
    }

    optionalSpace(): void {
        const token: TexToken | undefined = this.getXToken();
        if (token !== undefined && token.category !== TexTokenizer.SPACER) {
            this.backInput(token);
        }
    }

    scanKeyword(keyword: string): boolean {
        // tex.web §407: letters match in either case, spaces before the keyword are skipped, and a partial match is put back.
        const matched: Array<TexToken> = [];
        for (;;) {
            const token: TexToken | undefined = this.getXToken();
            if (token === undefined) {
                this.backList(matched);
                return false;
            }
            const expected: string = keyword[matched.length];
            if (token.category !== TexTokenizer.CONTROL && token.category !== TexTokenizer.ACTIVE && (token.text === expected || token.text === expected.toUpperCase())) {
                matched.push(token);
                if (matched.length === keyword.length) {
                    return true;
                }
            } else if (token.category !== TexTokenizer.SPACER || matched.length > 0) {
                this.backInput(token);
                this.backList(matched);
                return false;
            }
        }
    }

    scanOptionalEquals(): void {
        const token: TexToken | undefined = this.nonBlank();
        if (token !== undefined && !(token.category === TexTokenizer.OTHER && token.text === "=")) {
            this.backInput(token);
        }
    }

    private xnOverD(value: number, numerator: number, denominator: number): number {
        // tex.web §107: value times n over d, truncated toward zero, with the remainder kept.
        const absolute: number = Math.abs(value);
        const product: number = absolute * numerator;
        let quotient: number = Math.floor(product / denominator);
        this.remainder = product - quotient * denominator;
        if (quotient >= 0x80000000) {
            this.arithmeticError = true;
            quotient = INFINITY;
        }
        if (value < 0) {
            this.remainder = -this.remainder;
            return -quotient;
        }
        return quotient;
    }

    private nxPlusY(n: number, x: number, y: number): number {
        // tex.web §105: n times x plus y, an arithmetic error beyond 2^30.
        const result: number = n * x + y;
        if (Math.abs(result) > MAX_DIMEN) {
            this.arithmeticError = true;
            return 0;
        }
        return result;
    }

    private roundDecimals(digits: ReadonlyArray<number>): number {
        // tex.web §102: the fraction in units of 2^-16, rounded.
        let value: number = 0;
        for (let index: number = digits.length - 1; index >= 0; index--) {
            value = Math.floor((value + digits[index] * 131072) / 10);
        }
        return Math.floor((value + 1) / 2);
    }

    scanDimen(mu: boolean, infinite: boolean, shortcut?: number): number {
        // tex.web §448 to §461.
        this.arithmeticError = false;
        this.order = 0;
        let negative: boolean = false;
        let value: number = 0;
        let fraction: number = 0;
        let attached: boolean = false;
        if (shortcut !== undefined) {
            value = shortcut;
        } else {
            const [signs, token]: readonly [boolean, TexToken] = this.signs("dimen");
            negative = signs;
            if (this.isInternal(token)) {
                const found: TexInternal = this.internal(token, mu ? MU_LEVEL : DIMEN_LEVEL);
                if (found.level === INT_LEVEL) {
                    value = found.value as number;
                } else if (mu) {
                    if (found.level !== MU_LEVEL) {
                        this.problem("Incompatible glue units");
                    }
                    value = this.width(found.value);
                    attached = true;
                } else {
                    if (found.level === MU_LEVEL) {
                        this.problem("Incompatible glue units");
                    }
                    value = this.width(found.value);
                    attached = true;
                }
            } else if (this.isBackQuote(token)) {
                // tex.web §448: the integer part is read by scan_int, and an alphabetic constant has no decimals.
                value = this.alphabetic();
            } else {
                let point: boolean = this.isPoint(token);
                if (!point) {
                    const [integer, radix, terminator]: readonly [number, number, TexToken | undefined] = this.digits(token);
                    value = integer;
                    if (radix === 10 && terminator !== undefined && this.isPoint(terminator)) {
                        this.getNext();
                        point = true;
                    }
                }
                if (point) {
                    fraction = this.decimals();
                }
            }
        }
        if (!attached) {
            if (value < 0) {
                negative = !negative;
                value = -value;
            }
            value = this.units(value, fraction, mu, infinite);
        }
        if (this.arithmeticError || Math.abs(value) > MAX_DIMEN) {
            this.problem("Dimension too large");
            value = MAX_DIMEN;
        }
        return negative ? -value : value;
    }

    private isPoint(token: TexToken): boolean {
        return token.category === TexTokenizer.OTHER && (token.text === "." || token.text === ",");
    }

    private decimals(): number {
        // tex.web §452: at most 17 digits count.
        const digits: Array<number> = [];
        for (;;) {
            const next: TexToken | undefined = this.getXToken();
            if (next === undefined) {
                break;
            }
            const digit: number = next.category === TexTokenizer.OTHER && next.text.length === 1 ? next.text.charCodeAt(0) - 0x30 : -1;
            if (digit < 0 || digit > 9) {
                if (next.category !== TexTokenizer.SPACER) {
                    this.backInput(next);
                }
                break;
            }
            if (digits.length < 17) {
                digits.push(digit);
            }
        }
        return this.roundDecimals(digits);
    }

    private units(integer: number, fraction: number, mu: boolean, infinite: boolean): number {
        // tex.web §453 to §458.
        let value: number = integer;
        let part: number = fraction;
        if (infinite && this.scanKeyword("fil")) {
            this.order = 1;
            while (this.scanKeyword("l")) {
                if (this.order === 3) {
                    this.problem("Illegal unit of measure (replaced by filll)");
                } else {
                    this.order++;
                }
            }
            return this.attach(value, part);
        }
        const token: TexToken | undefined = this.nonBlank();
        if (token !== undefined && this.isInternal(token)) {
            // tex.web §455: an internal quantity as the unit, multiplied by the number scanned.
            const found: TexInternal = this.internal(token, mu ? MU_LEVEL : DIMEN_LEVEL);
            if (mu !== (found.level === MU_LEVEL)) {
                this.problem("Incompatible glue units");
            }
            const unit: number = this.width(found.value);
            return this.nxPlusY(value, unit, this.xnOverD(unit, part, UNITY));
        }
        if (token !== undefined) {
            this.backInput(token);
        }
        if (mu) {
            if (!this.scanKeyword("mu")) {
                this.problem("Illegal unit of measure (mu inserted)");
            }
            return this.attach(value, part);
        }
        const em: boolean = this.scanKeyword("em");
        if (em || this.scanKeyword("ex")) {
            const unit: number = em ? this.quad() : Math.round(this.quad() * X_HEIGHT);
            const result: number = this.nxPlusY(value, unit, this.xnOverD(unit, part, UNITY));
            this.optionalSpace();
            return result;
        }
        this.scanKeyword("true");
        if (this.scanKeyword("pt")) {
            return this.attach(value, part);
        }
        const conversions: ReadonlyArray<readonly [string, number, number]> = [["in", 7227, 100], ["pc", 12, 1], ["cm", 7227, 254], ["mm", 7227, 2540],
            ["bp", 7227, 7200], ["dd", 1238, 1157], ["cc", 14856, 1157]];
        for (const [unit, numerator, denominator] of conversions) {
            if (this.scanKeyword(unit)) {
                value = this.xnOverD(value, numerator, denominator);
                part = Math.floor((numerator * part + UNITY * this.remainder) / denominator);
                value += Math.floor(part / UNITY);
                part = part % UNITY;
                return this.attach(value, part);
            }
        }
        if (this.scanKeyword("sp")) {
            this.optionalSpace();
            return value;
        }
        this.problem("Illegal unit of measure (pt inserted)");
        return this.attach(value, part);
    }

    private attach(value: number, fraction: number): number {
        let result: number;
        if (value >= 16384) {
            this.arithmeticError = true;
            result = MAX_DIMEN;
        } else {
            result = value * UNITY + fraction;
        }
        this.optionalSpace();
        return result;
    }

    scanGlue(mu: boolean): TexGlue {
        // tex.web §461.
        const [negative, token]: readonly [boolean, TexToken] = this.signs("skip");
        let width: number;
        if (this.isInternal(token)) {
            const found: TexInternal = this.internal(token, mu ? MU_LEVEL : GLUE_LEVEL);
            if (found.level === GLUE_LEVEL || found.level === MU_LEVEL) {
                if ((found.level === MU_LEVEL) !== mu) {
                    this.problem("Incompatible glue units");
                }
                const glue: TexGlue = found.value as TexGlue;
                return negative ? this.negated(glue) : glue;
            }
            if (found.level === INT_LEVEL) {
                width = this.scanDimen(mu, false, found.value as number);
            } else {
                if (mu) {
                    this.problem("Incompatible glue units");
                }
                width = found.value as number;
            }
        } else {
            this.backInput(token);
            width = this.scanDimen(mu, false);
        }
        if (negative) {
            width = -width;
        }
        const glue: TexGlue = { width, stretch: 0, stretchOrder: 0, shrink: 0, shrinkOrder: 0 };
        if (this.scanKeyword("plus")) {
            glue.stretch = this.scanDimen(mu, true);
            glue.stretchOrder = this.order;
        }
        if (this.scanKeyword("minus")) {
            glue.shrink = this.scanDimen(mu, true);
            glue.shrinkOrder = this.order;
        }
        return glue;
    }

    private negated(glue: TexGlue): TexGlue {
        return { width: -glue.width, stretch: -glue.stretch, stretchOrder: glue.stretchOrder, shrink: -glue.shrink, shrinkOrder: glue.shrinkOrder };
    }

    private width(value: number | TexGlue | ReadonlyArray<TexToken>): number {
        if (typeof value === "number") {
            return value;
        }
        return "width" in value ? value.width : 0;
    }

    private coerce(found: TexInternal): number {
        if (found.level === TOKENS_LEVEL) {
            this.problem("Missing number, treated as zero");
            return 0;
        }
        if (found.level === MU_LEVEL) {
            this.problem("Incompatible glue units");
        }
        return this.width(found.value);
    }

    registerKey(kind: TexRegisterKind, index: number): string {
        return kind.charAt(0) + index;
    }

    scanRegisterIndex(): number {
        const value: number = this.scanInt();
        if (value < 0 || value > 32767) {
            this.problem("Bad register code (" + value + ")");
            return 0;
        }
        return value;
    }

    scanCharCode(): number {
        const value: number = this.scanInt();
        if (value < 0 || value > 0x10FFFF) {
            this.problem("Bad character code (" + value + ")");
            return 0;
        }
        return value;
    }

    private internal(token: TexToken, level: number): TexInternal {
        // tex.web §413: the value of an internal quantity, at the level its kind gives.
        const meaning: TexMeaning | undefined = this.meaning(token);
        if (meaning === undefined) {
            return { level: INT_LEVEL, value: 0 };
        }
        if (meaning.type === "chardef" || meaning.type === "mathchardef") {
            return { level: INT_LEVEL, value: meaning.value };
        }
        if (meaning.type === "register") {
            return this.registerValue(meaning.kind, meaning.key);
        }
        if (meaning.type !== "primitive") {
            return { level: INT_LEVEL, value: 0 };
        }
        switch (meaning.name) {
            case "count":
                return this.registerValue("int", this.registerKey("int", this.scanRegisterIndex()));
            case "dimen":
                return this.registerValue("dimen", this.registerKey("dimen", this.scanRegisterIndex()));
            case "skip":
                return this.registerValue("glue", this.registerKey("glue", this.scanRegisterIndex()));
            case "muskip":
                return this.registerValue("mu", this.registerKey("mu", this.scanRegisterIndex()));
            case "toks":
                return this.registerValue("toks", this.registerKey("toks", this.scanRegisterIndex()));
            case "catcode":
                return { level: INT_LEVEL, value: this.state.catcode(this.scanCharCode()) };
            case "mathcode":
            case "Umathcode":
            case "Umathcodenum":
                return { level: INT_LEVEL, value: this.mathcode(this.scanCharCode()) };
            case "delcode":
            case "Udelcode":
                return { level: INT_LEVEL, value: this.delcode(this.scanCharCode()) };
            case "lccode":
                return { level: INT_LEVEL, value: this.state.lowercase(this.scanCharCode()) };
            case "uccode":
                return { level: INT_LEVEL, value: this.state.uppercase(this.scanCharCode()) };
            case "sfcode":
                return { level: INT_LEVEL, value: this.state.spaceFactorCode(this.scanCharCode()) };
            case "inputlineno":
                return { level: INT_LEVEL, value: this.lineNumber };
            case "lastnodetype":
                return { level: INT_LEVEL, value: -1 };
            case "spacefactor":
                return { level: INT_LEVEL, value: 1000 };
            case "eTeXversion":
                return { level: INT_LEVEL, value: 2 };
            case "currentgrouplevel":
                return { level: INT_LEVEL, value: this.state.depth };
            case "currentgrouptype":
                return { level: INT_LEVEL, value: this.state.groupType };
            case "currentiflevel":
                return { level: INT_LEVEL, value: this.conditions.length };
            case "hyphenchar":
                this.scanFontIdentifier();
                return { level: INT_LEVEL, value: 45 };
            case "skewchar":
                this.scanFontIdentifier();
                return { level: INT_LEVEL, value: -1 };
            case "lastkern":
            case "prevdepth":
            case "pagegoal":
            case "pagetotal":
            case "pagestretch":
            case "pagefilstretch":
            case "pagefillstretch":
            case "pagefilllstretch":
            case "pageshrink":
            case "pagedepth":
                return { level: DIMEN_LEVEL, value: 0 };
            case "parshapeindent":
            case "parshapedimen":
                this.scanInt();
                return { level: DIMEN_LEVEL, value: 0 };
            case "wd":
            case "ht":
            case "dp":
                this.scanRegisterIndex();
                return { level: DIMEN_LEVEL, value: 0 };
            case "fontdimen": {
                const number: number = this.scanInt();
                this.scanFontIdentifier();
                return { level: DIMEN_LEVEL, value: this.fontDimension(number) };
            }
            case "fontcharwd":
            case "fontcharht":
            case "fontchardp":
            case "fontcharic":
                this.scanFontIdentifier();
                this.scanCharCode();
                return { level: DIMEN_LEVEL, value: 0 };
            case "lastskip":
                return { level: GLUE_LEVEL, value: TexState.ZERO_GLUE };
            case "numexpr":
                return { level: INT_LEVEL, value: this.expression(INT_LEVEL) as number };
            case "dimexpr":
                return { level: DIMEN_LEVEL, value: this.expression(DIMEN_LEVEL) as number };
            case "glueexpr":
                return { level: GLUE_LEVEL, value: this.expression(GLUE_LEVEL) };
            case "muexpr":
                return { level: MU_LEVEL, value: this.expression(MU_LEVEL) };
            case "gluestretch":
                return { level: DIMEN_LEVEL, value: this.scanGlue(false).stretch };
            case "glueshrink":
                return { level: DIMEN_LEVEL, value: this.scanGlue(false).shrink };
            case "gluestretchorder":
                return { level: INT_LEVEL, value: this.scanGlue(false).stretchOrder };
            case "glueshrinkorder":
                return { level: INT_LEVEL, value: this.scanGlue(false).shrinkOrder };
            case "mutoglue":
                return { level: GLUE_LEVEL, value: this.scanGlue(true) };
            case "gluetomu":
                return { level: MU_LEVEL, value: this.scanGlue(false) };
            case "textfont":
            case "scriptfont":
            case "scriptscriptfont":
                this.scanInt();
                return { level: TOKENS_LEVEL, value: [{ category: TexTokenizer.CONTROL, text: "tenrm" }] };
            case "font":
                return { level: TOKENS_LEVEL, value: [{ category: TexTokenizer.CONTROL, text: "tenrm" }] };
            default:
                return { level: level === TOKENS_LEVEL ? TOKENS_LEVEL : INT_LEVEL, value: level === TOKENS_LEVEL ? [] : 0 };
        }
    }

    private fontDimension(number: number): number {
        // The parameters of cmr10, Computer Modern Roman at 10pt, scaled to the current size: slant, space, stretch, shrink,
        // x-height, quad, extra space.
        const ratios: ReadonlyArray<number> = [0, 0, 0.333334, 0.166667, 0.111112, X_HEIGHT, 1, 0.111112];
        return Math.round(this.quad() * (ratios[number] ?? 0));
    }

    private registerValue(kind: TexRegisterKind, key: string): TexInternal {
        switch (kind) {
            case "int":
                return { level: INT_LEVEL, value: this.state.integer(key) };
            case "dimen":
                return { level: DIMEN_LEVEL, value: this.state.integer(key) };
            case "glue":
                return { level: GLUE_LEVEL, value: this.state.glue(key) };
            case "mu":
                return { level: MU_LEVEL, value: this.state.glue(key) };
            default:
                return { level: TOKENS_LEVEL, value: this.state.tokens(key) };
        }
    }

    private expression(level: number): number | TexGlue {
        // e-TeX's \numexpr, \dimexpr, \glueexpr and \muexpr: + and - of terms, * and / by integer factors, parentheses, a
        // quotient rounded, and an optional \relax at the end, which is consumed.
        const saved: boolean = this.overflow;
        this.overflow = false;
        let result: number | TexGlue = this.expressionSum(level);
        const token: TexToken | undefined = this.nonBlank();
        if (token !== undefined && this.primitiveName(token) !== "relax") {
            this.backInput(token);
        }
        if (this.overflow) {
            // e-TeX: an arithmetic error anywhere in the expression is reported once, and the expression is zero.
            this.problem("Arithmetic overflow");
            result = level >= GLUE_LEVEL ? TexState.ZERO_GLUE : 0;
        }
        this.overflow = saved;
        return result;
    }

    private bounded(value: number, limit: number): number {
        if (Math.abs(value) > limit) {
            this.overflow = true;
            return 0;
        }
        return value;
    }

    private expressionSum(level: number): number | TexGlue {
        let total: number | TexGlue = this.expressionTerm(level);
        for (;;) {
            const token: TexToken | undefined = this.nonBlank();
            if (token !== undefined && token.category === TexTokenizer.OTHER && (token.text === "+" || token.text === "-")) {
                total = this.combine(total, this.expressionTerm(level), token.text === "+" ? 1 : -1, level === INT_LEVEL ? INFINITY : MAX_DIMEN);
                continue;
            }
            if (token !== undefined) {
                this.backInput(token);
            }
            return total;
        }
    }

    private combine(first: number | TexGlue, second: number | TexGlue, sign: number, limit: number): number | TexGlue {
        if (typeof first === "number" && typeof second === "number") {
            return this.bounded(first + sign * second, limit);
        }
        const left: TexGlue = typeof first === "number" ? { ...TexState.ZERO_GLUE, width: first } : first;
        const right: TexGlue = typeof second === "number" ? { ...TexState.ZERO_GLUE, width: second } : second;
        const component: (a: number, aOrder: number, b: number, bOrder: number) => number = (a: number, aOrder: number, b: number, bOrder: number): number =>
            aOrder === bOrder ? a + sign * b : (aOrder > bOrder ? a : sign * b);
        return {
            width: left.width + sign * right.width,
            stretch: component(left.stretch, left.stretchOrder, right.stretch, right.stretchOrder),
            stretchOrder: Math.max(left.stretchOrder, right.stretchOrder),
            shrink: component(left.shrink, left.shrinkOrder, right.shrink, right.shrinkOrder),
            shrinkOrder: Math.max(left.shrinkOrder, right.shrinkOrder)
        };
    }

    private expressionTerm(level: number): number | TexGlue {
        const limit: number = level === INT_LEVEL ? INFINITY : MAX_DIMEN;
        let value: number | TexGlue = this.expressionFactor(level);
        for (;;) {
            const token: TexToken | undefined = this.nonBlank();
            if (token !== undefined && token.category === TexTokenizer.OTHER && (token.text === "*" || token.text === "/")) {
                const factor: number = this.expressionFactor(INT_LEVEL) as number;
                if (token.text === "/") {
                    value = this.scale(value, 1, factor, limit);
                    continue;
                }
                const next: TexToken | undefined = this.nonBlank();
                if (next !== undefined && next.category === TexTokenizer.OTHER && next.text === "/") {
                    // e-TeX: a product followed by a quotient is one scaling, whose product is not limited.
                    value = this.scale(value, factor, this.expressionFactor(INT_LEVEL) as number, limit);
                    continue;
                }
                if (next !== undefined) {
                    this.backInput(next);
                }
                value = this.scale(value, factor, 1, limit);
                continue;
            }
            if (token !== undefined) {
                this.backInput(token);
            }
            return value;
        }
    }

    private scale(value: number | TexGlue, multiplier: number, divisor: number, limit: number): number | TexGlue {
        const apply: (number: number) => number = (number: number): number => {
            if (divisor === 0) {
                this.overflow = true;
                return 0;
            }
            // e-TeX rounds a quotient to the nearest integer, halves away from zero.
            const product: bigint = BigInt(number) * BigInt(multiplier);
            const absolute: bigint = product < 0n ? -product : product;
            const denominator: bigint = BigInt(Math.abs(divisor));
            const rounded: number = Number((2n * absolute + denominator) / (2n * denominator));
            return this.bounded((product < 0n) !== (divisor < 0) ? -rounded : rounded, limit);
        };
        if (typeof value === "number") {
            return apply(value);
        }
        return { width: apply(value.width), stretch: apply(value.stretch), stretchOrder: value.stretchOrder, shrink: apply(value.shrink), shrinkOrder: value.shrinkOrder };
    }

    private expressionFactor(level: number): number | TexGlue {
        const token: TexToken | undefined = this.nonBlank();
        if (token !== undefined && token.category === TexTokenizer.OTHER && token.text === "(") {
            const value: number | TexGlue = this.expressionSum(level);
            const closing: TexToken | undefined = this.nonBlank();
            if (closing === undefined || !(closing.category === TexTokenizer.OTHER && closing.text === ")")) {
                this.problem("Missing ) inserted for expression");
                if (closing !== undefined) {
                    this.backInput(closing);
                }
            }
            return value;
        }
        if (token !== undefined) {
            this.backInput(token);
        }
        switch (level) {
            case DIMEN_LEVEL:
                return this.scanDimen(false, false);
            case GLUE_LEVEL:
                return this.scanGlue(false);
            case MU_LEVEL:
                return this.scanGlue(true);
            default:
                return this.scanInt();
        }
    }

    scanFontIdentifier(): void {
        const token: TexToken | undefined = this.nonBlank();
        if (token === undefined) {
            return;
        }
        const name: string | undefined = this.primitiveName(token);
        if (name === "textfont" || name === "scriptfont" || name === "scriptscriptfont") {
            this.scanInt();
        }
    }

    private scanFileName(): string {
        let name: string = "";
        for (;;) {
            const token: TexToken | undefined = this.getXToken();
            if (token === undefined) {
                return name;
            }
            if (token.category === TexTokenizer.SPACER || token.category === TexTokenizer.CONTROL) {
                if (token.category === TexTokenizer.CONTROL) {
                    this.backInput(token);
                }
                return name;
            }
            name += token.text;
        }
    }

    mathcode(code: number): number {
        return this.state.mathcodes.get(code) ?? -1;
    }

    delcode(code: number): number {
        return this.state.delcodes.get(code) ?? (code === 0x2E ? 0 : -1);
    }

    private theTokens(): Array<TexToken> {
        // tex.web §465: \the gives the value as characters, or the token list itself for a token register.
        const token: TexToken = this.needXToken("the");
        if (!this.isInternal(token)) {
            this.problem("You can't use `" + this.tokenText(token) + "' after \\the");
            return this.stringTokens("0");
        }
        const found: TexInternal = this.internal(token, TOKENS_LEVEL);
        switch (found.level) {
            case TOKENS_LEVEL:
                return [...found.value as ReadonlyArray<TexToken>];
            case DIMEN_LEVEL:
                return this.stringTokens(this.scaledText(found.value as number) + "pt");
            case GLUE_LEVEL:
                return this.stringTokens(this.glueText(found.value as TexGlue, "pt"));
            case MU_LEVEL:
                return this.stringTokens(this.glueText(found.value as TexGlue, "mu"));
            default:
                return this.stringTokens(String(found.value as number));
        }
    }

    scaledText(value: number): string {
        // tex.web §103: the shortest decimal that reads back as the same number of scaled points.
        let text: string = "";
        let s: number = value;
        if (s < 0) {
            text += "-";
            s = -s;
        }
        text += String(Math.floor(s / UNITY)) + ".";
        s = 10 * (s % UNITY) + 5;
        let delta: number = 10;
        do {
            if (delta > UNITY) {
                s = s + 0x8000 - 50000;
            }
            text += String(Math.floor(s / UNITY));
            s = 10 * (s % UNITY);
            delta *= 10;
        } while (s > delta);
        return text;
    }

    private glueText(glue: TexGlue, unit: string): string {
        // tex.web §178.
        const order: (value: number, level: number) => string = (value: number, level: number): string =>
            this.scaledText(value) + (level === 0 ? unit : "fi" + "l".repeat(level));
        let text: string = this.scaledText(glue.width) + unit;
        if (glue.stretch !== 0) {
            text += " plus " + order(glue.stretch, glue.stretchOrder);
        }
        if (glue.shrink !== 0) {
            text += " minus " + order(glue.shrink, glue.shrinkOrder);
        }
        return text;
    }

    stringTokens(text: string): Array<TexToken> {
        // tex.web §464: characters of category 12, spaces of category 10.
        const result: Array<TexToken> = [];
        for (const character of text) {
            result.push({ category: character === " " ? TexTokenizer.SPACER : TexTokenizer.OTHER, text: character });
        }
        return result;
    }

    private roman(value: number): string {
        // tex.web §69.
        if (value <= 0) {
            return "";
        }
        let n: number = value;
        let j: number = 0;
        let v: number = 1000;
        let text: string = "";
        for (;;) {
            while (n >= v) {
                text += ROMAN[j];
                n -= v;
            }
            if (n <= 0) {
                return text;
            }
            let k: number = j + 2;
            let u: number = v / Number.parseInt(ROMAN[k - 1], 10);
            if (ROMAN[k - 1] === "2") {
                k += 2;
                u = u / Number.parseInt(ROMAN[k - 1], 10);
            }
            if (n + u >= v) {
                text += ROMAN[k];
                n += u;
            } else {
                j += 2;
                v = v / Number.parseInt(ROMAN[j - 1], 10);
            }
        }
    }

    escape(): string {
        const code: number = this.state.integer("escapechar");
        return code >= 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : "";
    }

    tokenText(token: TexToken): string {
        return token.category === TexTokenizer.CONTROL ? this.escape() + token.text : token.text;
    }

    listText(tokens: ReadonlyArray<TexToken>): string {
        // tex.web §294: a control word is followed by a space, a parameter character is doubled.
        let text: string = "";
        for (const token of tokens) {
            if (token.category === TexTokenizer.CONTROL) {
                text += this.escape() + token.text;
                const code: number = token.text.length === 0 ? 0 : token.text.codePointAt(0) as number;
                if (token.text.length === 0 || [...token.text].length > 1 || this.state.catcode(code) === TexTokenizer.LETTER) {
                    text += " ";
                }
            } else if (token.category === TexTokenizer.PARAMETER) {
                text += token.text + token.text;
            } else if (token.category === TexTokenizer.OUT_PARAMETER) {
                text += "#" + token.text;
            } else if (token.category !== TexTokenizer.END_MARK) {
                text += token.text;
            }
        }
        return text;
    }

    meaningText(token: TexToken): string {
        // tex.web §296 and §298.
        if (token.category !== TexTokenizer.CONTROL && token.category !== TexTokenizer.ACTIVE) {
            return this.characterMeaning(token.category, token.text);
        }
        const meaning: TexMeaning | undefined = this.meaning(token);
        if (meaning === undefined) {
            return "undefined";
        }
        switch (meaning.type) {
            case "macro": {
                let text: string = (meaning.protected ? this.escape() + "protected " : "") + (meaning.long ? this.escape() + "long " : "")
                    + (meaning.outer ? this.escape() + "outer " : "") + "macro:";
                if (meaning.optional !== undefined) {
                    text += "[#1]";
                }
                for (let index: number = 0; index < meaning.delimiters.length; index++) {
                    if (index > 0) {
                        text += "#" + (index + (meaning.optional === undefined ? 0 : 1));
                    }
                    text += this.listText(meaning.delimiters[index]);
                }
                return text + (meaning.brace ? "{" : "") + "->" + this.listText(meaning.body);
            }
            case "primitive":
                return this.escape() + meaning.name;
            case "character":
                return this.characterMeaning(meaning.category, meaning.text);
            case "chardef":
                return this.escape() + "char\"" + meaning.value.toString(16).toUpperCase();
            case "mathchardef":
                return this.escape() + "mathchar\"" + meaning.value.toString(16).toUpperCase();
            case "register": {
                const index: number = ["i", "d", "g", "m", "t"].indexOf(meaning.key[0]);
                const numbered: boolean = /^[idgmt][0-9]+$/.test(meaning.key);
                return this.escape() + (numbered ? ["count", "dimen", "skip", "muskip", "toks"][index] + meaning.key.substring(1) : meaning.key);
            }
            default:
                return this.escape() + "Umathchar\"" + meaning.texClass + "\"" + meaning.family.toString(16).toUpperCase() + "\""
                    + meaning.codepoint.toString(16).toUpperCase().padStart(6, "0");
        }
    }

    private characterMeaning(category: number, text: string): string {
        const names: ReadonlyArray<string> = ["", "begin-group character ", "end-group character ", "math shift character ", "alignment tab character ",
            "", "macro parameter character ", "superscript character ", "subscript character ", "", "blank space ", "the letter ", "the character "];
        return (names[category] ?? "the character ") + text;
    }

    scanGeneralText(): Array<TexToken> {
        // e-TeX's general text: a balanced text in braces after optional spaces and \relax, not expanded.
        const token: TexToken | undefined = this.nonBlankNonRelax();
        if (token === undefined || !this.isLeftBrace(token)) {
            this.problem("Missing { inserted");
            if (token !== undefined) {
                this.backInput(token);
            }
        }
        return this.group("unexpanded", true) ?? [];
    }

    scanLeftBrace(): void {
        // tex.web §403: the next non-blank non-relax token must be a left brace.
        const token: TexToken | undefined = this.nonBlankNonRelax();
        if (token === undefined || !this.isLeftBrace(token)) {
            this.problem("Missing { inserted");
            if (token !== undefined) {
                this.backInput(token);
            }
        }
    }

    isLeftBrace(token: TexToken): boolean {
        if (token.category === TexTokenizer.LEFT_BRACE) {
            return true;
        }
        const meaning: TexMeaning | undefined = token.category === TexTokenizer.CONTROL || token.category === TexTokenizer.ACTIVE ? this.meaning(token) : undefined;
        return meaning !== undefined && meaning.type === "character" && meaning.category === TexTokenizer.LEFT_BRACE;
    }

    scanToks(name: string, definition: boolean, expanding: boolean, parameters: number = -1): readonly [Array<ReadonlyArray<TexToken>>, Array<TexToken>, boolean] {
        // tex.web §473: the parameter text up to the left brace, then the balanced body; in \edef the body is expanded. LaTeX's
        // \newcommand gives the number of undelimited parameters instead of a parameter text.
        const delimiters: Array<Array<TexToken>> = [[]];
        let brace: boolean = false;
        if (parameters >= 0) {
            for (let index: number = 0; index < parameters; index++) {
                delimiters.push([]);
            }
            this.scanLeftBrace();
        } else if (definition) {
            for (;;) {
                const token: TexToken = this.needNext(name);
                if (token.category === TexTokenizer.LEFT_BRACE) {
                    break;
                }
                if (token.category === TexTokenizer.RIGHT_BRACE) {
                    this.problem("Missing { inserted");
                    this.backInput(token);
                    return [delimiters, [], false];
                }
                if (token.category === TexTokenizer.PARAMETER) {
                    const next: TexToken = this.needNext(name);
                    if (next.category === TexTokenizer.LEFT_BRACE) {
                        // tex.web §476: #{ makes the left brace end the parameter text and the body.
                        brace = true;
                        break;
                    }
                    if (delimiters.length > 9) {
                        this.problem("You already have nine parameters");
                    } else if (next.text !== String(delimiters.length)) {
                        this.problem("Parameters must be numbered consecutively");
                        delimiters.push([]);
                    } else {
                        delimiters.push([]);
                    }
                    continue;
                }
                delimiters[delimiters.length - 1].push(token);
            }
        } else {
            this.scanLeftBrace();
        }
        const body: Array<TexToken> = [];
        let depth: number = 1;
        for (;;) {
            if (this.pending.length > 0) {
                body.push(...this.pending);
                this.pending = [];
                continue;
            }
            let token: TexToken | undefined = expanding ? this.expandedForDefinition() : this.getNext();
            if (token === undefined) {
                throw new Error("File ended while scanning definition of \\" + name);
            }
            if (token.category === TexTokenizer.END_MARK) {
                continue;
            }
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE && --depth === 0) {
                break;
            } else if (definition && token.category === TexTokenizer.PARAMETER) {
                const next: TexToken | undefined = expanding ? this.expandedForDefinition() : this.getNext();
                if (next === undefined) {
                    throw new Error("File ended while scanning definition of \\" + name);
                }
                if (next.category === TexTokenizer.PARAMETER) {
                    token = next;
                } else if (next.category === TexTokenizer.OTHER && next.text >= "1" && next.text <= "9" && next.text.length === 1
                    && Number.parseInt(next.text, 10) < delimiters.length) {
                    token = { category: TexTokenizer.OUT_PARAMETER, text: next.text };
                } else {
                    this.problem("Illegal parameter number in definition of \\" + name);
                    this.backInput(next);
                }
            }
            body.push(token);
        }
        if (brace) {
            body.push({ category: TexTokenizer.LEFT_BRACE, text: "{" });
        }
        return [delimiters, body, brace];
    }

    private expandedForDefinition(): TexToken | undefined {
        // tex.web §478: in \edef and \xdef, expandable tokens are expanded except \protected macros, and the results of \the
        // and \unexpanded are stored as they are, given through the pending list.
        for (;;) {
            const token: TexToken | undefined = this.getNext();
            if (token === undefined) {
                return undefined;
            }
            if (token.noexpand === true) {
                return { category: token.category, text: token.text };
            }
            if (token.category !== TexTokenizer.CONTROL && token.category !== TexTokenizer.ACTIVE) {
                return token;
            }
            const meaning: TexMeaning | undefined = this.state.meaning(token);
            if (meaning === undefined) {
                this.problem("Undefined control sequence " + this.tokenText(token));
                continue;
            }
            if (meaning.type === "macro") {
                if (meaning.protected) {
                    return token;
                }
                this.macroCall(token, meaning);
                continue;
            }
            if (meaning.type === "primitive" && (meaning.name === "the" || meaning.name === "unexpanded")) {
                this.pending = meaning.name === "the" ? this.theTokens() : this.scanGeneralText();
                return TexMacros.END_MARK;
            }
            if (meaning.type === "primitive" && EXPANDABLE.has(meaning.name)) {
                this.expand(meaning.name);
                continue;
            }
            return token;
        }
    }

    getRToken(name: string): TexToken {
        // tex.web §1215: a control sequence or an active character to define.
        for (;;) {
            const token: TexToken = this.needNext(name);
            if (token.category === TexTokenizer.SPACER) {
                continue;
            }
            if (token.category === TexTokenizer.CONTROL || token.category === TexTokenizer.ACTIVE) {
                return token;
            }
            this.problem("Missing control sequence inserted");
            this.backInput(token);
            return { category: TexTokenizer.CONTROL, text: "inaccessible " };
        }
    }

    defineToken(token: TexToken, meaning: TexMeaning | undefined, global: boolean): void {
        if (token.category === TexTokenizer.ACTIVE) {
            this.state.define(this.state.active, token.text, meaning, global);
        } else {
            this.state.define(this.state.meanings, token.text, meaning, global);
        }
    }

    isGlobal(global: boolean): boolean {
        const defaults: number = this.state.integer("globaldefs");
        return defaults > 0 ? true : (defaults < 0 ? false : global);
    }

    isAssignment(meaning: TexMeaning): boolean {
        return meaning.type === "register" || (meaning.type === "primitive" && ASSIGNMENTS.has(meaning.name));
    }

    prefixed(first: TexToken, firstMeaning: TexMeaning): boolean | undefined {
        // tex.web §1211: prefixes, then the assignment; for \setbox the global flag is returned to the caller, which builds boxes.
        let global: boolean = false;
        let long: boolean = false;
        let outer: boolean = false;
        let isProtected: boolean = false;
        let token: TexToken = first;
        let meaning: TexMeaning = firstMeaning;
        while (meaning.type === "primitive" && (meaning.name === "global" || meaning.name === "long" || meaning.name === "outer" || meaning.name === "protected")) {
            global = global || meaning.name === "global";
            long = long || meaning.name === "long";
            outer = outer || meaning.name === "outer";
            isProtected = isProtected || meaning.name === "protected";
            const next: TexToken | undefined = this.nonBlankNonRelax();
            if (next === undefined) {
                return undefined;
            }
            const nextMeaning: TexMeaning | undefined = this.meaning(next);
            if (nextMeaning === undefined || !this.isAssignment(nextMeaning)) {
                this.problem("You can't use a prefix with `" + this.tokenText(next) + "'");
                this.backInput(next);
                return undefined;
            }
            token = next;
            meaning = nextMeaning;
        }
        const name: string = meaning.type === "primitive" ? meaning.name : "";
        if ((long || outer || isProtected) && !(name === "def" || name === "gdef" || name === "edef" || name === "xdef")) {
            this.problem("You can't use `\\long' or `\\outer' with `" + this.tokenText(token) + "'");
        }
        const isGlobal: boolean = this.isGlobal(global);
        if (name === "setbox") {
            return isGlobal;
        }
        this.assign(meaning, isGlobal, long, outer, isProtected);
        this.finishAssignment();
        return undefined;
    }

    setAfterAssignment(token: TexToken): void {
        this.afterAssignment = token;
    }

    finishAssignment(): void {
        // tex.web §1269: the token saved by \afterassignment comes back after the next assignment.
        if (this.afterAssignment !== undefined) {
            const after: TexToken = this.afterAssignment;
            this.afterAssignment = undefined;
            this.backInput(after);
        }
    }

    private assign(meaning: TexMeaning, global: boolean, long: boolean, outer: boolean, isProtected: boolean): void {
        if (meaning.type === "register") {
            this.assignRegister(meaning.kind, meaning.key, global);
            return;
        }
        if (meaning.type !== "primitive") {
            return;
        }
        const name: string = meaning.name;
        switch (name) {
            case "def":
            case "gdef":
            case "edef":
            case "xdef": {
                const target: TexToken = this.getRToken(name);
                const [delimiters, body, brace]: readonly [Array<ReadonlyArray<TexToken>>, Array<TexToken>, boolean] =
                    this.scanToks(target.text, true, name === "edef" || name === "xdef");
                this.defineToken(target, { type: "macro", delimiters, brace, body, long, outer, protected: isProtected }, global || name === "gdef" || name === "xdef");
                return;
            }
            case "let": {
                const target: TexToken = this.getRToken(name);
                let value: TexToken = this.needNext(name);
                while (value.category === TexTokenizer.SPACER) {
                    value = this.needNext(name);
                }
                if (value.category === TexTokenizer.OTHER && value.text === "=") {
                    value = this.needNext(name);
                    if (value.category === TexTokenizer.SPACER) {
                        value = this.needNext(name);
                    }
                }
                this.defineToken(target, this.tokenMeaning(value), global);
                return;
            }
            case "futurelet": {
                const target: TexToken = this.getRToken(name);
                const first: TexToken = this.needNext(name);
                const second: TexToken = this.needNext(name);
                this.backInput(second);
                this.backInput(first);
                this.defineToken(target, this.tokenMeaning(second), global);
                return;
            }
            case "chardef":
            case "mathchardef":
            case "Umathchardef":
            case "Umathcharnumdef":
            case "countdef":
            case "dimendef":
            case "skipdef":
            case "muskipdef":
            case "toksdef":
                this.shorthand(name, global);
                return;
            case "count":
                this.assignRegister("int", this.registerKey("int", this.scanRegisterIndex()), global);
                return;
            case "dimen":
                this.assignRegister("dimen", this.registerKey("dimen", this.scanRegisterIndex()), global);
                return;
            case "skip":
                this.assignRegister("glue", this.registerKey("glue", this.scanRegisterIndex()), global);
                return;
            case "muskip":
                this.assignRegister("mu", this.registerKey("mu", this.scanRegisterIndex()), global);
                return;
            case "toks":
                this.assignRegister("toks", this.registerKey("toks", this.scanRegisterIndex()), global);
                return;
            case "advance":
            case "multiply":
            case "divide":
                this.arithmetic(name, global);
                return;
            case "catcode":
            case "mathcode":
            case "delcode":
            case "lccode":
            case "uccode":
            case "sfcode":
            case "Umathcode":
            case "Umathcodenum":
            case "Udelcode":
                this.assignCode(name, global);
                return;
            default:
                this.otherAssignment(name, global);
                return;
        }
    }

    private shorthand(name: string, global: boolean): void {
        // tex.web §1224: the name means \relax while the value is scanned.
        const target: TexToken = this.getRToken(name);
        this.defineToken(target, TexMacros.RELAX, global);
        this.scanOptionalEquals();
        switch (name) {
            case "chardef":
                this.defineToken(target, { type: "chardef", value: this.scanCharCode() }, global);
                return;
            case "mathchardef": {
                let value: number = this.scanInt();
                if (value < 0 || value > 0x7FFF) {
                    this.problem("Bad mathchar (" + value + ")");
                    value = 0;
                }
                this.defineToken(target, { type: "mathchardef", value }, global);
                return;
            }
            case "Umathcharnumdef":
                this.defineToken(target, { type: "mathchardef", value: this.scanInt() }, global);
                return;
            case "Umathchardef": {
                const texClass: number = this.scanInt();
                const family: number = this.scanInt();
                this.defineToken(target, { type: "mathchardef", value: TexMacros.extendedMathcode(texClass, family, this.scanCharCode()) }, global);
                return;
            }
            default: {
                const kinds: Readonly<Record<string, TexRegisterKind>> = { countdef: "int", dimendef: "dimen", skipdef: "glue", muskipdef: "mu", toksdef: "toks" };
                const kind: TexRegisterKind = kinds[name];
                this.defineToken(target, { type: "register", kind, key: this.registerKey(kind, this.scanRegisterIndex()) }, global);
                return;
            }
        }
    }

    private otherAssignment(name: string, global: boolean): void {
        switch (name) {
            case "read":
            case "readline": {
                // No input stream is open, so the line read is empty.
                this.scanInt();
                if (!this.scanKeyword("to")) {
                    this.problem("Missing `to' inserted");
                }
                const target: TexToken = this.getRToken(name);
                this.defineToken(target, { type: "macro", delimiters: [[]], brace: false, body: [], long: false, outer: false, protected: false }, global);
                return;
            }
            case "font": {
                const target: TexToken = this.getRToken(name);
                this.defineToken(target, TexMacros.RELAX, global);
                this.scanOptionalEquals();
                this.scanFileName();
                if (this.scanKeyword("at")) {
                    this.scanDimen(false, false);
                } else if (this.scanKeyword("scaled")) {
                    this.scanInt();
                }
                return;
            }
            case "textfont":
            case "scriptfont":
            case "scriptscriptfont":
                this.scanInt();
                this.scanOptionalEquals();
                this.scanFontIdentifier();
                return;
            case "fontdimen":
                this.scanInt();
                this.scanFontIdentifier();
                this.scanOptionalEquals();
                this.scanDimen(false, false);
                return;
            case "hyphenchar":
            case "skewchar":
                this.scanFontIdentifier();
                this.scanOptionalEquals();
                this.scanInt();
                return;
            case "hyphenation":
            case "patterns":
                this.scanGeneralText();
                return;
            case "interactionmode":
            case "spacefactor":
            case "prevgraf":
            case "deadcycles":
            case "insertpenalties":
                this.scanOptionalEquals();
                this.scanInt();
                return;
            case "wd":
            case "ht":
            case "dp":
                this.scanRegisterIndex();
                this.scanOptionalEquals();
                this.scanDimen(false, false);
                return;
            case "parshape": {
                this.scanOptionalEquals();
                const count: number = this.scanInt();
                for (let index: number = 0; index < 2 * count; index++) {
                    this.scanDimen(false, false);
                }
                return;
            }
            default:
                this.scanOptionalEquals();
                this.scanDimen(false, false);
                return;
        }
    }

    static extendedMathcode(texClass: number, family: number, code: number): number {
        // XeTeX's \Umathcode: a class, a family and a Unicode character, kept apart from TeX's 15-bit codes by bit 28.
        return 0x10000000 + (texClass & 7) * 0x2000000 + (family & 15) * 0x200000 + code;
    }

    private assignRegister(kind: TexRegisterKind, key: string, global: boolean): void {
        this.scanOptionalEquals();
        let value: TexValue;
        switch (kind) {
            case "int":
                value = this.scanInt();
                break;
            case "dimen":
                value = this.scanDimen(false, false);
                break;
            case "glue":
                value = this.scanGlue(false);
                break;
            case "mu":
                value = this.scanGlue(true);
                break;
            default:
                value = this.tokenListValue();
                break;
        }
        this.state.define(this.state.registers, key, value, global);
    }

    private tokenListValue(): ReadonlyArray<TexToken> {
        // tex.web §1226: a token register or parameter, or a balanced text.
        const token: TexToken | undefined = this.nonBlankNonRelax();
        if (token !== undefined) {
            const meaning: TexMeaning | undefined = this.meaning(token);
            if (meaning !== undefined && meaning.type === "register" && meaning.kind === "toks") {
                return this.state.tokens(meaning.key);
            }
            if (meaning !== undefined && meaning.type === "primitive" && meaning.name === "toks") {
                return this.state.tokens(this.registerKey("toks", this.scanRegisterIndex()));
            }
            this.backInput(token);
        }
        return this.scanToks("toks", false, false)[1];
    }

    private arithmetic(name: string, global: boolean): void {
        // tex.web §1236 to §1240: \advance, \multiply and \divide of a register, "by" optional; \divide truncates.
        const token: TexToken = this.needXToken(name);
        const meaning: TexMeaning | undefined = this.meaning(token);
        let kind: TexRegisterKind | undefined;
        let key: string | undefined;
        if (meaning !== undefined && meaning.type === "register") {
            kind = meaning.kind;
            key = meaning.key;
        } else if (meaning !== undefined && meaning.type === "primitive") {
            const kinds: Readonly<Record<string, TexRegisterKind>> = { count: "int", dimen: "dimen", skip: "glue", muskip: "mu" };
            kind = kinds[meaning.name];
            if (kind !== undefined) {
                key = this.registerKey(kind, this.scanRegisterIndex());
            }
        }
        if (kind === undefined || key === undefined || kind === "toks") {
            this.problem("You can't use `" + this.tokenText(token) + "' after \\" + name);
            this.backInput(token);
            return;
        }
        this.scanKeyword("by");
        let value: TexValue;
        if (name === "advance") {
            if (kind === "int") {
                value = this.state.integer(key) + this.scanInt();
            } else if (kind === "dimen") {
                value = this.state.integer(key) + this.scanDimen(false, false);
            } else {
                value = this.combine(this.state.glue(key), this.scanGlue(kind === "mu"), 1, MAX_DIMEN) as TexGlue;
            }
        } else {
            const factor: number = this.scanInt();
            const operate: (number: number) => number = (number: number): number => {
                if (name === "multiply") {
                    return number * factor;
                }
                if (factor === 0) {
                    this.problem("Arithmetic overflow");
                    return number;
                }
                return Math.trunc(number / factor);
            };
            if (kind === "int" || kind === "dimen") {
                value = operate(this.state.integer(key));
            } else {
                const glue: TexGlue = this.state.glue(key);
                value = { width: operate(glue.width), stretch: operate(glue.stretch), stretchOrder: glue.stretchOrder, shrink: operate(glue.shrink), shrinkOrder: glue.shrinkOrder };
            }
        }
        if (typeof value === "number" && Math.abs(value) > (kind === "int" ? INFINITY : MAX_DIMEN)) {
            this.problem("Arithmetic overflow");
            return;
        }
        this.state.define(this.state.registers, key, value, global);
    }

    private assignCode(name: string, global: boolean): void {
        // tex.web §1232: the code and its range.
        const code: number = this.scanCharCode();
        this.scanOptionalEquals();
        if (name === "Umathcode") {
            const texClass: number = this.scanInt();
            const family: number = this.scanInt();
            this.state.define(this.state.mathcodes, code, TexMacros.extendedMathcode(texClass, family, this.scanCharCode()), global);
            return;
        }
        if (name === "Udelcode") {
            // XeTeX's Unicode delimiter codes are kept above the 24 bits of TeX's \delcode values.
            this.scanInt();
            this.state.define(this.state.delcodes, code, TexMacros.UNICODE_DELIMITER + this.scanCharCode(), global);
            return;
        }
        let value: number = this.scanInt();
        // tex.web §1232: an illegal value is reported and 0 is assigned; lccode and uccode take any Unicode value, as in XeTeX.
        const limits: Readonly<Record<string, number>> = { catcode: 15, mathcode: 0x8000, sfcode: 0x7FFF, delcode: 0xFFFFFF, lccode: 0x10FFFF, uccode: 0x10FFFF };
        const limit: number | undefined = limits[name];
        if (limit !== undefined && ((value < 0 && name !== "delcode") || value > limit)) {
            this.problem("Invalid code (" + value + "), should be " + (name === "delcode" ? "at most " : "in the range 0..") + limit);
            value = 0;
        }
        switch (name) {
            case "catcode":
                this.state.define(this.state.catcodes, code, value, global);
                return;
            case "mathcode":
            case "Umathcodenum":
                this.state.define(this.state.mathcodes, code, value, global);
                return;
            case "delcode":
                this.state.define(this.state.delcodes, code, value, global);
                return;
            case "lccode":
                this.state.define(this.state.lccodes, code, value, global);
                return;
            case "uccode":
                this.state.define(this.state.uccodes, code, value, global);
                return;
            default:
                this.state.define(this.state.sfcodes, code, value, global);
                return;
        }
    }

    changeCase(upper: boolean): void {
        // tex.web §1288: the characters of the text change by \lccode or \uccode when not zero, and the text is read again.
        const tokens: Array<TexToken> = this.scanToks(upper ? "uppercase" : "lowercase", false, false)[1];
        this.backList(tokens.map((token: TexToken): TexToken => {
            if (token.category === TexTokenizer.CONTROL || token.category === TexTokenizer.OUT_PARAMETER) {
                return token;
            }
            const code: number = token.text.codePointAt(0) as number;
            const mapped: number = upper ? this.state.uppercase(code) : this.state.lowercase(code);
            return mapped === 0 || mapped === code ? token : { category: token.category, text: String.fromCodePoint(mapped) };
        }));
    }

    allocate(kind: string, start: number): number {
        // LaTeX's \newcount and its relatives take the next free register, globally.
        const next: number = this.allocated.get(kind) ?? start;
        this.allocated.set(kind, next + 1);
        return next;
    }

    readArgument(name: string): Array<TexToken> {
        // An undelimited argument as a macro takes it: spaces skipped, one token or a balanced group without its braces.
        return [...(this.undelimited(name, true) ?? [])];
    }

    readOptional(name: string): Array<TexToken> | undefined {
        // LaTeX's \@ifnextchar[: spaces are skipped to look for the bracket.
        for (;;) {
            const token: TexToken | undefined = this.getNext();
            if (token === undefined) {
                return undefined;
            }
            if (token.category === TexTokenizer.SPACER) {
                continue;
            }
            if (token.category === TexTokenizer.OTHER && token.text === "[") {
                return this.bracketed(name);
            }
            this.backInput(token);
            return undefined;
        }
    }

    readStar(): boolean {
        // LaTeX's \@ifstar.
        for (;;) {
            const token: TexToken | undefined = this.getNext();
            if (token === undefined) {
                return false;
            }
            if (token.category === TexTokenizer.SPACER) {
                continue;
            }
            if (token.category === TexTokenizer.OTHER && token.text === "*") {
                return true;
            }
            this.backInput(token);
            return false;
        }
    }

    peekNonBlank(): TexToken | undefined {
        // The next token without expansion, spaces skipped, as \futurelet after LaTeX's \@ifnextchar sees it.
        for (;;) {
            const token: TexToken | undefined = this.getNext();
            if (token === undefined) {
                return undefined;
            }
            if (token.category !== TexTokenizer.SPACER) {
                this.backInput(token);
                return token;
            }
        }
    }

    expandedText(tokens: ReadonlyArray<TexToken>): string {
        // The characters of a list once expanded, as \csname reads them.
        return this.listText(this.expandedTokens(tokens));
    }

    expandedTokens(tokens: ReadonlyArray<TexToken>): Array<TexToken> {
        // The tokens of a list fully expanded, as \edef stores them.
        this.backList([...tokens, { category: TexTokenizer.RIGHT_BRACE, text: "}" }]);
        const body: Array<TexToken> = [];
        let depth: number = 1;
        for (;;) {
            if (this.pending.length > 0) {
                body.push(...this.pending);
                this.pending = [];
                continue;
            }
            const token: TexToken | undefined = this.expandedForDefinition();
            if (token === undefined) {
                return body;
            }
            if (token.category === TexTokenizer.END_MARK) {
                continue;
            }
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE && --depth === 0) {
                return body;
            }
            body.push(token);
        }
    }
}
