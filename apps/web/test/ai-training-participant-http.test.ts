import { beforeEach, expect, it, vi } from 'vitest';

const dependencies = vi.hoisted(() => ({
  approvePilotAccess: vi.fn(),
  submit: vi.fn(),
  record: vi.fn(),
  enqueue: vi.fn(),
}));
vi.mock('../src/auth/current-user', () => ({
  currentUserProvider: () =>
    Promise.resolve({ getCurrentUser: () => Promise.resolve({ userId: 'learner' }) }),
}));
vi.mock('../src/auth/request-security', () => ({ requireSameOrigin: vi.fn() }));
vi.mock('../src/services/public-service', () => ({
  resolveMemberServiceContext: () =>
    Promise.resolve({ workspaceId: 'workspace', serviceId: 'group' }),
}));
vi.mock('../src/services/personal-learning-pilot-access', () => ({
  requirePersonalLearningPilotForReservedProgram: dependencies.approvePilotAccess,
}));
vi.mock('../src/services/ai-training-evaluation-queue', () => ({
  enqueueAiTrainingEvaluation: dependencies.enqueue,
}));
vi.mock('@bunshin/database', () => ({
  prisma: {
    groupMembership: {
      findFirst: () => Promise.resolve({ id: 'membership', serviceRole: 'PARTICIPANT' }),
    },
    programEnrollment: { findFirst: () => Promise.resolve({ id: enrollmentId }) },
    trainingMissionAnswer: {
      findFirst: () => Promise.resolve({ id: answerId, evaluationStatus: 'FAILED' }),
    },
  },
  trainingEnrollmentPeriodWhere: () => ({}),
  PrismaTrainingAnswerRepository: class {
    submit = dependencies.submit;
  },
  PrismaTrainingInteractionRepository: class {
    record = dependencies.record;
  },
}));

import {
  recordAiTrainingInteractionResponse,
  submitAiTrainingAnswerResponse,
} from '../src/http/ai-training-participant';
import { evaluateAiTrainingAnswerResponse } from '../src/http/ai-training-evaluation';

const enrollmentId = '00000000-0000-4000-8000-000000000001';
const missionAssignmentId = '00000000-0000-4000-8000-000000000002';
const idempotencyKey = '00000000-0000-4000-8000-000000000003';
const answerId = '00000000-0000-4000-8000-000000000004';
const command = { missionAssignmentId, idempotencyKey };
const request = (body: string) =>
  new Request('http://localhost/training', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  });

beforeEach(() => vi.resetAllMocks());

it('accepts a JSON answer after checking the pilot, then requests its evaluation', async () => {
  dependencies.submit.mockResolvedValue({ outcome: 'SUBMITTED', answer: { id: 'saved-answer' } });
  const answer = 'Synthetic practice answer';
  const result = await submitAiTrainingAnswerResponse(
    request(JSON.stringify({ ...command, answer })),
    'synthetic',
    enrollmentId,
  );
  expect(result.status).toBe(200);
  expect(dependencies.approvePilotAccess).toHaveBeenCalledWith(
    'synthetic',
    enrollmentId,
    'learner',
    { workspaceId: 'workspace', serviceId: 'group' },
  );
  expect(dependencies.submit).toHaveBeenCalledWith(expect.objectContaining({ ...command, answer }));
  expect(dependencies.enqueue).toHaveBeenCalledWith(
    expect.objectContaining({ answerId: 'saved-answer', enrollmentId }),
  );
});

it('records a hint action from the JSON body without requesting evaluation', async () => {
  dependencies.record.mockResolvedValue({ outcome: 'RECORDED', eventId: 'event' });
  const result = await recordAiTrainingInteractionResponse(
    request(JSON.stringify({ ...command, interactionType: 'HINT_VIEWED' })),
    'synthetic',
    enrollmentId,
  );
  expect(result.status).toBe(200);
  expect(dependencies.record).toHaveBeenCalledWith(
    expect.objectContaining({ ...command, interactionType: 'HINT_VIEWED' }),
  );
  expect(dependencies.enqueue).not.toHaveBeenCalled();
});

it.each(['{', '{}'])('returns 400 for invalid JSON input (%s) before saving', async (body) => {
  const result = await submitAiTrainingAnswerResponse(request(body), 'synthetic', enrollmentId);
  expect(result.status).toBe(400);
  expect(dependencies.submit).not.toHaveBeenCalled();
  expect(dependencies.enqueue).not.toHaveBeenCalled();
});

it('accepts a JSON retry command for a saved answer with a failed evaluation', async () => {
  const result = await evaluateAiTrainingAnswerResponse(
    request(JSON.stringify({ idempotencyKey })),
    'synthetic',
    enrollmentId,
    answerId,
  );
  expect(result.status).toBe(200);
  expect(dependencies.enqueue).toHaveBeenCalledWith(
    expect.objectContaining({ answerId, enrollmentId, resetFailed: true }),
  );
});
