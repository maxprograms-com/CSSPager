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

const FORMATS: ReadonlySet<string> = new Set<string>(["collection", "opentype", "truetype", "woff", "woff2"]);
const TECHNOLOGIES: ReadonlySet<string> = new Set<string>([
    "features-opentype", "features-aat", "variations", "avar2", "color-colrv0", "color-colrv1", "color-svg", "color-sbix", "color-cbdt", "palettes"
]);

export class FontSupport {

    format(format: string): boolean {
        // embedded-opentype and svg are not supported: only retired browsers used the first, and SVG 2 removed SVG fonts.
        // CSS Fonts 4 §4.3 has a source in an unsupported format skipped, so the next source of the rule is used.
        return FORMATS.has(format);
    }

    technology(technology: string): boolean {
        // CSS Fonts 4 §4.3: a source that requires an unsupported technology is skipped; Graphite tables are not read, and
        // incremental transfer is for fonts loaded while a page is shown.
        return TECHNOLOGIES.has(technology);
    }
}
