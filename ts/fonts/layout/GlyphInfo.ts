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

export const ATTACH_MARK: number = 1;
export const ATTACH_CURSIVE: number = 2;

export interface GlyphInfo {
    glyph: number;
    cluster: number;
    codepoint: number;
    mask: number;
    xAdvance: number;
    xOffset: number;
    yOffset: number;
    glyphClass: number;
    ligatureId: number;
    ligatureComponent: number;
    ligatureComponents: number;
    attachment: number;
    attachmentKind: number;
    ignorable: boolean;
    joiner: boolean;
    nonJoiner: boolean;
    category: number;
    substituted: boolean;
}
