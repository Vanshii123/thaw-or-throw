import React from 'react';
import { Incident, TelemetryReconstructionResult } from '../../types';
import { ThawClock } from '../layout/CaseBar';

interface OperatorDashboardProps {
  incidents: Incident[];
  pendingApprovals: number;
  activeIncident: Incident;
  scenarioActive: boolean;
  reconstruction: TelemetryReconstructionResult | null;
  onSimulateFailure: () => void;
  onInvestigate: () => void;
}

export const OperatorDashboard: React.FC<OperatorDashboardProps> = ({
  incidents,
  pendingApprovals,
  activeIncident,
  scenarioActive,
  reconstruction,
  onSimulateFailure,
  onInvestigate,
}) => (
  <div className={`storm-watch ${scenarioActive ? 'storm-watch-active' : ''}`}>
    <header className="storm-watch-heading">
      <div>
        <span className="micro-label">SYNTHETIC DEMO · WINTER STORM WATCH</span>
        <h1>Storm Watch</h1>
        <p>Holiday delivery rush · Northwind Basin</p>
      </div>
      <span className="badge badge-cyan">NO LIVE FACILITY CONNECTION</span>
    </header>

    {!scenarioActive ? (
      <section className="storm-state-card calm-state" aria-label="Calm storm watch">
        <div className="snowfall" aria-hidden="true" />
        <div className="storm-state-copy">
          <span className="micro-label">CALM · SYNTHETIC SHIPMENTS</span>
          <h2>Cold chain holding. Storm approaching.</h2>
          <p>Four fictional deliveries are staged at Northwind Cold Hub. Trigger the fixed-seed scenario to inspect a power outage, telemetry gaps, and recovery choices.</p>
          <button className="btn btn-primary storm-primary-action" onClick={onSimulateFailure}>
            Simulate Refrigeration Failure
          </button>
        </div>
        <div className="calm-shipment-list">
          {incidents.map((incident) => (
            <div className="calm-shipment" key={incident.incident_id}>
              <span>{incident.cargo.cargo_type}</span>
              <strong>{incident.cargo.cargo_kg.toLocaleString()} kg</strong>
            </div>
          ))}
        </div>
      </section>
    ) : (
      <section className="storm-state-card incident-state" aria-label="Active synthetic winter-storm incident">
        <div className="storm-incident-copy">
          <span className="badge badge-critical">POWER FAILURE · SIMULATED</span>
          <h2>Winter Storm Power Outage - holiday delivery rush</h2>
          <p>TRK-204 and Northwind Cold Hub · Four linked shipments · Fixed seed 42</p>
          <div className="incident-kpis">
            <div><span>SHIPMENTS IN REVIEW</span><strong>{incidents.length}</strong></div>
            <div><span>PENDING APPROVALS</span><strong>{pendingApprovals}</strong></div>
            <div><span>ACTIVE CASE</span><strong>{activeIncident.incident_id}</strong></div>
          </div>
          <button className="btn btn-primary storm-primary-action" onClick={onInvestigate}>
            Investigate Incident
          </button>
        </div>
        <div className="storm-clock-panel">
          <ThawClock
            lower={reconstruction?.exposure_duration_lower_bound_minutes ?? null}
            upper={reconstruction?.exposure_duration_upper_bound_minutes ?? null}
            threshold={activeIncident.cargo.effective_safe_window_min ?? 60}
            size={148}
          />
          <span className="micro-label">THAW CLOCK · EXPOSURE RANGE</span>
          <p>Configured demo threshold: {activeIncident.cargo.effective_safe_window_min ?? 60} min</p>
        </div>
      </section>
    )}

    <section className="storm-watch-footer" aria-label="Scenario disclosure">
      <strong>SYNTHETIC DEMO</strong>
      <span>Estimates are not sensor readings. Operational review priorities are not product-safety verdicts.</span>
    </section>
  </div>
);
