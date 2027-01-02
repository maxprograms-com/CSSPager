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

import type { XMLElement } from "typesxml";
import { LinkParameters } from "../css/LinkParameters.js";
import { ColorSpaces } from "../css/values/ColorSpaces.js";
import type { ColorValue, CssValue } from "../css/values/CssValue.js";
import type { StrokeStyle } from "../geometry/PathGeometry.js";
import { PathGeometry } from "../geometry/PathGeometry.js";
import type { ImageAlpha, ImageFormats, ImageSamples, ImageSize } from "../images/ImageFormats.js";
import { BoxSizes } from "../layout/BoxSizes.js";
import type { BoxFragment } from "../layout/Fragment.js";
import type { Coverage } from "../raster/AlphaRenderer.js";
import { AlphaRenderer } from "../raster/AlphaRenderer.js";
import { LuminanceMasks } from "../raster/LuminanceMasks.js";
import type { PhysicalSides } from "../paint/BorderPainter.js";
import { ClipRectangle } from "../paint/ClipRectangle.js";
import { BorderImagePainter, type BorderImage } from "../paint/BorderImagePainter.js";
import type { ColorOutput, PdfColor } from "../paint/ColorOutput.js";
import type { ImageMarks, TileLayer } from "../paint/ImagePainter.js";
import { ImagePainter } from "../paint/ImagePainter.js";
import { BaseUrls } from "../pdf/BaseUrls.js";
import type { ColorProfiles } from "../pdf/ColorProfiles.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import type { Rectangle } from "../pdf/PageCanvas.js";
import type { ColorSpaceResource } from "../writer/PdfColorSpaces.js";
import { PdfColorSpaces } from "../writer/PdfColorSpaces.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { ImageResource, PageRectangle } from "../writer/PdfPage.js";
import { PdfPage } from "../writer/PdfPage.js";
import type { ColorStop, PdfShadings, ShadingRepeat, ShadingResource } from "../writer/PdfShadings.js";
import { PdfSyntax } from "../writer/PdfSyntax.js";
import type { KnockoutPoint } from "./MarkerKnockout.js";
import { MarkerKnockout } from "./MarkerKnockout.js";
import { MotionPath } from "./MotionPath.js";
import type { MotionFrame, Placement } from "./MotionPath.js";
import type { Box, Facet, Homography, Matrix, Matrix4, SvgPath } from "./SvgGeometry.js";
import { SvgGeometry } from "./SvgGeometry.js";
import { SvgElementImages } from "./SvgElementImages.js";
import { SvgFilter } from "./SvgFilter.js";
import type { ForeignLayout, ForeignSource } from "./SvgForeignContent.js";
import type { SvgImage } from "./SvgImage.js";
import type { SvgNode, SvgStyles } from "./SvgStyles.js";
import { SvgText } from "./SvgText.js";

const NEVER_RENDERED: ReadonlySet<string> = new Set<string>(["clipPath", "defs", "desc", "linearGradient", "marker", "mask", "metadata", "pattern", "radialGradient",
    "script", "style", "title", "symbol", "filter", "view"]);
const SHAPES: ReadonlySet<string> = new Set<string>(["rect", "circle", "ellipse", "line", "polyline", "polygon", "path"]);
const DESCRIPTIVE: ReadonlySet<string> = new Set<string>(["desc", "title", "metadata"]);
const CLIPPING_OVERFLOW: ReadonlySet<string> = new Set<string>(["hidden", "scroll", "clip"]);
const CAPS: Readonly<Record<string, number>> = { butt: 0, round: 1, square: 2 };
const JOINS: Readonly<Record<string, number>> = { miter: 0, round: 1, bevel: 2 };
const OUTSIDE: number = 1e6;
const BLEND_MODES: Readonly<Record<string, string>> = {
    normal: "Normal", multiply: "Multiply", screen: "Screen", overlay: "Overlay", darken: "Darken", lighten: "Lighten", "color-dodge": "ColorDodge",
    "color-burn": "ColorBurn", "hard-light": "HardLight", "soft-light": "SoftLight", difference: "Difference", exclusion: "Exclusion", hue: "Hue",
    saturation: "Saturation", color: "Color", luminosity: "Luminosity"
};
const MASK_OPERATORS: Readonly<Record<string, string>> = { add: "Screen", intersect: "Multiply", exclude: "Exclusion" };
const REFERENCE_KEYWORDS: Readonly<Record<string, number>> = { left: 0, top: 0, center: 0.5, right: 1, bottom: 1 };
const FLAT_TRANSFORMS: ReadonlySet<string> = new Set<string>(["clipPath", "linearGradient", "radialGradient", "pattern"]);
const FLATNESS: number = 0.05;
const MITER_LIMIT: number = 4;
const FINEST_PIXEL: number = 96 / 600;
const LARGEST_IMAGE: number = 4096 * 4096;
const MAX_TAPS: number = 16;
const NEAREST_RENDERING: ReadonlySet<string> = new Set<string>(["crisp-edges", "optimizespeed"]);

const DEFAULT_VIEWPORT: readonly [number, number] = [300, 150];
const CONTAINERS: ReadonlySet<string> = new Set<string>(["svg", "g", "a", "switch"]);
const RENDERABLE: ReadonlySet<string> = new Set<string>([...CONTAINERS, ...SHAPES, "use", "image", "text", "foreignObject"]);
const EFFECT_ELEMENTS: ReadonlySet<string> = new Set<string>([...SHAPES, "use", "image", "text", "foreignObject"]);
const STACKING_PROPERTIES: ReadonlyArray<string> = ["clip-path", "mask", "mask-image", "mask-border", "mask-border-source", "filter", "transform", "translate",
    "rotate", "scale", "offset-path", "perspective"];
const REFERRING_PROPERTIES: ReadonlyArray<string> = ["mask-image", "mask", "mask-border-source", "clip-path", "fill", "stroke", "fill-image", "stroke-image",
    "marker-start", "marker-mid", "marker-end"];
const PAINT_SERVERS: ReadonlySet<string> = new Set<string>(["linearGradient", "radialGradient", "pattern"]);
const REFERRING_ELEMENTS: ReadonlySet<string> = new Set<string>(["use", "pattern", "linearGradient", "radialGradient", "textPath"]);

const KNOCKOUT_REACH: number = 100000;
const LENGTH_TOLERANCE: number = 1e-6;

type MarkerTarget = readonly [XMLElement, SvgStyles];

type MarkerVisit = (target: MarkerTarget, vertex: readonly [number, number, number], start: boolean) => void;

interface MarkerPlacement {
    matrix: Matrix;
    fit: Matrix;
    width: number;
    height: number;
    anchor: Matrix;
    scale: number;
    backward: boolean;
    viewport: readonly [number, number];
}

export interface ForeignObject {
    element: XMLElement;
    style: ComputedStyle;
    box: Box;
    uses: ReadonlyArray<XMLElement>;
}

interface ElementPlace {
    node: SvgNode;
    style: ComputedStyle;
    parent: ComputedStyle;
    viewport: readonly [number, number];
    scale: readonly [number, number];
}

type Plane = readonly [() => void, Box, Matrix4];

type Space = readonly [Array<Plane | undefined>, Matrix4, boolean];

type State = readonly [SvgStyles, number, number, ComputedStyle | undefined, Box | undefined, ReadonlySet<XMLElement>];

export class SvgPainter {

    styles!: SvgStyles;
    pdf!: PdfPage;
    width: number = 0;
    height: number = 0;
    private ctm: Matrix = SvgGeometry.IDENTITY;
    private base: Matrix = SvgGeometry.IDENTITY;
    private origin: Matrix = SvgGeometry.IDENTITY;
    private toHost: Matrix = SvgGeometry.IDENTITY;
    private area: Box = [0, 0, 0, 0];
    private scale: number = 1;
    private space?: Space;
    private projection?: Homography;
    private untransformed?: XMLElement;
    private collecting: boolean = false;
    private growth: number = 0;
    private links: Array<readonly [PageRectangle, string, boolean]> = [];
    private destinations: Array<readonly [string, number, number]> = [];
    private fragments: ReadonlyMap<string, BoxFragment> = new Map<string, BoxFragment>();
    private uses: Array<XMLElement> = [];
    private readonly numbers: WeakMap<XMLElement, number> = new WeakMap<XMLElement, number>();
    private numbered: number = 0;
    private formHeight: number = 0;
    private quiet: number = 0;
    private tiling?: () => void;
    private readonly syntax: PdfSyntax = new PdfSyntax();
    private context?: ComputedStyle;
    private contextBox?: Box;
    private readonly document: PdfDocument;
    private readonly formats: ImageFormats;
    private colors: ColorOutput;
    private readonly images: SvgImage;
    private readonly geometry: SvgGeometry = new SvgGeometry();
    private readonly motion: MotionPath = new MotionPath();
    private readonly parameters: LinkParameters = new LinkParameters();
    private readonly text: SvgText;
    private readonly filter: SvgFilter;
    private readonly luminance: LuminanceMasks;
    private readonly spaces: ColorSpaces = new ColorSpaces();
    private maskPainter?: ImagePainter;
    private readonly sizes: BoxSizes = new BoxSizes(() => undefined);
    private readonly active: Set<XMLElement> = new Set<XMLElement>();
    private readonly hosts: Map<XMLElement, readonly [SvgNode, ComputedStyle, SvgStyles, Matrix]> = new Map<XMLElement, readonly [SvgNode, ComputedStyle, SvgStyles, Matrix]>();
    private readonly viewports: WeakMap<XMLElement, Box> = new WeakMap<XMLElement, Box>();
    private drawnSize: readonly [number, number] = [0, 0];

    constructor(document: PdfDocument, formats: ImageFormats, colors: ColorOutput, images: SvgImage) {
        this.document = document;
        this.formats = formats;
        this.colors = colors;
        this.images = images;
        this.text = new SvgText(document, formats, colors, this);
        this.filter = new SvgFilter(formats, this);
        this.luminance = new LuminanceMasks(document, formats);
    }

    paint(styles: SvgStyles, pdf: PdfPage, width: number, height: number, scale: number, reach: Box = [0, 0, width, height],
        foreign: ReadonlyArray<BoxFragment> = []): ImageMarks {
        // The fragments of the document are in the order that foreignObjects gives its elements.
        const fragments: Map<string, BoxFragment> = new Map<string, BoxFragment>();
        if (foreign.length > 0) {
            this.foreignObjects(styles, width, height).forEach((object: ForeignObject, index: number) => {
                if (index < foreign.length) {
                    fragments.set(this.instanceKey(object.uses, object.element), foreign[index]);
                }
            });
        }
        // SVG 2 §8.4: the initial user space has its origin at the top left with y down, in a form drawn upside down; an
        // image inside another one gives the painter back to the outer image when it is drawn.
        styles.setViewport(width, height);
        const node: SvgNode = styles.rootNode();
        const style: ComputedStyle = styles.style(node);
        const saved: readonly [number, Array<readonly [PageRectangle, string, boolean]>, number, number, Matrix, Matrix, Matrix] =
            [this.scale, this.links, this.formHeight, this.quiet, this.ctm, this.origin, this.toHost];
        const outer: readonly [ReadonlyMap<string, BoxFragment>, Array<readonly [string, number, number]>, Array<XMLElement>] =
            [this.fragments, this.destinations, this.uses];
        this.fragments = fragments;
        this.uses = [];
        this.destinations = [];
        this.scale = scale;
        this.links = [];
        this.formHeight = height;
        this.quiet = 0;
        this.ctm = SvgGeometry.IDENTITY;
        this.origin = SvgGeometry.IDENTITY;
        this.toHost = [1, 0, 0, -1, 0, height];
        const drawn: readonly [number, number] = this.drawnSize;
        this.drawnSize = [width, height];
        try {
            if (!styles.isEmbedded() && !this.images.foreign.prepared(styles) && this.hasForeign(styles, styles.root)) {
                this.images.foreign.prepare(styles, this.foreignObjects(styles, width, height).map((object: ForeignObject): ForeignSource =>
                    ({ element: object.element, style: object.style, key: this.instanceKey(object.uses, object.element) })));
            }
            this.withProfiles(styles, () => this.inDocument(styles, width, height, undefined, undefined, () => this.drawIn(pdf, [1, 0, 0, -1, 0, height], this.geometry.transformBox([1, 0, 0, -1, 0, height], reach), () =>
                this.effects(node, style, SvgGeometry.IDENTITY, () => this.viewport(node, style, [0, 0, width, height], undefined)), SvgGeometry.IDENTITY)));
            return { links: this.links, destinations: this.destinations };
        } finally {
            [this.scale, this.links, this.formHeight, this.quiet, this.ctm, this.origin, this.toHost] = saved;
            [this.fragments, this.destinations, this.uses] = outer;
            this.drawnSize = drawn;
        }
    }

    foreignObjects(styles: SvgStyles, width: number, height: number): ReadonlyArray<ForeignObject> {
        // A box is built for each entry before the size of the viewport is known, so only the rectangles may depend on the size.
        const found: Array<ForeignObject> = [];
        styles.setViewport(width, height);
        const node: SvgNode = styles.rootNode();
        const style: ComputedStyle = styles.style(node);
        this.inDocument(styles, width, height, undefined, undefined, () => this.foreignViewport(node, style, [0, 0, width, height], undefined, [], found));
        return found;
    }

    private hasForeign(styles: SvgStyles, element: XMLElement): boolean {
        return element.getChildren().some((child: XMLElement) => styles.isSvg(child, "foreignObject") || this.hasForeign(styles, child));
    }

    private foreignViewport(node: SvgNode, style: ComputedStyle, box: Box, reference: readonly [number | undefined, number | undefined] | undefined,
        uses: ReadonlyArray<XMLElement>, found: Array<ForeignObject>): void {
        const placement: readonly [Matrix, number, number] | undefined = this.placement(node.element, box, reference);
        this.inDocument(this.styles, placement?.[1] ?? 0, placement?.[2] ?? 0, undefined, undefined, () => this.foreignChildren(node, style, uses, found));
    }

    private foreignChildren(node: SvgNode, style: ComputedStyle, uses: ReadonlyArray<XMLElement>, found: Array<ForeignObject>): void {
        const first: boolean = this.styles.localName(node.element) === "switch";
        for (const element of node.element.getChildren()) {
            if (first && !(this.styles.isSvg(element) && this.passes(element))) {
                continue;
            }
            this.foreignElement({ element, parent: node }, style, uses, found);
            if (first) {
                return;
            }
        }
    }

    private foreignElement(node: SvgNode, parent: ComputedStyle, uses: ReadonlyArray<XMLElement>, found: Array<ForeignObject>): void {
        const styles: SvgStyles = this.styles;
        if (!styles.isSvg(node.element) || !this.passes(node.element)) {
            return;
        }
        const name: string = styles.localName(node.element);
        if (NEVER_RENDERED.has(name)) {
            return;
        }
        const style: ComputedStyle = styles.style(node, parent);
        if (this.keyword(style.values["display"]) === "none" || this.keyword(style.values["visibility"]) === "force-hidden") {
            return;
        }
        if (name === "use") {
            this.foreignInstance(node, style, uses, found);
        } else if (name === "foreignObject" && !this.boxless(style)) {
            found.push({ element: node.element, style, box: this.positioningRectangle(style), uses });
        } else if (name === "svg" && !this.boxless(style)) {
            this.foreignViewport(node, style, this.rectangle(style), undefined, uses, found);
        } else if (CONTAINERS.has(name)) {
            this.foreignChildren(node, style, uses, found);
        }
    }

    private foreignInstance(node: SvgNode, style: ComputedStyle, uses: ReadonlyArray<XMLElement>, found: Array<ForeignObject>): void {
        // An instance of an element of another file is laid out as content of that file, when it is drawn.
        const target: readonly [XMLElement, SvgStyles] | undefined = this.target(node.element);
        if (target === undefined || target[1] !== this.styles || this.active.has(target[0]) || !this.styles.isSvg(target[0])) {
            return;
        }
        for (let ancestor: SvgNode | undefined = node; ancestor !== undefined; ancestor = ancestor.parent) {
            if (ancestor.element === target[0]) {
                return;
            }
        }
        const instance: SvgNode = { element: target[0] };
        const name: string = this.styles.localName(target[0]);
        const chain: ReadonlyArray<XMLElement> = [...uses, node.element];
        this.guarded(target[0], () => {
            if (name !== "symbol" && name !== "svg") {
                this.foreignElement(instance, style, chain, found);
                return;
            }
            const instanceStyle: ComputedStyle = this.styles.style(instance, style);
            const size: readonly [number, number] = [this.styles.pixels(style.values["width"], this.width), this.styles.pixels(style.values["height"], this.height)];
            const [box, reference]: readonly [Box, readonly [number | undefined, number | undefined] | undefined] = this.usedViewport(instance, instanceStyle, style, size);
            this.foreignViewport(instance, instanceStyle, box, reference, chain, found);
        });
    }

    private instanceKey(uses: ReadonlyArray<XMLElement>, element: XMLElement): string {
        let key: string = "";
        for (const current of [...uses, element]) {
            let number: number | undefined = this.numbers.get(current);
            if (number === undefined) {
                number = this.numbered++;
                this.numbers.set(current, number);
            }
            key += number + " ";
        }
        return key;
    }

    private positioningRectangle(style: ComputedStyle): Box {
        // SVG 2 §12.2: an auto width or height of a foreignObject is zero, which disables its rendering.
        const box: Box = this.rectangle(style);
        return [box[0], box[1], this.keyword(style.values["width"]) === "auto" ? 0 : box[2], this.keyword(style.values["height"]) === "auto" ? 0 : box[3]];
    }

    private foreignObject(node: SvgNode, style: ComputedStyle): void {
        const [x, y, width, height]: Box = this.positioningRectangle(style);
        if (!(width > 0) || !(height > 0) || this.collecting) {
            return;
        }
        const key: string = this.instanceKey(this.uses, node.element);
        const fragment: BoxFragment | undefined = this.fragments.get(key);
        const laid: ForeignLayout | undefined = fragment !== undefined ? this.images.foreign.documentLayout(this.styles, fragment)
            : this.images.foreign.layout(this.styles, node.element, key, style, width, height, this.drawnSize);
        if (laid === undefined) {
            return;
        }
        this.pdf.content.save();
        if (!this.clips(style) || this.clipTo(this.geometry.rectangle(x, y, width, height, 0, 0))) {
            this.withinClip(style, [x, y, width, height], () => this.transformed([1, 0, 0, 1, x, y], () => this.foreignBoxes(laid)));
        }
        this.pdf.content.restore();
    }

    private withinClip(style: ComputedStyle, viewport: Box, draw: () => void): void {
        // CSS Masking 1 appendix A: in SVG clip applies to the elements that establish a viewport, to pattern and to mask.
        const found: [number, number, number, number] | undefined = ClipRectangle.of(style.values["clip"], viewport[2], viewport[3],
            (length: CssValue): number => this.styles.pixels(length, 0));
        if (found === undefined) {
            draw();
            return;
        }
        this.pdf.content.save();
        if (found[2] > 0 && found[3] > 0 && this.clipTo(this.geometry.rectangle(viewport[0] + found[0], viewport[1] + found[1], found[2], found[3], 0, 0))) {
            draw();
        }
        this.pdf.content.restore();
    }

    private foreignBoxes(laid: ForeignLayout): void {
        const base: Matrix = this.imageMatrix();
        const projection: Homography | undefined = this.projection;
        let marks: ImageMarks = { links: [], destinations: [] };
        this.apart(() => {
            marks = this.images.foreign.paint(laid, this.pdf, base, projection);
        });
        if (this.quiet > 0) {
            return;
        }
        for (const [area, name, internal] of marks.links) {
            this.addArea([area.x, area.y, area.width, area.height], name, internal);
        }
        for (const [name, x, y] of marks.destinations) {
            const mapped: Box | undefined = this.formBox([x, y, LENGTH_TOLERANCE, LENGTH_TOLERANCE]);
            if (mapped !== undefined) {
                this.destinations.push([name, mapped[0], this.formHeight - mapped[1] - mapped[3]]);
            }
        }
    }

    private withProfiles(styles: SvgStyles, run: () => void): void {
        // CSS Color 5 §5.3: a @color-profile rule names a profile for the style sheet that holds it, so those of an image serve
        // its own colors and hide those of the document with the same name.
        const profiles: ColorProfiles | undefined = styles.profiles();
        if (profiles === undefined) {
            run();
            return;
        }
        const saved: ColorOutput = this.colors;
        this.useColors(saved.extend(profiles));
        for (const message of this.colors.diagnostics()) {
            this.images.diagnose(message);
        }
        try {
            run();
        } finally {
            this.useColors(saved);
        }
    }

    private useColors(colors: ColorOutput): void {
        this.colors = colors;
        this.text.useColors(colors);
        delete this.maskPainter;
    }

    glyph(styles: SvgStyles, pdf: PdfPage, element: XMLElement, size: number, scale: number, ctm: Matrix, growth: number): Box | undefined {
        // OpenType SVG: the element is rendered "according to SVG's <use> tag behavior", in an initial viewport of the em square
        // that "must not be clipped"; CSS Fonts 4 §2.8: a synthesized bold glyph has a thin stroke around each shape it paints.
        styles.setViewport(size, size);
        const node: SvgNode = styles.rootNode();
        const style: ComputedStyle = styles.style(node);
        const saved: readonly [number, Array<readonly [PageRectangle, string, boolean]>, number, number, Matrix, Matrix, Matrix] =
            [this.scale, this.links, this.formHeight, this.quiet, this.ctm, this.origin, this.toHost];
        // The initial viewport of a glyph is its em square, which ctm places.
        this.toHost = this.geometry.invert(ctm) ?? SvgGeometry.IDENTITY;
        const savedGrowth: number = this.growth;
        this.growth = growth;
        this.scale = scale;
        this.links = [];
        this.formHeight = size;
        this.quiet = 1;
        this.ctm = SvgGeometry.IDENTITY;
        this.origin = SvgGeometry.IDENTITY;
        let ink: Box | undefined;
        try {
            this.withProfiles(styles, () => this.inDocument(styles, size, size, undefined, undefined, () => this.drawIn(pdf, ctm, [0, 0, size, size], () => {
                const placement: readonly [Matrix, number, number] | undefined = this.placement(node.element, this.rectangle(style), undefined);
                if (placement === undefined) {
                    return;
                }
                this.transformed(placement[0], () => this.inDocument(styles, placement[1], placement[2], undefined, undefined, () => {
                    this.guarded(element, () => this.render({ element }, style));
                    const instance: SvgNode = { element };
                    const own: ComputedStyle = styles.style(instance, style);
                    const box: Box | undefined = this.bbox(instance, own, "ink");
                    const transform: Matrix | null | undefined = this.geometry.flatten(this.elementTransform(instance, own, styles));
                    if (box !== undefined && transform !== undefined && transform !== null) {
                        ink = this.geometry.transformBox(this.geometry.concat(placement[0], transform), box);
                    }
                }));
            }, SvgGeometry.IDENTITY)));
        } finally {
            [this.scale, this.links, this.formHeight, this.quiet, this.ctm, this.origin, this.toHost] = saved;
            this.growth = savedGrowth;
        }
        return ink === undefined || growth <= 0 ? ink : [ink[0] - growth / 2, ink[1] - growth / 2, ink[2] + growth, ink[3] + growth];
    }

    contentSize(styles: SvgStyles, width: number | undefined, height: number | undefined): readonly [number, number] | undefined {
        // The extent of the content from the origin of the user space, the way the overflow of a box is measured.
        const across: number = width ?? DEFAULT_VIEWPORT[0];
        const down: number = height ?? DEFAULT_VIEWPORT[1];
        styles.setViewport(across, down);
        const node: SvgNode = styles.rootNode();
        const style: ComputedStyle = styles.style(node);
        const saved: number = this.scale;
        this.scale = 1;
        let box: Box | undefined;
        try {
            this.inDocument(styles, across, down, undefined, undefined, () => {
                box = this.childrenBox(node, style, "decorated");
            });
        } finally {
            this.scale = saved;
        }
        return box === undefined ? undefined : [Math.max(0, box[0] + box[2]), Math.max(0, box[1] + box[3])];
    }

    inkArea(styles: SvgStyles, width: number, height: number): Box {
        // SVG 2 §8.2: with overflow visible the content shows outside the viewport, so the drawing reaches as far as its decorated box.
        styles.setViewport(width, height);
        const node: SvgNode = styles.rootNode();
        const style: ComputedStyle = styles.style(node);
        const viewport: Box = [0, 0, width, height];
        let area: Box = viewport;
        this.inDocument(styles, width, height, undefined, undefined, () => {
            const placement: readonly [Matrix, number, number] | undefined = this.placement(node.element, viewport, undefined);
            if (placement === undefined) {
                return;
            }
            this.inDocument(styles, placement[1], placement[2], undefined, undefined, () => {
                const content: Box | undefined = this.childrenBox(node, style, "decorated");
                if (content !== undefined) {
                    area = this.geometry.union(this.geometry.transformBox(placement[0], content), viewport) ?? viewport;
                }
            });
        });
        return area;
    }

    isElementSource(styles: SvgStyles, element: XMLElement): boolean {
        // CSS Images 4 §2.7: an element that is rendered and generates a stacking context.
        let found: boolean = false;
        this.inDocument(styles, DEFAULT_VIEWPORT[0], DEFAULT_VIEWPORT[1], undefined, undefined, () => {
            const place: ElementPlace | undefined = this.elementPlace(element, DEFAULT_VIEWPORT[0], DEFAULT_VIEWPORT[1]);
            found = place !== undefined && this.stacks(place.node, place.style);
        });
        return found;
    }

    elementSize(styles: SvgStyles, element: XMLElement, width: number, height: number): readonly [number, number] | undefined {
        let size: readonly [number, number] | undefined;
        this.asElement(styles, element, width, height, (place: ElementPlace, box: Box) => {
            size = [box[2] * Math.abs(place.scale[0]), box[3] * Math.abs(place.scale[1])];
        });
        return size;
    }

    elementForm(styles: SvgStyles, element: XMLElement, width: number, height: number): ImageResource | undefined {
        // CSS Images 4 §2.7: the element and its descendants over a transparent canvas, its decorated box flush with the image.
        let resource: ImageResource | undefined;
        this.asElement(styles, element, width, height, (place: ElementPlace, box: Box) => {
            const [across, down]: readonly [number, number] = place.scale;
            const area: Box = [0, 0, box[2] * Math.abs(across), box[3] * Math.abs(down)];
            if (!(area[2] > 0) || !(area[3] > 0)) {
                return;
            }
            const form: PdfPage = this.document.startForm(area[2], area[3], false);
            this.drawIn(form, SvgGeometry.IDENTITY, area, () => this.transformed([across, 0, 0, down, -box[0] * across, -box[1] * down],
                () => this.render(place.node, place.parent)), SvgGeometry.IDENTITY);
            resource = this.document.finishForm(form, area, SvgGeometry.IDENTITY);
        });
        return resource;
    }

    alphaOf(width: number, height: number, draw: (page: PdfPage) => void): ImageAlpha {
        return new AlphaRenderer(this.document).alpha(width, height, draw);
    }

    paintServerForm(styles: SvgStyles, element: XMLElement, id: string, width: number, height: number): ImageResource {
        // CSS Images 4 §2.7.1: the coordinate systems of a paint server start at the corner of the concrete object size, which they take.
        const area: Box = [0, 0, width, height];
        const form: PdfPage = this.document.startForm(width, height, false);
        this.apart(() => this.withProfiles(styles, () => this.inDocument(styles, width, height, undefined, undefined, () => this.drawIn(form, SvgGeometry.IDENTITY, area, () => {
            const [node, style]: readonly [SvgNode, ComputedStyle] = styles.placed(element);
            this.pdf.content.save();
            if (this.paintWith({ kind: "url", href: "#" + encodeURIComponent(id) }, 1, false, node, style, area)
                && this.outline(this.geometry.rectangle(0, 0, width, height, 0, 0))) {
                this.painted(false);
            }
            this.pdf.content.restore();
        }, SvgGeometry.IDENTITY))));
        return this.document.finishForm(form, area, SvgGeometry.IDENTITY);
    }

    references(styles: SvgStyles, element: XMLElement): readonly [ReadonlyArray<string>, ReadonlyArray<XMLElement>] {
        // CSS Images 4 §2.7.3: what an SVG element renders of another one, through element() or through a reference of SVG.
        const ids: Array<string> = [];
        const targets: Array<XMLElement> = [];
        if (!styles.isSvg(element)) {
            return [ids, targets];
        }
        const refer: (href: string) => void = (href: string): void => {
            const url: string = styles.resolve(href);
            const hash: number = url.indexOf("#");
            const address: string = url.substring(0, hash);
            const target: XMLElement | undefined = hash < 0 || (address.length > 0 && address !== styles.url.split("#")[0]) ? undefined
                : styles.element(BaseUrls.percentDecoded(url.substring(hash + 1)).toString("utf8"));
            if (target !== undefined) {
                targets.push(target);
            }
        };
        const read: (value: CssValue | undefined) => void = (value: CssValue | undefined): void => {
            if (value === undefined) {
                return;
            }
            if (value.kind === "url") {
                refer(value.href);
            } else if (value.kind === "list") {
                value.items.forEach(read);
            } else if (value.kind === "function") {
                if (value.name === "element" && value.args[0]?.kind === "hash") {
                    ids.push(value.args[0].value);
                }
                value.args.forEach(read);
            }
        };
        const style: ComputedStyle = styles.placed(element)[1];
        for (const property of REFERRING_PROPERTIES) {
            read(style.values[property]);
        }
        const href: string | undefined = REFERRING_ELEMENTS.has(styles.localName(element)) ? styles.href(element) : undefined;
        if (href !== undefined) {
            refer(href);
        }
        return [ids, targets];
    }

    private asElement(styles: SvgStyles, element: XMLElement, width: number, height: number, use: (place: ElementPlace, box: Box) => void): void {
        // CSS Images 4 §2.7: the transforms of the element and its ancestors are ignored, and its size is the one it has in the document.
        this.apart(() => this.withProfiles(styles, () => this.inDocument(styles, width, height, undefined, undefined, () => {
            const place: ElementPlace | undefined = this.elementPlace(element, width, height);
            if (place === undefined) {
                return;
            }
            this.untransformed = element;
            this.inDocument(styles, place.viewport[0], place.viewport[1], undefined, undefined, () => {
                const box: Box | undefined = this.bbox(place.node, place.style, "decorated");
                if (box !== undefined) {
                    use(place, box);
                }
            });
        })));
    }

    apart(draw: () => void): void {
        // A drawing of its own, which can be asked for while this painter is drawing something else.
        const saved: readonly [number, Array<readonly [PageRectangle, string, boolean]>, number, number, Matrix, Matrix, number, boolean] =
            [this.scale, this.links, this.formHeight, this.quiet, this.ctm, this.origin, this.growth, this.collecting];
        const projection: Homography | undefined = this.projection;
        const space: Space | undefined = this.space;
        const tiling: (() => void) | undefined = this.tiling;
        const untransformed: XMLElement | undefined = this.untransformed;
        this.scale = 1;
        this.links = [];
        this.formHeight = 0;
        this.quiet = 1;
        this.ctm = SvgGeometry.IDENTITY;
        this.origin = SvgGeometry.IDENTITY;
        this.growth = 0;
        this.collecting = false;
        delete this.projection;
        delete this.space;
        delete this.untransformed;
        try {
            draw();
        } finally {
            [this.scale, this.links, this.formHeight, this.quiet, this.ctm, this.origin, this.growth, this.collecting] = saved;
            this.setProjection(projection);
            if (space === undefined) {
                delete this.space;
            } else {
                this.space = space;
            }
            if (tiling === undefined) {
                delete this.tiling;
            } else {
                this.tiling = tiling;
            }
            if (untransformed === undefined) {
                delete this.untransformed;
            } else {
                this.untransformed = untransformed;
            }
        }
    }

    private elementPlace(element: XMLElement, width: number, height: number): ElementPlace | undefined {
        // The element inside its document, with the size its percentages refer to and the scale of the viewports around it;
        // undefined when it is not rendered where it stands.
        const styles: SvgStyles = this.styles;
        const chain: Array<SvgNode> = [];
        for (let node: SvgNode | undefined = styles.placed(element)[0]; node !== undefined; node = node.element === styles.root ? undefined : node.parent) {
            chain.unshift(node);
        }
        if (chain.length < 2 || chain[0].element !== styles.root) {
            return undefined;
        }
        let viewport: readonly [number, number] = [width, height];
        let across: number = 1;
        let down: number = 1;
        for (let index: number = 0; index < chain.length; index++) {
            const node: SvgNode = chain[index];
            const last: boolean = index === chain.length - 1;
            const name: string = styles.localName(node.element);
            const style: ComputedStyle = styles.style(node);
            if (!styles.isSvg(node.element) || !(last ? RENDERABLE : CONTAINERS).has(name) || !this.passes(node.element) || this.keyword(style.values["display"]) === "none"
                || (last && this.boxless(style))) {
                return undefined;
            }
            if (index > 0 && styles.localName(chain[index - 1].element) === "switch"
                && chain[index - 1].element.getChildren().find((child: XMLElement) => styles.isSvg(child) && this.passes(child)) !== node.element) {
                return undefined;
            }
            if (last) {
                return { node, style, parent: styles.style(chain[index - 1]), viewport, scale: [across, down] };
            }
            if (name === "svg" && !this.boxless(style)) {
                let found: readonly [Matrix, number, number] | undefined;
                this.inDocument(styles, viewport[0], viewport[1], undefined, undefined, () => {
                    found = this.placement(node.element, index === 0 ? [0, 0, width, height] : this.rectangle(style), undefined);
                });
                if (found === undefined) {
                    return undefined;
                }
                across *= found[0][0];
                down *= found[0][3];
                viewport = [found[1], found[2]];
            }
        }
        return undefined;
    }

    private stacks(node: SvgNode, style: ComputedStyle): boolean {
        // SVG 2 §3.4.1, with the properties of other specifications that make a stacking context for an SVG element.
        const name: string = this.styles.localName(node.element);
        const values: Readonly<Record<string, CssValue>> = style.values;
        const set: (property: string, initial: string) => boolean = (property: string, initial: string): boolean =>
            values[property] !== undefined && this.keyword(values[property]) !== initial;
        const overflows: boolean = name === "svg" && ["overflow-x", "overflow-y"].some((property: string) => set(property, "visible"));
        // CSS Will Change 1 §2: naming in will-change a property that can make a stacking context makes one.
        const change: CssValue | undefined = values["will-change"];
        const announced: boolean = change !== undefined && (change.kind === "list" ? change.items : [change]).some((item: CssValue) => {
            const property: string = this.keyword(item) ?? "";
            return STACKING_PROPERTIES.includes(property) || ["opacity", "isolation", "mix-blend-mode", "transform-style"].includes(property);
        });
        return name === "image" || name === "use" || name === "foreignObject" || overflows || announced || set("clip", "auto") || this.fraction(values["opacity"]) < 1
            || STACKING_PROPERTIES.some((property: string) => set(property, "none")) || this.keyword(values["transform-style"]) === "preserve-3d"
            || this.keyword(values["isolation"]) === "isolate" || this.blendMode(style) !== "Normal";
    }

    private drawIn(pdf: PdfPage, ctm: Matrix, area: Box, draw: () => void, base: Matrix = this.imageMatrix()): void {
        const saved: readonly [PdfPage | undefined, Matrix, Box, Matrix, Matrix] = [this.pdf as PdfPage | undefined, this.ctm, this.area, this.base, this.origin];
        // The space of the new form is the user space around it, which is what the links inside it are measured from.
        this.origin = this.geometry.concat(this.origin, this.ctm);
        this.pdf = pdf;
        this.ctm = ctm;
        this.area = area;
        this.base = base;
        try {
            draw();
        } finally {
            if (saved[0] !== undefined) {
                this.pdf = saved[0];
            }
            this.ctm = saved[1];
            this.area = saved[2];
            this.base = saved[3];
            this.origin = saved[4];
        }
    }

    private imageMatrix(): Matrix {
        // A form starts its own current matrix, but SVG 2 §13.6 measures a non-scaling stroke in the coordinates of the image.
        return this.geometry.concat(this.base, this.ctm);
    }

    private inDocument(styles: SvgStyles, width: number, height: number, context: ComputedStyle | undefined, box: Box | undefined, draw: () => void): void {
        const saved: readonly [SvgStyles, number, number, ComputedStyle | undefined, Box | undefined] = [this.styles, this.width, this.height, this.context, this.contextBox];
        this.styles = styles;
        this.width = width;
        this.height = height;
        this.setContext(context, box);
        try {
            draw();
        } finally {
            this.styles = saved[0];
            this.width = saved[1];
            this.height = saved[2];
            this.setContext(saved[3], saved[4]);
        }
    }

    private setContext(context: ComputedStyle | undefined, box: Box | undefined): void {
        if (context === undefined) {
            delete this.context;
        } else {
            this.context = context;
        }
        if (box === undefined) {
            delete this.contextBox;
        } else {
            this.contextBox = box;
        }
    }

    private transformed(matrix: Matrix, draw: () => void): void {
        // Through a projection the matrix goes into it, since PDF draws only affine maps; otherwise into the content, with
        // the scale, how many CSS pixels of the page a unit of the user space covers, for the precision of projections.
        const projection: Homography | undefined = this.projection;
        if (projection !== undefined) {
            this.projection = this.geometry.composeHomography(projection, this.geometry.planarHomography(matrix));
            try {
                draw();
            } finally {
                this.setProjection(projection);
            }
            return;
        }
        const saved: readonly [Matrix, number] = [this.ctm, this.scale];
        this.pdf.content.transform(matrix[0], matrix[1], matrix[2], matrix[3], matrix[4], matrix[5]);
        this.ctm = this.geometry.concat(saved[0], matrix);
        this.scale = saved[1] * Math.sqrt(Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]));
        try {
            draw();
        } finally {
            this.ctm = saved[0];
            this.scale = saved[1];
        }
    }

    private render(node: SvgNode, parent: ComputedStyle): void {
        const styles: SvgStyles = this.styles;
        if (!styles.isSvg(node.element)) {
            return;
        }
        const name: string = styles.localName(node.element);
        if (NEVER_RENDERED.has(name) || !this.passes(node.element)) {
            return;
        }
        const style: ComputedStyle = styles.style(node, parent);
        // CSS Display 4 §5: with force-hidden the boxes of "the element and its descendants are invisible (regardless of their visibility value)".
        if (this.keyword(style.values["display"]) === "none" || this.keyword(style.values["visibility"]) === "force-hidden") {
            return;
        }
        if (name !== "use" && this.boxless(style)) {
            this.children(node, style, name === "switch");
            if (name === "a") {
                this.anchor(node, style);
            }
            return;
        }
        switch (name) {
            case "g":
            case "switch":
                this.effects(node, style, SvgGeometry.IDENTITY, () => this.children(node, style, name === "switch"));
                break;
            case "a":
                this.effects(node, style, SvgGeometry.IDENTITY, () => {
                    this.children(node, style, false);
                    this.anchor(node, style);
                });
                break;
            case "svg": {
                const viewport: Box = this.rectangle(style);
                this.effects(node, style, SvgGeometry.IDENTITY, () => this.viewport(node, style, viewport, undefined));
                break;
            }
            case "use":
                this.use(node, style);
                break;
            case "image":
                this.effects(node, style, SvgGeometry.IDENTITY, () => this.image(node, style));
                break;
            case "text":
                this.effects(node, style, SvgGeometry.IDENTITY, () => {
                    this.text.paint(node, style, false);
                    this.textLinks(node, style);
                });
                break;
            case "foreignObject":
                this.effects(node, style, SvgGeometry.IDENTITY, () => this.foreignObject(node, style));
                break;
            default:
                if (SHAPES.has(name)) {
                    this.effects(node, style, SvgGeometry.IDENTITY, () => this.shape(node, style));
                }
        }
    }

    private boxless(style: ComputedStyle): boolean {
        // CSS Display 3 Appendix B: the attributes and properties that lay out or format a stripped element are ignored.
        return this.keyword(style.values["display"]) === "contents";
    }

    private offset(style: ComputedStyle): Matrix {
        return this.boxless(style) ? SvgGeometry.IDENTITY
            : this.geometry.translation(this.styles.pixels(style.values["x"], this.width), this.styles.pixels(style.values["y"], this.height));
    }

    private children(node: SvgNode, style: ComputedStyle, first: boolean): void {
        // SVG 2 §5.6.3: a switch renders only its first direct child whose conditions are true.
        for (const element of node.element.getChildren()) {
            if (first && !(this.styles.isSvg(element) && this.passes(element))) {
                continue;
            }
            this.render({ element, parent: node }, style);
            if (first) {
                return;
            }
        }
    }

    private anchor(node: SvgNode, style: ComputedStyle): void {
        // SVG 2 §16.2: the area of the link is that of the content that the a element renders.
        const href: string | undefined = this.styles.href(node.element);
        const box: Box | undefined = href === undefined || this.collecting || this.quiet > 0 ? undefined : this.bbox(node, style, "decorated");
        if (href !== undefined && box !== undefined) {
            this.addLink(href, box);
        }
    }

    private textLinks(node: SvgNode, style: ComputedStyle): void {
        // An a element inside text links the characters that it holds, which are not boxes of their own.
        if (this.collecting || this.quiet > 0) {
            return;
        }
        const visit: (element: XMLElement) => void = (element: XMLElement): void => {
            for (const child of element.getChildren()) {
                if (!this.styles.isSvg(child)) {
                    continue;
                }
                const name: string = this.styles.localName(child);
                if (name !== "a" && name !== "tspan" && name !== "textPath") {
                    continue;
                }
                const href: string | undefined = name === "a" ? this.styles.href(child) : undefined;
                const box: Box | undefined = href === undefined ? undefined : this.text.bbox(node, style, child);
                if (href !== undefined && box !== undefined) {
                    this.addLink(href, box);
                }
                visit(child);
            }
        };
        visit(node.element);
    }

    private addLink(href: string, box: Box): void {
        if (this.collecting || this.quiet > 0) {
            return;
        }
        const target: readonly [string, boolean] | undefined = this.images.link(this.styles.resolve(href), this.styles.url);
        if (target !== undefined) {
            this.addArea(box, target[0], target[1]);
        }
    }

    private addArea(box: Box, name: string, internal: boolean): void {
        const mapped: Box | undefined = this.formBox(box);
        if (mapped !== undefined && mapped[2] > 0 && mapped[3] > 0) {
            this.links.push([{ x: mapped[0], y: this.formHeight - mapped[1] - mapped[3], width: mapped[2], height: mapped[3] }, name, internal]);
        }
    }

    private formBox(box: Box): Box | undefined {
        // A box of the user space in the viewport of the image, whose y goes down; through a projection the box is the one that
        // bounds the projected rectangle.
        let bounds: Box | undefined = box;
        if (this.projection !== undefined) {
            bounds = undefined;
            for (const polygon of this.geometry.projected(this.geometry.rectangle(box[0], box[1], box[2], box[3], 0, 0), this.projection, this.tolerance())) {
                for (const point of polygon) {
                    bounds = this.geometry.union(bounds, [point[0], point[1], 0, 0]);
                }
            }
        }
        return bounds === undefined ? undefined : this.geometry.transformBox(this.geometry.concat(this.origin, this.ctm), bounds);
    }

    private quietly(draw: () => void): void {
        // Content that only a mask, a pattern or a marker shows is not a place to click, and a pattern draws it many times.
        this.quiet++;
        try {
            draw();
        } finally {
            this.quiet--;
        }
    }

    private passes(element: XMLElement): boolean {
        // SVG 2 §5.6.4 and §5.6.5: CSSPager supports no extension, and a PDF has no user language preference to match.
        return this.styles.attribute(element, "requiredExtensions") === undefined && this.styles.attribute(element, "systemLanguage") === undefined;
    }

    private viewport(node: SvgNode, style: ComputedStyle, box: Box, reference: readonly [number | undefined, number | undefined] | undefined): void {
        // SVG 2 §8.2, §8.8 and §3.11: the viewBox fitted into the viewport, which clips unless overflow lets it show; §5.4.1:
        // the reference point of a symbol goes to the x and y of its viewport.
        const placement: readonly [Matrix, number, number] | undefined = this.placement(node.element, box, reference);
        if (placement === undefined) {
            return;
        }
        const inverse: Matrix | undefined = this.geometry.invert(placement[0]);
        if (inverse !== undefined) {
            this.viewports.set(node.element, this.geometry.transformBox(inverse, box));
        }
        this.pdf.content.save();
        if (!this.clips(style) || this.clipTo(this.geometry.rectangle(box[0], box[1], box[2], box[3], 0, 0))) {
            const content: () => void = (): void => this.transformed(placement[0], () => this.inDocument(this.styles, placement[1], placement[2], this.context, this.contextBox,
                () => this.children(node, style, false)));
            // The outermost svg element of a document is a CSS box, whose own clip the page applies.
            if (node.element === this.styles.root && this.styles.isEmbedded()) {
                content();
            } else {
                this.withinClip(style, box, content);
            }
        }
        this.pdf.content.restore();
    }

    private placement(element: XMLElement, box: Box, reference: readonly [number | undefined, number | undefined] | undefined): readonly [Matrix, number, number] | undefined {
        // The matrix from the viewport's content to the space around it, and the size its percentages refer to.
        const viewBox: Box | undefined = this.geometry.viewBox(this.styles.attribute(element, "viewBox"));
        if (box[2] <= 0 || box[3] <= 0 || (viewBox !== undefined && (viewBox[2] === 0 || viewBox[3] === 0))) {
            return undefined;
        }
        let matrix: Matrix = viewBox === undefined ? this.geometry.translation(box[0], box[1])
            : this.geometry.fit(viewBox, this.styles.attribute(element, "preserveAspectRatio"), box[0], box[1], box[2], box[3]);
        if (reference !== undefined) {
            const point: readonly [number, number] = this.geometry.point(matrix, reference[0] ?? 0, reference[1] ?? 0);
            matrix = this.geometry.concat(this.geometry.translation(reference[0] === undefined ? 0 : box[0] - point[0], reference[1] === undefined ? 0 : box[1] - point[1]), matrix);
        }
        return [matrix, viewBox?.[2] ?? box[2], viewBox?.[3] ?? box[3]];
    }

    clips(style: ComputedStyle): boolean {
        return CLIPPING_OVERFLOW.has(this.keyword(style.values["overflow-x"]) ?? "") || CLIPPING_OVERFLOW.has(this.keyword(style.values["overflow-y"]) ?? "");
    }

    private rectangle(style: ComputedStyle): Box {
        // SVG 2 §5.1.4: an auto width or height is 100%.
        const values: Readonly<Record<string, CssValue>> = style.values;
        return [this.styles.pixels(values["x"], this.width), this.styles.pixels(values["y"], this.height),
            this.keyword(values["width"]) === "auto" ? this.width : this.styles.pixels(values["width"], this.width),
            this.keyword(values["height"]) === "auto" ? this.height : this.styles.pixels(values["height"], this.height)];
    }

    private effects(node: SvgNode, style: ComputedStyle, after: Matrix, draw: () => void): void {
        // SVG 2 §3.6: the transforms, then clipping and masking, then the group composited with its opacity and blend mode.
        // CSS Transforms 2 §4.1: an element in a 3D rendering context goes into the plane of its own or its parent's.
        const own: Matrix4 = this.geometry.multiply4(this.perspective(node), this.spatial(node, style, after));
        if (this.space !== undefined) {
            this.participate(node, style, own, draw);
            return;
        }
        if (this.keyword(style.values["backface-visibility"]) === "hidden" && own[10] < 0) {
            return;
        }
        if (this.preserves(style)) {
            const planes: Array<Plane | undefined> = [];
            this.ownPlane(node, style, own, draw, planes);
            this.drawPlanes(planes);
            return;
        }
        this.flat(node, style, own, draw);
    }

    private flat(node: SvgNode, style: ComputedStyle, matrix: Matrix4, draw: () => void): void {
        // CSS Transforms 2 §4.1: a flat element is drawn with its transform, which is affine unless it has a perspective;
        // then all that the element draws goes through the projection of its plane.
        const flat: Matrix | null | undefined = this.geometry.flatten(matrix);
        if (flat === null || this.singular(matrix, flat)) {
            return;
        }
        this.pdf.content.save();
        if (flat !== undefined) {
            this.transformed(flat, () => this.composite(node, style, draw, true));
        } else {
            this.projected(matrix, () => this.composite(node, style, draw, true));
        }
        this.pdf.content.restore();
    }

    private projected(matrix: Matrix4, draw: () => void): void {
        const saved: Homography | undefined = this.projection;
        this.projection = this.geometry.composeHomography(saved ?? SvgGeometry.IDENTITY3, this.geometry.homography(matrix));
        try {
            draw();
        } finally {
            this.setProjection(saved);
        }
    }

    private setProjection(projection: Homography | undefined): void {
        if (projection === undefined) {
            delete this.projection;
        } else {
            this.projection = projection;
        }
    }

    isProjected(): boolean {
        return this.projection !== undefined;
    }

    isCollecting(): boolean {
        return this.collecting;
    }

    tolerance(): number {
        return FLATNESS / this.scale;
    }

    placed(matrix: Matrix): readonly [Matrix, number] | undefined {
        // A glyph stays text through a projection: its text matrix takes the projection's tangent at the glyph's origin, the
        // affine map nearest to it there, and the scale of that map is the one of its stroke.
        const projection: Homography | undefined = this.projection;
        if (projection === undefined) {
            return [matrix, 1];
        }
        const origin: readonly [number, number] = this.geometry.point(matrix, 0, 0);
        const tangent: Matrix | undefined = this.geometry.tangent(projection, origin[0], origin[1]);
        return tangent === undefined ? undefined : [this.geometry.concat(tangent, matrix), Math.sqrt(Math.abs(tangent[0] * tangent[3] - tangent[1] * tangent[2]))];
    }

    scaledStroke(style: ComputedStyle, scale: number): void {
        // A stroke's width and dashes are in user space, which the projection scales differently at each glyph.
        this.pdf.content.lineWidth(this.strokeWidth(style) * scale);
        const dashes: readonly [ReadonlyArray<number>, number] | undefined = this.dashes(undefined, style);
        if (dashes !== undefined) {
            this.pdf.content.dash(dashes[0].map((length: number) => length * scale), dashes[1] * scale);
        }
    }

    private composite(node: SvgNode, style: ComputedStyle, draw: () => void, blending: boolean): void {
        // CSS Masking 1 and Compositing 1: clipping and masking, then the opacity and blend mode of the group, unless the
        // caller applies them; each soft mask applies to a group of its own, so that the masks inside cannot replace it.
        if (this.collecting) {
            draw();
            return;
        }
        const clip: ImageResource | null | undefined = this.clipMask(style.values["clip-path"], node, style);
        const mask: readonly [ImageResource, boolean] | null | undefined = clip === null ? null : this.mask(node, style);
        const opacity: number = blending ? this.fraction(style.values["opacity"]) : 1;
        const blend: string = blending ? this.blendMode(style) : "Normal";
        if (clip === null || mask === null || opacity <= 0) {
            return;
        }
        const border: readonly [ImageResource, boolean] | undefined = this.borderMask(node, style);
        const effect: CssValue | undefined = style.values["filter"] === undefined || this.keyword(style.values["filter"]) === "none" ? undefined : style.values["filter"];
        if (effect === undefined && clip === undefined && mask === undefined && border === undefined && opacity === 1 && blend === "Normal"
            && (!blending || this.keyword(style.values["isolation"]) !== "isolate")) {
            draw();
            return;
        }
        // Filter Effects 1: "first any filter effect is applied, then any clipping, masking and opacity".
        const filtered: ImageResource | null | undefined = effect === undefined ? null : this.filter.apply(effect, {
            node, style, bbox: this.bbox(node, style, "fill"), ink: this.bbox(node, style, "ink"),
            source: (area: Box, density: number): Coverage => this.rasterize(area, density, draw), backdrop: (area: Box, density: number): Coverage | undefined => this.backdrop(area, density)
        });
        if (filtered === undefined && effect !== undefined) {
            return;
        }
        let group: ImageResource | undefined = filtered === null || filtered === undefined ? this.group(draw) : filtered;
        // CSS Masking 1 §8: mask-border-source and mask-image apply one after the other.
        for (const soft of [mask, border]) {
            if (group !== undefined && soft !== undefined) {
                const masked: ImageResource = group;
                group = this.group(() => {
                    this.pdf.content.graphicsState(this.pdf.useMask(soft[0].object, soft[1]));
                    this.pdf.content.paintXObject(this.pdf.useImage(masked));
                });
            }
        }
        if (group !== undefined) {
            if (clip !== undefined) {
                this.pdf.content.graphicsState(this.pdf.useMask(clip.object, true));
            }
            this.pdf.content.graphicsState(this.pdf.useState(opacity, opacity, blend));
            this.pdf.content.paintXObject(this.pdf.useImage(group));
        }
    }

    private blendMode(style: ComputedStyle): string {
        return BLEND_MODES[this.keyword(style.values["mix-blend-mode"]) ?? "normal"] ?? "Normal";
    }

    private preserves(style: ComputedStyle): boolean {
        // CSS Transforms 2 §7.1: a grouping property makes the used value of transform-style flat.
        const values: Readonly<Record<string, CssValue>> = style.values;
        const overflow: boolean = ["overflow-x", "overflow-y"].some((property: string) => !["visible", "clip"].includes(this.keyword(values[property]) ?? "visible"));
        const set: (property: string) => boolean = (property: string): boolean => values[property] !== undefined && this.keyword(values[property]) !== "none";
        return this.keyword(values["transform-style"]) === "preserve-3d" && !overflow && this.fraction(values["opacity"]) >= 1 && !set("filter") && !set("clip-path")
            && this.keyword(values["isolation"]) !== "isolate" && !set("mask-image") && !set("mask") && !set("mask-border-source") && this.blendMode(style) === "Normal";
    }

    private participate(node: SvgNode, style: ComputedStyle, own: Matrix4, draw: () => void): void {
        // CSS Transforms 2 §4.1.2 and §4.1.4: a 3D-transformed element has a plane of its own, left out of its parent's; any
        // other is drawn in its parent's plane, its children staying in the context only if it extends it.
        const [planes, matrix, painting]: Space = this.space as Space;
        if (!this.geometry.planar(this.spatial(node, style))) {
            if (painting) {
                return;
            }
            const accumulated: Matrix4 = this.geometry.multiply4(this.geometry.multiply4(matrix, this.geometry.lift(this.ctm)), own);
            if (this.keyword(style.values["backface-visibility"]) !== "hidden" || accumulated[10] >= 0) {
                this.ownPlane(node, style, accumulated, draw, planes);
            }
            return;
        }
        this.inSpace(this.preserves(style) ? this.space : undefined, () => this.flat(node, style, own, draw));
    }

    private inSpace(space: Space | undefined, draw: () => void): void {
        const saved: Space | undefined = this.space;
        if (space === undefined) {
            delete this.space;
        } else {
            this.space = space;
        }
        try {
            draw();
        } finally {
            if (saved === undefined) {
                delete this.space;
            } else {
                this.space = saved;
            }
        }
    }

    private ownPlane(node: SvgNode, style: ComputedStyle, matrix: Matrix4, draw: () => void, planes: Array<Plane | undefined>): void {
        // The plane takes its place in painting order before those of its descendants, which going through its content finds
        // when it extends the context; it is painted later, in depth order, from its content again.
        const source: Box | undefined = this.ownBox(node, style, "ink");
        if (source === undefined) {
            return;
        }
        const index: number = planes.length;
        planes.push(undefined);
        const preserves: boolean = this.preserves(style);
        const state: State = this.state();
        if (preserves) {
            this.collect(() => this.inSpace([planes, matrix, false], draw));
        }
        planes[index] = [() => this.restored(state, () => this.inSpace(preserves ? [planes, matrix, true] : undefined,
            () => this.projected(matrix, () => this.composite(node, style, draw, true)))), source, matrix];
    }

    private collect(draw: () => void): void {
        // Nothing is drawn while the content is gone through for its planes, so it goes to a page that is never written, in
        // the plane's own coordinates.
        const saved: readonly [PdfPage, Matrix, Homography | undefined] = [this.pdf, this.ctm, this.projection];
        const collecting: boolean = this.collecting;
        this.pdf = new PdfPage(0, 0, 0);
        this.ctm = SvgGeometry.IDENTITY;
        delete this.projection;
        this.collecting = true;
        try {
            draw();
        } finally {
            this.pdf = saved[0];
            this.ctm = saved[1];
            this.setProjection(saved[2]);
            this.collecting = collecting;
        }
    }

    private state(): State {
        return [this.styles, this.width, this.height, this.context, this.contextBox, new Set<XMLElement>(this.active)];
    }

    private restored(state: State, draw: () => void): void {
        const saved: State = this.state();
        const apply: (target: State) => void = (target: State): void => {
            this.styles = target[0];
            this.width = target[1];
            this.height = target[2];
            this.setContext(target[3], target[4]);
            this.active.clear();
            target[5].forEach((element: XMLElement) => this.active.add(element));
        };
        apply(state);
        try {
            draw();
        } finally {
            apply(saved);
        }
    }

    private singular(matrix: Matrix4, flat: Matrix | undefined): boolean {
        // CSS Transforms 1 §10: if a transform makes the current transformation matrix non-invertible, "the object and its
        // content do not get displayed".
        return flat === undefined ? this.geometry.invertHomography(this.geometry.homography(matrix)) === undefined : this.geometry.invert(flat) === undefined;
    }

    private within(matrix: Matrix4, draw: () => void): void {
        const flat: Matrix | null | undefined = this.geometry.flatten(matrix);
        if (flat === null || this.singular(matrix, flat)) {
            return;
        }
        if (flat !== undefined) {
            this.transformed(flat, draw);
        } else {
            this.projected(matrix, draw);
        }
    }

    private drawPlanes(planes: ReadonlyArray<Plane | undefined>): void {
        // CSS Transforms 2 §4.1.2: the planes from back to front, cut where they cross, coplanar ones in painting order.
        const facets: Array<Facet> = [];
        planes.forEach((plane: Plane | undefined, index: number) => {
            if (plane === undefined) {
                return;
            }
            const points: Array<readonly [number, number, number]> = this.geometry.facet(plane[2], plane[1]);
            if (points.length >= 3) {
                facets.push([index, points]);
            }
        });
        for (const [index, points] of this.geometry.depthOrder(facets)) {
            const plane: Plane = planes[index] as Plane;
            this.pdf.content.save();
            if (this.clipTo(this.geometry.polygonPath(points.map((point: readonly [number, number, number]): readonly [number, number] => [point[0], point[1]])))) {
                plane[0]();
            }
            this.pdf.content.restore();
        }
    }

    outline(path: SvgPath): boolean {
        const projection: Homography | undefined = this.projection;
        if (projection === undefined) {
            this.geometry.emit(path, undefined, this.pdf.content);
            return path.verbs.length > 0;
        }
        const polygons: Array<Array<readonly [number, number]>> = this.geometry.projected(path, projection, this.tolerance());
        for (const polygon of polygons) {
            polygon.forEach((point: readonly [number, number], index: number) => {
                if (index === 0) {
                    this.pdf.content.moveTo(point[0], point[1]);
                } else {
                    this.pdf.content.lineTo(point[0], point[1]);
                }
            });
            this.pdf.content.closePath();
        }
        return polygons.length > 0;
    }

    private clipTo(path: SvgPath): boolean {
        if (!this.outline(path)) {
            return false;
        }
        this.pdf.content.clip(false);
        return true;
    }

    painted(evenOdd: boolean): void {
        const tiling: (() => void) | undefined = this.tiling;
        if (tiling === undefined) {
            this.pdf.content.fill(evenOdd);
            return;
        }
        delete this.tiling;
        this.pdf.content.clip(evenOdd);
        tiling();
    }

    masked(draw: () => void): boolean {
        // Text cannot be a clipping path for its stroke, so the tiles go under a mask of the text in white.
        const tiling: (() => void) | undefined = this.tiling;
        if (tiling === undefined) {
            return false;
        }
        delete this.tiling;
        this.underMask(draw, tiling);
        return true;
    }

    underMask(draw: () => void, paint: () => void, outside: boolean = false): void {
        // What draw covers, or with outside what it leaves, keeps what paint paints.
        const area: Box | undefined = this.localArea();
        if (area === undefined) {
            return;
        }
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        this.drawIn(form, SvgGeometry.IDENTITY, area, () => {
            if (outside) {
                this.fillArea(area, 1);
            }
            const gray: string = this.pdf.useColorSpace(PdfColorSpaces.GRAY);
            this.pdf.content.fillSpace(gray);
            this.pdf.content.fillColor([outside ? 0 : 1]);
            this.pdf.content.strokeSpace(gray);
            this.pdf.content.strokeColor([outside ? 0 : 1]);
            draw();
        });
        this.document.applyMask(this.pdf, form, area, true);
        paint();
    }

    cut(draw: () => void, paint: () => void, outside: boolean): void {
        // A soft mask replaces the one set before, so what may set its own goes under this one as a group.
        this.underMask(draw, () => {
            const group: ImageResource | undefined = this.group(paint);
            if (group !== undefined) {
                this.pdf.content.paintXObject(this.pdf.useImage(group));
            }
        }, outside);
    }

    private group(draw: () => void): ImageResource | undefined {
        // A group is a form in the current user space, bounded by the part of the image it can reach.
        const area: Box | undefined = this.localArea();
        if (area === undefined) {
            return undefined;
        }
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        this.drawIn(form, SvgGeometry.IDENTITY, area, draw);
        return this.document.finishForm(form, area, SvgGeometry.IDENTITY);
    }

    private localArea(): Box | undefined {
        const inverse: Matrix | undefined = this.geometry.invert(this.ctm);
        return inverse === undefined ? undefined : this.geometry.transformBox(inverse, this.area);
    }

    boxFilter(styles: SvgStyles, value: CssValue, style: ComputedStyle, box: Box, source: readonly [PdfPage, Matrix], area: Box, backdrop: readonly [PdfPage, Matrix] | undefined,
        scale: number, mirror: Box | undefined): ImageResource | null | undefined {
        // A box of the document: its group is a page already painted, in the pixels of the page, with the box as the object bounding box; the
        // matrix of each page takes its content to the default user space, which the stream of a page leaves it in.
        let result: ImageResource | null | undefined;
        this.apart(() => {
            this.scale = scale;
            this.inDocument(styles, area[0] + area[2], area[1] + area[3], undefined, undefined, () => {
                const from: (page: readonly [PdfPage, Matrix], region: Box, density: number) => Coverage = (page: readonly [PdfPage, Matrix], region: Box, density: number): Coverage =>
                    new AlphaRenderer(this.document).rgbOfPage(page[0], this.geometry.concat([1, 0, 0, 1, -region[0], -region[1]], this.geometry.invert(page[1]) ?? SvgGeometry.IDENTITY),
                        region[2], region[3], density);
                result = this.filter.apply(value, {
                    style, bbox: box, ink: area, mirror, source: (region: Box, density: number): Coverage => from(source, region, density),
                    backdrop: (region: Box, density: number): Coverage | undefined => backdrop === undefined ? undefined : from(backdrop, region, density)
                });
            });
        });
        return result;
    }

    pixelScale(): number {
        return this.scale;
    }

    lookupIn(styles: SvgStyles, href: string): readonly [XMLElement, SvgStyles] | undefined {
        const saved: SvgStyles = this.styles;
        this.styles = styles;
        try {
            return this.lookup(href);
        } finally {
            this.styles = saved;
        }
    }

    rasterize(area: Box, density: number, draw: () => void): Coverage {
        // A group in the user space as pixels of sRGB, which the filter primitives work on, over the area given in user units.
        const shift: Matrix = [1, 0, 0, 1, -area[0], -area[1]];
        return new AlphaRenderer(this.document).rgb(area[2], area[3], density, (page: PdfPage) => {
            page.content.transform(shift[0], shift[1], shift[2], shift[3], shift[4], shift[5]);
            this.drawIn(page, shift, [0, 0, area[2], area[3]], draw);
        });
    }

    backdrop(area: Box, density: number): Coverage | undefined {
        // The content of the current group that is already painted, over the area, as the filter input BackgroundImage.
        const inverse: Matrix | undefined = this.geometry.invert(this.ctm);
        if (inverse === undefined) {
            return undefined;
        }
        return new AlphaRenderer(this.document).rgbOfPage(this.pdf, this.geometry.concat([1, 0, 0, 1, -area[0], -area[1]], inverse), area[2], area[3], density);
    }

    placedImage(image: ImageResource, area: Box): ImageResource {
        // The pixels of a filter result, in a group of the user space like the ones that clipping and masking take.
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        this.drawIn(form, SvgGeometry.IDENTITY, area, () => {
            this.pdf.content.save();
            this.pdf.content.transform(area[2], 0, 0, -area[3], area[0], area[1] + area[3]);
            this.pdf.content.paintXObject(this.pdf.useImage(image));
            this.pdf.content.restore();
        });
        return this.document.finishForm(form, area, SvgGeometry.IDENTITY);
    }

    rgba(value: CssValue | undefined, style: ComputedStyle): readonly [number, number, number, number] | undefined {
        const color: ColorValue | undefined = this.colors.colorValue(value, style);
        if (color === undefined) {
            return undefined;
        }
        const converted: ColorValue = this.spaces.convert(color, "srgb");
        const clamp: (component: number | null) => number = (component: number | null): number => Math.min(1, Math.max(0, component ?? 0));
        return [clamp(converted.components[0]), clamp(converted.components[1]), clamp(converted.components[2]), converted.alpha === null ? 1 : clamp(converted.alpha)];
    }

    paintRegion(node: SvgNode | undefined, style: ComputedStyle, stroking: boolean, region: Box, box?: Box): void {
        // FillPaint and StrokePaint: the paint of the element over a rectangle; a box of the document gives its own box.
        const value: CssValue | undefined = style.values[stroking ? "stroke" : "fill"];
        const opacity: number = this.fraction(style.values[stroking ? "stroke-opacity" : "fill-opacity"]);
        this.pdf.content.save();
        if (this.paintWith(value, opacity, false, node, style, box ?? (node === undefined ? undefined : this.bbox(node, style))) && this.outline(this.geometry.rectangle(region[0], region[1], region[2], region[3], 0, 0))) {
            this.painted(false);
        }
        this.pdf.content.restore();
    }

    rasterizeReference(styles: SvgStyles, href: string, area: Box, grid: Box, density: number, aspect: string | undefined, style: ComputedStyle, offset: Matrix): Coverage | undefined {
        // Filter Effects 1, feImage: an element reference renders like use, and any other resource like an image element.
        const url: string = styles.resolve(href);
        const hash: number = url.indexOf("#");
        const local: boolean = hash >= 0 && url.substring(0, hash) === styles.url.split("#")[0];
        if (!local) {
            return this.rasterize(grid, density, () => this.inDocument(styles, this.width, this.height, undefined, undefined, () => this.drawImage(url, this.formats.size(url), area, area[2], area[3], aspect, style)));
        }
        const target: readonly [XMLElement, SvgStyles] | undefined = this.lookupIn(styles, href);
        if (target === undefined || !target[1].isSvg(target[0])) {
            return undefined;
        }
        return this.rasterize(grid, density, () => this.guarded(target[0], () => this.inDocument(target[1], this.width, this.height, undefined, undefined, () => {
            this.pdf.content.save();
            this.transformed(offset, () => this.render({ element: target[0] }, style));
            this.pdf.content.restore();
        })));
    }

    hasEffect(style: ComputedStyle, effect: string): boolean {
        const value: CssValue | undefined = style.values["vector-effect"];
        return value !== undefined && (value.kind === "list" ? value.items : [value]).some((item: CssValue): boolean => this.keyword(item) === effect);
    }

    effectMatrix(style: ComputedStyle): Matrix | undefined {
        // SVG 2 §8.13: a tspan or textPath element has no transform of its own, so its effects replace the transform of its characters.
        const scaling: boolean = this.hasEffect(style, "non-scaling-size");
        const rotation: boolean = this.hasEffect(style, "non-rotation");
        const fixed: boolean = this.hasEffect(style, "fixed-position");
        if (!(scaling || rotation || fixed) || this.space !== undefined || this.projection !== undefined) {
            return undefined;
        }
        return this.geometry.constrained(this.geometry.concat(this.toHost, this.imageMatrix()), SvgGeometry.IDENTITY, scaling, rotation, fixed);
    }

    withEffects(style: ComputedStyle, draw: () => void): void {
        const matrix: Matrix | undefined = this.effectMatrix(style);
        if (matrix === undefined) {
            draw();
            return;
        }
        this.pdf.content.save();
        this.transformed(matrix, draw);
        this.pdf.content.restore();
    }

    private spatial(node: SvgNode, style: ComputedStyle, after: Matrix = SvgGeometry.IDENTITY): Matrix4 {
        // SVG 2 §5.6: the x and y of a use element are a translation appended to its transform, so the effects read them with it.
        const matrix: Matrix4 = this.geometry.multiply4(this.transforms(node, style), this.geometry.lift(after));
        const scaling: boolean = this.hasEffect(style, "non-scaling-size");
        const rotation: boolean = this.hasEffect(style, "non-rotation");
        const fixed: boolean = this.hasEffect(style, "fixed-position");
        if (!(scaling || rotation || fixed) || !EFFECT_ELEMENTS.has(this.styles.localName(node.element)) || this.boxless(style) || node.element === this.untransformed) {
            return matrix;
        }
        // SVG 2 §8.13.1: "The vector-effect property has no effect on transformations performed in a 3d rendering context."
        const local: Matrix | null | undefined = this.space === undefined && this.projection === undefined ? this.geometry.flatten(matrix) : undefined;
        if (local === undefined || local === null) {
            return matrix;
        }
        const host: Matrix = this.geometry.concat(this.toHost, this.imageMatrix());
        return this.geometry.lift(this.geometry.constrained(host, local, scaling, rotation, fixed));
    }

    private measuredWithin(matrix: Matrix, run: () => void): void {
        // The vector effects of the elements measured inside read the matrix around them, as when they are drawn.
        const saved: Matrix = this.ctm;
        this.ctm = this.geometry.concat(saved, matrix);
        try {
            run();
        } finally {
            this.ctm = saved;
        }
    }

    private transforms(node: SvgNode, style: ComputedStyle): Matrix4 {
        // CSS Transforms 2 §11: on clipPath, the gradients and pattern a transform with three-dimensional functions is ignored.
        const values: Readonly<Record<string, CssValue>> = style.values;
        if (node.element === this.untransformed || this.boxless(style)
            || ["transform", "translate", "rotate", "scale", "offset-path"].every((property: string) => values[property] === undefined || this.keyword(values[property]) === "none")) {
            return SvgGeometry.IDENTITY4;
        }
        const reference: Box = this.reference(node, style);
        const matrix: Matrix4 = this.geometry.spatial(values, reference, this.motionPlacement(node, style, reference));
        return FLAT_TRANSFORMS.has(this.styles.localName(node.element)) && !this.geometry.planar(matrix) ? SvgGeometry.IDENTITY4 : matrix;
    }

    private motionPlacement(node: SvgNode, style: ComputedStyle, reference: Box): Placement | undefined {
        // Motion Path 1 §2.1: in SVG every coord box is the view box; the box of the element is its object bounding box.
        const value: CssValue | undefined = style.values["offset-path"];
        if (!MotionPath.moves(value)) {
            return undefined;
        }
        const border: Box = this.ownBox(node, style, "fill") ?? [0, 0, 0, 0];
        const frame: MotionFrame = { area: [-border[0], -border[1], this.width, this.height], radii: [] };
        const url: string | undefined = MotionPath.url(value);
        const target: readonly [XMLElement, SvgStyles] | undefined = url === undefined ? undefined : this.lookup(url);
        const shape: SvgPath | undefined = target === undefined ? undefined : this.referencedShape(target[0], target[1], this.width, this.height);
        if (shape !== undefined) {
            frame.shape = shape;
        }
        return this.motion.placement(style.values, border, reference, frame);
    }

    referencedShape(element: XMLElement, styles: SvgStyles, width: number, height: number): SvgPath | undefined {
        if (!styles.isSvg(element) || !SHAPES.has(styles.localName(element))) {
            return undefined;
        }
        const [node, style]: readonly [SvgNode, ComputedStyle] = styles.placed(element);
        return this.shapePath(node, style, styles, width, height);
    }

    private transform(node: SvgNode, style: ComputedStyle): Matrix {
        // The transform of an element that cannot have a three-dimensional one.
        return this.geometry.flatten(this.spatial(node, style)) ?? SvgGeometry.IDENTITY;
    }

    private reference(node: SvgNode, style: ComputedStyle): Box {
        // CSS Transforms 1 §6.1: transform-box view-box is the viewport of the element's user space, fill-box and content-box
        // its object bounding box, and stroke-box and border-box its stroke bounding box.
        const box: string = this.keyword(style.values["transform-box"]) ?? "view-box";
        return box === "view-box" ? [0, 0, this.width, this.height] : this.ownBox(node, style, box === "stroke-box" || box === "border-box" ? "stroke" : "fill") ?? [0, 0, 0, 0];
    }

    private perspective(node: SvgNode): Matrix4 {
        // CSS Transforms 2 §4.1.1: the perspective of the parent, about its perspective-origin in its reference box.
        const parent: SvgNode | undefined = node.parent;
        if (node.element === this.untransformed || parent === undefined || FLAT_TRANSFORMS.has(this.styles.localName(parent.element))) {
            return SvgGeometry.IDENTITY4;
        }
        const style: ComputedStyle = this.styles.style(parent);
        const distance: CssValue | undefined = style.values["perspective"];
        if (distance === undefined || this.keyword(distance) === "none" || this.boxless(style)) {
            return SvgGeometry.IDENTITY4;
        }
        return this.geometry.perspectiveOf(this.styles.pixels(distance, 0), style.values, this.reference(parent, style));
    }

    private use(node: SvgNode, style: ComputedStyle): void {
        // SVG 2 §5.5: the referenced element is rendered as an instance that inherits from the use element, moved by x and
        // y; a reference to an ancestor, or a cycle, is in error.
        const target: readonly [XMLElement, SvgStyles] | undefined = this.target(node.element);
        if (target === undefined || this.active.has(target[0]) || !target[1].isSvg(target[0])) {
            return;
        }
        for (let ancestor: SvgNode | undefined = node; ancestor !== undefined; ancestor = ancestor.parent) {
            if (ancestor.element === target[0]) {
                return;
            }
        }
        const [element, styles]: readonly [XMLElement, SvgStyles] = target;
        const instance: SvgNode = { element };
        const name: string = styles.localName(element);
        const translation: Matrix = this.offset(style);
        const size: readonly [number, number] = [this.styles.pixels(style.values["width"], this.width), this.styles.pixels(style.values["height"], this.height)];
        const host: SvgStyles = this.styles;
        const instanced: () => void = () => this.inDocument(styles, this.width, this.height, this.context, this.contextBox, () => {
            const outer: readonly [SvgNode, ComputedStyle, SvgStyles, Matrix] | undefined = this.hosts.get(element);
            this.hosts.set(element, [node, style, host, translation]);
            this.uses.push(node.element);
            try {
                if (name !== "symbol" && name !== "svg") {
                    this.render(instance, style);
                    return;
                }
                const instanceStyle: ComputedStyle = styles.style(instance, style);
                const [box, reference]: readonly [Box, readonly [number | undefined, number | undefined] | undefined] = this.usedViewport(instance, instanceStyle, style, size);
                this.effects(instance, instanceStyle, SvgGeometry.IDENTITY, () => this.viewport(instance, instanceStyle, box, reference));
            } finally {
                this.uses.pop();
                if (outer === undefined) {
                    this.hosts.delete(element);
                } else {
                    this.hosts.set(element, outer);
                }
            }
        });
        // The effects of the use element read its bounding box, which is the one of the element it references, so that element is guarded only
        // while it is drawn and not while the effects are set up.
        const guarded: () => void = () => this.guarded(element, instanced);
        if (this.boxless(style)) {
            guarded();
            return;
        }
        this.effects(node, style, translation, guarded);
    }

    private usedViewport(instance: SvgNode, style: ComputedStyle, useStyle: ComputedStyle, size: readonly [number, number]): readonly [Box, readonly [number | undefined, number | undefined] | undefined] {
        // SVG 2 §5.5.2: the width and height of the use element, unless auto, replace those of an svg or symbol; §5.4.1: a
        // symbol has a reference point.
        const element: XMLElement = instance.element;
        const own: Box = this.rectangle(style);
        const reference: readonly [number | undefined, number | undefined] | undefined = this.styles.localName(element) === "symbol"
            ? [this.referencePoint(element, "refX", own[2], style), this.referencePoint(element, "refY", own[3], style)] : undefined;
        return [[own[0], own[1], this.keyword(useStyle.values["width"]) === "auto" ? own[2] : size[0], this.keyword(useStyle.values["height"]) === "auto" ? own[3] : size[1]], reference];
    }

    private referencePoint(element: XMLElement, attribute: string, size: number, style: ComputedStyle): number | undefined {
        // SVG 2 §13.7.1: left, center and right, or top, center and bottom, are 0%, 50% and 100%.
        const value: string | undefined = this.styles.attribute(element, attribute);
        if (value === undefined) {
            return undefined;
        }
        const keyword: number | undefined = REFERENCE_KEYWORDS[value.trim()];
        return keyword !== undefined ? keyword * size : this.styles.length(value, style, size);
    }

    target(element: XMLElement): readonly [XMLElement, SvgStyles] | undefined {
        const href: string | undefined = this.styles.href(element);
        return href === undefined ? undefined : this.lookup(href);
    }

    lookup(href: string): readonly [XMLElement, SvgStyles] | undefined {
        // SVG 2 §5.5 and §16.1.3: a reference without a fragment names the root of the referenced document.
        const url: string = this.styles.resolve(href);
        const hash: number = url.indexOf("#");
        const address: string = hash < 0 ? url : url.substring(0, hash);
        const fragment: string = hash < 0 ? "" : BaseUrls.percentDecoded(url.substring(hash + 1)).toString("utf8");
        const styles: SvgStyles | undefined = address === this.styles.url.split("#")[0] ? this.styles : this.images.styles(address);
        const element: XMLElement | undefined = styles === undefined ? undefined : (fragment.length === 0 ? styles.root : styles.element(fragment));
        return element === undefined || styles === undefined ? undefined : [element, styles];
    }

    private guarded(element: XMLElement, draw: () => void): void {
        if (this.active.has(element)) {
            return;
        }
        this.active.add(element);
        try {
            draw();
        } finally {
            this.active.delete(element);
        }
    }

    private shape(node: SvgNode, style: ComputedStyle): void {
        // SVG 2 §13.8: the fill, the stroke and the markers, in the order paint-order gives.
        const path: SvgPath | undefined = this.path(node, style);
        if (path === undefined || this.hidden(style)) {
            return;
        }
        for (const operation of this.paintOrder(style)) {
            if (operation === "fill") {
                if (this.styles.localName(node.element) !== "line") {
                    this.fill(path, node, style);
                }
            } else if (operation === "stroke") {
                this.knockedStroke(path, node, style);
            } else {
                this.markers(path, node, style);
            }
        }
    }

    hidden(style: ComputedStyle): boolean {
        const visibility: string | undefined = this.keyword(style.values["visibility"]);
        return visibility === "hidden" || visibility === "collapse" || visibility === "force-hidden";
    }

    paintOrder(style: ComputedStyle): Array<string> {
        const value: CssValue | undefined = style.values["paint-order"];
        const named: Array<string> = (value === undefined ? [] : (value.kind === "list" ? value.items : [value]))
            .map((item: CssValue) => this.keyword(item) ?? "").filter((name: string) => name === "fill" || name === "stroke" || name === "markers");
        return [...named, ...["fill", "stroke", "markers"].filter((name: string) => !named.includes(name))];
    }

    private path(node: SvgNode, style: ComputedStyle): SvgPath | undefined {
        // SVG 2 §10: the equivalent path of each shape; a size of zero disables its rendering.
        const styles: SvgStyles = this.styles;
        const values: Readonly<Record<string, CssValue>> = style.values;
        switch (styles.localName(node.element)) {
            case "rect": {
                const box: Box = [styles.pixels(values["x"], this.width), styles.pixels(values["y"], this.height),
                    this.keyword(values["width"]) === "auto" ? 0 : styles.pixels(values["width"], this.width),
                    this.keyword(values["height"]) === "auto" ? 0 : styles.pixels(values["height"], this.height)];
                if (box[2] <= 0 || box[3] <= 0) {
                    return undefined;
                }
                // §10.2: "A computed value of zero for either dimension" gives "a rectangle without corner rounding".
                const [rx, ry]: readonly [number, number] = this.radii(values["rx"], values["ry"], box[2], box[3]);
                return rx === 0 || ry === 0 ? this.geometry.rectangle(box[0], box[1], box[2], box[3], 0, 0)
                    : this.geometry.rectangle(box[0], box[1], box[2], box[3], Math.min(rx, box[2] / 2), Math.min(ry, box[3] / 2));
            }
            case "circle": {
                const r: number = styles.pixels(values["r"], Math.hypot(this.width, this.height) / Math.SQRT2);
                return r <= 0 ? undefined : this.geometry.ellipse(styles.pixels(values["cx"], this.width), styles.pixels(values["cy"], this.height), r, r);
            }
            case "ellipse": {
                const [rx, ry]: readonly [number, number] = this.radii(values["rx"], values["ry"], this.width, this.height);
                return rx <= 0 || ry <= 0 ? undefined : this.geometry.ellipse(styles.pixels(values["cx"], this.width), styles.pixels(values["cy"], this.height), rx, ry);
            }
            case "line": {
                const coordinate: (attribute: string, basis: number) => number = (attribute: string, basis: number): number =>
                    styles.length(styles.attribute(node.element, attribute) ?? "0", style, basis) ?? 0;
                return this.geometry.parse("M" + coordinate("x1", this.width) + " " + coordinate("y1", this.height) + "L" + coordinate("x2", this.width) + " " + coordinate("y2", this.height));
            }
            case "polyline":
            case "polygon": {
                const points: string | undefined = styles.attribute(node.element, "points");
                return points === undefined ? undefined : this.geometry.points(points, styles.localName(node.element) === "polygon");
            }
            default: {
                const data: CssValue | undefined = values["d"];
                const path: SvgPath | undefined = data !== undefined && data.kind === "string" ? this.geometry.parse(data.value) : undefined;
                return path === undefined || path.verbs.length === 0 ? undefined : path;
            }
        }
    }

    private radii(rx: CssValue | undefined, ry: CssValue | undefined, width: number, height: number): readonly [number, number] {
        // SVG 2 §10.2: an auto radius takes the other one, and both auto are zero.
        const autoX: boolean = rx === undefined || this.keyword(rx) === "auto";
        const autoY: boolean = ry === undefined || this.keyword(ry) === "auto";
        if (autoX && autoY) {
            return [0, 0];
        }
        const x: number = autoX ? this.styles.pixels(ry, height) : this.styles.pixels(rx, width);
        return [x, autoY ? x : this.styles.pixels(ry, height)];
    }

    fill(path: SvgPath, node: SvgNode, style: ComputedStyle, holder: SvgNode = node): void {
        // A shape grown by the thin stroke is one path only for nonzero; with evenodd the stroke around it is filled apart.
        const evenOdd: boolean = this.keyword(style.values["fill-rule"]) === "evenodd";
        const shapes: ReadonlyArray<readonly [SvgPath, boolean]> = this.growth <= 0 ? [[path, evenOdd]] : (evenOdd
            ? [[path, true], [this.geometry.strokeOutline(path, this.thinStroke(), this.tolerance(), PathGeometry.IDENTITY3), false]]
            : [[this.geometry.thickened(path, this.thinStroke(), this.tolerance()), false]]);
        const layers: ReadonlyArray<CssValue | undefined> = this.imageList(holder, style, "fill-image");
        for (const [shape, rule] of shapes) {
            // CSS Fill and Stroke 3 §3.3.1: "the fill color must only be drawn if the final layer of fill-image is none" or invalid.
            if (layers[layers.length - 1] === undefined) {
                this.pdf.content.save();
                if (this.paintWith(style.values["fill"], this.fraction(style.values["fill-opacity"]), false, node, style, undefined) && this.outline(shape)) {
                    this.painted(rule);
                }
                this.pdf.content.restore();
            }
            this.paintShapeImages(layers, "fill", node, holder, style, () => this.outline(shape), rule, this.geometry.bounds(shape, SvgGeometry.IDENTITY));
        }
    }

    private paintShapeImages(layers: ReadonlyArray<CssValue | undefined>, prefix: string, node: SvgNode, holder: SvgNode, style: ComputedStyle, emit: () => boolean,
        evenOdd: boolean, painting: Box | undefined): void {
        this.paintImages(layers, prefix, holder, style, painting, (item: CssValue, opacity: number): void => {
            if (this.paintWith(item, opacity, false, node, style, undefined, holder) && emit()) {
                this.painted(evenOdd);
            }
        }, (paint: () => void): void => {
            if (emit()) {
                this.pdf.content.clip(evenOdd);
                paint();
            }
        });
    }

    imageList(node: SvgNode, style: ComputedStyle, property: string): ReadonlyArray<CssValue | undefined> {
        // §3.1: none and an invalid image are layers too, so they keep their places in the list.
        const value: CssValue | undefined = style.values[property];
        if (value === undefined) {
            return [];
        }
        const items: ReadonlyArray<CssValue> = value.kind === "list" && value.separator === "comma" ? value.items : [value];
        return items.map((item: CssValue): CssValue | undefined => {
            const child: number | undefined = this.childIndex(item);
            // §2.1: "If there is no such child, behaves as none."
            const none: boolean = this.keyword(item) === "none" || (child !== undefined ? this.childServer(node, child) === undefined
                : this.isImage(item) && this.imagePainter(node.element).natural(item, style) === undefined);
            return none ? undefined : item;
        });
    }

    private isImage(value: CssValue): boolean {
        // What is not painted as an <image> is an SVG paint server, named by its URL or as a child of the element.
        if (value.kind === "url") {
            // A paint server is named by a fragment; a file read to look for one without it would be parsed as XML.
            const hash: number = value.href.indexOf("#");
            if (hash < 0 || value.href.startsWith("xywh=", hash + 1)) {
                return true;
            }
            const target: readonly [XMLElement, SvgStyles] | undefined = this.lookup(value.href);
            return target === undefined || !target[1].isSvg(target[0]) || !PAINT_SERVERS.has(target[1].localName(target[0]));
        }
        return this.childIndex(value) === undefined;
    }

    private childIndex(value: CssValue | undefined): number | undefined {
        // §2.1: child(n) is 1-indexed; 0 stands here for child, which is the last one.
        if (value !== undefined && value.kind === "function" && value.name.toLowerCase() === "child") {
            const argument: CssValue | undefined = value.args[0];
            return argument !== undefined && argument.kind === "number" ? argument.value : undefined;
        }
        return this.keyword(value) === "child" ? 0 : undefined;
    }

    private childServer(node: SvgNode, index: number): XMLElement | undefined {
        const servers: Array<XMLElement> = node.element.getChildren().filter((child: XMLElement) => this.styles.isSvg(child) && PAINT_SERVERS.has(this.styles.localName(child)));
        return servers[index === 0 ? servers.length - 1 : index - 1];
    }

    paintImages(layers: ReadonlyArray<CssValue | undefined>, prefix: string, holder: SvgNode, style: ComputedStyle, painting: Box | undefined,
        server: (item: CssValue, opacity: number) => void, cover: (paint: () => void) => void): void {
        // §3.3.3: "the fill color/images are intersected with" the glyphs or the shape, which cover does, and a paint server paints them.
        const opacity: number = this.fraction(style.values[prefix + "-opacity"]);
        if (opacity <= 0 || this.collecting || painting === undefined) {
            return;
        }
        for (let index: number = layers.length - 1; index >= 0; index--) {
            const item: CssValue | undefined = layers[index];
            if (item === undefined) {
                continue;
            }
            this.pdf.content.save();
            if (!this.isImage(item)) {
                server(item, opacity);
            } else {
                const origin: Box | undefined = this.originArea(holder, style, prefix);
                if (origin !== undefined && origin[2] > 0 && origin[3] > 0) {
                    cover((): void => {
                        this.alpha(opacity, false);
                        this.tileImage(item, index, holder, style, prefix, origin, painting);
                    });
                }
            }
            this.pdf.content.restore();
        }
    }

    private tileImage(image: CssValue, index: number, node: SvgNode, style: ComputedStyle, prefix: string, origin: Box, painting: Box): void {
        const painter: ImagePainter = this.imagePainter(node.element);
        const layer: TileLayer = painter.maskTile(this.layerOf(style.values[prefix + "-position"], index), this.layerOf(style.values[prefix + "-size"], index),
            this.layerOf(style.values[prefix + "-repeat"], index));
        const draw: () => void = (): void => painter.tile(image, layer, { x: origin[0], y: origin[1], width: origin[2], height: origin[3] },
            { x: painting[0], y: painting[1], width: painting[2], height: painting[3] }, SvgGeometry.IDENTITY, style, this.pdf);
        if (this.projection === undefined) {
            draw();
        } else {
            this.projectedPaint(painting, style, draw);
        }
    }

    private projectedPaint(area: Box, style: ComputedStyle, draw: () => void): void {
        // PDF draws only affine maps, so what a projection shows is rasterized and then resampled through it.
        if (area[2] <= 0 || area[3] <= 0) {
            return;
        }
        const projection: Homography = this.projection as Homography;
        const density: number = Math.min(this.scale / FINEST_PIXEL, Math.sqrt(LARGEST_IMAGE / (area[2] * area[3])));
        let found: Coverage;
        delete this.projection;
        try {
            found = this.rasterize(area, density, draw);
        } finally {
            this.setProjection(projection);
        }
        const pixels: Buffer = Buffer.alloc(found.alpha.length * 3);
        const alpha: Buffer = Buffer.alloc(found.alpha.length);
        for (let index: number = 0; index < found.alpha.length; index++) {
            const covered: number = Math.min(1, Math.max(0, found.alpha[index]));
            alpha[index] = Math.round(covered * 255);
            for (let channel: number = 0; covered > 0 && channel < 3; channel++) {
                pixels[index * 3 + channel] = Math.round(Math.min(1, Math.max(0, found.color[index * 3 + channel] / covered)) * 255);
            }
        }
        const samples: ImageSamples = { width: found.width, height: found.height, channels: 3, bits: 8, pixels, alpha };
        this.transformed([1, 0, 0, 1, area[0], area[1]], () => this.resampledSamples(samples, PdfColorSpaces.RGB, area[2], area[3], style));
    }

    private originArea(node: SvgNode, style: ComputedStyle, prefix: string): Box | undefined {
        // §3.3.3: match-parent uses the positioning area of the parent; what an ancestor names is brought to the user space
        // of the element through the transforms between them.
        let current: SvgNode = node;
        let own: ComputedStyle = style;
        let matrix: Matrix = SvgGeometry.IDENTITY;
        let styles: SvgStyles = this.styles;
        let keyword: string = this.keyword(own.values[prefix + "-origin"]) ?? "match-parent";
        while (keyword === "match-parent") {
            // SVG 2 §5.5: the parent of an instance is its use element, which also moves it by x and y.
            const host: readonly [SvgNode, ComputedStyle, SvgStyles, Matrix] | undefined = this.hosts.get(current.element);
            if (host === undefined && current.parent === undefined) {
                break;
            }
            // SVG 2 §8.5: a transform does not apply to the elements inside a text.
            if (this.textRoot(current, styles) === undefined) {
                matrix = this.geometry.concat(this.transform(current, own), matrix);
            }
            if (host !== undefined) {
                matrix = this.geometry.concat(host[3], matrix);
                [current, own, styles] = host;
            } else {
                [current, own] = styles.placed((current.parent as SvgNode).element);
            }
            keyword = this.keyword(own.values[prefix + "-origin"]) ?? "match-parent";
        }
        const stroked: boolean = keyword === "stroke-box" || keyword === "border-box";
        const name: string = styles.localName(current.element);
        const viewport: boolean = keyword === "match-parent" || ((name === "svg" || name === "symbol") && keyword !== "fill-box" && keyword !== "stroke-box");
        const kind: string = stroked ? "stroke" : "fill";
        const root: SvgNode | undefined = viewport ? undefined : this.textRoot(current, styles);
        if (current === node && !viewport && root === undefined) {
            return this.ownBox(node, style, kind);
        }
        let box: Box | undefined;
        if (viewport) {
            box = this.viewports.get(current.element) ?? [0, 0, this.width, this.height];
        } else {
            this.inDocument(styles, this.width, this.height, this.context, this.contextBox, () => {
                if (root !== undefined) {
                    const cells: Box | undefined = this.text.bbox(root, styles.placed(root.element)[1], current.element);
                    const half: number = stroked ? this.strokeHalf(own) : 0;
                    box = cells === undefined ? undefined : [cells[0] - half, cells[1] - half, cells[2] + 2 * half, cells[3] + 2 * half];
                } else if (name === "svg" || name === "symbol") {
                    box = this.childrenBox(current, own, kind);
                } else {
                    box = this.boxOfAncestor(current, own, kind);
                }
            });
        }
        const inverse: Matrix | undefined = this.geometry.invert(matrix);
        return box === undefined || inverse === undefined ? undefined : this.geometry.transformBox(inverse, box);
    }

    private boxOfAncestor(node: SvgNode, style: ComputedStyle, kind: string): Box | undefined {
        // The element that a use element instances is being drawn, and its box is still part of that of the use element.
        const target: readonly [XMLElement, SvgStyles] | undefined = this.styles.localName(node.element) === "use" ? this.target(node.element) : undefined;
        const held: boolean = target !== undefined && this.active.delete(target[0]);
        try {
            return this.bbox(node, style, kind);
        } finally {
            if (held) {
                this.active.add((target as readonly [XMLElement, SvgStyles])[0]);
            }
        }
    }

    private textRoot(node: SvgNode, styles: SvgStyles): SvgNode | undefined {
        for (let current: SvgNode | undefined = node.parent; current !== undefined; current = current.parent) {
            if (styles.localName(current.element) === "text") {
                return current;
            }
        }
        return undefined;
    }

    private strokeHalf(style: ComputedStyle): number {
        // CSS Fill and Stroke 3 §4.2.2: an inset stroke stays inside the glyphs, and an outset one reaches its whole width out of them.
        return this.align(style) === "inset" ? 0 : this.shapeWidth(style) / 2;
    }

    private thinStroke(): StrokeStyle {
        // CSS Fonts 4 §2.8: "a thin stroke around each glyph", with the initial stroke-linejoin and stroke-miterlimit (SVG 2 §13.5).
        return { width: this.growth, cap: "butt", extension: "miter", shape: "fallback", limit: MITER_LIMIT };
    }

    stroke(path: SvgPath, node: SvgNode, style: ComputedStyle, holder: SvgNode = node): void {
        // CSS Fill and Stroke 3 §4.4.1: stroke is the colour of the final layer, drawn only if stroke-image has no image there.
        const layers: ReadonlyArray<CssValue | undefined> = this.imageList(holder, style, "stroke-image");
        if (layers[layers.length - 1] === undefined) {
            this.colorStroke(path, node, style);
        }
        if (layers.every((layer: CssValue | undefined) => layer === undefined)) {
            return;
        }
        const nonScaling: boolean = this.hasEffect(style, "non-scaling-stroke");
        const limit: CssValue | undefined = style.values["stroke-miterlimit"];
        const reach: number = this.growth + this.shapeWidth(style) * Math.max(Math.SQRT2, limit !== undefined && limit.kind === "number" ? limit.value : MITER_LIMIT);
        const bounds: Box | undefined = this.geometry.bounds(path, SvgGeometry.IDENTITY);
        const painting: Box | undefined = nonScaling ? this.localArea()
            : (bounds === undefined ? undefined : [bounds[0] - reach, bounds[1] - reach, bounds[2] + 2 * reach, bounds[3] + 2 * reach]);
        this.paintShapeImages(layers, "stroke", node, holder, style, () => {
            const align: string = this.align(style);
            if (align !== "center") {
                this.sideOf(path, style, align === "inset");
            }
            return this.growth > 0 && this.projection === undefined && !nonScaling ? this.grownStroke(path, style) : this.strokeArea(path, style);
        }, false, painting);
    }

    private colorStroke(path: SvgPath, node: SvgNode, style: ComputedStyle): void {
        // SVG 2 §13.6: a non-scaling stroke is drawn in the coordinates of the image, not of the element; through a projection
        // the stroke's shape is filled, since the projection changes its width from place to place.
        this.pdf.content.save();
        const projected: boolean = this.projection !== undefined;
        const nonScaling: boolean = this.hasEffect(style, "non-scaling-stroke");
        const grown: boolean = this.growth > 0 && !projected && !nonScaling;
        const align: string = this.align(style);
        const dashes: readonly [ReadonlyArray<number>, number] | undefined = this.dashes(path, style);
        const shaped: boolean = this.shaped(this.outlineStyle(style, 1, dashes));
        if (this.paintWith(style.values["stroke"], this.fraction(style.values["stroke-opacity"]), !projected && !grown && !shaped, node, style, undefined)) {
            if (align !== "center") {
                this.sideOf(path, style, align === "inset");
            }
            if (grown) {
                if (this.grownStroke(path, style)) {
                    this.painted(false);
                }
            } else if (projected || shaped) {
                if (this.strokeArea(path, style)) {
                    this.painted(false);
                }
            } else {
                const inverse: Matrix | undefined = nonScaling ? this.geometry.invert(this.imageMatrix()) : undefined;
                if (inverse !== undefined) {
                    this.pdf.content.transform(inverse[0], inverse[1], inverse[2], inverse[3], inverse[4], inverse[5]);
                }
                if (this.strokeStyle(style, path)) {
                    this.geometry.emit(path, inverse === undefined ? undefined : this.imageMatrix(), this.pdf.content);
                    this.pdf.content.stroke();
                }
            }
        }
        this.pdf.content.restore();
    }

    private grownStroke(path: SvgPath, style: ComputedStyle): boolean {
        // A wider stroke would not grow the ends of butt caps or the corners of bevel joins as the thin stroke does.
        const width: number = this.shapeWidth(style);
        const dashes: readonly [ReadonlyArray<number>, number] | undefined = this.dashes(path, style);
        if (width <= 0 || this.onlyEmptyDashes(dashes, style)) {
            return false;
        }
        const shape: SvgPath = this.geometry.strokeOutline(path, this.outlineStyle(style, width, dashes), this.tolerance(), SvgGeometry.IDENTITY3);
        return this.outline(this.geometry.thickened(shape, this.thinStroke(), this.tolerance()));
    }

    strokeArea(path: SvgPath, style: ComputedStyle): boolean {
        // SVG 2 §13.6: a non-scaling stroke is shaped in the coordinates of the image, where its width is given.
        const projection: Homography = this.projection ?? SvgGeometry.IDENTITY3;
        const width: number = this.shapeWidth(style);
        if (width <= 0) {
            return false;
        }
        const dashes: readonly [ReadonlyArray<number>, number] | undefined = this.dashes(path, style);
        if (this.onlyEmptyDashes(dashes, style)) {
            return false;
        }
        const stroke: StrokeStyle = this.outlineStyle(style, width, dashes);
        if (!this.hasEffect(style, "non-scaling-stroke")) {
            return this.outline(this.geometry.strokeOutline(path, stroke, this.tolerance(), projection));
        }
        const inverse: Matrix | undefined = this.geometry.invert(this.imageMatrix());
        if (inverse === undefined) {
            return false;
        }
        const tolerance: number = this.imageTolerance();
        const image: SvgPath = this.geometry.projectedLines(path, this.geometry.composeHomography(this.geometry.planarHomography(this.imageMatrix()), projection), tolerance);
        const shape: SvgPath = this.geometry.strokeOutline(image, stroke, tolerance, SvgGeometry.IDENTITY3);
        this.geometry.emit(this.geometry.transformPath(shape, inverse), undefined, this.pdf.content);
        return shape.verbs.length > 0;
    }

    private sideOf(path: SvgPath, style: ComputedStyle, inset: boolean): void {
        // CSS Fill and Stroke 3 §4.2.2: an inset stroke lies in the fill area and an outset one outside it, so the stroke, drawn twice as wide, is
        // cut to the shape or to what is around it; the shape and a rectangle larger than any stroke make the outside by the even-odd rule.
        const evenOdd: boolean = this.keyword(style.values["fill-rule"]) === "evenodd";
        if (inset) {
            if (this.outline(path)) {
                this.pdf.content.clip(evenOdd);
            }
            return;
        }
        this.pdf.content.rectangle(-OUTSIDE, -OUTSIDE, 2 * OUTSIDE, 2 * OUTSIDE);
        this.outline(path);
        this.pdf.content.clip(true);
    }

    private words(value: CssValue | undefined): ReadonlyArray<string> {
        const items: ReadonlyArray<CssValue> = value === undefined ? [] : (value.kind === "list" ? value.items : [value]);
        return items.flatMap((item: CssValue): Array<string> => item.kind === "ident" ? [item.lower] : []);
    }

    shapedStroke(style: ComputedStyle): boolean {
        return this.align(style) !== "center" || this.shaped(this.outlineStyle(style, 1, this.dashes(undefined, style)));
    }

    align(style: ComputedStyle): string {
        // Fill and Stroke 3 and SVG Strokes name these strokes differently; the newer specification's property wins unless it is at its
        // initial value.
        const own: string | undefined = this.keyword(style.values["stroke-align"]);
        if (own !== undefined && own !== "center") {
            return own;
        }
        const alignment: string | undefined = this.keyword(style.values["stroke-alignment"]);
        return alignment === "inner" ? "inset" : (alignment === "outer" ? "outset" : "center");
    }

    private cornerLength(style: ComputedStyle): number | undefined {
        const own: CssValue | undefined = style.values["stroke-dash-corner"];
        const corner: CssValue | undefined = own === undefined || this.keyword(own) === "none" ? style.values["stroke-dashcorner"] : own;
        return corner === undefined || this.keyword(corner) === "none" ? undefined : this.styles.pixels(corner, 0);
    }

    shapeWidth(style: ComputedStyle): number {
        // CSS Fill and Stroke 3 §4.2.2: an inset or outset stroke lies on one side of the outline, so it is drawn twice as wide and cut to that side.
        return this.strokeWidth(style) * (this.align(style) === "center" ? 1 : 2);
    }

    private joinOf(style: ComputedStyle, shape: boolean): readonly [string, string] {
        // §4.2.4: an omitted extension is crop and an omitted limit shape is fallback; §4.2.2: an inset stroke ignores stroke-linejoin, and the
        // outline "offset orthogonal from the outline into the fill area" goes round a corner.
        if (shape && this.align(style) === "inset") {
            return ["crop", "round"];
        }
        const words: ReadonlyArray<string> = this.words(style.values["stroke-linejoin"]);
        if (words.length === 0) {
            return ["miter", "fallback"];
        }
        return [words.find((word: string) => word === "crop" || word === "arcs" || word === "miter") ?? "crop",
            words.find((word: string) => word === "bevel" || word === "round" || word === "fallback") ?? "fallback"];
    }

    private shaped(stroke: StrokeStyle): boolean {
        // PDF strokes crop joins as bevel or round joins with a miter limit of 1, and miter with fallback as it does; the other joins,
        // and the corner dashes and the justified dashes of §4.3.3, are shaped here.
        return !((stroke.extension === "crop" || (stroke.extension === "miter" && stroke.shape === "fallback")) && stroke.corner === undefined && stroke.justify === undefined);
    }

    private outlineStyle(style: ComputedStyle, width: number, dashes: readonly [ReadonlyArray<number>, number] | undefined): StrokeStyle {
        const limit: CssValue | undefined = style.values["stroke-miterlimit"];
        const join: readonly [string, string] = this.joinOf(style, true);
        const stroke: StrokeStyle = {
            width, cap: this.keyword(style.values["stroke-linecap"]) ?? "butt", extension: join[0], shape: join[1],
            limit: Math.max(1, limit !== undefined && limit.kind === "number" ? limit.value : 4)
        };
        if (dashes === undefined) {
            return stroke;
        }
        stroke.dashes = dashes;
        const corner: number | undefined = this.cornerLength(style);
        if (corner !== undefined) {
            stroke.corner = corner;
        }
        const own: ReadonlyArray<string> = this.words(style.values["stroke-dash-justify"]);
        const strict: boolean = own.length === 0 || own.includes("none");
        const justify: ReadonlyArray<string> = strict ? this.words(style.values["stroke-dashadjust"]) : own;
        if (justify.length > 0 && !justify.includes("none")) {
            stroke.justify = {
                mode: justify.includes("stretch") ? "stretch" : (justify.includes("compress") ? "compress" : ""), dashes: justify.includes("dashes"),
                gaps: justify.includes("gaps"), strict
            };
        }
        return stroke;
    }

    strokeStyle(style: ComputedStyle, path: SvgPath | undefined): boolean {
        // SVG 2 §13.5: no stroke is painted without a width.
        const width: number = path === undefined ? this.strokeWidth(style) : this.shapeWidth(style);
        const dashes: readonly [ReadonlyArray<number>, number] | undefined = this.dashes(path, style);
        if (width <= 0 || this.onlyEmptyDashes(dashes, style)) {
            return false;
        }
        this.pdf.content.lineWidth(width);
        this.pdf.content.lineCap(CAPS[this.keyword(style.values["stroke-linecap"]) ?? "butt"] ?? 0);
        const join: readonly [string, string] = this.joinOf(style, path !== undefined);
        const crop: boolean = join[0] === "crop";
        this.pdf.content.lineJoin(crop ? (join[1] === "round" ? JOINS["round"] : JOINS["bevel"]) : JOINS["miter"]);
        const limit: CssValue | undefined = style.values["stroke-miterlimit"];
        this.pdf.content.miterLimit(crop ? 1 : Math.max(1, limit !== undefined && limit.kind === "number" ? limit.value : 4));
        if (dashes !== undefined) {
            this.pdf.content.dash(dashes[0], dashes[1]);
        }
        return true;
    }

    private buttCaps(style: ComputedStyle): boolean {
        return (this.keyword(style.values["stroke-linecap"]) ?? "butt") === "butt";
    }

    private onlyEmptyDashes(dashes: readonly [ReadonlyArray<number>, number] | undefined, style: ComputedStyle): boolean {
        // CSS Fill and Stroke 3 §4.3.3: a corner dash is painted whatever the pattern between the corners is.
        if (this.cornerLength(style) !== undefined) {
            return false;
        }
        return dashes !== undefined && this.buttCaps(style) && dashes[0].every((length: number, index: number) => index % 2 === 1 || length === 0);
    }

    private withoutEmptyDashes(lengths: ReadonlyArray<number>, offset: number, style: ComputedStyle): readonly [ReadonlyArray<number>, number] {
        // A zero-length dash is only its caps, and a butt cap has no area, yet a renderer may mark a line of pixels there, so its
        // place joins the gaps next to it; the pattern starts at a dash that remains, and the offset follows it.
        const first: number = lengths.findIndex((length: number, index: number) => index % 2 === 0 && length > 0);
        if (first < 0 || !this.buttCaps(style) || lengths.every((length: number, index: number) => index % 2 === 1 || length > 0)) {
            return [lengths, offset];
        }
        const merged: Array<number> = [];
        for (let step: number = 0; step < lengths.length; step += 2) {
            const at: number = (first + step) % lengths.length;
            if (lengths[at] > 0) {
                merged.push(lengths[at], lengths[at + 1]);
            } else {
                merged[merged.length - 1] += lengths[at + 1];
            }
        }
        const total: number = merged.reduce((sum: number, length: number) => sum + length, 0);
        const shift: number = lengths.slice(0, first).reduce((sum: number, length: number) => sum + length, 0);
        return [merged, ((offset - shift) % total + total) % total];
    }

    shapePath(node: SvgNode, style: ComputedStyle, styles: SvgStyles, width: number = this.width, height: number = this.height): SvgPath | undefined {
        let path: SvgPath | undefined;
        this.inDocument(styles, width, height, this.context, this.contextBox, () => {
            path = this.path(node, style);
        });
        return path;
    }

    elementTransform(node: SvgNode, style: ComputedStyle, styles: SvgStyles): Matrix4 {
        let matrix: Matrix4 = SvgGeometry.IDENTITY4;
        this.inDocument(styles, this.width, this.height, this.context, this.contextBox, () => {
            matrix = this.geometry.multiply4(this.perspective(node), this.spatial(node, style));
        });
        return matrix;
    }

    private strokeWidth(style: ComputedStyle): number {
        return this.styles.pixels(style.values["stroke-width"], Math.hypot(this.width, this.height) / Math.SQRT2);
    }

    private dashes(path: SvgPath | undefined, style: ComputedStyle): readonly [ReadonlyArray<number>, number] | undefined {
        // SVG 2 §13.5.6 and §9.6.2: an odd list repeats, a negative value or a zero sum turns dashing off, and path-length
        // scales the distances along the path.
        const value: CssValue | undefined = style.values["stroke-dasharray"];
        if (value === undefined || this.keyword(value) === "none") {
            return undefined;
        }
        const diagonal: number = Math.hypot(this.width, this.height) / Math.SQRT2;
        let lengths: Array<number> = (value.kind === "list" ? value.items : [value]).map((item: CssValue) => this.styles.pixels(item, diagonal));
        if (lengths.some((length: number) => length < 0) || lengths.reduce((sum: number, length: number) => sum + length, 0) <= 0) {
            return undefined;
        }
        if (lengths.length % 2 === 1) {
            lengths = [...lengths, ...lengths];
        }
        const authored: CssValue | undefined = style.values["path-length"];
        const pathLength: number | undefined = authored === undefined || this.keyword(authored) === "none" ? undefined : this.styles.pixels(authored, 0);
        if (pathLength === 0 && path !== undefined) {
            // §9.6.1: "A value of zero scaled infinitely must remain zero", and the rest become +Infinity, so the first length
            // above zero never ends.
            return lengths.findIndex((length: number) => length > 0) % 2 === 0 ? undefined : [[0, this.geometry.length(path) + 1], 0];
        }
        const scale: number = pathLength !== undefined && pathLength > 0 && path !== undefined ? this.geometry.length(path) / pathLength : 1;
        return this.withoutEmptyDashes(lengths.map((length: number) => length * scale), this.styles.pixels(style.values["stroke-dashoffset"], diagonal) * scale, style);
    }

    paintWith(value: CssValue | undefined, opacity: number, stroking: boolean, node: SvgNode | undefined, style: ComputedStyle, box: Box | undefined,
        holder: SvgNode | undefined = node): boolean {
        // SVG 2 §13.2: none, a colour, context-fill and context-stroke, or a paint server with an optional fallback colour,
        // which a reference to anything but a paint server falls back to.
        delete this.tiling;
        const keyword: string | undefined = this.keyword(value);
        if (value === undefined || opacity <= 0 || keyword === "none" || this.collecting) {
            return false;
        }
        if (keyword === "context-fill" || keyword === "context-stroke") {
            const context: ComputedStyle | undefined = this.context;
            if (context === undefined) {
                return false;
            }
            const fill: boolean = keyword === "context-fill";
            return this.paintWith(context.values[fill ? "fill" : "stroke"], opacity * this.fraction(context.values[fill ? "fill-opacity" : "stroke-opacity"]), stroking,
                node, context, this.contextBox ?? [0, 0, 0, 0]);
        }
        const child: number | undefined = this.childIndex(value);
        if (child !== undefined) {
            const server: XMLElement | undefined = holder === undefined ? undefined : this.childServer(holder, child);
            return server !== undefined && this.serverPaint([server, this.styles], opacity, stroking, node, style, box);
        }
        const items: ReadonlyArray<CssValue> = value.kind === "list" ? value.items : [value];
        const url: CssValue | undefined = items.find((item: CssValue) => item.kind === "url");
        if (url === undefined || url.kind !== "url") {
            return this.color(value, style, opacity, stroking);
        }
        const target: readonly [XMLElement, SvgStyles] | undefined = this.lookup(url.href);
        if (target !== undefined && target[1].isSvg(target[0]) && PAINT_SERVERS.has(target[1].localName(target[0]))) {
            return this.serverPaint(target, opacity, stroking, node, style, box);
        }
        const fallback: CssValue | undefined = items.find((item: CssValue) => item !== url);
        return fallback !== undefined && this.keyword(fallback) !== "none" && this.color(fallback, style, opacity, stroking);
    }

    private serverPaint(target: readonly [XMLElement, SvgStyles], opacity: number, stroking: boolean, node: SvgNode | undefined, style: ComputedStyle,
        box: Box | undefined): boolean {
        const bounds: Box | undefined = box ?? (node === undefined ? undefined : this.bbox(node, style));
        return target[1].localName(target[0]) === "pattern"
            ? this.pattern(target[0], target[1], opacity, stroking, bounds, this.projection === undefined || node === undefined ? undefined : this.bbox(node, style, "stroke"))
            : this.gradient(target[0], target[1], opacity, stroking, bounds);
    }

    private color(value: CssValue, style: ComputedStyle, opacity: number, stroking: boolean): boolean {
        const color: PdfColor | undefined = this.colors.color(value, style);
        if (color === undefined || color[2] * opacity <= 0) {
            return false;
        }
        this.setColor(color[0], color[1], stroking);
        this.alpha(color[2] * opacity, stroking);
        return true;
    }

    private setColor(space: ColorSpaceResource, components: ReadonlyArray<number>, stroking: boolean): void {
        const name: string = this.pdf.useColorSpace(space);
        if (stroking) {
            this.pdf.content.strokeSpace(name, space.intent);
            this.pdf.content.strokeColor(components);
        } else {
            this.pdf.content.fillSpace(name, space.intent);
            this.pdf.content.fillColor(components);
        }
    }

    private alpha(alpha: number, stroking: boolean): void {
        if (alpha < 1) {
            this.pdf.content.graphicsState(this.pdf.useState(stroking ? 1 : alpha, stroking ? alpha : 1, "Normal"));
        }
    }

    private usePattern(key: string, stroking: boolean): void {
        if (stroking) {
            this.pdf.content.strokePattern(key);
        } else {
            this.pdf.content.fillPattern(key);
        }
    }

    private chain(element: XMLElement, styles: SvgStyles, accepted: ReadonlyArray<string>): Array<readonly [XMLElement, SvgStyles]> {
        // SVG 2 §14.1.1: a paint server takes the attributes and the content it lacks from the one its href names.
        const chain: Array<readonly [XMLElement, SvgStyles]> = [];
        let current: readonly [XMLElement, SvgStyles] | undefined = [element, styles];
        while (current !== undefined && !chain.some((link: readonly [XMLElement, SvgStyles]) => link[0] === current?.[0])) {
            chain.push(current);
            const href: string | undefined = current[1].href(current[0]);
            const saved: SvgStyles = this.styles;
            this.styles = current[1];
            const next: readonly [XMLElement, SvgStyles] | undefined = href === undefined ? undefined : this.lookup(href);
            this.styles = saved;
            current = next !== undefined && next[1].isSvg(next[0]) && accepted.includes(next[1].localName(next[0])) ? next : undefined;
        }
        return chain;
    }

    private inherited(chain: ReadonlyArray<readonly [XMLElement, SvgStyles]>, attribute: string): readonly [string, XMLElement, SvgStyles] | undefined {
        for (const [element, styles] of chain) {
            const value: string | undefined = styles.attribute(element, attribute);
            if (value !== undefined) {
                return [value, element, styles];
            }
        }
        return undefined;
    }

    private unitLength(found: readonly [string, XMLElement, SvgStyles] | undefined, fallback: string, units: boolean, basis: number): number {
        // SVG 2 §8.11: in objectBoundingBox units a percentage is the same fraction as a number.
        const text: string = (found?.[0] ?? fallback).trim();
        if (units && text.endsWith("%")) {
            const value: number = Number(text.substring(0, text.length - 1));
            return Number.isFinite(value) ? value / 100 : 0;
        }
        const styles: SvgStyles = found?.[2] ?? this.styles;
        return styles.length(text, found === undefined ? styles.placed(styles.root)[1] : styles.placed(found[1])[1], basis) ?? 0;
    }

    private gradient(element: XMLElement, styles: SvgStyles, opacity: number, stroking: boolean, box: Box | undefined): boolean {
        // SVG 2 §14.2: the vector or circles in the units of gradientUnits, then gradientTransform, then the spread outside them.
        const linear: boolean = styles.localName(element) === "linearGradient";
        const chain: Array<readonly [XMLElement, SvgStyles]> = this.chain(element, styles, ["linearGradient", "radialGradient"]);
        const stops: Array<ColorStop> = [];
        const alphas: Array<ColorStop> = [];
        this.stops(chain, stops, alphas);
        const units: boolean = this.inherited(chain, "gradientUnits")?.[0] !== "userSpaceOnUse";
        if (stops.length === 0 || (units && (box === undefined || box[2] === 0 || box[3] === 0))) {
            return false;
        }
        const read: (attribute: string, fallback: string, basis: number) => number = (attribute: string, fallback: string, basis: number): number =>
            this.unitLength(this.inherited(chain, attribute), fallback, units, units ? 1 : basis);
        const diagonal: number = Math.hypot(this.width, this.height) / Math.SQRT2;
        let coordinates: Array<number>;
        if (linear) {
            coordinates = [read("x1", "0%", this.width), read("y1", "0%", this.height), read("x2", "100%", this.width), read("y2", "0%", this.height)];
        } else {
            const cx: number = read("cx", "50%", this.width);
            const cy: number = read("cy", "50%", this.height);
            coordinates = [this.inherited(chain, "fx") === undefined ? cx : read("fx", "50%", this.width), this.inherited(chain, "fy") === undefined ? cy : read("fy", "50%", this.height),
                read("fr", "0%", diagonal), cx, cy, read("r", "50%", diagonal)];
        }
        // §14.2.2.1 and §14.2.3.1: a gradient without length, and a single stop, paint the colour of the last stop.
        const degenerate: boolean = linear ? coordinates[0] === coordinates[2] && coordinates[1] === coordinates[3] : coordinates[5] <= 0;
        if (degenerate || stops.length === 1) {
            const last: number = stops.length - 1;
            this.setColor(PdfColorSpaces.RGB, stops[last].components, stroking);
            this.alpha(alphas[last].components[0] * opacity, stroking);
            return alphas[last].components[0] * opacity > 0;
        }
        // §14.2.3: "If the start circle fully overlaps with the end circle, no gradient is drawn"; ISO 32000-2 §8.7.4.5.4: a radial
        // shading already paints only the cone when neither circle contains the other, but it cannot repeat one.
        const centres: number = linear ? 0 : Math.hypot(coordinates[3] - coordinates[0], coordinates[4] - coordinates[1]);
        if (!linear && centres + coordinates[5] <= coordinates[2]) {
            return false;
        }
        const cone: boolean = !linear && centres + coordinates[2] > coordinates[5];
        const transformed: readonly [string, XMLElement, SvgStyles] | undefined = this.inherited(chain, "gradientTransform");
        const place: readonly [SvgNode, ComputedStyle] = (transformed?.[2] ?? styles).placed(transformed?.[1] ?? element);
        let local: Matrix = units && box !== undefined ? [box[2], 0, 0, box[3], box[0], box[1]] : SvgGeometry.IDENTITY;
        local = this.geometry.concat(local, this.transform(place[0], place[1]));
        const spread: string = this.inherited(chain, "spreadMethod")?.[0] ?? "pad";
        // SVG 2 §13.9: linearRGB is sRGB without its transfer function, a CalRGB space with a gamma of one.
        const linearRgb: boolean = this.keyword(styles.placed(element)[1].values["color-interpolation"]) === "linearrgb";
        const space: ColorSpaceResource = linearRgb ? this.document.colors.linearRgb() : PdfColorSpaces.RGB;
        const colors: Array<ColorStop> = linearRgb ? stops.map((stop: ColorStop): ColorStop => ({ offset: stop.offset,
            components: this.colors.linearized([stop.components[0], stop.components[1], stop.components[2]]) })) : stops;
        if (this.projection !== undefined || (cone && spread !== "pad")) {
            return this.projectedGradient(linear, coordinates, local, spread, space, colors, alphas, opacity, stroking);
        }
        const repeat: ShadingRepeat | undefined = spread === "pad" ? undefined : this.repetition(linear, coordinates, local, spread === "reflect");
        if (repeat !== undefined) {
            coordinates = this.repeated(linear, coordinates, repeat);
        }
        this.usePattern(this.pdf.usePattern(this.document.shadings.pattern(this.shade(linear, space, coordinates, colors, repeat), this.geometry.concat(this.ctm, local))), stroking);
        if (alphas.some((stop: ColorStop) => stop.components[0] < 1)) {
            this.document.shadedMask(this.pdf, this.localArea() ?? this.area, this.shade(linear, PdfColorSpaces.GRAY, coordinates, alphas, repeat), local);
        }
        this.alpha(opacity, stroking);
        return true;
    }

    private shade(linear: boolean, space: ColorSpaceResource, coordinates: ReadonlyArray<number>, stops: ReadonlyArray<ColorStop>, repeat: ShadingRepeat | undefined): ShadingResource {
        const extend: readonly [boolean, boolean] = repeat === undefined ? [true, true] : [!linear, false];
        return linear ? this.document.shadings.axial(space, [coordinates[0], coordinates[1], coordinates[2], coordinates[3]], stops, extend, repeat)
            : this.document.shadings.radial(space, [coordinates[0], coordinates[1], coordinates[2], coordinates[3], coordinates[4], coordinates[5]], stops, extend, repeat);
    }

    private projectedGradient(linear: boolean, coordinates: ReadonlyArray<number>, local: Matrix, spread: string, space: ColorSpaceResource, colors: ReadonlyArray<ColorStop>,
        alphas: ReadonlyArray<ColorStop>, opacity: number, stroking: boolean): boolean {
        // A calculator function goes back through the projection to the point of the gradient there and leaves its t, and 1
        // where the gradient paints or 0 outside the cone of a radial one (SVG 2 §14.2.3).
        const inverse: Homography | undefined = this.geometry.invertHomography(this.geometry.composeHomography(this.projection ?? SvgGeometry.IDENTITY3,
            this.geometry.planarHomography(local)));
        const area: Box | undefined = this.localArea();
        if (inverse === undefined || area === undefined) {
            return false;
        }
        const n: (value: number) => string = (value: number): string => this.syntax.number(value);
        const least: string = n(1e-9);
        let position: string = "1 index " + n(inverse[6]) + " mul 1 index " + n(inverse[7]) + " mul add " + n(inverse[8]) + " add dup " + least + " lt { pop " + least
            + " } if 2 index " + n(inverse[0]) + " mul 2 index " + n(inverse[1]) + " mul add " + n(inverse[2]) + " add 1 index div 3 index " + n(inverse[3]) + " mul 3 index "
            + n(inverse[4]) + " mul add " + n(inverse[5]) + " add 2 index div 5 2 roll pop pop pop ";
        let cone: boolean = false;
        if (linear) {
            const [x1, y1, x2, y2]: ReadonlyArray<number> = coordinates;
            position += this.document.shadings.along(x1, y1, x2 - x1, y2 - y1) + " 1";
        } else {
            const [fx, fy, fr, cx, cy, r]: ReadonlyArray<number> = coordinates;
            const circles: string | undefined = this.document.shadings.betweenCircles([fx, fy, fr, cx, cy, r]);
            if (circles === undefined) {
                return false;
            }
            cone = Math.hypot(cx - fx, cy - fy) + fr > r;
            position += circles + " { 1 } { 0 } ifelse";
        }
        const repeat: ShadingRepeat | undefined = spread === "pad" ? undefined : { from: 0, to: 1, reflect: spread === "reflect" };
        const domain: readonly [number, number, number, number] = [area[0], area[0] + area[2], area[1], area[1] + area[3]];
        const shadings: PdfShadings = this.document.shadings;
        this.usePattern(this.pdf.usePattern(shadings.pattern(shadings.calculated(space, domain, position + " pop " + shadings.colorLine(colors, undefined, repeat)), this.ctm)),
            stroking);
        if (cone || alphas.some((stop: ColorStop) => stop.components[0] < 1)) {
            // Outside the cone of a radial gradient nothing is painted, which the mask says with the alphas.
            this.document.shadedMask(this.pdf, area, shadings.calculated(PdfColorSpaces.GRAY, domain, position + " exch " + shadings.colorLine(alphas, undefined, repeat) + " mul"));
        }
        this.alpha(opacity, stroking);
        return true;
    }

    private repetition(linear: boolean, coordinates: ReadonlyArray<number>, local: Matrix, reflect: boolean): ShadingRepeat | undefined {
        // SVG 2 §14.2.2.1: reflect and repeat continue the gradient in both directions, as far as the painted area reaches.
        const inverse: Matrix | undefined = this.geometry.invert(this.geometry.concat(this.ctm, local));
        if (inverse === undefined) {
            return undefined;
        }
        const area: Box = this.geometry.transformBox(inverse, this.area);
        const corners: ReadonlyArray<readonly [number, number]> = [[area[0], area[1]], [area[0] + area[2], area[1]], [area[0], area[1] + area[3]], [area[0] + area[2], area[1] + area[3]]];
        if (!linear) {
            const reach: number = Math.max(...corners.map((corner: readonly [number, number]) => Math.hypot(corner[0] - coordinates[0], corner[1] - coordinates[1])));
            const centres: number = Math.hypot(coordinates[3] - coordinates[0], coordinates[4] - coordinates[1]);
            return { from: 0, to: Math.max(1, Math.ceil((reach + centres) / (coordinates[5] - coordinates[2])) + 1), reflect };
        }
        const dx: number = coordinates[2] - coordinates[0];
        const dy: number = coordinates[3] - coordinates[1];
        const ts: Array<number> = corners.map((corner: readonly [number, number]) => ((corner[0] - coordinates[0]) * dx + (corner[1] - coordinates[1]) * dy) / (dx * dx + dy * dy));
        return { from: Math.min(0, Math.floor(Math.min(...ts))), to: Math.max(1, Math.ceil(Math.max(...ts))), reflect };
    }

    private repeated(linear: boolean, coordinates: ReadonlyArray<number>, repeat: ShadingRepeat): Array<number> {
        const at: (start: number, end: number, t: number) => number = (start: number, end: number, t: number): number => start + (end - start) * t;
        return linear ? [at(coordinates[0], coordinates[2], repeat.from), at(coordinates[1], coordinates[3], repeat.from), at(coordinates[0], coordinates[2], repeat.to),
            at(coordinates[1], coordinates[3], repeat.to)]
            : [coordinates[0], coordinates[1], coordinates[2], at(coordinates[0], coordinates[3], repeat.to), at(coordinates[1], coordinates[4], repeat.to), at(coordinates[2], coordinates[5], repeat.to)];
    }

    private stops(chain: ReadonlyArray<readonly [XMLElement, SvgStyles]>, colors: Array<ColorStop>, alphas: Array<ColorStop>): void {
        // SVG 2 §14.2.4: offsets clamped to [0, 1] and never below the one before; the stop's opacity multiplies its colour's.
        const link: readonly [XMLElement, SvgStyles] | undefined = chain.find((candidate: readonly [XMLElement, SvgStyles]) =>
            candidate[0].getChildren().some((child: XMLElement) => candidate[1].isSvg(child, "stop")));
        let previous: number = 0;
        for (const stop of link === undefined ? [] : link[0].getChildren().filter((child: XMLElement) => link[1].isSvg(child, "stop"))) {
            const style: ComputedStyle = link?.[1].placed(stop)[1] as ComputedStyle;
            const text: string = (link?.[1].attribute(stop, "offset") ?? "0").trim();
            const parsed: number = text.endsWith("%") ? Number(text.substring(0, text.length - 1)) / 100 : Number(text);
            const offset: number = Math.max(previous, Math.min(1, Math.max(0, Number.isFinite(parsed) ? parsed : 0)));
            previous = offset;
            const rgba: readonly [number, number, number, number] = this.colors.rgba(style.values["stop-color"], style) ?? [0, 0, 0, 1];
            colors.push({ offset, components: [rgba[0], rgba[1], rgba[2]] });
            alphas.push({ offset, components: [rgba[3] * this.fraction(style.values["stop-opacity"])] });
        }
    }

    private pattern(element: XMLElement, styles: SvgStyles, opacity: number, stroking: boolean, box: Box | undefined, region: Box | undefined): boolean {
        // SVG 2 §14.3: the tile in the units of patternUnits, its content in those of patternContentUnits or its viewBox,
        // and patternTransform; the percentages of the content refer to the referencing element's viewport.
        const chain: Array<readonly [XMLElement, SvgStyles]> = this.chain(element, styles, ["pattern"]);
        const units: boolean = this.inherited(chain, "patternUnits")?.[0] !== "userSpaceOnUse";
        const contentUnits: boolean = this.inherited(chain, "patternContentUnits")?.[0] === "objectBoundingBox";
        if ((units || contentUnits) && (box === undefined || box[2] === 0 || box[3] === 0)) {
            return false;
        }
        const read: (attribute: string, basis: number) => number = (attribute: string, basis: number): number =>
            this.unitLength(this.inherited(chain, attribute), "0", units, units ? 1 : basis);
        let tile: Box = [read("x", this.width), read("y", this.height), read("width", this.width), read("height", this.height)];
        if (units && box !== undefined) {
            tile = [box[0] + tile[0] * box[2], box[1] + tile[1] * box[3], tile[2] * box[2], tile[3] * box[3]];
        }
        const viewBox: Box | undefined = this.geometry.viewBox(this.inherited(chain, "viewBox")?.[0]);
        if (tile[2] <= 0 || tile[3] <= 0 || (viewBox !== undefined && (viewBox[2] === 0 || viewBox[3] === 0))) {
            return false;
        }
        let content: Matrix = SvgGeometry.IDENTITY;
        if (viewBox !== undefined) {
            content = this.geometry.fit(viewBox, this.inherited(chain, "preserveAspectRatio")?.[0], 0, 0, tile[2], tile[3]);
        } else if (contentUnits && box !== undefined) {
            content = [box[2], 0, 0, box[3], 0, 0];
        }
        const transformed: readonly [string, XMLElement, SvgStyles] | undefined = this.inherited(chain, "patternTransform");
        const place: readonly [SvgNode, ComputedStyle] = (transformed?.[2] ?? styles).placed(transformed?.[1] ?? element);
        const placement: Matrix = this.geometry.concat(this.geometry.concat(this.ctm, this.transform(place[0], place[1])), this.geometry.translation(tile[0], tile[1]));
        // §14.1.1: the content is that of the first in the chain with "child elements other than descriptive elements".
        const source: readonly [XMLElement, SvgStyles] | undefined = chain.find((link: readonly [XMLElement, SvgStyles]) =>
            link[0].getChildren().some((child: XMLElement) => link[1].isSvg(child) && !DESCRIPTIVE.has(link[1].localName(child))));
        const own: ComputedStyle = styles.placed(element)[1];
        if (this.projection !== undefined) {
            const user: Matrix = this.geometry.concat(this.transform(place[0], place[1]), this.geometry.translation(tile[0], tile[1]));
            this.tiling = (): void => this.tiles(user, tile, content, source, own, opacity, region);
            return true;
        }
        const form: PdfPage = this.document.startForm(tile[2], tile[3], false);
        if (source !== undefined) {
            const [sourceNode, sourceStyle]: readonly [SvgNode, ComputedStyle] = source[1].placed(source[0]);
            this.drawIn(form, SvgGeometry.IDENTITY, [0, 0, tile[2], tile[3]], () => this.withinClip(own, [0, 0, tile[2], tile[3]], () => this.transformed(content, () =>
                this.inDocument(source[1], this.width, this.height, undefined, undefined, () => this.guarded(source[0], () =>
                    this.quietly(() => this.children(sourceNode, sourceStyle, false)))))),
            this.geometry.concat(this.base, placement));
        }
        this.usePattern(this.pdf.usePattern(this.document.finishPattern(form, [0, 0, tile[2], tile[3]], placement)), stroking);
        this.alpha(opacity, stroking);
        return true;
    }

    private tiles(placement: Matrix, tile: Box, content: Matrix, source: readonly [XMLElement, SvgStyles] | undefined, own: ComputedStyle, opacity: number,
        region: Box | undefined): void {
        // The opacity of the paint goes to the tiles as one group, since the content of a tile sets its own.
        const inverse: Matrix | undefined = this.geometry.invert(placement);
        if (inverse === undefined || region === undefined || source === undefined) {
            return;
        }
        const reach: Box = this.geometry.transformBox(inverse, region);
        const [sourceNode, sourceStyle]: readonly [SvgNode, ComputedStyle] = source[1].placed(source[0]);
        const group: ImageResource | undefined = this.group(() => {
            for (let row: number = Math.floor(reach[1] / tile[3]); row < Math.ceil((reach[1] + reach[3]) / tile[3]); row++) {
                for (let column: number = Math.floor(reach[0] / tile[2]); column < Math.ceil((reach[0] + reach[2]) / tile[2]); column++) {
                    this.transformed(this.geometry.concat(placement, this.geometry.translation(column * tile[2], row * tile[3])), () => {
                        this.pdf.content.save();
                        if (this.clipTo(this.geometry.rectangle(0, 0, tile[2], tile[3], 0, 0))) {
                            this.withinClip(own, [0, 0, tile[2], tile[3]], () => this.transformed(content, () => this.inDocument(source[1], this.width, this.height, undefined, undefined,
                                () => this.guarded(source[0], () => this.quietly(() => this.children(sourceNode, sourceStyle, false))))));
                        }
                        this.pdf.content.restore();
                    });
                }
            }
        });
        if (group !== undefined) {
            this.pdf.content.graphicsState(this.pdf.useState(opacity, opacity, "Normal"));
            this.pdf.content.paintXObject(this.pdf.useImage(group));
        }
    }

    private markers(path: SvgPath, node: SvgNode, style: ComputedStyle): void {
        let box: Box | undefined;
        this.markerTargets(path, node, style, (target: readonly [XMLElement, SvgStyles], vertex: readonly [number, number, number], start: boolean) => {
            box = box ?? this.bbox(node, style);
            this.marker(target[0], target[1], vertex, start, style, box);
        });
    }

    private knockedStroke(path: SvgPath, node: SvgNode, style: ComputedStyle): void {
        const holes: ReadonlyArray<SvgPath> = this.knockouts(path, node, style);
        if (holes.length === 0) {
            this.stroke(path, node, style);
            return;
        }
        this.pdf.content.save();
        const bounds: Box = this.geometry.bounds(path, SvgGeometry.IDENTITY) ?? [0, 0, 0, 0];
        for (const hole of holes) {
            // Each shape is clipped out on its own, so shapes that overlap stay knocked out.
            const around: SvgPath = this.geometry.rectangle(bounds[0] - KNOCKOUT_REACH, bounds[1] - KNOCKOUT_REACH,
                bounds[2] + 2 * KNOCKOUT_REACH, bounds[3] + 2 * KNOCKOUT_REACH, 0, 0);
            if (this.outline({ verbs: [...around.verbs, ...hole.verbs], points: [...around.points, ...hole.points] })) {
                this.pdf.content.clip(true);
            }
        }
        this.stroke(path, node, style);
        this.pdf.content.restore();
    }

    private knockouts(path: SvgPath, node: SvgNode, style: ComputedStyle): ReadonlyArray<SvgPath> {
        const holes: Array<SvgPath> = [];
        this.markerTargets(path, node, style, (target: readonly [XMLElement, SvgStyles], vertex: readonly [number, number, number], start: boolean) => {
            const placement: MarkerPlacement | undefined = this.markerPlacement(target[0], target[1], vertex, start, style);
            if (placement === undefined) {
                return;
            }
            const styles: SvgStyles = target[1];
            const values: Readonly<Record<string, CssValue>> = styles.placed(target[0])[1].values;
            const knockout: MarkerKnockout = new MarkerKnockout((value: CssValue, basis: number): number => styles.pixels(value, basis));
            // SVG Markers §8: the shape is in the units of the marker's contents, and its left side is towards the start of the path.
            const fit: Matrix = placement.fit;
            const unit: number = placement.scale * Math.hypot(fit[2], fit[3]);
            const region: ReadonlyArray<KnockoutPoint> | undefined = unit > 0 ? knockout.region(values["marker-knockout-left"],
                values["marker-knockout-right"], this.strokeWidth(style) / unit, placement.viewport) : undefined;
            if (region === undefined) {
                return;
            }
            const frame: Matrix = this.geometry.concat(placement.anchor, [placement.backward ? -fit[0] : fit[0], fit[1], fit[2], fit[3], 0, 0]);
            const hole: SvgPath = this.geometry.polygonPath(region.map((point: KnockoutPoint) => this.geometry.point(frame, point[0], point[1])));
            holes.push(hole);
        });
        return holes;
    }

    private markerBox(path: SvgPath, node: SvgNode, style: ComputedStyle, kind: string): Box | undefined {
        // SVG 2 §8.10: the decorated bounding box counts the content of each marker drawn on the element.
        let box: Box | undefined;
        this.markerTargets(path, node, style, (target: readonly [XMLElement, SvgStyles], vertex: readonly [number, number, number], start: boolean) => {
            const placement: MarkerPlacement | undefined = this.markerPlacement(target[0], target[1], vertex, start, style);
            if (placement === undefined || this.active.has(target[0])) {
                return;
            }
            const [markerNode, markerStyle]: readonly [SvgNode, ComputedStyle] = target[1].placed(target[0]);
            let content: Box | undefined;
            this.inDocument(target[1], this.width, this.height, style, undefined, () => this.guarded(target[0], () => {
                content = this.childrenBox(markerNode, markerStyle, kind);
            }));
            box = this.geometry.union(box, content === undefined ? undefined : this.geometry.transformBox(this.geometry.concat(placement.matrix, placement.fit), content));
        });
        return box;
    }

    private markerTargets(path: SvgPath, node: SvgNode, style: ComputedStyle, visit: MarkerVisit): void {
        // SVG Markers §1: marker-start, then the middle and segment markers along the path, the repeating markers,
        // marker-end and the positioned markers.
        const start: MarkerTarget | undefined = this.markerReference(node, "marker-start", style.values["marker-start"]);
        const mid: MarkerTarget | undefined = this.markerReference(node, "marker-mid", style.values["marker-mid"]);
        const end: MarkerTarget | undefined = this.markerReference(node, "marker-end", style.values["marker-end"]);
        const segment: MarkerTarget | undefined = this.markerReference(node, "marker-segment", style.values["marker-segment"]);
        const vertices: Array<readonly [number, number, number]> = start === undefined && mid === undefined && end === undefined && segment === undefined
            ? [] : this.geometry.vertices(path);
        if (start !== undefined && vertices.length > 0) {
            visit(start, vertices[0], true);
        }
        const centers: ReadonlyArray<readonly [number, number, number] | undefined> = segment === undefined ? [] : this.geometry.centers(path);
        vertices.forEach((vertex: readonly [number, number, number], index: number) => {
            const center: readonly [number, number, number] | undefined = centers[index];
            if (segment !== undefined && center !== undefined) {
                visit(segment, center, false);
            }
            if (mid !== undefined && index > 0 && index < vertices.length - 1) {
                visit(mid, vertex, false);
            }
        });
        this.repeatingMarkers(path, node, style, visit);
        if (end !== undefined && vertices.length > 0) {
            visit(end, vertices[vertices.length - 1], false);
        }
        this.positionedMarkers(path, node, style, visit);
    }

    private markerReference(node: SvgNode, property: string, value: CssValue | undefined): MarkerTarget | undefined {
        // SVG Markers §3: a URL, the last child marker of the element where the property is specified, or the first of
        // its descendants that a selector matches.
        let target: MarkerTarget | undefined;
        if (value?.kind === "url") {
            target = this.lookup(value.href);
        } else if (this.keyword(value) === "child") {
            const markers: Array<XMLElement> = this.styles.specifier(node, property).element.getChildren()
                .filter((child: XMLElement) => this.styles.isSvg(child, "marker"));
            target = markers.length === 0 ? undefined : [markers[markers.length - 1], this.styles];
        } else if (value?.kind === "function" && value.name === "select" && value.args[0]?.kind === "string") {
            const element: XMLElement | undefined = this.styles.selected(this.styles.specifier(node, property), value.args[0].value);
            target = element === undefined ? undefined : [element, this.styles];
        }
        return target !== undefined && target[1].isSvg(target[0], "marker") ? target : undefined;
    }

    private pathScale(path: SvgPath, style: ComputedStyle): number {
        // SVG 2 §9.6.1: path-length is the author's measure of the path, in which distances along it are given.
        const authored: CssValue | undefined = style.values["path-length"];
        if (authored === undefined || this.keyword(authored) === "none") {
            return 1;
        }
        const pathLength: number = this.styles.pixels(authored, 0);
        return pathLength === 0 ? Number.POSITIVE_INFINITY : this.geometry.length(path) / pathLength;
    }

    private pathDistance(resolve: (basis: number) => number | undefined, total: number, factor: number): number | undefined {
        // SVG 2 §9.6.1: percentages are not scaled; with a factor of infinity zero stays zero and other lengths are infinite.
        if (factor !== Number.POSITIVE_INFINITY) {
            const scaled: number | undefined = resolve(total / factor);
            return scaled === undefined ? undefined : scaled * factor;
        }
        const fixed: number | undefined = resolve(0);
        if (fixed === undefined || fixed === 0) {
            return fixed === undefined ? undefined : resolve(total);
        }
        return fixed * factor;
    }

    private repeatingMarkers(path: SvgPath, node: SvgNode, style: ComputedStyle, visit: MarkerVisit): void {
        // SVG Markers §6: gaps and groups of markers, repeated along the whole length of the path.
        const value: CssValue | undefined = style.values["marker-pattern"];
        if (value === undefined || this.keyword(value) === "none") {
            return;
        }
        const total: number = this.geometry.length(path);
        const factor: number = this.pathScale(path, style);
        const items: ReadonlyArray<CssValue> = value.kind === "list" ? value.items : [value];
        const marks: Array<readonly [number, MarkerTarget]> = [];
        let sum: number = 0;
        let lowest: number = 0;
        for (const item of items) {
            if (item.kind === "ident" || item.kind === "url" || item.kind === "function") {
                const target: MarkerTarget | undefined = this.markerReference(node, "marker-pattern", item);
                if (target !== undefined) {
                    marks.push([sum, target]);
                }
            } else {
                sum += this.pathDistance((basis: number): number => this.styles.pixels(item, basis), total, factor) as number;
                lowest = Math.min(lowest, sum);
            }
        }
        if (!(sum > 0) || marks.length === 0) {
            return;
        }
        const limit: number = total + LENGTH_TOLERANCE;
        const placed: Array<readonly [number, MarkerTarget]> = [];
        for (let repeat: number = 0; repeat === 0 || repeat * sum + lowest <= limit; repeat++) {
            for (const [offset, target] of marks) {
                const distance: number = repeat === 0 ? offset : repeat * sum + offset;
                if (distance >= 0 && distance <= limit) {
                    placed.push([distance, target]);
                }
            }
        }
        placed.sort((first: readonly [number, MarkerTarget], second: readonly [number, MarkerTarget]) => first[0] - second[0]);
        for (const [distance, target] of placed) {
            const point: readonly [number, number, number] | undefined = this.geometry.along(path, Math.min(distance, total));
            if (point !== undefined) {
                visit(target, point, false);
            }
        }
    }

    private positionedMarkers(path: SvgPath, node: SvgNode, style: ComputedStyle, visit: MarkerVisit): void {
        // SVG Markers §2: a child marker with a position is painted that far along the path; its href names the definition.
        for (const child of node.element.getChildren()) {
            const position: string | undefined = this.styles.isSvg(child, "marker") ? this.styles.attribute(child, "position") : undefined;
            if (position === undefined) {
                continue;
            }
            const href: string | undefined = this.styles.href(child);
            const target: MarkerTarget | undefined = href === undefined ? [child, this.styles] : this.lookup(href);
            const total: number = this.geometry.length(path);
            const factor: number = this.pathScale(path, style);
            const own: ComputedStyle = this.styles.placed(child)[1];
            const distance: number = this.pathDistance((basis: number): number | undefined => this.styles.length(position, own, basis), total, factor) ?? -1;
            if (target === undefined || !target[1].isSvg(target[0], "marker") || distance < 0 || distance > total + LENGTH_TOLERANCE) {
                continue;
            }
            const point: readonly [number, number, number] | undefined = this.geometry.along(path, Math.min(distance, total));
            if (point !== undefined) {
                visit(target, point, false);
            }
        }
    }

    private marker(element: XMLElement, styles: SvgStyles, vertex: readonly [number, number, number], start: boolean, context: ComputedStyle, box: Box | undefined): void {
        // SVG 2 §13.7.4: the marker clips to its viewport unless overflow lets it show.
        const placement: MarkerPlacement | undefined = this.markerPlacement(element, styles, vertex, start, context);
        if (placement === undefined) {
            return;
        }
        const { matrix, fit, width, height }: MarkerPlacement = placement;
        const [markerNode, markerStyle]: readonly [SvgNode, ComputedStyle] = styles.placed(element);
        this.pdf.content.save();
        this.transformed(matrix, () => {
            if (!this.clips(markerStyle) || this.clipTo(this.geometry.rectangle(0, 0, width, height, 0, 0))) {
                this.withinClip(markerStyle, [0, 0, width, height], () => this.transformed(fit, () =>
                    this.inDocument(styles, this.width, this.height, context, box, () => this.guarded(element, () => this.quietly(() => this.children(markerNode, markerStyle, false))))));
            }
        });
        this.pdf.content.restore();
    }

    private markerPlacement(element: XMLElement, styles: SvgStyles, vertex: readonly [number, number, number], start: boolean, context: ComputedStyle): MarkerPlacement | undefined {
        // SVG 2 §13.7.4: the marker's user space is at the vertex, turned by orient, scaled by markerUnits and fitted with
        // its viewBox so that refX and refY fall on the vertex.
        const markerStyle: ComputedStyle = styles.placed(element)[1];
        const width: number = styles.length(styles.attribute(element, "markerWidth") ?? "3", markerStyle, this.width) ?? 3;
        const height: number = styles.length(styles.attribute(element, "markerHeight") ?? "3", markerStyle, this.height) ?? 3;
        if (width <= 0 || height <= 0) {
            return undefined;
        }
        const viewBox: Box | undefined = this.geometry.viewBox(styles.attribute(element, "viewBox"));
        // §8.6: "A value of zero for width or height disables rendering of the element".
        if (viewBox !== undefined && (viewBox[2] === 0 || viewBox[3] === 0)) {
            return undefined;
        }
        const fit: Matrix = viewBox === undefined ? SvgGeometry.IDENTITY : this.geometry.fit(viewBox, styles.attribute(element, "preserveAspectRatio"), 0, 0, width, height);
        const saved: SvgStyles = this.styles;
        this.styles = styles;
        const reference: readonly [number, number] = this.geometry.point(fit, this.referencePoint(element, "refX", viewBox?.[2] ?? width, markerStyle) ?? 0,
            this.referencePoint(element, "refY", viewBox?.[3] ?? height, markerStyle) ?? 0);
        this.styles = saved;
        const orient: string = (styles.attribute(element, "orient") ?? "0").trim();
        const follows: boolean = orient === "auto" || orient === "auto-start-reverse";
        const strokeUnits: boolean = styles.attribute(element, "markerUnits") !== "userSpaceOnUse";
        const scale: number = strokeUnits ? this.strokeWidth(context) : 1;
        // §13.7.1: non-scaling-stroke "will result in the markers also being non scaling".
        const stretch: readonly [Matrix, Matrix] | undefined = strokeUnits && this.hasEffect(context, "non-scaling-stroke") ? this.stretch() : undefined;
        const direction: readonly [number, number] = stretch === undefined ? [Math.cos(vertex[2]), Math.sin(vertex[2])]
            : this.geometry.point(stretch[0], Math.cos(vertex[2]), Math.sin(vertex[2]));
        const angle: number = follows ? Math.atan2(direction[1], direction[0]) * 180 / Math.PI + (orient !== "auto" && start ? 180 : 0) : this.angle(orient);
        let matrix: Matrix = this.geometry.translation(vertex[0], vertex[1]);
        matrix = this.geometry.concat(stretch === undefined ? matrix : this.geometry.concat(matrix, stretch[1]), this.geometry.rotation(angle));
        const anchor: Matrix = this.geometry.concat(matrix, [scale, 0, 0, scale, 0, 0]);
        matrix = this.geometry.concat(anchor, this.geometry.translation(-reference[0], -reference[1]));
        const backward: boolean = Math.cos(angle * Math.PI / 180 - Math.atan2(direction[1], direction[0])) < -LENGTH_TOLERANCE;
        return { matrix, fit, width, height, anchor, scale, backward, viewport: viewBox === undefined ? [width, height] : [viewBox[2], viewBox[3]] };
    }

    private stretch(): readonly [Matrix, Matrix] | undefined {
        // The polar decomposition L = Q P: P is the matrix without its turn or flip, which would undo the page's own.
        const [a, b, c, d]: Matrix = this.imageMatrix();
        const xx: number = a * a + b * b;
        const xy: number = a * c + b * d;
        const yy: number = c * c + d * d;
        const s: number = Math.abs(a * d - b * c);
        const t: number = Math.sqrt(xx + yy + 2 * s);
        if (t === 0) {
            return undefined;
        }
        const factor: Matrix = [(xx + s) / t, xy / t, xy / t, (yy + s) / t, 0, 0];
        const inverse: Matrix | undefined = this.geometry.invert(factor);
        return inverse === undefined ? undefined : [factor, inverse];
    }

    private angle(text: string): number {
        const match: RegExpExecArray | null = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(deg|grad|rad|turn)?$/i.exec(text);
        const value: number = match === null ? 0 : Number(match[1]);
        switch ((match?.[2] ?? "deg").toLowerCase()) {
            case "grad":
                return value * 0.9;
            case "rad":
                return value * 180 / Math.PI;
            case "turn":
                return value * 360;
            default:
                return value;
        }
    }

    private image(node: SvgNode, style: ComputedStyle): void {
        // SVG 2 §12.3: the image is fitted into its viewport with preserveAspectRatio, and an auto size is the image's own.
        const href: string | undefined = this.styles.href(node.element);
        if (href === undefined || this.hidden(style) || this.collecting) {
            return;
        }
        // CSS Linked Parameters 1 §2: link-parameters applies to the resource of an element that represents one.
        const url: string = this.parameters.before(this.styles.resolve(href), this.parameters.entries(style.values["link-parameters"]));
        const natural: ImageSize | undefined = this.formats.size(url);
        const box: Box = this.rectangle(style);
        const width: number = this.keyword(style.values["width"]) === "auto" ? natural?.width ?? 0 : box[2];
        const height: number = this.keyword(style.values["height"]) === "auto" ? natural?.height ?? 0 : box[3];
        if (width <= 0 || height <= 0) {
            return;
        }
        this.withinClip(style, [box[0], box[1], width, height], () => this.drawImage(url, natural, box, width, height, this.styles.attribute(node.element, "preserveAspectRatio"), style));
    }

    private drawImage(url: string, natural: ImageSize | undefined, box: Box, width: number, height: number, aspect: string | undefined, style: ComputedStyle): void {
        const known: boolean = natural?.width !== undefined && natural.height !== undefined;
        const drawn: readonly [number, number] = known ? [natural?.width as number, natural?.height as number] : [width, height];
        if (drawn[0] <= 0 || drawn[1] <= 0) {
            return;
        }
        const fit: Matrix = known ? this.geometry.fit([0, 0, drawn[0], drawn[1]], aspect, box[0], box[1], width, height)
            : this.geometry.translation(box[0], box[1]);
        const rendering: string = this.keyword(style.values["image-rendering"]) ?? "auto";
        const shown: readonly [number, number] = [drawn[0] * Math.hypot(fit[0], fit[1]) * this.scale, drawn[1] * Math.hypot(fit[2], fit[3]) * this.scale];
        const overflowing: boolean = this.projection === undefined && this.overflows(url);
        const resource: ImageResource | undefined = this.projection === undefined && !overflowing ? this.formats.image(url, {
            width: drawn[0], height: drawn[1], scale: this.scale * Math.sqrt(Math.abs(fit[0] * fit[3] - fit[1] * fit[2])), rendering,
            multiple: this.formats.multiple(rendering, shown, drawn)
        }) : undefined;
        if (this.projection === undefined && !overflowing && resource === undefined) {
            return;
        }
        this.pdf.content.save();
        if (!this.clips(style) || this.clipTo(this.geometry.rectangle(box[0], box[1], width, height, 0, 0))) {
            if (resource !== undefined) {
                this.pdf.content.transform(fit[0], fit[1], fit[2], fit[3], fit[4], fit[5]);
                // ISO 32000-2 §8.9.4 and §8.10.1: an image and these forms fill the unit square, with y up.
                this.pdf.content.transform(drawn[0], 0, 0, -drawn[1], 0, drawn[1]);
                this.pdf.content.paintXObject(this.pdf.useImage(resource));
                if (resource.links !== undefined && !this.collecting && this.quiet === 0) {
                    // The areas of the image's own links are in its unit square with v going down, over its natural size.
                    for (const [area, name, internal] of resource.links) {
                        this.addArea(this.geometry.transformBox(fit, [area.x * drawn[0], area.y * drawn[1], area.width * drawn[0], area.height * drawn[1]]), name, internal);
                    }
                }
            } else if (overflowing) {
                // §3.10: "the svg element always creates an isolated group".
                const group: ImageResource | undefined = this.group(() => this.transformed(fit, () => {
                    // §13.6: a non-scaling stroke is measured in "the viewport coordinate system of the furthest ancestral SVG viewport".
                    const saved: Matrix = this.base;
                    this.base = this.geometry.invert(this.ctm) ?? SvgGeometry.IDENTITY;
                    try {
                        this.inPlace(url, drawn[0], drawn[1], style);
                    } finally {
                        this.base = saved;
                    }
                }));
                if (group !== undefined) {
                    this.pdf.content.paintXObject(this.pdf.useImage(group));
                }
            } else {
                this.transformed(fit, () => this.inPlace(url, drawn[0], drawn[1], style));
            }
        }
        this.pdf.content.restore();
    }

    private overflows(url: string): boolean {
        // §12.3: "The value on the root element of the referenced SVG determines whether the graphics are clipped to the
        // image-rendering rectangle", and the form of an image always clips to its box.
        const styles: SvgStyles | undefined = this.formats.format(url) === this.images ? this.images.styles(url) : undefined;
        return styles !== undefined && !this.clips(styles.style(styles.rootNode()));
    }

    private inPlace(url: string, width: number, height: number, style: ComputedStyle): void {
        if (this.formats.format(url) !== this.images) {
            this.resampled(url, width, height, style);
            return;
        }
        this.images.inline(url, (styles: SvgStyles) => {
            styles.setViewport(width, height);
            const root: SvgNode = styles.rootNode();
            const rootStyle: ComputedStyle = styles.style(root);
            this.inDocument(styles, width, height, undefined, undefined, () =>
                this.effects(root, rootStyle, SvgGeometry.IDENTITY, () => this.viewport(root, rootStyle, [0, 0, width, height], undefined)));
        });
    }

    private resampled(url: string, width: number, height: number, style: ComputedStyle): void {
        const decoded: readonly [ImageSamples, ColorSpaceResource] | undefined = this.formats.samples(url);
        if (decoded === undefined) {
            return;
        }
        this.resampledSamples(decoded[0], decoded[1], width, height, style);
    }

    private resampledSamples(image: ImageSamples, space: ColorSpaceResource, width: number, height: number, style: ComputedStyle): void {
        const area: Box | undefined = this.localArea();
        if (area === undefined) {
            return;
        }
        const map: Homography = this.geometry.composeHomography(this.projection as Homography,
            this.geometry.planarHomography([width / image.width, 0, 0, height / image.height, 0, 0]));
        const inverse: Homography | undefined = this.geometry.invertHomography(map);
        let bounds: Box | undefined;
        for (const polygon of this.geometry.projected(this.geometry.rectangle(0, 0, image.width, image.height, 0, 0), map, this.tolerance())) {
            for (const point of polygon) {
                bounds = this.geometry.union(bounds, [point[0], point[1], 0, 0]);
            }
        }
        const left: number = Math.max(bounds?.[0] ?? 0, area[0]);
        const top: number = Math.max(bounds?.[1] ?? 0, area[1]);
        const right: number = Math.min(bounds === undefined ? 0 : bounds[0] + bounds[2], area[0] + area[2]);
        const bottom: number = Math.min(bounds === undefined ? 0 : bounds[1] + bounds[3], area[1] + area[3]);
        if (inverse === undefined || right <= left || bottom <= top) {
            return;
        }
        let size: number = FINEST_PIXEL / this.scale;
        let columns: number = Math.ceil((right - left) / size);
        let rows: number = Math.ceil((bottom - top) / size);
        if (columns * rows > LARGEST_IMAGE) {
            size *= Math.sqrt(columns * rows / LARGEST_IMAGE);
            columns = Math.ceil((right - left) / size);
            rows = Math.ceil((bottom - top) / size);
        }
        const rendering: string = this.keyword(style.values["image-rendering"]) ?? "auto";
        const target: ImageSamples = this.resample(image, inverse, [left, top, size], [columns, rows], rendering, [width / image.width, height / image.height]);
        const resource: ImageResource = this.formats.write(target, space, false);
        this.pdf.content.save();
        if (this.clipTo(this.geometry.rectangle(0, 0, width, height, 0, 0))) {
            this.pdf.content.transform(columns * size, 0, 0, -rows * size, left, top + rows * size);
            this.pdf.content.paintXObject(this.pdf.useImage(resource));
        }
        this.pdf.content.restore();
    }

    private resample(image: ImageSamples, inverse: Homography, grid: readonly [number, number, number], extent: readonly [number, number], rendering: string,
        natural: readonly [number, number]): ImageSamples {
        // Each new pixel takes the mean of the source over its footprint, since one sample for each pixel aliases where the
        // projection shrinks the image; CSS Images 3 §5.2: crisp-edges and optimizeSpeed take the nearest source pixel.
        const [left, top, size]: readonly [number, number, number] = grid;
        const [columns, rows]: readonly [number, number] = extent;
        const nearest: boolean = NEAREST_RENDERING.has(rendering);
        const pixelated: boolean = rendering === "pixelated";
        const channels: number = image.channels;
        const bytes: number = image.bits / 8;
        const most: number = image.bits === 16 ? 65535 : 255;
        const pixels: Buffer = Buffer.alloc(columns * rows * channels * bytes);
        const alpha: Buffer = Buffer.alloc(columns * rows * bytes);
        const sums: Float64Array = new Float64Array(channels + 1);
        const [h0, h1, h2, h3, h4, h5, h6, h7, h8]: Homography = inverse;
        for (let row: number = 0; row < rows; row++) {
            const cy: number = top + (row + 0.5) * size;
            for (let column: number = 0; column < columns; column++) {
                const cx: number = left + (column + 0.5) * size;
                const u: number = h0 * cx + h1 * cy + h2;
                const v: number = h3 * cx + h4 * cy + h5;
                const w: number = h6 * cx + h7 * cy + h8;
                const x: number = u / w;
                const y: number = v / w;
                if (!(w > 0) || x < 0 || y < 0 || x >= image.width || y >= image.height) {
                    continue;
                }
                const target: number = row * columns + column;
                sums.fill(0);
                if (nearest) {
                    this.accumulate(image, Math.floor(y) * image.width + Math.floor(x), 1, sums);
                    this.store(sums, 1, pixels, alpha, target, channels, most);
                    continue;
                }
                const square: number = w * w;
                const ax: number = (h0 * w - u * h6) / square * size;
                const ay: number = (h3 * w - v * h6) / square * size;
                const bx: number = (h1 * w - u * h7) / square * size;
                const by: number = (h4 * w - v * h7) / square * size;
                const determinant: number = Math.abs(ax * by - bx * ay);
                let kx: number = 1;
                let ky: number = 1;
                if (pixelated && determinant > 0) {
                    // CSS Images 3 §5.2: the integer multiple of the natural size closest to the target size, along each axis
                    // of the image, from the size of a source pixel on the page here.
                    kx = Math.max(1, Math.round(Math.hypot(by, ay) / determinant * size * this.scale / natural[0]));
                    ky = Math.max(1, Math.round(Math.hypot(bx, ax) / determinant * size * this.scale / natural[1]));
                }
                const across: number = Math.min(MAX_TAPS, Math.max(1, Math.ceil(Math.hypot(ax * kx, ay * ky))));
                const down: number = Math.min(MAX_TAPS, Math.max(1, Math.ceil(Math.hypot(bx * kx, by * ky))));
                for (let step: number = 0; step < across; step++) {
                    const s: number = (step + 0.5) / across - 0.5;
                    for (let line: number = 0; line < down; line++) {
                        const t: number = (line + 0.5) / down - 0.5;
                        this.tap(image, (x + s * ax + t * bx) * kx, (y + s * ay + t * by) * ky, kx, ky, sums);
                    }
                }
                this.store(sums, across * down, pixels, alpha, target, channels, most);
            }
        }
        return { width: columns, height: rows, channels: image.channels, bits: image.bits, pixels, alpha };
    }

    private tap(image: ImageSamples, px: number, py: number, kx: number, ky: number, sums: Float64Array): void {
        const width: number = image.width * kx;
        const height: number = image.height * ky;
        const fx: number = Math.min(Math.max(px - 0.5, 0), width - 1);
        const fy: number = Math.min(Math.max(py - 0.5, 0), height - 1);
        const i0: number = Math.floor(fx);
        const j0: number = Math.floor(fy);
        const tx: number = fx - i0;
        const ty: number = fy - j0;
        const c0: number = Math.floor(i0 / kx);
        const c1: number = Math.floor(Math.min(i0 + 1, width - 1) / kx);
        const r0: number = Math.floor(j0 / ky) * image.width;
        const r1: number = Math.floor(Math.min(j0 + 1, height - 1) / ky) * image.width;
        this.accumulate(image, r0 + c0, (1 - tx) * (1 - ty), sums);
        this.accumulate(image, r0 + c1, tx * (1 - ty), sums);
        this.accumulate(image, r1 + c0, (1 - tx) * ty, sums);
        this.accumulate(image, r1 + c1, tx * ty, sums);
    }

    private accumulate(image: ImageSamples, pixel: number, weight: number, sums: Float64Array): void {
        // Colours weighted by their alpha, so that transparent pixels lend no colour to the edges.
        if (weight <= 0) {
            return;
        }
        const channels: number = image.channels;
        const wide: boolean = image.bits === 16;
        const opacity: number = image.alpha === undefined ? 1 : (wide ? image.alpha.readUInt16BE(pixel * 2) / 65535 : image.alpha[pixel] / 255);
        const share: number = weight * opacity;
        for (let channel: number = 0; channel < channels; channel++) {
            const index: number = pixel * channels + channel;
            sums[channel] += share * (wide ? image.pixels.readUInt16BE(index * 2) : image.pixels[index]);
        }
        sums[channels] += share;
    }

    private store(sums: Float64Array, count: number, pixels: Buffer, alpha: Buffer, target: number, channels: number, most: number): void {
        const covered: number = sums[channels];
        const wide: boolean = most > 255;
        for (let channel: number = 0; channel < channels; channel++) {
            const value: number = covered > 0 ? Math.round(sums[channel] / covered) : 0;
            if (wide) {
                pixels.writeUInt16BE(value, (target * channels + channel) * 2);
            } else {
                pixels[target * channels + channel] = value;
            }
        }
        const opacity: number = Math.round(Math.min(1, covered / count) * most);
        if (wide) {
            alpha.writeUInt16BE(opacity, target * 2);
        } else {
            alpha[target] = opacity;
        }
    }

    clipFor(styles: SvgStyles, element: XMLElement, pdf: PdfPage, place: Box, area: Box, boxes: (kind: string) => Box | undefined, rtl: boolean,
        scale: number): ImageResource | null | undefined {
        // CSS Transforms 1 §2: for a box of the CSS box model the user space has its origin at the top left of the reference box of transform-box,
        // a unit is a CSS pixel and percentages refer to that box; the mask comes back in that space, and the area is given in it.
        const saved: readonly [number, Array<readonly [PageRectangle, string, boolean]>, number, number, Matrix, Matrix] =
            [this.scale, this.links, this.formHeight, this.quiet, this.ctm, this.origin];
        this.scale = scale;
        this.links = [];
        this.formHeight = 0;
        this.quiet = 1;
        this.ctm = SvgGeometry.IDENTITY;
        this.origin = SvgGeometry.IDENTITY;
        let result: ImageResource | null | undefined;
        try {
            styles.setViewport(place[2], place[3]);
            this.withProfiles(styles, () => this.inDocument(styles, place[2], place[3], undefined, undefined, () => this.drawIn(pdf, SvgGeometry.IDENTITY, area, () => {
                result = this.clipPathMask(element, styles, boxes, rtl);
            }, SvgGeometry.IDENTITY)));
        } finally {
            [this.scale, this.links, this.formHeight, this.quiet, this.ctm, this.origin] = saved;
        }
        return result;
    }

    clipOutlines(styles: SvgStyles, element: XMLElement, place: Box, boxes: (kind: string) => Box | undefined, rtl: boolean):
        Array<Array<readonly [SvgPath, boolean]>> | null | undefined {
        // CSS Masking 1 §6.1: the clipping region in the user space of the clipped box, a union of parts that are each the intersection of
        // outlines, as the region of each clip-path that cuts a part narrows it; null when everything is clipped away.
        let result: Array<Array<readonly [SvgPath, boolean]>> | null | undefined;
        styles.setViewport(place[2], place[3]);
        this.inDocument(styles, place[2], place[3], undefined, undefined, () => {
            result = this.pathRegion(element, styles, boxes, rtl);
        });
        return result;
    }

    private regionFrom(value: CssValue | undefined, boxes: (kind: string) => Box | undefined, rtl: boolean): Array<Array<readonly [SvgPath, boolean]>> | null | undefined {
        // CSS Masking 1 §5.1: a reference to anything but a clipPath clips nothing, and a basic shape without area clips everything.
        if (value === undefined || this.keyword(value) === "none") {
            return undefined;
        }
        if (value.kind !== "url") {
            const outline: readonly [SvgPath, boolean] | undefined = this.shapeOutline(value, boxes, rtl);
            return outline === undefined ? null : [[outline]];
        }
        const target: readonly [XMLElement, SvgStyles] | undefined = this.lookup(value.href);
        return target === undefined || !target[1].isSvg(target[0], "clipPath") ? undefined : this.pathRegion(target[0], target[1], boxes, rtl);
    }

    private intersected(first: ReadonlyArray<Array<readonly [SvgPath, boolean]>>, second: ReadonlyArray<Array<readonly [SvgPath, boolean]>>):
        Array<Array<readonly [SvgPath, boolean]>> {
        return first.flatMap((part: Array<readonly [SvgPath, boolean]>) => second.map((other: Array<readonly [SvgPath, boolean]>) => [...part, ...other]));
    }

    private pathRegion(element: XMLElement, styles: SvgStyles, boxes: (kind: string) => Box | undefined, rtl: boolean): Array<Array<readonly [SvgPath, boolean]>> | null | undefined {
        // §6.1: the union of the silhouettes of the children, a shape with its clip-rule and a text with the cells of its glyphs, each cut by its
        // own clip-path, then cut by the clipPath's clip-path; a force-hidden clipPath has no visible child (CSS Display 4 §5).
        if (this.active.has(element) || this.indirect(element, styles)) {
            return undefined;
        }
        const [clipNode, clipStyle]: readonly [SvgNode, ComputedStyle] = styles.placed(element);
        let units: Matrix = SvgGeometry.IDENTITY;
        if (styles.attribute(element, "clipPathUnits") === "objectBoundingBox") {
            const box: Box | undefined = boxes("fill");
            if (box === undefined || box[2] === 0 || box[3] === 0) {
                return null;
            }
            units = [box[2], 0, 0, box[3], box[0], box[1]];
        }
        let result: Array<Array<readonly [SvgPath, boolean]>> | null | undefined;
        this.guarded(element, () => {
            const own: Array<Array<readonly [SvgPath, boolean]>> | null | undefined = this.regionFrom(clipStyle.values["clip-path"], boxes, rtl);
            if (own === null) {
                result = null;
                return;
            }
            const parts: Array<Array<readonly [SvgPath, boolean]>> = [];
            if (!this.veiledBy(clipNode, styles)) {
                this.inDocument(styles, this.width, this.height, undefined, undefined, () =>
                    this.childRegions(clipNode, clipStyle, this.geometry.lift(this.geometry.concat(units, this.transform(clipNode, clipStyle))), parts));
            }
            result = own === undefined ? parts : this.intersected(parts, own);
        });
        return result;
    }

    private childRegions(clipNode: SvgNode, clipStyle: ComputedStyle, outer: Matrix4, parts: Array<Array<readonly [SvgPath, boolean]>>): void {
        // The children as clipShapes() paints them, each part in the user space of the clipped box.
        for (const child of clipNode.element.getChildren()) {
            const node: SvgNode = { element: child, parent: clipNode };
            if (!this.styles.isSvg(child) || !this.passes(child)) {
                continue;
            }
            const childStyle: ComputedStyle = this.styles.style(node, clipStyle);
            if (this.keyword(childStyle.values["display"]) === "none" || this.hidden(childStyle)) {
                continue;
            }
            let shape: SvgNode = node;
            let shapeStyle: ComputedStyle = childStyle;
            let shapeStyles: SvgStyles = this.styles;
            let matrix: Matrix4 = this.geometry.multiply4(outer, this.spatial(node, childStyle));
            if (this.styles.localName(child) === "use") {
                const target: readonly [XMLElement, SvgStyles] | undefined = this.target(child);
                if (target === undefined || !target[1].isSvg(target[0])) {
                    continue;
                }
                matrix = this.geometry.multiply4(matrix, this.geometry.lift(this.offset(childStyle)));
                shapeStyles = target[1];
                shape = { element: target[0] };
                shapeStyle = shapeStyles.style(shape, childStyle);
            }
            const name: string = shapeStyles.localName(shape.element);
            if ((!SHAPES.has(name) && name !== "text") || this.hidden(shapeStyle)) {
                continue;
            }
            const use: Array<Array<readonly [SvgPath, boolean]>> | null | undefined = shape === node || this.boxless(childStyle) ? undefined : this.regionFrom(childStyle.values["clip-path"],
                (kind: string): Box | undefined => this.ownBox(node, childStyle, kind), this.keyword(childStyle.values["direction"]) === "rtl");
            if (use === null) {
                continue;
            }
            const around: Matrix4 = matrix;
            this.inDocument(shapeStyles, this.width, this.height, undefined, undefined, () => {
                // ISO 32000-2 §9.3.6: text that clips adds its glyph outlines with the nonzero rule, as clipShapes() draws it.
                const placed: Matrix4 = shape === node ? matrix : this.geometry.multiply4(matrix, this.spatial(shape, shapeStyle));
                const outlines: ReadonlyArray<readonly [SvgPath, boolean]> = name === "text" ? this.text.silhouette(shape, shapeStyle).map((path: SvgPath): readonly [SvgPath, boolean] =>
                    [path, false]) : this.shapeSilhouette(shape, shapeStyle);
                if (outlines.length === 0) {
                    return;
                }
                const nested: Array<Array<readonly [SvgPath, boolean]>> | null | undefined = this.regionFrom(shapeStyle.values["clip-path"],
                    (kind: string): Box | undefined => this.bbox(shape, shapeStyle, kind), this.keyword(shapeStyle.values["direction"]) === "rtl");
                if (nested === null) {
                    return;
                }
                const own: Array<Array<readonly [SvgPath, boolean]>> = outlines.map((outline: readonly [SvgPath, boolean]) => [outline]);
                const local: Array<Array<readonly [SvgPath, boolean]>> = nested === undefined ? own : this.intersected(own, nested);
                const projected: (region: ReadonlyArray<Array<readonly [SvgPath, boolean]>>, by: Matrix4) => Array<Array<readonly [SvgPath, boolean]>> =
                    (region: ReadonlyArray<Array<readonly [SvgPath, boolean]>>, by: Matrix4): Array<Array<readonly [SvgPath, boolean]>> =>
                        region.map((part: Array<readonly [SvgPath, boolean]>) => part.map((outline: readonly [SvgPath, boolean]): readonly [SvgPath, boolean] =>
                            [this.geometry.projectPath(outline[0], by, this.tolerance()), outline[1]]));
                // The clip-path of a use child is in the use's own user space, which its transform and its translation give (SVG 2 §5.5.2).
                const shown: Array<Array<readonly [SvgPath, boolean]>> = projected(local, placed);
                parts.push(...(use === undefined ? shown : this.intersected(shown, projected(use, around))));
            });
        }
    }

    private indirect(element: XMLElement, styles: SvgStyles): boolean {
        // CSS Masking 1 §6.1: a use child "must directly reference path, text or basic shapes elements. Indirect references are an error and the
        // clipPath element must be ignored", which applies no clipping (§5.1); the references resolve in the clipPath's own document.
        let found: boolean = false;
        this.inDocument(styles, this.width, this.height, this.context, this.contextBox, () => {
            for (const child of element.getChildren()) {
                if (found || !styles.isSvg(child) || styles.localName(child) !== "use") {
                    continue;
                }
                const target: readonly [XMLElement, SvgStyles] | undefined = this.target(child);
                if (target === undefined) {
                    continue;
                }
                const name: string = target[1].localName(target[0]);
                found = !target[1].isSvg(target[0]) || (!SHAPES.has(name) && name !== "text");
            }
        });
        return found;
    }

    private shapeSilhouette(node: SvgNode, style: ComputedStyle): ReadonlyArray<readonly [SvgPath, boolean]> {
        const path: SvgPath | undefined = this.path(node, style);
        return path === undefined ? [] : [[path, this.keyword(style.values["clip-rule"]) === "evenodd"]];
    }

    private clipMask(value: CssValue | undefined, node: SvgNode, style: ComputedStyle): ImageResource | null | undefined {
        return this.clipFrom(value, (kind: string): Box | undefined => this.ownBox(node, style, kind), this.keyword(style.values["direction"]) === "rtl");
    }

    private clipFrom(value: CssValue | undefined, boxes: (kind: string) => Box | undefined, rtl: boolean): ImageResource | null | undefined {
        // CSS Masking 1 §5.1: a reference to anything but a clipPath clips nothing.
        if (value === undefined || this.keyword(value) === "none") {
            return undefined;
        }
        if (value.kind !== "url") {
            return this.shapeMask(value, boxes, rtl);
        }
        const target: readonly [XMLElement, SvgStyles] | undefined = this.lookup(value.href);
        return target === undefined || !target[1].isSvg(target[0], "clipPath") ? undefined : this.clipPathMask(target[0], target[1], boxes, rtl);
    }

    private clipPathMask(element: XMLElement, styles: SvgStyles, boxes: (kind: string) => Box | undefined, rtl: boolean): ImageResource | null | undefined {
        // CSS Masking 1 §6.1: the region is a mask of the clipPath's children painted white, in the units of clipPathUnits, intersected with
        // the clipPath's own clip-path; the object bounding box is that of the element the clipping path applies to.
        if (this.active.has(element) || this.indirect(element, styles)) {
            return undefined;
        }
        const [clipNode, clipStyle]: readonly [SvgNode, ComputedStyle] = styles.placed(element);
        let units: Matrix = SvgGeometry.IDENTITY;
        if (styles.attribute(element, "clipPathUnits") === "objectBoundingBox") {
            const box: Box | undefined = boxes("fill");
            if (box === undefined || box[2] === 0 || box[3] === 0) {
                return null;
            }
            units = [box[2], 0, 0, box[3], box[0], box[1]];
        }
        const area: Box | undefined = this.localArea();
        if (area === undefined) {
            return null;
        }
        let result: ImageResource | null | undefined;
        this.guarded(element, () => {
            const nested: ImageResource | null | undefined = this.clipFrom(clipStyle.values["clip-path"], boxes, rtl);
            if (nested === null) {
                result = null;
                return;
            }
            const form: PdfPage = this.document.startForm(area[2], area[3], false);
            this.drawIn(form, SvgGeometry.IDENTITY, area, () => this.inDocument(styles, this.width, this.height, undefined, undefined, () => {
                if (nested !== undefined) {
                    this.pdf.content.graphicsState(this.pdf.useMask(nested.object, true));
                }
                this.transformed(this.geometry.concat(units, this.transform(clipNode, clipStyle)), () => this.clipShapes(clipNode, clipStyle));
            }));
            result = this.document.finishForm(form, area, SvgGeometry.IDENTITY);
        });
        return result;
    }

    private shapeOutline(value: CssValue, boxes: (kind: string) => Box | undefined, rtl: boolean): readonly [SvgPath, boolean] | undefined {
        // CSS Masking 1 §5.1: a basic shape in its reference box, border-box when none is given, or the edges of the box
        // alone; for an SVG element, content-box and padding-box are its fill-box, and border-box and margin-box its stroke-box.
        const items: ReadonlyArray<CssValue> = value.kind === "list" ? value.items : [value];
        const shape: CssValue | undefined = items.find((item: CssValue) => item.kind === "function");
        const name: string = this.keyword(items.find((item: CssValue) => item.kind === "ident")) ?? "border-box";
        const reference: Box | undefined = name === "view-box" ? [0, 0, this.width, this.height]
            : boxes(name === "stroke-box" || name === "border-box" || name === "margin-box" ? "stroke" : "fill");
        if (reference === undefined) {
            return undefined;
        }
        return shape === undefined ? [this.geometry.rectangle(reference[0], reference[1], reference[2], reference[3], 0, 0), false]
            : this.geometry.basicShape(shape, reference, rtl);
    }

    private shapeMask(value: CssValue, boxes: (kind: string) => Box | undefined, rtl: boolean): ImageResource | null {
        const area: Box | undefined = this.localArea();
        const outline: readonly [SvgPath, boolean] | undefined = this.shapeOutline(value, boxes, rtl);
        if (outline === undefined || area === undefined) {
            return null;
        }
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        this.drawIn(form, SvgGeometry.IDENTITY, area, () => {
            this.pdf.content.fillSpace(this.pdf.useColorSpace(PdfColorSpaces.GRAY));
            this.pdf.content.fillColor([1]);
            if (this.outline(outline[0])) {
                this.pdf.content.fill(outline[1]);
            }
        });
        return this.document.finishForm(form, area, SvgGeometry.IDENTITY);
    }

    private clipShapes(node: SvgNode, style: ComputedStyle): void {
        // CSS Masking 1 §6.1: shapes, text, and uses of shapes and text, each with its clip-rule, transform and clip-path; a child made invisible
        // adds nothing, and a force-hidden clipPath or ancestor of it makes all of them invisible (CSS Display 4 §5).
        if (this.veiledBy(node, this.styles)) {
            return;
        }
        for (const element of node.element.getChildren()) {
            const child: SvgNode = { element, parent: node };
            if (!this.styles.isSvg(element) || !this.passes(element)) {
                continue;
            }
            const childStyle: ComputedStyle = this.styles.style(child, style);
            if (this.keyword(childStyle.values["display"]) === "none" || this.hidden(childStyle)) {
                continue;
            }
            let shape: SvgNode = child;
            let shapeStyle: ComputedStyle = childStyle;
            let styles: SvgStyles = this.styles;
            let after: Matrix = SvgGeometry.IDENTITY;
            if (this.styles.localName(element) === "use") {
                const target: readonly [XMLElement, SvgStyles] | undefined = this.target(element);
                if (target === undefined || !target[1].isSvg(target[0])) {
                    continue;
                }
                after = this.offset(childStyle);
                styles = target[1];
                shape = { element: target[0] };
                shapeStyle = styles.style(shape, childStyle);
            }
            const name: string = styles.localName(shape.element);
            if ((!SHAPES.has(name) && name !== "text") || this.hidden(shapeStyle)) {
                continue;
            }
            const clipped: SvgNode = shape;
            const clippedStyle: ComputedStyle = shapeStyle;
            const outer: Matrix4 = this.spatial(child, childStyle, after);
            const paint: () => void = () => {
                this.pdf.content.fillSpace(this.pdf.useColorSpace(PdfColorSpaces.GRAY));
                this.pdf.content.fillColor([1]);
                if (name === "text") {
                    this.text.paint(clipped, clippedStyle, true);
                    return;
                }
                const path: SvgPath | undefined = this.path(clipped, clippedStyle);
                if (path !== undefined && this.outline(path)) {
                    this.pdf.content.fill(this.keyword(clippedStyle.values["clip-rule"]) === "evenodd");
                }
            };
            this.pdf.content.save();
            this.within(outer, () => {
                // §6.1: the child is clipped by its own clip-path; a use child is the element of SVG 2 §5.5, and the element it renders keeps its own.
                const own: ImageResource | null | undefined = clipped === child || this.boxless(childStyle) ? undefined : this.clipMask(childStyle.values["clip-path"], child, childStyle);
                if (own === null) {
                    return;
                }
                this.clippedBy(own, () => this.inDocument(styles, this.width, this.height, undefined, undefined, () => {
                    const inner: Matrix4 = clipped === child ? SvgGeometry.IDENTITY4 : this.spatial(clipped, clippedStyle);
                    this.within(inner, () => {
                        const nested: ImageResource | null | undefined = this.clipMask(clippedStyle.values["clip-path"], clipped, clippedStyle);
                        if (nested !== null) {
                            this.clippedBy(nested, paint);
                        }
                    });
                }));
            });
            this.pdf.content.restore();
        }
    }

    private veiledBy(node: SvgNode, styles: SvgStyles): boolean {
        // CSS Display 4 §5: force-hidden makes the element and its descendants invisible "regardless of their visibility value".
        for (let current: SvgNode | undefined = node; current !== undefined; current = current.element === styles.root ? undefined : current.parent) {
            if (this.keyword(styles.style(current).values["visibility"]) === "force-hidden") {
                return true;
            }
        }
        return false;
    }

    private clippedBy(mask: ImageResource | undefined, draw: () => void): void {
        if (mask === undefined) {
            draw();
            return;
        }
        const group: ImageResource | undefined = this.group(draw);
        if (group !== undefined) {
            this.pdf.content.graphicsState(this.pdf.useMask(mask.object, true));
            this.pdf.content.paintXObject(this.pdf.useImage(group));
        }
    }

    private mask(node: SvgNode, style: ComputedStyle): readonly [ImageResource, boolean] | null | undefined {
        // CSS Masking 1 §7.1 and §7.10.2: each reference is a layer, the first on top, and each layer but the lowest composites
        // with those below it; a none, or a reference that names no mask element or image, is a layer of transparent black.
        const value: CssValue | undefined = style.values["mask-image"] ?? style.values["mask"];
        const references: ReadonlyArray<CssValue> = value === undefined ? [] : (value.kind === "list" ? value.items : [value]);
        if (references.every((reference: CssValue) => this.keyword(reference) === "none")) {
            return undefined;
        }
        const layers: Array<readonly [ImageResource, boolean] | null> = references.map((reference: CssValue, index: number) => this.layer(reference, index, node, style));
        if (layers.length === 1) {
            return layers[0];
        }
        const area: Box | undefined = this.localArea();
        if (area === undefined) {
            return null;
        }
        let combined: ImageResource = this.coverage(layers[layers.length - 1], area);
        for (let index: number = layers.length - 2; index >= 0; index--) {
            combined = this.composited(this.coverage(layers[index], area), combined, this.keyword(this.layerOf(style.values["mask-composite"], index)) ?? "add", area);
        }
        return [combined, true];
    }

    private borderMask(node: SvgNode, style: ComputedStyle): readonly [ImageResource, boolean] | undefined {
        const source: CssValue | undefined = style.values["mask-border-source"];
        // The box of an svg element of the document is masked as a whole where the document is painted.
        if (source === undefined || source.kind === "ident" || (node.element === this.styles.root && this.styles.isEmbedded())) {
            return undefined;
        }
        const painter: BorderImagePainter = new BorderImagePainter(this.imagePainter(node.element), this.formats, this.document, this.sizes);
        const image: BorderImage | undefined = painter.image(style, "mask-border");
        // CSS Masking 1 §8: without a layout box the border box is the stroke bounding box, and the border widths are 0.
        const box: Box | undefined = this.ownBox(node, style, "stroke");
        const area: Box | undefined = this.localArea();
        if (image === undefined || box === undefined || area === undefined) {
            return undefined;
        }
        const bounds: Rectangle = { x: box[0], y: box[1], width: box[2], height: box[3] };
        const borders: PhysicalSides = [0, 0, 0, 0];
        if (!painter.drawable(image, bounds, borders, style, "mask-border")) {
            return undefined;
        }
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        this.drawIn(form, SvgGeometry.IDENTITY, area, () => painter.paint(image, bounds, borders, style, this.pdf, "mask-border"));
        return [this.document.finishForm(form, area, SvgGeometry.IDENTITY), true];
    }

    private layer(reference: CssValue, index: number, node: SvgNode, style: ComputedStyle): readonly [ImageResource, boolean] | null {
        // CSS Masking 1 §7.2: mask-mode, when it is not match-source, replaces the mask-type of the mask element.
        if (this.keyword(reference) === "none") {
            return null;
        }
        if (reference.kind !== "url" || !this.styles.resolve(reference.href).includes("#")) {
            return this.imageLayer(reference, index, node, style);
        }
        const element: readonly [ImageResource, boolean, boolean] | null = this.maskElement(reference.href, node, style);
        const area: Box | undefined = this.localArea();
        if (element === null || area === undefined) {
            return null;
        }
        const mode: string | undefined = this.keyword(this.layerOf(style.values["mask-mode"], index));
        const luminous: boolean = mode === "alpha" ? false : (mode === "luminance" ? true : element[1]);
        return [luminous ? this.luminance.convert(element[0], area, this.scale, element[2]) : element[0], luminous];
    }

    private imageLayer(image: CssValue, index: number, node: SvgNode, style: ComputedStyle): readonly [ImageResource, boolean] | null {
        // CSS Masking 1 §7.1 and §7.2: the image is positioned in the mask-origin box, repeated, and painted inside the mask-clip
        // box, or all over with no-clip; with match-source an image is an alpha mask, and luminance takes its luminance.
        const area: Box | undefined = this.localArea();
        const origin: Box | undefined = this.maskBox(this.keyword(this.layerOf(style.values["mask-origin"], index)) ?? "border-box", node, style);
        const clipName: string = this.keyword(this.layerOf(style.values["mask-clip"], index)) ?? "border-box";
        const clip: Box | undefined = clipName === "no-clip" ? area : this.maskBox(clipName, node, style);
        if (area === undefined || origin === undefined || clip === undefined) {
            return null;
        }
        const painter: ImagePainter = this.imagePainter(node.element);
        const layer: TileLayer = painter.maskTile(this.layerOf(style.values["mask-position"], index), this.layerOf(style.values["mask-size"], index),
            this.layerOf(style.values["mask-repeat"], index));
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        this.drawIn(form, SvgGeometry.IDENTITY, area, () => {
            this.pdf.content.save();
            if (clipName === "no-clip" || this.clipTo(this.geometry.rectangle(clip[0], clip[1], clip[2], clip[3], 0, 0))) {
                painter.tile(image, layer, { x: origin[0], y: origin[1], width: origin[2], height: origin[3] }, { x: clip[0], y: clip[1], width: clip[2], height: clip[3] },
                    SvgGeometry.IDENTITY, style, this.pdf);
            }
            this.pdf.content.restore();
        });
        const content: ImageResource = this.document.finishForm(form, area, SvgGeometry.IDENTITY);
        return this.keyword(this.layerOf(style.values["mask-mode"], index)) === "luminance" ? [this.luminance.convert(content, area, this.scale, false), true] : [content, false];
    }

    private maskBox(name: string, node: SvgNode, style: ComputedStyle): Box | undefined {
        // CSS Masking 1 §7.1: for an SVG element without a CSS layout box, content-box and padding-box are fill-box and
        // border-box and margin-box are stroke-box; view-box is the nearest viewport.
        if (name === "view-box") {
            return [0, 0, this.width, this.height];
        }
        const box: Box | undefined = this.ownBox(node, style, name === "stroke-box" || name === "border-box" || name === "margin-box" ? "stroke" : "fill");
        return box === undefined || box[2] <= 0 || box[3] <= 0 ? undefined : box;
    }

    imagePainter(user: XMLElement): ImagePainter {
        if (this.maskPainter === undefined) {
            this.maskPainter = new ImagePainter(this.formats, new BoxSizes(() => undefined), this.document, this.colors);
            this.maskPainter.resolver = (reference: string): string => this.styles.resolve(reference);
        }
        this.maskPainter.elements = new SvgElementImages(this, this.styles.isEmbedded() ? this.images.hostElements() : undefined, this.styles, user);
        return this.maskPainter;
    }

    private layerOf(value: CssValue | undefined, index: number): CssValue | undefined {
        // CSS Masking 1 §7.10.2: a list shorter than the number of layers repeats, and the excess values of a longer one are not used.
        return value === undefined || value.kind !== "list" || value.separator !== "comma" ? value : value.items[index % value.items.length];
    }

    private coverage(layer: readonly [ImageResource, boolean] | null, area: Box): ImageResource {
        // A layer as a form in DeviceGray whose gray is the mask value, so that blend modes can composite the layers.
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        this.drawIn(form, SvgGeometry.IDENTITY, area, () => {
            this.fillArea(area, 0);
            if (layer !== null) {
                this.pdf.content.graphicsState(this.pdf.useMask(layer[0].object, layer[1]));
                this.fillArea(area, 1);
            }
        });
        return this.document.finishForm(form, area, SvgGeometry.IDENTITY, PdfColorSpaces.GRAY);
    }

    private fillArea(area: Box, gray: number): void {
        this.pdf.content.fillSpace(this.pdf.useColorSpace(PdfColorSpaces.GRAY));
        this.pdf.content.fillColor([gray]);
        if (this.outline(this.geometry.rectangle(area[0], area[1], area[2], area[3], 0, 0))) {
            this.pdf.content.fill(false);
        }
    }

    private composited(source: ImageResource, destination: ImageResource, operator: string, area: Box): ImageResource {
        // CSS Masking 1 §7.8 gives Porter-Duff operators on mask values, which are alpha: add is Screen (s + d - sd), intersect
        // Multiply (sd), exclude Exclusion (s + d - 2sd), and subtract Multiply by the inverse of the destination (s(1 - d)).
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        this.drawIn(form, SvgGeometry.IDENTITY, area, () => {
            if (operator === "subtract") {
                this.pdf.content.paintXObject(this.pdf.useImage(source));
                this.pdf.content.graphicsState(this.pdf.useState(1, 1, "Multiply"));
                this.pdf.content.paintXObject(this.pdf.useImage(this.inverted(destination, area)));
                return;
            }
            this.pdf.content.paintXObject(this.pdf.useImage(destination));
            this.pdf.content.graphicsState(this.pdf.useState(1, 1, MASK_OPERATORS[operator] ?? "Screen"));
            this.pdf.content.paintXObject(this.pdf.useImage(source));
        });
        return this.document.finishForm(form, area, SvgGeometry.IDENTITY, PdfColorSpaces.GRAY);
    }

    private inverted(layer: ImageResource, area: Box): ImageResource {
        // The difference between white and a gray is one minus it.
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        this.drawIn(form, SvgGeometry.IDENTITY, area, () => {
            this.fillArea(area, 1);
            this.pdf.content.graphicsState(this.pdf.useState(1, 1, "Difference"));
            this.pdf.content.paintXObject(this.pdf.useImage(layer));
        });
        return this.document.finishForm(form, area, SvgGeometry.IDENTITY, PdfColorSpaces.GRAY);
    }

    private maskElement(href: string, node: SvgNode, style: ComputedStyle): readonly [ImageResource, boolean, boolean] | null {
        // CSS Masking 1 §9.1: the mask region in the units of maskUnits and its content in those of maskContentUnits, as a
        // luminance or an alpha mask.
        const target: readonly [XMLElement, SvgStyles] | undefined = this.lookup(href);
        return target === undefined ? null : this.maskOf(target, () => this.ownBox(node, style));
    }

    maskFor(styles: SvgStyles, element: XMLElement, place: Box, area: Box, boxes: (kind: string) => Box | undefined, scale: number): readonly [ImageResource, boolean, boolean] | null {
        // A mask that a box of the CSS box model names: its user space has its origin at the top left of the reference box, as for clipFor,
        // and the object bounding box is the box of fill-box.
        const saved: readonly [number, Array<readonly [PageRectangle, string, boolean]>, number, number, Matrix, Matrix] =
            [this.scale, this.links, this.formHeight, this.quiet, this.ctm, this.origin];
        this.scale = scale;
        this.links = [];
        this.formHeight = 0;
        this.quiet = 1;
        this.ctm = SvgGeometry.IDENTITY;
        this.origin = SvgGeometry.IDENTITY;
        let result: readonly [ImageResource, boolean, boolean] | null = null;
        try {
            styles.setViewport(place[2], place[3]);
            this.withProfiles(styles, () => this.inDocument(styles, place[2], place[3], undefined, undefined, () => {
                result = this.maskOf([element, styles], () => boxes("fill"), area);
            }));
        } finally {
            [this.scale, this.links, this.formHeight, this.quiet, this.ctm, this.origin] = saved;
        }
        return result;
    }

    private maskOf(target: readonly [XMLElement, SvgStyles], bounds: () => Box | undefined, painting?: Box): readonly [ImageResource, boolean, boolean] | null {
        if (!target[1].isSvg(target[0], "mask") || this.active.has(target[0])) {
            return null;
        }
        const [element, styles]: readonly [XMLElement, SvgStyles] = target;
        const [maskNode, maskStyle]: readonly [SvgNode, ComputedStyle] = styles.placed(element);
        const units: boolean = styles.attribute(element, "maskUnits") !== "userSpaceOnUse";
        const contentUnits: boolean = styles.attribute(element, "maskContentUnits") === "objectBoundingBox";
        const box: Box | undefined = units || contentUnits ? bounds() : undefined;
        if ((units || contentUnits) && (box === undefined || box[2] === 0 || box[3] === 0)) {
            return null;
        }
        const read: (attribute: string, fallback: string, basis: number) => number = (attribute: string, fallback: string, basis: number): number => {
            const text: string | undefined = styles.attribute(element, attribute);
            return this.unitLength(text === undefined ? undefined : [text, element, styles], fallback, units, units ? 1 : basis);
        };
        let region: Box = [read("x", "-10%", this.width), read("y", "-10%", this.height), read("width", "120%", this.width), read("height", "120%", this.height)];
        if (units && box !== undefined) {
            region = [box[0] + region[0] * box[2], box[1] + region[1] * box[3], region[2] * box[2], region[3] * box[3]];
        }
        const area: Box | undefined = painting ?? this.localArea();
        if (region[2] <= 0 || region[3] <= 0 || area === undefined) {
            return null;
        }
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        this.drawIn(form, SvgGeometry.IDENTITY, area, () => {
            if (this.clipTo(this.geometry.rectangle(region[0], region[1], region[2], region[3], 0, 0))) {
                this.withinClip(maskStyle, region, () => this.transformed(contentUnits && box !== undefined ? [box[2], 0, 0, box[3], box[0], box[1]] : SvgGeometry.IDENTITY, () =>
                    this.inDocument(styles, this.width, this.height, undefined, undefined, () => this.guarded(element, () => this.quietly(() => this.children(maskNode, maskStyle, false))))));
            }
        });
        return [this.document.finishForm(form, area, SvgGeometry.IDENTITY), this.keyword(maskStyle.values["mask-type"]) !== "alpha",
            this.keyword(maskStyle.values["color-interpolation"]) === "linearrgb"];
    }

    private bbox(node: SvgNode, style: ComputedStyle, kind: string = "fill"): Box | undefined {
        // SVG 2 §8.10: the object ("fill"), stroke or decorated bounding box, without children that are not rendered; the
        // "ink" box, what a plane paints, is the decorated one with the ink of glyphs, which can reach out of their cells.
        const styles: SvgStyles = this.styles;
        const name: string = styles.localName(node.element);
        const stroke: boolean = kind !== "fill" && (this.keyword(style.values["stroke"]) !== "none"
            || this.imageList(node, style, "stroke-image").some((layer: CssValue | undefined) => layer !== undefined));
        if (SHAPES.has(name)) {
            const path: SvgPath | undefined = this.path(node, style);
            if (path === undefined) {
                return undefined;
            }
            const box: Box | undefined = this.geometry.union(this.geometry.bounds(path, SvgGeometry.IDENTITY), stroke ? this.strokeShape(path, style) : undefined);
            return kind === "decorated" || kind === "ink" ? this.geometry.union(box, this.markerBox(path, node, style, kind)) : box;
        }
        if (name === "image") {
            return this.rectangle(style);
        }
        if (name === "foreignObject") {
            return this.positioningRectangle(style);
        }
        if (name === "text") {
            const cells: Box | undefined = this.text.bbox(node, style);
            const box: Box | undefined = kind === "ink" ? this.geometry.union(cells, this.text.ink(node, style)) : cells;
            const half: number = stroke ? this.strokeHalf(style) : 0;
            return box === undefined ? undefined : [box[0] - half, box[1] - half, box[2] + 2 * half, box[3] + 2 * half];
        }
        if (name === "svg" && !this.boxless(style)) {
            return this.viewportBox(node, style, this.rectangle(style), undefined, kind);
        }
        if (name === "use") {
            const target: readonly [XMLElement, SvgStyles] | undefined = this.target(node.element);
            if (target === undefined || this.active.has(target[0])) {
                return undefined;
            }
            const instance: SvgNode = { element: target[0] };
            const size: readonly [number, number] = [styles.pixels(style.values["width"], this.width), styles.pixels(style.values["height"], this.height)];
            let inner: Box | undefined;
            const translation: Matrix = this.offset(style);
            this.measuredWithin(translation, () => this.inDocument(target[1], this.width, this.height, this.context, this.contextBox, () => this.guarded(target[0], () => {
                const instanceStyle: ComputedStyle = target[1].style(instance, style);
                const targetName: string = target[1].localName(target[0]);
                const plain: boolean = targetName !== "symbol" && targetName !== "svg";
                if (plain && this.keyword(instanceStyle.values["display"]) === "none") {
                    return;
                }
                const own: Matrix4 = plain ? this.geometry.multiply4(this.perspective(instance), this.spatial(instance, instanceStyle)) : this.spatial(instance, instanceStyle);
                let content: Box | undefined;
                this.measuredWithin(this.geometry.flatten(own) ?? SvgGeometry.IDENTITY, () => {
                    if (plain) {
                        content = this.bbox(instance, instanceStyle, kind);
                        return;
                    }
                    const [box, reference]: readonly [Box, readonly [number | undefined, number | undefined] | undefined] = this.usedViewport(instance, instanceStyle, style, size);
                    content = this.viewportBox(instance, instanceStyle, box, reference, kind);
                });
                inner = content === undefined ? undefined : this.geometry.projectBox(own, content);
            })));
            return inner === undefined ? undefined : this.geometry.transformBox(translation, inner);
        }
        return this.childrenBox(node, style, kind);
    }

    bboxOf(node: SvgNode, style: ComputedStyle, stroked: boolean): Box | undefined {
        return this.bbox(node, style, stroked ? "stroke" : "fill");
    }

    private ownBox(node: SvgNode, style: ComputedStyle, kind: string = "fill"): Box | undefined {
        // SVG 2 §5.5.2: the translation by x and y ends the transform of a use element, so its own user space, where its clipping paths, masks
        // and transform-origin are taken, lies inside it, and its box there is the one its parent sees less that translation.
        const box: Box | undefined = this.bbox(node, style, kind);
        if (box === undefined || this.styles.localName(node.element) !== "use" || this.boxless(style)) {
            return box;
        }
        return [box[0] - this.styles.pixels(style.values["x"], this.width), box[1] - this.styles.pixels(style.values["y"], this.height), box[2], box[3]];
    }

    private viewportBox(node: SvgNode, style: ComputedStyle, viewport: Box, reference: readonly [number | undefined, number | undefined] | undefined, kind: string): Box | undefined {
        // The content of a viewport, in the coordinates around it.
        const placement: readonly [Matrix, number, number] | undefined = this.placement(node.element, viewport, reference);
        if (placement === undefined) {
            return undefined;
        }
        let box: Box | undefined;
        this.measuredWithin(placement[0], () => this.inDocument(this.styles, placement[1], placement[2], this.context, this.contextBox, () => {
            box = this.childrenBox(node, style, kind);
        }));
        return box === undefined ? undefined : this.geometry.transformBox(placement[0], box);
    }

    private childrenBox(node: SvgNode, style: ComputedStyle, kind: string): Box | undefined {
        const styles: SvgStyles = this.styles;
        let box: Box | undefined;
        for (const element of node.element.getChildren()) {
            if (styles.isSvg(element) && !NEVER_RENDERED.has(styles.localName(element)) && this.passes(element)) {
                const child: SvgNode = { element, parent: node };
                box = this.geometry.union(box, this.childBox(child, styles.style(child, style), kind));
            }
        }
        return box;
    }

    private childBox(child: SvgNode, style: ComputedStyle, kind: string): Box | undefined {
        if (this.keyword(style.values["display"]) === "none" || this.active.has(child.element)) {
            return undefined;
        }
        let box: Box | undefined;
        this.guarded(child.element, () => {
            const own: Matrix4 = this.geometry.multiply4(this.perspective(child), this.spatial(child, style));
            let inner: Box | undefined;
            this.measuredWithin(this.geometry.flatten(own) ?? SvgGeometry.IDENTITY, () => {
                inner = this.bbox(child, style, kind);
            });
            box = inner === undefined ? undefined : this.geometry.projectBox(own, inner);
        });
        return box;
    }

    private strokeShape(path: SvgPath, style: ComputedStyle): Box | undefined {
        // SVG 2 §13.6: a non-scaling stroke has its width in the coordinates of the image, so its shape is found there; §8.10:
        // the stroke shape counts "with the assumption that the element has no dash pattern".
        // CSS Fill and Stroke 3 §4.2.2: an inset stroke adds nothing to the box, and an outset one its whole width.
        if (this.align(style) === "inset") {
            return undefined;
        }
        const stroke: StrokeStyle = this.outlineStyle(style, this.shapeWidth(style), undefined);
        if (!this.hasEffect(style, "non-scaling-stroke")) {
            return this.geometry.bounds(this.geometry.strokeOutline(path, stroke, this.tolerance(), SvgGeometry.IDENTITY3), SvgGeometry.IDENTITY);
        }
        const inverse: Matrix | undefined = this.geometry.invert(this.imageMatrix());
        const shape: SvgPath = this.geometry.strokeOutline(this.geometry.transformPath(path, this.imageMatrix()), stroke, this.imageTolerance(), SvgGeometry.IDENTITY3);
        const bounds: Box | undefined = this.geometry.bounds(shape, SvgGeometry.IDENTITY);
        return inverse === undefined || bounds === undefined ? undefined : this.geometry.transformBox(inverse, bounds);
    }

    private imageTolerance(): number {
        // The flatness in the coordinates of the image, which the current matrix maps the user space to.
        const matrix: Matrix = this.imageMatrix();
        return FLATNESS * Math.sqrt(Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2])) / this.scale;
    }

    private keyword(value: CssValue | undefined): string | undefined {
        return value !== undefined && value.kind === "ident" ? value.lower : undefined;
    }

    fraction(value: CssValue | undefined): number {
        // CSS Color 4 §3.2: an opacity is a number or a percentage, clamped to [0, 1].
        if (value === undefined) {
            return 1;
        }
        return Math.min(1, Math.max(0, value.kind === "percentage" ? value.value / 100 : (value.kind === "number" ? value.value : 1)));
    }
}
