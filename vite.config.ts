import { pwa } from './scripts/pwa.mjs';
import { defineConfig } from 'vite';
import { environmentForMode, environments } from './app/environment.ts';

export default defineConfig(({ mode }) => {
  const environment = environmentForMode(mode);
  const local = new URL(environments.TEST.origin);
  const localServer = {
    host: local.hostname,
    port: Number(local.port),
    strictPort: true,
  };

  return {
    server: localServer,
    plugins: [pwa(environment.name)],
    preview: localServer,
    build: { outDir: `dist/${environment.name.toLowerCase()}` },
  };
});
