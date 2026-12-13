import 'server-only';
import { createHash } from 'node:crypto';

export const aiTrainingConsentTextDigest = (text: string) =>
  createHash('sha256').update(text).digest('hex');

export function consentTextVersion(identity: { consentVersion: string; textDigest: string }) {
  return `TEXT_${aiTrainingConsentTextDigest(`${identity.consentVersion}: ${identity.textDigest}`)}`;
}

export function aiTrainingConsentVersions(policy: { version: string; text: string }) {
  const identity = {
    consentVersion: policy.version,
    textDigest: aiTrainingConsentTextDigest(policy.text),
  };
  return [identity.consentVersion, consentTextVersion(identity)];
}
