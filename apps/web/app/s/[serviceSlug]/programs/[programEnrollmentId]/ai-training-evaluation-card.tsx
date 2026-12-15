import { TRAINING_SKILL_LABELS } from '@bunshin/capability-training';
import type {
  TrainingEvaluation,
  TrainingParticipantState,
  TrainingWorkResult,
} from './ai-training-types';

const skillStateLabel = (score: number) =>
  score >= 80 ? 'よくできています' : score >= 60 ? 'できています' : '練習中です';

export function AiTrainingEvaluationCard({
  serviceSlug,
  state,
  evaluation,
  message,
  error,
  toolkitSaving,
  toolkitSaved,
  saving,
  workResult,
  workResultSaving,
  saveToToolkit,
  saveWorkResult,
  loadNextMission,
  pilot = false,
  completesPlan = false,
}: {
  serviceSlug: string;
  state: TrainingParticipantState;
  evaluation: TrainingEvaluation;
  message: string;
  error: string;
  toolkitSaving: boolean;
  toolkitSaved: boolean;
  saving: boolean;
  workResult: TrainingWorkResult | null;
  workResultSaving: boolean;
  saveToToolkit: () => Promise<void>;
  saveWorkResult: (result: TrainingWorkResult) => Promise<void>;
  loadNextMission: () => Promise<void>;
  pilot?: boolean;
  completesPlan?: boolean;
}) {
  const completionAvailable = completesPlan && evaluation.result === 'PASS';
  return (
    <section className="service-entry__card training-card" aria-labelledby="training-result-title">
      <p className="eyebrow">回答の確認結果</p>
      <h2 id="training-result-title">
        {evaluation.result === 'PASS' ? 'できています' : 'もう一度、短く復習しましょう'}
      </h2>
      <div className="training-score" aria-label={`理解度 ${evaluation.understanding}点`}>
        <strong>{evaluation.understanding}</strong>
        <span>理解度 / 100</span>
      </div>
      <div className="training-skill-results">
        <h3>今回確認した力</h3>
        {evaluation.evaluatedSkillKeys.map((skill) => {
          const score = evaluation.skills[skill];
          return (
            <div className="training-skill-result" key={skill}>
              <div>
                <strong>{TRAINING_SKILL_LABELS[skill]}</strong>
                <span>{skillStateLabel(score)}</span>
              </div>
              <span
                className="training-skill-result__bar"
                role="meter"
                aria-label={`${TRAINING_SKILL_LABELS[skill]} ${score}点`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={score}
              >
                <span style={{ width: `${score}%` }} />
              </span>
            </div>
          );
        })}
      </div>
      {evaluation.strengths.length ? (
        <div className="training-feedback training-feedback--good">
          <h3>できているところ</h3>
          <ul>
            {evaluation.strengths.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {evaluation.weaknesses.length ? (
        <div className="training-feedback">
          <h3>次に意識するところ</h3>
          <ul>
            {evaluation.weaknesses.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="training-recommendation">
        {completionAvailable
          ? '最終課題に合格しました。学習プランを完了しましょう。'
          : evaluation.nextRecommendation}
      </p>
      {message ? <p className="notice notice--success">{message}</p> : null}
      {error ? <p className="notice notice--error">{error}</p> : null}
      {!pilot && evaluation.result === 'PASS' ? (
        <div className="training-toolkit-save">
          <h3>この方法を実際の仕事で使いましたか？</h3>
          <div className="training-support-actions">
            {(
              [
                ['USED_AS_IS', 'そのまま使った'],
                ['USED_WITH_EDITS', '修正して使った'],
                ['NOT_USED_YET', 'まだ使っていない'],
                ['NOT_APPLICABLE', '今回の仕事では使わない'],
              ] as const
            ).map(([value, label]) => (
              <button
                className={
                  workResult === value ? 'button button--primary' : 'button button--secondary'
                }
                type="button"
                key={value}
                disabled={workResultSaving || workResult !== null}
                onClick={() => void saveWorkResult(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {!pilot && evaluation.result === 'PASS' ? (
        <div className="training-toolkit-save">
          <h3>仕事でまた使う回答ですか？</h3>
          <p>必要なものだけを、自分専用のMy AI Toolkitへ保存できます。</p>
          <button
            className="button button--secondary button--full"
            type="button"
            onClick={() => {
              void saveToToolkit();
            }}
            disabled={toolkitSaving || toolkitSaved}
          >
            {toolkitSaving
              ? '保存しています…'
              : toolkitSaved
                ? 'My AI Toolkitに保存済み'
                : 'My AI Toolkitに保存する'}
          </button>
        </div>
      ) : null}
      {!pilot ? (
        <a
          className="button button--secondary button--full"
          href={`/s/${encodeURIComponent(serviceSlug)}/programs/${state.enrollmentId}/toolkit`}
        >
          My AI Toolkitを見る
        </a>
      ) : null}
      <button
        className="button button--primary button--full"
        type="button"
        onClick={() => {
          void loadNextMission();
        }}
        disabled={saving || (!pilot && evaluation.result === 'PASS' && workResult === null)}
      >
        {saving
          ? '更新しています…'
          : evaluation.result === 'REVIEW'
            ? '復習してもう一度回答する'
            : completionAvailable
              ? '学習プランを完了する'
              : !pilot && workResult === null
                ? '仕事で使ったかを選んでください'
                : '次の課題を見る'}
      </button>
    </section>
  );
}
