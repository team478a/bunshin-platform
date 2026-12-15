import 'server-only';
import { getServerEnvironment } from '@bunshin/config';
import {
  parsePersonalLearningCallAdmissionPolicy,
  readManaberuProductionEvaluation,
  TrainingAnswerEvaluationJobError,
  type PersonalLearningActor,
} from '@bunshin/application';
import { createLogger } from '@bunshin/observability';
import { ApplicationError } from '@bunshin/shared';
import { personalLearningPilotEnabled } from './personal-learning-pilot-access';
import { personalLearningPricingRegistry } from '../observability/personal-learning-ai-call';
import { isolatedEvaluationAdmission } from './manaberu-isolated-evaluation';

const logger = createLogger();
const safeRepositoryReasons = new Map([
  ['pilot call configuration unavailable', 'SCOPE_OR_POLICY_MISMATCH'],
  ['pilot authority unavailable', 'PROGRAM_SCOPE_MISMATCH'],
  ['pilot job unavailable', 'JOB_LEASE_OR_SCOPE_MISMATCH'],
  ['pilot call attempt already admitted', 'ALREADY_ADMITTED'],
  ['learning call cost unavailable', 'COST_UNAVAILABLE'],
  ['learning call limit reached', 'PROGRAM_LIMIT_REACHED'],
  ['production evaluation budget reached', 'EVALUATION_LIMIT_REACHED'],
  ['production evaluation authorization unavailable', 'EVALUATION_WINDOW_CLOSED'],
]);

export async function admitPersonalLearningCall(input: {
  actor: PersonalLearningActor;
  assignmentId: string;
  answerId: string;
  jobId: string;
  attemptCount: number;
  provider: string;
  model: string;
}) {
  const denied = (reason: string, error?: unknown) => {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
    logger.warn('personal learning assessment admission denied', {
      jobId: input.jobId,
      attemptCount: input.attemptCount,
      reason,
      applicationCode: error instanceof ApplicationError ? error.code : undefined,
      prismaCode: typeof code === 'string' && /^P[0-9]{4}$/.test(code) ? code : undefined,
    });
    return new TrainingAnswerEvaluationJobError('PERSONAL_LEARNING_CALL_ADMISSION_DENIED', false);
  };
  let value: unknown;
  try {
    value = JSON.parse(process.env['PERSONAL_LEARNING_CALL_ADMISSION'] ?? 'null');
  } catch {
    throw denied('INVALID_POLICY_JSON');
  }
  const basePolicy = parsePersonalLearningCallAdmissionPolicy(value);
  if (!basePolicy) throw denied('POLICY_UNAVAILABLE');
  if (!personalLearningPilotEnabled()) throw denied('PILOT_DISABLED');
  let isolated;
  try {
    isolated = isolatedEvaluationAdmission(input.actor.scope, basePolicy, 'ASSESSMENT');
  } catch (error) {
    throw denied('EVALUATION_WINDOW_CLOSED', error);
  }
  let policy = isolated ?? basePolicy;
  if (policy.model !== input.model || input.provider !== (policy.provider ?? 'openai'))
    throw denied('PROVIDER_OR_MODEL_MISMATCH');
  const { programEnrollmentId } = input.actor.scope;
  const testEnrollment = process.env['MANABERU_PRODUCTION_EVALUATION_ENROLLMENT_ID'];
  const testProgram = process.env['MANABERU_PRODUCTION_EVALUATION_PROGRAM_ID'];
  if (!isolated && testEnrollment?.toLowerCase() === programEnrollmentId.toLowerCase()) {
    if (!testProgram) throw denied('EVALUATION_SCOPE_UNAVAILABLE');
    try {
      const evaluation = readManaberuProductionEvaluation(
        process.env,
        new Date(),
        testProgram,
        programEnrollmentId,
      );
      if (evaluation) {
        // The repository still matches workspace, group, actual Program, and job lease.
        policy = { ...basePolicy, serviceProgramId: testProgram };
      }
    } catch (error) {
      throw denied('EVALUATION_WINDOW_CLOSED', error);
    }
  }
  const db = await import('@bunshin/database');
  const repo = new db.PrismaPersonalLearningCallAdmission(db.prisma);
  const environment = {
    development: 'DEVELOPMENT',
    staging: 'STAGING',
    production: 'PRODUCTION',
  } as const;
  let permit: Awaited<ReturnType<typeof repo.admit>>;
  try {
    permit = await repo.admit({
      ...input,
      policy,
      pricingRegistry: personalLearningPricingRegistry(),
      environment: environment[getServerEnvironment().APP_ENV],
    });
  } catch (error) {
    // No request on missing schema, failed authorization, exhausted limits or conflict.
    const reason =
      error instanceof ApplicationError
        ? (safeRepositoryReasons.get(error.message) ?? 'REPOSITORY_AUTHORIZATION_DENIED')
        : 'REPOSITORY_ERROR';
    throw denied(reason, error);
  }
  return {
    requestLimits: {
      maxRequestBytes: policy.maxRequestBytes,
      maxOutputTokens: policy.maxOutputTokens,
    },
    async settle() {
      try {
        await repo.settle(permit);
      } catch {
        // Retain the slot on DB failure; no sensitive exception/body and no resend.
        console.error('PERSONAL_LEARNING_CALL_SETTLEMENT_FAILED');
      }
    },
  };
}
