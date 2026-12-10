import { auditTypeByAction, commandSchemas, contractSchemas, recordSchemas } from '../contracts';
import type { AuditEvent, CommandEnvelope, TableName, TableRecord, Uuid } from '../contracts';
import { projectChips } from '../finance/chips';
import { exact, persisted, unique } from '../finance/exact';
import { opening, validateLedger } from '../finance/ledger';
import { revisions, rootToken } from '../storage/internal/guards';
import { baseline } from '../storage/internal/schema';
import type { Binding, Root, Stores } from '../storage/internal/schema';
import { scopeFor } from '../storage/internal/state';
import { advanceTransition, inspect } from '../storage/internal/transition';
import { readSetupRows } from '../storage/internal/setup';
import type { Setup } from '../storage/internal/setup';
import { same } from '../storage/internal/state';
import { checkSetupHash } from './setup';
import { commandHash } from '../storage/internal/writer';
import { hashDomain, nameKey, uuid, verify } from './context';
import { actualCash } from './controls';
import { makeAccount, makePlayer } from './players';
import { revisionRef } from './sessions';

type Build = Root['activeBuild'];
type OpeningRows = { table: Exclude<TableName, 'metadata'>; record: unknown }[];

export async function estimateSpace() {
  const quote = await navigator.storage?.estimate?.();
  const quota = quote?.quota, usage = quote?.usage;
  return Number.isSafeInteger(quota) && Number.isSafeInteger(usage) && quota! >= usage! && usage! >= 0 ? quota! - usage! : null;
}

export async function snapshotHash(snapshot: TableRecord<'gameRevisions'>['snapshot']) {
  return hashDomain('GAME_SNAPSHOT', { ...snapshot, ledgerTransactionIds: [...snapshot.ledgerTransactionIds].sort(),
    chipMovementIds: [...snapshot.chipMovementIds].sort() });
}

export async function openingBalance(db: Stores, input: unknown, build: Build) {
  const envelope = contractSchemas.CommandEnvelopeV2.parse(input);
  verify('expectedLocalRevision' in envelope && envelope.payload.type === 'OPENING_BALANCE',
    'Opening requires a bootstrap request');
  const command = commandSchemas.OPENING_BALANCE.parse(envelope.payload);
  const state = await inspect(db);
  const local = state.local;
  verify(local && (state.stage === 'UNASSIGNED' || state.binding?.kind === 'INITIALIZE' ||
    (state.stage === 'FINAL' && local.lastCompletedTransitionId)), 'Opening only on an empty installation or its exact continuation');
  verify(build.environment === db.environment && build.minSchemaVersion === baseline && build.maxSchemaVersion === baseline, 'Wrong build profile');
  const now = state.binding?.createdAt ?? new Date().toISOString();
  const to = { ...local.context, authorityStatus: 'ACTIVE' as const, authorityEpoch: 1, databaseId: uuid(), dataGenerationId: uuid(), recoveryAuthorityBinding: null };
  const binding: Binding = state.binding ?? {
    from: local.context, to, kind: 'INITIALIZE', transitionId: state.stage === 'FINAL' ? local.lastCompletedTransitionId! : uuid(),
    commandId: envelope.commandId, commandKey: envelope.idempotencyKey, commandHash: envelope.commandHash, createdAt: now,
    acceptedLocalRevision: envelope.expectedLocalRevision, protectedBranch: null, sourceBackupId: null, frozenChecksum: null,
  };
  if (state.stage === 'FINAL') {
    // FINAL cleared the pending binding. Recover the exact historic request before acknowledging it.
    const main = await db.main.getStore('auditEvents').where('[transitionIndexId+transitionIndexStage]')
      .equals([binding.transitionId, 'MAIN_COMMITTED']).first();
    verify(main?.receipt?.kind === 'TRANSITION' && main.payload.action === 'OPENING_BALANCE_COMMITTED' &&
      main.receipt.commandId === envelope.commandId && main.receipt.commandKey === envelope.idempotencyKey &&
      main.receipt.commandHash === envelope.commandHash && main.receipt.requestInstallationId === envelope.authority.installationId &&
      main.receipt.commandHash === await commandHash(envelope), 'Opening receipt belongs to a different request');
    return 'FINAL' as const;
  }
  verify(envelope.authority.installationId === binding.from.installationId && envelope.commandHash === await commandHash(envelope),
    'Incorrect opening authority or command hash');
  const setup = !state.root ? await db.main.transaction('r', db.main.tables, () => readSetupRows(db)) : null;
  if (setup) {
    verify(setup.chipSet || state.binding?.kind === 'INITIALIZE', 'Save the chip definitions before opening');
    await checkSetupHash(setup);
  }
  const projection = await prepareOpening(command, envelope, binding, build, now, setup);
  const stageEvent = (root: Root, final: boolean, mainId: Uuid | null) => {
    const id = uuid();
    const payload: AuditEvent['payload'] = final
      ? { action: 'DATABASE_INITIALIZED', transitionId: binding.transitionId, transitionStage: 'FINAL',
        cashReconciliationId: projection.cashId, chipInventoryId: projection.chipId, ledger: projection.ledger }
      : { action: 'OPENING_BALANCE_COMMITTED', transitionId: binding.transitionId, transitionStage: 'MAIN_COMMITTED',
        cashReconciliationId: projection.cashId, ledger: projection.ledger,
        ...(command.openingMode && { openingMode: command.openingMode }) };
    return recordSchemas.auditEvents.parse({ id, eventKey: id, eventSchemaVersion: 1, ...auditContext(root, envelope.commandId, now),
      payload, eventType: auditTypeByAction[payload.action], transitionIndexId: binding.transitionId, transitionIndexStage: payload.transitionStage,
      ...(!final && { requestScope: scopeFor(binding.from.installationId, null), requestKey: envelope.idempotencyKey }),
      receipt: { kind: 'TRANSITION', ...revisions(root), commandId: envelope.commandId, commandKey: envelope.idempotencyKey,
        commandHash: envelope.commandHash, transitionId: binding.transitionId, transitionStage: payload.transitionStage,
        requestInstallationId: binding.from.installationId, requestGenerationId: null, committedGenerationId: root.dataGenerationId,
        committedAt: now, mainEventId: mainId },
    });
  };
  const space = await estimateSpace();
  const bytes = new TextEncoder();
  const candidate = [projection.root, ...projection.rows, binding, stageEvent(projection.root, false, null),
    stageEvent(projection.root, true, envelope.commandId)];
  const sizes = candidate.map((row) => bytes.encode(JSON.stringify(row)).byteLength);
  const size = sizes.reduce((a, b) => a + b, 0);
  verify(space !== null && space >= size * 4 && size <= 256 * 1024 ** 2 && sizes.every((n) => n <= 2 * 1024 ** 2),
    'Cannot reserve storage for opening');
  return advanceTransition(db, binding, envelope, state.root ? rootToken(state.root) : null, local.revision, {
    preflight: async (current) => {
      if (!current.root) {
        const saved = await db.main.transaction('r', db.main.tables, () => readSetupRows(db));
        verify(same(saved, setup), 'Pre-opening configuration changed');
      }
    },
    main: () => ({ root: projection.root, event: stageEvent(projection.root, false, null), openingRows: projection.rows }),
    final: (root, main) => {
      verify(main.payload.action === 'OPENING_BALANCE_COMMITTED', 'Missing opening audit');
      const final = stageEvent(root, true, main.id);
      verify(final.payload.action === 'DATABASE_INITIALIZED' && main.payload.cashReconciliationId === projection.cashId,
        'Opening control identity changed');
      return { ...final, payload: { ...final.payload, ledger: main.payload.ledger } };
    },
  });
}

function auditContext(root: Root, correlationId: Uuid, now: string) {
  return { databaseId: root.databaseId, installationId: root.installationId, dataGenerationId: root.dataGenerationId,
    authorityEpoch: root.authorityEpoch, businessRevision: root.businessRevision, technicalRevision: root.technicalRevision,
    sequenceInCommit: 0, occurredAt: now, operationIntentId: null, playerId: null, sessionId: null, correlationId };
}

export function openingControlId(binding: Binding, suffix: '0' | '1') {
  const text = binding.transitionId;
  const last = Number.parseInt(text.at(-1)!, 16);
  // Deterministic control identifiers in their respective tables are tied to the durable transition.
  return contractSchemas.U.parse(text.slice(0, -1) + ((last + (suffix === '0' ? 1 : 2)) % 16).toString(16));
}

async function prepareOpening(command: ReturnType<typeof commandSchemas.OPENING_BALANCE.parse>,
  envelope: CommandEnvelope, binding: Binding, build: Build, now: string, setup: Setup | null) {
  const playerInput = unique(command.players, (row) => row.playerId);
  if (setup?.players.length || setup?.chipSet) {
    verify(setup.players.length === playerInput.size && setup.players.every((row) => playerInput.get(row.id)?.displayName === row.displayName),
      'Opening roster differs from saved players');
    const set = setup.chipSet;
    verify(set && same(command.chipSet, { chipSetId: set.chipSetId, versionId: set.id, colors: set.colors }),
      'Opening definitions differ from saved chip set');
  }
  const players = setup?.chipSet ? setup.players : [...playerInput.values()]
    .map(({ playerId, displayName }) => makePlayer(playerId, displayName, now));
  unique(players, (row) => row.normalizedName);
  const total = actualCash(command.cash);
  const monetary = command.openingMode !== undefined;
  const historical = command.historicalGame?.payload.snapshot;
  if (command.openingMode === 'ZERO') {
    verify(!historical && total === 0 && [...playerInput.values()].every(row => row.reserveCents === 0),
      'Zero opening requires empty cash and reserves');
  } else if (command.openingMode === 'HISTORICAL') {
    verify(historical?.origin === 'HISTORICAL', 'Historical opening requires one historical game');
    const balances = unique(historical.participants, row => row.playerId);
    verify([...balances.values()].every(row => playerInput.has(row.playerId) &&
      row.historicalBalances.openingBalanceCents >= 0 && row.historicalBalances.closingBalanceCents >= 0) &&
      [...playerInput.values()].every(row => row.reserveCents === (balances.get(row.playerId)?.historicalBalances.closingBalanceCents ?? 0)),
    'Opening reserves must match historical final balances');
  }
  verify(total <= 1000000000 && [...playerInput.values()].reduce((sum, row) => {
    verify(row.reserveCents <= 100000000, 'Opening reserve limit');
    return sum + exact(row.reserveCents);
  }, 0n) === exact(total), 'Opening reserves differ from counted cash');
  unique(command.chipSet.colors.filter((row) => row.status === 'ACTIVE'), ({ displayName }) => nameKey(displayName));
  const stock = unique(command.inventory, (row) => row.colorId);
  verify(stock.size === command.chipSet.colors.length && command.chipSet.colors.every((row) => stock.has(row.colorId)) &&
    command.inventory.every((row) => row.inGame === 0 && row.disabled === 0 && row.missing === 0),
  'Opening inventory needs all colors and no unsupported opening categories');
  verify(!monetary || command.inventory.every(row => row.available === 0), 'Monetary opening cannot change physical stock');
  const set: TableRecord<'chipSets'> = setup?.chipSet ?? { id: command.chipSet.versionId, chipSetId: command.chipSet.chipSetId,
    colors: command.chipSet.colors, configurationHash: await hashDomain('CHIP_SET', command.chipSet),
    version: 1, previousVersionId: null, createdAt: now, changeReason: 'INITIALIZATION' };
  const root = recordSchemas.metadata.parse({ ...binding.to, id: 'ROOT', schemaVersion: baseline, activeBuild: build, appVersion: build.version,
    createdAt: now, activatedAt: now, initializationMarker: 'INITIALIZED', businessRevision: 1, recoveryRevision: 1, technicalRevision: 1,
    lastBusinessCommitAt: now, lastTechnicalCommitAt: now, activeDraftId: null, activeGameId: null, activeOperationIntentId: null,
    safetyGates: { cashCheckRequired: false, chipInventoryRequired: false, locks: [] },
    nextGameNumber: command.historicalGame ? 2 : 1, transition: null, appProcess: null, pendingMigrationId: null,
    lastRestoreId: null, lastWrite: null });
  const cashId = openingControlId(binding, '0'), chipId = monetary ? null : openingControlId(binding, '1');
  const cashAccount = recordSchemas.accounts.parse(makeAccount(uuid(), 'CASH', null, now));
  const accounts = [cashAccount, ...players.map(({ id }) => recordSchemas.accounts.parse(makeAccount(uuid(), 'PLAYER_RESERVE', id, now)))];
  const transactions: TableRecord<'ledgerTransactions'>[] = [], entries: TableRecord<'ledgerEntries'>[] = [];
  for (const account of accounts) {
    if (account.type !== 'PLAYER_RESERVE') continue;
    const postings = opening(cashAccount.id, account.id, playerInput.get(account.ownerId)!.reserveCents);
    if (!postings.length) continue;
    const id = uuid();
    transactions.push({ id, type: 'OPENING_BALANCE', sessionId: null, playerId: account.ownerId, revisionId: null,
      operationIntentId: null, idempotencyKey: id, payloadHash: envelope.commandHash, businessRevision: 1, sequenceInCommit: transactions.length,
      createdAt: now, effectiveAt: now, reversalOf: null, correctionBatchId: null, reason: null, cashEffectType: 'NONE' });
    postings.forEach((posting, lineNumber) => entries.push({ ...posting, id: uuid(), transactionId: id, lineNumber }));
  }
  const moves: TableRecord<'chipMovements'>[] = set.colors.flatMap(({ colorId, denominationCents }, sequenceInCommit) => {
    const quantity = stock.get(colorId)!.available;
    const id = uuid();
    return quantity ? [{ id, operationId: binding.transitionId, movementKey: id, sessionId: null, playerId: null, transactionId: null,
      operationIntentId: null, type: 'INITIAL_STOCK', source: 'EXTERNAL', destination: 'AVAILABLE',
      chipColorId: colorId, chipSetVersionId: set.id, quantity, denominationCents, businessRevision: 1,
      sequenceInCommit, createdAt: now, reversalOf: null, reason: null }] : [];
  });
  const balances = validateLedger({ accounts, transactions, entries, playerIds: new Set(playerInput.keys()), liveSessions: new Set() });
  projectChips([set], moves);
  const ledger = { transactionIds: transactions.map(({ id }) => id), balanceChanges: [...balances.balances].flatMap(([accountId, afterCents]) =>
    afterCents ? [{ accountId, beforeCents: 0, afterCents }] : []) };
  const cash = { id: cashId, trigger: 'INITIALIZATION', sessionId: null, expectedCashCents: total, actualCashCents: total,
    differenceCents: 0, finalActualCashCents: total, finalExpectedCashCents: total, count: command.cash, causeCode: null,
    resolutionType: null, resolutionEvidence: [], resolutionTransactionIds: [], operationIntentIds: [], reason: null,
    status: 'MATCHED', businessRevision: 1, dataGenerationId: root.dataGenerationId, createdAt: now, resolvedAt: now,
    observations: [{ observationId: uuid(), expectedCashCents: total, count: command.cash, differenceCents: 0, countedAt: now,
      businessRevision: 1, technicalRevision: 1, dataGenerationId: root.dataGenerationId, reason: null }] };
  const inventory = { id: chipId, trigger: 'INITIALIZATION', sessionId: null, chipSetId: set.chipSetId, chipSetVersionId: set.id,
    expectedCounts: command.inventory, actualCounts: command.inventory, finalCounts: command.inventory,
    differences: command.inventory.map(({ colorId }) => ({ colorId, available: 0, inGame: 0, disabled: 0, missing: 0 })),
    observations: [{ observationId: uuid(), counts: command.inventory, expectedCounts: command.inventory, chipSetVersionId: set.id,
      businessRevision: 1, technicalRevision: 1, dataGenerationId: root.dataGenerationId, countedAt: now, reason: null }],
    movementIds: moves.map(({ id }) => id), operationIntentIds: [], causeCodes: [], reason: null,
    status: 'MATCHED', businessRevision: 1, dataGenerationId: root.dataGenerationId, createdAt: now, completedAt: now };
  const settings = { 'finance.startingLimitCents': 1000, 'finance.defaultBuyInCents': 1000, 'finance.quickRebuyAmounts': [500, 1000, 2000, 5000],
    'finance.businessTimeZone': 'Europe/Warsaw', 'chips.activeChipSetVersionId': set.id, 'chips.startProfile': { smallPercent: 20, mediumPercent: 50, largePercent: 30 },
    'chips.rebuyProfile': 'MIN_CHIP_COUNT', 'ui.theme': 'DARK', 'ui.language': 'pl-PL', 'statistics.rankingMetric': 'NET',
    'statistics.minimumEfficiencyGames': 5, 'statistics.movingAverageWindow': 5, 'statistics.includeArchivedPlayers': false,
    'statistics.timeZone': 'Europe/Warsaw' };
  const list = (table: OpeningRows[number]['table'], records: readonly unknown[]): OpeningRows => records.map((record) => ({ table, record }));
  const rows: OpeningRows = [...list('players', players), ...list('accounts', accounts), ...list('chipSets', [set]), ...list('chipMovements', moves),
    ...list('ledgerTransactions', transactions), ...list('ledgerEntries', entries), ...list('cashReconciliations', [cash]),
    ...list('chipInventories', chipId ? [inventory] : []), ...list('settings', Object.entries(settings).map(([key, value]) => ({
      key, value, valueSchemaVersion: 1, revision: 1, updatedAt: now, lastWrite: null })))];
  if (command.historicalGame) rows.push(...await historicalRows(command.historicalGame, envelope, root, players, now, monetary));
  return { root, rows, cashId, chipId, ledger };
}

async function historicalRows(history: NonNullable<ReturnType<typeof commandSchemas.OPENING_BALANCE.parse>['historicalGame']>,
  parent: CommandEnvelope, root: Root, players: TableRecord<'players'>[], now: string, monetary: boolean): Promise<OpeningRows> {
  const { payload } = history;
  const source = payload.snapshot;
  verify((monetary || root.environment === 'PROD') && source.origin === 'HISTORICAL' && source.gameId === payload.gameId &&
    source.sessionId === payload.sessionId && source.gameNumber === 1 && source.gameDate <= new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw', year: 'numeric',
      month: '2-digit', day: '2-digit' }).format(new Date(now)) &&
    history.commandId !== parent.commandId && history.idempotencyKey !== parent.idempotencyKey, 'Historical bootstrap fails its authority or identity');
  const roster = unique(source.participants, (row) => row.playerId);
  verify(roster.size >= 2 && roster.size <= 12, 'Invalid historical roster');
  const participants = [...roster.values()].map((row) => {
    const player = players.find((person) => person.id === row.playerId);
    verify(player, 'Historical participant must be in opening roster');
    const netResultCents = persisted(BigInt(row.historicalBalances.closingBalanceCents) -
      BigInt(row.historicalBalances.openingBalanceCents), Number.MIN_SAFE_INTEGER);
    return { playerId: player.id, playerNameSnapshot: player.displayName, historicalBalances: row.historicalBalances,
      openingContributionCents: null, openingCarryCents: null, openingCashReceivedCents: null, rebuyContributionCents: null,
      totalContributionCents: monetary ? row.historicalBalances.openingBalanceCents : null, rebuyCount: null,
      finalValueCents: monetary ? row.historicalBalances.closingBalanceCents : null, finalChips: null, netResultCents,
      dataCompleteness: { openingKnown: false, rebuyKnown: false, totalContributionKnown: monetary, finalValueKnown: monetary,
        finalChipsKnown: false, netResultKnown: true, fundingDetailsKnown: false } };
  });
  const net = persisted(participants.reduce((sum, row) => sum + BigInt(row.netResultCents), 0n), Number.MIN_SAFE_INTEGER);
  verify(monetary || net === 0 || source.verification.reason, 'Historical imbalance requires explanation');
  const verificationStatus = monetary || (net === 0 && source.verification.evidenceItems.length) ? 'VERIFIED' : 'UNVERIFIED';
  const evidenceItems = monetary ? participants.map(row => ({
    kind: 'MANUAL', statement: { scope: 'HISTORICAL_RESULT', gameId: payload.gameId, playerId: row.playerId,
      basis: 'Wpisowe i bilans końcowy podane przez operatora przy zatwierdzeniu bilansu otwarcia',
      confirmedAt: now, confirmedByOperator: true, ...row.historicalBalances, openingMeaning: 'TOTAL_GAME_CONTRIBUTION',
      closingMeaning: 'OTHER_COMPARABLE_BALANCE', confirmedNetCents: row.netResultCents,
      knownOpeningContributionCents: null, knownRebuyContributionCents: null, knownRebuyCount: null,
      knownTotalContributionCents: row.totalContributionCents, knownFinalValueCents: row.finalValueCents },
  })) : source.verification.evidenceItems;
  const total = (key: 'openingBalanceCents' | 'closingBalanceCents') => monetary
    ? persisted(participants.reduce((sum, row) => sum + exact(row.historicalBalances[key]), 0n)) : null;
  const snapshot = contractSchemas.GameSnapshotV1.parse({ ...source, chipSet: null, startingLimitCents: null, participants,
    ...(monetary && { startedAt: null, completedAt: null }),
    verification: { ...source.verification, status: verificationStatus, source: 'HISTORICAL_MANUAL',
      verifiedAt: verificationStatus === 'VERIFIED' ? now : null, ...(monetary && { reason: null }), evidenceItems },
    totals: { participantCount: participants.length, netResultCents: net, openingContributionCents: null,
      finalValueCents: total('closingBalanceCents'), totalContributionCents: total('openingBalanceCents'),
      rebuyContributionCents: null, rebuyCount: null } });
  const revision: TableRecord<'gameRevisions'> = { id: uuid(), gameId: payload.gameId, revisionType: 'HISTORICAL',
    previousRevisionId: null, correctionBatchId: null, revisionNumber: 1, snapshotSchemaVersion: 1, snapshot,
    snapshotHash: await snapshotHash(snapshot), createdAt: now, reason: snapshot.verification.reason };
  const commandHash = await hashDomain('COMMAND', { contractVersion: parent.contractVersion, type: payload.type,
    payload: { gameId: payload.gameId, sessionId: payload.sessionId, snapshot: source } });
  return [{ table: 'games', record: { id: payload.gameId, sessionId: payload.sessionId, origin: 'HISTORICAL',
    status: 'COMPLETED', gameNumber: 1, gameDate: source.gameDate, createdAt: now, startedAt: snapshot.startedAt,
    completedAt: snapshot.completedAt, revisionNumber: 1, currentRevisionId: revision.id, chipSetSnapshot: null,
    chipSetVersionId: null, startingLimitCents: null, verificationStatus } },
  { table: 'gameRevisions', record: revision },
  ...participants.map((row, position) => ({ table: 'gameParticipants' as const, record: { id: uuid(), gameId: payload.gameId,
    playerId: row.playerId, playerNameSnapshot: row.playerNameSnapshot, status: 'SELECTED', position, createdAt: now, removedAt: null } })),
  ...(!monetary ? [{ table: 'migrationHistory' as const, record: { id: uuid(), migrationKey: 'INITIALIZATION', migrationType: 'INITIALIZATION',
    source: 'HISTORICAL_MANUAL', status: 'COMMITTED', fromSchemaVersion: null, toSchemaVersion: 1, startedAt: now, migratedAt: now,
    historicalGameId: payload.gameId, backupId: null, errorCode: null, validationResult: null } }] : []),
  { table: 'auditEvents', record: { ...auditContext(root, history.commandId, now), id: history.commandId, eventKey: history.commandId,
    eventSchemaVersion: 1, eventType: auditTypeByAction.HISTORICAL_GAME_RECORDED, sequenceInCommit: 1, sessionId: payload.sessionId,
    payload: { action: 'HISTORICAL_GAME_RECORDED', gameId: payload.gameId, revision: revisionRef(revision), verificationStatus },
    requestScope: scopeFor(root.installationId, null), requestKey: history.idempotencyKey,
    receipt: { ...revisions(root), kind: 'STANDARD', phase: 'NON_PHYSICAL', intentId: null, commandId: history.commandId,
      commandHash, commandKey: history.idempotencyKey, dataGenerationId: root.dataGenerationId, resultReferenceIds: [history.commandId],
      outcome: { kind: 'COMMITTED', error: null } } } }];
}
