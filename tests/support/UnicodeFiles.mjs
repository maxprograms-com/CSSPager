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

import { readFileSync } from "node:fs";

export class UnicodeFiles {
    // The files of the Unicode Character Database that are kept in tests/assets/unicode.
    static rows(name) {
        return readFileSync(new URL("../assets/unicode/" + name, import.meta.url), "utf8").split("\n").map((line) => line.split("#")[0].trim())
            .filter((line) => line !== "").map((line) => line.split(";").map((field) => field.trim()));
    }

    static numbers(field, base = 10) {
        return field === "" ? [] : field.split(" ").map((value) => parseInt(value, base));
    }

    static brackets() {
        return UnicodeFiles.rows("BidiBrackets.txt").filter((row) => row[2] === "o").map((row) => [parseInt(row[0], 16), parseInt(row[1], 16)]);
    }

    static mirrors() {
        return UnicodeFiles.rows("BidiMirroring.txt").map((row) => [parseInt(row[0], 16), parseInt(row[1], 16)]);
    }

    static bidiClasses() {
        // The first and the last character of each range, with their class.
        return UnicodeFiles.rows("DerivedBidiClass.txt").flatMap(([range, type]) =>
            [...new Set(range.split(".."))].map((code) => [parseInt(code, 16), type]));
    }

    static bidiTests() {
        return UnicodeFiles.rows("BidiCharacterTest.txt").map(([codes, direction, , levels, order]) => ({
            codes: UnicodeFiles.numbers(codes, 16), direction: ["ltr", "rtl", "auto"][Number(direction)], levels: levels.split(" "),
            order: UnicodeFiles.numbers(order)
        }));
    }

    static verticalOrientations() {
        // The comment of each line starts with the general category of the range.
        const line = /^([0-9A-F]+)(?:\.\.([0-9A-F]+))?\s*;\s*(\w+)\s*#\s*(\S+)/;
        return readFileSync(new URL("../assets/unicode/VerticalOrientation.txt", import.meta.url), "utf8").split("\n").map((text) => line.exec(text))
            .filter((match) => match !== null).map(([, first, last, value, category]) => ({
                first: parseInt(first, 16), last: parseInt(last ?? first, 16), value, category
            }));
    }

    static emojiSequenceBases() {
        // Each base has two sequences in the file, one for each presentation.
        return [...new Set(UnicodeFiles.rows("emoji-variation-sequences.txt").map((row) => parseInt(row[0], 16)))];
    }

    static emojiPresentation() {
        const ranges = UnicodeFiles.rows("emoji-data.txt").filter((row) => row[1] === "Emoji_Presentation")
            .map(([range]) => range.split("..").map((code) => parseInt(code, 16)));
        return (code) => ranges.some(([first, last = first]) => code >= first && code <= last);
    }

    static inXml(code) {
        // Characters that XML 1.0 allows, without those that end a line or a paragraph.
        return code === 9 || (code >= 0x20 && ![0x85, 0x2028, 0x2029, 0xfffe, 0xffff].includes(code) && (code < 0xd800 || code > 0xdfff));
    }
}
