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

import { crc32, deflateSync } from "node:zlib";

export class PngWriter {
    chunk(type, data) {
        const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
        const result = Buffer.alloc(body.length + 8);
        result.writeUInt32BE(data.length, 0);
        body.copy(result, 4);
        result.writeUInt32BE(crc32(body), body.length + 4);
        return result;
    }

    image(width, height, pixel, options = {}) {
        const channels = options.alpha === true ? 4 : 3;
        const rows = Buffer.alloc(height * (width * channels + 1));
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const value = pixel(x, y);
                const at = y * (width * channels + 1) + 1 + x * channels;
                for (let i = 0; i < channels; i++) {
                    rows[at + i] = value[i] ?? 255;
                }
            }
        }
        const header = Buffer.alloc(13);
        header.writeUInt32BE(width, 0);
        header.writeUInt32BE(height, 4);
        header[8] = 8;
        header[9] = channels === 4 ? 6 : 2;
        const chunks = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), this.chunk("IHDR", header)];
        if (options.cicp !== undefined) {
            chunks.push(this.chunk("cICP", Buffer.from(options.cicp)));
        }
        for (const [type, data] of options.chunks ?? []) {
            chunks.push(this.chunk(type, data));
        }
        if (options.dpi !== undefined) {
            const density = Buffer.alloc(9);
            const perMetre = Math.round(options.dpi / 0.0254);
            density.writeUInt32BE(perMetre, 0);
            density.writeUInt32BE(perMetre, 4);
            density[8] = 1;
            chunks.push(this.chunk("pHYs", density));
        }
        chunks.push(this.chunk("IDAT", deflateSync(rows)), this.chunk("IEND", Buffer.alloc(0)));
        return Buffer.concat(chunks);
    }

    solid(width, height, color, options = {}) {
        return this.image(width, height, () => color, options);
    }

    quadrants(size, colors) {
        return this.image(size, size, (x, y) => colors[(y < size / 2 ? 0 : 2) + (x < size / 2 ? 0 : 1)]);
    }
}
