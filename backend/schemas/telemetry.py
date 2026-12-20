"""Telemetry reconstruction contracts for the local synthetic demonstration."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class TemperatureObservation(BaseModel):
    observed_at: datetime
    temperature_c: float | None = Field(default=None, ge=-100, le=150)

    @field_validator("observed_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise ValueError("observed_at must be timezone-aware")
        return value


class TelemetryReconstructionRequest(BaseModel):
    incident_id: str = Field(min_length=1)
    safe_temperature_max_c: float
    max_interpolation_gap_minutes: float = Field(default=30.0, ge=10.0, le=60.0)
    observations: list[TemperatureObservation] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_order(self) -> "TelemetryReconstructionRequest":
        timestamps = [item.observed_at for item in self.observations]
        if timestamps != sorted(timestamps) or len(set(timestamps)) != len(timestamps):
            raise ValueError("observations must be strictly chronological")
        return self


class ReconstructedObservation(BaseModel):
    observed_at: datetime
    temperature_c: float | None
    source: Literal["actual", "estimated", "missing_unbounded"]
    estimate_method: str | None = None


class MissingTelemetryInterval(BaseModel):
    start_at: datetime
    end_at: datetime
    duration_minutes: float
    estimated_observation_count: int
    bounded_by_actual_readings: bool
    interpolation_performed: bool


class TelemetryReconstructionResult(BaseModel):
    incident_id: str
    observations: list[ReconstructedObservation]
    missing_intervals: list[MissingTelemetryInterval]
    excursion_duration_minutes: float
    exposure_duration_lower_bound_minutes: float
    exposure_duration_upper_bound_minutes: float
    exposure_degree_minutes: float
    uncertainty_minutes: float
    max_observed_temperature_c: float | None
    evidence_quality: Literal["high", "moderate", "limited"]
    disclosure: str
