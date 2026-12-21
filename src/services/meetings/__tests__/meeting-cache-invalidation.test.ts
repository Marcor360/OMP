import { httpsCallable, type HttpsCallableResult } from 'firebase/functions';

import {
  retryMeetingCleaningSync,
  updateMeetingAssignmentsByManager,
} from '@/src/services/meetings/manager-meetings-service';
import { setMeetingPublicationStatus } from '@/src/services/meetings/meeting-publish-service';
import { clearSessionCacheByPrefix } from '@/src/services/repositories/session-cache';

jest.mock('firebase/functions', () => ({ httpsCallable: jest.fn() }));
jest.mock('firebase/firestore', () => ({ Timestamp: class Timestamp {} }));
jest.mock('@/src/lib/firebase/app', () => ({ functions: {} }));
jest.mock('@/src/services/meetings/weekend-assignment-conflict-service', () => ({
  getScheduledOutgoingSpeakerIdsForWeek: jest.fn(),
  isWeekendMeeting: jest.fn(() => false),
}));
jest.mock('@/src/services/planning/planning-conflict-service', () => ({
  validateMeetingBeforeSaveWithPlanning: jest.fn(),
}));
jest.mock('@/src/services/repositories/session-cache', () => ({
  clearSessionCacheByPrefix: jest.fn(),
}));

const mockCallable = (impl: () => Promise<HttpsCallableResult<unknown>>) => {
  const callable = jest.fn(impl);
  jest.mocked(httpsCallable).mockReturnValue(Object.assign(callable, { stream: jest.fn() }));
  return callable;
};

describe('meeting callables invalidate cached meeting lists', () => {
  beforeEach(() => jest.clearAllMocks());

  it('clears meeting and midweek caches after an assignment-only save', async () => {
    const callable = mockCallable(async () => ({ data: { ok: true } }));

    await updateMeetingAssignmentsByManager({ congregationId: 'c1', meetingId: 'm1', sections: [] });

    expect(callable).toHaveBeenCalledWith(expect.objectContaining({ scope: 'assignments' }));
    expect(clearSessionCacheByPrefix).toHaveBeenCalledWith('query:meetings/c1/');
    expect(clearSessionCacheByPrefix).toHaveBeenCalledWith('query:midweek/c1/');
  });

  it('keeps the cache when the save fails', async () => {
    mockCallable(async () => {
      throw new Error('aborted');
    });

    await expect(
      updateMeetingAssignmentsByManager({ congregationId: 'c1', meetingId: 'm1', sections: [] })
    ).rejects.toThrow('aborted');
    expect(clearSessionCacheByPrefix).not.toHaveBeenCalled();
  });

  it('clears caches after publication changes and cleaning retries', async () => {
    mockCallable(async () => ({
      data: { ok: true, publicationStatus: 'published', assignedUserIds: [], errors: [] },
    }));
    await setMeetingPublicationStatus({ congregationId: 'c2', meetingId: 'm1', publicationStatus: 'published' });
    await retryMeetingCleaningSync('c3', 'm1');

    expect(clearSessionCacheByPrefix).toHaveBeenCalledWith('query:meetings/c2/');
    expect(clearSessionCacheByPrefix).toHaveBeenCalledWith('query:meetings/c3/');
  });
});
