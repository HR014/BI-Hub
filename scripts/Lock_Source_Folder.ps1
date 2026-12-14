[CmdletBinding()]
param(
    [switch]$Lock,
    [switch]$Unlock
)

if (-not ($Lock -xor $Unlock)) {
    Write-Host "Usage: Run as Administrator with either -Lock or -Unlock" -ForegroundColor Yellow
    Write-Host "  .\Lock_Source_Folder.ps1 -Lock"
    Write-Host "  .\Lock_Source_Folder.ps1 -Unlock"
    exit 1
}

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Error "Administrator privileges (password/UAC) required to lock or unlock software source files."
    exit 1
}

$rootDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$hubDir = Join-Path $rootDir "malgudi-hub"
$erpDir = Join-Path $rootDir "erp-system"
$dataDir = Join-Path $hubDir "backend\data"
$uploadsDir = Join-Path $hubDir "frontend\shared\uploads"
$erpTargetDir = Join-Path $erpDir "backend\target"

if ($Lock) {
    Write-Host "Locking main folder (both BI Hub & ERP) for Admin-only editing: $rootDir" -ForegroundColor Cyan
    icacls $rootDir /inheritance:r | Out-Null
    icacls $rootDir /grant:r "Administrators:(OI)(CI)F" "SYSTEM:(OI)(CI)F" "Users:(OI)(CI)RX" | Out-Null
    if (-not (Test-Path -LiteralPath $erpTargetDir)) { New-Item -ItemType Directory -Path $erpTargetDir -Force | Out-Null }
    foreach ($rwDir in @($dataDir, $uploadsDir, $erpTargetDir)) {
        if (Test-Path -LiteralPath $rwDir) {
            icacls $rwDir /grant "Users:(OI)(CI)M" /T /C | Out-Null
        }
    }
    Write-Host "Locked Malgudi Hub and ERP. Source files are Read/Execute only for standard users; data, uploads, and Maven target remain writable so BI Hub & ERP run normally." -ForegroundColor Green
} else {
    Write-Host "Unlocking main folder (both BI Hub & ERP): $rootDir" -ForegroundColor Cyan
    icacls $rootDir /inheritance:e | Out-Null
    icacls $rootDir /reset /T | Out-Null
    Write-Host "Unlocked Malgudi Hub and ERP." -ForegroundColor Green
}
