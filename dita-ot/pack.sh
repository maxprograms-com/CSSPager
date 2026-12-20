#!/bin/sh
# Packs the com.maxprograms.csspager DITA-OT plugin into a ZIP that you
# install with:  dita install com.maxprograms.csspager.zip

set -eu

cd "$(dirname "$0")"

NAME=com.maxprograms.csspager
OUTPUT="$NAME.zip"
FONTS=../manual/fonts

rm -f "$OUTPUT"

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

cp -R plugin/. "$STAGE"
rm -rf "$STAGE/fonts"
mkdir "$STAGE/fonts"
find "$FONTS" -maxdepth 1 -type f \( -name '*.ttf' -o -name '*.otf' -o -name 'OFL.txt' \) ! -name '* copy*' -exec cp {} "$STAGE/fonts/" \;

OUTPUT_PATH="$(pwd)/$OUTPUT"
(cd "$STAGE" && zip -r "$OUTPUT_PATH" . -x ".DS_Store" -x "*/.DS_Store")
zip -j "$OUTPUT" ../LICENSE

echo "Wrote $OUTPUT"
