#!/bin/bash
# Usage: build/ship.sh arm64|x64 <name.zip>   Packs, signs without an Apple account, and zips into dist/.
# On a Mac this uses codesign. Elsewhere it needs rcodesign on the PATH.
set -e; cd "$(dirname "$0")/.."; A=${1:-arm64}; N=${2:-Outer-Loop-$A.zip}; bash build/pack.sh "$A"; D="dist/Outer Loop-darwin-$A"
if command -v codesign >/dev/null; then codesign --force --deep --sign - "$D/Outer Loop.app"; else rcodesign sign "$D/Outer Loop.app"; fi
rm -f "dist/$N"; (cd "$D"; zip -qry -9 "../$N" "Outer Loop.app"); ls -la "dist/$N"
