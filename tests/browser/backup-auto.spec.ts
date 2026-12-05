import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import type {} from './game-harness';

test('B04 commits a redemption and a zero exit once across failed backup attempts and competing workers', async ({ page }) => {
  await page.goto('/tests/browser/harness.html');
  await page.waitForFunction(() => Boolean(window.dev05));
  const setup = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup(true);
    await dev.start(ids.game, ids.session, 3100, true);
    const api = await window.dev05.open();
    const prior = await api.backup.flushAuto(ids.owner);
    await dev.doCommand({ type: 'CHIP_REDEMPTION', sessionId: ids.session, playerId: ids.alice, playerConsentConfirmed: true,
      returnMode: 'PARTIAL', returnedChips: [{ colorId: ids.red, quantity: 2 }] });
    const deferred = await api.backup.flushAuto(ids.owner);
    await dev.commitFull();
    await dev.doCommand({ type: 'CHIP_REDEMPTION', sessionId: ids.session, playerId: ids.carol, playerConsentConfirmed: true,
      returnMode: 'EXIT_WITHOUT_CHIPS', zeroChipsConfirmed: true });
    const jobs = await dev.pendingRedemptionBackups();
    const before = await dev.image();
    const failures: string[] = [];
    const file = FileSystemFileHandle.prototype;
    const stream = FileSystemWritableFileStream.prototype;
    const nativeCreate = file.createWritable;
    const nativeWrite = stream.write;
    const nativeRead = file.getFile;
    const nativeAdd = IDBObjectStore.prototype.add;
    const name = jobs[0]!.backupId + '.json';
    const abort = () => { throw new DOMException('Injected backup failure', 'AbortError'); };
    for (const boundary of ['before-write', 'write', 'readback', 'history']) {
      if (boundary === 'before-write') file.createWritable = function (options) {
        if (this.name === name) abort();
        return nativeCreate.call(this, options);
      };
      if (boundary === 'write') stream.write = async () => abort();
      if (boundary === 'readback') file.getFile = async function () {
        const saved = await nativeRead.call(this);
        if (this.name === name && saved.size > 0) abort();
        return saved;
      };
      if (boundary === 'history') IDBObjectStore.prototype.add = function (value, key) {
        if (this.name === 'auditEvents' && value.payload?.action === 'BACKUP_VERIFIED') abort();
        return nativeAdd.call(this, value, key);
      };
      try {
        await api.backup.flushAuto(ids.owner);
        throw new Error('Failure was not injected: ' + boundary);
      } catch (error) {
        if ((error as { code?: string }).code !== 'TRANSACTION_ABORTED') throw error;
        failures.push(boundary);
      } finally {
        file.createWritable = nativeCreate;
        stream.write = nativeWrite;
        file.getFile = nativeRead;
        IDBObjectStore.prototype.add = nativeAdd;
      }
    }
    const afterFailures = await dev.image();
    const pending = await dev.pendingRedemptionBackups();
    api.close();
    return { before, afterFailures, prior, deferred, jobs, pending, failures };
  });
  expect(setup.prior.length).toBeGreaterThan(0);
  expect(setup.deferred).toEqual([]);
  expect(setup.failures).toEqual(['before-write', 'write', 'readback', 'history']);
  expect(setup.pending.map(({ backupId }) => backupId)).toEqual(setup.jobs.map(({ backupId }) => backupId));

  await page.reload();
  await page.waitForFunction(() => Boolean(window.dev05));
  const completed = await page.evaluate(async (jobs) => {
    const dev = window.dev04;
    const api = await window.dev05.open(), rival = await window.dev05.open();
    const workers = await Promise.all([api.backup.flushAuto(dev.ids.owner), rival.backup.flushAuto(dev.ids.owner)]);
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('poker-backups-TEST');
    const files = await Promise.all(jobs.map(async ({ backupId }) =>
      (await (await dir.getFileHandle(backupId + '.json')).getFile()).text()));
    const retry = await api.backup.flushAuto(dev.ids.owner);
    api.close();
    rival.close();
    return { workers, retry, files, state: await dev.image(), pending: await dev.pendingRedemptionBackups() };
  }, setup.jobs);
  expect(completed.workers.flat().sort()).toEqual(setup.jobs.map(({ backupId }) => backupId).sort());
  expect(completed.retry).toEqual([]);
  expect(completed.pending).toEqual([]);
  for (const table of ['ledgerEntries', 'ledgerTransactions', 'chipMovements', 'operationIntents']) {
    expect(setup.afterFailures[table]).toEqual(setup.before[table]);
    expect(completed.state[table]).toEqual(setup.before[table]);
  }
  for (const [i, job] of setup.jobs.entries()) {
    const envelope = JSON.parse(completed.files[i]!);
    const snapshot = JSON.parse(envelope.payload);
    expect(envelope.checksum).toBe(createHash('sha256').update(envelope.payload, 'utf8').digest('hex'));
    expect(snapshot.backupId).toBe(job.backupId);
    expect(snapshot.data.auditEvents).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: job.source.auditEventId }),
      expect.objectContaining({ id: job.source.receiptEventId, receipt: expect.objectContaining({ kind: 'STANDARD' }) }),
    ]));
    expect((completed.state.auditEvents as { payload: { action: string; backupId?: string } }[]).filter(({ payload }) =>
      payload.action === 'BACKUP_VERIFIED' && payload.backupId === job.backupId)).toHaveLength(1);
  }
});

test('B04 settlement backup waits for controls and keeps the external obligation until actual readback', async ({ page }) => {
  await page.goto('/tests/browser/harness.html');
  await page.waitForFunction(() => Boolean(window.dev05));
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    const api = await window.dev05.open();
    const obligations = async (external?: File) => api.backup.obligations(ids.owner, await dev.currentToken(),
      external ? [{ type: 'EXTERNAL', file: external }] : []);
    const old = await window.dev05.request(undefined, 'EXTERNAL');
    const storage = await navigator.storage.getDirectory();
    async function exportCopy(id: typeof old.backupId, name: string) {
      const file = await storage.getFileHandle(name, { create: true });
      await api.backup.export(await window.dev05.request(id, 'EXTERNAL'), file);
      return file;
    }
    await api.backup.generate(old);
    const oldFile = await exportCopy(old.backupId, 'older.json');
    await api.backup.verify(await window.dev05.request(old.backupId, 'EXTERNAL'), oldFile);
    await dev.settled();
    const deferred = await api.backup.flushAuto(ids.owner);
    const pending = await obligations(await oldFile.getFile());
    await dev.cashControl('AFTER_GAME', 2300, ids.session);
    const completed = await api.backup.flushAuto(ids.owner);
    const next = await window.dev05.request(undefined, 'EXTERNAL');
    await api.backup.generate(next);
    const exported = await exportCopy(next.backupId, 'settled.json');
    const onlyExported = await obligations(await exported.getFile());
    api.close();

    const reopened = await window.dev05.open();
    const query = (files: Parameters<typeof reopened.backup.obligations>[2]) =>
      dev.currentToken().then((token) => reopened.backup.obligations(ids.owner, token, files));
    const afterRestart = await query([]);
    await reopened.backup.verify(await window.dev05.request(next.backupId, 'EXTERNAL'), exported);
    const verified = await query([{ type: 'EXTERNAL', file: await exported.getFile() }]);
    const missing = await query([]);
    const image = await dev.image();
    reopened.close();
    return { deferred, pending, completed, onlyExported, afterRestart, verified, missing, image };
  });
  expect(result.deferred).toEqual([]);
  expect(result.completed.length).toBeGreaterThanOrEqual(2);
  expect(result.pending.pendingSettlementIds).toHaveLength(1);
  expect(result.onlyExported.pendingSettlementIds).toEqual(result.pending.pendingSettlementIds);
  expect(result.afterRestart.pendingSettlementIds).toEqual(result.pending.pendingSettlementIds);
  expect(result.verified).toEqual({ pendingSettlementIds: [], missingCurrent: ['LOCAL'] });
  expect(result.missing.pendingSettlementIds).toEqual(result.pending.pendingSettlementIds);
});
