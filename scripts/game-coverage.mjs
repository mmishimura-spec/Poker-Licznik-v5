import process from 'node:process';
import { URL } from 'node:url';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import v8ToIstanbul from 'v8-to-istanbul';
import coverage from 'istanbul-lib-coverage';

const root = process.cwd();
const map = coverage.createCoverageMap();
const output = resolve('test-results');
let reports = 0;
for (const name of await readdir(output, { recursive: true })) {
  if (!name.endsWith('game-v8.json')) continue;
  const entries = JSON.parse(await readFile(join(output, name), 'utf8'));
  reports++;
  for (const entry of entries) {
    const path = resolve(root, '.' + new URL(entry.url).pathname);
    if (!entry.source || !entry.source.includes('sourceMappingURL=')) throw new Error('Missing source mapping: ' + path);
    const convert = v8ToIstanbul(path, 0, { source: entry.source });
    await convert.load();
    convert.applyCoverage(entry.functions);
    map.merge(convert.toIstanbul());
  }
}
if (!reports || !map.files().length) throw new Error('No Chromium coverage was collected');

const files = map.files().sort().map((file) => {
  const relativePath = relative(root, file);
  const summary = map.fileCoverageFor(file).toSummary().toJSON();
  return { file: relativePath, lines: summary.lines, branches: summary.branches };
});
const groups = {};
for (const prefix of ['app/game/', 'app/finance/', 'app/storage/internal/']) {
  const group = coverage.createCoverageMap();
  for (const file of map.files()) if (relative(root, file).startsWith(prefix)) group.addFileCoverage(map.fileCoverageFor(file));
  const subset = group.getCoverageSummary().toJSON();
  groups[prefix] = { lines: subset.lines, branches: subset.branches };
}
process.stdout.write(JSON.stringify({ reports, groups, files }, null, 2) + '\n');
