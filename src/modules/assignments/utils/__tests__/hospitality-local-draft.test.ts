import {
  draftNamespace, latestPlanningDraft, planningDraftKey, readPlanningDraft, writePlanningDraft,
  type LocalPlanningDraft,
} from '../hospitality-local-draft';

const mockStorage = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (key: string) => mockStorage.get(key) ?? null,
  getAllKeys: async () => [...mockStorage.keys()],
  setItem: async (key: string, value: string) => { mockStorage.set(key, value); },
  removeItem: async (key: string) => { mockStorage.delete(key); },
}));

it('recovers the newest local edit for this account and congregation, then clears only that list', async () => {
  const ns = draftNamespace('user/a', 'cong');
  const options = { microphoneThree: false, attendantExtra: false };
  const draft: LocalPlanningDraft = { start: '2027-01-01', end: '2027-01-31', scheduleId: null,
    baseTitle: '', title: 'Enero', baseOptions: options, optionalRoles: options, edits: [], savedAt: 1 };
  const key = planningDraftKey(ns, draft);
  const older = { ...draft, scheduleId: 'existing' };
  await writePlanningDraft(planningDraftKey(ns, older), older);
  const latest = { ...draft, savedAt: 2, title: 'Enero revisado' };
  await Promise.all([writePlanningDraft(key, draft), writePlanningDraft(key, latest)]);
  expect(await latestPlanningDraft(ns)).toEqual([latest, older]);
  expect(await latestPlanningDraft(draftNamespace('user/b', 'cong'))).toEqual([]);
  expect(await latestPlanningDraft(draftNamespace('user/a', 'other'))).toEqual([]);
  await writePlanningDraft(key, null);
  expect(await readPlanningDraft(key)).toBeNull();
  expect(await latestPlanningDraft(ns)).toEqual([older]);
});
