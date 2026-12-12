import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { ApplicationError } from '@bunshin/shared';
import {
  LEARNING_CANDIDATE_POLICY,
  PERSONAL_LEARNING_PRACTICE_MISSION,
  PERSONAL_LEARNING_PRACTICE_VERSION,
  PERSONAL_LEARNING_RECOVERY_PROPOSAL_EVENT,
  PERSONAL_LEARNING_RECOVERY_REQUEST_KEY_PREFIX,
  isManaberuSimpleLessonPrompt,
  parseStoredPersonalLearningEvidenceSubmission,
  validatePersonalLearningEvidenceReview,
  validateRecoveryLessonProposal,
  validateLearningLessonProposal,
  type LearningInteractiveMaterial,
  type LearningCandidateRepository,
  type PersonalLearningActor,
  type SavedLearningLessonCandidate,
  type SavedPersonalLearningRequest,
} from '@bunshin/application';
import { PrismaPersonalLearningRequestRepository } from './personal-learning-request';

type Tx = Prisma.TransactionClient;
type Request = Prisma.PersonalLearningRequestGetPayload<object>;

const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const recoveryRequest = (row: Request) =>
  row.idempotencyKey.startsWith(PERSONAL_LEARNING_RECOVERY_REQUEST_KEY_PREFIX);

export class PrismaLearningCandidateRepository
  extends PrismaPersonalLearningRequestRepository
  implements LearningCandidateRepository
{
  readCandidate(actor: PersonalLearningActor, recovery = false) {
    return this.authorized(actor, true, async (tx) => {
      await this.normalLearner(tx, actor);
      const row = await tx.personalLearningRequest.findFirst({
        where: { ...actor.scope, ...(actor.topicId ? { topicId: actor.topicId } : {}) },
        orderBy: { revision: 'desc' },
      });
      return row?.lessonCandidate &&
        recoveryRequest(row) === recovery &&
        (!recovery || (await this.recoverySource(tx, actor, row)))
        ? this.project(row.lessonCandidate, row.candidateConfirmedAt)
        : null;
    });
  }
  readLessonRequest(
    actor: PersonalLearningActor,
    requestId: string,
    requestRevision: number,
    recovery = false,
  ): Promise<
    SavedPersonalLearningRequest & {
      previousInteraction?: LearningInteractiveMaterial;
      previousOutcome?: string;
    }
  > {
    return this.authorized(actor, true, async (tx) => {
      await this.normalLearner(tx, actor);
      const row = await tx.personalLearningRequest.findFirst({
        where: { ...actor.scope, ...(actor.topicId ? { topicId: actor.topicId } : {}) },
        orderBy: { revision: 'desc' },
      });
      if (
        row?.id !== requestId ||
        row.revision !== requestRevision ||
        recoveryRequest(row) !== recovery
      )
        throw new ApplicationError('CONFLICT', 'learning wish changed');
      const source = recovery ? await this.recoverySource(tx, actor, row) : null;
      if (recovery && !source) throw new ApplicationError('CONFLICT', 'recovery evidence changed');
      const previousInteraction = source?.candidate.proposal.interaction;
      return {
        id: row.id,
        revision: row.revision,
        createdAt: row.createdAt.toISOString(),
        originalText: row.originalText,
        deviceType: row.deviceType as SavedPersonalLearningRequest['deviceType'],
        toolDescription: row.toolDescription,
        experienceDescription: row.experienceDescription,
        currentPosition: row.currentPosition,
        ...(previousInteraction ? { previousInteraction } : {}),
        ...(source ? { previousOutcome: source.candidate.proposal.outcome } : {}),
      };
    });
  }
  protected async scopedRecoveryReview(
    tx: Tx,
    actor: PersonalLearningActor,
    assignmentId: string,
    candidate: SavedLearningLessonCandidate,
    answerId: string,
  ) {
    const answers = await tx.trainingMissionAnswer.findMany({
      where: {
        workspaceId: actor.scope.workspaceId,
        groupId: actor.scope.groupId,
        programEnrollmentId: actor.scope.programEnrollmentId,
        missionAssignmentId: assignmentId,
        userId: actor.actorUserId,
      },
      take: 101,
      select: {
        id: true,
        answer: true,
        evaluation: true,
        evaluatedAt: true,
        evaluationStatus: true,
      },
    });
    const submitted = answers.map((answer) => ({
      answer,
      submission: parseStoredPersonalLearningEvidenceSubmission(answer.answer),
    }));
    if (
      submitted.length > 100 ||
      submitted.some(
        ({ submission }) =>
          !submission ||
          submission.candidateId !== candidate.id ||
          submission.materialVersion !== candidate.materialVersion ||
          submission.revision > submitted.length,
      )
    )
      return false;
    const last = submitted.find(({ submission }) => submission?.revision === submitted.length);
    const evaluation = object(last?.answer.evaluation);
    const review = evaluation.review;
    return (
      new Set(submitted.map(({ submission }) => submission?.revision)).size === submitted.length &&
      last?.answer.id === answerId &&
      last.answer.evaluationStatus === 'READY' &&
      last.answer.evaluatedAt !== null &&
      last.submission?.kind === 'TEXT' &&
      evaluation.schemaVersion === 'PERSONAL_LEARNING_EVIDENCE_REVIEW_V1' &&
      evaluation.kind === last.submission.kind &&
      evaluation.candidateId === candidate.id &&
      evaluation.materialVersion === candidate.materialVersion &&
      evaluation.revision === last.submission.revision &&
      validatePersonalLearningEvidenceReview(review) &&
      review.state === 'FOLLOW_UP'
    );
  }
  protected async recoverySource(
    tx: Tx,
    actor: PersonalLearningActor,
    request: Request,
    requireLatestReview = true,
  ) {
    if (!recoveryRequest(request) || request.topicId !== (actor.topicId ?? null)) return null;
    const event = await tx.programActionEvent.findFirst({
      where: {
        workspaceId: actor.scope.workspaceId,
        groupId: actor.scope.groupId,
        programEnrollmentId: actor.scope.programEnrollmentId,
        actorUserId: actor.actorUserId,
        eventType: PERSONAL_LEARNING_RECOVERY_PROPOSAL_EVENT,
        idempotencyKey: request.idempotencyKey,
        sourceResourceType: 'PERSONAL_LEARNING_REQUEST',
        sourceResourceId: request.id,
      },
    });
    const metadata = object(event?.metadata);
    const answerId = metadata.sourceAnswerId;
    if (
      !event?.missionAssignmentId ||
      typeof answerId !== 'string' ||
      metadata.requestId !== request.id ||
      metadata.requestRevision !== request.revision ||
      (metadata.topicId ?? null) !== request.topicId ||
      request.idempotencyKey !==
        `${PERSONAL_LEARNING_RECOVERY_REQUEST_KEY_PREFIX}${event.missionAssignmentId}:${answerId}`
    )
      return null;
    const row = await tx.programMissionAssignment.findFirst({
      where: {
        id: event.missionAssignmentId,
        workspaceId: actor.scope.workspaceId,
        groupId: actor.scope.groupId,
        programEnrollmentId: actor.scope.programEnrollmentId,
        status: 'STARTED',
        missionDefinitionKey: PERSONAL_LEARNING_PRACTICE_MISSION,
        ruleVersion: PERSONAL_LEARNING_PRACTICE_VERSION,
        targetResourceType: 'PERSONAL_LEARNING_PLAN',
      },
    });
    const snapshot = object(object(row?.displaySnapshot).dynamicPractice);
    const scope = object(snapshot.scope);
    const source = object(snapshot.candidate);
    if (
      !row?.targetResourceId ||
      snapshot.version !== PERSONAL_LEARNING_PRACTICE_VERSION ||
      (snapshot.topicId ?? null) !== request.topicId ||
      Object.entries(actor.scope).some(([key, value]) => scope[key] !== value) ||
      snapshot.planId !== row.targetResourceId ||
      metadata.planId !== snapshot.planId ||
      metadata.goalId !== snapshot.goalId ||
      typeof snapshot.goalId !== 'string' ||
      !Number.isSafeInteger(snapshot.planRevision) ||
      source.id !== metadata.sourceCandidateId ||
      source.originalText !== request.originalText ||
      typeof source.confirmedAt !== 'string'
    )
      return null;
    const candidate = this.project(source as Prisma.JsonValue, null);
    if (candidate.proposal.status !== 'READY') return null;
    if (requireLatestReview) {
      const plan = await tx.personalLearningPlanRevision.findFirst({
        where: {
          ...actor.scope,
          topicId: request.topicId,
          planId: row.targetResourceId,
          revision: Number(snapshot.planRevision),
          status: 'CONFIRMED',
          programMemberGoalId: snapshot.goalId,
          goalConfirmation: { goal: { status: 'ACTIVE' } },
        },
        select: { planId: true },
      });
      if (!plan || !(await this.scopedRecoveryReview(tx, actor, row.id, candidate, answerId)))
        return null;
    }
    return { assignmentId: row.id, candidate };
  }
  protected project(value: Prisma.JsonValue, confirmed: Date | null): SavedLearningLessonCandidate {
    const c = value as unknown as SavedLearningLessonCandidate;
    if (!c || c.policyVersion !== LEARNING_CANDIDATE_POLICY || c.materialVersion !== 1)
      throw new ApplicationError('CONFLICT', 'lesson version unavailable');
    const toolFeatureSources = Array.isArray(c.toolFeatureSources)
      ? c.toolFeatureSources.filter(
          (
            source: unknown,
          ): source is NonNullable<SavedLearningLessonCandidate['toolFeatureSources']>[number] => {
            if (typeof source !== 'object' || source === null || Array.isArray(source))
              return false;
            const record = source as Record<string, unknown>;
            return (
              typeof record['title'] === 'string' &&
              typeof record['sourceTitle'] === 'string' &&
              typeof record['sourceUrl'] === 'string' &&
              record['sourceUrl'].startsWith('https://')
            );
          },
        )
      : [];
    return {
      ...c,
      proposal: validateLearningLessonProposal(c.proposal),
      toolFeatureSources,
      confirmedAt: confirmed?.toISOString() ?? null,
    };
  }
  save(input: Parameters<LearningCandidateRepository['save']>[0], recovery = false) {
    const proposal = validateLearningLessonProposal(input.proposal);
    if (
      !/^personal-learning-operation:[0-9a-f]{64}$/.test(input.usageKey) ||
      !/^[A-Za-z0-9._-]{1,120}$/.test(input.promptVersion)
    )
      throw new ApplicationError('VALIDATION_ERROR', 'invalid candidate provenance');
    return this.authorized(input.actor, true, async (tx, now) => {
      await this.normalLearner(tx, input.actor);
      const row = await tx.personalLearningRequest.findFirst({
        where: {
          ...input.actor.scope,
          ...(input.actor.topicId ? { topicId: input.actor.topicId } : {}),
        },
        orderBy: { revision: 'desc' },
      });
      if (
        row?.id !== input.request.id ||
        row.revision !== input.request.revision ||
        recoveryRequest(row) !== recovery
      )
        throw new ApplicationError('CONFLICT', 'learning wish changed');
      if (recovery) {
        const source = await this.recoverySource(tx, input.actor, row);
        if (!source) throw new ApplicationError('CONFLICT', 'recovery evidence changed');
        validateRecoveryLessonProposal(
          proposal,
          source.candidate.proposal.interaction,
          source.candidate.proposal.outcome,
        );
      }
      if (row.lessonCandidate) return this.project(row.lessonCandidate, row.candidateConfirmedAt);
      const usage = await tx.aiUsageEvent.findFirst({
        where: {
          workspaceId: row.workspaceId,
          actorUserId: row.userId,
          idempotencyKey: input.usageKey,
          status: 'SUCCESS',
          taskType: 'PERSONAL_LEARNING_LESSON_GENERATION',
          estimatedCostUsdMicros: { not: null },
        },
      });
      if (!usage || usage.promptVersion !== input.promptVersion)
        throw new ApplicationError('CONFLICT', 'durable generation cost required');
      // Unknown prerequisites must not become inferred capability or runnable instructions.
      if (
        proposal.status === 'READY' &&
        (!row.deviceType || !row.toolDescription) &&
        !isManaberuSimpleLessonPrompt(input.promptVersion)
      )
        throw new ApplicationError('VALIDATION_ERROR', 'learning environment required');
      const candidate: SavedLearningLessonCandidate = {
        id: randomUUID(),
        requestId: row.id,
        requestRevision: row.revision,
        originalText: row.originalText,
        policyVersion: LEARNING_CANDIDATE_POLICY,
        materialVersion: 1,
        promptVersion: input.promptVersion,
        usageKey: input.usageKey,
        createdAt: now.toISOString(),
        confirmedAt: null,
        toolFeatureSources: input.toolFeatureSources ?? [],
        proposal,
      };
      await tx.personalLearningRequest.update({
        where: { id: row.id, ...(input.actor.topicId ? { topicId: input.actor.topicId } : {}) },
        data: { lessonCandidate: candidate as unknown as Prisma.InputJsonValue },
      });
      return candidate;
    });
  }
  confirm(input: Parameters<LearningCandidateRepository['confirm']>[0]) {
    return this.authorized(input.actor, true, async (tx, now) => {
      await this.normalLearner(tx, input.actor);
      const row = await tx.personalLearningRequest.findFirst({
        where: {
          ...input.actor.scope,
          ...(input.actor.topicId ? { topicId: input.actor.topicId } : {}),
        },
        orderBy: { revision: 'desc' },
      });
      if (
        !row?.lessonCandidate ||
        row.id !== input.requestId ||
        row.revision !== input.requestRevision ||
        recoveryRequest(row)
      )
        throw new ApplicationError('CONFLICT', 'learning wish changed');
      const candidate = this.project(row.lessonCandidate, row.candidateConfirmedAt);
      if (candidate.id !== input.candidateId || candidate.proposal.status !== 'READY')
        throw new ApplicationError('CONFLICT', 'candidate not confirmable');
      if (row.candidateConfirmedAt) return candidate;
      await tx.personalLearningRequest.update({
        where: { id: row.id, ...(input.actor.topicId ? { topicId: input.actor.topicId } : {}) },
        data: { candidateConfirmedAt: now },
      });
      return { ...candidate, confirmedAt: now.toISOString() };
    });
  }
}
