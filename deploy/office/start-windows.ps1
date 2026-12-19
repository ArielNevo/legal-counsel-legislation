# A first look on a Windows computer, without installing anything.
# Double click start.cmd, or:  powershell -ExecutionPolicy Bypass -File server\start-windows.ps1
# It answers only this computer (localhost). For the whole office use IIS (web.config) or nginx.
param([int]$Port = 8370, [switch]$NoBrowser)
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\app'))
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.mjs'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json'; '.wasm'='application/wasm'; '.svg'='image/svg+xml'; '.png'='image/png'; '.jpg'='image/jpeg'; '.webp'='image/webp'; '.woff2'='font/woff2'; '.mp4'='video/mp4'; '.vtt'='text/vtt; charset=utf-8'; '.csv'='text/csv; charset=utf-8' }
$listener = New-Object Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "http://localhost:$Port/   (Ctrl+C to stop)"
if (-not $NoBrowser) { Start-Process "http://localhost:$Port/" }
try {
  while ($listener.IsListening) {
    $c = $listener.GetContext(); $r = $c.Response
    try {
      $path = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath).TrimStart('/')
      if ($path -eq '' -or $path.EndsWith('/')) { $path += 'index.html' }
      $file = [IO.Path]::GetFullPath((Join-Path $root $path))
      if ($file.StartsWith($root + [IO.Path]::DirectorySeparatorChar) -and (Test-Path -LiteralPath $file -PathType Leaf)) {
        $bytes = [IO.File]::ReadAllBytes($file); $type = $types[[IO.Path]::GetExtension($file).ToLower()]
        if (-not $type) { $type = 'application/octet-stream' }
        $r.ContentType = $type; $r.Headers.Add('X-Content-Type-Options', 'nosniff'); $r.Headers.Add('Cache-Control', 'no-cache'); $r.Headers.Add('Accept-Ranges', 'bytes')
        # a part of a file: the browser asks for it when someone jumps inside a film
        $a = 0; $z = $bytes.Length - 1
        if ("$($c.Request.Headers['Range'])" -match '^bytes=(\d+)-(\d*)$') {
          $a = [int]$matches[1]; if ($matches[2] -ne '') { $z = [Math]::Min($z, [int]$matches[2]) }
          if ($a -gt $z) { $r.StatusCode = 416; continue }
          $r.StatusCode = 206; $r.Headers.Add('Content-Range', "bytes $a-$z/$($bytes.Length)")
        }
        $r.ContentLength64 = $z - $a + 1
        if ($c.Request.HttpMethod -ne 'HEAD') { $r.OutputStream.Write($bytes, $a, $z - $a + 1) }
      } else { $r.StatusCode = 404 }
    } catch { } finally { $r.Close() }
  }
} finally { $listener.Stop() }
