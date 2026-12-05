export const recordBytesLimit = 2 * 1024 ** 2;
// The financial writer admits plans only if pending records and modeled recovery fit this budget.
export const recoveryReserveBytes = 16 * 1024 ** 2;
// ROOT, history and audit are committed atomically. Keep this allowance outside the recovery floor.
export const backupBookkeepingBytes = 3 * recordBytesLimit;

export function backupRequiredBytes(fileBytes: number) {
  return 2 * fileBytes + backupBookkeepingBytes + recoveryReserveBytes;
}
