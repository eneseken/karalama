# Karalama kurulumu (Windows 10/11, yönetici izni gerekmez).
# Electron'u bir kereye mahsus indirir, uygulamayı %LOCALAPPDATA%\Karalama klasörüne kurar,
# Windows açılışında başlatır ve çalıştırır. Gerekli: Node.js (npm).
# Notlar ayrı yerde durur (%APPDATA%\Karalama); yeniden kurmak notlara dokunmaz.
$ErrorActionPreference = 'Stop'
$ElectronVersion = '45.6.2'

$Src     = $PSScriptRoot
$Root    = Join-Path $env:LOCALAPPDATA 'Karalama'
$Runtime = Join-Path $Root 'runtime'
$Exe     = Join-Path $Runtime 'Karalama.exe'
$AppDir  = Join-Path $Runtime 'resources\app'

if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw 'Node.js bulunamadı. https://nodejs.org adresinden kurup tekrar deneyin.'
}

# 1) Çalışanı durdur (yalnızca bu kurulumun exe'si)
Get-Process -Name Karalama -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $Exe } | Stop-Process -Force
Start-Sleep -Milliseconds 800
New-Item -ItemType Directory -Force -Path $Root | Out-Null

# 2) Electron (yalnızca ilk kurulumda veya sürüm değişince indirilir)
$have = $null
$verFile = Join-Path $Runtime 'version'
if (Test-Path -LiteralPath $verFile) { $have = (Get-Content -LiteralPath $verFile -Raw).Trim().TrimStart('v') }
if ($have -ne $ElectronVersion -or -not (Test-Path -LiteralPath $Exe)) {
    Write-Host "Electron $ElectronVersion indiriliyor (bir kereye mahsus, ~100 MB)..."
    $tmp = Join-Path $env:TEMP ('karalama-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force -Path $tmp | Out-Null
    & npm.cmd install --prefix $tmp --no-audit --no-fund --loglevel=error "electron@$ElectronVersion"
    if ($LASTEXITCODE -ne 0) { throw 'npm install başarısız oldu.' }
    $pkg  = Join-Path $tmp 'node_modules\electron'
    $dist = Join-Path $pkg 'dist'
    if (-not (Test-Path -LiteralPath (Join-Path $dist 'electron.exe'))) {
        # Yeni Electron sürümleri ikili dosyayı npm install sırasında indirmiyor.
        Push-Location -LiteralPath $pkg
        try { & node.exe install.js } finally { Pop-Location }
    }
    if (-not (Test-Path -LiteralPath (Join-Path $dist 'electron.exe'))) { throw 'Electron indirilemedi.' }
    if (Test-Path -LiteralPath $Runtime) { Remove-Item -LiteralPath $Runtime -Recurse -Force }
    Move-Item -LiteralPath $dist -Destination $Runtime
    Rename-Item -LiteralPath (Join-Path $Runtime 'electron.exe') -NewName 'Karalama.exe'
    Remove-Item -LiteralPath (Join-Path $Runtime 'resources\default_app.asar') -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
}

# 3) Uygulama dosyaları (+ masaüstü katmanı için koffi)
if (Test-Path -LiteralPath $AppDir) { Remove-Item -LiteralPath $AppDir -Recurse -Force }
Copy-Item -LiteralPath (Join-Path $Src 'app') -Destination $AppDir -Recurse
Write-Host 'Bağımlılıklar kuruluyor...'
& npm.cmd install --prefix $AppDir --omit=dev --no-audit --no-fund --loglevel=error
if ($LASTEXITCODE -ne 0) { Write-Warning 'koffi kurulamadı: kart masaüstünde değil, normal pencere gibi davranır.' }

# 4) Windows açılışında başlat + Başlat menüsü kısayolu
$sh = New-Object -ComObject WScript.Shell
foreach ($lnk in @(
    (Join-Path ([Environment]::GetFolderPath('Startup')) 'Karalama.lnk'),
    (Join-Path ([Environment]::GetFolderPath('Programs')) 'Karalama.lnk'))) {
    $s = $sh.CreateShortcut($lnk)
    $s.TargetPath = $Exe
    $s.WorkingDirectory = $Runtime
    $s.IconLocation = Join-Path $AppDir 'icon.ico'
    $s.Description = 'El yazısıyla notlar'
    $s.Save()
}

# 5) Başlat
Start-Process -FilePath $Exe -WorkingDirectory $Runtime
Write-Host ''
Write-Host 'Karalama kuruldu ve başlatıldı.'
Write-Host '  * Ctrl+Alt+N: not penceresi (her yerden)'
Write-Host '  * Masaüstünün sağ üstünde son notlar; tepside simgesi'
Write-Host ("  * Notlar: " + (Join-Path $env:APPDATA 'Karalama\notlar.json'))
