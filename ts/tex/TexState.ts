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

import type { TexGlue, TexMeaning, TexToken, TexValue } from "./TexNodes.js";
import { TexTokenizer } from "./TexTokenizer.js";

interface TexSaved {
    table: TexTable<unknown, unknown>;
    key: unknown;
    value: unknown;
    level: number;
}

interface TexGroup {
    type: number;
    saved: number;
    after: Array<TexToken>;
}

export class TexTable<K, V> {

    readonly values: Map<K, V> = new Map<K, V>();
    readonly levels: Map<K, number> = new Map<K, number>();

    get(key: K): V | undefined {
        return this.values.get(key);
    }
}

const LEVEL_ONE: number = 1;
const LETTER: RegExp = /^\p{L}$/u;

export class TexState {

    static readonly BOTTOM_GROUP: number = 0;
    static readonly SIMPLE_GROUP: number = 1;
    static readonly SEMI_SIMPLE_GROUP: number = 2;
    static readonly MATH_SHIFT_GROUP: number = 3;
    static readonly MATH_GROUP: number = 4;
    static readonly MATH_LEFT_GROUP: number = 5;
    static readonly MATH_CHOICE_GROUP: number = 6;
    static readonly BOX_GROUP: number = 7;
    static readonly ALIGN_GROUP: number = 8;
    static readonly ZERO_GLUE: TexGlue = { width: 0, stretch: 0, stretchOrder: 0, shrink: 0, shrinkOrder: 0 };
    static readonly NO_TOKENS: ReadonlyArray<TexToken> = [];

    readonly meanings: TexTable<string, TexMeaning> = new TexTable<string, TexMeaning>();
    readonly active: TexTable<string, TexMeaning> = new TexTable<string, TexMeaning>();
    readonly catcodes: TexTable<number, number> = new TexTable<number, number>();
    readonly mathcodes: TexTable<number, number> = new TexTable<number, number>();
    readonly delcodes: TexTable<number, number> = new TexTable<number, number>();
    readonly lccodes: TexTable<number, number> = new TexTable<number, number>();
    readonly uccodes: TexTable<number, number> = new TexTable<number, number>();
    readonly sfcodes: TexTable<number, number> = new TexTable<number, number>();
    readonly registers: TexTable<string, TexValue> = new TexTable<string, TexValue>();
    level: number = LEVEL_ONE;
    private readonly saved: Array<TexSaved> = [];
    private readonly groups: Array<TexGroup> = [];
    private readonly asciiCategories: Array<number> = [];
    private readonly fallback: (name: string) => TexMeaning | undefined;

    constructor(fallback: (name: string) => TexMeaning | undefined) {
        this.fallback = fallback;
        // tex.web §232 with LaTeX's changes (ltplain.dtx): the categories that a document starts with.
        for (let code: number = 0; code < 128; code++) {
            let category: number = TexTokenizer.OTHER;
            if ((code >= 0x41 && code <= 0x5A) || (code >= 0x61 && code <= 0x7A)) {
                category = TexTokenizer.LETTER;
            }
            this.asciiCategories.push(category);
        }
        const specials: ReadonlyArray<readonly [string, number]> = [["\\", TexTokenizer.ESCAPE], ["{", TexTokenizer.LEFT_BRACE], ["}", TexTokenizer.RIGHT_BRACE],
            ["$", TexTokenizer.MATH_SHIFT], ["&", TexTokenizer.TAB_MARK], ["\r", TexTokenizer.CAR_RET], ["#", TexTokenizer.PARAMETER], ["^", TexTokenizer.SUPERSCRIPT],
            ["_", TexTokenizer.SUBSCRIPT], ["\u0000", TexTokenizer.IGNORED], [" ", TexTokenizer.SPACER], ["\t", TexTokenizer.SPACER], ["~", TexTokenizer.ACTIVE],
            ["\f", TexTokenizer.ACTIVE], ["%", TexTokenizer.COMMENT], ["\u007F", TexTokenizer.INVALID]];
        for (const [character, category] of specials) {
            this.asciiCategories[character.charCodeAt(0)] = category;
        }
    }

    get depth(): number {
        return this.groups.length;
    }

    get groupType(): number {
        return this.groups.length === 0 ? TexState.BOTTOM_GROUP : this.groups[this.groups.length - 1].type;
    }

    reaches(target: number, transparent: ReadonlySet<number>): boolean {
        // Whether the innermost group of the target type is open with only groups of the transparent types inside it.
        for (let index: number = this.groups.length - 1; index >= 0; index--) {
            const type: number = this.groups[index].type;
            if (type === target) {
                return true;
            }
            if (!transparent.has(type)) {
                return false;
            }
        }
        return false;
    }

    catcode(code: number): number {
        const value: number | undefined = this.catcodes.values.get(code);
        if (value !== undefined) {
            return value;
        }
        if (code < 128) {
            return this.asciiCategories[code];
        }
        // XeTeX and LuaTeX give the Unicode letters category 11.
        return LETTER.test(String.fromCodePoint(code)) ? TexTokenizer.LETTER : TexTokenizer.OTHER;
    }

    isLetter(code: number): boolean {
        return code < 128 ? (code >= 0x41 && code <= 0x5A) || (code >= 0x61 && code <= 0x7A) : LETTER.test(String.fromCodePoint(code));
    }

    meaning(token: TexToken): TexMeaning | undefined {
        if (token.category === TexTokenizer.CONTROL) {
            return this.meanings.values.get(token.text) ?? this.fallback(token.text);
        }
        if (token.category === TexTokenizer.ACTIVE) {
            return this.active.values.get(token.text);
        }
        return undefined;
    }

    lowercase(code: number): number {
        const value: number | undefined = this.lccodes.values.get(code);
        if (value !== undefined) {
            return value;
        }
        if (!this.isLetter(code)) {
            return 0;
        }
        const lower: string = String.fromCodePoint(code).toLowerCase();
        return [...lower].length === 1 ? lower.codePointAt(0) as number : code;
    }

    uppercase(code: number): number {
        const value: number | undefined = this.uccodes.values.get(code);
        if (value !== undefined) {
            return value;
        }
        if (!this.isLetter(code)) {
            return 0;
        }
        const upper: string = String.fromCodePoint(code).toUpperCase();
        return [...upper].length === 1 ? upper.codePointAt(0) as number : code;
    }

    spaceFactorCode(code: number): number {
        // ltplain.dtx: \nonfrenchspacing gives . ? ! 3000, : 2000, ; 1500, , 1250; plain TeX gives capitals 999 and
        // ) ' ] 0.
        const value: number | undefined = this.sfcodes.values.get(code);
        if (value !== undefined) {
            return value;
        }
        switch (code) {
            case 0x2E:
            case 0x3F:
            case 0x21:
                return 3000;
            case 0x3A:
                return 2000;
            case 0x3B:
                return 1500;
            case 0x2C:
                return 1250;
            case 0x29:
            case 0x27:
            case 0x5D:
                return 0;
            default:
                return code >= 0x41 && code <= 0x5A ? 999 : 1000;
        }
    }

    define<K, V>(table: TexTable<K, V>, key: K, value: V | undefined, global: boolean): void {
        // tex.web §277 and §279: a local definition saves the old value once per level; a global one makes the level one.
        if (global || this.level === LEVEL_ONE) {
            this.set(table, key, value, LEVEL_ONE);
            return;
        }
        const level: number | undefined = table.levels.get(key);
        if (level !== this.level) {
            this.saved.push({ table: table as TexTable<unknown, unknown>, key, value: table.values.get(key), level: level ?? LEVEL_ONE });
        }
        this.set(table, key, value, this.level);
    }

    private set<K, V>(table: TexTable<K, V>, key: K, value: V | undefined, level: number): void {
        if (value === undefined) {
            table.values.delete(key);
        } else {
            table.values.set(key, value);
        }
        table.levels.set(key, level);
    }

    enterGroup(type: number): void {
        this.groups.push({ type, saved: this.saved.length, after: [] });
        this.level++;
    }

    leaveGroup(): Array<TexToken> {
        // tex.web §282 and §283: each saved value comes back unless a global definition made the entry level one.
        const group: TexGroup | undefined = this.groups.pop();
        if (group === undefined) {
            return [];
        }
        while (this.saved.length > group.saved) {
            const entry: TexSaved = this.saved.pop() as TexSaved;
            if (entry.table.levels.get(entry.key) !== LEVEL_ONE) {
                this.set(entry.table, entry.key, entry.value, entry.level);
            }
        }
        this.level--;
        return group.after;
    }

    afterGroup(token: TexToken): void {
        if (this.groups.length > 0) {
            this.groups[this.groups.length - 1].after.push(token);
        }
    }

    integer(key: string): number {
        const value: TexValue | undefined = this.registers.values.get(key);
        return typeof value === "number" ? value : 0;
    }

    glue(key: string): TexGlue {
        const value: TexValue | undefined = this.registers.values.get(key);
        return value !== undefined && typeof value === "object" && "width" in value ? value : TexState.ZERO_GLUE;
    }

    tokens(key: string): ReadonlyArray<TexToken> {
        const value: TexValue | undefined = this.registers.values.get(key);
        return Array.isArray(value) ? value as ReadonlyArray<TexToken> : TexState.NO_TOKENS;
    }

    text(key: string): string | undefined {
        const value: TexValue | undefined = this.registers.values.get(key);
        return typeof value === "string" ? value : undefined;
    }
}
