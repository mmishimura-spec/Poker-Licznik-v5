import { expect, test } from '@playwright/test';
import type {} from './game-harness';

test('B06/B07 STANDARD replaces the image atomically, resumes and keeps financial authority closed', async ({ page }) => {
  await page.goto('/tests/browser/harness.html');
  await page.waitForFunction(() => Boolean(window.dev05));
  const committed = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup(true);
    await dev.start(dev.ids.game, dev.ids.session, 3100, true);
    const redemption = { type: 'CHIP_REDEMPTION', sessionId: dev.ids.session, playerConsentConfirmed: true };
    await dev.doCommand({ ...redemption, playerId: dev.ids.alice, returnMode: 'PARTIAL',
      returnedChips: [{ colorId: dev.ids.red, quantity: 2 }] });
    await dev.commitFull();
    await dev.doCommand({ ...redemption, playerId: dev.ids.carol, returnMode: 'EXIT_WITHOUT_CHIPS', zeroChipsConfirmed: true });
    const api = await window.dev05.open();
    const freeze = await window.dev05.request();
    await api.backup.generate(freeze);
    await api.backup.verify(await window.dev05.request(freeze.backupId));
    const directory = await (await navigator.storage.getDirectory()).getDirectoryHandle('poker-backups-TEST');
    const handle = await directory.getFileHandle(freeze.backupId + '.json');
    const file = await handle.getFile();
    const { checksum } = await window.dev05.readBackup(file, 'TEST', 'LOCAL');
    const before = await dev.image();
    const { command } = await dev.prepare({ type: 'RESTORE', mode: 'STANDARD', backupId: freeze.backupId, checksum, reason: 'Próba restore' });
    const steps = [];
    async function run(source: File) {
      const current = await api.inspect();
      return api.importBackup(command, { file: source, type: 'LOCAL', owner: dev.ids.owner, expected: await dev.currentToken(),
        localRevision: current.local!.revision, protection: handle }, current.root!.activeBuild);
    }
    let rejected;
    try { await run(new File(['{}'], 'corrupt.json')); } catch (error) { rejected = (error as { code?: string }).code; }
    const outer = JSON.parse(await file.text());
    const changed = JSON.parse(outer.payload);
    changed.data.gameParticipants.find((row: { status: string }) => row.status === 'EXITED').exitEvidence.auditEventId = dev.randomId();
    outer.payload = JSON.stringify(changed);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(outer.payload)));
    outer.checksum = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
    const forged = new File([JSON.stringify(outer)], 'forged.json');
    let semanticDenial;
    try { await window.dev05.readBackup(forged, 'TEST', 'LOCAL'); }
    catch (error) { semanticDenial = (error as { code?: string }).code; }
    const rejectedImage = await dev.image();
    let interrupted;
    let beforeAbort, afterAbort;
    for (let i = 0; i < 3; i++) {
      if (i === 2) {
        beforeAbort = await dev.image();
        const add = IDBObjectStore.prototype.add;
        IDBObjectStore.prototype.add = function (value, key) {
          if (this.name === 'auditEvents' && value.payload?.action === 'RESTORE_COMPLETED') throw new DOMException('MAIN abort', 'AbortError');
          return add.call(this, value, key);
        };
        try { await run(file); }
        catch (error) { interrupted = (error as { code?: string }).code; }
        finally { IDBObjectStore.prototype.add = add; }
        afterAbort = await dev.image();
      }
      steps.push(await run(file));
    }
    api.close();
    return { before, rejected, semanticDenial, rejectedImage, steps, beforeAbort, afterAbort, interrupted,
      command, backupId: freeze.backupId };
  });

  // Exercise recovery with a new JS context and no retained File or OPFS handle.
  await page.reload();
  await page.waitForFunction(() => Boolean(window.dev05));
  const resumed = await page.evaluate(async ({ command, backupId }) => {
    const dev = window.dev04;
    const api = await window.dev05.open();
    const steps = [];
    for (let i = 0; i < 3; i++) {
      const current = await api.inspect();
      steps.push(await api.importBackup(command, { type: 'LOCAL', owner: dev.ids.owner, expected: await dev.currentToken(),
        localRevision: current.local!.revision }, current.root!.activeBuild));
    }
    const after = await dev.image();
    let block;
    try { await dev.executePublic(await dev.prepare({ type: 'PLAYER_CREATE', playerId: dev.randomId(), displayName: 'Nowy gracz' })); }
    catch (error) { block = (error as { code?: string }).code; }
    await api.lease(dev.ids.owner, 300_000);
    const send = async (payload: unknown) => {
      const prepared = await dev.prepare(payload);
      return api.recoveryControl(prepared.command, dev.ids.owner, prepared.expected);
    };
    const cashReconciliationId = dev.randomId(), chipInventoryId = dev.randomId();
    const activation = { type: 'TRANSFER_ACTIVATE', mode: 'STANDARD', restoreId: command.commandId,
      backupId, cashReconciliationId, chipInventoryId, confirmed: true };
    const early = await dev.prepare(activation);
    let premature;
    try { await api.activateImport(early.command, { owner: dev.ids.owner, expected: early.expected,
      localRevision: (await api.inspect()).local!.revision }); }
    catch (error) { premature = (error as { code?: string }).code; }
    await send({ type: 'CASH_CONTROL_START', controlId: cashReconciliationId, sessionId: null, trigger: 'RESTORE' });
    await send({ type: 'CASH_COUNT_RECORD', controlId: cashReconciliationId, count: { kind: 'TOTAL', totalCents: 3300 },
      observationId: dev.randomId(), reason: null });
    await send({ type: 'CHIP_CONTROL_START', inventoryId: chipInventoryId, sessionId: null, trigger: 'RESTORE', versionId: dev.ids.set });
    await send({ type: 'CHIP_COUNT_RECORD', inventoryId: chipInventoryId, observationId: dev.randomId(), reason: null,
      counts: [[dev.ids.red, 298], [dev.ids.blue, 150]].map(([colorId, inGame]) =>
        ({ colorId, available: 300 - Number(inGame), inGame, disabled: 0, missing: 0 })) });
    const finalCommand = await dev.prepare(activation);
    const activationStages = [];
    for (let i = 0; i < 6; i++) activationStages.push(await api.activateImport(finalCommand.command, {
      owner: dev.ids.owner, expected: await dev.currentToken(), localRevision: (await api.inspect()).local!.revision,
    }));
    const final = await dev.image();
    api.close();
    return { steps, after, block, premature, activationStages, final };
  }, { command: committed.command, backupId: committed.backupId });
  const result = { ...committed, ...resumed, steps: [...committed.steps, ...resumed.steps] };
  expect(result.rejected).toBe('VALIDATION_FAILED');
  expect(result.semanticDenial).toBe('DATA_INVALID');
  expect(result.rejectedImage).toEqual(result.before);
  expect(result.interrupted).toBe('TRANSACTION_ABORTED');
  expect(result.afterAbort).toEqual(result.beforeAbort);
  expect(result.steps).toEqual(['ROOT_PREPARED', 'LOCAL_PREPARED', 'MAIN_COMMITTED', 'LOCAL_COMMITTED', 'FINAL', 'FINAL']);
  for (const table of ['ledgerEntries', 'ledgerTransactions', 'operationIntents', 'chipMovements', 'gameParticipants']) {
    expect(result.after[table]).toEqual(result.before[table]);
  }
  expect(result.after.metadata).toMatchObject([{ authorityStatus: 'RECOVERY_PENDING', safetyGates: {
    cashCheckRequired: true, chipInventoryRequired: true,
  } }]);
  expect(result.after.metadata).not.toEqual(result.before.metadata);
  expect(result.block).toBe('AUTHORITY_DENIED');
  expect(result.premature).toBe('AUTHORITY_DENIED');
  expect(result.activationStages).toEqual(result.steps);
  expect(result.final.metadata).toMatchObject([{ authorityStatus: 'ACTIVE', recoveryAuthorityBinding: null }]);
});

test('B08/B09 TRANSFER proves retirement before release; EMERGENCY installs with activation blocked', async ({ browser, page }) => {
  const route = 'http://localhost:5173/tests/browser/harness.html';
  await page.goto(route);
  await page.waitForFunction(() => Boolean(window.dev05));
  const source = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup();
    const api = await window.dev05.open();
    const send = async (payload: unknown) => {
      const prepared = await dev.prepare(payload);
      return api.transferControl(prepared.command, dev.ids.owner, prepared.expected);
    };
    const cashId = dev.randomId(), inventoryId = dev.randomId();
    await send({ type: 'CASH_CONTROL_START', controlId: cashId, sessionId: null, trigger: 'TRANSFER' });
    await send({ type: 'CASH_COUNT_RECORD', controlId: cashId, count: { kind: 'TOTAL', totalCents: 2100 },
      observationId: dev.randomId(), reason: null });
    await send({ type: 'CHIP_CONTROL_START', inventoryId, sessionId: null, trigger: 'TRANSFER', versionId: dev.ids.set });
    await send({ type: 'CHIP_COUNT_RECORD', inventoryId, observationId: dev.randomId(), reason: null,
      counts: [dev.ids.red, dev.ids.blue].map((colorId) => ({ colorId, available: 300, inGame: 0, disabled: 0, missing: 0 })) });
    const [localCopy, externalCopy] = [await window.dev05.request(), await window.dev05.request(undefined, 'EXTERNAL')];
    const storage = await navigator.storage.getDirectory();
    await api.backup.generate(localCopy);
    await api.backup.verify(await window.dev05.request(localCopy.backupId));
    await api.backup.generate({ ...externalCopy, expected: await dev.currentToken() });
    const external = await storage.getFileHandle('external.json', { create: true });
    await api.backup.export(await window.dev05.request(externalCopy.backupId, 'EXTERNAL'), external);
    await api.backup.verify(await window.dev05.request(externalCopy.backupId, 'EXTERNAL'), external);
    const localDir = await storage.getDirectoryHandle('poker-backups-TEST');
    const local = await localDir.getFileHandle(localCopy.backupId + '.json');
    const transferId = dev.randomId();
    const output = await storage.getFileHandle('transfer.json', { create: true });
    const stages = async (payload: unknown) => {
      const { command } = await dev.prepare(payload);
      const results = [];
      for (let i = 0; i < 6; i++) results.push(await api.transferSource(command, { owner: dev.ids.owner,
        expected: await dev.currentToken(), localRevision: (await api.inspect()).local!.revision },
      { local, external, cashId, inventoryId }));
      return results;
    };
    const begin = await stages({ type: 'TRANSFER_BEGIN', transferId });
    let preRetire;
    try { await api.exportRetired(transferId, output); } catch (error) { preRetire = (error as { code?: string }).code; }
    const before = (await output.getFile()).size;
    const retire = await stages({ type: 'TRANSFER_RETIRE', transferId });
    const proof = await api.exportRetired(transferId, output);
    const fixed = await (await output.getFile()).text();
    const retry = await api.exportRetired(transferId, output);
    const again = await (await output.getFile()).text();
    const externalText = await (await external.getFile()).text();
    const retired = (await api.inspect()).root!.authorityStatus;
    const sourceDenied = await dev.execute(await dev.prepare({ type: 'PLAYER_CREATE', playerId: dev.randomId(), displayName: 'Odmowa' }));
    api.close();
    return { begin, retire, preRetire, before, proof, retry, fixed, again, retired, sourceDenied, externalText, transferId, ledger: (await dev.image()).ledgerEntries };
  });
  const sequence = ['ROOT_PREPARED', 'LOCAL_PREPARED', 'MAIN_COMMITTED', 'LOCAL_COMMITTED', 'FINAL', 'FINAL'];
  expect(source.begin).toEqual(sequence);
  expect(source.retire).toEqual(sequence);
  expect(source.preRetire).toBe('AUTHORITY_DENIED');
  expect(source.before).toBe(0);
  expect(source.retired).toBe('RETIRED');
  expect(source.sourceDenied).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(source.retry).toEqual(source.proof);
  expect(source.fixed).toBe(source.again);

  for (const mode of ['TRANSFER', 'EMERGENCY'] as const) {
    const context = await browser.newContext();
    try {
      const target = await context.newPage();
      await target.goto(route);
      await target.waitForFunction(() => Boolean(window.dev05));
      const result = await target.evaluate(async ({ mode, source }) => {
        const dev = window.dev04;
        const api = await window.dev05.open();
        const installationId = dev.randomId();
        await api.reserveInstallation(installationId);
        const file = new File([mode === 'TRANSFER' ? source.fixed : source.externalText], 'input.json');
        const type = mode === 'TRANSFER' ? 'TRANSFER' : 'EXTERNAL';
        const copy = await window.dev05.readBackup(file, 'TEST', type);
        const payload = { backupId: copy.snapshot.backupId, checksum: copy.checksum, reason: 'Próba rzeczywista',
          ...(mode === 'TRANSFER' ? { type: 'RESTORE', mode, transferId: source.transferId, sourceRetiredConfirmed: true } :
            { type: 'EMERGENCY_TAKEOVER', sourceUnavailableConfirmed: true, noOtherActiveTargetConfirmed: true }) };
        const command = await window.dev05.sign({ commandId: dev.randomId(), commandHash: '0'.repeat(64), contractVersion: 1,
          idempotencyKey: dev.randomId(), expectedLocalRevision: 1, issuedAt: new Date().toISOString(),
          authority: { installationId, authorityStatus: 'UNASSIGNED', authorityEpoch: 0, databaseId: null, dataGenerationId: null,
            environment: 'TEST', transferId: null },
          revisions: { expectedBusinessRevision: null, expectedIntentRevision: null, expectedDraftId: null, expectedDraftRevision: null }, payload });
        const stages = [];
        for (let i = 0; i < 5; i++) {
          const state = await api.inspect();
          stages.push(await api.importBackup(command, { file, type, localRevision: state.local!.revision,
            expected: state.root ? await dev.currentToken() : null }, copy.snapshot.data.metadata[0]!.activeBuild));
        }
        const imported = await dev.image();
        await api.lease(dev.ids.owner, 300_000);
        const send = async (payload: unknown) => {
          const prepared = await dev.prepare(payload);
          return api.recoveryControl(prepared.command, dev.ids.owner, prepared.expected);
        };
        const cashReconciliationId = dev.randomId(), chipInventoryId = dev.randomId();
        await send({ type: 'CASH_CONTROL_START', controlId: cashReconciliationId, sessionId: null, trigger: 'TRANSFER' });
        await send({ type: 'CASH_COUNT_RECORD', controlId: cashReconciliationId, count: { kind: 'TOTAL', totalCents: 2100 },
          observationId: dev.randomId(), reason: null });
        await send({ type: 'CHIP_CONTROL_START', inventoryId: chipInventoryId, sessionId: null, trigger: 'TRANSFER', versionId: dev.ids.set });
        await send({ type: 'CHIP_COUNT_RECORD', inventoryId: chipInventoryId, observationId: dev.randomId(), reason: null,
          counts: [dev.ids.red, dev.ids.blue].map((colorId) => ({ colorId, available: 300, inGame: 0, disabled: 0, missing: 0 })) });
        const prepared = await dev.prepare({ type: 'TRANSFER_ACTIVATE', mode,
          transferId: mode === 'EMERGENCY' ? command.commandId : source.transferId,
          backupId: copy.snapshot.backupId, cashReconciliationId, chipInventoryId, confirmed: true,
          ...(mode === 'EMERGENCY' ? { sourceUnavailableConfirmed: true, noOtherActiveTargetConfirmed: true } :
            { sourceRetiredConfirmed: true }) });
        const beforeActivation = await dev.image();
        const activation = [];
        let deny;
        try {
          for (let i = 0; i < 6; i++) activation.push(await api.activateImport(prepared.command, { owner: dev.ids.owner,
            expected: await dev.currentToken(), localRevision: (await api.inspect()).local!.revision }));
        } catch (error) { deny = (error as { code?: string }).code; }
        const image = await dev.image();
        api.close();
        return { deny, image, stages, imported, activation, beforeActivation };
      }, { mode, source });
      expect(result.stages).toEqual(sequence.slice(1));
      expect(result.imported.metadata).toMatchObject([{ authorityStatus: 'RECOVERY_PENDING' }]);
      expect(result.image.metadata).toMatchObject([{ authorityStatus: mode === 'TRANSFER' ? 'ACTIVE' : 'RECOVERY_PENDING' }]);
      expect(result.image.ledgerEntries).toEqual(source.ledger);
      if (mode === 'EMERGENCY') {
        expect(result.deny).toBe('AUTHORITY_DENIED');
        expect(result.image).toEqual(result.beforeActivation);
      } else {
        expect(result.activation).toEqual(sequence);
        expect(result.image.deviceTransfers).toContainEqual(expect.objectContaining({ status: 'ACTIVATED', completedAt: expect.any(String) }));
      }
    } finally { await context.close(); }
  }
});

test('B07 older STANDARD keeps the newer protected branch and blocks unmatched obligations', async ({ page }) => {
  await page.goto('/tests/browser/harness.html');
  await page.waitForFunction(() => Boolean(window.dev05));
  const result = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup();
    const api = await window.dev05.open();
    const freeze = async () => {
      const job = await window.dev05.request();
      await api.backup.generate(job);
      await api.backup.verify(await window.dev05.request(job.backupId));
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('poker-backups-TEST');
      return dir.getFileHandle(job.backupId + '.json');
    };
    const source = await freeze();
    await dev.cashControl('MANUAL', 2100);
    await dev.doCommand({ type: 'CASH_WITHDRAWAL', playerId: dev.ids.alice, requestedCents: 50 });
    await dev.commitFull();
    const protection = await freeze();
    const preserved = await (await protection.getFile()).text();
    const input = await source.getFile();
    const { checksum, snapshot } = await window.dev05.readBackup(input, 'TEST', 'LOCAL');
    const { command } = await dev.prepare({ type: 'RESTORE', mode: 'STANDARD', backupId: snapshot.backupId, checksum, reason: 'Starsza kopia' });
    for (let i = 0; i < 5; i++) {
      const state = await api.inspect();
      await api.importBackup(command, { file: input, type: 'LOCAL', owner: dev.ids.owner, expected: await dev.currentToken(),
        protection, localRevision: state.local!.revision }, state.root!.activeBuild);
    }
    const restored = await dev.image();
    const protectedBytes = await (await protection.getFile()).text();
    api.close();
    return { restored, preserved, protectedBytes };
  });
  expect(result.preserved).toBe(result.protectedBytes);
  expect(result.restored.metadata).toMatchObject([{ authorityStatus: 'RECOVERY_PENDING',
    safetyGates: { locks: [{ lock: 'RECOVERY_REQUIRED' }] } }]);
});
