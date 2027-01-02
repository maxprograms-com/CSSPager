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

import { CASE_FOLDING } from "./generated/CaseFolding.js";

export class CaseFolder {

    private readonly foldings: Map<number, string> = new Map<number, string>();

    constructor() {
        for (const entry of CASE_FOLDING) {
            this.foldings.set(entry[0], String.fromCodePoint(...entry[1]));
        }
    }

    fold(text: string): string {
        // Unicode §3.13 Default Caseless Matching, without normalization or language tailoring (CSS Fonts 4 §5.1).
        let folded: string = "";
        for (const character of text) {
            folded += this.foldings.get(character.codePointAt(0) as number) ?? character;
        }
        return folded;
    }
}
