/*******************************************************************************
 * Copyright (c) 2026 Maxprograms.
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
import type { OutlineBounds } from "../fonts/CompactOutlines.js";
import { GlyphOutlines } from "../fonts/GlyphOutlines.js";
import type { ImageFormats } from "../images/ImageFormats.js";
import type { FontInstance } from "../fonts/Typeface.js";
import type { Matrix, PathData, StrokeStyle } from "../geometry/PathGeometry.js";
import { PathGeometry } from "../geometry/PathGeometry.js";
import type { ShadowMask } from "../geometry/ShadowRaster.js";
import { ShadowRaster } from "../geometry/ShadowRaster.js";
import type { Transform } from "../layout/BoxSizes.js";
import { BoxSizes } from "../layout/BoxSizes.js";
import type { BoxFragment, LineFragment, TextPiece } from "../layout/Fragment.js";
import { PieceSpans } from "../layout/PieceSpans.js";
import type { Combination, ElementBox, GlyphRun, Hyphen,InlineSequence, InlineText, TextRun } from "../pdf/BoxTree.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import type { FontMetrics } from "../pdf/FontMetrics.js";
import type { Rectangle, Size } from "../pdf/PageCanvas.js";
import { EmphasisMarks } from "../pdf/EmphasisMarks.js";
import type { EmphasisStyle } from "../pdf/EmphasisMarks.js";
import { VerticalOrientation } from "../pdf/VerticalOrientation.js";
import { PdfColorSpaces } from "../writer/PdfColorSpaces.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { FontResource, FontRun, PdfFont } from "../writer/PdfFont.js";
import type { PdfFonts } from "../writer/PdfFonts.js";
import type { ImageResource, PdfPage } from "../writer/PdfPage.js";
import { PdfSyntax } from "../writer/PdfSyntax.js";
import type { PaletteRule } from "./ColorGlyphPainter.js";
import { ColorGlyphPainter } from "./ColorGlyphPainter.js";
import type { ColorOutput } from "./ColorOutput.js";
import type { Interval } from "./DecorationSkipping.js";
import { DecorationSkipping } from "./DecorationSkipping.js";
import type { ImagePainter, TileLayer } from "./ImagePainter.js";

type Values = Readonly<Record<string, CssValue>>;

type Box = readonly [number, number, number, number];

type SingleGlyph = { font: FontInstance; size: number; glyph: number; text: string; inline: number; baseline: number; advance: number };

interface PlacedGlyph {
    x: number;
    y: number;
    glyph: number;
    text: string;
    font: FontInstance;
    size: number;
    hyphen?: boolean;
    cluster?: number;
    actual?: string;
    alone?: boolean;
}

type Locator = (pen: number, glyph: number, offsetX: number, offsetY: number) => readonly [number, number];

interface Frame {
    at: Locator;
    alone: boolean;
}

interface Placement {
    glyphs: Array<PlacedGlyph>;
    matrix?: Transform;
    marks?: Array<readonly [number, number]>;
}

interface Shadow {
    x: number;
    y: number;
    blur: number;
    spread: number;
    color: CssValue | undefined;
    inset: boolean;
}

interface Composition {
    width: number;
    offsets: Map<number, number>;
}

interface Span {
    left: number;
    right: number;
    baseline: number;
    run: TextRun;
    ideal: number;
}

interface LineBoxes {
    inlines: Map<ElementBox, readonly [number, number]>;
    atomics: Map<ElementBox, number>;
}

interface InkShapes {
    outlines: Array<PathData>;
    boxes: Array<PathData>;
}

interface Glyphed {
    left: number;
    right: number;
    position: number;
    style: ComputedStyle;
}

const EVERYWHERE: ReadonlyArray<Interval> = [[Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]];
const UNITS: number = 1000;
const TOLERANCE: number = 0.001;
const HIDDEN: ReadonlySet<string> = new Set<string>(["hidden", "collapse", "force-hidden"]);
const DASH: number = 3;
const DECORATION: string = "text-decoration-";
const EMPHASIS: string = "text-emphasis-";
const MATCH_TEXT: string = "match-text";
const SOFT_HYPHEN: string = "\u00AD";
const SPAN: string = "Span";
const HYPHEN_SPAN: number = -1;
const FILL: number = 0;
const STROKE: number = 1;
const FILL_STROKE: number = 2;
const SHADOW_SCALE: number = 2;
const INVISIBLE: number = 3;
const CLIP: number = 7;
const CAPS: Readonly<Record<string, number>> = { "butt": 0, "round": 1, "square": 2 };
const MITER_JOIN: number = 0;
const ROUND_JOIN: number = 1;
const BEVEL_JOIN: number = 2;
const MITER_LIMIT: number = 4;
const FLATNESS: number = 0.05;
const KAPPA: number = 4 / 3 * (Math.SQRT2 - 1);
const CLOCKWISE: Transform = [0, 1, -1, 0, 0, 0];
const COUNTERCLOCKWISE: Transform = [0, -1, 1, 0, 0, 0];
const OPAQUE_BLACK: CssValue = { kind: "ident", name: "black", lower: "black" };

export class TextPainter {

    painter?: ImagePainter;
    areaOf?: (fragment: BoxFragment, transform: Transform, box: string, line: LineFragment | undefined, mode: string) => Rectangle;
    textOf?: (fragment: BoxFragment, transform: Transform, frame: number, line: LineFragment | undefined, stroked: boolean, mode: string) => Rectangle | undefined;
    layered?: (box: ElementBox) => boolean;
    enclosingFragments: ReadonlyArray<BoxFragment> = [];
    enclosingTransforms: ReadonlyArray<Transform> = [];
    enclosingFrames: ReadonlyArray<number> = [];
    initial: Box = [0, 0, 0, 0];
    base: Matrix = PathGeometry.IDENTITY;
    private placedLine: LineFragment | undefined;
    private placedPiece: TextPiece | undefined;
    private placedTransform: Transform = [1, 0, 0, 1, 0, 0];
    private placedIndex: number = 0;
    private placedTurn: number = 0;

    private readonly document: PdfDocument;
    private readonly fonts: PdfFonts;
    private readonly colors: ColorOutput;
    private readonly sizes: BoxSizes;
    private readonly metrics: FontMetrics;
    private readonly viewport: Size;
    private readonly syntax: PdfSyntax = new PdfSyntax();
    private clusters: number = 0;
    private readonly orientation: VerticalOrientation = new VerticalOrientation();
    private readonly emphasis: EmphasisMarks = new EmphasisMarks();
    private readonly spans: PieceSpans = new PieceSpans();
    private readonly raster: ShadowRaster = new ShadowRaster();
    private readonly images: ImageFormats;
    private collected?: Array<PathData>;
    private readonly graphemes: Intl.Segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    private readonly compositions: WeakMap<Combination, Composition> = new WeakMap<Combination, Composition>();
    private readonly outlines: GlyphOutlines = new GlyphOutlines();
    private readonly geometry: PathGeometry = new PathGeometry();
    private readonly colorGlyphs: ColorGlyphPainter;
    private readonly chains: WeakMap<InlineSequence, Array<ReadonlyArray<ComputedStyle> | undefined>> = new WeakMap<InlineSequence, Array<ReadonlyArray<ComputedStyle> | undefined>>();
    private readonly shiftParents: WeakMap<InlineSequence, Array<ComputedStyle | undefined>> = new WeakMap<InlineSequence, Array<ComputedStyle | undefined>>();
    private readonly veils: WeakMap<InlineSequence, Array<boolean>> = new WeakMap<InlineSequence, Array<boolean>>();
    private readonly lineBoxes: WeakMap<InlineSequence, LineBoxes> = new WeakMap<InlineSequence, LineBoxes>();
    private readonly skipping: DecorationSkipping = new DecorationSkipping();

    constructor(document: PdfDocument, colors: ColorOutput, sizes: BoxSizes, metrics: FontMetrics, viewport: Size, palettes: ReadonlyArray<PaletteRule>, images: ImageFormats) {
        this.document = document;
        this.fonts = document.fonts;
        this.colors = colors;
        this.sizes = sizes;
        this.metrics = metrics;
        this.viewport = viewport;
        this.images = images;
        this.colorGlyphs = new ColorGlyphPainter(document, colors, metrics, palettes, images);
    }

    runs(line: LineFragment, texts: ReadonlyArray<TextPiece>, runs: ReadonlyArray<TextPiece>, transform: Transform, decorators: ReadonlyArray<ComputedStyle>, pdf: PdfPage): void {
        // CSS Text Decoration 4 §5.1: the underlines and overlines of the runs between two boxes of the line, under their text.
        if (runs.length === 0) {
            return;
        }
        // §4: outer shadows are the bottommost layer, "between the element's border/background and the text and text decoration".
        for (const piece of runs) {
            this.shadows(line, texts, piece, transform, decorators, pdf, false);
        }
        this.decorate(line, texts, runs, transform, decorators, pdf, false);
        for (const piece of runs) {
            this.paint(line, piece, transform, pdf);
        }
    }

    innerShadows(line: LineFragment, texts: ReadonlyArray<TextPiece>, shown: ReadonlyArray<TextPiece>, transform: Transform, decorators: ReadonlyArray<ComputedStyle>,
        pdf: PdfPage): void {
        // §4: "Inner text shadows must be painted over the text and its decorations", so after the line-throughs, which §5.1 paints over the text.
        for (const piece of shown) {
            this.shadows(line, texts, piece, transform, decorators, pdf, true);
        }
    }

    private shadowsOf(style: ComputedStyle): Array<Shadow> {
        // CSS Text Decoration 4 §4: the values are those of box-shadow, which are two to four lengths, a color and inset.
        const layers: Array<Shadow> = [];
        const value: CssValue | undefined = style.values["text-shadow"];
        if (this.isNone(value)) {
            return layers;
        }
        for (const layer of this.items(value)) {
            const lengths: Array<number> = [];
            let color: CssValue | undefined;
            let inset: boolean = false;
            for (const part of layer.kind === "list" ? layer.items : [layer]) {
                if (part.kind === "ident" && part.lower === "inset") {
                    inset = true;
                } else if (part.kind === "length" || part.kind === "dimension" || part.kind === "number" || part.kind === "calc" || part.kind === "percentage") {
                    lengths.push(this.sizes.pixels(part, this.metrics.fontSize(style.values)));
                } else {
                    color = part;
                }
            }
            if (lengths.length >= 2) {
                layers.push({ x: lengths[0], y: lengths[1], blur: Math.max(0, lengths[2] ?? 0), spread: Math.max(0, lengths[3] ?? 0), color, inset });
            }
        }
        return layers;
    }

    private shadows(line: LineFragment, texts: ReadonlyArray<TextPiece>, piece: TextPiece, transform: Transform, decorators: ReadonlyArray<ComputedStyle>, pdf: PdfPage, inner: boolean): void {
        // §4: "Each layer shadows the element's text and all its text decorations (composited together)" and "the first shadow is on
        // top", so the layers are painted from the last to the first.
        const text: InlineText = line.sequence.text as InlineText;
        const item: number = this.itemAt(line.sequence, text, text.clusters[piece.from]);
        const style: ComputedStyle = line.sequence.items[item].node.style;
        const layers: Array<Shadow> = this.shadowsOf(style).filter((shadow: Shadow) => shadow.inset === inner);
        if (layers.length === 0 || this.itemHidden(line.sequence, item)) {
            return;
        }
        const placement: Placement = this.pieceGlyphs(line, piece, transform);
        const turn: number = this.turn(line.sequence.style.values);
        this.collected = [];
        this.decorate(line, texts, [piece], transform, decorators, pdf, false);
        this.decorate(line, texts, [piece], transform, decorators, pdf, true);
        const decorations: Array<PathData> = this.collected.map((path: PathData): PathData => this.mapPath(path, (point: readonly [number, number]) => turn === 0 ? point : this.global(turn, point)));
        delete this.collected;
        const matrix: Transform | undefined = placement.matrix;
        const outlines: Array<PathData> | undefined = this.glyphShapes(placement.glyphs);
        const glyphs: Array<PathData> | undefined = outlines === undefined || matrix === undefined ? outlines : outlines.map((outline: PathData): PathData =>
            this.mapPath(outline, (point: readonly [number, number]) => [matrix[0] * point[0] + matrix[2] * point[1] + matrix[4], matrix[1] * point[0] + matrix[3] * point[1] + matrix[5]]));
        for (let index: number = layers.length - 1; index >= 0; index--) {
            pdf.content.save();
            this.shadow(layers[index], style, placement, glyphs, decorations, pdf);
            pdf.content.restore();
        }
    }

    private mapPath(path: PathData, change: (point: readonly [number, number]) => readonly [number, number]): PathData {
        const points: Array<number> = [];
        for (let index: number = 0; index < path.points.length; index += 2) {
            const point: readonly [number, number] = change([path.points[index], path.points[index + 1]]);
            points.push(point[0], point[1]);
        }
        return { verbs: path.verbs, points };
    }

    private shadow(shadow: Shadow, style: ComputedStyle, placement: Placement, glyphs: ReadonlyArray<PathData> | undefined, decorations: ReadonlyArray<PathData>,
        pdf: PdfPage): void {
        const color: CssValue | undefined = shadow.color === undefined || (shadow.color.kind === "ident" && shadow.color.lower === "currentcolor") ? style.values["color"] : shadow.color;
        if (glyphs === undefined) {
            // A standard font has no outlines, so the viewer draws its glyphs: the shadow is the viewer's glyphs and the shapes of the
            // decorations drawn together, as one group for a sharp outer shadow and in one soft mask for a blur or an inner shadow.
            if (shadow.blur > 0 || shadow.inset) {
                this.viewerShadow(shadow, color, style, placement, decorations, pdf);
            } else {
                this.viewerFill(shadow, color, style, placement, decorations, pdf);
            }
            return;
        }
        this.rasterShadow([...glyphs, ...decorations], shadow, color, style, pdf);
    }

    private rasterShadow(shapes: ReadonlyArray<PathData>, shadow: Shadow, color: CssValue | undefined, style: ComputedStyle, pdf: PdfPage): void {
        if (shapes.length === 0) {
            return;
        }
        const shifted: (path: PathData) => PathData = (path: PathData): PathData => this.mapPath(path, (point: readonly [number, number]) => [point[0] + shadow.x, point[1] + shadow.y]);
        if (shadow.blur === 0 && !shadow.inset) {
            this.fillPaths(shapes.map(shifted), shadow.spread, color, style, pdf);
            return;
        }
        const extent: Box | undefined = this.pathsInk(shapes);
        const mask: ShadowMask | undefined = this.raster.mask(shapes.map(shifted), shadow.spread, shadow.blur / 2, SHADOW_SCALE, extent ?? [0, 0, 0, 0],
            shadow.inset, shadow.inset);
        if (mask === undefined) {
            return;
        }
        this.maskedFill(mask, shadow.inset ? shapes : undefined, color, style, pdf);
    }

    private viewerFill(shadow: Shadow, color: CssValue | undefined, style: ComputedStyle, placement: Placement, decorations: ReadonlyArray<PathData>, pdf: PdfPage): void {
        // The glyphs and the decorations moved by the offsets, in the color of the shadow; ISO 32000-2 §11.6.4.3 NOTE 2: an alpha
        // compounds where fills overlap, so a translucent shadow is one group that takes the alpha once.
        if (placement.glyphs.length === 0 && decorations.length === 0) {
            return;
        }
        const alpha: number = this.colors.color(color, style)?.[2] ?? 0;
        if (alpha > 0 && alpha < 1) {
            const area: Box = this.viewerArea(placement, decorations, shadow, 0);
            const form: PdfPage = this.document.startForm(area[2], area[3], false);
            if (this.colors.solid(color, style, form, false) && (shadow.spread <= 0 || this.colors.solid(color, style, form, true))) {
                form.content.transform(1, 0, 0, 1, shadow.x, shadow.y);
                this.viewerShape(placement, decorations, shadow.spread, form);
            }
            pdf.content.graphicsState(pdf.useState(alpha, 1, "Normal"));
            pdf.content.paintXObject(pdf.useImage(this.document.finishForm(form, area, PathGeometry.IDENTITY)));
            return;
        }
        if (this.colors.fill(color, style, pdf, 1) && (shadow.spread <= 0 || this.colors.stroke(color, style, pdf, 1))) {
            pdf.content.transform(1, 0, 0, 1, shadow.x, shadow.y);
            this.viewerShape(placement, decorations, shadow.spread, pdf);
        }
    }

    private viewerShadow(shadow: Shadow, color: CssValue | undefined, style: ComputedStyle, placement: Placement, decorations: ReadonlyArray<PathData>, pdf: PdfPage): void {
        // The luminosity of the mask is the alpha of the shadow: copies of the union of the glyphs and the decorations, moved by the offsets
        // and weighted as a Gaussian is, screened so that their weights add up.
        if (placement.glyphs.length === 0 && decorations.length === 0) {
            return;
        }
        const deviation: number = shadow.blur / 2;
        const area: Box = this.viewerArea(placement, decorations, shadow, deviation);
        const mask: PdfPage = this.document.startForm(area[2], area[3], false);
        let copy: ImageResource;
        if (shadow.inset) {
            // §4: an inner shadow is cast by the canvas "as if the text were cut and dropped below": the union is white, and each copy
            // of the union eroded by the spread takes its weight out of it, so that the shadow is where the moved text is not.
            mask.content.fillSpace(mask.useColorSpace(PdfColorSpaces.GRAY));
            mask.content.fillColor([1]);
            this.viewerShape(placement, decorations, 0, mask);
            copy = this.holeForm(placement, decorations, shadow.spread, area);
        } else {
            copy = this.unionForm(placement, decorations, shadow.spread, area, false);
        }
        for (const [x, y, weight] of this.copies(deviation)) {
            mask.content.save();
            mask.content.graphicsState(mask.useState(weight, weight, shadow.inset ? "Normal" : "Screen"));
            mask.content.transform(1, 0, 0, 1, shadow.x + x, shadow.y + y);
            mask.content.paintXObject(mask.useImage(copy));
            mask.content.restore();
        }
        pdf.content.save();
        this.document.applyMask(pdf, mask, area, true, PdfColorSpaces.GRAY);
        if (this.colors.fill(color, style, pdf, 1)) {
            pdf.content.rectangle(area[0], area[1], area[2], area[3]);
            pdf.content.fill(false);
        }
        pdf.content.restore();
    }

    private viewerShape(placement: Placement, decorations: ReadonlyArray<PathData>, spread: number, target: PdfPage): void {
        // §4: the spread is an outset "from any point of the glyph outline", which only the viewer's stroke of its own glyphs can draw.
        if (spread > 0) {
            target.content.lineWidth(2 * spread);
            target.content.lineCap(1);
            target.content.lineJoin(ROUND_JOIN);
        }
        if (placement.glyphs.length > 0) {
            target.content.save();
            if (placement.matrix !== undefined) {
                this.concatenate(placement.matrix, target);
            }
            this.show(placement.glyphs, target, spread > 0 ? FILL_STROKE : FILL, true);
            target.content.restore();
        }
        this.drawPaths(decorations, spread, target);
    }

    private unionForm(placement: Placement, decorations: ReadonlyArray<PathData>, spread: number, area: Box, dark: boolean): ImageResource {
        // The glyphs and the decorations in white, in a group of their own so that where they overlap they are white once; on black, a
        // copy of the group covers what it moves over.
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        form.content.fillSpace(form.useColorSpace(PdfColorSpaces.GRAY));
        if (dark) {
            form.content.fillColor([0]);
            form.content.rectangle(area[0], area[1], area[2], area[3]);
            form.content.fill(false);
        }
        form.content.fillColor([1]);
        if (spread > 0) {
            form.content.strokeSpace(form.useColorSpace(PdfColorSpaces.GRAY));
            form.content.strokeColor([1]);
        }
        this.viewerShape(placement, decorations, spread, form);
        return this.document.finishForm(form, area, PathGeometry.IDENTITY, PdfColorSpaces.GRAY);
    }

    private holeForm(placement: Placement, decorations: ReadonlyArray<PathData>, spread: number, area: Box): ImageResource {
        // Black where the union eroded by the spread is. A point stays in it when the union holds the disc of the spread around it, so
        // copies of the union on black, moved around that disc, multiply to the eroded union, the soft mask of the black.
        const union: ImageResource = this.unionForm(placement, decorations, 0, area, true);
        const eroded: PdfPage = this.document.startForm(area[2], area[3], false);
        for (const [index, [x, y]] of this.erosion(spread).entries()) {
            eroded.content.save();
            if (index > 0) {
                eroded.content.graphicsState(eroded.useState(1, 1, "Multiply"));
            }
            eroded.content.transform(1, 0, 0, 1, x, y);
            eroded.content.paintXObject(eroded.useImage(union));
            eroded.content.restore();
        }
        const hole: PdfPage = this.document.startForm(area[2], area[3], false);
        this.document.applyMask(hole, eroded, area, true, PdfColorSpaces.GRAY);
        hole.content.fillSpace(hole.useColorSpace(PdfColorSpaces.GRAY));
        hole.content.fillColor([0]);
        hole.content.rectangle(area[0], area[1], area[2], area[3]);
        hole.content.fill(false);
        return this.document.finishForm(hole, area, PathGeometry.IDENTITY, PdfColorSpaces.GRAY);
    }

    private erosion(spread: number): ReadonlyArray<readonly [number, number]> {
        // The center first, which covers the whole area, then two circles of the disc: sixteen points on its edge keep the eroded outline
        // within 2% of the spread, and eight at half the radius find the holes narrower than the disc.
        const points: Array<readonly [number, number]> = [[0, 0]];
        if (spread <= 0) {
            return points;
        }
        for (const [radius, count] of [[spread, 16], [spread / 2, 8]]) {
            for (let step: number = 0; step < count; step++) {
                const angle: number = 2 * Math.PI * step / count;
                points.push([radius * Math.cos(angle), radius * Math.sin(angle)]);
            }
        }
        return points;
    }

    private copies(deviation: number): ReadonlyArray<readonly [number, number, number]> {
        // The text is drawn once for no blur, and otherwise in a center and three rings of eight copies, whose weights follow the
        // Gaussian; screening them adds the weights, and the factor makes a solid area come out nearly opaque.
        if (deviation <= 0) {
            return [[0, 0, 1]];
        }
        const points: Array<[number, number, number]> = [[0, 0, 1]];
        for (const ring of [0.9, 1.8, 2.7]) {
            const radius: number = ring * deviation;
            for (let step: number = 0; step < 8; step++) {
                const angle: number = step * Math.PI / 4;
                points.push([radius * Math.cos(angle), radius * Math.sin(angle), Math.exp(-ring * ring / 2)]);
            }
        }
        const total: number = points.reduce((sum: number, point: [number, number, number]) => sum + point[2], 0);
        return points.map((point: [number, number, number]): readonly [number, number, number] => [point[0], point[1], Math.min(1, 2.2 * point[2] / total)]);
    }

    private viewerArea(placement: Placement, decorations: ReadonlyArray<PathData>, shadow: Shadow, deviation: number): Box {
        // Where the copies can reach on the page: the glyphs with room around them, since the viewer chooses their shapes, through the
        // matrix of their frame, and the decorations, widened by the blur, the spread and the offsets.
        let glyphs: Box | undefined;
        for (const glyph of placement.glyphs) {
            glyphs = this.union(glyphs, [glyph.x - glyph.size, glyph.y - 1.5 * glyph.size, 3 * glyph.size, 2.5 * glyph.size]);
        }
        const shapes: Box = this.union(this.mapped(glyphs, placement.matrix), this.pathsInk(decorations)) ?? [0, 0, 0, 0];
        const reach: number = 3 * deviation + shadow.spread;
        return [shapes[0] - reach - Math.abs(shadow.x), shapes[1] - reach - Math.abs(shadow.y), shapes[2] + 2 * (reach + Math.abs(shadow.x)),
            shapes[3] + 2 * (reach + Math.abs(shadow.y))];
    }

    private pathsInk(paths: ReadonlyArray<PathData>): Box | undefined {
        let left: number = Number.POSITIVE_INFINITY;
        let top: number = Number.POSITIVE_INFINITY;
        let right: number = Number.NEGATIVE_INFINITY;
        let bottom: number = Number.NEGATIVE_INFINITY;
        for (const path of paths) {
            for (let index: number = 0; index < path.points.length; index += 2) {
                left = Math.min(left, path.points[index]);
                right = Math.max(right, path.points[index]);
                top = Math.min(top, path.points[index + 1]);
                bottom = Math.max(bottom, path.points[index + 1]);
            }
        }
        return left > right ? undefined : [left, top, right - left, bottom - top];
    }

    private fillPaths(paths: ReadonlyArray<PathData>, spread: number, color: CssValue | undefined, style: ComputedStyle, pdf: PdfPage): void {
        // Text Decoration 4 §4: the text and its decorations are "composited together", so each shape is filled with its own
        // winding; ISO 32000-2 §11.6.4.3 NOTE 2: an alpha compounds where fills overlap, so a group takes the alpha once.
        if (paths.length === 0) {
            return;
        }
        const alpha: number = this.colors.color(color, style)?.[2] ?? 0;
        const ink: Box | undefined = alpha > 0 && alpha < 1 && (paths.length > 1 || spread > 0) ? this.pathsInk(paths) : undefined;
        if (ink !== undefined) {
            const reach: number = spread + 1;
            const area: Box = [ink[0] - reach, ink[1] - reach, ink[2] + 2 * reach, ink[3] + 2 * reach];
            const form: PdfPage = this.document.startForm(area[2], area[3], false);
            if (this.colors.solid(color, style, form, false) && (spread <= 0 || this.colors.solid(color, style, form, true))) {
                this.drawPaths(paths, spread, form);
            }
            pdf.content.graphicsState(pdf.useState(alpha, 1, "Normal"));
            pdf.content.paintXObject(pdf.useImage(this.document.finishForm(form, area, PathGeometry.IDENTITY)));
            return;
        }
        if (this.colors.fill(color, style, pdf, 1) && (spread <= 0 || this.colors.stroke(color, style, pdf, 1))) {
            this.drawPaths(paths, spread, pdf);
        }
    }

    private drawPaths(paths: ReadonlyArray<PathData>, spread: number, pdf: PdfPage): void {
        for (const path of paths) {
            this.geometry.trace(path, pdf.content);
            pdf.content.fill(false);
        }
        if (spread <= 0) {
            return;
        }
        pdf.content.lineWidth(2 * spread);
        pdf.content.lineCap(1);
        pdf.content.lineJoin(ROUND_JOIN);
        for (const path of paths) {
            this.geometry.trace(path, pdf.content);
            pdf.content.stroke();
        }
    }

    private maskedFill(mask: ShadowMask, within: ReadonlyArray<PathData> | undefined, color: CssValue | undefined, style: ComputedStyle, pdf: PdfPage): void {
        // The alpha of the shadow is a gray image that becomes the soft mask of the fill of its color (ISO 32000-2 §11.6.5.2).
        // An inner shadow is only where the text is: the image is drawn once in the clip of each shape, which makes their union.
        const resource: ImageResource = this.images.write({ width: mask.width, height: mask.height, bits: 8, channels: 1, pixels: mask.pixels }, PdfColorSpaces.GRAY, true);
        const area: Box = [mask.left, mask.top, mask.width / mask.scale, mask.height / mask.scale];
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        for (const shape of within ?? [undefined]) {
            form.content.save();
            if (shape !== undefined) {
                this.geometry.trace(shape, form.content);
                form.content.clip(false);
            }
            form.content.transform(area[2], 0, 0, -area[3], area[0], area[1] + area[3]);
            form.content.paintXObject(form.useImage(resource));
            form.content.restore();
        }
        pdf.content.save();
        this.document.applyMask(pdf, form, area, true, PdfColorSpaces.GRAY);
        if (this.colors.fill(color, style, pdf, 1)) {
            pdf.content.rectangle(area[0], area[1], area[2], area[3]);
            pdf.content.fill(false);
        }
        pdf.content.restore();
    }

    decorate(line: LineFragment, pieces: ReadonlyArray<TextPiece>, shown: ReadonlyArray<TextPiece>, transform: Transform, decorators: ReadonlyArray<ComputedStyle>, pdf: PdfPage | undefined,
        through: boolean, atomic?: BoxFragment): void {
        // CSS Text Decoration 4 §2.9: each decorating box has "a single thickness and position on each line", so all the text
        // of the line counts for the position, while only the runs given as shown, or the atomic inline given, are decorated now.
        const text: InlineText = line.sequence.text as InlineText;
        const boxes: LineBoxes = this.boxesOf(line.sequence);
        if (atomic !== undefined ? !boxes.atomics.has(atomic.box) : shown.length === 0 && pieces.length > 0) {
            return;
        }
        const owners: Map<ComputedStyle, Array<Span>> = new Map<ComputedStyle, Array<Span>>();
        // In vertical writing modes the lines are measured in the frame of the glyphs, where the text runs along x with its
        // alphabetic baseline at y, and the content stream turns that frame to the page.
        const turn: number = this.turn(line.sequence.style.values);
        const cells: Array<readonly [TextPiece, Interval]> = [];
        for (const piece of pieces) {
            const index: number = this.itemAt(line.sequence, text, text.clusters[piece.from]);
            const interval: Interval = this.pieceInterval(line, piece, transform, turn);
            cells.push([piece, interval]);
            const applying: ReadonlyArray<ComputedStyle> = [...decorators, ...(this.chain(line.sequence)[index] ?? [])];
            if (applying.length === 0 || this.itemHidden(line.sequence, index)) {
                continue;
            }
            const start: readonly [number, number] = this.local(turn, this.sizes.apply(transform, (line.inline ?? 0) + piece.inline, line.block + piece.baseline));
            const parent: ComputedStyle | undefined = this.shiftParent(line.sequence)[index];
            const span: Span = {
                left: interval[0], right: interval[1], baseline: start[1], run: piece.run,
                ideal: parent === undefined ? this.metrics.runUnderline(piece.run.font, piece.run.size) : this.metrics.underline(parent.values)[0]
            };
            for (const owner of applying) {
                const spans: Array<Span> | undefined = owners.get(owner);
                if (spans === undefined) {
                    owners.set(owner, [span]);
                } else {
                    spans.push(span);
                }
            }
        }
        for (const piece of line.pieces) {
            const index: number | undefined = piece.kind === "box" ? boxes.atomics.get(piece.box) : undefined;
            if (index === undefined || !this.decoratesAtomic(line.sequence, index)) {
                continue;
            }
            for (const owner of [...decorators, ...(this.chain(line.sequence)[index] ?? [])]) {
                if (!owners.has(owner)) {
                    owners.set(owner, []);
                }
            }
        }
        if (owners.size === 0) {
            return;
        }
        const zone: ReadonlyArray<Interval> = atomic !== undefined ? [this.marginInterval(line, atomic, transform, turn)]
            : (shown.length === pieces.length ? EVERYWHERE : this.cellsOf(cells, shown));
        this.placedLine = line;
        this.placedPiece = pieces[0];
        this.placedTransform = transform;
        this.placedIndex = pieces.length === 0 ? 0 : this.itemAt(line.sequence, text, text.clusters[pieces[0].from]);
        const inks: Map<TextPiece, InkShapes> = new Map<TextPiece, InkShapes>();
        const baseline: number = this.local(turn, this.sizes.apply(transform, line.inline ?? 0, line.block + line.baseline))[1];
        // The shapes collected for a shadow or for the ink stay in the frame of the glyphs, which their collector turns.
        const drawing: PdfPage | undefined = this.collected === undefined ? pdf : undefined;
        drawing?.content.save();
        if (turn !== 0 && drawing !== undefined) {
            this.concatenate(turn > 0 ? CLOCKWISE : COUNTERCLOCKWISE, drawing);
            this.placedTurn = turn;
        }
        for (const [owner, spans] of owners) {
            const kinds: ReadonlyArray<string> = this.keywords(owner.values["text-decoration-line"]);
            const thickness: number = this.thickness(owner);
            // §2.8.1: left and right place the underline on that side of the text "in vertical typographic modes", and the
            // frame of the glyphs has its over side to the right, so the underline is on the over side with right.
            const sided: boolean = this.orientation.typographicVertical(owner.values);
            const position: ReadonlyArray<string> = this.keywords(owner.values["text-underline-position"]);
            const over: boolean = sided && position.includes("right");
            const wanted: ReadonlyArray<string> = through ? ["line-through"] : ["underline", "overline"];
            if (!wanted.some((kind: string) => kinds.includes(kind))) {
                continue;
            }
            const covered: Array<Interval> = this.skipping.intersect(this.covered(line, pieces, owner, transform, turn, thickness, through, atomic), zone);
            if (covered.length === 0) {
                continue;
            }
            if (through) {
                // §2.5: a line-through goes through each run at the position its font gives.
                if (spans.length === 0) {
                    this.drawLines(owner, covered, baseline - this.metrics.xHeight(owner.values) / 2, thickness, 0, pdf);
                    continue;
                }
                const ordered: Array<Span> = [...spans].sort((a: Span, b: Span) => a.left - b.left);
                ordered.forEach((span: Span, at: number) => {
                    const cell: Interval = [at === 0 ? Number.NEGATIVE_INFINITY : span.left, at + 1 < ordered.length ? ordered[at + 1].left : Number.POSITIVE_INFINITY];
                    this.drawLines(owner, this.skipping.intersect(covered, [cell]), span.baseline - this.metrics.strikeout(span.run.font, span.run.size)[0], thickness, 0, pdf);
                });
                continue;
            }
            if (kinds.includes("underline")) {
                const top: number = spans.length === 0 ? baseline + this.metrics.underline(owner.values)[0] : this.underlineTop(owner, spans, thickness, sided, over);
                const outward: number = over ? -1 : 1;
                this.drawLines(owner, this.clearOfInk(line, pieces, owner, covered, top, thickness, outward, transform, turn, inks), top, thickness, outward, pdf);
            }
            if (kinds.includes("overline")) {
                // §2.5: over lines "with respect to the highest over EM-box edge of the considered text"; when the underline is
                // on the over side, the overline "also switches sides and is drawn on the 'under' side".
                const lowest: number = spans.length === 0 ? baseline + this.metrics.descent(owner.values)
                    : Math.max(...spans.map((span: Span) => span.baseline + this.metrics.fontEmBox(span.run.font, span.run.size, sided, span.run.upright)[1]));
                const highest: number = spans.length === 0 ? baseline - this.metrics.ascent(owner.values)
                    : Math.min(...spans.map((span: Span) => span.baseline - this.metrics.fontEmBox(span.run.font, span.run.size, sided, span.run.upright)[0]));
                const top: number = over ? lowest : highest - thickness;
                const outward: number = over ? 1 : -1;
                this.drawLines(owner, this.clearOfInk(line, pieces, owner, covered, top, thickness, outward, transform, turn, inks), top, thickness, outward, pdf);
            }
        }
        drawing?.content.restore();
        this.placedTurn = 0;
        this.placedLine = undefined;
    }

    private drawLines(owner: ComputedStyle, intervals: ReadonlyArray<Interval>, top: number, thickness: number, outward: number, pdf: PdfPage | undefined): void {
        for (const [left, right] of intervals) {
            this.line(owner, left, right, top, thickness, outward, pdf);
        }
    }

    private pieceInterval(line: LineFragment, piece: TextPiece, transform: Transform, turn: number): Interval {
        // The hyphen of a divided word is not part of the inline size of its piece: it is past its end, on the left for right-to-left text.
        const interval: Interval = this.lineInterval(line, piece.inline, piece.inline + piece.inlineSize, transform, turn);
        if (piece.hyphenated !== true || piece.run.hyphen === undefined) {
            return interval;
        }
        const advance: number = piece.run.hyphen.advance;
        return (piece.run.level & 1) === 1 ? [interval[0] - advance, interval[1]] : [interval[0], interval[1] + advance];
    }

    private lineInterval(line: LineFragment, from: number, to: number, transform: Transform, turn: number): Interval {
        const block: number = line.block + line.baseline;
        const start: number = this.local(turn, this.sizes.apply(transform, (line.inline ?? 0) + from, block))[0];
        const end: number = this.local(turn, this.sizes.apply(transform, (line.inline ?? 0) + to, block))[0];
        return [Math.min(start, end), Math.max(start, end)];
    }

    private boxEdges(sequence: InlineSequence, fragment: BoxFragment): readonly [number, number, number, number] {
        // The fragment holds its margin, border and padding by the sides of its own box, whose writing mode can differ from the line's.
        const container: number = this.sizes.frame(sequence.style);
        const own: number = this.sizes.frame(fragment.box.style);
        const low: number = this.sizes.side(container, own, BoxSizes.INLINE_START);
        const high: number = this.sizes.side(container, own, BoxSizes.INLINE_END);
        return [fragment.margin?.[low] ?? 0, (fragment.border?.[low] ?? 0) + (fragment.padding?.[low] ?? 0),
        (fragment.border?.[high] ?? 0) + (fragment.padding?.[high] ?? 0), fragment.margin?.[high] ?? 0];
    }

    private marginInterval(line: LineFragment, fragment: BoxFragment, transform: Transform, turn: number): Interval {
        const [before, , , after]: readonly [number, number, number, number] = this.boxEdges(line.sequence, fragment);
        return this.lineInterval(line, fragment.inline - before, fragment.inline + fragment.inlineSize + after, transform, turn);
    }

    private cellsOf(cells: ReadonlyArray<readonly [TextPiece, Interval]>, shown: ReadonlyArray<TextPiece>): Array<Interval> {
        // Runs are painted in several passes, so each takes the room before it too: boxes and spacing between runs get one line,
        // and no stretch of it is drawn twice.
        const ordered: Array<readonly [TextPiece, Interval]> = [...cells].sort((a: readonly [TextPiece, Interval], b: readonly [TextPiece, Interval]) => a[1][0] - b[1][0]);
        const result: Array<Interval> = [];
        ordered.forEach((cell: readonly [TextPiece, Interval], at: number) => {
            if (shown.includes(cell[0])) {
                result.push([at === 0 ? Number.NEGATIVE_INFINITY : ordered[at - 1][1][1], at + 1 === ordered.length ? Number.POSITIVE_INFINITY : cell[1][1]]);
            }
        });
        return result;
    }

    private decoratesAtomic(sequence: InlineSequence, index: number): boolean {
        // §2.10.1: objects, the initial value, skips the "entire margin box" of an atomic inline.
        return !this.itemHidden(sequence, index) && this.keywords(sequence.items[index].node.style.values["text-decoration-skip-self"])[0] === "none";
    }

    private boxesOf(sequence: InlineSequence): LineBoxes {
        let known: LineBoxes | undefined = this.lineBoxes.get(sequence);
        if (known !== undefined) {
            return known;
        }
        known = { inlines: new Map<ElementBox, readonly [number, number]>(), atomics: new Map<ElementBox, number>() };
        const open: Array<number> = [];
        for (const [index, item] of sequence.items.entries()) {
            if (item.kind === "open") {
                open.push(index);
                known.inlines.set(item.node as ElementBox, [index, sequence.items.length]);
            } else if (item.kind === "close") {
                const from: number = open.pop() as number;
                known.inlines.set(item.node as ElementBox, [from, index]);
            } else if (item.kind === "object" && item.node.kind === "box") {
                known.atomics.set(item.node, index);
            }
        }
        this.lineBoxes.set(sequence, known);
        return known;
    }

    private covered(line: LineFragment, pieces: ReadonlyArray<TextPiece>, owner: ComputedStyle, transform: Transform, turn: number, thickness: number, through: boolean,
        atomic: BoxFragment | undefined): Array<Interval> {
        // CSS Text Decoration 4 §2: the lines are drawn across all of the decorating box but its own margin, border and padding,
        // less what §2.10 has them skip.
        const sequence: InlineSequence = line.sequence;
        const text: InlineText = sequence.text as InlineText;
        const boxes: LineBoxes = this.boxesOf(sequence);
        const inset: boolean = this.keywords(owner.values["text-decoration-skip-inset"])[0] === "auto";
        const cloned: boolean = this.keywords(owner.values["box-decoration-break"])[0] === "clone";
        const extents: Array<Interval> = [];
        const holes: Array<Interval> = [];
        const own: Array<BoxFragment> = line.pieces.filter((piece: TextPiece | BoxFragment): piece is BoxFragment => piece.kind === "box" && piece.box.style === owner
            && boxes.inlines.has(piece.box));
        for (const fragment of own) {
            const [, low, high]: readonly [number, number, number, number] = this.boxEdges(sequence, fragment);
            const from: number = fragment.inline + low;
            const to: number = fragment.inline + fragment.inlineSize - high;
            extents.push(this.lineInterval(line, from, to, transform, turn));
            if (inset) {
                const range: readonly [number, number] = boxes.inlines.get(fragment.box) as readonly [number, number];
                const starts: boolean = cloned || text.starts[range[0]] >= line.start;
                const ends: boolean = cloned || range[1] >= sequence.items.length || text.starts[range[1]] <= line.end;
                const reversed: boolean = (this.sizes.side(this.sizes.frame(sequence.style), this.sizes.frame(fragment.box.style), BoxSizes.INLINE_START)) !== BoxSizes.INLINE_START;
                if (reversed ? ends : starts) {
                    holes.push(this.lineInterval(line, from, from + thickness / 2, transform, turn));
                }
                if (reversed ? starts : ends) {
                    holes.push(this.lineInterval(line, to - thickness / 2, to, transform, turn));
                }
            }
        }
        if (own.length === 0) {
            const span: readonly [number, number] | undefined = line.span;
            const extent: Interval | undefined = span === undefined ? undefined : this.lineInterval(line, span[0], span[0] + span[1], transform, turn);
            for (const interval of extent === undefined ? pieces.map((piece: TextPiece) => this.pieceInterval(line, piece, transform, turn)) : [extent]) {
                extents.push(interval);
            }
            if (inset && span !== undefined) {
                if (cloned || line.start === 0) {
                    holes.push(this.lineInterval(line, span[0], span[0] + thickness / 2, transform, turn));
                }
                if (cloned || line.end >= text.codepoints.length) {
                    holes.push(this.lineInterval(line, span[0] + span[1] - thickness / 2, span[0] + span[1], transform, turn));
                }
            }
        }
        const atomics: Array<Interval> = [];
        for (const piece of line.pieces) {
            if (piece.kind !== "box") {
                continue;
            }
            const index: number | undefined = boxes.atomics.get(piece.box);
            if (index !== undefined) {
                const margins: Interval = this.marginInterval(line, piece, transform, turn);
                atomics.push(margins);
                // §5.1: the lines are drawn over an atomic inline after it, and are under what is positioned.
                const later: boolean = !through && atomic !== piece && this.layered?.(piece.box) !== true;
                if (later || !this.decoratesAtomic(sequence, index)) {
                    holes.push(margins);
                }
            } else if (boxes.inlines.has(piece.box) && piece.box.style !== owner && this.keywords(piece.box.style.values["text-decoration-skip-box"])[0] === "all"
                && (own.length === 0 || own.some((outer: BoxFragment) => piece.inline >= outer.inline - TOLERANCE
                    && piece.inline + piece.inlineSize <= outer.inline + outer.inlineSize + TOLERANCE))) {
                const [before, low, high, after]: readonly [number, number, number, number] = this.boxEdges(sequence, piece);
                holes.push(this.lineInterval(line, piece.inline - before, piece.inline + low, transform, turn),
                    this.lineInterval(line, piece.inline + piece.inlineSize - high, piece.inline + piece.inlineSize + after, transform, turn));
            }
        }
        for (const piece of pieces) {
            if (this.itemHidden(sequence, this.itemAt(sequence, text, text.clusters[piece.from]))) {
                holes.push(this.pieceInterval(line, piece, transform, turn));
            }
        }
        const spaces: Array<Interval> = this.skippedSpaces(line, pieces, transform, turn, extents);
        return this.skipping.subtract(extents, [...holes, ...this.skipping.subtract(spaces, atomics)]);
    }

    private skippedSpaces(line: LineFragment, pieces: ReadonlyArray<TextPiece>, transform: Transform, turn: number, extents: ReadonlyArray<Interval>): Array<Interval> {
        // §2.10.4: a skipped spacer goes with the letter-spacing and word-spacing next to it, so the hole reaches the glyphs on both sides.
        const sequence: InlineSequence = line.sequence;
        const text: InlineText = sequence.text as InlineText;
        const characters: Array<Glyphed> = [];
        for (const piece of pieces) {
            if (piece.leader === true) {
                continue;
            }
            const left: number = this.lineInterval(line, piece.inline, piece.inline + piece.inlineSize, transform, turn)[0];
            const from: number = text.clusters[piece.from];
            this.spans.of(text, piece).forEach((span: readonly [number, number], at: number) => {
                characters.push({
                    left: left + span[0], right: left + span[1], position: from + at,
                    style: sequence.items[this.itemAt(sequence, text, from + at)].node.style
                });
            });
        }
        characters.sort((a: Glyphed, b: Glyphed) => a.left - b.left);
        const end: number = Math.min(line.end, text.codepoints.length);
        let leading: number = line.start;
        while (leading < end && this.skipping.spacer(text.codepoints[leading])) {
            leading++;
        }
        let trailing: number = end;
        while (trailing > leading && this.skipping.spacer(text.codepoints[trailing - 1])) {
            trailing--;
        }
        const skipped: (position: number) => boolean = (position: number): boolean => {
            if (!this.skipping.spacer(text.codepoints[position])) {
                return false;
            }
            const value: CssValue | undefined = sequence.items[this.itemAt(sequence, text, position)].node.style.values["text-decoration-skip-spaces"];
            const words: ReadonlyArray<string> = value === undefined ? ["start", "end"] : this.keywords(value);
            return words.includes("all") || (words.includes("start") && position < leading) || (words.includes("end") && position >= trailing);
        };
        const holes: Array<Interval> = [];
        const placed: Set<number> = new Set<number>(characters.map((character: Glyphed) => character.position));
        characters.forEach((character: Glyphed, at: number) => {
            const previous: Glyphed | undefined = characters[at - 1];
            const next: Glyphed | undefined = characters[at + 1];
            if (skipped(character.position)) {
                holes.push([previous?.right ?? character.left, next?.left ?? character.right]);
            }
            // A tab has no glyph: it is the room between the characters around it.
            for (let position: number = previous === undefined ? character.position : Math.min(previous.position, character.position) + 1;
                previous !== undefined && position < Math.max(previous.position, character.position); position++) {
                if (!placed.has(position) && skipped(position)) {
                    holes.push([previous.right, character.left]);
                }
            }
        });
        const first: Glyphed | undefined = characters[0];
        const last: Glyphed | undefined = characters[characters.length - 1];
        if (first === undefined || last === undefined || extents.length === 0) {
            return holes;
        }
        const reversed: boolean = this.keywords(sequence.style.values["direction"])[0] === "rtl";
        const lowest: number = Math.min(...extents.map((extent: Interval) => extent[0]));
        const highest: number = Math.max(...extents.map((extent: Interval) => extent[1]));
        const unplaced: (from: number, to: number) => boolean = (from: number, to: number): boolean => {
            for (let position: number = from; position < to; position++) {
                if (!placed.has(position) && skipped(position)) {
                    return true;
                }
            }
            return false;
        };
        if (unplaced(line.start, leading)) {
            holes.push(reversed ? [last.right, highest] : [lowest, first.left]);
        }
        if (unplaced(trailing, end)) {
            holes.push(reversed ? [lowest, first.left] : [last.right, highest]);
        }
        return holes;
    }

    private clearOfInk(line: LineFragment, pieces: ReadonlyArray<TextPiece>, owner: ComputedStyle, covered: ReadonlyArray<Interval>, top: number, thickness: number,
        outward: number, transform: Transform, turn: number, inks: Map<TextPiece, InkShapes>): ReadonlyArray<Interval> {
        // §2.10.5: underlines and overlines stop where they would cross the ink of a glyph "and to some distance to either side";
        // the value is that of the decorating box, whatever its descendants say.
        const mode: string = this.keywords(owner.values["text-decoration-skip-ink"])[0] ?? "auto";
        if (mode === "none") {
            return covered;
        }
        const kind: string = this.keywords(owner.values["text-decoration-style"])[0] ?? "solid";
        const bounds: Box = this.decorationPath(kind, 0, 0, top, thickness, outward, { verbs: [], points: [] });
        const text: InlineText = line.sequence.text as InlineText;
        const holes: Array<Interval> = [];
        for (const piece of pieces) {
            const position: number = text.clusters[piece.from];
            if ((mode === "auto" && this.skipping.cjk(text.scripts[position])) || this.itemHidden(line.sequence, this.itemAt(line.sequence, text, position))) {
                continue;
            }
            let shapes: InkShapes | undefined = inks.get(piece);
            if (shapes === undefined) {
                shapes = this.inkShapes(line, piece, transform, turn);
                inks.set(piece, shapes);
            }
            // auto only allows a gap where the line would cross ink, which a character box cannot tell; all must not miss any.
            for (const shape of mode === "all" ? [...shapes.outlines, ...shapes.boxes] : shapes.outlines) {
                for (const [left, right] of this.skipping.ink(shape, bounds[1], bounds[1] + bounds[3])) {
                    holes.push([left - thickness, right + thickness]);
                }
            }
        }
        return this.skipping.subtract(covered, holes);
    }

    private inkShapes(line: LineFragment, piece: TextPiece, transform: Transform, turn: number): InkShapes {
        // A standard font has no outlines, only the character boxes of its metrics.
        const placement: Placement = this.pieceGlyphs(line, piece, transform);
        const matrix: Transform | undefined = placement.matrix;
        const shapes: InkShapes = { outlines: [], boxes: [] };
        for (const placed of placement.glyphs) {
            const outline: PathData | undefined = this.glyphPath(placed);
            const shape: PathData | undefined = outline ?? this.boundsPath(placed);
            if (shape === undefined || shape.verbs.length === 0) {
                continue;
            }
            (outline === undefined ? shapes.boxes : shapes.outlines).push(this.mapPath(shape, (point: readonly [number, number]) => this.local(turn,
                matrix === undefined ? point : [matrix[0] * point[0] + matrix[2] * point[1] + matrix[4], matrix[1] * point[0] + matrix[3] * point[1] + matrix[5]])));
        }
        return shapes;
    }

    private boundsPath(placed: PlacedGlyph): PathData | undefined {
        const bounds: OutlineBounds | undefined = this.outlines.bounds(placed.font, placed.glyph);
        if (bounds === undefined) {
            return undefined;
        }
        const scale: number = placed.size / placed.font.metrics.unitsPerEm;
        const left: number = placed.x + bounds.xMin * scale;
        const right: number = placed.x + bounds.xMax * scale;
        const top: number = placed.y - bounds.yMax * scale;
        const bottom: number = placed.y - bounds.yMin * scale;
        return {
            verbs: [PathGeometry.MOVE, PathGeometry.LINE, PathGeometry.LINE, PathGeometry.LINE, PathGeometry.CLOSE],
            points: [left, top, right, top, right, bottom, left, bottom]
        };
    }

    private turn(values: Values): number {
        // CSS Writing Modes 4 §5.1: sideways text is "rotated 90° clockwise", and sideways-lr turns it the other way.
        const mode: string = this.keywords(values["writing-mode"])[0] ?? "horizontal-tb";
        return mode === "horizontal-tb" ? 0 : (mode === "sideways-lr" ? -1 : 1);
    }

    private local(turn: number, point: readonly [number, number]): readonly [number, number] {
        // The inverse of CLOCKWISE and COUNTERCLOCKWISE, which turn the frame of the glyphs to the page.
        return turn === 0 ? point : (turn > 0 ? [point[1], -point[0]] : [-point[1], point[0]]);
    }

    private thickness(owner: ComputedStyle): number {
        const value: CssValue | undefined = owner.values["text-decoration-thickness"];
        if (value !== undefined && value.kind !== "ident") {
            return this.sizes.pixels(value, this.metrics.fontSize(owner.values));
        }
        return this.metrics.underline(owner.values)[1];
    }

    private underlineTop(owner: ComputedStyle, spans: ReadonlyArray<Span>, thickness: number, sided: boolean, over: boolean): number {
        // §2.8.1: the zero position is the alphabetic baseline for auto, the position of the font for from-font and the
        // text-under edge for under; an auto offset takes the position of the font.
        const position: ReadonlyArray<string> = this.keywords(owner.values["text-underline-position"]);
        const offset: CssValue | undefined = owner.values["text-underline-offset"];
        const given: number | undefined = offset !== undefined && offset.kind !== "ident" ? this.sizes.pixels(offset, this.metrics.fontSize(owner.values)) : undefined;
        if (over) {
            // "aligned as for under, except it is always aligned to the right edge of the text": the text-over edge, outward.
            return Math.min(...spans.map((span: Span) => span.baseline - this.metrics.fontContent(span.run.font, span.run.size, span.run.upright)[0])) - thickness - (given ?? 0);
        }
        if (position.includes("under") || (sided && position.includes("left"))) {
            // §2.8.1: under and left have their zero position at the text-under edge, the lowest one of the considered text.
            return Math.max(...spans.map((span: Span) => span.baseline + this.metrics.fontContent(span.run.font, span.run.size, span.run.upright)[1])) + (given ?? 0);
        }
        // §2.5: "the ideal offset (from the alphabetic baseline) of each run of considered text, averaging those, and then using the lowest
        // alphabetic baseline to actually position the line"; a run is one font at one size, however many shaping runs a script change makes.
        const ideals: Array<number> = [];
        let previous: Span | undefined;
        for (const span of spans) {
            if (previous === undefined || previous.run.font !== span.run.font || previous.run.size !== span.run.size || previous.ideal !== span.ideal) {
                ideals.push(span.ideal);
            }
            previous = span;
        }
        const font: number = ideals.reduce((total: number, ideal: number) => total + ideal, 0) / ideals.length;
        const lowest: number = Math.max(...spans.map((span: Span) => span.baseline));
        return lowest + (position.includes("from-font") ? font + (given ?? 0) : given ?? font);
    }

    private shiftParent(sequence: InlineSequence): Array<ComputedStyle | undefined> {
        // §2.5: "an inline with a non-initial computed vertical-align is treated as having the ideal underline position of its
        // parent", so a text item inside one counts with the style of the parent of the outermost.
        let parents: Array<ComputedStyle | undefined> | undefined = this.shiftParents.get(sequence);
        if (parents !== undefined) {
            return parents;
        }
        parents = [];
        const open: Array<ComputedStyle> = [];
        for (const [index, item] of sequence.items.entries()) {
            if (item.kind === "open") {
                open.push(item.node.style);
            } else if (item.kind === "close") {
                open.pop();
            } else if (item.kind === "text") {
                const shifted: number = open.findIndex((style: ComputedStyle) => this.aligned(style));
                parents[index] = shifted < 0 ? undefined : (open[shifted - 1] ?? sequence.style);
            }
        }
        this.shiftParents.set(sequence, parents);
        return parents;
    }

    private aligned(style: ComputedStyle): boolean {
        const shift: CssValue | undefined = style.values["baseline-shift"];
        const unshifted: boolean = shift === undefined || (shift.kind === "length" && shift.px === 0) || (shift.kind === "number" && shift.value === 0);
        const alignment: string = this.keywords(style.values["alignment-baseline"])[0] ?? "baseline";
        const source: string = this.keywords(style.values["baseline-source"])[0] ?? "auto";
        return !unshifted || alignment !== "baseline" || source !== "auto";
    }

    private line(owner: ComputedStyle, left: number, right: number, top: number, thickness: number, outward: number, pdf: PdfPage | undefined): void {
        // The wavy line is a band along a curve, filled by stroking the curve.
        const kind: string = this.keywords(owner.values["text-decoration-style"])[0] ?? "solid";
        const images: Array<CssValue | undefined> = this.layerImages(owner, DECORATION, "fill");
        const color: CssValue | undefined = this.copyColor(owner, DECORATION);
        const opacity: number = this.opacity(this.paintValue(owner, DECORATION, "fill-opacity"));
        const path: PathData = { verbs: [], points: [] };
        const bounds: Box = this.decorationPath(kind, left, right, top, thickness, outward, path);
        if (this.collected !== undefined) {
            // The shape of a decoration, for the shadow of the text, which is drawn from its geometry.
            this.collected.push(kind === "wavy" ? this.geometry.outline(path, thickness, FLATNESS) : path);
            return;
        }
        if (pdf === undefined) {
            return;
        }
        const imaged: boolean = this.imaged(images);
        const evenodd: boolean = this.keywords(this.paintValue(owner, DECORATION, "fill-rule"))[0] === "evenodd";
        pdf.content.save();
        if (kind === "wavy") {
            if (!imaged && this.colors.stroke(color, owner, pdf, opacity)) {
                pdf.content.lineWidth(thickness);
                this.geometry.trace(path, pdf.content);
                pdf.content.stroke();
            }
        } else if (!imaged && this.colors.fill(color, owner, pdf, opacity)) {
            this.geometry.trace(path, pdf.content);
            pdf.content.fill(evenodd);
        }
        pdf.content.restore();
        this.paintImages((target: PdfPage): void => {
            this.geometry.trace(kind === "wavy" ? this.geometry.outline(path, thickness, FLATNESS) : path, target.content);
            target.content.clip(evenodd);
        }, bounds, images, 0, "fill", DECORATION, owner, opacity, pdf);
        // A wavy line is a band filled by stroking its curve, so its own stroke goes along the edge of that band.
        this.strokeShape(owner, DECORATION, (): PathData => kind === "wavy" ? this.geometry.outline(path, thickness, FLATNESS) : path, bounds, pdf);
    }

    private copyColor(style: ComputedStyle, prefix: string): CssValue | undefined {
        // Text Decoration 4 §2.3 and §3.2 color the lines and the marks with their own color property; at its initial
        // currentcolor, match-text takes fill-color as Fill and Stroke 3 §5 says.
        const own: CssValue | undefined = style.values[prefix + "fill-color"];
        if (own !== undefined && !(own.kind === "ident" && own.lower === MATCH_TEXT)) {
            return own;
        }
        const specific: CssValue | undefined = style.values[prefix + "color"];
        return specific !== undefined && !(specific.kind === "ident" && specific.lower === "currentcolor") ? specific : style.values["fill-color"];
    }

    private strokeShape(style: ComputedStyle, prefix: string, outlined: () => PathData, bounds: Box, pdf: PdfPage): void {
        let shape: PathData | undefined;
        const around: (reach: number) => Box = (reach: number): Box => [bounds[0] - reach, bounds[1] - reach, bounds[2] + 2 * reach, bounds[3] + 2 * reach];
        this.strokeLayers(style, prefix, pdf, around, (layer: number, width: number, paint: CssValue, alpha: number, target: PdfPage): void => {
            // §4.2.2: an inset or outset stroke lies inside or outside the outline, so it is drawn twice as wide and clipped
            // to the shape or to what is around it.
            const align: string = this.keywords(this.paintValue(style, prefix, "stroke-align"))[0] ?? "center";
            const stroke: StrokeStyle = this.strokeOf(style, prefix, layer, align === "center" ? width : 2 * width, align === "inset");
            const drawable: boolean = this.drawable(stroke);
            if (drawable ? !this.colors.stroke(paint, style, target, alpha) : !this.colors.fill(paint, style, target, alpha)) {
                return;
            }
            shape = shape ?? outlined();
            if (align !== "center") {
                if (align === "outset") {
                    const covered: Box = around(this.reach(stroke));
                    target.content.rectangle(covered[0], covered[1], covered[2], covered[3]);
                }
                this.geometry.trace(shape, target.content);
                target.content.clip(align === "outset");
            }
            if (drawable) {
                this.pdfStroke(stroke, target);
                this.geometry.trace(shape, target.content);
                target.content.stroke();
            } else {
                this.geometry.trace(this.geometry.strokeOutline(shape, stroke, FLATNESS, PathGeometry.IDENTITY3), target.content);
                target.content.fill(false);
            }
        });
    }

    private decorationPath(kind: string, left: number, right: number, top: number, thickness: number, outward: number, path: PathData): Box {
        // CSS Text Decoration 4 §2.2 leaves the dots, dashes and the gap of a double line to the user agent; the shapes are
        // filled and stroked, so each dot and dash is a closed subpath. The bounds are left, top, width and height.
        const middle: number = top + thickness / 2;
        const width: number = right - left;
        const rectangle: (x: number, y: number, w: number, h: number) => void = (x: number, y: number, w: number, h: number): void => {
            path.verbs.push(PathGeometry.MOVE, PathGeometry.LINE, PathGeometry.LINE, PathGeometry.LINE, PathGeometry.CLOSE);
            path.points.push(x, y, x + w, y, x + w, y + h, x, y + h);
        };
        if (kind === "wavy") {
            // A cubic Bézier curve with both control points at 4/3 of the amplitude peaks at the amplitude.
            const half: number = 2 * thickness;
            const height: number = thickness * 4 / 3;
            path.verbs.push(PathGeometry.MOVE);
            path.points.push(left, middle);
            for (let x: number = left, up: boolean = true; x < right; x += half, up = !up) {
                const peak: number = up ? middle - height : middle + height;
                path.verbs.push(PathGeometry.CURVE);
                path.points.push(x + half / 3, peak, x + 2 * half / 3, peak, x + half, middle);
            }
            return [left, top - thickness, width + 2 * thickness, 3 * thickness];
        }
        if (kind === "dotted") {
            // Each dot is four quarter circles, each a cubic Bézier curve with its control points at 4/3 (√2 - 1) of the radius.
            const radius: number = thickness / 2;
            const handle: number = KAPPA * radius;
            for (let x: number = left; x <= right + TOLERANCE; x += 2 * thickness) {
                path.verbs.push(PathGeometry.MOVE, PathGeometry.CURVE, PathGeometry.CURVE, PathGeometry.CURVE, PathGeometry.CURVE, PathGeometry.CLOSE);
                path.points.push(x + radius, middle, x + radius, middle + handle, x + handle, middle + radius, x, middle + radius,
                    x - handle, middle + radius, x - radius, middle + handle, x - radius, middle, x - radius, middle - handle, x - handle, middle - radius, x, middle - radius,
                    x + handle, middle - radius, x + radius, middle - handle, x + radius, middle);
            }
            return [left - radius, top, width + thickness, thickness];
        }
        if (kind === "dashed") {
            for (let x: number = left; x < right; x += 2 * DASH * thickness) {
                rectangle(x, top, Math.min(DASH * thickness, right - x), thickness);
            }
            return [left, top, width, thickness];
        }
        rectangle(left, top, width, thickness);
        if (kind !== "double") {
            return [left, top, width, thickness];
        }
        const second: number = outward === 0 ? top - 2 * thickness : top + 2 * outward * thickness;
        rectangle(left, second, width, thickness);
        return [left, Math.min(top, second), width, Math.abs(second - top) + thickness];
    }

    private paintValue(style: ComputedStyle, prefix: string, name: string): CssValue | undefined {
        // §5: match-text "takes the value from the element's corresponding fill-*/stroke-* property".
        const own: CssValue | undefined = style.values[prefix + name];
        return prefix === "" || (own !== undefined && !(own.kind === "ident" && own.lower === MATCH_TEXT)) ? own : style.values[name];
    }

    private chain(sequence: InlineSequence): Array<ReadonlyArray<ComputedStyle> | undefined> {
        let chain: Array<ReadonlyArray<ComputedStyle> | undefined> | undefined = this.chains.get(sequence);
        if (chain !== undefined) {
            return chain;
        }
        chain = [];
        const open: Array<ComputedStyle | undefined> = [];
        for (const [index, item] of sequence.items.entries()) {
            if (item.kind === "open") {
                const style: ComputedStyle = item.node.style;
                open.push(this.keywords(style.values["text-decoration-line"]).some((keyword: string) => keyword !== "none") ? style : undefined);
            } else if (item.kind === "close") {
                open.pop();
            } else if (item.kind === "text" || item.kind === "object") {
                const decorating: Array<ComputedStyle> = open.filter((style: ComputedStyle | undefined): style is ComputedStyle => style !== undefined);
                chain[index] = decorating.length > 0 ? decorating : undefined;
            }
        }
        this.chains.set(sequence, chain);
        return chain;
    }

    private keywords(value?: CssValue): Array<string> {
        if (value === undefined) {
            return [];
        }
        return (value.kind === "list" ? value.items : [value]).filter((item: CssValue) => item.kind === "ident").map((item: CssValue) => (item as { lower: string }).lower);
    }

    private hidden(style: ComputedStyle): boolean {
        const visibility: CssValue | undefined = style.values["visibility"];
        return visibility !== undefined && visibility.kind === "ident" && HIDDEN.has(visibility.lower);
    }

    private itemHidden(sequence: InlineSequence, index: number): boolean {
        return this.hidden(sequence.items[index].node.style) || this.veiled(sequence)[index] === true;
    }

    private veiled(sequence: InlineSequence): Array<boolean> {
        // CSS Display 4 §5: with force-hidden "Any boxes generated by the element and its descendants are invisible (regardless of their
        // visibility value)", so the text inside an inline element that has it is not drawn.
        let veils: Array<boolean> | undefined = this.veils.get(sequence);
        if (veils !== undefined) {
            return veils;
        }
        veils = [];
        let depth: number = 0;
        const open: Array<boolean> = [];
        for (const [index, item] of sequence.items.entries()) {
            if (item.kind === "open") {
                const forced: boolean = this.keywords(item.node.style.values["visibility"])[0] === "force-hidden";
                open.push(forced);
                depth += forced ? 1 : 0;
            } else if (item.kind === "close") {
                depth -= open.pop() === true ? 1 : 0;
            } else if (item.kind === "text") {
                veils[index] = depth > 0;
            }
        }
        this.veils.set(sequence, veils);
        return veils;
    }

    paint(line: LineFragment, piece: TextPiece, transform: Transform, pdf: PdfPage): void {
        const text: InlineText = line.sequence.text as InlineText;
        const index: number = this.itemAt(line.sequence, text, text.clusters[piece.from]);
        const style: ComputedStyle = line.sequence.items[index].node.style;
        const values: Readonly<Record<string, CssValue>> = style.values;
        if (this.itemHidden(line.sequence, index)) {
            return;
        }
        const placement: Placement = this.pieceGlyphs(line, piece, transform);
        if (placement.glyphs.length === 0) {
            return;
        }
        this.placedLine = line;
        this.placedPiece = piece;
        this.placedTransform = transform;
        this.placedIndex = index;
        if (placement.matrix !== undefined) {
            pdf.content.save();
            this.concatenate(placement.matrix, pdf);
            this.placedTurn = placement.matrix === CLOCKWISE ? 1 : -1;
        }
        const filled: boolean = this.fillText(placement.glyphs, values["fill-color"], this.opacity(values["fill-opacity"]), style, false, pdf);
        this.strokeText(placement.glyphs, style, filled, pdf);
        if (placement.matrix !== undefined) {
            pdf.content.restore();
            this.placedTurn = 0;
        }
        if (placement.marks !== undefined && placement.marks.length > 0) {
            this.drawMarks(placement.marks, piece.run, text.marks?.[index], style, pdf);
        }
        this.placedLine = undefined;
    }

    private drawMarks(marks: ReadonlyArray<readonly [number, number]>, run: TextRun, shaped: Hyphen | undefined, style: ComputedStyle, pdf: PdfPage): void {
        // CSS Text Decoration 4 §3.1: the marks are the glyphs of the shape at 50% of the size of the text, or a synthesized shape.
        const mark: EmphasisStyle = this.emphasis.style(style.values) as EmphasisStyle;
        const color: CssValue | undefined = this.copyColor(style, EMPHASIS);
        const opacity: number = this.opacity(this.paintValue(style, EMPHASIS, "fill-opacity"));
        for (const spot of marks) {
            pdf.content.save();
            if (mark.shape === "string") {
                this.markString(shaped, spot, color, opacity, style, pdf);
            } else {
                this.markShape(mark, spot, run.size / 2, color, opacity, style, pdf);
            }
            pdf.content.restore();
        }
    }

    private markString(shaped: Hyphen | undefined, spot: readonly [number, number], color: CssValue | undefined, opacity: number, style: ComputedStyle,
        pdf: PdfPage): void {
        // The string was shaped at half the size of the text, each part in the font that font matching gave it; its middle goes on the
        // spot, and each part is centered across the line on its own central baseline.
        if (shaped === undefined || shaped.parts.length === 0) {
            return;
        }
        const glyphs: Array<PlacedGlyph> = [];
        let pen: number = spot[0] - shaped.advance / 2;
        for (const part of shaped.parts) {
            const baseline: number = spot[1] + this.metrics.fontBaseline(part.font, part.size, "central", false, false);
            for (let index: number = 0; index < part.glyphs.length; index++) {
                glyphs.push({ x: pen + part.xOffsets[index], y: baseline - part.yOffsets[index], glyph: part.glyphs[index], text: "", font: part.font, size: part.size });
                pen += part.advances[index];
            }
        }
        this.fillText(glyphs, color, opacity, style, true, pdf, EMPHASIS);
        const outlined: Array<PlacedGlyph> = glyphs.filter((placed: PlacedGlyph) => this.colorGlyphs.outlined(placed.font));
        this.strokeLayers(style, EMPHASIS, pdf, (reach: number): Box | undefined => this.ink(outlined, reach), (layer: number, width: number, paint: CssValue, alpha: number, target: PdfPage): void => {
            if (outlined.length > 0) {
                this.outline(outlined, style, EMPHASIS, layer, width, paint, alpha, true, target);
            }
        });
    }

    private markShape(mark: EmphasisStyle, spot: readonly [number, number], size: number, color: CssValue | undefined, opacity: number, style: ComputedStyle,
        pdf: PdfPage): void {
        // The shapes of the glyphs that §3.1 names, drawn in a square of the given size: an open shape is the area between an outer
        // contour and an inner one wound against it, a double circle has a disc or a ring inside its ring, and a sesame is a drop.
        const x: number = spot[0];
        const y: number = spot[1];
        const line: number = 0.08 * size;
        const path: PathData = { verbs: [], points: [] };
        const round: (radiusX: number, radiusY: number, angle: number, open: boolean) => void = (radiusX: number, radiusY: number, angle: number, open: boolean): void => {
            this.ellipse(path, x, y, radiusX, radiusY, angle);
            if (open) {
                this.ellipse(path, x, y, radiusX - line, line - radiusY, angle);
            }
        };
        if (mark.shape === "dot") {
            round(0.19 * size, 0.19 * size, 0, !mark.filled);
        } else if (mark.shape === "circle") {
            round(0.36 * size, 0.36 * size, 0, !mark.filled);
        } else if (mark.shape === "double-circle") {
            round(0.4 * size, 0.4 * size, 0, true);
            round(0.2 * size, 0.2 * size, 0, !mark.filled);
        } else if (mark.shape === "triangle") {
            this.triangle(path, x, y, size, mark.filled ? 0 : line);
        } else {
            round(0.11 * size, 0.3 * size, Math.PI / 7, !mark.filled);
        }
        const evenodd: boolean = this.keywords(this.paintValue(style, EMPHASIS, "fill-rule"))[0] === "evenodd";
        const images: Array<CssValue | undefined> = this.layerImages(style, EMPHASIS, "fill");
        pdf.content.save();
        if (!this.imaged(images) && this.colors.fill(color, style, pdf, opacity)) {
            this.geometry.trace(path, pdf.content);
            pdf.content.fill(evenodd);
        }
        pdf.content.restore();
        const bounds: Box = [x - size / 2, y - size / 2, size, size];
        this.paintImages((target: PdfPage): void => {
            this.geometry.trace(path, target.content);
            target.content.clip(evenodd);
        }, bounds, images, 0, "fill", EMPHASIS, style, opacity, pdf);
        this.strokeShape(style, EMPHASIS, (): PathData => path, bounds, pdf);
    }

    private triangle(path: PathData, x: number, y: number, size: number, line: number): void {
        const half: number = 0.4 * size;
        const top: number = y - 0.36 * size;
        const base: number = y + 0.3 * size;
        path.verbs.push(PathGeometry.MOVE, PathGeometry.LINE, PathGeometry.LINE, PathGeometry.CLOSE);
        path.points.push(x, top, x + half, base, x - half, base);
        if (line <= 0) {
            return;
        }
        // The inner edge at an even distance is the triangle scaled about its incenter.
        const radius: number = half * (base - top) / (half + Math.hypot(half, base - top));
        const centre: number = base - radius;
        const scale: number = (radius - line) / radius;
        path.verbs.push(PathGeometry.MOVE, PathGeometry.LINE, PathGeometry.LINE, PathGeometry.CLOSE);
        path.points.push(x, centre + (top - centre) * scale, x - half * scale, centre + (base - centre) * scale, x + half * scale, centre + (base - centre) * scale);
    }

    private ellipse(path: PathData, x: number, y: number, radiusX: number, radiusY: number, angle: number): void {
        // Four cubic Bézier curves with their control points at 4/3 (√2 - 1) of the radii, turned about the center.
        const handleX: number = KAPPA * radiusX;
        const handleY: number = KAPPA * radiusY;
        const cosine: number = Math.cos(angle);
        const sine: number = Math.sin(angle);
        const corners: ReadonlyArray<readonly [number, number]> = [
            [radiusX, 0], [radiusX, handleY], [handleX, radiusY], [0, radiusY], [-handleX, radiusY], [-radiusX, handleY], [-radiusX, 0],
            [-radiusX, -handleY], [-handleX, -radiusY], [0, -radiusY], [handleX, -radiusY], [radiusX, -handleY], [radiusX, 0]
        ];
        path.verbs.push(PathGeometry.MOVE, PathGeometry.CURVE, PathGeometry.CURVE, PathGeometry.CURVE, PathGeometry.CURVE, PathGeometry.CLOSE);
        for (const [px, py] of corners) {
            path.points.push(x + px * cosine - py * sine, y + px * sine + py * cosine);
        }
    }

    private concatenate(matrix: Transform, pdf: PdfPage): void {
        pdf.content.transform(matrix[0], matrix[1], matrix[2], matrix[3], matrix[4], matrix[5]);
    }

    shapes(line: LineFragment, piece: TextPiece, transform: Transform, decorators: ReadonlyArray<ComputedStyle>, pdf: PdfPage): void {
        // CSS Backgrounds 4 §2.8: the geometry of the text and its decorations, whatever their color, for background-clip: text.
        const text: InlineText = line.sequence.text as InlineText;
        if (this.itemHidden(line.sequence, this.itemAt(line.sequence, text, text.clusters[piece.from]))) {
            return;
        }
        const placement: Placement = this.pieceGlyphs(line, piece, transform);
        const texts: ReadonlyArray<TextPiece> = line.pieces.filter((candidate: TextPiece | BoxFragment): candidate is TextPiece => candidate.kind === "text");
        pdf.content.save();
        this.decorate(line, texts, [piece], transform, decorators, pdf, false);
        this.decorate(line, texts, [piece], transform, decorators, pdf, true);
        if (placement.glyphs.length > 0) {
            if (placement.matrix !== undefined) {
                this.concatenate(placement.matrix, pdf);
            }
            this.show(placement.glyphs, pdf, FILL, true);
        }
        pdf.content.restore();
    }

    private pieceGlyphs(line: LineFragment, piece: TextPiece, transform: Transform): Placement {
        // CSS Writing Modes 4 §5.1: sideways glyphs are drawn as horizontal text turned a quarter, so they are placed in the
        // frame of the text with a matrix that turns it; upright glyphs and combined text keep the page's frame.
        const text: InlineText = line.sequence.text as InlineText;
        const run: TextRun = piece.run;
        const inline: number = (line.inline ?? 0) + piece.inline;
        const block: number = line.block + piece.baseline;
        const start: readonly [number, number] = this.sizes.apply(transform, inline, block);
        const end: readonly [number, number] = this.sizes.apply(transform, inline + piece.inlineSize, block);
        const turn: number = this.turn(line.sequence.style.values);
        const values: Values = line.sequence.items[this.itemAt(line.sequence, text, text.clusters[piece.from])].node.style.values;
        if (turn === 0) {
            const left: number = Math.min(start[0], end[0]);
            const frame: Frame = { at: (pen: number, _glyph: number, offsetX: number, offsetY: number) => [left + pen + offsetX, start[1] - offsetY], alone: false };
            return { glyphs: this.glyphsOf(text, piece, frame), marks: this.spots(text, piece, frame, values, 0) };
        }
        if (run.upright) {
            // §4.2: upright glyphs are aligned on the central baseline, which lies "above" the alphabetic one as far as the
            // font says, and each one hangs from its vertical origin down the line.
            const top: number = Math.min(start[1], end[1]);
            const centre: number = start[0] + turn * this.metrics.fontBaseline(run.font, run.size, "central", true, true);
            const frame: Frame = { at: (pen: number, _glyph: number, offsetX: number, offsetY: number) => [centre + offsetX, top + pen - offsetY], alone: true };
            return { glyphs: this.glyphsOf(text, piece, frame), marks: this.spots(text, piece, frame, values, turn) };
        }
        if (run.combined) {
            return this.composed(line, piece, transform, text, start[0], values);
        }
        const first: readonly [number, number] = this.local(turn, start);
        const last: readonly [number, number] = this.local(turn, end);
        const left: number = Math.min(first[0], last[0]);
        const frame: Frame = { at: (pen: number, _glyph: number, offsetX: number, offsetY: number) => [left + pen + offsetX, first[1] - offsetY], alone: false };
        return { glyphs: this.glyphsOf(text, piece, frame), matrix: turn > 0 ? CLOCKWISE : COUNTERCLOCKWISE, marks: this.spots(text, piece, frame, values, turn) };
    }

    private spots(text: InlineText, piece: TextPiece, frame: Frame, values: Values, turn: number): Array<readonly [number, number]> {
        // CSS Text Decoration 4 §3.4: ruby-like marks centered on each unit, on the given side of the base.
        // They stay upright, so they are put on the page, not in the frame of the glyphs.
        const run: TextRun = piece.run;
        if (piece.leader === true || this.emphasis.style(values) === undefined) {
            return [];
        }
        // §3.4 places them as ruby, outside the content box; upright glyphs are placed from the central baseline, so the edges of the
        // content box, counted from the alphabetic one, are moved to it.
        const content: readonly [number, number] = this.metrics.fontContent(run.font, run.size, run.upright);
        const central: number = run.upright ? this.metrics.fontBaseline(run.font, run.size, "central", true, true) : 0;
        const under: boolean = this.emphasis.isUnder(values);
        const reach: number = (under ? content[1] + central : content[0] - central) + run.size / 4;
        return this.centers(text, piece, values).map((spot: readonly [number, number]): readonly [number, number] => {
            const signed: number = under ? -(reach + spot[1]) : reach + spot[1];
            const center: number = spot[0];
            const point: readonly [number, number] = run.upright ? frame.at(center, -1, signed, 0) : frame.at(center, -1, 0, signed);
            return turn !== 0 && !run.upright ? this.global(turn, point) : point;
        });
    }

    private global(turn: number, point: readonly [number, number]): readonly [number, number] {
        // The matrix that CLOCKWISE or COUNTERCLOCKWISE puts in the content stream, for a point.
        return turn > 0 ? [-point[1], point[0]] : [point[1], -point[0]];
    }

    private centers(text: InlineText, piece: TextPiece, values: Values): Array<readonly [number, number]> {
        // The middle of the glyphs of each typographic character unit that gets a mark, along the line from the start of the
        // piece, placed as placed() places them, and how far the layout moved the mark outward for its ruby and decorations.
        const run: TextRun = piece.run;
        const from: number = text.clusters[piece.from];
        const to: number = piece.to < run.glyphEnd ? text.clusters[piece.to] : run.end;
        const spans: Array<readonly [number, number]> = this.spans.of(text, piece);
        let characters: string = "";
        for (let position: number = from; position < to; position++) {
            characters += String.fromCodePoint(text.codepoints[position]);
        }
        const centers: Array<readonly [number, number]> = [];
        let at: number = 0;
        for (const cluster of this.graphemes.segment(characters)) {
            const length: number = Array.from(cluster.segment).length;
            if (this.emphasis.unit(cluster.segment, values)) {
                let first: number = Number.POSITIVE_INFINITY;
                let last: number = Number.NEGATIVE_INFINITY;
                let lift: number = 0;
                for (let index: number = at; index < at + length; index++) {
                    first = Math.min(first, spans[index][0]);
                    last = Math.max(last, spans[index][1]);
                    lift = Math.max(lift, piece.lifts?.[index] ?? 0);
                }
                centers.push([(first + last) / 2, lift]);
            }
            at += length;
        }
        return centers;
    }

    private glyphsOf(text: InlineText, piece: TextPiece, frame: Frame): Array<PlacedGlyph> {
        return piece.leader === true ? this.leader(text, piece.run, piece, frame) : this.placed(text, piece.run, piece, frame, 0);
    }

    private composed(line: LineFragment, piece: TextPiece, transform: Transform, text: InlineText, baseline: number, values: Values): Placement {
        // §9.1.2: the glyphs are "composed horizontally" in a square of 1em, centered in it along the line and across it on the
        // central baseline; §9.1.3: what is wider than the square is compressed to it.
        const run: TextRun = piece.run;
        const position: number = text.clusters[piece.from];
        const combination: Combination = text.combinations.find((candidate: Combination) => candidate.start <= position && position < candidate.end) as Combination;
        let first: number = Number.POSITIVE_INFINITY;
        let last: number = Number.NEGATIVE_INFINITY;
        for (const other of line.pieces) {
            if (other.kind === "text" && other.run.combined) {
                const at: number = text.clusters[other.from];
                if (at >= combination.start && at < combination.end) {
                    first = Math.min(first, other.inline);
                    last = Math.max(last, other.inline + other.inlineSize);
                }
            }
        }
        const turn: number = this.turn(line.sequence.style.values);
        const centreY: number = this.sizes.apply(transform, (line.inline ?? 0) + (first + last) / 2, line.block + piece.baseline)[1];
        const centreX: number = baseline + turn * this.metrics.fontBaseline(run.font, run.size, "central", true, false);
        const bottom: number = centreY + this.metrics.fontBaseline(run.font, run.size, "central", false, false);
        const composition: Composition = this.composition(text, combination);
        const left: number = centreX - composition.width / 2;
        const placement: Placement = {
            glyphs: this.glyphsOf(text, piece, {
                at: (_pen: number, glyph: number, offsetX: number, offsetY: number) => [left + (composition.offsets.get(glyph) ?? 0) + offsetX, bottom - offsetY], alone: true
            })
        };
        if (combination.scale !== 1) {
            placement.matrix = [combination.scale, 0, 0, 1, (1 - combination.scale) * centreX, 0];
        }
        // §9.1.2: "for other text layout purposes, e.g. emphasis marks, ... the resulting composition is treated as a single glyph", so
        // it gets one mark, beside its square of 1em.
        if (position === combination.start && this.emphasis.style(values) !== undefined && this.emphasis.marked(text.codepoints, combination.start, combination.end, values)) {
            const reach: number = 3 * run.size / 4 + Math.max(0, ...(piece.lifts ?? []));
            placement.marks = [[centreX + (this.emphasis.isUnder(values) ? -reach : reach) * turn, centreY]];
        }
        return placement;
    }

    private composition(text: InlineText, combination: Combination): Composition {
        // UAX #9 rule L2 orders the runs of the composition, which is bidi-isolated (§9.1.2). Its ends carry the slack that the
        // shaper added to make it 1em, which is no part of the glyphs.
        let known: Composition | undefined = this.compositions.get(combination);
        if (known !== undefined) {
            return known;
        }
        const runs: ReadonlyArray<TextRun> = text.runs.filter((run: TextRun) => run.start >= combination.start && run.start < combination.end && run.glyphEnd > run.glyphStart);
        const order: Array<number> = Array.from(runs.keys());
        const levels: ReadonlyArray<number> = runs.map((run: TextRun) => run.level);
        const lowest: number = Math.min(...levels.filter((level: number) => (level & 1) === 1));
        for (let level: number = Math.max(...levels); level >= lowest; level--) {
            for (let from: number = 0; from < order.length; from++) {
                if (levels[order[from]] < level) {
                    continue;
                }
                let to: number = from;
                while (to + 1 < order.length && levels[order[to + 1]] >= level) {
                    to++;
                }
                order.splice(from, to - from + 1, ...order.slice(from, to + 1).reverse());
                from = to;
            }
        }
        const firstGlyph: number = runs.length > 0 ? runs[0].glyphStart : -1;
        const lastGlyph: number = runs.length > 0 ? runs[runs.length - 1].glyphEnd - 1 : -1;
        const offsets: Map<number, number> = new Map<number, number>();
        let width: number = 0;
        for (const index of order) {
            const run: TextRun = runs[index];
            const clusters: Array<Array<number>> = [];
            for (let glyph: number = run.glyphStart; glyph < run.glyphEnd; glyph++) {
                const current: Array<number> | undefined = clusters[clusters.length - 1];
                if (current !== undefined && text.clusters[current[0]] === text.clusters[glyph]) {
                    current.push(glyph);
                } else {
                    clusters.push([glyph]);
                }
            }
            if ((run.level & 1) === 1) {
                clusters.reverse();
            }
            for (const glyph of clusters.flat()) {
                offsets.set(glyph, width);
                width += text.advances[glyph] - (glyph === firstGlyph ? combination.slack / 2 : 0) - (glyph === lastGlyph ? combination.slack / 2 : 0);
            }
        }
        known = { width, offsets };
        this.compositions.set(combination, known);
        return known;
    }

    textInk(line: LineFragment, piece: TextPiece, transform: Transform, stroked: boolean): Box | undefined {
        // Sideways glyphs are placed in the frame of the text, which the matrix of their placement turns to the page.
        const text: InlineText = line.sequence.text as InlineText;
        const style: ComputedStyle = line.sequence.items[this.itemAt(line.sequence, text, text.clusters[piece.from])].node.style;
        const placement: Placement = this.pieceGlyphs(line, piece, transform);
        const filled: Box | undefined = this.ink(placement.glyphs, 0);
        return this.mapped(stroked ? this.union(filled, this.strokeBounds(placement.glyphs, style)) : filled, placement.matrix);
    }

    private strokeBounds(glyphs: ReadonlyArray<PlacedGlyph>, style: ComputedStyle): Box | undefined {
        // CSS Fill and Stroke 3 §3.3.3: the stroke-box is "the bounding box of the text glyph stroke outlines"; an inset
        // stroke stays inside the glyphs, and only a reach bounds the strokes that the viewer draws for a standard font.
        const align: string = this.keywords(this.paintValue(style, "", "stroke-align"))[0] ?? "center";
        if (align === "inset") {
            return undefined;
        }
        const widths: ReadonlyArray<CssValue> = this.items(this.paintValue(style, "", "stroke-width"));
        if (widths.length === 0) {
            return undefined;
        }
        const layers: number = Math.max(this.items(this.paintValue(style, "", "stroke-color")).length, this.items(this.paintValue(style, "", "stroke-image")).length);
        let box: Box | undefined;
        for (let layer: number = 0; layer < layers; layer++) {
            const width: number = this.sizes.pixels(widths[layer % widths.length], this.scaledViewport());
            if (width <= 0) {
                continue;
            }
            const stroke: StrokeStyle = this.strokeOf(style, "", layer, align === "center" ? width : 2 * width, false);
            for (const placed of glyphs) {
                const path: PathData | undefined = this.glyphPath(placed);
                box = this.union(box, path === undefined ? this.ink([placed], this.reach(stroke))
                    : this.pathsInk([this.geometry.strokeOutline(path, stroke, FLATNESS, PathGeometry.IDENTITY3)]));
            }
        }
        return box;
    }

    lineInk(line: LineFragment, transform: Transform, decorators: ReadonlyArray<ComputedStyle>): Box | undefined {
        // CSS Overflow 3 §2.2: the ink of text is what painting it reaches: the glyphs with their strokes, the decorations with theirs, the
        // emphasis marks, and the outer shadows (CSS Text Decoration 4 §4), whose blur reaches three deviations of half the blur radius.
        const texts: Array<TextPiece> = line.pieces.filter((piece: TextPiece | BoxFragment): piece is TextPiece => piece.kind === "text");
        const text: InlineText = line.sequence.text as InlineText;
        const turn: number = this.turn(line.sequence.style.values);
        let box: Box | undefined;
        for (const piece of texts) {
            const index: number = this.itemAt(line.sequence, text, text.clusters[piece.from]);
            const style: ComputedStyle = line.sequence.items[index].node.style;
            if (this.itemHidden(line.sequence, index)) {
                continue;
            }
            const placement: Placement = this.pieceGlyphs(line, piece, transform);
            let own: Box | undefined = this.mapped(this.ink(placement.glyphs, this.strokeReach(style, "")), placement.matrix);
            // §3.1: a mark is half the size of the text, centered on its spot.
            const half: number = piece.run.size / 4 + this.strokeReach(style, EMPHASIS);
            for (const spot of placement.marks ?? []) {
                own = this.union(own, [spot[0] - half, spot[1] - half, 2 * half, 2 * half]);
            }
            this.collected = [];
            this.decorate(line, texts, [piece], transform, decorators, undefined, false);
            this.decorate(line, texts, [piece], transform, decorators, undefined, true);
            const decorations: Array<PathData> = this.collected.map((path: PathData): PathData => this.mapPath(path, (point: readonly [number, number]) => turn === 0 ? point
                : this.global(turn, point)));
            delete this.collected;
            const lines: Box | undefined = this.pathsInk(decorations);
            if (lines !== undefined) {
                let reach: number = 0;
                for (const owner of [...decorators, ...(this.chain(line.sequence)[index] ?? [])]) {
                    reach = Math.max(reach, this.strokeReach(owner, DECORATION));
                }
                own = this.union(own, [lines[0] - reach, lines[1] - reach, lines[2] + 2 * reach, lines[3] + 2 * reach]);
            }
            box = this.union(box, own);
            for (const shadow of own === undefined ? [] : this.shadowsOf(style)) {
                const reach: number = 3 * shadow.blur / 2 + shadow.spread;
                if (!shadow.inset && own !== undefined) {
                    box = this.union(box, [own[0] + shadow.x - reach, own[1] + shadow.y - reach, own[2] + 2 * reach, own[3] + 2 * reach]);
                }
            }
        }
        return box;
    }

    private strokeReach(style: ComputedStyle, prefix: string): number {
        // The widest stroke counts at twice its width, which is what an outside stroke-align draws.
        let reach: number = 0;
        for (const value of this.items(this.paintValue(style, prefix, "stroke-width"))) {
            const width: number = this.sizes.pixels(value, this.scaledViewport());
            reach = width > 0 ? Math.max(reach, this.reach(this.strokeOf(style, prefix, 0, 2 * width, false))) : reach;
        }
        return reach;
    }

    private mapped(box: Box | undefined, matrix: Transform | undefined): Box | undefined {
        if (box === undefined || matrix === undefined) {
            return box;
        }
        let result: Box | undefined;
        for (const [x, y] of [[box[0], box[1]], [box[0] + box[2], box[1]], [box[0], box[1] + box[3]], [box[0] + box[2], box[1] + box[3]]]) {
            result = this.union(result, [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5], 0, 0]);
        }
        return result;
    }

    private union(first: Box | undefined, second: Box | undefined): Box | undefined {
        if (first === undefined || second === undefined) {
            return first ?? second;
        }
        const left: number = Math.min(first[0], second[0]);
        const top: number = Math.min(first[1], second[1]);
        return [left, top, Math.max(first[0] + first[2], second[0] + second[2]) - left, Math.max(first[1] + first[3], second[1] + second[3]) - top];
    }

    glyphsInk(glyphs: ReadonlyArray<SingleGlyph>, transform: Transform, style: ComputedStyle): Box | undefined {
        return this.ink(this.singleGlyphs(glyphs, transform), this.strokeReach(style, ""));
    }

    private singleGlyphs(glyphs: ReadonlyArray<SingleGlyph>, transform: Transform): Array<PlacedGlyph> {
        return glyphs.map((glyph: SingleGlyph): PlacedGlyph => {
            const start: readonly [number, number] = this.sizes.apply(transform, glyph.inline, glyph.baseline);
            const end: readonly [number, number] = this.sizes.apply(transform, glyph.inline + glyph.advance, glyph.baseline);
            return { x: Math.min(start[0], end[0]), y: start[1], glyph: glyph.glyph, text: glyph.text, font: glyph.font, size: glyph.size };
        });
    }

    paintGlyphs(glyphs: ReadonlyArray<SingleGlyph>, style: ComputedStyle, transform: Transform, pdf: PdfPage): void {
        // Glyphs placed one by one, such as the parts of a stretched symbol, are filled and stroked as the other text is.
        if (this.hidden(style) || glyphs.length === 0) {
            return;
        }
        const placed: Array<PlacedGlyph> = this.singleGlyphs(glyphs, transform);
        this.placedLine = undefined;
        this.placedPiece = undefined;
        const filled: boolean = this.fillText(placed, style.values["fill-color"], this.opacity(style.values["fill-opacity"]), style, false, pdf);
        this.strokeText(placed, style, filled, pdf);
    }

    singleShapes(glyphs: ReadonlyArray<SingleGlyph>, transform: Transform, pdf: PdfPage): void {
        // CSS Backgrounds 4 §2.8: glyphs placed one by one are text of the element too, so their geometry is part of background-clip: text.
        if (glyphs.length === 0) {
            return;
        }
        pdf.content.save();
        this.show(this.singleGlyphs(glyphs, transform), pdf, FILL, true);
        pdf.content.restore();
    }

    private layerImages(style: ComputedStyle, prefix: string, kind: string): Array<CssValue | undefined> {
        // CSS Fill and Stroke 3 §3.1: none is a layer too, so it keeps its place in the list; §2.1: child names a paint server
        // child, which a box of the document never has, so it behaves as none.
        const painter: ImagePainter | undefined = this.painter;
        return this.items(this.paintValue(style, prefix, kind + "-image")).map((image: CssValue): CssValue | undefined =>
            painter === undefined || image.kind === "ident" || (image.kind === "function" && image.name.toLowerCase() === "child") || painter.natural(image, style) === undefined
                ? undefined : image);
    }

    private tileAt(style: ComputedStyle, prefix: string, kind: string, index: number, painter: ImagePainter): TileLayer {
        const positions: ReadonlyArray<CssValue> = this.items(this.paintValue(style, prefix, kind + "-position"));
        const sizes: ReadonlyArray<CssValue> = this.items(this.paintValue(style, prefix, kind + "-size"));
        const repeats: ReadonlyArray<CssValue> = this.items(this.paintValue(style, prefix, kind + "-repeat"));
        return painter.maskTile(positions[index % positions.length], sizes[index % sizes.length], repeats[index % repeats.length]);
    }

    private imaged(images: ReadonlyArray<CssValue | undefined>): boolean {
        // §3.3.1: "the fill color must only be drawn if the final layer of fill-image is none or an invalid image."
        return images.length > 0 && images[images.length - 1] !== undefined;
    }

    private paintImages(clip: (target: PdfPage) => void, ink: Box, images: ReadonlyArray<CssValue | undefined>, first: number, kind: string, prefix: string,
        style: ComputedStyle, opacity: number, pdf: PdfPage): void {
        // §3.3.3: "the fill color/images are intersected with the glyph areas of the affected text".
        const painter: ImagePainter | undefined = this.painter;
        if (painter === undefined || !images.some((image: CssValue | undefined) => image !== undefined)) {
            return;
        }
        // The clip and the mask are in the frame of the glyphs, which is turned for sideways text; a tiling pattern is placed in the default
        // space of the page, so the images are drawn in the frame of the page.
        const turn: number = this.placedTurn;
        const corner: readonly [number, number] = turn === 0 ? [ink[0], ink[1]] : this.global(turn, [ink[0], ink[1]]);
        const opposite: readonly [number, number] = turn === 0 ? [ink[0] + ink[2], ink[1] + ink[3]] : this.global(turn, [ink[0] + ink[2], ink[1] + ink[3]]);
        const painting: Rectangle = { x: Math.min(corner[0], opposite[0]), y: Math.min(corner[1], opposite[1]), width: Math.abs(opposite[0] - corner[0]), height: Math.abs(opposite[1] - corner[1]) };
        const area: Rectangle = this.origin(kind, prefix, style, painting);
        pdf.content.save();
        clip(pdf);
        if (opacity < 1) {
            pdf.content.graphicsState(pdf.useState(opacity, opacity, "Normal"));
        }
        if (turn !== 0) {
            this.concatenate(turn > 0 ? COUNTERCLOCKWISE : CLOCKWISE, pdf);
        }
        for (let index: number = images.length - 1; index >= 0; index--) {
            const image: CssValue | undefined = images[index];
            if (image !== undefined) {
                pdf.content.save();
                painter.tile(image, this.tileAt(style, prefix, kind, first + index, painter), area, painting, this.base, style, pdf);
                pdf.content.restore();
            }
        }
        pdf.content.restore();
    }

    private origin(kind: string, prefix: string, style: ComputedStyle, ink: Rectangle): Rectangle {
        // §3.3.3: match-parent "use the same fill positioning area as the parent. If it has no parent, use the initial containing block."
        const owners: Array<ComputedStyle> = [];
        const fragments: Array<BoxFragment | undefined> = [];
        const transforms: Array<Transform> = [];
        const frames: Array<number> = [];
        const lines: Array<LineFragment | undefined> = [];
        const line: LineFragment | undefined = this.placedLine;
        const piece: TextPiece | undefined = this.placedPiece;
        if (line !== undefined && piece !== undefined) {
            const opens: Array<ComputedStyle> = [];
            for (const item of line.sequence.items.slice(0, this.placedIndex)) {
                if (item.kind === "open") {
                    opens.push(item.node.style);
                } else if (item.kind === "close") {
                    opens.pop();
                }
            }
            for (let index: number = opens.length - 1; index >= 0; index--) {
                owners.push(opens[index]);
                fragments.push(this.inlineFragment(line, piece, opens[index]));
                transforms.push(this.placedTransform);
                frames.push(0);
                lines.push(line);
            }
        }
        for (let index: number = this.enclosingFragments.length - 1; index >= 0; index--) {
            owners.push(this.enclosingFragments[index].box.style);
            fragments.push(this.enclosingFragments[index]);
            transforms.push(this.enclosingTransforms[index]);
            frames.push(this.enclosingFrames[index]);
            lines.push(undefined);
        }
        for (let index: number = Math.max(owners.indexOf(style), 0); index < owners.length; index++) {
            const owner: ComputedStyle = owners[index];
            const keyword: string = this.keywords(this.paintValue(owner, prefix, kind + "-origin"))[0] ?? "match-parent";
            if (keyword === "match-parent") {
                continue;
            }
            const fragment: BoxFragment | undefined = fragments[index];
            const mode: string = this.keywords(this.paintValue(owner, prefix, kind + "-break"))[0] ?? "bounding-box";
            if (keyword === "fill-box" || keyword === "stroke-box") {
                // "For CSS boxes, use the bounding box of the text glyph outlines of the element and all in-flow or floated descendants".
                const text: Rectangle | undefined = fragment === undefined ? undefined
                    : this.textOf?.(fragment, transforms[index], frames[index], lines[index], keyword === "stroke-box", mode);
                if (text !== undefined) {
                    return text;
                }
                const reach: number = keyword === "stroke-box" ? this.strokeReach(owner, prefix) : 0;
                return { x: ink.x - reach, y: ink.y - reach, width: ink.width + 2 * reach, height: ink.height + 2 * reach };
            }
            if (fragment !== undefined && this.areaOf !== undefined) {
                return this.areaOf(fragment, transforms[index], keyword, lines[index], mode);
            }
        }
        return { x: this.initial[0], y: this.initial[1], width: this.initial[2], height: this.initial[3] };
    }

    private inlineFragment(line: LineFragment, piece: TextPiece, style: ComputedStyle): BoxFragment | undefined {
        for (const candidate of line.pieces) {
            if (candidate.kind === "box" && candidate.box.style === style && candidate.inline - TOLERANCE <= piece.inline
                && piece.inline + piece.inlineSize <= candidate.inline + candidate.inlineSize + TOLERANCE) {
                return candidate;
            }
        }
        return undefined;
    }

    private fillText(glyphs: ReadonlyArray<PlacedGlyph>, color: CssValue | undefined, opacity: number, style: ComputedStyle, replica: boolean, pdf: PdfPage,
        prefix: string = ""): boolean {
        // CSS Fill and Stroke 3 §3.3.1: the fill color is drawn when the final layer of fill-image is none, and §3.4.1:
        // fill-opacity is "the opacity of the painting operation used to fill".
        const images: Array<CssValue | undefined> = this.layerImages(style, prefix, "fill");
        pdf.content.save();
        const filled: boolean = !this.imaged(images) && this.colors.fill(color, style, pdf, opacity);
        const colored: Set<PlacedGlyph> = new Set<PlacedGlyph>(filled ? glyphs.filter((placed: PlacedGlyph) => this.colorGlyphs.colored(placed.font, placed.glyph)) : []);
        // A font without outlines is written with no font program, so a viewer would fill its glyphs with another font's;
        // such a glyph that has no color image is only text.
        const plain: Array<PlacedGlyph> = filled ? glyphs.filter((placed: PlacedGlyph) => !colored.has(placed) && this.colorGlyphs.outlined(placed.font)) : [];
        if (plain.length > 0) {
            this.show(plain, pdf, FILL, replica);
        }
        pdf.content.restore();
        // OpenType COLR: a color glyph is shown "prior to final presentation of glyphs" instead of its base glyph, which
        // stays as invisible text for its characters.
        const invisible: Array<PlacedGlyph> = filled ? glyphs.filter((placed: PlacedGlyph) => colored.has(placed) === this.colorGlyphs.outlined(placed.font)) : [];
        if (invisible.length > 0) {
            pdf.content.save();
            this.show(invisible, pdf, INVISIBLE, replica);
            pdf.content.restore();
        }
        if (colored.size > 0) {
            this.colorGlyphs.paint([...colored], style, opacity, pdf);
        }
        const area: Box | undefined = images.some((image: CssValue | undefined) => image !== undefined) ? this.ink(glyphs, 0) : undefined;
        if (area !== undefined) {
            this.paintImages((target: PdfPage): void => this.show(glyphs, target, CLIP, true), area, images, 0, "fill", prefix, style, opacity, pdf);
        }
        return filled;
    }

    private strokeText(glyphs: ReadonlyArray<PlacedGlyph>, style: ComputedStyle, filled: boolean, pdf: PdfPage): void {
        // Text that no fill and no stroke shows as text is still written, invisible (ISO 32000-2 §9.3.6, mode 3), so that it
        // can be found and copied.
        let shown: boolean = filled;
        const outlined: Array<PlacedGlyph> = glyphs.filter((placed: PlacedGlyph) => this.colorGlyphs.outlined(placed.font));
        this.strokeLayers(style, "", pdf, (reach: number): Box | undefined => this.ink(outlined, reach), (layer: number, width: number, color: CssValue, opacity: number, target: PdfPage): void => {
            // A stroke drawn as the mask of an image is not text, so it never counts as what shows the glyphs.
            if (outlined.length > 0 && this.outline(outlined, style, "", layer, width, color, opacity, target === pdf ? shown : true, target) && target === pdf) {
                shown = true;
            }
        });
        // A stroke shows only the glyphs that have outlines, so without a fill the others stay text alone.
        const unshown: ReadonlyArray<PlacedGlyph> = !shown ? glyphs : (filled ? [] : glyphs.filter((placed: PlacedGlyph) => !this.colorGlyphs.outlined(placed.font)));
        if (unshown.length > 0) {
            // The text rendering mode is part of the graphics state, which outlives the text object.
            pdf.content.save();
            this.show(unshown, pdf, INVISIBLE, false);
            pdf.content.restore();
        }
    }

    private strokeLayers(style: ComputedStyle, prefix: string, pdf: PdfPage, ink: (reach: number) => Box | undefined,
        draw: (layer: number, width: number, color: CssValue, opacity: number, target: PdfPage) => void): void {
        // §4: strokes are drawn over the fill; §4.1: there are as many layers as values in the longer of stroke-image and
        // stroke-color, the two lists matched from their ends, and the last layer is drawn first.
        const colors: ReadonlyArray<CssValue> = this.items(this.paintValue(style, prefix, "stroke-color"));
        const pictures: ReadonlyArray<CssValue | undefined> = this.layerImages(style, prefix, "stroke");
        const widths: ReadonlyArray<CssValue> = this.items(this.paintValue(style, prefix, "stroke-width"));
        const count: number = Math.max(colors.length, pictures.length);
        const opacity: number = this.opacity(this.paintValue(style, prefix, "stroke-opacity"));
        for (let layer: number = count - 1; layer >= 0; layer--) {
            // CSS Backgrounds 3 §3.1: a list with too few values repeats; §4.2.1: "A zero value causes no stroke to be painted".
            const width: number = widths.length === 0 ? 0 : this.sizes.pixels(widths[layer % widths.length], this.scaledViewport());
            const color: CssValue | undefined = colors[layer - count + colors.length];
            if (width <= 0) {
                continue;
            }
            // §4.4.1: "Stroke colors are only drawn if the stroke-image on the corresponding layer is none or an invalid image."
            const picture: CssValue | undefined = pictures[layer - count + pictures.length];
            if (picture !== undefined) {
                this.strokeImage(picture, layer, width, opacity, style, prefix, ink, draw, pdf);
            } else if (color !== undefined) {
                pdf.content.save();
                draw(layer, width, color, opacity, pdf);
                pdf.content.restore();
            }
        }
    }

    private strokeImage(picture: CssValue, layer: number, width: number, opacity: number, style: ComputedStyle, prefix: string,
        ink: (reach: number) => Box | undefined, draw: (layer: number, width: number, color: CssValue, opacity: number, target: PdfPage) => void, pdf: PdfPage): void {
        // PDF cannot clip to a stroke, so the alpha of a group that holds it is a soft mask (ISO 32000-2 §11.6.5.2).
        const align: string = this.keywords(this.paintValue(style, prefix, "stroke-align"))[0] ?? "center";
        const area: Box | undefined = ink(this.reach(this.strokeOf(style, prefix, layer, align === "center" ? width : 2 * width, align === "inset")));
        if (area === undefined) {
            return;
        }
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        form.content.save();
        draw(layer, width, OPAQUE_BLACK, 1, form);
        form.content.restore();
        const mask: ImageResource = this.document.finishForm(form, area, PathGeometry.IDENTITY);
        this.paintImages((target: PdfPage): void => {
            target.content.graphicsState(target.useMask(mask.object, false));
        }, area, [picture], layer, "stroke", prefix, style, opacity, pdf);
    }

    private outline(glyphs: ReadonlyArray<PlacedGlyph>, style: ComputedStyle, prefix: string, layer: number, width: number, color: CssValue, opacity: number,
        shown: boolean, pdf: PdfPage): boolean {
        // §4.2.2: an inset or outset stroke lies inside or outside the outline, so it is drawn twice as wide and kept to the
        // glyphs or to what is around them. What PDF's stroke draws is drawn by it; the rest is the stroke shape, filled.
        const align: string = this.keywords(this.paintValue(style, prefix, "stroke-align"))[0] ?? "center";
        const stroke: StrokeStyle = this.strokeOf(style, prefix, layer, align === "center" ? width : 2 * width, align === "inset");
        if (align !== "inset" && this.drawable(stroke)) {
            // SVG 2 §11.9: the equivalent path of text has "one subpath per glyph" around its shape, and PDF strokes a glyph's
            // contours as they are, so a run with a glyph whose contours overlap is stroked as a path.
            const path: PathData | undefined = glyphs.some((placed: PlacedGlyph) => this.outlines.overlapping(placed.font, placed.glyph) !== undefined)
                ? this.glyphPaths(glyphs) : undefined;
            const draw: (target: PdfPage) => boolean = (target: PdfPage): boolean => {
                if (path === undefined) {
                    this.show(glyphs, target, STROKE, shown);
                    return true;
                }
                this.geometry.trace(path, target.content);
                target.content.stroke();
                return false;
            };
            const alpha: number = (this.colors.color(color, style)?.[2] ?? 0) * opacity;
            const area: Box | undefined = alpha > 0 && alpha < 1 && glyphs.length > 1 ? this.ink(glyphs, this.reach(stroke)) : undefined;
            if (area !== undefined) {
                // §4.6.2: the stroke shape of the text is one area, and PDF strokes glyph by glyph; ISO 32000-2 §11.6.4.3 NOTE 2:
                // an alpha constant on overlapping objects compounds "in the area of overlap", so a group takes the alpha once.
                const form: PdfPage = this.document.startForm(area[2], area[3], false);
                this.colors.solid(color, style, form, true);
                this.pdfStroke(stroke, form);
                if (align === "outset") {
                    this.exclude(glyphs, this.reach(stroke), form);
                }
                const text: boolean = draw(form);
                pdf.content.graphicsState(pdf.useState(alpha, 1, "Normal"));
                pdf.content.paintXObject(pdf.useImage(this.document.finishForm(form, area, PathGeometry.IDENTITY)));
                return text;
            }
            if (!this.colors.stroke(color, style, pdf, opacity)) {
                return false;
            }
            this.pdfStroke(stroke, pdf);
            if (align === "outset") {
                this.exclude(glyphs, this.reach(stroke), pdf);
            }
            return draw(pdf);
        }
        const path: PathData | undefined = this.glyphPaths(glyphs);
        if (path === undefined) {
            return this.viewerStroke(glyphs, align, stroke, style, color, opacity, shown, pdf);
        }
        if (!this.colors.fill(color, style, pdf, opacity)) {
            return false;
        }
        if (align === "inset") {
            this.geometry.trace(path, pdf.content);
            pdf.content.clip(false);
        } else if (align === "outset") {
            this.exclude(glyphs, this.reach(stroke), pdf);
        }
        this.geometry.trace(this.geometry.strokeOutline(path, stroke, FLATNESS, PathGeometry.IDENTITY3), pdf.content);
        pdf.content.fill(false);
        return false;
    }

    private viewerStroke(glyphs: ReadonlyArray<PlacedGlyph>, align: string, stroke: StrokeStyle, style: ComputedStyle, color: CssValue, opacity: number, shown: boolean,
        pdf: PdfPage): boolean {
        // A standard font has only metrics and its glyphs are the viewer's, so only the viewer can clip to them or stroke them.
        const nearest: StrokeStyle = align === "inset" ? { width: stroke.width, cap: stroke.cap, extension: stroke.extension, shape: stroke.shape, limit: stroke.limit }
            : { width: stroke.width, cap: stroke.cap, extension: "miter", shape: "fallback", limit: stroke.limit };
        if (stroke.dashes !== undefined) {
            nearest.dashes = stroke.dashes;
        }
        // §4.2.4: a miter join past the limit takes the shape of its second keyword; PDF's miter join becomes a bevel, and the
        // round one is the union of a miter stroke and a round-join stroke, since the miter covers the round join inside the limit
        // and the round join covers the bevel past it.
        const passes: Array<StrokeStyle> = [nearest];
        if (align !== "inset" && stroke.extension !== "crop" && stroke.shape === "round") {
            const rounded: StrokeStyle = { width: stroke.width, cap: stroke.cap, extension: "crop", shape: "round", limit: stroke.limit };
            if (stroke.dashes !== undefined) {
                rounded.dashes = stroke.dashes;
            }
            passes.unshift(rounded);
        }
        const alpha: number = passes.length > 1 ? (this.colors.color(color, style)?.[2] ?? 0) * opacity : 1;
        const area: Box | undefined = alpha > 0 && alpha < 1 ? this.ink(glyphs, this.reach(stroke)) : undefined;
        const paint: (target: PdfPage) => void = (target: PdfPage): void => {
            if (align === "inset") {
                this.show(glyphs, target, CLIP, true);
            } else if (align === "outset") {
                this.exclude(glyphs, this.reach(stroke), target);
            }
            passes.forEach((pass: StrokeStyle, index: number) => {
                this.pdfStroke(pass, target);
                this.show(glyphs, target, STROKE, index > 0 || shown);
            });
        };
        if (area !== undefined) {
            // ISO 32000-2 §11.6.4.3 NOTE 2: an alpha constant on overlapping objects compounds in the overlap, so the two strokes
            // are a group that takes the alpha once.
            const form: PdfPage = this.document.startForm(area[2], area[3], false);
            this.colors.solid(color, style, form, true);
            paint(form);
            pdf.content.graphicsState(pdf.useState(alpha, 1, "Normal"));
            pdf.content.paintXObject(pdf.useImage(this.document.finishForm(form, area, PathGeometry.IDENTITY)));
            return true;
        }
        if (!this.colors.stroke(color, style, pdf, opacity)) {
            return false;
        }
        paint(pdf);
        return true;
    }

    private glyphPaths(glyphs: ReadonlyArray<PlacedGlyph>): PathData | undefined {
        const path: PathData = { verbs: [], points: [] };
        for (const placed of glyphs) {
            const outline: PathData | undefined = this.glyphPath(placed);
            if (outline === undefined) {
                return undefined;
            }
            path.verbs.push(...outline.verbs);
            path.points.push(...outline.points);
        }
        return path;
    }

    private glyphShapes(glyphs: ReadonlyArray<PlacedGlyph>): Array<PathData> | undefined {
        // Each glyph apart, since the outlines of two glyphs can wind in opposite senses where they overlap.
        const shapes: Array<PathData> = [];
        for (const placed of glyphs) {
            const outline: PathData | undefined = this.glyphPath(placed);
            if (outline === undefined) {
                return undefined;
            }
            if (outline.verbs.length > 0) {
                shapes.push(outline);
            }
        }
        return shapes;
    }

    private glyphPath(placed: PlacedGlyph): PathData | undefined {
        // A glyph's stroke follows the outline of its area, which differs from its contours where they overlap.
        const outline: PathData | undefined = this.outlines.overlapping(placed.font, placed.glyph) ?? this.outlines.path(placed.font, placed.glyph);
        if (outline === undefined) {
            return undefined;
        }
        const scale: number = placed.size / placed.font.metrics.unitsPerEm;
        const skew: number = Math.tan((placed.font.skew ?? 0) * Math.PI / 180);
        const points: Array<number> = [];
        for (let index: number = 0; index < outline.points.length; index += 2) {
            points.push(placed.x + (outline.points[index] + skew * outline.points[index + 1]) * scale, placed.y - outline.points[index + 1] * scale);
        }
        return { verbs: outline.verbs, points };
    }

    private strokeOf(style: ComputedStyle, prefix: string, layer: number, width: number, inset: boolean): StrokeStyle {
        // §4.2.4: an omitted extension is crop and an omitted limit shape fallback. §4.3.3: corner dashes and justification
        // change a dash pattern, so they count only with one.
        const keywords: ReadonlyArray<string> = this.keywords(this.paintValue(style, prefix, "stroke-linejoin"));
        const limit: CssValue | undefined = this.paintValue(style, prefix, "stroke-miterlimit");
        // §4.2.2: an inset stroke ignores stroke-linejoin; SVG Strokes, which §4.2.2 comes from, gives its area as the outline "offset
        // orthogonal from the outline into the fill area", which goes round a corner where the fill is on its outer side.
        const stroke: StrokeStyle = {
            width, cap: this.keywords(this.paintValue(style, prefix, "stroke-linecap"))[0] ?? "butt",
            extension: inset ? "crop" : keywords.find((keyword: string) => keyword === "crop" || keyword === "arcs" || keyword === "miter") ?? "crop",
            shape: inset ? "round" : keywords.find((keyword: string) => keyword === "bevel" || keyword === "round" || keyword === "fallback") ?? "fallback",
            limit: limit !== undefined && limit.kind === "number" ? limit.value : MITER_LIMIT
        };
        const dashes: readonly [ReadonlyArray<number>, number] | undefined = this.dashes(style, prefix, layer);
        if (dashes === undefined) {
            return stroke;
        }
        stroke.dashes = dashes;
        const corner: CssValue | undefined = this.paintValue(style, prefix, "stroke-dash-corner");
        if (!this.isNone(corner)) {
            stroke.corner = this.sizes.pixels(corner as CssValue, 0);
        }
        const justify: ReadonlyArray<string> = this.keywords(this.paintValue(style, prefix, "stroke-dash-justify"));
        if (justify.length > 0 && !justify.includes("none")) {
            stroke.justify = {
                mode: justify.includes("stretch") ? "stretch" : (justify.includes("compress") ? "compress" : ""), dashes: justify.includes("dashes"),
                gaps: justify.includes("gaps")
            };
        }
        return stroke;
    }

    private drawable(stroke: StrokeStyle): boolean {
        // §4.2.4: crop forces the miter limit to 1, which leaves the bevel or the round corner, and miter fallback becomes a
        // bevel past the limit, as the PDF miter join does; the other joins and the dash corners are not PDF's.
        return (stroke.extension === "crop" || (stroke.extension === "miter" && stroke.shape === "fallback")) && stroke.corner === undefined && stroke.justify === undefined;
    }

    private pdfStroke(stroke: StrokeStyle, pdf: PdfPage): void {
        const crop: boolean = stroke.extension === "crop";
        pdf.content.lineWidth(stroke.width);
        pdf.content.lineCap(CAPS[stroke.cap] ?? 0);
        pdf.content.lineJoin(crop ? (stroke.shape === "round" ? ROUND_JOIN : BEVEL_JOIN) : MITER_JOIN);
        pdf.content.miterLimit(crop ? 1 : stroke.limit);
        if (stroke.dashes !== undefined) {
            pdf.content.dash(stroke.dashes[0], stroke.dashes[1]);
        }
    }

    private reach(stroke: StrokeStyle): number {
        // ISO 32000-2 §8.4.3.5: a miter reaches half the line width times the miter limit from the outline, a square cap half
        // the width times the square root of two; the round end of a cut join adds at most half the width to the limit.
        const half: number = stroke.width / 2;
        const join: number = stroke.extension === "crop" ? 1 : stroke.limit + (stroke.shape === "round" ? 1 : 0);
        return half * Math.max(join, stroke.cap === "square" ? Math.SQRT2 : 1);
    }

    private dashes(style: ComputedStyle, prefix: string, layer: number): readonly [ReadonlyArray<number>, number] | undefined {
        // §4.1: each stroke layer has its own list, repeated as those of background layers are. §4.6.3: an odd list is repeated,
        // a list that adds up to zero is none, and a negative offset counts back from the end of the pattern.
        const value: CssValue | undefined = this.paintValue(style, prefix, "stroke-dasharray");
        if (this.isNone(value)) {
            return undefined;
        }
        const groups: ReadonlyArray<CssValue> = this.items(value);
        const group: CssValue = groups[layer % groups.length];
        if (this.isNone(group)) {
            return undefined;
        }
        const basis: number = this.scaledViewport();
        const lengths: ReadonlyArray<number> = (group.kind === "list" ? group.items : [group]).map((item: CssValue) => this.sizes.pixels(item, basis));
        // ISO 32000-2 §8.4.3.6 restarts the pattern at each subpath, as §4.3.1 asks.
        const pattern: ReadonlyArray<number> = lengths.length % 2 === 1 ? [...lengths, ...lengths] : lengths;
        const sum: number = pattern.reduce((total: number, length: number) => total + length, 0);
        if (sum <= 0) {
            return undefined;
        }
        const offset: CssValue | undefined = this.paintValue(style, prefix, "stroke-dashoffset");
        const phase: number = offset === undefined ? 0 : this.sizes.pixels(offset, basis) % sum;
        return [pattern, phase < 0 ? phase + sum : phase];
    }

    private exclude(glyphs: ReadonlyArray<PlacedGlyph>, reach: number, pdf: PdfPage): void {
        // A soft mask that is white around the glyphs and black on them; ISO 32000-2 §11.6.5.2: outside the bounding box of
        // the group the mask takes the black of its backdrop, so the box holds all the stroke can reach.
        const area: Box | undefined = this.ink(glyphs, reach);
        if (area === undefined) {
            return;
        }
        const form: PdfPage = this.document.startForm(area[2], area[3], false);
        form.content.fillSpace(form.useColorSpace(PdfColorSpaces.GRAY));
        form.content.fillColor([1]);
        form.content.rectangle(area[0], area[1], area[2], area[3]);
        form.content.fill(false);
        form.content.fillColor([0]);
        this.show(glyphs, form, FILL, true);
        this.document.applyMask(pdf, form, area, true);
    }

    private ink(glyphs: ReadonlyArray<PlacedGlyph>, reach: number): Box | undefined {
        // The bounding box of each glyph's outline, from font units to the font size and with y going down.
        let left: number = Number.POSITIVE_INFINITY;
        let top: number = Number.POSITIVE_INFINITY;
        let right: number = Number.NEGATIVE_INFINITY;
        let bottom: number = Number.NEGATIVE_INFINITY;
        for (const placed of glyphs) {
            const bounds: OutlineBounds | undefined = this.outlines.bounds(placed.font, placed.glyph);
            if (bounds !== undefined) {
                const scale: number = placed.size / placed.font.metrics.unitsPerEm;
                const skew: number = Math.tan((placed.font.skew ?? 0) * Math.PI / 180);
                left = Math.min(left, placed.x + (bounds.xMin + Math.min(skew * bounds.yMin, skew * bounds.yMax)) * scale);
                right = Math.max(right, placed.x + (bounds.xMax + Math.max(skew * bounds.yMin, skew * bounds.yMax)) * scale);
                top = Math.min(top, placed.y - bounds.yMax * scale);
                bottom = Math.max(bottom, placed.y - bounds.yMin * scale);
            }
        }
        return left > right ? undefined : [left - reach, top - reach, right - left + 2 * reach, bottom - top + 2 * reach];
    }

    private scaledViewport(): number {
        // §4.2.1: percentages are relative to "the geometric mean of the viewport width and height".
        return Math.sqrt(this.viewport.width * this.viewport.height);
    }

    private opacity(value?: CssValue): number {
        // §3.4.1 and §4.5.1: "the specified value converted to a <number>, clamped to the range [0,1]".
        const amount: number = value === undefined ? 1 : (value.kind === "number" ? value.value : (value.kind === "percentage" ? value.value / 100 : 1));
        return Math.min(1, Math.max(0, amount));
    }

    private items(value?: CssValue): ReadonlyArray<CssValue> {
        if (value === undefined) {
            return [];
        }
        return value.kind === "list" && value.separator === "comma" ? value.items : [value];
    }

    private isNone(value?: CssValue): boolean {
        return value === undefined || this.items(value).every((item: CssValue) => item.kind === "ident" && item.lower === "none");
    }

    private placed(text: InlineText, run: TextRun, piece: TextPiece, frame: Frame, origin: number): Array<PlacedGlyph> {
        // The glyphs of a run are in the order of the text, so a right-to-left run is drawn from its last character, with
        // the spacing after each character on its left.
        const from: number = text.clusters[piece.from];
        const to: number = piece.to < run.glyphEnd ? text.clusters[piece.to] : run.end;
        const firsts: Array<number> = [];
        let glyph: number = piece.from;
        for (let position: number = from; position < to; position++) {
            firsts.push(glyph);
            while (glyph < piece.to && text.clusters[glyph] === position) {
                glyph++;
            }
        }
        firsts.push(piece.to);
        const reversed: boolean = (run.level & 1) === 1;
        const placed: Array<PlacedGlyph> = [];
        let pen: number = origin;
        if (reversed && piece.hyphenated === true && run.hyphen !== undefined) {
            this.hyphen(run.hyphen, true, origin - run.hyphen.advance, frame, placed);
        }
        for (let step: number = 0; step < to - from; step++) {
            const position: number = reversed ? to - 1 - step : from + step;
            const index: number = position - from;
            const before: number = text.spacingBefore[position];
            const after: number = text.spacingAfter[position];
            let natural: number = before + after;
            for (let current: number = firsts[index]; current < firsts[index + 1]; current++) {
                natural += text.advances[current];
            }
            natural += piece.extras?.[index] ?? 0;
            const used: number = piece.advances === undefined ? natural : piece.advances[index];
            let x: number = pen + (reversed ? after : before) + (piece.shifts?.[index] ?? 0);
            const content: string = this.clusterText(text, position, firsts, index, to - from);
            const count: number = firsts[index + 1] - firsts[index];
            const original: string = text.originals === undefined ? content : this.originalText(text.originals, content, position);
            // A glyph that stands for no source text, the second S of a ß, shares the span of the one before.
            const joins: boolean = original.length === 0 && content.length > 0 && placed[placed.length - 1]?.cluster !== undefined;
            const cluster: number | undefined = joins ? placed[placed.length - 1].cluster
                : (count > 0 && ((count > 1 && content.length > 0) || original !== content) ? this.clusters++ : undefined);
            for (let order: number = 0; order < count; order++) {
                const current: number = reversed ? firsts[index + 1] - 1 - order : firsts[index] + order;
                const location: readonly [number, number] = frame.at(x, current, text.xOffsets?.[current] ?? 0, text.yOffsets?.[current] ?? 0);
                const glyph: PlacedGlyph = {
                    x: location[0], y: location[1], glyph: text.glyphs[current], text: current === firsts[index] ? content : "", font: run.font, size: run.size
                };
                if (frame.alone) {
                    glyph.alone = true;
                }
                if (cluster !== undefined) {
                    glyph.cluster = cluster;
                    glyph.actual = original;
                }
                placed.push(glyph);
                x += text.advances[current];
            }
            pen += used;
        }
        if (!reversed && piece.hyphenated === true && run.hyphen !== undefined) {
            this.hyphen(run.hyphen, false, pen, frame, placed);
        }
        return placed;
    }

    private leader(text: InlineText, run: TextRun, piece: TextPiece, frame: Frame): Array<PlacedGlyph> {
        // CSS Content 3 §2.5.3: the leader string is drawn "starting from the end edge, repeating as many times as possible
        // until reaching the start edge", and a copy that does not fit whole is not shown.
        const from: number = text.clusters[piece.from];
        const to: number = piece.to < run.glyphEnd ? text.clusters[piece.to] : run.end;
        let width: number = 0;
        for (let position: number = from; position < to; position++) {
            width += piece.advances === undefined ? text.spacingBefore[position] + text.spacingAfter[position] : piece.advances[position - from];
        }
        for (let glyph: number = piece.from; piece.advances === undefined && glyph < piece.to; glyph++) {
            width += text.advances[glyph];
        }
        const glyphs: Array<PlacedGlyph> = [];
        const count: number = width > 0 ? Math.floor(piece.inlineSize / width + TOLERANCE) : 0;
        const reversed: boolean = (run.level & 1) === 1;
        for (let copyIndex: number = 0; copyIndex < count; copyIndex++) {
            // Each copy of the leader string is text of its own, so its clusters are too.
            glyphs.push(...this.placed(text, run, piece, frame, reversed ? copyIndex * width : piece.inlineSize - (count - copyIndex) * width));
        }
        return glyphs;
    }

    private clusterText(text: InlineText, position: number, firsts: ReadonlyArray<number>, index: number, count: number): string {
        let end: number = index + 1;
        while (end < count && firsts[end + 1] === firsts[end]) {
            end++;
        }
        return String.fromCodePoint(...text.codepoints.slice(position, position + end - index));
    }

    private originalText(originals: ReadonlyMap<number, string>, content: string, position: number): string {
        let result: string = "";
        let at: number = position;
        for (const character of content) {
            result += originals.get(at++) ?? character;
        }
        return result;
    }

    private hyphen(hyphen: Hyphen, reversed: boolean, left: number, frame: Frame, placed: Array<PlacedGlyph>): void {
        // ISO 32000-2 §14.8.2.3: the hyphen of a divided word "may be represented as a soft hyphen", and the writer "shall
        // distinguish explicitly between soft and hard hyphens"; its glyphs also draw hard hyphens, so ActualText says it.
        let pen: number = left;
        const parts: ReadonlyArray<GlyphRun> = hyphen.parts;
        for (let step: number = 0; step < parts.length; step++) {
            const part: GlyphRun = parts[reversed ? parts.length - 1 - step : step];
            for (let order: number = 0; order < part.glyphs.length; order++) {
                const index: number = reversed ? part.glyphs.length - 1 - order : order;
                const location: readonly [number, number] = frame.at(pen, -1, part.xOffsets[index], part.yOffsets[index]);
                const glyph: PlacedGlyph = { x: location[0], y: location[1], glyph: part.glyphs[index], text: "", font: part.font, size: part.size, hyphen: true };
                if (frame.alone) {
                    glyph.alone = true;
                }
                placed.push(glyph);
                pen += part.advances[index];
            }
        }
    }

    private show(glyphs: ReadonlyArray<PlacedGlyph>, pdf: PdfPage, mode: number, replica: boolean): void {
        // ISO 32000-2 §9.4.3: in TJ a number moves the next glyph back by thousandths of the font size, which takes each
        // glyph from where the width of the one before leaves it to where the layout put it.
        let parts: Array<string | number> = [];
        let resource: FontResource | undefined;
        let size: number = 0;
        let pen: number = Number.NaN;
        let line: number = Number.NaN;
        let marked: number | undefined;
        let face: FontInstance | undefined;
        let slant: number = 0;
        const flush: () => void = (): void => {
            if (parts.length > 0) {
                pdf.content.showAdjusted(parts);
                parts = [];
            }
        };
        if (replica) {
            // §14.9.4: ActualText "shall be used as a replacement", so the copies of the glyphs that stroke or clip them give
            // no text of their own.
            pdf.content.beginMarked(SPAN, "<< /ActualText " + this.syntax.textString("") + " >>");
        }
        pdf.content.beginText();
        if (mode !== FILL) {
            pdf.content.textRenderingMode(mode);
        }
        for (const placed of glyphs) {
            // §14.9.4: the glyphs of one cluster, such as the two S that stand for a ß, are the replacement text of the cluster
            // together, since a code gives one text and the later glyphs would give theirs again.
            const wanted: number | undefined = placed.hyphen === true ? HYPHEN_SPAN : (replica ? undefined : placed.cluster);
            if (wanted !== marked) {
                flush();
                if (marked !== undefined) {
                    pdf.content.endMarked();
                }
                if (wanted !== undefined) {
                    pdf.content.beginMarked(SPAN, "<< /ActualText " + this.syntax.textString(placed.hyphen === true ? SOFT_HYPHEN : placed.actual ?? "") + " >>");
                }
                marked = wanted;
            }
            if (placed.font !== face) {
                // CSS Fonts 4 §2.8: a synthesized oblique face is the glyphs sheared.
                face = placed.font;
                const skew: number = Math.tan((face.skew ?? 0) * Math.PI / 180);
                if (skew !== slant) {
                    flush();
                    slant = skew;
                    pen = Number.NaN;
                }
            }
            const font: PdfFont = this.fonts.font(placed.font, false);
            const shown: FontRun = font.show(placed.glyph, placed.text);
            if (placed.alone === true || Math.abs(placed.y - line) > TOLERANCE || Number.isNaN(pen)) {
                flush();
                pdf.content.textMatrix(1, 0, slant, -1, placed.x, placed.y);
                pen = placed.x;
                line = placed.y;
            }
            if (shown[0] !== resource || placed.size !== size) {
                flush();
                pdf.content.font(pdf.useFont(shown[0]), placed.size);
                resource = shown[0];
                size = placed.size;
            }
            const adjustment: number = (pen - placed.x) * UNITS / size;
            if (Math.abs(adjustment) > TOLERANCE) {
                parts.push(adjustment);
            }
            parts.push(shown[1]);
            pen = placed.x + font.width(placed.glyph) * size / UNITS;
        }
        flush();
        if (marked !== undefined) {
            pdf.content.endMarked();
        }
        pdf.content.endText();
        if (replica) {
            pdf.content.endMarked();
        }
    }

    private itemAt(sequence: InlineSequence, text: InlineText, position: number): number {
        let low: number = 0;
        let high: number = sequence.items.length - 1;
        while (low < high) {
            const middle: number = (low + high + 1) >> 1;
            if (text.starts[middle] <= position) {
                low = middle;
            } else {
                high = middle - 1;
            }
        }
        while (low > 0 && sequence.items[low].kind !== "text") {
            low--;
        }
        return low;
    }
}
