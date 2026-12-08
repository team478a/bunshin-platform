## 目的

このPRで解決する課題と、対象Phaseを記載してください。

関連 Issue がある場合は番号を記載してください。終了時・中断時は Issue の状況と次の作業も更新してください。

## 変更内容

- 

## 仕様との対応

参照した仕様・文書・Decisionを記載してください。

- `docs/BUNSHIN_PLATFORM_CODEX_SPEC_V1.md`
- 

## Multi-Bunshin / Tenant影響

- [ ] User間のデータ分離を維持している
- [ ] Bunshin間のMemory・履歴分離を維持している
- [ ] Capability境界を壊していない
- [ ] Provider依存をCoreへ追加していない
- [ ] 該当なし（理由を記載）

## 検証

- [ ] typecheck
- [ ] lint
- [ ] unit test
- [ ] integration test
- [ ] build
- [ ] manual verification

対象コミット、実行コマンドと結果、未実施項目の理由、CI・手動検証の参照先を記載してください。

```text

```

## DB / Migration

- [ ] 変更なし
- [ ] migrationあり
- [ ] migration追加時は `packages/database/src/schema-readiness.ts` の `LATEST_DATABASE_MIGRATION` を更新した
- [ ] disposable DBで `db:migrate:deploy` と `db:assert-ready` を実行した
- [ ] Production適用は Preview → 承認 → migration適用 → readiness確認 → アプリデプロイの順序を確認した
- [ ] rollback方法を確認済み

## Security / Privacy

- [ ] 秘密情報を追加していない
- [ ] 認可・tenant境界を確認した
- [ ] AIへ送信するデータ範囲を確認した
- [ ] 個人情報・Memoryのログ出力を確認した

## 残課題と引き継ぎ

- 現在の状態（実装・検証・本番反映）
- 未完了事項・次に実施する作業
- 再開に必要な条件・参照先（関連 Issue、PR、Runbook など）
