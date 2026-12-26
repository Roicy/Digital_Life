# Run after the frontend build and scripts/package-brain.ps1.
param([string] $Electron = (Join-Path $PSScriptRoot '..\desktop\node_modules\electron\dist'))
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$ver = (Get-Content -Path "$root/desktop/package.json" -Raw | ConvertFrom-Json).version
$dir = "$root/release/windows-" + [guid]::NewGuid().ToString('N').Substring(0,8)
$bundle = "$dir/resources/brain"
$web = "$root/Digital_Body_Web/dist"
if (!(Test-Path "$web/index.html") -or !(Test-Path "$root/release/brain/DigitalLifeServer.exe")) { throw 'Build frontend and server first.' }
if ((Get-Content -LiteralPath "$Electron/version" -Raw).Trim() -ne '45.1.0') { throw 'Use the locked Electron version.' }
New-Item -ItemType Directory -Path $dir -Force | Out-Null
Get-ChildItem -LiteralPath $Electron | Where-Object Name -ne 'resources' | ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination $dir -Recurse
}
Rename-Item -LiteralPath "$dir/electron.exe" -NewName 'Digital Life.exe'
New-Item -ItemType Directory -Path "$dir/resources/app","$bundle/web" -Force | Out-Null
Copy-Item -LiteralPath "$root/desktop/main.cjs","$root/desktop/preload.cjs","$root/desktop/package.json" -Destination "$dir/resources/app"
Copy-Item -LiteralPath "$root/release/brain/DigitalLifeServer.exe","$root/release/brain/_internal" -Destination $bundle -Recurse
Copy-Item -LiteralPath "$web/index.html","$web/sky-friend.svg","$web/cloud.svg","$web/coast.svg" -Destination "$bundle/web"
# Only the current build, even if old chunks survive a locked output directory.
$manifest = Get-Content -LiteralPath "$web/.vite/manifest.json" -Encoding utf8 -Raw | ConvertFrom-Json
New-Item -ItemType Directory -Path "$bundle/web/assets" -Force | Out-Null
$files = foreach ($entry in $manifest.PSObject.Properties) {
    $entry.Value.file
    $entry.Value.css
    $entry.Value.assets
}
foreach ($asset in ($files | Where-Object { $_ } | Sort-Object -Unique)) {
    if ($asset -notmatch '^assets/[A-Za-z0-9._-]+$') { throw 'Unexpected build asset name' }
    Copy-Item -LiteralPath "$web/$asset" -Destination "$bundle/web/assets"
}
Copy-Item -LiteralPath "$root/README.md","$root/LICENSE" -Destination $dir
& "$root/.venv/Scripts/python.exe" -I -B -X utf8 "$PSScriptRoot/third-party/notices.py"
if ($LASTEXITCODE -ne 0) { throw 'Third-party notices generation failed' }
Copy-Item -LiteralPath "$root/release/THIRD-PARTY-NOTICES.txt" -Destination $dir
$unsafe = Get-ChildItem -LiteralPath $dir -Force -File -Recurse | Where-Object Name -Match '^\.env|\.sqlite.*$|\.db$|\.key$|\.vrm$|^portrait\.png$'
if ($unsafe) { throw 'Unexpected data or settings in bundle' }
$zip = "$root/release/Digital-Life-$ver-windows-x64.zip"
Compress-Archive -Path "$dir/*" -DestinationPath $zip -CompressionLevel Optimal -Force
Write-Output "$dir/Digital Life.exe"
Write-Output $zip
