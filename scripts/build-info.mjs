import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';

// Build metadata compiled into the bundle (UI-02C). Identifies the running shell offline. A missing commit stays null:
// it is never replaced by a placeholder that could look like a real SHA.
function git(args) {
  try { return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; }
}
export function buildInfo({ environment, command }) {
  const release = JSON.parse(readFileSync(new URL('../release.json', import.meta.url), 'utf8')).label;
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  const candidate = process.env.POKER_BUILD_COMMIT ?? process.env.VERCEL_GIT_COMMIT_SHA ?? git(['rev-parse', 'HEAD']);
  const commit = typeof candidate === 'string' && /^[0-9a-f]{40}$/u.test(candidate) ? candidate : null;
  const status = commit && !process.env.POKER_BUILD_COMMIT && !process.env.VERCEL_GIT_COMMIT_SHA ? git(['status', '--porcelain']) : null;
  const epoch = Number(process.env.SOURCE_DATE_EPOCH);
  return {
    release: typeof release === 'string' && release ? release : null,
    packageVersion: pkg,
    environment,
    kind: command === 'build' ? 'build' : 'dev',
    commit,
    // null = unknown (no git metadata or commit supplied from outside); true = built from a working tree with local changes.
    dirty: status === null ? null : status.length > 0,
    builtAt: new Date(Number.isFinite(epoch) && epoch > 0 ? epoch * 1000 : Date.now()).toISOString(),
  };
}
