import type { Prisma } from '@prisma/client';
import {
  reservePersonalLearningCallCost,
  readManaberuStagingEvaluation,
  readManaberuProductionEvaluation,
  MANABERU_EVALUATION_MAX_COST_USD_MICROS,
  type AiTokenPricing,
  type PersonalLearningCallAdmissionPolicy,
} from '@bunshin/application';
import { ApplicationError } from '@bunshin/shared';

/** Caller MUST hold the shared program advisory lock in this transaction. No Provider I/O. */
export async function reserveLearningProgramBudget(
  tx: Prisma.TransactionClient,
  input: {
    policy: PersonalLearningCallAdmissionPolicy;
    programEnrollmentId: string;
    provider: string;
    pricingRegistry: readonly AiTokenPricing[];
    occurredAt: Date;
  },
) {
  const { policy, occurredAt } = input;
  const reservation = reservePersonalLearningCallCost(input);
  if (!reservation || reservation.reservedCostUsdMicros > policy.dailyCostLimitUsdMicros)
    throw new ApplicationError('FORBIDDEN', 'learning call cost unavailable');
  const where = {
    workspaceId: policy.workspaceId,
    groupId: policy.groupId,
    serviceProgramId: policy.serviceProgramId,
  };
  const start = new Date(occurredAt);
  start.setUTCHours(0, 0, 0, 0);
  const day = { ...where, admittedAt: { gte: start, lt: new Date(start.getTime() + 86400000) } };
  const [attempts, concurrent, unknown, reserved] = await Promise.all([
    tx.personalLearningCallAdmission.count({ where: day }),
    tx.personalLearningCallAdmission.count({ where: { ...where, settledAt: null } }),
    tx.personalLearningCallAdmission.count({ where: { ...day, reservedCostUsdMicros: null } }),
    tx.personalLearningCallAdmission.aggregate({
      where: day,
      _sum: { reservedCostUsdMicros: true },
    }),
  ]);
  if (
    attempts >= policy.dailyAttemptLimit ||
    concurrent >= policy.maxConcurrent ||
    unknown > 0 ||
    (reserved._sum.reservedCostUsdMicros ?? 0n) + BigInt(reservation.reservedCostUsdMicros) >
      BigInt(policy.dailyCostLimitUsdMicros)
  )
    throw new ApplicationError('FORBIDDEN', 'learning call limit reached');
  const production = readManaberuProductionEvaluation(
    process.env,
    occurredAt,
    where.serviceProgramId,
    input.programEnrollmentId,
  );
  if (
    process.env['APP_ENV'] === 'production' &&
    process.env['VERCEL_ENV'] === 'production' &&
    process.env['MANABERU_ISOLATED_PREPARATION_PROGRAM_ID'] === where.serviceProgramId &&
    (!production ||
      process.env['MANABERU_PRODUCTION_EVALUATION_ENROLLMENT_ID'] !== input.programEnrollmentId)
  )
    throw new ApplicationError('FORBIDDEN', 'production evaluation authorization unavailable');
  const staging = readManaberuStagingEvaluation(process.env, occurredAt);
  const stagingStartedAt =
    staging?.policy.workspaceId === where.workspaceId &&
    staging.policy.groupId === where.groupId &&
    staging.policy.serviceProgramId === where.serviceProgramId
      ? staging.startedAt
      : undefined;
  const evaluationStartedAt = production?.startedAt ?? stagingStartedAt;
  if (evaluationStartedAt) {
    const run = { ...where, admittedAt: { gte: evaluationStartedAt } };
    const [runUnknown, runTotal] = await Promise.all([
      tx.personalLearningCallAdmission.count({ where: { ...run, reservedCostUsdMicros: null } }),
      tx.personalLearningCallAdmission.aggregate({
        where: run,
        _sum: { reservedCostUsdMicros: true },
      }),
    ]);
    if (
      runUnknown > 0 ||
      (runTotal._sum.reservedCostUsdMicros ?? 0n) + BigInt(reservation.reservedCostUsdMicros) >
        BigInt(MANABERU_EVALUATION_MAX_COST_USD_MICROS)
    )
      throw new ApplicationError(
        'FORBIDDEN',
        production ? 'production evaluation budget reached' : 'staging evaluation budget reached',
      );
  }
  return reservation;
}
