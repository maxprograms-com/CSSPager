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

const UNICODE_URL: string = "https://mirrors.ctan.org/macros/unicodetex/latex/unicode-math/unicode-math-table.tex";
const EPILOGUE_URL: string = "https://mirrors.ctan.org/macros/unicodetex/latex/unicode-math/um-code-epilogue.dtx";
const FONTDEF_URL: string = "https://mirrors.ctan.org/macros/latex/base/fontdef.dtx";
const XCOLOR_URL: string = "https://mirrors.ctan.org/macros/latex/contrib/xcolor/xcolor.dtx";
const DRIVERS_URL: string = "https://mirrors.ctan.org/macros/latex/required/graphics/drivers.dtx";

type TexSymbol = readonly [string, number, string];
type TexAlias = readonly [string, string];
type TexNegation = readonly [string, string];
type TexColor = readonly [string, string, ReadonlyArray<number>];

class TexDataGenerator {

    private readonly outputPath: string;

    constructor(outputPath: string) {
        this.outputPath = outputPath;
    }

    async run(): Promise<void> {
        const unicode: string = await this.fetchText(UNICODE_URL);
        const epilogue: string = await this.fetchText(EPILOGUE_URL);
        const fontdef: string = await this.fetchText(FONTDEF_URL);
        const xcolor: string = await this.fetchText(XCOLOR_URL);
        const drivers: string = await this.fetchText(DRIVERS_URL);
        const symbols: Array<TexSymbol> = this.symbols(unicode);
        const aliases: Array<TexAlias> = this.aliases(epilogue, fontdef, new Set<string>(symbols.map((symbol: TexSymbol) => symbol[0])));
        const greek: Array<string> = this.greek(epilogue);
        const negations: Array<TexNegation> = this.negations(epilogue);
        const basicColors: Array<TexColor> = this.basicColors(xcolor);
        const namedColors: Array<TexColor> = this.namedColors(drivers);
        const colors: Array<TexColor> = [...basicColors, ...namedColors];
        const missing: Array<string> = [];
        if (symbols.length === 0) {
            missing.push("symbols");
        }
        if (aliases.length === 0) {
            missing.push("aliases");
        }
        if (greek.length === 0) {
            missing.push("Greek names");
        }
        if (negations.length === 0) {
            missing.push("negations");
        }
        if (colors.length === 0) {
            missing.push("colors");
        }
        if (basicColors.length !== 19) {
            missing.push("xcolor base colors (" + basicColors.length + " of 19)");
        }
        if (namedColors.length !== 68) {
            missing.push("dvips colors (" + namedColors.length + " of 68)");
        }
        if (missing.length > 0) {
            throw new Error("TeX reference data could not be parsed: " + missing.join(", "));
        }
        console.log("Read " + symbols.length + " symbols, " + aliases.length + " aliases, " + greek.length + " Greek names, "
            + negations.length + " negations and " + colors.length + " colors");
        mkdirSync(dirname(this.outputPath), { recursive: true });
        writeFileSync(this.outputPath, this.render(symbols, aliases, greek, negations, colors), "utf8");
    }

    private async fetchText(url: string): Promise<string> {
        const response: Response = await fetch(url);
        if (!response.ok) {
            throw new Error("Failed to fetch " + url + ": " + response.status + " " + response.statusText);
        }
        return response.text();
    }

    private symbols(source: string): Array<TexSymbol> {
        const result: Array<TexSymbol> = [];
        const line: RegExp = /^[ \t]*\\UnicodeMathSymbol\{"([0-9A-Fa-f]+)\}\s*\{\\([^\s}]+)\s*\}\s*\{\\math([A-Za-z]+)\}/gm;
        for (const match of source.matchAll(line)) {
            result.push([match[2], Number.parseInt(match[1], 16), match[3]]);
        }
        return result;
    }

    private aliases(epilogue: string, fontdef: string, symbols: ReadonlySet<string>): Array<TexAlias> {
        const aliases: Map<string, string> = new Map<string, string>();
        for (const line of epilogue.split(/\r?\n/)) {
            const code: string = line.substring(0, line.indexOf("%") < 0 ? line.length : line.indexOf("%")).trim();
            const match: RegExpExecArray | null = /^(?:\\protected\\def|\\cs_set_protected:Npn)\s*\\([A-Za-z@:_]+|.)\s*\{\s*\\([A-Za-z@:_]+|.)\s*\}$/.exec(code);
            if (match !== null) {
                aliases.set(match[1], match[2]);
            }
        }
        for (const line of fontdef.split(/\r?\n/)) {
            const code: string = line.replace(/^[ \t]*%[ \t]?/, "").trim();
            const match: RegExpExecArray | null = /^\\let\\([A-Za-z@:_]+|.)\s*=\\([A-Za-z@:_]+|.)\s*$/.exec(code);
            if (match !== null && symbols.has(match[2])) {
                aliases.set(match[1], match[2]);
            }
        }
        return [...aliases].map(([name, target]: [string, string]): TexAlias => [name, target]);
    }

    private greek(source: string): Array<string> {
        const start: number = source.indexOf("\\cs_new:Npn \\@@_resolve_greek:");
        const end: number = start < 0 ? -1 : source.indexOf("\\tl_set:cx", start);
        const body: string = start < 0 || end < 0 ? "" : source.substring(start, end);
        const list: RegExpMatchArray | null = /\\clist_map_inline:nn\s*\{([^}]*)\}/.exec(body);
        return list === null ? [] : list[1].split(/[,\s]+/).filter((name: string) => name.length > 0);
    }

    private negations(source: string): Array<TexNegation> {
        const result: Array<TexNegation> = [];
        const line: RegExp = /^[ \t]*\\NewNegationCommand\s*\{\s*(\\[A-Za-z@:_]+|\\.|[^\\\s{}])\s*\}\s*\{\s*\\([A-Za-z@:_]+)\s*\}/gm;
        for (const match of source.matchAll(line)) {
            const token: string = match[1].startsWith("\\") ? match[1].substring(1) : match[1];
            result.push([token, match[2]]);
        }
        return result;
    }

    private basicColors(source: string): Array<TexColor> {
        const result: Array<TexColor> = [];
        const blocks: RegExp = /^[ \t]*\\definecolorset\{([^}]+)\}\{\}\{\}\s*%?\s*\{([\s\S]*?)\}/gm;
        for (const match of source.matchAll(blocks)) {
            const model: string = match[1].split("/")[0];
            const entries: string = match[2].replace(/%[^\r\n]*/g, "");
            for (const entry of entries.split(";")) {
                const parts: string = entry.split("/")[0].trim();
                const comma: number = parts.indexOf(",");
                if (comma < 0) {
                    continue;
                }
                const name: string = parts.substring(0, comma).trim();
                const values: Array<number> = parts.substring(comma + 1).split(",").map((value: string) => Number.parseFloat(value.trim()));
                if (name.length > 0 && values.length > 0 && values.every((value: number) => Number.isFinite(value))) {
                    result.push([name, model, values]);
                }
            }
        }
        return result;
    }

    private namedColors(source: string): Array<TexColor> {
        const result: Array<TexColor> = [];
        const line: RegExp = /^[ \t]*\\DefineNamedColor\{named\}\{([^}]+)\}\s*\{cmyk\}\{([^}]+)\}/gm;
        for (const match of source.matchAll(line)) {
            const values: Array<number> = match[2].split(",").map((value: string) => Number.parseFloat(value.trim()));
            if (values.length === 4 && values.every((value: number) => Number.isFinite(value))) {
                result.push([match[1].trim(), "cmyk", values]);
            }
        }
        return result;
    }

    private render(symbols: ReadonlyArray<TexSymbol>, aliases: ReadonlyArray<TexAlias>, greek: ReadonlyArray<string>,
        negations: ReadonlyArray<TexNegation>, colors: ReadonlyArray<TexColor>): string {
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
        // LPPL 1.3c, clause 6b: a derived work notes how it changed what it took from the originals.
        const notice: string =
            "// Generated by ts/tools/GenerateTexData.ts from these files, distributed under the LaTeX Project Public License 1.3c:\n" +
            "// " + UNICODE_URL + "\n" +
            "// " + EPILOGUE_URL + "\n" +
            "// " + FONTDEF_URL + "\n" +
            "// " + XCOLOR_URL + "\n" +
            "// " + DRIVERS_URL + "\n" +
            "// Only the symbol names, code points and classes, the aliases, the negations, the Greek letter names and the color values\n" +
            "// are kept, rewritten as TypeScript tables; the rest of each file is left out.\n\n";
        const symbolRows: string = symbols.map((entry: TexSymbol) =>
            "    [" + JSON.stringify(entry[0]) + ", 0x" + entry[1].toString(16).toUpperCase() + ", " + JSON.stringify(entry[2]) + "]").join(",\n");
        const aliasRows: string = aliases.map((entry: TexAlias) => "    [" + JSON.stringify(entry[0]) + ", " + JSON.stringify(entry[1]) + "]").join(",\n");
        const greekRows: string = greek.map((name: string) => "    " + JSON.stringify(name)).join(",\n");
        const negationRows: string = negations.map((entry: TexNegation) => "    [" + JSON.stringify(entry[0]) + ", " + JSON.stringify(entry[1]) + "]").join(",\n");
        const colorRows: string = colors.map((entry: TexColor) =>
            "    [" + JSON.stringify(entry[0]) + ", " + JSON.stringify(entry[1]) + ", [" + entry[2].join(", ") + "]]").join(",\n");
        return header + notice
            + "export const TEX_SYMBOLS: ReadonlyArray<readonly [string, number, string]> = [\n" + symbolRows + "\n];\n\n"
            + "export const TEX_ALIASES: ReadonlyArray<readonly [string, string]> = [\n" + aliasRows + "\n];\n\n"
            + "export const TEX_GREEK: ReadonlyArray<string> = [\n" + greekRows + "\n];\n\n"
            + "export const TEX_NEGATIONS: ReadonlyArray<readonly [string, string]> = [\n" + negationRows + "\n];\n\n"
            + "export const TEX_COLORS: ReadonlyArray<readonly [string, string, ReadonlyArray<number>]> = [\n" + colorRows + "\n];\n";
    }
}

const PACKAGE_ROOT: string = resolvePath(dirname(fileURLToPath(import.meta.url)), "..", "..");
try {
    await new TexDataGenerator(join(PACKAGE_ROOT, "ts", "tex", "generated", "TexData.ts")).run();
    console.log("Generated ts/tex/generated/TexData.ts");
} catch (error) {
    console.error("Error generating TeX data:", error);
    process.exitCode = 1;
}
