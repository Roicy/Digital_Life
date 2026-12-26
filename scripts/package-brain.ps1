# Build a clean server-only bundle. Existing web/, data/ and .env files are never copied.
param(
    [string]$Python = (Join-Path $PSScriptRoot '..\.venv\Scripts\python.exe'),
    [string]$Output = (Join-Path $PSScriptRoot '..\release\brain')
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$pythonExe = (Get-Command $Python -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$destination = [IO.Path]::GetFullPath($Output)
$build = Join-Path $root 'build\brain'
$stage = Join-Path $build 'dist'
$bundle = Join-Path $stage 'DigitalLifeServer'

# PyInstaller writes only to this project's staging folder.
$env:PYINSTALLER_CONFIG_DIR = Join-Path $build 'cache'
$env:PYTHONUTF8 = '1'
Push-Location -LiteralPath $root
try {
    New-Item -ItemType Directory -Force -Path $build | Out-Null
    $options = @(
        '--name', 'DigitalLifeServer', '--onedir', '--console', '--noupx', '--noconfirm',
        '--specpath', $build, '--workpath', (Join-Path $build 'work'), '--distpath', $stage,
        '--paths', $root, '--hidden-import', 'engineio.async_drivers.aiohttp',
        '--exclude-module', 'funasr', '--exclude-module', 'torch', '--exclude-module', 'edge_tts',
        '--exclude-module', 'pytest', '--exclude-module', 'tkinter',
        (Join-Path $root 'main.py')
    )
    & $pythonExe -m PyInstaller @options
    if ($LASTEXITCODE -ne 0) { throw 'PyInstaller failed' }
    if (Test-Path -LiteralPath $destination) {
        $unexpected = Get-ChildItem -LiteralPath $destination -Force |
            Where-Object { $_.Name -notin @('DigitalLifeServer.exe', '_internal', 'web') }
        if ($unexpected) { throw 'Target contains additional files. Choose a clean -Output folder.' }
    }
    New-Item -ItemType Directory -Force -Path $destination | Out-Null
    Copy-Item -LiteralPath (Join-Path $bundle 'DigitalLifeServer.exe') -Destination $destination -Force
    Copy-Item -LiteralPath (Join-Path $bundle '_internal') -Destination $destination -Force -Recurse
    # Conda keeps extension dependencies outside the base interpreter's DLLs.
    # A venv over Conda can prevent PyInstaller from discovering this directory.
    $pythonBase = & $pythonExe -c 'import sys; print(sys.base_prefix)'
    $condaLib = Join-Path $pythonBase 'Library\bin'
    if (Test-Path -LiteralPath (Join-Path $pythonBase 'conda-meta')) {
        foreach ($lib in @('libexpat.dll','libbz2.dll','ffi.dll','sqlite3.dll','libssl-3-x64.dll',
                           'libcrypto-3-x64.dll','liblzma.dll','zlib.dll')) {
            $source = Join-Path $condaLib $lib
            if (Test-Path -LiteralPath $source) {
                Copy-Item -LiteralPath $source -Destination (Join-Path $destination '_internal') -Force
            }
        }
    }
    Write-Output (Join-Path $destination 'DigitalLifeServer.exe')
}
finally {
    Pop-Location
}
