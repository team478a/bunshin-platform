import { LEARNING_CANDIDATE_POLICY } from '@bunshin/application';
import {
  personalLearningDynamicProgramAllows,
  personalLearningMode,
} from '@bunshin/capability-training';

export function allowsPersonalLearningPractice(settings: unknown, enrollmentId: string) {
  if (personalLearningMode(settings) === 'DYNAMIC_V1')
    return personalLearningDynamicProgramAllows(settings, enrollmentId);
  const policy = (
    settings as { personalLearningPracticePolicy?: { enabled?: unknown; version?: unknown } } | null
  )?.personalLearningPracticePolicy;
  return policy?.enabled === true && policy.version === LEARNING_CANDIDATE_POLICY;
}
