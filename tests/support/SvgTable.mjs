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

export class SvgTable {
    static document(content, attributes = "") {
        return "<svg version=\"1.1\" xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\"" + attributes + ">" + content
            + "</svg>";
    }

    static build(records) {
        // Each record has its first and last glyph and a document, text or gzip data; equal documents are stored once.
        const documents = [...new Set(records.map((record) => record[2]))];
        const data = documents.map((item) => (Buffer.isBuffer(item) ? item : Buffer.from(item, "utf8")));
        const start = 2 + 12 * records.length;
        const list = Buffer.alloc(start);
        list.writeUInt16BE(records.length, 0);
        records.forEach(([first, last, document], i) => {
            const index = documents.indexOf(document);
            list.writeUInt16BE(first, 2 + 12 * i);
            list.writeUInt16BE(last, 4 + 12 * i);
            list.writeUInt32BE(data.slice(0, index).reduce((sum, item) => sum + item.length, start), 6 + 12 * i);
            list.writeUInt32BE(data[index].length, 10 + 12 * i);
        });
        const header = Buffer.alloc(10);
        header.writeUInt32BE(10, 2);
        return Buffer.concat([header, list, ...data]);
    }
}
