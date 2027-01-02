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

import { existsSync } from "node:fs";
import { resolve as resolvePath } from "node:path";
import { pathToFileURL } from "node:url";
import { PropertyTable } from "./css/PropertyTable.js";
import type { DeclaredValue, Declaration, DescriptorRule, FontFaceRule, FontFeatureValuesRule, MarginRule, PageRule, PropertyRule, StyleRule, Stylesheet, TocRule } from "./css/Stylesheet.js";
import { StylesheetReader } from "./css/StylesheetReader.js";
import type { CssValue, FunctionValue } from "./css/values/CssValue.js";
import { FontCatalog } from "./fonts/FontCatalog.js";
import { BmpImage } from "./images/BmpImage.js";
import { GifImage } from "./images/GifImage.js";
import { HeifImage } from "./images/HeifImage.js";
import type { ImageAlpha, ImageFormat } from "./images/ImageFormats.js";
import { ImageFormats } from "./images/ImageFormats.js";
import { Jp2Image } from "./images/Jp2Image.js";
import { JpegImage } from "./images/JpegImage.js";
import { PngImage } from "./images/PngImage.js";
import { TiffImage } from "./images/TiffImage.js";
import { WebpImage } from "./images/WebpImage.js";
import type { Candidate } from "./layout/BlockLayout.js";
import { BlockLayout } from "./layout/BlockLayout.js";
import { BoxSizes } from "./layout/BoxSizes.js";
import { PageDriver } from "./pages/PageDriver.js";
import { PageFloatPlan } from "./pages/PageFloatPlan.js";
import type { PaletteRule } from "./paint/ColorGlyphPainter.js";
import { ColorGlyphPainter } from "./paint/ColorGlyphPainter.js";
import { ColorOutput } from "./paint/ColorOutput.js";
import { ElementImages } from "./paint/ElementImages.js";
import { ImagePainter } from "./paint/ImagePainter.js";
import { PagePainter } from "./paint/PagePainter.js";
import { SourceElement } from "./parse/SourceElement.js";
import { XmlTreeBuilder } from "./parse/XmlTreeBuilder.js";
import { BoxBuilder } from "./pdf/BoxBuilder.js";
import { BoxContents } from "./pdf/BoxContents.js";
import type { ElementBox, TextSequence } from "./pdf/BoxTree.js";
import { Cascade } from "./pdf/Cascade.js";
import { ColorProfiles } from "./pdf/ColorProfiles.js";
import type { AppliedFallback, ComputedStyle } from "./pdf/ComputedStyle.js";
import { CounterStyles } from "./pdf/CounterStyles.js";
import { CrossReferences } from "./pdf/CrossReferences.js";
import { FirstLetterBoxes } from "./pdf/FirstLetterBoxes.js";
import { FontFeatures } from "./pdf/FontFeatures.js";
import { FontMatcher } from "./pdf/FontMatcher.js";
import { FontMetrics } from "./pdf/FontMetrics.js";
import { InlineTextBuilder } from "./pdf/InlineTextBuilder.js";
import { MathImage } from "./mathml/MathImage.js";
import { TexImage } from "./tex/TexImage.js";
import type { PageContext, Rectangle, Size } from "./pdf/PageCanvas.js";
import { PageCanvasBuilder } from "./pdf/PageCanvasBuilder.js";
import { QuoteSystems } from "./pdf/QuoteSystems.js";
import { StyleComputer } from "./pdf/StyleComputer.js";
import { UserAgentRules } from "./pdf/UserAgentRules.js";
import { ValueSubstitution } from "./pdf/ValueSubstitution.js";
import { WhiteSpaceProcessor } from "./pdf/WhiteSpaceProcessor.js";
import { SvgImage } from "./svg/SvgImage.js";
import { FontRejected } from "./fonts/FontRejected.js";
import { PdfDocument } from "./writer/PdfDocument.js";

export interface PageSetup {
    root: ComputedStyle;
    builder: BoxBuilder;
    boxes: ElementBox;
    canvases: PageCanvasBuilder;
    viewport: Size;
    recto: "left" | "right";
    firstSide: "left" | "right";
    layout: BlockLayout;
    profiles: ColorProfiles;
    colors: ColorOutput;
    images: ImageFormats;
    metrics: FontMetrics;
    text: InlineTextBuilder;
    counterStyles: CounterStyles;
    marginsLater: boolean;
    references: CrossReferences;
    whiteSpace: WhiteSpaceProcessor;
    letters: FirstLetterBoxes;
    palettes: ReadonlyArray<PaletteRule>;
    reports: Array<ReadonlyArray<string>>;
    floats: PageFloatPlan;
    elements: ElementImages;
}

export type DocumentFonts = readonly [FontMetrics, InlineTextBuilder];

export interface Input {
    root: SourceElement;
    documentUri: string;
    cssPath: string;
    prefixes: ReadonlyMap<string, string>;
    table: PropertyTable;
    substitution: ValueSubstitution;
    registered: ReadonlyMap<string, PropertyRule>;
    styleRules: ReadonlyArray<StyleRule>;
    computer: StyleComputer;
    cascade: Cascade;
    canvases: PageCanvasBuilder;
    assumed: Size;
    counterStyles: CounterStyles;
    text: InlineTextBuilder;
    metrics: FontMetrics;
    fonts: DocumentFonts;
    fontFaces: ReadonlyArray<FontFaceRule>;
    fontFeatureValues: ReadonlyArray<FontFeatureValuesRule>;
    fontsFor: (rules: ReadonlyArray<FontFaceRule>, features: ReadonlyArray<FontFeatureValuesRule>) => DocumentFonts;
    profiles: ColorProfiles;
    marginBoxes: boolean;
    countsPages: boolean;
    marginTargets: boolean;
    targetCounters: boolean;
    linkCounters: boolean;
    pageFootnotes: boolean;
    tocRules: ReadonlyArray<TocRule>;
    fontPalettes: ReadonlyArray<DescriptorRule>;
    reports: Array<ReadonlyArray<string>>;
    hostSheet?: Stylesheet;
}

const PAGES: string = "pages";
const PAGE: string = "page";
const TARGET: string = "target-";
const TARGET_COUNTERS: RegExp = /target-counters?\(/i;
const LINK_COUNTERS: RegExp = new RegExp(PropertyTable.LINK_COUNTER + "\\(\\s*(?!page\\s*[,)])", "i");
const TARGET_FUNCTIONS: RegExp = /target-(?:counters?|text)\(/i;
const COUNTS_PAGES: RegExp = /counters?\(\s*pages\s*[,)]/i;
const VARIABLE: RegExp = /var\(/i;
const FOOTNOTE: string = "footnote";
const FOOTNOTE_NAME: RegExp = /(^|[^-\w])footnote([^-\w]|$)/;
const COUNTER_PROPERTIES: ReadonlySet<string> = new Set<string>(["counter-reset", "counter-increment", "counter-set"]);

export class PdfGenerator {

    readonly warnings: Array<string> = [];
    private readonly fontFolder?: string;
    private readonly catalog?: string;
    private readonly linearize: boolean;
    private readonly contents: BoxContents = new BoxContents();
    private readonly ignoredFonts: Set<string> = new Set<string>();

    constructor(fontFolder?: string, catalog?: string, linearize: boolean = false) {
        this.linearize = linearize;
        if (fontFolder !== undefined) {
            this.fontFolder = fontFolder;
        }
        if (catalog !== undefined) {
            this.catalog = catalog;
        }
    }

    generate(xmlPath: string, cssPath: string, pdfPath: string): void {
        this.ignoredFonts.clear();
        const dropped: Array<string> = [];
        for (;;) {
            // One generator can make several documents, and the warnings it shows are those of the last one.
            this.warnings.length = 0;
            this.warnings.push(...dropped);
            try {
                this.compose(xmlPath, cssPath, pdfPath);
                return;
            } catch (error) {
                if (!(error instanceof FontRejected) || this.ignoredFonts.has(error.face)) {
                    throw error;
                }
                // The text is already measured with the font, so the document is laid out again without it.
                this.ignoredFonts.add(error.face);
                dropped.push(error.message);
            }
        }
    }

    private compose(xmlPath: string, cssPath: string, pdfPath: string): void {
        const input: Input = this.read(xmlPath, cssPath);
        const document: PdfDocument = new PdfDocument(pdfPath, this.linearize);
        // ISO 32000-2 §14.9.2.2: the catalog's Lang is the default language of the document, which is that of its root element.
        const language: string | undefined = input.cascade.languageOf(input.root);
        if (language !== undefined) {
            document.setLanguage(language);
        }
        const colors: ColorOutput = new ColorOutput(document, input.profiles);
        const references: CrossReferences = new CrossReferences(input.documentUri, input.marginTargets, input.cascade);
        let setup: PageSetup | undefined;
        let building: PageSetup | undefined;
        // An image can be sized while the boxes are still being built, to judge that it is usable, so the images use what the setup has by then.
        const current: () => PageSetup = (): PageSetup => (setup ?? building) as PageSetup;
        const images: ImageFormats = this.imageFormats(document, colors, input, current);
        try {
            setup = this.pageSetup(input, references, images, colors, document, (provisional: PageSetup): void => {
                building = provisional;
            });
            // CSS Writing Modes 4 §8.2: the page progression is right to left when the first page is a left page.
            document.setProgression(setup.recto === "left");
            this.contents.settle(setup);
            // CSS Content 3 §2.6: the page of a target is known only from a layout, so the layout that shows it comes after; so are the last page
            // that float-defer counts from (CSS Page Floats 3 §5.1) and the static positions of fixed boxes and of absolute boxes that
            // start on the first page (CSS Position 3 §3.5.2).
            const ends: Map<number, Candidate> = new Map<number, Candidate>();
            // The string() values that pages laid out while earlier pages were held show, once those pages are final (CSS Fragmentation 4 §5.5).
            const heldStrings: Map<TextSequence, Array<string>> = new Map<TextSequence, Array<string>>();
            let previous: PageDriver | undefined;
            if (references.showsPages || input.pageFootnotes || setup.builder.deferredFloats || setup.layout.usesStaticPlaces(setup.boxes)) {
                previous = new PageDriver(setup, document, ends, heldStrings);
                previous.run(false, false);
                setup.builder.labelStrings = previous.labelStrings;
                this.contents.settle(setup);
            }
            let driver: PageDriver = new PageDriver(setup, document, ends, heldStrings);
            const shown: Set<string> = new Set<string>([JSON.stringify([[...references.shown], setup.builder.labelTexts(), [...references.footnotesShown.values()],
                setup.floats.key(), [...heldStrings.values()], setup.elements.key()])]);
            let comparing: boolean = true;
            while (!driver.run(true, comparing)) {
                document.restart();
                colors.restart();
                images.restart();
                setup.builder.labelStrings = driver.labelStrings;
                this.contents.settle(setup);
                const key: string = JSON.stringify([[...references.shown], setup.builder.labelTexts(), [...references.footnotesShown.values()], setup.floats.key(),
                    [...heldStrings.values()], setup.elements.key()]);
                if (shown.has(key) && previous !== undefined) {
                    // With no page that can end earlier, the pages are single pieces that allow no other layout.
                    comparing = this.endEarlier(setup.layout, ends, previous, driver);
                    shown.clear();
                }
                shown.add(key);
                previous = driver;
                driver = new PageDriver(setup, document, ends, heldStrings);
            }
            setup.reports.push(driver.diagnostics);
            references.reportLinks((id: string) => document.hasDestination(id));
            this.outline(setup, document, driver);
            document.finish();
        } catch (error) {
            document.abort();
            throw error;
        } finally {
            // The classes keep adding the minor problems they find while the run goes on, so they are read when it ends.
            const reports: Array<ReadonlyArray<string>> = [...input.reports, references.diagnostics, images.diagnostics];
            if (setup !== undefined) {
                reports.push(...setup.reports);
            }
            for (const report of reports) {
                this.warnings.push(...report);
            }
        }
    }

    private imageFormats(document: PdfDocument, colors: ColorOutput, input: Input, setup: () => PageSetup): ImageFormats {
        const images: ImageFormats = new ImageFormats(document);
        images.register(PngImage.accepts, (): ImageFormat => new PngImage(images));
        images.register(JpegImage.accepts, (): ImageFormat => new JpegImage(images));
        images.register(Jp2Image.accepts, (): ImageFormat => new Jp2Image(images));
        images.register(HeifImage.accepts, (): ImageFormat => new HeifImage(images));
        images.register(GifImage.accepts, (): ImageFormat => new GifImage(images));
        images.register(BmpImage.accepts, (): ImageFormat => new BmpImage(images));
        images.register(TiffImage.accepts, (): ImageFormat => new TiffImage(images));
        images.register(WebpImage.accepts, (): ImageFormat => new WebpImage(images));
        images.register(SvgImage.accepts, (): ImageFormat => new SvgImage(document, images, colors, input, setup,
            (inner: Input, own: () => PageSetup): ImageFormats => this.imageFormats(document, colors, inner, own)), SvgImage.NAMESPACES);
        images.register(MathImage.accepts, (): ImageFormat => new MathImage(document, images, input, setup), [MathImage.NAMESPACE]);
        images.register(TexImage.accepts, (): ImageFormat => new TexImage(document, images, input, setup));
        images.setNamespaces(input.prefixes, input.root.getAttributeValue("xmlns"));
        return images;
    }

    private endEarlier(layout: BlockLayout, ends: Map<number, Candidate>, before: PageDriver, after: PageDriver): boolean {
        // Page numbers and texts shown before mean that their layouts repeat, so the first page where the last two differ
        // ends at the earlier of their breaks; the ends of the pages after it came from older layouts.
        for (let position: number = 1; position < Math.max(before.breaks.length, after.breaks.length); position++) {
            const first: Candidate | undefined = before.breaks[position];
            const second: Candidate | undefined = after.breaks[position];
            if (first === second || (first !== undefined && second !== undefined && layout.order(first.path, first.line, second) === 0)) {
                continue;
            }
            let at: number = position;
            let earlier: Candidate | undefined = layout.earlierOf(first, second, ends.get(at)) ?? layout.earlierOf(before.earlier[at], after.earlier[at], ends.get(at));
            while (earlier === undefined && at > 1) {
                // A page that broke past its end starts too late to reach it, so a page before it ends earlier.
                at--;
                earlier = layout.earlierOf(after.earlier[at], undefined, ends.get(at));
            }
            if (earlier === undefined) {
                return false;
            }
            ends.set(at, earlier);
            for (const later of [...ends.keys()]) {
                if (later > at) {
                    ends.delete(later);
                }
            }
            return true;
        }
        return false;
    }

    private outline(setup: PageSetup, document: PdfDocument, driver: PageDriver): void {
        // CSS Content 3 §3: a bookmark goes to its element "as if navigating to that element by fragment URL", so an element
        // with no box laid out has nowhere to go and makes no bookmark.
        for (const [target, level, open, label] of setup.builder.bookmarkEntries((key: SourceElement | ElementBox) => driver.labelStrings.get(key))) {
            const name: string | undefined = setup.references.bookmarkName(target);
            if (name !== undefined && document.hasDestination(name)) {
                document.addOutline(label, level, name, open);
            }
        }
    }

    private read(xmlPath: string, cssPath: string): Input {
        const treeBuilder: XmlTreeBuilder = new XmlTreeBuilder();
        // A document that needs the catalog fails in the parser, which names what it could not resolve.
        let catalog: string | undefined = this.catalog;
        if (catalog !== undefined && !existsSync(catalog)) {
            this.warnings.push("Catalog file not found: " + catalog);
            catalog = undefined;
        }
        const root: SourceElement = treeBuilder.buildFromFile(xmlPath, catalog);
        const documentUri: string = pathToFileURL(resolvePath(xmlPath)).href;
        const stylesheet: Stylesheet = new StylesheetReader().read(cssPath);
        const fonts: FontCatalog = new FontCatalog(stylesheet.fontFaces, this.fontFolder, undefined, this.ignoredFonts);
        const table: PropertyTable = new PropertyTable();
        const substitution: ValueSubstitution = new ValueSubstitution(table, stylesheet, treeBuilder.getPrefixes(), documentUri);
        // CSS Properties and Values 1 §3: the last valid @property rule for a name is the registration.
        const registered: Map<string, PropertyRule> = new Map<string, PropertyRule>(stylesheet.properties.map((rule: PropertyRule): [string, PropertyRule] => [rule.name, rule]));
        const matcher: FontMatcher = new FontMatcher(fonts);
        const metrics: FontMetrics = new FontMetrics(matcher);
        const profiles: ColorProfiles = new ColorProfiles(stylesheet.colorProfiles);
        const computer: StyleComputer = new StyleComputer(table, metrics, substitution, registered, profiles);
        const cascade: Cascade = new Cascade(root, treeBuilder.getPrefixes(), documentUri, stylesheet.styleRules, new UserAgentRules(table).styleRules(), computer);
        cascade.setPositionTries(stylesheet.positionTries);
        const canvases: PageCanvasBuilder = new PageCanvasBuilder(cascade, computer, stylesheet.pageRules, table);
        const text: InlineTextBuilder = new InlineTextBuilder(metrics, matcher, new FontFeatures(stylesheet.fontFeatureValues));
        let plain: DocumentFonts | undefined;
        const fontsFor: (rules: ReadonlyArray<FontFaceRule>, features: ReadonlyArray<FontFeatureValuesRule>) => DocumentFonts =
            (rules: ReadonlyArray<FontFaceRule>, features: ReadonlyArray<FontFeatureValuesRule>): DocumentFonts => {
                // Files without @font-face and @font-feature-values rules have the same fonts, so they share one set.
                if (rules.length === 0 && features.length === 0) {
                    plain = plain ?? this.fontsOf(fonts.ofDocument(rules), features);
                    return plain;
                }
                return this.fontsOf(fonts.ofDocument(rules), features);
            };
        return {
            root, documentUri, cssPath, prefixes: treeBuilder.getPrefixes(), table, substitution, registered, styleRules: stylesheet.styleRules, computer, cascade, canvases,
            // CSS Paged Media 3 §3: "The edges of the page area on the first page establish the rectangle that is the initial
            // containing block of the document", and CSS Values 4 §6.1.2 sizes the viewport units with that rectangle.
            assumed: canvases.defaultPageArea(computer.initial()),
            counterStyles: new CounterStyles(stylesheet.counterStyles),
            text,
            metrics,
            fonts: [metrics, text],
            fontFaces: stylesheet.fontFaces,
            fontFeatureValues: stylesheet.fontFeatureValues,
            fontsFor,
            profiles,
            marginBoxes: stylesheet.pageRules.some((rule: PageRule) => rule.marginRules.length > 0),
            countsPages: this.marginContent(stylesheet, (value: FunctionValue): boolean => (value.name === "counter" || value.name === "counters") && this.firstName(value) === PAGES,
                COUNTS_PAGES),
            marginTargets: this.marginContent(stylesheet, (value: FunctionValue): boolean => value.name.startsWith(TARGET), TARGET_FUNCTIONS),
            targetCounters: this.usesFunction(stylesheet, TARGET_COUNTERS, (found: FunctionValue): boolean => found.name === "target-counter" || found.name === "target-counters"),
            linkCounters: this.usesFunction(stylesheet, LINK_COUNTERS, (found: FunctionValue): boolean => found.name === PropertyTable.LINK_COUNTER && this.firstName(found) !== PAGE),
            pageFootnotes: this.pageFootnotes(stylesheet),
            tocRules: stylesheet.tocRules,
            fontPalettes: stylesheet.fontPalettes,
            reports: [stylesheet.diagnostics, fonts.diagnostics, profiles.diagnostics]
        };
    }

    private pageFootnotes(stylesheet: Stylesheet): boolean {
        // GCPM 3 §2.5.2: a page context that changes the footnote counter numbers the footnotes by the pages of their calls.
        return stylesheet.pageRules.some((rule: PageRule) => rule.declarations.some((declaration: Declaration) => COUNTER_PROPERTIES.has(declaration.property)
            && this.names(declaration.value, FOOTNOTE)));
    }

    private names(value: DeclaredValue, name: string): boolean {
        if (value.kind === "pending") {
            return FOOTNOTE_NAME.test(value.text);
        }
        if (value.kind === "toggle") {
            return value.values.some((item: DeclaredValue) => this.names(item, name));
        }
        if (value.kind !== "value") {
            return false;
        }
        const items: ReadonlyArray<CssValue> = value.value.kind === "list" ? value.value.items : [value.value];
        return items.some((item: CssValue) => item.kind === "ident" && item.name === name);
    }

    private fontsOf(catalog: FontCatalog, features: ReadonlyArray<FontFeatureValuesRule>): DocumentFonts {
        const matcher: FontMatcher = new FontMatcher(catalog);
        const metrics: FontMetrics = new FontMetrics(matcher);
        return [metrics, new InlineTextBuilder(metrics, matcher, new FontFeatures(features))];
    }

    private usesFunction(stylesheet: Stylesheet, pattern: RegExp, test: (value: FunctionValue) => boolean): boolean {
        // A custom property can carry the function into content, so the text of every declaration is looked at.
        const declared: (declarations: ReadonlyArray<Declaration>) => boolean = (declarations: ReadonlyArray<Declaration>): boolean =>
            declarations.some((declaration: Declaration) => this.declares(declaration.value, pattern, test));
        return stylesheet.styleRules.some((rule: StyleRule) => declared(rule.declarations))
            || stylesheet.pageRules.some((rule: PageRule) => declared(rule.declarations) || declared(rule.footnote)
                || rule.marginRules.some((margin: MarginRule) => declared(margin.declarations)));
    }

    private declares(value: DeclaredValue, pattern: RegExp, test: (value: FunctionValue) => boolean): boolean {
        if (value.kind === "pending" || value.kind === "custom") {
            return pattern.test(value.text);
        }
        if (value.kind === "toggle") {
            return value.values.some((item: DeclaredValue) => this.declares(item, pattern, test));
        }
        return value.kind === "value" && this.hasFunction(value.value, test);
    }

    private pageSetup(input: Input, references: CrossReferences, images: ImageFormats, colors: ColorOutput, document: PdfDocument,
        provisional: (setup: PageSetup) => void): PageSetup {
        const assumed: Size = input.assumed;
        const text: InlineTextBuilder = input.text;
        const whiteSpace: WhiteSpaceProcessor = new WhiteSpaceProcessor();
        let quoteSystems: QuoteSystems = new QuoteSystems();
        let boxBuilder: BoxBuilder = new BoxBuilder(input.cascade, input.computer, images, assumed, input.counterStyles, quoteSystems,
            input.marginBoxes || input.linkCounters, input.targetCounters, references, input.tocRules, input.pageFootnotes);
        let building: Size = assumed;
        provisional({
            get root(): ComputedStyle {
                return boxBuilder.rootStyle as ComputedStyle;
            },
            get viewport(): Size {
                return building;
            },
            references,
            palettes: []
        } as unknown as PageSetup);
        let letters: FirstLetterBoxes | undefined;
        const layout: BlockLayout = new BlockLayout(input.metrics, text, images, (box: ElementBox, inlineSize: number, blockSize?: number): boolean =>
            this.contents.containerContents(boxBuilder, whiteSpace, letters as FirstLetterBoxes, text, box, inlineSize, blockSize));
        layout.fragments = (box: ElementBox, number: number): ElementBox | null => boxBuilder.fragmentOf(box, number, (variant: ElementBox): void => {
            // The side of the first page asks for the break values of fragment boxes before the whole tree is prepared.
            letters = letters ?? new FirstLetterBoxes(boxBuilder, whiteSpace);
            this.contents.prepare(whiteSpace, letters, text, variant);
        });
        layout.anchorContents = (box: ElementBox, applied?: AppliedFallback): boolean => {
            letters = letters ?? new FirstLetterBoxes(boxBuilder, whiteSpace);
            return this.contents.anchoredContents(boxBuilder, whiteSpace, letters, text, box, applied);
        };
        // CSS Shapes 1 §6.1: shape-outside takes the alpha of any <image>, which the painter of images computes for gradients and cross-fades too.
        const shapes: ImagePainter = new ImagePainter(images, new BoxSizes((): number | undefined => undefined), document, colors);
        layout.shapeImages = (value: CssValue, style: ComputedStyle, width: number, height: number): ImageAlpha | undefined => shapes.alpha(value, style, width, height);
        layout.contentImages = shapes;
        const elements: ElementImages = new ElementImages(input.root, input.prefixes, images);
        shapes.elements = elements;
        // element() is judged after the boxes are built, when the element it names has its own.
        const usable: (value: CssValue, style: ComputedStyle) => boolean = (value: CssValue, style: ComputedStyle): boolean =>
            (value.kind === "function" && value.name === "element") || shapes.natural(value, style) !== undefined;
        boxBuilder.usableImage = usable;
        let boxes: ElementBox = boxBuilder.build(input.root);
        // The first page depends on the root's style, so styles are computed with the page area media queries assume (CSS Paged
        // Media 3 §7.1), and again only if they used a viewport unit and the first page has another area.
        const usedViewport: boolean = input.computer.viewportUsed || images.viewportUsed();
        const assumedRoot: ComputedStyle = boxBuilder.rootStyle ?? boxes.style;
        const assumedSide: "left" | "right" = layout.firstSide(boxes, input.canvases.firstPageSide(assumedRoot), assumed);
        const firstArea: Rectangle = input.canvases.build(this.pageContext(boxes.startPage, assumedSide), assumedRoot, assumed).pageArea;
        const viewport: Size = { width: firstArea.width, height: firstArea.height };
        building = viewport;
        if (usedViewport && (viewport.width !== assumed.width || viewport.height !== assumed.height)) {
            quoteSystems = new QuoteSystems();
            boxBuilder = new BoxBuilder(input.cascade, input.computer, images, viewport, input.counterStyles, quoteSystems, input.marginBoxes || input.linkCounters,
                input.targetCounters, references, input.tocRules, input.pageFootnotes);
            boxBuilder.usableImage = usable;
            boxes = boxBuilder.build(input.root);
        }
        elements.boxes = boxes;
        const judge: PagePainter = new PagePainter({ metrics: input.metrics, viewport, colors, images, palettes: [], elements } as unknown as PageSetup, document);
        for (const [marker, id, fallback] of boxBuilder.elementMarkers) {
            if (!elements.isSource(id, marker.style, (box: ElementBox): boolean => judge.makesImage(box))) {
                marker.children.splice(0, marker.children.length, ...fallback);
            }
        }
        letters = new FirstLetterBoxes(boxBuilder, whiteSpace);
        this.contents.prepare(whiteSpace, letters, text, boxes);
        // CSS Tables 3 §2.2.1: when the root element is a table, the box at the top is its anonymous table wrapper box.
        const rootStyle: ComputedStyle = boxBuilder.rootStyle ?? boxes.style;
        const recto: "left" | "right" = input.canvases.firstPageSide(rootStyle);
        return {
            root: rootStyle,
            builder: boxBuilder,
            boxes,
            canvases: input.canvases,
            viewport,
            recto,
            firstSide: layout.firstSide(boxes, recto, viewport),
            layout,
            profiles: input.profiles,
            colors,
            images,
            metrics: input.metrics,
            text,
            counterStyles: input.counterStyles,
            marginsLater: input.countsPages || input.marginTargets,
            references,
            whiteSpace,
            letters,
            palettes: input.fontPalettes.map((rule: DescriptorRule) => ColorGlyphPainter.fromRule(rule, input.computer, rootStyle, viewport)),
            reports: [],
            floats: new PageFloatPlan(),
            elements
        };
    }

    private marginContent(stylesheet: Stylesheet, test: (value: FunctionValue) => boolean, pattern: RegExp): boolean {
        // CSS Paged Media 3 §6.1: the pages counter "is always the total number of pages in the document", and a
        // cross-reference shows what the layout of its target gives, so both wait for the end of the layout.
        return stylesheet.pageRules.some((rule: PageRule) => rule.marginRules.some((margin: MarginRule) => margin.declarations.some((declaration: Declaration) =>
            declaration.property === "content" && this.marginValue(declaration.value, stylesheet, test, pattern))));
    }

    private marginValue(value: DeclaredValue, stylesheet: Stylesheet, test: (value: FunctionValue) => boolean, pattern: RegExp): boolean {
        if (value.kind === "value") {
            return this.hasFunction(value.value, test);
        }
        if (value.kind === "toggle") {
            return value.values.some((item: DeclaredValue) => this.marginValue(item, stylesheet, test, pattern));
        }
        // A var() can bring the function from any custom property that the margin box inherits.
        return value.kind === "pending" && (pattern.test(value.text) || (VARIABLE.test(value.text) && this.customHolds(stylesheet, pattern)));
    }

    private customHolds(stylesheet: Stylesheet, pattern: RegExp): boolean {
        const holds: (declarations: ReadonlyArray<Declaration>) => boolean = (declarations: ReadonlyArray<Declaration>): boolean =>
            declarations.some((declaration: Declaration) => declaration.value.kind === "custom" && pattern.test(declaration.value.text));
        return stylesheet.styleRules.some((rule: StyleRule) => holds(rule.declarations))
            || stylesheet.pageRules.some((rule: PageRule) => holds(rule.declarations) || rule.marginRules.some((margin: MarginRule) => holds(margin.declarations)));
    }

    private hasFunction(value: CssValue, test: (value: FunctionValue) => boolean): boolean {
        if (value.kind === "function") {
            return test(value) || value.args.some((argument: CssValue) => this.hasFunction(argument, test));
        }
        return value.kind === "list" && value.items.some((item: CssValue) => this.hasFunction(item, test));
    }

    private firstName(value: FunctionValue): string | undefined {
        const first: CssValue | undefined = value.args[0];
        return first !== undefined && first.kind === "ident" ? first.name : undefined;
    }

    private pageContext(name: string, side: "left" | "right"): PageContext {
        // CSS Paged Media 3 §8.1: the first page's type is the start page value of the root, and the empty name names no page.
        return name.length === 0 ? { first: true, side, blank: false, position: 1, groups: [] } : { name, first: true, side, blank: false, position: 1, groups: [] };
    }

}
