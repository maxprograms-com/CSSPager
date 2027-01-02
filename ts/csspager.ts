#!/usr/bin/env node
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

import { existsSync } from "node:fs";
import { resolve as resolvePath } from "node:path";
import { parseArgs } from "node:util";
import { PdfGenerator } from "./PdfGenerator.js";

interface CliArguments {
    xml: string;
    css: string;
    pdf: string;
    fonts?: string;
    catalog?: string;
    linearize: boolean;
}

interface ParsedOptions {
    xml?: string;
    css?: string;
    pdf?: string;
    fonts?: string;
    catalog?: string;
    linearize?: boolean;
}

class CssPagerCli {

    run(argumentsList: ReadonlyArray<string>): number {
        const parsed: CliArguments | string = this.parse(argumentsList);
        if (typeof parsed === "string") {
            if (parsed.length > 0) {
                console.error("csspager: " + parsed);
            }
            console.error(this.usage());
            return 2;
        }
        const generator: PdfGenerator = new PdfGenerator(parsed.fonts, parsed.catalog, parsed.linearize);
        try {
            for (const path of [parsed.xml, parsed.css]) {
                if (!existsSync(path)) {
                    throw new Error("File not found: " + path);
                }
            }
            generator.generate(parsed.xml, parsed.css, parsed.pdf);
            return 0;
        } catch (error) {
            console.error("csspager: " + (error instanceof Error ? error.message : String(error)));
            return 1;
        } finally {
            for (const warning of generator.warnings) {
                console.error("csspager: warning: " + warning);
            }
        }
    }

    private parse(argumentsList: ReadonlyArray<string>): CliArguments | string {
        if (argumentsList.length === 0) {
            return "";
        }
        let values: ParsedOptions;
        try {
            values = parseArgs({
                args: [...argumentsList],
                options: {
                    xml: { type: "string", short: "x" },
                    css: { type: "string", short: "c" },
                    pdf: { type: "string", short: "p" },
                    fonts: { type: "string", short: "f" },
                    catalog: { type: "string", short: "g" },
                    linearize: { type: "boolean", short: "l" }
                }
            }).values as ParsedOptions;
        } catch (error) {
            return error instanceof Error ? error.message : String(error);
        }
        if (values.xml === undefined) {
            return "Missing XML file (-x, --xml)";
        }
        if (values.css === undefined) {
            return "Missing CSS file (-c, --css)";
        }
        if (values.pdf === undefined) {
            return "Missing PDF file (-p, --pdf)";
        }
        const parsed: CliArguments = { xml: resolvePath(values.xml), css: resolvePath(values.css), pdf: resolvePath(values.pdf), linearize: values.linearize === true };
        if (values.fonts !== undefined) {
            parsed.fonts = resolvePath(values.fonts);
        }
        if (values.catalog !== undefined) {
            parsed.catalog = resolvePath(values.catalog);
        }
        return parsed;
    }

    private usage(): string {
        return [
            "",
            "Usage: csspager -x <file> -c <file> -p <file> [-f <fontsFolder>] [-g <catalog>] [-l]",
            "",
            "  -x, --xml <file>       XML file to format",
            "  -c, --css <file>       CSS stylesheet to apply",
            "  -p, --pdf <file>       PDF file to write",
            "  -f, --fonts <folder>   (optional) alternative fonts folder",
            "  -g, --catalog <file>   (optional) OASIS catalog to use when parsing XML",
            "  -l, --linearize        (optional) linearize the PDF for Fast Web View",
            ""
        ].join("\n");
    }
}

process.exitCode = new CssPagerCli().run(process.argv.slice(2));
