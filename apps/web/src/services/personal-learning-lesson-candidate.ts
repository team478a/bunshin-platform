import 'server-only';
import { ApplicationError } from '@bunshin/shared';
import { browserPilotEnvironment } from '@bunshin/capability-browser';
import {
  executePersonalLearningTextOperation,
  validateRecoveryLessonProposal,
  MANABERU_SIMPLE_LESSON_PROMPT_SUFFIX,
  ADAPTIVE_LEARNING_PROMPT_SUFFIX,
  parsePersonalLearningCallAdmissionPolicy,
  readManaberuStagingEvaluation,
  reservePersonalLearningCallCost,
  type PersonalLearningActor,
} from '@bunshin/application';
import { settleProviderRuntimeAdmission } from '../ai/runtime-provider-configuration';
import {
  reserveLearningProviderRuntimeConfiguration,
  resolveLearningProviderRuntimeConfiguration,
  type LearningAiRuntimeConfiguration,
} from '../ai/learning-provider-runtime';
import { personalLearningPricingRegistry } from '../observability/personal-learning-ai-call';
import {
  INTERACTIVE_LESSON_PROMPT_SUFFIX,
  generateLearningLesson,
  learningLessonBody,
} from '../providers/openai-learning-lesson';
import { learningProposalPolicy } from '../providers/learning-proposal-policy';
import { resolvePersonalLearningOfferContext } from './personal-learning-extended-scope';
import { loadPersonalLearningToolFeatureContext } from './personal-learning-tool-feature-context';

function lessonAdmission(actor: PersonalLearningActor) {
  try {
    const configuration: unknown = JSON.parse(
      process.env['PERSONAL_LEARNING_LESSON_ADMISSION'] ?? 'null',
    );
    const evaluation = readManaberuStagingEvaluation(process.env, new Date());
    const policy = evaluation
      ? { ...evaluation.policy, lessonOutput: 'INTERACTIVE_V1' as const }
      : parsePersonalLearningCallAdmissionPolicy(configuration);
    return policy?.workspaceId === actor.scope.workspaceId && policy.groupId === actor.scope.groupId
      ? policy
      : null;
  } catch {
    return null;
  }
}

export function interactiveLessonAdmitted(
  actor: PersonalLearningActor,
  serviceProgramId: string,
): boolean {
  const policy = lessonAdmission(actor);
  return policy?.lessonOutput === 'INTERACTIVE_V1' && policy.serviceProgramId === serviceProgramId;
}

export async function prepareLearningLesson(
  actor: PersonalLearningActor,
  requestId: string,
  requestRevision: number,
  operationId: string,
  allowSimpleStart = false,
  recovery = false,
) {
  const db = await import('@bunshin/database');
  const candidates = new db.PrismaLearningCandidateRepository(db.prisma);
  const { previousInteraction, previousOutcome, ...request } = await candidates.readLessonRequest(
    actor,
    requestId,
    requestRevision,
    recovery,
  );
  if (recovery && !previousOutcome)
    throw new ApplicationError('CONFLICT', 'guided review objective unavailable');
  const prior = await candidates.readCandidate(actor, ...(recovery ? ([true] as const) : []));
  if (prior?.requestId === requestId && prior.requestRevision === requestRevision) return prior;
  if (prior) throw new ApplicationError('CONFLICT', 'learning wish changed');
  const policy = lessonAdmission(actor);
  if (!policy) throw new ApplicationError('CONFIGURATION_ERROR', 'lesson admission unavailable');
  const provider = policy.provider ?? 'openai';
  const runtime = await resolveLearningProviderRuntimeConfiguration(provider, 'LEARNING_LESSON');
  if (runtime.model !== policy.model)
    throw new ApplicationError('CONFIGURATION_ERROR', 'lesson model mismatch');
  const pricingRegistry = personalLearningPricingRegistry();
  const reservation = reservePersonalLearningCallCost({
    policy,
    provider,
    pricingRegistry,
    occurredAt: new Date(),
  });
  if (!reservation) throw new ApplicationError('CONFIGURATION_ERROR', 'lesson price unavailable');
  const { serviceProgramId, offerPolicy, extendedScope, browserMaterials } =
    await resolvePersonalLearningOfferContext(actor);
  const includeIntentAnalysis =
    provider === 'google' &&
    browserPilotEnvironment(process.env['APP_ENV']) !== null &&
    offerPolicy === 'AI_SKILL_V1' &&
    browserMaterials;

  const proposalPolicy = learningProposalPolicy(extendedScope, offerPolicy);
  const simpleStart = allowSimpleStart && offerPolicy === 'AI_SKILL_V1' && !includeIntentAnalysis;
  const interactiveOutput =
    policy.lessonOutput === 'INTERACTIVE_V1' &&
    policy.serviceProgramId === serviceProgramId &&
    offerPolicy === 'AI_SKILL_V1';
  if (recovery && !interactiveOutput)
    throw new ApplicationError('CONFIGURATION_ERROR', 'guided review generation unavailable');
  const promptVersion =
    proposalPolicy.version +
    (includeIntentAnalysis ? '-intent-v1' : '') +
    (offerPolicy === 'AI_SKILL_V1' ? ADAPTIVE_LEARNING_PROMPT_SUFFIX : '') +
    (interactiveOutput ? INTERACTIVE_LESSON_PROMPT_SUFFIX : '') +
    (simpleStart ? MANABERU_SIMPLE_LESSON_PROMPT_SUFFIX : '');
  const personaContext = await new db.PrismaPersonalLearningPersonaRepository(db.prisma).listForAi(
    actor.scope,
  );
  const toolFeatureContext = await loadPersonalLearningToolFeatureContext(db, actor, request);
  const body = learningLessonBody(
    request,
    policy.model,
    policy,
    extendedScope,
    personaContext,
    toolFeatureContext,
    offerPolicy,
    includeIntentAnalysis,
    simpleStart,
    interactiveOutput,
    recovery && previousOutcome ? { previousOutcome } : undefined,
  ); // Validate byte limit before admission.
  const runAttempt = async (attempt: 1 | 2) => {
    let providerAdmission: LearningAiRuntimeConfiguration | null = null;
    let usageKey = '';
    let permitId = '';
    let measuredQualityFailure = false;
    let attemptSettled = false;
    let qualityError: ApplicationError;
    try {
      const proposal = await executePersonalLearningTextOperation(
        new db.PrismaPersonalLearningTextOperationRepository(db.prisma),
        {
          actor,
          requestId,
          expectedRequestRevision: requestRevision,
          operationId: allowSimpleStart ? request.id : operationId,
          operationKind: 'LESSON_GENERATION',
          attempt,
          provider,
          promptVersion,
          policy,
          pricingRegistry,
        },
        async (permit) => {
          usageKey = `personal-learning-operation:${permit.operationHash}`;
          permitId = permit.id;
          const frozen = await db.prisma.personalLearningCallAdmission.findUnique({
            where: { id: permit.id },
            select: { reservedCostUsdMicros: true },
          });
          if (
            frozen?.reservedCostUsdMicros == null ||
            frozen.reservedCostUsdMicros < 1n ||
            frozen.reservedCostUsdMicros > BigInt(Number.MAX_SAFE_INTEGER)
          )
            throw new ApplicationError('CONFIGURATION_ERROR', 'lesson reservation unavailable');
          providerAdmission = await reserveLearningProviderRuntimeConfiguration(
            usageKey,
            provider,
            'LEARNING_LESSON',
            Number(frozen.reservedCostUsdMicros),
            1,
          );
          if (providerAdmission.model !== policy.model)
            throw new ApplicationError('CONFIGURATION_ERROR', 'lesson model changed');
          const result = await generateLearningLesson({
            apiKey: providerAdmission.apiKey,
            model: providerAdmission.model,
            provider: providerAdmission.provider,
            modelCapabilities: providerAdmission.modelCapabilities,
            body,
            interactiveOutput,
            recovery,
          });
          let qualityFailure =
            includeIntentAnalysis && !!result.value && !result.value.intentAnalysis;
          if (recovery && result.value) {
            try {
              validateRecoveryLessonProposal(result.value, previousInteraction, previousOutcome);
            } catch (error) {
              if (!(error instanceof ApplicationError) || error.code !== 'VALIDATION_ERROR')
                throw error;
              qualityFailure = true;
            }
          }
          const output = qualityFailure
            ? {
                ...result,
                value: null,
                measurement: {
                  ...result.measurement,
                  success: false,
                  errorCategory: 'VALIDATION_FAILURE' as const,
                  validationResult: 'FAILED' as const,
                },
              }
            : result;
          measuredQualityFailure =
            output.requestFinished &&
            !output.measurement.success &&
            output.measurement.validationResult === 'FAILED' &&
            (output.measurement.errorCategory === 'INVALID_RESPONSE' ||
              output.measurement.errorCategory === 'VALIDATION_FAILURE');
          return output;
        },
      );
      return { kind: 'COMPLETED' as const, proposal, usageKey };
    } catch (error) {
      if (
        !interactiveOutput ||
        attempt !== 1 ||
        !measuredQualityFailure ||
        !(error instanceof ApplicationError) ||
        error.code !== 'AI_PROVIDER_UNAVAILABLE'
      )
        throw error;
      qualityError = error;
    } finally {
      const admission = providerAdmission as LearningAiRuntimeConfiguration | null;
      if (permitId && (admission?.admission || measuredQualityFailure)) {
        const cost = await db.prisma.personalLearningCallAdmission.findUnique({
          where: { id: permitId },
          select: { settledAt: true },
        });
        attemptSettled = Boolean(cost?.settledAt);
        if (attemptSettled && admission?.admission)
          await settleProviderRuntimeAdmission(admission.admission);
      }
    }
    if (!attemptSettled) throw qualityError;
    return { kind: 'QUALITY_FAILED' as const, error: qualityError };
  };
  const first = await runAttempt(1);
  // The same operation goes through fresh shared budget, time and Provider admission checks.
  const completed = first.kind === 'QUALITY_FAILED' ? await runAttempt(2) : first;
  if (completed.kind === 'QUALITY_FAILED') throw completed.error;
  const { proposal, usageKey } = completed;
  if (!proposal) throw new ApplicationError('AI_PROVIDER_UNAVAILABLE', 'lesson unavailable');
  return candidates.save(
    {
      actor,
      request,
      proposal,
      usageKey,
      promptVersion,
      toolFeatureSources: toolFeatureContext.sources.map(({ title, sourceTitle, sourceUrl }) => ({
        title,
        sourceTitle,
        sourceUrl,
      })),
    },
    ...(recovery ? ([true] as const) : []),
  );
}
