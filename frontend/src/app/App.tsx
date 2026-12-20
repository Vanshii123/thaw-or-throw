import React, { useEffect, useState } from 'react';
import {
  Incident,
  Receiver,
  Assignment,
  ApprovalRequest,
  AuditEvent,
  DataSourceMode,
  TelemetryReconstructionResult,
  SyntheticAssetOption,
  SyntheticFailureScenario,
} from '../types';
import {
  INITIAL_INCIDENTS,
  INITIAL_RECEIVERS,
  INITIAL_ASSIGNMENTS,
  INITIAL_APPROVALS,
  INITIAL_AUDIT_EVENTS,
  SYNTHETIC_ASSETS,
} from '../data/mockData';
import { generateSyntheticTelemetry, SYNTHETIC_SCENARIO_SEED } from '../utils/syntheticTelemetry';
import { Header } from '../components/layout/Header';
import { ActiveTab } from '../components/layout/Navigation';
import { Sidebar } from '../components/layout/Sidebar';
import { ReliabilityBanner, ErrorState } from '../components/common/ReliabilityView';
import { OperatorDashboard } from '../components/dashboard/OperatorDashboard';
import { IncidentDetailView } from '../components/incidents/IncidentDetailView';
import { ReceiverDirectoryView } from '../components/receivers/ReceiverDirectoryView';
import { AllocationComparisonView } from '../components/allocation/AllocationComparisonView';
import { ApprovalDetailView } from '../components/approvals/ApprovalDetailView';
import { DriverMobilePortal } from '../components/driver/DriverMobilePortal';
import { ReceiverIntakePortal } from '../components/receiver-portal/ReceiverIntakePortal';
import { AuditTimelineView } from '../components/audit/AuditTimelineView';
import { AwsLiveTraceView } from '../components/audit/AwsLiveTraceView';
import { ArchitectureOverviewView } from '../components/audit/ArchitectureOverviewView';
import { PolicyBlockDetailView } from '../components/policy/PolicyBlockDetailView';
import { ActionMatrixView } from '../components/common/ActionMatrixView';
import { evaluateColdChainPolicy } from '../utils/policyEngine';
import { CaseBar } from '../components/layout/CaseBar';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

function isTelemetryReconstructionResult(
  value: unknown,
  incidentId: string
): value is TelemetryReconstructionResult {
  if (typeof value !== 'object' || value === null) return false;
  const result = value as Record<string, unknown>;
  const observationsAreValid = Array.isArray(result.observations) && result.observations.every((item) => {
    if (typeof item !== 'object' || item === null) return false;
    const point = item as Record<string, unknown>;
    return typeof point.observed_at === 'string'
      && (typeof point.temperature_c === 'number' || point.temperature_c === null)
      && ['actual', 'estimated', 'missing_unbounded'].includes(String(point.source));
  });
  const numericFields = [
    result.excursion_duration_minutes,
    result.exposure_duration_lower_bound_minutes,
    result.exposure_duration_upper_bound_minutes,
    result.exposure_degree_minutes,
    result.uncertainty_minutes,
  ];

  return result.incident_id === incidentId
    && observationsAreValid
    && Array.isArray(result.missing_intervals)
    && numericFields.every((field) => typeof field === 'number' && Number.isFinite(field))
    && (result.max_observed_temperature_c === null || typeof result.max_observed_temperature_c === 'number')
    && ['high', 'moderate', 'limited'].includes(String(result.evidence_quality))
    && typeof result.disclosure === 'string';
}

export const App: React.FC = () => {
  // App Domain State
  const [incidents, setIncidents] = useState<Incident[]>(INITIAL_INCIDENTS);
  const [receivers, setReceivers] = useState<Receiver[]>(INITIAL_RECEIVERS);
  const [assignments, setAssignments] = useState<Assignment[]>(INITIAL_ASSIGNMENTS);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>(INITIAL_APPROVALS);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>(INITIAL_AUDIT_EVENTS);
  const [telemetryResults, setTelemetryResults] = useState<Record<string, TelemetryReconstructionResult>>({});
  const [syntheticFailure, setSyntheticFailure] = useState<SyntheticFailureScenario | null>(null);

  // Navigation State
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>('INC-WINTER-A');
  const [selectedBlockedReceiverId, setSelectedBlockedReceiverId] = useState<string>('FAC-PINEGLASS');
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>('ASN-WINTER-A');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isReplayMode, setIsReplayMode] = useState<boolean>(false);
  const [isMlOffline, setIsMlOffline] = useState<boolean>(false);

  // Reliability & Simulation State
  const [dataSource, setDataSource] = useState<DataSourceMode>('demo');
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [isStale, setIsStale] = useState<boolean>(false);
  const [simulatedError, setSimulatedError] = useState<string | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<string>(new Date().toLocaleTimeString());
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isReconstructingTelemetry, setIsReconstructingTelemetry] = useState<boolean>(false);
  const [telemetryReconstructionError, setTelemetryReconstructionError] = useState<string | null>(null);
  const [maxInterpolationGapMinutes, setMaxInterpolationGapMinutes] = useState<number>(30);
  const [recoveryInitiatedIncidentId, setRecoveryInitiatedIncidentId] = useState<string | null>(null);
  const [triagedIncidentIds, setTriagedIncidentIds] = useState<string[]>([]);
  const [evidenceViewedIncidentIds, setEvidenceViewedIncidentIds] = useState<string[]>([]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const addAuditEvent = (
    eventType: string,
    action: string,
    entityRef: string,
    description: string,
    outcome: 'success' | 'failure' | 'blocked' = 'success',
    incidentId?: string,
    details?: Record<string, unknown>
  ) => {
    const newEvent: AuditEvent = {
      event_id: `EVT-AUD-${Date.now().toString().slice(-4)}`,
      event_type: eventType,
      occurred_at: new Date().toISOString(),
      schema_version: '1.0.0',
      incident_id: incidentId || selectedIncidentId,
      correlation_id: `CORR-${Math.floor(Math.random() * 9000 + 1000)}`,
      idempotency_key: `IDEM-${Date.now()}`,
      actor: 'Operator:ActiveSession',
      action,
      entity_reference: entityRef,
      description,
      source: 'simulated_local',
      outcome,
      details,
    };
    setAuditEvents((prev) => [newEvent, ...prev]);
  };

  // Helper selectors
  const activeIncident = incidents.find((i) => i.incident_id === selectedIncidentId) || incidents[0];
  const activeApproval = approvals[0] || INITIAL_APPROVALS[0];
  const activeReceiver = receivers.find((r) => r.receiver_id === activeApproval.proposed_receiver_id) || receivers[0];
  const blockedReceiver = receivers.find((r) => r.receiver_id === selectedBlockedReceiverId) || receivers[0];
  const activeAssignment = assignments.find((a) => a.assignment_id === selectedAssignmentId) || assignments[0];

  useEffect(() => {
    if (activeTab === 'allocation' && telemetryResults[activeIncident.incident_id]) {
      setTriagedIncidentIds((ids) => ids.includes(activeIncident.incident_id) ? ids : [...ids, activeIncident.incident_id]);
    }
    if (activeTab === 'audit' && syntheticFailure) {
      setEvidenceViewedIncidentIds((ids) => ids.includes(activeIncident.incident_id) ? ids : [...ids, activeIncident.incident_id]);
    }
  }, [activeTab, activeIncident.incident_id, telemetryResults, syntheticFailure]);

  // Action handlers
  const handleSelectReceiverForIncident = (incidentId: string) => {
    setSelectedIncidentId(incidentId);
    setActiveTab('receivers');
  };

  const handleTriggerSimulatedPowerFailure = (asset: SyntheticAssetOption, startedAt: string) => {
    const parsedStart = new Date(startedAt);
    if (!Number.isFinite(parsedStart.getTime())) {
      showToast('Choose a valid incident start time.');
      return;
    }

    const linkedIncidents = asset.shipment_ids.map((shipmentId) => (
      incidents.find((incident) => incident.shipment_id === shipmentId)
    ));
    const validLinkedIncidents = linkedIncidents.filter((incident): incident is Incident => incident !== undefined);
    if (validLinkedIncidents.length !== asset.shipment_ids.length) {
      showToast('The selected asset has an invalid shipment link.');
      return;
    }

    const startedAtIso = parsedStart.toISOString();
    const observationsByShipment = Object.fromEntries(
      validLinkedIncidents.map((incident, profileIndex) => ([
        incident.shipment_id ?? incident.incident_id,
        generateSyntheticTelemetry(incident, startedAtIso, profileIndex + 3),
      ]))
    );
    const scenario: SyntheticFailureScenario = {
      incident_id: 'INC-WINTER-01',
      scenario_name: 'Winter Storm Power Outage - holiday delivery rush',
      asset,
      failed_asset_ids: ['HUB-NORTHWIND-01', 'TRK-204'],
      started_at: startedAtIso,
      seed: SYNTHETIC_SCENARIO_SEED,
      shipment_ids: asset.shipment_ids,
      observations_by_shipment: observationsByShipment,
    };

    setSyntheticFailure(scenario);
    setAuditEvents([...INITIAL_AUDIT_EVENTS]);
    setTelemetryResults({});
    setMaxInterpolationGapMinutes(30);
    setTriagedIncidentIds([]);
    setEvidenceViewedIncidentIds([]);
    setAssignments([...INITIAL_ASSIGNMENTS]);
    setApprovals([...INITIAL_APPROVALS]);
    setReceivers([...INITIAL_RECEIVERS]);
    setSelectedAssignmentId('ASN-WINTER-A');
    setTelemetryReconstructionError(null);
    setRecoveryInitiatedIncidentId(null);
    setSelectedIncidentId(validLinkedIncidents[0].incident_id);
    setActiveTab('incidents');
    setIncidents((previous) => previous.map((incident) => (
      asset.shipment_ids.includes(incident.shipment_id ?? '')
        ? {
          ...incident,
          title: scenario.scenario_name,
          severity: 'critical',
          detected_at: startedAtIso,
          power_failure_type: 'winter_storm_power_outage',
          power_state: 'failed',
          cooling_status: 'failed',
          backup_runtime_min: 0,
          runtime_last_updated: startedAtIso,
          status: 'evaluating',
          telemetry_review: undefined,
        }
        : incident
    )));
    addAuditEvent(
      'SIMULATED_POWER_FAILURE',
      'TRIGGER_SYNTHETIC_INCIDENT',
      scenario.incident_id,
      `SYNTHETIC DEMO: ${scenario.scenario_name} at ${asset.name}; TRK-204 and ${asset.shipment_ids.length} linked shipments; fixed seed ${scenario.seed}.`,
      'success',
      validLinkedIncidents[0].incident_id
    );
    showToast(`Synthetic winter-storm outage created at ${asset.name}.`);
  };

  const handleInvestigateIncident = async (interpolationCapMinutes = maxInterpolationGapMinutes) => {
    if (!syntheticFailure || !syntheticFailure.shipment_ids.includes(activeIncident.shipment_id ?? '')) {
      setTelemetryReconstructionError('Trigger a simulated power failure before investigating this incident.');
      return;
    }

    setIsReconstructingTelemetry(true);
    setTelemetryReconstructionError(null);
    try {
      const results = await Promise.all(syntheticFailure.shipment_ids.map(async (shipmentId) => {
        const shipment = incidents.find((item) => item.shipment_id === shipmentId);
        const observations = syntheticFailure.observations_by_shipment[shipmentId];
        if (!shipment || !observations) {
          throw new Error(`Synthetic scenario is missing shipment data for ${shipmentId}.`);
        }

        const response = await fetch(`${API_BASE_URL}/api/v1/incidents/reconstruct-telemetry`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            incident_id: shipment.incident_id,
            safe_temperature_max_c: shipment.cargo.safe_temperature_max,
            max_interpolation_gap_minutes: interpolationCapMinutes,
            observations,
          }),
        });
        if (!response.ok) {
          throw new Error(`Telemetry reconstruction failed for ${shipmentId} (${response.status} ${response.statusText}).`);
        }

        const responseBody: unknown = await response.json();
        if (!isTelemetryReconstructionResult(responseBody, shipment.incident_id)) {
          throw new Error(`Telemetry reconstruction returned an invalid response for ${shipment.incident_id}.`);
        }
        return {
          result: responseBody,
          dataCompletenessPct: Math.round(
            (observations.filter((point) => point.source === 'actual').length / observations.length) * 100
          ),
        };
      }));

      const resultsByShipment = Object.fromEntries(results.map(({ result }) => [result.incident_id, result]));
      const completenessByShipment = Object.fromEntries(results.map(({ result, dataCompletenessPct }) => [result.incident_id, dataCompletenessPct]));
      setTelemetryResults((previous) => ({ ...previous, ...resultsByShipment }));
      setIncidents((previous) => previous.map((incident) => {
        const result = resultsByShipment[incident.incident_id];
        if (!result) return incident;
        return {
          ...incident,
          telemetry_review: {
            exposure_duration_minutes: result.excursion_duration_minutes,
            exposure_lower_bound_minutes: result.exposure_duration_lower_bound_minutes,
            exposure_upper_bound_minutes: result.exposure_duration_upper_bound_minutes,
            evidence_quality: result.evidence_quality,
            max_observed_temperature_c: result.max_observed_temperature_c,
            data_completeness_pct: completenessByShipment[incident.incident_id],
          },
        };
      }));
      addAuditEvent(
        'TELEMETRY_RECONSTRUCTED',
        'INVESTIGATE_INCIDENT',
        syntheticFailure.incident_id,
        `Synthetic telemetry reconstructed for ${results.length} linked shipments.`,
        'success',
        activeIncident.incident_id,
        {
          synthetic: true,
          seed: syntheticFailure.seed,
          asset_id: syntheticFailure.asset.asset_id,
          telemetry_reconstructions: results.map(({ result }) => ({
            incident_id: result.incident_id,
            disclosure: result.disclosure,
            actual_readings: result.observations.filter((point) => point.source === 'actual'),
            estimated_readings: result.observations.filter((point) => point.source === 'estimated'),
            unbounded_missing_readings: result.observations.filter((point) => point.source === 'missing_unbounded'),
          })),
        }
      );
      showToast(`Telemetry reconstruction completed for ${results.length} linked shipments.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Telemetry reconstruction failed.';
      setTelemetryReconstructionError(message);
      addAuditEvent(
        'TELEMETRY_RECONSTRUCTED',
        'INVESTIGATE_INCIDENT',
        activeIncident.incident_id,
        message,
        'failure',
        activeIncident.incident_id
      );
    } finally {
      setIsReconstructingTelemetry(false);
    }
  };

  const handleFindRecoveryOptions = () => {
    setRecoveryInitiatedIncidentId(activeIncident.incident_id);
    addAuditEvent(
      'RECOVERY_INITIATED',
      'FIND_RECOVERY_OPTIONS',
      activeIncident.incident_id,
      'Opened the Recovery Planner for operational review.',
      'success',
      activeIncident.incident_id
    );
    setActiveTab('receivers');
  };

  const handleSelectReceiverProposal = (receiverId: string) => {
    if (isOffline) {
      showToast('⚠️ Action locked: System is in OFFLINE state.');
      return;
    }
    const targetReceiver = receivers.find((r) => r.receiver_id === receiverId);
    if (!targetReceiver) return;

    const policy = evaluateColdChainPolicy(activeIncident, targetReceiver);
    if (policy.is_hard_blocked) {
      setSelectedBlockedReceiverId(receiverId);
      setActiveTab('policy-block');
      addAuditEvent('POLICY_EVALUATION', 'BLOCK_PROPOSAL', receiverId, `Hard safety block triggered for ${activeIncident.incident_id}`, 'blocked', activeIncident.incident_id);
      return;
    }

    // Create or update pending approval
    const newApproval: ApprovalRequest = {
      approval_id: `APP-2026-${Math.floor(Math.random() * 900 + 100)}`,
      assignment_id: `ASN-${Math.floor(Math.random() * 9000 + 1000)}`,
      incident_id: activeIncident.incident_id,
      proposed_receiver_id: receiverId,
      status: 'pending',
      requester: 'Operator Decision Console',
      policy_assessment: policy,
    };

    setApprovals([newApproval, ...approvals]);
    addAuditEvent('PROPOSAL_DRAFTED', 'CREATE_APPROVAL_REQUEST', newApproval.approval_id, `Proposed recovery to ${targetReceiver.name}`, 'success', activeIncident.incident_id);
    setActiveTab('approvals');
    showToast(`Recovery proposal created for ${targetReceiver.name}. Routed to Approvals.`);
  };

  const handleInspectPolicyBlock = (receiverId: string) => {
    setSelectedBlockedReceiverId(receiverId);
    setActiveTab('policy-block');
  };

  const handleApproveProposal = (approvalId: string, approverName: string) => {
    if (isOffline) {
      showToast('⚠️ Cannot approve: System is currently offline.');
      return;
    }

    setApprovals((prev) =>
      prev.map((a) => (a.approval_id === approvalId ? { ...a, status: 'approved', approver: approverName } : a))
    );

    // Update assignment and incident status
    const matchingApproval = approvals.find((a) => a.approval_id === approvalId);
    if (matchingApproval) {
      setAssignments((prev) =>
        prev.map((asn) =>
          asn.assignment_id === matchingApproval.assignment_id || asn.incident_id === matchingApproval.incident_id
            ? { ...asn, status: 'approved' }
            : asn
        )
      );
      setIncidents((prev) =>
        prev.map((inc) =>
          inc.incident_id === matchingApproval.incident_id ? { ...inc, status: 'allocated' } : inc
        )
      );
      setSelectedAssignmentId(matchingApproval.assignment_id);
    }

    addAuditEvent(
      'APPROVAL_GRANTED',
      'AUTHORIZE_RECOVERY_DISPATCH',
      approvalId,
      `Authorized recovery dispatch to ${activeReceiver.name}. Assigned to Driver.`,
      'success',
      activeIncident.incident_id
    );

    showToast(`✅ Approval Granted by ${approverName}. Assignment sent to Driver.`);
    setActiveTab('approvals');
  };

  const handleRejectProposal = (approvalId: string, reason: string) => {
    setApprovals((prev) =>
      prev.map((a) => (a.approval_id === approvalId ? { ...a, status: 'rejected', comments: reason } : a))
    );

    addAuditEvent(
      'APPROVAL_REJECTED',
      'REJECT_RECOVERY_DISPATCH',
      approvalId,
      `Proposal rejected. Rationale: ${reason}`,
      'failure',
      activeIncident.incident_id
    );

    showToast(`Proposal rejected. Logged to audit timeline.`);
    setActiveTab('audit');
  };

  const handleRequestReassessment = (approvalId: string) => {
    showToast(`Reassessment requested for ${approvalId}. Opening allocation comparison...`);
    setActiveTab('allocation');
  };

  // Driver actions
  const handleDriverAcknowledge = (assignmentId: string) => {
    setAssignments((prev) =>
      prev.map((a) => (a.assignment_id === assignmentId ? { ...a, status: 'acknowledged' } : a))
    );
    addAuditEvent('DRIVER_ACKNOWLEDGED', 'ACCEPT_JOB', assignmentId, 'Driver acknowledged emergency dispatch order.', 'success');
    showToast('Driver acknowledged job.');
  };

  const handleDriverDecline = (assignmentId: string, reason: string) => {
    setAssignments((prev) =>
      prev.map((a) => (a.assignment_id === assignmentId ? { ...a, status: 'declined', decline_reason: reason } : a))
    );
    addAuditEvent('DRIVER_DECLINED', 'DECLINE_JOB', assignmentId, `Driver declined. Reason: ${reason}`, 'failure');
    showToast('Driver declined job. Reassignment needed.');
  };

  const handleDriverProgress = (assignmentId: string, stage: 'departed' | 'halfway' | 'arriving' | 'arrived') => {
    const nextStatus = stage === 'arrived' ? 'arrived' : 'en_route';
    setAssignments((prev) =>
      prev.map((a) => (a.assignment_id === assignmentId ? { ...a, status: nextStatus, progress_stage: stage } : a))
    );
    addAuditEvent('DELIVERY_PROGRESS_UPDATED', `UPDATE_STAGE_${stage.toUpperCase()}`, assignmentId, `Driver progress updated: ${stage}`, 'success');
    showToast(`Driver stage updated: ${stage.toUpperCase()}`);
  };

  const handleDriverHandoff = (assignmentId: string, tempC: number, notes: string) => {
    setAssignments((prev) =>
      prev.map((a) =>
        a.assignment_id === assignmentId
          ? { ...a, status: 'handoff_submitted', handoff_notes: notes }
          : a
      )
    );
    addAuditEvent(
      'HANDOFF_SUBMITTED',
      'SUBMIT_DELIVERY_HANDOFF',
      assignmentId,
      `Driver completed handoff. Arrival temp: ${tempC}°C. Notes: ${notes}`,
      'success'
    );
    showToast('Handoff logged. Receiver intake is available in the Recovery Operations timeline.');
    setActiveTab('approvals');
  };

  // Receiver actions
  const handleReceiverAccept = (assignmentId: string, dockId: string, notes: string) => {
    setAssignments((prev) =>
      prev.map((a) => (a.assignment_id === assignmentId ? { ...a, status: 'completed' } : a))
    );
    setIncidents((prev) =>
      prev.map((i) => (i.incident_id === activeIncident.incident_id ? { ...i, status: 'delivered' } : i))
    );
    // Deduct receiver capacity
    setReceivers((prev) =>
      prev.map((r) =>
        r.receiver_id === activeReceiver.receiver_id
          ? { ...r, available_capacity_kg: Math.max(0, r.available_capacity_kg - activeIncident.cargo.cargo_kg) }
          : r
      )
    );
    addAuditEvent(
      'RECEIVER_ACCEPTED_DELIVERY',
      'INTAKE_CARGO_CONFIRMED',
      assignmentId,
      `Receiver accepted cargo at ${dockId}. Notes: ${notes}`,
      'success'
    );
    showToast('Cargo intake recorded. Final product disposition remains with qualified human review.');
    setActiveTab('audit');
  };

  const handleReceiverReject = (assignmentId: string, reason: string) => {
    setAssignments((prev) =>
      prev.map((a) => (a.assignment_id === assignmentId ? { ...a, status: 'rejected', receiver_rejection_reason: reason } : a))
    );
    addAuditEvent(
      'RECEIVER_REJECTED_DELIVERY',
      'INTAKE_REJECTED',
      assignmentId,
      `Receiver rejected cargo. Justification: ${reason}`,
      'failure'
    );
    showToast('Intake rejected. Alert raised for emergency contingency.');
    setActiveTab('audit');
  };

  // Refresh & simulation triggers
  const handleRefresh = () => {
    setIsStale(false);
    setSimulatedError(null);
    setLastSyncTime(new Date().toLocaleTimeString());
    addAuditEvent('TELEMETRY_REFRESHED', 'SYNC_STATE', 'FLEET_CACHE', 'Refreshed telemetry across all reefer units and vault monitors.', 'success');
    showToast('Telemetry refreshed.');
  };

  return (
    <div className="app-shell" style={{ backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      {/* Left Collapsible Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setSimulatedError(null);
        }}
        pendingApprovalsCount={approvals.filter((a) => a.status === 'pending').length}
        criticalIncidentsCount={incidents.filter((i) => i.severity === 'critical').length}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
      />

      <div className="main-content">
        {/* Global Header */}
        <Header
          dataSource={dataSource}
          isOffline={isOffline}
          isStale={isStale}
          onRefresh={handleRefresh}
          onToggleOffline={() => {
            setIsOffline(!isOffline);
            showToast(!isOffline ? 'Offline Mode Active' : 'Online Mode Restored');
          }}
          onToggleStale={() => {
            setIsStale(!isStale);
            showToast(!isStale ? 'Telemetry marked stale' : 'Telemetry restored to fresh');
          }}
          onToggleDataSource={() => {
            const next = dataSource === 'demo' ? 'live' : 'demo';
            setDataSource(next);
            showToast(next === 'live' ? 'Synthetic local workflow loaded.' : 'Synthetic local scenario loaded.');
          }}
          onToggleReplay={() => {
            setIsReplayMode(!isReplayMode);
            showToast(!isReplayMode ? 'Replay Mode: Loaded pre-recorded real run' : 'Exited Replay Mode');
          }}
          isReplayMode={isReplayMode}
        />

        {/* Fallback & ML Offline Alert Banner */}
        {isMlOffline && (
          <div
            style={{
              backgroundColor: 'rgba(245, 158, 11, 0.15)',
              borderBottom: '1px solid rgba(245, 158, 11, 0.4)',
              padding: '8px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.82rem',
              color: '#fef3c7',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="badge badge-warning">FALLBACK ACTIVE</span>
          <span><strong>Advisory model unavailable:</strong> deterministic thermal estimates remain available. Qualified human review is still required.</span>
            </div>
            <button
              onClick={() => setIsMlOffline(false)}
              style={{ color: '#fde68a', textDecoration: 'underline', fontSize: '0.75rem' }}
            >
              Dismiss
            </button>
          </div>
        )}

        <CaseBar
          incident={activeIncident}
          scenario={syntheticFailure}
          reconstruction={telemetryResults[activeIncident.incident_id] || null}
          assignment={activeAssignment}
          triageComplete={triagedIncidentIds.includes(activeIncident.incident_id)}
          recoveryPlanned={recoveryInitiatedIncidentId === activeIncident.incident_id}
          evidenceCaptured={evidenceViewedIncidentIds.includes(activeIncident.incident_id)}
        />

        {/* Main Content Area */}
        <main id="main-content-target" className="container" style={{ flex: 1, padding: '24px' }}>
        {/* Toast Notification */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            style={{
              position: 'fixed',
              bottom: '24px',
              right: '24px',
              zIndex: 100,
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              padding: '12px 20px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-focus)',
              boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)',
              fontWeight: 600,
              fontSize: '0.9rem',
            }}
          >
            {toastMessage}
          </div>
        )}

        {/* Reliability Banner (Stale / Offline Notices) */}
        <ReliabilityBanner
          isStale={isStale}
          isOffline={isOffline}
          lastUpdated={lastSyncTime}
          onRefresh={handleRefresh}
          onReconnect={() => setIsOffline(false)}
        />

        {/* Simulated Failure State for Journey E Testing */}
        {simulatedError ? (
          <ErrorState
            title="Telemetry Service Unreachable"
            message={simulatedError}
            onRetry={() => {
              setSimulatedError(null);
              showToast('Service recovered. Normal operations restored.');
            }}
          />
        ) : (
          <>
            {/* View Switching */}
            <div key={activeTab} className="page-transition">
            {activeTab === 'dashboard' && (
              <div id="storm-watch">
                  <OperatorDashboard
                    incidents={incidents}
                    pendingApprovals={approvals.filter((approval) => approval.status === 'pending').length}
                    activeIncident={activeIncident}
                    scenarioActive={Boolean(syntheticFailure)}
                    reconstruction={telemetryResults[activeIncident.incident_id] || null}
                    onSimulateFailure={() => {
                      const hub = SYNTHETIC_ASSETS.find((asset) => asset.asset_id === 'HUB-NORTHWIND-01');
                      if (hub) {
                        handleTriggerSimulatedPowerFailure(hub, new Date().toISOString());
                        setActiveTab('dashboard');
                      }
                    }}
                    onInvestigate={() => {
                      setActiveTab('incidents');
                      void handleInvestigateIncident();
                    }}
                  />
              </div>
            )}

            {activeTab === 'incidents' && (
              <IncidentDetailView
                incident={activeIncident}
                assets={SYNTHETIC_ASSETS}
                syntheticFailure={syntheticFailure}
                linkedShipments={syntheticFailure
                  ? incidents.filter((incident) => syntheticFailure.shipment_ids.includes(incident.shipment_id ?? ''))
                  : []}
                onTriggerSimulatedPowerFailure={handleTriggerSimulatedPowerFailure}
                onBack={() => setActiveTab('dashboard')}
                onSelectReceiverForIncident={handleSelectReceiverForIncident}
                onCompareAllocation={() => setActiveTab('allocation')}
                onInvestigateIncident={handleInvestigateIncident}
                onFindRecoveryOptions={handleFindRecoveryOptions}
                telemetryResult={telemetryResults[activeIncident.incident_id] || null}
                maxInterpolationGapMinutes={maxInterpolationGapMinutes}
                onInterpolationCapChange={(minutes) => {
                  setMaxInterpolationGapMinutes(minutes);
                  void handleInvestigateIncident(minutes);
                }}
                isReconstructing={isReconstructingTelemetry}
                reconstructionError={telemetryReconstructionError}
                recoveryInitiated={recoveryInitiatedIncidentId === activeIncident.incident_id}
              />
            )}

            {activeTab === 'receivers' && (
              <ReceiverDirectoryView
                receivers={receivers}
                activeIncident={activeIncident}
                selectedReceiverId={activeApproval.proposed_receiver_id}
                onSelectReceiverProposal={handleSelectReceiverProposal}
                onInspectPolicyBlock={handleInspectPolicyBlock}
              />
            )}

            {activeTab === 'allocation' && (
              <AllocationComparisonView
                incidents={incidents}
                receivers={receivers}
                onSelectProposedAssignment={(incId, recvId) => {
                  setSelectedIncidentId(incId);
                  handleSelectReceiverProposal(recvId);
                }}
              />
            )}

            {activeTab === 'approvals' && (
              <>
                <section className="card operations-timeline" aria-label="Recovery operations timeline">
                  <div className="card-header">
                    <div><h2>Recovery Operations</h2><p>Proposal, human approval, dispatch, and receiver intake stay linked to this case.</p></div>
                    <span className="badge badge-cyan">SYNTHETIC DEMO</span>
                  </div>
                  <ol className="operations-stages">
                    {[
                      ['PROPOSED', activeApproval.status !== 'pending' || activeApproval.status === 'pending'],
                      ['APPROVED', activeApproval.status === 'approved'],
                      ['DISPATCHED', ['acknowledged', 'en_route', 'arrived', 'handoff_submitted', 'completed'].includes(activeAssignment.status)],
                      ['IN_TRANSIT', ['en_route', 'arrived', 'handoff_submitted', 'completed'].includes(activeAssignment.status)],
                      ['RECEIVED', activeAssignment.status === 'completed'],
                    ].map(([label, complete]) => (
                      <li key={String(label)} className={complete ? 'complete' : ''}>
                        <span>{complete ? '✓' : '·'}</span><strong>{label}</strong>
                      </li>
                    ))}
                    {(activeApproval.status === 'rejected' || activeAssignment.status === 'declined' || activeAssignment.status === 'rejected') && (
                      <li className="exception">REJECTED</li>
                    )}
                    {activeApproval.policy_assessment.is_hard_blocked && <li className="exception">POLICY_BLOCKED</li>}
                    {activeAssignment.status === 'delivery_failed' && <li className="exception">DELIVERY_FAILED</li>}
                  </ol>
                </section>
                <ApprovalDetailView
                  approval={activeApproval}
                  incident={activeIncident}
                  receiver={activeReceiver}
                  alternativeReceivers={receivers.filter((r) => r.receiver_id !== activeReceiver.receiver_id)}
                  onApprove={handleApproveProposal}
                  onReject={handleRejectProposal}
                  onRequestReassessment={handleRequestReassessment}
                  onSelectAlternative={(altId) => handleSelectReceiverProposal(altId)}
                />
                {activeApproval.status === 'approved' && (
                  <DriverMobilePortal
                    assignment={activeAssignment}
                    incident={activeIncident}
                    onAcknowledge={handleDriverAcknowledge}
                    onDecline={handleDriverDecline}
                    onUpdateProgress={handleDriverProgress}
                    onSubmitHandoff={handleDriverHandoff}
                  />
                )}
                {activeAssignment.status === 'handoff_submitted' && (
                  <ReceiverIntakePortal
                    assignment={activeAssignment}
                    incident={activeIncident}
                    receiver={activeReceiver}
                    onAcceptDelivery={handleReceiverAccept}
                    onRejectDelivery={handleReceiverReject}
                  />
                )}
              </>
            )}

            {activeTab === 'driver' && (
              <DriverMobilePortal
                assignment={activeAssignment}
                incident={activeIncident}
                onAcknowledge={handleDriverAcknowledge}
                onDecline={handleDriverDecline}
                onUpdateProgress={handleDriverProgress}
                onSubmitHandoff={handleDriverHandoff}
              />
            )}

            {activeTab === 'receiver-portal' && (
              <ReceiverIntakePortal
                assignment={activeAssignment}
                incident={activeIncident}
                receiver={activeReceiver}
                onAcceptDelivery={handleReceiverAccept}
                onRejectDelivery={handleReceiverReject}
              />
            )}

            {activeTab === 'live-trace' && <AwsLiveTraceView />}

            {activeTab === 'architecture' && <ArchitectureOverviewView />}

            {activeTab === 'audit' && (
              <AuditTimelineView
                events={auditEvents}
                caseContext={{
                  activeIncident,
                  affectedShipments: syntheticFailure
                    ? incidents.filter((incident) => syntheticFailure.shipment_ids.includes(incident.shipment_id ?? ''))
                    : [activeIncident],
                  telemetryReconstructions: telemetryResults,
                  originalObservationsByShipment: syntheticFailure?.observations_by_shipment || {},
                  receivers,
                  approvals: approvals.filter((approval) => approval.incident_id === activeIncident.incident_id),
                  assignments: assignments.filter((assignment) => assignment.incident_id === activeIncident.incident_id),
                  scenario: syntheticFailure,
                }}
              />
            )}

            {activeTab === 'policy-block' && (
              <PolicyBlockDetailView
                incident={activeIncident}
                receiver={blockedReceiver}
                alternativeReceivers={receivers.filter((r) => r.receiver_id === 'FAC-AURORA' || r.receiver_id === 'FAC-SNOWGLASS')}
                onBack={() => setActiveTab('receivers')}
                onSelectAlternative={(altId) => handleSelectReceiverProposal(altId)}
                onReevaluate={() => {
                  showToast('Re-evaluated policy: Hard block remains active on current telemetry.');
                }}
              />
            )}

            {activeTab === 'action-matrix' && <ActionMatrixView />}
            </div>
          </>
        )}
      </main>

      {/* Footer */}
      <footer
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderTop: '1px solid var(--border-subtle)',
          padding: '16px 20px',
          textAlign: 'center',
          fontSize: '0.8rem',
          color: 'var(--text-muted)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', gap: '20px', flexWrap: 'wrap', marginBottom: '6px' }}>
          <span>SYNTHETIC DEMO · no live facility connection</span>
          <span>•</span>
          <span>Scenario: refrigerated vehicle power interruption</span>
          <span>•</span>
          <span>THAW OR THROW? · synthetic demonstration console</span>
          <span>•</span>
          <button
            onClick={() => setSimulatedError('Simulated 503 Gateway Timeout: Live AWS Endpoint unreachable.')}
            style={{ color: 'var(--status-critical)', textDecoration: 'underline' }}
          >
            Trigger Sim Error (Journey E)
          </button>
        </div>
        <div>Decision support for incident investigation and recovery coordination. Final product disposition requires qualified human review.</div>
        <div style={{ fontSize: '0.68rem', marginTop: '4px' }}>Adapted from ColdRescue - see README</div>
      </footer>
      </div>
    </div>
  );
};
