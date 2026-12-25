import { Timestamp } from 'firebase/firestore';

import { getHospitalityScheduleItem, getPublishedHospitalityItemsForUser } from '@/src/services/hospitality-microphones/hospitality-microphones-service';
import { getQueryCacheFirst } from '@/src/services/repositories/firestore-cache-first';
import type { HospitalityScheduleItem } from '@/src/types/hospitality-microphones';
import { getMonthBounds } from '@/src/utils/dates/month-range';
import { getAssignmentById, getMeetingPanelAssignments } from '../assignments.service';

jest.mock('@/src/lib/firebase/app', () => ({ db: {} }));
jest.mock('@/src/lib/firebase/refs', () => ({ assignmentDocRef: jest.fn(), congregationMeetingsCollectionRef: jest.fn() }));
jest.mock('@/src/services/repositories/firestore-cache-first', () => ({ getQueryCacheFirst: jest.fn() }));
jest.mock('@/src/services/hospitality-microphones/hospitality-microphones-service', () => ({
  getPublishedHospitalityItemsForUser: jest.fn(), getHospitalityScheduleItem: jest.fn(),
}));
jest.mock('firebase/firestore', () => ({
  Timestamp: class Timestamp {
    private readonly date: Date;
    constructor(date: Date) { this.date = date; }
    static fromDate(date: Date) { return new Timestamp(date); }
    static now() { return new Timestamp(new Date()); }
    toDate() { return this.date; }
    toMillis() { return this.date.getTime(); }
  },
  collectionGroup: jest.fn(), collection: jest.fn(), query: jest.fn(), orderBy: jest.fn(), limit: jest.fn(),
  where: jest.fn((...filter: unknown[]) => filter),
}));

const { where } = jest.requireMock('firebase/firestore') as { where: jest.Mock };
const read = getQueryCacheFirst as jest.Mock;
const listItems = jest.mocked(getPublishedHospitalityItemsForUser);

const day = (value: number) => Timestamp.fromDate(new Date(2026, 11, value));
const docOf = (id: string, data: object, parent?: object) => ({ id, data: () => data, ref: { parent: { parent } } });
const meeting = (id: string, dayOfMonth: number, uid: string) => docOf(id, {
  type: 'weekend', meetingDate: day(dayOfMonth), publicationStatus: 'published',
  sections: [{ sectionKey: 's', title: 'Programa', isEnabled: true, assignments: [{
    assignmentKey: 'reader', title: 'Lector', assignmentScope: 'internal',
    assignees: [{ id: 'p', assigneeType: 'registeredUser', assigneeUserId: uid, assigneeNameSnapshot: 'Persona' }],
  }] }],
});
const listItem = (dayKey: string): HospitalityScheduleItem => ({
  id: `item-${dayKey}`, scheduleId: 'list', congregationId: 'c1', meetingDate: dayKey, meetingType: 'weekend',
  roleKey: 'microphoneOne', roleLabel: 'Micrófono 1', userId: 'u1', userNameSnapshot: 'Persona', status: 'scheduled',
} as HospitalityScheduleItem);

const options = { congregationId: 'c1', uid: 'u1', bounds: getMonthBounds(new Date(2026, 11, 10)) };

beforeEach(() => {
  jest.clearAllMocks();
  read.mockImplementation(async ({ cacheKey, mapSnapshot }) => mapSnapshot({
    docs: cacheKey.includes('/published-meetings/')
      ? [meeting('mine', 5, 'u1'), meeting('theirs', 12, 'u2')]
      : [
          docOf('task', { title: 'Tarea', assignedToUid: 'u1', dueDate: day(19) }, { id: 'draft', parent: { id: 'meetings' } }),
          // Fecha guardada como objeto simple por versiones anteriores del formulario.
          docOf('old-task', { title: 'Antigua', assignedToUid: 'u1', dueDate: { seconds: day(5).toMillis() / 1000, nanoseconds: 0 } },
            { id: 'mine', parent: { id: 'meetings' } }),
          docOf('last-month', { title: 'Pasada', assignedToUid: 'u1', dueDate: Timestamp.fromDate(new Date(2026, 10, 19)) },
            { id: 'draft', parent: { id: 'meetings' } }),
          docOf('loose', { title: 'Suelta', assignedToUid: 'u1', dueDate: day(19) }, { id: 'c1', parent: { id: 'congregations' } }),
        ],
  }));
  listItems.mockResolvedValue([listItem('2026-12-12'), listItem('2026-12-26')]);
});

it('returns only the parts of the person, once each', async () => {
  const ids = (await getMeetingPanelAssignments(options)).map(({ id }) => id).sort();
  // El 12 ya tiene reunión publicada: manda su programa, no la lista.
  expect(ids).toEqual(['hospitality-list:list:item-2026-12-26', 'mine:reader', 'old-task', 'task']);
});

it('takes the meeting type from the meeting, not from the weekday', async () => {
  read.mockImplementation(async ({ cacheKey, mapSnapshot }) => mapSnapshot({
    docs: cacheKey.includes('/published-meetings/')
      ? [meeting('tuesday', 8, 'u2')]
      : [
          docOf('published', { assignedToUid: 'u1', dueDate: day(8) }, { id: 'tuesday', parent: { id: 'meetings' } }),
          docOf('draft', { assignedToUid: 'u1', dueDate: day(9), meetingType: 'weekend' }, { id: 'hidden', parent: { id: 'meetings' } }),
        ],
  }));
  listItems.mockResolvedValue([]);
  expect((await getMeetingPanelAssignments(options)).map(({ meetingType }) => meetingType)).toEqual(['weekend', 'weekend']);
});

it('asks Firestore only for published meetings of the month and for own assignments', async () => {
  await getMeetingPanelAssignments({ ...options, cleaningGroupId: 'g1' });

  expect(read).toHaveBeenCalledTimes(3);
  expect(where).toHaveBeenCalledWith('publicationStatus', '==', 'published');
  expect(where).toHaveBeenCalledWith('meetingDate', '>=', Timestamp.fromDate(options.bounds.startDate));
  expect(where).toHaveBeenCalledWith('meetingDate', '<=', Timestamp.fromDate(options.bounds.endDate));
  expect(where).toHaveBeenCalledWith('assignedToUid', '==', 'u1');
  expect(where).toHaveBeenCalledWith('cleaningGroupId', '==', 'g1');
});

it('opens a post from a published list without reading its meeting', async () => {
  jest.mocked(getHospitalityScheduleItem).mockResolvedValue(listItem('2026-12-26'));
  const assignment = await getAssignmentById({ congregationId: 'c1', assignmentId: 'hospitality-list:list:item-2026-12-26' });

  expect(getHospitalityScheduleItem).toHaveBeenCalledWith({ congregationId: 'c1', scheduleId: 'list', itemId: 'item-2026-12-26' });
  expect(assignment).toMatchObject({ title: 'Micrófono 1', meetingType: 'weekend' });
});
