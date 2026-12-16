import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApplicationError } from '@bunshin/shared';
const f = vi.hoisted(() => ({
  user: vi.fn(),
  actor: vi.fn(),
  origin: vi.fn(),
  read: vi.fn(),
  start: vi.fn(),
  note: vi.fn(),
  submit: vi.fn(),
  enqueue: vi.fn(),
  createNext: vi.fn(),
  createRecovery: vi.fn(),
  interactiveAllowed: vi.fn(),
  confirmCandidate: vi.fn(),
  prepareLesson: vi.fn(),
}));
vi.mock('../src/auth/current-user', () => ({
  currentUserProvider: () => Promise.resolve({ getCurrentUser: f.user }),
}));
vi.mock('../src/auth/request-security', () => ({ requireSameOrigin: f.origin }));
vi.mock('../src/services/personal-learning-request-access', () => ({
  resolvePersonalLearningRequestActor: f.actor,
}));
vi.mock('@bunshin/database', () => ({
  prisma: {},
  PrismaPersonalLearningPracticeRepository: class {
    readPractice = f.read;
    startPractice = f.start;
    recordPracticeNote = f.note;
    createNextPracticeRequest = f.createNext;
    createRecoveryPracticeRequest = f.createRecovery;
  },
  PrismaLearningCandidateRepository: class {
    confirm = f.confirmCandidate;
  },
  PrismaTrainingAnswerRepository: class {
    submit = f.submit;
  },
}));
vi.mock('../src/services/ai-training-evaluation-queue', () => ({
  enqueueAiTrainingEvaluation: f.enqueue,
}));
vi.mock('../src/services/personal-learning-lesson-candidate', () => ({
  prepareLearningLesson: f.prepareLesson,
  interactiveLessonAdmitted: f.interactiveAllowed,
}));
vi.mock('../src/services/personal-learning-extended-scope', () => ({
  resolvePersonalLearningOfferContext: () =>
    Promise.resolve({
      offerPolicy: 'AI_SKILL_V1',
      serviceProgramId: 'program',
    }),
}));
import { learningPracticeResponse } from '../src/http/personal-learning-practice';
const id = '11111111-1111-4111-8111-111111111111';
const start = { action: 'START', requestId: id, requestRevision: 1, candidateId: id };
const note = {
  action: 'NOTE',
  assignmentId: id,
  operationId: id,
  expectedRevision: 0,
  text: 'ここで止まった',
};
const evidence = {
  action: 'EVIDENCE',
  assignmentId: id,
  idempotencyKey: id,
  candidateId: id,
  materialVersion: 1,
  expectedRevision: 0,
  kind: 'TEXT',
  content: '見出し案を提出します',
};
function post(value: unknown = start) {
  return new Request('http://localhost/api/practice', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(value),
  });
}
describe('dynamic practice HTTP', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    f.user.mockResolvedValue({ userId: 'user' });
    f.actor.mockResolvedValue({ actorUserId: 'user', scope: {} });
    f.origin.mockImplementation(() => {});
    f.read.mockResolvedValue({ allowed: true, current: null });
    f.start.mockResolvedValue({ assignmentId: id });
    f.note.mockResolvedValue({ assignmentId: id });
    f.submit.mockResolvedValue({ outcome: 'SUBMITTED', answer: { id }, eventId: id });
    f.enqueue.mockResolvedValue(undefined);
    f.createNext.mockResolvedValue({ id, revision: 2 });
    f.createRecovery.mockResolvedValue({ id, revision: 2 });
    f.interactiveAllowed.mockReturnValue(false);
    f.confirmCandidate.mockResolvedValue({ id, confirmedAt: new Date().toISOString() });
    f.prepareLesson.mockResolvedValue({ id });
  });
  it('starts using saved IDs only', async () => {
    expect((await learningPracticeResponse(post(), 's', 'e')).status).toBe(200);
    expect(f.start).toHaveBeenCalledWith({
      actor: { actorUserId: 'user', scope: {} },
      requestId: id,
      requestRevision: 1,
      candidateId: id,
    });
  });
  it('requires the prior assignment identity for an explicit next-task switch', async () => {
    expect(
      (await learningPracticeResponse(post({ ...start, previousAssignmentId: id }), 's', 'e'))
        .status,
    ).toBe(200);
    expect(f.start).toHaveBeenCalledWith({
      actor: { actorUserId: 'user', scope: {} },
      requestId: id,
      requestRevision: 1,
      candidateId: id,
      previousAssignmentId: id,
    });
  });
  it('records a versioned note without assessment', async () => {
    expect((await learningPracticeResponse(post(note), 's', 'e')).status).toBe(200);
    expect(f.note).toHaveBeenCalledWith(
      expect.objectContaining({ text: note.text, expectedRevision: 0, operationId: id }),
    );
    expect(f.start).not.toHaveBeenCalled();
  });
  it('saves submission-sized drafts only in Manaberu without enqueuing evaluation', async () => {
    const text = 'あ'.repeat(10_000);
    expect(
      (await learningPracticeResponse(post({ ...note, action: 'DRAFT', text }), 's', 'e')).status,
    ).toBe(400);
    expect(
      (await learningPracticeResponse(post({ ...note, text }), 'manaberu-style', 'e')).status,
    ).toBe(400);
    expect(
      (
        await learningPracticeResponse(
          post({ ...note, action: 'DRAFT', text }),
          'manaberu-style',
          'e',
        )
      ).status,
    ).toBe(200);
    expect(f.note).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ text, expectedRevision: 0, draft: true }),
    );
    expect(f.enqueue).not.toHaveBeenCalled();
  });

  it('generates a next-step proposal from a verified result through the existing lesson operation', async () => {
    const operationId = '22222222-2222-4222-8222-222222222222';
    expect(
      (
        await learningPracticeResponse(
          post({ action: 'NEXT_PROPOSAL', assignmentId: id, operationId }),
          's',
          'e',
        )
      ).status,
    ).toBe(200);
    expect(f.createNext).toHaveBeenCalledWith({
      actor: { actorUserId: 'user', scope: {} },
      assignmentId: id,
      operationId,
    });
    expect(f.prepareLesson).toHaveBeenCalledWith(
      { actorUserId: 'user', scope: {} },
      id,
      2,
      operationId,
    );
  });
  it('validates a next-step clarification and regenerates the updated request', async () => {
    const input = { action: 'NEXT_PROPOSAL', assignmentId: id, operationId: id };
    expect(
      (
        await learningPracticeResponse(
          post({ ...input, clarification: { candidateId: id, answer: '  ' } }),
          's',
          'e',
        )
      ).status,
    ).toBe(400);
    expect(f.createNext).not.toHaveBeenCalled();
    const clarification = { candidateId: id, answer: '別シートを使えます。' };
    expect(
      (await learningPracticeResponse(post({ ...input, clarification }), 's', 'e')).status,
    ).toBe(200);
    expect(f.createNext).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ assignmentId: id, operationId: id, clarification }),
    );
    expect(f.prepareLesson).toHaveBeenCalledExactlyOnceWith(
      { actorUserId: 'user', scope: {} },
      id,
      2,
      id,
    );
  });

  it('generates recovery inside the authorized existing practice only when enabled', async () => {
    const body = { action: 'RECOVERY_PROPOSAL', assignmentId: id, operationId: id };
    expect((await learningPracticeResponse(post(body), 'manaberu-style', 'e')).status).toBe(404);
    expect(f.createRecovery).not.toHaveBeenCalled();
    expect(f.prepareLesson).not.toHaveBeenCalled();

    f.interactiveAllowed.mockReturnValue(true);
    expect((await learningPracticeResponse(post(body), 'manaberu-style', 'e')).status).toBe(200);
    const actor = { actorUserId: 'user', scope: {} };
    expect(f.interactiveAllowed).toHaveBeenLastCalledWith(actor, 'program');
    expect(f.createRecovery).toHaveBeenCalledExactlyOnceWith({
      actor,
      assignmentId: id,
      operationId: id,
    });
    expect(f.prepareLesson).toHaveBeenCalledExactlyOnceWith(actor, id, 2, id, true, true);
    expect(f.createNext).not.toHaveBeenCalled();
    expect(f.start).not.toHaveBeenCalled();
  });

  it('confirms the saved next-step candidate without regenerating it', async () => {
    expect(
      (
        await learningPracticeResponse(
          post({ action: 'NEXT_CONFIRM', requestId: id, requestRevision: 2, candidateId: id }),
          's',
          'e',
        )
      ).status,
    ).toBe(200);
    expect(f.confirmCandidate).toHaveBeenCalledWith({
      actor: { actorUserId: 'user', scope: {} },
      requestId: id,
      requestRevision: 2,
      candidateId: id,
    });
    expect(f.prepareLesson).not.toHaveBeenCalled();
  });
  it('stores typed evidence and enqueues the existing answer evaluation job', async () => {
    expect((await learningPracticeResponse(post(evidence), 's', 'e')).status).toBe(200);
    expect(f.submit).toHaveBeenCalledWith(
      expect.objectContaining({
        missionAssignmentId: id,
        answer: evidence.content,
        practiceEvidence: expect.objectContaining({
          kind: 'TEXT',
          candidateId: id,
          materialVersion: 1,
          expectedRevision: 0,
        }),
        idempotencyKey: id,
      }),
    );
    expect(f.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ answerId: id, correlationId: id }),
    );
    expect(f.start).not.toHaveBeenCalled();
  });

  it.each(['manaberu-style', 'manaberu-ai-validation'])(
    'accepts a quiz option without accepting a client grade on %s',
    async (slug) => {
      const quizSubmission = { ...evidence, quizOptionId: 'option-a' };
      expect((await learningPracticeResponse(post(quizSubmission), slug, 'e')).status).toBe(200);
      expect(f.submit).toHaveBeenCalledWith(
        expect.objectContaining({
          practiceEvidence: expect.objectContaining({ quizOptionId: 'option-a' }),
        }),
      );
      expect(
        (
          await learningPracticeResponse(
            post({ ...quizSubmission, kind: 'SELF_REPORT' }),
            slug,
            'e',
          )
        ).status,
      ).toBe(400);
      expect(
        (await learningPracticeResponse(post({ ...quizSubmission, correct: true }), slug, 'e'))
          .status,
      ).toBe(400);
      expect(f.submit).toHaveBeenCalledTimes(1);
    },
  );
  it('revisit is uncached and read-only', async () => {
    const response = await learningPracticeResponse(
      new Request('http://localhost/api/practice'),
      's',
      'e',
    );
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(f.read).toHaveBeenCalledOnce();
    expect(f.start).not.toHaveBeenCalled();
    expect(f.note).not.toHaveBeenCalled();
  });
  it('requires login', async () => {
    f.user.mockResolvedValue(null);
    expect((await learningPracticeResponse(post(), 's', 'e')).status).toBe(401);
    expect(f.actor).not.toHaveBeenCalled();
  });
  it('rejects origin before authorization', async () => {
    f.origin.mockImplementation(() => {
      throw new ApplicationError('FORBIDDEN', 'hidden');
    });
    expect((await learningPracticeResponse(post(), 's', 'e')).status).toBe(403);
    expect(f.actor).not.toHaveBeenCalled();
  });
  it('rejects inaccessible enrollment', async () => {
    f.actor.mockRejectedValue(new ApplicationError('NOT_FOUND', 'hidden'));
    expect((await learningPracticeResponse(post(), 's', 'e')).status).toBe(404);
    expect(f.start).not.toHaveBeenCalled();
  });
  it.each([
    { ...start, userId: 'foreign' },
    { ...start, proposal: {} },
    { ...start, requestRevision: 0 },
    { ...note, expectedRevision: -1 },
    { ...note, text: ' ' },
    { ...note, text: 'x'.repeat(501) },
    { ...note, assignmentId: 'invalid' },
    { ...evidence, kind: 'PASS' },
    { ...evidence, imageUrl: 'https://example.test/private.png' },
    { ...evidence, expectedRevision: 100 },
  ])('strict validation rejects unsafe input', async (input) => {
    expect((await learningPracticeResponse(post(input), 's', 'e')).status).toBe(400);
    expect(f.start).not.toHaveBeenCalled();
    expect(f.note).not.toHaveBeenCalled();
    expect(f.submit).not.toHaveBeenCalled();
  });
  it('conflict does not expose submitted content', async () => {
    f.note.mockRejectedValue(new ApplicationError('CONFLICT', note.text));
    const response = await learningPracticeResponse(post(note), 's', 'e');
    expect(response.status).toBe(409);
    expect(await response.text()).not.toContain(note.text);
  });
});
