# Differentiation pass

## Phase 1 — Identity and synthetic scenario
- Status: complete.
- Done: fixed-seed winter-storm scenario with four cargo profiles, linked assets, five facility options, a nearest mandatory-policy block, and a telemetry gap beyond the 30-minute cap. Refreshed outdated journey assertions without dropping behavioral coverage. Source scan leaves the original name only in the permitted footer; README attribution remains to be reviewed in Phase 5.
- Verified: `pytest backend\tests\ tests\ -q` — 198 passed; `npm test -- --run` — 26 passed; `npm run build` — passed.
- Left: validate the entire repository identity/data sweep and update README.

## Phase 2 — Information architecture and layout
- Status: in progress.
- Done: six primary workflow pages are grouped separately from a single “Under the hood” sidebar section; preserved the existing legacy page labels and behavior.
- Done: Storm Watch calm/incident content and the persistent Case Bar are wired to app state; horizontal tabs/golden-path bar are not mounted.
- Verified: `pytest backend\tests\ tests\ -q` — 198 passed; `npm test -- --run` — 26 passed; `npm run build` — passed.
- Left: manually confirm desktop/mobile navigation and check the full text identity sweep.

## Phase 3 — Signature visuals
- Status: complete.
- Done: installed local Bricolage Grotesque and DM Sans fonts; applied indigo/frost/aurora/ember tokens, SVG Thaw Clock styling, snowfall/grain, reduced-motion support, page/card motion, and responsive mobile navigation.
- Done: 10–60 minute what-if control re-runs reconstruction; shipment cards are organized into three review lanes; Recovery Planner includes an SVG site schematic; Recovery Operations presents approval/dispatch/receive actions in a vertical workflow.
- Verified: `pytest backend\tests\ tests\ -q` — 200 passed; `npm test -- --run` — 27 passed; `npm run build` — passed.
- Left: visual/browser review at requested widths.

## Phase 4 — Active-case evidence exports
- Status: complete.
- Done: JSON report now composes active-case telemetry and original readings, exposure ranges, shipment priorities, facility policy evaluations, recovery/approval/dispatch/receive state, and disclosures; added dependency-free multi-page PDF export.
- Verified: report test checks populated reconstruction content, `ESTIMATED` labels, nearest blocked-facility reason, disclosures, and PDF output; existing API integration covers reconstruction, triage, allocation, approval, dispatch acknowledgement, receiver acceptance, and audit report. Phase check: 200 backend passed, 27 frontend passed, build passed.
- Left: backend API has no incident-creation endpoint; the integration test creates its incident payload directly before running the API workflow.

## Phases 4–6
- Status: pending.
- Left: active-case JSON/PDF evidence, API integration test, Python 3.13 clean environment and README, browser QA, then conditional AWS readiness work.
