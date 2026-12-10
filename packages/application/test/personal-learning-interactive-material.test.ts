import { expect, describe, it } from 'vitest';
import {
  evaluateLearningInteractiveChoice,
  recommendLearningInteraction,
  validateLearningInteractiveMaterial,
  type LearningInteractiveMaterial,
} from '../src/personal-learning-interactive-material';

const sample = {
  version: 'LEARNING_INTERACTIVE_V1',
  format: 'TIMELINE',
  difficulty: 'STANDARD',
  estimatedMinutes: 7,
  title: '仕込み数を判断する',
  objective: '在庫から必要な追加数を求める。',
  scenario: '開店前の準備で使う数を引き継ぎます。',
  sources: [
    { label: '予定表', text: '昼の提供予定は30食です。' },
    { label: '在庫表', text: '用意済みは18食です。' },
  ],
  question: '追加で何食を仕込みますか？',
  options: [
    { id: 'twelve', label: '12食', feedback: '30食から用意済みの18食を引きます。' },
    { id: 'eighteen', label: '18食', feedback: '用意済み数と追加数を分けて考えます。' },
  ],
  correctOptionId: 'twelve',
  criterion: '採用した予定と在庫の数字を示せる。',
  hint: '必要数は「提供予定 < 100食」など、資料の確定値で判断します。',
  calculation: { operation: 'subtract', left: 30, right: 18, expected: 12 },
} satisfies LearningInteractiveMaterial;

describe('interactive learning material', () => {
  it('returns a fresh data-only snapshot and distinctive feedback for each choice', () => {
    const material = validateLearningInteractiveMaterial(sample);
    expect(material).toEqual(sample);
    expect(material.sources).not.toBe(sample.sources);
    expect(material.options).not.toBe(sample.options);
    expect(evaluateLearningInteractiveChoice(material, 'twelve')).toEqual({
      correct: true,
      feedback: sample.options[0]?.feedback,
    });
    expect(evaluateLearningInteractiveChoice(material, 'eighteen')).toEqual({
      correct: false,
      feedback: sample.options[1]?.feedback,
    });
    expect(() => evaluateLearningInteractiveChoice(material, 'unlisted')).toThrowError(
      expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    );
  });

  it.each([
    [{ operation: 'add', left: 1200, right: 300, expected: 1500 }, '１，５００ 円', '1,200円'],
    [{ operation: 'subtract', left: 18, right: 30, expected: -12 }, '−12食', '12食'],
    [{ operation: 'multiply', left: 3, right: 4, expected: 12 }, '12', '18'],
  ])(
    'matches deterministic arithmetic to the selected answer (%j)',
    (calculation, correct, wrong) => {
      const material = validateLearningInteractiveMaterial({
        ...sample,
        calculation,
        options: [
          { ...sample.options[0], label: correct },
          { ...sample.options[1], label: wrong },
        ],
      });
      expect(material.calculation).toEqual(calculation);
      expect(evaluateLearningInteractiveChoice(material, 'twelve').correct).toBe(true);
      expect(evaluateLearningInteractiveChoice(material, 'eighteen').correct).toBe(false);
    },
  );

  it.each([
    ['valid arithmetic but the wrong answer selected', sample.options, 'eighteen'],
    [
      'neither choice matches the expected value',
      [{ ...sample.options[0], label: '13食' }, sample.options[1]],
      'twelve',
    ],
    [
      'duplicate amount with a different notation',
      [sample.options[0], { ...sample.options[1], label: '+１２食' }],
      'twelve',
    ],
    ['mixed units', [sample.options[0], { ...sample.options[1], label: '18箱' }], 'twelve'],
    [
      'malformed digit grouping',
      [sample.options[0], { ...sample.options[1], label: '1,8食' }],
      'twelve',
    ],
    [
      'ambiguous numeric label',
      [sample.options[0], { ...sample.options[1], label: '18食か20食' }],
      'twelve',
    ],
  ])('rejects numeric choices with %s', (_label, options, correctOptionId) => {
    expect(() =>
      validateLearningInteractiveMaterial({ ...sample, options, correctOptionId }),
    ).toThrowError(expect.objectContaining({ code: 'VALIDATION_ERROR' }));
  });

  it.each([
    { estimatedMinutes: 16 },
    { estimatedMinutes: 0 },
    { estimatedMinutes: 1.5 },
    { format: 'IFRAME' },
    { title: '過'.repeat(121) },
    { scenario: '<img src="x" onerror="run()">' },
    { hint: '＜script＞alert(1)＜/script＞' },
    { question: 'javascript:run()' },
    { assetUrl: 'https://example.test/asset' },
    { sources: [] },
    { sources: [{ label: '予定表', text: '根拠', src: 'https://example.test/asset' }] },
    {
      sources: [
        { label: '予定表', text: '根拠' },
        { label: '予定表 ', text: '別の根拠' },
      ],
    },
    { options: [sample.options[0]] },
    { options: [sample.options[0], { ...sample.options[1], id: 'twelve' }] },
    { options: [sample.options[0], { ...sample.options[1], label: '１２食' }] },
    { correctOptionId: 'unknown' },
    { calculation: { operation: 'subtract', left: 30, right: 18, expected: 11 } },
    {
      calculation: { operation: 'multiply', left: Number.MAX_SAFE_INTEGER, right: 2, expected: 0 },
    },
    { calculation: { operation: 'divide', left: 30, right: 5, expected: 6 } },
    { calculation: { operation: 'add', left: 10.1, right: 2, expected: 12.1 } },
  ])('rejects malformed data %o', (patch) => {
    expect(() => validateLearningInteractiveMaterial({ ...sample, ...patch })).toThrowError(
      expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    );
  });

  it('rejects inherited data and does not invoke getters when checking plain objects', () => {
    expect(() => validateLearningInteractiveMaterial(Object.create(sample))).toThrowError(
      expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    );
    let touched = false;
    const hostile = { ...sample };
    Object.defineProperty(hostile, 'title', {
      enumerable: true,
      get() {
        touched = true;
        return 'fixture';
      },
    });
    expect(() => validateLearningInteractiveMaterial(hostile)).toThrowError(
      expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    );
    expect(touched).toBe(false);
  });
});

describe('interactive learning adaptation hints', () => {
  it('suggests an application or shorter guided practice with a changed format', () => {
    expect(recommendLearningInteraction(sample, 'CURRENT_STEP_EVIDENCE')).toEqual({
      kind: 'APPLICATION',
      format: 'SIMULATION',
      difficulty: 'CHALLENGE',
      estimatedMinutes: 9,
    });
    expect(recommendLearningInteraction(sample, 'FOLLOW_UP')).toEqual({
      kind: 'REMEDIATE',
      format: 'EVIDENCE_COMPARE',
      difficulty: 'GUIDED',
      estimatedMinutes: 5,
    });
    expect(
      recommendLearningInteraction({ ...sample, estimatedMinutes: 15 }, 'CURRENT_STEP_EVIDENCE')
        .estimatedMinutes,
    ).toBe(15);
    expect(
      recommendLearningInteraction(
        { ...sample, format: 'EVIDENCE_COMPARE', estimatedMinutes: 1 },
        'FOLLOW_UP',
      ),
    ).toMatchObject({
      format: 'DIALOGUE',
      estimatedMinutes: 1,
    });
  });

  it.each(['SELF_REPORT_ONLY', 'UNABLE_TO_ASSESS'] as const)(
    'keeps the format and difficulty while seeking evidence when %s',
    (evidence) => {
      expect(recommendLearningInteraction(sample, evidence)).toEqual({
        kind: 'VERIFY',
        format: sample.format,
        difficulty: sample.difficulty,
        estimatedMinutes: sample.estimatedMinutes,
      });
    },
  );
});
