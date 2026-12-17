param([string]$Out='dist')
$ErrorActionPreference='Stop'
node build.mjs
if($LASTEXITCODE){throw 'Build failed'}
node package.mjs $Out
if($LASTEXITCODE){throw 'Packaging failed'}
$ps=(Get-ChildItem "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Management.Automation" -Recurse -Filter System.Management.Automation.dll|Select-Object -First 1).FullName
$wpf="$env:windir\Microsoft.NET\Framework64\v4.0.30319\WPF"
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /codepage:65001 /optimize+ "/reference:$ps" "/reference:$wpf\PresentationFramework.dll" "/reference:$wpf\PresentationCore.dll" "/reference:$wpf\WindowsBase.dll" "/reference:System.Xaml.dll" /win32manifest:installer\app.manifest /win32icon:installer\QuickWave.ico "/resource:installer\QuickWave.ico,QuickWave.ico" "/resource:installer\Setup.xaml,Setup.xaml" "/out:$Out\QuickWave-Setup.exe" "/resource:$Out\QuickWave-CustomApp.zip,QuickWave-CustomApp.zip" "/resource:$Out\release.json,release.json" "/resource:Update-QuickWave.ps1,Update.ps1" ".\installer\Setup.cs"
if($LASTEXITCODE){throw 'Installer compilation failed'}
