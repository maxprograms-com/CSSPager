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

export class RegionScalar {

    compute(starts: Float64Array, peaks: Float64Array, ends: Float64Array, coordinates: Float64Array): number {
        // OpenType Font Variations Overview, "Algorithm for Interpolation of Instance Values".
        let scalar: number = 1;
        for (let axis: number = 0; axis < peaks.length; axis++) {
            const start: number = starts[axis];
            const peak: number = peaks[axis];
            const end: number = ends[axis];
            const value: number = axis < coordinates.length ? coordinates[axis] : 0;
            if (start > peak || peak > end || (start < 0 && end > 0 && peak !== 0) || peak === 0 || value === peak) {
                continue;
            }
            if (value < start || value > end) {
                return 0;
            }
            scalar *= value < peak ? (value - start) / (peak - start) : (end - value) / (end - peak);
        }
        return scalar;
    }
}
