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

import { Packed } from "./LayoutTable.mjs";

export class BaseTable {
    static coordinate(item) {
        // A number alone is format 1; a contour point makes it format 2 and a variation index, or null for none, format 3.
        if (typeof item === "number") {
            return Packed.at(Packed.pack(1, item));
        }
        return Packed.at(item.point !== undefined ? Packed.pack(2, item.value, item.point) : Packed.pack(3, item.value, Packed.at(item.index ?? undefined)));
    }

    static axis(scripts) {
        // Every script gives a coordinate for each baseline; the first script has the list of the tags.
        const names = Object.keys(scripts).sort();
        const tags = Object.keys(scripts[names[0]]).sort();
        const list = names.map((name) => {
            const values = Packed.pack(0, tags.length, tags.map((tag) => BaseTable.coordinate(scripts[name][tag])));
            return [Buffer.from(name, "latin1"), Packed.at(Packed.pack(Packed.at(values), Packed.at(undefined), 0))];
        });
        return Packed.pack(Packed.at(Packed.pack(tags.length, tags.map((tag) => Buffer.from(tag, "latin1")))), Packed.at(Packed.pack(names.length, list)));
    }

    static build({ horizontal, vertical, store }) {
        return Packed.pack(1, store === undefined ? 0 : 1, Packed.at(horizontal === undefined ? undefined : BaseTable.axis(horizontal)),
            Packed.at(vertical === undefined ? undefined : BaseTable.axis(vertical)), store === undefined ? [] : Packed.far(store));
    }
}
