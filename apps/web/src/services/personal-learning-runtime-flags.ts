import 'server-only';
import { getServerEnvironment } from '@bunshin/config';

export function personalLearningPilotEnabled() {
  return (
    process.env['PERSONAL_LEARNING_PILOT'] === 'true' &&
    (getServerEnvironment().APP_ENV !== 'production' ||
      process.env['PERSONAL_LEARNING_PRODUCTION_CLOSED_PILOT'] === 'true')
  );
}

export function personalLearningRequestEnabled() {
  return (
    process.env['PERSONAL_LEARNING_REQUEST_INTAKE'] === 'true' &&
    ['development', 'staging', 'production'].includes(getServerEnvironment().APP_ENV)
  );
}
