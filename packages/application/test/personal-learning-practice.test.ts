import { describe, it, expect } from 'vitest';
import {
  parseStoredPersonalLearningEvidenceSubmission,
  validatePersonalLearningEvidenceReview,
  validatePersonalLearningEvidenceSubmission,
  validatePersonalLearningPracticeNote,
  validateRecoveryLessonProposal,
} from '../src/personal-learning-practice';
import type { LearningInteractiveMaterial } from '../src/personal-learning-interactive-material';
describe('practice self-report note', () => {
  it('accepts a short report without assigning completion or skills', () => {
    expect(() =>
      validatePersonalLearningPracticeNote('見出しを直せた。公開はまだしていない', 0),
    ).not.toThrow();
  });
  it.each([
    ['', 0],
    [' ', 0],
    ['報告 ', 0],
    ['a'.repeat(501), 0],
    ['報告', -1],
    ['報告', 1.5],
    ['報告', 1000],
  ] as const)('rejects invalid report/revision (%s, %s)', (text, revision) => {
    expect(() => validatePersonalLearningPracticeNote(text, revision)).toThrow();
  });
});

describe('recovery lesson quality', () => {
  const previous: LearningInteractiveMaterial = {
    version: 'LEARNING_INTERACTIVE_V1',
    format: 'DECISION',
    difficulty: 'STANDARD',
    estimatedMinutes: 5,
    title: 'AIが書いた案内の確認',
    objective: '元の案内資料で確かめる',
    scenario: 'AIが書いた会議案内を送る前に確認します。',
    sources: [{ label: '会議案内', text: '来週月曜日の午後です。' }],
    question: '最初に確認する情報は何ですか？',
    options: [
      { id: 'date', label: '日付', feedback: '元の案内と比較します。' },
      { id: 'font', label: '書体', feedback: '日時の正しさを先に確認します。' },
    ],
    correctOptionId: 'date',
    criterion: '日付が元の資料に一致している',
  };
  const revised: LearningInteractiveMaterial = {
    ...previous,
    format: 'EVIDENCE_COMPARE',
    difficulty: 'GUIDED',
    scenario: 'AIが書いた申込案内に締切を追加する。',
    question: '集計表と承認済み案内のどちらで締切を確かめますか？',
  };
  const ready = {
    status: 'READY',
    reason: '資料の確かめ方を復習する',
    questions: [],
    outcome: previous.objective,
    explanation: '元の資料と生成文を比べてください。',
    example: '会議の日時が資料の記載と同じか確認する。',
    practice: ['締切を確認する'],
    evidence: ['確認した資料名'],
    criteria: [previous.criterion],
  };
  const clarification = {
    status: 'NEEDS_CONTEXT',
    reason: '比較できる資料が不明です。',
    questions: ['使える元資料は何ですか？'],
    outcome: '',
    explanation: '',
    example: '',
    practice: [],
    evidence: [],
    criteria: [],
  };

  it('accepts a different guided exercise and permits a clarification when context is missing', () => {
    expect(
      validateRecoveryLessonProposal({ ...ready, interaction: revised }, previous),
    ).toMatchObject({
      interaction: revised,
    });
    expect(validateRecoveryLessonProposal(clarification, previous).status).toBe('NEEDS_CONTEXT');
    expect(() =>
      validateRecoveryLessonProposal({
        ...clarification,
        questions: [...clarification.questions, '使用する端末は何ですか？'],
      }),
    ).toThrow();
  });

  it('enforces the prior objective when it fits and accepts a concise focus for a long prior objective', () => {
    const outcome = '確認後の案内を承認済みの経路で送る';
    const different = { ...ready, outcome, interaction: { ...revised, objective: outcome } };
    expect(() => validateRecoveryLessonProposal(different, undefined, ready.outcome)).toThrow();
    expect(
      validateRecoveryLessonProposal(
        { ...ready, interaction: revised },
        undefined,
        ` ${ready.outcome} `,
      ).outcome,
    ).toBe(ready.outcome);
    expect(() =>
      validateRecoveryLessonProposal(different, undefined, '習'.repeat(241)),
    ).not.toThrow();
  });

  it.each([
    undefined,
    { ...revised, difficulty: 'CHALLENGE' },
    { ...revised, format: 'DECISION' },
    { ...revised, scenario: previous.scenario.replace('AI', 'ＡＩ') },
    { ...revised, question: previous.question.replace('？', '?') },
  ])('rejects missing adaptation or normalized repetition', (interaction) => {
    expect(() =>
      validateRecoveryLessonProposal(
        { ...ready, ...(interaction ? { interaction } : {}) },
        previous,
      ),
    ).toThrow();
  });
});

describe('practice draft', () => {
  it('accepts a submission-sized draft while keeping the short-report default', () => {
    expect(() => validatePersonalLearningPracticeNote('あ'.repeat(10_000), 0, true)).not.toThrow();
    expect(() => validatePersonalLearningPracticeNote('あ'.repeat(10_001), 0, true)).toThrow();
  });
});

describe('personal learning evidence', () => {
  it('keeps submitted text distinct from a self-report and versions each attempt', () => {
    expect(() =>
      validatePersonalLearningEvidenceSubmission({
        kind: 'TEXT',
        content: '見出し案',
        expectedRevision: 0,
      }),
    ).not.toThrow();
    expect(() =>
      validatePersonalLearningEvidenceSubmission({
        kind: 'SELF_REPORT',
        content: '一か所直した',
        expectedRevision: 1,
      }),
    ).not.toThrow();
    expect(
      parseStoredPersonalLearningEvidenceSubmission(
        JSON.stringify({
          schemaVersion: 'PERSONAL_LEARNING_EVIDENCE_V1',
          kind: 'TEXT',
          content: '見出し案',
          candidateId: '11111111-1111-4111-8111-111111111111',
          materialVersion: 1,
          revision: 1,
        }),
      )?.revision,
    ).toBe(1);
  });
  it('rejects invalid evidence and never accepts a PASS or skill score as a review', () => {
    expect(() =>
      validatePersonalLearningEvidenceSubmission({
        kind: 'TEXT',
        content: 'x ',
        expectedRevision: 0,
      }),
    ).toThrow();
    expect(() =>
      validatePersonalLearningEvidenceSubmission({
        kind: 'TEXT',
        content: 'x',
        expectedRevision: 100,
      }),
    ).toThrow();
    expect(parseStoredPersonalLearningEvidenceSubmission('{"result":"PASS"}')).toBeNull();
    expect(
      validatePersonalLearningEvidenceReview({
        state: 'FOLLOW_UP',
        observed: [],
        notEstablished: ['まだ'],
        feedback: '確認しました',
        nextAction: '一文追加してください',
      }),
    ).toBe(true);
    expect(
      validatePersonalLearningEvidenceReview({
        state: 'PASS',
        skills: { businessApplication: 99 },
      }),
    ).toBe(false);
  });
});
