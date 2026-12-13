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

import type { XMLElement } from "typesxml";
import type { ImageAlpha } from "../images/ImageFormats.js";
import type { ElementImages } from "../paint/ElementImages.js";
import type { ElementSources, ImagePainter, Natural } from "../paint/ImagePainter.js";
import type { SourceElement } from "../parse/SourceElement.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import type { ImageResource, PdfPage } from "../writer/PdfPage.js";
import type { SvgPainter } from "./SvgPainter.js";
import type { SvgStyles } from "./SvgStyles.js";

const PAINT_SERVERS: ReadonlySet<string> = new Set<string>(["linearGradient", "radialGradient", "pattern"]);
const NO_NATURAL: Natural = [undefined, undefined, undefined];

export class SvgElementImages implements ElementSources {

    private readonly painter: SvgPainter;
    private readonly host: ElementImages | undefined;
    private readonly styles: SvgStyles;
    private readonly user: XMLElement;

    constructor(painter: SvgPainter, host: ElementImages | undefined, styles: SvgStyles, user: XMLElement) {
        this.painter = painter;
        this.host = host;
        this.styles = styles;
        this.user = user;
    }

    natural(id: string, style: ComputedStyle): Natural | undefined {
        if (this.host !== undefined) {
            return this.host.natural(id, style, this.user as SourceElement);
        }
        const element: XMLElement | undefined = this.source(id);
        if (element === undefined) {
            return undefined;
        }
        if (this.isPaintServer(element)) {
            return NO_NATURAL;
        }
        const size: readonly [number, number] | undefined = this.size(element);
        return size === undefined ? undefined : [size[0], size[1], size[1] > 0 ? size[0] / size[1] : undefined];
    }

    paint(id: string, target: readonly [number, number, number, number], style: ComputedStyle, pdf: PdfPage, images: ImagePainter): void {
        const host: ElementImages | undefined = this.host;
        if (host !== undefined) {
            this.painter.apart(() => host.paint(id, target, style, pdf, images, this.user as SourceElement));
            return;
        }
        const element: XMLElement | undefined = this.source(id);
        if (element === undefined) {
            return;
        }
        const server: boolean = this.isPaintServer(element);
        const size: readonly [number, number] | undefined = server ? [target[2], target[3]] : this.size(element);
        if (size === undefined || !(size[0] > 0) || !(size[1] > 0)) {
            return;
        }
        const [width, height]: readonly [number, number] = this.styles.viewportSize();
        const form: ImageResource | undefined = server ? this.painter.paintServerForm(this.styles, element, id, size[0], size[1])
            : this.painter.elementForm(this.styles, element, width, height);
        if (form === undefined) {
            return;
        }
        pdf.content.save();
        pdf.content.transform(target[2] / size[0], 0, 0, target[3] / size[1], target[0], target[1]);
        pdf.content.paintXObject(pdf.useImage(form));
        pdf.content.restore();
    }

    shape(id: string, style: ComputedStyle, images: ImagePainter, width: number, height: number): ImageAlpha | undefined {
        const host: ElementImages | undefined = this.host;
        if (host !== undefined) {
            let found: ImageAlpha | undefined;
            this.painter.apart(() => {
                found = host.shape(id, style, images, width, height, this.user as SourceElement);
            });
            return found;
        }
        if (this.source(id) === undefined || !(width > 0) || !(height > 0)) {
            return undefined;
        }
        return this.painter.alphaOf(width, height, (page: PdfPage): void => this.paint(id, [0, 0, width, height], style, page, images));
    }

    private source(id: string): XMLElement | undefined {
        // CSS Images 4 §2.7 and §2.7.3: an element of this file, unless it depends on the element that uses it.
        const element: XMLElement | undefined = this.styles.ownElement(id);
        if (element === undefined || this.depends(element, new Set<XMLElement>())) {
            return undefined;
        }
        return this.isPaintServer(element) || this.painter.isElementSource(this.styles, element) ? element : undefined;
    }

    private size(element: XMLElement): readonly [number, number] | undefined {
        const [width, height]: readonly [number, number] = this.styles.viewportSize();
        return this.painter.elementSize(this.styles, element, width, height);
    }

    private isPaintServer(element: XMLElement): boolean {
        return this.styles.isSvg(element) && PAINT_SERVERS.has(this.styles.localName(element));
    }

    private depends(element: XMLElement, seen: Set<XMLElement>): boolean {
        if (element === this.user) {
            return true;
        }
        if (seen.has(element)) {
            return false;
        }
        seen.add(element);
        const [ids, targets]: readonly [ReadonlyArray<string>, ReadonlyArray<XMLElement>] = this.painter.references(this.styles, element);
        return element.getChildren().some((child: XMLElement) => this.depends(child, seen)) || targets.some((target: XMLElement) => this.depends(target, seen))
            || ids.some((id: string) => {
                const target: XMLElement | undefined = this.styles.ownElement(id);
                return target !== undefined && this.depends(target, seen);
            });
    }
}
