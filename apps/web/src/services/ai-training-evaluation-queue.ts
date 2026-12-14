import 'server-only';

import { EnqueueJob, TRAINING_ANSWER_EVALUATION_JOB_TYPE } from '@bunshin/application';
import {
  AI_TRAINING_V1_MODULE_KEY,
  isPersonalLearningPilotProgram,
} from '@bunshin/capability-training';
import { getServerEnvironment } from '@bunshin/config';
import { ApplicationError } from '@bunshin/shared';
import { personalLearningPilotExecutionAllowed } from './personal-learning-pilot-access';
import { requireAiTrainingUsageConsent } from './ai-training-consent';

const runtimeEnvironment = {
  development: 'DEVELOPMENT',
  staging: 'STAGING',
  production: 'PRODUCTION',
} as const;

export async function enqueueAiTrainingEvaluation(input: {
  workspaceId: string;
  groupId: string;
  enrollmentId: string;
  answerId: string;
  actorUserId: string;
  correlationId: string;
  resetFailed?: boolean;
}) {
  const db = await import('@bunshin/database');
  return db.prisma.$transaction(
    async (tx) => {
      await db.lockTrainingEnrollmentData(tx, {
        workspaceId: input.workspaceId,
        groupId: input.groupId,
        actorUserId: input.actorUserId,
        programEnrollmentId: input.enrollmentId,
      });
      const membership = await tx.groupMembership.findFirst({
        where: {
          workspaceId: input.workspaceId,
          groupId: input.groupId,
          userId: input.actorUserId,
          status: 'ACTIVE',
          serviceRole: { in: ['PARTICIPANT', 'SERVICE_OWNER'] },
        },
        select: { id: true, serviceRole: true },
      });
      if (!membership) throw new ApplicationError('NOT_FOUND', 'training participant unavailable');
      const enrollment = await tx.programEnrollment.findFirst({
        where: {
          id: input.enrollmentId,
          workspaceId: input.workspaceId,
          groupId: input.groupId,
          groupMembershipId: membership.id,
          status: 'ACTIVE',
          AND: [db.trainingEnrollmentPeriodWhere(new Date())],
        },
        select: { id: true, serviceProgramId: true },
      });
      if (!enrollment) throw new ApplicationError('NOT_FOUND', 'training enrollment unavailable');
      if (membership.serviceRole === 'SERVICE_OWNER')
        await db.requireTrainingLearnerRole(
          tx,
          {
            workspaceId: input.workspaceId,
            groupId: input.groupId,
            programEnrollmentId: input.enrollmentId,
            userId: input.actorUserId,
          },
          membership.serviceRole,
        );
      const program = await tx.serviceProgram.findFirst({
        where: {
          id: enrollment.serviceProgramId,
          workspaceId: input.workspaceId,
          groupId: input.groupId,
          status: 'ACTIVE',
          settings: { path: ['moduleKey'], equals: AI_TRAINING_V1_MODULE_KEY },
        },
        select: { id: true, settings: true },
      });
      if (!program || !personalLearningPilotExecutionAllowed(program.settings, input.enrollmentId))
        throw new ApplicationError('NOT_FOUND', 'training program unavailable');
      if (isPersonalLearningPilotProgram(program.settings))
        await requireAiTrainingUsageConsent(
          {
            workspaceId: input.workspaceId,
            groupId: input.groupId,
            enrollmentId: input.enrollmentId,
            userId: input.actorUserId,
          },
          tx,
        );
      const answer = await tx.trainingMissionAnswer.findFirst({
        where: {
          id: input.answerId,
          workspaceId: input.workspaceId,
          groupId: input.groupId,
          programEnrollmentId: input.enrollmentId,
          userId: input.actorUserId,
          evaluationStatus: input.resetFailed ? 'FAILED' : 'PENDING',
        },
        select: { id: true },
      });
      if (!answer) throw new ApplicationError('NOT_FOUND', 'training answer unavailable');
      const payloadReference = `training-evaluation:${input.groupId}:${input.enrollmentId}:${input.answerId}:${input.actorUserId}`;
      const previousFailures = await tx.job.count({
        where: {
          workspaceId: input.workspaceId,
          jobType: TRAINING_ANSWER_EVALUATION_JOB_TYPE,
          payloadReference,
          status: 'DEAD',
        },
      });
      if (input.resetFailed) {
        await tx.trainingMissionAnswer.updateMany({
          where: {
            id: input.answerId,
            workspaceId: input.workspaceId,
            groupId: input.groupId,
            programEnrollmentId: input.enrollmentId,
            userId: input.actorUserId,
            evaluationStatus: 'FAILED',
          },
          data: { evaluationStatus: 'PENDING', evaluatedAt: null },
        });
      }
      return new EnqueueJob(new db.PrismaJobRepository(tx)).enqueue({
        environment: runtimeEnvironment[getServerEnvironment().APP_ENV],
        workspaceId: input.workspaceId,
        jobType: TRAINING_ANSWER_EVALUATION_JOB_TYPE,
        payloadReference,
        idempotencyKey: `training-evaluation:${input.answerId}:run:${previousFailures}`,
        correlationId: input.correlationId,
        requestedBy: input.actorUserId,
        priority: 40,
        maxAttempts: 3,
      });
    },
    { maxWait: 5_000, timeout: 15_000 },
  );
}
