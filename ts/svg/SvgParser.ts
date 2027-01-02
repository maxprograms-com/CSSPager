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

import type { XMLDocument } from "typesxml";
import { DOMBuilder } from "typesxml";
import type { ImageReader } from "../images/ImageFormats.js";
import { XmlTreeBuilder } from "../parse/XmlTreeBuilder.js";

export class SvgParser {

    parse(read: ImageReader, url: string): XMLDocument {
        const builder: DOMBuilder = new DOMBuilder();
        new XmlTreeBuilder().parseImage(builder, read, url);
        const document: XMLDocument | undefined = builder.getDocument();
        if (document === undefined || document.getRoot() === undefined) {
            throw new Error("The SVG image " + url + " has no root element");
        }
        return document;
    }
}
