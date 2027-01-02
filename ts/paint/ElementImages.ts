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

import { createHash } from "node:crypto";
import { XMLAttribute } from "typesxml";
import type { CssValue } from "../css/values/CssValue.js";
import type { ElementDependencies, ImageAlpha, ImageFormat, ImageFormats } from "../images/ImageFormats.js";
import type { BoxFragment } from "../layout/Fragment.js";
import { SourceElement } from "../parse/SourceElement.js";
import { AlphaRenderer } from "../raster/AlphaRenderer.js";
import type { ElementBox }from "../pdf/BoxTree.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import { SelectorMatcher } from "../pdf/SelectorMatcher.js";
import { SvgImage } from "../svg/SvgImage.js";
import type { ImageResource, PdfPage } from "../writer/PdfPage.js";
import type { PageLayout } from "../pages/PageDriver.js";
import type { ElementSources, ImagePainter, Natural } from "./ImagePainter.js";
import type { ElementCopy, PagePainter } from "./PagePainter.js";

const PAINT_SERVERS: ReadonlySet<string> = new Set<string>(["linearGradient", "radialGradient", "pattern"]);
const IMAGE_PROPERTIES: ReadonlyArray<string> = ["background-image", "border-image-source", "mask-border-source", "shape-outside"];
const NO_NATURAL: Natural = [undefined, undefined, undefined];
const LAYOUT_LIMIT: number = 8;

export class ElementImages implements ElementSources {

    private readonly root: SourceElement;
    private readonly prefixes: ReadonlyMap<string, string>;
    private ids?: Map<string, SourceElement>;
    private users?: Map<ComputedStyle, ElementBox>;
    private principals: Map<SourceElement, ElementBox> = new Map<SourceElement, ElementBox>();
    private painter: PagePainter | undefined;
    private pages: ReadonlyArray<PageLayout> = [];
    private readonly copies: Map<string, ElementCopy | undefined> = new Map<string, ElementCopy | undefined>();
    private readonly forms: Map<string, ImageResource> = new Map<string, ImageResource>();
    private readonly drawing: Set<string> = new Set<string>();
    private readonly sizes: Map<string, string> = new Map<string, string>();
    private readonly given: Map<string, Natural | undefined> = new Map<string, Natural | undefined>();
    private readonly asked: Set<string> = new Set<string>();
    private readonly requests: Map<string, () => ImageAlpha | undefined> = new Map<string, () => ImageAlpha | undefined>();
    private readonly shapes: Map<string, ImageAlpha> = new Map<string, ImageAlpha>();
    private readonly digests: Map<string, string> = new Map<string, string>();
    private changes: number = 0;
    private readonly formats: ImageFormats;
    private readonly rectangles: Map<string, SourceElement> = new Map<string, SourceElement>();
    boxes?: ElementBox;
    private rectangle?: readonly [BoxFragment, readonly [number, number]];

    constructor(root: SourceElement, prefixes: ReadonlyMap<string, string>, formats: ImageFormats) {
        this.root = root;
        this.prefixes = prefixes;
        this.formats = formats;
    }

    start(): void {
        this.painter = undefined;
        this.pages = [];
        this.copies.clear();
        this.forms.clear();
        this.asked.clear();
        this.requests.clear();
    }

    laidOut(painter: PagePainter, pages: ReadonlyArray<PageLayout>): boolean {
        // The size of the image is that of a laid out element, so a layout that used another size is done again.
        this.painter = painter;
        this.pages = pages;
        let changed: boolean = false;
        for (const id of this.asked) {
            const natural: Natural | undefined = this.measured(id);
            const key: string = JSON.stringify(natural?.map((part: number | undefined) => part === undefined ? null : Math.round(part * 100)) ?? null);
            if (this.sizes.get(id) !== key) {
                this.sizes.set(id, key);
                this.given.set(id, natural);
                changed = changed || !(natural === undefined && this.changes === 0);
            }
        }
        for (const [key, request] of this.requests) {
            const alpha: ImageAlpha | undefined = request();
            const digest: string = alpha === undefined ? "" : alpha.width + "x" + alpha.height + ":" + createHash("md5").update(alpha.alpha as Buffer).digest("hex");
            if (this.digests.get(key) !== digest) {
                this.digests.set(key, digest);
                if (alpha === undefined) {
                    this.shapes.delete(key);
                } else {
                    this.shapes.set(key, alpha);
                }
                changed = true;
            }
        }
        if (changed) {
            this.changes++;
        }
        return changed && this.changes <= LAYOUT_LIMIT;
    }

    laidInRectangle(painter: PagePainter, fragment: BoxFragment, viewport: readonly [number, number]): boolean {
        // Content laid out in a rectangle is on no page, and the elements it names are among its own fragments.
        this.rectangle = [fragment, viewport];
        return this.laidOut(painter, []);
    }

    key(): string {
        return JSON.stringify([[...this.sizes], [...this.digests]]);
    }

    shape(id: string, style: ComputedStyle, images: ImagePainter, width: number, height: number, user?: SourceElement): ImageAlpha | undefined {
        // CSS Shapes 1 §4: the shape is from the alpha of the image, which for an element is known once it is laid out, so
        // layout is given that of the layout before and is done again when it changes.
        const element: SourceElement | undefined = this.element(id);
        if (element === undefined || this.cyclic(element, style, user) || !(width > 0) || !(height > 0)) {
            return undefined;
        }
        const request: () => ImageAlpha | undefined = (): ImageAlpha | undefined => this.rasterized(id, style, images, width, height);
        if (this.painter !== undefined) {
            return request();
        }
        const key: string = JSON.stringify([id, width, height]);
        this.requests.set(key, request);
        return this.shapes.get(key);
    }

    private rasterized(id: string, style: ComputedStyle, images: ImagePainter, width: number, height: number): ImageAlpha | undefined {
        if (!this.isPaintServer(this.element(id) as SourceElement) && this.copy(id) === undefined) {
            return undefined;
        }
        return new AlphaRenderer(this.formats.document).alpha(width, height, (page: PdfPage): void => this.paint(id, [0, 0, width, height], style, page, images));
    }

    isSource(id: string, style: ComputedStyle, makesImage: (box: ElementBox) => boolean): boolean {
        const element: SourceElement | undefined = this.element(id);
        if (element === undefined || this.cyclic(element, style)) {
            return false;
        }
        const box: ElementBox | undefined = this.principals.get(element);
        return this.isPaintServer(element) || (box === undefined ? this.formats.elementFormat(element)?.isElementSource?.(element) === true : makesImage(box));
    }

    natural(id: string, style: ComputedStyle, user?: SourceElement): Natural | undefined {
        const element: SourceElement | undefined = this.element(id);
        if (element === undefined || this.cyclic(element, style, user)) {
            return undefined;
        }
        if (this.isPaintServer(element)) {
            return NO_NATURAL;
        }
        if (this.painter !== undefined) {
            return this.measured(id);
        }
        this.asked.add(id);
        return this.given.get(id);
    }

    paint(id: string, target: readonly [number, number, number, number], style: ComputedStyle, pdf: PdfPage, images: ImagePainter, user?: SourceElement): void {
        const element: SourceElement | undefined = this.element(id);
        if (element === undefined || this.cyclic(element, style, user) || this.drawing.has(id)) {
            return;
        }
        if (this.isPaintServer(element)) {
            const href: string | undefined = this.paintSource(id, target[2], target[3], style);
            if (href !== undefined) {
                images.paintImage({ kind: "url", href }, target, style, pdf);
            }
            return;
        }
        const copy: ElementCopy | undefined = this.copy(id);
        if (copy === undefined || this.painter === undefined || copy.width <= 0 || copy.height <= 0) {
            return;
        }
        let form: ImageResource | undefined = this.forms.get(id);
        if (form === undefined) {
            this.drawing.add(id);
            form = this.painter.elementForm(copy);
            this.drawing.delete(id);
            if (form === undefined) {
                return;
            }
            this.forms.set(id, form);
        }
        pdf.content.save();
        pdf.content.transform(target[2] / copy.width, 0, 0, target[3] / copy.height, target[0], target[1]);
        pdf.content.paintXObject(pdf.useImage(form));
        pdf.content.restore();
    }

    private measured(id: string): Natural | undefined {
        const copy: ElementCopy | undefined = this.copy(id);
        return copy === undefined ? undefined : [copy.width, copy.height, copy.height > 0 ? copy.width / copy.height : undefined];
    }

    private copy(id: string): ElementCopy | undefined {
        if (!this.copies.has(id)) {
            const element: SourceElement | undefined = this.element(id);
            this.copies.set(id, element === undefined || this.painter === undefined ? undefined : this.rectangle === undefined
                ? this.painter.elementCopy(this.pages, element) : this.painter.fragmentCopy(this.rectangle[0], element, this.rectangle[1]));
        }
        return this.copies.get(id);
    }

    private element(id: string): SourceElement | undefined {
        // CSS Images 4 §2.7: the function references the first element of the document that matches the selector.
        if (this.ids === undefined) {
            this.ids = new Map<string, SourceElement>();
            const pending: Array<SourceElement> = [this.root];
            while (pending.length > 0) {
                const element: SourceElement = pending.pop() as SourceElement;
                for (const name of SelectorMatcher.ID_ATTRIBUTES) {
                    const value: string | undefined = element.getAttributeValue(name);
                    if (value !== undefined && !this.ids.has(value)) {
                        this.ids.set(value, element);
                    }
                }
                const children: Array<SourceElement> = element.getChildren() as Array<SourceElement>;
                for (let at: number = children.length - 1; at >= 0; at--) {
                    pending.push(children[at]);
                }
            }
        }
        return this.ids.get(id);
    }

    private cyclic(element: SourceElement, style: ComputedStyle, user?: SourceElement): boolean {
        // CSS Images 4 §2.7.3: an element depends on its children, on what its element() functions reference, and on what SVG has it refer to.
        if (this.users === undefined) {
            if (this.boxes === undefined) {
                return false;
            }
            this.users = new Map<ComputedStyle, ElementBox>();
            this.index(this.boxes);
        }
        const from: ElementBox | SourceElement | undefined = user ?? this.users.get(style);
        return from !== undefined && this.reaches(element, from, new Set<SourceElement>());
    }

    private index(box: ElementBox): void {
        (this.users as Map<ComputedStyle, ElementBox>).set(box.style, box);
        if (box.element !== undefined && box.pseudoElement === undefined && !this.principals.has(box.element)) {
            this.principals.set(box.element, box);
        }
        for (const child of box.children) {
            if (child.kind === "box") {
                this.index(child);
            }
        }
    }

    private reaches(element: SourceElement, user: ElementBox | SourceElement, seen: Set<SourceElement>): boolean {
        if (element === user) {
            return true;
        }
        if (seen.has(element)) {
            return false;
        }
        seen.add(element);
        const box: ElementBox | undefined = this.principals.get(element);
        return box === undefined ? this.treeReaches(element, user, seen) : this.boxReaches(box, user, seen);
    }

    private boxReaches(box: ElementBox, user: ElementBox | SourceElement, seen: Set<SourceElement>): boolean {
        if (box === user || (box.element !== undefined && box.element === user)) {
            return true;
        }
        // The descendants of an element that another format draws, such as those of an svg element, make no boxes.
        if (box.element !== undefined && box.pseudoElement === undefined && this.formats.ownsElement(box.element) && this.treeReaches(box.element, user, seen)) {
            return true;
        }
        const found: Array<string> = [];
        for (const property of IMAGE_PROPERTIES) {
            this.references(box.style.values[property], found);
        }
        for (const child of box.children) {
            if (child.kind === "box") {
                if (this.boxReaches(child, user, seen)) {
                    return true;
                }
            } else if (child.kind === "deferred") {
                this.references(child.value, found);
            }
        }
        return found.some((id: string): boolean => this.idReaches(id, user, seen));
    }

    private treeReaches(element: SourceElement, user: ElementBox | SourceElement, seen: Set<SourceElement>): boolean {
        const pending: Array<SourceElement> = [element];
        while (pending.length > 0) {
            const current: SourceElement = pending.pop() as SourceElement;
            if (current === user) {
                return true;
            }
            const format: ImageFormat | undefined = this.formats.elementFormat(current);
            const found: ElementDependencies | undefined = format?.elementDependencies?.(current);
            if (found !== undefined && (found.ids.some((id: string): boolean => this.idReaches(id, user, seen))
                || found.elements.some((target: SourceElement): boolean => this.reaches(target, user, seen)))) {
                return true;
            }
            pending.push(...current.getChildren() as Array<SourceElement>);
        }
        return false;
    }

    private idReaches(id: string, user: ElementBox | SourceElement, seen: Set<SourceElement>): boolean {
        const element: SourceElement | undefined = this.element(id);
        return element !== undefined && this.reaches(element, user, seen);
    }

    private references(value: CssValue | undefined, found: Array<string>): void {
        if (value === undefined) {
            return;
        }
        if (value.kind === "list") {
            for (const item of value.items) {
                this.references(item, found);
            }
        } else if (value.kind === "function") {
            if (value.name === "element" && value.args[0]?.kind === "hash") {
                found.push(value.args[0].value);
            }
            for (const argument of value.args) {
                this.references(argument, found);
            }
        }
    }

    private isPaintServer(element: SourceElement): boolean {
        const name: string = element.getName();
        const colon: number = name.indexOf(":");
        const namespace: string | undefined = colon === -1 ? element.getAttributeValue("xmlns") ?? this.root.getAttributeValue("xmlns") : this.prefixes.get(name.substring(0, colon));
        return namespace !== undefined && SvgImage.NAMESPACES.includes(namespace) && PAINT_SERVERS.has(name.substring(colon + 1));
    }

    private paintSource(id: string, width: number, height: number, style: ComputedStyle): string | undefined {
        // CSS Images 4 §2.7.1: an SVG paint server is painted over the concrete object size. An svg element that fills a rectangle
        // with it finds it in the document, so the document's style sheet applies to it.
        const key: string = JSON.stringify([id, width, height]);
        let svg: SourceElement | undefined = this.rectangles.get(key);
        if (svg === undefined) {
            svg = new SourceElement("svg");
            svg.setAttribute(new XMLAttribute("xmlns", SvgImage.NAMESPACES[0]));
            svg.setAttribute(new XMLAttribute("width", "" + width));
            svg.setAttribute(new XMLAttribute("height", "" + height));
            const rectangle: SourceElement = new SourceElement("rect");
            rectangle.setAttribute(new XMLAttribute("width", "100%"));
            rectangle.setAttribute(new XMLAttribute("height", "100%"));
            rectangle.setAttribute(new XMLAttribute("fill", "url(#" + id + ")"));
            svg.addElement(rectangle);
            this.rectangles.set(key, svg);
        }
        return this.formats.elementImage(svg, style);
    }
}
