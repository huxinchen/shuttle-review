import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { zipSync } from 'fflate';

const text = (file) => read(file, 'utf8');
const sha = (data) => createHash('sha256').update(data).digest('hex');
const dest = 'dist/';
const model = read('models/pose_landmarker_lite.task');
if (sha(model) !== '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a')
  throw new Error('Model SHA-256 mismatch');
const prefix = 'node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.';
const assets = { loader: read(prefix + 'js'), vision: read(prefix + 'wasm'), pose: model };
const compressed = Object.fromEntries(
  Object.entries(assets).map(([n, b]) => [n, gzipSync(b, { level: 9 })]),
);
const bundle = async (file, define = {}) =>
  (
    await build({
      entryPoints: ['src/' + file],
      bundle: true,
      write: false,
      target: 'es2022',
      format: 'iife',
      minify: true,
      charset: 'utf8',
      define,
      legalComments: 'inline',
    })
  ).outputFiles[0].text;
const worker = await bundle('pose-worker.js');
const notices = [
  'LICENSE',
  'THIRD_PARTY.md',
  'licenses/Apache-2.0.txt',
  'node_modules/mediabunny/LICENSE',
]
  .map(text)
  .join('\n\n');
const app = await bundle('app.js', {
  __WORKER__: JSON.stringify(worker),
  __NOTICES__: JSON.stringify(notices),
});
const logo =
  '<svg viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg" fill="none"><g transform="rotate(40 18 18)"><path d="M6 7l5-4 4 2 3-3 3 3 4-2 5 4-7 15H13z" fill="#c0fa64"/><path d="M11 6l4 13M18 5v14M25 6l-4 13" stroke="#142829" stroke-width="1.6"/><path d="M13 24h10v3a5 5 0 0 1-10 0z" fill="#fff"/></g></svg>';
const html = (offline) =>
  text('src/index.html')
    .replace('%%CONNECT%%', offline ? '' : "'self'")
    .replace('%%ICON%%', encodeURIComponent(logo))
    .replace('%%LOGO%%', logo)
    .replace('%%CSS%%', () => text('src/style.css') + '\n' + text('src/v2.css'))
    .replace('%%ASSETS%%', () =>
      offline
        ? Object.entries(compressed)
            .map(
              ([k, b]) =>
                '<script id="bin-' +
                k +
                '" type="application/octet-stream">' +
                b.toString('base64') +
                '</script>',
            )
            .join('\n')
        : '',
    )
    .replace('%%APP%%', () => app.replace(/<\/script/gi, '<\\/script'));
const site = {
  'index.html': Buffer.from(html(false)),
  ...Object.fromEntries(Object.entries(compressed).map(([k, b]) => ['assets/' + k + '.bin', b])),
};
const offline = {
  '羽迹.html': Buffer.from(html(true)),
  '使用说明.txt': Buffer.from('\ufeff' + text('使用说明.txt')),
};
mkdirSync(dest + 'site/assets', { recursive: true });
for (const [key, b] of Object.entries(site)) write(dest + 'site/' + key, b);
write(dest + '羽迹.html', offline['羽迹.html']);
const sums = [];
for (const [file, files] of [
  ['ShuttleReview-offline.zip', offline],
  ['ShuttleReview-site.zip', site],
]) {
  const bytes = zipSync(files, { level: 6, mtime: new Date(2026, 11, 1, 0, 0, 0) });
  write(dest + file, bytes);
  sums.push(sha(bytes) + '  ' + file);
}
write(dest + 'SHA256SUMS.txt', sums.join('\n') + '\n');
console.log(sums.join('\n'));
