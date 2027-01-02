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

export class IccProfile {
    fixed(...values) {
        const result = Buffer.alloc(values.length * 4);
        values.forEach((value, i) => result.writeInt32BE(Math.round(value * 65536), i * 4));
        return result;
    }

    long(value) {
        const result = Buffer.alloc(4);
        result.writeUInt32BE(value, 0);
        return result;
    }

    typed(type, body) {
        return Buffer.concat([Buffer.from(type, "latin1"), Buffer.alloc(4), body]);
    }

    xyz(x, y, z) {
        return this.typed("XYZ ", this.fixed(x, y, z));
    }

    description(text) {
        const ascii = Buffer.from(text + "\0", "latin1");
        return this.typed("desc", Buffer.concat([this.long(ascii.length), ascii, Buffer.alloc(78)]));
    }

    rgb() {
        // The sRGB primaries adapted to D50, which is the connection space that ICC profiles require.
        const curve = this.typed("curv", Buffer.concat([this.long(1), Buffer.from([0x02, 0x33])]));
        const tags = [
            ["desc", this.description("Test RGB")],
            ["cprt", this.typed("text", Buffer.from("Public domain\0", "latin1"))],
            ["wtpt", this.xyz(0.9642, 1, 0.8249)],
            ["rXYZ", this.xyz(0.4361, 0.2225, 0.0139)],
            ["gXYZ", this.xyz(0.3851, 0.7169, 0.0971)],
            ["bXYZ", this.xyz(0.1431, 0.0606, 0.7142)],
            ["rTRC", curve],
            ["gTRC", curve],
            ["bTRC", curve]
        ];
        return this.assemble("mntrRGB XYZ ", tags);
    }

    cmyk() {
        const identity = Buffer.from(Array.from({ length: 256 }, (value, i) => i));
        const lab = [];
        for (let i = 0; i < 16; i++) {
            const inks = [(i >> 3) & 1, (i >> 2) & 1, (i >> 1) & 1];
            lab.push((i & 1) === 1 ? 0 : 255 - 60 * (inks[0] + inks[1] + inks[2]), 128, 128);
        }
        const table = this.typed("mft1", Buffer.concat([
            Buffer.from([4, 3, 2, 0]), this.fixed(1, 0, 0, 0, 1, 0, 0, 0, 1),
            identity, identity, identity, identity, Buffer.from(lab), identity, identity, identity
        ]));
        return this.assemble("prtrCMYKLab ", [
            ["desc", this.description("Test CMYK")],
            ["cprt", this.typed("text", Buffer.from("Public domain\0", "latin1"))],
            ["wtpt", this.xyz(0.9642, 1, 0.8249)],
            ["A2B0", table]
        ]);
    }

    assemble(kind, tags) {
        const header = Buffer.alloc(128);
        header.writeUInt32BE(0x02100000, 8);
        header.write(kind, 12, "latin1");
        header.write("acsp", 36, "latin1");
        this.fixed(0.9642, 1, 0.8249).copy(header, 68);
        const table = [this.long(tags.length)];
        const bodies = [];
        let offset = 128 + 4 + 12 * tags.length;
        for (const [signature, data] of tags) {
            const padded = Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4)]);
            table.push(Buffer.concat([Buffer.from(signature, "latin1"), this.long(offset), this.long(data.length)]));
            bodies.push(padded);
            offset += padded.length;
        }
        const result = Buffer.concat([header, ...table, ...bodies]);
        result.writeUInt32BE(result.length, 0);
        return result;
    }
}
