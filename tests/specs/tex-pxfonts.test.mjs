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

import { SpecSuite } from "../support/SpecSuite.mjs";
import { TimesPalatinoCases } from "../support/TimesPalatinoCases.mjs";

const suite = new SpecSuite("tex-pxfonts");
const cases = new TimesPalatinoCases("pxfonts");

cases.register(suite);

suite.test(["vary", "varmathbb"], "are commands of txfonts that this package does not have", (runner) => {
    for (const command of ["vary", "varv", "varw", "varBbbk", "varmathbb{C}"]) {
        cases.tex.undefinedCommand(cases.math(runner, "\\" + command), command);
    }
});
