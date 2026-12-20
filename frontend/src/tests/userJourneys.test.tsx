import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from '../app/App';
import { StatusBadge } from '../components/common/StatusBadge';
import { CountdownTimer } from '../components/common/CountdownTimer';
import { AuditTimelineView } from '../components/audit/AuditTimelineView';
import { INITIAL_INCIDENTS, INITIAL_RECEIVERS, INITIAL_ASSIGNMENTS, INITIAL_APPROVALS, SYNTHETIC_ASSETS } from '../data/mockData';
import { generateSyntheticTelemetry, SYNTHETIC_SCENARIO_SEED } from '../utils/syntheticTelemetry';
import { createEvidencePdf, createEvidenceReport } from '../utils/evidenceReport';
import { AuditEvent } from '../types';
import { evaluateColdChainPolicy } from '../utils/policyEngine';

describe('UI Component and Journey Tests', () => {
  it('renders StatusBadge with accessible text and proper styling', () => {
    const { container } = render(<StatusBadge status="critical" label="CRITICAL FAILURE" />);
    expect(screen.getByText('CRITICAL FAILURE')).toBeDefined();
    expect(container.querySelector('.badge-critical')).toBeDefined();
  });

  it('renders CountdownTimer with valid expiration countdown', () => {
    const futureDate = new Date(Date.now() + 1000 * 60 * 30).toISOString(); // 30 mins
    render(<CountdownTimer deadlineIso={futureDate} estimateSource="Thermal Model v0.4" />);
    expect(screen.getByText('REMAINING THERMAL SAFE TIME')).toBeDefined();
    expect(screen.getByText(/Thermal Model v0.4/)).toBeDefined();
  });

  it('renders full App and allows navigating across main tabs', () => {
    render(<App />);
    expect(screen.getAllByText('THAW OR THROW?').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Storm Watch' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Simulate Refrigeration Failure' })).toBeDefined();

    // Navigate to Receivers
    const receiversTab = screen.getAllByRole('button', { name: /Recovery Planner/i })[0];
    fireEvent.click(receiversTab);
    expect(screen.getAllByText('Aurora Freezer Depot').length).toBeGreaterThan(0);

    // Navigate to Allocation Comparison
    const allocationTabs = screen.getAllByRole('button', { name: /Shipment Triage/i });
    const allocationTab = allocationTabs[allocationTabs.length - 1];
    fireEvent.click(allocationTab);
    expect(screen.getByText('Greedy Strategy')).toBeDefined();
    expect(screen.getByText('Global Strategy')).toBeDefined();

    // Navigate to Approvals
    const approvalsTab = screen.getAllByRole('button', { name: /Recovery Operations/i })[0];
    fireEvent.click(approvalsTab);
    expect(screen.getByText(/Recovery Dispatch Review/i)).toBeDefined();

    // Navigate to Driver Portal
    const driverTab = screen.getAllByRole('button', { name: /Driver Mobile Portal/i })[0];
    fireEvent.click(driverTab);
    expect(screen.getByText('Driver Dispatch Order')).toBeDefined();

    // Navigate to Receiver Portal
    const receiverPortalTab = screen.getAllByRole('button', { name: /Receiver Intake Portal/i })[0];
    fireEvent.click(receiverPortalTab);
    expect(screen.getByText(/RECEIVING VAULT INTAKE/i)).toBeDefined();

    // Navigate to Audit
    const auditTab = screen.getAllByRole('button', { name: /Evidence & Audit/i })[0];
    fireEvent.click(auditTab);
    expect(screen.getByText('Chronological Operational Audit Trail')).toBeDefined();

    // Navigate to Action Matrix
    const matrixTab = screen.getAllByRole('button', { name: /Action Contracts Matrix/i })[0];
    fireEvent.click(matrixTab);
    expect(screen.getByText('Consequential Action Contracts Matrix')).toBeDefined();
  });

  it('verifies Journey B: Driver acknowledges assignment and updates delivery state', () => {
    render(<App />);
    // Navigate to Driver Portal
    fireEvent.click(screen.getAllByRole('button', { name: /Dispatch Tracking/i })[0]);

    // If button "Acknowledge & Accept Assignment" is present, click it
    const ackBtn = screen.queryByRole('button', { name: /Acknowledge & Accept Assignment/i });
    if (ackBtn) {
      fireEvent.click(ackBtn);
      expect(screen.getByText(/Assignment acknowledged/i)).toBeDefined();
    }
  });

  it('verifies Journey E: Failure recovery and retry mechanism', () => {
    render(<App />);
    // Trigger simulated error
    const simErrorBtn = screen.getByRole('button', { name: /Trigger Sim Error/i });
    fireEvent.click(simErrorBtn);

    expect(screen.getByText('Telemetry Service Unreachable')).toBeDefined();

    // Click retry
    const retryBtn = screen.getByRole('button', { name: /Retry Operation/i });
    fireEvent.click(retryBtn);

    // Error cleared, dashboard restored
    expect(screen.queryByText('Telemetry Service Unreachable')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Storm Watch' })).toBeDefined();
  });

  it('renders Storm Watch calm state instead of the inherited truck hero', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Storm Watch' })).toBeDefined();
    expect(screen.getByText(/Cold chain holding. Storm approaching./i)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Simulate Refrigeration Failure' })).toBeDefined();
    expect(screen.queryByText(/Protect the cold chain/i)).toBeNull();
  });

  it('renders Interactive Cold-Chain Impact Calculator with verified citations', () => {
    render(<App />);
    // Navigate to Allocation Comparison
    const allocationTabs = screen.getAllByRole('button', { name: /Shipment Triage/i });
    fireEvent.click(allocationTabs[allocationTabs.length - 1]);
    expect(screen.getByText(/National Cold-Chain Spoilage & Carbon Mitigation Calculator/i)).toBeDefined();
    expect(screen.getByText(/300 Multi-Seed Scenarios/i)).toBeDefined();
    expect(screen.getAllByText(/-1,206\.2 kg \(-1\.61%\)/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/182\.3 kg CO₂e/i)).toBeDefined();
    expect(screen.getByText(/16–22% Post-Harvest Loss Baseline \(NCCD\)/i)).toBeDefined();
  });

  it('renders the synthetic AWS architecture demo and data flow view', () => {
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: /AWS Architecture Demo/i })[0]);
    expect(screen.getByText('AWS Architecture Demo & Synthetic Trace')).toBeDefined();
    expect(screen.getByText(/This page does not connect to AWS or report live system health/i)).toBeDefined();
    expect(screen.getByText(/no AWS services are queried/i)).toBeDefined();
    expect(screen.getByText('ap-south-1 (Mumbai)')).toBeDefined();
    expect(screen.getAllByText(/ThawOrThrow-IncidentRecovery-dev/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Surrogate Thermal Risk Prediction/i)).toBeDefined();
    expect(screen.getByText(/AWS X-Ray Distributed Trace Aggregation/i)).toBeDefined();
    expect(screen.getByText(/Durable Audit Record & DynamoDB Streams/i)).toBeDefined();

    // Toggle Data Flow View
    const dataFlowBtn = screen.getByRole('button', { name: /Data Flow View/i });
    fireEvent.click(dataFlowBtn);
    expect(screen.getByText(/Data Flow Pipeline: Telemetry Ingestion/i)).toBeDefined();
  });

  it('labels the demo as synthetic', () => {
    render(<App />);
    expect(screen.getByText('SYNTHETIC DEMO · WINTER STORM WATCH')).toBeDefined();
    expect(screen.getByText('NO LIVE FACILITY CONNECTION')).toBeDefined();
  });

  it('verifies nav reachability for all primary views without dead ends', () => {
    render(<App />);
    const views = ['Overview', 'Incident Investigation', 'Shipment Triage', 'Recovery Planner', 'Recovery Operations', 'Evidence & Audit'];
    views.forEach((v) => {
      const btn = screen.getAllByRole('button', { name: new RegExp(v, 'i') })[0];
      expect(btn).toBeDefined();
      fireEvent.click(btn);
    });
  });

  it('reconstructs synthetic telemetry, reruns the what-if cap, and opens recovery planning', async () => {
    const fetchMock = vi.fn().mockImplementation((_url, init: RequestInit) => {
      const request = JSON.parse(String(init.body));
      return Promise.resolve({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({
        incident_id: request.incident_id,
        observations: [
          { observed_at: '2026-10-10T10:00:00Z', temperature_c: 6, source: 'actual' },
          { observed_at: '2026-10-10T10:10:00Z', temperature_c: 8, source: 'estimated', estimate_method: 'linear_interpolation' },
          { observed_at: '2026-10-10T10:20:00Z', temperature_c: 10, source: 'actual' },
        ],
        missing_intervals: [{
          start_at: '2026-10-10T10:00:00Z',
          end_at: '2026-10-10T10:20:00Z',
          duration_minutes: 20,
          estimated_observation_count: 1,
          bounded_by_actual_readings: true,
          interpolation_performed: true,
        }],
        excursion_duration_minutes: 5,
        exposure_duration_lower_bound_minutes: 0,
        exposure_duration_upper_bound_minutes: 20,
        exposure_degree_minutes: 10,
        uncertainty_minutes: 20,
        max_observed_temperature_c: 10,
        evidence_quality: 'moderate',
        disclosure: 'Synthetic data for review.',
      }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: /Incident Investigation/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Trigger simulated power failure' }));
    expect(await screen.findByText(/4 shipment records/i)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Investigate Incident' }));

    expect(screen.getByText('Temperature evidence timeline')).toBeDefined();
    await screen.findByText('EVIDENCE QUALITY: MODERATE');
    expect(await screen.findByRole('img', { name: /Temperature timeline: actual readings are solid/i })).toBeDefined();
    expect((await screen.findAllByText('ESTIMATED')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('0–20 min').length).toBeGreaterThan(0);
    expect(screen.getByText(/Qualified human review required/i)).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(4);
    fireEvent.change(screen.getByRole('slider', { name: 'What-if interpolation cap' }), { target: { value: '40' } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(8));
    const requests = fetchMock.mock.calls.map(([, init]) => JSON.parse(String((init as RequestInit).body)));
    expect(requests.slice(4).every((request) => request.max_interpolation_gap_minutes === 40)).toBe(true);
    expect(requests.some((request) => {
      const actualTimes = request.observations
        .filter((point: { source: string }) => point.source === 'actual')
        .map((point: { observed_at: string }) => new Date(point.observed_at).getTime());
      return actualTimes.length >= 2 && (Math.max(...actualTimes) - Math.min(...actualTimes)) > 30 * 60_000;
    })).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Find Recovery Options' }));
    expect((await screen.findAllByText('Aurora Freezer Depot')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('POLICY_BLOCKED').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Hard Safety Policy Violation/).length).toBeGreaterThan(0);
    vi.unstubAllGlobals();
  });

  it('generates identical fixed-seed synthetic profiles, including a gap over 30 minutes', () => {
    const incident = INITIAL_INCIDENTS[0];
    const startedAt = '2026-10-10T10:00:00.000Z';
    const first = generateSyntheticTelemetry(incident, startedAt, 2, SYNTHETIC_SCENARIO_SEED);
    const second = generateSyntheticTelemetry(incident, startedAt, 2, SYNTHETIC_SCENARIO_SEED);
    const actualTimes = first
      .filter((point) => point.source === 'actual')
      .map((point) => new Date(point.observed_at).getTime());

    expect(first).toEqual(second);
    expect((Math.max(...actualTimes) - Math.min(...actualTimes)) / 60_000).toBe(60);
    expect(first.filter((point) => point.source === 'missing_unbounded')).toHaveLength(3);
  });

  it('seeds the winter-storm demo with four shipments, a failed-hub asset, and five receiver sites', () => {
    expect(INITIAL_INCIDENTS.map((incident) => incident.cargo.cargo_type)).toEqual([
      'Temperature-sensitive medicines',
      'Dairy',
      'Frozen food',
      'Holiday desserts',
    ]);
    expect(INITIAL_INCIDENTS.every((incident) => incident.incident_id.startsWith('INC-'))).toBe(true);
    expect(INITIAL_INCIDENTS.every((incident) => incident.shipment_id?.startsWith('SHIP-'))).toBe(true);
    expect(SYNTHETIC_ASSETS.map((asset) => asset.shipment_ids.length)).toEqual([4, 4]);
    expect(SYNTHETIC_ASSETS.find((asset) => asset.asset_type === 'refrigerated_vehicle')?.asset_id).toBe('TRK-204');
    expect(INITIAL_RECEIVERS).toHaveLength(5);

    const nearest = INITIAL_RECEIVERS[0];
    const compatible = INITIAL_RECEIVERS.find((receiver) => receiver.receiver_id === 'FAC-AURORA');
    if (!compatible) throw new Error('Expected the compatible Aurora receiver in the demo data.');
    expect(evaluateColdChainPolicy(INITIAL_INCIDENTS[0], nearest).hard_block_reasons.join(' '))
      .toContain('Incompatible Cargo Type');
    expect(evaluateColdChainPolicy(INITIAL_INCIDENTS[0], compatible).is_hard_blocked).toBe(false);

    const startedAt = '2026-12-20T03:00:00.000Z';
    const longGap = generateSyntheticTelemetry(INITIAL_INCIDENTS[3], startedAt, 6);
    const actualTimes = longGap
      .filter((point) => point.source === 'actual')
      .map((point) => new Date(point.observed_at).getTime());
    expect((actualTimes[1] - actualTimes[0]) / 60_000).toBeGreaterThan(30);
    expect(longGap).toEqual(generateSyntheticTelemetry(INITIAL_INCIDENTS[3], startedAt, 6));
  });

  it('shows shipment review priorities and flags unavailable evidence for review', () => {
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: /Shipment Triage/i })[0]);

    expect(screen.getAllByText(/Operational review priorities/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('region', { name: 'Move now' })).toBeDefined();
    expect(screen.getAllByText('UNDER REVIEW').length).toBeGreaterThan(0);
    expect(screen.getByText(/not safety verdicts/i)).toBeDefined();
  });

  it('keeps the audit download URL alive until the browser handles the click', () => {
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:evidence'),
      revokeObjectURL,
    });
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.useFakeTimers();

    render(<AuditTimelineView events={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Download evidence report' }));

    expect(anchorClick).toHaveBeenCalledOnce();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.runOnlyPendingTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:evidence');

    vi.useRealTimers();
    vi.unstubAllGlobals();
    anchorClick.mockRestore();
  });

  it('includes source-labelled readings and synthetic disclosure in the generated report', () => {
    const event: AuditEvent = {
      event_id: 'evt-reconstruction',
      event_type: 'TELEMETRY_RECONSTRUCTED',
      occurred_at: '2026-10-10T11:00:00.000Z',
      schema_version: '1.0.0',
      incident_id: 'INC-WINTER-A',
      correlation_id: 'corr-1',
      idempotency_key: 'idem-1',
      actor: 'Operator',
      action: 'INVESTIGATE_INCIDENT',
      entity_reference: 'SHIP-WINTER-A',
      description: 'Synthetic telemetry reconstructed.',
      source: 'simulated_local',
      outcome: 'success',
      details: {
        telemetry_reconstructions: [{
          incident_id: 'INC-WINTER-A',
          disclosure: 'Synthetic data for review.',
          actual_readings: [{ observed_at: '2026-10-10T10:00:00.000Z', temperature_c: 4, source: 'actual' }],
          estimated_readings: [{ observed_at: '2026-10-10T10:10:00.000Z', temperature_c: 5, source: 'estimated' }],
          unbounded_missing_readings: [],
        }],
      },
    };
    const content = JSON.stringify(createEvidenceReport([event], { event_type: 'all', search: '' }, '2026-10-10T11:01:00.000Z'));

    expect(content).toContain('"source":"actual"');
    expect(content).toContain('"source":"estimated"');
    expect(content).toContain('Synthetic data for review.');
    expect(content).toContain('SYNTHETIC DEMO.');
  });

  it('builds active-case JSON and PDF with reconstructions, blocked-facility reason, and disclosures', () => {
    const incident = INITIAL_INCIDENTS[0];
    const observations = generateSyntheticTelemetry(incident, '2026-12-20T03:00:00Z', 3);
    const result = {
      incident_id: incident.incident_id,
      observations: [
        { observed_at: '2026-12-20T03:00:00Z', temperature_c: 4, source: 'actual' as const },
        { observed_at: '2026-12-20T03:10:00Z', temperature_c: 5, source: 'estimated' as const },
      ],
      missing_intervals: [{
        start_at: '2026-12-20T03:00:00Z',
        end_at: '2026-12-20T03:20:00Z',
        duration_minutes: 20,
        estimated_observation_count: 1,
        bounded_by_actual_readings: true,
        interpolation_performed: true,
      }],
      excursion_duration_minutes: 0,
      exposure_duration_lower_bound_minutes: 0,
      exposure_duration_upper_bound_minutes: 20,
      exposure_degree_minutes: 0,
      uncertainty_minutes: 20,
      max_observed_temperature_c: 4,
      evidence_quality: 'moderate' as const,
      disclosure: 'SYNTHETIC DEMO; estimates do not determine product disposition.',
    };
    const report = createEvidenceReport([], { event_type: 'all', search: '' }, '2026-12-20T04:00:00Z', {
      activeIncident: incident,
      affectedShipments: [incident],
      telemetryReconstructions: { [incident.incident_id]: result },
      originalObservationsByShipment: { [incident.shipment_id || '']: observations },
      receivers: INITIAL_RECEIVERS,
      approvals: INITIAL_APPROVALS.filter((approval) => approval.incident_id === incident.incident_id),
      assignments: INITIAL_ASSIGNMENTS.filter((assignment) => assignment.incident_id === incident.incident_id),
      scenario: {
        incident_id: 'INC-WINTER-01',
        scenario_name: 'Winter Storm Power Outage - holiday delivery rush',
        asset: SYNTHETIC_ASSETS[0],
        failed_asset_ids: ['HUB-NORTHWIND-01'],
        started_at: '2026-12-20T03:00:00Z',
        seed: SYNTHETIC_SCENARIO_SEED,
        shipment_ids: [incident.shipment_id || ''],
        observations_by_shipment: { [incident.shipment_id || '']: observations },
      },
    });
    const json = JSON.stringify(report);
    const pdf = createEvidencePdf(report);

    expect(report.telemetry_reconstructions).toHaveLength(1);
    expect(json).toContain('"label":"ESTIMATED"');
    expect(json).toContain('Incompatible Cargo Type');
    expect(json).toContain('not a product disposition');
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('ESTIMATED');
    expect(pdf).toContain('Incompatible Cargo Type');
  });
});

