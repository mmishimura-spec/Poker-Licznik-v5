import { baseline } from './storage/internal/layout';

interface Compiled {
  release: string | null; packageVersion: string; environment: string; kind: 'build' | 'dev';
  commit: string | null; dirty: boolean | null; builtAt: string | null;
}
declare const __POKER_BUILD__: Compiled;

// UI-02C: metadata of the running bundle, compiled in at build time (scripts/build-info.mjs). It describes the shell that is
// executing — also offline — and not the latest deployment on the server. Engine, command contract and database schema are
// technical versions, shown separately from the release label.
const compiled: Compiled | null = typeof __POKER_BUILD__ === 'undefined' ? null : __POKER_BUILD__;
export const engineVersion = '5.0.0';
export const contractVersion = 2;
export const buildInfo = {
  release: compiled?.release ?? null,
  packageVersion: compiled?.packageVersion ?? null,
  environment: compiled?.environment ?? null,
  kind: compiled?.kind ?? null,
  commit: compiled?.commit ?? null,
  dirty: compiled?.dirty ?? null,
  builtAt: compiled?.builtAt ?? null,
  engineVersion,
  contractVersion,
  schemaVersion: baseline,
};
export const releaseLabel = () => (buildInfo.release ?? 'wersja nieznana') + (buildInfo.kind === 'dev' ? ' · dev' : '');
export const shortCommit = () => buildInfo.commit ? buildInfo.commit.slice(0, 7) + (buildInfo.dirty ? '+zmiany' : '') : null;
