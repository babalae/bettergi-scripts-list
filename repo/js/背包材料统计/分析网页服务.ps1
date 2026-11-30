param([switch]$NoOpen, [int]$IdleMinutes = 2)

# 在脚本所在目录启动一个只监听本机的静态服务，网页通过 http 打开后即可直接读取 latest_record.txt
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$port = 8600

$page = Get-ChildItem -LiteralPath $root -Filter '*.html' | Select-Object -First 1
if (-not $page) {
    Write-Host '未找到 html 文件'
    exit 1
}

$listener = New-Object Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$port/")

$started = $false
try { $listener.Start(); $started = $true } catch { }

$url = "http://127.0.0.1:$port/"
if (-not $NoOpen) {
    # 系统里 http 链接的默认程序可能不是浏览器，这里优先用 Edge / Chrome 打开
    $exe = @(
        'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
        'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
        'C:\Program Files\Google\Chrome\Application\chrome.exe'
        'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe'
    ) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if ($exe) { Start-Process $exe $url } else { Start-Process $url }
}

if (-not $started) {
    Write-Host '服务已在运行，这里只帮你打开网页。'
    exit 0
}

Write-Host "分析网页服务已启动：$url"
Write-Host '网页会直接读取 latest_record.txt，扫描后刷新页面即可看到最新数据。'
Write-Host "本窗口可最小化或忽略，$IdleMinutes 分钟没人访问会自动退出。"

$mime = @{
    '.html' = 'text/html; charset=utf-8'
    '.htm'  = 'text/html; charset=utf-8'
    '.txt'  = 'text/plain; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.svg'  = 'image/svg+xml'
}

try {
    $deadline = (Get-Date).AddMinutes($IdleMinutes)
    while ($listener.IsListening) {
        $task = $listener.GetContextAsync()

        if ($IdleMinutes -gt 0) {
            $waitMs = [int](($deadline - (Get-Date)).TotalMilliseconds)
            if ($waitMs -lt 500) { $waitMs = 500 }
            # 长时间没人访问，自动退出，避免后台一直挂着
            if (-not $task.Wait($waitMs)) { break }
            $deadline = (Get-Date).AddMinutes($IdleMinutes)
        } else {
            $task.Wait()
        }

        try {
            $ctx = $task.Result
            $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)

            # 页面开着时每 45 秒发一次心跳；页面关掉后心跳停止，服务空闲超时自动退出
            if ($path -eq '/__ping') {
                $resp = $ctx.Response
                $resp.ContentType = 'text/plain; charset=utf-8'
                $resp.Headers.Add('Cache-Control', 'no-store')
                $body = [Text.Encoding]::UTF8.GetBytes('ok')
                $resp.OutputStream.Write($body, 0, $body.Length)
                $resp.OutputStream.Close()
                continue
            }

            if ($path -eq '/' -or $path -eq '') {
                $file = $page.FullName
            } else {
                $file = Join-Path $root ($path.TrimStart('/').Replace('/', '\'))
            }

            $resp = $ctx.Response
            if ($path.Contains('..') -or -not (Test-Path -LiteralPath $file -PathType Leaf)) {
                $resp.StatusCode = 404
                $body = [Text.Encoding]::UTF8.GetBytes('404 Not Found')
                $resp.ContentType = 'text/plain; charset=utf-8'
                $resp.OutputStream.Write($body, 0, $body.Length)
            } else {
                $bytes = [IO.File]::ReadAllBytes($file)
                $ext = [IO.Path]::GetExtension($file).ToLower()
                if ($mime.ContainsKey($ext)) { $resp.ContentType = $mime[$ext] } else { $resp.ContentType = 'application/octet-stream' }
                $resp.Headers.Add('Cache-Control', 'no-store')
                $resp.ContentLength64 = $bytes.Length
                $resp.OutputStream.Write($bytes, 0, $bytes.Length)
            }
            $resp.OutputStream.Close()
        } catch { }
    }
} finally {
    $listener.Stop()
    $listener.Close()
}
