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

import type { ContainerQuery, Declaration, DeclaredValue, DescriptorRule, FontFaceRule, PropertyRule, StyleRule, Stylesheet } from "../css/Stylesheet.js";
import { StylesheetReader } from "../css/StylesheetReader.js";
import type { CssValue } from "../css/values/CssValue.js";
import type { ElementSource, GeneratedBoxes, ImageAlpha, ImageDrawing, ImageFormat, ImageReader, ImageRequest, ImageSamples, ImageSize } from "../images/ImageFormats.js";
import { ImageFormats } from "../images/ImageFormats.js";
import { BlockLayout } from "../layout/BlockLayout.js";
import type { Transform } from "../layout/BoxSizes.js";
import { BoxSizes } from "../layout/BoxSizes.js";
import type { BoxFragment, TextPiece } from "../layout/Fragment.js";
import { BoxBuilder } from "../pdf/BoxBuilder.js";
import { QuoteSystems } from "../pdf/QuoteSystems.js";
import type { PaletteRule } from "../paint/ColorGlyphPainter.js";
import { ColorGlyphPainter } from "../paint/ColorGlyphPainter.js";
import type { ImageMarks } from "../paint/ImagePainter.js";
import type { BoxContent } from "../paint/PagePainter.js";
import { PagePainter } from "../paint/PagePainter.js";
import type { SourceElement } from "../parse/SourceElement.js";
import type { XmlRootHandler } from "../parse/XmlRootHandler.js";
import { XmlTreeBuilder } from "../parse/XmlTreeBuilder.js";
import type { DocumentFonts, Input, PageSetup } from "../PdfGenerator.js";
import type { ElementBox, InlineSequence } from "../pdf/BoxTree.js";
import { Cascade } from "../pdf/Cascade.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import { DisplayTypes } from "../pdf/DisplayTypes.js";
import type { ElementUnits } from "../pdf/ElementUnits.js";
import type { FontMetrics } from "../pdf/FontMetrics.js";
import type { Rectangle, Size } from "../pdf/PageCanvas.js";
import type { QueryContainer, StyleInput } from "../pdf/StyleComputer.js";
import { StyleComputer } from "../pdf/StyleComputer.js";
import { UserAgentRules } from "../pdf/UserAgentRules.js";
import { ValueSubstitution } from "../pdf/ValueSubstitution.js";
import { WhiteSpaceProcessor } from "../pdf/WhiteSpaceProcessor.js";
import { AlphaRenderer } from "../raster/AlphaRenderer.js";
import type { Coverage } from "../raster/AlphaRenderer.js";
import type { ColorSpaceResource } from "../writer/PdfColorSpaces.js";
import { PdfColorSpaces } from "../writer/PdfColorSpaces.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { ImageResource, PageRectangle, PdfPage } from "../writer/PdfPage.js";
import { InFlow } from "./InFlow.js";
import { MathBoxes } from "./MathBoxes.js";
import { MathLayout } from "./MathLayout.js";
import type { MathElement } from "./MathMarkup.js";
import { MathMarkup } from "./MathMarkup.js";
import type { Area } from "./MathPainter.js";
import { MathPainter } from "./MathPainter.js";

interface Formula {
    key: string;
    fragment: BoxFragment;
    layout: MathLayout;
    metrics: FontMetrics;
    palettes: ReadonlyArray<PaletteRule>;
    kept: boolean;
    factor: number;
    clipped: boolean;
    boxWidth: number;
    fixed: boolean;
}

export interface ParsedFormula {
    root: SourceElement;
    prefixes: ReadonlyMap<string, string>;
    instructions: ReadonlyArray<string>;
    fontFaces?: ReadonlyArray<FontFaceRule>;
    sharedFonts?: boolean;
}

type Language = readonly [MathMarkup, Cascade, StyleComputer];

const MATH_INNER: string = "math";
const MATH_ROOT: string = "math";
const PHYSICAL: number = 0;
const NO_BYTES: Buffer = Buffer.alloc(0);
const NO_READ: ImageReader = (): Buffer => NO_BYTES;

export class MathImage implements ImageFormat {

    static readonly NAMESPACE: string = MathMarkup.NAMESPACE;
    private static readonly TOLERANCE: number = 0.001;

    private readonly document: PdfDocument;
    protected readonly images: ImageFormats;
    protected readonly input: Input;
    protected readonly setup: () => PageSetup;
    private readonly displays: DisplayTypes = new DisplayTypes();
    private readonly sizes: BoxSizes = new BoxSizes((): number | undefined => undefined);
    private own?: Language;
    private last?: Formula;
    private noSheet?: Stylesheet;
    private readonly painters: Map<FontMetrics, readonly [PagePainter, MathPainter]> = new Map<FontMetrics, readonly [PagePainter, MathPainter]>();
    private readonly borrowed: Map<string, DocumentFonts> = new Map<string, DocumentFonts>();

    constructor(document: PdfDocument, images: ImageFormats, input: Input, setup: () => PageSetup) {
        this.document = document;
        this.images = images;
        this.input = input;
        this.setup = setup;
    }

    static accepts(read: ImageReader, href: string): boolean {
        const root: XmlRootHandler = new XmlTreeBuilder().imageRoot(read, href);
        return root.localName() === MATH_ROOT && root.namespace() === MathMarkup.NAMESPACE;
    }

    private language(root: SourceElement, prefixes: ReadonlyMap<string, string>, uri: string, metrics: FontMetrics, sheet?: Stylesheet): Language {
        // Built at the first formula, so a document without one has none of the MathML rules, hints or values.
        const input: Input = this.input;
        const rules: ReadonlyArray<StyleRule> = sheet?.styleRules ?? input.styleRules;
        const substitution: ValueSubstitution = sheet === undefined ? input.substitution : new ValueSubstitution(input.table, sheet, prefixes, uri);
        const registered: ReadonlyMap<string, PropertyRule> = sheet === undefined ? input.registered
            : new Map<string, PropertyRule>(sheet.properties.map((rule: PropertyRule): [string, PropertyRule] => [rule.name, rule]));
        const markup: MathMarkup = new MathMarkup(input.table, prefixes, uri, metrics, root.getAttributeValue("xmlns"));
        const computer: StyleComputer = new StyleComputer(input.table, metrics, substitution, registered, input.profiles,
            (property: string, value: CssValue, style: StyleInput, standard: (name: string) => CssValue | undefined, units: ElementUnits, parentSize: () => number): CssValue | undefined =>
                markup.computedValue(property, value, style, standard, units, parentSize), MathMarkup.COMPUTED);
        const agent: UserAgentRules = new UserAgentRules(input.table);
        const agentRules: Array<StyleRule> = agent.styleRules();
        agentRules.push(...markup.styleRules(agent, agentRules.length));
        const cascade: Cascade = new Cascade(root, prefixes, uri, rules, agentRules, computer,
            (element: SourceElement): ReadonlyArray<Declaration> => markup.hints(element),
            (element: SourceElement): ReadonlyArray<Declaration> => markup.attachedDeclarations(element),
            (element: SourceElement): ReadonlyArray<string> | undefined => markup.classes(element));
        markup.inFlow(new InFlow(cascade, computer));
        return [markup, cascade, computer];
    }

    private documentLanguage(): Language {
        if (this.own === undefined) {
            this.own = this.language(this.input.root, this.input.prefixes, this.input.documentUri, this.input.metrics);
        }
        return this.own;
    }

    private linkedSheet(instructions: ReadonlyArray<string>, href: string): Stylesheet {
        // A file with no style sheet of its own takes an empty one, so that nothing of the document's reaches it.
        if (instructions.length > 0) {
            return new StylesheetReader(this.input.table).readLinked(instructions, href);
        }
        this.noSheet = this.noSheet ?? new StylesheetReader(this.input.table).readLinked(instructions, href);
        return this.noSheet;
    }

    protected parsed(read: ImageReader, href: string): ParsedFormula {
        const tree: XmlTreeBuilder = new XmlTreeBuilder();
        const root: SourceElement = tree.buildFromImage(read, href);
        return { root, prefixes: tree.getPrefixes(), instructions: tree.getStyleInstructions() };
    }

    replaces(source: ElementSource): boolean {
        // MathML Core §4.1: MathML elements with display math "control box generation and layout according to their tag
        // name", inside math or not; the first one met outside a formula is drawn as one image with its subtree.
        return this.displays.parse(source.style.values["display"]).inner === MATH_INNER;
    }

    style(element: SourceElement, parent: ComputedStyle | undefined, root: ComputedStyle | undefined, viewport: Size, containers: () => Iterable<QueryContainer>): ComputedStyle {
        const [, cascade, computer]: Language = this.documentLanguage();
        const cascaded: Map<string, DeclaredValue> = cascade.element(element, (queries: ReadonlyArray<ContainerQuery>) =>
            computer.containersHold(queries, containers, viewport));
        return computer.compute(StyleComputer.input(cascaded, viewport, containers, parent, root, element));
    }

    generates(): boolean {
        return true;
    }

    pseudo(element: SourceElement, name: string, holds: (queries: ReadonlyArray<ContainerQuery>) => boolean): Map<string, DeclaredValue> {
        // The ::before and ::after rules of an element of the document's formulas, which only the formula's cascade can match.
        return this.documentLanguage()[1].element(element, holds, name);
    }

    viewportUsed(): boolean {
        return this.own?.[2].viewportUsed === true;
    }

    unclipped(): boolean {
        // MathML Core §3.2.1.1 sizes a token by its ink, and mpadded or a positioned child can put ink outside the formula,
        // which only the overflow property of its box clips.
        return true;
    }

    private keep(messages: ReadonlyArray<string>): void {
        for (const message of messages) {
            if (!this.images.diagnostics.includes(message)) {
                this.images.diagnostics.push(message);
            }
        }
    }

    size(read: ImageReader, href: string, available?: number): ImageSize | undefined {
        const formula: Formula | undefined = this.formula(href, available, read);
        if (formula === undefined) {
            return undefined;
        }
        const fragment: BoxFragment = formula.fragment;
        const width: number = formula.boxWidth;
        const height: number = fragment.blockSize * formula.factor;
        const size: ImageSize = { width, height, turned: false, raster: false };
        if (this.images.source(href) === undefined && width > 0 && height > 0) {
            size.ratio = width / height;
        }
        if (fragment.firstBaseline !== undefined) {
            size.baseline = fragment.firstBaseline * formula.factor;
        }
        return size;
    }

    content(read: ImageReader, href: string): readonly [number, number] | undefined {
        // CSS Sizing 4 §5.3: the internal layout intrinsic size of a MathML document is the size of its laid out math box.
        const size: ImageSize | undefined = this.size(read, href);
        return size === undefined || size.width === undefined || size.height === undefined ? undefined : [size.width, size.height];
    }

    key(drawing: ImageDrawing, href: string): string {
        // CSS Backgrounds 3 §2.5: a fixed background in a formula of the document is placed by the page box, so each place of the page box is a
        // drawing of its own; a formula file is a document whose viewport is the image itself.
        const size: string = drawing.width + "x" + drawing.height + (drawing.shapes === true ? "s" : "");
        const page: readonly [number, number, number, number] | undefined = drawing.page;
        if (page === undefined || this.images.source(href) === undefined) {
            return size;
        }
        const formula: Formula | undefined = this.formula(href, drawing.width, NO_READ);
        return formula?.fixed === true ? size + "@" + page.join(",") : size;
    }

    draw(request: ImageRequest): ImageResource | undefined {
        // MathML Core §3.1.2: a size given to the content box "is used instead", the math content box aligned with it, so an element
        // is laid out in the width of its box and never scaled.
        const inFile: boolean = this.images.source(request.href) === undefined;
        const formula: Formula | undefined = this.formula(request.href, inFile ? undefined : request.width, (position: number, length: number) => request.data.subarray(position, position + length));
        if (formula === undefined) {
            return undefined;
        }
        const fragment: BoxFragment = formula.fragment;
        // A file is drawn at its natural size, and the form's matrix scales everything in it, glyphs included; so is a formula that
        // overflow="scale" shrinks, and a clipped one is as wide as the width that clips it.
        const natural: boolean = formula.factor < 1 || (inFile && !formula.clipped);
        const width: number = natural ? fragment.inlineSize : (inFile ? formula.boxWidth : request.width);
        const height: number = natural || inFile ? fragment.blockSize : request.height;
        const placed: readonly [PagePainter, BoxContent, Transform, Area] | undefined = this.placed(formula, width, height);
        if (placed === undefined) {
            return undefined;
        }
        const [painter, content, transform, area]: readonly [PagePainter, BoxContent, Transform, Area] = placed;
        const across: number = width > 0 ? width : 1;
        const down: number = height > 0 ? height : 1;
        const given: readonly [number, number, number, number] | undefined = request.page;
        const page: Rectangle | undefined = inFile ? { x: 0, y: 0, width, height } : (given === undefined ? undefined
            : { x: given[0] * across, y: height - (1 - given[1]) * down, width: given[2] * across, height: given[3] * down });
        const form: PdfPage = this.document.startForm(width, height, true);
        let marks: ImageMarks = { links: [], destinations: [] };
        if (request.shapes === true) {
            painter.formulaShapes(fragment, transform, form, content, area);
        } else {
            marks = painter.formula(fragment, transform, form, content, area, page);
        }
        const resource: ImageResource = this.document.finishForm(form, [area[0], height - area[1] - area[3], area[2], area[3]], [1 / across, 0, 0, 1 / down, 0, 0]);
        resource.width = width;
        resource.height = height;
        if (marks.links.length > 0) {
            resource.links = marks.links.map(([area, name, internal]: readonly [PageRectangle, string, boolean]): readonly [PageRectangle, string, boolean] =>
                [{ x: area.x / across, y: 1 - (height - area.y) / down, width: area.width / across, height: area.height / down }, name, internal]);
        }
        if (marks.destinations.length > 0) {
            resource.destinations = marks.destinations.map(([name, x, y]: readonly [string, number, number]): readonly [string, number, number] =>
                [name, x / across, 1 - (height - y) / down]);
        }
        return resource;
    }

    private placed(formula: Formula, width: number, height: number): readonly [PagePainter, BoxContent, Transform, Area] | undefined {
        const fragment: BoxFragment = formula.fragment;
        const setup: PageSetup = this.setup();
        // MathML Core §2.2.2: the boxes of the formula are painted as all boxes are, with the formula's fonts, and math layout gives what it
        // draws for each of them.
        let painters: readonly [PagePainter, MathPainter] | undefined = this.painters.get(formula.metrics);
        if (painters === undefined) {
            painters = [new PagePainter({ ...setup, metrics: formula.metrics, palettes: formula.palettes }, this.document),
                new MathPainter(this.document, setup.colors, formula.metrics, setup.viewport, this.images, formula.palettes)];
            painters[1].use(painters[0].imagePainter());
            if (formula.kept) {
                this.painters.set(formula.metrics, painters);
            }
        }
        const [painter, math]: readonly [PagePainter, MathPainter] = painters;
        const content: BoxContent = math.content(formula.layout.graphics);
        const frame: number = this.sizes.frame(fragment.box.style);
        const transform: Transform = this.sizes.between(frame, PHYSICAL, fragment.inlineSize, fragment.blockSize);
        // The form's box is what is painted and not the size of the formula, and it is in the form's own space, where y goes up.
        const painted: Area | undefined = painter.extent(fragment, transform, content);
        if (painted === undefined && (width <= 0 || height <= 0)) {
            return undefined;
        }
        const ink: Area = painted ?? [0, 0, width, height];
        // A renderer rounds the edges of a clip to its pixels, which can lose a row of ink lying on an edge, so the box ends past it.
        const left: number = Math.floor(Math.min(0, ink[0])) - MathPainter.EDGE;
        const top: number = Math.floor(Math.min(0, ink[1])) - MathPainter.EDGE;
        const right: number = Math.ceil(formula.clipped ? width : Math.max(width, ink[0] + ink[2])) + MathPainter.EDGE;
        const bottom: number = Math.ceil(Math.max(height, ink[1] + ink[3])) + MathPainter.EDGE;
        return [painter, content, transform, [left, top, right - left, bottom - top]];
    }

    private rendered(href: string, data: Buffer, render: (renderer: AlphaRenderer, width: number, height: number, density: number, draw: (page: PdfPage) => void) => Coverage): Coverage | undefined {
        const inFile: boolean = this.images.source(href) === undefined;
        const formula: Formula | undefined = this.formula(href, undefined, (position: number, length: number) => data.subarray(position, position + length));
        if (formula === undefined) {
            return undefined;
        }
        const fragment: BoxFragment = formula.fragment;
        const width: number = formula.factor < 1 || !formula.clipped ? fragment.inlineSize : formula.boxWidth;
        const height: number = fragment.blockSize;
        const placed: readonly [PagePainter, BoxContent, Transform, Area] | undefined = this.placed(formula, width, height);
        if (placed === undefined) {
            return undefined;
        }
        const page: Rectangle | undefined = inFile ? { x: 0, y: 0, width, height } : undefined;
        return render(new AlphaRenderer(this.document), width, height, formula.factor, (target: PdfPage): void => {
            target.content.transform(1, 0, 0, -1, 0, height);
            placed[0].formula(fragment, placed[2], target, placed[1], placed[3], page);
        });
    }

    samples(href: string, data: Buffer): readonly [ImageSamples, ColorSpaceResource] | undefined {
        const found: Coverage | undefined = this.rendered(href, data, (target: AlphaRenderer, width: number, height: number, density: number, draw: (page: PdfPage) => void): Coverage =>
            target.rgb(width, height, density, draw));
        return found === undefined ? undefined : [AlphaRenderer.samplesOf(found), PdfColorSpaces.RGB];
    }

    alpha(href: string, data: Buffer): ImageAlpha | undefined {
        const found: Coverage | undefined = this.rendered(href, data, (target: AlphaRenderer, width: number, height: number, density: number, draw: (page: PdfPage) => void): Coverage =>
            target.coverage(width, height, density, false, draw));
        return found === undefined ? undefined : AlphaRenderer.alphaOf(found);
    }

    private fileContent(root: SourceElement, style: ComputedStyle, language: Language, setup: PageSetup): ReadonlyMap<SourceElement, GeneratedBoxes> | undefined {
        // A formula file is a document of its own, so its ::before and ::after rules and its counters are those of its own builder.
        if (!language[1].usesPseudoElement("before") && !language[1].usesPseudoElement("after")) {
            return undefined;
        }
        const builder: BoxBuilder = new BoxBuilder(language[1], language[2], new ImageFormats(this.document), setup.viewport, this.input.counterStyles, new QuoteSystems(), false, false,
            setup.references, [], false);
        return builder.formulaBoxes(root, style);
    }

    private formula(href: string, available: number | undefined, read: ImageReader): Formula | undefined {
        const setup: PageSetup = this.setup();
        // The viewport is part of the key because a formula sized while the boxes were built had the page area that media queries assume.
        const key: string = href + "@" + (available ?? "") + "@" + setup.viewport.width + "x" + setup.viewport.height;
        if (this.last?.key === key) {
            return this.last;
        }
        const source: ElementSource | undefined = this.images.source(href);
        let language: Language;
        let element: SourceElement;
        let style: ComputedStyle;
        let root: ComputedStyle;
        let fonts: DocumentFonts = this.input.fonts;
        let palettes: ReadonlyArray<PaletteRule> = setup.palettes;
        let generated: ReadonlyMap<SourceElement, GeneratedBoxes> | undefined;
        const fixedWidth: number | undefined = available;
        // Fonts of a file's own rules serve only that file, so a document with many such files does not keep them all.
        let kept: boolean = true;
        if (source === undefined) {
            // A file is a document of its own: the document's style sheet and its @font-face rules (CSS Fonts 4 §4) do not reach
            // into it, and it has the MathML rules, its own markup and the style sheets its prolog links.
            let parsed: ParsedFormula;
            try {
                parsed = this.parsed(read, href);
            } catch (error) {
                this.images.report(href, "cannot be parsed: " + (error instanceof Error ? error.message : String(error)));
                return undefined;
            }
            element = parsed.root;
            const sheet: Stylesheet = this.linkedSheet(parsed.instructions, href);
            this.keep(sheet.diagnostics);
            const borrowed: ReadonlyArray<FontFaceRule> = parsed.fontFaces ?? [];
            const shared: boolean = borrowed.length === 0 || parsed.sharedFonts === true;
            fonts = this.fileFonts(sheet, borrowed, shared);
            kept = shared && sheet.fontFaces.length === 0 && sheet.fontFeatureValues.length === 0 && sheet.fontPalettes.length === 0;
            language = this.language(element, parsed.prefixes, href, fonts[0], sheet);
            style = language[2].compute(StyleComputer.input(language[1].element(element, () => false), setup.viewport, StyleComputer.NO_CONTAINERS, undefined, undefined, element));
            root = style;
            generated = this.fileContent(element, style, language, setup);
            palettes = sheet.fontPalettes.map((rule: DescriptorRule) => ColorGlyphPainter.fromRule(rule, language[2], root, setup.viewport));
        } else {
            language = this.documentLanguage();
            element = source.element;
            style = source.style;
            root = setup.root;
            generated = source.generated;
        }
        const [metrics, text]: DocumentFonts = fonts;
        const [markup, cascade, computer]: Language = language;
        const boxes: MathBoxes = new MathBoxes(markup, cascade, computer, setup.references, generated);
        const box: ElementBox | undefined = boxes.build(element, style, setup.viewport, root);
        if (box === undefined) {
            return undefined;
        }
        const sequences: Array<InlineSequence> = new WhiteSpaceProcessor().process(box);
        text.prepare(sequences);
        const host: BlockLayout = new BlockLayout(metrics, text, this.images);
        const layout: MathLayout = new MathLayout(host, new BoxSizes((): number | undefined => undefined), metrics, boxes.elements);
        const fragment: BoxFragment = layout.formula(box, {}, fixedWidth);
        // MathML 4 §2.2.1: by overflow, a formula wider than the width available is scaled to fit or cut off at it, as scroll shows
        // it too in a PDF; linebreak and elide have laid it out in that width already.
        const math: MathElement | undefined = boxes.elements.get(box);
        const limit: number | undefined = math?.maxWidth ?? available;
        const wide: boolean = limit !== undefined && fragment.inlineSize > limit + MathImage.TOLERANCE;
        const scaled: boolean = wide && math?.overflow === "scale";
        const clipped: boolean = wide && (math?.overflow === "truncate" || math?.overflow === "scroll");
        const factor: number = scaled ? (limit as number) / fragment.inlineSize : 1;
        const boxWidth: number = scaled || clipped ? limit as number : fragment.inlineSize;
        const fixed: boolean = this.fixedInside(fragment);
        this.last = { key, fragment, layout, metrics, palettes, kept, factor, clipped, boxWidth, fixed };
        return this.last;
    }

    private fileFonts(sheet: Stylesheet, borrowed: ReadonlyArray<FontFaceRule>, shared: boolean): DocumentFonts {
        // The fonts of rules taken from the document are kept for the next file only when they may be shared; a font that a file
        // chose for itself serves that file alone.
        if (borrowed.length === 0 || !shared || sheet.fontFaces.length > 0 || sheet.fontFeatureValues.length > 0) {
            return this.input.fontsFor([...sheet.fontFaces, ...borrowed], sheet.fontFeatureValues);
        }
        const key: string = borrowed.map((rule: FontFaceRule) => String(rule.order)).join(" ");
        let fonts: DocumentFonts | undefined = this.borrowed.get(key);
        if (fonts === undefined) {
            fonts = this.input.fontsFor(borrowed, []);
            this.borrowed.set(key, fonts);
        }
        return fonts;
    }

    private fixedInside(fragment: BoxFragment): boolean {
        // CSS Backgrounds 3 §2.5: whether a box inside the formula has a background image with background-attachment fixed.
        for (const child of fragment.children ?? []) {
            const boxes: ReadonlyArray<BoxFragment> = child.kind === "box" ? [child] : child.pieces.filter((piece: TextPiece | BoxFragment): piece is BoxFragment => piece.kind === "box");
            for (const box of boxes) {
                if (this.fixedLayer(box.box.style) || this.fixedInside(box)) {
                    return true;
                }
            }
        }
        return false;
    }

    private fixedLayer(style: ComputedStyle): boolean {
        // §2.1 and §3: the attachments of a list shorter than the layers repeat.
        const list: (value: CssValue | undefined) => ReadonlyArray<CssValue> = (value: CssValue | undefined): ReadonlyArray<CssValue> =>
            value === undefined ? [] : (value.kind === "list" && value.separator === "comma" ? value.items : [value]);
        const images: ReadonlyArray<CssValue> = list(style.values["background-image"]);
        const attachments: ReadonlyArray<CssValue> = list(style.values["background-attachment"]);
        return attachments.length > 0 && images.some((image: CssValue, layer: number) => {
            const attachment: CssValue = attachments[layer % attachments.length];
            return !(image.kind === "ident" && image.lower === "none") && attachment.kind === "ident" && attachment.lower === "fixed";
        });
    }
}
