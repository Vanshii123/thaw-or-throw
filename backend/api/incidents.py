"""Incident-investigation endpoints kept independent of recovery workflow APIs."""
from fastapi import APIRouter

from backend.schemas.telemetry import TelemetryReconstructionRequest, TelemetryReconstructionResult
from backend.services.telemetry_reconstruction import reconstruct_telemetry

router = APIRouter(prefix="/incidents", tags=["incident-investigation"])


@router.post("/reconstruct-telemetry", response_model=TelemetryReconstructionResult)
async def reconstruct_incident_telemetry(payload: TelemetryReconstructionRequest) -> TelemetryReconstructionResult:
    """Identify synthetic telemetry gaps and calculate explicitly estimated exposure."""
    return reconstruct_telemetry(payload)
