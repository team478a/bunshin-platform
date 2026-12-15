import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('server-only', () => ({}));
vi.mock('../src/services/personal-learning-runtime-flags', () => ({
  personalLearningPilotEnabled: () => true,
  personalLearningRequestEnabled: () => true,
}));

const f = vi.hoisted(() => ({
  service: vi.fn(),
  membership: vi.fn(),
  programMany: vi.fn(),
  program: vi.fn(),
  enrollmentMany: vi.fn(),
  enrollment: vi.fn(),
  seatMany: vi.fn(),
  seat: vi.fn(),
  consentMany: vi.fn(),
  consent: vi.fn(),
  upsert: vi.fn(),
}));

const transactionClient = {
  groupMembership: { findFirst: f.membership },
  programEnrollment: { findFirst: f.enrollment },
  serviceProgram: { findFirst: f.program },
  personalLearningPilotSeat: { findFirst: f.seat },
  aiTrainingUsageConsent: { upsert: f.upsert },
};

vi.mock('../src/services/public-service', () => ({ resolveMemberServiceContext: f.service }));
vi.mock('@bunshin/database', () => ({
  prisma: {
    groupMembership: { findFirst: f.membership },
    serviceProgram: { findMany: f.programMany, findFirst: f.program },
    programEnrollment: { findMany: f.enrollmentMany, findFirst: f.enrollment },
    personalLearningPilotSeat: { findMany: f.seatMany, findFirst: f.seat },
    aiTrainingUsageConsent: { findMany: f.consentMany, findFirst: f.consent },
    $transaction: (callback: (tx: typeof transactionClient) => unknown) =>
      callback(transactionClient),
  },
  trainingEnrollmentPeriodWhere: () => ({}),
}));

import {
  AI_TRAINING_AI_CONSENT_TEXT,
  AI_TRAINING_AI_CONSENT_VERSION,
  aiTrainingConsentTextDigest,
  readAiTrainingParticipation,
  recordAiTrainingUsageConsent,
  requireAiTrainingUsageConsent,
} from '../src/services/ai-training-consent';

const trainingPage = readFileSync(
  new URL('../app/s/[serviceSlug]/training/page.tsx', import.meta.url),
  'utf8',
);

const enrollmentId = '00000000-0000-4000-8000-000000000001';
const invalidSettings = {
  moduleKey: 'AI_TRAINING_V1',
  trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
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
};

describe('invalid offer policy consent boundaries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    f.service.mockResolvedValue({
      workspaceId: 'workspace',
      serviceId: 'group',
      configuration: { displayName: 'service' },
    });
    f.membership.mockResolvedValue({ id: 'membership', serviceRole: 'PARTICIPANT' });
    f.enrollment.mockResolvedValue({
      id: enrollmentId,
      serviceProgramId: 'program',
      groupMembershipId: 'membership',
    });
    f.program.mockResolvedValue({ settings: invalidSettings });
  });

  it('does not expose consent text for an invalid-policy Program', async () => {
    f.programMany.mockResolvedValue([
      { id: 'program', displayName: 'program', status: 'ACTIVE', settings: invalidSettings },
    ]);

    const participation = await readAiTrainingParticipation('service', 'user');

    expect(participation.enrollments).toEqual([]);
    expect(JSON.stringify(participation)).not.toContain('研修の回答や学習内容');
    expect(f.enrollmentMany).not.toHaveBeenCalled();
    expect(f.consentMany).not.toHaveBeenCalled();
    expect(trainingPage).toContain(
      "enrollment.state === 'CONSENT_REQUIRED' && enrollment.consentText",
    );
    expect(trainingPage).not.toContain('?? AI_TRAINING_AI_CONSENT_TEXT');
  });

  it('checks enrollment, seat and current consent on the caller transaction', async () => {
    const tx = {
      programEnrollment: {
        findFirst: vi.fn().mockResolvedValue({
          serviceProgramId: 'program',
          groupMembershipId: 'membership',
        }),
      },
      groupMembership: {
        findFirst: vi.fn().mockResolvedValue({ id: 'membership', serviceRole: 'PARTICIPANT' }),
      },
      serviceProgram: {
        findFirst: vi.fn().mockResolvedValue({
          settings: { ...invalidSettings, learningOfferPolicy: 'AI_SKILL_V1' },
        }),
      },
      personalLearningPilotSeat: {
        findFirst: vi.fn().mockResolvedValue({ kind: 'INTERNAL', cohort: 'INTERNAL' }),
      },
      aiTrainingUsageConsent: { findFirst: vi.fn().mockResolvedValue(null) },
    };
    const input = { workspaceId: 'workspace', groupId: 'group', enrollmentId, userId: 'user' };
    const consentClient = tx as unknown as NonNullable<
      Parameters<typeof requireAiTrainingUsageConsent>[1]
    >;
    await expect(requireAiTrainingUsageConsent(input, consentClient)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(tx.aiTrainingUsageConsent.findFirst).toHaveBeenCalledOnce();
    expect(f.enrollment).not.toHaveBeenCalled();
    tx.aiTrainingUsageConsent.findFirst.mockResolvedValue({ id: 'consent' });
    await expect(requireAiTrainingUsageConsent(input, consentClient)).resolves.toBeUndefined();
  });

  it('does not project a SUSPENDED Program as ready to start', async () => {
    f.programMany.mockResolvedValue([
      {
        id: 'program',
        displayName: 'マナベルスタイル Personal Learning',
        status: 'SUSPENDED',
        settings: { ...invalidSettings, learningOfferPolicy: 'AI_SKILL_V1' },
      },
    ]);

    const participation = await readAiTrainingParticipation('service', 'user');

    expect(participation).toMatchObject({ state: 'PROGRAM_WAITING', enrollments: [] });
    expect(f.enrollmentMany).not.toHaveBeenCalled();
    expect(f.seatMany).not.toHaveBeenCalled();
    expect(f.consentMany).not.toHaveBeenCalled();
  });

  it('matches each enrollment consent against its Program policy version and text digest', async () => {
    const settings = { ...invalidSettings, learningOfferPolicy: 'AI_SKILL_V1' };
    f.programMany.mockResolvedValue([
      { id: 'program', displayName: 'program', status: 'ACTIVE', settings },
    ]);
    f.enrollmentMany.mockResolvedValue([
      {
        id: enrollmentId,
        serviceProgramId: 'program',
        startsAt: new Date('2026-10-01T00:00:00.000Z'),
        endsAt: null,
      },
    ]);
    f.seatMany.mockResolvedValue([
      {
        serviceProgramId: 'program',
        programEnrollmentId: enrollmentId,
        kind: 'INTERNAL',
        cohort: 'INTERNAL',
      },
    ]);
    f.consentMany.mockResolvedValue([
      {
        programEnrollmentId: enrollmentId,
        consentVersion: AI_TRAINING_AI_CONSENT_VERSION,
        textDigest: 'wrong-digest',
        consentedAt: new Date('2026-10-20T00:00:00.000Z'),
      },
    ]);

    const stale = await readAiTrainingParticipation('service', 'user');
    expect(stale.enrollments[0]).toMatchObject({ state: 'CONSENT_REQUIRED' });

    f.consentMany.mockResolvedValue([
      {
        programEnrollmentId: enrollmentId,
        consentVersion: AI_TRAINING_AI_CONSENT_VERSION,
        textDigest: aiTrainingConsentTextDigest(AI_TRAINING_AI_CONSENT_TEXT),
        consentedAt: new Date('2026-10-20T00:00:00.000Z'),
      },
    ]);
    const current = await readAiTrainingParticipation('service', 'user');
    expect(current.enrollments[0]).toMatchObject({ state: 'READY', offerPolicy: 'AI_SKILL_V1' });
  });

  it('matches SIDE_HUSTLE consent only against its own version and text digest', async () => {
    const sidePolicy = await import('../src/services/ai-training-consent-policy');
    const policy = sidePolicy.aiTrainingConsentPolicy('SIDE_HUSTLE_V1');
    f.programMany.mockResolvedValue([
      {
        id: 'program',
        displayName: 'program',
        status: 'ACTIVE',
        settings: { ...invalidSettings, learningOfferPolicy: 'SIDE_HUSTLE_V1' },
      },
    ]);
    f.enrollmentMany.mockResolvedValue([
      {
        id: enrollmentId,
        serviceProgramId: 'program',
        startsAt: new Date('2026-10-01T00:00:00.000Z'),
        endsAt: null,
      },
    ]);
    f.seatMany.mockResolvedValue([
      {
        serviceProgramId: 'program',
        programEnrollmentId: enrollmentId,
        kind: 'INTERNAL',
        cohort: 'INTERNAL',
      },
    ]);
    f.consentMany.mockResolvedValue([
      {
        programEnrollmentId: enrollmentId,
        consentVersion: AI_TRAINING_AI_CONSENT_VERSION,
        textDigest: aiTrainingConsentTextDigest(AI_TRAINING_AI_CONSENT_TEXT),
        consentedAt: new Date(),
      },
    ]);
    const wrongPolicy = await readAiTrainingParticipation('service', 'user');
    expect(wrongPolicy.enrollments[0]).toMatchObject({
      offerPolicy: 'SIDE_HUSTLE_V1',
      state: 'CONSENT_REQUIRED',
    });
    f.consentMany.mockResolvedValue([
      {
        programEnrollmentId: enrollmentId,
        consentVersion: policy.version,
        textDigest: aiTrainingConsentTextDigest(policy.text),
        consentedAt: new Date(),
      },
    ]);
    const current = await readAiTrainingParticipation('service', 'user');
    expect(current.enrollments[0]).toMatchObject({ offerPolicy: 'SIDE_HUSTLE_V1', state: 'READY' });
  });

  it('lets paid participants re-consent to changed text while preserving the previous receipt', async () => {
    const settings = { ...invalidSettings, learningOfferPolicy: 'AI_SKILL_V1' };
    const scope = { serviceSlug: 'service', userId: 'user', enrollmentId };
    const textDigest = aiTrainingConsentTextDigest(AI_TRAINING_AI_CONSENT_TEXT);
    const seat = { kind: 'EXTERNAL', cohort: 'WAVE_1' };
    f.program.mockResolvedValue({ settings });
    f.programMany.mockResolvedValue([
      { id: 'program', displayName: 'program', status: 'ACTIVE', settings },
    ]);
    f.enrollmentMany.mockResolvedValue([
      {
        id: enrollmentId,
        serviceProgramId: 'program',
        startsAt: new Date('2026-10-01'),
        endsAt: null,
      },
    ]);
    f.seat.mockResolvedValue(seat);
    f.seatMany.mockResolvedValue([
      { ...seat, serviceProgramId: 'program', programEnrollmentId: enrollmentId },
    ]);
    f.consentMany.mockResolvedValue([]);
    expect((await readAiTrainingParticipation(scope.serviceSlug, scope.userId)).state).toBe(
      'CONSENT_REQUIRED',
    );
    await expect(
      recordAiTrainingUsageConsent({ ...scope, textDigest: 'old' }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(f.upsert).not.toHaveBeenCalled();
    f.upsert.mockResolvedValueOnce({ textDigest: 'old' });
    f.upsert.mockImplementationOnce(
      ({ create }: { create: { consentVersion: string; textDigest: string; consentedAt: Date } }) =>
        create,
    );
    const receipt = await recordAiTrainingUsageConsent({ ...scope, textDigest });
    expect(receipt).toMatchObject({
      consentVersion: expect.stringMatching(/^TEXT_[a-f0-9]{64}$/),
      textDigest,
    });
    expect(f.upsert).toHaveBeenNthCalledWith(1, expect.objectContaining({ update: {} }));
    expect(f.upsert).toHaveBeenNthCalledWith(2, expect.objectContaining({ update: {} }));
    f.consentMany.mockResolvedValue([{ ...receipt, programEnrollmentId: enrollmentId }]);
    expect((await readAiTrainingParticipation(scope.serviceSlug, scope.userId)).state).toBe(
      'READY',
    );
  });

  it('keeps pending start dates out of the available list', async () => {
    f.programMany.mockResolvedValue([
      {
        id: 'program',
        displayName: 'program',
        status: 'ACTIVE',
        settings: { ...invalidSettings, learningOfferPolicy: 'AI_SKILL_V1' },
      },
    ]);
    f.enrollmentMany.mockResolvedValue([
      { id: enrollmentId, serviceProgramId: 'program', startsAt: null, endsAt: null },
    ]);
    f.seatMany.mockResolvedValue([]);
    f.consentMany.mockResolvedValue([]);
    expect(await readAiTrainingParticipation('service', 'user')).toMatchObject({
      state: 'ENROLLMENT_WAITING',
      enrollments: [],
    });
  });

  it('refuses to save consent for an invalid-policy Program', async () => {
    await expect(
      recordAiTrainingUsageConsent({
        serviceSlug: 'service',
        userId: 'user',
        enrollmentId,
        textDigest: aiTrainingConsentTextDigest(AI_TRAINING_AI_CONSENT_TEXT),
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'training participation unavailable' });
    expect(f.upsert).not.toHaveBeenCalled();
  });

  it('requires an ACTIVE Program when saving consent', async () => {
    f.program.mockResolvedValue(null);

    await expect(
      recordAiTrainingUsageConsent({
        serviceSlug: 'service',
        userId: 'user',
        enrollmentId,
        textDigest: aiTrainingConsentTextDigest(AI_TRAINING_AI_CONSENT_TEXT),
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'training participation unavailable' });
    expect(f.program).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'ACTIVE' }),
      }),
    );
    expect(f.upsert).not.toHaveBeenCalled();
  });

  it('refuses required-consent matching before reading consent', async () => {
    await expect(
      requireAiTrainingUsageConsent({
        workspaceId: 'workspace',
        groupId: 'group',
        enrollmentId,
        userId: 'user',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'AI training consent required' });
    expect(f.consent).not.toHaveBeenCalled();
  });
});
