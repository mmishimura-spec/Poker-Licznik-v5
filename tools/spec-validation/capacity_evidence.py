"""Measure concrete images and concurrently occupied storage for DEC-530/547."""

from dataclasses import dataclass

from backup_policy import LOCAL_OPERATING_LIMIT, LOCAL_SETTLEMENT_LIMIT
from capacity import CapacityResult, measure, preflight
from schemas import validator


@dataclass(frozen=True)
class StorageCut:
    main: int
    staging: int
    cache: int
    overhead: int
    local_files: tuple
    candidate_file: int
    remaining_recovery: int

    def bytes_required(self):
        if len(self.local_files) > LOCAL_OPERATING_LIMIT + LOCAL_SETTLEMENT_LIMIT:
            raise ValueError("invalid input rotation cut")
        components = (self.main, self.staging, self.cache, self.overhead, *self.local_files,
                      self.candidate_file, self.remaining_recovery)
        if any(type(value) is not int or value < 0 for value in components):
            raise ValueError("unknown or invalid storage bound")
        return sum(components)


def measured_preflight(version, current, expected, images, quota):
    """Check explicit alternatives. Missing evidence is RESTRICTED."""
    if set(expected) != images.keys() or not expected:
        return CapacityResult("RESTRICTED", ("unknown_or_incomplete_images",))
    metrics, peak_storage = {}, 0
    for name, image in images.items():
        if image is None:
            return CapacityResult("RESTRICTED", ("unknown_image_bound", name))
        snapshot, cut = image
        if not validator("HomeSnapshotV1").is_valid(snapshot):
            return CapacityResult("RESTRICTED", ("invalid_image_structure", name))
        metrics[name] = measure(snapshot)
        try:
            occupied = cut.bytes_required()
        except ValueError:
            return CapacityResult("RESTRICTED", ("unknown_storage_bound", name))
        peak_storage = max(peak_storage, occupied)
    return preflight(version, current, expected, metrics, quota, peak_storage)
