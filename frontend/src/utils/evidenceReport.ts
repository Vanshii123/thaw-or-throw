import {
  ApprovalRequest,
  Assignment,
  AuditEvent,
  Incident,
  Receiver,
  SyntheticFailureScenario,
  TelemetryReconstructionResult,
} from '../types';
import { evaluateColdChainPolicy } from './policyEngine';
import { getOperationalReviewPriority } from './shipmentReview';

export interface EvidenceCaseContext {
  activeIncident: Incident;
  affectedShipments: Incident[];
  telemetryReconstructions: Record<string, TelemetryReconstructionResult>;
  originalObservationsByShipment: Record<string, SyntheticFailureScenario['observations_by_shipment'][string]>;
  receivers: Receiver[];
  approvals: ApprovalRequest[];
  assignments: Assignment[];
  scenario: SyntheticFailureScenario | null;
}

export function createEvidenceReport(
  events: AuditEvent[],
  filters: { event_type: string; search: string },
  generatedAt = new Date().toISOString(),
  caseContext?: EvidenceCaseContext
) {
  const eventReconstructions = events.flatMap((event) => {
    const records = event.details?.telemetry_reconstructions;
    return Array.isArray(records) ? records : [];
  });
  const telemetryReconstructions = caseContext
    ? Object.entries(caseContext.telemetryReconstructions).map(([incidentId, result]) => ({
      incident_id: incidentId,
      original_actual_readings: caseContext.originalObservationsByShipment[
        caseContext.affectedShipments.find((shipment) => shipment.incident_id === incidentId)?.shipment_id ?? incidentId
      ]
        ?.filter((point) => point.source === 'actual')
        .map((point) => ({ ...point, label: 'ACTUAL' })) || [],
      missing_intervals: result.missing_intervals,
      estimated_values: result.observations
        .filter((point) => point.source === 'estimated')
        .map((point) => ({ ...point, label: 'ESTIMATED' })),
      unbounded_missing_values: result.observations
        .filter((point) => point.source === 'missing_unbounded')
        .map((point) => ({ ...point, label: 'UNBOUNDED MISSING' })),
      exposure_range_minutes: {
        lower: result.exposure_duration_lower_bound_minutes,
        upper: result.exposure_duration_upper_bound_minutes,
      },
      evidence_quality: result.evidence_quality,
      disclosure: result.disclosure,
    }))
    : eventReconstructions;
  const policyEvaluations = caseContext?.receivers.map((receiver) => {
    const policy = evaluateColdChainPolicy(caseContext.activeIncident, receiver);
    return {
      receiver_id: receiver.receiver_id,
      facility: receiver.name,
      distance_km: receiver.distance_km,
      transit_minutes: receiver.travel_time_min,
      available_capacity_kg: receiver.available_capacity_kg,
      selected: caseContext.approvals[0]?.proposed_receiver_id === receiver.receiver_id,
      status: policy.is_hard_blocked ? 'POLICY_BLOCKED' : 'COMPATIBLE',
      rejection_reasons: policy.hard_block_reasons,
    };
  }) || [];

  const activeEventIds = new Set(caseContext?.affectedShipments.map((shipment) => shipment.incident_id) || []);
  const caseEvents = caseContext
    ? events.filter((event) => Boolean(event.incident_id && activeEventIds.has(event.incident_id)))
    : events;
  const activeApproval = caseContext?.approvals[0];
  const activeAssignment = caseContext?.assignments.find(
    (assignment) => assignment.incident_id === caseContext.activeIncident.incident_id
  );

  return {
    product: 'THAW OR THROW?',
    generated_at: generatedAt,
    disclosure: {
      synthetic_data: 'SYNTHETIC DEMO. Scenario telemetry, facilities, and events are fictional.',
      product_disposition: 'This report is not a product disposition or safety verdict.',
    },
    filters,
    incident_summary: caseContext ? {
      incident_id: caseContext.scenario?.incident_id ?? caseContext.activeIncident.incident_id,
      title: caseContext.activeIncident.title,
      active_shipment_id: caseContext.activeIncident.shipment_id ?? null,
      asset: caseContext.scenario?.asset.name ?? caseContext.activeIncident.location,
      scenario: caseContext.scenario?.scenario_name ?? caseContext.activeIncident.title,
      synthetic: true,
    } : null,
    telemetry_reconstructions: telemetryReconstructions,
    affected_shipments: caseContext?.affectedShipments.map((shipment) => {
      const result = caseContext.telemetryReconstructions[shipment.incident_id];
      return {
        incident_id: shipment.incident_id,
        product: shipment.cargo.cargo_type,
        priority: getOperationalReviewPriority(shipment),
        exposure_range_minutes: result ? {
          lower: result.exposure_duration_lower_bound_minutes,
          upper: result.exposure_duration_upper_bound_minutes,
        } : null,
        max_observed_temperature_c: result?.max_observed_temperature_c ?? null,
        evidence_quality: result?.evidence_quality ?? 'not_assessed',
        data_completeness_pct: shipment.telemetry_review?.data_completeness_pct ?? null,
      };
    }) || [],
    facility_evaluations: policyEvaluations,
    recovery_plan: activeApproval ? {
      approval_id: activeApproval.approval_id,
      proposed_receiver_id: activeApproval.proposed_receiver_id,
      status: activeApproval.status,
      policy_assessment: activeApproval.policy_assessment,
      assignment_id: activeApproval.assignment_id,
    } : null,
    approval_dispatch_receive_history: caseContext ? {
      approvals: caseContext.approvals,
      assignments: caseContext.assignments,
      audit_events: caseEvents,
    } : [],
    final_status: caseContext ? {
      incident: caseContext.activeIncident.status,
      assignment: activeAssignment?.status ?? 'not_started',
    } : null,
    events: caseEvents,
  };
}

export function createEvidencePdf(report: ReturnType<typeof createEvidenceReport>): string {
  const ascii = JSON.stringify(report, null, 2)
    .replace(/[^\x20-\x7E]/g, '?')
    .split('\n')
    .flatMap((line) => line.match(/.{1,94}/g) || ['']);
  const pages: string[][] = [];
  for (let index = 0; index < ascii.length; index += 52) pages.push(ascii.slice(index, index + 52));
  const objects: string[] = [];
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  const pageRefs = pages.map((_, index) => `${4 + index * 2} 0 R`).join(' ');
  objects[2] = `<< /Type /Pages /Kids [${pageRefs}] /Count ${pages.length} >>`;
  pages.forEach((lines, index) => {
    const pageObject = 4 + index * 2;
    const contentObject = pageObject + 1;
    const text = [
      'BT',
      '/F1 8 Tf',
      '42 790 Td',
      '11 TL',
      ...lines.map((line) => `(${line.replace(/[\\()]/g, '\\$&')}) Tj T*`),
      'ET',
    ].join('\n');
    objects[pageObject] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObject} 0 R >>`;
    objects[contentObject] = `<< /Length ${text.length} >>\nstream\n${text}\nendstream`;
  });
  let document = '%PDF-1.4\n';
  const offsets = [0];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = document.length;
    document += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefOffset = document.length;
  document += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) {
    document += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  document += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return document;
}
