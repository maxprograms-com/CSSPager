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

import { Packed, Substitution } from "./LayoutTable.mjs";

const PLAIN = ["scriptPercentScaleDown", "scriptScriptPercentScaleDown", "delimitedSubFormulaMinHeight", "displayOperatorMinHeight"];
const RECORDS = ["mathLeading", "axisHeight", "accentBaseHeight", "flattenedAccentBaseHeight", "subscriptShiftDown", "subscriptTopMax",
    "subscriptBaselineDropMin", "superscriptShiftUp", "superscriptShiftUpCramped", "superscriptBottomMin", "superscriptBaselineDropMax",
    "subSuperscriptGapMin", "superscriptBottomMaxWithSubscript", "spaceAfterScript", "upperLimitGapMin", "upperLimitBaselineRiseMin",
    "lowerLimitGapMin", "lowerLimitBaselineDropMin", "stackTopShiftUp", "stackTopDisplayStyleShiftUp", "stackBottomShiftDown",
    "stackBottomDisplayStyleShiftDown", "stackGapMin", "stackDisplayStyleGapMin", "stretchStackTopShiftUp", "stretchStackBottomShiftDown",
    "stretchStackGapAboveMin", "stretchStackGapBelowMin", "fractionNumeratorShiftUp", "fractionNumeratorDisplayStyleShiftUp",
    "fractionDenominatorShiftDown", "fractionDenominatorDisplayStyleShiftDown", "fractionNumeratorGapMin", "fractionNumDisplayStyleGapMin",
    "fractionRuleThickness", "fractionDenominatorGapMin", "fractionDenomDisplayStyleGapMin", "skewedFractionHorizontalGap",
    "skewedFractionVerticalGap", "overbarVerticalGap", "overbarRuleThickness", "overbarExtraAscender", "underbarVerticalGap",
    "underbarRuleThickness", "underbarExtraDescender", "radicalVerticalGap", "radicalDisplayStyleVerticalGap", "radicalRuleThickness",
    "radicalExtraAscender", "radicalKernBeforeDegree", "radicalKernAfterDegree"];

export class MathTable {
    static constants(values) {
        for (const name of Object.keys(values)) {
            if (![...PLAIN, ...RECORDS, "radicalDegreeBottomRaisePercent"].includes(name)) {
                throw new Error("MathConstants has no " + name);
            }
        }
        // Each math value record is a value and a null offset to a device table.
        return Packed.pack(PLAIN.map((name) => values[name] ?? 0), RECORDS.map((name) => [values[name] ?? 0, 0]),
            values.radicalDegreeBottomRaisePercent ?? 0);
    }

    static values(map) {
        const list = Substitution.ordered(map ?? {});
        return Packed.pack(Packed.at(Packed.coverageRanges(list.map(([glyph]) => [glyph, glyph]))), list.length, list.map((item) => [item[1], 0]));
    }

    static kern(corner) {
        // The heights at which the value changes and one value more than heights.
        return corner === undefined ? undefined : Packed.pack(corner.heights.length, corner.heights.map((value) => [value, 0]),
            corner.values.map((value) => [value, 0]));
    }

    static kerns(map) {
        // Corners go top right, top left, bottom right and bottom left.
        const list = Substitution.ordered(map ?? {});
        return Packed.pack(Packed.at(Packed.coverage(list.map((item) => item[0]))), list.length, list.map(([, corners]) =>
            ["topRight", "topLeft", "bottomRight", "bottomLeft"].map((name) => Packed.at(MathTable.kern(corners[name])))));
    }

    static construction({ variants = [], assembly }) {
        // A part has its glyph, the lengths of its two connectors, its full advance and whether it is an extender.
        const parts = assembly === undefined ? undefined : Packed.pack(0, 0, assembly.length, assembly.map(([glyph, start, end, full, extender]) =>
            [glyph, start, end, full, extender === true ? 1 : 0]));
        return Packed.at(Packed.pack(Packed.at(parts), variants.length, variants));
    }

    static variants({ overlap = 0, vertical = {}, horizontal = {} }) {
        const [tall, wide] = [vertical, horizontal].map((map) => Substitution.ordered(map));
        return Packed.pack(overlap, Packed.at(Packed.coverage(tall.map((item) => item[0]))), Packed.at(Packed.coverage(wide.map((item) => item[0]))),
            tall.length, wide.length, [...tall, ...wide].map((item) => MathTable.construction(item[1])));
    }

    static build({ constants = {}, italics, accents, kerns, ...growing }) {
        const info = Packed.pack(Packed.at(MathTable.values(italics)), Packed.at(MathTable.values(accents)), Packed.at(undefined),
            Packed.at(MathTable.kerns(kerns)));
        return Packed.pack(1, 0, Packed.at(MathTable.constants(constants)), Packed.at(info), Packed.at(MathTable.variants(growing)));
    }
}
