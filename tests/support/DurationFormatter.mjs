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

export class DurationFormatter {
    format(milliseconds) {
        if (milliseconds < 1000) {
            return milliseconds.toFixed(3) + "ms";
        }
        // Rounding first keeps the seconds from being printed as 60.000.
        const total = Math.round(milliseconds);
        if (total < 60000) {
            return (total / 1000).toFixed(3) + " s";
        }
        const minutes = Math.floor(total / 60000);
        const hours = minutes < 60 ? "" : String(Math.floor(minutes / 60)).padStart(2, "0") + ":";
        return hours + String(minutes % 60).padStart(2, "0") + ":" + ((total % 60000) / 1000).toFixed(3).padStart(6, "0");
    }
}
