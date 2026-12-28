import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { I18nProvider } from '@/src/i18n/index';
import { AssignmentFormScreen } from '@/src/modules/assignments/screens/AssignmentFormScreen';
import { createAssignment } from '@/src/services/assignments/assignments-service';
import { getMeetingsByWeek } from '@/src/services/meetings/meetings-service';
import type { Meeting } from '@/src/types/meeting';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('firebase/firestore', () => ({ Timestamp: { fromDate: (date: Date) => date } }));
jest.mock('expo-router', () => {
  const router = { back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
  return { useLocalSearchParams: () => ({}), useRouter: () => router };
});
jest.mock('@/src/context/auth-context', () => {
  const user = { uid: 'u1' };
  return { useAuth: () => ({ user }) };
});
jest.mock('@/src/context/user-context', () => {
  const appUser = { uid: 'u1', role: 'admin', isActive: true, displayName: 'Ada' };
  return { useUser: () => ({ appUser, congregationId: 'c1', loadingProfile: false }) };
});
jest.mock('@/src/components/forms/DatePickerModal', () => ({ DatePickerModal: () => null }));
jest.mock('@/src/components/forms/UserSelectField', () => ({ UserSelectField: () => null }));
jest.mock('@/src/services/assignments/assignments-service', () => ({
  createAssignment: jest.fn(async () => undefined), newAssignmentRequestId: () => 'request',
}));
jest.mock('@/src/services/meetings/meetings-service', () => ({ getMeetingsByWeek: jest.fn() }));
jest.mock('@/src/services/users/users-service', () => ({
  getAllUsers: jest.fn(async () => [{ uid: 'u1', displayName: 'Ada', isActive: true }]),
}));
jest.mock('@/src/modules/cleaning/services/cleaning-service', () => ({ getCleaningGroups: jest.fn(async () => []) }));
jest.mock('@/src/modules/assignments/services/outgoing-talks.service', () => ({
  getScheduledOutgoingTalksForWeek: jest.fn(async () => []),
}));
jest.mock('@/src/utils/ui/alerts', () => ({ showAlert: jest.fn() }));

// El primer render carga los módulos de React Native que se piden bajo demanda.
jest.setTimeout(30_000);

const inDays = (days: number): Date => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
};
const meeting = (id: string, date: Date) => {
  const timestamp = { seconds: date.getTime() / 1000, toDate: () => date };
  return {
    id, title: 'Reunión', publicationStatus: 'published', startDate: timestamp, meetingDate: timestamp,
  } as unknown as Meeting;
};
const label = (date: Date) => date.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });

it('distingue cada reunión por su fecha y guarda la asignación en ese día', async () => {
  const [first, second] = [inDays(5), inDays(12)];
  jest.mocked(getMeetingsByWeek).mockResolvedValue([meeting('m1', first), meeting('m2', second)]);
  const view = await render(<AssignmentFormScreen />, { wrapper: I18nProvider });

  const chip = await waitFor(() => view.getByText(new RegExp(`^${label(second)} · Reunión`)));
  await fireEvent.press(chip);
  await fireEvent.press(view.getByText('Hospitalidad'));
  await fireEvent.press(view.getByText('Crear asignación'));

  await waitFor(() => expect(createAssignment).toHaveBeenCalled());
  const [, meetingId, assignment] = jest.mocked(createAssignment).mock.calls[0];
  expect([meetingId, assignment.dueDate]).toEqual(['m2', second]);
});
