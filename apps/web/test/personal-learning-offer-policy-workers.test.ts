import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PERSONAL_LEARNING_EVIDENCE_SUBMISSION_VERSION,
  PERSONAL_LEARNING_PRACTICE_VERSION,
} from '@bunshin/application';

vi.mock('server-only', () => ({}));

const f = vi.hoisted(() => ({
  membership: vi.fn(),
  enrollment: vi.fn(),
  program: vi.fn(),
  answer: vi.fn(),
  assignment: vi.fn(),
  consent: vi.fn(),
  evidenceProvider: vi.fn(),
  runtime: vi.fn(),
  reserveRuntime: vi.fn(),
  prepareCall: vi.fn(),
}));

vi.mock('@bunshin/database', () => ({
  prisma: {
    groupMembership: { findFirst: f.membership },
    programEnrollment: { findFirst: f.enrollment },
    serviceProgram: { findFirst: f.program },
    trainingMissionAnswer: { findFirst: f.answer },
    programMissionAssignment: { findFirst: f.assignment },
  },
  trainingEnrollmentPeriodWhere: () => ({}),
}));
vi.mock('../src/services/ai-training-consent', () => ({
  requireAiTrainingUsageConsent: f.consent,
}));
vi.mock('../src/services/personal-learning-pilot-access', () => ({
  personalLearningPilotExecutionAllowed: () => true,
}));
vi.mock('../src/ai/learning-provider-runtime', () => ({
  resolveLearningProviderRuntimeConfiguration: f.runtime,
  reserveLearningProviderRuntimeConfiguration: f.reserveRuntime,
}));
vi.mock('../src/observability/personal-learning-ai-call', () => ({
  preparePersonalLearningAiCall: f.prepareCall,
}));
vi.mock('../src/providers/openai-learning-evidence-review', () => ({
  generateLearningEvidenceReview: f.evidenceProvider,
  learningEvidenceReviewBody: vi.fn(),
  LEARNING_EVIDENCE_REVIEW_PROMPT_VERSION: 'evidence-v1',
}));

import { executePersonalLearningEvidenceReview } from '../src/jobs/personal-learning-evidence-review';

describe('personal learning evidence worker boundaries', () => {
  const enrollmentId = '00000000-0000-4000-8000-000000000001';
  const topicId = '00000000-0000-4000-8000-000000000002';
  const input = {
    workspaceId: 'workspace',
    groupId: 'group',
    enrollmentId,
    answerId: 'answer',
    actorUserId: 'user',
    jobId: 'job',
    attemptCount: 1,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    f.membership.mockResolvedValue({ id: 'membership', serviceRole: 'PARTICIPANT' });
    f.enrollment.mockResolvedValue({ id: enrollmentId, serviceProgramId: 'program' });
    f.program.mockResolvedValue({
      settings: {
        moduleKey: 'AI_TRAINING_V1',
        learningOfferPolicy: 'UNKNOWN_POLICY',
        personalLearningPilot: {
          enabled: true,
          enrollmentIds: [enrollmentId],
          learningMode: 'DYNAMIC_V1',
          learningFeatures: {
            conversation: true,
            multiTopic: false,
            lineLearning: true,
            extendedScope: false,
          },
        },
      },
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it('ends evidence review as unavailable before consent or its AI Provider', async () => {
    await expect(executePersonalLearningEvidenceReview(input)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'practice evaluator unavailable',
    });
    expect(f.consent).not.toHaveBeenCalled();
    expect(f.evidenceProvider).not.toHaveBeenCalled();
  });

  it('passes the assigned topic to evidence review and rejects malformed topic data', async () => {
    f.program.mockResolvedValue({ settings: { learningOfferPolicy: 'AI_SKILL_V1' } });
    const candidateId = '00000000-0000-4000-8000-000000000003';
    f.answer.mockResolvedValue({
      id: 'answer',
      missionAssignmentId: 'assignment',
      evaluationStatus: 'PENDING',
      answer: JSON.stringify({
        schemaVersion: PERSONAL_LEARNING_EVIDENCE_SUBMISSION_VERSION,
        kind: 'TEXT',
        revision: 1,
        content: '練習の提出',
        candidateId,
        materialVersion: 1,
      }),
    });
    const assignment = (assignedTopic: string) => ({
      displaySnapshot: {
        dynamicPractice: {
          version: PERSONAL_LEARNING_PRACTICE_VERSION,
          topicId: assignedTopic,
          candidate: {
            id: candidateId,
            materialVersion: 1,
            originalText: '練習したい',
            proposal: {
              status: 'READY',
              reason: '本人の希望',
              questions: [],
              outcome: '質問を作る',
              explanation: '手順を確かめる',
              example: '短い質問',
              practice: ['書く'],
              evidence: ['質問文'],
              criteria: ['質問が具体的'],
            },
          },
        },
      },
    });
    f.assignment.mockResolvedValue(assignment('invalid'));
    await expect(executePersonalLearningEvidenceReview(input)).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    expect(f.runtime).not.toHaveBeenCalled();

    f.assignment.mockResolvedValue(assignment(topicId));
    vi.stubEnv(
      'PERSONAL_LEARNING_CALL_ADMISSION',
      JSON.stringify({
        workspaceId: enrollmentId,
        groupId: topicId,
        serviceProgramId: candidateId,
        dailyAttemptLimit: 4,
        maxConcurrent: 1,
        model: 'synthetic',
        maxRequestBytes: 10000,
        maxOutputTokens: 256,
        dailyCostLimitUsdMicros: 5000,
      }),
    );
    f.runtime.mockResolvedValue({ model: 'synthetic', requestCostUsdMicros: 100 });
    f.reserveRuntime.mockResolvedValue({ model: 'synthetic' });
    const stopBeforeProvider = new Error('synthetic stop before provider');
    f.prepareCall.mockRejectedValue(stopBeforeProvider);
    await expect(executePersonalLearningEvidenceReview(input)).rejects.toBe(stopBeforeProvider);
    expect(f.prepareCall).toHaveBeenCalledWith(
      expect.objectContaining({ topicId }),
      'assignment',
      'answer',
    );
    expect(f.evidenceProvider).not.toHaveBeenCalled();
  });
});
