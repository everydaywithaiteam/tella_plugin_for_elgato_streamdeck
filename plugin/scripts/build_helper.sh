#!/bin/bash
# Builds the universal (arm64 + x86_64) tellastate helper into the plugin's bin folder.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=com.local.tellarecorder.sdPlugin/bin/tellastate
TMP=$(mktemp -d)
swiftc -O -target arm64-apple-macos13  helper/tellastate.swift -o "$TMP/arm64"
swiftc -O -target x86_64-apple-macos13 helper/tellastate.swift -o "$TMP/x86_64"
lipo -create "$TMP/arm64" "$TMP/x86_64" -output "$OUT"
codesign -s - -f "$OUT"
rm -rf "$TMP"
echo "built $OUT"
