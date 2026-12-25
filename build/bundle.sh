#!/bin/bash
# Bundle the game into app/, ready for Electron.
set -e; cd "$(dirname "$0")/.."
NODE_PATH=build/node_modules build/node_modules/.bin/esbuild js/main.js --bundle --minify --format=iife --target=safari16,chrome120 --legal-comments=eof --outfile=app/game.js
python3 - <<'P'
import re
s=open('index.html').read()
s=re.sub(r'<script type="importmap">.*?</script>\n','<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; img-src \'self\' data: blob:; font-src data:; style-src \'self\' \'unsafe-inline\'; script-src \'self\'">\n',s)
s=re.sub(r'<meta name="claude:search".*?>\n','',s)
s=s.replace('<script type="module" src="js/main.js"></script>','<script src="game.js"></script>')
open('app/index.html','w').write(s)
P
cp style.css fonts.css app/
