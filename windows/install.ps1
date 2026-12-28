param(
    [Parameter(Mandatory)]
    [ValidatePattern('^[a-p]{32}$')]
    [string]$ExtensionId
)

$ErrorActionPreference = 'Stop'
$hostName = 'com.sebmandal.chrome_suite'
$folder = Join-Path $env:LOCALAPPDATA 'SebastiansChromeSuiteHost'
$exe = Join-Path $folder 'ChromeSuiteHost.exe'
$manifest = Join-Path $folder 'host.json'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
New-Item -ItemType Directory -Path $folder -Force | Out-Null
& $compiler /nologo /optimize+ "/out:$exe" (Join-Path $PSScriptRoot 'Host.cs')
if ($LASTEXITCODE -ne 0) { throw 'Native host compilation failed.' }

$json = @{
    name = $hostName
    description = 'Fit the foreground Chrome player to its original window'
    path = $exe
    type = 'stdio'
    allowed_origins = @("chrome-extension://$ExtensionId/")
} | ConvertTo-Json
[IO.File]::WriteAllText($manifest, $json, [Text.UTF8Encoding]::new($false))

$key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey("Software\Google\Chrome\NativeMessagingHosts\$hostName")
try { $key.SetValue('', $manifest) } finally { $key.Dispose() }
Write-Output "Installed $hostName for extension $ExtensionId."
