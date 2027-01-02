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

const SOURCE_URL: string = "https://www.unicode.org/Public/UCD/latest/ucd/CaseFolding.txt";
const LINE: RegExp = /^([0-9A-F]+);\s*([CFST]);\s*([0-9A-F ]+);/;

interface Folding {
    code: number;
    folded: ReadonlyArray<number>;
}

class CaseFoldingGenerator {

    private readonly outputPath: string;

    constructor(outputPath: string) {
        this.outputPath = outputPath;
    }

    async run(): Promise<void> {
        const response: Response = await fetch(SOURCE_URL);
        if (!response.ok) {
            throw new Error("Failed to fetch " + SOURCE_URL + ": " + response.status + " " + response.statusText);
        }
        const foldings: Array<Folding> = this.parse(await response.text());
        console.log("Read " + foldings.length + " case foldings");
        mkdirSync(dirname(this.outputPath), { recursive: true });
        writeFileSync(this.outputPath, this.render(foldings), "utf8");
    }

    private parse(text: string): Array<Folding> {
        // CSS Fonts 4 §5.1: Default Caseless Matching uses the mappings with status C or F.
        const foldings: Array<Folding> = [];
        for (const line of text.split("\n")) {
            const match: RegExpExecArray | null = LINE.exec(line);
            if (match === null || (match[2] !== "C" && match[2] !== "F")) {
                continue;
            }
            const folded: Array<number> = match[3].trim().split(/\s+/).map((part: string) => Number.parseInt(part, 16));
            foldings.push({ code: Number.parseInt(match[1], 16), folded });
        }
        return foldings.sort((first: Folding, second: Folding) => first.code - second.code);
    }

    private render(foldings: ReadonlyArray<Folding>): string {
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
        const rows: Array<string> = foldings.map((folding: Folding) =>
            "    [0x" + this.hex(folding.code) + ", [" + folding.folded.map((code: number) => "0x" + this.hex(code)).join(", ") + "]]");
        return header + "export const CASE_FOLDING: ReadonlyArray<readonly [number, ReadonlyArray<number>]> = [\n" + rows.join(",\n") + "\n];\n";
    }

    private hex(code: number): string {
        return code.toString(16).toUpperCase();
    }
}

const PACKAGE_ROOT: string = resolvePath(dirname(fileURLToPath(import.meta.url)), "..", "..");
try {
    await new CaseFoldingGenerator(join(PACKAGE_ROOT, "ts", "fonts", "generated", "CaseFolding.ts")).run();
    console.log("Generated ts/fonts/generated/CaseFolding.ts");
} catch (error) {
    console.error("Error generating the case folding table:", error);
    process.exitCode = 1;
}
