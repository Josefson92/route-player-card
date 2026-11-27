// Bundles src/ (including Leaflet and its CSS) into a single file: dist/route-player-card.js.
// Usage: npm run build   (or: npm run watch)

import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

const options = {
  entryPoints: ['src/route-player-card.js'],
  outfile: 'dist/route-player-card.js',
  bundle: true,
  format: 'esm',
  target: 'es2020',
  minify: true,
  loader: { '.css': 'text' },
  define: { __CARD_VERSION__: JSON.stringify(version) },
  legalComments: 'inline', // keeps Leaflet's copyright notice (BSD-2-Clause)
  banner: {
    js: `/*! route-player-card ${version} | MIT License | https://github.com/Josefson92/route-player-card */`,
  },
};

if (process.argv.includes('--watch')) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log('Watching src/ …');
} else {
  await esbuild.build(options);
  console.log(`Built dist/route-player-card.js (${version})`);
}
