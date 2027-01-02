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
import type { BlockLayout, Candidate, SnapPlace } from "../layout/BlockLayout.js";
import type { Transform } from "../layout/BoxSizes.js";
import { BoxSizes } from "../layout/BoxSizes.js";
import type { FloatArea, StackedFloat } from "../layout/FloatStack.js";
import type { BoxFragment, BreakToken, LineFragment, Margins, Sides, WholeBox } from "../layout/Fragment.js";
import { PagePainter } from "../paint/PagePainter.js";
import { SourceElement } from "../parse/SourceElement.js";
import type { PageSetup } from "../PdfGenerator.js";
import type { BoxNode, ElementBox, InlineItem, InlineSequence, InlineText, NamedString, TextSequence } from "../pdf/BoxTree.js";
import type { ComputedStyle } from "../pdf/ComputedStyle.js";
import type { DisplayType } from "../pdf/DisplayTypes.js";
import type { Counter, CounterChange, CounterSet } from "../pdf/CounterScopes.js";
import type { CrossReferences } from "../pdf/CrossReferences.js";
import { CounterScopes } from "../pdf/CounterScopes.js";
import type { PageCanvas, PageContext, PageGroup, PageMarginBox, Rectangle, Size } from "../pdf/PageCanvas.js";
import type { PdfDocument } from "../writer/PdfDocument.js";
import type { ImageResource, PageRectangle, PdfPage } from "../writer/PdfPage.js";
import { MarginBoxes } from "./MarginBoxes.js";
import { NamedValues } from "./NamedValues.js";

export interface MarginForms {
    below?: ImageResource;
    above: ImageResource;
}

export interface PageLayout {
    canvas: PageCanvas;
    content?: BoxFragment;
    footnotes?: BoxFragment;
    floats?: Array<BoxFragment>;
    fixed?: BoxFragment;
    margins?: Array<BoxFragment>;
    forms?: MarginForms;
    glue?: readonly [number, number];
}

interface Carry {
    nodes: ReadonlyArray<ElementBox>;
    token?: BreakToken;
}

interface Placed {
    fragment: BoxFragment;
    extent: number;
    fits: boolean;
    carry?: Carry;
}

interface Laid {
    content?: BoxFragment;
    footnotes?: BoxFragment;
    floats?: Array<BoxFragment>;
    carry?: Carry;
}

interface LaterMargins {
    canvas: PageCanvas;
    counters: Array<Counter>;
    strings: NamedValues<string>;
    running: NamedValues<ElementBox>;
    forms: MarginForms;
    page: number;
    annotations: number;
    earlier: ReadonlyArray<number>;
}

interface Pass {
    painting: boolean;
    counters: Array<Counter>;
    node: number;
    strings: NamedValues<string>;
    running: NamedValues<ElementBox>;
    assigned: WeakSet<ReadonlyArray<NamedString>>;
    seen: boolean;
    trial: boolean;
    labels: Array<SourceElement | ElementBox>;
}

const POINTS_PER_PIXEL: number = 0.75;
const GROUP_BREAKS: ReadonlySet<string> = new Set<string>(["always", "all", "page", "left", "right", "recto", "verso"]);
const PAGE: string = "page";
const PAGES: string = "pages";
const FOOTNOTE: string = "footnote";
const TOLERANCE: number = 0.001;
const NO_CALLS: ReadonlySet<ElementBox> = new Set<ElementBox>();
const AREA_DISPLAY: DisplayType = { outer: "block", inner: "flow-root", listItem: false };
const RUN_DISPLAY: DisplayType = { outer: "block", inner: "flow", listItem: false };
const INLINE_DISPLAY: DisplayType = { outer: "inline", inner: "flow", listItem: false };
const NONE: CssValue = { kind: "ident", name: "none", lower: "none" };

export class PageDriver {

    private readonly setup: PageSetup;
    private readonly document: PdfDocument;
    private readonly painter: PagePainter;
    private readonly margins: MarginBoxes;
    private readonly scopes: CounterScopes = new CounterScopes();
    private readonly horizontal: boolean;
    private readonly groupPages: Map<ElementBox, number> = new Map<ElementBox, number>();
    private readonly stringItems: WeakMap<InlineSequence, ReadonlyArray<number>> = new WeakMap<InlineSequence, ReadonlyArray<number>>();
    private readonly later: Array<LaterMargins> = [];
    private readonly held: Array<readonly [PageLayout, Omit<LaterMargins, "page" | "annotations" | "earlier"> | undefined]> = [];
    private readonly sizes: BoxSizes = new BoxSizes((): number | undefined => undefined);
    private readonly unfinished: Array<readonly [PageLayout, BreakToken | undefined]> = [];
    private readonly heldStrings: Map<TextSequence, Array<string>>;
    private readonly laidWhileHeld: WeakSet<PageLayout> = new WeakSet<PageLayout>();
    private restring: boolean = false;
    private readonly allPages: Array<PageLayout> = [];
    private readonly glue: Array<readonly [number, number]> = [];
    private readonly rects: Map<BoxFragment, readonly [number, number, number, number]> = new Map<BoxFragment, readonly [number, number, number, number]>();
    private readonly leaves: Map<BoxFragment, number> = new Map<BoxFragment, number>();
    private readonly moves: Map<BoxFragment, readonly [number, number]> = new Map<BoxFragment, readonly [number, number]>();
    private moveX: number = 0;
    private moveY: number = 0;
    private gathering: number = 0;
    private readonly ends: ReadonlyMap<number, Candidate>;
    readonly labelStrings: Map<SourceElement | ElementBox, NamedValues<string>> = new Map<SourceElement | ElementBox, NamedValues<string>>();
    readonly breaks: Array<Candidate | undefined> = [];
    readonly earlier: Array<Candidate | undefined> = [];
    readonly diagnostics: Array<string> = [];
    private readonly movedLabels: Set<SourceElement | ElementBox> = new Set<SourceElement | ElementBox>();
    private readonly built: Array<readonly [ReadonlyArray<ElementBox>, ComputedStyle, ReadonlyArray<ElementBox>]> = [];
    private carry?: Carry;
    private nextCarry?: Carry;
    private order?: Map<ElementBox, number>;
    private numbered: readonly [number, number, number] = [0, 0, -1];
    private waiting: Array<readonly [ElementBox, number]> = [];
    private readonly floated: Set<ElementBox> = new Set<ElementBox>();
    private readonly decided: Set<ElementBox> = new Set<ElementBox>();
    private whole: readonly [number, number] = [0, 0];
    private origin: readonly [number, number] = [0, 0];
    private first: boolean = false;

    constructor(setup: PageSetup, document: PdfDocument, ends: ReadonlyMap<number, Candidate>, heldStrings: Map<TextSequence, Array<string>>) {
        this.setup = setup;
        this.document = document;
        this.ends = ends;
        this.heldStrings = heldStrings;
        this.painter = new PagePainter(setup, document);
        this.margins = new MarginBoxes(setup.layout, setup.text, setup.counterStyles, setup.references,
            (box: ElementBox, strings: NamedValues<string>): void => this.fillRunning(box, strings));
        // CSS Writing Modes 4 §6.1: the inline size of the page area is its width in a horizontal writing mode.
        const mode: CssValue | undefined = setup.root.values["writing-mode"];
        this.horizontal = mode === undefined || (mode.kind === "ident" && mode.lower === "horizontal-tb");
    }

    run(painting: boolean, comparing: boolean): boolean {
        const root: ElementBox = this.setup.boxes;
        const state: Pass = {
            painting, counters: [], node: this.scopes.node(), strings: new NamedValues<string>(), running: new NamedValues<ElementBox>(),
            assigned: new WeakSet<ReadonlyArray<NamedString>>(), seen: false, trial: false, labels: []
        };
        const references: CrossReferences = this.setup.references;
        references.startLayout();
        this.setup.elements.start();
        this.allPages.length = 0;
        this.setup.layout.startStaticPlaces();
        this.groupPages.clear();
        let token: BreakToken | undefined;
        let side: "left" | "right" = this.setup.firstSide;
        let position: number = 1;
        let ended: boolean = false;
        let last: string = root.startPage;
        delete this.carry;
        this.numbered = [this.setup.builder.footnoteStart[0], this.setup.builder.footnoteStart[0], this.setup.builder.footnoteStart[1]];
        this.waiting = [];
        this.floated.clear();
        this.decided.clear();
        this.setup.floats.start();
        this.setup.layout.restoreSnaps(new Map<ElementBox, number>());
        do {
            // CSS Paged Media 3 §8.1: "The first printed page's type is the start page value of the root", and content after a break "resumes on a
            // page box of the named type"; footnotes and positioned boxes that go on after the content keep the last type.
            const name: string = token === undefined ? (ended ? last : root.startPage) : (token.ended === true ? last : this.setup.layout.resumedPage(token));
            const wanted: "left" | "right" | undefined = token === undefined ? undefined : this.wantedSide(token);
            if (wanted !== undefined && wanted !== side) {
                // CSS Fragmentation 4 §3.1: left, right, recto and verso force "one or two page breaks" so that the next page
                // has that side; Paged Media 3 §4.2.3: the page between is a blank page.
                const empty: PageLayout = this.blank(side, position, token as BreakToken);
                this.fixed(empty, position);
                this.settle(empty, token, state);
                side = this.opposite(side);
                position++;
            }
            this.built.length = 0;
            const held: boolean = this.unfinished.length > 0;
            const page: PageLayout = this.lay(root, name, side, position, state, ended, token);
            if (held) {
                this.laidWhileHeld.add(page);
            }
            this.breaks[position] = page.content === undefined ? undefined : this.setup.layout.pageBreak;
            this.earlier[position] = page.content === undefined ? undefined : this.setup.layout.pageEarlier;
            this.fixed(page, position);
            this.settle(page, token, state);
            if (this.nextCarry === undefined) {
                delete this.carry;
            } else {
                this.carry = this.nextCarry;
            }
            if (page.content !== undefined) {
                token = page.content.token;
                ended = token === undefined;
            }
            last = name;
            side = this.opposite(side);
            position++;
            // The pages already painted are thrown away, and the rest of this layout gives the pages of the later targets.
            if (state.painting && comparing && (references.moved || this.movedLabels.size > 0)) {
                state.painting = false;
            }
        } while (token !== undefined || this.carry !== undefined || this.waiting.length > 0);
        for (const [held, start] of this.unfinished) {
            this.finish(held, start, state);
        }
        this.unfinished.length = 0;
        this.built.length = 0;
        // The composite of a sliced box needs its fragments on all pages, both to size an element() image and to paint the pages.
        this.wholeBoxes(this.allPages);
        const resized: boolean = this.setup.elements.laidOut(this.painter, this.allPages);
        const settled: boolean = this.setup.floats.settle(position - 1) && !this.restring && !resized;
        if (painting && state.painting && settled) {
            for (const [page, later] of this.held) {
                this.emit(page, later);
            }
        }
        this.held.length = 0;
        if (painting && !comparing) {
            references.reportUnsettled();
            for (const key of this.movedLabels) {
                const element: SourceElement | undefined = key instanceof SourceElement ? key : key.element;
                this.diagnostics.push("The table of contents shows wrong string() values for <" + (element?.getName() ?? "") + ">: each value moves it. "
                    + "Allow a line break before it.");
            }
        }
        references.finishLayout();
        if (painting && (!state.painting || !settled)) {
            this.later.length = 0;
            return false;
        }
        // CSS Paged Media 3 §6.1: the pages counter "is always the total number of pages in the document".
        for (const kept of this.later) {
            const counters: Array<Counter> = [...kept.counters, { name: PAGES, creator: state.node, value: position - 1 }];
            const physical: Size = kept.canvas.physical;
            const annotations: PdfPage = this.document.annotationPage(kept.page, physical.width * POINTS_PER_PIXEL, physical.height * POINTS_PER_PIXEL);
            this.painter.margins(this.margins.boxes(kept.canvas, counters, kept.strings, kept.running), kept.forms, this.document, annotations, kept.canvas);
            this.document.finishAnnotations(kept.annotations, [...kept.earlier, ...annotations.annotationObjects]);
        }
        this.later.length = 0;
        return true;
    }

    private finish(page: PageLayout, token: BreakToken | undefined, state: Pass): void {
        // CSS Paged Media 3 §6.1: the page counter "is automatically created and incremented by 1 on every page", unless the
        // counter-increment of the page context names it; the counter properties of the page context change it as well.
        const values: Readonly<Record<string, CssValue>> = page.canvas.style.values;
        const increments: Array<CounterChange> = [...(this.scopes.changes(1, values["counter-increment"]) ?? [])];
        if (!increments.some((change: CounterChange) => change[0] === PAGE)) {
            increments.push([PAGE, 1]);
        }
        this.scopes.apply(state.counters, state.node, this.scopes.changes(0, values["counter-reset"]), increments, this.scopes.changes(0, values["counter-set"]));
        this.checkHeldStrings(page, state);
        state.strings.nextPage();
        state.running.nextPage();
        state.seen = false;
        this.pageAssignments(page, state);
        if (this.setup.builder.pageFootnotes) {
            this.renumber(page, values);
        }
        if (state.labels.length > 0) {
            // CSS Content 3 §3.2: a bookmark label reads the named strings of the page where its element starts, all of them.
            const strings: NamedValues<string> = state.strings.copy();
            for (const key of state.labels) {
                this.labelStrings.set(key, strings);
                if (this.setup.builder.labelMoved(key, strings)) {
                    this.movedLabels.add(key);
                }
            }
            state.labels.length = 0;
        }
        let later: Omit<LaterMargins, "page" | "annotations" | "earlier"> | undefined;
        if (page.canvas.marginBoxes.length > 0 && state.painting) {
            // §6.1: the counters of the page context hide those of the document, which have the values they have at the start
            // of the page; pages cannot be changed, so it hides any counter of that name.
            const counters: Array<Counter> = [...this.documentCounters(token), ...state.counters.map((counter: Counter): Counter => ({ ...counter }))];
            if (this.setup.marginsLater) {
                // §4.2: the margin boxes do not change the page area, so they can wait for what only the whole layout gives.
                const area: Rectangle = page.canvas.paintArea;
                const forms: MarginForms = { above: this.document.reserveForm(area.width, area.height) };
                if (page.canvas.marginBoxes.some((margin: PageMarginBox) => this.zIndex(margin.style) < 0)) {
                    forms.below = this.document.reserveForm(area.width, area.height);
                }
                page.forms = forms;
                later = { canvas: page.canvas, counters, strings: state.strings.copy(), running: state.running.copy(), forms };
            } else {
                page.margins = this.margins.boxes(page.canvas, counters, state.strings, state.running);
            }
        }
        this.allPages.push(page);
        if (state.painting) {
            this.held.push([page, later]);
        }
    }

    private checkHeldStrings(page: PageLayout, state: Pass): void {
        // A page laid out while earlier pages were held took their assignments as they stood, and positioned boxes placed on them later may add
        // some (CSS Fragmentation 4 §5.5); a value that differs once they are final goes to the next layout, and one already tried is kept.
        if (!this.laidWhileHeld.has(page) || page.content === undefined) {
            return;
        }
        const named: Map<readonly [string, string], [TextSequence, string]> = this.setup.builder.namedTexts;
        const found: Map<readonly [string, string], InlineSequence> = new Map<readonly [string, string], InlineSequence>();
        this.namedTexts(page.content, found);
        for (const float of page.floats ?? []) {
            this.namedTexts(float, found);
        }
        if (found.size === 0) {
            return;
        }
        const strings: NamedValues<string> = state.strings.copy();
        strings.nextPage();
        const trial: Pass = {
            ...state, strings, running: new NamedValues<ElementBox>(), assigned: new WeakSet<ReadonlyArray<NamedString>>(), seen: false, trial: true, labels: []
        };
        this.assignments(page.content, trial);
        for (const float of page.floats ?? []) {
            this.assignments(float, trial);
        }
        for (const call of found.keys()) {
            const entry: [TextSequence, string] | undefined = named.get(call);
            const value: string = strings.value(call[0], call[1]) ?? "";
            if (entry === undefined || entry[1] === value) {
                continue;
            }
            const tried: Array<string> = this.heldStrings.get(entry[0]) ?? [];
            if (tried.includes(value)) {
                if (state.painting) {
                    this.diagnostics.push("Page " + this.pageNumber(state) + " shows wrong string() values: the positioned boxes placed on the pages before it change them.");
                }
                continue;
            }
            tried.push(value);
            this.heldStrings.set(entry[0], tried);
            this.restring = true;
        }
    }

    private pageAssignments(page: PageLayout, state: Pass): void {
        if (page.content !== undefined) {
            this.assignments(page.content, state);
        }
        if (page.footnotes !== undefined) {
            this.assignments(page.footnotes, state);
        }
        for (const float of page.floats ?? []) {
            this.assignments(float, state);
        }
        if (page.fixed !== undefined) {
            this.assignments(page.fixed, state);
        }
    }

    private wholeBoxes(pages: ReadonlyArray<PageLayout>): void {
        // CSS Fragmentation 4 §5.4.1: with slice a broken box is drawn as a composite of its fragments, "reassembled in visual order" after layout:
        // glued in the block flow direction across pages and columns, and along the element's inline base direction across lines.
        const blocks: Map<ElementBox, Array<BoxFragment>> = new Map<ElementBox, Array<BoxFragment>>();
        const inlines: Map<SourceElement | ElementBox, Array<readonly [BoxFragment, number, boolean]>> = new Map<SourceElement | ElementBox, Array<readonly [BoxFragment, number, boolean]>>();
        const lines: { count: number } = { count: 0 };
        this.glue.length = 0;
        this.glue.push([0, 0]);
        this.rects.clear();
        this.leaves.clear();
        this.moves.clear();
        this.moveX = 0;
        this.moveY = 0;
        for (const [position, page] of pages.entries()) {
            const roots: Array<BoxFragment> = [page.content, page.footnotes, ...(page.floats ?? [])].filter((fragment: BoxFragment | undefined): fragment is BoxFragment => fragment !== undefined);
            const area: Rectangle = page.canvas.pageArea;
            const frame: number = roots.length === 0 ? 0 : this.sizes.frame(roots[0].box.style);
            const transform: Transform = this.sizes.compose([1, 0, 0, 1, area.x, area.y], this.sizes.between(frame, 0, area.width, area.height));
            // CSS Fragmentation 4 §5.4.1: "page content areas [are] glued together in the block flow direction of the root element".
            const origin: readonly [number, number] = this.sizes.apply(transform, 0, 0);
            const next: readonly [number, number] = this.sizes.apply(transform, 0, (frame & BoxSizes.VERTICAL) === 0 ? area.height : area.width);
            const before: readonly [number, number] = this.glue[position];
            page.glue = before;
            this.glue.push([before[0] + next[0] - origin[0], before[1] + next[1] - origin[1]]);
            this.gathering = position;
            for (const fragment of roots) {
                this.gather(fragment, transform, frame, blocks, inlines, lines);
            }
        }
        for (const fragments of blocks.values()) {
            let chain: Array<BoxFragment> = [];
            for (const fragment of fragments) {
                if (fragment.resumed !== true && chain.length > 0) {
                    this.joinBlocks(chain);
                    chain = [];
                }
                chain.push(fragment);
            }
            this.joinBlocks(chain);
        }
        for (const entries of inlines.values()) {
            this.joinInlines(entries);
        }
        this.rects.clear();
        this.leaves.clear();
        this.moves.clear();
        this.painter.known(pages);
    }

    private gather(fragment: BoxFragment, transform: Transform, frame: number, blocks: Map<ElementBox, Array<BoxFragment>>,
        inlines: Map<SourceElement | ElementBox, Array<readonly [BoxFragment, number, boolean]>>, lines: { count: number }): void {
        // A fragment that continues or breaks its box belongs to a chain; an empty one, such as the holder of a fixed box on a page its box is not
        // on, has nothing to reassemble, and a box that goes on only for the positioned boxes that overflow it has ended.
        const box: ElementBox = fragment.box;
        const outerX: number = this.moveX;
        const outerY: number = this.moveY;
        if (fragment.glued !== undefined) {
            const origin: readonly [number, number] = this.sizes.apply(transform, 0, 0);
            const moved: readonly [number, number] = this.sizes.apply(transform, fragment.glued[0], fragment.glued[1]);
            this.moveX += moved[0] - origin[0];
            this.moveY += moved[1] - origin[1];
        }
        const breaks: boolean = fragment.token !== undefined && fragment.token.ended !== true;
        // A fragment that keeps its edges where it breaks was not sliced, whatever its box-decoration-break; CSS Tables 3 §6.1: the table box closes
        // every fragment, with or without a border.
        const edge: (side: number) => number = (side: number): number => (fragment.border?.[side] ?? 0) + (fragment.padding?.[side] ?? 0);
        const kept: boolean = (breaks && edge(BoxSizes.BLOCK_END) > 0) || (fragment.resumed === true && edge(BoxSizes.BLOCK_START) > 0) || this.setup.layout.tables.isGrid(box);
        if ((fragment.resumed === true || breaks) && !kept && (fragment.inlineSize !== 0 || fragment.blockSize !== 0)) {
            const known: Array<BoxFragment> | undefined = blocks.get(box);
            if (known === undefined) {
                blocks.set(box, [fragment]);
            } else {
                known.push(fragment);
            }
            this.record(fragment, transform);
        }
        const rightToLeft: boolean = (this.sizes.frame(box.style) & BoxSizes.RIGHT_TO_LEFT) !== 0;
        const inner: Transform = this.sizes.compose(transform, this.sizes.inside(fragment, frame));
        const own: number = this.sizes.frame(box.style);
        for (const child of fragment.children ?? []) {
            if (child.kind === "box") {
                this.gather(child, inner, own, blocks, inlines, lines);
                continue;
            }
            lines.count++;
            const local: Transform = this.sizes.compose(inner, [1, 0, 0, 1, child.inline ?? 0, child.block]);
            for (const piece of child.pieces) {
                if (piece.kind !== "box") {
                    continue;
                }
                // §5.4: box-decoration-break applies where a block splits an inline box too, so with slice the parts of the element are one box.
                const part: ElementBox = piece.box;
                if (!part.replaced && part.display.internal === undefined && part.display.outer !== "block" && part.display.inner === "flow"
                    && (part.element !== undefined || part.pseudoElement !== undefined)) {
                    const key: SourceElement | ElementBox = part.pseudoElement === undefined && part.element !== undefined ? part.element : part;
                    const known: Array<readonly [BoxFragment, number, boolean]> | undefined = inlines.get(key);
                    if (known === undefined) {
                        inlines.set(key, [[piece, lines.count, rightToLeft]]);
                    } else {
                        known.push([piece, lines.count, rightToLeft]);
                    }
                    this.record(piece, local);
                }
                this.gather(piece, local, own, blocks, inlines, lines);
            }
        }
        this.moveX = outerX;
        this.moveY = outerY;
    }

    private record(fragment: BoxFragment, transform: Transform): void {
        this.rects.set(fragment, this.sizes.mapped(transform, fragment.inline, fragment.block, fragment.inlineSize, fragment.blockSize));
        this.leaves.set(fragment, this.gathering);
        this.moves.set(fragment, [this.moveX, this.moveY]);
    }

    private bounds(chain: ReadonlyArray<BoxFragment>, fragment: BoxFragment): readonly [number, number, number, number] | undefined {
        // SVG 2 §8.10: the bounding box is "the tightest fitting rectangle" that encloses its parts; those on other pages or columns are put
        // where §5.4.1 glues the page content areas and the column boxes, so each fragment gets the box in the space of its own place.
        const page: number = this.leaves.get(fragment) ?? 0;
        const own: readonly [number, number] = this.moves.get(fragment) ?? [0, 0];
        let left: number = Infinity;
        let top: number = Infinity;
        let right: number = -Infinity;
        let bottom: number = -Infinity;
        for (const part of chain) {
            const rect: readonly [number, number, number, number] | undefined = this.rects.get(part);
            if (rect === undefined) {
                continue;
            }
            const other: number = this.leaves.get(part) ?? 0;
            const moved: readonly [number, number] = this.moves.get(part) ?? [0, 0];
            const shiftX: number = this.glue[other][0] - this.glue[page][0] + moved[0] - own[0];
            const shiftY: number = this.glue[other][1] - this.glue[page][1] + moved[1] - own[1];
            left = Math.min(left, rect[0] + shiftX);
            top = Math.min(top, rect[1] + shiftY);
            right = Math.max(right, rect[0] + rect[2] + shiftX);
            bottom = Math.max(bottom, rect[1] + rect[3] + shiftY);
        }
        return left > right ? undefined : [left, top, right - left, bottom - top];
    }

    private slices(box: ElementBox): boolean {
        const value: CssValue | undefined = box.style.values["box-decoration-break"];
        return !(value !== undefined && value.kind === "ident" && value.lower === "clone");
    }

    private joinBlocks(chain: ReadonlyArray<BoxFragment>): void {
        // "Fragments are connected as if page content areas were glued together", and column boxes likewise; "each piece draws its portion of the
        // background assuming that the whole element has the same width as this piece", and an image size derived from it takes the widest.
        if (chain.length < 2) {
            return;
        }
        let total: number = 0;
        let cross: number = 0;
        for (const fragment of chain) {
            total += fragment.blockSize;
            cross = Math.max(cross, fragment.inlineSize);
        }
        const margin: Sides = this.wholeSides(chain, (fragment: BoxFragment) => fragment.margin);
        const border: Sides = this.wholeSides(chain, (fragment: BoxFragment) => fragment.border);
        const padding: Sides = this.wholeSides(chain, (fragment: BoxFragment) => fragment.padding);
        let before: number = 0;
        for (const fragment of chain) {
            const joined: WholeBox = { area: [fragment.inline, fragment.block - before, fragment.inlineSize, total], margin, border, padding, cross, joinedInline: false,
                bounds: this.bounds(chain, fragment) };
            fragment.joined = joined;
            if (this.slices(fragment.box)) {
                fragment.whole = joined;
            }
            before += fragment.blockSize;
        }
    }

    private joinInlines(entries: ReadonlyArray<readonly [BoxFragment, number, boolean]>): void {
        // "Fragments on the same line are connected in visual order. Then, fragments on subsequent lines are ordered according to the element's inline
        // base direction"; the line coordinates run along the direction of the block that holds the lines.
        if (entries.length < 2) {
            return;
        }
        const own: boolean = (this.sizes.frame(entries[0][0].box.style) & BoxSizes.RIGHT_TO_LEFT) !== 0;
        const ordered: Array<readonly [BoxFragment, number, boolean]> = [...entries].sort((first: readonly [BoxFragment, number, boolean], second: readonly [BoxFragment, number, boolean]) =>
            first[1] !== second[1] ? first[1] - second[1] : (own === first[2] ? first[0].inline - second[0].inline : second[0].inline - first[0].inline));
        const chain: Array<BoxFragment> = ordered.map((entry: readonly [BoxFragment, number, boolean]) => entry[0]);
        let total: number = 0;
        let cross: number = 0;
        for (const fragment of chain) {
            total += fragment.inlineSize;
            cross = Math.max(cross, fragment.blockSize);
        }
        const margin: Sides = this.wholeSides(chain, (fragment: BoxFragment) => fragment.margin);
        const border: Sides = this.wholeSides(chain, (fragment: BoxFragment) => fragment.border);
        const padding: Sides = this.wholeSides(chain, (fragment: BoxFragment) => fragment.padding);
        let before: number = 0;
        for (const [index, fragment] of chain.entries()) {
            const forward: boolean = own === ordered[index][2];
            const start: number = forward ? fragment.inline - before : fragment.inline + fragment.inlineSize + before - total;
            const joined: WholeBox = { area: [start, fragment.block, total, fragment.blockSize], margin, border, padding, cross, joinedInline: true,
                bounds: this.bounds(chain, fragment) };
            fragment.joined = joined;
            if (this.slices(fragment.box)) {
                fragment.whole = joined;
            }
            before += fragment.inlineSize;
        }
    }

    private wholeSides(chain: ReadonlyArray<BoxFragment>, field: (fragment: BoxFragment) => Sides | undefined): Sides {
        // A side of the whole box is on the fragment that the break does not cut there; the fragments cut on that side have none.
        const sides: [number, number, number, number] = [0, 0, 0, 0];
        for (const fragment of chain) {
            const own: Sides | undefined = field(fragment);
            for (let side: number = 0; own !== undefined && side < 4; side++) {
                sides[side] = Math.abs(own[side]) > Math.abs(sides[side]) ? own[side] : sides[side];
            }
        }
        return sides;
    }

    private settle(page: PageLayout, token: BreakToken | undefined, state: Pass): void {
        // CSS Fragmentation 4 §5.5: a containing block that has not ended may still place boxes on the pages it went through, so those pages are
        // finished, in order, once nothing more can come to them.
        this.unfinished.push([page, token]);
        if (this.setup.layout.holdsPages()) {
            return;
        }
        for (const [held, start] of this.unfinished) {
            this.finish(held, start, state);
        }
        this.unfinished.length = 0;
    }

    private fixed(page: PageLayout, position: number): void {
        // CSS Position 3 §3.1 and CSS 2 §9.6.1: the fixed boxes are on every page, the blank ones too, with the page area as containing block.
        const area: Rectangle = page.canvas.pageArea;
        const fragments: Array<BoxFragment> = [];
        for (const fragment of [page.content, page.footnotes, ...(page.floats ?? [])]) {
            if (fragment !== undefined) {
                fragments.push(fragment);
            }
        }
        const spare: BoxFragment | undefined = this.setup.layout.fixedPage(this.setup.boxes, fragments, this.horizontal ? area.width : area.height,
            this.horizontal ? area.height : area.width, position === 1);
        if (spare !== undefined) {
            page.fixed = spare;
        }
    }

    private renumber(page: PageLayout, values: Readonly<Record<string, CssValue>>): void {
        // GCPM 3 §2.5.2: "The footnote counter may be reset on each page", and §2.5: "It should be incremented for each footnote"; between
        // two footnotes of one counter instance the steps are the document's, and a reset in the document starts from its value.
        let [shown, build, creator]: readonly [number, number, number] = this.numbered;
        for (const [property, initial] of [["counter-reset", 0], ["counter-increment", 1], ["counter-set", 0]] as ReadonlyArray<readonly [string, number]>) {
            for (const [name, value] of this.scopes.changes(initial, values[property]) ?? []) {
                if (name === FOOTNOTE) {
                    shown = property === "counter-increment" ? shown + value : value;
                }
            }
        }
        const boxes: Array<ElementBox> = page.content === undefined ? [] : this.calls(page.content, page.footnotes, page.floats);
        for (const box of boxes) {
            const known: readonly [number, number] | undefined = box.element === undefined ? undefined : this.setup.builder.footnoteNumbers.get(box.element);
            if (known === undefined || box.element === undefined) {
                continue;
            }
            shown = known[1] === creator ? shown + known[0] - build : known[0];
            build = known[0];
            creator = known[1];
            this.setup.references.recordFootnote(box.element, shown);
        }
        this.numbered = [shown, build, creator];
    }

    private zIndex(style: ComputedStyle): number {
        const value: CssValue | undefined = style.values["z-index"];
        return value !== undefined && value.kind === "number" ? value.value : 0;
    }

    private documentCounters(token?: BreakToken): Array<Counter> {
        // CSS Paged Media 3 §6.1: "as if the page-margin box were an element within the document at the start of the page,
        // inside the deepest element in the normal flow that spans the page break".
        let counters: CounterSet | undefined = this.setup.boxes.counterStart;
        if (token !== undefined) {
            const resumed: readonly [ElementBox, BoxNode | undefined] = this.setup.layout.resumedAt(token);
            const next: BoxNode | undefined = resumed[1];
            counters = next !== undefined && next.kind === "box" && next.counterStart !== undefined ? next.counterStart : resumed[0].counterState;
        }
        return (counters ?? []).map((counter: Counter): Counter => ({ ...counter }));
    }

    private assignments(fragment: BoxFragment, state: Pass): void {
        // CSS Content 3 §2.7.2: a named string is assigned where the box of its element is first created, and GCPM 3 §1.2.2
        // takes a running element from where it would have been; start asks whether nothing came before it on the page.
        const box: ElementBox = fragment.box;
        if (box.placement === "running") {
            if (box.runningName !== undefined) {
                state.running.assign(box.runningName, box, !state.seen);
            }
            return;
        }
        if (box.placement === "footnote" || box.placement === "page-float") {
            // GCPM 3 §2.2: the footnote element is in the footnote area, where its body is assigned; this is only its place. CSS
            // Page Floats 3 §2: the same holds for the float anchor of a page float, whose box is where the float is placed.
            return;
        }
        if (fragment.resumed !== true) {
            this.assign(box.namedStrings, state);
            if (!state.trial && this.setup.references.recording) {
                this.setup.references.recordPage(box, this.pageNumber(state));
            }
            const key: SourceElement | ElementBox = box.pseudoElement === undefined && box.element !== undefined ? box.element : box;
            if (!state.trial && !this.labelStrings.has(key) && this.setup.builder.stringLabels?.has(key) === true) {
                state.labels.push(key);
            }
        }
        for (const child of fragment.children ?? []) {
            if (child.kind === "box") {
                this.assignments(child, state);
                state.seen = state.seen || (child.box.placement !== "running" && child.box.placement !== "footnote" && child.box.placement !== "page-float");
                continue;
            }
            this.lineAssignments(child, state);
            for (const piece of child.pieces) {
                if (piece.kind === "box") {
                    this.assignments(piece, state);
                }
            }
            state.seen = state.seen || child.pieces.length > 0;
        }
        if (fragment.token === undefined || fragment.token.ended === true) {
            this.assign(box.trailingStrings, state);
        }
    }

    private pageNumber(state: Pass): number {
        for (let index: number = state.counters.length - 1; index >= 0; index--) {
            if (state.counters[index].name === PAGE) {
                return state.counters[index].value;
            }
        }
        return 0;
    }

    private lineAssignments(line: LineFragment, state: Pass): void {
        // The text of the document holds the strings of the elements without a box that come before it, at its start.
        const text: InlineText | undefined = line.sequence.text;
        if (text === undefined) {
            return;
        }
        let indexes: ReadonlyArray<number> | undefined = this.stringItems.get(line.sequence);
        if (indexes === undefined) {
            const found: Array<number> = [];
            for (const [index, item] of line.sequence.items.entries()) {
                if (item.kind === "text" && item.node.kind === "text" && item.node.namedStrings !== undefined) {
                    found.push(index);
                }
            }
            indexes = found;
            this.stringItems.set(line.sequence, indexes);
        }
        for (const index of indexes) {
            const position: number = text.starts[index];
            if (position >= line.start && (position < line.end || line.end === line.start)) {
                this.assign((line.sequence.items[index].node as TextSequence).namedStrings, state);
            }
        }
    }

    private assign(strings: ReadonlyArray<NamedString> | undefined, state: Pass): void {
        if (strings === undefined || state.assigned.has(strings)) {
            return;
        }
        state.assigned.add(strings);
        for (const [name, value] of strings) {
            state.strings.assign(name, value, !state.seen);
        }
    }

    private lay(root: ElementBox, name: string, side: "left" | "right", position: number, state: Pass, ended: boolean, token?: BreakToken): PageLayout {
        // GCPM 3 §3.2: the page groups of a page are known from the boxes laid out on it, and they can change the page area
        // through :nth(); the page is laid out again in the new area until the groups no longer change it.
        let groups: Array<ElementBox> = this.continuing(token);
        let canvas: PageCanvas = this.canvas(name, side, position, false, groups);
        let end: Candidate | undefined = this.ends.get(position);
        // A page laid out again decides its page floats again, from where the pages before it left them.
        const waiting: ReadonlyArray<readonly [ElementBox, number]> = [...this.waiting];
        const floated: ReadonlyArray<ElementBox> = [...this.floated];
        const decided: ReadonlyArray<ElementBox> = [...this.decided];
        const snaps: ReadonlyMap<ElementBox, number> = this.setup.layout.snapState();
        const restore: () => void = (): void => {
            this.waiting = [...waiting];
            this.setup.layout.restoreSnaps(snaps);
            this.floated.clear();
            this.decided.clear();
            floated.forEach((box: ElementBox) => this.floated.add(box));
            decided.forEach((box: ElementBox) => this.decided.add(box));
        };
        let laid: Laid = this.laid(root, canvas, ended, token, end);
        const tried: Array<Rectangle> = [canvas.pageArea];
        const filled: Set<string> = new Set<string>();
        let previous: Candidate | undefined;
        for (;;) {
            const content: BoxFragment | undefined = laid.content;
            const found: Array<ElementBox> = [];
            if (content !== undefined) {
                this.groupsIn(content, found);
            } else {
                found.push(...groups);
            }
            let again: boolean = false;
            if (found.length !== groups.length || found.some((box: ElementBox, index: number) => box !== groups[index])) {
                const next: PageCanvas = this.canvas(name, side, position, false, found);
                // The layout depends only on the page area, so an area laid out before means that the groups cycle, which
                // GCPM 3 does not resolve: the page keeps the area it was last laid out in.
                if (!this.sameArea(next.pageArea, canvas.pageArea) && tried.some((area: Rectangle) => this.sameArea(area, next.pageArea))) {
                    break;
                }
                again = !this.sameArea(next.pageArea, canvas.pageArea);
                groups = found;
                canvas = next;
                if (again) {
                    tried.push(canvas.pageArea);
                }
            }
            const filling: readonly [string, Map<InlineSequence, Array<readonly [[TextSequence, string], string]>>] | undefined = content === undefined ? undefined
                : this.fillStrings(content, state, laid.floats ?? []);
            if (filling !== undefined) {
                // Texts whose values move the content that assigns them, back and forth, end the page at the earlier break.
                const layout: BlockLayout = this.setup.layout;
                const earlier: Candidate | undefined = filled.has(filling[0])
                    ? layout.earlierOf(layout.pageBreak, previous, end) ?? layout.earlierOf(layout.pageEarlier, undefined, end) : undefined;
                if (earlier !== undefined) {
                    end = earlier;
                    filled.clear();
                }
                if (earlier !== undefined || !filled.has(filling[0])) {
                    filled.add(filling[0]);
                    this.renew(filling[1]);
                    again = true;
                } else if (state.painting) {
                    this.diagnostics.push("Page " + position + " shows wrong string() values: each value moves the element that sets it. Allow a line break before it.");
                }
            }
            if (!again) {
                break;
            }
            previous = this.setup.layout.pageBreak;
            restore();
            laid = this.laid(root, canvas, ended, token, end);
        }
        this.count(groups);
        if (laid.carry === undefined) {
            delete this.nextCarry;
        } else {
            this.nextCarry = laid.carry;
        }
        const page: PageLayout = { canvas };
        if (laid.content !== undefined) {
            page.content = laid.content;
        }
        if (laid.footnotes !== undefined) {
            page.footnotes = laid.footnotes;
        }
        if (laid.floats !== undefined && laid.floats.length > 0) {
            page.floats = laid.floats;
        }
        return page;
    }

    private laid(root: ElementBox, canvas: PageCanvas, ended: boolean, token?: BreakToken, end?: Candidate): Laid {
        const area: Rectangle = canvas.pageArea;
        const inline: number = this.horizontal ? area.width : area.height;
        const extent: number = this.horizontal ? area.height : area.width;
        const position: number = canvas.context.position;
        const layout: BlockLayout = this.setup.layout;
        const frame: number = layout.frameOf(root.style);
        this.whole = [inline, extent];
        // CSS Fragmentation 4 §3.1: recto is the second page of a spread, so a spread break follows it.
        layout.endsSpread = canvas.context.side === this.setup.recto;
        // CSS Page Floats 3 §8: page floats are placed one at a time in document order, waiting ones first, each against the page area; one goes
        // to the next page if it does not fit, or if its anchor or that of a float before it would leave the page.
        let placed: Array<StackedFloat> = this.dueFloats(position, inline, extent, frame);
        let laid: Laid = this.inArea(root, canvas, ended, placed, token, end);
        const own: Array<ElementBox> = [];
        const looked: Set<ElementBox> = new Set<ElementBox>();
        for (;;) {
            // §3.2: a box with a snap value floats only if it naturally appears near enough to an edge of the page area, which the
            // layout with the floats placed so far shows.
            const free: FloatArea = layout.floatStack.arrange(placed, inline, extent);
            const place: SnapPlace | undefined = laid.content === undefined ? undefined
                : layout.snapPlaces(laid.content, false, [], free.inlineStart, free.blockStart).find((entry: SnapPlace) => !looked.has(entry.box));
            if (place !== undefined) {
                looked.add(place.box);
                const side: number | undefined = layout.snapSide(place, inline, extent, frame);
                if (side !== undefined) {
                    layout.snap(place.box, side);
                    laid = this.inArea(root, canvas, ended, placed, token, end);
                }
                continue;
            }
            const anchor: ElementBox | undefined = this.floatAnchors(laid, placed).find((box: ElementBox) => !this.decided.has(box));
            if (anchor === undefined) {
                break;
            }
            this.decided.add(anchor);
            const target: number = this.target(anchor, position);
            if (this.floated.has(anchor)) {
                continue;
            }
            this.floated.add(anchor);
            if (target > position) {
                this.waiting.push([anchor, target]);
                continue;
            }
            const candidate: StackedFloat = layout.pageFloat(anchor, inline, extent, frame);
            const trial: Array<StackedFloat> = [...placed, candidate];
            if (placed.length > 0 && !layout.floatStack.arrange(trial, inline, extent).fits) {
                this.waiting.push([anchor, position + 1]);
                continue;
            }
            const left: ElementBox | undefined = layout.stackFollowers(trial, candidate, inline, extent, frame);
            const again: Laid = this.inArea(root, canvas, ended, trial, token, end);
            const held: Array<ElementBox> = this.floatAnchors(again, trial);
            if ([...own, anchor].every((box: ElementBox) => held.includes(box))) {
                placed = trial;
                laid = again;
                own.push(anchor);
                if (left !== undefined) {
                    this.waiting.push([left, position + 1]);
                }
            } else {
                this.waiting.push([anchor, position + 1]);
            }
        }
        // GCPM 3 §2.4.1: the footnote area touches the bottom of the page area, so the block-end page floats stand above it.
        const notes: number = laid.footnotes === undefined ? 0 : extent - laid.footnotes.block + this.sum(laid.footnotes.marginBefore);
        const free: FloatArea = layout.floatStack.arrange(placed, inline, extent - notes);
        if (laid.content !== undefined) {
            laid.content.inline += free.inlineStart;
            laid.content.block += free.blockStart;
        }
        laid.floats = placed.map((float: StackedFloat) => float.fragment);
        return laid;
    }

    private dueFloats(position: number, inline: number, extent: number, frame: number): Array<StackedFloat> {
        // CSS Page Floats 3 §5.1 and §8: the floats that wait for this page, deferred or without room before, and those that the layout
        // before put on this page although their anchors come later.
        const due: Array<ElementBox> = [];
        for (const box of this.setup.floats.planned(position)) {
            if (!this.floated.has(box)) {
                this.floated.add(box);
                due.push(box);
            }
        }
        const later: Array<readonly [ElementBox, number]> = [];
        for (const entry of this.waiting) {
            if (entry[1] <= position) {
                due.push(entry[0]);
            } else {
                later.push(entry);
            }
        }
        this.waiting = later;
        const layout: BlockLayout = this.setup.layout;
        const placed: Array<StackedFloat> = [];
        for (const box of this.inOrder(due)) {
            const candidate: StackedFloat = layout.pageFloat(box, inline, extent, frame);
            // §10: all content is displayed, so a float that no page has room for goes on a page where it is the first.
            if (placed.length === 0 || layout.floatStack.arrange([...placed, candidate], inline, extent).fits) {
                placed.push(candidate);
                const left: ElementBox | undefined = layout.stackFollowers(placed, candidate, inline, extent, frame);
                if (left !== undefined) {
                    this.waiting.push([left, position + 1]);
                }
            } else {
                this.waiting.push([box, position + 1]);
            }
        }
        return placed;
    }

    private target(box: ElementBox, position: number): number {
        // CSS Page Floats 3 §5.1: the initial float reference is the page of the anchor, or the one float-defer counts to from it or
        // from the last page, which the layout before gives.
        const defer: CssValue | undefined = box.style.values["float-defer"];
        const target: number = this.setup.layout.floatStack.target(defer, position, this.setup.floats.last());
        if (defer !== undefined && !(defer.kind === "ident" && defer.lower === "none") && !(defer.kind === "number" && defer.value === 0)) {
            this.setup.floats.record(box, target);
        }
        return target;
    }

    private floatAnchors(laid: Laid, placed: ReadonlyArray<StackedFloat>): Array<ElementBox> {
        const layout: BlockLayout = this.setup.layout;
        const found: Array<ElementBox> = [];
        for (const fragment of [laid.content, laid.footnotes, ...placed.map((float: StackedFloat) => float.fragment)]) {
            if (fragment !== undefined) {
                layout.anchorsIn(fragment, false, found);
            }
        }
        return this.inOrder(found);
    }

    private inArea(root: ElementBox, canvas: PageCanvas, ended: boolean, floats: ReadonlyArray<StackedFloat>, token?: BreakToken, end?: Candidate): Laid {
        // The content goes in the part of the page area that the page floats leave, and the footnote area spans the page area below it.
        const area: Rectangle = canvas.pageArea;
        const inline: number = this.horizontal ? area.width : area.height;
        const extent: number = this.horizontal ? area.height : area.width;
        const layout: BlockLayout = this.setup.layout;
        const free: FloatArea = layout.floatStack.arrange(floats, inline, extent);
        const across: number = free.inlineSize;
        const room: number = free.blockSize;
        const others: ReadonlyArray<BoxFragment> = floats.map((float: StackedFloat) => float.fragment);
        this.origin = [free.inlineStart, free.blockStart];
        this.first = canvas.context.position === 1;
        // CSS Conditional 5 §5.1: a size query container builds its contents during the layout, so the first footnote of the
        // document can appear only now, and the page is then laid out again with its area.
        const plain: BoxFragment | undefined = ended || this.setup.builder.footnotes ? undefined : this.content(root, across, room, NO_CALLS, token, end);
        if (!this.setup.builder.footnotes) {
            return plain === undefined ? {} : { content: plain };
        }
        const style: ComputedStyle = this.setup.canvases.footnoteStyle(canvas, this.setup.root, this.setup.viewport);
        // GCPM 3 §2.4.2: max-height limits the area "unless the page contains only footnotes"; the room the page gives the
        // area is the limit, so the area itself is laid out without it.
        const limit: number = Math.min(room, layout.footnoteLimit(style, inline, extent));
        const unlimited: ComputedStyle = { ...style, values: Object.assign(Object.create(style.values) as Record<string, CssValue>, { "max-block-size": NONE }) };
        const carry: Carry | undefined = this.carry;
        if (ended) {
            return this.result(undefined, carry === undefined ? undefined : this.place(unlimited, carry, [], inline, extent, room), extent);
        }
        let placed: Placed | undefined;
        let reserve: number = 0;
        if (carry !== undefined) {
            // XSL 1.1 §6.12.3: the rest of a footnote body goes on the next pages "before any other content is placed".
            placed = this.place(unlimited, carry, [], inline, extent, limit);
            if (this.bodiesGoOn(placed.carry) && limit >= room) {
                return this.result(undefined, placed, extent);
            }
            reserve = placed.extent;
        }
        const pushed: Set<ElementBox> = new Set<ElementBox>();
        let content: BoxFragment = this.content(root, across, room - reserve, pushed, token, end);
        // §2.4.2: "it is undesirable for a page to consist only of footnotes", which max-height prevents by keeping room for
        // the content; on the page where the content ends no content needs it, so the area takes the room the content leaves.
        const cap: number = content.token === undefined || content.token.ended === true ? room : limit;
        if (this.bodiesGoOn(placed?.carry) && cap > limit) {
            placed = this.place(unlimited, carry, [], inline, extent, room - this.used(content));
        }
        if (placed !== undefined && this.bodiesGoOn(placed.carry)) {
            // Footnotes keep their order, so those called on a page that still continues earlier ones start on a later page.
            return this.result(content, this.deferring(placed, this.calls(content, placed.fragment, others), style, inline), extent);
        }
        const accepted: Array<ElementBox> = [];
        for (;;) {
            const anchors: Array<ElementBox> = this.calls(content, placed?.fragment, others);
            if (anchors.length <= accepted.length) {
                break;
            }
            const next: ElementBox = anchors[accepted.length];
            const left: number = Math.min(cap, room - this.used(content));
            // GCPM 3 §2.2: the body goes in the footnote area of the page of its call, in the room the content leaves or in
            // the room it leaves once laid out again above a larger area.
            const trial: Placed = this.place(unlimited, carry, [...accepted, next], inline, extent, left);
            if (!this.bodiesGoOn(trial.carry) && trial.fits) {
                accepted.push(next);
                placed = trial;
                continue;
            }
            const whole: Placed = this.place(unlimited, carry, [...accepted, next], inline, extent, cap);
            if (!this.bodiesGoOn(whole.carry) && whole.fits) {
                const above: BoxFragment = this.content(root, across, room - whole.extent, pushed, token, end);
                if (this.calls(above, whole.fragment, others)[accepted.length] === next) {
                    accepted.push(next);
                    placed = whole;
                    reserve = whole.extent;
                    content = above;
                    continue;
                }
            }
            // §2.8: with line or block the call goes to the next page with its body, unless nothing comes before it here.
            const policy: CssValue | undefined = next.style.values["footnote-policy"];
            if (policy !== undefined && policy.kind === "ident" && policy.lower !== "auto" && !pushed.has(next)) {
                pushed.add(next);
                content = this.content(root, across, room - reserve, pushed, token, end);
                continue;
            }
            // With auto, XSL 1.1 §6.12.3: a body starts on the page of its call or a later one, and goes on in the next pages.
            const rest: ReadonlyArray<ElementBox> = anchors.slice(accepted.length);
            const split: Placed = this.place(unlimited, carry, [...accepted, ...rest], inline, extent, left);
            if (split.fits) {
                placed = split;
            } else if (placed === undefined) {
                const waiting: Carry | undefined = this.deferred(undefined, rest, style, inline);
                return waiting === undefined ? { content } : { content, carry: waiting };
            } else {
                placed = this.deferring(placed, rest, style, inline);
            }
            break;
        }
        if (placed !== undefined && Math.abs(placed.extent - reserve) > TOLERANCE) {
            // The boxes that break at the end of the content reach the area, which the room left gives exactly.
            const fitted: BoxFragment = this.content(root, across, room - placed.extent, pushed, token, end);
            const before: ReadonlyArray<ElementBox> = this.anchors(content);
            const after: ReadonlyArray<ElementBox> = this.anchors(fitted);
            if (before.length === after.length && before.every((box: ElementBox, index: number) => box === after[index])) {
                content = fitted;
            }
        }
        return this.result(content, placed, extent);
    }

    private result(content: BoxFragment | undefined, placed: Placed | undefined, extent: number): Laid {
        // GCPM 3 §2.4.1: "The bottom margin edge of the footnote area is positioned so that it touches the bottom of the page area."
        const laid: Laid = {};
        if (content !== undefined) {
            laid.content = content;
        }
        if (placed !== undefined) {
            placed.fragment.block = extent - placed.extent + this.sum(placed.fragment.marginBefore);
            laid.footnotes = placed.fragment;
            if (placed.carry !== undefined) {
                laid.carry = placed.carry;
            }
        }
        return laid;
    }

    private place(style: ComputedStyle, carry: Carry | undefined, bodies: ReadonlyArray<ElementBox>, inline: number, extent: number, space: number): Placed {
        const nodes: Array<ElementBox> = [...(carry?.nodes ?? []), ...this.nodes(bodies, style, inline)];
        const area: ElementBox = {
            kind: "box", style, display: AREA_DISPLAY, placement: "in-flow", replaced: false, hasStartEdge: true, hasEndEdge: true, usedPage: "", startPage: "", endPage: "",
            children: nodes
        };
        // The area of each page is a box of its own, which only resumes the footnote that the area of the page before broke.
        const previous: BreakToken | undefined = carry?.token;
        let incoming: BreakToken | undefined;
        if (previous !== undefined && (previous.inner !== undefined || previous.parallel !== undefined || previous.positioned !== undefined)) {
            incoming = { box: previous.box, consumed: 0, child: 0, sequence: 0 };
            if (previous.inner !== undefined) {
                incoming.inner = previous.inner;
            }
            if (previous.parallel !== undefined) {
                incoming.parallel = previous.parallel;
            }
            if (previous.positioned !== undefined) {
                incoming.positioned = previous.positioned;
            }
        }
        const fragment: BoxFragment = this.setup.layout.footnoteArea(area, inline, extent, space, incoming);
        const size: number = this.sum(fragment.marginBefore) + fragment.blockSize + this.sum(fragment.marginAfter);
        const placed: Placed = { fragment, extent: size, fits: size <= space + TOLERANCE };
        const token: BreakToken | undefined = fragment.token;
        const rest: ReadonlyArray<ElementBox> = token === undefined ? [] : nodes.slice(token.child);
        if (token !== undefined && (rest.length > 0 || token.parallel !== undefined || token.positioned !== undefined)) {
            placed.carry = { nodes: rest, token };
        }
        return placed;
    }

    private bodiesGoOn(carry: Carry | undefined): boolean {
        // XSL 1.1 §6.12.3 puts the rest of a footnote body first on the next page; a carry that holds only positioned boxes overflowing the area
        // (CSS Fragmentation 4 §5.5) goes on with it without taking that room.
        return carry !== undefined && (carry.nodes.length > 0 || carry.token?.parallel !== undefined);
    }

    private deferring(placed: Placed, bodies: ReadonlyArray<ElementBox>, style: ComputedStyle, inline: number): Placed {
        const result: Placed = { fragment: placed.fragment, extent: placed.extent, fits: placed.fits };
        const carry: Carry | undefined = this.deferred(placed.carry, bodies, style, inline);
        if (carry !== undefined) {
            result.carry = carry;
        }
        return result;
    }

    private deferred(carry: Carry | undefined, bodies: ReadonlyArray<ElementBox>, style: ComputedStyle, inline: number): Carry | undefined {
        const nodes: ReadonlyArray<ElementBox> = this.nodes(bodies, style, inline);
        if (nodes.length === 0) {
            return carry;
        }
        return carry === undefined ? { nodes } : { ...carry, nodes: [...carry.nodes, ...nodes] };
    }

    private nodes(bodies: ReadonlyArray<ElementBox>, style: ComputedStyle, inline: number): ReadonlyArray<ElementBox> {
        // GCPM 3 §2.3: footnote-display places a footnote in the area "as a block element" or "as an inline element"; with
        // compact "the user agent determines" it, and "If two or more footnotes could fit on the same line" they are inline.
        if (bodies.length === 0) {
            return [];
        }
        for (const [kept, keptStyle, nodes] of this.built) {
            if (keptStyle === style && kept.length === bodies.length && kept.every((body: ElementBox, index: number) => body === bodies[index])) {
                return nodes;
            }
        }
        const kinds: Array<string> = bodies.map((body: ElementBox): string => {
            const value: CssValue | undefined = body.style.values["footnote-display"];
            return value !== undefined && value.kind === "ident" ? value.lower : "block";
        });
        const line: number = kinds.includes("compact") ? this.setup.layout.lineSize(style, inline) : 0;
        const widths: Array<number> = bodies.map((body: ElementBox, index: number): number => kinds[index] === "compact" ? this.setup.layout.intrinsic(body)[1] : 0);
        const shares: (index: number, other: number) => boolean = (index: number, other: number): boolean => other >= 0 && other < bodies.length
            && kinds[other] !== "block" && widths[index] + (kinds[other] === "compact" ? widths[other] : 0) <= line + TOLERANCE;
        const nodes: Array<ElementBox> = [];
        let parts: Array<ElementBox> = [];
        let items: Array<InlineItem> = [];
        const flush: () => void = (): void => {
            if (items.length > 0) {
                nodes.push(this.shared(parts, items, style));
            }
            parts = [];
            items = [];
        };
        for (const [index, body] of bodies.entries()) {
            const inlined: boolean = kinds[index] === "inline" || (kinds[index] === "compact" && (shares(index, index - 1) || shares(index, index + 1)));
            if (!inlined) {
                flush();
                const block: ElementBox = { ...body, placement: "in-flow", startPage: "", endPage: "" };
                this.setup.layout.registerCopy(block, body);
                nodes.push(block);
                continue;
            }
            // CSS 2 §9.2.1.1: an inline box that holds block-level boxes is broken around them.
            const segments: Array<ReadonlyArray<InlineItem> | ElementBox> = [];
            if (body.inline !== undefined && !body.children.some((child: BoxNode) => this.isBlock(child))) {
                segments.push(body.inline[0].items);
            } else {
                for (const child of body.children) {
                    if (child.kind !== "box") {
                        continue;
                    }
                    if (!this.isBlock(child)) {
                        segments.push([{ kind: "out-of-flow", node: child }]);
                    } else if (child.element === undefined && child.inline?.length === 1 && !child.children.some((node: BoxNode) => this.isBlock(node))) {
                        segments.push(child.inline[0].items);
                    } else {
                        segments.push(child);
                    }
                }
            }
            const count: number = segments.filter((segment: ReadonlyArray<InlineItem> | ElementBox) => Array.isArray(segment)).length;
            let seen: number = 0;
            for (const segment of segments) {
                if (!Array.isArray(segment)) {
                    flush();
                    nodes.push(segment as ElementBox);
                    continue;
                }
                const part: ElementBox = {
                    ...body, display: INLINE_DISPLAY, placement: "in-flow", hasStartEdge: seen === 0, hasEndEdge: seen === count - 1, startPage: "", endPage: "", children: []
                };
                seen++;
                this.setup.layout.registerCopy(part, body);
                parts.push(part);
                items.push({ kind: "open", node: part }, ...(segment as ReadonlyArray<InlineItem>), { kind: "close", node: part });
            }
        }
        flush();
        this.built.push([bodies, style, nodes]);
        return nodes;
    }

    private shared(parts: ReadonlyArray<ElementBox>, items: Array<InlineItem>, style: ComputedStyle): ElementBox {
        // The inline footnotes of a page share the lines of an anonymous block box, whose text is prepared for them.
        const anonymous: ComputedStyle = { values: style.inherited, inherited: style.inherited, custom: style.custom };
        if (style.zoom !== undefined) {
            anonymous.zoom = style.zoom;
        }
        const sequence: InlineSequence = { style: anonymous, items };
        this.setup.text.prepare([sequence]);
        return {
            kind: "box", style: anonymous, display: RUN_DISPLAY, placement: "in-flow", replaced: false, hasStartEdge: true, hasEndEdge: true, usedPage: "", startPage: "",
            endPage: "", children: [...parts], inline: [sequence]
        };
    }

    private isBlock(node: BoxNode): boolean {
        return node.kind === "box" && node.placement === "in-flow" && node.display.outer === "block";
    }

    private calls(content: BoxFragment, area?: BoxFragment, floats?: ReadonlyArray<BoxFragment>): Array<ElementBox> {
        // GCPM 3 §2.2: any element with float: footnote is a footnote, so the calls in the footnote bodies and in the page floats on
        // the page add theirs after the calls of the content.
        const found: Array<ElementBox> = this.anchors(content);
        if (area !== undefined) {
            this.anchors(area, found);
        }
        for (const float of floats ?? []) {
            this.anchors(float, found);
        }
        // CSS Position 3 §3.1: the copies of the fixed boxes are placed once the page is laid out, and their first one is on the first page.
        for (const box of this.first ? this.setup.layout.fixedFootnotes(this.setup.boxes) : []) {
            if (!found.includes(box)) {
                found.push(box);
            }
        }
        // §2.2: "Footnote elements from a given page are placed in the footnote area of that page in document order."
        return this.inOrder(found);
    }

    private inOrder(boxes: Array<ElementBox>): Array<ElementBox> {
        const layout: BlockLayout = this.setup.layout;
        const known: Map<ElementBox, number> | undefined = this.order;
        // A size query container built since the boxes were numbered holds boxes that have no number yet.
        if (known === undefined || boxes.some((box: ElementBox) => !known.has(box) && !known.has(layout.snapOrigin(box)))) {
            this.order = new Map<ElementBox, number>();
            this.number(this.setup.boxes, this.order);
        }
        const order: Map<ElementBox, number> = this.order as Map<ElementBox, number>;
        const at: (box: ElementBox) => number = (box: ElementBox): number => order.get(box) ?? order.get(layout.snapOrigin(box)) ?? 0;
        return boxes.sort((first: ElementBox, second: ElementBox) => at(first) - at(second));
    }

    private number(box: ElementBox, order: Map<ElementBox, number>): void {
        for (const child of box.children) {
            if (child.kind === "box") {
                if (child.placement === "footnote" || child.placement === "page-float" || this.setup.layout.isSnap(child)) {
                    order.set(child, order.size);
                }
                this.number(child, order);
            }
        }
    }

    private anchors(fragment: BoxFragment, found: Array<ElementBox> = []): Array<ElementBox> {
        // The calls laid out on the page, in the order of their places.
        for (const child of fragment.children ?? []) {
            for (const piece of child.kind === "line" ? child.pieces : [child]) {
                if (piece.kind !== "box") {
                    continue;
                }
                if (piece.box.placement === "running") {
                    // GCPM 3 §1.2.1: a running element is "removed from the normal flow", and a footnote in it leaves its
                    // body where the element would have been, once, whatever the page-margin boxes repeat.
                    this.inside(piece.box, found);
                } else if (piece.box.placement !== "footnote") {
                    this.anchors(piece, found);
                } else if (!found.includes(piece.box)) {
                    found.push(piece.box);
                }
            }
        }
        return found;
    }

    private inside(box: ElementBox, found: Array<ElementBox>): void {
        for (const child of box.children) {
            if (child.kind !== "box") {
                continue;
            }
            if (child.placement !== "footnote") {
                this.inside(child, found);
            } else if (!found.includes(child)) {
                found.push(child);
            }
        }
    }

    private used(fragment: BoxFragment): number {
        // CSS Fragmentation 4 §5.3: a box that breaks fills the fragmentainer, so the room its content leaves is measured on
        // what it holds.
        return fragment.block + this.reach(fragment);
    }

    private reach(fragment: BoxFragment): number {
        if (fragment.token === undefined || fragment.token.ended === true) {
            return fragment.blockSize;
        }
        const start: number = (fragment.border?.[BoxSizes.BLOCK_START] ?? 0) + (fragment.padding?.[BoxSizes.BLOCK_START] ?? 0);
        let bottom: number = 0;
        for (const child of fragment.children ?? []) {
            bottom = Math.max(bottom, child.block + (child.kind === "line" ? child.blockSize : this.reach(child)));
        }
        return start + bottom;
    }

    private sum(margins?: Margins): number {
        return margins === undefined ? 0 : margins[0] + margins[1];
    }

    private fillStrings(content: BoxFragment, state: Pass, floats: ReadonlyArray<BoxFragment>): readonly [string, Map<InlineSequence, Array<readonly [[TextSequence, string], string]>>] | undefined {
        const named: Map<readonly [string, string], [TextSequence, string]> = this.setup.builder.namedTexts;
        if (named.size === 0) {
            return undefined;
        }
        const found: Map<readonly [string, string], InlineSequence> = new Map<readonly [string, string], InlineSequence>();
        this.namedTexts(content, found);
        for (const float of floats) {
            this.namedTexts(float, found);
        }
        if (found.size === 0) {
            return undefined;
        }
        // §2.7.2: first, last and first-except read assignments that can come after the text on its page, so the whole page
        // is laid out before its texts are known.
        const strings: NamedValues<string> = state.strings.copy();
        const trial: Pass = {
            ...state, strings, running: new NamedValues<ElementBox>(), assigned: new WeakSet<ReadonlyArray<NamedString>>(), seen: false, trial: true, labels: []
        };
        // "The entry value for a page is the assignment in effect at the end of the previous page", so the pages held before this one, which
        // positioned boxes may still reach (CSS Fragmentation 4 §5.5), give theirs first.
        for (const [held] of this.unfinished) {
            strings.nextPage();
            trial.seen = false;
            this.pageAssignments(held, trial);
        }
        strings.nextPage();
        trial.seen = false;
        this.assignments(content, trial);
        for (const float of floats) {
            this.assignments(float, trial);
        }
        const values: Array<string> = [];
        const changed: Map<InlineSequence, Array<readonly [[TextSequence, string], string]>> = new Map<InlineSequence, Array<readonly [[TextSequence, string], string]>>();
        for (const [call, sequence] of found) {
            const entry: [TextSequence, string] | undefined = named.get(call);
            // The value that the held pages give once they are final, which an earlier layout found.
            const corrected: ReadonlyArray<string> | undefined = entry === undefined || this.unfinished.length === 0 ? undefined : this.heldStrings.get(entry[0]);
            const value: string = corrected?.[corrected.length - 1] ?? strings.value(call[0], call[1]) ?? "";
            values.push(value);
            if (entry === undefined || entry[1] === value) {
                continue;
            }
            const nodes: Array<readonly [[TextSequence, string], string]> | undefined = changed.get(sequence);
            if (nodes === undefined) {
                changed.set(sequence, [[entry, value]]);
            } else {
                nodes.push([entry, value]);
            }
        }
        return changed.size === 0 ? undefined : [JSON.stringify(values), changed];
    }

    private fillRunning(box: ElementBox, strings: NamedValues<string>): void {
        // GCPM 3 §1.2.2: element() places the running element in a page-margin box, so its string() texts are those of that page.
        if (this.setup.builder.namedTexts.size === 0) {
            return;
        }
        const changed: Map<InlineSequence, Array<readonly [[TextSequence, string], string]>> = new Map<InlineSequence, Array<readonly [[TextSequence, string], string]>>();
        this.runningTexts(box, strings, changed);
        this.renew(changed);
    }

    private runningTexts(box: ElementBox, strings: NamedValues<string>, changed: Map<InlineSequence, Array<readonly [[TextSequence, string], string]>>): void {
        const named: Map<readonly [string, string], [TextSequence, string]> = this.setup.builder.namedTexts;
        for (const sequence of box.inline ?? []) {
            for (const item of sequence.items) {
                const call: readonly [string, string] | undefined = item.kind === "text" && item.node.kind === "text" ? item.node.named : undefined;
                const entry: [TextSequence, string] | undefined = call === undefined ? undefined : named.get(call);
                const value: string = call === undefined ? "" : strings.value(call[0], call[1]) ?? "";
                if (entry === undefined || entry[1] === value) {
                    continue;
                }
                const nodes: Array<readonly [[TextSequence, string], string]> | undefined = changed.get(sequence);
                if (nodes === undefined) {
                    changed.set(sequence, [[entry, value]]);
                } else {
                    nodes.push([entry, value]);
                }
            }
        }
        for (const child of box.children) {
            if (child.kind === "box") {
                this.runningTexts(child, strings, changed);
            }
        }
    }

    private renew(changed: ReadonlyMap<InlineSequence, ReadonlyArray<readonly [[TextSequence, string], string]>>): void {
        for (const [sequence, nodes] of changed) {
            this.setup.letters.undo(sequence);
            for (const [entry, value] of nodes) {
                entry[0].text = value;
                entry[1] = value;
            }
            this.setup.whiteSpace.again(sequence);
            this.setup.text.prepare([sequence, ...this.setup.letters.again(sequence)]);
            this.stringItems.delete(sequence);
        }
        if (changed.size > 0) {
            this.setup.layout.tables.forget();
            this.setup.builder.resetStrings();
        }
    }

    private namedTexts(fragment: BoxFragment, found: Map<readonly [string, string], InlineSequence>): void {
        // A sequence whose only text is still empty has no lines to place its texts by, so they take the page that holds
        // the whole box.
        const box: ElementBox = fragment.box;
        if (box.placement === "running" || box.placement === "footnote" || box.placement === "page-float") {
            return;
        }
        for (const sequence of box.inline ?? []) {
            const indexes: Array<number> = [];
            for (const [index, item] of sequence.items.entries()) {
                if (item.kind === "text" && item.node.kind === "text" && item.node.named !== undefined) {
                    indexes.push(index);
                }
            }
            if (indexes.length === 0) {
                continue;
            }
            let lined: boolean = false;
            for (const child of fragment.children ?? []) {
                if (child.kind !== "line" || (child.sequence !== sequence && child.sequence !== sequence.firstLine)) {
                    continue;
                }
                lined = true;
                const text: InlineText = child.sequence.text as InlineText;
                for (const index of indexes) {
                    const position: number = text.starts[index];
                    const empty: boolean = text.starts[index + 1] === position;
                    if (position >= child.start && (position < child.end || child.end === child.start || (empty && position === child.end))) {
                        found.set((sequence.items[index].node as TextSequence).named as readonly [string, string], sequence);
                    }
                }
            }
            if (!lined && fragment.resumed !== true && (fragment.token === undefined || fragment.token.ended === true)) {
                for (const index of indexes) {
                    found.set((sequence.items[index].node as TextSequence).named as readonly [string, string], sequence);
                }
            }
        }
        for (const child of fragment.children ?? []) {
            for (const piece of child.kind === "line" ? child.pieces : [child]) {
                if (piece.kind === "box") {
                    this.namedTexts(piece, found);
                }
            }
        }
    }

    private sameArea(first: Rectangle, second: Rectangle): boolean {
        return first.width === second.width && first.height === second.height;
    }

    private blank(side: "left" | "right", position: number, token: BreakToken): PageLayout {
        // GCPM 3 §3.2: a box the break goes through has not ended, so the page is one of its group; CSS Paged Media 3 §4.2:
        // a page type is "generated by the page property" of its content, and a blank page has none, so it has no name.
        const groups: Array<ElementBox> = this.continuing(token);
        const canvas: PageCanvas = this.canvas("", side, position, true, groups);
        this.count(groups);
        return { canvas };
    }

    private content(root: ElementBox, inline: number, extent: number, pushed: ReadonlySet<ElementBox>, token?: BreakToken, end?: Candidate): BoxFragment {
        const layout: BlockLayout = this.setup.layout;
        layout.pushCalls(pushed);
        const fragment: BoxFragment = layout.page(root, inline, extent, token, end, this.whole, this.origin);
        layout.pushCalls(NO_CALLS);
        return fragment;
    }

    private canvas(name: string, side: "left" | "right", position: number, blank: boolean, groups: ReadonlyArray<ElementBox>): PageCanvas {
        const pageGroups: Array<PageGroup> = groups.map((box: ElementBox): PageGroup => ({ name: box.usedPage, position: (this.groupPages.get(box) ?? 0) + 1 }));
        const context: PageContext = { first: position === 1, side, blank, position, groups: pageGroups };
        if (name.length > 0) {
            context.name = name;
        }
        return this.setup.canvases.build(context, this.setup.root, this.setup.viewport);
    }

    private continuing(token?: BreakToken): Array<ElementBox> {
        const boxes: Array<ElementBox> = [];
        for (let level: BreakToken | undefined = token; level !== undefined; level = level.inner) {
            if (this.isGroup(level.box)) {
                boxes.unshift(level.box);
            }
        }
        return boxes;
    }

    private groupsIn(fragment: BoxFragment, found: Array<ElementBox>): void {
        if (this.isGroup(fragment.box) && !found.includes(fragment.box)) {
            found.unshift(fragment.box);
        }
        for (const child of fragment.children ?? []) {
            for (const piece of child.kind === "line" ? child.pieces : [child]) {
                if (piece.kind === "box") {
                    this.groupsIn(piece, found);
                }
            }
        }
    }

    private isGroup(box: ElementBox): boolean {
        // GCPM 3 §3.2: "When the page property is applied to an element that also has a forced break property applied, a page
        // group is created", made of "all pages created by an instance of that element".
        const page: CssValue | undefined = box.style.values["page"];
        if (box.element === undefined || page === undefined || page.kind !== "ident" || page.lower === "auto") {
            return false;
        }
        const before: CssValue | undefined = box.style.values["break-before"];
        const after: CssValue | undefined = box.style.values["break-after"];
        return (before !== undefined && before.kind === "ident" && GROUP_BREAKS.has(before.lower)) || (after !== undefined && after.kind === "ident" && GROUP_BREAKS.has(after.lower));
    }

    private count(groups: ReadonlyArray<ElementBox>): void {
        for (const box of groups) {
            this.groupPages.set(box, (this.groupPages.get(box) ?? 0) + 1);
        }
    }

    private wantedSide(token: BreakToken): "left" | "right" | undefined {
        // CSS Fragmentation 4 §3.1: recto is the second page of a spread in the page progression and verso the first; the
        // first page of a document is a recto page (CSS Paged Media 3 §3.3).
        for (let level: BreakToken | undefined = token; level !== undefined; level = level.inner) {
            const forced: string | undefined = level.forced;
            if (forced === "left" || forced === "right") {
                return forced;
            }
            if (forced === "recto" || forced === "verso") {
                return forced === "recto" ? this.setup.recto : this.opposite(this.setup.recto);
            }
        }
        return undefined;
    }

    private opposite(side: "left" | "right"): "left" | "right" {
        return side === "left" ? "right" : "left";
    }

    private emit(page: PageLayout, later?: Omit<LaterMargins, "page" | "annotations" | "earlier">): void {
        const canvas: PageCanvas = page.canvas;
        const physical: Size = canvas.physical;
        const pdf: PdfPage = this.document.addPage(physical.width * POINTS_PER_PIXEL, physical.height * POINTS_PER_PIXEL);
        if (canvas.bleed !== 0 || canvas.cropMarks || canvas.crossMarks) {
            pdf.setBox("TrimBox", this.points(canvas.trimBox));
            pdf.setBox("BleedBox", this.points(canvas.bleedBox));
        }
        // CSS Page 3 §7.1.2: the page is laid out as it is and then displayed a quarter turn to the left or to the right.
        if (canvas.orientation !== "upright") {
            pdf.rotate(canvas.orientation === "rotate-right" ? 90 : 270);
        }
        this.painter.paint(page, pdf);
        if (later !== undefined) {
            this.later.push({ ...later, page: pdf.object, annotations: this.document.deferAnnotations(pdf), earlier: [...pdf.annotationObjects] });
        }
        this.document.finishPage(pdf);
    }

    private points(rectangle: Rectangle): PageRectangle {
        return {
            x: rectangle.x * POINTS_PER_PIXEL,
            y: rectangle.y * POINTS_PER_PIXEL,
            width: rectangle.width * POINTS_PER_PIXEL,
            height: rectangle.height * POINTS_PER_PIXEL
        };
    }
}
