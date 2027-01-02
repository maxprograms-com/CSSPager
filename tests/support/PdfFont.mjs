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

import { PdfStream } from "./PdfFile.mjs";
import { PdfKeyword, PdfLexer, PdfString } from "./PdfLexer.mjs";

export class PdfFont {
    constructor(file, reference) {
        this.file = file;
        const dict = file.resolve(reference);
        this.dict = dict;
        this.subtype = file.name(dict.get("Subtype"));
        this.composite = this.subtype === "Type0";
        // ISO 32000-2, table 119: the name of a Type 0 font may end with that of its CMap; the descendant has the name of the font.
        this.holder = this.composite ? file.get(dict.get("DescendantFonts"), 0) : dict;
        this.base = (file.name(this.holder.get("BaseFont")) ?? "Type3").replace(/^[A-Z]{6}\+/, "");
        this.codeLength = this.composite ? 2 : 1;
        this.cids = undefined;
        this.vertical = false;
        this.unicode = this.readUnicode(file.resolve(dict.get("ToUnicode")));
        this.widths = new Map();
        this.defaultWidth = 1000;
        this.verticals = new Map();
        this.defaultVertical = [880, -1000];
        this.scale = 0.001;
        if (this.composite) {
            this.readEncoding(file.resolve(dict.get("Encoding")));
            this.readCompositeWidths(this.holder);
            this.readVerticalWidths(this.holder);
        } else {
            this.readSimpleWidths(dict);
        }
    }

    readEncoding(encoding) {
        // ISO 32000-2, 9.7.5: a predefined name, of which only the identity is read here, or a CMap that gives the CID of each code.
        if (!(encoding instanceof PdfStream)) {
            if (encoding.value !== "Identity-H" && encoding.value !== "Identity-V") {
                throw new Error("The CMap " + encoding.value + " is not read");
            }
            this.vertical = encoding.value === "Identity-V";
            return;
        }
        this.vertical = encoding.get("WMode") === 1;
        this.cids = new Map();
        const lexer = new PdfLexer(encoding.data(), 0);
        const operands = [];
        const number = (value) => parseInt(value.bytes.toString("hex"), 16);
        while (!lexer.atEnd()) {
            const token = lexer.next();
            if (!(token instanceof PdfKeyword)) {
                operands.push(token);
                continue;
            }
            if (token.value === "endcidchar") {
                for (let i = 0; i + 1 < operands.length; i += 2) {
                    this.cids.set(number(operands[i]), operands[i + 1]);
                }
            } else if (token.value === "endcidrange") {
                for (let i = 0; i + 2 < operands.length; i += 3) {
                    const low = number(operands[i]);
                    for (let code = low; code <= number(operands[i + 1]); code++) {
                        this.cids.set(code, operands[i + 2] + code - low);
                    }
                }
            }
            operands.length = 0;
        }
    }

    cid(code) {
        // ISO 32000-2, 9.7.6.3: a code without a mapping selects CID 0.
        return this.cids === undefined ? code : this.cids.get(code) ?? 0;
    }

    readUnicode(stream) {
        const map = new Map();
        if (!(stream instanceof PdfStream)) {
            return map;
        }
        const lexer = new PdfLexer(stream.data(), 0);
        const operands = [];
        const number = (value) => parseInt(value.bytes.toString("hex"), 16);
        const string = (value) => {
            let result = "";
            for (let i = 0; i + 1 < value.bytes.length; i += 2) {
                result += String.fromCharCode((value.bytes[i] << 8) | value.bytes[i + 1]);
            }
            return result;
        };
        while (!lexer.atEnd()) {
            const token = lexer.next();
            if (token instanceof PdfString || Array.isArray(token)) {
                operands.push(token);
                continue;
            }
            if (token !== null && typeof token === "object" && token.value === "endbfchar") {
                for (let i = 0; i + 1 < operands.length; i += 2) {
                    map.set(number(operands[i]), string(operands[i + 1]));
                }
            } else if (token !== null && typeof token === "object" && token.value === "endbfrange") {
                for (let i = 0; i + 2 < operands.length; i += 3) {
                    const low = number(operands[i]);
                    const high = number(operands[i + 1]);
                    const target = operands[i + 2];
                    for (let code = low; code <= high; code++) {
                        if (Array.isArray(target)) {
                            map.set(code, string(target[code - low]));
                        } else {
                            const first = string(target);
                            map.set(code, first.slice(0, -1) + String.fromCharCode(first.charCodeAt(first.length - 1) + code - low));
                        }
                    }
                }
            }
            operands.length = 0;
        }
        return map;
    }

    readCompositeWidths(descendant) {
        const file = this.file;
        this.defaultWidth = file.resolve(descendant.get("DW")) ?? 1000;
        const widths = file.resolve(descendant.get("W")) ?? [];
        let i = 0;
        while (i < widths.length) {
            const first = file.resolve(widths[i]);
            const second = file.resolve(widths[i + 1]);
            if (Array.isArray(second)) {
                second.forEach((width, index) => this.widths.set(first + index, file.resolve(width)));
                i += 2;
            } else {
                for (let code = first; code <= second; code++) {
                    this.widths.set(code, file.resolve(widths[i + 2]));
                }
                i += 3;
            }
        }
    }

    readVerticalWidths(descendant) {
        const file = this.file;
        const usual = file.resolve(descendant.get("DW2"));
        if (usual !== undefined) {
            this.defaultVertical = usual.map((value) => file.resolve(value));
        }
        const widths = (file.resolve(descendant.get("W2")) ?? []).map((value) => file.resolve(value));
        let i = 0;
        while (i < widths.length) {
            const first = widths[i];
            const second = widths[i + 1];
            if (Array.isArray(second)) {
                const values = second.map((value) => file.resolve(value));
                for (let at = 0; at + 2 < values.length; at += 3) {
                    this.verticals.set(first + at / 3, values.slice(at, at + 3));
                }
                i += 2;
            } else {
                for (let cid = first; cid <= second; cid++) {
                    this.verticals.set(cid, widths.slice(i + 2, i + 5));
                }
                i += 5;
            }
        }
    }

    readSimpleWidths(dict) {
        const file = this.file;
        const widths = file.resolve(dict.get("Widths"));
        const first = file.resolve(dict.get("FirstChar"));
        if (!Array.isArray(widths) || typeof first !== "number") {
            // ISO 32000-2 Table 109 requires both for every Type 1 font, the standard 14 included.
            throw new Error("The font " + this.base + " has no Widths or no FirstChar");
        }
        widths.forEach((width, index) => this.widths.set(first + index, file.resolve(width)));
        this.defaultWidth = 0;
        const matrix = file.resolve(dict.get("FontMatrix"));
        if (matrix !== undefined) {
            this.scale = file.resolve(matrix[0]);
        }
    }

    width(code) {
        return (this.widths.get(this.cid(code)) ?? this.defaultWidth) * this.scale;
    }

    verticalMetrics(code) {
        // ISO 32000-2, 9.7.4.3: the vertical displacement and the place of the vertical origin seen from the horizontal one.
        const own = this.verticals.get(this.cid(code));
        const [advance, x, y] = own ?? [this.defaultVertical[1], undefined, this.defaultVertical[0]];
        return { advance: advance * this.scale, x: x === undefined ? this.width(code) / 2 : x * this.scale, y: y * this.scale };
    }

    text(code) {
        const found = this.unicode.get(code);
        if (found !== undefined) {
            return found;
        }
        return this.composite ? "\ufffd" : Buffer.from([code]).toString("latin1");
    }

    codes(bytes) {
        const codes = [];
        for (let i = 0; i + this.codeLength <= bytes.length; i += this.codeLength) {
            codes.push(this.codeLength === 2 ? (bytes[i] << 8) | bytes[i + 1] : bytes[i]);
        }
        return codes;
    }
}
