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

import type { MarginBoxName } from "../css/Stylesheet.js";
import type { ComputedStyle } from "./ComputedStyle.js";

export interface PageGroup {
    name: string;
    position: number;
}

export interface PageContext {
    name?: string;
    first: boolean;
    side: "left" | "right";
    blank: boolean;
    position: number;
    groups: ReadonlyArray<PageGroup>;
}

export interface Size {
    width: number;
    height: number;
}

export interface Rectangle {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface Edges {
    top: number;
    right: number;
    bottom: number;
    left: number;
}

export interface MarginAreas {
    topLeftCorner: Rectangle;
    top: Rectangle;
    topRightCorner: Rectangle;
    right: Rectangle;
    bottomRightCorner: Rectangle;
    bottom: Rectangle;
    bottomLeftCorner: Rectangle;
    left: Rectangle;
}

export interface PageMarginBox {
    name: MarginBoxName;
    style: ComputedStyle;
}

export interface PageCanvas {
    context: PageContext;
    style: ComputedStyle;
    sheet: Size;
    physical: Size;
    marksBand: number;
    offset: number;
    trimBox: Rectangle;
    bleedBox: Rectangle;
    paintArea: Rectangle;
    margins: Edges;
    borders: Edges;
    padding: Edges;
    borderBox: Rectangle;
    pageArea: Rectangle;
    bleed: number;
    cropMarks: boolean;
    crossMarks: boolean;
    orientation: "upright" | "rotate-left" | "rotate-right";
    marginAreas: MarginAreas;
    marginBoxes: ReadonlyArray<PageMarginBox>;
}
