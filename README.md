# ORBITAL INVADERS

SFスペースインベーダー風のブラウザ放置ディフェンスゲーム（Vite + TypeScript）。

## 主な機能

- **自動迎撃＋クリック砲撃** - 旗艦からの自動射撃に加え、クリックした座標への狙い撃ちや軌道レーザーが使用可能
- **迎撃ドローン（浮遊ビット型）** - 敵弾を優先迎撃し、上位統合（6機 → 上位Tier 1機 / 性能・HP ×7.2倍）に対応
- **多層防衛ライン** - ドロップ素材（チタン装甲片・量子コア・プラズマ結晶）で増設・上位統合（5枚 → 上位Tier 1枚 / 耐久・回復 ×6.2倍）
- **一括強化（+1 / +10 / +100 / MAX）** - クレジットと所持素材に応じたまとめて強化
- **図鑑 ＆ 戦況データ** - 敵艦隊の撃破数・ドロップ素材・到達Tierを記録（転生後も保持）
- **オフライン防衛レポート** - アプリを閉じていた時間（最大24時間）の報酬を復帰時に自動回収
- **ワープ転生（Prestige）** - Wave 5到達で解放、ダークマター獲得で恒久火力アップ

---

## 別PCでの初回セットアップ方法（Windows）

### 1. Git と Node.js をインストール（未導入の場合）

PowerShell を開いて以下を実行します（インストール後は PowerShell を一度開き直してください）：

```powershell
winget install Git.Git
winget install OpenJS.NodeJS.LTS
```

### 2. Git の初回ユーザー設定（未設定の場合）

```powershell
git config --global user.name "e54ki"
git config --global user.email "GitHub登録のメールアドレス"
```

### 3. リポジトリの取得と起動

保存したいフォルダで PowerShell を開き、以下を実行します：

```powershell
git clone https://github.com/e54ki/orbital-invaders.git
cd orbital-invaders
npm install
npm run dev
```

起動したら、ブラウザで `http://localhost:5173/` を開きます。

> PowerShell で `npm` が実行ポリシーによりブロックされる場合は、`npm.cmd install` / `npm.cmd run dev` を使用してください。

---

## 2回目以降の起動・同期手順

### 最新版を取り込んで起動する

```powershell
cd orbital-invaders
git pull
npm run dev
```

※依存パッケージが増えた場合は `npm install` を実行してください。

### 変更した内容をGitHubへ反映する

```powershell
git add .
git commit -m "変更内容のメモ"
git push
```

---

## ダブルクリックから起動する（自動Git更新チェック付き）

プロジェクトフォルダ内の `ORBITAL INVADERS.bat` をダブルクリックすると、以下の処理を自動で行ってアプリを起動します：

1. リモートリポジトリの更新を確認（`git fetch`）
2. 更新があれば自動で反映（`git pull --ff-only`）し、変更内容を表示
3. `node_modules` が未作成、または `package.json` / `package-lock.json` が更新された場合は自動で `npm install` を実行
4. ローカルサーバー（ポート `5173`）を起動してブラウザで `http://localhost:5173/` を開く（すでに起動中の場合はそのままブラウザを開きます。設定や依存が更新された場合は自動で再起動します）

※オフライン時やローカルに競合する変更がある場合は、現在のローカル状態でそのまま安全に起動します。

### デスクトップから起動したい場合

`ORBITAL INVADERS.bat` を右クリック → **「その他のオプションを確認」→「送る」→「デスクトップ (ショートカットを作成)」** でショートカットを作成してください（バッチファイル本体はプロジェクトフォルダ内に置いたままにします）。

---

## 補足

- `node_modules` は `.gitignore` で除外されているため GitHub には含めません。別PCでは `npm install` で `package.json` / `package-lock.json` から自動復元されます。
- セーブデータ（Wave・クレジット・強化・図鑑など）はブラウザの `localStorage` に保存されます（別PCとは自動同期されません）。
- 本番ビルドの確認：

```powershell
npm run build
```
