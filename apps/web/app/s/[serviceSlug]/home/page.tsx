import design from '../../../../src/components/manaberu-learner.module.css';
import {
  ListServiceBunshins,
  ServiceParticipationService,
  businessGrowthProgramStatus,
} from '@bunshin/application';
import {
  AI_TRAINING_V1_MODULE_KEY,
  personalLearningFeatureEnabled,
  personalLearningMode,
} from '@bunshin/capability-training';
import { GetMissionProgress } from '@bunshin/capability-social';
import type { CSSProperties } from 'react';
import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUserProvider } from '../../../../src/auth/current-user';
import { memberServiceMetadata } from '../../../../src/services/member-service-metadata';
import { isRouteNotFound } from '../../../../src/navigation/route-not-found';
import { currentActivityContinuityRule } from '../../../../src/activity-continuity-rule';
import { localDateInTimezone, weekRange, weeklyCalendar } from '../../../../src/activity-progress';
import {
  resolveMemberServiceContext,
  resolvePublicServiceContext,
} from '../../../../src/services/public-service';
import {
  isServiceAnnouncementVisible,
  readServiceAnnouncement,
  readServiceOnboardingSettings,
} from '../../../../src/services/service-onboarding-settings';
import { isPromptOnlyImageService } from '../../../../src/services/service-image-policy';
import { readAiTrainingParticipation } from '../../../../src/services/ai-training-consent';
import {
  nextOnboardingRefinement,
  readServiceOnboardingAnswers,
} from '../../../../src/services/service-onboarding-response';
import { PublicShell } from '../../../ui/public-shell';
import { fortuneEntryAppearance } from '../../../../src/fortune/public-appearance';
import { FortuneAppearance } from '../fortune-appearance';
import { isFortuneServicePackage } from '../../../../src/services/service-creation-templates';
import {
  BusinessRoadmapSummary,
  ProfileRefinementSection,
  ServiceAnnouncementSection,
  ServiceHomeHeader,
  WeeklyActivitySection,
} from './service-home-overview-sections';
import {
  ContentEditorLinks,
  MemberFeatureLinks,
  ServiceHomeFooter,
  ServiceOperatorLinks,
} from './service-home-navigation-sections';
import { ServiceHomeAccessGuidance } from './service-home-access-guidance';
import {
  MANABERU_SERVICE_SLUG,
  serviceAuthBrandForSlug,
} from '../../../../src/services/service-auth-brand';
import {
  personalLearningRequestEnabled,
  resolvePersonalLearningRequestActor,
} from '../../../../src/services/personal-learning-request-access';
import { ApplicationError } from '@bunshin/shared';

export const dynamic = 'force-dynamic';

async function memberContext(slug: string, actorUserId: string) {
  try {
    return await resolveMemberServiceContext(slug, actorUserId);
  } catch (error) {
    if (isRouteNotFound(error)) return null;
    throw error;
  }
}

async function publicContext(slug: string) {
  try {
    return await resolvePublicServiceContext(slug);
  } catch (error) {
    if (isRouteNotFound(error)) return null;
    throw error;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ serviceSlug: string }>;
}): Promise<Metadata> {
  const { serviceSlug } = await params;
  if (serviceSlug === MANABERU_SERVICE_SLUG) {
    const title = 'マナベルスタイル｜学習ホーム';
    const description = 'AI研修を始める、または前回の学習の続きへ進めます。';
    return { title, description, openGraph: { title, description, siteName: 'マナベルスタイル' } };
  }
  return memberServiceMetadata(serviceSlug, 'ホーム', 'サービスホーム');
}

export default async function ServiceMemberHome({
  params,
  searchParams,
}: {
  params: Promise<{ serviceSlug: string }>;
  searchParams?: Promise<{ learning?: string | string[] }>;
}) {
  const { serviceSlug } = await params;
  const recordRequested =
    serviceSlug === MANABERU_SERVICE_SLUG && (await searchParams)?.learning === 'record';
  const actor = await (await currentUserProvider()).getCurrentUser();
  if (!actor) {
    const publicService = await publicContext(serviceSlug);
    const brand = serviceAuthBrandForSlug(serviceSlug, publicService?.configuration);
    return (
      <ServiceHomeAccessGuidance
        state="LOGIN_REQUIRED"
        returnTo={
          recordRequested ? '/s/manaberu-style/home?learning=record' : `/s/${serviceSlug}/home`
        }
        {...(publicService ? { serviceName: publicService.configuration.displayName } : {})}
        {...(publicService
          ? {
              serviceLogoUrl: publicService.configuration.brand.logoUrl,
              poweredBy: publicService.configuration.poweredByEnabled,
            }
          : {})}
        brand={brand}
        serviceSlug={serviceSlug}
      />
    );
  }

  const service = await memberContext(serviceSlug, actor.userId);
  if (!service) {
    const publicService = await publicContext(serviceSlug);
    const brand = serviceAuthBrandForSlug(serviceSlug, publicService?.configuration);
    return (
      <ServiceHomeAccessGuidance
        state={publicService ? 'MEMBERSHIP_REQUIRED' : 'LINK_UNAVAILABLE'}
        {...(publicService ? { serviceName: publicService.configuration.displayName } : {})}
        {...(publicService
          ? {
              serviceLogoUrl: publicService.configuration.brand.logoUrl,
              poweredBy: publicService.configuration.poweredByEnabled,
            }
          : {})}
        brand={brand}
        serviceSlug={serviceSlug}
      />
    );
  }
  const db = await import('@bunshin/database');
  const membership = await db.prisma.groupMembership.findFirst({
    where: {
      workspaceId: service.workspaceId,
      groupId: service.serviceId,
      userId: actor.userId,
      status: 'ACTIVE',
      group: { status: 'ACTIVE', workspace: { status: 'ACTIVE' } },
    },
    select: {
      id: true,
      consentedAt: true,
      role: true,
      serviceRole: true,
      user: { select: { displayName: true } },
      serviceOnboardingResponse: {
        select: { id: true, answers: true, refinementState: true, nextRefinementAt: true },
      },
      serviceMemberBusinessProfile: { select: { id: true, createdAt: true } },
      featureAssignments: {
        where: { status: 'ENABLED' },
        select: { featureKey: true, startsAt: true, endsAt: true },
      },
      group: {
        select: {
          name: true,
          featurePolicies: {
            where: { status: 'ENABLED' },
            select: { featureKey: true, startsAt: true, endsAt: true },
          },
        },
      },
    },
  });
  if (!membership) {
    const publicService = await publicContext(serviceSlug);
    const brand = serviceAuthBrandForSlug(serviceSlug, publicService?.configuration);
    return (
      <ServiceHomeAccessGuidance
        state="MEMBERSHIP_REQUIRED"
        {...(publicService ? { serviceName: publicService.configuration.displayName } : {})}
        {...(publicService
          ? {
              serviceLogoUrl: publicService.configuration.brand.logoUrl,
              poweredBy: publicService.configuration.poweredByEnabled,
            }
          : {})}
        brand={brand}
        serviceSlug={serviceSlug}
      />
    );
  }
  const legalConsent = membership.consentedAt
    ? await new ServiceParticipationService(
        new db.PrismaServiceParticipationRepository(),
      ).findLegalConsentView({ slug: serviceSlug, actorUserId: actor.userId })
    : null;
  const needsLegalConsent =
    legalConsent?.legalDocuments.some(({ id }) => !legalConsent.acceptedDocumentIds.includes(id)) ??
    false;
  const fortune = await db.prisma.fortuneServiceSetting.findFirst({
    where: {
      workspaceId: service.workspaceId,
      groupId: service.serviceId,
      enabled: true,
      bunshin: {
        status: 'ACTIVE',
        capabilityAssignments: { some: { capabilityType: 'FORTUNE', status: 'ACTIVE' } },
      },
    },
    select: { id: true },
  });
  if (
    membership.serviceRole === 'PARTICIPANT' &&
    (fortune || isFortuneServicePackage(service.configuration.registration.onboardingConfig))
  ) {
    if (needsLegalConsent) redirect(`/s/${service.configuration.slug}/legal-consent`);
    if (fortune) redirect(`/s/${service.configuration.slug}/today`);
    const appearance = await fortuneEntryAppearance(service.configuration);
    return (
      <FortuneAppearance
        serviceSlug={serviceSlug}
        settings={appearance}
        brand={service.configuration.brand}
        showMastheadLogo={false}
      >
        <PublicShell narrow showPlatformBrand={false}>
          <div className="service-entry">
            <header className="service-entry__header">
              {service.configuration.brand.logoUrl && (
                <div
                  className="service-entry__logo"
                  role="img"
                  aria-label={`${service.configuration.displayName}のロゴ`}
                  style={{
                    backgroundImage: `url(${JSON.stringify(service.configuration.brand.logoUrl)})`,
                  }}
                />
              )}
              <h1>{service.configuration.displayName}</h1>
            </header>
            <section className="service-entry__card" aria-labelledby="fortune-unavailable-title">
              <h2 id="fortune-unavailable-title">占いは現在ご利用いただけません</h2>
              <p>使い方は今すぐ確認できます。</p>
              <Link
                className="button button--primary button--full"
                href={`/s/${service.configuration.slug}/manual`}
              >
                占いの使い方を見る
              </Link>
            </section>
          </div>
        </PublicShell>
      </FortuneAppearance>
    );
  }
  const onboarding = readServiceOnboardingSettings(
    service.configuration.registration.onboardingConfig,
    service.configuration.registration.surveyConfig,
  );
  const isBusinessDailyService = onboarding.businessProfileEnabled;
  const promptOnlyImages = isPromptOnlyImageService(service.configuration.slug);
  const announcement = readServiceAnnouncement(service.configuration.registration.onboardingConfig);
  const onboardingRefinement = nextOnboardingRefinement(
    onboarding.questions,
    readServiceOnboardingAnswers(membership.serviceOnboardingResponse?.answers),
    {
      state: membership.serviceOnboardingResponse?.refinementState,
      nextRefinementAt: membership.serviceOnboardingResponse?.nextRefinementAt ?? null,
    },
  );
  if (
    (onboarding.questions.length > 0 && !membership.serviceOnboardingResponse) ||
    (onboarding.businessProfileEnabled && !membership.serviceMemberBusinessProfile)
  ) {
    redirect(`/s/${service.configuration.slug}/onboarding` as Route);
  }

  const now = new Date();
  const active = (value: { startsAt: Date | null; endsAt: Date | null }) =>
    (!value.startsAt || value.startsAt <= now) && (!value.endsAt || value.endsAt > now);
  const available = (featureKey: string) =>
    membership.group.featurePolicies.some(
      (item) => item.featureKey === featureKey && active(item),
    ) &&
    membership.featureAssignments.some((item) => item.featureKey === featureKey && active(item));
  const imageAvailable =
    !isBusinessDailyService && !promptOnlyImages && available('SOCIAL.IMAGE_GENERATION');
  const videoAvailable = !isBusinessDailyService && available('VIDEO_GENERATION');
  const rewardsPilotAccess = isBusinessDailyService
    ? null
    : await db.getActiveRewardsPilotAccess(db.prisma, {
        workspaceId: service.workspaceId,
        groupId: service.serviceId,
        userId: actor.userId,
      });
  const trackingLinkAvailable =
    !isBusinessDailyService &&
    (await db.prisma.externalTrackingSystem.count({
      where: {
        workspaceId: service.workspaceId,
        groupId: service.serviceId,
        status: 'ACTIVE',
        allowedDomains: { some: { status: 'ACTIVE' } },
      },
    })) > 0;
  const bunshins = await new ListServiceBunshins(new db.PrismaBunshinRepository()).execute({
    workspaceId: service.workspaceId,
    groupId: service.serviceId,
    actorUserId: actor.userId,
  });
  const localDate = localDateInTimezone(now, 'Asia/Tokyo');
  const businessProgram =
    isBusinessDailyService && membership.serviceMemberBusinessProfile
      ? businessGrowthProgramStatus({
          startedAt: membership.serviceMemberBusinessProfile.createdAt,
          currentDate: localDate,
        })
      : null;
  const personalLearningPrograms = await db.prisma.serviceProgram.findMany({
    where: {
      workspaceId: service.workspaceId,
      groupId: service.serviceId,
      status: { not: 'ARCHIVED' },
      settings: { path: ['moduleKey'], equals: AI_TRAINING_V1_MODULE_KEY },
    },
    select: { id: true, status: true, settings: true },
  });
  // Manaberu keeps its learning navigation even before its first program is configured.
  const isPersonalLearningService =
    serviceSlug === MANABERU_SERVICE_SLUG || personalLearningPrograms.length > 0;
  const isDynamicLearning = personalLearningPrograms.some(
    (program) => personalLearningMode(program.settings) === 'DYNAMIC_V1',
  );
  const isPersonalLearningReady = personalLearningPrograms.some(
    (program) => program.status === 'ACTIVE',
  );
  let personalLearningPathHref: Route | null = null;
  let hasCurrentPractice: boolean | undefined;
  const simpleStart = serviceSlug === MANABERU_SERVICE_SLUG;
  if (isPersonalLearningReady && personalLearningRequestEnabled()) {
    const dynamicProgramIds = personalLearningPrograms
      .filter(
        (program) =>
          program.status === 'ACTIVE' && personalLearningMode(program.settings) === 'DYNAMIC_V1',
      )
      .map((program) => program.id);
    if (dynamicProgramIds.length) {
      const enrollments = await db.prisma.programEnrollment.findMany({
        where: {
          workspaceId: service.workspaceId,
          groupId: service.serviceId,
          groupMembershipId: membership.id,
          serviceProgramId: { in: dynamicProgramIds },
          status: 'ACTIVE',
          startsAt: { lte: now },
          OR: [{ endsAt: null }, { endsAt: { gt: now } }],
        },
        orderBy: { startsAt: 'desc' },
        select: { id: true, serviceProgramId: true },
      });
      for (const enrollment of enrollments) {
        try {
          let learningActor = await resolvePersonalLearningRequestActor(
            serviceSlug,
            enrollment.id,
            actor.userId,
            undefined,
            undefined,
            { allowUnselectedTopic: simpleStart || recordRequested },
          );
          const program = personalLearningPrograms.find(
            ({ id }) => id === enrollment.serviceProgramId,
          );
          const multiTopic = personalLearningFeatureEnabled(program?.settings, 'multiTopic');
          if (simpleStart && multiTopic && !learningActor.topicId) {
            const active = await db.prisma.programMissionAssignment.findFirst({
              where: {
                workspaceId: service.workspaceId,
                groupId: service.serviceId,
                programEnrollmentId: enrollment.id,
                status: { in: ['PRESENTED', 'STARTED'] },
                targetResourceType: 'PERSONAL_LEARNING_PLAN',
              },
              orderBy: { sequence: 'desc' },
              select: { targetResourceId: true },
            });
            const plan = active?.targetResourceId
              ? await db.prisma.personalLearningPlanRevision.findFirst({
                  where: {
                    ...learningActor.scope,
                    planId: active.targetResourceId,
                    status: 'CONFIRMED',
                  },
                  select: { topicId: true },
                })
              : null;
            if (plan?.topicId) {
              const topic = await db.prisma.personalLearningTopic.findFirst({
                where: { ...learningActor.scope, id: plan.topicId, status: 'ACTIVE' },
                select: { id: true },
              });
              if (topic)
                learningActor = await resolvePersonalLearningRequestActor(
                  serviceSlug,
                  enrollment.id,
                  actor.userId,
                  undefined,
                  topic.id,
                );
            }
          }
          const current =
            simpleStart && (!multiTopic || learningActor.topicId)
              ? (
                  await new db.PrismaPersonalLearningPracticeRepository(db.prisma).readPractice(
                    learningActor,
                  )
                ).current
              : null;
          const topic =
            simpleStart && learningActor.topicId ? `?topicId=${learningActor.topicId}` : '';
          const anchor = recordRequested
            ? simpleStart && !current
              ? '#learning-request-record'
              : '#practice-record'
            : current
              ? current.submissions.length
                ? '#practice-feedback'
                : '#practice-record'
              : '';
          hasCurrentPractice = simpleStart ? Boolean(current) : undefined;
          personalLearningPathHref =
            `/s/${service.configuration.slug}/programs/${enrollment.id}/learning-request${topic}${anchor}` as Route;
          break;
        } catch (error) {
          if (!(error instanceof ApplicationError) || error.code !== 'NOT_FOUND') throw error;
        }
      }
    }
  }
  if (recordRequested && personalLearningPathHref) redirect(personalLearningPathHref);
  let todayLearningHref = personalLearningPathHref;
  if (
    !todayLearningHref &&
    simpleStart &&
    (membership.serviceRole === 'PARTICIPANT' || membership.serviceRole === 'SERVICE_OWNER') &&
    personalLearningPrograms.some(
      ({ status, settings }) =>
        status === 'ACTIVE' && personalLearningMode(settings) === 'FIXED_DEFINITIONS_V1',
    )
  ) {
    const participation = await readAiTrainingParticipation(serviceSlug, actor.userId).catch(
      (error: unknown) => {
        if (error instanceof ApplicationError && error.code === 'NOT_FOUND') return null;
        throw error;
      },
    );
    const [first, second] = (participation?.enrollments ?? []).filter(
      (enrollment) => !enrollment.isDynamicLearning && enrollment.state === 'READY',
    );
    if (first)
      todayLearningHref = second
        ? (`/s/${serviceSlug}/training` as Route)
        : (`/s/${serviceSlug}/programs/${first.enrollmentId}` as Route);
  }
  const currentWeek = weekRange(localDate);
  const activityRule = await currentActivityContinuityRule();
  const assignmentRepository = new db.PrismaBunshinCapabilityAssignmentRepository();
  const engagementRepository = new db.PrismaMissionEngagementRepository();
  const activities = (
    await Promise.all(
      bunshins.map(async (bunshin) => {
        const assignment = await assignmentRepository.find({
          workspaceId: service.workspaceId,
          groupId: service.serviceId,
          actorUserId: actor.userId,
          bunshinId: bunshin.id,
          capabilityType: 'SOCIAL',
        });
        if (assignment?.status !== 'ACTIVE') return null;
        const progress = await new GetMissionProgress(
          assignmentRepository,
          engagementRepository,
        ).execute({
          workspaceId: service.workspaceId,
          groupId: service.serviceId,
          actorUserId: actor.userId,
          bunshinId: bunshin.id,
          ...currentWeek,
          weeklyGoal: activityRule.weeklyGoal,
        });
        return { bunshin, progress, calendar: weeklyCalendar(progress) };
      }),
    )
  ).filter((value): value is NonNullable<typeof value> => value !== null);
  const style = {
    '--service-primary': service.configuration.brand.primaryColor,
    '--service-secondary': service.configuration.brand.secondaryColor,
    '--service-font': service.configuration.brand.fontFamily,
  } as CSSProperties;
  const isServiceOperator = ['SERVICE_OWNER', 'SERVICE_ADMIN'].includes(membership.serviceRole);
  return (
    <PublicShell showPlatformBrand={false}>
      <article
        className={`service-entry service-member-home ${isPersonalLearningService ? design.frame : ''}`}
        style={style}
      >
        <ServiceHomeHeader
          displayName={service.configuration.displayName}
          logoUrl={service.configuration.brand.logoUrl}
          memberName={membership.user.displayName}
          learnerHome={isPersonalLearningService}
        />
        {needsLegalConsent && (
          <section className="service-entry__card" aria-labelledby="legal-consent-title">
            <h2 id="legal-consent-title">利用規約などの更新があります</h2>
            <p>現在有効な文書を確認し、同意してください。</p>
            <Link
              className="button button--primary button--full"
              href={`/s/${service.configuration.slug}/legal-consent` as Route}
            >
              文書を確認する
            </Link>
          </section>
        )}
        {isServiceAnnouncementVisible(announcement, now) && (
          <ServiceAnnouncementSection message={announcement.message} title={announcement.title} />
        )}
        {onboardingRefinement && !isPersonalLearningService && (
          <ProfileRefinementSection
            question={onboardingRefinement.question}
            serviceSlug={service.configuration.slug}
          />
        )}
        {businessProgram && (
          <BusinessRoadmapSummary
            program={businessProgram}
            serviceSlug={service.configuration.slug}
          />
        )}
        {recordRequested && (
          <p className="notice" role="status">
            実践の記録は学習を始めてから利用できます。
          </p>
        )}
        <WeeklyActivitySection
          activities={activities}
          bunshinCount={bunshins.length}
          isBusinessDailyService={isBusinessDailyService}
          isPersonalLearningService={isPersonalLearningService}
          isDynamicLearning={isDynamicLearning}
          isPersonalLearningReady={isPersonalLearningReady}
          personalLearningPathHref={todayLearningHref}
          hasCurrentPractice={hasCurrentPractice}
          serviceSlug={service.configuration.slug}
        />
        <MemberFeatureLinks
          imageAvailable={imageAvailable}
          isBusinessDailyService={isBusinessDailyService}
          isPersonalLearningService={isPersonalLearningService}
          isDynamicLearning={isDynamicLearning}
          isPersonalLearningReady={isPersonalLearningReady}
          personalLearningPathHref={personalLearningPathHref}
          isServiceOperator={isServiceOperator}
          promptOnlyImages={promptOnlyImages}
          rewardsAvailable={Boolean(rewardsPilotAccess)}
          serviceSlug={service.configuration.slug}
          trackingLinkAvailable={trackingLinkAvailable}
          videoAvailable={videoAvailable}
        />
        {isServiceOperator && (
          <ServiceOperatorLinks
            isBusinessDailyService={isBusinessDailyService}
            serviceSlug={service.configuration.slug}
          />
        )}
        {membership.serviceRole === 'CONTENT_EDITOR' && !isPersonalLearningService && (
          <ContentEditorLinks
            isBusinessDailyService={isBusinessDailyService}
            serviceSlug={service.configuration.slug}
          />
        )}
        <ServiceHomeFooter
          contactEmail={service.configuration.contactEmail}
          operatorName={service.configuration.operatorName}
          poweredByEnabled={service.configuration.poweredByEnabled}
          serviceSlug={service.configuration.slug}
        />
      </article>
    </PublicShell>
  );
}
