import { build } from 'esbuild';
import fs from 'node:fs';
const film = process.argv[2],
  dst = process.argv[3] || 'dist/Hanuman.html';
const inline = (f, type) => 'data:' + type + ';base64,' + fs.readFileSync(f).toString('base64');
const res = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  write: false,
  loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.mp3': 'dataurl' },
  target: 'es2020',
  legalComments: 'inline',
});
let style = fs
  .readFileSync('src/style.css', 'utf8')
  .replace('/*MOUL*/', () => inline('assets/Moul-Regular.ttf', 'font/ttf'));
style += ':root{--cover:url("' + inline('assets/cover.jpg', 'image/jpeg') + '")}';
const page = fs
  .readFileSync('src/base.html', 'utf8')
  .replace('/*STYLE*/', () => style)
  .replace(
    '/*SCRIPT*/',
    () =>
      'window.filmURL=' +
      (film ? JSON.stringify(inline(film, 'video/mp4')) : 'null') +
      ';\n' +
      res.outputFiles[0].text,
  );
const licenses = ['Moul-OFL', 'three']
  .map((k) => fs.readFileSync('licenses/' + k + '.txt', 'utf8'))
  .join('\n');
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync(dst, page + '\n<!--\n' + licenses.replaceAll('--', '—') + '\n-->');
