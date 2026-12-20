import { describe, it, expect } from 'vitest';
import { evaluateColdChainPolicy } from '../utils/policyEngine';
import { Incident, Receiver } from '../types';
import { INITIAL_INCIDENTS, INITIAL_RECEIVERS } from '../data/mockData';

describe('ColdChain Policy Engine', () => {
  const baseIncident: Incident = INITIAL_INCIDENTS.find((i) => i.incident_id === 'INC-WINTER-A') || INITIAL_INCIDENTS[0];
  const validReceiver: Receiver = INITIAL_RECEIVERS.find((receiver) => receiver.receiver_id === 'FAC-AURORA') || INITIAL_RECEIVERS[1];

  it('passes all critical safety checks when receiver is compatible and has sufficient capacity', () => {
    const assessment = evaluateColdChainPolicy(baseIncident, validReceiver);
    expect(assessment.is_safe).toBe(true);
    expect(assessment.is_hard_blocked).toBe(false);
    expect(assessment.hard_block_reasons).toHaveLength(0);
  });

  it('triggers a hard block when receiver capacity is insufficient for cargo mass', () => {
    const smallReceiver: Receiver = {
      ...validReceiver,
      available_capacity_kg: 100,
    };
    const assessment = evaluateColdChainPolicy(baseIncident, smallReceiver);
    expect(assessment.is_safe).toBe(false);
    expect(assessment.is_hard_blocked).toBe(true);
    expect(assessment.hard_block_reasons.some((r) => r.includes('Capacity Exceeded'))).toBe(true);
  });

  it('triggers a hard block when cargo type is not certified by receiver', () => {
    const incompatibleReceiver: Receiver = {
      ...validReceiver,
      compatible_cargo_types: ['Holiday desserts'],
    };
    const assessment = evaluateColdChainPolicy(baseIncident, incompatibleReceiver);
    expect(assessment.is_hard_blocked).toBe(true);
    expect(assessment.hard_block_reasons.some((r) => r.includes('Incompatible Cargo Type'))).toBe(true);
  });

  it('triggers a hard block when receiver temperature envelope does not cover required limits', () => {
    const warmReceiver: Receiver = {
      ...validReceiver,
      temp_range_min: -20.0,
      temp_range_max: 5.0,
    };
    const assessment = evaluateColdChainPolicy(baseIncident, warmReceiver);
    expect(assessment.is_hard_blocked).toBe(true);
    expect(assessment.hard_block_reasons.some((r) => r.includes('Temperature Envelope Mismatch'))).toBe(true);
  });

  it('triggers a hard block when receiver cooling plant has failed', () => {
    const failedCoolingReceiver: Receiver = {
      ...validReceiver,
      cooling_status: 'failed',
    };
    const assessment = evaluateColdChainPolicy(baseIncident, failedCoolingReceiver);
    expect(assessment.is_hard_blocked).toBe(true);
    expect(assessment.hard_block_reasons.some((r) => r.includes('Cooling Failure'))).toBe(true);
  });

  it('enforces travel time buffer against spoilage deadline', () => {
    const farReceiver: Receiver = {
      ...validReceiver,
      travel_time_min: 400,
    };
    const assessment = evaluateColdChainPolicy(baseIncident, farReceiver);
    expect(assessment.is_hard_blocked).toBe(true);
    expect(assessment.hard_block_reasons.some((r) => r.includes('Thermal Deadline Infeasible'))).toBe(true);
  });

  it('passes telemetry exposure bounds as review context without changing policy blocks', () => {
    const reviewedIncident: Incident = {
      ...baseIncident,
      telemetry_review: {
        exposure_duration_minutes: 10,
        exposure_lower_bound_minutes: 5,
        exposure_upper_bound_minutes: 20,
        evidence_quality: 'moderate',
        max_observed_temperature_c: 9,
        data_completeness_pct: 75,
      },
    };

    const baseline = evaluateColdChainPolicy(baseIncident, validReceiver);
    const reviewed = evaluateColdChainPolicy(reviewedIncident, validReceiver);
    const telemetryRule = reviewed.rule_evaluations.find((rule) => rule.rule_id === 'POL-TEL-007');

    expect(telemetryRule?.measured_value).toBe('5–20 min');
    expect(reviewed.is_hard_blocked).toBe(baseline.is_hard_blocked);
  });
});
