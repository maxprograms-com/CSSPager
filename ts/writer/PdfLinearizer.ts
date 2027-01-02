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

import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { deflateSync, inflateSync } from "node:zlib";

interface PdfToken {
    kind: "delimiter" | "name" | "number" | "word";
    value: string;
    start: number;
    end: number;
}

interface PdfObject {
    number: number;
    offset: number;
    body: Buffer;
    references: ReadonlyArray<number>;
    tokens: ReadonlyArray<PdfToken>;
}

interface SourcePdf {
    objects: ReadonlyMap<number, PdfObject>;
    root: number;
    pagesRoot: number;
    pages: ReadonlyArray<number>;
    pageTrees: ReadonlySet<number>;
    identifier: string;
    openingPage: number;
    compressed: ReadonlySet<number>;
    info?: number;
}

interface Packed {
    source: SourcePdf;
    ordering: Ordering;
    containers: ReadonlyMap<number, ReadonlyArray<number>>;
}

type XrefRow = readonly [number, number, number];

interface XrefEntry {
    type: 0 | 1 | 2;
    generation: number;
    offset: number;
    container: number;
    index: number;
}

interface TrailerData {
    root: number;
    identifier: string;
    previous?: number;
    xrefStream?: number;
    encrypted: boolean;
    info?: number;
}

interface XrefSection {
    entries: ReadonlyMap<number, XrefEntry>;
    trailer: TrailerData;
}

interface Ordering {
    pages: ReadonlyArray<number>;
    part4: ReadonlyArray<number>;
    firstPage: ReadonlyArray<number>;
    pageGroups: ReadonlyArray<ReadonlyArray<number>>;
    shared: ReadonlyArray<number>;
    other: ReadonlyArray<number>;
    sharedIds: ReadonlyMap<number, number>;
    pageShared: ReadonlyMap<number, ReadonlyArray<number>>;
    hintGroups: ReadonlyArray<HintGroup>;
}

interface HintGroup {
    key: string;
    objects: ReadonlyArray<number>;
    kind: "generic" | "extended" | "embedded" | "thumbnail";
    pages?: ReadonlyArray<number>;
    pageGroups?: ReadonlyArray<ReadonlyArray<number>>;
    shared?: ReadonlyArray<number>;
}

interface PageHint {
    objectCount: number;
    length: number;
    contentOffset: number;
    contentLength: number;
    shared: ReadonlyArray<number>;
}

interface HintData {
    bytes: Buffer;
    sharedOffset: number;
    positions: ReadonlyMap<string, number>;
}

const HEADER: Buffer = Buffer.concat([Buffer.from("%PDF-2.0\n", "latin1"), Buffer.from([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A])]);
const OBJECT_MARKER: Buffer = Buffer.from("\nendobj", "latin1");
const STREAM: string = "stream";
const SPACE: number = 0x20;
const TAB: number = 0x09;
const LINE_FEED: number = 0x0A;
const FORM_FEED: number = 0x0C;
const CARRIAGE_RETURN: number = 0x0D;
const MAX_OFFSET: number = 4_294_967_295;
const OBJECT_STREAM_LIMIT: number = 100;
const PAGE_ATTRIBUTES: ReadonlyArray<string> = ["Resources", "MediaBox", "CropBox", "Rotate"];

class BitWriter {

    private readonly bytes: Array<number> = [];
    private used: number = 0;

    write(value: number, bits: number): void {
        if (!Number.isSafeInteger(value) || value < 0) {
            throw new Error("A hint table value is not a non-negative safe integer");
        }
        if (bits < 0 || bits > 32) {
            throw new Error("A hint table field has an invalid bit width");
        }
        if (bits === 0) {
            if (value !== 0) {
                throw new Error("A hint table value does not fit its field");
            }
            return;
        }
        if (value >= Math.pow(2, bits)) {
            throw new Error("A hint table value does not fit its field");
        }
        for (let bit: number = bits - 1; bit >= 0; bit--) {
            const set: boolean = Math.floor(value / Math.pow(2, bit)) % 2 === 1;
            if (this.used === 0) {
                this.bytes.push(0);
            }
            if (set) {
                this.bytes[this.bytes.length - 1] |= 1 << (7 - this.used);
            }
            this.used = (this.used + 1) % 8;
        }
    }

    align(): void {
        this.used = 0;
    }

    finish(): Buffer {
        return Buffer.from(this.bytes);
    }
}

export class PdfLinearizer {

    linearize(inputPath: string, outputPath: string): void {
        const packed: Packed = this.pack(this.read(readFileSync(inputPath)));
        const source: SourcePdf = packed.source;
        const ordering: Ordering = packed.ordering;
        const containers: ReadonlyMap<number, ReadonlyArray<number>> = packed.containers;
        const streams: boolean = containers.size > 0;
        const rendered: Map<number, Buffer> = new Map<number, Buffer>();
        const groupTwo: Array<number> = [];
        for (const group of ordering.pageGroups.slice(1)) {
            groupTwo.push(...group);
        }
        groupTwo.push(...ordering.shared, ...ordering.other);
        const groupOne: Array<number> = [...ordering.part4, ...ordering.firstPage];
        const mapping: Map<number, number> = new Map<number, number>();
        const reverse: Map<number, number> = new Map<number, number>();
        let next: number = 1;
        for (const old of groupTwo) {
            mapping.set(old, next);
            next++;
        }
        // Objects stored in object streams take the highest numbers of the main section (ISO 32000-2, F.3.1).
        const mainStreamNumber: number = streams ? next : 0;
        if (streams) {
            next++;
        }
        const members: Map<number, readonly [number, number]> = new Map<number, readonly [number, number]>();
        const memberOf: Set<number> = new Set<number>();
        for (const old of groupTwo) {
            const list: ReadonlyArray<number> | undefined = containers.get(old);
            if (list === undefined) {
                continue;
            }
            for (let index: number = 0; index < list.length; index++) {
                mapping.set(list[index], next);
                members.set(next, [mapping.get(old) as number, index]);
                memberOf.add(list[index]);
                next++;
            }
        }
        const linearNumber: number = next;
        next++;
        const firstStreamNumber: number = streams ? next : 0;
        if (streams) {
            next++;
        }
        for (const old of ordering.part4) {
            mapping.set(old, next);
            next++;
        }
        for (const old of ordering.firstPage) {
            mapping.set(old, next);
            next++;
        }
        const hintNumber: number = next;
        next++;
        // The hint stream may be numbered out of sequence (F.3.1), which keeps the objects of the first-page streams last in their section.
        const firstMembers: Map<number, readonly [number, number]> = new Map<number, readonly [number, number]>();
        for (const old of ordering.firstPage) {
            const list: ReadonlyArray<number> | undefined = containers.get(old);
            if (list === undefined) {
                continue;
            }
            for (let index: number = 0; index < list.length; index++) {
                mapping.set(list[index], next);
                firstMembers.set(next, [mapping.get(old) as number, index]);
                memberOf.add(list[index]);
                next++;
            }
        }
        const maximum: number = next - 1;
        const bodies: Map<number, Buffer> = new Map<number, Buffer>();
        for (const [old, object] of source.objects) {
            const number: number | undefined = mapping.get(old);
            if (number === undefined) {
                throw new Error("PDF object " + old + " has no linearized number");
            }
            reverse.set(number, old);
            if (containers.has(old)) {
                continue;
            }
            if (memberOf.has(old)) {
                bodies.set(old, this.renumber(object.body, mapping));
            } else {
                rendered.set(old, this.renderObject(number, object.body, mapping));
            }
        }
        for (const [container, list] of containers) {
            rendered.set(container, this.objectStream(mapping.get(container) as number, list, bodies, mapping));
        }
        const identifier: string = source.identifier;
        const rootNumber: number = mapping.get(source.root) as number;
        const infoNumber: number | undefined = source.info === undefined ? undefined : mapping.get(source.info);
        const firstTable: (offsets: ReadonlyMap<number, number>, mainOffset: number) => Buffer =
            (offsets: ReadonlyMap<number, number>, mainOffset: number): Buffer => {
                if (!streams) {
                    return this.firstXref(linearNumber, maximum, offsets, mainOffset, rootNumber, identifier, infoNumber);
                }
                const rows: Array<XrefRow> = [];
                for (let number: number = linearNumber; number <= maximum; number++) {
                    const location: readonly [number, number] | undefined = firstMembers.get(number);
                    rows.push(location === undefined ? [1, offsets.get(number) ?? 0, 0] : [2, location[0], location[1]]);
                }
                return this.xrefObject(firstStreamNumber, linearNumber, rows, maximum + 1,
                    " /Prev " + this.fixed(mainOffset) + " /Root " + this.fixed(rootNumber) + " 0 R /ID [" + identifier + "]"
                    + (infoNumber === undefined ? "" : " /Info " + this.fixed(infoNumber) + " 0 R"), "");
            };
        const mainTable: (offsets: ReadonlyMap<number, number>, mainOffset: number, firstOffset: number) => Buffer =
            (offsets: ReadonlyMap<number, number>, mainOffset: number, firstOffset: number): Buffer => {
                if (!streams) {
                    return this.mainXref(groupTwo, offsets, firstOffset);
                }
                const rows: Array<XrefRow> = new Array<XrefRow>(linearNumber);
                rows[0] = [0, 0, 65535];
                for (const old of groupTwo) {
                    rows[mapping.get(old) as number] = [1, offsets.get(old) ?? 0, 0];
                }
                rows[mainStreamNumber] = [1, mainOffset, 0];
                for (const [number, location] of members) {
                    rows[number] = [2, location[0], location[1]];
                }
                return this.xrefObject(mainStreamNumber, 0, rows, linearNumber, "",
                    "startxref\n" + this.fixed(firstOffset) + "\n%%EOF\n");
            };
        const preliminaryFirstXref: Buffer = firstTable(
            this.emptyMap([...groupOne.map((old: number): number => mapping.get(old) as number), linearNumber, firstStreamNumber, hintNumber]), 0
        );
        const preliminaryPart3Length: number = preliminaryFirstXref.length;
        const linearLength: number = this.linearObject(
            linearNumber, 0, 0, 0, 0, 0, 0, 0, source.pages.indexOf(source.openingPage)
        ).length;
        const logicalOffsets: Map<number, number> = new Map<number, number>();
        const preliminaryOffsets: Map<number, number> = new Map<number, number>();
        const linearOffset: number = HEADER.length;
        const firstXrefOffset: number = linearOffset + linearLength;
        const part4Offset: number = firstXrefOffset + preliminaryPart3Length;
        let logical: number = part4Offset;
        for (const old of ordering.part4) {
            const bytes: Buffer = rendered.get(old) as Buffer;
            logicalOffsets.set(old, logical);
            preliminaryOffsets.set(old, logical);
            logical += bytes.length;
        }
        const hintOffset: number = logical;
        for (const old of ordering.firstPage) {
            logicalOffsets.set(old, logical);
            logical += (rendered.get(old) as Buffer).length;
        }
        const part6EndLogical: number = logical;
        for (const old of groupTwo) {
            logicalOffsets.set(old, logical);
            logical += (rendered.get(old) as Buffer).length;
        }
        const hint: HintData = this.hints(source, ordering, rendered, mapping, logicalOffsets);
        const hintObject: Buffer = this.hintObject(hintNumber, hint);
        const hintLength: number = hintObject.length;
        const part6End: number = part6EndLogical + hintLength;
        const mainXrefOffset: number = logical + hintLength;
        // With a cross-reference stream /T is the offset of that stream object (Table F.1).
        const type: number = streams ? mainXrefOffset
            : mainXrefOffset + Buffer.byteLength("xref\n0 " + linearNumber + "\n", "latin1") - 1;
        const preliminaryMainXref: Buffer = mainTable(this.emptyMap(groupTwo), mainXrefOffset, 0);
        const fileLength: number = mainXrefOffset + preliminaryMainXref.length;
        if (fileLength > MAX_OFFSET) {
            throw new Error("The linearized PDF is too large for PDF linearization offsets");
        }
        const linear: Buffer = this.linearObject(
            linearNumber, fileLength, hintOffset, hintLength, mapping.get(source.openingPage) as number,
            part6End, source.pages.length, type, source.pages.indexOf(source.openingPage)
        );
        if (linear.length !== linearLength) {
            throw new Error("The linearization parameter dictionary changed size");
        }
        const actualOffsets: Map<number, number> = new Map<number, number>();
        for (const old of ordering.part4) {
            actualOffsets.set(old, preliminaryOffsets.get(old) as number);
        }
        for (const old of ordering.firstPage) {
            actualOffsets.set(old, (logicalOffsets.get(old) as number) + hintLength);
        }
        for (const old of groupTwo) {
            actualOffsets.set(old, (logicalOffsets.get(old) as number) + hintLength);
        }
        const mainXref: Buffer = mainTable(this.numericOffsets(actualOffsets, groupTwo), mainXrefOffset, firstXrefOffset);
        if (mainXref.length !== preliminaryMainXref.length) {
            throw new Error("The main cross-reference table changed size");
        }
        const firstXrefNumbers: Array<number> = [linearNumber, ...groupOne.map((old: number): number => mapping.get(old) as number), hintNumber];
        if (streams) {
            firstXrefNumbers.push(firstStreamNumber);
        }
        const firstXrefOffsets: Map<number, number> = new Map<number, number>();
        for (const number of firstXrefNumbers) {
            const offset: number = number === linearNumber ? linearOffset
                : number === hintNumber ? hintOffset
                    : number === firstStreamNumber ? firstXrefOffset
                        : actualOffsets.get(reverse.get(number) as number) as number;
            firstXrefOffsets.set(number, offset);
        }
        const firstXref: Buffer = firstTable(firstXrefOffsets, mainXrefOffset);
        if (firstXref.length !== preliminaryPart3Length) {
            throw new Error("The first-page cross-reference table changed size");
        }
        const pieces: Array<Buffer> = [HEADER, linear, firstXref];
        for (const old of ordering.part4) {
            pieces.push(rendered.get(old) as Buffer);
        }
        pieces.push(hintObject);
        for (const old of ordering.firstPage) {
            pieces.push(rendered.get(old) as Buffer);
        }
        for (const old of groupTwo) {
            pieces.push(rendered.get(old) as Buffer);
        }
        pieces.push(mainXref);
        const output: Buffer = Buffer.concat(pieces);
        this.verify(
            output, linearNumber, hintNumber, fileLength, hintOffset, hintLength,
            firstXrefOffset, mainXrefOffset, part6End, type, actualOffsets, mapping,
            streams ? firstStreamNumber + " 0 obj\n" : "xref\n", streams ? mainStreamNumber + " 0 obj\n" : "xref\n"
        );
        mkdirSync(dirname(outputPath), { recursive: true });
        // A write that stops halfway must not leave a broken file where an earlier PDF was.
        const partial: string = outputPath + "." + process.pid + ".lin";
        try {
            writeFileSync(partial, output);
            renameSync(partial, outputPath);
        } catch (error) {
            rmSync(partial, { force: true });
            throw error;
        }
    }

    private pack(source: SourcePdf): Packed {
        const ordering: Ordering = this.order(source);
        // F.3.1: the catalog and the page objects stay out of object streams; part 4 stays plain with them.
        const fixedObjects: Set<number> = new Set<number>([source.root, ...source.pages, ...source.pageTrees, ...ordering.part4]);
        const spans: Array<{ start: number; length: number; list: ReadonlyArray<number> }> = [];
        for (const group of ordering.hintGroups) {
            const lists: ReadonlyArray<ReadonlyArray<number>> = group.kind === "thumbnail"
                ? [...(group.pageGroups as ReadonlyArray<ReadonlyArray<number>>), group.shared as ReadonlyArray<number>]
                : [group.objects];
            for (const list of lists) {
                if (list.length === 0) {
                    continue;
                }
                const start: number = ordering.other.indexOf(list[0]);
                if (start >= 0 && list.every((number: number, index: number): boolean => ordering.other[start + index] === number)) {
                    spans.push({ start, length: list.length, list });
                } else {
                    for (const number of list) {
                        fixedObjects.add(number);
                    }
                }
            }
        }
        spans.sort((first: { start: number }, second: { start: number }): number => first.start - second.start);
        const eligible: (number: number) => boolean = (number: number): boolean => source.compressed.has(number) && !fixedObjects.has(number);
        const rest: ReadonlyArray<number> = [...ordering.firstPage, ...ordering.pageGroups.slice(1).flat(), ...ordering.shared, ...ordering.other];
        if (!rest.some(eligible)) {
            return { source, ordering, containers: new Map<number, ReadonlyArray<number>>() };
        }
        const containers: Map<number, ReadonlyArray<number>> = new Map<number, ReadonlyArray<number>>();
        const containerOf: Map<number, number> = new Map<number, number>();
        let identifier: number = 0;
        for (const number of source.objects.keys()) {
            identifier = Math.max(identifier, number);
        }
        const compact: (list: ReadonlyArray<number>) => Array<number> = (list: ReadonlyArray<number>): Array<number> => {
            const result: Array<number> = [];
            let chunk: Array<number> = [];
            let slot: number = -1;
            const close: () => void = (): void => {
                if (chunk.length === 0) {
                    return;
                }
                identifier++;
                containers.set(identifier, chunk);
                for (const member of chunk) {
                    containerOf.set(member, identifier);
                }
                result[slot] = identifier;
                chunk = [];
            };
            for (const number of list) {
                if (!eligible(number)) {
                    result.push(number);
                    continue;
                }
                if (chunk.length === 0) {
                    slot = result.length;
                    result.push(0);
                }
                chunk.push(number);
                if (chunk.length === OBJECT_STREAM_LIMIT) {
                    close();
                }
            }
            close();
            return result;
        };
        const replaced: Map<ReadonlyArray<number>, ReadonlyArray<number>> = new Map<ReadonlyArray<number>, ReadonlyArray<number>>();
        const other: Array<number> = [];
        let cursor: number = 0;
        for (const span of spans) {
            if (span.start < cursor) {
                throw new Error("Two hint groups overlap in the object order");
            }
            other.push(...compact(ordering.other.slice(cursor, span.start)));
            const list: Array<number> = compact(span.list);
            replaced.set(span.list, list);
            other.push(...list);
            cursor = span.start + span.length;
        }
        other.push(...compact(ordering.other.slice(cursor)));
        const firstPage: Array<number> = compact(ordering.firstPage);
        const pageGroups: Array<ReadonlyArray<number>> = [firstPage, ...ordering.pageGroups.slice(1).map(compact)];
        const shared: Array<number> = compact(ordering.shared);
        const hintGroups: Array<HintGroup> = ordering.hintGroups.map((group: HintGroup): HintGroup => {
            if (group.kind === "thumbnail") {
                const thumbnails: Array<ReadonlyArray<number>> = (group.pageGroups as ReadonlyArray<ReadonlyArray<number>>)
                    .map((list: ReadonlyArray<number>): ReadonlyArray<number> => replaced.get(list) ?? list);
                const thumbnailShared: ReadonlyArray<number> = replaced.get(group.shared as ReadonlyArray<number>) ?? group.shared as ReadonlyArray<number>;
                return { ...group, objects: [...thumbnails.flat(), ...thumbnailShared], pageGroups: thumbnails, shared: thumbnailShared };
            }
            return { ...group, objects: replaced.get(group.objects) ?? group.objects };
        });
        const firstLength: number = firstPage.length;
        const oldFirstLength: number = ordering.firstPage.length;
        const sharedIds: Map<number, number> = new Map<number, number>();
        for (let index: number = 0; index < firstLength; index++) {
            sharedIds.set(firstPage[index], index);
        }
        for (let index: number = 0; index < shared.length; index++) {
            sharedIds.set(shared[index], firstLength + index);
        }
        for (const [member, container] of containerOf) {
            const id: number | undefined = sharedIds.get(container);
            if (id !== undefined) {
                sharedIds.set(member, id);
            }
        }
        const pageShared: Map<number, ReadonlyArray<number>> = new Map<number, ReadonlyArray<number>>();
        for (const [page, ids] of ordering.pageShared) {
            const mapped: Set<number> = new Set<number>();
            for (const id of ids) {
                mapped.add(sharedIds.get(id < oldFirstLength ? ordering.firstPage[id] : ordering.shared[id - oldFirstLength]) as number);
            }
            pageShared.set(page, [...mapped].sort((first: number, second: number): number => first - second));
        }
        const objects: Map<number, PdfObject> = new Map<number, PdfObject>(source.objects);
        for (const [container, members] of containers) {
            const references: Set<number> = new Set<number>();
            for (const member of members) {
                for (const reference of (source.objects.get(member) as PdfObject).references) {
                    references.add(reference);
                }
            }
            objects.set(container, { number: container, offset: 0, body: Buffer.alloc(0), references: [...references], tokens: [] });
        }
        return {
            source: { ...source, objects },
            ordering: { ...ordering, firstPage, pageGroups, shared, other, sharedIds, pageShared, hintGroups },
            containers
        };
    }

    private read(bytes: Buffer): SourcePdf {
        const prefix: string = bytes.subarray(0, 1024).toString("latin1");
        if (!/^%PDF-2\.0\r?\n/.test(prefix)) {
            throw new Error("Input is not a PDF 2.0 file");
        }
        const latin: string = bytes.toString("latin1");
        const startMatch: RegExpMatchArray | null = latin.match(/startxref\s+([0-9]+)\s+%%EOF\s*$/);
        if (startMatch === null) {
            throw new Error("The PDF has no final startxref");
        }
        const xrefOffset: number = Number(startMatch[1]);
        if (!Number.isSafeInteger(xrefOffset) || xrefOffset >= bytes.length) {
            throw new Error("The PDF startxref is invalid");
        }
        const xref: { entries: ReadonlyMap<number, XrefEntry>; trailer: TrailerData } = this.xrefs(bytes, xrefOffset);
        if (xref.trailer.encrypted) {
            throw new Error("Encrypted PDF 2.0 files require the decryption key before indirect objects can be renumbered");
        }
        const physicalEntries: Array<readonly [number, XrefEntry, number]> = [];
        for (const [number, entry] of xref.entries) {
            if (entry.type === 1 && number !== 0) {
                physicalEntries.push([entry.offset, entry, number]);
            }
        }
        physicalEntries.sort((first: readonly [number, XrefEntry, number],
            second: readonly [number, XrefEntry, number]): number => first[0] - second[0]);
        const objects: Map<number, PdfObject> = new Map<number, PdfObject>();
        const physicalObjects: Map<number, PdfObject> = new Map<number, PdfObject>();
        for (let index: number = 0; index < physicalEntries.length; index++) {
            const [offset, entry, number]: readonly [number, XrefEntry, number] = physicalEntries[index];
            const end: number = index + 1 < physicalEntries.length ? physicalEntries[index + 1][0] : bytes.length;
            const object: PdfObject = this.physicalObject(bytes, offset, end, number, entry.generation);
            physicalObjects.set(number, object);
            const type: string | undefined = this.nameAfter(object, "Type");
            if (type !== "XRef" && type !== "ObjStm") {
                objects.set(number, object);
            }
        }
        const compressed: Map<number, ReadonlyArray<Buffer>> = new Map<number, ReadonlyArray<Buffer>>();
        const compressedNumbers: Set<number> = new Set<number>();
        for (const [number, entry] of xref.entries) {
            if (entry.type !== 2) {
                continue;
            }
            compressedNumbers.add(number);
            const container: PdfObject | undefined = physicalObjects.get(entry.container);
            if (container === undefined) {
                throw new Error("Compressed object " + number + " has no object stream");
            }
            let bodies: ReadonlyArray<Buffer> | undefined = compressed.get(entry.container);
            if (bodies === undefined) {
                bodies = this.compressedBodies(container);
                compressed.set(entry.container, bodies);
            }
            if (entry.index < 0 || entry.index >= bodies.length) {
                throw new Error("Compressed object " + number + " has an invalid object-stream index");
            }
            const body: Buffer = bodies[entry.index];
            const tokens: ReadonlyArray<PdfToken> = this.tokens(body);
            objects.set(number, {
                number,
                offset: entry.container,
                body,
                references: this.references(tokens),
                tokens
            });
        }
        if (objects.size === 0) {
            throw new Error("The PDF has no live document objects");
        }
        const catalog: number = xref.trailer.root;
        if (!objects.has(catalog)) {
            throw new Error("The PDF catalog is missing");
        }
        const pagesRoot: number = this.referenceAfterName(objects.get(catalog) as PdfObject, "Pages");
        const pageTrees: Set<number> = new Set<number>();
        const pages: Array<number> = [];
        const visit: (number: number, inherited: ReadonlyMap<string, Buffer>) => void =
            (number: number, inherited: ReadonlyMap<string, Buffer>): void => {
            const object: PdfObject | undefined = objects.get(number);
            if (object === undefined) {
                throw new Error("A page tree refers to missing object " + number);
            }
            const type: string | undefined = this.nameAfter(object, "Type");
            if (type === "Page") {
                pages.push(number);
                const completed: Buffer = this.completePage(object.body, inherited);
                if (!completed.equals(object.body)) {
                    const tokens: ReadonlyArray<PdfToken> = this.tokens(completed);
                    objects.set(number, {
                        number,
                        offset: object.offset,
                        body: completed,
                        references: this.references(tokens),
                        tokens
                    });
                }
                return;
            }
            if (type !== "Pages") {
                throw new Error("The page tree contains an object that is not a page");
            }
            pageTrees.add(number);
            const attributes: Map<string, Buffer> = new Map<string, Buffer>(inherited);
            for (const attribute of PAGE_ATTRIBUTES) {
                const value: Buffer | undefined = this.valueAfterName(object, attribute);
                if (value !== undefined) {
                    attributes.set(attribute, value);
                }
            }
            for (const child of this.pageChildren(object, objects)) {
                visit(child, attributes);
            }
        };
        visit(pagesRoot, new Map<string, Buffer>());
        if (pages.length === 0) {
            throw new Error("The PDF has no pages");
        }
        const openingPage: number = this.openingPage(catalogObject(catalog), objects, pages);
        const result: SourcePdf = {
            objects,
            root: catalog,
            pagesRoot,
            pages,
            pageTrees,
            identifier: xref.trailer.identifier,
            openingPage,
            compressed: compressedNumbers
        };
        if (xref.trailer.info !== undefined) {
            result.info = xref.trailer.info;
        }
        return result;

        function catalogObject(number: number): PdfObject {
            const result: PdfObject | undefined = objects.get(number);
            if (result === undefined) {
                throw new Error("The PDF catalog is missing");
            }
            return result;
        }
    }

    private xrefs(bytes: Buffer, finalOffset: number): { entries: ReadonlyMap<number, XrefEntry>; trailer: TrailerData } {
        const entries: Map<number, XrefEntry> = new Map<number, XrefEntry>();
        const seen: Set<number> = new Set<number>();
        let offset: number | undefined = finalOffset;
        let latest: TrailerData | undefined;
        while (offset !== undefined) {
            if (seen.has(offset)) {
                throw new Error("The PDF cross-reference chain contains a cycle");
            }
            seen.add(offset);
            const section: XrefSection = this.xrefSection(bytes, offset);
            if (section.trailer.xrefStream !== undefined) {
                const stream: XrefSection = this.xrefStream(bytes, section.trailer.xrefStream);
                for (const [number, entry] of stream.entries) {
                    if (!entries.has(number)) {
                        entries.set(number, entry);
                    }
                }
            }
            for (const [number, entry] of section.entries) {
                if (!entries.has(number)) {
                    entries.set(number, entry);
                }
            }
            if (latest === undefined) {
                latest = section.trailer;
            } else {
                if (latest.root === 0) {
                    latest.root = section.trailer.root;
                }
                if (latest.identifier.length === 0) {
                    latest.identifier = section.trailer.identifier;
                }
                if (latest.info === undefined && section.trailer.info !== undefined) {
                    latest.info = section.trailer.info;
                }
                latest.encrypted = latest.encrypted || section.trailer.encrypted;
            }
            offset = section.trailer.previous;
        }
        if (latest === undefined || latest.root === 0 || latest.identifier.length === 0) {
            throw new Error("The PDF cross-reference chain has no complete trailer");
        }
        return { entries, trailer: latest };
    }

    private xrefSection(bytes: Buffer, offset: number): XrefSection {
        if (bytes.subarray(offset, offset + 4).toString("latin1") === "xref") {
            return this.classicXref(bytes, offset);
        }
        return this.xrefStream(bytes, offset);
    }

    private classicXref(bytes: Buffer, offset: number): XrefSection {
        const text: string = bytes.subarray(offset).toString("latin1");
        const header: RegExpMatchArray | null = text.match(/^xref\r?\n/);
        if (header === null) {
            throw new Error("The PDF cross-reference section is invalid");
        }
        let rest: string = text.substring(header[0].length);
        const entries: Map<number, XrefEntry> = new Map<number, XrefEntry>();
        while (!rest.startsWith("trailer")) {
            const subsection: RegExpMatchArray | null = rest.match(/^([0-9]+)\s+([0-9]+)\r?\n/);
            if (subsection === null) {
                throw new Error("A PDF cross-reference subsection is invalid");
            }
            const first: number = Number(subsection[1]);
            const count: number = Number(subsection[2]);
            rest = rest.substring(subsection[0].length);
            for (let index: number = 0; index < count; index++) {
                const item: RegExpMatchArray | null = rest.match(/^([0-9]{10}) ([0-9]{5}) ([nf]) ?\r?\n/);
                if (item === null) {
                    throw new Error("A PDF cross-reference entry is invalid");
                }
                const number: number = first + index;
                if (item[3] === "n") {
                    entries.set(number, {
                        type: 1,
                        generation: Number(item[2]),
                        offset: Number(item[1]),
                        container: 0,
                        index: 0
                    });
                } else {
                    entries.set(number, {
                        type: 0,
                        generation: Number(item[2]),
                        offset: 0,
                        container: 0,
                        index: 0
                    });
                }
                rest = rest.substring(item[0].length);
            }
        }
        const end: number = rest.indexOf("startxref");
        const trailer: string = end < 0 ? rest : rest.substring(0, end);
        return { entries, trailer: this.trailer(trailer) };
    }

    private xrefStream(bytes: Buffer, offset: number): XrefSection {
        const object: PdfObject = this.physicalObject(bytes, offset, bytes.length, 0, 0);
        if (this.nameAfter(object, "Type") !== "XRef") {
            throw new Error("startxref does not identify a cross-reference stream");
        }
        const widths: ReadonlyArray<number> = this.integerArrayAfterName(object, "W");
        if (widths.length !== 3 || widths.some((width: number): boolean => width < 0 || width > 8)) {
            throw new Error("A cross-reference stream has an invalid /W array");
        }
        const size: number = this.integerAfterName(object, "Size");
        const indexes: ReadonlyArray<number> = this.integersAfterNameOptional(object, "Index") ?? [0, size];
        if (indexes.length % 2 !== 0) {
            throw new Error("A cross-reference stream has an invalid /Index array");
        }
        const data: Buffer = this.streamData(object);
        const entries: Map<number, XrefEntry> = new Map<number, XrefEntry>();
        let position: number = 0;
        for (let pair: number = 0; pair < indexes.length; pair += 2) {
            const first: number = indexes[pair];
            const count: number = indexes[pair + 1];
            for (let index: number = 0; index < count; index++) {
                const number: number = first + index;
                const fields: Array<number> = [];
                for (const width of widths) {
                    fields.push(this.streamInteger(data, position, width));
                    position += width;
                }
                const type: number = widths[0] === 0 ? 1 : fields[0];
                if (type !== 0 && type !== 1 && type !== 2) {
                    throw new Error("A cross-reference stream contains an unknown entry type");
                }
                entries.set(number, {
                    type: type as 0 | 1 | 2,
                    generation: type === 1 ? fields[2] : 0,
                    offset: type === 1 ? fields[1] : 0,
                    container: type === 2 ? fields[1] : 0,
                    index: type === 2 ? fields[2] : 0
                });
            }
        }
        if (position !== data.length) {
            throw new Error("A cross-reference stream has trailing data");
        }
        return { entries, trailer: this.trailer(object.body.toString("latin1")) };
    }

    private trailer(text: string): TrailerData {
        const root: RegExpMatchArray | null = text.match(/\/Root\s+([0-9]+)\s+([0-9]+)\s+R\b/);
        const previous: RegExpMatchArray | null = text.match(/\/Prev\s+([0-9]+)\b/);
        const xrefStream: RegExpMatchArray | null = text.match(/\/XRefStm\s+([0-9]+)\b/);
        const info: RegExpMatchArray | null = text.match(/\/Info\s+([0-9]+)\s+([0-9]+)\s+R\b/);
        const result: TrailerData = {
            root: root === null ? 0 : Number(root[1]),
            identifier: this.identifier(text),
            encrypted: /\/Encrypt\b/.test(text)
        };
        if (previous !== null) {
            result.previous = Number(previous[1]);
        }
        if (xrefStream !== null) {
            result.xrefStream = Number(xrefStream[1]);
        }
        if (info !== null) {
            result.info = Number(info[1]);
        }
        return result;
    }

    private identifier(text: string): string {
        const bytes: Buffer = Buffer.from(text, "latin1");
        const tokens: ReadonlyArray<PdfToken> = this.tokens(bytes);
        for (let index: number = 0; index + 3 < tokens.length; index++) {
            if (tokens[index].kind !== "name" || tokens[index].value !== "ID" || tokens[index + 1].value !== "[") {
                continue;
            }
            const first: PdfToken = tokens[index + 2];
            const second: PdfToken = tokens[index + 3];
            if (first.kind === "word" && second.kind === "word") {
                return bytes.subarray(first.start, first.end).toString("latin1")
                    + " " + bytes.subarray(second.start, second.end).toString("latin1");
            }
        }
        return "";
    }

    private physicalObject(bytes: Buffer, offset: number, limit: number, number: number, generation: number): PdfObject {
        const chunk: Buffer = bytes.subarray(offset, limit);
        const header: RegExpMatchArray | null = chunk.toString("latin1").match(/^([0-9]+)\s+([0-9]+)\s+obj\r?\n/);
        if (header === null) {
            throw new Error("The cross-reference offset does not identify an indirect object");
        }
        if (number !== 0 && (Number(header[1]) !== number || Number(header[2]) !== generation)) {
            throw new Error("An indirect object does not match its cross-reference entry");
        }
        const afterHeader: Buffer = chunk.subarray(header[0].length);
        const streamMarker: { offset: number; length: number } | undefined = this.streamMarker(afterHeader);
        const stream: number = streamMarker?.offset ?? -1;
        const streamLength: number = streamMarker?.length ?? 0;
        const firstEnd: number = afterHeader.indexOf(OBJECT_MARKER);
        let marker: number = firstEnd;
        if (stream >= 0 && (firstEnd < 0 || stream < firstEnd)) {
            const dictionary: Buffer = afterHeader.subarray(0, stream);
            const tokens: ReadonlyArray<PdfToken> = this.tokens(dictionary);
            let length: number | undefined;
            for (let index: number = 0; index + 1 < tokens.length; index++) {
                if (tokens[index].kind === "name" && tokens[index].value === "Length" && tokens[index + 1].kind === "number"
                    && !(tokens[index + 2]?.kind === "number" && tokens[index + 3]?.kind === "word" && tokens[index + 3].value === "R")) {
                    length = Number(tokens[index + 1].value);
                    break;
                }
            }
            if (length !== undefined && Number.isSafeInteger(length)) {
                const tail: number = stream + streamLength + length;
                const endMarker: number = afterHeader.indexOf(OBJECT_MARKER, tail);
                if (endMarker < 0) {
                    throw new Error("A stream object has no endobj");
                }
                marker = endMarker;
            } else {
                marker = afterHeader.lastIndexOf(OBJECT_MARKER);
            }
        }
        if (marker < 0) {
            throw new Error("Indirect object " + header[1] + " has no endobj");
        }
        const body: Buffer = afterHeader.subarray(0, marker);
        const tokens: ReadonlyArray<PdfToken> = this.tokens(body);
        return {
            number: Number(header[1]),
            offset,
            body,
            references: this.references(tokens),
            tokens
        };
    }

    private compressedBodies(container: PdfObject): ReadonlyArray<Buffer> {
        if (this.nameAfter(container, "Type") !== "ObjStm") {
            throw new Error("A compressed object does not refer to an object stream");
        }
        const count: number = this.integerAfterName(container, "N");
        const first: number = this.integerAfterName(container, "First");
        const data: Buffer = this.streamData(container);
        const pairs: ReadonlyArray<PdfToken> = this.tokens(data.subarray(0, first));
        if (pairs.length !== count * 2) {
            throw new Error("An object stream has an invalid object index");
        }
        const offsets: Array<number> = [];
        for (let item: number = 0; item < pairs.length; item += 2) {
            offsets.push(Number(pairs[item + 1].value));
        }
        const bodies: Array<Buffer> = [];
        for (let index: number = 0; index < count; index++) {
            const start: number = first + offsets[index];
            const end: number = index + 1 < count ? first + offsets[index + 1] : data.length;
            bodies.push(data.subarray(start, end));
        }
        return bodies;
    }

    private streamData(object: PdfObject): Buffer {
        const marker: { offset: number; length: number } | undefined = this.streamMarker(object.body);
        if (marker === undefined) {
            throw new Error("Object " + object.number + " is not a stream dictionary");
        }
        const start: number = marker.offset + marker.length;
        const length: number = this.integerAfterName(object, "Length");
        if (start + length > object.body.length) {
            throw new Error("Object " + object.number + " has a stream shorter than /Length");
        }
        const encoded: Buffer = object.body.subarray(start, start + length);
        const filters: ReadonlyArray<string> = this.namesAfterName(object, "Filter");
        if (filters.length === 0) {
            return Buffer.from(encoded);
        }
        let decoded: Buffer = Buffer.from(encoded);
        for (let index: number = 0; index < filters.length; index++) {
            const filter: string = filters[index];
            if (filter === "FlateDecode" || filter === "Fl") {
                decoded = inflateSync(decoded);
                decoded = this.predictor(decoded, object, index);
            } else if (filter === "ASCIIHexDecode" || filter === "AHx") {
                decoded = this.asciiHex(decoded);
            } else if (filter === "ASCII85Decode" || filter === "A85") {
                decoded = this.ascii85(decoded);
            } else if (filter === "RunLengthDecode" || filter === "RL") {
                decoded = this.runLength(decoded);
            } else if (filter === "LZWDecode" || filter === "LZW") {
                decoded = this.lzw(decoded, object, index);
                decoded = this.predictor(decoded, object, index);
            } else {
                throw new Error("Structural PDF streams using /" + filter + " are not supported");
            }
        }
        return decoded;
    }

    private predictor(decoded: Buffer, object: PdfObject, filterIndex: number): Buffer {
        const parameters: ReadonlyArray<PdfToken> = this.decodeParameters(object, filterIndex);
        const predictor: number = this.dictionaryInteger(parameters, "Predictor", 1);
        if (predictor === 1) {
            return decoded;
        }
        const columns: number = this.dictionaryInteger(parameters, "Columns", 1);
        const colors: number = this.dictionaryInteger(parameters, "Colors", 1);
        const bits: number = this.dictionaryInteger(parameters, "BitsPerComponent", 8);
        if (columns <= 0 || colors <= 0 || bits <= 0) {
            throw new Error("A structural FlateDecode predictor has invalid parameters");
        }
        const bytesPerPixel: number = Math.ceil(colors * bits / 8);
        const rowBytes: number = Math.ceil(columns * colors * bits / 8);
        if (predictor === 2) {
            const output: Buffer = Buffer.from(decoded);
            const samples: number = columns * colors;
            const maximum: number = Math.pow(2, bits);
            for (let row: number = 0; row < output.length; row += rowBytes) {
                const values: Array<number> = [];
                for (let sample: number = 0; sample < samples; sample++) {
                    values.push(this.packedSample(output, row * 8 + sample * bits, bits));
                }
                for (let sample: number = colors; sample < samples; sample++) {
                    values[sample] = (values[sample] + values[sample - colors]) % maximum;
                }
                for (let sample: number = 0; sample < samples; sample++) {
                    this.putPackedSample(output, row * 8 + sample * bits, bits, values[sample]);
                }
            }
            return output;
        }
        if (predictor < 10 || predictor > 15) {
            throw new Error("A structural FlateDecode stream uses an unknown predictor");
        }
        if (decoded.length % (rowBytes + 1) !== 0) {
            throw new Error("A PNG predictor stream has incomplete rows");
        }
        const output: Buffer = Buffer.alloc(decoded.length - decoded.length / (rowBytes + 1));
        let inputRow: number = 0;
        let outputRow: number = 0;
        let previous: Buffer = Buffer.alloc(rowBytes);
        while (inputRow < decoded.length) {
            const filter: number = decoded[inputRow++];
            if (filter > 4) {
                throw new Error("A PNG predictor row has an unknown filter");
            }
            const current: Buffer = decoded.subarray(inputRow, inputRow + rowBytes);
            inputRow += rowBytes;
            const result: Buffer = Buffer.from(current);
            for (let byte: number = 0; byte < rowBytes; byte++) {
                const left: number = byte >= bytesPerPixel ? result[byte - bytesPerPixel] : 0;
                const above: number = previous[byte];
                const upperLeft: number = byte >= bytesPerPixel ? previous[byte - bytesPerPixel] : 0;
                if (filter === 1) {
                    result[byte] = (result[byte] + left) & 0xFF;
                } else if (filter === 2) {
                    result[byte] = (result[byte] + above) & 0xFF;
                } else if (filter === 3) {
                    result[byte] = (result[byte] + Math.floor((left + above) / 2)) & 0xFF;
                } else if (filter === 4) {
                    result[byte] = (result[byte] + this.paeth(left, above, upperLeft)) & 0xFF;
                }
            }
            result.copy(output, outputRow);
            outputRow += rowBytes;
            previous = result;
        }
        return output;
    }

    private decodeParameters(object: PdfObject, filterIndex: number): ReadonlyArray<PdfToken> {
        const value: Buffer | undefined = this.valueAfterName(object, "DecodeParms");
        if (value === undefined) {
            return [];
        }
        const bytes: Array<PdfToken> = this.tokens(value);
        if (bytes[0]?.value !== "[") {
            return bytes;
        }
        let item: number = 0;
        for (let index: number = 1; index < bytes.length;) {
            const start: number = index;
            if (bytes[index].value === "<<") {
                let depth: number = 1;
                index++;
                while (index < bytes.length && depth > 0) {
                    if (bytes[index].value === "<<") {
                        depth++;
                    } else if (bytes[index].value === ">>") {
                        depth--;
                    }
                    index++;
                }
            } else if (bytes[index].value === "[") {
                let depth: number = 1;
                index++;
                while (index < bytes.length && depth > 0) {
                    if (bytes[index].value === "[") {
                        depth++;
                    } else if (bytes[index].value === "]") {
                        depth--;
                    }
                    index++;
                }
            } else {
                index++;
            }
            if (item === filterIndex) {
                return bytes.slice(start, index);
            }
            item++;
        }
        return [];
    }

    private dictionaryInteger(tokens: ReadonlyArray<PdfToken>, name: string, fallback: number): number {
        for (let index: number = 0; index + 1 < tokens.length; index++) {
            if (tokens[index].kind === "name" && tokens[index].value === name && tokens[index + 1].kind === "number") {
                return Number(tokens[index + 1].value);
            }
        }
        return fallback;
    }

    private paeth(left: number, above: number, upperLeft: number): number {
        const predictor: number = left + above - upperLeft;
        const leftDistance: number = Math.abs(predictor - left);
        const aboveDistance: number = Math.abs(predictor - above);
        const diagonalDistance: number = Math.abs(predictor - upperLeft);
        if (leftDistance <= aboveDistance && leftDistance <= diagonalDistance) {
            return left;
        }
        return aboveDistance <= diagonalDistance ? above : upperLeft;
    }

    private packedSample(bytes: Buffer, offset: number, bits: number): number {
        let value: number = 0;
        for (let bit: number = 0; bit < bits; bit++) {
            const position: number = offset + bit;
            value = value * 2 + ((bytes[Math.floor(position / 8)] >> (7 - position % 8)) & 1);
        }
        return value;
    }

    private putPackedSample(bytes: Buffer, offset: number, bits: number, value: number): void {
        for (let bit: number = 0; bit < bits; bit++) {
            const position: number = offset + bit;
            const mask: number = 1 << (7 - position % 8);
            if (Math.floor(value / Math.pow(2, bits - bit - 1)) % 2 === 1) {
                bytes[Math.floor(position / 8)] |= mask;
            } else {
                bytes[Math.floor(position / 8)] &= 255 - mask;
            }
        }
    }

    private order(source: SourcePdf): Ordering {
        const objects: ReadonlyMap<number, PdfObject> = source.objects;
        const catalog: PdfObject = objects.get(source.root) as PdfObject;
        const pageObjects: Set<number> = new Set<number>(source.pages);
        const partRoot: number | undefined = this.referenceAfterNameOptional(catalog, "DPartRoot");
        const partObjects: Set<number> = new Set<number>(partRoot === undefined ? []
            : this.closure(objects, [partRoot], new Set<number>([...pageObjects, ...source.pageTrees]), undefined));
        const treeObjects: Set<number> = new Set<number>([...pageObjects, ...source.pageTrees, ...partObjects]);
        const thumbnailClosures: Map<number, ReadonlyArray<number>> = new Map<number, ReadonlyArray<number>>();
        const thumbnailObjects: Set<number> = new Set<number>();
        for (const page of source.pages) {
            const roots: ReadonlyArray<number> = this.referencesAfterName(objects.get(page) as PdfObject, "Thumb");
            if (roots.length > 0) {
                const closure: ReadonlyArray<number> = this.closure(objects, roots, treeObjects, undefined);
                thumbnailClosures.set(page, closure);
                for (const object of closure) {
                    thumbnailObjects.add(object);
                }
            }
        }
        const baseBlocked: Set<number> = treeObjects;
        const pageReferences: Set<number> = new Set<number>();
        for (const page of source.pages) {
            const roots: ReadonlyArray<number> = this.referencesAfterName(objects.get(page) as PdfObject, "Thumb");
            const omitted: ReadonlyMap<number, ReadonlySet<number>> = new Map<number, ReadonlySet<number>>([
                [page, new Set<number>(roots)]
            ]);
            for (const object of this.closure(objects, [page], baseBlocked, page, omitted)) {
                pageReferences.add(object);
            }
        }
        for (const object of pageReferences) {
            thumbnailObjects.delete(object);
        }
        const blocked: Set<number> = new Set<number>([...baseBlocked, ...thumbnailObjects]);
        const pageOmissions: Map<number, ReadonlySet<number>> = new Map<number, ReadonlySet<number>>();
        for (const page of source.pages) {
            pageOmissions.set(page, new Set<number>(this.referencesAfterName(objects.get(page) as PdfObject, "Thumb")));
        }
        const firstPage: number = source.openingPage;
        const pageOrder: Array<number> = [firstPage, ...source.pages.filter((page: number): boolean => page !== firstPage)];
        const firstClosure: Array<number> = this.closure(objects, [firstPage], blocked, firstPage, pageOmissions);
        const firstSet: Set<number> = new Set<number>(firstClosure);
        const required: Array<number> = [source.root];
        const requiredSet: Set<number> = new Set<number>(required);
        for (const name of ["ViewerPreferences", "AcroForm"]) {
            const reference: number | undefined = this.referenceAfterNameOptional(catalog, name);
            if (reference !== undefined && !requiredSet.has(reference)) {
                requiredSet.add(reference);
                required.push(reference);
            }
        }
        for (const reference of this.referencesAfterName(catalog, "OpenAction")) {
            for (const item of this.closure(objects, [reference], blocked, undefined)) {
                if (!requiredSet.has(item)) {
                    requiredSet.add(item);
                    required.push(item);
                }
            }
        }
        for (const reference of this.referencesAfterName(catalog, "Threads")) {
            if (!requiredSet.has(reference)) {
                requiredSet.add(reference);
                required.push(reference);
            }
            const threadHolder: PdfObject | undefined = objects.get(reference);
            if (threadHolder !== undefined && threadHolder.body.toString("latin1").trimStart().startsWith("[")) {
                for (const thread of threadHolder.references) {
                    if (!requiredSet.has(thread)) {
                        requiredSet.add(thread);
                        required.push(thread);
                    }
                }
            }
        }
        const outlineRoot: number | undefined = this.referenceAfterNameOptional(catalog, "Outlines");
        const useOutlines: boolean = this.nameAfter(catalog, "PageMode") === "UseOutlines";
        const outline: Array<number> = outlineRoot === undefined ? [] : this.closure(objects, [outlineRoot], blocked, undefined);
        const namesRoot: number | undefined = this.destinationRoot(catalog, objects);
        const names: Array<number> = namesRoot === undefined ? [] : this.closure(objects, [namesRoot], blocked, undefined);
        const firstPageObjects: Array<number> = [...firstClosure];
        if (useOutlines) {
            for (const object of outline) {
                if (!firstSet.has(object)) {
                    firstSet.add(object);
                    firstPageObjects.push(object);
                }
            }
        }
        for (const object of required) {
            if (firstSet.has(object)) {
                const index: number = firstPageObjects.indexOf(object);
                if (index >= 0) {
                    firstPageObjects.splice(index, 1);
                }
                firstSet.delete(object);
            }
        }
        const part4Set: Set<number> = new Set<number>(required);
        const remainingClosures: Map<number, ReadonlyArray<number>> = new Map<number, ReadonlyArray<number>>();
        const counts: Map<number, number> = new Map<number, number>();
        for (const page of pageOrder.slice(1)) {
            const closure: ReadonlyArray<number> = this.closure(objects, [page], blocked, page, pageOmissions);
            remainingClosures.set(page, closure);
            for (const object of closure) {
                if (!firstSet.has(object) && !part4Set.has(object)) {
                    counts.set(object, (counts.get(object) ?? 0) + 1);
                }
            }
        }
        const shared: Array<number> = [];
        const sharedSet: Set<number> = new Set<number>();
        for (const page of pageOrder.slice(1)) {
            for (const object of remainingClosures.get(page) as ReadonlyArray<number>) {
                if ((counts.get(object) ?? 0) > 1 && !sharedSet.has(object)) {
                    sharedSet.add(object);
                    shared.push(object);
                }
            }
        }
        const pageGroups: Array<Array<number>> = [];
        const firstPhysical: Array<number> = [...firstPageObjects];
        pageGroups.push(firstPhysical);
        for (const page of pageOrder.slice(1)) {
            const group: Array<number> = [];
            for (const object of remainingClosures.get(page) as ReadonlyArray<number>) {
                if (!firstSet.has(object) && !part4Set.has(object) && !sharedSet.has(object)) {
                    group.push(object);
                }
            }
            if (group[0] !== page) {
                throw new Error("A remaining page does not begin its object group");
            }
            pageGroups.push(group);
        }
        const assigned: Set<number> = new Set<number>([...required, ...firstPageObjects, ...shared]);
        for (const group of pageGroups.slice(1)) {
            for (const object of group) {
                assigned.add(object);
            }
        }
        const other: Array<number> = [];
        const add: (list: Iterable<number>) => void = (list: Iterable<number>): void => {
            for (const object of list) {
                if (!assigned.has(object)) {
                    assigned.add(object);
                    other.push(object);
                }
            }
        };
        const hintGroups: Array<HintGroup> = [];
        const category: (key: string, list: ReadonlyArray<number>, extended: boolean, present: boolean) => void =
            (key: string, list: ReadonlyArray<number>, extended: boolean, present: boolean): void => {
                if (!present || list.length === 0) {
                    return;
                }
                const objects: Array<number> = [];
                for (const object of list) {
                    if (!assigned.has(object)) {
                        assigned.add(object);
                        objects.push(object);
                        other.push(object);
                    }
                }
                if (objects.length > 0) {
                    hintGroups.push({ key, objects, kind: extended ? "extended" : "generic" });
                }
            };
        if (useOutlines && outline.length > 0) {
            hintGroups.push({ key: "O", objects: outline, kind: "generic" });
        } else {
            category("O", outline, false, outline.length > 0);
        }
        category("E", names, false, names.length > 0);
        const threadInfo: Array<number> = [];
        for (const object of required) {
            const thread: PdfObject | undefined = objects.get(object);
            if (thread !== undefined) {
                const information: number | undefined = this.referenceAfterNameOptional(thread, "I");
                if (information !== undefined) {
                    threadInfo.push(...this.closure(objects, [information], blocked, undefined));
                }
            }
        }
        category("A", threadInfo, false, threadInfo.length > 0);
        if (source.info !== undefined) {
            category("I", this.closure(objects, [source.info], blocked, undefined), false, true);
        }
        const pageLabels: number | undefined = this.referenceAfterNameOptional(catalog, "PageLabels");
        if (pageLabels !== undefined) {
            category("L", this.closure(objects, [pageLabels], blocked, undefined), false, true);
        }
        const structure: number | undefined = this.referenceAfterNameOptional(catalog, "StructTreeRoot");
        if (structure !== undefined) {
            category("C", this.closure(objects, [structure], blocked, undefined), true, true);
        }
        const acroForm: number | undefined = this.referenceAfterNameOptional(catalog, "AcroForm");
        if (acroForm !== undefined) {
            category("V", this.closure(objects, [acroForm], blocked, undefined), true, true);
        }
        const renditions: number | undefined = this.namesEntry(catalog, objects, "Renditions");
        if (renditions !== undefined) {
            category("R", this.closure(objects, [renditions], blocked, undefined), true, true);
        }
        const embeddedRoot: number | undefined = this.namesEntry(catalog, objects, "EmbeddedFiles");
        if (embeddedRoot !== undefined) {
            const embedded: Array<number> = [];
            for (const object of this.closure(objects, [embeddedRoot], blocked, undefined)) {
                if (!assigned.has(object)) {
                    assigned.add(object);
                    embedded.push(object);
                    other.push(object);
                }
            }
            if (embedded.length > 0) {
                hintGroups.push({ key: "B", objects: embedded, kind: "embedded" });
            }
        }
        const thumbnailGroups: Array<Array<number>> = [];
        const thumbnailCounts: Map<number, number> = new Map<number, number>();
        for (const closure of thumbnailClosures.values()) {
            for (const object of closure) {
                thumbnailCounts.set(object, (thumbnailCounts.get(object) ?? 0) + 1);
            }
        }
        const thumbnailShared: Array<number> = [];
        const thumbnailSharedSet: Set<number> = new Set<number>();
        for (const closure of thumbnailClosures.values()) {
            for (const object of closure) {
                if (!pageReferences.has(object) && (thumbnailCounts.get(object) ?? 0) > 1 && !thumbnailSharedSet.has(object)) {
                    thumbnailSharedSet.add(object);
                    thumbnailShared.push(object);
                }
            }
        }
        const thumbnailPages: Array<number> = [];
        for (const page of source.pages) {
            const closure: ReadonlyArray<number> | undefined = thumbnailClosures.get(page);
            if (closure !== undefined) {
                const group: Array<number> = closure.filter((object: number): boolean => !thumbnailSharedSet.has(object) && !assigned.has(object));
                if (group.length > 0) {
                    thumbnailGroups.push(group);
                    thumbnailPages.push(page);
                    add(group);
                }
            }
        }
        if (thumbnailShared.length > 0) {
            add(thumbnailShared);
        }
        if (thumbnailPages.length > 0) {
            hintGroups.push({
                key: "T",
                objects: [...thumbnailGroups.flat(), ...thumbnailShared],
                kind: "thumbnail",
                pages: thumbnailPages,
                pageGroups: thumbnailGroups,
                shared: thumbnailShared
            });
        }
        add(partObjects);
        add(source.pageTrees);
        for (const number of [...objects.keys()].sort((first: number, second: number): number => first - second)) {
            add([number]);
        }
        if (assigned.size !== objects.size) {
            throw new Error("Not every input object has been assigned to a linearization part");
        }
        const firstPartObjects: Array<number> = [...firstPageObjects];
        if (firstPartObjects[0] !== firstPage) {
            throw new Error("The first page is not the first object in its section");
        }
        const sharedIds: Map<number, number> = new Map<number, number>();
        for (let index: number = 0; index < firstPartObjects.length; index++) {
            sharedIds.set(firstPartObjects[index], index);
        }
        for (let index: number = 0; index < shared.length; index++) {
            sharedIds.set(shared[index], firstPartObjects.length + index);
        }
        const pageShared: Map<number, ReadonlyArray<number>> = new Map<number, ReadonlyArray<number>>();
        pageShared.set(firstPage, []);
        for (const page of pageOrder.slice(1)) {
            const ids: Array<number> = [];
            for (const object of remainingClosures.get(page) as ReadonlyArray<number>) {
                const identifier: number | undefined = sharedIds.get(object);
                if (identifier !== undefined) {
                    ids.push(identifier);
                }
            }
            ids.sort((first: number, second: number): number => first - second);
            pageShared.set(page, ids);
        }
        return {
            pages: pageOrder,
            part4: required,
            firstPage: firstPartObjects,
            pageGroups: [firstPartObjects, ...pageGroups.slice(1)],
            shared,
            other,
            sharedIds,
            pageShared,
            hintGroups
        };
    }

    private hints(source: SourcePdf, ordering: Ordering, rendered: ReadonlyMap<number, Buffer>,
        mapping: ReadonlyMap<number, number>, offsets: ReadonlyMap<number, number>): HintData {
        const pages: Array<PageHint> = [];
        for (let index: number = 0; index < ordering.pages.length; index++) {
            const page: number = ordering.pages[index];
            const group: ReadonlyArray<number> = ordering.pageGroups[index];
            const contents: ReadonlyArray<number> = this.contentStreams(source.objects.get(page) as PdfObject, source.objects);
            const content: number | undefined = contents.find((number: number): boolean => group.includes(number));
            const pageOffset: number = offsets.get(page) as number;
            const contentOffset: number = content === undefined ? 0 : (offsets.get(content) as number) - pageOffset;
            pages.push({
                objectCount: group.length,
                length: this.lengthOf(group, rendered),
                contentOffset,
                contentLength: content === undefined ? 0 : (rendered.get(content) as Buffer).length,
                shared: ordering.pageShared.get(page) as ReadonlyArray<number>
            });
        }
        const pageBits: Buffer = this.pageHints(pages, offsets.get(ordering.pages[0]) as number);
        const firstGroups: ReadonlyArray<number> = ordering.firstPage;
        const allSharedGroups: Array<number> = [...firstGroups, ...ordering.shared];
        const sharedIds: ReadonlyMap<number, number> = ordering.sharedIds;
        for (const object of allSharedGroups) {
            if (!sharedIds.has(object)) {
                throw new Error("A shared hint group has no identifier");
            }
        }
        const sharedBits: Buffer = this.sharedHints(
            ordering.shared, firstGroups, rendered, mapping, offsets
        );
        let data: Buffer = Buffer.concat([pageBits, sharedBits]);
        const sharedOffset: number = pageBits.length;
        const positions: Map<string, number> = new Map<string, number>();
        for (const group of ordering.hintGroups) {
            positions.set(group.key, data.length);
            let hint: Buffer;
            if (group.kind === "extended") {
                hint = this.extendedHint(group.objects, source, ordering, rendered, mapping, offsets);
            } else if (group.kind === "embedded") {
                hint = this.embeddedHint(group.objects, source, ordering, rendered, mapping, offsets);
            } else if (group.kind === "thumbnail") {
                hint = this.thumbnailHint(group, source, rendered, mapping, offsets);
            } else {
                hint = this.genericHint(group.objects, rendered, mapping, offsets);
            }
            data = Buffer.concat([data, hint]);
        }
        return { bytes: data, sharedOffset, positions };
    }

    private pageHints(pages: ReadonlyArray<PageHint>, firstPageOffset: number): Buffer {
        const minimumObjects: number = Math.min(...pages.map((page: PageHint): number => page.objectCount));
        const maximumObjects: number = Math.max(...pages.map((page: PageHint): number => page.objectCount));
        const minimumLength: number = Math.min(...pages.map((page: PageHint): number => page.length));
        const maximumLength: number = Math.max(...pages.map((page: PageHint): number => page.length));
        const minimumContentOffset: number = Math.min(...pages.map((page: PageHint): number => page.contentOffset));
        const maximumContentOffset: number = Math.max(...pages.map((page: PageHint): number => page.contentOffset));
        const minimumContentLength: number = Math.min(...pages.map((page: PageHint): number => page.contentLength));
        const maximumContentLength: number = Math.max(...pages.map((page: PageHint): number => page.contentLength));
        const maximumShared: number = Math.max(...pages.map((page: PageHint): number => page.shared.length));
        const maximumSharedId: number = pages.reduce(
            (maximum: number, page: PageHint): number => page.shared.reduce(
                (current: number, id: number): number => Math.max(current, id), maximum
            ), 0
        );
        const objectBits: number = this.bits(maximumObjects - minimumObjects);
        const lengthBits: number = this.bits(maximumLength - minimumLength);
        const contentOffsetBits: number = this.bits(maximumContentOffset - minimumContentOffset);
        const contentLengthBits: number = this.bits(maximumContentLength - minimumContentLength);
        const sharedCountBits: number = this.bits(maximumShared);
        const sharedIdBits: number = this.bits(maximumSharedId);
        const numeratorBits: number = maximumShared === 0 ? 0 : 1;
        const denominator: number = 1;
        const bits: BitWriter = new BitWriter();
        bits.write(minimumObjects, 32);
        bits.write(firstPageOffset, 32);
        bits.write(objectBits, 16);
        bits.write(minimumLength, 32);
        bits.write(lengthBits, 16);
        bits.write(minimumContentOffset, 32);
        bits.write(contentOffsetBits, 16);
        bits.write(minimumContentLength, 32);
        bits.write(contentLengthBits, 16);
        bits.write(sharedCountBits, 16);
        bits.write(sharedIdBits, 16);
        bits.write(numeratorBits, 16);
        bits.write(denominator, 16);
        for (const page of pages) {
            bits.write(page.objectCount - minimumObjects, objectBits);
        }
        for (const page of pages) {
            bits.write(page.length - minimumLength, lengthBits);
        }
        for (const page of pages) {
            bits.write(page.shared.length, sharedCountBits);
        }
        for (const page of pages) {
            for (const id of page.shared) {
                bits.write(id, sharedIdBits);
            }
        }
        for (const page of pages) {
            for (let reference: number = 0; reference < page.shared.length; reference++) {
                bits.write(0, numeratorBits);
            }
        }
        for (const page of pages) {
            bits.write(page.contentOffset - minimumContentOffset, contentOffsetBits);
        }
        for (const page of pages) {
            bits.write(page.contentLength - minimumContentLength, contentLengthBits);
        }
        bits.align();
        return bits.finish();
    }

    private sharedHints(shared: ReadonlyArray<number>, firstGroups: ReadonlyArray<number>,
        rendered: ReadonlyMap<number, Buffer>, mapping: ReadonlyMap<number, number>,
        offsets: ReadonlyMap<number, number>): Buffer {
        const groups: Array<number> = [...firstGroups, ...shared];
        const lengths: Array<number> = groups.map((object: number): number => (rendered.get(object) as Buffer).length);
        const minimumLength: number = lengths.length === 0 ? 0 : Math.min(...lengths);
        const maximumLength: number = lengths.length === 0 ? 0 : Math.max(...lengths);
        const bits: BitWriter = new BitWriter();
        const sharedObject: number = shared.length === 0 ? 0 : mapping.get(shared[0]) as number;
        const sharedOffset: number = shared.length === 0 ? 0 : offsets.get(shared[0]) as number;
        bits.write(sharedObject, 32);
        bits.write(sharedOffset, 32);
        bits.write(firstGroups.length, 32);
        bits.write(groups.length, 32);
        bits.write(0, 16);
        bits.write(minimumLength, 32);
        bits.write(this.bits(maximumLength - minimumLength), 16);
        const lengthBits: number = this.bits(maximumLength - minimumLength);
        for (const length of lengths) {
            bits.write(length - minimumLength, lengthBits);
        }
        for (let index: number = 0; index < groups.length; index++) {
            bits.write(0, 1);
        }
        for (let index: number = 0; index < groups.length; index++) {
            bits.write(0, 0);
        }
        bits.align();
        return bits.finish();
    }

    private genericHint(objects: ReadonlyArray<number>, rendered: ReadonlyMap<number, Buffer>,
        mapping: ReadonlyMap<number, number>, offsets: ReadonlyMap<number, number>): Buffer {
        const bytes: Buffer = Buffer.alloc(16);
        bytes.writeUInt32BE(mapping.get(objects[0]) as number, 0);
        bytes.writeUInt32BE(offsets.get(objects[0]) as number, 4);
        bytes.writeUInt32BE(objects.length, 8);
        bytes.writeUInt32BE(this.lengthOf(objects, rendered), 12);
        return bytes;
    }

    private extendedHint(objects: ReadonlyArray<number>, source: SourcePdf, ordering: Ordering,
        rendered: ReadonlyMap<number, Buffer>, mapping: ReadonlyMap<number, number>,
        offsets: ReadonlyMap<number, number>): Buffer {
        const generic: Buffer = this.genericHint(objects, rendered, mapping, offsets);
        const sharedIds: Set<number> = new Set<number>();
        for (const object of objects) {
            const entry: PdfObject = source.objects.get(object) as PdfObject;
            for (const reference of entry.references) {
                const id: number | undefined = ordering.sharedIds.get(reference);
                if (id !== undefined) {
                    sharedIds.add(id);
                }
            }
        }
        const sorted: Array<number> = [...sharedIds].sort((first: number, second: number): number => first - second);
        const bits: number = sorted.length === 0 ? 0 : this.bits(sorted[sorted.length - 1]);
        const packed: BitWriter = new BitWriter();
        for (const id of sorted) {
            packed.write(id, bits);
        }
        packed.align();
        const header: Buffer = Buffer.alloc(6);
        header.writeUInt32BE(sorted.length, 0);
        header.writeUInt16BE(bits, 4);
        return Buffer.concat([generic, header, packed.finish()]);
    }

    private embeddedHint(objects: ReadonlyArray<number>, source: SourcePdf, ordering: Ordering,
        rendered: ReadonlyMap<number, Buffer>, mapping: ReadonlyMap<number, number>,
        offsets: ReadonlyMap<number, number>): Buffer {
        const streams: Array<number> = objects.filter((object: number): boolean =>
            this.nameAfter(source.objects.get(object) as PdfObject, "Type") === "EmbeddedFile"
        );
        if (streams.length === 0) {
            throw new Error("The embedded file hint group has no embedded file streams");
        }
        const shared: Array<ReadonlyArray<number>> = [];
        let maximumReferences: number = 0;
        let maximumId: number = 0;
        for (const stream of streams) {
            const ids: Set<number> = new Set<number>();
            const object: PdfObject = source.objects.get(stream) as PdfObject;
            for (const reference of object.references) {
                const id: number | undefined = ordering.sharedIds.get(reference);
                if (id !== undefined) {
                    ids.add(id);
                    maximumId = Math.max(maximumId, id);
                }
            }
            const sorted: Array<number> = [...ids].sort((first: number, second: number): number => first - second);
            shared.push(sorted);
            maximumReferences = Math.max(maximumReferences, sorted.length);
        }
        const lengths: Array<number> = streams.map((stream: number): number => (rendered.get(stream) as Buffer).length);
        const lengthBits: number = this.bits(Math.max(...lengths));
        const objectBits: number = this.bits(Math.max(...streams.map((stream: number): number => mapping.get(stream) as number)));
        const sharedCountBits: number = this.bits(maximumReferences);
        const sharedIdBits: number = this.bits(maximumId);
        const bits: BitWriter = new BitWriter();
        bits.write(mapping.get(streams[0]) as number, 32);
        bits.write(offsets.get(streams[0]) as number, 32);
        bits.write(streams.length, 32);
        bits.write(objectBits, 16);
        bits.write(0, 16);
        bits.write(lengthBits, 16);
        bits.write(sharedCountBits, 16);
        for (const stream of streams) {
            bits.write(mapping.get(stream) as number, objectBits);
        }
        for (let index: number = 0; index < streams.length; index++) {
            bits.write(0, 0);
        }
        for (const length of lengths) {
            bits.write(length, lengthBits);
        }
        for (const references of shared) {
            bits.write(references.length, sharedCountBits);
        }
        for (const references of shared) {
            for (const id of references) {
                bits.write(id, sharedIdBits);
            }
        }
        bits.align();
        return bits.finish();
    }

    private thumbnailHint(group: HintGroup, source: SourcePdf, rendered: ReadonlyMap<number, Buffer>,
        mapping: ReadonlyMap<number, number>, offsets: ReadonlyMap<number, number>): Buffer {
        if (group.pages === undefined || group.pageGroups === undefined || group.shared === undefined) {
            throw new Error("The thumbnail hint group is incomplete");
        }
        const lengths: Array<number> = group.pageGroups.map((objects: ReadonlyArray<number>): number => this.lengthOf(objects, rendered));
        const counts: Array<number> = group.pageGroups.map((objects: ReadonlyArray<number>): number => objects.length);
        const gaps: Array<number> = [];
        let previous: number = -1;
        for (const page of group.pages) {
            gaps.push(source.pages.indexOf(page) - previous - 1);
            previous = source.pages.indexOf(page);
        }
        const minimumLength: number = Math.min(...lengths);
        const lengthBits: number = this.bits(Math.max(...lengths) - minimumLength);
        const minimumCount: number = Math.min(...counts);
        const countBits: number = this.bits(Math.max(...counts) - minimumCount);
        const gapBits: number = this.bits(Math.max(...gaps));
        const first: number = group.pageGroups[0][0];
        const sharedLength: number = this.lengthOf(group.shared, rendered);
        const bits: BitWriter = new BitWriter();
        bits.write(mapping.get(first) as number, 32);
        bits.write(offsets.get(first) as number, 32);
        bits.write(group.pages.length, 32);
        bits.write(gapBits, 16);
        bits.write(minimumLength, 32);
        bits.write(lengthBits, 16);
        bits.write(minimumCount, 32);
        bits.write(countBits, 16);
        bits.write(group.shared.length === 0 ? 0 : mapping.get(group.shared[0]) as number, 32);
        bits.write(group.shared.length === 0 ? 0 : offsets.get(group.shared[0]) as number, 32);
        bits.write(group.shared.length, 32);
        bits.write(sharedLength, 32);
        for (const gap of gaps) {
            bits.write(gap, gapBits);
        }
        for (const count of counts) {
            bits.write(count - minimumCount, countBits);
        }
        for (const length of lengths) {
            bits.write(length - minimumLength, lengthBits);
        }
        bits.align();
        return bits.finish();
    }

    private hintObject(number: number, hint: HintData): Buffer {
        let positions: string = " /S " + this.fixed(hint.sharedOffset);
        for (const [key, position] of hint.positions) {
            positions += " /" + key + " " + this.fixed(position);
        }
        const dictionary: Buffer = Buffer.from("<< /Length " + this.fixed(hint.bytes.length) + positions + " >>\nstream\n", "latin1");
        return Buffer.concat([
            Buffer.from(number + " 0 obj\n", "latin1"),
            dictionary,
            hint.bytes,
            Buffer.from("\nendstream\nendobj\n", "latin1")
        ]);
    }

    private linearObject(number: number, length: number, hintOffset: number, hintLength: number,
        firstPage: number, endFirstPage: number, pages: number, mainEntry: number, openingPage: number): Buffer {
        const pageEntry: string = openingPage === 0 ? "" : " /P " + this.fixed(openingPage);
        const body: string = number + " 0 obj\n<< /Linearized 1.0 /L " + this.fixed(length)
            + " /H [" + this.fixed(hintOffset) + " " + this.fixed(hintLength) + "] /O " + this.fixed(firstPage)
            + " /E " + this.fixed(endFirstPage) + " /N " + this.fixed(pages)
            + " /T " + this.fixed(mainEntry) + pageEntry + " >>\nendobj\n";
        return Buffer.from(body, "latin1");
    }

    private mainXref(groupTwo: ReadonlyArray<number>, offsets: ReadonlyMap<number, number>,
        firstXrefOffset: number = 0): Buffer {
        let text: string = "xref\n0 " + (groupTwo.length + 1) + "\n0000000000 65535 f \n";
        for (const old of groupTwo) {
            const offset: number = offsets.get(old) ?? 0;
            text += this.offset(offset) + " 00000 n \n";
        }
        const size: number = groupTwo.length + 1;
        text += "trailer\n<< /Size " + size + " >>\nstartxref\n" + this.fixed(firstXrefOffset)
            + "\n%%EOF\n";
        return Buffer.from(text, "latin1");
    }

    private firstXref(firstNumber: number, maximum: number, offsets: ReadonlyMap<number, number>,
        mainOffset: number, root: number, identifier: string, info?: number): Buffer {
        let text: string = "xref\n" + firstNumber + " " + (maximum - firstNumber + 1) + "\n";
        for (let object: number = firstNumber; object <= maximum; object++) {
            const offset: number = offsets.get(object) ?? 0;
            text += this.offset(offset) + " 00000 n \n";
        }
        text += "trailer\n<< /Size " + this.fixed(maximum + 1) + " /Prev " + this.fixed(mainOffset)
            + " /Root " + this.fixed(root) + " 0 R /ID [" + identifier + "]"
            + (info === undefined ? "" : " /Info " + this.fixed(info) + " 0 R") + " >>\n";
        return Buffer.from(text, "latin1");
    }

    private renderObject(number: number, body: Buffer, mapping: ReadonlyMap<number, number>): Buffer {
        return Buffer.concat([
            Buffer.from(number + " 0 obj\n", "latin1"),
            this.renumber(body, mapping),
            Buffer.from("\nendobj\n", "latin1")
        ]);
    }

    private objectStream(number: number, list: ReadonlyArray<number>, bodies: ReadonlyMap<number, Buffer>,
        mapping: ReadonlyMap<number, number>): Buffer {
        // §7.5.7: pairs of object number and offset from /First, then the objects themselves.
        const pieces: Array<Buffer> = [];
        let index: string = "";
        let offset: number = 0;
        for (const member of list) {
            const body: Buffer = bodies.get(member) as Buffer;
            index += (mapping.get(member) as number) + " " + offset + "\n";
            pieces.push(body, Buffer.from("\n", "latin1"));
            offset += body.length + 1;
        }
        const header: Buffer = Buffer.from(index, "latin1");
        const payload: Buffer = deflateSync(Buffer.concat([header, ...pieces]));
        return Buffer.concat([
            Buffer.from(number + " 0 obj\n<< /Type /ObjStm /N " + list.length + " /First " + header.length
                + " /Filter /FlateDecode /Length " + payload.length + " >>\nstream\n", "latin1"),
            payload,
            Buffer.from("\nendstream\nendobj\n", "latin1")
        ]);
    }

    private xrefObject(number: number, first: number, rows: ReadonlyArray<XrefRow>, size: number, extra: string, tail: string): Buffer {
        // Without a filter the length of the stream is known before the offsets are, as the layout needs.
        const data: Buffer = Buffer.alloc(rows.length * 7);
        for (let index: number = 0; index < rows.length; index++) {
            const row: XrefRow = rows[index];
            data.writeUInt8(row[0], index * 7);
            data.writeUInt32BE(row[1], index * 7 + 1);
            data.writeUInt16BE(row[2], index * 7 + 5);
        }
        return Buffer.concat([
            Buffer.from(number + " 0 obj\n<< /Type /XRef /Size " + this.fixed(size) + " /W [1 4 2] /Index [" + this.fixed(first) + " "
                + this.fixed(rows.length) + "] /Length " + this.fixed(data.length) + extra + " >>\nstream\n", "latin1"),
            data,
            Buffer.from("\nendstream\nendobj\n" + tail, "latin1")
        ]);
    }

    private renumber(body: Buffer, mapping: ReadonlyMap<number, number>): Buffer {
        const tokens: ReadonlyArray<PdfToken> = this.tokens(body);
        const replacements: Array<readonly [number, number, Buffer]> = [];
        for (let index: number = 0; index + 2 < tokens.length; index++) {
            const object: PdfToken = tokens[index];
            const generation: PdfToken = tokens[index + 1];
            const reference: PdfToken = tokens[index + 2];
            if (object.kind === "number" && generation.kind === "number"
                && reference.kind === "word" && reference.value === "R") {
                const mapped: number | undefined = mapping.get(Number(object.value));
                if (mapped === undefined) {
                    throw new Error("The PDF contains a reference to missing object " + object.value);
                }
                replacements.push([object.start, reference.end, Buffer.from(mapped + " 0 R", "latin1")]);
                index += 2;
            }
        }
        const pieces: Array<Buffer> = [];
        let position: number = 0;
        for (const replacement of replacements) {
            pieces.push(body.subarray(position, replacement[0]), replacement[2]);
            position = replacement[1];
        }
        pieces.push(body.subarray(position));
        return Buffer.concat(pieces);
    }

    private verify(output: Buffer, linearNumber: number, hintNumber: number, fileLength: number,
        hintOffset: number, hintLength: number, firstXrefOffset: number, mainXrefOffset: number,
        endFirstPage: number, mainEntry: number, offsets: ReadonlyMap<number, number>,
        mapping: ReadonlyMap<number, number>, firstMarker: string, mainMarker: string): void {
        if (output.length !== fileLength) {
            throw new Error("The linearized PDF length does not match /L");
        }
        const markerAt: (number: number, text: string) => boolean = (number: number, text: string): boolean =>
            output.subarray(number, number + Buffer.byteLength(text, "latin1")).toString("latin1") === text;
        if (!markerAt(firstXrefOffset, firstMarker) || !markerAt(mainXrefOffset, mainMarker)) {
            throw new Error("A linearized cross-reference section is at the wrong offset");
        }
        if (!markerAt(hintOffset, hintNumber + " 0 obj\n")) {
            throw new Error("The primary hint stream is at the wrong offset");
        }
        if (output.subarray(hintOffset, hintOffset + hintLength).length !== hintLength) {
            throw new Error("The primary hint stream has the wrong length");
        }
        if (mainEntry < mainXrefOffset || mainEntry >= mainXrefOffset + 32
            || endFirstPage > mainXrefOffset || linearNumber < 1) {
            throw new Error("The linearization dictionary offsets are invalid");
        }
        for (const [old, number] of mapping) {
            const offset: number | undefined = offsets.get(old);
            if (offset !== undefined && !markerAt(offset, number + " 0 obj\n")) {
                throw new Error("The linearized cross-reference entry for object " + number + " is invalid");
            }
        }
    }

    private closure(objects: ReadonlyMap<number, PdfObject>, roots: ReadonlyArray<number>,
        blocked: ReadonlySet<number>, keep: number | undefined,
        omitted?: ReadonlyMap<number, ReadonlySet<number>>): Array<number> {
        const result: Array<number> = [];
        const seen: Set<number> = new Set<number>();
        const queue: Array<number> = [...roots];
        let cursor: number = 0;
        while (cursor < queue.length) {
            const number: number = queue[cursor++];
            if (seen.has(number) || (blocked.has(number) && number !== keep)) {
                continue;
            }
            const object: PdfObject | undefined = objects.get(number);
            if (object === undefined) {
                throw new Error("The PDF refers to missing object " + number);
            }
            seen.add(number);
            result.push(number);
            const skip: ReadonlySet<number> | undefined = omitted?.get(number);
            for (const reference of object.references) {
                if ((skip === undefined || !skip.has(reference)) && !seen.has(reference) && (!blocked.has(reference) || reference === keep)) {
                    queue.push(reference);
                }
            }
        }
        return result;
    }

    private tokens(bytes: Buffer): Array<PdfToken> {
        const tokens: Array<PdfToken> = [];
        let position: number = 0;
        while (position < bytes.length) {
            const byte: number = bytes[position];
            if (this.white(byte)) {
                position++;
                continue;
            }
            if (byte === 0x25) {
                position++;
                while (position < bytes.length && bytes[position] !== LINE_FEED && bytes[position] !== CARRIAGE_RETURN) {
                    position++;
                }
                continue;
            }
            if (byte === 0x2F) {
                const start: number = position++;
                while (position < bytes.length && !this.white(bytes[position]) && !this.delimiter(bytes[position])) {
                    position++;
                }
                tokens.push({ kind: "name", value: bytes.subarray(start + 1, position).toString("latin1"), start, end: position });
                continue;
            }
            if (byte === 0x28) {
                const start: number = position;
                position = this.literalEnd(bytes, position);
                tokens.push({ kind: "word", value: "", start, end: position });
                continue;
            }
            if (byte === 0x3C && position + 1 < bytes.length && bytes[position + 1] === 0x3C) {
                tokens.push({ kind: "delimiter", value: "<<", start: position, end: position + 2 });
                position += 2;
                continue;
            }
            if (byte === 0x3E && position + 1 < bytes.length && bytes[position + 1] === 0x3E) {
                tokens.push({ kind: "delimiter", value: ">>", start: position, end: position + 2 });
                position += 2;
                continue;
            }
            if (byte === 0x3C) {
                const start: number = position++;
                while (position < bytes.length && bytes[position] !== 0x3E) {
                    position++;
                }
                if (position >= bytes.length) {
                    throw new Error("A hexadecimal string is not terminated");
                }
                position++;
                tokens.push({ kind: "word", value: "", start, end: position });
                continue;
            }
            if (this.delimiter(byte)) {
                tokens.push({ kind: "delimiter", value: String.fromCharCode(byte), start: position, end: position + 1 });
                position++;
                continue;
            }
            const start: number = position;
            while (position < bytes.length && !this.white(bytes[position]) && !this.delimiter(bytes[position])) {
                position++;
            }
            const value: string = bytes.subarray(start, position).toString("latin1");
            if (value === STREAM) {
                break;
            }
            tokens.push({ kind: /^[+-]?[0-9]+(?:\.[0-9]+)?$/.test(value) ? "number" : "word", value, start, end: position });
        }
        return tokens;
    }

    private streamMarker(bytes: Buffer): { offset: number; length: number } | undefined {
        const tokens: ReadonlyArray<PdfToken> = this.tokens(bytes);
        let position: number = tokens.length === 0 ? 0 : tokens[tokens.length - 1].end;
        while (position < bytes.length && this.white(bytes[position])) {
            position++;
        }
        const tail: string = bytes.subarray(position).toString("latin1");
        const match: RegExpMatchArray | null = tail.match(/^stream(?:\r?\n|\r)/);
        return match === null ? undefined : { offset: position, length: match[0].length };
    }

    private literalEnd(bytes: Buffer, start: number): number {
        let depth: number = 1;
        let position: number = start + 1;
        while (position < bytes.length) {
            const byte: number = bytes[position++];
            if (byte === 0x5C) {
                if (position < bytes.length) {
                    const escaped: number = bytes[position];
                    position++;
                    if (escaped === CARRIAGE_RETURN && position < bytes.length && bytes[position] === LINE_FEED) {
                        position++;
                    }
                }
            } else if (byte === 0x28) {
                depth++;
            } else if (byte === 0x29) {
                depth--;
                if (depth === 0) {
                    return position;
                }
            }
        }
        throw new Error("A literal string is not terminated");
    }

    private references(tokens: ReadonlyArray<PdfToken>): Array<number> {
        const result: Array<number> = [];
        for (let index: number = 0; index + 2 < tokens.length; index++) {
            const object: PdfToken = tokens[index];
            const generation: PdfToken = tokens[index + 1];
            const reference: PdfToken = tokens[index + 2];
            if (object.kind === "number" && generation.kind === "number"
                && reference.kind === "word" && reference.value === "R") {
                result.push(Number(object.value));
                index += 2;
            }
        }
        return result;
    }

    private referenceAfterName(object: PdfObject, name: string): number {
        const value: number | undefined = this.referenceAfterNameOptional(object, name);
        if (value === undefined) {
            throw new Error("PDF object " + object.number + " is missing /" + name);
        }
        return value;
    }

    private referenceAfterNameOptional(object: PdfObject, name: string): number | undefined {
        const tokens: ReadonlyArray<PdfToken> = object.tokens;
        for (let index: number = 0; index + 3 < tokens.length; index++) {
            if (tokens[index].kind !== "name" || tokens[index].value !== name) {
                continue;
            }
            if (tokens[index + 1].kind === "number" && tokens[index + 2].kind === "number"
                && tokens[index + 3].kind === "word" && tokens[index + 3].value === "R"
                ) {
                return Number(tokens[index + 1].value);
            }
        }
        return undefined;
    }

    private pageChildren(object: PdfObject, objects: ReadonlyMap<number, PdfObject>): ReadonlyArray<number> {
        const tokens: ReadonlyArray<PdfToken> = object.tokens;
        for (let index: number = 0; index + 1 < tokens.length; index++) {
            if (tokens[index].kind !== "name" || tokens[index].value !== "Kids") {
                continue;
            }
            if (tokens[index + 1].value === "[") {
                return this.referencesAfterName(object, "Kids");
            }
            if (tokens[index + 1].kind === "number" && tokens[index + 2]?.kind === "number"
                && tokens[index + 3]?.kind === "word" && tokens[index + 3].value === "R") {
                const holder: PdfObject | undefined = objects.get(Number(tokens[index + 1].value));
                if (holder !== undefined && holder.body.toString("latin1").trimStart().startsWith("[")) {
                    return holder.references;
                }
            }
        }
        throw new Error("PDF object " + object.number + " is missing /Kids");
    }

    private destinationRoot(catalog: PdfObject, objects: ReadonlyMap<number, PdfObject>): number | undefined {
        const direct: number | undefined = this.referenceAfterNameOptional(catalog, "Dests");
        if (direct !== undefined) {
            return direct;
        }
        for (const reference of this.referencesAfterName(catalog, "Names")) {
            const names: PdfObject | undefined = objects.get(reference);
            if (names !== undefined) {
                const destinations: number | undefined = this.referenceAfterNameOptional(names, "Dests");
                if (destinations !== undefined) {
                    return destinations;
                }
            }
        }
        return undefined;
    }

    private namesEntry(catalog: PdfObject, objects: ReadonlyMap<number, PdfObject>, name: string): number | undefined {
        const direct: number | undefined = this.referenceAfterNameOptional(catalog, name);
        if (direct !== undefined) {
            return direct;
        }
        for (const reference of this.referencesAfterName(catalog, "Names")) {
            const names: PdfObject | undefined = objects.get(reference);
            if (names !== undefined) {
                const entry: number | undefined = this.referenceAfterNameOptional(names, name);
                if (entry !== undefined) {
                    return entry;
                }
            }
        }
        return undefined;
    }

    private contentStreams(object: PdfObject, objects: ReadonlyMap<number, PdfObject>): Array<number> {
        const result: Array<number> = [];
        for (const reference of this.referencesAfterName(object, "Contents")) {
            const content: PdfObject | undefined = objects.get(reference);
            if (content === undefined) {
                throw new Error("A page refers to missing content object " + reference);
            }
            const text: string = content.body.toString("latin1").trimStart();
            if (text.startsWith("[")) {
                result.push(...content.references);
            } else {
                result.push(reference);
            }
        }
        return result;
    }

    private referencesAfterName(object: PdfObject, name: string): Array<number> {
        const tokens: ReadonlyArray<PdfToken> = object.tokens;
        for (let index: number = 0; index + 1 < tokens.length; index++) {
            if (tokens[index].kind !== "name" || tokens[index].value !== name) {
                continue;
            }
            const start: number = index + 1;
            const first: PdfToken = tokens[start];
            if (first.value === "[") {
                const result: Array<number> = [];
                let depth: number = 1;
                for (let item: number = start + 1; item < tokens.length; item++) {
                    const token: PdfToken = tokens[item];
                    if (token.value === "[") {
                        depth++;
                    } else if (token.value === "]") {
                        depth--;
                        if (depth === 0) {
                            return result;
                        }
                    } else if (depth > 0 && token.kind === "number" && tokens[item + 1]?.kind === "number"
                        && tokens[item + 2]?.kind === "word" && tokens[item + 2].value === "R") {
                        result.push(Number(token.value));
                        item += 2;
                    }
                }
                return result;
            }
            if (first.kind === "number" && tokens[start + 1]?.kind === "number"
                && tokens[start + 2]?.kind === "word" && tokens[start + 2].value === "R"
                ) {
                return [Number(first.value)];
            }
            return this.referencesInDictionaryValue(tokens, start);
        }
        return [];
    }

    private referencesInDictionaryValue(tokens: ReadonlyArray<PdfToken>, start: number): Array<number> {
        if (tokens[start]?.value !== "<<") {
            return [];
        }
        const result: Array<number> = [];
        let depth: number = 1;
        for (let item: number = start + 1; item < tokens.length; item++) {
            const token: PdfToken = tokens[item];
            if (token.value === "<<") {
                depth++;
            } else if (token.value === ">>") {
                depth--;
                if (depth === 0) {
                    return result;
                }
            } else if (token.kind === "number" && tokens[item + 1]?.kind === "number"
                && tokens[item + 2]?.kind === "word" && tokens[item + 2].value === "R"
                ) {
                result.push(Number(token.value));
                item += 2;
            }
        }
        return result;
    }

    private openingPage(catalog: PdfObject, objects: ReadonlyMap<number, PdfObject>, pages: ReadonlyArray<number>): number {
        const references: ReadonlyArray<number> = this.referencesAfterName(catalog, "OpenAction");
        if (references.length === 0) {
            return pages[0];
        }
        for (const reference of references) {
            if (pages.includes(reference)) {
                return reference;
            }
            const action: PdfObject | undefined = objects.get(reference);
            if (action !== undefined) {
                for (const target of action.references) {
                    if (pages.includes(target)) {
                        return target;
                    }
                }
            }
        }
        throw new Error("The catalog OpenAction cannot be resolved to a page");
    }

    private integerAfterName(object: PdfObject, name: string): number {
        const tokens: ReadonlyArray<PdfToken> = object.tokens;
        for (let index: number = 0; index + 1 < tokens.length; index++) {
            if (tokens[index].kind === "name" && tokens[index].value === name && tokens[index + 1].kind === "number") {
                const value: number = Number(tokens[index + 1].value);
                if (Number.isSafeInteger(value)) {
                    return value;
                }
                break;
            }
        }
        throw new Error("Object " + object.number + " has no integer /" + name);
    }

    private integerArrayAfterName(object: PdfObject, name: string): ReadonlyArray<number> {
        const value: ReadonlyArray<number> | undefined = this.integersAfterNameOptional(object, name);
        if (value === undefined) {
            throw new Error("Object " + object.number + " has no array /" + name);
        }
        return value;
    }

    private integersAfterNameOptional(object: PdfObject, name: string): ReadonlyArray<number> | undefined {
        const tokens: ReadonlyArray<PdfToken> = object.tokens;
        for (let index: number = 0; index + 1 < tokens.length; index++) {
            if (tokens[index].kind !== "name" || tokens[index].value !== name || tokens[index + 1].value !== "[") {
                continue;
            }
            const values: Array<number> = [];
            for (let item: number = index + 2; item < tokens.length && tokens[item].value !== "]"; item++) {
                if (tokens[item].kind !== "number") {
                    throw new Error("Object " + object.number + " has a non-integer /" + name + " item");
                }
                values.push(Number(tokens[item].value));
            }
            return values;
        }
        return undefined;
    }

    private streamInteger(data: Buffer, position: number, width: number): number {
        if (position + width > data.length) {
            throw new Error("A cross-reference stream ends in the middle of an entry");
        }
        let value: number = 0;
        for (let index: number = 0; index < width; index++) {
            value = value * 256 + data[position + index];
        }
        return value;
    }

    private asciiHex(encoded: Buffer): Buffer {
        const text: string = encoded.toString("latin1").replace(/\s/g, "").replace(/>.*$/, "");
        if (!/^[0-9A-Fa-f]*$/.test(text)) {
            throw new Error("A structural ASCIIHex stream is invalid");
        }
        const even: string = text.length % 2 === 0 ? text : text + "0";
        return Buffer.from(even, "hex");
    }

    private ascii85(encoded: Buffer): Buffer {
        let text: string = encoded.toString("latin1").replace(/\s/g, "");
        if (text.startsWith("<~")) {
            text = text.substring(2);
        }
        if (text.endsWith("~>")) {
            text = text.substring(0, text.length - 2);
        }
        if (!/^[\x21-\x75z]*$/.test(text)) {
            throw new Error("A structural ASCII85 stream is invalid");
        }
        const bytes: Array<number> = [];
        for (let position: number = 0; position < text.length;) {
            if (text[position] === "z") {
                bytes.push(0, 0, 0, 0);
                position++;
                continue;
            }
            const end: number = Math.min(position + 5, text.length);
            const group: string = text.substring(position, end);
            position = end;
            let value: number = 0;
            for (let index: number = 0; index < 5; index++) {
                const digit: number = index < group.length ? group.charCodeAt(index) - 33 : 84;
                if (digit < 0 || digit > 84) {
                    throw new Error("A structural ASCII85 stream is invalid");
                }
                value = value * 85 + digit;
            }
            const decoded: Array<number> = [
                Math.floor(value / 0x1000000) % 256,
                Math.floor(value / 0x10000) % 256,
                Math.floor(value / 0x100) % 256,
                value % 256
            ];
            const count: number = group.length - 1;
            bytes.push(...decoded.slice(0, count));
        }
        return Buffer.from(bytes);
    }

    private lzw(encoded: Buffer, object: PdfObject, filterIndex: number): Buffer {
        const table: Array<Buffer> = [];
        for (let value: number = 0; value < 256; value++) {
            table.push(Buffer.from([value]));
        }
        table.push(Buffer.alloc(0), Buffer.alloc(0));
        let next: number = 258;
        let width: number = 9;
        let bit: number = 0;
        let previous: Buffer | undefined;
        const output: Array<Buffer> = [];
        const early: number = this.dictionaryInteger(this.decodeParameters(object, filterIndex), "EarlyChange", 1);
        while (bit + width <= encoded.length * 8) {
            const code: number = this.readBits(encoded, bit, width);
            bit += width;
            if (code === 257) {
                return Buffer.concat(output);
            }
            if (code === 256) {
                table.length = 258;
                next = 258;
                width = 9;
                previous = undefined;
                continue;
            }
            let entry: Buffer;
            if (code < table.length) {
                entry = table[code];
            } else if (code === next && previous !== undefined) {
                entry = Buffer.concat([previous, previous.subarray(0, 1)]);
            } else {
                throw new Error("A structural LZW stream contains an invalid code");
            }
            output.push(entry);
            if (previous !== undefined && table.length < 4096) {
                table.push(Buffer.concat([previous, entry.subarray(0, 1)]));
                next++;
                if (width < 12 && next + early >= Math.pow(2, width)) {
                    width++;
                }
            }
            previous = entry;
        }
        throw new Error("A structural LZW stream has no end code");
    }

    private readBits(bytes: Buffer, offset: number, length: number): number {
        let value: number = 0;
        for (let index: number = 0; index < length; index++) {
            const bit: number = offset + index;
            value = value * 2 + ((bytes[Math.floor(bit / 8)] >> (7 - bit % 8)) & 1);
        }
        return value;
    }

    private runLength(encoded: Buffer): Buffer {
        const bytes: Array<number> = [];
        for (let position: number = 0; position < encoded.length;) {
            const length: number = encoded[position++];
            if (length === 128) {
                return Buffer.from(bytes);
            }
            if (length <= 127) {
                if (position + length + 1 > encoded.length) {
                    throw new Error("A structural RunLength stream is invalid");
                }
                bytes.push(...encoded.subarray(position, position + length + 1));
                position += length + 1;
            } else {
                if (position >= encoded.length) {
                    throw new Error("A structural RunLength stream is invalid");
                }
                const repeated: number = encoded[position++];
                const count: number = 257 - length;
                for (let index: number = 0; index < count; index++) {
                    bytes.push(repeated);
                }
            }
        }
        throw new Error("A structural RunLength stream has no end marker");
    }

    private nameAfter(object: PdfObject, name: string): string | undefined {
        const tokens: ReadonlyArray<PdfToken> = object.tokens;
        for (let index: number = 0; index + 1 < tokens.length; index++) {
            if (tokens[index].kind === "name" && tokens[index].value === name && tokens[index + 1].kind === "name") {
                return tokens[index + 1].value;
            }
        }
        return undefined;
    }

    private namesAfterName(object: PdfObject, name: string): Array<string> {
        const direct: string | undefined = this.nameAfter(object, name);
        if (direct !== undefined) {
            return [direct];
        }
        const tokens: ReadonlyArray<PdfToken> = object.tokens;
        for (let index: number = 0; index + 1 < tokens.length; index++) {
            if (tokens[index].kind !== "name" || tokens[index].value !== name || tokens[index + 1].value !== "[") {
                continue;
            }
            const result: Array<string> = [];
            for (let item: number = index + 2; item < tokens.length && tokens[item].value !== "]"; item++) {
                if (tokens[item].kind !== "name") {
                    throw new Error("Object " + object.number + " has a non-name /" + name + " item");
                }
                result.push(tokens[item].value);
            }
            return result;
        }
        return [];
    }

    private valueAfterName(object: PdfObject, name: string): Buffer | undefined {
        const tokens: ReadonlyArray<PdfToken> = object.tokens;
        for (let index: number = 0; index + 1 < tokens.length; index++) {
            if (tokens[index].kind !== "name" || tokens[index].value !== name) {
                continue;
            }
            const start: number = index + 1;
            const first: PdfToken = tokens[start];
            let end: number = first.end;
            if (first.kind === "number" && tokens[start + 1]?.kind === "number"
                && tokens[start + 2]?.kind === "word" && tokens[start + 2].value === "R") {
                end = tokens[start + 2].end;
            } else if (first.value === "[" || first.value === "<<") {
                const open: string = first.value;
                const close: string = open === "[" ? "]" : ">>";
                let depth: number = 1;
                for (let item: number = start + 1; item < tokens.length; item++) {
                    if (tokens[item].value === open) {
                        depth++;
                    } else if (tokens[item].value === close) {
                        depth--;
                        if (depth === 0) {
                            end = tokens[item].end;
                            break;
                        }
                    }
                }
            }
            return object.body.subarray(first.start, end);
        }
        return undefined;
    }

    private completePage(body: Buffer, inherited: ReadonlyMap<string, Buffer>): Buffer {
        const temporary: PdfObject = {
            number: 0,
            offset: 0,
            body,
            references: [],
            tokens: this.tokens(body)
        };
        const additions: Array<Buffer> = [];
        for (const attribute of PAGE_ATTRIBUTES) {
            if (this.valueAfterName(temporary, attribute) === undefined) {
                const value: Buffer | undefined = inherited.get(attribute);
                if (value !== undefined) {
                    additions.push(Buffer.from(" /" + attribute + " ", "latin1"), value);
                }
            }
        }
        if (additions.length === 0) {
            return body;
        }
        const close: number = body.lastIndexOf(Buffer.from(">>", "latin1"));
        if (close < 0) {
            throw new Error("A page object has no dictionary end");
        }
        return Buffer.concat([body.subarray(0, close), ...additions, body.subarray(close)]);
    }

    private white(byte: number): boolean {
        return byte === 0 || byte === TAB || byte === LINE_FEED || byte === FORM_FEED || byte === CARRIAGE_RETURN || byte === SPACE;
    }

    private delimiter(byte: number): boolean {
        return "()<>[]{}/%".includes(String.fromCharCode(byte));
    }

    private lengthOf(objects: ReadonlyArray<number>, rendered: ReadonlyMap<number, Buffer>): number {
        return objects.reduce((length: number, object: number): number => length + (rendered.get(object) as Buffer).length, 0);
    }

    private bits(value: number): number {
        if (value === 0) {
            return 0;
        }
        return Math.floor(Math.log2(value)) + 1;
    }

    private fixed(value: number): string {
        if (!Number.isSafeInteger(value) || value < 0 || value > MAX_OFFSET) {
            throw new Error("A linearized PDF offset is outside the supported range");
        }
        return String(value).padStart(10, "0");
    }

    private offset(value: number): string {
        if (value < 0 || value > MAX_OFFSET) {
            throw new Error("A linearized PDF cross-reference offset is invalid");
        }
        return String(value).padStart(10, "0");
    }

    private emptyMap(numbers: ReadonlyArray<number>): Map<number, number> {
        return new Map<number, number>(numbers.map((number: number): [number, number] => [number, 0]));
    }

    private numericOffsets(offsets: ReadonlyMap<number, number>, objects: ReadonlyArray<number>): Map<number, number> {
        const result: Map<number, number> = new Map<number, number>();
        for (const old of objects) {
            result.set(old, offsets.get(old) as number);
        }
        return result;
    }

}
