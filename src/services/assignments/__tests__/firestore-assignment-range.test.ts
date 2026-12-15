import { Timestamp } from 'firebase/firestore';

import { getDocumentCacheFirst, getQueryCacheFirst } from '@/src/services/repositories/firestore-cache-first';
import { firestoreAssignmentRepository } from '@/src/services/repositories/firestore/firestore-assignment-repository';

jest.mock('firebase/functions', () => ({ httpsCallable: jest.fn() }));
jest.mock('@/src/services/assignments/pending-assignment-store', () => ({
  forgetAssignmentIntent: jest.fn(),
  rememberAssignmentIntent: jest.fn(),
}));
jest.mock('@/src/lib/firebase/app', () => ({ db: {}, functions: {} }));
jest.mock('@/src/lib/firebase/refs', () => ({
  assignmentDocRef: jest.fn(),
  congregationMeetingsCollectionRef: jest.fn(),
  meetingAssignmentsCollectionRef: jest.fn(),
}));
jest.mock('firebase/firestore', () => ({
  Timestamp: { fromDate: (value: Date) => ({ toMillis: () => value.getTime() }) },
  limit: jest.fn(),
  orderBy: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
}));
jest.mock('@/src/services/repositories/firestore-cache-first', () => ({
  getDocumentCacheFirst: jest.fn(),
  getQueryCacheFirst: jest.fn(),
}));

const read = jest.mocked(getQueryCacheFirst);
const date = (day: number) => new Date(Date.UTC(2027, 0, day));
const options = { userUid: 'u1', status: 'pending' as const };

afterEach(() => jest.resetAllMocks());

it('reuses the fallback query for overlapping ranges and filters results for each range', async () => {
  const fallbackReads = new Map<string, unknown[]>();
  let misses = 0;
  read.mockImplementation(async ({ cacheKey }) => {
    if (cacheKey.includes('/meeting-ids/')) return ['meeting1'];
    if (!cacheKey.includes('/range-fallback/')) throw { code: 'failed-precondition' };
    if (!fallbackReads.has(cacheKey)) {
      misses += 1;
      fallbackReads.set(cacheKey, [
        { id: 'first', dueDate: Timestamp.fromDate(date(4)) },
        { id: 'second', dueDate: Timestamp.fromDate(date(6)) },
      ]);
    }
    return fallbackReads.get(cacheKey);
  });

  await expect(firestoreAssignmentRepository.getByRange('c1', date(1), date(5), options))
    .resolves.toMatchObject([{ id: 'first' }]);
  await expect(firestoreAssignmentRepository.getByRange('c1', date(3), date(8), options))
    .resolves.toMatchObject([{ id: 'first' }, { id: 'second' }]);
  expect(misses).toBe(1);

  await firestoreAssignmentRepository.getByRange('c1', date(3), date(8), {
    ...options, userUid: 'u2',
  });
  expect(misses).toBe(2);
});

it('propagates permission failures without attempting the broader fallback', async () => {
  const error = { code: 'permission-denied' };
  read.mockResolvedValueOnce(['meeting1']).mockRejectedValueOnce(error);

  await expect(firestoreAssignmentRepository.getByRange('c1', date(1), date(5), options))
    .rejects.toBe(error);
  expect(read).toHaveBeenCalledTimes(2);
});

it('rejects an invalid date range without issuing a Firestore read', async () => {
  await expect(firestoreAssignmentRepository.getByRange('c1', date(9), date(2), options))
    .rejects.toThrow(RangeError);
  await expect(firestoreAssignmentRepository.getByRange('c1', new Date(NaN), date(2), options))
    .rejects.toThrow(RangeError);
  expect(read).not.toHaveBeenCalled();
});

it('limits simultaneous meeting reads and preserves results across batches', async () => {
  const ids = Array.from({ length: 21 }, (_, index) => 'meeting-' + index);
  let active = 0;
  let peak = 0;
  read.mockImplementation(async ({ cacheKey }) => {
    if (cacheKey.includes('/meeting-ids/')) return ids;
    active += 1;
    peak = Math.max(active, peak);
    await Promise.resolve();
    active -= 1;
    const meetingId = cacheKey.split('/meeting/')[1].split('/')[0];
    return [{ id: meetingId, dueDate: Timestamp.fromDate(date(4)) }];
  });

  const assignments = await firestoreAssignmentRepository.getByRange('c1', date(1), date(5), options);
  expect(assignments.map(assignment => assignment.id).sort()).toEqual([...ids].sort());
  expect(peak).toBe(8);
  expect(read).toHaveBeenCalledTimes(22);
});

it('stops the fallback lookup after the first matching batch and avoids re-reading a confirmed missing hint', async () => {
  const ids = ['missing-hint', ...Array.from({ length: 20 }, (_, index) => 'meeting-' + index)];
  read.mockResolvedValueOnce(ids);
  const documentRead = jest.mocked(getDocumentCacheFirst);
  documentRead.mockImplementation(async ({ cacheKey }) =>
    cacheKey.includes('/meeting/meeting-2/') ? { id: 'assignment-1' } : null
  );

  await expect(firestoreAssignmentRepository.getById('c1', 'assignment-1', 'missing-hint'))
    .resolves.toMatchObject({ id: 'assignment-1' });
  expect(documentRead).toHaveBeenCalledTimes(9);
  expect(documentRead.mock.calls.filter(([args]) => args.cacheKey.includes('/meeting/missing-hint/'))).toHaveLength(1);
  expect(documentRead.mock.calls.some(([args]) => args.cacheKey.includes('/meeting/meeting-19/'))).toBe(false);
});
