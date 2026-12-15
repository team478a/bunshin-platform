import 'server-only';
import { createHash } from 'node:crypto';
import type { prisma } from '@bunshin/database';
import {
  AI_TRAINING_V1_MODULE_KEY,
  isPersonalLearningPilotProgram,
  personalLearningMode,
  personalLearningPilotAllows,
  personalLearningDynamicProgramAllows,
  personalLearningOfferPolicy,
} from '@bunshin/capability-training';
import {
  personalLearningPilotEnabled,
  personalLearningRequestEnabled,
} from './personal-learning-runtime-flags';
import { ApplicationError } from '@bunshin/shared';
import {
  AI_TRAINING_AI_CONSENT_TEXT,
  AI_TRAINING_AI_CONSENT_VERSION,
  resolveAiTrainingParticipationState,
  aiTrainingConsentPolicy,
} from './ai-training-consent-policy';
import { resolveMemberServiceContext } from './public-service';

export {
  AI_TRAINING_AI_CONSENT_TEXT,
  AI_TRAINING_AI_CONSENT_VERSION,
} from './ai-training-consent-policy';

export const aiTrainingConsentTextDigest = (text: string) =>
  createHash('sha256').update(text).digest('hex');

// Keep the existing AI_SKILL_V1 identity explicit while participation matching below resolves
// the applicable identity from each Program's offer policy.
const consentTextDigest = aiTrainingConsentTextDigest(AI_TRAINING_AI_CONSENT_TEXT);
const aiSkillV1ConsentIdentity = {
  consentVersion: AI_TRAINING_AI_CONSENT_VERSION,
  textDigest: consentTextDigest,
} as const;

function aiTrainingConsentIdentity(offerPolicy: Parameters<typeof aiTrainingConsentPolicy>[0]) {
  const policy = aiTrainingConsentPolicy(offerPolicy);
  if (offerPolicy === 'AI_SKILL_V1') return aiSkillV1ConsentIdentity;
  return {
    consentVersion: policy.version,
    textDigest: aiTrainingConsentTextDigest(policy.text),
  };
}

function consentTextVersion(identity: { consentVersion: string; textDigest: string }) {
  return `TEXT_${aiTrainingConsentTextDigest(`${identity.consentVersion}: ${identity.textDigest}`)}`;
}

function hasEligibleSeat(role: string, seat: { kind: string; cohort: string }) {
  return (
    (seat.kind === 'INTERNAL' && seat.cohort === 'INTERNAL') ||
    (role === 'PARTICIPANT' && seat.kind === 'EXTERNAL')
  );
}

function programAvailable(settings: unknown, enrollmentId: string) {
  return personalLearningMode(settings) === 'DYNAMIC_V1'
    ? personalLearningRequestEnabled() &&
        personalLearningDynamicProgramAllows(settings, enrollmentId)
    : personalLearningPilotEnabled() && personalLearningPilotAllows(settings, enrollmentId);
}

export async function readAiTrainingParticipation(serviceSlug: string, userId: string) {
  const service = await resolveMemberServiceContext(serviceSlug, userId);
  const db = await import('@bunshin/database');
  const membership = await db.prisma.groupMembership.findFirst({
    where: {
      workspaceId: service.workspaceId,
      groupId: service.serviceId,
      userId,
      status: 'ACTIVE',
      serviceRole: { in: ['PARTICIPANT', 'SERVICE_OWNER'] },
    },
    select: { id: true, serviceRole: true },
  });
  if (!membership) throw new ApplicationError('NOT_FOUND', 'training participation unavailable');

  const programs = await db.prisma.serviceProgram.findMany({
    where: {
      workspaceId: service.workspaceId,
      groupId: service.serviceId,
      status: { not: 'ARCHIVED' },
      settings: { path: ['moduleKey'], equals: AI_TRAINING_V1_MODULE_KEY },
    },
    select: { id: true, displayName: true, status: true, settings: true },
    orderBy: { createdAt: 'asc' },
  });
  // Personal Learning uses enrollment-level AI consent. The legacy route uses its own entry.
  const pilotPrograms = programs.filter(
    ({ settings }) =>
      isPersonalLearningPilotProgram(settings) && personalLearningOfferPolicy(settings) !== null,
  );
  const activePilotPrograms = pilotPrograms.filter(({ status }) => status === 'ACTIVE');
  const enrollments = activePilotPrograms.length
    ? await db.prisma.programEnrollment.findMany({
        where: {
          workspaceId: service.workspaceId,
          groupId: service.serviceId,
          groupMembershipId: membership.id,
          serviceProgramId: { in: activePilotPrograms.map(({ id }) => id) },
          status: 'ACTIVE',
        },
        select: {
          id: true,
          serviceProgramId: true,
          startsAt: true,
          endsAt: true,
        },
        orderBy: { createdAt: 'asc' },
      })
    : [];
  const enrollmentIds = enrollments.map(({ id }) => id);
  const [seats, consents] = enrollmentIds.length
    ? await Promise.all([
        db.prisma.personalLearningPilotSeat.findMany({
          where: {
            workspaceId: service.workspaceId,
            groupId: service.serviceId,
            serviceProgramId: { in: activePilotPrograms.map(({ id }) => id) },
            programEnrollmentId: { in: enrollmentIds },
            revokedAt: null,
          },
          select: { serviceProgramId: true, programEnrollmentId: true, kind: true, cohort: true },
        }),
        db.prisma.aiTrainingUsageConsent.findMany({
          where: {
            workspaceId: service.workspaceId,
            groupId: service.serviceId,
            userId,
            groupMembershipId: membership.id,
            programEnrollmentId: { in: enrollmentIds },
          },
          select: {
            programEnrollmentId: true,
            consentVersion: true,
            textDigest: true,
            consentedAt: true,
          },
        }),
      ])
    : [[], []];

  const now = new Date();
  const availableEnrollments = enrollments.filter(
    ({ startsAt, endsAt }) => startsAt !== null && startsAt <= now && (!endsAt || endsAt > now),
  );
  const rows = availableEnrollments.map((enrollment) => {
    const program = activePilotPrograms.find(({ id }) => id === enrollment.serviceProgramId)!;
    const offerPolicy = personalLearningOfferPolicy(program.settings)!;
    const consentPolicy = aiTrainingConsentPolicy(offerPolicy);
    const consentIdentity = aiTrainingConsentIdentity(offerPolicy);
    const hasSeat = seats.some(
      (seat) =>
        seat.serviceProgramId === program.id &&
        seat.programEnrollmentId === enrollment.id &&
        hasEligibleSeat(membership.serviceRole, seat),
    );
    const consent = consents.find(
      ({ programEnrollmentId, consentVersion, textDigest }) =>
        programEnrollmentId === enrollment.id &&
        (consentVersion === consentIdentity.consentVersion ||
          consentVersion === consentTextVersion(consentIdentity)) &&
        textDigest === consentIdentity.textDigest,
    );
    const state = resolveAiTrainingParticipationState({
      hasProgram: programAvailable(program.settings, enrollment.id),
      hasEnrollment: true,
      hasEligibleSeat: hasSeat,
      hasCurrentConsent: Boolean(consent),
    });
    return {
      enrollmentId: enrollment.id,
      programName: program.displayName,
      offerPolicy,
      isDynamicLearning: personalLearningMode(program.settings) === 'DYNAMIC_V1',
      state,
      consentedAt: state === 'READY' ? (consent?.consentedAt.toISOString() ?? null) : null,
      consentTextDigest: state === 'CONSENT_REQUIRED' ? consentIdentity.textDigest : null,
      consentText: state === 'CONSENT_REQUIRED' ? consentPolicy.text : null,
    };
  });

  const state = resolveAiTrainingParticipationState({
    hasProgram: availableEnrollments.length
      ? rows.some(({ state: rowState }) => rowState !== 'PROGRAM_WAITING')
      : activePilotPrograms.length > 0,
    hasEnrollment: availableEnrollments.length > 0,
    hasEligibleSeat: rows.some(({ state: enrollmentState }) =>
      ['CONSENT_REQUIRED', 'READY'].includes(enrollmentState),
    ),
    hasCurrentConsent: rows.some(({ state: enrollmentState }) => enrollmentState === 'READY'),
  });
  return {
    serviceName: service.configuration.displayName,
    isDynamicLearning: rows.some((row) => row.isDynamicLearning),
    state,
    enrollments: rows,
  };
}

export async function recordAiTrainingUsageConsent(input: {
  serviceSlug: string;
  userId: string;
  enrollmentId: string;
  textDigest: string;
}) {
  const service = await resolveMemberServiceContext(input.serviceSlug, input.userId);
  const db = await import('@bunshin/database');
  const now = new Date();
  return db.prisma.$transaction(async (tx) => {
    const membership = await tx.groupMembership.findFirst({
      where: {
        workspaceId: service.workspaceId,
        groupId: service.serviceId,
        userId: input.userId,
        status: 'ACTIVE',
        serviceRole: { in: ['PARTICIPANT', 'SERVICE_OWNER'] },
      },
      select: { id: true, serviceRole: true },
    });
    if (!membership) throw new ApplicationError('NOT_FOUND', 'training participation unavailable');
    const enrollment = await tx.programEnrollment.findFirst({
      where: {
        id: input.enrollmentId,
        workspaceId: service.workspaceId,
        groupId: service.serviceId,
        groupMembershipId: membership.id,
        status: 'ACTIVE',
        AND: [db.trainingEnrollmentPeriodWhere(now)],
      },
      select: { id: true, serviceProgramId: true },
    });
    if (!enrollment) throw new ApplicationError('NOT_FOUND', 'training participation unavailable');
    const program = await tx.serviceProgram.findFirst({
      where: {
        id: enrollment.serviceProgramId,
        workspaceId: service.workspaceId,
        groupId: service.serviceId,
        status: 'ACTIVE',
        settings: { path: ['moduleKey'], equals: AI_TRAINING_V1_MODULE_KEY },
      },
      select: { settings: true },
    });
    if (!program || !isPersonalLearningPilotProgram(program.settings))
      throw new ApplicationError('NOT_FOUND', 'training participation unavailable');
    const offerPolicy = personalLearningOfferPolicy(program.settings);
    if (!offerPolicy) throw new ApplicationError('NOT_FOUND', 'training participation unavailable');
    const identity = aiTrainingConsentIdentity(offerPolicy);
    if (input.textDigest !== identity.textDigest)
      throw new ApplicationError('CONFLICT', 'training consent text changed');
    const seat = await tx.personalLearningPilotSeat.findFirst({
      where: {
        workspaceId: service.workspaceId,
        groupId: service.serviceId,
        serviceProgramId: enrollment.serviceProgramId,
        programEnrollmentId: enrollment.id,
        revokedAt: null,
      },
      select: { kind: true, cohort: true },
    });
    if (!seat || !hasEligibleSeat(membership.serviceRole, seat))
      throw new ApplicationError('CONFLICT', 'training seat required');
    const save = (consentVersion: string) =>
      tx.aiTrainingUsageConsent.upsert({
        where: {
          workspaceId_groupId_programEnrollmentId_consentVersion: {
            workspaceId: service.workspaceId,
            groupId: service.serviceId,
            programEnrollmentId: enrollment.id,
            consentVersion,
          },
        },
        create: {
          workspaceId: service.workspaceId,
          groupId: service.serviceId,
          programEnrollmentId: enrollment.id,
          groupMembershipId: membership.id,
          userId: input.userId,
          consentVersion,
          textDigest: identity.textDigest,
          consentedAt: now,
        },
        update: {},
        select: { consentedAt: true, consentVersion: true, textDigest: true },
      });
    const receipt = await save(identity.consentVersion);
    return receipt.textDigest === identity.textDigest
      ? receipt
      : save(consentTextVersion(identity));
  });
}

/** Rechecked in HTTP/worker paths so UI state or queued work cannot authorize a Provider call. */
export async function requireAiTrainingUsageConsent(
  input: { workspaceId: string; groupId: string; enrollmentId: string; userId: string },
  transaction?: Pick<
    typeof prisma,
    | 'programEnrollment'
    | 'groupMembership'
    | 'serviceProgram'
    | 'personalLearningPilotSeat'
    | 'aiTrainingUsageConsent'
  >,
) {
  const db = await import('@bunshin/database');
  const client = transaction ?? db.prisma;
  const enrollment = await client.programEnrollment.findFirst({
    where: {
      id: input.enrollmentId,
      workspaceId: input.workspaceId,
      groupId: input.groupId,
      status: 'ACTIVE',
      AND: [db.trainingEnrollmentPeriodWhere(new Date())],
    },
    select: { serviceProgramId: true, groupMembershipId: true },
  });
  if (!enrollment) throw new ApplicationError('NOT_FOUND', 'AI training consent required');
  const [membership, program] = await Promise.all([
    client.groupMembership.findFirst({
      where: {
        id: enrollment.groupMembershipId,
        workspaceId: input.workspaceId,
        groupId: input.groupId,
        userId: input.userId,
        status: 'ACTIVE',
      },
      select: { id: true, serviceRole: true },
    }),
    client.serviceProgram.findFirst({
      where: {
        id: enrollment.serviceProgramId,
        workspaceId: input.workspaceId,
        groupId: input.groupId,
        status: 'ACTIVE',
        settings: { path: ['moduleKey'], equals: AI_TRAINING_V1_MODULE_KEY },
      },
      select: { settings: true },
    }),
  ]);
  if (!membership || !program || !isPersonalLearningPilotProgram(program.settings))
    throw new ApplicationError('NOT_FOUND', 'AI training consent required');
  const offerPolicy = personalLearningOfferPolicy(program.settings);
  if (!offerPolicy) throw new ApplicationError('NOT_FOUND', 'AI training consent required');
  const identity = aiTrainingConsentIdentity(offerPolicy);
  const seat = await client.personalLearningPilotSeat.findFirst({
    where: {
      workspaceId: input.workspaceId,
      groupId: input.groupId,
      serviceProgramId: enrollment.serviceProgramId,
      programEnrollmentId: input.enrollmentId,
      revokedAt: null,
    },
    select: { kind: true, cohort: true },
  });
  if (!seat || !hasEligibleSeat(membership.serviceRole, seat))
    throw new ApplicationError('NOT_FOUND', 'AI training consent required');
  const consent = await client.aiTrainingUsageConsent.findFirst({
    where: {
      workspaceId: input.workspaceId,
      groupId: input.groupId,
      programEnrollmentId: input.enrollmentId,
      groupMembershipId: membership.id,
      userId: input.userId,
      consentVersion: { in: [identity.consentVersion, consentTextVersion(identity)] },
      textDigest: identity.textDigest,
    },
    select: { id: true },
  });
  if (!consent) throw new ApplicationError('NOT_FOUND', 'AI training consent required');
}
