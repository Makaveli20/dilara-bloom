Sources for `remote.js`, `panel.js` and `beta/remote.js` (Firebase SDK 13.5.1 bundled with esbuild):

    npm i firebase@13.5.1 esbuild
    npx esbuild tools/remote-src.js --bundle --minify --format=iife --target=es2019 --outfile=remote.js
    npx esbuild tools/panel-src.js --bundle --minify --format=iife --target=es2019 --outfile=panel.js
    npx esbuild tools/remote-beta-src.js --bundle --minify --format=iife --target=es2019 --outfile=beta/remote.js

The beta app itself has no bundler: `beta/build.sh` joins `beta/src/*.js` into `beta/app.js`
and `content.js` + `beta/i18n.js` into `beta/content.js`.
