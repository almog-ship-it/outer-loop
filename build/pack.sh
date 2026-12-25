#!/bin/bash
# Usage: build/pack.sh arm64|x64   Makes dist/Outer Loop-darwin-<arch>/Outer Loop.app
set -e; cd "$(dirname "$0")/.."; A=${1:-arm64}
build/node_modules/.bin/electron-packager app "Outer Loop" --platform=darwin --arch=$A --electron-version=45.8.2 --out=dist --overwrite --icon=build/icon.icns --app-bundle-id=game.outerloop.mac --app-category-type=public.app-category.racing-games --app-version=1.1.0 --asar
