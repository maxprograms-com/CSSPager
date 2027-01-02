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

import type { TexMacros } from "./TexMacros.js";
import type { TexAtom, TexCell, TexHItem, TexHList, TexList, TexMeaning, TexNode, TexNucleus, TexRow, TexRule, TexTable, TexToken, TexVBox } from "./TexNodes.js";
import type { TexNumbering, TexTarget } from "./TexParser.js";
import { TexParser } from "./TexParser.js";
import { TexState } from "./TexState.js";
import { TexTokenizer } from "./TexTokenizer.js";

interface TexColumn {
    align: string;
    width?: number;
    before: ReadonlyArray<TexToken>;
    after: ReadonlyArray<TexToken>;
    material?: ReadonlyArray<TexToken>;
    paddingStart: number;
    paddingEnd: number;
    borderStart?: string;
    borderEnd?: string;
}

interface TexPreamble {
    columns: Array<TexColumn>;
    logical: Array<number>;
}

interface TexSpecification {
    columns: Array<TexColumn>;
    logical: Array<number>;
    before: Array<TexToken>;
    rules: number;
    material?: ReadonlyArray<TexToken>;
    suppress: boolean;
    last?: TexColumn;
}

interface TexContext {
    terminator?: string;
    halign: boolean;
    math: boolean;
    style: number;
    display: boolean;
    layout: string;
    columns: Array<TexColumn>;
    logical: Array<number>;
    periodic: number;
    limit: number;
    generator: string;
    pairGap: number;
    sidePadding: number;
    ownNumbers: boolean;
    numbered: boolean;
    perRow: boolean;
    emptyOrd: boolean;
    vertical: string;
    amsBreak: boolean;
    vbox: boolean;
    strut: boolean;
    jot: boolean;
    width?: number;
    crRow?: TexRow;
}

interface TexCellResult {
    cell: TexCell;
    reason: string;
}

const CONTROL: number = TexTokenizer.CONTROL;
const ENVIRONMENTS: ReadonlyArray<string> = ["array", "tabular", "tabular*", "subarray", "matrix", "MT@matrix", "smallmatrix", "MT@smallmatrix", "aligned", "alignedat", "gathered", "split", "align",
    "align*", "flalign", "flalign*", "alignat", "alignat*", "gather", "gather*", "multline", "multline*", "eqnarray", "eqnarray*", "equation", "equation*", "CD",
    "MT@gathered", "MT@multlined", "crampedsubarray", "MT@cases"];
const POSITIONS: ReadonlySet<string> = new Set<string>(["t", "c", "b"]);
const COMMANDS: ReadonlyArray<string> = ["hline", "cline", "multicolumn", "hdotsfor", "intertext", "shortintertext", "shoveleft", "shoveright", "newcolumntype", "@cd",
    "@cdput", "MT@vskip", "MT@untag", "oalign", "ooalign", "bordermatrix", "displaylines", "eqalign", "eqalignno", "leqalignno"];
const PLAIN_SPACING: ReadonlySet<string> = new Set<string>(["eqnarray", "displaylines", "eqalign", "eqalignno", "leqalignno"]);
const DISPLAYS: ReadonlySet<string> = new Set<string>(["align", "align*", "flalign", "flalign*", "alignat", "alignat*", "gather", "gather*", "multline",
    "multline*", "eqnarray", "eqnarray*"]);
const OVERFLOW: string = "Extra alignment tab has been changed to \\cr";
const BIG_SIZE: number = 1.5;
const X_HEIGHT: number = 0.430555;

export class TexAlignment {

    private readonly parser: TexParser;
    private readonly columnTypes: Map<string, readonly [number, ReadonlyArray<TexToken>]> = new Map<string, readonly [number, ReadonlyArray<TexToken>]>();
    private readonly pending: Array<TexNode> = [];
    private shove: string | undefined;
    private shoveKern: number = 0;
    private multlined: boolean = false;
    private untag: boolean = false;
    private colsep: number | undefined;
    private arstrut: TexRule | undefined;

    constructor(parser: TexParser) {
        this.parser = parser;
    }

    names(): ReadonlyArray<string> {
        const names: Array<string> = [...COMMANDS];
        for (const name of ENVIRONMENTS) {
            names.push(name, "end" + name);
        }
        return names;
    }

    handles(name: string): boolean {
        return ENVIRONMENTS.includes(name) || COMMANDS.includes(name) || (name.startsWith("end") && ENVIRONMENTS.includes(name.substring(3)));
    }

    run(name: string, token: TexToken, target: TexTarget): string | undefined {
        const parser: TexParser = this.parser;
        switch (name) {
            case "hline":
            case "cline":
                // ltxtabular: \hline and \cline are \noalign material, which is only allowed at the start of a row.
                parser.problem("Misplaced \\noalign");
                if (name === "cline") {
                    parser.macros.readArgument(name);
                }
                return undefined;
            case "multicolumn":
                parser.problem("Misplaced \\omit");
                parser.macros.readArgument(name);
                parser.macros.readArgument(name);
                return undefined;
            case "hdotsfor":
                // amsmath: \hdotsfor is a \multicolumn, whose \omit is only allowed at the start of a cell.
                parser.problem("Misplaced \\omit");
                parser.macros.readOptional(name);
                parser.macros.readArgument(name);
                return undefined;
            case "intertext":
            case "shortintertext":
                parser.problem("Invalid use of \\" + name);
                parser.macros.readArgument(name);
                return undefined;
            case "shoveleft":
            case "shoveright":
                // amsmath: the line of multline that holds the command is set flush left or right; mathtools.dtx, \MT_shoveleft:wn and
                // \MT_shoveright:wn: in multlined an \hfilneg takes away the fill on that side, and the optional kern stands at that edge.
                this.shove = name === "shoveleft" ? "left" : "right";
                this.shoveKern = 0;
                if (this.multlined) {
                    const kern: Array<TexToken> | undefined = parser.macros.readOptional(name);
                    if (kern !== undefined) {
                        this.shoveKern = parser.rem(parser.dimension(kern));
                    }
                }
                parser.macros.backList(parser.macros.readArgument(name));
                return undefined;
            case "newcolumntype":
                this.newColumnType();
                return undefined;
            case "MT@vskip":
                // mathtools.dtx, \MTFlushSpaceAbove and \MTFlushSpaceBelow: \noalign{\vskip...}, only allowed between rows.
                parser.problem("Misplaced \\noalign");
                return undefined;
            case "MT@untag":
                this.untag = true;
                return undefined;
            case "oalign":
            case "ooalign":
                this.overAlign(name, token, target);
                return undefined;
            case "bordermatrix":
            case "displaylines":
            case "eqalign":
            case "eqalignno":
            case "leqalignno":
                if (target.math === undefined) {
                    parser.insertDollar(token);
                } else if (name === "bordermatrix") {
                    this.borderMatrix(target.math);
                } else {
                    this.plainAlignment(name, target.math);
                }
                return undefined;
            case "@cd":
                return this.cdArrow(target);
            case "@cdput":
                if (target.math !== undefined) {
                    target.math.push(...this.pending.splice(0, this.pending.length));
                }
                return undefined;
            default:
                break;
        }
        if (name.startsWith("end") && !ENVIRONMENTS.includes(name)) {
            // An end met outside its environment does nothing; \@checkend reports the mismatch.
            return undefined;
        }
        return this.environment(name, token, target);
    }

    private environment(name: string, token: TexToken, target: TexTarget): string | undefined {
        const parser: TexParser = this.parser;
        if ((name === "equation" || name === "equation*" || DISPLAYS.has(name) || name.startsWith("tabular")) && parser.beginParagraph(token, target)) {
            return undefined;
        }
        if (name === "equation" || name === "equation*") {
            if (target.text === undefined) {
                parser.problem("Bad math environment delimiter");
                return undefined;
            }
            parser.displayMath(target.text, "end" + name, name === "equation");
            parser.ignoreAfterEnd = true;
            return undefined;
        }
        if (DISPLAYS.has(name)) {
            if (target.text === undefined) {
                // amsmath: a display alignment inside a formula is set as the inner environment of the same kind.
                parser.problem("Erroneous nesting of equation structures;\ntrying to recover with `" + (name.startsWith("gather") ? "gathered" : "aligned") + "'");
                this.inner(name.startsWith("gather") ? "gathered" : "aligned", target.math as TexList, "end" + name);
                return undefined;
            }
            this.display(name, target.text);
            return undefined;
        }
        if (name === "tabular" || name === "tabular*") {
            const table: TexTable = this.tabular(name);
            parser.appendNucleus(target, table);
            return undefined;
        }
        if (target.math === undefined) {
            parser.insertDollar(token);
            return undefined;
        }
        this.inner(name, target.math, "end" + name);
        return undefined;
    }

    private inner(name: string, list: TexList, terminator: string): void {
        const parser: TexParser = this.parser;
        const colsep: number = parser.rem(parser.state.integer("arraycolsep"));
        const context: TexContext = this.context(terminator, true, 1, "array");
        switch (name) {
            case "array": {
                context.vertical = this.position();
                const preamble: TexPreamble = this.preamble(parser.macros.readArgument(name), colsep);
                context.columns = preamble.columns;
                context.logical = preamble.logical;
                list.push({ kind: "atom", texClass: "ord", nucleus: this.arrayBuild(context, colsep) });
                return;
            }
            case "subarray":
            case "crampedsubarray": {
                // amsmath: one column in script style, flush left or centered, its rows set close; mathtools' crampedsubarray sets each
                // cell through \MT_cramped_internal:Nn \scriptstyle.
                const align: string = parser.expandText(parser.macros.readArgument(name)).trim();
                context.style = 2;
                context.columns = [this.column(align === "l" ? "left" : "center", 0)];
                context.logical = [0];
                context.limit = 1;
                context.layout = "subarray";
                if (name === "crampedsubarray") {
                    const table: TexTable = this.build(context);
                    for (const row of table.rows) {
                        for (const cell of row.cells) {
                            cell.list = [{ kind: "atom", texClass: "ord", nucleus: { kind: "padded", phantom: false, cramped: true, body: cell.list ?? [] } }];
                        }
                    }
                    list.push({ kind: "atom", texClass: "ord", nucleus: table });
                    return;
                }
                break;
            }
            case "matrix":
            case "MT@matrix": {
                // amsmath: an array of at most MaxMatrixCols centered columns, \arraycolsep on either side of each, the outer two
                // cancelled by \hskip -\arraycolsep; mathtools' matrix* makes all of them flush left, centered or flush right.
                context.generator = "center";
                if (name === "MT@matrix") {
                    const align: string = parser.expandText(parser.macros.readArgument(name)).trim();
                    context.generator = align === "l" ? "left" : (align === "r" ? "right" : "center");
                }
                context.limit = parser.integer([parser.control("c@MaxMatrixCols")]);
                context.sidePadding = colsep;
                context.layout = "matrix";
                const matrix: TexTable = this.arrayBuild(context, colsep);
                this.trimEdges(matrix);
                list.push({ kind: "atom", texClass: "ord", nucleus: matrix });
                return;
            }
            case "smallmatrix":
            case "MT@smallmatrix": {
                // amsmath: centered columns in script style with \thickspace between them; mathtools' smallmatrix* makes all of
                // them flush left, centered or flush right.
                context.style = 2;
                context.generator = "center";
                if (name === "MT@smallmatrix") {
                    const align: string = parser.expandText(parser.macros.readArgument(name)).trim();
                    context.generator = align === "l" ? "left" : (align === "r" ? "right" : "center");
                }
                context.limit = Number.POSITIVE_INFINITY;
                // The \thickspace of the template is outside the $...$, so \tmspace is \kern.2777em of the text font, not of the script style.
                context.pairGap = 0.2777 * parser.size() / 10;
                context.layout = "smallmatrix";
                // amsmath: \null\, before the \vcenter of the matrix and \, after it; mathtools puts smallmatrix-inner-space there.
                const space: TexToken = parser.control(name === "MT@smallmatrix" ? "MT@smallspace" : ",");
                list.push(...parser.mathArgument([parser.control("null"), space]));
                list.push({ kind: "atom", texClass: "ord", nucleus: this.build(context) });
                parser.macros.backList([space]);
                return;
            }
            case "aligned":
            case "alignedat":
            case "split": {
                // amsmath: pairs of columns, right then left, in display style; aligned puts \minalignsep between pairs, alignedat
                // nothing, and split has one pair and only belongs in a display.
                if (name === "split" && !(parser.macros.mode === 3 && !parser.macros.inner)) {
                    parser.problem("\\begin{split} won't work here");
                }
                context.vertical = name === "split" ? "center" : this.position();
                context.style = 0;
                context.generator = "align";
                context.emptyOrd = true;
                context.amsBreak = true;
                context.jot = true;
                if (name === "alignedat") {
                    context.limit = 2 * parser.integer(parser.macros.readArgument(name));
                } else if (name === "split") {
                    context.limit = 2;
                } else {
                    context.pairGap = 1;
                }
                context.layout = "aligned";
                break;
            }
            case "gathered":
                context.vertical = this.position();
                context.style = 0;
                context.generator = "center";
                context.limit = 1;
                context.amsBreak = true;
                context.jot = true;
                context.layout = "gathered";
                break;
            case "MT@gathered":
                // mathtools.dtx, MT_gathered_env: one column whose template is \MT_gathered_pre: \strut@$\displaystyle#$ \MT_gathered_post:,
                // so the code that \newgathered gives places each line.
                context.vertical = this.position();
                context.style = 0;
                context.limit = 1;
                context.amsBreak = true;
                context.jot = true;
                context.layout = "gathered";
                context.columns = [{ ...this.column("left", 0), before: [parser.control("MT@gatheredpre")], after: [parser.control("MT@gatheredpost")] }];
                context.logical = [0];
                break;
            case "MT@multlined":
                this.multlinedOptions(context);
                break;
            case "MT@cases": {
                // mathtools.dtx, \MT_start_cases:nnnn: a \vcenter of an \ialign whose two templates \newcases gives, the column space
                // starting the second; the \strut@ of each template only sets the row height, which the math layout gives the rows.
                const templates: Array<TexToken> = parser.macros.readArgument(name);
                parser.macros.backList([...templates, parser.control("cr")]);
                const cases: TexContext = this.context(terminator, false, -1, "cases");
                cases.amsBreak = true;
                cases.jot = true;
                this.templates(cases);
                const saved: readonly [number, boolean] = parser.setMode(2, true);
                const table: TexTable = this.build(cases);
                parser.restoreMode(saved);
                list.push({ kind: "atom", texClass: "ord", nucleus: table });
                return;
            }
            case "CD":
                this.cd(list, terminator);
                return;
            default:
                break;
        }
        if (name === "aligned" || name === "alignedat" || name === "gathered" || name === "MT@gathered" || name === "MT@multlined") {
            // amsmath.dtx, \start@aligned; mathtools.dtx, MT_gathered_env and \MT_mult_internal:n: \alignedspace@left before the box.
            list.push(...parser.mathArgument([parser.control("alignedspace@left")]));
        }
        const table: TexTable = this.build(context);
        list.push({ kind: "atom", texClass: "ord", nucleus: table });
    }

    private context(terminator: string | undefined, math: boolean, style: number, layout: string): TexContext {
        const context: TexContext = { halign: false, math, style, display: false, layout, columns: [], logical: [], periodic: -1, limit: Number.POSITIVE_INFINITY,
            generator: "", pairGap: 0, sidePadding: 0, ownNumbers: false, numbered: false, perRow: true, emptyOrd: false, vertical: "center", amsBreak: false,
            vbox: false, strut: false, jot: false };
        if (terminator !== undefined) {
            context.terminator = terminator;
        }
        return context;
    }

    private column(align: string, padding: number): TexColumn {
        return { align, before: [], after: [], paddingStart: padding, paddingEnd: padding };
    }

    private position(): string {
        // LaTeX and amsmath: [t] and [b] align the first or last row with the surrounding baseline.
        const option: Array<TexToken> | undefined = this.parser.macros.readOptional("array");
        const text: string = option === undefined ? "" : this.parser.expandText(option).trim();
        return text === "t" ? "top" : (text === "b" ? "bottom" : "center");
    }

    private tabular(name: string): TexTable {
        const parser: TexParser = this.parser;
        let width: number | undefined;
        if (name === "tabular*") {
            width = parser.rem(parser.dimension(parser.macros.readArgument(name)));
        }
        const context: TexContext = this.context("end" + name, false, -1, "tabular");
        context.vertical = this.position();
        const colsep: number = parser.rem(parser.state.integer("tabcolsep"));
        const preamble: TexPreamble = this.preamble(parser.macros.readArgument(name), colsep);
        context.columns = preamble.columns;
        context.logical = preamble.logical;
        if (width !== undefined) {
            context.width = width;
        }
        const saved: readonly [number, boolean] = parser.setMode(2, true);
        const table: TexTable = this.arrayBuild(context, colsep);
        parser.restoreMode(saved);
        return table;
    }

    private display(name: string, items: TexHList): void {
        // amsmath's display environments: the alignment is a display of its own, numbered line by line unless starred.
        const parser: TexParser = this.parser;
        parser.endLines(items);
        const base: string = name.endsWith("*") ? name.substring(0, name.length - 1) : name;
        const context: TexContext = this.context("end" + name, true, 0, base);
        context.display = true;
        context.ownNumbers = true;
        context.numbered = !name.endsWith("*");
        context.amsBreak = true;
        context.jot = true;
        switch (base) {
            case "align":
            case "flalign":
                context.generator = "align";
                context.emptyOrd = true;
                break;
            case "alignat":
                context.generator = "align";
                context.emptyOrd = true;
                context.limit = 2 * parser.integer(parser.macros.readArgument(name));
                break;
            case "gather":
                context.generator = "center";
                context.limit = 1;
                break;
            case "multline":
                context.generator = "center";
                context.limit = 1;
                context.perRow = false;
                break;
            default: {
                // ltmath.dtx: eqnarray is three columns, right in display style, centered in text style with 2\arraycolsep on each
                // side, left in display style.
                const colsep: number = 2 * parser.rem(parser.state.integer("arraycolsep"));
                const middle: TexColumn = this.column("center", 0);
                middle.paddingStart = colsep;
                middle.paddingEnd = colsep;
                middle.before = [parser.control("textstyle")];
                context.columns = [this.column("right", 0), middle, this.column("left", 0)];
                context.logical = [0, 1, 2];
                context.limit = 3;
                context.amsBreak = false;
                context.layout = "eqnarray";
                break;
            }
        }
        const saved: readonly [number, boolean] = parser.setMode(3, false);
        const table: TexTable = this.build(context);
        parser.restoreMode(saved);
        if (base === "multline") {
            this.multline(table);
        }
        items.push({ kind: "math", formula: parser.formula([{ kind: "atom", texClass: "ord", nucleus: table }], true), size: parser.size() });
        parser.macros.mode = 2;
        parser.resetLigature();
        parser.ignoreAfterEnd = true;
    }

    private multline(table: TexTable): void {
        // amsmath: the first line flush left and the last flush right, each \multlinegap from its margin, the others centered;
        // the one number goes with the last line, or the first with leqno.
        const gap: number = this.parser.rem(this.parser.state.integer("multlinegap"));
        const rows: Array<TexRow> = table.rows.filter((row: TexRow) => row.intertext === undefined);
        for (let index: number = 0; index < rows.length; index++) {
            const cell: TexCell | undefined = rows[index].cells[0];
            if (cell === undefined || cell.align !== "center" || (cell.paddingStart !== 0 || cell.paddingEnd !== 0)) {
                continue;
            }
            if (rows.length > 1 && index === 0) {
                cell.align = "left";
                cell.paddingStart = gap;
            } else if (rows.length > 1 && index === rows.length - 1) {
                cell.align = "right";
                cell.paddingEnd = gap;
            }
        }
        const tagged: TexRow | undefined = table.rows.find((row: TexRow) => row.tag !== undefined);
        if (tagged !== undefined && rows.length > 0) {
            const tag: TexHList = tagged.tag as TexHList;
            delete tagged.tag;
            (this.parser.leqno ? rows[0] : rows[rows.length - 1]).tag = tag;
        }
    }

    private multlinedOptions(context: TexContext): void {
        // mathtools.dtx, multlined: up to two optional arguments, each a position t, c or b or a width; the keys multlined-pos and
        // multlined-width give the defaults, and the box is as wide as that width or its widest line.
        const parser: TexParser = this.parser;
        let position: string = parser.expandText([parser.control("MT@multpos")]).trim();
        let width: number = parser.rem(parser.dimension([parser.control("MT@multwidth")]));
        for (let count: number = 0; count < 2; count++) {
            const option: Array<TexToken> | undefined = parser.macros.readOptional("multlined");
            if (option === undefined) {
                break;
            }
            const text: string = parser.expandText(option).trim();
            if (POSITIONS.has(text)) {
                position = text;
            } else if (text !== "") {
                width = parser.rem(parser.dimension(option));
            }
        }
        if (!POSITIONS.has(position)) {
            parser.problem("Invalid position specifier. I'll try to recover with `c'");
            position = "c";
        }
        context.vertical = position === "t" ? "top" : (position === "b" ? "bottom" : "center");
        context.style = 0;
        context.generator = "center";
        context.limit = 1;
        context.amsBreak = true;
        context.jot = true;
        context.layout = "multlined";
        if (width > 0) {
            context.width = width;
        }
    }

    private multlinedLines(table: TexTable, shoves: ReadonlyMap<TexRow, readonly [string, number]>): void {
        // mathtools.dtx, \MT_mult_internal:n: each line is \hfil x\hfil; an \hfilneg takes away the fill before the first line and after
        // the last, which keep firstline-afterskip after them and lastline-preskip before them; \shoveleft and \shoveright add another.
        const parser: TexParser = this.parser;
        const after: number = parser.rem(parser.dimension([parser.control("MT@multleft")]));
        const before: number = parser.rem(parser.dimension([parser.control("MT@multright")]));
        const rows: Array<TexRow> = table.rows.filter((row: TexRow) => row.intertext === undefined);
        for (let index: number = 0; index < rows.length; index++) {
            const cell: TexCell | undefined = rows[index].cells[0];
            if (cell === undefined) {
                continue;
            }
            let left: number = index === 0 ? 0 : 1;
            let right: number = index === rows.length - 1 ? 0 : 1;
            if (rows.length > 1 && index === 0) {
                cell.paddingEnd += after;
            }
            if (rows.length > 1 && index === rows.length - 1) {
                cell.paddingStart += before;
            }
            const shove: readonly [string, number] | undefined = shoves.get(rows[index]);
            if (shove !== undefined && shove[0] === "left") {
                left--;
                cell.paddingStart += shove[1];
            } else if (shove !== undefined) {
                right--;
                cell.paddingEnd += shove[1];
            }
            // tex.web §658: the fill glue on each side shares the room; with no fill in all, the line stays at the left.
            cell.align = left + right <= 0 || left <= 0 ? "left" : (right <= 0 ? "right" : "center");
        }
    }

    private preamble(tokens: ReadonlyArray<TexToken>, colsep: number): TexPreamble {
        // ltxtabular and array.sty: l c r, p m b with a width, | rules, @ and ! material between columns, > and < declarations,
        // *{n}{spec} repetition, and the types of \newcolumntype.
        const parser: TexParser = this.parser;
        const queue: Array<TexToken> = [...tokens];
        const builder: TexSpecification = { columns: [], logical: [], before: [], rules: 0, suppress: false };
        while (queue.length > 0) {
            const token: TexToken = queue.shift() as TexToken;
            if (token.category === TexTokenizer.SPACER) {
                continue;
            }
            if (token.category === CONTROL) {
                const meaning: TexMeaning | undefined = parser.macros.meaning(token);
                if (meaning !== undefined && meaning.type === "macro") {
                    queue.unshift(...parser.macros.expandedTokens([token]));
                    continue;
                }
            }
            const letter: string = token.category === CONTROL ? "" : token.text;
            const custom: readonly [number, ReadonlyArray<TexToken>] | undefined = letter === "" ? undefined : this.columnTypes.get(letter);
            if (custom !== undefined) {
                const values: Array<Array<TexToken>> = [];
                for (let index: number = 0; index < custom[0]; index++) {
                    values.push(this.queueArgument(queue));
                }
                queue.unshift(...custom[1].flatMap((item: TexToken): ReadonlyArray<TexToken> => item.category === TexTokenizer.OUT_PARAMETER
                    ? values[item.text.charCodeAt(0) - 0x31] ?? [] : [item]));
                continue;
            }
            switch (letter) {
                case "l":
                case "c":
                case "r":
                    this.place(builder, this.column(letter === "l" ? "left" : (letter === "r" ? "right" : "center"), colsep));
                    break;
                case "p":
                case "m":
                case "b": {
                    const column: TexColumn = this.column("left", colsep);
                    column.width = parser.rem(parser.dimension(this.queueArgument(queue)));
                    this.place(builder, column);
                    break;
                }
                case "|":
                    builder.rules++;
                    break;
                case "@":
                case "!":
                    this.closeRules(builder);
                    builder.material = this.queueArgument(queue);
                    builder.suppress = letter === "@";
                    break;
                case ">":
                    builder.before = [...builder.before, ...this.queueArgument(queue)];
                    break;
                case "<": {
                    const after: Array<TexToken> = this.queueArgument(queue);
                    if (builder.last !== undefined) {
                        builder.last.after = [...builder.last.after, ...after];
                    }
                    break;
                }
                case "*": {
                    const count: number = parser.integer(this.queueArgument(queue));
                    const body: Array<TexToken> = this.queueArgument(queue);
                    const repeated: Array<TexToken> = [];
                    for (let index: number = 0; index < count; index++) {
                        repeated.push(...body);
                    }
                    queue.unshift(...repeated);
                    break;
                }
                default:
                    parser.problem("Illegal character in array arg");
                    break;
            }
        }
        this.closeRules(builder);
        this.closeMaterial(builder);
        if (builder.logical.length === 0) {
            parser.problem("Illegal character in array arg");
            builder.logical.push(builder.columns.length);
            builder.columns.push(this.column("center", colsep));
        }
        return { columns: builder.columns, logical: builder.logical };
    }

    private place(builder: TexSpecification, column: TexColumn): void {
        // The material before a column becomes a column of its own; @ takes away the padding on both sides of it.
        if (builder.material !== undefined && builder.suppress) {
            column.paddingStart = 0;
        }
        this.closeMaterial(builder);
        if (builder.rules > 0) {
            if (builder.last === undefined) {
                column.borderStart = this.rule(builder.rules);
            } else {
                builder.last.borderEnd = this.rule(builder.rules);
            }
            builder.rules = 0;
        }
        column.before = builder.before;
        builder.before = [];
        builder.logical.push(builder.columns.length);
        builder.columns.push(column);
        builder.last = column;
    }

    private closeRules(builder: TexSpecification): void {
        if (builder.rules > 0 && builder.last !== undefined) {
            builder.last.borderEnd = this.rule(builder.rules);
            builder.rules = 0;
        }
    }

    private closeMaterial(builder: TexSpecification): void {
        const material: ReadonlyArray<TexToken> | undefined = builder.material;
        if (material === undefined) {
            return;
        }
        if (material.length > 0) {
            builder.columns.push({ align: "center", before: [], after: [], material, paddingStart: 0, paddingEnd: 0 });
        }
        if (builder.suppress && builder.last !== undefined) {
            builder.last.paddingEnd = 0;
        }
        delete builder.material;
        builder.suppress = false;
    }

    private queueArgument(queue: Array<TexToken>): Array<TexToken> {
        // An argument in a list of tokens: a group without its braces, or one token, spaces before it skipped.
        while (queue.length > 0 && queue[0].category === TexTokenizer.SPACER) {
            queue.shift();
        }
        const first: TexToken | undefined = queue.shift();
        if (first === undefined) {
            return [];
        }
        if (first.category !== TexTokenizer.LEFT_BRACE) {
            return [first];
        }
        const result: Array<TexToken> = [];
        let depth: number = 1;
        while (queue.length > 0) {
            const token: TexToken = queue.shift() as TexToken;
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE && --depth === 0) {
                return result;
            }
            result.push(token);
        }
        return result;
    }

    private rule(count: number): string {
        // ltxtabular: a rule is \arrayrulewidth wide; || is two rules \doublerulesep apart.
        const parser: TexParser = this.parser;
        const width: number = parser.rem(parser.state.integer("arrayrulewidth"));
        if (count === 1) {
            return parser.cssLength(width) + " solid";
        }
        return parser.cssLength(count * width + (count - 1) * parser.rem(parser.state.integer("doublerulesep"))) + " double";
    }

    private newColumnType(): void {
        // array.sty: \newcolumntype{X}[n]{spec}.
        const macros: TexMacros = this.parser.macros;
        const name: string = this.parser.expandText(macros.readArgument("newcolumntype")).trim();
        const count: Array<TexToken> | undefined = macros.readOptional("newcolumntype");
        const parameters: number = count === undefined ? 0 : this.parser.integer(count);
        const body: ReadonlyArray<TexToken> = macros.scanToks("newcolumntype", true, false, parameters)[1];
        if (name.length !== 1) {
            this.parser.problem("Illegal character in array arg");
            return;
        }
        this.columnTypes.set(name, [parameters, body]);
    }

    private columnAt(context: TexContext, index: number): TexColumn | undefined {
        if (index < context.logical.length) {
            return context.columns[context.logical[index]];
        }
        if (index >= context.limit) {
            return undefined;
        }
        let column: TexColumn;
        if (context.generator === "align") {
            column = this.column(index % 2 === 0 ? "right" : "left", 0);
            if (index > 0 && index % 2 === 0) {
                column.paddingStart = context.pairGap;
            }
        } else if (context.generator === "center" || context.generator === "left" || context.generator === "right") {
            column = this.column(context.generator, context.sidePadding);
            if (index > 0) {
                column.paddingStart += context.pairGap;
            }
        } else if (context.periodic >= 0 && context.periodic < context.logical.length) {
            const period: number = context.logical.length - context.periodic;
            const source: TexColumn = context.columns[context.logical[context.periodic + (index - context.periodic) % period]];
            column = { ...source };
        } else {
            return undefined;
        }
        while (context.logical.length < index) {
            context.logical.push(context.columns.length);
            context.columns.push(this.column("center", 0));
        }
        context.logical.push(context.columns.length);
        context.columns.push(column);
        return column;
    }

    private arrayBuild(context: TexContext, colsep: number): TexTable {
        // lttab.dtx, \array and \@tabular: \@acol and \@arstrutbox, \arraystretch times \strutbox, are set inside the array, so
        // a \multicolumn in an alignment nested in its cells still uses them; the first template of each row starts with \@arstrut.
        const parser: TexParser = this.parser;
        const outerColsep: number | undefined = this.colsep;
        const outerStrut: TexRule | undefined = this.arstrut;
        const skip: number = parser.rem(parser.state.glue("baselineskip").width);
        const stretch: number = Number.parseFloat(parser.expandText([parser.control("arraystretch")]));
        const factor: number = Number.isFinite(stretch) ? stretch : 1;
        this.colsep = colsep;
        this.arstrut = { kind: "rule", width: 0, height: 0.7 * factor * skip, depth: 0.3 * factor * skip, visible: false };
        context.strut = true;
        const table: TexTable = this.build(context);
        table.strut = true;
        this.colsep = outerColsep;
        this.arstrut = outerStrut;
        return table;
    }

    private addStrut(cell: TexCell, strut: TexRule, end: boolean): void {
        if (cell.list !== undefined) {
            if (end) {
                cell.list.push({ ...strut });
            } else {
                cell.list.unshift({ ...strut });
            }
        } else if (cell.text !== undefined) {
            const item: TexHItem = { kind: "box", nucleus: { kind: "list", list: [{ ...strut }] }, size: this.parser.size() };
            if (end) {
                cell.text.push(item);
            } else {
                cell.text.unshift(item);
            }
        }
    }

    private build(context: TexContext): TexTable {
        // tex.web §768 to §812: the alignment, row by row and cell by cell; LaTeX's environments end at their \end.
        const parser: TexParser = this.parser;
        const table: TexTable = { kind: "table", rows: [], columns: 0, layout: context.layout, display: context.display, vertical: context.vertical, pairs: 0 };
        if (context.width !== undefined) {
            table.width = context.width;
        }
        const jot: number = context.jot ? parser.rem(parser.state.integer("jot")) : 0;
        parser.state.enterGroup(TexState.ALIGN_GROUP);
        if (context.terminator !== undefined) {
            parser.pushTerminator(context.terminator, TexState.ALIGN_GROUP);
        }
        const outer: TexNumbering | undefined = parser.numbering;
        const outerUntag: boolean = this.untag;
        const outerMultlined: boolean = this.multlined;
        this.multlined = context.layout === "multlined";
        const shoves: Map<TexRow, readonly [string, number]> = new Map<TexRow, readonly [string, number]>();
        const shared: TexNumbering = { suppressed: false, labels: [] };
        let clines: Array<readonly [number, number]> = [];
        let finished: boolean = false;
        while (!finished) {
            const row: TexRow = { cells: [], depth: 0, gap: 0 };
            let lines: number = 0;
            let ended: boolean = false;
            for (;;) {
                const token: TexToken | undefined = parser.macros.nonBlank();
                if (token === undefined) {
                    ended = true;
                    break;
                }
                const name: string | undefined = parser.macros.primitiveName(token);
                if (name === "hline") {
                    lines++;
                    continue;
                }
                if (name === "cline") {
                    clines.push(this.clineRange());
                    continue;
                }
                if (name === "MT@vskip") {
                    // mathtools.dtx: the \\ before the \noalign ended an empty row, one \baselineskip from the row above, and the skip
                    // of the command is written without the \baselineskip that takes that row away.
                    const previous: TexRow | undefined = table.rows[table.rows.length - 1];
                    if (previous !== undefined && previous.intertext === undefined && previous.cells.every((cell: TexCell) => this.isEmptyCell(cell))) {
                        table.rows.pop();
                    }
                    row.skip = (row.skip ?? 0) + parser.rem(parser.dimension(parser.macros.readArgument(name)));
                    continue;
                }
                if (name === "noalign") {
                    const items: TexHList = parser.textGroup(TexParser.VBOX);
                    if (items.some((item: TexHItem) => item.kind !== "par" && item.kind !== "hspace")) {
                        table.rows.push({ cells: [], depth: 0, gap: 0, intertext: items });
                    }
                    continue;
                }
                if ((name === "intertext" || name === "shortintertext") && context.display) {
                    // amsmath: \intertext sets a paragraph between two lines of the alignment.
                    const saved: readonly [number, boolean] = parser.setMode(1, true);
                    const items: TexHList = parser.textArgument(parser.macros.readArgument(name), TexParser.VBOX);
                    parser.restoreMode(saved);
                    table.rows.push({ cells: [], depth: 0, gap: 0, intertext: items });
                    continue;
                }
                if (name === "crcr") {
                    continue;
                }
                if (context.terminator !== undefined && name === context.terminator) {
                    ended = true;
                    break;
                }
                if (token.category === TexTokenizer.RIGHT_BRACE || this.isRightBrace(token)) {
                    // tex.web §785, align_peek: a right brace where a row would start ends the alignment, whatever opened it.
                    ended = true;
                    break;
                }
                parser.macros.backInput(token);
                break;
            }
            if (ended) {
                const previous: TexRow | undefined = this.lastCellRow(table);
                if (previous !== undefined) {
                    this.bottomLines(previous, lines, clines);
                }
                break;
            }
            if (context.ownNumbers) {
                parser.numbering = context.perRow ? { suppressed: false, labels: [] } : shared;
            }
            this.shove = undefined;
            this.untag = false;
            const reason: string = this.row(context, row);
            finished = reason !== "row";
            if (context.crRow === undefined && reason === "row" && parser.cellToken !== undefined && parser.macros.primitiveName(parser.cellToken) === "cr") {
                context.crRow = row;
            }
            if (this.shove !== undefined && row.cells.length > 0) {
                if (this.multlined) {
                    shoves.set(row, [this.shove, this.shoveKern]);
                } else {
                    row.cells[0].align = this.shove;
                }
                this.shove = undefined;
            }
            if (this.untag && context.ownNumbers) {
                // mathtools.dtx, \MT_remove_tag_unless_inner:n: \notag, except in the inner environments, which have no numbers.
                (parser.numbering as TexNumbering).suppressed = true;
            }
            this.topLines(row, lines, clines);
            clines = [];
            if (context.ownNumbers && context.perRow) {
                const tag: TexHList | undefined = parser.finishNumber(parser.numbering as TexNumbering, context.numbered);
                if (tag !== undefined) {
                    row.tag = tag;
                }
            }
            table.rows.push(row);
        }
        if (context.ownNumbers && !context.perRow) {
            const tag: TexHList | undefined = parser.finishNumber(shared, context.numbered);
            const last: TexRow | undefined = this.lastCellRow(table);
            if (tag !== undefined && last !== undefined) {
                last.tag = tag;
            }
        }
        if (this.multlined) {
            this.multlinedLines(table, shoves);
        }
        parser.numbering = outer;
        this.untag = outerUntag;
        this.multlined = outerMultlined;
        if (context.terminator !== undefined) {
            parser.popTerminator();
        }
        parser.leaveGroup();
        if (context.jot && !PLAIN_SPACING.has(context.layout)) {
            this.stackRows(table, context, jot);
        } else if (context.jot) {
            // plain's \openup\jot sets the lines \jot further apart; ltmath.dtx, \@xeqncr: in eqnarray each \\ adds \vskip\jot.
            for (let index: number = 0; index < table.rows.length - 1; index++) {
                table.rows[index].gap = jot;
            }
        }
        for (const row of table.rows) {
            let count: number = 0;
            for (const cell of row.cells) {
                count += cell.span;
            }
            table.columns = Math.max(table.columns, count);
        }
        table.pairs = Math.ceil(table.columns / 2);
        return table;
    }

    private stackRows(table: TexTable, context: TexContext, jot: number): void {
        // amsmath.dtx, \spread@equation: \openup\jot adds \jot to \baselineskip, \lineskip and \lineskiplimit, and every template starts with
        // \strut@, 0.7 and 0.3 of the \baselineskip as it was before; \\[length] is \noalign{\vskip length}, and \intertext is
        // \noalign{\vskip\belowdisplayskip \vbox{...} \vskip\abovedisplayskip}, so the math layout stacks the rows as TeX does.
        const parser: TexParser = this.parser;
        const skip: number = parser.rem(parser.state.glue("baselineskip").width);
        table.vbox = { items: [], size: parser.size(), baselineskip: skip + jot, lineskip: parser.rem(parser.state.glue("lineskip").width) + jot,
            lineskiplimit: parser.rem(parser.state.integer("lineskiplimit")) + jot };
        table.strut = true;
        const strut: TexRule = { kind: "rule", width: 0, height: 0.7 * skip, depth: 0.3 * skip, visible: false };
        const glue: (width: number) => TexRow = (width: number): TexRow =>
            ({ cells: [], depth: 0, gap: 0, glue: { width, stretch: 0, stretchOrder: 0, shrink: 0, shrinkOrder: 0 } });
        const rows: Array<TexRow> = [];
        for (const row of table.rows) {
            if (row.intertext !== undefined) {
                rows.push(glue(parser.rem(parser.state.glue("belowdisplayskip").width)), row, glue(parser.rem(parser.state.glue("abovedisplayskip").width)));
                continue;
            }
            if (row.cells.length === 0) {
                row.cells.push({ span: 1, align: "center", paddingStart: 0, paddingEnd: 0, style: context.style, list: [] });
            }
            this.addStrut(row.cells[0], strut, false);
            const space: number = row.depth;
            row.depth = 0;
            row.gap = 0;
            rows.push(row);
            if (space !== 0) {
                rows.push(glue(space));
            }
        }
        table.rows = rows;
    }

    private trimEdges(table: TexTable): void {
        for (const row of table.rows) {
            if (row.cells.length === 0) {
                continue;
            }
            row.cells[0].paddingStart = 0;
            let count: number = 0;
            for (const cell of row.cells) {
                count += cell.span;
            }
            if (count === table.columns) {
                row.cells[row.cells.length - 1].paddingEnd = 0;
            }
        }
    }

    private isEmptyCell(cell: TexCell): boolean {
        // The {} that amsmath puts at the start of the second column of a pair is no material.
        const list: boolean = cell.list === undefined || cell.list.every((node: TexNode) => node.kind === "atom" && node.nucleus.kind === "list"
            && node.nucleus.list.length === 0 && node.superscript === undefined && node.subscript === undefined);
        return list && (cell.text === undefined || cell.text.length === 0);
    }

    private lastCellRow(table: TexTable): TexRow | undefined {
        for (let index: number = table.rows.length - 1; index >= 0; index--) {
            if (table.rows[index].intertext === undefined) {
                return table.rows[index];
            }
        }
        return undefined;
    }

    private isRightBrace(token: TexToken): boolean {
        const meaning: TexMeaning | undefined = token.category === CONTROL ? this.parser.macros.meaning(token) : undefined;
        return meaning !== undefined && meaning.type === "character" && meaning.category === TexTokenizer.RIGHT_BRACE;
    }

    private clineRange(): readonly [number, number] {
        // ltxtabular: \cline{i-j} rules columns i to j.
        const text: string = this.parser.expandText(this.parser.macros.readArgument("cline"));
        const match: RegExpExecArray | null = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(text);
        if (match === null) {
            this.parser.problem("Missing number, treated as zero");
            return [0, -1];
        }
        return [Number.parseInt(match[1], 10) - 1, Number.parseInt(match[2], 10) - 1];
    }

    private topLines(row: TexRow, lines: number, clines: ReadonlyArray<readonly [number, number]>): void {
        // A rule above a row borders the top of its cells; \cline only of the cells in its columns.
        let column: number = 0;
        for (const cell of row.cells) {
            if (lines > 0) {
                cell.borderTop = this.rule(lines);
            } else if (clines.some((range: readonly [number, number]) => range[0] <= column + cell.span - 1 && range[1] >= column)) {
                cell.borderTop = this.rule(1);
            }
            column += cell.span;
        }
    }

    private bottomLines(row: TexRow, lines: number, clines: ReadonlyArray<readonly [number, number]>): void {
        let column: number = 0;
        for (const cell of row.cells) {
            if (lines > 0) {
                cell.borderBottom = this.rule(lines);
            } else if (clines.some((range: readonly [number, number]) => range[0] <= column + cell.span - 1 && range[1] >= column)) {
                cell.borderBottom = this.rule(1);
            }
            column += cell.span;
        }
    }

    private row(context: TexContext, row: TexRow): string {
        // The cells of one row; returns "row" when another row follows.
        const parser: TexParser = this.parser;
        let index: number = 0;
        let cursor: number = 0;
        let merge: boolean = false;
        for (;;) {
            const column: TexColumn | undefined = this.columnAt(context, index);
            if (column === undefined) {
                return "row";
            }
            const start: number = context.logical[index];
            if (!merge) {
                cursor = this.material(context, row, cursor, start);
            }
            let span: number = 1;
            let override: TexColumn | undefined;
            let omit: boolean = false;
            let dots: number | undefined;
            const first: TexToken | undefined = parser.macros.nonBlank();
            const firstName: string | undefined = first === undefined ? undefined : parser.macros.primitiveName(first);
            if (firstName === "hdotsfor") {
                // amsmath: \hdotsfor[s]{n} is \multicolumn{n}c filled with leaders of periods, each with s times 1.5mu on either side;
                // s is the factor of \mkern#1\dotsspace@, a decimal number.
                const factor: Array<TexToken> | undefined = parser.macros.readOptional("hdotsfor");
                const value: number = factor === undefined ? 1 : Number.parseFloat(parser.expandText(factor).trim().replace(",", "."));
                span = Math.max(1, parser.integer(parser.macros.readArgument("hdotsfor")));
                if (this.colsep === undefined) {
                    override = this.undefinedPreamble();
                } else {
                    override = this.column("center", this.colsep);
                    dots = Number.isFinite(value) ? value : 1;
                }
                for (let next: number = index + 1; next < index + span; next++) {
                    this.columnAt(context, next);
                }
            } else if (firstName === "multicolumn") {
                span = Math.max(1, parser.integer(parser.macros.readArgument("multicolumn")));
                const specification: Array<TexToken> = parser.macros.readArgument("multicolumn");
                const content: Array<TexToken> = parser.macros.readArgument("multicolumn");
                if (this.colsep === undefined) {
                    override = this.undefinedPreamble();
                } else {
                    const preamble: TexPreamble = this.preamble(specification, this.colsep);
                    override = preamble.columns[preamble.logical[0]];
                    const leading: ReadonlyArray<TexToken> = preamble.columns.slice(0, preamble.logical[0]).flatMap((item: TexColumn) => item.material ?? []);
                    const trailing: ReadonlyArray<TexToken> = preamble.columns.slice(preamble.logical[0] + 1).flatMap((item: TexColumn) => item.material ?? []);
                    override = { ...override, before: [...leading, ...override.before], after: [...override.after, ...trailing] };
                    parser.macros.backList(content);
                }
                for (let next: number = index + 1; next < index + span; next++) {
                    this.columnAt(context, next);
                }
            } else if (firstName === "omit") {
                omit = true;
            } else if (first !== undefined) {
                parser.macros.backInput(first);
            }
            const lastIndex: number = Math.min(index + span - 1, context.logical.length - 1);
            const end: number = Math.max(start, context.logical[lastIndex]);
            const result: TexCellResult = this.cell(context, override ?? column, index, omit);
            const cell: TexCell = result.cell;
            cell.span = end - start + 1;
            if (dots !== undefined) {
                cell.dots = dots;
            }
            if (this.arstrut !== undefined && (override !== undefined || (context.strut && index === 0 && !omit))) {
                // lttab.dtx: \multicolumn sets \@arstrut before its item, as the omitted first template would have.
                this.addStrut(cell, this.arstrut, false);
            }
            if (override === undefined) {
                const endColumn: TexColumn = context.columns[end];
                cell.paddingEnd = endColumn.paddingEnd;
                if (endColumn.borderEnd !== undefined) {
                    cell.borderEnd = endColumn.borderEnd;
                } else {
                    delete cell.borderEnd;
                }
            }
            if (merge && row.cells.length > 0) {
                this.mergeCells(row.cells[row.cells.length - 1], cell);
            } else {
                row.cells.push(cell);
            }
            merge = false;
            cursor = end + 1;
            index += span;
            if (context.generator === "" && context.periodic < 0 && index >= context.logical.length) {
                cursor = this.material(context, row, cursor, context.columns.length);
            }
            if (result.reason !== "cell") {
                return "done";
            }
            const kind: string = this.cellKind(parser.cellToken as TexToken);
            if (kind === "&" || kind === "span") {
                if (this.columnAt(context, index) === undefined) {
                    parser.problem(context.layout === "eqnarray" ? "Too many columns in eqnarray environment" : OVERFLOW);
                    return "row";
                }
                merge = kind === "span";
                continue;
            }
            if (kind === "\\") {
                this.rowBreak(context, row);
            }
            return "row";
        }
    }

    private undefinedPreamble(): TexColumn {
        // lttab.dtx: \@classz and \@acol, with which \@mkpream builds the template of \multicolumn, are only defined inside \array
        // and \@tabular; elsewhere the template stays empty and the item of \multicolumn is never set.
        const macros: TexMacros = this.parser.macros;
        this.parser.problem("Undefined control sequence " + macros.tokenText(this.parser.control("@classz")));
        this.parser.problem("Undefined control sequence " + macros.tokenText(this.parser.control("@acol")));
        return this.column("left", 0);
    }

    private mergeCells(target: TexCell, cell: TexCell): void {
        // tex.web §789: \span joins the next cell to this one.
        if (target.list !== undefined && cell.list !== undefined) {
            target.list.push(...cell.list);
        }
        if (target.text !== undefined && cell.text !== undefined) {
            target.text.push(...cell.text);
        }
        target.span += cell.span;
        target.paddingEnd = cell.paddingEnd;
        if (cell.borderEnd !== undefined) {
            target.borderEnd = cell.borderEnd;
        }
        if (cell.dots !== undefined) {
            target.dots = cell.dots;
        }
    }

    private cellKind(token: TexToken): string {
        if (token.category === TexTokenizer.TAB_MARK) {
            return "&";
        }
        const name: string | undefined = this.parser.macros.primitiveName(token);
        if (name === "span") {
            return "span";
        }
        if (name === "\\") {
            return "\\";
        }
        return "cr";
    }

    private rowBreak(context: TexContext, row: TexRow): void {
        // LaTeX's \\ takes a star and an optional space after the row; amsmath reads the bracket only right after the command.
        const macros: TexMacros = this.parser.macros;
        macros.readStar();
        let space: Array<TexToken> | undefined;
        if (context.amsBreak) {
            const next: TexToken | undefined = macros.getNext();
            if (next !== undefined) {
                macros.backInput(next);
                if (next.category === TexTokenizer.OTHER && next.text === "[") {
                    space = macros.readOptional("\\");
                }
            }
        } else {
            space = macros.readOptional("\\");
        }
        if (space === undefined) {
            return;
        }
        const length: number = this.parser.rem(this.parser.dimension(space));
        if (context.strut && this.arstrut !== undefined && length > 0 && row.cells.length > 0) {
            // lttab.dtx, \@xargarraycr: a positive length ends the row with a rule as deep as \@arstrutbox plus the length.
            this.addStrut(row.cells[row.cells.length - 1], { kind: "rule", width: 0, height: 0, depth: this.arstrut.depth + length, visible: false }, true);
        } else {
            row.depth = length;
        }
    }

    private material(context: TexContext, row: TexRow, from: number, to: number): number {
        // The material of @ and ! between two columns, set in the cell mode of the alignment.
        const parser: TexParser = this.parser;
        for (let position: number = from; position < to; position++) {
            const column: TexColumn = context.columns[position];
            const cell: TexCell = { span: 1, align: "center", paddingStart: 0, paddingEnd: 0, style: context.style };
            if (column.material !== undefined) {
                if (context.math) {
                    const [list, version]: readonly [TexList, string] = parser.versionedArgument(column.material);
                    cell.list = list;
                    cell.version = version;
                    cell.fonts = parser.mathFonts.length;
                } else {
                    cell.text = parser.textArgument(column.material, TexParser.HBOX);
                }
            } else if (context.math) {
                cell.list = [];
            } else {
                cell.text = [];
            }
            row.cells.push(cell);
        }
        return Math.max(from, to);
    }

    private cell(context: TexContext, column: TexColumn, index: number, omit: boolean): TexCellResult {
        // tex.web §785 and §789: the template's u part before the cell and its v part when the cell ends.
        const parser: TexParser = this.parser;
        parser.state.enterGroup(TexState.ALIGN_GROUP);
        const outer: ReadonlyArray<TexToken> | undefined = parser.vTemplate;
        parser.vTemplate = omit || column.after.length === 0 ? undefined : column.after;
        if (!omit) {
            parser.macros.backList(column.before);
        }
        const cell: TexCell = { span: 1, align: column.align, paddingStart: column.paddingStart, paddingEnd: column.paddingEnd, style: context.style };
        if (column.width !== undefined) {
            cell.width = column.width;
        }
        if (column.borderStart !== undefined) {
            cell.borderStart = column.borderStart;
        }
        if (column.borderEnd !== undefined) {
            cell.borderEnd = column.borderEnd;
        }
        let reason: string;
        if (context.math) {
            const list: TexList = [];
            if (context.emptyOrd && index % 2 === 1) {
                // amsmath: the second column of a pair starts with {}, so that a relation there is spaced as after an ordinary atom.
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "list", list: [] } });
            }
            const saved: readonly [number, boolean] = parser.setMode(3, true);
            parser.state.define(parser.state.registers, "fam", -1, false);
            reason = parser.mathList(list, TexState.ALIGN_GROUP, false);
            parser.restoreMode(saved);
            this.fills(cell, list);
            cell.list = list;
            // A cell of a math alignment is a formula of its own, whose fonts are those in force where it ends.
            cell.version = parser.version();
            cell.fonts = parser.mathFonts.length;
        } else {
            const items: TexHList = [];
            const paragraph: boolean = column.width !== undefined || context.vbox;
            const saved: readonly [number, boolean] = parser.setMode(paragraph ? 1 : 2, true);
            reason = parser.textList(items, TexState.ALIGN_GROUP, paragraph ? TexParser.VBOX : TexParser.HBOX);
            parser.restoreMode(saved);
            this.textFills(cell, items);
            cell.text = items;
        }
        parser.vTemplate = outer;
        parser.leaveGroup();
        return { cell, reason };
    }

    private fills(cell: TexCell, list: TexList): void {
        // \hfil and \hfill at the edges of a cell set it flush right, flush left or centered, as TeX's glue would.
        const head: TexNode | undefined = list[0];
        const tail: TexNode | undefined = list.length > 1 ? list[list.length - 1] : undefined;
        const leading: boolean = head !== undefined && head.kind === "space" && head.fill;
        const trailing: boolean = tail !== undefined && tail.kind === "space" && tail.fill;
        if (!leading && !trailing) {
            return;
        }
        if (trailing) {
            this.keepWidth(list, list.length - 1);
        }
        if (leading) {
            this.keepWidth(list, 0);
        }
        cell.align = leading && trailing ? "center" : (leading ? "right" : "left");
    }

    private keepWidth(list: TexList, index: number): void {
        // tex.web §796: the natural width of the fill glue still counts in the width of the column, so \hidewidth, -1000pt plus
        // 1fill, lets the entry stick out of it.
        const space: TexNode = list[index];
        if (space.kind === "space" && space.width !== 0) {
            list[index] = { kind: "space", width: space.width, unit: space.unit, fill: false };
        } else {
            list.splice(index, 1);
        }
    }

    boxTo(items: TexHList, width: number): TexTable {
        // tex.web §649 to §667: an \hbox to a width sets its glue to that width, so fill glue at its edges places the content.
        const cell: TexCell = { text: items, span: 1, align: "left", paddingStart: 0, paddingEnd: 0, width, style: -1 };
        this.textFills(cell, items);
        return { kind: "table", rows: [{ cells: [cell], depth: 0, gap: 0 }], columns: 1, layout: "box", display: false, vertical: "baseline", pairs: 1 };
    }

    private textFills(cell: TexCell, items: TexHList): void {
        // tex.web §1196: the glue of an inline formula is part of the list around it, so its edge glue counts as the cell's.
        const first: TexHItem | undefined = items.find((item: TexHItem) => item.kind !== "indent");
        const last: TexHItem | undefined = items[items.length - 1];
        const leading: boolean = first !== undefined && this.edgeFill(first, true);
        const trailing: boolean = last !== undefined && (last !== first || first.kind === "math") && this.edgeFill(last, false);
        if (!leading && !trailing) {
            return;
        }
        if (trailing) {
            this.removeEdgeFill(items, last as TexHItem, false);
        }
        if (leading) {
            this.removeEdgeFill(items, first as TexHItem, true);
        }
        cell.align = leading && trailing ? "center" : (leading ? "right" : "left");
    }

    private edgeFill(item: TexHItem, start: boolean): boolean {
        if (item.kind === "hspace") {
            return item.fill;
        }
        if (item.kind !== "math" || item.formula.display) {
            return false;
        }
        const list: TexList = item.formula.list;
        const edge: TexNode | undefined = start ? list[0] : list[list.length - 1];
        return edge !== undefined && edge.kind === "space" && edge.fill && (list.length > 1 || start);
    }

    private removeEdgeFill(items: TexHList, item: TexHItem, start: boolean): void {
        if (item.kind === "math") {
            this.keepWidth(item.formula.list, start ? 0 : item.formula.list.length - 1);
            return;
        }
        const index: number = items.indexOf(item);
        if (item.kind === "hspace" && item.width !== 0) {
            items[index] = { ...item, fill: false };
        } else {
            items.splice(index, 1);
        }
    }

    halign(target: TexTarget): void {
        // tex.web §774: \halign to w{preamble\cr rows}, the preamble a template u#v for each column, && starting the periodic part.
        this.alignment(target, false);
    }

    valign(target: TexTarget): void {
        // tex.web §774: \valign is \halign with rows and columns exchanged.
        this.alignment(target, true);
    }

    private alignment(target: TexTarget, transposed: boolean): void {
        const parser: TexParser = this.parser;
        const width: number | undefined = parser.boxSpecification();
        parser.macros.scanLeftBrace();
        const context: TexContext = this.context(undefined, false, -1, "halign");
        context.halign = true;
        context.vbox = transposed;
        this.templates(context);
        if (context.logical.length === 0) {
            context.logical.push(0);
            context.columns.push(this.column("left", 0));
        }
        if (width !== undefined) {
            context.width = width;
        }
        const saved: readonly [number, boolean] = parser.setMode(transposed ? 1 : 2, true);
        let table: TexTable = this.build(context);
        parser.restoreMode(saved);
        if (transposed) {
            table = this.transpose(table);
        }
        if (target.math !== undefined) {
            target.math.push({ kind: "atom", texClass: "ord", nucleus: table });
            return;
        }
        const items: TexHList = target.text as TexHList;
        items.push({ kind: "box", nucleus: table, size: parser.size() });
        if (target.mode === TexParser.PARAGRAPH) {
            items.push({ kind: "par" });
            parser.macros.mode = 1;
        }
    }

    private templates(context: TexContext): void {
        // tex.web §777 to §784: the preamble is read without expansion, except after \span and for \tabskip glue.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        let current: Array<TexToken> = [];
        let before: Array<TexToken> | undefined;
        let depth: number = 0;
        const finish: () => void = (): void => {
            const column: TexColumn = this.column("left", 0);
            if (before === undefined) {
                parser.problem("Missing # inserted in alignment preamble");
                column.before = current;
            } else {
                column.before = before;
                column.after = current;
            }
            context.logical.push(context.columns.length);
            context.columns.push(column);
            current = [];
            before = undefined;
        };
        for (;;) {
            const token: TexToken = macros.needNext("halign");
            if (depth === 0 && token.category === TexTokenizer.TAB_MARK) {
                if (current.length === 0 && before === undefined && context.periodic < 0) {
                    context.periodic = context.logical.length;
                    continue;
                }
                finish();
                continue;
            }
            const name: string | undefined = macros.primitiveName(token);
            if (depth === 0 && (name === "cr" || name === "crcr")) {
                finish();
                return;
            }
            if (name === "tabskip") {
                macros.scanOptionalEquals();
                macros.scanGlue(false);
                continue;
            }
            if (name === "span") {
                const next: TexToken = macros.needNext("halign");
                if (macros.isExpandable(next)) {
                    macros.expandToken(next);
                } else {
                    macros.backInput(next);
                }
                continue;
            }
            if (token.category === TexTokenizer.PARAMETER && depth === 0) {
                if (before !== undefined) {
                    parser.problem("Only one # is allowed per tab");
                    continue;
                }
                before = current;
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
    }

    private overAlign(name: string, token: TexToken, target: TexTarget): void {
        // ltplain.dtx, \oalign: \leavevmode\vtop{\baselineskip\z@skip\lineskip.25ex\ialign{##\crcr#1\crcr}}, rows .25ex apart under the
        // first, whose baseline is the box's; \ooalign adds \lineskiplimit-\maxdimen, so every row is on that baseline.
        const parser: TexParser = this.parser;
        if (parser.beginParagraph(token, target)) {
            return;
        }
        const argument: Array<TexToken> = parser.macros.readArgument(name);
        const context: TexContext = this.context(undefined, false, -1, name);
        context.halign = true;
        context.columns = [this.column("left", 0)];
        context.logical = [0];
        context.vertical = "top";
        parser.macros.backList([...argument, parser.control("crcr"), { category: TexTokenizer.RIGHT_BRACE, text: "}" }]);
        const saved: readonly [number, boolean] = parser.setMode(2, true);
        const table: TexTable = this.build(context);
        parser.restoreMode(saved);
        table.strut = true;
        const rows: Array<TexRow> = table.rows.filter((row: TexRow) => row.cells.length > 0);
        if (name === "oalign" || rows.length === 0) {
            const gap: number = 0.25 * X_HEIGHT * parser.size() / 10;
            for (const row of rows.slice(0, rows.length - 1)) {
                row.gap = gap;
            }
            parser.appendNucleus(target, table);
            return;
        }
        // Rows of no height and depth stack on one baseline; the box keeps the height of the first row and the depth of the last.
        const size: number = parser.size();
        const first: TexHList = rows[0].cells[0].text ?? [];
        const last: TexHList = rows[rows.length - 1].cells[0].text ?? [];
        for (const row of rows) {
            for (const cell of row.cells) {
                // The glue at the edges stays in the row, where its natural width, \hidewidth's -1000pt, still moves the entry.
                const text: TexHList = cell.text ?? [];
                let start: number = 0;
                while (start < text.length && text[start].kind === "hspace") {
                    start++;
                }
                let end: number = text.length;
                while (end > start && text[end - 1].kind === "hspace") {
                    end--;
                }
                cell.text = [...text.slice(0, start), { kind: "box", nucleus: { kind: "padded", text: text.slice(start, end), height: 0, depth: 0, phantom: false }, size },
                    ...text.slice(end)];
            }
        }
        parser.appendNucleus(target, { kind: "list", list: [{ kind: "atom", texClass: "ord", nucleus: table },
            { kind: "atom", texClass: "ord", nucleus: { kind: "padded", text: first, width: 0, depth: 0, phantom: true } },
            { kind: "atom", texClass: "ord", nucleus: { kind: "padded", text: last, width: 0, height: 0, phantom: true } }] });
    }

    private plainAlignment(name: string, list: TexList): void {
        // texbook.tex, Appendix B: \displaylines centers each line; \eqalign is \null\,\vcenter of a right and a left column in display
        // style, {} starting the second; \eqalignno and \leqalignno add each line's number in text style at the right or left margin.
        const parser: TexParser = this.parser;
        const argument: Array<TexToken> = parser.macros.readArgument(name);
        const context: TexContext = this.context(undefined, true, 0, name);
        context.display = name !== "eqalign";
        context.jot = true;
        if (name === "displaylines") {
            context.generator = "center";
            context.limit = 1;
        } else {
            context.columns = [this.column("right", 0), this.column("left", 0)];
            context.logical = [0, 1];
            context.emptyOrd = true;
            context.limit = 2;
            if (name !== "eqalign") {
                context.columns.push({ ...this.column("center", 0), before: [parser.control("textstyle")] });
                context.logical.push(2);
                context.limit = 3;
            }
        }
        parser.macros.backList([...argument, parser.control("crcr"), { category: TexTokenizer.RIGHT_BRACE, text: "}" }]);
        const table: TexTable = this.build(context);
        if (name === "eqalignno" || name === "leqalignno") {
            for (const row of table.rows) {
                const number: TexCell | undefined = row.cells.length > 2 ? row.cells.splice(2)[0] : undefined;
                if (number?.list !== undefined && number.list.some((node: TexNode) => node.kind !== "style")) {
                    row.tag = [{ kind: "math", formula: parser.formula(number.list, false), size: parser.size() }];
                }
            }
            table.columns = Math.min(table.columns, 2);
            table.pairs = 1;
            table.leqno = name === "leqalignno";
        }
        if (name !== "eqalign") {
            list.push({ kind: "atom", texClass: "ord", nucleus: table });
            return;
        }
        const thin: TexNode = { kind: "space", width: parser.mu(parser.state.glue("thinmuskip").width), unit: "em", fill: false };
        list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "list", list: [] } }, thin, { kind: "atom", texClass: "ord", nucleus: table }, { ...thin });
    }

    private borderMatrix(list: TexList): void {
        // ltmath.dtx, \bordermatrix: box 0 is a \vbox of an \ialign, a strut row and \kern-\baselineskip, the rows of #1 with \kern2\p@ after
        // the first \cr, and a strut row; its first column, the labels, ends with \kern2\p@\kern\@tempdima, 8.75pt.
        const parser: TexParser = this.parser;
        const argument: Array<TexToken> = parser.macros.readArgument("bordermatrix");
        const context: TexContext = this.context(undefined, true, 1, "bordermatrix");
        context.columns = [this.column("left", 0), this.column("center", 0), this.column("center", 0)];
        context.logical = [0, 1, 2];
        context.periodic = 2;
        parser.macros.backList([...argument, parser.control("crcr"), { category: TexTokenizer.RIGHT_BRACE, text: "}" }]);
        const rows: Array<TexRow> = this.build(context).rows.filter((row: TexRow) => row.intertext === undefined && row.cells.length > 0);
        const count: number = Math.max(1, ...rows.map((row: TexRow) => row.cells.length - 1));
        const em: number = parser.size() / 10;
        const skip: number = parser.rem(parser.state.glue("baselineskip").width);
        const kern: number = 0.2;
        const tempdima: number = 0.875;
        // \lastbox takes the strut row's cell as box 1 only when a \cr came before that row; otherwise the \kern2\p@ of the \cr is last,
        // box 1 is void, and \kern-\wd\@ne puts the labels inside the parenthesis.
        const boxed: boolean = context.crRow !== undefined;
        const strut: TexRule = { kind: "rule", width: 0, height: 0.7 * skip, depth: 0.3 * skip, visible: false };
        const atom: (nucleus: TexNucleus) => TexAtom = (nucleus: TexNucleus): TexAtom => ({ kind: "atom", texClass: "ord", nucleus });
        const part: (row: TexRow, index: number) => TexList = (row: TexRow, index: number): TexList => row.cells[index]?.list ?? [];
        // The labels and the entries are two tables, and a hidden copy without width gives each row the height of the same row in the
        // other; each cell is a group of its own, so that the copy next to it changes none of its spacing.
        const narrow: (body: TexList) => TexAtom = (body: TexList): TexAtom => atom({ kind: "padded", body, width: 0, phantom: true });
        const cell: (cellList: TexList, align: string, start: number) => TexCell = (cellList: TexList, align: string, start: number): TexCell =>
            ({ list: cellList, span: 1, align, paddingStart: start, paddingEnd: 0, style: 1 });
        const glue: (width: number) => TexRow = (width: number): TexRow =>
            ({ cells: [], depth: 0, gap: 0, glue: { width, stretch: 0, stretchOrder: 0, shrink: 0, shrinkOrder: 0 } });
        const strutRow: (align: string) => TexRow = (align: string): TexRow => ({ cells: [cell([{ ...strut }], align, 0)], depth: 0, gap: 0 });
        const space: (width: number, unit: "rem" | "em") => TexNode = (width: number, unit: "rem" | "em"): TexNode => ({ kind: "space", width, unit, fill: false });
        // \vcenter{\kern-\ht\@ne\unvbox\z@\kern-\baselineskip}: box 1 is \vbox{\box\@ne\kern2\p@}, the strut row's cell and 2pt.
        const raised: number = boxed ? skip + kern : kern;
        const labelRows: Array<TexRow> = [glue(-raised), strutRow("left"), glue(-skip)];
        const matrixRows: Array<TexRow> = [glue(-raised), strutRow("center"), glue(-skip)];
        for (const row of rows) {
            const label: TexRow = { cells: [cell([atom({ kind: "list", list: part(row, 0) })], row.cells[0]?.align ?? "left", 0)], depth: 0, gap: 0 };
            const entries: TexRow = { cells: [], depth: 0, gap: 0 };
            for (let index: number = 1; index <= count; index++) {
                const entry: TexList = part(row, index);
                label.cells[0].list?.push(narrow(entry));
                entries.cells.push(cell(index === 1 ? [atom({ kind: "list", list: entry }), narrow(part(row, 0))] : entry, row.cells[index]?.align ?? "center",
                    index === 1 ? 0.16667 * em : em));
            }
            labelRows.push(label);
            matrixRows.push(entries);
            if (row === context.crRow) {
                labelRows.push(glue(kern));
                matrixRows.push(glue(kern));
            }
        }
        labelRows.push(strutRow("left"));
        matrixRows.push(strutRow("center"));
        if (!boxed) {
            labelRows.push(glue(kern));
            matrixRows.push(glue(kern));
        }
        labelRows.push(glue(-skip));
        matrixRows.push(glue(-skip));
        const vbox: TexVBox = { items: [], size: parser.size(), baselineskip: skip, lineskip: parser.rem(parser.state.glue("lineskip").width),
            lineskiplimit: parser.rem(parser.state.integer("lineskiplimit")) };
        const table: (tableRows: Array<TexRow>, columns: number, vertical: string) => TexTable = (tableRows: Array<TexRow>, columns: number, vertical: string): TexTable =>
            ({ kind: "table", rows: tableRows, columns, layout: "bordermatrix", display: false, vertical, strut: true, pairs: Math.ceil(columns / 2), vbox: { ...vbox } });
        const labels: TexTable = table(labelRows, 1, "center");
        const matrix: TexTable = table(matrixRows, count, "center");
        const thin: TexNode = space(parser.mu(parser.state.glue("thinmuskip").width), "em");
        // \kern\wd\@ne\kern-\@tempdima\left(\kern-\wd\@ne: the labels end 2pt and \@tempdima before the entries, which follow the
        // parenthesis, so the parenthesis covers the last \@tempdima of the labels' column, whatever its own width.
        const body: TexList = boxed ? [atom({ kind: "padded", width: 0, shift: -100, phantom: false, body: [atom(labels), space(kern + tempdima, "rem")] }), atom(matrix), thin]
            : [atom(labels), space(kern + tempdima, "rem"), atom(matrix), thin];
        const before: TexList = boxed ? [atom({ kind: "padded", body: [atom(labels)], height: 0, depth: 0, phantom: true }), space(kern, "rem")] : [space(-tempdima, "rem")];
        const base: TexList = [...before, atom({ kind: "list", list: [{ kind: "atom", texClass: "inner", nucleus: { kind: "fenced", left: "(", right: ")", body } }] })];
        // \vbox{\kern\ht\@ne\box\tw@}: the labels above the parenthesis add to the height, and the baseline is that of box 2.
        const whole: TexTable = table([glue(raised), { cells: [cell(base, "left", 0)], depth: 0, gap: 0 }], 1, "bottom");
        list.push(atom({ kind: "list", list: [] }), space(parser.mu(parser.state.glue("thickmuskip").width), "em"), atom(whole));
    }

    private transpose(table: TexTable): TexTable {
        const rows: Array<TexRow> = [];
        const cellRows: ReadonlyArray<TexRow> = table.rows.filter((row: TexRow) => row.intertext === undefined);
        for (let column: number = 0; column < table.columns; column++) {
            const row: TexRow = { cells: [], depth: 0, gap: 0 };
            for (const source of cellRows) {
                const cell: TexCell | undefined = source.cells[column];
                row.cells.push(cell === undefined ? { span: 1, align: "left", paddingStart: 0, paddingEnd: 0, style: -1, text: [] } : { ...cell, span: 1 });
            }
            rows.push(row);
        }
        return { ...table, rows, columns: cellRows.length, pairs: Math.ceil(cellRows.length / 2) };
    }

    private cd(list: TexList, terminator: string): void {
        // amscd: an \halign of centered text-style cells, @ active so that its arrows add the & of their own columns.
        const parser: TexParser = this.parser;
        parser.state.define(parser.state.mathcodes, 0x40, 0x8000, false);
        parser.state.define(parser.state.active, "@", { type: "primitive", name: "@cd", code: 1 }, false);
        const context: TexContext = this.context(terminator, true, 1, "cd");
        context.generator = "center";
        const table: TexTable = this.build(context);
        list.push({ kind: "atom", texClass: "ord", nucleus: table });
    }

    private cdArrow(target: TexTarget): string | undefined {
        // amscd: @>a>b> and @<a<b< are horizontal arrows in a column of their own, @VaVbV and @AaAbA vertical arrows followed by
        // an empty column, @= a long equal sign, @| a double bar, @. an empty place.
        const parser: TexParser = this.parser;
        const macros: TexMacros = parser.macros;
        const list: TexList | undefined = target.math;
        if (list === undefined) {
            return undefined;
        }
        const next: TexToken = macros.needNext("@");
        const tab: TexToken = { category: TexTokenizer.TAB_MARK, text: "&" };
        const put: TexToken = parser.control("@cdput");
        const code: string = next.category === CONTROL ? "\\" + next.text : next.text;
        const minimum: number = parser.rem(parser.state.integer("minCDarrowwidth")) * 10 / parser.size();
        switch (code) {
            case ">":
            case ")":
            case "<":
            case "(": {
                const right: boolean = code === ">" || code === ")";
                const over: TexList = parser.mathArgument(this.delimited(code, "@"));
                const under: TexList = parser.mathArgument(this.delimited(code, "@"));
                const arrow: TexNucleus = { kind: "delimiter", text: right ? "→" : "←", size: minimum, inline: true };
                const stack: TexNucleus = { kind: "stack", base: [{ kind: "atom", texClass: "ord", nucleus: arrow }], over };
                if (under.length > 0) {
                    stack.under = under;
                }
                this.pending.push({ kind: "atom", texClass: "rel", nucleus: stack });
                macros.backList([tab, put, tab]);
                return undefined;
            }
            case "A":
            case "V": {
                const left: TexList = parser.mathArgument(this.delimited(code, "@"));
                const right: TexList = parser.mathArgument(this.delimited(code, "@"));
                const arrow: TexNucleus = { kind: "delimiter", text: code === "A" ? "↑" : "↓", size: BIG_SIZE * this.bigUnit(), inline: false };
                list.push(this.cdLabel(left, -100));
                list.push({ kind: "atom", texClass: "ord", nucleus: arrow });
                list.push(this.cdLabel(right, 0));
                macros.backList([tab, tab]);
                return undefined;
            }
            case "=": {
                const equals: TexNucleus = { kind: "delimiter", text: "=", size: minimum, inline: true };
                this.pending.push({ kind: "atom", texClass: "rel", nucleus: equals });
                macros.backList([tab, put, tab]);
                return undefined;
            }
            case "|":
            case "\\vert":
                list.push({ kind: "atom", texClass: "ord", nucleus: { kind: "delimiter", text: "‖", size: BIG_SIZE * this.bigUnit(), inline: false } });
                macros.backList([tab, tab]);
                return undefined;
            case ".":
                macros.backList([tab, tab]);
                return undefined;
            case "@":
                parser.symbol(list, 0, 0, 0x40);
                return undefined;
            default:
                parser.problem("Invalid use of @");
                macros.backInput(next);
                parser.symbol(list, 0, 0, 0x40);
                return undefined;
        }
    }

    private bigUnit(): number {
        // amsmath.dtx, \big@size: 1.2 times height plus depth of the "(" of the math font, 0.75em and 0.25em in Computer Modern.
        return 1.2 * (0.75 + 0.25);
    }

    private cdLabel(list: TexList, shift: number): TexAtom {
        // amscd: the labels of a vertical arrow are \llap and \rlap boxes in script style, centered on the axis.
        const body: TexList = [{ kind: "style", style: 2 }, ...list];
        return { kind: "atom", texClass: "ord", nucleus: { kind: "padded", body, width: 0, shift, phantom: false } };
    }

    private delimited(delimiter: string, name: string): Array<TexToken> {
        // The text up to the delimiter at brace level zero, as a macro with a delimited parameter reads it.
        const macros: TexMacros = this.parser.macros;
        const result: Array<TexToken> = [];
        let depth: number = 0;
        for (;;) {
            const token: TexToken = macros.needNext(name);
            if (depth === 0 && token.category !== CONTROL && token.category !== TexTokenizer.ACTIVE && token.text === delimiter) {
                return result;
            }
            if (token.category === TexTokenizer.LEFT_BRACE) {
                depth++;
            } else if (token.category === TexTokenizer.RIGHT_BRACE) {
                depth--;
            }
            result.push(token);
        }
    }
}
