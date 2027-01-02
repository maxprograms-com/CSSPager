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

import type { CssPropertyDefinition } from "../../css/generated/CssDefinitions.js";

export const SVG_PROPERTIES: ReadonlyArray<CssPropertyDefinition> = [
    { name: "color-interpolation", value: "auto | sRGB | linearRGB", initial: "sRGB", appliesTo: "container elements, graphics elements, gradient elements, ‘use’ and ‘animate’", inherited: "yes", percentages: "N/A", computedValue: "as specified", spec: "SVG2" },
    { name: "cx", value: "<length-percentage>", initial: "0", appliesTo: "‘circle’ and ‘ellipse’ elements", inherited: "no", percentages: "refer to the width of the current SVG viewport (see Units)", computedValue: "an absolute length or percentage", spec: "SVG2" },
    { name: "cy", value: "<length-percentage>", initial: "0", appliesTo: "‘circle’ and ‘ellipse’ elements", inherited: "no", percentages: "refer to the height of the current SVG viewport (see Units)", computedValue: "an absolute length or percentage", spec: "SVG2" },
    { name: "d", value: "none | <string>", initial: "none", appliesTo: "‘path’", inherited: "no", percentages: "N/A", computedValue: "as specified", spec: "SVG2" },
    { name: "fill", value: "none | <color> | <url> [none | <color>]? | context-fill | context-stroke", initial: "black", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "N/A", computedValue: "as specified, but with <color> values computed and <url> values made absolute", spec: "SVG2" },
    { name: "fill-opacity", value: "<'opacity'>", initial: "1", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "N/A", computedValue: "the specified value converted to a number, clamped to the range [0,1]", spec: "SVG2" },
    { name: "fill-rule", value: "nonzero | evenodd", initial: "nonzero", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "N/A", computedValue: "as specified", spec: "SVG2" },
    { name: "marker", value: "[ none | <marker-ref> ]{1,4} [ / <'marker-pattern'> ]? | <marker-ref>{0,4} [ <length-percentage> | <number> ] [ <length-percentage> | <number> | <marker-ref> ]*", initial: "not defined for shorthand properties", appliesTo: "shapes", inherited: "yes", percentages: "N/A", computedValue: "see individual properties", spec: "SVG2" },
    { name: "marker-end", value: "none | <marker-ref>", initial: "none", appliesTo: "shapes", inherited: "yes", percentages: "N/A", computedValue: "as specified, but with <url> values (that are part of a <marker-ref>) made absolute", spec: "SVG2" },
    { name: "marker-knockout-left", value: "<knockout-offset> | <knockout-shape> [ at <knockout-offset> ]?", initial: "0", appliesTo: "‘marker’", inherited: "no", percentages: "see prose", computedValue: "as specified", spec: "svg-markers" },
    { name: "marker-knockout-right", value: "<knockout-offset> | <knockout-shape> [ at <knockout-offset> ]?", initial: "0", appliesTo: "‘marker’", inherited: "no", percentages: "see prose", computedValue: "as specified", spec: "svg-markers" },
    { name: "marker-mid", value: "none | <marker-ref>", initial: "none", appliesTo: "shapes", inherited: "yes", percentages: "N/A", computedValue: "as specified, but with <url> values (that are part of a <marker-ref>) made absolute", spec: "SVG2" },
    { name: "marker-pattern", value: "<marker-gap>? <marker-ref-group> [ <marker-gap> <marker-ref-group> ]* <marker-gap>?", initial: "none", appliesTo: "markable elements", inherited: "yes", percentages: "refer to the length of the path", computedValue: "as specified, but with <url> values (that are part of a <marker-ref>) made absolute", spec: "svg-markers" },
    { name: "marker-segment", value: "none | <marker-ref>", initial: "none", appliesTo: "markable elements", inherited: "yes", percentages: "N/A", computedValue: "as specified, but with <url> values (that are part of a <marker-ref>) made absolute", spec: "svg-markers" },
    { name: "marker-start", value: "none | <marker-ref>", initial: "none", appliesTo: "shapes", inherited: "yes", percentages: "N/A", computedValue: "as specified, but with <url> values (that are part of a <marker-ref>) made absolute", spec: "SVG2" },
    { name: "paint-order", value: "normal | [ fill || stroke || markers ]", initial: "normal", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "N/A", computedValue: "as specified", spec: "SVG2" },
    { name: "path-length", value: "none | <length [0,∞]>", initial: "none", appliesTo: "‘path’, ‘circle’, ‘ellipse’, ‘line’, ‘polygon’, ‘polyline’, ‘rect’", inherited: "no", percentages: "N/A", computedValue: "the keyword none, or an absolute length", spec: "SVG2" },
    { name: "r", value: "<length-percentage>", initial: "0", appliesTo: "‘circle’ element", inherited: "no", percentages: "refer to the normalized diagonal of the current SVG viewport (see Units)", computedValue: "an absolute length or percentage", spec: "SVG2" },
    { name: "rx", value: "<length-percentage> | auto", initial: "auto", appliesTo: "‘ellipse’, ‘rect’ elements", inherited: "no", percentages: "refer to the width of the current SVG viewport (see Units)", computedValue: "an absolute length or percentage", spec: "SVG2" },
    { name: "ry", value: "<length-percentage> | auto", initial: "auto", appliesTo: "‘ellipse’, ‘rect’", inherited: "no", percentages: "refer to the height of the current SVG viewport (see Units)", computedValue: "an absolute length or percentage", spec: "SVG2" },
    { name: "shape-rendering", value: "auto | optimizeSpeed | crispEdges | geometricPrecision", initial: "auto", appliesTo: "shapes", inherited: "yes", percentages: "N/A", computedValue: "as specified", spec: "SVG2" },
    { name: "stop-color", value: "<'color'>", initial: "black", appliesTo: "‘stop’ elements", inherited: "no", percentages: "N/A", spec: "SVG2" },
    { name: "stop-opacity", value: "<'opacity'>", initial: "1", appliesTo: "‘stop’ elements", inherited: "no", percentages: "N/A", computedValue: "the specified value converted to a number, clamped to the range [0,1]", spec: "SVG2" },
    { name: "stroke", value: "none | <color> | <url> [none | <color>]? | context-fill | context-stroke", initial: "none", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "N/A", computedValue: "as specified, but with <color> values computed and <url> values made absolute", spec: "SVG2" },
    { name: "stroke-alignment", value: "center | inner | outer", initial: "center", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "N/A", computedValue: "as specified", spec: "svg-strokes" },
    { name: "stroke-dashadjust", value: "none | [stretch | compress] [dashes | gaps]?", initial: "none", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "N/A", computedValue: "as specified", spec: "svg-strokes" },
    { name: "stroke-dasharray", value: "none | <dasharray>", initial: "none", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "refer to the normalized diagonal of the current SVG viewport (see Units)", computedValue: "as comma separated list of absolute lengths or percentages, numbers converted to absolute lengths first, or keyword specified", spec: "SVG2" },
    { name: "stroke-dashcorner", value: "none | <length>", initial: "none", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "refer to the size of the current viewport (see Units)", computedValue: "absolute length or keyword specified", spec: "svg-strokes" },
    { name: "stroke-dashoffset", value: "<length-percentage> | <number>", initial: "0", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "refer to the normalized diagonal of the current SVG viewport (see Units)", computedValue: "an absolute length or percentage, numbers converted to absolute lengths first", spec: "SVG2" },
    { name: "stroke-linecap", value: "butt | round | square", initial: "butt", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "N/A", computedValue: "as specified", spec: "SVG2" },
    { name: "stroke-linejoin", value: "miter | round | bevel", initial: "miter", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "N/A", computedValue: "as specified", spec: "SVG2" },
    { name: "stroke-miterlimit", value: "<number>", initial: "4", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "N/A", computedValue: "as specified", spec: "SVG2" },
    { name: "stroke-opacity", value: "<'opacity'>", initial: "1", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "N/A", computedValue: "the specified value converted to a number, clamped to the range [0,1]", spec: "SVG2" },
    { name: "stroke-width", value: "<length-percentage> | <number>", initial: "1px", appliesTo: "shapes and text content elements", inherited: "yes", percentages: "refer to the normalized diagonal of the current SVG viewport (see Units)", computedValue: "an absolute length or percentage, numbers converted to absolute lengths first", spec: "SVG2" },
    { name: "text-anchor", value: "start | middle | end", initial: "start", appliesTo: "text content elements", inherited: "yes", percentages: "N/A", computedValue: "as specified", spec: "SVG2" },
    { name: "text-rendering", value: "auto | optimizeSpeed | optimizeLegibility | geometricPrecision", initial: "auto", appliesTo: "‘text’", inherited: "yes", percentages: "N/A", computedValue: "as specified", spec: "SVG2" },
    { name: "vector-effect", value: "none | [ non-scaling-stroke || non-scaling-size || non-rotation || fixed-position ]", initial: "none", appliesTo: "graphics elements and ‘use’", inherited: "no", percentages: "N/A", computedValue: "as specified", spec: "SVG2" },
    { name: "x", value: "<length-percentage>", initial: "0", appliesTo: "‘svg’, ‘rect’, ‘image’, ‘foreignObject’ elements", inherited: "no", percentages: "refer to the width of the current SVG viewport (see Units)", computedValue: "an absolute length or percentage", spec: "SVG2" },
    { name: "y", value: "<length-percentage>", initial: "0", appliesTo: "‘svg’, ‘rect’, ‘image’, ‘foreignObject’ elements", inherited: "no", percentages: "refer to the height of the current SVG viewport (see Units)", computedValue: "an absolute length or percentage", spec: "SVG2" }
];

export const SVG_TYPES: ReadonlyArray<readonly [string, string]> = [
    ["<dasharray>", "[ [ <length-percentage> | <number> ]+ ]#"],
    ["<knockout-offset>", "<length-percentage> | <number>"],
    ["<knockout-shape>", "<knockout-offset> inverted? circle | <knockout-offset>{2} inverted? ellipse | <knockout-offset>{1,2} inverted? [ rectangle | triangle ]"],
    ["<marker-gap>", "<length-percentage> | <number>"],
    ["<marker-ref-group>", "none | <marker-ref>+"],
    ["<marker-ref>", "<url> | child | select( <compound-selector># )"],
    ["<points>", "[ <number>+ ]#"]
];
