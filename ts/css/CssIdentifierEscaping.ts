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

import { tokenize, tokenTypes } from "css-tree";
import { AsciiCase } from "./AsciiCase.js";

interface SourceToken {
    type: number;
    start: number;
    end: number;
}

const NEWLINE_PREPROCESSING: RegExp = /\r\n|\r|\f/g;

const TRAILING_ESCAPE_WHITESPACE: RegExp = /^(?:\r\n|[ \t\n\r\f])/;

const NUMBER: RegExp = /^[+-]?(?:\d*\.\d+|\d+)(?:[eE][+-]?\d+)?/;

const OPENERS: ReadonlyMap<number, number> = new Map<number, number>([
    [tokenTypes.LeftCurlyBracket, tokenTypes.RightCurlyBracket], [tokenTypes.LeftParenthesis, tokenTypes.RightParenthesis],
    [tokenTypes.Function, tokenTypes.RightParenthesis], [tokenTypes.LeftSquareBracket, tokenTypes.RightSquareBracket]
]);

export class CssIdentifierEscaping {

    private readonly asciiCase: AsciiCase = new AsciiCase();

    unescape(raw: string): string {
        if (!raw.includes("\\")) {
            return raw;
        }
        const normalized: string = raw.replace(NEWLINE_PREPROCESSING, "\n");
        let result: string = "";
        for (let index: number = 0; index < normalized.length; index++) {
            const character: string = normalized[index];
            if (character !== "\\") {
                result += character;
                continue;
            }
            index++;
            if (index >= normalized.length) {
                // CSS Syntax 3 §4.3.7: end of input after a backslash gives U+FFFD.
                result += String.fromCodePoint(0xFFFD);
                break;
            }
            if (normalized[index] === "\n") {
                // CSS Syntax 3 §4.3.8: a backslash before a newline is not an escape, so both stay what they are.
                result += "\\\n";
                continue;
            }
            const hexMatch: RegExpExecArray | null = /^[0-9a-fA-F]{1,6}/.exec(normalized.slice(index));
            if (hexMatch) {
                const codePoint: number = Number.parseInt(hexMatch[0], 16);
                result += String.fromCodePoint(this.isInvalidUnicodeScalarValue(codePoint) ? 0xFFFD : codePoint);
                index += hexMatch[0].length - 1;
                const next: string | undefined = normalized[index + 1];
                if (next === " " || next === "\t" || next === "\n") {
                    index++;
                }
            } else {
                result += normalized[index];
            }
        }
        return result;
    }

    canonical(raw: string): string {
        // CSSOM, "serialize an identifier": the same name written with the escapes that its characters need and no others.
        if (!raw.includes("\\")) {
            return raw;
        }
        let result: string = "";
        let index: number = 0;
        let first: number = 0;
        for (const character of this.unescape(raw)) {
            const code: number = character.codePointAt(0) as number;
            const digit: boolean = code >= 0x30 && code <= 0x39;
            if (code === 0) {
                result += String.fromCodePoint(0xFFFD);
            } else if (code <= 0x1F || code === 0x7F || (digit && (index === 0 || (index === 1 && first === 0x2D)))) {
                result += "\\" + code.toString(16) + " ";
            } else if (code >= 0x80 || digit || code === 0x2D || code === 0x5F || (code >= 0x41 && code <= 0x5A) || (code >= 0x61 && code <= 0x7A)) {
                result += character;
            } else {
                result += "\\" + character;
            }
            first = index === 0 ? code : first;
            index++;
        }
        return index === 1 && first === 0x2D ? "\\-" : result;
    }

    canonicalIdentifiers(text: string): string {
        // CSS Syntax 3 §4.3.11: an identifier, a unit, a function name and an at-rule name are the code points their escapes name, so each is
        // written in its serialized form, which css-tree, matching names, keywords, units and An+B on their source text, then reads.
        if (!text.includes("\\")) {
            return text;
        }
        const tokens: Array<SourceToken> = [];
        tokenize(text, (type: number, start: number, end: number): void => {
            tokens.push({ type, start, end });
        });
        const closers: Array<number> = [];
        let source: string = "";
        let itemStart: boolean = false;
        for (let index: number = 0; index < tokens.length; index++) {
            const token: SourceToken = tokens[index];
            const raw: string = text.substring(token.start, token.end);
            const colon: number = itemStart && token.type === tokenTypes.Ident && this.keepsOriginalText(raw) ? this.significant(tokens, index + 1) : tokens.length;
            if (colon < tokens.length && tokens[colon].type === tokenTypes.Colon) {
                // §5.5.6: the value of a custom property, and of unicode-range, is "the segment of the original source text".
                const end: number = this.valueEnd(tokens, colon + 1);
                source += this.canonical(raw) + text.substring(token.end, end < tokens.length ? tokens[end].start : text.length);
                index = end - 1;
                itemStart = false;
                continue;
            }
            if (token.type === tokenTypes.Ident) {
                source += this.canonical(raw);
            } else if (token.type === tokenTypes.Function) {
                source += this.canonical(raw.substring(0, raw.length - 1)) + "(";
            } else if (token.type === tokenTypes.AtKeyword) {
                source += "@" + this.canonical(raw.substring(1));
            } else if (token.type === tokenTypes.Dimension) {
                const number: string = (NUMBER.exec(raw) as RegExpExecArray)[0];
                source += number + this.canonicalUnit(raw.substring(number.length));
            } else {
                source += raw;
            }
            itemStart = this.nextItemStart(token.type, closers, itemStart);
        }
        return source;
    }

    canonicalUnit(raw: string): string {
        // CSS Syntax 3 §4.3.3: after a number, "e" and a digit, or "e-" and a digit, are read as its exponent, so a unit that starts so
        // keeps its "e" escaped.
        const unit: string = this.canonical(raw);
        return /^[eE]-?\d/.test(unit) ? "\\" + unit.charCodeAt(0).toString(16) + " " + unit.substring(1) : unit;
    }

    private keepsOriginalText(raw: string): boolean {
        const name: string = this.unescape(raw);
        return name.startsWith("--") || this.asciiCase.foldLower(name) === "unicode-range";
    }

    private nextItemStart(type: number, closers: Array<number>, itemStart: boolean): boolean {
        // CSS Syntax 3 §5.5.5: a block's contents are items, each starting after the "{", after a ";" or after a nested block's "}";
        // the top level holds only rules, and a closer that does not match the open block is an ordinary token.
        const closer: number | undefined = OPENERS.get(type);
        if (closer !== undefined) {
            closers.push(closer);
            return type === tokenTypes.LeftCurlyBracket;
        }
        if (type === tokenTypes.WhiteSpace || type === tokenTypes.Comment) {
            return itemStart;
        }
        if (closers.length > 0 && closers[closers.length - 1] === type) {
            closers.pop();
            return type === tokenTypes.RightCurlyBracket && closers[closers.length - 1] === tokenTypes.RightCurlyBracket;
        }
        return type === tokenTypes.Semicolon && closers[closers.length - 1] === tokenTypes.RightCurlyBracket;
    }

    private significant(tokens: ReadonlyArray<SourceToken>, from: number): number {
        let index: number = from;
        while (index < tokens.length && (tokens[index].type === tokenTypes.WhiteSpace || tokens[index].type === tokenTypes.Comment)) {
            index++;
        }
        return index;
    }

    private valueEnd(tokens: ReadonlyArray<SourceToken>, from: number): number {
        // CSS Syntax 3 §5.5.6 and §5.5.7: the value runs to a ";" or to the "}" of the enclosing block, nested blocks taken whole.
        const closers: Array<number> = [];
        for (let index: number = from; index < tokens.length; index++) {
            const type: number = tokens[index].type;
            const closer: number | undefined = OPENERS.get(type);
            if (closer !== undefined) {
                closers.push(closer);
            } else if (closers.length > 0 && closers[closers.length - 1] === type) {
                closers.pop();
            } else if (closers.length === 0 && (type === tokenTypes.Semicolon || type === tokenTypes.RightCurlyBracket)) {
                return index;
            }
        }
        return tokens.length;
    }

    rawPipeIndex(raw: string): number {
        // An escaped "|" (e.g. "x\00007Ctest") is identifier data, not the namespace-prefix delimiter.
        for (let index: number = 0; index < raw.length; index++) {
            const character: string = raw[index];
            if (character === "\\") {
                index++;
                if (index >= raw.length) {
                    break;
                }
                const hexMatch: RegExpExecArray | null = /^[0-9a-fA-F]{1,6}/.exec(raw.slice(index));
                if (hexMatch) {
                    index += hexMatch[0].length - 1;
                    const trailingMatch: RegExpExecArray | null = TRAILING_ESCAPE_WHITESPACE.exec(raw.slice(index + 1));
                    if (trailingMatch) {
                        index += trailingMatch[0].length;
                    }
                }
                continue;
            }
            if (character === "|") {
                return index;
            }
        }
        return -1;
    }

    private isInvalidUnicodeScalarValue(codePoint: number): boolean {
        return codePoint === 0 || (codePoint >= 0xD800 && codePoint <= 0xDFFF) || codePoint > 0x10FFFF;
    }
}
