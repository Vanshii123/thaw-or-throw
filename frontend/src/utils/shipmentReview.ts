import { Incident } from '../types';

export function getOperationalReviewPriority(incident: Incident): 'CRITICAL' | 'HIGH' | 'MODERATE' | 'UNDER REVIEW' {
  const telemetry = incident.telemetry_review;
  if (!telemetry || telemetry.evidence_quality === 'limited') return 'UNDER REVIEW';
  if (
    telemetry.exposure_lower_bound_minutes > 0
    || (telemetry.max_observed_temperature_c !== null
      && telemetry.max_observed_temperature_c > incident.cargo.safe_temperature_max)
  ) {
    return 'CRITICAL';
  }
  if (telemetry.exposure_upper_bound_minutes > 0) return 'HIGH';
  return 'MODERATE';
}
