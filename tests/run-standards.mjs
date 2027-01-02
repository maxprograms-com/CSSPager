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

// The rows of "Unicode, font and PDF standards" in REVIEW.md, by the start of the names of their test files.
const STANDARDS = ["iso-32000-2-standard-fonts", "opentype-", "uax9", "uax50"];

process.argv.splice(2, process.argv.length, ...STANDARDS);
await import("./run.mjs");
