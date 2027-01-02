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

import { LanguageUtils } from "typesbcp47";
import { QUOTE_MARKS } from "./generated/QuoteMarks.js";

export type QuotePair = readonly [string, string];

const ROOT_LOCALE: string = "und";

export class QuoteSystems {

    private readonly marks: Map<string, ReadonlyArray<QuotePair>> = new Map<string, ReadonlyArray<QuotePair>>();
    private readonly resolved: Map<string, ReadonlyArray<QuotePair>> = new Map<string, ReadonlyArray<QuotePair>>();

    constructor() {
        for (const [locale, start, end, alternateStart, alternateEnd] of QUOTE_MARKS) {
            this.marks.set(locale, [[start, end], [alternateStart, alternateEnd]]);
        }
    }

    forLanguage(language: string): ReadonlyArray<QuotePair> {
        // CSS Content 3 §2.4.1: auto takes the marks of the content language, from CLDR, for the languages of the TypesBCP47 list.
        let marks: ReadonlyArray<QuotePair> | undefined = this.resolved.get(language);
        if (marks === undefined) {
            const code: string | undefined = language.length === 0 ? undefined : LanguageUtils.normalizeCode(language);
            marks = code === undefined ? undefined : this.marks.get(code);
            if (marks === undefined) {
                marks = this.marks.get(ROOT_LOCALE);
                if (marks === undefined) {
                    throw new Error("The quotation marks data has no root locale");
                }
            }
            this.resolved.set(language, marks);
        }
        return marks;
    }
}
