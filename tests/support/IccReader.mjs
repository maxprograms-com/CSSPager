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

export class IccReader {
    constructor(data) {
        this.data = data;
        this.tags = new Map();
        const count = data.readUInt32BE(128);
        for (let i = 0; i < count; i++) {
            const at = 132 + i * 12;
            this.tags.set(data.toString("latin1", at, at + 4), data.readUInt32BE(at + 4));
        }
    }

    fixed(at) {
        return this.data.readInt32BE(at) / 65536;
    }

    curve(name, value) {
        const data = this.data;
        const at = this.tags.get(name);
        if (data.toString("latin1", at, at + 4) === "curv") {
            const count = data.readUInt32BE(at + 8);
            if (count === 0) {
                return value;
            }
            if (count === 1) {
                return Math.pow(value, data.readUInt16BE(at + 12) / 256);
            }
            const place = Math.min(1, Math.max(0, value)) * (count - 1);
            const low = Math.min(count - 2, Math.floor(place));
            const entry = (index) => data.readUInt16BE(at + 12 + index * 2) / 65535;
            return entry(low) + (entry(low + 1) - entry(low)) * (place - low);
        }
        const kind = data.readUInt16BE(at + 8);
        const parameters = Array.from({ length: [1, 3, 4, 5, 7][kind] }, (unused, i) => this.fixed(at + 12 + i * 4));
        const [g, a = 1, b = 0, c = 0, d = 0, e = 0, f = 0] = parameters;
        if (kind === 0) {
            return Math.pow(value, g);
        }
        if (kind === 1 || kind === 2) {
            return value >= -b / a ? Math.pow(a * value + b, g) + c : c;
        }
        return value >= d ? Math.pow(a * value + b, g) + e : c * value + f;
    }

    toSrgb(components) {
        if (!["rXYZ", "gXYZ", "bXYZ", "rTRC", "gTRC", "bTRC"].every((name) => this.tags.has(name))) {
            throw new Error("The ICC profile is not described by a matrix and three curves");
        }
        const linear = ["rTRC", "gTRC", "bTRC"].map((name, i) => this.curve(name, components[i]));
        const [x, y, z] = [0, 1, 2].map((axis) => ["rXYZ", "gXYZ", "bXYZ"]
            .reduce((sum, name, i) => sum + this.fixed(this.tags.get(name) + 8 + axis * 4) * linear[i], 0));
        // Bradford adapted matrix from XYZ relative to D50 to linear sRGB. The result is not clipped.
        return [
            3.1341359569958707 * x - 1.6173863321612538 * y - 0.4906619460083532 * z,
            -0.978795502912089 * x + 1.916254567259524 * y + 0.03344273116131949 * z,
            0.07195537988411677 * x - 0.2289768264158322 * y + 1.405386058324125 * z
        ].map((value) => {
            const size = Math.abs(value);
            return Math.sign(value) * (size <= 0.0031308 ? 12.92 * size : 1.055 * Math.pow(size, 1 / 2.4) - 0.055);
        });
    }
}
