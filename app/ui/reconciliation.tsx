import type { Workspace } from './commands';
import { Activate } from './installation';
import { CashControl, ChipControl } from './operations';
import type { OperationProps } from './operations';
import { dealPending, freshPreparation, intentStatusName, operationName, Recovery } from './recovery';
import type { FreshPreparation } from './recovery';
import { Tile } from './forms';

// UI2-05: one place listing everything that needs the operator, with cause, state and the required action. It only reads
// the workspace and reuses the existing components and commands; availability of every operation stays decided by the
// engine and by the same components that are still shown in Rozgrywka, Kasa, Kasetka and Historia (§3 paths preserved).
export interface Item { key: string; cause: string; state: string; action: string; where: string; severity: 'normal' | 'warning' | 'danger' }

const lockText: Record<string, [string, string]> = {
  CASH_PENDING: ['Rozpoczęta kontrola gotówki', 'Policz gotówkę i zapisz rzeczywiste liczenie.'],
  CASH_MISMATCH: ['Rozbieżność gotówki', 'Policz ponownie albo przygotuj uzupełnienie niedoboru, następnie zakończ uzgodnienie.'],
  RECOVERY_REQUIRED: ['Operacja fizyczna wymaga uzgodnienia', 'Zapisz rzeczywisty skutek i rozlicz operację.'],
  DATA_INVALID: ['Niespójne dane', 'Nie wykonuj operacji. Odtwórz zweryfikowaną kopię w Ustawieniach.'],
  READ_ONLY: ['Tryb odczytu', 'Sprawdź stan instalacji; zapis jest wstrzymany.'],
  RESTORING: ['Odtwarzanie w toku', 'Nie zamykaj aplikacji i dokończ odtwarzanie.'],
  UPDATING: ['Aktualizacja w toku', 'Poczekaj na zakończenie aktualizacji i uruchom aplikację ponownie.'],
  MIGRATING: ['Migracja danych w toku', 'Poczekaj na zakończenie migracji; zapis jest wstrzymany.'],
};

export function reconciliationItems(work: Workspace | null, interrupted: boolean, preparation?: FreshPreparation): Item[] {
  const items: Item[] = [];
  if (interrupted) items.push({ key: 'installation', cause: 'Przerwane przejście instalacji', state: 'zapis zablokowany',
    action: 'Dokończ zapis instalacji zapisanym poleceniem.', where: 'ten ekran', severity: 'danger' });
  if (!work || interrupted) return items;
  const root = work.root, intent = work.intent;
  if (root.authorityStatus === 'RECOVERY_PENDING') items.push({ key: 'restore', cause: 'Odtworzona baza czeka na aktywację',
    state: 'finanse zablokowane', action: 'Wykonaj kontrolę gotówki i wszystkich kolorów, potem aktywuj bazę.', where: 'Uzgodnienia', severity: 'danger' });
  if (intent) {
    const fresh = freshPreparation(work, preparation);
    const normal = intent.status === 'PREPARED' && !intent.observations.length && !intent.recoverySteps.length &&
      fresh?.stepId === null && fresh.planHash === intent.planHash;
    const deal = dealPending(intent);
    items.push({ key: 'intent', cause: operationName(intent.operationType), state: deal && !normal ? 'czeka na potwierdzenie wyniku' :
      intent.status === 'PREPARED' && !normal ? 'przygotowana wcześniej, ustal rzeczywisty skutek' : intentStatusName(intent.status),
      action: deal && !normal ? 'Zatwierdź rozdanie, jeśli wykonano całość, albo wybierz rzeczywisty wynik. Nie powtarzaj rozdania.' : normal ? 'Wykonaj zapisany plan i potwierdź pełne wykonanie albo zapisz inny skutek.' :
        intent.status === 'PHYSICAL_CONFIRMED' && !intent.recoverySteps.length ? 'Dokończ zapis w księdze bez powtarzania czynności.' :
          'Zapisz rzeczywisty skutek, a następnie rozlicz operację. Nie powtarzaj zapisanej czynności.',
      where: 'Uzgodnienia', severity: normal ? 'normal' : deal ? 'warning' : intent.status === 'PHYSICAL_CONFIRMED' ? 'warning' : 'danger' });
  }
  const cash = work.controls.find(row => row.status === 'PENDING' || row.status === 'MISMATCH');
  const difference = cash?.observations.at(-1)?.differenceCents;
  if (cash) items.push({ key: 'cash', cause: cash.status === 'MISMATCH' ? 'Rozbieżność gotówki' : 'Rozpoczęta kontrola gotówki',
    state: cash.status === 'MISMATCH' ? 'niezgodność z księgą' : 'czeka na liczenie',
    action: cash.status === 'MISMATCH' ? (difference === 0 ? 'Zakończ uzgodnienie po zgodnym liczeniu.' :
      difference !== undefined && difference < 0 && root.authorityStatus !== 'RECOVERY_PENDING' ?
        'Policz ponownie albo przygotuj uzupełnienie niedoboru.' : 'Policz ponownie i zapisz rzeczywisty stan gotówki.') : 'Zapisz rzeczywiste liczenie gotówki.',
    where: 'Uzgodnienia', severity: cash.status === 'MISMATCH' ? 'danger' : 'warning' });
  else if (root.safetyGates.cashCheckRequired && root.authorityStatus !== 'RECOVERY_PENDING') items.push({ key: 'cash', cause: 'Wymagana kontrola gotówki',
    state: 'kolejne operacje mogą być wstrzymane', action: 'Rozpocznij kontrolę gotówki i zapisz liczenie.', where: 'Uzgodnienia', severity: 'warning' });
  const chips = work.inventories.find(row => row.status === 'PENDING' || row.status === 'MISMATCH');
  if (chips) items.push({ key: 'chips', cause: chips.status === 'MISMATCH' ? 'Niezgodność żetonów' : 'Rozpoczęta inwentaryzacja żetonów',
    state: chips.status === 'MISMATCH' ? 'niezgodność z ewidencją' : 'czeka na liczenie',
    action: chips.status === 'MISMATCH' ? 'Sprawdź każdy kolor, zapisz liczenie albo zakończ uzgodnienie z uzasadnieniem.' : 'Zapisz rzeczywiste ilości każdego koloru.',
    where: 'Uzgodnienia', severity: chips.status === 'MISMATCH' ? 'danger' : 'warning' });
  else if (root.safetyGates.chipInventoryRequired && root.authorityStatus !== 'RECOVERY_PENDING') items.push({ key: 'chips',
    cause: 'Wymagana inwentaryzacja żetonów', state: 'kolejne operacje mogą być wstrzymane', action: 'Rozpocznij liczenie kolorów.',
    where: 'Uzgodnienia', severity: 'warning' });
  for (const lock of root.safetyGates.locks) {
    if (lock.lock === 'CASH_PENDING' && items.some(row => row.key === 'cash')) continue;
    if (lock.lock === 'CASH_MISMATCH' && items.some(row => row.key === 'cash')) continue;
    if (lock.lock === 'RECOVERY_REQUIRED' && intent) continue;
    const [cause, action] = lockText[lock.lock] ?? ['Blokada bezpieczeństwa', 'Sprawdź stan instalacji.'];
    items.push({ key: 'lock-' + lock.lock, cause, state: 'blokada od ' + new Date(lock.activatedAt).toLocaleString('pl-PL'), action,
      where: 'Uzgodnienia', severity: 'danger' });
  }
  if (root.appProcess || root.pendingMigrationId) items.push({ key: 'process', cause: 'Niedokończony proces aplikacji', state: 'w toku',
    action: 'Uruchom aplikację ponownie, aby dokończyć zapisany proces; nie powtarzaj czynności fizycznych.', where: 'Uzgodnienia', severity: 'warning' });
  if (work.draft?.state === 'CORRECTION') items.push({ key: 'correction', cause: 'Rozpoczęta korekta zakończonej gry', state: 'szkic korekty',
    action: 'Zapisz korektę albo ją porzuć.', where: 'Historia', severity: 'warning' });
  return items;
}

export function Reconciliation(props: OperationProps & { items: Item[]; open: (section: 'Historia') => void }) {
  const { work, items, open } = props;
  const restore = work.root.authorityStatus === 'RECOVERY_PENDING';
  const keys = new Set(items.map(row => row.key));
  return <div className="stack">
    <Tile title={items.length ? 'Wymagane działania' : 'Wszystko w porządku'} className={items.length ? '' : 'ok'}>
      {items.length ? <ol className="reconcile">{items.map(row => <li key={row.key} className={row.severity}>
        <strong>{row.cause}</strong><small>Stan: {row.state}</small><span>{row.action}</span>
        {row.where === 'Historia' && <button onClick={() => open('Historia')}>Przejdź do Historii</button>}
      </li>)}</ol> : <p role="status"><span aria-hidden="true">✓ </span>Nie ma żadnych operacji ani kontroli wymagających Twojego działania.</p>}
    </Tile>
    {restore && <Activate {...props} />}
    <Recovery {...props} />
    {(restore || keys.has('cash')) && <CashControl {...props} />}
    {(restore || keys.has('chips')) && <ChipControl {...props} />}
  </div>;
}
