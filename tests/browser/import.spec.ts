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
      return api.importBackup(command, { file: source, type: 'LOCAL', expected: await dev.currentToken(),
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

  // The actual application completes LOCAL and FINAL from durable receipts without the old envelope.
  await page.goto('/');
  await page.getByRole('button', { name: 'Dokończ zatwierdzone przejście' }).click();
  await expect(page.getByRole('heading', { name: 'Aktywacja odtworzonej bazy' })).toBeVisible();
  await page.goto('/tests/browser/harness.html');
  await page.waitForFunction(() => Boolean(window.dev05));
  const resumed = await page.evaluate(async ({ command, backupId }) => {
    const dev = window.dev04;
    const api = await window.dev05.open();
    const current = await api.inspect();
    const replay = await api.importBackup(command, { type: 'LOCAL', expected: await dev.currentToken(),
      localRevision: current.local!.revision }, current.root!.activeBuild);
    const steps = ['LOCAL_COMMITTED', current.stage, replay];
    const after = await dev.image();
    let block;
    try { await dev.executePublic(await dev.prepare({ type: 'PLAYER_CREATE', playerId: dev.randomId(), displayName: 'Nowy gracz' })); }
    catch (error) { block = (error as { code?: string }).code; }

    const send = async (payload: unknown) => {
      const prepared = await dev.prepare(payload);
      return api.recoveryControl(prepared.command, prepared.expected);
    };
    const cashReconciliationId = dev.randomId(), chipInventoryId = dev.randomId();
    const activation = { type: 'RESTORE_ACTIVATE', mode: 'STANDARD', restoreId: command.commandId,
      backupId, cashReconciliationId, chipInventoryId, confirmed: true };
    const early = await dev.prepare(activation);
    let premature;
    try { await api.activateImport(early.command, { expected: early.expected,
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
      expected: await dev.currentToken(), localRevision: (await api.inspect()).local!.revision,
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

test('New installations share STANDARD restore and preserve the EMERGENCY financial lock', async ({ browser, page }) => {
  const route = 'http://localhost:5173/tests/browser/harness.html';
  await page.goto(route);
  await page.waitForFunction(() => Boolean(window.dev05));
  const source = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup();
    const roster = await dev.start();
    await dev.doCommand({ type: 'COUNTING_START', sessionId: dev.ids.session });
    // AS07 T6: the source settles on the normal path, so the current backup carries SESSION_SETTLED.inventoryId=null.
    await dev.doCommand({ type: 'GAME_SETTLEMENT', sessionId: dev.ids.session, counts: roster.map(({ id, playerId }) =>
      ({ participantId: id, counts: [{ colorId: dev.ids.red, quantity: playerId === dev.ids.alice ? 150 : 50 },
        { colorId: dev.ids.blue, quantity: playerId === dev.ids.alice ? 75 : 25 }] })) });
    await dev.commitFull();
    await dev.cashControl('AFTER_GAME', 2300, dev.ids.session);
    const api = await window.dev05.open();
    const stats = (await api.statistics()).projection;
    const draft = await window.dev05.request(undefined, 'EXTERNAL');
    await api.backup.generate(draft);
    const folder = await navigator.storage.getDirectory();
    const target = await folder.getFileHandle('external.json', { create: true });
    await api.backup.export(await window.dev05.request(draft.backupId, 'EXTERNAL'), target);
    await api.backup.verify(await window.dev05.request(draft.backupId, 'EXTERNAL'), target);
    const exported = JSON.parse(await (await target.getFile()).text());
    const settledNull = JSON.parse(exported.payload).data.auditEvents
      .filter((row: { payload: { action: string } }) => row.payload.action === 'SESSION_SETTLED')
      .map((row: { payload: { inventoryId: unknown } }) => row.payload.inventoryId);
    // GAP-AS07-01 D: older schema copies (same bytes, correctly re-hashed) are refused, never migrated.
    const legacyTexts = await Promise.all([1, 2, 3].map(async version => {
      const legacy = JSON.parse(exported.payload);
      legacy.schemaVersion = version;
      legacy.data.metadata[0].schemaVersion = version;
      legacy.data.metadata[0].activeBuild.minSchemaVersion = version;
      legacy.data.metadata[0].activeBuild.maxSchemaVersion = version;
      const payload = JSON.stringify(legacy);
      return JSON.stringify({ ...exported, payload, checksum: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
        new TextEncoder().encode(payload))), byte => byte.toString(16).padStart(2, '0')).join('') });
    }));
    const externalText = JSON.stringify(exported);
    const sourceImage = await dev.image();
    api.close();
    return { externalText, legacyTexts, settledNull, sourceImage, stats };
  });
  const sequence = ['ROOT_PREPARED', 'LOCAL_PREPARED', 'MAIN_COMMITTED', 'LOCAL_COMMITTED', 'FINAL', 'FINAL'];
  for (const mode of ['STANDARD', 'EMERGENCY'] as const) {
    const context = await browser.newContext();
    try {
      const target = await context.newPage();
      await target.goto(route);
      await target.waitForFunction(() => Boolean(window.dev05));
      const result = await target.evaluate(async ({ mode, externalText, legacyTexts }) => {
        const dev = window.dev04;
        const api = await window.dev05.open();
        const refused = [];
        for (const text of legacyTexts) {
          refused.push(await window.dev05.readBackup(new File([text], 'old.json'), 'TEST', 'EXTERNAL')
            .then(() => 'READ', (error: { code?: string }) => error.code ?? 'ERROR'));
        }
        const untouched = await api.inspect();
        const installationId = dev.randomId();
        await api.reserveInstallation(installationId);
        const file = new File([externalText], 'input.json');
        const type = 'EXTERNAL';
        const copy = await window.dev05.readBackup(file, 'TEST', type);
        if (copy.snapshot.schemaVersion !== 4) throw new Error('Expected current snapshot schema 4');
        const build = { ...copy.snapshot.data.metadata[0]!.activeBuild, buildId: '5'.repeat(64),
          minSchemaVersion: 4, maxSchemaVersion: 4 };
        const payload = { backupId: copy.snapshot.backupId, checksum: copy.checksum, reason: 'Próba rzeczywista',
          ...(mode === 'STANDARD' ? { type: 'RESTORE', mode } :
            { type: 'EMERGENCY_TAKEOVER', sourceUnavailableConfirmed: true, noOtherActiveTargetConfirmed: true }) };
        const command = await window.dev05.sign({ commandId: dev.randomId(), commandHash: '0'.repeat(64), contractVersion: 2,
          idempotencyKey: dev.randomId(), expectedLocalRevision: 1, issuedAt: new Date().toISOString(),
          authority: { installationId, authorityStatus: 'UNASSIGNED', authorityEpoch: 0, databaseId: null, dataGenerationId: null,
            environment: 'TEST' },
          revisions: { expectedBusinessRevision: null, expectedIntentRevision: null, expectedDraftId: null, expectedDraftRevision: null }, payload });
        const stages = [];
        for (let i = 0; i < 5; i++) {
          const state = await api.inspect();
          stages.push(await api.importBackup(command, { file, type, localRevision: state.local!.revision,
            expected: state.root ? await dev.currentToken() : null }, build));
        }
        const imported = await dev.image();

        const send = async (payload: unknown) => {
          const prepared = await dev.prepare(payload);
          return api.recoveryControl(prepared.command, prepared.expected);
        };
        const cashReconciliationId = dev.randomId(), chipInventoryId = dev.randomId();
        await send({ type: 'CASH_CONTROL_START', controlId: cashReconciliationId, sessionId: null, trigger: 'RESTORE' });
        await send({ type: 'CASH_COUNT_RECORD', controlId: cashReconciliationId, count: { kind: 'TOTAL', totalCents: 2300 },
          observationId: dev.randomId(), reason: null });
        await send({ type: 'CHIP_CONTROL_START', inventoryId: chipInventoryId, sessionId: null, trigger: 'RESTORE', versionId: dev.ids.set });
        await send({ type: 'CHIP_COUNT_RECORD', inventoryId: chipInventoryId, observationId: dev.randomId(), reason: null,
          counts: [dev.ids.red, dev.ids.blue].map((colorId) => ({ colorId, available: 300, inGame: 0, disabled: 0, missing: 0 })) });
        const prepared = await dev.prepare({ type: 'RESTORE_ACTIVATE', mode: 'STANDARD',
          restoreId: command.commandId, backupId: copy.snapshot.backupId, cashReconciliationId, chipInventoryId, confirmed: true });
        const beforeActivation = await dev.image();
        const activation = [];
        let deny;
        try {
          for (let i = 0; i < 6; i++) activation.push(await api.activateImport(prepared.command, {
            expected: await dev.currentToken(), localRevision: (await api.inspect()).local!.revision }));
        } catch (error) { deny = (error as { code?: string }).code; }
        const image = await dev.image();
        const stats = (await api.statistics()).projection;
        const reports = await window.dev05.reports();
        api.close();
        return { deny, image, stages, imported, activation, beforeActivation, stats, reports, refused, untouched };
      }, { mode, externalText: source.externalText, legacyTexts: source.legacyTexts });
      expect(source.settledNull).toEqual([null]);
      expect(result.refused).toEqual(['UNKNOWN_CONTRACT_VERSION', 'UNKNOWN_CONTRACT_VERSION', 'UNKNOWN_CONTRACT_VERSION']);
      expect(result.untouched).toMatchObject({ root: undefined });
      expect(result.stages).toEqual(sequence.slice(1));
      expect(result.imported.metadata).toMatchObject([{ schemaVersion: 4, authorityStatus: 'RECOVERY_PENDING' }]);
      expect(result.image.metadata).toMatchObject([{ authorityStatus: mode === 'STANDARD' ? 'ACTIVE' : 'RECOVERY_PENDING' }]);
      expect(result.image.ledgerEntries).toEqual(source.sourceImage.ledgerEntries);
      expect(result.stats.dataGenerationId).not.toEqual(source.stats.dataGenerationId);
      expect(result.stats.players).toEqual(source.stats.players);
      expect(result.stats.ranking).toEqual(source.stats.ranking);
      expect(result.reports.full.map(text => JSON.parse(String(text)).reportType)).toEqual([
        'REP-01', 'REP-02', 'REP-03', 'REP-04', 'REP-05', 'REP-06', 'REP-07', 'REP-08', 'REP-09', 'REP-10',
      ]);
      expect(result.reports.csv).toContain('-5,00');
      expect(result.reports.csv).not.toContain('Alicja');
      expect(result.reports.csv).not.toContain(source.stats.players[0]!.playerId);
      expect(result.reports.print).toMatchObject({ rows: [expect.arrayContaining(['5,00']), expect.arrayContaining(['-5,00'])] });
      expect(result.reports.charts['CH-02']).toEqual([[500n], [-500n]]);
      expect(result.reports.visuals).toHaveLength(12);
      expect(result.reports.visuals[1]?.series.map(series => series.points[0]?.value)).toEqual([500n, -500n]);
      expect(result.reports.visuals[7]?.series[0]?.points[0]).toMatchObject({ value: 1000n, secondary: 0n, count: 1 });
      expect(result.reports.visuals[8]?.series[0]?.points[0]).toMatchObject({ value: 2000n, count: 1 });
      expect(result.reports.visuals[11]?.series.map(series => series.points[0]?.label)).toEqual(['2026 · kw. 4', '2026 · kw. 4']);
      expect(result.stats.rows.map(({ investment, final, profit }) => ({ investment, final, profit })))
        .toEqual([{ investment: 1000n, final: 1500n, profit: 500n }, { investment: 1000n, final: 500n, profit: -500n }]);
      if (mode === 'EMERGENCY') {
        expect(result.deny).toBe('AUTHORITY_DENIED');
        expect(result.image).toEqual(result.beforeActivation);
      } else {
        expect(result.activation).toEqual(sequence);
        expect(result.image.metadata).toMatchObject([{ authorityStatus: 'ACTIVE', recoveryAuthorityBinding: null }]);
      }
    } finally { await context.close(); }
  }
  expect(await page.evaluate(() => window.dev04.image())).toEqual(source.sourceImage);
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
      await api.importBackup(command, { file: input, type: 'LOCAL', expected: await dev.currentToken(),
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
