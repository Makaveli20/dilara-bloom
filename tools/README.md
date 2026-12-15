Sources for `remote.js` and `panel.js` (Firebase SDK 13.5.1 bundled with esbuild):

    npm i firebase@13.5.1 esbuild
    npx esbuild tools/remote-src.js --bundle --minify --format=iife --target=es2019 --outfile=remote.js
    npx esbuild tools/panel-src.js --bundle --minify --format=iife --target=es2019 --outfile=panel.js
