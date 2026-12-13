# 個別学習と操作教材の接続：調査と残作業

2026-12-13。基準 main `84ef4d2b51e3bb932bd767d2818d2641add4cb7e`、関連 Issue #1696。実装、開発環境での検証、本番利用可能は別の状態として扱う。

| 資産 | 現在のコード・検証の範囲 | 接続と残り |
| --- | --- | --- |
| DYNAMIC_V1、希望、候補、計画、実践、提出・評価、次課題、復習 | `personal-learning-*` の application/database/web 経路。#1697 の構造化教材と復習を含む | #1696 の実AI品質評価・実機・認可付き通し検証は未完了 |
| 途中相談・画像相談・LINE・講師レビュー | 既存サービスとテストが存在 | 各経路の本番設定と今回の一連の実証は未確認 |
| 原価管理 | `personal-learning-lesson-candidate.ts` は既存の予約と台帳を経由 | 実Providerでの今回の時間・原価は未計測。ブラウザCPU・保存・通信の利用者別集計は未確認 |
| ブラウザワーカー、レシピ、画像教材 | `capability-browser`、`browser-worker`、`browser-learning-material`。開発用メモ・カタログ・フォームに限定 | 開発/stagingの個別学習へ限定接続。実外部サービスは未接続 |
| Stagehand | PR2文書と probe に合成モデルによる検証あり | 外部サイトでの採用・実行は未確認 |
| 4形式マニュアル | `browser-material-print.tsx` は同じ教材からブラウザ印刷 | PDFファイルの直接保存は未実装・未検証 |
| 字幕・Open JTalk・Azure Speech動画 | 既存教材・版から非同期生成する開発用経路 | 本番利用・全形式の自動選択は未確認。共通エンジンの会話＋図解は制作画面からの手入力が必要 |
| Mimik取り込み | 本人用ライブラリに未検証の操作記録を取り込む | 実受講者への共有・再生は未接続 |
| 再検証・版管理・復旧 | 合成画面に対する報告・定期検証・旧版保持 | 実外部サービスへの適用は未接続 |

GitHub上の最新 Production deployment 成功記録は `ebe7bd62098ff5305f381fb9762bdf23a07d170a`（2026-12-01 UTC）。正式alias、DB、機能フラグ、実稼働は今回確認しておらず、本番利用可能とは判定しない。main のマージだけで本番反映としない。

今回の作業では既存の対象判定を使い、開発用操作と、ChatGPTの基本操作に対する公式資料への参照を区別する。外部画面を操作・検証済みとは扱わない。文書は英語であり、画像付き手順や学習内容の監修の代替ではない。判定の種別と理由だけを既存ログに残し、希望本文は記録しない。動画やAI呼び出しを追加しない。

未完了：実サービスの許可済み1操作と画像付き教材、個別説明との連携、A〜Dの全経路、運営側の判断履歴画面、PDF/動画のデータ互換性、実AIと教育品質、スマートフォン実機、完全な回帰テスト。実AIは承認済みstaging・架空テナント・Provider/モデル・予算と既存の予約経路の確認後に実施する。参考: `ADR_MANABERU_PERSONALIZED_INTERACTIVE_P0.md`、`MANABERU_BROWSER_INTEGRATION_PR4.md`、`MANABERU_BROWSER_RECHECK_PR5.md`、`MANABERU_BROWSER_VIDEO_PR7.md`、`MANABERU_DIALOGUE_DIAGRAM.md`。
