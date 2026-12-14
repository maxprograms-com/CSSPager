/*******************************************************************************
 * Copyright (c) 2026 Maxprograms. All rights reserved.
 *
 * Licensed under the Business Source License 1.1 (the "License");
 * you may not use this file except in compliance with the License.
 *
 * Change Date: 2030-11-01
 * Change License: Mozilla Public License, v. 2.0
 *
 * Additional Use Grant:
 * You may make production use of the Licensed Work for personal use,
 * educational use, and academic research. "Personal use" means use by an
 * individual for their own purposes, and not on behalf of an employer, client
 * or other organization. You may also make production use of the Licensed Work
 * for trial purposes for a period of up to 30 days.
 *
 * You may obtain a copy of the License at https://spdx.org/licenses/BUSL-1.1.html
 * or in the LICENSE file provided in the root of this repository.
 *******************************************************************************/

import { createRequire } from "node:module";
import { CharacterMapLookup } from "../fonts/CharacterMapLookup.js";
import { FontFileReader } from "../fonts/FontFileReader.js";
import { GlyphOutlines } from "../fonts/GlyphOutlines.js";
import type { FontInstance, Typeface } from "../fonts/Typeface.js";
import { TypefaceReader } from "../fonts/TypefaceReader.js";
import type { PathData } from "../geometry/PathGeometry.js";
import type { Region } from "../raster/CoverageRaster.js";
import { CoverageRaster } from "../raster/CoverageRaster.js";

export interface GifScreen {
    width: number;
    height: number;
    pixels: Buffer;
    alpha: Buffer;
    covered: Uint8Array;
}

export interface GifGrid {
    left: number;
    top: number;
    columns: number;
    rows: number;
    cellWidth: number;
    cellHeight: number;
    foreground?: Buffer;
    background?: Buffer;
}

const FONT_MODULE: string = "pdfnative/fonts/noto-sans-data.js";
const OVERSAMPLING: number = 4;
const SPACE: number = 0x20;
const LAST_CHARACTER: number = 0xF7;

export class GifText {

    private static font?: FontInstance;

    private readonly lookup: CharacterMapLookup = new CharacterMapLookup();
    private readonly outlines: GlyphOutlines = new GlyphOutlines();

    draw(screen: GifScreen, grid: GifGrid, text: Buffer): void {
        // GIF89a §25: one character in each cell, from left to right and from top to bottom, until the data or the grid ends; the
        // grid keeps its background where there is no character.
        const font: FontInstance = this.instance();
        const cells: Map<number, Float32Array> = new Map<number, Float32Array>();
        const blank: Float32Array = new Float32Array(grid.cellWidth * grid.cellHeight);
        for (let row: number = 0; row < grid.rows && grid.top + row * grid.cellHeight < screen.height; row++) {
            for (let column: number = 0; column < grid.columns && grid.left + column * grid.cellWidth < screen.width; column++) {
                const at: number = row * grid.columns + column;
                let coverage: Float32Array = blank;
                if (at < text.length) {
                    // §25: the recommendation is a space for a character below 0x20 or above 0xF7.
                    const code: number = text[at] < SPACE || text[at] > LAST_CHARACTER ? SPACE : text[at];
                    let known: Float32Array | undefined = cells.get(code);
                    if (known === undefined) {
                        known = this.cell(font, code, grid.cellWidth, grid.cellHeight);
                        cells.set(code, known);
                    }
                    coverage = known;
                }
                this.paint(screen, grid, grid.left + column * grid.cellWidth, grid.top + row * grid.cellHeight, coverage);
            }
        }
    }

    private instance(): FontInstance {
        if (GifText.font === undefined) {
            const load: NodeJS.Require = createRequire(import.meta.url);
            const data: Buffer = Buffer.from((load(FONT_MODULE) as { ttfBase64: string }).ttfBase64, "base64");
            const typeface: Typeface = new TypefaceReader().read(new FontFileReader().read(data)[0], FONT_MODULE, 0);
            GifText.font = {
                typeface,
                coordinates: new Float64Array(typeface.variations?.axes.length ?? 0),
                advances: Float64Array.from(typeface.glyphs.advances),
                metrics: typeface.metrics
            };
        }
        return GifText.font;
    }

    private cell(font: FontInstance, code: number, width: number, height: number): Float32Array {
        const coverage: Float32Array = new Float32Array(width * height);
        const glyph: number = this.lookup.glyphOf(font.typeface.characters, code);
        const path: PathData | undefined = this.outlines.path(font, glyph);
        if (path === undefined) {
            return coverage;
        }
        // The line of the font fills the height of the cell, and a glyph wider than the cell is condensed into it.
        const down: number = height * OVERSAMPLING / (font.metrics.horizontal.ascender - font.metrics.horizontal.descender);
        const advance: number = font.advances[glyph];
        const across: number = advance > 0 ? Math.min(down, width * OVERSAMPLING / advance) : down;
        const raster: CoverageRaster = new CoverageRaster(width * OVERSAMPLING, height * OVERSAMPLING);
        const region: Region = raster.fill(raster.flatten(path, [across, 0, 0, -down, (width * OVERSAMPLING - advance * across) / 2,
            font.metrics.horizontal.ascender * down]), false);
        for (let row: number = 0; row < region.height; row++) {
            const line: number = Math.floor((region.top + row) / OVERSAMPLING) * width;
            for (let column: number = 0; column < region.width; column++) {
                coverage[line + Math.floor((region.left + column) / OVERSAMPLING)] += Math.min(1, region.values[row * region.width + column])
                    / (OVERSAMPLING * OVERSAMPLING);
            }
        }
        return coverage;
    }

    private paint(screen: GifScreen, grid: GifGrid, left: number, top: number, coverage: Float32Array): void {
        const right: number = Math.min(screen.width, left + grid.cellWidth);
        const bottom: number = Math.min(screen.height, top + grid.cellHeight);
        for (let y: number = top; y < bottom; y++) {
            for (let x: number = left; x < right; x++) {
                const at: number = y * screen.width + x;
                const inside: number = Math.min(1, coverage[(y - top) * grid.cellWidth + x - left]);
                // GIF89a §23: a pixel of the transparent colour leaves what is on the screen.
                const ink: number = grid.foreground === undefined ? 0 : inside;
                const paper: number = grid.background === undefined ? 0 : 1 - inside;
                const kept: number = (1 - ink - paper) * screen.alpha[at] / 255;
                const total: number = ink + paper + kept;
                screen.covered[at] = 1;
                if (total <= 0) {
                    continue;
                }
                for (let channel: number = 0; channel < 3; channel++) {
                    screen.pixels[at * 3 + channel] = Math.round((ink * (grid.foreground?.[channel] ?? 0) + paper * (grid.background?.[channel] ?? 0)
                        + kept * screen.pixels[at * 3 + channel]) / total);
                }
                screen.alpha[at] = Math.round(total * 255);
            }
        }
    }
}
