import { describe, expect, it } from 'vitest';
import {
  parsePersonalLearningCallAdmissionPolicy,
  reservePersonalLearningCallCost,
  readManaberuStagingEvaluation,
  readManaberuProductionEvaluation,
} from '../src/personal-learning-call-admission';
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
describe('Pilot admission policy', () => {
  it('accepts only an explicit immutable policy', () => {
    const parsed = parsePersonalLearningCallAdmissionPolicy(policy);
    expect(parsed).toEqual({ ...policy, provider: 'openai' });
    expect(Object.isFrozen(parsed)).toBe(true);
  });
  it.each([
    null,
    {},
    [],
    { ...policy, extra: true },
    { ...policy, dailyAttemptLimit: 0 },
    { ...policy, maxConcurrent: 3 },
    { ...policy, maxOutputTokens: 15 },
    { ...policy, maxRequestBytes: NaN },
    { ...policy, dailyCostLimitUsdMicros: 0 },
    { ...policy, model: ' secret ' },
    { ...policy, workspaceId: 'other' },
    { ...policy, provider: 'unknown' },
    { ...policy, lessonOutput: 'UNKNOWN' },
  ])('fails closed for invalid configuration', (input) => {
    expect(parsePersonalLearningCallAdmissionPolicy(input)).toBeNull();
  });
  it('accepts a provider selected explicitly for a learning program', () => {
    expect(
      parsePersonalLearningCallAdmissionPolicy({ ...policy, provider: 'google' }),
    ).toMatchObject({
      provider: 'google',
      model: policy.model,
    });
  });
  it('permits an explicit interactive lesson contract without changing budget fields', () => {
    expect(
      parsePersonalLearningCallAdmissionPolicy({ ...policy, lessonOutput: 'INTERACTIVE_V1' }),
    ).toEqual({ ...policy, provider: 'openai', lessonOutput: 'INTERACTIVE_V1' });
  });
  it('allows the approved staging evaluation window across UTC midnight', () => {
    const started = '2026-12-10T23:45:00Z';
    const nextDay = new Date('2026-12-11T00:15:00Z');
    const environment = {
      APP_ENV: 'staging',
      VERCEL_ENV: 'preview',
      MANABERU_STAGING_EVALUATION_STARTED_AT: started,
      PERSONAL_LEARNING_LESSON_ADMISSION: JSON.stringify(policy),
    };
    expect(readManaberuStagingEvaluation(environment, nextDay)).toMatchObject({
      startedAt: new Date(started),
      policy: expect.objectContaining({ serviceProgramId: policy.serviceProgramId }),
    });
    expect(
      readManaberuStagingEvaluation({ ...environment, APP_ENV: 'production' }, nextDay),
    ).toBeNull();
    expect(() =>
      readManaberuStagingEvaluation(environment, new Date('2026-12-11T23:45:00Z')),
    ).toThrow('staging evaluation authorization unavailable');
  });
  it('limits the production evaluation to the designated program for 24 hours across UTC midnight', () => {
    const start = '2026-12-10T23:45:00Z';
    const during = new Date('2026-12-11T00:15:00Z');
    const expired = new Date('2026-12-11T23:45:00Z');
    const program = policy.serviceProgramId;
    const environment = {
      APP_ENV: 'production',
      VERCEL_ENV: 'production',
      MANABERU_PRODUCTION_EVALUATION_PROGRAM_ID: program,
      MANABERU_PRODUCTION_EVALUATION_STARTED_AT: start,
    };
    expect(readManaberuProductionEvaluation(environment, during, program)).toEqual({
      startedAt: new Date(start),
    });
    expect(readManaberuProductionEvaluation(environment, expired, policy.groupId)).toBeNull();
    const enrollment = '00000000-0000-4000-8000-000000000004';
    const enrollmentEnvironment = {
      ...environment,
      MANABERU_PRODUCTION_EVALUATION_ENROLLMENT_ID: enrollment,
    };
    expect(
      readManaberuProductionEvaluation(enrollmentEnvironment, during, program, enrollment),
    ).toEqual({
      startedAt: new Date(start),
    });
    expect(
      readManaberuProductionEvaluation(enrollmentEnvironment, expired, program, policy.groupId),
    ).toBeNull();
    expect(() =>
      readManaberuProductionEvaluation(enrollmentEnvironment, expired, program, enrollment),
    ).toThrow('production evaluation authorization unavailable');
    expect(
      readManaberuProductionEvaluation({ ...environment, VERCEL_ENV: 'preview' }, during, program),
    ).toBeNull();
    expect(() => readManaberuProductionEvaluation(environment, expired, program)).toThrow(
      'production evaluation authorization unavailable',
    );
    expect(() =>
      readManaberuProductionEvaluation(
        { ...environment, MANABERU_PRODUCTION_EVALUATION_STARTED_AT: undefined },
        during,
        program,
      ),
    ).toThrow('production evaluation authorization unavailable');
  });
  it('reserves the conservative request ceiling with the current exact price', () => {
    expect(
      reservePersonalLearningCallCost({
        policy,
        provider: 'openai',
        occurredAt: new Date('2026-10-10T00:00:00Z'),
        pricingRegistry: [
          {
            provider: 'openai',
            model: 'synthetic',
            effectiveFrom: '2026-10-01T00:00:00Z',
            inputPriceMicrosPerMillion: 2_000_000,
            outputPriceMicrosPerMillion: 8_000_000,
            cachedInputPriceMicrosPerMillion: 200_000,
            currency: 'USD',
            pricingVersion: 'synthetic-v1',
          },
        ],
      }),
    ).toEqual({ reservedCostUsdMicros: 20_800, pricingVersion: 'synthetic-v1' });
  });
  it('fails closed for missing, future, free or mismatched prices', () => {
    const base = {
      policy,
      provider: 'openai',
      occurredAt: new Date('2026-10-10T00:00:00Z'),
    };
    const price = {
      provider: 'openai',
      model: 'synthetic',
      effectiveFrom: '2026-10-01T00:00:00Z',
      inputPriceMicrosPerMillion: 1,
      outputPriceMicrosPerMillion: 1,
      cachedInputPriceMicrosPerMillion: null,
      currency: 'USD' as const,
      pricingVersion: 'synthetic-v1',
    };
    expect(reservePersonalLearningCallCost({ ...base, pricingRegistry: [] })).toBeNull();
    expect(
      reservePersonalLearningCallCost({
        ...base,
        pricingRegistry: [{ ...price, effectiveFrom: '2026-10-11T00:00:00Z' }],
      }),
    ).toBeNull();
    expect(
      reservePersonalLearningCallCost({
        ...base,
        pricingRegistry: [{ ...price, inputPriceMicrosPerMillion: 0 }],
      }),
    ).toBeNull();
    expect(
      reservePersonalLearningCallCost({
        ...base,
        pricingRegistry: [{ ...price, model: 'other' }],
      }),
    ).toBeNull();
  });
});
