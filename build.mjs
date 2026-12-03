// Bundles src/ (including Leaflet and its CSS) into a single file: dist/route-player-card.js.
// Usage: npm run build   (or: npm run watch)
//        npm run build:dev → dist-dev/, registered as custom:route-player-card-dev for testing
//        in HA next to the released version (never published).

import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const dev = process.argv.includes('--dev');
const label = dev ? `${version}-dev` : version;

const options = {
  entryPoints: ['src/route-player-card.js'],
  outfile: dev ? 'dist-dev/route-player-card.js' : 'dist/route-player-card.js',
  bundle: true,
  format: 'esm',
  target: 'es2020',
  minify: true,
  loader: { '.css': 'text' },
  define: { __CARD_VERSION__: JSON.stringify(label), __CARD_DEV__: String(dev) },
  legalComments: 'inline', // keeps Leaflet's copyright notice (BSD-2-Clause)
  banner: {
    js: `/*! route-player-card ${label} | MIT License | https://github.com/Josefson92/route-player-card */`,
  },
};

if (process.argv.includes('--watch')) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log('Watching src/ …');
} else {
  await esbuild.build(options);
  console.log(`Built ${options.outfile} (${label})`);
}
