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

import type { ElementBox, InlineSequence, RubyColumn, TextRun } from "../pdf/BoxTree.js";
import type { MotionFrame } from "../svg/MotionPath.js";
import type { UsedSizes } from "./BoxSizes.js";

export type Sides = readonly [number, number, number, number];

// Center and start along the gap, extent, gap index, gap count, columns with content, then the kind (0 cap at an edge, 1 cap at a junction,
// 2 junction) and the crossing gap width of the start endpoint and of the end endpoint.
export type GapRule = readonly [number, number, number, number, number, number, number, number, number, number];

export type Margins = readonly [number, number];

export type ObjectArea = readonly [number, number, number, number];

export type EdgeSource = readonly [ElementBox, number];

export interface CollapsedBorders {
    blockStart?: EdgeSource;
    inlineEnd?: EdgeSource;
    blockEnd?: EdgeSource;
    inlineStart?: EdgeSource;
    lastBlock?: boolean;
    lastInline?: boolean;
}

export interface BreakToken {
    box: ElementBox;
    consumed: number;
    child: number;
    sequence: number;
    line?: number;
    inner?: BreakToken;
    parallel?: Array<BreakToken>;
    items?: Array<BreakToken | undefined>;
    spent?: number;
    lane?: number;
    area?: readonly [number, number, number, number];
    pushed?: boolean;
    forced?: string;
    appeal?: number;
    floats?: Array<readonly [ElementBox, number]>;
    lead?: number;
    ended?: boolean;
    positioned?: Array<PositionedCarry>;
    lines?: number;
    discards?: ElementBox;
    spanner?: boolean;
    continues?: boolean;
    flowed?: number;
}

export interface PositionedCarry {
    box: ElementBox;
    token?: BreakToken;
    whole?: BoxFragment;
    offset: number;
    inline: number;
    inlineSize: number;
    extent: number;
    sizes: UsedSizes;
    size: number;
    margin?: Sides;
    hidden?: boolean;
    anchoredTo?: AnchorLink;
}

export interface WholeBox {
    area: ObjectArea;
    margin: Sides;
    border: Sides;
    padding: Sides;
    cross: number;
    joinedInline: boolean;
    bounds?: readonly [number, number, number, number] | undefined;
}

export interface AnchorLink {
    anchor: ElementBox;
    container: ElementBox;
}

export interface BoxFragment {
    kind: "box";
    box: ElementBox;
    inline: number;
    block: number;
    inlineSize: number;
    blockSize: number;
    staticBlock?: number;
    margin?: Sides;
    border?: Sides;
    collapsed?: CollapsedBorders;
    padding?: Sides;
    marginBefore?: Margins;
    marginAfter?: Margins;
    collapsesThrough?: boolean;
    marginAbove?: Margins;
    firstBaseline?: number;
    baseline?: number;
    object?: ObjectArea;
    natural?: readonly [number, number];
    resumed?: boolean;
    hidden?: boolean;
    anchoredTo?: AnchorLink;
    token?: BreakToken;
    whole?: WholeBox;
    joined?: WholeBox;
    glued?: readonly [number, number];
    children?: Array<BoxFragment | LineFragment>;
    reading?: ReadonlyArray<number>;
    rules?: Array<GapRule>;
    rowRules?: Array<GapRule>;
    cells?: Array<ObjectArea>;
    unrendered?: boolean;
    textClip?: LineFragment;
    motion?: MotionFrame;
    ellipsis?: boolean;
    annotation?: readonly [number, number];
}

export interface TextPiece {
    kind: "text";
    run: TextRun;
    from: number;
    to: number;
    inline: number;
    inlineSize: number;
    baseline: number;
    hyphenated?: boolean;
    advances?: Float64Array;
    extras?: Float64Array;
    shifts?: Float64Array;
    lifts?: Float64Array;
    leader?: boolean;
}

export interface PlainLine {
    line: LineFragment;
    next: number;
}

export interface LineFragment {
    kind: "line";
    sequence: InlineSequence;
    start: number;
    end: number;
    inline?: number;
    block: number;
    blockSize: number;
    baseline: number;
    pieces: Array<TextPiece | BoxFragment>;
    plain?: PlainLine;
    ruby?: Array<RubyColumn>;
    initial?: ObjectArea;
    content?: readonly [number, number];
    span?: readonly [number, number];
    fade?: readonly [number, number, number];
}
