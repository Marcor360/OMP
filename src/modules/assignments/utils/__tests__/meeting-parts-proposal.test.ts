import { readMeetingParts, resolveMeetingPart, type MeetingPart } from '@/functions/src/shared/meeting-parts';
import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import {
  collectAssignedUserIds,
  createDefaultSectionsForMeetingType,
  type MeetingProgramSection,
} from '@/src/types/meeting/program';

import { meetingPartHistory, proposeMeetingParts, type MeetingPartHistoryEntry } from '../meeting-parts-proposal';

jest.mock('firebase/firestore', () => ({ Timestamp: class Timestamp {} }));

const DATE = '2027-01-13';
const user = (uid: string, meetingParts?: MeetingPart[], overrides: Partial<ActiveCongregationUser> = {}) => ({
  uid, displayName: uid.toUpperCase(), congregationId: 'c1', isActive: true,
  isElder: false, isMinisterialServant: false, meetingParts, ...overrides,
}) as ActiveCongregationUser;
const servant = (uid: string, meetingParts?: MeetingPart[]) => user(uid, meetingParts, { isMinisterialServant: true });

const midweek = () => createDefaultSectionsForMeetingType('midweek');
const only = (sectionKey: string, count = 1): MeetingProgramSection[] =>
  midweek().filter((section) => section.sectionKey === sectionKey)
    .map((section) => ({ ...section, assignments: section.assignments.slice(0, count) }));
const uids = (sections: MeetingProgramSection[]) =>
  sections.flatMap((section) => section.assignments.map((part) => part.assignees[0]?.assigneeUserId));
const propose = (sections: MeetingProgramSection[], users: ActiveCongregationUser[],
  history: MeetingPartHistoryEntry[] = [], unavailable: string[] = []) =>
  proposeMeetingParts({ sections, users, history, meetingDate: DATE, unavailableUserIds: new Set(unavailable) });

describe('resolveMeetingPart', () => {
  it.each<[string, string, string | undefined, MeetingPart | undefined]>([
    ['treasuresOfTheBible', 'Busquemos perlas escondidas', undefined, 'treasures'],
    ['treasuresOfTheBible', 'Lectura de la Biblia', undefined, 'bibleReading'],
    ['applyYourselfToTheFieldMinistry', 'Parte 1', undefined, 'ministry'],
    ['livingAsChristians', 'Parte principal', undefined, 'living'],
    ['livingAsChristians', 'Estudio bíblico de la congregación', 'Conductor', 'congregationStudy'],
    ['livingAsChristians', 'Lector', 'Lector', undefined],
    ['livingAsChristians', 'Canción 12', undefined, undefined],
    ['weekendAssignments__2', 'Conductor del Estudio de La Atalaya', 'Conductor', 'watchtowerConductor'],
    ['weekendAssignments', 'Lector del Estudio de la Atalaya', 'Lector', undefined],
    ['publicTalk', 'Discursante', 'Discursante', 'publicTalk'],
    ['publicTalk', 'Título del discurso', undefined, undefined],
    ['dynamic-1', 'Parte 1', undefined, undefined],
  ])('%s / %s', (sectionKey, title, roleLabel, expected) => {
    expect(resolveMeetingPart({ sectionKey, title, roleLabel })).toBe(expected);
  });

  it('rejects unknown parts', () => {
    expect(readMeetingParts(['living', 'living'])).toEqual(['living']);
    expect(readMeetingParts([])).toEqual([]);
    expect(readMeetingParts(['admin'])).toBeUndefined();
  });
});

describe('ministry assistants', () => {
  const paired = () => {
    const sections = only('applyYourselfToTheFieldMinistry');
    sections[0].assignments[0].requiresAssistant = true;
    return sections;
  };
  const sister = (uid: string) => user(uid, ['ministry'], { gender: 'femenino' });
  const brother = user('a', ['ministry'], { gender: 'masculino' });
  const ids = (sections: MeetingProgramSection[]) =>
    sections[0].assignments[0].assignees.map((person) => person.assigneeUserId);

  it('picks a compatible pair, counts both in history and leaves unmarked parts single', () => {
    const users = [brother, sister('b'), sister('c')];
    const result = propose(paired(), users);
    expect(ids(result.sections)).toEqual(['b', 'c']);
    expect(meetingPartHistory(result.sections, DATE)).toEqual(['b', 'c'].map(uid => ({ uid, date: DATE, part: 'ministry' })));
    expect(propose(only('applyYourselfToTheFieldMinistry'), users).filled).toBe(1);
    expect(propose(result.sections, users).filled).toBe(0);
  });

  it('reserves a lead for the unmarked part without splitting a compatible pair', () => {
    const sections = only('applyYourselfToTheFieldMinistry', 2);
    sections[0].assignments[0].requiresAssistant = true;
    const result = propose(sections, [brother, sister('b'), sister('c')]);
    expect(ids(result.sections)).toEqual(['b', 'c']);
    expect(uids(result.sections)).toEqual(['b', 'a']);
  });

  it('keeps a manual lead, excludes absent, busy, unmarked and capped assistants and reports a vacancy', () => {
    const sections = paired();
    sections[0].assignments[0].assignees[0].assigneeUserId = 'b';
    const users = [brother, sister('b'), sister('c'), { ...sister('d'), monthlyLimits: { meetingParts: 1 } },
      user('e', [], { gender: 'femenino' }), user('f', ['ministry'])];
    const history: MeetingPartHistoryEntry[] = [{ uid: 'd', date: '2027-01-02', part: 'ministry' }];
    expect(propose(sections, users, history, ['c']).vacancies[0].reason).toBe('assistant');
    const result = propose(sections, users, history);
    expect(ids(result.sections)).toEqual(['b', 'c']);
    result.sections[0].assignments[0].assignees[1].assigneeUserId = 'a';
    expect(ids(propose(result.sections, users).sections)).toEqual(['b', 'a']);
  });
});

describe('proposeMeetingParts', () => {
  it('respects the monthly limit of parts and explains it', () => {
    const limited = servant('a', ['treasures']);
    limited.monthlyLimits = { meetingParts: 1 };
    const part = only('treasuresOfTheBible');
    const inMonth: MeetingPartHistoryEntry[] = [{ uid: 'a', date: '2027-01-27', part: 'living' }];
    expect(propose(part, [limited], inMonth).vacancies).toEqual([expect.objectContaining({ reason: 'monthlyLimit' })]);
    expect(propose(part, [limited], [{ uid: 'a', date: '2026-12-30', part: 'living' }]).filled).toBe(1);
    expect(propose(part, [limited], [{ uid: 'a', date: '2027-01-27' }]).filled).toBe(1);
    expect(propose(part, [servant('a', ['treasures'])], inMonth).filled).toBe(1);
  });

  it('needs an explicit mark: neither role nor privilege is enough', () => {
    const result = propose(only('treasuresOfTheBible'), [
      user('elder', undefined, { isElder: true, role: 'admin' }), user('off', ['treasures'], { isActive: false }),
    ]);
    expect(result.filled).toBe(0);
    expect(result.vacancies.map((vacancy) => vacancy.reason)).toEqual(['noAuthorized']);
  });

  it('keeps manual choices and never repeats a person in the meeting', () => {
    const sections = only('applyYourselfToTheFieldMinistry', 3);
    Object.assign(sections[0].assignments[0].assignees[0], { assigneeUserId: 'a', assigneeNameSnapshot: 'A' });
    Object.assign(sections[0].assignments[1].assignees[0], { assigneeType: 'informational', assigneeNameSnapshot: 'Visita' });
    const result = propose(sections, [user('a', ['ministry']), user('b', ['ministry'])]);
    expect(uids(result.sections)).toEqual(['a', undefined, 'b']);
    expect(result.vacancies).toEqual([]);
  });

  it('fills a part saved empty and makes it notify the person', () => {
    const sections = only('livingAsChristians');
    Object.assign(sections[0].assignments[0], { assignmentScope: 'informational' });
    Object.assign(sections[0].assignments[0].assignees[0], { assigneeType: 'informational', assigneeNameSnapshot: 'Sin asignar' });
    expect(collectAssignedUserIds(propose(sections, [servant('a', ['living'])]).sections)).toEqual(['a']);
  });

  it('rotates by the same part first, looking at past and future meetings', () => {
    const history: MeetingPartHistoryEntry[] = [
      { uid: 'a', date: '2027-01-20', part: 'living' },
      { uid: 'b', date: '2026-12-02', part: 'living' },
      { uid: 'c', date: '2026-12-16', part: 'living' },
    ];
    const users = ['a', 'b', 'c'].map((uid) => servant(uid, ['living']));
    expect(uids(propose(only('livingAsChristians'), users, history).sections)).toEqual(['b']);
    expect(uids(propose(only('livingAsChristians'), [...users, servant('new', ['living'])], history).sections)).toEqual(['new']);
  });

  it('covers every part when only one distribution works', () => {
    const sections = [...only('treasuresOfTheBible', 2), ...only('livingAsChristians')];
    const users = [servant('a', ['treasures', 'living']), servant('b', ['treasures']), servant('c', ['treasures', 'living'])];
    const result = propose(sections, users, [{ uid: 'c', date: '2027-01-06', part: 'living' }]);
    expect(result.filled).toBe(3);
    expect(new Set(uids(result.sections)).size).toBe(3);
  });

  it('explains busy people and shortages', () => {
    expect(propose(only('livingAsChristians'), [servant('a', ['living'])], [], ['a']).vacancies[0].reason).toBe('unavailable');
    const short = propose(only('applyYourselfToTheFieldMinistry', 2), [user('a', ['ministry'])]);
    expect(short.filled).toBe(1);
    expect(short.vacancies.map((vacancy) => vacancy.reason)).toEqual(['capacity']);
  });

  it('ignores disabled sections and readers managed by hospitality', () => {
    const disabled = only('livingAsChristians').map((section) => ({ ...section, isEnabled: false }));
    expect(propose(disabled, [user('a', ['living'])])).toMatchObject({ filled: 0, vacancies: [] });
    const result = propose(midweek(), []);
    expect(result.vacancies.map((vacancy) => vacancy.title)).not.toContain('Lector');
    expect(result.vacancies).toHaveLength(8);
  });

  it('gives conducted parts only to elders and ministerial servants, never by system role', () => {
    const sections = only('treasuresOfTheBible');
    const admin = user('admin', ['treasures'], { role: 'admin' });
    expect(propose(sections, [admin]).vacancies.map(({ reason }) => reason)).toEqual(['notAppointed']);
    expect(uids(propose(sections, [admin, servant('s', ['treasures'])]).sections)).toEqual(['s']);
    expect(uids(propose(only('applyYourselfToTheFieldMinistry'), [user('p', ['ministry'])]).sections)).toEqual(['p']);
  });

  it('proposes a public speaker only when somebody is marked', () => {
    const talk = createDefaultSectionsForMeetingType('weekend').filter(({ sectionKey }) => sectionKey === 'publicTalk');
    expect(propose(talk, [servant('a')])).toMatchObject({ filled: 0, vacancies: [] });
    expect(collectAssignedUserIds(propose(talk, [servant('a', ['publicTalk'])]).sections)).toEqual(['a']);
  });

  it('builds the history from another meeting', () => {
    const { sections } = propose(only('livingAsChristians'), [servant('a', ['living'])]);
    expect(meetingPartHistory(sections, '2027-01-06')).toEqual([{ uid: 'a', date: '2027-01-06', part: 'living' }]);
  });
});
