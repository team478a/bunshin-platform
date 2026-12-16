import { ApplicationError } from '@bunshin/shared';
import type { PersonalLearningActor } from './personal-learning-persistence';
import {
  validateLearningLessonProposal,
  type LearningLessonProposal,
  type SavedLearningLessonCandidate,
} from './personal-learning-lesson-candidate';
import {
  evaluateLearningInteractiveChoice,
  type LearningInteractiveMaterial,
} from './personal-learning-interactive-material';
import type { SavedPersonalLearningRequest } from './personal-learning-request';
import type { PracticeSupportState } from './personal-learning-practice-support';

export const PERSONAL_LEARNING_PRACTICE_VERSION = 'PERSONAL_LEARNING_PRACTICE_V1';
export const PERSONAL_LEARNING_PRACTICE_MISSION = 'PERSONAL_LEARNING_DYNAMIC_PRACTICE';
export const PERSONAL_LEARNING_PRACTICE_FEEDBACK = 'PERSONAL_LEARNING_PRACTICE_FEEDBACK';
export const PERSONAL_LEARNING_RECOVERY_PROPOSAL_EVENT = 'PERSONAL_LEARNING_RECOVERY_PROPOSED';
export const PERSONAL_LEARNING_RECOVERY_REQUEST_KEY_PREFIX = 'practice-recovery:';
export const PERSONAL_LEARNING_RECOVERY_OBJECTIVE_MAX_LENGTH = 240;

export function validateRecoveryLessonProposal(
  value: unknown,
  previousInteraction?: LearningInteractiveMaterial,
  previousOutcome?: string,
): LearningLessonProposal {
  const proposal = validateLearningLessonProposal(value);
  if (proposal.status === 'NEEDS_CONTEXT' && proposal.questions.length !== 1)
    throw new ApplicationError('VALIDATION_ERROR', 'recovery clarification must ask one question');
  if (proposal.status !== 'READY') return proposal;
  const normalize = (text: string) =>
    text.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  const interaction = proposal.interaction;
  const objective = normalize(previousOutcome ?? previousInteraction?.objective ?? '');
  if (
    !interaction ||
    interaction.difficulty !== 'GUIDED' ||
    (previousInteraction &&
      (previousInteraction.format === interaction.format ||
        normalize(previousInteraction.scenario) === normalize(interaction.scenario) ||
        normalize(previousInteraction.question) === normalize(interaction.question)))
  )
    throw new ApplicationError(
      'VALIDATION_ERROR',
      'recovery interaction must use a new guided exercise',
    );
  if (
    objective &&
    objective.length <= PERSONAL_LEARNING_RECOVERY_OBJECTIVE_MAX_LENGTH &&
    normalize(proposal.outcome) !== objective
  )
    throw new ApplicationError(
      'VALIDATION_ERROR',
      'recovery exercise must keep the learning objective',
    );
  return proposal;
}
export const PRACTICE_FEEDBACK_CATEGORIES = [
  'INSTRUCTIONS_UNCLEAR',
  'PRACTICE_TOO_DIFFICULT',
  'USE_SPREADSHEET',
  'USE_EMAIL',
  'USE_IMAGE',
  'USE_WEBSITE',
  'USE_OTHER_MATERIAL',
] as const;
export type PracticeFeedbackCategory = (typeof PRACTICE_FEEDBACK_CATEGORIES)[number];
export const practiceFeedbackLabel: Record<PracticeFeedbackCategory, string> = {
  INSTRUCTIONS_UNCLEAR: '何から始めるか分からない',
  PRACTICE_TOO_DIFFICULT: '練習が難しい',
  USE_SPREADSHEET: '表やスプレッドシートを使いたい',
  USE_EMAIL: 'メールを使いたい',
  USE_IMAGE: '写真や画像を使いたい',
  USE_WEBSITE: 'ホームページを使いたい',
  USE_OTHER_MATERIAL: 'その他の資料を使いたい',
};
export function isPracticeFeedbackCategory(value: unknown): value is PracticeFeedbackCategory {
  return PRACTICE_FEEDBACK_CATEGORIES.some((category) => category === value);
}
export const PERSONAL_LEARNING_EVIDENCE_SUBMISSION_VERSION = 'PERSONAL_LEARNING_EVIDENCE_V1';
export const PRACTICE_QUIZ_OPTION_ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$/;
export type PersonalLearningEvidenceKind = 'TEXT' | 'SELF_REPORT';
export interface PersonalLearningQuizEvidence {
  question: string;
  criterion: string;
  selectedAnswer: string;
  correct: boolean;
}

export function resolvePracticeQuizEvidence(
  material: LearningInteractiveMaterial | undefined,
  optionId: string,
): PersonalLearningQuizEvidence | null {
  const option = material?.options.find(({ id }) => id === optionId);
  if (!material || !option) return null;
  return {
    question: material.question,
    criterion: material.criterion,
    selectedAnswer: option.label,
    correct: evaluateLearningInteractiveChoice(material, optionId).correct,
  };
}
export type PersonalLearningEvidenceReviewState =
  'CURRENT_STEP_EVIDENCE' | 'FOLLOW_UP' | 'SELF_REPORT_ONLY' | 'UNABLE_TO_ASSESS';
export interface PersonalLearningEvidenceReview {
  state: PersonalLearningEvidenceReviewState;
  observed: string[];
  notEstablished: string[];
  feedback: string;
  nextAction: string;
}
export interface PersonalLearningPracticeSubmission {
  answerId: string;
  revision: number;
  kind: PersonalLearningEvidenceKind;
  content: string;
  quizOptionId?: string;
  status: 'PENDING' | 'READY' | 'FAILED';
  review: PersonalLearningEvidenceReview | null;
  createdAt: string;
}
export interface StoredPersonalLearningEvidenceSubmission {
  schemaVersion: typeof PERSONAL_LEARNING_EVIDENCE_SUBMISSION_VERSION;
  kind: PersonalLearningEvidenceKind;
  content: string;
  quizOptionId?: string;
  candidateId: string;
  materialVersion: number;
  revision: number;
}
export interface PersonalLearningPractice {
  assignmentId: string;
  goalId: string;
  planId: string;
  planRevision: number;
  startedAt: string;
  candidate: SavedLearningLessonCandidate;
  environment: Pick<
    SavedPersonalLearningRequest,
    'deviceType' | 'toolDescription' | 'experienceDescription' | 'currentPosition'
  >;
  note: { revision: number; text: string; reportedAt: string; evidenceLevel: 'SELF_REPORT' } | null;
  support: PracticeSupportState;
  submissions: PersonalLearningPracticeSubmission[];
  nextCandidate: SavedLearningLessonCandidate | null;
  recoveryCandidate?: SavedLearningLessonCandidate | null;
  feedback?: PracticeFeedbackCategory[];
}

export function validatePersonalLearningEvidenceSubmission(input: {
  kind: PersonalLearningEvidenceKind;
  content: string;
  expectedRevision: number;
  quizOptionId?: string | undefined;
}): void {
  if (
    !['TEXT', 'SELF_REPORT'].includes(input.kind) ||
    typeof input.content !== 'string' ||
    input.content !== input.content.trim() ||
    !input.content ||
    input.content.length > 10_000 ||
    !Number.isSafeInteger(input.expectedRevision) ||
    input.expectedRevision < 0 ||
    input.expectedRevision >= 100 ||
    (input.quizOptionId !== undefined &&
      (input.kind !== 'TEXT' ||
        typeof input.quizOptionId !== 'string' ||
        !PRACTICE_QUIZ_OPTION_ID.test(input.quizOptionId)))
  )
    throw new ApplicationError('VALIDATION_ERROR', 'invalid practice evidence');
}

export function validatePersonalLearningEvidenceReview(
  value: unknown,
): value is PersonalLearningEvidenceReview {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  const strings = (input: unknown) =>
    Array.isArray(input) &&
    input.length <= 8 &&
    input.every((s) => typeof s === 'string' && s.length <= 240);
  return (
    ['CURRENT_STEP_EVIDENCE', 'FOLLOW_UP', 'SELF_REPORT_ONLY', 'UNABLE_TO_ASSESS'].includes(
      String(v.state),
    ) &&
    strings(v.observed) &&
    strings(v.notEstablished) &&
    typeof v.feedback === 'string' &&
    v.feedback.trim().length > 0 &&
    v.feedback.length <= 500 &&
    typeof v.nextAction === 'string' &&
    v.nextAction.length <= 500 &&
    (!['UNABLE_TO_ASSESS', 'SELF_REPORT_ONLY'].includes(String(v.state)) ||
      v.nextAction.trim().length > 0)
  );
}

export function parseStoredPersonalLearningEvidenceSubmission(
  value: string,
): StoredPersonalLearningEvidenceSubmission | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const v = parsed as Record<string, unknown>;
    const hasQuiz = Object.hasOwn(v, 'quizOptionId');
    if (
      Object.keys(v).length !== (hasQuiz ? 7 : 6) ||
      (hasQuiz && typeof v.quizOptionId !== 'string') ||
      v.schemaVersion !== PERSONAL_LEARNING_EVIDENCE_SUBMISSION_VERSION ||
      !['TEXT', 'SELF_REPORT'].includes(String(v.kind)) ||
      typeof v.content !== 'string' ||
      typeof v.candidateId !== 'string' ||
      !/^[0-9a-f-]{36}$/i.test(v.candidateId) ||
      v.materialVersion !== 1 ||
      !Number.isSafeInteger(v.revision) ||
      Number(v.revision) < 1 ||
      Number(v.revision) > 100
    )
      return null;
    validatePersonalLearningEvidenceSubmission({
      kind: v.kind as PersonalLearningEvidenceKind,
      content: v.content,
      expectedRevision: Number(v.revision) - 1,
      ...(typeof v.quizOptionId === 'string' ? { quizOptionId: v.quizOptionId } : {}),
    });
    return v as unknown as StoredPersonalLearningEvidenceSubmission;
  } catch {
    return null;
  }
}
export interface PersonalLearningPracticeState {
  allowed: boolean;
  current: PersonalLearningPractice | null;
}
export interface PersonalLearningPracticeRepository {
  readPractice(actor: PersonalLearningActor): Promise<PersonalLearningPracticeState>;
  startPractice(input: {
    actor: PersonalLearningActor;
    requestId: string;
    requestRevision: number;
    candidateId: string;
    previousAssignmentId?: string;
  }): Promise<PersonalLearningPractice>;
  createNextPracticeRequest(input: {
    actor: PersonalLearningActor;
    assignmentId: string;
    operationId: string;
    clarification?: { candidateId: string; answer: string };
  }): Promise<SavedPersonalLearningRequest>;
  createRecoveryPracticeRequest(input: {
    actor: PersonalLearningActor;
    assignmentId: string;
    operationId: string;
  }): Promise<SavedPersonalLearningRequest>;
  recordPracticeFeedback(input: {
    actor: PersonalLearningActor;
    assignmentId: string;
    category: PracticeFeedbackCategory;
  }): Promise<PersonalLearningPracticeState>;
  recordPracticeNote(input: {
    actor: PersonalLearningActor;
    assignmentId: string;
    operationId: string;
    expectedRevision: number;
    text: string;
    draft?: true;
  }): Promise<PersonalLearningPractice>;
}
export function validatePersonalLearningPracticeNote(
  text: string,
  revision: number,
  draft = false,
): void {
  if (
    typeof text !== 'string' ||
    !text.trim() ||
    text !== text.trim() ||
    text.length > (draft ? 10_000 : 500) ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    revision >= 1000
  )
    throw new ApplicationError('VALIDATION_ERROR', 'invalid practice note');
}
