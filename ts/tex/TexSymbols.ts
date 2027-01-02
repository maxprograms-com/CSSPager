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

import { TEX_ALIASES, TEX_GREEK, TEX_NEGATIONS, TEX_SYMBOLS } from "./generated/TexData.js";

export interface TexSymbol {
    name: string;
    codepoint: number;
    texClass: string;
}

export class TexSymbols {

    private readonly names: Map<string, TexSymbol> = new Map<string, TexSymbol>();
    private readonly codepoints: Map<number, TexSymbol> = new Map<number, TexSymbol>();
    private readonly aliases: Map<string, string> = new Map<string, string>(TEX_ALIASES);
    private readonly greek: ReadonlySet<string> = new Set<string>(TEX_GREEK);
    private readonly negations: Map<string, string> = new Map<string, string>(TEX_NEGATIONS);

    constructor() {
        for (const [name, codepoint, texClass] of TEX_SYMBOLS) {
            const symbol: TexSymbol = { name, codepoint, texClass };
            this.names.set(name, symbol);
            this.codepoints.set(codepoint, symbol);
        }
    }

    named(name: string): TexSymbol | undefined {
        let current: string = name;
        const visited: Set<string> = new Set<string>();
        while (this.aliases.has(current) && !visited.has(current)) {
            visited.add(current);
            current = this.aliases.get(current) as string;
        }
        return this.names.get(current);
    }

    entry(name: string): TexSymbol | undefined {
        return this.names.get(name);
    }

    character(codepoint: number): TexSymbol | undefined {
        return this.codepoints.get(codepoint);
    }

    greekLetter(name: string): TexSymbol | undefined {
        if (!this.greek.has(name)) {
            return undefined;
        }
        return this.names.get("mup" + name);
    }

    negation(name: string): string | undefined {
        return this.negations.get(name);
    }
}
