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
import { join } from "node:path";
import { ROOT } from "./SpecSuite.mjs";

const ADOBE = join(ROOT, "adobe");
// Table 113 of ISO 32000-2: codes of the Mac OS encoding that MacRomanEncoding does not have.
const NOT_IN_MAC_ROMAN = [173, 176, 178, 179, 182, 183, 184, 185, 186, 189, 195, 197, 198, 215, 219, 240];

export class StandardFont {
    constructor(name) {
        this.name = name;
        this.header = new Map();
        this.glyphs = new Map();
        this.codes = new Map();
        for (const line of readFileSync(join(ADOBE, "Core14_AFMs", name + ".afm"), "latin1").split(/\r?\n/)) {
            const metrics = /^C (-?\d+) ; WX (\d+) ; N (\S+) ;/.exec(line);
            if (metrics !== null) {
                const code = Number(metrics[1]);
                this.glyphs.set(metrics[3], { code, width: Number(metrics[2]) });
                if (code >= 0) {
                    this.codes.set(code, metrics[3]);
                }
            } else if (!line.startsWith("KP")) {
                const [key, ...rest] = line.trim().split(" ");
                this.header.set(key, rest.join(" "));
            }
        }
        this.characters = this.readCharacters();
    }

    readCharacters() {
        const list = this.name === "ZapfDingbats" ? "zapfdingbats.txt" : "glyphlist.txt";
        const result = new Map();
        for (const line of readFileSync(join(ADOBE, "agl-aglfn", list), "latin1").split(/\r?\n/)) {
            const [name, value] = line.split(";");
            if (value !== undefined && !line.startsWith("#") && this.glyphs.has(name)) {
                const character = value.split(" ").map((hex) => String.fromCodePoint(parseInt(hex, 16))).join("");
                if (!result.has(character)) {
                    result.set(character, name);
                }
            }
        }
        return result;
    }

    number(key) {
        return Number(this.header.get(key));
    }

    get symbolic() {
        return this.header.get("EncodingScheme") === "FontSpecific";
    }

    dictionary(document) {
        for (const page of document.pages) {
            const fonts = document.file.get(page.inherited("Resources"), "Font");
            for (const reference of fonts instanceof Map ? fonts.values() : []) {
                const dictionary = document.file.resolve(reference);
                if (document.file.name(dictionary.get("BaseFont")) === this.name) {
                    return dictionary;
                }
            }
        }
        throw new Error("The document has no font " + this.name);
    }

    predefined(name, code) {
        if (name === "MacRomanEncoding" && NOT_IN_MAC_ROMAN.includes(code)) {
            return code === 219 ? "currency" : undefined;
        }
        if (name === "WinAnsiEncoding" && code === 173) {
            return "hyphen";
        }
        if (code === (name === "WinAnsiEncoding" ? 160 : 202)) {
            return "space";
        }
        const label = name === "WinAnsiEncoding" ? "windows-1252" : "macintosh";
        return this.characters.get(new TextDecoder(label).decode(Uint8Array.of(code)));
    }

    glyphName(file, dictionary, code) {
        const encoding = file.resolve(dictionary.get("Encoding"));
        if (encoding === undefined) {
            return this.codes.get(code);
        }
        const named = file.name(encoding);
        if (named !== undefined) {
            return this.predefined(named, code);
        }
        let position = 0;
        let found;
        for (const item of file.resolve(encoding.get("Differences")) ?? []) {
            const value = file.resolve(item);
            if (typeof value === "number") {
                position = value;
            } else {
                found = position === code ? value.value : found;
                position++;
            }
        }
        if (found !== undefined) {
            return found;
        }
        const base = file.name(encoding.get("BaseEncoding"));
        return base === undefined ? this.codes.get(code) : this.predefined(base, code);
    }
}
