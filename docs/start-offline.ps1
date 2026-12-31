$ErrorActionPreference = 'Stop'
$port = 8765
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$file = Join-Path $root 'offline.html'
if (-not (Test-Path -LiteralPath $file)) {
  Write-Host '找不到 offline.html。請將本啟動程式與 offline.html 放在同一個資料夾。' -ForegroundColor Red
  Read-Host '按 Enter 結束'
  exit 1
}
$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://127.0.0.1:$port/")
try {
  $listener.Start()
} catch {
  Write-Host "無法啟動本機服務：$($_.Exception.Message)" -ForegroundColor Red
  Read-Host '按 Enter 結束'
  exit 1
}
$url = "http://127.0.0.1:$port/offline.html"
Write-Host '個資去識別化工作台 2.0 離線啟動中' -ForegroundColor Green
Write-Host "本機網址：$url"
Write-Host '資料只在本機處理。關閉此視窗即可停止服務。'
Start-Process $url
try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    try {
      if ($ctx.Request.HttpMethod -ne 'GET' -or $ctx.Request.Url.AbsolutePath -ne '/offline.html') {
        $ctx.Response.StatusCode = 404
        $ctx.Response.Close()
        continue
      }
      $bytes = [System.IO.File]::ReadAllBytes($file)
      $ctx.Response.StatusCode = 200
      $ctx.Response.ContentType = 'text/html; charset=utf-8'
      $ctx.Response.ContentLength64 = $bytes.Length
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      $ctx.Response.Close()
    } catch {
      try { $ctx.Response.Abort() } catch {}
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
