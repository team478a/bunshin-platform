import { ExternalGrantsHarness } from './external-grants-harness';
import { OAuthConsentCard } from '../../../apps/web/app/oauth/consent/card';
import { ServiceLineBroadcastEditor } from '../../../apps/web/app/s/[serviceSlug]/manage/line/service-line-broadcast-editor';
import { ServiceSettingsEditor } from '../../../apps/web/app/s/[serviceSlug]/manage/settings/service-settings-editor';
import { WeeklyReportDeliveryEditor } from '../../../apps/web/app/s/[serviceSlug]/manage/weekly-report/weekly-report-delivery-editor';
import { serviceSettingsFixture } from '../../../apps/web/test/service-settings-fixture';
import { UsagePolicyHarness } from './usage-guidance-policy-harness';
import { RoadmapPolicyHarness } from './roadmap-policy-harness';
import { RecommendationPolicyHarness } from './recommendation-policy-harness';
import { HassyAutomationGuide } from '../../../apps/web/app/ui/hassy-automation-guide/card';
import { ActivitySupportHarness } from './activity-support-harness';
import { ReferralManagementHarness } from './referral-management-harness';
// Local browser harness only. No production route, credentials, DB or Provider.
import { createRoot } from 'react-dom/client';
import { GrowthHarness } from './growth-harness';
import { LearningCandidateCard } from '../../../apps/web/app/s/[serviceSlug]/programs/[programEnrollmentId]/learning-request/candidate-card';
import { lessonWish, lessonCandidate } from './lesson-fixture';
import {
  practiceFixture,
  interactivePracticeFixture,
  supportedPracticeFixture,
  verifiedPracticeFixture,
} from './practice-fixture';
import { PersonalLearningPilotCard } from '../../../apps/web/app/s/[serviceSlug]/programs/[programEnrollmentId]/personal-learning-pilot-card';
import { InternalPreparationCard } from '../../../apps/web/app/s/[serviceSlug]/manage/programs/personal-learning-preparation/internal-card';
import { DefinitionReviewCard } from '../../../apps/web/app/s/[serviceSlug]/manage/programs/learning-definition-review/card';
import { ServiceOverviewCard } from '../../../apps/web/app/s/[serviceSlug]/manage/improvement-overview/card';
import { AiTrainingCard } from '../../../apps/web/app/s/[serviceSlug]/programs/[programEnrollmentId]/ai-training-card';
import '../../../apps/web/app/styles.css';
import { PersonalLearningRequestCard } from '../../../apps/web/app/s/[serviceSlug]/programs/[programEnrollmentId]/learning-request/card';
import { ServiceNotFoundCard } from '../../../apps/web/app/s/[serviceSlug]/service-not-found-card';

createRoot(document.getElementById('root')!).render(
  new URLSearchParams(window.location.search).has('oauth-consent') ? (
    <main className="public-shell">
      <div className="public-shell__content public-shell__content--narrow">
        <OAuthConsentCard
          view={{
            authorizationId: 'synthetic-authorization',
            clientName: 'テスト用アプリ',
            account: 'synthetic@example.invalid',
            scopes: ['openid', 'email', 'profile'],
            callbackOrigin: 'https://client.example.invalid',
          }}
        />
      </div>
    </main>
  ) : new URLSearchParams(window.location.search).has('service-not-found') ? (
    <main className="public-shell">
      <div className="public-shell__content public-shell__content--narrow">
        <ServiceNotFoundCard serviceSlug="manaberu-style" />
      </div>
    </main>
  ) : new URLSearchParams(window.location.search).has('line-broadcast') ? (
    <main className="app-page">
      <ServiceLineBroadcastEditor serviceSlug="social-a" serviceName="テスト用ハッシー" />
    </main>
  ) : new URLSearchParams(window.location.search).has('routine-service-settings') ? (
    <main className="app-page">
      <ServiceSettingsEditor
        serviceSlug="social-a"
        value={
          serviceSettingsFixture(
            new URLSearchParams(window.location.search).has('routine-business-free'),
          ).configuration
        }
        visualCharacters={[]}
        audioTracks={[]}
      />
    </main>
  ) : new URLSearchParams(window.location.search).has('routine-weekly-settings') ? (
    <main className="app-page">
      <WeeklyReportDeliveryEditor
        serviceSlug="social-a"
        initialSetting={{ enabled: false, weekday: 'MONDAY', localTime: '09:00' }}
        lineReady={false}
      />
    </main>
  ) : new URLSearchParams(window.location.search).has('external-grants') ? (
    <ExternalGrantsHarness />
  ) : new URLSearchParams(window.location.search).has('usage-guidance-policy') ? (
    <UsagePolicyHarness />
  ) : new URLSearchParams(window.location.search).has('roadmap-policy') ? (
    <RoadmapPolicyHarness />
  ) : new URLSearchParams(window.location.search).has('recommendation-policy') ? (
    <RecommendationPolicyHarness />
  ) : new URLSearchParams(window.location.search).has('automation-guide') ? (
    <main style={{ maxWidth: 720, margin: 'auto', padding: 16 }}>
      <HassyAutomationGuide />
    </main>
  ) : new URLSearchParams(window.location.search).has('activity-support') ? (
    <ActivitySupportHarness />
  ) : new URLSearchParams(window.location.search).has('referral-management') ? (
    <ReferralManagementHarness />
  ) : new URLSearchParams(window.location.search).has('member-growth') ? (
    <GrowthHarness />
  ) : new URLSearchParams(window.location.search).has('simple-start') ? (
    <PersonalLearningRequestCard
      simpleStart
      dynamicMode
      endpoint="/api/synthetic/simple-wish"
      candidateEndpoint="/api/synthetic/simple-candidate"
      practiceEndpoint="/api/synthetic/simple-practice"
      initial={new URLSearchParams(window.location.search).has('resume') ? lessonWish : null}
      initialPractice={{
        allowed: true,
        current: new URLSearchParams(window.location.search).has('resume')
          ? new URLSearchParams(window.location.search).has('interactive')
            ? interactivePracticeFixture
            : practiceFixture
          : null,
      }}
    />
  ) : new URLSearchParams(window.location.search).has('practice') ? (
    <PersonalLearningRequestCard
      endpoint="/api/synthetic/wish"
      initial={lessonWish}
      initialCandidate={practiceFixture.candidate}
      conversationEndpoint="/api/synthetic/conversation"
      initialConversation={{
        threadId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        requestId: lessonWish.id,
        requestRevision: lessonWish.revision,
        messages: [
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            operationId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
            role: 'USER',
            text: 'AIでお店の紹介を練習したい',
            status: 'READY',
            createdAt: '2026-10-12T00:00:00Z',
            promptVersion: null,
            responseStatus: null,
          },
          {
            id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
            operationId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
            role: 'ASSISTANT',
            text: '紹介文の見出しを一緒に考えましょう。',
            status: 'READY',
            createdAt: '2026-10-12T00:00:01Z',
            promptVersion: 'synthetic-conversation-v1',
            responseStatus: 'ANSWER',
          },
        ],
        sharedAt: null,
      }}
      practiceEndpoint="/api/synthetic/practice"
      initialPractice={{
        allowed: !new URLSearchParams(window.location.search).has('stopped'),
        current: new URLSearchParams(window.location.search).has('resume')
          ? new URLSearchParams(window.location.search).has('verified')
            ? verifiedPracticeFixture
            : new URLSearchParams(window.location.search).has('support')
              ? supportedPracticeFixture
              : new URLSearchParams(window.location.search).has('interactive')
                ? interactivePracticeFixture
                : practiceFixture
          : null,
      }}
    />
  ) : new URLSearchParams(window.location.search).has('lesson-candidate') ? (
    <LearningCandidateCard
      endpoint="/api/synthetic/lesson-candidate"
      request={lessonWish}
      initial={
        new URLSearchParams(window.location.search).has('confirmed')
          ? { ...lessonCandidate, confirmedAt: '2026-10-13T00:00:00Z' }
          : null
      }
    />
  ) : new URLSearchParams(window.location.search).has('training-setup') ? (
    <AiTrainingCard
      serviceSlug="synthetic"
      initialState={{
        enrollmentId: 'synthetic',
        programName: '合成研修',
        enrollmentStatus: 'ACTIVE',
        startsAt: '2026-10-12T00:00:00Z',
        endsAt: null,
        profile: null,
        goal: null,
        action: null,
      }}
    />
  ) : new URLSearchParams(window.location.search).has('learning-request') ? (
    <PersonalLearningRequestCard
      endpoint="/api/services/synthetic/learning-request"
      dynamicMode={new URLSearchParams(window.location.search).has('illustrated-reference')}
      verifiedOperationMaterials={new URLSearchParams(window.location.search).has(
        'illustrated-reference',
      )}
      initial={
        new URLSearchParams(window.location.search).has('resume')
          ? {
              id: 'synthetic',
              revision: 1,
              createdAt: '2026-10-12T00:00:00Z',
              originalText: 'AIで発表の練習をしたい',
              deviceType: 'PC',
              toolDescription: null,
              experienceDescription: null,
              currentPosition: '発表の資料を作った',
            }
          : null
      }
    />
  ) : new URLSearchParams(window.location.search).has('improvement-overview') ? (
    <ServiceOverviewCard
      endpoint="/api/services/synthetic/improvement-overview"
      packages={['SOCIAL', 'TRAINING']}
      weeks={['2026-10-05', '2026-09-28']}
    />
  ) : new URLSearchParams(window.location.search).has('definition-review') ? (
    <DefinitionReviewCard serviceSlug="synthetic" />
  ) : new URLSearchParams(window.location.search).has('internal-preparation') ? (
    <InternalPreparationCard serviceSlug="synthetic" />
  ) : (
    <PersonalLearningPilotCard serviceSlug="synthetic" enrollmentId="synthetic" />
  ),
);
