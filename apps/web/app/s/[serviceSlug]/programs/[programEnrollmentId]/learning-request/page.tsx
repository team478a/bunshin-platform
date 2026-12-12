import design from '../../../../../../src/components/manaberu-learner.module.css';
import {
  browserLearningProgram,
  learningMaterialPath,
} from '../../../../../../src/services/browser-learning-material';
import { notFound, redirect } from 'next/navigation';
import { MANABERU_SERVICE_SLUG } from '../../../../../../src/services/service-auth-brand';
import { ApplicationError } from '@bunshin/shared';
import { LEARNING_CANDIDATE_POLICY } from '@bunshin/application';
import { resolveAuthenticatedMemberServicePage } from '../../../../../../src/services/member-service-page';
import {
  resolvePersonalLearningRequestActor,
  personalLearningRequestEnabled,
} from '../../../../../../src/services/personal-learning-request-access';
import { interactiveLessonAdmitted } from '../../../../../../src/services/personal-learning-lesson-candidate';
import { PersonalLearningRequestCard } from './card';
import {
  personalLearningMode,
  personalLearningOfferPolicy,
  sideHustleProgressGuidance,
} from '@bunshin/capability-training';
import { personalLearningFeatureEnabled } from '@bunshin/capability-training';
import { LearningTopicSelector } from './topic-selector';
import { AiTrainingDataExportCard } from '../ai-training-data-export-card';
import { personalLearningPersonaInvitationAnswerCount } from '../../../../../../src/services/personal-learning-persona-consent';
import { LearningNudgePreferenceCard } from './nudge-preference-card';
import {
  instructorReviewOfferFocusLabel,
  instructorReviewOccupiesSlot,
  instructorReviewStatusLabel,
} from '../../../../../../src/services/instructor-review-contract';
export const dynamic = 'force-dynamic';
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ serviceSlug: string; programEnrollmentId: string }>;
  searchParams: Promise<{ topicId?: string }>;
}) {
  if (!personalLearningRequestEnabled()) notFound();
  const { serviceSlug, programEnrollmentId } = await params;
  const { topicId: selectedTopicId } = await searchParams;
  const { actor } = await resolveAuthenticatedMemberServicePage(
    serviceSlug,
    `/s/${serviceSlug}/programs/${programEnrollmentId}/learning-request${selectedTopicId ? `?topicId=${encodeURIComponent(selectedTopicId)}` : ''}`,
  );
  try {
    let input = await resolvePersonalLearningRequestActor(
      serviceSlug,
      programEnrollmentId,
      actor.userId,
      undefined,
      selectedTopicId,
      { allowUnselectedTopic: true },
    );
    const db = await import('@bunshin/database');
    const enrollment = await db.prisma.programEnrollment.findFirst({
      where: {
        id: input.scope.programEnrollmentId,
        workspaceId: input.scope.workspaceId,
        groupId: input.scope.groupId,
      },
      select: { serviceProgramId: true },
    });
    const program = enrollment
      ? await db.prisma.serviceProgram.findFirst({
          where: {
            id: enrollment.serviceProgramId,
            workspaceId: input.scope.workspaceId,
            groupId: input.scope.groupId,
          },
          select: { settings: true },
        })
      : null;
    const dynamicProgram = personalLearningMode(program?.settings) === 'DYNAMIC_V1';
    const sideHustle =
      personalLearningOfferPolicy(program?.settings) === 'SIDE_HUSTLE_V1'
        ? await new db.PrismaSideHustleHearingRepository(db.prisma).readState({
            actorUserId: input.actorUserId,
            scope: input.scope,
          })
        : null;
    const sideHustleProgram = personalLearningOfferPolicy(program?.settings) === 'SIDE_HUSTLE_V1';
    if (sideHustleProgram && !sideHustle?.started) {
      const candidate = sideHustle?.selection?.candidate as { name?: unknown } | undefined;
      return (
        <main className={`${design.frame} ${design.flow}`}>
          <section className="service-entry__card" aria-label="副業の選択">
            {typeof candidate?.name === 'string' ? (
              <>
                <h2>選んだ副業：{candidate.name}</h2>
                <a href={`/s/${serviceSlug}/programs/${programEnrollmentId}/side-hustle`}>
                  副業の選択を確認する
                </a>
              </>
            ) : (
              <>
                <h2>まず、あなたに合う副業を一緒に選びましょう</h2>
                <a href={`/s/${serviceSlug}/programs/${programEnrollmentId}/side-hustle`}>
                  副業を選ぶ
                </a>
              </>
            )}
          </section>
        </main>
      );
    }
    if (sideHustleProgram && sideHustle?.started && !selectedTopicId) {
      input = await resolvePersonalLearningRequestActor(
        serviceSlug,
        programEnrollmentId,
        actor.userId,
        undefined,
        sideHustle.started.topicId,
      );
    }
    const sideHustlePath = `/s/${serviceSlug}/programs/${programEnrollmentId}/side-hustle`;
    const selectedCandidate = sideHustle?.selection?.candidate as { name?: unknown } | undefined;
    const sideHustleEntry = sideHustle ? (
      <section className="service-entry__card" aria-label="副業の選択">
        {typeof selectedCandidate?.name === 'string' ? (
          <>
            <h2>選んだ副業：{selectedCandidate.name}</h2>
            <a href={sideHustlePath}>副業の選択を確認する</a>
          </>
        ) : (
          <>
            <h2>まず、あなたに合う副業を一緒に選びましょう</h2>
            <a href={sideHustlePath}>副業を選ぶ</a>
          </>
        )}
      </section>
    ) : null;
    const simpleStart =
      dynamicProgram && !sideHustleProgram && serviceSlug === MANABERU_SERVICE_SLUG;
    const multiTopic = personalLearningFeatureEnabled(program?.settings, 'multiTopic');
    const pagePath = `/s/${serviceSlug}/programs/${programEnrollmentId}/learning-request`;
    const topicEndpoint = `/api/services/${serviceSlug}/ai-training/enrollments/${programEnrollmentId}/topics`;
    const personaPath = `/s/${serviceSlug}/programs/${programEnrollmentId}/persona`;
    const examplesPath = `/s/${serviceSlug}/programs/${programEnrollmentId}/examples`;
    const personaProfile = dynamicProgram
      ? await new db.PrismaPersonalLearningPersonaRepository(db.prisma).profile(input.scope)
      : null;
    const nudgePreference = dynamicProgram
      ? await new db.PrismaPersonalLearningNudgePreferenceRepository(db.prisma).read(input)
      : null;
    const nudgeFeatureEnabled = personalLearningFeatureEnabled(program?.settings, 'learningNudges');
    const practiceAnswerCount = dynamicProgram
      ? await db.prisma.trainingMissionAnswer.count({
          where: {
            workspaceId: input.scope.workspaceId,
            groupId: input.scope.groupId,
            programEnrollmentId: input.scope.programEnrollmentId,
            userId: input.scope.userId,
          },
        })
      : 0;
    const showPersonaInvitation =
      dynamicProgram &&
      practiceAnswerCount >= personalLearningPersonaInvitationAnswerCount() &&
      !personaProfile?.optedIn &&
      (!personaProfile?.dismissedUntil || personaProfile.dismissedUntil <= new Date());
    const personaInvitation = showPersonaInvitation ? (
      <section className="service-entry__card" aria-labelledby="persona-invitation-title">
        <h2 id="persona-invitation-title">学び方に合わせたサポートを使いますか？</h2>
        <p>
          実践記録から学び方の傾向を推測します。使うかどうかは自分で選べ、推測はいつでも確認・修正・削除できます。
        </p>
        <a href={personaPath}>内容を確認して選ぶ</a>
      </section>
    ) : null;
    const topics = multiTopic
      ? (
          (await new db.PrismaPersonalLearningTopicRepository(db.prisma).list(input.scope)) ?? []
        ).filter((topic) => topic.status === 'ACTIVE')
      : [];
    const selectedTopic =
      sideHustleProgram && input.topicId
        ? await db.prisma.personalLearningTopic.findFirst({
            where: { ...input.scope, id: input.topicId },
            select: { id: true, title: true, goalSnapshot: true },
          })
        : null;
    const goalSnapshot = selectedTopic?.goalSnapshot;
    const sideHustleGoal =
      goalSnapshot &&
      typeof goalSnapshot === 'object' &&
      !Array.isArray(goalSnapshot) &&
      (goalSnapshot as Record<string, unknown>)['kind'] === 'SIDE_HUSTLE'
        ? (goalSnapshot as Record<string, unknown>)
        : null;
    const sideHustleProgress =
      sideHustleProgram && input.topicId
        ? await new db.PrismaSideHustleHearingRepository(db.prisma).readProgress(
            { actorUserId: input.actorUserId, scope: input.scope },
            input.topicId,
          )
        : null;
    const roadmap = sideHustleProgress?.roadmap;
    const roadmapCard =
      sideHustleGoal && roadmap?.milestones?.length === 3 && sideHustleProgress ? (
        <section className="service-entry__card" aria-label="90日の地図">
          <h2>90日の地図：{selectedTopic?.title}</h2>
          {sideHustleProgress.period === 'COMPLETED' ? (
            <p>90日の地図を最後まで進めました</p>
          ) : (
            <p>
              いまは{Number(sideHustleProgress.period.slice(-1))}か月目「
              {roadmap.milestones[Number(sideHustleProgress.period.slice(-1)) - 1]?.title}」です
            </p>
          )}
          {sideHustleProgress.eligibility.suggested &&
            sideHustleProgress.period !== 'COMPLETED' && (
              <p>
                {sideHustleProgressGuidance(
                  sideHustleProgress.period,
                  sideHustleProgress.eligibility.reason,
                )}
              </p>
            )}
          {roadmap.milestones.map((milestone, index) => (
            <p key={milestone.period}>
              {index + 1}か月目：{milestone.title}（{milestone.outcome}）
            </p>
          ))}
          <a href={`/s/${serviceSlug}/programs/${programEnrollmentId}/side-hustle`}>地図を見る</a>{' '}
          {sideHustleProgress.period !== 'COMPLETED' && (
            <a href={`/s/${serviceSlug}/programs/${programEnrollmentId}/side-hustle?checkin=1`}>
              振り返る
            </a>
          )}
        </section>
      ) : null;
    const nudgeCard = dynamicProgram ? (
      <LearningNudgePreferenceCard
        endpoint={`/api/services/${serviceSlug}/ai-training/enrollments/${programEnrollmentId}/personal-learning/nudge-preference`}
        initial={{
          enabled: nudgePreference?.enabled ?? true,
          consented: true,
          pausedUntil: nudgePreference?.pausedUntil?.toISOString() ?? null,
          stoppedAt: nudgePreference?.stoppedAt?.toISOString() ?? null,
          featureEnabled: nudgeFeatureEnabled,
        }}
      />
    ) : null;
    if (multiTopic && !input.topicId && simpleStart && topics.length === 0) {
      const intake = `/api/services/${serviceSlug}/ai-training/enrollments/${programEnrollmentId}/learning-request`;
      const settings = program?.settings as {
        personalLearningPracticePolicy?: { enabled?: boolean; version?: string };
      } | null;
      const policy = settings?.personalLearningPracticePolicy;
      return (
        <main className={`${design.frame} ${design.flow}`}>
          <PersonalLearningRequestCard
            dynamicMode
            simpleStart
            firstTopicEndpoint={topicEndpoint}
            instructorReviewHref={`${pagePath}/instructor-review`}
            initial={null}
            endpoint={intake}
            candidateEndpoint={`${intake}/candidate`}
            practiceEndpoint={`${intake}/practice`}
            initialPractice={{
              allowed: policy?.enabled === true && policy.version === LEARNING_CANDIDATE_POLICY,
              current: null,
            }}
            conversationEndpoint={
              personalLearningFeatureEnabled(program?.settings, 'conversation')
                ? `${intake}/conversation`
                : undefined
            }
          />
        </main>
      );
    }
    if (multiTopic && !input.topicId) {
      return (
        <main className={`${design.frame} ${design.flow}`}>
          {sideHustleEntry}
          <LearningTopicSelector
            endpoint={topicEndpoint}
            pagePath={pagePath}
            topics={topics}
            allowCreate={!sideHustleProgram}
          />
          {nudgeCard}
          {personaInvitation}
          <nav className={design.tools} aria-label="学習の設定と記録">
            <a href={personaPath}>AIが理解していることを確認・修正する</a>
            <a href={examplesPath}>保存した活用例・手本を見る</a>
          </nav>
        </main>
      );
    }
    const topicQuery = input.topicId ? `?topicId=${encodeURIComponent(input.topicId)}` : '';
    const initial = await new db.PrismaPersonalLearningRequestRepository(db.prisma).readRequest(
      input,
    );
    const initialPractice = await new db.PrismaPersonalLearningPracticeRepository(
      db.prisma,
    ).readPractice(input);
    const currentReview =
      simpleStart && initialPractice.current
        ? await db.prisma.instructorReview.findFirst({
            where: {
              workspaceId: input.scope.workspaceId,
              groupId: input.scope.groupId,
              enrollmentId: input.scope.programEnrollmentId,
              groupMembershipId: input.scope.groupMembershipId,
              buyerUserId: input.actorUserId,
              assignmentId: initialPractice.current.assignmentId,
              status: { in: [...instructorReviewOccupiesSlot, 'ANSWERED'] },
            },
            select: { id: true, status: true },
            orderBy: { createdAt: 'desc' },
          })
        : null;
    const reviewQuery = new URLSearchParams(topicQuery);
    if (currentReview) reviewQuery.set('reviewId', currentReview.id);
    const instructorReviewHref = simpleStart
      ? `${pagePath}/instructor-review${reviewQuery.size ? `?${reviewQuery}` : ''}`
      : undefined;

    const offerKey = {
      serviceSlug,
      enrollmentId: programEnrollmentId,
      topicId: input.topicId ?? null,
    };
    const individualOffer =
      simpleStart && initialPractice.current && !currentReview
        ? await (
            await import('../../../../../../src/services/instructor-review-runtime')
          ).getIndividualInstructorReviewOffer({
            ...offerKey,
            userId: actor.userId,
            assignmentId: initialPractice.current.assignmentId,
          })
        : null;
    const displayedOfferId = individualOffer?.kind === 'offer' ? individualOffer.id : null;
    const individualOfferQuery = new URLSearchParams(topicQuery);
    if (displayedOfferId) individualOfferQuery.set('individualOfferId', displayedOfferId);
    if (individualOffer?.kind === 'review')
      individualOfferQuery.set('reviewId', individualOffer.review.id);
    const learningRoot =
      `/s/${serviceSlug}/programs/${programEnrollmentId}/learning-request` as const;
    const returnToLearning = offerKey.topicId
      ? (`${learningRoot}?topicId=${encodeURIComponent(offerKey.topicId)}` as const)
      : learningRoot;

    async function dismissOffer() {
      'use server';
      const { actor: learner } = await resolveAuthenticatedMemberServicePage(
        serviceSlug,
        returnToLearning,
      );
      if (!displayedOfferId) notFound();
      const { dismissIndividualInstructorReviewOffer } =
        await import('../../../../../../src/services/instructor-review-runtime');
      await dismissIndividualInstructorReviewOffer({
        ...offerKey,
        userId: learner.userId,
        offerId: displayedOfferId,
      }).catch((error: unknown) => {
        if (error instanceof ApplicationError && error.code === 'NOT_FOUND') notFound();
        throw error;
      });
      redirect(`${returnToLearning}#practice-evidence`);
    }

    return (
      <main className={`${design.frame} ${design.flow}`}>
        {sideHustleEntry}
        {roadmapCard}
        {personaInvitation}
        {multiTopic && (
          <LearningTopicSelector
            endpoint={topicEndpoint}
            pagePath={pagePath}
            topics={topics}
            selectedTopicId={input.topicId}
            allowCreate={!sideHustleProgram}
          />
        )}
        {individualOffer && (
          <section className={design.panel} aria-labelledby="individual-instructor-offer">
            <h2 id="individual-instructor-offer">講師による文章レビュー</h2>
            {individualOffer.kind === 'offer' ? (
              <>
                <p>運営からの提案 · {instructorReviewOfferFocusLabel[individualOffer.focus]}</p>
                <a
                  className="button button--secondary"
                  href={`${pagePath}/instructor-review?${individualOfferQuery}`}
                >
                  内容・料金を見る
                </a>
                <form action={dismissOffer}>
                  <button className="button button--secondary" type="submit">
                    自分で続ける
                  </button>
                </form>
              </>
            ) : (
              <>
                <p role="status">{instructorReviewStatusLabel[individualOffer.review.status]}</p>
                <a href={`${pagePath}/instructor-review?${individualOfferQuery}`}>受付状況を見る</a>
              </>
            )}
          </section>
        )}
        <PersonalLearningRequestCard
          browserMaterialHref={
            browserLearningProgram(program?.settings, programEnrollmentId)
              ? learningMaterialPath(serviceSlug, programEnrollmentId, input.topicId)
              : undefined
          }
          dynamicMode={dynamicProgram}
          simpleStart={simpleStart}
          instructorReviewHref={instructorReviewHref}
          instructorReviewStatus={currentReview?.status}
          endpoint={`/api/services/${serviceSlug}/ai-training/enrollments/${programEnrollmentId}/learning-request${topicQuery}`}
          initial={initial}
          practiceEndpoint={`/api/services/${serviceSlug}/ai-training/enrollments/${programEnrollmentId}/learning-request/practice${topicQuery}`}
          initialPractice={initialPractice}
          recoveryEnabled={
            simpleStart &&
            !!enrollment &&
            interactiveLessonAdmitted(input, enrollment.serviceProgramId)
          }
          candidateEndpoint={`/api/services/${serviceSlug}/ai-training/enrollments/${programEnrollmentId}/learning-request/candidate${topicQuery}`}
          initialCandidate={await new db.PrismaLearningCandidateRepository(db.prisma).readCandidate(
            input,
          )}
          conversationEndpoint={
            dynamicProgram && personalLearningFeatureEnabled(program?.settings, 'conversation')
              ? `/api/services/${serviceSlug}/ai-training/enrollments/${programEnrollmentId}/learning-request/conversation${topicQuery}`
              : undefined
          }
          initialConversation={
            dynamicProgram && personalLearningFeatureEnabled(program?.settings, 'conversation')
              ? await new db.PrismaPersonalLearningConversationRepository(
                  db.prisma,
                ).readConversation(
                  await resolvePersonalLearningRequestActor(
                    serviceSlug,
                    programEnrollmentId,
                    actor.userId,
                    'conversation',
                    input.topicId,
                  ),
                )
              : null
          }
        />
        {nudgeCard}
        {(multiTopic || dynamicProgram) && (
          <nav className={design.tools} aria-label="学習の設定と記録">
            <a href={personaPath}>
              {multiTopic
                ? 'AIが理解していることを確認・修正する'
                : '学び方に合わせたサポートを確認する'}
            </a>
            {multiTopic && <a href={examplesPath}>保存した活用例・手本を見る</a>}
          </nav>
        )}
        {dynamicProgram && (
          <div>
            <AiTrainingDataExportCard
              serviceSlug={serviceSlug}
              programEnrollmentId={programEnrollmentId}
            />
          </div>
        )}
      </main>
    );
  } catch (error) {
    if (error instanceof ApplicationError && ['NOT_FOUND', 'FORBIDDEN'].includes(error.code))
      notFound();
    throw error;
  }
}
