import type { PersonalLearningPractice } from '@bunshin/application';
import { lessonCandidate, lessonWish } from './lesson-fixture';
export const practiceFixture = {
  assignmentId: '33333333-3333-4333-8333-333333333333',
  goalId: '44444444-4444-4444-8444-444444444444',
  planId: '55555555-5555-4555-8555-555555555555',
  planRevision: 1,
  startedAt: lessonWish.createdAt,
  candidate: { ...lessonCandidate, confirmedAt: lessonWish.createdAt },
  environment: {
    deviceType: lessonWish.deviceType,
    toolDescription: lessonWish.toolDescription,
    experienceDescription: null,
    currentPosition: null,
  },
  note: {
    revision: 1,
    text: '見出しで止まった',
    reportedAt: lessonWish.createdAt,
    evidenceLevel: 'SELF_REPORT',
  },
  support: { revision: 0, history: [] },
  submissions: [],
  nextCandidate: null,
} satisfies PersonalLearningPractice;
export const interactivePracticeFixture = {
  ...practiceFixture,
  candidate: {
    ...practiceFixture.candidate,
    proposal: {
      ...practiceFixture.candidate.proposal,
      interaction: {
        version: 'LEARNING_INTERACTIVE_V1',
        format: 'DECISION',
        difficulty: 'GUIDED',
        estimatedMinutes: 3,
        title: 'お店の案内を確認する',
        objective: '確認済みの営業時間を選ぶ',
        scenario: 'スマートフォンで紹介文を確認します。',
        sources: [{ label: '営業時間表', text: '開店は10時です。' }],
        question: 'どの時刻を案内しますか？',
        options: [
          { id: 'correct', label: '10時', feedback: '営業時間表と一致します。' },
          { id: 'wrong', label: '9時', feedback: '営業時間表をもう一度確認します。' },
        ],
        correctOptionId: 'correct',
        criterion: '確認済みの時刻を使う',
        hint: '営業時間表を見てください。',
      },
    },
  },
} satisfies PersonalLearningPractice;
export const supportedPracticeFixture = {
  ...practiceFixture,
  support: {
    revision: 1,
    history: [
      {
        id: '77777777-7777-4777-8777-777777777777',
        operationId: '88888888-8888-4888-8888-888888888888',
        revision: 1,
        noteRevision: 1,
        candidateId: practiceFixture.candidate.id,
        materialVersion: 1,
        reason: 'ENVIRONMENT_MISMATCH',
        text: '画面が違う',
        requestedAt: lessonWish.createdAt,
        status: 'READY',
        advice: {
          cause: 'ENVIRONMENT_MISMATCH',
          explanation: '画面の違いを確認します。能力の評価ではありません。',
          nextAction: 'いま表示されている内容を一つ教えてください',
          question: '',
        },
        promptVersion: 'synthetic-support-v1',
        usageKey: 'synthetic-support-usage',
        image: null,
      },
    ],
  },
} satisfies PersonalLearningPractice;
export const verifiedPracticeFixture = {
  ...practiceFixture,
  submissions: [
    {
      answerId: '99999999-9999-4999-8999-999999999999',
      revision: 1,
      kind: 'TEXT',
      content: '見出しを修正した結果です',
      status: 'READY',
      review: {
        state: 'CURRENT_STEP_EVIDENCE',
        observed: ['提出文で変更を確認'],
        notEstablished: ['別課題での再現'],
        feedback: '今回の基準に沿う提出がありました。',
        nextAction: '見出しの順序を比べてください。',
      },
      createdAt: lessonWish.createdAt,
    },
  ],
} satisfies PersonalLearningPractice;
