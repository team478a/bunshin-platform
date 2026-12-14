import { describe, it, expect } from 'vitest';
import {
  isManaberuSimpleLessonPrompt,
  validateLearningLessonProposal,
  validateStoredLearningLessonProposal,
} from '../src';
const ready = {
  status: 'READY',
  reason: '本人が行う練習',
  questions: [],
  outcome: '店の見出しを自分で直す',
  explanation: '希望をAIへ伝える',
  example: 'お店の特徴を説明する',
  practice: ['自分でAIへ入力する'],
  evidence: ['修正前後の見出し'],
  criteria: ['目的に合う変更を説明できる'],
};
const interaction = {
  version: 'LEARNING_INTERACTIVE_V1',
  format: 'EVIDENCE_COMPARE',
  difficulty: 'STANDARD',
  estimatedMinutes: 3,
  title: '案内文を照合する',
  objective: ready.outcome,
  scenario: '練習用の原票を用います',
  sources: [{ label: '原票', text: '確定時刻は11時です' }],
  question: '案内文の時刻は？',
  options: [
    { id: 'confirmed', label: '11時', feedback: '原票と一致します' },
    { id: 'early', label: '10時', feedback: '原票と異なります' },
  ],
  correctOptionId: 'confirmed',
  criterion: '原票に沿って時間を直す',
};
describe('versioned learning proposal', () => {
  it('falls back to the validated text of newer stored material without accepting extra provider output', () => {
    const newer = {
      ...ready,
      interaction: { version: 'LEARNING_INTERACTIVE_V1' },
      intentAnalysis: { kind: 'practice' },
    };
    expect(validateStoredLearningLessonProposal(newer)).toEqual(ready);
    expect(newer.interaction).toEqual({ version: 'LEARNING_INTERACTIVE_V1' });
    expect(() => validateLearningLessonProposal(newer)).toThrow();
    expect(() => validateStoredLearningLessonProposal({ ...newer, unexpected: true })).toThrow();
    expect(() => validateStoredLearningLessonProposal({ ...newer, criteria: [] })).toThrow();
  });
  it.each([
    ['lesson-simple-start-v1', true],
    ['lesson-simple-start-v1-adaptive-practice-v1', true],
    ['lesson-adaptive-practice-v1-simple-start-v1', true],
    ['lesson-intent-v1-adaptive-practice-v1', false],
    ['lesson-simple-start-v10', false],
  ])('recognizes simple start in %s', (version, allowed) => {
    expect(isManaberuSimpleLessonPrompt(version)).toBe(allowed);
  });
  it('preserves homepage-specific outcome, without six-skill scores', () =>
    expect(validateLearningLessonProposal(ready)).toEqual(ready));
  it('handles a different wish without theme branches', () =>
    expect(
      validateLearningLessonProposal({ ...ready, outcome: '自分で発表を練習する' }).outcome,
    ).toContain('発表'));
  it('accepts questions without claiming a runnable lesson', () =>
    expect(
      validateLearningLessonProposal({
        status: 'NEEDS_CONTEXT',
        reason: '端末の確認',
        questions: ['使う端末は？'],
        outcome: '',
        explanation: '',
        example: '',
        practice: [],
        evidence: [],
        criteria: [],
      }).status,
    ).toBe('NEEDS_CONTEXT'));
  it.each([
    { ...ready, skills: {} },
    { ...ready, evidence: [] },
    { ...ready, questions: ['何？'] },
    { ...ready, practice: [''] },
    { ...ready, outcome: 'x'.repeat(1201) },
    { ...ready, status: 'NEEDS_CONTEXT' },
    { ...ready, status: 'OUT_OF_SCOPE' },
    { ...ready, status: 'PASS' },
  ])('rejects invalid or overclaiming structure %#', (v) =>
    expect(() => validateLearningLessonProposal(v)).toThrow(),
  );
  it('preserves a validated interaction only with the same goal', () => {
    expect(validateLearningLessonProposal({ ...ready, interaction }).interaction).toEqual(
      interaction,
    );
    expect(() =>
      validateLearningLessonProposal({
        ...ready,
        interaction: { ...interaction, objective: '異なる目標' },
      }),
    ).toThrow();
  });
  it('rejects a candidate that would mark a wrong numeric choice as correct', () => {
    const numerical = {
      ...interaction,
      calculation: { operation: 'add', left: 10, right: 1, expected: 11 },
    };
    expect(
      validateLearningLessonProposal({ ...ready, interaction: numerical }).interaction,
    ).toEqual(numerical);
    expect(() =>
      validateLearningLessonProposal({
        ...ready,
        interaction: { ...numerical, correctOptionId: 'early' },
      }),
    ).toThrow();
  });
  it('does not attach runnable material to a question-only proposal', () => {
    expect(() =>
      validateLearningLessonProposal({
        status: 'NEEDS_CONTEXT',
        reason: '根拠を確認する',
        questions: ['確認する資料は？'],
        outcome: '',
        explanation: '',
        example: '',
        practice: [],
        evidence: [],
        criteria: [],
        interaction,
      }),
    ).toThrow();
  });
  it('clones mutable AI input', () => {
    const value = validateLearningLessonProposal(ready);
    value.practice.push('another');
    expect(ready.practice).toHaveLength(1);
  });
});
