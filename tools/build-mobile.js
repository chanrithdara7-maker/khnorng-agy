/* Bundles the complete playable Mobile 3D Hanuman Flight Game into standalone HTML
   files: both root mobile.html (ready for GitHub Pages / PWA) and dist/Hanuman-Mobile.html. */
import { build } from 'esbuild';
import fs from 'node:fs';

const inline = (f, type) => 'data:' + type + ';base64,' + fs.readFileSync(f).toString('base64');

const res = await build({
  entryPoints: ['mobile/main.js'],
  bundle: true,
  minify: true,
  write: false,
  loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.mp3': 'dataurl' },
  target: 'es2020',
  legalComments: 'inline',
});

let style = fs
  .readFileSync('mobile/mobile.css', 'utf8')
  .replace('/*MOUL*/', () => inline('assets/Moul-Regular.ttf', 'font/ttf'));
style += `:root{--cover:url("${inline('assets/cover.jpg', 'image/jpeg')}")}`;

const licenses = ['Moul-OFL', 'three']
  .map((k) => fs.readFileSync('licenses/' + k + '.txt', 'utf8'))
  .join('\n');

const html =
  fs
    .readFileSync('mobile/index.html', 'utf8')
    .replace('/*STYLE*/', () => style)
    .replace('/*SCRIPT*/', () => res.outputFiles[0].text) +
  '\n<!--\n' +
  licenses.replaceAll('--', '—') +
  '\n-->';

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/Hanuman-Mobile.html', html);
fs.writeFileSync('mobile.html', html);

const mb = (Buffer.byteLength(html) / (1024 * 1024)).toFixed(2);
console.log(`Built mobile game: mobile.html & dist/Hanuman-Mobile.html (${mb} MB)`);
