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

import { PropertyTable } from "../css/PropertyTable.js";
import type { FontFaceRule, FontFaceSource } from "../css/Stylesheet.js";
import type { CssValue } from "../css/values/CssValue.js";
import { CaseFolder } from "../fonts/CaseFolder.js";
import { CharacterMapLookup } from "../fonts/CharacterMapLookup.js";
import type { CatalogFace, FontInstance } from "../fonts/Typeface.js";
import type { ImageFormats, ImageReader, ImageRequest, ImageSize } from "../images/ImageFormats.js";
import { MathImage } from "../mathml/MathImage.js";
import type { ParsedFormula } from "../mathml/MathImage.js";
import { MathMarkup } from "../mathml/MathMarkup.js";
import { MathTable } from "../mathml/MathTable.js";
import { SourceDOMBuilder } from "../parse/SourceDOMBuilder.js";
import { SourceElement } from "../parse/SourceElement.js";
import type { DocumentFonts, Input, PageSetup } from "../PdfGenerator.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { ImageResource, PdfPage } from "../writer/PdfPage.js";
import { XMLAttribute } from "typesxml";
import type { XMLElement } from "typesxml";
import { TexConverter } from "./TexConverter.js";
import type { TexConversion } from "./TexConverter.js";
import { TexGraphicGeometry } from "./TexGraphicGeometry.js";
import type { TexGraphicBox as TexBoxSize, TexGraphicResize, TexGraphicTransformation } from "./TexGraphicGeometry.js";
import type { TexFontResolver } from "./TexMathFonts.js";
import type { TexMathMLResult } from "./TexMathML.js";
import type { TexGraphicBox } from "./TexNodes.js";

type Matrix = readonly [number, number, number, number, number, number];

interface TexFont {
    rules: ReadonlyMap<string, FontFaceRule>;
    chain: ReadonlyArray<string>;
    faces: ReadonlyArray<FontFaceRule>;
    shared: boolean;
    instances: Map<string, FontInstance | undefined>;
    fonts?: DocumentFonts;
}

interface GraphicFormula {
    parsed: ParsedFormula;
    graphic?: TexGraphicBox;
    owner: string;
    transformation?: TexGraphicTransformation;
}

const READ_CHUNK: number = 1048576;
const SNIFF_LENGTH: number = 4096;
const GRAPHIC_PREFIX: string = "data:,%5Crelax%25csspager-tex-";
const RULER: string = GRAPHIC_PREFIX + "ruler";
const RULER_REM: number = 10;
const EXTENSION: RegExp = /\.(?:tex|latex|ltx)$/i;
const CONTROL_WORD: RegExp = /\\[A-Za-z@]/;
const MATH_SHIFT: RegExp = /\$[^$]+\$/;
const BINARY: RegExp = /[\u0000-\u0008\u000B\u000E-\u001F]/;
const NO_BYTES: Buffer = Buffer.alloc(0);
const NO_READ: ImageReader = (): Buffer => NO_BYTES;
const LAST_FONT: string = "Times";

export class TexImage extends MathImage {

    private readonly geometry: TexGraphicGeometry = new TexGraphicGeometry();
    private readonly folder: CaseFolder = new CaseFolder();
    private readonly lookup: CharacterMapLookup = new CharacterMapLookup();
    private readonly formulas: Map<string, GraphicFormula> = new Map<string, GraphicFormula>();
    private nextFormula: number = 0;
    private rem?: number;

    constructor(document: PdfDocument, images: ImageFormats, input: Input, setup: () => PageSetup) {
        super(document, images, input, setup);
    }

    static accepts(read: ImageReader, href: string): boolean {
        // A TeX file has no signature: it is text that is not markup and holds a control word or a formula between dollars;
        // a name ending in .tex, .latex or .ltx is enough for any other text.
        const head: Buffer = read(0, SNIFF_LENGTH);
        if (head.length === 0) {
            return false;
        }
        let text: string;
        try {
            text = new TextDecoder("utf-8", { fatal: true }).decode(head, { stream: true });
        } catch {
            return false;
        }
        text = text.replace(/^\u{FEFF}/u, "");
        if (BINARY.test(text) || text.trimStart().startsWith("<")) {
            return false;
        }
        return CONTROL_WORD.test(text) || MATH_SHIFT.test(text) || EXTENSION.test(TexImage.path(href));
    }

    private static path(href: string): string {
        if (href.toLowerCase().startsWith("data:")) {
            return "";
        }
        try {
            return decodeURIComponent(URL.canParse(href) ? new URL(href).pathname : href.split(/[?#]/, 1)[0]);
        } catch {
            return "";
        }
    }

    protected override parsed(read: ImageReader, href: string): ParsedFormula {
        // TEX.md 5.3: the file is read whole as UTF-8, converted to a MathML tree, and its TeX errors are reported; a fatal error
        // is thrown, so that the formula is reported as not parsed and is not drawn.
        const known: GraphicFormula | undefined = this.formulas.get(href);
        if (known !== undefined) {
            return known.parsed;
        }
        const chunks: Array<Buffer> = [];
        for (let position: number = 0; ;) {
            const chunk: Buffer = read(position, READ_CHUNK);
            chunks.push(chunk);
            position += chunk.length;
            if (chunk.length < READ_CHUNK) {
                break;
            }
        }
        const source: string = Buffer.concat(chunks).toString("utf8").replace(/^\u{FEFF}/u, "");
        // The fonts are known once the file is read, before its turned boxes are made, and they take the fonts of the file.
        const fonts: Array<TexFont> = [];
        const converter: TexConverter = new TexConverter((_index: number, graphic: TexGraphicBox, content: TexMathMLResult): string =>
            this.registerGraphic(href, graphic, content, fonts[0]), (image: string): string => this.resolve(image, href),
            (declared: ReadonlyArray<string>): TexFontResolver => {
                const font: TexFont = this.font(declared);
                fonts.push(font);
                return this.resolver(font);
            });
        const conversion: TexConversion = converter.convert(source);
        for (const problem of conversion.problems) {
            this.images.report(href, "has the TeX error: " + problem);
        }
        const parsed: ParsedFormula = this.withFont({ root: conversion.root, prefixes: conversion.prefixes, instructions: [] }, fonts[0]);
        // A formula is laid out again for each width it is given; the file is converted once.
        this.formulas.set(href, { parsed, owner: href });
        return parsed;
    }

    private resolve(image: string, href: string): string {
        // graphicx.dtx: the file name of \includegraphics is found as the TeX file's own inputs are, from where the file is.
        try {
            return new URL(image, href).href;
        } catch {
            return image;
        }
    }

    private registerGraphic(owner: string, graphic: TexGraphicBox, content: TexMathMLResult, font: TexFont | undefined): string {
        // TEX.md 7.11: a turned or scaled box is a formula image of its own, which the formula places with an mglyph; its href
        // holds TeX text, so that the image is found to be TeX.
        const href: string = GRAPHIC_PREFIX + String(this.nextFormula++);
        this.formulas.set(href, { parsed: this.withFont({ root: content.root, prefixes: content.prefixes, instructions: [] }, font), graphic, owner });
        return href;
    }

    private withFont(parsed: ParsedFormula, font: TexFont | undefined): ParsedFormula {
        if (font !== undefined && font.faces.length > 0) {
            parsed.fontFaces = font.faces;
            parsed.sharedFonts = font.shared;
        }
        return parsed;
    }

    private font(declared: ReadonlyArray<string>): TexFont {
        // CSSPager's rule for the fonts of a TeX file: each font the file sets that an @font-face rule of the document gives, and the font
        // of -csspager-default-tex-font for the others, which every TeX file shares; Times takes what neither of them has.
        const rules: Map<string, FontFaceRule> = new Map<string, FontFaceRule>();
        for (const name of declared) {
            const rule: FontFaceRule | undefined = this.input.fontFaces.find((face: FontFaceRule) => this.gives(face, name));
            if (rule !== undefined) {
                rules.set(name, rule);
            }
        }
        const fallback: string | undefined = this.defaultFont();
        const chain: ReadonlyArray<string> = fallback === undefined ? [LAST_FONT] : [fallback, LAST_FONT];
        const families: Array<string> = [...rules.values()].map((rule: FontFaceRule) => rule.family);
        return { rules, chain, faces: this.faces([...families, ...chain]), shared: rules.size === 0, instances: new Map<string, FontInstance | undefined>() };
    }

    private resolver(font: TexFont): TexFontResolver {
        return {
            family: (name: string | undefined): string | undefined => {
                const rule: FontFaceRule | undefined = name === undefined ? undefined : font.rules.get(name);
                return (rule === undefined ? font.chain : [rule.family, LAST_FONT]).map((family: string) => this.quoted(family)).join(", ");
            },
            has: (name: string, code: number): boolean => {
                const instance: FontInstance | undefined = this.instance(font, name);
                return instance === undefined || this.lookup.covers(instance.typeface.characters, code);
            },
            scaleDowns: (name: string): readonly [number, number] | undefined => {
                const instance: FontInstance | undefined = this.instance(font, name);
                return instance === undefined ? undefined : new MathTable(instance.typeface.tables["MATH"]).scaleDowns();
            },
            standard: (name: string | undefined): boolean => font.chain.length === 1 && (name === undefined || this.instance(font, name) === undefined)
        };
    }

    private instance(font: TexFont, name: string): FontInstance | undefined {
        // The glyphs of a font the file sets are those of the font its @font-face rule loads; a font that no rule gives, or that
        // cannot be loaded, is drawn with other fonts, so it has none to check.
        if (font.instances.has(name)) {
            return font.instances.get(name);
        }
        const rule: FontFaceRule | undefined = font.rules.get(name);
        let instance: FontInstance | undefined;
        if (rule !== undefined) {
            const fonts: DocumentFonts = font.fonts ?? this.input.fontsFor(font.faces, []);
            font.fonts = fonts;
            const found: FontInstance = fonts[0].matcher.firstAvailable({ families: [{ name: rule.family, generic: false }], weight: 400, width: 100, style: "normal",
                angle: 0, size: 10, opticalSizing: false, boldSynthesis: false, styleSynthesis: "none" });
            const face: CatalogFace | undefined = fonts[0].matcher.faceOf(found);
            if (face !== undefined && face.origin === "font-face" && this.folder.fold(face.family) === this.folder.fold(rule.family)) {
                instance = found;
            }
        }
        font.instances.set(name, instance);
        return instance;
    }

    private gives(rule: FontFaceRule, name: string): boolean {
        // um-doc-main.tex: \setmathfont names a font by its name, as Minion Math, or by its file, as texgyrepagella-math.otf.
        if (this.folder.fold(rule.family) === this.folder.fold(name)) {
            return true;
        }
        return rule.sources.some((source: FontFaceSource) => source.kind === "url" && this.fileName(source.location) === name);
    }

    private fileName(location: string): string {
        try {
            const path: string = new URL(location).pathname;
            return decodeURIComponent(path.substring(path.lastIndexOf("/") + 1));
        } catch {
            return "";
        }
    }

    private faces(families: ReadonlyArray<string>): ReadonlyArray<FontFaceRule> {
        const keys: ReadonlyArray<string> = families.map((family: string) => this.folder.fold(family));
        return this.input.fontFaces.filter((rule: FontFaceRule) => keys.includes(this.folder.fold(rule.family)));
    }

    private defaultFont(): string | undefined {
        // CSS Fonts 4 §2.1: a family name given as identifiers is those identifiers joined by single spaces.
        const value: CssValue | undefined = this.setup().root.values[PropertyTable.DEFAULT_TEX_FONT];
        if (value === undefined) {
            return undefined;
        }
        if (value.kind === "string") {
            return value.value;
        }
        if (value.kind === "ident") {
            return value.lower === "none" ? undefined : value.name;
        }
        if (value.kind === "list" && value.separator === "space" && value.items.every((item: CssValue) => item.kind === "ident")) {
            return value.items.map((item: CssValue) => item.kind === "ident" ? item.name : "").join(" ");
        }
        return undefined;
    }

    private quoted(family: string): string {
        return "\"" + family.replace(/\\/g, "\\\\").replace(/"/g, "\\\"").replace(/\n/g, "\\a ") + "\"";
    }

    private remLength(): number {
        // The lengths of a TeX file are in rem of its formula image, whose root font size only the layout of a formula knows.
        if (this.rem !== undefined) {
            return this.rem;
        }
        const builder: SourceDOMBuilder = new SourceDOMBuilder();
        builder.initialize();
        builder.startDocument();
        builder.startElement("math", [new XMLAttribute("xmlns", MathMarkup.NAMESPACE)]);
        builder.startElement("mspace", [new XMLAttribute("width", RULER_REM + "rem")]);
        builder.endElement("mspace");
        builder.endElement("math");
        builder.endDocument();
        const root: XMLElement | undefined = builder.getDocument()?.getRoot();
        if (!(root instanceof SourceElement)) {
            return 0;
        }
        this.formulas.set(RULER, { parsed: { root, prefixes: builder.getPrefixes(), instructions: [] }, owner: RULER });
        const size: ImageSize | undefined = super.size(NO_READ, RULER);
        this.rem = (size?.width ?? 0) / RULER_REM;
        return this.rem;
    }

    private transformed(href: string, formula: GraphicFormula, graphic: TexGraphicBox): TexGraphicTransformation | undefined {
        if (formula.transformation !== undefined) {
            return formula.transformation;
        }
        const natural: ImageSize | undefined = super.size(NO_READ, href);
        if (natural === undefined) {
            return undefined;
        }
        const total: number = natural.height ?? 0;
        const height: number = natural.baseline ?? total;
        const box: TexBoxSize = { width: natural.width ?? 0, height, depth: Math.max(0, total - height) };
        const rem: number = graphic.operation === "rotate" && graphic.x === undefined && graphic.y === undefined ? 0 : this.remLength();
        let transformation: TexGraphicTransformation;
        switch (graphic.operation) {
            case "rotate":
                // graphics.dtx: a positive angle turns the box counterclockwise about its origin.
                transformation = this.geometry.rotate(box, graphic.angle * Math.PI / 180, this.origin(graphic, box, rem));
                break;
            case "scale":
                transformation = this.geometry.scale(box, graphic.horizontal, graphic.vertical);
                break;
            case "fit": {
                // graphicx.dtx, keepaspectratio: the scale that makes the box as large as it can be within both sizes.
                const across: number = (graphic.width ?? 0) * rem;
                const down: number = (graphic.height ?? 0) * rem;
                const full: number = graphic.totalHeight ? box.height + box.depth : box.height;
                const scales: Array<number> = [];
                if (box.width > 0) {
                    scales.push(across / box.width);
                }
                if (full > 0) {
                    scales.push(down / full);
                }
                const scale: number = scales.length > 0 ? Math.min(...scales) : 1;
                transformation = this.geometry.scale(box, scale, scale);
                break;
            }
            default: {
                const resize: TexGraphicResize = this.geometry.resize(box, graphic.width === undefined ? undefined : graphic.width * rem,
                    graphic.height === undefined ? undefined : graphic.height * rem, graphic.totalHeight);
                for (const problem of resize.problems) {
                    this.images.report(formula.owner, "has the TeX error: " + problem);
                }
                transformation = resize.transformation;
                break;
            }
        }
        formula.transformation = transformation;
        return transformation;
    }

    private origin(graphic: TexGraphicBox, box: TexBoxSize, rem: number): readonly [number, number] {
        // graphicx.dtx: origin is one or two of l, r, c, t, b and B, the missing one centered; x and y give the point itself.
        if (graphic.x !== undefined || graphic.y !== undefined) {
            return [(graphic.x ?? 0) * rem, (graphic.y ?? 0) * rem];
        }
        let x: number = box.width / 2;
        let y: number = (box.height - box.depth) / 2;
        for (const label of graphic.origin) {
            if (label === "l") {
                x = 0;
            } else if (label === "r") {
                x = box.width;
            } else if (label === "t") {
                y = box.height;
            } else if (label === "b") {
                y = -box.depth;
            } else if (label === "B") {
                y = 0;
            }
        }
        return [x, y];
    }

    override size(read: ImageReader, href: string, available?: number): ImageSize | undefined {
        // graphicx.dtx: the new box is the bounding box of the turned or scaled one, its reference point where the turn leaves it.
        const formula: GraphicFormula | undefined = this.formulas.get(href);
        const graphic: TexGraphicBox | undefined = formula?.graphic;
        if (formula === undefined || graphic === undefined) {
            return super.size(read, href, available);
        }
        const transformation: TexGraphicTransformation | undefined = this.transformed(href, formula, graphic);
        if (transformation === undefined) {
            return undefined;
        }
        const box: TexBoxSize = transformation.box;
        return { width: Math.abs(box.width), height: Math.abs(box.height + box.depth), baseline: box.height, turned: false, raster: false };
    }

    override draw(request: ImageRequest): ImageResource | undefined {
        const formula: GraphicFormula | undefined = this.formulas.get(request.href);
        const graphic: TexGraphicBox | undefined = formula?.graphic;
        if (formula === undefined || graphic === undefined) {
            return super.draw(request);
        }
        const transformation: TexGraphicTransformation | undefined = this.transformed(request.href, formula, graphic);
        const natural: ImageSize | undefined = super.size(NO_READ, request.href);
        if (transformation === undefined || natural === undefined) {
            return undefined;
        }
        const naturalWidth: number = natural.width ?? 0;
        const naturalHeight: number = natural.height ?? 0;
        const original: ImageResource | undefined = super.draw({ ...request, width: naturalWidth, height: naturalHeight });
        const width: number = Math.abs(transformation.box.width);
        const height: number = Math.abs(transformation.box.height + transformation.box.depth);
        if (original === undefined || !(width > 0) || !(height > 0)) {
            return undefined;
        }
        // The image fills the unit square, y going up from its bottom; the box of TeX has its reference point at the origin,
        // and the form its bottom left corner.
        const depth: number = naturalHeight - (natural.baseline ?? naturalHeight);
        // A box of no width or height, as \smash makes, still has ink; MathImage maps such a box to a unit of 1 and not to nothing.
        const intoBox: Matrix = [naturalWidth > 0 ? naturalWidth : 1, 0, 0, naturalHeight > 0 ? naturalHeight : 1, 0, -depth];
        const turned: Matrix = this.compose(transformation.matrix, intoBox);
        const matrix: Matrix = [turned[0], turned[1], turned[2], turned[3], turned[4], turned[5] + transformation.box.depth];
        const form: PdfPage = this.images.document.startForm(width, height, false);
        form.content.save();
        form.content.transform(matrix[0], matrix[1], matrix[2], matrix[3], matrix[4], matrix[5]);
        form.content.paintXObject(form.useImage(original));
        form.content.restore();
        // The ink of a glyph can pass the box that TeX gives it, so the form does not clip at the box.
        const resource: ImageResource = this.images.document.finishForm(form, [-width, -height, 3 * width, 3 * height], [1 / width, 0, 0, 1 / height, 0, 0]);
        resource.width = width;
        resource.height = height;
        return resource;
    }

    private compose(outer: Matrix, inner: Matrix): Matrix {
        return [
            outer[0] * inner[0] + outer[2] * inner[1],
            outer[1] * inner[0] + outer[3] * inner[1],
            outer[0] * inner[2] + outer[2] * inner[3],
            outer[1] * inner[2] + outer[3] * inner[3],
            outer[0] * inner[4] + outer[2] * inner[5] + outer[4],
            outer[1] * inner[4] + outer[3] * inner[5] + outer[5]
        ];
    }
}
