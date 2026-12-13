/*******************************************************************************
 * Copyright (c) 2026 Maxprograms. All rights reserved.
 *
 * Licensed under the Business Source License 1.1 (the "License");
 * you may not use this file except in compliance with the License.
 *
 * Change Date: 2030-11-01
 * Change License: Mozilla Public License, v. 2.0
 *
 * Additional Use Grant:
 * You may make production use of the Licensed Work for personal use,
 * educational use, and academic research. "Personal use" means use by an
 * individual for their own purposes, and not on behalf of an employer, client
 * or other organization. You may also make production use of the Licensed Work
 * for trial purposes for a period of up to 30 days.
 *
 * You may obtain a copy of the License at https://spdx.org/licenses/BUSL-1.1.html
 * or in the LICENSE file provided in the root of this repository.
 *******************************************************************************/

import { inflateSync } from "node:zlib";
import type { PdfFile } from "../writer/PdfFile.js";

export type PdfValue = number | boolean | string | null | Buffer | { object: number } | Array<PdfValue> | Map<string, PdfValue>;

const WHITE_SPACE: string = " \n\r\t\f\u0000";
const DELIMITERS: string = "()<>[]{}/%";
const NUMBER: RegExp = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;
const STREAM: string = "stream\n";
const ESCAPES: Readonly<Record<string, number>> = { n: 10, r: 13, t: 9, b: 8, f: 12, "(": 40, ")": 41, "\\": 92 };

export class PdfObjectReader {

    private readonly file: PdfFile;
    private readonly objects: Map<number, readonly [PdfValue, Buffer]> = new Map<number, readonly [PdfValue, Buffer]>();
    private source: string = "";
    private position: number = 0;

    constructor(file: PdfFile) {
        this.file = file;
    }

    object(number: number): PdfValue {
        return this.parsed(number)[0];
    }

    data(number: number): Buffer {
        return this.parsed(number)[1];
    }

    decoded(number: number): Buffer {
        const value: PdfValue = this.object(number);
        const filtered: boolean = value instanceof Map && value.get("/Filter") === "/FlateDecode";
        return filtered ? inflateSync(this.data(number)) : this.data(number);
    }

    resolve(value: PdfValue | undefined): PdfValue | undefined {
        return this.isReference(value) ? this.object(value.object) : value;
    }

    isReference(value: PdfValue | undefined): value is { object: number } {
        return value !== null && typeof value === "object" && !Array.isArray(value) && !(value instanceof Map) && !Buffer.isBuffer(value);
    }

    dictionary(value: PdfValue | undefined): Map<string, PdfValue> {
        const found: PdfValue | undefined = this.resolve(value);
        return found instanceof Map ? found : new Map<string, PdfValue>();
    }

    numbers(value: PdfValue | undefined, fallback: ReadonlyArray<number> = []): ReadonlyArray<number> {
        const found: PdfValue | undefined = this.resolve(value);
        return Array.isArray(found) ? found.map((item: PdfValue): number => this.resolve(item) as number) : fallback;
    }

    tokens(source: string): Array<PdfValue> {
        // Names keep their solidus, so that the other strings are keywords and operators; PDF strings are buffers.
        this.source = source;
        this.position = 0;
        const result: Array<PdfValue> = [];
        this.space();
        while (this.position < this.source.length) {
            result.push(this.value());
            this.space();
        }
        return result;
    }

    private parsed(number: number): readonly [PdfValue, Buffer] {
        let found: readonly [PdfValue, Buffer] | undefined = this.objects.get(number);
        if (found === undefined) {
            const body: Buffer = this.file.read(number);
            const text: string = body.toString("latin1");
            this.source = text;
            this.position = 0;
            const value: PdfValue = this.value();
            this.space();
            let data: Buffer = Buffer.alloc(0);
            if (text.startsWith(STREAM, this.position) && value instanceof Map) {
                const start: number = this.position + STREAM.length;
                data = body.subarray(start, start + (value.get("/Length") as number));
            }
            found = [value, data];
            this.objects.set(number, found);
        }
        return found;
    }

    private space(): void {
        while (this.position < this.source.length) {
            const character: string = this.source[this.position];
            if (character === "%") {
                while (this.position < this.source.length && this.source[this.position] !== "\n" && this.source[this.position] !== "\r") {
                    this.position++;
                }
            } else if (WHITE_SPACE.includes(character)) {
                this.position++;
            } else {
                break;
            }
        }
    }

    private value(): PdfValue {
        this.space();
        const character: string = this.source[this.position];
        if (character === "/") {
            this.position++;
            return "/" + this.regular().replace(/#([0-9A-Fa-f]{2})/g, (_match: string, code: string): string => String.fromCharCode(parseInt(code, 16)));
        }
        if (character === "(") {
            return this.literal();
        }
        if (this.source.startsWith("<<", this.position)) {
            return this.entries();
        }
        if (character === "<") {
            const end: number = this.source.indexOf(">", this.position);
            let digits: string = this.source.substring(this.position + 1, end).replace(/\s/g, "");
            this.position = end + 1;
            digits += digits.length % 2 === 0 ? "" : "0";
            return Buffer.from(digits, "hex");
        }
        if (character === "[") {
            this.position++;
            return this.items("]");
        }
        if (character === "{" || character === "}" || character === "]") {
            this.position++;
            return character;
        }
        const word: string = this.regular();
        if (NUMBER.test(word)) {
            return Number(word);
        }
        return word === "true" ? true : (word === "false" ? false : (word === "null" ? null : word));
    }

    private regular(): string {
        const start: number = this.position;
        while (this.position < this.source.length && !WHITE_SPACE.includes(this.source[this.position]) && !DELIMITERS.includes(this.source[this.position])) {
            this.position++;
        }
        return this.source.substring(start, this.position);
    }

    private items(end: string): Array<PdfValue> {
        // ISO 32000-2 §7.3.10: an indirect reference is the object number, the generation number and R.
        const result: Array<PdfValue> = [];
        this.space();
        while (this.position < this.source.length && !this.source.startsWith(end, this.position)) {
            const item: PdfValue = this.value();
            if (item === "R") {
                result.pop();
                result.push({ object: result.pop() as number });
            } else {
                result.push(item);
            }
            this.space();
        }
        this.position += end.length;
        return result;
    }

    private entries(): Map<string, PdfValue> {
        this.position += 2;
        const items: Array<PdfValue> = this.items(">>");
        const result: Map<string, PdfValue> = new Map<string, PdfValue>();
        for (let index: number = 0; index + 1 < items.length; index += 2) {
            result.set(items[index] as string, items[index + 1]);
        }
        return result;
    }

    private literal(): Buffer {
        const bytes: Array<number> = [];
        let depth: number = 0;
        do {
            const character: string = this.source[this.position++];
            if (character === "\\") {
                const next: string = this.source[this.position++];
                const octal: RegExpExecArray | null = /^[0-7]{1,3}/.exec(this.source.substring(this.position - 1, this.position + 2));
                if (octal !== null) {
                    bytes.push(parseInt(octal[0], 8) & 255);
                    this.position += octal[0].length - 1;
                } else if (next !== "\n") {
                    bytes.push(ESCAPES[next] ?? next.charCodeAt(0));
                }
                continue;
            }
            if (character === "(") {
                depth++;
                if (depth === 1) {
                    continue;
                }
            } else if (character === ")") {
                depth--;
                if (depth === 0) {
                    continue;
                }
            }
            bytes.push(character.charCodeAt(0));
        } while (depth > 0 && this.position < this.source.length);
        return Buffer.from(bytes);
    }
}
