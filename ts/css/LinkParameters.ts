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
import type { CssValue } from "./values/CssValue.js";
import { CssValueSerializer } from "./values/CssValueSerializer.js";

const PREFIX: string = "param(";

export class LinkParameters {

    private readonly serializer: CssValueSerializer = new CssValueSerializer();

    modifiedUrls(text: string): string {
        // CSS Values 4 §4.5: url( <string> <url-modifier>* ) and src( <string> <url-modifier>* ) are the same <url>; the syntax parser reads
        // url( only with a string alone, so a url() that has modifiers is read as the src() it stands for.
        const tokens: Array<readonly [number, number, number]> = [];
        tokenize(text, (type: number, start: number, end: number): void => {
            if (type !== tokenTypes.WhiteSpace && type !== tokenTypes.Comment) {
                tokens.push([type, start, end]);
            }
        });
        let result: string = "";
        let copied: number = 0;
        for (let index: number = 0; index + 2 < tokens.length; index++) {
            const [type, start, end]: readonly [number, number, number] = tokens[index];
            if (type === tokenTypes.Function && end - start === 4 && text.substring(start, end).toLowerCase() === "url("
                && tokens[index + 1][0] === tokenTypes.String && tokens[index + 2][0] !== tokenTypes.RightParenthesis) {
                result += text.substring(copied, start) + "src(";
                copied = end;
            }
        }
        return copied === 0 ? text : result + text.substring(copied);
    }

    entries(value: CssValue | undefined): Array<string> {
        // CSS Linked Parameters 1 §2.1: link-parameters is none or a comma-separated list of param() functions.
        if (value === undefined) {
            return [];
        }
        const items: ReadonlyArray<CssValue> = value.kind === "list" && value.separator === "comma" ? value.items : [value];
        const entries: Array<string> = [];
        for (const item of items) {
            const entry: string | undefined = this.entry(item);
            if (entry !== undefined) {
                entries.push(entry);
            }
        }
        return entries;
    }

    entry(value: CssValue): string | undefined {
        if (value.kind !== "function" || value.name !== "param" || value.args.length === 0 || value.args[0].kind !== "ident") {
            return undefined;
        }
        const text: string = value.args.slice(1).map((argument: CssValue) => this.serializer.serialize(argument)).join(", ");
        return PREFIX + value.args[0].name + "," + text.replace(/[%&#]/g, (character: string) => "%" + character.charCodeAt(0).toString(16).toUpperCase()) + ")";
    }

    before(href: string, entries: ReadonlyArray<string>): string {
        // CSS Linked Parameters 1 §2: the property's parameters come first in the list, then those of the URL fragment.
        if (entries.length === 0) {
            return href;
        }
        const hash: number = href.indexOf("#");
        return hash < 0 ? href + "#" + entries.join("&") : href.substring(0, hash + 1) + entries.join("&") + (hash === href.length - 1 ? "" : "&") + href.substring(hash + 1);
    }

    after(href: string, entries: ReadonlyArray<string>): string {
        if (entries.length === 0) {
            return href;
        }
        const hash: number = href.indexOf("#");
        return href + (hash < 0 ? "#" : (hash === href.length - 1 ? "" : "&")) + entries.join("&");
    }

    read(href: string): Map<string, string> {
        // CSS Linked Parameters 1 §2: with several parameters of one name, the last one in the list is used.
        const parameters: Map<string, string> = new Map<string, string>();
        for (const part of this.parts(href)) {
            if (!part.startsWith(PREFIX) || !part.endsWith(")")) {
                continue;
            }
            const inside: string = part.substring(PREFIX.length, part.length - 1);
            const comma: number = inside.indexOf(",");
            const name: string = (comma < 0 ? inside : inside.substring(0, comma)).trim();
            if (name.startsWith("--")) {
                parameters.set(name, this.decoded(comma < 0 ? "" : inside.substring(comma + 1)).trim());
            }
        }
        return parameters;
    }

    without(href: string): string {
        // The fragment names an element or a region of the image, so what the parameters add to it is taken off first.
        const hash: number = href.indexOf("#");
        if (hash < 0) {
            return href;
        }
        const kept: Array<string> = this.parts(href).filter((part: string) => !part.startsWith(PREFIX));
        return kept.length === 0 ? href.substring(0, hash) : href.substring(0, hash + 1) + kept.join("&");
    }

    private parts(href: string): Array<string> {
        const hash: number = href.indexOf("#");
        if (hash < 0 || hash === href.length - 1) {
            return [];
        }
        const parts: Array<string> = [];
        let depth: number = 0;
        let start: number = hash + 1;
        for (let index: number = start; index <= href.length; index++) {
            const character: string = index < href.length ? href[index] : "&";
            if (character === "(") {
                depth++;
            } else if (character === ")") {
                depth = Math.max(0, depth - 1);
            } else if (character === "&" && depth === 0) {
                parts.push(href.substring(start, index));
                start = index + 1;
            }
        }
        return parts;
    }

    private decoded(text: string): string {
        try {
            return decodeURIComponent(text);
        } catch {
            return text;
        }
    }
}
