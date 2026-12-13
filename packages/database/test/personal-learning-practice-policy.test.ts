import { describe, expect, it } from 'vitest';
import { allowsPersonalLearningPractice } from '../src/personal-learning-practice-policy';

const enrollment = '11111111-1111-4111-8111-111111111111';
const otherEnrollment = '22222222-2222-4222-8222-222222222222';
const dynamic = {
  moduleKey: 'AI_TRAINING_V1',
  trainingOperations: { notificationsEnabled: false, postponedReminderEnabled: false },
  personalLearningPilot: {
    enabled: true,
    learningMode: 'DYNAMIC_V1',
    enrollmentIds: [enrollment],
  },
};

describe('personal learning practice policy', () => {
  it('uses the dynamic pilot allowlist and honors its stop switch', () => {
    expect(allowsPersonalLearningPractice(dynamic, enrollment)).toBe(true);
    expect(allowsPersonalLearningPractice(dynamic, otherEnrollment)).toBe(false);
    expect(
      allowsPersonalLearningPractice(
        { ...dynamic, personalLearningPilot: { ...dynamic.personalLearningPilot, enabled: false } },
        enrollment,
      ),
    ).toBe(false);
  });

  it('keeps the existing policy requirement for legacy programs', () => {
    expect(allowsPersonalLearningPractice({}, enrollment)).toBe(false);
    expect(
      allowsPersonalLearningPractice(
        {
          personalLearningPracticePolicy: {
            enabled: true,
            version: 'LEARNER_PRACTICE_TOOL_INDEPENDENT_V1',
          },
        },
        enrollment,
      ),
    ).toBe(true);
  });
});
