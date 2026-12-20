# CSSPager DITA-OT plugin

`com.maxprograms.csspager` is a DITA Open Toolkit plug-in that generates PDF
output with [CSSPager](https://www.npmjs.com/package/csspager). The DITA-OT
build pipeline does what it always does - validation, conrefs, keyrefs, topic
pulls and the map merge - and then hands the merged XML file to CSSPager
instead of the XSL-FO/FOP pipeline. The merged file keeps coming from
DITA-OT, so filtering, filtering maps, the map topicrefs, conrefs and similar
toolkit features work exactly as they do for the default PDF output.

This plug-in pairs the DITA-OT's map merge with CSSPager's XML-plus-CSS PDF
engine, using a stylesheet (and fonts) bundled inside the plug-in.

## What it does

Given a DITA map, the plug-in runs:

```sh
dita -i <map>.ditamap -f csspager [-o <path/to/outdir>]
```

This performs:

1. `preprocess2` - DITA-OT preprocessing (conrefs, keyrefs, topicpull, chunk
   handling, as usual)
2. the same `TopicMergeModule` merge that `org.dita.pdf2` uses for its PDF
   builds, producing `<mapname>_MERGED.xml` in the temporary directory
3. a small post-processor (`rewrite-images.js`) that rewrites the hashed
   image references of the merged file to the absolute source paths recorded
   in the job file - the same paths the FO pipeline resolves them to
4. CSSPager: `csspager -x <mapname>_MERGED.csspager.xml -c dita-ot.css -p <mapname>.pdf`
   (with `-l` added when `args.csspager.linearize` is `yes`)

## Output

The `-o` parameter is optional; by default the output goes to an `out` folder
**in the current working directory**, which is the default DITA-OT output
directory.

```sh
dita -i <map>.ditamap -f csspager            # writes to ./out
dita -i <map>.ditamap -f csspager -o build   # writes to ./build
```

The output directory contains only:

- `<mapname>.pdf` - the PDF

The merged XML and the image files are handled by the temporary directory,
not the output directory: the plugin renders the merged file from the
temporary directory, and DITA-OT deletes the temporary directory after the
build (its `--clean.temp` default). The images live in the source tree and
are rewritten to their absolute source paths before the render, so they
resolve regardless of the output location.

To keep the merged XML and the intermediate files for re-styling or
inspection, pass `--clean.temp=no`:

```sh
dita -i <map>.ditamap -f csspager --clean.temp=no
```

The temporary files stay in DITA-OT's temporary directory (the same location
the default PDF pipeline uses), where `<mapname>_MERGED.xml` and the
rewritten `<mapname>_MERGED.csspager.xml` can be found.

## Prerequisites

- [DITA Open Toolkit](https://www.dita-ot.org/) 4.x installed and on your PATH
  (the plug-in requires the `org.dita.pdf2` plug-in, which ships with the
  DITA Open Toolkit)
- Node.js 24 or newer
- CSSPager installed globally:

  ```sh
  npm i -g csspager
  ```

  Verify the command is available: `csspager --help`

## Installation

Install the plug-in from the `com.maxprograms.csspager.zip` file in this
folder:

```sh
dita install com.maxprograms.csspager.zip
```

You can now use the new `csspager` transformation type:

```sh
dita -i path/to/bookmap.ditamap -f csspager [-o <path/to/outdir>]
```

To stop using it:

```sh
dita uninstall com.maxprograms.csspager
```

## Building the ZIP

You only need this to change the plug-in. From this folder, run:

```sh
./pack.sh
```

This creates a new `com.maxprograms.csspager.zip` in this folder. The
installer reads `plugin.xml` from the root of the ZIP, which is what
`pack.sh` arranges.

## The default stylesheet and fonts

The plug-in bundles:

- `dita-ot.css` - an `samples/dita-ot.css` copy, adapted to the DITA-OT merged
  structure (the map comes first, then the topics), with the fonts for the
  languages listed below and page setup (A4, running headers and footers)
- `fonts/` - Noto Sans (Regular/Bold/Italic/BoldItalic), Noto Sans Arabic,
  Noto Sans Hebrew, Noto Sans Devanagari and Noto Sans Thai (each
  Regular/Bold), Noto Serif Display (Regular/Bold/Italic/BoldItalic), Noto
  Sans Mono, Noto Sans Math and Noto Sans CJK JP, Noto Sans SC, Noto Sans TC and
  Noto Sans KR, plus the OFL.txt license for the fonts

## Supported languages

The default stylesheet sets the font for the text of these languages. The
language of a topic is read from its `xml:lang` attribute.

| Language | Language code | Script | Font |
| --- | --- | --- | --- |
| Arabic | `ar` | Arabic | Noto Sans Arabic |
| Belarusian | `be` | Cyrillic | Noto Sans |
| Bosnian | `bs` | Latin | Noto Sans |
| Bulgarian | `bg` | Cyrillic | Noto Sans |
| Catalan | `ca` | Latin | Noto Sans |
| Chinese, Simplified | `zh`, `zh-Hans`, `zh-CN`, `zh-SG` | Han | Noto Sans SC |
| Chinese, Traditional | `zh-Hant`, `zh-TW`, `zh-HK`, `zh-MO` | Han | Noto Sans TC |
| Croatian | `hr` | Latin | Noto Sans |
| Czech | `cs` | Latin | Noto Sans |
| Danish | `da` | Latin | Noto Sans |
| Dutch | `nl` | Latin | Noto Sans |
| English | `en` | Latin | Noto Sans |
| Estonian | `et` | Latin | Noto Sans |
| Finnish | `fi` | Latin | Noto Sans |
| French | `fr` | Latin | Noto Sans |
| German | `de` | Latin | Noto Sans |
| Greek | `el` | Greek | Noto Sans |
| Hebrew | `he` | Hebrew | Noto Sans Hebrew |
| Hindi | `hi` | Devanagari | Noto Sans Devanagari |
| Hungarian | `hu` | Latin | Noto Sans |
| Icelandic | `is` | Latin | Noto Sans |
| Indonesian | `id` | Latin | Noto Sans |
| Italian | `it` | Latin | Noto Sans |
| Japanese | `ja` | Han, Hiragana, Katakana | Noto Sans CJK JP |
| Kazakh | `kk` | Cyrillic | Noto Sans |
| Korean | `ko` | Hangul, Han | Noto Sans KR |
| Latvian | `lv` | Latin | Noto Sans |
| Lithuanian | `lt` | Latin | Noto Sans |
| Macedonian | `mk` | Cyrillic | Noto Sans |
| Malay | `ms` | Latin | Noto Sans |
| Marathi | `mr` | Devanagari | Noto Sans Devanagari |
| Nepali | `ne` | Devanagari | Noto Sans Devanagari |
| Norwegian | `no`, `nb`, `nn` | Latin | Noto Sans |
| Persian | `fa` | Arabic | Noto Sans Arabic |
| Polish | `pl` | Latin | Noto Sans |
| Portuguese | `pt` | Latin | Noto Sans |
| Romanian | `ro` | Latin | Noto Sans |
| Russian | `ru` | Cyrillic | Noto Sans |
| Serbian | `sr` | Cyrillic, Latin | Noto Sans |
| Slovak | `sk` | Latin | Noto Sans |
| Slovenian | `sl` | Latin | Noto Sans |
| Spanish | `es` | Latin | Noto Sans |
| Swedish | `sv` | Latin | Noto Sans |
| Thai | `th` | Thai | Noto Sans Thai |
| Turkish | `tr` | Latin | Noto Sans |
| Ukrainian | `uk` | Cyrillic | Noto Sans |
| Urdu | `ur` | Arabic | Noto Sans Arabic |
| Vietnamese | `vi` | Latin | Noto Sans |

Arabic, Hebrew, Persian and Urdu text is set right to left: the stylesheet
gives `direction: rtl` to every element in an `ar`, `he`, `fa` or `ur`
language, and to every element with `dir="rtl"`.
Margins, borders and indents of the lists, notes and the table of contents
use logical properties, so they flip with the text direction.

The labels that the stylesheet generates ("Note", "Important", "Notice",
"Procedure", "Table of Contents", "Glossary" and the task section headings)
are translated into every language of the table. They are defined per language
in `labels.css`, which `dita-ot.css` imports. A language that has no entry
there gets the English labels.

Most of the translations come from the [DITA Open
Toolkit](https://www.dita-ot.org/), which is licensed under the Apache License
2.0: the strings files of its `org.dita.base` plug-in (Copyright IBM
Corporation) and of its `org.dita.pdf2` plug-in (Copyright Idiom
Technologies, Inc.). The texts that the toolkit does not have (Persian,
Marathi, Nepali and the "Notice" label of most languages) and a few
corrections were written for this plug-in.

To use your own stylesheet instead of the bundled one, pass an override:

```sh
dita -i path/to/bookmap.ditamap -f csspager --args.csspager.css path/to/custom.css [-o <path/to/outdir>]
```

Any stylesheet that works with the merged file can be used this way. The
@font-face rules in the stylesheet are resolved relative to the stylesheet, so
ship your own fonts next to your own stylesheet if you want them.

The fonts are not stored in `plugin/`. `pack.sh` copies them from
`../manual/fonts` into the `fonts/` folder of the ZIP, so the manual and the
plug-in share one set. To replace the bundled fonts, change the files in
`manual/fonts` and re-pack.

## Linearization

A linearized PDF lets a viewer show the first page before the whole file has
downloaded. By default the plug-in writes a PDF that is not linearized. To
linearize it, pass `args.csspager.linearize`:

```sh
dita -i path/to/bookmap.ditamap -f csspager --args.csspager.linearize=yes [-o <path/to/outdir>]
```

The plug-in then calls `csspager` with `-l`.

## Project layout

```text
dita-ot/
  pack.sh            # packs plugin/ and ../manual/fonts into com.maxprograms.csspager.zip
  plugin/            # the plug-in itself
    plugin.xml       # plug-in descriptor (id com.maxprograms.csspager)
    build.xml        # the dita2csspager target (merge + CSSPager)
    rewrite-images.js # rewrites the merged file's hashed image references
    dita-ot.css
  README.md          # this file
```

## Notes

- The plug-in reuses DITA-OT's preprocess and its map merge, so the merged
  file is produced by the same pipeline as the default PDF output. The
  transformation type `csspager` is a new print type, available with the
  standard `-f`/`-o` command-line arguments.
- Output naming matches DITA-OT's own convention: the PDF is written to the
  output directory and is named after the map (or after `--args.output.base`
  if you pass it).
- The plug-in shells out to the global `csspager` command; it does not vendor
  CSSPager or Node code.
