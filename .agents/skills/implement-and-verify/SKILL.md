---
name: implement-and-verify
description: >-
  ORBITAL INVADERS の機能実装、数値変更の反映、UI更新、リファクタリング、および型チェック・ビルド・
  セーブ互換性検証を行うときに使用する。コードを変更するすべての作業で発動する。
---

# Implement & Verify Skill（実装・品質検証担当）

仕様やバランス案を安全にコードへ反映し、ビルドとセーブデータ互換性を保証する手順書。

## 編集対象と責務マップ
- `src/types.ts`: 型定義（`GameState`, `UpgradeId`, `HudSnapshot` など）
- `src/config.ts`: 定数・計算式・アップグレード定義
- `src/storage.ts`: セーブデータの初期値・読込時の後方互換マージ
- `src/game.ts`: ゲームロジック・Canvas描画（肥大化を防ぐため、独立性の高い新機能は `src/` 配下へのモジュール切り出しも検討する）
- `src/main.ts` / `index.html` / `src/style.css`: DOM連携・モーダル・スタイル
- `src/sprites.ts` / `src/audio.ts`: グラフィック・効果音

※ルート直下の `game.js` と `style.css` は旧ファイルのため編集しない。

## 実行手順

1. **変更計画の確認**
   - 変更対象ファイルとデータフロー（`types` → `config` → `storage` → `game` → `main` / `index.html` / `style.css`）を整理してから編集を開始する。

2. **セーブデータ後方互換チェック**
   - `GameState` や `CodexData` や `UpgradeLevels` を変更する場合は、`src/storage.ts` の `createDefaultState()` と `loadGameState()` を必ず更新する。
   - 既存ユーザーが古いセーブデータを持ったまま開いても `undefined` / `NaN` エラーにならず初期値で補完されることを確認する。

3. **実装**
   - 既存のコーディングスタイルと日本語UI表記に合わせる。
   - 数値定数や計算式は極力 `src/config.ts` に集約し、`src/game.ts` へのマジックナンバー直書きを避ける。

4. **検証（必須）**
   - `npm run build` を実行し、TypeScript の型チェック（`tsc --noEmit`）と Vite ビルドがともにエラーなく通ることを確認する。
   - 仕様変更により `index.html` のIDや表示テキストと `src/main.ts` の参照に不整合がないか確認する。

5. **完了報告**
   - 変更したファイル、主な変更内容、ビルド検証結果を簡潔にユーザーへ報告する。
