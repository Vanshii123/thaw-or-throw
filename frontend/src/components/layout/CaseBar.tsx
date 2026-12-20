import React, { useId } from 'react';
import { Assignment, Incident, SyntheticFailureScenario, TelemetryReconstructionResult } from '../../types';

interface CaseBarProps {
  incident: Incident;
  scenario: SyntheticFailureScenario | null;
  reconstruction: TelemetryReconstructionResult | null;
  assignment: Assignment | undefined;
  triageComplete: boolean;
  recoveryPlanned: boolean;
  evidenceCaptured: boolean;
}

interface ThawClockProps {
  lower: number | null;
  upper: number | null;
  threshold: number;
  size?: number;
}

export const ThawClock: React.FC<ThawClockProps> = ({ lower, upper, threshold, size = 58 }) => {
  const gradientId = `thaw-clock-${useId().replace(/:/g, '')}`;
  const radius = 43;
  const circumference = 2 * Math.PI * radius;
  const progress = upper === null ? 0 : Math.min(1, Math.max(0, upper / Math.max(threshold, 1)));
  const rangeLabel = lower === null || upper === null ? 'Awaiting evidence' : `${lower}–${upper} min`;

  return (
    <div className="thaw-clock" style={{ width: size, height: size }}>
      <svg
        viewBox="0 0 100 100"
        role="img"
        aria-label={`Thaw Clock exposure range ${rangeLabel}; configured demo threshold ${threshold} minutes`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--color-ice)" />
            <stop offset="100%" stopColor="var(--color-ember)" />
          </linearGradient>
        </defs>
        <circle className="thaw-clock-track" cx="50" cy="50" r={radius} />
        <circle
          className="thaw-clock-progress"
          cx="50"
          cy="50"
          r={radius}
          stroke={`url(#${gradientId})`}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
          transform="rotate(-90 50 50)"
        />
        <text className="thaw-clock-center" x="50" y="48" textAnchor="middle">
          {upper === null ? '—' : `${Math.round(progress * 100)}%`}
        </text>
        <text className="thaw-clock-caption" x="50" y="62" textAnchor="middle">THAW</text>
      </svg>
      <span className="thaw-clock-range">{rangeLabel}</span>
    </div>
  );
};

export const CaseBar: React.FC<CaseBarProps> = ({
  incident,
  scenario,
  reconstruction,
  assignment,
  triageComplete,
  recoveryPlanned,
  evidenceCaptured,
}) => {
  const stages = [
    { label: 'Investigate', complete: Boolean(reconstruction) },
    { label: 'Triage', complete: triageComplete },
    { label: 'Recover', complete: recoveryPlanned },
    {
      label: 'Operate',
      complete: assignment !== undefined
        && ['approved', 'acknowledged', 'en_route', 'arrived', 'handoff_submitted', 'accepted', 'completed'].includes(assignment.status),
    },
    { label: 'Evidence', complete: evidenceCaptured },
  ];
  const currentIndex = stages.findIndex((stage) => !stage.complete);

  return (
    <section className="case-bar" aria-label="Active case status">
      <div className="case-identity">
        <span className="micro-label">{scenario ? 'ACTIVE SYNTHETIC CASE' : 'STORM WATCH · STANDBY'}</span>
        <strong>{scenario?.incident_id ?? 'No active outage'}</strong>
        <span>{scenario?.scenario_name ?? 'Winter Storm Power Outage - holiday delivery rush'}</span>
        {scenario && <span className="case-asset">{scenario.asset.name} · {incident.cargo.cargo_type}</span>}
      </div>
      <span className="badge badge-cyan">SYNTHETIC DEMO</span>
      <ThawClock
        lower={reconstruction?.exposure_duration_lower_bound_minutes ?? null}
        upper={reconstruction?.exposure_duration_upper_bound_minutes ?? null}
        threshold={incident.cargo.effective_safe_window_min ?? 60}
        size={62}
      />
      <ol className="case-progress" aria-label="Case progress">
        {stages.map((stage, index) => (
          <li
            key={stage.label}
            className={`${stage.complete ? 'done' : ''} ${index === currentIndex ? 'current' : ''}`}
            aria-current={index === currentIndex ? 'step' : undefined}
          >
            <span className="case-progress-dot">{stage.complete ? '✓' : index + 1}</span>
            <span>{stage.label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
};
