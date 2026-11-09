$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$vendor = Join-Path $PSScriptRoot "vendor"
if (-not (Test-Path (Join-Path $vendor "jadeui"))) {
  Write-Error "缺少 vendor/jadeui。请先按 README 的说明放置 JadeUI/JadeView。"
}

$env:PYTHONPATH = $vendor
$env:PYTHONIOENCODING = "utf-8"
$env:PYTHONUTF8 = "1"

python -m PyInstaller --noconfirm --clean --windowed --name LumiShelf `
  --icon "assets/icon.ico" `
  --version-file "assets/version_info.txt" `
  --manifest "assets/app.manifest" `
  --add-data "static;static" `
  --add-data "assets;assets" `
  --add-data "vendor;vendor" `
  --hidden-import jadeui `
  --collect-all jadeui `
  --hidden-import webview.platforms.winforms `
  --hidden-import webview.platforms.edgechromium `
  --collect-submodules webview.platforms `
  --collect-all pythonnet `
  --collect-all clr_loader `
  --collect-all pillow_heif `
  --hidden-import segno `
  --hidden-import send2trash `
  --hidden-import mutagen `
  --exclude-module tkinter `
  --distpath dist --workpath build --specpath build `
  desktop.py

Write-Host "构建完成：dist/LumiShelf/LumiShelf.exe"
