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

import type { CssValue } from "../css/values/CssValue.js";
import type { Box, Homography, Matrix } from "../geometry/PathGeometry.js";
import { PathGeometry } from "../geometry/PathGeometry.js";
import type { Transform } from "../layout/BoxSizes.js";
import { BoxSizes } from "../layout/BoxSizes.js";
import { BoxTransforms } from "../layout/BoxTransforms.js";
import { MotionContainers } from "../layout/MotionContainers.js";
import type { ImageFormat } from "../images/ImageFormats.js";
import type { AnchorLink, BoxFragment, CollapsedBorders, EdgeSource, LineFragment, ObjectArea, Sides, TextPiece, WholeBox } from "../layout/Fragment.js";
import type { MarginForms, PageLayout } from "../pages/PageDriver.js";
import type { PageSetup } from "../PdfGenerator.js";
import type { SourceElement } from "../parse/SourceElement.js";
import type { ElementBox } from "../pdf/BoxTree.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import { DisplayTypes } from "../pdf/DisplayTypes.js";
import type { PageCanvas, Rectangle } from "../pdf/PageCanvas.js";
import { SvgGeometry } from "../svg/SvgGeometry.js";
import type { Matrix4, SvgPath } from "../svg/SvgGeometry.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import { PdfSyntax } from "../writer/PdfSyntax.js";
import { PdfColorSpaces } from "../writer/PdfColorSpaces.js";
import type { ImageResource, PageRectangle, PdfPage } from "../writer/PdfPage.js";
import type { ColorStop } from "../writer/PdfShadings.js";
import type { BackgroundPlace, BackgroundShape } from "./BackgroundPainter.js";
import { BackgroundPainter } from "./BackgroundPainter.js";
import type { BorderImage } from "./BorderImagePainter.js";
import { BorderImagePainter } from "./BorderImagePainter.js";
import type { PhysicalSides } from "./BorderPainter.js";
import { BorderPainter } from "./BorderPainter.js";
import type { BorderShape, Clipping, ShapeRegion } from "./BorderShapePainter.js";
import { BorderShapePainter } from "./BorderShapePainter.js";
import type { CornerRadii, CornerShapes, Corners } from "./CornerContour.js";
import { CornerContour } from "./CornerContour.js";
import { LuminanceMasks } from "../raster/LuminanceMasks.js";
import { GapDecorations } from "./GapDecorations.js";
import type { ColorOutput } from "./ColorOutput.js";
import { ClipRectangle } from "./ClipRectangle.js";
import type { ImageMarks } from "./ImagePainter.js";
import { ImagePainter } from "./ImagePainter.js";
import type { Shadow } from "./ShadowPainter.js";
import { ShadowPainter } from "./ShadowPainter.js";
import { TextPainter } from "./TextPainter.js";

interface Clip {
    rectangle: Rectangle;
    corners: Corners;
    shape?: ReadonlyArray<Clipping>;
    empty?: boolean;
}

export interface ClipArea {
    rectangle: Rectangle;
    corners: Corners;
    shape?: ReadonlyArray<Clipping>;
    across: boolean;
    down: boolean;
}

export interface BoxContent {
    paint(fragment: BoxFragment, inner: Transform, pdf: PdfPage): void;
    ink(fragment: BoxFragment, inner: Transform): Box | undefined;
    shapes(fragment: BoxFragment, inner: Transform, pdf: PdfPage): void;
}

export interface ElementCopy {
    width: number;
    height: number;
    placements: ReadonlyArray<Placement>;
    vector?: VectorElement;
}

interface VectorElement {
    element: SourceElement;
    width: number;
    height: number;
}

interface Placement {
    fragment: BoxFragment;
    transform: Transform;
    frame: number;
    line?: InlineSlice;
}

interface Collected {
    links: Array<readonly [PageRectangle, string, boolean]>;
    destinations: Array<readonly [string, number, number]>;
}

interface WholeGeometry {
    area: Rectangle;
    margin: PhysicalSides;
    border: PhysicalSides;
    padding: PhysicalSides;
    sizing: Rectangle;
}

interface Placed {
    fragment: BoxFragment;
    transform: Transform;
    frame: number;
    view: Matrix4 | undefined;
}

interface Held {
    clip: Clip;
    positioned: boolean;
    fixed: boolean;
}

interface Grouping {
    alpha: number;
    blend: string;
}

interface Layer {
    fragment: BoxFragment;
    transform: Transform;
    frame: number;
    z: number;
    context: boolean;
    clips: ReadonlyArray<Clip>;
    matrix?: Matrix4;
    host?: ElementBox;
    held?: ReadonlyArray<Held>;
    line?: InlineSlice;
    fading?: InlineSlice;
    parents?: ReadonlyArray<BoxFragment>;
    parentTransforms?: ReadonlyArray<Transform>;
    parentFrames?: ReadonlyArray<number>;
}

interface InlineSlice {
    line: LineFragment;
    transform: Transform;
    decorators: ReadonlyArray<ComputedStyle>;
}

interface Space {
    popped: Set<BoxFragment>;
    extending: Set<BoxFragment>;
}

interface Plane {
    entry: Layer;
    matrix: Matrix4;
}

const POINTS_PER_PIXEL: number = 0.75;
const NO_CHILDREN: ReadonlyArray<BoxFragment | LineFragment> = [];
const PHYSICAL: number = 0;
const SIDE_NAMES: ReadonlyArray<string> = ["block-start", "inline-end", "block-end", "inline-start"];
const PHYSICAL_NAMES: ReadonlyArray<string> = ["top", "right", "bottom", "left"];
const RULE_WIDTHS: ReadonlyMap<string, number> = new Map<string, number>([["thin", 1], ["medium", 3], ["thick", 5]]);
const HIDDEN: ReadonlySet<string> = new Set<string>(["hidden", "collapse", "force-hidden"]);
const MASK_OPERATORS: Readonly<Record<string, string>> = { add: "Screen", intersect: "Multiply", exclude: "Exclusion" };
const OUTLINE_MEDIUM: number = 3;
const REGION_FLATNESS: number = 0.05;
const PIECE_TOLERANCE: number = 0.001;
const AREA_TOLERANCE: number = Math.pow(10, -PdfSyntax.DECIMALS);
const CELL_FLOOR: number = 0.25;
const CELL_ERROR: number = 0.05;
const CELL_OVERLAP: number = 0.5;
const MARK_GAP: number = 3;
const MARK_ARM: number = 6;
const MARK_STROKE: number = 0.5;
const RADII: ReadonlyArray<string> = ["border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"];
const SHAPE_PROPERTIES: ReadonlyArray<string> = ["corner-top-left-shape", "corner-top-right-shape", "corner-bottom-right-shape", "corner-bottom-left-shape"];
const CORNER_SHAPES: ReadonlyMap<string, number> = new Map<string, number>([
    ["round", 1], ["squircle", 2], ["square", Infinity], ["bevel", 0], ["scoop", -1], ["notch", -Infinity], ["infinity", Infinity], ["-infinity", -Infinity]
]);
const RELEVANT_SIDES: ReadonlyArray<number> = [0, 3, 2, 1];
const NO_SIDES: PhysicalSides = [0, 0, 0, 0];
const CLIPPING: ReadonlySet<string> = new Set<string>(["hidden", "clip", "scroll", "auto"]);
const OPAQUE: CssValue = { kind: "color", space: "srgb", components: [0, 0, 0], alpha: 1, legacy: false };
const OPAQUE_SIDES: ReadonlyArray<CssValue> = [OPAQUE, OPAQUE, OPAQUE, OPAQUE];
const FADE_RAMP: ReadonlyArray<ColorStop> = [{ offset: 0, components: [0] }, { offset: 1, components: [1] }];

export class PagePainter {

    private readonly setup: PageSetup;
    private readonly document: PdfDocument;
    private readonly sizes: BoxSizes = new BoxSizes((): number | undefined => undefined);
    private readonly displays: DisplayTypes = new DisplayTypes();
    private readonly decorations: GapDecorations = new GapDecorations();
    private readonly transforms: BoxTransforms = new BoxTransforms(this.sizes);
    private readonly motion: MotionContainers;
    private readonly pseudoKeys: WeakMap<SourceElement, Map<string, ElementBox>> = new WeakMap<SourceElement, Map<string, ElementBox>>();
    private readonly forced: WeakSet<ElementBox> = new WeakSet<ElementBox>();
    private forcedRoot?: ElementBox;
    private readonly text: TextPainter;
    private readonly backgrounds: BackgroundPainter;
    private readonly borders: BorderPainter;
    private readonly borderShapes: BorderShapePainter;
    private readonly images: ImagePainter;
    private readonly borderImages: BorderImagePainter;
    private readonly luminance: LuminanceMasks;
    private readonly shadows: ShadowPainter;
    private annotated?: PdfPage;
    private readonly geometry: SvgGeometry = new SvgGeometry();
    private reach: Rectangle = { x: 0, y: 0, width: 0, height: 0 };
    private lens?: Homography;
    private space?: Space;
    private footprint?: Box;
    private backdropRoot: readonly [PdfPage, Matrix] | undefined;
    private plane: Layer | undefined;
    private moved: boolean = false;
    private outlined: number = 0;
    private base: Matrix = PathGeometry.IDENTITY;
    private page: Rectangle = { x: 0, y: 0, width: 0, height: 0 };
    private pageOffset: number = 0;
    private drawing?: BoxContent;
    private collected?: Collected;
    private readonly enclosedFragments: Array<BoxFragment> = [];
    private readonly enclosedTransforms: Array<Transform> = [];
    private readonly enclosedFrames: Array<number> = [];
    private allPages: ReadonlyArray<PageLayout> = [];
    private currentGlue: readonly [number, number] = [0, 0];
    private readonly gluedFill: Map<ElementBox, Box | undefined> = new Map<ElementBox, Box | undefined>();
    private readonly gluedStroke: Map<ElementBox, Box | undefined> = new Map<ElementBox, Box | undefined>();
    private readonly slicedFill: Map<BoxFragment, Box | undefined> = new Map<BoxFragment, Box | undefined>();
    private readonly slicedStroke: Map<BoxFragment, Box | undefined> = new Map<BoxFragment, Box | undefined>();
    private pageRoots: ReadonlyArray<Layer> = [];
    private pageBoxes?: Map<ElementBox, Array<BoxFragment>>;
    private readonly readingRanks: Map<BoxFragment, number> = new Map<BoxFragment, number>();
    private readonly placedAt: Map<BoxFragment, Transform> = new Map<BoxFragment, Transform>();
    private readonly framesAt: Map<BoxFragment, number> = new Map<BoxFragment, number>();
    private readonly linesAt: Map<BoxFragment, LineFragment> = new Map<BoxFragment, LineFragment>();
    private readonly holdersAt: Map<BoxFragment, Transform> = new Map<BoxFragment, Transform>();
    private readonly parentsAt: Map<BoxFragment, BoxFragment> = new Map<BoxFragment, BoxFragment>();
    private readonly walkedFragments: Array<BoxFragment> = [];
    private readonly walkedTransforms: Array<Transform> = [];
    private readonly walkedFrames: Array<number> = [];
    private initialSet: boolean = false;
    private readonly fadingLines: Set<LineFragment> = new Set<LineFragment>();

    constructor(setup: PageSetup, document: PdfDocument) {
        this.setup = setup;
        this.document = document;
        const colors: ColorOutput = setup.colors;
        this.text = new TextPainter(document, colors, this.sizes, setup.metrics, setup.viewport, setup.palettes, setup.images);
        this.borders = new BorderPainter(colors, this.sizes);
        this.borderShapes = new BorderShapePainter(this.borders, colors, document, setup.images);
        this.images = new ImagePainter(setup.images, this.sizes, document, colors);
        this.motion = new MotionContainers(this.sizes, setup.images);
        this.images.elements = setup.elements;
        this.text.painter = this.images;
        this.text.enclosingFragments = this.enclosedFragments;
        this.text.enclosingTransforms = this.enclosedTransforms;
        this.text.enclosingFrames = this.enclosedFrames;
        this.text.layered = (box: ElementBox): boolean => this.isLayered(box);
        this.text.areaOf = (fragment: BoxFragment,transform: Transform, box: string, line: LineFragment | undefined, mode: string): Rectangle =>
            this.textArea(fragment, transform, box, line, mode);
        this.text.textOf = (fragment: BoxFragment, transform: Transform, frame: number, line: LineFragment | undefined, stroked: boolean, mode: string): Rectangle | undefined =>
            this.textBox(fragment, transform, frame, line, stroked, mode);
        this.borderImages = new BorderImagePainter(this.images, setup.images, document, this.sizes);
        this.luminance = new LuminanceMasks(document, setup.images);
        this.backgrounds = new BackgroundPainter(colors, this.borders, this.images, document);
        this.shadows = new ShadowPainter(this.sizes, this.borders, colors, document,
            (rectangle: Rectangle, distance: number, corners: Corners): readonly [Rectangle, Corners] => this.spread(rectangle, [-distance, -distance, -distance, -distance], corners));
    }

    paint(page: PageLayout, pdf: PdfPage): void {
        // The layout is in CSS pixels, and the page in points.
        const canvas: PageCanvas = page.canvas;
        const top: ElementBox | undefined = (page.content ?? page.fixed)?.box;
        if (top !== undefined && top !== this.forcedRoot) {
            this.forcedRoot = top;
            this.markForced(top, false);
        }
        this.annotated = pdf;
        this.reach = canvas.paintArea;
        delete this.lens;
        this.moved = false;
        this.pageOffset = canvas.offset;
        pdf.content.transform(POINTS_PER_PIXEL, 0, 0, POINTS_PER_PIXEL, canvas.offset * POINTS_PER_PIXEL, canvas.offset * POINTS_PER_PIXEL);
        // The default space of the page has its origin at the bottom left in points; a pattern is placed in it.
        this.base = [POINTS_PER_PIXEL, 0, 0, -POINTS_PER_PIXEL, canvas.offset * POINTS_PER_PIXEL, pdf.height - canvas.offset * POINTS_PER_PIXEL];
        const sheet: Rectangle = { x: 0, y: 0, width: canvas.sheet.width, height: canvas.sheet.height };
        this.page = sheet;
        const roots: Array<Layer> = [];
        for (const fragment of [page.content, page.footnotes, ...(page.floats ?? []), page.fixed]) {
            if (fragment !== undefined) {
                roots.push(this.pageLayer(fragment, page, canvas));
            }
        }
        this.currentGlue = page.glue ?? [0, 0];
        const marginRoots: Array<Layer> = this.marginLayers(page.margins ?? []);
        this.pageRoots = [...roots, ...marginRoots];
        this.rankRoots(this.pageRoots);
        delete this.pageBoxes;
        this.placedAt.clear();
        this.framesAt.clear();
        this.linesAt.clear();
        this.holdersAt.clear();
        this.parentsAt.clear();
        this.anchorVisibility(roots);
        this.anchorVisibility(marginRoots);
        // CSS Paged Media 3 §7.3: rendering is clipped at the bleed area, and an empty one cannot be a clip, since ISO 32000-2 §10.7.4 makes a clip
        // "the set of pixels that would be included by a fill operation" and "A zero-width or zero-height rectangle paints a line 1 pixel wide".
        if (canvas.paintArea.width <= 0 || canvas.paintArea.height <= 0) {
            this.unseen([...roots, ...this.marginLayers(page.margins ?? [])]);
            this.marks(pdf, canvas);
            return;
        }
        const pageBorders: PhysicalSides = [canvas.borders.top, canvas.borders.right, canvas.borders.bottom, canvas.borders.left];
        const pagePadding: PhysicalSides = [canvas.padding.top, canvas.padding.right, canvas.padding.bottom, canvas.padding.left];
        // CSS Page 3 §3: "The edges of the page area on the first page establish the rectangle that is the initial containing block."
        this.text.base = this.base;
        if (!this.initialSet) {
            this.initialSet = true;
            this.text.initial = [canvas.borderBox.x + pageBorders[3] + pagePadding[3], canvas.borderBox.y + pageBorders[0] + pagePadding[0],
                canvas.borderBox.width - pageBorders[1] - pageBorders[3] - pagePadding[1] - pagePadding[3],
                canvas.borderBox.height - pageBorders[0] - pageBorders[2] - pagePadding[0] - pagePadding[2]];
        }
        const clipped: boolean = canvas.bleed !== 0 || canvas.cropMarks || canvas.crossMarks;
        if (clipped) {
            pdf.content.save();
            pdf.content.rectangle(canvas.paintArea.x, canvas.paintArea.y, canvas.paintArea.width, canvas.paintArea.height);
            pdf.content.clip(false);
        }
        // "its background painting area is the bleed area, which covers the entire page box, including its margins
        // (regardless of background-clip)"; "Page backgrounds are anchored within the page box's padding area by default".
        this.backgrounds.paint(canvas.paintArea, NO_SIDES, NO_SIDES, canvas.style, pdf, "border-box", CornerContour.NONE,
            { base: this.base, page: sheet, whole: [canvas.borderBox, pageBorders, pagePadding] });
        // "the page-margin boxes never interleave with parts of the document content", which is one stacking context of
        // z-index 0 above the page background; each margin box makes a stacking context and takes z-index as if positioned.
        const margins: Array<Layer> = this.marginLayers(page.margins ?? []);
        const forms: MarginForms | undefined = page.forms;
        if (forms?.below !== undefined) {
            pdf.content.paintXObject(pdf.useImage(forms.below));
        }
        for (const layer of margins.filter((candidate: Layer) => candidate.z < 0).sort(this.order)) {
            this.context(layer, pdf, false);
        }
        // CSS Backgrounds 4 §4.1: "The document canvas background is drawn as the page box's background", and the root does not paint it
        // again. CSS Transforms 1 §3: a root transform "applies to the entire canvas, including any background", so it covers the page.
        const canvasBackground: (target: PdfPage) => void = (target: PdfPage): void => {
            // Backgrounds 4 §2.8: "the background-clip property has no effect when specified on" the root element.
            const whole: readonly [Rectangle, PhysicalSides, PhysicalSides] = this.rootArea(page);
            this.backgrounds.paint(this.moved ? this.reach : canvas.borderBox, pageBorders, pagePadding, this.setup.root, target, "border-box", CornerContour.NONE,
                this.moved ? { base: this.base, whole } : { base: this.base, page: sheet, whole });
        };
        const rootLayer: Layer | undefined = page.content === undefined ? undefined : this.pageLayer(page.content, page, canvas);
        if (rootLayer?.matrix === undefined) {
            canvasBackground(pdf);
        } else {
            this.transformed(rootLayer, rootLayer.matrix, pdf, canvasBackground);
        }
        this.borders.paint(canvas.borderBox, pageBorders, PHYSICAL_NAMES.map((side: string) => this.keyword(canvas.style.values["border-" + side + "-style"])),
            PHYSICAL_NAMES.map((side: string) => canvas.style.values["border-" + side + "-color"]), canvas.style, pdf);
        // GCPM 3 §2.4.1: the footnote area is placed in the page area, in the same coordinates as the content; CSS Page Floats 3 §3.1:
        // the page floats too, which take their parts of the page area.
        for (const fragment of [page.content, page.footnotes, ...(page.floats ?? []), page.fixed]) {
            if (fragment === undefined) {
                continue;
            }
            this.context(this.pageLayer(fragment, page, canvas), pdf, fragment === page.content);
        }
        for (const layer of margins.filter((candidate: Layer) => candidate.z >= 0).sort(this.order)) {
            this.context(layer, pdf, false);
        }
        if (forms !== undefined) {
            pdf.content.paintXObject(pdf.useImage(forms.above));
        }
        // CSS Paged Media 3 Appendix A lists outline among the page properties, and CSS UI 4 §3.1: "the outline is always on top".
        const around: readonly [Rectangle, Corners, number] | undefined = this.outlineAround(canvas.borderBox, canvas.style);
        if (around !== undefined) {
            this.drawOutline(around, canvas.style, pdf);
        }
        if (clipped) {
            pdf.content.restore();
        }
        this.marks(pdf, canvas);
    }

    private pageLayer(fragment: BoxFragment, page: PageLayout, canvas: PageCanvas): Layer {
        const area: Rectangle = canvas.pageArea;
        const frame: number = this.sizes.frame((page.content ?? fragment).box.style);
        const transform: Transform = this.sizes.compose([1, 0, 0, 1, area.x, area.y], this.sizes.between(frame, PHYSICAL, area.width, area.height));
        this.motion.mark(fragment, transform, frame, [area.x, area.y, area.width, area.height]);
        return this.layer(fragment, transform, frame, 0, true, [], undefined, undefined);
    }

    private rootArea(page: PageLayout): readonly [Rectangle, PhysicalSides, PhysicalSides] {
        // The box of the root element on the page, or the page area when the page holds none of it.
        const area: Rectangle = page.canvas.pageArea;
        const fragment: BoxFragment | undefined = page.content;
        if (fragment === undefined) {
            return [area, NO_SIDES, NO_SIDES];
        }
        const transform: Transform = this.sizes.compose([1, 0, 0, 1, area.x, area.y], this.sizes.between(this.sizes.frame(fragment.box.style), PHYSICAL, area.width, area.height));
        const box: readonly [number, number, number, number] = this.sizes.mapped(transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
        const [borders, padding]: readonly [PhysicalSides, PhysicalSides] = this.edges(fragment);
        return [{ x: box[0], y: box[1], width: box[2], height: box[3] }, borders, padding];
    }

    margins(fragments: ReadonlyArray<BoxFragment>, forms: MarginForms, document: PdfDocument, page: PdfPage, canvas: PageCanvas): void {
        // The margin boxes are painted in forms whose own space is the page in pixels; CSS Paged Media 3 §7.3: the bleed area is "the extent
        // beyond the page box at which the page rendering is clipped", so the forms cover it as the page does.
        this.base = PathGeometry.IDENTITY;
        this.page = { x: 0, y: 0, width: canvas.sheet.width, height: canvas.sheet.height };
        this.annotated = page;
        this.pageOffset = canvas.offset;
        this.reach = canvas.paintArea;
        delete this.lens;
        this.moved = false;
        const layers: Array<Layer> = this.marginLayers(fragments);
        this.rankRoots(layers, false);
        this.anchorVisibility(layers);
        const empty: boolean = canvas.paintArea.width <= 0 || canvas.paintArea.height <= 0;
        if (empty) {
            this.unseen(layers);
        }
        const shown: Array<Layer> = empty ? [] : layers;
        if (forms.below !== undefined) {
            this.form(shown.filter((candidate: Layer) => candidate.z < 0), forms.below, document, canvas.paintArea);
        }
        this.form(shown.filter((candidate: Layer) => forms.below === undefined || candidate.z >= 0), forms.above, document, canvas.paintArea);
    }

    private rankRoots(roots: ReadonlyArray<Layer>, restart: boolean = true): void {
        if (restart) {
            this.readingRanks.clear();
        }
        for (const root of roots) {
            this.rankFragment(root.fragment);
        }
    }

    private rankFragment(fragment: BoxFragment): void {
        // CSS Display 4 §reading-flow: the boxes are in reading order, which fragment.reading gives for the children of a flex or grid container,
        // and the tab order of the links on the page follows it.
        this.readingRanks.set(fragment, this.readingRanks.size);
        const children: ReadonlyArray<BoxFragment | LineFragment> = fragment.children ?? [];
        const order: ReadonlyArray<number> | undefined = fragment.reading !== undefined && fragment.reading.length === children.length ? fragment.reading : undefined;
        for (let index: number = 0; index < children.length; index++) {
            const child: BoxFragment | LineFragment = children[order === undefined ? index : order[index]];
            if (child.kind === "box") {
                this.rankFragment(child);
                continue;
            }
            for (const piece of child.pieces) {
                if (piece.kind === "box") {
                    this.rankFragment(piece);
                }
            }
        }
    }

    private unseen(layers: ReadonlyArray<Layer>): void {
        // Layers that a clip takes away whole are not drawn, and the destinations of their elements stay on the page as those of invisible boxes do.
        for (const layer of layers) {
            this.veiledMarks(layer.fragment, layer.transform, layer.frame, undefined, true);
        }
    }

    projectedFormula(fragment: BoxFragment, transform: Transform, pdf: PdfPage, drawing: BoxContent, area: Box, homography: Homography): ImageMarks {
        const inverse: Homography | undefined = this.geometry.invertHomography(homography);
        if (inverse === undefined) {
            return { links: [], destinations: [] };
        }
        const plane: PdfPage = this.document.startForm(area[2], area[3], false);
        const marks: ImageMarks = this.formula(fragment, transform, plane, drawing, area, undefined, PathGeometry.IDENTITY);
        this.tiles(pdf, this.document.finishForm(plane, area, PathGeometry.IDENTITY), homography, inverse, area);
        return marks;
    }

    formula(fragment: BoxFragment, transform: Transform, pdf: PdfPage, drawing: BoxContent, area: Box, page: Rectangle | undefined, base?: Matrix): ImageMarks {
        // MathML Core §3.1.4: the boxes inside a formula are stacking contexts painted in the order of CSS 2 Appendix E, into the formula's form,
        // whose y goes down from its top; the math element's own box, with its background and effects, is the replaced box that shows the form.
        const saved: readonly [PdfPage | undefined, Rectangle, Homography | undefined, boolean, Matrix, Rectangle, BoxContent | undefined, Collected | undefined] =
            [this.annotated, this.reach, this.lens, this.moved, this.base, this.page, this.drawing, this.collected];
        const textBase: Matrix = this.text.base;
        const marks: Collected = { links: [], destinations: [] };
        delete this.annotated;
        delete this.lens;
        this.reach = { x: area[0], y: area[1], width: area[2], height: area[3] };
        // CSS Backgrounds 3 §2.5: a fixed background is placed by the page box, given in the form's space; without one the formula is in a
        // transform, where CSS Transforms 1 §3 treats fixed as scroll.
        this.moved = page === undefined;
        this.page = page ?? this.reach;
        this.base = base ?? [1, 0, 0, -1, 0, pdf.height];
        if (base !== undefined) {
            this.text.base = base;
        }
        this.drawing = drawing;
        this.collected = marks;
        try {
            const layer: Layer = this.layer(fragment, transform, this.sizes.frame(fragment.box.style), 0, true, [], undefined, undefined);
            this.anchorVisibility([layer]);
            this.stack(layer, pdf, false, false, false);
        } finally {
            if (saved[0] === undefined) {
                delete this.annotated;
            } else {
                this.annotated = saved[0];
            }
            this.reach = saved[1];
            if (saved[2] === undefined) {
                delete this.lens;
            } else {
                this.lens = saved[2];
            }
            this.moved = saved[3];
            this.base = saved[4];
            this.page = saved[5];
            this.restoreContent(saved[6], saved[7]);
            this.text.base = textBase;
        }
        return marks;
    }

    elementCopy(pages: ReadonlyArray<PageLayout>, element: SourceElement): ElementCopy | undefined {
        // CSS Images 4 §2.7: the border boxes of all the fragments, those on several pages placed as if the page areas were joined
        // in the pagination direction; an element that makes no stacking context gives an invalid image.
        const format: ImageFormat | undefined = this.setup.images.elementFormat(element);
        const outermost: SourceElement | undefined = format?.outermost?.(element);
        if (format !== undefined && outermost !== undefined && outermost !== element) {
            return this.vectorCopy(pages, element, outermost, format);
        }
        const placements: Array<Placement> = [];
        let joined: number = 0;
        for (const page of pages) {
            const area: Rectangle = page.canvas.pageArea;
            const before: number = placements.length;
            let frame: number = PHYSICAL;
            for (const fragment of [page.content, page.footnotes, ...(page.floats ?? []), page.fixed]) {
                if (fragment === undefined) {
                    continue;
                }
                const layer: Layer = this.pageLayer(fragment, page, page.canvas);
                frame = layer.frame;
                const vertical: boolean = (frame & BoxSizes.VERTICAL) !== 0;
                const along: number = (frame & BoxSizes.BLOCK_REVERSED) !== 0 ? -joined : joined;
                const shift: Transform = [1, 0, 0, 1, (vertical ? along : 0) - area.x, (vertical ? 0 : along) - area.y];
                this.find(element, fragment, this.sizes.compose(shift, layer.transform), frame, undefined, placements);
            }
            const found: Placement | undefined = placements[before];
            // A fixed box is repeated on every page, and its first page shows all of it.
            if (found !== undefined && this.keyword(found.fragment.box.style.values["position"]) === "fixed") {
                break;
            }
            joined += (frame & BoxSizes.VERTICAL) !== 0 ? area.width : area.height;
        }
        return this.copyOf(placements);
    }

    fragmentCopy(root: BoxFragment, element: SourceElement, viewport: readonly [number, number]): ElementCopy | undefined {
        const frame: number = this.sizes.frame(root.box.style);
        const vertical: boolean = (frame & BoxSizes.VERTICAL) !== 0;
        const transform: Transform = this.sizes.between(frame, PHYSICAL, vertical ? root.blockSize : root.inlineSize, vertical ? root.inlineSize : root.blockSize);
        const placed: BoxFragment = { ...root, inline: 0, block: 0 };
        const format: ImageFormat | undefined = this.setup.images.elementFormat(element);
        const outermost: SourceElement | undefined = format?.outermost?.(element);
        const found: Array<Placement> = [];
        if (format !== undefined && outermost !== undefined && outermost !== element) {
            // The svg element can be one of the content, or the drawing that holds the content, whose viewport is then given.
            this.find(outermost, placed, transform, frame, undefined, found);
            return this.sizedVector(element, format, found, viewport);
        }
        this.find(element, placed, transform, frame, undefined, found);
        return this.copyOf(found);
    }

    private copyOf(placements: ReadonlyArray<Placement>): ElementCopy | undefined {
        const first: Placement | undefined = placements[0];
        if (first === undefined || !this.makesImage(first.fragment.box)) {
            return undefined;
        }
        const boxes: Array<Box> = placements.map((placement: Placement): Box => this.decoratedBox(placement.fragment, placement.transform));
        const left: number = Math.min(...boxes.map((box: Box) => box[0]));
        const top: number = Math.min(...boxes.map((box: Box) => box[1]));
        const origin: Transform = [1, 0, 0, 1, -left, -top];
        return {
            width: Math.max(...boxes.map((box: Box) => box[0] + box[2])) - left,
            height: Math.max(...boxes.map((box: Box) => box[1] + box[3])) - top,
            placements: placements.map((placement: Placement): Placement => {
                const moved: Placement = { fragment: placement.fragment, transform: this.sizes.compose(origin, placement.transform), frame: placement.frame };
                if (placement.line !== undefined) {
                    moved.line = { line: placement.line.line, transform: this.sizes.compose(origin, placement.line.transform), decorators: [] };
                }
                return moved;
            })
        };
    }

    private vectorCopy(pages: ReadonlyArray<PageLayout>, element: SourceElement, outermost: SourceElement, format: ImageFormat): ElementCopy | undefined {
        // CSS Images 4 §2.7: an element of the SVG rendering model has the box that SVG gives it, at the size it has in the document.
        const found: Array<Placement> = [];
        for (const page of pages) {
            for (const fragment of [page.content, page.footnotes, ...(page.floats ?? []), page.fixed]) {
                if (fragment !== undefined && found.length === 0) {
                    const layer: Layer = this.pageLayer(fragment, page, page.canvas);
                    this.find(outermost, fragment, layer.transform, layer.frame, undefined, found);
                }
            }
        }
        return found.length === 0 ? undefined : this.sizedVector(element, format, found);
    }

    private sizedVector(element: SourceElement, format: ImageFormat, found: ReadonlyArray<Placement>, drawing?: readonly [number, number]): ElementCopy | undefined {
        if (format.isElementSource?.(element) !== true) {
            return undefined;
        }
        const box: Box | undefined = found.length === 0 ? undefined : this.images.objectBox(found[0].fragment, found[0].transform, found[0].frame);
        const viewport: readonly [number, number] | undefined = box === undefined ? drawing : [box[2], box[3]];
        if (viewport === undefined) {
            return undefined;
        }
        const size: readonly [number, number] | undefined = format.elementSize?.(element, viewport[0], viewport[1]);
        return size === undefined ? undefined : { width: size[0], height: size[1], placements: [], vector: { element, width: viewport[0], height: viewport[1] } };
    }

    private decoratedBox(fragment: BoxFragment, transform: Transform): Box {
        // CSS Images 4 §2.7: the decorated bounding box "contains the border image areas of all the fragments".
        const mapped: Box = this.sizes.mapped(transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
        const rectangle: Rectangle = { x: mapped[0], y: mapped[1], width: mapped[2], height: mapped[3] };
        const whole: WholeGeometry | undefined = this.wholeGeometry(fragment, transform);
        const shape: Rectangle = whole?.area ?? rectangle;
        const area: Rectangle = this.borderImages.area(shape, whole?.border ?? this.edges(fragment)[0], fragment.box.style);
        const shown: Rectangle = whole === undefined ? area : this.sliced(rectangle, shape, area);
        return [shown.x, shown.y, shown.width, shown.height];
    }

    makesImage(box: ElementBox): boolean {
        return box.element?.getParent() === undefined || this.stacks(box) || (this.isPositioned(box) && this.zIndex(box) !== undefined)
            || this.isOutermost(box);
    }

    private isOutermost(box: ElementBox): boolean {
        // SVG 2 §3.4.1: an outermost svg element always establishes a stacking context.
        return box.element !== undefined && box.pseudoElement === undefined && this.setup.images.elementFormat(box.element)?.outermost?.(box.element) === box.element;
    }

    private find(element: SourceElement, fragment: BoxFragment, transform: Transform, frame: number, line: InlineSlice | undefined, found: Array<Placement>): void {
        if (fragment.box.element === element && fragment.box.pseudoElement === undefined) {
            const placement: Placement = { fragment, transform, frame };
            if (line !== undefined && !fragment.box.replaced && this.displays.isInlineBox(fragment.box.display)) {
                placement.line = line;
            }
            found.push(placement);
            return;
        }
        const inner: Transform = this.sizes.compose(transform, this.sizes.inside(fragment, frame));
        const own: number = this.sizes.frame(fragment.box.style);
        for (const child of fragment.children ?? NO_CHILDREN) {
            if (child.kind === "box") {
                this.find(element, child, inner, own, undefined, found);
                continue;
            }
            const local: Transform = this.lineTransform(inner, child);
            for (const piece of child.pieces) {
                if (piece.kind === "box") {
                    this.find(element, piece, local, own, { line: child, transform: inner, decorators: [] }, found);
                }
            }
        }
    }

    elementForm(copy: ElementCopy): ImageResource | undefined {
        // CSS Images 4 §2.7: the element and its descendants over a transparent canvas, without the transforms of the element or its ancestors.
        const vector: VectorElement | undefined = copy.vector;
        if (vector !== undefined) {
            return this.setup.images.elementFormat(vector.element)?.elementForm?.(vector.element, vector.width, vector.height);
        }
        const saved: readonly [PdfPage | undefined, Rectangle, Homography | undefined, boolean, Matrix, Rectangle, BoxContent | undefined, Collected | undefined, Space | undefined] =
            [this.annotated, this.reach, this.lens, this.moved, this.base, this.page, this.drawing, this.collected, this.space];
        const form: PdfPage = this.document.startForm(copy.width, copy.height, false);
        delete this.annotated;
        delete this.lens;
        delete this.drawing;
        delete this.space;
        this.reach = { x: 0, y: 0, width: copy.width, height: copy.height };
        this.moved = true;
        this.page = this.reach;
        this.base = PathGeometry.IDENTITY;
        this.collected = { links: [], destinations: [] };
        try {
            for (const placement of copy.placements) {
                const layer: Layer = { fragment: placement.fragment, transform: placement.transform, frame: placement.frame, z: 0, context: true, clips: [] };
                if (placement.line !== undefined) {
                    layer.line = placement.line;
                }
                this.anchorVisibility([layer]);
                this.grouped(layer, form, (target: PdfPage): void => this.clipped(layer, target, (inner: PdfPage): void => this.stack(layer, inner, false)));
            }
        } finally {
            if (saved[0] !== undefined) {
                this.annotated = saved[0];
            }
            this.reach = saved[1];
            if (saved[2] !== undefined) {
                this.lens = saved[2];
            }
            this.moved = saved[3];
            this.base = saved[4];
            this.page = saved[5];
            this.restoreContent(saved[6], saved[7]);
            if (saved[8] !== undefined) {
                this.space = saved[8];
            }
        }
        return this.document.finishForm(form, [0, 0, copy.width, copy.height], PathGeometry.IDENTITY);
    }

    extent(fragment: BoxFragment, transform: Transform, drawing: BoxContent): Box | undefined {
        // What the boxes inside a formula paint, without the math element's own box, for the bounds of the formula's form.
        const saved: readonly [BoxContent | undefined, Collected | undefined] = [this.drawing, this.collected];
        this.drawing = drawing;
        try {
            return this.contentInk(fragment, transform, this.sizes.frame(fragment.box.style), undefined, this.decorated([], fragment.box.style));
        } finally {
            this.restoreContent(saved[0], saved[1]);
        }
    }

    private restoreContent(drawing: BoxContent | undefined, collected: Collected | undefined): void {
        if (drawing === undefined) {
            delete this.drawing;
        } else {
            this.drawing = drawing;
        }
        if (collected === undefined) {
            delete this.collected;
        } else {
            this.collected = collected;
        }
    }

    private form(layers: Array<Layer>, reserved: ImageResource, document: PdfDocument, area: Rectangle): void {
        const form: PdfPage = document.startForm(reserved.width, reserved.height, false, reserved);
        for (const layer of layers.sort(this.order)) {
            this.context(layer, form, false);
        }
        document.finishForm(form, [area.x, area.y, area.width, area.height], PathGeometry.IDENTITY);
    }

    private marginLayers(fragments: ReadonlyArray<BoxFragment>): Array<Layer> {
        return fragments.map((fragment: BoxFragment): Layer => {
            this.motion.mark(fragment, BoxSizes.IDENTITY, PHYSICAL, [this.page.x, this.page.y, this.page.width, this.page.height]);
            return this.layer(fragment, BoxSizes.IDENTITY, PHYSICAL, this.zIndex(fragment.box) ?? 0, true, [], undefined, undefined);
        });
    }

    private layer(fragment: BoxFragment, transform: Transform, frame: number, z: number, context: boolean, clips: ReadonlyArray<Clip>, view: Matrix4 | undefined, host: ElementBox | undefined): Layer {
        const matrix: Matrix4 | undefined = this.matrixOf(fragment, transform, view);
        const layer: Layer = matrix === undefined ? { fragment, transform, frame, z, context, clips } : { fragment, transform, frame, z, context, clips, matrix };
        if (host !== undefined) {
            layer.host = host;
        }
        return layer;
    }

    private matrixOf(fragment: BoxFragment, transform: Transform, view: Matrix4 | undefined): Matrix4 | undefined {
        return this.transforms.matrixOf(fragment, transform, view);
    }

    private eye(fragment: BoxFragment, transform: Transform): Matrix4 | undefined {
        return this.transforms.eye(fragment, transform);
    }

    private reference(fragment: BoxFragment, transform: Transform): Box {
        return this.transforms.reference(fragment, transform);
    }

    private clipReference(fragment: BoxFragment, transform: Transform): Box {
        // CSS Fragmentation 4 §5.4: the reference box of a sliced box is taken from the whole box, as the shapes of its clip-path are.
        const whole: WholeGeometry | undefined = this.wholeGeometry(fragment, transform);
        if (whole === undefined) {
            return this.reference(fragment, transform);
        }
        const area: Rectangle = whole.area;
        const keyword: string = this.keyword(fragment.box.style.values["transform-box"]);
        if (keyword !== "content-box" && keyword !== "fill-box") {
            return [area.x, area.y, area.width, area.height];
        }
        const top: number = whole.border[0] + whole.padding[0];
        const right: number = whole.border[1] + whole.padding[1];
        const bottom: number = whole.border[2] + whole.padding[2];
        const left: number = whole.border[3] + whole.padding[3];
        return [area.x + left, area.y + top, Math.max(0, area.width - left - right), Math.max(0, area.height - top - bottom)];
    }

    private order(first: Layer, second: Layer): number {
        return first.z - second.z;
    }

    private marks(pdf: PdfPage, canvas: PageCanvas): void {
        if (!canvas.cropMarks && !canvas.crossMarks) {
            return;
        }
        const trim: PageRectangle = this.points(canvas.trimBox);
        const bleed: PageRectangle = this.points(canvas.bleedBox);
        const outerTop: number = Math.min(trim.y, bleed.y);
        const outerRight: number = Math.max(trim.x + trim.width, bleed.x + bleed.width);
        const outerBottom: number = Math.max(trim.y + trim.height, bleed.y + bleed.height);
        const outerLeft: number = Math.min(trim.x, bleed.x);
        if (canvas.cropMarks) {
            const left: number = outerLeft - MARK_GAP - MARK_ARM;
            const right: number = outerRight + MARK_GAP;
            const top: number = outerTop - MARK_GAP - MARK_ARM;
            const bottom: number = outerBottom + MARK_GAP;
            const horizontal: ReadonlyArray<readonly [number, number]> = [[left, trim.y], [right, trim.y], [left, trim.y + trim.height], [right, trim.y + trim.height]];
            for (const [x, y] of horizontal) {
                this.document.printerMark(pdf, { x, y: y - MARK_STROKE / 2, width: MARK_ARM, height: MARK_STROKE }, "horizontal", "CutMark");
            }
            const vertical: ReadonlyArray<readonly [number, number]> = [[trim.x, top], [trim.x, bottom], [trim.x + trim.width, top], [trim.x + trim.width, bottom]];
            for (const [x, y] of vertical) {
                this.document.printerMark(pdf, { x: x - MARK_STROKE / 2, y, width: MARK_STROKE, height: MARK_ARM }, "vertical", "CutMark");
            }
        }
        if (canvas.crossMarks) {
            const across: number = trim.x + trim.width / 2 - MARK_ARM / 2;
            const down: number = trim.y + trim.height / 2 - MARK_ARM / 2;
            const targets: ReadonlyArray<readonly [number, number]> = [
                [across, outerTop - MARK_GAP - MARK_ARM], [across, outerBottom + MARK_GAP], [outerLeft - MARK_GAP - MARK_ARM, down], [outerRight + MARK_GAP, down]
            ];
            for (const [x, y] of targets) {
                this.document.printerMark(pdf, { x, y, width: MARK_ARM, height: MARK_ARM }, "cross", "RegistrationTarget");
            }
        }
    }

    private points(rectangle: Rectangle): PageRectangle {
        return {
            x: rectangle.x * POINTS_PER_PIXEL,
            y: rectangle.y * POINTS_PER_PIXEL,
            width: rectangle.width * POINTS_PER_PIXEL,
            height: rectangle.height * POINTS_PER_PIXEL
        };
    }

    private context(entry: Layer, pdf: PdfPage, root: boolean): void {
        const fading: InlineSlice | undefined = entry.fading;
        if (fading !== undefined && !this.fadingLines.has(fading.line)) {
            this.faded(fading.line, fading.transform, pdf, (target: PdfPage): void => this.context(entry, target, root));
            return;
        }
        // A box that has its own plane in a 3D rendering context is drawn with the planes, not with its parent's.
        const space: Space | undefined = this.space;
        if (space !== undefined && space.popped.has(entry.fragment)) {
            return;
        }
        // The clips of the boxes that hold a layer apply outside of its own transform. A layer without one applies them to its own box and
        // content, and the layers inside it take those that hold their containing blocks (CSS Overflow 3 §3), a fixed box often none.
        if (entry.matrix === undefined && !(this.preserves(entry) && (space === undefined || !space.extending.has(entry.fragment)))) {
            this.grouped(entry, pdf, (target: PdfPage): void => this.clipped(entry, target, (inner: PdfPage): void => this.stack(entry, inner, root, true)));
            return;
        }
        this.enter(entry.clips, pdf);
        if (this.preserves(entry) && (space === undefined || !space.extending.has(entry.fragment))) {
            this.establish(entry, pdf, root);
        } else {
            this.transformed(entry, entry.matrix as Matrix4, pdf, (target: PdfPage): void => this.clipped(entry, target, (inner: PdfPage): void => this.stack(entry, inner, root)));
        }
        this.leave(entry.clips, pdf);
    }

    private preserves(entry: Layer): boolean {
        // CSS Transforms 2 §7: transform-style preserve-3d is used as flat when a grouping property is present.
        const box: ElementBox = entry.fragment.box;
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        if (this.keyword(values["transform-style"]) !== "preserve-3d" || !this.displays.isTransformable(box.display, box.replaced) || this.grouping(box.style) !== undefined) {
            return false;
        }
        const clipping: boolean = ["overflow-x", "overflow-y"].some((property: string) => !["visible", "clip"].includes(this.keyword(values[property]) === "none" ? "visible" : this.keyword(values[property])));
        const clip: CssValue | undefined = values["clip"];
        const painted: boolean = (this.displays.containment(values, box.display, box.replaced) & DisplayTypes.PAINT_CONTAINMENT) !== 0;
        return !clipping && !painted && (clip === undefined || (clip.kind === "ident" && clip.lower === "auto"))
            && ["filter", "backdrop-filter", "clip-path", "mask-image", "mask-border-source"].every((property: string) => PagePainter.isNone(values[property]));
    }

    private establish(entry: Layer, pdf: PdfPage, root: boolean): void {
        // CSS Transforms 2 §4.1.2: the box and the boxes that take part in its 3D rendering context are planes of one space,
        // drawn from the farthest to the nearest and cut where they cross; the parts in one plane keep the painting order.
        const saved: Space | undefined = this.space;
        const space: Space = { popped: new Set<BoxFragment>(), extending: new Set<BoxFragment>([entry.fragment]) };
        this.space = space;
        try {
            const own: Matrix4 = entry.matrix ?? SvgGeometry.IDENTITY4;
            const planes: Array<Plane> = [{ entry, matrix: own }];
            this.gather(entry, own, planes, space);
            const facets: Array<readonly [number, ReadonlyArray<readonly [number, number, number]>]> = [];
            planes.forEach((plane: Plane, index: number) => {
                const box: Box | undefined = this.ink(plane.entry, space);
                const points: Array<readonly [number, number, number]> = box === undefined ? [] : this.geometry.facet(plane.matrix, box);
                if (points.length >= 3) {
                    facets.push([index, points]);
                }
            });
            for (const [index, points] of this.geometry.depthOrder(facets)) {
                const plane: Plane = planes[index];
                pdf.content.save();
                points.forEach((point: readonly [number, number, number], position: number) => {
                    if (position === 0) {
                        pdf.content.moveTo(point[0], point[1]);
                    } else {
                        pdf.content.lineTo(point[0], point[1]);
                    }
                });
                pdf.content.closePath();
                pdf.content.clip(false);
                this.footprint = this.facetBox(points);
                this.transformed(plane.entry, plane.matrix, pdf, (target: PdfPage): void =>
                    this.clipped(plane.entry, target, (inner: PdfPage): void => this.stack(plane.entry, inner, root && index === 0)));
                delete this.footprint;
                pdf.content.restore();
            }
        } finally {
            if (saved === undefined) {
                delete this.space;
            } else {
                this.space = saved;
            }
        }
    }

    private facetBox(points: ReadonlyArray<readonly [number, number, number]>): Box {
        const xs: Array<number> = points.map((point: readonly [number, number, number]) => point[0]);
        const ys: Array<number> = points.map((point: readonly [number, number, number]) => point[1]);
        return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    }

    private gather(entry: Layer, matrix: Matrix4, planes: Array<Plane>, space: Space): void {
        // CSS Transforms 2 §4.1.3: the children of a box that extends the context take part in it; one with a 3D transform gets a plane,
        // one without is drawn in its parent's plane, its own children taking part if it extends the context too.
        const layers: Array<Layer> = [];
        this.walk(entry);
        this.collect(entry.fragment, entry.transform, entry.frame, layers, true, [], undefined, undefined);
        for (const layer of layers) {
            if (layer.host !== entry.fragment.box || !this.displays.isTransformable(layer.fragment.box.display, layer.fragment.box.replaced)) {
                continue;
            }
            const own: Matrix4 = layer.matrix ?? SvgGeometry.IDENTITY4;
            const accumulated: Matrix4 = this.geometry.multiply4(matrix, own);
            const extends3d: boolean = this.preserves(layer);
            if (!this.geometry.planar(own)) {
                space.popped.add(layer.fragment);
                planes.push({ entry: layer, matrix: accumulated });
            }
            if (extends3d) {
                space.extending.add(layer.fragment);
                this.gather(layer, accumulated, planes, space);
            }
        }
    }

    private ink(entry: Layer, space: Space): Box | undefined {
        // What a plane shows: the boxes of the element and of its descendants that are not planes of their own.
        let box: Box | undefined;
        const walk: (fragment: BoxFragment, transform: Transform, frame: number) => void = (fragment: BoxFragment, transform: Transform, frame: number): void => {
            const area: readonly [number, number, number, number] = this.sizes.mapped(transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
            box = this.geometry.union(box, [area[0], area[1], area[2], area[3]]);
            box = this.geometry.union(box, this.outlineInk(fragment, transform));
            box = this.geometry.union(box, this.shadowInk(fragment, transform));
            box = this.geometry.union(box, this.borderImageInk(fragment, transform));
            box = this.geometry.union(box, this.borderShapeInk(fragment, transform));
            const inner: Transform = this.sizes.compose(transform, this.sizes.inside(fragment, frame));
            const own: number = this.sizes.frame(fragment.box.style);
            for (const child of this.contents(fragment)) {
                if (child.kind === "box") {
                    if (!space.popped.has(child)) {
                        walk(child, inner, own);
                    }
                    continue;
                }
                const line: Transform = this.lineTransform(inner, child);
                for (const piece of child.pieces) {
                    if (piece.kind === "box" && !space.popped.has(piece)) {
                        walk(piece, line, own);
                    }
                }
            }
        };
        walk(entry.fragment, entry.transform, entry.frame);
        return box;
    }

    private grouped(entry: Layer, pdf: PdfPage, draw: (target: PdfPage) => void): void {
        // Compositing 1 §3.1: the stacking context of a grouping box is painted into a group composited with the box's opacity and blend
        // mode as one object; the group is a form in the page's pixels and holds no tiling patterns, whose matrices a form would change.
        // Filter Effects 2 §3: what a backdrop filter reads is the image of the nearest ancestor that makes a Backdrop Root, which is the target
        // that this box is painted on.
        const saved: readonly [PdfPage, Matrix] | undefined = this.backdropRoot;
        this.backdropRoot = [pdf, this.base];
        try {
            const grouping: Grouping | undefined = this.grouping(entry.fragment.box.style);
            if (grouping === undefined) {
                draw(pdf);
                return;
            }
            const area: Box = [this.reach.x, this.reach.y, this.reach.width, this.reach.height];
            const group: PdfPage = this.document.startForm(area[2], area[3], false);
            const base: Matrix = this.base;
            this.base = PathGeometry.IDENTITY;
            try {
                draw(group);
            } finally {
                this.base = base;
            }
            pdf.content.save();
            pdf.content.graphicsState(pdf.useState(grouping.alpha, grouping.alpha, grouping.blend));
            pdf.content.paintXObject(pdf.useImage(this.document.finishForm(group, area, PathGeometry.IDENTITY)));
            pdf.content.restore();
        } finally {
            this.backdropRoot = saved;
        }
    }

    private effected(entry: Layer, pdf: PdfPage, paint: (target: PdfPage) => void): void {
        // Filter Effects 1 §5: "first any filter effect is applied, then any clipping, masking and opacity", so the filter is the innermost
        // group of a box. Filter Effects 2 §2.1: the filtered backdrop is drawn into the group under the box, so that the filter, the clip,
        // the mask and the opacity apply to both; a filter that renders nothing paints nothing.
        const values: Readonly<Record<string, CssValue>> = entry.fragment.box.style.values;
        const filter: CssValue | undefined = PagePainter.isNone(values["filter"]) ? undefined : values["filter"];
        const backdrop: CssValue | undefined = PagePainter.isNone(values["backdrop-filter"]) ? undefined : values["backdrop-filter"];
        if (filter === undefined && backdrop === undefined) {
            paint(pdf);
            return;
        }
        const root: readonly [PdfPage, Matrix] = this.backdropRoot ?? [pdf, this.base];
        const area: Box = [this.reach.x, this.reach.y, this.reach.width, this.reach.height];
        const group: PdfPage = this.document.startForm(area[2], area[3], false);
        if (backdrop !== undefined && this.plane !== entry) {
            this.backdropped(entry, group, root, backdrop);
        }
        const base: Matrix = this.base;
        this.base = PathGeometry.IDENTITY;
        try {
            paint(group);
        } finally {
            this.base = base;
        }
        let content: ImageResource = this.document.finishForm(group, area, PathGeometry.IDENTITY);
        if (filter !== undefined) {
            const result: ImageResource | null | undefined = this.filtered(entry, group, filter, root);
            if (result === undefined) {
                return;
            }
            content = result === null ? content : result;
        }
        pdf.content.paintXObject(pdf.useImage(content));
    }

    private backdropped(entry: Layer, target: PdfPage, source: readonly [PdfPage, Matrix], filter: CssValue, homography?: Homography): void {
        // Filter Effects 2 §2.1: the filter applies to the whole backdrop image, which is then clipped to the border box with its rounded
        // corners; a box on a projected plane covers the quadrilateral its corners project to.
        const fragment: BoxFragment = entry.fragment;
        const [rectangle, corners]: readonly [Rectangle, Corners] = this.shapeBox(fragment, entry.transform, "border-box");
        if (rectangle.width <= 0 || rectangle.height <= 0) {
            return;
        }
        let box: Box = [rectangle.x, rectangle.y, rectangle.width, rectangle.height];
        let quad: Array<readonly [number, number]> | undefined;
        if (homography !== undefined) {
            const points: Array<readonly [number, number] | undefined> = [[rectangle.x, rectangle.y], [rectangle.x + rectangle.width, rectangle.y],
                [rectangle.x + rectangle.width, rectangle.y + rectangle.height], [rectangle.x, rectangle.y + rectangle.height]]
                .map((point: Array<number>) => this.geometry.project(homography, point[0], point[1]));
            if (points.some((point: readonly [number, number] | undefined) => point === undefined)) {
                return;
            }
            quad = points as Array<readonly [number, number]>;
            const left: number = Math.min(...quad.map((point: readonly [number, number]) => point[0]));
            const top: number = Math.min(...quad.map((point: readonly [number, number]) => point[1]));
            box = [left, top, Math.max(...quad.map((point: readonly [number, number]) => point[0])) - left, Math.max(...quad.map((point: readonly [number, number]) => point[1])) - top];
        }
        // What lies outside the border box only matters through the growth of the filter, which its regions add, so the image that is read is
        // the box and not the page; a smaller image keeps the sampling density at its best.
        const result: ImageResource | null | undefined = this.setup.images.filter(filter, fragment.box.style, box, source, box, undefined, 1, box);
        if (result === undefined || result === null) {
            return;
        }
        target.content.save();
        if (quad === undefined) {
            this.borders.shape(rectangle, corners, target);
        } else {
            target.content.moveTo(quad[0][0], quad[0][1]);
            target.content.lineTo(quad[1][0], quad[1][1]);
            target.content.lineTo(quad[2][0], quad[2][1]);
            target.content.lineTo(quad[3][0], quad[3][1]);
            target.content.closePath();
        }
        target.content.clip(false);
        target.content.paintXObject(target.useImage(result));
        target.content.restore();
    }

    private filtered(entry: Layer, group: PdfPage, filter: CssValue, backdrop: readonly [PdfPage, Matrix]): ImageResource | null | undefined {
        // The object bounding box of a box is its border box, and what the filter can reach is what the box and its descendants paint.
        const fragment: BoxFragment = entry.fragment;
        const own: readonly [number, number, number, number] = this.sizes.mapped(entry.transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
        const box: Box = [own[0], own[1], own[2], own[3]];
        const ink: Box = this.geometry.union(this.ink(entry, { popped: new Set<BoxFragment>(), extending: new Set<BoxFragment>() }), box) ?? box;
        return this.setup.images.filter(filter, fragment.box.style, box, [group, PathGeometry.IDENTITY], ink, backdrop, 1, undefined);
    }

    private borderMasked(entry: Layer, pdf: PdfPage, draw: (target: PdfPage) => void): void {
        // CSS Masking 1 §8.8: the box and its descendants are one group, masked by the sliced image over the mask border image area.
        const fragment: BoxFragment = entry.fragment;
        const style: ComputedStyle = fragment.box.style;
        const image: BorderImage | undefined = this.borderImages.image(style, "mask-border");
        if (image === undefined) {
            draw(pdf);
            return;
        }
        const own: readonly [number, number, number, number] = this.sizes.mapped(entry.transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
        const rectangle: Rectangle = { x: own[0], y: own[1], width: own[2], height: own[3] };
        const whole: WholeGeometry | undefined = this.wholeGeometry(fragment, entry.transform);
        const shape: Rectangle = whole?.area ?? rectangle;
        const borders: PhysicalSides = whole?.border ?? this.edges(fragment)[0];
        if (!this.borderImages.drawable(image, shape, borders, style, "mask-border")) {
            draw(pdf);
            return;
        }
        const area: Box = [this.reach.x, this.reach.y, this.reach.width, this.reach.height];
        const group: PdfPage = this.document.startForm(area[2], area[3], false);
        const base: Matrix = this.base;
        this.base = PathGeometry.IDENTITY;
        try {
            draw(group);
        } finally {
            this.base = base;
        }
        const mask: PdfPage = this.document.startForm(area[2], area[3], false);
        if (whole !== undefined) {
            this.slab(rectangle, shape, this.borderImages.area(shape, borders, style, "mask-border"), mask);
        }
        this.borderImages.paint(image, shape, borders, style, mask, "mask-border");
        pdf.content.save();
        this.document.applyMask(pdf, mask, area, true);
        pdf.content.paintXObject(pdf.useImage(this.document.finishForm(group, area, PathGeometry.IDENTITY)));
        pdf.content.restore();
    }

    private imageMasked(entry: Layer, pdf: PdfPage, draw: (target: PdfPage) => void): void {
        // CSS Masking 1 §7.1 and §7.10.2: each mask-image is a layer, the first on top, and each layer but the lowest composites with those below
        // it; the box and its descendants are one group painted through the combined mask.
        const value: CssValue | undefined = entry.fragment.box.style.values["mask-image"];
        if (value === undefined || PagePainter.isNone(value)) {
            draw(pdf);
            return;
        }
        const references: ReadonlyArray<CssValue> = value.kind === "list" ? value.items : [value];
        const area: Box = [this.reach.x, this.reach.y, this.reach.width, this.reach.height];
        const layers: Array<readonly [PdfPage, boolean] | null> = references.map((reference: CssValue, index: number) => this.maskLayer(entry, reference, index, area));
        if (layers.length === 1 && layers[0] === null) {
            this.veiledMarks(entry.fragment, entry.transform, entry.frame, undefined, false);
            return;
        }
        const group: PdfPage = this.document.startForm(area[2], area[3], false);
        const base: Matrix = this.base;
        this.base = PathGeometry.IDENTITY;
        try {
            draw(group);
        } finally {
            this.base = base;
        }
        let mask: PdfPage;
        let luminosity: boolean;
        if (layers.length === 1) {
            [mask, luminosity] = layers[0] as readonly [PdfPage, boolean];
        } else {
            const values: Readonly<Record<string, CssValue>> = entry.fragment.box.style.values;
            let combined: ImageResource = this.maskCoverage(layers[layers.length - 1], area);
            for (let index: number = layers.length - 2; index >= 0; index--) {
                combined = this.maskComposite(this.maskCoverage(layers[index], area), combined, this.keyword(this.maskValue(values["mask-composite"], index)), area);
            }
            mask = this.document.startForm(area[2], area[3], false);
            mask.content.paintXObject(mask.useImage(combined));
            luminosity = true;
        }
        pdf.content.save();
        this.document.applyMask(pdf, mask, area, luminosity);
        pdf.content.paintXObject(pdf.useImage(this.document.finishForm(group, area, PathGeometry.IDENTITY)));
        pdf.content.restore();
    }

    private maskLayer(entry: Layer, reference: CssValue, index: number, area: Box): readonly [PdfPage, boolean] | null {
        // CSS Masking 1 §7.1 and §7.2: the image is positioned in the mask-origin box, repeated, and painted inside the mask-clip box, or all
        // over with no-clip; with match-source an image is an alpha mask, and luminance takes its luminance. A none, or a reference that names
        // no image, is a layer of transparent black.
        if (reference.kind === "ident" && reference.lower === "none") {
            return null;
        }
        const fragment: BoxFragment = entry.fragment;
        const style: ComputedStyle = fragment.box.style;
        const values: Readonly<Record<string, CssValue>> = style.values;
        if (reference.kind === "url" && reference.href.includes("#")) {
            // §7.2: mask-mode, when it is not match-source, replaces the mask-type of the mask element.
            const place: Box = this.clipReference(fragment, entry.transform);
            const found: readonly [ImageResource, boolean, boolean] | null | undefined = this.setup.images.mask(reference.href, place,
                [area[0] - place[0], area[1] - place[1], area[2], area[3]], this.boxesOf(fragment, entry.transform, place), this.scaleAt(place));
            if (found === null) {
                return null;
            }
            if (found !== undefined) {
                const mode: string = this.keyword(this.maskValue(values["mask-mode"], index));
                const element: PdfPage = this.document.startForm(area[2], area[3], false);
                element.content.save();
                element.content.transform(1, 0, 0, 1, place[0], place[1]);
                element.content.paintXObject(element.useImage(found[0]));
                element.content.restore();
                const luminous: boolean = mode === "alpha" ? false : (mode === "luminance" ? true : found[1]);
                return luminous ? [this.luminous(element, area, found[2]), true] : [element, false];
            }
        }
        const [origin]: readonly [Rectangle, Corners] = this.shapeBox(fragment, entry.transform, this.keyword(this.maskValue(values["mask-origin"], index)));
        const clipName: string = this.keyword(this.maskValue(values["mask-clip"], index));
        const clip: readonly [Rectangle, Corners] | undefined = clipName === "no-clip" ? undefined : this.shapeBox(fragment, entry.transform, clipName);
        if (clip !== undefined && (clip[0].width <= 0 || clip[0].height <= 0)) {
            return null;
        }
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        form.content.save();
        if (clip !== undefined) {
            this.borders.shape(clip[0], clip[1], form);
            form.content.clip(false);
        }
        this.images.tile(reference, this.images.maskTile(this.maskValue(values["mask-position"], index), this.maskValue(values["mask-size"], index),
            this.maskValue(values["mask-repeat"], index)), origin, clip === undefined ? { x: area[0], y: area[1], width: area[2], height: area[3] } : clip[0],
            PathGeometry.IDENTITY, style, form);
        form.content.restore();
        return this.keyword(this.maskValue(values["mask-mode"], index)) === "luminance" ? [this.luminous(form, area, false), true] : [form, false];
    }

    private luminous(form: PdfPage, area: Box, linear: boolean): PdfPage {
        // CSS Masking 1 §7.10.1: the mask value is the luminance with the coefficients of luminanceToAlpha, not those of a PDF luminosity mask; the
        // form is replaced by one that holds that value as its gray.
        const gray: ImageResource = this.luminance.convert(this.document.finishForm(form, area, PathGeometry.IDENTITY), area, this.scaleAt(area), linear);
        const holder: PdfPage = this.document.startForm(area[2], area[3], false);
        holder.content.paintXObject(holder.useImage(gray));
        return holder;
    }

    private maskValue(value: CssValue | undefined, index: number): CssValue | undefined {
        // CSS Masking 1 §7.10.2: a list shorter than the number of layers repeats, and the excess values of a longer one are not used.
        return value === undefined || value.kind !== "list" || value.separator !== "comma" ? value : value.items[index % value.items.length];
    }

    private maskCoverage(layer: readonly [PdfPage, boolean] | null, area: Box): ImageResource {
        // A layer as a form in DeviceGray whose gray is the mask value, so that blend modes can composite the layers.
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        this.grayArea(form, area, 0);
        if (layer !== null) {
            const resource: ImageResource = this.document.finishForm(layer[0], area, PathGeometry.IDENTITY);
            form.content.graphicsState(form.useMask(resource.object, layer[1]));
            this.grayArea(form, area, 1);
        }
        return this.document.finishForm(form, area, PathGeometry.IDENTITY, PdfColorSpaces.GRAY);
    }

    private grayArea(form: PdfPage, area: Box, gray: number): void {
        form.content.fillSpace(form.useColorSpace(PdfColorSpaces.GRAY));
        form.content.fillColor([gray]);
        form.content.rectangle(area[0], area[1], area[2], area[3]);
        form.content.fill(false);
    }

    private maskComposite(source: ImageResource, destination: ImageResource, operator: string, area: Box): ImageResource {
        // CSS Masking 1 §7.8 gives Porter-Duff operators on mask values, which are alpha: add is Screen (s + d - sd), intersect Multiply (sd),
        // exclude Exclusion (s + d - 2sd), and subtract Multiply by the inverse of the destination (s(1 - d)).
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        if (operator === "subtract") {
            const inverse: PdfPage = this.document.startForm(area[2], area[3], false);
            this.grayArea(inverse, area, 1);
            inverse.content.graphicsState(inverse.useState(1, 1, "Difference"));
            inverse.content.paintXObject(inverse.useImage(destination));
            form.content.paintXObject(form.useImage(source));
            form.content.graphicsState(form.useState(1, 1, "Multiply"));
            form.content.paintXObject(form.useImage(this.document.finishForm(inverse, area, PathGeometry.IDENTITY, PdfColorSpaces.GRAY)));
        } else {
            form.content.paintXObject(form.useImage(destination));
            form.content.graphicsState(form.useState(1, 1, MASK_OPERATORS[operator] ?? "Screen"));
            form.content.paintXObject(form.useImage(source));
        }
        return this.document.finishForm(form, area, PathGeometry.IDENTITY, PdfColorSpaces.GRAY);
    }

    private clipped(entry: Layer, pdf: PdfPage, paint: (target: PdfPage) => void): void {
        const draw: (target: PdfPage) => void = (target: PdfPage): void => this.rectClipped(entry, target, (within: PdfPage): void =>
            this.imageMasked(entry, within, (inner: PdfPage): void => this.borderMasked(entry, inner, (effect: PdfPage): void => this.effected(entry, effect, paint))));
        // CSS Masking 1 §5.1: the clipping region restricts all that the box and its descendants paint, in the box's own space and before the
        // opacity of its group; a clipPath is a soft mask, put on a group of its own so that the masks inside cannot replace it.
        const fragment: BoxFragment = entry.fragment;
        const value: CssValue | undefined = fragment.box.style.values["clip-path"];
        if (value === undefined || PagePainter.isNone(value)) {
            draw(pdf);
            return;
        }
        const url: CssValue | undefined = (value.kind === "list" ? value.items : [value]).find((item: CssValue) => item.kind === "url");
        if (url === undefined || url.kind !== "url") {
            const shape: readonly [SvgPath, boolean] | null = this.clipShape(fragment, entry.transform, value);
            // §6.1: "An empty clipping path will completely clip away the element", which a PDF clip cannot do, as a path of no area still holds
            // pixels (ISO 32000-2 §10.7.4); the box's own transform is in force, so its destinations are placed without it.
            const bounds: Box | undefined = shape === null ? undefined : this.geometry.bounds(shape[0], PathGeometry.IDENTITY);
            if (shape === null || bounds === undefined || bounds[2] <= 0 || bounds[3] <= 0 || !this.inRegion(bounds, [[shape]], true)) {
                this.veiledMarks(fragment, entry.transform, entry.frame, undefined, false);
                return;
            }
            pdf.content.save();
            this.geometry.emit(shape[0], undefined, pdf.content);
            pdf.content.clip(shape[1]);
            draw(pdf);
            pdf.content.restore();
            return;
        }
        const place: Box = this.clipReference(fragment, entry.transform);
        const area: Box = [this.reach.x, this.reach.y, this.reach.width, this.reach.height];
        const mask: ImageResource | null | undefined = this.setup.images.clip(url.href, pdf, place, [area[0] - place[0], area[1] - place[1], area[2], area[3]],
            this.boxesOf(fragment, entry.transform, place), this.keyword(fragment.box.style.values["direction"]) === "rtl", this.scaleAt(place));
        if (mask === undefined) {
            draw(pdf);
            return;
        }
        if (mask === null) {
            this.veiledMarks(fragment, entry.transform, entry.frame, undefined, false);
            return;
        }
        const group: PdfPage = this.document.startForm(area[2], area[3], false);
        const base: Matrix = this.base;
        this.base = PathGeometry.IDENTITY;
        try {
            draw(group);
        } finally {
            this.base = base;
        }
        pdf.content.save();
        pdf.content.transform(1, 0, 0, 1, place[0], place[1]);
        pdf.content.graphicsState(pdf.useMask(mask.object, true));
        pdf.content.transform(1, 0, 0, 1, -place[0], -place[1]);
        pdf.content.paintXObject(pdf.useImage(this.document.finishForm(group, area, PathGeometry.IDENTITY)));
        pdf.content.restore();
    }

    private clipShape(fragment: BoxFragment, transform: Transform, value: CssValue): readonly [SvgPath, boolean] | null {
        // CSS Masking 1 §5.1: a basic shape in its reference box, border-box when none is given, or the box alone with its corners (CSS Shapes 1
        // §5); for a box of the CSS box model fill-box is the content box, and stroke-box and view-box are the border box.
        const items: ReadonlyArray<CssValue> = value.kind === "list" ? value.items : [value];
        const shape: CssValue | undefined = items.find((item: CssValue) => item.kind === "function");
        const named: CssValue | undefined = items.find((item: CssValue) => item.kind === "ident");
        const [rectangle, corners]: readonly [Rectangle, Corners] = this.shapeBox(fragment, transform, named === undefined ? "border-box" : this.keyword(named));
        if (shape === undefined) {
            return [CornerContour.curved(corners) ? CornerContour.path(rectangle, corners) : this.roundedPath(rectangle, corners.radii), false];
        }
        return this.geometry.basicShape(shape, [rectangle.x, rectangle.y, rectangle.width, rectangle.height], this.keyword(fragment.box.style.values["direction"]) === "rtl") ?? null;
    }

    private shapeBox(fragment: BoxFragment, transform: Transform, name: string): readonly [Rectangle, Corners] {
        // CSS Shapes 1 §5: a padding box has the inner curves of the border, a content box radii less its borders and padding, and a margin box
        // radii grown with its margins; CSS Fragmentation 4 §5.4: the reference box of a sliced box is that of the whole box.
        const whole: WholeGeometry | undefined = this.wholeGeometry(fragment, transform);
        const area: readonly [number, number, number, number] = this.sizes.mapped(transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
        const border: Rectangle = whole?.area ?? { x: area[0], y: area[1], width: area[2], height: area[3] };
        const corners: Corners = this.corners(fragment.box.style, border, fragment.box);
        const [borders, padding]: readonly [PhysicalSides, PhysicalSides] = whole === undefined ? this.edges(fragment) : [whole.border, whole.padding];
        switch (name) {
            case "padding-box":
                return this.borders.inner(border, borders, corners);
            case "half-border-box":
                return this.borders.inner(border, [borders[0] / 2, borders[1] / 2, borders[2] / 2, borders[3] / 2], corners);
            case "content-box":
            case "fill-box":
                return this.borders.inner(border, [borders[0] + padding[0], borders[1] + padding[1], borders[2] + padding[2], borders[3] + padding[3]], corners);
            case "margin-box": {
                const margins: PhysicalSides = whole?.margin ?? this.usedMargins(fragment);
                return this.spread(border, [-margins[0], -margins[1], -margins[2], -margins[3]], corners);
            }
            default:
                return [border, corners];
        }
    }

    private borderShape(fragment: BoxFragment, transform: Transform): BorderShape | undefined {
        const style: ComputedStyle = fragment.box.style;
        if (!BorderShapePainter.shaped(style)) {
            return undefined;
        }
        const relevant: number = RELEVANT_SIDES.find((side: number) => this.sizes.borderStyle(style, side) !== "none") ?? 0;
        return this.borderShapes.resolve(style, (name: string): Rectangle => this.shapeBox(fragment, transform, name)[0], this.sizes.border(style, relevant),
            style.values["border-" + SIDE_NAMES[relevant] + "-color"], this.keyword(style.values["direction"]) === "rtl");
    }

    private spread(border: Rectangle, insets: PhysicalSides, corners: Corners): readonly [Rectangle, Corners] {
        const [rectangle, radii]: readonly [Rectangle, CornerRadii] = this.adjusted(border, insets, corners.radii);
        if (!CornerContour.curved(corners)) {
            return [rectangle, { radii, shapes: corners.shapes }];
        }
        // CSS Borders 4 §3.9.4: a shaped contour is built from the border box and the insets of the edge wanted from it.
        return [rectangle, { radii: corners.radii, shapes: corners.shapes, outer: corners.outer ?? { rectangle: border, radii: corners.radii } }];
    }

    private adjusted(border: Rectangle, insets: PhysicalSides, radii: CornerRadii): readonly [Rectangle, CornerRadii] {
        // CSS Borders 4 §3, the outset-adjusted border radius: a corner that covers little of its box keeps its shape under a larger outset,
        // and one moved in has the radii less the distance, never below zero.
        const grown: (radius: number, distance: number, coverage: number) => number = (radius: number, distance: number, coverage: number): number =>
            distance <= 0 || radius > distance || coverage > 1 ? Math.max(radius + distance, 0) : radius + distance * (1 - (1 - radius / distance) ** 3 * (1 - coverage ** 3));
        const rectangle: Rectangle = { x: border.x + insets[3], y: border.y + insets[0], width: Math.max(0, border.width - insets[1] - insets[3]),
            height: Math.max(0, border.height - insets[0] - insets[2]) };
        const distances: ReadonlyArray<number> = [-insets[3], -insets[0], -insets[1], -insets[0], -insets[1], -insets[2], -insets[3], -insets[2]];
        const adjusted: Array<number> = radii.map((radius: number, index: number): number => {
            const corner: number = index - index % 2;
            const coverage: number = border.width > 0 && border.height > 0 ? 2 * Math.min(radii[corner] / border.width, radii[corner + 1] / border.height) : 0;
            return grown(radius, distances[index], coverage);
        });
        return [rectangle, [adjusted[0], adjusted[1], adjusted[2], adjusted[3], adjusted[4], adjusted[5], adjusted[6], adjusted[7]]];
    }

    private roundedPath(rectangle: Rectangle, radii: CornerRadii): SvgPath {
        // CSS Backgrounds 3 §4.4: each corner a quarter ellipse of its two radii, and square where either is zero.
        const right: number = rectangle.x + rectangle.width;
        const bottom: number = rectangle.y + rectangle.height;
        const corner: (rx: number, ry: number, x: number, y: number) => string = (rx: number, ry: number, x: number, y: number): string =>
            rx > 0 && ry > 0 ? "A" + rx + " " + ry + " 0 0 1 " + x + " " + y : "L" + x + " " + y;
        return this.geometry.parse("M" + (rectangle.x + radii[0]) + " " + rectangle.y + "H" + (right - radii[2]) + corner(radii[2], radii[3], right, rectangle.y + radii[3])
            + "V" + (bottom - radii[5]) + corner(radii[4], radii[5], right - radii[4], bottom) + "H" + (rectangle.x + radii[6])
            + corner(radii[6], radii[7], rectangle.x, bottom - radii[7]) + "V" + (rectangle.y + radii[1]) + corner(radii[0], radii[1], rectangle.x + radii[0], rectangle.y) + "Z");
    }

    private boxesOf(fragment: BoxFragment, transform: Transform, place: Box): (kind: string) => Box | undefined {
        // The object bounding box of a box of the CSS box model is its content box, which fill-box names, and stroke-box is its border box,
        // both in the user space whose origin is at the top left of the reference box.
        return (kind: string): Box | undefined => {
            const [rectangle]: readonly [Rectangle, Corners] = this.shapeBox(fragment, transform, kind === "fill" ? "content-box" : "border-box");
            return [rectangle.x - place[0], rectangle.y - place[1], rectangle.width, rectangle.height];
        };
    }

    private scaleAt(place: Box): number {
        // How many pixels of the page a pixel of the box covers, for the precision of the curves of a clipPath.
        const tangent: Matrix | undefined = this.lens === undefined ? undefined : this.geometry.tangent(this.lens, place[0] + place[2] / 2, place[1] + place[3] / 2);
        return tangent === undefined ? 1 : Math.sqrt(Math.abs(tangent[0] * tangent[3] - tangent[1] * tangent[2]));
    }

    private clipRegion(fragment: BoxFragment, transform: Transform): Array<Array<readonly [SvgPath, boolean]>> | null | undefined {
        // The clipping region of a clip-path in the box's own space, a union of parts that are each the intersection of outlines: none when
        // nothing clips, and null when all is clipped away.
        const value: CssValue | undefined = fragment.box.style.values["clip-path"];
        if (value === undefined || PagePainter.isNone(value)) {
            return undefined;
        }
        const url: CssValue | undefined = (value.kind === "list" ? value.items : [value]).find((item: CssValue) => item.kind === "url");
        if (url === undefined || url.kind !== "url") {
            const shape: readonly [SvgPath, boolean] | null = this.clipShape(fragment, transform, value);
            return shape === null ? null : [[shape]];
        }
        const place: Box = this.clipReference(fragment, transform);
        const parts: Array<Array<readonly [SvgPath, boolean]>> | null | undefined = this.setup.images.clipOutlines(url.href, place, this.boxesOf(fragment, transform, place),
            this.keyword(fragment.box.style.values["direction"]) === "rtl");
        return parts === null || parts === undefined ? parts : parts.map((part: Array<readonly [SvgPath, boolean]>) => part.map((outline: readonly [SvgPath, boolean]):
            readonly [SvgPath, boolean] => [this.geometry.transformPath(outline[0], [1, 0, 0, 1, place[0], place[1]]), outline[1]]));
    }

    private wholeGeometry(fragment: BoxFragment, transform: Transform, whole: WholeBox | undefined = fragment.whole): WholeGeometry | undefined {
        // The composite box of a sliced fragment, on the page: its border box, its edges on the box's own sides, and the area that sizes an image
        // derived from the extent across the joined axis, which "is calculated using the widest fragment's width".
        if (whole === undefined) {
            return undefined;
        }
        const [inline, block, inlineSize, blockSize]: ObjectArea = whole.area;
        const area: readonly [number, number, number, number] = this.sizes.mapped(transform, inline, block, inlineSize, blockSize);
        const sizing: readonly [number, number, number, number] = this.sizes.mapped(transform, inline, block, whole.joinedInline ? inlineSize : whole.cross,
            whole.joinedInline ? whole.cross : blockSize);
        const own: number = this.sizes.frame(fragment.box.style);
        const physical: (sides: Sides) => PhysicalSides = (sides: Sides): PhysicalSides => {
            const result: [number, number, number, number] = [0, 0, 0, 0];
            for (let side: number = 0; side < 4; side++) {
                result[this.sizes.physicalSide(own, side)] = sides[side];
            }
            return result;
        };
        return {
            area: { x: area[0], y: area[1], width: area[2], height: area[3] }, margin: physical(whole.margin), border: physical(whole.border), padding: physical(whole.padding),
            sizing: { x: sizing[0], y: sizing[1], width: sizing[2], height: sizing[3] }
        };
    }

    private usedMargins(fragment: BoxFragment): PhysicalSides {
        // The used margins of a fragment are on the sides of its own writing mode, as its borders are.
        const own: number = this.sizes.frame(fragment.box.style);
        const margins: [number, number, number, number] = [0, 0, 0, 0];
        for (let side: number = 0; side < 4; side++) {
            margins[this.sizes.physicalSide(own, side)] = fragment.margin === undefined ? 0 : fragment.margin[side];
        }
        return margins;
    }

    private transformed(entry: Layer, matrix: Matrix4, pdf: PdfPage, draw: (target: PdfPage) => void): void {
        // CSS Transforms 1 §10: "If a transform function causes the current transformation matrix of an object to be
        // non-invertible, the object and its content do not get displayed."
        const limit: Box | undefined = this.footprint;
        delete this.footprint;
        const flat: Matrix | null | undefined = this.geometry.flatten(matrix);
        const homography: Homography = this.geometry.homography(matrix);
        const inverse: Homography | undefined = this.geometry.invertHomography(homography);
        if (flat === null || inverse === undefined || (flat !== undefined && this.geometry.invert(flat) === undefined)) {
            return;
        }
        // CSS Transforms 2 §10: with backface-visibility hidden the box is not drawn when its back faces the viewer.
        if (this.keyword(entry.fragment.box.style.values["backface-visibility"]) === "hidden" && matrix[10] < 0) {
            return;
        }
        // What the page shows of the local plane is what the inverse of the transform takes the visible area to.
        let inside: Box | undefined;
        const visible: SvgPath = this.geometry.rectangle(this.reach.x, this.reach.y, this.reach.width, this.reach.height, 0, 0);
        for (const polygon of this.geometry.projected(visible, inverse, 1)) {
            for (const point of polygon) {
                inside = this.geometry.union(inside, [point[0], point[1], 0, 0]);
            }
        }
        if (inside === undefined) {
            return;
        }
        const saved: readonly [Homography | undefined, Rectangle, Matrix, boolean] = [this.lens, this.reach, this.base, this.moved];
        const outer: Rectangle = this.reach;
        this.lens = this.geometry.composeHomography(this.lens ?? PathGeometry.IDENTITY3, homography);
        this.reach = { x: inside[0], y: inside[1], width: inside[2], height: inside[3] };
        this.moved = true;
        try {
            if (flat !== undefined) {
                pdf.content.save();
                pdf.content.transform(flat[0], flat[1], flat[2], flat[3], flat[4], flat[5]);
                this.base = this.geometry.concat(saved[2], flat);
                this.grouped(entry, pdf, draw);
                pdf.content.restore();
            } else {
                this.projected(entry, homography, inverse, outer, limit, pdf, draw);
            }
        } finally {
            if (saved[0] === undefined) {
                delete this.lens;
            } else {
                this.lens = saved[0];
            }
            this.reach = saved[1];
            this.base = saved[2];
            this.moved = saved[3];
        }
    }

    private limited(limit: Box | undefined, draw: () => void): void {
        if (limit !== undefined) {
            this.footprint = limit;
        }
        try {
            draw();
        } finally {
            delete this.footprint;
        }
    }

    private projected(entry: Layer, homography: Homography, inverse: Homography, outer: Rectangle, limit: Box | undefined, pdf: PdfPage, draw: (target: PdfPage) => void): void {
        // A projection is not an affine map, which a PDF can apply to a form. The page's area is cut into cells in which the
        // map is affine to within a fraction of a pixel, and each cell shows the form of the layer through its own map.
        const area: Box = [this.reach.x, this.reach.y, this.reach.width, this.reach.height];
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        const outerBase: Matrix = this.base;
        this.base = PathGeometry.IDENTITY;
        const plane: Layer | undefined = this.plane;
        this.plane = entry;
        try {
            draw(form);
        } finally {
            this.plane = plane;
            this.base = outerBase;
        }
        const content: ImageResource = this.document.finishForm(form, area, PathGeometry.IDENTITY);
        const grouping: Grouping | undefined = this.grouping(entry.fragment.box.style);
        const backdrop: CssValue | undefined = entry.fragment.box.style.values["backdrop-filter"];
        if (backdrop !== undefined && !PagePainter.isNone(backdrop)) {
            this.backdropped(entry, pdf, [pdf, outerBase], backdrop, homography);
        }
        const cell: Box = [outer.x, outer.y, outer.width, outer.height];
        if (grouping === undefined) {
            this.limited(limit, () => this.tiles(pdf, content, homography, inverse, cell));
            return;
        }
        const group: PdfPage = this.document.startForm(cell[2], cell[3], false);
        this.limited(limit, () => this.tiles(group, content, homography, inverse, cell));
        pdf.content.save();
        pdf.content.graphicsState(pdf.useState(grouping.alpha, grouping.alpha, grouping.blend));
        pdf.content.paintXObject(pdf.useImage(this.document.finishForm(group, cell, PathGeometry.IDENTITY)));
        pdf.content.restore();
    }

    private tiles(page: PdfPage, content: ImageResource, homography: Homography, inverse: Homography, cell: Box): void {
        // The affine map of a cell is the tangent of the inverse projection at its center; it holds when corners and side middles, taken back
        // by it and projected again, land within CELL_ERROR; a cell under CELL_FLOOR shows no difference, and w not positive shows nothing.
        const [x, y, width, height]: Box = cell;
        const samples: ReadonlyArray<readonly [number, number]> = [
            [x, y], [x + width, y], [x, y + height], [x + width, y + height], [x + width / 2, y], [x + width / 2, y + height], [x, y + height / 2], [x + width, y + height / 2],
            [x + width / 2, y + height / 2]
        ];
        // A cell outside of the footprint of the plane has nothing of it, nor has one that lies wholly behind the viewer.
        const footprint: Box | undefined = this.footprint;
        if ((footprint !== undefined && (x > footprint[0] + footprint[2] || x + width < footprint[0] || y > footprint[1] + footprint[3] || y + height < footprint[1]))
            || samples.every((sample: readonly [number, number]) => this.geometry.project(inverse, sample[0], sample[1]) === undefined)) {
            return;
        }
        const approximation: Matrix | undefined = this.geometry.tangent(inverse, x + width / 2, y + height / 2);
        let error: number = approximation === undefined ? Number.POSITIVE_INFINITY : 0;
        for (const sample of samples) {
            const source: readonly [number, number] | undefined = approximation === undefined ? undefined : this.geometry.point(approximation, sample[0], sample[1]);
            const back: readonly [number, number] | undefined = source === undefined || this.geometry.project(inverse, sample[0], sample[1]) === undefined ? undefined
                : this.geometry.project(homography, source[0], source[1]);
            error = back === undefined ? Number.POSITIVE_INFINITY : Math.max(error, Math.hypot(back[0] - sample[0], back[1] - sample[1]));
        }
        if (error > CELL_ERROR && (width >= 2 * CELL_FLOOR || height >= 2 * CELL_FLOOR)) {
            const across: boolean = width >= height;
            const first: Box = across ? [x, y, width / 2, height] : [x, y, width, height / 2];
            const second: Box = across ? [x + width / 2, y, width / 2, height] : [x, y + height / 2, width, height / 2];
            this.tiles(page, content, homography, inverse, first);
            this.tiles(page, content, homography, inverse, second);
            return;
        }
        const forward: Matrix | undefined = approximation === undefined || error === Number.POSITIVE_INFINITY ? undefined : this.geometry.invert(approximation);
        if (forward === undefined) {
            return;
        }
        page.content.save();
        page.content.rectangle(x - CELL_OVERLAP, y - CELL_OVERLAP, width + 2 * CELL_OVERLAP, height + 2 * CELL_OVERLAP);
        page.content.clip(false);
        page.content.transform(forward[0], forward[1], forward[2], forward[3], forward[4], forward[5]);
        page.content.paintXObject(page.useImage(content));
        page.content.restore();
    }

    private stack(entry: Layer, pdf: PdfPage, root: boolean, inside: boolean = false, own: boolean = true): void {
        // CSS 2 Appendix E.2 gives the order; a formula's math element has its own box painted by the replaced box that shows the formula.
        if (this.veiled(entry.fragment)) {
            this.veiledMarks(entry.fragment, entry.transform, entry.frame, undefined, false);
            return;
        }
        const layers: Array<Layer> = [];
        const clips: ReadonlyArray<Clip> = inside ? entry.clips : [];
        this.walk(entry);
        this.collect(entry.fragment, entry.transform, entry.frame, layers, true, inside ? entry.held ?? [] : [], undefined, undefined);
        const outlined: number = this.outlined;
        if (own) {
            this.enter(clips, pdf);
            this.box(entry.fragment, entry.transform, entry.frame, pdf, root);
            this.leave(clips, pdf);
        }
        const order: (first: Layer, second: Layer) => number = (first: Layer, second: Layer): number => first.z - second.z;
        for (const layer of layers.filter((candidate: Layer) => candidate.context && candidate.z < 0).sort(order)) {
            this.context(layer, pdf, false);
        }
        this.enter(clips, pdf);
        this.content(entry, pdf, own);
        this.leave(clips, pdf);
        for (const layer of layers.filter((candidate: Layer) => !candidate.context || candidate.z === 0)) {
            if (layer.context) {
                this.context(layer, pdf, false);
            } else {
                this.atomically(layer, pdf);
                this.layerOutlines(layer, pdf);
            }
        }
        for (const layer of layers.filter((candidate: Layer) => candidate.context && candidate.z > 0).sort(order)) {
            this.context(layer, pdf, false);
        }
        // CSS UI 4 §3.1: "the outline is always on top", so those of the context's own boxes come after all it paints.
        if (this.outlined !== outlined) {
            this.enter(clips, pdf);
            this.outlines(entry.fragment, entry.transform, entry.frame, pdf, own);
            this.sliceOutlines(entry, pdf);
            this.leave(clips, pdf);
        }
    }

    private layerOutlines(entry: Layer, pdf: PdfPage): void {
        if (this.veiled(entry.fragment)) {
            return;
        }
        const fading: InlineSlice | undefined = entry.fading;
        if (fading !== undefined && !this.fadingLines.has(fading.line)) {
            this.faded(fading.line, fading.transform, pdf, (target: PdfPage): void => this.layerOutlines(entry, target));
            return;
        }
        this.enter(entry.clips, pdf);
        this.rectClipped(entry, pdf, (target: PdfPage): void => {
            this.outlines(entry.fragment, entry.transform, entry.frame, target, true);
            this.sliceOutlines(entry, target);
        });
        this.leave(entry.clips, pdf);
    }

    private sliceOutlines(entry: Layer, pdf: PdfPage): void {
        const slice: InlineSlice | undefined = entry.line;
        if (slice === undefined) {
            return;
        }
        const owners: Map<TextPiece | BoxFragment, BoxFragment> = this.owners(slice.line);
        const local: Transform = this.lineTransform(slice.transform, slice.line);
        const sliced: (into: PdfPage) => void = (into: PdfPage): void => {
            for (const piece of slice.line.pieces) {
                if (piece.kind === "box" && owners.get(piece) === entry.fragment && !this.isLayered(piece.box)) {
                    this.outlines(piece, local, entry.frame, into, true);
                }
            }
        };
        if (slice.line.fade === undefined) {
            sliced(pdf);
        } else {
            this.faded(slice.line, slice.transform, pdf, sliced);
        }
    }

    private outlines(fragment: BoxFragment, transform: Transform, frame: number, pdf: PdfPage, own: boolean): void {
        // The boxes that have layers of their own are left to them, and a box's clip holds its contents and not its outline.
        if (this.veiled(fragment)) {
            return;
        }
        if (own) {
            this.outline(fragment, transform, pdf);
        }
        if (fragment.box.replaced) {
            return;
        }
        const clipped: boolean = this.clip(fragment, transform, pdf);
        const inner: Transform = this.sizes.compose(transform, this.sizes.inside(fragment, frame));
        const within: number = this.sizes.frame(fragment.box.style);
        for (const child of this.contents(fragment)) {
            if (child.kind === "box") {
                if (!this.isLayered(child.box)) {
                    this.outlines(child, inner, within, pdf, true);
                }
                continue;
            }
            const owners: Map<TextPiece | BoxFragment, BoxFragment> = this.owners(child);
            const local: Transform = this.lineTransform(inner, child);
            const lineOutlines: (into: PdfPage) => void = (into: PdfPage): void => {
                for (const piece of child.pieces) {
                    if (piece.kind === "box" && !owners.has(piece) && !this.isLayered(piece.box)) {
                        this.outlines(piece, local, within, into, true);
                    }
                }
            };
            if (child.fade === undefined) {
                lineOutlines(pdf);
            } else {
                this.faded(child, inner, pdf, lineOutlines);
            }
        }
        if (clipped) {
            pdf.content.restore();
        }
    }

    private outline(fragment: BoxFragment, transform: Transform, pdf: PdfPage): void {
        const shape: readonly [Rectangle, Corners, number] | undefined = this.outlineShape(fragment, transform);
        if (shape !== undefined) {
            this.drawOutline(shape, fragment.box.style, pdf);
        }
    }

    private drawOutline(shape: readonly [Rectangle, Corners, number], style: ComputedStyle, pdf: PdfPage): void {
        const line: string = this.keyword(style.values["outline-style"]);
        let color: CssValue | undefined = style.values["outline-color"];
        // CSS UI 4 §3.4: auto is the accent color with the style auto, and currentcolor otherwise.
        if (color === undefined || (color.kind === "ident" && color.lower === "auto")) {
            color = line === "auto" ? this.setup.colors.accent() : style.values["color"];
        }
        const [rectangle, corners, width]: readonly [Rectangle, Corners, number] = shape;
        const drawn: string = line === "auto" ? "solid" : line;
        this.borders.paint(rectangle, [width, width, width, width], [drawn, drawn, drawn, drawn], [color, color, color, color], style, pdf, corners);
    }

    private outlineShape(fragment: BoxFragment, transform: Transform): readonly [Rectangle, Corners, number] | undefined {
        const box: ElementBox = fragment.box;
        if (box.placement === "running" || box.placement === "footnote" || box.placement === "page-float" || fragment.unrendered === true
            || (fragment.resumed === true && fragment.inlineSize === 0 && fragment.blockSize === 0)) {
            return undefined;
        }
        const area: readonly [number, number, number, number] = this.sizes.mapped(transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
        return this.outlineAround({ x: area[0], y: area[1], width: area[2], height: area[3] }, box.style, box);
    }

    private outlineAround(border: Rectangle, style: ComputedStyle, box?: ElementBox): readonly [Rectangle, Corners, number] | undefined {
        const values: Readonly<Record<string, CssValue>> = style.values;
        const line: string = this.keyword(values["outline-style"]);
        if (line === "none" || line === "" || HIDDEN.has(this.keyword(values["visibility"]))) {
            return undefined;
        }
        // CSS UI 4 §3.3: "The outline-width property is ignored when outline-style is auto", so it takes the medium width.
        const given: CssValue | undefined = values["outline-width"];
        const width: number = line === "auto" ? OUTLINE_MEDIUM : (given === undefined ? OUTLINE_MEDIUM : this.sizes.pixels(given, 0));
        if (width <= 0) {
            return undefined;
        }
        const offset: CssValue | undefined = values["outline-offset"];
        const distance: number = offset === undefined ? 0 : this.sizes.pixels(offset, 0);
        // CSS UI 4 §3.5: the outside of the outline is no smaller than twice its width, "independently in each dimension".
        const across: number = Math.max(distance, -border.width / 2) + width;
        const down: number = Math.max(distance, -border.height / 2) + width;
        const corners: Corners = this.corners(style, border, box);
        const [rectangle, spread]: readonly [Rectangle, Corners] = this.spread(border, [-down, -across, -down, -across], corners);
        return [rectangle, spread, width];
    }

    private outlineInk(fragment: BoxFragment, transform: Transform): Box | undefined {
        const shape: readonly [Rectangle, Corners, number] | undefined = this.outlineShape(fragment, transform);
        return shape === undefined ? undefined : [shape[0].x, shape[0].y, shape[0].width, shape[0].height];
    }

    private shadowInk(fragment: BoxFragment, transform: Transform): Box | undefined {
        const shadows: ReadonlyArray<Shadow> = this.shadows.shadows(fragment.box.style);
        if (shadows.length === 0) {
            return undefined;
        }
        const area: readonly [number, number, number, number] = this.sizes.mapped(transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
        const border: Rectangle = { x: area[0], y: area[1], width: area[2], height: area[3] };
        const shape: BorderShape | undefined = this.borderShape(fragment, transform);
        const ink: Rectangle | undefined = shape === undefined ? this.shadows.ink(shadows, border, this.corners(fragment.box.style, border, fragment.box))
            : this.borderShapes.ink(shadows, shape);
        return ink === undefined ? undefined : [ink.x, ink.y, ink.width, ink.height];
    }

    private borderImageInk(fragment: BoxFragment, transform: Transform): Box | undefined {
        if (this.borderImage(fragment) === undefined) {
            return undefined;
        }
        const area: readonly [number, number, number, number] = this.sizes.mapped(transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
        const ink: Rectangle = this.borderImages.area({ x: area[0], y: area[1], width: area[2], height: area[3] }, this.edges(fragment)[0], fragment.box.style);
        return [ink.x, ink.y, ink.width, ink.height];
    }

    private borderShapeInk(fragment: BoxFragment, transform: Transform): Box | undefined {
        const shape: BorderShape | undefined = this.borderShape(fragment, transform);
        if (shape === undefined) {
            return undefined;
        }
        const area: Rectangle = this.borderShapes.bounds(this.borderShapes.outer(shape));
        return [area.x, area.y, area.width, area.height];
    }

    private borderImage(fragment: BoxFragment): BorderImage | undefined {
        // CSS Borders 4 §4.8: with collapsed borders, internal table elements take no border image, and tables are recommended not to.
        const box: ElementBox = fragment.box;
        const internal: string | undefined = box.display.internal;
        const tabular: boolean = internal === undefined ? box.display.inner === "table" : internal.startsWith("table-") && internal !== "table-caption";
        if (fragment.collapsed !== undefined || (tabular && this.keyword(box.style.values["border-collapse"]) === "collapse")) {
            return undefined;
        }
        return this.borderImages.image(box.style);
    }

    private atomically(entry: Layer, pdf: PdfPage): void {
        // Appendix E.2: floats, atomic inlines and positioned boxes with z-index auto paint "as if it created a new stacking
        // context", their positioned and stacking descendants staying in the parent stacking context.
        if (this.veiled(entry.fragment)) {
            return;
        }
        const fading: InlineSlice | undefined = entry.fading;
        if (fading !== undefined && !this.fadingLines.has(fading.line)) {
            this.faded(fading.line, fading.transform, pdf, (target: PdfPage): void => this.atomically(entry, target));
            return;
        }
        this.enter(entry.clips, pdf);
        this.rectClipped(entry, pdf, (target: PdfPage): void => {
            this.box(entry.fragment, entry.transform, entry.frame, target, false);
            this.content(entry, target);
        });
        this.leave(entry.clips, pdf);
    }

    private rectClipped(entry: Layer, pdf: PdfPage, draw: (target: PdfPage) => void): void {
        const rectangle: Rectangle | undefined = this.clipRectangle(entry.fragment, entry.transform);
        if (rectangle === undefined) {
            draw(pdf);
            return;
        }
        pdf.content.save();
        this.cutTo(this.rectangleClip(rectangle), pdf);
        draw(pdf);
        pdf.content.restore();
    }

    private clipRectangle(fragment: BoxFragment, transform: Transform): Rectangle | undefined {
        // CSS Masking 1 appendix A: clip applies only to absolutely positioned elements, within their border box.
        const values: Readonly<Record<string, CssValue>> = fragment.box.style.values;
        const position: string = this.keyword(values["position"]);
        if (values["clip"] === undefined || (position !== "absolute" && position !== "fixed")) {
            return undefined;
        }
        const [border]: readonly [Rectangle, Corners] = this.shapeBox(fragment, transform, "border-box");
        const found: [number, number, number, number] | undefined = ClipRectangle.of(values["clip"], border.width, border.height,
            (length: CssValue): number => this.sizes.pixels(length, 0));
        return found === undefined ? undefined : { x: border.x + found[0], y: border.y + found[1], width: found[2], height: found[3] };
    }

    private rectangleClip(rectangle: Rectangle): Clip {
        const clip: Clip = { rectangle, corners: CornerContour.NONE };
        if (rectangle.width <= 0 || rectangle.height <= 0) {
            clip.empty = true;
        }
        return clip;
    }

    private enter(clips: ReadonlyArray<Clip>, pdf: PdfPage): void {
        // A positioned box painted from its stacking context is still clipped by the boxes that clip its containing block.
        if (clips.length > 0) {
            pdf.content.save();
            for (const clip of clips) {
                this.cutTo(clip, pdf);
            }
        }
    }

    private cutTo(clip: Clip, pdf: PdfPage): void {
        if (clip.empty === true) {
            // ISO 32000-2 §10.7.4: a rectangle of no area still holds pixels, so nothing is left only where two disjoint clips meet.
            pdf.content.rectangle(0, 0, 1, 1);
            pdf.content.clip(false);
            pdf.content.rectangle(2, 2, 1, 1);
            pdf.content.clip(false);
        } else if (clip.shape === undefined) {
            this.borders.shape(clip.rectangle, clip.corners, pdf);
            pdf.content.clip(false);
        } else {
            this.borderShapes.clip(clip.shape, pdf);
        }
    }

    private leave(clips: ReadonlyArray<Clip>, pdf: PdfPage): void {
        if (clips.length > 0) {
            pdf.content.restore();
        }
    }

    private content(entry: Layer, pdf: PdfPage, own: boolean = true): void {
        // CSS Text Decoration 4 §2: decorations are not propagated to out-of-flow boxes nor into atomic inlines, so what is
        // painted as a stacking context starts with its own decorations only.
        if (entry.fragment.box.replaced) {
            this.replaced(entry.fragment, entry.transform, entry.frame, pdf);
            return;
        }
        const inner: Transform = this.sizes.compose(entry.transform, this.sizes.inside(entry.fragment, entry.frame));
        const frame: number = this.sizes.frame(entry.fragment.box.style);
        const clipped: boolean = own && this.clip(entry.fragment, entry.transform, pdf);
        // A box painted from a layer of its own is not reached through its parent, so its ancestors are entered here.
        const ancestors: number = this.enclosedFragments.length === 0 ? entry.parents?.length ?? 0 : 0;
        for (let index: number = 0; index < ancestors; index++) {
            this.enclosedFragments.push((entry.parents as ReadonlyArray<BoxFragment>)[index]);
            this.enclosedTransforms.push((entry.parentTransforms as ReadonlyArray<Transform>)[index]);
            this.enclosedFrames.push((entry.parentFrames as ReadonlyArray<number>)[index]);
        }
        this.enclosedFragments.push(entry.fragment);
        this.enclosedTransforms.push(entry.transform);
        this.enclosedFrames.push(entry.frame);
        this.blocks(entry.fragment, inner, frame, pdf);
        this.floats(entry.fragment, inner, frame, pdf);
        this.inlines(entry.fragment, inner, frame, pdf, this.decorated([], entry.fragment.box.style));
        const slice: InlineSlice | undefined = entry.line;
        if (slice !== undefined) {
            // CSS 2 Appendix E.2: an inline box painted from a layer of its own paints its contents with it, which are the pieces of its line that it holds.
            const owners: Map<TextPiece | BoxFragment, BoxFragment> = this.owners(slice.line);
            this.linePieces(slice.line, slice.line.pieces.filter((piece: TextPiece | BoxFragment) => owners.get(piece) === entry.fragment), slice.transform, entry.frame, pdf,
                slice.decorators);
        }
        this.enclosedFragments.length -= ancestors + 1;
        this.enclosedTransforms.length -= ancestors + 1;
        this.enclosedFrames.length -= ancestors + 1;
        if (clipped) {
            pdf.content.restore();
        }
    }

    imagePainter(): ImagePainter {
        return this.images;
    }

    known(pages: ReadonlyArray<PageLayout>): void {
        this.allPages = pages;
        this.gluedFill.clear();
        this.gluedStroke.clear();
        this.slicedFill.clear();
        this.slicedStroke.clear();
    }

    private gluedText(box: ElementBox, stroked: boolean): Box | undefined {
        // The text of the box on every page, with the pages glued as CSS Fragmentation 4 §5.4.1 says, in the space of the first page.
        const cache: Map<ElementBox, Box | undefined> = stroked ? this.gluedStroke : this.gluedFill;
        if (cache.has(box)) {
            return cache.get(box);
        }
        let found: Box | undefined;
        for (const page of this.allPages) {
            const glue: readonly [number, number] = page.glue ?? [0, 0];
            for (const root of [page.content, page.footnotes, ...(page.floats ?? [])]) {
                if (root === undefined) {
                    continue;
                }
                const layer: Layer = this.pageLayer(root, page, page.canvas);
                this.scan(root, layer.transform, layer.frame, box, undefined, undefined, 0, (part: BoxFragment, placed: Transform, frame: number,
                    line: LineFragment | undefined, holder: Transform | undefined, holderFrame: number): void => {
                    const ink: Box | undefined = this.partInk(part, placed, frame, line, holder, holderFrame, stroked);
                    if (ink !== undefined) {
                        found = this.geometry.union(found, [ink[0] + glue[0], ink[1] + glue[1], ink[2], ink[3]]);
                    }
                });
            }
        }
        cache.set(box, found);
        return found;
    }

    private slicedText(fragment: BoxFragment, placed: Transform, stroked: boolean): Box | undefined {
        // CSS Fragmentation 4 §5.4.1: with slice the fragments are one composite box, so the text of each one is where its fragment is in it.
        const cache: Map<BoxFragment, Box | undefined> = stroked ? this.slicedStroke : this.slicedFill;
        const joined: WholeBox | undefined = fragment.joined;
        if (joined === undefined) {
            return undefined;
        }
        if (cache.has(fragment)) {
            return cache.get(fragment);
        }
        let found: Box | undefined;
        for (const page of this.allPages) {
            for (const root of [page.content, page.footnotes, ...(page.floats ?? [])]) {
                if (root === undefined) {
                    continue;
                }
                const layer: Layer = this.pageLayer(root, page, page.canvas);
                this.scan(root, layer.transform, layer.frame, fragment.box, undefined, undefined, 0, (part: BoxFragment, own: Transform, frame: number,
                    line: LineFragment | undefined, holder: Transform | undefined, holderFrame: number): void => {
                    const whole: WholeBox | undefined = part.joined;
                    const ink: Box | undefined = this.partInk(part, own, frame, line, holder, holderFrame, stroked);
                    if (whole === undefined || ink === undefined) {
                        return;
                    }
                    const glued: readonly [number, number, number, number] = this.sizes.mapped(placed, joined.area[0] + part.inline - whole.area[0],
                        joined.area[1] + part.block - whole.area[1], part.inlineSize, part.blockSize);
                    const actual: readonly [number, number, number, number] = this.sizes.mapped(own, part.inline, part.block, part.inlineSize, part.blockSize);
                    found = this.geometry.union(found, [ink[0] + glued[0] - actual[0], ink[1] + glued[1] - actual[1], ink[2], ink[3]]);
                });
            }
        }
        cache.set(fragment, found);
        return found;
    }

    private partInk(part: BoxFragment, placed: Transform, frame: number, line: LineFragment | undefined, holder: Transform | undefined, holderFrame: number,
        stroked: boolean): Box | undefined {
        return line !== undefined && holder !== undefined ? this.inlineText(part, holder, line, holderFrame, stroked) : this.blockText(part, placed, frame, stroked);
    }

    private scan(fragment: BoxFragment, transform: Transform, frame: number, target: ElementBox, line: LineFragment | undefined, holder: Transform | undefined,
        holderFrame: number, visit: (part: BoxFragment, placed: Transform, frame: number, line: LineFragment | undefined, holder: Transform | undefined, holderFrame: number) => void): void {
        if (fragment.glued !== undefined) {
            transform = this.sizes.compose(transform, [1, 0, 0, 1, fragment.glued[0], fragment.glued[1]]);
        }
        if (fragment.box === target) {
            visit(fragment, transform, frame, line, holder, holderFrame);
            return;
        }
        const inner: Transform = this.sizes.compose(transform, this.sizes.inside(fragment, frame));
        const own: number = this.sizes.frame(fragment.box.style);
        for (const child of this.contents(fragment)) {
            if (child.kind === "box") {
                this.scan(child, inner, own, target, undefined, undefined, 0, visit);
                continue;
            }
            const local: Transform = this.lineTransform(inner, child);
            for (const piece of child.pieces) {
                if (piece.kind === "box") {
                    this.scan(piece, local, own, target, child, inner, own, visit);
                }
            }
        }
    }

    private textBox(fragment: BoxFragment, transform: Transform, frame: number, line: LineFragment | undefined, stroked: boolean, mode: string): Rectangle | undefined {
        // CSS Fill and Stroke 3 §3.3.3: fill-box is "the bounding box of the text glyph outlines of the element and all in-flow or floated descendants",
        // those of all its fragments when §3.2.2 makes the area the bounding box of them.
        const glued: Box | undefined = mode === "bounding-box" ? this.gluedText(fragment.box, stroked) : undefined;
        const parts: ReadonlyArray<BoxFragment> | undefined = mode === "bounding-box" ? this.fragmentsOf(fragment.box) : undefined;
        let found: Box | undefined;
        if (mode === "slice" && fragment.joined !== undefined) {
            found = this.slicedText(fragment, line === undefined ? transform : this.lineTransform(transform, line), stroked);
        } else if (glued !== undefined) {
            const moved: readonly [number, number] = this.columnGlue(fragment, transform);
            found = [glued[0] - this.currentGlue[0] - moved[0], glued[1] - this.currentGlue[1] - moved[1], glued[2], glued[3]];
        } else if (parts !== undefined && parts.length > 1) {
            for (const part of parts) {
                found = this.geometry.union(found, this.partText(part, stroked));
            }
        } else {
            found = line === undefined ? this.blockText(fragment, transform, frame, stroked)
                : this.inlineText(fragment, transform, line, this.sizes.frame(this.enclosedFragments[this.enclosedFragments.length - 1].box.style), stroked);
        }
        return found === undefined ? undefined : { x: found[0], y: found[1], width: found[2], height: found[3] };
    }

    private columnGlue(fragment: BoxFragment, transform: Transform): readonly [number, number] {
        let x: number = 0;
        let y: number = 0;
        const shift: (part: BoxFragment, at: Transform) => void = (part: BoxFragment, at: Transform): void => {
            if (part.glued !== undefined) {
                const origin: readonly [number, number] = this.sizes.apply(at, 0, 0);
                const moved: readonly [number, number] = this.sizes.apply(at, part.glued[0], part.glued[1]);
                x += moved[0] - origin[0];
                y += moved[1] - origin[1];
            }
        };
        for (const [index, part] of this.enclosedFragments.entries()) {
            shift(part, this.enclosedTransforms[index]);
            if (part === fragment) {
                return [x, y];
            }
        }
        shift(fragment, transform);
        return [x, y];
    }

    private partText(part: BoxFragment, stroked: boolean): Box | undefined {
        const placed: Transform | undefined = this.placedAt.get(part);
        const line: LineFragment | undefined = this.linesAt.get(part);
        const holder: Transform | undefined = this.holdersAt.get(part);
        if (placed === undefined) {
            return undefined;
        }
        const frame: number = this.framesAt.get(part) ?? 0;
        return line !== undefined && holder !== undefined ? this.inlineText(part, holder, line, frame, stroked) : this.blockText(part, placed, frame, stroked);
    }

    private fragmentsOf(box: ElementBox): ReadonlyArray<BoxFragment> | undefined {
        if (this.pageBoxes === undefined) {
            const boxes: Map<ElementBox, Array<BoxFragment>> = new Map<ElementBox, Array<BoxFragment>>();
            this.pageBoxes = boxes;
            for (const root of this.pageRoots) {
                this.indexFragment(root.fragment, root.transform, root.frame, undefined, undefined, boxes);
            }
        }
        return this.pageBoxes.get(box);
    }

    private indexFragment(fragment: BoxFragment, transform: Transform, frame: number, line: LineFragment | undefined, holder: Transform | undefined,
        boxes: Map<ElementBox, Array<BoxFragment>>): void {
        const known: Array<BoxFragment> | undefined = boxes.get(fragment.box);
        if (known === undefined) {
            boxes.set(fragment.box, [fragment]);
        } else {
            known.push(fragment);
        }
        for (const child of this.contents(fragment)) {
            for (const inside of child.kind === "box" ? [child] : child.pieces) {
                if (inside.kind === "box") {
                    this.parentsAt.set(inside, fragment);
                }
            }
        }
        this.placedAt.set(fragment, transform);
        this.framesAt.set(fragment, frame);
        if (line !== undefined && holder !== undefined) {
            this.linesAt.set(fragment, line);
            this.holdersAt.set(fragment, holder);
        }
        const inner: Transform = this.sizes.compose(transform, this.sizes.inside(fragment, frame));
        const own: number = this.sizes.frame(fragment.box.style);
        for (const child of this.contents(fragment)) {
            if (child.kind === "box") {
                this.indexFragment(child, inner, own, undefined, undefined, boxes);
                continue;
            }
            const local: Transform = this.lineTransform(inner, child);
            for (const piece of child.pieces) {
                if (piece.kind === "box") {
                    this.indexFragment(piece, local, own, child, inner, boxes);
                }
            }
        }
    }

    private inlineText(fragment: BoxFragment, transform: Transform, line: LineFragment, holder: number, stroked: boolean): Box | undefined {
        let found: Box | undefined;
        for (const piece of line.pieces) {
            if (piece.inline + PIECE_TOLERANCE < fragment.inline || piece.inline + piece.inlineSize > fragment.inline + fragment.inlineSize + PIECE_TOLERANCE) {
                continue;
            }
            if (piece.kind === "text") {
                found = this.geometry.union(found, this.text.textInk(line, piece, transform, stroked));
            } else if (piece !== fragment && piece.children !== undefined) {
                found = this.geometry.union(found, this.blockText(piece, this.lineTransform(transform, line), holder, stroked));
            }
        }
        return found;
    }

    private blockText(fragment: BoxFragment, transform: Transform, frame: number, stroked: boolean): Box | undefined {
        if (fragment.box.replaced) {
            return undefined;
        }
        const inner: Transform = this.sizes.compose(transform, this.sizes.inside(fragment, frame));
        const own: number = this.sizes.frame(fragment.box.style);
        let found: Box | undefined;
        for (const child of this.contents(fragment)) {
            if (child.kind === "box") {
                if (!this.isLayered(child.box)) {
                    found = this.geometry.union(found, this.blockText(child, inner, own, stroked));
                }
                continue;
            }
            for (const piece of child.pieces) {
                if (piece.kind === "text") {
                    found = this.geometry.union(found, this.text.textInk(child, piece, inner, stroked));
                } else if (piece.children !== undefined && !this.isLayered(piece.box)) {
                    found = this.geometry.union(found, this.blockText(piece, this.lineTransform(inner, child), own, stroked));
                }
            }
        }
        return found;
    }

    private textArea(fragment: BoxFragment, transform: Transform, box: string, line: LineFragment | undefined, mode: string): Rectangle {
        const placed: Transform = line === undefined ? transform : this.lineTransform(transform, line);
        if (mode === "slice") {
            const joined: WholeGeometry | undefined = fragment.joined === undefined ? undefined : this.wholeGeometry(fragment, placed, fragment.joined);
            if (joined !== undefined) {
                return this.shrunk(joined.area, box === "border-box" ? undefined : joined.border, box === "content-box" ? joined.padding : undefined);
            }
        }
        const bounds: readonly [number, number, number, number] | undefined = mode === "bounding-box" ? fragment.joined?.bounds : undefined;
        if (bounds !== undefined && fragment.joined !== undefined) {
            const joined: WholeGeometry | undefined = this.wholeGeometry(fragment, placed, fragment.joined);
            const area: Rectangle = { x: bounds[0], y: bounds[1], width: bounds[2], height: bounds[3] };
            if (joined !== undefined) {
                return this.shrunk(area, box === "border-box" ? undefined : joined.border, box === "content-box" ? joined.padding : undefined);
            }
        }
        const parts: ReadonlyArray<BoxFragment> | undefined = mode === "bounding-box" ? this.fragmentsOf(fragment.box) : undefined;
        if (parts !== undefined && parts.length > 1) {
            let found: Rectangle | undefined;
            for (const part of parts) {
                const at: Transform | undefined = this.placedAt.get(part);
                const area: Rectangle = this.boxArea(part, at ?? placed, box);
                found = found === undefined ? area : this.joinedRectangle(found, area);
            }
            return found ?? this.boxArea(fragment, placed, box);
        }
        return this.boxArea(fragment, placed, box);
    }

    private shrunk(area: Rectangle, first: PhysicalSides | undefined, second: PhysicalSides | undefined): Rectangle {
        let result: Rectangle = area;
        for (const sides of [first, second]) {
            if (sides !== undefined) {
                result = { x: result.x + sides[3], y: result.y + sides[0], width: result.width - sides[1] - sides[3], height: result.height - sides[0] - sides[2] };
            }
        }
        return result;
    }

    private joinedRectangle(first: Rectangle, second: Rectangle): Rectangle {
        const left: number = Math.min(first.x, second.x);
        const top: number = Math.min(first.y, second.y);
        return { x: left, y: top, width: Math.max(first.x + first.width, second.x + second.width) - left, height: Math.max(first.y + first.height, second.y + second.height) - top };
    }

    private boxArea(fragment: BoxFragment, placed: Transform, box: string): Rectangle {
        const area: readonly [number, number, number, number] = this.sizes.mapped(placed, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
        if (box === "border-box") {
            return { x: area[0], y: area[1], width: area[2], height: area[3] };
        }
        const [borders, padding]: readonly [PhysicalSides, PhysicalSides] = this.edges(fragment);
        const inner: Rectangle = { x: area[0] + borders[3], y: area[1] + borders[0], width: area[2] - borders[1] - borders[3], height: area[3] - borders[0] - borders[2] };
        if (box === "padding-box") {
            return inner;
        }
        return { x: inner.x + padding[3], y: inner.y + padding[0], width: inner.width - padding[1] - padding[3], height: inner.height - padding[0] - padding[2] };
    }

    private replaced(fragment: BoxFragment, transform: Transform, frame: number, pdf: PdfPage): void {
        const clipped: boolean = this.clip(fragment, transform, pdf);
        // CSS Borders 4 §3.1: replaced element content is clipped to the curved content edge.
        let curved: boolean = false;
        if (fragment.box.display.inner !== "math" && !this.images.unclipped(fragment)) {
            const [content, corners]: readonly [Rectangle, Corners] = this.shapeBox(fragment, transform, "content-box");
            // A shaped contour can cut into the content box where the inner radii are already zero.
            curved = CornerContour.curved(corners) || corners.radii.some((radius: number) => radius > 0);
            if (curved) {
                pdf.content.save();
                this.borders.shape(content, corners, pdf);
                pdf.content.clip(false);
            }
        }
        this.linked(this.images.paint(fragment, transform, frame, pdf, this.moved ? undefined : this.page));
        if (curved) {
            pdf.content.restore();
        }
        if (clipped) {
            pdf.content.restore();
        }
    }

    private clip(fragment: BoxFragment, transform: Transform, pdf: PdfPage): boolean {
        const clip: Clip | undefined = this.clipOf(fragment, transform);
        if (clip === undefined) {
            return false;
        }
        pdf.content.save();
        this.cutTo(clip, pdf);
        return true;
    }

    private clipOf(fragment: BoxFragment, transform: Transform): Clip | undefined {
        const area: ClipArea | undefined = this.clipArea(fragment, transform);
        if (area === undefined) {
            return undefined;
        }
        // A clip is a closed path, so in the axis that does not clip it spans what the page shows, whose MediaBox ends what can be seen.
        const clip: Rectangle = { ...area.rectangle };
        if (!area.across) {
            clip.x = this.reach.x;
            clip.width = this.reach.width;
        }
        if (!area.down) {
            clip.y = this.reach.y;
            clip.height = this.reach.height;
        }
        const result: Clip = { rectangle: clip, corners: area.across && area.down ? area.corners : CornerContour.NONE };
        if (area.shape !== undefined) {
            result.shape = area.shape;
        }
        return result;
    }

    private clipArea(fragment: BoxFragment, transform: Transform): ClipArea | undefined {
        // CSS Overflow 3 §3: the content is clipped only in the axes that clip.
        const values: Readonly<Record<string, CssValue>> = fragment.box.style.values;
        // CSS Containment 2 §3.4: with paint containment "the contents of the element including any ink or scrollable overflow must be clipped to
        // the overflow clip edge of the paint containment box, taking corners into account."
        const contained: boolean = (this.displays.containment(values, fragment.box.display, fragment.box.replaced) & DisplayTypes.PAINT_CONTAINMENT) !== 0;
        const horizontal: string = this.keyword(values["overflow-x"]);
        const vertical: string = this.keyword(values["overflow-y"]);
        const across: boolean = contained || CLIPPING.has(horizontal);
        const down: boolean = contained || CLIPPING.has(vertical);
        // An image that is not clipped to its box of its own has only what overflow says, "any overflow of replaced content" being ink overflow.
        if ((!across && !down) || (fragment.box.replaced && !this.images.unclipped(fragment))) {
            return undefined;
        }
        // MathML Core §3.1.4: the math element is a math box, not a replaced element, though its formula is drawn as an image.
        const replaced: boolean = fragment.box.replaced && fragment.box.display.inner !== "math";
        // CSS Overflow 4 §3.1: on a replaced element the used value of any overflow but visible is clip. §3.2: clip cuts at the overflow clip
        // edge, and hidden, scroll and auto at the padding box.
        const edgeAcross: boolean = contained || horizontal === "clip" || (replaced && across);
        const edgeDown: boolean = contained || vertical === "clip" || (replaced && down);
        const area: readonly [number, number, number, number] = this.sizes.mapped(transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
        const rectangle: Rectangle = { x: area[0], y: area[1], width: area[2], height: area[3] };
        const [borders, padding]: readonly [PhysicalSides, PhysicalSides] = this.edges(fragment);
        const origins: [number, number, number, number] = [borders[0], borders[1], borders[2], borders[3]];
        const offsets: [number, number, number, number] = [0, 0, 0, 0];
        for (let side: number = 0; side < 4; side++) {
            if (side % 2 === 0 ? edgeDown : edgeAcross) {
                [origins[side], offsets[side]] = this.clipEdge(values["overflow-clip-margin-" + PHYSICAL_NAMES[side]], borders[side], padding[side], replaced);
            }
        }
        // CSS Borders 4 §7.1: the inner border shape clips the overflow as the corners do, which takes both axes; the margin is
        // counted from the padding edge that the inner shape stands for.
        const shape: BorderShape | undefined = across && down ? this.borderShape(fragment, transform) : undefined;
        if (shape !== undefined) {
            const region: ShapeRegion = this.borderShapes.inner(shape);
            const margins: ReadonlyArray<number> = origins.map((origin: number, side: number) => borders[side] - origin + offsets[side]);
            const bounds: Rectangle = this.borderShapes.bounds({ path: region.path, evenOdd: region.evenOdd, offset: region.offset + Math.max(...margins) });
            return { rectangle: bounds, corners: CornerContour.NONE, shape: this.borderShapes.expanded(region, margins), across, down };
        }
        // Overflow 4 §3.2: the overflow clip edge "is shaped in the corners exactly the same way as an outer box-shadow with a spread radius of the same
        // cumulative offset from the box's border edge".
        const [clip, corners]: readonly [Rectangle, Corners] = this.spread(rectangle,
            [origins[0] - offsets[0], origins[1] - offsets[1], origins[2] - offsets[2], origins[3] - offsets[3]],
            this.corners(fragment.box.style, rectangle, fragment.box));
        return { rectangle: clip, corners, across, down };
    }

    private clipEdge(value: CssValue | undefined, border: number, padding: number, replaced: boolean): readonly [number, number] {
        // CSS Overflow 4 §3.2: <visual-box> || <length [0,∞]>, the box "padding-box on non-replaced elements, or content-box on replaced
        // elements" when omitted; the result is how far inside the border edge that box lies on this side, and how far out of it the clip is.
        let box: string = replaced ? "content-box" : "padding-box";
        let offset: number = 0;
        for (const item of value === undefined ? [] : (value.kind === "list" ? value.items : [value])) {
            if (item.kind === "ident") {
                box = item.lower;
            } else {
                offset = Math.max(0, this.sizes.pixels(item, 0));
            }
        }
        return [box === "border-box" ? 0 : (box === "content-box" ? border + padding : border), offset];
    }

    private veiled(fragment: BoxFragment): boolean {
        // CSS Display 4 §5: with force-hidden "Any boxes generated by the element and its descendants are invisible (regardless of their
        // visibility value)"; CSS Anchor Positioning 1 §6.6 makes a box that position-visibility hides force-hidden.
        // CSS 2 §17.5.5: the cells of a collapsed column are "not rendered", contents included.
        return fragment.hidden === true || fragment.unrendered === true || this.forced.has(fragment.box) || this.keyword(fragment.box.style.values["visibility"]) === "force-hidden";
    }

    private markForced(box: ElementBox, under: boolean): void {
        // A positioned piece carried to a later page, or a fixed box copied there, is painted under an ancestor that may not be the force-hidden
        // one, so the boxes below a force-hidden element are known from the box tree.
        const forced: boolean = under || this.keyword(box.style.values["visibility"]) === "force-hidden";
        if (forced) {
            this.forced.add(box);
        }
        for (const child of box.children) {
            if (child.kind === "box") {
                this.markForced(child, forced);
            }
        }
    }

    private veiledMarks(fragment: BoxFragment, transform: Transform, frame: number, view: Matrix4 | undefined, transforms: boolean): void {
        // CSS Display 4 §5: invisible boxes "still affect layout", so the destinations of their elements stay where they are, as those of boxes
        // with visibility hidden do; a box's own transform places them unless the caller drew it already.
        const box: ElementBox = fragment.box;
        if (box.placement === "running" || box.placement === "footnote" || box.placement === "page-float") {
            return;
        }
        const matrix: Matrix4 | undefined = transforms ? this.matrixOf(fragment, transform, view) : undefined;
        const homography: Homography | undefined = matrix === undefined ? undefined : this.geometry.homography(matrix);
        if (homography !== undefined && this.geometry.invertHomography(homography) === undefined) {
            return;
        }
        const saved: Homography | undefined = this.lens;
        if (homography !== undefined) {
            this.lens = this.geometry.composeHomography(saved ?? PathGeometry.IDENTITY3, homography);
        }
        try {
            const area: readonly [number, number, number, number] = this.sizes.mapped(transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
            this.anchor(fragment, { x: area[0], y: area[1], width: area[2], height: area[3] }, true);
            const inner: Transform = this.sizes.compose(transform, this.sizes.inside(fragment, frame));
            const own: number = this.sizes.frame(box.style);
            const eye: Matrix4 | undefined = this.named(fragment) ? this.eye(fragment, transform) : view;
            // A hidden image is not drawn, so the destinations of what is laid out in it are recorded here.
            for (const child of fragment.children ?? NO_CHILDREN) {
                if (child.kind === "box") {
                    this.veiledMarks(child, inner, own, eye, true);
                    continue;
                }
                const line: Transform = this.lineTransform(inner, child);
                for (const piece of child.pieces) {
                    if (piece.kind === "box") {
                        this.veiledMarks(piece, line, own, eye, true);
                    }
                }
            }
        } finally {
            if (saved === undefined) {
                delete this.lens;
            } else {
                this.lens = saved;
            }
        }
    }

    private named(fragment: BoxFragment): boolean {
        return this.transforms.named(fragment);
    }

    private anchorVisibility(roots: ReadonlyArray<Layer>): void {
        // CSS Anchor Positioning 1 §6.6: anchors-visible hides a box whose default anchor box "is invisible or clipped by intervening boxes", which
        // what is painted decides; in tree order, so that an anchor hidden this way hides the boxes anchored to it.
        const anchored: Array<readonly [BoxFragment, AnchorLink]> = [];
        const wanted: Set<SourceElement | ElementBox> = new Set<SourceElement | ElementBox>();
        for (const root of roots) {
            this.placements(root.fragment, root.transform, root.frame, undefined, [], (chain: ReadonlyArray<Placed>): void => {
                const fragment: BoxFragment = chain[chain.length - 1].fragment;
                if (fragment.anchoredTo !== undefined) {
                    anchored.push([fragment, fragment.anchoredTo]);
                    wanted.add(this.anchorKey(fragment.anchoredTo.anchor));
                }
            });
        }
        if (anchored.length === 0) {
            return;
        }
        // The anchor box is the element's principal box, whose fragments may belong to several boxes of the element: the parts of an inline box that
        // blocks split, and the copies that its first line makes.
        const anchors: Map<SourceElement | ElementBox, Array<ReadonlyArray<Placed>>> = new Map<SourceElement | ElementBox, Array<ReadonlyArray<Placed>>>();
        for (const root of roots) {
            this.placements(root.fragment, root.transform, root.frame, undefined, [], (chain: ReadonlyArray<Placed>): void => {
                const key: SourceElement | ElementBox = this.anchorKey(chain[chain.length - 1].fragment.box);
                if (wanted.has(key)) {
                    const known: Array<ReadonlyArray<Placed>> = anchors.get(key) ?? [];
                    known.push([...chain]);
                    anchors.set(key, known);
                }
            });
        }
        for (const [fragment, link] of anchored) {
            // An anchor in several fragments is seen when one of them is.
            const places: ReadonlyArray<ReadonlyArray<Placed>> | undefined = anchors.get(this.anchorKey(link.anchor));
            if (places !== undefined && places.every((chain: ReadonlyArray<Placed>) => !this.anchorShown(chain, link.container))) {
                fragment.hidden = true;
            }
        }
    }

    private anchorKey(box: ElementBox): SourceElement | ElementBox {
        // An element is its own key; the boxes of one of its pseudo-elements, the copies that the first line makes included, share the first one met.
        if (box.element === undefined) {
            return box;
        }
        if (box.pseudoElement === undefined) {
            return box.element;
        }
        const byPseudo: Map<string, ElementBox> = this.pseudoKeys.get(box.element) ?? new Map<string, ElementBox>();
        this.pseudoKeys.set(box.element, byPseudo);
        const known: ElementBox = byPseudo.get(box.pseudoElement) ?? box;
        byPseudo.set(box.pseudoElement, known);
        return known;
    }

    private placements(fragment: BoxFragment, transform: Transform, frame: number, view: Matrix4 | undefined, chain: Array<Placed>,
        visit: (chain: ReadonlyArray<Placed>) => void): void {
        // Each box of the page with the boxes it is in, from the root, and the transforms that place them as collect() does.
        chain.push({ fragment, transform, frame, view });
        visit(chain);
        const inner: Transform = this.sizes.compose(transform, this.sizes.inside(fragment, frame));
        const own: number = this.sizes.frame(fragment.box.style);
        const eye: Matrix4 | undefined = this.named(fragment) ? this.eye(fragment, transform) : view;
        for (const child of this.contents(fragment)) {
            if (child.kind === "box") {
                this.placements(child, inner, own, eye, chain, visit);
                continue;
            }
            const line: Transform = this.lineTransform(inner, child);
            for (const piece of child.pieces) {
                if (piece.kind === "box") {
                    this.placements(piece, line, own, eye, chain, visit);
                }
            }
        }
        chain.pop();
    }

    private anchorShown(chain: ReadonlyArray<Placed>, container: ElementBox): boolean {
        // §6.6: an anchor is invisible with visibility hidden, collapse or force-hidden, its own or that of a box it is in; it is clipped when
        // "fully clipped by a box which is an ancestor of anchor but a descendant of abspos's containing block", by overflow or paint containment.
        const anchor: Placed = chain[chain.length - 1];
        if (HIDDEN.has(this.keyword(anchor.fragment.box.style.values["visibility"])) || chain.some((placed: Placed) => this.veiled(placed.fragment))) {
            return false;
        }
        let ink: Box | undefined = this.inkOf(anchor.fragment, anchor.transform, anchor.frame, anchor.view, this.carried(chain));
        if (ink === undefined) {
            return false;
        }
        // "If anchor has non-zero area, it must also have a non-zero intersection area to be considered not fully clipped."
        const solid: boolean = ink[2] > 0 && ink[3] > 0;
        let first: number = 0;
        for (let index: number = chain.length - 2; index >= 0; index--) {
            if (chain[index].fragment.box === container) {
                first = index + 1;
                break;
            }
        }
        // The clip of a box is in the space of its own transform, which takes it and what it holds to the space of its parent.
        for (let index: number = chain.length - 2; index >= first && ink !== undefined; index--) {
            const between: Placed = chain[index];
            const clip: ClipArea | undefined = this.clipArea(between.fragment, between.transform);
            const region: Array<Array<readonly [SvgPath, boolean]>> | null | undefined = this.clipRegion(between.fragment, between.transform);
            const rectangle: Rectangle | undefined = this.clipRectangle(between.fragment, between.transform);
            if ((clip !== undefined && (!PagePainter.touches(ink, clip, solid) || (clip.shape !== undefined && !this.inRegion(ink, [clip.shape], solid))))
                || (rectangle !== undefined && !PagePainter.touches(ink, PagePainter.area([rectangle.x, rectangle.y, rectangle.width, rectangle.height]), solid))
                || region === null || (region !== undefined && !this.inRegion(ink, region, solid))) {
                return false;
            }
            const matrix: Matrix4 | undefined = this.matrixOf(between.fragment, between.transform, between.view);
            ink = matrix === undefined ? ink : this.projectedBox(ink, matrix);
        }
        return ink !== undefined;
    }

    private carried(chain: ReadonlyArray<Placed>): ReadonlyArray<ComputedStyle> {
        // CSS Text Decoration 4 §2: the decorations of the boxes around reach the in-flow block-level descendants, not the out-of-flow boxes and
        // atomic inlines, which start with their own.
        let decorators: ReadonlyArray<ComputedStyle> = [];
        for (let index: number = 0; index < chain.length - 1; index++) {
            const box: ElementBox = chain[index].fragment.box;
            decorators = this.decorated(this.carries(box) ? decorators : [], box.style);
        }
        return this.carries(chain[chain.length - 1].fragment.box) ? decorators : [];
    }

    private carries(box: ElementBox): boolean {
        return !this.isLayered(box) && box.placement !== "float" && !box.replaced && !(box.display.outer === "inline" && !this.displays.isInlineBox(box.display));
    }

    private inkOf(fragment: BoxFragment, transform: Transform, frame: number, view: Matrix4 | undefined, inherited: ReadonlyArray<ComputedStyle>): Box | undefined {
        // CSS Overflow 3 §2.2: the ink overflow rectangle holds the border box and the ink of what the box and its descendants paint beyond it,
        // which the box's own clip cuts; the box's transform moves all of it. A box that is not painted adds nothing.
        if (this.veiled(fragment)) {
            return undefined;
        }
        const area: readonly [number, number, number, number] = this.sizes.mapped(transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
        const content: Box | undefined = this.contentInk(fragment, transform, frame, view, this.decorated(inherited, fragment.box.style));
        const clip: ClipArea | undefined = this.clipArea(fragment, transform);
        let ink: Box | undefined = this.geometry.union([area[0], area[1], area[2], area[3]], content === undefined || clip === undefined ? content : PagePainter.cut(content, clip));
        ink = this.geometry.union(ink, this.shadowInk(fragment, transform));
        ink = this.geometry.union(ink, this.borderImageInk(fragment, transform));
        ink = this.geometry.union(ink, this.borderShapeInk(fragment, transform));
        // CSS Masking 1 §5.1: a clip-path cuts all that the box paints, its border box with the rest.
        const region: Array<Array<readonly [SvgPath, boolean]>> | null | undefined = this.clipRegion(fragment, transform);
        if (region !== undefined && ink !== undefined) {
            // The bounds of the region: of each part those that all its outlines share.
            let bounds: Box | undefined;
            for (const part of region ?? []) {
                let shared: Box | undefined = ink;
                for (const [path] of part) {
                    const box: Box | undefined = this.geometry.bounds(path, PathGeometry.IDENTITY);
                    shared = shared === undefined || box === undefined ? undefined : PagePainter.cut(shared, PagePainter.area(box));
                }
                bounds = this.geometry.union(bounds, shared);
            }
            ink = bounds;
        } else {
            ink = this.geometry.union(ink, this.outlineInk(fragment, transform));
        }
        const rectangle: Rectangle | undefined = this.clipRectangle(fragment, transform);
        if (rectangle !== undefined && ink !== undefined) {
            ink = PagePainter.cut(ink, PagePainter.area([rectangle.x, rectangle.y, rectangle.width, rectangle.height]));
        }
        const matrix: Matrix4 | undefined = this.matrixOf(fragment, transform, view);
        return ink === undefined || matrix === undefined ? ink : this.projectedBox(ink, matrix);
    }

    private contentInk(fragment: BoxFragment, transform: Transform, frame: number, view: Matrix4 | undefined, decorators: ReadonlyArray<ComputedStyle>): Box | undefined {
        // The ink of what a box holds: its descendants, the text of its lines with their decorations, and what it draws of its own.
        const inner: Transform = this.sizes.compose(transform, this.sizes.inside(fragment, frame));
        let content: Box | undefined;
        if (fragment.box.replaced) {
            // An image that is not clipped to its box of its own reaches as far as its object-fit area.
            const object: readonly [number, number, number, number] | undefined = fragment.object;
            if (object !== undefined && this.images.unclipped(fragment)) {
                const placed: readonly [number, number, number, number] = this.sizes.mapped(inner, object[0], object[1], object[2], object[3]);
                content = [placed[0], placed[1], placed[2], placed[3]];
            }
            return content;
        }
        if (this.drawing !== undefined && !HIDDEN.has(this.keyword(fragment.box.style.values["visibility"]))) {
            content = this.drawing.ink(fragment, inner);
        }
        const own: number = this.sizes.frame(fragment.box.style);
        const eye: Matrix4 | undefined = this.named(fragment) ? this.eye(fragment, transform) : view;
        for (const child of this.contents(fragment)) {
            if (child.kind === "box") {
                content = this.geometry.union(content, this.inkOf(child, inner, own, eye, this.carries(child.box) ? decorators : []));
                continue;
            }
            content = this.geometry.union(content, this.text.lineInk(child, inner, decorators));
            const line: Transform = this.lineTransform(inner, child);
            for (const piece of child.pieces) {
                if (piece.kind === "box") {
                    content = this.geometry.union(content, this.inkOf(piece, line, own, eye, []));
                }
            }
        }
        return content;
    }

    static cut(box: Box, clip: ClipArea): Box | undefined {
        // What a clip keeps of a box, in the axes it clips.
        const area: Rectangle = clip.rectangle;
        const left: number = clip.across ? Math.max(box[0], area.x) : box[0];
        const right: number = clip.across ? Math.min(box[0] + box[2], area.x + area.width) : box[0] + box[2];
        const top: number = clip.down ? Math.max(box[1], area.y) : box[1];
        const bottom: number = clip.down ? Math.min(box[1] + box[3], area.y + area.height) : box[1] + box[3];
        return right < left || bottom < top ? undefined : [left, top, right - left, bottom - top];
    }

    static touches(ink: Box, clip: ClipArea, solid: boolean): boolean {
        // Whether the clip leaves something of the ink, with area when the ink has area; CSS Backgrounds 3 §4.4: the curve of a rounded corner
        // clips what lies outside it, so ink inside the square of one corner is seen only where it reaches inside the ellipse.
        const kept: Box | undefined = PagePainter.cut(ink, clip);
        if (kept === undefined || (solid && (kept[2] <= 0 || kept[3] <= 0))) {
            return false;
        }
        if (!clip.across || !clip.down) {
            return true;
        }
        const area: Rectangle = clip.rectangle;
        if (CornerContour.curved(clip.corners)) {
            return CornerContour.meets(CornerContour.contours(area, clip.corners), kept, solid);
        }
        const radii: CornerRadii = clip.corners.radii;
        const right: number = area.x + area.width;
        const bottom: number = area.y + area.height;
        const corners: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
            [area.x, area.y, radii[0], radii[1], area.x + radii[0], area.y + radii[1]],
            [right - radii[2], area.y, radii[2], radii[3], right - radii[2], area.y + radii[3]],
            [right - radii[4], bottom - radii[5], radii[4], radii[5], right - radii[4], bottom - radii[5]],
            [area.x, bottom - radii[7], radii[6], radii[7], area.x + radii[6], bottom - radii[7]]
        ];
        for (const [x, y, width, height, centerX, centerY] of corners) {
            if (width <= 0 || height <= 0 || kept[0] < x || kept[0] + kept[2] > x + width || kept[1] < y || kept[1] + kept[3] > y + height) {
                continue;
            }
            const nearX: number = Math.min(Math.max(centerX, kept[0]), kept[0] + kept[2]);
            const nearY: number = Math.min(Math.max(centerY, kept[1]), kept[1] + kept[3]);
            const distance: number = ((nearX - centerX) / width) ** 2 + ((nearY - centerY) / height) ** 2;
            return solid ? distance < 1 : distance <= 1;
        }
        return true;
    }

    private inRegion(ink: Box, region: ReadonlyArray<ReadonlyArray<readonly [SvgPath, boolean]>>, solid: boolean): boolean {
        // CSS Masking 1 §6.2: the meeting of the ink and a part is a union of faces of the arrangement of their edges, so it has area when a face beside
        // a piece of an edge is in all; a face is sampled one step of the PDF writer's precision away, since a thinner sliver is written with no area.
        const [x, y, width, height]: Box = ink;
        const frame: Array<number> = [x, y, x + width, y, x + width, y, x + width, y + height, x + width, y + height, x, y + height, x, y + height, x, y];
        for (const part of region) {
            const outlines: ReadonlyArray<readonly [Array<number>, boolean]> = part.map((outline: readonly [SvgPath, boolean]): readonly [Array<number>, boolean] =>
                [this.geometry.edges(outline[0], PathGeometry.IDENTITY, REGION_FLATNESS), outline[1]]);
            const all: ReadonlyArray<number> = [...frame, ...outlines.flatMap((outline: readonly [Array<number>, boolean]) => outline[0])];
            for (let at: number = 0; at < all.length; at += 4) {
                const [x0, y0, x1, y1]: ReadonlyArray<number> = all.slice(at, at + 4);
                const length: number = Math.hypot(x1 - x0, y1 - y0);
                const cuts: Array<number> = [0, 1];
                for (let other: number = 0; other < all.length; other += 4) {
                    if (other !== at) {
                        cuts.push(...PagePainter.crossings(x0, y0, x1, y1, all[other], all[other + 1], all[other + 2], all[other + 3]));
                    }
                }
                cuts.sort((first: number, second: number) => first - second);
                for (let piece: number = 0; piece + 1 < cuts.length; piece++) {
                    const middle: number = (cuts[piece] + cuts[piece + 1]) / 2;
                    const mx: number = x0 + (x1 - x0) * middle;
                    const my: number = y0 + (y1 - y0) * middle;
                    if (!solid) {
                        // Ink without area, a line or a point, is seen where any point of it is in the closed region.
                        const points: ReadonlyArray<readonly [number, number]> = [[mx, my], [x0 + (x1 - x0) * cuts[piece], y0 + (y1 - y0) * cuts[piece]]];
                        if (at < frame.length && points.some((point: readonly [number, number]) =>
                            outlines.every((outline: readonly [Array<number>, boolean]) => PagePainter.closure(outline[0], outline[1], point[0], point[1])))) {
                            return true;
                        }
                        continue;
                    }
                    if (length === 0 || cuts[piece + 1] <= cuts[piece]) {
                        continue;
                    }
                    for (const side of [1, -1]) {
                        const px: number = mx - (y1 - y0) / length * side * AREA_TOLERANCE;
                        const py: number = my + (x1 - x0) / length * side * AREA_TOLERANCE;
                        if (PagePainter.closure(frame, false, px, py)
                            && outlines.every((outline: readonly [Array<number>, boolean]) => PagePainter.closure(outline[0], outline[1], px, py))) {
                            return true;
                        }
                    }
                }
            }
        }
        return false;
    }

    private static besides(edges: ReadonlyArray<number>, evenOdd: boolean, px: number, py: number, dx: number, dy: number): boolean {
        // Whether the face next to a point on the side of a direction is inside: a ray from the point that way crosses the edges as a ray from
        // that face does, the edges through the point aside, which are behind it.
        let crossings: number = 0;
        let winding: number = 0;
        for (let at: number = 0; at < edges.length; at += 4) {
            const ax: number = edges[at] - px;
            const ay: number = edges[at + 1] - py;
            const bx: number = edges[at + 2] - px;
            const by: number = edges[at + 3] - py;
            if (ax * by - ay * bx === 0 && ax * bx + ay * by <= 0) {
                continue;
            }
            const y0: number = -ax * dy + ay * dx;
            const y1: number = -bx * dy + by * dx;
            if ((y0 <= 0) !== (y1 <= 0)) {
                const x0: number = ax * dx + ay * dy;
                const x1: number = bx * dx + by * dy;
                if (x0 - y0 * (x1 - x0) / (y1 - y0) > 0) {
                    crossings++;
                    winding += y1 > y0 ? 1 : -1;
                }
            }
        }
        return evenOdd ? crossings % 2 === 1 : winding !== 0;
    }

    private static closure(edges: ReadonlyArray<number>, evenOdd: boolean, px: number, py: number): boolean {
        // A point is in the closed region when it is inside, or on an edge with an inside face beside it.
        let on: boolean = false;
        for (let at: number = 0; at < edges.length; at += 4) {
            const ax: number = edges[at] - px;
            const ay: number = edges[at + 1] - py;
            const bx: number = edges[at + 2] - px;
            const by: number = edges[at + 3] - py;
            if (ax * by - ay * bx !== 0 || ax * bx + ay * by > 0) {
                continue;
            }
            on = true;
            const length: number = Math.hypot(bx - ax, by - ay);
            if (length > 0 && (PagePainter.besides(edges, evenOdd, px, py, -(by - ay) / length, (bx - ax) / length)
                || PagePainter.besides(edges, evenOdd, px, py, (by - ay) / length, -(bx - ax) / length))) {
                return true;
            }
        }
        return !on && PagePainter.besides(edges, evenOdd, px, py, 1, 0);
    }

    private static crossings(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): Array<number> {
        // Where along the first edge the second one meets it: the point where they cross, or the ends of the second one on the first where
        // they lie on one line.
        const dx: number = x1 - x0;
        const dy: number = y1 - y0;
        const ex: number = x3 - x2;
        const ey: number = y3 - y2;
        const denominator: number = dx * ey - dy * ex;
        const squared: number = dx * dx + dy * dy;
        if (denominator === 0) {
            if (squared === 0 || (x2 - x0) * dy - (y2 - y0) * dx !== 0) {
                return [];
            }
            return [((x2 - x0) * dx + (y2 - y0) * dy) / squared, ((x3 - x0) * dx + (y3 - y0) * dy) / squared].filter((t: number) => t > 0 && t < 1);
        }
        const t: number = ((x2 - x0) * ey - (y2 - y0) * ex) / denominator;
        const u: number = ((x2 - x0) * dy - (y2 - y0) * dx) / denominator;
        return t > 0 && t < 1 && u >= 0 && u <= 1 ? [t] : [];
    }

    private static area(box: Box): ClipArea {
        return { rectangle: { x: box[0], y: box[1], width: box[2], height: box[3] }, corners: CornerContour.NONE, across: true, down: true };
    }

    private projectedBox(box: Box, matrix: Matrix4): Box | undefined {
        // CSS Transforms 1 §10: a box whose transform is not invertible is not displayed, and otherwise it covers what its corners go to.
        const homography: Homography = this.geometry.homography(matrix);
        if (this.geometry.invertHomography(homography) === undefined) {
            return undefined;
        }
        let result: Box | undefined;
        for (const [x, y] of [[box[0], box[1]], [box[0] + box[2], box[1]], [box[0], box[1] + box[3]], [box[0] + box[2], box[1] + box[3]]]) {
            const point: readonly [number, number] | undefined = this.geometry.project(homography, x, y);
            if (point !== undefined) {
                result = this.geometry.union(result, [point[0], point[1], 0, 0]);
            }
        }
        return result;
    }

    private decorated(decorators: ReadonlyArray<ComputedStyle>, style: ComputedStyle): ReadonlyArray<ComputedStyle> {
        const line: CssValue | undefined = style.values["text-decoration-line"];
        return line === undefined || (line.kind === "ident" && line.lower === "none") ? decorators : [...decorators, style];
    }

    private collect(fragment: BoxFragment, transform: Transform, frame: number, layers: Array<Layer>, top: boolean, held: ReadonlyArray<Held>, view: Matrix4 | undefined, host: ElementBox | undefined,
        decorators: ReadonlyArray<ComputedStyle> = []): void {
        if (this.veiled(fragment)) {
            if (!top && this.isLayered(fragment.box)) {
                this.veiledMarks(fragment, transform, frame, view, true);
            }
            return;
        }
        // CSS Overflow 3 §3: a clip holds the boxes whose containing block it contains, so it holds an absolutely positioned box only when
        // a box that contains absolute ones comes between them, and a fixed box only when one that contains fixed ones does.
        let passed: ReadonlyArray<Held> = held;
        const positioned: boolean = this.isPositioned(fragment.box);
        const containing: boolean = this.displays.containsFixed(fragment.box);
        if (!top) {
            // Compositing 1 §3.1: a box with effects that group it is a stacking context painted as if positioned with z-index 0.
            const grouped: boolean = this.stacks(fragment.box);
            const z: number | undefined = positioned ? this.zIndex(fragment.box) : undefined;
            if (positioned || grouped) {
                const position: string = this.keyword(fragment.box.style.values["position"]);
                const clips: Array<Clip> = held.filter((entry: Held) => position === "absolute" ? entry.positioned : position !== "fixed" || entry.fixed)
                    .map((entry: Held) => entry.clip);
                const layer: Layer = this.layer(fragment, transform, frame, z ?? 0, z !== undefined || grouped, clips, view, host);
                if (held.length > 0) {
                    layer.held = held;
                }
                if (this.walkedFragments.length > 0) {
                    layer.parents = [...this.walkedFragments];
                    layer.parentTransforms = [...this.walkedTransforms];
                    layer.parentFrames = [...this.walkedFrames];
                }
                layers.push(layer);
            }
            if (z !== undefined || grouped) {
                return;
            }
        }
        const holds: boolean = positioned || containing || this.displays.changesContaining(fragment.box.style.values, fragment.box.display, fragment.box.replaced, false);
        if (holds) {
            passed = held.map((entry: Held): Held => ({ clip: entry.clip, positioned: true, fixed: entry.fixed || containing }));
        }
        const clip: Clip | undefined = this.clipOf(fragment, transform);
        if (clip !== undefined) {
            passed = [...passed, { clip, positioned: holds, fixed: containing }];
        }
        // clip cuts all that the element paints, so it holds every descendant whatever contains it.
        const rectangle: Rectangle | undefined = this.clipRectangle(fragment, transform);
        if (rectangle !== undefined) {
            passed = [...passed, { clip: this.rectangleClip(rectangle), positioned: true, fixed: true }];
        }
        const inner: Transform = this.sizes.compose(transform, this.sizes.inside(fragment, frame));
        const own: number = this.sizes.frame(fragment.box.style);
        // The perspective of a box reaches its element children, through the anonymous boxes between.
        const named: boolean = this.named(fragment);
        const eye: Matrix4 | undefined = named ? this.eye(fragment, transform) : view;
        const next: ElementBox | undefined = named ? fragment.box : host;
        // CSS Text Decoration 4 §2: the decorations of a block reach the text of its lines, in-flow inline boxes with layers of their own included.
        const decorating: ReadonlyArray<ComputedStyle> = this.decorated(decorators, fragment.box.style);
        this.walkedFragments.push(fragment);
        this.walkedTransforms.push(transform);
        this.walkedFrames.push(frame);
        for (const child of this.contents(fragment)) {
            if (child.kind === "box") {
                this.collect(child, inner, own, layers, false, passed, eye, next, this.carries(child.box) ? decorating : []);
                continue;
            }
            const line: Transform = this.lineTransform(inner, child);
            for (const piece of child.pieces) {
                if (piece.kind !== "box") {
                    continue;
                }
                const at: number = layers.length;
                this.collect(piece, line, own, layers, false, passed, eye, next);
                const layer: Layer | undefined = layers[at];
                if (layer !== undefined && layer.fragment === piece && !piece.box.replaced && this.displays.isInlineBox(piece.box.display)) {
                    layer.line = { line: child, transform: inner, decorators: decorating };
                }
                if (child.fade !== undefined) {
                    for (let index: number = at; index < layers.length; index++) {
                        layers[index].fading = { line: child, transform: inner, decorators: decorating };
                    }
                }
            }
        }
        this.walkedFragments.pop();
        this.walkedTransforms.pop();
        this.walkedFrames.pop();
    }

    private walk(entry: Layer): void {
        this.walkedFragments.length = 0;
        this.walkedTransforms.length = 0;
        this.walkedFrames.length = 0;
        this.walkedFragments.push(...entry.parents ?? []);
        this.walkedTransforms.push(...entry.parentTransforms ?? []);
        this.walkedFrames.push(...entry.parentFrames ?? []);
    }

    private blocks(fragment: BoxFragment, transform: Transform, frame: number, pdf: PdfPage): void {
        for (const child of this.contents(fragment)) {
            if (child.kind !== "box" || this.isLayered(child.box) || child.box.placement === "float") {
                continue;
            }
            if (this.veiled(child)) {
                this.veiledMarks(child, transform, frame, undefined, true);
                continue;
            }
            this.box(child, transform, frame, pdf, false);
            const clipped: boolean = this.clip(child, transform, pdf);
            this.blocks(child, this.sizes.compose(transform, this.sizes.inside(child, frame)), this.sizes.frame(child.box.style), pdf);
            if (clipped) {
                pdf.content.restore();
            }
        }
    }

    private floats(fragment: BoxFragment, transform: Transform, frame: number, pdf: PdfPage): void {
        for (const child of this.contents(fragment)) {
            if (child.kind !== "box" || this.isLayered(child.box)) {
                continue;
            }
            if (this.veiled(child)) {
                if (child.box.placement === "float") {
                    this.veiledMarks(child, transform, frame, undefined, true);
                }
                continue;
            }
            if (child.box.placement === "float") {
                this.atomically({ fragment: child, transform, frame, z: 0, context: false, clips: [] }, pdf);
            } else {
                const clipped: boolean = this.clip(child, transform, pdf);
                this.floats(child, this.sizes.compose(transform, this.sizes.inside(child, frame)), this.sizes.frame(child.box.style), pdf);
                if (clipped) {
                    pdf.content.restore();
                }
            }
        }
    }

    private inlines(fragment: BoxFragment, transform: Transform, frame: number, pdf: PdfPage, decorators: ReadonlyArray<ComputedStyle>): void {
        // CSS Text Decoration 4 §2: decorations go on to the in-flow block-level children. MathML Core §3.1.4: what math layout draws for a box
        // is "painted after text and background", right after step 7.2 of CSS 2 Appendix E.2, or after 7.2.4 for inline math.
        for (const child of this.contents(fragment)) {
            if (child.kind === "line") {
                this.line(child, transform, frame, pdf, decorators);
            } else if (this.veiled(child)) {
                continue;
            } else if (child.box.replaced && !this.isLayered(child.box) && child.box.placement !== "float") {
                // CSS 2 Appendix E.2: "If the element is a block-level replaced element, then: the replaced content".
                this.replaced(child, transform, frame, pdf);
            } else if (!this.isLayered(child.box) && child.box.placement !== "float") {
                const clipped: boolean = this.clip(child, transform, pdf);
                this.enclosedFragments.push(child);
                this.enclosedTransforms.push(transform);
                this.enclosedFrames.push(frame);
                this.inlines(child, this.sizes.compose(transform, this.sizes.inside(child, frame)), this.sizes.frame(child.box.style), pdf,
                    this.decorated(decorators, child.box.style));
                this.enclosedFragments.pop();
                this.enclosedTransforms.pop();
                this.enclosedFrames.pop();
                if (clipped) {
                    pdf.content.restore();
                }
            }
        }
        if (this.drawing !== undefined && !HIDDEN.has(this.keyword(fragment.box.style.values["visibility"]))) {
            this.drawing.paint(fragment, transform, pdf);
        }
    }

    private line(line: LineFragment, transform: Transform, frame: number, pdf: PdfPage, decorators: ReadonlyArray<ComputedStyle>): void {
        // CSS 2 Appendix E.2: the boxes and the runs of text of a line in tree order, but for what an inline box with a layer of its own holds.
        const owners: Map<TextPiece | BoxFragment, BoxFragment> = this.owners(line);
        this.linePieces(line, owners.size === 0 ? line.pieces : line.pieces.filter((piece: TextPiece | BoxFragment) => !owners.has(piece)), transform, frame, pdf, decorators);
    }

    private owners(line: LineFragment): Map<TextPiece | BoxFragment, BoxFragment> {
        // The pieces of a line that an inline box painted from its own layer holds, each by the innermost one: the fragment of an inline box comes
        // before its contents in the line, and they lie within its extent along it.
        const owners: Map<TextPiece | BoxFragment, BoxFragment> = new Map<TextPiece | BoxFragment, BoxFragment>();
        const layered: Array<BoxFragment> = [];
        for (const piece of line.pieces) {
            let owner: BoxFragment | undefined;
            for (const candidate of layered) {
                if (piece.inline >= candidate.inline - PIECE_TOLERANCE && piece.inline + piece.inlineSize <= candidate.inline + candidate.inlineSize + PIECE_TOLERANCE
                    && (owner === undefined || candidate.inlineSize <= owner.inlineSize)) {
                    owner = candidate;
                }
            }
            if (owner !== undefined) {
                owners.set(piece, owner);
            }
            if (piece.kind === "box" && !piece.box.replaced && this.displays.isInlineBox(piece.box.display) && this.isLayered(piece.box)) {
                layered.push(piece);
            }
        }
        return owners;
    }

    private linePieces(line: LineFragment, pieces: ReadonlyArray<TextPiece | BoxFragment>, transform: Transform, frame: number, pdf: PdfPage,
        decorators: ReadonlyArray<ComputedStyle>): void {
        if (line.fade !== undefined && !this.fadingLines.has(line)) {
            this.faded(line, transform, pdf, (target: PdfPage): void => this.linePieces(line, pieces, transform, frame, target, decorators));
            return;
        }
        // CSS Text Decoration 4 §5.1: line-throughs go over all the text painted.
        const local: Transform = this.lineTransform(transform, line);
        const texts: ReadonlyArray<TextPiece> = line.pieces.filter((piece: TextPiece | BoxFragment): piece is TextPiece => piece.kind === "text");
        const shown: ReadonlyArray<TextPiece> = pieces.filter((piece: TextPiece | BoxFragment): piece is TextPiece => piece.kind === "text");
        let runs: Array<TextPiece> = [];
        for (const piece of pieces) {
            if (piece.kind === "text") {
                runs.push(piece);
            } else if (!this.isLayered(piece.box) && this.veiled(piece)) {
                this.veiledMarks(piece, local, frame, undefined, true);
            } else if (!this.isLayered(piece.box)) {
                this.text.runs(line, texts, runs, transform, decorators, pdf);
                runs = [];
                if (!piece.box.replaced && this.displays.isInlineBox(piece.box.display)) {
                    this.box(piece, local, frame, pdf, false);
                } else {
                    this.atomically({ fragment: piece, transform: local, frame, z: 0, context: false, clips: [] }, pdf);
                    this.text.decorate(line, texts, [], transform, decorators, pdf, false, piece);
                }
            }
        }
        this.text.runs(line, texts, runs, transform, decorators, pdf);
        this.text.decorate(line, texts, shown, transform, decorators, pdf, true);
        this.text.innerShadows(line, texts, shown, transform, decorators, pdf);
    }

    private faded(line: LineFragment, transform: Transform, pdf: PdfPage, draw: (target: PdfPage) => void): void {
        // CSS Overflow 4 §4.1: fade clips the content at the line box edge and fades it out to transparent as it approaches that edge.
        const [start, end, inlineSize]: readonly [number, number, number] = line.fade as readonly [number, number, number];
        const local: Transform = this.lineTransform(transform, line);
        const area: Box = [this.reach.x, this.reach.y, this.reach.width, this.reach.height];
        const group: PdfPage = this.document.startForm(area[2], area[3], false);
        const base: Matrix = this.base;
        this.base = PathGeometry.IDENTITY;
        this.fadingLines.add(line);
        try {
            draw(group);
        } finally {
            this.base = base;
            this.fadingLines.delete(line);
        }
        // Only the inline axis is clipped, so the mask reaches past the page in the block axis, and past an edge that does not fade.
        const far: number = 2 * (area[2] + area[3]);
        const band: (from: number, to: number) => readonly [number, number, number, number] = (from: number, to: number): readonly [number, number, number, number] =>
            this.sizes.mapped(local, from, -far, to - from, 2 * far);
        const mask: PdfPage = this.document.startForm(area[2], area[3], false);
        this.grayArea(mask, [...band(start > 0 ? 0 : -far, end > 0 ? inlineSize : inlineSize + far)], 1);
        for (const [edge, distance] of [[0, start], [inlineSize, -end]]) {
            if (distance === 0) {
                continue;
            }
            const from: readonly [number, number] = this.sizes.apply(local, edge, 0);
            const to: readonly [number, number] = this.sizes.apply(local, edge + distance, 0);
            mask.content.save();
            mask.content.rectangle(...band(Math.min(edge, edge + distance), Math.max(edge, edge + distance)));
            mask.content.clip(false);
            mask.content.graphicsState(mask.useState(1, 1, "Multiply"));
            mask.content.shade(mask.useShading(this.document.shadings.axial(PdfColorSpaces.GRAY, [from[0], from[1], to[0], to[1]], FADE_RAMP, [true, true])));
            mask.content.restore();
        }
        pdf.content.save();
        this.document.applyMask(pdf, mask, area, true, PdfColorSpaces.GRAY);
        pdf.content.paintXObject(pdf.useImage(this.document.finishForm(group, area, PathGeometry.IDENTITY)));
        pdf.content.restore();
    }

    private lineTransform(transform: Transform, line: LineFragment): Transform {
        return this.sizes.compose(transform, [1, 0, 0, 1, line.inline ?? 0, line.block]);
    }

    private box(fragment: BoxFragment, transform: Transform, frame: number, pdf: PdfPage, root: boolean): void {
        const box: ElementBox = fragment.box;
        const style: ComputedStyle = box.style;
        if (box.placement === "running" || box.placement === "footnote" || box.placement === "page-float") {
            return;
        }
        const area: readonly [number, number, number, number] = this.sizes.mapped(transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize);
        const rectangle: Rectangle = { x: area[0], y: area[1], width: area[2], height: area[3] };
        const hidden: boolean = fragment.unrendered === true || HIDDEN.has(this.keyword(style.values["visibility"]));
        this.anchor(fragment, rectangle, hidden);
        const outline: string = this.keyword(style.values["outline-style"]);
        if (outline !== "none" && outline !== "") {
            this.outlined++;
        }
        // An empty fragment that continues a box, as the overflow-only fragment of CSS Fragmentation 4 §5.5, has no area to paint.
        if (hidden || (fragment.resumed === true && fragment.inlineSize === 0 && fragment.blockSize === 0)) {
            return;
        }
        const own: number = this.sizes.frame(style);
        const styles: Array<string> = ["none", "none", "none", "none"];
        const colors: Array<CssValue | undefined> = [undefined, undefined, undefined, undefined];
        for (let side: number = 0; side < 4; side++) {
            const physical: number = this.sizes.physicalSide(own, side);
            styles[physical] = this.keyword(style.values["border-" + SIDE_NAMES[side] + "-style"]);
            colors[physical] = style.values["border-" + SIDE_NAMES[side] + "-color"];
        }
        // CSS Fragmentation 4 §5.4: with slice the backgrounds, border-radius and borders are those of the whole box "as if it were unbroken", and each
        // fragment shows its slice of them.
        const whole: WholeGeometry | undefined = this.wholeGeometry(fragment, transform);
        const shape: Rectangle = whole?.area ?? rectangle;
        const [borders, padding]: readonly [PhysicalSides, PhysicalSides] = whole === undefined ? this.edges(fragment) : [whole.border, whole.padding];
        const corners: Corners = this.corners(style, shape, box);
        const contour: BorderShape | undefined = this.borderShape(fragment, transform);
        const shadows: ReadonlyArray<Shadow> = this.shadows.shadows(style);
        // CSS Borders 4 §6.7: outer shadows go immediately below the background, and have no effect on internal table elements with collapsed borders.
        if (shadows.length > 0 && !(box.display.internal?.startsWith("table-") === true && box.display.internal !== "table-caption"
            && this.keyword(style.values["border-collapse"]) === "collapse")) {
            if (whole !== undefined) {
                pdf.content.save();
                this.slab(rectangle, shape, contour === undefined ? this.shadows.ink(shadows, shape, corners) : this.borderShapes.ink(shadows, contour), pdf);
            }
            if (contour === undefined) {
                this.shadows.outer(shadows, shape, corners, style, pdf);
            } else {
                this.borderShapes.outerShadows(shadows, contour, style, pdf);
            }
            if (whole !== undefined) {
                pdf.content.restore();
            }
        }
        if (whole !== undefined) {
            pdf.content.save();
            this.slab(rectangle, shape, contour === undefined ? undefined : this.borderShapes.bounds(this.borderShapes.outer(contour)), pdf);
        }
        if (!root) {
            const shapes: (form: PdfPage, text: boolean, border: boolean) => void = (form: PdfPage, text: boolean, border: boolean): void => {
                if (border) {
                    if (contour === undefined) {
                        this.borders.paint(shape, borders, styles, OPAQUE_SIDES, style, form, corners);
                    } else {
                        this.borderShapes.paint({ ...contour, color: OPAQUE }, style, form);
                    }
                }
                if (text) {
                    this.textShapes(fragment, transform, frame, form);
                }
            };
            // CSS Transforms 1 §3: in a transformed box "a value of fixed for the background-attachment property is treated as
            // if it had a value of scroll".
            const place: BackgroundPlace = this.moved ? { base: this.base, shapes } : { base: this.base, page: this.page, shapes };
            if (whole !== undefined) {
                place.sizing = whole.sizing;
            }
            if (contour !== undefined) {
                place.outline = this.paintingShape(contour, shape, borders, padding);
            }
            // CSS Tables 3 §5.3.2: the background of a row, a column or a group of them is drawn by its cells, sized and placed by its own box.
            if (fragment.cells === undefined) {
                this.backgrounds.paint(shape, borders, padding, style, pdf, undefined, corners, place);
            } else if (fragment.cells.length > 0) {
                pdf.content.save();
                for (const [inline, block, inlineSize, blockSize] of fragment.cells) {
                    pdf.content.rectangle(...this.sizes.mapped(transform, fragment.inline + inline, fragment.block + block, inlineSize, blockSize));
                }
                pdf.content.clip(false);
                this.backgrounds.paint(shape, borders, padding, style, pdf, undefined, corners, place);
                pdf.content.restore();
            }
        }
        if (shadows.length > 0) {
            if (contour === undefined) {
                const [inside, reduced]: readonly [Rectangle, Corners] = this.borders.inner(shape, borders, corners);
                this.shadows.inner(shadows, inside, reduced, style, pdf);
            } else {
                this.borderShapes.innerShadows(shadows, contour, style, pdf);
            }
        }
        const image: BorderImage | undefined = this.borderImage(fragment);
        if (contour !== undefined) {
            if (image === undefined) {
                this.borderShapes.paint(contour, style, pdf);
            }
        } else if (fragment.collapsed !== undefined) {
            this.collapsed(fragment.collapsed, rectangle, own, pdf);
        } else if (image === undefined && !(box.display.inner === "table" && box.display.internal === undefined && this.keyword(style.values["border-collapse"]) === "collapse")) {
            // CSS 2 §17.6.2: in the collapsing model the borders of the table are those of its cells at its edges.
            this.borders.paint(shape, borders, styles, colors, style, pdf, corners);
            const boundary: readonly [Rectangle, Corners] | undefined = styles.every((line: string) => line === "none") ? undefined : this.boundary(fragment);
            if (boundary !== undefined) {
                // CSS Round Display 1 §6.1: the borders are drawn inward from the boundary where the element's area meets it.
                pdf.content.save();
                this.borders.shape(shape, corners, pdf);
                pdf.content.clip(false);
                this.borders.paint(boundary[0], borders, styles, colors, style, pdf, boundary[1]);
                pdf.content.restore();
            }
        }
        if (whole !== undefined) {
            pdf.content.restore();
        }
        if (image !== undefined) {
            pdf.content.save();
            if (whole !== undefined) {
                this.slab(rectangle, shape, this.borderImages.area(shape, borders, style), pdf);
            }
            this.borderImages.paint(image, shape, borders, style, pdf);
            pdf.content.restore();
        }
        if (fragment.rules !== undefined || fragment.rowRules !== undefined) {
            // CSS Gaps 1 §3.5: with row-over-column the row rules are painted over the column rules, and column-over-row reverses that.
            const rowsFirst: boolean = this.keyword(fragment.box.style.values["rule-overlap"]) === "column-over-row";
            this.columnRules(fragment, transform, frame, pdf, rowsFirst);
            this.columnRules(fragment, transform, frame, pdf, !rowsFirst);
        }
    }

    private boundary(fragment: BoxFragment): readonly [Rectangle, Corners] | undefined {
        // CSS Round Display 1 §6.1: display is the edge of the screen, which in print is that of the page.
        const value: string = this.keyword(fragment.box.style.values["border-boundary"]);
        if (value === "display") {
            return [this.page, CornerContour.NONE];
        }
        if (value !== "parent") {
            return undefined;
        }
        this.fragmentsOf(fragment.box);
        let parent: BoxFragment | undefined = this.parentsAt.get(fragment);
        // An anonymous box is not the parent of the element.
        while (parent !== undefined && parent.box.element === undefined) {
            parent = this.parentsAt.get(parent);
        }
        const transform: Transform | undefined = parent === undefined ? undefined : this.placedAt.get(parent);
        return parent === undefined || transform === undefined ? undefined : this.shapeBox(parent, transform, "padding-box");
    }

    private paintingShape(shape: BorderShape, border: Rectangle, borders: PhysicalSides, padding: PhysicalSides): BackgroundShape {
        // The border box stands for the outer shape and the padding box for the inner one, and the content box for its part inside that shape.
        const outer: ShapeRegion = this.borderShapes.outer(shape);
        return {
            bounds: this.borderShapes.bounds(outer),
            clip: (name: string, pdf: PdfPage): void => {
                this.borderShapes.clip(this.borderShapes.clips(name === "border-box" ? outer : this.borderShapes.inner(shape)), pdf);
                if (name === "content-box") {
                    const content: Rectangle = this.borders.inner(border, [borders[0] + padding[0], borders[1] + padding[1], borders[2] + padding[2], borders[3] + padding[3]],
                        CornerContour.NONE)[0];
                    this.borders.shape(content, CornerContour.NONE, pdf);
                    pdf.content.clip(false);
                }
            }
        };
    }

    private slab(fragment: Rectangle, whole: Rectangle, ink: Rectangle | undefined, pdf: PdfPage): void {
        const shown: Rectangle = this.sliced(fragment, whole, ink ?? whole);
        pdf.content.rectangle(shown.x, shown.y, shown.width, shown.height);
        pdf.content.clip(false);
    }

    private sliced(fragment: Rectangle, whole: Rectangle, far: Rectangle): Rectangle {
        // CSS Fragmentation 4 §5.4: a sliced box shows its part of what the whole box paints, cut where it breaks and open where the whole box ends.
        const left: number = fragment.x > whole.x + PIECE_TOLERANCE ? fragment.x : Math.min(far.x, fragment.x);
        const top: number = fragment.y > whole.y + PIECE_TOLERANCE ? fragment.y : Math.min(far.y, fragment.y);
        const right: number = fragment.x + fragment.width < whole.x + whole.width - PIECE_TOLERANCE ? fragment.x + fragment.width
            : Math.max(far.x + far.width, fragment.x + fragment.width);
        const bottom: number = fragment.y + fragment.height < whole.y + whole.height - PIECE_TOLERANCE ? fragment.y + fragment.height
            : Math.max(far.y + far.height, fragment.y + fragment.height);
        return { x: left, y: top, width: right - left, height: bottom - top };
    }

    private columnRules(fragment: BoxFragment, transform: Transform, frame: number, pdf: PdfPage, rows: boolean): void {
        // CSS Multicol 1 §4: a column rule is drawn in the middle of the gap between two columns that have content, and it takes
        // the width, style and color that a border does.
        const style: ComputedStyle = fragment.box.style;
        const prefix: string = rows ? "row-rule" : "column-rule";
        const styleList: CssValue | undefined = style.values[prefix + "-style"];
        const widthList: CssValue | undefined = style.values[prefix + "-width"];
        const colorList: CssValue | undefined = style.values[prefix + "-color"];
        const inner: Transform = this.sizes.compose(transform, this.sizes.inside(fragment, frame));
        const vertical: boolean = (this.sizes.frame(style) & BoxSizes.VERTICAL) !== 0;
        // CSS Gaps 1 §3.4: normal is all in a grid container, and in a multicol container between for columns and all for rows; around needs
        // one occupied area next to the segment, between both.
        const visibility: string = this.keyword(style.values[prefix + "-visibility-items"]);
        const inner2: string = fragment.box.display.inner;
        let required: number = 2;
        if (visibility === "all" || (visibility === "normal" && (inner2 === "grid" || inner2 === "grid-lanes" || (rows && inner2 !== "flex")))) {
            required = 0;
        } else if (visibility === "around" || (visibility === "normal" && inner2 === "flex")) {
            required = 1;
        }
        // §3.3: the ends of a column gap are cap segment endpoints, and a positive start inset moves the start toward the end of the gap.
        const insets: ReadonlyArray<CssValue | undefined> = [style.values[prefix + "-inset-cap-start"], style.values[prefix + "-inset-junction-start"],
            style.values[prefix + "-inset-cap-end"], style.values[prefix + "-inset-junction-end"]];
        const crossing: CssValue | undefined = style.values[(rows ? "column" : "row") + "-rule-width"];
        const across: CssValue | undefined = crossing === undefined ? undefined : this.decorations.valueFor(crossing, 0, 1);
        const crossingRule: number = across === undefined ? 3 : (across.kind === "ident" ? (RULE_WIDTHS.get(across.lower) ?? 3) : this.sizes.pixels(across, 0));
        // CSS Gaps 1 §4.6: a gap with no rule, because a column is empty or the gap lies at a fragmentation break, still takes its value.
        for (const [inline, block, extent, gap, gaps, adjacent, startKind, startWidth, endKind, endWidth] of (rows ? fragment.rowRules : fragment.rules) ?? []) {
            const capStart: number = this.inset(insets[startKind === 2 ? 1 : 0], startWidth, startKind === 2, crossingRule);
            const capEnd: number = this.inset(insets[endKind === 2 ? 3 : 2], endWidth, endKind === 2, crossingRule);
            if (adjacent < required || extent - capStart - capEnd <= 0) {
                continue;
            }
            const specified: string = this.keyword(styleList === undefined ? undefined : this.decorations.valueFor(styleList, gap, gaps));
            // §4: the values "are interpreted as in the collapsing border model", where inset acts as ridge and outset as groove.
            const line: string = specified === "inset" ? "ridge" : (specified === "outset" ? "groove" : specified);
            const given: CssValue | undefined = widthList === undefined ? undefined : this.decorations.valueFor(widthList, gap, gaps);
            const width: number = given === undefined ? 3 : (given.kind === "ident" ? (RULE_WIDTHS.get(given.lower) ?? 3) : this.sizes.pixels(given, 0));
            if (line === "none" || line === "hidden" || width <= 0) {
                continue;
            }
            const named: CssValue | undefined = colorList === undefined ? undefined : this.decorations.valueFor(colorList, gap, gaps);
            const color: CssValue | undefined = named === undefined || (named.kind === "ident" && named.lower === "currentcolor") ? style.values["color"] : named;
            const area: readonly [number, number, number, number] = rows ? this.sizes.mapped(inner, block + capStart, inline - width / 2, extent - capStart - capEnd, width)
                : this.sizes.mapped(inner, inline - width / 2, block + capStart, width, extent - capStart - capEnd);
            const along: boolean = vertical !== rows;
            const widths: PhysicalSides = along ? [width, 0, 0, 0] : [0, 0, 0, width];
            const styles: ReadonlyArray<string> = along ? [line, "none", "none", "none"] : ["none", "none", "none", line];
            this.borders.paint({ x: area[0], y: area[1], width: area[2], height: area[3] }, widths, styles, [color, color, color, color], style, pdf);
        }
    }

    private inset(value: CssValue | undefined, crossing: number, junction: boolean, rule: number): number {
        // CSS Gaps 1 §3.3: a percentage refers to the crossing gap width, and at a junction overlap-join reaches into the junction by half
        // that width plus half the crossing rule; at a cap it is 0.
        if (value === undefined) {
            return 0;
        }
        if (value.kind === "ident") {
            return value.lower === "overlap-join" && junction ? -(crossing / 2 + rule / 2) : 0;
        }
        return value.kind === "percentage" ? value.value * crossing / 100 : this.sizes.pixels(value, 0);
    }

    formulaShapes(fragment: BoxFragment, transform: Transform, pdf: PdfPage, drawing: BoxContent, area: Box): void {
        const saved: readonly [BoxContent | undefined, Rectangle] = [this.drawing, this.reach];
        this.drawing = drawing;
        this.reach = { x: area[0], y: area[1], width: area[2], height: area[3] };
        try {
            this.textShapes(fragment, transform, this.sizes.frame(fragment.box.style), pdf);
        } finally {
            this.restoreContent(saved[0], this.collected);
            this.reach = saved[1];
        }
    }

    private textShapes(fragment: BoxFragment, transform: Transform, frame: number, form: PdfPage): void {
        // CSS Backgrounds 4 §2.8: the text "in the element and its in-flow and floated descendants", with their decorations.
        const walk: (box: BoxFragment, outer: Transform, frame: number, decorators: ReadonlyArray<ComputedStyle>, target: PdfPage) => void =
            (box: BoxFragment, outer: Transform, frame: number, decorators: ReadonlyArray<ComputedStyle>, form: PdfPage): void => {
                if (box.box.replaced) {
                    if (box.box.display.inner === "math" && !HIDDEN.has(this.keyword(box.box.style.values["visibility"]))) {
                        this.images.paint(box, outer, frame, form, undefined, true);
                    }
                    return;
                }
                const inner: Transform = this.sizes.compose(outer, this.sizes.inside(box, frame));
                const own: number = this.sizes.frame(box.box.style);
                const decorating: ReadonlyArray<ComputedStyle> = this.decorated(decorators, box.box.style);
                if (this.drawing !== undefined && !HIDDEN.has(this.keyword(box.box.style.values["visibility"]))) {
                    this.drawing.shapes(box, inner, form);
                }
                for (const child of box.textClip === undefined ? this.contents(box) : [box.textClip]) {
                    if (child.kind === "box") {
                        if (this.isInFlow(child.box) && !this.veiled(child)) {
                            this.transformedShapes(child, inner, form, (target: PdfPage) => walk(child, inner, own, decorating, target));
                        }
                        continue;
                    }
                    const local: Transform = this.lineTransform(inner, child);
                    const lineShapes: (into: PdfPage) => void = (into: PdfPage): void => {
                        for (const piece of child.pieces) {
                            if (piece.kind === "text") {
                                this.text.shapes(child, piece, inner, decorating, into);
                            } else if (this.isInFlow(piece.box) && !this.displays.isInlineBox(piece.box.display) && !this.veiled(piece)) {
                                this.transformedShapes(piece, local, into, (target: PdfPage) => walk(piece, local, own, [], target));
                            }
                        }
                    };
                    if (child.fade === undefined) {
                        lineShapes(form);
                    } else {
                        this.faded(child, inner, form, lineShapes);
                    }
                }
            };
        walk(fragment, transform, frame, [], form);
    }

    private contents(fragment: BoxFragment): ReadonlyArray<BoxFragment | LineFragment> {
        // The image of a replaced box paints what is laid out in it, so painting it with the page would paint it twice.
        return fragment.box.replaced || fragment.children === undefined ? NO_CHILDREN : fragment.children;
    }

    private isInFlow(box: ElementBox): boolean {
        const position: string = this.keyword(box.style.values["position"]);
        return position !== "absolute" && position !== "fixed" && box.placement !== "running" && box.placement !== "footnote" && box.placement !== "page-float";
    }

    private transformedShapes(fragment: BoxFragment, outer: Transform, form: PdfPage, draw: (target: PdfPage) => void): void {
        const matrix: Matrix4 | undefined = this.matrixOf(fragment, outer, undefined);
        if (matrix === undefined) {
            draw(form);
            return;
        }
        const flat: Matrix | null | undefined = this.geometry.flatten(matrix);
        const homography: Homography = this.geometry.homography(matrix);
        const inverse: Homography | undefined = this.geometry.invertHomography(homography);
        if (flat === null || inverse === undefined) {
            return;
        }
        if (flat !== undefined) {
            form.content.save();
            form.content.transform(flat[0], flat[1], flat[2], flat[3], flat[4], flat[5]);
            draw(form);
            form.content.restore();
            return;
        }
        const area: Box = [this.reach.x, this.reach.y, this.reach.width, this.reach.height];
        const plane: PdfPage = this.document.startForm(area[2], area[3], false);
        draw(plane);
        this.tiles(form, this.document.finishForm(plane, area, PathGeometry.IDENTITY), homography, inverse, area);
    }

    private anchor(fragment: BoxFragment, rectangle: Rectangle, hidden: boolean): void {
        const page: PdfPage | undefined = this.annotated;
        const box: ElementBox = fragment.box;
        const names: ReadonlyArray<string> | undefined = fragment.resumed === true ? undefined : this.setup.references.destinations(box);
        const shown: Rectangle | undefined = this.placed(rectangle);
        if (shown === undefined) {
            return;
        }
        if (page === undefined) {
            // The links and the destinations of a formula are areas and points of its image, which the page it is drawn on takes from it.
            const collected: Collected | undefined = this.collected;
            const target: string | undefined = box.linkDestination ?? box.linkUri;
            if (collected === undefined) {
                return;
            }
            for (const name of names ?? []) {
                collected.destinations.push([name, shown.x, shown.y]);
            }
            if (!hidden && shown.width > 0 && shown.height > 0 && target !== undefined) {
                collected.links.push([{ x: shown.x, y: shown.y, width: shown.width, height: shown.height }, target, box.linkDestination !== undefined]);
            }
            return;
        }
        for (const name of names ?? []) {
            this.document.addDestination(name, page, (shown.x + this.pageOffset) * POINTS_PER_PIXEL, (shown.y + this.pageOffset) * POINTS_PER_PIXEL);
        }
        if (hidden || shown.width <= 0 || shown.height <= 0 || (box.linkDestination === undefined && box.linkUri === undefined)) {
            return;
        }
        const area: PageRectangle = {
            x: (shown.x + this.pageOffset) * POINTS_PER_PIXEL, y: (shown.y + this.pageOffset) * POINTS_PER_PIXEL,
            width: shown.width * POINTS_PER_PIXEL, height: shown.height * POINTS_PER_PIXEL
        };
        page.rank = this.readingRanks.get(fragment) ?? this.readingRanks.size;
        if (box.linkDestination !== undefined) {
            this.document.linkToDestination(page, area, box.linkDestination);
        } else if (box.linkUri !== undefined) {
            this.document.linkToUri(page, area, box.linkUri);
        }
    }

    private placed(rectangle: Rectangle): Rectangle | undefined {
        // Where a rectangle of the local plane lies on the page: the box of what its corners go to under the transforms in force,
        // which is nothing for a plane that is not seen.
        if (this.lens === undefined) {
            return rectangle;
        }
        let box: Box | undefined;
        const outline: SvgPath = this.geometry.rectangle(rectangle.x, rectangle.y, rectangle.width, rectangle.height, 0, 0);
        for (const polygon of this.geometry.projected(outline, this.lens, 1)) {
            for (const point of polygon) {
                box = this.geometry.union(box, [point[0], point[1], 0, 0]);
            }
        }
        return box === undefined ? undefined : { x: box[0], y: box[1], width: box[2], height: box[3] };
    }

    private linked(marks: ImageMarks): void {
        // The links and the destinations inside an image, such as those of a formula, are areas and points of the page where the image is drawn.
        const page: PdfPage | undefined = this.annotated;
        for (const [name, x, y] of marks.destinations) {
            const shown: Rectangle | undefined = this.placed({ x, y, width: 0, height: 0 });
            if (shown === undefined) {
                continue;
            }
            if (page === undefined) {
                this.collected?.destinations.push([name, shown.x, shown.y]);
            } else {
                this.document.addDestination(name, page, (shown.x + this.pageOffset) * POINTS_PER_PIXEL, (shown.y + this.pageOffset) * POINTS_PER_PIXEL);
            }
        }
        for (const [rectangle, name, internal] of marks.links) {
            const shown: Rectangle | undefined = this.placed({ x: rectangle.x, y: rectangle.y, width: rectangle.width, height: rectangle.height });
            if (shown === undefined) {
                continue;
            }
            if (page === undefined) {
                this.collected?.links.push([{ x: shown.x, y: shown.y, width: shown.width, height: shown.height }, name, internal]);
                continue;
            }
            const area: PageRectangle = {
                x: (shown.x + this.pageOffset) * POINTS_PER_PIXEL, y: (shown.y + this.pageOffset) * POINTS_PER_PIXEL,
                width: shown.width * POINTS_PER_PIXEL, height: shown.height * POINTS_PER_PIXEL
            };
            if (internal) {
                this.document.linkToDestination(page, area, name);
            } else {
                this.document.linkToUri(page, area, name);
            }
        }
    }

    private edges(fragment: BoxFragment): readonly [PhysicalSides, PhysicalSides] {
        // The sides of a fragment are those of its own writing mode, whatever the frame of its container.
        const own: number = this.sizes.frame(fragment.box.style);
        const borders: [number, number, number, number] = [0, 0, 0, 0];
        const padding: [number, number, number, number] = [0, 0, 0, 0];
        for (let side: number = 0; side < 4; side++) {
            const physical: number = this.sizes.physicalSide(own, side);
            borders[physical] = fragment.border === undefined ? 0 : fragment.border[side];
            padding[physical] = fragment.padding === undefined ? 0 : fragment.padding[side];
        }
        return [borders, padding];
    }

    private collapsed(edges: CollapsedBorders, rectangle: Rectangle, frame: number, pdf: PdfPage): void {
        // CSS 2 §17.6.2: "Borders are centered on the grid lines between the cells", each with the width, style and color of
        // the border that won the conflict; a cell paints the lines before it, and those after it at the end of the grid.
        const sources: ReadonlyArray<EdgeSource | undefined> = [edges.blockStart, edges.inlineEnd, edges.blockEnd, edges.inlineStart];
        const physical: Array<EdgeSource | undefined> = [undefined, undefined, undefined, undefined];
        for (let side: number = 0; side < 4; side++) {
            physical[this.sizes.physicalSide(frame, side)] = sources[side];
        }
        const width: (source?: EdgeSource) => number = (source?: EdgeSource): number => source === undefined ? 0 : this.sizes.border(source[0].style, source[1]);
        const painted: ReadonlyArray<boolean> = [true, edges.lastInline === true, edges.lastBlock === true, true];
        const owned: Array<boolean> = [false, false, false, false];
        for (let side: number = 0; side < 4; side++) {
            owned[this.sizes.physicalSide(frame, side)] = painted[side];
        }
        const right: number = rectangle.x + rectangle.width;
        const bottom: number = rectangle.y + rectangle.height;
        for (let side: number = 0; side < 4; side++) {
            const source: EdgeSource | undefined = physical[side];
            const size: number = width(source);
            if (source === undefined || size <= 0 || !owned[side]) {
                continue;
            }
            // The line runs past the corners by half the width of the lines that cross it, so that the corners are covered.
            const across: boolean = side === 0 || side === 2;
            const before: number = width(physical[across ? 3 : 0]) / 2;
            const after: number = width(physical[across ? 1 : 2]) / 2;
            const line: number = side === 0 ? rectangle.y : (side === 1 ? right : (side === 2 ? bottom : rectangle.x));
            const band: Rectangle = across ? { x: rectangle.x - before, y: line - size / 2, width: rectangle.width + before + after, height: size }
                : { x: line - size / 2, y: rectangle.y - before, width: size, height: rectangle.height + before + after };
            const widths: [number, number, number, number] = [0, 0, 0, 0];
            widths[side] = size;
            const lineStyle: string = this.sizes.borderStyle(source[0].style, source[1]);
            // CSS Backgrounds 3 §3.2: inset is "Treated as ridge in the collapsing border model", and outset as groove.
            const shown: string = lineStyle === "inset" ? "ridge" : (lineStyle === "outset" ? "groove" : lineStyle);
            const styles: Array<string> = ["none", "none", "none", "none"];
            styles[side] = shown;
            const colors: Array<CssValue | undefined> = [undefined, undefined, undefined, undefined];
            colors[side] = source[0].style.values["border-" + SIDE_NAMES[source[1]] + "-color"];
            this.borders.paint(band, widths, styles, colors, source[0].style, pdf);
        }
    }

    private corners(style: ComputedStyle, rectangle: Rectangle, box?: ElementBox): Corners {
        // CSS Borders 4 §7.1: with a border-shape the radii are 0. §3.4: they have no effect on tables and cells with collapsed borders.
        if (BorderShapePainter.shaped(style) || (box !== undefined && (box.display.internal === "table-cell"
            || (box.display.internal === undefined && box.display.inner === "table")) && this.keyword(style.values["border-collapse"]) === "collapse")) {
            return CornerContour.NONE;
        }
        const shapes: CornerShapes = [this.cornerShape(style, 0), this.cornerShape(style, 1), this.cornerShape(style, 2), this.cornerShape(style, 3)];
        const radii: CornerRadii = this.radii(style, rectangle, shapes);
        return radii.every((radius: number) => radius === 0) ? CornerContour.NONE : { radii, shapes };
    }

    private cornerShape(style: ComputedStyle, corner: number): number {
        // CSS Borders 4 §3.7: the superellipse parameter of a <corner-shape-value>.
        const value: CssValue | undefined = style.values[SHAPE_PROPERTIES[corner]];
        const given: CssValue | undefined = value?.kind === "function" ? value.args[0] : value;
        if (given?.kind === "number") {
            return given.value;
        }
        return given?.kind === "ident" ? (CORNER_SHAPES.get(given.lower) ?? 1) : 1;
    }

    private radii(style: ComputedStyle, rectangle: Rectangle, shapes: CornerShapes): CornerRadii {
        // CSS Borders 4 §3.9.5: all radii are multiplied by the smaller of the factor for the curves of a side that would overlap
        // (§3.3) and the factor for concave opposite corners.
        const radii: Array<number> = [];
        for (const property of RADII) {
            const value: CssValue | undefined = style.values[property];
            const items: ReadonlyArray<CssValue> = value === undefined ? [] : (value.kind === "list" ? value.items : [value]);
            const first: CssValue | undefined = items[0];
            const second: CssValue | undefined = items[1] ?? first;
            radii.push(first === undefined ? 0 : Math.max(0, this.sizes.pixels(first, rectangle.width)), second === undefined ? 0 : Math.max(0, this.sizes.pixels(second, rectangle.height)));
        }
        const sums: ReadonlyArray<readonly [number, number]> = [
            [radii[0] + radii[2], rectangle.width], [radii[3] + radii[5], rectangle.height], [radii[4] + radii[6], rectangle.width], [radii[1] + radii[7], rectangle.height]
        ];
        let factor: number = CornerContour.oppositeScale(rectangle.width, rectangle.height,
            [radii[0], radii[1], radii[2], radii[3], radii[4], radii[5], radii[6], radii[7]], shapes);
        for (const [sum, length] of sums) {
            factor = sum > 0 ? Math.min(factor, length / sum) : factor;
        }
        return [radii[0] * factor, radii[1] * factor, radii[2] * factor, radii[3] * factor, radii[4] * factor, radii[5] * factor, radii[6] * factor, radii[7] * factor];
    }

    private isPositioned(box: ElementBox): boolean {
        const position: string = this.keyword(box.style.values["position"]);
        return position !== "none" && position !== "static";
    }

    private isLayered(box: ElementBox): boolean {
        // A box that is painted from its own layer: a positioned one, or one that makes a stacking context by its effects.
        return this.isPositioned(box) || this.stacks(box);
    }

    private stacks(box: ElementBox): boolean {
        // Compositing 1 §3.1, CSS Transforms 1 §3, CSS Masking 1 §5.1, §7.1, §8.1, CSS Containment 2 §3.2 and §3.4, CSS Will Change 1 §2, and MathML Core
        // §3.1.4: "A MathML element with computed style display: block math or display: inline math generates a new stacking context."
        const values: Readonly<Record<string, CssValue>> = box.style.values;
        return (box.display.inner === "math" && box.display.internal === undefined) || this.grouping(box.style) !== undefined
            || ["filter", "backdrop-filter", "clip-path", "mask-image", "mask-border-source"].some((property: string) => !PagePainter.isNone(values[property]))
            || (this.displays.isTransformable(box.display, box.replaced) && this.displays.isTransforming(values))
            || (this.displays.containment(values, box.display, box.replaced) & (DisplayTypes.LAYOUT_CONTAINMENT | DisplayTypes.PAINT_CONTAINMENT)) !== 0
            || this.displays.changesStacking(values, box.display, box.replaced, this.isPositioned(box));
    }

    private grouping(style: ComputedStyle): Grouping | undefined {
        // Compositing 1 §3.1 and CSS Color 4 §3.2: opacity below 1, a blend mode other than normal and isolation make a stacking
        // context whose contents are one group, composited as a whole with its alpha and blend mode.
        const values: Readonly<Record<string, CssValue>> = style.values;
        const opacity: CssValue | undefined = values["opacity"];
        const alpha: number = opacity === undefined ? 1 : (opacity.kind === "number" ? opacity.value : (opacity.kind === "percentage" ? opacity.value / 100 : 1));
        const blend: string = BackgroundPainter.BLEND_MODES.get(this.keyword(values["mix-blend-mode"])) ?? "Normal";
        const isolated: boolean = this.keyword(values["isolation"]) === "isolate";
        return alpha < 1 || blend !== "Normal" || isolated ? { alpha: Math.min(1, Math.max(0, alpha)), blend } : undefined;
    }

    private zIndex(box: ElementBox): number | undefined {
        // CSS 2 §9.9.1: a positioned box with an integer z-index establishes a stacking context, and with auto it does not; CSS Position 3 §2:
        // "Fixed and sticky positioned boxes nonetheless form a stacking context", at level 0.
        const value: CssValue | undefined = box.style.values["z-index"];
        if (value !== undefined && value.kind === "number") {
            return value.value;
        }
        const position: string = this.keyword(box.style.values["position"]);
        return position === "fixed" || position === "sticky" ? 0 : undefined;
    }

    private static isNone(value?: CssValue): boolean {
        if (value === undefined) {
            return true;
        }
        const items: ReadonlyArray<CssValue> = value.kind === "list" ? value.items : [value];
        return items.every((item: CssValue) => item.kind === "ident" && item.lower === "none");
    }

    private keyword(value?: CssValue): string {
        return value !== undefined && value.kind === "ident" ? value.lower : "none";
    }
}
