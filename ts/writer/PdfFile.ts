/*******************************************************************************
 * Copyright (c) 2026 Maxprograms. All rights reserved.
 *
 * Licensed under the Business Source License 1.1 (the "License");
 * you may not use this file except in compliance with the License.
 *
 * Change Date: 2030-11-01
 * Change License: Mozilla Public License, v. 2.0
 *
 * Additional Use Grant:
 * You may make production use of the Licensed Work for personal use,
 * educational use, and academic research. "Personal use" means use by an
 * individual for their own purposes, and not on behalf of an employer, client
 * or other organization. You may also make production use of the Licensed Work
 * for trial purposes for a period of up to 30 days.
 *
 * You may obtain a copy of the License at https://spdx.org/licenses/BUSL-1.1.html
 * or in the LICENSE file provided in the root of this repository.
 *******************************************************************************/

import type { Hash } from "node:crypto";
import { createHash } from "node:crypto";
import { closeSync, ftruncateSync, mkdirSync, openSync, readSync, renameSync, unlinkSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import { deflateSync, inflateSync } from "node:zlib";
import { PdfLinearizer } from "./PdfLinearizer.js";
import { PdfSyntax } from "./PdfSyntax.js";

const HEADER: Buffer = Buffer.concat([Buffer.from("%PDF-2.0\n", "latin1"), Buffer.from([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A])]);
const UNWRITTEN: number = -1;
const PENDING: number = -2;
const OBJECT_STREAM_LIMIT: number = 100;
const LINE_FEED: Buffer = Buffer.from("\n", "latin1");

export class PdfFile {

    private readonly path: string;
    private readonly unfinished: string;
    private readonly linearize: boolean;
    private readonly descriptor: number;
    private readonly offsets: Array<number> = [0];
    private readonly lengths: Map<number, number> = new Map<number, number>();
    private readonly pending: Array<readonly [number, Buffer]> = [];
    private readonly members: Map<number, readonly [number, number]> = new Map<number, readonly [number, number]>();
    private readonly syntax: PdfSyntax = new PdfSyntax();
    private hash: Hash = createHash("md5");
    private position: number = 0;
    private open: boolean = true;
    private hashing: boolean = true;

    constructor(path: string, linearize: boolean) {
        // Each object goes to the file as soon as it is complete, so that a large document is never held in memory whole.
        // ISO 32000-2 §7.5.2: the header names version 2.0, and a comment of four binary bytes follows it.
        mkdirSync(dirname(path), { recursive: true });
        this.path = path;
        this.linearize = linearize;
        // A PDF from an earlier run may be at the path, and a run that stops has nothing to replace it with.
        this.unfinished = path + "." + process.pid + ".tmp";
        this.descriptor = openSync(this.unfinished, "w+");
        this.write(HEADER);
    }

    restart(): void {
        ftruncateSync(this.descriptor, 0);
        this.offsets.length = 1;
        this.lengths.clear();
        this.pending.length = 0;
        this.members.clear();
        this.position = 0;
        this.hash = createHash("md5");
        this.hashing = true;
        this.write(HEADER);
    }

    reserve(): number {
        this.offsets.push(UNWRITTEN);
        return this.offsets.length - 1;
    }

    set(object: number, body: string | Uint8Array): void {
        // §7.5.7: objects that are not streams are stored in object streams, which Flate compresses together.
        if (this.offsets[object] !== UNWRITTEN) {
            throw new Error("PDF object " + object + " is written twice");
        }
        this.offsets[object] = PENDING;
        this.pending.push([object, typeof body === "string" ? Buffer.from(body, "latin1") : Buffer.from(body)]);
        if (this.pending.length === OBJECT_STREAM_LIMIT) {
            this.flush();
        }
    }

    add(body: string | Uint8Array): number {
        const object: number = this.reserve();
        this.set(object, body);
        return object;
    }

    setStream(object: number, entries: string, data: Uint8Array, compress: boolean): void {
        // §7.3.8: the stream keyword is followed by a line feed, Length counts the bytes of the encoded data, and the end of
        // line before endstream is not part of them.
        const payload: Uint8Array = compress ? deflateSync(data) : data;
        const dictionary: string = "<<" + (entries.length > 0 ? " " + entries : "") + " /Length " + payload.length + (compress ? " /Filter /FlateDecode" : "") + " >>\nstream\n";
        this.put(object, Buffer.concat([Buffer.from(dictionary, "latin1"), payload, Buffer.from("\nendstream", "latin1")]));
    }

    addStream(entries: string, data: Uint8Array, compress: boolean): number {
        const object: number = this.reserve();
        this.setStream(object, entries, data, compress);
        return object;
    }

    read(object: number): Buffer {
        // What is written of an object: its body, with the stream when it has one.
        const member: readonly [number, number] | undefined = this.members.get(object);
        if (member !== undefined) {
            return this.member(member[0], member[1]);
        }
        const length: number | undefined = this.lengths.get(object);
        if (length === undefined) {
            const waiting: readonly [number, Buffer] | undefined = this.pending.find((item: readonly [number, Buffer]): boolean => item[0] === object);
            if (waiting === undefined) {
                throw new Error("PDF object " + object + " is read before it is written");
            }
            return waiting[1];
        }
        const body: Buffer = Buffer.alloc(length);
        const start: number = this.offsets[object] + Buffer.byteLength(object + " 0 obj\n", "latin1");
        let read: number = 0;
        while (read < length) {
            read += readSync(this.descriptor, body, read, length - read, start + read);
        }
        return body;
    }

    private member(container: number, position: number): Buffer {
        const stream: Buffer = this.read(container);
        const start: number = stream.indexOf("stream\n") + "stream\n".length;
        const dictionary: string = stream.toString("latin1", 0, start);
        const length: number = Number((/\/Length (\d+)/.exec(dictionary) as RegExpExecArray)[1]);
        const first: number = Number((/\/First (\d+)/.exec(dictionary) as RegExpExecArray)[1]);
        const data: Buffer = inflateSync(stream.subarray(start, start + length));
        const index: Array<number> = data.toString("latin1", 0, first).trim().split(/\s+/).map(Number);
        const next: number = 2 * position + 3;
        return data.subarray(first + index[2 * position + 1], next < index.length ? first + index[next] - 1 : data.length - 1);
    }

    finish(catalog: number): void {
        // §7.5.8: a cross-reference stream, whose trailer entries are in its dictionary, replaces the table and the trailer;
        // PdfFile needs the ID that PDF 2.0 requires, and §14.4 takes the identifier from the contents.
        this.flush();
        const missing: number = this.offsets.indexOf(UNWRITTEN);
        if (missing >= 0) {
            throw new Error("PDF object " + missing + " was reserved but never written");
        }
        const identifier: string = this.syntax.hex(this.hash.digest());
        this.hashing = false;
        const stream: number = this.reserve();
        const start: number = this.position;
        this.offsets[stream] = start;
        const count: number = this.offsets.length;
        const width: number = Math.max(1, Math.ceil(Math.log2(Math.max(start, count) + 1) / 8));
        const rowLength: number = 1 + width + 2;
        const rows: Buffer = Buffer.alloc(count * rowLength);
        for (let object: number = 0; object < count; object++) {
            const row: number = object * rowLength;
            const member: readonly [number, number] | undefined = this.members.get(object);
            if (object === 0) {
                rows.writeUInt16BE(65535, row + 1 + width);
            } else if (member !== undefined) {
                rows.writeUInt8(2, row);
                rows.writeUIntBE(member[0], row + 1, width);
                rows.writeUInt16BE(member[1], row + 1 + width);
            } else {
                rows.writeUInt8(1, row);
                rows.writeUIntBE(this.offsets[object], row + 1, width);
            }
        }
        const payload: Buffer = deflateSync(rows);
        this.write(Buffer.concat([
            Buffer.from(stream + " 0 obj\n<< /Type /XRef /Size " + count + " /W [1 " + width + " 2] /Root " + this.syntax.reference(catalog)
                + " /ID [" + identifier + " " + identifier + "] /Length " + payload.length + " /Filter /FlateDecode >>\nstream\n", "latin1"),
            payload,
            Buffer.from("\nendstream\nendobj\nstartxref\n" + start + "\n%%EOF\n", "latin1")
        ]));
        this.close();
        if (this.linearize) {
            // A failure leaves the unfinished file in place for discard(), so the target is only written once the linearized bytes exist.
            new PdfLinearizer().linearize(this.unfinished, this.path);
            unlinkSync(this.unfinished);
        } else {
            renameSync(this.unfinished, this.path);
        }
    }

    discard(): void {
        this.close();
        unlinkSync(this.unfinished);
    }

    private put(object: number, body: Uint8Array): void {
        // §7.3.10: "obj" and "endobj" around the object; §7.5.4: the cross-reference entry gives where "obj" starts.
        if (this.offsets[object] !== UNWRITTEN) {
            throw new Error("PDF object " + object + " is written twice");
        }
        this.offsets[object] = this.position;
        this.lengths.set(object, body.length);
        this.write(Buffer.from(object + " 0 obj\n", "latin1"));
        this.write(body);
        this.write(Buffer.from("\nendobj\n", "latin1"));
    }

    private flush(): void {
        if (this.pending.length === 0) {
            return;
        }
        // §7.5.7: pairs of object number and offset from /First, then the objects; the offset of the first object is 0.
        const container: number = this.reserve();
        const pieces: Array<Buffer> = [];
        let index: string = "";
        let offset: number = 0;
        for (let position: number = 0; position < this.pending.length; position++) {
            const [object, body]: readonly [number, Buffer] = this.pending[position];
            index += object + " " + offset + "\n";
            pieces.push(body, LINE_FEED);
            offset += body.length + 1;
            this.members.set(object, [container, position]);
        }
        const header: Buffer = Buffer.from(index, "latin1");
        const count: number = this.pending.length;
        this.pending.length = 0;
        this.setStream(container, "/Type /ObjStm /N " + count + " /First " + header.length, Buffer.concat([header, ...pieces]), true);
    }

    private close(): void {
        if (this.open) {
            this.open = false;
            closeSync(this.descriptor);
        }
    }

    private write(bytes: Uint8Array): void {
        if (this.hashing) {
            this.hash.update(bytes);
        }
        let written: number = 0;
        while (written < bytes.length) {
            written += writeSync(this.descriptor, bytes, written, bytes.length - written, this.position + written);
        }
        this.position += bytes.length;
    }
}
