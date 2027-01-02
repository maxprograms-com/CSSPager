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

export const SPACE_DISCARDING_RANGES: ReadonlyArray<readonly [number, number]> = [
    [0x2E80, 0x2FDF],
    [0x2FF0, 0x30FF],
    [0x3190, 0x319F],
    [0x31C0, 0x31FF],
    [0x3300, 0x4DBF],
    [0x4E00, 0xA4CF],
    [0xF900, 0xFAFF],
    [0xFE10, 0xFE1F],
    [0xFE30, 0xFE6F],
    [0xFF00, 0xFFEF],
    [0x1AFF0, 0x1B16F],
    [0x20000, 0x2A6DF],
    [0x2A700, 0x2EE5F],
    [0x2F800, 0x2FA1F],
    [0x30000, 0x3347F]
];
