import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApplicationError } from '@bunshin/shared';
const fake = vi.hoisted(() => ({ admit: vi.fn(), settle: vi.fn(), warn: vi.fn(), enabled: true }));
vi.mock('@bunshin/observability', () => ({ createLogger: () => ({ warn: fake.warn }) }));
vi.mock('@bunshin/config', () => ({ getServerEnvironment: () => ({ APP_ENV: 'staging' }) }));
vi.mock('../src/services/personal-learning-pilot-access', () => ({
  personalLearningPilotEnabled: () => fake.enabled,
}));
vi.mock('../src/observability/personal-learning-ai-call', () => ({
  personalLearningPricingRegistry: () => ['pricing'],
}));
vi.mock('@bunshin/database', () => ({
  prisma: {},
  PrismaPersonalLearningCallAdmission: class {
    admit = fake.admit;
    settle = fake.settle;
  },
}));
import { admitPersonalLearningCall } from '../src/services/personal-learning-call-admission';
const policy = {
  workspaceId: '00000000-0000-4000-8000-000000000001',
  groupId: '00000000-0000-4000-8000-000000000002',
  serviceProgramId: '00000000-0000-4000-8000-000000000003',
  model: 'synthetic',
  dailyAttemptLimit: 2,
  maxConcurrent: 1,
  maxRequestBytes: 10000,
  maxOutputTokens: 100,
  dailyCostLimitUsdMicros: 1000,
};
const input = {
  actor: {
    actorUserId: 'user',
    scope: {
      workspaceId: policy.workspaceId,
      groupId: policy.groupId,
      programEnrollmentId: 'enrollment',
      groupMembershipId: 'membership',
      userId: 'user',
    },
  },
  assignmentId: 'assignment',
  answerId: 'answer',
  jobId: 'job',
  attemptCount: 1,
  provider: 'openai',
  model: 'synthetic',
};
describe('server Pilot call admission', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    fake.enabled = true;
    fake.admit.mockResolvedValue({ id: 'permit' });
    vi.stubEnv('PERSONAL_LEARNING_CALL_ADMISSION', JSON.stringify(policy));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  it.each(['', 'null', '{}', '{bad'])(
    'missing or invalid policy stops without a repository call',
    async (value) => {
      vi.stubEnv('PERSONAL_LEARNING_CALL_ADMISSION', value);
      await expect(admitPersonalLearningCall(input)).rejects.toMatchObject({ retryable: false });
      expect(fake.admit).not.toHaveBeenCalled();
    },
  );
  it('switch off and model changes fail closed', async () => {
    fake.enabled = false;
    await expect(admitPersonalLearningCall(input)).rejects.toMatchObject({ retryable: false });
    fake.enabled = true;
    await expect(admitPersonalLearningCall({ ...input, model: 'other' })).rejects.toMatchObject({
      retryable: false,
    });
    expect(fake.admit).not.toHaveBeenCalled();
  });
  it('rejects a provider mismatch before creating a personal-learning admission', async () => {
    vi.stubEnv(
      'PERSONAL_LEARNING_CALL_ADMISSION',
      JSON.stringify({ ...policy, provider: 'google' }),
    );
    await expect(admitPersonalLearningCall(input)).rejects.toMatchObject({ retryable: false });
    expect(fake.admit).not.toHaveBeenCalled();
  });
  it('database errors fail closed and do not expose raw errors', async () => {
    fake.admit.mockRejectedValue(new Error('private error'));
    await expect(admitPersonalLearningCall(input)).rejects.toMatchObject({
      category: 'PERSONAL_LEARNING_CALL_ADMISSION_DENIED',
      retryable: false,
    });
    expect(fake.warn).toHaveBeenCalledWith(
      'personal learning assessment admission denied',
      expect.objectContaining({ reason: 'REPOSITORY_ERROR', jobId: 'job' }),
    );
    expect(JSON.stringify(fake.warn.mock.calls)).not.toContain('private error');
  });
  it('distinguishes a program budget refusal from a model mismatch without admitting a call', async () => {
    await expect(admitPersonalLearningCall({ ...input, model: 'other' })).rejects.toMatchObject({
      retryable: false,
    });
    expect(fake.admit).not.toHaveBeenCalled();
    expect(fake.warn).toHaveBeenLastCalledWith(
      'personal learning assessment admission denied',
      expect.objectContaining({ reason: 'PROVIDER_OR_MODEL_MISMATCH' }),
    );

    fake.admit.mockRejectedValue(new ApplicationError('FORBIDDEN', 'learning call limit reached'));
    await expect(admitPersonalLearningCall(input)).rejects.toMatchObject({ retryable: false });
    expect(fake.warn).toHaveBeenLastCalledWith(
      'personal learning assessment admission denied',
      expect.objectContaining({ reason: 'PROGRAM_LIMIT_REACHED' }),
    );
  });
  it('uses the server environment and does not refund the daily attempt on settlement', async () => {
    const permit = await admitPersonalLearningCall(input);
    expect(fake.admit).toHaveBeenCalledWith({
      ...input,
      policy: { ...policy, provider: 'openai' },
      pricingRegistry: ['pricing'],
      environment: 'STAGING',
    });
    expect(permit.requestLimits).toEqual({ maxRequestBytes: 10000, maxOutputTokens: 100 });
    await permit.settle();
    expect(fake.settle).toHaveBeenCalledWith({ id: 'permit' });
  });
  it('failed settlement logs a fixed code, retains the slot and never resends', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.settle.mockRejectedValue(new Error('private error'));
    await (await admitPersonalLearningCall(input)).settle();
    expect(log).toHaveBeenCalledWith('PERSONAL_LEARNING_CALL_SETTLEMENT_FAILED');
    expect(fake.admit).toHaveBeenCalledOnce();
  });

  it('keeps the existing group policy and limits isolated production access to one enrollment', async () => {
    const groupId = '00000000-0000-4000-8000-000000000004';
    const enrollment = '00000000-0000-4000-8000-000000000005';
    const program = '00000000-0000-4000-8000-000000000006';
    vi.stubEnv('APP_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('MANABERU_ISOLATED_PREPARATION_PROGRAM_ID', program);
    vi.stubEnv('MANABERU_PRODUCTION_EVALUATION_PROGRAM_ID', program);
    vi.stubEnv('MANABERU_PRODUCTION_EVALUATION_ENROLLMENT_ID', enrollment);
    vi.stubEnv(
      'MANABERU_PRODUCTION_EVALUATION_STARTED_AT',
      new Date(Date.now() - 1000).toISOString(),
    );
    vi.stubEnv(
      'PERSONAL_LEARNING_PRODUCTION_PREPARATION',
      JSON.stringify({
        workspaceId: policy.workspaceId,
        groupId,
        serviceProgramId: program,
      }),
    );
    const actor = {
      ...input.actor,
      scope: { ...input.actor.scope, groupId, programEnrollmentId: enrollment },
    };
    await admitPersonalLearningCall({ ...input, actor });
    expect(fake.admit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        policy: { ...policy, groupId, serviceProgramId: program, provider: 'openai' },
      }),
    );
    await expect(
      admitPersonalLearningCall({
        ...input,
        actor: { ...actor, scope: { ...actor.scope, programEnrollmentId: 'other' } },
      }),
    ).rejects.toMatchObject({ retryable: false });
    vi.stubEnv('MANABERU_PRODUCTION_EVALUATION_STARTED_AT', '2026-01-01T00:00:00Z');
    await expect(admitPersonalLearningCall({ ...input, actor })).rejects.toMatchObject({
      retryable: false,
    });
    await admitPersonalLearningCall(input);
    expect(fake.admit).toHaveBeenLastCalledWith(
      expect.objectContaining({ policy: { ...policy, provider: 'openai' } }),
    );
    expect(fake.admit).toHaveBeenCalledTimes(2);
  });

  it('uses the approved test Program only for the explicitly named production enrollment', async () => {
    const enrollment = '00000000-0000-4000-8000-000000000005';
    const program = '00000000-0000-4000-8000-000000000006';
    vi.stubEnv('APP_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('MANABERU_PRODUCTION_EVALUATION_ENROLLMENT_ID', enrollment);
    vi.stubEnv('MANABERU_PRODUCTION_EVALUATION_PROGRAM_ID', program);
    vi.stubEnv(
      'MANABERU_PRODUCTION_EVALUATION_STARTED_AT',
      new Date(Date.now() - 1_000).toISOString(),
    );
    const target = {
      ...input,
      actor: { ...input.actor, scope: { ...input.actor.scope, programEnrollmentId: enrollment } },
    };
    await admitPersonalLearningCall(target);
    expect(fake.admit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        policy: { ...policy, provider: 'openai', serviceProgramId: program },
      }),
    );
    await admitPersonalLearningCall(input);
    expect(fake.admit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        policy: { ...policy, provider: 'openai' },
      }),
    );
    vi.stubEnv(
      'MANABERU_PRODUCTION_EVALUATION_STARTED_AT',
      new Date(Date.now() - 90_000_000).toISOString(),
    );
    await expect(admitPersonalLearningCall(target)).rejects.toMatchObject({ retryable: false });
    expect(fake.admit).toHaveBeenCalledTimes(2);
  });
});
