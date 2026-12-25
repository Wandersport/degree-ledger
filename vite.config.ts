import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

function offlinePrecachePlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'degree-ledger-offline-precache',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    writeBundle(_options, bundle) {
      const staticAssets = ['./', './index.html', './icon.svg', './manifest.webmanifest'];
      const builtAssets = Object.keys(bundle)
        .filter((fileName) => fileName !== 'sw.js' && !fileName.endsWith('.map'))
        .sort()
        .map((fileName) => `./${fileName}`);
      const precacheList = [...new Set([...staticAssets, ...builtAssets])];
      const hash = createHash('sha256');
      hash.update(precacheList.join('|'));
      for (const staticFile of ['index.html', 'icon.svg', 'manifest.webmanifest']) {
        try {
          hash.update(readFileSync(resolve(process.cwd(), outDir, staticFile)));
        } catch {
          // Ignore missing optional static file during hash computation.
        }
      }
      const versionHash = hash.digest('hex').slice(0, 10);

      const template = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
      const rendered = template
        .replace(
          "const CACHE_NAME = 'degree-ledger-v1';",
          `const CACHE_NAME = ${JSON.stringify(`degree-ledger-${versionHash}`)};`,
        )
        .replace(
          "const APP_SHELL = ['./', './index.html', './icon.svg', './manifest.webmanifest'];",
          `const APP_SHELL = ${JSON.stringify(precacheList, null, 2)};`,
        );

      writeFileSync(resolve(process.cwd(), outDir, 'sw.js'), rendered, 'utf8');
    },
  };
}

export default defineConfig({
  base: '/ws100-tools/degree-ledger/',
  plugins: [offlinePrecachePlugin()],
  esbuild: {
    jsx: 'automatic',
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 8192,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: false,
  },
});
