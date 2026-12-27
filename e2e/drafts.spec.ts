import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { expect } from '@playwright/test';
import { doc, setDoc } from 'firebase/firestore';

import { asServer, seedMembers, test, type Member } from './fixtures';

const SLOW = { timeout: 20_000 };

const seedMeetings = async (environment: RulesTestEnvironment, person: Member) => {
  const { congregationId, uid, displayName } = person;
  // Hoy a mediodía: siempre es del mes que abre la pantalla.
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  const base = { congregationId, startDate: date, endDate: date, meetingDate: date, createdAt: date, updatedAt: date };
  const meeting = (type: string, publicationStatus: string, title: string, part: string) => ({
    ...base, type, meetingCategory: type, status: 'scheduled', publicationStatus, title,
    sections: [{ sectionKey: 'program', title: 'Programa', isEnabled: true, assignments: [{
      assignmentKey: 'reader', title: part, assignmentScope: 'internal',
      assignees: [{ id: 'p', assigneeType: 'registeredUser', assigneeUserId: uid, assigneeNameSnapshot: displayName }],
    }] }],
  });
  const root = `congregations/${congregationId}`;
  await asServer(environment, (database) => Promise.all([
    setDoc(doc(database, `${root}/meetings/published`), meeting('weekend', 'published', 'Reunión ya publicada', 'Parte publicada')),
    setDoc(doc(database, `${root}/meetings/draft`), meeting('midweek', 'awaiting_assignments', 'Reunión en borrador', 'Parte en borrador')),
  ]));
};

test('a member sees published parts and never drafts; whoever plans meetings sees both', async ({ environment, openSession }) => {
  const { members } = await seedMembers(environment, ['user', 'meetingsManager']);
  await seedMeetings(environment, members.user);

  const member = await openSession(members.user, { path: '/assignments' });
  await expect(member.getByText('1 resultado en todas')).toBeVisible(SLOW);
  await member.getByText('Ver detalle').click();
  await expect(member.getByText('Parte publicada').first()).toBeVisible(SLOW);

  await member.goto('/');
  await expect(member.getByText('Reunión ya publicada').first()).toBeVisible(SLOW);
  await expect(member.getByText('Reunión en borrador')).toHaveCount(0);

  await member.goto('/meetings/draft');
  await expect(member.getByText(/PER-007/).first()).toBeVisible(SLOW);
  await expect(member.getByText('Parte en borrador')).toHaveCount(0);

  const manager = await openSession(members.meetingsManager, { path: '/meetings/draft' });
  await expect(manager.getByText('Parte en borrador').first()).toBeVisible(SLOW);
});
