param([string]$Out='dist')
$ErrorActionPreference='Stop'
& ./installer/build.ps1 -Out $Out
$path=(Resolve-Path $Out).Path
Copy-Item Update-QuickWave.ps1,install.sh "$path" -Force
foreach($os in 'macOS','Linux'){
 Compress-Archive -LiteralPath "$path\QuickWave-CustomApp.zip","$path\release.json","$path\install.sh","README.md","media\Unbounded-OFL.txt" -DestinationPath "$path\QuickWave-$os.zip" -Force
}
Get-ChildItem -LiteralPath $path -File | Where-Object Name -Match '^(QuickWave-.*\.(zip|exe)|release.json|Update-QuickWave.ps1|install.sh)$' | Sort-Object Name | ForEach-Object {
 (Get-FileHash -LiteralPath $_.FullName).Hash.ToLowerInvariant()+'  '+$_.Name
} | Set-Content "$path\SHA256SUMS.txt" -Encoding ASCII
