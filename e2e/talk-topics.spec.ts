import { expect } from '@playwright/test';
import { doc, getDoc, setDoc } from 'firebase/firestore';

import { asServer, seedMembers, test } from './fixtures';

const SLOW = { timeout: 20_000 };

test('the talks manager edits the topics and the administrator uses them', async ({ environment, openSession }) => {
  const { congregationId, members } = await seedMembers(environment, ['talksManager', 'admin', 'meetingsManager']);
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  await asServer(environment, (database) => setDoc(doc(database, `congregations/${congregationId}/meetings/weekend`), {
    congregationId, startDate: date, endDate: date, meetingDate: date, createdAt: date, updatedAt: date,
    type: 'weekend', meetingCategory: 'weekend', status: 'scheduled', publicationStatus: 'awaiting_assignments',
    title: 'Fin de semana', sections: [],
  }));

  const talks = await openSession(members.talksManager, { mobile: true, path: '/assignments/outgoing-talks' });
  await talks.getByRole('link', { name: /Temas de discursos/ }).click();
  await talks.getByLabel('Temas, uno por línea').fill('2 Segundo tema de ejemplo\n1 Primer tema de ejemplo\nTema especial');
  await talks.getByRole('button', { name: 'Agregar a la lista' }).click();
  await expect(talks.getByText('Temas en la lista (3)')).toBeVisible(SLOW);

  await talks.getByRole('button', { name: 'Editar 1. Primer tema de ejemplo' }).click();
  await talks.getByLabel('Título', { exact: true }).fill('Primer tema corregido');
  await talks.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(talks.getByText('1. Primer tema corregido')).toBeVisible(SLOW);

  const meetings = await openSession(members.admin, { mobile: true, path: '/meetings/edit/weekend?source=assignments' });
  await meetings.getByRole('button', { name: 'Elegir de la lista' }).click(SLOW);
  await meetings.getByLabel('Buscar por número o título').fill('corregido');
  await meetings.getByRole('button', { name: '1. Primer tema corregido' }).click();
  await expect(meetings.getByLabel('Nombre del discurso *')).toHaveValue('Primer tema corregido');

  const outsider = await openSession(members.meetingsManager, { path: '/assignments/talk-topics' });
  await expect(outsider.getByText(/Solo un administrador o el encargado de discursos/)).toBeVisible(SLOW);
});

test('the talks manager sets the topic and speaker of a weekend meeting', async ({ environment, openSession }) => {
  const { congregationId, members } = await seedMembers(environment, ['talksManager', 'meetingsManager']);
  const date = new Date();
  date.setDate(date.getDate() + 7);
  date.setHours(12, 0, 0, 0);
  const meeting = {
    congregationId, startDate: date, endDate: date, meetingDate: date, createdAt: date, updatedAt: date,
    type: 'weekend', meetingCategory: 'weekend', status: 'scheduled', title: 'Fin de semana', sections: [],
  };
  const path = `congregations/${congregationId}/meetings/weekend`;
  await asServer(environment, (database) => setDoc(doc(database, path), { ...meeting, publicationStatus: 'published' }));

  const talks = await openSession(members.talksManager, { mobile: true, path: '/assignments/outgoing-talks' });
  await talks.getByRole('link', { name: /Discursos en las reuniones/ }).click(SLOW);
  await expect(talks.getByText('Sin tema')).toBeVisible(SLOW);
  await talks.getByRole('button', { name: /Editar discurso/ }).click();
  await expect(talks.getByText('Estudio de La Atalaya')).toHaveCount(0);
  await talks.getByLabel('Nombre del discurso *').fill('Tema de ejemplo');
  await talks.getByLabel('Nombre manual *').fill('Hermano Visitante');
  talks.once('dialog', (dialog) => void dialog.accept());
  await talks.getByRole('button', { name: 'Guardar discurso' }).click();
  await expect(talks.getByText('Discursante: Hermano Visitante')).toBeVisible(SLOW);
  await expect(talks.getByText('En espera de asignaciones')).toBeVisible();

  await asServer(environment, async (database) => {
    const saved = (await getDoc(doc(database, path))).data();
    expect(saved?.publicationStatus).toBe('awaiting_assignments');
    expect(JSON.stringify(saved?.sections)).toContain('Tema de ejemplo');
  });

  const outsider = await openSession(members.meetingsManager, { path: '/assignments/meeting-talks' });
  await expect(outsider.getByText(/Solo un administrador o el encargado de discursos/)).toBeVisible(SLOW);
});
