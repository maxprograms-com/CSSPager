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
import { TiffTags } from "./TiffTags.js";

export class TiffImage implements ImageFormat {

    private readonly images: ImageFormats;
    private readonly tags: TiffTags = new TiffTags();

    constructor(images: ImageFormats) {
        this.images = images;
    }

    static accepts(read: ImageReader): boolean {
        const tag: string = read(0, 4).toString("latin1");
        return tag === "II*\u0000" || tag === "MM\u0000*";
    }

    size(read: ImageReader): ImageSize | undefined {
        const tags: ReadonlyMap<number, number> | undefined = this.tags.read(read, 0);
        if (tags === undefined) {
            return undefined;
        }
        const size: ImageSize | undefined = this.images.rasterSize(this.tags.isTurned(tags), tags.get(TiffTags.WIDTH), tags.get(TiffTags.HEIGHT), this.tags.density(tags));
        const orientation: number | undefined = this.tags.orientation(tags);
        if (size !== undefined && orientation !== undefined) {
            size.orientation = orientation;
        }
        return size;
    }

    key(): string {
        return "";
    }

    draw(request: ImageRequest): ImageResource | undefined {
        this.images.unsupported(request.href, "TIFF decoding");
        return this.images.placeholder(request.href);
    }

    samples(href: string): readonly [ImageSamples, ColorSpaceResource] | undefined {
        this.images.unsupported(href, "TIFF decoding");
        return this.images.placeholderSamples(href);
    }

    alpha(href: string): ImageAlpha | undefined {
        this.images.unsupported(href, "TIFF decoding");
        return this.images.placeholderAlpha(href);
    }
}
