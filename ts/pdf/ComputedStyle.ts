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

import type { CssValue } from "../css/values/CssValue.js";
import type { CustomValue } from "./ValueSubstitution.js";

export interface ComputedStyle {
    values: Readonly<Record<string, CssValue>>;
    inherited: Readonly<Record<string, CssValue>>;
    custom: Readonly<Record<string, CustomValue>>;
    anchorOwner?: number;
    zoom?: number;
    positionOptions?: ReadonlyArray<PositionOption>;
    whole?: ComputedStyle;
    origin?: ComputedStyle;
}

export interface PositionOption {
    style: ComputedStyle;
    tactics: ReadonlyArray<string>;
    area?: CssValue;
    name?: string;
}

export interface AppliedFallback {
    name?: string;
    tactics: ReadonlyArray<string>;
    area?: CssValue;
    containing: number;
    own: number;
}
