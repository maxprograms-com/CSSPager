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

import { FontRejected } from "./FontRejected.js";
import type { Typeface } from "./Typeface.js";

export class FontDamaged extends FontRejected {

    static from(typeface: Typeface, error: unknown): FontRejected {
        // A guarded reader can be inside another one, and the font is named once.
        return error instanceof FontRejected ? error
            : new FontDamaged(typeface, "is damaged (" + (error instanceof Error ? error.message : String(error)) + ")");
    }
}
