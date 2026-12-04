"""Load every formal contract for the validator."""

# These modules register their named contracts in this dependency order.
import authority
import controls
import operations
import processes
import commands

from schemas import DEFS, RECORDS, array, obj, ref, strict

DEFS["HomeSnapshotV1"] = obj(
    "backupId:U backupType:LOCAL|EXTERNAL|TRANSFER appVersion:V schemaVersion:P environment:TEST|PROD createdAt:UTC "
    "databaseId:U sourceInstallationId:U dataGenerationId:U businessRevision:N recoveryRevision:N",
    data=strict({
        name: array(ref(name)) if name != "metadata" else array(ref("RootBackupProjection"), minItems=1, maxItems=1)
        for name in sorted(RECORDS)
    }),
)
