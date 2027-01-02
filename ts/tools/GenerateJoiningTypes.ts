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

import { writeFileSync } from "node:fs";
import { dirname, join, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";

const SOURCE_URL: string = "https://www.unicode.org/Public/UCD/latest/ucd/extracted/DerivedJoiningType.txt";
const LINE: RegExp = /^([0-9A-F]+)(?:\.\.([0-9A-F]+))?\s*;\s*([CDLRT])\b/;

interface JoiningRange {
    start: number;
    end: number;
    type: string;
}

class JoiningTypeGenerator {

    private readonly outputPath: string;

    constructor(outputPath: string) {
        this.outputPath = outputPath;
    }

    async run(): Promise<void> {
        const response: Response = await fetch(SOURCE_URL);
        if (!response.ok) {
            throw new Error("Failed to fetch " + SOURCE_URL + ": " + response.status + " " + response.statusText);
        }
        const ranges: Array<JoiningRange> = this.parse(await response.text());
        console.log("Read " + ranges.length + " joining type ranges");
        writeFileSync(this.outputPath, this.render(ranges), "utf8");
    }

    private parse(text: string): Array<JoiningRange> {
        const ranges: Array<JoiningRange> = [];
        for (const line of text.split("\n")) {
            const match: RegExpExecArray | null = LINE.exec(line);
            if (match === null) {
                continue;
            }
            const start: number = Number.parseInt(match[1], 16);
            const end: number = match[2] === undefined ? start : Number.parseInt(match[2], 16);
            ranges.push({ start, end, type: match[3] });
        }
        return ranges.sort((first: JoiningRange, second: JoiningRange) => first.start - second.start);
    }

    private render(ranges: ReadonlyArray<JoiningRange>): string {
        const header: string =
            "/*******************************************************************************\n" +
            " * Copyright (c) 2026-2027 Maxprograms.\n" +
            " *\n" +
            " * This program and the accompanying materials\n" +
            " * are made available under the terms of the Eclipse Public License 1.0\n" +
            " * which accompanies this distribution, and is available at\n" +
            " * https://www.eclipse.org/org/documents/epl-v10.html\n" +
            " *\n" +
            " * Contributors:\n" +
            " *     Maxprograms - initial API and implementation\n" +
            " *******************************************************************************/\n\n";
        const rows: Array<string> = ranges.map((range: JoiningRange) => "    [0x" + range.start.toString(16).toUpperCase() + ", 0x" + range.end.toString(16).toUpperCase() + ", \"" + range.type + "\"]");
        return header + "export const JOINING_TYPES: ReadonlyArray<readonly [number, number, string]> = [\n" + rows.join(",\n") + "\n];\n";
    }
}

const PACKAGE_ROOT: string = resolvePath(dirname(fileURLToPath(import.meta.url)), "..", "..");
try {
    await new JoiningTypeGenerator(join(PACKAGE_ROOT, "ts", "fonts", "generated", "JoiningTypes.ts")).run();
    console.log("Generated ts/fonts/generated/JoiningTypes.ts");
} catch (error) {
    console.error("Error generating the joining types table:", error);
    process.exitCode = 1;
}
