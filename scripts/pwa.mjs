import { URL } from 'node:url';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export function pwa(environment, layouts, schema) {
  return {
    name: 'home-pwa',
    apply: 'build',
    async writeBundle({ dir }) {
      const paths = (await readdir(dir, { recursive: true, withFileTypes: true }))
        .filter(entry => entry.isFile() && !['sw.js', 'manifest.webmanifest'].includes(entry.name))
        .map(entry => join(entry.parentPath, entry.name).slice(dir.length).replace(/^\/?/, '/')).sort();
      const manifest = JSON.stringify({
        id: '/', name: environment === 'TEST' ? 'Poker Licznik v5 TEST' : 'Poker Licznik v5', short_name: environment === 'TEST' ? 'Poker TEST' : 'Poker Licznik',
        lang: 'pl', start_url: '/', scope: '/', display: 'standalone', theme_color: '#10251e', background_color: '#10251e',
        icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
      });
      const files = Object.fromEntries(await Promise.all(paths.map(async path =>
        [path, createHash('sha256').update(await readFile(join(dir, path))).digest('hex')])));
      files['/manifest.webmanifest'] = createHash('sha256').update(manifest).digest('hex');
      const cache = `poker-home-${environment}-${createHash('sha256').update(JSON.stringify(files)).digest('hex')}`;
      await writeFile(join(dir, 'manifest.webmanifest'), manifest);
      const worker = await readFile(new URL('../app/ui/service-worker.txt', import.meta.url), 'utf8');
      await writeFile(join(dir, 'sw.js'), `const ENVIRONMENT = ${JSON.stringify(environment)};\nconst CACHE = ${JSON.stringify(cache)};\nconst ASSETS = ${JSON.stringify(files)};\nconst LAYOUTS = ${JSON.stringify(layouts)};\nconst SCHEMA = ${JSON.stringify(schema)};\n${worker}`);
    },
  };
}
