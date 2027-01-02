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

export class PdfName {
    constructor(value) {
        this.value = value;
    }
}

export class PdfRef {
    constructor(num, gen) {
        this.num = num;
        this.gen = gen;
    }
}

export class PdfString {
    constructor(bytes) {
        this.bytes = bytes;
    }

    text() {
        const bytes = this.bytes;
        if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
            let result = "";
            for (let i = 2; i + 1 < bytes.length; i += 2) {
                result += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
            }
            return result;
        }
        if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
            return bytes.subarray(3).toString("utf8");
        }
        return bytes.toString("latin1");
    }
}

export class PdfKeyword {
    constructor(value) {
        this.value = value;
    }
}

export class PdfLexer {
    constructor(buffer, position = 0) {
        this.buffer = buffer;
        this.position = position;
    }

    isWhite(code) {
        return code === 0 || code === 9 || code === 10 || code === 12 || code === 13 || code === 32;
    }

    isDelimiter(code) {
        return "()<>[]{}/%".indexOf(String.fromCharCode(code)) !== -1;
    }

    skip() {
        const buffer = this.buffer;
        while (this.position < buffer.length) {
            const code = buffer[this.position];
            if (this.isWhite(code)) {
                this.position++;
            } else if (code === 37) {
                while (this.position < buffer.length && buffer[this.position] !== 10 && buffer[this.position] !== 13) {
                    this.position++;
                }
            } else {
                return;
            }
        }
    }

    atEnd() {
        this.skip();
        return this.position >= this.buffer.length;
    }

    next() {
        this.skip();
        const buffer = this.buffer;
        const code = buffer[this.position];
        if (code === undefined) {
            return new PdfKeyword("");
        }
        if (code === 47) {
            return this.name();
        }
        if (code === 40) {
            return this.literalString();
        }
        if (code === 60) {
            if (buffer[this.position + 1] === 60) {
                return this.dictionary();
            }
            return this.hexString();
        }
        if (code === 91) {
            return this.array();
        }
        if (code === 93 || code === 123 || code === 125) {
            this.position++;
            return new PdfKeyword(String.fromCharCode(code));
        }
        if (code === 62) {
            const double = buffer[this.position + 1] === 62;
            this.position += double ? 2 : 1;
            return new PdfKeyword(double ? ">>" : ">");
        }
        const word = this.word();
        if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) {
            return this.numberOrReference(word);
        }
        if (word === "true") {
            return true;
        }
        if (word === "false") {
            return false;
        }
        if (word === "null") {
            return null;
        }
        return new PdfKeyword(word);
    }

    word() {
        const start = this.position;
        const buffer = this.buffer;
        while (this.position < buffer.length && !this.isWhite(buffer[this.position]) && !this.isDelimiter(buffer[this.position])) {
            this.position++;
        }
        if (this.position === start) {
            this.position++;
        }
        return buffer.toString("latin1", start, this.position);
    }

    numberOrReference(word) {
        const value = Number(word);
        if (!/^\d+$/.test(word)) {
            return value;
        }
        const saved = this.position;
        this.skip();
        const generation = this.word();
        if (/^\d+$/.test(generation)) {
            this.skip();
            if (this.word() === "R") {
                return new PdfRef(value, Number(generation));
            }
        }
        this.position = saved;
        return value;
    }

    name() {
        this.position++;
        const start = this.position;
        const buffer = this.buffer;
        while (this.position < buffer.length && !this.isWhite(buffer[this.position]) && !this.isDelimiter(buffer[this.position])) {
            this.position++;
        }
        const raw = buffer.toString("latin1", start, this.position);
        const unescaped = raw.replace(/#([0-9A-Fa-f]{2})/g, (match, hex) => String.fromCharCode(parseInt(hex, 16)));
        return new PdfName(Buffer.from(unescaped, "latin1").toString("utf8"));
    }

    literalString() {
        this.position++;
        const bytes = [];
        const buffer = this.buffer;
        const escapes = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 };
        let depth = 1;
        while (this.position < buffer.length) {
            let code = buffer[this.position++];
            if (code === 92) {
                code = buffer[this.position++];
                if (code >= 48 && code <= 55) {
                    let octal = code - 48;
                    for (let i = 0; i < 2 && buffer[this.position] >= 48 && buffer[this.position] <= 55; i++) {
                        octal = octal * 8 + buffer[this.position++] - 48;
                    }
                    bytes.push(octal & 0xff);
                } else if (escapes[code] !== undefined) {
                    bytes.push(escapes[code]);
                } else if (code === 13) {
                    if (buffer[this.position] === 10) {
                        this.position++;
                    }
                } else if (code !== 10) {
                    bytes.push(code);
                }
                continue;
            }
            if (code === 40) {
                depth++;
            } else if (code === 41) {
                depth--;
                if (depth === 0) {
                    break;
                }
            }
            bytes.push(code);
        }
        return new PdfString(Buffer.from(bytes));
    }

    hexString() {
        this.position++;
        const end = this.buffer.indexOf(62, this.position);
        let hex = this.buffer.toString("latin1", this.position, end).replace(/[^0-9A-Fa-f]/g, "");
        if (hex.length % 2 === 1) {
            hex += "0";
        }
        this.position = end + 1;
        return new PdfString(Buffer.from(hex, "hex"));
    }

    array() {
        this.position++;
        const items = [];
        for (;;) {
            const item = this.next();
            if (item instanceof PdfKeyword && (item.value === "]" || item.value === "")) {
                return items;
            }
            items.push(item);
        }
    }

    dictionary() {
        this.position += 2;
        const map = new Map();
        for (;;) {
            const key = this.next();
            if (!(key instanceof PdfName)) {
                return map;
            }
            map.set(key.value, this.next());
        }
    }
}
