'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  GuidedPracticeCommand,
  GuidedPracticeView,
  PracticeSupportLevel,
} from '@bunshin/capability-training';
import type {
  LearningConsultationAnswer,
  LearningConsultationResult,
  LearningDefinitionReference,
  PersonalLearningState,
  LearningRouterResult,
} from '@bunshin/application';
import type {
  TrainingAction,
  TrainingEvaluation,
  TrainingInteractionType,
} from './ai-training-types';
import { AiTrainingMissionCard } from './ai-training-mission-card';
import { AiTrainingEvaluationCard } from './ai-training-evaluation-card';
import { useLearnerTabDraft, writeTabDraft } from './learner-tab-draft';
import type { PersonalLearningFocus } from '../../../../../src/services/personal-learning-focus';
import {
  observeTrainingEvaluation,
  type EvaluationObservation,
} from '../../../../../src/services/training-evaluation-observer';

const titles: Record<string, string> = {
  PROMPT_STRUCTURE: 'AIへの指示の基本構造',
  CONTEXT_SETTING: '必要な背景情報の伝え方',
  CONSTRAINT_SETTING: '条件の指定方法',
};
export function personalLearningRouterMessage(status: string, reason?: string) {
  if (status === 'NEXT' && reason === 'ASSESSMENT_PASSED')
    return '前回の結果をもとに、次はこちらを学びましょう';
  return (
    (
      {
        NEXT: '次はこちらを学びましょう',
        REVIEW: '前回の結果をもとに、ここをもう一度確認しましょう',
        RETRY: '前回の結果をもとに、もう一度やってみましょう',
        BLOCKED: '前の学習の確認が必要です',
        UNKNOWN: '学習状態を確認できませんでした。もう一度お試しください。',
        PLAN_COMPLETED: '今回の学習プランを完了しました。研修修了や契約終了ではありません。',
      } as Record<string, string>
    )[status] ?? '学習状態を確認できませんでした。'
  );
}
import { PersonalLearningProfilePreparationCard } from './personal-learning-profile-preparation-card';

export type PersonalLearningPilotSnapshot = {
  learningFocus?: PersonalLearningFocus | null;
  practice?: GuidedPracticeView;
  state: PersonalLearningState;
  assignment:
    | (TrainingAction & {
        definitionKey: string | null;
        definitionReference?: LearningDefinitionReference | null;
        planCompleted?: boolean;
      })
    | null;
  readiness: { profileReady: boolean; approvalReady: boolean };
  lineMenu?: { available: boolean; linked: boolean; needsRefresh: boolean };
};
const errorMessage = '学習状態を確認できませんでした。もう一度お試しください。';

export function PersonalLearningCompletionReminder({
  assessmentPassed,
  practice,
}: {
  assessmentPassed: boolean;
  practice: GuidedPracticeView | undefined;
}) {
  if (!assessmentPassed || !practice?.started || practice.completed) return null;
  return (
    <p className="notice" role="status">
      次の学習へ進む前に、自分で操作・確認できた場合は、上の「本人の実践完了を記録する」から記録できます。課題の合格だけでは実践完了や能力レベルの認定にはなりません。
    </p>
  );
}

export function PersonalLearningPilotCard({
  serviceSlug,
  enrollmentId,
  initialSnapshot,
}: {
  serviceSlug: string;
  enrollmentId: string;
  initialSnapshot?: PersonalLearningPilotSnapshot;
}) {
  const base = `/api/services/${encodeURIComponent(serviceSlug)}/ai-training/enrollments/${encodeURIComponent(enrollmentId)}`;
  const [snapshot, setSnapshot] = useState<PersonalLearningPilotSnapshot | null>(
    initialSnapshot ?? null,
  );
  const [text, setText] = useState('');
  const [answers, setAnswers] = useState<LearningConsultationAnswer[]>([]);
  const [consultation, setConsultation] = useState<LearningConsultationResult | null>(null);
  const [router, setRouter] = useState<LearningRouterResult | null>(null);
  const [editedAnswer, setEditedAnswer] = useState<{ assignmentId: string; text: string } | null>(
    null,
  );
  const [draftFeedback, setDraftFeedback] = useState<'saved' | 'cleared' | 'failed' | null>(null);
  const [evaluationView, setEvaluationView] = useState<{
    identity: string;
    result: EvaluationObservation<TrainingEvaluation> | null;
    waiting: boolean;
    failedRead: boolean;
  } | null>(null);
  const [evaluationRefresh, setEvaluationRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hint, setHint] = useState(false);
  const [help, setHelp] = useState(false);
  const [postponed, setPostponed] = useState(false);
  const [fitSaved, setFitSaved] = useState(false);
  const [supportLevel, setSupportLevel] = useState<PracticeSupportLevel>('GUIDED');
  const [completedByMe, setCompletedByMe] = useState(false);
  const [usefulResult, setUsefulResult] = useState(false);
  // Stable operation keys survive a network retry; durable state is recovered from the server.
  const keys = useRef<Record<string, string>>({});
  const key = (operation: string) => (keys.current[operation] ??= crypto.randomUUID());
  async function api<T>(path: string, value?: unknown): Promise<T> {
    const response = await fetch(
      path,
      value === undefined
        ? { cache: 'no-store' }
        : {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(value),
          },
    );
    const json = (await response.json()) as { data: T };
    if (!response.ok) throw new Error(errorMessage);
    return json.data;
  }
  async function reload() {
    const value = await api<PersonalLearningPilotSnapshot>(`${base}/personal-learning`);
    setSnapshot(value);
    return value;
  }
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch {
      setError(errorMessage);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let live = true;
    void api<PersonalLearningPilotSnapshot>(`${base}/personal-learning`)
      .then((value) => {
        if (live) setSnapshot(value);
      })
      .catch(() => {
        if (live) setError(errorMessage);
      });
    return () => {
      live = false;
    };
    // The URL identity is stable for this page. No consultation is persisted in browser storage.
  }, [base]);
  const current = snapshot?.state.plans.find((row) => row.isCurrent && row.goalActive);
  const goal = snapshot?.state.goals.find((row) => row.reference.reference.status === 'ACTIVE');
  const action = snapshot?.assignment;
  const draftKey = action ? `manaberu-pilot-answer:${base}/${action.id}` : null;
  const tabDraft = useLearnerTabDraft(action?.submission ? null : draftKey);
  const answer =
    editedAnswer && editedAnswer.assignmentId === action?.id ? editedAnswer.text : (tabDraft ?? '');
  const planCompleted = router?.status === 'PLAN_COMPLETED' || action?.planCompleted === true;
  const finalDefinition = current?.plan.steps.at(-1)?.definition;
  const assignmentDefinition = action?.definitionReference;
  const isFinalAssignment =
    current?.plan.status === 'CONFIRMED' &&
    finalDefinition !== undefined &&
    finalDefinition.packageKey === assignmentDefinition?.packageKey &&
    finalDefinition.definitionKey === assignmentDefinition.definitionKey &&
    finalDefinition.version === assignmentDefinition.version;
  const answerId = action?.submission?.answerId;
  const evaluationIdentity =
    answerId && !planCompleted ? `${base}/${action?.id}/${answerId}` : null;
  const observed = evaluationView?.identity === evaluationIdentity ? evaluationView : null;
  const evaluation = observed?.result?.status === 'READY' ? observed.result.evaluation : null;
  useEffect(() => {
    if (!answerId || !evaluationIdentity) return;
    const controller = new AbortController();
    void observeTrainingEvaluation<TrainingEvaluation>({
      signal: controller.signal,
      read: async (signal) => {
        const response = await fetch(`${base}/answers/${answerId}/evaluate`, {
          cache: 'no-store',
          signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
        });
        if (!response.ok) throw new Error(errorMessage);
        const json = (await response.json()) as {
          data: EvaluationObservation<TrainingEvaluation>;
        };
        if (
          !['PENDING', 'READY', 'FAILED'].includes(json.data.status) ||
          (json.data.status === 'READY' && !json.data.evaluation)
        )
          throw new Error(errorMessage);
        return json.data;
      },
      onResult: (result) => {
        setEvaluationView({
          identity: evaluationIdentity,
          result,
          waiting: false,
          failedRead: false,
        });
        if (result.status !== 'PENDING') {
          setSnapshot((value) =>
            value?.assignment?.submission?.answerId === answerId
              ? {
                  ...value,
                  assignment: {
                    ...value.assignment,
                    submission: { answerId, evaluationStatus: result.status },
                  },
                }
              : value,
          );
        }
      },
    })
      .then((status) => {
        if (!controller.signal.aborted && status === 'WAITING') {
          setEvaluationView((value) =>
            value?.identity === evaluationIdentity ? { ...value, waiting: true } : value,
          );
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setEvaluationView({
            identity: evaluationIdentity,
            result: null,
            waiting: false,
            failedRead: true,
          });
        }
      });
    return () => controller.abort();
  }, [base, answerId, evaluationIdentity, evaluationRefresh]);
  const practice = snapshot?.practice;
  const learningFocus = snapshot?.learningFocus;
  async function recordPractice(command: GuidedPracticeCommand) {
    if (!action) return;
    await api(`${base}/personal-learning`, {
      operation: 'PRACTICE',
      assignmentId: action.id,
      command,
    });
    await reload();
  }
  async function consult(nextAnswers: LearningConsultationAnswer[] = []) {
    setAnswers(nextAnswers);
    setConsultation(
      await api<LearningConsultationResult>(`${base}/personal-learning`, {
        operation: 'CONSULT',
        telemetryKey: key(`consult_${nextAnswers.length}`),
        consultation: { text, answers: nextAnswers },
      }),
    );
  }
  async function choose(option: string) {
    if (!consultation || !('question' in consultation)) return;
    const question = consultation.question;
    const next = [
      ...answers,
      {
        questionKey: question.key,
        answerKey: option,
        ...(question.candidateKey ? { candidateKey: question.candidateKey } : {}),
      },
    ];
    if (question.key !== 'GOAL_CONFIRMATION' || option !== 'YES') {
      await consult(next);
      return;
    }
    const result = await api<{ goalId: string }>(`${base}/personal-learning`, {
      operation: 'CONFIRM_GOAL',
      consultation: { text, answers: next },
      idempotencyKey: key('goal'),
    });
    // Goal and Plan confirmation remain separate human decisions.
    await api(`${base}/personal-learning`, { operation: 'PREPARE_PLAN', goalId: result.goalId });
    setText('');
    setAnswers([]);
    setConsultation(null);
    await reload();
  }
  async function nextLearning() {
    if (!current) return;
    const value = await api<{ result: LearningRouterResult }>(`${base}/personal-learning`, {
      operation: 'NEXT',
      planId: current.plan.planId,
      revision: current.plan.revision,
      idempotencyKey: key(
        `next_${current.plan.planId}_${current.plan.revision}_${action?.id ?? 'initial'}`,
      ),
    });
    setRouter(value.result);
    setEvaluationView(null);
    setEditedAnswer(null);
    setDraftFeedback(null);
    setHint(false);
    setHelp(false);
    setPostponed(false);
    setFitSaved(false);
    setCompletedByMe(false);
    setUsefulResult(false);
    await reload();
  }
  function showSubmission(
    assignmentId: string,
    submission: NonNullable<TrainingAction['submission']>,
  ) {
    setSnapshot((value) =>
      value?.assignment?.id === assignmentId
        ? { ...value, assignment: { ...value.assignment, submission } }
        : value,
    );
  }

  async function requestEvaluation(assignmentId: string, savedAnswerId: string) {
    const result = await api<EvaluationObservation<TrainingEvaluation>>(
      `${base}/answers/${savedAnswerId}/evaluate`,
      { idempotencyKey: key(`evaluate_${savedAnswerId}`) },
    );
    showSubmission(assignmentId, { answerId: savedAnswerId, evaluationStatus: result.status });
    setEvaluationView({
      identity: `${base}/${assignmentId}/${savedAnswerId}`,
      result,
      waiting: false,
      failedRead: false,
    });
    setEvaluationRefresh((value) => value + 1);
  }

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    await run(async () => {
      if (!action) return;
      const existing = action.submission;
      if (existing && existing.evaluationStatus !== 'FAILED') {
        // A status check must not requeue a job or incur another Provider call.
        setEvaluationRefresh((value) => value + 1);
        return;
      }
      if (existing) {
        await requestEvaluation(action.id, existing.answerId);
        return;
      }
      const { answer: saved } = await api<{
        answer: {
          id: string;
          evaluationStatus: EvaluationObservation<TrainingEvaluation>['status'];
        };
      }>(`${base}/answers`, {
        missionAssignmentId: action.id,
        answer,
        idempotencyKey: key(`answer_${action.id}`),
      });
      // Saving queues the evaluation. The returned answer ID is enough to start polling.
      writeTabDraft(draftKey, null);
      showSubmission(action.id, { answerId: saved.id, evaluationStatus: saved.evaluationStatus });
    });
  }
  async function interaction(interactionType: TrainingInteractionType) {
    if (!action) return;
    await run(async () => {
      await api(`${base}/actions`, {
        missionAssignmentId: action.id,
        interactionType,
        idempotencyKey: key(`${action.id}_${interactionType}`),
      });
    });
  }
  const state = {
    enrollmentId,
    programName: 'Personal Learning',
    enrollmentStatus: 'ACTIVE' as const,
    startsAt: '',
    endsAt: null,
    profile: null,
    goal: null,
    action: action ?? null,
  };
  return (
    <>
      <p>
        マナベルスタイルは、代わりに作るのではなく、あなた自身がAIを使って作れるようになるための研修です。
      </p>
      {practice?.firstSuccess ? (
        <p className="notice" role="status">
          最初の実践が完了しました。本人の完了申告と指示の課題評価を記録しました。能力レベルや完成品品質の認定ではありません。
        </p>
      ) : null}
      {error ? (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      ) : null}
      {answerId && !evaluation && !planCompleted ? (
        <p className="notice" role="status">
          {observed?.failedRead
            ? '回答は再送せず、評価状況だけを確認してください。学習状態を確認できませんでした。'
            : observed?.result?.status === 'FAILED'
              ? '回答は保存されています。評価をもう一度試すことができます。'
              : observed?.waiting
                ? '評価を続けています。評価状況を確認するか、後でこの画面に戻ってください。'
                : '回答の評価を確認しています。画面を閉じても、戻ると結果を確認できます。'}
        </p>
      ) : null}
      {action &&
      answerId &&
      !evaluation &&
      !planCompleted &&
      observed?.waiting &&
      observed.result?.status === 'PENDING' ? (
        <button
          type="button"
          className="button button--secondary button--full"
          disabled={busy}
          onClick={() => void run(() => requestEvaluation(action.id, answerId))}
        >
          保存済みの回答の評価を再開する
        </button>
      ) : null}
      {!snapshot ? (
        <button
          className="button button--secondary button--full"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await reload();
            })
          }
        >
          学習状態を確認する
        </button>
      ) : null}
      {snapshot && !snapshot.readiness.profileReady ? (
        <PersonalLearningProfilePreparationCard
          serviceSlug={serviceSlug}
          enrollmentId={enrollmentId}
          initialProfile={null}
          active
        />
      ) : null}
      {snapshot?.readiness.profileReady && snapshot.assignment && !planCompleted ? (
        <section className="service-entry__card training-card" aria-labelledby="personal-line-menu">
          <h2 id="personal-line-menu">あなたのLINEメニュー</h2>
          <p>
            今回の実践「{snapshot.assignment.display.title}
            」を先頭に表示します。標準メニューは他の利用者も含め変更されません。
          </p>
          {snapshot.lineMenu?.available ? (
            <>
              {snapshot.lineMenu.linked ? (
                <p className="notice" role="status">
                  個別メニューを設定済みです。
                </p>
              ) : null}
              {!snapshot.lineMenu.linked || snapshot.lineMenu.needsRefresh ? (
                <button
                  type="button"
                  className="button button--secondary button--full"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await api(`${base}/personal-learning`, { operation: 'ACTIVATE_LINE_MENU' });
                      await reload();
                    })
                  }
                >
                  {snapshot.lineMenu.linked ? '個別メニューを更新' : '個別メニューをLINEに設定'}
                </button>
              ) : null}
            </>
          ) : (
            <p>
              設定には、このサービスの公式LINEとの接続と友だち追加が必要です。{' '}
              <a href={`/s/${encodeURIComponent(serviceSlug)}/line`}>公式LINEを接続する</a>
            </p>
          )}
        </section>
      ) : null}
      {snapshot && snapshot.readiness.profileReady && !goal && !current ? (
        <section id="personal-learning-plan" className="service-entry__card training-card">
          {!consultation ? (
            <form
              className="form-stack"
              onSubmit={(event) => {
                event.preventDefault();
                void run(() => consult());
              }}
            >
              <h2>今日は何を学びたいですか？</h2>
              <p>
                現在はAIへの指示の構造・背景・条件を学べます。業務秘密や個人情報は入力しないでください。
              </p>
              <label className="field">
                <span className="field__label">AIでどんなことができるようになりたいですか？</span>
                <textarea
                  className="field__control"
                  maxLength={2000}
                  rows={3}
                  required
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                />
              </label>
              {['プロンプトを学びたい', '何を学べばいいか分からない'].map((choice) => (
                <button
                  key={choice}
                  type="button"
                  className="button button--secondary button--full"
                  onClick={() => setText(choice)}
                >
                  {choice}
                </button>
              ))}
              <button className="button button--primary button--full" disabled={busy}>
                学習目標を相談する
              </button>
            </form>
          ) : (
            <>
              {consultation.status === 'GOAL_CANDIDATE' ? (
                <>
                  <h2>あなたの学習目標</h2>
                  <p>{consultation.candidate.learningObjective}</p>
                </>
              ) : null}
              {'question' in consultation ? (
                <>
                  <h2>
                    {consultation.question.key === 'GOAL_CONFIRMATION'
                      ? 'この内容を学びますか？'
                      : consultation.question.text}
                  </h2>
                  {consultation.question.options
                    .filter((item) => !['IMAGE', 'AUTOMATION', 'AGENT'].includes(item.key))
                    .map((item) => (
                      <button
                        key={item.key}
                        className="button button--primary button--full"
                        disabled={busy}
                        onClick={() => void run(() => choose(item.key))}
                      >
                        {item.label}
                      </button>
                    ))}
                </>
              ) : (
                <p>
                  {consultation.status === 'LEARNING_DEFINITION_GAP'
                    ? 'このテーマの学習メニューは現在準備中です。'
                    : consultation.status === 'OUTSIDE_SCOPE'
                      ? 'このAI研修では、事業戦略や学習以外の相談は対象としていません。AIの使い方やAIスキルについて学ぶことはできます。'
                      : consultation.status === 'LEARNING_SUPPORT'
                        ? '現在の課題でヒントや学習支援をご利用ください。'
                        : consultation.status === 'DECLINED'
                          ? '今は学習目標を決めません。希望が決まったら、また選べます。'
                          : '学習希望を確認できませんでした。改めて学びたいことを選んでください。'}
                </p>
              )}
              <button
                className="button button--secondary button--full"
                disabled={busy}
                onClick={() => {
                  setConsultation(null);
                  setAnswers([]);
                  keys.current = {};
                }}
              >
                学習希望を変更する
              </button>
            </>
          )}
        </section>
      ) : null}
      {goal && !current ? (
        <button
          className="button button--primary button--full"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await api(`${base}/personal-learning`, {
                operation: 'PREPARE_PLAN',
                goalId: goal.reference.reference.programMemberGoalId,
              });
              await reload();
            })
          }
        >
          選んだ目標の学習プランを確認する
        </button>
      ) : null}
      {current ? (
        <section id="personal-learning-practice" className="service-entry__card training-card">
          <h2>あなたの学習プラン</h2>
          <p>学習結果に応じて進みます。ステップ数で受講期間は決まりません。</p>
          <ol>
            {current.plan.steps.map((step) => (
              <li key={step.definition.definitionKey}>
                {titles[step.definition.definitionKey] ?? '学習テーマ'}
                {planCompleted
                  ? ' — 完了'
                  : (router?.definition?.definitionKey ?? action?.definitionKey) ===
                      step.definition.definitionKey
                    ? ' — 学習中'
                    : current.plan.steps.findIndex(
                          (item) =>
                            item.definition.definitionKey ===
                            (router?.definition?.definitionKey ?? action?.definitionKey),
                        ) > current.plan.steps.indexOf(step)
                      ? ' — 完了'
                      : ' — 未学習'}
              </li>
            ))}
          </ol>
          {current.plan.status === 'DRAFT' ? (
            <button
              className="button button--primary button--full"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api(`${base}/personal-learning`, {
                    operation: 'CONFIRM_PLAN',
                    planId: current.plan.planId,
                    revision: current.plan.revision,
                    idempotencyKey: key('plan'),
                  });
                  await reload();
                })
              }
            >
              このプランで学ぶ
            </button>
          ) : !action && !planCompleted ? (
            <button
              className="button button--primary button--full"
              disabled={busy}
              onClick={() => void run(nextLearning)}
            >
              今日の学習を確認する
            </button>
          ) : null}
        </section>
      ) : null}
      {router || planCompleted ? (
        <p className="notice" role="status">
          {personalLearningRouterMessage(
            planCompleted ? 'PLAN_COMPLETED' : router!.status,
            router?.reason,
          )}
        </p>
      ) : null}
      {action && !planCompleted && !practice?.started ? (
        <section className="service-entry__card training-card">
          <h2>自分でAIを使う実践</h2>
          <p>
            会社の情報や実在する個人情報ではなく、安全な練習用の題材を使います。下の課題ではAIへの指示を提出し、外部AIの完成した回答は貼り付けないでください。
          </p>
          <label className="field">
            <span className="field__label">どの支援方法で始めますか？</span>
            <select
              className="field__control"
              value={supportLevel}
              disabled={busy}
              onChange={(e) => setSupportLevel(e.target.value as PracticeSupportLevel)}
            >
              <option value="GUIDED">手順を確認しながら</option>
              <option value="HINTED">要点のヒントを使って</option>
              <option value="INDEPENDENT">まず自分で考えて</option>
            </select>
          </label>
          <button
            className="button button--primary button--full"
            disabled={busy}
            onClick={() => void run(() => recordPractice({ action: 'START', supportLevel }))}
          >
            この方法で実践を始める
          </button>
        </section>
      ) : null}
      {action && !planCompleted ? (
        <section
          id="personal-learning-support"
          className="service-entry__card training-card"
          aria-label="今回の学習の焦点"
        >
          {learningFocus ? (
            <>
              <h2>{learningFocus.title}</h2>
              <p>{learningFocus.focus}</p>
              <p>{learningFocus.assessmentNote}</p>
            </>
          ) : (
            <p role="status">今回の学習の焦点を確認できませんでした。運営者へ確認してください。</p>
          )}
          <p>
            架空の勉強会や架空のお店など、安全な練習用の題材で構いません。実在する人の名前・連絡先・会社の秘密は入力しないでください。
          </p>
          <p>
            提出するのは自分で組み立てたAIへの指示です。外部AIの完成した回答は貼り付けないでください。
          </p>
        </section>
      ) : null}
      {action && practice?.started && !practice.completed ? (
        <section id="personal-learning-result" className="service-entry__card training-card">
          <h2>本人が操作・確認する</h2>
          <p>
            {practice.supportLevel === 'GUIDED'
              ? 'まず目的、次に相手や背景、必要な条件を整理します。自分のAIツールへ入力し、結果を確認して必要なら指示を修正してください。'
              : practice.supportLevel === 'HINTED'
                ? 'AIに伝える目的・背景・条件がそろっているか考え、結果を確認してください。'
                : 'まず自分でAIへの指示を考え、結果を確認してください。必要なら下のヒントも使えます。'}
          </p>
          <p>実施したことだけを記録してください。外部AIの操作は本人申告として扱います。</p>
          {(
            [
              ['SELF_PROMPTED', '自分でAIへ入力した'],
              ['SELF_EVALUATED', 'AIの結果を自分で確認した'],
              ['SELF_REVISED', '指示や結果を自分で修正した（任意）'],
            ] as const
          ).map(([interaction, label]) => (
            <button
              key={interaction}
              className="button button--secondary button--full"
              disabled={
                busy ||
                practice.interactions.includes(interaction) ||
                (interaction !== 'SELF_PROMPTED' &&
                  !practice.interactions.includes('SELF_PROMPTED')) ||
                (interaction === 'SELF_REVISED' &&
                  !practice.interactions.includes('SELF_EVALUATED'))
              }
              onClick={() => void run(() => recordPractice({ action: 'INTERACT', interaction }))}
            >
              {label}
              {practice.interactions.includes(interaction) ? ' — 記録済み' : ''}
            </button>
          ))}
          {evaluation?.result === 'PASS' ? (
            <>
              <p>
                課題の指示が合格したうえで、本人の操作・確認と完了申告がそろうと実践完了を記録できます。復習判定の場合は先に再挑戦してください。
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={completedByMe}
                  onChange={(e) => setCompletedByMe(e.target.checked)}
                />
                自分で操作・確認して完成させた
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={usefulResult}
                  onChange={(e) => setUsefulResult(e.target.checked)}
                />
                自分に役立つ結果が得られた
              </label>
              <button
                className="button button--primary button--full"
                disabled={
                  busy ||
                  !completedByMe ||
                  !usefulResult ||
                  !practice.interactions.includes('SELF_PROMPTED') ||
                  !practice.interactions.includes('SELF_EVALUATED')
                }
                onClick={() =>
                  void run(() =>
                    recordPractice({
                      action: 'COMPLETE',
                      learnerConfirmedCompletion: true,
                      usefulResult: true,
                    }),
                  )
                }
              >
                本人の実践完了を記録する
              </button>
            </>
          ) : null}
        </section>
      ) : null}
      {practice?.completed ? (
        <p role="status">
          この実践の完了を記録しました。支援方法・本人申告・課題評価を別々の証拠として扱います。
        </p>
      ) : null}
      {evaluation ? (
        <>
          <PersonalLearningCompletionReminder
            assessmentPassed={evaluation.result === 'PASS'}
            practice={practice}
          />
          <AiTrainingEvaluationCard
            pilot
            completesPlan={isFinalAssignment}
            serviceSlug={serviceSlug}
            state={state}
            evaluation={evaluation}
            message=""
            error=""
            toolkitSaving={false}
            toolkitSaved={false}
            saving={busy}
            workResult={null}
            workResultSaving={false}
            saveToToolkit={async () => {}}
            saveWorkResult={async () => {}}
            loadNextMission={async () => {
              await run(nextLearning);
            }}
          />
          <section className="service-entry__card training-card">
            <h2>この内容は自分に合っていましたか？</h2>
            {(
              [
                ['FIT', '合っていた'],
                ['NEUTRAL', 'どちらとも言えない'],
                ['NOT_FIT', '合っていなかった'],
              ] as const
            ).map(([fit, label]) => (
              <button
                key={fit}
                className="button button--secondary button--full"
                disabled={busy || fitSaved}
                onClick={() =>
                  void run(async () => {
                    if (!action) return;
                    await api(`${base}/personal-learning`, {
                      operation: 'FEEDBACK',
                      assignmentId: action.id,
                      fit,
                    });
                    setFitSaved(true);
                  })
                }
              >
                {label}
              </button>
            ))}
            {fitSaved ? <p role="status">回答ありがとうございます。</p> : null}
          </section>
        </>
      ) : action && !planCompleted && practice?.started ? (
        <AiTrainingMissionCard
          pilot
          state={state}
          action={action}
          answer={answer}
          setAnswer={(text) => {
            setEditedAnswer({ assignmentId: action.id, text });
            setDraftFeedback(null);
          }}
          hintVisible={hint}
          setHintVisible={setHint}
          helpVisible={help}
          setHelpVisible={setHelp}
          supportSkill={null}
          postponed={postponed}
          setPostponed={setPostponed}
          interactionSaving={busy ? 'HINT_VIEWED' : null}
          barrierSaving={false}
          saving={busy}
          message={
            draftFeedback === 'saved'
              ? 'このタブに下書きを保存しました。'
              : draftFeedback === 'cleared'
                ? 'このタブの下書きを消去しました。'
                : ''
          }
          error={draftFeedback === 'failed' ? 'このタブに下書きを保存できませんでした。' : ''}
          recordInteraction={interaction}
          adjustMission={async () => {}}
          editGoal={() => {}}
          submitAnswer={submit}
          saveDraft={() => {
            const value = answer.trim() ? answer : null;
            const saved = writeTabDraft(draftKey, value);
            setDraftFeedback(saved ? (value === null ? 'cleared' : 'saved') : 'failed');
          }}
        />
      ) : null}
    </>
  );
}
