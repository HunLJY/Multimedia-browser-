$ErrorActionPreference = "SilentlyContinue"
$ruleName = "LumiShelf LAN 8900-8939"
$appRule = "LumiShelf App (Hun)"
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    $quotedScript = '"' + $PSCommandPath + '"'
    Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File $quotedScript"
    exit
}

netsh advfirewall firewall delete rule name="$ruleName" | Out-Null
netsh advfirewall firewall add rule name="$ruleName" dir=in action=allow protocol=TCP localport=8900-8939 profile=any | Out-Null
$exe = Join-Path $PSScriptRoot "LumiShelf.exe"
if (Test-Path -LiteralPath $exe) {
    netsh advfirewall firewall delete rule name="$appRule" | Out-Null
    netsh advfirewall firewall add rule name="$appRule" dir=in action=allow program="$exe" profile=any | Out-Null
}

Add-Type -AssemblyName PresentationFramework
[System.Windows.MessageBox]::Show("LumiShelf LAN access allowed (TCP 8900-8939). Reopen the QR URL on your phone.", "LumiShelf", "OK", "Information") | Out-Null
