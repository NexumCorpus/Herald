param([string]$Distro = 'Ubuntu')
$ErrorActionPreference = 'Stop'
$scriptPath = (Resolve-Path (Join-Path $PSScriptRoot 'pipeline.sh')).Path
if ($Distro -notmatch '^[a-zA-Z0-9._-]+$' -or $scriptPath -notmatch '^([a-zA-Z]):[\\]([a-zA-Z0-9._\\-]+)$') {
  throw 'The pipeline must be in a simple Windows workspace path mounted by WSL.'
}
$linuxPath = '/mnt/' + $Matches[1].ToLowerInvariant() + '/' + $Matches[2].Replace('\','/')
$logDir = Join-Path $PSScriptRoot '.logs'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null
$id = [Guid]::NewGuid().ToString('N')
$out = Join-Path $logDir "$id.out"
$err = Join-Path $logDir "$id.err"
$process = Start-Process -FilePath 'wsl.exe' -ArgumentList @('-d',$Distro,'--','bash',$linuxPath) `
  -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
[pscustomobject]@{Pid=$process.Id; Stdout=$out; Stderr=$err}
