import { clearSessionCacheByPrefix } from '@/src/services/repositories/session-cache';

/**
 * Meeting callables mutate meetings on the server, so cached meeting lists
 * (including the 60s management list) must be dropped after a successful call.
 */
export const invalidateMeetingQueries = (congregationId: string): void => {
  clearSessionCacheByPrefix(`query:meetings/${congregationId}/`);
  clearSessionCacheByPrefix(`query:midweek/${congregationId}/`);
};
