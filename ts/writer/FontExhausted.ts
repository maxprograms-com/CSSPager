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

import { FontRejected } from "../fonts/FontRejected.js";
import type { Typeface } from "../fonts/Typeface.js";

export class FontExhausted extends FontRejected {

    constructor(typeface: Typeface) {
        super(typeface, "needs more codes than a PDF font has");
    }
}
