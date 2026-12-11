import { chartPresentation } from '../../app/analysis/chart-presentation';
import { exportReport, chartSeries } from '../../app/analysis/reports';
import { acceptSolver, SolverController } from '../../app/analysis/solver-client';
import { contractSchemas } from '../../app/contracts';
import { listAutoJobs } from '../../app/backup/automatic';
import { readBackup } from '../../app/backup/format';
import type { CommandEnvelope, Uuid } from '../../app/contracts';
import { allocationInput } from '../../app/game/allocation';
import { GameContext, hashDomain, tables } from '../../app/game/context';
import { gameDispatcher, openGame, RedemptionRequiresSettlement, signGameCommand } from '../../app/game';
import { openingBalance } from '../../app/game/bootstrap';
import { makePlayer } from '../../app/game/players';
import { replaceSetup } from '../../app/game/setup';
import { advance, rootToken } from '../../app/storage/internal/guards';
import { openStores, StorageError, tableNames } from '../../app/storage/internal/schema';
import type { Stores } from '../../app/storage/internal/schema';
import { readRoot } from '../../app/storage/internal/state';
import type { Intent } from '../../app/game/physical';

const id = (number: number) => contractSchemas.U.parse('00000000-0000-4000-8000-' + number.toString(16).padStart(12, '0'));
const ids = { alice: id(2), bob: id(3), red: id(4), blue: id(5), game: id(6), session: id(7), family: id(8), set: id(9), carol: id(12) };
const build = { buildId: '4'.repeat(64), version: '5.0.0', environment: 'TEST' as const, minSchemaVersion: 3, maxSchemaVersion: 3 };
let db: Stores | undefined;
async function opened() { return db ??= await openStores('TEST'); }
async function current() {
  const root = await readRoot(await opened());
  if (!root) throw new Error('Test requires initialized ROOT');
  return root;
}

// UI-02C: an 8-seat table — the same opening with more synthetic players (reserve each) and a larger colour stock.
const tableNames8 = ['Alicja', 'Robert', 'Celina', 'Dawid', 'Ewa', 'Filip', 'Gosia', 'Henryk'];
async function setup(threePlayers = false, table?: { players: number; reserveCents: number; stock: number }) {
  const api = await openGame('TEST');
  const stamp = new Date().toISOString();
  const reserve = await api.reserveInstallation(id(10));
  const color = (colorId: Uuid, denominationCents: number, displayName: string) => ({
    colorId, denominationCents, displayName, displayOrder: denominationCents, displayColor: '#112233',
    lowStockThreshold: { kind: 'COUNT', quantity: 0 }, status: 'ACTIVE', archivedAt: null, createdAt: stamp,
  });
  const command = await signGameCommand({ commandId: id(11), commandHash: '0'.repeat(64), contractVersion: 2,
    idempotencyKey: 'bootstrap', expectedLocalRevision: reserve.revision, issuedAt: stamp, authority: {
      installationId: reserve.context.installationId, authorityStatus: 'UNASSIGNED', authorityEpoch: 0,
      databaseId: null, dataGenerationId: null, environment: 'TEST',
    }, revisions: { expectedBusinessRevision: null, expectedDraftId: null, expectedDraftRevision: null, expectedIntentRevision: null },
    payload: { type: 'OPENING_BALANCE', cash: { kind: 'TOTAL', totalCents: table ? table.players * table.reserveCents : threePlayers ? 3100 : 2100 },
      players: table ? tableNames8.slice(0, table.players).map((displayName, i) => ({ displayName, playerId: i === 0 ? ids.alice : i === 1 ? ids.bob : id(100 + i),
        reserveCents: table.reserveCents })) :
        [{ displayName: 'Alicja', playerId: ids.alice, reserveCents: 800 }, { displayName: 'Robert', playerId: ids.bob, reserveCents: 1300 },
        ...(threePlayers ? [{ displayName: 'Karolina', playerId: ids.carol, reserveCents: 1000 }] : [])],
      chipSet: { chipSetId: ids.family, versionId: ids.set, colors: [color(ids.red, 5, 'Czerwony'), color(ids.blue, 10, 'Niebieski')] },
      inventory: [ids.red, ids.blue].map((colorId) => ({ colorId, available: table?.stock ?? 300, inGame: 0, disabled: 0, missing: 0 })), historicalGame: null },
  });
  const stages = [];
  try {
    if (command.payload.type !== 'OPENING_BALANCE') throw new Error('Expected opening command');
    const { chipSet, players } = command.payload;
    await replaceSetup(await opened(), (await api.setup())!, {
      players: players.map((player) => makePlayer(player.playerId, player.displayName, stamp)),
      chipSet: { id: chipSet.versionId, chipSetId: chipSet.chipSetId, colors: chipSet.colors,
        configurationHash: await hashDomain('CHIP_SET', chipSet), version: 1, previousVersionId: null,
        createdAt: stamp, changeReason: 'INITIALIZATION' },
    });
    for (let i = 0; i < 5; i++) stages.push(await openingBalance(await opened(), command, build));

    return stages;
  } finally { api.close(); }
}

type Prepared = { expected: ReturnType<typeof rootToken>; command: CommandEnvelope };
async function prepare(payload: unknown, commandId = contractSchemas.U.parse(crypto.randomUUID()),
  authorityOverride?: { dataGenerationId: Uuid }, expectedIntentRevision?: number): Promise<Prepared> {
  const root = await current();
  const store = await opened();
  const draft = root.activeDraftId ? await store.main.getStore('gameDrafts').where('draftId').equals(root.activeDraftId).first() : undefined;
  const intent = root.activeOperationIntentId ? await store.main.getStore('operationIntents').get(root.activeOperationIntentId) : undefined;
  const expected = rootToken(root);
  const { installationId, databaseId, dataGenerationId, authorityEpoch, environment } = expected;
  return { expected, command: await signGameCommand({ commandId, commandHash: '0'.repeat(64), contractVersion: 2,
    idempotencyKey: commandId, issuedAt: new Date().toISOString(),
    authority: { installationId, databaseId, dataGenerationId, authorityEpoch, environment, ...authorityOverride },
    revisions: { expectedBusinessRevision: root.businessRevision, expectedDraftId: draft?.draftId ?? null,
      expectedDraftRevision: draft?.draftRevision ?? null, expectedIntentRevision: expectedIntentRevision ?? intent?.intentRevision ?? null }, payload }) };
}

async function execute(input: Prepared, fault?: 'abort' | 'quota' | 'unknown') {
  const store = await opened();
  const fail = () => { throw new DOMException('Injected at durable audit boundary', fault === 'quota' ? 'QuotaExceededError' : 'AbortError'); };
  const estimate = navigator.storage.estimate;
  if (fault === 'quota' || fault === 'abort') store.main.getStore('auditEvents').hook('creating').subscribe(fail);
  if (fault === 'unknown') navigator.storage.estimate = async () => ({});
  try { return await gameDispatcher(store)(input.command, input.expected); }
  catch (error) {
    return { error: error instanceof StorageError ? error.code : String(error),
      ...(error instanceof RedemptionRequiresSettlement && { nextCommands: error.nextCommands }) };
  }
  finally {
    if (fault === 'quota' || fault === 'abort') store.main.getStore('auditEvents').hook('creating').unsubscribe(fail);
    navigator.storage.estimate = estimate;
  }
}

async function doCommand(payload: unknown) {
  const input = await prepare(payload);
  const result = await execute(input);
  if ('error' in result && !('status' in result)) throw new Error(JSON.stringify({ payload, result }));
  return result;
}

async function image() {
  const store = await opened();
  return store.main.transaction('r', store.main.tables, async () =>
    Object.fromEntries(await Promise.all(tableNames.map(async (table) => [table, await store.main.getStore(table).toArray()]))));
}

async function cashControl(trigger: 'MANUAL' | 'BEFORE_GAME' | 'AFTER_GAME' | 'CORRECTION', amount: number, sessionId: Uuid | null = null) {
  const controlId = contractSchemas.U.parse(crypto.randomUUID());
  await doCommand({ type: 'CASH_CONTROL_START', controlId, sessionId, trigger });
  await doCommand({ type: 'CASH_COUNT_RECORD', controlId, observationId: crypto.randomUUID(), count: { kind: 'TOTAL', totalCents: amount }, reason: null });
  return controlId;
}
async function inventory(sessionId: Uuid, redIn: number, blueIn: number) {
  const inventoryId = contractSchemas.U.parse(crypto.randomUUID());
  await doCommand({ type: 'CHIP_CONTROL_START', inventoryId, sessionId, trigger: 'AFTER_GAME', versionId: ids.set });
  await doCommand({ type: 'CHIP_COUNT_RECORD', inventoryId, observationId: crypto.randomUUID(), reason: null,
    counts: [[ids.red, redIn], [ids.blue, blueIn]].map(([colorId, count]) => ({ colorId, available: 300 - Number(count),
      inGame: count, disabled: 0, missing: 0 })) });
  return inventoryId;
}

async function allocation(mode: 'START' | 'REBUY', player: Uuid, target: number, awarded: number) {
  const store = await opened();
  const data = Object.fromEntries(await Promise.all(tables.map(async (table) => [table, await store.main.getStore(table).toArray()])));
  const context = new GameContext({ commandId: id(70) } as never, await current(), data as never, Date.now());
  const targets = mode === 'START' ? context.roster().filter(({ status }) => status === 'SELECTED').map(({ playerId }) => ({ playerId, targetCents: 1000 }))
    : [{ playerId: player, targetCents: target }];
  const input = await allocationInput(context, mode, targets, '5.0.0');
  const matrix = targets.map((row) => ({ playerId: row.playerId, allocatedCents: mode === 'START' ? row.targetCents : awarded,
    unallocatedCents: mode === 'START' ? 0 : target - awarded,
    chips: [{ colorId: ids.red, count: mode === 'START' ? 100 : awarded / 5 }, { colorId: ids.blue, count: mode === 'START' ? 50 : 0 }] }));
  return { source: 'MANUAL', solverStatus: null, solverVersion: null, allocationId: crypto.randomUUID(),
    inputHash: input.inputHash, planHash: await hashDomain('ALLOCATION_PLAN', { inputHash: input.inputHash, allocation: matrix }),
    allocation: matrix, partialAccepted: mode === 'REBUY' && target !== awarded,
    partialAcceptanceReason: mode === 'REBUY' && target !== awarded ? 'Wydanie częściowe' : null, acceptedAt: new Date().toISOString() };
}

async function preparation(gameId = ids.game, sessionId = ids.session, cash = 2100, threePlayers = false) {
  await cashControl('BEFORE_GAME', cash);
  await doCommand({ type: 'SESSION_CREATE', gameId, sessionId, gameDate: '2026-12-04' });
  for (const playerId of [ids.alice, ids.bob, ...(threePlayers ? [ids.carol] : [])]) await doCommand({ type: 'SESSION_PLAYER_ADD', playerId, sessionId });
  const draft = (await (await opened()).main.getStore('gameDrafts').get(gameId))!;
  await doCommand({ type: 'DRAFT_SAVE_PREPARATION', sessionId, draft: { ...draft.payload,
    fundingProposals: [{ playerId: ids.alice, proposedCashCents: 200, proposedTargetCents: 1000 },
      { playerId: ids.bob, proposedCashCents: 0, proposedTargetCents: 1000 },
      ...(threePlayers ? [{ playerId: ids.carol, proposedCashCents: 0, proposedTargetCents: 1000 }] : [])] } });
  return allocation('START', ids.alice, 1000, 1000);
}
async function active() {
  const root = await current();
  if (!root.activeOperationIntentId) throw new Error('No active intent');
  return (await (await opened()).main.getStore('operationIntents').get(root.activeOperationIntentId))!;
}
function observation(plan: Intent['plan'], effect: 'FULL' | 'PARTIAL' | 'NONE' | 'UNKNOWN' = 'FULL') {
  const actual = effect === 'FULL' || effect === 'PARTIAL';
  const cashMovements = actual ? plan.cashMovements.map((row) => ({ ...row, amountCents: effect === 'PARTIAL' ? Math.floor(row.amountCents / 2) : row.amountCents,
    kind: 'PLANNED', observationMovementId: crypto.randomUUID(), reason: null })) : [];
  const sum = (direction: 'CASH_IN' | 'CASH_OUT') => cashMovements.reduce((a, b) => a + (b.direction === direction ? b.amountCents : 0), 0);
  return { observationId: crypto.randomUUID(), observedAt: new Date().toISOString(), effect, confirmedByOperator: effect !== 'UNKNOWN',
    cashInCents: effect === 'UNKNOWN' ? null : sum('CASH_IN'), cashOutCents: effect === 'UNKNOWN' ? null : sum('CASH_OUT'),
    cashMovements: effect === 'UNKNOWN' ? null : cashMovements, chipMovements: effect === 'UNKNOWN' ? null : actual ?
      plan.chipMovements.map((row) => ({ ...row, kind: 'PLANNED', observationMovementId: crypto.randomUUID(), reason: null })) : [], reason: null };
}
function planConfirmation(planHash: string) {
  return { kind: 'PLAN_CONFIRMED', observationId: crypto.randomUUID(), planHash, confirmedByOperator: true };
}

async function commitFull() {
  const intent = await active();
  await doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation: planConfirmation(intent.planHash) });
  return doCommand({ type: 'INTENT_COMMIT', intentId: intent.id });
}
async function start(gameId = ids.game, sessionId = ids.session, cash = 2100, threePlayers = false, deal = false) {
  const matrix = await preparation(gameId, sessionId, cash, threePlayers);
  await doCommand({ type: 'ALLOCATION_ACCEPT', sessionId, allocation: matrix });
  const roster = await (await opened()).main.getStore('gameParticipants').where('gameId').equals(gameId).toArray();
  if (deal) {
    await doCommand({ type: 'START_DEAL', sessionId, allocation: matrix });
    await commitFull();
  } else for (const { id: participantId, playerId } of roster.sort((a, b) => a.position - b.position)) {
    await doCommand({ type: 'BUY_IN', participantId, sessionId, allocation: matrix,
      cashOfferedCents: playerId === ids.alice ? 200 : 0, targetCents: 1000 });
    await commitFull();
  }
  await doCommand({ type: 'SESSION_START', sessionId });
  return roster;
}
async function settled(gameId = ids.game, sessionId = ids.session, cash = 2100) {
  const roster = await start(gameId, sessionId, cash);
  await doCommand({ type: 'COUNTING_START', sessionId });
  await inventory(sessionId, 200, 100);
  await doCommand({ type: 'GAME_SETTLEMENT', sessionId,
    counts: roster.map(({ id: participantId }) => ({ participantId, counts: [{ colorId: ids.red, quantity: 100 }, { colorId: ids.blue, quantity: 50 }] })) });
  await commitFull();
}

async function executePublic(input: Prepared) {
  const api = await openGame('TEST');
  try { return await api.dispatch(input.command, input.expected); }
  finally { api.close(); }
}

async function pendingRedemptionBackups(expected?: ReturnType<typeof rootToken>) {
  const api = await openGame('TEST');
  try { return await api.pendingRedemptionBackups(expected ?? rootToken(await current())); }
  finally { api.close(); }
}

// Synthetic acknowledgement records exercise discovery only. No file or readback is simulated.
async function seedBackupOutcome(backupId: Uuid, mode: 'abort' | 'stale' | 'verified') {
  const { main } = await opened();
  const root = await current();
  const stamp = new Date().toISOString();
  const technicalRevision = root.technicalRevision - (mode === 'stale' ? 1 : 0);
  const bytes = 1024;
  const checksum = 'a'.repeat(64);
  try {
    await main.transaction('rw', [main.getStore('metadata'), main.getStore('backupHistory'), main.getStore('auditEvents')], async () => {
      await main.getStore('backupHistory').put({
        id: backupId, backupType: 'LOCAL', status: 'VERIFIED', verifiedAt: stamp, checksum,
        fileSize: bytes, fileName: 'synthetic.json', protection: 'NONE', formatVersion: 1,
        createdAt: stamp, exportedAt: null, errorCode: null, databaseId: root.databaseId,
        sourceInstallationId: root.installationId, dataGenerationId: root.dataGenerationId,
        businessRevision: root.businessRevision, recoveryRevision: root.recoveryRevision,
        technicalRevision, schemaVersion: root.schemaVersion, environment: root.environment,
      });
      if (mode === 'abort') throw new DOMException('Injected interruption before acknowledgement', 'AbortError');
      const markerId = randomId(), next = advance(root, 'T', Date.parse(stamp));
      await main.getStore('auditEvents').add(contractSchemas.AuditEventV1.parse({
        id: markerId, eventKey: markerId, eventSchemaVersion: 1, eventType: 'BACKUP_STATUS_CHANGED',
        databaseId: root.databaseId, installationId: root.installationId, dataGenerationId: root.dataGenerationId,
        authorityEpoch: root.authorityEpoch, businessRevision: next.businessRevision,
        technicalRevision: next.technicalRevision, sequenceInCommit: 0, correlationId: markerId,
        occurredAt: stamp, sessionId: null, playerId: null, operationIntentId: null, receipt: null,
        payload: { action: 'BACKUP_VERIFIED', backupId, checksum },
      }));
      await main.getStore('metadata').put(next);
    });
  } catch (error) {
    if (mode !== 'abort' || !(error instanceof Error) || error.name !== 'AbortError') throw error;
    return 'aborted';
  }
  return 'seeded';
}

function currentToken() {
  return current().then(rootToken);
}

// Test-only seed of a known recording error, preserving the original operator observation.
async function misbookWithdrawal(intentId: Uuid, incorrectCents: number) {
  const store = await opened();
  const intent = await store.main.getStore('operationIntents').get(intentId);
  if (!intent || intent.committedTransactionIds.length !== 1) throw new Error('Expected one recorded withdrawal');
  const ledger = store.main.getStore('ledgerEntries');
  await store.main.transaction('rw', ledger, async () => {
    const rows = await ledger.where('transactionId').equals(intent.committedTransactionIds[0]!).toArray();
    await ledger.bulkPut(rows.map((row) => ({ ...row, signedAmountCents: Math.sign(row.signedAmountCents) * incorrectCents })));
  });
}

declare global {
  interface Window { dev04: typeof api }
}
async function autoActions() {
  const store = await opened();
  const jobs = await listAutoJobs(store, await currentToken());
  const events = await store.main.getStore('auditEvents').bulkGet(jobs.map((job) => job.auditEventId));
  return events.map((row) => row?.payload.action);
}
const randomId = () => contractSchemas.U.parse(crypto.randomUUID());
const api = { ids, randomId, setup, prepare, execute, doCommand, image, current, cashControl, inventory, allocation, active, preparation,
  observation, planConfirmation, commitFull, start, settled, misbookWithdrawal, executePublic, pendingRedemptionBackups, seedBackupOutcome, currentToken, autoActions };
window.dev04 = api;

export function backupTestApi() {
  return {
    open: () => openGame('TEST'),
    async reports() {
      const api = await openGame('TEST');
      try {
        const read = await api.statistics();
        const kinds = ['REP-01', 'REP-02', 'REP-03', 'REP-04', 'REP-05', 'REP-06', 'REP-07', 'REP-08', 'REP-09', 'REP-10'] as const;
        const full = await Promise.all(kinds.map(kind => exportReport(read, kind, 'JSON', 'FULL', true)));
        const csv = await exportReport(read, 'REP-04', 'CSV', 'PSEUDONYMIZED', true);
        const print = await exportReport(read, 'REP-04', 'PRINT', 'PSEUDONYMIZED', true);
        const ids = read.projection.players.map(row => row.playerId);
        const visuals = Array.from({ length: 12 }, (_, chart) => chartPresentation(read, chart, ids, 'quarter'));
        return { full, csv, print, charts: chartSeries(read), visuals };
      } finally { api.close(); }
    },
    async solveStart() {
      const api = await openGame('TEST');
      const controller = new SolverController();
      try {
        const requestId = randomId();
        const current = () => api.allocationInput(requestId, { mode: 'START' });
        const input = await current();
        const pending = controller.solve(input);
        controller.cancel();
        const cancelled = await pending.then(() => null, (error: unknown) => error instanceof Error ? error.name : null);
        const result = await controller.solve(input);
        return { result, cancelled, accepted: await acceptSolver(input, result, null, current) };
      } finally { controller.close(); api.close(); }
    },
    readBackup,
    sign: signGameCommand,
    async request(backupId = randomId(), type: 'LOCAL' | 'EXTERNAL' = 'LOCAL') {
      return { backupId, commandId: randomId(), type, expected: await currentToken() };
    },
  };
}

declare global {
  interface Window { dev05: ReturnType<typeof backupTestApi> }
}
window.dev05 = backupTestApi();
