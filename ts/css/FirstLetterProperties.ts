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

const EXACT: ReadonlySet<string> = new Set<string>([
    "color", "opacity", "box-shadow", "float", "clear", "line-height", "vertical-align", "baseline-shift", "alignment-baseline", "dominant-baseline",
    "baseline-source", "inline-sizing", "initial-letter", "initial-letter-align", "initial-letter-wrap", "letter-spacing", "word-spacing", "text-transform",
    "text-shadow", "text-spacing-trim", "text-autospace", "line-break", "word-break", "overflow-wrap", "word-wrap", "hyphens", "text-justify"
]);

const PREFIXES: ReadonlyArray<string> = [
    "font", "background", "text-decoration", "text-emphasis", "text-underline", "margin", "padding", "border", "corner"
];

export class FirstLetterProperties {

    applies(property: string): boolean {
        // CSS Pseudo-Elements 4 §2.2.4: the properties that apply to ::first-letter; custom properties apply to every element.
        if (property.startsWith("--") || EXACT.has(property)) {
            return true;
        }
        return PREFIXES.some((prefix: string) => property === prefix || property.startsWith(prefix + "-"));
    }
}
