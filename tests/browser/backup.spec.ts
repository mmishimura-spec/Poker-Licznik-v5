import { expect, test } from '@playwright/test';
import type {} from './game-harness';

test.beforeEach(async ({ page }) => {
  await page.goto('/tests/browser/harness.html');
  await page.waitForFunction(() => Boolean(window.dev05));
});

test('DEV-05A saves and reopens a stable active game; EXPORTED has no readback proof', async ({ page }) => {
  const result = await page.evaluate(async () => {
    await window.dev04.setup();
    await window.dev04.start();
    const before = await window.dev04.image();
    const api = await window.dev05.open();
    const request = await window.dev05.request(undefined, 'EXTERNAL');
    const generated = await api.backup.generate(request);
    const dir = await navigator.storage.getDirectory();
    const external = await dir.getFileHandle('operator-copy.json', { create: true });
    const exportRequest = await window.dev05.request(request.backupId, 'EXTERNAL');
    const exported = await api.backup.export(exportRequest, external);
    const afterExport = await window.dev04.image();
    api.close();

    const reopened = await window.dev05.open();
    const retry = await reopened.backup.export(exportRequest, external);
    const verified = await reopened.backup.verify(await window.dev05.request(request.backupId, 'EXTERNAL'), external);
    const file = await external.getFile();
    const envelope = JSON.parse(await file.text());
    const snapshot = JSON.parse(envelope.payload);
    const after = await window.dev04.image();
    reopened.close();
    return { before, after, generated, exported, retry, verified, afterExport, envelope, snapshot, size: file.size };
  });
  const { createHash } = await import('node:crypto');
  expect(result.envelope).toMatchObject({ format: 'POKER_LICZNIK_HOME_BACKUP', backupVersion: 1, protection: 'NONE' });
  expect(result.envelope.checksum).toBe(createHash('sha256').update(result.envelope.payload, 'utf8').digest('hex'));
  expect(Object.keys(result.snapshot.data)).toHaveLength(18);
  expect(result.snapshot.data.metadata[0]).not.toHaveProperty('lease');
  expect(result.snapshot.data.metadata[0]).not.toHaveProperty('writerFencingToken');
  expect(result.snapshot.data.games[0].status).toBe('IN_PROGRESS');
  expect(result.snapshot.data.operationIntents.length).toBeGreaterThan(0);
  expect(result.snapshot.data.ledgerEntries).toEqual(result.before.ledgerEntries);
  expect(result.after.ledgerEntries).toEqual(result.before.ledgerEntries);
  expect(result.after.chipMovements).toEqual(result.before.chipMovements);
  expect(result.generated.status).toBe('COMMITTED');
  expect(result.exported.status).toBe('COMMITTED');
  expect(result.retry.status).toBe('ALREADY_COMMITTED');
  expect(result.afterExport.backupHistory).toEqual([expect.objectContaining({ status: 'EXPORTED', verifiedAt: null, fileSize: result.size })]);
  expect(result.verified.status).toBe('COMMITTED');
  expect(result.after.backupHistory).toEqual([expect.objectContaining({ status: 'VERIFIED', checksum: result.envelope.checksum })]);
  const events = result.after.auditEvents as { technicalRevision: number; payload: { action: string } }[];
  expect(events.filter((item) => item.payload.action.startsWith('BACKUP_')).sort((a, b) => a.technicalRevision - b.technicalRevision))
    .toMatchObject(['GENERATED', 'EXPORTED', 'VERIFIED'].map((action) => ({
      payload: { action: 'BACKUP_' + action }, receipt: { kind: 'STANDARD', phase: 'NON_PHYSICAL' },
    })));
});

test('DEV-05A rejects tampered readback, insufficient space, stale and unauthorized capture', async ({ page }) => {
  const result = await page.evaluate(async () => {
    await window.dev04.setup();
    const roster = await window.dev04.start();
    const api = await window.dev05.open();
    const toCode = async (call: () => Promise<unknown>) => {
      try { await call(); return 'accepted'; }
      catch (error) { return (error as { code?: string }).code ?? String(error); }
    };
    const request = await window.dev05.request(undefined, 'EXTERNAL');
    const estimate = navigator.storage.estimate;
    navigator.storage.estimate = async () => ({});
    let quota: string;
    try { quota = await toCode(() => api.backup.generate(request)); }
    finally { navigator.storage.estimate = estimate; }
    const current = await window.dev05.request(request.backupId, 'EXTERNAL');
    const unauthorized = await toCode(() => api.backup.generate({ ...current, expected: { ...current.expected, installationId: window.dev04.randomId() } }));
    const stale = await toCode(() => api.backup.generate(request));
    await api.backup.generate(current);
    const external = await (await navigator.storage.getDirectory()).getFileHandle('changed.json', { create: true });
    await api.backup.export(await window.dev05.request(request.backupId, 'EXTERNAL'), external);
    const file = await external.getFile();
    const envelope = JSON.parse(await file.text());
    envelope.payload += ' ';
    const stream = await external.createWritable();
    await stream.write(JSON.stringify(envelope));
    await stream.close();
    const before = await window.dev04.image();
    const verify = await window.dev05.request(request.backupId, 'EXTERNAL');
    const tampered = await toCode(() => api.backup.verify(verify, external));
    const after = await window.dev04.image();
    const { ids } = window.dev04;
    const allocation = await window.dev04.allocation('REBUY', ids.bob, 50, 50);
    await window.dev04.doCommand({ type: 'REBUY', sessionId: ids.session,
      participantId: roster.find((row) => row.playerId === ids.bob)!.id, requestedCents: 50, source: 'RESERVE', allocation });
    const unstableRequest = await window.dev05.request();
    const unstable = await toCode(() => api.backup.generate(unstableRequest));
    api.close();
    return { quota, unauthorized, stale, tampered, before, after, unstable };
  });
  expect(result).toMatchObject({
    quota: 'STORAGE_QUOTA_EXCEEDED', unauthorized: 'REVISION_CONFLICT', stale: 'REVISION_CONFLICT', tampered: 'BACKUP_CHECKSUM_MISMATCH',
    unstable: 'RECOVERY_REQUIRED',
  });
  expect(result.after.backupHistory).toMatchObject([{ status: 'FAILED', verifiedAt: null }]);
  expect(result.after.ledgerEntries).toEqual(result.before.ledgerEntries);
  expect(result.after.chipMovements).toEqual(result.before.chipMovements);
});

test('DEV-05A keeps the frozen file after an aborted A2 and verifies on restart without changing B/R', async ({ page }) => {
  const request = await page.evaluate(async () => {
    await window.dev04.setup();
    const api = await window.dev05.open();
    const request = await window.dev05.request();
    const fail = () => { throw new DOMException('Injected A2 abort', 'AbortError'); };
    // Intercept the real IndexedDB audit write in the application's connection.
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, key) {
      if (this.name === 'auditEvents') fail();
      return add.call(this, value, key);
    };
    try {
      await api.backup.generate(request);
      throw new Error('Expected A2 to abort');
    } catch (error) {
      if ((error as { code?: string }).code !== 'TRANSACTION_ABORTED') throw error;
    } finally {
      IDBObjectStore.prototype.add = add;
      api.close();
    }
    const after = await window.dev04.image();
    if (after.backupHistory?.length) throw new Error('A2 metadata escaped transaction abort');
    return request;
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(window.dev05));
  const result = await page.evaluate(async (request) => {
    const api = await window.dev05.open();
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('poker-backups-TEST');
    const artifact = await dir.getFileHandle(request.backupId + '.json');
    const before = await (await artifact.getFile()).text();

    const newer = await window.dev05.request();
    await api.backup.generate(newer);
    let stale;
    try { await api.backup.generate(request); }
    catch (error) { stale = (error as { code?: string }).code; }
    const commit = await api.backup.generate({ ...request, expected: await window.dev04.currentToken() });
    const sealed = await (await artifact.getFile()).text();
    const verify = await api.backup.verify(await window.dev05.request(request.backupId));
    let wrongEnvironment;
    try { await window.dev05.readBackup(await artifact.getFile(), 'PROD', 'LOCAL'); }
    catch (error) { wrongEnvironment = (error as { code?: string }).code; }
    api.close();
    return { before, sealed, commit, verify, wrongEnvironment, stale, after: await window.dev04.image() };
  }, request);
  expect(result.before).toBe(result.sealed);
  expect(result.stale).toBe('REVISION_CONFLICT');
  expect(result.commit).toMatchObject({ status: 'COMMITTED', revisions: { businessRevision: request.expected.businessRevision,
    recoveryRevision: request.expected.recoveryRevision } });
  expect(result.verify).toMatchObject({ status: 'COMMITTED' });
  expect(result.wrongEnvironment).toBe('VALIDATION_FAILED');
  expect(result.after.backupHistory).toEqual(expect.arrayContaining([expect.objectContaining({ id: request.backupId, status: 'VERIFIED', exportedAt: null })]));
});
