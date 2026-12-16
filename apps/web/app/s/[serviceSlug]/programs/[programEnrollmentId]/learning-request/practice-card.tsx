'use client';
import { useId, useRef, useState } from 'react';
import type {
  PersonalLearningPractice,
  PersonalLearningPracticeState,
  SavedLearningLessonCandidate,
} from '@bunshin/application';
import { LearningInteraction } from './learning-interaction';
import { useLearnerTabDraft, writeTabDraft } from '../learner-tab-draft';

export function LearningPracticeCard({
  endpoint,
  state,
  candidate,
  plainLanguage = false,
  simpleStart = false,
  recoveryEnabled = false,
  conversationHref,
  onOpenConversation,
  onChange,
}: {
  endpoint: string;
  state: PersonalLearningPracticeState;
  candidate: SavedLearningLessonCandidate | null;
  plainLanguage?: boolean;
  simpleStart?: boolean;
  recoveryEnabled?: boolean;
  conversationHref?: string | undefined;
  onOpenConversation?: (() => void) | undefined;
  onChange: (value: PersonalLearningPracticeState) => void;
}) {
  const [text, setText] = useState(state.current?.note?.text ?? '');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const clarificationField = useId();
  const [clarification, setClarification] = useState<{
    candidateId: string;
    answer: string;
    operationId: string;
  } | null>(null);
  const [message, setMessage] = useState('');
  const [operationId, setOperationId] = useState(() => crypto.randomUUID());
  const [evidenceKind, setEvidenceKind] = useState<'TEXT' | 'SELF_REPORT'>('TEXT');
  const currentDraft = state.current;
  const note = currentDraft?.note;
  const latest = currentDraft?.submissions.at(-1);
  const [selectedQuiz, setSelectedQuiz] = useState<{
    assignmentId: string;
    optionId: string | null;
  } | null>(null);
  const quizChoice =
    currentDraft && selectedQuiz?.assignmentId === currentDraft.assignmentId
      ? selectedQuiz.optionId
      : (latest?.quizOptionId ?? null);
  const quizOptionId =
    evidenceKind === 'TEXT' && currentDraft?.candidate.proposal.interaction ? quizChoice : null;
  const savedEvidence =
    note && (!latest || Date.parse(note.reportedAt) > Date.parse(latest.createdAt))
      ? note.text
      : (latest?.content ?? '');
  const draftKey =
    simpleStart && currentDraft
      ? `manaberu-practice:${currentDraft.assignmentId}:${note?.revision ?? 0}:${latest?.revision ?? 0}`
      : null;
  const tabDraft = useLearnerTabDraft(draftKey);
  const [editedEvidence, setEvidence] = useState<string | null>(null);
  const evidence = editedEvidence ?? tabDraft ?? (simpleStart ? savedEvidence : '');
  const [noteRetry, setNoteRetry] = useState<{ serialized: string; key: string } | null>(null);
  const [evidenceRetry, setEvidenceRetry] = useState<{ serialized: string; key: string } | null>(
    null,
  );
  async function submit(action: 'START' | 'NOTE', nextCandidate?: SavedLearningLessonCandidate) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setMessage('');
    try {
      const current = state.current;
      const startCandidate = nextCandidate ?? candidate;
      const note = {
        assignmentId: current?.assignmentId,
        expectedRevision: current?.note?.revision ?? 0,
        text: (simpleStart ? evidence : text).trim(),
      };
      const serialized = JSON.stringify(note);
      const noteOperation =
        noteRetry?.serialized === serialized
          ? noteRetry
          : { serialized, key: simpleStart ? crypto.randomUUID() : operationId };
      if (action === 'NOTE') setNoteRetry(noteOperation);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(
          action === 'START'
            ? {
                action,
                requestId: startCandidate?.requestId,
                requestRevision: startCandidate?.requestRevision,
                candidateId: startCandidate?.id,
                ...(nextCandidate ? { previousAssignmentId: current?.assignmentId } : {}),
              }
            : {
                action: simpleStart ? 'DRAFT' : action,
                ...note,
                operationId: noteOperation.key,
              },
        ),
      });
      const result = (await response.json()) as {
        data?: PersonalLearningPractice;
        error?: { message?: string };
      };
      if (!response.ok || !result.data)
        throw new Error(result.error?.message ?? '保存できませんでした。');
      onChange({ ...state, current: result.data });
      if (action === 'NOTE') {
        writeTabDraft(draftKey, null);
        setOperationId(crypto.randomUUID());
        setNoteRetry(null);
      }
      setMessage(
        action === 'START'
          ? nextCandidate
            ? '確認した次の課題を開始しました。前の課題と結果は履歴に残っています。'
            : '同じ教材で実践を始めました。'
          : simpleStart
            ? '下書きを保存しました。'
            : '本人の報告として保存しました。達成の評価はまだ行っていません。',
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '保存できませんでした。');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  async function practiceAction(
    payload:
      | { action: 'RECOVERY_PROPOSAL'; assignmentId: string; operationId: string }
      | {
          action: 'NEXT_PROPOSAL';
          assignmentId: string;
          operationId: string;
          clarification?: { candidateId: string; answer: string };
        }
      | { action: 'NEXT_CONFIRM'; requestId: string; requestRevision: number; candidateId: string },
    success: string,
  ) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setMessage('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as {
        data?: PersonalLearningPracticeState;
        error?: { message?: string };
      };
      if (!response.ok || !result.data)
        throw new Error(result.error?.message ?? '保存できませんでした。');
      onChange(result.data);
      setMessage(
        payload.action === 'NEXT_PROPOSAL' &&
          result.data.current?.nextCandidate?.proposal.status === 'NEEDS_CONTEXT'
          ? '次の課題案を作るために、追加質問に回答してください。'
          : success,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '保存できませんでした。');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  async function submitEvidence() {
    const current = state.current;
    if (!current || busy.current || !evidence.trim()) return;
    busy.current = true;
    setPending(true);
    setMessage('');
    const serialized = JSON.stringify({
      assignmentId: current.assignmentId,
      candidateId: current.candidate.id,
      materialVersion: current.candidate.materialVersion,
      expectedRevision: current.submissions.length,
      kind: evidenceKind,
      content: evidence.trim(),
      ...(quizOptionId ? { quizOptionId } : {}),
    });
    const operation =
      evidenceRetry?.serialized === serialized
        ? evidenceRetry
        : { serialized, key: crypto.randomUUID() };
    setEvidenceRetry(operation);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'EVIDENCE',
          ...JSON.parse(serialized),
          idempotencyKey: operation.key,
        }),
      });
      const result = (await response.json()) as {
        data?: PersonalLearningPracticeState;
        error?: { message?: string };
      };
      if (!response.ok || !result.data)
        throw new Error(result.error?.message ?? '提出を保存できませんでした。');
      onChange(result.data);
      setEvidenceRetry(null);
      writeTabDraft(draftKey, null);
      if (!simpleStart && !current.candidate.proposal.interaction) setEvidence('');
      setMessage('提出を保存しました。確認結果はこの画面に表示します。');
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : '提出を保存できませんでした。入力は残しています。',
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  const current = state.current;
  if (!current && !candidate?.confirmedAt) return null;
  const latestSubmission = current?.submissions.at(-1);
  const guidedReview = latestSubmission?.review?.state === 'FOLLOW_UP';
  const recoveryCandidate = guidedReview ? current?.recoveryCandidate : null;
  const recoveryMaterial = recoveryCandidate?.proposal.interaction;
  const nextCandidate = current?.nextCandidate;
  const nextAnswer = clarification?.candidateId === nextCandidate?.id ? clarification : null;
  return (
    <section aria-label="現在の実践">
      <h2>現在の実践</h2>
      {!state.allowed && <p>現在は実践の保存を停止しています。保存済みの内容は確認できます。</p>}
      {current ? (
        <>
          <p>元の希望：{current.candidate.originalText}</p>
          <h3>今回すること</h3>
          <p>{current.candidate.proposal.outcome}</p>
          <p>{current.candidate.proposal.explanation}</p>
          <p>例：{current.candidate.proposal.example}</p>
          <ol>
            {current.candidate.proposal.practice.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          <p>結果の確認方法：{current.candidate.proposal.evidence.join('／')}</p>
          <p>今回の評価基準：{current.candidate.proposal.criteria.join('／')}</p>
          {recoveryMaterial && recoveryCandidate ? (
            <section aria-label="別の例で復習">
              <h3>別の例で復習</h3>
              <p>{recoveryCandidate.proposal.explanation}</p>
              <ol>
                {recoveryCandidate.proposal.practice.map((step, index) => (
                  <li key={index}>{step}</li>
                ))}
              </ol>
              <LearningInteraction key={recoveryCandidate.id} material={recoveryMaterial} />
            </section>
          ) : (
            current.candidate.proposal.interaction && (
              <LearningInteraction
                key={guidedReview ? latestSubmission?.answerId : current.candidate.id}
                material={current.candidate.proposal.interaction}
                guidedReview={guidedReview}
                selection={{
                  value: quizChoice,
                  onChange: (optionId) =>
                    setSelectedQuiz({ assignmentId: current.assignmentId, optionId }),
                }}
              />
            )
          )}
          {guidedReview &&
            recoveryEnabled &&
            state.allowed &&
            latestSubmission &&
            !recoveryCandidate && (
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  void practiceAction(
                    {
                      action: 'RECOVERY_PROPOSAL',
                      assignmentId: current.assignmentId,
                      operationId: latestSubmission.answerId,
                    },
                    '復習の内容を確認してください。',
                  )
                }
              >
                {pending ? '復習を準備中…' : '別の例で復習する'}
              </button>
            )}
          {recoveryCandidate?.proposal.status === 'NEEDS_CONTEXT' && (
            <section aria-label="復習のための確認">
              <h3>復習のために確認したいこと</h3>
              <p>{recoveryCandidate.proposal.questions[0]}</p>
              {conversationHref && (
                <a href={conversationHref} onClick={onOpenConversation}>
                  AI講師に相談する
                </a>
              )}
            </section>
          )}
          {!simpleStart && current.note && (
            <div>
              <h3>前回の記録</h3>
              <p>{current.note.text}</p>
              <p>
                {plainLanguage
                  ? 'あなたが報告してくれた内容です。'
                  : '本人の報告です。提出物による達成確認・独力再現の確認ではありません。'}
              </p>
            </div>
          )}
          {!simpleStart && (
            <>
              <label htmlFor="practice-note">進めたこと・止まったこと（短く）</label>
              <textarea
                id="practice-note"
                maxLength={500}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button
                type="button"
                disabled={!state.allowed || pending || !text.trim()}
                onClick={() => void submit('NOTE')}
              >
                途中の記録を保存
              </button>
            </>
          )}
          <h3>{simpleStart ? '自分で試して、下書きを書く' : '今回の結果を確認する'}</h3>
          {!simpleStart && (
            <label>
              提出内容の種類
              <select
                value={evidenceKind}
                onChange={(event) => setEvidenceKind(event.target.value as 'TEXT' | 'SELF_REPORT')}
              >
                <option value="TEXT">作った文章・結果の一部</option>
                <option value="SELF_REPORT">本人からの短い報告</option>
              </select>
            </label>
          )}
          <label htmlFor="practice-evidence">
            {simpleStart ? '練習の下書き' : 'できたこと、または確認してほしい内容'}
          </label>
          <textarea
            id="practice-evidence"
            maxLength={10_000}
            value={evidence}
            onChange={(event) => {
              setEvidence(event.target.value);
              writeTabDraft(draftKey, event.target.value);
            }}
          />
          <button
            className={simpleStart ? 'button button--primary' : undefined}
            type="button"
            disabled={
              !state.allowed ||
              pending ||
              !evidence.trim() ||
              current.submissions.some((item) => item.status === 'PENDING') ||
              (!simpleStart &&
                current.submissions.some(
                  (item) => item.review?.state === 'CURRENT_STEP_EVIDENCE',
                )) ||
              ((simpleStart || current.candidate.proposal.interaction) &&
                evidenceKind === 'TEXT' &&
                latestSubmission?.kind === 'TEXT' &&
                latestSubmission.content === evidence.trim() &&
                (!quizOptionId || latestSubmission.quizOptionId === quizOptionId))
            }
            onClick={() => void submitEvidence()}
          >
            {pending
              ? '処理中…'
              : simpleStart
                ? 'フィードバックを見る'
                : '提出して今回の基準を確認'}
          </button>
          {simpleStart && (
            <button
              className="button button--secondary"
              type="button"
              disabled={
                !state.allowed ||
                pending ||
                !evidence.trim() ||
                current.note?.text === evidence.trim()
              }
              onClick={() => void submit('NOTE')}
            >
              下書きを保存
            </button>
          )}
          {current.submissions.length > 0 && (
            <div id="practice-feedback" aria-label="提出と確認結果">
              <h4>これまでの提出</h4>
              {current.submissions.slice(-3).map((item) => (
                <article key={item.answerId}>
                  <p>
                    提出 {item.revision} ·{' '}
                    {item.kind === 'SELF_REPORT' ? '本人の報告' : '文章の提出'} ·{' '}
                    {item.status === 'PENDING'
                      ? '確認中'
                      : item.status === 'FAILED'
                        ? '確認できませんでした'
                        : '確認済み'}
                  </p>
                  <p>{item.content}</p>
                  {item.quizOptionId && <p>理解度確認の回答を提出しました。</p>}
                  {item.review && (
                    <>
                      <p>
                        {item.review.state === 'CURRENT_STEP_EVIDENCE'
                          ? item.quizOptionId
                            ? '今回の基準に対応する証拠を確認しました。独力での再現や目標全体の達成を示すものではありません。'
                            : '今回の基準に対応する内容が提出文から見つかりました。独力での再現や目標全体の達成を示すものではありません。'
                          : item.review.state === 'SELF_REPORT_ONLY'
                            ? '本人の報告として記録しました。提出物からの確認はできていません。'
                            : item.review.state === 'UNABLE_TO_ASSESS'
                              ? '提出内容だけでは確認できませんでした。'
                              : '追加の確認が必要です。'}
                      </p>
                      {item.review.observed.length > 0 && (
                        <p>
                          {item.quizOptionId ? '提出で確認できた点' : '提出文で確認できた点'}：
                          {item.review.observed.join('／')}
                        </p>
                      )}
                      {item.review.notEstablished.length > 0 && (
                        <p>まだ確認できていない点：{item.review.notEstablished.join('／')}</p>
                      )}
                      <p>{item.review.feedback}</p>
                      <p>次にすること：{item.review.nextAction}</p>
                    </>
                  )}
                </article>
              ))}
            </div>
          )}
          {latestSubmission?.review?.state === 'CURRENT_STEP_EVIDENCE' && (
            <section aria-label="次の学習課題">
              <h3>今回の実践を踏まえた次の一歩</h3>
              <p>
                今回確認できた提出と元の希望を使って、次の小さな実践案を作ります。案を確認するまで現在の課題は切り替わりません。
              </p>
              {!current.nextCandidate && (
                <button
                  type="button"
                  disabled={!state.allowed || pending}
                  onClick={() =>
                    void practiceAction(
                      {
                        action: 'NEXT_PROPOSAL',
                        assignmentId: current.assignmentId,
                        operationId: crypto.randomUUID(),
                      },
                      '次の実践案を準備しました。内容を確認してください。',
                    )
                  }
                >
                  {pending ? '次の実践案を準備中…' : '次の実践を提案してもらう'}
                </button>
              )}
              {current.nextCandidate?.proposal.status === 'READY' && (
                <article>
                  <p>元の希望：{current.nextCandidate.originalText}</p>
                  <h4>次の到達点（提案）</h4>
                  <p>{current.nextCandidate.proposal.outcome}</p>
                  {simpleStart && (
                    <p>この練習を提案した理由：{current.nextCandidate.proposal.reason}</p>
                  )}
                  <p>{current.nextCandidate.proposal.explanation}</p>
                  <ol>
                    {current.nextCandidate.proposal.practice.map((step, index) => (
                      <li key={index}>{step}</li>
                    ))}
                  </ol>
                  <p>確認方法：{current.nextCandidate.proposal.evidence.join('／')}</p>
                  <p>今回の基準：{current.nextCandidate.proposal.criteria.join('／')}</p>
                  {current.nextCandidate.confirmedAt ? (
                    <button
                      type="button"
                      disabled={!state.allowed || pending}
                      onClick={() => void submit('START', current.nextCandidate!)}
                    >
                      この次の課題を始める
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!state.allowed || pending}
                      onClick={() =>
                        void practiceAction(
                          {
                            action: 'NEXT_CONFIRM',
                            requestId: current.nextCandidate!.requestId,
                            requestRevision: current.nextCandidate!.requestRevision,
                            candidateId: current.nextCandidate!.id,
                          },
                          '次の課題案を確認しました。開始は別操作で行います。',
                        )
                      }
                    >
                      この次の課題案を確認
                    </button>
                  )}
                </article>
              )}
              {nextCandidate?.proposal.status === 'NEEDS_CONTEXT' && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!nextAnswer?.answer.trim()) return;
                    void practiceAction(
                      {
                        action: 'NEXT_PROPOSAL',
                        assignmentId: current.assignmentId,
                        operationId: nextAnswer.operationId,
                        clarification: {
                          candidateId: nextCandidate.id,
                          answer: nextAnswer.answer.trim(),
                        },
                      },
                      '回答を反映した次の課題案を表示しました。',
                    );
                  }}
                >
                  <label htmlFor={clarificationField}>次の課題への追加質問</label>
                  <div id={clarificationField + '-questions'}>
                    {nextCandidate.proposal.questions.map((question, index) => (
                      <p key={index}>{question}</p>
                    ))}
                  </div>
                  <textarea
                    id={clarificationField}
                    aria-describedby={clarificationField + '-questions'}
                    value={nextAnswer?.answer ?? ''}
                    maxLength={200}
                    required
                    disabled={!state.allowed || pending}
                    onChange={(event) =>
                      setClarification({
                        candidateId: nextCandidate.id,
                        answer: event.target.value,
                        operationId: crypto.randomUUID(),
                      })
                    }
                  />
                  <button
                    type="submit"
                    disabled={!state.allowed || pending || !nextAnswer?.answer.trim()}
                  >
                    {pending ? '次の課題案を作成中…' : '回答して次の課題案を作る'}
                  </button>
                </form>
              )}
              {nextCandidate?.proposal.status === 'OUT_OF_SCOPE' && (
                <p>{nextCandidate.proposal.reason}</p>
              )}
            </section>
          )}
          <p>
            {plainLanguage
              ? '今回の練習でできたことを確認します。あなたからの報告と、提出された文章から分かることは分けて記録します。目標全体の達成や次の練習は、この確認だけでは決まりません。'
              : '一回の提出で今回の基準を確認します。本人の報告、提出文から確認したこと、独力で別の実践ができることは別に扱います。目標全体の達成や次の課題はこの確認では決まりません。'}
          </p>
        </>
      ) : (
        <button
          type="button"
          disabled={!state.allowed || pending}
          onClick={() => void submit('START')}
        >
          希望と教材を確認して実践を始める
        </button>
      )}
      <p role="status" aria-label="実践の状態">
        {message}
      </p>
    </section>
  );
}
