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
    const prior = await api.backup.flushAuto();
    await dev.doCommand({ type: 'CHIP_REDEMPTION', sessionId: ids.session, playerId: ids.alice, playerConsentConfirmed: true,
      returnMode: 'PARTIAL', returnedChips: [{ colorId: ids.red, quantity: 2 }] });
    const deferred = await api.backup.flushAuto();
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
    const name = [...jobs].sort((a, b) => b.source.technicalRevision - a.source.technicalRevision)[0]!.backupId + '.json';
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
        await api.backup.flushAuto();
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
  const completed = await page.evaluate(async () => {
    const dev = window.dev04;
    const api = await window.dev05.open(), rival = await window.dev05.open();
    const workers = await Promise.all([api.backup.flushAuto(), rival.backup.flushAuto()]);
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('poker-backups-TEST');
    const [backupId] = workers.flat();
    const file = await (await dir.getFileHandle(backupId + '.json')).getFile();
    const retry = await api.backup.flushAuto();
    api.close();
    rival.close();
    return { workers, retry, file: await file.text(), state: await dev.image() };
  });
  const newest = [...setup.jobs].sort((a, b) => b.source.technicalRevision - a.source.technicalRevision)[0]!;
  expect(completed.workers.flat()).toEqual([newest.backupId]);
  expect(completed.retry).toEqual([]);
  for (const table of ['ledgerEntries', 'ledgerTransactions', 'chipMovements', 'operationIntents']) {
    expect(setup.afterFailures[table]).toEqual(setup.before[table]);
    expect(completed.state[table]).toEqual(setup.before[table]);
  }
  const envelope = JSON.parse(completed.file);
  const snapshot = JSON.parse(envelope.payload);
  expect(envelope.checksum).toBe(createHash('sha256').update(envelope.payload, 'utf8').digest('hex'));
  expect(snapshot.backupId).toBe(newest.backupId);
  for (const job of setup.jobs) {
    expect(snapshot.data.auditEvents).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: job.source.auditEventId }),
      expect.objectContaining({ id: job.source.receiptEventId, receipt: expect.objectContaining({ kind: 'STANDARD' }) }),
    ]));
  }
  expect((completed.state.auditEvents as { payload: { action: string; backupId?: string } }[]).filter(({ payload }) =>
    payload.action === 'BACKUP_VERIFIED' && payload.backupId === newest.backupId)).toHaveLength(1);
});

test('B04 settlement backup waits for controls and keeps the external obligation until actual readback', async ({ page }) => {
  await page.goto('/tests/browser/harness.html');
  await page.waitForFunction(() => Boolean(window.dev05));
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    const api = await window.dev05.open();
    const obligations = async (external?: File) => api.backup.obligations(await dev.currentToken(),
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
    const deferred = await api.backup.flushAuto();
    const pending = await obligations(await oldFile.getFile());
    await dev.cashControl('AFTER_GAME', 2300, ids.session);
    const completed = await api.backup.flushAuto();
    const next = await window.dev05.request(undefined, 'EXTERNAL');
    await api.backup.generate(next);
    const exported = await exportCopy(next.backupId, 'settled.json');
    const onlyExported = await obligations(await exported.getFile());
    api.close();

    const reopened = await window.dev05.open();
    const query = (files: Parameters<typeof reopened.backup.obligations>[1]) =>
      dev.currentToken().then((token) => reopened.backup.obligations(token, files));
    const afterRestart = await query([]);
    await reopened.backup.verify(await window.dev05.request(next.backupId, 'EXTERNAL'), exported);
    const verified = await query([{ type: 'EXTERNAL', file: await exported.getFile() }]);
    const missing = await query([]);
    await reopened.backup.cleanupExternal(await dev.currentToken(), storage, ['older.json', 'settled.json']);
    const retainedExternal = await Promise.all(['older.json', 'settled.json'].map((name) =>
      storage.getFileHandle(name).then(() => name, () => null)));
    const image = await dev.image();
    reopened.close();
    return { deferred, pending, completed, onlyExported, afterRestart, verified, missing, retainedExternal, image };
  });
  expect(result.deferred).toEqual([]);
  expect(result.completed.length).toBeGreaterThanOrEqual(2);
  expect(result.pending.pendingSettlementIds).toHaveLength(1);
  expect(result.onlyExported.pendingSettlementIds).toEqual(result.pending.pendingSettlementIds);
  expect(result.afterRestart.pendingSettlementIds).toEqual(result.pending.pendingSettlementIds);
  expect(result.verified).toEqual({ pendingSettlementIds: [], missingCurrent: ['LOCAL'] });
  expect(result.retainedExternal).toEqual([null, 'settled.json']);
  expect(result.missing.pendingSettlementIds).toEqual(result.pending.pendingSettlementIds);
});

test('B05 retries real cleanup and preserves historical VERIFIED, the protected file and the two newest operating copies', async ({ page }) => {
  await page.goto('/tests/browser/harness.html');
  await page.waitForFunction(() => Boolean(window.dev05));
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    await dev.settled();
    await dev.cashControl('AFTER_GAME', 2300, ids.session);
    const api = await window.dev05.open();
    const initial = await api.backup.flushAuto();
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('poker-backups-TEST');
    const idsKept = [...initial];
    const orphan = await window.dev05.request();
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, key) {
      if (this.name === 'auditEvents' && value.payload?.action === 'BACKUP_GENERATED') throw new DOMException('A2 abort', 'AbortError');
      return add.call(this, value, key);
    };
    try {
      await api.backup.generate(orphan);
      throw new Error('Expected the history transaction to abort');
    } catch (error) {
      if ((error as { code?: string }).code !== 'TRANSACTION_ABORTED') throw error;
    } finally { IDBObjectStore.prototype.add = add; }
    idsKept.push(orphan.backupId);
    for (let i = 0; i < 2; i++) {
      const request = await window.dev05.request();
      await api.backup.generate(request);
      await api.backup.verify(await window.dev05.request(request.backupId));
      idsKept.push(request.backupId);
    }
    const before = await dev.image();
    const remove = FileSystemDirectoryHandle.prototype.removeEntry;
    let interrupted = false;
    FileSystemDirectoryHandle.prototype.removeEntry = async function () {
      throw new DOMException('Injected cleanup interruption', 'AbortError');
    };
    try { await api.backup.cleanup(await dev.currentToken()); }
    catch (error) { interrupted = error instanceof DOMException && error.name === 'AbortError'; }
    finally { FileSystemDirectoryHandle.prototype.removeEntry = remove; }
    const available = async () => Promise.all(idsKept.map((id) =>
      dir.getFileHandle(id + '.json').then(() => id, () => null)));
    const afterFailure = await available();
    api.close();
    const reopened = await window.dev05.open();
    const queued = await dev.prepare({ type: 'PLAYER_CREATE', playerId: dev.randomId(), displayName: 'Próba konfliktu cleanup' });
    queued.expected.technicalRevision--;
    let writer: ReturnType<typeof dev.execute> | undefined;
    let waited = false;
    FileSystemDirectoryHandle.prototype.removeEntry = async function (...args) {
      if (!writer) {
        writer = dev.execute(queued);
        for (let attempt = 0; attempt < 30; attempt++) {
          const locks = await navigator.locks.query();
          if (locks.pending?.some(lock => lock.name === 'poker-licznik-v5-test:writer')) { waited = true; break; }
          await new Promise(resolve => setTimeout(resolve, 10));
        }
      }
      return remove.apply(this, args);
    };
    let removed;
    try { removed = await reopened.backup.cleanup(await dev.currentToken()); }
    finally { FileSystemDirectoryHandle.prototype.removeEntry = remove; }
    const queuedResult = await writer;
    const replay = await reopened.backup.cleanup(await dev.currentToken());
    const after = await available();
    const state = await dev.image();
    const newSession = dev.randomId();
    await dev.settled(dev.randomId(), newSession, 2300);
    const deferred = await reopened.backup.flushAuto();
    const protectedBeforeReplacement = (await available())[1];
    const financial = await dev.image();
    const cashAccount = (financial.accounts as { id: string; type: string }[]).find(({ type }) => type === 'CASH')!;
    const cash = (financial.ledgerEntries as { accountId: string; signedAmountCents: number }[]).filter(({ accountId }) =>
      accountId === cashAccount.id).reduce((total, entry) => total + entry.signedAmountCents, 0);
    await dev.cashControl('AFTER_GAME', cash, newSession);
    const replacement = await reopened.backup.flushAuto();
    const protectedAfterReplacement = (await available())[1];
    reopened.close();
    return { waited, queuedResult, idsKept, before, interrupted, afterFailure, removed, replay, after, state, deferred,
      protectedBeforeReplacement, replacement, protectedAfterReplacement };
  });
  expect(result.waited).toBe(true);
  expect(result.queuedResult).toEqual({ error: 'REVISION_CONFLICT' });
  expect(result.idsKept).toHaveLength(5);
  expect(result.interrupted).toBe(true);
  expect(result.afterFailure).toEqual(result.idsKept);
  expect(result.removed.sort()).toEqual([result.idsKept[0], result.idsKept[2]].sort());
  expect(result.after).toEqual([null, result.idsKept[1], null, ...result.idsKept.slice(3)]);
  expect(result.replay).toEqual([]);
  expect(result.state).toEqual(result.before);
  expect(result.deferred).toEqual([]);
  expect(result.protectedBeforeReplacement).toBe(result.idsKept[1]);
  expect(result.replacement).toHaveLength(2);
  expect(result.protectedAfterReplacement).toBeNull();
});
