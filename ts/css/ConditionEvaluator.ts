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

import type { CssNode, FunctionNode, MediaQuery, MediaQueryList } from "css-tree";
import { parse, walk } from "css-tree";
import { STANDARD_FONTS } from "../fonts/generated/StandardFonts.js";
import type { StandardFontData } from "../fonts/Typeface.js";
import { FontMatcher } from "../pdf/FontMatcher.js";
import { PdfSyntax } from "../writer/PdfSyntax.js";
import { AsciiCase } from "./AsciiCase.js";
import { CssIdentifierEscaping } from "./CssIdentifierEscaping.js";
import { CalcParser } from "./values/CalcParser.js";
import type { CalcContext } from "./values/CalcSimplifier.js";
import { CalcSimplifier } from "./values/CalcSimplifier.js";
import type { NumericType } from "./values/CalcTypes.js";
import { CalcTypes } from "./values/CalcTypes.js";
import type { CalcLeaf, CalcNode } from "./values/CssValue.js";
import { CssUnits } from "./values/CssUnits.js";
import { CssValueParser } from "./values/CssValueParser.js";

export type TriState = "true" | "false" | "unknown";

export interface PageSize {
    width: number;
    height: number;
}

type RangeType = "length" | "ratio" | "resolution" | "integer";

interface DiscreteFeature {
    values: ReadonlyArray<string>;
    current?: string;
}

const SIZE_FEATURES: ReadonlySet<string> = new Set<string>([
    "width", "height", "aspect-ratio", "orientation", "device-width", "device-height", "device-aspect-ratio"
]);

const RANGE_FEATURES: Readonly<Record<string, RangeType>> = {
    "width": "length",
    "height": "length",
    "aspect-ratio": "ratio",
    "horizontal-viewport-segments": "integer",
    "vertical-viewport-segments": "integer",
    "resolution": "resolution",
    "color": "integer",
    "color-index": "integer",
    "monochrome": "integer",
    "device-width": "length",
    "device-height": "length",
    "device-aspect-ratio": "ratio"
};

const DISCRETE_FEATURES: Readonly<Record<string, DiscreteFeature>> = {
    "overflow-block": { values: ["none", "scroll", "paged"], current: "paged" },
    "overflow-inline": { values: ["none", "scroll"], current: "none" },
    "display-mode": { values: ["fullscreen", "standalone", "minimal-ui", "browser", "picture-in-picture"] },
    "scan": { values: ["interlace", "progressive"] },
    "grid": { values: ["0", "1"], current: "0" },
    "update": { values: ["none", "slow", "fast"], current: "none" },
    "environment-blending": { values: ["opaque", "additive", "subtractive"], current: "opaque" },
    "color-gamut": { values: ["srgb", "p3", "rec2020"], current: "srgb" },
    "dynamic-range": { values: ["standard", "high"], current: "standard" },
    "inverted-colors": { values: ["none", "inverted"], current: "none" },
    "pointer": { values: ["none", "coarse", "fine"], current: "none" },
    "hover": { values: ["none", "hover"], current: "none" },
    "any-pointer": { values: ["none", "coarse", "fine"], current: "none" },
    "any-hover": { values: ["none", "hover"], current: "none" },
    "nav-controls": { values: ["none", "back"], current: "none" },
    "video-color-gamut": { values: ["srgb", "p3", "rec2020"], current: "srgb" },
    "video-dynamic-range": { values: ["standard", "high"], current: "standard" },
    "scripting": { values: ["none", "initial-only", "enabled"], current: "none" },
    "prefers-reduced-motion": { values: ["no-preference", "reduce"], current: "no-preference" },
    "prefers-reduced-transparency": { values: ["no-preference", "reduce"], current: "no-preference" },
    "prefers-contrast": { values: ["no-preference", "less", "more", "custom"], current: "no-preference" },
    "forced-colors": { values: ["none", "active"], current: "none" },
    "prefers-color-scheme": { values: ["light", "dark"], current: "light" },
    "prefers-reduced-data": { values: ["no-preference", "reduce"], current: "no-preference" },
    "display-state": { values: ["normal", "minimized", "maximized", "fullscreen"] },
    "resizable": { values: ["true", "false"], current: "false" },
    "shape": { values: ["rect", "round"], current: "rect" }
};

const FALSE_IN_BOOLEAN_CONTEXT: ReadonlySet<string> = new Set<string>(["none", "no-preference", "0", "false"]);

const INITIAL_FONT_SIZE_PX: number = 16;
const DIGIT_ZERO: number = 0x30;
const VIEWPORT_UNIT: RegExp = /^(?:[sld]?v|cq)(w|h|i|b|min|max)$/;

export class ConditionEvaluator {

    private readonly page: PageSize;
    private readonly asciiCase: AsciiCase = new AsciiCase();
    private readonly escaping: CssIdentifierEscaping = new CssIdentifierEscaping();
    private readonly calc: CalcParser = new CalcParser();
    private readonly types: CalcTypes = new CalcTypes();
    private readonly simplifier: CalcSimplifier = new CalcSimplifier();
    private readonly units: CssUnits = new CssUnits();
    private readonly customMedia: Map<string, MediaQueryList | boolean> = new Map<string, MediaQueryList | boolean>();

    constructor(page: PageSize) {
        this.page = page;
    }

    define(name: string, value: MediaQueryList | boolean): void {
        // Media Queries 5 §10: the last @custom-media rule for a name is the one that counts; the name is the <dashed-ident> its escapes give.
        this.customMedia.set(this.escaping.unescape(name), value);
    }

    parse(text: string): MediaQueryList | null {
        // css-tree matches not, only and and on their source text, so the identifiers are given their serialized form before it reads them.
        try {
            const list: CssNode = parse(this.escaping.canonicalIdentifiers(text), { context: "mediaQueryList" });
            return list.type === "MediaQueryList" ? list : null;
        } catch {
            return null;
        }
    }

    matchesList(list: MediaQueryList | null): boolean {
        // Media Queries 5 §2.1: an empty list is true, and a list is true when any of its queries is true.
        if (list === null || list.children.isEmpty) {
            return true;
        }
        for (const query of list.children) {
            if (query.type === "MediaQuery" && this.evaluateQuery(query) === "true") {
                return true;
            }
        }
        return false;
    }

    evaluate(list: MediaQueryList): TriState {
        // CSS Values 5 §7.3: media() in if() keeps unknown for the boolean logic around it.
        let result: TriState = "false";
        for (const query of list.children) {
            const state: TriState = query.type === "MediaQuery" ? this.evaluateQuery(query) : "unknown";
            if (state === "true") {
                return "true";
            }
            if (state === "unknown") {
                result = "unknown";
            }
        }
        return result;
    }

    mentionsPageSize(list: MediaQueryList | null): boolean {
        // CSS Paged Media 3 §7.1: a size declaration qualified by a query on the page size is ignored.
        let found: boolean = false;
        if (list === null) {
            return false;
        }
        for (const query of list.children) {
            if (query.type === "MediaQuery" && query.condition !== null) {
                found = found || this.conditionMentionsSize(query.condition);
            }
        }
        return found;
    }

    private conditionMentionsSize(node: CssNode): boolean {
        const extension: string | undefined = node.type === "Feature" ? this.escaping.unescape(node.name) : undefined;
        if (extension !== undefined && extension.startsWith("--")) {
            const definition: MediaQueryList | boolean | undefined = this.customMedia.get(extension);
            return definition !== undefined && typeof definition !== "boolean" && !this.inLoop(extension) && this.mentionsPageSize(definition);
        }
        if (node.type === "Feature") {
            return SIZE_FEATURES.has(this.baseName(node.name));
        }
        if (node.type === "FeatureRange") {
            const name: string | undefined = this.rangeName(node.left, node.middle, node.right);
            return name !== undefined && SIZE_FEATURES.has(name);
        }
        if (node.type === "Condition") {
            return node.children.toArray().some((child: CssNode) => this.conditionMentionsSize(child));
        }
        return false;
    }

    private evaluateQuery(query: MediaQuery): TriState {
        // Media Queries 5 §3.2: what fails the grammar comes as a query with neither a type nor a condition, and is not all.
        if (query.mediaType === null && query.condition === null) {
            return "false";
        }
        // Media Queries 5 §2.3: a query without a type is for all media; only print and all describe a PDF.
        const type: string = query.mediaType === null ? "all" : this.keyword(query.mediaType);
        const typeResult: TriState = type === "print" || type === "all" ? "true" : "false";
        const conditionResult: TriState = query.condition === null ? "true" : this.evaluateCondition(query.condition);
        const combined: TriState = this.and([typeResult, conditionResult]);
        return query.modifier !== null && this.keyword(query.modifier) === "not" ? this.not(combined) : combined;
    }

    private evaluateCondition(node: CssNode): TriState {
        switch (node.type) {
            case "Condition":
                return this.evaluateChildren(node.children.toArray());
            case "Feature":
                return this.evaluateFeature(node.name, node.value);
            case "FeatureRange":
                return this.evaluateRange(node.left, node.leftComparison, node.middle, node.rightComparison, node.right);
            default:
                // Media Queries 5 §3.1: <general-enclosed> evaluates to unknown.
                return "unknown";
        }
    }

    private evaluateChildren(children: ReadonlyArray<CssNode>): TriState {
        if (children.length === 2 && children[0].type === "Identifier" && this.keyword(children[0].name) === "not") {
            return this.not(this.evaluateCondition(children[1]));
        }
        const operands: Array<TriState> = [];
        let operator: string = "and";
        for (const child of children) {
            if (child.type === "Identifier" && ["and", "or"].includes(this.keyword(child.name))) {
                operator = this.keyword(child.name);
            } else {
                operands.push(this.evaluateCondition(child));
            }
        }
        return operator === "or" ? this.or(operands) : this.and(operands);
    }

    private evaluateCustom(name: string): TriState {
        // Media Queries 5 §10: a custom media query is evaluated logically, and "an undefined media feature" is unknown (§3.2), as is each one
        // in a loop, which "fail[s] to be defined"; a query that only refers to a loop is defined.
        const definition: MediaQueryList | boolean | undefined = this.customMedia.get(name);
        if (definition === undefined || this.inLoop(name)) {
            return "unknown";
        }
        return typeof definition === "boolean" ? (definition ? "true" : "false") : this.evaluate(definition);
    }

    private inLoop(name: string): boolean {
        // §10: a query is in a loop when it is "defined in terms of itself or of another custom media query that directly or indirectly refers
        // to it", that is, when its references lead back to it.
        const visited: Set<string> = new Set<string>();
        const pending: Array<string> = this.references(name);
        while (pending.length > 0) {
            const next: string = pending.pop() as string;
            if (next === name) {
                return true;
            }
            if (!visited.has(next)) {
                visited.add(next);
                pending.push(...this.references(next));
            }
        }
        return false;
    }

    private references(name: string): Array<string> {
        // §10: an <extension-name> "must be used in a boolean context", so only a feature without a value refers to a custom media query.
        const definition: MediaQueryList | boolean | undefined = this.customMedia.get(name);
        const found: Array<string> = [];
        if (definition === undefined || typeof definition === "boolean") {
            return found;
        }
        walk(definition, (node: CssNode) => {
            const extension: string = node.type === "Feature" ? this.escaping.unescape(node.name) : "";
            if (node.type === "Feature" && extension.startsWith("--") && node.value === null) {
                found.push(extension);
            }
        });
        return found;
    }

    private evaluateFeature(featureName: string, value: CssNode | null): TriState {
        const extension: string = this.escaping.unescape(featureName);
        if (extension.startsWith("--")) {
            return value === null ? this.evaluateCustom(extension) : "unknown";
        }
        const rawName: string = this.asciiCase.foldLower(extension);
        const discrete: DiscreteFeature | undefined = this.discrete(rawName);
        if (discrete !== undefined) {
            // Media Queries 5 §2.4.2: in a boolean context a feature is false for none, 0 and the values it defines as false.
            if (value === null) {
                return discrete.current !== undefined && !FALSE_IN_BOOLEAN_CONTEXT.has(discrete.current) ? "true" : "false";
            }
            // Media Queries 5 §3.2: a value outside the syntax of the feature is unknown.
            const keyword: string | undefined = this.keywordOf(value);
            if (keyword === undefined || !discrete.values.includes(keyword)) {
                return "unknown";
            }
            return keyword === discrete.current ? "true" : "false";
        }
        // Media Queries 5 §2.4.4: only range features take the min- and max- prefixes, which stand for >= and <=.
        const comparison: string = rawName.startsWith("min-") ? ">=" : (rawName.startsWith("max-") ? "<=" : "=");
        const name: string = comparison === "=" ? rawName : rawName.substring(4);
        const type: RangeType | undefined = RANGE_FEATURES[name];
        if (type === undefined) {
            return "unknown";
        }
        const actual: number = this.featureValue(name);
        if (value === null) {
            return comparison !== "=" ? "unknown" : (actual !== 0 ? "true" : "false");
        }
        const requested: number | undefined = this.requestedValue(type, value);
        if (requested === undefined) {
            return "unknown";
        }
        return this.compare(actual, comparison, requested) ? "true" : "false";
    }

    private discrete(name: string): DiscreteFeature | undefined {
        // Media Queries 5 §4.4: portrait when the height is greater than or equal to the width.
        if (name === "orientation") {
            return { values: ["portrait", "landscape"], current: this.page.height >= this.page.width ? "portrait" : "landscape" };
        }
        return DISCRETE_FEATURES[name];
    }

    private keywordOf(value: CssNode): string | undefined {
        // Media Queries 5 §5.3: an <mq-boolean> is the integer 0 or 1, and -0 is 0; CSS Values 4 §10.12: a calculation there is rounded to an
        // integer and clamped to the range [0,1].
        if (value.type === "Identifier") {
            return this.keyword(value.name);
        }
        if (this.isMath(value)) {
            const result: number | undefined = this.calculated(value, "number", true);
            return result === undefined ? undefined : (result >= 1 ? "1" : "0");
        }
        return value.type === "Number" && CssValueParser.INTEGER.test(value.value) ? String(Number(value.value)) : undefined;
    }

    private evaluateRange(left: CssNode, leftComparison: string, middle: CssNode, rightComparison: string | null, right: CssNode | null): TriState {
        // Media Queries 5 §2.4.3: the name of a range feature is on one side of a comparison, or in the middle of two.
        const name: string | undefined = this.rangeName(left, middle, right);
        const type: RangeType | undefined = name === undefined ? undefined : RANGE_FEATURES[name];
        if (name === undefined || type === undefined) {
            return "unknown";
        }
        const actual: number = this.featureValue(name);
        if (right === null) {
            const nameOnLeft: boolean = left.type === "Identifier";
            const requested: number | undefined = this.requestedValue(type, nameOnLeft ? middle : left);
            if (requested === undefined) {
                return "unknown";
            }
            return (nameOnLeft ? this.compare(actual, leftComparison, requested) : this.compare(requested, leftComparison, actual)) ? "true" : "false";
        }
        const low: number | undefined = this.requestedValue(type, left);
        const high: number | undefined = this.requestedValue(type, right);
        if (low === undefined || high === undefined || rightComparison === null) {
            return "unknown";
        }
        return this.compare(low, leftComparison, actual) && this.compare(actual, rightComparison, high) ? "true" : "false";
    }

    private rangeName(left: CssNode, middle: CssNode, right: CssNode | null): string | undefined {
        const candidate: CssNode = right === null ? (left.type === "Identifier" ? left : middle) : middle;
        return candidate.type === "Identifier" ? this.keyword(candidate.name) : undefined;
    }

    private featureValue(name: string): number {
        // Media Queries 5 §4.1, §4.2 and Appendix A: for paged media the width and height are those of the page, in CSS pixels.
        switch (name) {
            case "width":
            case "device-width":
                return this.page.width;
            case "height":
            case "device-height":
                return this.page.height;
            case "aspect-ratio":
            case "device-aspect-ratio":
                return this.page.width / this.page.height;
            case "resolution":
                // Media Queries 5 §5.1: output without physical resolution limits, such as vector output, matches infinite.
                return Infinity;
            case "color":
                return 8;
            case "horizontal-viewport-segments":
            case "vertical-viewport-segments":
                return 1;
            default:
                return 0;
        }
    }

    private requestedValue(type: RangeType, node: CssNode): number | undefined {
        // CSS Values 4 §10: a math function can be used wherever a value of its type is allowed.
        switch (type) {
            case "integer":
                if (this.isMath(node)) {
                    return this.calculated(node, "number", true);
                }
                return node.type === "Number" && CssValueParser.INTEGER.test(node.value) ? Number(node.value) : undefined;
            case "ratio":
                return this.ratio(node);
            case "resolution":
                if (this.isMath(node)) {
                    return this.calculated(node, "resolution", false);
                }
                if (node.type === "Identifier") {
                    return this.keyword(node.name) === "infinite" ? Infinity : undefined;
                }
                return node.type === "Dimension" && this.units.baseTypeOf(this.keyword(node.unit)) === "resolution"
                    ? this.units.toCanonical(Number(node.value), this.keyword(node.unit)) : undefined;
            default:
                return this.isMath(node) ? this.calculated(node, "length", false) : this.length(node);
        }
    }

    private isMath(node: CssNode): node is FunctionNode {
        return node.type === "Function" && this.calc.isMathFunction(this.keyword(node.name));
    }

    private calculated(node: FunctionNode, category: "length" | "resolution" | "number", integer: boolean): number | undefined {
        // CSS Values 4 §10.9: the calculation must have the type of the value; §10.9.1: NaN and signed zeros are censored into 0, and §10.12:
        // a <number> where only <integer> is accepted is rounded to the nearest integer, "in the direction of +∞" at a half (§5.2).
        const tree: CalcNode | undefined = this.calc.parse(node);
        const type: NumericType | undefined = tree === undefined ? undefined : this.types.typeOf(tree);
        if (tree === undefined || type === undefined || this.types.categoryOf(type) !== category) {
            return undefined;
        }
        const context: CalcContext = {
            toCanonical: (value: number, unit: string): number | undefined => this.lengthOf(value, unit) ?? this.units.toCanonical(value, unit),
            resolvePercentage: (): CalcLeaf | undefined => undefined,
            rawPercentages: false
        };
        const result: CalcNode = this.simplifier.simplify(tree, context);
        if (result.kind !== "leaf") {
            return undefined;
        }
        const value: number = Number.isNaN(result.value) || result.value === 0 ? 0 : result.value;
        return integer && Number.isFinite(value) ? Math.floor(value + 0.5) : value;
    }

    private ratio(node: CssNode): number | undefined {
        // CSS Values 4 §5.7: <number [0,∞]> [ / <number [0,∞]> ]?, the second defaulting to 1; ratios are compared by dividing "the first number
        // by the second", which for a degenerate ratio is infinite, or not a number for 0/0.
        const left: CssNode = node.type === "Ratio" ? node.left : node;
        const right: CssNode | null = node.type === "Ratio" ? node.right : null;
        const first: number | undefined = this.ratioPart(left);
        const second: number | undefined = right === null ? 1 : this.ratioPart(right);
        return first === undefined || second === undefined ? undefined : first / second;
    }

    private ratioPart(node: CssNode): number | undefined {
        // CSS Values 4 §10.12: a calculation is "clamped to the range allowed", here [0,∞]; a negative number written as such is invalid.
        if (this.isMath(node)) {
            const value: number | undefined = this.calculated(node, "number", false);
            return value === undefined ? undefined : Math.max(0, value);
        }
        const value: number | undefined = node.type === "Number" ? Number(node.value) : undefined;
        return value === undefined || value < 0 ? undefined : value;
    }

    private length(node: CssNode): number | undefined {
        if (node.type === "Number") {
            return Number(node.value) === 0 ? 0 : undefined;
        }
        return node.type === "Dimension" ? this.lengthOf(Number(node.value), this.keyword(node.unit)) : undefined;
    }

    private lengthOf(value: number, unit: string): number | undefined {
        // CSS Contain 3 §6: with no eligible container a container unit "use[s] the small viewport size", and a page has one.
        const viewport: RegExpExecArray | null = VIEWPORT_UNIT.exec(unit);
        if (viewport !== null) {
            return value * this.viewportSize(viewport[1]) / 100;
        }
        // Media Queries 5 §1.3: relative lengths use the initial values, and CSS Values 4 §6.1.1 takes them from the font's
        // metrics; ic is 1em since the default font has no U+6C34.
        const font: StandardFontData | undefined = STANDARD_FONTS.find((data: StandardFontData) => data.name === FontMatcher.DEFAULT_FAMILY);
        switch (unit) {
            case "cap":
            case "rcap":
                return value * (font?.capHeight ?? font?.ascender ?? 1000) / 1000 * INITIAL_FONT_SIZE_PX;
            case "lh":
            case "rlh":
                return value * ((font?.ascender ?? 1000) - (font?.descender ?? 0)) / 1000 * INITIAL_FONT_SIZE_PX;
            case "em":
            case "rem":
            case "ic":
            case "ric":
                return value * INITIAL_FONT_SIZE_PX;
            case "ex":
            case "rex":
                return value * (font?.xHeight ?? 500) / 1000 * INITIAL_FONT_SIZE_PX;
            case "ch":
            case "rch":
                return value * this.zeroAdvance(font) / 1000 * INITIAL_FONT_SIZE_PX;
            default:
                return this.units.baseTypeOf(unit) === "length" ? this.units.toCanonical(value, unit) : undefined;
        }
    }

    private zeroAdvance(font: StandardFontData | undefined): number {
        const zero: number = font === undefined ? -1 : font.codes.findIndex((codes: ReadonlyArray<number>) => codes.includes(DIGIT_ZERO));
        return font === undefined || zero < 0 ? 500 : font.widths[zero];
    }

    private viewportSize(axis: string): number {
        switch (axis) {
            case "w":
            case "i":
                return this.page.width;
            case "h":
            case "b":
                return this.page.height;
            case "min":
                return Math.min(this.page.width, this.page.height);
            default:
                return Math.max(this.page.width, this.page.height);
        }
    }

    private compare(a: number, comparison: string, b: number): boolean {
        // Media Queries 5 §2.4.3: the comparison "returns true if the relationship is true", at the precision of CSS Values 4 §5, which is that
        // of the PDF writer: both values become whole counts of its smallest step. No relationship is true for the NaN of a 0/0 ratio.
        const scale: number = 10 ** PdfSyntax.DECIMALS;
        const first: number = Math.round(a * scale);
        const second: number = Math.round(b * scale);
        switch (comparison) {
            case "<":
                return first < second;
            case "<=":
                return first <= second;
            case ">":
                return first > second;
            case ">=":
                return first >= second;
            default:
                return first === second;
        }
    }

    private baseName(name: string): string {
        const lower: string = this.keyword(name);
        return lower.startsWith("min-") || lower.startsWith("max-") ? lower.substring(4) : lower;
    }

    private keyword(raw: string): string {
        // CSS Syntax 3 §4.3.7: an escape is the code point it names; Media Queries 5 matches names and keywords ASCII case-insensitively.
        return this.asciiCase.foldLower(this.escaping.unescape(raw));
    }

    private and(results: ReadonlyArray<TriState>): TriState {
        if (results.includes("false")) {
            return "false";
        }
        return results.includes("unknown") ? "unknown" : "true";
    }

    private or(results: ReadonlyArray<TriState>): TriState {
        if (results.includes("true")) {
            return "true";
        }
        return results.includes("unknown") ? "unknown" : "false";
    }

    private not(result: TriState): TriState {
        return result === "unknown" ? "unknown" : (result === "true" ? "false" : "true");
    }
}
