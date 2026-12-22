param(
    [switch]$SelfTest
)

$ErrorActionPreference = "Stop"

try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
} catch {
}

$ScriptDir = $PSScriptRoot
$RootDir = Split-Path -Parent $ScriptDir
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"
$DataDir = Join-Path $BackendDir "data"
$BackendPython = Join-Path $BackendDir ".venv\Scripts\python.exe"
$FrontendModules = Join-Path $FrontendDir "node_modules"

if (-not (Test-Path $DataDir)) {
    New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
}

$BackendOutLog = Join-Path $DataDir "backend.log"
$BackendErrLog = Join-Path $DataDir "backend.err.log"
$FrontendOutLog = Join-Path $DataDir "frontend.log"
$FrontendErrLog = Join-Path $DataDir "frontend.err.log"

$BackendUrl = "http://127.0.0.1:8000"
$BackendHealthUrl = "$BackendUrl/api/health"
$FrontendUrl = "http://127.0.0.1:5173"
$BrowserUrl = "http://localhost:5173"

function Test-PortOpen {
    param([int]$Port)
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
        $connected = $async.AsyncWaitHandle.WaitOne(300, $false)
        if ($connected -and $client.Connected) {
            $client.EndConnect($async)
            return $true
        }
        return $false
    } catch {
        return $false
    } finally {
        $client.Close()
    }
}

function Test-HttpReady {
    param([string]$Url)
    try {
        $resp = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        return ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 400)
    } catch {
        return $false
    }
}

function Stop-ProcessTree {
    param([System.Diagnostics.Process]$Proc, [string]$Label)
    if ($null -eq $Proc) {
        return
    }
    try {
        if (-not $Proc.HasExited) {
            Write-Host "正在停止 $Label (PID $($Proc.Id))..." -ForegroundColor Yellow
            Stop-ChildProcesses -ParentId $Proc.Id
            Stop-Process -Id $Proc.Id -Force -ErrorAction SilentlyContinue
        }
    } catch {
    }
}

function Stop-ChildProcesses {
    param([int]$ParentId)
    try {
        $children = Get-CimInstance -ClassName Win32_Process -Filter "ParentProcessId = $ParentId" -ErrorAction SilentlyContinue
        foreach ($child in $children) {
            Stop-ChildProcesses -ParentId ([int]$child.ProcessId)
            Stop-Process -Id ([int]$child.ProcessId) -Force -ErrorAction SilentlyContinue
        }
    } catch {
    }
}

function Show-LogTail {
    param([string]$Title, [string[]]$Paths)
    Write-Host "`n--- $Title 最近日志 ---" -ForegroundColor Red
    foreach ($p in $Paths) {
        if (Test-Path $p) {
            $tail = Get-Content -Path $p -Tail 20 -ErrorAction SilentlyContinue
            if ($tail) {
                Write-Host "[$p]" -ForegroundColor DarkGray
                $tail | ForEach-Object { Write-Host $_ }
            }
        }
    }
}

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "   NCLEX-RN 2026 模拟题库与 CAT 考评系统 - 一键启动" -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "项目目录：$RootDir"
Write-Host ""

# 1. 自动检查并补装依赖
if (-not (Test-Path $BackendPython)) {
    Write-Host "[检查] 未找到后端虚拟环境，正在运行 uv sync 安装后端依赖..." -ForegroundColor Yellow
    & uv sync --directory $BackendDir
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[错误] 后端依赖安装失败，请检查网络或 uv 是否已安装。" -ForegroundColor Red
        exit 1
    }
}

if (-not (Test-Path $FrontendModules)) {
    Write-Host "[检查] 未找到前端依赖目录，正在运行 npm install 安装前端依赖..." -ForegroundColor Yellow
    & npm --prefix $FrontendDir install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[错误] 前端依赖安装失败，请检查网络或 Node.js 是否已安装。" -ForegroundColor Red
        exit 1
    }
}

$backendProc = $null
$frontendProc = $null

try {
    # 2. 启动或复用后端服务 (8000)
    if ((Test-HttpReady $BackendHealthUrl) -or (Test-PortOpen 8000)) {
        Write-Host "[跳过] 检测到后端端口 8000 已在运行，直接复用。" -ForegroundColor Green
    } else {
        Write-Host "[1/2] 正在启动后台服务 ($BackendUrl)..." -ForegroundColor Cyan
        $backendProc = Start-Process `
            -FilePath $BackendPython `
            -ArgumentList @("-m", "uvicorn", "app.main:app", "--app-dir", "backend", "--host", "127.0.0.1", "--port", "8000") `
            -WorkingDirectory $RootDir `
            -RedirectStandardOutput $BackendOutLog `
            -RedirectStandardError $BackendErrLog `
            -WindowStyle Hidden `
            -PassThru
    }

    # 3. 启动或复用前端服务 (5173)
    if ((Test-HttpReady $FrontendUrl) -or (Test-PortOpen 5173)) {
        Write-Host "[跳过] 检测到前端端口 5173 已在运行，直接复用。" -ForegroundColor Green
    } else {
        Write-Host "[2/2] 正在启动网页界面 ($BrowserUrl)..." -ForegroundColor Cyan
        $viteEntry = Join-Path $FrontendDir "node_modules\vite\bin\vite.js"
        $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
        if ($nodeCmd -and (Test-Path $viteEntry)) {
            $frontendProc = Start-Process `
                -FilePath $nodeCmd.Source `
                -ArgumentList @("node_modules\vite\bin\vite.js", "--host", "127.0.0.1", "--port", "5173") `
                -WorkingDirectory $FrontendDir `
                -RedirectStandardOutput $FrontendOutLog `
                -RedirectStandardError $FrontendErrLog `
                -WindowStyle Hidden `
                -PassThru
        } else {
            $frontendProc = Start-Process `
                -FilePath "cmd.exe" `
                -ArgumentList @("/c", "npm", "--prefix", "frontend", "run", "dev", "--", "--host", "127.0.0.1", "--port", "5173") `
                -WorkingDirectory $RootDir `
                -RedirectStandardOutput $FrontendOutLog `
                -RedirectStandardError $FrontendErrLog `
                -WindowStyle Hidden `
                -PassThru
        }
    }

    # 4. 等待前后端就绪（最多 30 秒）
    Write-Host "正在等待服务就绪..." -ForegroundColor Gray
    $deadline = (Get-Date).AddSeconds(30)
    $backendReady = $false
    $frontendReady = $false

    while ((Get-Date) -lt $deadline) {
        if (-not $backendReady) {
            $backendReady = Test-HttpReady $BackendHealthUrl
        }
        if (-not $frontendReady) {
            $frontendReady = Test-HttpReady $FrontendUrl
        }
        if ($backendReady -and $frontendReady) {
            break
        }
        if ($null -ne $backendProc -and $backendProc.HasExited) {
            Write-Host "[错误] 后端进程意外退出（退出码 $($backendProc.ExitCode)）。" -ForegroundColor Red
            Show-LogTail "后端" @($BackendOutLog, $BackendErrLog)
            exit 1
        }
        if ($null -ne $frontendProc -and $frontendProc.HasExited) {
            Write-Host "[错误] 前端进程意外退出（退出码 $($frontendProc.ExitCode)）。" -ForegroundColor Red
            Show-LogTail "前端" @($FrontendOutLog, $FrontendErrLog)
            exit 1
        }
        Start-Sleep -Milliseconds 500
    }

    if (-not ($backendReady -and $frontendReady)) {
        Write-Host "[错误] 等待服务就绪超时（后端就绪=$backendReady，前端就绪=$frontendReady）。" -ForegroundColor Red
        if (-not $backendReady) { Show-LogTail "后端" @($BackendOutLog, $BackendErrLog) }
        if (-not $frontendReady) { Show-LogTail "前端" @($FrontendOutLog, $FrontendErrLog) }
        exit 1
    }

    Write-Host ""
    Write-Host "启动成功！" -ForegroundColor Green
    Write-Host "  - 后台接口：$BackendHealthUrl (OK)" -ForegroundColor Green
    Write-Host "  - 网页地址：$FrontendUrl / $BrowserUrl (OK)" -ForegroundColor Green

    if ($SelfTest) {
        Write-Host "[自检模式] 前后端健康检查均已通过，即将自动关闭测试进程。" -ForegroundColor Cyan
        exit 0
    }

    Write-Host ""
    Write-Host "默认体验账号：" -ForegroundColor Yellow
    Write-Host "  老师：teacher  /  teacher123 （王老师）"
    Write-Host "  学员：student  /  student123 （林同学）"
    Write-Host ""
    Write-Host "正在自动打开浏览器，请稍候..." -ForegroundColor Cyan
    Start-Process $FrontendUrl

    Write-Host ""
    Write-Host "提示：使用期间请保留本窗口；使用完毕后按 Enter 键即可一键安全关闭系统。" -ForegroundColor Cyan
    [void](Read-Host "按 Enter 键关闭前后端服务")
} finally {
    Stop-ProcessTree -Proc $frontendProc -Label "前端网页服务"
    Stop-ProcessTree -Proc $backendProc -Label "后端接口服务"
    if (-not $SelfTest) {
        Write-Host "系统已安全关闭，欢迎下次使用！" -ForegroundColor Green
    }
}
