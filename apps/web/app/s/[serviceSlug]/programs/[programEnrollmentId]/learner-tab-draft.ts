import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const empty = () => null;

export function useLearnerTabDraft(key: string | null) {
  return useSyncExternalStore(
    subscribe,
    () => {
      try {
        return key ? sessionStorage.getItem(key) : null;
      } catch {
        return null;
      }
    },
    empty,
  );
}

export function writeTabDraft(key: string | null, value: string | null) {
  if (!key) return false;
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
