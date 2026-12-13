/* Offline projective and kinematic QA. Canvas drawing is unnecessary for these tests. */
import { build } from 'esbuild';
let result = await build({
  entryPoints: ['tools/measure-motion.js'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  loader: { '.jpg': 'empty', '.png': 'empty' },
});
new Function(result.outputFiles[0].text)();
