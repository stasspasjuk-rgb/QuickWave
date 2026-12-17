param(
 [ValidateSet('Install','Update','Repair','Remove','Maintain')] [string]$Action='Update',
 [bool]$AutoUpdate=$false,[switch]$Install,[string]$Bundle,[string]$Setup,[switch]$NoRestart,
 [string]$Language='en',[Threading.CancellationToken]$Cancellation=[Threading.CancellationToken]::None
)
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
if($Install){$Action='Install'}
function Localize($ru,$en){if($Language -eq 'ru'){$ru}else{$en}}
function Stage($value,$ru,$en){
 $Cancellation.ThrowIfCancellationRequested()
 Write-Output ("#{0} {1}" -f $value,(Localize $ru $en))
}
function Get-Remote($url){
 Invoke-RestMethod -UseBasicParsing -Uri $url -TimeoutSec 20 -Headers @{'User-Agent'='QuickWave-Setup'}
}
# Setup hosts PowerShell directly. Keep hashing and ZIP extraction independent
# of the script modules installed in the user's PowerShell environment.
function Get-QuickWaveHash([string]$Path) {
 $sha=[Security.Cryptography.SHA256]::Create()
 try {
   $stream=[IO.File]::OpenRead($Path)
   try { return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','') }
   finally { $stream.Dispose() }
 } finally { $sha.Dispose() }
}
function Unpack-QuickWaveZip([string]$Path,[string]$Destination) {
 if(!('System.IO.Compression.ZipFile' -as [type])){
   Add-Type -AssemblyName System.IO.Compression.FileSystem
 }
 [IO.Compression.ZipFile]::ExtractToDirectory($Path,$Destination)
}
function Check-File($path,$hash){
 if($hash -notmatch '^[0-9a-f]{64}$' -or (Get-QuickWaveHash $path) -ne $hash){throw 'SHA-256 mismatch'}
}
function Invoke-Cli {
 $info=New-Object Diagnostics.ProcessStartInfo
 $info.FileName=$cli
 $info.Arguments=$args -join ' '
 $info.UseShellExecute=$false
 $info.CreateNoWindow=$true
 $info.RedirectStandardOutput=$info.RedirectStandardError=$info.RedirectStandardInput=$true
 $proc=[Diagnostics.Process]::Start($info)
 $proc.StandardInput.Close()
 $stdout=$proc.StandardOutput.ReadToEndAsync()
 $stderr=$proc.StandardError.ReadToEndAsync()
 $proc.WaitForExit()
 $status=$proc.ExitCode
 $proc.Dispose()
 ($stdout.Result+[Environment]::NewLine+$stderr.Result) -split "[\r\n]+" | Where-Object {$_ -match '[a-zA-Z]' -and $_ -notmatch 'Patching files|^[-/|\\] '}
 if($status -ne 0 -or $stdout.Result -match '(?im)^\s*(error|fatal)\s'){throw "Spicetify $args ($status)"}
}
function Read-Release($meta){
 if($meta.tag -notmatch '^v(\d+\.\d+\.\d+)$' -or $meta.draft -or $meta.prerelease){throw 'Invalid QuickWave release'}
 return [version]$Matches[1]
}
function Install-Cli {
 $arch=if($env:PROCESSOR_ARCHITECTURE -eq 'ARM64'){'arm64'}elseif([Environment]::Is64BitOperatingSystem){'x64'}else{'x32'}
 $release=Get-Remote 'https://api.github.com/repos/spicetify/cli/releases/latest'
 $asset=$release.assets | Where-Object name -Like "spicetify-*-windows-$arch.zip" | Select-Object -First 1
 if($asset.browser_download_url -notmatch '^https://github.com/spicetify/(cli|spicetify-cli)/releases/download/' -or $asset.digest -notmatch '^sha256:([a-f0-9]{64})$'){throw 'Spicetify release digest unavailable'}
 $hash=$Matches[1]
 Invoke-WebRequest -UseBasicParsing -TimeoutSec 90 -Uri $asset.browser_download_url -OutFile "$temp\cli.zip"
 Check-File "$temp\cli.zip" $hash
 Unpack-QuickWaveZip "$temp\cli.zip" "$temp\cli"
 if(!(Test-Path "$temp\cli\spicetify.exe")){throw 'Missing spicetify.exe'}
 $Cancellation.ThrowIfCancellationRequested()
 New-Item -ItemType Directory -Force $cliFolder | Out-Null
 foreach($file in Get-ChildItem "$temp\cli"){
   if(!(Test-Path (Join-Path $cliFolder $file.Name))){Copy-Item -LiteralPath $file.FullName -Destination $cliFolder -Recurse}
 }
}
function Set-QuickWaveProtocol {
 $local=Join-Path $env:LOCALAPPDATA 'QuickWave'
 $target=Join-Path $local 'QuickWave-Setup.exe'
 $key='HKCU:\Software\Classes\quickwave'
 if($Action -eq 'Remove'){
   if((Test-Path "$key\shell\open\command") -and (Get-Item "$key\shell\open\command").GetValue('') -eq ('"'+$target+'" "%1"')){
     Remove-Item -LiteralPath $key -Recurse -Force
   }
   if((Test-Path $target) -and $Setup -ne $target){Remove-Item -LiteralPath $target}
   return
 }
 if(!$Setup){return}
 New-Item -ItemType Directory -Force $local | Out-Null
 if($Setup -ne $target){Copy-Item -LiteralPath $Setup -Destination $target -Force}
 New-Item "$key\shell\open\command" -Force | Out-Null
 Set-Item $key -Value 'URL:QuickWave'
 New-ItemProperty $key -Name 'URL Protocol' -Value '' -Force | Out-Null
 Set-Item "$key\shell\open\command" -Value ('"'+$target+'" "%1"')
}
function Set-QuickWaveSchedule([bool]$Enabled) {
 $local=Join-Path $env:LOCALAPPDATA 'QuickWave'
 $target=Join-Path $local 'QuickWave-Setup.exe'
 $enabledFile=Join-Path $local 'automatic.on'
 $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
 $name="QuickWave Updater $sid"
 $service=New-Object -ComObject 'Schedule.Service'
 $service.Connect()
 $folder=$service.GetFolder('\')
 if(!$Enabled){
   if(Test-Path $enabledFile){Remove-Item -LiteralPath $enabledFile}
   if($folder.GetTasks(1) | Where-Object Name -eq $name){$folder.DeleteTask($name,0)}
   return
 }
 if(!(Test-Path $target)){throw 'Install QuickWave Setup first'}
 $task=$service.NewTask(0)
 $task.RegistrationInfo.Description='Check stable QuickWave releases and repair QuickWave while Spotify is closed.'
 $task.Settings.StartWhenAvailable=$true
 $task.Settings.DisallowStartIfOnBatteries=$false
 $task.Settings.StopIfGoingOnBatteries=$false
 $task.Settings.ExecutionTimeLimit='PT15M'
 $task.Settings.MultipleInstances=2
 $task.Principal.UserId=$sid
 $task.Principal.LogonType=3
 $task.Principal.RunLevel=0
 $trigger=$task.Triggers.Create(1)
 $trigger.StartBoundary=(Get-Date).AddMinutes(5).ToString('s')
 $trigger.Repetition.Interval='PT1H'
 $exec=$task.Actions.Create(0)
 $exec.Path=$target
 $exec.Arguments='--maintenance'
 $folder.RegisterTaskDefinition($name,$task,6,$sid,$null,3,$null) | Out-Null
 [IO.File]::WriteAllText($enabledFile,'enabled')
}
function Test-QuickWaveFiles {
 try {
   $route="$spotify\Apps\xpui\spicetify-routes-quickwave"
   $index=[IO.File]::ReadAllText("$app\index.js").Trim()
   if(!$index -or ![IO.File]::ReadAllText("$route.js").Contains($index)){return $false}
   foreach($pair in @(@("$route.json",'manifest.json'),@("$route.css",'style.css'),@("$spotify\Apps\xpui\Extensions\quickwave\quickwave.js",'quickwave.js'))){
     if((Get-QuickWaveHash $pair[0]) -ne (Get-QuickWaveHash "$app\$($pair[1])")){return $false}
   }
   return $true
 }catch{return $false}
}
function Test-SpotifyBusy {
 return ($Action -eq 'Maintain' -and [Diagnostics.Process]::GetProcessesByName('Spotify').Length -gt 0)
}
function Invoke-QuickWave {
 if(Test-SpotifyBusy){Write-Output 'Deferred: Spotify is running';return}
 Stage 5 'Проверяем Spotify Desktop' 'Checking Spotify Desktop'
 $spotify=Join-Path $env:APPDATA 'Spotify'
 $cliFolder=Join-Path $env:LOCALAPPDATA 'spicetify'
 $cli=(Get-Command spicetify.exe -ErrorAction SilentlyContinue).Source
 if(!$cli){$cli=Join-Path $cliFolder 'spicetify.exe'}
 if($Action -ne 'Remove'){
   if(!(Test-Path "$spotify\Spotify.exe") -or !(Test-Path "$spotify\prefs")){
     throw (Localize 'Установите Spotify с spotify.com/download/windows, откройте его и войдите в аккаунт.' 'Install Spotify from spotify.com/download/windows, open it and sign in first.')
   }
   $v=(Get-Item "$spotify\Spotify.exe").VersionInfo.ProductVersion
   Write-Output "Spotify $v"
   if($v -notmatch '^(\d+\.\d+\.\d+)' -or [version]$Matches[1] -lt [version]'1.2.14'){
     throw (Localize 'Обновите Spotify Desktop.' 'Update Spotify Desktop.')
   }
 }
 Stage 15 'Проверяем Spicetify' 'Checking Spicetify'
 if(!(Test-Path $cli)){
   if($Action -eq 'Remove'){throw 'Spicetify missing'}
   Stage 20 'Загружаем Spicetify с GitHub' 'Downloading Spicetify from GitHub'
   Install-Cli
 }
 $config=(& $cli -c | Select-Object -Last 1)
 if(!(Test-Path -LiteralPath $config)){
   Invoke-Cli config spotify_path
   if(!(Test-Path -LiteralPath $config)){throw 'Missing Spicetify config'}
 }
 $base=Split-Path -Parent $config
 $app=Join-Path $base 'CustomApps\quickwave'
 $manifest=Join-Path $app 'manifest.json'
 $installed=if(Test-Path $manifest){try{[version](Get-Content $manifest -Raw|ConvertFrom-Json).version}catch{$null}}
 $files='index.js','style.css','manifest.json','quickwave.js'
 if($Action -ne 'Remove'){
   if((& $cli config spotify_path) -ne $spotify){throw (Localize 'Путь Spicetify не совпадает с папкой Spotify Desktop.' 'Spicetify points to a different Spotify folder.')}
   $cliVersion=(& $cli -v | Select-Object -Last 1)
   Write-Output "Spicetify $cliVersion"
   $ini=Get-Content -LiteralPath $config -Raw
   $matched=$ini -match ('(?m)^version\s*=\s*'+[regex]::Escape($v)+'(\.|$)') -and $ini -match ('(?m)^with\s*=\s*'+[regex]::Escape($cliVersion)+'\s*$')
   $stock=Test-Path "$spotify\Apps\xpui.spa"
   $prepare=$stock -or !$matched -or !(Test-Path "$base\Backup\xpui.spa")
   if($prepare){
     $prefs=Get-Content "$spotify\prefs" | Where-Object {$_ -like 'app.last-launched-version=*'} | Select-Object -Last 1
     if($prefs -notmatch ('^app.last-launched-version="'+[regex]::Escape($v)+'(\.|")')){
       throw (Localize 'Откройте обновлённый Spotify один раз и закройте его. Затем повторите восстановление.' 'Open the updated Spotify once, close it, then retry repair.')
     }
     # Only extend official compatibility to the exact Windows build verified in the isolated profile.
     $tested=$cliVersion -eq '2.46.7' -and $v -in '1.3.13.2972','1.3.14.3042'
     $build=[version]($v.Split('.')[0..2] -join '.')
     if(!$matched -and !$tested -and ($build -gt [version]'1.3.9' -or [version]$cliVersion -lt [version]'2.46.7')){
       $info=Get-Remote "https://api.github.com/repos/spicetify/cli/releases/tags/v$cliVersion"
       if($info.body -notmatch 'Windows/Microsoft Store[^\n]+->\D+(\d+\.\d+\.\d+)' -or [version]$Matches[1] -lt $build){
         throw (Localize "Связка Spotify $v и Spicetify $cliVersion пока не проверена. Обновите Spicetify." "Untested Spotify $v and Spicetify $cliVersion pair. Update Spicetify.")
       }
     }
   }
   Stage 32 'Проверяем версию QuickWave' 'Checking QuickWave release'
   $zip=Join-Path $temp 'app.zip'
   if($Bundle){
     $meta=Get-Content "$Bundle\release.json" -Raw|ConvertFrom-Json
     $version=Read-Release $meta
     Copy-Item "$Bundle\QuickWave-CustomApp.zip" $zip
   }
   if(!$Bundle -or $Action -ne 'Repair' -or $installed -gt $version) {
     try{
       $remote=Get-Remote 'https://api.github.com/repos/stasspasjuk-rgb/QuickWave/releases/latest'
       if($remote.draft -or $remote.prerelease -or $remote.tag_name -notmatch '^v\d+\.\d+\.\d+$'){throw 'Invalid tag'}
       $remoteVersion=[version]$remote.tag_name.Substring(1)
     }catch{if(!$Bundle -or $Action -eq 'Update'){throw};Write-Output 'Using verified bundled release'}
     if($Action -eq 'Maintain' -and !$prepare -and $ini -match '(?m)^custom_apps\s*=.*\bquickwave\b' -and $installed -and $installed -ge $version -and $installed -ge $remoteVersion -and (Test-QuickWaveFiles)){
       Write-Output 'QuickWave is current'
       return
     }
     if(!$Bundle -or $remoteVersion -gt $version){
       $url="https://github.com/stasspasjuk-rgb/QuickWave/releases/download/$($remote.tag_name)"
       $meta=Get-Remote "$url/release.json"
       if($meta -is [byte[]]){$meta=[Text.Encoding]::UTF8.GetString($meta)}
       if($meta -is [string]){$meta=$meta|ConvertFrom-Json}
       $version=Read-Release $meta
       if($version -ne $remoteVersion){throw 'Version mismatch'}
       Invoke-WebRequest -UseBasicParsing -TimeoutSec 90 "$url/QuickWave-CustomApp.zip" -OutFile $zip
     }
   }
   if($installed -and $installed -gt $version){throw 'Refusing downgrade'}
   Stage 45 'Проверяем SHA-256' 'Verifying SHA-256'
   Check-File $zip $meta.sha256
   Stage 48 'Распаковываем QuickWave' 'Extracting QuickWave'
   Unpack-QuickWaveZip $zip "$temp\unpacked"
   $source="$temp\unpacked\quickwave"
   foreach($file in $files){if(!(Get-Item "$source\$file").Length){throw "Missing $file"}}
   if((Get-Content "$source\manifest.json" -Raw|ConvertFrom-Json).version -ne $version.ToString()){throw 'Invalid version'}
 }
 if(Test-SpotifyBusy){Write-Output 'Deferred: Spotify is running';return}
 Stage 60 'Создаём резервную копию' 'Creating backup'
 $backup=Join-Path $base ('QuickWaveBackups\'+[guid]::NewGuid())
 New-Item -ItemType Directory -Path $backup -Force | Out-Null
 Copy-Item -LiteralPath $config -Destination "$backup\config.ini"
 foreach($file in $files){if(Test-Path "$app\$file"){Copy-Item -LiteralPath "$app\$file" -Destination $backup}}
 Write-Output $backup
 if($Action -ne 'Remove' -and $prepare){
   Stage 64 'Обновляем резервную копию Spotify' 'Refreshing Spotify backup'
   if($stock){
     New-Item -ItemType Directory -Path "$backup\stock" | Out-Null
     Copy-Item "$spotify\Apps\*.spa" "$backup\stock"
   }
   Invoke-Cli -n backup
   if(!(Test-Path "$base\Backup\xpui.spa") -or (Get-Content $config -Raw) -notmatch ('(?m)^version\s*=\s*'+[regex]::Escape($v)+'(\.|$)')){throw 'Spotify backup did not refresh'}
   Copy-Item -LiteralPath $config -Destination "$backup\config.ini" -Force
 }
 if(Test-SpotifyBusy){Write-Output 'Deferred: Spotify is running';return}
 try{
   Stage 70 'Настраиваем Custom App' 'Configuring Custom App'
   if($Action -eq 'Remove'){
     Invoke-Cli config custom_apps quickwave-
     foreach($file in $files){if(Test-Path "$app\$file"){Remove-Item -LiteralPath "$app\$file"}}
   }else{
     New-Item -ItemType Directory -Path $app -Force|Out-Null
     foreach($file in $files){Copy-Item -LiteralPath "$source\$file" -Destination $app -Force}
     Invoke-Cli config custom_apps quickwave
   }
   Stage 80 'Применяем изменения' 'Applying changes'
   Invoke-Cli -n apply
   if($Action -ne 'Remove'){
     if(!(Test-QuickWaveFiles)){
       throw 'Spicetify did not load QuickWave'
     }
   }
   Stage 93 'Завершаем настройку' 'Finalizing'
   if(!$NoRestart){
     Set-QuickWaveProtocol
     if($Setup -or $Action -eq 'Remove'){
       Set-QuickWaveSchedule ($AutoUpdate -and $Action -ne 'Remove')
     }
     Invoke-Cli restart
   }
 }catch{
   Write-Output 'Rollback'
   Copy-Item -LiteralPath "$backup\config.ini" -Destination $config -Force
   foreach($file in $files){
     if(Test-Path "$backup\$file"){Copy-Item -LiteralPath "$backup\$file" -Destination $app -Force}
     elseif(Test-Path "$app\$file"){Remove-Item -LiteralPath "$app\$file"}
   }
   if(Test-Path "$backup\stock"){
     Copy-Item "$backup\stock\*.spa" "$spotify\Apps" -Force
   }else{Invoke-Cli -n apply}
   throw
 }
 Write-Output '#100 OK'
}
$temp=Join-Path ([IO.Path]::GetTempPath()) ('QuickWave-'+[guid]::NewGuid())
New-Item -ItemType Directory -Path $temp|Out-Null
try{Invoke-QuickWave}finally{
 if((Split-Path $temp -Leaf) -match '^QuickWave-[a-f0-9-]{36}$'){Remove-Item -LiteralPath $temp -Recurse -Force}
}
