import pytest

from backend.schemas.telemetry import TelemetryReconstructionRequest
from backend.services.telemetry_reconstruction import reconstruct_telemetry
from fastapi.testclient import TestClient
from backend.main import app


def _payload() -> dict:
    return {
        "incident_id": "THAW-104",
        "safe_temperature_max_c": 8.0,
        "observations": [
            {"observed_at": "2026-10-10T10:00:00Z", "temperature_c": 6.0},
            {"observed_at": "2026-10-10T10:10:00Z", "temperature_c": None},
            {"observed_at": "2026-10-10T10:20:00Z", "temperature_c": 10.0},
        ],
    }


def test_reconstruction_marks_one_gap_as_linear_estimate():
    result = reconstruct_telemetry(TelemetryReconstructionRequest(**_payload()))
    assert result.observations[1].temperature_c == 8.0
    assert result.observations[1].source == "estimated"
    assert result.missing_intervals[0].duration_minutes == 20.0
    assert result.evidence_quality == "moderate"
    assert result.excursion_duration_minutes == 10.0
    assert result.exposure_duration_lower_bound_minutes == 0.0
    assert result.exposure_duration_upper_bound_minutes == 20.0
    assert result.exposure_degree_minutes == 10.0
    assert "do not determine product disposition" in result.disclosure


def test_gap_at_interpolation_limit_is_estimated():
    payload = _payload()
    payload["observations"] = [
        {"observed_at": "2026-10-10T10:00:00Z", "temperature_c": 4.0},
        {"observed_at": "2026-10-10T10:15:00Z", "temperature_c": None},
        {"observed_at": "2026-10-10T10:30:00Z", "temperature_c": 8.0},
    ]

    result = reconstruct_telemetry(TelemetryReconstructionRequest(**payload))

    assert result.observations[1].source == "estimated"
    assert result.observations[1].temperature_c == 6.0
    assert result.missing_intervals[0].bounded_by_actual_readings is True
    assert result.missing_intervals[0].interpolation_performed is True


def test_gap_above_interpolation_limit_remains_unbounded_missing():
    payload = _payload()
    payload["observations"] = [
        {"observed_at": "2026-10-10T10:00:00Z", "temperature_c": 4.0},
        {"observed_at": "2026-10-10T10:15:00Z", "temperature_c": None},
        {"observed_at": "2026-10-10T10:31:00Z", "temperature_c": 8.0},
    ]

    result = reconstruct_telemetry(TelemetryReconstructionRequest(**payload))

    assert result.observations[1].source == "missing_unbounded"
    assert result.observations[1].temperature_c is None
    assert result.missing_intervals[0].bounded_by_actual_readings is True
    assert result.missing_intervals[0].interpolation_performed is False
    assert result.evidence_quality == "limited"


def test_what_if_interpolation_cap_changes_reconstruction_within_allowed_range():
    payload = _payload()
    payload["observations"] = [
        {"observed_at": "2026-10-10T10:00:00Z", "temperature_c": 4.0},
        {"observed_at": "2026-10-10T10:15:00Z", "temperature_c": None},
        {"observed_at": "2026-10-10T10:40:00Z", "temperature_c": 8.0},
    ]

    limited = reconstruct_telemetry(TelemetryReconstructionRequest(**payload))
    payload["max_interpolation_gap_minutes"] = 40
    expanded = reconstruct_telemetry(TelemetryReconstructionRequest(**payload))

    assert limited.observations[1].source == "missing_unbounded"
    assert expanded.observations[1].source == "estimated"


def test_what_if_interpolation_cap_rejects_values_outside_10_to_60():
    payload = _payload()
    payload["max_interpolation_gap_minutes"] = 61

    with pytest.raises(ValueError):
        TelemetryReconstructionRequest(**payload)


def test_irregular_sampling_uses_observation_timestamps_for_interpolation():
    payload = _payload()
    payload["observations"] = [
        {"observed_at": "2026-10-10T10:00:00Z", "temperature_c": 4.0},
        {"observed_at": "2026-10-10T10:05:00Z", "temperature_c": None},
        {"observed_at": "2026-10-10T10:20:00Z", "temperature_c": 10.0},
    ]

    result = reconstruct_telemetry(TelemetryReconstructionRequest(**payload))

    assert result.observations[1].temperature_c == 5.5
    assert result.excursion_duration_minutes == 6.67
    assert result.exposure_degree_minutes == 6.67


def test_temperature_equal_to_threshold_is_not_counted_as_excursion():
    payload = _payload()
    payload["observations"] = [
        {"observed_at": "2026-10-10T10:00:00Z", "temperature_c": 8.0},
        {"observed_at": "2026-10-10T10:10:00Z", "temperature_c": 8.0},
    ]

    result = reconstruct_telemetry(TelemetryReconstructionRequest(**payload))

    assert result.excursion_duration_minutes == 0.0
    assert result.exposure_degree_minutes == 0.0


def test_exposure_uncertainty_range_widens_with_gap_duration():
    narrow = _payload()
    narrow["observations"] = [
        {"observed_at": "2026-10-10T10:00:00Z", "temperature_c": 6.0},
        {"observed_at": "2026-10-10T10:05:00Z", "temperature_c": None},
        {"observed_at": "2026-10-10T10:10:00Z", "temperature_c": 10.0},
    ]
    wide = _payload()
    wide["observations"] = [
        {"observed_at": "2026-10-10T10:00:00Z", "temperature_c": 6.0},
        {"observed_at": "2026-10-10T10:15:00Z", "temperature_c": None},
        {"observed_at": "2026-10-10T10:30:00Z", "temperature_c": 10.0},
    ]

    narrow_result = reconstruct_telemetry(TelemetryReconstructionRequest(**narrow))
    wide_result = reconstruct_telemetry(TelemetryReconstructionRequest(**wide))
    narrow_width = (
        narrow_result.exposure_duration_upper_bound_minutes
        - narrow_result.exposure_duration_lower_bound_minutes
    )
    wide_width = (
        wide_result.exposure_duration_upper_bound_minutes
        - wide_result.exposure_duration_lower_bound_minutes
    )

    assert wide_width > narrow_width


def test_empty_and_single_point_inputs_are_supported():
    empty = _payload()
    empty["observations"] = []
    single = _payload()
    single["observations"] = [
        {"observed_at": "2026-10-10T10:00:00Z", "temperature_c": 8.0},
    ]

    empty_result = reconstruct_telemetry(TelemetryReconstructionRequest(**empty))
    single_result = reconstruct_telemetry(TelemetryReconstructionRequest(**single))

    assert empty_result.observations == []
    assert empty_result.max_observed_temperature_c is None
    assert single_result.observations[0].source == "actual"
    assert single_result.max_observed_temperature_c == 8.0
    assert single_result.exposure_duration_upper_bound_minutes == 0.0


def test_reconstruction_api_returns_separated_observations_and_exposure_range():
    response = TestClient(app).post(
        "/api/v1/incidents/reconstruct-telemetry",
        json=_payload(),
    )

    assert response.status_code == 200
    result = response.json()
    assert [point["source"] for point in result["observations"]] == [
        "actual",
        "estimated",
        "actual",
    ]
    assert result["excursion_duration_minutes"] == 10.0
    assert result["exposure_duration_lower_bound_minutes"] == 0.0
    assert result["exposure_duration_upper_bound_minutes"] == 20.0
    assert result["max_observed_temperature_c"] == 10.0
