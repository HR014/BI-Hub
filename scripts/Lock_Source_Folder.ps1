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

if ($Lock) {
    Write-Host "Locking main folder (both BI Hub & ERP) for Admin-only editing: $rootDir" -ForegroundColor Cyan
    icacls $rootDir /inheritance:r | Out-Null
    icacls $rootDir /grant:r "Administrators:(OI)(CI)F" "SYSTEM:(OI)(CI)F" "Users:(OI)(CI)RX" | Out-Null
    foreach ($rwDir in @($dataDir, $uploadsDir)) {
        if (Test-Path -LiteralPath $rwDir) {
            icacls $rwDir /grant "Users:(OI)(CI)M" | Out-Null
        }
    }
    Write-Host "Locked Malgudi Hub and ERP (both BI Hub and ERP). Standard Windows users have Read/Execute only; Administrators have Full Control." -ForegroundColor Green
} else {
    Write-Host "Unlocking main folder (both BI Hub & ERP): $rootDir" -ForegroundColor Cyan
    icacls $rootDir /inheritance:e | Out-Null
    icacls $rootDir /reset /T | Out-Null
    Write-Host "Unlocked Malgudi Hub and ERP." -ForegroundColor Green
}
