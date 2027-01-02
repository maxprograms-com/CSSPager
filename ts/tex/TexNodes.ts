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

export interface TexToken {
    category: number;
    text: string;
    noexpand?: boolean;
}

export interface TexGlue {
    width: number;
    stretch: number;
    stretchOrder: number;
    shrink: number;
    shrinkOrder: number;
}

export type TexValue = number | TexGlue | ReadonlyArray<TexToken> | string;

export type TexRegisterKind = "int" | "dimen" | "glue" | "mu" | "toks";

export interface TexMacro {
    type: "macro";
    delimiters: ReadonlyArray<ReadonlyArray<TexToken>>;
    brace: boolean;
    body: ReadonlyArray<TexToken>;
    long: boolean;
    outer: boolean;
    protected: boolean;
    optional?: ReadonlyArray<TexToken>;
}

export interface TexPrimitive {
    type: "primitive";
    name: string;
    code: number;
}

export interface TexCharacterMeaning {
    type: "character";
    category: number;
    text: string;
}

export interface TexCodeMeaning {
    type: "chardef" | "mathchardef";
    value: number;
}

export interface TexRegisterMeaning {
    type: "register";
    kind: TexRegisterKind;
    key: string;
}

export interface TexSymbolMeaning {
    type: "symbol";
    codepoint: number;
    texClass: number;
    family: number;
}

export type TexMeaning = TexMacro | TexPrimitive | TexCharacterMeaning | TexCodeMeaning | TexRegisterMeaning | TexSymbolMeaning;

export type TexClass = "ord" | "op" | "bin" | "rel" | "open" | "close" | "punct" | "inner";

export type TexList = Array<TexNode>;

export type TexNode = TexAtom | TexSpace | TexStyleNode | TexChoice | TexColorNode | TexNonscript | TexRule | TexMiddle | TexHalfKern;

export interface TexAtom {
    kind: "atom";
    texClass: TexClass;
    nucleus: TexNucleus;
    superscript?: TexList;
    subscript?: TexList;
    limits?: number;
    version?: string;
}

export interface TexSpace {
    kind: "space";
    width: number;
    unit: "rem" | "em";
    fill: boolean;
}

export interface TexStyleNode {
    kind: "style";
    style: number;
}

export interface TexChoice {
    kind: "choice";
    lists: readonly [TexList, TexList, TexList, TexList];
}

export interface TexColorNode {
    kind: "color";
    color?: string;
}

export interface TexNonscript {
    kind: "nonscript";
}

export interface TexRule {
    kind: "rule";
    width: number;
    height: number;
    depth: number;
    visible: boolean;
}

export interface TexMiddle {
    kind: "middle";
    delimiter?: string;
}

export interface TexHalfKern {
    kind: "halfkern";
    wider: TexList;
    narrower: TexList;
}

export type TexNucleus = TexCharacter | TexSublist | TexFraction | TexRadical | TexAccent | TexStack | TexFenced | TexDelimiter | TexTable | TexText
    | TexEnclosure | TexPadded | TexOverlay | TexGraphic | TexImageReference | TexError | TexMultiscripts | TexStyled | TexStrut | TexDepthOf | TexDeeper;

export interface TexCharacter {
    kind: "char";
    text: string;
    family: number;
    letter: boolean;
    bold: boolean;
    styled: boolean;
}

export interface TexSublist {
    kind: "list";
    list: TexList;
}

export interface TexFraction {
    kind: "fraction";
    numerator: TexList;
    denominator: TexList;
    thickness?: number;
    left?: string;
    right?: string;
}

export interface TexRadical {
    kind: "radical";
    body: TexList;
    index?: TexList;
    up?: number;
    left?: number;
    version?: string;
}

export interface TexAccent {
    kind: "accent";
    body: TexList;
    mark: string;
    stretchy: boolean;
    under: boolean;
    version?: string;
}

export interface TexStack {
    kind: "stack";
    base: TexList;
    over?: TexList;
    under?: TexList;
    align?: string;
    accent?: boolean;
}

export interface TexFenced {
    kind: "fenced";
    left?: string;
    right?: string;
    body: TexList;
}

export interface TexDelimiter {
    kind: "delimiter";
    text?: string;
    size: number;
    inline: boolean;
    fill?: boolean;
}

export interface TexCell {
    list?: TexList;
    text?: TexHList;
    span: number;
    align: string;
    paddingStart: number;
    paddingEnd: number;
    width?: number;
    style: number;
    version?: string;
    fonts?: number;
    borderStart?: string;
    borderEnd?: string;
    borderTop?: string;
    borderBottom?: string;
    dots?: number;
}

export interface TexRow {
    cells: Array<TexCell>;
    depth: number;
    gap: number;
    tag?: TexHList;
    intertext?: TexHList;
    skip?: number;
    glue?: TexGlue;
}

export interface TexVBox {
    items: TexHList;
    size: number;
    baselineskip: number;
    lineskip: number;
    lineskiplimit: number;
    height?: number;
}

export interface TexTable {
    kind: "table";
    rows: Array<TexRow>;
    columns: number;
    layout: string;
    display: boolean;
    vertical: string;
    strut?: boolean;
    pairs: number;
    width?: number;
    leqno?: boolean;
    vbox?: TexVBox;
}

export interface TexText {
    kind: "text";
    items: TexHList;
}

export interface TexEnclosure {
    kind: "enclose";
    notation: string;
    body: TexList;
    color?: string;
}

export interface TexPadded {
    kind: "padded";
    body?: TexList;
    text?: TexHList;
    width?: number;
    height?: number;
    depth?: number;
    voffset?: number;
    shift?: number;
    phantom: boolean;
    cramped?: boolean;
    measured?: TexMeasuredBox;
}

export interface TexMeasuredBox {
    raise: readonly [number, number, number];
    height?: readonly [number, number, number];
    depth?: readonly [number, number, number];
}

export interface TexOverlay {
    kind: "overlay";
    body: TexList;
    reference: TexList;
    align: string;
}

export interface TexGraphic {
    kind: "graphic";
    index: number;
}

export interface TexImageReference {
    kind: "image";
    source: string;
    width?: number;
    height?: number;
}

export interface TexError {
    kind: "error";
    text: string;
}

export interface TexMultiscripts {
    kind: "multiscripts";
    base: TexList;
    post: ReadonlyArray<readonly [TexList | undefined, TexList | undefined]>;
    pre: ReadonlyArray<readonly [TexList | undefined, TexList | undefined]>;
}

export interface TexStyled {
    kind: "styled";
    style: string;
    body?: TexList;
    text?: TexHList;
}

export interface TexStrut {
    kind: "strut";
    up: number;
    down: number;
}

export interface TexDeeper {
    kind: "deeper";
    first: TexList;
    second: TexList;
    deeper: TexList;
    otherwise: TexList;
}

export interface TexDepthOf {
    kind: "depthof";
    body: TexList;
    reference: TexList;
}

export type TexHList = Array<TexHItem>;

export type TexHItem = TexChars | TexHSpace | TexHMath | TexHBreak | TexHBox | TexHState;

export interface TexChars {
    kind: "chars";
    text: string;
    variant?: string;
    caps: boolean;
    size: number;
    color?: string;
}

export interface TexHSpace {
    kind: "hspace";
    width: number;
    unit: "rem" | "em";
    fill: boolean;
    breakable: boolean;
    glue: boolean;
    size: number;
}

export interface TexHMath {
    kind: "math";
    formula: TexFormula;
    size: number;
    color?: string;
}

export interface TexHBreak {
    kind: "newline" | "par";
    glue?: TexGlue;
}

export interface TexHBox {
    kind: "box";
    nucleus: TexNucleus;
    size: number;
    color?: string;
}

export interface TexHState {
    kind: "indent";
    width: number;
}

export interface TexFormula {
    list: TexList;
    display: boolean;
    spacing: readonly [number, number, number];
    nulldelimiter: number;
    tag?: TexHList;
    leqno: boolean;
    version: string;
    fonts: number;
}

export interface TexGraphicBox {
    content: TexHList;
    operation: string;
    angle: number;
    origin: string;
    x?: number;
    y?: number;
    horizontal: number;
    vertical: number;
    width?: number;
    height?: number;
    totalHeight: boolean;
}

export interface TexDocument {
    items: TexHList;
    classLoaded: boolean;
    baseSize: number;
    leqno: boolean;
    graphics: ReadonlyArray<TexGraphicBox>;
    mathFonts: ReadonlyArray<TexMathFont>;
}

export interface TexFontAlphabet {
    style: string;
    alphabets: ReadonlyArray<string>;
    remap: string;
}

export interface TexFontRange {
    slots: ReadonlyArray<readonly [number, number]>;
    classes: ReadonlyArray<string>;
    alphabets: ReadonlyArray<TexFontAlphabet>;
}

export interface TexMathFont {
    name: string;
    script: string;
    scriptScript: string;
    version: string;
    size: number;
    range?: TexFontRange;
}
