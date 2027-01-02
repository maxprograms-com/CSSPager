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

import type { TexToken } from "./TexNodes.js";

const NEW_LINE: number = 0;
const MID_LINE: number = 1;
const SKIP_BLANKS: number = 2;
const LINE_BREAKS: RegExp = /\r\n|\r|\n/;
const SPACE: number = 0x20;

export class TexTokenizer {

    static readonly ESCAPE: number = 0;
    static readonly LEFT_BRACE: number = 1;
    static readonly RIGHT_BRACE: number = 2;
    static readonly MATH_SHIFT: number = 3;
    static readonly TAB_MARK: number = 4;
    static readonly CAR_RET: number = 5;
    static readonly PARAMETER: number = 6;
    static readonly SUPERSCRIPT: number = 7;
    static readonly SUBSCRIPT: number = 8;
    static readonly IGNORED: number = 9;
    static readonly SPACER: number = 10;
    static readonly LETTER: number = 11;
    static readonly OTHER: number = 12;
    static readonly ACTIVE: number = 13;
    static readonly COMMENT: number = 14;
    static readonly INVALID: number = 15;
    static readonly CONTROL: number = 16;
    static readonly OUT_PARAMETER: number = 17;
    static readonly END_MARK: number = 18;

    private readonly lines: Array<string>;
    private line: number = -1;
    private buffer: Array<number> = [];
    private location: number = 0;
    private limit: number = -1;
    private state: number = NEW_LINE;
    private ending: boolean = false;
    private readonly categoryOf: (code: number) => number;
    private readonly endLine: () => number;
    private readonly invalid: () => void;

    constructor(source: string, categoryOf: (code: number) => number, endLine: () => number, invalid: () => void) {
        // tex.web §362: TeX reads its input line by line; each line loses its trailing spaces and gets \endlinechar.
        this.lines = source.split(LINE_BREAKS);
        // tex.web §31, input_ln: a line break ends the line before it, so the text after the last one is a line only if it is not empty.
        if (this.lines[this.lines.length - 1] === "") {
            this.lines.pop();
        }
        this.categoryOf = categoryOf;
        this.endLine = endLine;
        this.invalid = invalid;
    }

    get lineNumber(): number {
        return this.line + 1;
    }

    endInput(): void {
        // tex.web §1131: \endinput ends the file at the end of the current line.
        this.ending = true;
    }

    next(): TexToken | undefined {
        for (;;) {
            if (this.location > this.limit) {
                if (!this.nextLine()) {
                    return undefined;
                }
                continue;
            }
            let code: number = this.buffer[this.location++];
            let category: number = this.categoryOf(code);
            for (;;) {
                if (category === TexTokenizer.SUPERSCRIPT) {
                    const reduced: number | undefined = this.reduce(code, this.location);
                    if (reduced !== undefined) {
                        code = reduced;
                        category = this.categoryOf(code);
                        continue;
                    }
                }
                break;
            }
            switch (category) {
                case TexTokenizer.ESCAPE:
                    return this.controlSequence();
                case TexTokenizer.ACTIVE:
                    this.state = MID_LINE;
                    return { category, text: String.fromCodePoint(code) };
                case TexTokenizer.INVALID:
                    // tex.web §346: "Text line contains an invalid character", and the character is dropped.
                    this.invalid();
                    continue;
                case TexTokenizer.IGNORED:
                    continue;
                case TexTokenizer.SPACER:
                    if (this.state === MID_LINE) {
                        this.state = SKIP_BLANKS;
                        return { category, text: " " };
                    }
                    continue;
                case TexTokenizer.CAR_RET:
                    this.location = this.limit + 1;
                    if (this.state === NEW_LINE) {
                        return { category: TexTokenizer.CONTROL, text: "par" };
                    }
                    if (this.state === MID_LINE) {
                        return { category: TexTokenizer.SPACER, text: " " };
                    }
                    continue;
                case TexTokenizer.COMMENT:
                    this.location = this.limit + 1;
                    continue;
                default:
                    this.state = MID_LINE;
                    return { category, text: String.fromCodePoint(code) };
            }
        }
    }

    private nextLine(): boolean {
        // tex.web §360 and §362: an ended file gives no more lines; trailing spaces are removed and \endlinechar appended
        // when it is a valid character.
        if (this.ending || this.line + 1 >= this.lines.length) {
            return false;
        }
        this.line++;
        const text: string = this.lines[this.line];
        let end: number = text.length;
        while (end > 0 && text.charCodeAt(end - 1) === SPACE) {
            end--;
        }
        this.buffer = [];
        for (const character of text.substring(0, end)) {
            this.buffer.push(character.codePointAt(0) as number);
        }
        const ending: number = this.endLine();
        if (ending >= 0 && ending <= 0x10FFFF) {
            this.buffer.push(ending);
        }
        this.limit = this.buffer.length - 1;
        this.location = 0;
        this.state = NEW_LINE;
        return true;
    }

    private reduce(code: number, at: number): number | undefined {
        // tex.web §352 and §355: ^^ followed by two lowercase hexadecimal digits is that character, and ^^ followed by a
        // character below 128 is that character plus or minus 64; XeTeX adds ^^^^ and ^^^^^^ with four and six digits.
        if (at > this.limit || this.buffer[at] !== code) {
            return undefined;
        }
        for (const count of [6, 4]) {
            if (this.carets(at, count) && this.hexDigits(at + count - 1, count)) {
                const value: number = this.hexValue(at + count - 1, count);
                if (value <= 0x10FFFF) {
                    this.location = at + 2 * count - 1;
                    return value;
                }
            }
        }
        if (at + 1 > this.limit) {
            return undefined;
        }
        const following: number = this.buffer[at + 1];
        if (following >= 128) {
            return undefined;
        }
        if (this.hexDigits(at + 1, 2)) {
            this.location = at + 3;
            return this.hexValue(at + 1, 2);
        }
        this.location = at + 2;
        return following < 64 ? following + 64 : following - 64;
    }

    private carets(at: number, count: number): boolean {
        for (let index: number = 0; index < count - 1; index++) {
            if (at + index > this.limit || this.buffer[at + index] !== this.buffer[at - 1]) {
                return false;
            }
        }
        return true;
    }

    private hexDigits(at: number, count: number): boolean {
        if (at + count - 1 > this.limit) {
            return false;
        }
        for (let index: number = 0; index < count; index++) {
            const code: number = this.buffer[at + index];
            if (!((code >= 0x30 && code <= 0x39) || (code >= 0x61 && code <= 0x66))) {
                return false;
            }
        }
        return true;
    }

    private hexValue(at: number, count: number): number {
        let value: number = 0;
        for (let index: number = 0; index < count; index++) {
            const code: number = this.buffer[at + index];
            value = value * 16 + (code <= 0x39 ? code - 0x30 : code - 0x57);
        }
        return value;
    }

    private controlSequence(): TexToken {
        // tex.web §354 to §356: a letter starts a control word that takes all the letters after it, ^^ sequences included;
        // any other character is a control symbol; a lone escape at the end of a line is the empty control sequence.
        if (this.location > this.limit) {
            this.state = SKIP_BLANKS;
            return { category: TexTokenizer.CONTROL, text: "" };
        }
        for (;;) {
            const start: number = this.location;
            let code: number = this.buffer[start];
            let category: number = this.categoryOf(code);
            let next: number = start + 1;
            if (category === TexTokenizer.SUPERSCRIPT) {
                const saved: number = this.location;
                const reduced: number | undefined = this.reduce(code, start + 1);
                if (reduced !== undefined) {
                    this.replace(start, this.location, reduced);
                    this.location = saved;
                    continue;
                }
                this.location = saved;
            }
            if (category !== TexTokenizer.LETTER) {
                this.location = next;
                this.state = category === TexTokenizer.SPACER ? SKIP_BLANKS : MID_LINE;
                return { category: TexTokenizer.CONTROL, text: String.fromCodePoint(code) };
            }
            let name: string = String.fromCodePoint(code);
            let reducedInside: boolean = false;
            while (next <= this.limit) {
                code = this.buffer[next];
                category = this.categoryOf(code);
                if (category === TexTokenizer.SUPERSCRIPT) {
                    const saved: number = this.location;
                    const reduced: number | undefined = this.reduce(code, next + 1);
                    if (reduced !== undefined) {
                        this.replace(next, this.location, reduced);
                        this.location = saved;
                        reducedInside = true;
                        break;
                    }
                    this.location = saved;
                }
                if (category !== TexTokenizer.LETTER) {
                    break;
                }
                name += String.fromCodePoint(code);
                next++;
            }
            if (reducedInside) {
                continue;
            }
            this.location = next;
            this.state = SKIP_BLANKS;
            return { category: TexTokenizer.CONTROL, text: name };
        }
    }

    private replace(start: number, end: number, code: number): void {
        // tex.web §355: the reduced character replaces its ^^ sequence in the buffer, and the name is scanned again.
        this.buffer.splice(start, end - start, code);
        this.limit = this.buffer.length - 1;
    }
}
