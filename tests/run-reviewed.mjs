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

import { readFileSync } from "node:fs";

class ReviewTable {
    files() {
        const text = readFileSync(new URL("REVIEW.md", import.meta.url), "utf8");
        // The standards have a runner of their own, run-standards.mjs.
        const sections = text.split(/^## /m).filter((section) => !section.startsWith("Unicode, font and PDF standards"));
        const rows = sections.join("").split(/\r?\n/).filter((line) => line.startsWith("|")).map((line) => line.split("|").map((cell) => cell.trim()));
        return rows.filter((row) => row[3] === "Reviewed").flatMap((row) => this.own(row[2]));
    }

    own(cell) {
        // What follows "cases in" are files of other specifications, which run with their own rows.
        const names = cell.replace(/cases in .*$/, "").split(",").map((name) => name.trim()).filter((name) => name !== "");
        return names.map((name) => name + ".test.mjs");
    }
}

process.argv.splice(2, process.argv.length, ...new ReviewTable().files());
await import("./run.mjs");
