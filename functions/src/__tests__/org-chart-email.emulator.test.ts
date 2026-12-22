import { adminDb } from '../config/firebaseAdmin.js';
import { reconcileOrgChartProjection } from '../organization/org-chart-projection.js';

const suite = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

suite('org chart projection keeps emails private', () => {
  const congregationId = `org-chart-${Date.now()}`;
  const coordinatorUid = `${congregationId}-ana`;
  const newManagerUid = `${congregationId}-beto`;
  const existingId = `auto_coordinacion_coordinador_${coordinatorUid}`;
  const createdId = `auto_limpieza_encargado_${newManagerUid}`;
  const staleId = 'auto_limpieza_encargado_anterior';
  const assignments = adminDb.collection(`congregations/${congregationId}/departmentAssignments`);

  beforeAll(async () => {
    const seedUser = (uid: string, displayName: string, serviceAssignments: object[]) =>
      adminDb.collection('users').doc(uid).set({
        congregationId, isActive: true, displayName, email: `${uid}@example.com`, serviceAssignments,
      });

    await Promise.all([
      seedUser(coordinatorUid, 'Ana', [{ position: 'coordinador', label: 'Coordinador' }]),
      seedUser(newManagerUid, 'Beto', [{ position: 'encargado', department: 'limpieza', label: 'Encargado de Limpieza' }]),
      assignments.doc(existingId).set({ isActive: true, email: 'ana@example.com' }),
      assignments.doc(staleId).set({ isActive: true, email: 'anterior@example.com' }),
    ]);

    await reconcileOrgChartProjection(congregationId, adminDb);
  }, 30_000);

  it.each([
    ['a new assignment', createdId, true],
    ['an existing assignment', existingId, true],
    ['a deactivated assignment', staleId, false],
  ])('leaves no email in %s', async (_label, id, isActive) => {
    const data = (await assignments.doc(id).get()).data();

    expect(data).toMatchObject({ isActive });
    expect(data).not.toHaveProperty('email');
  });
});
