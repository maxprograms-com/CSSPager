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

import type { ColorSpaceResource } from "../writer/PdfColorSpaces.js";
import type { ImageResource } from "../writer/PdfPage.js";
import type { ImageAlpha, ImageFormat, ImageFormats, ImageReader, ImageRequest, ImageSamples, ImageSize } from "./ImageFormats.js";

const CSS_PIXELS_PER_INCH: number = 96;
const METRES_PER_INCH: number = 0.0254;
const CORE_HEADER: number = 12;

export class BmpImage implements ImageFormat {

    private readonly images: ImageFormats;

    constructor(images: ImageFormats) {
        this.images = images;
    }

    static accepts(read: ImageReader): boolean {
        const head: Buffer = read(0, 2);
        return head.length === 2 && head[0] === 0x42 && head[1] === 0x4D;
    }

    size(read: ImageReader): ImageSize | undefined {
        // The header after the 14 bytes of the file header has 16-bit sizes when it is the 12-byte core header, and 32-bit
        // ones otherwise, with a negative height for an image stored from the top and the pixels per metre after them.
        const header: Buffer = read(14, 32);
        if (header.length < CORE_HEADER) {
            return undefined;
        }
        if (header.readUInt32LE(0) === CORE_HEADER) {
            return this.images.rasterSize(false, header.readUInt16LE(4), header.readUInt16LE(6));
        }
        if (header.length < 32) {
            return undefined;
        }
        const across: number = header.readInt32LE(24);
        const down: number = header.readInt32LE(28);
        const density: readonly [number, number] | undefined = across > 0 && down > 0
            ? [across * METRES_PER_INCH / CSS_PIXELS_PER_INCH, down * METRES_PER_INCH / CSS_PIXELS_PER_INCH] : undefined;
        return this.images.rasterSize(false, header.readInt32LE(4), Math.abs(header.readInt32LE(8)), density);
    }

    key(): string {
        return "";
    }

    draw(request: ImageRequest): ImageResource | undefined {
        this.images.unsupported(request.href, "BMP decoding");
        return this.images.placeholder(request.href);
    }

    samples(href: string): readonly [ImageSamples, ColorSpaceResource] | undefined {
        this.images.unsupported(href, "BMP decoding");
        return this.images.placeholderSamples(href);
    }

    alpha(href: string): ImageAlpha | undefined {
        this.images.unsupported(href, "BMP decoding");
        return this.images.placeholderAlpha(href);
    }
}
