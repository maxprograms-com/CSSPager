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

import { existsSync, readdirSync, rmSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { run } from "node:test";
import { fileURLToPath } from "node:url";
import { ResultReporter } from "./support/ResultReporter.mjs";

class TestRunner {
    constructor() {
        this.folder = dirname(fileURLToPath(import.meta.url));
    }

    files(names) {
        const found = [];
        const visit = (folder) => {
            for (const entry of readdirSync(folder, { withFileTypes: true })) {
                const path = join(folder, entry.name);
                if (entry.isDirectory() && entry.name !== "output") {
                    visit(path);
                } else if (entry.name.endsWith(".test.mjs")) {
                    found.push(path);
                }
            }
        };
        visit(this.folder);
        return found.filter((path) => names.length === 0 || names.some((name) => basename(path).startsWith(name))).sort();
    }

    start(names) {
        if (!existsSync(resolve(this.folder, "..", "dist", "csspager.js"))) {
            console.error("dist/csspager.js is missing: run \"npm run build\" first");
            process.exitCode = 1;
            return;
        }
        const output = join(this.folder, "output");
        rmSync(output, { recursive: true, force: true });
        new ResultReporter(output).listen(run({ files: this.files(names), concurrency: true }));
    }
}

new TestRunner().start(process.argv.slice(2));
