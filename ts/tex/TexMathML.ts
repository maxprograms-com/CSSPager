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

import { XMLAttribute } from "typesxml";
import type { XMLElement } from "typesxml";
import { MathLayout } from "../mathml/MathLayout.js";
import { MathMarkup } from "../mathml/MathMarkup.js";
import { MathOperators } from "../mathml/MathOperators.js";
import { SourceDOMBuilder } from "../parse/SourceDOMBuilder.js";
import { SourceElement } from "../parse/SourceElement.js";
import { TexMathFonts } from "./TexMathFonts.js";
import type { TexCharacterFont } from "./TexMathFonts.js";
import type { TexAccent, TexAtom, TexCell, TexCharacter, TexChars, TexClass, TexDelimiter, TexDocument, TexFenced, TexFormula, TexFraction, TexHalfKern, TexHList,
    TexHMath, TexList, TexMeasuredBox, TexMultiscripts, TexNode, TexNucleus, TexOverlay, TexPadded, TexRadical, TexRow, TexRule, TexStack, TexTable, TexVBox } from "./TexNodes.js";
import { TexParser } from "./TexParser.js";

export interface TexMathMLResult {
    root: SourceElement;
    prefixes: ReadonlyMap<string, string>;
}

type Attributes = Array<readonly [string, string]>;

interface TexAtomStep {
    kind: "atom";
    first: TexAtom;
    last: TexAtom;
    style: number;
    text?: string;
}

interface TexSpaceStep {
    kind: "space";
    width: number;
    unit: string;
}

interface TexRuleStep {
    kind: "rule";
    rule: TexRule;
}

interface TexMiddleStep {
    kind: "middle";
    style: number;
    delimiter?: string;
}

interface TexOpenStep {
    kind: "open";
    attributes: Attributes;
}

interface TexCloseStep {
    kind: "close";
}

interface TexHalfKernStep {
    kind: "halfkern";
    kern: TexHalfKern;
    style: number;
}

type TexStep = TexAtomStep | TexSpaceStep | TexRuleStep | TexMiddleStep | TexOpenStep | TexCloseStep | TexHalfKernStep;

const CLASSES: ReadonlyArray<TexClass> = ["ord", "op", "bin", "rel", "open", "close", "punct", "inner"];
const SPACING: string = "02340001" + "22*40001" + "33**3**3" + "44*04004" + "00*00000" + "02340001" + "11*11111" + "12341011";
const LETTER_VARIANTS: ReadonlyArray<readonly [string, string]> = [["normal", "bold"], ["", "bold-italic"], ["script", "bold-script"], ["normal", "bold"],
    ["italic", "bold-italic"], ["bold", "bold"], ["sans-serif", "bold-sans-serif"], ["monospace", "monospace"], ["double-struck", "double-struck"],
    ["fraktur", "bold-fraktur"], ["script", "bold-script"], ["bold-italic", "bold-italic"], ["bold-sans-serif", "bold-sans-serif"],
    ["sans-serif-italic", "sans-serif-bold-italic"], ["sans-serif-bold-italic", "sans-serif-bold-italic"], ["bold-fraktur", "bold-fraktur"],
    ["bold-script", "bold-script"], ["bold-script", "bold-script"], ["", "bold-italic"]];
const DIGIT_VARIANTS: ReadonlyArray<readonly [string, string]> = [["", "bold"], ["", "bold"], ["", "bold"], ["", "bold"], ["", "bold"], ["bold", "bold"],
    ["sans-serif", "bold-sans-serif"], ["monospace", "monospace"], ["double-struck", "double-struck"], ["", "bold"], ["", "bold"], ["bold", "bold"],
    ["bold-sans-serif", "bold-sans-serif"], ["sans-serif", "bold-sans-serif"], ["bold-sans-serif", "bold-sans-serif"], ["bold", "bold"], ["", "bold"], ["", "bold"],
    ["", "bold"]];
const VARIATIONS: ReadonlyMap<number, string> = new Map<number, string>([[2, "\u{FE00}"], [10, "\u{FE01}"], [16, "\u{FE00}"], [17, "\u{FE01}"]]);
const DOUBLE_STRUCK_ITALIC: number = 18;
const SPACING_MARKS: ReadonlyMap<string, string> = new Map<string, string>([["\u{300}", "`"], ["\u{301}", "\u{B4}"], ["\u{302}", "^"],
    ["\u{303}", "~"], ["\u{304}", "\u{AF}"], ["\u{306}", "\u{2D8}"], ["\u{307}", "\u{2D9}"], ["\u{308}", "\u{A8}"], ["\u{30A}", "\u{2DA}"], ["\u{30B}", "\u{2DD}"],
    ["\u{30C}", "\u{2C7}"], ["\u{327}", "\u{B8}"], ["\u{328}", "\u{2DB}"], ["\u{331}", "\u{2CD}"], ["\u{332}", "_"], ["\u{20D6}", "\u{2190}"],
    ["\u{20D7}", "\u{2192}"], ["\u{20E1}", "\u{2194}"]]);
const DIGIT: RegExp = /^\p{Nd}$/u;
const NUMBER: RegExp = /^[\p{Nd}.]+$/u;
const TEXT_SIZE: number = 10;
const QUAD: string = "1em";

export class TexMathML {

    private readonly graphic: (index: number) => string;
    private readonly image: (source: string) => string;
    private readonly fonts: TexMathFonts;
    private readonly operators: MathOperators = new MathOperators();
    private version: string = "normal";
    private count: number = 0;
    private points: number = TEXT_SIZE;
    private builder: SourceDOMBuilder = new SourceDOMBuilder();
    private spacing: readonly [number, number, number] = [3 / 18, 4 / 18, 5 / 18];
    private nullDelimiter: number = 0.12;
    private math: number = 0;

    constructor(graphic: (index: number) => string, image: (source: string) => string, fonts: TexMathFonts, count: number) {
        this.graphic = graphic;
        this.image = image;
        this.fonts = fonts;
        this.count = count;
    }

    private root(display: string): Attributes {
        const attributes: Attributes = [["xmlns", MathMarkup.NAMESPACE], ["display", display]];
        if (this.fonts.rootFamily !== undefined) {
            attributes.push(["style", "font-family: " + this.fonts.rootFamily]);
        }
        return attributes;
    }

    document(document: TexDocument, source: string): TexMathMLResult {
        // TEX.md 6.4: a file that holds one formula is that formula; text, or several formulas, make an inline formula of their sequence.
        const only: TexHMath | undefined = this.onlyFormula(document.items);
        this.begin();
        this.start("math", this.root(only !== undefined && only.formula.display ? "block" : "inline"));
        this.start("semantics", []);
        this.start("mrow", []);
        if (only !== undefined) {
            this.formula(only, false);
        } else {
            this.hlist(document.items);
        }
        this.end("mrow");
        this.start("annotation", [["encoding", "application/x-tex"]]);
        this.builder.characters(source);
        this.end("annotation");
        this.end("semantics");
        this.end("math");
        return this.finish();
    }

    content(items: TexHList): TexMathMLResult {
        this.begin();
        this.start("math", this.root("inline"));
        this.start("mrow", []);
        this.hlist(items);
        this.end("mrow");
        this.end("math");
        return this.finish();
    }

    private begin(): void {
        this.builder = new SourceDOMBuilder();
        this.builder.initialize();
        this.builder.startDocument();
        this.math = 0;
        this.spacing = [3 / 18, 4 / 18, 5 / 18];
    }

    private finish(): TexMathMLResult {
        this.builder.endDocument();
        const root: XMLElement | undefined = this.builder.getDocument()?.getRoot();
        if (!(root instanceof SourceElement)) {
            throw new Error("The MathML tree of the formula has no root");
        }
        return { root, prefixes: this.builder.getPrefixes() };
    }

    private onlyFormula(items: TexHList): TexHMath | undefined {
        let found: TexHMath | undefined;
        for (const item of items) {
            if (item.kind === "par" || item.kind === "newline" || item.kind === "indent" || item.kind === "hspace") {
                continue;
            }
            if (item.kind !== "math" || found !== undefined) {
                return undefined;
            }
            found = item;
        }
        return found;
    }

    private start(name: string, attributes: ReadonlyArray<readonly [string, string]>): void {
        this.builder.startElement(name, attributes.map(([attribute, value]: readonly [string, string]) => new XMLAttribute(attribute, value)));
    }

    private end(name: string): void {
        this.builder.endElement(name);
    }

    private empty(name: string, attributes: ReadonlyArray<readonly [string, string]>): void {
        this.start(name, attributes);
        this.end(name);
    }

    private length(value: number, unit: string): string {
        const rounded: number = Math.round(value * 10000) / 10000;
        return rounded === 0 ? "0" : rounded + unit;
    }

    private sized(size: number, color: string | undefined): Attributes {
        // TeX sizes are in points and 1rem is the 10pt of the formula file; inside a formula only a size change is written, so
        // that the script level scales the rest.
        const attributes: Attributes = [];
        if (this.math > 0 ? size !== this.points : size !== TEXT_SIZE) {
            attributes.push(["mathsize", this.length(size / 10, "rem")]);
        }
        if (color !== undefined) {
            attributes.push(["mathcolor", color]);
        }
        return attributes;
    }

    private space(width: number, unit: string, attributes: Attributes = []): void {
        // TEX.md 7.8: a negative space is a negative margin, which MathML Core §3.3.1.2 adds to the advance of the row.
        if (width < 0) {
            this.empty("mspace", [...attributes, ["style", "margin-inline-end: " + this.length(width, unit)]]);
        } else if (width > 0) {
            this.empty("mspace", [...attributes, ["width", this.length(width, unit)]]);
        }
    }

    private hlist(items: TexHList): void {
        // A line ends at \\, \par and around a display; the break is written before what follows it, so that none ends the text.
        let started: boolean = false;
        let pending: boolean = false;
        const content: () => void = (): void => {
            if (pending) {
                this.empty("mspace", [["linebreak", "newline"]]);
                pending = false;
            }
            started = true;
        };
        for (const item of items) {
            switch (item.kind) {
                case "chars":
                    content();
                    this.chars(item);
                    break;
                case "hspace":
                    if (item.width !== 0) {
                        content();
                        this.space(item.width, item.unit, item.breakable ? this.sized(item.size, undefined)
                            : [...this.sized(item.size, undefined), ["linebreak", "nobreak"]]);
                    }
                    break;
                case "indent":
                    if (item.width !== 0) {
                        content();
                        this.space(item.width, "rem");
                    }
                    break;
                case "math":
                    if (item.formula.display) {
                        pending = started;
                        content();
                        this.formula(item, true);
                        pending = true;
                    } else {
                        content();
                        this.formula(item, true);
                    }
                    break;
                case "newline":
                case "par":
                    pending = started;
                    break;
                default: {
                    content();
                    const attributes: Attributes = item.color === undefined ? [] : [["mathcolor", item.color]];
                    if (attributes.length > 0) {
                        this.start("mrow", attributes);
                    }
                    this.nucleus(item.nucleus, 1, "ord");
                    if (attributes.length > 0) {
                        this.end("mrow");
                    }
                    break;
                }
            }
        }
    }

    private chars(item: TexChars): void {
        const attributes: Attributes = [];
        if (item.variant !== undefined) {
            attributes.push(["mathvariant", item.variant]);
        }
        attributes.push(...this.sized(item.size, item.color));
        if (item.caps) {
            attributes.push(["style", "font-variant-caps: small-caps"]);
        }
        this.start("mtext", attributes);
        this.builder.characters(item.text);
        this.end("mtext");
    }

    private text(items: TexHList): void {
        if (items.length === 1 && items[0].kind === "chars") {
            this.chars(items[0]);
            return;
        }
        this.start("mrow", []);
        this.hlist(items);
        this.end("mrow");
    }

    private formula(item: TexHMath, wrap: boolean): void {
        // tex.web §1194: the math spacing, the null delimiter space and the fonts of a formula are those in force where it ends.
        const formula: TexFormula = item.formula;
        const spacing: readonly [number, number, number] = this.spacing;
        const nullDelimiter: number = this.nullDelimiter;
        const version: string = this.version;
        const count: number = this.count;
        const points: number = this.points;
        this.spacing = [formula.spacing[0] / 18, formula.spacing[1] / 18, formula.spacing[2] / 18];
        this.nullDelimiter = formula.nulldelimiter;
        this.version = formula.version;
        this.count = formula.fonts;
        this.points = item.size;
        const attributes: Attributes = this.sized(item.size, item.color);
        this.math++;
        if (formula.display) {
            this.display(formula, attributes);
        } else if (attributes.length === 0) {
            this.list(formula.list, 1, wrap);
        } else {
            this.start("mrow", attributes);
            this.list(formula.list, 1, false);
            this.end("mrow");
        }
        this.math--;
        this.spacing = spacing;
        this.nullDelimiter = nullDelimiter;
        this.version = version;
        this.count = count;
        this.points = points;
    }

    private display(formula: TexFormula, attributes: Attributes): void {
        // tex.web §1202: the number of a display is a quad (math_quad) from the formula.
        const display: Attributes = [...attributes, ["displaystyle", "true"], ["scriptlevel", "0"]];
        const only: TexNode | undefined = formula.list.length === 1 ? formula.list[0] : undefined;
        if (only !== undefined && only.kind === "atom" && only.nucleus.kind === "table" && only.nucleus.display && only.superscript === undefined
            && only.subscript === undefined) {
            this.start("mrow", display);
            this.table(only.nucleus, only.nucleus.leqno ?? formula.leqno);
            this.end("mrow");
            return;
        }
        const tag: TexHList | undefined = formula.tag;
        this.start("mrow", display);
        if (tag !== undefined && formula.leqno) {
            this.text(tag);
            this.space(1, "em");
        }
        this.list(formula.list, 0, true);
        if (tag !== undefined && !formula.leqno) {
            this.space(1, "em");
            this.text(tag);
        }
        this.end("mrow");
    }

    private tagCell(tag: TexHList | undefined, phantom: boolean, left: boolean, below: number): void {
        // The number is at least a quad from the formula; a hidden copy on the other side keeps the formula centered in the line.
        const styles: Array<string> = ["padding: 0", "text-align: " + (left ? "left" : "right"), (left ? "padding-inline-end: " : "padding-inline-start: ") + QUAD];
        if (below > 0) {
            styles.push("padding-block-end: " + this.length(below, "rem"));
        }
        this.start("mtd", [["style", styles.join("; ")]]);
        if (tag !== undefined) {
            if (phantom) {
                this.start("mphantom", []);
            }
            this.text(tag);
            if (phantom) {
                this.end("mphantom");
            }
        }
        this.end("mtd");
    }

    private expand(list: TexList, style: number): Array<TexNode> {
        // tex.web §731: \mathchoice takes the list of the style in force where it stands.
        const nodes: Array<TexNode> = [];
        let current: number = style;
        const visit: (items: TexList) => void = (items: TexList): void => {
            for (const node of items) {
                if (node.kind === "choice") {
                    visit(node.lists[Math.max(0, Math.min(3, current))]);
                    continue;
                }
                if (node.kind === "style") {
                    current = node.style;
                }
                nodes.push(node);
            }
        };
        visit(list);
        return nodes;
    }

    private classes(nodes: ReadonlyArray<TexNode>): Array<TexClass | undefined> {
        // TeXbook Appendix G, rules 5 and 6, and tex.web §729: a bin atom where no binary operation can be is ord.
        const classes: Array<TexClass | undefined> = nodes.map((node: TexNode) => node.kind === "atom" ? node.texClass : undefined);
        let last: number = -1;
        let lastClass: TexClass = "op";
        for (let index: number = 0; index < nodes.length; index++) {
            const node: TexNode = nodes[index];
            if (node.kind === "middle") {
                if (lastClass === "bin" && last >= 0) {
                    classes[last] = "ord";
                }
                last = -1;
                lastClass = "open";
                continue;
            }
            if (node.kind !== "atom") {
                continue;
            }
            let texClass: TexClass = node.texClass;
            if (texClass === "bin" && (lastClass === "bin" || lastClass === "op" || lastClass === "rel" || lastClass === "open" || lastClass === "punct")) {
                texClass = "ord";
            }
            if ((texClass === "rel" || texClass === "close" || texClass === "punct") && lastClass === "bin" && last >= 0) {
                classes[last] = "ord";
            }
            classes[index] = texClass;
            last = index;
            lastClass = texClass;
        }
        if (lastClass === "bin" && last >= 0) {
            classes[last] = "ord";
        }
        return classes;
    }

    private run(nodes: ReadonlyArray<TexNode>, classes: ReadonlyArray<TexClass | undefined>, index: number, style: number): readonly [string | undefined, number] {
        // TEX.md 7.2 and 7.3: a run of upright letters of one alphabet and one font is one mi, and digits with at most one point
        // between them one mn; only the last atom of a run may have scripts.
        const first: TexNode = nodes[index];
        if (first.kind !== "atom" || first.texClass !== "ord" || first.nucleus.kind !== "char" || classes[index] !== "ord") {
            return [undefined, index];
        }
        const character: TexCharacter = first.nucleus;
        const letters: boolean = character.letter && character.family !== 1 && character.family !== DOUBLE_STRUCK_ITALIC;
        const digits: boolean = DIGIT.test(character.text);
        if (!letters && !digits) {
            return [undefined, index];
        }
        let text: string = character.text;
        let end: number = index;
        let point: boolean = false;
        for (;;) {
            const current: TexNode = nodes[end];
            if (current.kind !== "atom" || current.superscript !== undefined || current.subscript !== undefined) {
                break;
            }
            const next: TexCharacter | undefined = this.runCharacter(nodes, classes, end + 1, first, style);
            if (next === undefined) {
                break;
            }
            if (letters && next.letter) {
                text += next.text;
                end++;
                continue;
            }
            if (digits && DIGIT.test(next.text)) {
                text += next.text;
                end++;
                continue;
            }
            if (digits && next.text === "." && !point) {
                const after: TexCharacter | undefined = this.runCharacter(nodes, classes, end + 2, first, style);
                const pointAtom: TexNode = nodes[end + 1];
                if (after !== undefined && DIGIT.test(after.text) && pointAtom.kind === "atom" && pointAtom.superscript === undefined
                    && pointAtom.subscript === undefined) {
                    text += next.text;
                    point = true;
                    end++;
                    continue;
                }
            }
            break;
        }
        return end === index ? [undefined, index] : [text, end];
    }

    private runCharacter(nodes: ReadonlyArray<TexNode>, classes: ReadonlyArray<TexClass | undefined>, index: number, first: TexAtom, style: number)
        : TexCharacter | undefined {
        const node: TexNode | undefined = nodes[index];
        if (node === undefined || node.kind !== "atom" || node.texClass !== "ord" || classes[index] !== "ord" || node.nucleus.kind !== "char"
            || first.nucleus.kind !== "char") {
            return undefined;
        }
        const character: TexCharacter = node.nucleus;
        const base: TexCharacter = first.nucleus;
        if (character.family !== base.family || character.bold !== base.bold || node.version !== first.version) {
            return undefined;
        }
        if (!this.fonts.declared()) {
            return character;
        }
        const version: string = first.version ?? this.version;
        const left: TexCharacterFont = this.characterFont(base.text, base, version, style);
        const right: TexCharacterFont = this.characterFont(character.text, character, version, style);
        return left.family === right.family && left.bold === right.bold && (left.changed ? left.style : "") === (right.changed ? right.style : "")
            ? character : undefined;
    }

    private characterFont(text: string, character: TexCharacter, version: string, style: number): TexCharacterFont {
        return this.fonts.character(text.codePointAt(0) ?? 0, character.family, character.styled, character.bold, version, this.count, this.points, style);
    }

    private symbolFont(text: string, style: number): Attributes {
        // A delimiter or a mark is drawn with the font that its character takes.
        const font: TexCharacterFont = this.fonts.character(text.codePointAt(0) ?? 0, 0, false, false, this.version, this.count, this.points, style);
        return font.family === undefined ? [] : [["style", "font-family: " + font.family]];
    }

    private glue(steps: Array<TexStep>, left: TexClass, right: TexClass, style: number): void {
        // tex.web §764: 1 is a thin space only in display and text style, 2 a thin space, 3 a medium and 4 a thick space only in
        // display and text style.
        const code: string = SPACING.charAt(CLASSES.indexOf(left) * 8 + CLASSES.indexOf(right));
        const loose: boolean = style < 2;
        let width: number = 0;
        if (code === "2" || (code === "1" && loose)) {
            width = this.spacing[0];
        } else if (code === "3" && loose) {
            width = this.spacing[1];
        } else if (code === "4" && loose) {
            width = this.spacing[2];
        }
        if (width !== 0) {
            steps.push({ kind: "space", width, unit: "em" });
        }
    }

    private plan(list: TexList, style: number): Array<TexStep> {
        // tex.web §719 to §767: the classes are fixed first, then the space between two atoms comes before the second, in the
        // style in force there; explicit spaces, rules and style changes are not atoms.
        const nodes: Array<TexNode> = this.expand(list, style);
        const classes: Array<TexClass | undefined> = this.classes(nodes);
        const steps: Array<TexStep> = [];
        let current: number = style;
        let previous: TexClass | undefined;
        let wrappers: number = 0;
        for (let index: number = 0; index < nodes.length; index++) {
            const node: TexNode = nodes[index];
            switch (node.kind) {
                case "style":
                    current = node.style;
                    steps.push({ kind: "open", attributes: [["displaystyle", current === 0 ? "true" : "false"], ["scriptlevel", String(Math.max(0, current - 1))]] });
                    wrappers++;
                    break;
                case "color":
                    if (node.color !== undefined) {
                        steps.push({ kind: "open", attributes: [["mathcolor", node.color]] });
                        wrappers++;
                    }
                    break;
                case "nonscript": {
                    // tex.web §732: \nonscript cancels the glue after it in script and scriptscript styles.
                    const next: TexNode | undefined = nodes[index + 1];
                    if (current >= 2 && next !== undefined && next.kind === "space") {
                        index++;
                    }
                    break;
                }
                case "space":
                    if (node.width !== 0) {
                        steps.push({ kind: "space", width: node.width, unit: node.unit });
                    }
                    break;
                case "rule":
                    steps.push({ kind: "rule", rule: node });
                    break;
                case "halfkern":
                    steps.push({ kind: "halfkern", kern: node, style: current });
                    break;
                case "middle": {
                    // e-TeX: \middle closes the part before it and opens the part after it.
                    if (previous !== undefined) {
                        this.glue(steps, previous, "close", current);
                    }
                    const step: TexMiddleStep = { kind: "middle", style: current };
                    if (node.delimiter !== undefined) {
                        step.delimiter = node.delimiter;
                    }
                    steps.push(step);
                    previous = "open";
                    break;
                }
                case "atom": {
                    const texClass: TexClass = classes[index] ?? node.texClass;
                    if (previous !== undefined) {
                        this.glue(steps, previous, texClass, current);
                    }
                    const [text, end]: readonly [string | undefined, number] = this.run(nodes, classes, index, current);
                    const step: TexAtomStep = { kind: "atom", first: node, last: nodes[end] as TexAtom, style: current };
                    if (text !== undefined) {
                        step.text = text;
                    }
                    steps.push(step);
                    previous = texClass;
                    index = end;
                    break;
                }
                default:
                    break;
            }
        }
        for (let index: number = 0; index < wrappers; index++) {
            steps.push({ kind: "close" });
        }
        return steps;
    }

    private list(list: TexList, style: number, wrap: boolean): void {
        // A list of one element is that element; the others are an mrow when the place needs one element.
        const steps: Array<TexStep> = this.plan(list, style);
        const single: boolean = steps.length === 1 && steps[0].kind !== "open";
        const row: boolean = wrap && !single;
        if (row) {
            this.start("mrow", []);
        }
        for (const step of steps) {
            this.step(step);
        }
        if (row) {
            this.end("mrow");
        }
    }

    private step(step: TexStep): void {
        switch (step.kind) {
            case "atom":
                this.atom(step);
                return;
            case "space":
                this.space(step.width, step.unit);
                return;
            case "rule":
                this.rule(step.rule);
                return;
            case "halfkern":
                // The math layout gives this row half the width of its first child less half that of its second, and draws neither.
                this.start("mrow", [[MathLayout.HALF_KERN, ""]]);
                this.list(step.kern.wider, step.style, true);
                this.list(step.kern.narrower, step.style, true);
                this.end("mrow");
                return;
            case "middle":
                if (step.delimiter === undefined) {
                    this.space(this.nullDelimiter, "rem");
                } else {
                    this.operator(step.delimiter, [["stretchy", "true"], ["symmetric", "true"], ["fence", "true"], ...this.symbolFont(step.delimiter, step.style)]);
                }
                return;
            case "open":
                this.start("mstyle", step.attributes);
                return;
            default:
                this.end("mstyle");
                return;
        }
    }

    private rule(rule: TexRule): void {
        const attributes: Attributes = [];
        if (rule.width !== 0) {
            attributes.push(["width", this.length(rule.width, "rem")]);
        }
        if (rule.height !== 0) {
            attributes.push(["height", this.length(rule.height, "rem")]);
        }
        if (rule.depth !== 0) {
            attributes.push(["depth", this.length(rule.depth, "rem")]);
        }
        if (rule.visible) {
            attributes.push(["mathbackground", "currentcolor"]);
        }
        this.empty("mspace", attributes);
    }

    private atom(step: TexAtomStep): void {
        // amsbsy.dtx: the argument of \boldsymbol is a formula of its own, in the bold math version.
        const version: string = this.version;
        this.version = step.last.version ?? version;
        this.scripted(step);
        this.version = version;
    }

    private scripted(step: TexAtomStep): void {
        // TEX.md 7.4: an op atom puts its limits above and below in display style unless \nolimits, and always with \limits.
        const atom: TexAtom = step.last;
        const style: number = step.style;
        const subscript: TexList | undefined = atom.subscript;
        const superscript: TexList | undefined = atom.superscript;
        if (subscript === undefined && superscript === undefined) {
            this.base(step);
            return;
        }
        const limits: boolean = atom.texClass === "op" && (atom.limits === TexParser.LIMITS || ((atom.limits ?? 0) === 0 && style === 0));
        let element: string;
        if (subscript !== undefined && superscript !== undefined) {
            element = limits ? "munderover" : "msubsup";
        } else if (subscript !== undefined) {
            element = limits ? "munder" : "msub";
        } else {
            element = limits ? "mover" : "msup";
        }
        this.start(element, []);
        this.base(step);
        const script: number = style <= 1 ? 2 : 3;
        if (subscript !== undefined) {
            this.list(subscript, script, true);
        }
        if (superscript !== undefined) {
            this.list(superscript, script, true);
        }
        this.end(element);
    }

    private base(step: TexAtomStep): void {
        if (step.text !== undefined && step.first.nucleus.kind === "char") {
            this.token(step.text, step.first.nucleus, "ord", step.style, false);
            return;
        }
        this.nucleus(step.first.nucleus, step.style, step.first.texClass);
    }

    private isOperator(text: string): boolean {
        const operators: MathOperators = this.operators;
        return operators.category(text, "infix") !== MathOperators.DEFAULT || operators.category(text, "prefix") !== MathOperators.DEFAULT
            || operators.category(text, "postfix") !== MathOperators.DEFAULT;
    }

    private token(text: string, character: TexCharacter, texClass: TexClass, style: number, axis: boolean): void {
        // TEX.md 7.2: letters are mi, digits mn, symbols of the operator classes mo, and an ord symbol mo only when MathML Core's
        // dictionary has it; 7.3: the alphabets apply to letters and digits, and bold to operators by its weight.
        const family: number = character.family >= 0 && character.family < LETTER_VARIANTS.length ? character.family : 0;
        const font: TexCharacterFont = this.characterFont(text, character, this.version, style);
        const variants: number = font.bold ? 1 : 0;
        const marker: Attributes = axis ? [[MathLayout.AXIS, ""]] : [];
        const css: Attributes = font.family === undefined ? marker : [...marker, ["style", "font-family: " + font.family]];
        if (NUMBER.test(text) && DIGIT.test(text.charAt(0))) {
            const variant: string = this.variant(DIGIT_VARIANTS[family][variants], font, "normal");
            if (font.standard) {
                this.start("mn", [...marker, ...this.standardFace(variant, font)]);
            } else {
                this.start("mn", variant === "" ? css : [["mathvariant", variant], ...css]);
            }
            this.builder.characters(text);
            this.end("mn");
            return;
        }
        if (character.letter) {
            const implicit: string = [...text].length === 1 ? "italic" : "normal";
            const variant: string = this.variant(LETTER_VARIANTS[family][variants], font, implicit);
            if (font.standard) {
                this.start("mi", [...marker, ["mathvariant", "normal"], ...this.standardFace(variant === "" ? implicit : variant, font)]);
                this.builder.characters(text);
                this.end("mi");
                return;
            }
            const selector: string | undefined = font.changed ? TexMathFonts.selector(font.style) : VARIATIONS.get(family);
            // um-code-alphabets.dtx: \symbbit maps D, d, e, i and j to the characters U+2145 to U+2149, whatever the font.
            const letters: string = this.fonts.substitute(font.style === "" && family === DOUBLE_STRUCK_ITALIC ? "bbit" : font.style, text);
            this.start("mi", variant === "" ? css : [["mathvariant", variant], ...css]);
            this.builder.characters(selector === undefined ? letters : [...letters].map((letter: string) => letter + selector).join(""));
            this.end("mi");
            return;
        }
        const styles: Array<string> = font.bold ? ["font-weight: bold"] : [];
        if (font.family !== undefined) {
            styles.push("font-family: " + font.family);
        }
        const attributes: Attributes = styles.length === 0 ? marker : [...marker, ["style", styles.join("; ")]];
        if (texClass === "ord" && !this.isOperator(text)) {
            this.start("mi", font.standard ? [["mathvariant", "normal"], ...attributes] : attributes);
            this.builder.characters(text);
            this.end("mi");
            return;
        }
        this.operator(text, attributes);
    }

    private standardFace(variant: string, font: TexCharacterFont): Attributes {
        // CSSPager's last font for TeX is the standard Times of PDF, which has no mathematical alphanumeric symbols: a letter is
        // the plain one in the standard face of its style, and the styles that no standard face has are upright.
        const styles: Array<string> = [];
        if (variant.includes("bold")) {
            styles.push("font-weight: bold");
        }
        if (variant.includes("italic")) {
            styles.push("font-style: italic");
        }
        if (variant.includes("sans-serif")) {
            styles.push("font-family: sans-serif");
        } else if (variant === "monospace") {
            styles.push("font-family: monospace");
        } else if (font.family !== undefined) {
            styles.push("font-family: " + font.family);
        }
        return styles.length === 0 ? [] : [["style", styles.join("; ")]];
    }

    private variant(legacy: string, font: TexCharacterFont, implicit: string): string {
        // A letter that the math fonts move to another style shows that style, unless the element shows it already.
        if (!font.changed) {
            return legacy;
        }
        const wanted: string = TexMathFonts.variant(font.style, font.bold);
        return wanted === (legacy === "" ? implicit : legacy) ? legacy : wanted;
    }

    private operator(text: string, attributes: Attributes): void {
        // TEX.md 7.2: TeX puts all the space between atoms and decides limits by its style, so MathML adds no space and moves nothing.
        const values: Map<string, string> = new Map<string, string>([["lspace", "0"], ["rspace", "0"], ["stretchy", "false"], ["movablelimits", "false"]]);
        for (const [name, value] of attributes) {
            values.set(name, value);
        }
        this.start("mo", [...values.entries()]);
        this.builder.characters(text);
        this.end("mo");
    }

    private nucleus(nucleus: TexNucleus, style: number, texClass: TexClass): void {
        switch (nucleus.kind) {
            case "char":
                this.token(nucleus.text, nucleus, texClass, style, texClass === "op");
                return;
            case "list": {
                // tex.web §1186: a group that is one ord atom without scripts gives its character to the nucleus, so \mathop{:} is a
                // character operator.
                const only: TexNode | undefined = nucleus.list.length === 1 ? nucleus.list[0] : undefined;
                if (texClass === "op" && only !== undefined && only.kind === "atom" && only.texClass === "ord" && only.nucleus.kind === "char"
                    && only.subscript === undefined && only.superscript === undefined) {
                    this.token(only.nucleus.text, only.nucleus, texClass, style, true);
                    return;
                }
                this.list(nucleus.list, style, true);
                return;
            }
            case "fraction":
                this.fraction(nucleus, style);
                return;
            case "radical":
                this.radical(nucleus, style);
                return;
            case "accent":
                this.accent(nucleus, style, texClass === "op");
                return;
            case "stack":
                this.stack(nucleus, style);
                return;
            case "fenced":
                this.fenced(nucleus, style);
                return;
            case "delimiter":
                this.delimiter(nucleus, style);
                return;
            case "table":
                this.table(nucleus, false);
                return;
            case "text":
                this.text(nucleus.items);
                return;
            case "enclose":
                if (nucleus.color === undefined) {
                    this.start("menclose", [["notation", nucleus.notation]]);
                    this.list(nucleus.body, style, false);
                    this.end("menclose");
                    return;
                }
                // cancel.sty: only the stroke takes \CancelColor; it is drawn around a hidden copy of the argument in a box of no
                // width, over the argument in its own color.
                this.start("mrow", []);
                this.start("mpadded", [["width", "0"]]);
                this.start("menclose", [["notation", nucleus.notation], ["mathcolor", nucleus.color]]);
                this.start("mphantom", []);
                this.list(nucleus.body, style, false);
                this.end("mphantom");
                this.end("menclose");
                this.end("mpadded");
                this.list(nucleus.body, style, false);
                this.end("mrow");
                return;
            case "padded":
                this.padded(nucleus, style);
                return;
            case "overlay":
                this.overlay(nucleus, style);
                return;
            case "graphic":
                this.empty("mglyph", [["src", this.graphic(nucleus.index)]]);
                return;
            case "image": {
                const attributes: Attributes = [["src", this.image(nucleus.source)]];
                if (nucleus.width !== undefined) {
                    attributes.push(["width", this.length(nucleus.width, "rem")]);
                }
                if (nucleus.height !== undefined) {
                    attributes.push(["height", this.length(nucleus.height, "rem")]);
                }
                this.empty("mglyph", attributes);
                return;
            }
            case "error":
                // TEX.md 9: an undefined command or environment shows its name in an merror, MathML 4's element for error messages.
                this.start("merror", []);
                this.start("mtext", []);
                this.builder.characters(nucleus.text);
                this.end("mtext");
                this.end("merror");
                return;
            case "multiscripts":
                this.multiscripts(nucleus, style);
                return;
            case "strut":
                // The math layout gives this row the height and depth of its ( grown by the fractions of its total height, no width and no ink.
                this.start("mrow", [[MathLayout.STRUT, nucleus.up + " " + nucleus.down]]);
                this.operator("(", this.symbolFont("(", style));
                this.end("mrow");
                return;
            case "deeper":
                // The math layout lays out the third child when the first is deeper than the second and the fourth otherwise, and
                // draws neither of the first two.
                this.start("mrow", [[MathLayout.DEEPER, ""]]);
                this.list(nucleus.first, style, true);
                this.list(nucleus.second, style, true);
                this.list(nucleus.deeper, style, true);
                this.list(nucleus.otherwise, style, true);
                this.end("mrow");
                return;
            case "depthof":
                // The math layout gives this row the first child with the depth of the second, which it does not draw.
                this.start("mrow", [[MathLayout.DEPTH, ""]]);
                this.list(nucleus.body, style, true);
                this.list(nucleus.reference, style, true);
                this.end("mrow");
                return;
            default:
                this.start("mrow", [["style", nucleus.style]]);
                if (nucleus.body !== undefined) {
                    this.list(nucleus.body, style, false);
                }
                if (nucleus.text !== undefined) {
                    this.hlist(nucleus.text);
                }
                this.end("mrow");
                return;
        }
    }

    private radical(radical: TexRadical, style: number): void {
        // bm.dtx, \bm@radical: \bm\sqrtsign makes the sign bold and not the radicand; MathML draws the sign in the font of the msqrt,
        // so the parts inside it go back to the font of the formula.
        const [sign, reset]: readonly [Attributes, Attributes] = radical.version === undefined ? [[], []] : this.boldSign(style, radical.version);
        const part: (draw: () => void) => void = (draw: () => void): void => {
            if (reset.length === 0) {
                draw();
                return;
            }
            this.start("mrow", reset);
            draw();
            this.end("mrow");
        };
        if (radical.index === undefined) {
            this.start("msqrt", sign);
            part(() => this.list(radical.body, style, false));
            this.end("msqrt");
            return;
        }
        this.start("mroot", sign);
        part(() => this.list(radical.body, style, true));
        part(() => this.rootIndex(radical.index as TexList, radical.up ?? 0, radical.left ?? 0));
        this.end("mroot");
    }

    private boldSign(style: number, version: string): readonly [Attributes, Attributes] {
        const bold: TexCharacterFont = this.fonts.character(0x221A, 0, false, true, version, this.count, this.points, style);
        const normal: TexCharacterFont = this.fonts.character(0x221A, 0, false, false, this.version, this.count, this.points, style);
        const signStyles: Array<string> = [];
        const resetStyles: Array<string> = [];
        const family: string | undefined = normal.family ?? this.fonts.rootFamily;
        if (bold.family !== undefined && bold.family !== family && family !== undefined) {
            signStyles.push("font-family: " + bold.family);
            resetStyles.push("font-family: " + family);
        }
        if (bold.bold) {
            // As boldMark does for a mark: a version without a bold font of its own is drawn bold.
            signStyles.push("font-weight: bold");
            resetStyles.push("font-weight: normal");
        }
        return [signStyles.length === 0 ? [] : [["style", signStyles.join("; ")]], resetStyles.length === 0 ? [] : [["style", resetStyles.join("; ")]]];
    }

    private boldMark(text: string, style: number, version: string): Attributes {
        // bm.dtx: the mark comes from the font of the bold version; where that version has no bold font, MathML makes it bold.
        const font: TexCharacterFont = this.fonts.character(text.codePointAt(0) ?? 0, 0, false, true, version, this.count, this.points, style);
        const attributes: Attributes = font.bold ? [["mathvariant", "bold"]] : [];
        if (font.family !== undefined) {
            attributes.push(["style", "font-family: " + font.family]);
        }
        return attributes;
    }

    private rootIndex(index: TexList, up: number, left: number): void {
        // amsmath.dtx, \r@@t: the index rises by .6 of 1.667 times \uproot@ mu and moves left by \leftroot@ mu of the radical's
        // style; MathML Core sets the index two script levels smaller, at 0.71 squared of the radical's font size.
        if (up === 0 && left === 0) {
            this.list(index, 3, true);
            return;
        }
        const mu: number = 1 / 18 / (0.71 * 0.71);
        const attributes: Attributes = [];
        if (up !== 0) {
            attributes.push(["voffset", this.length(0.6 * 1.667 * up * mu, "em")]);
        }
        this.start("mpadded", attributes);
        // \r@@t moves the root box with kerns on both sides of it, so the width of the index stays as it was.
        this.space(-left * mu, "em");
        this.list(index, 3, false);
        this.space(left * mu, "em");
        this.end("mpadded");
    }

    private fraction(fraction: TexFraction, style: number): void {
        // TeXbook Appendix G, rule 15: numerator and denominator one style smaller; tex.web §748: without delimiters the fraction
        // has \nulldelimiterspace on each side, which replaces the padding of MathML Core's mfrac.
        const inner: number = style === 0 ? 1 : (style === 1 ? 2 : 3);
        const delimited: boolean = fraction.left !== undefined || fraction.right !== undefined;
        const attributes: Attributes = [];
        if (fraction.thickness !== undefined) {
            attributes.push(["linethickness", this.length(fraction.thickness, "rem")]);
        }
        const numerator: string | undefined = this.fillAlignment(fraction.numerator);
        const denominator: string | undefined = this.fillAlignment(fraction.denominator);
        if (numerator !== undefined) {
            attributes.push(["numalign", numerator]);
        }
        if (denominator !== undefined) {
            attributes.push(["denomalign", denominator]);
        }
        attributes.push(["style", "padding-inline: " + (delimited ? "0" : this.length(this.nullDelimiter, "rem"))]);
        if (delimited) {
            this.start("mrow", []);
            this.fractionDelimiter(fraction.left, style);
        }
        this.start("mfrac", attributes);
        this.list(fraction.numerator, inner, true);
        this.list(fraction.denominator, inner, true);
        this.end("mfrac");
        if (delimited) {
            this.fractionDelimiter(fraction.right, style);
            this.end("mrow");
        }
    }

    private fillAlignment(list: TexList): string | undefined {
        // tex.web §715: the narrower part of a fraction is reboxed between \hss glue, which fill glue at one edge overpowers.
        let leading: boolean = false;
        let trailing: boolean = false;
        let content: boolean = false;
        for (const node of list) {
            if (node.kind === "space" && node.fill) {
                if (content) {
                    trailing = true;
                } else {
                    leading = true;
                }
            } else if (node.kind === "atom" || node.kind === "middle" || (node.kind === "space" && node.width !== 0) || (node.kind === "rule" && node.width !== 0)) {
                content = true;
                trailing = false;
            }
        }
        if (leading === trailing) {
            return undefined;
        }
        return leading ? "right" : "left";
    }

    private fractionDelimiter(delimiter: string | undefined, style: number): void {
        if (delimiter === undefined) {
            this.space(this.nullDelimiter, "rem");
        } else {
            this.operator(delimiter, [["stretchy", "true"], ["symmetric", "true"], ...this.symbolFont(delimiter, style)]);
        }
    }

    private accent(accent: TexAccent, style: number, operator: boolean): void {
        // TEX.md 7.7: the mark is the spacing form of the combining character, as a lone combining mark has nothing to combine
        // with; an over or under construction is an operator whose mark is no accent.
        const element: string = accent.under ? "munder" : "mover";
        this.start(element, [[accent.under ? "accentunder" : "accent", operator ? "false" : "true"]]);
        this.list(accent.body, style, true);
        const mark: string = SPACING_MARKS.get(accent.mark) ?? accent.mark;
        const font: Attributes = accent.version === undefined ? this.symbolFont(accent.mark, style) : this.boldMark(accent.mark, style, accent.version);
        this.operator(mark, [["stretchy", accent.stretchy ? "true" : "false"], ...font]);
        this.end(element);
    }

    private stack(stack: TexStack, style: number): void {
        const script: number = style <= 1 ? 2 : 3;
        let element: string | undefined;
        if (stack.over !== undefined && stack.under !== undefined) {
            element = "munderover";
        } else if (stack.over !== undefined) {
            element = "mover";
        } else if (stack.under !== undefined) {
            element = "munder";
        }
        if (element === undefined) {
            this.list(stack.base, style, true);
            return;
        }
        const attributes: Attributes = [];
        if (stack.align !== undefined) {
            attributes.push(["align", stack.align]);
        }
        if (stack.accent === true) {
            attributes.push([stack.over !== undefined ? "accent" : "accentunder", "true"]);
        }
        this.start(element, attributes);
        this.list(stack.base, style, true);
        if (stack.under !== undefined) {
            this.list(stack.under, script, true);
        }
        if (stack.over !== undefined) {
            this.list(stack.over, script, true);
        }
        this.end(element);
    }

    private fenced(fenced: TexFenced, style: number): void {
        // TEX.md 7.6: the delimiters of \left and \right stretch to the list between them; "." is the null delimiter space.
        this.start("mrow", []);
        if (fenced.left === undefined) {
            this.space(this.nullDelimiter, "rem");
        } else {
            this.operator(fenced.left, [["stretchy", "true"], ["symmetric", "true"], ["fence", "true"], ["form", "prefix"], ...this.symbolFont(fenced.left, style)]);
        }
        this.list(fenced.body, style, false);
        if (fenced.right === undefined) {
            this.space(this.nullDelimiter, "rem");
        } else {
            this.operator(fenced.right, [["stretchy", "true"], ["symmetric", "true"], ["fence", "true"], ["form", "postfix"],
                ...this.symbolFont(fenced.right, style)]);
        }
        this.end("mrow");
    }

    private delimiter(delimiter: TexDelimiter, style: number): void {
        // A sized delimiter has the size its command computed; a horizontal one stretches to its scripts, and at least to its size.
        if (delimiter.text === undefined) {
            this.space(this.nullDelimiter, "rem");
            return;
        }
        const font: Attributes = this.symbolFont(delimiter.text, style);
        if (delimiter.fill === true) {
            // The math layout stretches the brace across the room that a cell or a box of a given width leaves to its leaders.
            this.start("mrow", [[MathLayout.LEADERS, ""]]);
            this.operator(delimiter.text, [["stretchy", "true"], ...font]);
            this.end("mrow");
            return;
        }
        if (!delimiter.inline) {
            const size: string = this.length(delimiter.size, "em");
            this.operator(delimiter.text, [["stretchy", "true"], ["symmetric", "true"], ["minsize", size], ["maxsize", size], ...font]);
            return;
        }
        if (delimiter.size <= 0) {
            this.operator(delimiter.text, [["stretchy", "true"], ...font]);
            return;
        }
        this.start("mover", [["accent", "true"]]);
        this.operator(delimiter.text, [["stretchy", "true"], ...font]);
        this.empty("mspace", [["width", this.length(delimiter.size, "em")]]);
        this.end("mover");
    }

    private padded(padded: TexPadded, style: number): void {
        // TEX.md 7.8: a box of a given size, its content raised, hidden or moved by a part of its own width, as \llap and \clap do.
        const attributes: Attributes = [];
        if (padded.width !== undefined) {
            attributes.push(["width", this.length(padded.width, "rem")]);
        }
        if (padded.height !== undefined) {
            attributes.push(["height", this.length(padded.height, "rem")]);
        }
        if (padded.depth !== undefined) {
            attributes.push(["depth", this.length(padded.depth, "rem")]);
        }
        if (padded.voffset !== undefined && padded.voffset !== 0) {
            attributes.push(["voffset", this.length(padded.voffset, "rem")]);
        }
        const measured: TexMeasuredBox | undefined = padded.measured;
        if (measured !== undefined) {
            // The math layout adds these multiples of the content's own height, depth and width to the attributes, as \raisebox does.
            const terms: (values: readonly [number, number, number] | undefined) => string = (values: readonly [number, number, number] | undefined): string =>
                values === undefined ? "none" : values.map((value: number) => String(Math.round(value * 10000) / 10000)).join(" ");
            attributes.push([MathLayout.MEASURED, terms(measured.raise) + " " + terms(measured.height) + " " + terms(measured.depth)]);
        }
        const element: string = attributes.length > 0 ? "mpadded" : "mrow";
        const shifted: boolean = padded.shift !== undefined && padded.shift !== 0;
        const styles: Array<string> = [];
        if (shifted) {
            styles.push("transform: translateX(" + padded.shift + "%)");
        }
        if (padded.cramped === true) {
            // TeX's cramped styles raise superscripts less, which is MathML Core's math-shift: compact.
            styles.push("math-shift: compact");
        }
        this.start(element, attributes);
        if (padded.phantom) {
            this.start("mphantom", []);
        }
        if (styles.length > 0) {
            this.start("mrow", [["style", styles.join("; ")]]);
        }
        if (padded.body !== undefined) {
            this.list(padded.body, style, false);
        }
        if (padded.text !== undefined) {
            this.hlist(padded.text);
        }
        if (styles.length > 0) {
            this.end("mrow");
        }
        if (padded.phantom) {
            this.end("mphantom");
        }
        this.end(element);
    }

    private overlay(overlay: TexOverlay, style: number): void {
        // ltboxes.dtx, \makebox with the width of another formula: the reference is hidden and gives the width, the body is drawn
        // over it flush left, flush right, or centered by an munder whose base has no width and whose script has no height.
        this.start("mrow", []);
        if (overlay.align === "right") {
            this.hidden(overlay.reference, style);
        }
        if (overlay.align === "center") {
            this.start("mpadded", [["height", "0"], ["depth", "0"]]);
            this.start("munder", [["accentunder", "false"]]);
            this.lapped(overlay.body, style, -50);
            this.start("mpadded", [["height", "0"], ["depth", "0"], ["displaystyle", style === 0 ? "true" : "false"],
                ["scriptlevel", String(Math.max(0, style - 1))]]);
            this.hidden(overlay.reference, style);
            this.end("mpadded");
            this.end("munder");
            this.end("mpadded");
            this.start("mpadded", [["width", "0"]]);
            this.hidden(overlay.body, style);
            this.end("mpadded");
        } else {
            this.lapped(overlay.body, style, overlay.align === "right" ? -100 : 0);
        }
        if (overlay.align === "left") {
            this.hidden(overlay.reference, style);
        }
        this.end("mrow");
    }

    private lapped(list: TexList, style: number, shift: number): void {
        this.start("mpadded", [["width", "0"]]);
        if (shift !== 0) {
            this.start("mrow", [["style", "transform: translateX(" + shift + "%)"]]);
        }
        this.list(list, style, false);
        if (shift !== 0) {
            this.end("mrow");
        }
        this.end("mpadded");
    }

    private hidden(list: TexList, style: number): void {
        this.start("mphantom", []);
        this.list(list, style, false);
        this.end("mphantom");
    }

    private multiscripts(scripts: TexMultiscripts, style: number): void {
        const script: number = style <= 1 ? 2 : 3;
        const field: (list: TexList | undefined) => void = (list: TexList | undefined): void => {
            if (list === undefined) {
                this.empty("mrow", []);
            } else {
                this.list(list, script, true);
            }
        };
        this.start("mmultiscripts", []);
        this.list(scripts.base, style, true);
        for (const [subscript, superscript] of scripts.post) {
            field(subscript);
            field(superscript);
        }
        if (scripts.pre.length > 0) {
            this.empty("mprescripts", []);
            for (const [subscript, superscript] of scripts.pre) {
                field(subscript);
                field(superscript);
            }
        }
        this.end("mmultiscripts");
    }

    private table(table: TexTable, leqno: boolean): void {
        // TEX.md 7.9: every alignment is an mtable whose cells carry the column alignment, the column spacing and the rules; the
        // numbers of a display take a column of their own.
        const tagged: boolean = table.display && table.rows.some((row: TexRow) => row.tag !== undefined);
        const lineWidth: number | undefined = table.width;
        const attributes: Attributes = [];
        if (table.vertical === "top" || table.vertical === "baseline") {
            attributes.push(["align", "baseline 1"]);
        } else if (table.vertical === "bottom") {
            attributes.push(["align", "baseline -1"]);
        }
        if (lineWidth !== undefined) {
            attributes.push(["style", "width: " + this.length(lineWidth, "rem")]);
        }
        const vbox: TexVBox | undefined = table.vbox;
        // The math layout stacks the rows of a vertical box as TeX stacks its boxes; the lengths are in ems of the box's own size.
        const em: (rem: number) => string = (rem: number): string => String(vbox === undefined ? 0 : Math.round(rem * 10 / vbox.size * 10000) / 10000);
        if (vbox !== undefined) {
            const kind: string = table.vertical === "top" ? "vtop" : (table.vertical === "center" ? "vcenter" : "vbox");
            attributes.push(["mathsize", this.length(vbox.size / 10, "rem")], [MathLayout.VBOX, kind + " " + em(vbox.baselineskip) + " " + em(vbox.lineskip) + " "
                + em(vbox.lineskiplimit) + (vbox.height === undefined ? "" : " " + em(vbox.height))]);
        }
        this.start("mtable", attributes);
        // lttab.dtx, \@array: \baselineskip and \lineskip are zero, so the rows of an array touch and \@arstrut sets their height.
        const strut: boolean = table.strut === true;
        const total: number = table.columns + (tagged ? 1 : 0);
        let lastRow: number = -1;
        for (let index: number = 0; index < table.rows.length; index++) {
            if (table.rows[index].intertext === undefined) {
                lastRow = index;
            }
        }
        for (let index: number = 0; index < table.rows.length; index++) {
            const row: TexRow = table.rows[index];
            const glue: TexRow["glue"] = vbox === undefined ? undefined : row.glue;
            const rowAttributes: Attributes = glue === undefined ? [] : [[MathLayout.VGLUE, em(glue.width) + " " + em(glue.stretch) + " " + glue.stretchOrder + " " + em(glue.shrink) + " "
                + glue.shrinkOrder]];
            if (row.skip !== undefined) {
                // A \noalign{\vskip} is glue between two rows of the vertical list; the row has the margin that the table layout adds above it.
                rowAttributes.push([MathLayout.VSKIP, ""], ["style", "margin-block-start: " + this.length(row.skip, "rem")]);
            }
            this.start("mtr", rowAttributes);
            if (row.intertext !== undefined) {
                this.start("mtd", [["columnspan", String(Math.max(1, total))], ["style", "padding: 0; text-align: left"]]);
                this.hlist(row.intertext);
                this.end("mtd");
                this.end("mtr");
                continue;
            }
            const below: number = row.depth + (index < lastRow ? row.gap : 0);
            let end: string | undefined;
            if (below > 0) {
                // The space below the row adds to the 0.5ex padding that MathML Core's user agent stylesheet gives mtd.
                end = strut ? this.length(below, "rem") : "calc(0.5ex + " + this.length(below, "rem") + ")";
            }
            if (tagged && leqno) {
                this.tagCell(row.tag, false, true, below);
            }
            let columns: number = 0;
            for (let cell: number = 0; cell < row.cells.length; cell++) {
                this.cell(row.cells[cell], end, strut);
                columns += row.cells[cell].span;
            }
            const filler: Array<string> = strut ? ["padding-block: 0"] : [];
            if (end !== undefined) {
                filler.push("padding-block-end: " + end);
            }
            for (; columns < table.columns; columns++) {
                this.empty("mtd", filler.length > 0 ? [["style", filler.join("; ")]] : []);
            }
            if (tagged && !leqno) {
                this.tagCell(row.tag, false, false, below);
            }
            this.end("mtr");
        }
        this.end("mtable");
    }

    private cell(cell: TexCell, end: string | undefined, strut: boolean): void {
        const attributes: Attributes = [];
        if (cell.span > 1) {
            attributes.push(["columnspan", String(cell.span)]);
        }
        if (cell.style >= 0) {
            attributes.push(["displaystyle", cell.style === 0 ? "true" : "false"], ["scriptlevel", String(Math.max(0, cell.style - 1))]);
        }
        const styles: Array<string> = ["text-align: " + cell.align, "padding-inline-start: " + this.length(cell.paddingStart, "rem"),
            "padding-inline-end: " + this.length(cell.paddingEnd, "rem")];
        if (strut) {
            styles.push("padding-block: 0");
        }
        if (end !== undefined) {
            styles.push("padding-block-end: " + end);
        }
        if (cell.width !== undefined) {
            styles.push("width: " + this.length(cell.width, "rem"));
        }
        if (cell.borderStart !== undefined) {
            styles.push("border-inline-start: " + cell.borderStart);
        }
        if (cell.borderEnd !== undefined) {
            styles.push("border-inline-end: " + cell.borderEnd);
        }
        if (cell.borderTop !== undefined) {
            styles.push("border-block-start: " + cell.borderTop);
        }
        if (cell.borderBottom !== undefined) {
            styles.push("border-block-end: " + cell.borderBottom);
        }
        attributes.push(["style", styles.join("; ")]);
        this.start("mtd", attributes);
        const version: string = this.version;
        const count: number = this.count;
        this.version = cell.version ?? version;
        this.count = cell.fonts ?? count;
        if (cell.dots !== undefined) {
            this.leaders(cell.dots);
        }
        if (cell.list !== undefined) {
            this.list(cell.list, cell.style >= 0 ? cell.style : 1, false);
        }
        if (cell.text !== undefined) {
            this.hlist(cell.text);
        }
        this.version = version;
        this.count = count;
        this.end("mtd");
    }

    private leaders(factor: number): void {
        // amsmath, \hdots@for: \mkern-k \xleaders\hbox{$\mkern k.\mkern k$}\hfill \mkern-k, k being factor times 1.5mu; the box is a
        // formula in text style, and the math layout repeats it across the cell as tex.web §627 does.
        const kern: number = factor * 1.5 / 18;
        const box: TexList = [{ kind: "space", width: kern, unit: "em", fill: false },
            { kind: "atom", texClass: "ord", nucleus: { kind: "char", text: ".", family: 1, letter: false, bold: false, styled: false } },
            { kind: "space", width: kern, unit: "em", fill: false }];
        this.space(-kern, "em");
        this.start("mrow", [["displaystyle", "false"], ["scriptlevel", "0"], [MathLayout.LEADERS, ""]]);
        this.list(box, 1, false);
        this.end("mrow");
        this.space(-kern, "em");
    }
}
