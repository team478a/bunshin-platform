import { ClaimJob, assertUserJob } from '@bunshin/application';
import { registerExternalReadGrantIntegrationCases } from './external-read-grants.integration-cases';
import { registerManaberuPublicTrainingMigrationIntegrationCases } from './manaberu-public-training-migration.integration-cases';
import { registerBroadcastConfirmationIntegrationCases } from './service-line-broadcast-confirmation.integration-cases';
import { registerReferralManagementIntegrationCases } from './service-referral-management.integration-cases';
import { registerSocialSupportAccessIntegrationCases } from './social-support-access.integration-cases';
import { registerSocialAccountConnectionIntegrationCases } from './social-account-connections.integration-cases';
import { registerSocialPublicationIntentIntegrationCases } from './social-publication-intents.integration-cases';
import { reserveVideoMedia, finishVideoMedia } from '../src/video-media-quota';
import { registerOemBillingIntegrationCases } from './oem-billing.integration-cases';
import { registerOpsMorningDigestIntegrationCases } from './ops-morning-digest.integration-cases';
import { registerOpsMorningDigestRunIntegrationCases } from './ops-morning-digest-runs.integration-cases';
import { registerMigrationBoundsIntegrationCases } from './migration-bounds.integration-cases';
import { registerDeploymentDatabaseGateIntegrationCases } from './deployment-database-gate.integration-cases';
import { randomUUID } from 'node:crypto';
import {
  FortuneDailyReadingService,
  TAROT_DECK,
  toJapanLocalDate,
} from '@bunshin/capability-fortune';
import { registerImprovementTriageIntegrationCases } from './improvement-triage.integration-cases';
import { registerImprovementRetentionJobIntegrationCases } from './improvement-retention-jobs.integration-cases';
import { registerTrainingSupportSkillLifecycleIntegrationCases } from './training-support-skill-lifecycle.integration-cases';
import { registerPersonalLearningPersistenceIntegrationCases } from './personal-learning-persistence.integration-cases';
import { registerPersonalLearningDIntegrationCases } from './personal-learning-d.integration-cases';
import { registerAiProviderCallAdmissionIntegrationCases } from './provider-call-admission.integration-cases';
import { registerServiceImprovementProgressIntegrationCases } from './service-improvement-progress.integration-cases';
import { registerMemberUsageIntegrationCases } from './member-usage.integration-cases';
import { registerMemberRoadmapContextIntegrationCases } from './member-roadmap-context.integration-cases';
import { registerSocialServiceReferralEvidenceIntegrationCases } from './social-service-referral-evidence.integration-cases';
import { registerCampaignPostingApprovalIntegrationCases } from './campaign-posting-approval.integration-cases';
import { registerCampaignPostingApprovalRuleIntegrationCases } from './campaign-posting-approval-rules.integration-cases';
import { registerCampaignMetricsIntegrationCases } from './campaign-metrics.integration-cases';
import { cleanupProgramFixtures } from './program-fixture-cleanup';
import {
  integrationDatabaseTarget,
  verifyIntegrationDatabase,
  type IntegrationDatabaseIdentity,
} from './integration-database-preflight';
import {
  PrismaImprovementFeedbackRepository,
  PrismaImprovementFeedbackObservationAdapter,
  PrismaTrainingLifecycleRepository,
  PrismaMissionContentVariantRepository,
  PrismaAiUsageEventRepository,
  PrismaTrainingEndDateRepository,
  listTrainingAdminEvaluationMetrics,
  PrismaTrainingRetentionAdminPreviewRepository,
  trainingEnrollmentPeriodWhere,
  expireUnpurchasedTrainingEnrollments,
  previewUnpurchasedTrainingEnrollmentExpiry,
} from '../src';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CreateUserWithPersonalWorkspace,
  RequireActiveBunshinCapability,
  RecordGenerationContextSnapshot,
  GetGenerationContextSnapshot,
  CreatePersonalityVersion,
  ListPersonalityVersions,
  RestorePersonalityVersion,
  requireAccessibleWorkspace,
  GroupParticipationService,
  ProductPackService,
  AdvertisingSafetyService,
  CampaignService,
  GroupFeatureEntitlementService,
} from '@bunshin/application';
import {
  ActivateSocialProfile,
  CreateSocialProfile,
  DeactivateSocialProfile,
  ListSocialProfiles,
  UpdateSocialProfile,
  CreateSocialAccountStrategy,
  ApproveSocialAccountStrategy,
  ListSocialAccountStrategies,
  CreateContentPillar,
  UpdateContentPillar,
  DeactivateContentPillar,
  DeleteContentPillar,
  ListContentPillars,
  CreateWeeklyPlan,
  CreateGeneratedWeeklyPlan,
  CreateWeeklyPlanItem,
  ConfirmWeeklyPlan,
  ExpireWeeklyPlan,
  CreateDailyMission,
  GetDailyMission,
  ListDailyMissions,
  TransitionDailyMission,
  GetMissionDecision,
  DecideMission,
  ListMissionActivities,
  RecordMissionActivity,
  GetPostRecord,
  RecordManualPost,
  GetMissionFeedback,
  RecordMissionFeedback,
  CreateCompletedTrendResearch,
  ListActiveTrendIdeas,
} from '@bunshin/capability-social';
import { PrismaClient } from '@prisma/client/index';
import {
  PrismaAccountUnitOfWork,
  PrismaBunshinRepository,
  PrismaPlatformAdminRepository,
  PrismaWorkspaceAccessRepository,
  PrismaOwnerKnowledgeRepository,
  PrismaKnowledgeGrantRepository,
  PrismaBunshinMemoryRepository,
  PrismaBunshinCapabilityAssignmentRepository,
  PrismaSocialProfileRepository,
  PrismaSocialAccountStrategyRepository,
  PrismaContentPillarRepository,
  PrismaWeeklyPlanRepository,
  PrismaDailyMissionRepository,
  PrismaDailyMissionGenerationRepository,
  PrismaGenerationContextSnapshotRepository,
  PrismaPersonalityVersionRepository,
  PrismaMissionEngagementRepository,
  PrismaMissionOutcomeRepository,
  PrismaLegalConsentRepository,
  PrismaAccountDeletionRequestRepository,
  PrismaAccountDeletionExecutionRepository,
  PrismaAccountDeletionPurgeRepository,
  PrismaAccountDeletionOrchestrationRepository,
  PrismaAccountDeletionAdminOperationsRepository,
  PrismaJobRepository,
  PrismaMissionAutomationScopeRepository,
  PrismaLineConnectionRepository,
  PrismaLineDeliveryRetryRepository,
  PrismaLineAdminFunnelRepository,
  PrismaTrendResearchRepository,
  PrismaGroupParticipationRepository,
  PrismaProductPackRepository,
  PrismaAdvertisingSafetyRepository,
  PrismaCampaignRepository,
  PrismaGroupFeatureEntitlementRepository,
  recoverStaleFortuneReadings,
  PrismaFortuneGenerationQueue,
  PrismaFortuneRepository,
  PrismaFortuneBasicProfileRepository,
  PrismaFortunePersonalProfileRepository,
  PrismaFortuneFollowUpRepository,
  PrismaFortuneIntakeRepository,
  PrismaFortuneUnderstandingRepository,
  purgeExpiredFortuneIntake,
  purgeExpiredFortuneUnderstanding,
  verifyFortuneGenerationJob,
  PrismaTrainingPersonalDataExportRepository,
  PrismaTrainingPersonalDataDeletionRepository,
  PrismaTrainingRetentionPreviewRepository,
  PrismaTrainingRetentionExecutionRepository,
  PrismaTrainingToolkitRepository,
  PrismaServiceParticipationRepository,
  PrismaServiceNotificationPreferenceRepository,
  lockTrainingEnrollmentData,
  saveImportedBrowserMaterial,
  PrismaBrowserMaterialVideos,
} from '../src';

const integrationTarget = integrationDatabaseTarget(process.env);

function verifyLiveDatabase(client: PrismaClient) {
  return verifyIntegrationDatabase(
    integrationTarget,
    () => client.$queryRaw<IntegrationDatabaseIdentity[]>`
      SELECT datname AS database, shobj_description(oid, 'pg_database') AS marker
      FROM pg_database WHERE datname = current_database()
    `,
  );
}

describe('database ownership boundaries', () => {
  const client = new PrismaClient();

  beforeAll(async () => {
    await verifyLiveDatabase(client);
    await client.$executeRawUnsafe(
      'TRUNCATE TABLE commercial_pricing_audits, commercial_pricing_schedules, oem_billing_policies, oem_registration_periods, oem_offering_periods, oem_contract_periods, oem_setup_fee_charges, tenant_monthly_usage, organization_commercial_contracts, commercial_billing_audits CASCADE',
    );
    await client.socialImageSample.deleteMany();
    await client.campaignActivity.deleteMany();
    await client.campaignParticipation.deleteMany();
    await client.campaignAsset.deleteMany();
    await client.campaign.deleteMany();
    await client.advertisingSafetyReview.deleteMany();
    await client.userEvidence.deleteMany();
    await client.productPackAssignment.deleteMany();
    await client.productPackAsset.deleteMany();
    await client.productPackRule.deleteMany();
    await client.productPackVersion.deleteMany();
    await client.productPack.deleteMany();
    await client.groupFeatureAuditLog.deleteMany();
    await client.groupMembershipAuditLog.deleteMany();
    await client.groupFeatureUsageEvent.deleteMany();
    await client.groupMemberFeatureAssignment.deleteMany();
    await client.groupFeaturePolicy.deleteMany();
    await client.groupInvitation.deleteMany();
    await cleanupProgramFixtures(client);
    await client.groupMembership.deleteMany();
    await client.generationContextSnapshot.deleteMany();
    await client.missionTrendContext.deleteMany();
    await client.trendIdeaCandidateEvidence.deleteMany();
    await client.trendIdeaCandidate.deleteMany();
    await client.trendEvidence.deleteMany();
    await client.trendResearchRun.deleteMany();
    await client.lineWebhookEvent.deleteMany();
    await client.lineConnection.deleteMany();
    await client.lineDeliveryRetryRequest.deleteMany();
    await client.lineMessageDeliveryAttempt.deleteMany();
    await client.lineMessageDelivery.deleteMany();
    await client.missionDeepLinkState.deleteMany();
    await client.lineNotificationPreference.deleteMany();
    await client.job.deleteMany();
    await client.accountDeletionOperationAudit.deleteMany();
    await client.accountDeletionRequest.deleteMany();
    await client.userLegalConsent.deleteMany();
    await client.legalDocument.deleteMany();
    await client.aiProviderCallAdmission.deleteMany();
    await client.aiUsageEvent.deleteMany();
    await client.dailyMissionGeneration.deleteMany();
    await client.missionFeedback.deleteMany();
    await client.postRecord.deleteMany();
    await client.missionActivity.deleteMany();
    await client.missionDecision.deleteMany();
    await client.missionContent.deleteMany();
    await client.dailyMission.deleteMany();
    await client.weeklyPlanItem.deleteMany();
    await client.weeklyPlan.deleteMany();
    await client.socialAccountStrategy.deleteMany();
    await client.contentPillar.deleteMany();
    await client.socialProfile.deleteMany();
    await client.bunshinCapabilityAssignment.deleteMany();
    await client.bunshinMemory.deleteMany();
    await client.bunshinKnowledgeGrant.deleteMany();
    await client.ownerKnowledge.deleteMany();
    await client.platformAdmin.deleteMany();
    await client.bunshinPersonalityVersion.deleteMany();
    await client.bunshinPersonality.deleteMany();
    await client.bunshinAudience.deleteMany();
    await client.bunshinObjective.deleteMany();
    await client.bunshin.deleteMany();
    await client.group.deleteMany();
    await client.workspaceMembership.deleteMany();
    await client.workspace.deleteMany();
    await client.authIdentity.deleteMany();
    await client.user.deleteMany();
  });

  afterAll(async () => client.$disconnect());
  registerManaberuPublicTrainingMigrationIntegrationCases(client);
  registerImprovementTriageIntegrationCases(client);
  registerImprovementRetentionJobIntegrationCases(client);
  registerTrainingSupportSkillLifecycleIntegrationCases(client);
  registerPersonalLearningPersistenceIntegrationCases(client);
  registerPersonalLearningDIntegrationCases(client);
  registerOemBillingIntegrationCases(client);
  registerOpsMorningDigestIntegrationCases();
  registerOpsMorningDigestRunIntegrationCases();
  registerMigrationBoundsIntegrationCases(client);
  registerDeploymentDatabaseGateIntegrationCases(client);
  registerAiProviderCallAdmissionIntegrationCases(client);
  registerServiceImprovementProgressIntegrationCases(client);
  registerMemberUsageIntegrationCases(client);
  registerExternalReadGrantIntegrationCases(client);
  registerBroadcastConfirmationIntegrationCases(client);
  registerMemberRoadmapContextIntegrationCases(client);
  registerSocialServiceReferralEvidenceIntegrationCases(client);
  registerReferralManagementIntegrationCases(client);
  registerSocialSupportAccessIntegrationCases(client);
  registerSocialAccountConnectionIntegrationCases(client);
  registerSocialPublicationIntentIntegrationCases(client);
  registerCampaignPostingApprovalIntegrationCases(client);
  registerCampaignPostingApprovalRuleIntegrationCases(client);
  registerCampaignMetricsIntegrationCases(client);

  it('fixture cleanup regression: program and training residue is absent before new fixtures', async () => {
    expect(
      await Promise.all([
        client.programEnrollment.count(),
        client.programMissionAssignment.count(),
        client.programTemplate.count(),
        client.trainingMissionAnswer.count(),
        client.trainingToolkitItem.count(),
        client.trainingParticipantProfile.count(),
      ]),
    ).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('stores Mimik records without verification evidence and deduplicates within the active workspace member', async () => {
    const workspace = await client.workspace.create({
      data: { type: 'ORGANIZATION', name: 'Mimik recorder' },
    });
    const member = await client.user.create({ data: { displayName: 'Synthetic importer' } });
    const other = await client.user.create({ data: { displayName: 'Synthetic stranger' } });
    const membership = await client.workspaceMembership.create({
      data: { workspaceId: workspace.id, userId: member.id, role: 'OWNER' },
    });
    const actor = { workspaceId: workspace.id, actorId: member.id };
    const material = {
      title: '合成の操作記録',
      goal: '',
      importDigest: 'a'.repeat(64),
      steps: [
        { stepId: 'heading', instruction: '準備', ordinal: 1, afterImage: null },
        { stepId: 'preview', instruction: '押す', ordinal: 2, afterImage: new Uint8Array([1]) },
      ],
    };
    try {
      const saved = await saveImportedBrowserMaterial(client, actor, 'mobile', material);
      expect(await saveImportedBrowserMaterial(client, actor, 'mobile', material)).toEqual(saved);
      await expect(
        saveImportedBrowserMaterial(client, { ...actor, actorId: other.id }, 'mobile', material),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      const stored = await client.browserFixtureMaterial.findUniqueOrThrow({
        where: { id: saved.id },
        include: { steps: { orderBy: { ordinal: 'asc' } } },
      });
      expect(stored).toMatchObject({
        importedBy: member.id,
        fixtureDevice: 'mobile',
        workspaceId: workspace.id,
        recipeId: null,
        programId: null,
        verifiedAt: null,
        sourceJobId: null,
        sourceAttempt: null,
      });
      expect(stored.importedAt).toBeInstanceOf(Date);
      expect(stored.steps.map(({ beforeImage, afterImage }) => [beforeImage, afterImage])).toEqual([
        [null, null],
        [null, new Uint8Array([1])],
      ]);
      const videos = new PrismaBrowserMaterialVideos(client);
      const owner = { kind: 'owner' as const, owner: actor };
      const stranger = { kind: 'owner' as const, owner: { ...actor, actorId: other.id } };
      expect(await videos.enqueueVideo(stranger, saved.id)).toBeNull();
      const legacyMp4 = new Uint8Array([4, 5]);
      await client.browserFixtureMaterialVideo.create({
        data: {
          materialId: saved.id,
          version: 1,
          mp4: legacyMp4,
          captions: 'WEBVTT',
          chapters: 'WEBVTT',
          durationMs: 8000,
        },
      });
      expect(await videos.state(owner, saved.id)).toEqual({ version: 1, status: null });
      const previousMp4 = new Uint8Array([6, 7]);
      await client.browserFixtureMaterialVideo.create({
        data: {
          materialId: saved.id,
          version: 2,
          mp4: previousMp4,
          captions: 'WEBVTT',
          chapters: 'WEBVTT',
          durationMs: 8000,
        },
      });
      await videos.enqueueVideo(owner, saved.id);
      await videos.enqueueVideo(owner, saved.id);
      expect(await videos.state(owner, saved.id)).toEqual({ version: 2, status: 'PENDING' });
      const worker = randomUUID();
      const job = await new ClaimJob(new PrismaJobRepository(client, 'browser-fixture')).execute(
        'DEVELOPMENT',
        worker,
      );
      if (!job) throw new Error('video job missing');
      assertUserJob(job);
      expect(job.payloadReference).toBe('browser-video:v3:' + saved.id);
      expect(await videos.renderInput(job)).toHaveLength(2);
      expect(
        await videos.renderInput({ ...job, payloadReference: 'browser-video:v2:' + saved.id }),
      ).toEqual([]);
      const mp4 = new Uint8Array([1, 2]);
      await videos.finishVideo(job, worker, {
        mp4,
        captions: 'WEBVTT',
        chapters: 'WEBVTT',
        durationMs: 8000,
      });
      expect(await videos.state(owner, saved.id)).toEqual({ version: 3, status: null });
      expect(await videos.readFile(owner, saved.id, 'mp4')).toEqual(mp4);
      expect(await videos.readFile(owner, saved.id, 'mp4', 1)).toEqual(legacyMp4);
      expect(await videos.readFile(owner, saved.id, 'mp4', 2)).toEqual(previousMp4);
      expect(await videos.readFile(stranger, saved.id, 'mp4')).toBeNull();
      await videos.enqueueVideo(owner, saved.id);
      expect(await client.job.count({ where: { workspaceId: workspace.id } })).toBe(1);
      await client.workspaceMembership.update({
        where: { id: membership.id },
        data: { status: 'REVOKED' },
      });
      expect(await videos.readFile(owner, saved.id, 'mp4')).toBeNull();
      await expect(
        saveImportedBrowserMaterial(client, actor, 'mobile', material),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    } finally {
      await client.job.deleteMany({ where: { workspaceId: workspace.id } });
      await client.workspace.delete({ where: { id: workspace.id } });
      await client.user.deleteMany({ where: { id: { in: [member.id, other.id] } } });
    }
  });

  it('persists owner trouble feedback, serializes concurrent replays and separates service, user, Bunshin and package', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Synthetic feedback owner' });
    const other = await accounts.execute({ displayName: 'Synthetic feedback other' });
    const group = await client.group.create({
      data: { workspaceId: owner.workspace.id, name: 'Synthetic feedback service' },
    });
    const siblingGroup = await client.group.create({
      data: { workspaceId: owner.workspace.id, name: 'Synthetic feedback sibling' },
    });
    await client.serviceConfiguration.create({
      data: {
        workspaceId: owner.workspace.id,
        groupId: group.id,
        slug: `feedback-${randomUUID()}`,
        displayName: 'Synthetic',
        description: 'Synthetic',
        operatorName: 'Synthetic',
        createdByUserId: owner.user.id,
        updatedByUserId: owner.user.id,
      },
    });
    const membership = await client.groupMembership.create({
      data: {
        workspaceId: owner.workspace.id,
        groupId: group.id,
        userId: owner.user.id,
        status: 'ACTIVE',
        consentedAt: new Date(),
      },
    });
    const create = (ownerUserId: string) =>
      client.bunshin.create({
        data: {
          workspaceId: owner.workspace.id,
          groupId: group.id,
          ownerUserId,
          name: 'Synthetic feedback',
          slug: `feedback-${randomUUID()}`,
          type: 'COPY',
          objectiveSummary: 'O',
          audienceSummary: 'A',
          personalitySummary: 'P',
          capabilityAssignments: {
            create: {
              workspaceId: owner.workspace.id,
              capabilityType: 'SOCIAL',
              assignedByUserId: owner.user.id,
            },
          },
        },
      });
    const bunshin = await create(owner.user.id);
    const sibling = await create(owner.user.id);
    const otherBunshin = await create(other.user.id);
    const input = {
      workspaceId: owner.workspace.id,
      serviceId: group.id,
      bunshinId: bunshin.id,
      actorUserId: owner.user.id,
      submissionKey: randomUUID(),
      packageKey: 'SOCIAL' as const,
      category: 'OPERATION' as const,
      surface: 'TODAY' as const,
      impact: 'BLOCKED' as const,
    };
    const repository = new PrismaImprovementFeedbackRepository(client);
    const [first, second] = await Promise.all([
      repository.record(input),
      new PrismaImprovementFeedbackRepository(client).record(input),
    ]);
    expect(first).toEqual(second);
    expect(await client.improvementFeedback.count({ where: { bunshinId: bunshin.id } })).toBe(1);
    // Read authorization is independent of the existing owner-only write contract.
    const readerMembership = await client.groupMembership.create({
      data: {
        workspaceId: owner.workspace.id,
        groupId: group.id,
        userId: other.user.id,
        status: 'ACTIVE',
        consentedAt: new Date(),
        serviceRole: 'SERVICE_ADMIN',
      },
    });
    const observationScope = {
      workspaceId: owner.workspace.id,
      serviceId: group.id,
      tenantRef: owner.workspace.id,
      packageKey: 'SOCIAL',
      adapterKey: 'TROUBLE_FEEDBACK',
      environment: 'DEVELOPMENT' as const,
    };
    const readRequest = {
      actorUserId: other.user.id,
      scope: observationScope,
      fromInclusive: new Date(first.createdAt),
      toExclusive: new Date(first.createdAt.getTime() + 60_000),
      subject: null,
      limit: 100,
    };
    const reader = new PrismaImprovementFeedbackObservationAdapter(client, observationScope);
    expect(await reader.summarize(readRequest)).toMatchObject({
      reports: 1,
      distinctReporters: 1,
      troubleIncidenceRate: null,
      resolutionRate: null,
      populationCoverage: 'UNKNOWN',
    });
    const observed = await reader.readObservations(readRequest);
    expect((await reader.reviewEvidence(readRequest)).buckets[0]).toMatchObject({
      reviewDecision: 'HELD',
      reports: 1,
      classification: 'UNKNOWN',
      sourceRefs: [{ id: first.id }],
    });
    expect(observed.observations[0]).toMatchObject({
      category: 'UNKNOWN',
      status: 'REPORTED',
      source: { kind: 'IMPROVEMENT_FEEDBACK', id: first.id },
      userRef: owner.user.id,
      bunshinRef: bunshin.id,
    });
    expect(JSON.stringify(observed)).not.toContain(input.submissionKey);
    expect(
      (
        await reader.summarize({
          ...readRequest,
          toExclusive: new Date(first.createdAt),
          fromInclusive: new Date(first.createdAt.getTime() - 60_000),
        })
      ).reports,
    ).toBe(0);
    expect(
      (
        await reader.summarize({
          ...readRequest,
          subject: { userRef: owner.user.id, bunshinRef: sibling.id },
        })
      ).reports,
    ).toBe(0);
    await expect(
      reader.readObservations({ ...readRequest, actorUserId: owner.user.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      reader.readObservations({
        ...readRequest,
        scope: { ...observationScope, serviceId: siblingGroup.id },
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await client.groupMembership.update({
      where: { id: readerMembership.id },
      data: { serviceRole: 'CONTENT_EDITOR' },
    });
    await expect(reader.readObservations(readRequest)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await client.groupMembership.update({
      where: { id: readerMembership.id },
      data: { serviceRole: 'SERVICE_ADMIN' },
    });
    await expect(repository.record({ ...input, impact: 'DIFFICULT' })).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    await expect(repository.record({ ...input, bunshinId: sibling.id })).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    for (const changed of [
      { actorUserId: other.user.id },
      { bunshinId: otherBunshin.id },
      { serviceId: siblingGroup.id },
      { workspaceId: other.workspace.id },
    ]) {
      await expect(repository.record({ ...input, ...changed })).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    }
    expect(() => repository.record({ ...input, packageKey: 'TRAINING' as never })).toThrow(
      'invalid improvement feedback',
    );
    await client.bunshinCapabilityAssignment.updateMany({
      where: { bunshinId: bunshin.id },
      data: { status: 'SUSPENDED' },
    });
    await expect(repository.record(input)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await reader.summarize(readRequest)).reports).toBe(1);
    await client.bunshinCapabilityAssignment.updateMany({
      where: { bunshinId: bunshin.id },
      data: { status: 'ACTIVE' },
    });
    await client.groupMembership.update({
      where: { id: membership.id },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
    await expect(repository.record(input)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await reader.summarize(readRequest)).reports).toBe(1);
    await client.groupMembership.update({
      where: { id: membership.id },
      data: { status: 'ACTIVE', revokedAt: null },
    });
    await client.improvementFeedback.createMany({
      data: Array.from({ length: 9 }, () => ({
        ...input,
        id: randomUUID(),
        submissionKey: randomUUID(),
      })),
    });
    await expect(
      repository.record({ ...input, submissionKey: randomUUID() }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await repository.record(input)).toEqual(first);
    expect((await reader.summarize({ ...readRequest, limit: 2 })).coverage).toEqual({
      completeness: 'PARTIAL',
      missingCount: null,
      truncated: true,
    });
    await repository.record({
      ...input,
      actorUserId: other.user.id,
      bunshinId: otherBunshin.id,
      submissionKey: randomUUID(),
    });
    const evidence = await reader.reviewEvidence(readRequest);
    expect(evidence).toMatchObject({
      reports: 11,
      distinctReporters: 2,
      buckets: [
        {
          reviewDecision: 'REVIEW_REQUIRED',
          reports: 11,
          distinctReporters: 2,
          classification: 'UNKNOWN',
        },
      ],
    });
    expect((await reader.reviewEvidence(readRequest)).evidenceRevision).toBe(
      evidence.evidenceRevision,
    );
    expect((await reader.reviewEvidence({ ...readRequest, limit: 2 })).buckets[0]).toMatchObject({
      reviewDecision: 'HELD',
      holdReasons: expect.arrayContaining(['READ_INCOMPLETE']),
    });
    await client.bunshin.update({ where: { id: bunshin.id }, data: { groupId: siblingGroup.id } });
    await expect(reader.readObservations(readRequest)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    await client.bunshin.update({ where: { id: bunshin.id }, data: { groupId: group.id } });
    await client.groupMembership.update({
      where: { id: readerMembership.id },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
    await expect(reader.readObservations(readRequest)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(reader.reviewEvidence(readRequest)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      client.improvementFeedback.create({
        data: { ...input, submissionKey: randomUUID(), category: 'RAW_PRIVATE_TEXT' },
      }),
    ).rejects.toThrow();
    await client.bunshinCapabilityAssignment.deleteMany({ where: { bunshinId: bunshin.id } });
    await client.bunshin.delete({ where: { id: bunshin.id } });
    expect(await client.improvementFeedback.count({ where: { bunshinId: bunshin.id } })).toBe(0);
  });

  it('persists Photo First claim and stage references, blocks cross-owner links and retains costs on provenance deletion', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Provenance owner' });
    const other = await accounts.execute({ displayName: 'Provenance other' });
    const bunshin = await new PrismaBunshinRepository(client).create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Synthetic provenance',
      slug: `provenance-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'O',
      audienceSummary: 'A',
      personalitySummary: 'P',
    });
    const mission = await client.dailyMission.create({
      data: {
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        missionDate: new Date('2026-10-03Z'),
        format: 'TEXT',
        estimatedMinutes: 5,
        topic: 'Synthetic',
        angle: 'Synthetic',
        reason: 'Synthetic',
      },
    });
    const scope = {
      workspaceId: owner.workspace.id,
      bunshinId: bunshin.id,
      actorUserId: owner.user.id,
      dailyMissionId: mission.id,
    };
    const variants = new PrismaMissionContentVariantRepository(client);
    const claim = await variants.claim({
      ...scope,
      idempotencyKey: randomUUID(),
      initiatingSource: 'PHOTO_FIRST',
    });
    if (!claim) throw new Error('synthetic generation missing');
    expect(claim.generation.initiatingSource).toBe('PHOTO_FIRST');
    const usage = {
      ...scope,
      taskType: 'PHOTO_FIRST_ANALYSIS',
      provider: 'fake',
      model: 'fake-model',
      promptVersion: 'fake-v1',
      status: 'SUCCESS' as const,
      inputTokens: null,
      outputTokens: null,
      latencyMs: 1,
      idempotencyKey: randomUUID(),
      estimatedCostUsdMicros: 250,
      contentVariantGenerationId: claim.generation.id,
    };
    const events = new PrismaAiUsageEventRepository(client);
    await events.record(usage);
    await events.record(usage);
    const sibling = await new PrismaBunshinRepository(client).create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Sibling provenance',
      slug: `provenance-sibling-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'O',
      audienceSummary: 'A',
      personalitySummary: 'P',
    });
    await expect(
      events.record({ ...usage, bunshinId: sibling.id, idempotencyKey: randomUUID() }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(
      await client.aiUsageEvent.count({
        where: { contentVariantGenerationId: claim.generation.id },
      }),
    ).toBe(1);
    await client.workspaceMembership.create({
      data: {
        workspaceId: owner.workspace.id,
        userId: other.user.id,
        role: 'MEMBER',
        status: 'ACTIVE',
      },
    });
    await expect(
      events.record({ ...usage, actorUserId: other.user.id, idempotencyKey: randomUUID() }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      events.record({
        ...usage,
        workspaceId: other.workspace.id,
        actorUserId: other.user.id,
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await variants.fail({
      ...scope,
      generationId: claim.generation.id,
      errorCategory: 'SYNTHETIC_FAILURE',
      qualityAudit: { verdict: null, score: null, issueCodes: [], repairCount: 0 },
    });
    // The existing personal-workspace admin claim must remain observable, without granting Service access.
    await client.workspaceMembership.updateMany({
      where: { workspaceId: owner.workspace.id, userId: other.user.id },
      data: { role: 'ADMIN' },
    });
    const adminClaim = await variants.claim({
      ...scope,
      actorUserId: other.user.id,
      idempotencyKey: randomUUID(),
      initiatingSource: 'STANDARD',
    });
    if (!adminClaim) throw new Error('synthetic admin generation missing');
    const adminUsage = {
      ...usage,
      actorUserId: other.user.id,
      contentVariantGenerationId: adminClaim.generation.id,
      idempotencyKey: randomUUID(),
      taskType: 'MISSION_CONTENT_VARIANT',
    };
    await events.record(adminUsage);
    expect(
      await client.aiUsageEvent.count({
        where: { contentVariantGenerationId: adminClaim.generation.id },
      }),
    ).toBe(1);
    const service = await client.group.create({
      data: { workspaceId: owner.workspace.id, name: 'Synthetic provenance service' },
    });
    await client.bunshin.update({ where: { id: bunshin.id }, data: { groupId: service.id } });
    await expect(
      events.record({ ...adminUsage, idempotencyKey: randomUUID() }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await client.bunshin.update({ where: { id: bunshin.id }, data: { groupId: null } });
    await client.missionContentVariantGeneration.delete({
      where: { id: adminClaim.generation.id },
    });
    const persisted = await client.missionContentVariantGeneration.findUniqueOrThrow({
      where: { id: claim.generation.id },
      include: { aiUsageEvents: true },
    });
    expect(persisted).toMatchObject({
      status: 'FAILED',
      initiatingSource: 'PHOTO_FIRST',
      qualityVerdict: null,
    });
    expect(persisted.aiUsageEvents[0]?.estimatedCostUsdMicros).toBe(250n);
    await client.missionContentVariantGeneration.delete({ where: { id: claim.generation.id } });
    expect(
      await client.aiUsageEvent.findUniqueOrThrow({
        where: { id: persisted.aiUsageEvents[0]!.id },
      }),
    ).toMatchObject({ contentVariantGenerationId: null, estimatedCostUsdMicros: 250n });
    await expect(
      client.missionContentVariantGeneration.create({
        data: { ...scope, idempotencyKey: randomUUID(), initiatingSource: 'INVALID' },
      }),
    ).rejects.toThrow();
  });

  it('expires unpurchased training once with scoped evaluation stop and retention recording', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Expiry owner' });
    const other = await accounts.execute({ displayName: 'Expiry other workspace' });
    const at = new Date();
    const endsAt = new Date(at.getTime() - 1000);
    const setup = async (account: typeof owner) => {
      const group = await client.group.create({
        data: { workspaceId: account.workspace.id, name: `Expiry fixture ${randomUUID()}` },
      });
      const scope = { workspaceId: account.workspace.id, groupId: group.id };
      const template = await client.programTemplate.create({
        data: {
          workspaceId: scope.workspaceId,
          ownerGroupId: group.id,
          name: 'Expiry',
          description: 'Fixture',
          category: 'TRAINING',
          targetAudience: 'Participants',
          createdByUserId: account.user.id,
        },
      });
      const version = await client.programTemplateVersion.create({
        data: {
          workspaceId: scope.workspaceId,
          programTemplateId: template.id,
          version: 1,
          definition: {},
          createdByUserId: account.user.id,
        },
      });
      const program = await client.serviceProgram.create({
        data: {
          ...scope,
          programTemplateVersionId: version.id,
          displayName: 'Expiry',
          description: 'Fixture',
          status: 'ACTIVE',
          settings: { moduleKey: 'AI_TRAINING_V1' },
          createdByUserId: account.user.id,
        },
      });
      const offering = await client.programOffering.create({
        data: {
          ...scope,
          serviceProgramId: program.id,
          version: 1,
          seller: 'SERVICE',
          priceOwner: 'SERVICE',
          paymentOwner: 'SERVICE',
          apiCostOwner: 'SERVICE',
          supportOwner: 'SERVICE',
          contentOwner: 'SERVICE',
          characterOwner: 'SERVICE',
          termsSnapshot: {},
          createdByUserId: account.user.id,
        },
      });
      return { scope, program, offering, version, operatorUserId: account.user.id };
    };
    const a = await setup(owner);
    const b = await setup(owner);
    const c = await setup(other);
    const makeEnrollment = async (
      fixture: typeof a,
      userId: string,
      options: {
        status?: 'ACTIVE' | 'INVITED' | 'CANCELLED';
        endsAt?: Date | null;
        startsAt?: Date | null;
      } = {},
    ) => {
      const membership = await client.groupMembership.upsert({
        where: { groupId_userId: { groupId: fixture.scope.groupId, userId } },
        create: {
          ...fixture.scope,
          userId,
          role: 'PARTICIPANT',
          serviceRole: 'PARTICIPANT',
          status: 'ACTIVE',
          consentedAt: at,
        },
        update: {},
      });
      const enrollment = await client.programEnrollment.create({
        data: {
          ...fixture.scope,
          groupMembershipId: membership.id,
          serviceProgramId: fixture.program.id,
          programOfferingId: fixture.offering.id,
          status: options.status ?? 'ACTIVE',
          supportMode: 'GUIDED',
          goalSnapshot: {},
          offeringSnapshot: { retained: true },
          invitedByUserId: fixture.operatorUserId,
          startsAt:
            options.startsAt === undefined ? new Date(at.getTime() - 86400000) : options.startsAt,
          endsAt: options.endsAt === undefined ? endsAt : options.endsAt,
        },
      });
      return { enrollment, membership, userId };
    };
    const expired = await makeEnrollment(a, owner.user.id);
    const manualUser = await accounts.execute({ displayName: 'Expiry manual' });
    const manual = await makeEnrollment(a, manualUser.user.id);
    await client.groupMembership.update({
      where: { id: manual.membership.id },
      data: { status: 'REVOKED', revokedAt: at },
    });
    const newParticipant = async (name: string) =>
      (await accounts.execute({ displayName: name })).user.id;
    const future = await makeEnrollment(a, await newParticipant('Expiry future'), {
      endsAt: new Date(at.getTime() + 86400000),
    });
    const noEnd = await makeEnrollment(a, await newParticipant('Expiry no end'), { endsAt: null });
    const invited = await makeEnrollment(a, await newParticipant('Expiry invited'), {
      status: 'INVITED',
    });
    const cancelled = await makeEnrollment(a, await newParticipant('Expiry cancelled'), {
      status: 'CANCELLED',
    });
    const noStart = await makeEnrollment(a, await newParticipant('Expiry no start'), {
      startsAt: null,
    });
    const paid = await makeEnrollment(a, await newParticipant('Expiry paid'));
    const sideService = await makeEnrollment(b, owner.user.id);
    const sideWorkspace = await makeEnrollment(c, other.user.id);
    const otherModuleProgram = await client.serviceProgram.create({
      data: {
        ...a.scope,
        programTemplateVersionId: a.version.id,
        displayName: 'Other module',
        description: 'Fixture',
        status: 'ACTIVE',
        settings: { moduleKey: 'OTHER' },
        createdByUserId: owner.user.id,
      },
    });
    const otherOffering = await client.programOffering.create({
      data: {
        ...a.scope,
        serviceProgramId: otherModuleProgram.id,
        version: 1,
        seller: 'SERVICE',
        priceOwner: 'SERVICE',
        paymentOwner: 'SERVICE',
        apiCostOwner: 'SERVICE',
        supportOwner: 'SERVICE',
        contentOwner: 'SERVICE',
        characterOwner: 'SERVICE',
        termsSnapshot: {},
        createdByUserId: owner.user.id,
      },
    });
    const otherModule = await makeEnrollment(
      { ...a, program: otherModuleProgram, offering: otherOffering },
      owner.user.id,
    );
    const configuration = await client.organizationPaymentConfiguration.create({
      data: {
        workspaceId: a.scope.workspaceId,
        environment: 'DEVELOPMENT',
        encryptedSecretKey: 'fixture-only',
        secretKeyMask: 'fixture',
        updatedByUserId: owner.user.id,
      },
    });
    const purchase = await client.programPurchase.create({
      data: {
        ...a.scope,
        buyerUserId: paid.userId,
        groupMembershipId: paid.membership.id,
        programOfferingId: a.offering.id,
        paymentConfigurationId: configuration.id,
        status: 'PAID',
        amountYen: 100,
        paidAt: at,
        paidEnrollmentId: paid.enrollment.id,
        idempotencyKey: randomUUID(),
        metadata: {},
      },
    });
    try {
      const personal = {
        ...a.scope,
        programEnrollmentId: expired.enrollment.id,
        userId: owner.user.id,
      };
      const assignment = await client.programMissionAssignment.create({
        data: {
          ...a.scope,
          programEnrollmentId: expired.enrollment.id,
          programTemplateVersionId: a.version.id,
          sequence: 1,
          routeKey: 'PERSONALIZED',
          phaseKey: 'FOUNDATION',
          missionDefinitionKey: 'AI_BASIC',
          displaySnapshot: {},
          ruleVersion: 'TEST_V1',
          presentedAt: at,
        },
      });
      const answer = await client.trainingMissionAnswer.create({
        data: {
          ...personal,
          missionAssignmentId: assignment.id,
          answer: 'Retain answer',
          evaluationStatus: 'PENDING',
        },
      });
      const toolkit = await client.trainingToolkitItem.create({
        data: {
          ...personal,
          missionAssignmentId: assignment.id,
          trainingMissionAnswerId: answer.id,
          missionDefinitionKey: 'AI_BASIC',
          title: 'Retain toolkit',
          contentSnapshot: 'Retain toolkit content',
        },
      });
      const profile = await client.trainingParticipantProfile.create({
        data: {
          ...personal,
          groupMembershipId: expired.membership.id,
          role: 'OFFICE',
          aiLevel: 'BEGINNER',
          workContext: { description: 'Retain work' },
          skillScores: { promptStructure: 50 },
          updatedByUserId: owner.user.id,
        },
      });
      const jobData = {
        environment: 'DEVELOPMENT' as const,
        workspaceId: a.scope.workspaceId,
        requestedBy: owner.user.id,
        jobType: 'TRAINING_ANSWER_EVALUATE' as const,
        payloadReference: `training-evaluation:${a.scope.groupId}:${expired.enrollment.id}:${answer.id}:${owner.user.id}`,
        idempotencyKey: randomUUID(),
        correlationId: randomUUID(),
      };
      const job = await client.job.create({ data: jobData });
      const unrelatedJob = await client.job.create({
        data: {
          ...jobData,
          payloadReference: `training-evaluation:${a.scope.groupId}:${future.enrollment.id}:${randomUUID()}:${owner.user.id}`,
          idempotencyKey: randomUUID(),
          correlationId: randomUUID(),
        },
      });
      expect(
        await previewUnpurchasedTrainingEnrollmentExpiry(client, { ...a.scope, now: at }),
      ).toMatchObject({
        eligible: 2,
        batchLimit: 100,
        requiredBatches: 1,
        hasMore: false,
        cutoffAt: at.toISOString(),
      });
      expect(
        await expireUnpurchasedTrainingEnrollments(client, {
          ...a.scope,
          workspaceId: c.scope.workspaceId,
          now: at,
        }),
      ).toMatchObject({ expired: 0 });
      const results = await Promise.all([
        expireUnpurchasedTrainingEnrollments(client, { ...a.scope, now: at }),
        expireUnpurchasedTrainingEnrollments(client, { ...a.scope, now: at }),
      ]);
      expect(results.reduce((sum, result) => sum + result.expired, 0)).toBe(2);
      expect(
        await client.programEnrollment.findUnique({ where: { id: expired.enrollment.id } }),
      ).toMatchObject({ status: 'EXPIRED', endsAt, offeringSnapshot: { retained: true } });
      expect(
        await client.programEnrollment.findUnique({ where: { id: manual.enrollment.id } }),
      ).toMatchObject({ status: 'EXPIRED' });
      expect(
        await client.trainingDataRetentionState.findUnique({
          where: { programEnrollmentId: expired.enrollment.id },
        }),
      ).toMatchObject({ endedAt: endsAt });
      expect(
        await client.trainingMissionAnswer.findUnique({ where: { id: answer.id } }),
      ).toMatchObject({ answer: 'Retain answer', evaluationStatus: 'FAILED' });
      expect(await client.job.findUnique({ where: { id: job.id } })).toMatchObject({
        status: 'CANCELLED',
        leaseOwner: null,
        leaseExpiresAt: null,
        nextRetryAt: null,
      });
      expect(await client.job.findUnique({ where: { id: unrelatedJob.id } })).toMatchObject({
        status: 'PENDING',
      });
      expect(
        await client.trainingToolkitItem.findUnique({ where: { id: toolkit.id } }),
      ).toMatchObject({ contentSnapshot: 'Retain toolkit content' });
      expect(
        await client.trainingParticipantProfile.findUnique({ where: { id: profile.id } }),
      ).toMatchObject({
        workContext: { description: 'Retain work' },
        skillScores: { promptStructure: 50 },
      });
      for (const held of [
        future,
        noEnd,
        invited,
        cancelled,
        noStart,
        paid,
        sideService,
        sideWorkspace,
        otherModule,
      ]) {
        expect(
          await client.programEnrollment.findUnique({ where: { id: held.enrollment.id } }),
        ).toMatchObject({ status: held.enrollment.status });
        expect(
          await client.trainingDataRetentionState.count({
            where: { programEnrollmentId: held.enrollment.id },
          }),
        ).toBe(0);
      }
      const auditWhere = { ...a.scope, eventType: 'TRAINING_ENROLLMENT_EXPIRED' };
      expect(await client.programActionEvent.count({ where: auditWhere })).toBe(2);
      expect(
        await expireUnpurchasedTrainingEnrollments(client, { ...a.scope, now: at }),
      ).toMatchObject({ candidates: 0, expired: 0 });
      expect(await client.programActionEvent.count({ where: auditWhere })).toBe(2);
      // A late worker cannot publish an evaluation after the ending transaction.
      expect(
        await client.trainingMissionAnswer.updateMany({
          where: { ...personal, id: answer.id, evaluationStatus: 'PENDING' },
          data: { evaluationStatus: 'READY' },
        }),
      ).toMatchObject({ count: 0 });
      await client.platformAdmin.create({
        data: { userId: owner.user.id, role: 'SUPER_ADMIN', status: 'ACTIVE' },
      });
      const retention = new PrismaTrainingRetentionExecutionRepository(client);
      const retentionInput = {
        ...a.scope,
        programEnrollmentId: expired.enrollment.id,
        operatorUserId: owner.user.id,
        now: new Date(at.getTime() + 370 * 86400000),
      };
      const retentionPreview = await retention.preview(retentionInput);
      if (retentionPreview.outcome !== 'PREVIEW') throw new Error('retention preview expected');
      expect(retentionPreview.preview.counts.activities).toBe(0);
      expect(
        await retention.execute({ ...retentionInput, revision: retentionPreview.preview.revision }),
      ).toMatchObject({ outcome: 'APPLIED' });
      expect(await client.programActionEvent.count({ where: auditWhere })).toBe(2);
      const expiryAudit = await client.programActionEvent.findFirstOrThrow({
        where: { ...auditWhere, programEnrollmentId: expired.enrollment.id },
      });
      expect(expiryAudit).toMatchObject({
        actorUserId: null,
        metadata: {
          source: 'SYSTEM',
          reasonCode: 'ENROLLMENT_PERIOD_ENDED',
          endsAt: endsAt.toISOString(),
        },
      });
      const deletion = new PrismaTrainingPersonalDataDeletionRepository(client);
      const deletionInput = {
        ...a.scope,
        programEnrollmentId: expired.enrollment.id,
        actorUserId: owner.user.id,
        target: { kind: 'ALL' as const },
      };
      const deletionPreview = await deletion.preview(deletionInput);
      if (deletionPreview.outcome !== 'PREVIEW')
        throw new Error('personal deletion preview expected');
      expect(deletionPreview.preview.counts.activities).toBe(0);
      expect(
        await deletion.delete({
          ...deletionInput,
          revision: deletionPreview.preview.revision,
          now: retentionInput.now,
        }),
      ).toMatchObject({ outcome: 'DELETED' });
      expect(await client.programActionEvent.count({ where: auditWhere })).toBe(2);
    } finally {
      await client.programPurchase.delete({ where: { id: purchase.id } });
      await client.organizationPaymentConfiguration.delete({ where: { id: configuration.id } });
    }
  });

  it('deduplicates fortune jobs and rejects foreign, revoked and superseded generation leases', async () => {
    const owner = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Fortune async owner' });
    const other = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Fortune async other' });
    const base = { workspaceId: owner.workspace.id };
    const group = await client.group.create({
      data: { ...base, name: `Fortune async ${randomUUID()}` },
    });
    const membership = await client.groupMembership.create({
      data: {
        ...base,
        groupId: group.id,
        userId: owner.user.id,
        role: 'PARTICIPANT',
        serviceRole: 'PARTICIPANT',
        status: 'ACTIVE',
        consentedAt: new Date(),
      },
    });
    const configuration = await client.serviceConfiguration.create({
      data: {
        ...base,
        groupId: group.id,
        slug: `fortune-async-${randomUUID()}`,
        displayName: 'Fortune async',
        description: 'Fixture',
        operatorName: 'Test',
        createdByUserId: owner.user.id,
        updatedByUserId: owner.user.id,
      },
    });
    const bunshin = await client.bunshin.create({
      data: {
        ...base,
        groupId: group.id,
        ownerUserId: owner.user.id,
        name: 'Fortune async',
        slug: `fortune-${randomUUID()}`,
        status: 'ACTIVE',
        type: 'COPY',
        objectiveSummary: 'Daily guidance',
        audienceSummary: 'Owner',
        personalitySummary: 'Helpful',
      },
    });
    await client.bunshinCapabilityAssignment.create({
      data: {
        ...base,
        bunshinId: bunshin.id,
        capabilityType: 'FORTUNE',
        assignedByUserId: owner.user.id,
      },
    });
    const setting = await client.fortuneServiceSetting.create({
      data: {
        ...base,
        groupId: group.id,
        configurationId: configuration.id,
        bunshinId: bunshin.id,
        enabled: true,
        aiEnabled: true,
      },
    });
    const participant = await client.fortuneParticipant.create({
      data: {
        ...base,
        groupId: group.id,
        serviceSettingId: setting.id,
        groupMembershipId: membership.id,
        userId: owner.user.id,
        ageConfirmedAt: new Date(),
      },
    });
    const reading = await client.fortuneReading.create({
      data: {
        ...base,
        groupId: group.id,
        serviceSettingId: setting.id,
        participantId: participant.id,
        memberUserId: owner.user.id,
        localDate: new Date('2026-09-29T00:00:00Z'),
        theme: 'WORK',
        cardCode: 'THE_FOOL',
        orientation: 'UPRIGHT',
        status: 'READY_BASIC',
        readingText: 'Approved basic result',
        actionStep: 'Small action',
      },
    });
    const queue = new PrismaFortuneGenerationQueue(client, 'DEVELOPMENT');
    const repository = new PrismaFortuneRepository(client);
    const input = {
      serviceSlug: configuration.slug,
      actorUserId: owner.user.id,
      readingId: reading.id,
    };
    try {
      await expect(queue.enqueue({ ...input, actorUserId: other.user.id })).resolves.toBeNull();
      // Every concurrent request must fulfill, not merely leave one persisted job.
      const enqueued = await Promise.all(Array.from({ length: 8 }, () => queue.enqueue(input)));
      expect(enqueued).toHaveLength(8);
      const jobs = await client.job.findMany({
        where: { workspaceId: base.workspaceId, jobType: 'FORTUNE_READING_GENERATE' },
      });
      expect(jobs).toHaveLength(1);
      const job = jobs[0]!;
      expect(job.maxAttempts).toBe(3);
      expect(job.payloadReference).toBe(`fortune-generation:${setting.id}:${reading.id}`);
      const lease = {
        ...base,
        bunshinId: bunshin.id,
        serviceSettingId: setting.id,
        jobId: job.id,
        workerId: 'fortune-worker-a',
        attemptCount: 1,
      };
      await client.job.update({
        where: { id: job.id },
        data: {
          status: 'LEASED',
          leaseOwner: lease.workerId,
          leaseExpiresAt: new Date(Date.now() + 300_000),
          attemptCount: 1,
        },
      });
      const claim = await repository.claimAiGeneration({ ...input, jobLease: lease });
      expect(claim?.generationRevision).toBeInstanceOf(Date);
      if (!claim?.generationRevision) throw new Error('fortune claim missing');
      const current = { ...input, jobLease: lease, generationRevision: claim.generationRevision };
      await expect(verifyFortuneGenerationJob(client, current)).resolves.toBe(true);
      await expect(
        repository.claimAiGeneration({
          ...input,
          jobLease: { ...lease, workspaceId: other.workspace.id },
        }),
      ).resolves.toBeNull();
      await expect(
        repository.claimAiGeneration({
          ...input,
          jobLease: { ...lease, serviceSettingId: randomUUID() },
        }),
      ).resolves.toBeNull();
      await client.groupMembership.update({
        where: { id: membership.id },
        data: { status: 'REVOKED', revokedAt: new Date() },
      });
      await expect(verifyFortuneGenerationJob(client, current)).resolves.toBe(false);
      await client.groupMembership.update({
        where: { id: membership.id },
        data: { status: 'ACTIVE', revokedAt: null },
      });
      const output = {
        body: 'Validated AI result',
        actionStep: 'Another small action',
        model: 'mock',
        promptVersion: 'test-v1',
        inputTokens: 1,
        outputTokens: 2,
        latencyMs: 3,
      };
      await client.job.update({
        where: { id: job.id },
        data: { leaseOwner: 'fortune-worker-b', attemptCount: 2 },
      });
      await expect(repository.completeAiGeneration({ ...current, output })).resolves.toBeNull();
      const secondLease = { ...lease, workerId: 'fortune-worker-b', attemptCount: 2 };
      const secondClaim = await repository.claimAiGeneration({ ...input, jobLease: secondLease });
      if (!secondClaim?.generationRevision) throw new Error('second fortune claim missing');
      await client.fortuneReading.update({
        where: { id: reading.id },
        data: { status: 'DELETED', deletedAt: new Date() },
      });
      await expect(
        repository.completeAiGeneration({
          ...input,
          jobLease: secondLease,
          generationRevision: secondClaim.generationRevision,
          output,
        }),
      ).resolves.toBeNull();
      await client.fortuneReading.update({
        where: { id: reading.id },
        data: {
          status: 'GENERATING',
          deletedAt: null,
          updatedAt: new Date(Date.now() - 20 * 60_000),
        },
      });
      await recoverStaleFortuneReadings(client, new Date());
      expect(
        (await client.fortuneReading.findUniqueOrThrow({ where: { id: reading.id } })).status,
      ).toBe('GENERATING');
      await client.job.update({
        where: { id: job.id },
        data: { status: 'DEAD', leaseOwner: null, leaseExpiresAt: null },
      });
      await recoverStaleFortuneReadings(client, new Date());
      expect(
        (await client.fortuneReading.findUniqueOrThrow({ where: { id: reading.id } })).status,
      ).toBe('READY_BASIC');
      await expect(queue.enqueue(input)).resolves.toMatchObject({ status: 'READY_BASIC' });
      expect(await client.job.count({ where: { id: job.id } })).toBe(1);

      const profiles = new PrismaFortunePersonalProfileRepository(client);
      const profile = {
        consented: true,
        interest: '仕事',
        question: '今の働き方を考えたい',
        style: 'DIRECT',
      } as const;
      await expect(profiles.update({ ...input, profile })).resolves.toBe(false);
      await client.fortuneServiceSetting.update({
        where: { id: setting.id },
        data: { personalProfileEnabled: true, reflectionEnabled: true },
      });
      await expect(
        profiles.update({ ...input, actorUserId: other.user.id, profile }),
      ).resolves.toBe(false);
      await expect(profiles.update({ ...input, profile })).resolves.toBe(true);
      await expect(profiles.read(input)).resolves.toMatchObject({ profile });
      const intake = new PrismaFortuneIntakeRepository(client);
      const intakeInput = { ...input, theme: 'WORK', answered: [] } as const;
      await expect(intake.reserve(intakeInput)).resolves.toEqual({ kind: 'DONE' });
      await client.fortuneServiceSetting.update({
        where: { id: setting.id },
        data: { guidanceSettings: { intake: { enabled: true, questions: 3, calls: 2 } } },
      });
      const understanding = new PrismaFortuneUnderstandingRepository(client);
      const blankUnderstanding = await understanding.read(input);
      if (!blankUnderstanding?.profileRevision) throw new Error('understanding consent missing');
      const understandingInput = {
        ...input,
        revision: blankUnderstanding.revision,
        profileRevision: new Date(blankUnderstanding.profileRevision),
        items: [
          { field: 'VALUES', state: 'CONFIRMED', text: '生活を大切にする', source: 'ANSWER' },
        ] as const,
      };
      const saveUnderstanding = { ...understandingInput, items: [...understandingInput.items] };
      await expect(
        understanding.save({ ...saveUnderstanding, actorUserId: other.user.id }),
      ).resolves.toBe('UNAVAILABLE');
      await expect(
        understanding.read({ ...input, serviceSlug: 'foreign-fortune' }),
      ).resolves.toBeNull();
      const understandingWrites = await Promise.all([
        understanding.save(saveUnderstanding),
        understanding.save(saveUnderstanding),
      ]);
      expect(understandingWrites.sort()).toEqual(['CONFLICT', 'SAVED']);
      const stored = await understanding.read(input);
      expect(stored).toMatchObject({ items: saveUnderstanding.items, canSave: true });
      await expect(understanding.delete({ ...input, actorUserId: other.user.id })).resolves.toBe(
        false,
      );
      await expect(understanding.delete(input)).resolves.toBe(true);
      await expect(understanding.save(saveUnderstanding)).resolves.toBe('CONFLICT');
      const afterDeletion = await understanding.read(input);
      expect(afterDeletion?.items).toEqual([]);
      await expect(
        understanding.save({ ...saveUnderstanding, revision: afterDeletion?.revision ?? null }),
      ).resolves.toBe('SAVED');
      const future = new Date(Date.now() + 91 * 86_400_000);
      const expired = new PrismaFortuneUnderstandingRepository(client, () => future);
      await expect(expired.read(input)).resolves.toMatchObject({ items: [], canSave: false });
      expect(await purgeExpiredFortuneUnderstanding(client, future)).toBeGreaterThanOrEqual(1);
      const afterExpiry = await understanding.read(input);
      expect(afterExpiry?.items).toEqual([]);
      await expect(
        understanding.save({ ...saveUnderstanding, revision: afterExpiry?.revision ?? null }),
      ).resolves.toBe('SAVED');
      await expect(intake.reserve({ ...intakeInput, actorUserId: other.user.id })).resolves.toEqual(
        { kind: 'DONE' },
      );
      await expect(
        intake.reserve({ ...intakeInput, serviceSlug: 'foreign-fortune' }),
      ).resolves.toEqual({ kind: 'DONE' });
      const claims = await Promise.all([intake.reserve(intakeInput), intake.reserve(intakeInput)]);
      const firstIntake = claims.find((claim) => claim.kind === 'RESERVED');
      if (!firstIntake) throw new Error('intake claim missing');
      expect(claims.map(({ kind }) => kind).sort()).toEqual(['RESERVED', 'WAIT']);
      expect(firstIntake.profile).toMatchObject({ interest: '仕事' });
      await expect(
        intake.finish({
          ...firstIntake,
          ...input,
          actorUserId: other.user.id,
          key: 'VALUES',
        }),
      ).resolves.toEqual({ kind: 'DONE' });
      await expect(intake.finish({ ...firstIntake, ...input, key: 'VALUES' })).resolves.toEqual({
        kind: 'QUESTION',
        key: 'VALUES',
      });
      await expect(intake.reserve(intakeInput)).resolves.toEqual({
        kind: 'QUESTION',
        key: 'VALUES',
      });
      await expect(intake.reserve({ ...intakeInput, answered: ['GOAL'] })).resolves.toEqual({
        kind: 'DONE',
      });
      const second = await intake.reserve({ ...intakeInput, answered: ['VALUES'] });
      if (second.kind !== 'RESERVED') throw new Error('second intake claim missing');
      await expect(intake.finish({ ...second, ...input, key: 'GOAL' })).resolves.toEqual({
        kind: 'QUESTION',
        key: 'GOAL',
      });
      await expect(
        intake.reserve({ ...intakeInput, answered: ['VALUES', 'GOAL'] }),
      ).resolves.toEqual({ kind: 'DONE' });
      expect(
        await client.fortuneIntakeTurn.count({ where: { participantId: participant.id } }),
      ).toBe(2);
      const followUps = new PrismaFortuneFollowUpRepository(client);
      const question = '別の見方を教えてください';
      await expect(followUps.read({ ...input, actorUserId: other.user.id })).resolves.toBeNull();
      await expect(
        followUps.read({ ...input, serviceSlug: 'foreign-fortune' }),
      ).resolves.toBeNull();
      const requests = Array.from({ length: 3 }, () => ({
        ...input,
        requestId: randomUUID(),
        question,
      }));
      const reservations = await Promise.all(requests.map((request) => followUps.reserve(request)));
      expect(reservations.map(({ kind }) => kind).sort()).toEqual([
        'LIMIT',
        'RESERVED',
        'RESERVED',
      ]);
      for (const [index, reservation] of reservations.entries()) {
        if (reservation.kind !== 'RESERVED') continue;
        const request = requests[index]!;
        await expect(followUps.reserve(request)).resolves.toMatchObject({ kind: 'REPLAY' });
        await expect(
          followUps.complete({
            ...request,
            revision: reservation.claim.personalProfileRevision,
            output: { body: '別の見方があります。', actionStep: '考えを一つ書き出しましょう。' },
          }),
        ).resolves.toMatchObject({ remaining: 0 });
      }
      expect(await followUps.read(input)).toMatchObject({
        remaining: 0,
        turns: [{ status: 'READY' }, { status: 'READY' }],
      });
      const creditScope = {
        ...base,
        groupId: group.id,
        groupMembershipId: membership.id,
        userId: owner.user.id,
      };
      const quote = { ...input, requestId: randomUUID(), question, expectedCreditCost: 2 };
      await expect(followUps.reserve(quote)).resolves.toEqual({ kind: 'OFFER_CHANGED' });
      await client.fortuneServiceSetting.update({
        where: { id: setting.id },
        data: { followUpCreditEnabled: true, followUpCreditCost: 2, followUpCreditLimit: 2 },
      });
      const account = await client.serviceCreditAccount.create({
        data: { ...creditScope, availableCredits: 5 },
      });
      const before = new Date(Date.now() - 60_000);
      const expiredGrant = await client.serviceCreditLedger.create({
        data: {
          ...base,
          groupId: group.id,
          userId: owner.user.id,
          accountId: account.id,
          type: 'GRANT',
          amount: 3,
          balanceAfter: 3,
          sourceType: 'SYSTEM',
          expiresAt: new Date(before.getTime() + 1),
          createdAt: before,
          idempotencyKey: randomUUID(),
        },
      });
      const grant = await client.serviceCreditLedger.create({
        data: {
          ...base,
          groupId: group.id,
          userId: owner.user.id,
          accountId: account.id,
          type: 'GRANT',
          amount: 2,
          balanceAfter: 5,
          sourceType: 'REFERRAL',
          createdAt: new Date(before.getTime() + 2),
          idempotencyKey: randomUUID(),
        },
      });
      await expect(followUps.reserve({ ...quote, actorUserId: other.user.id })).resolves.toEqual({
        kind: 'UNAVAILABLE',
      });
      const secondReading = await client.fortuneReading.create({
        data: {
          ...base,
          groupId: group.id,
          serviceSettingId: setting.id,
          participantId: participant.id,
          memberUserId: owner.user.id,
          localDate: new Date(reading.localDate.getTime() - 3 * 86_400_000),
          theme: 'LOVE',
          cardCode: 'THE_FOOL',
          orientation: 'UPRIGHT',
          status: 'READY_BASIC',
          readingText: 'Approved',
          actionStep: 'Small step',
        },
      });
      await client.fortuneReadingFollowUp.createMany({
        data: [1, 2].map((turn) => ({
          readingId: secondReading.id,
          id: randomUUID(),
          turn,
          status: 'READY',
          question: 'Included',
          answer: 'Answer',
        })),
      });
      const held = await followUps.reserve(quote);
      if (held.kind !== 'RESERVED') throw new Error('exchange reservation missing');
      await expect(followUps.reserve(quote)).resolves.toMatchObject({ kind: 'REPLAY' });
      await expect(
        followUps.reserve({ ...quote, question: 'Different question' }),
      ).resolves.toEqual({ kind: 'REQUEST_CONFLICT' });
      await expect(followUps.read(input)).resolves.toMatchObject({ creditOffer: { available: 0 } });
      await expect(
        followUps.reserve({
          ...quote,
          readingId: secondReading.id,
          requestId: randomUUID(),
        }),
      ).resolves.toEqual({ kind: 'INSUFFICIENT_CREDIT' });
      await client.fortuneReading.delete({ where: { id: secondReading.id } });
      await expect(
        followUps.complete({
          ...quote,
          revision: held.claim.personalProfileRevision,
          output: null,
        }),
      ).resolves.toMatchObject({
        creditOffer: { available: 2 },
        turns: expect.arrayContaining([
          { status: 'FAILED', creditCost: 2, turn: 3, question, answer: null, actionStep: null },
        ]),
      });

      const stale = { ...quote, requestId: randomUUID() };
      const staleHold = await followUps.reserve(stale);
      if (staleHold.kind !== 'RESERVED') throw new Error('exchange reservation missing');
      await client.fortuneReadingFollowUp.updateMany({
        where: { readingId: reading.id, id: stale.requestId },
        data: { createdAt: new Date(Date.now() - 121_000) },
      });
      const answer = { body: '別の見方があります。', actionStep: '考えを一つ書き出しましょう。' };
      await expect(
        followUps.complete({
          ...stale,
          revision: staleHold.claim.personalProfileRevision,
          output: answer,
        }),
      ).resolves.toMatchObject({ creditOffer: { available: 2 } });
      const success = { ...quote, requestId: randomUUID() };
      const finalHold = await followUps.reserve(success);
      if (finalHold.kind !== 'RESERVED') throw new Error('exchange reservation missing');
      const complete = {
        ...success,
        revision: finalHold.claim.personalProfileRevision,
        output: answer,
      };
      await Promise.all([followUps.complete(complete), followUps.complete(complete)]);
      await expect(followUps.reserve(success)).resolves.toMatchObject({ kind: 'REPLAY' });
      await expect(followUps.reserve({ ...quote, requestId: randomUUID() })).resolves.toEqual({
        kind: 'INSUFFICIENT_CREDIT',
      });
      expect(
        await client.serviceCreditLedger.findMany({
          where: { accountId: account.id, type: 'CONSUME' },
          select: { amount: true, lotAllocations: true },
        }),
      ).toEqual([{ amount: -2, lotAllocations: { [grant.id]: 2 } }]);
      expect(
        await client.serviceCreditLedger.findUnique({ where: { id: expiredGrant.id } }),
      ).toMatchObject({ amount: 3 });
      await client.fortuneReadingFollowUp.updateMany({
        where: { readingId: reading.id, id: success.requestId },
        data: { status: 'ERASED', question: null, answer: null, actionStep: null },
      });
      await client.fortuneServiceSetting.update({
        where: { id: setting.id },
        data: { followUpCreditLimit: 1 },
      });
      await expect(followUps.reserve({ ...quote, requestId: randomUUID() })).resolves.toEqual({
        kind: 'LIMIT',
      });
      await client.fortuneReading.update({
        where: { id: reading.id },
        data: { localDate: new Date(Date.now() - 86_400_000) },
      });
      await expect(repository.savePersonalFit({ ...input, rating: 'VERY' })).resolves.toBe(false);
      await client.fortuneReading.update({
        where: { id: reading.id },
        data: { status: 'READY_AI' },
      });
      await expect(repository.savePersonalFit({ ...input, rating: 'VERY' })).resolves.toBe(false);
      await repository.markReadingViewed({ ...input, viewedAt: new Date() });
      await expect(
        repository.savePersonalFit({ ...input, actorUserId: other.user.id, rating: 'VERY' }),
      ).resolves.toBe(false);
      await expect(
        repository.savePersonalFit({ ...input, serviceSlug: 'foreign-fortune', rating: 'VERY' }),
      ).resolves.toBe(false);
      await expect(repository.savePersonalFit({ ...input, rating: 'VERY' })).resolves.toBe(true);
      await expect(repository.findReading(input)).resolves.toMatchObject({
        personalFitRating: 'VERY',
        feedbackRating: null,
      });
      await expect(repository.savePersonalFit({ ...input, rating: null })).resolves.toBe(true);
      expect(await repository.findReading(input)).not.toHaveProperty('personalFitRating');
      await expect(
        repository.saveReflection({ ...input, actorUserId: other.user.id, answer: 'NOT_TRIED' }),
      ).resolves.toBe(false);
      await expect(repository.saveReflection({ ...input, answer: 'TRIED_CHANGED' })).resolves.toBe(
        true,
      );
      await client.fortuneReading.create({
        data: {
          ...base,
          groupId: group.id,
          serviceSettingId: setting.id,
          participantId: participant.id,
          memberUserId: owner.user.id,
          localDate: new Date(Date.now() - 2 * 86_400_000),
          theme: 'LOVE',
          cardCode: 'THE_FOOL',
          orientation: 'UPRIGHT',
          status: 'READY_BASIC',
          readingText: 'Unrelated theme',
          actionStep: 'Unrelated action',
          reflectionAnswer: 'NOT_TRIED',
        },
      });
      const today = await client.fortuneReading.create({
        data: {
          ...base,
          groupId: group.id,
          serviceSettingId: setting.id,
          participantId: participant.id,
          memberUserId: owner.user.id,
          localDate: new Date(`${toJapanLocalDate(new Date())}T00:00:00Z`),
          theme: 'WORK',
          cardCode: 'THE_FOOL',
          orientation: 'UPRIGHT',
          status: 'READY_BASIC',
          readingText: 'Approved',
          actionStep: 'Action',
        },
      });
      const guided = { ...input, readingId: today.id };
      await expect(intake.reserve(intakeInput)).resolves.toEqual({ kind: 'DONE' });
      await purgeExpiredFortuneIntake(client, new Date(Date.now() + 86_400_000));
      expect(
        await client.fortuneIntakeTurn.count({ where: { participantId: participant.id } }),
      ).toBe(0);
      const anotherQuestion = { ...guided, requestId: randomUUID(), question };
      await client.fortuneServiceSetting.update({
        where: { id: setting.id },
        data: { guidanceSettings: { followUpLimit: 0 } },
      });
      await expect(followUps.reserve(anotherQuestion)).resolves.toMatchObject({ kind: 'LIMIT' });
      await client.fortuneServiceSetting.update({
        where: { id: setting.id },
        data: { guidanceSettings: { followUpLimit: 1 } },
      });
      await expect(followUps.reserve(anotherQuestion)).resolves.toMatchObject({ kind: 'RESERVED' });
      await expect(
        followUps.reserve({ ...anotherQuestion, requestId: randomUUID() }),
      ).resolves.toMatchObject({ kind: 'LIMIT' });
      const personalized = await repository.claimAiGeneration(guided);
      expect(personalized?.personalization).toMatchObject({
        participantProfile: { question: profile.question, style: 'DIRECT' },
        recentReadings: [{ id: reading.id, reflectionAnswer: 'TRIED_CHANGED' }],
      });
      if (!personalized?.personalProfileRevision)
        throw new Error('fortune profile revision missing');
      await client.fortuneServiceSetting.update({
        where: { id: setting.id },
        data: { guidanceSettings: { intake: { enabled: true }, deepReadingEnabled: true } },
      });
      const approved = '一歩進める前に足元を確かめる。';
      const cardCode = TAROT_DECK[0]!.code;
      await client.fortuneKnowledgeVersion.create({
        data: {
          serviceSettingId: setting.id,
          version: 1,
          status: 'APPROVED',
          approvedByUserId: owner.user.id,
          approvedAt: new Date(),
          promptVersion: 'standard-fixture',
          cardMeanings: {
            create: {
              cardCode,
              orientation: 'UPRIGHT',
              theme: 'WORK',
              safetyReviewed: true,
              title: '標準解釈',
              body: approved,
              actionStep: '考えていることを書き出す。',
            },
          },
        },
      });
      let randomCalls = 0;
      const deepService = new FortuneDailyReadingService(repository, {
        nextInt: () => {
          randomCalls++;
          return 0;
        },
      });
      const deepInput = {
        ...input,
        theme: 'WORK' as const,
        now: new Date(Date.now() - 4 * 86_400_000),
        reviewedUnderstanding: [
          { field: 'VALUES', source: 'ANSWER', state: 'CONFIRMED', text: '家族との時間' } as const,
        ],
      };
      const deepBasic = await deepService.draw(deepInput);
      expect(deepBasic).toMatchObject({
        cardCode,
        orientation: 'UPRIGHT',
        body: approved,
      });
      expect((await deepService.draw(deepInput)).id).toBe(deepBasic.id);
      expect(randomCalls).toBe(2);
      const deepTarget = { ...input, readingId: deepBasic.id };
      const deepClaim = await repository.claimAiGeneration(deepTarget);
      expect(deepClaim?.reviewedUnderstanding).toEqual(deepInput.reviewedUnderstanding);
      await expect(
        repository.completeAiGeneration({
          ...deepTarget,
          output: {
            ...output,
            deep: { alternatives: ['条件を整理する'], actionReason: '違いを比較できる' },
          },
        }),
      ).resolves.toMatchObject({
        id: deepBasic.id,
        cardCode,
        status: 'READY_AI',
        deepReading: {
          importantValue: '家族との時間',
          approvedPerspective: approved,
          consultationSummary: null,
        },
      });
      expect(
        (await client.fortuneReading.findUniqueOrThrow({ where: { id: deepBasic.id } }))
          .pendingUnderstanding,
      ).toBeNull();
      const failed = await deepService.draw({
        ...deepInput,
        now: new Date(Date.now() - 5 * 86_400_000),
      });
      const failedTarget = { ...input, readingId: failed.id };
      await repository.claimAiGeneration(failedTarget);
      await expect(
        repository.fallbackAiGeneration({ ...failedTarget, failureCode: 'AI_UNAVAILABLE' }),
      ).resolves.toMatchObject({
        id: failed.id,
        cardCode,
        status: 'READY_BASIC',
        body: approved,
      });
      expect(
        (await client.fortuneReading.findUniqueOrThrow({ where: { id: failed.id } }))
          .pendingUnderstanding,
      ).toBeNull();
      const tomorrow = new Date(Date.now() + 86_400_000);
      const continuing = await deepService.draw({
        ...deepInput,
        now: tomorrow,
        reviewedUnderstanding: [
          { field: 'GOAL', state: 'CONFIRMED', source: 'ANSWER', text: '今の仕事を整理したい' },
        ],
      });
      const continuingTarget = { ...input, readingId: continuing.id };
      const continuingClaim = await repository.claimAiGeneration(continuingTarget);
      expect(continuingClaim?.personalization?.priorUnderstanding?.items).toEqual(
        saveUnderstanding.items,
      );
      if (!continuingClaim?.priorUnderstandingRevision || !continuingClaim.personalProfileRevision)
        throw new Error('expected saved understanding to be in scope');
      await expect(understanding.delete(input)).resolves.toBe(true);
      await expect(
        repository.completeAiGeneration({
          ...continuingTarget,
          personalProfileRevision: continuingClaim.personalProfileRevision,
          priorUnderstandingRevision: continuingClaim.priorUnderstandingRevision,
          output: {
            ...output,
            deep: { alternatives: ['条件を整理する'], actionReason: '違いを比較できる' },
          },
        }),
      ).resolves.toMatchObject({ id: continuing.id, status: 'READY_BASIC', body: approved });
      await expect(
        intake.recordProgress({ ...input, actorUserId: other.user.id }),
      ).resolves.toBeUndefined();
      await Promise.all([
        intake.recordProgress({ ...input, questionsShown: 2, outcome: 'REVIEWED' }),
        intake.recordProgress({ ...input, questionsShown: 1 }),
      ]);
      await expect(
        client.fortuneIntakeSession.findMany({ where: { participantId: participant.id } }),
      ).resolves.toMatchObject([{ questionsShown: 2, outcome: 'REVIEWED' }]);
      await purgeExpiredFortuneIntake(client, new Date(Date.now() + 31 * 86_400_000));
      await expect(
        client.fortuneIntakeSession.count({ where: { participantId: participant.id } }),
      ).resolves.toBe(0);
      const abandoned = await deepService.draw({
        ...deepInput,
        now: new Date(Date.now() - 6 * 86_400_000),
      });
      await expect(profiles.update({ ...input, profile: { consented: false } })).resolves.toBe(
        true,
      );
      expect(
        (await client.fortuneReading.findUniqueOrThrow({ where: { id: abandoned.id } }))
          .pendingUnderstanding,
      ).toBeNull();
      await expect(understanding.read(input)).resolves.toMatchObject({ items: [], canSave: false });
      expect(
        (await client.fortuneParticipant.findUniqueOrThrow({ where: { id: participant.id } }))
          .understandingItems,
      ).toBeNull();
      await expect(understanding.save(saveUnderstanding)).resolves.toBe('UNAVAILABLE');
      await expect(followUps.read(input)).resolves.toBeNull();
      expect(
        await client.fortuneReadingFollowUp.findMany({ where: { readingId: reading.id } }),
      ).toMatchObject([
        ...Array.from({ length: 5 }, () => ({
          status: 'ERASED',
          question: null,
          answer: null,
          actionStep: null,
        })),
      ]);
      await expect(
        repository.completeAiGeneration({
          ...guided,
          personalProfileRevision: personalized.personalProfileRevision,
          output,
        }),
      ).resolves.toMatchObject({ status: 'READY_BASIC', body: 'Approved' });
      await expect(repository.savePersonalFit({ ...input, rating: 'SOMEWHAT' })).resolves.toBe(
        true,
      );
      await expect(repository.deleteReading({ ...input, deletedAt: new Date() })).resolves.toBe(
        true,
      );
      expect(
        await client.fortuneReading.findUniqueOrThrow({
          where: { id: reading.id },
          select: { personalFitRating: true, personalFitRatedAt: true },
        }),
      ).toEqual({ personalFitRating: null, personalFitRatedAt: null });
      await expect(repository.savePersonalFit({ ...input, rating: 'VERY' })).resolves.toBe(false);

      const basicProfiles = new PrismaFortuneBasicProfileRepository(client);
      const scope = { serviceSlug: configuration.slug, actorUserId: owner.user.id };
      const now = new Date();
      const fields = {
        nickname: '月',
        birthDate: '1992-02-29',
        sex: 'OTHER' as const,
        sexDescription: '回答例',
      };
      const save = { ...scope, now, change: { action: 'save' as const, fields } };
      await expect(basicProfiles.change(save)).resolves.toBe(false);
      await expect(
        basicProfiles.change({ ...scope, now, change: { action: 'skip' } }),
      ).resolves.toBe(true);
      await expect(basicProfiles.read(scope)).resolves.toEqual({ completed: true, profile: null });

      await client.fortuneServiceSetting.update({
        where: { id: setting.id },
        data: { guidanceSettings: { basicProfile: { enabled: true } } },
      });
      await expect(basicProfiles.change(save)).resolves.toBe(true);
      await expect(basicProfiles.read(scope)).resolves.toMatchObject({
        completed: true,
        profile: fields,
      });
      await expect(
        basicProfiles.read({ ...scope, actorUserId: other.user.id }),
      ).resolves.toBeNull();
      await expect(
        basicProfiles.read({ ...scope, serviceSlug: 'foreign-fortune' }),
      ).resolves.toBeNull();
      await expect(
        basicProfiles.change({
          ...scope,
          now,
          change: { action: 'save', fields: { nickname: null, sex: null } },
        }),
      ).resolves.toBe(true);
      await expect(basicProfiles.read(scope)).resolves.toMatchObject({
        profile: { nickname: null, birthDate: '1992-02-29', sex: null, sexDescription: null },
      });
      await expect(
        basicProfiles.change({ ...scope, now, change: { action: 'delete' } }),
      ).resolves.toBe(true);
      await expect(basicProfiles.read(scope)).resolves.toEqual({ completed: true, profile: null });

      await expect(basicProfiles.change(save)).resolves.toBe(true);
      await client.fortuneServiceSetting.update({
        where: { id: setting.id },
        data: { guidanceSettings: { basicProfile: { enabled: false } } },
      });
      await expect(basicProfiles.change(save)).resolves.toBe(false);
      await expect(
        basicProfiles.change({
          ...scope,
          now,
          change: { action: 'save', fields: { birthDate: null } },
        }),
      ).resolves.toBe(true);
      await expect(basicProfiles.read(scope)).resolves.toMatchObject({
        profile: { nickname: '月', birthDate: null },
      });
      await expect(
        new PrismaServiceParticipationRepository(client).withdraw({
          slug: scope.serviceSlug,
          actorUserId: scope.actorUserId,
          now,
        }),
      ).resolves.toMatchObject({ status: 'REVOKED' });
      await expect(basicProfiles.read(scope)).resolves.toBeNull();
      await expect(
        client.fortuneBasicProfile.count({ where: { participantId: participant.id } }),
      ).resolves.toBe(0);
      await expect(basicProfiles.change(save)).resolves.toBe(false);
    } finally {
      await client.job.deleteMany({
        where: { workspaceId: base.workspaceId, jobType: 'FORTUNE_READING_GENERATE' },
      });
      await client.serviceCreditLedger.deleteMany({ where: { ...base, groupId: group.id } });
      await client.serviceCreditAccount.deleteMany({ where: { ...base, groupId: group.id } });
      await client.fortuneReading.deleteMany({ where: { serviceSettingId: setting.id } });
      await client.fortuneParticipant.deleteMany({ where: { id: participant.id } });
      await client.fortuneServiceSetting.deleteMany({ where: { id: setting.id } });
    }
  }, 20_000);

  it('exports only the owners training records even after completion and program archive', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Training export owner' });
    const other = await accounts.execute({ displayName: 'Training export other' });
    const group = await client.group.create({
      data: { workspaceId: owner.workspace.id, name: 'Training export fixture' },
    });
    const base = { workspaceId: owner.workspace.id, groupId: group.id };
    const membership = await client.groupMembership.create({
      data: {
        ...base,
        userId: owner.user.id,
        role: 'PARTICIPANT',
        serviceRole: 'PARTICIPANT',
        status: 'ACTIVE',
        consentedAt: new Date(),
      },
    });
    const otherMembership = await client.groupMembership.create({
      data: {
        ...base,
        userId: other.user.id,
        role: 'PARTICIPANT',
        serviceRole: 'PARTICIPANT',
        status: 'ACTIVE',
        consentedAt: new Date(),
      },
    });
    const template = await client.programTemplate.create({
      data: {
        workspaceId: base.workspaceId,
        ownerGroupId: group.id,
        name: 'Training export',
        description: 'Fixture',
        category: 'TRAINING',
        targetAudience: 'Participants',
        createdByUserId: owner.user.id,
      },
    });
    const version = await client.programTemplateVersion.create({
      data: {
        workspaceId: base.workspaceId,
        programTemplateId: template.id,
        version: 1,
        definition: {},
        createdByUserId: owner.user.id,
      },
    });
    const program = await client.serviceProgram.create({
      data: {
        ...base,
        programTemplateVersionId: version.id,
        displayName: 'Training export',
        description: 'Fixture',
        status: 'ARCHIVED',
        settings: { moduleKey: 'AI_TRAINING_V1' },
        createdByUserId: owner.user.id,
      },
    });
    const offering = await client.programOffering.create({
      data: {
        ...base,
        serviceProgramId: program.id,
        version: 1,
        seller: 'SERVICE',
        priceOwner: 'SERVICE',
        paymentOwner: 'SERVICE',
        apiCostOwner: 'SERVICE',
        supportOwner: 'SERVICE',
        contentOwner: 'SERVICE',
        characterOwner: 'SERVICE',
        termsSnapshot: {},
        createdByUserId: owner.user.id,
      },
    });
    const now = new Date();
    const makeEnrollment = (groupMembershipId: string) =>
      client.programEnrollment.create({
        data: {
          ...base,
          groupMembershipId,
          serviceProgramId: program.id,
          programOfferingId: offering.id,
          status: 'COMPLETED',
          supportMode: 'GUIDED',
          goalSnapshot: {},
          offeringSnapshot: {},
          invitedByUserId: owner.user.id,
          startsAt: new Date(now.getTime() - 86400000),
          endsAt: now,
        },
      });
    const enrollment = await makeEnrollment(membership.id);
    const otherEnrollment = await makeEnrollment(otherMembership.id);
    const makeAnswer = async (programEnrollmentId: string, userId: string, answer: string) => {
      const assignment = await client.programMissionAssignment.create({
        data: {
          ...base,
          programEnrollmentId,
          programTemplateVersionId: version.id,
          sequence: 1,
          routeKey: 'PERSONALIZED',
          phaseKey: 'FOUNDATION',
          missionDefinitionKey: 'AI_BASIC',
          displaySnapshot: {},
          ruleVersion: 'TEST_V1',
          presentedAt: now,
        },
      });
      return client.trainingMissionAnswer.create({
        data: {
          ...base,
          programEnrollmentId,
          missionAssignmentId: assignment.id,
          userId,
          answer,
          evaluationStatus: 'READY',
          evaluation: { result: 'PASS' },
          evaluatedAt: now,
        },
      });
    };
    const answer = await makeAnswer(enrollment.id, owner.user.id, 'Owner answer');
    await makeAnswer(otherEnrollment.id, other.user.id, 'Other participant private answer');
    await client.trainingParticipantProfile.create({
      data: {
        ...base,
        programEnrollmentId: enrollment.id,
        groupMembershipId: membership.id,
        userId: owner.user.id,
        role: 'OFFICE',
        aiLevel: 'BEGINNER',
        workContext: { workDescription: 'Owner work information' },
        updatedByUserId: owner.user.id,
      },
    });
    await client.trainingToolkitItem.create({
      data: {
        ...base,
        programEnrollmentId: enrollment.id,
        missionAssignmentId: answer.missionAssignmentId,
        trainingMissionAnswerId: answer.id,
        userId: owner.user.id,
        missionDefinitionKey: 'AI_BASIC',
        title: 'Owner toolkit',
        contentSnapshot: 'Owner toolkit content',
      },
    });
    await client.programActionEvent.create({
      data: {
        ...base,
        programEnrollmentId: enrollment.id,
        eventType: 'ANSWER_SUBMITTED',
        idempotencyKey: `export-owner-${randomUUID()}`,
        metadata: { privateDiagnostic: 'MUST_NOT_EXPORT' },
        actorUserId: owner.user.id,
        occurredAt: now,
      },
    });
    await client.programActionEvent.create({
      data: {
        ...base,
        programEnrollmentId: enrollment.id,
        eventType: 'ADMIN_NOTE',
        idempotencyKey: `export-admin-${randomUUID()}`,
        metadata: {},
        actorUserId: other.user.id,
        occurredAt: now,
      },
    });
    const repository = new PrismaTrainingPersonalDataExportRepository(client);
    const scope = { ...base, actorUserId: owner.user.id, programEnrollmentId: enrollment.id };
    const result = await repository.read(scope);
    expect(result.outcome).toBe('FOUND');
    if (result.outcome !== 'FOUND') throw new Error('expected own training export');
    expect(result.data.answers).toHaveLength(1);
    expect(result.data.answers[0]?.['answer']).toBe('Owner answer');
    expect(result.data.toolkit).toHaveLength(1);
    expect(result.data.activities).toHaveLength(1);
    const json = JSON.stringify(result.data);
    expect(json).toContain('Owner work information');
    expect(json).not.toContain('Other participant private answer');
    expect(json).not.toContain('MUST_NOT_EXPORT');
    expect(json).not.toContain('ADMIN_NOTE');
    expect(await repository.read({ ...scope, programEnrollmentId: otherEnrollment.id })).toEqual({
      outcome: 'NOT_FOUND',
    });
    expect(await repository.read({ ...scope, actorUserId: other.user.id })).toEqual({
      outcome: 'NOT_FOUND',
    });
    expect(await repository.read({ ...scope, workspaceId: other.workspace.id })).toEqual({
      outcome: 'NOT_FOUND',
    });
    expect(await repository.read({ ...scope, groupId: randomUUID() })).toEqual({
      outcome: 'NOT_FOUND',
    });
    expect(
      (await client.trainingMissionAnswer.findUniqueOrThrow({ where: { id: answer.id } })).answer,
    ).toBe('Owner answer');
    const retention = new PrismaTrainingRetentionPreviewRepository(client);
    const afterNinetyDays = new Date(now.getTime() + 91 * 86400000);
    expect(await retention.preview({ ...base, now: afterNinetyDays })).toMatchObject({
      outcome: 'PREVIEW',
      summary: {
        enrollments: 2,
        answersAndEvaluationsDue: 2,
        retainedToolkit: 1,
        endDateUnresolved: 2,
        workProfilesDue: 0,
      },
    });
    expect(
      await retention.preview({ ...base, workspaceId: other.workspace.id, now: afterNinetyDays }),
    ).toMatchObject({ summary: { enrollments: 0, answersAndEvaluationsDue: 0 } });
    expect(
      (await client.trainingMissionAnswer.findUniqueOrThrow({ where: { id: answer.id } })).answer,
    ).toBe('Owner answer');
    expect(
      await client.trainingToolkitItem.count({ where: { trainingMissionAnswerId: answer.id } }),
    ).toBe(1);
    const deletion = new PrismaTrainingPersonalDataDeletionRepository(client);
    const answerTarget = { ...scope, target: { kind: 'ANSWER' as const, answerId: answer.id } };
    const before = await deletion.preview(answerTarget);
    if (before.outcome !== 'PREVIEW') throw new Error('deletion preview expected');
    expect(before.preview.counts).toMatchObject({ answers: 1, toolkit: 1, profiles: 0 });
    expect(
      await deletion.delete({
        ...answerTarget,
        actorUserId: other.user.id,
        revision: before.preview.revision,
        now,
      }),
    ).toEqual({ outcome: 'NOT_FOUND' });
    expect(
      await deletion.delete({
        ...answerTarget,
        workspaceId: other.workspace.id,
        revision: before.preview.revision,
        now,
      }),
    ).toEqual({ outcome: 'NOT_FOUND' });
    await client.trainingMissionAnswer.update({
      where: { id: answer.id },
      data: { evaluationStatus: 'PENDING', evaluatedAt: null },
    });
    expect(
      await deletion.delete({ ...answerTarget, revision: before.preview.revision, now }),
    ).toEqual({ outcome: 'CONFLICT' });
    const confirmed = await deletion.preview(answerTarget);
    if (confirmed.outcome !== 'PREVIEW') throw new Error('fresh preview expected');
    const evaluationJob = await client.job.create({
      data: {
        environment: 'DEVELOPMENT',
        workspaceId: owner.workspace.id,
        requestedBy: owner.user.id,
        jobType: 'TRAINING_ANSWER_EVALUATE',
        payloadReference: `training-evaluation:${group.id}:${enrollment.id}:${answer.id}:${owner.user.id}`,
        idempotencyKey: randomUUID(),
        correlationId: randomUUID(),
      },
    });
    const unrelatedJob = await client.job.create({
      data: {
        environment: 'DEVELOPMENT',
        workspaceId: owner.workspace.id,
        requestedBy: owner.user.id,
        jobType: 'TRAINING_ANSWER_EVALUATE',
        payloadReference: `training-evaluation:${group.id}:${otherEnrollment.id}:${randomUUID()}:${owner.user.id}`,
        idempotencyKey: randomUUID(),
        correlationId: randomUUID(),
      },
    });
    let releaseProvider!: () => void;
    let releaseStaleWriter!: () => void;
    let announceStaleSnapshot!: () => void;
    const staleSnapshotReady = new Promise<void>((resolve) => {
      announceStaleSnapshot = resolve;
    });
    const staleWriterGate = new Promise<void>((resolve) => {
      releaseStaleWriter = resolve;
    });
    const staleWriter = client
      .$transaction(
        async (tx) => {
          // A Serializable request already has a snapshot when it waits on our lock.
          await tx.trainingMissionAnswer.findFirst({ where: { id: answer.id } });
          announceStaleSnapshot();
          await staleWriterGate;
          await lockTrainingEnrollmentData(tx, scope);
          await tx.trainingToolkitItem.create({
            data: {
              ...base,
              programEnrollmentId: enrollment.id,
              userId: owner.user.id,
              trainingMissionAnswerId: answer.id,
              missionAssignmentId: answer.missionAssignmentId,
              missionDefinitionKey: 'AI_BASIC',
              title: 'stale copy',
              contentSnapshot: 'must not reappear',
            },
          });
        },
        { isolationLevel: 'Serializable' },
      )
      .then(
        () => 'APPLIED',
        (error: unknown) => {
          const failure = error as { code?: string; meta?: { code?: string } };
          if (failure.code === 'P2034' || failure.meta?.code === '40001') return 'REJECTED';
          throw error;
        },
      );
    await staleSnapshotReady;
    const providerGate = new Promise<void>((resolve) => {
      releaseProvider = resolve;
    });
    // Simulate a worker that already read the answer and is still awaiting its provider.
    const lateEvaluation = (async () => {
      await providerGate;
      return client.$transaction(async (tx) => {
        await lockTrainingEnrollmentData(tx, scope);
        const changed = await tx.trainingMissionAnswer.updateMany({
          where: {
            id: answer.id,
            ...base,
            programEnrollmentId: enrollment.id,
            userId: owner.user.id,
            evaluationStatus: 'PENDING',
          },
          data: {
            evaluationStatus: 'READY',
            evaluation: { result: 'PASS', feedback: 'must not reappear' },
          },
        });
        if (changed.count === 1) throw new Error('deleted evaluation restored');
        return changed.count;
      });
    })();
    try {
      expect(
        await deletion.delete({ ...answerTarget, revision: confirmed.preview.revision, now }),
      ).toMatchObject({ outcome: 'DELETED' });
    } finally {
      releaseProvider();
      releaseStaleWriter();
    }
    expect(await lateEvaluation).toBe(0);
    expect(await staleWriter).toBe('REJECTED');
    expect((await client.job.findUniqueOrThrow({ where: { id: evaluationJob.id } })).status).toBe(
      'CANCELLED',
    );
    expect((await client.job.findUniqueOrThrow({ where: { id: unrelatedJob.id } })).status).toBe(
      'PENDING',
    );
    expect(
      await deletion.delete({ ...answerTarget, revision: confirmed.preview.revision, now }),
    ).toMatchObject({ outcome: 'ALREADY_DELETED' });
    expect(await client.trainingMissionAnswer.count({ where: { id: answer.id } })).toBe(0);
    expect(
      await client.trainingToolkitItem.count({
        where: { ...base, programEnrollmentId: enrollment.id },
      }),
    ).toBe(0);
    expect(
      await client.trainingParticipantProfile.count({
        where: { ...base, programEnrollmentId: enrollment.id },
      }),
    ).toBe(1);
    expect(
      await client.trainingMissionAnswer.count({
        where: { ...base, programEnrollmentId: otherEnrollment.id },
      }),
    ).toBe(1);
    await client.programEnrollment.update({
      where: { id: enrollment.id },
      data: { status: 'ACTIVE' },
    });
    expect(
      await new PrismaTrainingToolkitRepository(client).save({
        ...scope,
        answerId: answer.id,
        idempotencyKey: randomUUID(),
        occurredAt: now,
      }),
    ).toEqual({ outcome: 'NOT_FOUND' });
    await client.programProgressSnapshot.create({
      data: {
        ...base,
        programEnrollmentId: enrollment.id,
        programTemplateVersionId: version.id,
        routeKey: 'PERSONALIZED',
        phaseKey: 'FOUNDATION',
        stateKey: 'ACTIVE',
        ruleVersion: 'TEST_V1',
        calculatedAt: now,
      },
    });
    await client.programMemberPreference.create({
      data: {
        ...base,
        programEnrollmentId: enrollment.id,
        groupMembershipId: membership.id,
        preferredSupportMode: 'GUIDED',
        notes: 'private learning notes',
        updatedByUserId: owner.user.id,
      },
    });
    const allTarget = { ...scope, target: { kind: 'ALL' as const } };
    const allPreview = await deletion.preview(allTarget);
    if (allPreview.outcome !== 'PREVIEW') throw new Error('all data preview expected');
    expect(allPreview.preview.counts).toMatchObject({
      profiles: 1,
      progress: 1,
      assignments: 1,
      preferences: 1,
    });
    expect(
      await deletion.delete({ ...allTarget, revision: allPreview.preview.revision, now }),
    ).toMatchObject({ outcome: 'DELETED' });
    expect(
      await client.trainingParticipantProfile.count({
        where: { ...base, programEnrollmentId: enrollment.id },
      }),
    ).toBe(0);
    expect(
      await client.programProgressSnapshot.count({
        where: { ...base, programEnrollmentId: enrollment.id },
      }),
    ).toBe(0);
    expect(
      await client.programMissionAssignment.count({
        where: { ...base, programEnrollmentId: enrollment.id },
      }),
    ).toBe(0);
    expect(
      await client.programActionEvent.count({
        where: { ...base, programEnrollmentId: enrollment.id },
      }),
    ).toBe(0);
    expect(
      await client.programMemberPreference.count({
        where: { ...base, programEnrollmentId: enrollment.id },
      }),
    ).toBe(0);
    expect(
      await client.trainingMissionAnswer.count({
        where: { ...base, programEnrollmentId: otherEnrollment.id },
      }),
    ).toBe(1);
    expect(
      (await client.programEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).status,
    ).toBe('ACTIVE');
    await client.trainingParticipantProfile.create({
      data: {
        ...base,
        programEnrollmentId: enrollment.id,
        groupMembershipId: membership.id,
        userId: owner.user.id,
        role: 'OFFICE',
        aiLevel: 'BEGINNER',
        workContext: { workDescription: 'New explicit assessment' },
        updatedByUserId: owner.user.id,
      },
    });
    expect(
      await deletion.delete({ ...allTarget, revision: allPreview.preview.revision, now }),
    ).toMatchObject({ outcome: 'ALREADY_DELETED' });
    expect(
      await client.trainingParticipantProfile.count({
        where: { ...base, programEnrollmentId: enrollment.id },
      }),
    ).toBe(1);
    // Retention uses future virtual clocks only against this isolated test fixture.
    await client.platformAdmin.upsert({
      where: { userId: owner.user.id },
      create: { userId: owner.user.id, role: 'SUPER_ADMIN' },
      update: { role: 'SUPER_ADMIN', status: 'ACTIVE' },
    });
    const freshAnswer = await makeAnswer(enrollment.id, owner.user.id, 'Retention answer');
    const retentionEvent = await client.programActionEvent.create({
      data: {
        ...base,
        programEnrollmentId: enrollment.id,
        missionAssignmentId: freshAnswer.missionAssignmentId,
        eventType: 'ANSWER_SUBMITTED',
        idempotencyKey: `retention-${randomUUID()}`,
        metadata: { workDescription: 'Erase event copy' },
        actorUserId: owner.user.id,
        occurredAt: now,
      },
    });
    await client.trainingParticipantProfile.updateMany({
      where: { ...base, programEnrollmentId: enrollment.id },
      data: { skillScores: { AI_BASIC: 80 } },
    });
    await client.trainingToolkitItem.create({
      data: {
        ...base,
        programEnrollmentId: enrollment.id,
        userId: owner.user.id,
        missionAssignmentId: freshAnswer.missionAssignmentId,
        trainingMissionAnswerId: freshAnswer.id,
        missionDefinitionKey: 'AI_BASIC',
        title: 'Explicit retained toolkit',
        contentSnapshot: 'Keep this saved result',
      },
    });
    await client.programEnrollment.update({
      where: { id: enrollment.id },
      data: {
        status: 'COMPLETED',
        goalSnapshot: { workDescription: 'Erase goal copy' },
        offeringSnapshot: { contract: 'Keep contract' },
      },
    });
    const endedRecord = await client.trainingDataRetentionState.findUniqueOrThrow({
      where: { programEnrollmentId: enrollment.id },
    });
    expect(endedRecord.endedAt).not.toBeNull();
    const maintenance = new PrismaTrainingRetentionExecutionRepository(client);
    const retentionScope = {
      ...base,
      programEnrollmentId: enrollment.id,
      operatorUserId: owner.user.id,
      now: new Date(endedRecord.endedAt!.getTime() + 91 * 86400000),
    };
    const retentionCheck = await maintenance.preview(retentionScope);
    if (retentionCheck.outcome !== 'PREVIEW') throw new Error('retention preview required');
    expect(retentionCheck.preview.counts).toMatchObject({
      answers: 1,
      workProfiles: 1,
      retainedToolkit: 1,
    });
    expect(await maintenance.execute({ ...retentionScope, revision: '0'.repeat(64) })).toEqual({
      outcome: 'CONFLICT',
    });
    expect(await client.trainingMissionAnswer.count({ where: { id: freshAnswer.id } })).toBe(1);
    expect(
      await maintenance.execute({ ...retentionScope, revision: retentionCheck.preview.revision }),
    ).toMatchObject({ outcome: 'APPLIED' });
    expect(await client.trainingMissionAnswer.count({ where: { id: freshAnswer.id } })).toBe(0);
    const preservedProfile = await client.trainingParticipantProfile.findFirstOrThrow({
      where: { ...base, programEnrollmentId: enrollment.id },
    });
    expect(preservedProfile.workContext).toEqual({});
    expect(preservedProfile.role).toBe('OTHER');
    expect(preservedProfile.skillScores).toEqual({ AI_BASIC: 80 });
    expect(
      (await client.programActionEvent.findUniqueOrThrow({ where: { id: retentionEvent.id } }))
        .metadata,
    ).toEqual({});
    expect(
      (await client.programEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } }))
        .offeringSnapshot,
    ).toEqual({ contract: 'Keep contract' });
    expect(
      await maintenance.execute({ ...retentionScope, revision: retentionCheck.preview.revision }),
    ).toMatchObject({ outcome: 'ALREADY_APPLIED' });
    const yearScope = {
      ...retentionScope,
      now: new Date(endedRecord.endedAt!.getTime() + 367 * 86400000),
    };
    const yearCheck = await maintenance.preview(yearScope);
    if (yearCheck.outcome !== 'PREVIEW') throw new Error('year preview required');
    expect(
      await maintenance.execute({ ...yearScope, revision: yearCheck.preview.revision }),
    ).toMatchObject({ outcome: 'APPLIED' });
    expect(
      await client.trainingParticipantProfile.count({
        where: { ...base, programEnrollmentId: enrollment.id },
      }),
    ).toBe(0);
    const savedResults = await new PrismaTrainingToolkitRepository(client).list(scope);
    expect(await client.programActionEvent.count({ where: { id: retentionEvent.id } })).toBe(0);
    expect(
      await client.programMissionAssignment.count({
        where: { id: freshAnswer.missionAssignmentId },
      }),
    ).toBe(0);
    expect(savedResults?.[0]?.content).toBe('Keep this saved result');
    expect(
      await client.trainingMissionAnswer.count({
        where: { ...base, programEnrollmentId: otherEnrollment.id },
      }),
    ).toBe(1);
    await client.programEnrollment.update({
      where: { id: enrollment.id },
      data: { status: 'ACTIVE' },
    });
    const reopened = await client.trainingDataRetentionState.findUniqueOrThrow({
      where: { programEnrollmentId: enrollment.id },
    });
    expect(reopened.endedAt).toBeNull();
    expect(reopened.workRedactedAt).toBeNull();
    expect(reopened.progressPurgedAt).toBeNull();
    const manager = await accounts.execute({ displayName: 'Training lifecycle manager' });
    await client.groupMembership.create({
      data: {
        ...base,
        userId: manager.user.id,
        role: 'MANAGER',
        serviceRole: 'SERVICE_ADMIN',
        status: 'ACTIVE',
        consentedAt: new Date(),
      },
    });
    const lifecycle = new PrismaTrainingLifecycleRepository(client);
    const adminPreview = new PrismaTrainingRetentionAdminPreviewRepository(client);
    const adminPreviewScope = { ...base, actorUserId: manager.user.id, now: new Date() };
    expect(await adminPreview.preview(adminPreviewScope)).toMatchObject({
      outcome: 'PREVIEW',
      summary: { mode: 'DRY_RUN', enrollments: 2, retainedToolkit: 1, endDateUnresolved: 1 },
    });
    expect(
      await adminPreview.preview({ ...adminPreviewScope, actorUserId: owner.user.id }),
    ).toEqual({ outcome: 'FORBIDDEN' });
    expect(
      await adminPreview.preview({ ...adminPreviewScope, workspaceId: other.workspace.id }),
    ).toEqual({ outcome: 'FORBIDDEN' });
    expect(await adminPreview.preview({ ...adminPreviewScope, groupId: randomUUID() })).toEqual({
      outcome: 'FORBIDDEN',
    });
    expect(
      await client.trainingMissionAnswer.count({
        where: { programEnrollmentId: otherEnrollment.id },
      }),
    ).toBe(1);
    const currentEnrollment = await client.programEnrollment.findUniqueOrThrow({
      where: { id: enrollment.id },
    });
    const lifecycleInput = {
      ...base,
      programEnrollmentId: enrollment.id,
      actorUserId: manager.user.id,
      action: 'CANCEL' as const,
      expectedStatus: 'ACTIVE' as const,
      expectedUpdatedAt: currentEnrollment.updatedAt,
      operationId: randomUUID(),
      reason: 'Pilot ended',
      now: new Date(),
    };
    expect(await lifecycle.change({ ...lifecycleInput, actorUserId: owner.user.id })).toEqual({
      outcome: 'FORBIDDEN',
    });
    const pendingAnswer = await makeAnswer(
      enrollment.id,
      owner.user.id,
      'Pending lifecycle answer',
    );
    await client.trainingMissionAnswer.update({
      where: { id: pendingAnswer.id },
      data: {
        evaluation: {
          result: 'PASS',
          weaknesses: ['PRIVATE_EVALUATION'],
          strengths: ['PRIVATE_STRENGTH'],
          skills: {
            promptStructure: 75,
            contextSetting: 'PRIVATE_SCORE',
            constraintSetting: -1,
            outputControl: 101,
            businessApplication: { secret: 'PRIVATE_OBJECT' },
            revisionSkill: 40,
            unknown: 'PRIVATE_UNKNOWN',
          },
        },
      },
    });
    const metricsScope = { ...base, actorUserId: manager.user.id, enrollmentIds: [enrollment.id] };
    const metrics = await listTrainingAdminEvaluationMetrics(metricsScope, client);
    expect(metrics).toHaveLength(1);
    expect(metrics[0]?.evaluation).toEqual({
      result: 'PASS',
      skills: { promptStructure: 75, revisionSkill: 40 },
    });
    expect(JSON.stringify(metrics)).not.toContain('PRIVATE');
    expect(JSON.stringify(metrics)).not.toContain('Pending lifecycle answer');
    expect(
      await listTrainingAdminEvaluationMetrics(
        { ...metricsScope, actorUserId: owner.user.id },
        client,
      ),
    ).toEqual([]);
    expect(
      await listTrainingAdminEvaluationMetrics({ ...metricsScope, groupId: randomUUID() }, client),
    ).toEqual([]);
    expect(
      await listTrainingAdminEvaluationMetrics(
        { ...metricsScope, workspaceId: other.workspace.id },
        client,
      ),
    ).toEqual([]);
    expect(
      await listTrainingAdminEvaluationMetrics({ ...metricsScope, enrollmentIds: [] }, client),
    ).toEqual([]);
    await client.groupMembership.updateMany({
      where: { ...base, userId: manager.user.id },
      data: { serviceRole: 'CONTENT_EDITOR' },
    });
    expect(await listTrainingAdminEvaluationMetrics(metricsScope, client)).toEqual([]);
    expect(await adminPreview.preview(adminPreviewScope)).toEqual({ outcome: 'FORBIDDEN' });
    await client.groupMembership.updateMany({
      where: { ...base, userId: manager.user.id },
      data: { serviceRole: 'SERVICE_ADMIN' },
    });
    await client.trainingMissionAnswer.update({
      where: { id: pendingAnswer.id },
      data: { evaluation: { result: 'PRIVATE_RESULT', skills: ['PRIVATE_SKILL'] } },
    });
    expect((await listTrainingAdminEvaluationMetrics(metricsScope, client))[0]?.evaluation).toEqual(
      { result: null, skills: {} },
    );
    await client.groupMembership.updateMany({
      where: { ...base, userId: manager.user.id },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
    expect(await listTrainingAdminEvaluationMetrics(metricsScope, client)).toEqual([]);
    expect(await adminPreview.preview(adminPreviewScope)).toEqual({ outcome: 'FORBIDDEN' });
    await client.groupMembership.updateMany({
      where: { ...base, userId: manager.user.id },
      data: { status: 'ACTIVE', revokedAt: null },
    });
    const pendingJob = await client.job.create({
      data: {
        environment: 'DEVELOPMENT',
        workspaceId: base.workspaceId,
        requestedBy: owner.user.id,
        jobType: 'TRAINING_ANSWER_EVALUATE',
        payloadReference: `training-evaluation:${group.id}:${enrollment.id}:${pendingAnswer.id}:${owner.user.id}`,
        idempotencyKey: `lifecycle-${randomUUID()}`,
        correlationId: randomUUID(),
        status: 'LEASED',
        leaseOwner: 'test-worker',
        leaseExpiresAt: new Date(Date.now() + 60000),
      },
    });
    await client.trainingMissionAnswer.update({
      where: { id: pendingAnswer.id },
      data: { evaluationStatus: 'PENDING' },
    });
    expect(await listTrainingAdminEvaluationMetrics(metricsScope, client)).toEqual([]);
    expect(await lifecycle.change(lifecycleInput)).toEqual({
      outcome: 'APPLIED',
      status: 'CANCELLED',
    });
    const stoppedJob = await client.job.findUniqueOrThrow({ where: { id: pendingJob.id } });
    expect(stoppedJob.status).toBe('CANCELLED');
    expect(stoppedJob.leaseOwner).toBeNull();
    expect(stoppedJob.cancelledAt).not.toBeNull();
    expect(
      (await client.trainingMissionAnswer.findUniqueOrThrow({ where: { id: pendingAnswer.id } }))
        .evaluationStatus,
    ).toBe('FAILED');
    expect(
      (
        await client.trainingDataRetentionState.findUniqueOrThrow({
          where: { programEnrollmentId: enrollment.id },
        })
      ).endedAt,
    ).not.toBeNull();
    expect(await lifecycle.change(lifecycleInput)).toEqual({
      outcome: 'ALREADY_APPLIED',
      status: 'CANCELLED',
    });
    const cancelledEnrollment = await client.programEnrollment.findUniqueOrThrow({
      where: { id: enrollment.id },
    });
    const reopenInput = {
      ...lifecycleInput,
      action: 'REOPEN' as const,
      expectedStatus: 'CANCELLED' as const,
      expectedUpdatedAt: cancelledEnrollment.updatedAt,
      operationId: randomUUID(),
    };
    expect(await lifecycle.change(reopenInput)).toEqual({ outcome: 'REOPEN_UNAVAILABLE' });
    // Explicit test fixture contract change; lifecycle itself never extends dates.
    await client.serviceProgram.update({ where: { id: program.id }, data: { status: 'ACTIVE' } });
    const eligibleEnrollment = await client.programEnrollment.update({
      where: { id: enrollment.id },
      data: { endsAt: new Date(Date.now() + 86400000) },
    });
    expect(
      await lifecycle.change({ ...reopenInput, expectedUpdatedAt: eligibleEnrollment.updatedAt }),
    ).toEqual({ outcome: 'APPLIED', status: 'ACTIVE' });
    expect(
      (
        await client.trainingDataRetentionState.findUniqueOrThrow({
          where: { programEnrollmentId: enrollment.id },
        })
      ).endedAt,
    ).toBeNull();
    expect(
      (await client.trainingMissionAnswer.findUniqueOrThrow({ where: { id: pendingAnswer.id } }))
        .evaluationStatus,
    ).toBe('FAILED');
    expect(
      await maintenance.preview({ ...retentionScope, workspaceId: other.workspace.id }),
    ).toEqual({ outcome: 'NOT_FOUND' });
    expect(await maintenance.preview({ ...retentionScope, operatorUserId: other.user.id })).toEqual(
      { outcome: 'FORBIDDEN' },
    );
    const liveEnrollment = await client.programEnrollment.findUniqueOrThrow({
      where: { id: enrollment.id },
    });
    const periodLookup = (at: Date, workspaceId = base.workspaceId) =>
      client.programEnrollment.findFirst({
        where: {
          ...base,
          workspaceId,
          id: enrollment.id,
          groupMembershipId: membership.id,
          status: 'ACTIVE',
          AND: [trainingEnrollmentPeriodWhere(at)],
        },
        select: { id: true },
      });
    expect(await periodLookup(liveEnrollment.startsAt!)).toEqual({ id: enrollment.id });
    expect(await periodLookup(new Date(liveEnrollment.startsAt!.getTime() - 1))).toBeNull();
    expect(await periodLookup(new Date(liveEnrollment.endsAt!.getTime() - 1))).toEqual({
      id: enrollment.id,
    });
    expect(await periodLookup(liveEnrollment.endsAt!)).toBeNull();
    expect(await periodLookup(new Date(), other.workspace.id)).toBeNull();
    await client.programEnrollment.update({ where: { id: enrollment.id }, data: { endsAt: null } });
    expect(await periodLookup(new Date('2099-01-01'))).toEqual({ id: enrollment.id });
    await client.programEnrollment.update({
      where: { id: enrollment.id },
      data: { startsAt: null },
    });
    expect(await periodLookup(new Date())).toBeNull();
    await client.programEnrollment.update({
      where: { id: enrollment.id },
      data: { startsAt: liveEnrollment.startsAt, endsAt: liveEnrollment.endsAt },
    });
    // Period checks never transition status or fabricate a retention origin.
    expect(
      (await client.programEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).status,
    ).toBe('ACTIVE');
    expect(
      (
        await client.trainingDataRetentionState.findUniqueOrThrow({
          where: { programEnrollmentId: enrollment.id },
        })
      ).endedAt,
    ).toBeNull();
    // A legacy terminal enrollment is inserted directly by the isolated fixture;
    // unlike a lifecycle transition, it has no recorded end date.
    const endDates = new PrismaTrainingEndDateRepository(client);
    const endInput = {
      ...base,
      programEnrollmentId: otherEnrollment.id,
      actorUserId: manager.user.id,
      endedAt: new Date(now.getTime() - 12 * 3600000),
      reason: 'Reviewed historical completion notice',
      now: new Date(),
    };
    const previewEnd = await endDates.preview(endInput);
    if (previewEnd.outcome !== 'PREVIEW') throw new Error('historical end preview required');
    expect(previewEnd.preview).toMatchObject({
      status: 'COMPLETED',
      endedAt: endInput.endedAt.toISOString(),
      workInformationDue: false,
      progressAndScoresDue: false,
    });
    expect(
      await client.trainingDataRetentionState.findUnique({
        where: { programEnrollmentId: otherEnrollment.id },
      }),
    ).toBeNull();
    expect(JSON.stringify(previewEnd)).not.toContain('Other participant private answer');
    expect(await endDates.preview({ ...endInput, actorUserId: other.user.id })).toEqual({
      outcome: 'FORBIDDEN',
    });
    expect(await endDates.preview({ ...endInput, workspaceId: other.workspace.id })).toEqual({
      outcome: 'FORBIDDEN',
    });
    expect(await endDates.preview({ ...endInput, groupId: randomUUID() })).toEqual({
      outcome: 'FORBIDDEN',
    });
    expect(await endDates.preview({ ...endInput, programEnrollmentId: randomUUID() })).toEqual({
      outcome: 'NOT_FOUND',
    });
    expect(await endDates.preview({ ...endInput, programEnrollmentId: enrollment.id })).toEqual({
      outcome: 'CONFLICT',
    });
    expect(
      await endDates.preview({ ...endInput, endedAt: new Date(endInput.now.getTime() + 60000) }),
    ).toEqual({ outcome: 'INVALID_DATE' });
    expect(
      await endDates.preview({ ...endInput, endedAt: new Date(now.getTime() - 2 * 86400000) }),
    ).toEqual({ outcome: 'INVALID_DATE' });
    const confirmEnd = {
      ...endInput,
      revision: previewEnd.preview.revision,
      operationId: randomUUID(),
    };
    await client.serviceProgram.update({ where: { id: program.id }, data: { status: 'ARCHIVED' } });
    await client.groupMembership.update({
      where: { id: otherMembership.id },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
    expect(await endDates.listUnresolved(endInput)).toMatchObject({
      outcome: 'ROWS',
      rows: [{ enrollmentId: otherEnrollment.id }],
    });
    expect(await endDates.listUnresolved({ ...endInput, actorUserId: other.user.id })).toEqual({
      outcome: 'FORBIDDEN',
    });
    await client.groupMembership.update({
      where: { id: otherMembership.id },
      data: { status: 'ACTIVE', revokedAt: null },
    });
    await client.serviceProgram.update({ where: { id: program.id }, data: { status: 'ACTIVE' } });
    await client.groupMembership.updateMany({
      where: { ...base, userId: manager.user.id },
      data: { serviceRole: 'CONTENT_EDITOR' },
    });
    expect(await endDates.confirm(confirmEnd)).toEqual({ outcome: 'FORBIDDEN' });
    await client.groupMembership.updateMany({
      where: { ...base, userId: manager.user.id },
      data: { serviceRole: 'SERVICE_ADMIN', status: 'REVOKED', revokedAt: new Date() },
    });
    expect(await endDates.confirm(confirmEnd)).toEqual({ outcome: 'FORBIDDEN' });
    await client.groupMembership.updateMany({
      where: { ...base, userId: manager.user.id },
      data: { status: 'ACTIVE', revokedAt: null },
    });
    await client.serviceProgram.update({
      where: { id: program.id },
      data: { settings: { moduleKey: 'OTHER_MODULE' } },
    });
    expect(await endDates.confirm(confirmEnd)).toEqual({ outcome: 'NOT_FOUND' });
    await client.serviceProgram.update({
      where: { id: program.id },
      data: { settings: { moduleKey: 'AI_TRAINING_V1' } },
    });
    expect(await endDates.confirm({ ...confirmEnd, reason: 'different evidence' })).toEqual({
      outcome: 'CONFLICT',
    });
    const confirmations = await Promise.all([
      endDates.confirm(confirmEnd),
      endDates.confirm(confirmEnd),
    ]);
    expect(confirmations.filter(({ outcome }) => outcome === 'APPLIED')).toHaveLength(1);
    expect(
      confirmations.every(({ outcome }) =>
        ['APPLIED', 'ALREADY_APPLIED', 'CONFLICT'].includes(outcome),
      ),
    ).toBe(true);
    expect(await endDates.confirm(confirmEnd)).toMatchObject({ outcome: 'ALREADY_APPLIED' });
    expect(await endDates.confirm({ ...confirmEnd, operationId: randomUUID() })).toEqual({
      outcome: 'CONFLICT',
    });
    const endState = await client.trainingDataRetentionState.findUniqueOrThrow({
      where: { programEnrollmentId: otherEnrollment.id },
    });
    expect(endState.endedAt).toEqual(endInput.endedAt);
    expect(endState.workRedactedAt).toBeNull();
    expect(endState.progressPurgedAt).toBeNull();
    const endAudit = await client.programAuditLog.findMany({
      where: { ...base, resourceId: otherEnrollment.id, action: 'TRAINING_END_DATE_CONFIRMED' },
    });
    expect(endAudit).toHaveLength(1);
    expect(endAudit[0]?.performedByUserId).toBe(manager.user.id);
    expect(endAudit[0]?.afterData).toMatchObject({
      reason: endInput.reason,
      endedAt: endInput.endedAt.toISOString(),
    });
    expect(
      await client.programEnrollment.findUniqueOrThrow({ where: { id: otherEnrollment.id } }),
    ).toEqual(otherEnrollment);
    expect(
      await client.trainingMissionAnswer.count({
        where: {
          ...base,
          programEnrollmentId: otherEnrollment.id,
          answer: 'Other participant private answer',
        },
      }),
    ).toBe(1);
    expect(
      (
        await client.trainingToolkitItem.findMany({
          where: { ...base, programEnrollmentId: enrollment.id },
        })
      )[0]?.contentSnapshot,
    ).toBe('Keep this saved result');
    expect(await adminPreview.preview({ ...adminPreviewScope, now: endInput.now })).toMatchObject({
      outcome: 'PREVIEW',
      summary: { endDateUnresolved: 0 },
    });
    // Explicit fixture reopening exercises the existing trigger. Old confirmation
    // must not restore the date after it was reset for a new learning period.
    await client.programEnrollment.update({
      where: { id: otherEnrollment.id },
      data: { status: 'ACTIVE' },
    });
    expect(await endDates.confirm(confirmEnd)).toEqual({ outcome: 'CONFLICT' });
    expect(
      (
        await client.trainingDataRetentionState.findUniqueOrThrow({
          where: { programEnrollmentId: otherEnrollment.id },
        })
      ).endedAt,
    ).toBeNull();

    await client.groupMembership.update({
      where: { id: membership.id },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
    expect(await repository.read(scope)).toEqual({ outcome: 'NOT_FOUND' });
  });

  it('persists membership-scoped refinement metadata and rejects cross-owner or stale writes', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Refinement owner' });
    const other = await accounts.execute({ displayName: 'Refinement other' });
    const group = await client.group.create({
      data: { workspaceId: owner.workspace.id, name: 'Refinement fixture' },
    });
    const membership = await client.groupMembership.create({
      data: {
        workspaceId: owner.workspace.id,
        groupId: group.id,
        userId: owner.user.id,
        role: 'PARTICIPANT',
      },
    });
    const scope = {
      workspaceId: owner.workspace.id,
      groupId: group.id,
      groupMembershipId: membership.id,
      userId: owner.user.id,
    };
    const response = await client.serviceOnboardingResponse.create({
      data: {
        ...scope,
        questionsSnapshot: ['目的は？'],
        answers: [{ question: '目的は？', answer: 'まだ回答していません' }],
      },
    });
    expect(response.refinementState).toEqual({});
    expect(response.nextRefinementAt).toBeNull();
    expect(
      await client.serviceOnboardingResponse.findFirst({
        where: { ...scope, userId: other.user.id },
      }),
    ).toBeNull();
    const nextRefinementAt = new Date(Date.now() + 86400000);
    const data = {
      refinementState: {
        version: 1,
        deferred: [
          {
            question: '目的は？',
            at: new Date().toISOString(),
            until: nextRefinementAt.toISOString(),
          },
        ],
        history: [],
      },
      nextRefinementAt,
    };
    expect(
      (
        await client.serviceOnboardingResponse.updateMany({
          where: {
            ...scope,
            userId: other.user.id,
            id: response.id,
            updatedAt: response.updatedAt,
          },
          data,
        })
      ).count,
    ).toBe(0);
    expect(
      (
        await client.serviceOnboardingResponse.updateMany({
          where: {
            ...scope,
            workspaceId: other.workspace.id,
            id: response.id,
            updatedAt: response.updatedAt,
          },
          data,
        })
      ).count,
    ).toBe(0);
    const savedAnswer = [{ question: '目的は？', answer: '地域のお客様に届けたい' }];
    await client.serviceOnboardingResponse.update({
      where: { id: response.id },
      data: { answers: savedAnswer, updatedAt: new Date(response.updatedAt.getTime() + 1000) },
    });
    expect(
      (
        await client.serviceOnboardingResponse.updateMany({
          where: { ...scope, id: response.id, updatedAt: response.updatedAt },
          data,
        })
      ).count,
    ).toBe(0);
    const latest = await client.serviceOnboardingResponse.findUniqueOrThrow({
      where: { id: response.id },
    });
    expect(
      (
        await client.serviceOnboardingResponse.updateMany({
          where: { ...scope, id: response.id, updatedAt: latest.updatedAt },
          data,
        })
      ).count,
    ).toBe(1);
    const saved = await client.serviceOnboardingResponse.findUniqueOrThrow({
      where: { id: response.id },
    });
    expect(saved.answers).toEqual(savedAnswer);
    expect(saved.refinementState).toEqual(data.refinementState);
    expect(saved.nextRefinementAt).toEqual(nextRefinementAt);
    await client.group.delete({ where: { id: group.id } });
    expect(
      await client.serviceOnboardingResponse.findUnique({ where: { id: response.id } }),
    ).toBeNull();
  });

  it('recovers abandoned fortune generation once without replacing other owners or completed results', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const settingIds: string[] = [];
    const now = new Date();
    const staleAt = new Date(now.getTime() - 20 * 60_000);
    const readingIds: string[] = [];
    try {
      for (const label of ['A', 'B']) {
        const owner = await accounts.execute({ displayName: `Fortune recovery ${label}` });
        const group = await client.group.create({
          data: { workspaceId: owner.workspace.id, name: `Fortune recovery ${label}` },
        });
        const membership = await client.groupMembership.create({
          data: {
            workspaceId: owner.workspace.id,
            groupId: group.id,
            userId: owner.user.id,
            role: 'PARTICIPANT',
          },
        });
        const configuration = await client.serviceConfiguration.create({
          data: {
            workspaceId: owner.workspace.id,
            groupId: group.id,
            slug: `fortune-recovery-${randomUUID()}`,
            displayName: `Fortune recovery ${label}`,
            description: 'Integration fixture',
            operatorName: 'Test',
            createdByUserId: owner.user.id,
            updatedByUserId: owner.user.id,
          },
        });
        const bunshin = await client.bunshin.create({
          data: {
            workspaceId: owner.workspace.id,
            groupId: group.id,
            ownerUserId: owner.user.id,
            name: `Fortune recovery ${label}`,
            slug: `fortune-${randomUUID()}`,
            type: 'COPY',
            objectiveSummary: 'Daily guidance',
            audienceSummary: 'Owner',
            personalitySummary: 'Helpful',
          },
        });
        const setting = await client.fortuneServiceSetting.create({
          data: {
            workspaceId: owner.workspace.id,
            groupId: group.id,
            configurationId: configuration.id,
            bunshinId: bunshin.id,
          },
        });
        settingIds.push(setting.id);
        const participant = await client.fortuneParticipant.create({
          data: {
            workspaceId: owner.workspace.id,
            groupId: group.id,
            serviceSettingId: setting.id,
            groupMembershipId: membership.id,
            userId: owner.user.id,
            ageConfirmedAt: now,
          },
        });
        for (const [index, state] of ['stale', 'fresh', 'complete', 'deleted'].entries()) {
          const row = await client.fortuneReading.create({
            data: {
              workspaceId: owner.workspace.id,
              groupId: group.id,
              serviceSettingId: setting.id,
              participantId: participant.id,
              memberUserId: owner.user.id,
              localDate: new Date(Date.UTC(2026, 8, 28 - index)),
              theme: 'WORK',
              cardCode: 'THE_FOOL',
              orientation: 'UPRIGHT',
              status: state === 'complete' ? 'READY_AI' : 'GENERATING',
              readingText: `Approved text ${label}-${state}`,
              actionStep: `Action ${label}`,
              updatedAt: state === 'fresh' ? now : staleAt,
              deletedAt: state === 'deleted' ? staleAt : null,
            },
          });
          readingIds.push(row.id);
        }
      }
      const results = await Promise.all([
        recoverStaleFortuneReadings(client, now),
        recoverStaleFortuneReadings(client, now),
      ]);
      expect(results.reduce((sum, result) => sum + result.recovered, 0)).toBe(2);
      expect(results.reduce((sum, result) => sum + result.failed, 0)).toBe(0);
      for (const [index, id] of readingIds.entries()) {
        const row = await client.fortuneReading.findUniqueOrThrow({ where: { id } });
        const state = ['stale', 'fresh', 'complete', 'deleted'][index % 4];
        expect(row.status).toBe(
          state === 'stale' ? 'READY_BASIC' : state === 'complete' ? 'READY_AI' : 'GENERATING',
        );
        expect(row.readingText).toBe(`Approved text ${index < 4 ? 'A' : 'B'}-${state}`);
        expect(row.cardCode).toBe('THE_FOOL');
        expect(row.failureCode).toBe(state === 'stale' ? 'AI_GENERATION_INTERRUPTED' : null);
      }
      const recoveredId = readingIds[0];
      if (!recoveredId) throw new Error('fortune recovery fixture was not created');
      const lateCompletion = await client.fortuneReading.updateMany({
        where: { id: recoveredId, status: 'GENERATING' },
        data: { status: 'READY_AI', readingText: 'Late AI result' },
      });
      expect(lateCompletion.count).toBe(0);
      expect(await recoverStaleFortuneReadings(client, now)).toEqual({
        candidates: 0,
        recovered: 0,
        failed: 0,
      });
    } finally {
      await client.fortuneReading.deleteMany({ where: { serviceSettingId: { in: settingIds } } });
      await client.fortuneParticipant.deleteMany({
        where: { serviceSettingId: { in: settingIds } },
      });
      await client.fortuneServiceSetting.deleteMany({ where: { id: { in: settingIds } } });
    }
  });

  it('stores only a hashed viewing session and consumes video LINE proofs once under concurrency', async () => {
    const stateHash = randomUUID().replaceAll('-', '').repeat(2);
    const sessionHash = randomUUID().replaceAll('-', '').repeat(2);
    await client.videoLineAccess.create({
      data: {
        stateHash,
        projectId: randomUUID(),
        ownerUserId: randomUUID(),
        configurationId: randomUUID(),
        providerHash: 'a'.repeat(64),
        nonce: 'nonce',
        verifier: 'verifier',
        expiresAt: new Date(Date.now() + 600_000),
      },
    });
    try {
      const consume = () =>
        client.videoLineAccess.updateMany({
          where: { stateHash, consumedAt: null, expiresAt: { gt: new Date() } },
          data: { consumedAt: new Date(), nonce: '', verifier: '' },
        });
      expect((await Promise.all([consume(), consume()])).map(({ count }) => count).sort()).toEqual([
        0, 1,
      ]);
      await client.videoLineAccess.update({
        where: { stateHash },
        data: { sessionHash, sessionExpiresAt: new Date(Date.now() + 1800_000) },
      });
      expect(await client.videoLineAccess.findUnique({ where: { sessionHash } })).toMatchObject({
        stateHash,
        nonce: '',
        verifier: '',
        consumedAt: expect.any(Date),
        sessionExpiresAt: expect.any(Date),
      });
    } finally {
      await client.videoLineAccess.delete({ where: { stateHash } });
    }
  });

  it('allows consented group-only owners to receive notices while preserving service isolation', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Service LINE owner' });
    const outsider = await accounts.execute({ displayName: 'Service LINE outsider' });
    const group = await client.group.create({
      data: {
        workspaceId: owner.workspace.id,
        name: 'LINE recovery',
        memberships: {
          create: {
            workspaceId: owner.workspace.id,
            userId: owner.user.id,
            role: 'PARTICIPANT',
            status: 'ACTIVE',
            consentedAt: new Date(),
          },
        },
      },
    });
    const bunshin = await client.bunshin.create({
      data: {
        workspaceId: owner.workspace.id,
        groupId: group.id,
        ownerUserId: owner.user.id,
        name: 'LINE recovery',
        slug: `recovery-${randomUUID()}`,
        type: 'COPY',
        objectiveSummary: 'Completion notices',
        audienceSummary: 'Owner',
        personalitySummary: 'Helpful',
      },
    });
    await client.lineNotificationPreference.create({
      data: {
        workspaceId: owner.workspace.id,
        userId: owner.user.id,
        bunshinId: bunshin.id,
        enabled: true,
        notificationConsentAt: new Date(),
      },
    });
    await client.workspaceMembership.deleteMany({
      where: { workspaceId: owner.workspace.id, userId: owner.user.id },
    });
    const { PrismaLineDeliveryPreferenceRepository } = await import('../src/index');
    const preferences = new PrismaLineDeliveryPreferenceRepository(client);
    const scope = {
      workspaceId: owner.workspace.id,
      userId: owner.user.id,
      bunshinId: bunshin.id,
      at: new Date('2026-09-08T03:00:00Z'),
    };
    await expect(preferences.isAllowed(scope)).resolves.toBe(true);
    await expect(preferences.isAllowed({ ...scope, userId: outsider.user.id })).resolves.toBe(
      false,
    );
    await expect(
      preferences.isAllowed({ ...scope, workspaceId: outsider.workspace.id }),
    ).resolves.toBe(false);
    await expect(
      preferences.isAllowed({ ...scope, at: new Date('2026-09-08T13:00:00Z') }),
    ).resolves.toBe(false);
    await client.groupMembership.update({
      where: { groupId_userId: { groupId: group.id, userId: owner.user.id } },
      data: { consentedAt: null, status: 'INVITED' },
    });
    await expect(preferences.isAllowed(scope)).resolves.toBe(false);
    await client.groupMembership.update({
      where: { groupId_userId: { groupId: group.id, userId: owner.user.id } },
      data: { consentedAt: new Date(), status: 'REVOKED', revokedAt: new Date() },
    });
    await expect(preferences.isAllowed(scope)).resolves.toBe(false);
  });

  it('allows only one concurrent callback to consume a service LINE proof', async () => {
    const stateHash = randomUUID().replaceAll('-', '').repeat(2);
    await client.serviceLineLinkAttempt.create({
      data: {
        stateHash,
        actorUserId: randomUUID(),
        bunshinId: randomUUID(),
        configurationId: randomUUID(),
        serviceSlug: 'integration',
        nonce: 'nonce',
        verifier: 'verifier',
        expiresAt: new Date(Date.now() + 600_000),
      },
    });
    try {
      const claim = () =>
        client.serviceLineLinkAttempt.updateMany({
          where: { stateHash, consumedAt: null, expiresAt: { gt: new Date() } },
          data: { consumedAt: new Date(), nonce: '', verifier: '' },
        });
      const results = await Promise.all([claim(), claim()]);
      expect(results.map(({ count }) => count).sort()).toEqual([0, 1]);
      expect(
        await client.serviceLineLinkAttempt.findUnique({ where: { stateHash } }),
      ).toMatchObject({ nonce: '', verifier: '', consumedAt: expect.any(Date) });
    } finally {
      await client.serviceLineLinkAttempt.delete({ where: { stateHash } });
    }
  });

  it('creates User, PERSONAL Workspace, and OWNER Membership transactionally', async () => {
    const result = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({
      displayName: 'Integration User',
      identity: { provider: 'EMAIL', providerUserId: `integration-${randomUUID()}` },
    });
    expect(result.workspace.type).toBe('PERSONAL');
    expect(result.membership).toMatchObject({ userId: result.user.id, role: 'OWNER' });
  });

  it('isolates LINE connections by actor, workspace, environment, friendship and consent', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'LINE Owner' });
    const outsider = await accounts.execute({ displayName: 'LINE Outsider' });
    const providerUserId = `U${randomUUID()}`;
    await client.authIdentity.create({
      data: { userId: owner.user.id, provider: 'LINE', providerUserId },
    });
    const bunshin = await new PrismaBunshinRepository(client).create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'LINE Bunshin',
      slug: `line-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    await client.lineNotificationPreference.create({
      data: {
        workspaceId: owner.workspace.id,
        userId: owner.user.id,
        bunshinId: bunshin.id,
        enabled: true,
        notificationConsentAt: new Date('2026-08-22T06:00:00Z'),
      },
    });
    const repository = new PrismaLineConnectionRepository(client);
    await expect(
      repository.connect({
        environment: 'PRODUCTION',
        workspaceId: owner.workspace.id,
        actorUserId: outsider.user.id,
        providerUserId,
        consentGranted: true,
      }),
    ).resolves.toBeNull();
    await expect(
      repository.connect({
        environment: 'PRODUCTION',
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        providerUserId,
        consentGranted: true,
      }),
    ).resolves.toMatchObject({ friendshipStatus: 'UNKNOWN' });
    await expect(
      repository.resolve({
        environment: 'PRODUCTION',
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        userId: owner.user.id,
      }),
    ).resolves.toBeNull();
    await expect(
      repository.applyWebhook({
        environment: 'PRODUCTION',
        providerEventId: `evt-${randomUUID()}`,
        providerUserId,
        type: 'FOLLOW',
        occurredAt: new Date('2026-08-22T06:01:00Z'),
        processedAt: new Date('2026-08-22T06:01:01Z'),
      }),
    ).resolves.toBe('APPLIED');
    await expect(
      repository.resolve({
        environment: 'PRODUCTION',
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        userId: owner.user.id,
      }),
    ).resolves.toBe(providerUserId);
    await expect(
      repository.resolve({
        environment: 'STAGING',
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        userId: owner.user.id,
      }),
    ).resolves.toBeNull();
    await expect(
      repository.resolve({
        environment: 'PRODUCTION',
        workspaceId: outsider.workspace.id,
        bunshinId: bunshin.id,
        userId: outsider.user.id,
      }),
    ).resolves.toBeNull();
  });

  it('enqueues idempotently, isolates environments, and enforces lease ownership', async () => {
    const owner = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Job Owner' });
    const bunshin = await new PrismaBunshinRepository(client).create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Job Bunshin',
      slug: `job-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const repository = new PrismaJobRepository(client);
    const base = {
      workspaceId: owner.workspace.id,
      bunshinId: bunshin.id,
      capabilityType: 'SOCIAL' as const,
      correlationId: randomUUID(),
      requestedBy: owner.user.id,
      jobType: 'DAILY_MISSION_GENERATE',
      payloadReference: 'mission:2026-08-22',
      idempotencyKey: `job-${randomUUID()}`,
      scheduledAt: new Date('2026-08-22T00:00:00Z'),
    };
    const production = await repository.enqueue({ ...base, environment: 'PRODUCTION' });
    expect((await repository.enqueue({ ...base, environment: 'PRODUCTION' })).id).toBe(
      production.id,
    );
    const staging = await repository.enqueue({ ...base, environment: 'STAGING' });
    expect(staging.id).not.toBe(production.id);

    const now = new Date('2026-08-22T01:00:00Z');
    const claimed = await repository.claim({
      environment: 'PRODUCTION',
      workerId: 'worker-a',
      now,
      leaseExpiresAt: new Date(now.getTime() + 60_000),
    });
    expect(claimed).toMatchObject({ id: production.id, attemptCount: 1, status: 'LEASED' });
    await expect(
      repository.complete({ jobId: production.id, workerId: 'worker-b', now }),
    ).resolves.toBeNull();
    await expect(
      repository.complete({ jobId: production.id, workerId: 'worker-a', now }),
    ).resolves.toMatchObject({ status: 'SUCCEEDED' });
  });

  it('reserves fixture jobs for the dedicated non-production worker', async () => {
    const owner = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Browser Fixture Owner' });
    const platform = new PrismaJobRepository(client);
    const browser = new PrismaJobRepository(client, 'browser-fixture');
    const input = {
      workspaceId: owner.workspace.id,
      requestedBy: owner.user.id,
      correlationId: randomUUID(),
      jobType: 'BROWSER_FIXTURE_RUN',
      payloadReference: 'practice-note-v1:mobile',
      idempotencyKey: randomUUID(),
      priority: 0,
      scheduledAt: new Date('2000-01-01T00:00:00Z'),
    };
    await expect(browser.enqueue({ ...input, environment: 'PRODUCTION' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    const job = await browser.enqueue({ ...input, environment: 'DEVELOPMENT' });
    const staging = await browser.enqueue({ ...input, environment: 'STAGING' });
    const normal = await platform.enqueue({
      ...input,
      environment: 'DEVELOPMENT',
      idempotencyKey: randomUUID(),
      jobType: 'FIXTURE_CONTROL',
    });
    const timing = { now: new Date(), leaseExpiresAt: new Date(Date.now() + 60_000) };
    await expect(
      platform.claim({ ...timing, environment: 'DEVELOPMENT', workerId: 'platform-test' }),
    ).resolves.toMatchObject({ id: normal.id });
    const claims = await Promise.all(
      ['browser-a', 'browser-b'].map((workerId) =>
        browser.claim({ ...timing, environment: 'DEVELOPMENT', workerId }),
      ),
    );
    expect(claims.map((claim) => claim?.id).filter(Boolean)).toEqual([job.id]);
    await expect(
      browser.claim({ ...timing, environment: 'STAGING', workerId: 'staging-test' }),
    ).resolves.toMatchObject({ id: staging.id });
    await client.job.deleteMany({ where: { id: { in: [job.id, staging.id, normal.id] } } });
  });

  it('revalidates SOCIAL strategy and confirmed plan without crossing user scope', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Automation Owner' });
    const outsider = await accounts.execute({ displayName: 'Automation Outsider' });
    const bunshin = await new PrismaBunshinRepository(client).create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Automation Bunshin',
      slug: `automation-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    await client.bunshinCapabilityAssignment.create({
      data: {
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        capabilityType: 'SOCIAL',
        assignedByUserId: owner.user.id,
      },
    });
    const profile = await client.socialProfile.create({
      data: {
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        platform: 'X',
        purpose: '教育',
        postingFrequency: 'DAILY',
        preferredFormats: ['TEXT'],
      },
    });
    await client.socialAccountStrategy.create({
      data: {
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        socialProfileId: profile.id,
        platform: 'X',
        goal: 'FOLLOWERS',
        availableMinutes: 5,
        destinationType: 'PROFILE',
        concept: 'concept',
        positioning: 'positioning',
        targetSummary: 'target',
        profileDraft: 'profile',
        ctaStrategy: 'cta',
        postingPolicy: 'policy',
        version: 1,
        status: 'APPROVED',
        approvedAt: new Date(),
      },
    });
    const pillar = await client.contentPillar.create({
      data: {
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        title: '教育',
        weight: 100,
      },
    });
    const plan = await client.weeklyPlan.create({
      data: {
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        weekStartDate: new Date('2026-08-24T00:00:00Z'),
        timezone: 'Asia/Tokyo',
        status: 'CONFIRMED',
        confirmedAt: new Date(),
      },
    });
    await client.weeklyPlanItem.create({
      data: {
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        weeklyPlanId: plan.id,
        scheduledDate: new Date('2026-08-25T00:00:00Z'),
        contentPillarId: pillar.id,
        goal: '学び',
        angle: '初心者向け',
        recommendedFormat: 'TEXT',
      },
    });
    const scopes = new PrismaMissionAutomationScopeRepository(client);
    await expect(
      scopes.validateWeekly({
        ...ownerScope(owner, bunshin.id),
        actorUserId: owner.user.id,
        weekStartDate: '2026-08-24',
      }),
    ).resolves.toBe(true);
    await expect(
      scopes.validateDaily({
        ...ownerScope(owner, bunshin.id),
        actorUserId: owner.user.id,
        missionDate: '2026-08-25',
      }),
    ).resolves.toBe(true);
    await expect(
      scopes.validateDaily({
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        actorUserId: outsider.user.id,
        missionDate: '2026-08-25',
      }),
    ).resolves.toBe(false);
    // The service scheduler must recover a missing week without asking a MEMBER to confirm it.
    await client.workspace.update({
      where: { id: owner.workspace.id },
      data: { type: 'ORGANIZATION' },
    });
    await client.workspaceMembership.updateMany({
      where: { workspaceId: owner.workspace.id, userId: owner.user.id },
      data: { role: 'MEMBER' },
    });
    const serviceGroup = await client.group.create({
      data: {
        workspaceId: owner.workspace.id,
        name: 'Automatic delivery',
        memberships: {
          create: {
            workspaceId: owner.workspace.id,
            userId: owner.user.id,
            role: 'PARTICIPANT',
            status: 'ACTIVE',
            consentedAt: new Date(),
          },
        },
      },
    });
    await client.bunshin.update({ where: { id: bunshin.id }, data: { groupId: serviceGroup.id } });
    const automaticScope = {
      workspaceId: owner.workspace.id,
      bunshinId: bunshin.id,
      actorUserId: owner.user.id,
    };
    await expect(
      scopes.validateDaily({ ...automaticScope, missionDate: '2026-09-07' }),
    ).resolves.toBe(true);
    await expect(scopes.resolveScope(automaticScope)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const preference = await client.lineNotificationPreference.create({
      data: {
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        userId: owner.user.id,
        enabled: true,
        notificationConsentAt: new Date(),
      },
    });
    await expect(scopes.resolveScope(automaticScope)).resolves.toMatchObject({
      groupId: serviceGroup.id,
    });
    await expect(
      scopes.resolveScope({ ...automaticScope, actorUserId: outsider.user.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      scopes.resolveScope({ ...automaticScope, workspaceId: outsider.workspace.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await client.lineNotificationPreference.update({
      where: { id: preference.id },
      data: { enabled: false },
    });
    await expect(scopes.resolveScope(automaticScope)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await client.lineNotificationPreference.update({
      where: { id: preference.id },
      data: { enabled: true },
    });
    await client.groupMembership.update({
      where: { groupId_userId: { groupId: serviceGroup.id, userId: owner.user.id } },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
    await expect(
      scopes.validateDaily({ ...automaticScope, missionDate: '2026-09-07' }),
    ).resolves.toBe(false);
    await expect(scopes.resolveScope(automaticScope)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await client.bunshinCapabilityAssignment.updateMany({
      where: { workspaceId: owner.workspace.id, bunshinId: bunshin.id },
      data: { status: 'SUSPENDED' },
    });
    await expect(
      scopes.validateDaily({
        ...ownerScope(owner, bunshin.id),
        actorUserId: owner.user.id,
        missionDate: '2026-08-25',
      }),
    ).resolves.toBe(false);
  });

  it('rolls back all account data when a unique identity conflicts', async () => {
    const identity = { provider: 'EMAIL' as const, providerUserId: `duplicate-${randomUUID()}` };
    const service = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    await service.execute({ displayName: 'First', identity });
    const before = await client.user.count();
    await expect(service.execute({ displayName: 'Second', identity })).rejects.toThrow();
    expect(await client.user.count()).toBe(before);
  });

  it('prevents User A from reading or updating User B workspace', async () => {
    const service = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const a = await service.execute({ displayName: 'A' });
    const b = await service.execute({ displayName: 'B' });
    const repository = new PrismaWorkspaceAccessRepository(client);
    await expect(
      requireAccessibleWorkspace(repository, {
        actorUserId: a.user.id,
        workspaceId: b.workspace.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(
      await repository.updateWorkspaceName({
        actorUserId: a.user.id,
        workspaceId: b.workspace.id,
        name: 'stolen',
      }),
    ).toBeNull();
    expect(
      await repository.findAccessibleWorkspace({
        actorUserId: b.user.id,
        workspaceId: b.workspace.id,
      }),
    ).not.toBeNull();
  });

  it('does not make a Workspace OWNER a Platform Admin', async () => {
    const account = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Owner only' });
    expect(
      await new PrismaPlatformAdminRepository(client).findActivePlatformAdminByUserId(
        account.user.id,
      ),
    ).toBeNull();
  });

  it('isolates legal consent by User and requires a new published version', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const a = await accounts.execute({ displayName: 'Consent A' });
    const b = await accounts.execute({ displayName: 'Consent B' });
    const termsV1 = await client.legalDocument.create({
      data: {
        type: 'TERMS',
        version: 1,
        title: 'Terms v1',
        content: 'v1',
        status: 'PUBLISHED',
        effectiveAt: new Date(0),
        publishedAt: new Date(0),
        createdByUserId: a.user.id,
      },
    });
    const repository = new PrismaLegalConsentRepository(client);
    expect(await repository.acceptRequired({ userId: a.user.id, documentIds: [termsV1.id] })).toBe(
      true,
    );
    expect((await repository.findRequiredForUser(a.user.id))[0]?.consentedAt).not.toBeNull();
    expect((await repository.findRequiredForUser(b.user.id))[0]?.consentedAt).toBeNull();
    await client.legalDocument.update({ where: { id: termsV1.id }, data: { status: 'RETIRED' } });
    await client.legalDocument.create({
      data: {
        type: 'TERMS',
        version: 2,
        title: 'Terms v2',
        content: 'v2',
        status: 'PUBLISHED',
        effectiveAt: new Date(0),
        publishedAt: new Date(),
        createdByUserId: a.user.id,
      },
    });
    expect((await repository.findRequiredForUser(a.user.id))[0]?.consentedAt).toBeNull();
  });

  it('isolates account deletion requests by User and preserves cancelled history', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const a = await accounts.execute({ displayName: 'Deletion A' });
    const b = await accounts.execute({ displayName: 'Deletion B' });
    const repository = new PrismaAccountDeletionRequestRepository(client);
    const scheduledFor = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    expect(await repository.request(a.user.id, scheduledFor)).toMatchObject({
      userId: a.user.id,
      status: 'REQUESTED',
    });
    expect(await repository.findCurrent(b.user.id)).toBeNull();
    expect(await repository.cancel(b.user.id)).toBeNull();
    expect(await repository.cancel(a.user.id)).toMatchObject({ status: 'CANCELLED' });
    expect(await client.accountDeletionRequest.count({ where: { userId: a.user.id } })).toBe(1);
  });

  it('atomically suspends a due account and stops pending jobs, LINE delivery and deep links', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const account = await accounts.execute({ displayName: 'Deletion Execution' });
    const bunshin = await new PrismaBunshinRepository(client).create({
      workspaceId: account.workspace.id,
      actorUserId: account.user.id,
      name: 'Deletion Bunshin',
      slug: `deletion-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const mission = await client.dailyMission.create({
      data: {
        workspaceId: account.workspace.id,
        bunshinId: bunshin.id,
        missionDate: new Date('2026-08-22T00:00:00Z'),
        format: 'TEXT',
        estimatedMinutes: 5,
        topic: 'Deletion test',
        angle: 'Safety',
        reason: 'Verify account suspension',
      },
    });
    await Promise.all([
      client.lineNotificationPreference.create({
        data: {
          workspaceId: account.workspace.id,
          userId: account.user.id,
          bunshinId: bunshin.id,
          enabled: true,
          notificationConsentAt: new Date('2026-08-01T00:00:00Z'),
        },
      }),
      client.lineConnection.create({
        data: {
          environment: 'PRODUCTION',
          workspaceId: account.workspace.id,
          userId: account.user.id,
          providerUserId: `U${randomUUID()}`,
          notificationConsentAt: new Date('2026-08-01T00:00:00Z'),
        },
      }),
      client.job.create({
        data: {
          environment: 'PRODUCTION',
          workspaceId: account.workspace.id,
          bunshinId: bunshin.id,
          jobType: 'DAILY_MISSION_GENERATE',
          payloadReference: 'opaque',
          idempotencyKey: `deletion-job-${randomUUID()}`,
          correlationId: `deletion-${randomUUID()}`,
          requestedBy: account.user.id,
        },
      }),
      client.lineMessageDelivery.create({
        data: {
          environment: 'PRODUCTION',
          workspaceId: account.workspace.id,
          bunshinId: bunshin.id,
          userId: account.user.id,
          dailyMissionId: mission.id,
          idempotencyKey: `deletion-delivery-${randomUUID()}`,
        },
      }),
      client.missionDeepLinkState.create({
        data: {
          id: randomUUID(),
          environment: 'PRODUCTION',
          workspaceId: account.workspace.id,
          bunshinId: bunshin.id,
          userId: account.user.id,
          dailyMissionId: mission.id,
          keyVersion: 1,
          expiresAt: new Date('2026-08-23T00:00:00Z'),
        },
      }),
    ]);
    await new PrismaAccountDeletionRequestRepository(client).request(
      account.user.id,
      new Date('2026-08-21T00:00:00Z'),
    );
    const result = await new PrismaAccountDeletionExecutionRepository(client).claimAndSuspendNext({
      workerId: 'integration-worker',
      now: new Date('2026-08-22T09:00:00Z'),
      leaseExpiresAt: new Date('2026-08-22T09:05:00Z'),
      executionVersion: 1,
    });

    expect(result).toMatchObject({ userId: account.user.id, status: 'PROCESSING' });
    await expect(
      client.user.findUniqueOrThrow({ where: { id: account.user.id } }),
    ).resolves.toMatchObject({
      status: 'SUSPENDED',
    });
    expect(
      await client.workspaceMembership.count({
        where: { userId: account.user.id, status: 'ACTIVE' },
      }),
    ).toBe(0);
    await expect(
      client.lineNotificationPreference.findFirstOrThrow({ where: { userId: account.user.id } }),
    ).resolves.toMatchObject({ enabled: false, notificationConsentAt: null });
    await expect(
      client.lineConnection.findFirstOrThrow({ where: { userId: account.user.id } }),
    ).resolves.toMatchObject({ status: 'DISCONNECTED', notificationConsentAt: null });
    await expect(
      client.job.findFirstOrThrow({ where: { requestedBy: account.user.id } }),
    ).resolves.toMatchObject({
      status: 'CANCELLED',
      lastErrorCategory: 'ACCOUNT_DELETION_REQUESTED',
    });
    await expect(
      client.lineMessageDelivery.findFirstOrThrow({ where: { userId: account.user.id } }),
    ).resolves.toMatchObject({
      status: 'CANCELLED',
      lastErrorCategory: 'ACCOUNT_DELETION_REQUESTED',
    });
    expect(
      await client.missionDeepLinkState.count({
        where: { userId: account.user.id, consumedAt: null },
      }),
    ).toBe(0);
  });

  it('blocks the sole active owner of an organization without suspending the user', async () => {
    const account = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Organization Owner' });
    const organization = await client.workspace.create({
      data: { type: 'ORGANIZATION', name: 'Deletion Organization' },
    });
    await client.workspaceMembership.create({
      data: { workspaceId: organization.id, userId: account.user.id, role: 'OWNER' },
    });
    await new PrismaAccountDeletionRequestRepository(client).request(
      account.user.id,
      new Date('2026-08-21T00:00:00Z'),
    );

    await expect(
      new PrismaAccountDeletionExecutionRepository(client).claimAndSuspendNext({
        workerId: 'integration-worker',
        now: new Date('2026-08-22T09:00:00Z'),
        leaseExpiresAt: new Date('2026-08-22T09:05:00Z'),
        executionVersion: 1,
      }),
    ).resolves.toMatchObject({
      userId: account.user.id,
      status: 'BLOCKED',
      blockedReason: 'SOLE_ORGANIZATION_OWNER',
    });
    await expect(
      client.user.findUniqueOrThrow({ where: { id: account.user.id } }),
    ).resolves.toMatchObject({
      status: 'ACTIVE',
    });
  });

  it('does not claim requests in the grace period and allows only one concurrent claim', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const future = await accounts.execute({ displayName: 'Future Deletion' });
    const due = await accounts.execute({ displayName: 'Concurrent Deletion' });
    const requests = new PrismaAccountDeletionRequestRepository(client);
    await requests.request(future.user.id, new Date('2026-08-23T00:00:00Z'));
    const executor = new PrismaAccountDeletionExecutionRepository(client);
    await expect(
      executor.claimAndSuspendNext({
        workerId: 'before-grace-worker',
        now: new Date('2026-08-22T09:00:00Z'),
        leaseExpiresAt: new Date('2026-08-22T09:05:00Z'),
        executionVersion: 1,
      }),
    ).resolves.toBeNull();
    await requests.request(due.user.id, new Date('2026-08-21T00:00:00Z'));

    const results = await Promise.all([
      executor.claimAndSuspendNext({
        workerId: 'concurrent-worker-a',
        now: new Date('2026-08-22T09:00:00Z'),
        leaseExpiresAt: new Date('2026-08-22T09:05:00Z'),
        executionVersion: 1,
      }),
      executor.claimAndSuspendNext({
        workerId: 'concurrent-worker-b',
        now: new Date('2026-08-22T09:00:00Z'),
        leaseExpiresAt: new Date('2026-08-22T09:05:00Z'),
        executionVersion: 1,
      }),
    ]);
    expect(results.filter((value) => value?.userId === due.user.id)).toHaveLength(1);
    await expect(
      client.user.findUniqueOrThrow({ where: { id: future.user.id } }),
    ).resolves.toMatchObject({
      status: 'ACTIVE',
    });
  });

  it('blocks an active Platform Admin without suspending the account', async () => {
    const account = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Deletion Admin' });
    await client.platformAdmin.create({
      data: { userId: account.user.id, role: 'OPERATOR' },
    });
    await new PrismaAccountDeletionRequestRepository(client).request(
      account.user.id,
      new Date('2026-08-21T00:00:00Z'),
    );

    await expect(
      new PrismaAccountDeletionExecutionRepository(client).claimAndSuspendNext({
        workerId: 'admin-gate-worker',
        now: new Date('2026-08-22T09:00:00Z'),
        leaseExpiresAt: new Date('2026-08-22T09:05:00Z'),
        executionVersion: 1,
      }),
    ).resolves.toMatchObject({
      userId: account.user.id,
      status: 'BLOCKED',
      blockedReason: 'ACTIVE_PLATFORM_ADMIN',
    });
    await expect(
      client.user.findUniqueOrThrow({ where: { id: account.user.id } }),
    ).resolves.toMatchObject({
      status: 'ACTIVE',
    });
  });

  it('purges personal data and completes a suspended account without changing organization assets', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const account = await accounts.execute({
      displayName: 'Purge User',
      email: 'purge@example.com',
    });
    const other = await accounts.execute({ displayName: 'Organization Owner' });
    const personalBunshin = await new PrismaBunshinRepository(client).create({
      workspaceId: account.workspace.id,
      actorUserId: account.user.id,
      name: 'Private Bunshin',
      slug: `private-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Private objective',
      audienceSummary: 'Private audience',
      personalitySummary: 'Private personality',
    });
    const organization = await client.workspace.create({
      data: { type: 'ORGANIZATION', name: 'Preserved Organization' },
    });
    await Promise.all([
      client.workspaceMembership.create({
        data: { workspaceId: organization.id, userId: other.user.id, role: 'OWNER' },
      }),
      client.workspaceMembership.create({
        data: { workspaceId: organization.id, userId: account.user.id, role: 'MEMBER' },
      }),
      client.authIdentity.create({
        data: { userId: account.user.id, provider: 'EMAIL', providerUserId: randomUUID() },
      }),
      client.ownerKnowledge.create({
        data: {
          workspaceId: account.workspace.id,
          ownerUserId: account.user.id,
          type: 'PROFILE',
          title: 'Private title',
          content: 'Private knowledge',
        },
      }),
      client.bunshinMemory.create({
        data: {
          workspaceId: account.workspace.id,
          bunshinId: personalBunshin.id,
          type: 'PREFERENCE',
          content: 'Private memory',
          summary: 'Private summary',
          sourceId: 'private-source',
          confidence: 0.9,
          importance: 5,
        },
      }),
    ]);
    const mission = await client.dailyMission.create({
      data: {
        workspaceId: account.workspace.id,
        bunshinId: personalBunshin.id,
        missionDate: new Date('2026-08-22T00:00:00Z'),
        format: 'TEXT',
        estimatedMinutes: 5,
        topic: 'Private topic',
        angle: 'Private angle',
        reason: 'Private reason',
      },
    });
    await Promise.all([
      client.bunshinObjective.create({
        data: {
          bunshinId: personalBunshin.id,
          objectiveType: 'PRIVATE',
          primaryGoal: 'Private goal',
          kpiName: 'Private KPI',
          priority: 1,
        },
      }),
      client.bunshinAudience.create({
        data: {
          bunshinId: personalBunshin.id,
          label: 'Private audience',
          painPoints: ['Private pain'],
          desires: ['Private desire'],
          excludedAudience: [],
        },
      }),
      client.missionContent.create({
        data: {
          workspaceId: account.workspace.id,
          bunshinId: personalBunshin.id,
          dailyMissionId: mission.id,
          format: 'TEXT',
          contentJson: { text: 'Private mission content' },
        },
      }),
      client.missionActivity.create({
        data: {
          workspaceId: account.workspace.id,
          bunshinId: personalBunshin.id,
          dailyMissionId: mission.id,
          actorUserId: account.user.id,
          type: 'VIEWED',
          idempotencyKey: `purge-activity-${randomUUID()}`,
          metadata: { private: 'value' },
        },
      }),
      client.postRecord.create({
        data: {
          workspaceId: account.workspace.id,
          bunshinId: personalBunshin.id,
          dailyMissionId: mission.id,
          actorUserId: account.user.id,
          platform: 'X',
          postedAt: new Date(),
          postUrl: 'https://example.com/private',
          externalPostId: 'private-id',
          manualMetrics: { views: 10 },
          idempotencyKey: `purge-post-${randomUUID()}`,
        },
      }),
    ]);
    const deletionRequest = await new PrismaAccountDeletionRequestRepository(client).request(
      account.user.id,
      new Date('2026-08-21T00:00:00Z'),
    );
    const preparation = await new PrismaAccountDeletionExecutionRepository(
      client,
    ).claimAndSuspendNext({
      workerId: 'purge-worker',
      now: new Date('2026-08-22T09:00:00Z'),
      leaseExpiresAt: new Date('2026-08-22T09:05:00Z'),
      executionVersion: 1,
    });
    expect(preparation).toMatchObject({ status: 'PROCESSING' });

    await expect(
      new PrismaAccountDeletionPurgeRepository(client).completeAfterAuthDeletion({
        requestId: deletionRequest!.id,
        userId: account.user.id,
        workerId: 'purge-worker',
        now: new Date('2026-08-22T09:01:00Z'),
      }),
    ).resolves.toMatchObject({ status: 'COMPLETED', userId: account.user.id });

    await expect(
      client.user.findUniqueOrThrow({ where: { id: account.user.id } }),
    ).resolves.toMatchObject({
      status: 'DELETED',
      email: null,
      displayName: '退会済みユーザー',
    });
    expect(await client.authIdentity.count({ where: { userId: account.user.id } })).toBe(0);
    await expect(
      client.workspace.findUniqueOrThrow({ where: { id: account.workspace.id } }),
    ).resolves.toMatchObject({
      status: 'ARCHIVED',
      name: '退会済みワークスペース',
    });
    await expect(
      client.bunshin.findUniqueOrThrow({ where: { id: personalBunshin.id } }),
    ).resolves.toMatchObject({
      status: 'ARCHIVED',
      slug: `deleted-${personalBunshin.id}`,
      objectiveSummary: '',
      avatarUrl: null,
    });
    await expect(
      client.bunshinObjective.findFirstOrThrow({ where: { bunshinId: personalBunshin.id } }),
    ).resolves.toMatchObject({ primaryGoal: '', kpiName: null, status: 'INACTIVE' });
    await expect(
      client.bunshinAudience.findFirstOrThrow({ where: { bunshinId: personalBunshin.id } }),
    ).resolves.toMatchObject({ label: '', painPoints: [], desires: [] });
    await expect(
      client.ownerKnowledge.findFirstOrThrow({ where: { workspaceId: account.workspace.id } }),
    ).resolves.toMatchObject({
      content: '',
      status: 'ARCHIVED',
    });
    await expect(
      client.bunshinMemory.findFirstOrThrow({ where: { workspaceId: account.workspace.id } }),
    ).resolves.toMatchObject({
      content: '',
      summary: null,
      sourceId: null,
      active: false,
    });
    await expect(
      client.missionContent.findUniqueOrThrow({ where: { dailyMissionId: mission.id } }),
    ).resolves.toMatchObject({
      contentJson: {},
    });
    await expect(
      client.postRecord.findUniqueOrThrow({ where: { dailyMissionId: mission.id } }),
    ).resolves.toMatchObject({
      postUrl: null,
      externalPostId: null,
      manualMetrics: null,
    });
    await expect(
      client.workspace.findUniqueOrThrow({ where: { id: organization.id } }),
    ).resolves.toMatchObject({
      status: 'ACTIVE',
      name: 'Preserved Organization',
    });
    expect(
      await client.workspaceMembership.count({
        where: { workspaceId: organization.id, userId: other.user.id, status: 'ACTIVE' },
      }),
    ).toBe(1);
  });

  it('requires the matching active lease before purge and preserves all data otherwise', async () => {
    const account = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Lease Protected', email: 'lease@example.com' });
    const request = await client.accountDeletionRequest.create({
      data: {
        userId: account.user.id,
        status: 'PROCESSING',
        scheduledFor: new Date('2026-08-21T00:00:00Z'),
        leaseOwner: 'correct-worker',
        leaseExpiresAt: new Date('2026-08-22T09:05:00Z'),
      },
    });
    await client.user.update({ where: { id: account.user.id }, data: { status: 'SUSPENDED' } });

    await expect(
      new PrismaAccountDeletionPurgeRepository(client).completeAfterAuthDeletion({
        requestId: request.id,
        userId: account.user.id,
        workerId: 'wrong-worker',
        now: new Date('2026-08-22T09:01:00Z'),
      }),
    ).resolves.toBeNull();
    await expect(
      client.user.findUniqueOrThrow({ where: { id: account.user.id } }),
    ).resolves.toMatchObject({
      email: 'lease@example.com',
      status: 'SUSPENDED',
    });
  });

  it('resolves Auth identity only inside the active deletion lease and records retryable failures', async () => {
    const account = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Auth Orchestration' });
    const identity = await client.authIdentity.create({
      data: { userId: account.user.id, provider: 'EMAIL', providerUserId: randomUUID() },
    });
    const request = await client.accountDeletionRequest.create({
      data: {
        userId: account.user.id,
        status: 'PROCESSING',
        scheduledFor: new Date('2026-08-21T00:00:00Z'),
        leaseOwner: 'auth-worker',
        leaseExpiresAt: new Date('2026-08-22T09:05:00Z'),
      },
    });
    await client.user.update({ where: { id: account.user.id }, data: { status: 'SUSPENDED' } });
    const repository = new PrismaAccountDeletionOrchestrationRepository(client);
    await expect(
      repository.findEmailIdentity({
        requestId: request.id,
        userId: account.user.id,
        workerId: 'auth-worker',
        now: new Date('2026-08-22T09:01:00Z'),
      }),
    ).resolves.toEqual({ providerUserId: identity.providerUserId });
    await expect(
      repository.findEmailIdentity({
        requestId: request.id,
        userId: account.user.id,
        workerId: 'wrong-worker',
        now: new Date('2026-08-22T09:01:00Z'),
      }),
    ).resolves.toBeNull();
    await expect(
      repository.recordAuthFailure({
        requestId: request.id,
        userId: account.user.id,
        workerId: 'auth-worker',
        now: new Date('2026-08-22T09:01:00Z'),
        category: 'AUTH_RATE_LIMITED',
        retryable: true,
      }),
    ).resolves.toBe(true);
    await expect(
      client.accountDeletionRequest.findUniqueOrThrow({ where: { id: request.id } }),
    ).resolves.toMatchObject({
      status: 'PROCESSING',
      lastErrorCategory: 'AUTH_RATE_LIMITED',
      leaseOwner: 'auth-worker',
      leaseExpiresAt: new Date('2026-08-22T09:06:00Z'),
    });
    await expect(
      repository.recordAuthFailure({
        requestId: request.id,
        userId: account.user.id,
        workerId: 'auth-worker',
        now: new Date('2026-08-22T09:02:00Z'),
        category: 'AUTH_CREDENTIAL_INVALID',
        retryable: false,
      }),
    ).resolves.toBe(true);
    await expect(
      client.accountDeletionRequest.findUniqueOrThrow({ where: { id: request.id } }),
    ).resolves.toMatchObject({
      status: 'BLOCKED',
      blockedReason: 'AUTH_CONFIGURATION_UNAVAILABLE',
      lastErrorCategory: 'AUTH_CREDENTIAL_INVALID',
      leaseOwner: null,
      leaseExpiresAt: null,
    });
  });

  it('allows only SUPER_ADMIN to retry BLOCKED deletion and records the reason in Audit', async () => {
    const account = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Blocked Deletion' });
    const superAdmin = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Deletion Super Admin' });
    const operator = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Deletion Operator' });
    await Promise.all([
      client.platformAdmin.create({ data: { userId: superAdmin.user.id, role: 'SUPER_ADMIN' } }),
      client.platformAdmin.create({ data: { userId: operator.user.id, role: 'OPERATOR' } }),
    ]);
    const request = await client.accountDeletionRequest.create({
      data: {
        userId: account.user.id,
        status: 'BLOCKED',
        scheduledFor: new Date('2026-08-21T00:00:00Z'),
        blockedReason: 'MANUAL_REVIEW_REQUIRED',
      },
    });
    const repository = new PrismaAccountDeletionAdminOperationsRepository(client);
    await expect(
      repository.retryBlocked({
        requestId: request.id,
        actorUserId: operator.user.id,
        reason: 'Operator must not retry this request',
        now: new Date('2026-08-22T10:00:00Z'),
      }),
    ).resolves.toBeNull();
    await expect(
      repository.retryBlocked({
        requestId: request.id,
        actorUserId: superAdmin.user.id,
        reason: 'Organization ownership has been safely transferred',
        now: new Date('2026-08-22T10:00:00Z'),
      }),
    ).resolves.toBe(true);
    await expect(
      client.accountDeletionRequest.findUniqueOrThrow({ where: { id: request.id } }),
    ).resolves.toMatchObject({
      status: 'REQUESTED',
      blockedReason: null,
      scheduledFor: new Date('2026-08-22T10:00:00Z'),
    });
    await expect(
      client.accountDeletionOperationAudit.findFirstOrThrow({ where: { requestId: request.id } }),
    ).resolves.toMatchObject({
      actorUserId: superAdmin.user.id,
      action: 'RETRY_BLOCKED',
      previousStatus: 'BLOCKED',
      nextStatus: 'REQUESTED',
      reason: 'Organization ownership has been safely transferred',
    });
  });

  it('isolates Memory by workspace and Bunshin and excludes inactive/deleted rows', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Memory Owner' });
    const outsider = await accounts.execute({ displayName: 'Memory Outsider' });
    const bunshins = new PrismaBunshinRepository(client);
    const first = await bunshins.create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Memory A',
      slug: `memory-a-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const second = await bunshins.create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Memory B',
      slug: `memory-b-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const repository = new PrismaBunshinMemoryRepository(client);
    const created = await repository.create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: first.id,
      type: 'BELIEF',
      content: 'Only A',
      confidence: 0.9,
      importance: 4,
    });
    expect(created).not.toBeNull();
    if (created === null) throw new Error('memory creation failed');
    const sameWorkspaceMember = await client.user.create({
      data: { displayName: 'Same Workspace Member' },
    });
    await client.workspaceMembership.create({
      data: {
        workspaceId: owner.workspace.id,
        userId: sameWorkspaceMember.id,
        role: 'MEMBER',
      },
    });
    expect(
      await repository.list({
        workspaceId: owner.workspace.id,
        actorUserId: sameWorkspaceMember.id,
        bunshinId: first.id,
      }),
    ).toEqual([]);
    expect(
      await repository.list({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: second.id,
      }),
    ).toEqual([]);
    expect(
      await repository.list({
        workspaceId: outsider.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: first.id,
      }),
    ).toEqual([]);
    await repository.setActive({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: first.id,
      memoryId: created.id,
      active: false,
    });
    expect(
      await repository.list({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: first.id,
      }),
    ).toEqual([]);
    expect(
      await repository.list({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: first.id,
        includeInactive: true,
      }),
    ).toHaveLength(1);
    const deleted = await repository.softDelete({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: first.id,
      memoryId: created.id,
    });
    expect(deleted).toMatchObject({ active: false, deletedAt: expect.any(Date) });
    expect(
      await repository.list({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: first.id,
        includeInactive: true,
      }),
    ).toEqual([]);
  });

  it('limits Knowledge grants to the owner even for other managers in the same workspace', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Knowledge Owner' });
    const other = await accounts.execute({ displayName: 'Other Manager' });
    const scope = { workspaceId: owner.workspace.id, actorUserId: owner.user.id };
    const otherScope = { ...scope, actorUserId: other.user.id };
    await client.workspaceMembership.create({
      data: { workspaceId: scope.workspaceId, userId: other.user.id, role: 'ADMIN' },
    });
    const bunshin = await new PrismaBunshinRepository(client).create({
      ...scope,
      name: 'Knowledge Bunshin',
      slug: `knowledge-${randomUUID()}`,
      type: 'EXPERT',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const knowledge = new PrismaOwnerKnowledgeRepository(client);
    const item = { type: 'SKILL', title: 'Skill', content: 'Private skill' } as const;
    const owned = await knowledge.create({ ...scope, ...item });
    const otherOwned = await knowledge.create({ ...otherScope, ...item });
    const grants = new PrismaKnowledgeGrantRepository(client);
    const target = { ...scope, bunshinId: bunshin.id };
    const ownerGrant = { ...target, knowledgeId: owned.id };
    expect(await grants.grant(ownerGrant)).toMatchObject({ status: 'ACTIVE' });
    expect(await grants.listGrantedKnowledge({ ...target, ...otherScope })).toEqual([]);
    expect(
      await grants.listGrantedKnowledge({ ...target, workspaceId: other.workspace.id }),
    ).toEqual([]);
    expect(await grants.grant({ ...ownerGrant, ...otherScope })).toBeNull();
    expect(await grants.grant({ ...target, knowledgeId: otherOwned.id })).toBeNull();
    expect(await grants.grant({ ...target, ...otherScope, knowledgeId: otherOwned.id })).toBeNull();

    // Model a legacy grant that predates owner enforcement.
    await client.bunshinKnowledgeGrant.create({
      data: {
        workspaceId: scope.workspaceId,
        bunshinId: bunshin.id,
        ownerKnowledgeId: otherOwned.id,
        grantedByUserId: owner.user.id,
      },
    });
    expect(await grants.listGrantedKnowledge(target)).toMatchObject([
      { id: owned.id, content: item.content },
    ]);
    expect(await grants.listGrantedKnowledge({ ...target, ...otherScope })).toEqual([]);
    expect(await grants.revoke(ownerGrant)).toMatchObject({ status: 'REVOKED' });
    expect(await grants.listGrantedKnowledge(target)).toEqual([]);
  });

  it('enforces default DENY, workspace isolation, revoke, and archive for Knowledge grants', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Knowledge Owner' });
    const outsider = await accounts.execute({ displayName: 'Knowledge Outsider' });
    const bunshins = new PrismaBunshinRepository(client);
    const bunshin = await bunshins.create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Knowledge Bunshin',
      slug: `knowledge-${randomUUID()}`,
      type: 'EXPERT',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const knowledgeRepository = new PrismaOwnerKnowledgeRepository(client);
    const grants = new PrismaKnowledgeGrantRepository(client);
    const item = await knowledgeRepository.create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      type: 'SKILL',
      title: 'Skill',
      content: 'Private skill',
    });
    expect(
      await grants.listGrantedKnowledge({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: bunshin.id,
      }),
    ).toEqual([]);
    expect(
      await grants.grant({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: bunshin.id,
        knowledgeId: item.id,
      }),
    ).toMatchObject({ status: 'ACTIVE' });
    expect(
      await grants.listGrantedKnowledge({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: bunshin.id,
      }),
    ).toMatchObject([{ id: item.id }]);
    expect(
      await grants.grant({
        workspaceId: outsider.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: bunshin.id,
        knowledgeId: item.id,
      }),
    ).toBeNull();
    expect(
      await grants.revoke({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: bunshin.id,
        knowledgeId: item.id,
      }),
    ).toMatchObject({ status: 'REVOKED', revokedAt: expect.any(Date) });
    expect(
      await grants.listGrantedKnowledge({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: bunshin.id,
      }),
    ).toEqual([]);
    await grants.grant({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: bunshin.id,
      knowledgeId: item.id,
    });
    await knowledgeRepository.archiveOwned({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      knowledgeId: item.id,
    });
    expect(
      await grants.listGrantedKnowledge({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: bunshin.id,
      }),
    ).toEqual([]);
    expect(
      await client.bunshinKnowledgeGrant.findFirst({ where: { ownerKnowledgeId: item.id } }),
    ).toMatchObject({ status: 'REVOKED', revokedAt: expect.any(Date) });
  });

  it('does not grant a Platform Admin automatic Workspace Membership', async () => {
    const platformUser = await client.user.create({ data: { displayName: 'Operator' } });
    await client.platformAdmin.create({ data: { userId: platformUser.id, role: 'OPERATOR' } });
    const target = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Tenant' });
    expect(
      await new PrismaPlatformAdminRepository(client).findActivePlatformAdminByUserId(
        platformUser.id,
      ),
    ).not.toBeNull();
    expect(
      await new PrismaWorkspaceAccessRepository(client).findAccessibleWorkspace({
        actorUserId: platformUser.id,
        workspaceId: target.workspace.id,
      }),
    ).toBeNull();
    const bunshinRepository = new PrismaBunshinRepository(client);
    await bunshinRepository.create({
      workspaceId: target.workspace.id,
      actorUserId: target.user.id,
      name: 'Tenant Bunshin',
      slug: `tenant-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    expect(
      await bunshinRepository.list({
        workspaceId: target.workspace.id,
        actorUserId: platformUser.id,
      }),
    ).toEqual([]);
  });

  it('creates one audited retry Job per failed delivery attempt in the exact environment', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Retry Recipient' });
    const admin = await client.user.create({ data: { displayName: 'Retry Operator' } });
    await client.platformAdmin.create({ data: { userId: admin.id, role: 'OPERATOR' } });
    const bunshin = await new PrismaBunshinRepository(client).create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Retry Bunshin',
      slug: `retry-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const mission = await client.dailyMission.create({
      data: {
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        missionDate: new Date('2026-08-22T00:00:00Z'),
        format: 'TEXT',
        estimatedMinutes: 5,
        topic: 'Retry test',
        angle: 'Isolation',
        reason: 'Integration test',
      },
    });
    const delivery = await client.lineMessageDelivery.create({
      data: {
        environment: 'PRODUCTION',
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        userId: owner.user.id,
        dailyMissionId: mission.id,
        status: 'FAILED',
        idempotencyKey: `retry-test:${randomUUID()}`,
        attemptCount: 1,
        lastErrorCategory: 'RATE_LIMITED',
      },
    });
    const repository = new PrismaLineDeliveryRetryRepository(client);
    const base = {
      actorUserId: admin.id,
      deliveryId: delivery.id,
      reason: 'rate limit復旧後の再送',
    };
    await expect(
      repository.request({ ...base, requestId: randomUUID(), environment: 'STAGING' }),
    ).resolves.toBeNull();
    const retry = await repository.request({
      ...base,
      requestId: randomUUID(),
      environment: 'PRODUCTION',
    });
    expect(retry).toMatchObject({
      environment: 'PRODUCTION',
      deliveryId: delivery.id,
      deliveryAttemptCount: 1,
      actorUserId: admin.id,
    });
    expect(await client.job.findUnique({ where: { id: retry!.jobId } })).toMatchObject({
      environment: 'PRODUCTION',
      requestedBy: owner.user.id,
      payloadReference: `line-delivery:${delivery.id}`,
      status: 'PENDING',
    });
    await expect(
      repository.request({ ...base, requestId: randomUUID(), environment: 'PRODUCTION' }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('aggregates a sequential LINE funnel only through a consumed state in the exact environment', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Funnel Recipient' });
    const admin = await client.user.create({ data: { displayName: 'Funnel Admin' } });
    await client.platformAdmin.create({ data: { userId: admin.id, role: 'READ_ONLY' } });
    const bunshin = await new PrismaBunshinRepository(client).create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Funnel Bunshin',
      slug: `funnel-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const sentAt = new Date('2026-08-10T01:00:00Z');
    const mission = await client.dailyMission.create({
      data: {
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        missionDate: new Date('2026-08-10T00:00:00Z'),
        format: 'TEXT',
        estimatedMinutes: 5,
        topic: 'Funnel test',
        angle: 'Environment isolation',
        reason: 'Integration test',
      },
    });
    await client.lineConnection.create({
      data: {
        environment: 'PRODUCTION',
        workspaceId: owner.workspace.id,
        userId: owner.user.id,
        providerUserId: `U${randomUUID()}`,
        friendshipStatus: 'FOLLOWING',
        followedAt: new Date('2026-08-09T01:00:00Z'),
      },
    });
    await client.lineMessageDelivery.createMany({
      data: [
        {
          environment: 'PRODUCTION',
          workspaceId: owner.workspace.id,
          bunshinId: bunshin.id,
          userId: owner.user.id,
          dailyMissionId: mission.id,
          status: 'SENT',
          sentAt,
          idempotencyKey: `funnel-production:${randomUUID()}`,
          attemptCount: 1,
        },
        {
          environment: 'STAGING',
          workspaceId: owner.workspace.id,
          bunshinId: bunshin.id,
          userId: owner.user.id,
          dailyMissionId: mission.id,
          status: 'SENT',
          sentAt,
          idempotencyKey: `funnel-staging:${randomUUID()}`,
          attemptCount: 1,
        },
      ],
    });
    await client.missionDeepLinkState.create({
      data: {
        id: randomUUID(),
        environment: 'PRODUCTION',
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        userId: owner.user.id,
        dailyMissionId: mission.id,
        keyVersion: 1,
        expiresAt: new Date('2026-08-10T01:10:00Z'),
        consumedAt: new Date('2026-08-10T01:02:00Z'),
      },
    });
    await client.missionDecision.create({
      data: {
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        dailyMissionId: mission.id,
        decision: 'ACCEPTED',
        decidedAt: new Date('2026-08-10T01:03:00Z'),
      },
    });
    await client.missionActivity.create({
      data: {
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        dailyMissionId: mission.id,
        actorUserId: owner.user.id,
        type: 'COPIED_TEXT',
        occurredAt: new Date('2026-08-10T01:04:00Z'),
        idempotencyKey: `funnel-copy:${randomUUID()}`,
      },
    });
    await client.postRecord.create({
      data: {
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        dailyMissionId: mission.id,
        actorUserId: owner.user.id,
        platform: 'X',
        postedAt: new Date('2026-08-10T01:05:00Z'),
        idempotencyKey: `funnel-post:${randomUUID()}`,
      },
    });
    const repository = new PrismaLineAdminFunnelRepository(client);
    const period = {
      actorUserId: admin.id,
      from: new Date('2026-08-01T00:00:00Z'),
      to: new Date('2026-09-01T00:00:00Z'),
      cohortLimit: 100,
    };
    await expect(
      repository.summarize({ ...period, environment: 'PRODUCTION' }),
    ).resolves.toMatchObject({
      cohort: { sentMessages: 1, sentUsers: 1, truncated: false },
      stages: { openedUsers: 1, acceptedUsers: 1, copiedUsers: 1, postedUsers: 1 },
      messages: { opened: 1, posted: 1 },
      rates: { openRate: 1, notificationToPostRate: 1 },
    });
    await expect(
      repository.summarize({ ...period, environment: 'STAGING' }),
    ).resolves.toMatchObject({
      cohort: { sentMessages: 1, sentUsers: 1 },
      stages: { openedUsers: 0, acceptedUsers: 0, copiedUsers: 0, postedUsers: 0 },
    });
  });

  it('persists and reads a complete Bunshin aggregate only for active workspace members', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Bunshin Owner' });
    const outsider = await accounts.execute({ displayName: 'Outsider' });
    const repository = new PrismaBunshinRepository(client);
    const sharedSlug = `expert-${randomUUID()}`;
    const created = await repository.create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Expert One',
      slug: sharedSlug,
      type: 'EXPERT',
      objectiveSummary: 'Help a team',
      audienceSummary: 'Small teams',
      personalitySummary: 'Calm and direct',
      objectives: [
        {
          objectiveType: 'BUSINESS',
          primaryGoal: 'Improve decisions',
          kpiName: null,
          kpiTarget: null,
          kpiPeriod: null,
          priority: 1,
        },
      ],
      audiences: [
        {
          label: 'Operators',
          ageRange: null,
          occupation: null,
          experienceLevel: null,
          painPoints: ['slow decisions'],
          desires: ['clarity'],
          excludedAudience: [],
          notes: null,
        },
      ],
      personality: {
        tone: 'calm',
        formality: 'neutral',
        energyLevel: 'medium',
        expertiseLevel: 'expert',
        sentenceStyle: 'concise',
        firstPerson: '私',
        forbiddenExpressions: [],
        preferredExpressions: ['明確に'],
        visualDirection: null,
        facePolicy: 'FULL_ANONYMOUS',
      },
    });
    expect(created).toMatchObject({ status: 'DRAFT', objectives: [{ priority: 1 }] });
    const personalityVersions = new PrismaPersonalityVersionRepository(client);
    await expect(
      new ListPersonalityVersions(personalityVersions).execute({
        workspaceId: owner.workspace.id,
        bunshinId: created.id,
        actorUserId: owner.user.id,
      }),
    ).resolves.toMatchObject([{ version: 1, source: 'INITIAL', tone: 'calm' }]);
    const second = await new CreatePersonalityVersion(personalityVersions).execute({
      workspaceId: owner.workspace.id,
      bunshinId: created.id,
      actorUserId: owner.user.id,
      source: 'MANUAL',
      changeReason: '話し方を調整',
      content: {
        tone: 'friendly',
        formality: 'neutral',
        energyLevel: 'medium',
        expertiseLevel: 'expert',
        sentenceStyle: 'concise',
        firstPerson: '私',
        forbiddenExpressions: [],
        preferredExpressions: ['一緒に'],
        visualDirection: null,
        facePolicy: 'FULL_ANONYMOUS',
      },
    });
    expect(second).toMatchObject({ version: 2, source: 'MANUAL', tone: 'friendly' });
    await expect(
      new ListPersonalityVersions(personalityVersions).execute({
        workspaceId: owner.workspace.id,
        bunshinId: created.id,
        actorUserId: outsider.user.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const initial = (
      await new ListPersonalityVersions(personalityVersions).execute({
        workspaceId: owner.workspace.id,
        bunshinId: created.id,
        actorUserId: owner.user.id,
      })
    ).find(({ version }) => version === 1)!;
    await expect(
      new RestorePersonalityVersion(personalityVersions).execute({
        workspaceId: owner.workspace.id,
        bunshinId: created.id,
        actorUserId: owner.user.id,
        versionId: initial.id,
        changeReason: '初期人格へ戻す',
      }),
    ).resolves.toMatchObject({ version: 3, source: 'RESTORE', tone: 'calm' });
    const sibling = await repository.create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Sibling',
      slug: `sibling-${randomUUID()}`,
      type: 'BRAND',
      objectiveSummary: 'Sibling objective',
      audienceSummary: 'Sibling audience',
      personalitySummary: 'Sibling personality',
      objectives: [
        {
          objectiveType: 'BRAND',
          primaryGoal: 'Sibling goal',
          kpiName: null,
          kpiTarget: null,
          kpiPeriod: null,
          priority: 1,
        },
      ],
    });
    expect(sibling.objectives).toMatchObject([
      { bunshinId: sibling.id, primaryGoal: 'Sibling goal' },
    ]);
    expect(created.objectives).toMatchObject([
      { bunshinId: created.id, primaryGoal: 'Improve decisions' },
    ]);
    await expect(
      repository.create({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        name: 'Duplicate',
        slug: sharedSlug,
        type: 'COPY',
        objectiveSummary: 'Objective',
        audienceSummary: 'Audience',
        personalitySummary: 'Personality',
      }),
    ).rejects.toThrow();
    await expect(
      repository.create({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        ownerUserId: outsider.user.id,
        name: 'Invalid owner',
        slug: `invalid-owner-${randomUUID()}`,
        type: 'COPY',
        objectiveSummary: 'Objective',
        audienceSummary: 'Audience',
        personalitySummary: 'Personality',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      repository.create({
        workspaceId: outsider.workspace.id,
        actorUserId: outsider.user.id,
        name: 'Same slug elsewhere',
        slug: sharedSlug,
        type: 'COPY',
        objectiveSummary: 'Objective',
        audienceSummary: 'Audience',
        personalitySummary: 'Personality',
      }),
    ).resolves.toMatchObject({ slug: sharedSlug });
    expect(
      await repository.list({
        workspaceId: owner.workspace.id,
        actorUserId: outsider.user.id,
      }),
    ).toEqual([]);
    expect(
      await repository.find({
        workspaceId: owner.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: created.id,
      }),
    ).toBeNull();
    expect(
      await repository.update({
        workspaceId: owner.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: created.id,
        name: 'stolen',
      }),
    ).toBeNull();
    expect(
      await repository.archive({
        workspaceId: owner.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: created.id,
      }),
    ).toBeNull();
    expect(
      await repository.find({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: created.id,
      }),
    ).toMatchObject({ id: created.id, personality: { facePolicy: 'FULL_ANONYMOUS' } });
  });

  it('enforces MEMBER ownership while allowing ADMIN management and hides archives', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Organization Owner' });
    const member = await accounts.execute({ displayName: 'Organization Member' });
    const admin = await accounts.execute({ displayName: 'Organization Admin' });
    await client.workspaceMembership.createMany({
      data: [
        { workspaceId: owner.workspace.id, userId: member.user.id, role: 'MEMBER' },
        { workspaceId: owner.workspace.id, userId: admin.user.id, role: 'ADMIN' },
      ],
    });
    const repository = new PrismaBunshinRepository(client);
    const create = (actorUserId: string, ownerUserId: string, slug: string) =>
      repository.create({
        workspaceId: owner.workspace.id,
        actorUserId,
        ownerUserId,
        name: slug,
        slug,
        type: 'COPY',
        objectiveSummary: 'Objective',
        audienceSummary: 'Audience',
        personalitySummary: 'Personality',
      });
    const ownerBunshin = await create(owner.user.id, owner.user.id, `owner-${randomUUID()}`);
    const memberBunshin = await create(member.user.id, member.user.id, `member-${randomUUID()}`);
    expect(
      (await repository.list({ workspaceId: owner.workspace.id, actorUserId: member.user.id })).map(
        (item) => item.id,
      ),
    ).toEqual([memberBunshin.id]);
    await expect(
      repository.find({
        workspaceId: owner.workspace.id,
        actorUserId: member.user.id,
        bunshinId: ownerBunshin.id,
      }),
    ).resolves.toBeNull();
    expect(
      (await repository.list({ workspaceId: owner.workspace.id, actorUserId: admin.user.id })).map(
        (item) => item.id,
      ),
    ).toEqual(expect.arrayContaining([ownerBunshin.id, memberBunshin.id]));
    await expect(
      repository.find({
        workspaceId: owner.workspace.id,
        actorUserId: admin.user.id,
        bunshinId: ownerBunshin.id,
      }),
    ).resolves.toMatchObject({ id: ownerBunshin.id });
    expect(
      await repository.update({
        workspaceId: owner.workspace.id,
        actorUserId: member.user.id,
        bunshinId: ownerBunshin.id,
        name: 'stolen',
      }),
    ).toBeNull();
    expect(
      await repository.archive({
        workspaceId: owner.workspace.id,
        actorUserId: member.user.id,
        bunshinId: ownerBunshin.id,
      }),
    ).toBeNull();
    expect(
      await repository.update({
        workspaceId: owner.workspace.id,
        actorUserId: member.user.id,
        bunshinId: memberBunshin.id,
        name: 'member-updated',
      }),
    ).toMatchObject({ name: 'member-updated' });
    expect(
      await repository.update({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: memberBunshin.id,
        name: 'owner-managed',
      }),
    ).toMatchObject({ name: 'owner-managed' });
    await repository.archive({
      workspaceId: owner.workspace.id,
      actorUserId: admin.user.id,
      bunshinId: memberBunshin.id,
    });
    expect(
      await repository.find({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: memberBunshin.id,
      }),
    ).toBeNull();
    expect(
      (await repository.list({ workspaceId: owner.workspace.id, actorUserId: owner.user.id })).map(
        (item) => item.id,
      ),
    ).not.toContain(memberBunshin.id);
  });

  it('keeps service partner writes owner-only even for workspace administrators', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Service partner owner' });
    const member = await accounts.execute({ displayName: 'Service partner member' });
    const admin = await accounts.execute({ displayName: 'Service partner admin' });
    await client.workspaceMembership.createMany({
      data: [
        { workspaceId: owner.workspace.id, userId: member.user.id, role: 'MEMBER' },
        { workspaceId: owner.workspace.id, userId: admin.user.id, role: 'ADMIN' },
      ],
    });
    const group = await client.group.create({
      data: { workspaceId: owner.workspace.id, name: 'Partner service' },
    });
    const otherGroup = await client.group.create({
      data: { workspaceId: owner.workspace.id, name: 'Other partner service' },
    });
    for (const groupId of [group.id, otherGroup.id]) {
      await client.groupMembership.createMany({
        data: [owner.user.id, member.user.id, admin.user.id].map((userId) => ({
          workspaceId: owner.workspace.id,
          groupId,
          userId,
          role: 'PARTICIPANT' as const,
          status: 'ACTIVE' as const,
          consentedAt: new Date(),
        })),
      });
    }
    const repository = new PrismaBunshinRepository(client);
    const own = { workspaceId: owner.workspace.id, groupId: group.id, actorUserId: member.user.id };
    const created = await repository.create({
      ...own,
      name: 'Partner',
      slug: `service-${randomUUID()}`,
      type: 'EXPERT',
      objectiveSummary: 'Purpose',
      audienceSummary: 'Audience',
      personalitySummary: 'Tone',
    });
    const reference = { ...own, bunshinId: created.id };
    for (const actorUserId of [owner.user.id, admin.user.id]) {
      const foreign = { ...reference, actorUserId };
      expect(await repository.find(foreign)).toBeNull();
      expect(await repository.update({ ...foreign, name: 'stolen' })).toBeNull();
      expect(await repository.archive(foreign)).toBeNull();
    }
    expect(
      await repository.update({ ...reference, groupId: otherGroup.id, name: 'wrong service' }),
    ).toBeNull();
    expect(await repository.archive({ ...reference, groupId: otherGroup.id })).toBeNull();
    expect(await repository.update({ ...reference, name: 'edited' })).toMatchObject({
      name: 'edited',
    });
    await client.groupMembership.update({
      where: { groupId_userId: { groupId: group.id, userId: member.user.id } },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
    expect(await repository.update({ ...reference, name: 'revoked' })).toBeNull();
    expect(await repository.archive(reference)).toBeNull();
    await client.groupMembership.update({
      where: { groupId_userId: { groupId: group.id, userId: member.user.id } },
      data: { status: 'ACTIVE', revokedAt: null },
    });
    expect(await repository.archive(reference)).toMatchObject({ status: 'ARCHIVED' });
    expect(await repository.find(reference)).toBeNull();
  });

  it('isolates Capability Assignment and enforces idempotent state transitions', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Capability Owner' });
    const member = await accounts.execute({ displayName: 'Capability Member' });
    const admin = await accounts.execute({ displayName: 'Capability Admin' });
    const outsider = await accounts.execute({ displayName: 'Capability Outsider' });
    await client.workspaceMembership.createMany({
      data: [
        { workspaceId: owner.workspace.id, userId: member.user.id, role: 'MEMBER' },
        { workspaceId: owner.workspace.id, userId: admin.user.id, role: 'ADMIN' },
      ],
    });
    const bunshins = new PrismaBunshinRepository(client);
    const createBunshin = (name: string, ownerUserId = owner.user.id) =>
      bunshins.create({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        ownerUserId,
        name,
        slug: `${name.toLowerCase()}-${randomUUID()}`,
        type: 'COPY',
        objectiveSummary: 'Objective',
        audienceSummary: 'Audience',
        personalitySummary: 'Personality',
      });
    const first = await createBunshin('Capability First');
    const sibling = await createBunshin('Capability Sibling');
    const memberOwned = await createBunshin('Capability Member Owned', member.user.id);
    const repository = new PrismaBunshinCapabilityAssignmentRepository(client);

    const assigned = await repository.assign({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: first.id,
      capabilityType: 'SOCIAL',
    });
    expect(assigned).toMatchObject({ status: 'ACTIVE', config: {} });
    if (assigned === null) throw new Error('assignment was not created');
    expect(
      await repository.assign({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: first.id,
        capabilityType: 'SOCIAL',
      }),
    ).toMatchObject({ id: assigned.id, status: 'ACTIVE' });
    await expect(
      client.bunshinCapabilityAssignment.create({
        data: {
          workspaceId: owner.workspace.id,
          bunshinId: first.id,
          capabilityType: 'SOCIAL',
          assignedByUserId: owner.user.id,
          config: {},
        },
      }),
    ).rejects.toThrow();
    expect(
      await repository.list({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: sibling.id,
      }),
    ).toEqual([]);
    expect(
      await repository.list({
        workspaceId: owner.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: first.id,
      }),
    ).toBeNull();
    expect(
      await repository.assign({
        workspaceId: outsider.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: first.id,
        capabilityType: 'SOCIAL',
      }),
    ).toBeNull();
    expect(
      await repository.assign({
        workspaceId: owner.workspace.id,
        actorUserId: member.user.id,
        bunshinId: first.id,
        capabilityType: 'BLOG',
      }),
    ).toBeNull();
    await expect(
      repository.assign({
        workspaceId: owner.workspace.id,
        actorUserId: admin.user.id,
        bunshinId: first.id,
        capabilityType: 'BLOG',
      }),
    ).resolves.toMatchObject({ capabilityType: 'BLOG' });
    await expect(
      repository.assign({
        workspaceId: owner.workspace.id,
        actorUserId: member.user.id,
        bunshinId: memberOwned.id,
        capabilityType: 'SOCIAL',
      }),
    ).resolves.toMatchObject({ capabilityType: 'SOCIAL' });

    const suspended = await repository.setStatus({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: first.id,
      capabilityType: 'SOCIAL',
      status: 'SUSPENDED',
    });
    expect(suspended).toMatchObject({ id: assigned.id, status: 'SUSPENDED' });
    expect(
      await repository.setStatus({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: first.id,
        capabilityType: 'SOCIAL',
        status: 'SUSPENDED',
      }),
    ).toMatchObject({ id: assigned.id, status: 'SUSPENDED' });
    await expect(
      new RequireActiveBunshinCapability(repository).execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: first.id,
        capabilityType: 'SOCIAL',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await client.bunshinCapabilityAssignment.update({
      where: { id: assigned.id },
      data: { status: 'LOCKED' },
    });
    await expect(
      repository.setStatus({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: first.id,
        capabilityType: 'SOCIAL',
        status: 'ACTIVE',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(
      repository.assign({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: first.id,
        capabilityType: 'SOCIAL',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });

    await repository.assign({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: sibling.id,
      capabilityType: 'SOCIAL',
    });
    await bunshins.archive({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: sibling.id,
    });
    expect(
      await repository.assign({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: sibling.id,
        capabilityType: 'SOCIAL',
      }),
    ).toBeNull();
    for (const status of ['ACTIVE', 'SUSPENDED'] as const) {
      expect(
        await repository.setStatus({
          workspaceId: owner.workspace.id,
          actorUserId: owner.user.id,
          bunshinId: sibling.id,
          capabilityType: 'SOCIAL',
          status,
        }),
      ).toBeNull();
    }
  });

  it('persists manual Social Profiles with capability and tenant boundaries', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Social Owner' });
    const member = await accounts.execute({ displayName: 'Social Member' });
    const admin = await accounts.execute({ displayName: 'Social Admin' });
    const outsider = await accounts.execute({ displayName: 'Social Outsider' });
    await client.workspaceMembership.createMany({
      data: [
        { workspaceId: owner.workspace.id, userId: member.user.id, role: 'MEMBER' },
        { workspaceId: owner.workspace.id, userId: admin.user.id, role: 'ADMIN' },
      ],
    });
    const bunshins = new PrismaBunshinRepository(client);
    const createBunshin = (name: string, ownerUserId = owner.user.id) =>
      bunshins.create({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        ownerUserId,
        name,
        slug: `${name.toLowerCase().replaceAll(' ', '-')}-${randomUUID()}`,
        type: 'COPY',
        objectiveSummary: 'Objective',
        audienceSummary: 'Audience',
        personalitySummary: 'Personality',
      });
    const owned = await createBunshin('Social Owned');
    const sibling = await createBunshin('Social Sibling');
    const memberOwned = await createBunshin('Social Member Owned', member.user.id);
    const assignments = new PrismaBunshinCapabilityAssignmentRepository(client);
    for (const bunshinId of [owned.id, sibling.id, memberOwned.id]) {
      await assignments.assign({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId,
        capabilityType: 'SOCIAL',
      });
    }
    const profiles = new PrismaSocialProfileRepository(client);
    const create = new CreateSocialProfile(profiles, assignments);
    const profile = await create.execute({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: owned.id,
      platform: 'INSTAGRAM',
      handle: '  bunshin  ',
      profileUrl: ' https://example.com/bunshin ',
      purpose: '  manual publishing  ',
      postingFrequency: 'THREE_PER_WEEK',
      preferredFormats: ['SLIDE', 'IMAGE'],
      defaultAssistanceLevel: 'IDEA_ONLY',
    });
    expect(profile).toMatchObject({
      handle: 'bunshin',
      purpose: 'manual publishing',
      status: 'ACTIVE',
      preferredFormats: ['SLIDE', 'IMAGE'],
      defaultAssistanceLevel: 'IDEA_ONLY',
    });
    const strategies = new PrismaSocialAccountStrategyRepository(client);
    const createStrategy = new CreateSocialAccountStrategy(strategies, assignments);
    const strategyInput = {
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: owned.id,
      socialProfileId: profile.id,
      platform: 'INSTAGRAM' as const,
      goal: 'FOLLOWERS' as const,
      availableMinutes: 5 as const,
      destinationType: 'PROFILE' as const,
      concept: 'expert',
      positioning: 'guide',
      targetSummary: 'beginners',
      profileDraft: 'profile',
      ctaStrategy: 'follow',
      postingPolicy: 'daily',
    };
    const strategy1 = await createStrategy.execute(strategyInput);
    const strategy2 = await createStrategy.execute({ ...strategyInput, concept: 'expert v2' });
    expect([strategy1.version, strategy2.version]).toEqual([1, 2]);
    const approveStrategy = new ApproveSocialAccountStrategy(strategies, assignments);
    await approveStrategy.execute({ ...ownerScope(owner, owned.id), strategyId: strategy1.id });
    await approveStrategy.execute({ ...ownerScope(owner, owned.id), strategyId: strategy2.id });
    await expect(
      new ListSocialAccountStrategies(strategies).execute({
        ...ownerScope(owner, owned.id),
        socialProfileId: profile.id,
      }),
    ).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: strategy1.id, status: 'SUPERSEDED' }),
        expect.objectContaining({ id: strategy2.id, status: 'APPROVED' }),
      ]),
    );
    await expect(
      new ListSocialAccountStrategies(strategies).execute({
        workspaceId: outsider.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: owned.id,
        socialProfileId: profile.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      create.execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: owned.id,
        platform: 'THREADS',
        purpose: 'text publishing',
        postingFrequency: 'DAILY',
        preferredFormats: ['TEXT'],
      }),
    ).resolves.toMatchObject({ platform: 'THREADS', preferredFormats: ['TEXT'] });
    await expect(
      create.execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: owned.id,
        platform: 'YOUTUBE_SHORTS',
        purpose: 'short video publishing',
        postingFrequency: 'WEEKLY',
        preferredFormats: ['AI_VIDEO_PROMPT'],
      }),
    ).resolves.toMatchObject({ platform: 'YOUTUBE_SHORTS' });
    await expect(
      create.execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: owned.id,
        platform: 'INSTAGRAM',
        purpose: 'duplicate',
        postingFrequency: 'WEEKLY',
        preferredFormats: ['IMAGE'],
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(
      new ListSocialProfiles(profiles).execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: sibling.id,
      }),
    ).resolves.toEqual([]);
    await expect(
      new ListSocialProfiles(profiles).execute({
        workspaceId: owner.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: owned.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      create.execute({
        workspaceId: outsider.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: owned.id,
        platform: 'X',
        purpose: 'cross tenant',
        postingFrequency: 'WEEKLY',
        preferredFormats: ['IMAGE'],
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      new UpdateSocialProfile(profiles, assignments).execute({
        workspaceId: owner.workspace.id,
        actorUserId: member.user.id,
        bunshinId: owned.id,
        platform: 'INSTAGRAM',
        purpose: 'stolen',
        defaultAssistanceLevel: 'GUIDED',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      new UpdateSocialProfile(profiles, assignments).execute({
        workspaceId: owner.workspace.id,
        actorUserId: admin.user.id,
        bunshinId: owned.id,
        platform: 'INSTAGRAM',
        purpose: 'admin managed',
        defaultAssistanceLevel: 'GUIDED',
      }),
    ).resolves.toMatchObject({
      purpose: 'admin managed',
      defaultAssistanceLevel: 'GUIDED',
    });
    await expect(
      create.execute({
        workspaceId: owner.workspace.id,
        actorUserId: member.user.id,
        bunshinId: memberOwned.id,
        platform: 'TIKTOK',
        purpose: 'member owned',
        postingFrequency: 'DAILY',
        preferredFormats: ['LIVE_ACTION'],
      }),
    ).resolves.toMatchObject({ platform: 'TIKTOK' });

    // Service participants must be able to save and approve their own strategy.
    const serviceGroup = await client.group.create({
      data: { workspaceId: owner.workspace.id, name: 'Strategy service' },
    });
    await client.bunshin.update({
      where: { id: memberOwned.id },
      data: { groupId: serviceGroup.id },
    });
    const memberProfile = await client.socialProfile.findFirstOrThrow({
      where: { bunshinId: memberOwned.id, platform: 'TIKTOK' },
    });
    const memberStrategyInput = {
      ...strategyInput,
      groupId: serviceGroup.id,
      actorUserId: member.user.id,
      bunshinId: memberOwned.id,
      socialProfileId: memberProfile.id,
      platform: 'TIKTOK' as const,
    };
    const memberStrategy = await createStrategy.execute(memberStrategyInput);
    await expect(
      approveStrategy.execute({
        ...memberStrategyInput,
        strategyId: memberStrategy.id,
      }),
    ).resolves.toMatchObject({ status: 'APPROVED' });
    const memberScope = {
      workspaceId: owner.workspace.id,
      groupId: serviceGroup.id,
      actorUserId: member.user.id,
      bunshinId: memberOwned.id,
    };
    const memberPillar = await new CreateContentPillar(
      new PrismaContentPillarRepository(client),
      assignments,
    ).execute({ ...memberScope, title: '本人のテーマ', weight: 100 });
    const memberPlans = new PrismaWeeklyPlanRepository(client);
    const memberPlan = await new CreateGeneratedWeeklyPlan(memberPlans, assignments).execute({
      ...memberScope,
      socialProfileId: memberProfile.id,
      strategyId: memberStrategy.id,
      strategyGoal: memberStrategy.goal,
      weekStartDate: '2026-08-31',
      timezone: 'Asia/Tokyo',
      strategySummary: '本人の予定',
      items: [
        {
          scheduledDate: '2026-09-06',
          contentPillarId: memberPillar.id,
          goal: '紹介',
          angle: '体験',
          recommendedFormat: 'TEXT',
          notes: null,
          campaignId: null,
          classification: 'ORGANIC',
        },
      ],
    });
    await expect(
      new ConfirmWeeklyPlan(memberPlans, assignments).execute({
        ...memberScope,
        weeklyPlanId: memberPlan.id,
      }),
    ).resolves.toMatchObject({ status: 'CONFIRMED' });
    const memberMissions = new PrismaDailyMissionRepository(client);
    const missionInput = {
      ...memberScope,
      socialProfileId: memberProfile.id,
      weeklyPlanItemId: memberPlan.items[0]!.id,
      missionDate: '2026-09-06',
      format: 'TEXT' as const,
      estimatedMinutes: 5,
      topic: '紹介',
      angle: '体験',
      reason: '本人向け',
      content: {
        body: '私の体験を紹介します。',
        threadParts: [],
        cta: 'ご覧ください',
        caption: null,
        hashtags: [],
      },
    };
    const memberMission = await new CreateDailyMission(memberMissions, assignments).execute(
      missionInput,
    );
    await expect(new ListDailyMissions(memberMissions).execute(memberScope)).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: memberMission.id })]),
    );
    const memberEngagement = new PrismaMissionEngagementRepository(client);
    await new DecideMission(memberMissions, assignments, memberEngagement).execute({
      ...memberScope,
      dailyMissionId: memberMission.id,
      decision: 'ACCEPTED',
      idempotencyKey: randomUUID(),
    });
    const memberOutcomes = new PrismaMissionOutcomeRepository(client);
    await new RecordManualPost(memberMissions, assignments, memberOutcomes).execute({
      ...memberScope,
      dailyMissionId: memberMission.id,
      platform: 'TIKTOK',
      idempotencyKey: randomUUID(),
    });
    await expect(
      new CreateDailyMission(memberMissions, assignments).execute(missionInput),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    for (const invalidScope of [
      { actorUserId: admin.user.id },
      { workspaceId: outsider.workspace.id },
      { groupId: randomUUID() },
      { groupId: null },
    ]) {
      await expect(
        createStrategy.execute({ ...memberStrategyInput, ...invalidScope }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(
        approveStrategy.execute({
          ...memberStrategyInput,
          strategyId: memberStrategy.id,
          ...invalidScope,
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(
        new ConfirmWeeklyPlan(memberPlans, assignments).execute({
          ...memberScope,
          ...invalidScope,
          weeklyPlanId: memberPlan.id,
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(
        new ListDailyMissions(memberMissions).execute({ ...memberScope, ...invalidScope }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(
        new RecordManualPost(memberMissions, assignments, memberOutcomes).execute({
          ...memberScope,
          ...invalidScope,
          dailyMissionId: memberMission.id,
          platform: 'TIKTOK',
          idempotencyKey: randomUUID(),
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }

    await assignments.setStatus({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: owned.id,
      capabilityType: 'SOCIAL',
      status: 'SUSPENDED',
    });
    await expect(
      new UpdateSocialProfile(profiles, assignments).execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: owned.id,
        platform: 'INSTAGRAM',
        purpose: 'blocked',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      new DeactivateSocialProfile(profiles, assignments).execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: owned.id,
        platform: 'INSTAGRAM',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      new ListSocialProfiles(profiles).execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: owned.id,
      }),
    ).resolves.toHaveLength(3);
    await assignments.setStatus({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: owned.id,
      capabilityType: 'SOCIAL',
      status: 'ACTIVE',
    });
    const deactivate = new DeactivateSocialProfile(profiles, assignments);
    await expect(
      deactivate.execute({ ...profile, actorUserId: owner.user.id }),
    ).resolves.toMatchObject({ status: 'INACTIVE' });
    await expect(
      deactivate.execute({ ...profile, actorUserId: owner.user.id }),
    ).resolves.toMatchObject({ status: 'INACTIVE' });
    await expect(
      new ActivateSocialProfile(profiles, assignments).execute({
        ...profile,
        actorUserId: owner.user.id,
      }),
    ).resolves.toMatchObject({ status: 'ACTIVE' });

    await expect(
      client.socialProfile.create({
        data: {
          workspaceId: owner.workspace.id,
          bunshinId: outsider.workspace.id,
          platform: 'OTHER',
          purpose: 'invalid relation',
          postingFrequency: 'FLEXIBLE',
          preferredFormats: ['IMAGE'],
        },
      }),
    ).rejects.toThrow();
    await client.socialProfile.update({
      where: { id: profile.id },
      data: { preferredFormats: [] },
    });
    await expect(
      profiles.findByPlatform({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: owned.id,
        platform: 'INSTAGRAM',
      }),
    ).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });

    await bunshins.archive({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: sibling.id,
    });
    await expect(
      new ListSocialProfiles(profiles).execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: sibling.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('persists Content Pillars with scope, weight, state, and soft-delete boundaries', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Pillar Owner' });
    const outsider = await accounts.execute({ displayName: 'Pillar Outsider' });
    const bunshins = new PrismaBunshinRepository(client);
    const first = await bunshins.create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Pillar First',
      slug: `pillar-first-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const sibling = await bunshins.create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Pillar Sibling',
      slug: `pillar-sibling-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const assignments = new PrismaBunshinCapabilityAssignmentRepository(client);
    for (const bunshinId of [first.id, sibling.id]) {
      await assignments.assign({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId,
        capabilityType: 'SOCIAL',
      });
    }
    const repository = new PrismaContentPillarRepository(client);
    const create = new CreateContentPillar(repository, assignments);
    const pillar = await create.execute({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: first.id,
      title: '  教育  ',
      description: '  基礎解説  ',
      weight: 100,
    });
    expect(pillar).toMatchObject({
      title: '教育',
      description: '基礎解説',
      weight: 100,
      active: true,
    });
    await expect(
      create.execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: first.id,
        title: '教育',
        weight: 10,
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(
      create.execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: sibling.id,
        title: '教育',
        weight: 10,
      }),
    ).resolves.toMatchObject({ title: '教育' });
    await expect(
      new ListContentPillars(repository).execute({
        workspaceId: owner.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: first.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      new UpdateContentPillar(repository, assignments).execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: sibling.id,
        pillarId: pillar.id,
        title: '越境',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await assignments.setStatus({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: first.id,
      capabilityType: 'SOCIAL',
      status: 'SUSPENDED',
    });
    await expect(
      new ListContentPillars(repository).execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: first.id,
      }),
    ).resolves.toHaveLength(1);
    await expect(
      new DeactivateContentPillar(repository, assignments).execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: first.id,
        pillarId: pillar.id,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await assignments.setStatus({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: first.id,
      capabilityType: 'SOCIAL',
      status: 'ACTIVE',
    });
    const deleted = await new DeleteContentPillar(repository, assignments).execute({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: first.id,
      pillarId: pillar.id,
    });
    expect(deleted).toMatchObject({ active: false, deletedAt: expect.any(Date) });
    await expect(
      new DeleteContentPillar(repository, assignments).execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: first.id,
        pillarId: pillar.id,
      }),
    ).resolves.toMatchObject({ id: pillar.id, deletedAt: expect.any(Date) });
    await expect(
      new ListContentPillars(repository).execute({
        workspaceId: owner.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: first.id,
      }),
    ).resolves.toEqual([]);
    await expect(
      client.contentPillar.create({
        data: {
          workspaceId: owner.workspace.id,
          bunshinId: first.id,
          title: 'bad weight',
          weight: 0,
        },
      }),
    ).rejects.toThrow();
    await expect(
      client.contentPillar.create({
        data: {
          workspaceId: owner.workspace.id,
          bunshinId: outsider.workspace.id,
          title: 'bad scope',
          weight: 1,
        },
      }),
    ).rejects.toThrow();
  });

  it('allows an organization service member to plan without campaigns, while isolating the scope', async () => {
    const user = await client.user.create({ data: { displayName: 'Service planner' } });
    const other = await client.user.create({ data: { displayName: 'Other planner' } });
    const workspace = await client.workspace.create({
      data: {
        type: 'ORGANIZATION',
        name: 'Planning service',
        memberships: {
          create: [
            { userId: user.id, role: 'MEMBER' },
            { userId: other.id, role: 'ADMIN' },
          ],
        },
      },
    });
    const group = await client.group.create({
      data: {
        workspaceId: workspace.id,
        name: 'Planning group',
        memberships: {
          create: {
            workspaceId: workspace.id,
            userId: user.id,
            role: 'PARTICIPANT',
            status: 'ACTIVE',
            consentedAt: new Date(),
          },
        },
      },
    });
    const bunshin = await client.bunshin.create({
      data: {
        workspaceId: workspace.id,
        groupId: group.id,
        ownerUserId: user.id,
        name: 'Service planner',
        slug: `service-planner-${randomUUID()}`,
        type: 'COPY',
        objectiveSummary: 'Share',
        audienceSummary: 'Friends',
        personalitySummary: 'Friendly',
      },
    });
    const repository = new PrismaCampaignRepository(client);
    const input = {
      workspaceId: workspace.id,
      groupId: group.id,
      actorUserId: user.id,
      bunshinId: bunshin.id,
      from: new Date('2026-09-01'),
      to: new Date('2026-09-07'),
    };
    await expect(new CampaignService(repository).listPlanningContexts(input)).resolves.toEqual([]);
    for (const change of [
      { groupId: randomUUID() },
      { groupId: null },
      { actorUserId: other.id },
      { workspaceId: randomUUID() },
    ]) {
      await expect(
        new CampaignService(repository).listPlanningContexts({ ...input, ...change }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
    await client.groupMembership.update({
      where: { groupId_userId: { groupId: group.id, userId: user.id } },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
    await expect(new CampaignService(repository).listPlanningContexts(input)).rejects.toMatchObject(
      { code: 'NOT_FOUND' },
    );
  });

  it('persists scoped Weekly Plans with local dates, pillars, and immutable transitions', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Plan Owner' });
    const bunshin = await new PrismaBunshinRepository(client).create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Planner',
      slug: `planner-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const assignments = new PrismaBunshinCapabilityAssignmentRepository(client);
    await assignments.assign({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: bunshin.id,
      capabilityType: 'SOCIAL',
    });
    const pillar = await new CreateContentPillar(
      new PrismaContentPillarRepository(client),
      assignments,
    ).execute({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      bunshinId: bunshin.id,
      title: '教育',
      weight: 50,
    });
    const profile = await new CreateSocialProfile(
      new PrismaSocialProfileRepository(client),
      assignments,
    ).execute({
      ...ownerScope(owner, bunshin.id),
      platform: 'X',
      purpose: '週間計画',
      postingFrequency: 'WEEKLY',
      preferredFormats: ['TEXT'],
    });
    const strategyRepository = new PrismaSocialAccountStrategyRepository(client);
    const strategy = await new CreateSocialAccountStrategy(strategyRepository, assignments).execute(
      {
        ...ownerScope(owner, bunshin.id),
        socialProfileId: profile.id,
        platform: 'X',
        goal: 'BRAND_AWARENESS',
        availableMinutes: 5,
        destinationType: 'PROFILE',
        concept: '認知を広げる',
        positioning: '専門家',
        targetSummary: '初めて知る人',
        profileDraft: 'プロフィール',
        ctaStrategy: '詳細を見る',
        postingPolicy: '週次',
      },
    );
    const approvedStrategy = await new ApproveSocialAccountStrategy(
      strategyRepository,
      assignments,
    ).execute({ ...ownerScope(owner, bunshin.id), strategyId: strategy.id });
    const repository = new PrismaWeeklyPlanRepository(client);
    const generated = await new CreateGeneratedWeeklyPlan(repository, assignments).execute({
      ...ownerScope(owner, bunshin.id),
      socialProfileId: profile.id,
      strategyId: approvedStrategy.id,
      strategyGoal: approvedStrategy.goal,
      weekStartDate: '2026-08-10',
      timezone: 'Asia/Tokyo',
      strategySummary: 'AI生成戦略',
      items: [
        {
          scheduledDate: '2026-08-11',
          contentPillarId: pillar.id,
          goal: '学び',
          angle: '失敗から学ぶ',
          recommendedFormat: 'TEXT',
          notes: null,
          campaignId: null,
          classification: 'ORGANIC',
        },
      ],
    });
    expect(generated).toMatchObject({
      status: 'DRAFT',
      socialProfileId: profile.id,
      strategyId: approvedStrategy.id,
      strategyGoal: approvedStrategy.goal,
      strategySummary: 'AI生成戦略',
      items: [{ scheduledDate: '2026-08-11', contentPillarId: pillar.id }],
    });
    const outsider = await accounts.execute({ displayName: 'Plan Outsider' });
    await expect(
      repository.createGeneratedPlan({
        workspaceId: owner.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: bunshin.id,
        socialProfileId: profile.id,
        strategyId: approvedStrategy.id,
        strategyGoal: approvedStrategy.goal,
        weekStartDate: '2026-08-03',
        timezone: 'Asia/Tokyo',
        strategySummary: 'scope外',
        items: [
          {
            scheduledDate: '2026-08-04',
            contentPillarId: pillar.id,
            goal: 'scope外',
            angle: 'scope外',
            recommendedFormat: 'TEXT',
            notes: null,
            campaignId: null,
            classification: 'ORGANIC',
          },
        ],
      }),
    ).resolves.toBeNull();
    expect(
      await client.weeklyPlan.count({
        where: { bunshinId: bunshin.id, weekStartDate: new Date('2026-08-03T00:00:00.000Z') },
      }),
    ).toBe(0);
    const plan = await new CreateWeeklyPlan(repository, assignments).execute({
      ...ownerScope(owner, bunshin.id),
      weekStartDate: '2026-08-17',
      timezone: 'Asia/Tokyo',
    });
    await expect(
      new CreateWeeklyPlan(repository, assignments).execute({
        ...ownerScope(owner, bunshin.id),
        weekStartDate: '2026-08-17',
        timezone: 'Asia/Tokyo',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(
      new CreateWeeklyPlanItem(repository, assignments).execute({
        ...ownerScope(owner, bunshin.id),
        weeklyPlanId: plan.id,
        scheduledDate: '2026-08-24',
        contentPillarId: pillar.id,
        goal: '範囲外',
        angle: '範囲外',
        recommendedFormat: 'SLIDE',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    const withItem = await new CreateWeeklyPlanItem(repository, assignments).execute({
      ...ownerScope(owner, bunshin.id),
      weeklyPlanId: plan.id,
      scheduledDate: '2026-08-18',
      contentPillarId: pillar.id,
      goal: '教育',
      angle: '初心者',
      recommendedFormat: 'TEXT',
    });
    expect(withItem.items[0]).toMatchObject({
      scheduledDate: '2026-08-18',
      contentPillarId: pillar.id,
      recommendedFormat: 'TEXT',
    });
    const confirmed = await new ConfirmWeeklyPlan(repository, assignments).execute({
      ...ownerScope(owner, bunshin.id),
      weeklyPlanId: plan.id,
    });
    expect(confirmed.status).toBe('CONFIRMED');
    await expect(
      new ConfirmWeeklyPlan(repository, assignments).execute({
        ...ownerScope(owner, bunshin.id),
        weeklyPlanId: plan.id,
      }),
    ).resolves.toMatchObject({ status: 'CONFIRMED' });
    await expect(
      repository.updatePlan({
        ...ownerScope(owner, bunshin.id),
        weeklyPlanId: plan.id,
        strategySummary: '変更',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    const contentPillars = new PrismaContentPillarRepository(client);
    await expect(
      new DeactivateContentPillar(contentPillars, assignments).execute({
        ...ownerScope(owner, bunshin.id),
        pillarId: pillar.id,
      }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'content pillar is referenced by a confirmed weekly plan',
    });
    await expect(
      new DeleteContentPillar(contentPillars, assignments).execute({
        ...ownerScope(owner, bunshin.id),
        pillarId: pillar.id,
      }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'content pillar is referenced by a confirmed weekly plan',
    });
    await expect(
      new ExpireWeeklyPlan(repository, assignments).execute({
        ...ownerScope(owner, bunshin.id),
        weeklyPlanId: plan.id,
      }),
    ).resolves.toMatchObject({ status: 'EXPIRED' });
    await expect(
      new DeactivateContentPillar(contentPillars, assignments).execute({
        ...ownerScope(owner, bunshin.id),
        pillarId: pillar.id,
      }),
    ).resolves.toMatchObject({ active: false });
  });

  it('persists Daily Mission and content atomically with date uniqueness and transitions', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Mission Owner' });
    const bunshin = await new PrismaBunshinRepository(client).create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Mission Bunshin',
      slug: `mission-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const assignments = new PrismaBunshinCapabilityAssignmentRepository(client);
    await assignments.assign({
      ...ownerScope(owner, bunshin.id),
      capabilityType: 'SOCIAL',
    });
    const generations = new PrismaDailyMissionGenerationRepository(client);
    const generationInput = {
      ...ownerScope(owner, bunshin.id),
      missionDate: '2026-08-18',
      idempotencyKey: randomUUID(),
    };
    const claimed = await generations.claim(generationInput);
    expect(claimed.acquired).toBe(true);
    await expect(generations.claim(generationInput)).resolves.toMatchObject({ acquired: false });
    await expect(
      generations.claim({ ...generationInput, idempotencyKey: randomUUID() }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await generations.fail({
      ...ownerScope(owner, bunshin.id),
      id: claimed.record.id,
      errorCategory: 'RATE_LIMIT',
    });
    await expect(
      generations.claim({ ...generationInput, idempotencyKey: randomUUID() }),
    ).resolves.toMatchObject({ acquired: true });
    const repository = new PrismaDailyMissionRepository(client);
    const create = new CreateDailyMission(repository, assignments);
    const input = {
      ...ownerScope(owner, bunshin.id),
      missionDate: '2026-08-19',
      format: 'SLIDE' as const,
      estimatedMinutes: 5,
      topic: '基礎',
      angle: '3手',
      reason: '初心者向け',
      assistanceLevel: 'GUIDED' as const,
      content: {
        topic: '基礎',
        angle: '3手',
        reason: '初心者向け',
        estimatedMinutes: 5,
        slides: [
          { index: 1, role: 'HOOK', headline: '開始', body: '本文' },
          { index: 2, role: 'CTA', headline: '行動', body: '本文' },
        ],
        caption: 'caption',
        hashtags: [],
      },
      generationContext: {
        generatedAt: new Date('2026-08-19T01:00:00.000Z'),
        payload: {
          personality: null,
          selectedMemories: [],
          knowledge: [],
          socialProfile: { id: 'profile-snapshot' },
          strategy: { id: 'strategy-snapshot', version: 1 },
          weeklyPlan: { id: 'plan-snapshot' },
          contentPillar: { id: 'pillar-snapshot' },
          productPack: null,
          trendCandidates: [],
          promptVersion: 'daily-mission-v1',
          provider: 'openai',
          model: 'gpt-test',
          quality: { verdict: 'PASS' as const, issueCodes: [], repairCount: 0 },
        },
      },
    };
    const created = await create.execute(input);
    expect(created).toMatchObject({
      missionDate: '2026-08-19',
      status: 'GENERATED',
      assistanceLevel: 'GUIDED',
      content: expect.objectContaining({ topic: '基礎' }),
    });
    const snapshots = new PrismaGenerationContextSnapshotRepository(client);
    const snapshot = await new GetGenerationContextSnapshot(snapshots).execute({
      ...ownerScope(owner, bunshin.id),
      dailyMissionId: created.id,
    });
    expect(snapshot).toMatchObject({
      dailyMissionId: created.id,
      schemaVersion: 1,
      generatedAt: new Date('2026-08-19T01:00:00.000Z'),
    });
    await expect(
      new RecordGenerationContextSnapshot(snapshots).execute({
        ...ownerScope(owner, bunshin.id),
        dailyMissionId: created.id,
        payload: snapshot.payload,
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    const snapshotOutsider = await accounts.execute({ displayName: 'Snapshot Outsider' });
    await expect(
      new GetGenerationContextSnapshot(snapshots).execute({
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        actorUserId: snapshotOutsider.user.id,
        dailyMissionId: created.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const snapshotWorkspaceMember = await client.user.create({
      data: { displayName: 'Snapshot Workspace Member' },
    });
    await client.workspaceMembership.create({
      data: {
        workspaceId: owner.workspace.id,
        userId: snapshotWorkspaceMember.id,
        role: 'MEMBER',
      },
    });
    await expect(
      new GetGenerationContextSnapshot(snapshots).execute({
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        actorUserId: snapshotWorkspaceMember.id,
        dailyMissionId: created.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const engagement = new PrismaMissionEngagementRepository(client);
    await expect(
      new GetMissionDecision(engagement).execute({
        ...ownerScope(owner, bunshin.id),
        dailyMissionId: created.id,
      }),
    ).resolves.toMatchObject({ decision: 'PENDING', decidedAt: null });
    const decide = new DecideMission(repository, assignments, engagement);
    const accepted = await decide.execute({
      ...ownerScope(owner, bunshin.id),
      dailyMissionId: created.id,
      decision: 'ACCEPTED',
      idempotencyKey: 'accept-once',
    });
    expect(accepted.decision).toMatchObject({ decision: 'ACCEPTED', decidedAt: expect.any(Date) });
    await decide.execute({
      ...ownerScope(owner, bunshin.id),
      dailyMissionId: created.id,
      decision: 'ACCEPTED',
      idempotencyKey: 'accept-once',
    });
    const record = new RecordMissionActivity(repository, assignments, engagement);
    await record.execute({
      ...ownerScope(owner, bunshin.id),
      dailyMissionId: created.id,
      type: 'COPIED_SLIDE',
      idempotencyKey: 'copy-slide-once',
      metadata: { slideIndex: 1 },
    });
    await record.execute({
      ...ownerScope(owner, bunshin.id),
      dailyMissionId: created.id,
      type: 'COPIED_SLIDE',
      idempotencyKey: 'copy-slide-once',
      metadata: { slideIndex: 1 },
    });
    await expect(
      new ListMissionActivities(engagement).execute({
        ...ownerScope(owner, bunshin.id),
        dailyMissionId: created.id,
      }),
    ).resolves.toHaveLength(2);
    await expect(
      record.execute({
        ...ownerScope(owner, bunshin.id),
        dailyMissionId: created.id,
        type: 'COPIED_SLIDE',
        idempotencyKey: 'copy-slide-once',
        metadata: { slideIndex: 2 },
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    const outcomes = new PrismaMissionOutcomeRepository(client);
    const manualPost = new RecordManualPost(repository, assignments, outcomes);
    await manualPost.execute({
      ...ownerScope(owner, bunshin.id),
      dailyMissionId: created.id,
      platform: 'X',
      postedAt: new Date('2026-08-20T01:00:00Z'),
      idempotencyKey: 'posted-once',
    });
    await manualPost.execute({
      ...ownerScope(owner, bunshin.id),
      dailyMissionId: created.id,
      platform: 'X',
      postedAt: new Date('2026-08-20T01:00:00Z'),
      idempotencyKey: 'posted-once',
    });
    await expect(
      new GetPostRecord(outcomes).execute({
        ...ownerScope(owner, bunshin.id),
        dailyMissionId: created.id,
      }),
    ).resolves.toMatchObject({ source: 'MANUAL', externalPostId: null });
    const missionFeedback = new RecordMissionFeedback(repository, assignments, outcomes);
    await missionFeedback.execute({
      ...ownerScope(owner, bunshin.id),
      dailyMissionId: created.id,
      rating: 'GOOD',
      idempotencyKey: 'feedback-good-once',
    });
    await missionFeedback.execute({
      ...ownerScope(owner, bunshin.id),
      dailyMissionId: created.id,
      rating: 'BAD',
      idempotencyKey: 'feedback-bad-once',
    });
    await expect(
      new GetMissionFeedback(outcomes).execute({
        ...ownerScope(owner, bunshin.id),
        dailyMissionId: created.id,
      }),
    ).resolves.toMatchObject({ rating: 'BAD' });
    const outsider = await accounts.execute({ displayName: 'Mission Outsider' });
    await expect(
      generations.claim({
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        actorUserId: outsider.user.id,
        missionDate: '2026-08-20',
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      new GetMissionDecision(engagement).execute({
        workspaceId: owner.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: bunshin.id,
        dailyMissionId: created.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      new GetPostRecord(outcomes).execute({
        workspaceId: owner.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: bunshin.id,
        dailyMissionId: created.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const otherBunshin = await new PrismaBunshinRepository(client).create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Other Mission Bunshin',
      slug: `other-mission-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    await expect(
      new GetMissionDecision(engagement).execute({
        ...ownerScope(owner, otherBunshin.id),
        dailyMissionId: created.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(create.execute(input)).rejects.toMatchObject({ code: 'CONFLICT' });
    const completed = await new TransitionDailyMission(repository, assignments).execute({
      ...ownerScope(owner, bunshin.id),
      dailyMissionId: created.id,
      status: 'COMPLETED',
    });
    expect(completed.completedAt).toBeInstanceOf(Date);
    await expect(
      new TransitionDailyMission(repository, assignments).execute({
        ...ownerScope(owner, bunshin.id),
        dailyMissionId: created.id,
        status: 'VIEWED',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await assignments.setStatus({
      ...ownerScope(owner, bunshin.id),
      capabilityType: 'SOCIAL',
      status: 'SUSPENDED',
    });
    await expect(
      new ListDailyMissions(repository).execute(ownerScope(owner, bunshin.id)),
    ).resolves.toHaveLength(1);
  });

  it('persists trend evidence and candidates within Workspace and Bunshin boundaries', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Trend Owner' });
    const outsider = await accounts.execute({ displayName: 'Trend Outsider' });
    const bunshins = new PrismaBunshinRepository(client);
    const bunshin = await bunshins.create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Trend Bunshin',
      slug: `trend-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const assignments = new PrismaBunshinCapabilityAssignmentRepository(client);
    await assignments.assign({ ...ownerScope(owner, bunshin.id), capabilityType: 'SOCIAL' });
    const profile = await new CreateSocialProfile(
      new PrismaSocialProfileRepository(client),
      assignments,
    ).execute({
      ...ownerScope(owner, bunshin.id),
      platform: 'YOUTUBE_SHORTS',
      purpose: 'Trend videos',
      postingFrequency: 'WEEKLY',
      preferredFormats: ['LIVE_ACTION'],
    });
    const repository = new PrismaTrendResearchRepository(client);
    const completedAt = new Date();
    const expiresAt = new Date(completedAt.getTime() + 7 * 86_400_000);
    const periodStart = completedAt.toISOString().slice(0, 10);
    const periodEnd = expiresAt.toISOString().slice(0, 10);
    const created = await new CreateCompletedTrendResearch(repository, assignments).execute({
      ...ownerScope(owner, bunshin.id),
      socialProfileId: profile.id,
      platform: 'YOUTUBE_SHORTS',
      periodStart,
      periodEnd,
      queryVersion: 'weekly-v1',
      providerKey: 'test',
      completedAt,
      expiresAt,
      evidence: [
        {
          key: 'e1',
          sourceType: 'OFFICIAL_API',
          sourceUrl: 'https://example.com/video',
          sourceTitle: 'Source',
          retrievedAt: completedAt,
          summary: 'Summary',
          evidenceHash: 'a'.repeat(64),
          expiresAt,
        },
      ],
      candidates: [
        {
          platform: 'YOUTUBE_SHORTS',
          topic: 'Idea',
          hook: 'Hook',
          whyNow: 'Now',
          fitReason: 'Fit',
          suggestedFormat: 'LIVE_ACTION',
          estimatedMinutes: 10,
          freshnessScore: 90,
          fitScore: 80,
          feasibilityScore: 70,
          safetyStatus: 'SAFE',
          expiresAt,
          evidenceKeys: ['e1'],
        },
      ],
    });
    expect(created.candidates[0]?.evidenceIds).toEqual([created.evidence[0]?.id]);
    const mission = await new CreateDailyMission(
      new PrismaDailyMissionRepository(client),
      assignments,
    ).execute({
      ...ownerScope(owner, bunshin.id),
      socialProfileId: profile.id,
      missionDate: periodStart,
      format: 'LIVE_ACTION',
      estimatedMinutes: 10,
      topic: 'Idea',
      angle: 'Hookから伝える',
      reason: '根拠のある今週の話題',
      trendCandidateId: created.candidates[0]!.id,
      content: {
        topic: 'Idea',
        estimatedMinutes: 10,
        shootingInstruction: 'スマートフォンで撮影する',
        script: [
          { seconds: '0-3', role: 'HOOK', text: 'Hook' },
          { seconds: '4-10', role: 'CTA', text: '続きを確認してください' },
        ],
        caption: '今週の話題を紹介します',
      },
    });
    expect(mission.trendContext).toMatchObject({
      candidateId: created.candidates[0]!.id,
      snapshot: {
        candidate: { topic: 'Idea', platform: 'YOUTUBE_SHORTS', format: 'LIVE_ACTION' },
        evidence: [
          {
            sourceUrl: 'https://example.com/video',
            sourceTitle: 'Source',
            summary: 'Summary',
          },
        ],
      },
    });
    await expect(
      new GetDailyMission(new PrismaDailyMissionRepository(client)).execute({
        workspaceId: outsider.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: bunshin.id,
        dailyMissionId: mission.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      new ListActiveTrendIdeas(repository).execute({
        ...ownerScope(owner, bunshin.id),
        socialProfileId: profile.id,
        at: completedAt,
      }),
    ).resolves.toHaveLength(1);
    await expect(
      new ListActiveTrendIdeas(repository).execute({
        workspaceId: outsider.workspace.id,
        actorUserId: outsider.user.id,
        bunshinId: bunshin.id,
        socialProfileId: profile.id,
        at: completedAt,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const sibling = await bunshins.create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Sibling Trend',
      slug: `sibling-trend-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'O',
      audienceSummary: 'A',
      personalitySummary: 'P',
    });
    await expect(
      new ListActiveTrendIdeas(repository).execute({
        ...ownerScope(owner, sibling.id),
        socialProfileId: profile.id,
        at: completedAt,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      new CreateCompletedTrendResearch(repository, assignments).execute({
        ...ownerScope(owner, bunshin.id),
        socialProfileId: profile.id,
        platform: 'YOUTUBE_SHORTS',
        periodStart,
        periodEnd,
        queryVersion: 'weekly-v1',
        providerKey: 'test',
        completedAt,
        expiresAt,
        evidence: [
          {
            key: 'e1',
            sourceType: 'OFFICIAL_API',
            sourceUrl: 'https://example.com/video',
            sourceTitle: 'Source',
            retrievedAt: completedAt,
            summary: 'Summary',
            evidenceHash: 'a'.repeat(64),
            expiresAt,
          },
        ],
        candidates: [
          {
            platform: 'YOUTUBE_SHORTS',
            topic: 'Idea',
            hook: 'Hook',
            whyNow: 'Now',
            fitReason: 'Fit',
            suggestedFormat: 'LIVE_ACTION',
            estimatedMinutes: 10,
            freshnessScore: 90,
            fitScore: 80,
            feasibilityScore: 70,
            safetyStatus: 'SAFE',
            expiresAt,
            evidenceKeys: ['e1'],
          },
        ],
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });
  it('does not leave memberships after a failed invitation reservation or registration', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Invitation owner' });
    const first = await accounts.execute({ displayName: 'First invitee' });
    const second = await accounts.execute({ displayName: 'Second invitee' });
    const workspace = await client.workspace.create({
      data: {
        type: 'ORGANIZATION',
        name: 'Atomic invitation tests',
        memberships: { create: { userId: owner.user.id, role: 'OWNER' } },
      },
    });
    const service = new GroupParticipationService(new PrismaGroupParticipationRepository(client));
    const scope = { workspaceId: workspace.id, actorUserId: owner.user.id };
    const group = await service.createGroup({ ...scope, name: 'Invitation group' });
    const now = new Date();
    const invite = () =>
      service.createInvitation({
        ...scope,
        groupId: group.id,
        tokenHash: randomUUID().replaceAll('-', '').padEnd(64, 'a'),
        expiresAt: new Date(now.getTime() + 60_000),
      });
    const input = (actorUserId: string, tokenHash: string) => ({
      workspaceId: workspace.id,
      actorUserId,
      tokenHash,
      now,
    });
    const last = await invite();
    let waiting = 0;
    let release: () => void = () => undefined;
    const ready = new Promise<void>((resolve) => {
      release = resolve;
    });
    const racing = client.$extends({
      query: {
        groupInvitation: {
          async updateMany({ args, query }) {
            if (++waiting === 2) release();
            await ready;
            return query(args);
          },
        },
      },
    }) as unknown as PrismaClient;
    const accept = new PrismaGroupParticipationRepository(racing);
    const results = await Promise.all([
      accept.acceptInvitation(input(first.user.id, last.tokenHash)),
      accept.acceptInvitation(input(second.user.id, last.tokenHash)),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const loser = results[0] ? second.user.id : first.user.id;
    const loserMembership = () =>
      client.workspaceMembership.findFirst({ where: { workspaceId: workspace.id, userId: loser } });
    expect(await loserMembership()).toBeNull();

    const disabled = await invite();
    const disableBeforeReservation = client.$extends({
      query: {
        groupInvitation: {
          async updateMany({ args, query }) {
            await client.groupInvitation.update({
              where: { id: disabled.id },
              data: { status: 'REVOKED' },
            });
            return query(args);
          },
        },
      },
    }) as unknown as PrismaClient;
    expect(
      await new PrismaGroupParticipationRepository(disableBeforeReservation).acceptInvitation(
        input(loser, disabled.tokenHash),
      ),
    ).toBeNull();
    expect(await loserMembership()).toBeNull();

    const rollback = await invite();
    const failRegistration = client.$extends({
      query: {
        groupMembership: {
          upsert() {
            throw new Error('Simulated registration failure');
          },
        },
      },
    }) as unknown as PrismaClient;
    await expect(
      new PrismaGroupParticipationRepository(failRegistration).acceptInvitation(
        input(loser, rollback.tokenHash),
      ),
    ).rejects.toThrow('Simulated registration failure');
    expect(await loserMembership()).toBeNull();
    expect(await client.groupInvitation.findUnique({ where: { id: rollback.id } })).toMatchObject({
      status: 'ACTIVE',
      usedCount: 0,
    });
  });

  it('keeps group consent and invitations isolated by Workspace', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Group Owner' });
    const participant = await accounts.execute({ displayName: 'Group Participant' });
    const other = await accounts.execute({ displayName: 'Other Workspace User' });
    const organization = await client.workspace.create({
      data: {
        type: 'ORGANIZATION',
        name: `Organization ${randomUUID()}`,
        memberships: { create: { userId: owner.user.id, role: 'OWNER' } },
      },
    });
    const service = new GroupParticipationService(new PrismaGroupParticipationRepository(client));
    const group = await service.createGroup({
      workspaceId: organization.id,
      actorUserId: owner.user.id,
      name: '先行テスト参加者',
    });
    await expect(
      client.groupMembership.findUnique({
        where: { groupId_userId: { groupId: group.id, userId: owner.user.id } },
      }),
    ).resolves.toMatchObject({
      workspaceId: organization.id,
      groupId: group.id,
      userId: owner.user.id,
      role: 'MANAGER',
      status: 'ACTIVE',
    });
    const tokenHash = randomUUID().replaceAll('-', '').padEnd(64, 'a');
    await service.createInvitation({
      workspaceId: organization.id,
      actorUserId: owner.user.id,
      groupId: group.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await expect(
      service.acceptInvitation({
        workspaceId: other.workspace.id,
        actorUserId: other.user.id,
        tokenHash,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const joined = await service.acceptInvitation({
      workspaceId: organization.id,
      actorUserId: participant.user.id,
      tokenHash,
    });
    expect(joined).toMatchObject({
      workspaceId: organization.id,
      groupId: group.id,
      userId: participant.user.id,
      status: 'ACTIVE',
    });
    expect(joined.consentedAt).toBeInstanceOf(Date);
    await expect(
      service.acceptInvitation({
        workspaceId: organization.id,
        actorUserId: other.user.id,
        tokenHash,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const left = await service.leaveGroup({
      workspaceId: organization.id,
      actorUserId: participant.user.id,
      groupId: group.id,
    });
    expect(left.status).toBe('REVOKED');
    await expect(
      service.listMemberships({
        workspaceId: organization.id,
        actorUserId: other.user.id,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('automatically enrolls Manaberu invitation accepters with an internal seat, without starting AI', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Manaberu invite owner' });
    const invitees = await Promise.all(
      Array.from({ length: 4 }, (_, index) =>
        accounts.execute({ displayName: `Manaberu invitee ${index + 1}` }),
      ),
    );
    const organization = await client.workspace.create({
      data: {
        type: 'ORGANIZATION',
        name: `Manaberu invite organization ${randomUUID()}`,
        memberships: { create: { userId: owner.user.id, role: 'OWNER' } },
      },
    });
    const group = await client.group.create({
      data: { workspaceId: organization.id, name: `Manaberu invite group ${randomUUID()}` },
    });
    const configuration = await client.serviceConfiguration.create({
      data: {
        workspaceId: organization.id,
        groupId: group.id,
        slug: 'manaberu-style',
        displayName: 'マナベルスタイル',
        description: 'Internal invitation admission integration test',
        operatorName: 'Operator',
        createdByUserId: owner.user.id,
        updatedByUserId: owner.user.id,
      },
    });
    await client.serviceRegistrationPolicy.create({
      data: {
        workspaceId: organization.id,
        groupId: group.id,
        configurationId: configuration.id,
        mode: 'INVITATION_ONLY',
        lineEnabled: true,
      },
    });
    const template = await client.programTemplate.create({
      data: {
        workspaceId: organization.id,
        ownerGroupId: group.id,
        name: 'Manaberu pilot fixture',
        description: 'Invitation admission fixture',
        category: 'TRAINING',
        targetAudience: 'Internal monitors',
        createdByUserId: owner.user.id,
      },
    });
    const version = await client.programTemplateVersion.create({
      data: {
        workspaceId: organization.id,
        programTemplateId: template.id,
        version: 1,
        definition: {},
        createdByUserId: owner.user.id,
      },
    });
    const program = await client.serviceProgram.create({
      data: {
        workspaceId: organization.id,
        groupId: group.id,
        programTemplateVersionId: version.id,
        displayName: 'Manaberu pilot fixture',
        description: 'Invitation admission fixture',
        status: 'SUSPENDED',
        settings: {
          moduleKey: 'AI_TRAINING_V1',
          personalLearningPilot: {
            enabled: false,
            enrollmentIds: [],
            participantControl: {
              version: 'PILOT_PARTICIPANT_CAP_V1',
              revision: 1,
              externalParticipantCap: 0,
              internalParticipantCap: 3,
              currentWave: 0,
              currentWaveCap: 0,
            },
          },
        },
        createdByUserId: owner.user.id,
      },
    });
    const offering = await client.programOffering.create({
      data: {
        workspaceId: organization.id,
        groupId: group.id,
        serviceProgramId: program.id,
        version: 1,
        status: 'ACTIVE',
        isFree: true,
        seller: 'SERVICE',
        priceOwner: 'SERVICE',
        paymentOwner: 'SERVICE',
        apiCostOwner: 'SERVICE',
        supportOwner: 'SERVICE',
        contentOwner: 'SERVICE',
        characterOwner: 'SERVICE',
        termsSnapshot: { participation: 'INVITATION_ONLY', supportModes: ['GUIDED'] },
        createdByUserId: owner.user.id,
      },
    });
    const service = new GroupParticipationService(new PrismaGroupParticipationRepository(client));

    const inviteTokens = [] as string[];
    for (const index of invitees.keys()) {
      const tokenHash = randomUUID()
        .replaceAll('-', '')
        .padEnd(64, String(index + 1));
      inviteTokens.push(tokenHash);
      await service.createInvitation({
        workspaceId: organization.id,
        actorUserId: owner.user.id,
        groupId: group.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 60_000),
      });
    }

    const outcomes = await Promise.allSettled(
      invitees.map((invitee, index) =>
        service.acceptInvitation({
          workspaceId: organization.id,
          actorUserId: invitee.user.id,
          tokenHash: inviteTokens[index]!,
        }),
      ),
    );
    const joined = outcomes.flatMap((outcome) =>
      outcome.status === 'fulfilled' && outcome.value ? [outcome.value] : [],
    );
    const rejected = outcomes.filter(
      (outcome) => outcome.status === 'rejected' || outcome.value === null,
    );
    expect(joined).toHaveLength(3);
    expect(rejected).toHaveLength(1);
    for (const outcome of rejected) {
      if (outcome.status === 'rejected') expect(outcome.reason).toMatchObject({ code: 'CONFLICT' });
    }
    for (const membership of joined) {
      expect(membership.status).toBe('ACTIVE');
      const enrollment = await client.programEnrollment.findFirstOrThrow({
        where: {
          workspaceId: organization.id,
          groupId: group.id,
          serviceProgramId: program.id,
          groupMembershipId: membership.id,
        },
      });
      expect(enrollment).toMatchObject({
        status: 'ACTIVE',
        supportMode: 'GUIDED',
        programOfferingId: offering.id,
        invitedByUserId: owner.user.id,
      });
    }
    const nonMembers = invitees.filter(
      (invitee) => !joined.some((membership) => membership.userId === invitee.user.id),
    );
    expect(nonMembers).toHaveLength(1);
    await expect(
      client.groupMembership.findUnique({
        where: {
          groupId_userId: { groupId: group.id, userId: nonMembers[0]!.user.id },
        },
      }),
    ).resolves.toBeNull();

    expect(
      await client.personalLearningPilotSeat.count({ where: { serviceProgramId: program.id } }),
    ).toBe(3);
    expect(
      await client.personalLearningPilotSeat.findMany({
        where: { serviceProgramId: program.id },
        orderBy: { seatNumber: 'asc' },
        select: { kind: true, cohort: true, seatNumber: true },
      }),
    ).toEqual([
      { kind: 'INTERNAL', cohort: 'INTERNAL', seatNumber: 1 },
      { kind: 'INTERNAL', cohort: 'INTERNAL', seatNumber: 2 },
      { kind: 'INTERNAL', cohort: 'INTERNAL', seatNumber: 3 },
    ]);
    expect(
      await client.aiTrainingUsageConsent.count({
        where: { workspaceId: organization.id, groupId: group.id },
      }),
    ).toBe(0);
    const consentMembership = joined[0]!;
    const consentEnrollment = await client.programEnrollment.findFirstOrThrow({
      where: {
        workspaceId: organization.id,
        groupId: group.id,
        serviceProgramId: program.id,
        groupMembershipId: consentMembership.id,
      },
      select: { id: true },
    });
    await client.aiTrainingUsageConsent.createMany({
      data: ['AI_TRAINING_EXTERNAL_AI_V1', 'AI_TRAINING_EXTERNAL_AI_V2'].map((consentVersion) => ({
        workspaceId: organization.id,
        groupId: group.id,
        programEnrollmentId: consentEnrollment.id,
        groupMembershipId: consentMembership.id,
        userId: consentMembership.userId,
        consentVersion,
        textDigest: 'a'.repeat(64),
      })),
    });
    expect(
      await client.aiTrainingUsageConsent.findMany({
        where: {
          workspaceId: organization.id,
          groupId: group.id,
          programEnrollmentId: consentEnrollment.id,
        },
        orderBy: { consentVersion: 'asc' },
        select: { consentVersion: true },
      }),
    ).toEqual([
      { consentVersion: 'AI_TRAINING_EXTERNAL_AI_V1' },
      { consentVersion: 'AI_TRAINING_EXTERNAL_AI_V2' },
    ]);
    expect(
      await client.serviceProgram.findUniqueOrThrow({ where: { id: program.id } }),
    ).toMatchObject({
      status: 'SUSPENDED',
      settings: { personalLearningPilot: { enabled: false } },
    });
    expect(
      await client.programAuditLog.count({
        where: {
          groupId: group.id,
          resourceId: program.id,
          action: 'INVITATION_INTERNAL_ADMISSION',
        },
      }),
    ).toBe(3);
    const hassyGroup = await client.group.create({
      data: { workspaceId: organization.id, name: `Hassy invite group ${randomUUID()}` },
    });
    const hassyConfiguration = await client.serviceConfiguration.create({
      data: {
        workspaceId: organization.id,
        groupId: hassyGroup.id,
        slug: 'hassy',
        displayName: 'ハッシー',
        description: 'Hassy invitation isolation fixture',
        operatorName: 'Operator',
        createdByUserId: owner.user.id,
        updatedByUserId: owner.user.id,
      },
    });
    await client.serviceRegistrationPolicy.create({
      data: {
        workspaceId: organization.id,
        groupId: hassyGroup.id,
        configurationId: hassyConfiguration.id,
        mode: 'INVITATION_ONLY',
        lineEnabled: true,
      },
    });
    const hassyToken = randomUUID().replaceAll('-', '').padEnd(64, 'a');
    await service.createInvitation({
      workspaceId: organization.id,
      actorUserId: owner.user.id,
      groupId: hassyGroup.id,
      tokenHash: hassyToken,
      expiresAt: new Date(Date.now() + 60_000),
    });
    const hassyMember = await service.acceptInvitation({
      workspaceId: organization.id,
      actorUserId: invitees[3]!.user.id,
      tokenHash: hassyToken,
    });
    expect(hassyMember.status).toBe('ACTIVE');
    expect(
      await client.programEnrollment.count({
        where: { groupId: hassyGroup.id, groupMembershipId: hassyMember.id },
      }),
    ).toBe(0);
    expect(
      await client.personalLearningPilotSeat.count({ where: { groupId: hassyGroup.id } }),
    ).toBe(0);
  });

  it('keeps invite-only manual-approval participants pending until an operator approves them', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Manual invite owner' });
    const participant = await accounts.execute({ displayName: 'Manual invite participant' });
    const organization = await client.workspace.create({
      data: {
        type: 'ORGANIZATION',
        name: `Manual invite organization ${randomUUID()}`,
        memberships: { create: { userId: owner.user.id, role: 'OWNER' } },
      },
    });
    const group = await client.group.create({
      data: { workspaceId: organization.id, name: `Manual invite group ${randomUUID()}` },
    });
    const configuration = await client.serviceConfiguration.create({
      data: {
        workspaceId: organization.id,
        groupId: group.id,
        slug: `manual-invite-${randomUUID()}`,
        displayName: 'Manual invite service',
        description: 'Invitation-only with operator approval',
        operatorName: 'Operator',
        createdByUserId: owner.user.id,
        updatedByUserId: owner.user.id,
      },
    });
    await client.serviceRegistrationPolicy.create({
      data: {
        workspaceId: organization.id,
        groupId: group.id,
        configurationId: configuration.id,
        mode: 'INVITATION_APPROVAL_REQUIRED',
        lineEnabled: true,
      },
    });
    const service = new GroupParticipationService(new PrismaGroupParticipationRepository(client));
    const tokenHash = randomUUID().replaceAll('-', '').padEnd(64, 'b');
    await service.createInvitation({
      workspaceId: organization.id,
      actorUserId: owner.user.id,
      groupId: group.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    });

    const requested = await service.acceptInvitation({
      workspaceId: organization.id,
      actorUserId: participant.user.id,
      tokenHash,
    });

    expect(requested.status).toBe('PENDING_APPROVAL');
    await expect(
      client.groupMembershipAuditLog.findFirst({
        where: { groupId: group.id, groupMembershipId: requested.id },
        orderBy: { occurredAt: 'desc' },
      }),
    ).resolves.toMatchObject({ action: 'REQUESTED' });
    await expect(
      new PrismaServiceParticipationRepository(client).approve({
        workspaceId: organization.id,
        serviceId: group.id,
        groupMembershipId: requested.id,
        actorUserId: owner.user.id,
        reason: 'approved in integration test',
        now: new Date(),
      }),
    ).resolves.toMatchObject({ status: 'ACTIVE' });
  });

  it('allows an active Group Manager to invite only within that Group', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Permission Owner' });
    const manager = await accounts.execute({ displayName: 'Permission Manager' });
    const participant = await accounts.execute({ displayName: 'Permission Participant' });
    const systemAdmin = await accounts.execute({ displayName: 'Permission System Admin' });
    await client.platformAdmin.create({
      data: { userId: systemAdmin.user.id, role: 'SUPER_ADMIN' },
    });
    const organization = await client.workspace.create({
      data: {
        type: 'ORGANIZATION',
        name: `Permission Organization ${randomUUID()}`,
        memberships: { create: { userId: owner.user.id, role: 'OWNER' } },
      },
    });
    const service = new GroupParticipationService(new PrismaGroupParticipationRepository(client));
    const managedGroup = await service.createGroup({
      workspaceId: organization.id,
      actorUserId: owner.user.id,
      name: `Managed Group ${randomUUID()}`,
    });
    const otherGroup = await service.createGroup({
      workspaceId: organization.id,
      actorUserId: owner.user.id,
      name: `Other Group ${randomUUID()}`,
    });
    const managerToken = randomUUID().replaceAll('-', '').padEnd(64, 'b');
    await service.createInvitation({
      workspaceId: organization.id,
      actorUserId: owner.user.id,
      groupId: managedGroup.id,
      tokenHash: managerToken,
      role: 'MANAGER',
      expiresAt: new Date(Date.now() + 60_000),
    });
    await service.acceptInvitation({
      workspaceId: organization.id,
      actorUserId: manager.user.id,
      tokenHash: managerToken,
    });

    await expect(
      service.createInvitation({
        workspaceId: organization.id,
        actorUserId: manager.user.id,
        groupId: managedGroup.id,
        tokenHash: randomUUID().replaceAll('-', '').padEnd(64, 'c'),
        expiresAt: new Date(Date.now() + 60_000),
      }),
    ).resolves.toMatchObject({ groupId: managedGroup.id, role: 'PARTICIPANT' });
    await expect(
      service.createInvitation({
        workspaceId: organization.id,
        actorUserId: manager.user.id,
        groupId: otherGroup.id,
        tokenHash: randomUUID().replaceAll('-', '').padEnd(64, 'd'),
        expiresAt: new Date(Date.now() + 60_000),
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      service.createInvitation({
        workspaceId: organization.id,
        actorUserId: participant.user.id,
        groupId: managedGroup.id,
        tokenHash: randomUUID().replaceAll('-', '').padEnd(64, 'e'),
        expiresAt: new Date(Date.now() + 60_000),
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      service.createInvitation({
        workspaceId: organization.id,
        actorUserId: systemAdmin.user.id,
        groupId: managedGroup.id,
        tokenHash: randomUUID().replaceAll('-', '').padEnd(64, 'f'),
        role: 'MANAGER',
        expiresAt: new Date(Date.now() + 60_000),
      }),
    ).resolves.toMatchObject({ groupId: managedGroup.id, role: 'MANAGER' });

    const declinedToken = randomUUID().replaceAll('-', '').padEnd(64, '1');
    await service.createInvitation({
      workspaceId: organization.id,
      actorUserId: manager.user.id,
      groupId: managedGroup.id,
      tokenHash: declinedToken,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await expect(
      service.declineInvitation({
        workspaceId: organization.id,
        actorUserId: participant.user.id,
        tokenHash: declinedToken,
      }),
    ).resolves.toMatchObject({ status: 'DECLINED' });
    await expect(
      service.acceptInvitation({
        workspaceId: organization.id,
        actorUserId: systemAdmin.user.id,
        tokenHash: declinedToken,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('enforces the Platform Admin to Group Manager to Participant feature ceiling', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const platformAdmin = await accounts.execute({ displayName: 'Feature Platform Admin' });
    const readOnlyAdmin = await accounts.execute({ displayName: 'Feature Read Only' });
    const owner = await accounts.execute({ displayName: 'Feature Group Manager' });
    const participant = await accounts.execute({ displayName: 'Feature Participant' });
    const outsider = await accounts.execute({ displayName: 'Feature Outsider' });
    await client.platformAdmin.createMany({
      data: [
        { userId: platformAdmin.user.id, role: 'SUPER_ADMIN' },
        { userId: readOnlyAdmin.user.id, role: 'READ_ONLY' },
      ],
    });
    const organization = await client.workspace.create({
      data: {
        type: 'ORGANIZATION',
        name: `Feature Organization ${randomUUID()}`,
        memberships: { create: { userId: owner.user.id, role: 'OWNER' } },
      },
    });
    const groups = new GroupParticipationService(new PrismaGroupParticipationRepository(client));
    const group = await groups.createGroup({
      workspaceId: organization.id,
      actorUserId: owner.user.id,
      name: `Feature Group ${randomUUID()}`,
    });
    const participantMembership = await client.groupMembership.create({
      data: {
        workspaceId: organization.id,
        groupId: group.id,
        userId: participant.user.id,
        role: 'PARTICIPANT',
        status: 'ACTIVE',
        consentedAt: new Date(),
      },
    });
    await client.workspaceMembership.create({
      data: { workspaceId: organization.id, userId: participant.user.id, role: 'MEMBER' },
    });
    const service = new GroupFeatureEntitlementService(
      new PrismaGroupFeatureEntitlementRepository(client),
    );
    const policy = {
      workspaceId: organization.id,
      groupId: group.id,
      status: 'ENABLED' as const,
      dailyLimit: 5,
      monthlyLimit: 100,
      reason: '画像生成テストを許可',
      actorUserId: platformAdmin.user.id,
    };
    await service.setGroupPolicy({ ...policy, featureKey: 'SOCIAL' });
    await service.setGroupPolicy({ ...policy, featureKey: 'SOCIAL.IMAGE_GENERATION' });
    await expect(
      service.setGroupPolicy({
        ...policy,
        actorUserId: readOnlyAdmin.user.id,
        featureKey: 'BLOG',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const assignment = {
      workspaceId: organization.id,
      groupId: group.id,
      groupMembershipId: participantMembership.id,
      status: 'ENABLED' as const,
      dailyLimit: 3,
      monthlyLimit: 50,
      reason: 'テスト参加者へ割り当て',
      actorUserId: owner.user.id,
    };
    await service.setMemberAssignment({ ...assignment, featureKey: 'SOCIAL' });
    await service.setMemberAssignment({
      ...assignment,
      featureKey: 'SOCIAL.IMAGE_GENERATION',
    });
    await expect(
      service.setMemberAssignment({
        ...assignment,
        actorUserId: participant.user.id,
        featureKey: 'SOCIAL.IMAGE_GENERATION',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      service.setMemberAssignment({
        ...assignment,
        actorUserId: outsider.user.id,
        featureKey: 'SOCIAL.IMAGE_GENERATION',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      service.resolveAccess({
        workspaceId: organization.id,
        groupId: group.id,
        actorUserId: participant.user.id,
        featureKey: 'SOCIAL.IMAGE_GENERATION',
      }),
    ).resolves.toMatchObject({
      allowed: true,
      reason: 'ALLOWED',
      dailyLimit: 3,
      monthlyLimit: 50,
    });
    for (const operationKey of ['image-use-1', 'image-use-2', 'image-use-3']) {
      await expect(
        service.consumeAccess({
          workspaceId: organization.id,
          groupId: group.id,
          actorUserId: participant.user.id,
          featureKey: 'SOCIAL.IMAGE_GENERATION',
          operationKey,
          localDate: '2026-08-26',
        }),
      ).resolves.toMatchObject({ allowed: true });
    }
    await expect(
      service.consumeAccess({
        workspaceId: organization.id,
        groupId: group.id,
        actorUserId: participant.user.id,
        featureKey: 'SOCIAL.IMAGE_GENERATION',
        operationKey: 'image-use-3',
        localDate: '2026-08-26',
      }),
    ).resolves.toMatchObject({ allowed: true, alreadyConsumed: true, dailyUsed: 3 });
    await expect(
      service.consumeAccess({
        workspaceId: organization.id,
        groupId: group.id,
        actorUserId: participant.user.id,
        featureKey: 'SOCIAL.IMAGE_GENERATION',
        operationKey: 'image-use-4',
        localDate: '2026-08-26',
      }),
    ).resolves.toMatchObject({ allowed: false, reason: 'DAILY_LIMIT_REACHED', dailyUsed: 3 });
    await expect(
      client.groupFeatureUsageEvent.count({
        where: { groupMembershipId: participantMembership.id },
      }),
    ).resolves.toBe(3);
    await service.setGroupPolicy({
      ...policy,
      featureKey: 'SOCIAL',
      status: 'DISABLED',
      reason: '親機能を停止',
    });
    await expect(
      service.resolveAccess({
        workspaceId: organization.id,
        groupId: group.id,
        actorUserId: participant.user.id,
        featureKey: 'SOCIAL.IMAGE_GENERATION',
      }),
    ).resolves.toMatchObject({ allowed: false, reason: 'GROUP_NOT_ALLOWED' });
    await expect(client.groupFeatureAuditLog.count({ where: { groupId: group.id } })).resolves.toBe(
      5,
    );
  });

  it('keeps official product-pack management isolated by organization Workspace', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Pack Owner' });
    const outsider = await accounts.execute({ displayName: 'Pack Outsider' });
    const organization = await client.workspace.create({
      data: {
        type: 'ORGANIZATION',
        name: `Pack Organization ${randomUUID()}`,
        memberships: { create: { userId: owner.user.id, role: 'OWNER' } },
        groups: { create: { name: `Pack Group ${randomUUID()}` } },
      },
      include: { groups: true },
    });
    const service = new ProductPackService(new PrismaProductPackRepository(client));
    const pack = await service.createPack({
      workspaceId: organization.id,
      actorUserId: owner.user.id,
      groupId: organization.groups[0]!.id,
      name: '公式商品',
    });
    await expect(
      service.list({
        workspaceId: organization.id,
        actorUserId: outsider.user.id,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      service.get({
        workspaceId: outsider.workspace.id,
        actorUserId: owner.user.id,
        productPackId: (pack as { id: string }).id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('keeps personal evidence isolated by Workspace, User, and Bunshin', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Evidence Owner' });
    const outsider = await accounts.execute({ displayName: 'Evidence Outsider' });
    const bunshin = await new PrismaBunshinRepository(client).create({
      workspaceId: owner.workspace.id,
      actorUserId: owner.user.id,
      name: 'Evidence Bunshin',
      slug: `evidence-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const service = new AdvertisingSafetyService(new PrismaAdvertisingSafetyRepository(client));
    const evidence = await service.createEvidence({
      workspaceId: owner.workspace.id,
      bunshinId: bunshin.id,
      actorUserId: owner.user.id,
      type: 'USAGE',
      title: '利用経験',
      claim: '本人が利用した',
    });
    await expect(
      service.listEvidence({
        workspaceId: owner.workspace.id,
        bunshinId: bunshin.id,
        actorUserId: outsider.user.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      service.revokeEvidence({
        workspaceId: outsider.workspace.id,
        bunshinId: bunshin.id,
        actorUserId: owner.user.id,
        evidenceId: evidence.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('keeps campaign management and participation isolated by Workspace, User, and Bunshin', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Campaign Owner' });
    const participant = await accounts.execute({ displayName: 'Campaign Participant' });
    const organization = await client.workspace.create({
      data: {
        type: 'ORGANIZATION',
        name: `Campaign Organization ${randomUUID()}`,
        memberships: { create: { userId: owner.user.id, role: 'OWNER' } },
      },
    });
    const bunshin = await new PrismaBunshinRepository(client).create({
      workspaceId: participant.workspace.id,
      actorUserId: participant.user.id,
      name: 'Campaign Bunshin',
      slug: `campaign-${randomUUID()}`,
      type: 'COPY',
      objectiveSummary: 'Objective',
      audienceSummary: 'Audience',
      personalitySummary: 'Personality',
    });
    const service = new CampaignService(new PrismaCampaignRepository(client));
    await expect(
      service.listManaged({
        workspaceId: organization.id,
        actorUserId: participant.user.id,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      service.listAvailable({
        workspaceId: participant.workspace.id,
        actorUserId: owner.user.id,
        bunshinId: bunshin.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      service.listAvailable({
        workspaceId: owner.workspace.id,
        actorUserId: participant.user.id,
        bunshinId: bunshin.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const group = await client.group.create({
      data: { workspaceId: organization.id, name: `Planning Group ${randomUUID()}` },
    });
    await client.groupMembership.create({
      data: {
        workspaceId: organization.id,
        groupId: group.id,
        userId: participant.user.id,
        status: 'ACTIVE',
        consentedAt: new Date(),
      },
    });
    const pack = await client.productPack.create({
      data: {
        workspaceId: organization.id,
        groupId: group.id,
        name: `Planning Pack ${randomUUID()}`,
        status: 'ACTIVE',
      },
    });
    const version = await client.productPackVersion.create({
      data: {
        productPackId: pack.id,
        version: 1,
        status: 'PUBLISHED',
        summary: '公式商品',
        providerName: '公式店',
        targetCustomer: '初心者',
        facts: { price: '1000円' },
        faq: [],
        suitableFor: [],
        unsuitableFor: [],
        publishedAt: new Date(),
        createdByUserId: owner.user.id,
      },
    });
    await client.productPackAssignment.create({
      data: {
        workspaceId: organization.id,
        productPackId: pack.id,
        productPackVersionId: version.id,
        bunshinId: bunshin.id,
        consentedAt: new Date(),
        assignedByUserId: participant.user.id,
      },
    });
    const campaign = await client.campaign.create({
      data: {
        workspaceId: organization.id,
        groupId: group.id,
        productPackVersionId: version.id,
        name: '任意企画',
        theme: '正しい使い方',
        targetSummary: '初心者',
        participationLimit: 10,
        startsAt: new Date(Date.now() - 60_000),
        endsAt: new Date(Date.now() + 86_400_000),
        status: 'OPEN',
        createdByUserId: owner.user.id,
        participations: {
          create: {
            participantWorkspaceId: participant.workspace.id,
            userId: participant.user.id,
            bunshinId: bunshin.id,
            status: 'ACCEPTED',
            consentedAt: new Date(),
          },
        },
      },
    });
    await expect(
      service.listPlanningContexts({
        workspaceId: participant.workspace.id,
        groupId: randomUUID(),
        actorUserId: participant.user.id,
        bunshinId: bunshin.id,
        from: new Date(),
        to: new Date(Date.now() + 60_000),
      }),
    ).resolves.toEqual([]);
    await expect(
      service.listPlanningContexts({
        workspaceId: participant.workspace.id,
        groupId: group.id,
        actorUserId: participant.user.id,
        bunshinId: bunshin.id,
        from: new Date(),
        to: new Date(Date.now() + 60_000),
      }),
    ).resolves.toEqual([expect.objectContaining({ id: campaign.id })]);
    await service.decide({
      workspaceId: participant.workspace.id,
      actorUserId: participant.user.id,
      bunshinId: bunshin.id,
      campaignId: campaign.id,
      decision: 'WITHDRAWN',
    });
    await expect(
      service.listPlanningContexts({
        workspaceId: participant.workspace.id,
        actorUserId: participant.user.id,
        bunshinId: bunshin.id,
        from: new Date(),
        to: new Date(Date.now() + 60_000),
      }),
    ).resolves.toEqual([]);
  });
  it('serializes service video reservations and atomically rolls back or consumes them', async () => {
    const owner = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Video quota owner' });
    const group = await client.group.create({
      data: { workspaceId: owner.workspace.id, name: 'Video quota ' + randomUUID() },
    });
    const configuration = await client.serviceConfiguration.create({
      data: {
        workspaceId: owner.workspace.id,
        groupId: group.id,
        slug: 'quota-' + randomUUID(),
        displayName: 'Quota test',
        description: 'Integration test',
        operatorName: 'Test',
        createdByUserId: owner.user.id,
        updatedByUserId: owner.user.id,
      },
    });
    await client.serviceCommercialSetting.create({
      data: {
        workspaceId: owner.workspace.id,
        groupId: group.id,
        configurationId: configuration.id,
        planName: 'One video',
        status: 'ACTIVE',
        monthlyVideoGenerationLimit: 1,
        updatedByUserId: owner.user.id,
      },
    });
    const scope = {
      workspaceId: owner.workspace.id,
      groupId: group.id,
      videoProjectId: randomUUID(),
      projectRevision: 3,
    };
    await expect(
      client.$transaction(async (tx) => {
        await reserveVideoMedia(tx, scope);
        throw new Error('queue failed');
      }),
    ).rejects.toThrow('queue failed');
    expect(
      await client.serviceMediaGenerationReservation.count({ where: { groupId: group.id } }),
    ).toBe(0);
    const candidates = [scope, { ...scope, videoProjectId: randomUUID() }];
    const attempts = await Promise.allSettled(
      candidates.map((candidate) => client.$transaction((tx) => reserveVideoMedia(tx, candidate))),
    );
    expect(attempts.filter((attempt) => attempt.status === 'fulfilled')).toHaveLength(1);
    expect(attempts.filter((attempt) => attempt.status === 'rejected')).toHaveLength(1);
    const winner = candidates[attempts.findIndex((attempt) => attempt.status === 'fulfilled')]!;
    await client.$transaction((tx) => reserveVideoMedia(tx, winner));
    await client.$transaction((tx) => finishVideoMedia(tx, winner, 'CONSUMED'));
    await client.$transaction((tx) => finishVideoMedia(tx, winner, 'CONSUMED'));
    await client.$transaction((tx) => finishVideoMedia(tx, winner, 'RELEASED'));
    expect(
      await client.serviceMediaGenerationReservation.count({
        where: { groupId: group.id, status: 'CONSUMED' },
      }),
    ).toBe(1);
  });
  it('persists private image samples with unique request IDs and preserves deleted attempt counts', async () => {
    const owner = await new CreateUserWithPersonalWorkspace(
      new PrismaAccountUnitOfWork(client),
    ).execute({ displayName: 'Image sample owner' });
    const group = await client.group.create({
      data: { workspaceId: owner.workspace.id, name: 'Image samples' },
    });
    const bunshin = await client.bunshin.create({
      data: {
        workspaceId: owner.workspace.id,
        groupId: group.id,
        ownerUserId: owner.user.id,
        name: 'Image partner',
        slug: `sample-${randomUUID()}`,
        type: 'COPY',
        objectiveSummary: 'Image trial',
        audienceSummary: 'Owner',
        personalitySummary: 'Helpful',
      },
    });
    const data = {
      id: randomUUID(),
      workspaceId: owner.workspace.id,
      groupId: group.id,
      ownerUserId: owner.user.id,
      bunshinId: bunshin.id,
      inputHash: 'a'.repeat(64),
      layout: { headline: '紹介' },
      artDirection: '本と光',
      model: 'gpt-image-1',
      status: 'GENERATING',
    };
    const results = await Promise.allSettled([
      client.socialImageSample.create({ data }),
      client.socialImageSample.create({ data }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    await client.socialImageSample.update({
      where: { id: data.id },
      data: { status: 'DELETED', layout: {}, artDirection: '' },
    });
    expect(await client.socialImageSample.count({ where: { groupId: group.id } })).toBe(1);
    const tables = await client.$queryRaw<
      Array<{ relrowsecurity: boolean }>
    >`SELECT relrowsecurity FROM pg_class WHERE relname = 'social_image_samples'`;
    expect(tables[0]?.relrowsecurity).toBe(true);
  });
});

describe('authentication return attempt isolation', () => {
  const client = new PrismaClient();
  beforeAll(async () => verifyLiveDatabase(client));
  afterAll(async () => client.$disconnect());
  it('enforces single claims, actor-bound consumption and private RLS storage', async () => {
    const ids = [randomUUID(), randomUUID()];
    const actor = randomUUID();
    try {
      for (const [index, id] of ids.entries())
        await client.authReturnAttempt.create({
          data: {
            id,
            proofHash: String(index).repeat(64),
            method: 'LINE',
            origin: 'https://bunshin.example',
            returnPath: `/s/project-${index}/line`,
            expiresAt: new Date(Date.now() + 600_000),
          },
        });
      const claims = await Promise.all(
        ids.slice(0, 1).flatMap((id) =>
          [1, 2].map(() =>
            client.authReturnAttempt.updateMany({
              where: { id, stage: 'PENDING' },
              data: { stage: 'CLAIMED' },
            }),
          ),
        ),
      );
      expect(claims.reduce((sum, result) => sum + result.count, 0)).toBe(1);
      await client.authReturnAttempt.updateMany({
        where: { id: ids[0]!, stage: 'CLAIMED' },
        data: { stage: 'AUTHENTICATED', actorUserId: actor },
      });
      expect(
        (
          await client.authReturnAttempt.updateMany({
            where: { id: ids[0]!, stage: 'AUTHENTICATED', actorUserId: randomUUID() },
            data: { stage: 'CONSUMED' },
          })
        ).count,
      ).toBe(0);
      expect(
        (
          await client.authReturnAttempt.updateMany({
            where: { id: ids[0]!, stage: 'AUTHENTICATED', actorUserId: actor },
            data: { stage: 'CONSUMED', actorUserId: null, returnPath: null },
          })
        ).count,
      ).toBe(1);
      expect((await client.authReturnAttempt.findUnique({ where: { id: ids[1]! } }))?.stage).toBe(
        'PENDING',
      );
      const tables = await client.$queryRaw<
        Array<{ relrowsecurity: boolean }>
      >`SELECT relrowsecurity FROM pg_class WHERE relname = 'auth_return_attempts'`;
      expect(tables[0]?.relrowsecurity).toBe(true);
      const policies = await client.$queryRaw<
        Array<{ policyname: string }>
      >`SELECT policyname FROM pg_policies WHERE tablename = 'auth_return_attempts'`;
      expect(policies).toHaveLength(0);
    } finally {
      await client.authReturnAttempt.deleteMany({ where: { id: { in: ids } } });
    }
  });
  it('selects the latest effective service legal versions for display, consent, use and notification access', async () => {
    const accounts = new CreateUserWithPersonalWorkspace(new PrismaAccountUnitOfWork(client));
    const owner = await accounts.execute({ displayName: 'Service legal owner' });
    const participant = await accounts.execute({ displayName: 'Service legal participant' });
    const group = await client.group.create({
      data: { workspaceId: owner.workspace.id, name: `Legal ${randomUUID()}` },
    });
    const scope = { workspaceId: owner.workspace.id, groupId: group.id };
    const slug = `legal-${randomUUID()}`;
    const configuration = await client.serviceConfiguration.create({
      data: {
        ...scope,
        slug,
        displayName: 'Legal fixture',
        description: 'Test',
        operatorName: 'Operator',
        visibility: 'PUBLIC',
        createdByUserId: owner.user.id,
        updatedByUserId: owner.user.id,
      },
    });
    await client.serviceRegistrationPolicy.create({
      data: { ...scope, configurationId: configuration.id, mode: 'PUBLIC' },
    });
    const now = new Date();
    const effectiveAt = new Date(now.getTime() - 60_000);
    const createDocument = (
      type: 'TERMS' | 'PRIVACY' | 'COMMERCE_DISCLOSURE',
      version: number,
      status: 'PUBLISHED' | 'DRAFT',
      when: Date | null,
    ) =>
      client.serviceLegalDocument.create({
        data: {
          ...scope,
          configurationId: configuration.id,
          type,
          version,
          title: `${type} v${version}`,
          content: `Text v${version}`,
          status,
          effectiveAt: when,
          publishedAt: status === 'PUBLISHED' ? now : null,
          createdByUserId: owner.user.id,
        },
      });
    const oldTerms = await createDocument('TERMS', 1, 'PUBLISHED', effectiveAt);
    const latestTerms = await createDocument('TERMS', 2, 'PUBLISHED', effectiveAt);
    const latestPrivacy = await createDocument('PRIVACY', 1, 'PUBLISHED', effectiveAt);
    const commerce = await createDocument('COMMERCE_DISCLOSURE', 1, 'PUBLISHED', effectiveAt);
    await createDocument('TERMS', 3, 'PUBLISHED', new Date(now.getTime() + 60_000));
    await createDocument('PRIVACY', 2, 'DRAFT', null);

    const participation = new PrismaServiceParticipationRepository(client);
    const shown = await participation.findView({ slug, actorUserId: null, now });
    expect(shown?.legalDocuments).toHaveLength(3);
    expect(shown?.legalDocuments.map(({ id }) => id)).toEqual(
      expect.arrayContaining([latestPrivacy.id, latestTerms.id, commerce.id]),
    );
    expect(
      await participation.request({
        slug,
        actorUserId: participant.user.id,
        legalDocumentIds: [oldTerms.id, latestPrivacy.id, commerce.id],
        referralCode: null,
        referralClickId: null,
        now,
      }),
    ).toBeNull();
    expect(
      await client.groupMembership.count({ where: { ...scope, userId: participant.user.id } }),
    ).toBe(0);
    const joined = await participation.request({
      slug,
      actorUserId: participant.user.id,
      legalDocumentIds: [latestTerms.id, latestPrivacy.id, commerce.id],
      referralCode: null,
      referralClickId: null,
      now,
    });
    expect(joined?.status).toBe('ACTIVE');
    expect(
      await client.serviceLegalConsent.findMany({
        where: { ...scope, groupMembershipId: joined!.id },
        select: { legalDocumentId: true },
      }),
    ).toEqual(
      expect.arrayContaining([
        { legalDocumentId: latestTerms.id },
        { legalDocumentId: latestPrivacy.id },
        { legalDocumentId: commerce.id },
      ]),
    );
    expect(
      await participation.recordUse({ slug, actorUserId: participant.user.id, now }),
    ).not.toBeNull();
    const notifications = new PrismaServiceNotificationPreferenceRepository(client);
    const preferenceInput = {
      slug,
      actorUserId: participant.user.id,
      topic: 'DAILY_MISSION',
      channel: 'LINE' as const,
      now,
    };
    expect((await notifications.get(preferenceInput)).accessible).toBe(true);

    await client.serviceLegalConsent.deleteMany({
      where: { ...scope, groupMembershipId: joined!.id, legalDocumentId: latestTerms.id },
    });
    await client.serviceLegalConsent.create({
      data: {
        ...scope,
        groupMembershipId: joined!.id,
        userId: participant.user.id,
        legalDocumentId: oldTerms.id,
        consentedAt: now,
      },
    });
    expect(
      await participation.recordUse({ slug, actorUserId: participant.user.id, now }),
    ).toBeNull();
    expect((await notifications.get(preferenceInput)).accessible).toBe(false);
    const consentView = await participation.findLegalConsentView({
      slug,
      actorUserId: participant.user.id,
      now,
    });
    expect(consentView?.legalDocuments.map(({ id }) => id)).toEqual(
      expect.arrayContaining([latestTerms.id, latestPrivacy.id, commerce.id]),
    );
    expect(consentView?.acceptedDocumentIds).not.toContain(latestTerms.id);
    expect(
      await participation.acceptLegalDocuments({
        slug,
        actorUserId: participant.user.id,
        legalDocumentIds: [oldTerms.id, latestPrivacy.id, commerce.id],
        now,
      }),
    ).toBe(false);
    expect(
      await participation.acceptLegalDocuments({
        slug,
        actorUserId: participant.user.id,
        legalDocumentIds: [latestTerms.id, latestPrivacy.id, commerce.id],
        now,
      }),
    ).toBe(true);
    expect(
      await participation.recordUse({ slug, actorUserId: participant.user.id, now }),
    ).not.toBeNull();
    expect((await notifications.get(preferenceInput)).accessible).toBe(true);
  });
});

function ownerScope(owner: { workspace: { id: string }; user: { id: string } }, bunshinId: string) {
  return { workspaceId: owner.workspace.id, actorUserId: owner.user.id, bunshinId };
}
