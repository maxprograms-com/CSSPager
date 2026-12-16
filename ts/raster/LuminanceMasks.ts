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

import type { ImageFormats, ImageSamples } from "../images/ImageFormats.js";
import { PdfColorSpaces } from "../writer/PdfColorSpaces.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { ImageResource, PdfPage } from "../writer/PdfPage.js";
import type { Coverage } from "./AlphaRenderer.js";
import { AlphaRenderer } from "./AlphaRenderer.js";

const MOST_PIXELS: number = 3000000;
const MOST_SIDE: number = 2048;
const SUPERSAMPLING: number = 2;

export class LuminanceMasks {

    private readonly document: PdfDocument;
    private readonly formats: ImageFormats;

    constructor(document: PdfDocument, formats: ImageFormats) {
        this.document = document;
        this.formats = formats;
    }

    static values(found: Coverage, linear: boolean): Float32Array {
        // CSS Masking 1 §7.10.1: the luminance of the non-premultiplied color, in linearRGB when color-interpolation asks for it, with the
        // coefficients of the luminanceToAlpha matrix of feColorMatrix (Filter Effects 1 §9.6), multiplied by the alpha.
        const values: Float32Array = new Float32Array(found.width * found.height);
        for (let index: number = 0; index < values.length; index++) {
            const alpha: number = Math.min(1, found.alpha[index]);
            if (!(alpha > 0)) {
                continue;
            }
            const channel: (offset: number) => number = (offset: number): number => {
                const plain: number = Math.min(1, Math.max(0, found.color[index * 3 + offset] / alpha));
                return linear ? (plain <= 0.04045 ? plain / 12.92 : Math.pow((plain + 0.055) / 1.055, 2.4)) : plain;
            };
            values[index] = (0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2)) * alpha;
        }
        return values;
    }

    convert(form: ImageResource, area: readonly [number, number, number, number], scale: number, linear: boolean): ImageResource {
        // A group of colors as a group in DeviceGray whose gray is the mask value, which a luminosity soft mask takes as it is.
        const density: number = Math.min(scale * SUPERSAMPLING, MOST_SIDE / area[2], MOST_SIDE / area[3], Math.sqrt(MOST_PIXELS / (area[2] * area[3])));
        const found: Coverage = new AlphaRenderer(this.document).rgb(area[2], area[3], density, (page: PdfPage): void => {
            page.content.transform(1, 0, 0, 1, -area[0], -area[1]);
            page.content.paintXObject(page.useImage(form));
        });
        const values: Float32Array = LuminanceMasks.values(found, linear);
        const pixels: Buffer = Buffer.alloc(values.length);
        for (let index: number = 0; index < values.length; index++) {
            pixels[index] = Math.round(255 * Math.min(1, Math.max(0, values[index])));
        }
        const samples: ImageSamples = { width: found.width, height: found.height, channels: 1, bits: 8, pixels };
        const image: ImageResource = this.formats.write(samples, PdfColorSpaces.GRAY, false);
        const gray: PdfPage = this.document.startForm(area[2], area[3], false);
        gray.content.save();
        gray.content.transform(area[2], 0, 0, -area[3], area[0], area[1] + area[3]);
        gray.content.paintXObject(gray.useImage(image));
        gray.content.restore();
        return this.document.finishForm(gray, area, [1, 0, 0, 1, 0, 0], PdfColorSpaces.GRAY);
    }
}
