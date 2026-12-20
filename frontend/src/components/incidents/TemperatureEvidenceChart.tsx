import React from 'react';
import { TelemetryReconstructionResult } from '../../types';

interface TemperatureEvidenceChartProps {
  result: TelemetryReconstructionResult;
  thresholdC: number;
  incidentId: string;
}

interface PlotPoint {
  x: number;
  y: number;
  source: 'actual' | 'estimated' | 'missing_unbounded';
  observedAt: string;
  temperature: number | null;
}

export const TemperatureEvidenceChart: React.FC<TemperatureEvidenceChartProps> = ({
  result,
  thresholdC,
  incidentId,
}) => {
  const width = 720;
  const height = 220;
  const left = 42;
  const right = 16;
  const top = 14;
  const bottom = 32;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const timestamps = result.observations.map((point) => new Date(point.observed_at).getTime());
  const numericValues = result.observations.flatMap((point) => (
    point.temperature_c === null ? [] : [point.temperature_c]
  ));
  if (timestamps.length === 0 || numericValues.length === 0) return null;

  const minTime = Math.min(...timestamps);
  const maxTime = Math.max(...timestamps);
  const timeRange = Math.max(maxTime - minTime, 1);
  const minTemp = Math.min(thresholdC, ...numericValues) - 1;
  const maxTemp = Math.max(thresholdC, ...numericValues) + 1;
  const tempRange = Math.max(maxTemp - minTemp, 1);
  const xFor = (value: number) => left + ((value - minTime) / timeRange) * plotWidth;
  const yFor = (value: number) => top + ((maxTemp - value) / tempRange) * plotHeight;
  const points: PlotPoint[] = result.observations.map((point) => ({
    x: xFor(new Date(point.observed_at).getTime()),
    y: point.temperature_c === null ? 0 : yFor(point.temperature_c),
    source: point.source,
    observedAt: point.observed_at,
    temperature: point.temperature_c,
  }));
  const segments: PlotPoint[][] = [];
  let segment: PlotPoint[] = [];
  points.forEach((point) => {
    if (point.temperature === null) {
      if (segment.length > 0) segments.push(segment);
      segment = [];
    } else {
      segment.push(point);
    }
  });
  if (segment.length > 0) segments.push(segment);

  const patternId = `gap-hatch-${incidentId.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const gradientId = `temperature-area-${incidentId.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const thresholdY = yFor(thresholdC);
  const observationWindowMinutes = Math.max(timeRange / 60_000, result.exposure_duration_upper_bound_minutes, 1);
  const envelopeLeftPct = Math.min(100, result.exposure_duration_lower_bound_minutes / observationWindowMinutes * 100);
  const envelopeWidthPct = Math.max(0, Math.min(100 - envelopeLeftPct, (result.exposure_duration_upper_bound_minutes - result.exposure_duration_lower_bound_minutes) / observationWindowMinutes * 100));
  const formatTime = (time: number) => new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div aria-label="Temperature evidence chart">
      <svg
        className="temperature-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Temperature timeline: actual readings are solid, estimated readings are hollow on a dashed line, and missing intervals are hatched."
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--color-ice-cyan)" stopOpacity=".3" />
            <stop offset="100%" stopColor="var(--color-ice-cyan)" stopOpacity=".015" />
          </linearGradient>
          <pattern id={patternId} width="8" height="8" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill="rgba(255,181,71,.035)" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="var(--color-amber)" strokeOpacity=".5" strokeWidth="2" />
          </pattern>
        </defs>
        {[minTemp, (minTemp + maxTemp) / 2, maxTemp].map((value) => (
          <g key={value}>
            <line x1={left} x2={width - right} y1={yFor(value)} y2={yFor(value)} stroke="rgba(183,197,221,.13)" />
            <text className="temperature-chart-label" x={left - 8} y={yFor(value) + 3} textAnchor="end">{value.toFixed(1)}°</text>
          </g>
        ))}
        {result.missing_intervals.map((gap) => {
          const x1 = xFor(new Date(gap.start_at).getTime());
          const x2 = xFor(new Date(gap.end_at).getTime());
          return (
            <rect
              key={`${gap.start_at}-${gap.end_at}`}
              x={Math.min(x1, x2)}
              y={top}
              width={Math.max(Math.abs(x2 - x1), 2)}
              height={plotHeight}
              fill={`url(#${patternId})`}
              stroke="var(--color-amber)"
              strokeOpacity=".28"
            />
          );
        })}
        <line className="temperature-chart-threshold" x1={left} x2={width - right} y1={thresholdY} y2={thresholdY} />
        <text className="temperature-chart-label" x={width - right - 2} y={thresholdY - 5} textAnchor="end" fill="var(--color-amber)">
          THRESHOLD {thresholdC.toFixed(1)}°C
        </text>
        {segments.map((pointsInSegment, index) => {
          if (pointsInSegment.length < 2) return null;
          const linePath = pointsInSegment.map((point, pointIndex) => (
            `${pointIndex === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
          )).join(' ');
          const areaPath = `${linePath} L ${pointsInSegment[pointsInSegment.length - 1].x} ${top + plotHeight} L ${pointsInSegment[0].x} ${top + plotHeight} Z`;
          return <path key={`area-${index}`} d={areaPath} fill={`url(#${gradientId})`} />;
        })}
        {segments.flatMap((pointsInSegment, segmentIndex) => pointsInSegment.slice(1).map((point, pointIndex) => {
          const previous = pointsInSegment[pointIndex];
          const estimatedSegment = previous.source === 'estimated' || point.source === 'estimated';
          return (
            <line
              key={`line-${segmentIndex}-${pointIndex}`}
              x1={previous.x}
              y1={previous.y}
              x2={point.x}
              y2={point.y}
              stroke={estimatedSegment ? 'var(--color-ice-blue)' : 'var(--color-ice-cyan)'}
              strokeWidth="2"
              strokeDasharray={estimatedSegment ? '6 5' : undefined}
            />
          );
        }))}
        {points.map((point) => point.temperature === null ? null : (
          <circle
            key={point.observedAt}
            className={point.source === 'estimated' ? 'temperature-chart-estimated' : 'temperature-chart-actual'}
            cx={point.x}
            cy={point.y}
            r={point.source === 'estimated' ? 5 : 4.5}
          >
            <title>{point.source === 'estimated' ? 'ESTIMATED' : 'ACTUAL'} · {point.temperature.toFixed(1)}°C · {formatTime(new Date(point.observedAt).getTime())}</title>
          </circle>
        ))}
        <text className="temperature-chart-label" x={left} y={height - 9}>{formatTime(minTime)}</text>
        <text className="temperature-chart-label" x={width - right} y={height - 9} textAnchor="end">{formatTime(maxTime)}</text>
      </svg>
      <div className="temperature-chart-legend" aria-label="Chart legend">
        <span><i className="legend-dot legend-actual" />ACTUAL</span>
        <span><i className="legend-dot legend-estimated" />ESTIMATED</span>
        <span><i className="legend-gap" />MISSING</span>
        <span><i className="legend-threshold" />THRESHOLD</span>
      </div>
      <div className="exposure-envelope" aria-label={`Exposure duration envelope: best case ${result.exposure_duration_lower_bound_minutes} minutes; worst case ${result.exposure_duration_upper_bound_minutes} minutes`}>
        <div className="exposure-envelope-labels"><span>BEST-CASE EXPOSURE · {result.exposure_duration_lower_bound_minutes} min</span><span>WORST-CASE EXPOSURE · {result.exposure_duration_upper_bound_minutes} min</span></div>
        <div className="exposure-envelope-track"><span style={{ left: `${envelopeLeftPct}%`, width: `${envelopeWidthPct}%` }} /></div>
        <small>Exposure-duration uncertainty range; not a temperature measurement.</small>
      </div>
    </div>
  );
};
