/**
 * Usa el SDK real de Firestore en Node: el fallo depende de cómo serializa Timestamp.
 * @jest-environment node
 * @jest-environment-options {"customExportConditions": ["node", "require"]}
 */
import { Timestamp, type Query } from 'firebase/firestore';

import { getQueryCacheFirst } from '@/src/services/repositories/firestore-cache-first';
import { getPersistentCachedValue } from '@/src/services/repositories/persistent-cache';

jest.mock('@/src/services/firebase/firestore-debug', () => ({ logFirestoreRead: jest.fn() }));
jest.mock('@/src/services/repositories/persistent-cache', () => ({
  getPersistentCachedValue: jest.fn(),
}));

it('restores the dates of a persisted query at any depth', async () => {
  const startDate = Timestamp.fromMillis(1_766_000_000_123);
  const meetings = [{ id: 'm1', endDate: null, sections: [{ startDate }] }];
  jest.mocked(getPersistentCachedValue).mockResolvedValue(JSON.parse(JSON.stringify(meetings)));

  const [meeting] = await getQueryCacheFirst<typeof meetings>({
    cacheKey: 'meetings',
    query: {} as Query,
    mapSnapshot: () => [],
  });

  expect(meeting).toEqual(meetings[0]);
  expect(meeting.sections[0].startDate).toBeInstanceOf(Timestamp);
  expect(meeting.sections[0].startDate.toDate()).toEqual(startDate.toDate());
});
