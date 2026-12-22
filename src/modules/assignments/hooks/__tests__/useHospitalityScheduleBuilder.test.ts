import { act, renderHook } from '@testing-library/react-native';

import { getPlanningAvailability } from '@/src/services/hospitality-microphones/planning-availability';
import { getHospitalityScheduleItems, getHospitalitySchedules } from '@/src/services/hospitality-microphones/hospitality-microphones-service';
import { getMeetingsByWeek } from '@/src/services/meetings/meetings-service';
import { getActiveCongregationUsers } from '@/src/services/users/active-users-service';
import { formatDateKey } from '@/src/utils/dates/date-key';
import { confirmAlert } from '@/src/utils/ui/alerts';
import { useHospitalityScheduleBuilder } from '../useHospitalityScheduleBuilder';

const mockStorage = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (key: string) => mockStorage.get(key) ?? null,
  getAllKeys: async () => [...mockStorage.keys()],
  setItem: async (key: string, value: string) => { mockStorage.set(key, value); },
  removeItem: async (key: string) => { mockStorage.delete(key); },
}));
jest.mock('firebase/firestore', () => ({ Timestamp: class Timestamp {} }));
jest.mock('@/src/context/user-context', () => {
  const user = { appUser: { role: 'admin', isActive: true }, congregationId: 'c', uid: 'admin' };
  return { useUser: () => user };
});
jest.mock('@/src/i18n', () => {
  const i18n = { locale: 'es-MX', t: (key: string) => key };
  return { useI18n: () => i18n };
});
jest.mock('@/src/utils/permissions/permissions', () => ({
  canEditHospitalityAssignments: () => true,
  canManageHospitalityMicrophones: () => true,
}));
jest.mock('@/src/utils/ui/alerts', () => ({ confirmAlert: jest.fn(), showAlert: jest.fn() }));
jest.mock('@/src/services/hospitality-microphones/hospitality-microphones-service', () => ({
  getHospitalitySchedules: jest.fn(), getHospitalityScheduleItems: jest.fn(),
}));
jest.mock('@/src/services/hospitality-microphones/planning-availability', () => ({ getPlanningAvailability: jest.fn() }));
jest.mock('@/src/services/meetings/meetings-service', () => ({ getMeetingsByWeek: jest.fn() }));
jest.mock('@/src/services/users/active-users-service', () => ({ getActiveCongregationUsers: jest.fn() }));

const meetingDate = formatDateKey(new Date());
const brother = (uid: string) => ({
  uid, displayName: uid, congregationId: 'c', isActive: true, isElder: true, isMinisterialServant: false,
  participation: { roles: ['microphone'], monthlyLimit: 4 },
});
const availability = (absent: string[] = []) => ({
  history: [], outgoingTalks: [],
  unavailable: absent.map(userId => ({ userId, startDate: meetingDate, endDate: meetingDate })),
});

const setup = async () => {
  const { result } = await renderHook(() => useHospitalityScheduleBuilder());
  await act(async () => undefined);
  await act(async () => { await result.current.actions.loadCurrentRange(true); });
  return result;
};

beforeEach(() => {
  mockStorage.clear();
  jest.mocked(getHospitalitySchedules).mockResolvedValue([]);
  jest.mocked(getHospitalityScheduleItems).mockResolvedValue([]);
  jest.mocked(getMeetingsByWeek).mockResolvedValue([{ id: 'm', title: 'Reunión', type: 'weekend', meetingDate }] as never);
  jest.mocked(getActiveCongregationUsers).mockResolvedValue(['a', 'b', 'c'].map(brother) as never);
  jest.mocked(getPlanningAvailability).mockResolvedValue(availability() as never);
  jest.mocked(confirmAlert).mockResolvedValue(true);
});

it('redoes automatic picks with fresh absences and keeps the manual pick', async () => {
  const result = await setup();
  expect(result.current.rows[0].assignments).toMatchObject({ microphoneOne: 'a', microphoneTwo: 'b' });

  await act(async () => result.current.picker.open(result.current.rows[0], 'microphoneOne'));
  await act(async () => result.current.picker.select(brother('c') as never));
  expect(result.current.progress.automaticCount).toBe(1);

  jest.mocked(getPlanningAvailability).mockResolvedValue(availability(['b', 'c']) as never);
  await act(async () => { result.current.actions.redoAutomatic(); });

  expect(result.current.rows[0].assignments).toMatchObject({ microphoneOne: 'c', microphoneTwo: 'a' });
  expect(result.current.rows[0].automatic).toEqual({ microphoneTwo: true });
  expect(result.current.state.draftNotice).toBe('hospitality.redoAutomaticReady');
});

it('changes nothing when the confirmation is cancelled', async () => {
  const result = await setup();
  const before = result.current.rows;
  jest.mocked(confirmAlert).mockResolvedValue(false);
  await act(async () => { result.current.actions.redoAutomatic(); });
  expect(result.current.rows).toBe(before);
});

it('keeps a proposed person fixed after picking them by hand', async () => {
  const result = await setup();
  await act(async () => result.current.picker.open(result.current.rows[0], 'microphoneOne'));
  await act(async () => result.current.picker.select(brother('a') as never));
  expect(result.current.rows[0].automatic).toEqual({ microphoneTwo: true });
});
