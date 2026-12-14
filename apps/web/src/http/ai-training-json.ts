import { ApplicationError } from '@bunshin/shared';
import type { ZodType } from 'zod';

export async function parseTrainingJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new ApplicationError('VALIDATION_ERROR', 'invalid JSON body');
  }
  const parsed = await schema.safeParseAsync(body);
  if (!parsed.success) throw new ApplicationError('VALIDATION_ERROR', 'invalid training request');
  return parsed.data;
}
