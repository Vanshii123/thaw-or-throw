"""Deterministic interpolation and exposure calculation for synthetic telemetry."""
from __future__ import annotations

from backend.schemas.telemetry import (
    MissingTelemetryInterval,
    ReconstructedObservation,
    TelemetryReconstructionRequest,
    TelemetryReconstructionResult,
)


DISCLOSURE = (
    "SYNTHETIC DEMO: interpolated observations are estimates, not sensor readings. "
    "Exposure estimates support qualified human review and do not determine product disposition."
)
def reconstruct_telemetry(payload: TelemetryReconstructionRequest) -> TelemetryReconstructionResult:
    """Fill bounded missing readings linearly and calculate above-limit exposure."""
    source = payload.observations
    rebuilt: list[ReconstructedObservation] = []
    gaps: list[MissingTelemetryInterval] = []
    index = 0
    while index < len(source):
        point = source[index]
        if point.temperature_c is not None:
            rebuilt.append(ReconstructedObservation(observed_at=point.observed_at, temperature_c=point.temperature_c, source="actual"))
            index += 1
            continue

        gap_start = index
        while index < len(source) and source[index].temperature_c is None:
            index += 1
        gap_end = index
        left = source[gap_start - 1] if gap_start else None
        right = source[gap_end] if gap_end < len(source) else None
        bounded = bool(
            left
            and right
            and left.temperature_c is not None
            and right.temperature_c is not None
        )
        gap_duration = (
            (right.observed_at - left.observed_at).total_seconds() / 60
            if bounded and left and right
            else 0.0
        )
        interpolatable = bounded and gap_duration <= payload.max_interpolation_gap_minutes
        start_at = left.observed_at if left else source[gap_start].observed_at
        end_at = right.observed_at if right else source[gap_end - 1].observed_at
        gaps.append(MissingTelemetryInterval(
            start_at=start_at, end_at=end_at,
            duration_minutes=round((end_at - start_at).total_seconds() / 60, 2),
            estimated_observation_count=gap_end - gap_start,
            bounded_by_actual_readings=bounded,
            interpolation_performed=interpolatable,
        ))
        for missing_index in range(gap_start, gap_end):
            missing = source[missing_index]
            if interpolatable:
                assert left is not None and right is not None
                fraction = (missing.observed_at - left.observed_at).total_seconds() / (right.observed_at - left.observed_at).total_seconds()
                assert left.temperature_c is not None and right.temperature_c is not None
                value = round(left.temperature_c + fraction * (right.temperature_c - left.temperature_c), 3)
                rebuilt.append(ReconstructedObservation(observed_at=missing.observed_at, temperature_c=value, source="estimated", estimate_method="linear_interpolation"))
            else:
                rebuilt.append(ReconstructedObservation(observed_at=missing.observed_at, temperature_c=None, source="missing_unbounded"))

    rebuilt.sort(key=lambda item: item.observed_at)
    excursion_minutes = 0.0
    degree_minutes = 0.0
    for current, following in zip(rebuilt, rebuilt[1:]):
        if current.temperature_c is None or following.temperature_c is None:
            continue
        minutes = (following.observed_at - current.observed_at).total_seconds() / 60
        above_start = max(0.0, current.temperature_c - payload.safe_temperature_max_c)
        above_end = max(0.0, following.temperature_c - payload.safe_temperature_max_c)
        if above_start or above_end:
            if above_start == 0:
                above_duration = minutes * (
                    (following.temperature_c - payload.safe_temperature_max_c)
                    / (following.temperature_c - current.temperature_c)
                )
                degree_minutes += above_duration * above_end / 2
            elif above_end == 0:
                above_duration = minutes * (
                    (current.temperature_c - payload.safe_temperature_max_c)
                    / (current.temperature_c - following.temperature_c)
                )
                degree_minutes += above_duration * above_start / 2
            else:
                above_duration = minutes
                degree_minutes += minutes * (above_start + above_end) / 2
            excursion_minutes += above_duration

    uncertainty = sum(gap.duration_minutes for gap in gaps)
    quality = "high" if not gaps else "moderate" if all(gap.interpolation_performed for gap in gaps) else "limited"
    total_window = (
        (source[-1].observed_at - source[0].observed_at).total_seconds() / 60
        if len(source) > 1
        else 0.0
    )
    exposure_lower_bound = max(0.0, excursion_minutes - uncertainty)
    exposure_upper_bound = min(total_window, excursion_minutes + uncertainty)
    return TelemetryReconstructionResult(
        incident_id=payload.incident_id,
        observations=rebuilt,
        missing_intervals=gaps,
        excursion_duration_minutes=round(excursion_minutes, 2),
        exposure_duration_lower_bound_minutes=round(exposure_lower_bound, 2),
        exposure_duration_upper_bound_minutes=round(exposure_upper_bound, 2),
        exposure_degree_minutes=round(degree_minutes, 2),
        uncertainty_minutes=round(uncertainty, 2),
        max_observed_temperature_c=max(
            (point.temperature_c for point in source if point.temperature_c is not None),
            default=None,
        ),
        evidence_quality=quality,
        disclosure=DISCLOSURE,
    )
