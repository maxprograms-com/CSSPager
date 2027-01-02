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

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";

const DATA_URL: string = "https://www.unicode.org/Public/UCD/latest/ucd/emoji/emoji-variation-sequences.txt";
const ENTRY: RegExp = /^([0-9A-F]+)\s+FE0[EF]\s*;/;

class EmojiVariationDataGenerator {

    private readonly outputPath: string;

    constructor(outputPath: string) {
        this.outputPath = outputPath;
    }

    async run(): Promise<void> {
        // CSS Fonts 4 §9.3: font-variant-emoji affects only "the code points listed by Unicode as contributing to a Unicode
        // emoji presentation sequence", which are the base characters of this file.
        const response: Response = await fetch(DATA_URL);
        if (!response.ok) {
            throw new Error("Failed to fetch " + DATA_URL + ": " + response.status + " " + response.statusText);
        }
        const codes: Set<number> = new Set<number>();
        for (const line of (await response.text()).split("\n")) {
            const match: RegExpExecArray | null = ENTRY.exec(line);
            if (match !== null) {
                codes.add(Number.parseInt(match[1], 16));
            }
        }
        const ranges: Array<[number, number]> = [];
        for (const code of [...codes].sort((first: number, second: number) => first - second)) {
            const last: [number, number] | undefined = ranges[ranges.length - 1];
            if (last !== undefined && last[1] === code - 1) {
                last[1] = code;
            } else {
                ranges.push([code, code]);
            }
        }
        console.log("Read " + codes.size + " code points in " + ranges.length + " ranges");
        mkdirSync(dirname(this.outputPath), { recursive: true });
        writeFileSync(this.outputPath, this.render(ranges), "utf8");
    }

    private render(ranges: ReadonlyArray<[number, number]>): string {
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
        const rows: Array<string> = ranges.map((range: [number, number]) =>
            "    [0x" + range[0].toString(16).toUpperCase() + ", 0x" + range[1].toString(16).toUpperCase() + "]");
        return header + "export const EMOJI_VARIATION_RANGES: ReadonlyArray<readonly [number, number]> = [\n" + rows.join(",\n") + "\n];\n";
    }
}

const PACKAGE_ROOT: string = resolvePath(dirname(fileURLToPath(import.meta.url)), "..", "..");
try {
    await new EmojiVariationDataGenerator(join(PACKAGE_ROOT, "ts", "pdf", "generated", "EmojiVariationData.ts")).run();
    console.log("Generated ts/pdf/generated/EmojiVariationData.ts");
} catch (error) {
    console.error("Error generating the emoji variation data:", error);
    process.exitCode = 1;
}
