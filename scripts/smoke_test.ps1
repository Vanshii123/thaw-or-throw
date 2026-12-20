param(
    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string]$ApiUrl
)

$baseUrl = $ApiUrl.TrimEnd('/')
$health = Invoke-RestMethod -Method Get -Uri "$baseUrl/api/v1/health"
if ($health.status -ne 'ok') {
    throw "Health check failed: expected status 'ok'."
}

$payload = @{
    incident_id = 'INC-SMOKE-01'
    safe_temperature_max_c = 8
    max_interpolation_gap_minutes = 30
    observations = @(
        @{ observed_at = '2026-12-20T03:00:00Z'; temperature_c = 4 }
        @{ observed_at = '2026-12-20T03:10:00Z'; temperature_c = $null }
        @{ observed_at = '2026-12-20T03:20:00Z'; temperature_c = 9 }
    )
} | ConvertTo-Json -Depth 6

$reconstruction = Invoke-RestMethod `
    -Method Post `
    -Uri "$baseUrl/api/v1/incidents/reconstruct-telemetry" `
    -ContentType 'application/json' `
    -Body $payload

if ($reconstruction.incident_id -ne 'INC-SMOKE-01') {
    throw 'Telemetry reconstruction returned an unexpected incident ID.'
}

Write-Output "Health: $($health.status) ($($health.mode))"
Write-Output "Telemetry reconstruction: $($reconstruction.incident_id)"
