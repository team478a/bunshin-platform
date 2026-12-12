import { ApplicationError } from '@bunshin/shared';
import type { PersonalLearningEvidenceReviewState } from './personal-learning-practice';

export const LEARNING_INTERACTIVE_FORMATS = [
  'DECISION',
  'EVIDENCE_COMPARE',
  'DIALOGUE',
  'TIMELINE',
  'SIMULATION',
] as const;
export const LEARNING_INTERACTIVE_DIFFICULTIES = ['GUIDED', 'STANDARD', 'CHALLENGE'] as const;

export interface LearningInteractiveMaterial {
  version: 'LEARNING_INTERACTIVE_V1';
  format: (typeof LEARNING_INTERACTIVE_FORMATS)[number];
  difficulty: (typeof LEARNING_INTERACTIVE_DIFFICULTIES)[number];
  estimatedMinutes: number;
  title: string;
  objective: string;
  scenario: string;
  sources: { label: string; text: string }[];
  question: string;
  options: { id: string; label: string; feedback: string }[];
  correctOptionId: string;
  criterion: string;
  hint?: string;
  calculation?: {
    operation: 'add' | 'subtract' | 'multiply';
    left: number;
    right: number;
    expected: number;
  };
}

export interface LearningInteractionRecommendation {
  kind: 'APPLICATION' | 'REMEDIATE' | 'VERIFY';
  format: LearningInteractiveMaterial['format'];
  difficulty: LearningInteractiveMaterial['difficulty'];
  estimatedMinutes: number;
}

function invalidMaterial(): never {
  throw new ApplicationError('VALIDATION_ERROR', 'invalid interactive learning material');
}

function record(value: unknown, required: string[], optional: string[] = []) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return invalidMaterial();
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return invalidMaterial();
  const allowed = new Set([...required, ...optional]);
  if (!required.every((key) => Object.hasOwn(value, key))) return invalidMaterial();
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !allowed.has(key)) return invalidMaterial();
    const property = Object.getOwnPropertyDescriptor(value, key);
    if (!property?.enumerable || !Object.hasOwn(property, 'value')) return invalidMaterial();
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, max: number): string {
  if (typeof value !== 'string' || value.length > max || !value.trim()) return invalidMaterial();
  const normalized = value.normalize('NFKC');
  // Plain text comparisons such as "金額 < 100" are valid; executable content is not.
  if (/<(?:[a-z/!?])|(?:javascript|vbscript|data)\s*:/i.test(normalized)) return invalidMaterial();
  return value;
}

function member<T extends string>(value: unknown, choices: readonly T[]): T {
  return choices.find((choice) => choice === value) ?? invalidMaterial();
}

function integer(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) return invalidMaterial();
  return value;
}

function items(value: unknown, min: number, max: number): unknown[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) return invalidMaterial();
  return Array.from(value);
}

function optionId(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$/.test(value))
    return invalidMaterial();
  return value;
}

function normalizedLabel(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function unique(values: (string | number)[]): void {
  if (new Set(values).size !== values.length) invalidMaterial();
}

function calculation(value: unknown): NonNullable<LearningInteractiveMaterial['calculation']> {
  const input = record(value, ['operation', 'left', 'right', 'expected']);
  const operation = member(input.operation, ['add', 'subtract', 'multiply'] as const);
  const left = integer(input.left);
  const right = integer(input.right);
  const expected = integer(input.expected);
  const a = BigInt(left);
  const b = BigInt(right);
  const computed = { add: a + b, subtract: a - b, multiply: a * b }[operation];
  if (computed !== BigInt(expected)) return invalidMaterial();
  return { operation, left, right, expected };
}

function numericChoice(label: string): { amount: number; unit: string } {
  const normalized = label.normalize('NFKC').trim().replace(/^−/, '-');
  const match = /^([+-]?(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+))\s*([\p{L}%°]+)?$/u.exec(normalized);
  if (!match?.[1]) return invalidMaterial();
  return { amount: integer(Number(match[1].replaceAll(',', ''))), unit: match[2] ?? '' };
}

function validateCalculationChoices(
  options: LearningInteractiveMaterial['options'],
  correctOptionId: string,
  expected: number,
): void {
  const choices = options.map(({ id, label }) => ({ id, ...numericChoice(label) }));
  unique(choices.map(({ amount }) => amount));
  if (
    new Set(choices.map(({ unit }) => unit)).size !== 1 ||
    choices.find(({ amount }) => amount === expected)?.id !== correctOptionId
  )
    invalidMaterial();
}

/** Checks data shape, referential integrity and the arithmetic behind the selected answer. */
export function validateLearningInteractiveMaterial(value: unknown): LearningInteractiveMaterial {
  const input = record(
    value,
    [
      'version',
      'format',
      'difficulty',
      'estimatedMinutes',
      'title',
      'objective',
      'scenario',
      'sources',
      'question',
      'options',
      'correctOptionId',
      'criterion',
    ],
    ['hint', 'calculation'],
  );
  if (input.version !== 'LEARNING_INTERACTIVE_V1') return invalidMaterial();
  const estimatedMinutes = integer(input.estimatedMinutes);
  if (estimatedMinutes < 1 || estimatedMinutes > 15) return invalidMaterial();
  const sources = items(input.sources, 1, 4).map((value) => {
    const source = record(value, ['label', 'text']);
    return { label: text(source.label, 80), text: text(source.text, 480) };
  });
  const options = items(input.options, 2, 4).map((value) => {
    const option = record(value, ['id', 'label', 'feedback']);
    return {
      id: optionId(option.id),
      label: text(option.label, 240),
      feedback: text(option.feedback, 480),
    };
  });
  unique(sources.map((source) => normalizedLabel(source.label)));
  unique(options.map((option) => option.id));
  unique(options.map((option) => normalizedLabel(option.label)));
  const correctOptionId = optionId(input.correctOptionId);
  if (!options.some((option) => option.id === correctOptionId)) return invalidMaterial();
  const verifiedCalculation = Object.hasOwn(input, 'calculation')
    ? calculation(input.calculation)
    : null;
  if (verifiedCalculation)
    validateCalculationChoices(options, correctOptionId, verifiedCalculation.expected);
  return {
    version: input.version,
    format: member(input.format, LEARNING_INTERACTIVE_FORMATS),
    difficulty: member(input.difficulty, LEARNING_INTERACTIVE_DIFFICULTIES),
    estimatedMinutes,
    title: text(input.title, 120),
    objective: text(input.objective, 240),
    scenario: text(input.scenario, 800),
    sources,
    question: text(input.question, 320),
    options,
    correctOptionId,
    criterion: text(input.criterion, 320),
    ...(Object.hasOwn(input, 'hint') ? { hint: text(input.hint, 320) } : {}),
    ...(verifiedCalculation ? { calculation: verifiedCalculation } : {}),
  };
}

export function evaluateLearningInteractiveChoice(
  material: LearningInteractiveMaterial,
  optionId: string,
): { correct: boolean; feedback: string } {
  const option = material.options.find((candidate) => candidate.id === optionId);
  if (!option)
    throw new ApplicationError('VALIDATION_ERROR', 'unknown interactive learning option');
  return { correct: option.id === material.correctOptionId, feedback: option.feedback };
}

const applicationFormat: Record<
  LearningInteractiveMaterial['format'],
  LearningInteractiveMaterial['format']
> = {
  DECISION: 'DIALOGUE',
  EVIDENCE_COMPARE: 'TIMELINE',
  DIALOGUE: 'SIMULATION',
  TIMELINE: 'SIMULATION',
  SIMULATION: 'DECISION',
};

/** A design hint for the next draft. The existing evidence/assignment gate controls advancement. */
export function recommendLearningInteraction(
  material: LearningInteractiveMaterial,
  evidence: PersonalLearningEvidenceReviewState,
): LearningInteractionRecommendation {
  if (evidence === 'CURRENT_STEP_EVIDENCE') {
    return {
      kind: 'APPLICATION',
      format: applicationFormat[material.format],
      difficulty: material.difficulty === 'GUIDED' ? 'STANDARD' : 'CHALLENGE',
      estimatedMinutes: Math.min(15, material.estimatedMinutes + 2),
    };
  }
  if (evidence === 'FOLLOW_UP') {
    return {
      kind: 'REMEDIATE',
      format: material.format === 'EVIDENCE_COMPARE' ? 'DIALOGUE' : 'EVIDENCE_COMPARE',
      difficulty: 'GUIDED',
      estimatedMinutes: Math.max(1, Math.min(5, material.estimatedMinutes - 1)),
    };
  }
  return {
    kind: 'VERIFY',
    format: material.format,
    difficulty: material.difficulty,
    estimatedMinutes: material.estimatedMinutes,
  };
}
