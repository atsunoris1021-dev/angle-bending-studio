# アングル加工スタジオ (Angle Bending Studio)

油圧アングル加工機「マルチワーカー MW-50」の計算式・定数表（表1）をもとに、**ロ形・コ形・L形**の材料切断全長 $L$ と 90°Vノッチ位置を自動作図・階層フォルダ管理できる Web アプリケーションです。

## 主な機能

- **ダイレクト図面入力**
  - 完成形状図の各辺に配置された数値枠を直接編集し、即座に展開図・ノッチ位置を自動更新
  - **ロ形の合わせ目位置のダイレクト入力**：図面上の赤い合わせ目ハンドルをドラッグ移動（10mm 刻み / `Shift` で 1mm 刻み）、4辺の切替ボタン、または `C=` / `D=` 直接入力に対応
  - 板厚（3t / 4t / 5t / 6t / 8t / 9t）およびアングル材サイズ（25×25×3 〜 75×75×9）に応じた **最小S寸法警告**・**厚板ポンチノッチ特ヒント**
- **3ペイン階層フォルダ管理・案件集計**
  - 親フォルダ・サブフォルダの階層作成／リネーム／削除
  - 図面検索・形状フィルタ（全て／ロ形／コ形／L形）・フォルダ間移動・複製
  - 選択フォルダ配下（サブフォルダ含む）の **総切断長・5.5m / 6.0m 定尺必要本数目安・鋼材サイズ別内訳** を自動集計
- **A4 加工指示書プレビュー＆印刷 / テキストコピー**

## 技術スタック

- **Frontend / Framework**: Next.js (App Router) + React + TypeScript + Tailwind CSS v4
- **Database**: Supabase (PostgreSQL + Row Level Security)
- **Hosting**: Vercel

## ローカル起動手順

```bash
cp .env.example .env.local
# .env.local に NEXT_PUBLIC_SUPABASE_URL と NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY を設定
npm install
npm run dev
```
