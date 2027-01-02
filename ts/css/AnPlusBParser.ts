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

import { AsciiCase } from "./AsciiCase.js";
import type { AnPlusB } from "./Stylesheet.js";
import { CssValueParser } from "./values/CssValueParser.js";

const FORMULA: RegExp = /^([+-]?\d*)n(?:\s*([+-])\s*(\d+))?$/;

export class AnPlusBParser {

    private readonly asciiCase: AsciiCase = new AsciiCase();

    parse(text: string): AnPlusB | undefined {
        const value: string = this.asciiCase.foldLower(text.trim());
        if (value === "even") {
            return { a: 2, b: 0 };
        }
        if (value === "odd") {
            return { a: 2, b: 1 };
        }
        if (CssValueParser.INTEGER.test(value)) {
            return { a: 0, b: Number(value) };
        }
        const formula: RegExpExecArray | null = FORMULA.exec(value);
        if (formula === null) {
            return undefined;
        }
        const coefficient: string = formula[1];
        const a: number = coefficient === "" || coefficient === "+" ? 1 : coefficient === "-" ? -1 : Number(coefficient);
        const b: number = formula[3] === undefined ? 0 : (formula[2] === "-" ? -Number(formula[3]) : Number(formula[3]));
        return { a, b };
    }

    matches(expression: AnPlusB, index: number): boolean {
        if (expression.a === 0) {
            return index === expression.b;
        }
        const n: number = (index - expression.b) / expression.a;
        return Number.isInteger(n) && n >= 0;
    }
}
