import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Timestamp } from 'firebase/firestore';

import { I18nProvider } from '@/src/i18n/index';
import { MeetingTalksScreen } from '@/src/modules/assignments/screens/MeetingTalksScreen';
import { buildSectionsWithTalks, getMeetingTalks } from '@/src/modules/assignments/utils/meeting-talks';
import { updateMeetingAssignmentsByManager } from '@/src/services/meetings/manager-meetings-service';
import { getMeetingsByWeek } from '@/src/services/meetings/meetings-service';
import {
  buildWeekendSectionsFromSessions, createEmptyWeekendMeetingSession,
} from '@/src/services/meetings/weekend-meeting-adapter';
import type { Meeting } from '@/src/types/meeting';
import { confirmAlert, showAlert } from '@/src/utils/ui/alerts';

let mockUser: Record<string, unknown>;

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('firebase/firestore', () => {
  class MockTimestamp {
    private millis = 0;
    static fromDate(date: Date) {
      const timestamp = new MockTimestamp();
      timestamp.millis = date.getTime();
      return timestamp;
    }
    toMillis() { return this.millis; }
    toDate() { return new Date(this.millis); }
  }
  return { Timestamp: MockTimestamp };
});
jest.mock('@/src/services/meetings/meetings-service', () => ({ getMeetingsByWeek: jest.fn() }));
jest.mock('@/src/services/meetings/manager-meetings-service', () => ({ updateMeetingAssignmentsByManager: jest.fn() }));
jest.mock('@/src/services/meetings/weekend-assignment-conflict-service', () => ({
  isWeekendMeeting: (meeting: { type: string }) => meeting.type === 'weekend',
}));
jest.mock('@/src/services/users/active-users-service', () => ({ getActiveCongregationUsers: jest.fn(async () => []) }));
jest.mock('@/src/modules/assignments/services/outgoing-talks.service', () => ({
  getScheduledOutgoingTalksForWeek: jest.fn(async () => []),
}));
jest.mock('@/src/modules/assignments/services/talk-topics.service', () => ({ getTalkTopics: jest.fn(async () => []) }));
jest.mock('@/src/context/user-context', () => ({
  useUser: () => ({ appUser: mockUser, congregationId: 'c1', uid: 'u1', loadingProfile: false }),
}));
jest.mock('@/src/utils/ui/alerts', () => ({ confirmAlert: jest.fn(async () => true), showAlert: jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));

const save = jest.mocked(updateMeetingAssignmentsByManager);
const load = jest.mocked(getMeetingsByWeek);
const updatedAt = Timestamp.fromDate(new Date(2027, 0, 1));

const buildMeeting = (id: string, publicationStatus: string, topic: string): Meeting => {
  const session = createEmptyWeekendMeetingSession(0);
  session.publicTalk.discourseTitle = topic;
  session.watchtowerStudy.theme = 'Estudio guardado';
  session.watchtowerStudy.conductor.userId = 'conductor';
  return {
    id, type: 'weekend', meetingCategory: 'weekend', title: id, publicationStatus, updatedAt,
    startDate: Timestamp.fromDate(new Date(2027, 0, 3, 12)), meetingDate: Timestamp.fromDate(new Date(2027, 0, 3, 12)),
    sections: buildWeekendSectionsFromSessions({ sessions: [session] }),
  } as unknown as Meeting;
};
const renderScreen = () => render(<MeetingTalksScreen />, { wrapper: I18nProvider });

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = {
    uid: 'u1', role: 'user', isActive: true, serviceAssignments: [{ position: 'encargado', department: 'discursos' }],
  };
  load.mockResolvedValue([buildMeeting('m1', 'awaiting_assignments', 'Tema anterior')]);
  save.mockResolvedValue(undefined);
});

it('changes only the talk and keeps the rest of the program', async () => {
  const view = await renderScreen();
  await fireEvent.press(await view.findByText('Editar discurso'));
  await fireEvent.changeText(view.getByLabelText('Nombre del discurso *'), 'Tema nuevo');
  await fireEvent.changeText(view.getByLabelText('Nombre manual *'), 'Hermano Visitante');
  await fireEvent.press(view.getByText('Guardar discurso'));

  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  const request = save.mock.calls[0][0];
  expect(request).toMatchObject({ congregationId: 'c1', meetingId: 'm1', expectedUpdatedAt: updatedAt });
  const [talk] = getMeetingTalks({ ...buildMeeting('m1', 'published', ''), sections: request.sections } as Meeting);
  expect(talk).toMatchObject({ discourseTitle: 'Tema nuevo', speaker: { manualName: 'Hermano Visitante' } });
  expect(JSON.stringify(request.sections)).toContain('Estudio guardado');
  expect(JSON.stringify(request.sections)).toContain('"assigneeUserId":"conductor"');
  expect(confirmAlert).not.toHaveBeenCalled();
});

it('can set the speaker before the topic is known', async () => {
  load.mockResolvedValue([buildMeeting('m1', 'awaiting_assignments', 'Titulo del discurso')]);
  const view = await renderScreen();
  expect(await view.findByText('Sin tema')).toBeTruthy();
  await fireEvent.press(view.getByText('Editar discurso'));
  expect(view.getByLabelText('Nombre del discurso *').props.value).toBe('');
  await fireEvent.changeText(view.getByLabelText('Nombre manual *'), 'Hermano Visitante');
  await fireEvent.press(view.getByText('Guardar discurso'));

  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  expect(save.mock.calls[0][0].sections[0].assignments[0].title).toBe('Titulo del discurso');
});

it('leaves every other assignment of the program exactly as stored', () => {
  const meeting = buildMeeting('m1', 'awaiting_assignments', 'Tema anterior');
  const [talkSection, study] = meeting.sections!;
  talkSection.assignments.push({
    ...talkSection.assignments[0], assignmentKey: 'congregation', title: 'Congregacion', notes: 'Centro',
  });
  study.assignments[0] = { ...study.assignments[0], notes: 'Nota del estudio', startTime: '11:00' };
  const [talk] = getMeetingTalks(meeting);

  const saved = buildSectionsWithTalks(meeting, [{ ...talk, discourseTitle: 'Tema nuevo' }], []);
  const before = buildSectionsWithTalks(meeting, [], []);

  expect(saved[0].assignments[0]).toEqual({ ...before[0].assignments[0], title: 'Tema nuevo' });
  expect(saved[0].assignments[2]).toEqual(before[0].assignments[2]);
  expect(saved[0].assignments[2].notes).toBe('Centro');
  expect(saved[1]).toEqual(before[1]);
  expect(saved[1].assignments[0]).toMatchObject({ notes: 'Nota del estudio', startTime: '11:00' });
});

it('adds the talk to a meeting that was saved without a program', () => {
  const meeting = { ...buildMeeting('m1', 'awaiting_assignments', ''), sections: [] } as Meeting;
  const [talk] = getMeetingTalks(meeting);
  const sections = buildSectionsWithTalks(meeting, [{ ...talk, discourseTitle: 'Tema nuevo' }], []);

  expect(sections.map(({ sectionKey }) => sectionKey)).toEqual(['publicTalk', 'weekendAssignments']);
  expect(getMeetingTalks({ ...meeting, sections } as Meeting)[0].discourseTitle).toBe('Tema nuevo');
});

it('warns before unpublishing a published meeting', async () => {
  load.mockResolvedValue([buildMeeting('m1', 'published', 'Tema anterior')]);
  jest.mocked(confirmAlert).mockResolvedValueOnce(false);
  const view = await renderScreen();
  await fireEvent.press(await view.findByText('Editar discurso'));
  await fireEvent.press(view.getByText('Guardar discurso'));

  await waitFor(() => expect(confirmAlert).toHaveBeenCalled());
  expect(save).not.toHaveBeenCalled();
  await fireEvent.press(await view.findByText('Guardar discurso'));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
});

it('loads the newer version on a conflict and keeps what was typed', async () => {
  save.mockRejectedValueOnce(Object.assign(new Error('version'), { code: 'functions/aborted' }));
  const view = await renderScreen();
  await fireEvent.press(await view.findByText('Editar discurso'));
  await fireEvent.changeText(view.getByLabelText('Nombre del discurso *'), 'Tema nuevo');
  load.mockResolvedValue([buildMeeting('m1', 'awaiting_assignments', 'Tema de otra persona')]);
  await fireEvent.press(view.getByText('Guardar discurso'));

  expect(await view.findByText('Tema de otra persona')).toBeTruthy();
  await waitFor(() => expect(showAlert).toHaveBeenCalledWith('Error', expect.stringContaining('Otra persona')));
  expect(view.getByLabelText('Nombre del discurso *').props.value).toBe('Tema nuevo');
});

it('leaves out drafts and midweek meetings', async () => {
  load.mockResolvedValue([
    buildMeeting('draft', 'draft', 'Tema en borrador'),
    { ...buildMeeting('midweek', 'published', 'Tema'), type: 'midweek' } as Meeting,
  ]);
  const view = await renderScreen();
  expect(await view.findByText('No hay reuniones por preparar')).toBeTruthy();
});

it('reads nothing without the responsibility', async () => {
  mockUser = { ...mockUser, serviceAssignments: [{ position: 'encargado', department: 'acomodadores_microfonos' }] };
  const view = await renderScreen();
  expect(await view.findByText(/Solo un administrador o el encargado de discursos/)).toBeTruthy();
  expect(load).not.toHaveBeenCalled();
});
