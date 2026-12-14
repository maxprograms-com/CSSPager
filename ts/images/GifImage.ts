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
import { PdfColorSpaces } from "../writer/PdfColorSpaces.js";
import type { ImageResource } from "../writer/PdfPage.js";
import type { GifPicture } from "./GifDecoder.js";
import { GifDecoder } from "./GifDecoder.js";
import type { ImageAlpha, ImageDrawing, ImageFormat, ImageFormats, ImageReader, ImageRequest, ImageSamples, ImageSize } from "./ImageFormats.js";

const SIGNATURE: RegExp = /^GIF\d\d[a-z]$/;
const KNOWN_VERSIONS: ReadonlySet<string> = new Set<string>(["87a", "89a"]);
const PROFILE_SPACE: string = "RGB ";

export class GifImage implements ImageFormat {

    private readonly images: ImageFormats;

    constructor(images: ImageFormats) {
        this.images = images;
    }

    static accepts(read: ImageReader): boolean {
        // GIF89a §17: a later version is read as well as it can be.
        return SIGNATURE.test(read(0, 6).toString("latin1"));
    }

    size(read: ImageReader): ImageSize | undefined {
        // GIF89a §17 and §18: the logical screen descriptor follows the six bytes of the signature and the version. §18: a
        // pixel aspect ratio that is not 0 gives the width of a pixel over its height as (value + 15) / 64.
        const head: Buffer = read(0, 13);
        if (head.length < 13) {
            return undefined;
        }
        const pixel: number = head[12] === 0 ? 1 : (head[12] + 15) / 64;
        return this.images.rasterSize(false, head.readUInt16LE(6) * pixel, head.readUInt16LE(8));
    }

    key(drawing: ImageDrawing): string {
        return this.images.rasterKey(drawing);
    }

    draw(request: ImageRequest): ImageResource | undefined {
        const picture: GifPicture | undefined = this.decoded(request.href, request.data);
        if (picture === undefined) {
            return undefined;
        }
        const space: ColorSpaceResource = this.space(request.href, picture);
        return this.images.isMultiple(request) ? this.images.write(this.images.repeated(picture.image, request.multiple), space, true)
            : this.images.write(picture.image, space, this.images.interpolates(request.rendering));
    }

    samples(href: string, data: Buffer): readonly [ImageSamples, ColorSpaceResource] | undefined {
        const picture: GifPicture | undefined = this.decoded(href, data);
        return picture === undefined ? undefined : [picture.image, this.space(href, picture)];
    }

    alpha(href: string, data: Buffer): ImageAlpha | undefined {
        return this.decoded(href, data)?.image;
    }

    private decoded(href: string, data: Buffer): GifPicture | undefined {
        try {
            const picture: GifPicture = new GifDecoder().decode(data);
            if (!KNOWN_VERSIONS.has(picture.version)) {
                this.images.report(href, "has the GIF version " + picture.version + ", so what it shows may be incomplete");
            }
            return picture;
        } catch (error) {
            this.images.report(href, "cannot be decoded: " + (error instanceof Error ? error.message : String(error)));
            return undefined;
        }
    }

    private space(href: string, picture: GifPicture): ColorSpaceResource {
        if (picture.profile === undefined) {
            return PdfColorSpaces.RGB;
        }
        // ICC.1:2010 §7.2.6: the data colour space of a profile is at byte 16 of its header.
        if (picture.profile.toString("latin1", 16, 20) !== PROFILE_SPACE) {
            this.images.report(href, "has an ICC profile that is not of RGB colours, which is not used");
            return PdfColorSpaces.RGB;
        }
        return this.images.document.colors.icc(picture.profile, 3);
    }
}
