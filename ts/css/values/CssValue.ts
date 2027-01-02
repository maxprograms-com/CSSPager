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

export type BaseType = "length" | "angle" | "time" | "frequency" | "resolution" | "flex" | "percent";

export interface IdentValue {
    kind: "ident";
    name: string;
    lower: string;
}

interface NumberValue {
    kind: "number";
    value: number;
    integer: boolean;
}

interface DimensionValue {
    kind: "dimension";
    value: number;
    unit: string;
}

interface LengthValue {
    kind: "length";
    px: number;
}

interface PercentageValue {
    kind: "percentage";
    value: number;
}

interface HashValue {
    kind: "hash";
    value: string;
}

interface StringValue {
    kind: "string";
    value: string;
}

interface UrlValue {
    kind: "url";
    href: string;
}

interface UnicodeRangeValue {
    kind: "unicode-range";
    start: number;
    end: number;
}

export type ColorSpace =
    | "srgb" | "srgb-linear" | "display-p3" | "display-p3-linear" | "a98-rgb" | "prophoto-rgb" | "rec2020"
    | "xyz-d50" | "xyz-d65" | "lab" | "lch" | "oklab" | "oklch" | "hsl" | "hwb"
    | "rec2100-pq" | "rec2100-hlg" | "rec2100-linear" | "ictcp" | "jzazbz" | "jzczhz";

export interface ColorValue {
    kind: "color";
    space: ColorSpace;
    components: readonly [number | null, number | null, number | null];
    alpha: number | null;
    legacy: boolean;
}

export interface DeviceCmykValue {
    kind: "device-cmyk";
    components: readonly [number | null, number | null, number | null, number | null];
    alpha: number | null;
}

export interface ProfileColorValue {
    kind: "profile-color";
    profile: string;
    components: ReadonlyArray<number | null>;
    alpha: number | null;
}

export interface FunctionValue {
    kind: "function";
    name: string;
    args: ReadonlyArray<CssValue>;
}

interface BlockValue {
    kind: "block";
    bracket: "[" | "(";
    content?: CssValue;
}

interface ListValue {
    kind: "list";
    separator: "space" | "comma";
    items: ReadonlyArray<CssValue>;
}

interface SlashValue {
    kind: "slash";
}

export interface CalcLeaf {
    kind: "leaf";
    value: number;
    unit: string;
}

export type CalcOperator =
    | "sum" | "product" | "negate" | "invert"
    | "min" | "max" | "clamp" | "mod" | "rem"
    | "sin" | "cos" | "tan" | "asin" | "acos" | "atan" | "atan2"
    | "pow" | "sqrt" | "hypot" | "log" | "exp"
    | "abs" | "sign";

export interface CalcOperation {
    kind: "operation";
    operator: CalcOperator;
    children: ReadonlyArray<CalcNode>;
}

export type RoundingStrategy = "nearest" | "up" | "down" | "to-zero";

interface CalcRounding {
    kind: "round";
    strategy: RoundingStrategy;
    children: ReadonlyArray<CalcNode>;
}

interface CalcChannel {
    kind: "channel";
    name: string;
}

export interface CalcAnchor {
    kind: "anchor";
    name: string;
    anchor?: string;
    keyword?: string;
    percent?: number;
    fallback?: CalcNode;
    owner?: number;
}

export type CalcNode = CalcLeaf | CalcOperation | CalcRounding | CalcChannel | CalcAnchor;

interface CalcValue {
    kind: "calc";
    root: CalcNode;
}

export type CssValue =
    | IdentValue
    | NumberValue
    | DimensionValue
    | LengthValue
    | PercentageValue
    | HashValue
    | StringValue
    | UrlValue
    | UnicodeRangeValue
    | ColorValue
    | DeviceCmykValue
    | ProfileColorValue
    | FunctionValue
    | BlockValue
    | ListValue
    | SlashValue
    | CalcValue;
