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

import { TextNode, XMLElement } from "typesxml";
import type { CssValue } from "../css/values/CssValue.js";
import type { OutlineBounds } from "../fonts/CompactOutlines.js";
import { GlyphOutlines } from "../fonts/GlyphOutlines.js";
import type { FontInstance } from "../fonts/Typeface.js";
import { PathGeometry } from "../geometry/PathGeometry.js";
import type { ImageAlpha, ImageFormats } from "../images/ImageFormats.js";
import type { PaletteRule } from "../paint/ColorGlyphPainter.js";
import { ColorGlyphPainter } from "../paint/ColorGlyphPainter.js";
import type { ColorOutput } from "../paint/ColorOutput.js";
import type { Interval } from "../paint/DecorationSkipping.js";
import { DecorationSkipping } from "../paint/DecorationSkipping.js";
import type { WrappingArea } from "../layout/BlockLayout.js";
import { BlockLayout } from "../layout/BlockLayout.js";
import { BoxSizes } from "../layout/BoxSizes.js";
import type { LineFragment } from "../layout/Fragment.js";
import { InlineLayout } from "../layout/InlineLayout.js";
import type { Hyphen, InlineItem, InlineSequence, InlineText, TextRun, TextSequence } from "../pdf/BoxTree.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import type { FontMetrics } from "../pdf/FontMetrics.js";
import type { InlineTextBuilder } from "../pdf/InlineTextBuilder.js";
import type { DocumentFonts } from "../PdfGenerator.js";
import type { ContentStream } from "../writer/ContentStream.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { FontRun, PdfFont } from "../writer/PdfFont.js";
import type { PdfPage } from "../writer/PdfPage.js";
import type { Box, Matrix, SvgPath } from "./SvgGeometry.js";
import { SvgGeometry } from "./SvgGeometry.js";
import type { SvgPainter } from "./SvgPainter.js";
import type { SvgNode, SvgStyles } from "./SvgStyles.js";

const CONTENT: ReadonlySet<string> = new Set<string>(["tspan", "textPath", "a"]);
const LIST_SEPARATOR: RegExp = /[\t\n\f\r ,]+/;
const BASELINES: Readonly<Record<string, string>> = { "text-before-edge": "text-top", "text-after-edge": "text-bottom", auto: "alphabetic" };
const SUB_DROP: number = 1 / 5;
const SUPER_RISE: number = 1 / 3;
const LINE_FEED: number = 0x0A;
const RESET: RegExp = /^(?:margin-|padding-|border-.*-style$|float$|position$)/;
const ALIGNMENT: ReadonlySet<string> = new Set<string>(["text-align-all", "text-align-last", "text-justify"]);
const SHAPE_ELEMENTS: ReadonlySet<string> = new Set<string>(["rect", "circle", "ellipse", "line", "polyline", "polygon", "path"]);
const BASIC_SHAPES: ReadonlySet<string> = new Set<string>(["inset", "xywh", "rect", "circle", "ellipse", "polygon", "path", "shape"]);
const CLIP: number = 0;
const STROKE: number = 1;
const INVISIBLE: number = 3;
const EDGE: number = 0.001;
const ELLIPSIS: string = "\u2026";
const UNBOUNDED: number = 1e6;
const DASH: number = 3;
const KAPPA: number = 4 / 3 * (Math.SQRT2 - 1);

const DECORATION_PAINT: ReadonlyArray<readonly [string, string]> = [["fill-color", "fill"], ["fill-opacity", "fill-opacity"], ["stroke-color", "stroke"], ["stroke-width", "stroke-width"],
    ["stroke-opacity", "stroke-opacity"], ["stroke-linecap", "stroke-linecap"], ["stroke-linejoin", "stroke-linejoin"], ["stroke-miterlimit", "stroke-miterlimit"],
    ["stroke-dasharray", "stroke-dasharray"], ["stroke-dashoffset", "stroke-dashoffset"], ["stroke-align", "stroke-align"], ["stroke-dash-corner", "stroke-dash-corner"],
    ["stroke-dash-justify", "stroke-dash-justify"], ["fill-image", "fill-image"], ["fill-position", "fill-position"], ["fill-size", "fill-size"], ["fill-repeat", "fill-repeat"],
    ["fill-origin", "fill-origin"], ["stroke-image", "stroke-image"], ["stroke-position", "stroke-position"], ["stroke-size", "stroke-size"],
    ["stroke-repeat", "stroke-repeat"], ["stroke-origin", "stroke-origin"]];

type Span = readonly [Matrix, number, number, number, number, number, number];
type Outline = readonly [Array<number>, Array<boolean>, boolean];
type Track = readonly [Float64Array, number, boolean];

export class SvgText {

    private readonly document: PdfDocument;
    private readonly formats: ImageFormats;
    private readonly painter: SvgPainter;
    private readonly geometry: SvgGeometry = new SvgGeometry();
    private readonly outlines: GlyphOutlines = new GlyphOutlines();
    private readonly skipping: DecorationSkipping = new DecorationSkipping();
    private items: Array<InlineItem> = [];
    private owners: Array<SvgNode> = [];
    private paths: Array<SvgNode | undefined> = [];
    private ranges: Map<SvgNode, readonly [number, number]> = new Map<SvgNode, readonly [number, number]>();
    private children: Map<SvgNode, Array<SvgNode>> = new Map<SvgNode, Array<SvgNode>>();
    private nodeStyles: Map<SvgNode, ComputedStyle> = new Map<SvgNode, ComputedStyle>();
    private text?: InlineText;
    private owner: Array<SvgNode> = [];
    private runOf: Array<TextRun> = [];
    private firstGlyph: Int32Array = new Int32Array(0);
    private glyphCount: Int32Array = new Int32Array(0);
    private middle: Uint8Array = new Uint8Array(0);
    private forced: Uint8Array = new Uint8Array(0);
    private hidden: Uint8Array = new Uint8Array(0);
    private anchored: Uint8Array = new Uint8Array(0);
    private x: Float64Array = new Float64Array(0);
    private y: Float64Array = new Float64Array(0);
    private angle: Float64Array = new Float64Array(0);
    private advance: Float64Array = new Float64Array(0);
    private stretch: Float64Array = new Float64Array(0);
    private combined: Float64Array = new Float64Array(0);
    private dominant: number = 0;
    private dominants: Float64Array = new Float64Array(0);
    private overflow: readonly [number, number, number] | undefined;
    private truncated: boolean = false;
    private shapeOutline: Outline | undefined;
    private shapeMatrix: Matrix = [1, 0, 0, 1, 0, 0];
    private wrapArea: WrappingArea | undefined;
    private wrapSize: number = 0;
    private area: readonly [number, number] | undefined;
    private warped: Uint8Array = new Uint8Array(0);
    private tracks: Array<Track | undefined> = [];
    private begins: Float64Array = new Float64Array(0);
    private unders: Float64Array = new Float64Array(0);
    private spins: Float64Array = new Float64Array(0);
    private inline: readonly [number, number] = [1, 0];
    private over: readonly [number, number] = [0, -1];
    private forward: number = 1;
    private turn: number = 0;
    private wrapped: boolean = false;
    private shaped: boolean = false;
    private user?: XMLElement;
    private hyphens: Map<number, readonly [Hyphen, number]> = new Map<number, readonly [Hyphen, number]>();
    private host?: BlockLayout;
    private wrapper?: InlineLayout;
    private wrapFonts?: DocumentFonts;
    private painting: boolean = false;
    private colors: ColorOutput;
    private colorGlyphs?: ColorGlyphPainter;
    private colorFonts?: DocumentFonts;
    private colorRules?: ReadonlyArray<PaletteRule>;

    constructor(document: PdfDocument, formats: ImageFormats, colors: ColorOutput, painter: SvgPainter) {
        this.document = document;
        this.formats = formats;
        this.colors = colors;
        this.painter = painter;
    }

    private get metrics(): FontMetrics {
        return this.painter.styles.fonts()[0];
    }

    private get builder(): InlineTextBuilder {
        return this.painter.styles.fonts()[1];
    }

    paint(node: SvgNode, style: ComputedStyle, clipping: boolean): void {
        // A paint server, mask or clipping path of this text can hold text of its own, which must not take over this layout.
        if (this.painting) {
            this.fresh().paint(node, style, clipping);
            return;
        }
        this.painting = true;
        try {
            this.paintLaidOut(node, style, clipping);
        } finally {
            this.painting = false;
        }
    }

    useColors(colors: ColorOutput): void {
        this.colors = colors;
        delete this.colorGlyphs;
    }

    private fresh(): SvgText {
        return new SvgText(this.document, this.formats, this.colors, this.painter);
    }

    private paintLaidOut(node: SvgNode, style: ComputedStyle, clipping: boolean): void {
        // SVG 2 §11.9: the characters in order, each with the fill, stroke and decorations of its element; in a clipping path
        // only their shapes count.
        if (this.painter.isCollecting() || !this.layout(node, style)) {
            return;
        }
        const count: number = this.owner.length;
        // §11.10.2.10: with clip, "any text that overflows the wrapping area is clipped"; glyphs may be partly drawn.
        const area: readonly [number, number] | undefined = clipping ? undefined : this.area;
        const shaped: SvgPath | undefined = clipping || !this.shaped || this.overflowMode(style) !== "clip" ? undefined : this.shapeClip();
        if (shaped !== undefined) {
            this.painter.pdf.content.save();
            if (this.painter.outline(shaped)) {
                this.painter.pdf.content.clip(this.shapeOutline?.[1].some((rule: boolean) => rule) === true);
            }
        }
        if (area !== undefined) {
            const origin: readonly [number, number] = this.initialPosition();
            const corner: (along: number, across: number) => readonly [number, number] = (along: number, across: number): readonly [number, number] =>
                [origin[0] + this.inline[0] * along + this.over[0] * across, origin[1] + this.inline[1] * along + this.over[1] * across];
            this.painter.pdf.content.save();
            if (this.painter.outline(this.geometry.polygonPath([corner(area[0], -UNBOUNDED), corner(area[1], -UNBOUNDED), corner(area[1], UNBOUNDED), corner(area[0], UNBOUNDED)]))) {
                this.painter.pdf.content.clip(false);
            }
        }
        for (let from: number = 0, to: number = 0; from < count; from = to) {
            to = from + 1;
            while (to < count && this.owner[to] === this.owner[from]) {
                to++;
            }
            const ownerStyle: ComputedStyle = this.nodeStyles.get(this.owner[from]) as ComputedStyle;
            // The effects of the text element are in the matrix it is painted with.
            if (this.owner[from].element === node.element) {
                this.paintRun(from, to, node, style, ownerStyle, clipping);
            } else {
                this.painter.withEffects(ownerStyle, () => this.paintRun(from, to, node, style, ownerStyle, clipping));
            }
        }
        if (area !== undefined) {
            this.painter.pdf.content.restore();
        }
        if (shaped !== undefined) {
            this.painter.pdf.content.restore();
        }
    }

    private paintRun(from: number, to: number, node: SvgNode, style: ComputedStyle, ownerStyle: ComputedStyle, clipping: boolean): void {
        if (clipping) {
            this.glyphs(from, to, CLIP, false, false);
            this.paintWarped(from, to, false, ownerStyle);
            return;
        }
        if (this.invisible(this.owner[from])) {
            return;
        }
        this.decorate(from, to, node, false);
        // The characters of glyphs without outlines are written once, with the fill or, when there is none, with the stroke.
        const unfilled: boolean = this.keyword(ownerStyle.values["fill"]) === "none";
        for (const operation of this.painter.paintOrder(ownerStyle)) {
            const stroking: boolean = operation === "stroke";
            if (operation === "markers") {
                continue;
            }
            const images: ReadonlyArray<CssValue | undefined> = this.painter.imageList(this.owner[from], ownerStyle, operation + "-image");
            if (images.some((image: CssValue | undefined) => image !== undefined) || (stroking && this.painter.shapedStroke(ownerStyle))) {
                this.paintLayers(from, to, stroking, node, style, images, !stroking || unfilled);
                if (!stroking && images[images.length - 1] === undefined) {
                    this.paintColored(from, to, this.painter.fraction(ownerStyle.values["fill-opacity"]));
                }
                continue;
            }
            this.painter.pdf.content.save();
            const opacity: number = this.painter.fraction(ownerStyle.values[operation + "-opacity"]);
            const painting: boolean = (!stroking || this.painter.strokeStyle(ownerStyle, undefined))
                && this.painter.paintWith(ownerStyle.values[operation], opacity, stroking, node, style, undefined);
            const draw: () => void = (): void => {
                if (stroking) {
                    this.painter.strokeStyle(ownerStyle, undefined);
                }
                this.glyphs(from, to, stroking ? 1 : 0, !stroking, !stroking || unfilled);
                this.paintWarped(from, to, stroking, ownerStyle);
            };
            if (painting && !this.painter.masked(draw)) {
                draw();
            }
            this.painter.pdf.content.restore();
            if (painting && !stroking) {
                this.paintColored(from, to, this.painter.fraction(ownerStyle.values["fill-opacity"]));
            }
        }
        this.decorate(from, to, node, true);
    }

    private paintLayers(from: number, to: number, stroking: boolean, node: SvgNode, style: ComputedStyle, images: ReadonlyArray<CssValue | undefined>, asText: boolean): void {
        // Glyphs with outlines are painted as shapes are; those of a standard font are the viewer's, so masks cut what they paint.
        const owner: SvgNode = this.owner[from];
        const ownerStyle: ComputedStyle = this.nodeStyles.get(owner) as ComputedStyle;
        const content: ContentStream = this.painter.pdf.content;
        // A color glyph is shown instead of its outline, so the fill color leaves it out.
        const outline: SvgPath | undefined = this.outlinePath(from, to, !stroking && images[images.length - 1] === undefined);
        if (outline !== undefined) {
            if (asText) {
                content.save();
                this.glyphs(from, to, INVISIBLE, false, true);
                content.restore();
            }
            if (stroking) {
                this.painter.stroke(outline, node, ownerStyle, owner);
            } else {
                this.painter.fill(outline, node, ownerStyle, owner);
            }
            return;
        }
        const align: string = stroking ? this.painter.align(ownerStyle) : "center";
        const draw: () => void = (): void => {
            if (stroking && this.painter.strokeStyle(ownerStyle, undefined)) {
                this.painter.pdf.content.lineWidth(this.painter.shapeWidth(ownerStyle));
            }
            this.glyphs(from, to, stroking ? STROKE : 0, false, true);
        };
        const colored: (value: CssValue | undefined, opacity: number) => void = (value: CssValue | undefined, opacity: number): void => {
            this.painter.pdf.content.save();
            if (this.painter.paintWith(value, opacity, stroking, node, style, undefined, owner) && !this.painter.masked(draw)) {
                draw();
            }
            this.painter.pdf.content.restore();
        };
        const paint: () => void = (): void => {
            const operation: string = stroking ? "stroke" : "fill";
            if (images[images.length - 1] === undefined) {
                colored(ownerStyle.values[operation], this.painter.fraction(ownerStyle.values[operation + "-opacity"]));
            }
            const box: Box | undefined = this.painter.bboxOf(node, style, stroking);
            this.painter.paintImages(images, operation, owner, ownerStyle, box, colored, (tiles: () => void) => this.painter.underMask(draw, tiles));
        };
        content.save();
        if (align === "center") {
            paint();
        } else {
            this.painter.cut(() => this.glyphs(from, to, 0, false, true), paint, align === "outset");
        }
        content.restore();
    }

    private outlinePath(from: number, to: number, uncolored: boolean): SvgPath | undefined {
        const result: SvgPath = { verbs: [], points: [] };
        let whole: boolean = true;
        const append: (path: SvgPath) => void = (path: SvgPath): void => {
            for (const verb of path.verbs) {
                result.verbs.push(verb);
            }
            for (const coordinate of path.points) {
                result.points.push(coordinate);
            }
        };
        this.placements(from, to, (instance: FontInstance, glyph: number, size: number, matrix: Matrix): void => {
            if (uncolored && this.colorPainter().colored(instance, glyph)) {
                return;
            }
            const outline: SvgPath | undefined = this.outlines.overlapping(instance, glyph) ?? this.outlines.path(instance, glyph);
            if (outline === undefined) {
                whole = false;
                return;
            }
            append(this.glyphPath(outline, instance, size, matrix));
        });
        const warped: SvgPath | undefined = this.warpedPath(from, to);
        if (warped !== undefined) {
            append(warped);
        }
        return whole ? result : undefined;
    }

    bbox(node: SvgNode, style: ComputedStyle, within?: XMLElement): Box | undefined {
        // SVG 2 §8.10: each glyph counts with its full cell, its advance by the ascent and descent of its font; with an element
        // given, only the characters of that element and of what it holds count.
        if (this.painting) {
            return this.fresh().bbox(node, style, within);
        }
        if (!this.layout(node, style)) {
            return undefined;
        }
        let box: Box | undefined;
        for (let index: number = 0; index < this.owner.length; index++) {
            if (this.middle[index] === 0 && this.hidden[index] === 0 && this.forced[index] === 0 && (within === undefined || this.holds(this.owner[index], within))) {
                // An upright glyph's cell is 1em across, centred on the central baseline.
                const run: TextRun = this.runOf[index];
                const [ascent, descent]: readonly [number, number] = this.metrics.fontEmBox(run.font, run.size, this.upright(index), this.upright(index));
                const central: number = this.upright(index) ? this.metrics.baseline((this.nodeStyles.get(this.owner[index]) as ComputedStyle).values, "central") : 0;
                const cell: Box = this.upright(index) ? [Math.min(0, this.advance[index]), -central - run.size / 2, Math.abs(this.advance[index]), run.size]
                    : [Math.min(0, this.advance[index]), -ascent, Math.abs(this.advance[index]), ascent + descent];
                const owner: SvgNode = this.owner[index];
                const effect: Matrix | undefined = owner.element === node.element ? undefined : this.painter.effectMatrix(this.nodeStyles.get(owner) as ComputedStyle);
                const placed: Matrix = effect === undefined ? this.lineFrame(index) : this.geometry.concat(effect, this.lineFrame(index));
                box = this.geometry.union(box, this.geometry.transformBox(placed, cell));
            }
        }
        return box;
    }

    private invisible(owner: SvgNode): boolean {
        // CSS Display 4 §5: a force-hidden element of the text hides the characters of its descendants, whatever their own visibility.
        if (this.painter.hidden(this.nodeStyles.get(owner) as ComputedStyle)) {
            return true;
        }
        for (let current: SvgNode | undefined = owner.parent; current !== undefined && this.nodeStyles.has(current); current = current.parent) {
            if (this.keyword((this.nodeStyles.get(current) as ComputedStyle).values["visibility"]) === "force-hidden") {
                return true;
            }
        }
        return false;
    }

    private holds(owner: SvgNode, element: XMLElement): boolean {
        for (let current: SvgNode | undefined = owner; current !== undefined; current = current.parent) {
            if (current.element === element) {
                return true;
            }
        }
        return false;
    }

    private frame(index: number): Matrix {
        // CSS Inline 3 §4.1: a character's position is on the dominant baseline, and its glyphs are drawn from the alphabetic
        // one; CSS Writing Modes 4 §5.1: upright glyphs are centred on the central baseline, sideways ones turned.
        const frame: Matrix = this.geometry.concat(this.geometry.translation(this.x[index], this.y[index]), this.geometry.rotation(this.angle[index]));
        if (!this.upright(index)) {
            return this.geometry.concat(this.geometry.concat(frame, this.geometry.rotation(this.turn)), this.geometry.translation(0, this.dominants[index]));
        }
        const centre: number = this.metrics.baseline((this.nodeStyles.get(this.owner[index]) as ComputedStyle).values, "central") - this.dominants[index];
        return this.geometry.concat(frame, this.geometry.translation(this.over[0] * centre, this.over[1] * centre));
    }

    private lineFrame(index: number): Matrix {
        // The frame of the line at a character, along the inline axis with the alphabetic baseline at zero, for decorations.
        const frame: Matrix = this.geometry.concat(this.geometry.translation(this.x[index], this.y[index]), this.geometry.rotation(this.angle[index]));
        return this.geometry.concat(this.geometry.concat(frame, this.geometry.rotation(this.turn)), this.geometry.translation(0, this.dominants[index]));
    }

    private baselines(count: number): void {
        // CSS Inline 3 §4.2.2: in SVG text layout alignment-baseline names the baseline of its box that is aligned to the current
        // text position, and without one the glyphs go by their own dominant-baseline (SVG 2 §11.10.2.5).
        this.dominants = new Float64Array(count);
        const known: Map<SvgNode, number> = new Map<SvgNode, number>();
        for (let index: number = 0; index < count; index++) {
            let offset: number | undefined = known.get(this.owner[index]);
            if (offset === undefined) {
                offset = this.baselineOf(this.owner[index]);
                known.set(this.owner[index], offset);
            }
            this.dominants[index] = offset;
        }
    }

    private baselineOf(owner: SvgNode): number {
        for (let current: SvgNode | undefined = owner; current !== undefined && this.nodeStyles.has(current); current = current.parent) {
            const values: Readonly<Record<string, CssValue>> = (this.nodeStyles.get(current) as ComputedStyle).values;
            const alignment: string | undefined = this.keyword(values["alignment-baseline"]);
            if (alignment !== undefined && alignment !== "baseline") {
                return this.baselineNamed(values, alignment);
            }
        }
        const values: Readonly<Record<string, CssValue>> = (this.nodeStyles.get(owner) as ComputedStyle).values;
        return this.baselineNamed(values, this.keyword(values["dominant-baseline"]) ?? "auto");
    }

    private baselineNamed(values: Readonly<Record<string, CssValue>>, name: string): number {
        // CSS Inline 3 §4.1: auto is central in vertical writing modes with mixed or upright text, and alphabetic otherwise.
        return this.metrics.baseline(values, name === "auto" && this.centralBaseline(values) ? "central" : BASELINES[name] ?? name);
    }

    private upright(index: number): boolean {
        const run: TextRun = this.runOf[index];
        return this.turn !== 0 && (run.upright || run.combined);
    }

    private along(index: number): number {
        return this.x[index] * this.inline[0] + this.y[index] * this.inline[1];
    }

    private move(index: number, distance: number): void {
        this.x[index] += this.inline[0] * distance;
        this.y[index] += this.inline[1] * distance;
    }

    private axes(mode: string): void {
        // CSS Writing Modes 4 §3.1 and §5.1: the inline direction, the line-over side and the way lines stack; sideways
        // glyphs turn a quarter clockwise, or anticlockwise in sideways-lr, whose lines run from bottom to top.
        this.inline = mode === "horizontal-tb" ? [1, 0] : (mode === "sideways-lr" ? [0, -1] : [0, 1]);
        this.over = mode === "horizontal-tb" ? [0, -1] : (mode === "sideways-lr" ? [-1, 0] : [1, 0]);
        this.forward = mode === "vertical-lr" ? -1 : 1;
        this.turn = mode === "horizontal-tb" ? 0 : (mode === "sideways-lr" ? -90 : 90);
    }

    private centralBaseline(values: Readonly<Record<string, CssValue>>): boolean {
        // CSS Inline 3 §4.1: central "in vertical writing modes when text-orientation is mixed or upright", alphabetic with sideways.
        const mode: string = this.keyword(values["writing-mode"]) ?? "horizontal-tb";
        return (mode === "vertical-rl" || mode === "vertical-lr") && (this.keyword(values["text-orientation"]) ?? "mixed") !== "sideways";
    }

    private layout(node: SvgNode, style: ComputedStyle): boolean {
        // SVG 2 §11.5: the text laid out on one line by CSS, then each character moved by the positioning attributes, by
        // textLength, by the anchoring of its chunk and by its text path.
        this.axes(this.keyword(style.values["writing-mode"]) ?? "horizontal-tb");
        this.dominant = this.baselineNamed(style.values, this.keyword(style.values["dominant-baseline"]) ?? "auto");
        const mirror: number = this.rightToLeft(style.values) ? -1 : 1;
        this.user = node.element;
        const matrix: Matrix = [mirror * this.inline[0], -this.forward * this.over[0], mirror * this.inline[1], -this.forward * this.over[1], 0, 0];
        const shape: Outline | undefined = this.insideShape(style, matrix);
        this.shaped = shape !== undefined;
        this.shapeOutline = shape;
        this.shapeMatrix = matrix;
        this.items = [];
        this.owners = [];
        this.paths = [];
        this.ranges = new Map<SvgNode, readonly [number, number]>();
        this.children = new Map<SvgNode, Array<SvgNode>>();
        this.nodeStyles = new Map<SvgNode, ComputedStyle>();
        this.collect(node, style, undefined, [false]);
        this.trimEnd();
        if (this.items.length === 0) {
            return false;
        }
        let sequence: InlineSequence = { style: this.used(style), items: this.items };
        this.builder.prepare([sequence]);
        let text: InlineText = sequence.text as InlineText;
        this.text = text;
        let count: number = text.codepoints.length;
        if (count === 0) {
            return false;
        }
        // SVG 2 §11.4.1: inline-size refers to the viewport's width, or its height for vertical text; zero wraps nothing.
        const inlineSize: CssValue | undefined = style.values["inline-size"];
        const wrap: number = inlineSize === undefined || this.keyword(inlineSize) === "auto" ? 0
            : this.painter.styles.pixels(inlineSize, this.turn === 0 ? this.painter.width : this.painter.height);
        this.wrapped = wrap > 0 || this.shaped;
        this.truncated = false;
        for (;;) {
            this.characters(text, count);
            this.baselines(count);
            this.hyphens = new Map<number, readonly [Hyphen, number]>();
            this.overflow = undefined;
            if (this.wrapped) {
                this.wrap(sequence, text, count, wrap, style, shape);
            } else {
                this.cssPositions(text, count);
            }
            const overflow: readonly [number, number, number] | undefined = this.overflow;
            if (overflow === undefined || !this.truncate(text, overflow)) {
                break;
            }
            sequence = { style: this.used(style), items: this.items };
            this.builder.prepare([sequence]);
            text = sequence.text as InlineText;
            this.text = text;
            count = text.codepoints.length;
        }
        this.area = wrap > 0 && !this.shaped && this.overflowMode(style) === "clip" ? this.overflowArea(wrap, style) : undefined;
        this.positioning(node, text, count);
        if (!this.wrapped) {
            this.textLength(node, text);
            this.anchoring(count);
        }
        this.textPaths(text, count);
        return true;
    }

    private overflowMode(style: ComputedStyle): string | undefined {
        // SVG 2 §11.10.2.10: ellipsis and clip count, any other value is as if text-overflow was not specified; of two values
        // the one for the end side is the one that matters here.
        const value: CssValue | undefined = style.values["text-overflow"];
        const items: ReadonlyArray<CssValue> = value === undefined ? [] : (value.kind === "list" ? value.items : [value]);
        const mode: string | undefined = this.keyword(items[items.length - 1]);
        return mode === "ellipsis" || mode === "clip" ? mode : undefined;
    }

    private overflowArea(size: number, style: ComputedStyle): readonly [number, number] {
        // The wrapping area along the line, from the initial text position as text-anchor places it (§11.10.1.1).
        const anchor: string = this.keyword(style.values["text-anchor"]) ?? "start";
        if (anchor === "middle") {
            return [-size / 2, size / 2];
        }
        return (anchor === "end") !== this.rightToLeft(style.values) ? [-size, 0] : [0, size];
    }

    private shapeClip(): SvgPath | undefined {
        // §11.10.2.10: with clip, text outside the wrapping area is clipped; for text in a shape that is the shape, whose edges the
        // layout holds in the axes of the text, so the inverse of that rotation, its transpose, takes them back to the user space.
        const edges: ReadonlyArray<number> | undefined = this.shapeOutline?.[0];
        if (edges === undefined || edges.length === 0) {
            return undefined;
        }
        const back: Matrix = [this.shapeMatrix[0], this.shapeMatrix[2], this.shapeMatrix[1], this.shapeMatrix[3], 0, 0];
        const path: SvgPath = { verbs: [], points: [] };
        let open: boolean = false;
        let endX: number = Number.NaN;
        let endY: number = Number.NaN;
        for (let index: number = 0; index < edges.length; index += BlockLayout.EDGE_FIELDS) {
            if (!(Math.abs(edges[index] - endX) <= EDGE && Math.abs(edges[index + 1] - endY) <= EDGE)) {
                if (open) {
                    path.verbs.push(PathGeometry.CLOSE);
                }
                const start: readonly [number, number] = this.geometry.point(back, edges[index], edges[index + 1]);
                path.verbs.push(PathGeometry.MOVE);
                path.points.push(start[0], start[1]);
                open = true;
            }
            const end: readonly [number, number] = this.geometry.point(back, edges[index + 2], edges[index + 3]);
            path.verbs.push(PathGeometry.LINE);
            path.points.push(end[0], end[1]);
            endX = edges[index + 2];
            endY = edges[index + 3];
        }
        path.verbs.push(PathGeometry.CLOSE);
        return path;
    }

    private room(line: LineFragment, origin: number, rtl: boolean): readonly [number, number] | undefined {
        // CSS Shapes 2 §9.2: shape-inside makes the content area "a possibly non-rectangular wrapping area"; the room of a line is
        // what is free across its whole line box (CSS 2 §9.5), and the line starts in one of the stretches.
        const area: WrappingArea | undefined = this.wrapArea;
        const host: BlockLayout | undefined = this.host;
        if (area === undefined || host === undefined) {
            return undefined;
        }
        host.wrapIn(area);
        let stretches: Array<readonly [number, number]>;
        try {
            stretches = host.segments(0, this.wrapSize, line.block, line.blockSize);
        } finally {
            host.wrapIn();
        }
        const start: number = line.inline ?? 0;
        for (const [offset, width] of stretches) {
            if (start + EDGE >= offset && start <= offset + width + EDGE) {
                return rtl ? [-(origin + offset + width), -(origin + offset)] : [origin + offset, origin + offset + width];
            }
        }
        return undefined;
    }

    private outside(characters: ReadonlyArray<number>, along: Float64Array, area: readonly [number, number]): readonly [number, number, number] | undefined {
        // The first character of the line, in logical order, that is not within the area, with the end and the start of the line.
        let first: number = Number.POSITIVE_INFINITY;
        let begin: number = Number.POSITIVE_INFINITY;
        let end: number = 0;
        for (const position of characters) {
            if (this.forced[position] === 1) {
                continue;
            }
            begin = Math.min(begin, position);
            end = Math.max(end, position + 1);
            const near: number = Math.min(along[position], along[position] + this.advance[position]);
            const far: number = Math.max(along[position], along[position] + this.advance[position]);
            if (near < area[0] - EDGE || far > area[1] + EDGE) {
                first = Math.min(first, position);
            }
        }
        return first === Number.POSITIVE_INFINITY ? undefined : [first, end, begin];
    }

    private truncate(text: InlineText, overflow: readonly [number, number, number]): boolean {
        // §11.10.2.10: the ellipsis is "rendered such that it fits within the given area" and "treated as if it replaced the
        // characters at the point where it is inserted"; here that is the rest of the line, and one that does not fit goes one back.
        const [first, end, begin]: readonly [number, number, number] = overflow;
        let from: number = first;
        if (this.truncated && first === end - 1 && text.codepoints[first] === ELLIPSIS.codePointAt(0)) {
            from = first - 1;
            if (from < begin) {
                return false;
            }
        }
        let placed: boolean = false;
        for (let item: number = 0; item < this.items.length; item++) {
            const low: number = Math.max(text.starts[item], from);
            const high: number = Math.min(text.starts[item + 1], end);
            if (low >= high) {
                continue;
            }
            const sequence: TextSequence = this.items[item].node as TextSequence;
            const units: Array<string> = Array.from(sequence.text);
            sequence.text = units.slice(0, low - text.starts[item]).join("") + (placed ? "" : ELLIPSIS) + units.slice(high - text.starts[item]).join("");
            placed = true;
        }
        this.truncated = true;
        return placed;
    }

    private wrap(sequence: InlineSequence, text: InlineText, count: number, size: number, style: ComputedStyle, shape?: Outline): void {
        // SVG 2 §11.4.1 and §11.7: CSS lays the text out in lines size long, with the first line's baseline through the
        // initial text position; §11.10.1.1: text-anchor puts the start, middle or end of each line on that position.
        const fonts: DocumentFonts = this.painter.styles.fonts();
        if (this.host === undefined || this.wrapper === undefined || this.wrapFonts !== fonts) {
            this.wrapFonts = fonts;
            this.host = new BlockLayout(fonts[0], fonts[1], this.formats);
            this.wrapper = new InlineLayout(fonts[0], new BoxSizes(() => undefined), fonts[1], this.host);
        }
        const wrapper: InlineLayout = this.wrapper;
        this.resetPositions(count);
        const rtl: boolean = this.rightToLeft(style.values);
        const anchor: string = this.keyword(style.values["text-anchor"]) ?? "start";
        const [lines, origin, top]: readonly [Array<LineFragment>, number, number] = shape === undefined ? [wrapper.layout(sequence, size, 0, 0, 0, []) ?? [], 0, 0]
            : this.inShape(sequence, shape, size, anchor, rtl);
        const first: number = lines.length === 0 || shape !== undefined ? -top : lines[0].block + lines[0].baseline;
        const along: Float64Array = new Float64Array(count);
        const under: Float64Array = new Float64Array(count);
        const placed: Uint8Array = new Uint8Array(count);
        for (const line of lines) {
            const characters: Array<number> = [];
            let near: number = Number.POSITIVE_INFINITY;
            let far: number = Number.NEGATIVE_INFINITY;
            for (const piece of line.pieces) {
                if (piece.kind !== "text") {
                    continue;
                }
                // TextPainter's order: a right-to-left run from its last character, with its hyphen before it.
                const run: TextRun = piece.run;
                const from: number = text.clusters[piece.from];
                const to: number = piece.to < run.glyphEnd ? text.clusters[piece.to] : run.end;
                const reversed: boolean = (run.level & 1) === 1;
                const start: number = (line.inline ?? 0) + piece.inline;
                const left: number = shape !== undefined ? (rtl ? -(origin + start + piece.inlineSize) : origin + start) : (rtl ? size - start - piece.inlineSize : start);
                const base: number = this.forward * (line.block + piece.baseline - first);
                let pen: number = left;
                for (let step: number = 0; step < to - from; step++) {
                    const position: number = reversed ? to - 1 - step : from + step;
                    const used: number = piece.advances === undefined ? (this.middle[position] === 1 ? 0 : this.advance[position]) : piece.advances[position - from];
                    along[position] = reversed ? pen + used : pen;
                    this.advance[position] = reversed ? -used : used;
                    under[position] = base;
                    placed[position] = 1;
                    characters.push(position);
                    pen += used;
                }
                near = Math.min(near, left);
                far = Math.max(far, pen);
                if (piece.hyphenated === true && run.hyphen !== undefined && to > from) {
                    const hyphen: number = reversed ? left - run.hyphen.advance : pen;
                    this.hyphens.set(to - 1, [run.hyphen, hyphen - along[to - 1]]);
                    near = Math.min(near, hyphen);
                    far = Math.max(far, hyphen + run.hyphen.advance);
                }
            }
            // §11.10.1.1: text-anchor does not apply to text in a shape.
            const shift: number = shape !== undefined ? 0 : (anchor === "middle" ? (near + far) / 2 : ((anchor === "end") !== rtl ? far : near));
            for (const position of characters) {
                along[position] -= shift;
            }
            if (this.overflow === undefined && this.overflowMode(style) === "ellipsis") {
                const room: readonly [number, number] | undefined = shape === undefined ? this.overflowArea(size, style) : this.room(line, origin, rtl);
                this.overflow = room === undefined ? undefined : this.outside(characters, along, room);
            }
        }
        for (let index: number = 0; index < count; index++) {
            this.hidden[index] = placed[index] === 1 ? 0 : 1;
            this.x[index] = this.inline[0] * along[index] - this.over[0] * under[index];
            this.y[index] = this.inline[1] * along[index] - this.over[1] * under[index];
        }
        this.anchored[0] = 1;
    }

    private resetPositions(count: number): void {
        this.x = new Float64Array(count);
        this.y = new Float64Array(count);
        this.angle = new Float64Array(count);
        this.stretch = new Float64Array(count).fill(1);
        this.hidden = new Uint8Array(count);
        this.anchored = new Uint8Array(count);
    }

    private rightToLeft(values: Readonly<Record<string, CssValue>>): boolean {
        // CSS Writing Modes 4 §6.4: in vertical modes "a text-orientation value of upright forces the used direction to ltr".
        return this.keyword(values["direction"]) === "rtl" && !(this.centralBaseline(values) && this.keyword(values["text-orientation"]) === "upright");
    }

    private inShape(sequence: InlineSequence, shape: Outline, size: number, anchor: string, rtl: boolean): readonly [Array<LineFragment>, number, number] {
        // CSS Shapes 2 §9.2: only the part of the shape inside the content area counts; the content area is bounded along the line by
        // inline-size from the initial text position as text-anchor places it (SVG 2 §11.7, §11.10.1.1), and nowhere else.
        const [edges, rules, crossing]: Outline = shape;
        let start: number = Number.NEGATIVE_INFINITY;
        let end: number = Number.POSITIVE_INFINITY;
        if (size > 0) {
            const position: readonly [number, number] = this.initialPosition();
            start = (rtl ? -1 : 1) * (position[0] * this.inline[0] + position[1] * this.inline[1]) - (anchor === "middle" ? size / 2 : (anchor === "end" ? size : 0));
            end = start + size;
        }
        let low: number = Number.POSITIVE_INFINITY;
        let high: number = Number.NEGATIVE_INFINITY;
        let top: number = Number.POSITIVE_INFINITY;
        for (let index: number = 0; index < edges.length; index += BlockLayout.EDGE_FIELDS) {
            low = Math.min(low, edges[index], edges[index + 2]);
            high = Math.max(high, edges[index], edges[index + 2]);
            top = Math.min(top, edges[index + 1], edges[index + 3]);
        }
        low = Math.max(low, start);
        high = Math.min(high, end);
        if (!(high > low)) {
            return [[], 0, 0];
        }
        const shifted: Array<number> = edges.map((value: number, index: number) => {
            const field: number = index % BlockLayout.EDGE_FIELDS;
            return field === 4 ? value : value - (field % 2 === 0 ? low : top);
        });
        const host: BlockLayout = this.host as BlockLayout;
        const area: WrappingArea = { edges: shifted, rules, crossing, area: [start - low, Number.NEGATIVE_INFINITY, end - low, Number.POSITIVE_INFINITY] };
        this.wrapArea = area;
        this.wrapSize = high - low;
        host.wrapIn(area);
        try {
            return [(this.wrapper as InlineLayout).layout(sequence, high - low, 0, 0, 0, []) ?? [], low, top];
        } finally {
            host.wrapIn();
        }
    }

    private initialPosition(): readonly [number, number] {
        // SVG 2 §11.7: the x and y of the text element, or of the tspan that holds the first rendered character.
        const chain: Array<SvgNode> = [];
        for (let node: SvgNode | undefined = this.owner[0]; node !== undefined && this.nodeStyles.has(node); node = node.parent) {
            chain.unshift(node);
        }
        let position: readonly [number, number] = [0, 0];
        for (const node of chain) {
            const style: ComputedStyle = this.nodeStyles.get(node) as ComputedStyle;
            position = [this.lengths(node.element, "x", style, this.painter.width)[0] ?? position[0], this.lengths(node.element, "y", style, this.painter.height)[0] ?? position[1]];
        }
        return position;
    }

    private insideShape(style: ComputedStyle, matrix: Matrix): Outline | undefined {
        // CSS Shapes 2 §9.2 and CSS Round Display 1 §5.1: the shape that the text wraps in, in the axes of its layout. An SVG
        // element has no CSS box, so the reference box is the viewport, which CSS Masking 1 §5.1 gives view-box.
        const value: CssValue | undefined = style.values["shape-inside"];
        const keyword: string | undefined = this.keyword(value);
        if (value === undefined || keyword === "auto") {
            return undefined;
        }
        const reference: Box = [0, 0, this.painter.width, this.painter.height];
        const whole: Outline = [this.tagged(this.geometry.edges(this.geometry.rectangle(0, 0, reference[2], reference[3], 0, 0), matrix, this.painter.tolerance()), 0),
            [false], false];
        if (keyword === "display") {
            // The display of a page is rectangular, and the viewport is all of it that the image has.
            return whole;
        }
        if (keyword !== "outside-shape") {
            return this.shapeFrom(value, style, reference, matrix);
        }
        // The shape of shape-outside, the box for none, grown by shape-margin, whose percentages refer to the inline size.
        const outside: CssValue | undefined = style.values["shape-outside"];
        const shape: Outline | undefined = outside === undefined || this.keyword(outside) === "none" ? whole : this.shapeFrom(outside, style, reference, matrix);
        const margin: CssValue | undefined = style.values["shape-margin"];
        const grown: number = margin === undefined ? 0 : this.painter.styles.pixels(margin, this.turn === 0 ? reference[2] : reference[3]);
        if (shape === undefined || grown <= 0) {
            return shape;
        }
        const plain: Array<number> = [];
        for (let index: number = 0; index < shape[0].length; index++) {
            if (index % BlockLayout.EDGE_FIELDS !== 4) {
                plain.push(shape[0][index]);
            }
        }
        return [[...shape[0], ...this.tagged(this.geometry.grown(plain, grown, this.painter.tolerance()), shape[1].length)], [...shape[1], false], true];
    }

    private shapeFrom(value: CssValue, style: ComputedStyle, reference: Box, matrix: Matrix): Outline | undefined {
        // A basic shape in the box, the box alone, or an image; a basic shape without area leaves no room.
        const items: ReadonlyArray<CssValue> = value.kind === "list" ? value.items : [value];
        const image: CssValue | undefined = items.find((item: CssValue) => item.kind === "url" || (item.kind === "function" && !BASIC_SHAPES.has(item.name.toLowerCase())));
        if (image !== undefined) {
            return this.imageShape(image, style, reference, matrix);
        }
        const shape: CssValue | undefined = items.find((item: CssValue) => item.kind === "function");
        const outline: readonly [SvgPath, boolean] | undefined = shape === undefined ? [this.geometry.rectangle(reference[0], reference[1], reference[2], reference[3], 0, 0), false]
            : this.geometry.basicShape(shape, reference, this.keyword(style.values["direction"]) === "rtl");
        return outline === undefined ? [[], [false], false] : [this.tagged(this.geometry.edges(outline[0], matrix, this.painter.tolerance()), 0), [outline[1]], true];
    }

    private imageShape(image: CssValue, style: ComputedStyle, reference: Box, matrix: Matrix): Outline | undefined {
        // CSS Shapes 2 §9.2: a URL that names an SVG shape element gives its shape, and one that names an image the shape of its
        // alpha channel; anything else is as if auto had been given. The transform of the element applies, as for a text path.
        const styles: SvgStyles = this.painter.styles;
        if (image.kind === "url" && styles.resolve(image.href).includes("#")) {
            const target: readonly [XMLElement, SvgStyles] | undefined = this.painter.lookup(image.href);
            if (target === undefined || !target[1].isSvg(target[0]) || !SHAPE_ELEMENTS.has(target[1].localName(target[0]))) {
                return undefined;
            }
            const [shapeNode, shapeStyle]: readonly [SvgNode, ComputedStyle] = target[1].placed(target[0]);
            const path: SvgPath | undefined = this.painter.shapePath(shapeNode, shapeStyle, target[1]);
            if (path === undefined) {
                return [[], [false], false];
            }
            const tolerance: number = this.painter.tolerance();
            const placed: SvgPath = this.geometry.projectPath(path, this.painter.elementTransform(shapeNode, shapeStyle, target[1]), tolerance);
            return [this.tagged(this.geometry.edges(placed, matrix, tolerance), 0), [this.keyword(shapeStyle.values["fill-rule"]) === "evenodd"], true];
        }
        const alpha: ImageAlpha | undefined = this.painter.imagePainter(this.user as XMLElement).alpha(image, style, reference[2], reference[3]);
        return alpha === undefined ? undefined : this.alphaShape(alpha, style, reference, matrix);
    }

    private alphaShape(image: ImageAlpha, style: ComputedStyle, reference: Box, matrix: Matrix): Outline | undefined {
        // CSS Shapes 1 §4: the shape encloses the pixels whose alpha is greater than shape-image-threshold, with the image
        // stretched over the box as a replaced element of that size is; an image without alpha is opaque.
        const value: CssValue | undefined = style.values["shape-image-threshold"];
        const threshold: number = value === undefined ? 0 : (value.kind === "percentage" ? value.value / 100 : (value.kind === "number" ? value.value : 0));
        const samples: Buffer | undefined = image.alpha;
        if (samples === undefined) {
            const whole: SvgPath = this.geometry.rectangle(reference[0], reference[1], reference[2], reference[3], 0, 0);
            return threshold < 1 ? [this.tagged(this.geometry.edges(whole, matrix, this.painter.tolerance()), 0), [false], false] : [[], [false], false];
        }
        const wide: boolean = image.bits === 16;
        const opacity: (index: number) => number = (index: number): number => wide ? samples.readUInt16BE(index * 2) / 65535 : samples[index] / 255;
        const scaleX: number = reference[2] / image.width;
        const scaleY: number = reference[3] / image.height;
        const corner: (x: number, y: number) => readonly [number, number] = (x: number, y: number): readonly [number, number] =>
            this.geometry.point(matrix, reference[0] + x * scaleX, reference[1] + y * scaleY);
        const edges: Array<number> = [];
        let open: Map<string, number> = new Map<string, number>();
        for (let row: number = 0; row <= image.height; row++) {
            // A run of pixels that goes on unchanged in the next row grows into one rectangle with it.
            const runs: Map<string, number> = new Map<string, number>();
            for (let column: number = 0; row < image.height && column < image.width; column++) {
                if (opacity(row * image.width + column) <= threshold) {
                    continue;
                }
                let end: number = column + 1;
                while (end < image.width && opacity(row * image.width + end) > threshold) {
                    end++;
                }
                const key: string = column + " " + end;
                runs.set(key, open.get(key) ?? row);
                column = end;
            }
            for (const [key, from] of open) {
                if (!runs.has(key)) {
                    const [left, right]: ReadonlyArray<number> = key.split(" ").map(Number);
                    const points: ReadonlyArray<readonly [number, number]> = [corner(left, from), corner(left, row), corner(right, row), corner(right, from)];
                    points.forEach((point: readonly [number, number], index: number) => {
                        const next: readonly [number, number] = points[(index + 1) % points.length];
                        edges.push(point[0], point[1], next[0], next[1], 0);
                    });
                }
            }
            open = runs;
        }
        return [edges, [false], false];
    }

    private tagged(edges: ReadonlyArray<number>, group: number): Array<number> {
        const result: Array<number> = [];
        for (let index: number = 0; index < edges.length; index += 4) {
            result.push(edges[index], edges[index + 1], edges[index + 2], edges[index + 3], group);
        }
        return result;
    }

    private collect(node: SvgNode, style: ComputedStyle, path: SvgNode | undefined, space: [boolean]): void {
        // SVG 2 §11.5: tspan, textPath and a are inline elements, and any other child of a text element is not rendered.
        const styles: SvgStyles = this.painter.styles;
        this.nodeStyles.set(node, style);
        const first: number = this.items.length;
        const kids: Array<SvgNode> = [];
        for (const child of node.element.getContent()) {
            if (child instanceof TextNode) {
                const text: string = this.whiteSpace(child.getValue(), style, space);
                if (text.length > 0) {
                    const sequence: TextSequence = { kind: "text", text, style: this.used(style) };
                    const language: string = styles.language(node);
                    if (language.length > 0) {
                        sequence.language = language;
                    }
                    this.items.push({ kind: "text", node: sequence });
                    this.owners.push(node);
                    this.paths.push(path);
                }
                continue;
            }
            if (!(child instanceof XMLElement) || !styles.isSvg(child) || !CONTENT.has(styles.localName(child)) || styles.attribute(child, "requiredExtensions") !== undefined
                || styles.attribute(child, "systemLanguage") !== undefined || (path !== undefined && styles.localName(child) === "textPath")) {
                continue;
            }
            const childNode: SvgNode = { element: child, parent: node };
            const childStyle: ComputedStyle = styles.style(childNode, style);
            if (this.keyword(childStyle.values["display"]) !== "none") {
                kids.push(childNode);
                this.collect(childNode, childStyle, styles.localName(child) === "textPath" && this.keyword(childStyle.values["display"]) !== "contents" ? childNode : path, space);
            }
        }
        this.children.set(node, kids);
        this.ranges.set(node, [first, this.items.length]);
    }

    private whiteSpace(text: string, style: ComputedStyle, space: [boolean]): string {
        // CSS Text 4 §4.1.1: collapsible spaces and segment breaks become one space, none at the start of the line, and a
        // preserved segment break is a forced line break; SVG 2 §11.10.3.2: xml:space="preserve" is preserve-spaces.
        const mode: string = this.keyword(style.values["white-space-collapse"]) ?? "collapse";
        let result: string = "";
        for (const character of text) {
            if (character !== " " && character !== "\t" && character !== "\n" && character !== "\r") {
                result += character;
                space[0] = false;
            } else if ((character === "\n" || character === "\r") && (mode === "preserve" || mode === "preserve-breaks" || mode === "break-spaces")) {
                // §4.1.1: with preserve-breaks, the collapsible spaces around a segment break are removed.
                if (mode === "preserve-breaks") {
                    result = result.endsWith(" ") ? result.substring(0, result.length - 1) : result;
                    this.trimPrevious(result);
                }
                result += "\n";
                space[0] = mode === "preserve-breaks";
            } else if (mode === "collapse" || mode === "preserve-breaks") {
                if (!space[0] && this.started(result)) {
                    result += " ";
                    space[0] = true;
                }
            } else if (mode !== "discard") {
                result += mode === "preserve-spaces" || character === "\n" || character === "\r" ? " " : character;
                space[0] = false;
            }
        }
        return result;
    }

    private used(style: ComputedStyle): ComputedStyle {
        // SVG 2 §11.5: border-style, float, margin, padding and position have their initial values, which layout reads from
        // absent ones; §11.10: so do text-align and text-justify unless a shape holds the text.
        const values: Record<string, CssValue> = {};
        for (const name in style.values) {
            if (!RESET.test(name) && (this.shaped || !ALIGNMENT.has(name))) {
                values[name] = style.values[name];
            }
        }
        return { ...style, values };
    }

    private started(pending: string): boolean {
        return pending.length > 0 || this.items.length > 0;
    }

    private trimPrevious(pending: string): void {
        // A collapsible space that ends the text of an earlier element also comes before the segment break.
        const last: InlineItem | undefined = this.items[this.items.length - 1];
        if (pending.length > 0 || last === undefined) {
            return;
        }
        const sequence: TextSequence = last.node as TextSequence;
        const mode: string = this.keyword(sequence.style.values["white-space-collapse"]) ?? "collapse";
        if ((mode === "collapse" || mode === "preserve-breaks") && sequence.text.endsWith(" ")) {
            sequence.text = sequence.text.substring(0, sequence.text.length - 1);
        }
    }

    private trimEnd(): void {
        // CSS Text 4 §4.1.2: a collapsible space at the end of the line is removed.
        while (this.items.length > 0) {
            const last: TextSequence = this.items[this.items.length - 1].node as TextSequence;
            const mode: string = this.keyword(last.style.values["white-space-collapse"]) ?? "collapse";
            if ((mode !== "collapse" && mode !== "preserve-breaks") || !last.text.endsWith(" ")) {
                return;
            }
            last.text = last.text.substring(0, last.text.length - 1);
            if (last.text.length > 0) {
                return;
            }
            this.items.pop();
            this.owners.pop();
            this.paths.pop();
        }
    }

    private characters(text: InlineText, count: number): void {
        // SVG 2 §11.5: a character without glyphs of its own is part of the typographic character before it.
        this.owner = new Array<SvgNode>(count);
        this.runOf = new Array<TextRun>(count);
        for (let index: number = 0, item: number = 0; index < count; index++) {
            while (text.starts[item + 1] <= index) {
                item++;
            }
            this.owner[index] = this.owners[item];
        }
        for (const run of text.runs) {
            this.runOf.fill(run, run.start, run.end);
        }
        this.firstGlyph = new Int32Array(count).fill(-1);
        this.glyphCount = new Int32Array(count);
        for (let glyph: number = 0; glyph < text.glyphs.length; glyph++) {
            const cluster: number = text.clusters[glyph];
            this.firstGlyph[cluster] = this.firstGlyph[cluster] < 0 ? glyph : this.firstGlyph[cluster];
            this.glyphCount[cluster]++;
        }
        this.middle = new Uint8Array(count);
        this.advance = new Float64Array(count);
        this.forced = new Uint8Array(count);
        let owner: number = 0;
        for (let index: number = 0; index < count; index++) {
            this.forced[index] = text.codepoints[index] === LINE_FEED ? 1 : 0;
            this.middle[index] = index > 0 && this.glyphCount[index] === 0 && this.forced[index] === 0 ? 1 : 0;
            owner = this.middle[index] === 1 ? owner : index;
            if (this.forced[index] === 0) {
                this.advance[owner] += text.spacingBefore[index] + text.spacingAfter[index];
                for (let glyph: number = 0; glyph < this.glyphCount[index]; glyph++) {
                    this.advance[owner] += text.advances[this.firstGlyph[index] + glyph];
                }
            }
            this.runOf[index] = this.runOf[index] ?? this.runOf[Math.max(0, index - 1)] ?? text.runs[0];
        }
        // CSS Writing Modes 4 §9.1: combined text is one upright character 1em long, its glyphs side by side within it.
        this.combined = new Float64Array(count);
        for (const combination of text.combinations) {
            if (combination.start < count) {
                this.combined[combination.start] = combination.scale;
                this.advance[combination.start] = this.runOf[combination.start].size;
                for (let index: number = combination.start + 1; index < Math.min(count, combination.end); index++) {
                    this.middle[index] = 1;
                    this.advance[index] = 0;
                }
            }
        }
    }

    private cssPositions(text: InlineText, count: number): void {
        // SVG 2 §11.6.1: each forced line break starts a line box, and §11.5 places a right-to-left character by its start
        // edge with a negative advance; UAX #9 L1 and L2 reorder each line on its own.
        this.resetPositions(count);
        const along: Float64Array = new Float64Array(count);
        let baseline: number = 0;
        let previous: readonly [number, number] = [0, 0];
        for (let start: number = 0, end: number = 0; start < count; start = end) {
            end = start;
            while (end < count && this.forced[end] === 0) {
                end++;
            }
            end = Math.min(count, end + 1);
            const levels: Uint8Array = this.builder.lineLevels(text, start, end);
            let pen: number = 0;
            for (const index of this.visualOrder(levels, start)) {
                if (this.middle[index] === 1) {
                    continue;
                }
                const reversed: boolean = (levels[index - start] & 1) === 1;
                along[index] = reversed ? pen + this.advance[index] : pen;
                pen += this.advance[index];
                this.advance[index] = reversed ? -this.advance[index] : this.advance[index];
            }
            // CSS 2 §10.8.1: the next line's baseline is past the line before it, on the side towards which the lines stack.
            const extent: readonly [number, number] = this.lineExtent(start, end);
            if (start > 0) {
                baseline += this.forward > 0 ? previous[1] - extent[0] : previous[0] - extent[1];
            }
            previous = extent;
            this.anchored[start] = 1;
            for (let index: number = start; index < end; index++) {
                along[index] = this.middle[index] === 1 ? along[index - 1] : along[index];
                const under: number = baseline + this.baselineShift(this.owner[index]);
                this.x[index] = this.inline[0] * along[index] - this.over[0] * under;
                this.y[index] = this.inline[1] * along[index] - this.over[1] * under;
            }
        }
    }

    private visualOrder(levels: Uint8Array, start: number): Array<number> {
        // UAX #9 L2: from the highest level down to the lowest odd one, each sequence at that level or above is reversed.
        const order: Array<number> = Array.from(levels.keys(), (index: number) => start + index);
        const highest: number = Math.max(0, ...levels);
        const lowest: number = Math.min(...levels);
        for (let level: number = highest; level >= (lowest % 2 === 1 ? lowest : lowest + 1) && level >= 1; level--) {
            for (let first: number = 0; first < order.length; first++) {
                if (levels[order[first] - start] >= level) {
                    let last: number = first;
                    while (last + 1 < order.length && levels[order[last + 1] - start] >= level) {
                        last++;
                    }
                    order.splice(first, last - first + 1, ...order.slice(first, last + 1).reverse());
                    first = last;
                }
            }
        }
        return order;
    }

    private lineExtent(start: number, end: number): readonly [number, number] {
        // CSS 2 §10.8.1: each inline box on the line, the text's strut included, spans its ascent and descent, centred on the
        // central baseline where that is the dominant one, with half the leading on each side; the line box spans them all.
        let top: number = 0;
        let bottom: number = 0;
        const seen: Set<SvgNode> = new Set<SvgNode>();
        for (let index: number = start; index < end; index++) {
            for (let node: SvgNode | undefined = this.owner[index]; node !== undefined && this.nodeStyles.has(node) && !seen.has(node); node = node.parent) {
                seen.add(node);
                const values: Readonly<Record<string, CssValue>> = (this.nodeStyles.get(node) as ComputedStyle).values;
                const ascent: number = this.metrics.ascent(values);
                const descent: number = this.metrics.descent(values);
                const half: number = (this.metrics.lineHeight(values) - ascent - descent) / 2;
                const centred: boolean = this.centralBaseline(values);
                const middle: number = centred ? (ascent + descent) / 2 : 0;
                const reference: number = this.baselineShift(node) + this.dominant - (centred ? this.metrics.baseline(values, "central") : 0);
                top = Math.min(top, reference - (centred ? middle : ascent) - half);
                bottom = Math.max(bottom, reference + (centred ? middle : descent) + half);
            }
        }
        return [top, bottom];
    }

    private baselineShift(node: SvgNode): number {
        // CSS Inline 3 §4.2.2: each inline box is shifted by its baseline-shift, where sub and super drop a fifth and raise a
        // third of the parent's font size.
        let shift: number = 0;
        for (let current: SvgNode | undefined = node; current !== undefined && this.nodeStyles.has(current); current = current.parent) {
            const style: ComputedStyle = this.nodeStyles.get(current) as ComputedStyle;
            const parent: ComputedStyle | undefined = current.parent === undefined ? undefined : this.nodeStyles.get(current.parent);
            const value: CssValue | undefined = style.values["baseline-shift"];
            const keyword: string | undefined = this.keyword(value);
            if (keyword === "sub" || keyword === "super") {
                const size: number = this.metrics.fontSize((parent ?? style).values);
                shift += keyword === "sub" ? size * SUB_DROP : -size * SUPER_RISE;
            } else if (value !== undefined && keyword === undefined) {
                shift -= this.painter.styles.pixels(value, this.metrics.lineHeight(style.values));
            }
        }
        return shift;
    }

    private positioning(root: SvgNode, text: InlineText, count: number): void {
        // SVG 2 §11.5 and §11.1.1: a node's lists, indexed by code points, apply to its descendants unless theirs override them;
        // dx and dy accumulate, then x and y place their character and move those after it with it.
        const resolvedX: Array<number | undefined> = new Array<number | undefined>(count).fill(undefined);
        const resolvedY: Array<number | undefined> = new Array<number | undefined>(count).fill(undefined);
        const dx: Float64Array = new Float64Array(count);
        const dy: Float64Array = new Float64Array(count);
        const horizontal: boolean = this.turn === 0;
        // §11.5: "A textPath element always creates an anchored chunk", and a line start does so "chunks" do "not span multiple lines".
        const starts: Uint8Array = this.anchored.slice();
        const styles: SvgStyles = this.painter.styles;
        const visit: (node: SvgNode, inPath: boolean) => void = (node: SvgNode, inPath: boolean): void => {
            const name: string = styles.localName(node.element);
            const [from, to]: readonly [number, number] = this.characterRange(node, text);
            const boxless: boolean = this.keyword(this.nodeStyles.get(node)?.values["display"]) === "contents";
            if (name === "textPath" && from < count && !boxless) {
                starts[from] = 1;
                this.anchored[from] = 1;
            } else if ((name === "text" || name === "tspan") && !boxless) {
                const style: ComputedStyle = this.nodeStyles.get(node) as ComputedStyle;
                const xs: Array<number> = this.lengths(node.element, "x", style, this.painter.width);
                const ys: Array<number> = this.lengths(node.element, "y", style, this.painter.height);
                const dxs: Array<number> = this.lengths(node.element, "dx", style, this.painter.width);
                const dys: Array<number> = this.lengths(node.element, "dy", style, this.painter.height);
                const rotations: Array<number> = this.geometry.numbers(styles.attribute(node.element, "rotate") ?? "");
                const chunks: number = !inPath ? Math.max(xs.length, ys.length) : (horizontal ? xs.length : ys.length);
                for (let index: number = from; index < to; index++) {
                    const position: number = index - from;
                    this.anchored[index] = position < chunks ? 1 : starts[index];
                    resolvedX[index] = inPath && !horizontal ? undefined : (position < xs.length ? xs[position] : resolvedX[index]);
                    resolvedY[index] = inPath && horizontal ? undefined : (position < ys.length ? ys[position] : resolvedY[index]);
                    dx[index] = position < dxs.length ? dxs[position] : dx[index];
                    dy[index] = position < dys.length ? dys[position] : dy[index];
                    if (position < rotations.length) {
                        this.angle[index] = rotations[position];
                    } else if (rotations.length > 0 && index > 0) {
                        this.angle[index] = this.angle[index - 1];
                    }
                }
            }
            for (const child of this.children.get(node) ?? []) {
                visit(child, inPath || (styles.localName(child.element) === "textPath" && this.keyword(this.nodeStyles.get(child)?.values["display"]) !== "contents"));
            }
        };
        visit(root, false);
        this.anchored[0] = 1;
        if (this.wrapped) {
            // SVG 2 §11.5: wrapped text has "no further post-processing"; §11.7: only the first character's x and y count, as
            // the initial text position, and in text that a shape places none do.
            this.angle.fill(0);
            for (let index: number = 0; !this.shaped && index < count; index++) {
                this.x[index] += resolvedX[0] ?? 0;
                this.y[index] += resolvedY[0] ?? 0;
            }
            return;
        }
        // §11.2: the first glyph starts at the initial current text position even without x or y, while CSS lays a right-to-left
        // line out from its far end; §11.5's windows on a closed path count from that position.
        const startX: number = horizontal ? this.x[0] : 0;
        const startY: number = horizontal ? 0 : this.y[0];
        let shiftX: number = 0;
        let shiftY: number = 0;
        for (let index: number = 0; index < count; index++) {
            shiftX += dx[index];
            shiftY += dy[index];
            this.x[index] += shiftX - startX;
            this.y[index] += shiftY - startY;
        }
        shiftX = 0;
        shiftY = 0;
        for (let index: number = 0; index < count; index++) {
            const setX: number | undefined = resolvedX[index];
            const setY: number | undefined = resolvedY[index];
            shiftX = setX === undefined ? shiftX : setX - this.x[index];
            shiftY = setY === undefined ? shiftY : setY - this.y[index];
            this.x[index] += shiftX;
            this.y[index] += shiftY;
            if (this.middle[index] === 1 && this.anchored[index] === 1) {
                this.anchored[index] = 0;
                if (index + 1 < count) {
                    this.anchored[index + 1] = 1;
                }
            }
        }
    }

    private lengths(element: XMLElement, attribute: string, style: ComputedStyle, basis: number): Array<number> {
        // SVG 2 §11.2.1: a list of lengths, percentages and numbers; an invalid list is as if it were not there.
        const value: string = (this.painter.styles.attribute(element, attribute) ?? "").trim();
        const result: Array<number> = [];
        for (const part of value.length === 0 ? [] : value.split(LIST_SEPARATOR)) {
            const length: number | undefined = this.painter.styles.length(part, style, basis);
            if (length === undefined) {
                return [];
            }
            result.push(length);
        }
        return result;
    }

    private characterRange(node: SvgNode, text: InlineText): readonly [number, number] {
        const items: readonly [number, number] | undefined = this.ranges.get(node);
        return items === undefined ? [0, 0] : [text.starts[items[0]], text.starts[items[1]]];
    }

    private textLength(node: SvgNode, text: InlineText): boolean {
        // SVG 2 §11.5, "Apply textLength": children first; spacing moves each character by an equal share, a descendant with
        // its own textLength as one, and spacingAndGlyphs stretches the glyphs too.
        const resolved: Array<readonly [number, number]> = [];
        for (const child of this.children.get(node) ?? []) {
            if (this.textLength(child, text)) {
                resolved.push(this.characterRange(child, text));
            }
        }
        const styles: SvgStyles = this.painter.styles;
        const name: string = styles.localName(node.element);
        const value: string | undefined = styles.attribute(node.element, "textLength");
        const style: ComputedStyle = this.nodeStyles.get(node) as ComputedStyle;
        const length: number | undefined = value === undefined || (name !== "text" && name !== "tspan") || this.keyword(style.values["display"]) === "contents" ? undefined
            : styles.length(value, style, this.painter.width);
        if (length === undefined || length < 0) {
            return false;
        }
        const [from, to]: readonly [number, number] = this.characterRange(node, text);
        if (this.forced.subarray(from, to).includes(1)) {
            return false;
        }
        let low: number = Number.POSITIVE_INFINITY;
        let high: number = Number.NEGATIVE_INFINITY;
        let characters: number = 0;
        for (let index: number = from; index < to; index++) {
            if (this.middle[index] === 0) {
                low = Math.min(low, this.along(index), this.along(index) + this.advance[index]);
                high = Math.max(high, this.along(index), this.along(index) + this.advance[index]);
                const inside: readonly [number, number] | undefined = resolved.find((range: readonly [number, number]) => index >= range[0] && index < range[1]);
                characters += inside === undefined || inside[0] === index ? 1 : 0;
            }
        }
        if (low === Number.POSITIVE_INFINITY || high <= low) {
            return true;
        }
        if (styles.attribute(node.element, "lengthAdjust") === "spacingAndGlyphs") {
            const scale: number = length / (high - low);
            for (let index: number = from; index < to; index++) {
                this.move(index, (this.along(index) - low) * (scale - 1));
                this.advance[index] *= scale;
                this.stretch[index] *= scale;
            }
            return true;
        }
        const step: number = characters > 1 ? (length - (high - low)) / (characters - 1) : 0;
        const direction: number = this.keyword(style.values["direction"]) === "rtl" ? -1 : 1;
        let shift: number = 0;
        let started: boolean = false;
        for (let index: number = from; index < to; index++) {
            const inside: readonly [number, number] | undefined = resolved.find((range: readonly [number, number]) => index >= range[0] && index < range[1]);
            if (this.middle[index] === 0 && (inside === undefined || inside[0] === index)) {
                shift += started ? step : 0;
                started = true;
            }
            this.move(index, direction * shift);
        }
        return true;
    }

    private anchoring(count: number): void {
        // SVG 2 §11.5, "Apply anchoring": each anchored chunk moves so that its start, middle or end falls on its position,
        // following text-anchor and the direction of the element of its first character.
        for (let start: number = 0, end: number = 0; start < count; start = end + 1) {
            end = start;
            while (end + 1 < count && this.anchored[end + 1] === 0) {
                end++;
            }
            let low: number = Number.POSITIVE_INFINITY;
            let high: number = Number.NEGATIVE_INFINITY;
            for (let index: number = start; index <= end; index++) {
                if (this.middle[index] === 0) {
                    low = Math.min(low, this.along(index), this.along(index) + this.advance[index]);
                    high = Math.max(high, this.along(index), this.along(index) + this.advance[index]);
                }
            }
            if (low === Number.POSITIVE_INFINITY) {
                continue;
            }
            const style: ComputedStyle = this.nodeStyles.get(this.owner[start]) as ComputedStyle;
            const anchor: string = this.keyword(style.values["text-anchor"]) ?? "start";
            const rtl: boolean = this.keyword(style.values["direction"]) === "rtl";
            const shift: number = this.along(start) - (anchor === "middle" ? (low + high) / 2 : ((anchor === "start") !== rtl ? low : high));
            for (let index: number = start; index <= end; index++) {
                this.move(index, shift);
            }
        }
    }

    private textPaths(text: InlineText, count: number): void {
        // SVG 2 §11.5, "Position on path": each character's middle goes to its distance along the path, turned with it, hidden
        // past the ends of an open path or one circuit of a closed one; the text after a textPath continues from its end.
        let pathNode: SvgNode | undefined;
        let path: SvgPath | undefined;
        let length: number = 0;
        let offset: number = 0;
        let closed: boolean = false;
        let after: boolean = false;
        let endShift: readonly [number, number] = [0, 0];
        let table: Float64Array = new Float64Array(0);
        let stretching: boolean = false;
        let spaced: boolean = false;
        let chain: readonly [number, number] | undefined;
        this.warped = new Uint8Array(count);
        this.tracks = new Array<Track | undefined>(count).fill(undefined);
        this.begins = new Float64Array(count);
        this.unders = new Float64Array(count);
        this.spins = new Float64Array(count);
        const tolerance: number = this.painter.tolerance();
        for (let index: number = 0, item: number = 0; index < count; index++) {
            while (text.starts[item + 1] <= index) {
                item++;
            }
            const current: SvgNode | undefined = this.paths[item];
            if (current === undefined) {
                if (pathNode !== undefined) {
                    const end: readonly [number, number, number] | undefined = path === undefined ? undefined : this.geometry.along(path, length);
                    endShift = end === undefined ? [0, 0] : [end[0] - this.x[index], end[1] - this.y[index]];
                    after = true;
                    pathNode = undefined;
                }
                after = after && this.anchored[index] === 0;
                if (after) {
                    this.x[index] += endShift[0];
                    this.y[index] += endShift[1];
                }
                continue;
            }
            if (current !== pathNode) {
                pathNode = current;
                [path, offset] = this.pathOf(current);
                length = path === undefined ? 0 : this.geometry.length(path);
                closed = path !== undefined && this.geometry.closed(path);
                stretching = path !== undefined && length > 0 && this.painter.styles.attribute(current.element, "method") === "stretch";
                spaced = path !== undefined && length > 0 && this.painter.styles.attribute(current.element, "spacing") === "auto";
                chain = undefined;
                table = stretching || spaced ? this.trackTable(path as SvgPath, tolerance) : table;
            }
            if (this.middle[index] === 1) {
                this.x[index] = this.x[index - 1];
                this.y[index] = this.y[index - 1];
                this.angle[index] = this.angle[index - 1];
                this.hidden[index] = this.hidden[index - 1];
                continue;
            }
            const distance: number = this.along(index) + this.advance[index] / 2;
            let middle: number = distance + offset;
            if (spaced && table.length > 0) {
                const natural: number = middle;
                middle = chain === undefined ? middle : this.spaced(table, chain[0], natural - chain[1]);
                chain = [middle, natural];
            }
            let outside: boolean = middle < 0 || middle > length;
            if (closed && length > 0) {
                // §11.5: "the special wrapping criteria for single closed subpaths".
                const values: Readonly<Record<string, CssValue>> = (this.nodeStyles.get(this.owner[index]) as ComputedStyle).values;
                const anchor: string = this.keyword(values["text-anchor"]) ?? "start";
                const low: number = anchor === "middle" ? -length / 2 : ((anchor === "start") !== (this.keyword(values["direction"]) === "rtl") ? 0 : -length);
                outside = distance < low || distance > low + length || !Number.isFinite(middle);
                middle = ((middle % length) + length) % length;
            }
            const point: readonly [number, number, number] | undefined = path === undefined || outside ? undefined : this.geometry.along(path, middle);
            if (point === undefined) {
                this.hidden[index] = 1;
                continue;
            }
            // The distance under the line goes along the path's normal, which turns from its tangent as under from inline.
            const tangent: readonly [number, number] = [Math.cos(point[2]), Math.sin(point[2])];
            const centre: number = this.advance[index] / 2;
            const under: number = -(this.x[index] * this.over[0] + this.y[index] * this.over[1]);
            if (stretching && table.length > 0 && this.stretchable(index)) {
                // §11.8.2, method="stretch": the glyph outlines, not the glyph, follow the path from where the character starts on it.
                this.warped[index] = 1;
                this.tracks[index] = [table, length, closed];
                this.begins[index] = this.along(index) + offset + middle - (distance + offset);
                this.unders[index] = under;
                this.spins[index] = this.angle[index];
            }
            this.x[index] = point[0] - centre * tangent[0] - under * tangent[1];
            this.y[index] = point[1] - centre * tangent[1] + under * tangent[0];
            this.angle[index] += (point[2] - Math.atan2(this.inline[1], this.inline[0])) * 180 / Math.PI;
        }
    }

    private trackTable(path: SvgPath, tolerance: number): Float64Array {
        // The pieces of the flattened path as x0, y0, x1, y1, the distance at the start and the length, with the same lengths
        // that SvgGeometry.length and SvgGeometry.along give; a moveto has no length.
        const lines: SvgPath = this.geometry.projectedLines(path, SvgGeometry.IDENTITY3, tolerance);
        const table: Array<number> = [];
        let travelled: number = 0;
        let at: number = 0;
        let x: number = 0;
        let y: number = 0;
        for (const verb of lines.verbs) {
            if (verb === PathGeometry.CLOSE) {
                continue;
            }
            const toX: number = lines.points[at];
            const toY: number = lines.points[at + 1];
            at += 2;
            if (verb === PathGeometry.LINE) {
                const piece: number = Math.hypot(toX - x, toY - y);
                if (piece > 0) {
                    table.push(x, y, toX, toY, travelled, piece);
                }
                travelled += piece;
            }
            x = toX;
            y = toY;
        }
        return Float64Array.from(table);
    }

    private spaced(table: Float64Array, previous: number, delta: number): number {
        // §11.8.2, spacing="auto": the middle of a character is as far from the middle of the one before it, in a straight line, as
        // the two are along the path in the exact layout, so that a curve neither crowds nor spreads the characters.
        if (!(delta > 0)) {
            return previous + delta;
        }
        const track: Track = [table, table[table.length - 2] + table[table.length - 1], false];
        const origin: readonly [number, number] = this.onTrack(track, previous, 0);
        let low: number = previous;
        let high: number = previous + 2 * delta;
        for (let step: number = 0; step < 24; step++) {
            const middle: number = (low + high) / 2;
            const point: readonly [number, number] = this.onTrack(track, middle, 0);
            if (Math.hypot(point[0] - origin[0], point[1] - origin[1]) < delta) {
                low = middle;
            } else {
                high = middle;
            }
        }
        return (low + high) / 2;
    }

    private stretchable(index: number): boolean {
        // A glyph that has no outline cannot be warped, and combined text is one upright character.
        const text: InlineText = this.text as InlineText;
        if (this.glyphCount[index] === 0 || this.combined[index] > 0 || this.hyphens.has(index)) {
            return false;
        }
        for (let glyph: number = this.firstGlyph[index]; glyph < this.firstGlyph[index] + this.glyphCount[index]; glyph++) {
            if (this.outlines.path(this.runOf[index].font, text.glyphs[glyph]) === undefined) {
                return false;
            }
        }
        return true;
    }

    private warpedPath(from: number, to: number): SvgPath | undefined {
        // SVG 2 §11.8.2: the outlines of the characters that follow the path by their shapes, in the user space.
        const text: InlineText = this.text as InlineText;
        const result: SvgPath = { verbs: [], points: [] };
        const tolerance: number = this.painter.tolerance();
        for (let index: number = from; index < to; index++) {
            if (this.warped[index] === 0 || this.hidden[index] === 1 || this.invisible(this.owner[index])) {
                continue;
            }
            const run: TextRun = this.runOf[index];
            const reversed: boolean = (run.level & 1) === 1;
            const stretch: number = this.stretch[index];
            const upright: boolean = this.upright(index);
            const count: number = this.glyphCount[index];
            const scale: number = run.size / run.font.metrics.unitsPerEm;
            let pen: number = reversed ? this.advance[index] + text.spacingAfter[index] * stretch : text.spacingBefore[index] * stretch;
            for (let order: number = 0; order < count; order++) {
                const glyph: number = this.firstGlyph[index] + (reversed ? count - 1 - order : order);
                const xOffset: number = text.xOffsets?.[glyph] ?? 0;
                const yOffset: number = text.yOffsets?.[glyph] ?? 0;
                const outline: SvgPath | undefined = this.outlines.path(run.font, text.glyphs[glyph]);
                if (outline !== undefined) {
                    const placement: Matrix = upright ? [1, 0, 0, -stretch, xOffset, pen - yOffset * stretch] : [stretch, 0, 0, -1, pen + xOffset * stretch, -yOffset];
                    const local: SvgPath = this.geometry.transformPath(outline, this.geometry.concat(this.sheared(placement, run.font, upright), [scale, 0, 0, scale, 0, 0]));
                    this.warp(index, this.geometry.projectedLines(local, SvgGeometry.IDENTITY3, tolerance), Math.max(run.size / 16, tolerance), result);
                }
                pen += text.advances[glyph] * stretch;
            }
        }
        return result.verbs.length === 0 ? undefined : result;
    }

    private warp(index: number, lines: SvgPath, step: number, result: SvgPath): void {
        // Each point of the outline goes to the perpendicular of the path at its distance along the line, as far from the path as
        // it is from the line; long pieces get points of their own, so that a straight piece bends with the path.
        const track: Track = this.tracks[index] as Track;
        const spin: Matrix = this.geometry.rotation(this.spins[index]);
        const upright: boolean = this.upright(index);
        const centre: number = upright ? this.metrics.baseline((this.nodeStyles.get(this.owner[index]) as ComputedStyle).values, "central") - this.dominants[index] : 0;
        const map: (x: number, y: number) => readonly [number, number] = (x: number, y: number): readonly [number, number] => {
            const turned: readonly [number, number] = upright ? this.geometry.point(spin, x + this.over[0] * centre, y + this.over[1] * centre)
                : this.geometry.point(spin, x, y + this.dominants[index]);
            const along: number = upright ? turned[0] * this.inline[0] + turned[1] * this.inline[1] : turned[0];
            const under: number = upright ? -(turned[0] * this.over[0] + turned[1] * this.over[1]) : turned[1];
            return this.onTrack(track, this.begins[index] + along, this.unders[index] + under);
        };
        const to: (verb: number, x: number, y: number) => void = (verb: number, x: number, y: number): void => {
            const point: readonly [number, number] = map(x, y);
            result.verbs.push(verb);
            result.points.push(point[0], point[1]);
        };
        const between: (fromX: number, fromY: number, toX: number, toY: number) => void = (fromX: number, fromY: number, toX: number, toY: number): void => {
            const pieces: number = Math.ceil(Math.hypot(toX - fromX, toY - fromY) / step);
            for (let piece: number = 1; piece < pieces; piece++) {
                to(PathGeometry.LINE, fromX + (toX - fromX) * piece / pieces, fromY + (toY - fromY) * piece / pieces);
            }
        };
        let at: number = 0;
        let startX: number = 0;
        let startY: number = 0;
        let x: number = 0;
        let y: number = 0;
        for (const verb of lines.verbs) {
            if (verb === PathGeometry.CLOSE) {
                between(x, y, startX, startY);
                result.verbs.push(PathGeometry.CLOSE);
                x = startX;
                y = startY;
                continue;
            }
            const nextX: number = lines.points[at];
            const nextY: number = lines.points[at + 1];
            at += 2;
            if (verb === PathGeometry.MOVE) {
                startX = nextX;
                startY = nextY;
            } else {
                between(x, y, nextX, nextY);
            }
            to(verb, nextX, nextY);
            x = nextX;
            y = nextY;
        }
    }

    private onTrack(track: Track, distance: number, under: number): readonly [number, number] {
        // The point at a distance along the path, past its ends on the straight line of the first or last piece, and the
        // point under it by the normal that turns from the tangent as under turns from inline.
        const [table, length, closed]: Track = track;
        const along: number = closed && length > 0 ? ((distance % length) + length) % length : distance;
        const clamped: number = Math.min(Math.max(along, 0), length);
        let low: number = 0;
        let high: number = table.length / 6 - 1;
        while (low < high) {
            const middle: number = (low + high) >> 1;
            if (table[middle * 6 + 4] + table[middle * 6 + 5] >= clamped) {
                high = middle;
            } else {
                low = middle + 1;
            }
        }
        const base: number = low * 6;
        const dx: number = table[base + 2] - table[base];
        const dy: number = table[base + 3] - table[base + 1];
        const ratio: number = (clamped - table[base + 4]) / table[base + 5];
        const angle: number = Math.atan2(dy, dx);
        const ahead: number = along - clamped;
        return [table[base] + dx * ratio + Math.cos(angle) * ahead - Math.sin(angle) * under, table[base + 1] + dy * ratio + Math.sin(angle) * ahead + Math.cos(angle) * under];
    }

    private paintWarped(from: number, to: number, stroking: boolean, style: ComputedStyle): void {
        const path: SvgPath | undefined = this.warpedPath(from, to);
        if (path === undefined) {
            return;
        }
        if (!stroking) {
            if (this.painter.outline(path)) {
                this.painter.painted(false);
            }
            return;
        }
        const placed: readonly [Matrix, number] | undefined = this.painter.placed(SvgGeometry.IDENTITY);
        if (placed === undefined) {
            return;
        }
        if (this.painter.isProjected()) {
            this.painter.scaledStroke(style, placed[1]);
        }
        if (this.painter.outline(path)) {
            this.painter.pdf.content.stroke();
        }
    }

    private pathOf(node: SvgNode): readonly [SvgPath | undefined, number] {
        // SVG 2 §11.8.2: the path attribute, or the shape that href names with its transform; startOffset is a percentage of
        // the length of the path or a length along it, scaled by the path-length of the shape.
        const styles: SvgStyles = this.painter.styles;
        const style: ComputedStyle = this.nodeStyles.get(node) as ComputedStyle;
        const tolerance: number = this.painter.tolerance();
        let path: SvgPath | undefined;
        let authored: number | undefined;
        const data: string | undefined = styles.attribute(node.element, "path");
        const target: readonly [XMLElement, SvgStyles] | undefined = data === undefined ? this.painter.target(node.element) : undefined;
        if (data !== undefined) {
            path = this.geometry.parse(data);
        } else if (target !== undefined) {
            const [targetNode, targetStyle]: readonly [SvgNode, ComputedStyle] = target[1].placed(target[0]);
            const shape: SvgPath | undefined = this.painter.shapePath(targetNode, targetStyle, target[1]);
            path = shape === undefined ? undefined : this.geometry.projectPath(shape, this.painter.elementTransform(targetNode, targetStyle, target[1]), tolerance);
            const pathLength: CssValue | undefined = targetStyle.values["path-length"];
            authored = pathLength === undefined || this.keyword(pathLength) === "none" ? undefined : target[1].pixels(pathLength, 0);
        }
        if (path !== undefined && styles.attribute(node.element, "side") === "right") {
            path = this.geometry.reverse(path);
        }
        const value: string = (styles.attribute(node.element, "startOffset") ?? "0").trim();
        const total: number = path === undefined ? 0 : this.geometry.length(path);
        const given: number = styles.length(value, style, this.painter.width) ?? 0;
        // §9.6.1: a path length of zero scales by infinity, and "a value of zero scaled infinitely must remain zero"; a
        // negative one is an error and scales nothing.
        const scaled: number = authored === undefined || authored < 0 ? given : (authored > 0 ? given * total / authored : (given === 0 ? 0 : given * Number.POSITIVE_INFINITY));
        const offset: number = value.endsWith("%") ? total * Number(value.substring(0, value.length - 1)) / 100 : scaled;
        return [path, Number.isNaN(offset) ? 0 : offset];
    }

    private glyphs(from: number, to: number, mode: number, filling: boolean, asText: boolean): void {
        // ISO 32000-2 §9.4.2 and §9.3.6: each glyph placed by its own text matrix in a user space whose y goes down, filled
        // with mode 0, stroked with mode 1, and a color glyph's outline written invisible with mode 3 for its characters.
        const content: ContentStream = this.painter.pdf.content;
        const colors: ColorGlyphPainter = this.colorPainter();
        content.beginText();
        content.textRenderingMode(mode);
        let shown: string = "";
        let size: number = 0;
        let current: number = mode;
        const stroked: boolean = mode === STROKE && this.painter.isProjected();
        const areas: Array<readonly [SvgPath, number, ComputedStyle]> = [];
        this.placements(from, to, (instance: FontInstance, glyph: number, glyphSize: number, matrix: Matrix, characters: string, style: ComputedStyle): void => {
            // A font without outlines is written with no font program, so its glyphs are only text, and its color glyphs carry
            // their characters themselves.
            const outlined: boolean = colors.outlined(instance);
            const colored: boolean = filling && colors.colored(instance, glyph);
            if (!outlined && (colored || !asText)) {
                return;
            }
            // §11.9: a glyph's subpath goes around its shape, and PDF strokes the contours as they are, so a glyph whose contours
            // overlap has the outline of its area stroked after the text, and stays text only for its characters.
            const overlap: SvgPath | undefined = mode === STROKE && outlined && !colored ? this.outlines.overlapping(instance, glyph) : undefined;
            if (overlap !== undefined) {
                const area: readonly [Matrix, number] | undefined = this.painter.placed(matrix);
                if (area === undefined) {
                    return;
                }
                areas.push([this.glyphPath(overlap, instance, glyphSize, matrix), area[1], style]);
                if (!asText) {
                    return;
                }
            }
            const target: number = colored || !outlined || overlap !== undefined ? INVISIBLE : mode;
            if (target !== current) {
                content.textRenderingMode(target);
                current = target;
            }
            const font: PdfFont = this.document.fonts.font(instance, false);
            const [resource, codes]: FontRun = font.show(glyph, characters);
            if (resource.key !== shown || glyphSize !== size) {
                content.font(this.painter.pdf.useFont(resource), glyphSize);
                shown = resource.key;
                size = glyphSize;
            }
            const placed: readonly [Matrix, number] | undefined = this.painter.placed(matrix);
            if (placed === undefined) {
                return;
            }
            if (stroked) {
                this.painter.scaledStroke(style, placed[1]);
            }
            content.textMatrix(placed[0][0], placed[0][1], placed[0][2], placed[0][3], placed[0][4], placed[0][5]);
            content.showText(codes);
        });
        content.endText();
        for (const [path, scale, style] of areas) {
            if (stroked) {
                this.painter.scaledStroke(style, scale);
            }
            if (this.painter.outline(path)) {
                content.stroke();
            }
        }
    }

    private glyphPath(outline: SvgPath, instance: FontInstance, size: number, matrix: Matrix): SvgPath {
        const scale: number = size / instance.metrics.unitsPerEm;
        const points: Array<number> = [];
        for (let index: number = 0; index < outline.points.length; index += 2) {
            const point: readonly [number, number] = this.geometry.point(matrix, outline.points[index] * scale, outline.points[index + 1] * scale);
            points.push(point[0], point[1]);
        }
        return { verbs: outline.verbs, points };
    }

    private paintColored(from: number, to: number, opacity: number): void {
        // OpenType COLR, SVG, sbix and CBDT: a color glyph is drawn instead of its outline, with the palette of font-palette and
        // the color of the color property; its text space has y going up, and ColorGlyphPainter draws with y going down.
        const colors: ColorGlyphPainter = this.colorPainter();
        const pdf: PdfPage = this.painter.pdf;
        this.placements(from, to, (instance: FontInstance, glyph: number, size: number, matrix: Matrix, characters: string, style: ComputedStyle): void => {
            if (!colors.colored(instance, glyph)) {
                return;
            }
            const placed: readonly [Matrix, number] | undefined = this.painter.placed(matrix);
            if (placed === undefined) {
                return;
            }
            const space: Matrix = placed[0];
            pdf.content.save();
            pdf.content.transform(space[0], space[1], -space[2], -space[3], space[4], space[5]);
            colors.paint([{ x: 0, y: 0, glyph, text: characters, font: instance, size }], style, opacity, pdf, true);
            pdf.content.restore();
        });
    }

    private colorPainter(): ColorGlyphPainter {
        // The fonts and the palettes are the image's, and a painter keeps the palettes it resolves for its fonts.
        const styles: SvgStyles = this.painter.styles;
        const fonts: DocumentFonts = styles.fonts();
        const palettes: ReadonlyArray<PaletteRule> = styles.palettes();
        if (this.colorGlyphs === undefined || this.colorFonts !== fonts || this.colorRules !== palettes) {
            this.colorGlyphs = new ColorGlyphPainter(this.document, this.colors, fonts[0], palettes, this.formats);
            this.colorFonts = fonts;
            this.colorRules = palettes;
        }
        return this.colorGlyphs;
    }

    ink(node: SvgNode, style: ComputedStyle): Box | undefined {
        // The area that the glyphs and the decorations paint: the bounding box of each glyph's outline, which can reach out
        // of its cell, scaled from font units to the font size.
        if (this.painting) {
            return this.fresh().ink(node, style);
        }
        if (!this.layout(node, style)) {
            return undefined;
        }
        let box: Box | undefined;
        this.placements(0, this.owner.length, (instance: FontInstance, glyph: number, size: number, matrix: Matrix): void => {
            const bounds: OutlineBounds | undefined = this.outlines.bounds(instance, glyph);
            if (bounds !== undefined) {
                const scale: number = size / instance.metrics.unitsPerEm;
                box = this.geometry.union(box, this.geometry.transformBox(matrix, [bounds.xMin * scale, bounds.yMin * scale,
                    (bounds.xMax - bounds.xMin) * scale, (bounds.yMax - bounds.yMin) * scale]));
            }
        });
        const warped: SvgPath | undefined = this.warpedPath(0, this.owner.length);
        if (warped !== undefined) {
            box = this.geometry.union(box, this.geometry.bounds(warped, SvgGeometry.IDENTITY));
        }
        for (const through of [false, true]) {
            for (const [, path] of this.decorations(0, this.owner.length, through)) {
                box = this.geometry.union(box, this.geometry.bounds(path, SvgGeometry.IDENTITY));
            }
        }
        return box;
    }

    silhouette(node: SvgNode, style: ComputedStyle): Array<SvgPath> {
        // CSS Masking 1 §6.1: the silhouette of a text in a clipPath is the outlines of the glyphs it shows, scaled from font units to the font
        // size; a font with only metrics, as the standard fonts are with their AFM files, gives the boxes of its glyphs.
        if (this.painting) {
            return this.fresh().silhouette(node, style);
        }
        if (!this.layout(node, style)) {
            return [];
        }
        const paths: Array<SvgPath> = [];
        this.placements(0, this.owner.length, (instance: FontInstance, glyph: number, size: number, matrix: Matrix): void => {
            const scale: number = size / instance.metrics.unitsPerEm;
            const placed: Matrix = this.geometry.concat(matrix, [scale, 0, 0, scale, 0, 0]);
            const outline: SvgPath | undefined = this.outlines.path(instance, glyph);
            if (outline !== undefined && outline.verbs.length > 0) {
                paths.push(this.geometry.transformPath(outline, placed));
                return;
            }
            const bounds: OutlineBounds | undefined = this.outlines.bounds(instance, glyph);
            if (bounds !== undefined) {
                paths.push(this.geometry.transformPath(this.geometry.rectangle(bounds.xMin, bounds.yMin, bounds.xMax - bounds.xMin, bounds.yMax - bounds.yMin, 0, 0), placed));
            }
        });
        const warped: SvgPath | undefined = this.warpedPath(0, this.owner.length);
        if (warped !== undefined) {
            paths.push(warped);
        }
        return paths;
    }

    private placements(from: number, to: number, visit:(instance: FontInstance, glyph: number, size: number, matrix: Matrix, characters: string, style: ComputedStyle) => void): void {
        // Each glyph of the characters in order, with its font, its size, the matrix from its text space to the user space
        // and the text of the document that it shows, given with its first glyph.
        const text: InlineText = this.text as InlineText;
        for (let index: number = from; index < to; index++) {
            const ownerStyle: ComputedStyle = this.nodeStyles.get(this.owner[index]) as ComputedStyle;
            if (this.middle[index] === 1 || this.hidden[index] === 1 || this.forced[index] === 1 || this.glyphCount[index] === 0 || this.warped[index] === 1
                || this.invisible(this.owner[index])) {
                continue;
            }
            const run: TextRun = this.runOf[index];
            const reversed: boolean = (run.level & 1) === 1;
            const stretch: number = this.stretch[index];
            const frame: Matrix = this.frame(index);
            const characters: string = this.clusterText(text, index);
            if (this.combined[index] > 0) {
                // CSS Writing Modes 4 §9.1.3: the combined glyphs, compressed to fit, centred in their square of 1em.
                const [first, last]: readonly [number, number] = this.combinedGlyphs(index);
                const scale: number = this.combined[index];
                let width: number = 0;
                for (let glyph: number = first; glyph < last; glyph++) {
                    width += text.advances[glyph] * scale;
                }
                const central: number = this.metrics.baseline(ownerStyle.values, "central");
                let pen: number = -width / 2;
                for (let glyph: number = first; glyph < last; glyph++) {
                    visit(run.font, text.glyphs[glyph], run.size, this.sheared(this.geometry.concat(frame, [scale, 0, 0, -1, pen + (text.xOffsets?.[glyph] ?? 0) * scale,
                        run.size / 2 + central - (text.yOffsets?.[glyph] ?? 0)]), run.font, true), glyph === first ? characters : "", ownerStyle);
                    pen += text.advances[glyph] * scale;
                }
                continue;
            }
            const upright: boolean = this.upright(index);
            const count: number = this.glyphCount[index];
            let pen: number = reversed ? this.advance[index] + text.spacingAfter[index] * stretch : text.spacingBefore[index] * stretch;
            for (let order: number = 0; order < count; order++) {
                const glyph: number = this.firstGlyph[index] + (reversed ? count - 1 - order : order);
                const xOffset: number = text.xOffsets?.[glyph] ?? 0;
                const yOffset: number = text.yOffsets?.[glyph] ?? 0;
                // An upright glyph's offsets place its outline from its vertical origin, with the pen going down the line.
                const placement: Matrix = upright ? [1, 0, 0, -stretch, xOffset, pen - yOffset * stretch] : [stretch, 0, 0, -1, pen + xOffset * stretch, -yOffset];
                visit(run.font, text.glyphs[glyph], run.size, this.sheared(this.geometry.concat(frame, placement), run.font, upright), order === 0 ? characters : "", ownerStyle);
                pen += text.advances[glyph] * stretch;
            }
            const hyphen: readonly [Hyphen, number] | undefined = this.hyphens.get(index);
            if (hyphen !== undefined) {
                // The hyphenation string is not text of the document, so it maps to no characters.
                const hyphenFrame: Matrix = upright ? this.lineFrame(index) : frame;
                let at: number = hyphen[1];
                for (const part of reversed ? [...hyphen[0].parts].reverse() : hyphen[0].parts) {
                    for (let order: number = 0; order < part.glyphs.length; order++) {
                        const glyph: number = reversed ? part.glyphs.length - 1 - order : order;
                        visit(part.font, part.glyphs[glyph], part.size, this.sheared(this.geometry.concat(hyphenFrame, [1, 0, 0, -1, at + part.xOffsets[glyph], -part.yOffsets[glyph]]),
                            part.font, false), "", ownerStyle);
                        at += part.advances[glyph];
                    }
                }
            }
        }
    }

    private sheared(matrix: Matrix, font: FontInstance, upright: boolean): Matrix {
        // CSS Fonts 4 §2.8: a synthesized oblique face shears the glyphs, the top towards the line-right side; §2.8.2: "In vertical
        // text, for positive oblique angles, the glyph is skewed such that the line-over edge shifts towards the line-right side".
        const skew: number = Math.tan((font.skew ?? 0) * Math.PI / 180);
        if (skew === 0) {
            return matrix;
        }
        return this.geometry.concat(matrix, upright ? [1, -skew, 0, 1, 0, 0] : [1, 0, skew, 1, 0, 0]);
    }

    private combinedGlyphs(index: number): readonly [number, number] {
        const text: InlineText = this.text as InlineText;
        let end: number = index + 1;
        while (end < text.codepoints.length && this.middle[end] === 1 && this.combined[end] === 0) {
            end++;
        }
        let first: number = Number.POSITIVE_INFINITY;
        let last: number = 0;
        for (let character: number = index; character < end; character++) {
            if (this.glyphCount[character] > 0) {
                first = Math.min(first, this.firstGlyph[character]);
                last = Math.max(last, this.firstGlyph[character] + this.glyphCount[character]);
            }
        }
        return first === Number.POSITIVE_INFINITY ? [0, 0] : [first, last];
    }

    private clusterText(text: InlineText, index: number): string {
        let end: number = index + 1;
        while (end < text.codepoints.length && this.middle[end] === 1) {
            end++;
        }
        return String.fromCodePoint(...text.codepoints.slice(index, end));
    }

    private decorate(from: number, to: number, node: SvgNode, through: boolean): void {
        // SVG 2 §11.11: the decorations of an element are painted with its own fill and stroke across its characters.
        for (const [owner, path] of this.decorations(from, to, through)) {
            const ownerStyle: ComputedStyle = this.decorationStyle(this.nodeStyles.get(owner) as ComputedStyle);
            for (const operation of this.painter.paintOrder(ownerStyle).filter((name: string) => name !== "markers")) {
                if (operation === "stroke") {
                    this.painter.stroke(path, node, ownerStyle, owner);
                } else {
                    this.painter.fill(path, node, ownerStyle, owner);
                }
            }
        }
    }

    private decorations(from: number, to: number, through: boolean): Array<readonly [SvgNode, SvgPath]> {
        // CSS Text Decoration 4 §2: underlines and overlines are below the text, and a line-through above it; each element
        // that has them gets one line across all its characters, of which only the part under the characters from to to is drawn here,
        // so that a dotted, dashed or wavy pattern goes on across the elements inside it.
        const decorated: Map<SvgNode, Array<number>> = new Map<SvgNode, Array<number>>();
        const inside: (index: number) => boolean = (index: number): boolean => index >= from && index < to;
        for (let index: number = 0; index < this.owner.length; index++) {
            for (let current: SvgNode | undefined = this.owner[index]; current !== undefined && this.nodeStyles.has(current) && this.middle[index] === 0 && this.hidden[index] === 0
                && this.forced[index] === 0 && !this.invisible(this.owner[index]);
                current = current.parent) {
                const lines: CssValue | undefined = (this.nodeStyles.get(current) as ComputedStyle).values["text-decoration-line"];
                if (lines !== undefined && this.keyword(lines) !== "none") {
                    decorated.set(current, [...decorated.get(current) ?? [], index]);
                }
            }
        }
        const result: Array<readonly [SvgNode, SvgPath]> = [];
        for (const [owner, indexes] of decorated) {
            if (!indexes.some(inside)) {
                continue;
            }
            const ownerStyle: ComputedStyle = this.nodeStyles.get(owner) as ComputedStyle;
            const values: Readonly<Record<string, CssValue>> = ownerStyle.values;
            const lines: CssValue = values["text-decoration-line"];
            const kinds: Array<string> = (lines.kind === "list" ? lines.items : [lines]).map((item: CssValue) => this.keyword(item) ?? "");
            const thickness: number = this.decorationThickness(values);
            const spans: Array<Span> = [];
            if (through) {
                if (kinds.includes("line-through")) {
                    // §2.5: a line-through goes through each run at the position its font gives.
                    const run: Array<Span> = this.spans(indexes, (index: number): number => -this.metrics.strikeout(this.runOf[index].font, this.runOf[index].size)[0], 0, inside);
                    spans.push(...this.skippedSpans(run, values, indexes, thickness, false));
                }
            } else {
                const [underline, overline, switched]: readonly [number, number, boolean] = this.lineTops(values, indexes, thickness);
                if (kinds.includes("underline")) {
                    spans.push(...this.skippedSpans(this.spans(indexes, (): number => underline, switched ? -1 : 1, inside), values, indexes, thickness, true));
                }
                if (kinds.includes("overline")) {
                    spans.push(...this.skippedSpans(this.spans(indexes, (): number => overline, switched ? 1 : -1, inside), values, indexes, thickness, true));
                }
            }
            if (spans.length === 0) {
                continue;
            }
            const style: string = this.keyword(values["text-decoration-style"]) ?? "solid";
            const path: SvgPath = { verbs: [], points: [] };
            for (const span of spans) {
                this.lineShape(path, span, style, thickness);
            }
            result.push([owner, path]);
        }
        return result;
    }

    private decorationStyle(style: ComputedStyle): ComputedStyle {
        // SVG 2 §11.11 gives the lines the fill and stroke of the element; the properties of CSS Fill and Stroke 3 §6 and CSS Text
        // Decoration 4 §2.3 replace them where they are not match-text, and text-decoration-color, unless currentcolor, colors the fill.
        // The inherited values of a style are on its prototype chain, which a copy would lose.
        const values: Record<string, CssValue> = Object.create(style.values) as Record<string, CssValue>;
        const matches: (value: CssValue | undefined) => boolean = (value: CssValue | undefined): boolean => value === undefined || (value.kind === "ident" && value.lower === "match-text");
        const color: CssValue | undefined = style.values["text-decoration-color"];
        if (color !== undefined && !(color.kind === "ident" && color.lower === "currentcolor")) {
            values["fill"] = color;
        }
        for (const [name, target] of DECORATION_PAINT) {
            const own: CssValue | undefined = style.values["text-decoration-" + name];
            if (!matches(own)) {
                values[target] = own as CssValue;
            }
        }
        // The shapes of the lines can overlap, and each is a whole area of its own.
        values["fill-rule"] = { kind: "ident", name: "nonzero", lower: "nonzero" };
        return { ...style, values };
    }

    private decorationThickness(values: Readonly<Record<string, CssValue>>): number {
        // §2.4: a length or a percentage of 1em sets the thickness; auto and from-font take the thickness that the font gives.
        const value: CssValue | undefined = values["text-decoration-thickness"];
        if (value !== undefined && value.kind !== "ident") {
            return this.painter.styles.pixels(value, this.metrics.fontSize(values));
        }
        return this.metrics.underline(values)[1];
    }

    private lineTops(values: Readonly<Record<string, CssValue>>, indexes: ReadonlyArray<number>, thickness: number): readonly [number, number, boolean] {
        // The top of the underline and of the overline in the line frame, and whether the underline is on the over side. §2.7:
        // left and right name a physical side of vertical text, and the under side of the line is on the left for a clockwise turn.
        const sided: boolean = this.turn !== 0;
        const position: Array<string> = this.words(values["text-underline-position"]);
        const underOnLeft: boolean = this.turn > 0;
        const over: boolean = sided && ((position.includes("left") && !underOnLeft) || (position.includes("right") && underOnLeft));
        let lowest: number = Number.NEGATIVE_INFINITY;
        let highest: number = Number.POSITIVE_INFINITY;
        let boxLowest: number = Number.NEGATIVE_INFINITY;
        let boxHighest: number = Number.POSITIVE_INFINITY;
        const ideals: Array<number> = [];
        let previous: TextRun | undefined;
        for (const index of indexes) {
            const run: TextRun = this.runOf[index];
            const content: readonly [number, number] = this.metrics.fontContent(run.font, run.size, this.upright(index));
            const box: readonly [number, number] = this.metrics.fontEmBox(run.font, run.size, sided, this.upright(index));
            lowest = Math.max(lowest, content[1]);
            highest = Math.min(highest, -content[0]);
            boxLowest = Math.max(boxLowest, box[1]);
            boxHighest = Math.min(boxHighest, -box[0]);
            // §2.5: the ideal offset is averaged over the runs of considered text, a run being one font at one size.
            if (previous === undefined || previous.font !== run.font || previous.size !== run.size) {
                ideals.push(this.metrics.runUnderline(run.font, run.size));
            }
            previous = run;
        }
        const ideal: number = ideals.reduce((total: number, each: number) => total + each, 0) / ideals.length;
        const offset: CssValue | undefined = values["text-underline-offset"];
        const given: number | undefined = offset !== undefined && offset.kind !== "ident" ? this.painter.styles.pixels(offset, this.metrics.fontSize(values)) : undefined;
        let underline: number;
        if (over) {
            underline = highest - thickness - (given ?? 0);
        } else if (position.includes("under") || (sided && (position.includes("left") || position.includes("right")))) {
            underline = lowest + (given ?? 0);
        } else {
            underline = position.includes("from-font") ? ideal + (given ?? 0) : given ?? ideal;
        }
        // §2.7: when the underline is on the over side the overline "switches sides and is drawn on the under side".
        return [underline, over ? boxLowest : boxHighest - thickness, over];
    }

    private spans(indexes: ReadonlyArray<number>, top: (index: number) => number, outward: number, inside: (index: number) => boolean): Array<Span> {
        // Characters that follow each other on one line at one height are one piece, so that a dotted or wavy line runs through them;
        // the last two numbers of a piece are the part of it that lies under the characters that are drawn now.
        const result: Array<[Matrix, number, number, number, number, number, number]> = [];
        for (const index of indexes) {
            const frame: Matrix = this.lineFrame(index);
            const left: number = Math.min(0, this.advance[index]);
            const right: number = left + Math.abs(this.advance[index]);
            const height: number = top(index);
            let last: [Matrix, number, number, number, number, number, number] | undefined = result[result.length - 1];
            let from: number = left;
            let to: number = right;
            if (last !== undefined) {
                const moveX: number = frame[4] - last[0][4];
                const moveY: number = frame[5] - last[0][5];
                const along: number = last[0][0] * moveX + last[0][1] * moveY;
                const across: number = last[0][2] * moveX + last[0][3] * moveY;
                if (Math.abs(frame[0] - last[0][0]) < EDGE && Math.abs(frame[1] - last[0][1]) < EDGE && Math.abs(across) < EDGE && Math.abs(along + left - last[2]) < EDGE
                    && Math.abs(height - last[3]) < EDGE) {
                    from = along + left;
                    to = along + right;
                    last[2] = to;
                } else {
                    last = undefined;
                }
            }
            if (last === undefined) {
                last = [frame, left, right, height, outward, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
                result.push(last);
            }
            if (inside(index)) {
                last[5] = Math.min(last[5], from);
                last[6] = Math.max(last[6], to);
            }
        }
        return result.filter((span: readonly [Matrix, number, number, number, number, number, number]) => span[5] <= span[6]);
    }

    private skippedSpans(spans: ReadonlyArray<Span>, values: Readonly<Record<string, CssValue>>, indexes: ReadonlyArray<number>, thickness: number,
        ink: boolean): Array<Span> {
        // CSS Text Decoration 4 §2.10: holes cut only the drawn part of a piece, so that its pattern stays in phase across them.
        // skip-box and skip-self do not apply, since SVG text has no boxes or atomic inlines.
        const mode: string = ink ? this.keyword(values["text-decoration-skip-ink"]) ?? "auto" : "none";
        const inset: boolean = this.keyword(values["text-decoration-skip-inset"]) === "auto";
        const shapes: Array<SvgPath> = mode === "none" ? [] : this.inkShapes(mode === "auto");
        const spaces: ReadonlySet<number> = this.skippedSpaces();
        const result: Array<Span> = [];
        for (const span of spans) {
            const [frame, left, right, top, outward, begin, end]: Span = span;
            const holes: Array<Interval> = [];
            for (const index of spaces) {
                const place: Interval | undefined = this.alongSpan(span, index);
                if (place !== undefined) {
                    holes.push(place);
                }
            }
            if (inset) {
                const first: Interval | undefined = this.alongSpan(span, indexes[0]);
                const last: Interval | undefined = this.alongSpan(span, indexes[indexes.length - 1]);
                if (first !== undefined) {
                    holes.push([first[0], first[0] + thickness / 2]);
                }
                if (last !== undefined) {
                    holes.push([last[1] - thickness / 2, last[1]]);
                }
            }
            const inverse: Matrix | undefined = shapes.length === 0 ? undefined : this.geometry.invert(frame);
            if (inverse !== undefined) {
                const second: number = outward === 0 ? top - 2 * thickness : top + 2 * outward * thickness;
                const kind: string = this.keyword(values["text-decoration-style"]) ?? "solid";
                const upper: number = kind === "wavy" ? top - thickness : (kind === "double" ? Math.min(top, second) : top);
                const lower: number = kind === "wavy" ? top + 2 * thickness : (kind === "double" ? Math.max(top, second) + thickness : top + thickness);
                for (const shape of shapes) {
                    for (const [from, to] of this.skipping.ink(this.geometry.transformPath(shape, inverse), upper, lower)) {
                        holes.push([from - thickness, to + thickness]);
                    }
                }
            }
            for (const [from, to] of this.skipping.subtract([[begin, end]], holes)) {
                result.push([frame, left, right, top, outward, from, to]);
            }
        }
        return result;
    }

    private alongSpan(span: Span, index: number): Interval | undefined {
        const own: Matrix = span[0];
        const frame: Matrix = this.lineFrame(index);
        const moveX: number = frame[4] - own[4];
        const moveY: number = frame[5] - own[5];
        if (Math.abs(frame[0] - own[0]) >= EDGE || Math.abs(frame[1] - own[1]) >= EDGE || Math.abs(own[2] * moveX + own[3] * moveY) >= EDGE) {
            return undefined;
        }
        const left: number = own[0] * moveX + own[1] * moveY + Math.min(0, this.advance[index]);
        return [left, left + Math.abs(this.advance[index])];
    }

    private inkShapes(automatic: boolean): Array<SvgPath> {
        // A standard font has only character boxes, which cannot tell where the ink is, as auto needs and all need not; §2.10.5:
        // auto should not skip the ink of CJK scripts.
        const text: InlineText = this.text as InlineText;
        const shapes: Array<SvgPath> = [];
        for (let index: number = 0; index < this.owner.length; index++) {
            if (automatic && this.skipping.cjk(text.scripts[index])) {
                continue;
            }
            this.placements(index, index + 1, (instance: FontInstance, glyph: number, size: number, matrix: Matrix): void => {
                const scale: number = size / instance.metrics.unitsPerEm;
                const placed: Matrix = this.geometry.concat(matrix, [scale, 0, 0, scale, 0, 0]);
                const outline: SvgPath | undefined = this.outlines.path(instance, glyph);
                if (outline !== undefined && outline.verbs.length > 0) {
                    shapes.push(this.geometry.transformPath(outline, placed));
                    return;
                }
                const bounds: OutlineBounds | undefined = automatic ? undefined : this.outlines.bounds(instance, glyph);
                if (bounds !== undefined) {
                    shapes.push(this.geometry.transformPath(this.geometry.rectangle(bounds.xMin, bounds.yMin, bounds.xMax - bounds.xMin, bounds.yMax - bounds.yMin, 0, 0), placed));
                }
            });
        }
        return shapes;
    }

    private skippedSpaces(): Set<number> {
        // §2.10.4 speaks of the start and end of a line, but positioned characters make no line boxes, so a line is taken to
        // be the characters that stay on one baseline.
        const text: InlineText = this.text as InlineText;
        const spacer: (index: number) => boolean = (index: number): boolean => this.skipping.spacer(text.codepoints[index]);
        const sameLine: (first: number, second: number) => boolean = (first: number, second: number): boolean => {
            const own: Matrix = this.lineFrame(first);
            const other: Matrix = this.lineFrame(second);
            return Math.abs(own[2] * (other[4] - own[4]) + own[3] * (other[5] - own[5])) < EDGE;
        };
        const result: Set<number> = new Set<number>();
        const count: number = this.owner.length;
        for (let from: number = 0, to: number = 0; from < count; from = to) {
            to = from + 1;
            while (to < count && sameLine(from, to)) {
                to++;
            }
            let leading: number = from;
            while (leading < to && spacer(leading)) {
                leading++;
            }
            let trailing: number = to;
            while (trailing > leading && spacer(trailing - 1)) {
                trailing--;
            }
            for (let index: number = from; index < to; index++) {
                if (!spacer(index) || this.middle[index] === 1) {
                    continue;
                }
                const value: CssValue | undefined = (this.nodeStyles.get(this.owner[index]) as ComputedStyle).values["text-decoration-skip-spaces"];
                const words: ReadonlyArray<string> = value === undefined ? ["start", "end"] : this.words(value);
                if (words.includes("all") || (words.includes("start") && index < leading) || (words.includes("end") && index >= trailing)) {
                    result.add(index);
                }
            }
        }
        return result;
    }

    private lineShape(path: SvgPath, span: Span, kind: string, thickness: number): void {
        // CSS Text Decoration 4 §2.2 leaves the dots, dashes and the gap of a double line to the user agent; each is a closed
        // subpath, so that the decoration can be filled and stroked like a shape.
        const [frame, left, right, top, outward, begin, end]: Span = span;
        const local: SvgPath = { verbs: [], points: [] };
        const bar: (x: number, y: number, width: number) => void = (x: number, y: number, width: number): void => {
            local.verbs.push(PathGeometry.MOVE, PathGeometry.LINE, PathGeometry.LINE, PathGeometry.LINE, PathGeometry.CLOSE);
            local.points.push(x, y, x + width, y, x + width, y + thickness, x, y + thickness);
        };
        const middle: number = top + thickness / 2;
        if (kind === "wavy") {
            // A cubic curve with both control points at 4/3 of the amplitude reaches the amplitude at its middle.
            const half: number = 2 * thickness;
            const reach: number = thickness * 4 / 3;
            const first: number = Math.ceil((begin - left) / half - EDGE);
            const curve: SvgPath = { verbs: [PathGeometry.MOVE], points: [left + first * half, middle] };
            for (let step: number = first; left + step * half < Math.min(end, right) - EDGE; step++) {
                const x: number = left + step * half;
                const peak: number = step % 2 === 0 ? middle - reach : middle + reach;
                curve.verbs.push(PathGeometry.CURVE);
                curve.points.push(x + half / 3, peak, x + 2 * half / 3, peak, x + half, middle);
            }
            const band: SvgPath = this.geometry.outline(curve, thickness, this.painter.tolerance());
            local.verbs.push(...band.verbs);
            for (const coordinate of band.points) {
                local.points.push(coordinate);
            }
        } else if (kind === "dotted") {
            const radius: number = thickness / 2;
            const handle: number = KAPPA * radius;
            const dots: number = Math.ceil((begin - left - radius) / (2 * thickness) - EDGE);
            for (let x: number = left + radius + dots * 2 * thickness; x + radius <= right + EDGE && x < end - EDGE; x += 2 * thickness) {
                local.verbs.push(PathGeometry.MOVE, PathGeometry.CURVE, PathGeometry.CURVE, PathGeometry.CURVE, PathGeometry.CURVE, PathGeometry.CLOSE);
                local.points.push(x + radius, middle, x + radius, middle + handle, x + handle, middle + radius, x, middle + radius,
                    x - handle, middle + radius, x - radius, middle + handle, x - radius, middle, x - radius, middle - handle, x - handle, middle - radius, x, middle - radius,
                    x + handle, middle - radius, x + radius, middle - handle, x + radius, middle);
            }
        } else if (kind === "dashed") {
            const period: number = 2 * DASH * thickness;
            for (let x: number = left + Math.floor((begin - left) / period) * period; x < Math.min(end, right); x += period) {
                const from: number = Math.max(x, begin);
                const width: number = Math.min(x + DASH * thickness, end, right) - from;
                if (width > EDGE) {
                    bar(from, top, width);
                }
            }
        } else {
            bar(begin, top, end - begin);
            if (kind === "double") {
                bar(begin, outward === 0 ? top - 2 * thickness : top + 2 * outward * thickness, end - begin);
            }
        }
        const placed: SvgPath = this.geometry.transformPath(local, frame);
        path.verbs.push(...placed.verbs);
        for (const coordinate of placed.points) {
            path.points.push(coordinate);
        }
    }

    private words(value: CssValue | undefined): Array<string> {
        const items: ReadonlyArray<CssValue> = value === undefined ? [] : (value.kind === "list" ? value.items : [value]);
        return items.map((item: CssValue) => this.keyword(item) ?? "");
    }

    private keyword(value: CssValue | undefined): string | undefined {
        return value !== undefined && value.kind === "ident" ? value.lower : undefined;
    }
}
