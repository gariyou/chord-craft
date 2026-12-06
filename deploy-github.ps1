$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir

Write-Host '==================================================' -ForegroundColor Cyan
Write-Host '  ChordCraft - GitHub Pages 自動公開スクリプト' -ForegroundColor Cyan
Write-Host '==================================================' -ForegroundColor Cyan
Write-Host ''

# 0. gh コマンド確認
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    Write-Host '[エラー] GitHub CLI (gh) が見つかりません。' -ForegroundColor Red
    Read-Host 'Enterキーを押すと閉じます'
    exit 1
}

# 1. GitHub ログイン確認
Write-Host '[1/4] GitHub ログイン状態を確認しています...' -ForegroundColor Yellow
gh auth status 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host ''
    Write-Host 'GitHub にログインします。' -ForegroundColor Green
    Write-Host '画面に表示される 8桁のワンタイムコード をコピーして、' -ForegroundColor Green
    Write-Host 'Enter を押すと開くブラウザに貼り付けて承認してください。' -ForegroundColor Green
    Write-Host ''
    gh auth login --hostname github.com --git-protocol https --web
    if ($LASTEXITCODE -ne 0) {
        Write-Host '[エラー] GitHub ログインが完了しませんでした。' -ForegroundColor Red
        Read-Host 'Enterキーを押すと閉じます'
        exit 1
    }
}

$ghUser = (gh api user -q .login 2>$null).Trim()
if (-not $ghUser) {
    Write-Host '[エラー] GitHub ユーザー名を取得できませんでした。' -ForegroundColor Red
    Read-Host 'Enterキーを押すと閉じます'
    exit 1
}
Write-Host "ログイン済みユーザー: $ghUser" -ForegroundColor Green
Write-Host ''

# 2. 最新ビルド＆変更があればコミット
Write-Host '[2/4] Git の状態を確認しています...' -ForegroundColor Yellow
$dirty = git status --porcelain
if ($dirty) {
    git add -A
    git commit -m "Update ChordCraft deployment files" | Out-Null
}

# 3. リポジトリ作成またはプッシュ
Write-Host '[3/4] GitHub リポジトリへプッシュしています...' -ForegroundColor Yellow
$repoName = 'chord-craft'
$remoteUrl = git remote get-url origin 2>$null

if (-not $remoteUrl) {
    # 既に同名リポジトリがあるか確認
    gh repo view "$ghUser/$repoName" 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "既存リポジトリ $ghUser/$repoName に接続します..." -ForegroundColor Cyan
        git remote add origin "https://github.com/$ghUser/$repoName.git"
        git push -u origin main
    } else {
        gh repo create $repoName --public --source=. --remote=origin --push
    }
} else {
    git push -u origin main
}

if ($LASTEXITCODE -ne 0) {
    Write-Host '[エラー] プッシュに失敗しました。上のメッセージを確認してください。' -ForegroundColor Red
    Read-Host 'Enterキーを押すと閉じます'
    exit 1
}

# 4. GitHub Pages (Actions) を有効化
Write-Host ''
Write-Host '[4/4] GitHub Pages (GitHub Actions) を有効化しています...' -ForegroundColor Yellow
gh api --method POST "repos/$ghUser/$repoName/pages" -f build_type=workflow 2>&1 | Out-Null
gh api --method PUT "repos/$ghUser/$repoName/pages" -f build_type=workflow 2>&1 | Out-Null

# 念のためワークフローを手動トリガーして確実にデプロイ開始
Start-Sleep -Seconds 2
gh workflow run deploy.yml 2>&1 | Out-Null

$pageUrl = "https://$ghUser.github.io/$repoName/"

Write-Host ''
Write-Host '==================================================' -ForegroundColor Green
Write-Host '  公開処理が完了しました！（1〜2分で反映されます）' -ForegroundColor Green
Write-Host ''
Write-Host "  公開URL: $pageUrl" -ForegroundColor Yellow
Write-Host ''
Write-Host '  Android の Chrome で上の URL を開き、' -ForegroundColor White
Write-Host '  画面右上の「アプリ追加」をタップするとホーム画面に入ります！' -ForegroundColor White
Write-Host '==================================================' -ForegroundColor Green
Write-Host ''

Start-Process "https://github.com/$ghUser/$repoName/actions"
Read-Host 'Enterキーを押すと閉じます'
