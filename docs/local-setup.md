# THAW OR THROW? — Local setup

## Prerequisites

- Windows PowerShell
- Python 3.12 recommended for the pinned backend requirements
- Node.js 18+ and npm

## Backend

From the project root:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Keep `AWS_INTEGRATIONS_ENABLED=false` for local development. AWS settings alone do not create or deploy resources.

Start the API:

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

- OpenAPI docs: `http://localhost:8000/docs`
- Health: `GET /api/v1/health`
- Telemetry reconstruction: `POST /api/v1/incidents/reconstruct-telemetry`
- Allocation: `/api/v1/allocation/evaluate`, `/solve`, and `/compare`
- Event ingestion/report: `POST /api/v1/events/ingest`, `GET /api/v1/events/{stream_id}/report`

The reconstruction response distinguishes actual readings, estimates, and unbounded missing intervals. Interpolation is limited to gaps bounded by actual readings no more than 30 minutes apart. This is a telemetry limit, not a storage limit or safety verdict.

## Frontend

In another PowerShell terminal:

```powershell
Set-Location frontend
npm ci
npm run dev
```

Open `http://localhost:3000`. Vite proxies `/api` requests to `http://localhost:8000`.

## Tests and build

From the project root:

```powershell
pytest backend\tests\ tests\ -q
Set-Location frontend
npm test -- --run
npm run build
```

Latest recorded results: **198 backend tests passed**, **25 frontend tests passed**, and the frontend production build passed.

On the current Windows machine, only Python 3.13 was installed. A fresh environment install was attempted, but the pinned `pydantic-core` dependency was built from source and failed because the Visual C++ linker (`link.exe`) was unavailable. The full backend suite was therefore run with the available system Python environment. Use a supported Python version or install the required C++ build tools, then rerun the tests inside the new environment before relying on it.

For the complete demo walkthrough, API list, limitations, and attribution, see the [README](../README.md).
