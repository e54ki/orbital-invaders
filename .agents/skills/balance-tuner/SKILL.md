---
name: balance-tuner
description: >-
  ORBITAL INVADERS の精密な数値バランス調整、Wave難度・DPS・報酬・コスト曲線・Tier統合倍率・転生効率の
  シミュレーションと検証を行うときに使用する。数値調整やインフレ・詰まりポイントの分析依頼で発動する。
---

# Balance Tuner Skill（精密バランス調整・エコノミー担当）

感覚的な数値変更を避け、`src/config.ts` と `src/game.ts` の実数式に基づく計算・シミュレーションで納得感のあるバランス調整を行う手順書。

## 主な調整対象
- `src/config.ts`:
  - 敵ステータス: `getEnemyHp`, `getEnemyReward`, `getEnemyBulletHp`, `getEnemyBulletDamage`
  - 基地火力: `getBulletDamage`, `getFireRate`, `calculateDps`, `UPGRADE_DEFS`
  - ドローン/防衛ライン: `getDroneTierMultiplier`, `getShieldTierMultiplier`, `getDroneInterceptDamage`, `getDroneMaxHp`, `getShieldMaxHp`, `getShieldRegenPerSec`, 統合コスト関数
  - 転生: `PRESTIGE_UNLOCK_WAVE`, `getPendingDarkMatter`, `getDmMultiplier`
- `src/game.ts`:
  - Wave構成（敵数・出現比率）、素材ドロップ確率、オフライン報酬の算出ロジック

## 実行手順

1. **現行数式の抽出**
   - `src/config.ts`（および必要に応じて `src/game.ts`）から対象の計算式と定数を正確に読み取る。

2. **数値シミュレーションの実行**
   - `run_command` で Node.js のワンライナーまたは一時計算スクリプトを実行し、主要マイルストーン（例: Wave 1, 3, 5, 10, 15, 20, 30 や強化Lv帯）ごとの数値を算出する。
   - 必要に応じて以下をチェックする：
     - **TTK（Time To Kill）**: 雑魚・ボス撃破にかかる秒数が極端に短すぎ／長すぎないか
     - **投資回収・コスト曲線**: 次の強化・Tier統合までの所要Wave数が適切か
     - **防衛バランス**: 敵弾HP vs ドローン防空出力、敵弾威力 vs 防衛ライン耐久・回復量
     - **転生インセンティブ**: Wave 5以降のダークマター獲得量が「転生したくなる」水準か

3. **Before / After の提示**
   - 調整案は必ず **変更前の式/数値 → 変更後の式/数値** と **代表的なWave帯での比較表** を添えて提示する。
   - 数値変更がプレイヤーの体感にどう影響するか（「序盤の停滞を解消」「T2統合の達成感を強化」など）を一言で添える。

4. **合意後に反映・検証**
   - ユーザー承認後、`implement-and-verify` の手順に従って反映し、`npm run build` で検証する。
