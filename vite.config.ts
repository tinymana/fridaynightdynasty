import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const VERSION = (JSON.parse(readFileSync(r('./package.json'), 'utf8')) as { version: string }).version;

export default defineConfig({
  root: 'apps/client',
  // The version from package.json, for the announcer check and anywhere else the page has to say what it is.
  define: { __FND_VERSION__: JSON.stringify(VERSION) },
  plugins: [viteSingleFile()],
  resolve: {
    alias: {
      '@fnd/core': r('./packages/core/src/index.ts'),
      '@fnd/football-ai': r('./packages/football-ai/src/index.ts'),
      '@fnd/match-sim': r('./packages/match-sim/src/index.ts'),
      '@fnd/online': r('./packages/online/src/index.ts'),
      '@fnd/league': r('./packages/league/src/index.ts'),
    },
  },
  build: { outDir: '../../dist', emptyOutDir: true, chunkSizeWarningLimit: 4000, assetsInlineLimit: 100000000 },
  test: { root: '.', include: ['tests/**/*.test.ts'], testTimeout: 240000 },
});
