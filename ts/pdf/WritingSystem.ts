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

import { LanguageUtils } from "typesbcp47";

interface LanguageParts {
    language?: string;
    script?: string;
    region?: string;
}

const CHINESE_LANGUAGES: ReadonlySet<string> = new Set<string>(["zh", "cdo", "cjy", "cmn", "cnp", "cpx", "csp", "czh", "czo", "gan", "hak", "hsn", "lzh", "mnp", "nan", "wuu", "yue"]);
const CHINESE_SCRIPTS: ReadonlySet<string> = new Set<string>(["Hant", "Hans", "Hani", "Hanb", "Bopo"]);
const JAPANESE_SCRIPTS: ReadonlySet<string> = new Set<string>(["Jpan", "Hrkt", "Hira", "Kana"]);
const TRADITIONAL_REGIONS: ReadonlySet<string> = new Set<string>(["TW", "HK", "MO"]);
const SCRIPT: RegExp = /^[A-Z][a-z]{3}$/;
const REGION: RegExp = /^(?:[A-Z]{2}|[0-9]{3})$/;

export class WritingSystem {

    private readonly known: Map<string, LanguageParts> = new Map<string, LanguageParts>();

    isChinese(tag: string): boolean {
        // CSS Text 4, writing systems appendix: a declared script decides; the language counts only without one.
        const parts: LanguageParts = this.partsOf(tag);
        if (parts.script !== undefined) {
            return CHINESE_SCRIPTS.has(parts.script);
        }
        return parts.language !== undefined && CHINESE_LANGUAGES.has(parts.language);
    }

    isJapanese(tag: string): boolean {
        const parts: LanguageParts = this.partsOf(tag);
        return parts.script === undefined ? parts.language === "ja" : JAPANESE_SCRIPTS.has(parts.script);
    }

    isTraditionalChinese(tag: string): boolean {
        const parts: LanguageParts = this.partsOf(tag);
        if (parts.script !== undefined) {
            return parts.script === "Hant";
        }
        return this.isChinese(tag) && (parts.language === "yue" || (parts.region !== undefined && TRADITIONAL_REGIONS.has(parts.region)));
    }

    languageOf(tag: string): string | undefined {
        return this.partsOf(tag).language;
    }

    isArmenian(tag: string): boolean {
        return this.partsOf(tag).language === "hy";
    }

    isCanadianSyllabics(tag: string): boolean {
        return this.partsOf(tag).script === "Cans";
    }

    private partsOf(tag: string): LanguageParts {
        let parts: LanguageParts | undefined = this.known.get(tag);
        if (parts === undefined) {
            parts = this.read(tag);
            this.known.set(tag, parts);
        }
        return parts;
    }

    private read(tag: string): LanguageParts {
        const normalized: string | undefined = LanguageUtils.normalizeCode(tag);
        if (normalized === undefined) {
            return {};
        }
        const subtags: Array<string> = normalized.split("-");
        const parts: LanguageParts = { language: subtags[0] };
        for (let index: number = 1; index < subtags.length; index++) {
            if (SCRIPT.test(subtags[index])) {
                parts.script = subtags[index];
            } else if (REGION.test(subtags[index])) {
                parts.region = subtags[index];
            }
        }
        return parts;
    }
}
