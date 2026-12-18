import { BROWSER_FIXTURE_JOB_TYPE, ClaimJob, FailJob, assertUserJob } from '@bunshin/application';
import { PrismaBrowserLearningMaterials } from '../src/browser-learning-material';
import { PrismaJobRepository } from '../src/automation-jobs';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { PrismaClient, Prisma } from '@prisma/client';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanupProgramFixtures } from './program-fixture-cleanup';
import { PrismaPersonalLearningParticipantAdminRepository } from '../src/personal-learning-participant-admin';
import { PrismaPersonalLearningPilotOperations } from '../src/personal-learning-pilot-operations';
import {
  requirePersonalLearningPilotSeat,
  pilotParticipantHash,
} from '../src/personal-learning-pilot-seat';
import { PrismaTrainingPersonalDataExportRepository } from '../src/training-personal-data-export';
import { lockTrainingEnrollmentData } from '../src/training-data-lock';
import {
  PERSONAL_LEARNING_PLAN_CONTRACT_VERSION,
  type PersonalLearningPlan,
  type LearningConsultationAnswer,
  type PersonalLearningTextOperation,
  type AiCallMeasurement,
  type PersonalLearningRequestContent,
} from '@bunshin/application';
import {
  AI_TRAINING_LEARNING_DEFINITION_FIXTURES,
  consultAiTrainingLearning,
  projectAiTrainingLearnerProfiles,
  createAiTrainingV1Definition,
  createPersonalLearningProgramDefinition,
  AI_TRAINING_SKILL_RULE_VERSION,
  getAiTrainingMissionQuality,
} from '@bunshin/capability-training';
import { PrismaPersonalLearningPersistenceRepository } from '../src/personal-learning-persistence';
import { PrismaPersonalLearningRequestRepository } from '../src/personal-learning-request';
import { PrismaPersonalLearningTextOperationRepository } from '../src/personal-learning-text-operation';
import { PrismaLearningCandidateRepository } from '../src/personal-learning-lesson-candidate';
import { PrismaPersonalLearningPracticeRepository } from '../src/personal-learning-practice';
import { PrismaPersonalLearningTopicRepository } from '../src/personal-learning-d';
import { PrismaPersonalLearningConversationRepository } from '../src/personal-learning-conversation';
import { PrismaPracticeSupportRepository } from '../src/personal-learning-practice-support';
import { PrismaTrainingRetentionExecutionRepository } from '../src/training-retention-execution';
import { PrismaAccountDeletionPurgeRepository } from '../src/account-deletion-purge';
import { PrismaPersonalLearningRouterBridge } from '../src/personal-learning-router';
import { PrismaTrainingAnswerRepository } from '../src/training-answer';
import { PrismaTrainingParticipantProfileRepository } from '../src/training-profile';
import { PrismaTrainingInteractionRepository } from '../src/training-interaction';
import { PrismaPersonalLearningAiCallRepository } from '../src/personal-learning-ai-call';
import { PrismaLearningDefinitionApprovalAdminRepository } from '../src/learning-definition-approval-admin';
import { PrismaReproductionChallengeReviewAdminRepository } from '../src/reproduction-challenge-review-admin';
import { REPRODUCTION_CHALLENGE_REVIEW_FIXTURES } from '@bunshin/capability-training';
import { PrismaPersonalLearningPilotProfileRepository } from '../src/personal-learning-pilot-profile';
import { PrismaPersonalLearningAssessmentGate } from '../src/personal-learning-assessment-gate';
import { PrismaPersonalLearningCallAdmission } from '../src/personal-learning-call-admission';
import { PrismaGuidedPracticeRepository } from '../src/guided-practice';
import { PrismaTrainingPersonalDataDeletionRepository } from '../src/training-personal-data-deletion';
import {
  PrismaPersonalLearningPilotRepository,
  PrismaPersonalLearningPilotRouter,
} from '../src/personal-learning-pilot';
import { PrismaAiTrainingRuntimeCandidateRepository } from '../src/training-runtime-candidate-repository';
import { PrismaAiTrainingRuntimeStateRepository } from '../src/training-runtime-state-repository';
const now = new Date('2026-10-06T02:00:00Z');

/** Called ONLY after database.integration.test.ts live disposable preflight. */
export function registerPersonalLearningPersistenceIntegrationCases(client: PrismaClient) {
  describe('P1-C-S real PostgreSQL persistence', () => {
    afterEach(() => cleanupProgramFixtures(client));
    async function fixture(approved = true) {
      const owner = await client.user.create({
        data: { displayName: 'Synthetic learning reviewer' },
      });
      const user = await client.user.create({ data: { displayName: 'Synthetic learner' } });
      const workspace = await client.workspace.create({
        data: { type: 'ORGANIZATION', name: `learning-${randomUUID()}` },
      });
      const group = await client.group.create({
        data: { workspaceId: workspace.id, name: 'Synthetic learning service' },
      });
      await client.groupMembership.create({
        data: {
          workspaceId: workspace.id,
          groupId: group.id,
          userId: owner.id,
          serviceRole: 'SERVICE_OWNER',
          status: 'ACTIVE',
          consentedAt: now,
        },
      });
      const member = await client.groupMembership.create({
        data: {
          workspaceId: workspace.id,
          groupId: group.id,
          userId: user.id,
          serviceRole: 'PARTICIPANT',
          status: 'ACTIVE',
          consentedAt: now,
        },
      });
      const template = await client.programTemplate.create({
        data: {
          workspaceId: workspace.id,
          ownerGroupId: group.id,
          name: 'Synthetic',
          description: 'Synthetic',
          category: 'AI_TRAINING',
          targetAudience: 'Synthetic',
          status: 'ACTIVE',
          visibility: 'PRIVATE',
          createdByUserId: owner.id,
        },
      });
      const version = await client.programTemplateVersion.create({
        data: {
          workspaceId: workspace.id,
          programTemplateId: template.id,
          version: 1,
          status: 'PUBLISHED',
          definition: {},
          createdByUserId: owner.id,
          publishedAt: now,
        },
      });
      const program = await client.serviceProgram.create({
        data: {
          workspaceId: workspace.id,
          groupId: group.id,
          programTemplateVersionId: version.id,
          displayName: 'Synthetic',
          description: 'Synthetic',
          status: 'ACTIVE',
          settings: { moduleKey: 'AI_TRAINING_V1' },
          createdByUserId: owner.id,
        },
      });
      const offering = await client.programOffering.create({
        data: {
          workspaceId: workspace.id,
          groupId: group.id,
          serviceProgramId: program.id,
          version: 1,
          status: 'ACTIVE',
          seller: 'SERVICE',
          priceOwner: 'SERVICE',
          paymentOwner: 'SERVICE',
          apiCostOwner: 'PLATFORM',
          supportOwner: 'SERVICE',
          contentOwner: 'SERVICE',
          characterOwner: 'SERVICE',
          termsSnapshot: {},
          createdByUserId: owner.id,
        },
      });
      const enrollment = await client.programEnrollment.create({
        data: {
          workspaceId: workspace.id,
          groupId: group.id,
          groupMembershipId: member.id,
          serviceProgramId: program.id,
          programOfferingId: offering.id,
          status: 'ACTIVE',
          supportMode: 'GUIDED',
          goalSnapshot: {},
          offeringSnapshot: {},
          invitedByUserId: owner.id,
          startsAt: new Date(now.getTime() - 86400000),
          endsAt: new Date(now.getTime() + 86400000),
        },
      });
      const scope = {
        workspaceId: workspace.id,
        groupId: group.id,
        programEnrollmentId: enrollment.id,
        groupMembershipId: member.id,
        userId: user.id,
      };
      if (approved)
        await client.learningDefinitionApproval.createMany({
          data: AI_TRAINING_LEARNING_DEFINITION_FIXTURES.map((definition) => ({
            workspaceId: workspace.id,
            groupId: group.id,
            ...definition.reference,
            approvalStatus: 'APPROVED',
            approvedAt: now,
            approvedByUserId: owner.id,
          })),
        });
      const ctx = {
        scope,
        ...projectAiTrainingLearnerProfiles({ scope, profile: null, goals: [] }),
        approvedDefinitionRefs: AI_TRAINING_LEARNING_DEFINITION_FIXTURES.map((d) => d.reference),
      };
      const text = 'プロンプトを学びたい';
      const answers: LearningConsultationAnswer[] = [
        { questionKey: 'AI_EXPERIENCE', answerKey: 'UNKNOWN' },
      ];
      const candidate = consultAiTrainingLearning(ctx, { scope, text, answers });
      if (candidate.status !== 'GOAL_CANDIDATE') throw new Error('missing synthetic candidate');
      answers.push({
        questionKey: 'GOAL_CONFIRMATION',
        answerKey: 'YES',
        candidateKey: candidate.question.candidateKey!,
      });
      const consultation = { scope, text, answers };
      const actor = { scope, actorUserId: user.id };
      const repo = new PrismaPersonalLearningPersistenceRepository(client, () => now);
      const confirm = { ...actor, idempotencyKey: 'confirm', consultation };
      async function plan(): Promise<PersonalLearningPlan> {
        await repo.confirmGoal(confirm);
        const state = await repo.read(actor);
        return {
          contractVersion: PERSONAL_LEARNING_PLAN_CONTRACT_VERSION,
          ruleVersion: 'PERSONAL_LEARNING_PLAN_V1',
          planId: randomUUID(),
          revision: 1,
          previousRevision: null,
          revisionReason: 'INITIAL',
          scope,
          goal: state.goals[0]!.reference,
          status: 'DRAFT',
          confirmation: null,
          steps: AI_TRAINING_LEARNING_DEFINITION_FIXTURES.map((d) => ({
            definition: d.reference,
            prerequisites: d.prerequisites,
            selectionReason: 'GOAL_ALIGNMENT',
          })),
        };
      }
      return { repo, actor, confirm, scope, enrollment, owner, group, member, plan };
    }
    const requestContent = {
      originalText: ' AIで自分のお店のホームページを作りたい\n',
      deviceType: null,
      toolDescription: null,
      experienceDescription: null,
      currentPosition: null,
    } as const;
    it.skipIf(process.env['BROWSER_WORKER_LIVE_TESTS'] !== '1')(
      'saves and reuses actual browser-worker images for the authorized learner',
      async () => {
        const f = await fixture(false);
        const other = await fixture(false);
        const programId = f.enrollment.serviceProgramId;
        await client.programEnrollment.update({
          where: { id: f.enrollment.id },
          data: { startsAt: new Date(0), endsAt: null },
        });
        await client.serviceProgram.update({
          where: { id: programId },
          data: {
            settings: {
              trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
              moduleKey: 'AI_TRAINING_V1',
              personalLearningPilot: {
                enabled: true,
                enrollmentIds: [f.enrollment.id],
                participantControl: {
                  version: 'PILOT_PARTICIPANT_CAP_V1',
                  revision: 1,
                  externalParticipantCap: 5,
                  internalParticipantCap: 1,
                  currentWave: 1,
                  currentWaveCap: 5,
                },
                learningMode: 'DYNAMIC_V1',
                learningFeatures: {
                  conversation: true,
                  multiTopic: false,
                  lineLearning: false,
                  extendedScope: false,
                  browserMaterials: true,
                },
              },
            },
          },
        });
        await client.personalLearningPilotSeat.create({
          data: {
            workspaceId: f.scope.workspaceId,
            groupId: f.scope.groupId,
            serviceProgramId: programId,
            programEnrollmentId: f.enrollment.id,
            participantHash: pilotParticipantHash(programId, f.scope.userId),
            kind: 'INTERNAL',
            cohort: 'INTERNAL',
            seatNumber: 1,
          },
        });
        const previousEnvironment = process.env['APP_ENV'];
        const root = await mkdtemp(join(tmpdir(), 'bunshin-capture-integration-'));
        const rel = relative(tmpdir(), root);
        if (!rel.startsWith('bunshin-capture-integration-') || rel.includes('..'))
          throw new Error('Invalid test cleanup path');
        try {
          process.env['APP_ENV'] = 'development';
          await new PrismaPersonalLearningRequestRepository(client).saveRequest({
            ...f.actor,
            content: {
              ...requestContent,
              originalText: '練習用メモをプレビューしたい',
              deviceType: 'SMARTPHONE',
            },
            expectedRevision: 0,
            idempotencyKey: randomUUID(),
          });
          const materials = new PrismaBrowserLearningMaterials(client);
          await materials.enqueue(f.actor);
          const workerRoot = fileURLToPath(
            new URL('../../../apps/browser-worker/', import.meta.url),
          );
          const environment = Object.fromEntries(
            Object.entries(process.env).filter(([key]) =>
              /^(PATH|SystemRoot|WINDIR|TEMP|TMP|TMPDIR|HOME|USERPROFILE|LANG|LC_ALL)$/i.test(key),
            ),
          );
          await promisify(execFile)(
            process.execPath,
            ['node_modules/tsx/dist/cli.mjs', 'src/cli.ts', 'once'],
            {
              cwd: workerRoot,
              timeout: 90000,
              env: {
                ...environment,
                APP_ENV: 'development',
                NODE_ENV: 'test',
                DATABASE_URL: process.env['DATABASE_URL'],
                DIRECT_URL: process.env['DIRECT_URL'],
                BROWSER_FIXTURE_DATABASE_URL: process.env['DATABASE_URL'],
                BROWSER_WORKER_OUTPUT: root,
              },
            },
          );
          const state = await materials.readMaterial(f.actor);
          expect(state?.material?.steps).toHaveLength(4);
          expect(state?.material?.title).toBe('練習用メモをプレビューする');
          const materialId = state?.material?.id;
          if (!materialId) throw new Error('Captured material missing');
          const image = await materials.readImage(f.actor, materialId, 3, 'after');
          expect(
            Buffer.from(image ?? [])
              .subarray(0, 4)
              .toString('ascii'),
          ).toBe('RIFF');
          await expect(
            materials.readImage(
              { ...f.actor, actorUserId: other.scope.userId },
              materialId,
              3,
              'after',
            ),
          ).rejects.toBeDefined();
          await materials.enqueue(f.actor);
          expect((await materials.readMaterial(f.actor))?.material?.id).toBe(materialId);
          expect(
            await client.job.count({
              where: { workspaceId: f.scope.workspaceId, jobType: BROWSER_FIXTURE_JOB_TYPE },
            }),
          ).toBe(1);
        } finally {
          if (previousEnvironment === undefined) delete process.env['APP_ENV'];
          else process.env['APP_ENV'] = previousEnvironment;
          await rm(root, { recursive: true, force: true });
        }
      },
      120_000,
    );
    it('reuses illustrated practice evidence and rejects another learner’s job', async () => {
      const f = await fixture(false);
      const other = await fixture(false);
      const programId = f.enrollment.serviceProgramId;
      await client.programEnrollment.update({
        where: { id: f.enrollment.id },
        data: { startsAt: new Date(0), endsAt: null },
      });
      await client.serviceProgram.update({
        where: { id: programId },
        data: {
          settings: {
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: {
              enabled: true,
              enrollmentIds: [f.enrollment.id],
              participantControl: {
                version: 'PILOT_PARTICIPANT_CAP_V1',
                revision: 1,
                externalParticipantCap: 5,
                internalParticipantCap: 1,
                currentWave: 1,
                currentWaveCap: 5,
              },
              learningMode: 'DYNAMIC_V1',
              learningFeatures: {
                conversation: true,
                multiTopic: false,
                lineLearning: false,
                extendedScope: false,
                browserMaterials: true,
              },
            },
          },
        },
      });
      await client.personalLearningPilotSeat.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          serviceProgramId: programId,
          programEnrollmentId: f.enrollment.id,
          participantHash: pilotParticipantHash(programId, f.scope.userId),
          kind: 'INTERNAL',
          cohort: 'INTERNAL',
          seatNumber: 1,
        },
      });
      const requests = new PrismaPersonalLearningRequestRepository(client);
      await requests.saveRequest({
        ...f.actor,
        content: {
          ...requestContent,
          originalText: '練習用メモをプレビューしたい',
          deviceType: 'SMARTPHONE',
        },
        expectedRevision: 0,
        idempotencyKey: randomUUID(),
      });
      const materials = new PrismaBrowserLearningMaterials(client);
      try {
        await materials.enqueue(f.actor);
        await materials.enqueue(f.actor);
        expect(
          await client.job.count({
            where: { workspaceId: f.scope.workspaceId, jobType: BROWSER_FIXTURE_JOB_TYPE },
          }),
        ).toBe(1);
        expect(await materials.readMaterial(f.actor)).toMatchObject({
          device: 'mobile',
          status: 'PENDING',
          material: null,
        });
        const worker = randomUUID();
        const job = await new ClaimJob(new PrismaJobRepository(client, 'browser-fixture')).execute(
          'DEVELOPMENT',
          worker,
        );
        if (!job) throw new Error('fixture job missing');
        assertUserJob(job);
        await expect(
          materials.jobMaterial({ ...job, requestedBy: other.scope.userId }),
        ).rejects.toMatchObject({ code: 'NOT_FOUND' });
        expect(await materials.jobMaterial(job)).toEqual({ device: 'mobile', existing: false });
        const image = new Uint8Array([1, 2, 3]);
        const proof = {
          title: '練習用メモ',
          goal: '表示を確かめる',
          preparation: '開始',
          practice: '復習',
          checkpoint: '確認',
          verifiedAt: new Date(Date.now() - 8 * 86_400_000),
          semanticDigest: 'a'.repeat(64),
          steps: [
            {
              ordinal: 1,
              stepId: 'open-editor',
              instruction: '開く',
              beforeImage: image,
              afterImage: image,
            },
          ],
        };
        const result = await materials.finish(job, worker, proof);
        expect(await materials.readMaterial(f.actor)).toMatchObject({
          material: { id: result.id },
        });
        expect(
          await Promise.all([
            materials.readImage(f.actor, result.id, 1, 'before'),
            materials.readImage(f.actor, result.id, 1, 'after'),
            materials.readImage(f.actor, result.id, 1, 'detail'),
          ]),
        ).toEqual([image, image, null]);
        await expect(
          materials.readImage(
            { ...f.actor, actorUserId: other.scope.userId },
            result.id,
            1,
            'before',
          ),
        ).rejects.toBeDefined();
        await materials.enqueue(f.actor);
        expect(
          await client.job.count({
            where: { workspaceId: f.scope.workspaceId, jobType: BROWSER_FIXTURE_JOB_TYPE },
          }),
        ).toBe(1);
        expect(await materials.scheduleReviews()).toBe(1);
        expect(await materials.scheduleReviews()).toBe(0);
        const queue = new PrismaJobRepository(client, 'browser-fixture');
        const claimReview = async () => {
          const review = await new ClaimJob(queue).execute('DEVELOPMENT', worker);
          if (!review) throw new Error('review job missing');
          assertUserJob(review);
          return review;
        };
        const same = await claimReview();
        expect(await materials.jobMaterial(same)).toEqual({ device: 'mobile', existing: false });
        expect(await materials.finish(same, worker, { ...proof, verifiedAt: new Date() })).toEqual({
          id: result.id,
        });
        const checked = await materials.readMaterial(f.actor);
        expect(checked).toMatchObject({
          reviewStatus: 'SUCCEEDED',
          material: { id: result.id, revision: 1 },
        });
        expect(checked?.material?.reviewedAt).toBeInstanceOf(Date);

        await client.browserFixtureMaterial.update({
          where: { id: result.id },
          data: { reviewRequestedAt: null },
        });
        expect(await materials.enqueueReview(f.actor, result.id)).toBe(true);
        expect(await materials.enqueueReview(f.actor, result.id)).toBe(false);
        const failed = await claimReview();
        await new FailJob(queue).execute(failed, worker, {
          errorCategory: 'BROWSER_STEP_FAILED',
          retryable: false,
        });
        expect(await materials.readMaterial(f.actor)).toMatchObject({
          reviewStatus: 'DEAD',
          material: { id: result.id, revision: 1 },
        });

        await client.browserFixtureMaterial.update({
          where: { id: result.id },
          data: { reviewRequestedAt: null },
        });
        expect(await materials.enqueueReview(f.actor, result.id)).toBe(true);
        const changed = await claimReview();
        const revised = await materials.finish(changed, worker, {
          ...proof,
          verifiedAt: new Date(),
          semanticDigest: 'b'.repeat(64),
        });
        expect(await materials.readMaterial(f.actor)).toMatchObject({
          material: { id: revised.id, revision: 2 },
        });
        expect(await materials.enqueueReview(f.actor, result.id)).toBe(false);
        expect(await materials.readImage(f.actor, result.id, 1, 'after')).toEqual(image);
        const rollback = {
          workspaceId: f.scope.workspaceId,
          materialId: result.id,
          expectedCurrentId: revised.id,
        };
        await expect(
          materials.rollback({ ...rollback, actorId: f.scope.userId }),
        ).rejects.toMatchObject({ code: 'NOT_FOUND' });
        const restored = await materials.rollback({ ...rollback, actorId: f.owner.id });
        expect(restored.revision).toBe(3);
        expect(await materials.readMaterial(f.actor)).toMatchObject({
          material: { id: restored.id, revision: 3 },
        });
        await expect(
          materials.rollback({ ...rollback, actorId: f.owner.id }),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
      } finally {
        await client.job.deleteMany({
          where: { workspaceId: f.scope.workspaceId, jobType: BROWSER_FIXTURE_JOB_TYPE },
        });
      }
    });
    async function textOperationFixture() {
      const f = await fixture(false);
      const requests = new PrismaPersonalLearningRequestRepository(client, () => now);
      const wish = await requests.saveRequest({
        ...f.actor,
        content: requestContent,
        expectedRevision: 0,
        idempotencyKey: randomUUID(),
      });
      const repo = new PrismaPersonalLearningTextOperationRepository(client, () => now);
      const input: PersonalLearningTextOperation = {
        actor: f.actor,
        requestId: wish.id,
        expectedRequestRevision: wish.revision,
        operationId: randomUUID(),
        operationKind: 'LESSON_GENERATION',
        attempt: 1,
        provider: 'synthetic',
        promptVersion: 'SYNTHETIC_V1',
        policy: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          serviceProgramId: f.enrollment.serviceProgramId,
          model: 'synthetic',
          dailyAttemptLimit: 3,
          maxConcurrent: 1,
          maxRequestBytes: 1000,
          maxOutputTokens: 100,
          dailyCostLimitUsdMicros: 10000,
        },
        pricingRegistry: [
          {
            provider: 'synthetic',
            model: 'synthetic',
            effectiveFrom: '2026-01-01T00:00:00Z',
            inputPriceMicrosPerMillion: 2_000_000,
            outputPriceMicrosPerMillion: 8_000_000,
            cachedInputPriceMicrosPerMillion: 200_000,
            currency: 'USD',
            pricingVersion: 'synthetic-v1',
          },
        ],
      };
      const measurement: AiCallMeasurement = {
        provider: 'synthetic',
        model: 'synthetic',
        inputTokens: 10,
        outputTokens: 5,
        cachedInputTokens: 0,
        latencyMs: 12,
        success: true,
        errorCategory: null,
        validationResult: 'PASSED',
        fallbackUsed: false,
        occurredAt: new Date().toISOString(),
      };
      const qualityFailure: AiCallMeasurement = {
        ...measurement,
        success: false,
        validationResult: 'FAILED',
        errorCategory: 'INVALID_RESPONSE',
      };
      return { ...f, requests, wish, repo, input, measurement, qualityFailure };
    }
    async function lessonFixture(scenario?: {
      request: PersonalLearningRequestContent;
      outcome: string;
      sample: string;
    }) {
      const f = await textOperationFixture();
      const request = await f.requests.saveRequest({
        ...f.actor,
        content: scenario?.request ?? {
          ...requestContent,
          deviceType: 'PC',
          toolDescription: 'AIチャット',
        },
        expectedRevision: 1,
        idempotencyKey: randomUUID(),
      });
      const operation = {
        ...f.input,
        requestId: request.id,
        expectedRequestRevision: request.revision,
      };
      const permit = await f.repo.admit(operation);
      await f.repo.record({ operation, permit, measurement: f.measurement, requestFinished: true });
      const candidates = new PrismaLearningCandidateRepository(client, () => now);
      const proposal = {
        status: 'READY' as const,
        reason: '本人が実践',
        questions: [],
        outcome: scenario?.outcome ?? '見出しを直せる',
        explanation: '希望を伝える',
        example: scenario?.sample ?? 'お店の紹介',
        practice: [scenario?.outcome ?? '本人がAIへ入力して修正する'],
        evidence: [scenario?.sample ?? '修正前後の見出し'],
        criteria: [scenario?.outcome ?? '目的に合う修正を説明する'],
      };
      const input = {
        actor: f.actor,
        request,
        proposal,
        usageKey: `personal-learning-operation:${permit.operationHash}`,
        promptVersion: operation.promptVersion,
        toolFeatureSources: [
          {
            title: 'ChatGPT公式の更新',
            sourceTitle: 'OpenAI公式',
            sourceUrl: 'https://openai.com/index/example',
          },
        ],
      };
      return { ...f, request, candidates, input, operation };
    }
    it('persists conversation idempotently and enforces explicit share, revoke, and audited operator reads', async () => {
      const f = await textOperationFixture();
      const program = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.enrollment.serviceProgramId },
      });
      await client.serviceProgram.update({
        where: { id: program.id },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: {
              enabled: true,
              enrollmentIds: [f.enrollment.id],
              participantControl: {
                version: 'PILOT_PARTICIPANT_CAP_V1',
                revision: 1,
                externalParticipantCap: 5,
                internalParticipantCap: 0,
                currentWave: 1,
                currentWaveCap: 5,
              },
              learningFeatures: {
                conversation: true,
                multiTopic: false,
                lineLearning: false,
                extendedScope: false,
              },
            },
          },
        },
      });
      await client.personalLearningPilotSeat.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          serviceProgramId: f.enrollment.serviceProgramId,
          participantHash: pilotParticipantHash(f.enrollment.serviceProgramId, f.scope.userId),
          programEnrollmentId: f.enrollment.id,
          kind: 'EXTERNAL',
          cohort: 'WAVE_1',
          seatNumber: 1,
        },
      });
      const conversation = new PrismaPersonalLearningConversationRepository(client, () => now);
      const command = {
        actor: f.actor,
        requestId: f.wish.id,
        requestRevision: f.wish.revision,
        operationId: randomUUID(),
        text: 'どの画面で操作すればよいですか？',
      };

      const first = await conversation.prepareTurn(command);
      expect(first).toMatchObject({ created: true, request: { status: 'PENDING' } });
      const replay = await conversation.prepareTurn(command);
      expect(replay).toMatchObject({ created: false, request: { id: first.request.id } });
      const pendingCandidate = {
        id: randomUUID(),
        requestId: f.wish.id,
        requestRevision: f.wish.revision,
        originalText: f.wish.originalText,
        policyVersion: 'LEARNER_PRACTICE_TOOL_INDEPENDENT_V1',
        materialVersion: 1,
        promptVersion: 'SYNTHETIC_V1',
        usageKey: `personal-learning-operation:${'a'.repeat(64)}`,
        createdAt: now.toISOString(),
        confirmedAt: null,
        proposal: {
          status: 'NEEDS_CONTEXT',
          reason: '利用環境が未確認',
          questions: ['どのAIツールを使いますか？'],
          outcome: '',
          explanation: '',
          example: '',
          practice: [],
          evidence: [],
          criteria: [],
        },
      };
      await client.personalLearningRequest.update({
        where: { id: f.wish.id },
        data: { lessonCandidate: pendingCandidate },
      });
      const turnOperation = {
        ...f.input,
        operationId: command.operationId,
        operationKind: 'CONVERSATION_TURN' as const,
        promptVersion: 'learning-conversation-same-thread-v2',
      };
      const textOperations = new PrismaPersonalLearningTextOperationRepository(client, () => now);
      const permit = await textOperations.admit(turnOperation);
      await textOperations.record({
        operation: turnOperation,
        permit,
        measurement: f.measurement,
        requestFinished: true,
      });
      const updatedState = await conversation.completeTurn({
        command,
        response: '回答を受け取りました。次の確認をします。',
        responseStatus: 'ANSWER',
        promptVersion: 'learning-conversation-same-thread-v2',
        usageKey: `personal-learning-operation:${permit.operationHash}`,
        regeneratedCandidate: {
          expectedCandidateId: pendingCandidate.id,
          environmentCapture: { deviceType: 'PC', toolDescription: 'AIチャット' },
          proposal: {
            status: 'NEEDS_CONTEXT',
            reason: '次の確認が必要',
            questions: ['どの端末を使いますか？'],
            outcome: '',
            explanation: '',
            example: '',
            practice: [],
            evidence: [],
            criteria: [],
          },
        },
      });
      expect(updatedState).toMatchObject({
        threadId: f.wish.id,
        requestId: f.wish.id,
        requestRevision: f.wish.revision,
        messages: [
          { role: 'USER', text: command.text },
          { role: 'ASSISTANT', text: '回答を受け取りました。次の確認をします。' },
        ],
      });
      const updatedCandidate = await conversation.readCandidate(f.actor);
      expect(updatedCandidate?.id).not.toBe(pendingCandidate.id);
      expect(updatedCandidate).toMatchObject({
        originalText: f.wish.originalText,
        proposal: { reason: '次の確認が必要', questions: ['どの端末を使いますか？'] },
      });
      expect(
        await client.personalLearningRequest.findUniqueOrThrow({ where: { id: f.wish.id } }),
      ).toMatchObject({
        originalText: f.wish.originalText,
        deviceType: 'PC',
        toolDescription: 'AIチャット',
      });
      expect(
        await client.programActionEvent.count({
          where: {
            workspaceId: f.scope.workspaceId,
            groupId: f.scope.groupId,
            programEnrollmentId: f.scope.programEnrollmentId,
            eventType: 'PERSONAL_LEARNING_CONVERSATION_MESSAGE',
          },
        }),
      ).toBe(1);

      const sharing = {
        actor: f.actor,
        requestId: f.wish.id,
        requestRevision: f.wish.revision,
        operationId: randomUUID(),
        shared: true,
      };
      await conversation.setConversationSharing(sharing);
      const operatorInput = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.scope.programEnrollmentId,
        requestId: f.wish.id,
        operatorUserId: f.owner.id,
      };
      const sharedConversation =
        await conversation.readSharedConversationForOperator(operatorInput);
      expect(sharedConversation).toMatchObject({
        requestId: f.wish.id,
      });
      expect(sharedConversation?.messages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ role: 'USER', text: command.text }),
          expect.objectContaining({
            role: 'ASSISTANT',
            text: '回答を受け取りました。次の確認をします。',
          }),
        ]),
      );
      expect(
        await client.programAuditLog.count({
          where: {
            workspaceId: f.scope.workspaceId,
            groupId: f.scope.groupId,
            resourceType: 'PERSONAL_LEARNING_REQUEST',
            resourceId: f.wish.id,
            action: 'PERSONAL_LEARNING_CONVERSATION_VIEWED',
            performedByUserId: f.owner.id,
          },
        }),
      ).toBe(1);

      await conversation.setConversationSharing({
        ...sharing,
        operationId: randomUUID(),
        shared: false,
      });
      expect(await conversation.readSharedConversationForOperator(operatorInput)).toBeNull();
      expect(
        await client.programAuditLog.count({
          where: {
            workspaceId: f.scope.workspaceId,
            groupId: f.scope.groupId,
            resourceType: 'PERSONAL_LEARNING_REQUEST',
            resourceId: f.wish.id,
            action: 'PERSONAL_LEARNING_CONVERSATION_VIEWED',
            performedByUserId: f.owner.id,
          },
        }),
      ).toBe(1);
      const deletion = new PrismaTrainingPersonalDataDeletionRepository(client);
      const threadTarget = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.scope.programEnrollmentId,
        actorUserId: f.scope.userId,
        target: {
          kind: 'LEARNING_REQUEST' as const,
          requestId: f.wish.id,
          requestRevision: f.wish.revision,
        },
      };
      const threadPreview = await deletion.preview(threadTarget);
      if (threadPreview.outcome !== 'PREVIEW')
        throw new Error('conversation deletion preview missing');
      expect(threadPreview.preview.counts).toMatchObject({
        learningRequests: 1,
        conversationEvents: 4,
      });
      expect(
        await deletion.delete({
          ...threadTarget,
          revision: threadPreview.preview.revision,
          now,
        }),
      ).toMatchObject({ outcome: 'DELETED' });
      expect(
        await client.personalLearningRequest.findUnique({ where: { id: f.wish.id } }),
      ).toBeNull();
      expect(
        await client.programActionEvent.count({
          where: {
            programEnrollmentId: f.scope.programEnrollmentId,
            eventType: {
              in: [
                'PERSONAL_LEARNING_CONVERSATION_MESSAGE',
                'PERSONAL_LEARNING_CONVERSATION_RESPONSE',
                'PERSONAL_LEARNING_CONVERSATION_SHARE',
              ],
            },
          },
        }),
      ).toBe(0);
    });
    it('lesson candidate: stores once and confirms the displayed version without applying Plan or Assignment', async () => {
      const f = await lessonFixture();
      const first = await f.candidates.save(f.input);
      expect(await f.candidates.save(f.input)).toEqual(first);
      expect(first.toolFeatureSources).toEqual([
        {
          title: 'ChatGPT公式の更新',
          sourceTitle: 'OpenAI公式',
          sourceUrl: 'https://openai.com/index/example',
        },
      ]);
      const confirmation = {
        actor: f.actor,
        requestId: f.request.id,
        requestRevision: f.request.revision,
        candidateId: first.id,
      };
      const confirmed = await f.candidates.confirm(confirmation);
      expect(confirmed.confirmedAt).not.toBeNull();
      expect(await f.candidates.confirm(confirmation)).toEqual(confirmed);
      expect(await f.candidates.readCandidate(f.actor)).toEqual(confirmed);
      expect(confirmed.originalText).toBe(requestContent.originalText);
      expect(await client.personalLearningPlanRevision.count()).toBe(0);
      expect(await client.programMissionAssignment.count()).toBe(0);
      expect(await client.aiUsageEvent.count({ where: { workspaceId: f.scope.workspaceId } })).toBe(
        1,
      );
      await expect(
        f.candidates.confirm({ ...confirmation, candidateId: randomUUID() }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
    });
    it('lesson candidate: reauthorizes ownership and rejects stale wish or absent durable costs', async () => {
      const f = await lessonFixture();
      await expect(
        f.candidates.save({
          ...f.input,
          usageKey: `personal-learning-operation:${'a'.repeat(64)}`,
        }),
      ).rejects.toThrow();
      const first = await f.candidates.save(f.input);
      const other = { ...f.actor, actorUserId: randomUUID() };
      await expect(f.candidates.readCandidate(other)).rejects.toThrow();
      await f.requests.saveRequest({
        ...f.actor,
        content: { ...requestContent, originalText: 'AIで発表を練習したい' },
        expectedRevision: 2,
        idempotencyKey: randomUUID(),
      });
      await expect(f.candidates.save(f.input)).rejects.toMatchObject({ code: 'CONFLICT' });
      await expect(
        f.candidates.confirm({
          actor: f.actor,
          requestId: f.request.id,
          requestRevision: 2,
          candidateId: first.id,
        }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(await f.candidates.readCandidate(f.actor)).toBeNull();
    });
    it('lesson candidate: exports confirmation as text and deletes material through existing ALL lifecycle', async () => {
      const f = await lessonFixture();
      const candidate = await f.candidates.save(f.input);
      const confirmed = await f.candidates.confirm({
        actor: f.actor,
        requestId: f.request.id,
        requestRevision: f.request.revision,
        candidateId: candidate.id,
      });
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.actor.actorUserId,
      };
      const exported = await new PrismaTrainingPersonalDataExportRepository(client).read(input);
      if (exported.outcome !== 'FOUND') throw new Error('export missing');
      expect(exported.data.personalLearning).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: f.request.id,
            candidateConfirmedAt: confirmed.confirmedAt,
            lessonCandidate: candidate,
          }),
        ]),
      );
      for (const key of ['workspaceId', 'groupId', 'programEnrollmentId', 'userId'] as const) {
        await expect(
          f.candidates.readCandidate({
            ...f.actor,
            scope: { ...f.scope, [key]: randomUUID() },
          }),
        ).rejects.toThrow();
      }
      const deletion = new PrismaTrainingPersonalDataDeletionRepository(client);
      const target = { ...input, target: { kind: 'ALL' as const } };
      const preview = await deletion.preview(target);
      if (preview.outcome !== 'PREVIEW') throw new Error('preview missing');
      expect(
        (await deletion.delete({ ...target, revision: preview.preview.revision, now })).outcome,
      ).toBe('DELETED');
      expect(await client.personalLearningRequest.count({ where: f.scope })).toBe(0);
      await expect(f.candidates.readCandidate(f.actor)).rejects.toThrow();
    });
    async function dynamicPracticeFixture(
      seatKind: 'INTERNAL' | 'EXTERNAL' | false = false,
      withInteraction = false,
      scenario?: Parameters<typeof lessonFixture>[0],
    ) {
      const f = await lessonFixture(scenario);
      const candidate = await f.candidates.save(
        withInteraction
          ? {
              ...f.input,
              proposal: {
                ...f.input.proposal,
                interaction: {
                  version: 'LEARNING_INTERACTIVE_V1',
                  format: 'TIMELINE',
                  difficulty: 'STANDARD',
                  estimatedMinutes: 4,
                  title: '見出しを見直す',
                  objective: f.input.proposal.outcome,
                  scenario: '案内の順番を整理する。',
                  sources: [{ label: '最初の案内', text: '日時が書かれている。' }],
                  question: '最初に確認する情報は何か。',
                  options: [
                    { id: 'date', label: '日時', feedback: '元の案内にある。' },
                    { id: 'capacity', label: '定員', feedback: '先に確認するのは日時。' },
                  ],
                  correctOptionId: 'date',
                  criterion: '元の案内を確認する。',
                },
              },
            }
          : f.input,
      );
      await f.candidates.confirm({
        actor: f.actor,
        requestId: f.request.id,
        requestRevision: 2,
        candidateId: candidate.id,
      });
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPracticePolicy: {
              enabled: true,
              version: 'LEARNER_PRACTICE_TOOL_INDEPENDENT_V1',
            },
          },
        },
      });
      if (seatKind) {
        await client.serviceProgram.update({
          where: { id: f.enrollment.serviceProgramId },
          data: {
            settings: {
              moduleKey: 'AI_TRAINING_V1',
              trainingOperations: {
                notificationsEnabled: false,
                postponedReminderEnabled: false,
              },
              personalLearningPilot: {
                enabled: true,
                learningMode: 'DYNAMIC_V1',
                enrollmentIds: [f.enrollment.id],
                participantControl: {
                  version: 'PILOT_PARTICIPANT_CAP_V1',
                  revision: 1,
                  externalParticipantCap: 5,
                  internalParticipantCap: 1,
                  currentWave: 1,
                  currentWaveCap: 5,
                },
              },
            },
          },
        });
        await client.personalLearningPilotSeat.create({
          data: {
            workspaceId: f.scope.workspaceId,
            groupId: f.scope.groupId,
            serviceProgramId: f.enrollment.serviceProgramId,
            participantHash: pilotParticipantHash(f.enrollment.serviceProgramId, f.scope.userId),
            programEnrollmentId: f.enrollment.id,
            kind: seatKind,
            cohort: seatKind === 'INTERNAL' ? 'INTERNAL' : 'WAVE_1',
            seatNumber: 1,
          },
        });
      }
      const practice = new PrismaPersonalLearningPracticeRepository(client, () => now);
      const start = {
        actor: f.actor,
        requestId: f.request.id,
        requestRevision: 2,
        candidateId: candidate.id,
      };
      return { ...f, practice, start };
    }
    it.each(['INTERNAL', 'EXTERNAL'] as const)(
      'allows dynamic learning on a live %s seat before revocation',
      async (seatKind) => {
        const f = await dynamicPracticeFixture(seatKind);
        const request = new PrismaPersonalLearningRequestRepository(client, () => now);
        await expect(request.readRequest(f.actor)).resolves.toMatchObject({
          id: f.request.id,
          originalText: f.request.originalText,
        });
        expect((await f.practice.readPractice(f.actor)).allowed).toBe(true);
        expect(await f.practice.startPractice(f.start)).toMatchObject({
          candidate: { id: f.start.candidateId },
        });
        const seat = await client.personalLearningPilotSeat.findUniqueOrThrow({
          where: {
            serviceProgramId_programEnrollmentId: {
              serviceProgramId: f.enrollment.serviceProgramId,
              programEnrollmentId: f.enrollment.id,
            },
          },
        });
        await client.personalLearningPilotSeat.update({
          where: { id: seat.id },
          data: { revokedAt: new Date() },
        });
        await expect(request.readRequest(f.actor)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      },
    );
    it('preserves interactive material through reading, submission, and assessment', async () => {
      const f = await dynamicPracticeFixture('EXTERNAL', true);
      const candidate = await f.candidates.readCandidate(f.actor);
      if (!candidate) throw new Error('candidate missing');
      expect(candidate.proposal.interaction).toMatchObject({ version: 'LEARNING_INTERACTIVE_V1' });
      const current = await f.practice.startPractice(f.start);
      expect(current.candidate.proposal).toEqual(candidate.proposal);
      expect((await f.practice.readPractice(f.actor)).current?.candidate.proposal).toEqual(
        candidate.proposal,
      );
      const answers = new PrismaTrainingAnswerRepository(client, () => now);
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        actorUserId: f.actor.actorUserId,
        programEnrollmentId: f.enrollment.id,
        missionAssignmentId: current.assignmentId,
        answer: '見出しを一か所直した文章です。',
        practiceEvidence: {
          kind: 'TEXT' as const,
          content: '見出しを一か所直した文章です。',
          expectedRevision: 0,
          candidateId: current.candidate.id,
          materialVersion: current.candidate.materialVersion,
          quizOptionId: 'date',
        },
        idempotencyKey: randomUUID(),
        occurredAt: now,
      };
      await expect(
        answers.submit({
          ...input,
          practiceEvidence: { ...input.practiceEvidence, quizOptionId: 'other-lesson-option' },
        }),
      ).resolves.toEqual({ outcome: 'CONFLICT' });
      const submitted = await answers.submit(input);
      if (submitted.outcome !== 'SUBMITTED') throw new Error('evidence not saved');
      await expect(answers.submit(input)).resolves.toMatchObject({
        outcome: 'ALREADY_SUBMITTED',
        answer: { id: submitted.answer.id },
      });
      await expect(
        answers.submit({
          ...input,
          practiceEvidence: { ...input.practiceEvidence, quizOptionId: 'capacity' },
        }),
      ).resolves.toEqual({ outcome: 'CONFLICT' });
      expect((await f.practice.readPractice(f.actor)).current?.submissions).toMatchObject([
        { answerId: submitted.answer.id, quizOptionId: 'date' },
      ]);
      await expect(
        new PrismaPersonalLearningAssessmentGate(client, () => now).authorizeAssessment(
          f.actor,
          current.assignmentId,
          submitted.answer.id,
        ),
      ).resolves.toBeUndefined();
    });
    it('dynamic practice: starts once without a prepared Profile and keeps original material across a new wish', async () => {
      const f = await dynamicPracticeFixture();
      expect(await client.trainingParticipantProfile.count()).toBe(0);
      const first = await f.practice.startPractice(f.start);
      expect(await f.practice.startPractice(f.start)).toEqual(first);
      expect(await client.programMissionAssignment.count()).toBe(1);
      expect(
        await client.programMemberGoal.findUniqueOrThrow({ where: { id: first.goalId } }),
      ).toMatchObject({ status: 'ACTIVE' });
      expect(
        (await new PrismaPersonalLearningPersistenceRepository(client, () => now).read(f.actor))
          .plans[0]?.plan.steps[0]?.definition.definitionKey,
      ).toMatch(/^LESSON_/);
      const note = {
        actor: f.actor,
        assignmentId: first.assignmentId,
        operationId: randomUUID(),
        expectedRevision: 0,
        text: '見出しを直せた。公開・独力更新はまだ確認していない',
      };
      const reported = await f.practice.recordPracticeNote(note);
      expect(await f.practice.recordPracticeNote(note)).toEqual(reported);
      expect(reported.note).toMatchObject({
        revision: 1,
        evidenceLevel: 'SELF_REPORT',
        text: note.text,
      });
      await expect(
        f.practice.recordPracticeNote({ ...note, operationId: randomUUID() }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      await expect(
        f.practice.recordPracticeNote({ ...note, text: '違う報告' }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      await f.requests.saveRequest({
        ...f.actor,
        content: { ...requestContent, originalText: 'AIで発表の練習をしたい' },
        expectedRevision: 2,
        idempotencyKey: randomUUID(),
      });
      expect((await f.practice.readPractice(f.actor)).current).toEqual(reported);
      expect(await f.practice.startPractice(f.start)).toEqual(reported);
      const assignment = await client.programMissionAssignment.findUniqueOrThrow({
        where: { id: first.assignmentId },
      });
      expect(assignment).toMatchObject({ status: 'STARTED', completedAt: null });
      expect(await client.trainingMissionAnswer.count()).toBe(0);
      expect(await client.learningDefinitionApproval.count()).toBe(0);
    });
    it('starts and advances a second topic while the migrated first practice stays active', async () => {
      const f = await dynamicPracticeFixture('EXTERNAL');
      const firstPractice = await f.practice.startPractice(f.start);
      const program = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.enrollment.serviceProgramId },
      });
      const settings = program.settings as { personalLearningPilot: Prisma.JsonObject };
      await client.serviceProgram.update({
        where: { id: program.id },
        data: {
          settings: {
            ...settings,
            personalLearningPilot: {
              ...settings.personalLearningPilot,
              learningFeatures: {
                conversation: false,
                multiTopic: true,
                lineLearning: false,
                extendedScope: false,
              },
            },
          },
        },
      });
      const topics = new PrismaPersonalLearningTopicRepository(client);
      const first = await topics.create(f.scope, { title: '最初のテーマ' });
      const second = await topics.create(f.scope, { title: 'スマートフォンの練習' });
      if (first.outcome !== 'CREATED' || second.outcome !== 'CREATED')
        throw new Error('topic fixture creation failed');
      const firstActor = { ...f.actor, topicId: first.topic.id };
      const actor = { ...f.actor, topicId: second.topic.id };

      expect((await f.practice.readPractice(firstActor)).current?.assignmentId).toBe(
        firstPractice.assignmentId,
      );
      expect((await f.practice.readPractice(actor)).current).toBeNull();
      const request = await f.requests.saveRequest({
        ...actor,
        content: { ...requestContent, deviceType: 'SMARTPHONE', toolDescription: 'ChatGPT' },
        expectedRevision: 0,
        idempotencyKey: randomUUID(),
      });
      const operation = {
        ...f.operation,
        actor,
        requestId: request.id,
        expectedRequestRevision: request.revision,
        operationId: randomUUID(),
      };
      const permit = await f.repo.admit(operation);
      await f.repo.record({ operation, permit, measurement: f.measurement, requestFinished: true });
      const candidate = await f.candidates.save({
        ...f.input,
        actor,
        request,
        usageKey: `personal-learning-operation:${permit.operationHash}`,
      });
      const start = {
        actor,
        requestId: request.id,
        requestRevision: request.revision,
        candidateId: candidate.id,
      };
      await f.candidates.confirm(start);
      await expect(f.practice.startPractice({ ...start, actor: firstActor })).rejects.toMatchObject(
        {
          code: 'CONFLICT',
        },
      );
      const current = await f.practice.startPractice(start);
      expect(await f.practice.startPractice(start)).toEqual(current);
      expect(current.assignmentId).not.toBe(firstPractice.assignmentId);
      expect((await f.practice.readPractice(firstActor)).current?.assignmentId).toBe(
        firstPractice.assignmentId,
      );
      expect((await f.practice.readPractice(actor)).current?.assignmentId).toBe(
        current.assignmentId,
      );
      const answer = await new PrismaTrainingAnswerRepository(client, () => now).submit({
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        actorUserId: actor.actorUserId,
        programEnrollmentId: f.enrollment.id,
        missionAssignmentId: current.assignmentId,
        answer: '二つ目のテーマの提出',
        practiceEvidence: {
          kind: 'TEXT',
          content: '二つ目のテーマの提出',
          expectedRevision: 0,
          candidateId: current.candidate.id,
          materialVersion: current.candidate.materialVersion,
        },
        idempotencyKey: randomUUID(),
        occurredAt: now,
      });
      if (answer.outcome !== 'SUBMITTED') throw new Error('topic submission not saved');
      const gate = new PrismaPersonalLearningAssessmentGate(client, () => now);
      await expect(
        gate.authorizeAssessment(firstActor, current.assignmentId, answer.answer.id),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(
        gate.authorizeAssessment(f.actor, current.assignmentId, answer.answer.id),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(
        gate.authorizeAssessment(actor, current.assignmentId, answer.answer.id),
      ).resolves.toBeUndefined();
      await client.trainingMissionAnswer.update({
        where: { id: answer.answer.id },
        data: {
          evaluationStatus: 'READY',
          evaluation: {
            schemaVersion: 'PERSONAL_LEARNING_EVIDENCE_REVIEW_V1',
            candidateId: current.candidate.id,
            materialVersion: current.candidate.materialVersion,
            revision: 1,
            kind: 'TEXT',
            review: {
              state: 'CURRENT_STEP_EVIDENCE',
              observed: ['二つ目のテーマの提出を確認'],
              notEstablished: [],
              feedback: '今回の練習を確認しました。',
              nextAction: '条件を変えて試してください。',
            },
          },
          evaluatedAt: now,
        },
      });
      const nextRequest = await f.practice.createNextPracticeRequest({
        actor,
        assignmentId: current.assignmentId,
        operationId: randomUUID(),
      });
      const nextOperation = {
        ...operation,
        requestId: nextRequest.id,
        expectedRequestRevision: nextRequest.revision,
        operationId: randomUUID(),
      };
      const nextPermit = await f.repo.admit(nextOperation);
      await f.repo.record({
        operation: nextOperation,
        permit: nextPermit,
        measurement: f.measurement,
        requestFinished: true,
      });
      const nextCandidate = await f.candidates.save({
        ...f.input,
        actor,
        request: nextRequest,
        usageKey: `personal-learning-operation:${nextPermit.operationHash}`,
      });
      const nextStart = {
        actor,
        requestId: nextRequest.id,
        requestRevision: nextRequest.revision,
        candidateId: nextCandidate.id,
      };
      await f.candidates.confirm(nextStart);
      const switchInput = { ...nextStart, previousAssignmentId: current.assignmentId };
      const next = await f.practice.startPractice(switchInput);
      expect(next).toMatchObject({ planId: current.planId, planRevision: 2 });
      expect(next.assignmentId).not.toBe(current.assignmentId);
      expect(await f.practice.startPractice(switchInput)).toEqual(next);
      expect((await f.practice.readPractice(firstActor)).current?.assignmentId).toBe(
        firstPractice.assignmentId,
      );
      expect(
        await client.programMissionAssignment.findUniqueOrThrow({
          where: { id: current.assignmentId },
        }),
      ).toMatchObject({ status: 'COMPLETED' });
    });
    it('dynamic practice: submits typed evidence revisions and keeps every answer bound to the confirmed material', async () => {
      const f = await dynamicPracticeFixture('EXTERNAL', true);
      const current = await f.practice.startPractice(f.start);
      const answers = new PrismaTrainingAnswerRepository(client, () => now);
      const firstInput = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        actorUserId: f.actor.actorUserId,
        programEnrollmentId: f.enrollment.id,
        missionAssignmentId: current.assignmentId,
        answer: '見出しを一か所直した文章です。',
        practiceEvidence: {
          kind: 'TEXT' as const,
          content: '見出しを一か所直した文章です。',
          expectedRevision: 0,
          candidateId: current.candidate.id,
          materialVersion: current.candidate.materialVersion,
        },
        idempotencyKey: randomUUID(),
        occurredAt: now,
      };
      const first = await answers.submit(firstInput);
      expect(first.outcome).toBe('SUBMITTED');
      if (first.outcome !== 'SUBMITTED') throw new Error('first evidence not saved');
      expect(await answers.submit(firstInput)).toMatchObject({ outcome: 'ALREADY_SUBMITTED' });
      expect(
        await answers.submit({
          ...firstInput,
          practiceEvidence: { ...firstInput.practiceEvidence, content: '別の内容' },
          answer: '別の内容',
        }),
      ).toMatchObject({ outcome: 'CONFLICT' });
      await expect(
        new PrismaPersonalLearningAssessmentGate(client, () => now).authorizeAssessment(
          f.actor,
          current.assignmentId,
          first.answer.id,
        ),
      ).resolves.toBeUndefined();
      const firstAnswerValue = await client.trainingMissionAnswer.findUniqueOrThrow({
        where: { id: first.answer.id },
      });
      await client.trainingMissionAnswer.update({
        where: { id: first.answer.id },
        data: {
          evaluationStatus: 'READY',
          evaluation: {
            schemaVersion: 'PERSONAL_LEARNING_EVIDENCE_REVIEW_V1',
            candidateId: current.candidate.id,
            materialVersion: 1,
            revision: 1,
            kind: 'TEXT',
            review: {
              state: 'FOLLOW_UP',
              observed: [],
              notEstablished: current.candidate.proposal.criteria,
              feedback: 'もう一点確認します。',
              nextAction: '同じ基準でもう一つ提出してください。',
            },
          },
          evaluatedAt: now,
        },
      });
      await expect(
        f.practice.createNextPracticeRequest({
          actor: f.actor,
          assignmentId: current.assignmentId,
          operationId: randomUUID(),
        }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      const secondInput = {
        ...firstInput,
        answer: '本人の報告です。',
        practiceEvidence: {
          ...firstInput.practiceEvidence,
          kind: 'SELF_REPORT' as const,
          content: '本人の報告です。',
          expectedRevision: 1,
        },
        idempotencyKey: randomUUID(),
      };
      const second = await answers.submit(secondInput);
      expect(second.outcome).toBe('SUBMITTED');
      await client.trainingMissionAnswer.updateMany({
        where: { missionAssignmentId: current.assignmentId },
        data: { createdAt: now },
      });
      const refreshed = await f.practice.readPractice(f.actor);
      expect(
        refreshed.current?.submissions.map(({ revision, kind, status }) => ({
          revision,
          kind,
          status,
        })),
      ).toEqual([
        { revision: 1, kind: 'TEXT', status: 'READY' },
        { revision: 2, kind: 'SELF_REPORT', status: 'PENDING' },
      ]);
      expect(
        (await client.trainingMissionAnswer.findUniqueOrThrow({ where: { id: first.answer.id } }))
          .answer,
      ).toBe(firstAnswerValue.answer);
      expect(
        (
          await client.programMissionAssignment.findUniqueOrThrow({
            where: { id: current.assignmentId },
          })
        ).status,
      ).toBe('STARTED');
    });
    it.each([false, true])('next practice (interactive=%s)', async (interactive) => {
      const f = await dynamicPracticeFixture('EXTERNAL', interactive);
      const first = await f.practice.startPractice(f.start);
      await f.practice.recordPracticeFeedback({
        actor: f.actor,
        assignmentId: first.assignmentId,
        category: 'USE_SPREADSHEET',
      });
      const answers = new PrismaTrainingAnswerRepository(client, () => now);
      const text = '見出しを一か所、自分で直しました。';
      const evidence = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        actorUserId: f.actor.actorUserId,
        programEnrollmentId: f.enrollment.id,
        missionAssignmentId: first.assignmentId,
        answer: text,
        practiceEvidence: {
          kind: 'TEXT' as const,
          content: text,
          expectedRevision: 0,
          candidateId: first.candidate.id,
          materialVersion: 1,
        },
        idempotencyKey: randomUUID(),
        occurredAt: now,
      };
      const proposalInput = {
        actor: f.actor,
        assignmentId: first.assignmentId,
        operationId: randomUUID(),
      };
      let recoveryOperation: PersonalLearningTextOperation | undefined;
      if (interactive && first.candidate.proposal.status === 'READY') {
        const preliminary = await answers.submit(evidence);
        if (preliminary.outcome !== 'SUBMITTED') throw new Error('first evidence not saved');
        await expect(f.practice.createRecoveryPracticeRequest(proposalInput)).rejects.toMatchObject(
          {
            code: 'CONFLICT',
          },
        );
        const review = {
          state: 'FOLLOW_UP',
          observed: ['見出しを直した'],
          notEstablished: ['見出しを並べ替えた理由'],
          feedback: '理由を確認します。',
          nextAction: '順番を選んだ理由も書いてください。',
        };
        const evaluation = {
          schemaVersion: 'PERSONAL_LEARNING_EVIDENCE_REVIEW_V1',
          candidateId: first.candidate.id,
          materialVersion: 1,
          revision: 1,
          kind: 'TEXT',
          review,
        };
        await client.trainingMissionAnswer.update({
          where: { id: preliminary.answer.id },
          data: {
            evaluationStatus: 'READY',
            evaluation: { ...evaluation, candidateId: randomUUID() },
            evaluatedAt: now,
          },
        });
        await expect(f.practice.createRecoveryPracticeRequest(proposalInput)).rejects.toMatchObject(
          {
            code: 'CONFLICT',
          },
        );
        await client.trainingMissionAnswer.update({
          where: { id: preliminary.answer.id },
          data: { evaluation },
        });
        await expect(f.practice.createNextPracticeRequest(proposalInput)).rejects.toMatchObject({
          code: 'CONFLICT',
        });
        const recovery = await f.practice.createRecoveryPracticeRequest(proposalInput);
        expect(recovery.originalText).toEqual(first.candidate.originalText);
        expect(recovery.currentPosition).toContain('【復習・同じ学習目標】');
        expect(recovery.currentPosition).toContain(first.candidate.proposal.outcome);
        expect(recovery.currentPosition).toContain('見出しを並べ替えた理由');
        expect(recovery.currentPosition).toContain('案内の順番を整理する。');
        expect(recovery.currentPosition?.length).toBeLessThanOrEqual(500);
        await expect(
          f.practice.createRecoveryPracticeRequest({ ...proposalInput, operationId: randomUUID() }),
        ).resolves.toEqual(recovery);
        await expect(
          f.candidates.readLessonRequest(f.actor, recovery.id, recovery.revision),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
        await expect(
          f.candidates.readLessonRequest(f.actor, recovery.id, recovery.revision, true),
        ).resolves.toMatchObject({
          ...recovery,
          previousInteraction: first.candidate.proposal.interaction,
          previousOutcome: first.candidate.proposal.outcome,
        });
        const original = first.candidate.proposal.interaction;
        if (!original) throw new Error('interaction fixture missing');
        recoveryOperation = {
          ...f.operation,
          operationId: randomUUID(),
          requestId: recovery.id,
          expectedRequestRevision: recovery.revision,
        };
        const permit = await f.repo.admit(recoveryOperation);
        await f.repo.record({
          operation: recoveryOperation,
          permit,
          measurement: f.measurement,
          requestFinished: true,
        });
        const recoveryInput = {
          ...f.input,
          request: recovery,
          usageKey: `personal-learning-operation:${permit.operationHash}`,
        };
        await expect(
          f.candidates.save({ ...recoveryInput, proposal: first.candidate.proposal }, true),
        ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
        const supportingCandidate = await f.candidates.save(
          {
            ...recoveryInput,
            proposal: {
              ...first.candidate.proposal,
              interaction: {
                ...original,
                format: 'EVIDENCE_COMPARE',
                difficulty: 'GUIDED',
                scenario: '新しい申込案内の見出しを確認する。',
                question: '二つの資料を比べて先頭の見出しを決めるには何を確認するか。',
              },
            },
          },
          true,
        );
        expect(await f.candidates.readCandidate(f.actor)).toBeNull();
        expect(await f.candidates.readCandidate(f.actor, true)).toEqual(supportingCandidate);
        expect((await f.practice.readPractice(f.actor)).current).toMatchObject({
          assignmentId: first.assignmentId,
          candidate: { id: first.candidate.id },
          nextCandidate: null,
          recoveryCandidate: supportingCandidate,
          planRevision: 1,
        });
        const forgedStart = {
          actor: f.actor,
          requestId: recovery.id,
          requestRevision: recovery.revision,
          candidateId: supportingCandidate.id,
        };
        await expect(f.candidates.confirm(forgedStart)).rejects.toMatchObject({ code: 'CONFLICT' });
        await expect(
          f.practice.startPractice({ ...forgedStart, previousAssignmentId: first.assignmentId }),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
      }
      const submitted = await answers.submit(
        interactive
          ? {
              ...evidence,
              idempotencyKey: randomUUID(),
              practiceEvidence: { ...evidence.practiceEvidence, expectedRevision: 1 },
            }
          : evidence,
      );
      if (submitted.outcome !== 'SUBMITTED') throw new Error('evidence not saved');
      if (interactive) {
        expect((await f.practice.readPractice(f.actor)).current?.recoveryCandidate).toBeNull();
        if (!recoveryOperation) throw new Error('recovery operation fixture missing');
        await expect(
          f.repo.admit({ ...recoveryOperation, operationId: randomUUID() }),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
        await expect(f.practice.createRecoveryPracticeRequest(proposalInput)).rejects.toMatchObject(
          {
            code: 'CONFLICT',
          },
        );
      }
      await client.trainingMissionAnswer.update({
        where: { id: submitted.answer.id },
        data: {
          evaluationStatus: 'READY',
          evaluation: {
            schemaVersion: 'PERSONAL_LEARNING_EVIDENCE_REVIEW_V1',
            candidateId: first.candidate.id,
            materialVersion: 1,
            revision: interactive ? 2 : 1,
            kind: 'TEXT',
            review: {
              state: 'CURRENT_STEP_EVIDENCE',
              observed: [text],
              notEstablished: ['支援を減らした別の実践'],
              feedback: '提出文で今回の変更を確認しました。',
              nextAction: '次は見出しの順番も自分で比べてください。',
            },
          },
          evaluatedAt: now,
        },
      });
      const nextRequestContext = await f.practice.createNextPracticeRequest({
        actor: f.actor,
        assignmentId: first.assignmentId,
        operationId: randomUUID(),
      });
      expect(nextRequestContext).toMatchObject({
        originalText: first.candidate.originalText,
        revision: first.candidate.requestRevision + (interactive ? 2 : 1),
      });
      expect(nextRequestContext.currentPosition).toContain('前の実践で確認できた点');
      expect(nextRequestContext.currentPosition).toContain('本人の練習への要望');
      const designHint = '次の実践形式の参考: 業務シミュレーション・応用・約6分';
      if (interactive) {
        expect(nextRequestContext.currentPosition).toContain(designHint);
      } else {
        expect(nextRequestContext.currentPosition).not.toContain('次の実践形式の参考');
      }
      expect(nextRequestContext.currentPosition?.length).toBeLessThanOrEqual(500);
      expect(
        await f.practice.createNextPracticeRequest({
          actor: f.actor,
          assignmentId: first.assignmentId,
          operationId: randomUUID(),
        }),
      ).toEqual(nextRequestContext);
      const clarificationId = randomUUID();
      const question = '別の練習用資料を用意できますか？';
      await client.personalLearningRequest.update({
        where: { id: nextRequestContext.id },
        data: {
          lessonCandidate: {
            id: clarificationId,
            requestId: nextRequestContext.id,
            requestRevision: nextRequestContext.revision,
            originalText: nextRequestContext.originalText,
            policyVersion: 'LEARNER_PRACTICE_TOOL_INDEPENDENT_V1',
            materialVersion: 1,
            promptVersion: 'learning-lesson-tool-independent-v2',
            usageKey: 'personal-learning-operation:' + 'a'.repeat(64),
            createdAt: now.toISOString(),
            confirmedAt: null,
            proposal: {
              status: 'NEEDS_CONTEXT',
              reason: '練習に使える資料を確認する',
              questions: [question],
              outcome: '',
              explanation: '',
              example: '',
              practice: [],
              evidence: [],
              criteria: [],
            },
          },
        },
      });
      const clarificationInput = {
        actor: f.actor,
        assignmentId: first.assignmentId,
        operationId: randomUUID(),
        clarification: { candidateId: clarificationId, answer: '別の練習用資料を用意できます。' },
      };
      const revised = await f.practice.createNextPracticeRequest(clarificationInput);
      expect(revised.revision).toBe(nextRequestContext.revision + 1);
      expect(revised.currentPosition).toContain('前の実践で確認できた点');
      expect(revised.currentPosition).toContain(question);
      expect(revised.currentPosition).toContain(clarificationInput.clarification.answer);
      expect(revised.currentPosition?.length).toBeLessThanOrEqual(500);
      expect(await f.practice.createNextPracticeRequest(clarificationInput)).toEqual(revised);
      await expect(
        f.practice.createNextPracticeRequest({ ...clarificationInput, operationId: randomUUID() }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      expect((await f.practice.readPractice(f.actor)).current).toMatchObject({
        assignmentId: first.assignmentId,
        nextCandidate: null,
      });
      const nextRequest = await client.personalLearningRequest.findFirstOrThrow({
        where: f.scope,
        orderBy: { revision: 'desc' },
      });
      const nextCandidateId = randomUUID();
      await client.personalLearningRequest.update({
        where: { id: nextRequest.id },
        data: {
          candidateConfirmedAt: now,
          lessonCandidate: {
            id: nextCandidateId,
            requestId: nextRequest.id,
            requestRevision: nextRequest.revision,
            originalText: nextRequest.originalText,
            policyVersion: 'LEARNER_PRACTICE_TOOL_INDEPENDENT_V1',
            materialVersion: 1,
            promptVersion: 'learning-lesson-tool-independent-v2',
            usageKey: 'personal-learning-operation:' + 'a'.repeat(64),
            createdAt: now.toISOString(),
            confirmedAt: null,
            proposal: {
              status: 'READY',
              reason: '確認した前回の結果から次へ進む',
              questions: [],
              outcome: '見出しの順番を比べる',
              explanation: '伝える順序を確認します。',
              example: '重要な情報を先に置く',
              practice: ['見出しの順番を自分で一度入れ替える'],
              evidence: ['変更前後の見出し'],
              criteria: ['変更理由を説明できる'],
            },
          },
        },
      });
      expect((await f.practice.readPractice(f.actor)).current?.nextCandidate).toMatchObject({
        id: nextCandidateId,
        confirmedAt: now.toISOString(),
      });
      const next = await f.practice.startPractice({
        actor: f.actor,
        requestId: nextRequest.id,
        requestRevision: nextRequest.revision,
        candidateId: nextCandidateId,
        previousAssignmentId: first.assignmentId,
      });
      expect(next).toMatchObject({
        goalId: first.goalId,
        planId: first.planId,
        planRevision: 2,
        candidate: { id: nextCandidateId },
      });
      expect(
        await f.practice.startPractice({
          actor: f.actor,
          requestId: nextRequest.id,
          requestRevision: nextRequest.revision,
          candidateId: nextCandidateId,
          previousAssignmentId: first.assignmentId,
        }),
      ).toEqual(next);
      expect(
        await client.programMissionAssignment.findUniqueOrThrow({
          where: { id: first.assignmentId },
        }),
      ).toMatchObject({ status: 'COMPLETED', completedAt: now });
      expect(
        await client.trainingMissionAnswer.findUniqueOrThrow({
          where: { id: submitted.answer.id },
        }),
      ).toMatchObject({ evaluationStatus: 'READY' });
      const plans = await new PrismaPersonalLearningPersistenceRepository(client, () => now).read(
        f.actor,
      );
      expect(
        plans.plans.map(({ plan }) => ({ revision: plan.revision, status: plan.status })),
      ).toContainEqual({ revision: 2, status: 'CONFIRMED' });

      const nextAnswer = await answers.submit({
        ...evidence,
        missionAssignmentId: next.assignmentId,
        idempotencyKey: randomUUID(),
        practiceEvidence: {
          ...evidence.practiceEvidence,
          candidateId: next.candidate.id,
          materialVersion: next.candidate.materialVersion,
        },
      });
      if (nextAnswer.outcome !== 'SUBMITTED') throw new Error('next evidence not saved');
      await expect(
        new PrismaPersonalLearningAssessmentGate(client, () => now).authorizeAssessment(
          f.actor,
          next.assignmentId,
          nextAnswer.answer.id,
        ),
      ).resolves.toBeUndefined();
      const telemetry = new PrismaPersonalLearningAiCallRepository(client);
      await expect(
        telemetry.resolve(f.actor, next.assignmentId, nextAnswer.answer.id),
      ).resolves.toMatchObject({
        planId: next.planId,
        planRevision: 2,
        candidateId: next.candidate.id,
      });
      const usageKey = `training-evaluation:${nextAnswer.answer.id}:${randomUUID()}:attempt:1`;
      await telemetry.record({
        actor: f.actor,
        assignmentId: next.assignmentId,
        answerId: nextAnswer.answer.id,
        usageKey,
        measurement: f.measurement,
        registry: [],
      });
      const recorded = await client.programActionEvent.findFirstOrThrow({
        where: {
          programEnrollmentId: f.enrollment.id,
          idempotencyKey: `personal-learning-ai-call:${usageKey}`,
        },
      });
      expect(recorded.metadata).toMatchObject({ planRevision: 2, candidateId: next.candidate.id });
      await expect(
        telemetry.resolve(f.actor, first.assignmentId, submitted.answer.id),
      ).resolves.toMatchObject({ planRevision: 1, candidateId: first.candidate.id });
    });
    it.each([
      {
        name: 'A - smartphone beginner',
        aim: 'スマートフォンでChatGPTの基本操作を覚えたい',
        device: 'SMARTPHONE',
        experience: 'AIを初めて使う',
        outcome: '短い質問を入力し返答を確認する',
        sample: '明日の持ち物を箇条書きで質問した',
        next: '質問に条件を加え返答を比較する',
      },
      {
        name: 'B - sales',
        aim: 'AIで営業資料を作成したい',
        device: 'PC',
        experience: 'Windowsで提案資料を作る',
        outcome: '架空顧客の要望から提案の見出しを作る',
        sample: '要望を3件整理し未確認の納期に印を付けた',
        next: '提案の各見出しを顧客要望と照合する',
      },
      {
        name: 'C - office',
        aim: 'AIで日常の事務作業を効率化したい',
        device: 'PC',
        experience: 'Windowsで会議案内を作る',
        outcome: '架空の会議日程から案内を作る',
        sample: '日程表の時刻と案内文を照合した',
        next: '別の会議案内で確認項目を再利用する',
      },
      {
        name: 'D - unexpected library learning',
        aim: '図書館の外国語利用案内を分かりやすくしたい',
        device: 'PC',
        experience: '利用案内を作るが翻訳経験は少ない',
        outcome: '架空の貸出案内を短い外国語に変換する',
        sample: '原文の貸出日数と翻訳案の日数を照合した',
        next: '別の利用規則で原文にない条件がないか調べる',
      },
    ] as const)('four learner flow: $name', async (profile) => {
      const f = await dynamicPracticeFixture('EXTERNAL', false, {
        request: {
          originalText: profile.aim,
          deviceType: profile.device,
          toolDescription: 'ChatGPT',
          experienceDescription: profile.experience,
          currentPosition: null,
        },
        outcome: profile.outcome,
        sample: profile.sample,
      });
      const first = await f.practice.startPractice(f.start);
      expect(first.candidate.originalText).toBe(profile.aim);
      expect(first.environment.deviceType).toBe(profile.device);
      expect(first.candidate.proposal.outcome).toBe(profile.outcome);
      const answers = new PrismaTrainingAnswerRepository(client, () => now);
      const telemetry = new PrismaPersonalLearningAiCallRepository(client);
      const gate = new PrismaPersonalLearningAssessmentGate(client, () => now);
      const submit = async (practice: typeof first, content: string) => {
        const submitted = await answers.submit({
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          actorUserId: f.actor.actorUserId,
          programEnrollmentId: f.enrollment.id,
          missionAssignmentId: practice.assignmentId,
          answer: content,
          practiceEvidence: {
            kind: 'TEXT',
            content,
            expectedRevision: 0,
            candidateId: practice.candidate.id,
            materialVersion: 1,
          },
          idempotencyKey: randomUUID(),
          occurredAt: now,
        });
        if (submitted.outcome !== 'SUBMITTED') throw new Error('synthetic evidence not saved');
        await gate.authorizeAssessment(f.actor, practice.assignmentId, submitted.answer.id);
        await expect(
          telemetry.resolve(f.actor, practice.assignmentId, submitted.answer.id),
        ).resolves.toMatchObject({
          planRevision: practice.planRevision,
          candidateId: practice.candidate.id,
        });
        await client.trainingMissionAnswer.update({
          where: { id: submitted.answer.id },
          data: {
            evaluationStatus: 'READY',
            evaluatedAt: now,
            evaluation: {
              schemaVersion: 'PERSONAL_LEARNING_EVIDENCE_REVIEW_V1',
              candidateId: practice.candidate.id,
              materialVersion: 1,
              revision: 1,
              kind: 'TEXT',
              review: {
                state: 'CURRENT_STEP_EVIDENCE',
                observed: [content],
                notEstablished: ['別場面での再現'],
                feedback: '模擬評価で提出内容を確認しました。',
                nextAction: profile.next,
              },
            },
          },
        });
        expect((await f.practice.readPractice(f.actor)).current?.submissions.at(-1)).toMatchObject({
          status: 'READY',
          review: { state: 'CURRENT_STEP_EVIDENCE' },
        });
      };
      await submit(first, profile.sample);
      const request = await f.practice.createNextPracticeRequest({
        actor: f.actor,
        assignmentId: first.assignmentId,
        operationId: randomUUID(),
      });
      expect(request.originalText).toBe(profile.aim);
      expect(request.currentPosition).toContain(profile.next);
      const operation = {
        ...f.operation,
        requestId: request.id,
        expectedRequestRevision: request.revision,
        operationId: randomUUID(),
      };
      const permit = await f.repo.admit(operation);
      await f.repo.record({ operation, permit, measurement: f.measurement, requestFinished: true });
      const candidate = await f.candidates.save({
        ...f.input,
        request,
        usageKey: `personal-learning-operation:${permit.operationHash}`,
        proposal: { ...f.input.proposal, outcome: profile.next, practice: [profile.next] },
      });
      const nextInput = {
        actor: f.actor,
        requestId: request.id,
        requestRevision: request.revision,
        candidateId: candidate.id,
      };
      await f.candidates.confirm(nextInput);
      const next = await f.practice.startPractice({
        ...nextInput,
        previousAssignmentId: first.assignmentId,
      });
      expect(next).toMatchObject({ planRevision: 2, candidate: { id: candidate.id } });
      await submit(next, profile.next + 'を実施した模擬結果');
    });
    it('dynamic practice: isolates ownership, old answers, and profile goal overwrite', async () => {
      const f = await dynamicPracticeFixture();
      const first = await f.practice.startPractice(f.start);
      for (const key of [
        'workspaceId',
        'groupId',
        'programEnrollmentId',
        'groupMembershipId',
        'userId',
      ] as const) {
        const actor = { ...f.actor, scope: { ...f.scope, [key]: randomUUID() } };
        await expect(f.practice.readPractice(actor)).rejects.toThrow();
        await expect(f.practice.startPractice({ ...f.start, actor })).rejects.toThrow();
        await expect(
          f.practice.recordPracticeNote({
            actor,
            assignmentId: first.assignmentId,
            operationId: randomUUID(),
            expectedRevision: 0,
            text: '別人の記録',
          }),
        ).rejects.toThrow();
      }
      // Use an explicitly active synthetic period for the legacy repository's system-clock check.
      await client.programEnrollment.update({
        where: { id: f.enrollment.id },
        data: { startsAt: new Date('2026-01-01'), endsAt: new Date('2099-01-01') },
      });
      expect(
        await new PrismaTrainingAnswerRepository(client).submit({
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          actorUserId: f.actor.actorUserId,
          programEnrollmentId: f.enrollment.id,
          missionAssignmentId: first.assignmentId,
          answer: '旧6技能評価へ流してはいけない',
          idempotencyKey: randomUUID(),
          occurredAt: now,
        }),
      ).toEqual({ outcome: 'NOT_FOUND' });
      expect(await client.trainingMissionAnswer.count()).toBe(0);
      expect(
        await new PrismaTrainingInteractionRepository(client).record({
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          actorUserId: f.actor.actorUserId,
          programEnrollmentId: f.enrollment.id,
          missionAssignmentId: first.assignmentId,
          interactionType: 'HELP_REQUESTED',
          idempotencyKey: randomUUID(),
          occurredAt: now,
        }),
      ).toEqual({ outcome: 'NOT_FOUND' });
      expect(
        await new PrismaTrainingParticipantProfileRepository(client).save({
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          actorUserId: f.actor.actorUserId,
          programEnrollmentId: f.enrollment.id,
          role: 'OFFICE',
          aiLevel: 'BEGINNER',
          aiUseCases: [],
          workChallenges: [],
          preferredTopics: [],
          dailyMinutes: 5,
          learningGoalKey: 'USE_AI_IN_DAILY_WORK',
          idempotencyKey: randomUUID(),
          occurredAt: now,
        }),
      ).toEqual({ outcome: 'CONFLICT' });
      expect((await f.practice.readPractice(f.actor)).current?.goalId).toBe(first.goalId);
      await expect(
        f.practice.startPractice({ ...f.start, candidateId: randomUUID() }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
    });
    it('dynamic practice: unconfirmed, stale, or already executing material cannot start', async () => {
      const f = await dynamicPracticeFixture();
      await client.personalLearningRequest.update({
        where: { id: f.request.id },
        data: { candidateConfirmedAt: null },
      });
      await expect(f.practice.startPractice(f.start)).rejects.toMatchObject({ code: 'CONFLICT' });
      await client.personalLearningRequest.update({
        where: { id: f.request.id },
        data: { candidateConfirmedAt: now },
      });
      await expect(
        f.practice.startPractice({ ...f.start, requestRevision: 1 }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      const first = await f.practice.startPractice(f.start);
      // A legacy unfinished assignment may not be replaced even if its dynamic marker is absent.
      await client.programMissionAssignment.update({
        where: { id: first.assignmentId },
        data: { ruleVersion: 'SYNTHETIC_LEGACY' },
      });
      await expect(f.practice.startPractice(f.start)).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(await client.programMissionAssignment.count()).toBe(1);
    });
    it('dynamic practice: competing starts and notes cannot duplicate or overwrite work', async () => {
      const f = await dynamicPracticeFixture();
      const starts = await Promise.allSettled([
        f.practice.startPractice(f.start),
        f.practice.startPractice(f.start),
      ]);
      expect(starts.filter((r) => r.status === 'fulfilled').length).toBeGreaterThan(0);
      const first = await f.practice.startPractice(f.start);
      expect(await client.programMissionAssignment.count()).toBe(1);
      const base = { actor: f.actor, assignmentId: first.assignmentId, expectedRevision: 0 };
      const notes = await Promise.allSettled([
        f.practice.recordPracticeNote({ ...base, operationId: randomUUID(), text: '進めた' }),
        f.practice.recordPracticeNote({ ...base, operationId: randomUUID(), text: '止まった' }),
      ]);
      expect(notes.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect((await f.practice.readPractice(f.actor)).current?.note?.revision).toBe(1);
      expect(
        await client.programActionEvent.count({
          where: {
            missionAssignmentId: first.assignmentId,
            eventType: 'PERSONAL_LEARNING_PRACTICE_NOTE',
          },
        }),
      ).toBe(1);
    });
    it('dynamic practice: policy stop keeps saved material readable and ALL deletion clears notes/material', async () => {
      const f = await dynamicPracticeFixture();
      const first = await f.practice.startPractice(f.start);
      await f.practice.recordPracticeNote({
        actor: f.actor,
        assignmentId: first.assignmentId,
        operationId: randomUUID(),
        expectedRevision: 0,
        text: 'ここで止まった',
      });
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: { settings: { moduleKey: 'AI_TRAINING_V1' } },
      });
      expect((await f.practice.readPractice(f.actor)).allowed).toBe(false);
      expect((await f.practice.readPractice(f.actor)).current?.note?.text).toBe('ここで止まった');
      await expect(f.practice.startPractice(f.start)).rejects.toMatchObject({
        code: 'CONFIGURATION_ERROR',
      });
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.actor.actorUserId,
      };
      const exported = await new PrismaTrainingPersonalDataExportRepository(client).read(input);
      expect(exported.outcome).toBe('FOUND');
      if (exported.outcome !== 'FOUND') throw new Error('export required');
      expect(
        exported.data.personalLearning?.find((row) => row.kind === 'PRACTICE_NOTE'),
      ).toMatchObject({
        metadata: { text: 'ここで止まった', evidenceLevel: 'SELF_REPORT' },
      });
      expect(exported.data.assignments.find((row) => row.id === first.assignmentId)).toMatchObject({
        displaySnapshot: { dynamicPractice: { candidate: first.candidate } },
      });
      const deletion = new PrismaTrainingPersonalDataDeletionRepository(client);
      const target = { ...input, target: { kind: 'ALL' as const } };
      const preview = await deletion.preview(target);
      if (preview.outcome !== 'PREVIEW') throw new Error('preview required');
      expect(
        (await deletion.delete({ ...target, revision: preview.preview.revision, now })).outcome,
      ).toBe('DELETED');
      expect(
        await client.programMissionAssignment.count({
          where: { programEnrollmentId: f.enrollment.id },
        }),
      ).toBe(0);
      expect(await client.personalLearningPlanRevision.count({ where: f.scope })).toBe(0);
      expect(
        await client.programActionEvent.count({ where: { programEnrollmentId: f.enrollment.id } }),
      ).toBe(0);
      await expect(f.practice.readPractice(f.actor)).rejects.toThrow();
    });
    async function supportFixture() {
      const f = await dynamicPracticeFixture();
      const practice = await f.practice.startPractice(f.start);
      const support = new PrismaPracticeSupportRepository(client, () => now);
      const command = {
        actor: f.actor,
        assignmentId: practice.assignmentId,
        operationId: randomUUID(),
        expectedNoteRevision: 0,
        expectedSupportRevision: 0,
        reason: 'ENVIRONMENT_MISMATCH' as const,
        text: '画面が違う',
        image: null,
      };
      const advice = {
        cause: 'ENVIRONMENT_MISMATCH' as const,
        explanation: '端末や画面の違いを確認します',
        nextAction: 'いま画面に表示されている内容を短く教えてください',
        question: '',
      };
      const prepared = await support.prepareSupport(command);
      const operation: PersonalLearningTextOperation = {
        ...f.operation,
        requestId: f.request.id,
        expectedRequestRevision: f.request.revision,
        operationId: command.operationId,
        operationKind: 'PRACTICE_SUPPORT',
        practice: {
          assignmentId: practice.assignmentId,
          noteRevision: 0,
          supportRevision: 1,
          supportRequestId: prepared.request.id,
          imageSha256: null,
        },
      };
      const complete = async () => {
        const permit = await f.repo.admit(operation);
        await f.repo.record({
          operation,
          permit,
          measurement: f.measurement,
          requestFinished: true,
        });
        return support.completeSupport({
          command,
          requestId: prepared.request.id,
          advice,
          promptVersion: operation.promptVersion,
          usageKey: `personal-learning-operation:${permit.operationHash}`,
        });
      };
      return { ...f, support, command, advice, prepared, operation, complete };
    }
    it('practice support: saves same-version advice and retry never duplicates or changes achievement', async () => {
      const f = await supportFixture();
      const before = await client.programMissionAssignment.findUniqueOrThrow({
        where: { id: f.command.assignmentId },
      });
      const result = await f.complete();
      expect(result.support.history[0]).toMatchObject({
        status: 'READY',
        advice: f.advice,
        materialVersion: 1,
      });
      expect((await f.support.prepareSupport(f.command)).created).toBe(false);
      expect((await f.practice.readPractice(f.actor)).current).toEqual(result);
      expect(
        await client.programMissionAssignment.findUniqueOrThrow({
          where: { id: f.command.assignmentId },
        }),
      ).toEqual(before);
      expect(await client.trainingMissionAnswer.count()).toBe(0);
      expect(await client.trainingParticipantProfile.count()).toBe(0);
      expect(
        (await client.programMemberGoal.findUniqueOrThrow({ where: { id: result.goalId } })).status,
      ).toBe('ACTIVE');
      expect(
        await client.programActionEvent.count({
          where: { eventType: 'PERSONAL_LEARNING_SUPPORT_RESPONSE' },
        }),
      ).toBe(1);
      const exported = await new PrismaTrainingPersonalDataExportRepository(client).read({
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.actor.actorUserId,
      });
      if (exported.outcome !== 'FOUND') throw new Error('export required');
      const exportedSupport = exported.data.personalLearning
        ?.filter((entry) => entry.kind === 'PRACTICE_SUPPORT')
        .map((entry) => entry.metadata);
      expect(exportedSupport).toEqual(
        expect.arrayContaining([expect.objectContaining({ text: f.command.text })]),
      );
    });
    it('practice support image: persists only scoped bytes and returns them to the owner', async () => {
      const f = await supportFixture();
      await f.complete();
      const bytes = Uint8Array.from([255, 216, 255, 217]);
      const image = {
        mimeType: 'image/jpeg' as const,
        base64: Buffer.from(bytes).toString('base64'),
        sha256: createHash('sha256').update(bytes).digest('hex'),
        sizeBytes: bytes.byteLength,
      };
      const command = {
        ...f.command,
        operationId: randomUUID(),
        expectedSupportRevision: 1,
        image,
      };
      const prepared = await f.support.prepareSupport(command);
      expect(prepared.request.image).toEqual({
        mimeType: 'image/jpeg',
        sha256: image.sha256,
        sizeBytes: image.sizeBytes,
      });
      await expect(
        f.support.readSupportImage({ actor: f.actor, requestId: prepared.request.id }),
      ).resolves.toMatchObject({ mimeType: 'image/jpeg', bytes });
      await client.programActionEvent.delete({ where: { id: prepared.request.id } });
      expect(
        await client.personalLearningPracticeSupportImage.count({
          where: { requestEventId: prepared.request.id },
        }),
      ).toBe(0);
    });
    it('practice support: a different latest wish does not change the executing context or block its budget', async () => {
      const f = await supportFixture();
      await f.requests.saveRequest({
        ...f.actor,
        content: { ...requestContent, originalText: 'AIで発表の練習をしたい' },
        expectedRevision: 2,
        idempotencyKey: randomUUID(),
      });
      const result = await f.complete();
      expect(result.candidate.originalText).toBe(f.request.originalText);
      expect(result.support.history[0]?.status).toBe('READY');
    });
    it('practice support: changed notes make delayed advice stale, not current or an achievement', async () => {
      const f = await supportFixture();
      const permit = await f.repo.admit(f.operation);
      await f.practice.recordPracticeNote({
        actor: f.actor,
        assignmentId: f.command.assignmentId,
        operationId: randomUUID(),
        expectedRevision: 0,
        text: '先へ進めた',
      });
      await expect(f.repo.admit(f.operation)).rejects.toMatchObject({ code: 'CONFLICT' });
      // The real call was admitted before the note changed; its cost is still durable.
      await f.repo.record({
        operation: f.operation,
        permit,
        measurement: f.measurement,
        requestFinished: true,
      });
      const result = await f.support.completeSupport({
        command: f.command,
        requestId: f.prepared.request.id,
        advice: f.advice,
        promptVersion: f.operation.promptVersion,
        usageKey: `personal-learning-operation:${permit.operationHash}`,
      });
      expect(result.support.history[0]).toMatchObject({ status: 'STALE', advice: null });
      expect(result.note?.text).toBe('先へ進めた');
    });
    it('practice support: five-axis ownership is required for request, admission and apply', async () => {
      const f = await supportFixture();
      for (const key of [
        'workspaceId',
        'groupId',
        'programEnrollmentId',
        'groupMembershipId',
        'userId',
      ] as const) {
        const actor = { ...f.actor, scope: { ...f.scope, [key]: randomUUID() } };
        await expect(f.support.prepareSupport({ ...f.command, actor })).rejects.toThrow();
        await expect(f.repo.admit({ ...f.operation, actor })).rejects.toThrow();
        await expect(
          f.support.completeSupport({
            command: { ...f.command, actor },
            requestId: f.prepared.request.id,
            advice: f.advice,
            promptVersion: 'SYNTHETIC_V1',
            usageKey: 'foreign',
          }),
        ).rejects.toThrow();
      }
    });
    it('practice support: pending duplicate, altered operation and competing request are stopped', async () => {
      const f = await supportFixture();
      expect((await f.support.prepareSupport(f.command)).created).toBe(false);
      await expect(
        f.support.prepareSupport({ ...f.command, text: '別の相談' }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      await expect(
        f.support.prepareSupport({
          ...f.command,
          operationId: randomUUID(),
          expectedSupportRevision: 1,
        }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      await expect(
        f.repo.admit({
          ...f.operation,
          practice: { ...f.operation.practice!, supportRequestId: randomUUID() },
        }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(
        await client.programActionEvent.count({
          where: { eventType: 'PERSONAL_LEARNING_SUPPORT_REQUEST' },
        }),
      ).toBe(1);
    });
    it('practice support: a failed consultation remains history and permits an explicit new attempt', async () => {
      const f = await supportFixture();
      await f.support.failSupport({ command: f.command, requestId: f.prepared.request.id });
      await f.support.failSupport({ command: f.command, requestId: f.prepared.request.id });
      const result = await f.support.prepareSupport({
        ...f.command,
        operationId: randomUUID(),
        expectedSupportRevision: 1,
      });
      expect(result.request.revision).toBe(2);
      expect(result.practice.support.history[1]?.status).toBe('FAILED');
      const concurrent = await Promise.allSettled([
        f.support.prepareSupport({
          ...f.command,
          operationId: randomUUID(),
          expectedSupportRevision: 2,
        }),
        f.support.prepareSupport({
          ...f.command,
          operationId: randomUUID(),
          expectedSupportRevision: 2,
        }),
      ]);
      expect(concurrent.filter((r) => r.status === 'fulfilled')).toHaveLength(0);
    });
    it('practice support: stopped policy prevents AI admission and apply but preserves readable history', async () => {
      const f = await supportFixture();
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: { settings: { moduleKey: 'AI_TRAINING_V1' } },
      });
      await expect(f.repo.admit(f.operation)).rejects.toThrow();
      await expect(
        f.support.prepareSupport({
          ...f.command,
          operationId: randomUUID(),
          expectedSupportRevision: 1,
        }),
      ).rejects.toThrow();
      await expect(
        f.support.completeSupport({
          command: f.command,
          requestId: f.prepared.request.id,
          advice: f.advice,
          usageKey: 'fake',
          promptVersion: 'SYNTHETIC_V1',
        }),
      ).rejects.toThrow();
      expect((await f.practice.readPractice(f.actor)).allowed).toBe(false);
    });
    it('practice support: unknown cost remains blocking even after the consultation fails', async () => {
      const f = await supportFixture();
      const permit = await f.repo.admit(f.operation);
      await f.repo.record({
        operation: f.operation,
        permit,
        measurement: {
          ...f.measurement,
          success: false,
          inputTokens: null,
          outputTokens: null,
          cachedInputTokens: null,
          errorCategory: 'UNKNOWN',
          validationResult: 'NOT_RUN',
        },
        requestFinished: false,
      });
      await f.support.failSupport({ command: f.command, requestId: f.prepared.request.id });
      const command = { ...f.command, operationId: randomUUID(), expectedSupportRevision: 1 };
      const request = await f.support.prepareSupport(command);
      await expect(
        f.repo.admit({
          ...f.operation,
          operationId: command.operationId,
          practice: {
            ...f.operation.practice!,
            supportRevision: 2,
            supportRequestId: request.request.id,
          },
        }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(
        (await client.personalLearningCallAdmission.findUniqueOrThrow({ where: { id: permit.id } }))
          .settledAt,
      ).toBeNull();
    });
    it('practice support: ALL deletion removes consultation data and rejects a delayed reply', async () => {
      const f = await supportFixture();
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.actor.actorUserId,
        target: { kind: 'ALL' as const },
      };
      const deletion = new PrismaTrainingPersonalDataDeletionRepository(client);
      const preview = await deletion.preview(input);
      if (preview.outcome !== 'PREVIEW') throw new Error('preview required');
      expect(
        (await deletion.delete({ ...input, revision: preview.preview.revision, now })).outcome,
      ).toBe('DELETED');
      expect(
        await client.programActionEvent.count({
          where: {
            eventType: {
              in: ['PERSONAL_LEARNING_SUPPORT_REQUEST', 'PERSONAL_LEARNING_SUPPORT_RESPONSE'],
            },
          },
        }),
      ).toBe(0);
      await expect(
        f.support.completeSupport({
          command: f.command,
          requestId: f.prepared.request.id,
          advice: f.advice,
          promptVersion: 'SYNTHETIC_V1',
          usageKey: 'fake',
        }),
      ).rejects.toThrow();
    });
    it('text operation: normal learner without Profile, Assignment, Answer or Pilot records cost once', async () => {
      const f = await textOperationFixture();
      const permit = await f.repo.admit(f.input);
      expect(await client.programMissionAssignment.count()).toBe(0);
      expect(await client.trainingMissionAnswer.count()).toBe(0);
      expect(await client.trainingParticipantProfile.count()).toBe(0);
      expect(await client.personalLearningPilotSeat.count()).toBe(0);
      const record = {
        operation: f.input,
        permit,
        measurement: f.measurement,
        requestFinished: true,
      };
      await f.repo.record(record);
      // PostgreSQL jsonb key ordering must not break an identical receipt replay.
      await f.repo.record({
        ...record,
        measurement: Object.fromEntries(
          Object.entries(f.measurement).reverse(),
        ) as unknown as AiCallMeasurement,
      });
      expect(
        await client.aiUsageEvent.findMany({ where: { workspaceId: f.scope.workspaceId } }),
      ).toHaveLength(1);
      expect(
        await client.aiUsageEvent.findFirstOrThrow({ where: { workspaceId: f.scope.workspaceId } }),
      ).toMatchObject({
        estimatedCostUsdMicros: 60n,
        pricingVersion: 'synthetic-v1',
        status: 'SUCCESS',
        bunshinId: null,
      });
      const row = await client.personalLearningCallAdmission.findUniqueOrThrow({
        where: { id: permit.id },
      });
      expect(row.reservedCostUsdMicros).toBe(2800n);
      expect(row.settledAt).not.toBeNull();
      expect(JSON.stringify(row.operationContext)).not.toContain(requestContent.originalText);
      expect(JSON.stringify(row.operationContext)).not.toContain(f.scope.userId);
      await expect(f.repo.admit(f.input)).rejects.toMatchObject({ code: 'CONFLICT' });
      await expect(
        f.repo.record({ ...record, measurement: { ...f.measurement, outputTokens: 99 } }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
    });
    it('N-2 nudge: reserves once by enrollment/situation/day, stays topic-independent, and settles actual cost', async () => {
      const f = await textOperationFixture();
      const settings = {
        moduleKey: 'AI_TRAINING_V1',
        trainingOperations: {
          notificationsEnabled: false,
          notificationHour: 9,
          postponedReminderEnabled: false,
          postponedReminderHours: 24,
          helpQueueEnabled: false,
        },
        personalLearningPilot: {
          enabled: true,
          enrollmentIds: [f.enrollment.id],
          learningMode: 'DYNAMIC_V1',
          participantControl: {
            version: 'PILOT_PARTICIPANT_CAP_V1',
            revision: 1,
            externalParticipantCap: 5,
            internalParticipantCap: 1,
            currentWave: 1,
            currentWaveCap: 5,
          },
          learningFeatures: {
            conversation: false,
            multiTopic: true,
            lineLearning: false,
            extendedScope: false,
            learningNudges: true,
          },
        },
      };
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: { settings },
      });
      await client.personalLearningPilotSeat.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          serviceProgramId: f.enrollment.serviceProgramId,
          participantHash: pilotParticipantHash(f.enrollment.serviceProgramId, f.scope.userId),
          programEnrollmentId: f.enrollment.id,
          kind: 'INTERNAL',
          cohort: 'INTERNAL',
          seatNumber: 1,
        },
      });
      await client.personalLearningNudgePreference.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          enabled: true,
          consentVersion: 'AI_TRAINING_NUDGE_V3',
          consentedAt: now,
        },
      });
      const operationId = randomUUID();
      const operation: PersonalLearningTextOperation = {
        ...f.input,
        actor: f.actor,
        requestId: operationId,
        expectedRequestRevision: 1,
        operationId,
        operationKind: 'NUDGE_COPY',
        nudge: { situation: 'STUCK', ordinal: 1, judgmentDate: '2026-10-06' },
        promptVersion: 'manaberu-learning-nudge-v1',
      };
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: {
            ...settings,
            personalLearningPilot: {
              ...settings.personalLearningPilot,
              learningFeatures: {
                ...settings.personalLearningPilot.learningFeatures,
                learningNudges: false,
              },
            },
          },
        },
      });
      await expect(f.repo.admit(operation)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(await client.personalLearningCallAdmission.count()).toBe(0);
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: { settings },
      });
      const permit = await f.repo.admit(operation);
      expect(permit.maxOutputTokens).toBe(operation.policy.maxOutputTokens);
      await expect(f.repo.admit(operation)).rejects.toMatchObject({ code: 'CONFLICT' });
      await f.repo.record({
        operation,
        permit,
        measurement: f.measurement,
        requestFinished: true,
      });
      const admission = await client.personalLearningCallAdmission.findUniqueOrThrow({
        where: { id: permit.id },
      });
      expect(admission.settledAt).toBeInstanceOf(Date);
      expect(admission.reservedCostUsdMicros).toBe(60n);
      const usage = await client.aiUsageEvent.findFirstOrThrow({
        where: { workspaceId: f.scope.workspaceId },
      });
      expect(usage).toMatchObject({
        taskType: 'PERSONAL_LEARNING_NUDGE_COPY',
        estimatedCostUsdMicros: 60n,
      });
      expect(JSON.stringify(admission.operationContext)).not.toContain(requestContent.originalText);
      expect(JSON.stringify(admission.operationContext)).not.toContain('profile');
    });
    it('text operation: checks user/service/enrollment and current wish version before reserving', async () => {
      const f = await textOperationFixture();
      for (const key of ['userId', 'groupId', 'programEnrollmentId'] as const) {
        await expect(
          f.repo.admit({
            ...f.input,
            actor: { ...f.actor, scope: { ...f.scope, [key]: randomUUID() } },
          }),
        ).rejects.toThrow();
      }
      await f.requests.saveRequest({
        ...f.actor,
        content: { ...requestContent, originalText: 'AIで発表を練習したい' },
        expectedRevision: 1,
        idempotencyKey: randomUUID(),
      });
      await expect(f.repo.admit(f.input)).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(await client.personalLearningCallAdmission.count()).toBe(0);
    });
    it('text operation: concurrent requests share the existing program slot', async () => {
      const f = await textOperationFixture();
      const outcomes = await Promise.allSettled([
        f.repo.admit(f.input),
        f.repo.admit({ ...f.input, operationId: randomUUID() }),
      ]);
      expect(outcomes.filter((v) => v.status === 'fulfilled')).toHaveLength(1);
      expect(await client.personalLearningCallAdmission.count()).toBe(1);
    });
    it('reserves and records both lesson attempts when quality fails and the retry succeeds', async () => {
      const f = await textOperationFixture();
      const first = await f.repo.admit(f.input);
      const retry = { ...f.input, attempt: 2 };
      await expect(f.repo.admit(retry)).rejects.toMatchObject({ code: 'CONFLICT' });
      await f.repo.record({
        operation: f.input,
        permit: first,
        measurement: f.qualityFailure,
        requestFinished: true,
      });
      await expect(
        f.repo.admit({ ...retry, policy: { ...retry.policy, dailyCostLimitUsdMicros: 5599 } }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
      const second = await f.repo.admit(retry);
      await f.repo.record({
        operation: retry,
        permit: second,
        measurement: f.measurement,
        requestFinished: true,
      });
      for (const [index, [permit, status]] of (
        [
          [first, 'FAILED'],
          [second, 'SUCCESS'],
        ] as const
      ).entries()) {
        const reservation = await client.personalLearningCallAdmission.findUniqueOrThrow({
          where: { id: permit.id },
        });
        expect(reservation).toMatchObject({
          reservedCostUsdMicros: 2800n,
          operationContext: { attempt: index + 1, requestFinished: true, costStatus: 'ESTIMATED' },
        });
        const usage = await client.aiUsageEvent.findFirstOrThrow({
          where: { idempotencyKey: `personal-learning-operation:${permit.operationHash}` },
        });
        expect(usage).toMatchObject({ status, estimatedCostUsdMicros: 60n });
      }
      await expect(f.repo.admit(retry)).rejects.toMatchObject({ code: 'CONFLICT' });
      await expect(
        f.repo.admit({
          ...f.input,
          operationId: randomUUID(),
          policy: { ...f.input.policy, dailyAttemptLimit: 2 },
        }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });

    it('denies a third lesson attempt even with known costs and repeated quality failure', async () => {
      const f = await textOperationFixture();
      for (const attempt of [1, 2]) {
        const operation = { ...f.input, attempt };
        const permit = await f.repo.admit(operation);
        await f.repo.record({
          operation,
          permit,
          measurement: f.qualityFailure,
          requestFinished: true,
        });
      }
      await expect(f.repo.admit({ ...f.input, attempt: 3 })).rejects.toMatchObject({
        code: 'CONFLICT',
        message: 'lesson retry limit reached',
      });
      expect(await client.personalLearningCallAdmission.count()).toBe(2);
    });

    it.each([
      {
        reason: 'expired',
        errorCategory: 'INVALID_RESPONSE',
        validationResult: 'FAILED',
        expired: true,
      },
      {
        reason: 'rate-limited',
        errorCategory: 'RATE_LIMIT',
        validationResult: 'NOT_RUN',
        expired: false,
      },
      {
        reason: 'quota unavailable',
        errorCategory: 'PROVIDER_ERROR',
        validationResult: 'NOT_RUN',
        expired: false,
      },
    ] as const)(
      'denies lesson retries when $reason',
      async ({ errorCategory, validationResult, expired }) => {
        const f = await textOperationFixture();
        const first = await f.repo.admit(f.input);
        await f.repo.record({
          operation: f.input,
          permit: first,
          measurement: { ...f.qualityFailure, errorCategory, validationResult },
          requestFinished: true,
        });
        if (expired) {
          const row = await client.personalLearningCallAdmission.findUniqueOrThrow({
            where: { id: first.id },
            select: { admittedAt: true },
          });
          await client.personalLearningCallAdmission.update({
            where: { id: first.id },
            data: { admittedAt: new Date(row.admittedAt.getTime() - 91_000) },
          });
        }
        await expect(f.repo.admit({ ...f.input, attempt: 2 })).rejects.toMatchObject({
          code: 'CONFLICT',
        });
        expect(await client.personalLearningCallAdmission.count()).toBe(1);
      },
    );

    it('text operation: actual overspend raises the shared reservation and blocks the next call', async () => {
      const f = await textOperationFixture();
      const permit = await f.repo.admit(f.input);
      await f.repo.record({
        operation: f.input,
        permit,
        measurement: { ...f.measurement, inputTokens: 4000, outputTokens: 0 },
        requestFinished: true,
      });
      expect(
        (await client.personalLearningCallAdmission.findUniqueOrThrow({ where: { id: permit.id } }))
          .reservedCostUsdMicros,
      ).toBe(8000n);
      await expect(f.repo.admit({ ...f.input, operationId: randomUUID() })).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      expect(await client.personalLearningCallAdmission.count()).toBe(1);
    });
    it.each(['staging', 'production'] as const)(
      'disallows a new reservation when the dedicated %s evaluation has spent its cumulative budget',
      async (environment) => {
        const f = await textOperationFixture();
        const operation = {
          ...f.input,
          policy: { ...f.input.policy, dailyCostLimitUsdMicros: 10_000_000 },
        };
        const keys = [
          'APP_ENV',
          'VERCEL_ENV',
          'MANABERU_STAGING_EVALUATION_STARTED_AT',
          'MANABERU_PRODUCTION_EVALUATION_STARTED_AT',
          'MANABERU_PRODUCTION_EVALUATION_PROGRAM_ID',
          'MANABERU_PRODUCTION_EVALUATION_ENROLLMENT_ID',
          'PERSONAL_LEARNING_LESSON_ADMISSION',
        ] as const;
        const previous = keys.map((key) => [key, process.env[key]] as const);
        try {
          process.env['APP_ENV'] = environment;
          process.env['VERCEL_ENV'] = environment === 'staging' ? 'preview' : 'production';
          process.env['MANABERU_STAGING_EVALUATION_STARTED_AT'] = new Date(
            Date.now() - 60_000,
          ).toISOString();
          process.env['PERSONAL_LEARNING_LESSON_ADMISSION'] = JSON.stringify(operation.policy);
          process.env['MANABERU_PRODUCTION_EVALUATION_STARTED_AT'] =
            process.env['MANABERU_STAGING_EVALUATION_STARTED_AT'];
          process.env['MANABERU_PRODUCTION_EVALUATION_PROGRAM_ID'] =
            operation.policy.serviceProgramId;
          process.env['MANABERU_PRODUCTION_EVALUATION_ENROLLMENT_ID'] =
            operation.actor.scope.programEnrollmentId;
          const first = await f.repo.admit(operation);
          await f.repo.record({
            operation,
            permit: first,
            measurement: f.measurement,
            requestFinished: true,
          });
          await client.personalLearningCallAdmission.update({
            where: { id: first.id },
            data: { reservedCostUsdMicros: 4_999_999n },
          });
          await expect(
            f.repo.admit({ ...operation, operationId: randomUUID() }),
          ).rejects.toMatchObject({
            code: 'FORBIDDEN',
            message: `${environment} evaluation budget reached`,
          });
          expect(await client.personalLearningCallAdmission.count()).toBe(1);
        } finally {
          for (const [key, value] of previous) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
          }
        }
      },
    );

    it('text operation: missing price and daily reservation overflow do not create permits', async () => {
      const f = await textOperationFixture();
      await expect(f.repo.admit({ ...f.input, pricingRegistry: [] })).rejects.toThrow();
      await expect(
        f.repo.admit({ ...f.input, policy: { ...f.input.policy, dailyCostLimitUsdMicros: 2799 } }),
      ).rejects.toThrow();
      expect(await client.personalLearningCallAdmission.count()).toBe(0);
    });
    it('text operation: unknown cost is not zero, retains the slot and blocks across UTC days', async () => {
      const f = await textOperationFixture();
      const permit = await f.repo.admit(f.input);
      await new PrismaPersonalLearningCallAdmission(client).settle({
        ...permit,
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        serviceProgramId: f.enrollment.serviceProgramId,
      });
      expect(
        (await client.personalLearningCallAdmission.findUniqueOrThrow({ where: { id: permit.id } }))
          .settledAt,
      ).toBeNull();
      await f.repo.record({
        operation: f.input,
        permit,
        measurement: {
          ...f.measurement,
          success: false,
          validationResult: 'NOT_RUN',
          errorCategory: 'TIMEOUT',
          inputTokens: null,
          outputTokens: null,
          cachedInputTokens: null,
        },
        requestFinished: false,
      });
      expect(
        await client.aiUsageEvent.findFirstOrThrow({ where: { workspaceId: f.scope.workspaceId } }),
      ).toMatchObject({ estimatedCostUsdMicros: null, status: 'FAILED' });
      expect(
        await client.personalLearningCallAdmission.findUniqueOrThrow({ where: { id: permit.id } }),
      ).toMatchObject({ reservedCostUsdMicros: null, settledAt: null });
      await client.personalLearningCallAdmission.update({
        where: { id: permit.id },
        data: { admittedAt: new Date(Date.now() - 2 * 86400000) },
      });
      await expect(
        f.repo.admit({
          ...f.input,
          operationId: randomUUID(),
          policy: { ...f.input.policy, maxConcurrent: 2 },
        }),
      ).rejects.toThrow();
    });
    it('text operation: costs settle after personal data deletion without restoring learner content', async () => {
      const f = await textOperationFixture();
      const permit = await f.repo.admit(f.input);
      const deletion = new PrismaTrainingPersonalDataDeletionRepository(client);
      const preview = await deletion.preview({
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.scope.userId,
        target: { kind: 'ALL' },
      });
      if (preview.outcome !== 'PREVIEW') throw new Error('preview missing');
      await deletion.delete({
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.scope.userId,
        target: { kind: 'ALL' },
        revision: preview.preview.revision,
        now,
      });
      await f.repo.record({
        operation: { ...f.input, pricingRegistry: [] },
        permit,
        measurement: f.measurement,
        requestFinished: true,
      });
      expect(await client.personalLearningRequest.count()).toBe(0);
      expect(await client.programActionEvent.count()).toBe(0);
      expect(
        await client.aiUsageEvent.findFirstOrThrow({ where: { workspaceId: f.scope.workspaceId } }),
      ).toMatchObject({ estimatedCostUsdMicros: 60n });
      await expect(f.repo.admit({ ...f.input, operationId: randomUUID() })).rejects.toThrow();
    });
    it('text operation: rejects a foreign permit and immutable receipt mutation', async () => {
      const f = await textOperationFixture();
      const permit = await f.repo.admit(f.input);
      await expect(
        f.repo.record({
          operation: {
            ...f.input,
            actor: {
              ...f.actor,
              actorUserId: f.owner.id,
              scope: { ...f.scope, userId: f.owner.id },
            },
          },
          permit,
          measurement: f.measurement,
          requestFinished: true,
        }),
      ).rejects.toThrow();
      expect(await client.aiUsageEvent.count({ where: { workspaceId: f.scope.workspaceId } })).toBe(
        0,
      );
      expect(
        (await client.personalLearningCallAdmission.findUniqueOrThrow({ where: { id: permit.id } }))
          .settledAt,
      ).toBeNull();
    });
    it('free request: profile absent, exact wish preserved, replay and revision CAS', async () => {
      const f = await fixture(false);
      const repo = new PrismaPersonalLearningRequestRepository(client, () => now);
      const input = {
        ...f.actor,
        content: requestContent,
        expectedRevision: 0,
        idempotencyKey: randomUUID(),
      };
      expect(await repo.readRequest(f.actor)).toBeNull();
      const first = await repo.saveRequest(input);
      expect(first).toMatchObject({ ...requestContent, revision: 1 });
      const second = await repo.saveRequest({
        ...input,
        idempotencyKey: randomUUID(),
        expectedRevision: 1,
        content: {
          ...requestContent,
          originalText: 'AIで自分の発表を練習したい',
          deviceType: 'PC',
          experienceDescription: '既に資料は作れます',
        },
      });
      expect(second.revision).toBe(2);
      expect(await repo.saveRequest(input)).toEqual(first);
      expect(await repo.readRequest(f.actor)).toEqual(second);
      await expect(
        repo.saveRequest({ ...input, content: { ...requestContent, originalText: 'changed' } }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      await expect(
        repo.saveRequest({ ...input, idempotencyKey: randomUUID() }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(await client.trainingParticipantProfile.count()).toBe(0);
      expect(await client.programMemberGoal.count()).toBe(0);
      expect(await client.programMissionAssignment.count()).toBe(0);
    });
    it('free request: owner requires a live INTERNAL seat in the dedicated Pilot', async () => {
      const f = await fixture(false);
      const ownerMembership = await client.groupMembership.findFirstOrThrow({
        where: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          userId: f.owner.id,
          serviceRole: 'SERVICE_OWNER',
        },
      });
      const ownerEnrollment = await client.programEnrollment.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          groupMembershipId: ownerMembership.id,
          serviceProgramId: f.enrollment.serviceProgramId,
          programOfferingId: f.enrollment.programOfferingId,
          status: 'ACTIVE',
          supportMode: 'GUIDED',
          goalSnapshot: {},
          offeringSnapshot: {},
          invitedByUserId: f.owner.id,
          startsAt: new Date(now.getTime() - 86_400_000),
          endsAt: null,
        },
      });
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            trainingOperations: {
              notificationsEnabled: false,
              notificationHour: 9,
              postponedReminderEnabled: false,
              postponedReminderHours: 24,
              helpQueueEnabled: false,
            },
            personalLearningPilot: {
              enabled: true,
              enrollmentIds: [ownerEnrollment.id],
              learningMode: 'DYNAMIC_V1',
              participantControl: {
                version: 'PILOT_PARTICIPANT_CAP_V1',
                revision: 1,
                externalParticipantCap: 0,
                internalParticipantCap: 1,
                currentWave: 0,
                currentWaveCap: 0,
              },
              learningFeatures: {
                conversation: true,
                multiTopic: false,
                lineLearning: false,
                extendedScope: false,
                learningNudges: false,
                toolUpdates: false,
              },
            },
          },
        },
      });
      const ownerActor = {
        actorUserId: f.owner.id,
        scope: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: ownerEnrollment.id,
          groupMembershipId: ownerMembership.id,
          userId: f.owner.id,
        },
      };
      const repo = new PrismaPersonalLearningRequestRepository(client, () => now);
      await expect(repo.readRequest(ownerActor)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      const seat = await client.personalLearningPilotSeat.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          serviceProgramId: f.enrollment.serviceProgramId,
          participantHash: pilotParticipantHash(f.enrollment.serviceProgramId, f.owner.id),
          programEnrollmentId: ownerEnrollment.id,
          kind: 'INTERNAL',
          cohort: 'INTERNAL',
          seatNumber: 1,
          admittedAt: now,
        },
      });
      expect(await repo.readRequest(ownerActor)).toBeNull();
      await expect(
        repo.saveRequest({
          ...ownerActor,
          content: requestContent,
          expectedRevision: 0,
          idempotencyKey: randomUUID(),
        }),
      ).resolves.toMatchObject({ revision: 1, originalText: requestContent.originalText });
      await client.personalLearningPilotSeat.update({
        where: { id: seat.id },
        data: { revokedAt: now },
      });
      await expect(repo.readRequest(ownerActor)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
    it('free request: other user, service and expired enrollment denied; RLS enabled', async () => {
      const f = await fixture(false);
      const repo = new PrismaPersonalLearningRequestRepository(client, () => now);
      await repo.saveRequest({
        ...f.actor,
        content: requestContent,
        expectedRevision: 0,
        idempotencyKey: randomUUID(),
      });
      for (const scope of [
        { ...f.scope, userId: f.owner.id },
        { ...f.scope, groupId: randomUUID() },
        { ...f.scope, programEnrollmentId: randomUUID() },
      ]) {
        await expect(repo.readRequest({ scope, actorUserId: scope.userId })).rejects.toMatchObject({
          code: 'NOT_FOUND',
        });
      }
      const rls = await client.$queryRaw<
        { enabled: boolean }[]
      >`SELECT relrowsecurity AS enabled FROM pg_class WHERE relname='personal_learning_requests'`;
      expect(rls).toEqual([{ enabled: true }]);
      await client.programEnrollment.update({
        where: { id: f.enrollment.id },
        data: { endsAt: new Date(now.getTime() - 1) },
      });
      await expect(repo.readRequest(f.actor)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
    it('free request: concurrent saves apply once and reserved Pilot is rejected', async () => {
      const f = await fixture(false);
      const repo = new PrismaPersonalLearningRequestRepository(client, () => now);
      const results = await Promise.allSettled(
        [1, 2].map(() =>
          repo.saveRequest({
            ...f.actor,
            content: requestContent,
            expectedRevision: 0,
            idempotencyKey: randomUUID(),
          }),
        ),
      );
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      expect(await client.personalLearningRequest.count()).toBe(1);
      const program = await client.serviceProgram.findFirstOrThrow({
        where: { workspaceId: f.scope.workspaceId, groupId: f.scope.groupId },
      });
      await client.serviceProgram.update({
        where: { id: program.id },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: { enabled: true, enrollmentIds: [f.enrollment.id] },
          },
        },
      });
      await expect(repo.readRequest(f.actor)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
    it('free request: export, ALL deletion CAS and blocked recreation', async () => {
      const f = await fixture(false);
      const repo = new PrismaPersonalLearningRequestRepository(client, () => now);
      await repo.saveRequest({
        ...f.actor,
        content: requestContent,
        expectedRevision: 0,
        idempotencyKey: randomUUID(),
      });
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.actor.actorUserId,
      };
      const exported = await new PrismaTrainingPersonalDataExportRepository(client).read(input);
      expect(exported.outcome).toBe('FOUND');
      if (exported.outcome !== 'FOUND') throw new Error('export missing');
      expect(exported.data.personalLearning).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            kind: 'LEARNING_REQUEST',
            originalText: requestContent.originalText,
          }),
        ]),
      );
      const deletion = new PrismaTrainingPersonalDataDeletionRepository(client);
      const preview = await deletion.preview({ ...input, target: { kind: 'ALL' } });
      if (preview.outcome !== 'PREVIEW') throw new Error('preview missing');
      expect(preview.preview.counts.learningRequests).toBe(1);
      await repo.saveRequest({
        ...f.actor,
        content: requestContent,
        expectedRevision: 1,
        idempotencyKey: randomUUID(),
      });
      expect(
        (
          await deletion.delete({
            ...input,
            target: { kind: 'ALL' },
            revision: preview.preview.revision,
            now,
          })
        ).outcome,
      ).toBe('CONFLICT');
      const updated = await deletion.preview({ ...input, target: { kind: 'ALL' } });
      if (updated.outcome !== 'PREVIEW') throw new Error('preview missing');
      expect(
        (
          await deletion.delete({
            ...input,
            target: { kind: 'ALL' },
            revision: updated.preview.revision,
            now,
          })
        ).outcome,
      ).toBe('DELETED');
      expect(await client.personalLearningRequest.count()).toBe(0);
      await expect(
        repo.saveRequest({
          ...f.actor,
          content: requestContent,
          expectedRevision: 0,
          idempotencyKey: randomUUID(),
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
    it('free request: work retention includes requests before progress purge', async () => {
      const f = await fixture(false);
      await new PrismaPersonalLearningRequestRepository(client, () => now).saveRequest({
        ...f.actor,
        content: requestContent,
        expectedRevision: 0,
        idempotencyKey: randomUUID(),
      });
      await client.platformAdmin.create({
        data: { userId: f.owner.id, role: 'SUPER_ADMIN', status: 'ACTIVE' },
      });
      await client.programEnrollment.update({
        where: { id: f.enrollment.id },
        data: {
          status: 'EXPIRED',
          startsAt: new Date(now.getTime() - 101 * 86400000),
          endsAt: new Date(now.getTime() - 100 * 86400000),
        },
      });
      const maintenance = new PrismaTrainingRetentionExecutionRepository(client);
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        operatorUserId: f.owner.id,
        now,
      };
      const preview = await maintenance.preview(input);
      if (preview.outcome !== 'PREVIEW') throw new Error('retention preview missing');
      expect(preview.preview.counts.learningRequests).toBe(1);
      const result = await maintenance.execute({ ...input, revision: preview.preview.revision });
      expect(result.outcome).toBe('APPLIED');
      expect(await client.personalLearningRequest.count()).toBe(0);
    });
    it('dynamic retention expires learner conversation and request data without touching another service', async () => {
      const f = await fixture(false);
      const second = await fixture(false);
      const requests = new PrismaPersonalLearningRequestRepository(client, () => now);
      const firstWish = await requests.saveRequest({
        ...f.actor,
        content: requestContent,
        expectedRevision: 0,
        idempotencyKey: randomUUID(),
      });
      const secondWish = await requests.saveRequest({
        ...second.actor,
        content: requestContent,
        expectedRevision: 0,
        idempotencyKey: randomUUID(),
      });
      const program = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.enrollment.serviceProgramId },
      });
      await client.serviceProgram.update({
        where: { id: program.id },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: {
              learningMode: 'DYNAMIC_V1',
              learningFeatures: {
                conversation: true,
                multiTopic: false,
                lineLearning: false,
                extendedScope: false,
              },
            },
          },
        },
      });
      await client.programEnrollment.update({
        where: { id: f.enrollment.id },
        data: {
          status: 'EXPIRED',
          startsAt: new Date(now.getTime() - 200 * 86_400_000),
          endsAt: new Date(now.getTime() - 100 * 86_400_000),
        },
      });
      await client.platformAdmin.create({
        data: { userId: f.owner.id, role: 'SUPER_ADMIN', status: 'ACTIVE' },
      });
      await client.programActionEvent.createMany({
        data: [
          'PERSONAL_LEARNING_CONVERSATION_MESSAGE',
          'PERSONAL_LEARNING_CONVERSATION_RESPONSE',
        ].map((eventType, index) => ({
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.scope.programEnrollmentId,
          actorUserId: f.scope.userId,
          eventType,
          idempotencyKey: `dynamic-retention-${randomUUID()}`,
          occurredAt: new Date(now.getTime() - (100 - index) * 86_400_000),
          metadata: {
            version: 'PERSONAL_LEARNING_CONVERSATION_V1',
            threadId: firstWish.id,
            requestRevision: firstWish.revision,
            ...(index === 0
              ? { operationId: randomUUID(), text: 'conversation body' }
              : { text: 'assistant body' }),
          },
        })),
      });

      const retention = new PrismaTrainingRetentionExecutionRepository(client);
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        operatorUserId: f.owner.id,
        now,
      };
      const preview = await retention.preview(input);
      if (preview.outcome !== 'PREVIEW') throw new Error('dynamic retention preview missing');
      expect(preview.preview.counts).toMatchObject({
        learningRequests: 1,
        conversationEvents: 2,
      });
      expect(
        await retention.execute({ ...input, revision: preview.preview.revision }),
      ).toMatchObject({ outcome: 'APPLIED' });
      expect(
        await client.programActionEvent.count({
          where: {
            programEnrollmentId: f.enrollment.id,
            eventType: {
              in: [
                'PERSONAL_LEARNING_CONVERSATION_MESSAGE',
                'PERSONAL_LEARNING_CONVERSATION_RESPONSE',
              ],
            },
          },
        }),
      ).toBe(0);
      expect(
        await client.personalLearningRequest.findUnique({ where: { id: firstWish.id } }),
      ).toBeNull();
      expect(
        await client.personalLearningRequest.findUnique({ where: { id: secondWish.id } }),
      ).not.toBeNull();

      const secondProgram = await client.serviceProgram.findUniqueOrThrow({
        where: { id: second.enrollment.serviceProgramId },
      });
      await client.serviceProgram.update({
        where: { id: secondProgram.id },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: {
              learningMode: 'DYNAMIC_V1',
              learningFeatures: {
                conversation: true,
                multiTopic: false,
                lineLearning: false,
                extendedScope: false,
              },
            },
          },
        },
      });
      await client.platformAdmin.create({
        data: { userId: second.owner.id, role: 'SUPER_ADMIN', status: 'ACTIVE' },
      });
      const assignment = await client.programMissionAssignment.create({
        data: {
          workspaceId: second.scope.workspaceId,
          groupId: second.scope.groupId,
          programEnrollmentId: second.scope.programEnrollmentId,
          programTemplateVersionId: secondProgram.programTemplateVersionId,
          sequence: 1,
          routeKey: 'SYNTHETIC',
          phaseKey: 'SYNTHETIC',
          missionDefinitionKey: 'SYNTHETIC',
          actionMode: 'WORK',
          status: 'PRESENTED',
          displaySnapshot: {},
          ruleVersion: 'SYNTHETIC_V1',
          presentedAt: now,
        },
      });
      const supportEvent = await client.programActionEvent.create({
        data: {
          workspaceId: second.scope.workspaceId,
          groupId: second.scope.groupId,
          programEnrollmentId: second.scope.programEnrollmentId,
          missionAssignmentId: assignment.id,
          actorUserId: second.scope.userId,
          eventType: 'PERSONAL_LEARNING_SUPPORT_REQUEST',
          idempotencyKey: `dynamic-image-retention-${randomUUID()}`,
          occurredAt: now,
          metadata: { text: 'keep support text while active' },
        },
      });
      const oldImageAt = new Date(now.getTime() - 100 * 86_400_000);
      await client.personalLearningPracticeSupportImage.create({
        data: {
          workspaceId: second.scope.workspaceId,
          groupId: second.scope.groupId,
          programEnrollmentId: second.scope.programEnrollmentId,
          groupMembershipId: second.scope.groupMembershipId,
          missionAssignmentId: assignment.id,
          requestEventId: supportEvent.id,
          userId: second.scope.userId,
          mimeType: 'image/jpeg',
          sha256: 'a'.repeat(64),
          sizeBytes: 1,
          bytes: Buffer.from([1]),
          createdAt: oldImageAt,
        },
      });
      const activeInput = {
        workspaceId: second.scope.workspaceId,
        groupId: second.scope.groupId,
        programEnrollmentId: second.enrollment.id,
        operatorUserId: second.owner.id,
        now,
      };
      const activePreview = await retention.preview(activeInput);
      if (activePreview.outcome !== 'PREVIEW') throw new Error('active dynamic preview missing');
      expect(activePreview.preview.counts).toMatchObject({
        learningRequests: 0,
        practiceSupportImages: 1,
      });
      expect(
        await retention.execute({ ...activeInput, revision: activePreview.preview.revision }),
      ).toMatchObject({ outcome: 'APPLIED' });
      expect(
        await client.personalLearningRequest.findUnique({ where: { id: secondWish.id } }),
      ).not.toBeNull();
      expect(
        await client.personalLearningPracticeSupportImage.findUnique({
          where: {
            workspaceId_groupId_requestEventId: {
              workspaceId: second.scope.workspaceId,
              groupId: second.scope.groupId,
              requestEventId: supportEvent.id,
            },
          },
        }),
      ).toBeNull();
      expect(
        await client.programActionEvent.findUnique({
          where: {
            workspaceId_groupId_idempotencyKey: {
              workspaceId: second.scope.workspaceId,
              groupId: second.scope.groupId,
              idempotencyKey: supportEvent.idempotencyKey,
            },
          },
        }),
      ).not.toBeNull();
    });
    it('dynamic retention purges D-1 topics, reviewed persona, suppressions, and saved examples after the summary deadline', async () => {
      const f = await fixture(false);
      const retentionNow = new Date(Date.now() + 1_000);
      const program = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.enrollment.serviceProgramId },
      });
      await client.serviceProgram.update({
        where: { id: program.id },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: {
              enabled: true,
              enrollmentIds: [f.enrollment.id],
              learningMode: 'DYNAMIC_V1',
              learningFeatures: {
                conversation: false,
                multiTopic: true,
                lineLearning: false,
                extendedScope: false,
              },
            },
          },
        },
      });
      await client.programEnrollment.update({
        where: { id: f.enrollment.id },
        data: {
          status: 'EXPIRED',
          startsAt: new Date(retentionNow.getTime() - 3 * 366 * 86_400_000),
          endsAt: new Date(retentionNow.getTime() - 2 * 366 * 86_400_000),
        },
      });
      await client.personalLearningTopic.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          title: 'old topic',
        },
      });
      await client.personalLearningPersonaItem.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          attributeKey: 'learning_style',
          value: 'short examples',
          status: 'CONFIRMED',
          evidenceType: 'LEARNING_REQUEST',
          evidenceId: randomUUID(),
          evidenceCreatedAt: new Date(retentionNow.getTime() - 3 * 366 * 86_400_000),
        },
      });
      await client.personalLearningPersonaSuppression.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          attributeKey: 'rejected_fact',
        },
      });
      await client.personalLearningSavedExample.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          title: 'old example',
          content: 'expired learner-owned content',
          sourceType: 'LEARNER_AUTHORED',
          sourceId: randomUUID(),
        },
      });
      await client.platformAdmin.create({
        data: { userId: f.owner.id, role: 'SUPER_ADMIN', status: 'ACTIVE' },
      });

      const retention = new PrismaTrainingRetentionExecutionRepository(client);
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        operatorUserId: f.owner.id,
        now: retentionNow,
      };
      const preview = await retention.preview(input);
      if (preview.outcome !== 'PREVIEW') throw new Error('D-4 retention preview missing');
      expect(preview.preview.counts).toMatchObject({
        dynamicLearningDataDue: 4,
        dynamicTopicsDue: 1,
        personaItemsDue: 1,
        personaSuppressionsDue: 1,
        savedExamplesDue: 1,
      });
      expect(
        await retention.execute({ ...input, revision: preview.preview.revision }),
      ).toMatchObject({
        outcome: 'APPLIED',
      });
      expect(
        await client.personalLearningTopic.count({ where: { groupId: f.scope.groupId } }),
      ).toBe(0);
      expect(
        await client.personalLearningPersonaItem.count({ where: { groupId: f.scope.groupId } }),
      ).toBe(0);
      expect(
        await client.personalLearningPersonaSuppression.count({
          where: { groupId: f.scope.groupId },
        }),
      ).toBe(0);
      expect(
        await client.personalLearningSavedExample.count({ where: { groupId: f.scope.groupId } }),
      ).toBe(0);
    });

    it('privacy export and ALL deletion include existing D tables after learning mode and multiTopic are disabled', async () => {
      const f = await fixture(false);
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: {
              enabled: true,
              learningMode: 'DYNAMIC_V1',
              learningFeatures: { multiTopic: true },
            },
          },
        },
      });
      await client.personalLearningTopic.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          title: 'Existing topic after OFF',
        },
      });
      await client.personalLearningPersonaItem.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          attributeKey: 'learning_style',
          value: '短い手順',
          status: 'CONFIRMED',
          evidenceType: 'LEARNING_REQUEST',
          evidenceId: randomUUID(),
          evidenceCreatedAt: now,
        },
      });
      await client.personalLearningPersonaSuppression.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          attributeKey: 'rejected_fact',
        },
      });
      await client.personalLearningPersonaProfile.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          optedIn: true,
          consentVersion: 'test-v1',
          optedInAt: now,
          companyName: 'Example Works',
          lastLearnerUseAt: now,
        },
      });
      await client.personalLearningSavedExample.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          title: 'Saved after opt-out',
          content: '本人が保存した例',
          sourceType: 'LEARNER_AUTHORED',
          sourceId: randomUUID(),
        },
      });
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: { settings: { moduleKey: 'AI_TRAINING_V1' } },
      });
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.scope.userId,
      };
      const exported = await new PrismaTrainingPersonalDataExportRepository(client).read(input);
      if (exported.outcome !== 'FOUND') throw new Error('privacy export missing');
      expect(exported.data.dynamicLearning).toHaveLength(5);
      expect(exported.data.dynamicLearning).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            kind: 'PERSONA_PROFILE',
            optedIn: true,
            companyName: 'Example Works',
          }),
        ]),
      );

      const deletion = new PrismaTrainingPersonalDataDeletionRepository(client);
      const target = { ...input, target: { kind: 'ALL' as const } };
      const preview = await deletion.preview(target);
      if (preview.outcome !== 'PREVIEW') throw new Error('ALL deletion preview missing');
      expect(preview.preview.counts.dynamicLearningData).toBe(5);
      expect(
        await deletion.delete({ ...target, revision: preview.preview.revision, now }),
      ).toMatchObject({ outcome: 'DELETED' });
      expect(
        await client.personalLearningTopic.count({ where: { groupId: f.scope.groupId } }),
      ).toBe(0);
      expect(
        await client.personalLearningPersonaItem.count({ where: { groupId: f.scope.groupId } }),
      ).toBe(0);
      expect(
        await client.personalLearningPersonaSuppression.count({
          where: { groupId: f.scope.groupId },
        }),
      ).toBe(0);
      expect(
        await client.personalLearningSavedExample.count({ where: { groupId: f.scope.groupId } }),
      ).toBe(0);
      expect(
        await client.personalLearningPersonaProfile.count({ where: { groupId: f.scope.groupId } }),
      ).toBe(0);
    });

    it('service-scoped D retention waits for active sibling enrollment and uses service-wide end and last use', async () => {
      const f = await fixture(false);
      const retentionNow = new Date('2026-10-18T00:00:00Z');
      const firstEnd = new Date(retentionNow.getTime() - 3 * 366 * 86_400_000);
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: {
              enabled: true,
              learningMode: 'DYNAMIC_V1',
              learningFeatures: { multiTopic: true },
            },
          },
        },
      });
      await client.programEnrollment.update({
        where: { id: f.enrollment.id },
        data: {
          status: 'EXPIRED',
          startsAt: new Date(retentionNow.getTime() - 4 * 366 * 86_400_000),
          endsAt: firstEnd,
        },
      });
      const originalProgram = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.enrollment.serviceProgramId },
      });
      const secondProgram = await client.serviceProgram.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programTemplateVersionId: originalProgram.programTemplateVersionId,
          displayName: 'Second course in same service',
          description: 'Synthetic sibling enrollment',
          status: 'ACTIVE',
          settings: { moduleKey: 'AI_TRAINING_V1' },
          createdByUserId: f.owner.id,
        },
      });
      const secondOffering = await client.programOffering.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          serviceProgramId: secondProgram.id,
          version: 1,
          status: 'ACTIVE',
          seller: 'SERVICE',
          priceOwner: 'SERVICE',
          paymentOwner: 'SERVICE',
          apiCostOwner: 'PLATFORM',
          supportOwner: 'SERVICE',
          contentOwner: 'SERVICE',
          characterOwner: 'SERVICE',
          termsSnapshot: {},
          createdByUserId: f.owner.id,
        },
      });
      const secondEnrollment = await client.programEnrollment.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          groupMembershipId: f.scope.groupMembershipId,
          serviceProgramId: secondProgram.id,
          programOfferingId: secondOffering.id,
          status: 'ACTIVE',
          supportMode: 'GUIDED',
          goalSnapshot: {},
          offeringSnapshot: {},
          invitedByUserId: f.owner.id,
          startsAt: new Date(retentionNow.getTime() - 100 * 86_400_000),
          endsAt: new Date(retentionNow.getTime() + 100 * 86_400_000),
        },
      });
      await client.personalLearningTopic.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          title: 'Old enrollment topic',
          lastLearnerUseAt: firstEnd,
        },
      });
      await client.personalLearningPersonaItem.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          attributeKey: 'learning_style',
          value: 'service scoped',
          status: 'CONFIRMED',
          evidenceType: 'LEARNING_REQUEST',
          evidenceId: randomUUID(),
          evidenceCreatedAt: firstEnd,
          lastLearnerUseAt: new Date(retentionNow.getTime() - 10 * 86_400_000),
        },
      });
      await client.personalLearningPersonaProfile.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          optedIn: true,
          consentVersion: 'test-v1',
          optedInAt: firstEnd,
          lastLearnerUseAt: new Date(retentionNow.getTime() - 10 * 86_400_000),
        },
      });
      await client.personalLearningPersonaSuppression.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          attributeKey: 'rejected_fact',
        },
      });
      await client.personalLearningSavedExample.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          groupMembershipId: f.scope.groupMembershipId,
          userId: f.scope.userId,
          title: 'service example',
          content: 'service-scoped',
          sourceType: 'LEARNER_AUTHORED',
          sourceId: randomUUID(),
          lastLearnerUseAt: new Date(retentionNow.getTime() - 10 * 86_400_000),
        },
      });
      await client.platformAdmin.create({
        data: { userId: f.owner.id, role: 'SUPER_ADMIN', status: 'ACTIVE' },
      });
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: { settings: { moduleKey: 'AI_TRAINING_V1' } },
      });

      const retention = new PrismaTrainingRetentionExecutionRepository(client);
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        operatorUserId: f.owner.id,
        now: retentionNow,
      };
      let preview = await retention.preview(input);
      if (preview.outcome !== 'PREVIEW')
        throw new Error('active-sibling retention preview missing');
      expect(preview.preview.counts).toMatchObject({
        dynamicTopicsDue: 1,
        personaItemsDue: 0,
        personaSuppressionsDue: 0,
        savedExamplesDue: 0,
        personaProfilesDue: 0,
      });
      await retention.execute({ ...input, revision: preview.preview.revision });
      expect(
        await client.personalLearningPersonaItem.count({ where: { groupId: f.scope.groupId } }),
      ).toBe(1);

      await client.programEnrollment.update({
        where: { id: secondEnrollment.id },
        data: {
          status: 'EXPIRED',
          startsAt: new Date(retentionNow.getTime() - 200 * 86_400_000),
          endsAt: new Date(retentionNow.getTime() - 100 * 86_400_000),
        },
      });
      preview = await retention.preview(input);
      if (preview.outcome !== 'PREVIEW') throw new Error('service retention preview missing');
      expect(preview.preview.counts).toMatchObject({
        personaItemsDue: 0,
        personaSuppressionsDue: 0,
        savedExamplesDue: 0,
        personaProfilesDue: 0,
      });
      await retention.execute({ ...input, revision: preview.preview.revision });
      expect(
        await client.personalLearningSavedExample.count({ where: { groupId: f.scope.groupId } }),
      ).toBe(1);

      await client.personalLearningPersonaItem.updateMany({
        where: { groupMembershipId: f.scope.groupMembershipId },
        data: { lastLearnerUseAt: new Date(retentionNow.getTime() - 3 * 366 * 86_400_000) },
      });
      await client.personalLearningSavedExample.updateMany({
        where: { groupMembershipId: f.scope.groupMembershipId },
        data: { lastLearnerUseAt: new Date(retentionNow.getTime() - 3 * 366 * 86_400_000) },
      });
      await client.personalLearningPersonaProfile.updateMany({
        where: { groupMembershipId: f.scope.groupMembershipId },
        data: { lastLearnerUseAt: new Date(retentionNow.getTime() - 3 * 366 * 86_400_000) },
      });
      preview = await retention.preview(input);
      if (preview.outcome !== 'PREVIEW')
        throw new Error('expired service retention preview missing');
      expect(preview.preview.counts).toMatchObject({
        personaItemsDue: 1,
        personaSuppressionsDue: 1,
        savedExamplesDue: 1,
        personaProfilesDue: 1,
      });
      await retention.execute({ ...input, revision: preview.preview.revision });
      expect(
        await client.personalLearningPersonaItem.count({ where: { groupId: f.scope.groupId } }),
      ).toBe(0);
      expect(
        await client.personalLearningPersonaSuppression.count({
          where: { groupId: f.scope.groupId },
        }),
      ).toBe(0);
      expect(
        await client.personalLearningSavedExample.count({ where: { groupId: f.scope.groupId } }),
      ).toBe(0);
      expect(
        await client.personalLearningPersonaProfile.count({ where: { groupId: f.scope.groupId } }),
      ).toBe(0);
    });

    it('dynamic retention deletes activity records in batches beyond 2,000 and falls back to enrollment start', async () => {
      const f = await fixture(false);
      const program = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.enrollment.serviceProgramId },
      });
      await client.serviceProgram.update({
        where: { id: program.id },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: {
              learningMode: 'DYNAMIC_V1',
              learningFeatures: {
                conversation: true,
                multiTopic: false,
                lineLearning: false,
                extendedScope: false,
              },
            },
          },
        },
      });
      await client.programEnrollment.update({
        where: { id: f.enrollment.id },
        data: {
          status: 'EXPIRED',
          startsAt: new Date(now.getTime() - 200 * 86_400_000),
          endsAt: new Date(now.getTime() - 100 * 86_400_000),
        },
      });
      await client.platformAdmin.create({
        data: { userId: f.owner.id, role: 'SUPER_ADMIN', status: 'ACTIVE' },
      });
      await client.programActionEvent.createMany({
        data: Array.from({ length: 2_001 }, (_, index) => ({
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          actorUserId: f.scope.userId,
          eventType: 'PERSONAL_LEARNING_PRACTICE_NOTE',
          idempotencyKey: `dynamic-retention-overflow-${randomUUID()}-${index}`,
          occurredAt: new Date(now.getTime() - 100 * 86_400_000),
          metadata: { text: 'synthetic learner activity' },
        })),
      });

      const retention = new PrismaTrainingRetentionExecutionRepository(client);
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        operatorUserId: f.owner.id,
        now,
      };
      let preview = await retention.preview(input);
      if (preview.outcome !== 'PREVIEW') throw new Error('overflow retention preview missing');
      expect(preview.preview.counts.activities).toBe(2_000);
      expect(
        await retention.execute({ ...input, revision: preview.preview.revision }),
      ).toMatchObject({ outcome: 'APPLIED' });
      expect(
        await client.programActionEvent.count({
          where: { programEnrollmentId: f.enrollment.id },
        }),
      ).toBe(1);
      preview = await retention.preview(input);
      if (preview.outcome !== 'PREVIEW')
        throw new Error('remaining activity retention preview missing');
      expect(preview.preview.counts.activities).toBe(1);
      expect(
        await retention.execute({ ...input, revision: preview.preview.revision }),
      ).toMatchObject({ outcome: 'APPLIED' });
      expect(
        await client.programActionEvent.count({
          where: { programEnrollmentId: f.enrollment.id },
        }),
      ).toBe(0);

      const noActivity = await fixture(false);
      const noActivityProgram = await client.serviceProgram.findUniqueOrThrow({
        where: { id: noActivity.enrollment.serviceProgramId },
      });
      await client.serviceProgram.update({
        where: { id: noActivityProgram.id },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: {
              learningMode: 'DYNAMIC_V1',
              learningFeatures: {
                conversation: true,
                multiTopic: false,
                lineLearning: false,
                extendedScope: false,
              },
            },
          },
        },
      });
      await client.programEnrollment.update({
        where: { id: noActivity.enrollment.id },
        data: { startsAt: new Date(now.getTime() - 3 * 366 * 86_400_000) },
      });
      await client.trainingParticipantProfile.create({
        data: {
          workspaceId: noActivity.scope.workspaceId,
          groupId: noActivity.scope.groupId,
          programEnrollmentId: noActivity.enrollment.id,
          groupMembershipId: noActivity.scope.groupMembershipId,
          userId: noActivity.scope.userId,
          role: 'OTHER',
          aiLevel: 'BEGINNER',
          updatedByUserId: noActivity.owner.id,
        },
      });
      await client.platformAdmin.create({
        data: { userId: noActivity.owner.id, role: 'SUPER_ADMIN', status: 'ACTIVE' },
      });
      const noActivityInput = {
        workspaceId: noActivity.scope.workspaceId,
        groupId: noActivity.scope.groupId,
        programEnrollmentId: noActivity.enrollment.id,
        operatorUserId: noActivity.owner.id,
        now,
      };
      const noActivityPreview = await retention.preview(noActivityInput);
      if (noActivityPreview.outcome !== 'PREVIEW')
        throw new Error('no-activity retention preview missing');
      expect(noActivityPreview.preview.counts.progressProfiles).toBe(1);
      expect(
        await retention.execute({
          ...noActivityInput,
          revision: noActivityPreview.preview.revision,
        }),
      ).toMatchObject({ outcome: 'APPLIED' });
      expect(
        await client.trainingDataRetentionState.findUnique({
          where: { programEnrollmentId: noActivity.enrollment.id },
        }),
      ).toMatchObject({ progressPurgedAt: now });
      expect(
        await client.trainingParticipantProfile.count({
          where: { programEnrollmentId: noActivity.enrollment.id },
        }),
      ).toBe(0);
    });
    it('dynamic retention deletes over 2,000 expired images in independent batches while preserving active conversation data', async () => {
      const f = await fixture(false);
      const program = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.enrollment.serviceProgramId },
      });
      await client.serviceProgram.update({
        where: { id: program.id },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: {
              learningMode: 'DYNAMIC_V1',
              learningFeatures: {
                conversation: true,
                multiTopic: false,
                lineLearning: false,
                extendedScope: false,
              },
            },
          },
        },
      });
      await client.platformAdmin.create({
        data: { userId: f.owner.id, role: 'SUPER_ADMIN', status: 'ACTIVE' },
      });
      const assignment = await client.programMissionAssignment.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          programTemplateVersionId: program.programTemplateVersionId,
          sequence: 1,
          routeKey: 'SYNTHETIC',
          phaseKey: 'SYNTHETIC',
          missionDefinitionKey: 'SYNTHETIC',
          actionMode: 'WORK',
          status: 'PRESENTED',
          displaySnapshot: {},
          ruleVersion: 'SYNTHETIC_V1',
          presentedAt: now,
        },
      });
      const eventIds = Array.from({ length: 2_001 }, () => randomUUID());
      await client.programActionEvent.createMany({
        data: eventIds.map((id, index) => ({
          id,
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          missionAssignmentId: assignment.id,
          actorUserId: f.scope.userId,
          eventType: 'PERSONAL_LEARNING_SUPPORT_REQUEST',
          idempotencyKey: `dynamic-image-batch-${randomUUID()}-${index}`,
          occurredAt: now,
          metadata: { text: 'active support content' },
        })),
      });
      const oldImageAt = new Date(now.getTime() - 100 * 86_400_000);
      await client.personalLearningPracticeSupportImage.createMany({
        data: eventIds.map((requestEventId) => ({
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          groupMembershipId: f.scope.groupMembershipId,
          missionAssignmentId: assignment.id,
          requestEventId,
          userId: f.scope.userId,
          mimeType: 'image/jpeg',
          sha256: 'b'.repeat(64),
          sizeBytes: 1,
          bytes: Buffer.from([1]),
          createdAt: oldImageAt,
        })),
      });

      const retention = new PrismaTrainingRetentionExecutionRepository(client);
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        operatorUserId: f.owner.id,
        now,
      };
      let preview = await retention.preview(input);
      if (preview.outcome !== 'PREVIEW') throw new Error('image retention preview missing');
      expect(preview.preview.counts).toMatchObject({ activities: 0, practiceSupportImages: 2_000 });
      expect(
        await retention.execute({ ...input, revision: preview.preview.revision }),
      ).toMatchObject({ outcome: 'APPLIED' });
      expect(
        await client.personalLearningPracticeSupportImage.count({
          where: { programEnrollmentId: f.enrollment.id },
        }),
      ).toBe(1);
      expect(
        await client.programActionEvent.count({ where: { programEnrollmentId: f.enrollment.id } }),
      ).toBe(2_001);
      preview = await retention.preview(input);
      if (preview.outcome !== 'PREVIEW')
        throw new Error('remaining image retention preview missing');
      expect(preview.preview.counts.practiceSupportImages).toBe(1);
      expect(
        await retention.execute({ ...input, revision: preview.preview.revision }),
      ).toMatchObject({ outcome: 'APPLIED' });
      expect(
        await client.personalLearningPracticeSupportImage.count({
          where: { programEnrollmentId: f.enrollment.id },
        }),
      ).toBe(0);
      expect(
        await client.programActionEvent.count({ where: { programEnrollmentId: f.enrollment.id } }),
      ).toBe(2_001);
    });
    it('free request: account deletion erases only the retiring learner requests', async () => {
      const f = await fixture(false);
      const other = await fixture(false);
      const repo = new PrismaPersonalLearningRequestRepository(client, () => now);
      for (const learner of [f, other])
        await repo.saveRequest({
          ...learner.actor,
          content: requestContent,
          expectedRevision: 0,
          idempotencyKey: randomUUID(),
        });
      await client.user.update({ where: { id: f.scope.userId }, data: { status: 'SUSPENDED' } });
      const request = await client.accountDeletionRequest.create({
        data: {
          userId: f.scope.userId,
          scheduledFor: now,
          status: 'PROCESSING',
          leaseOwner: 'synthetic-worker',
          leaseExpiresAt: new Date(now.getTime() + 60000),
        },
      });
      const result = await new PrismaAccountDeletionPurgeRepository(
        client,
      ).completeAfterAuthDeletion({
        userId: f.scope.userId,
        requestId: request.id,
        workerId: 'synthetic-worker',
        now,
      });
      expect(result?.status).toBe('COMPLETED');
      expect(
        await client.personalLearningRequest.count({ where: { userId: f.scope.userId } }),
      ).toBe(0);
      expect(await repo.readRequest(other.actor)).toMatchObject({
        originalText: requestContent.originalText,
      });
      await expect(repo.readRequest(f.actor)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await client.accountDeletionRequest.delete({ where: { id: request.id } });
    });
    it('free request: saving a new wish does not replace the executing plan', async () => {
      const f = await fixture();
      const plan = await f.plan();
      await f.repo.savePlan({
        ...f.actor,
        plan,
        expectedRevision: 0,
        idempotencyKey: randomUUID(),
      });
      await f.repo.confirmPlan({
        ...f.actor,
        planId: plan.planId,
        expectedRevision: 1,
        idempotencyKey: randomUUID(),
      });
      const before = await f.repo.read(f.actor);
      await new PrismaPersonalLearningRequestRepository(client, () => now).saveRequest({
        ...f.actor,
        content: requestContent,
        expectedRevision: 0,
        idempotencyKey: randomUUID(),
      });
      expect(await f.repo.read(f.actor)).toEqual(before);
    });
    async function creationFixture() {
      const f = await fixture(false);
      const group = await client.group.create({
        data: {
          workspaceId: f.scope.workspaceId,
          name: 'Synthetic open-ended Pilot service',
        },
      });
      await client.groupMembership.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: group.id,
          userId: f.owner.id,
          serviceRole: 'SERVICE_OWNER',
          status: 'ACTIVE',
          consentedAt: now,
        },
      });
      const authority = {
        workspaceId: f.scope.workspaceId,
        groupId: group.id,
        serviceProgramId: randomUUID(),
      };
      const ops = new PrismaPersonalLearningPilotOperations(client, authority, () => {});
      const command = {
        action: 'CREATE_PROGRAM' as const,
        operationId: randomUUID(),
        expectedStateToken: (await ops.read(f.owner.id)).stateToken,
        confirmation: 'CONFIRM_PILOT_OPERATION' as const,
        reviewEvidenceKey: 'synthetic-human-review',
      };
      return { ...f, authority, ops, command };
    }
    it('creates an open-ended stopped Program atomically without runtime or approval data', async () => {
      const f = await creationFixture();
      expect(await f.ops.read(f.owner.id)).toMatchObject({ exists: false, status: 'ABSENT' });
      const result = await f.ops.change(f.owner.id, f.command);
      expect(result).toMatchObject({
        exists: true,
        status: 'SUSPENDED',
        enabled: false,
        initialized: true,
        replayed: false,
      });
      const p = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.authority.serviceProgramId },
      });
      expect(p.settings).toMatchObject({
        supportModes: ['GUIDED'],
        personalLearningPilot: { enabled: false, enrollmentIds: [] },
        trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
      });
      const v = await client.programTemplateVersion.findUniqueOrThrow({
        where: { id: p.programTemplateVersionId },
      });
      expect(v.definition).toMatchObject({ duration: { type: 'OPEN_ENDED' } });
      const t = await client.programTemplate.findUniqueOrThrow({
        where: { id: v.programTemplateId },
      });
      expect(t).toMatchObject({ visibility: 'PRIVATE', ownerGroupId: f.authority.groupId });
      expect(
        await client.programOffering.findUniqueOrThrow({
          where: { id: result.programOfferingId! },
        }),
      ).toMatchObject({
        isFree: true,
        endsAt: null,
        startsAt: null,
        termsSnapshot: { supportModes: ['GUIDED'], participation: 'INVITATION_ONLY' },
      });
      expect(await client.programEnrollment.count({ where: f.authority })).toBe(0);
      expect(await client.personalLearningPilotSeat.count({ where: f.authority })).toBe(0);
      expect(
        await client.learningDefinitionApproval.count({
          where: { workspaceId: f.authority.workspaceId, groupId: f.authority.groupId },
        }),
      ).toBe(0);
      expect(
        await client.serviceProgram.findUniqueOrThrow({
          where: { id: f.enrollment.serviceProgramId },
        }),
      ).toMatchObject({ status: 'ACTIVE', settings: { moduleKey: 'AI_TRAINING_V1' } });
      expect(await f.ops.change(f.owner.id, f.command)).toMatchObject({
        replayed: true,
        programOfferingId: result.programOfferingId,
      });
      expect(await client.programOffering.count({ where: f.authority })).toBe(1);
      await expect(
        f.ops.change(f.owner.id, { ...f.command, operationId: randomUUID() }),
      ).rejects.toThrow('PILOT_PROGRAM_ALREADY_EXISTS');
      await expect(
        f.ops.change(f.owner.id, { ...f.command, reviewEvidenceKey: 'changed-review' }),
      ).rejects.toThrow('PILOT_PROGRAM_ALREADY_EXISTS');
    });
    it('rejects stale state, foreign actors and occupied authority without creating data', async () => {
      const f = await creationFixture();
      await expect(
        f.ops.change(f.owner.id, { ...f.command, expectedStateToken: 'a'.repeat(64) }),
      ).rejects.toThrow('PILOT_STATE_CHANGED');
      await expect(f.ops.change(f.scope.userId, f.command)).rejects.toThrow(
        'pilot operation unavailable',
      );
      const foreign = new PrismaPersonalLearningPilotOperations(
        client,
        { ...f.authority, serviceProgramId: f.enrollment.serviceProgramId },
        () => {},
      );
      await expect(foreign.read(f.owner.id)).rejects.toThrow('pilot operation unavailable');
      expect(await client.serviceProgram.count({ where: { groupId: f.authority.groupId } })).toBe(
        0,
      );
    });
    it('rolls creation back if operation authority is revoked before commit', async () => {
      const f = await creationFixture();
      let checks = 0;
      const ops = new PrismaPersonalLearningPilotOperations(client, f.authority, () => {
        if (++checks >= 3) throw new Error('synthetic authority revoked');
      });
      await expect(ops.change(f.owner.id, f.command)).rejects.toThrow(
        'synthetic authority revoked',
      );
      expect(await client.serviceProgram.count({ where: { groupId: f.authority.groupId } })).toBe(
        0,
      );
      expect(
        await client.programTemplate.count({ where: { ownerGroupId: f.authority.groupId } }),
      ).toBe(0);
    });
    it('serializes simultaneous creation and refuses adoption over existing training', async () => {
      const f = await creationFixture();
      const results = await Promise.allSettled([
        f.ops.change(f.owner.id, f.command),
        f.ops.change(f.owner.id, { ...f.command, operationId: randomUUID() }),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(await client.serviceProgram.count({ where: { groupId: f.authority.groupId } })).toBe(
        1,
      );
      expect(
        await client.programTemplate.count({ where: { ownerGroupId: f.authority.groupId } }),
      ).toBe(1);
      const authority = {
        ...f.authority,
        groupId: f.scope.groupId,
        serviceProgramId: randomUUID(),
      };
      const ops = new PrismaPersonalLearningPilotOperations(client, authority, () => {});
      await expect(
        ops.change(f.owner.id, {
          ...f.command,
          expectedStateToken: (await ops.read(f.owner.id)).stateToken,
        }),
      ).rejects.toThrow('PILOT_EMPTY_DEDICATED_PROGRAM_REQUIRED');
    });
    it('prepares an Enrollment without a fixed end date while leaving the Pilot stopped', async () => {
      const f = await creationFixture();
      const created = await f.ops.change(f.owner.id, f.command);
      const seats = new PrismaPersonalLearningParticipantAdminRepository(client, f.authority);
      await seats.change(f.owner.id, {
        action: 'CONFIGURE',
        operationId: randomUUID(),
        expectedRevision: 0,
        confirmation: 'CONFIRM_PILOT_PARTICIPANT_OPERATION',
        reviewEvidenceKey: 'synthetic-human-review',
        externalParticipantCap: 100,
        internalParticipantCap: 2,
        currentWave: 0,
      });
      const member = await client.groupMembership.create({
        data: {
          workspaceId: f.authority.workspaceId,
          groupId: f.authority.groupId,
          userId: f.scope.userId,
          serviceRole: 'PARTICIPANT',
          status: 'ACTIVE',
          consentedAt: now,
        },
      });
      const result = await f.ops.change(f.owner.id, {
        ...f.command,
        action: 'PREPARE_ENROLLMENT',
        operationId: randomUUID(),
        expectedStateToken: (await f.ops.read(f.owner.id)).stateToken,
        groupMembershipId: member.id,
        programOfferingId: created.programOfferingId!,
      });
      expect(
        await client.programEnrollment.findUniqueOrThrow({
          where: { id: result.programEnrollmentId! },
        }),
      ).toMatchObject({
        endsAt: null,
        supportMode: 'GUIDED',
        status: 'ACTIVE',
      });
      expect(await f.ops.read(f.owner.id)).toMatchObject({ status: 'SUSPENDED', enabled: false });
      expect(await client.personalLearningPilotSeat.count({ where: f.authority })).toBe(0);
    });
    async function operationsFixture() {
      const f = await fixture(false);
      const authority = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        serviceProgramId: f.enrollment.serviceProgramId,
      };
      await client.programEnrollment.delete({ where: { id: f.enrollment.id } });
      const program = await client.serviceProgram.findUniqueOrThrow({
        where: { id: authority.serviceProgramId },
      });
      await client.programTemplateVersion.update({
        where: { id: program.programTemplateVersionId },
        data: {
          definition: JSON.parse(
            JSON.stringify(createAiTrainingV1Definition()),
          ) as Prisma.InputJsonValue,
        },
      });
      await client.programOffering.update({
        where: { id: f.enrollment.programOfferingId },
        data: { termsSnapshot: { participation: 'INVITATION_ONLY', supportModes: ['GUIDED'] } },
      });
      const admission = {
        ...authority,
        model: 'synthetic-model',
        dailyAttemptLimit: 12,
        maxConcurrent: 1,
        maxOutputTokens: 512,
        maxRequestBytes: 2048,
        dailyCostLimitUsdMicros: 100000,
      };
      const ops = new PrismaPersonalLearningPilotOperations(client, authority, () => {}, admission);
      async function command(action: 'INITIALIZE' | 'START' | 'STOP') {
        return {
          action,
          operationId: randomUUID(),
          expectedStateToken: (await ops.read(f.owner.id)).stateToken,
          confirmation: 'CONFIRM_PILOT_OPERATION' as const,
          reviewEvidenceKey: 'synthetic-human-review',
        };
      }
      async function initialize() {
        await ops.change(f.owner.id, await command('INITIALIZE'));
        const seats = new PrismaPersonalLearningParticipantAdminRepository(client, authority);
        await seats.change(f.owner.id, {
          action: 'CONFIGURE',
          operationId: randomUUID(),
          expectedRevision: 0,
          confirmation: 'CONFIRM_PILOT_PARTICIPANT_OPERATION',
          reviewEvidenceKey: 'synthetic-human-review',
          externalParticipantCap: 100,
          internalParticipantCap: 2,
          currentWave: 0,
        });
        return seats;
      }
      async function prepare() {
        return {
          ...(await command('INITIALIZE')),
          action: 'PREPARE_ENROLLMENT' as const,
          groupMembershipId: f.member.id,
          programOfferingId: f.enrollment.programOfferingId,
        };
      }
      async function ready() {
        const seats = await initialize();
        const result = await ops.change(f.owner.id, await prepare());
        const id = result.programEnrollmentId!;
        await seats.change(f.owner.id, {
          action: 'ADMIT',
          operationId: randomUUID(),
          expectedRevision: 1,
          confirmation: 'CONFIRM_PILOT_PARTICIPANT_OPERATION',
          reviewEvidenceKey: 'synthetic-human-review',
          programEnrollmentId: id,
          kind: 'INTERNAL',
        });
        await new PrismaPersonalLearningPilotProfileRepository(
          client,
          () => new Date(),
          authority,
        ).initialize(
          {
            workspaceId: authority.workspaceId,
            groupId: authority.groupId,
            programEnrollmentId: id,
            actorUserId: f.scope.userId,
          },
          {
            operationId: randomUUID(),
            role: 'OFFICE',
            aiLevel: 'BEGINNER',
            dailyMinutes: 10,
            confirmation: 'CONFIRM_MY_LEARNING_PROFILE',
            expectedAbsent: true,
          },
        );
        await client.learningDefinitionApproval.createMany({
          data: AI_TRAINING_LEARNING_DEFINITION_FIXTURES.map((d) => ({
            workspaceId: authority.workspaceId,
            groupId: authority.groupId,
            ...d.reference,
            approvalStatus: 'APPROVED',
            approvedAt: new Date(),
            approvedByUserId: f.owner.id,
          })),
        });
        return id;
      }
      return { ...f, authority, ops, admission, command, initialize, prepare, ready };
    }
    it('operations initialize only an empty reviewed Program and do not create runtime data', async () => {
      const f = await operationsFixture();
      const c = await f.command('INITIALIZE');
      expect(await f.ops.change(f.owner.id, c)).toMatchObject({
        status: 'SUSPENDED',
        enabled: false,
        drainStatus: 'UNKNOWN',
        replayed: false,
      });
      expect(await f.ops.change(f.owner.id, c)).toMatchObject({ replayed: true });
      expect(await client.programEnrollment.count({ where: f.authority })).toBe(0);
      expect(
        await client.learningDefinitionApproval.count({
          where: { workspaceId: f.scope.workspaceId },
        }),
      ).toBe(0);
      expect(await client.personalLearningPilotSeat.count({ where: f.authority })).toBe(0);
      expect(await f.ops.read(f.owner.id)).toMatchObject({
        learningMode: 'FIXED_DEFINITIONS_V1',
        practiceStorageEnabled: false,
        learningFeatures: {
          conversation: false,
          multiTopic: false,
          lineLearning: false,
          extendedScope: false,
        },
      });
      expect(
        (
          await client.serviceProgram.findUniqueOrThrow({
            where: { id: f.authority.serviceProgramId },
          })
        ).settings,
      ).toMatchObject({
        personalLearningPracticePolicy: {
          enabled: false,
          version: 'LEARNER_PRACTICE_TOOL_INDEPENDENT_V1',
        },
      });
      await expect(
        f.ops.change(f.owner.id, {
          ...(await f.command('START')),
          expectedStateToken: '0'.repeat(64),
        }),
      ).rejects.toThrow('PILOT_STATE_CHANGED');
    });
    it('audits dynamic mode/features while suspended and skips fixed-only START prerequisites', async () => {
      const f = await operationsFixture();
      await f.initialize();
      const modeCommand = {
        ...(await f.command('INITIALIZE')),
        action: 'SET_LEARNING_MODE' as const,
        learningMode: 'DYNAMIC_V1' as const,
      };
      expect(await f.ops.change(f.owner.id, modeCommand)).toMatchObject({
        status: 'SUSPENDED',
        enabled: false,
        learningMode: 'DYNAMIC_V1',
        practiceStorageEnabled: false,
      });
      const featureCommand = {
        ...(await f.command('INITIALIZE')),
        action: 'SET_LEARNING_FEATURES' as const,
        learningFeatures: {
          conversation: true,
          multiTopic: false,
          lineLearning: false,
          extendedScope: false,
        },
      };
      expect(await f.ops.change(f.owner.id, featureCommand)).toMatchObject({
        practiceStorageEnabled: false,
        learningFeatures: {
          conversation: true,
          multiTopic: false,
          lineLearning: false,
          extendedScope: false,
        },
      });
      // Prepare an internal seat in a separate fixture, switch mode, then remove fixed-only evidence.
      const g = await operationsFixture();
      const id = await g.ready();
      await g.ops.change(g.owner.id, {
        ...(await g.command('INITIALIZE')),
        action: 'SET_LEARNING_MODE',
        learningMode: 'DYNAMIC_V1',
      });
      await client.trainingParticipantProfile.deleteMany({ where: { programEnrollmentId: id } });
      await client.programActionEvent.deleteMany({
        where: {
          programEnrollmentId: id,
          eventType: 'PERSONAL_LEARNING_PILOT_PROFILE_INITIALIZED',
        },
      });
      await client.learningDefinitionApproval.deleteMany({
        where: { workspaceId: f.scope.workspaceId },
      });
      const wrongEnrollmentOps = new PrismaPersonalLearningPilotOperations(
        client,
        g.authority,
        () => {},
        g.admission,
        randomUUID(),
      );
      await expect(wrongEnrollmentOps.change(g.owner.id, await g.command('START'))).rejects.toThrow(
        'PILOT_START_NOT_READY',
      );
      const isolatedOps = new PrismaPersonalLearningPilotOperations(
        client,
        g.authority,
        () => {},
        g.admission,
        id,
      );
      expect(await isolatedOps.change(g.owner.id, await g.command('START'))).toMatchObject({
        status: 'ACTIVE',
        enabled: true,
        learningMode: 'DYNAMIC_V1',
        practiceStorageEnabled: true,
      });
      expect(
        (
          await client.serviceProgram.findUniqueOrThrow({
            where: { id: g.authority.serviceProgramId },
          })
        ).settings,
      ).toMatchObject({
        personalLearningPracticePolicy: {
          enabled: true,
          version: 'LEARNER_PRACTICE_TOOL_INDEPENDENT_V1',
        },
      });
      await expect(
        g.ops.change(g.owner.id, {
          ...(await g.command('INITIALIZE')),
          action: 'SET_LEARNING_MODE',
          learningMode: 'FIXED_DEFINITIONS_V1',
        }),
      ).rejects.toThrow('PILOT_CONFIG_REQUIRES_SUSPENDED');
      expect(await g.ops.change(g.owner.id, await g.command('STOP'))).toMatchObject({
        status: 'SUSPENDED',
        enabled: false,
        practiceStorageEnabled: false,
      });
      expect(
        (
          await client.serviceProgram.findUniqueOrThrow({
            where: { id: g.authority.serviceProgramId },
          })
        ).settings,
      ).toMatchObject({
        personalLearningPracticePolicy: {
          enabled: false,
          version: 'LEARNER_PRACTICE_TOOL_INDEPENDENT_V1',
        },
      });
    });
    it('STOP removes legacy Pilot markers while preserving the reviewed restart projection', async () => {
      const f = await operationsFixture();
      await f.ready();
      await f.ops.change(f.owner.id, {
        ...(await f.command('INITIALIZE')),
        action: 'SET_LEARNING_MODE',
        learningMode: 'DYNAMIC_V1',
      });
      await f.ops.change(f.owner.id, await f.command('START'));
      const before = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.authority.serviceProgramId },
      });
      const settings = before.settings as Prisma.JsonObject;
      await client.serviceProgram.update({
        where: { id: before.id },
        data: {
          settings: {
            ...settings,
            personalLearningPilot: {
              ...(settings.personalLearningPilot as Prisma.JsonObject),
              legacyMarker: 'REMOVE_ON_STOP',
            },
          },
        },
      });

      await f.ops.change(f.owner.id, await f.command('STOP'));
      const stopped = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.authority.serviceProgramId },
      });
      const stoppedPilot = (stopped.settings as Prisma.JsonObject)
        .personalLearningPilot as Prisma.JsonObject;
      expect(stoppedPilot).not.toHaveProperty('legacyMarker');
      expect(stoppedPilot.enabled).toBe(false);
      expect(Array.isArray(stoppedPilot.enrollmentIds)).toBe(true);
      expect(typeof stoppedPilot.participantControl).toBe('object');
      expect(stoppedPilot.learningMode).toBe('DYNAMIC_V1');
      expect(typeof stoppedPilot.learningFeatures).toBe('object');
      expect(await f.ops.change(f.owner.id, await f.command('START'))).toMatchObject({
        status: 'ACTIVE',
        enabled: true,
      });
    });
    it('prepares a dynamic participant beside a sibling Personal Learning Program while fixed mode stays isolated', async () => {
      const dynamic = await operationsFixture();
      const dynamicSeats = await dynamic.initialize();
      await dynamic.ops.change(dynamic.owner.id, {
        ...(await dynamic.command('INITIALIZE')),
        action: 'SET_LEARNING_MODE',
        learningMode: 'DYNAMIC_V1',
      });
      const dynamicProgram = await client.serviceProgram.findUniqueOrThrow({
        where: { id: dynamic.authority.serviceProgramId },
      });
      await client.serviceProgram.create({
        data: {
          ...dynamicProgram,
          id: randomUUID(),
          displayName: 'Synthetic sibling Personal Learning',
          status: 'SUSPENDED',
          settings: dynamicProgram.settings as Prisma.InputJsonValue,
        },
      });
      await expect(dynamicSeats.read(dynamic.owner.id)).resolves.toBeDefined();
      await expect(
        dynamic.ops.change(dynamic.owner.id, {
          ...(await dynamic.command('INITIALIZE')),
          action: 'SET_LEARNING_MODE',
          learningMode: 'FIXED_DEFINITIONS_V1',
        }),
      ).rejects.toThrow('dedicated preparation service required');
      await expect(
        dynamic.ops.change(dynamic.owner.id, await dynamic.prepare()),
      ).resolves.toMatchObject({ status: 'SUSPENDED', enabled: false });

      const fixed = await operationsFixture();
      const fixedSeats = await fixed.initialize();
      const fixedProgram = await client.serviceProgram.findUniqueOrThrow({
        where: { id: fixed.authority.serviceProgramId },
      });
      await client.serviceProgram.create({
        data: {
          ...fixedProgram,
          id: randomUUID(),
          displayName: 'Synthetic fixed sibling Personal Learning',
          status: 'SUSPENDED',
          settings: fixedProgram.settings as Prisma.InputJsonValue,
        },
      });
      await expect(fixedSeats.read(fixed.owner.id)).rejects.toThrow(
        'dedicated preparation service required',
      );
    });
    it('operations reject conversion of a legacy populated Program', async () => {
      const f = await fixture(false);
      const ops = new PrismaPersonalLearningPilotOperations(
        client,
        {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          serviceProgramId: f.enrollment.serviceProgramId,
        },
        () => {},
      );
      await expect(
        ops.change(f.owner.id, {
          action: 'INITIALIZE',
          operationId: randomUUID(),
          expectedStateToken: (await ops.read(f.owner.id)).stateToken,
          confirmation: 'CONFIRM_PILOT_OPERATION',
          reviewEvidenceKey: 'synthetic-review',
        }),
      ).rejects.toThrow('PILOT_EMPTY_DEDICATED_PROGRAM_REQUIRED');
      expect(
        (
          await client.serviceProgram.findUniqueOrThrow({
            where: { id: f.enrollment.serviceProgramId },
          })
        ).status,
      ).toBe('ACTIVE');
    });
    it('operations prepare idempotently without admitting a Seat and reject duplicate or foreign members', async () => {
      const f = await operationsFixture();
      await f.initialize();
      const c = await f.prepare();
      const first = await f.ops.change(f.owner.id, c);
      expect(await f.ops.change(f.owner.id, c)).toMatchObject({
        replayed: true,
        programEnrollmentId: first.programEnrollmentId,
      });
      await expect(f.ops.change(f.owner.id, await f.prepare())).rejects.toThrow(
        'PILOT_ENROLLMENT_ALREADY_EXISTS',
      );
      await expect(
        f.ops.change(f.owner.id, { ...(await f.prepare()), groupMembershipId: randomUUID() }),
      ).rejects.toThrow();
      expect(await client.programEnrollment.count({ where: f.authority })).toBe(1);
      expect(await client.personalLearningPilotSeat.count({ where: f.authority })).toBe(0);
      await expect(f.ops.change(f.scope.userId, await f.command('STOP'))).rejects.toThrow();
    });
    it('operations start and stop preserve data and cannot resurrect a superseded start', async () => {
      const f = await operationsFixture();
      const id = await f.ready();
      const start = await f.command('START');
      expect(await f.ops.change(f.owner.id, start)).toMatchObject({
        status: 'ACTIVE',
        enabled: true,
        practiceStorageEnabled: false,
      });
      expect(await f.ops.change(f.owner.id, start)).toMatchObject({ replayed: true });
      const stop = { ...(await f.command('STOP')), expectedStateToken: '0'.repeat(64) };
      expect(await f.ops.change(f.owner.id, stop)).toMatchObject({
        status: 'SUSPENDED',
        enabled: false,
        practiceStorageEnabled: false,
        drainStatus: 'UNKNOWN',
      });
      await expect(f.ops.change(f.owner.id, start)).rejects.toThrow('PILOT_OPERATION_SUPERSEDED');
      expect(await client.programEnrollment.count({ where: { ...f.authority, id } })).toBe(1);
      expect(await client.personalLearningPilotSeat.count({ where: f.authority })).toBe(1);
      expect(
        await client.trainingParticipantProfile.count({ where: { programEnrollmentId: id } }),
      ).toBe(1);
      expect(
        await client.programMissionAssignment.count({ where: { programEnrollmentId: id } }),
      ).toBe(0);
    });
    it('operations deny missing approvals, missing learner Profile evidence and missing Admission', async () => {
      const f = await operationsFixture();
      const id = await f.ready();
      await client.learningDefinitionApproval.updateMany({
        where: { workspaceId: f.scope.workspaceId },
        data: { approvalStatus: 'DEPRECATED' },
      });
      await expect(f.ops.change(f.owner.id, await f.command('START'))).rejects.toThrow(
        'PILOT_DEFINITION_APPROVAL_REQUIRED',
      );
      await client.learningDefinitionApproval.updateMany({
        where: { workspaceId: f.scope.workspaceId },
        data: { approvalStatus: 'APPROVED' },
      });
      await client.programActionEvent.deleteMany({
        where: {
          programEnrollmentId: id,
          eventType: 'PERSONAL_LEARNING_PILOT_PROFILE_INITIALIZED',
        },
      });
      await expect(f.ops.change(f.owner.id, await f.command('START'))).rejects.toThrow(
        'PILOT_PROFILE_REQUIRED',
      );
      const noAdmission = new PrismaPersonalLearningPilotOperations(client, f.authority, () => {});
      await expect(noAdmission.change(f.owner.id, await f.command('START'))).rejects.toThrow(
        'PILOT_WAVE0_CONFIGURATION_REQUIRED',
      );
    });
    it('operations serialize competing preparations without duplicate Enrollments', async () => {
      const f = await operationsFixture();
      await f.initialize();
      const c = await f.prepare();
      const results = await Promise.allSettled([
        f.ops.change(f.owner.id, c),
        f.ops.change(f.owner.id, { ...c, operationId: randomUUID() }),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(await client.programEnrollment.count({ where: f.authority })).toBe(1);
      const p = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.authority.serviceProgramId },
      });
      const settings = p.settings as Prisma.JsonObject;
      const pilot = settings.personalLearningPilot as Prisma.JsonObject;
      const policy = pilot.participantControl as Prisma.JsonObject;
      await client.serviceProgram.update({
        where: { id: p.id },
        data: {
          settings: {
            ...settings,
            personalLearningPilot: {
              ...pilot,
              participantControl: { ...policy, internalParticipantCap: 1 },
            },
          },
        },
      });
      await expect(f.ops.change(f.owner.id, await f.prepare())).rejects.toThrow(
        'PILOT_INTERNAL_PREPARATION_CAP_REACHED',
      );
    });
    it('allows three internal Wave 0 preparations and blocks a fourth', async () => {
      const f = await operationsFixture();
      const seats = await f.initialize();
      await seats.change(f.owner.id, {
        action: 'CONFIGURE',
        operationId: randomUUID(),
        expectedRevision: 1,
        confirmation: 'CONFIRM_PILOT_PARTICIPANT_OPERATION',
        reviewEvidenceKey: 'synthetic-three-tester-review',
        externalParticipantCap: 100,
        internalParticipantCap: 3,
        currentWave: 0,
      });
      const members = [f.member];
      for (let index = 0; index < 3; index++) {
        const user = await client.user.create({
          data: { displayName: `Synthetic learner ${index}` },
        });
        members.push(
          await client.groupMembership.create({
            data: {
              workspaceId: f.authority.workspaceId,
              groupId: f.authority.groupId,
              userId: user.id,
              serviceRole: 'PARTICIPANT',
              status: 'ACTIVE',
              consentedAt: now,
            },
          }),
        );
      }
      for (const member of members.slice(0, 3)) {
        await f.ops.change(f.owner.id, {
          ...(await f.command('INITIALIZE')),
          action: 'PREPARE_ENROLLMENT',
          groupMembershipId: member.id,
          programOfferingId: f.enrollment.programOfferingId,
        });
      }
      await expect(
        f.ops.change(f.owner.id, {
          ...(await f.command('INITIALIZE')),
          action: 'PREPARE_ENROLLMENT',
          groupMembershipId: members[3]!.id,
          programOfferingId: f.enrollment.programOfferingId,
        }),
      ).rejects.toThrow('PILOT_INTERNAL_PREPARATION_CAP_REACHED');
      expect(await client.programEnrollment.count({ where: f.authority })).toBe(3);
    });
    it('operations reject disabled actors and cross-workspace authority', async () => {
      const f = await operationsFixture();
      const foreign = new PrismaPersonalLearningPilotOperations(
        client,
        { ...f.authority, workspaceId: randomUUID() },
        () => {},
      );
      await expect(foreign.read(f.owner.id)).rejects.toThrow();
      await client.user.update({ where: { id: f.owner.id }, data: { status: 'SUSPENDED' } });
      await expect(f.ops.read(f.owner.id)).rejects.toThrow();
      expect(
        (
          await client.serviceProgram.findUniqueOrThrow({
            where: { id: f.authority.serviceProgramId },
          })
        ).status,
      ).toBe('ACTIVE');
    });
    it('operations stop remains fail-closed with corrupt operation revision', async () => {
      const f = await operationsFixture();
      await f.ready();
      await f.ops.change(f.owner.id, await f.command('START'));
      const p = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.authority.serviceProgramId },
      });
      await client.serviceProgram.update({
        where: { id: p.id },
        data: {
          settings: {
            ...(p.settings as Prisma.JsonObject),
            personalLearningPilotOperations: { revision: 'corrupt' },
          },
        },
      });
      expect(await f.ops.read(f.owner.id)).toMatchObject({ operationRevisionValid: false });
      expect(await f.ops.change(f.owner.id, await f.command('STOP'))).toMatchObject({
        status: 'SUSPENDED',
        enabled: false,
        operationRevisionValid: true,
      });
    });
    it('internal owner prepares their own Enrollment/Profile and remains a service owner through START/STOP', async () => {
      const f = await operationsFixture();
      await client.groupMembership.update({
        where: { id: f.member.id },
        data: { serviceRole: 'SERVICE_OWNER' },
      });
      // Same authenticated learner owns this service; no role downgrade or copied Profile.
      expect(await f.ops.read(f.scope.userId)).toMatchObject({ status: 'ACTIVE' });
      await f.ready();
      await f.ops.change(f.scope.userId, await f.command('START'));
      expect(await f.ops.read(f.scope.userId)).toMatchObject({ status: 'ACTIVE', enabled: true });
      await f.ops.change(f.scope.userId, await f.command('STOP'));
      expect(await f.ops.read(f.scope.userId)).toMatchObject({
        status: 'SUSPENDED',
        enabled: false,
      });
      expect(
        await client.groupMembership.findUniqueOrThrow({ where: { id: f.member.id } }),
      ).toMatchObject({ serviceRole: 'SERVICE_OWNER', status: 'ACTIVE' });
      expect(await client.personalLearningPilotSeat.findMany({ where: f.authority })).toMatchObject(
        [{ kind: 'INTERNAL', cohort: 'INTERNAL' }],
      );
    });
    async function profilePreparation() {
      const f = await fixture(false);
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          status: 'SUSPENDED',
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: { enabled: false, enrollmentIds: [f.enrollment.id] },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      const repository = new PrismaPersonalLearningPilotProfileRepository(client, () => now);
      const scope = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.scope.userId,
      };
      const command = {
        operationId: randomUUID(),
        role: 'OFFICE' as const,
        aiLevel: 'BEGINNER' as const,
        dailyMinutes: 10 as const,
        confirmation: 'CONFIRM_MY_LEARNING_PROFILE' as const,
        expectedAbsent: true as const,
      };
      return { ...f, repository, profileScope: scope, command };
    }
    async function capFixture(wave = 1) {
      const f = await profilePreparation();
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: { enabled: false, enrollmentIds: [] },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      const authority = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        serviceProgramId: f.enrollment.serviceProgramId,
      };
      const admin = new PrismaPersonalLearningParticipantAdminRepository(client, authority);
      const common = {
        confirmation: 'CONFIRM_PILOT_PARTICIPANT_OPERATION' as const,
        reviewEvidenceKey: 'synthetic-human-review',
      };
      await admin.change(f.owner.id, {
        ...common,
        operationId: randomUUID(),
        expectedRevision: 0,
        action: 'CONFIGURE',
        externalParticipantCap: 100,
        internalParticipantCap: 0,
        currentWave: wave,
      });
      async function participant() {
        const u = await client.user.create({ data: { displayName: 'Synthetic cap participant' } });
        const m = await client.groupMembership.create({
          data: {
            workspaceId: authority.workspaceId,
            groupId: authority.groupId,
            userId: u.id,
            status: 'ACTIVE',
            serviceRole: 'PARTICIPANT',
            consentedAt: now,
          },
        });
        const e = await client.programEnrollment.create({
          data: {
            ...f.enrollment,
            goalSnapshot: {},
            offeringSnapshot: {},
            id: randomUUID(),
            groupMembershipId: m.id,
            startsAt: new Date(Date.now() - 86400000),
            endsAt: new Date(Date.now() + 86400000),
          },
        });
        return { u, m, e };
      }
      async function admit(id: string, expectedRevision: number) {
        return admin.change(f.owner.id, {
          ...common,
          operationId: randomUUID(),
          expectedRevision,
          action: 'ADMIT',
          programEnrollmentId: id,
          kind: 'EXTERNAL',
        });
      }
      return { ...f, authority, admin, common, participant, admit };
    }
    it('P1-H Wave 1 first/fifth seats, sixth rejection, idempotency and no automatic promotion', async () => {
      const f = await capFixture();
      const people = [];
      for (let i = 0; i < 6; i++) people.push(await f.participant());
      const command = {
        ...f.common,
        operationId: randomUUID(),
        expectedRevision: 1,
        action: 'ADMIT' as const,
        programEnrollmentId: people[0]!.e.id,
        kind: 'EXTERNAL' as const,
      };
      await f.admin.change(f.owner.id, command);
      expect((await f.admin.change(f.owner.id, command)).replayed).toBe(true);
      // A new operation for the same user is still one consumed seat.
      await f.admit(people[0]!.e.id, 2);
      for (let i = 1; i < 5; i++) await f.admit(people[i]!.e.id, i + 2);
      await expect(f.admit(people[5]!.e.id, 7)).rejects.toThrow('WAVE_CAP_REACHED');
      const state = await f.admin.read(f.owner.id);
      expect(state.seats).toHaveLength(5);
      expect(state.policy?.currentWave).toBe(1);
      await expect(
        client.serviceProgram.update({
          where: { id: f.authority.serviceProgramId },
          data: { settings: { moduleKey: 'AI_TRAINING_V1' } },
        }),
      ).rejects.toThrow();
    });
    it.each([
      [2, 20],
      [3, 50],
      [4, 100],
    ])(
      'P1-H Wave %i allows cumulative %i only',
      async (wave, limit) => {
        const f = await capFixture(wave);
        for (let i = 0; i < limit; i++) {
          const p = await f.participant();
          await f.admit(p.e.id, i + 1);
        }
        const extra = await f.participant();
        await expect(f.admit(extra.e.id, limit + 1)).rejects.toThrow(
          limit === 100 ? 'PILOT_CAP_REACHED' : 'WAVE_CAP_REACHED',
        );
        expect((await f.admin.read(f.owner.id)).seats).toHaveLength(limit);
      },
      30000,
    );
    it('P1-H simultaneous 100/101 registration has one winner and DB slots cannot exceed 100', async () => {
      const f = await capFixture(4);
      // Synthetic setup of 99 previously consumed slots; no production backfill.
      for (let i = 0; i < 99; i++) {
        const p = await f.participant();
        await f.admit(p.e.id, i + 1);
      }
      const a = await f.participant(),
        b = await f.participant();
      const results = await Promise.allSettled([f.admit(a.e.id, 100), f.admit(b.e.id, 100)]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect((await f.admin.read(f.owner.id)).seats).toHaveLength(100);
      await expect(
        client.personalLearningPilotSeat.create({
          data: {
            ...f.authority,
            participantHash: 'a'.repeat(64),
            programEnrollmentId: b.e.id,
            kind: 'EXTERNAL',
            cohort: 'WAVE_4',
            seatNumber: 101,
          },
        }),
      ).rejects.toThrow();
    }, 30000);
    it('checks pilot access while the evaluation writer holds the enrollment lock', async () => {
      const f = await capFixture();
      const participant = await f.participant();
      await f.admit(participant.e.id, 1);
      const program = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.authority.serviceProgramId },
      });
      const settings = program.settings as Prisma.InputJsonObject & {
        personalLearningPilot: Prisma.InputJsonObject;
      };
      await client.serviceProgram.update({
        where: { id: program.id },
        data: {
          status: 'ACTIVE',
          settings: {
            ...settings,
            personalLearningPilot: { ...settings.personalLearningPilot, enabled: true },
          },
        },
      });
      const actor = {
        scope: {
          ...f.scope,
          programEnrollmentId: participant.e.id,
          groupMembershipId: participant.m.id,
          userId: participant.u.id,
        },
        actorUserId: participant.u.id,
      };
      await client.$transaction(
        async (tx) => {
          await lockTrainingEnrollmentData(tx, { ...actor.scope, actorUserId: actor.actorUserId });
          await expect(
            new PrismaPersonalLearningPilotRepository(client).authorizeAccess(actor, true),
          ).resolves.toBe(true);
        },
        { timeout: 5000 },
      );
    });
    it('P1-H revoked seat remains consumed and UI/Router/Assessment/Provider authorization rejects it', async () => {
      const f = await capFixture();
      const p = await f.participant();
      await f.admit(p.e.id, 1);
      await f.admin.change(f.owner.id, {
        ...f.common,
        operationId: randomUUID(),
        expectedRevision: 2,
        action: 'REVOKE',
        programEnrollmentId: p.e.id,
      });
      await expect(f.admit(p.e.id, 3)).rejects.toThrow('PARTICIPANT_REVOKED');
      expect((await f.admin.read(f.owner.id)).seats).toHaveLength(1);
      const actor = {
        scope: {
          ...f.scope,
          programEnrollmentId: p.e.id,
          groupMembershipId: p.m.id,
          userId: p.u.id,
        },
        actorUserId: p.u.id,
      };
      await client.serviceProgram.update({
        where: { id: f.authority.serviceProgramId },
        data: {
          status: 'ACTIVE',
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: {
              enabled: true,
              enrollmentIds: [p.e.id],
              participantControl: {
                version: 'PILOT_PARTICIPANT_CAP_V1',
                revision: 3,
                externalParticipantCap: 100,
                internalParticipantCap: 0,
                currentWave: 1,
                currentWaveCap: 5,
              },
            },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      await expect(
        new PrismaPersonalLearningPilotRepository(client).authorizeAccess(actor, true),
      ).rejects.toThrow();
      await expect(
        new PrismaPersonalLearningPilotRouter(client).bridge({
          ...actor,
          planId: randomUUID(),
          expectedRevision: 1,
          idempotencyKey: 'revoked',
        }),
      ).rejects.toThrow();
      await expect(
        new PrismaPersonalLearningAssessmentGate(client).authorizeAssessment(
          actor,
          randomUUID(),
          randomUUID(),
        ),
      ).rejects.toThrow();
      await expect(
        client.$transaction((tx) => requirePersonalLearningPilotSeat(tx, actor.scope, true)),
      ).rejects.toThrow();
    });
    it('P1-H Wave changes are explicit CAS, absolute cap is fixed, internal unset and foreign authority denied', async () => {
      const f = await capFixture();
      const cfg = {
        ...f.common,
        operationId: randomUUID(),
        expectedRevision: 1,
        action: 'CONFIGURE' as const,
        externalParticipantCap: 100,
        internalParticipantCap: 0,
        currentWave: 2,
      };
      await expect(f.admin.change(f.scope.userId, cfg)).rejects.toThrow();
      await expect(
        f.admin.change(f.owner.id, { ...cfg, externalParticipantCap: 500 }),
      ).rejects.toThrow();
      await f.admin.change(f.owner.id, cfg);
      expect((await f.admin.read(f.owner.id)).policy?.currentWaveCap).toBe(20);
      await expect(
        f.admin.change(f.owner.id, { ...cfg, operationId: randomUUID() }),
      ).rejects.toThrow('PILOT_REVISION_CHANGED');
      await expect(
        new PrismaPersonalLearningParticipantAdminRepository(client, {
          ...f.authority,
          groupId: randomUUID(),
        }).read(f.owner.id),
      ).rejects.toThrow();
      await expect(
        new PrismaPersonalLearningParticipantAdminRepository(client, {
          ...f.authority,
          serviceProgramId: randomUUID(),
        }).read(f.owner.id),
      ).rejects.toThrow();
      const p = await f.participant();
      await expect(
        f.admin.change(f.owner.id, {
          ...f.common,
          operationId: randomUUID(),
          expectedRevision: 2,
          action: 'ADMIT',
          kind: 'INTERNAL',
          programEnrollmentId: p.e.id,
        }),
      ).rejects.toThrow();
      await client.serviceProgram.update({
        where: { id: f.authority.serviceProgramId },
        data: { status: 'ACTIVE' },
      });
      await expect(
        f.admin.change(f.owner.id, { ...cfg, expectedRevision: 2, operationId: randomUUID() }),
      ).rejects.toThrow();
    });
    it('P1-H explicitly reviewed internal slots are separate and finite', async () => {
      const f = await capFixture(0);
      await f.admin.change(f.owner.id, {
        ...f.common,
        operationId: randomUUID(),
        expectedRevision: 1,
        action: 'CONFIGURE',
        externalParticipantCap: 100,
        internalParticipantCap: 2,
        currentWave: 0,
      });
      for (let i = 0; i < 2; i++) {
        const p = await f.participant();
        await f.admin.change(f.owner.id, {
          ...f.common,
          operationId: randomUUID(),
          expectedRevision: i + 2,
          action: 'ADMIT',
          kind: 'INTERNAL',
          programEnrollmentId: p.e.id,
        });
      }
      const third = await f.participant();
      await expect(
        f.admin.change(f.owner.id, {
          ...f.common,
          operationId: randomUUID(),
          expectedRevision: 4,
          action: 'ADMIT',
          kind: 'INTERNAL',
          programEnrollmentId: third.e.id,
        }),
      ).rejects.toThrow();
      await expect(f.admit(third.e.id, 4)).rejects.toThrow();
      expect((await f.admin.read(f.owner.id)).seats.map((s) => s.cohort)).toEqual([
        'INTERNAL',
        'INTERNAL',
      ]);
    });
    it('P1-H ALL deletion revokes/redacts the seat without recycling capacity or blocking other seats', async () => {
      const f = await capFixture();
      const p = await f.participant();
      const q = await f.participant();
      await f.admit(p.e.id, 1);
      await f.admit(q.e.id, 2);
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: p.e.id,
        actorUserId: p.u.id,
        target: { kind: 'ALL' as const },
      };
      const repo = new PrismaTrainingPersonalDataDeletionRepository(client);
      const preview = await repo.preview(input);
      expect(preview.outcome).toBe('PREVIEW');
      if (preview.outcome !== 'PREVIEW') throw new Error('missing deletion preview');
      expect(
        (await repo.delete({ ...input, revision: preview.preview.revision, now: new Date() }))
          .outcome,
      ).toBe('DELETED');
      const state = await f.admin.read(f.owner.id);
      expect(state.seats).toHaveLength(2);
      expect(state.seats.filter((s) => s.revokedAt)).toMatchObject([{ programEnrollmentId: null }]);
      const program = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.authority.serviceProgramId },
      });
      expect(
        (program.settings as { personalLearningPilot: { enrollmentIds: string[] } })
          .personalLearningPilot.enrollmentIds,
      ).toEqual([q.e.id]);
      const exported = await new PrismaTrainingPersonalDataExportRepository(client).read({
        ...input,
        programEnrollmentId: q.e.id,
        actorUserId: q.u.id,
      });
      expect(exported.outcome).toBe('FOUND');
      if (exported.outcome === 'FOUND')
        expect(exported.data.personalLearning).toMatchObject([
          { kind: 'PILOT_SEAT', cohort: 'WAVE_1' },
        ]);
    });
    it('P1-H physical Enrollment deletion redacts the seat without reducing the cumulative count', async () => {
      const f = await capFixture();
      const p = await f.participant();
      await f.admit(p.e.id, 1);
      await client.programEnrollment.delete({ where: { id: p.e.id } });
      const state = await f.admin.read(f.owner.id);
      expect(state.seats).toHaveLength(1);
      expect(state.seats[0]?.programEnrollmentId).toBeNull();
      expect(state.seats[0]?.revokedAt).not.toBeNull();
    });
    async function challengeReviewFixture() {
      const f = await fixture(false);
      const authority = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        serviceProgramId: f.enrollment.serviceProgramId,
      };
      await client.serviceProgram.update({
        where: { id: authority.serviceProgramId },
        data: {
          status: 'SUSPENDED',
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: { enabled: false, enrollmentIds: [f.enrollment.id] },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      let tick = 0;
      const repo = new PrismaReproductionChallengeReviewAdminRepository(
        client,
        authority,
        'a'.repeat(40),
        () => {},
        () => new Date(now.getTime() + ++tick),
      );
      const reference = REPRODUCTION_CHALLENGE_REVIEW_FIXTURES[0]!.reference;
      const state = await repo.read(f.owner.id, reference);
      const command = {
        operationId: randomUUID(),
        reference,
        expectedRevision: state.revision,
        materialDigest: state.materialDigest,
        reviewedCommitSha: state.reviewedCommitSha,
        evidenceKey: 'synthetic-test-review',
        action: 'APPROVE' as const,
        confirmation: 'CONFIRM_CHALLENGE_REVIEW' as const,
        checklist: {
          objective: true,
          prerequisites: true,
          syntheticFacts: true,
          learnerTask: true,
          rubricAndMission: true,
          safety: true,
        },
      };
      return { ...f, authority, repo, reference, command };
    }
    it('challenge review real JSONB: immutable review/revoke history and replay never restore execution', async () => {
      const f = await challengeReviewFixture();
      await f.repo.change(f.owner.id, f.command);
      expect((await f.repo.read(f.owner.id, f.reference)).history).toHaveLength(1);
      const state = await f.repo.read(f.owner.id, f.reference);
      await f.repo.change(f.owner.id, {
        ...f.command,
        operationId: randomUUID(),
        expectedRevision: state.revision,
        action: 'REVOKE',
        confirmation: 'CONFIRM_CHALLENGE_REVOKE',
        checklist: null,
      });
      expect(await f.repo.change(f.owner.id, f.command)).toMatchObject({
        replayed: true,
        current: { recordedDecision: 'REVOKE', executionPermission: 'NOT_GRANTED' },
      });
      expect((await f.repo.read(f.owner.id, f.reference)).history).toHaveLength(2);
      expect(
        await client.learningDefinitionApproval.count({
          where: { workspaceId: f.scope.workspaceId, groupId: f.scope.groupId },
        }),
      ).toBe(0);
      expect(
        await client.programMissionAssignment.count({
          where: { workspaceId: f.scope.workspaceId, groupId: f.scope.groupId },
        }),
      ).toBe(0);
    });
    it('challenge review real concurrency: same-revision commands append at most one fact', async () => {
      const f = await challengeReviewFixture();
      const results = await Promise.allSettled([
        f.repo.change(f.owner.id, f.command),
        f.repo.change(f.owner.id, { ...f.command, operationId: randomUUID() }),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
      expect((await f.repo.read(f.owner.id, f.reference)).history).toHaveLength(1);
    });
    it('challenge review real auth: foreign actor, live Program and disabled membership reject retries', async () => {
      const f = await challengeReviewFixture();
      for (const key of ['workspaceId', 'groupId', 'serviceProgramId'] as const) {
        const foreign = new PrismaReproductionChallengeReviewAdminRepository(
          client,
          { ...f.authority, [key]: randomUUID() },
          'a'.repeat(40),
          () => {},
        );
        await expect(foreign.read(f.owner.id, f.reference)).rejects.toThrow();
      }
      await expect(f.repo.change(f.scope.userId, f.command)).rejects.toThrow();
      await f.repo.change(f.owner.id, f.command);
      await client.serviceProgram.update({
        where: { id: f.authority.serviceProgramId },
        data: { status: 'ACTIVE' },
      });
      await expect(f.repo.change(f.owner.id, f.command)).rejects.toThrow();
      await client.serviceProgram.update({
        where: { id: f.authority.serviceProgramId },
        data: { status: 'SUSPENDED' },
      });
      await client.groupMembership.updateMany({
        where: { groupId: f.scope.groupId, userId: f.owner.id },
        data: { status: 'REVOKED', revokedAt: now },
      });
      await expect(f.repo.read(f.owner.id, f.reference)).rejects.toThrow();
    });
    it('challenge review real transaction rolls back if trusted guard is revoked after writing', async () => {
      const f = await challengeReviewFixture();
      let checks = 0;
      const repo = new PrismaReproductionChallengeReviewAdminRepository(
        client,
        f.authority,
        'a'.repeat(40),
        () => {
          if (++checks >= 4) throw new Error('synthetic guard revoked');
        },
        () => now,
      );
      await expect(repo.change(f.owner.id, f.command)).rejects.toThrow('synthetic guard revoked');
      expect((await f.repo.read(f.owner.id, f.reference)).history).toHaveLength(0);
    });
    it('production preparation pins Program and retains human approval/profile ownership and retry authorization', async () => {
      const f = await profilePreparation();
      const authority = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        serviceProgramId: f.enrollment.serviceProgramId,
      };
      const profile = new PrismaPersonalLearningPilotProfileRepository(
        client,
        () => now,
        authority,
      );
      const admin = new PrismaLearningDefinitionApprovalAdminRepository(
        client,
        () => now,
        authority,
      );
      const adminScope = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        actorUserId: f.owner.id,
      };
      const first = (await admin.list(adminScope))[0]!;
      expect(first.current).toBeNull();
      expect(
        await client.programAuditLog.count({
          where: { action: 'LEARNING_DEFINITION_APPROVAL_CHANGED' },
        }),
      ).toBe(0);
      const command = {
        operationId: randomUUID(),
        action: 'APPROVE' as const,
        confirmation: 'CONFIRM_DEFINITION_APPROVAL' as const,
        definitionKey: first.definition.reference.definitionKey,
        version: first.definition.reference.version,
        expectedRevision: first.revision,
        reviewDigest: first.reviewDigest,
        reviewedCommitSha: 'a'.repeat(40),
        reviewEvidenceKey: 'synthetic-production-review',
        reviewChecklist: {
          objective: true as const,
          prerequisites: true as const,
          concepts: true as const,
          safety: true as const,
          mistakes: true as const,
          practice: true as const,
          rubricAndMission: true as const,
        },
      };
      await admin.change(adminScope, command);
      await expect(admin.change(adminScope, command)).resolves.toMatchObject({ replayed: true });
      await expect(
        profile.initialize({ ...f.profileScope, actorUserId: f.owner.id }, f.command),
      ).rejects.toThrow();
      await profile.initialize(f.profileScope, f.command);
      expect(await client.programMemberGoal.count()).toBe(0);
      expect(await client.programMissionAssignment.count()).toBe(0);
      await client.serviceProgram.update({
        where: { id: authority.serviceProgramId },
        data: { status: 'ACTIVE' },
      });
      await expect(admin.change(adminScope, command)).rejects.toThrow();
      await expect(profile.initialize(f.profileScope, f.command)).rejects.toThrow();
    });
    it('production preparation rejects different authority, notification enablement and foreign allowlist', async () => {
      const f = await profilePreparation();
      const authority = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        serviceProgramId: f.enrollment.serviceProgramId,
      };
      for (const invalid of [
        { ...authority, workspaceId: randomUUID() },
        { ...authority, groupId: randomUUID() },
        { ...authority, serviceProgramId: randomUUID() },
      ]) {
        const repo = new PrismaPersonalLearningPilotProfileRepository(client, () => now, invalid);
        await expect(repo.initialize(f.profileScope, f.command)).rejects.toThrow();
      }
      const repo = new PrismaPersonalLearningPilotProfileRepository(client, () => now, authority);
      for (const settings of [
        {
          moduleKey: 'AI_TRAINING_V1',
          personalLearningPilot: { enabled: true, enrollmentIds: [f.enrollment.id] },
          trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
        },
        {
          moduleKey: 'AI_TRAINING_V1',
          personalLearningPilot: { enabled: false, enrollmentIds: [f.enrollment.id] },
          trainingOperations: { notificationsEnabled: true, postponedReminderEnabled: false },
        },
        {
          moduleKey: 'AI_TRAINING_V1',
          personalLearningPilot: { enabled: false, enrollmentIds: [f.enrollment.id, randomUUID()] },
          trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
        },
      ]) {
        await client.serviceProgram.update({
          where: { id: authority.serviceProgramId },
          data: { settings },
        });
        await expect(repo.initialize(f.profileScope, f.command)).rejects.toThrow();
      }
      expect(await client.trainingParticipantProfile.count()).toBe(0);
    });
    it('production preparation allows an ordinary AI Training Program on the same Service', async () => {
      const f = await profilePreparation();
      const program = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.enrollment.serviceProgramId },
      });
      await client.serviceProgram.create({
        data: {
          ...program,
          id: randomUUID(),
          displayName: 'Synthetic existing V1',
          settings: { moduleKey: 'AI_TRAINING_V1' },
          status: 'ACTIVE',
        },
      });
      const authority = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        serviceProgramId: program.id,
      };
      const admin = new PrismaLearningDefinitionApprovalAdminRepository(
        client,
        () => now,
        authority,
      );
      await expect(
        admin.list({
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          actorUserId: f.owner.id,
        }),
      ).resolves.toBeDefined();
    });
    it('production preparation still refuses another Personal Learning Program', async () => {
      const f = await profilePreparation();
      const program = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.enrollment.serviceProgramId },
      });
      await client.serviceProgram.create({
        data: {
          ...program,
          id: randomUUID(),
          displayName: 'Synthetic existing Personal Learning',
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: { enabled: false, enrollmentIds: [] },
          },
          status: 'SUSPENDED',
        },
      });
      const authority = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        serviceProgramId: program.id,
      };
      const admin = new PrismaLearningDefinitionApprovalAdminRepository(
        client,
        () => now,
        authority,
      );
      await expect(
        admin.list({
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          actorUserId: f.owner.id,
        }),
      ).rejects.toThrow();
      const profile = new PrismaPersonalLearningPilotProfileRepository(
        client,
        () => now,
        authority,
      );
      await expect(profile.initialize(f.profileScope, f.command)).rejects.toThrow();
      expect(
        await client.learningDefinitionApproval.count({
          where: { workspaceId: f.scope.workspaceId, groupId: f.scope.groupId },
        }),
      ).toBe(0);
      expect(await client.trainingParticipantProfile.count()).toBe(0);
    });
    it('Profile preparation: restore, immutable retry, no Goal or Assignment and no content', async () => {
      const f = await profilePreparation();
      expect(await f.repository.read(f.profileScope)).toEqual({ profile: null });
      const first = await f.repository.initialize(f.profileScope, f.command);
      expect(first.outcome).toBe('INITIALIZED');
      expect(await f.repository.read(f.profileScope)).toEqual({ profile: first.profile });
      expect((await f.repository.initialize(f.profileScope, f.command)).outcome).toBe(
        'ALREADY_INITIALIZED',
      );
      await expect(
        f.repository.initialize(f.profileScope, { ...f.command, dailyMinutes: 15 }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      await expect(
        f.repository.initialize(f.profileScope, { ...f.command, operationId: randomUUID() }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      const profile = await client.trainingParticipantProfile.findUniqueOrThrow({
        where: { programEnrollmentId: f.enrollment.id },
      });
      expect(profile.learningGoalKey).toBeNull();
      expect(profile.workContext).toEqual({});
      expect(profile.skillScores).toEqual({});
      expect(await client.programMemberGoal.count()).toBe(0);
      expect(await client.programMissionAssignment.count()).toBe(0);
      expect(await client.programActionEvent.count()).toBe(1);
    });
    it('Profile preparation: concurrent absence CAS creates one profile and event', async () => {
      const f = await profilePreparation();
      const results = await Promise.allSettled([
        f.repository.initialize(f.profileScope, f.command),
        f.repository.initialize(f.profileScope, { ...f.command, operationId: randomUUID() }),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(await client.trainingParticipantProfile.count()).toBe(1);
      expect(await client.programActionEvent.count()).toBe(1);
    });
    it('Profile preparation: cross scope and lost membership rejected even on replay', async () => {
      const f = await profilePreparation();
      await f.repository.initialize(f.profileScope, f.command);
      for (const key of ['workspaceId', 'groupId', 'programEnrollmentId', 'actorUserId'] as const) {
        await expect(
          f.repository.read({ ...f.profileScope, [key]: randomUUID() }),
        ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      }
      await client.groupMembership.update({
        where: { id: f.member.id },
        data: { status: 'REVOKED', revokedAt: now },
      });
      await expect(f.repository.initialize(f.profileScope, f.command)).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    });
    it('Profile preparation: active Program and expired enrollment cannot initialize', async () => {
      const f = await profilePreparation();
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: { status: 'ACTIVE' },
      });
      await expect(f.repository.initialize(f.profileScope, f.command)).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: { status: 'SUSPENDED' },
      });
      await client.programEnrollment.update({
        where: { id: f.enrollment.id },
        data: { endsAt: now },
      });
      await expect(f.repository.initialize(f.profileScope, f.command)).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
      expect(await client.trainingParticipantProfile.count()).toBe(0);
    });
    it('Profile preparation: deletion tombstone prevents recreation and replay', async () => {
      const f = await profilePreparation();
      await f.repository.initialize(f.profileScope, f.command);
      await client.trainingParticipantProfile.deleteMany({
        where: { programEnrollmentId: f.enrollment.id },
      });
      await client.programAuditLog.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          resourceType: 'PROGRAM_ENROLLMENT',
          resourceId: f.enrollment.id,
          action: 'TRAINING_PERSONAL_DATA_DELETED',
          performedByUserId: f.scope.userId,
          afterData: { kind: 'ALL' },
        },
      });
      await expect(f.repository.initialize(f.profileScope, f.command)).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
      await expect(
        f.repository.initialize(f.profileScope, { ...f.command, operationId: randomUUID() }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(await client.trainingParticipantProfile.count()).toBe(0);
    });
    it('Definition admin: human review, immutable retry, CAS, withdrawal and reapproval audit', async () => {
      const f = await fixture(false);
      const repository = new PrismaLearningDefinitionApprovalAdminRepository(client, () => now);
      const scope = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        actorUserId: f.owner.id,
      };
      const first = (await repository.list(scope))[0]!;
      expect(first.current).toBeNull();
      const command = {
        operationId: randomUUID(),
        action: 'APPROVE' as const,
        confirmation: 'CONFIRM_DEFINITION_APPROVAL' as const,
        definitionKey: first.definition.reference.definitionKey,
        version: first.definition.reference.version,
        expectedRevision: first.revision,
        reviewDigest: first.reviewDigest,
        reviewedCommitSha: 'a'.repeat(40),
        reviewEvidenceKey: 'synthetic-review',
        reviewChecklist: {
          objective: true as const,
          prerequisites: true as const,
          concepts: true as const,
          safety: true as const,
          mistakes: true as const,
          practice: true as const,
          rubricAndMission: true as const,
        },
      };
      await expect(
        repository.change(scope, { ...command, reviewDigest: 'b'.repeat(64) }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      await expect(
        repository.change(scope, { ...command, version: 'UNKNOWN' }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      const receipt = await repository.change(scope, command);
      expect(receipt.stateAtOperation).toMatchObject({
        approvalStatus: 'APPROVED',
        approvedAt: now.toISOString(),
        approvedByUserId: f.owner.id,
      });
      expect((await repository.change(scope, command)).replayed).toBe(true);
      await expect(
        repository.change(scope, { ...command, reviewEvidenceKey: 'different' }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      await expect(
        repository.change(scope, { ...command, operationId: randomUUID() }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      const current = (await repository.list(scope))[0]!;
      const { reviewChecklist, ...fields } = command;
      expect(reviewChecklist.safety).toBe(true);
      await repository.change(scope, {
        ...fields,
        operationId: randomUUID(),
        action: 'DEPRECATE',
        confirmation: 'CONFIRM_DEFINITION_WITHDRAWAL',
        expectedRevision: current.revision,
      });
      const withdrawn = (await repository.list(scope))[0]!;
      expect(withdrawn.current).toMatchObject({
        approvalStatus: 'DEPRECATED',
        approvedAt: now.toISOString(),
        approvedByUserId: f.owner.id,
      });
      // A replay returns the historical receipt, never restores the current approval.
      expect((await repository.change(scope, command)).replayed).toBe(true);
      expect((await repository.list(scope))[0]!.current?.approvalStatus).toBe('DEPRECATED');
      await repository.change(scope, {
        ...command,
        operationId: randomUUID(),
        expectedRevision: withdrawn.revision,
      });
      const renewed = (await repository.list(scope))[0]!;
      expect(renewed.revision).not.toBe(current.revision); // identical millisecond/state is not an ABA match
      expect(
        await client.programAuditLog.count({
          where: {
            workspaceId: scope.workspaceId,
            groupId: scope.groupId,
            action: 'LEARNING_DEFINITION_APPROVAL_CHANGED',
          },
        }),
      ).toBe(3);
      await expect(
        repository.list({ ...scope, actorUserId: f.scope.userId }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(repository.list({ ...scope, workspaceId: randomUUID() })).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      await expect(repository.list({ ...scope, groupId: randomUUID() })).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      await client.groupMembership.updateMany({
        where: { workspaceId: scope.workspaceId, groupId: scope.groupId, userId: f.owner.id },
        data: { status: 'REVOKED', revokedAt: now },
      });
      await expect(repository.change(scope, command)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
    it('Definition admin: automatic provenance rejects new stale code but replays across deployments', async () => {
      const f = await fixture(false);
      const repository = new PrismaLearningDefinitionApprovalAdminRepository(client, () => now);
      const scope = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        actorUserId: f.owner.id,
      };
      const first = (await repository.list(scope))[0]!;
      const operationId = randomUUID();
      const command = {
        operationId,
        action: 'APPROVE' as const,
        confirmation: 'CONFIRM_DEFINITION_APPROVAL' as const,
        definitionKey: first.definition.reference.definitionKey,
        version: first.definition.reference.version,
        expectedRevision: first.revision,
        reviewDigest: first.reviewDigest,
        reviewedCommitSha: 'a'.repeat(40),
        provenanceMode: 'SERVER_V1' as const,
        reviewEvidenceKey: `definition-review:${operationId}`,
        reviewChecklist: {
          objective: true as const,
          prerequisites: true as const,
          concepts: true as const,
          safety: true as const,
          mistakes: true as const,
          practice: true as const,
          rubricAndMission: true as const,
        },
      };
      for (const sha of [undefined, null, '', 'invalid'])
        await expect(repository.change(scope, command, sha)).rejects.toMatchObject({
          code: 'CONFIGURATION_ERROR',
        });
      await expect(repository.change(scope, command, 'b'.repeat(40))).rejects.toMatchObject({
        code: 'CONFLICT',
      });
      expect((await repository.list(scope))[0]!.current).toBeNull();
      await expect(
        repository.change(
          scope,
          { ...command, reviewDigest: 'f'.repeat(64) },
          command.reviewedCommitSha,
        ),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      const broken = client.$extends({
        query: {
          programAuditLog: {
            create() {
              throw new Error('synthetic audit unavailable');
            },
          },
        },
      }) as unknown as PrismaClient;
      await expect(
        new PrismaLearningDefinitionApprovalAdminRepository(broken, () => now).change(
          scope,
          command,
          command.reviewedCommitSha,
        ),
      ).rejects.toThrow('synthetic audit unavailable');
      expect((await repository.list(scope))[0]!.current).toBeNull();
      expect(await client.programAuditLog.count({ where: { id: operationId } })).toBe(0);
      const receipt = await repository.change(scope, command, command.reviewedCommitSha);
      expect(receipt.replayed).toBe(false);
      expect((await repository.change(scope, command, 'b'.repeat(40))).replayed).toBe(true);
      expect((await repository.change(scope, command, null)).replayed).toBe(true);
      await expect(
        repository.change(scope, { ...command, reviewedCommitSha: 'b'.repeat(40) }, 'b'.repeat(40)),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      await expect(
        repository.change({ ...scope, groupId: randomUUID() }, command, command.reviewedCommitSha),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
      const audit = await client.programAuditLog.findUniqueOrThrow({ where: { id: operationId } });
      expect(audit.afterData).toMatchObject({
        provenanceMode: 'SERVER_V1',
        reviewedCommitSha: command.reviewedCommitSha,
        reviewEvidenceKey: `definition-review:${operationId}`,
        reviewDigest: first.reviewDigest,
        expectedRevision: first.revision,
      });
      expect(audit.performedByUserId).toBe(f.owner.id);
      expect(await client.programAuditLog.count({ where: { id: operationId } })).toBe(1);
      await client.groupMembership.updateMany({
        where: { workspaceId: scope.workspaceId, groupId: scope.groupId, userId: f.owner.id },
        data: { status: 'REVOKED', revokedAt: now },
      });
      await expect(
        repository.change(scope, command, command.reviewedCommitSha),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
    it('Definition admin: concurrent first approvals create only one state/audit', async () => {
      const f = await fixture(false);
      const repository = new PrismaLearningDefinitionApprovalAdminRepository(client, () => now);
      const scope = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        actorUserId: f.owner.id,
      };
      const first = (await repository.list(scope))[0]!;
      const command = {
        action: 'APPROVE' as const,
        confirmation: 'CONFIRM_DEFINITION_APPROVAL' as const,
        definitionKey: first.definition.reference.definitionKey,
        version: first.definition.reference.version,
        expectedRevision: first.revision,
        reviewDigest: first.reviewDigest,
        reviewedCommitSha: 'a'.repeat(40),
        reviewEvidenceKey: 'synthetic-review',
        reviewChecklist: {
          objective: true as const,
          prerequisites: true as const,
          concepts: true as const,
          safety: true as const,
          mistakes: true as const,
          practice: true as const,
          rubricAndMission: true as const,
        },
      };
      const results = await Promise.allSettled([
        repository.change(scope, { ...command, operationId: randomUUID() }),
        repository.change(scope, { ...command, operationId: randomUUID() }),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(
        await client.programAuditLog.count({
          where: {
            workspaceId: scope.workspaceId,
            groupId: scope.groupId,
            action: 'LEARNING_DEFINITION_APPROVAL_CHANGED',
          },
        }),
      ).toBe(1);
    });
    async function routerFixture() {
      const f = await fixture();
      const plan = await f.plan();
      await f.repo.savePlan({ ...f.actor, plan, expectedRevision: 0, idempotencyKey: 'plan' });
      await f.repo.confirmPlan({
        ...f.actor,
        planId: plan.planId,
        expectedRevision: 1,
        idempotencyKey: 'plan-confirm',
      });
      const program = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.enrollment.serviceProgramId },
      });
      await client.programTemplateVersion.update({
        where: { id: program.programTemplateVersionId },
        data: {
          definition: JSON.parse(
            JSON.stringify(createAiTrainingV1Definition()),
          ) as Prisma.InputJsonValue,
        },
      });
      await client.trainingParticipantProfile.create({
        data: { ...f.scope, role: 'OTHER', aiLevel: 'BEGINNER', updatedByUserId: f.scope.userId },
      });
      const bridge = new PrismaPersonalLearningRouterBridge(client, () => now);
      const request = {
        ...f.actor,
        planId: plan.planId,
        expectedRevision: 1,
        idempotencyKey: 'bridge-1',
      };
      await client.programEnrollment.update({
        where: { id: f.enrollment.id },
        data: {
          startsAt: new Date(Math.min(Date.now(), now.getTime()) - 86400000),
          endsAt: new Date(Math.max(Date.now(), now.getTime()) + 86400000),
        },
      });
      // Persist the exact existing Assessment handler format without invoking its paid Provider.
      async function assessed(assignmentId: string, result: 'PASS' | 'REVIEW' = 'PASS') {
        const assignment = await client.programMissionAssignment.findUniqueOrThrow({
          where: { id: assignmentId },
        });
        const quality = getAiTrainingMissionQuality(
          assignment.missionDefinitionKey === 'PROMPT_BASIC' ? 'PROMPT_BASIC' : 'PROMPT_CONDITION',
        )!;
        const evaluation = {
          result,
          understanding: 80,
          skills: {
            promptStructure: result === 'REVIEW' ? 40 : 80,
            contextSetting: 80,
            constraintSetting: 80,
          },
          evaluatedSkillKeys: quality.skillKeys,
          evaluationRuleVersion: AI_TRAINING_SKILL_RULE_VERSION,
        };
        const submission = await new PrismaTrainingAnswerRepository(client).submit({
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          actorUserId: f.scope.userId,
          missionAssignmentId: assignmentId,
          answer: 'Synthetic learner practice',
          idempotencyKey: `submission-${assignmentId}`,
          occurredAt: now,
        });
        if (submission.outcome !== 'SUBMITTED')
          throw new Error('existing answer runtime rejected bridge');
        const started = await client.programMissionAssignment.findUniqueOrThrow({
          where: { id: assignmentId },
        });
        expect(started.status).toBe('STARTED');
        expect(started.startedAt).toEqual(now);
        const answer = await client.trainingMissionAnswer.update({
          where: { id: submission.answer.id },
          data: { evaluationStatus: 'READY', evaluation, evaluatedAt: now },
        });
        await client.programActionEvent.create({
          data: {
            workspaceId: f.scope.workspaceId,
            groupId: f.scope.groupId,
            programEnrollmentId: f.enrollment.id,
            missionAssignmentId: assignmentId,
            actorUserId: f.scope.userId,
            eventType: 'ANSWER_EVALUATED',
            sourceResourceType: 'TRAINING_MISSION_ANSWER',
            sourceResourceId: answer.id,
            idempotencyKey: `training-evaluation:${answer.id}:evaluated`,
            metadata: evaluation,
            occurredAt: now,
          },
        });
        await client.programMissionAssignment.update({
          where: { id: assignmentId },
          data:
            result === 'PASS'
              ? { status: 'COMPLETED', startedAt: now, completedAt: now }
              : { status: 'SKIPPED', skippedAt: now },
        });
        return answer;
      }
      return { ...f, plan, bridge, request, assessed };
    }
    it('internal owner completes the existing saved three-Definition path without entering legacy V1', async () => {
      const f = await routerFixture();
      await client.groupMembership.update({
        where: { id: f.member.id },
        data: { serviceRole: 'SERVICE_OWNER' },
      });
      // Existing role alone grants no learner access, even through the bare persistence port.
      await expect(f.repo.read(f.actor)).rejects.toThrow();
      const authority = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        serviceProgramId: f.enrollment.serviceProgramId,
      };
      await client.serviceProgram.update({
        where: { id: authority.serviceProgramId },
        data: {
          status: 'SUSPENDED',
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: { enabled: false, enrollmentIds: [] },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      const seats = new PrismaPersonalLearningParticipantAdminRepository(client, authority);
      const common = {
        operationId: randomUUID(),
        confirmation: 'CONFIRM_PILOT_PARTICIPANT_OPERATION' as const,
        reviewEvidenceKey: 'synthetic-owner-test',
      };
      await seats.change(f.scope.userId, {
        ...common,
        action: 'CONFIGURE',
        expectedRevision: 0,
        externalParticipantCap: 100,
        internalParticipantCap: 1,
        currentWave: 0,
      });
      await expect(
        seats.change(f.scope.userId, {
          ...common,
          operationId: randomUUID(),
          action: 'ADMIT',
          expectedRevision: 1,
          programEnrollmentId: f.enrollment.id,
          kind: 'EXTERNAL',
        }),
      ).rejects.toThrow();
      await seats.change(f.scope.userId, {
        ...common,
        operationId: randomUUID(),
        action: 'ADMIT',
        expectedRevision: 1,
        programEnrollmentId: f.enrollment.id,
        kind: 'INTERNAL',
      });
      const p = await client.serviceProgram.findUniqueOrThrow({
        where: { id: authority.serviceProgramId },
      });
      const settings = p.settings as Prisma.JsonObject;
      await client.serviceProgram.update({
        where: { id: p.id },
        data: {
          status: 'ACTIVE',
          settings: {
            ...settings,
            personalLearningPilot: {
              ...(settings.personalLearningPilot as Prisma.JsonObject),
              enabled: true,
            },
          },
        },
      });
      const pilot = new PrismaPersonalLearningPilotRepository(client, () => now);
      const router = new PrismaPersonalLearningPilotRouter(client, () => now);
      expect((await pilot.read(f.actor)).plans[0]?.plan.status).toBe('CONFIRMED');
      await expect(pilot.read({ ...f.actor, actorUserId: f.owner.id })).rejects.toThrow();
      await expect(
        pilot.read({ ...f.actor, scope: { ...f.scope, workspaceId: randomUUID() } }),
      ).rejects.toThrow();
      for (const [index, definition] of AI_TRAINING_LEARNING_DEFINITION_FIXTURES.entries()) {
        const receipt = await router.bridge({ ...f.request, idempotencyKey: `owner-${index}` });
        expect(receipt.result.definition).toEqual(definition.reference);
        await f.assessed(receipt.assignmentId!);
      }
      expect(
        (await router.bridge({ ...f.request, idempotencyKey: 'owner-completed' })).result.status,
      ).toBe('PLAN_COMPLETED');
      expect(
        await new PrismaAiTrainingRuntimeStateRepository(client).findState({
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          actorUserId: f.scope.userId,
          now,
        }),
      ).toBeNull();
      await client.personalLearningPilotSeat.updateMany({
        where: authority,
        data: { revokedAt: new Date() },
      });
      await expect(pilot.read(f.actor)).rejects.toThrow();
      // Privacy is independent of current learning access: revoked seat + stopped program.
      await client.serviceProgram.update({
        where: { id: authority.serviceProgramId },
        data: {
          status: 'SUSPENDED',
          settings: {
            ...settings,
            personalLearningPilot: {
              ...(settings.personalLearningPilot as Prisma.JsonObject),
              enabled: false,
            },
          },
        },
      });
      const privacyScope = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.scope.userId,
      };
      const exporter = new PrismaTrainingPersonalDataExportRepository(client);
      const deletion = new PrismaTrainingPersonalDataDeletionRepository(client);
      expect((await exporter.read(privacyScope)).outcome).toBe('FOUND');
      for (const foreign of [
        { actorUserId: f.owner.id },
        { workspaceId: randomUUID() },
        { groupId: randomUUID() },
        { programEnrollmentId: randomUUID() },
      ]) {
        expect(await exporter.read({ ...privacyScope, ...foreign })).toEqual({
          outcome: 'NOT_FOUND',
        });
        expect(
          await deletion.preview({ ...privacyScope, ...foreign, target: { kind: 'ALL' } }),
        ).toEqual({ outcome: 'NOT_FOUND' });
      }
      // Management role or EXTERNAL history alone cannot authorize own learning-data access.
      await client.personalLearningPilotSeat.updateMany({
        where: authority,
        data: { kind: 'EXTERNAL', cohort: 'WAVE_1' },
      });
      expect(await exporter.read(privacyScope)).toEqual({ outcome: 'NOT_FOUND' });
      expect(await deletion.preview({ ...privacyScope, target: { kind: 'ALL' } })).toEqual({
        outcome: 'NOT_FOUND',
      });
      await client.personalLearningPilotSeat.updateMany({
        where: authority,
        data: { kind: 'INTERNAL', cohort: 'INTERNAL' },
      });
      const ownAnswer = await client.trainingMissionAnswer.findFirstOrThrow({
        where: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          userId: f.scope.userId,
        },
      });
      const single = {
        ...privacyScope,
        target: { kind: 'ANSWER' as const, answerId: ownAnswer.id },
      };
      const answerPreview = await deletion.preview(single);
      if (answerPreview.outcome !== 'PREVIEW') throw new Error('owner answer preview expected');
      expect(
        (await deletion.delete({ ...single, revision: answerPreview.preview.revision, now }))
          .outcome,
      ).toBe('DELETED');
      const all = { ...privacyScope, target: { kind: 'ALL' as const } };
      const allPreview = await deletion.preview(all);
      if (allPreview.outcome !== 'PREVIEW') throw new Error('owner ALL preview expected');
      const deleteRequest = { ...all, revision: allPreview.preview.revision, now };
      expect((await deletion.delete(deleteRequest)).outcome).toBe('DELETED');
      expect((await deletion.delete(deleteRequest)).outcome).toBe('ALREADY_DELETED');
      expect((await exporter.read(privacyScope)).outcome).toBe('FOUND');
      const deletedSeat = await client.personalLearningPilotSeat.findFirstOrThrow({
        where: authority,
      });
      expect(deletedSeat.programEnrollmentId).toBeNull();
      expect(deletedSeat.revokedAt).toBeInstanceOf(Date);
      await expect(pilot.read(f.actor)).rejects.toThrow();
      expect(
        await client.groupMembership.findUniqueOrThrow({ where: { id: f.member.id } }),
      ).toMatchObject({ serviceRole: 'SERVICE_OWNER' });
      expect(
        await client.programEnrollment.findUniqueOrThrow({ where: { id: f.enrollment.id } }),
      ).toMatchObject({ status: 'ACTIVE' });
    });
    async function practiceFixture() {
      const f = await routerFixture();
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: { enabled: true, enrollmentIds: [f.enrollment.id] },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      const selected = await f.bridge.bridge(f.request);
      const practice = new PrismaGuidedPracticeRepository(client, () => now);
      const assignmentId = selected.assignmentId!;
      const start = () =>
        practice.recordPractice(f.actor, assignmentId, {
          action: 'START',
          supportLevel: 'INDEPENDENT',
        });
      const interact = async () => {
        await practice.recordPractice(f.actor, assignmentId, {
          action: 'INTERACT',
          interaction: 'SELF_PROMPTED',
        });
        await practice.recordPractice(f.actor, assignmentId, {
          action: 'INTERACT',
          interaction: 'SELF_EVALUATED',
        });
      };
      const complete = () =>
        practice.recordPractice(f.actor, assignmentId, {
          action: 'COMPLETE',
          learnerConfirmedCompletion: true,
          usefulResult: true,
        });
      return { ...f, practice, assignmentId, start, interact, complete };
    }
    it('keeps practice, pending assessment and resume on the confirmed version after a new draft', async () => {
      const f = await practiceFixture();
      await f.start();
      const submission = await new PrismaTrainingAnswerRepository(client).submit({
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.scope.userId,
        missionAssignmentId: f.assignmentId,
        answer: 'Synthetic pending practice',
        idempotencyKey: randomUUID(),
        occurredAt: now,
      });
      if (submission.outcome !== 'SUBMITTED') throw new Error('synthetic submission failed');
      await f.repo.savePlan({
        ...f.actor,
        plan: {
          ...f.plan,
          revision: 2,
          previousRevision: { planId: f.plan.planId, revision: 1 },
          revisionReason: 'LEARNER_REQUEST',
        },
        expectedRevision: 1,
        idempotencyKey: 'pending-proposal',
      });
      const pilot = new PrismaPersonalLearningPilotRepository(client, () => now);
      const state = await pilot.read(f.actor);
      expect(state.plans.find((row) => row.isCurrent)?.plan.revision).toBe(1);
      expect(state.plans.find((row) => row.isLatestProposal)?.plan.revision).toBe(2);
      expect(
        await pilot.currentAssignment({ ...f.actor, planId: f.plan.planId, revision: 1 }),
      ).toMatchObject({
        id: f.assignmentId,
        status: 'STARTED',
        submission: { answerId: submission.answer.id },
      });
      await new PrismaPersonalLearningAssessmentGate(client, () => now).authorizeAssessment(
        f.actor,
        f.assignmentId,
        submission.answer.id,
      );
      await f.interact();
      expect(
        (await f.bridge.bridge({ ...f.request, idempotencyKey: 'while-proposed' })).result.reason,
      ).toBe('ASSESSMENT_MISSING');
      await expect(
        f.repo.confirmPlan({
          ...f.actor,
          planId: f.plan.planId,
          expectedRevision: 2,
          idempotencyKey: 'cannot-switch',
        }),
      ).rejects.toThrow('personal learning operation conflict');
      expect((await pilot.read(f.actor)).plans.map((row) => row.plan.status)).toEqual([
        'CONFIRMED',
        'DRAFT',
      ]);
      expect(
        (
          await client.trainingMissionAnswer.findUniqueOrThrow({
            where: { id: submission.answer.id },
          })
        ).evaluationStatus,
      ).toBe('PENDING');
    });
    it('does not bypass unfinished work when old data has already superseded the confirmed plan', async () => {
      const f = await practiceFixture();
      await f.repo.savePlan({
        ...f.actor,
        plan: {
          ...f.plan,
          revision: 2,
          previousRevision: { planId: f.plan.planId, revision: 1 },
          revisionReason: 'LEARNER_REQUEST',
        },
        expectedRevision: 1,
        idempotencyKey: 'legacy-proposal',
      });
      // Synthetic reproduction of the old writer, not an authorized production repair.
      await client.personalLearningPlanRevision.update({
        where: { planId_revision: { planId: f.plan.planId, revision: 1 } },
        data: { status: 'SUPERSEDED' },
      });
      await expect(
        f.repo.confirmPlan({
          ...f.actor,
          planId: f.plan.planId,
          expectedRevision: 2,
          idempotencyKey: 'legacy-switch',
        }),
      ).rejects.toThrow('personal learning operation conflict');
      expect(
        (await client.programMissionAssignment.findUniqueOrThrow({ where: { id: f.assignmentId } }))
          .status,
      ).toBe('PRESENTED');
      expect((await f.repo.read(f.actor)).plans.map((row) => row.plan.status)).toEqual([
        'SUPERSEDED',
        'DRAFT',
      ]);
    });
    it('switches only after the old assignment is completed and preserves its evidence', async () => {
      const f = await practiceFixture();
      await f.start();
      await f.repo.savePlan({
        ...f.actor,
        plan: {
          ...f.plan,
          revision: 2,
          previousRevision: { planId: f.plan.planId, revision: 1 },
          revisionReason: 'LEARNER_REQUEST',
        },
        expectedRevision: 1,
        idempotencyKey: 'proposal',
      });
      await f.interact();
      const answer = await f.assessed(f.assignmentId);
      await f.complete();
      await f.repo.confirmPlan({
        ...f.actor,
        planId: f.plan.planId,
        expectedRevision: 2,
        idempotencyKey: 'switch',
      });
      expect(
        (await f.repo.read(f.actor)).plans.map((row) => ({
          status: row.plan.status,
          current: row.isCurrent,
        })),
      ).toEqual([
        { status: 'SUPERSEDED', current: false },
        { status: 'CONFIRMED', current: true },
      ]);
      expect(
        (await client.trainingMissionAnswer.findUniqueOrThrow({ where: { id: answer.id } }))
          .evaluationStatus,
      ).toBe('READY');
      expect((await f.practice.readPractice(f.actor, f.assignmentId)).completed).toBe(true);
      expect(
        (await client.programEnrollment.findUniqueOrThrow({ where: { id: f.enrollment.id } }))
          .status,
      ).toBe('ACTIVE');
    });
    it('serializes plan confirmation against presenting work without stranding an old-version assignment', async () => {
      const f = await routerFixture();
      await f.repo.savePlan({
        ...f.actor,
        plan: {
          ...f.plan,
          revision: 2,
          previousRevision: { planId: f.plan.planId, revision: 1 },
          revisionReason: 'LEARNER_REQUEST',
        },
        expectedRevision: 1,
        idempotencyKey: 'racing-proposal',
      });
      const outcomes = await Promise.allSettled([
        f.repo.confirmPlan({
          ...f.actor,
          planId: f.plan.planId,
          expectedRevision: 2,
          idempotencyKey: 'racing-confirm',
        }),
        f.bridge.bridge(f.request),
      ]);
      expect(outcomes.some((outcome) => outcome.status === 'fulfilled')).toBe(true);
      const current = (await f.repo.read(f.actor)).plans.find((row) => row.isCurrent)!.plan;
      const unfinished = await client.programMissionAssignment.findMany({
        where: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          status: { in: ['PRESENTED', 'STARTED'] },
        },
      });
      for (const assignment of unfinished) {
        expect(assignment.displaySnapshot).toMatchObject({
          personalLearning: { planRevision: current.revision },
        });
      }
      if (current.revision === 2) expect(unfinished).toHaveLength(0);
    });
    async function admissionFixture() {
      const f = await practiceFixture();
      const submitted = await new PrismaTrainingAnswerRepository(client).submit({
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.scope.userId,
        missionAssignmentId: f.assignmentId,
        answer: 'Synthetic admission answer',
        idempotencyKey: randomUUID(),
        occurredAt: now,
      });
      if (submitted.outcome !== 'SUBMITTED') throw new Error('synthetic submission failed');
      const answer = await client.trainingMissionAnswer.findFirstOrThrow({
        where: { missionAssignmentId: f.assignmentId },
      });
      const policy = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        serviceProgramId: f.enrollment.serviceProgramId,
        dailyAttemptLimit: 2,
        maxConcurrent: 1,
        model: 'synthetic',
        maxRequestBytes: 10000,
        maxOutputTokens: 100,
        dailyCostLimitUsdMicros: 100000,
      };
      const pricingRegistry = [
        {
          provider: 'openai',
          model: 'synthetic',
          effectiveFrom: '2026-01-01T00:00:00Z',
          inputPriceMicrosPerMillion: 2_000_000,
          outputPriceMicrosPerMillion: 8_000_000,
          cachedInputPriceMicrosPerMillion: 200_000,
          currency: 'USD' as const,
          pricingVersion: 'synthetic-v1',
        },
      ];
      const repo = new PrismaPersonalLearningCallAdmission(client, () => now);
      const job = () =>
        client.job.create({
          data: {
            environment: 'STAGING',
            workspaceId: f.scope.workspaceId,
            jobType: 'TRAINING_ANSWER_EVALUATE',
            payloadReference: `training-evaluation:${f.scope.groupId}:${f.enrollment.id}:${answer.id}:${f.scope.userId}`,
            idempotencyKey: randomUUID(),
            correlationId: randomUUID(),
            requestedBy: f.scope.userId,
            status: 'LEASED',
            attemptCount: 1,
            leaseOwner: 'synthetic-worker',
            leaseExpiresAt: new Date(Date.now() + 600000),
          },
        });
      const request = async () => ({
        actor: f.actor,
        assignmentId: f.assignmentId,
        answerId: answer.id,
        jobId: (await job()).id,
        attemptCount: 1,
        environment: 'STAGING' as const,
        provider: 'openai',
        model: 'synthetic',
        policy,
        pricingRegistry,
      });
      return { ...f, answer, policy, repo, request };
    }
    it('call admission counts failures, rejects replay and enforces daily limits without body storage', async () => {
      const f = await admissionFixture();
      const request = await f.request();
      const first = await f.repo.admit(request);
      await expect(f.repo.admit(request)).rejects.toThrow();
      await f.repo.settle(first);
      const second = await f.repo.admit(await f.request());
      await f.repo.settle(second);
      await expect(f.repo.admit(await f.request())).rejects.toThrow();
      const rows = await client.personalLearningCallAdmission.findMany();
      expect(rows).toHaveLength(2);
      expect(
        rows.some((row) =>
          Object.values(row).some(
            (value) => typeof value === 'string' && value.includes('Synthetic admission answer'),
          ),
        ),
      ).toBe(false);
      expect(rows[0]).not.toHaveProperty('userId');
      await client.trainingMissionAnswer.delete({ where: { id: f.answer.id } });
      expect(await client.personalLearningCallAdmission.count()).toBe(2);
    });
    it('reserves a conservative daily USD budget and fails closed on legacy unpriced rows', async () => {
      const f = await admissionFixture();
      const policy = {
        ...f.policy,
        maxConcurrent: 2,
        dailyCostLimitUsdMicros: 30_000,
      };
      const requests = await Promise.all([f.request(), f.request()]);
      const results = await Promise.allSettled(
        requests.map((request) => f.repo.admit({ ...request, policy })),
      );
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      expect(await client.personalLearningCallAdmission.findFirstOrThrow()).toMatchObject({
        reservedCostUsdMicros: 20_800n,
        pricingVersion: 'synthetic-v1',
      });

      await client.personalLearningCallAdmission.deleteMany();
      await client.personalLearningCallAdmission.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          serviceProgramId: f.enrollment.serviceProgramId,
          operationHash: 'a'.repeat(64),
          admittedAt: now,
        },
      });
      await expect(f.repo.admit(await f.request())).rejects.toThrow();
    });
    it('P1-H Production admission requires a live seat, accepts admitted participant and denies revocation', async () => {
      const f = await admissionFixture();
      const request = { ...(await f.request()), environment: 'PRODUCTION' as const };
      await client.job.update({
        where: { id: request.jobId },
        data: { environment: 'PRODUCTION' },
      });
      await expect(f.repo.admit(request)).rejects.toThrow();
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: {
              enabled: true,
              enrollmentIds: [f.enrollment.id],
              participantControl: {
                version: 'PILOT_PARTICIPANT_CAP_V1',
                revision: 1,
                externalParticipantCap: 100,
                internalParticipantCap: 0,
                currentWave: 1,
                currentWaveCap: 5,
              },
            },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      await expect(f.repo.admit(request)).rejects.toThrow();
      const seat = await client.personalLearningPilotSeat.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          serviceProgramId: f.enrollment.serviceProgramId,
          participantHash: pilotParticipantHash(f.enrollment.serviceProgramId, f.scope.userId),
          programEnrollmentId: f.enrollment.id,
          kind: 'EXTERNAL',
          cohort: 'WAVE_1',
          seatNumber: 1,
        },
      });
      const permit = await f.repo.admit(request);
      await f.repo.settle(permit);
      await client.personalLearningPilotSeat.update({
        where: { id: seat.id },
        data: { revokedAt: new Date() },
      });
      await expect(f.repo.admit({ ...request, jobId: randomUUID() })).rejects.toThrow();
      expect(await client.personalLearningCallAdmission.count()).toBe(1);
    });
    it('parallel workers never admit more than one open call; unknown slots survive midnight', async () => {
      const f = await admissionFixture();
      const requests = await Promise.all([f.request(), f.request()]);
      const results = await Promise.allSettled(requests.map((r) => f.repo.admit(r)));
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const permit = await client.personalLearningCallAdmission.findFirstOrThrow();
      await client.personalLearningCallAdmission.update({
        where: { id: permit.id },
        data: { admittedAt: new Date(Date.now() - 86400000) },
      });
      await expect(f.repo.admit(await f.request())).rejects.toThrow();
      await f.repo.settle(permit);
      await expect(f.repo.admit(await f.request())).resolves.toBeTruthy();
    });
    it('admission revalidates actor, configured Program, live job lease and approval', async () => {
      const f = await admissionFixture();
      const request = await f.request();
      for (const change of [
        { actor: { ...f.actor, actorUserId: f.owner.id } },
        { actor: { ...f.actor, scope: { ...f.scope, programEnrollmentId: randomUUID() } } },
        { policy: { ...f.policy, workspaceId: randomUUID() } },
        { policy: { ...f.policy, serviceProgramId: randomUUID() } },
        { model: 'different' },
        { attemptCount: 2 },
        { environment: 'PRODUCTION' as const },
      ])
        await expect(f.repo.admit({ ...request, ...change })).rejects.toThrow();
      await client.job.update({
        where: { id: request.jobId },
        data: { leaseExpiresAt: new Date(0) },
      });
      await expect(f.repo.admit(request)).rejects.toThrow();
      const fresh = await f.request();
      await client.learningDefinitionApproval.updateMany({
        where: { workspaceId: f.scope.workspaceId },
        data: { approvalStatus: 'DEPRECATED' },
      });
      await expect(f.repo.admit(fresh)).rejects.toThrow();
      expect(await client.personalLearningCallAdmission.count()).toBe(0);
    });
    it('the Program cap is shared across different learners and enrollment locks', async () => {
      const f = await admissionFixture();
      const user = await client.user.create({ data: { displayName: 'Synthetic second learner' } });
      const member = await client.groupMembership.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          userId: user.id,
          serviceRole: 'PARTICIPANT',
          status: 'ACTIVE',
          consentedAt: now,
        },
      });
      const enrollment = await client.programEnrollment.create({
        data: {
          ...(await client.programEnrollment.findUniqueOrThrow({ where: { id: f.enrollment.id } })),
          id: randomUUID(),
          groupMembershipId: member.id,
          goalSnapshot: {},
          offeringSnapshot: {},
        },
      });
      const scope = {
        ...f.scope,
        programEnrollmentId: enrollment.id,
        groupMembershipId: member.id,
        userId: user.id,
      };
      const originalGoal = await client.programMemberGoal.findFirstOrThrow({
        where: { programEnrollmentId: f.enrollment.id, status: 'ACTIVE' },
      });
      const goal = await client.programMemberGoal.create({
        data: {
          ...originalGoal,
          id: randomUUID(),
          programEnrollmentId: enrollment.id,
          groupMembershipId: member.id,
          createdByUserId: user.id,
          updatedByUserId: user.id,
        },
      });
      const confirmation = await client.personalLearningGoalConfirmation.findUniqueOrThrow({
        where: { programMemberGoalId: originalGoal.id },
      });
      await client.personalLearningGoalConfirmation.create({
        data: { ...confirmation, ...scope, programMemberGoalId: goal.id },
      });
      const originalPlan = await client.personalLearningPlanRevision.findUniqueOrThrow({
        where: { planId_revision: { planId: f.plan.planId, revision: 1 } },
      });
      const plan = await client.personalLearningPlanRevision.create({
        data: {
          ...originalPlan,
          ...scope,
          planId: randomUUID(),
          programMemberGoalId: goal.id,
          steps: originalPlan.steps as Prisma.InputJsonValue,
        },
      });
      const originalAssignment = await client.programMissionAssignment.findUniqueOrThrow({
        where: { id: f.assignmentId },
      });
      const display = originalAssignment.displaySnapshot as Prisma.JsonObject;
      const assignment = await client.programMissionAssignment.create({
        data: {
          ...originalAssignment,
          id: randomUUID(),
          programEnrollmentId: enrollment.id,
          targetResourceId: plan.planId,
          displaySnapshot: {
            ...display,
            personalLearning: {
              ...(display.personalLearning as Prisma.JsonObject),
              planId: plan.planId,
            },
          },
        },
      });
      const answer = await client.trainingMissionAnswer.create({
        data: {
          workspaceId: scope.workspaceId,
          groupId: scope.groupId,
          programEnrollmentId: enrollment.id,
          missionAssignmentId: assignment.id,
          userId: user.id,
          answer: 'Synthetic second answer',
        },
      });
      await client.serviceProgram.update({
        where: { id: f.policy.serviceProgramId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: {
              enabled: true,
              enrollmentIds: [f.enrollment.id, enrollment.id],
            },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      const job = await client.job.create({
        data: {
          environment: 'STAGING',
          workspaceId: scope.workspaceId,
          jobType: 'TRAINING_ANSWER_EVALUATE',
          payloadReference: `training-evaluation:${scope.groupId}:${enrollment.id}:${answer.id}:${user.id}`,
          idempotencyKey: randomUUID(),
          correlationId: randomUUID(),
          requestedBy: user.id,
          status: 'LEASED',
          attemptCount: 1,
          leaseOwner: 'second-worker',
          leaseExpiresAt: new Date(Date.now() + 600000),
        },
      });
      const first = await f.request();
      const second = {
        ...first,
        actor: { scope, actorUserId: user.id },
        assignmentId: assignment.id,
        answerId: answer.id,
        jobId: job.id,
      };
      const results = await Promise.allSettled([f.repo.admit(first), f.repo.admit(second)]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(await client.personalLearningCallAdmission.count()).toBe(1);
    });
    it('practice requires learner interaction, confirmation and a matching Assessment, then records First Success once', async () => {
      const f = await practiceFixture();
      await expect(f.complete()).rejects.toThrow();
      await f.start();
      await expect(f.complete()).rejects.toThrow();
      await f.interact();
      await expect(f.complete()).rejects.toThrow();
      const answer = await f.assessed(f.assignmentId);
      await f.complete();
      expect(await f.complete()).toMatchObject({ replayed: true });
      expect(await f.practice.readPractice(f.actor, f.assignmentId)).toMatchObject({
        completed: true,
        firstSuccess: true,
      });
      const rows = await client.programActionEvent.findMany({
        where: {
          programEnrollmentId: f.enrollment.id,
          eventType: 'PERSONAL_LEARNING_FIRST_SUCCESS',
        },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]!.sourceResourceId).toBe(answer.id);
      expect(rows[0]!.metadata).toMatchObject({
        capabilityLevel: 'UNKNOWN',
        outcomeQuality: 'UNKNOWN',
        practiceSessionsToFirstSuccess: 1,
      });
      expect(JSON.stringify(rows[0]!.metadata)).not.toContain('Synthetic learner practice');
      expect(
        (await client.programEnrollment.findUniqueOrThrow({ where: { id: f.enrollment.id } }))
          .status,
      ).toBe('ACTIVE');
      const next = await f.bridge.bridge({ ...f.request, idempotencyKey: 'practice-next' });
      const second = next.assignmentId!;
      await f.practice.recordPractice(f.actor, second, { action: 'START', supportLevel: 'GUIDED' });
      for (const interaction of ['SELF_PROMPTED', 'SELF_EVALUATED'] as const)
        await f.practice.recordPractice(f.actor, second, { action: 'INTERACT', interaction });
      await f.assessed(second);
      await f.practice.recordPractice(f.actor, second, {
        action: 'COMPLETE',
        learnerConfirmedCompletion: true,
        usefulResult: true,
      });
      expect(
        await client.programActionEvent.count({
          where: {
            programEnrollmentId: f.enrollment.id,
            eventType: 'PERSONAL_LEARNING_FIRST_SUCCESS',
          },
        }),
      ).toBe(1);
    });
    it('practice rejects cross-actor, cross-workspace and cross-enrollment access', async () => {
      const f = await practiceFixture();
      for (const actor of [
        { ...f.actor, actorUserId: randomUUID() },
        { ...f.actor, scope: { ...f.scope, workspaceId: randomUUID() } },
        { ...f.actor, scope: { ...f.scope, programEnrollmentId: randomUUID() } },
      ]) {
        await expect(
          f.practice.recordPractice(actor, f.assignmentId, {
            action: 'START',
            supportLevel: 'GUIDED',
          }),
        ).rejects.toThrow();
      }
    });
    it('practice cannot bypass a revoked Pilot gate or learner interaction order', async () => {
      const f = await practiceFixture();
      await f.start();
      await expect(
        f.practice.recordPractice(f.actor, f.assignmentId, {
          action: 'INTERACT',
          interaction: 'SELF_REVISED',
        }),
      ).rejects.toThrow();
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: { settings: { moduleKey: 'AI_TRAINING_V1' } },
      });
      await expect(f.interact()).rejects.toThrow();
    });
    it('practice preserves support use and refuses unapproved Definition completion', async () => {
      const f = await practiceFixture();
      await f.start();
      await f.interact();
      await f.assessed(f.assignmentId);
      await client.programActionEvent.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          actorUserId: f.scope.userId,
          missionAssignmentId: f.assignmentId,
          eventType: 'HELP_REQUESTED',
          idempotencyKey: 'practice-help',
          metadata: {},
          occurredAt: now,
        },
      });
      await f.complete();
      expect((await f.practice.readPractice(f.actor, f.assignmentId)).supportLevel).toBe('GUIDED');
      await client.learningDefinitionApproval.updateMany({
        where: { workspaceId: f.scope.workspaceId, groupId: f.scope.groupId },
        data: { approvalStatus: 'DEPRECATED' },
      });
      await expect(f.complete()).rejects.toThrow();
    });
    it('answer deletion removes completion and First Success without retaining the outcome', async () => {
      const f = await practiceFixture();
      await f.start();
      await f.interact();
      const answer = await f.assessed(f.assignmentId);
      await f.complete();
      const deletion = new PrismaTrainingPersonalDataDeletionRepository(client);
      const input = {
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.scope.userId,
        target: { kind: 'ANSWER' as const, answerId: answer.id },
      };
      const preview = await deletion.preview(input);
      if (preview.outcome !== 'PREVIEW') throw new Error('expected deletion preview');
      expect(
        (await deletion.delete({ ...input, revision: preview.preview.revision, now })).outcome,
      ).toBe('DELETED');
      expect(await f.practice.readPractice(f.actor, f.assignmentId)).toMatchObject({
        completed: false,
        firstSuccess: false,
      });
      expect(
        await client.programActionEvent.count({
          where: { programEnrollmentId: f.enrollment.id, sourceResourceId: answer.id },
        }),
      ).toBe(0);
      await expect(f.complete()).rejects.toThrow();
    });
    it('execution gate authorizes only the current learner Plan, then stops on Goal cancellation', async () => {
      const f = await routerFixture();
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: { enabled: true, enrollmentIds: [f.enrollment.id] },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      const selected = await f.bridge.bridge(f.request);
      const answer = await client.trainingMissionAnswer.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          missionAssignmentId: selected.assignmentId!,
          userId: f.scope.userId,
          answer: 'Synthetic private answer',
          evaluationStatus: 'PENDING',
        },
      });
      const gate = new PrismaPersonalLearningAssessmentGate(client, () => now);
      await gate.authorizeAssessment(f.actor, selected.assignmentId!, answer.id);
      await expect(
        gate.authorizeAssessment(
          { ...f.actor, scope: { ...f.scope, userId: randomUUID() } },
          selected.assignmentId!,
          answer.id,
        ),
      ).rejects.toThrow();
      await client.programMemberGoal.updateMany({
        where: { programEnrollmentId: f.enrollment.id },
        data: { status: 'CANCELLED' },
      });
      await expect(
        gate.authorizeAssessment(f.actor, selected.assignmentId!, answer.id),
      ).rejects.toThrow();
      expect(
        (await client.trainingMissionAnswer.findUniqueOrThrow({ where: { id: answer.id } }))
          .evaluationStatus,
      ).toBe('PENDING');
    });
    it.each(['definition', 'marker', 'program', 'membership', 'revision'] as const)(
      'execution gate refuses stale %s without changing answer/history',
      async (change) => {
        const f = await routerFixture();
        await client.serviceProgram.update({
          where: { id: f.enrollment.serviceProgramId },
          data: {
            settings: {
              moduleKey: 'AI_TRAINING_V1',
              personalLearningPilot: { enabled: true, enrollmentIds: [f.enrollment.id] },
              trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
            },
          },
        });
        const selected = await f.bridge.bridge(f.request);
        const answer = await client.trainingMissionAnswer.create({
          data: {
            workspaceId: f.scope.workspaceId,
            groupId: f.scope.groupId,
            programEnrollmentId: f.enrollment.id,
            missionAssignmentId: selected.assignmentId!,
            userId: f.scope.userId,
            answer: 'Synthetic',
            evaluationStatus: 'PENDING',
          },
        });
        if (change === 'definition')
          await client.learningDefinitionApproval.updateMany({
            where: { groupId: f.scope.groupId },
            data: { approvalStatus: 'DEPRECATED' },
          });
        if (change === 'marker')
          await client.serviceProgram.update({
            where: { id: f.enrollment.serviceProgramId },
            data: { settings: { moduleKey: 'AI_TRAINING_V1' } },
          });
        if (change === 'program')
          await client.serviceProgram.update({
            where: { id: f.enrollment.serviceProgramId },
            data: { status: 'SUSPENDED' },
          });
        if (change === 'membership')
          await client.groupMembership.update({
            where: { id: f.member.id },
            data: { status: 'REVOKED', revokedAt: now },
          });
        if (change === 'revision')
          await client.personalLearningPlanRevision.updateMany({
            where: { planId: f.plan.planId },
            data: { status: 'SUPERSEDED' },
          });
        await expect(
          new PrismaPersonalLearningAssessmentGate(client, () => now).authorizeAssessment(
            f.actor,
            selected.assignmentId!,
            answer.id,
          ),
        ).rejects.toThrow();
      },
    );
    it('completed Plan assignments cannot enter the legacy candidate runtime after marker loss', async () => {
      const f = await routerFixture();
      const selected = await f.bridge.bridge(f.request);
      await f.assessed(selected.assignmentId!);
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: { settings: { moduleKey: 'AI_TRAINING_V1' } },
      });
      await expect(
        new PrismaAiTrainingRuntimeCandidateRepository(client).findCandidate({
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          actorUserId: f.scope.userId,
          now,
        }),
      ).resolves.toBeNull();
    });
    it('P1-G records scoped AI attempts once, preserves historical refs, and refuses cross tenant/deleted data', async () => {
      const f = await routerFixture();
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: { enabled: true, enrollmentIds: [f.enrollment.id] },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      const bridge = await f.bridge.bridge({ ...f.request, idempotencyKey: 'telemetry-bridge' });
      const answer = await f.assessed(bridge.assignmentId!);
      const repo = new PrismaPersonalLearningAiCallRepository(client);
      const input = {
        actor: f.actor,
        assignmentId: bridge.assignmentId!,
        answerId: answer.id,
        usageKey: `training-evaluation:${answer.id}:${randomUUID()}:attempt:1`,
        measurement: {
          provider: 'openai',
          model: 'synthetic',
          inputTokens: 100,
          outputTokens: 20,
          cachedInputTokens: 0,
          latencyMs: 15,
          success: true,
          errorCategory: null,
          validationResult: 'PASSED' as const,
          fallbackUsed: false,
          occurredAt: now.toISOString(),
        },
        registry: [],
      };
      await repo.record(input);
      await repo.record(input);
      const rows = await client.programActionEvent.findMany({
        where: { programEnrollmentId: f.enrollment.id, eventType: 'PERSONAL_LEARNING_AI_CALL' },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]!.metadata).toMatchObject({
        planId: f.request.planId,
        planRevision: 1,
        definition: AI_TRAINING_LEARNING_DEFINITION_FIXTURES[0]!.reference,
        cost: { costStatus: 'UNKNOWN' },
      });
      expect(JSON.stringify(rows[0]!.metadata)).not.toContain('Synthetic learner practice');
      const sql = readFileSync(
        new URL('../../../docs/ai-training/P1G_AI_COST_ANALYSIS.sql', import.meta.url),
        'utf8',
      );
      const metrics = await client.$queryRawUnsafe<
        {
          attempts: bigint;
          unknown_cost_attempts: bigint;
          known_estimated_usd_micros: unknown;
          assessed_pass_answers: bigint;
        }[]
      >(
        sql,
        f.scope.workspaceId,
        f.scope.groupId,
        new Date(now.getTime() - 1000),
        new Date(now.getTime() + 1000),
      );
      expect(metrics).toHaveLength(1);
      expect(metrics[0]).toMatchObject({
        attempts: 1n,
        unknown_cost_attempts: 1n,
        known_estimated_usd_micros: null,
        assessed_pass_answers: 1n,
      });
      expect(
        await client.$queryRawUnsafe(
          sql,
          f.scope.workspaceId,
          randomUUID(),
          new Date(now.getTime() - 1000),
          new Date(now.getTime() + 1000),
        ),
      ).toEqual([]);
      for (const scope of [
        { ...f.scope, userId: f.owner.id },
        { ...f.scope, workspaceId: randomUUID() },
        { ...f.scope, programEnrollmentId: randomUUID() },
      ])
        await expect(
          repo.record({ ...input, actor: { actorUserId: scope.userId, scope } }),
        ).rejects.toThrow();
      await client.trainingMissionAnswer.delete({ where: { id: answer.id } });
      await expect(
        repo.record({ ...input, usageKey: input.usageKey.replace('attempt:1', 'attempt:2') }),
      ).rejects.toThrow();
    });
    it('offers built-in definitions only to the configured Manaberu public fixed course', async () => {
      const f = await fixture(false);
      const programId = f.enrollment.serviceProgramId;
      await client.serviceProgram.update({
        where: { id: programId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: { enabled: true, enrollmentIds: [f.enrollment.id] },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      const pilot = new PrismaPersonalLearningPilotRepository(client, () => now);
      await expect(pilot.readiness(f.actor)).resolves.toMatchObject({ approvalReady: false });
      const configuration = await client.serviceConfiguration.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          slug: 'manaberu-style',
          displayName: 'Synthetic Manaberu',
          operatorName: 'Synthetic',
          description: 'Synthetic',
          visibility: 'PUBLIC',
          createdByUserId: f.owner.id,
          updatedByUserId: f.owner.id,
        },
      });
      await client.serviceRegistrationPolicy.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          configurationId: configuration.id,
          mode: 'PUBLIC',
          onboardingConfig: {
            trainingAutoAdmission: {
              enabled: true,
              version: 'SERVICE_TRAINING_AUTO_ADMISSION_V1',
              serviceProgramId: programId,
              programOfferingId: f.enrollment.programOfferingId,
            },
          },
        },
      });
      await expect(pilot.readiness(f.actor)).resolves.toMatchObject({ approvalReady: true });
      await expect(pilot.consult(f.confirm)).resolves.toMatchObject({
        status: 'LEARNER_SELECTED_CANDIDATE',
      });
      await client.serviceConfiguration.update({
        where: { id: configuration.id },
        data: { slug: 'other-synthetic-test' },
      });
      await expect(pilot.readiness(f.actor)).resolves.toMatchObject({ approvalReady: false });
    });
    it('lets an active fixed Pilot learner initialize their own profile once', async () => {
      const f = await fixture();
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: { enabled: true, enrollmentIds: [f.enrollment.id] },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      const pilot = new PrismaPersonalLearningPilotRepository(client, () => now);
      const command = {
        operationId: randomUUID(),
        role: 'OFFICE',
        aiLevel: 'INTERMEDIATE',
        dailyMinutes: 10,
        confirmation: 'CONFIRM_MY_LEARNING_PROFILE',
        expectedAbsent: true,
      } as const;
      expect(await pilot.readiness(f.actor)).toMatchObject({ profileReady: false });
      await expect(
        pilot.initializeProfile(
          { actorUserId: f.owner.id, scope: { ...f.scope, userId: f.owner.id } },
          command,
        ),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(await pilot.initializeProfile(f.actor, command)).toMatchObject({
        outcome: 'INITIALIZED',
        profile: { role: 'OFFICE', aiLevel: 'INTERMEDIATE', dailyMinutes: 10 },
      });
      expect(await pilot.readiness(f.actor)).toMatchObject({ profileReady: true });
      expect(
        await pilot.consult({
          ...f.actor,
          consultation: { scope: f.scope, text: 'プロンプトを学びたい', answers: [] },
        }),
      ).toMatchObject({ status: 'GOAL_CANDIDATE' });
      expect(await pilot.initializeProfile(f.actor, command)).toMatchObject({
        outcome: 'ALREADY_INITIALIZED',
      });
      await expect(
        pilot.initializeProfile(f.actor, {
          ...command,
          operationId: randomUUID(),
          aiLevel: 'BEGINNER',
        }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(await client.trainingParticipantProfile.findFirst({ where: f.scope })).toMatchObject({
        aiLevel: 'INTERMEDIATE',
        learningGoalKey: null,
      });
    });
    it('P1-F restricted pilot bridges an entire saved path with existing answers and fixed feedback', async () => {
      const f = await routerFixture();
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: { enabled: true, enrollmentIds: [f.enrollment.id] },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      const pilot = new PrismaPersonalLearningPilotRepository(client, () => now);
      const router = new PrismaPersonalLearningPilotRouter(client);
      expect((await pilot.read(f.actor)).plans[0]?.plan.status).toBe('CONFIRMED');
      expect(
        await new PrismaAiTrainingRuntimeCandidateRepository(client).findCandidate({
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          actorUserId: f.scope.userId,
          programEnrollmentId: f.enrollment.id,
          now: new Date(),
        }),
      ).toBeNull();
      // The injected assessment fixture uses fixed time, so the bridge is fixed too.
      const fixedRouter = new PrismaPersonalLearningPilotRouter(client, () => now);
      for (const [index, definition] of AI_TRAINING_LEARNING_DEFINITION_FIXTURES.entries()) {
        const receipt = await fixedRouter.bridge({
          ...f.request,
          idempotencyKey: `pilot-${index}`,
        });
        expect(receipt.result.definition).toEqual(definition.reference);
        expect(receipt.assignmentId).toBeTruthy();
        const assignment = await pilot.currentAssignment({
          ...f.actor,
          planId: f.plan.planId,
          revision: 1,
        });
        expect(assignment?.id).toBe(receipt.assignmentId);
        expect(
          await new PrismaAiTrainingRuntimeStateRepository(client).findState({
            workspaceId: f.scope.workspaceId,
            groupId: f.scope.groupId,
            actorUserId: f.scope.userId,
            programEnrollmentId: f.enrollment.id,
            now: new Date(),
          }),
        ).toBeNull();
        await f.assessed(receipt.assignmentId!);
        const saved = await client.programMissionAssignment.findUniqueOrThrow({
          where: { id: receipt.assignmentId! },
        });
        expect(saved.startedAt).not.toBeNull();
        await pilot.feedback({ ...f.actor, assignmentId: saved.id, fit: 'FIT' });
        await pilot.feedback({ ...f.actor, assignmentId: saved.id, fit: 'NOT_FIT' });
      }
      expect(
        (await fixedRouter.bridge({ ...f.request, idempotencyKey: 'pilot-completed' })).result
          .status,
      ).toBe('PLAN_COMPLETED');
      expect(
        (await client.programEnrollment.findUniqueOrThrow({ where: { id: f.enrollment.id } }))
          .status,
      ).toBe('ACTIVE');
      expect(
        await client.programActionEvent.count({
          where: { programEnrollmentId: f.enrollment.id, eventType: 'PERSONAL_LEARNING_PILOT_FIT' },
        }),
      ).toBe(3);
      await expect(pilot.read({ ...f.actor, actorUserId: f.owner.id })).rejects.toThrow();
      expect(
        (await pilot.currentAssignment({ ...f.actor, planId: f.request.planId, revision: 1 }))
          ?.planCompleted,
      ).toBe(true);
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: { moduleKey: 'AI_TRAINING_V1', personalLearningPilot: { enabled: false } },
        },
      });
      await expect(pilot.read(f.actor)).rejects.toThrow();
      await expect(router.bridge({ ...f.request, idempotencyKey: 'disabled' })).rejects.toThrow();
    });
    it('P1-F revalidates Consultation and confirms Goal/Plan separately without saving consultation text', async () => {
      const f = await fixture();
      await client.serviceProgram.update({
        where: { id: f.enrollment.serviceProgramId },
        data: {
          settings: {
            moduleKey: 'AI_TRAINING_V1',
            personalLearningPilot: { enabled: true, enrollmentIds: [f.enrollment.id] },
            trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
          },
        },
      });
      await client.trainingParticipantProfile.create({
        data: { ...f.scope, role: 'OTHER', aiLevel: 'BEGINNER', updatedByUserId: f.scope.userId },
      });
      const pilot = new PrismaPersonalLearningPilotRepository(client, () => now);
      const consultation = {
        scope: f.scope,
        text: 'プロンプトを学びたい',
        answers: [] as LearningConsultationAnswer[],
      };
      const input = { ...f.actor, consultation, telemetryKey: randomUUID() };
      const candidate = await pilot.consult(input);
      await pilot.consult(input);
      if (candidate.status !== 'GOAL_CANDIDATE') throw new Error('synthetic candidate unavailable');
      expect((await pilot.read(f.actor)).goals).toHaveLength(0);
      consultation.answers.push({
        questionKey: 'GOAL_CONFIRMATION',
        answerKey: 'YES',
        candidateKey: candidate.question.candidateKey!,
      });
      const request = { ...f.actor, consultation, idempotencyKey: 'pilot-goal' };
      await pilot.confirmGoal(request);
      await pilot.confirmGoal(request);
      const reference = (await pilot.read(f.actor)).goals[0]!.reference;
      const plan: PersonalLearningPlan = {
        contractVersion: PERSONAL_LEARNING_PLAN_CONTRACT_VERSION,
        ruleVersion: PERSONAL_LEARNING_PLAN_CONTRACT_VERSION,
        planId: randomUUID(),
        revision: 1,
        previousRevision: null,
        revisionReason: 'INITIAL',
        scope: f.scope,
        goal: reference,
        steps: AI_TRAINING_LEARNING_DEFINITION_FIXTURES.map((d) => ({
          definition: d.reference,
          prerequisites: d.prerequisites,
          selectionReason: 'GOAL_ALIGNMENT',
        })),
        status: 'DRAFT',
        confirmation: null,
      };
      await pilot.savePlan({ ...f.actor, plan, expectedRevision: 0, idempotencyKey: 'pilot-plan' });
      expect((await pilot.read(f.actor)).plans[0]?.plan.status).toBe('DRAFT');
      await pilot.confirmPlan({
        ...f.actor,
        planId: plan.planId,
        expectedRevision: 1,
        idempotencyKey: 'pilot-confirm-plan',
      });
      expect((await pilot.read(f.actor)).plans[0]?.plan.status).toBe('CONFIRMED');
      const events = await client.programActionEvent.findMany({
        where: { programEnrollmentId: f.enrollment.id },
      });
      expect(
        events.filter((e) => e.eventType === 'PERSONAL_LEARNING_PILOT_CONSULTATION'),
      ).toHaveLength(1);
      expect(JSON.stringify(events)).not.toContain(consultation.text);
      await expect(
        pilot.confirmGoal({
          ...f.actor,
          idempotencyKey: 'forged',
          consultation: {
            ...consultation,
            answers: [
              { questionKey: 'GOAL_CONFIRMATION', answerKey: 'YES', candidateKey: 'forged' },
            ],
          },
        }),
      ).rejects.toThrow();
    });
    it('P1-E A/B/C/F/K: bridges three independent assignments and consumes existing assessment evidence', async () => {
      const f = await routerFixture();
      const first = await f.bridge.bridge(f.request);
      expect(first.result.status).toBe('NEXT');
      expect(await f.bridge.bridge(f.request)).toEqual(first);
      expect(
        (await f.bridge.bridge({ ...f.request, idempotencyKey: 'pending' })).result.status,
      ).toBe('UNKNOWN');
      await f.assessed(first.assignmentId!);
      const second = await f.bridge.bridge({ ...f.request, idempotencyKey: 'bridge-2' });
      expect(second.result.definition?.definitionKey).toBe('CONTEXT_SETTING');
      expect(second.assignmentId).not.toBe(first.assignmentId);
      await f.assessed(second.assignmentId!);
      const third = await f.bridge.bridge({ ...f.request, idempotencyKey: 'bridge-3' });
      expect(third.result.definition?.definitionKey).toBe('CONSTRAINT_SETTING');
      await f.assessed(third.assignmentId!);
      expect((await f.bridge.bridge({ ...f.request, idempotencyKey: 'done' })).result.status).toBe(
        'PLAN_COMPLETED',
      );
      expect(
        await client.programMissionAssignment.count({
          where: { programEnrollmentId: f.enrollment.id },
        }),
      ).toBe(3);
      expect(
        (await client.programEnrollment.findUniqueOrThrow({ where: { id: f.enrollment.id } }))
          .status,
      ).toBe('ACTIVE');
      expect((await f.repo.read(f.actor)).goals[0]!.reference.reference.status).toBe('ACTIVE');
      expect((await f.repo.read(f.actor)).plans[0]!.plan.status).toBe('CONFIRMED');
    });
    it('open-ended shell bridges all three Definitions after thirty days without expiring Enrollment', async () => {
      const f = await routerFixture();
      const program = await client.serviceProgram.findUniqueOrThrow({
        where: { id: f.enrollment.serviceProgramId },
      });
      await client.programTemplateVersion.update({
        where: { id: program.programTemplateVersionId },
        data: {
          definition: JSON.parse(
            JSON.stringify(createPersonalLearningProgramDefinition()),
          ) as Prisma.InputJsonValue,
        },
      });
      await client.programEnrollment.update({
        where: { id: f.enrollment.id },
        data: {
          startsAt: new Date(now.getTime() - 60 * 86400000),
          endsAt: null,
        },
      });
      for (const [index, key] of [
        'PROMPT_STRUCTURE',
        'CONTEXT_SETTING',
        'CONSTRAINT_SETTING',
      ].entries()) {
        const next = await f.bridge.bridge({ ...f.request, idempotencyKey: `open-ended-${index}` });
        expect(next.result).toMatchObject({ status: 'NEXT', definition: { definitionKey: key } });
        await f.assessed(next.assignmentId!);
      }
      expect(
        (await f.bridge.bridge({ ...f.request, idempotencyKey: 'open-ended-done' })).result.status,
      ).toBe('PLAN_COMPLETED');
      expect(
        await client.programEnrollment.findUniqueOrThrow({ where: { id: f.enrollment.id } }),
      ).toMatchObject({ status: 'ACTIVE', endsAt: null });
    });
    it('P1-E D: REVIEW creates a distinct idempotent attempt, never overwrites history', async () => {
      const f = await routerFixture();
      const first = await f.bridge.bridge(f.request);
      await f.assessed(first.assignmentId!, 'REVIEW');
      const retryRequest = { ...f.request, idempotencyKey: 'review' };
      const second = await f.bridge.bridge(retryRequest);
      expect(second.result.status).toBe('REVIEW');
      expect(second.assignmentId).not.toBe(first.assignmentId);
      expect(await f.bridge.bridge(retryRequest)).toEqual(second);
    });
    it('P1-E G/H/I/J/L: rejects stale revision, revoked approval, cancelled Goal, inactive Enrollment and scope changes', async () => {
      const f = await routerFixture();
      expect((await f.bridge.bridge({ ...f.request, expectedRevision: 2 })).result.reason).toBe(
        'PLAN_REVISION_CHANGED',
      );
      for (const field of [
        'userId',
        'workspaceId',
        'programEnrollmentId',
        'groupId',
        'groupMembershipId',
      ] as const) {
        await expect(
          f.bridge.bridge({ ...f.request, scope: { ...f.scope, [field]: randomUUID() } }),
        ).rejects.toThrow();
      }
      await client.learningDefinitionApproval.updateMany({
        where: { groupId: f.scope.groupId },
        data: { approvalStatus: 'DEPRECATED' },
      });
      expect((await f.bridge.bridge(f.request)).result.reason).toBe('DEFINITION_NOT_APPROVED');
      await client.programMemberGoal.updateMany({
        where: { programEnrollmentId: f.enrollment.id },
        data: { status: 'CANCELLED' },
      });
      expect((await f.bridge.bridge(f.request)).result.reason).toBe('GOAL_NOT_ACTIVE');
      await client.programEnrollment.update({
        where: { id: f.enrollment.id },
        data: { status: 'CANCELLED' },
      });
      await expect(f.bridge.bridge(f.request)).rejects.toThrow();
      expect(
        await client.programMissionAssignment.count({
          where: { programEnrollmentId: f.enrollment.id },
        }),
      ).toBe(0);
    });
    it('P1-E refuses unverified skill data and preserves an unfinished legacy assignment', async () => {
      const f = await routerFixture();
      const first = await f.bridge.bridge(f.request);
      const answer = await f.assessed(first.assignmentId!);
      await client.programActionEvent.deleteMany({
        where: { sourceResourceId: answer.id, eventType: 'ANSWER_EVALUATED' },
      });
      expect(
        (await f.bridge.bridge({ ...f.request, idempotencyKey: 'unverified' })).result.status,
      ).toBe('UNKNOWN');
      await client.programMissionAssignment.update({
        where: { id: first.assignmentId! },
        data: {
          targetResourceType: null,
          targetResourceId: null,
          status: 'PRESENTED',
          startedAt: null,
          completedAt: null,
          skippedAt: null,
        },
      });
      expect(
        (await f.bridge.bridge({ ...f.request, idempotencyKey: 'legacy' })).result.reason,
      ).toBe('EXISTING_ASSIGNMENT_ACTIVE');
    });
    it('P1-E rechecks approval even on a duplicate receipt and never reuses old-revision evidence', async () => {
      const f = await routerFixture();
      const first = await f.bridge.bridge(f.request);
      await f.assessed(first.assignmentId!);
      const draft: PersonalLearningPlan = {
        ...f.plan,
        revision: 2,
        previousRevision: { planId: f.plan.planId, revision: 1 },
        revisionReason: 'LEARNER_REQUEST',
        status: 'DRAFT',
        confirmation: null,
      };
      await f.repo.savePlan({
        ...f.actor,
        plan: draft,
        expectedRevision: 1,
        idempotencyKey: 'revision-2',
      });
      await f.repo.confirmPlan({
        ...f.actor,
        planId: draft.planId,
        expectedRevision: 2,
        idempotencyKey: 'confirm-2',
      });
      expect((await f.bridge.bridge(f.request)).result.reason).toBe('PLAN_REVISION_CHANGED');
      expect(
        (await f.bridge.bridge({ ...f.request, expectedRevision: 2, idempotencyKey: 'new' })).result
          .status,
      ).toBe('UNKNOWN');
      const g = await routerFixture();
      await g.bridge.bridge(g.request);
      await client.learningDefinitionApproval.updateMany({
        where: { groupId: g.scope.groupId },
        data: { approvalStatus: 'DRAFT' },
      });
      expect((await g.bridge.bridge(g.request)).result.reason).toBe('DEFINITION_NOT_APPROVED');
    });
    it('P1-E simultaneous bridge requests cannot create duplicate assignments', async () => {
      const f = await routerFixture();
      await Promise.allSettled([
        f.bridge.bridge(f.request),
        f.bridge.bridge({ ...f.request, idempotencyKey: 'parallel' }),
      ]);
      expect(
        await client.programMissionAssignment.count({
          where: { programEnrollmentId: f.enrollment.id },
        }),
      ).toBe(1);
    });
    it('P1-E does not ignore an unscoped legacy review requirement', async () => {
      const f = await routerFixture();
      await client.trainingParticipantProfile.update({
        where: { programEnrollmentId: f.enrollment.id },
        data: { needsReview: true },
      });
      expect((await f.bridge.bridge(f.request)).result.reason).toBe('REVIEW_EVIDENCE_MISSING');
      expect(
        await client.programMissionAssignment.count({
          where: { programEnrollmentId: f.enrollment.id },
        }),
      ).toBe(0);
    });
    it('saves Goal once, restores its evidence, and rejects a different key without explicit replacement', async () => {
      const f = await fixture();
      const first = await f.repo.confirmGoal(f.confirm);
      expect(await f.repo.confirmGoal(f.confirm)).toEqual(first);
      await expect(
        f.repo.confirmGoal({ ...f.confirm, idempotencyKey: 'replace' }),
      ).rejects.toThrow();
      expect(
        await client.programMemberGoal.count({
          where: { programEnrollmentId: f.enrollment.id, status: 'ACTIVE' },
        }),
      ).toBe(1);
      expect(
        await client.personalLearningGoalConfirmation.count({
          where: { programEnrollmentId: f.enrollment.id },
        }),
      ).toBe(1);
      expect((await f.repo.read(f.actor)).goals[0]?.reference.kind).toBe(
        'CONFIRMED_GOAL_REFERENCE',
      );
    });
    it('saves draft, confirms separately, revises without erasing history, and rejects stale CAS', async () => {
      const f = await fixture();
      const plan = await f.plan();
      const initial = { ...f.actor, plan, expectedRevision: 0, idempotencyKey: 'plan' };
      expect(await f.repo.savePlan(initial)).toEqual(await f.repo.savePlan(initial));
      expect((await f.repo.read(f.actor)).plans[0]?.plan.status).toBe('DRAFT');
      const confirmation = {
        ...f.actor,
        planId: plan.planId,
        expectedRevision: 1,
        idempotencyKey: 'planconfirm',
      };
      expect(await f.repo.confirmPlan(confirmation)).toEqual(
        await f.repo.confirmPlan(confirmation),
      );
      const next: PersonalLearningPlan = {
        ...plan,
        revision: 2,
        previousRevision: { planId: plan.planId, revision: 1 },
        revisionReason: 'REVIEW_REQUIRED',
      };
      await f.repo.savePlan({
        ...f.actor,
        plan: next,
        expectedRevision: 1,
        idempotencyKey: 'revision',
      });
      await expect(
        f.repo.savePlan({ ...f.actor, plan: next, expectedRevision: 1, idempotencyKey: 'stale' }),
      ).rejects.toThrow();
      const history = await f.repo.read(f.actor);
      expect(history.plans.map((row) => row.plan.status)).toEqual(['CONFIRMED', 'DRAFT']);
      expect(history.plans.map((row) => row.isCurrent)).toEqual([true, false]);
      expect(history.plans.map((row) => row.isLatestProposal)).toEqual([false, true]);
      expect(history.plans.map((row) => row.plan.revision)).toEqual([1, 2]);
      expect(history.plans[0]?.plan.steps).toEqual(plan.steps);
      expect(await f.repo.confirmPlan(confirmation)).toMatchObject({ revision: 1 });
      await f.repo.confirmPlan({
        ...confirmation,
        expectedRevision: 2,
        idempotencyKey: 'switch-to-revision-2',
      });
      expect((await f.repo.read(f.actor)).plans.map((row) => row.plan.status)).toEqual([
        'SUPERSEDED',
        'CONFIRMED',
      ]);
    });
    it('serializes racing Plan successors, never overwriting one with the other', async () => {
      const f = await fixture();
      const plan = await f.plan();
      await f.repo.savePlan({ ...f.actor, plan, expectedRevision: 0, idempotencyKey: 'plan' });
      const next: PersonalLearningPlan = {
        ...plan,
        revision: 2,
        previousRevision: { planId: plan.planId, revision: 1 },
        revisionReason: 'LEARNER_REQUEST',
      };
      const results = await Promise.allSettled(
        ['a', 'b'].map((idempotencyKey) =>
          f.repo.savePlan({ ...f.actor, plan: next, expectedRevision: 1, idempotencyKey }),
        ),
      );
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      expect(
        await client.personalLearningPlanRevision.count({ where: { planId: plan.planId } }),
      ).toBe(2);
    });
    it('rejects same idempotency key for a different operation or changed Plan', async () => {
      const f = await fixture();
      const plan = await f.plan();
      await expect(
        f.repo.savePlan({ ...f.actor, plan, expectedRevision: 0, idempotencyKey: 'confirm' }),
      ).rejects.toThrow();
      await f.repo.savePlan({ ...f.actor, plan, expectedRevision: 0, idempotencyKey: 'plan' });
      await expect(
        f.repo.savePlan({
          ...f.actor,
          plan: { ...plan, ruleVersion: 'OTHER_V1' },
          expectedRevision: 0,
          idempotencyKey: 'plan',
        }),
      ).rejects.toThrow();
    });
    it('does not approve fixtures implicitly or trust a forged selected candidate', async () => {
      const f = await fixture(false);
      await expect(f.repo.confirmGoal(f.confirm)).rejects.toThrow();
      expect(
        await client.programMemberGoal.count({ where: { programEnrollmentId: f.enrollment.id } }),
      ).toBe(0);
      const g = await fixture();
      await expect(
        g.repo.confirmGoal({
          ...g.confirm,
          consultation: { ...g.confirm.consultation, text: '集客どうしたらいい？' },
        }),
      ).rejects.toThrow();
    });
    it('rejects deprecated/new or altered Definition references but reads historical versions', async () => {
      const f = await fixture();
      const plan = await f.plan();
      await f.repo.savePlan({ ...f.actor, plan, expectedRevision: 0, idempotencyKey: 'plan' });
      await client.learningDefinitionApproval.updateMany({
        where: { workspaceId: f.scope.workspaceId, groupId: f.scope.groupId },
        data: { approvalStatus: 'DEPRECATED' },
      });
      expect((await f.repo.read(f.actor)).plans[0]?.plan.steps).toEqual(plan.steps);
      await expect(
        f.repo.confirmPlan({
          ...f.actor,
          planId: plan.planId,
          expectedRevision: 1,
          idempotencyKey: 'confirmplan',
        }),
      ).rejects.toThrow();
      const bad: PersonalLearningPlan = {
        ...plan,
        steps: [{ ...plan.steps[0]!, definition: { ...plan.steps[0]!.definition, version: 'V2' } }],
      };
      await expect(
        f.repo.savePlan({ ...f.actor, plan: bad, expectedRevision: 0, idempotencyKey: 'bad' }),
      ).rejects.toThrow();
    });
    it.each([
      'workspaceId',
      'groupId',
      'programEnrollmentId',
      'groupMembershipId',
      'userId',
    ] as const)('rejects cross-tenant %s for read and write', async (key) => {
      const f = await fixture();
      await f.repo.confirmGoal(f.confirm);
      const foreign = { ...f.actor, scope: { ...f.scope, [key]: randomUUID() } };
      await expect(f.repo.read(foreign)).rejects.toThrow();
      await expect(f.repo.confirmGoal({ ...f.confirm, ...foreign })).rejects.toThrow();
    });
    it('stores no consultation/body; does not change lifecycle, assignments or legacy Profile', async () => {
      const f = await fixture();
      const plan = await f.plan();
      await f.repo.savePlan({ ...f.actor, plan, expectedRevision: 0, idempotencyKey: 'plan' });
      const enrollment = await client.programEnrollment.findUniqueOrThrow({
        where: { id: f.enrollment.id },
      });
      expect(enrollment).toEqual(f.enrollment);
      expect(
        await client.programMissionAssignment.count({
          where: { programEnrollmentId: enrollment.id },
        }),
      ).toBe(0);
      expect(
        await client.trainingParticipantProfile.count({
          where: { programEnrollmentId: enrollment.id },
        }),
      ).toBe(0);
      const events = await client.programActionEvent.findMany({
        where: { programEnrollmentId: enrollment.id },
      });
      expect(JSON.stringify(events)).not.toContain(f.confirm.consultation.text);
      expect(JSON.stringify(events)).not.toContain('candidateKey');
      const row = await client.personalLearningPlanRevision.findFirstOrThrow({
        where: { planId: plan.planId },
      });
      expect(row.steps).toEqual(plan.steps);
      const exported = await new PrismaTrainingPersonalDataExportRepository(client).read({
        workspaceId: f.scope.workspaceId,
        groupId: f.scope.groupId,
        programEnrollmentId: f.enrollment.id,
        actorUserId: f.scope.userId,
      });
      expect(exported.outcome).toBe('FOUND');
      if (exported.outcome === 'FOUND') expect(exported.data.personalLearning).toHaveLength(2);
      const withContent = { ...plan, content: 'private consultation' };
      await expect(
        f.repo.savePlan({
          ...f.actor,
          plan: withContent,
          expectedRevision: 0,
          idempotencyKey: 'body',
        }),
      ).rejects.toThrow();
    });
    it('requires a current human reviewer and rejects future approval evidence', async () => {
      const f = await fixture();
      await client.groupMembership.updateMany({
        where: { groupId: f.group.id, userId: f.owner.id },
        data: { status: 'REVOKED', revokedAt: now },
      });
      await expect(f.repo.confirmGoal(f.confirm)).rejects.toThrow();
      const g = await fixture();
      await client.learningDefinitionApproval.updateMany({
        where: { groupId: g.group.id },
        data: { approvedAt: new Date(now.getTime() + 1000) },
      });
      await expect(g.repo.confirmGoal(g.confirm)).rejects.toThrow();
    });
    it('preserves cancelled Goal and completed Plan history without ending Enrollment', async () => {
      const f = await fixture();
      const plan = await f.plan();
      await f.repo.savePlan({ ...f.actor, plan, expectedRevision: 0, idempotencyKey: 'plan' });
      await f.repo.confirmPlan({
        ...f.actor,
        planId: plan.planId,
        expectedRevision: 1,
        idempotencyKey: 'planconfirm',
      });
      // Simulate future lifecycle writers, not a new Runtime operation in P1-C-S.
      await client.personalLearningPlanRevision.update({
        where: { planId_revision: { planId: plan.planId, revision: 1 } },
        data: { status: 'COMPLETED' },
      });
      await client.programMemberGoal.update({
        where: { id: plan.goal.reference.programMemberGoalId },
        data: { status: 'CANCELLED' },
      });
      const state = await f.repo.read(f.actor);
      expect(state.goals[0]?.reference.reference.status).toBe('CANCELLED');
      expect(state.plans[0]).toMatchObject({ goalActive: false, plan: { status: 'COMPLETED' } });
      expect(
        await client.programEnrollment.findUniqueOrThrow({ where: { id: f.enrollment.id } }),
      ).toEqual(f.enrollment);
    });
    it('does not overwrite an existing legacy ACTIVE Goal', async () => {
      const f = await fixture();
      const legacy = await client.programMemberGoal.create({
        data: {
          workspaceId: f.scope.workspaceId,
          groupId: f.scope.groupId,
          programEnrollmentId: f.enrollment.id,
          groupMembershipId: f.member.id,
          title: 'Existing learning goal',
          metricType: 'ACTION',
          targetValue: 1,
          currentValue: 0,
          unit: 'step',
          startsAt: now,
          createdByUserId: f.scope.userId,
          updatedByUserId: f.scope.userId,
        },
      });
      await expect(f.repo.confirmGoal(f.confirm)).rejects.toThrow();
      expect(
        await client.programMemberGoal.findUniqueOrThrow({ where: { id: legacy.id } }),
      ).toEqual(legacy);
      expect(
        await client.personalLearningGoalConfirmation.count({
          where: { programEnrollmentId: f.enrollment.id },
        }),
      ).toBe(0);
    });
    it('denies revoked membership, expired writes, and post-deletion resurrection', async () => {
      const f = await fixture();
      await f.repo.confirmGoal(f.confirm);
      await client.groupMembership.update({
        where: { id: f.member.id },
        data: { status: 'REVOKED', revokedAt: now },
      });
      await expect(f.repo.confirmGoal(f.confirm)).rejects.toThrow();
      await expect(f.repo.read(f.actor)).rejects.toThrow();
      const g = await fixture();
      await client.programEnrollment.update({
        where: { id: g.enrollment.id },
        data: { endsAt: now },
      });
      await expect(g.repo.confirmGoal(g.confirm)).rejects.toThrow();
      const h = await fixture();
      await h.repo.confirmGoal(h.confirm);
      await client.programMemberGoal.deleteMany({
        where: { programEnrollmentId: h.enrollment.id },
      });
      await client.programAuditLog.create({
        data: {
          workspaceId: h.scope.workspaceId,
          groupId: h.scope.groupId,
          resourceType: 'PROGRAM_ENROLLMENT',
          resourceId: h.enrollment.id,
          action: 'TRAINING_PERSONAL_DATA_DELETED',
          performedByUserId: h.scope.userId,
          afterData: { kind: 'ALL' },
        },
      });
      await expect(h.repo.confirmGoal(h.confirm)).rejects.toThrow();
      expect(
        await client.personalLearningGoalConfirmation.count({
          where: { programEnrollmentId: h.enrollment.id },
        }),
      ).toBe(0);
    });
  });
}
