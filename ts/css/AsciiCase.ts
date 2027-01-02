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

const ASCII_UPPERCASE: RegExp = /[A-Z]/g;

export class AsciiCase {

    foldLower(value: string): string {
        return value.replace(ASCII_UPPERCASE, (letter) => letter.toLowerCase());
    }
}
