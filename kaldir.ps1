# Karalama'yı kaldırır. Notlar (%APPDATA%\Karalama) silinmez; onları da silmek için:
#   powershell -ExecutionPolicy Bypass -File kaldir.ps1 -NotlarDahil
param([switch]$NotlarDahil)
$Root = Join-Path $env:LOCALAPPDATA 'Karalama'
$Exe  = Join-Path $Root 'runtime\Karalama.exe'
Get-Process -Name Karalama -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $Exe } | Stop-Process -Force
Start-Sleep -Milliseconds 800
Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Startup')) 'Karalama.lnk') -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Programs')) 'Karalama.lnk') -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath $Root -Recurse -Force -ErrorAction SilentlyContinue
$data = Join-Path $env:APPDATA 'Karalama'
if ($NotlarDahil) {
    Remove-Item -LiteralPath $data -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host 'Karalama ve notlar kaldırıldı.'
} else {
    Write-Host 'Karalama kaldırıldı. Notların duruyor:'
    Write-Host "  $data"
}
