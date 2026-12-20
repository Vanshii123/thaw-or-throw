import { Incident, TelemetryPoint } from '../types';

export const SYNTHETIC_SCENARIO_SEED = 42;

export function generateSyntheticTelemetry(
  incident: Incident,
  startedAt: string,
  profileIndex: number,
  seed = SYNTHETIC_SCENARIO_SEED
): TelemetryPoint[] {
  let state = (seed ^ Math.imul(profileIndex + 1, 0x9e3779b9)) >>> 0;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  const belowLimit = incident.cargo.safe_temperature_max - 2 - next() * 0.5;
  const nearLimit = incident.cargo.safe_temperature_max - 1 - next() * 0.5;
  const aboveLimit = incident.cargo.safe_temperature_max + 1 + next();
  const farAboveLimit = incident.cargo.safe_temperature_max + 2 + next();
  const timestamp = (offsetMinutes: number) => (
    new Date(new Date(startedAt).getTime() + offsetMinutes * 60_000).toISOString()
  );
  const actual = (offset: number, temperature: number): TelemetryPoint => ({
    observed_at: timestamp(offset),
    temperature_c: Number(temperature.toFixed(2)),
    source: 'actual',
  });
  const missing = (offset: number): TelemetryPoint => ({
    observed_at: timestamp(offset),
    temperature_c: null,
    source: 'missing_unbounded',
  });

  switch (profileIndex % 4) {
    case 0:
      return [
        actual(0, belowLimit),
        actual(15, nearLimit),
        actual(30, nearLimit),
        actual(45, belowLimit),
      ];
    case 1:
      return [
        actual(0, belowLimit),
        missing(15),
        actual(30, aboveLimit),
      ];
    case 2:
      return [
        actual(0, belowLimit),
        missing(15),
        missing(30),
        missing(45),
        actual(60, farAboveLimit),
      ];
    default:
      return [
        actual(0, belowLimit),
        actual(15, aboveLimit),
        missing(30),
        actual(45, farAboveLimit),
      ];
  }
}
