/**
 * Usa el SDK real de Firestore en Node: el fallo depende de cómo serializa Timestamp.
 * @jest-environment node
 * @jest-environment-options {"customExportConditions": ["node", "require"]}
 */
import { getDocFromCache, getDocFromServer, Timestamp } from 'firebase/firestore';

import { getDashboardSummary } from '@/src/services/repositories/dashboard-summary-repository';
import { __setPersistentBlobStoreForTests } from '@/src/services/repositories/persistent-cache';
import { clearAllSessionCache } from '@/src/services/repositories/session-cache';

jest.mock('firebase/firestore', () => ({
  ...jest.requireActual('firebase/firestore'),
  getDocFromCache: jest.fn(),
  getDocFromServer: jest.fn(),
}));
jest.mock('@/src/lib/firebase/refs', () => ({ dashboardSummaryDocRef: jest.fn() }));
jest.mock('@/src/services/firebase/firestore-debug', () => ({ logFirestoreRead: jest.fn() }));

const storage = new Map<string, string>();
const date = Timestamp.fromDate(new Date(2026, 11, 27, 10));

beforeEach(() => {
  storage.clear();
  clearAllSessionCache();
  jest.clearAllMocks();
  __setPersistentBlobStoreForTests({
    maxEntryBytes: 250 * 1024,
    maxEntries: 300,
    getItem: async (key) => storage.get(key) ?? null,
    setItem: async (key, value) => { storage.set(key, value); },
    removeItems: async (keys) => { keys.forEach((key) => storage.delete(key)); },
    getAllKeys: async () => [...storage.keys()],
    multiGet: async (keys) => keys.map((key) => [key, storage.get(key) ?? null]),
  });
  jest.mocked(getDocFromCache).mockRejectedValue(new Error('miss'));
  jest.mocked(getDocFromServer).mockResolvedValue({
    exists: () => true,
    data: () => ({
      upcomingMeetings: [{ id: 'm1', startDate: date }],
      pendingAssignments: [{ id: 'a1', dueDate: date }],
    }),
  } as unknown as Awaited<ReturnType<typeof getDocFromServer>>);
});

it('keeps usable dates when the app is reopened before the summary expires', async () => {
  await getDashboardSummary('c1');
  // Cerrar la app borra la memoria y conserva el almacenamiento del dispositivo.
  clearAllSessionCache();
  const reopened = await getDashboardSummary('c1');

  expect(getDocFromServer).toHaveBeenCalledTimes(1);
  expect(reopened?.upcomingMeetings[0].startDate.toDate()).toEqual(date.toDate());
  expect(reopened?.pendingAssignments[0].dueDate.toDate()).toEqual(date.toDate());
});

it('reads the server again when a cached date is corrupt', async () => {
  await getDashboardSummary('c1');
  storage.forEach((raw, key) => storage.set(key, raw.replace(/"nanoseconds":0/g, '"nanoseconds":"x"')));
  clearAllSessionCache();

  const reopened = await getDashboardSummary('c1');

  expect(getDocFromServer).toHaveBeenCalledTimes(2);
  expect(reopened?.upcomingMeetings[0].startDate.toDate()).toEqual(date.toDate());
});
