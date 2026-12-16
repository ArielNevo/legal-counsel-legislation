# A first look on a Windows computer, without installing anything.
# Double click start.cmd, or:  powershell -ExecutionPolicy Bypass -File server\start-windows.ps1
# It answers only this computer (localhost). For the whole office use IIS (web.config) or nginx.
param([int]$Port = 8370, [switch]$NoBrowser)
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\app'))
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.mjs'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json'; '.wasm'='application/wasm'; '.svg'='image/svg+xml'; '.png'='image/png'; '.jpg'='image/jpeg'; '.webp'='image/webp'; '.woff2'='font/woff2'; '.csv'='text/csv; charset=utf-8' }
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
        $r.ContentType = $type; $r.Headers.Add('X-Content-Type-Options', 'nosniff'); $r.Headers.Add('Cache-Control', 'no-cache'); $r.ContentLength64 = $bytes.Length
        if ($c.Request.HttpMethod -ne 'HEAD') { $r.OutputStream.Write($bytes, 0, $bytes.Length) }
      } else { $r.StatusCode = 404 }
    } catch { } finally { $r.Close() }
  }
} finally { $listener.Stop() }
