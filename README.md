# THAW OR THROW?

**When the cold chain breaks, every minute matters.**

THAW OR THROW? is a local cold-chain incident investigation and recovery-coordination prototype. It demonstrates how incomplete temperature telemetry can be reconstructed for operational review, how shipments can be triaged, and how recovery options can be checked against existing allocation and policy logic.

This is a **synthetic demonstration**, not a production service. It does not connect to live facilities, confirm product safety, or determine final disposition of food or medicine.

## Problem and differentiators

Cold-chain power failures can coincide with gaps in temperature records. Treating an estimate as a sensor reading—or treating missing data as proof of safety—can mislead an operational review. This prototype keeps observed readings, interpolated estimates, and unbounded missing intervals distinct.

- Reconstruction interpolates only when actual readings bound a gap within the **30-minute telemetry interpolation cap**.
- Wider or unbounded gaps remain missing and carry uncertainty into the exposure range.
- Shipment triage shows exposure duration, maximum observed temperature, data completeness, evidence quality, and an operational review priority. These priorities are not safety verdicts.
- The existing greedy/global allocation strategies and mandatory policy blocks remain in place. A hard-blocked receiver shows `POLICY_BLOCKED` with its reason.
- Human review remains necessary at recovery and intake steps. No manufacturer storage limits are invented.
- The facility/vehicle incident form and fixed-seed demo scenario generate reproducible synthetic inputs.

## Architecture

```mermaid
flowchart LR
  UI["React + TypeScript operator UI"] -->|"HTTP /api/v1"| API["FastAPI"]
  UI -->|"local synthetic workflow state"| DEMO["Incident, triage, and recovery views"]
  API --> REC["Telemetry reconstruction"]
  API --> ALLOC["Existing allocation and policy services"]
  API --> ACTIONS["Role-protected recovery actions"]
  API --> EVENTS["Event ingestion and audit report"]
  EVENTS --> SQLITE["SQLite event store by default"]
  EVENTS -. "optional when explicitly configured" .-> DDB["DynamoDB adapter"]
```

The reconstruction endpoint is `POST /api/v1/incidents/reconstruct-telemetry`. Allocation endpoints are under `/api/v1/allocation`. Recovery approval, driver acknowledgement, and receiver acceptance are role-protected endpoints under `/api/v1/incidents/{incident_id}`. Event ingestion and stream reports are under `/api/v1/events`.

AWS CDK and adapter code exist in the repository, but this walkthrough runs locally. No AWS resources are deployed or verified by the commands below. AWS integrations are disabled by default.

## Stack

- **Frontend:** React 18, TypeScript, Vite, Vitest, and locally bundled Bricolage Grotesque, DM Sans, and JetBrains Mono fonts.
- **Backend:** Python, FastAPI, Pydantic, pytest, and SQLite event persistence by default.
- **AWS preparation:** one Python 3.12 Lambda (FastAPI via Mangum) behind an HTTP API, with ephemeral SQLite in `/tmp`; SAM template is provided but not deployed.

## Windows PowerShell setup and run

Use Python 3.12 for the pinned backend requirements where available. Node.js 18+ and npm are required.

```powershell
# From the project root
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt

# Install the locked frontend dependencies
Set-Location frontend
npm ci
```

Start the backend in one PowerShell terminal from the project root:

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

Start the frontend in a second terminal:

```powershell
Set-Location frontend
npm run dev
```

The frontend is served at `http://localhost:3000`; Vite proxies `/api` requests to `http://localhost:8000`. Open the API documentation at `http://localhost:8000/docs` and check `GET /api/v1/health`.

### Two-minute demo

1. Open **Overview** and review the synthetic incident context.
2. Open **Incident Investigation**. Select a facility or refrigerated vehicle and an incident start time, then click **Trigger simulated power failure**. The fixed-seed scenario links the shipments on that asset.
3. Click **Investigate Incident**. Review the timeline chart: actual readings are solid, estimated readings are hollow on a dashed segment, and missing intervals are hatched. Check data completeness, exposure bounds, and the linked shipment summaries.
4. Click **Find Recovery Options**. Compare the facilities and inspect the visible `POLICY_BLOCKED` reason; a blocked choice remains blocked.
5. Open **Shipment Triage** to compare operational review priorities. `UNDER REVIEW` means evidence is insufficient, not that a product is safe or unsafe.
6. Use **Recovery Operations**, **Dispatch Tracking**, and **Receiver Intake Portal** to inspect the human-reviewed workflow. Open **Evidence & Audit** and download the JSON evidence report or its PDF export.

All demo telemetry is generated locally. The scenario uses seed `42`; selecting the same asset and start time reproduces its telemetry profile.

## API reference

The authoritative, interactive OpenAPI reference is `http://localhost:8000/docs`.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/health` | Service health, including `local` or `aws-lambda` mode |
| `POST` | `/api/v1/incidents/reconstruct-telemetry` | Return source-labelled observations, gaps, exposure bounds, and uncertainty |
| `POST` | `/api/v1/allocation/evaluate` | Evaluate one incident against receiver candidates |
| `POST` | `/api/v1/allocation/solve` | Run the selected existing fleet allocation strategy |
| `POST` | `/api/v1/allocation/compare` | Compare greedy and global allocation |
| `POST` | `/api/v1/incidents/{incident_id}/approve` | Approver-only recovery decision |
| `POST` | `/api/v1/incidents/{incident_id}/acknowledge` | Driver-only dispatch acknowledgement |
| `POST` | `/api/v1/incidents/{incident_id}/accept` | Receiver-only delivery acceptance |
| `POST` | `/api/v1/events/ingest` | Validate and ingest an event |
| `GET` | `/api/v1/events/{stream_id}/report` | Read audit events for an event stream |

## Tests and verification commands

From the project root:

```powershell
pytest backend\tests\ tests\ -q
Set-Location frontend
npm test -- --run
npm run build
```

Current verification: backend **201 passed** (3 warnings); frontend **27 passed**; TypeScript check and Vite production build passed. Backend tests ran under the available system Python 3.13, not inside a fresh virtual environment. These are local checks, not a production-readiness claim.

## AWS deployment preparation

The SAM template describes only an HTTP API and a single Lambda. SQLite is written under `/tmp` and is ephemeral; it is not durable storage. The Lambda health endpoint reports `mode: "aws-lambda"`; local mode reports `mode: "local"`. Use `requirements-lambda.txt` with `sam build --manifest` so CDK and test dependencies from the general requirements are not installed into the Lambda package.

Before attempting a local SAM build, ensure several GB of free disk space and Python 3.12 are available. The Lambda dependencies target Python 3.12 wheels; a Python 3.13-only host needs Python 3.12 installed or Docker Desktop with `sam build --use-container`.

```mermaid
flowchart LR
  Browser["Amplify static frontend<br/>VITE_API_BASE_URL"] -->|"HTTPS"| API["API Gateway HTTP API"]
  API --> Lambda["One Python 3.12 Lambda<br/>Mangum + FastAPI"]
  Lambda --> Temp["SQLite in /tmp<br/>ephemeral"]
```

**Deployed on AWS: none confirmed; currently NOT deployed: everything else.**

Deploy only when you are ready to create billable resources. The following Windows PowerShell sequence uses an initial placeholder CORS origin, then updates it after Amplify provides the real site URL.

```powershell
# From the repository root; configure AWS credentials and the desired region first.
sam build --template-file template.yaml --manifest requirements-lambda.txt
sam deploy --guided
# In the guided prompts, use stack name thaw-or-throw-demo and the default
# AmplifyUrl https://example.invalid for this initial API deployment.
# Select CAPABILITY_IAM when SAM asks for deployment capabilities.

# Read the API URL from the deployed stack.
$apiUrl = aws cloudformation describe-stacks `
  --stack-name thaw-or-throw-demo `
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" `
  --output text
Write-Output $apiUrl

# Configure the frontend to call that API, then create the static bundle.
Set-Location frontend
$env:VITE_API_BASE_URL = $apiUrl
npm ci
npm run build
Compress-Archive -Path .\dist\* -DestinationPath ..\thaw-or-throw-frontend.zip -Force
Set-Location ..
```

In the AWS Amplify console, choose **Deploy without Git**, upload `thaw-or-throw-frontend.zip`, and note the resulting HTTPS site URL. Then set CORS to that exact origin and redeploy:

```powershell
$amplifyUrl = 'https://main.example.amplifyapp.com'
sam build --template-file template.yaml --manifest requirements-lambda.txt
sam deploy `
  --stack-name thaw-or-throw-demo `
  --capabilities CAPABILITY_IAM `
  --parameter-overrides "AmplifyUrl=$amplifyUrl"
```

After redeploying, verify the site and API. To remove the SAM stack:

```powershell
sam delete --stack-name thaw-or-throw-demo
```

The API Gateway and Lambda configuration avoids databases and other application services, but requests, logs, and data transfer can still incur charges. Check current AWS pricing, deploy in a region you choose, and run `sam delete` when finished. Amplify hosting is a separate resource and must be deleted separately if no longer needed. No deployment, URL, or cost outcome is claimed here.

Fallback configuration is included for Vercel (`frontend/vercel.json`) and Render (`render.yaml`, Python 3.12). Set `VITE_API_BASE_URL` to the separately hosted API URL on the frontend host.

## Synthetic-data disclosure and known limitations

- Incidents, temperature readings, receiver capacities, and workflow content in the UI are synthetic demo data. The fixed-seed telemetry is for exercising investigation UX, not a real-world model validation.
- The **30-minute cap is a telemetry interpolation limit only**. A gap above that cap remains unbounded missing; the cap is not a safety limit or a claim about product storage requirements.
- Exposure durations and uncertainty ranges are evidence inputs for qualified operational review. They do not establish safe/unsafe status or final product disposition.
- The estimated remaining cooling window is shown only when the existing thermal model supplies a value. No manufacturer storage limits are inferred.
- The UI workflow is local demo state. The API recovery action endpoints are role-protected examples; the app is not a live dispatch or facility-control system.
- AWS integration is disabled by default. No live AWS, hosted production environment, or deployment is claimed.
- The AWS architecture screen is an illustrative, hard-coded demo trace and metrics view; it does not query AWS or verify deployed resources.
- Legacy CDK stacks and live-verification scripts remain in the repository but are not part of this SAM configuration and were not run or verified.
- A fresh backend virtual-environment install was not completed on this machine because the disk ran out of space. Use the Python 3.12 setup above and verify the install in an environment with sufficient free disk space.
- `npm install` reported **8 audit advisories (4 moderate, 1 high, 3 critical)** during this pass. They have not been addressed.
- The browser download event was not observable in the integrated browser runner. The report builder content and the Blob/link click lifecycle are covered by frontend tests; a browser download event was not independently confirmed here.
- Responsive overflow checks found no horizontal overflow at effective CSS widths of 376, 768, and 1366 pixels. The browser harness rounded the requested 375-pixel width to 376 pixels.

## Attribution

This project is an adaptation of the original **ColdRescue** repository. The original project and its contributors are credited for the cold-chain recovery, allocation, policy, and workflow foundations. THAW OR THROW? adds the synthetic telemetry-reconstruction and investigation experience described here; it does not claim ownership of those original foundations.
