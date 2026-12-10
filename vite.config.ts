import { baseline, localStores, stores } from './app/storage/internal/layout.ts';
import { pwa } from './scripts/pwa.mjs';
import { buildInfo } from './scripts/build-info.mjs';
import { defineConfig } from 'vite';
import { environmentForMode, localTestOrigin, testOriginForBuild } from './app/environment.ts';

export default defineConfig(({ command, mode }) => {
  const environment = environmentForMode(mode);
  const vercel = process.env.VERCEL === '1';
  if (vercel && (command !== 'build' || mode !== 'test' || process.env.VERCEL_ENV === 'preview')) {
    throw new Error('Vercel allows only the approved TEST deployment');
  }
  const testOrigin = command === 'build' && mode === 'test'
    ? testOriginForBuild(process.env.TEST_ORIGIN, vercel)
    : localTestOrigin;
  const local = new URL(localTestOrigin);
  const localServer = {
    host: local.hostname,
    port: Number(local.port),
    strictPort: true,
  };

  return {
    define: { __POKER_TEST_ORIGIN__: JSON.stringify(testOrigin),
      __POKER_BUILD__: JSON.stringify(buildInfo({ environment: environment.name, command })) },
    server: localServer,
    plugins: [pwa(environment.name, { main: stores, local: localStores }, baseline)],
    preview: localServer,
    build: { outDir: `dist/${environment.name.toLowerCase()}` },
  };
});
