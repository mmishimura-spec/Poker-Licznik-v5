import { contractSchemas } from '../../app/contracts';
import type { CommandEnvelope } from '../../app/contracts';
import { settle, reverse } from '../../app/finance/ledger';
import { rootToken } from '../../app/storage/internal/guards';
import type { Preflight } from '../../app/storage/internal/guards';
import { parseRecord } from '../../app/storage/internal/schema';
import type { Root, Stores } from '../../app/storage/internal/schema';
import { createInternalWriter } from '../../app/storage/internal/writer';
import type { InternalRules } from '../../app/storage/internal/writer';
import { accounts, alice, blue, bob, cash, hash, id, lines, move, otherReserve, player, pool,
  red, reserve, session, stamp, tx, version } from '../app/financial-fixtures';

const gameId = id(740), firstRevision = id(741), secondRevision = id(742), batchId = id(743);
const initialSettlement = tx(508, { type: 'GAME_SETTLEMENT', businessRevision: 1, sequenceInCommit: 4, sessionId: session,
  playerId: null, cashEffectType: 'NONE', revisionId: firstRevision, operationIntentId: id(558) });
const originalEntries = lines(initialSettlement, [[pool, 200], [reserve, -100], [otherReserve, -100]]);
const chipSet = { chipSetId: version.chipSetId, chipSetVersionId: version.id, colors: version.colors, configurationHash: hash };
const participant = (playerId: typeof alice, playerNameSnapshot: string, value: number) => ({
  playerId, playerNameSnapshot, openingContributionCents: 100, rebuyContributionCents: 0, totalContributionCents: 100,
  openingCashReceivedCents: 0, openingCarryCents: 100, rebuyCount: 0, finalChips: [{ colorId: red, quantity: value / 5 }],
  finalValueCents: value, netResultCents: value - 100, dataCompleteness: {
    openingKnown: true, rebuyKnown: true, totalContributionKnown: true, finalValueKnown: true,
    finalChipsKnown: true, netResultKnown: true, fundingDetailsKnown: true,
  },
});
const beforeOne = tx(501, { businessRevision: 1, sequenceInCommit: 0 });
const beforeTwo = tx(502, { businessRevision: 1, sequenceInCommit: 1, playerId: bob });
const intentIds = [id(550), id(551)] as const;
const one = tx(503, { type: 'CARRY_IN', sessionId: session, businessRevision: 1, sequenceInCommit: 2,
  cashEffectType: 'NONE', operationIntentId: intentIds[0] });
const two = tx(504, { ...one, id: id(504), idempotencyKey: 'tx-504', playerId: bob, sequenceInCommit: 3,
  operationIntentId: intentIds[1] });
const issuedOne = move(521, { type: 'INITIAL_DEAL', businessRevision: 1, sequenceInCommit: 2, sessionId: session,
  source: 'AVAILABLE', destination: 'IN_GAME', playerId: alice, operationIntentId: intentIds[0], transactionId: one.id });
const issuedTwo = move(522, { ...issuedOne, id: id(522), movementKey: 'move-522', sequenceInCommit: 3, playerId: bob,
  transactionId: two.id, operationIntentId: intentIds[1] });
const returned = move(523, { type: 'SETTLEMENT_RETURN', businessRevision: 1, sequenceInCommit: 4, quantity: 40,
  sessionId: session, source: 'IN_GAME', destination: 'AVAILABLE', transactionId: initialSettlement.id, operationIntentId: id(558) });
const sources = [issuedOne, issuedTwo].map((row, i) => contractSchemas.FundingEvent.parse({
  allocatedCents: 100, cashAddedToReserveCents: 0, cashReceivedCents: 0, cashReturnedCents: 0, confirmedAt: stamp,
  fundingId: id(560 + i), issuedChips: [{ colorId: red, quantity: 20 }], movementIds: [row.id],
  operationIntentId: row.operationIntentId, playerId: row.playerId, provenance: { kind: 'ORIGINAL' },
  reserveUsedCents: 100, transactionIds: [row.transactionId], type: 'OPENING',
}));
const snapshot = {
  origin: 'OPERATIONAL', snapshotSchemaVersion: 1, gameId, sessionId: session, gameNumber: 1, gameDate: '2026-12-04',
  verification: { status: 'VERIFIED', source: 'OPERATIONAL_LEDGER', verifiedAt: stamp, reason: null, evidenceItems: [] },
  ledgerTransactionIds: [one.id, two.id, initialSettlement.id], chipMovementIds: [issuedOne.id, issuedTwo.id, returned.id],
  chipSet, startingLimitCents: 100, participants: [participant(alice, 'Alicja', 100), participant(bob, 'Robert', 100)],
  totals: { participantCount: 2, openingContributionCents: 200, rebuyContributionCents: 0, totalContributionCents: 200,
    finalValueCents: 200, netResultCents: 0, rebuyCount: 0 }, startedAt: stamp, completedAt: stamp, fundingEvents: sources,
};
const initial = parseRecord('gameRevisions', { id: firstRevision, gameId, revisionNumber: 1, previousRevisionId: null,
  revisionType: 'INITIAL', snapshot, snapshotHash: hash, snapshotSchemaVersion: 1, correctionBatchId: null,
  createdAt: stamp, reason: null });
const game = parseRecord('games', { id: gameId, sessionId: session, gameNumber: 1, gameDate: snapshot.gameDate,
  origin: 'OPERATIONAL', status: 'COMPLETED', createdAt: stamp, startedAt: stamp, completedAt: stamp, chipSetVersionId: version.id,
  chipSetSnapshot: chipSet, startingLimitCents: 100, currentRevisionId: firstRevision, revisionNumber: 1,
  verificationStatus: 'VERIFIED' });

export async function seedFinancial(store: Stores, intentFixture: Record<string, unknown>, root: Root) {
  const clean = { ...intentFixture };
  delete clean.activeSlot;
  const evidence = { ...clean, status: 'COMMITTED', sessionId: session, dataGenerationId: root.dataGenerationId,
    authorityEpoch: root.authorityEpoch, resolutionEvidence: null, resolutionType: null, resolutionReason: null };
  await store.main.transaction('rw', store.main.tables, async () => {
    await store.main.getStore('players').bulkAdd([player(alice, 'Alicja'), player(bob, 'Robert')]);
    await store.main.getStore('accounts').bulkAdd(accounts);
    await store.main.getStore('chipSets').add(version);
    await store.main.getStore('games').add(game);
    await store.main.getStore('gameParticipants').bulkAdd([alice, bob].map((playerId, position) => ({
      id: id(545 + position), gameId, playerId, playerNameSnapshot: position === 0 ? 'Alicja' : 'Robert',
      position, status: 'SELECTED', createdAt: stamp, removedAt: null,
    })));
    await store.main.getStore('gameRevisions').add(initial);
    await store.main.getStore('ledgerTransactions').bulkAdd([beforeOne, beforeTwo, one, two, initialSettlement]);
    await store.main.getStore('ledgerEntries').bulkAdd([...lines(beforeOne, [[cash, 100], [reserve, -100]]),
      ...lines(beforeTwo, [[cash, 100], [otherReserve, -100]]), ...lines(one, [[reserve, 100], [pool, -100]]),
      ...lines(two, [[otherReserve, 100], [pool, -100]]), ...originalEntries]);
    await store.main.getStore('chipMovements').bulkAdd([
      move(520, { businessRevision: 1, sequenceInCommit: 0, quantity: 40 }),
      move(524, { businessRevision: 1, sequenceInCommit: 1, chipColorId: blue, denominationCents: 10 }),
      issuedOne, issuedTwo, returned,
    ]);
    const template = parseRecord('operationIntents', intentFixture);
    const payload = template.payload;
    if (payload.kind !== 'BUY_IN') throw new Error('Expected buy-in template');
    await store.main.getStore('operationIntents').bulkAdd(sources.map((source, i) => parseRecord('operationIntents', {
      ...evidence, id: intentIds[i], idempotencyKey: 'prior-funding-' + i, playerId: source.playerId,
      payload: { ...payload, playerId: source.playerId, fundingId: source.fundingId, sessionId: session,
        reserveBeforeCents: 100, targetCents: 100 },
      terminalFundingEvents: [source], committedMovementIds: source.movementIds, committedTransactionIds: source.transactionIds,
    })));
    await store.main.getStore('operationIntents').add(parseRecord('operationIntents', { ...evidence,
      id: returned.operationIntentId, idempotencyKey: 'prior-return', playerId: null, committedMovementIds: [returned.id],
      committedTransactionIds: [initialSettlement.id], operationType: 'GAME_SETTLEMENT',
      payload: { kind: 'GAME_SETTLEMENT', counts: [], gameId, planData: payload.planData, revisionId: firstRevision, sessionId: session } }));
  });
}

function financialRules(invalidColor = false): InternalRules {
  return {
    CASH_CONTROL_RESOLVE: {
      tables: ['ledgerTransactions'], effect: 'B', receipt: { kind: 'STANDARD', action: 'CASH_MISMATCH_RESOLVED' },
      addresses: () => [],
      plan: () => { throw new Error('Rejected CR04 reached the handler'); },
    },
    CORRECTION: {
      tables: ['ledgerTransactions', 'ledgerEntries', 'gameRevisions', 'games'],
      effect: 'B', receipt: { kind: 'STANDARD', action: 'CORRECTION_COMMITTED' }, requiresPreflight: true,
      addresses: () => [{ table: 'games', key: gameId }],
      plan: (command, _read, root) => {
        const businessRevision = root.businessRevision + 1;
        const correction = { sessionId: session, playerId: null, cashEffectType: 'NONE' as const, correctionBatchId: batchId,
          revisionId: secondRevision, reason: 'Korekta przypisania rozliczenia', businessRevision };
        const reversal = tx(510, { ...correction, type: 'REVERSAL', reversalOf: initialSettlement.id, reversalKey: 'undo-settlement' });
        const replacement = tx(511, { ...correction, type: 'CORRECTION', sequenceInCommit: 1 });
        const postings = [...lines(reversal, reverse(originalEntries).map((row) => [row.accountId, row.signedAmountCents])),
          ...lines(replacement, settle(pool, 200, [{ accountId: reserve, cents: 50 }, { accountId: otherReserve, cents: 150 }])
            .map((row) => [row.accountId, row.signedAmountCents]))];
        const first = participant(alice, 'Alicja', 50);
        if (invalidColor) first.finalChips = [{ colorId: blue, quantity: 5 }];
        const revision = parseRecord('gameRevisions', {
          ...initial, id: secondRevision, revisionNumber: 2, reason: correction.reason, previousRevisionId: firstRevision,
          revisionType: 'CORRECTION', correctionBatchId: batchId, snapshot: { ...snapshot,
            ledgerTransactionIds: [...snapshot.ledgerTransactionIds, reversal.id, replacement.id],
            participants: [first, participant(bob, 'Robert', 150)] },
        });
        return {
          mutations: [{ table: 'ledgerTransactions', mode: 'add', record: reversal },
            { table: 'ledgerTransactions', mode: 'add', record: replacement },
            ...postings.map((record) => ({ table: 'ledgerEntries' as const, mode: 'add' as const, record })),
            { table: 'gameRevisions', mode: 'add', record: revision },
            { table: 'games', mode: 'replace', record: { ...game, currentRevisionId: revision.id, revisionNumber: 2 } }],
          audit: { id: command.commandId, playerId: null, sessionId: session, payload: { action: 'CORRECTION_COMMITTED',
            chips: { movementIds: [], quantityChanges: [] }, ledger: { transactionIds: [reversal.id, replacement.id], balanceChanges: [{ accountId: reserve, beforeCents: 100, afterCents: 50 }, { accountId: otherReserve, beforeCents: 100, afterCents: 150 }] },
            gameId, correctionBatchId: batchId, mode: 'RECORD_CORRECTION', reason: correction.reason,
            newRevision: { revisionId: revision.id, revisionNumber: 2, snapshotHash: hash },
            previousRevision: { revisionId: firstRevision, revisionNumber: 1, snapshotHash: hash } } },
        };
      },
    },
  };
}

export function financialCommands(open: () => Promise<Stores>, current: () => Promise<Root>,
  sign: (input: unknown) => Promise<CommandEnvelope>, owner: typeof alice, commandFixture: unknown) {
  return {
    prepare: async (index: number, kind: 'correction' | 'cr04' = 'correction') => {
      const root = await current();
      const expected = rootToken(root);
      const { installationId, databaseId, dataGenerationId, authorityEpoch, environment, fencingToken } = expected;
      const payload = kind === 'correction'
        ? { type: 'CORRECTION', gameId, baseRevisionId: firstRevision, mode: 'RECORD_CORRECTION',
            proposal: { gameDate: null, participants: [], funding: [] }, reason: 'Korekta przypisania rozliczenia' }
        : { ...contractSchemas.Command_CASH_CONTROL_RESOLVE.parse(commandFixture), cause: 'CR04' };
      const command = await sign({ contractVersion: 1, commandId: id(800 + index), commandHash: hash,
        idempotencyKey: 'financial-test-' + index, issuedAt: stamp, authority: {
          installationId, databaseId, dataGenerationId, authorityEpoch, environment, fencingToken,
        }, payload, revisions: { expectedBusinessRevision: root.businessRevision, expectedDraftId: null,
          expectedDraftRevision: null, expectedIntentRevision: null } });
      return { command, expected };
    },
    execute: async (prepared: { command: CommandEnvelope; expected: ReturnType<typeof rootToken> },
      fault?: 'abort' | 'quota' | 'stale' | 'short' | 'unknown' | 'missing' | 'unregistered' | 'color') => {
      const store = await open();
      let recordsWritten = 0;
      const count = () => { recordsWritten += 1; };
      const hook = () => { throw new DOMException('Injected after ledger insert',
        fault === 'quota' ? 'QuotaExceededError' : 'AbortError'); };
      store.main.getStore('ledgerEntries').hook('creating').subscribe(count);
      if (fault === 'abort' || fault === 'quota') store.main.getStore('auditEvents').hook('creating').subscribe(hook);
      const preflight: Preflight = { status: 'PASS', context: { ...prepared.expected,
        technicalRevision: prepared.expected.technicalRevision - (fault === 'stale' ? 1 : 0) },
        commandHash: prepared.command.commandHash, availableStorageEstimateBytes: fault === 'unknown' ? null : 1_000_000,
        requiredBytes: fault === 'short' ? 1 : 100_000, largestRecordBytes: 50000, estimatedBackupBytes: 500_000,
        reservedStorageBytes: 90000 };
      try {
        const writer = createInternalWriter(store, fault === 'unregistered' ? {} : financialRules(fault === 'color'));
        return { result: await writer({ ...prepared, owner, ...(fault !== 'missing' && { preflight }) }), recordsWritten };
      } catch (error) {
        return { error: error && typeof error === 'object' && 'code' in error ? String(error.code) : String(error), recordsWritten };
      } finally {
        store.main.getStore('ledgerEntries').hook('creating').unsubscribe(count);
        if (fault === 'abort' || fault === 'quota') store.main.getStore('auditEvents').hook('creating').unsubscribe(hook);
      }
    },
  };
}
