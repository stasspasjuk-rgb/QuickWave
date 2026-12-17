# Run in a disposable, already backed-up Spicetify profile only.
param([Parameter(Mandatory)][string]$Lab,[string]$Bundle='dist')
$ErrorActionPreference='Stop'
$root=(Resolve-Path $Lab).Path
if($root -eq [Environment]::GetFolderPath('ApplicationData') -or $root -ne $env:APPDATA -or
   (spicetify -c) -ne "$root\spicetify\config-xpui.ini" -or
   (spicetify config spotify_path) -ne "$root\Spotify"){throw 'Isolated profile required'}
$app="$root\spicetify\CustomApps\quickwave"
$script=Join-Path $PSScriptRoot '..\Update-QuickWave.ps1'
function Assert-Result($condition,$name){if(!$condition){throw $name};Write-Output "PASS $name"}
function Read-Version { (Get-Content "$app\manifest.json" -Raw | ConvertFrom-Json).version }
$other=@(spicetify config custom_apps | Where-Object {$_ -ne 'quickwave'})
& $script -Action Remove -NoRestart | Out-Null
Assert-Result (!(Test-Path "$app\manifest.json")) 'remove'
& $script -Action Repair -NoRestart -Bundle $Bundle | Out-Null
Assert-Result ((Read-Version) -eq '3.0.2') 'repair'
$bad=Join-Path $root ('bad-'+[guid]::NewGuid())
New-Item $bad -ItemType Directory|Out-Null
Copy-Item "$Bundle\release.json" $bad
Set-Content "$bad\QuickWave-CustomApp.zip" 'invalid'
try{& $script -Action Repair -NoRestart -Bundle $bad | Out-Null;throw 'Accepted invalid ZIP'}
catch{if($_.Exception.Message -notmatch 'SHA-256'){throw}}
Assert-Result ((Read-Version) -eq '3.0.2') 'corrupt download rejected'
$before=(Get-FileHash "$app\index.js").Hash
$cts=New-Object Threading.CancellationTokenSource
try{
 & $script -Action Remove -NoRestart -Cancellation $cts.Token | ForEach-Object {
   if($_ -like '#80 *'){$cts.Cancel()}
 }
 throw 'Cancellation ignored'
}catch{if(!$cts.IsCancellationRequested -or $_.Exception.Message -eq 'Cancellation ignored'){throw}}
Assert-Result (((Get-FileHash "$app\index.js").Hash -eq $before) -and (Test-Path "$root\Spotify\Apps\xpui\spicetify-routes-quickwave.js")) 'cancel after mutation rolls back'
Assert-Result (($other -join '|') -eq (@(spicetify config custom_apps | Where-Object {$_ -ne 'quickwave'}) -join '|')) 'other app list preserved'

$result=& $script -Action Maintain -NoRestart -Bundle $Bundle
Assert-Result ($result -contains 'QuickWave is current') 'healthy installation skipped'
$route="$root\Spotify\Apps\xpui\spicetify-routes-quickwave.js"
Set-Content -LiteralPath $route -Value 'corrupt'
& $script -Action Maintain -NoRestart -Bundle $Bundle | Out-Null
Assert-Result ([IO.File]::ReadAllText($route).Contains([IO.File]::ReadAllText("$app\index.js").Trim())) 'background repair'
