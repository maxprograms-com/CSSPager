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
import type { PropertyRule, Stylesheet } from "../css/Stylesheet.js";
import type { CssValue } from "../css/values/CssValue.js";
import type { Box, Homography, Matrix } from "../geometry/PathGeometry.js";
import type { ImageAlpha, ImageFormats } from "../images/ImageFormats.js";
import { BlockLayout } from "../layout/BlockLayout.js";
import type { Transform } from "../layout/BoxSizes.js";
import { BoxSizes } from "../layout/BoxSizes.js";
import type { BoxFragment } from "../layout/Fragment.js";
import type { ColorOutput } from "../paint/ColorOutput.js";
import { ElementImages } from "../paint/ElementImages.js";
import type { ElementSources, ImageMarks } from "../paint/ImagePainter.js";
import { ImagePainter } from "../paint/ImagePainter.js";
import type { BoxContent } from "../paint/PagePainter.js";
import { PagePainter } from "../paint/PagePainter.js";
import { SourceElement } from "../parse/SourceElement.js";
import { XmlTreeBuilder } from "../parse/XmlTreeBuilder.js";
import type { DocumentFonts, Input, PageSetup } from "../PdfGenerator.js";
import { BoxBuilder } from "../pdf/BoxBuilder.js";
import { BoxContents } from "../pdf/BoxContents.js";
import type { ElementBox } from "../pdf/BoxTree.js";
import { Cascade } from "../pdf/Cascade.js";
import type { ColorProfiles } from "../pdf/ColorProfiles.js";
import type { AppliedFallback, ComputedStyle } from "../pdf/ComputedStyle.js";
import { CounterStyles } from "../pdf/CounterStyles.js";
import { CrossReferences } from "../pdf/CrossReferences.js";
import { FirstLetterBoxes } from "../pdf/FirstLetterBoxes.js";
import { QuoteSystems } from "../pdf/QuoteSystems.js";
import { StyleComputer } from "../pdf/StyleComputer.js";
import { UserAgentRules } from "../pdf/UserAgentRules.js";
import { ValueSubstitution } from "../pdf/ValueSubstitution.js";
import { WhiteSpaceProcessor } from "../pdf/WhiteSpaceProcessor.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { PdfPage } from "../writer/PdfPage.js";
import type { SvgStyles } from "./SvgStyles.js";

const PHYSICAL: number = 0;
const NO_CONTENT: BoxContent = {
    paint: (): void => { },
    ink: (): Box | undefined => undefined,
    shapes: (): void => { }
};

export interface ForeignLayout {
    fragment: BoxFragment;
    setup: PageSetup;
}

export interface ForeignSource {
    element: XMLElement;
    style: ComputedStyle;
    key: string;
}

interface DocumentContext {
    setup: PageSetup;
    shapes: ImagePainter;
    file?: readonly [SourceElement, ReadonlyMap<string, string>];
    roots: Map<string, ElementBox>;
}

export class SvgForeignContent {

    private readonly document: PdfDocument;
    private readonly images: ImageFormats;
    private readonly input: Input;
    private readonly setup: () => PageSetup;
    private readonly formats: (input: Input, setup: () => PageSetup) => ImageFormats;
    private readonly sizes: BoxSizes = new BoxSizes((): number | undefined => undefined);
    private readonly contents: BoxContents = new BoxContents();
    private readonly contexts: WeakMap<SvgStyles, DocumentContext> = new WeakMap<SvgStyles, DocumentContext>();
    private readonly trees: WeakMap<SvgStyles, SourceElement | null> = new WeakMap<SvgStyles, SourceElement | null>();
    private readonly prefixes: WeakMap<SourceElement, ReadonlyMap<string, string>> = new WeakMap<SourceElement, ReadonlyMap<string, string>>();

    constructor(document: PdfDocument, images: ImageFormats, input: Input, setup: () => PageSetup, formats: (input: Input, setup: () => PageSetup) => ImageFormats) {
        this.document = document;
        this.images = images;
        this.input = input;
        this.setup = setup;
        this.formats = formats;
    }

    documentLayout(styles: SvgStyles, fragment: BoxFragment): ForeignLayout {
        return { fragment, setup: { ...this.setup(), palettes: styles.palettes() } };
    }

    prepared(styles: SvgStyles): boolean {
        return this.contexts.has(styles);
    }

    prepare(styles: SvgStyles, sources: ReadonlyArray<ForeignSource>): void {
        // The boxes of a file are built together and in document order, which its counters, quotes and named flows follow.
        const found: Array<readonly [SourceElement, ForeignSource]> = [];
        for (const source of sources) {
            const element: SourceElement | undefined = this.sourceElement(styles, source.element);
            if (element !== undefined) {
                found.push([element, source]);
            }
        }
        if (found.length > 0) {
            this.build(this.context(styles, found[0][0]), styles, found);
        }
    }

    layout(styles: SvgStyles, element: XMLElement, key: string, style: ComputedStyle, width: number, height: number,
        viewport: readonly [number, number]): ForeignLayout | undefined {
        const source: SourceElement | undefined = this.sourceElement(styles, element);
        if (source === undefined) {
            return undefined;
        }
        const context: DocumentContext = this.context(styles, source);
        // A pattern or a marker is painted many times, and its counters must advance only once.
        if (!context.roots.has(key)) {
            this.build(context, styles, [[source, { element, style, key }]]);
        }
        const root: ElementBox | undefined = context.roots.get(key);
        if (root === undefined) {
            return undefined;
        }
        const setup: PageSetup = { ...context.setup, palettes: styles.palettes() };
        if (context.file !== undefined) {
            // element() in the content of a file names elements of the file, whose boxes are those of this layout.
            setup.elements = new ElementImages(context.file[0], context.file[1], setup.images);
            setup.elements.boxes = setup.boxes;
        }
        const outer: ElementSources = context.shapes.elements as ElementSources;
        context.shapes.elements = setup.elements;
        try {
            let fragment: BoxFragment;
            do {
                if (context.file !== undefined) {
                    setup.elements.start();
                    setup.layout.tables.forget();
                }
                fragment = setup.layout.rectangleContent(root, width, height);
            } while (context.file !== undefined && setup.elements.laidInRectangle(new PagePainter(setup, this.document), fragment, viewport));
            this.keep(setup.images);
            return { fragment, setup };
        } finally {
            context.shapes.elements = outer;
        }
    }

    paint(laid: ForeignLayout, pdf: PdfPage, base: Matrix, projection: Homography | undefined): ImageMarks {
        const fragment: BoxFragment = laid.fragment;
        const painter: PagePainter = new PagePainter(laid.setup, this.document);
        const frame: number = this.sizes.frame(fragment.box.style);
        const vertical: boolean = (frame & BoxSizes.VERTICAL) !== 0;
        const width: number = vertical ? fragment.blockSize : fragment.inlineSize;
        const height: number = vertical ? fragment.inlineSize : fragment.blockSize;
        const placed: BoxFragment = { ...fragment, inline: 0, block: 0 };
        const transform: Transform = this.sizes.between(frame, PHYSICAL, width, height);
        const ink: Box = painter.extent(placed, transform, NO_CONTENT) ?? [0, 0, width, height];
        const left: number = Math.min(0, ink[0]);
        const top: number = Math.min(0, ink[1]);
        const area: Box = [left, top, Math.max(width, ink[0] + ink[2]) - left, Math.max(height, ink[1] + ink[3]) - top];
        const marks: ImageMarks = projection === undefined ? painter.formula(placed, transform, pdf, NO_CONTENT, area, undefined, base)
            : painter.projectedFormula(placed, transform, pdf, NO_CONTENT, area, projection);
        this.keep(laid.setup.images);
        return marks;
    }

    private keep(images: ImageFormats): void {
        for (const message of images.diagnostics) {
            if (!this.images.diagnostics.includes(message)) {
                this.images.diagnostics.push(message);
            }
        }
    }

    private build(context: DocumentContext, styles: SvgStyles, sources: ReadonlyArray<readonly [SourceElement, ForeignSource]>): void {
        const setup: PageSetup = context.setup;
        const builder: BoxBuilder = setup.builder;
        const [roots, whole]: readonly [ReadonlyArray<ElementBox | undefined>, ElementBox] = builder.foreignRoots(
            sources.map(([element, source]: readonly [SourceElement, ForeignSource]): readonly [SourceElement, ComputedStyle] =>
                [element, styles.withCustoms(source.style)]), setup.root);
        setup.boxes = whole;
        if (context.file !== undefined) {
            setup.elements.boxes = whole;
        }
        const judge: PagePainter = new PagePainter(setup, this.document);
        for (const [marker, id, fallback] of builder.elementMarkers) {
            if (!setup.elements.isSource(id, marker.style, (box: ElementBox): boolean => judge.makesImage(box))) {
                marker.children.splice(0, marker.children.length, ...fallback);
            }
        }
        builder.elementMarkers.length = 0;
        this.contents.prepare(setup.whiteSpace, setup.letters, setup.text, whole);
        // The cross-references of the document are settled with its own boxes, which these must not replace.
        if (context.file === undefined) {
            this.contents.refill(setup);
        } else {
            this.contents.settle(setup);
        }
        roots.forEach((root: ElementBox | undefined, index: number): void => {
            if (root !== undefined) {
                context.roots.set(sources[index][1].key, root);
            }
        });
    }

    private context(styles: SvgStyles, element: SourceElement): DocumentContext {
        let context: DocumentContext | undefined = this.contexts.get(styles);
        if (context === undefined) {
            context = styles.isEmbedded() ? this.embeddedContext(styles) : this.fileContext(styles, element);
            this.contexts.set(styles, context);
        }
        return context;
    }

    private embeddedContext(styles: SvgStyles): DocumentContext {
        const input: Input = this.input;
        const outer: PageSetup = this.setup();
        const [metrics, text]: DocumentFonts = styles.fonts();
        const builder: BoxBuilder = new BoxBuilder(input.cascade, input.computer, this.images, outer.viewport, input.counterStyles, new QuoteSystems(),
            input.marginBoxes || input.linkCounters, input.targetCounters, outer.references, input.tocRules, false);
        return this.assemble({ ...outer, builder, images: this.images, metrics, text });
    }

    private fileContext(styles: SvgStyles, element: SourceElement): DocumentContext {
        // A file is a document of its own, so nothing that styles or numbers the content of this one reaches it.
        let root: SourceElement = element;
        for (let parent: SourceElement | undefined = root.getParent(); parent !== undefined; parent = parent.getParent()) {
            root = parent;
        }
        const input: Input = this.input;
        const sheet: Stylesheet = styles.authorStyles();
        const prefixes: ReadonlyMap<string, string> = this.prefixes.get(root) as ReadonlyMap<string, string>;
        const [metrics, text]: DocumentFonts = styles.fonts();
        const profiles: ColorProfiles | undefined = styles.profiles();
        const substitution: ValueSubstitution = new ValueSubstitution(input.table, sheet, prefixes, styles.url);
        const registered: ReadonlyMap<string, PropertyRule> = new Map<string, PropertyRule>(sheet.properties.map((rule: PropertyRule): [string, PropertyRule] => [rule.name, rule]));
        const computer: StyleComputer = new StyleComputer(input.table, metrics, substitution, registered, profiles ?? input.profiles);
        const cascade: Cascade = new Cascade(root, prefixes, styles.url, sheet.styleRules, new UserAgentRules(input.table).styleRules(), computer);
        cascade.setPositionTries(sheet.positionTries);
        const own: Input = {
            ...input, root, documentUri: styles.url, prefixes, substitution, registered, styleRules: sheet.styleRules, computer, cascade, hostSheet: sheet,
            counterStyles: new CounterStyles(sheet.counterStyles), text, metrics, fonts: [metrics, text], fontFaces: sheet.fontFaces,
            fontFeatureValues: sheet.fontFeatureValues, profiles: profiles ?? input.profiles, fontPalettes: sheet.fontPalettes, tocRules: sheet.tocRules
        };
        let context: DocumentContext | undefined;
        const current: () => PageSetup = (): PageSetup => (context as DocumentContext).setup;
        const images: ImageFormats = this.formats(own, current);
        const outer: PageSetup = this.setup();
        const colors: ColorOutput = profiles === undefined ? outer.colors : outer.colors.extend(profiles);
        const top: ComputedStyle = computer.compute(StyleComputer.input(cascade.element(root, () => false), outer.viewport, StyleComputer.NO_CONTAINERS,
            undefined, undefined, root));
        const references: CrossReferences = new CrossReferences(styles.url, false, cascade);
        const builder: BoxBuilder = new BoxBuilder(cascade, computer, images, outer.viewport, own.counterStyles, new QuoteSystems(), true, true,
            references, sheet.tocRules, false);
        context = this.assemble({
            ...outer, root: top, builder, images, colors, metrics, text, counterStyles: own.counterStyles, references,
            elements: new ElementImages(root, prefixes, images)
        });
        context.file = [root, prefixes];
        return context;
    }

    private assemble(base: PageSetup): DocumentContext {
        const builder: BoxBuilder = base.builder;
        const images: ImageFormats = base.images;
        const whiteSpace: WhiteSpaceProcessor = new WhiteSpaceProcessor();
        const letters: FirstLetterBoxes = new FirstLetterBoxes(builder, whiteSpace);
        const layout: BlockLayout = new BlockLayout(base.metrics, base.text, images, (box: ElementBox, inlineSize: number, blockSize?: number): boolean =>
            this.contents.containerContents(builder, whiteSpace, letters, base.text, box, inlineSize, blockSize));
        layout.fragments = (box: ElementBox, number: number): ElementBox | null => builder.fragmentOf(box, number, (variant: ElementBox): void => {
            this.contents.prepare(whiteSpace, letters, base.text, variant);
        });
        layout.anchorContents = (box: ElementBox, applied?: AppliedFallback): boolean =>
            this.contents.anchoredContents(builder, whiteSpace, letters, base.text, box, applied);
        const shapes: ImagePainter = new ImagePainter(images, new BoxSizes((): number | undefined => undefined), this.document, base.colors);
        shapes.elements = base.elements;
        layout.shapeImages = (value: CssValue, style: ComputedStyle, width: number, height: number): ImageAlpha | undefined => shapes.alpha(value, style, width, height);
        layout.contentImages = shapes;
        builder.usableImage = (value: CssValue, style: ComputedStyle): boolean =>
            (value.kind === "function" && value.name === "element") || shapes.natural(value, style) !== undefined;
        // There is no page here, so a footnote element stays where it stands.
        builder.unpaged = true;
        return { setup: { ...base, layout, whiteSpace, letters }, shapes, roots: new Map<string, ElementBox>() };
    }

    private sourceElement(styles: SvgStyles, element: XMLElement): SourceElement | undefined {
        return element instanceof SourceElement ? element : this.fileElement(styles, element);
    }

    private fileElement(styles: SvgStyles, element: XMLElement): SourceElement | undefined {
        // Boxes are built from elements that know their parents, so the file is read again, and the element found by its place in it.
        let tree: SourceElement | null | undefined = this.trees.get(styles);
        if (tree === undefined) {
            const data: Buffer | undefined = this.images.bytes(styles.url);
            const builder: XmlTreeBuilder = new XmlTreeBuilder();
            tree = data === undefined ? null : builder.buildFromImage((position: number, length: number) => data.subarray(position, position + length), styles.url);
            if (tree !== null) {
                this.prefixes.set(tree, builder.getPrefixes());
            }
            this.trees.set(styles, tree);
        }
        if (tree === null) {
            return undefined;
        }
        const path: Array<number> = [];
        for (let current: XMLElement = element; current !== styles.root;) {
            const parent: XMLElement | undefined = styles.parentOf(current);
            if (parent === undefined) {
                return undefined;
            }
            path.unshift(parent.getChildren().indexOf(current));
            current = parent;
        }
        let found: XMLElement | undefined = tree;
        for (const index of path) {
            found = found?.getChildren()[index];
        }
        return found instanceof SourceElement ? found : undefined;
    }
}
