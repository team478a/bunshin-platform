import 'server-only';
import { getServerEnvironment } from '@bunshin/config';
import { parsePersonalLearningPreparationAuthority } from '@bunshin/application';

/** Presentation gate only: the existing HTTP and repository gates remain authoritative. */
export function programPreparationTarget(service: { workspaceId: string; serviceId: string }) {
  if (
    !['production', 'staging', 'development'].includes(getServerEnvironment().APP_ENV) ||
    process.env['PERSONAL_LEARNING_PILOT_OPERATIONS'] !== 'true'
  )
    return null;
  let raw: unknown;
  try {
    raw = JSON.parse(process.env['PERSONAL_LEARNING_PRODUCTION_PREPARATION'] ?? 'null');
  } catch {
    return null;
  }
  const authority = parsePersonalLearningPreparationAuthority(raw);
  if (
    !authority ||
    authority.workspaceId !== service.workspaceId ||
    authority.groupId !== service.serviceId
  )
    return null;
  return authority.serviceProgramId;
}

export function isolatedPilotPreparationAllowed(programId: string) {
  return (
    getServerEnvironment().APP_ENV === 'production' &&
    process.env['VERCEL_ENV'] === 'production' &&
    process.env['MANABERU_ISOLATED_PREPARATION_PROGRAM_ID'] === programId
  );
}

/** Only an explicitly isolated production Program may be prepared while other Pilots run. */
export function pilotPreparationWritesAllowed(programId: string) {
  return (
    isolatedPilotPreparationAllowed(programId) ||
    (process.env['PERSONAL_LEARNING_PILOT'] !== 'true' &&
      process.env['PERSONAL_LEARNING_PRODUCTION_CLOSED_PILOT'] !== 'true')
  );
}
