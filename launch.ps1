param(
  [switch]$CheckOnly
)

$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

try {
  $Host.UI.RawUI.WindowTitle = 'ORBITAL INVADERS'
} catch {
  # 非対話ホストでは無視
}

$Port = 5173
$Url = "http://localhost:$Port/"
$ProjectDir = $PSScriptRoot
Set-Location -LiteralPath $ProjectDir

# Node.js / Git の標準パスを補完
$extraPaths = @(
  'C:\Program Files\nodejs',
  'C:\Program Files\Git\cmd'
)
foreach ($p in $extraPaths) {
  if ((Test-Path -LiteralPath $p) -and ($env:PATH -notlike "*$p*")) {
    $env:PATH = "$p;$env:PATH"
  }
}

function Write-Step([string]$Message) {
  Write-Host "[ORBITAL INVADERS] $Message" -ForegroundColor Cyan
}

function Write-Warn([string]$Message) {
  Write-Host "[WARN] $Message" -ForegroundColor Yellow
}

function Write-Err([string]$Message) {
  Write-Host "[ERROR] $Message" -ForegroundColor Red
}

function Get-ListeningPids([int]$TargetPort) {
  $pids = @()
  try {
    $conns = Get-NetTCPConnection -LocalPort $TargetPort -State Listen -ErrorAction Stop
    $pids = @($conns | Select-Object -ExpandProperty OwningProcess -Unique)
  } catch {
    # Get-NetTCPConnection が使えない環境向けフォールバック
    foreach ($addr in @('127.0.0.1', '::1')) {
      $client = New-Object System.Net.Sockets.TcpClient
      try {
        $iar = $client.BeginConnect($addr, $TargetPort, $null, $null)
        if ($iar.AsyncWaitHandle.WaitOne(300, $false)) {
          $client.EndConnect($iar)
          $pids += -1
          break
        }
      } catch {
        # 未接続
      } finally {
        $client.Close()
      }
    }
  }
  return $pids
}

function Stop-ExistingViteServer([int[]]$Pids) {
  $stopped = $false
  $escapedDir = [regex]::Escape($ProjectDir)
  foreach ($procId in $Pids) {
    if ($procId -le 0) { continue }
    try {
      $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $procId" -ErrorAction SilentlyContinue
      if ($proc -and $proc.Name -ieq 'node.exe' -and $proc.CommandLine -match 'vite' -and $proc.CommandLine -match $escapedDir) {
        Write-Step "設定・依存関係の更新を反映するため、起動中の開発サーバー (PID: $procId) を再起動します..."
        Stop-Process -Id $procId -Force -ErrorAction Stop
        $stopped = $true
      }
    } catch {
      Write-Warn "既存サーバー (PID: $procId) の停止に失敗しました: $($_.Exception.Message)"
    }
  }
  if ($stopped) {
    Start-Sleep -Milliseconds 800
  }
  return $stopped
}

# Node.js / npm チェック
$npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npmCmd) {
  Write-Err "npm.cmd が見つかりません。Node.js をインストールしてから再実行してください。"
  exit 1
}

$needInstall = -not (Test-Path -LiteralPath (Join-Path $ProjectDir 'node_modules'))
$needRestart = $false
$updated = $false

# 1. Git 更新チェック ＆ 自動反映
$gitCmd = Get-Command git -ErrorAction SilentlyContinue
if ($gitCmd -and (Test-Path -LiteralPath (Join-Path $ProjectDir '.git'))) {
  Write-Step "Git の更新を確認しています..."

  $prevPrompt = $env:GIT_TERMINAL_PROMPT
  $env:GIT_TERMINAL_PROMPT = '0'
  try {
    $upstream = (& git rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>$null)
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($upstream)) {
      Write-Warn "追跡ブランチが設定されていないため、更新チェックをスキップします。"
    } else {
      $upstream = $upstream.Trim()
      $fetchOut = (& git fetch --quiet 2>&1)
      if ($LASTEXITCODE -ne 0) {
        Write-Warn "リモート ($upstream) から最新情報を取得できませんでした。ローカルの状態で起動します。"
      } else {
        $behindRaw = (& git rev-list --count "HEAD..$upstream" 2>$null)
        $behind = 0
        [void][int]::TryParse(($behindRaw -join '').Trim(), [ref]$behind)

        if ($behind -le 0) {
          Write-Step "最新バージョンです ($upstream)。"
        } else {
          Write-Step "$behind 件の更新が見つかりました。最新コードを取得します..."
          $beforeHead = ((& git rev-parse HEAD 2>$null) -join '').Trim()

          $dirty = (& git status --porcelain 2>$null)
          if ($dirty) {
            Write-Warn "未コミットのローカル変更が検出されました。競合しない範囲で更新を試みます..."
          }

          $pullOut = (& git pull --ff-only 2>&1)
          if ($LASTEXITCODE -eq 0) {
            $updated = $true
            $afterHead = ((& git rev-parse HEAD 2>$null) -join '').Trim()
            Write-Step "更新を反映しました。"

            if ($beforeHead -and $afterHead -and ($beforeHead -ne $afterHead)) {
              $logs = (& git log --oneline "$beforeHead..$afterHead" 2>$null)
              foreach ($line in $logs) {
                Write-Host "  + $line" -ForegroundColor Green
              }

              $changedFiles = @(& git diff --name-only $beforeHead $afterHead 2>$null)
              foreach ($file in $changedFiles) {
                if ($file -match '^(package\.json|package-lock\.json)$') {
                  $needInstall = $true
                  $needRestart = $true
                } elseif ($file -match '^vite\.config\.(ts|js|mjs|cjs)$') {
                  $needRestart = $true
                }
              }
            }
          } else {
            Write-Warn "自動更新を適用できませんでした（ローカル変更との競合または分岐）。現在のローカル状態で起動します。"
            foreach ($line in $pullOut) {
              Write-Host "  $line" -ForegroundColor DarkYellow
            }
          }
        }
      }
    }
  } finally {
    if ($null -eq $prevPrompt) {
      Remove-Item Env:\GIT_TERMINAL_PROMPT -ErrorAction SilentlyContinue
    } else {
      $env:GIT_TERMINAL_PROMPT = $prevPrompt
    }
  }
} else {
  Write-Warn "Git リポジトリまたは git コマンドが見つからないため、更新チェックをスキップします。"
}

# 2. 依存パッケージの同期
if ($needInstall) {
  Write-Step "依存パッケージをインストール／更新しています (npm install)..."
  & npm.cmd install
  if ($LASTEXITCODE -ne 0) {
    Write-Err "npm install に失敗しました。"
    exit 1
  }
}

if ($CheckOnly) {
  Write-Step "チェック完了 (updated=$updated, needInstall=$needInstall, needRestart=$needRestart)。"
  exit 0
}

# 3. サーバー起動状態の確認とアプリ起動
$listeningPids = @(Get-ListeningPids -TargetPort $Port)
if ($listeningPids.Count -gt 0) {
  if ($needRestart) {
    $restarted = Stop-ExistingViteServer -Pids $listeningPids
    if ($restarted) {
      $listeningPids = @(Get-ListeningPids -TargetPort $Port)
    }
  }
}

if ($listeningPids.Count -gt 0) {
  if ($updated -and $needRestart) {
    Write-Warn "設定ファイルの更新を反映するには、ポート $Port の既存サーバーを手動で再起動してください。"
  }
  Write-Step "すでに起動中です。ブラウザで $Url を開きます..."
  Start-Process $Url
  if ($updated) {
    Start-Sleep -Seconds 2
  }
  exit 0
}

Write-Step "ORBITAL INVADERS を起動しています... ($Url)"
Write-Host "※ このウィンドウを閉じるとローカルサーバーが停止します。" -ForegroundColor DarkGray
& npm.cmd run dev -- --port $Port --strictPort --open
$devExit = $LASTEXITCODE
if ($devExit -ne 0) {
  Write-Err "起動に失敗しました (終了コード: $devExit)。"
  exit $devExit
}
