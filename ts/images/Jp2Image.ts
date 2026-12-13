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

import type { ColorSpaceResource } from "../writer/PdfColorSpaces.js";
import type { ImageResource } from "../writer/PdfPage.js";
import type { ImageAlpha, ImageDrawing, ImageFormat, ImageFormats, ImageReader, ImageRequest, ImageSamples, ImageSize } from "./ImageFormats.js";
import type { IsoBox } from "./IsoBoxes.js";
import { IsoBoxes } from "./IsoBoxes.js";

const JP2_SIGNATURE: Buffer = Buffer.from([0x00, 0x00, 0x00, 0x0C, 0x6A, 0x50, 0x20, 0x20, 0x0D, 0x0A, 0x87, 0x0A]);
const CODESTREAM: Buffer = Buffer.from([0xFF, 0x4F, 0xFF, 0x51]);

export class Jp2Image implements ImageFormat {

    private readonly images: ImageFormats;
    private readonly boxes: IsoBoxes = new IsoBoxes();

    constructor(images: ImageFormats) {
        this.images = images;
    }

    static accepts(read: ImageReader): boolean {
        return read(0, JP2_SIGNATURE.length).equals(JP2_SIGNATURE) || read(0, CODESTREAM.length).equals(CODESTREAM);
    }

    size(read: ImageReader): ImageSize | undefined {
        const header: readonly [number, number, number] | undefined = this.header(read);
        return header === undefined ? undefined : this.images.rasterSize(false, header[0], header[1]);
    }

    key(drawing: ImageDrawing): string {
        return this.images.rasterKey(drawing);
    }

    draw(request: ImageRequest): ImageResource | undefined {
        // ISO 32000-2 §7.4.9: JPXDecode reads "a full JPX file structure", which a bare codestream lacks; a JP2 file goes in as
        // it is, without ColorSpace or BitsPerComponent, which "these packagings contain".
        const data: Buffer = request.data;
        if (data.subarray(0, CODESTREAM.length).equals(CODESTREAM)) {
            this.images.unsupported(request.href, "putting a JPEG 2000 codestream in a JP2 file");
            return this.images.placeholder(request.href);
        }
        if (this.images.isMultiple(request)) {
            this.images.unsupported(request.href, "JPEG 2000 decoding");
            return this.images.placeholder(request.href);
        }
        const header: readonly [number, number, number] | undefined = this.header((position: number, length: number) => data.subarray(position, position + length));
        if (header === undefined) {
            this.images.report(request.href, "is a JPEG 2000 file without an image header box");
            return undefined;
        }
        // ISO 32000-2 Table 87: without SMaskInData the opacity channel of the file is ignored.
        const object: number = this.images.document.file.addStream("/Type /XObject /Subtype /Image /Width " + header[0] + " /Height " + header[1] + " /Filter /JPXDecode"
            + (header[2] === 0 ? "" : " /SMaskInData " + header[2]) + (this.images.interpolates(request.rendering) ? " /Interpolate true" : ""), data, false);
        return { key: "Im" + object, object, width: header[0], height: header[1] };
    }

    samples(href: string): readonly [ImageSamples, ColorSpaceResource] | undefined {
        this.images.unsupported(href, "JPEG 2000 decoding");
        return this.images.placeholderSamples(href);
    }

    alpha(href: string): ImageAlpha | undefined {
        this.images.unsupported(href, "JPEG 2000 decoding");
        return this.images.placeholderAlpha(href);
    }

    private header(read: ImageReader): readonly [number, number, number] | undefined {
        // ITU-T T.800 A.5.1: in a bare codestream the SIZ segment gives the size of the reference grid and the image's offset on it.
        const start: Buffer = read(0, 24);
        if (start.length === 24 && start.subarray(0, CODESTREAM.length).equals(CODESTREAM)) {
            return [start.readUInt32BE(8) - start.readUInt32BE(16), start.readUInt32BE(12) - start.readUInt32BE(20), 0];
        }
        // The image header box inside the JP2 header box holds the height before the width.
        for (const box of this.boxes.children(read, 0, Number.MAX_SAFE_INTEGER)) {
            if (box[0] !== "jp2h") {
                continue;
            }
            const children: ReadonlyArray<IsoBox> = this.boxes.children(read, box[1], box[2]);
            const header: IsoBox | undefined = children.find((child: IsoBox) => child[0] === "ihdr");
            const fields: Buffer = header === undefined ? Buffer.alloc(0) : read(header[1], 8);
            return fields.length === 8 ? [fields.readUInt32BE(4), fields.readUInt32BE(0), this.opacity(read, children)] : undefined;
        }
        return undefined;
    }

    private opacity(read: ImageReader, boxes: ReadonlyArray<IsoBox>): number {
        // The channel definition box gives each channel a type, 1 for opacity and 2 for premultiplied opacity, and the colour
        // it is for, 0 being the whole image; SMaskInData takes those two numbers, and only for the whole image.
        const definition: IsoBox | undefined = boxes.find((child: IsoBox) => child[0] === "cdef");
        const count: Buffer = definition === undefined ? Buffer.alloc(0) : read(definition[1], 2);
        if (definition === undefined || count.length < 2) {
            return 0;
        }
        const channels: Buffer = read(definition[1] + 2, count.readUInt16BE(0) * 6);
        for (let at: number = 0; at + 6 <= channels.length; at += 6) {
            const type: number = channels.readUInt16BE(at + 2);
            if ((type === 1 || type === 2) && channels.readUInt16BE(at + 4) === 0) {
                return type;
            }
        }
        return 0;
    }
}
