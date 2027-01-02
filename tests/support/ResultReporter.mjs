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

import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { inspect } from "node:util";
import { DurationFormatter } from "./DurationFormatter.mjs";

const GREEN = "\u001b[32m";
const RED = "\u001b[31m";
const RESET = "\u001b[39m";
// Node compares two strings character by character with colors alone, which says nothing in a file; both strings come after it.
const CHARACTER_DIFF = /\u001b\[32mactual\u001b\[39m \u001b\[31mexpected\u001b\[39m\n\n.*\n/g;
const COLORS = /\u001b\[\d+m/g;
const LONGEST_LINE = 4000;

export class ResultReporter {
    constructor(folder) {
        // Each test set has a log of its own in this folder, with the name of the set.
        this.folder = folder;
        this.durations = new DurationFormatter();
        this.passed = 0;
        this.failed = 0;
        this.skipped = 0;
        this.sets = new Map();
        this.logs = new Set();
        this.start = performance.now();
    }

    setOf(data) {
        // SpecSuite starts the name of every case with that of its set; what a file writes or fails by itself has only the file.
        const named = /^\[([^\]]+)\] /.exec(data.name ?? "");
        const file = data.name?.endsWith(".test.mjs") ? data.name : data.file;
        return named !== null ? named[1] : file === undefined ? "other" : basename(file).replace(/\.test\.mjs$/, "");
    }

    count(data) {
        const set = this.setOf(data);
        if (!this.sets.has(set)) {
            this.sets.set(set, { passed: 0, failed: 0 });
        }
        return this.sets.get(set);
    }

    listen(stream) {
        // test:pass and test:fail wait for every earlier file, which leaves the screen silent.
        stream.on("test:complete", (data) => this.complete(data));
        stream.on("test:stderr", (data) => this.write(this.setOf(data), data.message));
        stream.on("test:stdout", (data) => this.write(this.setOf(data), data.message));
        stream.on("end", () => this.summary());
        // Without a reader the stream never ends.
        stream.resume();
    }

    complete(data) {
        // A test file is itself a test: its line would only repeat the results of the tests in it.
        if (data.name.endsWith(".test.mjs")
            && (data.details.passed || data.details.error.failureType === "subtestsFailed")) {
            return;
        }
        if (data.details.passed) {
            this.pass(data);
        } else {
            this.fail(data);
        }
    }

    pass(data) {
        if (data.skip !== undefined) {
            this.skipped++;
            this.line("-", "", data);
            return;
        }
        this.passed++;
        this.count(data).passed++;
        this.line("\u2714", GREEN, data);
    }

    fail(data) {
        this.failed++;
        this.count(data).failed++;
        process.exitCode = 1;
        this.line("\u2716", RED, data);
        this.write(this.setOf(data), "\u2716 " + data.name + "\n" + this.explain(data.details.error.cause ?? data.details.error) + "\n\n");
    }

    explain(error) {
        const text = inspect(error).replace(CHARACTER_DIFF, "").replace(COLORS, "");
        return text.split("\n").map((line) => (line.length <= LONGEST_LINE ? line
            : line.slice(0, LONGEST_LINE) + " ... " + (line.length - LONGEST_LINE) + " more characters")).join("\n");
    }

    line(mark, color, data) {
        const text = mark + " " + data.name + " (" + this.durations.format(data.details.duration_ms) + ")";
        console.log(process.stdout.isTTY && color !== "" ? color + text + RESET : text);
    }

    write(set, text) {
        mkdirSync(this.folder, { recursive: true });
        appendFileSync(join(this.folder, set + ".log"), text);
        this.logs.add(set);
    }

    table() {
        const row = (name, passed, failed) => "| " + name + " | " + passed + " | " + failed + " | " + (passed + failed) + " |\n";
        const sets = [...this.sets].sort((a, b) => (a[0] < b[0] ? -1 : 1));
        const path = join(this.folder, "results.md");
        mkdirSync(this.folder, { recursive: true });
        writeFileSync(path, "# Test results\n\n" + new Date().toLocaleString("sv") + "\n\n| Test file | Passed | Failed | Total |\n| --- | ---: | ---: | ---: |\n"
            + sets.map(([set, { passed, failed }]) => row(set, passed, failed)).join("") + row("**Total**", this.passed, this.failed));
        return path;
    }

    summary() {
        console.log("\npassed " + this.passed + ", failed " + this.failed + ", skipped " + this.skipped
            + ", time " + this.durations.format(performance.now() - this.start));
        console.log("results in " + this.table());
        if (this.logs.size > 0) {
            console.log("details in " + this.folder);
            for (const set of [...this.logs].sort()) {
                console.log("  " + set + ".log, failed " + (this.sets.get(set)?.failed ?? 0));
            }
        }
    }
}
