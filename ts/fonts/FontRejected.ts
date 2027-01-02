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

import type { Typeface } from "./Typeface.js";

export class FontRejected extends Error {

    readonly face: string;

    constructor(typeface: Typeface, reason: string) {
        super("The font " + typeface.names.postScriptName + " (" + typeface.source + ") " + reason + ", so it is ignored");
        this.face = typeface.source + "#" + typeface.index;
    }
}
