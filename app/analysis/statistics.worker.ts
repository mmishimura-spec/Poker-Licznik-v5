import { projectGames } from './statistics';

self.addEventListener('message', async ({ data }: MessageEvent<Parameters<typeof projectGames>[0]>) => {
  try {
    self.postMessage({ games: await projectGames(data) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Statistics projection failed' });
  }
});
