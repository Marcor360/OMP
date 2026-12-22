import type { ParticipationRole } from '@/functions/src/shared/participation';
import type { HospitalityRoleKey } from '@/src/types/hospitality-microphones';

import { choiceKey, explainAutomaticChoices, type ExplainableRow } from '../choice-explanations';

const person = (uid: string, roles: ParticipationRole[] = ['microphone'], monthlyLimit = 4) => ({
  uid, displayName: uid, congregationId: 'c', isActive: true, isElder: true, isMinisterialServant: false,
  participation: { roles, monthlyLimit },
});
const row = (
  meetingId: string, meetingDate: string,
  assignments: ExplainableRow['assignments'], automatic: ExplainableRow['automatic'] = {},
): ExplainableRow => ({ meetingId, meetingDate, meetingType: 'weekend', assignments, automatic });
const roles: HospitalityRoleKey[] = ['microphoneOne', 'microphoneTwo'];
const explain = (
  rows: ExplainableRow[], users: ReturnType<typeof person>[],
  history: { uid: string; date: string }[] = [], outgoing: Record<string, Set<string>> = {},
) => explainAutomaticChoices({ rows, users, history, outgoing, roleKeysFor: () => roles });
const microphoneOne = (meetingId = 'm') => choiceKey(meetingId, 'microphoneOne');
const chosen = (uid: string) => [row('m', '2027-01-10', { microphoneOne: uid }, { microphoneOne: true })];

it('says nothing about people chosen by hand', () => {
  expect(explain([row('m', '2027-01-10', { microphoneOne: 'a' })], [person('a')]).size).toBe(0);
  expect(explain([row('m', '2027-01-10', {}, { microphoneOne: true })], [person('a')]).size).toBe(0);
});

it('recognizes the only person available', () => {
  const users = [person('a'), person('away'), person('other', ['attendant'])];
  expect(explain(chosen('a'), users, [], { '2027-01-10': new Set(['away']) }).get(microphoneOne()))
    .toEqual({ reason: 'onlyCandidate', monthlyCount: 0, candidateCount: 1 });
});

it('compares assignments of the month and then rest time', () => {
  const users = [person('a'), person('b')];
  expect(explain(chosen('b'), users, [{ uid: 'a', date: '2027-01-03' }]).get(microphoneOne())?.reason).toBe('fewestAssignments');
  expect(explain(chosen('b'), users, [{ uid: 'a', date: '2026-12-27' }, { uid: 'b', date: '2026-12-06' }]).get(microphoneOne())?.reason)
    .toBe('longestRest');
  expect(explain(chosen('a'), users).get(microphoneOne())?.reason).toBe('tied');
});

it('admits when someone else would come first or the person no longer qualifies', () => {
  const users = [person('a'), person('b')];
  expect(explain(chosen('a'), users, [{ uid: 'a', date: '2027-01-03' }]).get(microphoneOne()))
    .toEqual({ reason: 'balance', monthlyCount: 1, candidateCount: 2 });
  expect(explain(chosen('gone'), users).get(microphoneOne())?.reason).toBe('outdated');
});

it('explains each choice with what was known at that moment, not with later choices', () => {
  const rows = [
    row('m2', '2027-01-17', { microphoneOne: 'b' }, { microphoneOne: true }),
    row('m1', '2027-01-10', { microphoneOne: 'a' }, { microphoneOne: true }),
  ];
  const result = explain(rows, [person('a'), person('b')]);
  expect(result.get(microphoneOne('m1'))).toMatchObject({ reason: 'tied', monthlyCount: 0 });
  expect(result.get(microphoneOne('m2'))).toMatchObject({ reason: 'fewestAssignments', monthlyCount: 0 });
});
