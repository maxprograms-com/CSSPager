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

import { closeSync, openSync, readFileSync, readSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LinkParameters } from "../css/LinkParameters.js";
import type { ContainerQuery, DeclaredValue } from "../css/Stylesheet.js";
import { CssUnits } from "../css/values/CssUnits.js";
import type { CssValue } from "../css/values/CssValue.js";
import type { PathData } from "../geometry/PathGeometry.js";
import type { BoxFragment, LineFragment } from "../layout/Fragment.js";
import { RemoteResource } from "../net/RemoteResource.js";
import type { SourceElement } from "../parse/SourceElement.js";
import { BaseUrls } from "../pdf/BaseUrls.js";
import type { BoxNode } from "../pdf/BoxTree.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import type { Size } from "../pdf/PageCanvas.js";
import type { QueryContainer } from "../pdf/StyleComputer.js";
import type { ColorSpaceResource } from "../writer/PdfColorSpaces.js";
import { PdfColorSpaces } from "../writer/PdfColorSpaces.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { ImageResource, PdfPage } from "../writer/PdfPage.js";
import { PdfSyntax } from "../writer/PdfSyntax.js";

export type ImageReader = (position: number, length: number) => Buffer;

export type ImageRegion = readonly [number, number, number, number];

type FormatTest = (read: ImageReader, href: string) => boolean;

interface Registration {
    accepts: FormatTest;
    create: () => ImageFormat;
    format?: ImageFormat;
}

export interface GeneratedBoxes {
    before?: Array<BoxNode>;
    after?: Array<BoxNode>;
}

export interface ElementSource {
    element: SourceElement;
    style: ComputedStyle;
    generated?: ReadonlyMap<SourceElement, GeneratedBoxes>;
}

export interface UnboxedPlace {
    style: ComputedStyle;
    containers: () => Iterable<QueryContainer>;
}

export interface ImageSize {
    width?: number;
    height?: number;
    ratio?: number;
    density?: readonly [number, number];
    turned: boolean;
    orientation?: number;
    raster: boolean;
    baseline?: number;
}

export interface ImageAlpha {
    width: number;
    height: number;
    bits: 8 | 16;
    alpha?: Buffer;
}

export interface ImageSamples extends ImageAlpha {
    channels: 1 | 3 | 4;
    pixels: Buffer;
}

export interface ImageDrawing {
    width: number;
    height: number;
    scale: number;
    rendering: string;
    multiple: readonly [number, number];
    page?: readonly [number, number, number, number];
    shapes?: boolean;
    foreign?: ReadonlyArray<BoxFragment | LineFragment>;
}

export interface ForeignPlace {
    element: SourceElement;
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface ImageRequest extends ImageDrawing {
    href: string;
    data: Buffer;
}

export interface ImageFormat {
    size(read: ImageReader, href: string, available?: number): ImageSize | undefined;
    key(drawing: ImageDrawing, href: string): string;
    draw(request: ImageRequest): ImageResource | undefined;
    samples(href: string, data: Buffer): readonly [ImageSamples, ColorSpaceResource] | undefined;
    alpha(href: string, data: Buffer): ImageAlpha | undefined;
    style?(element: SourceElement, parent: ComputedStyle | undefined, root: ComputedStyle | undefined, viewport: Size, containers: () => Iterable<QueryContainer>): ComputedStyle;
    replaces?(source: ElementSource): boolean;
    generates?(): boolean;
    pseudo?(element: SourceElement, name: string, holds: (queries: ReadonlyArray<ContainerQuery>) => boolean): Map<string, DeclaredValue>;
    viewportUsed?(): boolean;
    content?(read: ImageReader, href: string): readonly [number, number] | undefined;
    unclipped?(href: string): boolean;
    glyph?(href: string, data: Buffer, id: string, size: number, scale: number, host: ComputedStyle, pdf: PdfPage, ctm: readonly [number, number, number, number, number, number],
        growth: number): readonly [number, number, number, number] | undefined;
    clip?(href: string, pdf: PdfPage, place: readonly [number, number, number, number], area: readonly [number, number, number, number],
        boxes: (kind: string) => readonly [number, number, number, number] | undefined, rtl: boolean, scale: number): ImageResource | null | undefined;
    mask?(href: string, place: readonly [number, number, number, number], area: readonly [number, number, number, number],
        boxes: (kind: string) => readonly [number, number, number, number] | undefined, scale: number): readonly [ImageResource, boolean, boolean] | null | undefined;
    clipOutlines?(href: string, place: readonly [number, number, number, number], boxes: (kind: string) => readonly [number, number, number, number] | undefined,
        rtl: boolean): Array<Array<readonly [PathData, boolean]>> | null | undefined;
    shape?(href: string, width: number, height: number): PathData | undefined;
    filter?(value: CssValue, style: ComputedStyle, box: readonly [number, number, number, number], source: readonly [PdfPage, readonly [number, number, number, number, number, number]],
        area: readonly [number, number, number, number], backdrop: readonly [PdfPage, readonly [number, number, number, number, number, number]] | undefined,
        scale: number, mirror: readonly [number, number, number, number] | undefined): ImageResource | null | undefined;
    outermost?(element: SourceElement): SourceElement | undefined;
    foreignElements?(element: SourceElement): ReadonlyArray<readonly [SourceElement, ComputedStyle]>;
    foreignPlaces?(element: SourceElement, width: number, height: number): ReadonlyArray<ForeignPlace>;
    isElementSource?(element: SourceElement): boolean;
    elementSize?(element: SourceElement, width: number, height: number): readonly [number, number] | undefined;
    elementForm?(element: SourceElement, width: number, height: number): ImageResource | undefined;
    elementDependencies?(element: SourceElement): ElementDependencies;
}

export interface ElementDependencies {
    ids: ReadonlyArray<string>;
    elements: ReadonlyArray<SourceElement>;
}

const NO_MULTIPLE: readonly [number, number] = [1, 1];
const DATA_SCHEME: string = "data:";
const BASE64_TYPE: RegExp = /;\x20*base64[\t\n\f\r\x20]*$/i;
const ASCII_WHITE_SPACE: RegExp = /[\t\n\f\r\x20]/g;
const BASE64_PADDING: RegExp = /={1,2}$/;
const BASE64_CHARACTERS: RegExp = /^[+/0-9A-Za-z]*$/;
const ELEMENT_SCHEME: string = "element:";
const NO_BYTES: Buffer = Buffer.alloc(0);
const NO_READ: ImageReader = (): Buffer => NO_BYTES;
const PLACEHOLDER_GRAY: number = 0x80;
const PLACEHOLDER_KEY: string = "placeholder";
const DEFAULT_WIDTH: number = 300;
const DEFAULT_HEIGHT: number = 150;
const WHOLE_REGION: ImageRegion = [0, 0, 1, 1];
const SPATIAL_FRAGMENT: RegExp = /^xywh=(pixel:|percent:)?(\d+),(\d+),(\d+),(\d+)$/;

export class ImageFormats {

    readonly diagnostics: Array<string> = [];
    readonly document: PdfDocument;
    private readonly syntax: PdfSyntax = new PdfSyntax();
    private readonly units: CssUnits = new CssUnits();
    private readonly parameters: LinkParameters = new LinkParameters();
    private readonly remote: RemoteResource = new RemoteResource();
    private readonly formats: Array<Registration> = [];
    private readonly elementFormats: Map<string, Registration> = new Map<string, Registration>();
    private readonly byPrefix: Map<string, Registration> = new Map<string, Registration>();
    private rootNamespace?: string;
    private readonly sources: Map<string, ElementSource> = new Map<string, ElementSource>();
    private readonly hrefs: WeakMap<SourceElement, string> = new WeakMap<SourceElement, string>();
    private readonly places: WeakMap<SourceElement, readonly [() => Iterable<QueryContainer>, Size]> = new WeakMap<SourceElement, readonly [() => Iterable<QueryContainer>, Size]>();
    private readonly unboxed: WeakMap<SourceElement, UnboxedPlace> = new WeakMap<SourceElement, UnboxedPlace>();
    private readonly found: Map<string, Registration | null> = new Map<string, Registration | null>();
    private readonly sizes: Map<string, ImageSize | null> = new Map<string, ImageSize | null>();
    private readonly fittedSizes: Map<string, Map<number, ImageSize | null>> = new Map<string, Map<number, ImageSize | null>>();
    private readonly resources: Map<string, ImageResource | null> = new Map<string, ImageResource | null>();
    private readonly provided: Map<string, () => Buffer> = new Map<string, () => Buffer>();

    constructor(document: PdfDocument) {
        this.document = document;
    }

    provide(href: string, read: () => Buffer): void {
        if (!this.provided.has(href)) {
            this.provided.set(href, read);
        }
    }

    glyph(href: string, id: string, size: number, scale: number, host: ComputedStyle, pdf: PdfPage, ctm: readonly [number, number, number, number, number, number],
        growth: number): readonly [number, number, number, number] | undefined {
        const format: ImageFormat | undefined = this.format(href);
        const data: Buffer | undefined = format?.glyph === undefined ? undefined : this.bytes(href);
        return format?.glyph === undefined || data === undefined ? undefined : format.glyph(href, data, id, size, scale, host, pdf, ctm, growth);
    }

    register(accepts: FormatTest, create: () => ImageFormat, namespaces: ReadonlyArray<string> = []): void {
        // A format is created when the first image in it is met, so a document without such images never holds an instance of it.
        const registration: Registration = { accepts, create };
        this.formats.push(registration);
        for (const namespace of namespaces) {
            this.elementFormats.set(namespace, registration);
        }
    }

    setNamespaces(prefixes: ReadonlyMap<string, string>, rootNamespace?: string): void {
        for (const [prefix, uri] of prefixes) {
            const registration: Registration | undefined = this.elementFormats.get(uri);
            if (registration !== undefined) {
                this.byPrefix.set(prefix, registration);
            }
        }
        if (rootNamespace !== undefined) {
            this.rootNamespace = rootNamespace;
        }
    }

    private elementRegistration(element: SourceElement): Registration | undefined {
        // The tree builder gives an unprefixed element its xmlns unless that is the root's.
        const prefix: string = element.getNamespace();
        if (prefix.length > 0) {
            return this.byPrefix.get(prefix);
        }
        const uri: string | undefined = element.getAttributeValue("xmlns") ?? this.rootNamespace;
        return uri === undefined ? undefined : this.elementFormats.get(uri);
    }

    ownsElement(element: SourceElement): boolean {
        return this.elementRegistration(element) !== undefined;
    }

    foreignElements(element: SourceElement): ReadonlyArray<readonly [SourceElement, ComputedStyle]> {
        return this.elementFormat(element)?.foreignElements?.(element) ?? [];
    }

    foreignPlaces(element: SourceElement, width: number, height: number): ReadonlyArray<ForeignPlace> {
        return this.elementFormat(element)?.foreignPlaces?.(element, width, height) ?? [];
    }

    elementFormat(element: SourceElement): ImageFormat | undefined {
        const registration: Registration | undefined = this.elementRegistration(element);
        return registration === undefined ? undefined : this.instance(registration);
    }

    clip(href: string, pdf: PdfPage, place: readonly [number, number, number, number], area: readonly [number, number, number, number],
        boxes: (kind: string) => readonly [number, number, number, number] | undefined, rtl: boolean, scale: number): ImageResource | null | undefined {
        // CSS Masking 1 §5.1: the clipping path that a URL names, which a format whose elements can be in the document finds there or in a file
        // of its own; undefined when it names none, which clips nothing, and null when it clips everything away.
        for (const registration of new Set<Registration>(this.elementFormats.values())) {
            const result: ImageResource | null | undefined = this.instance(registration).clip?.(href, pdf, place, area, boxes, rtl, scale);
            if (result !== undefined) {
                return result;
            }
        }
        return undefined;
    }

    filter(value: CssValue, style: ComputedStyle, box: readonly [number, number, number, number], source: readonly [PdfPage, readonly [number, number, number, number, number, number]],
        area: readonly [number, number, number, number], backdrop: readonly [PdfPage, readonly [number, number, number, number, number, number]] | undefined,
        scale: number, mirror: readonly [number, number, number, number] | undefined): ImageResource | null | undefined {
        // Filter Effects 1: the group of a box with the filter applied, each page with the matrix that takes its content coordinates to the
        // default user space; undefined when no format can filter, null when the filter has no effect.
        for (const registration of this.formats) {
            const result: ImageResource | null | undefined = this.instance(registration).filter?.(value, style, box, source, area, backdrop, scale, mirror);
            if (result !== undefined) {
                return result;
            }
        }
        return undefined;
    }

    mask(href: string, place: readonly [number, number, number, number], area: readonly [number, number, number, number],
        boxes: (kind: string) => readonly [number, number, number, number] | undefined, scale: number): readonly [ImageResource, boolean, boolean] | null | undefined {
        // CSS Masking 1 §7.1: the mask element that a URL names, as a mask in the space of the reference box, whether it is of luminance and whether
        // its color-interpolation is linearRGB; undefined when it names none, which is a layer of transparent black.
        for (const registration of new Set<Registration>(this.elementFormats.values())) {
            const result: readonly [ImageResource, boolean, boolean] | null | undefined = this.instance(registration).mask?.(href, place, area, boxes, scale);
            if (result !== undefined) {
                return result;
            }
        }
        return undefined;
    }

    clipOutlines(href: string, place: readonly [number, number, number, number], boxes: (kind: string) => readonly [number, number, number, number] | undefined,
        rtl: boolean): Array<Array<readonly [PathData, boolean]>> | null | undefined {
        for (const registration of new Set<Registration>(this.elementFormats.values())) {
            const result: Array<Array<readonly [PathData, boolean]>> | null | undefined = this.instance(registration).clipOutlines?.(href, place, boxes, rtl);
            if (result !== undefined) {
                return result;
            }
        }
        return undefined;
    }

    shape(href: string, width: number, height: number): PathData | undefined {
        for (const registration of new Set<Registration>(this.elementFormats.values())) {
            const result: PathData | undefined = this.instance(registration).shape?.(href, width, height);
            if (result !== undefined) {
                return result;
            }
        }
        return undefined;
    }

    elementStyle(element: SourceElement, parent: ComputedStyle | undefined, root: ComputedStyle | undefined, viewport: Size, containers: () => Iterable<QueryContainer>): ComputedStyle | undefined {
        const registration: Registration | undefined = this.elementRegistration(element);
        if (registration === undefined) {
            return undefined;
        }
        this.places.set(element, [containers, viewport]);
        return this.instance(registration).style?.(element, parent, root, viewport, containers);
    }

    elementPlace(element: SourceElement): readonly [() => Iterable<QueryContainer>, Size] | undefined {
        return this.places.get(element);
    }

    keepUnboxed(element: SourceElement, place: UnboxedPlace): void {
        // The style of an element whose descendants make no boxes, and their query containers, for a format that styles one of them later.
        this.unboxed.set(element, place);
    }

    unboxedPlace(element: SourceElement): UnboxedPlace | undefined {
        return this.unboxed.get(element);
    }

    viewportUsed(): boolean {
        return this.formats.some((registration: Registration) => registration.format?.viewportUsed?.() === true);
    }

    elementImage(element: SourceElement, style: ComputedStyle): string | undefined {
        // The image is named by an href of its own, so that it is sized, drawn and painted as any other image.
        const registration: Registration | undefined = this.elementRegistration(element);
        if (registration === undefined || this.instance(registration).replaces?.({ element, style }) !== true) {
            return undefined;
        }
        let href: string | undefined = this.hrefs.get(element);
        if (href === undefined) {
            href = ELEMENT_SCHEME + this.sources.size;
            this.hrefs.set(element, href);
            this.found.set(href, registration);
        }
        this.sources.set(href, { element, style });
        this.sizes.delete(href);
        this.fittedSizes.delete(href);
        return href;
    }

    source(href: string): ElementSource | undefined {
        return this.sources.get(href);
    }

    generates(element: SourceElement): boolean {
        // A format that styles its elements can generate content for them, which the document's builder makes in document order.
        const registration: Registration | undefined = this.elementRegistration(element);
        return registration !== undefined && this.instance(registration).generates?.() === true;
    }

    elementPseudo(element: SourceElement, name: string, holds: (queries: ReadonlyArray<ContainerQuery>) => boolean): Map<string, DeclaredValue> | undefined {
        const registration: Registration | undefined = this.elementRegistration(element);
        return registration === undefined ? undefined : this.instance(registration).pseudo?.(element, name, holds);
    }

    keepGenerated(href: string, generated: ReadonlyMap<SourceElement, GeneratedBoxes>): void {
        const source: ElementSource | undefined = this.sources.get(href);
        if (source !== undefined) {
            source.generated = generated;
        }
    }

    restart(): void {
        // The formats and the images written refer to objects of the file, which a restarted document no longer has.
        this.resources.clear();
        for (const registration of this.formats) {
            delete registration.format;
        }
    }

    format(href: string): ImageFormat | undefined {
        const known: Registration | null | undefined = this.found.get(href);
        if (known !== undefined) {
            return known === null ? undefined : this.instance(known);
        }
        let format: ImageFormat | undefined;
        this.reading(href, (read: ImageReader) => {
            format = this.recognized(href, read);
        });
        return format;
    }

    size(href: string, available?: number): ImageSize | undefined {
        // The size of an element's image can depend on the space available to it, and is kept for each available size.
        const element: boolean = href.startsWith(ELEMENT_SCHEME);
        if (element && available !== undefined) {
            let fitted: Map<number, ImageSize | null> | undefined = this.fittedSizes.get(href);
            if (fitted === undefined) {
                fitted = new Map<number, ImageSize | null>();
                this.fittedSizes.set(href, fitted);
            }
            let size: ImageSize | null | undefined = fitted.get(available);
            if (size === undefined) {
                size = this.format(href)?.size(NO_READ, href, available) ?? null;
                fitted.set(available, size);
            }
            return size ?? undefined;
        }
        const known: ImageSize | null | undefined = this.sizes.get(href);
        if (known !== undefined) {
            return known ?? undefined;
        }
        let size: ImageSize | undefined;
        if (element) {
            size = this.format(href)?.size(NO_READ, href);
        } else {
            this.reading(href, (read: ImageReader) => {
                const format: ImageFormat | undefined = this.recognized(href, read);
                // A file in no known format still takes a box, of the default object size, for its placeholder.
                size = format === undefined ? { turned: false, raster: false } : format.size(read, href);
            });
        }
        this.sizes.set(href, size ?? null);
        return size;
    }

    region(href: string): ImageRegion | undefined {
        // CSS Images 4 §2.5.2: the part of the image that the fragment of its address names, as fractions of its two sizes;
        // undefined for a fragment that is not understood or not valid for the image.
        const named: string = this.parameters.without(href);
        const hash: number = named.indexOf("#");
        if (hash < 0 || hash === named.length - 1) {
            return WHOLE_REGION;
        }
        const found: RegExpExecArray | null = SPATIAL_FRAGMENT.exec(named.substring(hash + 1));
        const percent: boolean = found?.[1] === "percent:";
        const size: ImageSize | undefined = found === null || percent ? undefined : this.size(href);
        const width: number | undefined = percent ? 100 : size?.width;
        const height: number | undefined = percent ? 100 : size?.height;
        if (found === null || width === undefined || height === undefined) {
            return undefined;
        }
        const [x, y, across, down]: Array<number> = found.slice(2).map(Number);
        if (x >= width || y >= height || across === 0 || down === 0) {
            return undefined;
        }
        return [x / width, y / height, Math.min(across, width - x) / width, Math.min(down, height - y) / height];
    }

    portion(href: string): ImageRegion {
        // CSS Images 4 §2.5.2: only image() makes an address with such a fragment invalid; url() keeps the whole image.
        return this.region(href) ?? WHOLE_REGION;
    }

    natural(href: string, values: Readonly<Record<string, CssValue>>, zoom: number, decorative: boolean, available?: number,
        density?: number): readonly [number | undefined, number | undefined, number | undefined] | undefined {
        // The natural width, height and aspect ratio of the image as it is shown, in CSS pixels.
        const image: ImageSize | undefined = this.size(href, available);
        if (image === undefined) {
            return undefined;
        }
        const [, , across, down]: ImageRegion = this.portion(href);
        let width: number | undefined = image.width === undefined ? undefined : image.width * across;
        let height: number | undefined = image.height === undefined ? undefined : image.height * down;
        if (image.raster && width !== undefined && height !== undefined) {
            // CSS Images 4 §4.1: image-resolution gives the density of a raster image, from-image the one that the image
            // itself tells, and 1dppx is the initial value; §2.4: the resolution of an image-set() option overrides them.
            const resolution: CssValue | undefined = values["image-resolution"];
            let dots: number = 1;
            let fromImage: boolean = false;
            let snap: boolean = false;
            if (resolution !== undefined) {
                for (const item of resolution.kind === "list" ? resolution.items : [resolution]) {
                    fromImage = fromImage || (item.kind === "ident" && item.lower === "from-image");
                    snap = snap || (item.kind === "ident" && item.lower === "snap");
                    dots = item.kind === "dimension" ? this.units.toCanonical(item.value, item.unit.toLowerCase()) ?? 1 : dots;
                }
            }
            // §6.1: snap rounds the resolution, the specified one or the image's own, to a whole number of device pixels, which in a PDF are CSS pixels.
            const used: (value: number) => number = (value: number): number => snap ? this.snapped(value) : value;
            width /= density ?? used(fromImage && image.density !== undefined ? image.density[0] : dots);
            height /= density ?? used(fromImage && image.density !== undefined ? image.density[1] : dots);
        }
        // CSS Viewport 1 (Editor's Draft) §4: zoom "multiplies the natural size of all replaced elements".
        if (zoom !== 1) {
            width = width === undefined ? undefined : width * zoom;
            height = height === undefined ? undefined : height * zoom;
        }
        // CSS Images 3 §5.1: from-image, the initial value, turns the image as its metadata says, a quarter turn swapping the
        // two dimensions; an angle or flip "only applies to content images" and decorative ones behave as from-image.
        const orientation: CssValue | undefined = values["image-orientation"];
        const angle: CssValue | undefined = orientation === undefined ? undefined : (orientation.kind === "list" ? orientation.items[0] : orientation);
        const quarter: boolean = angle !== undefined && angle.kind === "dimension" && Math.round(angle.value / 90) % 2 !== 0;
        const turned: boolean = angle === undefined || (angle.kind === "ident" && angle.lower === "from-image") || (decorative && !(angle.kind === "ident" && angle.lower === "none"))
            ? image.turned : quarter;
        // An image that gives no ratio has none, such as a formula, whose size is not a shape to keep; the others keep the ratio
        // of the sizes above, which the densities of its two axes can change.
        let ratio: number | undefined = image.ratio !== undefined && width !== undefined && height !== undefined && height > 0 ? width / height
            : (image.ratio === undefined ? undefined : image.ratio * across / down);
        if (turned) {
            const swapped: number | undefined = width;
            width = height;
            height = swapped;
            ratio = ratio === undefined || ratio === 0 ? undefined : 1 / ratio;
        }
        // CSS Images 3 §4.1: an object with "a degenerate natural aspect ratio" "is treated as having no natural aspect ratio".
        if (ratio !== undefined && (!(ratio > 0) || !Number.isFinite(ratio))) {
            ratio = undefined;
        }
        const inner: readonly [number, number] | undefined = this.internalSize(href, values["frame-sizing"]);
        if (inner !== undefined) {
            // CSS Sizing 4 §5.3: the intrinsic size takes the dimension that frame-sizing names from the internal layout intrinsic size; the
            // other dimension is determined normally, and logical directions follow the writing mode of the element.
            const sizing: CssValue = values["frame-sizing"];
            const keyword: string = sizing.kind === "ident" ? sizing.lower : "";
            const mode: CssValue | undefined = values["writing-mode"];
            const vertical: boolean = mode !== undefined && mode.kind === "ident" && !mode.lower.startsWith("horizontal");
            const horizontal: boolean = keyword === "content-width" || (keyword === "content-inline-size" && !vertical) || (keyword === "content-block-size" && vertical);
            if (horizontal) {
                width = inner[0] * zoom;
            } else {
                height = inner[1] * zoom;
            }
        }
        return [width, height, ratio];
    }

    private internalSize(href: string, sizing: CssValue | undefined): readonly [number, number] | undefined {
        if (sizing === undefined || sizing.kind !== "ident" || !sizing.lower.startsWith("content-")) {
            return undefined;
        }
        let found: readonly [number, number] | undefined;
        if (href.startsWith(ELEMENT_SCHEME)) {
            return this.format(href)?.content?.(NO_READ, href);
        }
        this.reading(href, (read: ImageReader) => {
            found = this.recognized(href, read)?.content?.(read, href);
        });
        return found;
    }

    private snapped(dppx: number): number {
        // CSS Images 4 §6.1: the nearest resolution that maps one image pixel to a whole number of device pixels; above 1dppx that is
        // a whole number of image pixels to a device pixel (300dpi gives 3dppx), below it a whole number of device pixels to an image pixel.
        if (!(dppx > 0) || !Number.isFinite(dppx)) {
            return dppx;
        }
        return dppx >= 1 ? Math.round(dppx) : 1 / Math.round(1 / dppx);
    }

    unclipped(href: string): boolean {
        return this.format(href)?.unclipped?.(href) === true;
    }

    image(href: string, drawing: ImageDrawing): ImageResource | undefined {
        const format: ImageFormat | undefined = this.format(href);
        if (format === undefined) {
            return this.found.get(href) === null ? this.placeholder(href) : undefined;
        }
        const key: string = href + "#" + format.key(drawing, href);
        const known: ImageResource | null | undefined = this.resources.get(key);
        if (known !== undefined) {
            return known ?? undefined;
        }
        const data: Buffer | undefined = this.bytes(href);
        const resource: ImageResource | undefined = data === undefined ? undefined : format.draw({ ...drawing, href, data });
        if (data === undefined) {
            this.report(href, "cannot be read" + this.remote.failure(href));
        }
        this.resources.set(key, resource ?? null);
        return resource;
    }

    samples(href: string): readonly [ImageSamples, ColorSpaceResource] | undefined {
        const format: ImageFormat | undefined = this.format(href);
        if (format === undefined) {
            return this.found.get(href) === null ? this.placeholderSamples(href) : undefined;
        }
        const data: Buffer | undefined = this.bytes(href);
        if (data === undefined) {
            this.report(href, "cannot be read" + this.remote.failure(href));
        }
        return data === undefined ? undefined : format.samples(href, data);
    }

    alpha(href: string): ImageAlpha | undefined {
        const whole: ImageAlpha | undefined = this.wholeAlpha(href);
        const [left, top, across, down]: ImageRegion = this.portion(href);
        if (whole === undefined || (across === 1 && down === 1)) {
            return whole;
        }
        const x: number = Math.min(whole.width - 1, Math.floor(left * whole.width));
        const y: number = Math.min(whole.height - 1, Math.floor(top * whole.height));
        const width: number = Math.max(1, Math.min(whole.width - x, Math.round(across * whole.width)));
        const height: number = Math.max(1, Math.min(whole.height - y, Math.round(down * whole.height)));
        if (whole.alpha === undefined) {
            return { width, height, bits: whole.bits };
        }
        const bytes: number = whole.bits / 8;
        const alpha: Buffer = Buffer.alloc(width * height * bytes);
        for (let row: number = 0; row < height; row++) {
            const from: number = ((y + row) * whole.width + x) * bytes;
            whole.alpha.copy(alpha, row * width * bytes, from, from + width * bytes);
        }
        return { width, height, bits: whole.bits, alpha };
    }

    private wholeAlpha(href: string): ImageAlpha | undefined {
        const format: ImageFormat | undefined = this.format(href);
        if (format === undefined) {
            return this.found.get(href) === null ? this.placeholderAlpha(href) : undefined;
        }
        const data: Buffer | undefined = this.bytes(href);
        if (data === undefined) {
            this.report(href, "cannot be read" + this.remote.failure(href));
        }
        return data === undefined ? undefined : format.alpha(href, data);
    }

    placeholder(href: string): ImageResource {
        const [width, height]: readonly [number, number] = this.placeholderSize(href);
        return this.written(PLACEHOLDER_KEY + width + "x" + height, (): ImageResource => {
            const [samples, space]: readonly [ImageSamples, ColorSpaceResource] = this.placeholderSamples(href);
            return this.write(samples, space, false);
        });
    }

    placeholderSamples(href: string): readonly [ImageSamples, ColorSpaceResource] {
        // A part of an image is cut from its samples, so they have the size of the image they stand for.
        const [width, height]: readonly [number, number] = this.placeholderSize(href);
        return [{ width, height, bits: 8, channels: 1, pixels: Buffer.alloc(width * height, PLACEHOLDER_GRAY) }, PdfColorSpaces.GRAY];
    }

    placeholderAlpha(href: string): ImageAlpha {
        const [width, height]: readonly [number, number] = this.placeholderSize(href);
        return { width, height, bits: 8 };
    }

    private placeholderSize(href: string): readonly [number, number] {
        const size: ImageSize | undefined = this.size(href);
        return [Math.max(1, Math.round(size?.width ?? DEFAULT_WIDTH)), Math.max(1, Math.round(size?.height ?? DEFAULT_HEIGHT))];
    }

    bytes(href: string): Buffer | undefined {
        const provided: (() => Buffer) | undefined = this.provided.get(href);
        if (provided !== undefined) {
            return provided();
        }
        if (href.startsWith(ELEMENT_SCHEME)) {
            return this.sources.has(href) ? NO_BYTES : undefined;
        }
        if (href.startsWith(DATA_SCHEME)) {
            return this.dataBytes(href);
        }
        if (href.startsWith("http:") || href.startsWith("https:")) {
            return this.remote.retrieveBytes(href);
        }
        try {
            return readFileSync(href.startsWith("file:") ? fileURLToPath(href) : this.parameters.without(href));
        } catch {
            return undefined;
        }
    }

    written(key: string, create: () => ImageResource): ImageResource {
        const known: ImageResource | null | undefined = this.resources.get(key);
        if (known !== undefined && known !== null) {
            return known;
        }
        const resource: ImageResource = create();
        this.resources.set(key, resource);
        return resource;
    }

    write(image: ImageSamples, space: ColorSpaceResource, interpolate: boolean): ImageResource {
        // ISO 32000-2 §11.6.5.2: an alpha channel is a soft-mask image of DeviceGray samples, of the same size as the image.
        const hint: string = interpolate ? " /Interpolate true" : "";
        let mask: string = "";
        if (image.alpha !== undefined) {
            const alpha: number = this.document.file.addStream("/Type /XObject /Subtype /Image /Width " + image.width + " /Height " + image.height
                + " /ColorSpace /DeviceGray /BitsPerComponent " + image.bits + hint, image.alpha, true);
            mask = " /SMask " + this.syntax.reference(alpha);
        }
        const object: number = this.document.file.addStream("/Type /XObject /Subtype /Image /Width " + image.width + " /Height " + image.height + " /ColorSpace "
            + space.value + " /BitsPerComponent " + image.bits + hint + mask, image.pixels, true);
        return { key: "Im" + object, object, width: image.width, height: image.height };
    }

    interpolates(rendering: string): boolean {
        // CSS Images 3 §5.2: crisp-edges "does not blur edges or blend colors from the source image", and optimizeSpeed is
        // treated as crisp-edges; ISO 32000-2 §8.9.5.3: Interpolate is the hint to smooth the other values.
        return rendering !== "crisp-edges" && rendering !== "optimizespeed";
    }

    multiple(rendering: string, target: readonly [number, number], natural: readonly [number, number]): readonly [number, number] {
        // CSS Images 3 §5.2: for pixelated, "For each axis independently, first determine the integer multiple of its natural
        // size that puts it closest to the target size and is greater than zero."
        if (rendering !== "pixelated") {
            return NO_MULTIPLE;
        }
        const along: (axis: number) => number = (axis: number): number => natural[axis] > 0 ? Math.max(1, Math.round(target[axis] / natural[axis])) : 1;
        return [along(0), along(1)];
    }

    rasterKey(drawing: ImageDrawing): string {
        if (!this.interpolates(drawing.rendering)) {
            return "nearest";
        }
        return drawing.multiple[0] === 1 && drawing.multiple[1] === 1 ? "" : drawing.multiple[0] + "x" + drawing.multiple[1];
    }

    isMultiple(drawing: ImageDrawing): boolean {
        return drawing.multiple[0] !== 1 || drawing.multiple[1] !== 1;
    }

    repeated(image: ImageSamples, multiple: readonly [number, number]): ImageSamples {
        // CSS Images 3 §5.2: the first step of pixelated scales the image to the multiple "using nearest neighbor".
        const [across, down]: readonly [number, number] = multiple;
        const bytes: number = image.bits / 8;
        const width: number = image.width * across;
        const height: number = image.height * down;
        const pixels: Buffer = Buffer.alloc(width * height * image.channels * bytes);
        const alpha: Buffer | undefined = image.alpha === undefined ? undefined : Buffer.alloc(width * height * bytes);
        const pixelBytes: number = image.channels * bytes;
        for (let row: number = 0; row < height; row++) {
            const source: number = Math.floor(row / down) * image.width;
            for (let column: number = 0; column < width; column++) {
                const from: number = source + Math.floor(column / across);
                const to: number = row * width + column;
                image.pixels.copy(pixels, to * pixelBytes, from * pixelBytes, (from + 1) * pixelBytes);
                if (alpha !== undefined && image.alpha !== undefined) {
                    image.alpha.copy(alpha, to * bytes, from * bytes, (from + 1) * bytes);
                }
            }
        }
        const result: ImageSamples = { width, height, channels: image.channels, bits: image.bits, pixels };
        if (alpha !== undefined) {
            result.alpha = alpha;
        }
        return result;
    }

    rasterSize(turned: boolean, width?: number, height?: number, density?: readonly [number, number]): ImageSize | undefined {
        if (width === undefined || height === undefined || width <= 0 || height <= 0) {
            return undefined;
        }
        const size: ImageSize = { width, height, ratio: width / height, turned, raster: true };
        if (density !== undefined) {
            size.density = density;
        }
        return size;
    }

    report(href: string, problem: string): void {
        const message: string = "The image " + this.named(href) + " " + problem;
        if (!this.diagnostics.includes(message)) {
            this.diagnostics.push(message);
        }
    }

    unsupported(href: string, code: string): void {
        this.report(href, "needs " + code + ", which is not implemented, so a gray rectangle stands for it");
    }

    private dataBytes(href: string): Buffer | undefined {
        // Fetch §6: the body after the first comma, without the fragment, percent-decoded, and base64-decoded when the type
        // ends in ";base64"; Infra §7: forgiving-base64 fails on a length of 4n + 1 or a character outside the alphabet.
        const hash: number = href.indexOf("#");
        const input: string = href.substring(DATA_SCHEME.length, hash < 0 ? href.length : hash);
        const comma: number = input.indexOf(",");
        if (comma < 0) {
            return undefined;
        }
        const body: Buffer = BaseUrls.percentDecoded(input.substring(comma + 1));
        if (!BASE64_TYPE.test(input.substring(0, comma))) {
            return body;
        }
        let data: string = body.toString("latin1").replace(ASCII_WHITE_SPACE, "");
        if (data.length % 4 === 0) {
            data = data.replace(BASE64_PADDING, "");
        }
        return data.length % 4 === 1 || !BASE64_CHARACTERS.test(data) ? undefined : Buffer.from(data, "base64");
    }

    private named(href: string): string {
        return href.startsWith(DATA_SCHEME) ? "given as a data URL" : href;
    }

    private recognized(href: string, read: ImageReader): ImageFormat | undefined {
        const known: Registration | null | undefined = this.found.get(href);
        if (known !== undefined) {
            return known === null ? undefined : this.instance(known);
        }
        const registration: Registration | undefined = this.formats.find((candidate: Registration) => candidate.accepts(read, href));
        if (registration === undefined) {
            this.report(href, "is not in an image format that CSSPager reads");
        }
        this.found.set(href, registration ?? null);
        return registration === undefined ? undefined : this.instance(registration);
    }

    private instance(registration: Registration): ImageFormat {
        if (registration.format === undefined) {
            registration.format = registration.create();
        }
        return registration.format;
    }

    private reading(href: string, use: (read: ImageReader) => void): void {
        if (this.provided.has(href) || href.startsWith(DATA_SCHEME) || href.startsWith("http:") || href.startsWith("https:")) {
            const data: Buffer | undefined = this.bytes(href);
            if (data === undefined) {
                this.report(href, "cannot be read" + this.remote.failure(href));
                return;
            }
            use((position: number, length: number) => data.subarray(position, position + length));
            return;
        }
        let descriptor: number | undefined;
        try {
            descriptor = openSync(href.startsWith("file:") ? fileURLToPath(href) : this.parameters.without(href), "r");
            // A directory opens, and only reading it fails.
            readSync(descriptor, Buffer.alloc(1), 0, 1, 0);
        } catch {
            if (descriptor !== undefined) {
                closeSync(descriptor);
            }
            this.report(href, "cannot be read" + this.remote.failure(href));
            return;
        }
        const file: number = descriptor;
        try {
            use((position: number, length: number) => {
                const buffer: Buffer = Buffer.alloc(length);
                return buffer.subarray(0, readSync(file, buffer, 0, length, position));
            });
        } finally {
            closeSync(file);
        }
    }
}
