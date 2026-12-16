#!/bin/sh
# Builds the beta's two script bundles (the browser loads plain files; there is no other build step):
#   app.js     = src/NN-*.js joined in order
#   content.js = the main app's content (journeys, letters, tips) + i18n.js (all UI text, tr + en)
set -e
cd "$(dirname "$0")"
cat src/[0-9][0-9]-*.js > app.js
cat ../content.js i18n.js > content.js
node --check app.js
node --check content.js
echo "app.js: $(wc -l < app.js) lines, content.js: $(wc -l < content.js) lines"
