import React, { useState } from 'react';
import {
  Incident,
  SyntheticAssetOption,
  SyntheticAssetType,
  SyntheticFailureScenario,
  TelemetryReconstructionResult,
} from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { CountdownTimer } from '../common/CountdownTimer';
import {
  ThermometerIcon,
  ZapIcon,
  BatteryChargingIcon,
  MapPinIcon,
  ClockIcon,
  WarehouseIcon,
  ArrowLeftIcon,
  ShieldAlertIcon,
} from '../common/Icons';
import { AwsContextChip, AwsServiceDrawer } from '../common/AwsContextChips';
import { TemperatureEvidenceChart } from './TemperatureEvidenceChart';

interface IncidentDetailViewProps {
  incident: Incident;
  onBack: () => void;
  onSelectReceiverForIncident: (incidentId: string) => void;
  onCompareAllocation: () => void;
  onInvestigateIncident: () => void;
  onFindRecoveryOptions: () => void;
  telemetryResult: TelemetryReconstructionResult | null;
  maxInterpolationGapMinutes: number;
  onInterpolationCapChange: (minutes: number) => void;
  isReconstructing: boolean;
  reconstructionError: string | null;
  recoveryInitiated: boolean;
  assets: SyntheticAssetOption[];
  syntheticFailure: SyntheticFailureScenario | null;
  linkedShipments: Incident[];
  onTriggerSimulatedPowerFailure: (asset: SyntheticAssetOption, startedAt: string) => void;
}

export const IncidentDetailView: React.FC<IncidentDetailViewProps> = ({
  incident,
  onBack,
  onSelectReceiverForIncident,
  onCompareAllocation,
  onInvestigateIncident,
  onFindRecoveryOptions,
  telemetryResult,
  maxInterpolationGapMinutes,
  onInterpolationCapChange,
  isReconstructing,
  reconstructionError,
  recoveryInitiated,
  assets,
  syntheticFailure,
  linkedShipments,
  onTriggerSimulatedPowerFailure,
}) => {
  const [selectedAwsService, setSelectedAwsService] = useState<string | null>(null);
  const [assetType, setAssetType] = useState<SyntheticAssetType>('facility');
  const [assetId, setAssetId] = useState(assets.find((asset) => asset.asset_type === 'facility')?.asset_id || '');
  const [startedAt, setStartedAt] = useState('2026-12-20T03:00');
  const cargo = incident.cargo;
  const availableAssets = assets.filter((asset) => asset.asset_type === assetType);
  const selectedAsset = availableAssets.find((asset) => asset.asset_id === assetId) || availableAssets[0];
  const dataCompletenessPct = incident.telemetry_review?.data_completeness_pct;
  const formattedOffset = (minutes: number) => {
    const time = syntheticFailure
      ? new Date(new Date(syntheticFailure.started_at).getTime() + minutes * 60_000)
      : new Date(incident.detected_at);
    return time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const isBlocked = incident.cooling_status === 'failed' || incident.power_state === 'failed';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* AWS Service Inspection Drawer */}
      <AwsServiceDrawer
        serviceKey={selectedAwsService}
        onClose={() => setSelectedAwsService(null)}
      />

      {/* Top action header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <button className="btn btn-secondary" onClick={onBack}>
          <ArrowLeftIcon size={16} /> Back to Incidents
        </button>

        {/* AWS Service Context Chips */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Method evidence:</span>
          <AwsContextChip serviceKey="iot" onClick={() => setSelectedAwsService('iot')} />
          <AwsContextChip serviceKey="sagemaker" onClick={() => setSelectedAwsService('sagemaker')} />
          <AwsContextChip serviceKey="location" onClick={() => setSelectedAwsService('location')} />
          <AwsContextChip serviceKey="stepfunctions" onClick={() => setSelectedAwsService('stepfunctions')} />
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            className="btn btn-primary"
            onClick={() => onInvestigateIncident()}
            disabled={isReconstructing || !syntheticFailure?.shipment_ids.includes(incident.shipment_id ?? '')}
          >
            {isReconstructing ? 'Investigating…' : 'Investigate Incident'}
          </button>
          <button className="btn btn-secondary" onClick={onFindRecoveryOptions}>
            Find Recovery Options
          </button>
          <button className="btn btn-secondary" onClick={onCompareAllocation}>
            Compare Recovery Allocation
          </button>
          <button className="btn btn-primary" onClick={() => onSelectReceiverForIncident(incident.incident_id)}>
            <WarehouseIcon size={16} /> Select Candidate Receiver
          </button>
        </div>
      </div>

      <section className="card" aria-label="Synthetic incident creation">
        <div className="card-header">
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800 }}>Create incident from asset failure</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>SYNTHETIC DEMO · Fixed seed 42 · No live equipment is controlled.</p>
          </div>
          <span className="badge badge-cyan">SYNTHETIC DEMO</span>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (selectedAsset) onTriggerSimulatedPowerFailure(selectedAsset, startedAt);
          }}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px', alignItems: 'end' }}
        >
          <div>
            <label htmlFor="synthetic-asset-type" className="form-label">Asset type</label>
            <select
              id="synthetic-asset-type"
              className="form-select"
              value={assetType}
              onChange={(event) => {
                const nextType: SyntheticAssetType = event.target.value === 'facility' ? 'facility' : 'refrigerated_vehicle';
                setAssetType(nextType);
                setAssetId(assets.find((asset) => asset.asset_type === nextType)?.asset_id || '');
              }}
            >
              <option value="facility">Facility</option>
              <option value="refrigerated_vehicle">Refrigerated vehicle</option>
            </select>
          </div>
          <div>
            <label htmlFor="synthetic-asset" className="form-label">Facility or refrigerated vehicle</label>
            <select
              id="synthetic-asset"
              className="form-select"
              value={selectedAsset?.asset_id || ''}
              onChange={(event) => setAssetId(event.target.value)}
              required
            >
              {availableAssets.map((asset) => <option key={asset.asset_id} value={asset.asset_id}>{asset.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="synthetic-start-time" className="form-label">Incident start time</label>
            <input
              id="synthetic-start-time"
              className="form-input"
              type="datetime-local"
              value={startedAt}
              onChange={(event) => setStartedAt(event.target.value)}
              required
            />
          </div>
          <button className="btn btn-primary" type="submit" disabled={!selectedAsset}>
            Trigger simulated power failure
          </button>
        </form>
        {syntheticFailure && (
          <div role="status" style={{ marginTop: '14px', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className="badge badge-critical">POWER FAILURE SIMULATED</span>
              <strong>{syntheticFailure.asset.name}</strong>
              <span style={{ color: 'var(--text-muted)' }}>Incident {syntheticFailure.incident_id} · {new Date(syntheticFailure.started_at).toLocaleString()}</span>
            </div>
            <div style={{ marginTop: '6px', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
              Linked shipments: {syntheticFailure.shipment_ids.join(', ')} · {syntheticFailure.shipment_ids.length} shipment records
            </div>
          </div>
        )}
      </section>

      {/* Main Incident Banner */}
      <div
        className="card"
        style={{
          border: `1px solid ${incident.severity === 'critical' ? 'var(--status-critical-border)' : 'var(--status-warning-border)'}`,
          boxShadow: `0 8px 30px rgba(0, 0, 0, 0.5), 0 0 24px -6px ${incident.severity === 'critical' ? 'rgba(244, 63, 94, 0.2)' : 'rgba(251, 191, 36, 0.15)'}`,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '0.85rem', fontFamily: 'monospace', color: 'var(--text-muted)' }}>
                {incident.incident_id}
              </span>
              <StatusBadge status={incident.severity} />
              <StatusBadge status={incident.status} />
              <span className="badge badge-cyan">SYNTHETIC DEMO</span>
            </div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '6px' }}>{incident.title}</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginTop: '6px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <MapPinIcon size={16} /> {incident.location}
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <ClockIcon size={16} /> Detected: {new Date(incident.detected_at).toLocaleTimeString()} UTC
              </span>
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>POWER FAILURE CATEGORY</span>
            <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--status-warning)', textTransform: 'uppercase' }}>
              {incident.power_failure_type.replace(/_/g, ' ')}
            </div>
          </div>
        </div>
      </div>

      {/* HOLD SAFETY POLICY SCREEN / BANNER (When Blocked) — Moving Border Pill / Border */}
      {isBlocked && (
        <div className="moving-border-btn" style={{ width: '100%', cursor: 'default' }}>
          <div
            className="moving-border-btn-inner"
            style={{
              width: '100%',
              backgroundColor: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid var(--status-critical-border)',
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
            }}
          >
            <ShieldAlertIcon size={24} className="pulse-icon" style={{ color: 'var(--status-critical)', marginTop: '2px', flexShrink: 0 }} />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <strong style={{ fontSize: '1.05rem', color: '#fca5a5' }}>
                  DISPATCH BLOCKED BY SAFETY POLICY — HOLD STATE ACTIVE
                </strong>
                <span className="badge badge-critical">POLICY PRECEDENCE</span>
              </div>
              <p style={{ fontSize: '0.88rem', color: '#fecaca', margin: '6px 0 0 0', lineHeight: 1.4 }}>
                Active reefer cooling plant is unrecoverable ({incident.cooling_status.toUpperCase()}). Dispatch is locked until a viable receiver and recovery route are validated by a qualified human reviewer.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Bento Grid: Thermal Reconciliation, Spoilage Countdown, Specifications, and Power */}
      <div className="bento-grid">
        {/* Bento Cell 1: Deterministic Thermal Reconciliation (Span 12) */}
        <section className="bento-col-12 card" style={{ borderLeft: '6px solid var(--accent-cyan)' }}>
          <div className="card-header">
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ThermometerIcon size={18} /> Deterministic Thermal Risk Reconciliation
              </h3>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Physics bounds and reconstruction estimates inform triage. Any recovery recommendation requires qualified human review.
              </span>
            </div>
            <AwsContextChip serviceKey="sagemaker" label="SageMaker AI (Advisory)" onClick={() => setSelectedAwsService('sagemaker')} />
          </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginTop: '12px' }}>
          {/* Box 1: Physics Engine */}
          <div style={{ padding: '12px 14px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#94a3b8', fontWeight: 700 }}>
              Deterministic Newton Physics
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#38bdf8', marginTop: '4px', fontFamily: 'monospace' }}>
              {cargo.physics_safe_window_min !== undefined ? `${cargo.physics_safe_window_min} min` : 'Not available'}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px' }}>
              Newton exponential cooling law (ambient 38.0°C, mass {cargo.cargo_kg}kg)
            </div>
            <div style={{ marginTop: '6px' }}>
              <span className="badge badge-success" style={{ fontSize: '0.65rem' }}>AUTHORITATIVE BOUND</span>
            </div>
          </div>

          {/* Box 2: SageMaker Surrogate */}
          <div style={{ padding: '12px 14px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#94a3b8', fontWeight: 700 }}>
              SageMaker Serverless Surrogate
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#c084fc', marginTop: '4px', fontFamily: 'monospace' }}>
              {cargo.surrogate_safe_window_min !== undefined ? `${cargo.surrogate_safe_window_min} min` : 'Not available'}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px' }}>
              Linear thermal surrogate (advisory only, $0.00 idle compute)
            </div>
            <div style={{ marginTop: '6px' }}>
              <span className="badge badge-warning" style={{ fontSize: '0.65rem' }}>ADVISORY INFERENCE</span>
            </div>
          </div>

          {/* Box 3: Effective Safety Policy Window */}
          <div style={{ padding: '12px 14px', borderRadius: 'var(--radius-sm)', backgroundColor: 'rgba(6, 182, 212, 0.1)', border: '1px solid rgba(6, 182, 212, 0.4)' }}>
            <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-cyan)', fontWeight: 700 }}>
              Enforced Policy Window
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--accent-cyan)', marginTop: '4px', fontFamily: 'monospace' }}>
              {cargo.effective_safe_window_min !== undefined ? `${cargo.effective_safe_window_min} min` : 'Not available'}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#cbd5e1', marginTop: '4px' }}>
              {cargo.fallback_reason || 'No thermal model estimate is available for this shipment.'}
            </div>
            <div style={{ marginTop: '6px' }}>
              <span className="badge badge-cyan" style={{ fontSize: '0.65rem' }}>REVIEW INPUT</span>
            </div>
          </div>
        </div>
      </section>

      {/* Bento Cell 2: Thermal & Spoilage Countdown (Span 12) */}
      <div className="bento-col-12">
        <CountdownTimer
          deadlineIso={cargo.spoilage_deadline}
          estimateSource={cargo.estimate_source}
          confidence={cargo.estimate_confidence}
        />
      </div>

      <section className="bento-col-12 card" aria-label="Temperature timeline and evidence quality" style={{ borderLeft: '6px solid var(--accent-blue)' }}>
        <div className="card-header">
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Temperature evidence timeline</h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '3px' }}>
              SYNTHETIC DEMO · Actual readings and estimates are kept distinct. Estimates are never sensor readings.
            </p>
          </div>
          {telemetryResult && <span className="badge badge-warning">EVIDENCE QUALITY: {telemetryResult.evidence_quality.toUpperCase()}</span>}
        </div>
        {reconstructionError && (
          <p role="alert" style={{ color: 'var(--status-critical)', marginTop: '12px' }}>
            Reconstruction error: {reconstructionError}
          </p>
        )}
        {!telemetryResult && !reconstructionError && (
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '12px' }}>
            Run the incident investigation to load and reconstruct synthetic telemetry.
          </p>
        )}
        {telemetryResult && (
          <div className="what-if-control">
            <label htmlFor="interpolation-cap" className="form-label">
              What-if interpolation cap: <strong>{maxInterpolationGapMinutes} min</strong>
            </label>
            <input
              id="interpolation-cap"
              type="range"
              min={10}
              max={60}
              step={5}
              value={maxInterpolationGapMinutes}
              onChange={(event) => onInterpolationCapChange(Number(event.target.value))}
              aria-label="What-if interpolation cap"
            />
            <span>Re-runs reconstruction; larger caps may estimate more bounded gaps.</span>
          </div>
        )}
        {telemetryResult && (
          <TemperatureEvidenceChart
            result={telemetryResult}
            thresholdC={cargo.safe_temperature_max}
            incidentId={incident.incident_id}
          />
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginTop: '12px' }}>
          {telemetryResult?.observations.map((point) => (
            <div key={point.observed_at} style={{ padding: '12px', border: `1px solid ${point.source === 'estimated' ? 'var(--status-warning-border)' : 'var(--border-subtle)'}`, borderRadius: 'var(--radius-sm)', background: point.source === 'estimated' ? 'var(--status-warning-bg)' : 'var(--bg-elevated)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{new Date(point.observed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} UTC</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '2px', color: point.source === 'estimated' ? 'var(--status-warning)' : 'var(--accent-cyan)' }}>{point.temperature_c === null ? '—' : `${point.temperature_c.toFixed(1)}°C`}</div>
              <span className={`badge ${point.source === 'estimated' ? 'badge-warning' : point.source === 'actual' ? 'badge-cyan' : 'badge-pending'}`} style={{ marginTop: '7px', fontSize: '0.62rem' }}>{point.source === 'estimated' ? 'ESTIMATED' : point.source === 'actual' ? 'ACTUAL READING' : 'UNBOUNDED MISSING'}</span>
            </div>
          ))}
        </div>
        {telemetryResult && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginTop: '14px', fontSize: '0.82rem' }}>
            <div>
              <span className="micro-label">Missing interval</span>
              {telemetryResult.missing_intervals.length === 0
                ? <div style={{ fontWeight: 700, marginTop: '3px' }}>None</div>
                : telemetryResult.missing_intervals.map((gap) => (
                  <div key={`${gap.start_at}-${gap.end_at}`} style={{ fontWeight: 700, marginTop: '3px' }}>
                    {new Date(gap.start_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}–{new Date(gap.end_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} UTC · {gap.duration_minutes} min
                  </div>
                ))}
            </div>
            <div><span className="micro-label">Estimated exposure duration</span><div style={{ fontWeight: 700, marginTop: '3px' }}>{telemetryResult.excursion_duration_minutes} min above {incident.cargo.safe_temperature_max.toFixed(1)}°C</div></div>
            <div><span className="micro-label">Exposure duration range</span><div style={{ fontWeight: 700, marginTop: '3px' }}>{telemetryResult.exposure_duration_lower_bound_minutes}–{telemetryResult.exposure_duration_upper_bound_minutes} min</div></div>
            <div><span className="micro-label">Maximum actual observed temperature</span><div style={{ fontWeight: 700, marginTop: '3px' }}>{telemetryResult.max_observed_temperature_c === null ? 'Not available' : `${telemetryResult.max_observed_temperature_c.toFixed(1)}°C`}</div></div>
            <div><span className="micro-label">Telemetry uncertainty</span><div style={{ fontWeight: 700, marginTop: '3px' }}>{telemetryResult.uncertainty_minutes} min gap</div></div>
            <div><span className="micro-label">Exposure estimate</span><div style={{ fontWeight: 700, marginTop: '3px' }}>{telemetryResult.exposure_degree_minutes} degree-min</div></div>
            {dataCompletenessPct !== undefined && (
              <div><span className="micro-label">Data completeness</span><div style={{ fontWeight: 700, marginTop: '3px' }}>{dataCompletenessPct}% actual telemetry</div></div>
            )}
            {cargo.effective_safe_window_min !== undefined && (
              <div><span className="micro-label">Estimated remaining cooling window</span><div style={{ fontWeight: 700, marginTop: '3px' }}>{cargo.effective_safe_window_min} min · thermal model input</div></div>
            )}
            <div><span className="micro-label">Review status</span><div style={{ fontWeight: 700, marginTop: '3px', color: 'var(--status-warning)' }}>Operational review only · qualified human review required</div></div>
          </div>
        )}
        {syntheticFailure && linkedShipments.length > 0 && (
          <div style={{ marginTop: '16px' }}>
            <h4 style={{ fontSize: '0.9rem', fontWeight: 700 }}>Shipments linked to this asset failure</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px', marginTop: '8px' }}>
              {linkedShipments.map((shipment) => {
                const review = shipment.telemetry_review;
                return (
                  <div key={shipment.incident_id} style={{ padding: '10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
                    <strong>{shipment.incident_id}</strong>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.78rem', marginTop: '4px' }}>{shipment.cargo.cargo_type}</div>
                    {review && (
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.76rem', marginTop: '4px' }}>
                        {review.exposure_lower_bound_minutes}–{review.exposure_upper_bound_minutes} min exposure · {review.evidence_quality.toUpperCase()} · {review.data_completeness_pct}% complete
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <div style={{ marginTop: '18px' }}>
          <h4 style={{ fontSize: '0.9rem', fontWeight: 700 }}>Incident timeline stages</h4>
          <ol style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px', marginTop: '10px', padding: 0, listStyle: 'none' }}>
            {[
              [formattedOffset(0), 'Normal operation', 'complete'],
              [formattedOffset(5), 'Power failure', syntheticFailure ? 'complete' : 'pending'],
              [formattedOffset(8), 'Temperature rise', telemetryResult ? 'complete' : 'pending'],
              [telemetryResult?.missing_intervals[0]
                ? `${new Date(telemetryResult.missing_intervals[0].start_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}–${new Date(telemetryResult.missing_intervals[0].end_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                : `${formattedOffset(10)}–${formattedOffset(20)}`, 'Missing telemetry', telemetryResult ? 'complete' : 'pending'],
              [telemetryResult ? new Date(telemetryResult.observations.find((point) => point.temperature_c !== null && point.temperature_c > cargo.safe_temperature_max)?.observed_at || syntheticFailure?.started_at || incident.detected_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Pending', 'Threshold crossing', telemetryResult ? 'complete' : 'pending'],
              [syntheticFailure ? formattedOffset(20) : 'Pending', 'Incident detection', syntheticFailure ? 'complete' : 'pending'],
              [recoveryInitiated ? 'Now' : 'Pending', 'Recovery initiation', recoveryInitiated ? 'complete' : 'pending'],
            ].map(([time, label, status]) => (
              <li key={label} style={{ padding: '10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
                <span className={`badge ${status === 'complete' ? 'badge-cyan' : 'badge-pending'}`}>{time}</span>
                <div style={{ fontWeight: 700, marginTop: '6px' }}>{label}</div>
              </li>
            ))}
          </ol>
        </div>
        <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '14px' }}>This reconstruction supports an investigation only. It does not confirm that a shipment or medicine is safe to use and does not determine final product disposition.</p>
      </section>

      {/* Bento Cells 3 & 4: Cargo Constraints (Span 6) & Power/Cooling (Span 6) */}
      <section className="bento-col-6 card" aria-label="Cargo Telemetry and Thermal Limits">
          <div className="card-header">
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ThermometerIcon size={18} /> Cargo Thermal Constraints
            </h3>
            <span style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: 'var(--accent-cyan)' }}>
              {cargo.cargo_id}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Cargo Classification:</span>
              <strong style={{ color: 'var(--text-primary)' }}>{cargo.cargo_type}</strong>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Verified Cargo Mass:</span>
              <strong style={{ color: 'var(--text-primary)' }}>{cargo.cargo_kg.toLocaleString()} kg</strong>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Current Sensor Temp:</span>
              <strong
                style={{
                  color:
                    cargo.current_temperature_c === null
                      ? 'var(--status-unknown)'
                      : cargo.current_temperature_c > cargo.safe_temperature_max || cargo.current_temperature_c < cargo.safe_temperature_min
                      ? 'var(--status-critical)'
                      : 'var(--status-safe)',
                  fontSize: '1.1rem',
                }}
              >
                {cargo.current_temperature_c !== null ? `${cargo.current_temperature_c.toFixed(1)}°C` : 'SENSOR UNREACHABLE'}
              </strong>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Mandatory Safe Range:</span>
              <strong style={{ color: 'var(--accent-cyan)' }}>
                {cargo.safe_temperature_min}°C to {cargo.safe_temperature_max}°C
              </strong>
            </div>

            <div style={{ backgroundColor: 'var(--bg-elevated)', padding: '10px', borderRadius: 'var(--radius-sm)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              ℹ️ Exposure values are investigation inputs. Final disposition requires qualified human review under applicable product procedures.
            </div>
          </div>
        </section>

        {/* Column 2: Power, Cooling & Backup Power Status (Bento Span 6) */}
        <section className="bento-col-6 card" aria-label="Reefer Power and Cooling Telemetry">
          <div className="card-header">
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ZapIcon size={18} /> Electrical & Cooling Plant Status
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Freshness: {new Date(incident.runtime_last_updated).toLocaleTimeString()}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Power Grid / Bus State:</span>
              <StatusBadge status={incident.power_state} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Active Compressor Cooling:</span>
              <StatusBadge status={incident.cooling_status} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Backup Power Source:</span>
              <strong>{incident.backup_power_source || 'None / Inoperable'}</strong>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
              <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <BatteryChargingIcon size={16} /> Remaining Backup Runtime:
              </span>
              <strong
                style={{
                  color:
                    incident.backup_runtime_min === null
                      ? 'var(--status-unknown)'
                      : incident.backup_runtime_min < 60
                      ? 'var(--status-critical)'
                      : 'var(--status-safe)',
                  fontSize: '1.05rem',
                }}
              >
                {incident.backup_runtime_min !== null ? `${incident.backup_runtime_min} mins` : 'UNKNOWN (Sensor Offline)'}
              </strong>
            </div>

            <div
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                padding: '10px',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.8rem',
                color: '#fca5a5',
              }}
            >
              ⚠️ <strong>Safety Rule Enforced:</strong> Backup power presence does not infer operational cooling. Cooling is confirmed {incident.cooling_status.toUpperCase()}.
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
