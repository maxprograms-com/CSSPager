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

export class JpegWriter {
    segment(marker, ...parts) {
        const body = Buffer.concat(parts);
        const head = Buffer.from([0xff, marker, 0, 0]);
        head.writeUInt16BE(body.length + 2, 2);
        return Buffer.concat([head, body]);
    }

    solid([red, green, blue], profile) {
        // A single color in one block of 8 by 8 pixels needs only the DC coefficients.
        const levels = [
            0.299 * red + 0.587 * green + 0.114 * blue,
            128 - 0.168736 * red - 0.331264 * green + 0.5 * blue,
            128 + 0.5 * red - 0.418688 * green - 0.081312 * blue
        ];
        let bits = "";
        for (const level of levels) {
            const value = Math.round((level - 128) * 8);
            const size = value === 0 ? 0 : Math.floor(Math.log2(Math.abs(value))) + 1;
            bits += size.toString(2).padStart(4, "0");
            if (size > 0) {
                bits += (value > 0 ? value : value + Math.pow(2, size) - 1).toString(2).padStart(size, "0");
            }
            bits += "0";
        }
        bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, "1");
        const data = [];
        for (let i = 0; i < bits.length; i += 8) {
            const byte = parseInt(bits.slice(i, i + 8), 2);
            data.push(...(byte === 0xff ? [0xff, 0] : [byte]));
        }
        const lengths = (length, count) => Buffer.from(Array.from({ length: 16 }, (unused, i) => (i + 1 === length ? count : 0)));
        const parts = [Buffer.from([0xff, 0xd8]), this.segment(0xe0, Buffer.from("JFIF\0", "latin1"), Buffer.from([1, 1, 1, 0, 96, 0, 96, 0, 0]))];
        if (profile !== undefined) {
            parts.push(this.segment(0xe2, Buffer.from("ICC_PROFILE\0", "latin1"), Buffer.from([1, 1]), profile));
        }
        parts.push(
            this.segment(0xdb, Buffer.from([0]), Buffer.alloc(64, 1)),
            this.segment(0xc0, Buffer.from([8, 0, 8, 0, 8, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0])),
            this.segment(0xc4, Buffer.from([0x00]), lengths(4, 12), Buffer.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])),
            this.segment(0xc4, Buffer.from([0x10]), lengths(1, 1), Buffer.from([0])),
            this.segment(0xda, Buffer.from([3, 1, 0, 2, 0, 3, 0, 0, 63, 0])),
            Buffer.from(data),
            Buffer.from([0xff, 0xd9])
        );
        return Buffer.concat(parts);
    }
}
