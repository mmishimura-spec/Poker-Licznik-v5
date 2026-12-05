import type { TableRecord, Uuid } from '../contracts';
import { add, exact, financialCheck, persisted, unique } from './exact';
import { selectedObservation } from './observations';

export type ChipSet = TableRecord<'chipSets'>;
export type Movement = TableRecord<'chipMovements'>;
type Intent = TableRecord<'operationIntents'>;
type Endpoint = Movement['source'];
type Bin = Exclude<Endpoint, 'EXTERNAL'>;
type Counts = { colorId: Uuid; quantity: number };
const edges: Record<Exclude<Movement['type'], 'REVERSAL' | 'INVENTORY_ADJUSTMENT'>, readonly string[]> = {
  INITIAL_STOCK: ['EXTERNAL:AVAILABLE'], STOCK_ADD: ['EXTERNAL:AVAILABLE'],
  STOCK_REMOVE: ['AVAILABLE:EXTERNAL', 'DISABLED:EXTERNAL'], STOCK_DISABLE: ['AVAILABLE:DISABLED'],
  STOCK_ENABLE: ['DISABLED:AVAILABLE'], STOCK_MISSING: ['AVAILABLE:MISSING', 'DISABLED:MISSING'],
  STOCK_FOUND: ['MISSING:AVAILABLE', 'MISSING:DISABLED'],
  INITIAL_DEAL: ['AVAILABLE:IN_GAME'], REBUY_ISSUE: ['AVAILABLE:IN_GAME'], EXCHANGE_OUT: ['AVAILABLE:IN_GAME'],
  EXCHANGE_IN: ['IN_GAME:AVAILABLE'], PLAYER_REMOVAL_RETURN: ['IN_GAME:AVAILABLE'],
  CHIP_REDEMPTION_RETURN: ['IN_GAME:AVAILABLE'],
  SETTLEMENT_RETURN: ['IN_GAME:AVAILABLE'], CANCELLATION_RETURN: ['IN_GAME:AVAILABLE'],
};

export function validateChipSets(rows: readonly ChipSet[]) {
  const versions = unique(rows, (row) => row.id);
  unique(rows, (row) => row.chipSetId + ':' + row.version);
  for (const version of versions.values()) {
    const colors = unique(version.colors, (color) => color.colorId);
    const active = version.colors.filter((color) => color.status === 'ACTIVE');
    financialCheck(active.length >= 1 && active.length <= 12, 'Invalid number of active colors');
    unique(active, (color) => color.denominationCents);
    for (const color of colors.values()) financialCheck(exact(color.denominationCents, 5) <= 10000n, 'Invalid denomination');
    if (version.version === 1) {
      financialCheck(version.previousVersionId === null, 'First chip set version has predecessor');
    } else {
      const previous = version.previousVersionId && versions.get(version.previousVersionId);
      financialCheck(previous && previous.chipSetId === version.chipSetId &&
        previous.version + 1 === version.version, 'Missing chip set predecessor');
      for (const old of previous.colors) {
        const color = colors.get(old.colorId);
        financialCheck(color && color.createdAt === old.createdAt &&
          (old.status !== 'ARCHIVED' || color.status === 'ARCHIVED'), 'Lost or reused historical chip color');
      }
    }
  }
  return versions;
}

function exchange(moves: readonly Movement[]) {
  let value = 0n;
  let issued = false, returned = false;
  const first = moves[0];
  financialCheck(first?.sessionId && first.playerId, 'Exchange lacks session or player');
  for (const m of moves) {
    financialCheck(m.sessionId === first.sessionId && m.playerId === first.playerId &&
      m.chipSetVersionId === first.chipSetVersionId && m.transactionId === null, 'Exchange has unrelated or financial rows');
    const delta = exact(m.quantity, 1) * exact(m.denominationCents, 5);
    if (m.source === 'AVAILABLE' && m.destination === 'IN_GAME') { value += delta; issued = true; }
    else if (m.source === 'IN_GAME' && m.destination === 'AVAILABLE') { value -= delta; returned = true; }
    else financialCheck(false, 'Invalid exchange edge');
  }
  financialCheck(issued && returned && value === 0n, 'Exchange must be complete and equal in value');
}

function observedExchanges(intents: readonly Intent[], movements: Map<Uuid, Movement>) {
  const bound = new Set<Uuid>(), exchangeIds = new Set<Uuid>();
  for (const intent of intents) {
    const resolution = intent.resolutionEvidence;
    if (!resolution?.exchangeIds?.length) continue;
    financialCheck(!intent.activeSlot, 'Exchange source intent is not terminal');
    const boundaries = new Map<Uuid, { observationId: Uuid; movementIds: readonly Uuid[] }>();
    for (const { observationId } of resolution.selectedObservations) {
      const selected = selectedObservation(intent, observationId);
      financialCheck(selected, 'Unverified exchange observation');
      const { observation } = selected;
      for (const boundary of observation.exchangeBoundaries ?? []) {
        financialCheck(!boundaries.has(boundary.exchangeId), 'Reused exchange boundary');
        boundaries.set(boundary.exchangeId, { observationId, movementIds: boundary.movementIds });
      }
    }
    const usedFacts = new Set<string>();
    for (const id of resolution.exchangeIds) {
      const boundary = boundaries.get(id);
      financialCheck(boundary && !exchangeIds.has(id), 'Missing or duplicate exchange boundary');
      exchangeIds.add(id);
      const { observation } = selectedObservation(intent, boundary.observationId)!;
      const group: Movement[] = [];
      for (const factId of boundary.movementIds) {
        const key = boundary.observationId + ':' + factId;
        financialCheck(!usedFacts.has(key), 'Observed exchange fact reused');
        usedFacts.add(key);
        const fact = observation.chipMovements?.find((row) => row.observationMovementId === factId);
        const links = resolution.chipAssignments.filter(({ fact }) =>
          fact.observationId === boundary.observationId && fact.observationMovementId === factId);
        financialCheck(fact?.kind === 'UNPLANNED' && links.length === 1, 'Unproven exchange movement');
        const link = links[0]!;
        const row = movements.get(link.movementId);
        financialCheck(row?.type === 'INVENTORY_ADJUSTMENT' && !bound.has(row.id) &&
          row.operationIntentId === intent.id && intent.committedMovementIds.includes(row.id) &&
          row.sessionId === intent.sessionId && row.playerId === fact.playerId &&
          row.chipSetVersionId === fact.chipSetVersionId && row.chipColorId === fact.colorId &&
          row.denominationCents === fact.denominationCents && row.quantity === fact.quantity &&
          link.quantity === row.quantity && row.source === fact.source && row.destination === fact.destination,
        'Exchange movement differs from durable observation');
        bound.add(row.id);
        group.push(row);
      }
      exchange(group);
    }
  }
  return bound;
}

export function projectChips(chipSets: readonly ChipSet[], rows: readonly Movement[], intents: readonly Intent[] = []) {
  const versions = validateChipSets(chipSets);
  const movements = unique(rows, (row) => row.id);
  unique(rows, (row) => row.movementKey);
  unique(rows, (row) => row.businessRevision + ':' + row.sequenceInCommit);
  const documented = observedExchanges(intents, movements);
  const groups = new Map<Uuid, Movement[]>();
  const reversed = new Set<Uuid>(), reversalKeys = new Set<string>();
  const stock = new Map<string, bigint>();
  const sessions = new Map<Uuid, Map<Uuid, bigint>>();
  const changedStock = new Set<string>();
  const changedSessions = new Set<Uuid>();
  const ordered = [...rows].sort((a, b) => a.businessRevision - b.businessRevision || a.sequenceInCommit - b.sequenceInCommit);
  for (const [index, m] of ordered.entries()) {
    const version = versions.get(m.chipSetVersionId);
    const color = version?.colors.find(({ colorId }) => colorId === m.chipColorId);
    financialCheck(version && color?.denominationCents === m.denominationCents, 'Movement differs from historical chip version');
    const amount = exact(m.quantity, 1);
    const edge = m.source + ':' + m.destination;
    const inGame = m.source === 'IN_GAME' || m.destination === 'IN_GAME';
    financialCheck(!inGame || m.sessionId !== null, 'Missing chip session');
    if (m.type === 'REVERSAL') {
      const original = m.reversalOf && movements.get(m.reversalOf);
      financialCheck(original && original.type !== 'REVERSAL' && !reversed.has(original.id) &&
        (original.businessRevision < m.businessRevision || (original.businessRevision === m.businessRevision &&
          original.sequenceInCommit < m.sequenceInCommit)) && m.reversalKey && !reversalKeys.has(m.reversalKey) &&
        m.source === original.destination && m.destination === original.source && m.quantity === original.quantity &&
        m.chipColorId === original.chipColorId && m.chipSetVersionId === original.chipSetVersionId &&
        m.sessionId === original.sessionId && m.playerId === original.playerId, 'Invalid or duplicate chip reversal');
      reversed.add(original.id);
      reversalKeys.add(m.reversalKey);
    } else if (m.type === 'INVENTORY_ADJUSTMENT') {
      financialCheck(documented.has(m.id) || isPlannedAdjustment(m, intents), 'No durable proof for inventory adjustment');
    } else {
      financialCheck(edges[m.type].includes(edge), 'Illegal chip movement edge');
      if (m.type === 'EXCHANGE_IN' || m.type === 'EXCHANGE_OUT') {
        const group = groups.get(m.operationId) ?? [];
        group.push(m);
        groups.set(m.operationId, group);
      }
      if (m.type === 'INITIAL_DEAL' || m.type === 'REBUY_ISSUE' || m.type === 'EXCHANGE_OUT') {
        financialCheck(color.status === 'ACTIVE' && m.playerId, 'Issue requires an active color and participant');
      }
    }
    const change = (bin: Endpoint, delta: bigint) => {
      if (bin === 'EXTERNAL') return;
      const key = version.chipSetId + ':' + m.chipColorId + ':' + bin;
      add(stock, key, delta);
      changedStock.add(key);
      if (m.type === 'INITIAL_DEAL' || m.type === 'REBUY_ISSUE' || m.type === 'EXCHANGE_OUT') {
        financialCheck((stock.get(key) ?? 0n) >= 0n, 'Issue exceeds available stock');
      }
      // Correction and its replacement are atomic; negative intermediate states within a commit are not public.
      if (bin === 'IN_GAME') {
        const session = sessions.get(m.sessionId!) ?? new Map<Uuid, bigint>();
        add(session, m.chipColorId, delta);
        sessions.set(m.sessionId!, session);
        changedSessions.add(m.sessionId!);
      }
    };
    change(m.source, -amount);
    change(m.destination, amount);
    if (ordered[index + 1]?.businessRevision === m.businessRevision) continue;
    for (const key of changedStock) persisted(stock.get(key)!);
    for (const id of changedSessions) for (const amount of sessions.get(id)!.values()) persisted(amount);
    changedStock.clear();
    changedSessions.clear();
  }
  for (const group of groups.values()) {
    financialCheck(group.every((row) => row.businessRevision === group[0]?.businessRevision), 'Exchange crosses commits');
    exchange(group);
  }
  const result = {
    stock: (family: Uuid, color: Uuid) => {
      const count = (bin: Bin) => stock.get(family + ':' + color + ':' + bin) ?? 0n;
      const available = count('AVAILABLE'), inGame = count('IN_GAME'), disabled = count('DISABLED'), missing = count('MISSING');
      return { available: persisted(available), inGame: persisted(inGame), disabled: persisted(disabled),
        missing: persisted(missing), total: persisted(available + inGame + disabled + missing) };
    },
    sessionCount: (id: Uuid, color: Uuid) => persisted(sessions.get(id)?.get(color) ?? 0n),
    sessions,
    reversed,
  };
  for (const version of versions.values()) for (const color of version.colors) {
    financialCheck(result.stock(version.chipSetId, color.colorId).total <= 100000, 'Stock exceeds per-color quantity limit');
  }
  return result;
}

function isPlannedAdjustment(movement: Movement, intents: readonly Intent[]) {
  const intent = intents.find((row) => row.id === movement.operationIntentId);
  if (!intent || intent.activeSlot || !intent.committedMovementIds.includes(movement.id) || intent.sessionId !== movement.sessionId) return false;
  const evidence = intent.resolutionEvidence;
  const matches = evidence?.chipAssignments.filter(({ movementId }) => movementId === movement.id);
  if (matches?.length !== 1) return false;
  const { fact, quantity } = matches[0]!;
  const selection = selectedObservation(intent, fact.observationId);
  const counted = selection?.observation.chipMovements?.find((row) => row.observationMovementId === fact.observationMovementId);
  if (counted?.kind !== 'PLANNED' || !selection) return false;
  const plan = selection.plan.chipMovements.find((row) => row.movementPlanId === counted.movementPlanId);
  const edge = movement.source + ':' + movement.destination;
  return Object.values(edges).some((valid) => valid.includes(edge)) && plan &&
    counted.quantity <= plan.quantity && counted.quantity === quantity && movement.quantity === quantity &&
    plan.playerId === counted.playerId && counted.playerId === movement.playerId &&
    plan.chipSetVersionId === counted.chipSetVersionId && counted.chipSetVersionId === movement.chipSetVersionId &&
    plan.colorId === counted.colorId && counted.colorId === movement.chipColorId &&
    plan.denominationCents === counted.denominationCents && counted.denominationCents === movement.denominationCents &&
    plan.source === counted.source && counted.source === movement.source &&
    plan.destination === counted.destination && counted.destination === movement.destination;
}

export function validateSettlement(version: ChipSet, poolCents: number, counts: readonly Counts[], expected: (color: Uuid) => number) {
  const observed = unique(counts, (row) => row.colorId);
  let total = 0n;
  for (const color of version.colors) {
    const amount = exact(observed.get(color.colorId)?.quantity ?? 0);
    financialCheck(amount === exact(expected(color.colorId)), 'Settlement differs by color');
    total += amount * exact(color.denominationCents, 5);
    observed.delete(color.colorId);
  }
  financialCheck(observed.size === 0 && total === exact(poolCents), 'Settlement value or color is invalid');
}
