'use client';
import { useRef, useState } from 'react';
import type { PilotOperation } from '@bunshin/application';
import {
  availablePilotOperation,
  createPilotOperationCommand,
  pilotOperationsSnapshot,
  submitPilotOperation,
  type PilotOperationsSnapshot,
} from './pilot-operations-client';

const fixedStartChecks = [
  '3件の学習Definitionが運営者により承認済み',
  '内部参加者1〜3名のEnrollment・Seatが準備済み',
  '各内部参加者の本人Profileが準備済み',
  '対象Programと一致するCall Admission・価格設定を確認済み',
  'PERSONAL_LEARNING_PILOT / PERSONAL_LEARNING_PRODUCTION_CLOSED_PILOT がOFF',
  'DEFINITION_ADMIN / PROFILE_PREPARATION / PARTICIPANT_PREPARATION の各準備flagがOFF',
];
const dynamicStartChecks = [
  'DYNAMIC_V1・許可リスト・内部Seatの対応が一致している',
  '内部参加者1〜3名がACTIVEで、Wave上限内',
  '未精算Callが0件',
  '対象Programと一致するCall Admission・価格設定・予約上限を確認済み',
  'PERSONAL_LEARNING_PILOT / PERSONAL_LEARNING_PRODUCTION_CLOSED_PILOT がOFF',
  'DEFINITION_ADMIN / PROFILE_PREPARATION / PARTICIPANT_PREPARATION の各準備flagがOFF',
];
const startChecksForMode = (mode: PilotOperationsSnapshot['learningMode']) =>
  mode === 'DYNAMIC_V1' ? dynamicStartChecks : fixedStartChecks;
const featureLabels = {
  conversation: '本人との対話',
  multiTopic: '複数テーマ学習',
  lineLearning: 'LINE学習',
  extendedScope: '拡張範囲',
  learningNudges: '学習の声かけ',
} as const;
const featureDescriptions = {
  conversation: '受講者が同じスレッドで追加相談できます。AI利用上限・費用設定が別途必要です。',
  multiTopic: '目標・計画・会話をテーマごとに分けます。',
  lineLearning: 'LINEで届いた本文・画像を使った学習を有効にします。',
  extendedScope: 'AIの実践支援で扱う範囲を広げます。',
  learningNudges: '受講状況に応じた学習の声かけを有効にします。',
} as const;

export function PilotOperationsCard({
  serviceSlug,
  isolatedEvaluation = false,
}: {
  serviceSlug: string;
  isolatedEvaluation?: boolean;
}) {
  const endpoint = `/api/services/${encodeURIComponent(serviceSlug)}/ai-training/pilot-operations`;
  const [snapshot, setSnapshot] = useState<PilotOperationsSnapshot | null>(null);
  const [evidence, setEvidence] = useState('');
  const [checks, setChecks] = useState<boolean[]>(fixedStartChecks.map(() => false));
  const [learningMode, setLearningMode] =
    useState<PilotOperationsSnapshot['learningMode']>('FIXED_DEFINITIONS_V1');
  const [learningFeatures, setLearningFeatures] = useState<
    PilotOperationsSnapshot['learningFeatures']
  >({
    conversation: false,
    multiTopic: false,
    lineLearning: false,
    extendedScope: false,
    learningNudges: false,
    toolUpdates: false,
  });
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState('まず現在の状態を確認してください。');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(false);
  const pending = useRef<PilotOperation | null>(null);
  const lock = useRef(false);

  async function refresh() {
    if (lock.current || pending.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const response = await fetch(endpoint, { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw new Error('unavailable');
      const body = (await response.json()) as { data?: unknown };
      const current = pilotOperationsSnapshot(body.data);
      if (!current) throw new Error('invalid receipt');
      setSnapshot(current);
      setLearningMode(current.learningMode);
      setLearningFeatures(current.learningFeatures);
      setEvidence('');
      setConfirmed(false);
      setChecks(startChecksForMode(current.learningMode).map(() => false));
      const action = availablePilotOperation(current);
      const revisionRepair =
        action === 'STOP' && !current.started && !current.operationRevisionValid;
      setMessage(
        revisionRepair
          ? '停止中ですが運用管理状態の再確定が必要です。開始せず、停止状態だけを再確定します。'
          : action === 'STOP'
            ? '開始済みです。停止はPilot実行flagがONでも実行できます。'
            : action === 'START'
              ? '停止中・未開始です。開始前提を確認してください。'
              : action === 'INITIALIZE'
                ? 'Programはありますが未初期化です。対象と初期化内容を確認してください。'
                : '操作可能な状態ではありません。',
      );
    } catch {
      setSnapshot(null);
      setMessage('状態を確認できませんでした。権限・運用設定を確認してください。');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function submit(
    action: 'INITIALIZE' | 'START' | 'STOP' | 'SET_LEARNING_MODE' | 'SET_LEARNING_FEATURES',
    value?: unknown,
  ) {
    if (lock.current) return;
    const allStartChecks = action !== 'START' || checks.every(Boolean);
    const acknowledged = action === 'START' ? allStartChecks : confirmed;
    const revisionRepair =
      action === 'STOP' && snapshot?.started === false && !snapshot.operationRevisionValid;
    const command =
      pending.current ??
      createPilotOperationCommand(snapshot, action, evidence, acknowledged, value);
    if (!command) return;
    pending.current = command;
    lock.current = true;
    setBusy(true);
    setRetry(false);
    const result = await submitPilotOperation(endpoint, command);
    lock.current = false;
    setBusy(false);
    if (result.result === 'RETRY') {
      setRetry(true);
      setMessage('結果を確認できません。同じ操作ID・同じ内容で再送して確認してください。');
      return;
    }
    pending.current = null;
    setSnapshot(null);
    setConfirmed(false);
    setChecks(snapshot ? startChecksForMode(snapshot.learningMode).map(() => false) : []);
    setMessage(
      result.result === 'SAVED'
        ? action === 'START'
          ? '開始状態を再取得して確認しました。実運用の監視・停止担当はRunbookに従ってください。'
          : action === 'STOP'
            ? revisionRepair
              ? '停止状態を再確定し、運用管理状態が正常になったことを確認しました。開始はしていません。'
              : '停止状態を再取得して確認しました。送信済みCallのdrain確認は別途必要です。'
            : action === 'INITIALIZE'
              ? '初期化状態を再取得して確認しました。開始はしていません。'
              : '設定変更を再取得して確認しました。'
        : (result.message ?? '操作を確認できませんでした。状態を再取得してください。'),
    );
  }

  const action = availablePilotOperation(snapshot);
  const revisionRepair =
    action === 'STOP' && snapshot?.started === false && !snapshot.operationRevisionValid;
  const canConfigure =
    snapshot?.initialized === true &&
    snapshot.status === 'SUSPENDED' &&
    !snapshot.enabled &&
    snapshot.operationRevisionValid;
  const evidenceValid = /^[a-zA-Z0-9_.:-]{1,100}$/.test(evidence);
  const startChecks = isolatedEvaluation
    ? [
        dynamicStartChecks[0],
        '対象の架空受講者1名のEnrollmentと内部Seatを確認済み',
        dynamicStartChecks[2],
        dynamicStartChecks[3],
        '検証対象・24時間の実行期限・5ドルの累計上限を確認済み',
        dynamicStartChecks[5],
      ]
    : startChecksForMode(snapshot?.learningMode ?? 'FIXED_DEFINITIONS_V1');
  return (
    <section className="card stack">
      <h2>Wave 0の初期化・開始・停止</h2>
      <p>
        変更前に最新状態を取得します。開始は本番開始承認ではありません。STOPは実行flagの状態に関係なく操作できますが、送信済み処理の取消・drain完了を保証しません。
      </p>
      <p role="status">{message}</p>
      <button type="button" disabled={busy || retry} onClick={() => void refresh()}>
        現在の状態を確認
      </button>
      {snapshot && (
        <p>
          Program: {snapshot.exists ? 'あり' : 'なし'} / 状態: {snapshot.status} / 初期化:
          {snapshot.initialized ? '済み' : '未'} / 開始履歴: {snapshot.started ? 'あり' : 'なし'} /
          実行: {snapshot.enabled ? 'ON' : 'OFF'} / モード: {snapshot.learningMode} / 未精算Call:
          {snapshot.openCallCount} / 実践保存: {snapshot.practiceStorageEnabled ? 'ON' : 'OFF'} /
          運用管理状態:
          {snapshot.operationRevisionValid ? '正常' : '再確定が必要'}
        </p>
      )}
      {snapshot && (
        <section aria-label="対象Programの機能状態" className="stack">
          <h3>対象Programの機能</h3>
          <p>このサービス専用Programの状態です。他のサービス・Programには反映されません。</p>
          <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {Object.entries(featureLabels).map(([key, label]) => (
              <li key={key}>
                {label}:{' '}
                {snapshot.learningFeatures[key as keyof typeof snapshot.learningFeatures]
                  ? 'ON'
                  : 'OFF'}
              </li>
            ))}
          </ul>
        </section>
      )}
      {canConfigure && (
        <fieldset className="stack">
          <legend>停止中のProgram機能設定</legend>
          <p>
            スイッチを切り替えたあと、内容を確認して保存してください。稼働中は誤操作防止のため変更できません。
          </p>
          <label>
            学習モード
            <select
              value={learningMode}
              disabled={busy || retry}
              onChange={(event) => setLearningMode(event.target.value as typeof learningMode)}
            >
              <option value="FIXED_DEFINITIONS_V1">固定Definition方式</option>
              <option value="DYNAMIC_V1">動的学習方式</option>
            </select>
          </label>
          {Object.entries(featureLabels).map(([key, label]) => (
            <div
              key={key}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '1rem',
              }}
            >
              <div>
                <strong>{label}</strong>
                <p style={{ margin: '0.25rem 0' }}>
                  {featureDescriptions[key as keyof typeof featureDescriptions]}
                </p>
                <span>{learningFeatures[key as keyof typeof learningFeatures] ? 'ON' : 'OFF'}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-label={label}
                aria-checked={learningFeatures[key as keyof typeof learningFeatures]}
                disabled={busy || retry}
                onClick={() =>
                  setLearningFeatures((current) => ({
                    ...current,
                    [key]: !current[key as keyof typeof current],
                  }))
                }
                style={{
                  flex: '0 0 auto',
                  width: '3.25rem',
                  height: '1.875rem',
                  padding: '0.1875rem',
                  border: 0,
                  borderRadius: '999px',
                  background: learningFeatures[key as keyof typeof learningFeatures]
                    ? '#4f46e5'
                    : '#a3a3a3',
                  cursor: busy || retry ? 'not-allowed' : 'pointer',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    display: 'block',
                    width: '1.5rem',
                    height: '1.5rem',
                    borderRadius: '50%',
                    background: 'white',
                    transform: learningFeatures[key as keyof typeof learningFeatures]
                      ? 'translateX(1.375rem)'
                      : 'translateX(0)',
                    transition: 'transform 120ms ease',
                  }}
                />
              </button>
            </div>
          ))}
          <label>
            設定変更のレビュー記録ID
            <input
              value={evidence}
              maxLength={100}
              disabled={busy || retry}
              onChange={(e) => setEvidence(e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy || retry}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            停止状態・対象Program・変更内容を確認しました
          </label>
          <button
            type="button"
            disabled={
              busy ||
              retry ||
              !confirmed ||
              !evidenceValid ||
              learningMode === snapshot.learningMode
            }
            onClick={() => void submit('SET_LEARNING_MODE', learningMode)}
          >
            学習モードを保存
          </button>
          <button
            type="button"
            disabled={
              busy ||
              retry ||
              !confirmed ||
              !evidenceValid ||
              JSON.stringify(learningFeatures) === JSON.stringify(snapshot.learningFeatures)
            }
            onClick={() => void submit('SET_LEARNING_FEATURES', learningFeatures)}
          >
            機能設定を保存
          </button>
        </fieldset>
      )}
      {action === 'INITIALIZE' && (
        <>
          <p>
            初期化は既存ProgramをWave
            0用の停止状態に準備します。Definition承認や参加者登録は行いません。
          </p>
          <label>
            人間レビュー記録の識別子（本文・秘密情報は入力しない）
            <input
              value={evidence}
              maxLength={100}
              disabled={busy || retry}
              onChange={(e) => setEvidence(e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy || retry}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            対象Service・Programと停止状態での初期化を確認しました
          </label>
          <button
            type="button"
            disabled={busy || retry || !confirmed || !evidenceValid}
            onClick={() => void submit('INITIALIZE')}
          >
            停止状態で初期化
          </button>
        </>
      )}
      {action === 'START' && (
        <>
          <p>
            開始操作の前提を一つずつ確認してください。条件に不足があればサーバー側で拒否されます。
          </p>
          {startChecks.map((label, index) => (
            <label key={label}>
              <input
                type="checkbox"
                checked={checks[index] ?? false}
                disabled={busy || retry}
                onChange={(e) =>
                  setChecks((current) =>
                    current.map((value, i) => (i === index ? e.target.checked : value)),
                  )
                }
              />
              {label}
            </label>
          ))}
          <label>
            人間レビュー記録の識別子（本文・秘密情報は入力しない）
            <input
              value={evidence}
              maxLength={100}
              disabled={busy || retry}
              onChange={(e) => setEvidence(e.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={busy || retry || !checks.every(Boolean) || !evidenceValid}
            onClick={() => void submit('START')}
          >
            Wave 0を開始
          </button>
        </>
      )}
      {action === 'STOP' && (
        <>
          <p>
            {revisionRepair
              ? 'Programは停止中です。開始は行わず、既存の安全な停止処理で運用管理状態だけを再確定します。'
              : '緊急停止です。実行flagがONでも停止を受け付けます。処理中Callは別途drain状況を確認してください。'}
          </p>
          <label>
            {revisionRepair ? '再確定レビュー記録の識別子' : '停止レビュー記録の識別子'}
            <input
              value={evidence}
              maxLength={100}
              disabled={busy || retry}
              onChange={(e) => setEvidence(e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy || retry}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            {revisionRepair
              ? '対象Programを開始せず、停止状態だけを再確定することを確認しました'
              : '対象Programを停止することを確認しました'}
          </label>
          <button
            type="button"
            disabled={busy || retry || !confirmed || !evidenceValid}
            onClick={() => void submit('STOP')}
          >
            {revisionRepair ? '停止状態を再確定' : '緊急停止'}
          </button>
        </>
      )}
      {retry && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const pendingAction = pending.current?.action;
            if (
              pendingAction === 'INITIALIZE' ||
              pendingAction === 'START' ||
              pendingAction === 'STOP' ||
              pendingAction === 'SET_LEARNING_MODE' ||
              pendingAction === 'SET_LEARNING_FEATURES'
            )
              void submit(pendingAction);
          }}
        >
          同じ操作を再送して確認
        </button>
      )}
    </section>
  );
}
