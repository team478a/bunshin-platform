import 'server-only';
import {
  parsePersonalLearningPreparationAuthority,
  readManaberuProductionEvaluation,
  type PersonalLearningCallAdmissionPolicy,
} from '@bunshin/application';
import { ApplicationError } from '@bunshin/shared';

type Scope = { workspaceId: string; groupId: string; programEnrollmentId: string };

/** Only the private evaluation group uses a projected policy. Normal Programs retain theirs. */
export function isolatedEvaluationAdmission(
  scope: Scope,
  base: PersonalLearningCallAdmissionPolicy | null,
  operation: 'LESSON' | 'ASSESSMENT',
  now = new Date(),
) {
  const env = process.env;
  const isolatedProgram = env['MANABERU_ISOLATED_PREPARATION_PROGRAM_ID'];
  if (env['APP_ENV'] !== 'production' || env['VERCEL_ENV'] !== 'production' || !isolatedProgram)
    return null;
  let configuration: unknown;
  try {
    configuration = JSON.parse(env['PERSONAL_LEARNING_PRODUCTION_PREPARATION'] ?? 'null');
  } catch {
    return null;
  }
  const authority = parsePersonalLearningPreparationAuthority(configuration);
  if (authority?.workspaceId !== scope.workspaceId || authority.groupId !== scope.groupId)
    return null;
  if (
    !base ||
    base.workspaceId !== scope.workspaceId ||
    base.groupId === scope.groupId ||
    base.serviceProgramId === isolatedProgram ||
    authority.serviceProgramId !== isolatedProgram ||
    env['MANABERU_PRODUCTION_EVALUATION_ENROLLMENT_ID'] !== scope.programEnrollmentId ||
    !readManaberuProductionEvaluation(env, now, isolatedProgram, scope.programEnrollmentId)
  )
    throw new ApplicationError(
      'CONFIGURATION_ERROR',
      'production evaluation authorization unavailable',
    );

  return {
    ...base,
    ...authority,
    ...(operation === 'LESSON' ? { lessonOutput: 'INTERACTIVE_V1' as const } : {}),
  };
}
