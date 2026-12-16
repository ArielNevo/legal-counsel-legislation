# Checks that every file arrived whole:  powershell -ExecutionPolicy Bypass -File server\verify.ps1
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$sha = [Security.Cryptography.SHA256]::Create(); $n = 0; $bad = @()
foreach ($line in [IO.File]::ReadAllLines((Join-Path $root 'MANIFEST.sha256'))) {
  if ($line.Length -lt 67) { continue }
  $want = $line.Substring(0, 64); $name = $line.Substring(66); $n++
  if ($name.StartsWith('./')) { $name = $name.Substring(2) }
  try {
    $s = [IO.File]::OpenRead((Join-Path $root $name.Replace('/', '\')))
    try { $got = [BitConverter]::ToString($sha.ComputeHash($s)).Replace('-', '').ToLower() } finally { $s.Close() }
    if ($got -ne $want) { $bad += "changed: $name" }
  } catch { $bad += "missing or path too long: $name" }
}
$bad | ForEach-Object { Write-Host $_ }
Write-Host "$n files checked, $($bad.Count) problems"
if ($bad.Count -gt 0 -or $n -eq 0) { exit 1 }
