// Builds www/, the web files packed into the APK: the v2 beta (../beta) plus the native bridge.
// Env: BLOOM_VERSION_NAME, BLOOM_VERSION_CODE (set by the GitHub workflow). Run: npm run www
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const beta = path.resolve(root, '..', 'beta');
const www = path.join(root, 'www');

execFileSync('sh', [path.join(beta, 'build.sh')], { stdio: 'inherit' });
fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(path.join(www, 'icons'), { recursive: true });
for (const f of ['styles.css', 'app.js', 'content.js', 'remote.js', 'firebase-config.js']) {
  fs.copyFileSync(path.join(beta, f), path.join(www, f));
}
for (const f of fs.readdirSync(path.join(beta, 'icons'))) {
  fs.copyFileSync(path.join(beta, 'icons', f), path.join(www, 'icons', f));
}

const build = { version: process.env.BLOOM_VERSION_NAME || '2.0.0-dev', code: Number(process.env.BLOOM_VERSION_CODE || 0) };
fs.writeFileSync(path.join(www, 'build-info.js'), `window.BLOOM_BUILD = ${JSON.stringify(build)};\n`);

execFileSync(path.join(root, 'node_modules', '.bin', 'esbuild'), [
  path.join(root, 'native-src', 'native.js'), '--bundle', '--minify', '--format=iife', '--target=es2020', '--log-level=warning',
  `--outfile=${path.join(www, 'native.js')}`,
], { stdio: 'inherit' });

// Same page as the beta, without the web-only bits, and with the bridge loaded before app.js.
let html = fs.readFileSync(path.join(beta, 'index.html'), 'utf8');
html = html
  .replace(/<title>[^<]*<\/title>/, '<title>Bloom</title>')
  .replace(/\n\s*<link rel="manifest"[^>]*>/, '')
  .replace(/\n\s*<meta name="robots"[^>]*>/, '')
  .replace('<script src="firebase-config.js"></script>',
    '<script src="firebase-config.js"></script>\n  <script src="build-info.js"></script>\n  <script src="native.js"></script>');
if (!html.includes('src="native.js"') || !html.includes('src="app.js"')) throw new Error('index.html changed shape: native.js could not be added');
fs.writeFileSync(path.join(www, 'index.html'), html);
console.log(`www ready: Bloom ${build.version} (${build.code})`);
