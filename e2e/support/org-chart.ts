import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, writeBatch } from 'firebase/firestore';

import { asServer, readCollection, type Credentials } from './congregation';
import { buildUserDocument, type MemberProfile } from './profiles';

const person = (displayName: string, ...assignments: NonNullable<MemberProfile['assignments']>): MemberProfile =>
  ({ role: 'user', displayName, assignments });

/** Dos áreas con equipo y una persona con dos cargos. Nombres largos a propósito. */
export const ORG_CHART_PEOPLE = {
  coordinator: person('Carlos Coordina', { position: 'coordinador' }),
  secretary: person('Saúl Secretario', { position: 'secretario' }),
  cleaningManager: person('Maximiliano Hernández de la Fuente', { position: 'encargado', department: 'limpieza' }),
  cleaningAssistant: person('Lalo Auxiliar', { position: 'auxiliar', department: 'limpieza' }),
  preachingManager: person('Pedro Predica', { position: 'encargado', department: 'predicacion' }),
  busyAssistant: person(
    'Rita Dos Cargos', { position: 'auxiliar', department: 'limpieza' }, { position: 'auxiliar', department: 'predicacion' },
  ),
};

/** Guarda los perfiles y espera a que la Cloud Function real arme el organigrama. */
export const seedOrgChart = async (
  environment: RulesTestEnvironment, { congregationId }: Pick<Credentials, 'congregationId'>, people: Record<string, MemberProfile> = ORG_CHART_PEOPLE,
): Promise<void> => {
  await asServer(environment, async (database) => {
    const batch = writeBatch(database);
    Object.entries(people).forEach(([key, profile]) => {
      const uid = `${congregationId}-${key}`;
      batch.set(doc(database, 'users', uid), buildUserDocument(profile, { uid, email: `${uid}@example.invalid`, congregationId }));
    });
    await batch.commit();
  });
  const expected = Object.values(people).reduce((total, { assignments = [] }) => total + assignments.length, 0);
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const saved = await readCollection(environment, `congregations/${congregationId}/departmentAssignments`);
    if (saved.filter(({ isActive }) => isActive).length >= expected) return;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error('La Cloud Function no armó el organigrama.');
};
