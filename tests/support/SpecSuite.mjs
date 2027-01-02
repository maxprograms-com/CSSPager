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

import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Rendered } from "./Rendered.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, "..", "..");
export const OUTPUT = resolve(ROOT, "tests", "output");
const CLI = resolve(ROOT, "dist", "csspager.js");
const FONTS = resolve(ROOT, "manual", "fonts");

export class CaseRunner {
    constructor(folder) {
        this.folder = folder;
        this.number = 0;
    }

    static fontUrl(folder, name) {
        return relative(folder, join(FONTS, name)).split("\\").join("/");
    }

    fontUrl(name) {
        // Every case folder is at the same depth, so the relative address is the same for all of them.
        return CaseRunner.fontUrl(join(this.folder, "0"), name);
    }

    baseStyles(folder) {
        const face = (family, file, extra) => "@font-face { font-family: " + family + "; src: url(\"" + CaseRunner.fontUrl(folder, file)
            + "\")" + extra + " }\n";
        return "@page { size: 400px 600px; margin: 0 }\n"
            + face("Mono", "NotoSansMono-VariableFont_wdth,wght.ttf", "")
            + face("Sans", "NotoSans-Regular.ttf", "")
            + face("Sans", "NotoSans-Bold.ttf", "; font-weight: bold")
            + face("Sans", "NotoSans-Italic.ttf", "; font-style: italic")
            + face("Sans", "NotoSans-BoldItalic.ttf", "; font-weight: bold; font-style: italic")
            + "r { display: block; font-family: Mono; font-size: 20px; line-height: 20px }\n";
    }

    run(options) {
        const folder = join(this.folder, String(++this.number));
        mkdirSync(folder, { recursive: true });
        for (const [name, content] of Object.entries(options.files ?? {})) {
            const path = join(folder, name);
            mkdirSync(dirname(path), { recursive: true });
            writeFileSync(path, content);
        }
        const xml = join(folder, "document.xml");
        const css = join(folder, "style.css");
        const pdf = join(folder, "document.pdf");
        const styles = typeof options.css === "function" ? options.css(folder) : (options.css ?? "");
        writeFileSync(xml, options.xml);
        writeFileSync(css, (options.base === false ? "" : this.baseStyles(folder)) + styles);
        const result = spawnSync(process.execPath, [CLI, "-x", xml, "-c", css, "-p", pdf, ...(options.args ?? [])],
            { encoding: "utf8", timeout: 120000 });
        return { status: result.status, stderr: result.stderr ?? "", pdf, folder };
    }

    render(options) {
        const result = this.run(options);
        if (result.status !== 0) {
            throw new Error("csspager failed (" + result.status + ") in " + result.folder + "\n" + result.stderr);
        }
        const warnings = result.stderr.split("\n").filter((line) => line.startsWith("csspager: warning: "))
            .map((line) => line.slice("csspager: warning: ".length));
        return new Rendered(result.pdf, warnings);
    }
}

export class SpecSuite {
    constructor(specification) {
        this.specification = specification;
        this.number = 0;
    }

    test(items, title, body) {
        const list = Array.isArray(items) ? items : [items];
        const folder = join(OUTPUT, this.specification, String(++this.number));
        const label = list.length > 3 ? list.slice(0, 3).join(", ") + " and " + (list.length - 3) + " more" : list.join(", ");
        test("[" + this.specification + "] " + label + ": " + title, () => body(new CaseRunner(folder)));
    }
}
